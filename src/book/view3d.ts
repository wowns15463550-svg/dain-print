// 파일 검사 · 책 미리보기: 3D 책 (넘기기) · 리플렛 (접기) · 낱장
import * as THREE from "three";
import { makeRoom, type RoomKind } from "./room";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { passing, wheelK } from "./wheel";

/** 한 면의 그림. draw가 없으면 빈 종이 */
export type Face = { key: string; draw?: (px: number) => Promise<HTMLCanvasElement>; color?: string; /** 종이 · 코팅 느낌 */ fin?: string };
export type Sheet = { f: Face; b: Face; th: number; cover?: boolean; /** 반투명 PVC 필름 */ film?: boolean };
export type BookModel = { kind: "book"; W: number; H: number; sheets: Sheet[]; binding: "perfect" | "spring" | "saddle"; spine?: Face; top: boolean; /** 내지 종이 색 (미색 등) — 옆면에도 */ tint?: string };
/** 영상에서 첫 펼침의 왼쪽 · 오른쪽 자리 (화면 비율 0~1) */
export type Spot = { at: number; a: number; l: [number, number]; r: [number, number]; /** 리플렛: 칸마다 아래 가운데, 접는 선마다 위 끝 */ fold?: { out: boolean; panels: [number, number][]; lines: [number, number][]; step: number } };
export type FoldModel = { kind: "fold"; W: number; H: number; /** 안쪽면 기준 왼쪽부터 */ panels: number[]; inner: Face; outer: Face; type: string; /** 작은 명함을 크게 보여 줄 때의 배율 */ zoom?: number };
export type Model = BookModel | FoldModel;

const U = 0.01; // mm → 3D 단위
const NX = 30;
const DESK_W = 14; // 책상 사진 한 장의 폭 (1.4m)
const DW = 20; // 책상 크기 2.0 × 1.3m
const DD = 13;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const cl = (x: number) => Math.min(1, Math.max(0, x));

