// 파일 안에 든 재단선 찾기: ① PDF에 적힌 재단 크기(TrimBox) ② 네 귀퉁이에 그려진 재단 표시(돔보)
export type Rect = { x: number; y: number; w: number; h: number };
const PT = 25.4 / 72;

async function inflate(b: Uint8Array): Promise<string> {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new TextDecoder("latin1").decode(await new Response(s).arrayBuffer());
}

/** PDF 글자를 훑어 TrimBox를 읽음. 모든 쪽이 같은 값일 때만 씀. view = 쪽 상자(pt) */
export type Color = "rgb" | "cmyk" | "mixed" | null;
/** PDF 안의 색 방식: 색을 칠하는 명령(rg · k)과 사진의 색 공간을 봄 */
async function colorOf(raw: string, buf: Uint8Array): Promise<Color> {
  let rgb = /\/ColorSpace\s*\/(DeviceRGB|CalRGB)/.test(raw) || /\/N\s+3\b/.test(raw) ? 1 : 0;
  let cmyk = /\/ColorSpace\s*\/DeviceCMYK/.test(raw) || /\/N\s+4\b/.test(raw) ? 1 : 0;
  const read = (t: string) => {
    for (const m of t.matchAll(/(?:^|\s)([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:rg|RG)\b/g)) if (m[1] !== m[2] || m[2] !== m[3]) { rgb++; break; }
    if (/(?:^|\s)(?:[\d.]+\s+){4}[kK]\b/.test(t)) cmyk++;
  };
  let i = 0;
  for (let k = 0; k < 60 && (i = raw.indexOf("stream", i)) >= 0; ) {
    const a = raw.charCodeAt(i + 6) === 13 ? i + 8 : i + 7;
    const e = raw.indexOf("endstream", a);
    if (e < 0) break;
    const head = raw.slice(Math.max(0, raw.lastIndexOf("obj", i)), i);
    if (e - a < 3e6 && !/\/Image|\/FontFile|\/Length1|\/ObjStm|\/XRef|\/N\s+\d|\/CIDFontType0C|\/Type1C|\/Metadata/.test(head)) {
      k++;
      try {
        read(/FlateDecode/.test(head) ? await inflate(buf.subarray(a, Number(head.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]) + a || e)) : raw.slice(a, e));
      } catch {}
    }
    i = e + 9;
  }
  return rgb ? (cmyk ? "mixed" : "rgb") : cmyk ? "cmyk" : null;
}
export async function rawScan(file: Blob, view: number[]): Promise<{ trim: Rect | null; color: Color }> {
  if (file.size > 60 * 1024 * 1024) return { trim: null, color: null };
  const buf = new Uint8Array(await file.arrayBuffer());
  const raw = new TextDecoder("latin1").decode(buf);
  const found = new Map<string, number[]>();
  const grab = (s: string) => {
    for (const m of s.matchAll(/\/TrimBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/g)) {
      const v = m.slice(1, 5).map(Number);
      if (v.every(Number.isFinite)) found.set(v.map((n) => Math.round(n * 2)).join(), v);
    }
  };
  grab(raw);
  if (!found.size && "DecompressionStream" in window) {
    // 쪽 정보가 압축돼 있는 새 PDF
    let i = 0;
    for (let k = 0; k < 80 && (i = raw.indexOf("/ObjStm", i)) >= 0; k++) {
      const st = raw.indexOf("stream", i);
      const a = raw.charCodeAt(st + 6) === 13 ? st + 8 : st + 7;
      const e = raw.indexOf("endstream", a);
      if (st < 0 || e < 0) break;
      const len = Number(raw.slice(raw.lastIndexOf("obj", i), st).match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]) || 0;
      try {
        grab(await inflate(buf.subarray(a, len && len <= e - a ? a + len : e)));
      } catch {}
      i = e;
    }
  }
  const color = await colorOf(raw, buf);
  if (found.size !== 1) return { trim: null, color };
  const [x0, y0, x1, y1] = [...found.values()][0];
  const r = { x: (Math.min(x0, x1) - view[0]) * PT, y: (view[3] - Math.max(y0, y1)) * PT, w: Math.abs(x1 - x0) * PT, h: Math.abs(y1 - y0) * PT };
  const W = (view[2] - view[0]) * PT;
  const H = (view[3] - view[1]) * PT;
  const inside = r.x > -0.3 && r.y > -0.3 && r.x + r.w < W + 0.3 && r.y + r.h < H + 0.3 && r.w > 30 && r.h > 30;
  return { trim: inside && (W - r.w > 1 || H - r.h > 1) ? r : null, color };
}

