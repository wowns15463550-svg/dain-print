// 파일 검사 · 책 미리보기: 쪽마다 살펴보고(analyze), 품목 규칙에 맞춰 알려 줄 것을 고름(judge)
import { minDpi } from "../filecheck";
import type { Order } from "./impose";
import { shift } from "./print";
import { MM, type Src } from "./source";
import type { Pre } from "./preflight";

import type { Leaf } from "./leaf";
export type Product = "perfect" | "spring" | "saddle" | "leaflet" | "sheet" | "card";
export type Box = { x: number; y: number; w: number; h: number }; // 파일 쪽 기준 mm
export type PageInfo = {
  w: number;
  h: number;
  blank: boolean;
  text: (Box & { s: string })[];
  /** 배경과 다른 덩어리 중 가장자리 가까이 있는 것 (윤곽선 글자 · 로고 · 테두리) */
  blobs: Box[];
  /** 색 배경이 종이 끝까지 닿는 변 수 */
  edgeInk: number;
  dpi: number | null;
  num: number[]; // 쪽번호로 보이는 숫자
  notes?: boolean; // 메모 · 형광펜 같은 교정 표시
  tiny?: number; // 인쇄했을 때 아주 작은 글자의 크기 (pt, 없으면 0)
  noFont: boolean;
  /** PDF 속 명령에서 찾은 것 (없으면 못 읽음) */
  pre?: Pre | null;
  vivid: boolean; // 인쇄하면 눈에 띄게 탁해지는 색이 있음
  colored: boolean; // 색이 있는 쪽
  vlines: number[]; // 위아래로 길게 색이 바뀌는 자리 (mm)
  vfull?: number[]; // 그 자리가 위아래로 얼마나 이어지는지 (0~1)
};
/** 파일 한 쪽에서 실제 남는 자리. k = 파일을 몇 배로 키워(줄여) 인쇄하는지 */
export type Trim = { x: number; y: number; w: number; h: number; W: number; H: number; name: string; bleed: number; k: number; marks: boolean; /** 비율이 달라서 맞춘 방법: in = 다 보이게(여백), fill = 꽉 채움(잘림) */ fit?: Fit; /** 끝에서 이만큼은 위험 (기본 1mm) */ safe?: number; /** 왼쪽 · 오른쪽이 잘리지 않고 접히는 변 */ open?: [boolean, boolean] };
export type Fit = "in" | "fill";

export const SIZES: Record<string, [number, number]> = {
  A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
  B4: [257, 364], B5: [182, 257], B6: [128, 182],
  B2: [510, 740], A2: [420, 594], B3: [360, 500], 명함: [90, 50],
  "90×45": [90, 45], "90×54": [90, 54], "90×90": [90, 90], "90×127": [90, 127], "90×136": [90, 136],
};
export const isCard = (n: string) => n === "명함" || n.startsWith("90×");
const TOL = 1.6;
export const SAFE = 1; // 2026-12-23 사장님: 거의 끝까지 와도 대부분 안 잘림 → 정말 딱 붙은 것만 알림
export const LOW_DPI = 60; // 누가 봐도 흐린 사진만

/** 크기 이름(또는 "auto")과 파일 쪽 크기를 맞춰 재단 자리를 구함 */
export function trimOf(w: number, h: number, want: string, img: boolean, names: string[], mark?: Src["mark"], fit: Fit = "in"): Trim {
  if (mark) {
    // 파일 안에 재단선이 있으면 그 안쪽만 완성 크기로 봄
    const m = mark.m;
    const t = trimOf(w - 2 * m, h - 2 * m, want, img, want === "auto" ? Object.keys(SIZES) : names, undefined, fit);
    return { ...t, x: t.x + m, y: t.y + m, bleed: t.bleed < 0 ? t.bleed : mark.bleed, marks: mark.marks };
  }
  const cand = want === "auto" ? names : [want];
  const mk = (W: number, H: number, name: string, k: number, marks = false): Trim => {
    const tw = W / k;
    const th = H / k;
    const b = Math.max(0, Math.min((w - tw) / 2, (h - th) / 2)) * k;
    return { x: (w - tw) / 2, y: (h - th) / 2, w: tw, h: th, W, H, name, bleed: Math.round(b * 10) / 10, k, marks };
  };
  const both = (n: string): [number, number][] => {
    const [a, b] = SIZES[n];
    return w > h === a > b || a === b ? [[a, b], [b, a]] : [[b, a], [a, b]];
  };
  if (!img) {
    for (const b of [0, 1, 2, 3, 4, 5]) for (const n of cand) for (const [W, H] of both(n)) if (Math.abs(w - W - 2 * b) <= TOL && Math.abs(h - H - 2 * b) <= TOL) return mk(W, H, n, 1);
    // 재단 여백을 아주 넉넉히 둔 파일
    for (const n of cand) for (const [W, H] of both(n)) {
      const bx = (w - W) / 2;
      if (bx > 5.5 && bx < 16 && Math.abs(bx - (h - H) / 2) < 0.6) return mk(W, H, n, 1);
    }
  }
  if (want !== "auto" || img) {
    // 비율이 같으면 키우거나 줄여서 인쇄하는 것으로 봄
    for (const n of want === "auto" && names.includes("A4") ? ["A4", ...names.filter((x) => x !== "A4")] : cand) {
      const [W, H] = both(n)[0];
      for (const b of isCard(n) ? [2, 0] : [0, 3]) {
        const r = (W + 2 * b) / (H + 2 * b);
        if (Math.abs(w / h / r - 1) < 0.012) return mk(W, H, n, (W + 2 * b) / w);
      }
    }
  }
  if (want !== "auto") {
    const [W, H] = both(want)[0];
    const k = fit === "in" ? Math.min(W / w, H / h) : Math.max(W / w, H / h);
    return { ...mk(W, H, want, k), bleed: -1, fit }; // 비율이 다름
  }
  // 별사이즈: 재단 여백을 빼면 5mm 단위로 딱 떨어지는 크기인지
  const five = (v: number) => Math.abs(v / 5 - Math.round(v / 5)) < 0.07;
  if (!img && !(five(w) && five(h))) for (const b of [3, 2]) if (five(w - 2 * b) && five(h - 2 * b)) return mk(Math.round(w - 2 * b), Math.round(h - 2 * b), "", 1);
  return { x: 0, y: 0, w, h, W: w, H: h, name: "", bleed: 0, k: 1, marks: false };
}

/** 파일에서 가장 많은 쪽 크기 (첫 쪽만 다른 파일이 있어 첫 쪽을 기준으로 삼지 않음) */
export function baseSize(src: Src): { w: number; h: number; n: number } {
  const g: { w: number; h: number; n: number }[] = [];
  for (let i = 0; i < src.n; i++) {
    const z = src.size(i);
    const hit = g.find((x) => Math.abs(x.w - z.w) <= 2 && Math.abs(x.h - z.h) <= 2);
    if (hit) hit.n++;
    else g.push({ ...z, n: 1 });
  }
  return g.reduce((a, b) => (b.n > a.n ? b : a));
}
/** 크기가 다른 쪽을 기준 크기로 통일했을 때 쓸 자리 */
export function trimAt(src: Src, i: number, base: Trim, fit: Fit): Trim {
  const z = src.size(i);
  const b = baseSize(src);
  if (Math.abs(z.w - b.w) <= 2 && Math.abs(z.h - b.h) <= 2) return base;
  const own = trimOf(z.w, z.h, "auto", src.kind === "img", Object.keys(SIZES).filter((n) => !isCard(n)));
  const r = [base.W / own.W, base.H / own.H];
  const f = fit === "in" ? Math.min(...r) : Math.max(...r);
  const k = own.k * f;
  const w = base.W / k;
  const h = base.H / k;
  return { x: own.x + (own.w - w) / 2, y: own.y + (own.h - h) / 2, w, h, W: base.W, H: base.H, name: base.name, bleed: -1, k, marks: false };
}

