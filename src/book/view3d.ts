// 파일 검사 · 책 미리보기: 3D 책 (넘기기) · 리플렛 (접기) · 낱장
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { passing, wheelK } from "./wheel";

/** 한 면의 그림. draw가 없으면 빈 종이 */
export type Face = { key: string; draw?: (px: number) => Promise<HTMLCanvasElement>; color?: string; /** 종이 · 코팅 느낌 */ fin?: string };
export type Sheet = { f: Face; b: Face; th: number; cover?: boolean; /** 반투명 PVC 필름 */ film?: boolean };
export type BookModel = { kind: "book"; W: number; H: number; sheets: Sheet[]; binding: "perfect" | "spring" | "saddle"; spine?: Face; top: boolean };
export type FoldModel = { kind: "fold"; W: number; H: number; /** 안쪽면 기준 왼쪽부터 */ panels: number[]; inner: Face; outer: Face; type: string };
export type Model = BookModel | FoldModel;

const U = 0.01; // mm → 3D 단위
const NX = 30;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const cl = (x: number) => Math.min(1, Math.max(0, x));

export class View3D {
  onChange: (cur: number, total: number) => void = () => {};
  onBusy: (b: boolean) => void = () => {};
  private r: any;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private ctl: any;
  private root = new THREE.Group(); // 방향(위로 넘김) 회전
  private body = new THREE.Group();
  private tex = new Map<string, { t: any; used: number; avg: string }>();
  private wait = new Map<string, Promise<any>>();
  private tick = 0;
  private raf = 0;
  private dirty = true;
  private ro: ResizeObserver;
  private dead = false;
  private m: Model | null = null;
  private gen = 0;
  private busyN = 0;
  cur = 0;
  private anim: { from: number; to: number; p: number; t0: number; ms: number } | null = null;
  private foldK = 0;
  private foldTo = 0;
  private flipK = 0;
  private flipTo = 0;
  private parts: any = {};
  private tween: { p0: any; p1: any; t0: number; q0?: any; q1?: any } | null = null;
  private lights: any = {};
  private glow = 0; // 0 = 평소 빛, 1 = 옆에서 비추는 빛 (종이 질감)
  private glowTo = 0;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private px: number;
  private keep: number;
  private floor: any;
  private desk: any = null;
  private deskUrl = "";

