// 책상을 둘러싼 진짜 3D 방: 벽 네 면(똑바로 찍은 사진) · 바닥 · 천장 + 벽 앞에 세운 가구
// 단위: 1 = 10cm. 사진과 자리 값은 scripts/make-room.py가 만듦
import * as THREE from "three";
import { makeOffice } from "./office";

export const ROOM_R = 25.26; // 방 가운데에서 벽까지
const H = 24.74; // 벽 높이
const FY = -7.4; // 바닥 (책상 높이 74cm)
/** 가구 사진 한 장에서의 자리 [왼쪽, 위, 폭, 높이(0~1)] + [벽 가운데에서 옆으로, 폭, 높이(10cm)] */
type Spr = [number, number, number, number, number, number, number];
const HOME: Record<string, Spr> = {"books": [0.00234, 0.95907, 0.28672, 0.03915, -5.428, 13.408, 2.408], "pot": [0.83281, 0.84401, 0.09023, 0.04419, 4.625, 4.224, 2.724], "paper": [0.4918, 0.95907, 0.0707, 0.01868, 8.993, 3.303, 1.158], "fig": [0.00234, 0.36684, 0.20352, 0.32859, 19.0, 9.526, 20.25], "stack1": [0.29141, 0.95907, 0.1, 0.02135, 13.039, 4.684, 1.316], "stack2": [0.39375, 0.95907, 0.0957, 0.01957, 18.066, 4.474, 1.211], "desklamp": [0.75039, 0.84401, 0.08008, 0.07681, 21.52, 3.75, 4.737], "lamp": [0.2082, 0.36684, 0.07656, 0.25771, 21.5, 3.579, 15.882], "sofa": [0.28711, 0.36684, 0.57344, 0.17823, -0.007, 26.829, 10.987], "table": [0.2957, 0.69721, 0.12617, 0.14294, 17.678, 5.908, 8.816], "olive": [0.59609, 0.00178, 0.20195, 0.33482, -18.408, 9.447, 20.632], "cab": [0.00234, 0.84401, 0.65352, 0.11329, -0.112, 30.566, 6.974], "shelf": [0.00234, 0.00178, 0.59141, 0.36329, -1.007, 27.671, 22.395], "file": [0.00234, 0.69721, 0.29102, 0.14502, 17.401, 13.618, 8.934], "oak": [0.6582, 0.84401, 0.08984, 0.08541, -12.763, 4.211, 5.263]};

const VS = "varying vec2 u; varying vec3 w; varying vec3 n; void main(){ u = uv; n = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }";

/** 사무실 가구 아래 그늘 [옆, 벽에서, 폭, 깊이, 둥근 그늘] */
const SHADES: Record<string, [number, number, number, number, number?][]> = {
  n: [[-9, 3, 30, 9], [14, 5, 17, 11], [22.8, 3, 5, 7]],
  e: [[-9.2, 4.4, 18, 12], [8.6, 4.4, 18, 12], [-9.8, 10.6, 9, 9, 1], [9.4, 10.6, 9, 9, 1]],
  s: [[-20.6, 3.2, 8, 9]],
  w: [[-2.3, 2, 33, 8], [15.9, 3, 10, 8], [-21, 4, 6, 6, 1]],
};