// ── 쪽 살펴보기 ──
/** 글자처럼 같은 색 · 비슷한 크기로 모여 있는 것, 또는 모양이 복잡한 마크만 남김 */
function marksOnly(list: (Box & { c: number[]; cx: number })[]): Box[] {
  const left = list.slice();
  const out: Box[] = [];
  while (left.length) {
    const g = [left.pop()!];
    for (let i = 0; i < g.length; i++)
      for (let j = left.length - 1; j >= 0; j--) {
        const a = g[i];
        const b = left[j];
        const size = Math.max(a.w, a.h, b.w, b.h);
        const gapX = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
        const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
        const same = Math.abs(a.c[0] - b.c[0]) + Math.abs(a.c[1] - b.c[1]) + Math.abs(a.c[2] - b.c[2]) < 70;
        if (same && gapX < size * 0.9 && gapY < size * 0.9) g.push(...left.splice(j, 1));
      }
    const x0 = Math.min(...g.map((b) => b.x)), y0 = Math.min(...g.map((b) => b.y));
    const box = { x: x0, y: y0, w: Math.max(...g.map((b) => b.x + b.w)) - x0, h: Math.max(...g.map((b) => b.y + b.h)) - y0 };
    const big = Math.max(...g.map((b) => Math.max(b.w, b.h)));
    const cx = g.filter((b) => b.cx > 2.3).length;
    if (big < 1.3) continue; // 점 · 티끌
    if ((g.length >= 3 && cx >= g.length * 0.34) || (g.length < 3 && big > 3 && g.some((b) => b.cx > 3))) out.push(box);
  }
  return out;
}
function scan(c: HTMLCanvasElement, w: number, h: number, t: Trim, lines: boolean) {
  const W = c.width;
  const H = c.height;
  const d = c.getContext("2d")!.getImageData(0, 0, W, H).data;
  const s = W / w; // px/mm
  let ink = 0;
  for (let i = 0; i < d.length; i += 16) if (d[i] < 246 || d[i + 1] < 246 || d[i + 2] < 246) ink++;
  const blank = ink / (d.length / 16) < 0.0002;
  let far = 0;
  let hue = 0;
  let seen = 0;
  for (let y = 0; y < H; y += 5)
    for (let x = 0; x < W; x += 5) {
      const p = (y * W + x) * 4;
      seen++;
      const hi = Math.max(d[p], d[p + 1], d[p + 2]);
      const lo = Math.min(d[p], d[p + 1], d[p + 2]);
      if (hi - lo < 26) continue;
      hue++;
      if (hi - lo > 90 && shift(d[p], d[p + 1], d[p + 2]) > 95) far++;
    }
  const vivid = far / seen > 0.004;
  const colored = hue / seen > 0.0006;
  const X0 = Math.max(0, Math.round(t.x * s));
  const Y0 = Math.max(0, Math.round(t.y * s));
  const X1 = Math.min(W, Math.round((t.x + t.w) * s)) - 1;
  const Y1 = Math.min(H, Math.round((t.y + t.h) * s)) - 1;
  const safe = Math.max(2, Math.round(((t.safe ?? SAFE) / t.k) * s));
  const deep = Math.max(safe + 4, Math.round(Math.min((26 / t.k) * s, Math.min(X1 - X0, Y1 - Y0) * 0.4))); // 옆 글자까지 보고 글자인지 판단
  const at = (x: number, y: number) => (y * W + x) * 4;
  const blobs: (Box & { c: number[]; cx: number })[] = [];
  let edgeInk = 0;
  if (!blank && X1 - X0 > deep * 2 && Y1 - Y0 > deep * 2) {
    // 네 변: a = 변을 따라, b = 안쪽으로 깊이
    const sides: [number, (a: number, b: number) => number][] = [
      [X1 - X0 + 1, (a, b) => at(X0 + a, Y0 + b)],
      [X1 - X0 + 1, (a, b) => at(X0 + a, Y1 - b)],
      [Y1 - Y0 + 1, (a, b) => at(X0 + b, Y0 + a)],
      [Y1 - Y0 + 1, (a, b) => at(X1 - b, Y0 + a)],
    ];
    sides.forEach(([len, px], si) => {
      const hist = new Map<number, number>();
      let nw = 0;
      for (let a = 0; a < len; a++) {
        const e = px(a, 0);
        if (d[e] < 228 || d[e + 1] < 228 || d[e + 2] < 228) nw++; // 스캔한 종이의 옅은 바탕은 뺌
        for (let b = 0; b < safe; b++) {
          const p = px(a, b);
          const q = ((d[p] >> 4) << 8) | ((d[p + 1] >> 4) << 4) | (d[p + 2] >> 4);
          hist.set(q, (hist.get(q) || 0) + 1);
        }
      }
      if (nw / len > 0.3) edgeInk++;
      let bq = 0;
      let bn = 0;
      hist.forEach((v, q) => v > bn && ((bn = v), (bq = q)));
      const bg = [((bq >> 8) & 15) * 17, ((bq >> 4) & 15) * 17, (bq & 15) * 17];
      // 바탕이 한 가지 색이 아니면(사진) 덩어리를 가려내기 어려워 건너뜀
      let same = 0;
      const mask = new Uint8Array(len * deep);
      for (let a = 0; a < len; a++)
        for (let b = 0; b < deep; b++) {
          const p = px(a, b);
          const df = Math.abs(d[p] - bg[0]) + Math.abs(d[p + 1] - bg[1]) + Math.abs(d[p + 2] - bg[2]);
          if (df > 110) mask[b * len + a] = 1;
          else if (df > 36) mask[b * len + a] = 3; // 바탕이 고르지 않은 자리
          else if (b < safe) same++;
        }
      if (same / (len * safe) < 0.72) return;
      const st: number[] = [];
      for (let i = 0; i < len * deep; i++) {
        if (mask[i] !== 1) continue;
        let a0 = len, a1 = 0, b0 = deep, b1 = 0, cnt = 0, rim = 0;
        const sum = [0, 0, 0];
        let sq = 0;
        st.push(i);
        mask[i] = 2;
        while (st.length) {
          const j = st.pop()!;
          const b = (j / len) | 0;
          const a = j - b * len;
          cnt++;
          const q = px(a, b);
          for (let k = 0; k < 3; k++) (sum[k] += d[q + k]), (sq += d[q + k] * d[q + k]);
          if (a < a0) a0 = a;
          if (a > a1) a1 = a;
          if (b < b0) b0 = b;
          if (b > b1) b1 = b;
          for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const na = a + da;
            const nb = b + db;
            if (na < 0 || nb < 0 || na >= len || nb >= deep) continue;
            const mk = mask[nb * len + na];
            if (mk !== 1 && mk !== 2) rim++;
            if (mk === 1) {
              mask[nb * len + na] = 2;
              st.push(nb * len + na);
            }
          }
        }
        // 끝까지 닿은 것은 배경 그림, 모서리에 걸친 것은 옆 변의 배경
        if (b0 < 1 || a0 < 1 || a1 > len - 2 || cnt < 3) continue;
        // 글자 · 마크인지 가려냄: 한 가지 색이고, 둘레가 고른 바탕이고, 크기가 적당해야 함 (사진 · 무늬 · 띠 · 테두리는 뺌)
        const long = Math.max(a1 - a0, b1 - b0) + 1;
        const thin = Math.min(a1 - a0, b1 - b0) + 1;
        if (long > 42 * s || long < 0.9 * s || (long > 14 * s && long / thin > 9)) continue;
        const c = sum.map((v) => v / cnt);
        const sd = Math.sqrt(Math.max(0, sq / cnt - c[0] * c[0] - c[1] * c[1] - c[2] * c[2]) / 3);
        if (sd > 64) continue; // 가장자리가 부드럽게 번지는 만큼은 봐 줌
        const g = Math.max(1, Math.round(s));
        let flat = 0;
        let rough = 0;
        for (let b = Math.max(0, b0 - g); b <= Math.min(deep - 1, b1 + g); b++)
          for (let a = Math.max(0, a0 - g); a <= Math.min(len - 1, a1 + g); a++) {
            const v = mask[b * len + a];
            if (v === 0) flat++;
            else if (v === 3) rough++;
          }
        if (rough > (flat + rough) * 0.45 + rim * 0.6) continue;
        const bx = si < 2 ? { x: X0 + a0, y: si === 0 ? Y0 + b0 : Y1 - b1, w: a1 - a0 + 1, h: b1 - b0 + 1 } : { x: si === 2 ? X0 + b0 : X1 - b1, y: Y0 + a0, w: b1 - b0 + 1, h: a1 - a0 + 1 };
        blobs.push({ x: bx.x / s, y: bx.y / s, w: bx.w / s, h: bx.h / s, c, cx: (rim * rim) / (12.57 * cnt) });
      }
    });
  }
  const vlines: number[] = [];
  const vfull: number[] = [];
  if (lines && !blank) {
    const rows = Y1 - Y0;
    let best = 0;
    let bestX = 0;
    let lastX = 0;
    const flush = () => {
      if (best > 0.5) vlines.push(((bestX + lastX) / 2 + 0.5) / s), vfull.push(best);
      best = 0;
    };
    for (let x = X0 + 3; x < X1 - 3; x++) {
      let n = 0;
      for (let y = Y0; y < Y1; y += 2) {
        const p = at(x - 1, y);
        const q = at(x + 1, y);
        if (Math.abs(d[p] - d[q]) + Math.abs(d[p + 1] - d[q + 1]) + Math.abs(d[p + 2] - d[q + 2]) > 14) n += 2;
      }
      const f = n / rows;
      if (f > 0.5) {
        if (f > best) {
          best = f;
          bestX = lastX = x;
        } else if (f > best - 0.04) lastX = x;
      } else if (best) flush();
    }
    flush();
  }
  return { blank, blobs: marksOnly(blobs), edgeInk, vlines, vfull, vivid, colored };
}
function merge(bs: Box[], gap = 2.2): Box[] {
  const out = bs.map((b) => ({ ...b }));
  for (let again = true; again; ) {
    again = false;
    outer: for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        if (a.x - gap < b.x + b.w && b.x - gap < a.x + a.w && a.y - gap < b.y + b.h && b.y - gap < a.y + a.h) {
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          out[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
          out.splice(j, 1);
          again = true;
          break outer;
        }
      }
  }
  return out;
}

export async function analyze(src: Src, i: number, trim: Trim, lines: boolean): Promise<PageInfo> {
  const { w, h } = src.size(i);
  const px = lines ? 1800 : Math.min(1100, Math.max(src.n > 40 ? 560 : 700, (Math.max(w, h) / 25.4) * (src.n > 40 ? 52 : 80)));
  const c = await src.draw(i, px);
  const r = scan(c, w, h, trim, lines);
  const text: (Box & { s: string })[] = [];
  const off = src.offAt?.(i) || src.off;
  const num: number[] = [];
  const small: number[] = [];
  let noFont = false;
  let notes = false;
  let dpi: number | null = src.kind === "img" ? 300 / trim.k : null;
  if (src.page) {
    const pg = await src.page(i);
    const v = pg.getViewport({ scale: 1 });
    const mm = MM * (pg.userUnit || 1);
    try {
      const tc = await pg.getTextContent();
      for (const t of tc.items) {
        if (!t.str || !t.str.trim()) continue;
        const [a, b, cc, dd, e, f] = t.transform;
        const L = Math.hypot(a, b) || 1;
        const up = Math.hypot(cc, dd) || t.height;
        const ux = cc / (up || 1);
        const uy = dd / (up || 1);
        const pts = [[0, -0.12], [t.width, -0.12], [0, 0.74], [t.width, 0.74]].map(([m, n]) => v.convertToViewportPoint(e + (a / L) * m + ux * up * n, f + (b / L) * m + uy * up * n));
        const xs = pts.map((p: number[]) => p[0] * mm - (off?.x || 0));
        const ys = pts.map((p: number[]) => p[1] * mm - (off?.y || 0));
        const bx = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), s: t.str.trim() };
        if (bx.x + bx.w < 0 || bx.y + bx.h < 0 || bx.x > w || bx.y > h) continue;
        text.push(bx);
        if (up * trim.k * (pg.userUnit || 1) < 4.6 && up > 0.5 && bx.s.length > 1) small.push(up * trim.k * (pg.userUnit || 1));
        const m = bx.s.match(/^[-–—·.\s|]*(\d{1,4})[-–—·.\s|pP]*$/);
        if (m && (bx.y < 24 || bx.y + bx.h > h - 24)) num.push(Number(m[1]));
      }
      for (const fn of Object.keys(tc.styles || {})) {
        try {
          if (pg.commonObjs.has(fn) && pg.commonObjs.get(fn)?.missingFile) noFont = true;
        } catch {}
      }
    } catch {}
    try {
      notes = (await pg.getAnnotations({ intent: "print" })).some((x: any) => /^(Text|Highlight|Underline|StrikeOut|Squiggly|Ink|Caret)$/.test(x.subtype));
    } catch {}
    try {
      const dd = await minDpi(pg, src.ops);
      if (dd !== null) dpi = dd / trim.k;
    } catch {}
  }
  let pre: Pre | null = null;
  try {
    pre = (await src.pre?.(i)) ?? null;
  } catch {}
  return { w, h, ...r, text, dpi, num, notes, tiny: small.length > 2 ? Math.min(...small) : 0, noFont: pre ? pre.fonts.length > 0 : noFont, pre };
}