export class View3D {
  onChange: (cur: number, total: number) => void = () => {};
  onBusy: (b: boolean) => void = () => {};
  /** 장이 넘어가기 시작할 때 (소리) */
  onTurn: (stiff: boolean) => void = () => {};
  onStand: (on: boolean, spin: boolean) => void = () => {};
  private r: any;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private ctl: any;
  private root = new THREE.Group(); // 방향(위로 넘김) 회전
  private body = new THREE.Group();
  private rack = new THREE.Group(); // 책을 세울 때 돌리는 틀
  private up = 0; // 0 = 눕힘, 1 = 세움
  private upTo = 0;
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
  /** 접는 선 표시 */
  private creases = true;
  showCreases(on: boolean) {
    this.creases = on;
    this.dirty = true;
  }
  private tween: { p0: any; p1: any; t0: number; q0?: any; q1?: any; /** 책 둘레를 돌아서 */ orbit?: boolean } | null = null;
  private lights: any = {};
  private glow = 0; // 0 = 평소 빛, 1 = 옆에서 비추는 빛 (종이 질감)
  private glowTo = 0;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private px: number;
  private keep: number;
  private floor: any;
  private desk: any = null;
  private edge: any = null;
  private room: ReturnType<typeof makeRoom> | null = null;
  private roomKind: RoomKind = "home";
  /** 첫 펼침 안내: 왼쪽 · 오른쪽 이름표를 책 아래 끝에 붙여 둠 */
  private tags: HTMLElement[] = [];
  track(els: HTMLElement[]) {
    this.tags = els;
    this.dirty = true;
  }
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
    // 세워서 돌려 볼 때 보는 쪽을 밝혀 주는 빛
    const head = new THREE.DirectionalLight("#ffffff", 0);
    this.scene.add(head, head.target);
    this.lights = { amb, key, rim, head };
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
    this.scene.add(floor, this.rack);
    this.rack.add(this.root);
    this.root.add(this.body);
    this.ctl = new OrbitControls(this.cam, this.r.domElement);
    Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.12, enablePan: true, screenSpacePanning: false, maxPolarAngle: 1.45, rotateSpeed: 0.7 });
    this.ctl.addEventListener("change", () => (this.dirty = true));
    this.ctl.addEventListener("start", () => this.spin(false));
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
      if (Math.hypot(e.clientX - dx, e.clientY - dy) > 7 || performance.now() - dt > 450 || !this.m || this.upTo) return;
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
    if (this.filming) return;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    this.r.setSize(w, h);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    if (this.upTo) this.stand(this.face, false);
    else this.home(false);
  }
  /** 책상 배경: 위에서 찍은 사진을 바닥에 깔아 놓음 (책을 돌리면 책상도 같이 돎) */
  setDesk(url: string) {
    if (url === this.deskUrl) return;
    this.deskUrl = url;
    for (const o of [this.desk, this.edge]) {
      if (!o) continue;
      this.scene.remove(o);
      o.material.uniforms?.map?.value?.dispose();
      o.material.dispose();
      o.geometry.dispose();
    }
    this.desk = this.edge = null;
    // 나무 책상 · 린넨은 집 같은 방, 작업대는 사무실. '기본' 배경에서는 방을 치움
    const want: RoomKind | "" = !url ? "" : /mat/.test(url) ? "shop" : "home";
    if (this.room && this.roomKind !== want) {
      this.scene.remove(this.room.group);
      this.room.dispose();
      this.room = null;
      this.scene.background = null;
      this.scene.onBeforeRender = () => {};
    }
    this.floor.material.opacity = url ? 0.4 : 0.22;
    this.floor.scale.set(url ? DW / 80 : 1, url ? DD / 80 : 1, 1); // 그림자는 책상 위에만
    this.ctl.maxPolarAngle = url ? 1.5 : 1.45;
    this.dirty = true;
    if (!url) return;
    const kind = /mat/.test(url) ? "mat" : /linen/.test(url) ? "linen" : "wood";
    // 모서리가 둥근 책상
    const R = 0.35;
    const sh = new THREE.Shape();
    const [hx, hy] = [DW / 2, DD / 2];
    sh.moveTo(-hx + R, -hy).lineTo(hx - R, -hy);
    sh.absarc(hx - R, -hy + R, R, -Math.PI / 2, 0, false);
    sh.absarc(hx - R, hy - R, R, 0, Math.PI / 2, false);
    sh.absarc(-hx + R, hy - R, R, Math.PI / 2, Math.PI, false);
    sh.absarc(-hx + R, -hy + R, R, Math.PI, Math.PI * 1.5, false);
    const load = (u: string, ok: (t: any) => void) =>
      new THREE.TextureLoader().load(u, (t: any) => {
        if (this.dead || this.deskUrl !== url) return t.dispose();
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.wrapS = THREE.MirroredRepeatWrapping;
        t.anisotropy = 8;
        ok(t);
        this.dirty = true;
      });
    load(url, (t) => {
      t.wrapT = THREE.MirroredRepeatWrapping;
      // 위에서 똑바로 찍은 책상 사진을 윗면에 깔아서 어느 쪽에서 봐도 늘어나지 않음
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: t }, props: { value: kind === "mat" ? 0 : 1 }, zm: { value: 1 } },
        vertexShader: "varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
        fragmentShader: `uniform sampler2D map; uniform float props; uniform float zm; varying vec3 w;
          void main(){ vec2 p = vec2(w.x, -w.z) / ${DESK_W.toFixed(1)} / zm;
            vec3 one = texture2D(map, p + .5).rgb;
            // 사진 바깥은 물건이 없는 가운데 부분을 거울처럼 이어 붙임
            vec2 lo = vec2(.28, .32), sz = vec2(.38, .56);
            vec2 q = p / sz; vec2 f = abs(mod(q, 2.) - 1.);
            vec3 more = textureGrad(map, lo + f * sz, dFdx(p), dFdy(p)).rgb;
            vec2 e = smoothstep(vec2(.468), vec2(.5), abs(p));
            vec3 c = mix(one, more, props * max(e.x, e.y));
            // 작업대: 회색 책상 위에 깔린 매트
            vec2 d = abs(w.xz) - vec2(${(DW / 2 - 0.9).toFixed(2)}, ${(DD / 2 - 0.9).toFixed(2)});
            float o = max(d.x, d.y);
            vec3 bench = vec3(.80, .82, .84) * (1. - .28 * (1. - smoothstep(0., .22, o)));
            if (props < .5) c = mix(c, bench, smoothstep(-.012, .012, o));
            gl_FragColor = vec4(c * (1. - .1 * smoothstep(4., 11., length(w.xz))), 1.); }`,
      });
      this.desk = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10), mat);
      this.desk.rotation.x = -Math.PI / 2;
      this.desk.position.y = -0.01;
      this.desk.renderOrder = -1;
      // 책상 옆면 (린넨은 천을 씌운 상판)
      const deep = kind === "linen" ? 0.55 : 0.42;
      const g = new THREE.ExtrudeGeometry(sh, { depth: deep, bevelEnabled: false, curveSegments: 10 });
      this.edge = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: kind === "wood" ? "#C79A66" : kind === "linen" ? "#EDE8DE" : "#B9BEC4" }));
      this.edge.rotation.x = -Math.PI / 2;
      this.edge.position.y = -0.014 - deep;
      this.scene.add(this.desk, this.edge);
    });
    if (!this.room) {
      const room = makeRoom(() => (this.dirty = true), () => this.dead, want as RoomKind);
      this.roomKind = want as RoomKind;
      this.room = room;
      this.scene.add(room.group);
      this.scene.background = new THREE.Color(want === "shop" ? "#DDE0E2" : "#E6E1DA");
      this.scene.onBeforeRender = (_r: any, _s: any, cam: any) => room.face(cam);
    }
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
  private pose(topView: boolean | "room") {
    const m = this.m!;
    const { w, h } = this.span();
    const tan = Math.tan((this.cam.fov * Math.PI) / 360);
    const room = topView === "room"; // 의자에 앉아서 보는 높이: 책상 너머로 방이 보임
    const near = Math.max((h * 0.55) / tan, (w * 0.55) / tan / this.cam.aspect) + h * 0.3;
    const d = room ? Math.max(near * 1.25, 21) : near;
    const pol = room ? 1.35 : topView ? 0.02 : 0.56;
    const az = room ? 0.16 : topView || m.kind === "fold" ? 0 : -0.035;
    const at = new THREE.Vector3(0, room ? d * 0.23 : 0, 0);
    return { d, at, to: new THREE.Vector3(Math.sin(pol) * Math.sin(az) * d, Math.cos(pol) * d, Math.sin(pol) * Math.cos(az) * d).add(at) };
  }
  // ── 책 세워서 돌려 보기 ──
  private face: "front" | "spine" | "back" = "front";
  private standAt(v: "front" | "spine" | "back") {
    const m = this.m as BookModel;
    const { w, h } = this.span();
    const W = w / (m.top ? 1 : 2);
    const Hh = m.top ? h / 2 : h;
    const tan = Math.tan((this.cam.fov * Math.PI) / 360);
    const base = Math.max((Hh * 0.68) / tan, (Math.hypot(W, 0.3) * 0.62) / tan / this.cam.aspect) + W * 0.35;
    const lid = this.ctl.maxPolarAngle;
    // 책등: 얇으면 더 가까이. 상철은 책등이 위에 있어서 위에서 내려다봄
    const [az, pol, d] = v === "front" ? [-0.62, m.top ? 0.98 : 1.27, base] : v === "back" ? [Math.PI + 0.62, m.top ? 0.98 : 1.27, base] : m.top ? [-0.3, 0.5, base * 0.95] : [-1.36, 1.2, base * 1.12];
    const q = new THREE.Vector3(0, Hh / 2, 0);
    const p = Math.min(pol, lid);
    return { q, base, to: new THREE.Vector3(Math.sin(p) * Math.sin(az) * d, Math.cos(p) * d, Math.sin(p) * Math.cos(az) * d).add(q) };
  }
  get standing() {
    return this.upTo > 0;
  }
  private spinNext = false;
  /** 책을 덮어 세우고 앞 · 책등 · 뒤를 봄 */
  stand(v: "front" | "spine" | "back" = "front", smooth = true, spin = false) {
    const m = this.m;
    if (!m || m.kind !== "book") return;
    this.face = v;
    if (this.anim || this.cur) {
      this.anim = null;
      this.cur = 0;
      this.onChange(0, m.sheets.length);
    }
    this.upTo = 1;
    this.glowTo = 0;
    this.wz = 0;
    const { q, base, to } = this.standAt(v);
    this.ctl.minDistance = base * 0.14;
    this.ctl.maxDistance = this.deskUrl ? Math.max(base * 1.9, 30) : base * 1.4;
    this.ctl.screenSpacePanning = true;
    this.ctl.autoRotate = false;
    this.spinNext = spin && !this.still;
    if (smooth && !this.still) this.tween = { p0: this.cam.position.clone(), p1: to, q0: this.ctl.target.clone(), q1: q, t0: performance.now(), orbit: true };
    else {
      this.up = 1;
      this.tween = null;
      this.ctl.target.copy(q);
      this.cam.position.copy(to);
      this.ctl.update();
    }
    this.onStand(true, false);
    this.dirty = true;
  }
  /** 천천히 한 바퀴 */
  spin(on: boolean) {
    if (!this.upTo || this.ctl.autoRotate === on) return;
    this.ctl.autoRotate = on;
    this.ctl.autoRotateSpeed = 3;
    this.onStand(true, on);
  }
  private lay() {
    this.spinNext = false;
    this.ctl.autoRotate = false;
    this.ctl.screenSpacePanning = false;
    if (!this.upTo) return;
    this.upTo = 0;
    if (this.still) this.up = 0;
    this.onStand(false, false);
  }
  /** 처음 보던 자리로 */
  home(smooth = true, topView: boolean | "room" = false) {
    if (!this.m) return;
    const { d, to, at } = this.pose(topView);
    this.lay();
    if (!smooth) this.up = 0;
    this.ctl.minDistance = d * 0.16;
    this.ctl.maxDistance = this.deskUrl ? Math.max(d * 1.9, 30) : d * 1.3; // 물러나면 방이 보임
    this.wz = 0;
    this.glowTo = 0;
    if (smooth && !this.still) this.tween = { p0: this.cam.position.clone(), p1: to, q0: this.ctl.target.clone(), q1: at, t0: performance.now(), orbit: this.up > 0 };
    else {
      this.ctl.target.copy(at);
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
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    if (this.upTo) pl.setFromNormalAndCoplanarPoint(this.cam.getWorldDirection(new THREE.Vector3()), this.ctl.target);
    this.wp = ray.ray.intersectPlane(pl, new THREE.Vector3());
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
    if (this.upTo) {
      const { q, base } = this.standAt(this.face);
      const n = cl(1 - this.cam.position.distanceTo(this.ctl.target) / base);
      const R = q.y * Math.min(1, n * 1.6 + 0.02);
      const off = this.ctl.target.clone().sub(q);
      if (off.length() > R + 1e-5) {
        const mv = off.clone().setLength(R).sub(off);
        this.ctl.target.add(mv);
        this.cam.position.add(mv);
        this.dirty = true;
      }
      if (this.panning !== null) {
        this.panning = null;
        this.ctl.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        this.ctl.mouseButtons.RIGHT = THREE.MOUSE.PAN;
        this.ctl.touches.ONE = THREE.TOUCH.ROTATE;
        this.r.domElement.style.cursor = "grab";
      }
      return;
    }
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
    if (t && this.m) {
      const z = (this.m.kind === "fold" && this.m.zoom) || 1;
      t.repeat.set(this.m.W / 20 / z, this.m.H / 20 / z);
    }
    if (!mat.bumpMap !== !t) mat.needsUpdate = true;
    mat.bumpMap = t;
    mat.bumpScale = k;
  }
  /** 종이 결이 보이게 비스듬히 가까이 */
  feel() {
    if (!this.m) return;
    if (this.upTo) this.home(false);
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
    if (m.tint) {
      g.globalCompositeOperation = "multiply";
      g.fillStyle = m.tint;
      g.fillRect(0, 0, 8, 128);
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
      // 세워서 돌려 볼 때 보이는 바닥 쪽 면 (뒤표지)
      const bot = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.paper());
      bot.geometry.rotateX(Math.PI / 2);
      const bu = bot.geometry.attributes.uv;
      for (let i = 0; i < bu.count; i++) bu.setXY(i, 1 - bu.getX(i), 1 - bu.getY(i));
      bot.visible = false;
      G.add(bot);
      return { G, low, mid, up, top, film, bot };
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
    S.bot.visible = right && this.up > 0 && a === 0;
    if (S.bot.visible) {
      S.bot.position.set(W / 2, -0.0012, 0);
      this.apply(S.bot.material, m.sheets[b - 1].b);
    }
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
    if (this.upTo) this.home();
    if (to === this.cur) return;
    this.onTurn(!!m.sheets[Math.min(to, this.cur)]?.cover || !!m.sheets[Math.min(to, this.cur)]?.film);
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
    // 접는 선: 칸 오른쪽 끝마다 분홍 점선 (양면)
    const z = m.zoom || 1;
    P.crease = new THREE.MeshBasicMaterial({ color: "#E5006D", transparent: true, side: THREE.DoubleSide, depthWrite: false });
    // 진한 바탕에서도 보이게 분홍 점선 밑에 흰 선
    P.under = new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, side: THREE.DoubleSide, depthWrite: false });
    P.p.slice(0, -1).forEach(({ G, W }: any) => {
      const base = new THREE.PlaneGeometry(0.019 * z, H);
      base.rotateX(-Math.PI / 2);
      for (const y of [0.0032, -0.0032]) {
        const u = new THREE.Mesh(base, P.under);
        u.position.set(W, y, 0);
        u.renderOrder = 3;
        G.add(u);
        (P.lines ||= []).push(u);
      }
      const step = 0.08 * z;
      const N = Math.floor(H / step);
      const one = new THREE.PlaneGeometry(0.011 * z, step * 0.64);
      one.rotateX(-Math.PI / 2);
      const line = new THREE.InstancedMesh(one, P.crease, N * 2);
      const M = new THREE.Matrix4();
      for (let i = 0; i < N * 2; i++) line.setMatrixAt(i, M.makeTranslation(W, i < N ? 0.004 : -0.004, -H / 2 + (H - N * step) / 2 + ((i % N) + 0.5) * step));
      line.renderOrder = 4;
      line.frustumCulled = false;
      G.add(line);
      (P.lines ||= []).push(line);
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
    if (this.parts.crease) {
      const a = this.creases ? cl(1.15 - k * 1.5) : 0;
      this.parts.crease.opacity = a;
      this.parts.under.opacity = a * 0.85;
      (this.parts.lines || []).forEach((l: any) => (l.visible = a > 0.01));
    }
    // 뒤집기
    const f = ease(this.flipK) * Math.PI;
    this.body.rotation.z = f;
    this.body.position.y = 0.01 + (Math.sin(f) * tot) / 2 + (f > 1.6 ? gap * n * k * Math.abs(Math.cos(f)) : 0);
  }
  setFold(k: number) {
    if (k !== this.foldTo) this.onTurn(true);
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
    this.onTurn(false);
    this.flipTo = this.flipTo ? 0 : 1;
    this.dirty = true;
  }
  get folded() {
    return this.foldTo;
  }

  private last = 0;
  private step(now: number) {
    if (this.filming) return void (this.last = now);
    const dt = Math.min(60, now - this.last);
    this.last = now;
    const m = this.m;
    if (!m) return;
    if (this.tween) {
      const tw = this.tween;
      const k = ease(cl((now - tw.t0) / (tw.orbit ? 900 : 520)));
      if (tw.q1) this.ctl.target.lerpVectors(tw.q0, tw.q1, k);
      if (tw.orbit) {
        // 책을 뚫고 지나가지 않게 둘레를 따라 돎
        const a = new THREE.Spherical().setFromVector3(tw.p0.clone().sub(tw.q0));
        const b = new THREE.Spherical().setFromVector3(tw.p1.clone().sub(tw.q1));
        let dt = b.theta - a.theta;
        dt -= Math.round(dt / (2 * Math.PI)) * 2 * Math.PI;
        this.cam.position.setFromSphericalCoords(mix(a.radius, b.radius, k), mix(a.phi, b.phi, k), a.theta + dt * k).add(this.ctl.target);
      } else this.cam.position.lerpVectors(tw.p0, tw.p1, k);
      if (k >= 1) {
        this.tween = null;
        if (this.spinNext) this.spin(true);
        this.spinNext = false;
      }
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
    if (this.up !== this.upTo) {
      this.up = this.still ? this.upTo : this.up < this.upTo ? Math.min(1, this.up + dt / 900) : Math.max(0, this.up - dt / 900);
      this.dirty = true;
    }
    this.glide();
    this.ctl.update(this.tween ? 0 : dt / 1000);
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
    this.draw(m);
    this.stick();
  }
  private draw(m: Model) {
    if (m.kind === "book") this.layout(m);
    else this.layFold(m);
    const a = ease(this.up) * (Math.PI / 2);
    const hh = this.span().h / (m.kind === "book" && m.top ? 2 : 1);
    this.rack.rotation.x = a;
    this.rack.position.set(0, (Math.sin(a) * hh) / 2, m.kind === "book" ? (-Math.sin(a) * this.thick(m, 0, m.sheets.length)) / 2 : 0);
    // 눈금 매트는 명함을 키운 만큼 같이 키워야 1cm 눈금이 맞음
    if (this.desk) this.desk.material.uniforms.zm.value = this.desk.material.uniforms.props.value ? 1 : (m.kind === "fold" && m.zoom) || 1;
    this.lights.head.intensity = ease(this.up) * 0.95;
    this.lights.head.position.copy(this.cam.position);
    this.lights.head.target.position.copy(this.ctl.target);
    this.r.render(this.scene, this.cam);
  }

  // ── 넘기는 영상 ──
  private filming = false;
  /**
   * 영상 한 편을 한 장면씩 그림. 화면 시간이 아니라 영상 시간으로 움직여서 느린 기기에서도 끊기지 않음.
   * 책: 세워서 한 바퀴 → 눕혀서 표지를 열고 끝까지 넘김 / 리플렛: 펼치고 뒤집고 다시 접음 / 낱장: 앞 · 뒤
   */
  async film(w: number, h: number, fps: number, room: { x: number; y: number; k: number; up: number }, sink: (cv: HTMLCanvasElement, t: number, total: number, spot: Spot | null, board: number, memo: number) => Promise<boolean>): Promise<{ turns: { t: number; stiff: boolean }[]; ok: boolean } | null> {
    const m = this.m;
    if (!m || this.filming) return null;
    const gen = this.gen;
    const keep = { cur: this.cur, fold: this.foldTo, flip: this.flipTo, creases: this.creases };
    this.creases = true;
    this.filming = true;
    this.anim = this.tween = null;
    this.spinNext = this.ctl.autoRotate = false;
    this.glow = this.glowTo = this.wz = 0;
    const { amb, key, rim } = this.lights;
    [amb.intensity, key.intensity, rim.intensity] = [1.8, 1.3, 0.5];
    rim.position.y = 4.2;
    this.r.setPixelRatio(1);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    // 사양 글이 들어갈 자리만큼 책을 옆이나 아래로 비켜 놓음
    this.cam.setViewOffset(w, h, -room.x * w, -room.y * h, w, h);
    this.cam.updateProjectionMatrix();
    let gone = 1e9; // 사양이 사라지기 시작하는 때 (책장을 넘기기 시작할 때)
    let quick = 1e9; // 참고용 안내가 사라지기 시작하는 때 (빨리 넘기기 시작할 때)
    const boardOn = room.up !== 1 || room.x !== 0;
    const holds: { at: number; a: number; b: number }[] = [];

    type Act = { a: number; b: number; f: (k: number) => void; ready?: () => Promise<any> };
    const acts: Act[] = [];
    const turns: { t: number; stiff: boolean }[] = [];
    type Eye = { t: number; r: number; phi: number; th: number; q: any };
    const eyes: Eye[] = [];
    const eye = (t: number, to: any, q: any, th?: number, k = 1) => {
      const s = new THREE.Spherical().setFromVector3(to.clone().sub(q));
      eyes.push({ t, r: s.radius * k, phi: s.phi, th: th ?? s.theta, q: q.clone() });
    };
    let T = 0;
    if (m.kind === "book") {
      const n = m.sheets.length;
      this.cur = 0;
      this.up = this.upTo = 1;
      const st = this.standAt("front");
      const lie = this.pose(false);
      const th0 = -0.62;
      const TAU = Math.PI * 2;
      const spin = 3.4;
      eye(0, st.to, st.q, th0, room.up);
      eye(0.5, st.to, st.q, th0, room.up);
      eye(0.5 + spin, st.to, st.q, th0 - TAU, room.up);
      T = 0.5 + spin + 0.15;
      acts.push({ a: T, b: T + 1.1, f: (k) => (this.up = 1 - k) });
      eye(T, st.to, st.q, th0 - TAU, room.up);
      eye(T + 1.2, lie.to, lie.at, -0.14 - TAU, 1.04);
      T += 1.45;
      // 첫 장을 넘긴 자리는 오래 보여 주고(왼쪽 · 오른쪽 확인), 그 뒤는 빠르게
      const go: [number, number, number][] = [];
      const s0 = m.sheets[0].film ? 2 : 1; // 스프링은 필름을 넘긴 다음이 첫 장
      if (s0 > 1) go.push([1, 0.7, 0.35]);
      for (const [i, ms, rest] of [[s0, 0.95, 2.4], [s0 + 1, 0.75, 1.2]]) if (i < n) go.push([i, ms, rest]), holds.push({ at: i, a: 0, b: 0 });
      const from = Math.min(n - 1, s0 + 1);
      const mid = Math.max(0, n - 2 - from);
      const q = Math.min(8, mid);
      for (let i = 1; i <= q; i++) go.push([from + Math.round((mid * i) / q), 0.36, 0.02]);
      if (n - 1 > from) go.push([n - 1, 0.45, 0.25]);
      go.push([n, 0.7, 0.9]);
      const t0 = T;
      gone = t0;
      let was = 0;
      for (const [to, ms, rest] of go) {
        if (to <= was) continue;
        was = to;
        if (quick > 1e8 && to > s0 + 1) quick = T;
        const s = m.sheets[to - 1];
        turns.push({ t: T, stiff: !!s.cover || !!s.film });
        acts.push({
          a: T,
          b: T + ms,
          ready: () => Promise.all([to - 2, to - 1, to, to + 1].flatMap((i) => (m.sheets[i] ? [this.load(m.sheets[i].f), this.load(m.sheets[i].b)] : []))),
          f: (k) => {
            this.cur = k >= 1 ? to : to - 1;
            this.anim = k >= 1 ? null : { from: to - 1, to, p: k, t0: 0, ms: 0 };
          },
        });
        const hd = holds.find((x) => x.at === to);
        if (hd) [hd.a, hd.b] = [T + ms * 0.8, T + ms + rest];
        T += ms + rest;
      }
      eye(t0, lie.to, lie.at, -0.14 - TAU, 1.04);
      eye(T, lie.to, lie.at, 0.1 - TAU, 1);
      await Promise.all([...m.sheets.slice(0, 2), m.sheets[n - 1]].flatMap((s) => [this.load(s.f), this.load(s.b)]).concat(m.spine ? [this.load(m.spine)] : []));
    } else {
      const lie = this.pose(false);
      const flat = m.panels.length < 2;
      this.up = this.upTo = 0;
      this.foldK = flat ? 0 : 1;
      this.flipK = 0;
      const run = (ms: number, rest: number, f: (k: number) => void, stiff = false) => {
        turns.push({ t: T, stiff });
        acts.push({ a: T, b: T + ms, f });
        T += ms + rest;
      };
      T = boardOn ? 3 : flat ? 1.7 : 1.1; // 사양을 읽을 시간
      gone = T;
      // 리플렛은 접히는 자리가 가장 중요: 안쪽 · 겉면 모두 펼친 채로 멈춰 접는 선과 칸 폭을 보여 주고, 접을 때는 한 칸씩 천천히
      const show = (sec: number) => holds.push({ at: 0, a: T - sec, b: T });
      if (!flat) run(m.panels.length > 2 ? 1.9 : 1.3, 3, (k) => (this.foldK = 1 - k), true), show(3);
      const back = !!m.outer.draw || !flat;
      if (back) run(1.1, flat ? 1.7 : 2.8, (k) => (this.flipK = k)), flat || show(2.8);
      if (back && !flat) run(1, 0.3, (k) => (this.flipK = 1 - k));
      if (m.type === "3단 접지") {
        for (const s of [1, 2]) {
          holds.push({ at: s, a: T - 0.2, b: T + 1.7 });
          run(1.2, 0.6, (k) => (this.foldK = (s - 1 + k) / 2), true);
        }
        T += 0.5;
      } else if (!flat) {
        holds.push({ at: 3, a: T - 0.2, b: T + 1.9 });
        run(1.7, 0.9, (k) => (this.foldK = k), true);
      }
      if (flat && back) run(1.1, 0.9, (k) => (this.flipK = 1 - k));
      quick = turns[1]?.t ?? gone + 2.6; // 낱장 · 리플렛은 두 번째 움직임부터
      if (flat && !back) T += 4;
      const far = flat ? 1.3 : 1.05;
      eye(0, lie.to, lie.at, -0.42, far);
      if (flat) eye(T * 0.55, lie.to, lie.at, 0.04, 1.12);
      else eye(gone + 2, lie.to, lie.at, -0.1, 1.06), eye(T - 4, lie.to, lie.at, 0.08, 1.06);
      eye(T, lie.to, lie.at, 0.32, far);
      await Promise.all([this.load(m.inner), this.load(m.outer)]);
    }
    const total = T + 1.8; // 끝 화면
    const N = Math.round(total * fps);
    let ok = true;
    const done = new Set<Act>();
    const open = new Set<Act>();
    try {
      for (let i = 0; i < N; i++) {
        const t = i / fps;
        for (const x of acts) {
          if (done.has(x) || t < x.a) continue;
          if (!open.has(x)) {
            open.add(x);
            await x.ready?.();
          }
          const k = cl((t - x.a) / (x.b - x.a));
          x.f(k);
          if (k >= 1) done.add(x);
        }
        if (gen !== this.gen || this.dead) {
          ok = false;
          break;
        }
        let j = 0;
        while (j < eyes.length - 2 && t >= eyes[j + 1].t) j++;
        const [A, B] = [eyes[j], eyes[j + 1]];
        const u = cl((t - A.t) / Math.max(0.001, B.t - A.t));
        const k = u * u * (3 - 2 * u);
        const q = A.q.clone().lerp(B.q, k);
        // 사양이 사라지면 책이 가운데로 돌아오며 커짐
        const v = cl((t - gone) / 1.1);
        const near = v * v * (3 - 2 * v);
        this.cam.setViewOffset(w, h, -room.x * w * (1 - near), -room.y * h * (1 - near), w, h);
        const back = mix(room.k * (room.x && m.kind === "fold" ? 1.15 : 1), 1, near);
        this.cam.position.setFromSphericalCoords(mix(A.r, B.r, k) * back, mix(A.phi, B.phi, k), mix(A.th, B.th, k)).add(q);
        this.ctl.target.copy(q);
        this.cam.lookAt(q);
        this.draw(m);
        if (!(await sink(this.r.domElement, t, total, this.spotAt(holds, t), 1 - cl((t - gone) / 0.6), 1 - cl((t - quick) / 0.4))) || this.dead) {
          ok = false;
          break;
        }
      }
    } finally {
      this.filming = false;
      this.creases = keep.creases;
      this.cam.clearViewOffset();
      if (!this.dead) {
        this.anim = null;
        this.up = this.upTo = 0;
        this.onStand(false, false);
        if (this.m?.kind === "book") {
          this.cur = Math.min(gen === this.gen ? keep.cur : this.cur, this.m.sheets.length);
          this.onChange(this.cur, this.m.sheets.length);
        } else {
          [this.foldK, this.flipK] = [this.foldTo, this.flipTo] = [keep.fold, keep.flip];
        }
        this.resize();
        this.home(false);
      }
    }
    return { turns, ok };
  }
  private stick() {
    if (!this.tags.length) return;
    if (this.m?.kind === "fold") {
      const s = this.foldSpot();
      const n = s.panels.length;
      const show = this.creases && this.foldK < 0.02 && (this.flipK < 0.02 || this.flipK > 0.98);
      const [W, H] = [this.el.clientWidth, this.el.clientHeight];
      this.tags.forEach((t, i) => {
        const [x, y] = i < n ? s.panels[i] : s.lines[i - n] || [0, 0];
        const half = t.offsetWidth / 2 + 4;
        t.dataset.out = s.out ? "1" : "";
        t.style.visibility = show && x > 0 && x < 1 ? "visible" : "hidden";
        t.style.left = `${Math.min(W - half, Math.max(half, x * W))}px`;
        t.style.top = `${Math.min(H - 118, Math.max(i < n ? 60 : 30, y * H))}px`;
      });
      return;
    }
    if (this.m?.kind !== "book") return;
    const [l, r] = this.edges();
    [l, r].forEach(([x, y], i) => {
      const t = this.tags[i];
      if (!t) return;
      const W = this.el.clientWidth;
      const half = t.offsetWidth / 2 + 6;
      t.style.left = `${Math.min(W - half, Math.max(half, x * W))}px`;
      t.style.top = `${Math.min(this.el.clientHeight - (W < 640 ? 190 : 108), Math.max(120, y * this.el.clientHeight - 14))}px`;
    });
  }
  /** 지금 보이는 면에서 칸(아래 가운데) · 접는 선(위 끝)의 화면 자리, 왼쪽부터 */
  private foldSpot(step = 0) {
    const out = this.flipK > 0.5;
    const P = (this.parts.p || []) as { G: any; W: number }[];
    const h = (this.m!.H * U) / 2;
    this.scene.updateMatrixWorld();
    const at = (G: any, x: number, z: number): [number, number] => {
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(G.matrixWorld).project(this.cam);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    const panels = P.map((p) => at(p.G, p.W / 2, h));
    const lines = P.slice(0, -1).map((p) => at(p.G, p.W, -h));
    if (out) panels.reverse(), lines.reverse();
    return { out, panels, lines, step };
  }
  /** 펼친 왼쪽 · 오른쪽 쪽의 아래 끝 (화면 비율 0~1). 상철은 위 · 아래 */
  private edges(): [[number, number], [number, number]] {
    const m = this.m as BookModel;
    const { w, h } = this.span();
    this.cam.updateMatrixWorld();
    const at = (X: number, Z: number): [number, number] => {
      const v = new THREE.Vector3(X, 0.03, Z).project(this.cam);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    return m.top ? [at(0, -h / 2), at(0, h / 2)] : [at(-w / 4, h / 2), at(w / 4, h / 2)];
  }
  private spotAt(holds: { at: number; a: number; b: number }[], t: number): Spot | null {
    const x = holds.find((y) => t >= y.a && t <= y.b);
    if (!x) return null;
    if (this.m?.kind === "fold") return { at: x.at, a: Math.min(1, (t - x.a) / 0.25, (x.b - t) / 0.2), l: [0, 0], r: [0, 0], fold: this.foldSpot(x.at) };
    const [l, r] = this.edges();
    return { at: x.at, a: Math.min(1, (t - x.a) / 0.25, (x.b - t) / 0.2), l, r };
  }
}
