// 리플렛(접지) 금액 — 사장님 단가 계산기(2026-12-27 파일)와 같은 값.
// 인쇄 + 오시 접지 + 재단을 모두 더한 총액만 돌려줌 (항목별 금액은 손님 화면에 보이지 않음).
// 아래 숫자는 판매 단가 기준점. 계산기 단가가 바뀌면 같이 다시 뽑을 것.
import { SIZE_MM, STAR, FOLD_OTHER, type Vals } from "./order-options";

/** 큰 것부터 */
export const LEAF_SIZES = ["A3", "B4", "A4", "B5", "A5", "B6", "A6"];
export const LEAF_PAPERS = ["스노우지 150g", "스노우지 200g", "스노우지 250g", "랑데뷰 160g", "랑데뷰 190g", "랑데뷰 240g"];
export const LEAF_MAX = 5000;
export const LEAF_FOLDS = ["반접지", "3단 접지"];

// [1, 20, 30, 100, 500장, 1,000장부터] 장당 단가
const CURVE: Record<string, number[]> = {
  "A3 스노우지 150g 단면": [1600,800,600,350,250,190], "A4 스노우지 150g 단면": [1100,400,350,210,130,100], "A5 스노우지 150g 단면": [600,300,210,130,75,50],
  "A3 스노우지 150g 양면": [1800,1000,700,500,350,260], "A4 스노우지 150g 양면": [1270,480,440,280,180,130], "A5 스노우지 150g 양면": [690,360,270,170,110,70],
  "A3 스노우지 200g 단면": [1800,900,650,400,280,220], "A4 스노우지 200g 단면": [1300,500,380,230,140,110], "A5 스노우지 200g 단면": [700,330,230,140,85,60],
  "A3 스노우지 200g 양면": [2000,1080,750,550,380,300], "A4 스노우지 200g 양면": [1500,600,480,300,190,150], "A5 스노우지 200g 양면": [810,400,290,190,120,80],
  "A3 스노우지 250g 단면": [2000,1000,700,500,300,260], "A4 스노우지 250g 단면": [1500,580,400,250,150,130], "A5 스노우지 250g 단면": [800,360,250,150,90,70],
  "A3 스노우지 250g 양면": [2200,1160,800,600,400,330], "A4 스노우지 250g 양면": [1730,700,500,330,210,170], "A5 스노우지 250g 양면": [920,440,320,200,130,90],
  "A3 랑데뷰 160g 단면": [1800,900,650,450,300,240], "A4 랑데뷰 160g 단면": [1300,500,350,250,160,120], "A5 랑데뷰 160g 단면": [720,330,230,160,90,60],
  "A3 랑데뷰 160g 양면": [2000,1080,750,600,450,300], "A4 랑데뷰 160g 양면": [1500,600,440,330,220,150], "A5 랑데뷰 160g 양면": [830,400,290,210,130,80],
  "A3 랑데뷰 190g 단면": [2000,1000,700,500,370,300], "A4 랑데뷰 190g 단면": [1400,580,400,270,190,150], "A5 랑데뷰 190g 단면": [800,360,250,170,100,80],
  "A3 랑데뷰 190g 양면": [2200,1160,800,650,480,360], "A4 랑데뷰 190g 양면": [1610,700,500,360,260,180], "A5 랑데뷰 190g 양면": [920,440,320,230,140,90],
  "A3 랑데뷰 240g 단면": [2200,1080,750,550,440,350], "A4 랑데뷰 240g 단면": [1500,650,450,300,220,180], "A5 랑데뷰 240g 단면": [900,390,270,180,110,90],
  "A3 랑데뷰 240g 양면": [2500,1230,850,700,550,410], "A4 랑데뷰 240g 양면": [1730,780,570,390,300,210], "A5 랑데뷰 240g 양면": [1040,470,340,240,150,110],
};
// A6 큰 수량 단가
const A6_LOW: Record<string, number> = { "스노우지 150g 단면": 27, "스노우지 150g 양면": 38, "스노우지 200g 단면": 32, "스노우지 200g 양면": 43, "스노우지 250g 단면": 37, "스노우지 250g 양면": 48, "랑데뷰 160g 단면": 44, "랑데뷰 160g 양면": 55, "랑데뷰 190g 단면": 54, "랑데뷰 190g 양면": 65, "랑데뷰 240g 단면": 64, "랑데뷰 240g 양면": 75 };
// 접는 작업일 때 장당 하한
const FOLD_LOW: Record<string, number[]> = {
  "스노우지 150g 단면": [260,200,130,100,70,50,40],
  "스노우지 150g 양면": [360,270,180,140,90,70,50],
  "스노우지 200g 단면": [310,230,160,120,80,60,40],
  "스노우지 200g 양면": [410,310,210,160,110,80,60],
  "스노우지 250g 단면": [360,270,180,140,90,70,50],
  "스노우지 250g 양면": [460,350,230,180,120,90,60],
  "랑데뷰 160g 단면": [420,320,210,160,110,80,60],
  "랑데뷰 160g 양면": [530,400,270,200,140,100,70],
  "랑데뷰 190g 단면": [520,390,260,200,130,100,70],
  "랑데뷰 190g 양면": [620,470,310,240,160,120,80],
  "랑데뷰 240g 단면": [620,470,310,240,160,120,80],
  "랑데뷰 240g 양면": [720,540,360,270,180,140,90],
};

