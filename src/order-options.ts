// 주문서 도우미(/order/)에서 고르는 품목과 사양. 금액은 order-price.ts · leaflet-price.ts
// 사장님 단가 계산기(인쇄 단가 계산기 v4.94)의 선택지를 기준으로 맞췄습니다.

export type Vals = Record<string, string | number | boolean>;

export type Field =
  | {
      k: string;
      label: string;
      type: "pick";
      opts: string[];
      def: string;
      hint?: string;
      // 고르면 글을 직접 적을 수 있는 선택지 (값은 vals[k + "_txt"])
      custom?: string;
      // 다른 칸 값에 따라 선택지가 바뀜 (예: 포스터 종이 종류 · 크기 → 평량)
      optsOf?: (v: Vals) => string[];
      // 종이 종류별 느낌 설명 (품목별로 다르게 보여줄 때)
      feel?: Record<string, string>;
      // 조건에 따라 보이기 / 안내 문구 바꾸기
      showIf?: (v: Vals) => boolean;
      hintOf?: (v: Vals) => string | null;
      // 고를 수 없는 선택지 (X 표시)
      offOf?: (v: Vals) => string[];
      // 그림 카드로 보여주기 (OrderPage의 PICS 그림 사용)
      pic?: boolean;
      // "없음"이 아닌 선택지를 막는 조건. 막히면 이유를 돌려줌
      block?: (v: Vals) => string | null;
    }
  | { k: string; label: string; type: "num"; def: number; min: number; step: number; unit: string; hint?: string; mult4?: boolean; noSpine?: boolean; maxOf?: (v: Vals) => number; minOf?: (v: Vals) => number; minWhy?: string }
  | { k: string; label: string; type: "check"; text: string; def: boolean; hint?: string };

export type Product = { id: string; name: string; slug?: string; /** 안내 페이지가 slug와 다를 때 */ guide?: string; note?: string; fields: Field[] };