/** 재단선에 딱 붙은(SAFE) 걸리는 글자 · 그림 (파일 쪽 기준 mm) */
export function dangers(p: PageInfo, t: Trim): Box[] {
  const s = (t.safe ?? SAFE) / t.k;
  const eps = 0.15;
  const x0 = t.x, y0 = t.y, x1 = t.x + t.w, y1 = t.y + t.h;
  const hit = (b: Box) => {
    if (b.x > x1 || b.y > y1 || b.x + b.w < x0 || b.y + b.h < y0) return false; // 어차피 잘려 나가는 바깥
    return (!t.open?.[0] && b.x < x0 + s - eps) || b.y < y0 + s - eps || (!t.open?.[1] && b.x + b.w > x1 - s + eps) || b.y + b.h > y1 - s + eps;
  };
  return merge([...p.text.filter(hit), ...p.blobs.filter(hit)], 1.5);
}

// ── 판정 ──
export type Issue = { lv: "bad" | "warn" | "info" | "ok"; t: string; d?: string; at?: { slot: "cover" | "main"; pages: number[] }; size?: string };
export type Folds = { front: number[]; back: number[]; names: [string[], string[]] };
export type Opts = { size: string; side: "both" | "one"; coverSide: "one" | "both"; paper: "copy" | "mojo"; fold: string; joined: boolean; fit: Fit; inner: string; coat: boolean; split: "auto" | "none" | Order };

/** 내지 종이별 한 쪽 두께(mm) — brprint.co.kr 책등 계산기 값 (모조 백색 100g 0.059는 사장님 기준 100쪽 5.9mm와 같음). 랑데뷰는 울트라 화이트 (사장님이 쓰는 종이) */
export const PAPERS: Record<string, { p: number; tint?: string }> = {
  "모조지 80g": { p: 0.046108 },
  "모조지 100g": { p: 0.059 },
  "모조지 150g": { p: 0.085 },
  "미색모조지 80g": { p: 0.045313, tint: "#FDFAF0" },
  "미색모조지 100g": { p: 0.056436, tint: "#FDFAF0" },
  "스노우지 100g": { p: 0.043902 },
  "스노우지 120g": { p: 0.058133 },
  "스노우지 150g": { p: 0.072292 },
  "랑데뷰 105g": { p: 0.0674107142857143 },
  "랑데뷰 130g": { p: 0.0803424657534247 },
  "랑데뷰 160g": { p: 0.09888 }, // 표에 없어 130g에서 어림 (160 ÷ 130)
  "랑데뷰 190g": { p: 0.11742 }, // 어림
  "랑데뷰 240g": { p: 0.14832 }, // 어림
  "스노우지 200g": { p: 0.1 },
  "스노우지 250g": { p: 0.125 }, // 표에 없어 어림
};
/** 품목마다 고를 수 있는 종이 (주문서 선택지와 같게) */
export const PAPER_OF: Record<Product, string[]> = {
  perfect: ["모조지 80g", "모조지 100g", "모조지 150g", "미색모조지 80g", "미색모조지 100g", "스노우지 100g", "스노우지 120g", "스노우지 150g", "랑데뷰 105g", "랑데뷰 130g", "랑데뷰 160g"],
  saddle: ["모조지 100g", "모조지 150g", "스노우지 100g", "스노우지 120g", "스노우지 150g", "스노우지 200g", "스노우지 250g", "랑데뷰 130g", "랑데뷰 160g", "랑데뷰 190g"],
  leaflet: ["스노우지 200g", "스노우지 150g", "스노우지 250g", "랑데뷰 160g", "랑데뷰 190g", "랑데뷰 240g"],
  sheet: ["스노우지 100g", "스노우지 150g", "스노우지 200g", "스노우지 250g", "랑데뷰 160g", "랑데뷰 190g", "랑데뷰 240g"],
  spring: [],
  card: ["랑데뷰 240g", "스노우지 250g"], // 명함은 이 두 가지만, 코팅 없음
};
export const finOf = (paper: string) => (/랑데뷰/.test(paper) ? "rdv" : /스노우/.test(paper) ? "snow" : "mojo");
export const canCoat = (paper: string) => /스노우/.test(paper) && Number(paper.match(/(\d+)g/)?.[1]) >= 190;
export const sheetTh = (paper: string) => (PAPERS[paper]?.p ?? 0.059) * 2;

/** 책등(세네카) mm, 소수점 한 자리. 딱 반(8.85)일 때도 brprint 계산기와 같은 숫자가 나오게 쪽수 × 두께로 계산 */
export const spineOf = (sheets: number, paper: string) => Number((sheets * 2 * (PAPERS[paper]?.p ?? 0.059)).toFixed(1));

/** 손님에게 보이는 종이 이름 */
export const paperName = (p: string) => p.replace(/^랑데뷰 /, "랑데뷰 울트라 화이트 ");
/** 계산기 표에 없어 어림한 두께인지 (무선 내지) */
export const guessTh = (p: string) => p === "랑데뷰 160g";

/** 이어진 무선 표지 파일 크기 (뒤 + 책등 + 앞 + 사방 3mm). 상철은 위아래로 이어짐 */
export const coverFile = (W: number, H: number, T: number, top: boolean): [number, number] => {
  const r = (n: number) => Math.round(n * 10) / 10;
  return top ? [r(W + 6), r(H * 2 + T + 6)] : [r(W * 2 + T + 6), r(H + 6)];
};

/** 접는 자리 (완성 크기 기준 mm, 왼쪽부터) — 사장님 확인값: A4 97·100·100, A3 138·141·141, A5 68·71·71 */
export function panelsOf(fold: string, W: number): { front: number[]; back: number[]; names: [string[], string[]] } {
  if (fold === "3단 접지") {
    const big = (W + 3) / 3;
    const p = [big - 3, big, big];
    return { front: p, back: [...p].reverse(), names: [["안쪽으로 접히는 면", "뒤표지", "앞표지"], ["안쪽 1", "안쪽 2", "안쪽 3"]] };
  }
  const n = fold === "반접지" ? 2 : fold === "4단 병풍" ? 4 : fold === "3단 병풍" ? 3 : 1;
  const p = Array(n).fill(W / n);
  const nm = (a: string) => p.map((_, i) => (n === 1 ? a : `${a} ${i + 1}`));
  return { front: p, back: p, names: n === 2 ? [["뒤표지", "앞표지"], ["안쪽 1", "안쪽 2"]] : [nm("앞면"), nm("뒷면")] };
}
export const foldLines = (ps: number[]) => ps.slice(0, -1).reduce<number[]>((a, v) => [...a, (a[a.length - 1] || 0) + v], []);

/**
 * 디자인이 나뉘는 자리가 접는 선에서 몇 mm 벗어났는지 (완성 크기 기준, 재단 여백은 뺌).
 * off가 없으면 나뉘는 자리를 못 찾은 것. 접는 선 양쪽에 똑같이 떨어진 두 줄은 칸 사이 여백이라 맞는 것으로 봄
 */
export function seamsOf(p: PageInfo | null | undefined, t: Trim, widths: number[]): { off?: number; gutter?: boolean }[] {
  const fold = foldLines(widths);
  if (!p) return fold.map(() => ({}));
  const vs = p.vlines.map((v, i) => ({ x: (v - t.x) * t.k, full: (p.vfull?.[i] ?? 1) > 0.85 })).filter((v) => v.x > 4 && v.x < t.W - 4);
  const out = fold.map((f): { off?: number; gutter?: boolean } => {
    const near = (side: 1 | -1) => vs.map((v) => (v.x - f) * side).filter((d) => d >= 0 && d < 16).sort((a, b) => a - b)[0];
    const [l, r] = [near(-1), near(1)];
    if (l !== undefined && r !== undefined && Math.min(l, r) > 1.5 && Math.abs(l - r) <= 2.2) return { gutter: true };
    const best = vs.filter((v) => Math.abs(v.x - f) < 9 && (v.full || Math.abs(v.x - f) < 4)).sort((a, b) => Math.abs(a.x - f) - Math.abs(b.x - f))[0];
    return best ? { off: best.x - f } : {};
  });
  // 크게 어긋난 파일: 위아래로 꽉 찬 선들이 칸 수만큼 고르게 나뉘어 있을 때만
  const n = widths.length;
  if (n > 2 && out.some((o) => o.off === undefined && !o.gutter)) {
    const full = vs.filter((v) => v.full).map((v) => v.x).sort((a, b) => a - b);
    const okW = (w: number) => w > (t.W / n) * 0.72 && w < (t.W / n) * 1.28;
    let hit: number[] | null = null;
    const walk = (at: number, got: number[]) => {
      if (got.length === n - 1) {
        const d = (a: number[]) => a.reduce((s, x, i) => s + Math.abs(x - fold[i]), 0);
        if (okW(t.W - at) && (!hit || d(got) < d(hit))) hit = got;
        return;
      }
      for (const x of full) if (okW(x - at)) walk(x, [...got, x]);
    };
    walk(0, []);
    if (hit) (hit as number[]).forEach((x, i) => (out[i] = { off: x - fold[i] }));
  }
  return out;
}

const r0 = (n: number) => String(Math.round(n));
const mmx = (w: number, h: number) => `${r0(w)}×${r0(h)}mm`;
export const PAGE_TH = 0.118; // 모조 100g 한 장 두께 (사장님 확인값: 100쪽 ≈ 5.9mm)

type Slot = { src: Src; trim: Trim; pages: (PageInfo | null)[]; trims?: Trim[]; /** 짜맞춘 리플렛과 펼친 면의 재단 자리 */ leaf?: Leaf | null; sheet?: Trim };
const nums = (a: number[]) => a.map((i) => i + 1);

