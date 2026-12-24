// 극소량 포폴(1~4권) 금액과 규칙 — 극소량 포폴 페이지와 파일 검사가 같이 씀. 사장님이 정한 가격이라 여기 한 곳만 고치면 됨
export type Kind = "perfect" | "saddle" | "spring";
export const KINDS: { id: Kind; name: string; sub: string }[] = [
  { id: "perfect", name: "무선제본", sub: "(떡제본) 350쪽 이하" },
  { id: "saddle", name: "중철", sub: "48쪽 이하" },
  { id: "spring", name: "스프링", sub: "200쪽 이하" },
];
export const SIZES = ["A4", "A5", "B5", "B6"];
export const SIZE_MM: Record<string, string> = { A4: "210×297", A5: "148×210", B5: "182×257", B6: "128×182" };

// 합계 가격 (1권 · 2권 · 3권 · 4권 모두 합친 금액). 4권은 기존 방식(무선·풀페이지 +10,000 / 중철·스프링 +5,000)을 그대로 이어 정함
export const TOTAL: Record<string, [number, number, number, number]> = {
  perfect: [30000, 40000, 50000, 60000],
  saddle: [25000, 30000, 35000, 40000],
  spring: [25000, 30000, 35000, 40000],
};
export const EXTRA_SPRING_FULL = 3000; // 스프링 모조 100g(풀페이지)로 바꿀 때 권당
export const EXTRA_STAR = 3000; // 무선 · 중철 별사이즈 (한 번만)
export const EXTRA_PAPER_MID = 3000; // 무선 내지: 스노우 100g · 120g (한 번만)
export const EXTRA_PAPER = 5000; // 무선 내지: 그 밖의 종이 (한 번만)
export const EXTRA_RDV160 = 8000; // 무선 내지: 랑데뷰 160g (한 번만)
export const EXTRA_COVER2 = 2000; // 무선 표지 양면 (한 번만)
export const EXTRA_SADDLE_LONG = 3000; // 중철 32쪽 초과 (한 번만)
export const OVER100: [number, number, number, number] = [5000, 3000, 2500, 2000]; // 추가 구간(권당): 1권 5천 / 2권 3천 / 3권 2,500 / 4권 2천 (무선·스프링, 2026-12-21 3권 2천→2,500)
// 무선 201~350쪽: 101쪽 추가금의 2배 (합계 1권 1만 / 2권 1.2만 / 3권 1.5만 / 4권 1.6만, 2026-12-21 사장님) — 101쪽 추가금 대신 붙음
export const OVER200: [number, number, number, number] = [10000, 6000, 5000, 4000];
export const over2From = (side: string) => (side === "단면" ? 101 : 201);
// 추가 구간 시작: 양면은 101쪽부터, 단면은 51쪽부터
export const overFrom = (side: string) => (side === "단면" ? 51 : 101);
export const SADDLE_SPLIT = 32; // 금액 구간
export const SADDLE_PAPER_LIMIT = 24; // 종이를 바꿀 수 있는 건 24쪽까지 (2026-12-17)
export const SADDLE_MAX = 48;
export const PAGE_MAX = 200; // 스프링
export const PERFECT_MAX = 350; // 무선 (2026-12-21)
export const maxOf = (k: string, side = "양면") => (k === "perfect" ? (side === "단면" ? PERFECT_MAX / 2 : PERFECT_MAX) : PAGE_MAX); // 무선 단면은 같은 두께인 175쪽까지

export const BASE_PAPER = "모조 100g";
export const PERFECT_MID = ["스노우 100g", "스노우 120g"];
export const PERFECT_OTHER = ["모조 150g", "스노우 150g", "랑데뷰 130g"];
export const PERFECT_RDV160 = "랑데뷰 160g";
export const PERFECT_CHANGE = [...PERFECT_MID, ...PERFECT_OTHER, PERFECT_RDV160];
export const SADDLE_ALL = ["스노우 100g", "스노우 120g", "모조 150g", "스노우 150g", "스노우 200g", "스노우 250g", "랑데뷰 130g", "랑데뷰 160g", "랑데뷰 190g"];
export const SADDLE_LONG = ["스노우 100g", "스노우 120g"];
export const PARCEL_FEE = 3500;

export const won = (n: number) => n.toLocaleString("ko-KR") + "원";

export type MiniIn = { cover: string; kind: Kind; size: string; starW: number; starH: number; pages: number; qty: number; paper: string; full: boolean; side?: string; parcel?: boolean };