export const OTHER = "그 외";
export const FOLD_OTHER = "그 외 접지";
export const DIRECT = OTHER; // 종이 · 코팅의 "그 외"는 직접 적는 칸이 열림
export const SIZE_MM: Record<string, [number, number]> = {
  A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
  B2: [510, 740], B3: [360, 500], B4: [257, 364], B5: [182, 257], B6: [128, 182],
  "90×50 (기본)": [90, 50], "90×45": [90, 45], "90×54": [90, 54], "90×90 (정사각)": [90, 90], "90×127": [90, 127], "90×136": [90, 136],
};
// ── 별사이즈 (가로 × 세로 직접 입력) ──
export const STAR = "별사이즈";
const dims = (v: Vals): [number, number] | null => {
  const w = Number(v.size_w), h = Number(v.size_h);
  return w > 0 && h > 0 ? [Math.min(w, h), Math.max(w, h)] : null; // [짧은 변, 긴 변]
};
// 별사이즈 한도 (짧은 변 · 긴 변, mm). 가로·세로 어느 쪽에 적어도 같게 봄
const STAR_RULE: Record<string, { max: [number, number]; min?: [number, number]; text: string }> = {
  perfect: { max: [210, 297], text: "무선제본은 최대 210×297mm(A4)까지 가능해요." },
  spring: { max: [210, 297], text: "스프링제본은 최대 210×297mm(A4)까지 가능해요." },
  saddle: { max: [210, 297], text: "중철제본은 최대 210×297mm(A4)까지 가능해요." },
  flyer: { max: [220, 310], min: [105, 148], text: "전단지 별사이즈는 최소 105×148mm(A6), 최대 220×310mm까지 가능해요." },
  sheet: { max: [305, 455], text: "리플렛은 최대 305×455mm까지 가능해요." },
  postcard: { max: [305, 455], text: "엽서 · 카드는 최대 305×455mm까지 가능해요." },
  single: { max: [305, 455], text: "낱장 인쇄는 최대 305×455mm까지 가능해요." },
  poster: { max: [510, 740], min: [257, 364], text: "포스터는 최소 257×364mm(B4), 최대 510×740mm(B2)까지 가능해요. 파일은 사방 3mm 여백까지 516×746mm를 넘으면 안 돼요." },
};
export const starCheck = (pid: string, v: Vals): { ok: boolean; msg: string } => {
  if (v.size !== STAR) return { ok: true, msg: "" };
  const d = dims(v);
  const r = STAR_RULE[pid];
  if (!d) return { ok: false, msg: "가로와 세로를 mm로 적어 주세요." };
  if (!r) return { ok: true, msg: "" };
  if (d[0] > r.max[0] || d[1] > r.max[1]) return { ok: false, msg: `${r.text} 이 크기(${v.size_w}×${v.size_h}mm)는 제작이 어려워요.` };
  if ((pid === "sheet" || (pid === "postcard" && v.fold !== "없음")) && Number(v.size_w) > 450) return { ok: false, msg: "접는 쪽(가로)은 450mm까지 접을 수 있어요. 가로와 세로를 확인해 주세요." };
  if (r.min && (d[0] < r.min[0] || d[1] < r.min[1])) return { ok: false, msg: `${r.text} 이 크기(${v.size_w}×${v.size_h}mm)는 너무 작아요.` };
  return { ok: true, msg: "" };
};
// 전단지 별사이즈 금액 기준: A5(148×210) 이하는 A5 금액, 그 위는 A4 금액
export const flyerStarBase = (v: Vals): "A4" | "A5" | null => {
  const d = dims(v);
  return d ? (d[0] <= 148 && d[1] <= 210 ? "A5" : "A4") : null;
};
export const starLabel = (v: Vals) => `${v.size_w}×${v.size_h}mm`;
// 가로형 좌철: 무선 · 중철은 A5(148×210) 이하만
const fitsA5 = (v: Vals) => {
  const d = dims(v);
  return !!d && d[0] <= 148 && d[1] <= 210;
};
// 포스터에서 B3(360×500) 이상인지 (종이 · 코팅 제한 기준)
const bigPoster = (v: Vals) => {
  if (v.size === STAR) {
    const d = dims(v);
    return !!d && d[0] >= 360 && d[1] >= 500;
  }
  return ["B3", "A2", "B2"].includes(String(v.size));
};
export const sizeMM = (s: unknown) => {
  const m = SIZE_MM[String(s)];
  return m ? `${m[0]}×${m[1]}` : "";
};
export const SIDE_BIND = "좌철 (옆으로 넘김)";
export const TOP_BIND = "상철 (위로 넘김)";
// 책 방향 (그림 카드). 가로형은 모든 크기 가능 — 넘기는 방향은 bindField에서 제한
const orientField = (_unused?: boolean): Field => ({
  k: "orient",
  label: "제본 방향",
  type: "pick",
  opts: ["세로형", "가로형"],
  def: "세로형",
});
// 가로형일 때 넘기는 방향 (무선 · 중철: A5 · B6은 좌철·상철 모두, 그 밖의 크기는 상철만)
const bindField = (leftOk: boolean, all = false): Field => ({
  k: "bind",
  label: "넘기는 방향",
  type: "pick",
  opts: [SIDE_BIND, TOP_BIND],
  def: TOP_BIND,
  showIf: (v) => v.orient === "가로형",
  // 좌철이 안 되는 크기도 그림은 보여 주되 X 표시로 막아 둔다
  offOf: (v) => (all || (leftOk && (["A5", "B6"].includes(String(v.size)) || (v.size === STAR && fitsA5(v)))) ? [] : [SIDE_BIND]),
});
export const COATS = ["없음", "무광코팅", OTHER];
// 중철 용지: 24쪽까지만 종이를 바꿀 수 있고(랑데뷰 240g은 너무 두꺼워 뺌), 그 위는 모조·스노우(얇은 것)만
export const SADDLE_CHANGE_MAX = 24;
const SADDLE_PAPERS = ["모조 100g", "모조 150g", "스노우지 100g", "스노우지 120g", "스노우지 150g", "스노우지 200g", "스노우지 250g", "랑데뷰 130g", "랑데뷰 160g", "랑데뷰 190g"];
const SADDLE_THIN = ["모조 100g", "스노우지 100g", "스노우지 120g"];
const SHEET_PAPERS = ["스노우지 150g", "스노우지 200g", "스노우지 250g", "랑데뷰 160g", "랑데뷰 190g", "랑데뷰 240g"];