/** 공통: 쪽 크기 섞임 · 가장자리 · 도련 · 화질 · 글꼴 */
const nearSize = (w: number, h: number) => {
  // 책은 A4 아래, 면적이 가장 가까운 크기
  const a = Math.min(w * h, 210 * 297);
  return ["A4", "B5", "A5", "B6"].sort((p, q) => Math.abs(SIZES[p][0] * SIZES[p][1] - a) - Math.abs(SIZES[q][0] * SIZES[q][1] - a))[0];
};
/** 프로그램 기본값이라 모르고 보내는 크기 */
function oddOf(w: number, h: number): { t: string; d: string } | null {
  const is = (a: number, b: number) => (Math.abs(w - a) < 2 && Math.abs(h - b) < 2) || (Math.abs(w - b) < 2 && Math.abs(h - a) < 2);
  if (is(215.9, 279.4)) return { t: "미국 레터(Letter) 크기예요 (216×279mm)", d: "워드나 구글 문서의 용지가 'Letter'로 되어 있으면 이렇게 저장돼요. 용지를 A4로 바꿔 다시 저장해 주시면 딱 맞아요." };
  if (is(338.67, 190.5) || is(254, 190.5) || is(254, 142.9) || is(254, 158.75)) return { t: `PPT 화면 크기 파일이에요 (${mmx(w, h)})`, d: "A4와 비율이 달라서 그대로 맞추면 위아래나 양옆이 비어요. PPT '디자인 → 슬라이드 크기'를 A4로 바꿔 다시 저장해 주시면 꽉 차요." };
  return null;
}
/** 책에서 흔히 쓰는 판형 (주문서에서는 별사이즈) */
const BOOKS: [string, number, number][] = [["신국판", 152, 225], ["46판", 128, 188], ["46배판", 188, 257], ["크라운판", 176, 248], ["국제 규격 B5", 176, 250]];
function common(slot: "cover" | "main", s: Slot, label: string, noEdgeInk: boolean): Issue[] {
  const out: Issue[] = [];
  const { src, trim: t } = s;
  const L = label ? label + " " : "";
  const base = baseSize(src);
  const tr = (i: number) => s.trims?.[i] || t;
  const page = (i: number) => src.size(i);
  const m = src.mark?.m || 0;
  const own = { w: base.w - 2 * m, h: base.h - 2 * m }; // 재단선 안쪽 크기
  const odd: number[] = [];
  const turned: number[] = [];
  for (let i = 0; i < src.n; i++) {
    const z = src.size(i);
    if (s.leaf?.slots.some((r) => r.some((q) => q.p === i && q.scale === 1 && q.w / (s.leaf!.widths[0][0] || 1) > 0.9))) continue; // 접는 칸에 맞춰 너비만 다른 쪽
    if (Math.abs(z.w - base.w) > 2 || Math.abs(z.h - base.h) > 2) (Math.abs(z.w - base.h) <= 2 && Math.abs(z.h - base.w) <= 2 ? turned : odd).push(i);
  }
  const wide = turned.length && src.n > 6 && turned.length <= src.n * 0.4; // 보고서 중간의 가로 표 · 도면
  if (wide) out.push({ lv: "warn", t: `${L}가로로 놓인 쪽이 섞여 있어요`, d: "가로로 긴 표나 도면이면 옆으로 눕혀 크게 넣을지, 줄여서 바로 넣을지 요청사항에 적어 주세요. 미리보기에는 줄여서 넣은 모습으로 보여 드려요.", at: { slot, pages: nums(turned) } });
  else if (turned.length) out.push({ lv: "bad", t: `${L}방향이 다른 쪽이 있어요`, d: "다른 쪽과 가로·세로가 반대예요. 그대로 인쇄하면 작게 줄거나 옆으로 누워요. 미리보기에는 다른 쪽과 같은 크기에 맞춰 보여 드려요.", at: { slot, pages: nums(turned) } });
  if (odd.length) {
    const nm = (w: number, h: number) => Object.keys(SIZES).find((k) => [0, 3].some((e) => (Math.abs(w - SIZES[k][0] - 2 * e) < 2 && Math.abs(h - SIZES[k][1] - 2 * e) < 2) || (Math.abs(h - SIZES[k][0] - 2 * e) < 2 && Math.abs(w - SIZES[k][1] - 2 * e) < 2))) || mmx(w, h);
    const kinds = Array.from(new Set(odd.map((i) => nm(page(i).w, page(i).h))));
    const to = t.name || mmx(t.W, t.H);
    out.push({ lv: "bad", t: `${L}크기가 섞여 있어요 (${nm(base.w, base.h)} ${base.n}쪽 · ${kinds.slice(0, 2).join(", ")} ${odd.length}쪽)`, d: `가장 많은 크기를 기준으로 모두 ${to}로 통일해서 보여 드려요. 다른 크기였던 쪽은 커지거나 작아지고 여백이 생길 수 있으니 확인해 주세요. 원하는 크기가 다르면 '완성 크기'에서 바꿔 주세요.`, at: { slot, pages: nums(odd) } });
  }

  if (!s.leaf) out.push(...sizing(src, t, L, slot));
  const all = s.pages.filter(Boolean).length >= src.n; // 아직 살펴보는 중이면 찾은 것만 먼저 알려 줌
  const edge = s.pages.flatMap((p, i) => (p && dangers(p, tr(i)).length ? [i] : []));
  const txt = edge.filter((i) => dangers({ ...s.pages[i]!, blobs: [] }, tr(i)).length);
  const mk = edge.filter((i) => !txt.includes(i));
  if (noEdgeInk && edge.length) out.push({ lv: "warn", t: `${L}가장자리 흰 여백에 걸리는 글자·마크가 있어요`, d: "기본 인쇄는 사방 약 5mm가 비어서 나와요. 끝에서 5mm보다 안쪽으로 옮기거나 '풀페이지'로 바꿔 주세요.", at: { slot, pages: nums(edge) } });
  else {
    if (txt.length) out.push({ lv: "bad", t: `${L}끝에 딱 붙은 글자가 있어요`, d: "재단할 때 조금 잘릴 수 있어요. 글자를 안쪽으로 2~3mm만 옮겨 주시면 안전해요.", at: { slot, pages: nums(txt) } });
    if (mk.length) out.push({ lv: "warn", t: `${L}끝에 딱 붙은 마크나 글자 모양이 있어요`, d: "로고나 글자라면 안쪽으로 2~3mm만 옮겨 주세요. 배경 그림이면 그대로 두셔도 괜찮아요.", at: { slot, pages: nums(mk) } });
  }
  if (all && !edge.length) out.push({ lv: "ok", t: `${L}가장자리에 잘릴 만한 글자가 안 보여요` });
  if (!noEdgeInk && t.bleed >= 0 && t.bleed < 1) {
    const ink = s.pages.flatMap((p, i) => (p && p.edgeInk ? [i] : []));
    if (ink.length) out.push({ lv: "warn", t: `${L}배경이 끝까지 있는데 재단 여백이 없어요`, d: `잘린 끝에 얇은 흰 선이 보일 수 있어요. 배경을 사방 3mm씩 더 크게${t.name && t.k === 1 ? `(${mmx(t.W + 6, t.H + 6)})` : ""} 만들어 주시면 깔끔해요.`, at: { slot, pages: nums(ink) } });
  }
  const low = s.pages.flatMap((p, i) => (p && p.dpi !== null && p.dpi < LOW_DPI ? [i] : []));
  if (low.length) out.push({ lv: "warn", t: `${L}많이 흐린 사진이 있어요`, d: `가장 낮은 곳이 약 ${r0(Math.min(...low.map((i) => s.pages[i]!.dpi!)))}dpi라서 인쇄하면 눈에 띄게 흐려요. 더 큰 원본이 있으면 바꿔 주세요.`, at: { slot, pages: nums(low) } });
  const viv = s.pages.flatMap((p, i) => (p && p.vivid ? [i] : []));
  if (viv.length && src.color !== "cmyk") out.push({ lv: "warn", t: `${L}인쇄하면 탁해지는 색이 있어요`, d: "화면용 색(RGB)이라 형광처럼 밝은 색은 잉크로 낼 수 없어요. 지금 '인쇄 색'으로 보여 드리고 있으니 '화면 색'과 비교해 보세요. 실제 색은 기계와 종이에 따라 조금 달라요.", at: { slot, pages: nums(viv) } });
  else if (all && src.color === "cmyk") out.push({ lv: "ok", t: `${L}인쇄용 색(CMYK) 파일이에요` });
  else if (all && (src.color === "rgb" || src.color === "mixed")) out.push({ lv: "info", t: `${L}화면용 색(RGB) 파일이에요`, d: "인쇄할 때 CMYK로 바뀌어요. 크게 달라지는 색은 안 보여요." });
  const nf = s.pages.flatMap((p, i) => (p && p.noFont ? [i] : []));
  const pre = s.pages.map((p) => p?.pre || null);
  const pick = (f: (p: Pre) => boolean) => nums(pre.flatMap((p, i) => (p && f(p) ? [i] : [])));
  const uniq = (f: (p: Pre) => string[]) => [...new Set(pre.flatMap((p) => (p ? f(p) : [])))];
  const few = (a: string[]) => a.slice(0, 4).join(", ") + (a.length > 4 ? ` 외 ${a.length - 4}개` : "");
  if (nf.length) {
    const fn = uniq((p) => p.fonts);
    out.push({ lv: "warn", t: `${L}글꼴이 파일 안에 안 들어 있어요`, d: `${fn.length ? `안 들어 있는 글꼴: ${few(fn)}. ` : ""}인쇄소 컴퓨터에 없는 글꼴이면 다른 모양으로 바뀌거나 글자가 깨져요. 글꼴을 포함해서 PDF로 저장하거나 글자를 윤곽선으로 바꿔 주세요.`, at: { slot, pages: nums(nf) } });
  }
  const nd = pick((p) => p.notdef);
  if (nd.length) out.push({ lv: "bad", t: `${L}빈 네모로 나올 수 있는 글자가 있어요`, d: "고르신 글꼴에 없는 글자(특수문자 · 한자 · 드문 한글)예요. 그 글자만 다른 글꼴로 바꿔 주세요.", at: { slot, pages: nd } });
  const wo = pick((p) => p.whiteOver);
  if (wo.length) out.push({ lv: "bad", t: `${L}인쇄하면 사라질 수 있는 흰색이 있어요`, d: "흰 글자나 흰 도형에 '오버프린트(겹쳐 찍기)'가 켜져 있어요. 화면에는 보여도 인쇄하면 안 나올 수 있어요. 일러스트레이터나 인디자인의 '특성' 창에서 오버프린트를 꺼 주세요.", at: { slot, pages: wo } });
  const ov = pick((p) => p.over);
  if (ov.length) out.push({ lv: "warn", t: `${L}색이 섞여 나올 수 있는 곳이 있어요`, d: "색 글자나 도형에 '오버프린트(겹쳐 찍기)'가 켜져 있어요. 아래에 다른 색이 있으면 섞여서 화면과 다르게 나올 수 있어요. 일부러 하신 게 아니면 꺼 주세요.", at: { slot, pages: ov } });
  const sp = uniq((p) => p.spots);
  if (sp.length) out.push({ lv: "warn", t: `${L}별색이 들어 있어요`, d: `${few(sp)}. 저희는 CMYK 네 가지 색으로 인쇄해서 별색은 가장 가까운 색으로 바뀌어요. 금색 · 은색 · 형광색은 그 느낌이 안 나요.`, at: { slot, pages: pick((p) => p.spots.length > 0) } });
  const hv = pick((p) => p.ink > 320);
  if (hv.length) out.push({ lv: "info", t: `${L}잉크가 아주 진한 색이 있어요`, d: `CMYK를 더한 값이 가장 높은 곳은 ${Math.max(...pre.map((p) => p?.ink || 0))}%예요. 300% 아래로 낮추면 뭉치거나 묻어나는 걸 줄일 수 있어요.`, at: { slot, pages: hv } });
  const th = pick((p) => p.thin < 0.07);
  if (th.length) out.push({ lv: "info", t: `${L}아주 가는 선이 있어요`, d: "0.07mm(0.2pt)보다 가는 선은 끊기거나 안 보일 수 있어요. 0.25pt 이상으로 해 주시면 안전해요.", at: { slot, pages: th } });
  const ty = s.pages.flatMap((p, i) => (p?.tiny ? [i] : []));
  if (ty.length) out.push({ lv: "info", t: `${L}아주 작은 글자가 있어요`, d: `가장 작은 글자가 약 ${Math.min(...ty.map((i) => s.pages[i]!.tiny!)).toFixed(1)}pt예요. 5pt보다 작으면 읽기 어려울 수 있어요.`, at: { slot, pages: nums(ty) } });
  const rc = pick((p) => p.rich > 60);
  if (rc.length) out.push({ lv: "info", t: `${L}작은 검정 글자가 네 가지 잉크로 되어 있어요`, d: "글자 가장자리가 살짝 번져 보일 수 있어요. 본문 글자는 검정 한 가지(K100)로 바꿔 주시면 더 또렷해요.", at: { slot, pages: rc } });
  const nt = s.pages.flatMap((p, i) => (p?.notes ? [i] : []));
  if (nt.length) out.push({ lv: "warn", t: `${L}메모나 형광펜 표시가 남아 있어요`, d: "PDF 프로그램에서 붙인 메모·형광펜·밑줄은 그대로 인쇄될 수 있어요. 교정용이면 지우고 다시 저장해 주세요.", at: { slot, pages: nums(nt) } });
  const seen = src.kind === "pdf" && all && s.pages.every((p) => p?.pre);
  if (seen && !nf.length && !nd.length) out.push({ lv: "ok", t: `${L}글꼴이 모두 파일 안에 들어 있어요` });
  if (seen && !wo.length && !ov.length) out.push({ lv: "ok", t: `${L}오버프린트 문제가 없어요`, d: pick((p) => p.blackOver).length ? "검정 글자에만 켜져 있는데, 이건 정상이에요." : undefined });
  if (src.kind === "pdf" && all && !seen) out.push({ lv: "info", t: `${L}오버프린트와 별색은 확인하지 못했어요`, d: "파일이 크거나 잠겨 있어서 속까지 읽지 못한 쪽이 있어요." });
  return out;
}

