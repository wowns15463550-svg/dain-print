// '작업대' 배경의 사무실: 책상 · 의자 · 모니터 · 출력기 · 책장을 그림이 아니라 진짜 입체로 만듦 (단위 1 = 10cm)
// 자리: x = 벽을 따라 옆으로, y = 바닥에서 위로, z = 벽에서 방 안쪽으로
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

type Turn = { rx?: number; ry?: number; rz?: number };
/** 모양을 색과 함께 한 덩어리로 모음 (그리기 한 번이라 휴대폰에서도 가벼움) */
class Pile {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  base = new THREE.Matrix4();
  put(geo: any, color: string, x: number, y: number, z: number, t: Turn = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0)).setPosition(x, y, z).premultiply(this.base);
    g.applyMatrix4(m);
    const k = new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);
    const [a, b] = [g.attributes.position.array, g.attributes.normal.array];
    for (let i = 0; i < a.length; i += 3) this.p.push(a[i], a[i + 1], a[i + 2]), this.n.push(b[i], b[i + 1], b[i + 2]), this.c.push(k.r, k.g, k.b);
    g.dispose();
    geo.dispose();
  }
  /** 상자: y는 아랫면 */
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, t: Turn = {}) {
    this.put(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, t);
  }
  tube(color: string, x: number, y: number, z: number, r: number, h: number, r2 = r, t: Turn = {}) {
    this.put(new THREE.CylinderGeometry(r2, r, h, 20), color, x, y + h / 2, z, t);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("tint", new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

/** 화면 · 화이트보드 · 시계 그림 한 장 [왼쪽, 위, 폭, 높이] (1024 기준) */
const ART = { doc: [0, 0, 512, 300], list: [512, 0, 512, 300], board: [0, 310, 800, 420], clock: [810, 310, 200, 200], panel: [810, 520, 200, 130], cal: [0, 740, 200, 270] } as const;
function artwork() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1024;
  const g = cv.getContext("2d")!;
  const R = (c: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = c), g.fillRect(x, y, w, h));
  // 모니터 1: 책 펼침면을 만드는 화면
  R("#2B3140", 0, 0, 512, 300), R("#1C212C", 0, 0, 512, 22), R("#232937", 0, 22, 44, 278), R("#232937", 430, 22, 82, 278);
  for (let i = 0; i < 9; i++) R(i === 2 ? "#4C7DFF" : "#59627A", 14, 36 + i * 27, 16, 14);
  R("#fff", 78, 50, 164, 216), R("#fff", 244, 50, 164, 216), R("#1E4BD2", 78, 50, 164, 74);
  for (let i = 0; i < 9; i++) R("#C2C8D4", 92, 140 + i * 13, i % 4 === 3 ? 80 : 134, 5), R("#C2C8D4", 258, 66 + i * 13, i % 4 === 2 ? 90 : 134, 5);
  R("#F2C230", 258, 192, 62, 58), R("#D9527E", 328, 192, 64, 58);
  for (let i = 0; i < 4; i++) R(["#00AEEF", "#EC008C", "#FFE600", "#20242E"][i], 440, 44 + i * 24, 62, 14);
  for (let i = 0; i < 6; i++) R("#4A5268", 440, 156 + i * 20, 62, 9);
  // 모니터 2: 작업 목록
  R("#F6F8FC", 512, 0, 512, 300), R("#0E1F55", 512, 0, 512, 34), R("#E6ECF9", 512, 34, 96, 266);
  for (let i = 0; i < 7; i++) R(i ? "#B9C5E2" : "#1E4BD2", 526, 52 + i * 26, 66, 9);
  for (let i = 0; i < 9; i++) {
    R(i % 2 ? "#fff" : "#EEF2FA", 622, 50 + i * 26, 388, 24);
    R("#8D97AC", 634, 59 + i * 26, 70 + ((i * 37) % 50), 7), R("#C0C7D6", 780, 59 + i * 26, 90, 7);
    R(["#2FA36B", "#F0A92C", "#1E4BD2"][i % 3], 934, 56 + i * 26, 56, 12);
  }
  // 화이트보드: 주간 일정표
  R("#FBFCFC", 0, 310, 800, 420);
  g.strokeStyle = "#3B4660";
  g.lineWidth = 3;
  g.fillStyle = "#26304A";
  g.font = "700 34px Pretendard, sans-serif";
  g.fillText("이번 주 작업", 34, 362);
  g.font = "600 26px Pretendard, sans-serif";
  g.textAlign = "center";
  ["월", "화", "수", "목", "금"].forEach((t, i) => g.fillText(t, 104 + i * 148, 412));
  g.beginPath();
  for (let i = 0; i < 6; i++) g.moveTo(30 + i * 148, 382), g.lineTo(30 + i * 148, 700);
  for (const y of [382, 428, 519, 610, 700]) g.moveTo(30, y), g.lineTo(770, y);
  g.stroke();
  [[0, 0, "#FFE27A"], [1, 0, "#A9D4FF"], [1, 1, "#FFC2D2"], [2, 1, "#FFE27A"], [3, 0, "#B9E8C6"], [3, 2, "#A9D4FF"], [4, 1, "#FFE27A"]].forEach(([x, y, c]: any) => {
    R(c, 50 + x * 148, 440 + y * 91, 104, 66);
    for (let k = 0; k < 3; k++) R("rgba(38,48,74,.5)", 60 + x * 148, 454 + y * 91 + k * 15, 78 - k * 16, 4);
  });
  // 시계
  g.fillStyle = "#fff";
  g.fillRect(810, 310, 200, 200);
  g.save();
  g.translate(910, 410);
  for (let i = 0; i < 12; i++) g.rotate(Math.PI / 6), R("#26304A", -3, -90, 6, i % 3 === 2 ? 20 : 11);
  const hand = (a: number, l: number, w: number) => (g.save(), g.rotate(a), R("#26304A", -w / 2, -l, w, l + 10), g.restore());
  hand(-1.05, 48, 8), hand(1.05, 72, 5);
  g.restore();
  // 출력기 조작 화면
  R("#17213C", 810, 520, 200, 130), R("#2C62F0", 824, 534, 172, 24);
  for (let i = 0; i < 6; i++) R(i === 5 ? "#3CC07A" : "#DCE4F6", 824 + (i % 3) * 60, 570 + Math.floor(i / 3) * 36, 52, 28);
  // 탁상 달력
  R("#fff", 0, 740, 200, 270), R("#1E4BD2", 0, 740, 200, 60);
  for (let i = 0; i < 30; i++) R(i % 7 === 0 ? "#D9524A" : "#8D97AC", 18 + (i % 7) * 25, 820 + Math.floor(i / 7) * 36, 13, 13);
  return cv;
}