export type RoomKind = "home" | "shop";
export function makeRoom(done: () => void, dead: () => boolean, kind: RoomKind = "home") {
  const shop = kind === "shop";
  const A = HOME;
  const g = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const load = (name: string, repeat = false) => {
    const t = keep(new THREE.TextureLoader().load(`/assets/pv-${shop ? "shop" : "room"}-${name}.webp`, () => (dead() ? t.dispose() : done())));
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    return t;
  };
  const items = shop ? null : load("items");
  const mat = (o: { map?: any; color?: string; frag: string; alpha?: boolean; under?: boolean; side?: any }) =>
    keep(
      new THREE.ShaderMaterial({
        uniforms: { map: { value: o.map || null }, col: { value: new THREE.Color().setStyle(o.color || "#fff", THREE.LinearSRGBColorSpace) } },
        vertexShader: VS,
        fragmentShader: `uniform sampler2D map; uniform vec3 col; varying vec2 u; varying vec3 w; varying vec3 n; void main(){ ${o.frag} }`,
        transparent: !!o.alpha,
        depthWrite: !o.alpha,
        side: o.side ?? THREE.FrontSide,
      }),
    );
  const R = ROOM_R;
  // 구석과 벽 아래는 은은하게 어둡게
  const corner = `float e = min(${R.toFixed(2)} - abs(w.x), ${R.toFixed(2)} - abs(w.z)); float m2 = ${R.toFixed(2)} - min(abs(w.x), abs(w.z));`;
  const walls: { o: any; dir: any }[] = [];
  const faces: any[] = [];
  const add = (p: any, geo: any, m: any, x: number, y: number, z: number, order = 0) => {
    const o = new THREE.Mesh(keep(geo), m);
    o.position.set(x, y, z);
    o.renderOrder = order;
    p.add(o);
    return o;
  };
  // 가구 사진에서 한 조각만 쓰는 판
  const cut = (geo: any, s: Spr) => {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, s[0] + uv.getX(i) * s[2], 1 - s[1] - s[3] + uv.getY(i) * s[3]);
    return geo;
  };
  const pic = mat({ map: items, alpha: true, side: THREE.DoubleSide, frag: "vec4 c = texture2D(map, u); if (c.a < .02) discard; gl_FragColor = c;" });
  const solid = mat({ map: items, frag: "vec4 c = texture2D(map, u); if (c.a < .5) discard; gl_FragColor = vec4(c.rgb, 1.);" });
  const oakTop = mat({ map: items, frag: "vec3 c = texture2D(map, u).rgb; gl_FragColor = vec4(c * (n.y > .5 ? 1.13 : .8), 1.);" });
  const grey = mat({ color: "#B4B4B2", frag: "gl_FragColor = vec4(col * (n.y > .5 ? 1.12 : .86), 1.);" });
  const blob = mat({ alpha: true, frag: "vec2 q = abs(u - .5) * 2.; float d = (1. - smoothstep(.45, 1., q.x)) * (1. - smoothstep(.3, 1., q.y)); gl_FragColor = vec4(.16, .12, .09, d * .42);" });
  const stand = (p: any, k: string, z: number, base = FY, face = false) => {
    const s = A[k];
    const o = add(p, cut(new THREE.PlaneGeometry(s[5], s[6]), s), pic, s[4], base + s[6] / 2, -R + z, 3);
    if (face) faces.push(o);
    return o;
  };
  const shade = (p: any, k: string, z: number, w: number, d: number) => {
    const o = add(p, new THREE.PlaneGeometry(w, d), blob, A[k][4], FY + 0.03, -R + z, 1);
    o.rotation.x = -Math.PI / 2;
  };
  /** 앞면은 사진, 옆 · 위는 나무(또는 철판)인 상자 */
  const box = (p: any, k: string, deep: number, side: any, cover = true) => {
    const s = A[k];
    const front = add(p, cut(new THREE.PlaneGeometry(s[5], s[6]), s), solid, s[4], FY + s[6] / 2, -R + deep, 0);
    const wood = side === oakTop;
    const q = (w: number, h: number) => (wood ? cut(new THREE.PlaneGeometry(w, h), A.oak) : new THREE.PlaneGeometry(w, h));
    if (cover) add(p, q(s[5], deep), side, s[4], FY + s[6], -R + deep / 2).rotation.x = -Math.PI / 2;
    for (const d of [-1, 1]) add(p, q(deep, s[6]), side, s[4] + (d * s[5]) / 2, FY + s[6] / 2, -R + deep / 2).rotation.y = (d * Math.PI) / 2;
    return front;
  };
  const blob2 = mat({ alpha: true, frag: "float d = 1. - smoothstep(.1, 1., length(u - .5) * 2.); gl_FragColor = vec4(.12, .13, .16, d * .5);" });
  const office = shop ? makeOffice(keep, FY, R) : null;
  const wall = shop ? load("wall") : null;
  /** 사무실 창: 바깥 풍경 + 두께 있는 창틀 + 반쯤 내린 블라인드 */
  const windowOn = (p: any) => {
    const t = keep(new THREE.TextureLoader().load("/assets/pv-room-n.webp", () => (dead() ? t.dispose() : done())));
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    const view = mat({ map: t, frag: "gl_FragColor = vec4(mix(texture2D(map, vec2(.2495, .3815) + u * vec2(.4985, .577)).rgb, vec3(1.), .12), 1.);" });
    const [x, y, w, h] = [-9, FY + 15.6, 24, 13.2];
    add(p, new THREE.PlaneGeometry(w, h), view, x, y, -R + 0.05);
    const frame = mat({ color: "#EEF0F2", frag: "gl_FragColor = vec4(col * (.86 + .14 * n.y + .06 * n.z), 1.);" });
    const bar = (a: number, b: number, c: number, d: number, e = 0.9) => add(p, new THREE.BoxGeometry(c, d, e), frame, a, b, -R + e / 2);
    bar(x, y + h / 2 + 0.2, w + 1, 0.7), bar(x, y - h / 2 - 0.2, w + 1.6, 0.5, 1.6);
    for (const s of [-1, 1]) bar(x + s * (w / 2 + 0.2), y, 0.6, h);
    const slat = keep(new THREE.BoxGeometry(w - 0.5, 0.05, 0.62));
    const N = 17;
    const all = new THREE.InstancedMesh(slat, keep(new THREE.ShaderMaterial({ vertexShader: "varying vec3 n; void main(){ n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }", fragmentShader: "varying vec3 n; void main(){ gl_FragColor = vec4(vec3(.95, .96, .97) * (.88 + .1 * abs(n.y)), 1.); }" })), N);
    const M = new THREE.Matrix4();
    for (let i = 0; i < N; i++) all.setMatrixAt(i, M.makeRotationX(0.55).setPosition(x, y + h / 2 - 0.55 - i * 0.4, -R + 0.95));
    p.add(all);
    bar(x, y + h / 2 - 0.62 - N * 0.4, w - 0.4, 0.2, 1.1);
  };
  ["n", "e", "s", "w"].forEach((k, i) => {
    const p = new THREE.Group();
    p.rotation.y = (-i * Math.PI) / 2;
    const m = mat({ map: shop ? (k === "s" ? load("door") : wall) : load(k), frag: `${corner} vec3 c = texture2D(map, ${shop && k !== "s" ? "vec2(.06, .035) + u * vec2(.88, .82)" : "u"}).rgb; float y = w.y - ${FY.toFixed(1)};
      c *= 1. - .16 * exp(-m2 * .55) - .13 * exp(-y * .6) - .1 * exp(-(${H.toFixed(1)} - y) * .5); gl_FragColor = vec4(c, 1.);` });
    add(p, new THREE.PlaneGeometry(R * 2, H), m, 0, FY + H / 2, -R);
    if (shop) {
      if (k === "n") windowOn(p);
      for (const [x, z, w, d, dark] of SHADES[k]) add(p, new THREE.PlaneGeometry(w, d), dark ? blob2 : blob, x, FY + 0.03, -R + z, 1).rotation.x = -Math.PI / 2;
      office!(p, k);
    } else if (k === "n") {
      const top = FY + A.cab[6];
      shade(p, "cab", 3.4, 34, 8.5);
      box(p, "cab", 4.6, oakTop);
      stand(p, "books", 2.2, top);
      stand(p, "pot", 2.6, top);
      stand(p, "paper", 2.4, top);
      shade(p, "fig", 4, 8, 6);
      stand(p, "fig", 4, FY, true);
    } else if (k === "e") {
      shade(p, "shelf", 2.4, 31, 7);
      box(p, "shelf", 3.4, oakTop);
      shade(p, "lamp", 3.4, 6, 5);
      stand(p, "lamp", 3.4, FY, true);
    } else if (k === "s") {
      const top = FY + A.file[6];
      shade(p, "file", 3.8, 17, 10);
      box(p, "file", 6, grey);
      stand(p, "stack1", 3.6, top);
      stand(p, "stack2", 3.6, top);
      stand(p, "desklamp", 3, top);
    } else {
      shade(p, "sofa", 5, 31, 12);
      // 소파: 앞판 뒤로 등받이까지 두께가 있는 것처럼 어두운 속을 채움
      stand(p, "sofa", 6);
      shade(p, "table", 5, 8, 7);
      stand(p, "table", 5, FY, true);
      shade(p, "olive", 4.4, 8, 6);
      stand(p, "olive", 4.4, FY, true);
    }
    g.add(p);
    walls.push({ o: p, dir: new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation.y) });
  });
  // 바닥: 마루 + 벽 쪽과 책상 밑 그늘
  const fl = mat({ map: load("floor", true), frag: `${corner} vec3 c = texture2D(map, vec2(w.x, -w.z) / 23.).rgb * ${shop ? "vec3(1.08, 1.08, 1.07)" : "vec3(.93, .92, .91)"};
    vec2 d = max(abs(w.xz) - vec2(7.5, 4.), 0.); float s = 1. - smoothstep(0., 7., length(d));
    c *= 1. - .22 * exp(-e * .4) - .42 * s; gl_FragColor = vec4(c, 1.);` });
  add(g, new THREE.PlaneGeometry(R * 2, R * 2), fl, 0, FY, 0).rotation.x = -Math.PI / 2;
  const top = mat({ color: shop ? "#E2E4E5" : "#EFECE7", frag: `${corner} gl_FragColor = vec4(col * (1. - .12 * exp(-e * .25)), 1.);` });
  const ceil = add(g, new THREE.PlaneGeometry(R * 2, R * 2), top, 0, FY + H, 0);
  ceil.rotation.x = Math.PI / 2;
  // 사무실 천장의 LED 등
  const lamps: any[] = [];
  if (shop) {
    const led = mat({ color: "#FFFFFF", frag: "gl_FragColor = vec4(col, 1.);" });
    for (const x of [-9, 9]) for (const z of [-11, 0, 11]) lamps.push(add(g, new THREE.BoxGeometry(13, 0.5, 1.3), led, x, FY + H - 0.3, z));
  }
  // 책상 다리와 가로대
  const leg = mat({ color: "#3A3D42", frag: "gl_FragColor = vec4(col * (.8 + .35 * abs(n.x) + .15 * abs(n.z)), 1.);" });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) add(g, new THREE.BoxGeometry(0.5, 7, 0.5), leg, x * 8.8, FY + 3.5, z * 5.4);
    add(g, new THREE.BoxGeometry(0.4, 0.4, 10.6), leg, x * 8.8, FY + 0.6, 0);
  }
  return {
    group: g,
    /** 그리기 바로 전: 보는 쪽을 가리는 벽은 숨기고, 화분 · 조명은 보는 쪽으로 돌림 */
    face(cam: any) {
      const c = cam.position;
      for (const { o, dir } of walls) o.visible = c.x * dir.x + c.z * dir.z < R - 9;
      ceil.visible = c.y < FY + H - 1;
      for (const o of lamps) o.visible = ceil.visible;
      const v = new THREE.Vector3();
      for (const o of faces) {
        o.parent.worldToLocal(v.copy(c));
        o.rotation.y = Math.max(-0.9, Math.min(0.9, Math.atan2(v.x - o.position.x, v.z - o.position.z)));
        o.updateMatrixWorld();
      }
    },
    dispose() {
      trash.forEach((x) => x.dispose());
    },
  };
}