/** 완성 크기 · 비율 · 재단선 안내 */
function sizing(src: Src, t: Trim, L: string, slot: "cover" | "main"): Issue[] {
  const out: Issue[] = [];
  const base = baseSize(src);
  const m = src.mark?.m || 0;
  const own = { w: base.w - 2 * m, h: base.h - 2 * m };
  const inside = t.marks || m > 0.8;
  if (inside && m > 5.5) out.push({ lv: "ok", t: `${L}파일 안의 재단선을 찾았어요`, d: `재단선 안쪽 ${mmx(own.w, own.h)}만 완성 크기로 보고, 바깥의 표시와 여백은 잘라 낸 모습으로 보여 드려요.` });
  if (src.kind === "img" && !t.name) return [{ lv: "warn", t: `${L}만들 크기를 골라 주세요`, d: "그림 파일에는 실제 크기가 없어요. 아래 단추나 '완성 크기'에서 고르시면 여백이 생기는지, 잘리는지 보여 드려요.", size: "A4" }];
  if (t.fit) {
    const f = `파일은 ${mmx(own.w, own.h)}, ${t.name}는 ${mmx(t.W, t.H)}라 비율이 달라요.`;
    const gx = ((own.w - t.w) / 2) * t.k; // +면 좌우가 잘림, -면 좌우가 빔
    const gy = ((own.h - t.h) / 2) * t.k;
    const side = Math.abs(gx) > Math.abs(gy) ? "왼쪽·오른쪽이" : "위·아래가";
    const g = Math.max(Math.abs(gx), Math.abs(gy)).toFixed(1);
    out.push(t.fit === "in" ? { lv: "warn", t: `${L}${t.name}에 맞추면 ${side} ${g}mm씩 비어요`, d: `${f} 내용이 모두 보이게 맞춘 모습이에요. 여백이 싫으시면 '꽉 채우기'를 눌러 보시거나 파일을 ${t.name}로 다시 만들어 주세요.` } : { lv: "bad", t: `${L}${t.name}에 꽉 채우면 ${side} ${g}mm씩 잘려요`, d: `${f} 잘리는 자리에 글자가 있는지 '재단선 보기'에서 확인해 주세요.` });
  } else if (t.k > 1.03 || t.k < 0.97) {
    if (src.kind === "pdf") out.push({ lv: "warn", t: `${L}크기를 ${t.k > 1 ? "키워서" : "줄여서"} 인쇄하게 돼요`, d: `파일은 ${mmx(own.w, own.h)}인데 ${t.name}(${mmx(t.W, t.H)})로 맞추면 ${t.k.toFixed(2)}배예요. 글자 크기도 같이 바뀌어요.` });
    else out.push({ lv: "info", t: `${L}그림 파일이라 ${t.name}로 보고 확인했어요`, d: "JPG·PNG에는 실제 크기가 없어요. 다른 크기로 만드실 거면 위에서 크기를 골라 주세요." });
  } else if (!t.name && BOOKS.some(([, a, b]) => Math.abs(t.W - a) < 1.3 && Math.abs(t.H - b) < 1.3)) {
    const [nm] = BOOKS.find(([, a, b]) => Math.abs(t.W - a) < 1.3 && Math.abs(t.H - b) < 1.3)!;
    out.push({ lv: "info", t: `${L}${nm} 크기예요 (${mmx(t.W, t.H)})`, d: `주문서에서는 '별사이즈'로 골라 주세요.${nm === "국제 규격 B5" ? " 우리나라에서 흔히 쓰는 B5는 182×257mm예요." : ""}` });
  } else if (!t.name && t.bleed >= 2 && !t.marks) {
    out.push({ lv: "info", t: `${L}별사이즈 ${mmx(t.W, t.H)} + 재단 여백 ${t.bleed}mm로 봤어요`, d: `파일은 ${mmx(own.w, own.h)}예요. 재단 여백을 뺀 크기가 맞는지 확인해 주세요.` });
  } else if (!t.name) {
    const near = slot === "main" ? nearSize(own.w, own.h) : "";
    out.push({ lv: "warn", t: `${L}자주 쓰는 크기가 아니에요 (${mmx(own.w, own.h)})`, d: `일부러 정한 별사이즈면 괜찮아요. 아니라면 만들 크기에 맞춰 보세요. 여백이 생기는지, 잘리는지 바로 보여 드려요.`, size: near });
  } else out.push({ lv: "ok", t: `${L}크기 ${t.name}${t.W > t.H && !isCard(t.name) ? " 가로" : ""} (${mmx(t.W, t.H)})${t.bleed ? ` + 재단 여백 ${t.bleed}mm` : ""}` });
  return out;
}

function numbering(s: Slot): Issue[] {
  const off = new Map<number, number>();
  s.pages.forEach((p, i) => p?.num.forEach((n) => off.set(n - i, (off.get(n - i) || 0) + 1)));
  let best = 0;
  let cnt = 0;
  off.forEach((v, k) => v > cnt && ((cnt = v), (best = k)));
  const withNum = s.pages.filter((p) => p?.num.length).length;
  if (withNum < 5 || cnt < withNum * 0.6) return [];
  const bad = s.pages.flatMap((p, i) => (p && p.num.length && !p.num.includes(i + best) ? [i] : []));
  if (!bad.length) return [{ lv: "ok", t: "적힌 쪽번호가 순서대로예요" }];
  return [{ lv: "warn", t: "쪽 순서를 확인해 주세요", d: "적혀 있는 쪽번호가 앞뒤와 이어지지 않아요. 빠지거나 바뀐 쪽이 있을 수 있어요.", at: { slot: "main", pages: nums(bad) } }];
}
function blanks(s: Slot, ends: boolean): Issue[] {
  const b = s.pages.flatMap((p, i) => (p?.blank && (ends || (i > 0 && i < s.src.n - 1)) ? [i] : []));
  if (s.src.n > 1 && s.pages.every((p) => p?.blank)) return [{ lv: "bad", t: "모든 쪽이 비어 있어요", d: "저장이 잘못됐을 수 있어요. PDF를 직접 열어서 내용이 보이는지 확인해 주세요." }];
  return b.length ? [{ lv: "info", t: `아무것도 없는 빈 쪽이 ${b.length}개 있어요`, d: "일부러 비운 쪽이면 괜찮아요.", at: { slot: "main", pages: nums(b) } }] : [];
}
const spreadHint = (s: Slot, saddle: boolean): Issue[] => {
  const sp = s.src.spread;
  if (s.src.unfolded) return [{ lv: "ok", t: `판이 짜진 파일이라 한 쪽씩 풀었어요 (${s.src.n / 2}장면 → ${s.src.n}쪽)`, d: "책으로 묶었을 때의 순서로 보여 드려요. 순서가 이상하면 '판 순서'를 바꿔 보세요." }];
  if (!sp) return [];
  if (saddle) return [{ lv: "info", t: "두 쪽이 붙은 판일 수도 있어요", d: `${mmx(s.src.size(0).w, s.src.size(0).h)}는 ${sp.name || mmx(sp.half.w, sp.half.h)} 두 쪽 크기이기도 해요. 판이 짜진 파일이면 '판 순서'에서 골라 주세요.` }];
  return [];
};