const CUT: Record<string, number> = { A5: 4000, B6: 5000, A6: 5000 };
const FOLD: [number, number][] = [[10, 10000], [30, 15000], [60, 20000], [100, 25000], [200, 30000], [300, 35000], [400, 40000], [500, 45000], [600, 50000], [700, 55000], [800, 60000], [900, 65000], [1000, 70000], [1500, 75000], [2000, 80000], [2500, 85000], [3000, 90000]];
const SAME: Record<string, string> = { B4: "A3", B5: "A4", B6: "A5" }; // 단가가 같은 크기
const up10 = (u: number) => Math.ceil(u / 10 - 1e-9) * 10;

function curve(q: number, size: string, key: string): number {
  if (size === "A6") {
    const low = A6_LOW[key];
    if (q <= 500) return up10(curve(q, "A5", key) * 0.7);
    const u = curve(500, "A5", key) * 0.7;
    return u <= low ? up10(u) : up10(Math.max(u + ((low - u) * (Math.min(q, 1000) - 500)) / 500, low));
  }
  const [a1, a20, a30, a100, a500, low] = CURVE[`${SAME[size] ?? size} ${key}`];
  if (q <= 20) return up10(a20 + (a1 - a20) * ((20 - q) / 19) ** 2);
  if (q > 500) return up10(Math.max(a500 + ((low - a500) * (Math.min(q, 1000) - 500)) / 500, low));
  const pts = [[20, a20], [30, a30], [100, a100], [500, a500]];
  const i = pts.findIndex(([x]) => q <= x);
  if (i < 1) return up10(a20);
  const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
  return up10(y0 * Math.pow(y1 / y0, Math.log(q / x0) / Math.log(x1 / x0)));
}

const memo: Record<string, number[]> = {}; // 1~n장 중 가장 큰 인쇄 금액 (장수가 늘면 줄지 않게)
function printUnit(q: number, size: string, key: string) {
  const m = (memo[size + key] ||= [0]);
  const n = Math.min(q, 1000);
  for (let i = m.length; i <= n; i++) m[i] = Math.max(m[i - 1], curve(i, size, key) * i);
  const top = q <= 1000 ? m[q] : Math.max(curve(q, size, key) * q, m[1000]);
  return Math.ceil(Math.max(top / q, FOLD_LOW[key][LEAF_SIZES.indexOf(size)]) - 1e-6);
}

const down10 = (n: number) => Math.floor(Math.round(n) / 10) * 10;
/** 당일 인쇄 추가금: 금액의 20%, 최대 5만 원 (명함은 없음) */
export const RUSH = { rate: 0.2, max: 50000 };
export const rushFee = (pid: string, amount: number) => (pid === "card" ? 0 : Math.min(down10(amount * RUSH.rate), RUSH.max));

/** 정해진 크기의 총액 (당일이면 추가금까지, 끝자리는 마지막에 한 번만 내림) */
export function leafTotal(size: string, paper: string, side: string, qty: number, rush = false): number {
  const fold = FOLD.find(([n]) => qty <= n)?.[1] ?? 95000;
  const sum = printUnit(qty, size, `${paper} ${side}`) * qty + fold + (CUT[size] ?? 3000);
  return down10(sum + (rush ? rushFee("sheet", sum) : 0));
}

/** 별사이즈: 그 크기가 들어가는 가장 작은 규격 (없으면 null) */
export function leafBase(w: number, h: number): string | null {
  const s = Math.min(w, h), l = Math.max(w, h);
  return [...LEAF_SIZES].reverse().find((k) => s <= SIZE_MM[k][0] + 0.5 && l <= SIZE_MM[k][1] + 0.5) ?? null;
}

export type LeafIn = { size: string; w?: number; h?: number; paper: string; side: string; fold: string; qty: number };
export function leafPrice(v: LeafIn, rush = false): { amount: number | null; note: string } {
  const no = (note: string) => ({ amount: null, note });
  if (!LEAF_FOLDS.includes(v.fold)) return no("반접지 · 3단이 아닌 접지는 금액 상담이 필요해요");
  if (!LEAF_PAPERS.includes(v.paper)) return no("이 종이는 금액 상담이 필요해요");
  if (v.qty > LEAF_MAX) return no(`${LEAF_MAX.toLocaleString()}장 넘는 리플렛은 상담이 필요해요`);
  if (LEAF_SIZES.includes(v.size)) return { amount: leafTotal(v.size, v.paper, v.side, v.qty, rush), note: "" };
  if (!v.w || !v.h) return no("가로와 세로를 적으시면 금액이 나와요");
  const b = leafBase(v.w, v.h);
  if (!b) return no("A3(420×297mm)보다 큰 리플렛은 금액 상담이 필요해요");
  return { amount: leafTotal(b, v.paper, v.side, v.qty, rush), note: "" };
}

/** 펼친 크기 [가로, 세로]. 정해진 크기는 긴 쪽이 가로, 별사이즈는 적은 그대로 */
export const openSize = (v: Vals): [number, number] | null => {
  if (v.size === STAR) return Number(v.size_w) > 0 && Number(v.size_h) > 0 ? [Number(v.size_w), Number(v.size_h)] : null;
  const m = SIZE_MM[String(v.size)];
  return m ? [m[1], m[0]] : null;
};
const mm = (n: number) => String(Math.round(n * 10) / 10);
/** 접었을 때 크기 (3단은 안으로 접히는 칸이 3mm 좁음) */
export const foldedText = (open: [number, number] | null, fold: unknown): string => {
  if (!open || fold === FOLD_OTHER) return "";
  if (fold === "반접지") return `${mm(open[0] / 2)}×${mm(open[1])}`;
  if (fold === "3단 접지") return `${mm((open[0] + 3) / 3)}×${mm(open[1])}`;
  return "";
};