/** 귀퉁이의 가는 선 여덟 개를 찾아 완성 자리를 구함 */
export function marksOf(c: HTMLCanvasElement, w: number, h: number): Rect | null {
  const W = c.width;
  const H = c.height;
  const s = W / w;
  const d = c.getContext("2d")!.getImageData(0, 0, W, H).data;
  const dark = (x: number, y: number) => {
    const p = (y * W + x) * 4;
    return d[p] + d[p + 1] + d[p + 2] < 560;
  };
  const band = Math.floor(Math.min(W, H) / 2) - 1; // 종이 한쪽에 치우쳐 있어도 찾게 절반씩 봄
  const min = 2 * s;
  // 세로줄이면 v=true. pos 자리에서 [a,b) 구간에 이어진 가는 선이 얼마나 긴지
  const run = (v: boolean, pos: number, a: number, b: number) => {
    let best = 0;
    let n = 0;
    const gap = Math.max(3, Math.round(0.7 * s));
    const L = v ? W : H;
    for (let i = a; i < b; i++) {
      const on = v ? dark(pos, i) : dark(i, pos);
      const wide = [pos - gap, pos + gap].some((q) => q >= 0 && q < L && (v ? dark(q, i) : dark(i, q)));
      n = on && !wide ? n + 1 : 0;
      if (n > best) best = n;
    }
    return best;
  };
  // 두 끝(위·아래 또는 왼·오른쪽) 모두에 선이 있는 자리들
  const find = (v: boolean) => {
    const L = v ? W : H;
    const M = v ? H : W;
    const near = (lo: number, hi: number) => {
      const out: number[] = [];
      for (let p = lo; p < hi; p++)
        if (run(v, p, 0, band) >= min && Math.max(...[-1, 0, 1].map((q) => run(v, Math.min(L - 1, Math.max(0, p + q)), M - band, M))) >= min && (!out.length || p - out[out.length - 1] > 2)) out.push(p);
      return out.length > 14 ? [] : out; // 가는 줄이 많으면 표 · 악보 같은 내용
    };
    return [near(0, band), near(L - band, L)];
  };
  const [xl, xr] = find(true);
  if (!xl.length || !xr.length) return null;
  const [yt, yb] = find(false);
  if (!yt.length || !yb.length) return null;
  const memo = new Map<string, number>();
  const len = (v: boolean, pos: number, a: number, b: number) => {
    const k = `${v}${pos},${a},${b}`;
    let n = memo.get(k);
    if (n === undefined) memo.set(k, (n = run(v, pos, a, b)));
    return n;
  };
  const ok = (x0: number, x1: number, y0: number, y1: number) => {
    const g = 2;
    const hits = [len(true, x0, 0, y0 - g), len(true, x1, 0, y0 - g), len(true, x0, y1 + g, H), len(true, x1, y1 + g, H), len(false, y0, 0, x0 - g), len(false, y1, 0, x0 - g), len(false, y0, x1 + g, W), len(false, y1, x1 + g, W)].filter((n) => n >= min).length;
    if (hits < 7) return false;
    // 선이 안쪽으로 이어지면 재단 표시가 아니라 표 · 테두리
    const into = Math.round(4 * s);
    return [len(true, x0, y0 + g, y0 + into), len(true, x1, y0 + g, y0 + into), len(false, y0, x0 + g, x0 + into), len(false, y1, x0 + g, x0 + into)].filter((n) => n > into * 0.7).length < 2;
  };
  // 가장 큰 네모부터 봄: 변 가운데의 십자 맞춤 표시(⊕)나 책등 자리 표시를 재단선으로 잘못 고르지 않게
  const all: number[][] = [];
  for (const x0 of xl) for (const x1 of xr) for (const y0 of yt) for (const y1 of yb) if (x1 - x0 > 30 * s && y1 - y0 > 30 * s) all.push([x0, x1, y0, y1]);
  all.sort((a, b) => (b[1] - b[0]) * (b[3] - b[2]) - (a[1] - a[0]) * (a[3] - a[2]));
  const big = all.find((q) => ok(q[0], q[1], q[2], q[3]));
  if (!big) return null;
  // 재단 여백용 선이 바깥에 하나 더 있으면 (이중 돔보) 바로 안쪽 것이 완성선
  const near6 = 6.5 * s;
  const best = all.filter((q) => q.every((v, i) => (i % 2 ? big[i] - v : v - big[i]) >= 0 && Math.abs(v - big[i]) <= near6)).reverse().find((q) => ok(q[0], q[1], q[2], q[3])) || big;
  const [x0, x1, y0, y1] = best;
  return { x: (x0 + 0.5) / s, y: (y0 + 0.5) / s, w: (x1 - x0) / s, h: (y1 - y0) / s };
}

/** 완성 자리 바깥으로 그림이 몇 mm 이어지는지 (3 · 2 · 0) */
export const inkOutside = (c: HTMLCanvasElement, w: number, r: Rect) => (inkAt(c, w, r, 2.4) ? 3 : inkAt(c, w, r, 1.6) ? 2 : 0);
function inkAt(c: HTMLCanvasElement, w: number, r: Rect, o: number): boolean {
  const s = c.width / w;
  const g = c.getContext("2d")!;
  const lines = [[r.x + r.w * 0.1, r.y - o, r.w * 0.8, 0], [r.x + r.w * 0.1, r.y + r.h + o, r.w * 0.8, 0], [r.x - o, r.y + r.h * 0.1, 0, r.h * 0.8], [r.x + r.w + o, r.y + r.h * 0.1, 0, r.h * 0.8]];
  return lines.some(([x, y, a, b]) => {
    if (x < 0 || y < 0 || x + a > w || y * s >= c.height) return false;
    const d = g.getImageData(Math.round(x * s), Math.round(y * s), Math.max(1, Math.round(a * s)), Math.max(1, Math.round(b * s))).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 240 || d[i + 1] < 240 || d[i + 2] < 240) n++;
    return n / (d.length / 4) > 0.3;
  });
}