export type CoverPlan = { mode: "none" | "single" | "wrap"; /** 쪽 끝에서 완성선까지 */ bleed: number; /** 실제 재단 여백 */ cut: number; spine: number; both: boolean; /** 재단선 없는 큰 종이 한가운데에 표지가 놓인 파일: 옆 여백 */ bx?: number };
/** 이어진 표지의 완성 자리 */
export const wrapTrim = (p: CoverPlan, z: { w: number; h: number }, marks: boolean): Trim => ({ x: p.bx ?? p.bleed, y: p.bleed, w: z.w - 2 * (p.bx ?? p.bleed), h: z.h - 2 * p.bleed, W: z.w, H: z.h, name: "표지", bleed: p.cut, k: 1, marks });
/** 표지 파일이 낱장인지, 뒤표지·책등·앞표지가 이어진 한 장인지 */
export function planCover(c: Src | null, W: number, H: number, coverSide: "one" | "both", T = 0): CoverPlan {
  if (!c) return { mode: "none", bleed: 0, cut: 0, spine: 0, both: false };
  const m = c.mark?.m || 0;
  const z = { w: c.size(0).w - 2 * m, h: c.size(0).h - 2 * m };
  // 재단선은 없는데 종이가 표지보다 사방으로 훨씬 크면, 가운데에 놓인 표지로 봄 (책등은 내지 두께로)
  const dy = (z.h - H) / 2;
  const dx = (z.w - 2 * W - T) / 2;
  if (!m && dy > 5.5 && dx > 5.5) return { mode: "wrap", bleed: dy, bx: dx, cut: 3, spine: T, both: coverSide === "both" && c.n > 1 };
  const e = Math.max(0, Math.min(5, (z.h - H) / 2));
  const b = e < 0.8 ? 0 : e;
  const cut = c.mark ? c.mark.bleed : Math.round(b * 10) / 10;
  if (z.w > 2 * W - 3) return { mode: "wrap", bleed: b + m, cut, spine: Math.max(0, z.w - 2 * W - 2 * b), both: coverSide === "both" && c.n > 1 };
  return { mode: "single", bleed: e + m, cut, spine: 0, both: coverSide === "both" && c.n >= 4 };
}

