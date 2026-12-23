// 판이 짜져서 온 파일(두 쪽이 한 장에 붙은 파일)을 알아보고 한 쪽씩 풀어 줌
import { MM, type Src } from "./source";

/** print = 인쇄용 판짜기(끝쪽|첫쪽), read = 펼침면(표지 장 + 2|3, 4|5…), seq = 1|2, 3|4… */
export type Order = "print" | "read" | "seq";
export type Spread = { sure: boolean; order: Order; half: { w: number; h: number }; b: number; name: string };
const HALF: Record<string, [number, number]> = { A4: [210, 297], A5: [148, 210], B5: [182, 257], B6: [128, 182] };

const at = (order: Order, n: number, i: number): [number, number] => {
  // 파일 i째 장의 왼쪽·오른쪽에 있는 책 쪽 (0부터)
  if (order === "seq") return [2 * i, 2 * i + 1];
  if (order === "read") return i === 0 ? [n - 1, 0] : [2 * i - 1, 2 * i];
  return i % 2 ? [i, n - 1 - i] : [n - 1 - i, i];
};

export async function findSpread(src: Src): Promise<Spread | null> {
  if (src.kind !== "pdf" || !src.page || src.n < 2) return null;
  const m = src.mark?.m || 0;
  const z = src.size(0);
  for (let i = 1; i < src.n; i++) if (Math.abs(src.size(i).w - z.w) > 2 || Math.abs(src.size(i).h - z.h) > 2) return null;
  const w = z.w - 2 * m;
  const h = z.h - 2 * m;
  let hit: Spread | null = null;
  for (const name of Object.keys(HALF)) {
    const [a, b] = HALF[name];
    for (const e of [0, 2, 3, 5]) if (!hit && Math.abs(w - 2 * a - 2 * e) <= 2.4 && Math.abs(h - b - 2 * e) <= 2.4) hit = { sure: name === "A4" || name === "B5", order: "print", half: { w: a, h: b }, b: e, name };
  }
  // 별사이즈 두 쪽: A4보다 넓은 가로 파일
  if (!hit && w > 304 && h <= 303 && w / h > 1.15 && w <= 430 && Math.abs(w / h - 16 / 9) > 0.02) {
    const e = [3, 2].find((k) => Math.abs(((h - 2 * k) / 5) % 1) < 0.05 && Math.abs(((w - 2 * k) / 10) % 1) < 0.05) || 0;
    hit = { sure: src.n % 2 === 0, order: "print", half: { w: (w - 2 * e) / 2, h: h - 2 * e }, b: e, name: "" };
  }
  if (!hit) return null;
  // 적힌 쪽번호로 순서를 확인
  const N = src.n * 2;
  const pairs: [number, number][] = [];
  const step = Math.max(1, Math.floor(src.n / 16));
  for (let i = 0; i < src.n; i += step) {
    try {
      const pg = await src.page(i);
      const v = pg.getViewport({ scale: 1 });
      const side: number[][] = [[], []];
      for (const t of (await pg.getTextContent()).items as any[]) {
        const s = (t.str || "").match(/^[-–—·.\s|]*(\d{1,4})[-–—·.\s|pP]*$/);
        if (!s) continue;
        const [x, y] = v.convertToViewportPoint(t.transform[4], t.transform[5]);
        const Y = y * MM - (src.off?.y || 0);
        if (Y > m + 26 && Y < z.h - m - 26) continue;
        side[x * MM - (src.off?.x || 0) < z.w / 2 ? 0 : 1].push(Number(s[1]));
      }
      if (side[0].length === 1 && side[1].length === 1) pairs.push([side[0][0], side[1][0]]);
    } catch {}
  }
  const next = pairs.filter(([a, b]) => b === a + 1).length;
  const sums = new Map<number, number>();
  pairs.forEach(([a, b]) => sums.set(a + b, (sums.get(a + b) || 0) + 1));
  const same = Math.max(0, ...sums.values());
  if (pairs.length >= 2 && next >= pairs.length * 0.7 && next >= same) {
    const odd = pairs.filter(([a, b]) => b === a + 1 && a % 2 === 1).length;
    return { ...hit, sure: true, order: odd > next / 2 ? "seq" : "read" };
  }
  if (pairs.length >= 2 && same >= pairs.length * 0.7) return { ...hit, sure: true, order: "print" };
  // 쪽번호가 없으면: 판짜기는 앞뒤가 있어 늘 짝수 장
  if (src.n % 2) return { ...hit, order: N % 4 ? "read" : "print" };
  return hit;
}

export function unfold(src: Src, sp: Spread, order: Order): Src {
  const n = src.n * 2;
  const where: { i: number; r: 0 | 1 }[] = Array(n);
  for (let i = 0; i < src.n; i++) {
    const [l, r] = at(order, n, i);
    where[l] = { i, r: 0 };
    where[r] = { i, r: 1 };
  }
  const x0 = (k: number) => src.size(where[k].i).w / 2 - (where[k].r ? 0 : sp.half.w);
  const y0 = (k: number) => (src.size(where[k].i).h - sp.half.h) / 2;
  return {
    ...src,
    id: src.id + ":" + order,
    n,
    size: () => ({ ...sp.half }),
    mark: { m: 0, bleed: src.mark ? src.mark.bleed : sp.b, marks: false },
    off: undefined,
    unfolded: order,
    offAt: (k) => ({ x: x0(k) + (src.off?.x || 0), y: y0(k) + (src.off?.y || 0) }),
    page: (k) => src.page!(where[k].i),
    pre: src.pre ? (k) => src.pre!(where[k].i) : undefined,
    async draw(k, px) {
      const z = src.size(where[k].i);
      const s = px / Math.max(sp.half.w, sp.half.h);
      const all = await src.draw(where[k].i, s * Math.max(z.w, z.h));
      const f = all.width / z.w;
      const c = document.createElement("canvas");
      c.width = Math.round(sp.half.w * f);
      c.height = Math.round(sp.half.h * f);
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(all, -x0(k) * f, -y0(k) * f);
      return c;
    },
    close() {},
  };
}