export function makeOffice(keep: <T extends { dispose(): void }>(x: T) => T, FY: number, R: number) {
  const solid = keep(
    new THREE.ShaderMaterial({
      vertexShader: "attribute vec3 tint; varying vec3 c; varying vec3 n; varying vec3 w; void main(){ c = tint; n = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
      // 천장 등에서 내려오는 빛 + 창 쪽에서 오는 약한 빛, 바닥에 가까울수록 살짝 어둡게
      fragmentShader: `varying vec3 c; varying vec3 n; varying vec3 w; void main(){ vec3 N = normalize(n);
        float l = .8 + .2 * N.y + .07 * N.z + .05 * N.x;
        vec3 v = normalize(cameraPosition - w); float s = pow(max(dot(N, normalize(v + vec3(.1, 1., .15))), 0.), 26.);
        float y = w.y - ${FY.toFixed(1)}; l *= 1. - .22 * exp(-y * .55);
        gl_FragColor = vec4(c * l * mix(vec3(.985, .99, 1.), vec3(1.), l) + s * .07, 1.); }`,
    }),
  );
  const tex = keep(new THREE.CanvasTexture(artwork()));
  tex.anisotropy = 8;
  const flat = keep(new THREE.ShaderMaterial({ uniforms: { map: { value: tex } }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform sampler2D map; varying vec2 u; void main(){ gl_FragColor = vec4(texture2D(map, u).rgb * .97, 1.); }" }));

  return (p: any, k: string) => {
    const a = new Pile();
    const at = new THREE.Matrix4().makeTranslation(0, FY, -R);
    a.base.copy(at);
    const art = (name: keyof typeof ART, w: number, h: number, x: number, y: number, z: number, t: Turn = {}, round = false) => {
      const g = keep(round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h));
      const [X, Y, W, H] = ART[name];
      const uv = g.attributes.uv as any;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (X + 2 + uv.getX(i) * (W - 4)) / 1024, 1 - (Y + H - 2 - uv.getY(i) * (H - 4)) / 1024);
      const o = new THREE.Mesh(g, flat);
      o.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(t.rx || 0, t.ry || 0, t.rz || 0)).setPosition(x, y, z).premultiply(a.base));
      p.add(o);
    };
    const WHITE = "#F1F3F5", GREY = "#C9CED5", DARK = "#2C313A", METAL = "#9AA2AC";
    /** 의자: 벽 쪽 책상을 보고 앉음 */
    const chair = (x: number, z: number, turn: number, color: string) => {
      a.base.copy(at).multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z));
      for (let i = 0; i < 5; i++) {
        const q = (i * Math.PI * 2) / 5 + 0.3;
        a.box(DARK, Math.cos(q) * 1.45, 0.55, Math.sin(q) * 1.45, 2.9, 0.32, 0.42, 0.1, { ry: -q });
        a.tube("#1C2027", Math.cos(q) * 2.7, 0, Math.sin(q) * 2.7, 0.3, 0.5);
      }
      a.tube(METAL, 0, 0.8, 0, 0.28, 3.3);
      a.box(DARK, 0, 3.9, 0, 2.4, 0.4, 2.4, 0.12);
      a.box(color, 0, 4.25, 0, 4.9, 0.95, 4.8, 0.42);
      a.box(DARK, 0, 4.6, 2.55, 0.8, 3.2, 0.35, 0.12, { rx: 0.1 });
      // 등받이: 테두리 + 그물망
      a.base.multiply(new THREE.Matrix4().makeRotationX(0.13).setPosition(0, 6.2, 2.75));
      for (const s of [-1, 1]) a.box(DARK, s * 1.95, 0, 0, 0.34, 4.5, 0.4, 0.15);
      a.box(DARK, 0, 4.2, 0, 4.2, 0.36, 0.4, 0.15), a.box(DARK, 0, 0, 0, 4.2, 0.36, 0.4, 0.15);
      a.box(DARK, 0, 1.3, 0.12, 3.8, 0.7, 0.22, 0.1);
      a.box(color, 0, 0.3, -0.02, 3.7, 4, 0.1);
      for (let i = 0; i < 9; i++) a.box(color, 0, 0.45 + i * 0.42, -0.02, 3.65, 0.2, 0.2, 0.08);
      a.base.copy(at).multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z));
      for (const s of [-1, 1]) a.box(DARK, s * 2.75, 4.3, 0.4, 0.3, 2.3, 0.6, 0.1), a.box(DARK, s * 2.75, 6.5, -0.1, 0.62, 0.32, 2.9, 0.14);
      a.base.copy(at);
    };
    const drawers = (x: number, y: number, z: number, w: number, h: number, d: number, n: number, color: string) => {
      a.box(color, x, y, z, w, h, d, 0.08);
      for (let i = 0; i < n; i++) {
        const u = (h - 0.3) / n;
        a.box("#F8F9FA", x, y + 0.2 + i * u, z + d / 2 + 0.04, w - 0.3, u - 0.12, 0.14, 0.05);
        a.box(METAL, x, y + i * u + u - 0.35, z + d / 2 + 0.16, Math.min(1.7, w * 0.4), 0.12, 0.16);
      }
    };
    const monitor = (x: number, z: number, y: number, name: "doc" | "list", turn = 0) => {
      a.base.copy(at).multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
      a.box("#3A404A", 0, 0, -0.2, 2.3, 0.12, 1.6, 0.05);
      a.box("#3A404A", 0, 0.1, -0.5, 0.5, 2.4, 0.22, 0.06);
      a.box("#20242B", 0, 1.35, 0, 6.1, 3.65, 0.28, 0.1);
      art(name, 5.86, 3.4, 0, 3.18, 0.146);
      a.base.copy(at);
    };
    const desk = (x: number, seat: string, turn: number, first: boolean) => {
      a.box("#FAFAF9", x, 7.1, 4.1, 15, 0.32, 7.6, 0.09);
      a.box("#D8C3A2", x, 7.02, 4.1, 14.9, 0.1, 7.5);
      for (const s of [-1, 1]) for (const z of [0.9, 7.3]) a.box(GREY, x + s * 7.05, 0, z, 0.45, 7.05, 0.45);
      for (const s of [-1, 1]) a.box(GREY, x + s * 7.05, 6.5, 4.1, 0.45, 0.45, 6.4);
      a.box(WHITE, x, 3.4, 0.85, 13.6, 3.5, 0.16);
      drawers(x + (first ? 4.5 : -4.5), 0.35, 4.4, 4, 5.9, 5.4, 3, WHITE);
      a.box("#23272F", x + (first ? -5.3 : 5.3), 0.3, 3.8, 1.9, 4.2, 4.2, 0.1); // 본체
      const X = x + (first ? -0.9 : 0.9);
      monitor(X - 3.1, 2.4, 7.42, first ? "doc" : "list", 0.14);
      monitor(X + 3.1, 2.4, 7.42, first ? "list" : "doc", -0.14);
      a.box("#E4E7EB", X, 7.42, 5.7, 4.3, 0.16, 1.45, 0.06);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 13; i++) a.box("#FCFCFD", X - 1.92 + i * 0.32, 7.56, 5.2 + r * 0.33, 0.26, 0.07, 0.26);
      a.box("#2B3038", X + 3.1, 7.42, 5.8, 0.65, 0.3, 1.05, 0.14); // 마우스
      a.tube(first ? "#1E4BD2" : "#E9E4DA", X - 3.4, 7.42, 5.5, 0.4, 0.95, 0.42);
      a.tube("#3E2A1E", X - 3.4, 8.33, 5.5, 0.35, 0.05);
      const e = x + (first ? 5.7 : -5.7);
      for (let i = 0; i < 5; i++) a.box(["#fff", "#F0ECE2", "#fff", "#DDE7F8", "#fff"][i], e + ((i * 7) % 3) * 0.06, 7.42 + i * 0.22, 5.2, 2.1, 0.2, 2.97, 0, { ry: ((i * 5) % 4) * 0.03 });
      chair(x + (first ? -0.6 : 0.8), 10.4, turn, seat);
    };
    const plant = (x: number, z: number, y: number, k = 1, seed = 1) => {
      // 잎이 넓은 화분: 줄기 끝마다 구부러진 잎
      a.tube("#E8E6E1", x, y, z, 1.35 * k, 2.9 * k, 1.75 * k);
      a.tube("#4B3A2C", x, y + 2.8 * k, z, 1.55 * k, 0.12 * k);
      for (let i = 0; i < 40; i++) {
        const q = i * 2.4 + seed;
        const up = 0.45 + ((i * 0.618) % 1) * 0.95; // 눕는 정도
        const len = (2.8 + ((i * 7 + seed * 3) % 5) * 0.8) * k;
        const lean = new THREE.Vector3(Math.cos(q) * Math.cos(up), Math.sin(up) * 1.15, Math.sin(q) * Math.cos(up)).normalize();
        const root = new THREE.Vector3(x, y + 2.8 * k, z);
        const tip = root.clone().addScaledVector(lean, len);
        const st = new THREE.CylinderGeometry(0.045 * k, 0.07 * k, len, 5);
        st.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean));
        a.put(st, "#5C7F45", (root.x + tip.x) / 2, (root.y + tip.y) / 2, (root.z + tip.z) / 2);
        // 잎: 가운데가 접히고 끝이 처지는 모양
        const L = (1.9 + (i % 4) * 0.3) * k, W = 0.62 * k;
        const g = new THREE.PlaneGeometry(2, 1, 4, 8);
        const P = g.attributes.position as any;
        for (let j = 0; j < P.count; j++) {
          const u = P.getX(j), v = P.getY(j) + 0.5;
          const wide = Math.sin(Math.PI * Math.pow(v, 0.7)) * W;
          P.setXYZ(j, u * wide, Math.abs(u) * wide * 0.3 - v * v * L * 0.42, v * L);
        }
        g.computeVertexNormals();
        const back = g.clone(); // 뒷면
        const ix = back.index!.array as any;
        for (let j = 0; j < ix.length; j += 3) [ix[j], ix[j + 1]] = [ix[j + 1], ix[j]];
        back.computeVertexNormals();
        const col = ["#5E9150", "#4B7F45", "#6FA25B", "#3F7040"][i % 4];
        const turn = { ry: Math.PI / 2 - q };
        a.put(g, col, tip.x, tip.y, tip.z, turn);
        a.put(back, "#456F3E", tip.x, tip.y, tip.z, turn);
      }
    };
    if (k === "n") {
      // 창 아래 낮은 수납장
      a.box("#EDEFF1", -9, 0.5, 2.5, 26, 6.1, 4.4, 0.06);
      a.box("#D8C3A2", -9, 6.6, 2.5, 26.3, 0.3, 4.7, 0.06);
      a.box("#8D949D", -9, 0, 2.3, 25.4, 0.5, 3.8);
      for (let i = 0; i < 6; i++) a.box("#FAFBFB", -19.83 + i * 4.33, 0.65, 4.76, 4.2, 5.8, 0.16, 0.04), a.box(METAL, -19.83 + i * 4.33 + (i % 2 ? -1.7 : 1.7), 3.6, 4.92, 0.12, 1.6, 0.16);
      plant(-19.6, 2.5, 6.9, 0.55, 2);
      [["#1E4BD2", 3.1], ["#F4F5F6", 3], ["#E9B93A", 2.7], ["#F4F5F6", 3.1], ["#30384A", 2.9], ["#C9D3E4", 3.1], ["#C95B4C", 2.6]].forEach(([c, h]: any, i) => a.box(c, -14.8 + i * 0.52, 6.9, 2.4, 0.46, h, 2.2, 0.04));
      for (let i = 0; i < 7; i++) a.box(i % 3 ? "#fff" : "#EEF1F6", -5.5 + (i % 2) * 0.07, 6.9 + i * 0.3, 2.5, 2.97, 0.28, 2.1);
      // 출력기 한 대 (상표 없음)
      const x = 14, z = 4.8;
      const BODY = "#E3E6EA", SHADE = "#CDD2D9", NAVY = "#2A3450";
      for (const i of [-6.3, -1, 1.6, 5.9]) for (const j of [-2.4, 2.4]) a.tube("#1C2027", x + i, 0, z + j, 0.28, 0.5);
      a.box(BODY, x - 3.6, 0.45, z, 6.6, 9.1, 7, 0.16); // 본체
      a.box(NAVY, x - 3.6, 9.5, z, 6.7, 1.9, 7.1, 0.2);
      a.box("#F7F8FA", x - 3.6, 11.4, z - 0.4, 6.2, 0.75, 5.9, 0.16); // 원고 덮개
      a.box("#F7F8FA", x - 5.1, 12.1, z - 0.7, 2.6, 0.8, 4.6, 0.2);
      a.box("#fff", x - 3.1, 12.35, z - 0.7, 2.6, 0.12, 2.97, 0, { rz: 0.18 });
      for (let i = 0; i < 4; i++) {
        a.box(i > 1 ? "#F4F5F7" : "#ECEEF1", x - 3.6, 0.65 + i * 2.15, z + 3.52, 6.3, 2.05, 0.16, 0.06);
        a.box("#6B7280", x - 3.6, 1.95 + i * 2.15, z + 3.62, 1.7, 0.3, 0.12, 0.05);
      }
      a.box(BODY, x + 3.2, 0.45, z, 6.6, 8.4, 6.6, 0.16); // 옆 급지함
      a.box(SHADE, x + 3.2, 8.8, z, 6.7, 0.7, 6.7, 0.14);
      a.box("#F4F5F7", x + 3.2, 0.7, z + 3.32, 6.2, 4.4, 0.16, 0.06);
      a.box("#F4F5F7", x + 3.2, 5.2, z + 3.32, 6.2, 3.4, 0.16, 0.06);
      a.box("#6B7280", x + 3.2, 4.4, z + 3.42, 1.7, 0.3, 0.12, 0.05);
      a.box("#6B7280", x + 3.2, 7.9, z + 3.42, 1.7, 0.3, 0.12, 0.05);
      a.box(NAVY, x + 0.05, 3, z + 3.52, 0.2, 6.2, 0.12);
      for (let i = 0; i < 6; i++) a.box(i % 2 ? "#fff" : "#F1F3F7", x + 3.4, 9.5 + i * 0.09, z - 0.1, 4.2, 0.08, 2.97, 0, { ry: i * 0.012 }); // 막 나온 종이
      a.box("#1E4BD2", x + 3.4, 10.03, z - 0.1, 4.2, 0.03, 2.97, 0, { ry: 0.06 });
      a.box("#F4F5F7", x + 2.6, 10.05, z - 0.1, 1.4, 0.03, 2, 0, { ry: 0.06 });
      a.tube(METAL, x + 0.4, 9.4, z + 2.3, 0.14, 2.4); // 조작 화면
      a.box("#20242B", x + 0.4, 11.1, z + 2.6, 3.1, 2.1, 0.26, 0.1, { rx: -0.35 });
      art("panel", 2.8, 1.82, x + 0.4, 12.2, z + 2.738, { rx: -0.35 });
      for (const [i, x, y] of [[0, 22.9, 0], [1, 22.8, 3.05]]) {
        a.box("#C8A174", x, y, 3 + (i % 2) * 0.2, 3.3, 3, 4.2, 0.05, { ry: i === 1 ? 0.07 : 0 });
        a.box("#E3CDA8", x, y + 2.98, 3 + (i % 2) * 0.2, 0.6, 0.05, 4.22, 0, { ry: i === 1 ? 0.07 : 0 });
      }
    } else if (k === "e") {
      desk(-9.2, "#3A4150", 0.35, true);
      desk(8.6, "#2F59C9", -0.28, false);
      a.box(METAL, -0.3, 13.6, 0.16, 17.4, 9.3, 0.3, 0.08); // 화이트보드
      art("board", 16.8, 8.7, -0.3, 18.25, 0.33);
      a.box(METAL, -0.3, 13.5, 0.7, 12, 0.14, 0.9);
      ["#1E4BD2", "#D9524A", "#23272F"].forEach((c, i) => a.box(c, -3 + i * 1.7, 13.64, 0.75, 1.3, 0.2, 0.2, 0.05));
    } else if (k === "s") {
      drawers(-20.6, 0.3, 3.2, 5.4, 12.6, 6, 4, "#DFE3E8"); // 서류함
      plant(-20.6, 3, 12.9, 0.5, 7);
    } else {
      // 서류 책장 두 칸
      const file = ["#F3F4F6", "#F3F4F6", "#2A3450", "#1E4BD2", "#BFC7D3", "#F3F4F6", "#6D7A92", "#E3B23C"];
      for (const [u, x] of [[0, -9.6], [1, 5]]) {
        a.box("#D9C4A3", x, 0, 0.12, 14.2, 19.4, 0.2);
        for (const s of [-1, 1]) a.box("#E3CFAF", x + s * 7.1, 0, 1.9, 0.32, 19.6, 3.7);
        for (let r = 0; r < 6; r++) a.box("#E3CFAF", x, r === 5 ? 19.3 : 0.4 + r * 3.8, 1.9, 14, 0.3, 3.7);
        a.box("#C9B28E", x, 0, 1.8, 13.9, 0.4, 3.2);
        for (let r = 0; r < 5; r++) {
          const y = 0.72 + r * 3.8;
          const kind = (r * 2 + u * 3) % 4;
          if (kind === 1) for (let i = 0; i < 3; i++) {
            const X = x - 4.6 + i * 4.55;
            a.box(i === 1 ? "#DDE2EA" : "#F5F6F7", X, y, 1.95, 4.1, 2.7, 3.1, 0.08);
            a.box("#8D949D", X, y + 1.5, 3.54, 1.2, 0.5, 0.06);
          } else if (kind === 3) {
            for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) a.box(["#fff", "#F5EFDF", "#DCE7F9"][j], x - 4.5 + j * 4.5 + (i % 2) * 0.06, y + i * 0.4, 2, 3.6, 0.37, 2.6);
          } else {
            for (let i = 0; i < 17; i++) {
              if ((i + r + u) % 11 === 10) continue;
              const X = x - 6.45 + i * 0.8;
              a.box(file[(i * (r + 3) + u * 5 + ((i * i) % 3)) % 8], X, y, 2 + ((i * 3) % 2) * 0.08, 0.72, 3, 2.7, 0.05);
              a.box("#fff", X, y + 1.5, 3.44 + ((i * 3) % 2) * 0.08 - 0.08, 0.42, 1.05, 0.1);
              a.tube("#5B6577", X, y + 0.75, 3.36 + ((i * 3) % 2) * 0.08, 0.14, 0.06, 0.14, { rx: Math.PI / 2 });
            }
          }
        }
      }
      plant(-21, 4, 0, 1.35, 3);
      a.tube("#23272F", 16, 16.6, 0.2, 2.15, 0.4, 2.15, { rx: Math.PI / 2 });
      art("clock", 3.9, 3.9, 16, 16.8, 0.42, {}, true);
      drawers(15.9, 0.3, 2.9, 7.2, 6.8, 4.8, 3, "#EDEFF1");
      a.box("#23272F", 14.3, 7.1, 2.8, 3, 3.1, 2.6, 0.2); // 커피머신
      a.box("#C9CED5", 14.3, 7.2, 3.9, 2, 0.12, 1.3);
      a.tube("#fff", 14.3, 7.32, 3.9, 0.42, 0.9, 0.46);
      for (let i = 0; i < 3; i++) a.tube(["#fff", "#1E4BD2", "#E9B93A"][i], 16.7 + i * 1.1, 7.1, 2.9, 0.42, 0.95, 0.46);
    }
    // 벽 시계 · 달력은 빛이 고르게
    const m = new THREE.Mesh(keep(a.geometry()), solid);
    p.add(m);
  };
}
