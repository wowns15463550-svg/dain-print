// 리플렛: 접은 한 면씩 따로 온 파일(4쪽 · 6쪽 · 8쪽)을 겉면 · 안쪽면 두 장으로 짜맞춤
import { baseSize, isCard, SIZES, trimOf, type PageInfo, type Trim } from "./checks";
import type { Src } from "./source";

type Slot = { p: number; x: number; w: number; cx: number; cy: number; scale: number };
export type Leaf = {
  src: Src; // 짜맞춘 두 면 (0 = 겉면/앞면, 1 = 안쪽면/뒷면)
  sides: number[][]; // 면마다 왼쪽부터 놓인 파일 쪽 (-1 = 없음)
  widths: number[][]; // 칸 폭 (파일 mm)
  slots: Slot[][];
  wide: boolean; // 안쪽이 한 장으로 이어진 파일 (1 · 2|3 · 4)
  missing: number[]; // 모자란 쪽 (1부터)
  one: boolean; // 한쪽 면만 있음
};
export const PANELS: Record<string, number> = { 반접지: 2, "3단 접지": 3, "3단 병풍": 3, "4단 병풍": 4 };
export const isZ = (fold: string) => /병풍/.test(fold);

/** 쪽마다 재단 여백을 뺀 자리 */
function own(src: Src, i: number) {
  const z = src.size(i);
  const m = src.mark?.m || 0;
  if (src.mark) return { x: m, y: m, w: z.w - 2 * m, h: z.h - 2 * m, b: src.mark.bleed };
  if (src.kind === "img") return { x: 0, y: 0, w: z.w, h: z.h, b: 0 };
  const t = trimOf(z.w, z.h, "auto", false, Object.keys(SIZES).filter((n) => !isCard(n)));
  if (t.name) return { x: t.x, y: t.y, w: t.w, h: t.h, b: Math.min(5, t.bleed) };
  // 3단처럼 좁은 면: 높이로 여백을 알아냄
  const b = [0, 3, 2, 5].find((k) => [210, 297, 148, 182, 257, 128].some((h) => Math.abs(z.h - h - 2 * k) < 0.8)) ?? 0;
  return { x: b, y: b, w: z.w - 2 * b, h: z.h - 2 * b, b };
}
const near = (a: number, b: number, t = 3) => Math.abs(a - b) <= t;

/** 파일 모양에 어울리는 접는 방법 (알 수 없으면 null) */
export function guessFold(src: Src): string | null {
  if (src.n < 3) return null;
  if (wideOf(src)) return "반접지";
  const z = baseSize(src);
  if (z.w > z.h * 1.02) return null;
  const slim = z.w / z.h < 0.6;
  if (src.n === 4 || (src.n === 3 && !slim)) return "반접지";
  if (src.n === 6 || src.n === 5 || (src.n === 3 && slim)) return "3단 접지";
  if (src.n === 8 || src.n === 7) return "4단 병풍";
  return null;
}
function wideOf(src: Src) {
  if (src.n !== 3) return false;
  const [a, b, c] = [0, 1, 2].map((i) => own(src, i));
  return near(a.w, c.w) && near(a.h, c.h) && near(b.h, a.h) && near(b.w, 2 * a.w, 5);
}