// 코팅 조건: 190g 이상만 / 랑데뷰 종이는 코팅 불가 (2026-12-17 사장님: 앞으로도 하지 않음)
const gsm = (p: unknown) => Number(String(p).match(/(\d+)\s*g/)?.[1] || 0);
// 종이 평량 — "그 외"(직접 적은 종이)는 적은 글에서 읽고, 못 읽으면 0(확인 불가)
const paperGsm = (v: Vals) => (v.paper === OTHER ? gsm(v.paper_txt) : gsm(v.paper));
const RV_NO = "랑데뷰 종이는 코팅을 하지 않아요. 코팅이 필요하시면 스노우지로 골라 주세요.";
const rvCoat = (paper: unknown, extra?: unknown) => (String(paper).startsWith("랑데뷰") || String(extra ?? "").includes("랑데뷰") ? RV_NO : null);
const coat190 = (v: Vals) => {
  const g = paperGsm(v);
  if (!g) return "직접 적은 종이는 190g 이상인지 확인이 필요해서 코팅을 고를 수 없어요. 요청사항에 적어 주세요.";
  if (g < 190) return "코팅은 190g 이상 종이만 가능해요.";
  return null;
};
const sheetCoat = (v: Vals) => rvCoat(v.paper, v.paper_txt) || coat190(v);
// 중철 표지는 펼친 크기로 인쇄 (A4 책 → A3, A5 책 → A4)
const saddleCoat = (v: Vals) => rvCoat(v.paper, v.paper_txt) || coat190(v);
// 포스터: 코팅은 190g 이상만, 랑데뷰는 코팅 불가
const BIG = ["B3", "A2", "B2"];
const posterCoat = (v: Vals) => {
  const rv = rvCoat(v.paper, v.paper_txt);
  if (rv) return rv;
  const g = gsm(v.weight);
  if (!g || g < 190) return "코팅은 190g 이상 종이만 가능해요.";
  return null;
};

// 포스터 종이 (종류 → 평량). 스노우 120g · 랑데뷰 105g · 130g은 B3 · A2 · B2만
const POSTER_PAPERS: Record<string, string[]> = {
  스노우: ["120g", "150g", "180g", "200g", "250g", "300g"],
  백색모조: ["100g", "120g", "150g", "180g", "220g", "260g"],
  "랑데뷰 울트라": ["105g", "130g", "160g", "190g", "210g", "240g"],
};
const BIG_ONLY: Record<string, string[]> = { 스노우: ["120g"], "랑데뷰 울트라": ["105g", "130g"] };
const posterWeights = (v: Vals) => {
  const all = POSTER_PAPERS[String(v.paper)] ?? POSTER_PAPERS["스노우"];
  if (bigPoster(v)) return all;
  const no = BIG_ONLY[String(v.paper)] ?? [];
  return all.filter((w) => !no.includes(w));
};

/** 양식 최소 부수 (2026-12-28 사장님) */
export const FORM_MIN = 50;
/** 숫자 칸의 최소값 */
export const minOf = (f: Extract<Field, { type: "num" }>, v: Vals) => f.minOf?.(v) ?? f.min;
/** 최소 수량이 안 되면 그 이유 */
export const tooFew = (p: Product, v: Vals) => p.fields.map((f) => (f.type === "num" && f.minWhy && (Number(v[f.k]) || 0) < minOf(f, v) ? f.minWhy : "")).find(Boolean) || "";