export function judge(product: Product, o: Opts, main: Slot | null, cover: Slot | null, plan: CoverPlan): Issue[] {
  const out: Issue[] = [];
  if (product === "perfect" && !main && cover) out.push({ lv: "info", t: "내지 파일을 넣으면 책이 완성돼요" });
  if (!main) return out;
  const n = main.src.n;
  const t = main.trim;
  const book = product === "perfect" || product === "spring" || product === "saddle";
  if (main.src.joined) out.push({ lv: "info", t: `PDF ${main.src.joined.length}개를 이름 순서로 이어 봤어요`, d: `${main.src.joined.slice(0, 4).join(" → ")}${main.src.joined.length > 4 ? " …" : ""}. 순서가 맞는지 보시고, 보내실 때는 하나로 합쳐 주세요.` });
  const odd = t.name ? null : oddOf(t.W, t.H);
  if (book) {
    const ss = Math.min(t.W, t.H);
    const ll = Math.max(t.W, t.H);
    const two = product !== "saddle" && !!main.src.spread?.sure; // 두 쪽이 붙은 파일이면 크기 얘기는 하지 않음
    if (two) out.push({ lv: "bad", t: "두 쪽이 붙은 펼침면 파일이에요", d: `${main.src.spread!.name || mmx(main.src.spread!.half.w, main.src.spread!.half.h)} 두 쪽이 한 장에 붙어 있어요. 한 쪽씩 순서대로 저장해 주세요. 인디자인은 내보낼 때 '스프레드'를 끄면 돼요.` });
    else if (odd) out.push({ lv: "warn", ...odd, size: "A4" });
    else if (ss > 212 || ll > 299) out.push({ lv: "bad", t: `책으로 만들기엔 너무 커요 (${mmx(t.W, t.H)})`, d: "책은 A4(210×297mm)까지 만들 수 있어요. A4에 맞추면 여백이 생기는지, 잘리는지 바로 보여 드려요.", size: "A4" });
    else if (product === "spring" && t.name !== "A4") out.push({ lv: "bad", t: `스프링제본은 A4만 하고 있어요 (지금 ${t.name || mmx(t.W, t.H)})`, d: "A4에 맞추면 어떻게 보이는지 확인해 보세요.", size: "A4" });
    out.push(...spreadHint(main, product === "saddle"));
    if (!two && product !== "spring" && t.W > t.H && t.W > 213) out.push({ lv: "info", t: "이 크기의 가로형은 위로 넘기는 책(상철)이에요", d: "A4 · B5 가로형은 옆으로 넘기게 만들 수 없어서 위로 넘기는 모습으로 보여 드려요." });
  }
  if (product === "saddle") {
    if (n < 8) out.push({ lv: "bad", t: `쪽수가 부족해요 (지금 ${n}쪽)`, d: "중철은 8쪽부터 만들 수 있어요." });
    else if (n % 4) {
      const add = 4 - (n % 4);
      out.push({ lv: "bad", t: `쪽수가 안 맞아요 (지금 ${n}쪽)`, d: `중철은 종이 한 장이 4쪽이라 4의 배수여야 해요. ${add}쪽을 더해 ${n + add}쪽으로 하거나 ${n % 4}쪽을 빼서 ${n - (n % 4)}쪽으로 맞춰 주세요. 미리보기에는 뒤에 빈 쪽 ${add}개를 넣어 보여 드려요.` });
    } else out.push({ lv: "ok", t: `쪽수 ${n}쪽, 4의 배수로 맞아요` });
  }
  if (product === "spring") {
    const sh = o.side === "both" ? Math.ceil(n / 2) : n;
    if (sh > 100) out.push({ lv: "bad", t: `한 권으로는 너무 두꺼워요 (${sh}장)`, d: "스프링은 한 권에 50장(양면 100쪽)까지예요. 1~4권만 만드실 때는 200쪽까지 돼요." });
    else if (sh > 50) out.push({ lv: "warn", t: `두꺼운 스프링이에요 (${sh}장)`, d: "50장(양면 100쪽)을 넘으면 1~4권만 만들 수 있고 추가금이 있어요. 5권부터는 나눠 묶거나 무선제본으로 바꿔 주세요." });
    else out.push({ lv: "ok", t: `${n}쪽 · 종이 ${sh}장` });
    out.push({ lv: "info", t: "앞뒤에 무광 반투명 PVC 필름이 들어가요", d: "맨 앞과 맨 뒤에 필름을 한 장씩 덧대요. 필름 아래로 표지가 비쳐 보여요." });
    if (o.side === "both" && n % 2) out.push({ lv: "info", t: "쪽수가 홀수예요", d: "마지막 장 뒷면은 빈 종이로 나와요." });
    // 구멍 자리 (왼쪽으로 넘길 때 앞쪽 쪽은 왼쪽, 뒤쪽 쪽은 오른쪽)
    const hole = 8;
    const bad = main.pages.flatMap((p, i) => {
      if (!p) return [];
      const left = o.side === "one" || i % 2 === 0;
      const lim = left ? t.x + hole / t.k : t.x + t.w - hole / t.k;
      return p.text.some((b) => (left ? b.x < lim && b.x + b.w > t.x : b.x + b.w > lim && b.x < t.x + t.w)) ? [i] : [];
    });
    if (bad.length && t.W < t.H) out.push({ lv: "warn", t: "스프링 구멍에 걸릴 수 있는 글자가 있어요", d: "제본되는 쪽은 구멍이 뚫려요. 글자를 더 안쪽으로 옮겨 주세요.", at: { slot: "main", pages: nums(bad) } });
    out.push(o.paper === "copy" ? { lv: "info", t: "기본 인쇄는 사방에 약 5mm 흰 여백이 있어요", d: "종이를 자르지 않고 그대로 묶어요. 끝까지 꽉 차게 하려면 '풀페이지'를 골라 주세요." } : { lv: "info", t: "풀페이지는 크게 인쇄한 뒤 잘라서 꽉 채워요", d: "모조지 100g으로 나가고 추가금이 있어요." });
  }
  if (product === "perfect") {
    const inN = !cover && o.joined && n >= 3 ? n - 2 : n; // 표지가 같이 든 파일은 앞뒤 표지를 뺌
    const sh = o.side === "both" ? Math.ceil(inN / 2) : inN;
    const T = sh * sheetTh(o.inner);
    out.push({ lv: "info", t: `내지 ${inN}쪽 · 종이 ${sh}장 · 책등 약 ${T.toFixed(1)}mm`, d: `${paperName(o.inner)} 기준이에요. 종이를 바꾸면 두께도 달라져요.${guessTh(o.inner) ? " 이 종이는 어림값이라 표지는 확인하고 만들어 드려요." : ""}` });
    if (o.side === "both" && inN % 2) out.push({ lv: "info", t: "쪽수가 홀수예요", d: "마지막 장 뒷면은 빈 종이로 나와요." });
    if (plan.mode === "none") out.push({ lv: o.joined && n >= 3 ? "ok" : "warn", t: o.joined && n >= 3 ? `내지 파일로 표지를 만들었어요 (1쪽 앞표지 · ${n}쪽 뒤표지)` : o.joined ? "쪽수가 적어서 표지를 만들 수 없어요" : "표지 파일이 아직 없어요", d: o.joined && n >= 3 ? "책등은 앞표지와 비슷한 색으로 덮어 드려요. 내지는 2쪽부터 시작해요." : o.joined ? "앞표지 · 내지 · 뒤표지, 3쪽 이상인 파일이어야 해요." : "표지를 넣으면 앞뒤와 책등까지 감싸서 보여 드려요." });
    if (cover) {
      const z = cover.src.size(0);
      const ch = z.h - 2 * plan.bleed;
      if (Math.abs(ch - t.H) > 3) out.push({ lv: "bad", t: "표지와 내지 크기가 달라요", d: `표지 높이 ${r0(ch)}mm, 내지 높이 ${r0(t.H)}mm예요. 같은 크기로 맞춰 주세요.` });
      if (plan.mode === "wrap") {
        if (plan.bx) out.push({ lv: "warn", t: "큰 종이 한가운데를 표지로 봤어요", d: `파일은 ${r0(z.w)}×${r0(z.h)}mm인데 재단선을 찾지 못했어요. 책등은 내지 두께 ${T.toFixed(1)}mm로 잡았으니 앞뒤 그림이 맞는지 봐 주세요.` });
        else if (plan.spine > T + 60) out.push({ lv: "warn", t: `표지가 앞뒤와 책등을 합친 것보다 ${r0(plan.spine - T)}mm 넓어요`, d: "안으로 접는 날개가 있는 표지라면 만들 수 있는지 먼저 물어봐 주세요. 미리보기에는 남는 폭이 책등처럼 보여요." });
        else if (plan.spine < 0.6 && T > 1) out.push({ lv: "bad", t: "표지에 책등(세네카) 자리가 없어요", d: `뒤표지와 앞표지 사이에 약 ${T.toFixed(1)}mm를 넣어 주세요.` });
        else if (Math.abs(plan.spine - T) > Math.max(1.5, T * 0.25)) out.push({ lv: "warn", t: `표지 책등이 ${plan.spine.toFixed(1)}mm예요`, d: `내지 쪽수로 보면 약 ${T.toFixed(1)}mm예요(${o.inner} 기준). 차이가 크면 표지 그림이 앞이나 뒤로 밀려요.` });
        else out.push({ lv: "ok", t: `표지가 뒤 · 책등 ${plan.spine.toFixed(1)}mm · 앞으로 이어져 있어요` });
      } else {
        if (z.w - 2 * (cover.src.mark?.m || 0) < t.W - 3) out.push({ lv: "bad", t: "표지 폭이 내지보다 좁아요", d: `표지 ${r0(z.w)}mm, 내지 ${r0(t.W)}mm예요.` });
        if (cover.src.n === 1) out.push({ lv: "info", t: "표지가 앞면 한 쪽이에요", d: "뒤표지와 책등은 앞표지와 비슷한 색으로 덮어 드려요." });
        else if (o.coverSide === "both" && cover.src.n < 4) out.push({ lv: "warn", t: `표지 양면은 4쪽이 필요해요 (지금 ${cover.src.n}쪽)`, d: "앞표지 · 앞표지 안쪽 · 뒤표지 안쪽 · 뒤표지 순서로 넣어 주세요." });
        else if (cover.src.n === 3) out.push({ lv: "warn", t: "표지 쪽수가 3쪽이에요", d: "단면은 앞·뒤 2쪽, 양면은 4쪽이에요. 지금은 1쪽을 앞, 마지막 쪽을 뒤로 보여 드려요." });
      }
      if (plan.both) out.push({ lv: "ok", t: plan.mode === "wrap" ? "양면 표지 판 2장면이에요 (바깥 · 안쪽)" : "양면 표지 4쪽이에요", d: plan.mode === "wrap" ? "1쪽은 뒤표지·책등·앞표지, 2쪽은 앞표지 안쪽과 뒤표지 안쪽으로 봤어요. 표지를 열어 안쪽을 확인해 주세요." : "1쪽 앞표지 · 2쪽 앞표지 안쪽 · 3쪽 뒤표지 안쪽 · 4쪽 뒤표지 순서로 봤어요. 표지를 열어 안쪽을 확인해 주세요." });
      // 표지 가장자리는 이어진 한 장 전체로 봄
      const ct: Trim = plan.mode === "wrap" ? wrapTrim(plan, z, !!cover.src.mark?.marks) : cover.trim;
      out.push(...common("cover", { ...cover, trim: ct }, "표지", false).filter((x) => !(plan.mode === "wrap" && /표지 크기/.test(x.t))));
    }
  }
  if (product === "leaflet") {
    const z = /병풍/.test(o.fold);
    const nm = z ? ["앞면", "뒷면"] : ["겉면", "안쪽면"];
    const lf = main.leaf;
    const st = main.sheet || t;
    const need = o.fold === "반접지" ? 4 : o.fold === "4단 병풍" ? 8 : 6;
    if (lf) {
      const pg = (a: number[]) => a.map((p) => (p < 0 ? "빈 면" : `${p + 1}쪽`)).join(" | ");
      const ord = lf.wide ? "1쪽은 앞표지, 2쪽은 펼친 안쪽, 3쪽은 뒤표지예요." : lf.one ? "한쪽 면만 있어서 반대쪽은 비워 뒀어요." : o.fold === "반접지" ? "1쪽은 앞표지, 2·3쪽은 펼친 안쪽, 4쪽은 뒤표지예요." : z ? `1~${need / 2}쪽은 앞면, ${need / 2 + 1}~${need}쪽은 뒷면이에요.` : "1쪽은 앞표지, 2·3·4쪽은 펼친 안쪽, 5쪽은 안으로 접히는 면, 6쪽은 뒤표지예요. 5쪽과 6쪽 순서를 꼭 확인해 주세요.";
      out.push({ lv: "ok", t: `${n}쪽을 ${o.fold} 순서로 맞췄어요`, d: `${ord} 인쇄할 때는 ${nm[0]} ${pg(lf.sides[0])}, ${nm[1]} ${pg(lf.sides[1])} 순서로 놓여요.` });
      const pw = st.W / (need / 2);
      const nameOf = (w: number, h: number) => Object.keys(SIZES).find((k) => (Math.abs(w - SIZES[k][0]) < 2 && Math.abs(h - SIZES[k][1]) < 2) || (Math.abs(w - SIZES[k][1]) < 2 && Math.abs(h - SIZES[k][0]) < 2));
      const small = nameOf(st.W / 2, st.H);
      out.push({ lv: "info", t: `펼치면 ${st.name || mmx(st.W, st.H)}, 접으면 ${(o.fold === "반접지" && small) || `약 ${mmx(pw, st.H)}`}예요`, d: st.name === "A3" && o.fold === "반접지" ? "펼친 크기를 A4로 해서 접었을 때 A5가 되게 하시려면 '완성 크기'에서 A4를 골라 주세요." : "'완성 크기'는 펼쳤을 때 크기예요." });
      if (lf.missing.length) out.push({ lv: "warn", t: `${lf.missing.join("·")}쪽이 없어서 빈 면으로 뒀어요`, d: `${o.fold}는 모두 ${need}쪽이에요. ${o.fold === "반접지" ? "뒤표지를" : "빠진 쪽을"} 비워 두실 거면 그대로 주문하셔도 돼요.` });
      if (!z && need === 6) {
        const ps = panelsOf(o.fold, st.W);
        const off = lf.sides.flatMap((a, i) => a.filter((p, j) => p >= 0 && Math.abs(lf.widths[i][j] * st.k - (i ? ps.back : ps.front)[j]) > 0.9));
        if (off.length) out.push({ lv: "warn", t: "쪽 너비가 접는 칸과 조금 달라요", d: `${lf.one ? "안으로 접히는 3쪽은" : "안으로 접히는 면(5쪽)과 그 뒷면(4쪽)은"} ${+ps.front[0].toFixed(1)}mm, 나머지는 ${+ps.front[1].toFixed(1)}mm여야 걸리지 않고 접혀요. 지금은 모두 비슷한 너비라 그림이 접는 선에서 1~2mm 밀릴 수 있어요.`, at: { slot: "main", pages: nums(off.sort((x, y) => x - y)) } });
      }
    } else if (n > 2) {
      const base = baseSize(main.src);
      out.push({ lv: "warn", t: `${o.fold}와 쪽수가 안 맞아요 (지금 ${n}쪽)`, d: `${o.fold}는 접은 면이 모두 ${need}쪽이거나, ${nm[0]}·${nm[1]}을 펼친 그대로 만든 2쪽이어야 해요. 지금은 앞의 두 쪽만 보여 드려요.${base.w > base.h ? " 종류가 여러 개면 두 쪽씩 나눠서 넣어 주세요." : n <= 8 ? " 접는 방법을 바꿔 보세요." : " 쪽수가 많으면 중철이 맞을 수 있어요."}` });
    }
    if (n === 1) out.push({ lv: "info", t: `한 쪽만 있어서 ${nm[1]}은 비워 뒀어요` });
    if (!lf && t.W < t.H) out.push(o.fold === "반접지" ? { lv: "warn", t: `접으면 폭이 ${r0(t.W / 2)}mm로 좁아져요`, d: `세로 파일 한 쪽을 통째로 반 접은 모습이에요. 접었을 때 ${t.name || "이 크기"}가 되게 하시려면 앞표지 · 안쪽 두 쪽 · 뒤표지까지 4쪽으로 넣어 주세요.` } : { lv: "warn", t: "세로로 긴 파일이에요", d: "여러 번 접는 리플렛은 보통 가로로 길게 만들어요. 방향을 확인해 주세요." });
    if (st.W > 452) out.push({ lv: "bad", t: `펼친 폭이 450mm를 넘어요 (${r0(st.W)}mm)`, d: "펼쳤을 때 가로 450mm까지 접을 수 있어요. '완성 크기'에서 더 작은 크기를 골라 보세요." });
    const ps = panelsOf(o.fold, t.W);
    // 재단 여백: 사방 2mm 이상 (2026-12-24 사장님)
    if (st.bleed >= 0 && st.bleed < 1.9 && !(main.src.kind === "img" && !main.pages.some((p) => p?.edgeInk))) {
      const ink = main.pages.some((p) => p?.edgeInk);
      out.push({ lv: ink ? "bad" : "warn", t: st.bleed < 0.5 ? "재단 여백이 없어요" : `재단 여백이 ${st.bleed}mm뿐이에요`, d: `리플렛은 사방 2mm 이상 여백이 있어야 해요. ${ink ? "배경을 바깥으로 늘려서 " : ""}파일을 ${mmx(st.W + 4, st.H + 4)}보다 크게(보통 3mm씩, ${mmx(st.W + 6, st.H + 6)}) 만들어 주세요. 접는 칸은 여백을 뺀 완성선에서부터 재요.` });
    }
    if (!lf) {
      const sides = main.pages.slice(0, 2).map((p, i) => ({ p, w: i ? ps.back : ps.front, s: seamsOf(p, t, i ? ps.back : ps.front) }));
      const num = (a: number[]) => a.map((x) => +x.toFixed(1)).join(" · ");
      const b = t.k > 0.97 && t.k < 1.03 && t.x > 1.5 ? t.x : 0; // 파일에 들어 있는 여백
      // 왜 어긋났는지 짐작
      const all3 = (f: (x: { w: number[]; s: { off?: number }[] }) => boolean) => sides.every((x) => !x.p || !x.s.some((o) => o.off !== undefined) || (x.s.every((o) => o.off !== undefined) && f(x)));
      const cuts = (x: { w: number[]; s: { off?: number }[] }) => [0, ...foldLines(x.w).map((f, k) => f + x.s[k].off!), t.W];
      const same = (a: number[]) => Math.max(...a) - Math.min(...a) < 1.3;
      const wid = (c: number[]) => c.slice(1).map((v, k) => v - c[k]);
      const equal = o.fold === "3단 접지" && all3((x) => same(wid(cuts(x))));
      const equalB = b > 0 && all3((x) => same(wid(cuts(x).map((v, k, a) => (k === 0 ? -b : k === a.length - 1 ? t.W + b : v)))));
      const shift = b > 0 && all3((x) => x.s.every((q) => Math.abs(q.off! + b) < 0.7)) ? "왼쪽" : b > 0 && all3((x) => x.s.every((q) => Math.abs(q.off! - b) < 0.7)) ? "오른쪽" : "";
      const swap = o.fold === "3단 접지" && all3((x) => foldLines([...x.w].reverse()).every((f, k) => Math.abs(cuts(x)[k + 1] - f) < 0.8));
      const why = shift || equalB ? `재단 여백 ${+b.toFixed(1)}mm까지 넣어서 ${equalB && !shift ? "똑같이 나누신" : "재신"} 것 같아요. ` : swap ? "겉면과 안쪽면의 칸 순서가 서로 바뀐 것 같아요. " : equal ? "세 칸을 똑같이 나누신 것 같아요. 안으로 접히는 칸은 3mm 좁아야 해요. " : "";
      const look: { i: number; w: number[]; part: boolean; cross: boolean }[] = [];
      sides.forEach(({ p, w, s }, i) => {
        if (!p) return;
        const side = nm[i];
        const at = { slot: "main" as const, pages: [i + 1] };
        const ls = foldLines(w).map((x) => t.x + x / t.k);
        const cross = p.text.filter((q) => ls.some((x) => q.x < x - 0.8 && q.x + q.w > x + 0.8));
        if (cross.length) out.push({ lv: "warn", t: `${side}: 접는 선에 걸린 글자가 있어요`, d: `'${cross[0].s.slice(0, 18)}'${cross.length > 1 ? ` 외 ${cross.length - 1}곳` : ""}. 접힌 자리는 글자가 갈라져 보일 수 있어요.`, at });
        const wrong = s.flatMap((q, k) => (q.off !== undefined && Math.abs(q.off) > 0.9 ? [[k, q.off]] : []));
        const where = `${b ? "완성선" : "왼쪽 끝"}에서 ${num(w)}mm로 나눠 주세요.${b ? ` 여백 ${+b.toFixed(1)}mm가 있으니 파일 왼쪽 끝에서는 ${foldLines(w).map((x) => +(x + b).toFixed(1)).join("mm, ")}mm 자리가 접는 선이에요.` : ""}`;
        if (wrong.length) out.push({ lv: wrong.some(([, d]) => Math.abs(d) > 2.3) ? "bad" : "warn", t: `${side}: 접히는 자리가 안 맞아요`, d: `${why}디자인이 ${wrong.map(([k, d]) => `${s.length > 1 ? `${["첫", "두", "세"][k]} 번째 ` : ""}접는 선보다 ${d > 0 ? "오른쪽" : "왼쪽"}으로 ${Math.abs(d).toFixed(1)}mm`).join(", ")} 벗어났어요. ${where}`, at });
        else if (s.every((q) => q.off !== undefined || q.gutter)) out.push({ lv: "ok", t: `${side}: 접히는 자리가 맞아요 (${num(w)}mm)` });
        else if (!p.blank && w.length > 1) look.push({ i, w, part: s.some((q) => q.off !== undefined || q.gutter), cross: !!cross.length || !p.text.length });
      });
      if (look.length) out.push({ lv: "info", t: `${look.length === 1 ? `${nm[look[0].i]}: ` : ""}접히는 자리를 눈으로 한 번 봐 주세요`, d: `칸을 나누는 색이나 선이 ${look.some((x) => x.part) ? "일부만 " : "안 "}보여서 자동으로는 다 확인하지 못했어요.${look.some((x) => x.cross) ? "" : " 접는 선에 걸린 글자는 없어요."} 분홍 선이 접히는 자리예요 (${look.map((x) => `${nm[x.i]} ${num(x.w)}`).join(", ")}mm).`, at: { slot: "main", pages: look.map((x) => x.i + 1) } });
    }
  }
  if (product === "card") {
    const need = mmx(t.W + 4, t.H + 4);
    const b = baseSize(main.src);
    const m = main.src.mark?.m || 0;
    const many = main.src.kind === "pdf" && (b.w - 2 * m) * (b.h - 2 * m) > (t.W + 4) * (t.H + 4) * 2.5;
    if (many) out.push({ lv: "bad", t: "큰 종이에 여러 장을 얹은 파일 같아요", d: `명함 한 면이 PDF 한 쪽이 되게, ${need} 크기로 만들어 주세요. 여러 장을 얹는 일은 저희가 해요.` });
    else if (t.fit || t.bleed < 1.8) out.push({ lv: main.pages.some((p) => p?.edgeInk) ? "bad" : "warn", t: `작업 크기를 ${need}로 만들어 주세요`, d: `${main.src.kind === "img" ? "사진이 완성 크기에 딱 맞아서 남는 여백이 없어요" : `지금은 ${mmx((b.w - 2 * m) * (t.fit ? 1 : t.k), (b.h - 2 * m) * (t.fit ? 1 : t.k))}예요`}. 완성은 ${mmx(t.W, t.H)}이고, 자를 때 필요한 여백이 사방 2mm씩 있어야 해요. 배경만 끝까지 넓히고 글자와 로고는 그대로 두시면 돼요.` });
    else out.push({ lv: "ok", t: "사방 2mm 작업 여백이 있어요" });
    if (n === 1) out.push({ lv: "info", t: "앞면만 있어요", d: "뒷면도 인쇄하시려면 앞 · 뒤 2쪽으로 넣어 주세요." });
    else if (o.side === "both" && n % 2) out.push({ lv: "warn", t: `쪽수가 홀수예요 (지금 ${n}쪽)`, d: "앞 · 뒤 · 앞 · 뒤 순서로 짝을 맞춰 주세요. 모두 앞면만 있는 명함이면 '단면'을 골라 주세요." });
    if (n > (o.side === "both" ? 2 : 1)) out.push({ lv: "info", t: `명함 ${Math.ceil(n / (o.side === "both" ? 2 : 1))}종으로 봤어요`, d: o.side === "both" ? "두 쪽씩 앞 · 뒤로 묶었어요." : "한 쪽을 한 종류로 봤어요." });
  }
  if (product === "sheet") {
    const js = ([["B2", 515, 728], ["B3", 364, 515]] as [string, number, number][]).find(([, a, b]) => !t.name && Math.abs(Math.min(t.W, t.H) - a) < 2 && Math.abs(Math.max(t.W, t.H) - b) < 2);
    if (js) out.push({ lv: "warn", t: `일반 ${js[0]} 크기예요 (${js[1]}×${js[2]}mm)`, d: `저희 ${js[0]}는 ${mmx(...SIZES[js[0]])}예요. 비율이 조금 달라서 맞추면 여백이 생기거나 끝이 살짝 잘려요. 어떻게 되는지 바로 보여 드려요.`, size: js[0] });
    else if (!t.marks && t.name === "B2" && Math.abs(t.k - 1) < 0.02 && t.bleed > 3.4) {
      const z = baseSize(main.src);
      out.push({ lv: "bad", t: `작업 크기가 516×746mm보다 커요 (${mmx(z.w, z.h)})`, d: "포스터는 완성 510×740mm에 사방 3mm 여백까지, 516×746mm가 가장 큰 작업 크기예요. 여백을 사방 3mm로 줄여 주세요." });
    } else if (Math.min(t.W, t.H) > 512 || Math.max(t.W, t.H) > 742) out.push({ lv: "bad", t: `포스터 최대 크기보다 커요 (${mmx(t.W, t.H)})`, d: "가장 큰 포스터는 완성 510×740mm(B2), 사방 3mm 여백을 넣은 작업 크기로 516×746mm예요. 줄이면 어떻게 보이는지 확인해 보세요.", size: Math.abs(Math.max(t.W, t.H) / Math.min(t.W, t.H) - 1.414) < 0.02 ? "A2" : "B2" });
    if (n > 2) out.push({ lv: "info", t: `${n}쪽이 들어 있어요`, d: "종류가 여러 개면 수량을 종류마다 알려 주세요." });
  }
  if (main.leaf && main.sheet) out.push(...sizing(main.leaf.src, main.sheet, "펼친 ", "main").map((x) => (/자주 쓰는/.test(x.t) ? { lv: "info" as const, t: `펼친 크기가 별사이즈예요 (${mmx(main.sheet!.W, main.sheet!.H)})`, d: "일부러 정한 크기면 괜찮아요. 정해진 크기로 하시려면 '완성 크기'에서 골라 주세요." } : x)));
  out.push(...common("main", main, product === "perfect" ? "내지" : "", product === "spring" && o.paper === "copy").filter((x) => (product !== "card" && product !== "leaflet") || !/배경이 끝까지 있는데 재단 여백이 없어요/.test(x.t)));
  if (main.pages.every(Boolean) && book) {
    const col = main.pages.filter((p) => p?.colored).length;
    if (product !== "saddle" && col === 0) out.push({ lv: "info", t: "색이 있는 쪽이 없어요 (모두 흑백)" }); // 한 쪽이라도 칼라면 칼라 (쪽수는 안 셈)
  }
  if (main.pages.every(Boolean) && book) out.push(...numbering(main), ...blanks(main, product === "perfect"));
  const drop = (re: RegExp) => {
    for (let i = out.length - 1; i >= 0; i--) if (re.test(out[i].t)) out.splice(i, 1);
  };
  if (out.some((x) => /펼침면 파일이에요/.test(x.t))) drop(/자주 쓰는 크기/);
  if (out.some((x) => /여러 장을 얹은/.test(x.t))) drop(/맞추면|앞면만 있어요/);
  // 너무 큰 파일은 한 번만 말함
  if (out.some((x) => x.size && (x.lv === "bad" || /레터|PPT|일반 B/.test(x.t)))) for (let i = out.length - 1; i >= 0; i--) if (out[i].lv === "warn" && out[i].size && /자주 쓰는/.test(out[i].t)) out.splice(i, 1);
  if (product === "card") out.forEach((x) => {
    const ko = (y: string) => y.replace(/파일을 명함로/g, `파일을 ${mmx(t.W + 4, t.H + 4)}로`).replace(/명함는/g, "명함은").replace(/명함(\([^)]*\))?로/g, "명함$1으로");
    x.t = ko(x.t);
    x.d = x.d && ko(x.d);
  });
  if (product === "spring") out.forEach((x) => x.size && (x.size = "A4"));
  const rank = { bad: 0, warn: 1, info: 2, ok: 3 };
  return out.sort((a, b) => rank[a.lv] - rank[b.lv]);
}