export function gather(src: Src, fold: string): Leaf | null {
  const P = PANELS[fold];
  if (!P || src.n < 3) return null;
  const wide = P === 2 && wideOf(src);
  const z = baseSize(src);
  const tall = z.w <= z.h * 1.02;
  const one = !wide && src.n === P && P >= 3 && z.w / z.h < 0.6;
  if (!wide && !one) {
    if (src.n !== 2 * P && src.n !== 2 * P - 1) return null;
    if (!tall && (src.n !== 2 * P || z.w * P > 456)) return null; // 가로로 긴 쪽은 펼친 면 여러 장일 수 있음
  }
  const has = (i: number) => (i < src.n ? i : -1);
  // 1쪽이 앞표지가 되게 놓는 순서
  const sides = wide ? [[2, 0], [1]]
    : one ? (isZ(fold) ? [[0, 1, 2, 3].slice(0, P), Array(P).fill(-1)] : [Array(P).fill(-1), [0, 1, 2]])
    : P === 2 ? [[has(3), 0], [1, 2]]
    : fold === "3단 접지" ? [[has(4), has(5), 0], [1, 2, 3]]
    : [Array.from({ length: P }, (_, i) => i), Array.from({ length: P }, (_, i) => has(P + i))];
  const ow = Array.from({ length: src.n }, (_, i) => own(src, i));
  const ref = ow[0];
  const bi = Math.max(0, ow.findIndex((_, i) => near(src.size(i).w, z.w, 2) && near(src.size(i).h, z.h, 2)));
  const base = wide ? ref : ow[bi];
  const B = Math.max(0, Math.min(5, Math.min(...ow.map((r) => r.b))));
  // 뒷면은 앞면을 좌우로 뒤집은 폭이라, 폭이 서로 다른 파일도 그대로 씀
  const raw = sides.map((s) => s.map((p) => (p < 0 ? base.w : Math.abs(ow[p].h / base.h - 1) < 0.02 && ow[p].w / base.w > 0.9 && ow[p].w / base.w < (wide ? 2.2 : 1.1) ? ow[p].w : base.w)));
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const H = base.h;
  const W0 = Math.max(...raw.map(sum));
  // A5 두 쪽은 296mm라 A4(297)보다 1mm 모자람 → 정해진 크기에 맞춰 살짝 늘려 흰 줄이 안 생기게
  const std = src.kind === "img" ? undefined : Object.keys(SIZES).filter((n) => !isCard(n)).map((n) => SIZES[n]).flatMap(([a, b]) => [[a, b], [b, a]]).find(([a, b]) => near(W0, a, 1.6) && near(H, b, 1.6));
  const sx = std ? std[0] / W0 : 1;
  const W = W0 * sx;
  raw.forEach((r) => r.forEach((v, j) => (r[j] = v * sx)));
  const slots = sides.map((s, k) => {
    let x = B + (W - sum(raw[k])) / 2;
    return s.map((p, j) => {
      const w = raw[k][j];
      const r = p < 0 ? { x: 0, y: 0, w, h: H } : ow[p];
      const scale = Math.min(w / sx / r.w, H / r.h);
      const f = Math.abs(scale - 1) < 0.02 ? 1 : scale;
      const q = { p, x, w, cx: r.x - (w / sx / f - r.w) / 2, cy: r.y - (H / f - r.h) / 2, scale: f };
      x += w;
      return q;
    });
  });
  const size = { w: W + 2 * B, h: H + 2 * B };
  const out: Src = {
    ...src,
    id: `${src.id}:leaf:${fold}`,
    n: 2,
    size: () => ({ ...size }),
    mark: B > 0 ? { m: B, bleed: B, marks: false } : undefined,
    off: undefined,
    offAt: undefined,
    page: undefined,
    spread: null,
    async draw(i, px) {
      const s = px / Math.max(size.w, size.h);
      const c = document.createElement("canvas");
      c.width = Math.round(size.w * s);
      c.height = Math.round(size.h * s);
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = "high";
      for (const [j, q] of slots[i].entries()) {
        if (q.p < 0) continue;
        const z = src.size(q.p);
        const k = s * q.scale;
        const im = await src.draw(q.p, k * Math.max(z.w, z.h));
        // 바깥 변만 재단 여백까지, 접는 자리는 완성선에서 딱 끊음
        const l = Math.round((j ? q.x : q.x - B) * s);
        const r = Math.round((j < slots[i].length - 1 ? q.x + q.w : q.x + q.w + B) * s);
        g.save();
        g.beginPath();
        g.rect(l, 0, r - l, c.height);
        g.clip();
        g.drawImage(im, q.x * s - q.cx * k * sx, B * s - q.cy * k, z.w * k * sx, z.h * k);
        g.restore();
      }
      return c;
    },
    close() {},
  };
  const want = wide ? 3 : one ? P : 2 * P;
  return { src: out, sides, widths: raw, slots, wide, one, missing: Array.from({ length: want - src.n }, (_, i) => src.n + i + 1) };
}

/** 펼친 면의 재단 자리를 파일 한 쪽의 자리로 옮김. 접는 변은 잘리지 않으니 open으로 표시 */
export function pageTrims(src: Src, leaf: Leaf, t: Trim): Trim[] {
  const out: Trim[] = [];
  leaf.slots.forEach((row) =>
    row.forEach((q, j) => {
      if (q.p < 0) return;
      const last = j === row.length - 1;
      const L = j ? q.x : t.x;
      const R = last ? t.x + t.w : q.x + q.w;
      const f = q.scale;
      const B = leaf.src.mark?.m || 0;
      const w = (R - L) / f;
      const h = t.h / f;
      const W = (R - L) * t.k;
      const name = Object.keys(SIZES).find((n) => (near(W, SIZES[n][0], 1.6) && near(t.H, SIZES[n][1], 1.6)) || (near(W, SIZES[n][1], 1.6) && near(t.H, SIZES[n][0], 1.6))) || "";
      out[q.p] = { x: q.cx + (L - q.x) / f, y: q.cy + (t.y - B) / f, w, h, W, H: t.H, name, bleed: t.bleed, k: t.k * f, marks: t.marks, open: [j > 0, !last] };
    }),
  );
  return out;
}

/** 쪽마다 찾은 글자를 펼친 면 위로 옮김 (재단선 보기에 표시) */
export function sideInfo(leaf: Leaf, i: number, pages: (PageInfo | null)[]): PageInfo | null {
  const z = leaf.src.size(i);
  const B = leaf.src.mark?.m || 0;
  const r: PageInfo = { w: z.w, h: z.h, blank: false, text: [], blobs: [], edgeInk: 0, dpi: null, num: [], noFont: false, vivid: false, colored: true, vlines: [] };
  leaf.slots[i].forEach((q) => {
    const p = q.p >= 0 ? pages[q.p] : null;
    if (!p) return;
    const mv = <T extends { x: number; y: number; w: number; h: number }>(b: T): T => ({ ...b, x: q.x + (b.x - q.cx) * q.scale, y: B + (b.y - q.cy) * q.scale, w: b.w * q.scale, h: b.h * q.scale });
    r.text.push(...p.text.map(mv));
    r.blobs.push(...p.blobs.map(mv));
  });
  return r;
}