export function miniCheck(v: MiniIn): { errs: string[]; star: boolean } {
  const errs: string[] = [];
  const star = v.size === "별사이즈";
  if (v.kind === "saddle") {
    if (v.pages < 8) errs.push("중철은 8쪽부터 가능해요.");
    else if (v.pages % 4 !== 0) errs.push("중철은 4의 배수 쪽수만 가능해요 (8 · 12 · 16 …).");
    if (v.pages > SADDLE_MAX) errs.push(`중철은 최대 ${SADDLE_MAX}쪽까지 가능해요.`);
    if (v.pages > SADDLE_PAPER_LIMIT && v.paper !== BASE_PAPER && !SADDLE_LONG.includes(v.paper)) errs.push(`${SADDLE_PAPER_LIMIT}쪽을 넘으면 모조 100g · 스노우 100g · 120g만 가능해요.`);
  } else {
    if (v.kind === "spring" && v.size !== "A4") errs.push("스프링은 A4만 가능해요.");
    if (v.pages < 1) errs.push("쪽수를 적어 주세요.");
    if (v.pages > maxOf(v.kind, v.side)) errs.push(`${v.kind === "perfect" ? "무선제본" : "스프링"}은 ${v.kind === "perfect" && v.side === "단면" ? "내지 단면일 때 " : ""}${maxOf(v.kind, v.side)}쪽 이하만 이 코너에서 가능해요.`);
  }
  if (star) {
    const w = v.starW,
      h = v.starH;
    if (!w || !h) errs.push("별사이즈는 가로와 세로를 mm로 적어 주세요.");
    else {
      const s = Math.min(w, h),
        l = Math.max(w, h);
      if (s > 210 || l > 297) errs.push(v.kind === "saddle" ? "별사이즈 중철은 펼쳤을 때 A3(420×297mm) 이하만 가능해요. 한 쪽은 210×297mm까지예요." : "별사이즈는 A4(210×297mm) 이하만 가능해요.");
      if (s < 50) errs.push("너무 작은 크기는 어려워요. 카톡으로 문의해 주세요.");
    }
  }
  return { errs, star };
}

export function miniPrice(v: MiniIn): { rows: [string, number][]; total: number; unit: number } {
  const i = Math.min(4, Math.max(1, v.qty)) - 1;
  const rows: [string, number][] = [];
  const sum = TOTAL[v.kind][i];
  const unit = Math.round(sum / v.qty);
  rows.push([`${KINDS.find((k) => k.id === v.kind)!.name}${v.qty}권`, sum]);
  if (v.kind === "spring" && v.full) rows.push([`모조 100g로 변경 ${won(EXTRA_SPRING_FULL)} × ${v.qty}권`, EXTRA_SPRING_FULL * v.qty]);
  const sd = v.side || "양면";
  if (v.kind === "perfect" && v.pages >= over2From(sd)) rows.push([`${over2From(sd)}쪽 이상 ${won(OVER200[i])} × ${v.qty}권`, OVER200[i] * v.qty]);
  else if (v.kind !== "saddle" && v.pages >= overFrom(sd)) rows.push([`${overFrom(sd)}쪽 이상 ${won(OVER100[i])} × ${v.qty}권`, OVER100[i] * v.qty]);
  if (v.kind === "perfect") {
    if (v.cover === "양면") rows.push(["표지 양면 (권수 상관없이 한 번)", EXTRA_COVER2]);
    if (PERFECT_MID.includes(v.paper)) rows.push(["내지 종이 (권수 상관없이 한 번)", EXTRA_PAPER_MID]);
    else if (v.paper === PERFECT_RDV160) rows.push(["내지 종이 랑데뷰 160g (권수 상관없이 한 번)", EXTRA_RDV160]);
    else if (PERFECT_OTHER.includes(v.paper)) rows.push(["내지 종이 (권수 상관없이 한 번)", EXTRA_PAPER]);
  }
  if (v.kind !== "spring" && v.size === "별사이즈") rows.push(["별사이즈 (권수 상관없이 한 번)", EXTRA_STAR]);
  if (v.kind === "saddle" && v.pages > SADDLE_SPLIT) rows.push([`${SADDLE_SPLIT}쪽 초과 (한 번만)`, EXTRA_SADDLE_LONG]);
  if (v.parcel) rows.push(["택배비", PARCEL_FEE]);
  return { rows, total: rows.reduce((a, r) => a + r[1], 0), unit };
}

// 기본 종이 하나 + "다른 종이"에서 고르는 목록
export const otherPapers = (v: { kind: Kind; pages: number }) => (v.kind === "perfect" ? PERFECT_CHANGE : v.kind === "saddle" ? (v.pages > SADDLE_PAPER_LIMIT ? SADDLE_LONG : SADDLE_ALL) : []);
export const defPaper = (k: Kind, full = false) => (k === "spring" && !full ? "복사용지 80g" : BASE_PAPER);
