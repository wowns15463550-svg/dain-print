// 화면 색(RGB)을 인쇄 색(CMYK)에 가깝게 바꿔 보여 줌.
// 정확한 색 관리(ICC)가 아니라, 옵셋 표준 잉크 8색(흰·C·M·Y·R·G·B·K)이 낼 수 있는 범위 안으로 눌러 넣은 근삿값.
type V3 = [number, number, number];
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const toLab = (r: number, g: number, b: number): V3 => {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const toRgb = ([L, a, b]: V3): V3 => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const c = (v: number) => gam(Math.min(1, Math.max(0, v)));
  return [c(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), c(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), c(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)];
};
// 잉크를 가득 올렸을 때의 색 (화면 값으로 옮긴 어림)
const INK = ["#E3000F", "#FFF200", "#009640", "#009EE0", "#312783", "#E6007E"].map((h) => {
  const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as V3;
  const [L, a, b] = toLab(...v);
  return { L, C: Math.hypot(a, b), h: Math.atan2(b, a) };
}).sort((a, b) => a.h - b.h);
const PI2 = Math.PI * 2;
const cusp = (h: number) => {
  for (let i = 0; i < INK.length; i++) {
    const a = INK[i];
    const b = INK[(i + 1) % INK.length];
    const span = (b.h - a.h + PI2) % PI2;
    const d = (h - a.h + PI2) % PI2;
    if (d <= span) {
      const t = d / span;
      return { L: a.L + (b.L - a.L) * t, C: a.C + (b.C - a.C) * t };
    }
  }
  return INK[0];
};
const DARK = 0.23; // 검정 잉크의 밝기
export const map = (r: number, g: number, b: number): V3 => {
  let [L, a, bb] = toLab(r, g, b);
  if (L < 0.32) L = DARK + (L / 0.32) * (0.32 - DARK); // 완전한 검정은 없음
  const C = Math.hypot(a, bb);
  if (C < 0.012) return toRgb([L, a, bb]);
  const c = cusp(Math.atan2(bb, a));
  const max = (l: number) => c.C * Math.pow(Math.max(0, l > c.L ? (1 - l) / (1 - c.L) : (l - DARK * 0.6) / (c.L - DARK * 0.6)), 0.72);
  // (L, C)에서 같은 색의 중심(cusp 밝기, 무채색)으로 다가가다 잉크가 낼 수 있는 곳에서 멈춤
  if (C > max(L)) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 12; i++) {
      const t = (lo + hi) / 2;
      const l = c.L + (L - c.L) * t * t * t;
      if (C * t > max(l)) hi = t;
      else lo = t;
    }
    // 밝기도 함께 조금 낮아져 탁해 보임
    const l = c.L + (L - c.L) * lo * lo * lo;
    return toRgb([l, a * lo, bb * lo]);
  }
  const k = C > max(L) * 0.8 ? 0.97 : 1;
  return toRgb([L, a * k, bb * k]);
};

const N = 33;
let lut: Int16Array | null = null;
function table() {
  if (lut) return lut;
  lut = new Int16Array(N * N * N * 3);
  const s = 1 / (N - 1);
  let i = 0;
  for (let r = 0; r < N; r++) for (let g = 0; g < N; g++) for (let b = 0; b < N; b++) {
    const o = map(r * s, g * s, b * s);
    // 바뀌는 양만 저장해 부드러운 그러데이션에 계단이 안 생기게
    lut[i++] = Math.round((o[0] - r * s) * 255);
    lut[i++] = Math.round((o[1] - g * s) * 255);
    lut[i++] = Math.round((o[2] - b * s) * 255);
  }
  return lut;
}
const Q = (N - 1) / 255;
/** 이 색이 인쇄에서 얼마나 달라지는지 (0 ~ 765) */
export function shift(r: number, g: number, b: number) {
  const t = table();
  const i = (Math.round(r * Q) * N * N + Math.round(g * Q) * N + Math.round(b * Q)) * 3;
  return Math.abs(t[i]) + Math.abs(t[i + 1]) + Math.abs(t[i + 2]);
}
export type Tone = "print" | "screen" | "gray";
/** 캔버스 색을 바꿈. 원본은 건드리지 않고 새 캔버스를 돌려줌 */
export function toned(src: HTMLCanvasElement, tone: Tone): HTMLCanvasElement {
  if (tone === "screen") return src;
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height);
  const d = new Uint32Array(im.data.buffer);
  const t = table();
  let lastIn = -1;
  let lastOut = 0;
  for (let p = 0; p < d.length; p++) {
    const v = d[p];
    if (v === lastIn) {
      d[p] = lastOut;
      continue;
    }
    lastIn = v;
    if (v === 0xffffffff) {
      lastOut = v;
      continue;
    }
    const r = v & 255, gg = (v >> 8) & 255, b = (v >> 16) & 255;
    let R, G, B;
    if (tone === "gray") {
      const y = 0.299 * r + 0.587 * gg + 0.114 * b;
      R = G = B = 28 + (y * 227) / 255;
    } else {
      // 세 축으로 이어 붙여 부드럽게 (trilinear)
      const fr = r * Q, fg = gg * Q, fb = b * Q;
      const r0 = Math.min(N - 2, fr | 0), g0 = Math.min(N - 2, fg | 0), b0 = Math.min(N - 2, fb | 0);
      const tr = fr - r0, tg = fg - g0, tb = fb - b0;
      const base = (r0 * N * N + g0 * N + b0) * 3;
      const sr = N * N * 3, sg = N * 3, sb = 3;
      const at = (k: number) => {
        const i = base + k;
        const x00 = t[i] + (t[i + sb] - t[i]) * tb;
        const x01 = t[i + sg] + (t[i + sg + sb] - t[i + sg]) * tb;
        const x10 = t[i + sr] + (t[i + sr + sb] - t[i + sr]) * tb;
        const x11 = t[i + sr + sg] + (t[i + sr + sg + sb] - t[i + sr + sg]) * tb;
        const y0 = x00 + (x01 - x00) * tg;
        const y1 = x10 + (x11 - x10) * tg;
        return y0 + (y1 - y0) * tr;
      };
      R = r + at(0);
      G = gg + at(1);
      B = b + at(2);
    }
    const cl = (x: number) => (x < 0 ? 0 : x > 255 ? 255 : (x + 0.5) | 0);
    lastOut = ((v & 0xff000000) | (cl(B) << 16) | (cl(G) << 8) | cl(R)) >>> 0;
    d[p] = lastOut;
  }
  g.putImageData(im, 0, 0);
  return c;
}