export const PRODUCTS: Product[] = [
  {
    id: "perfect",
    name: "무선제본 (책 · 교재 · 포트폴리오)",
    slug: "perfect-binding",
    note: "표지는 스노우지 250g 무광코팅으로 고정이고, 기본은 단면(양면도 선택 가능)이에요. 내지 1쪽은 항상 오른쪽부터 시작해요. 가로형은 위로 넘기는 상철이 가능하고, A5 · B6은 좌철도 가능해요.",
    fields: [
      { k: "size", label: "크기", type: "pick", opts: ["A4", "A5", "B5", "B6", STAR], def: "A4" },
      orientField(true),
      bindField(true),
      { k: "cover", label: "표지 면", type: "pick", opts: ["단면", "양면"], def: "단면", hint: "표지는 스노우지 250g 무광코팅이에요. 내지 1쪽은 표지 면과 상관없이 오른쪽부터 시작해요." },
      { k: "color", label: "내지 인쇄", type: "pick", opts: ["칼라", "흑백"], def: "칼라" },
      { k: "side", label: "내지 면", type: "pick", opts: ["양면", "단면"], def: "양면" },
      { k: "paper", label: "내지 용지", type: "pick", opts: ["모조 80g", "모조 100g", DIRECT], def: "모조 100g", custom: DIRECT },
      { k: "pages", label: "쪽수 (표지 제외)", type: "num", def: 100, min: 1, step: 1, unit: "쪽" },
      { k: "qty", label: "권수", type: "num", def: 10, min: 5, step: 1, unit: "권", hint: "4권 이하는 극소량 포폴에서 주문해 주세요", minWhy: "4권 이하는 극소량 포폴로 가야 해요." },
    ],
  },
  {
    id: "spring",
    name: "스프링제본 (보고서 · 문제집)",
    slug: "spring-binding",
    note: "검정 트윈링, 앞뒤 무광 반투명 PVC로 마감합니다. 표지도 양면으로 시작하고, 표지와 내지는 같은 용지예요. 한 권은 최대 50장(양면 100쪽)까지 가능해요.",
    fields: [
      { k: "size", label: "크기", type: "pick", opts: ["A4"], def: "A4", hint: "스프링은 A4만 가능해요." },
      orientField(false),
      bindField(true, true),
      { k: "color", label: "인쇄", type: "pick", opts: ["칼라", "흑백"], def: "칼라" },
      { k: "side", label: "면", type: "pick", opts: ["양면", "단면"], def: "양면" },
      { k: "paper", label: "용지", type: "pick", opts: ["복사용지 (무림 M COPY 80g)", "모조 100g"], def: "복사용지 (무림 M COPY 80g)", hint: "표지·내지 모두 같은 종이예요. 모조 100g(가장자리까지 꽉 찬 풀페이지)로 바꾸면 추가금이 있어요. 카톡으로 문의해 주세요." },
      { k: "pages", label: "쪽수 (표지 포함)", type: "num", def: 50, min: 1, step: 1, unit: "쪽", maxOf: (v) => (v.side === "단면" ? 50 : 100), hint: "최대 50장까지 (양면 100쪽 · 단면 50쪽)" },
      { k: "qty", label: "권수", type: "num", def: 10, min: 5, step: 1, unit: "권", hint: "4권 이하는 극소량 포폴에서 주문해 주세요", minWhy: "4권 이하는 극소량 포폴로 가야 해요." },
    ],
  },
  {
    id: "saddle",
    name: "중철제본 (소책자 · 카탈로그)",
    slug: "saddle-stitch",
    note: "쪽수는 표지 포함 8쪽부터 4의 배수예요. 표지도 양면으로 인쇄합니다.",
    fields: [
      { k: "size", label: "접었을 때 크기", type: "pick", opts: ["A4", "A5", "B5", "B6", STAR], def: "A4" },
      orientField(true),
      bindField(true),
      { k: "pages", label: "쪽수 (표지 포함)", type: "num", def: 8, min: 8, step: 4, unit: "쪽", mult4: true, noSpine: true },
      { k: "paper", label: "용지", type: "pick", opts: SADDLE_PAPERS, optsOf: (v) => (Number(v.pages) > SADDLE_CHANGE_MAX ? SADDLE_THIN : SADDLE_PAPERS), def: "모조 100g", hint: `표지·내지는 같은 종이예요. 종이는 ${SADDLE_CHANGE_MAX}쪽까지만 골라 바꿀 수 있고, ${SADDLE_CHANGE_MAX + 4}쪽부터는 모조지 · 스노우지(100~120g)만 가능해요.` },
      { k: "qty", label: "권수", type: "num", def: 10, min: 5, step: 1, unit: "권", hint: "4권 이하는 극소량 포폴에서 주문해 주세요", minWhy: "4권 이하는 극소량 포폴로 가야 해요." },
      { k: "coat", label: "표지 코팅", type: "pick", opts: COATS, def: COATS[1], block: saddleCoat, custom: OTHER, hint: "코팅은 190g 이상 스노우지만 가능해요. 랑데뷰 종이는 코팅을 하지 않아요." },
    ],
  },
  {
    id: "flyer",
    name: "전단지",
    slug: "flyer-leaflet",
    fields: [
      { k: "size", label: "크기", type: "pick", opts: ["A4", "A5", "B5", STAR], def: "A4" },
      { k: "side", label: "면", type: "pick", opts: ["단면", "양면"], def: "단면" },
      { k: "paper", label: "용지", type: "pick", opts: ["스노우지 100g"], def: "스노우지 100g" },
      { k: "qty", label: "수량", type: "num", def: 100, min: 100, step: 100, unit: "장", hint: "100장 단위" },
    ],
  },
  {
    id: "sheet",
    name: "리플렛 (접지)",
    guide: "/flyer-leaflet/#leaflet-price",
    note: "크기는 펼쳤을 때 기준이에요. 접었을 때 A4면 A3, A5면 A4를 골라 주세요. 금액에는 인쇄 · 접지 · 재단이 모두 들어 있어요. 코팅 · 박(금박 등) · 미싱 · 귀도리는 하지 않아요.",
    fields: [
      { k: "size", label: "펼쳤을 때 크기", type: "pick", opts: ["A3", "A4", "A5", "A6", "B4", "B5", "B6", STAR], def: "A4" },
      { k: "side", label: "면", type: "pick", opts: ["단면", "양면"], def: "양면" },
      { k: "paper", label: "용지", type: "pick", opts: SHEET_PAPERS, def: "스노우지 200g" },
      { k: "fold", label: "접지", type: "pick", opts: ["반접지", "3단 접지", FOLD_OTHER], def: "3단 접지", pic: true, custom: FOLD_OTHER, hint: "펼쳤을 때 가로 450mm 이하만 접지해요. 오시를 넣고 접어 드리고, A4 3단은 97 · 100 · 100mm예요." },
      { k: "qty", label: "수량", type: "num", def: 50, min: 1, step: 1, unit: "장" },
    ],
  },
  {
    id: "postcard",
    name: "엽서 · 청첩장",
    slug: "postcard-invitation",
    note: "두껍고 결이 고운 랑데뷰로 만들어요. 한 장짜리 엽서는 접지 안 함, 반으로 접는 청첩장 · 카드는 반접지를 골라 주세요. 봉투 제작과 코팅 · 박(금박 등)은 하지 않아요.",
    fields: [
      { k: "fold", label: "모양", type: "pick", opts: ["없음", "반접지"], def: "없음", pic: true, hint: "반접지는 오시를 넣고 접어 드려요." },
      { k: "size", label: "크기", type: "pick", opts: ["A6", "A5", "A4", "B6", "B5", STAR], def: "A6", hintOf: (v) => (v.fold === "없음" ? "A6(105×148mm)가 보통 엽서 크기예요." : "펼쳤을 때 크기로 골라 주세요. 접으면 반이 돼요.") },
      { k: "side", label: "면", type: "pick", opts: ["단면", "양면"], def: "양면" },
      { k: "paper", label: "용지", type: "pick", opts: ["랑데뷰 160g", "랑데뷰 190g", "랑데뷰 240g"], def: "랑데뷰 240g" },
      { k: "qty", label: "수량", type: "num", def: 50, min: 1, minOf: (v) => (v.fold === "없음" ? 50 : 1), step: 1, unit: "장", minWhy: "접지 없는 엽서는 50장부터 주문하실 수 있어요." },
    ],
  },
  {
    id: "single",
    name: "낱장 인쇄 (재단)",
    note: "접지 없이 한 장씩 인쇄해 원하시는 크기로 재단해 드려요. 박(금박 등)은 하지 않고, 랑데뷰 종이는 코팅을 하지 않아요.",
    fields: [
      { k: "size", label: "크기", type: "pick", opts: ["A3", "A4", "A5", "A6", "B4", "B5", "B6", STAR], def: "A4" },
      { k: "side", label: "면", type: "pick", opts: ["단면", "양면"], def: "양면" },
      { k: "paper", label: "용지", type: "pick", opts: SHEET_PAPERS, def: "스노우지 200g" },
      { k: "coat", label: "코팅", type: "pick", opts: COATS, def: COATS[1], block: sheetCoat, custom: OTHER, hint: "코팅은 190g 이상 스노우지만 가능해요. 랑데뷰 종이는 코팅을 하지 않아요." },
      { k: "cut", label: "재단", type: "pick", opts: ["재단 함"], def: "재단 함", pic: true, hint: "고르신 크기대로 재단해 드려요. 재단은 항상 들어가요." },
      { k: "qty", label: "수량", type: "num", def: 50, min: 50, step: 1, unit: "장", hint: "50장부터 받아요", minWhy: "낱장 인쇄는 50장부터 주문하실 수 있어요." },
    ],
  },
  {
    id: "card",
    name: "명함",
    slug: "business-card",
    note: "완성 90 × 50mm가 기본이에요. 작업 파일은 사방 2mm 여백을 더한 94 × 54mm로 만들어 주시고, 글자 · 로고는 안쪽에 두세요. PDF로 보내 주세요. 접수 후 이상 없으면 2~3시간 안에 나옵니다.",
    fields: [
      { k: "csize", label: "크기", type: "pick", opts: ["90×50 (기본)", OTHER], def: "90×50 (기본)", pic: true },
      { k: "csize2", label: "그 외 크기", type: "pick", opts: ["90×45", "90×54", "90×90 (정사각)", "90×127", "90×136"], def: "90×45", pic: true, showIf: (v) => v.csize === OTHER, hint: "가로 90mm 기준의 다른 크기예요. 이 크기도 사방 2mm 여백을 더해 작업해 주세요." },
      { k: "paper", label: "용지", type: "pick", opts: ["스노우지 250g", "랑데뷰지 240g"], def: "랑데뷰지 240g", feel: { 스노우지: "표면이 매끈하고 하얀 종이라 색이 또렷하고 선명하게 나옵니다. 로고와 사진이 깔끔하게 보이는 단정한 명함이 됩니다.", 랑데뷰: "은은하고 고운 결이 있는 무광 종이입니다. 손에 쥐었을 때 도톰하고 차분해서 고급스러운 인상의 명함이 됩니다." } },
      { k: "side", label: "인쇄 면", type: "pick", opts: ["양면", "단면"], def: "양면", hint: "뒷면을 비워 두실 거면 단면을 골라 주세요." },
      { k: "kinds", label: "종류 (이름 수)", type: "num", def: 1, min: 1, step: 1, unit: "종" },
      { k: "qty", label: "종류당 수량", type: "num", def: 100, min: 100, step: 100, unit: "장", hint: "100장 단위" },
    ],
  },
  {
    id: "poster",
    name: "포스터",
    slug: "poster",
    note: "포스터는 B2 · A2 · B3 크기로 제작해요. 파일은 완성 크기에 사방 3mm를 더해 주세요 (B2 516×746 · A2 426×600 · B3 366×506mm). B2보다 큰 크기(A1 · A0 · B1 · B0)는 제작하지 않아요.",
    fields: [
      { k: "size", label: "크기", type: "pick", opts: ["B2", "A2", "B3", STAR], def: "A2" },
      { k: "side", label: "면", type: "pick", opts: ["단면", "양면"], def: "단면", hint: "기본은 단면이에요. 양면은 주문 글에 표시돼요." },
      { k: "paper", label: "종이", type: "pick", opts: Object.keys(POSTER_PAPERS), def: "스노우" },
      { k: "weight", label: "두께 (평량)", type: "pick", opts: POSTER_PAPERS["스노우"], def: "150g", optsOf: posterWeights },
      { k: "coat", label: "코팅", type: "pick", opts: COATS, def: COATS[1], block: posterCoat, custom: OTHER, hint: "포스터는 단면 무광코팅 금액이 바로 나와요(유광·양면 코팅은 상담). 코팅은 190g 이상 스노우지만 가능하고, 랑데뷰 종이는 코팅을 하지 않아요." },
      { k: "kinds", label: "종류 (디자인 가짓수)", type: "num", def: 1, min: 1, step: 1, unit: "종" },
      { k: "qty", label: "종류당 수량", type: "num", def: 1, min: 1, step: 1, unit: "장" },
    ],
  },
  {
    id: "form",
    name: "양식 · 스테이플 (왼쪽 위 1곳)",
    slug: "form-stapling",
    note: "50부부터 받아요. 자동 스테이플이라 뒷면 심이 납작하게 눌려 마감됩니다.",
    fields: [
      { k: "size", label: "크기", type: "pick", opts: ["A4"], def: "A4" },
      { k: "color", label: "인쇄", type: "pick", opts: ["칼라", "흑백"], def: "칼라" },
      { k: "side", label: "면", type: "pick", opts: ["단면", "양면"], def: "단면" },
      { k: "paper", label: "용지", type: "pick", opts: ["복사용지 (무림 M COPY 80g)", "모조 100g"], def: "복사용지 (무림 M COPY 80g)" },
      { k: "pages", label: "페이지 수 (한 부당)", type: "num", def: 2, min: 1, step: 1, unit: "쪽" },
      { k: "qty", label: "부수", type: "num", def: 50, min: FORM_MIN, step: 1, unit: "부", hint: `${FORM_MIN}부부터 받아요`, minWhy: `양식은 ${FORM_MIN}부부터 주문하실 수 있어요.` },
      { k: "staple", label: "스테이플", type: "check", text: "왼쪽 위 스테이플", def: true },
    ],
  },
];

// 당일 출고가 어려운 품목 (오전 주문 → 오후 5시쯤 출고 규칙에서 제외)
export const SLOW_IDS = ["saddle"];