  constructor(private el: HTMLElement) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    const small = Math.min(innerWidth, innerHeight) < 700;
    this.px = small ? 1000 : 1500;
    this.keep = small ? 10 : 18;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.toneMapping = THREE.NoToneMapping; // 색을 되도록 그대로
    el.appendChild(this.r.domElement);
    const amb = new THREE.HemisphereLight("#ffffff", "#e9edf6", 1.8);
    const key = new THREE.DirectionalLight("#ffffff", 1.3);
    // 뒤쪽 창가 빛: 종이를 비스듬히 보면 코팅 · 종이마다 다르게 반짝임
    const rim = new THREE.DirectionalLight("#ffffff", 0.5);
    rim.position.set(0.8, 4.2, -6);
    this.scene.add(rim);
    this.lights = { amb, key, rim };
    key.position.set(-3.2, 8, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 24 });
    key.shadow.radius = 6;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.012;
    this.scene.add(amb, key);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.22, color: "#0D1526" }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.004;
    floor.receiveShadow = true;
    this.floor = floor;
    this.scene.add(floor, this.root);
    this.root.add(this.body);
    this.ctl = new OrbitControls(this.cam, this.r.domElement);
    Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.12, enablePan: true, screenSpacePanning: false, maxPolarAngle: 1.45, rotateSpeed: 0.7 });
    this.ctl.addEventListener("change", () => (this.dirty = true));
    // 왼쪽 끌기는 돌리기(확대했을 때는 옮기기), 오른쪽 끌기는 그 반대, 휠을 누르고 끌면 늘 옮기기
    this.ctl.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
    this.r.domElement.addEventListener("mousedown", (e: MouseEvent) => e.button === 1 && e.preventDefault());
    this.r.domElement.addEventListener("wheel", (e: WheelEvent) => this.wheel(e), { capture: true, passive: false });
    // 톡 누르면 넘기기 (끌면 돌리기)
    let dx = 0, dy = 0, dt = 0;
    this.r.domElement.addEventListener("pointerdown", (e: PointerEvent) => {
      this.wz = 0;
      dx = e.clientX;
      dy = e.clientY;
      dt = performance.now();
      this.tween = null;
    });
    this.r.domElement.addEventListener("pointerup", (e: PointerEvent) => {
      if (e.button > 0) return;
      if (Math.hypot(e.clientX - dx, e.clientY - dy) > 7 || performance.now() - dt > 450 || !this.m) return;
      if (this.m.kind === "fold") return this.setFold(this.foldTo > 0.5 ? 0 : 1);
      const b = this.r.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.cam);
      const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
      if (!p) return;
      this.body.worldToLocal(p);
      p.x >= 0 ? this.next() : this.prev();
    });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    const loop = (now: number) => {
      if (this.dead) return;
      this.raf = requestAnimationFrame(loop);
      this.step(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose() {
    this.setDesk("");
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.tex.forEach((x) => x.t.dispose());
    this.grains.forEach((t) => t.dispose());
    this.clear();
    this.ctl.dispose();
    this.r.dispose();
    this.r.domElement.remove();
  }
  private resize() {
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    this.r.setSize(w, h);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.home(false);
  }
  /** 책상 배경: 처음 자리에서 본 모습 그대로 바닥에 비춰 놓음 (책을 돌리면 책상도 같이 돎) */
  setDesk(url: string) {
    if (url === this.deskUrl) return;
    this.deskUrl = url;
    if (this.desk) {
      this.scene.remove(this.desk);
      this.desk.material.uniforms.map.value.dispose();
      this.desk.material.dispose();
      this.desk.geometry.dispose();
      this.desk = null;
    }
    this.floor.material.opacity = url ? 0.4 : 0.22;
    this.ctl.maxPolarAngle = url ? 1.2 : 1.45;
    this.dirty = true;
    if (!url) return;
    new THREE.TextureLoader().load(url, (t: any) => {
      if (this.dead || this.deskUrl !== url) return t.dispose();
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = 4;
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: t }, pv: { value: new THREE.Matrix4() }, k: { value: new THREE.Vector2(1, 1) } },
        vertexShader: "varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
        fragmentShader: `uniform sampler2D map; uniform mat4 pv; uniform vec2 k; varying vec3 w;
          void main(){ vec4 q = pv * vec4(w,1.); vec2 u = q.w > .01 ? q.xy / q.w * k : vec2(0.,9.);
            vec2 a = clamp(u, -.995, .995) * .5 + .5;
            float far = smoothstep(.98, 1.5, max(abs(u.x), abs(u.y)));
            gl_FragColor = vec4(mix(texture2D(map, a).rgb, textureLod(map, vec2(a.x, min(a.y, .6)), 7.).rgb, far), 1.); }`,
      });
      this.desk = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat);
      this.desk.rotation.x = -Math.PI / 2;
      this.desk.position.y = -0.01;
      this.desk.renderOrder = -1;
      this.scene.add(this.desk);
      this.aim();
      this.dirty = true;
    });
  }
  private aim() {
    if (!this.desk || !this.m) return;
    const c = this.cam.clone();
    c.position.copy(this.pose(false).to);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    const u = this.desk.material.uniforms;
    u.pv.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const img = u.map.value.image;
    const r = this.cam.aspect / (img.width / img.height);
    u.k.value.set(Math.min(1, r), Math.min(1, 1 / r));
  }
  /** 지금 보이는 모습을 그림으로 */
  shot(): Promise<Blob | null> {
    this.r.render(this.scene, this.cam);
    const a = this.r.domElement as HTMLCanvasElement;
    const c = document.createElement("canvas");
    c.width = a.width;
    c.height = a.height;
    const g = c.getContext("2d")!;
    g.fillStyle = "#EDF0F6";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(a, 0, 0);
    const f = Math.round(c.height / 34);
    g.font = `700 ${f}px Pretendard, sans-serif`;
    g.textAlign = "right";
    g.fillStyle = "rgba(255,255,255,.75)";
    g.fillText("다인인쇄소 dainprint.co.kr", c.width - f + 1, c.height - f + 1);
    g.fillStyle = "rgba(2,55,124,.9)";
    g.fillText("다인인쇄소 dainprint.co.kr", c.width - f, c.height - f);
    return new Promise((ok) => c.toBlob(ok, "image/png"));
  }
  private pose(topView: boolean) {
    const m = this.m!;
    const { w, h } = this.span();
    const tan = Math.tan((this.cam.fov * Math.PI) / 360);
    const d = Math.max((h * 0.55) / tan, (w * 0.55) / tan / this.cam.aspect) + h * 0.3;
    const pol = topView ? 0.02 : 0.56;
    const az = topView || m.kind === "fold" ? 0 : -0.035;
    return { d, to: new THREE.Vector3(Math.sin(pol) * Math.sin(az) * d, Math.cos(pol) * d, Math.sin(pol) * Math.cos(az) * d) };
  }
  /** 처음 보던 자리로 */
  home(smooth = true, topView = false) {
    if (!this.m) return;
    const { d, to } = this.pose(topView);
    this.aim();
    this.ctl.minDistance = d * 0.16;
    this.ctl.maxDistance = d * 1.3;
    this.wz = 0;
    this.glowTo = 0;
    if (smooth && !this.still) this.tween = { p0: this.cam.position.clone(), p1: to, q0: this.ctl.target.clone(), q1: new THREE.Vector3(), t0: performance.now() };
    else {
      this.ctl.target.set(0, 0, 0);
      this.tween = null;
      this.cam.position.copy(to);
      this.ctl.update();
    }
    this.dirty = true;
  }
  // ── 휠 확대 · 옮기기 ──
  private wz = 0;
  private wp: any = null;
  private panning: boolean | null = null;
  private wheel(e: WheelEvent) {
    e.stopImmediatePropagation(); // 확대는 직접 처리
    if (!this.m || passing(e)) return;
    const l = this.cam.position.distanceTo(this.ctl.target);
    const y = e.deltaY;
    // 더 줄일(키울) 수 없으면 페이지가 그대로 움직이게
    if ((y > 0 && l >= this.ctl.maxDistance * 0.995) || (y < 0 && l <= this.ctl.minDistance * 1.005)) return;
    e.preventDefault();
    this.tween = null;
    this.wz = Math.max(-1.2, Math.min(1.2, this.wz + wheelK(e)));
    const b = this.r.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.cam);
    this.wp = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  }
  private glide() {
    if (Math.abs(this.wz) > 0.002) {
      const f = this.still ? this.wz : this.wz * 0.28;
      this.wz -= f;
      const l = this.cam.position.distanceTo(this.ctl.target);
      const k = Math.min(this.ctl.maxDistance, Math.max(this.ctl.minDistance, l * Math.exp(f))) / l;
      const p = this.wp || this.ctl.target; // 마우스가 가리키는 자리를 붙잡고 확대
      this.cam.position.sub(p).multiplyScalar(k).add(p);
      this.ctl.target.sub(p).multiplyScalar(k).add(p);
      this.dirty = true;
    }
    if (this.tween) return;
    // 책 밖으로 나가지 않게. 멀어질수록 가운데로 돌아옴
    const n = cl(1 - this.cam.position.distanceTo(this.ctl.target) / this.pose(false).d);
    const { w, h } = this.span();
    const t = this.ctl.target;
    const X = w * 0.55 * Math.min(1, n * 1.6 + 0.02);
    const Z = h * 0.55 * Math.min(1, n * 1.6 + 0.02);
    const mv = new THREE.Vector3(Math.max(-X, Math.min(X, t.x)) - t.x, -t.y, Math.max(-Z, Math.min(Z, t.z)) - t.z);
    if (mv.length() > 1e-5) {
      t.add(mv);
      this.cam.position.add(mv);
      this.dirty = true;
    }
    const pan = n > 0.12;
    if (pan === this.panning) return;
    this.panning = pan;
    this.ctl.mouseButtons.LEFT = pan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    this.ctl.mouseButtons.RIGHT = pan ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    this.ctl.touches.ONE = pan ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    this.r.domElement.style.cursor = pan ? "move" : "grab";
  }
  private span() {
    const m = this.m!;
    let w = m.kind === "book" ? m.W * 2 : m.W;
    let h = m.H;
    if (m.kind === "book" && m.top) [w, h] = [h, w];
    return { w: w * U, h: h * U };
  }
  zoom(k: number) {
    const c = this.ctl.target;
    const to = this.cam.position.clone().sub(c).multiplyScalar(k);
    const l = Math.min(this.ctl.maxDistance, Math.max(this.ctl.minDistance, to.length()));
    this.tween = { p0: this.cam.position.clone(), p1: to.setLength(l).add(c), t0: performance.now() };
  }

  // ── 그림 ──
  private paper(): any {
    return new THREE.MeshPhongMaterial({ color: "#ffffff", specular: "#000000", shininess: 10 });
  }
  // ── 종이 느낌 ──
  private grains = new Map<string, any>();
  private grain(kind: string) {
    const got = this.grains.get(kind);
    if (got) return got;
    const N = 256;
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const g = c.getContext("2d")!;
    const im = g.createImageData(N, N);
    const h = new Float32Array(N * N);
    const rnd = (() => {
      let x = 77;
      return () => ((x = (x * 16807) % 2147483647) / 2147483647);
    })();
    // 이어 붙여도 표가 안 나는 무늬: 작은 점(랑데뷰의 펠트 결) 또는 짧은 섬유(모조)
    const dab = (x: number, y: number, rx: number, ry: number, a: number, v: number) => {
      const R = Math.ceil(Math.max(rx, ry));
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const u = (i * ca + j * sa) / rx;
        const w = (-i * sa + j * ca) / ry;
        const q = u * u + w * w;
        if (q < 1) h[((y + j + N) % N) * N + ((x + i + N) % N)] += v * (1 - q);
      }
    };
    const R = (n: number) => Math.floor(rnd() * n);
    if (kind === "rdv") for (let i = 0; i < 2600; i++) dab(R(N), R(N), 3 + rnd() * 5, 2 + rnd() * 3, rnd() * 3.14, rnd() - 0.5);
    else if (kind === "mojo") for (let i = 0; i < 3800; i++) dab(R(N), R(N), 3 + rnd() * 5, 0.9 + rnd() * 0.7, rnd() * 3.14, (rnd() - 0.5) * 0.7);
    else for (let i = 0; i < 2600; i++) dab(R(N), R(N), 1.5 + rnd(), 1.5 + rnd(), 0, (rnd() - 0.5) * 0.25);
    for (let i = 0; i < h.length; i++) {
      const v = Math.max(0, Math.min(255, 128 + h[i] * 70));
      im.data.set([v, v, v, 255], i * 4);
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    this.grains.set(kind, t);
    return t;
  }
  private finish(mat: any, fin = "") {
    if (mat.userData.fin === fin || !mat.specular) return;
    mat.userData.fin = fin;
    const F: Record<string, [string, number, string, number]> = {
      //            반사 세기, 모임, 결, 결 깊이
      matte: ["#686868", 11, "", 0],
      snow: ["#343434", 30, "snow", 0.25],
      mojo: ["#000000", 4, "mojo", 0.8],
      rdv: ["#1a1a1a", 10, "rdv", 1.9],
    };
    const [sp, sh, b, k] = F[fin] || ["#000000", 4, "", 0];
    mat.specular.set(sp);
    mat.shininess = sh;
    const t = b ? this.grain(b) : null;
    if (t && this.m) t.repeat.set(this.m.W / 20, this.m.H / 20);
    if (!mat.bumpMap !== !t) mat.needsUpdate = true;
    mat.bumpMap = t;
    mat.bumpScale = k;
  }
  /** 종이 결이 보이게 비스듬히 가까이 */
  feel() {
    if (!this.m) return;
    const { d } = this.pose(false);
    const m = this.m;
    // 펼친 책은 오른쪽 쪽 가운데를 봄
    const open = m.kind === "book" && this.cur > 0 && this.cur < m.sheets.length;
    const q1 = this.root.localToWorld(new THREE.Vector3(open ? m.W * U * 0.5 : 0, 0, -m.H * U * 0.06));
    const pol = 0.98;
    const p1 = new THREE.Vector3(Math.sin(pol) * 0.18, Math.cos(pol), Math.sin(pol)).setLength(d * 0.27).add(q1);
    this.tween = { p0: this.cam.position.clone(), p1, q0: this.ctl.target.clone(), q1, t0: performance.now() };
    this.glowTo = 1;
  }
  private apply(mat: any, f: Face | undefined) {
    if (!f) return;
    this.finish(mat, f.fin);
    mat.userData.key = f.key;
    if (!f.draw) {
      mat.map = null;
      mat.color.set(f.color || "#ffffff");
      mat.needsUpdate = true;
      return;
    }
    const got = this.tex.get(f.key);
    if (got) {
      got.used = ++this.tick;
      if (mat.map !== got.t) {
        mat.map = got.t;
        mat.color.set("#ffffff");
        mat.needsUpdate = true;
      }
      return;
    }
    if (mat.map) {
      mat.map = null;
      mat.needsUpdate = true;
    }
    mat.color.set("#f6f7f9");
    this.load(f).then(() => {
      if (!this.dead && mat.userData.key === f.key && this.tex.has(f.key)) {
        this.apply(mat, f);
        this.dirty = true;
      }
    });
  }
  private load(f: Face): Promise<any> {
    if (!f.draw || this.tex.has(f.key)) return Promise.resolve();
    const w = this.wait.get(f.key);
    if (w) return w;
    this.onBusy(++this.busyN > 0);
    const gen = this.gen;
    const job = f
      .draw(this.px)
      .then((c) => {
        if (this.dead || gen !== this.gen) return;
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        const s = document.createElement("canvas");
        s.width = s.height = 1;
        const g = s.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(c, 0, 0, 1, 1);
        const p = g.getImageData(0, 0, 1, 1).data;
        this.tex.set(f.key, { t, used: ++this.tick, avg: `rgb(${p[0]},${p[1]},${p[2]})` });
        while (this.tex.size > this.keep) {
          let k = "";
          let lo = Infinity;
          this.tex.forEach((v, kk) => v.used < lo && ((lo = v.used), (k = kk)));
          this.tex.get(k)!.t.dispose();
          this.tex.delete(k);
        }
      })
      .catch(() => {})
      .finally(() => {
        this.wait.delete(f.key);
        this.onBusy(--this.busyN > 0);
      });
    this.wait.set(f.key, job);
    return job;
  }

  private clear() {
    this.body.traverse((o: any) => {
      o.geometry?.dispose?.();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((x: any) => x?.dispose?.());
    });
    this.body.clear();
  }
  set(m: Model, keepPage = false) {
    this.gen++;
    this.tex.forEach((x) => x.t.dispose());
    this.tex.clear();
    this.wait.clear();
    this.clear();
    const old = this.m;
    this.m = m;
    this.anim = null;
    this.parts = {};
    this.root.rotation.y = m.kind === "book" && m.top ? -Math.PI / 2 : 0;
    this.body.position.set(0, 0, 0);
    this.body.rotation.set(0, 0, 0);
    if (m.kind === "book") {
      this.cur = keepPage ? Math.min(this.cur, m.sheets.length) : 0;
      this.buildBook(m);
      this.layout(m);
      this.onChange(this.cur, m.sheets.length);
    } else {
      if (!keepPage) this.foldK = this.foldTo = this.flipK = this.flipTo = 0;
      this.buildFold(m);
      this.layFold(m);
    }
    if (!keepPage || !old || old.kind !== m.kind || old.W !== m.W || old.H !== m.H) this.home(false);
    this.dirty = true;
  }

  // ── 책 ──
  private buildBook(m: BookModel) {
    const W = m.W * U;
    const H = m.H * U;
    const P = this.parts;
    // 종이 옆면 결
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 128;
    const g = c.getContext("2d")!;
    for (let i = 0; i < 128; i++) {
      const v = 214 + ((i * 7919) % 37);
      g.fillStyle = `rgb(${v},${v},${v - 3})`;
      g.fillRect(0, i, 8, 1);
    }
    const et = new THREE.CanvasTexture(c);
    et.colorSpace = THREE.SRGBColorSpace;
    // 스프링 앞뒤 PVC 필름: 거의 투명하고 살짝 뿌연 판
    const fc = document.createElement("canvas");
    fc.width = 512;
    fc.height = Math.round((512 * H) / W);
    const fg = fc.getContext("2d")!;
    const gl = fg.createLinearGradient(0, 0, fc.width, fc.height);
    [[0, 0.2], [0.3, 0.26], [0.42, 0.42], [0.54, 0.26], [1, 0.2]].forEach(([q, al]) => gl.addColorStop(q, `rgba(244,248,252,${al})`));
    fg.fillStyle = gl;
    fg.fillRect(0, 0, fc.width, fc.height);
    fg.strokeStyle = "rgba(255,255,255,.75)";
    fg.lineWidth = 3;
    fg.strokeRect(1.5, 1.5, fc.width - 3, fc.height - 3);
    const ft = new THREE.CanvasTexture(fc);
    ft.colorSpace = THREE.SRGBColorSpace;
    const filmMat = new THREE.MeshPhongMaterial({ map: ft, transparent: true, side: THREE.DoubleSide, depthWrite: false, specular: "#6a6a6a", shininess: 40 });
    P.filmMat = filmMat;
    const box = () => {
      const G = new THREE.Group();
      const mk = (mat: any) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
        b.castShadow = b.receiveShadow = true;
        G.add(b);
        return b;
      };
      const low = mk(this.paper());
      const mid = mk(new THREE.MeshLambertMaterial({ map: et }));
      const up = mk(this.paper());
      const top = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.paper());
      top.geometry.rotateX(-Math.PI / 2);
      top.receiveShadow = true;
      G.add(top);
      this.body.add(G);
      const film = new THREE.Mesh(new THREE.PlaneGeometry(W, H), filmMat);
      film.geometry.rotateX(-Math.PI / 2);
      film.visible = false;
      G.add(film);
      return { G, low, mid, up, top, film };
    };
    P.R = box();
    P.L = box();
    P.sheet = [0, 1].map((k) => {
      const geo = new THREE.PlaneGeometry(W, H, NX, 1);
      if (k) {
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      }
      const mat = this.paper();
      mat.side = k ? THREE.BackSide : THREE.FrontSide;
      const s = new THREE.Mesh(geo, mat);
      s.castShadow = s.receiveShadow = true;
      s.frustumCulled = false;
      s.visible = false;
      s.userData.mat = mat;
      this.body.add(s);
      return s;
    });
    // 책등
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    sg.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    sg.setIndex([0, 1, 2, 0, 2, 3]);
    const sm = this.paper();
    sm.side = THREE.DoubleSide;
    P.spine = new THREE.Mesh(sg, sm);
    P.spine.castShadow = true;
    P.spine.visible = m.binding !== "spring";
    this.body.add(P.spine);
    if (m.binding === "perfect") this.apply(sm, m.spine);
    const T = m.sheets.reduce((a, s) => a + s.th, 0) * U;
    if (m.binding === "spring") {
      const r = Math.max(0.062, T / 2 + 0.042);
      const pitch = 0.0847;
      const cnt = Math.floor((H - 0.1) / pitch);
      const inst = new THREE.InstancedMesh(new THREE.TorusGeometry(r, 0.0052, 8, 40), new THREE.MeshStandardMaterial({ color: "#15171c", roughness: 0.45, metalness: 0.35 }), cnt * 2);
      const M = new THREE.Matrix4();
      for (let i = 0; i < cnt; i++)
        for (const s of [0, 1]) {
          M.makeTranslation(0, 0, -((cnt - 1) * pitch) / 2 + i * pitch + (s - 0.5) * 0.021);
          inst.setMatrixAt(i * 2 + s, M);
        }
      inst.castShadow = true;
      P.ring = inst;
      P.ringR = r;
      this.body.add(inst);
    }
    if (m.binding === "saddle") {
      // 호치케스 두 방: 바깥(책등)은 긴 철사, 안쪽(가운데 펼침)은 양 끝이 안으로 접힌 다리
      const metal = new THREE.MeshStandardMaterial({ color: "#d3d9e2", metalness: 0.12, roughness: 0.3 });
      const hole = new THREE.MeshBasicMaterial({ color: "#3a4150" });
      const wire = (len: number) => {
        const g = new THREE.CapsuleGeometry(0.0062, len, 4, 10);
        g.rotateX(Math.PI / 2);
        const w = new THREE.Mesh(g, metal);
        w.castShadow = true;
        return w;
      };
      const L = Math.min(0.16, H * 0.09);
      P.st = [-0.25, 0.25].map((k) => {
        const G = new THREE.Group();
        const crown = wire(L);
        const legs = new THREE.Group();
        for (const e of [-1, 1]) {
          const leg = wire(L * 0.36);
          leg.position.set(e * 0.0016, 0.004, e * L * 0.3);
          leg.rotation.x = e * 0.1; // 끝이 살짝 들림
          leg.rotation.y = e * 0.05;
          const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 16), hole);
          dot.rotation.x = -Math.PI / 2;
          dot.position.set(0, 0.0004, e * L * 0.53);
          legs.add(leg, dot);
        }
        G.add(crown, legs);
        G.userData = { crown, legs };
        G.position.z = H * k;
        this.body.add(G);
        return G;
      });
    }
  }
  private thick(m: BookModel, a: number, b: number) {
    let t = 0;
    for (let i = a; i < b; i++) t += m.sheets[i].th;
    return t * U;
  }
  private coverColor(f: Face) {
    return f.draw ? this.tex.get(f.key)?.avg || "#e8ebf1" : f.color || "#ffffff";
  }
  private stack(m: BookModel, S: any, a: number, b: number, right: boolean, h: number) {
    const W = m.W * U;
    const H = m.H * U;
    S.G.visible = b > a;
    if (b <= a) return;
    const t = this.thick(m, a, b);
    const sg = right ? 1 : -1;
    // 필름 한 장만 있는 쪽은 책상이 비쳐 보임
    const only = b - a === 1 && !!m.sheets[a].film;
    S.film.visible = only;
    S.top.visible = !only;
    // 바닥 쪽 · 위쪽 표지
    const lowI = right ? b - 1 : a;
    const upI = right ? a : b - 1;
    const lo = m.sheets[lowI].cover ? m.sheets[lowI].th * U : 0;
    const hi = m.sheets[upI].cover && upI !== lowI ? m.sheets[upI].th * U : 0;
    const put = (o: any, y: number, th: number) => {
      o.visible = th > 0 && !only;
      if (th > 0) {
        o.scale.set(W, th, H);
        o.position.set((sg * W) / 2, y + th / 2, 0);
      }
    };
    put(S.low, 0, lo);
    put(S.mid, lo, t - lo - hi);
    put(S.up, t - hi, hi);
    if (lo) S.low.material.color.set(this.coverColor(right ? m.sheets[lowI].b : m.sheets[lowI].f));
    if (hi) S.up.material.color.set(this.coverColor(right ? m.sheets[upI].f : m.sheets[upI].b));
    S.top.position.set((sg * W) / 2, t + 0.0012, 0);
    S.film.position.copy(S.top.position);
    // 낮은 쪽은 책등 쪽이 들리고 바깥이 바닥에 닿음
    const lift = Math.max(0, h - t);
    S.G.position.y = lift;
    S.G.rotation.z = -sg * Math.asin(Math.min(0.9, lift / W));
    this.apply(S.top.material, right ? m.sheets[a].f : m.sheets[b - 1].b);
  }
  private layout(m: BookModel) {
    const P = this.parts;
    const n = m.sheets.length;
    const W = m.W * U;
    const H = m.H * U;
    const A = this.anim;
    const fwd = A ? A.to > A.from : true;
    const p = A ? A.p : 0;
    const i = A ? (fwd ? A.from : A.to) : -1; // 넘어가는 장
    const e = A ? ease(fwd ? p : 1 - p) : 0; // 0 = 오른쪽, 1 = 왼쪽
    const lN = A ? i : this.cur;
    const rN = A ? i + 1 : this.cur;
    const mv = A ? m.sheets[i].th * U : 0;
    const tl = this.thick(m, 0, lN) + mv * e;
    const tr = this.thick(m, rN, n) + mv * (1 - e);
    const h = Math.max(tl, tr);
    this.stack(m, P.R, rN, n, true, h - (tr > tl ? mv * (1 - e) : 0));
    this.stack(m, P.L, 0, lN, false, h - (tl >= tr ? mv * e : 0));
    // 넘어가는 장
    const pvc = !!A && !!m.sheets[i].film;
    P.sheet.forEach((s: any, k: number) => {
      s.visible = !!A && !(pvc && k);
      s.material = pvc ? P.filmMat : s.userData.mat;
      s.castShadow = !pvc;
    });
    if (A) {
      const a0 = -Math.asin(Math.min(0.9, Math.max(0, h - tr) / W));
      const a1 = Math.PI + Math.asin(Math.min(0.9, Math.max(0, h - tl) / W));
      const stiff = (m.sheets[i].cover && m.binding !== "saddle") || pvc ? 0.1 : 0.42;
      const pos = P.sheet[0].geometry.attributes.position;
      let x = 0;
      let y = h + 0.003;
      const row = NX + 1;
      const raw = fwd ? p : 1 - p;
      for (let c = 0; c < row; c++) {
        const u = c / NX;
        const lead = fwd ? 1 - u : u; // 들어 올리는 바깥쪽이 먼저
        const k = ease(cl(raw * (1 + stiff) - stiff * lead));
        const th = mix(a0, a1, k);
        for (let r = 0; r < 2; r++) pos.setXYZ(r * row + c, x, Math.max(0.002, y), r ? H / 2 : -H / 2);
        x += (Math.cos(th) * W) / NX;
        y += (Math.sin(th) * W) / NX;
      }
      pos.needsUpdate = true;
      P.sheet[0].geometry.computeVertexNormals();
      P.sheet[1].geometry.attributes.position.array.set(pos.array);
      P.sheet[1].geometry.attributes.position.needsUpdate = true;
      P.sheet[1].geometry.attributes.normal.array.set(P.sheet[0].geometry.attributes.normal.array);
      P.sheet[1].geometry.attributes.normal.needsUpdate = true;
      if (!pvc) {
        this.apply(P.sheet[0].material, m.sheets[i].f);
        this.apply(P.sheet[1].material, m.sheets[i].b);
      }
    }
    // 덮였을 때는 가운데로
    const cen = (k: number) => (k === 0 ? -W / 2 : k === n ? W / 2 : 0);
    this.body.position.x = A ? mix(cen(i), cen(i + 1), e) : cen(this.cur);
    // 책등: 두꺼운 쪽 더미 옆면
    if (P.spine.visible) {
      const right = tr >= tl;
      const hh = right ? tr : tl;
      const q = P.spine.geometry.attributes.position;
      const X = right ? -0.0025 : 0.0025;
      const y0 = right ? 0 : hh;
      const y1 = right ? hh : 0;
      q.setXYZ(0, X, y0, -H / 2);
      q.setXYZ(1, X, y1, -H / 2);
      q.setXYZ(2, X, y1, H / 2);
      q.setXYZ(3, X, y0, H / 2);
      q.needsUpdate = true;
      P.spine.geometry.computeVertexNormals();
      if (m.binding === "saddle") P.spine.material.color.set(this.coverColor(m.sheets[0].f));
    }
    if (P.ring) P.ring.position.y = Math.max(P.ringR * 0.72, h / 2);
    if (P.st) {
      const closed = !A && (this.cur === 0 || this.cur === n);
      const mid = !A && this.cur * 2 === n;
      P.st.forEach((s: any) => {
        s.visible = closed || mid;
        s.userData.crown.visible = closed;
        s.userData.legs.visible = mid;
        s.position.y = closed ? h / 2 : h + 0.0035;
        s.position.x = closed ? (this.cur === 0 ? -0.004 : 0.004) : 0;
      });
    }
    if (!A) for (const k of [this.cur - 2, this.cur - 1, this.cur, this.cur + 1]) if (m.sheets[k]) [m.sheets[k].f, m.sheets[k].b].forEach((f) => f.draw && !this.tex.has(f.key) && !this.wait.has(f.key) && this.load(f).then(() => (this.dirty = true))); // 이미 있는 그림이면 다시 그리지 않음
  }
  private go(to: number, ms = 850) {
    const m = this.m;
    if (!m || m.kind !== "book") return;
    if (this.anim) {
      this.cur = this.anim.to;
      this.anim = null;
    }
    to = Math.max(0, Math.min(m.sheets.length, to));
    if (to === this.cur) return;
    if (this.still) {
      this.cur = to;
      this.layout(m);
    } else {
      // 멀리 건너뛸 때는 바로 앞까지 옮긴 뒤 한 장만 넘김
      if (Math.abs(to - this.cur) > 1) this.cur = to > this.cur ? to - 1 : to + 1;
      this.anim = { from: this.cur, to, p: 0, t0: performance.now(), ms };
    }
    this.dirty = true;
    this.onChange(to, m.sheets.length);
  }
  next = () => this.go((this.anim ? this.anim.to : this.cur) + 1);
  prev = () => this.go((this.anim ? this.anim.to : this.cur) - 1);
  goto(k: number) {
    this.go(k);
  }

  // ── 접는 리플렛 · 낱장 ──
  private buildFold(m: FoldModel) {
    const H = m.H * U;
    const P = this.parts;
    const inM = this.paper();
    const outM = this.paper();
    this.apply(inM, m.inner);
    this.apply(outM, m.outer);
    let x = 0;
    P.p = m.panels.map((w) => {
      const W = w * U;
      const G = new THREE.Group();
      [inM, outM].forEach((mat, k) => {
        const g = new THREE.PlaneGeometry(W, H);
        g.rotateX(k ? Math.PI / 2 : -Math.PI / 2);
        const pos = g.attributes.position;
        const uv = g.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i) + W / 2; // 0..W
          pos.setX(i, px);
          pos.setY(i, k ? -0.0012 : 0.0012);
          const u = (x + px / U) / m.W;
          uv.setXY(i, k ? 1 - u : u, 0.5 - pos.getZ(i) / H);
        }
        const s = new THREE.Mesh(g, mat);
        s.castShadow = s.receiveShadow = true;
        G.add(s);
      });
      x += w;
      this.body.add(G);
      return { G, W };
    });
  }
  private layFold(m: FoldModel) {
    const P = this.parts.p as { G: any; W: number }[];
    const n = P.length;
    const k = this.foldK;
    const gap = 0.007;
    const place = (i: number, x: number, y: number, a: number) => {
      P[i].G.position.set(x, y, 0);
      P[i].G.rotation.z = a;
    };
    const tot = m.W * U;
    let cx = 0;
    if (n === 1) place(0, -tot / 2, 0, 0);
    else if (m.type === "3단 접지") {
      const [a, b] = [P[0].W, P[1].W];
      const k1 = ease(cl(k * 2)); // 안쪽 3이 먼저
      const k2 = ease(cl(k * 2 - 1)); // 그 위로 안쪽 1
      cx = mix(tot / 2, a + b / 2, ease(k));
      place(1, a, 0, 0);
      place(2, a + b, gap * k1, Math.PI * k1);
      // 왼쪽 면은 접힌 자리(오른쪽 끝)를 축으로
      const t = -Math.PI * k2;
      place(0, a - Math.cos(t) * a, 2 * gap * k2 - Math.sin(t) * a, t);
    } else if (n === 2) {
      const a = P[0].W;
      cx = mix(tot / 2, a + P[1].W / 2, ease(k));
      place(1, a, 0, 0);
      const t = -Math.PI * ease(k);
      place(0, a - Math.cos(t) * a, gap * k - Math.sin(t) * a, t);
    } else {
      // 병풍: 번갈아 접힘
      const t = Math.PI * ease(k);
      const lift = Math.sin(t) * P[0].W + gap * (n - 1) * k;
      let x = 0;
      let y = 0;
      for (let i = 0; i < n; i++) {
        // 첫 칸이 맨 위에 남게 다음 칸을 아래로 접어 넣음
        const th = i % 2 ? -t : 0;
        place(i, x, lift + y - gap * i * k, th);
        x += Math.cos(th) * P[i].W;
        y += Math.sin(th) * P[i].W;
      }
      cx = mix(tot / 2, P[0].W / 2, ease(k));
    }
    P.forEach((p) => n > 1 && (p.G.position.x -= cx));
    // 뒤집기
    const f = ease(this.flipK) * Math.PI;
    this.body.rotation.z = f;
    this.body.position.y = 0.01 + (Math.sin(f) * tot) / 2 + (f > 1.6 ? gap * n * k * Math.abs(Math.cos(f)) : 0);
  }
  setFold(k: number) {
    this.foldTo = k;
    this.dirty = true;
    this.onChange(k, 1);
  }
  /** 접힘 · 뒤집힘을 한 번에 (앞표지 · 안쪽 · 뒤표지 버튼) */
  pose2(fold: number, flip: number) {
    this.flipTo = flip;
    this.setFold(fold);
  }
  flip() {
    this.flipTo = this.flipTo ? 0 : 1;
    this.dirty = true;
  }
  get folded() {
    return this.foldTo;
  }

  private last = 0;
  private step(now: number) {
    const dt = Math.min(60, now - this.last);
    this.last = now;
    const m = this.m;
    if (!m) return;
    if (this.tween) {
      const k = ease(cl((now - this.tween.t0) / 520));
      this.cam.position.lerpVectors(this.tween.p0, this.tween.p1, k);
      if (this.tween.q1) this.ctl.target.lerpVectors(this.tween.q0, this.tween.q1, k);
      if (k >= 1) this.tween = null;
      this.dirty = true;
    }
    if (this.glow !== this.glowTo) {
      this.glow = this.glow < this.glowTo ? Math.min(this.glowTo, this.glow + dt / 500) : Math.max(this.glowTo, this.glow - dt / 500);
      const { amb, key, rim } = this.lights;
      amb.intensity = mix(1.8, 1.05, this.glow);
      key.intensity = mix(1.3, 0.45, this.glow);
      rim.intensity = mix(0.5, 3.9, this.glow);
      rim.position.y = mix(4.2, 2.3, this.glow);
      this.dirty = true;
    }
    this.glide();
    this.ctl.update();
    if (this.anim && m.kind === "book") {
      this.anim.p = cl((now - this.anim.t0) / this.anim.ms);
      if (this.anim.p >= 1) {
        this.cur = this.anim.to;
        this.anim = null;
      }
      this.dirty = true;
    }
    if (m.kind === "fold") {
      const mv = (a: number, b: number, ms: number) => (this.still ? b : a < b ? Math.min(b, a + dt / ms) : Math.max(b, a - dt / ms));
      const a = mv(this.foldK, this.foldTo, m.panels.length > 2 ? 1500 : 900);
      const b = mv(this.flipK, this.flipTo, 800);
      if (a !== this.foldK || b !== this.flipK) this.dirty = true;
      this.foldK = a;
      this.flipK = b;
    }
    if (!this.dirty) return;
    this.dirty = false;
    if (m.kind === "book") this.layout(m);
    else this.layFold(m);
    this.r.render(this.scene, this.cam);
  }
}
