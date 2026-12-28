// 주문서 도우미 (/order/) — 손님이 사양을 고르면 주문 글이 자동으로 완성됩니다. 가격은 보여주지 않습니다.
import Intake from "./Intake";
import { handOver, sheetKind, toMini } from "./quote";
import PvModal, { PvCard, showPvc } from "./PvModal";
import type { CheckResult } from "./PreviewPage";
import { HOLIDAYS, isOffDay } from "./holidays";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { sendOrder } from "./order-hook";
import { AddrInput, fmtPhone, phoneOk } from "./AddrInput";
import { createPortal } from "react-dom";
import { Arrow, Ico } from "./App";
import { Shell } from "./ServicePage";
import { FileGuide, CommonGuide, type GuideKind } from "./FileGuide";
import { perfectPaused, PF_NOTE } from "./pause";
import { formSheets, priceOf, won } from "./order-price";
import { dropDraft, loadDraft, saveDraft } from "./draft";
import { foldedText, openSize } from "./leaflet-price";
import QuoteBox from "./QuoteBox";
import { PARCEL_FEE } from "./mini-price";
import { CONTACT, PAPER_GUIDE, FOLD_NOTE, ORDER_INFO, PRINT_NOTES, PRINT_NO_REPRINT, PRODUCT_NOTES } from "./site-data";
import { DIRECT, SIDE_BIND, TOP_BIND, PRODUCTS, SLOW_IDS, SIZE_MM, OTHER, FOLD_OTHER, STAR, starCheck, starLabel, sizeMM, minOf, tooFew, type Field, type Product, type Vals } from "./order-options";

type Item = { check?: string[]; inCover?: number; file?: string; pic?: string;  key: number; pid: string; vals: Vals };

const prod = (id: string) => PRODUCTS.find((p) => p.id === id) ?? PRODUCTS[0];
const defaults = (p: Product): Vals => settle(p, Object.fromEntries(p.fields.map((f) => [f.k, f.def])));
let seq = 1;
const newItem = (pid = PRODUCTS[0].id): Item => ({ key: seq++, pid, vals: defaults(prod(pid)) });

// 한국 시간 기준 오늘 (YYYY-MM-DD)
const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// '당일'로 칠 날: 평일 19시 이후나 주말이면 다음 영업일 (공휴일은 구분 못 함)
export const SAME_AT = "오후 5~6시쯤"; // 당일 인쇄를 보통 받는 시간 (2026-12-28 사장님)
export function workDayKST(): { day: string; shifted: boolean; late: boolean } {
  const k = new Date(Date.now() + 9 * 3600e3);
  let shifted = false;
  if (k.getUTCHours() >= 19) { k.setUTCDate(k.getUTCDate() + 1); shifted = true; }
  while (isOffDay(k.toISOString().slice(0, 10))) { k.setUTCDate(k.getUTCDate() + 1); shifted = true; }
  const h = new Date(Date.now() + 9 * 3600e3).getUTCHours();
  return { day: k.toISOString().slice(0, 10), shifted, late: !shifted && h >= 11 };
}
const dayName = (d: string) => "일월화수목금토"[new Date(d + "T12:00:00+09:00").getUTCDay()];

// 사장님이 한눈에 보기 쉽게: 품목마다 "항목 : 값" 줄로 정리
const NUM = "①②③④⑤⑥⑦⑧⑨⑩";
const paperOf = (v: Vals) => {
  const p = String(v.paper ?? "");
  if (p === OTHER) return String(v.paper_txt || "").trim() || "그 외 (요청사항 참고)";
  return p.replace(/^복사용지 \(무림 M COPY 80g\)$/, "복사용지 80g");
};
const coatOf = (v: Vals) => (v.coat === OTHER ? String(v.coat_txt || "").trim() || "그 외 (요청사항 참고)" : String(v.coat));
const sizeOf = (v: Vals, k = "size") => {
  if (k === "size" && v.size === STAR) return `★별사이즈 ${starLabel(v)} (가로×세로)`;
  const mm = sizeMM(v[k]);
  return mm ? `${v[k]} (${mm})` : String(v[k] ?? "");
};
const join = (...xs: unknown[]) => xs.filter((x) => x && x !== "없음").map((x) => (x === "단면" ? "★단면" : x)).join(" · ");
// 세네카(책등 두께): 모조 100g만, 100쪽(양면 50장) ≈ 5.9mm 기준
export const spineMM = (v: Vals) => {
  if (v.paper !== "모조 100g") return null;
  const pages = Number(v.pages) || 0;
  const sheets = v.side === "단면" ? pages : Math.ceil(pages / 2);
  return sheets ? Number((sheets * 2 * 0.059).toFixed(1)) : null;
};

function describe(it: Item) {
  const p = prod(it.pid);
  const v = it.vals;
  const r: [string, string][] = [];
  const size = sizeOf(v);
  switch (p.id) {
    case "perfect":
      r.push(["크기", size]);
      if (v.orient === "가로형") r.push(["방향", `가로형 · ${String(v.bind).replace(/ \(.*\)$/, "")}`]);
      r.push(["내지", join(paperOf(v), v.side, v.color)], ["표지", `스노우지 250g · ${v.cover === "양면" ? "양면" : "단면"} · 무광코팅`], ["페이지", `${v.pages}p`]);
      if (spineMM(v)) r.push(["세네카", `약 ${spineMM(v)}mm`]);
      r.push(["권수", `${v.qty}권`]);
      break;
    case "spring":
      r.push(["크기", size]);
      if (v.orient === "가로형") r.push(["방향", "가로형"]);
      r.push(["내지", join(paperOf(v), v.side, v.color)], ["페이지", `${v.pages}p (표지 포함)`], ["권수", `${v.qty}권`]);
      break;
    case "saddle":
      r.push(["크기", size]);
      if (v.orient === "가로형") r.push(["방향", `가로형 · ${String(v.bind).replace(/ \(.*\)$/, "")}`]);
      r.push(["용지", paperOf(v)], ["표지", v.coat === "없음" ? "코팅 없음" : coatOf(v)], ["페이지", `${v.pages}p (표지 포함)`], ["권수", `${v.qty}권`]);
      break;
    case "flyer":
      r.push(["크기", size], ["용지", join(paperOf(v), v.side)], ["수량", `${v.qty}장`]);
      break;
    case "sheet":
      r.push(["크기", v.size === STAR ? `★별사이즈 ${starLabel(v)} (펼친 가로×세로)` : `${v.size} (펼쳤을 때 ${(openSize(v) ?? []).join("×")})`]);
      if (foldedText(openSize(v), v.fold)) r.push(["접으면", `${foldedText(openSize(v), v.fold)}mm`]);
      r.push(["용지", join(paperOf(v), v.side)]);
      if (v.fold !== "없음") r.push(["접지", v.fold === FOLD_OTHER ? String(v.fold_txt || "").trim() || "그 외 (요청사항 참고)" : String(v.fold)]);
      r.push(["수량", `${v.qty}장`]);
      break;
    case "postcard": {
      const open = openSize(v), f = foldedText(open, v.fold);
      r.push(["크기", f && v.size !== STAR ? `${v.size} (펼쳤을 때 ${(open ?? []).join("×")})` : size]);
      if (f) r.push(["접으면", `${f}mm`]);
      r.push(["용지", join(paperOf(v), v.side)], ["접지", f || v.fold !== "없음" ? String(v.fold) : "접지 안 함"], ["수량", `${v.qty}장`]);
      break;
    }
    case "single":
      r.push(["크기", size], ["용지", join(paperOf(v), v.side)]);
      if (v.coat !== "없음") r.push(["코팅", coatOf(v)]);
      r.push(["재단", "재단 함"]);
      r.push(["수량", `${v.qty}장`]);
      break;
    case "card":
      r.push(["크기", `${String(v.csize === OTHER ? v.csize2 : v.csize).replace(/ \(.*\)$/, "")}mm`], ["용지", join(paperOf(v), v.side)], ["수량", `${v.kinds}종 × ${v.qty}장`]);
      break;
    case "poster":
      r.push(["크기", size], ["용지", join(`${v.paper} ${v.weight}`, v.side)]);
      if (v.coat !== "없음") r.push(["코팅", coatOf(v)]);
      r.push(["수량", `${v.kinds}종 × ${v.qty}장`]);
      break;
    case "form":
      r.push(["크기", size], ["용지", join(paperOf(v), v.side, v.color)], ["페이지", `${v.pages}p (한 부당 종이 ${formSheets(v)}장)`], ["부수", `${v.qty}부`]);
      if (v.staple) r.push(["스테이플", "왼쪽 위"]);
      break;
    default:
      r.push(["수량", `${v.qty}개`]);
  }
  return { name: p.name.replace(/ \(.*\)$/, ""), rows: r };
}

// 따로 봐야 할 것 (특이사항으로 맨 위에 강조)
function flags(it: Item): string[] {
  const v = it.vals;
  const f: string[] = [];
  if (v.size === STAR) f.push(`★별사이즈 ${starLabel(v)} (가로×세로)`);
  if (v.paper === OTHER) f.push(`종이 직접 지정: ${paperOf(v)}`);
  if (v.fold === FOLD_OTHER) f.push(`접지 직접 지정: ${String(v.fold_txt || "").trim() || "요청사항 확인"}`);
  if (v.coat === OTHER) f.push(`코팅 직접 지정: ${coatOf(v)}`);
  if (it.pid === "saddle" && Number(v.pages) % 4 !== 0) f.push(`중철 쪽수 ${v.pages}p — 4의 배수 아님`);
  if (it.pid === "perfect" && v.cover === "양면") f.push("무선 표지 양면");
  if (it.pid === "poster" && v.side === "양면") f.push("★포스터 양면");
  if (it.pid === "poster" && v.coat && v.coat !== "없음" && v.coat !== "무광코팅") f.push("포스터 코팅 — 상담 필요");
  if (v.orient === "가로형") f.push(v.bind ? `가로형 ${String(v.bind).replace(/ \(.*\)$/, "")}` : "가로형");
  return f;
}

// 고른 값에 따라 선택지 · 막힘 상태 정리 (포스터 평량, 코팅 조건)
export function settle(p: Product, v: Vals): Vals {
  const o = { ...v };
  for (const f of p.fields) {
    if (f.type !== "pick") continue;
    if (f.optsOf) {
      const opts = f.optsOf(o);
      if (!opts.includes(String(o[f.k]))) o[f.k] = opts[0];
    }
    if (f.offOf && f.offOf(o).includes(String(o[f.k]))) o[f.k] = f.def;
  }
  // 쪽수 최대 (스프링: 단면이면 50쪽)
  for (const f of p.fields) {
    if (f.type === "num" && f.maxOf && Number(o[f.k]) > f.maxOf(o)) o[f.k] = f.maxOf(o);
  }
  for (const f of p.fields) {
    if (f.type === "pick" && f.block && f.block(o) && o[f.k] !== "없음") o[f.k] = "없음";
  }
  return o;
}

// 그림 카드 (모든 선택 항목). 파란 면 = 앞면, 회색 = 안쪽 / 책등
const W = { className: "w" }; // 흰 면
const Bl = { className: "b" }; // 파란 면
const G = { className: "g" }; // 안쪽(회색) 면
const Ln = (y: number, x1 = 0, x2 = 0) => <path key={y + "-" + x1} className="ln" d={`M${x1} ${y}h${x2 - x1}`} />;
const lines = (x1: number, x2: number, ys: number[]) => ys.map((y) => Ln(y, x1, x2));

export const PICS: Record<string, ReactNode> = {
  // ── 방향 · 넘기는 방향
  가로형: (<><path {...W} d="M6 14h46l6 6v24H6z" /><path {...Bl} d="M10 18h22v22H10z" />{lines(36, 52, [24, 30, 36])}</>),
  세로형: (<><path {...W} d="M16 5h26l6 6v40H16z" /><path {...Bl} d="M20 10h22v16H20z" />{lines(21, 43, [33, 39, 45])}</>),
  "좌철 (옆으로 넘김)": (<><path {...W} d="M8 12h46v32H8z" /><path {...G} d="M8 12h8v32H8z" />{[17, 24, 31, 38].map((y) => <circle key={y} cx="12" cy={y} r="1.6" fill="#6B7280" />)}{lines(22, 48, [22, 28, 34])}<path className="ar" d="M44 48h10m-4-3l4 3-4 3" /></>),
  "상철 (위로 넘김)": (<><path {...W} d="M8 14h46v36H8z" /><path {...G} d="M8 14h46v8H8z" />{[14, 22, 30, 38, 46].map((x) => <circle key={x} cx={x + 2} cy="18" r="1.6" fill="#6B7280" />)}{lines(14, 48, [30, 36, 42])}<path className="ar" d="M58 38v-10m-3 4l3-4 3 4" /></>),
  // ── 접지
  없음: (<path {...W} d="M18 6h28v44H18z" />),
  반접지: (<><path {...Bl} d="M8 12h24v32H8z" /><path {...W} d="M32 12h24v32H32z" /><path className="ar" d="M14 50h16m-4-3l4 3-4 3" /></>),
  "3단 접지": (<><path {...Bl} d="M8 12h16v32H8z" /><path {...W} d="M24 12h16v32H24z" /><path {...G} d="M40 12h16v32H40z" /><path className="ar" d="M12 50h10m-3-3l3 3-3 3M52 50H42m3-3l-3 3 3 3" /></>),
  // ── 재단
  "재단 함": (<><path {...W} d="M16 10h32v36H16z" /><path className="ln" d="M9 10h5M16 3v5M55 10h-5M48 3v5M9 46h5M16 53v-5M55 46h-5M48 53v-5" /><path {...Bl} d="M21 15h22v14H21z" />{lines(21, 43, [35, 40])}</>),
  // ── 인쇄 · 면
  흑백: (<circle cx="32" cy="28" r="12" fill="#222" />),
  칼라: (<><path d="M32 28L32 16A12 12 0 0 1 42.4 34Z" style={{ fill: "#E8635A" }} /><path d="M32 28L42.4 34A12 12 0 0 1 21.6 34Z" style={{ fill: "#4C8DF0" }} /><path d="M32 28L21.6 34A12 12 0 0 1 32 16Z" style={{ fill: "#F2C94C" }} /></>),
  단면: (<><path {...W} d="M16 5h26l6 6v40H16z" /><text x="32" y="34" textAnchor="middle">1면</text></>),
  양면: (<><path {...W} d="M10 8h24l5 5v36H10z" /><path {...W} d="M24 5h24l5 5v36H24z" /><text x="38" y="30" textAnchor="middle">앞·뒤</text></>),
  // ── 코팅
  없음_코팅: (<path {...W} d="M18 6h28v44H18z" />),
  무광코팅: (<><path {...W} d="M16 5h32v46H16z" /><path className="sh" d="M16 30L38 5h10L16 40z" /><path className="sh" d="M26 51l22-26v14L36 51z" /></>),
  그외: (<><path {...W} d="M16 5h32v46H16z" /><text x="32" y="34" textAnchor="middle">···</text></>),
  // ── 용지 (결 · 질감은 색으로 구분)
  종이: (<><path {...W} d="M12 22l20-8 22 8-22 9z" /><path {...W} d="M12 28l20 9 22-9v6l-22 9-20-9z" /></>),
  // ── 품목
  "p:perfect": (<><path {...W} d="M14 5h34v46H14z" /><path {...W} d="M14 5h6v46h-6z" /><path {...W} d="M26 13h16v14H26z" />{lines(29, 39, [17, 20.5, 24])}{lines(26, 42, [36, 41])}</>),
  "p:spring": (<><path {...W} d="M16 6h36v44H16z" />{[11, 18, 25, 32, 39, 46].map((y) => <path key={y} className="ln" d={`M11 ${y}h10`} />)}{[11, 18, 25, 32, 39, 46].map((y) => <circle key={y} cx="16" cy={y} r="1.8" fill="#6B7280" />)}<path {...Bl} d="M24 11h22v14H24z" />{lines(24, 46, [32, 38, 44])}</>),
  "p:saddle": (<><path {...W} d="M6 14l26 5v31l-26-5z" /><path {...Bl} d="M32 19l26-5v31l-26 5z" /><path className="ln" d="M32 19v31" /><circle cx="32" cy="26" r="1.6" fill="#C2544A" /><circle cx="32" cy="42" r="1.6" fill="#C2544A" />{lines(11, 27, [27, 32, 37])}</>),
  "p:flyer": (<><path {...W} d="M14 5h30l6 6v40H14z" /><path {...Bl} d="M19 11h26v16H19z" />{lines(19, 45, [34, 39, 44])}</>),
  "p:sheet": (<><path {...Bl} d="M6 14l17-4v34l-17 4z" /><path {...W} d="M23 10l18 4v34l-18-4z" /><path {...G} d="M41 14l17-4v34l-17 4z" />{lines(27, 37, [22, 28, 34])}</>),
  "p:postcard": (<><path {...G} d="M18 6h38v26H18z" /><path {...W} d="M6 18h42v30H6z" /><path {...Bl} d="M10 22h16v22H10z" /><path className="ln" d="M38 22h6v7h-6z" />{lines(31, 44, [35, 40])}</>),
  "p:single": (<><path {...G} d="M22 8h32v44H22z" /><path {...W} d="M10 4h32v44H10z" /><path {...Bl} d="M15 10h22v16H15z" />{lines(15, 37, [33, 38, 43])}</>),
  "p:card": (<><path {...W} d="M6 14h50v30H6z" /><path {...Bl} d="M11 20h12v12H11z" />{lines(29, 51, [24, 30, 36])}</>),
  "p:poster": (<><path {...W} d="M14 3h28v50H14z" /><path {...Bl} d="M18 8h20v26H18z" /><text x="28" y="24.5" textAnchor="middle" className="xs" textLength="16" lengthAdjust="spacingAndGlyphs">POSTER</text>{lines(18, 38, [41, 46])}</>),
  "p:form": (<><path {...G} d="M16 8h32v42H16z" /><path {...W} d="M12 5h32v42H12z" />{lines(17, 39, [15, 21, 27, 33])}<path className="st" d="M13 10l5 4" /></>),
  // ── 받는 방법
  "방문 픽업": (<><path {...W} d="M10 22h44v28H10z" /><path {...Bl} d="M8 12h48l-4 10H12z" /><path {...G} d="M26 32h12v18H26z" /></>),
  "택배 (CJ대한통운)": (<><path {...W} d="M10 18l22-8 22 8v26l-22 8-22-8z" /><path className="ln" d="M10 18l22 8 22-8M32 26v26" /><path {...Bl} d="M20 14l22 8-6 3-22-8z" /></>),
  "퀵 (서울 근교)": (<><path {...W} d="M4 14h14v12H4z" /><circle cx="14" cy="42" r="8" {...W} /><circle cx="50" cy="42" r="8" {...W} /><path {...Bl} d="M18 34h18l4-8H22z" /><path className="ln" d="M22 26l-4 8M40 26l10 16M44 20h8" /><path {...G} d="M36 34l6-14h6" /></>),
};
// 크기 그림 — 실제 비율대로 그린 종이
const sizePic = (o: string, all: string[]): ReactNode => {
  const m = SIZE_MM[o];
  if (!m) return <path {...W} d="M14 6h36v44H14z" />;
  // 같은 줄에 있는 크기끼리 실제 비율로 비교되게 같은 축척으로 그림
  const mw = Math.max(...all.map((x) => SIZE_MM[x]?.[0] ?? 0));
  const mh = Math.max(...all.map((x) => SIZE_MM[x]?.[1] ?? 0));
  const k = Math.min(48 / mw, 52 / mh);
  const w = m[0] * k, h = m[1] * k;
  // 포스터(B2·A2·B3)는 접힌 모서리 종이에 크기 이름을 안에 적어 보여 줌
  if (all.includes("B2")) {
    const x = 32 - w / 2, y = 54 - h, c = 7;
    return (
      <>
        <path {...W} d={`M${x} ${y}h${w - c}l${c} ${c}v${h - c}h${-w}z`} />
        <path className="ln" d={`M${x + w - c} ${y}v${c}h${c}`} />
        <text x="32" y={y + h / 2 + 4} textAnchor="middle" className="sm">{o}</text>
      </>
    );
  }
  return <path {...W} d={`M${32 - w / 2} ${54 - h}h${w}v${h}h${-w}z`} />;
};
// 리플렛은 펼쳐서 옆으로 긴 모습으로 (같은 축척)
const widePic = (o: string, all: string[]): ReactNode => {
  const m = SIZE_MM[o];
  if (!m) return sizePic(o, all);
  const k = 58 / Math.max(...all.map((x) => SIZE_MM[x]?.[1] ?? 0));
  const w = m[1] * k, h = m[0] * k;
  return <path {...W} d={`M${32 - w / 2} ${50 - h}h${w}v${h}h${-w}z`} />;
};
const wideMM = (o: unknown) => (SIZE_MM[String(o)] ? `${SIZE_MM[String(o)][1]}×${SIZE_MM[String(o)][0]}` : "");
export const PIC_LABEL: Record<string, string> = {
  가로형: "가로", 세로형: "세로", 없음: "없음",
  "좌철 (옆으로 넘김)": "좌철 (옆으로)", "상철 (위로 넘김)": "상철 (위로)",
  "택배 (CJ대한통운)": "택배", "퀵 (서울 근교)": "퀵", "복사용지 (무림 M COPY 80g)": "복사용지 80g",
};
const PROD_LABEL: Record<string, string> = { perfect: "무선제본", spring: "스프링", saddle: "중철", flyer: "전단지", sheet: "리플렛", postcard: "엽서·청첩장", single: "낱장 인쇄", card: "명함", poster: "포스터", form: "양식·스테이플" };
const MOCKS: Record<string, { img: string; cap: string }[]> = {
  perfect: [{ img: "assets/mock-book-1.webp", cap: "무선제본 책 — 책등을 풀로 붙인 일반 책 모양" }, { img: "assets/mock-book-2.webp", cap: "펼쳐 읽는 책 · 교재" }, { img: "assets/mock-booklet.webp", cap: "가로형 무선 책자" }],
  spring: [{ img: "assets/mock-spring-1.webp", cap: "검정 스프링 + 무광 반투명 표지" }, { img: "assets/mock-spring-2.webp", cap: "펼쳐 두고 보는 스프링 자료" }, { img: "assets/l-spiral3.webp", cap: "스프링제본 예시" }],
  saddle: [{ img: "assets/mock-saddle.webp", cap: "가운데를 스테이플로 묶은 잡지·소책자" }, { img: "assets/l-saddle.webp", cap: "카탈로그 · 프로그램북" }],
  flyer: [{ img: "assets/mock-flyer-gym.webp", cap: "헬스장 전단지 예시" }, { img: "assets/mock-flyer-pest.webp", cap: "방역 전단지 예시" }, { img: "assets/mock-flyer-salon.webp", cap: "미용실 전단지 예시" }],
  sheet: [{ img: "assets/mock-trifold-1.webp", cap: "3단 접지 리플렛" }, { img: "assets/mock-trifold-2.webp", cap: "3단 리플렛 · 펼친 모습" }, { img: "assets/mock-trifold-3.webp", cap: "접어서 쌓은 리플렛" }, { img: "assets/mock-bifold-1.webp", cap: "반접지 리플렛" }, { img: "assets/mock-bifold-2.webp", cap: "반접지 리플렛 (펼침)" }],
  postcard: [{ img: "assets/mock-postcard.webp", cap: "엽서" }, { img: "assets/l-invite.webp", cap: "청첩장 · 초대장 예시" }],
  card: [{ img: "assets/card-dain.webp", cap: "명함 예시" }, { img: "assets/mock-card-1.webp", cap: "검정 명함 예시" }, { img: "assets/mock-card-2.webp", cap: "크래프트 느낌 명함 예시" }, { img: "assets/mock-card-3.webp", cap: "흰 명함 쌓은 모습" }],
  poster: [{ img: "assets/mock-poster-p1.webp", cap: "액자에 넣은 포스터" }, { img: "assets/mock-poster-p2.webp", cap: "큰 포스터 (B2 · A2 · B3)" }, { img: "assets/mock-poster-p3.webp", cap: "벽에 세운 포스터" }],
  form: [{ img: "assets/l-form.webp", cap: "왼쪽 위 스테이플 양식" }],
};
const PROD_SUB: Record<string, string> = { perfect: "(떡제본)", sheet: "(접지)", single: "(재단)" };
// 그림 카드로 보여줄 항목 (용지 · 크기 · 코팅 …)
export const RECV_IMG: Record<string, string> = { "방문 픽업": "/assets/recv-pickup2.webp", "택배 (CJ대한통운)": "/assets/recv-parcel2.webp", "퀵 (서울 근교)": "/assets/recv-quick2.webp" };
const PIC_KEYS = ["size", "csize", "orient", "bind", "color", "coat", "fold", "csize2", "cut"];

export type PicItem = { key: string; label: string; sub?: string; art?: ReactNode; img?: string; off?: boolean };
// 카톡으로 보내기를 누르면 뜨는 "붙여넣기만 하면 끝" 안내 (주문서 · 극소량 포폴 공용)
export function PasteDone({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="od-modal" role="dialog" aria-modal="true" aria-label="붙여넣기 안내" onClick={onClose}>
      <div className="od-modal-in od-paste" onClick={(e) => e.stopPropagation()}>
        <p className="od-paste-ok">✓ 주문 내용이 복사됐어요</p>
        <h3>붙여넣기만 하면 끝!</h3>
        <ol className="od-paste-steps">
          <li>
            <svg viewBox="0 0 64 48" aria-hidden="true"><rect x="6" y="8" width="52" height="32" rx="8" className="w" /><path className="ln" d="M14 24h22" /><circle cx="46" cy="24" r="4" className="b" /></svg>
            <b>카톡 채팅창</b>
            <span>글 쓰는 칸을 꾹 눌러요</span>
          </li>
          <li>
            <svg viewBox="0 0 64 48" aria-hidden="true"><rect x="8" y="10" width="48" height="28" rx="14" className="b" /><text x="32" y="29" textAnchor="middle" className="t">붙여넣기</text></svg>
            <b>붙여넣기</b>
            <span>나온 글자를 눌러요</span>
          </li>
          <li>
            <svg viewBox="0 0 64 48" aria-hidden="true"><circle cx="32" cy="24" r="18" className="y" /><path className="ar" d="M24 24h16m-6-6l6 6-6 6" /></svg>
            <b>전송</b>
            <span>보내면 끝이에요</span>
          </li>
        </ol>
        <p className="od-paste-pdf">PDF 파일도 같은 채팅창에 함께 보내 주세요.</p>
        <div className="od-modal-btn">
          <a className="btn" href={CONTACT.kakao} target="_blank" rel="noreferrer">카톡 다시 열기</a>
          <button type="button" className="btn btn-accent" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function PicRow({ items, value, label, onPick, big }: { items: PicItem[]; value: string; label: string; onPick: (k: string) => void; big?: boolean }) {
  return (
    <div className={big ? "od-pics big" : "od-pics"} role="radiogroup" aria-label={label}>
      {items.map((it) => (
        <button type="button" key={it.key} role="radio" aria-checked={value === it.key} disabled={it.off} className={(value === it.key ? "on" : "") + (it.off ? " x" : "") || undefined} onClick={() => onPick(it.key)}>
          {it.img ? (
            <img src={it.img} alt="" width={140} height={140} loading="lazy" />
          ) : (
            <svg viewBox="0 0 64 56" aria-hidden="true">
              {it.art}
              {it.off && <path className="od-x" d="M14 8l36 40M50 8L14 48" />}
            </svg>
          )}
          <span>{it.label}</span>
          {it.sub && <small>{it.sub}</small>}
        </button>
      ))}
    </div>
  );
}

const starArt = (
  <>
    <path {...W} d="M12 6h40v44H12z" style={{ strokeDasharray: "3 2.5" }} />
    <path {...Bl} d="M32 14l3.9 8 8.8 1.2-6.4 6.1 1.6 8.7L32 33.8l-7.9 4.2 1.6-8.7-6.4-6.1 8.8-1.2z" />
  </>
);
export const artOf = (k: string, o: string, all: string[] = []): ReactNode => {
  if (k === "size" && o === STAR) return starArt;
  if (k === "size") return sizePic(o, all);
  if ((k === "csize" || k === "csize2") && o !== OTHER) return sizePic(o, all.filter((x) => x !== OTHER));
  if (k === "coat") return PICS[o === "없음" ? "없음_코팅" : o === OTHER ? "그외" : o] ?? PICS["없음_코팅"];
  if (o.startsWith(OTHER)) return PICS["그외"];
  return PICS[o] ?? PICS["없음"];
};

// 종이 고르기 — 종류(글자) → 두께(글자) → 큰 사진과 설명
const paperGroup = (o: string): { t: string; g?: string } => {
  if (o === OTHER) return { t: OTHER };
  const m = o.match(/^(.*?)\s*(\d+g)$/);
  if (m) {
    const b = m[1];
    return { t: b.startsWith("스노우") ? "스노우지" : b.startsWith("랑데뷰") ? "랑데뷰" : b.startsWith("모조") ? "모조지" : b, g: m[2] };
  }
  if (o.startsWith("복사용지")) return { t: "복사용지", g: "80g (무림 M COPY)" };
  return { t: o };
};
const paperInfo = (t: string) => PAPER_GUIDE.find((p) => t.includes(p.name.replace("복사용지", "복사")) || p.name.includes(t.replace("지", "")));
function PaperPick({ f, v, set }: { f: Extract<Field, { type: "pick" }>; v: Vals; set: (k: string, x: string | number | boolean) => void }) {
  const opts = f.optsOf ? f.optsOf(v) : f.opts;
  const rows = opts.map((o) => ({ o, ...paperGroup(o) }));
  const types = rows.map((r) => r.t).filter((t, i, a) => a.indexOf(t) === i);
  const cur = paperGroup(String(v[f.k]));
  const grams = rows.filter((r) => r.t === cur.t && r.g).sort((a, b) => parseInt(a.g!) - parseInt(b.g!));
  const info = cur.t === OTHER ? undefined : paperInfo(cur.t);
  const rowUse = info?.rows.find((r) => cur.g && r[0].includes(cur.g.replace(/ .*/, "").replace("g", "")))?.[1];
  const hint = f.hintOf?.(v) ?? f.hint;
  return (
    <div className="od-field">
      <span className="od-lab">{f.label}</span>
      <small className="od-sub">종이 종류</small>
      <div className="od-chips" role="radiogroup" aria-label={f.label + " 종류"}>
        {types.map((t) => (
          <button type="button" key={t} role="radio" aria-checked={cur.t === t} className={cur.t === t ? "on" : undefined} onClick={() => set(f.k, (rows.find((r) => r.t === t && r.o === f.def) ?? rows.find((r) => r.t === t))!.o)}>
            {t}
          </button>
        ))}
      </div>
      {grams.length > 0 && (
        <>
          <small className="od-sub">두께 (g)</small>
          <div className="od-chips" role="radiogroup" aria-label={f.label + " 두께"}>
            {grams.map((r) => (
              <button type="button" key={r.o} role="radio" aria-checked={v[f.k] === r.o} className={v[f.k] === r.o ? "on" : undefined} onClick={() => set(f.k, r.o)}>
                {r.g}
              </button>
            ))}
          </div>
        </>
      )}
      {info && (
        <div className="od-paper">
          <img src={"/" + info.img} alt={`${info.name} 종이 사진`} width={560} height={420} loading="lazy" />
          <div>
            <b>{cur.t}</b>
            <em>{info.finish}</em>
            <p>{f.feel?.[cur.t] ?? info.desc}</p>
            {!f.feel && rowUse && <p className="od-paper-use">이 두께는 <b>{rowUse}</b>에 많이 씁니다.</p>}
          </div>
        </div>
      )}
      {f.custom && v[f.k] === f.custom && (
        <input className="od-in" value={String(v[f.k + "_txt"] ?? "")} onChange={(e) => set(f.k + "_txt", e.target.value)} placeholder="원하시는 종이를 적어 주세요 (예: 랑데뷰 130g)" />
      )}
      {hint && <small className="od-hint">{hint}</small>}
    </div>
  );
}

// 접지 칸 크기 안내 (A3·A4·A5는 사장님 확인값, B4·B5·B6·A6은 3mm 규칙으로 계산한 소수점 값)
// 주문서 품목 → 파일 검사 페이지(/preview/)의 품목
const PV_ITEM: Record<string, string> = { perfect: "perfect", spring: "spring", saddle: "saddle", sheet: "leaflet", postcard: "sheet", flyer: "sheet", card: "card", poster: "sheet", single: "sheet", form: "sheet" };

const FOLD_PANELS: Record<string, { front: [string, number][]; back: [string, number][] }> = {
  "A4|3단 접지": {
    front: [["안쪽으로 접히는 면", 97], ["뒷표지", 100], ["앞표지", 100]],
    back: [["안쪽 1", 100], ["안쪽 2", 100], ["안쪽 3", 97]],
  },
  "A3|3단 접지": {
    front: [["안쪽으로 접히는 면", 138], ["뒷표지", 141], ["앞표지", 141]],
    back: [["안쪽 1", 141], ["안쪽 2", 141], ["안쪽 3", 138]],
  },
  "A5|3단 접지": {
    front: [["안쪽으로 접히는 면", 68], ["뒷표지", 71], ["앞표지", 71]],
    back: [["안쪽 1", 71], ["안쪽 2", 71], ["안쪽 3", 68]],
  },
  "B4|3단 접지": {
    front: [["안쪽으로 접히는 면", 119.3], ["뒷표지", 122.3], ["앞표지", 122.3]],
    back: [["안쪽 1", 122.3], ["안쪽 2", 122.3], ["안쪽 3", 119.3]],
  },
  "B5|3단 접지": {
    front: [["안쪽으로 접히는 면", 83.7], ["뒷표지", 86.7], ["앞표지", 86.7]],
    back: [["안쪽 1", 86.7], ["안쪽 2", 86.7], ["안쪽 3", 83.7]],
  },
  "B6|3단 접지": {
    front: [["안쪽으로 접히는 면", 58.7], ["뒷표지", 61.7], ["앞표지", 61.7]],
    back: [["안쪽 1", 61.7], ["안쪽 2", 61.7], ["안쪽 3", 58.7]],
  },
  "A6|3단 접지": {
    front: [["안쪽으로 접히는 면", 47.3], ["뒷표지", 50.3], ["앞표지", 50.3]],
    back: [["안쪽 1", 50.3], ["안쪽 2", 50.3], ["안쪽 3", 47.3]],
  },
};
function FoldGuide({ v }: { v: Vals }) {
  const d = FOLD_PANELS[`${v.size}|${v.fold}`];
  if (!d) return null;
  const row = (title: string, ps: [string, number][]) => (
    <div className="od-fold-side">
      <b>{title}</b>
      <div className="od-fold-row">
        {ps.map(([n, w], i) => (
          <div key={i} style={{ flexGrow: w }} className={w < Math.max(...ps.map((x) => x[1])) ? "short" : undefined}>
            <em>{w}mm</em>
            <span>{n}</span>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="od-fold" aria-label={`${v.size} ${v.fold} 칸 크기`}>
      <p>{v.size} {v.fold} · 펼친 가로 {Math.max(...SIZE_MM[String(v.size)])}mm를 이렇게 나눠 주세요. 안으로 접히는 칸만 3mm 좁아요. 파일은 사방 2mm 이상 여백을 더해 주시고, 칸 폭은 여백을 뺀 자리부터 재 주세요.</p>
      {row("앞면 (겉면)", d.front)}
      {row("뒷면 (안쪽면)", d.back)}
    </div>
  );
}

// 별사이즈 — 가로 × 세로(mm) 직접 입력, 한도를 넘으면 안내
function StarInput({ pid, v, set }: { pid: string; v: Vals; set: (k: string, x: string | number | boolean) => void }) {
  const chk = starCheck(pid, v);
  const empty = !Number(v.size_w) || !Number(v.size_h);
  const num = (k: string) => (e: ChangeEvent<HTMLInputElement>) => set(k, e.target.value.replace(/\D/g, "").slice(0, 4));
  return (
    <div className="od-star">
      <div className="od-star-row">
        <label>
          가로
          <input inputMode="numeric" value={String(v.size_w ?? "")} onChange={num("size_w")} placeholder="예: 200" aria-label="가로 mm" />
          mm
        </label>
        <b>×</b>
        <label>
          세로
          <input inputMode="numeric" value={String(v.size_h ?? "")} onChange={num("size_h")} placeholder="예: 280" aria-label="세로 mm" />
          mm
        </label>
      </div>
      {!chk.ok && !empty && <small className="od-warn od-warn-box">{chk.msg}</small>}
      {empty && <small className="od-hint">가로 × 세로를 mm 숫자로 적어 주세요. 별사이즈는 주문 글에 ★로 표시돼요.</small>}
    </div>
  );
}

function Ctl({ f, v, set, pid }: { f: Field; v: Vals; pid: string; set: (k: string, x: string | number | boolean) => void }) {
  if (f.type === "pick") {
    if (f.showIf && !f.showIf(v)) return null;
    if (f.k === "paper") return <PaperPick f={f} v={v} set={set} />;
    const opts = f.optsOf ? f.optsOf(v) : f.opts;
    const why = f.block ? f.block(v) : null;
    const asPic = f.pic || PIC_KEYS.includes(f.k);
    const off = [...(f.offOf?.(v) ?? []), ...(why ? opts.filter((o) => o !== "없음") : [])];
    const hint = why ?? f.hintOf?.(v) ?? f.hint;
    const tone = (o: string) => (f.k === "color" ? (o === "흑백" ? " bk" : o === "칼라" ? " red" : "") : "");
    const wide = f.k === "size" && (pid === "sheet" || (pid === "postcard" && v.fold !== "없음")); // 펼친 가로×세로로 보여 줌
    const mm = f.k === "size" && SIZE_MM[String(v[f.k])] ? `${v[f.k]} = ${wide ? wideMM(v[f.k]) : sizeMM(v[f.k])}mm` : "";
    return (
      <div className="od-field">
        <span className="od-lab">{f.label}</span>
        {asPic ? (
          <PicRow
            label={f.label}
            value={String(v[f.k])}
            onPick={(o) => set(f.k, o)}
            items={opts.map((o) => ({ key: o, label: f.k === "fold" && o === "없음" ? "접지 안 함" : (PIC_LABEL[o] ?? o), sub: f.k === "size" ? (o === STAR ? "직접 입력" : wide ? wideMM(o) : sizeMM(o)) : undefined, art: wide && o !== STAR ? widePic(o, opts) : artOf(f.k, o, opts), off: off.includes(o) }))}
          />
        ) : (
          <div className="od-chips" role="radiogroup" aria-label={f.label}>
            {opts.map((o) => (
              <button type="button" key={o} role="radio" aria-checked={v[f.k] === o} disabled={off.includes(o)} className={(v[f.k] === o ? "on" : "") + tone(o) || undefined} onClick={() => set(f.k, o)}>
                {o}
              </button>
            ))}
          </div>
        )}
        {mm && <small className="od-size">{mm}</small>}
        {f.k === "size" && v.size === STAR && <StarInput pid={pid} v={v} set={set} />}
        {f.custom && v[f.k] === f.custom && (
          <input className="od-in" value={String(v[f.k + "_txt"] ?? "")} onChange={(e) => set(f.k + "_txt", e.target.value)} placeholder={f.k === "coat" ? "원하시는 코팅을 적어 주세요" : f.k === "fold" ? "원하시는 접지를 적어 주세요" : f.k === "cut" ? "원하시는 재단을 적어 주세요 (예: 4등분)" : "원하시는 종이를 적어 주세요 (예: 랑데뷰 130g)"} />
        )}
        {hint && <small className={why || off.length ? "od-warn" : "od-hint"}>{hint}</small>}
        {f.k === "fold" && <FoldGuide v={v} />}
      </div>
    );
  }
  if (f.type === "num") {
    const n = Number(v[f.k]) || 0;
    const fix = (x: number) => {
      const lo = minOf(f, v);
      let y = Math.max(lo, Math.round(x));
      if (f.maxOf) y = Math.min(f.maxOf(v), y);
      if (f.mult4) y = Math.max(8, Math.round(y / 4) * 4);
      else if (f.step > 1) y = Math.max(lo, Math.round(y / f.step) * f.step);
      return y;
    };
    return (
      <div className="od-field">
        <label className="od-lab" htmlFor={`n-${f.k}`}>
          {f.label}
        </label>
        <div className="od-num">
          <button type="button" aria-label="줄이기" onClick={() => set(f.k, fix(n - f.step))}>
            −
          </button>
          <input id={`n-${f.k}`} inputMode="numeric" value={n || ""} onChange={(e) => set(f.k, Number(e.target.value.replace(/\D/g, "")) || 0)} onBlur={() => set(f.k, fix(n))} />
          <span>{f.unit}</span>
          <button type="button" aria-label="늘리기" onClick={() => set(f.k, fix(n + f.step))}>
            +
          </button>
        </div>
        {f.mult4 && n % 4 !== 0 && <small className="od-warn">중철은 4의 배수만 가능해요 (8 · 12 · 16 …)</small>}
        {f.minWhy && n > 0 && n < minOf(f, v) && <small className="od-warn">{f.minWhy}</small>}
        {f.maxOf && n > f.maxOf(v) && <small className="od-warn">최대 {f.maxOf(v)}{f.unit}까지 가능해요.</small>}
        {f.hint && <small className="od-hint">{f.hint}</small>}
        {f.k === "pages" && !f.noSpine && "bind" in v && spineMM(v) && <small className="od-spine">세네카(책등) 약 {spineMM(v)}mm · 표지 만들 때 참고</small>}
        {f.k === "pages" && !f.noSpine && "bind" in v && "cover" in v && <a className="od-calc" href={`/spine/?p=${Number(v.pages) || 0}&side=${v.side === "단면" ? "one" : "both"}&paper=${encodeURIComponent(String(v.paper || "").replace(/^모조 /, "모조지 ").replace(/^스노우 /, "스노우지 "))}`} target="_blank" rel="noopener">책등 계산기로 표지 크기 보기</a>}
      </div>
    );
  }
  return (
    <div className="od-field">
      <span className="od-lab">{f.label}</span>
      <label className="od-check">
        <input type="checkbox" checked={!!v[f.k]} onChange={(e) => set(f.k, e.target.checked)} />
        <span>{f.text}</span>
      </label>
    </div>
  );
}

// 당일 인쇄 사이렌 그림

function Siren() {
  return (
    <svg viewBox="0 0 48 48" width="34" height="34" fill="none" aria-hidden="true">
      <g className="sr-ray" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        <path d="M24 3v5M9.5 9.5l3.5 3.5M38.5 9.5 35 13M3 22h5M40 22h5" />
      </g>
      <path d="M12 34V25a12 12 0 0 1 24 0v9z" fill="currentColor" />
      <path d="M17 26a7 7 0 0 1 5-6.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
      <rect x="8" y="34" width="32" height="6" rx="2" fill="currentColor" />
    </svg>
  );
}

export function OrderRoot() {
  return (
    <Shell>
      <OrderView />
    </Shell>
  );
}

// 파일 검사(/preview/) 결과 → 주문서 값
const FILL: Record<string, boolean> = { perfect: true, spring: true, saddle: true, card: true }; // 쪽수까지 채워 주는 품목
const PV_BACK: Record<string, string> = { perfect: "perfect", spring: "spring", saddle: "saddle", leaflet: "sheet", card: "card" };
/** 검사 결과의 품목 → 주문서 품목 (낱장은 크기를 보고 포스터 · 전단지로, 이미 낱장 품목을 골랐으면 그대로) */
function backPid(r: CheckResult, now = ""): string {
  if (r.product !== "sheet") return PV_BACK[r.product];
  return PV_ITEM[now] === "sheet" ? now : sheetKind(r.size, r.w, r.h);
}
function fromCheck(it: Item, r: CheckResult): Item {
  const p = prod(it.pid);
  const v: Vals = { ...it.vals };
  const pick = (k: string, x: string) => {
    const f = p.fields.find((y) => y.k === k);
    if (f && f.type === "pick" && f.opts.includes(x)) v[k] = x;
    return !!f && f.type === "pick" && f.opts.includes(x);
  };
  if (!(r.size && pick("size", r.size)) && pick("size", STAR)) {
    v.size_w = String(r.w);
    v.size_h = String(r.h);
  }
  const book = ["perfect", "spring", "saddle"].includes(it.pid);
  if (book) {
    pick("orient", r.w > r.h ? "가로형" : "세로형");
    pick("bind", r.top ? TOP_BIND : SIDE_BIND);
    v.pages = it.pid === "saddle" ? Math.max(8, Math.ceil(r.pages / 4) * 4) : r.pages;
    pick("side", r.side === "one" ? "단면" : "양면");
    pick("color", r.gray ? "흑백" : "칼라");
  }
  if (it.pid === "perfect") {
    pick("cover", r.coverSide === "both" ? "양면" : "단면");
    if (!pick("paper", r.inner.replace("모조지", "모조")) && pick("paper", DIRECT)) v.paper_txt = r.inner;
  }
  if (it.pid === "spring") pick("paper", r.full ? "모조 100g" : "복사용지 (무림 M COPY 80g)");
  if (it.pid === "saddle") {
    const f = p.fields.find((y) => y.k === "paper");
    const name = r.inner.replace("모조지", "모조");
    if (f?.type === "pick" && (f.optsOf ? f.optsOf(v) : f.opts).includes(name)) v.paper = name;
    pick("coat", r.coat ? "무광코팅" : "없음");
  }
  if (it.pid === "card") {
    const f = p.fields.find((y) => y.k === "csize2");
    const o2 = f?.type === "pick" ? f.opts.find((x) => x.startsWith(r.size)) : undefined;
    if (r.size !== "명함" && o2) {
      v.csize = OTHER;
      v.csize2 = o2;
    } else v.csize = "90×50 (기본)";
    pick("paper", r.inner.replace("랑데뷰 ", "랑데뷰지 "));
    if (r.kinds) v.kinds = r.kinds;
    pick("side", r.side === "one" || r.pages === 1 ? "단면" : "양면");
  }
  if (["poster", "flyer"].includes(it.pid)) {
    pick("side", r.side === "both" ? "양면" : "단면");
    if (it.pid === "poster") {
      const m = r.inner.match(/^(스노우|랑데뷰)지? (\d+g)$/);
      if (m && pick("paper", m[1])) {
        const f = p.fields.find((y) => y.k === "weight");
        if (f?.type === "pick" && (f.optsOf ? f.optsOf(v) : f.opts).includes(m[2])) v.weight = m[2];
      }
      pick("coat", r.coat ? "무광코팅" : "없음");
      if (r.kinds) v.kinds = r.kinds;
    }
  }
  if (it.pid === "postcard" || it.pid === "single" || it.pid === "form") {
    pick("side", r.side === "both" ? "양면" : "단면");
    pick("paper", r.inner);
  }
  const qf = p.fields.find((y) => y.k === "qty");
  if (r.qty && qf?.type === "num") v.qty = Math.max(minOf(qf, v), r.qty);
  if (it.pid === "sheet") {
    pick("paper", r.inner);
    pick("side", r.pages > 1 ? "양면" : "단면");
    if (!pick("fold", r.fold) && pick("fold", FOLD_OTHER)) v.fold_txt = r.fold;
  }
  return { ...it, vals: v, check: r.notes, file: r.name, pic: r.pic, inCover: r.inCover };
}

// 엽서 ↔ 접는 카드를 바꾸면 많이 쓰는 크기로 같이 바꿈 (A6 엽서 / 펼쳐서 A5 카드)
const cardSize = (it: Item, k: string, x: unknown): Vals => (it.pid !== "postcard" || k !== "fold" ? {} : x === "반접지" && it.vals.size === "A6" ? { size: "A5" } : x === "없음" && it.vals.size === "A5" ? { size: "A6" } : {});

type OrderDraft = { items: Item[]; name: string; phone: string; due: string; sameDay: boolean; dueTime: string; recv: string; addr: string; addr2: string; rcv: string; memo: string };
const DRAFT = "dain-order-draft";
/** 적던 주문서를 불러왔다는 안내 (주문서 · 극소량 포폴 공용) */
export function DraftNote({ onReset }: { onReset: () => void }) {
  return (
    <p className="od-draft" role="status">
      <span><b>적던 내용을 불러왔어요.</b> 이 기기에만 하루 동안 저장돼요.</span>
      <button type="button" onClick={onReset}>처음부터 다시 쓰기</button>
    </p>
  );
}

export default function OrderView() {
  const [items, setItems] = useState<Item[]>([newItem()]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [due, setDue] = useState("");
  const [sameDay, setSameDay] = useState(false);
  const [dueTime, setDueTime] = useState("상관없음");
  const [recv, setRecv] = useState("방문 픽업");
  const [addr, setAddr] = useState("");
  const [addr2, setAddr2] = useState("");
  const [rcv, setRcv] = useState("");
  const [memo, setMemo] = useState("");
  const [copied, setCopied] = useState("");
  const [ask, setAsk] = useState<"" | "kakao">("");
  const [paste, setPaste] = useState(false);
  const [pvFiles, setPvFiles] = useState<File[] | undefined>(); // 큰 칸에 넣은 파일
  const [pv, setPv] = useState(0); // 파일 검사 창을 연 품목의 key (0 = 닫힘)
  useEffect(() => {
    if (!ask) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setAsk("");
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [ask]);
  const [today, setToday] = useState("");
  const [ready, setReady] = useState(false); // 적던 내용을 다 불러온 뒤부터 저장
  const [back, setBack] = useState(false);
  const first = useRef("");
  // 평일 11시(한국 시간) 이후에는 당일 인쇄 접수를 받지 않음
  const [late, setLate] = useState(false);
  // 영업시간이 끝난 뒤(평일 19시 이후·주말)엔 '당일' = 다음 영업일
  const [shifted, setShifted] = useState(false);

  // 품목 페이지에서 ?item=spring-binding 처럼 들어오면 그 품목으로 시작
  useEffect(() => {
    const w = workDayKST();
    setToday(w.day);
    setShifted(w.shifted);
    setLate(w.late);
    const q = new URLSearchParams(location.search).get("item");
    const p = PRODUCTS.find((x) => x.slug === q || x.id === q);
    let it = p ? newItem(p.id) : null;
    // 파일 검사에서 넘어온 결과
    if (new URLSearchParams(location.search).get("check")) {
      try {
        const r = JSON.parse(sessionStorage.getItem("dain-check") || "null") as CheckResult | null;
        sessionStorage.removeItem("dain-check");
        if (r) {
          it = fromCheck(newItem(backPid(r)), r);
        }
      } catch {}
    }
    // 리플렛 금액 보기에서 고른 값
    const qs = new URLSearchParams(location.search);
    if (p && it && !qs.get("check")) {
      const v = { ...it.vals };
      for (const f of p.fields) {
        const x = qs.get(f.k);
        if (!x) continue;
        if (f.type === "pick" && f.opts.includes(x)) v[f.k] = x;
        else if (f.type === "num" && Number(x) >= f.min) v[f.k] = Math.floor(Number(x));
      }
      for (const [a, b] of [["w", "size_w"], ["h", "size_h"]]) if (v.size === STAR && Number(qs.get(a)) > 0) v[b] = String(Number(qs.get(a)));
      it = { ...it, vals: settle(p, v) };
    }
    // 적던 주문서: 새로고침이거나 품목을 정하지 않고 들어왔으면 모두, 다른 품목으로 들어왔으면 받는 분 정보만 이어서
    const d = loadDraft<OrderDraft>(DRAFT);
    const all = !!d && !(qs.get("check") && it) && (d.search === location.search || !(p || qs.get("check")));
    if (d) {
      const old = (all ? d.items : []).filter((x) => PRODUCTS.some((y) => y.id === x.pid)).map((x) => ({ ...x, key: seq++, vals: settle(prod(x.pid), { ...defaults(prod(x.pid)), ...x.vals }) }));
      if (old.length) it = null, setItems(old);
      const rush = all && d.sameDay && d.day === w.day;
      setName(d.name), setPhone(d.phone), setAddr(d.addr), setAddr2(d.addr2), setRcv(d.rcv);
      setRecv(w.late && rush && d.recv.startsWith("택배") ? "방문 픽업" : d.recv);
      if (all) {
        setSameDay(rush), setMemo(d.memo);
        if (d.due >= w.day) setDue(d.due), setDueTime(d.dueTime);
      }
      setBack(all || !!(d.name || d.phone || d.addr));
    }
    if (it) setItems([it]);
    setReady(true);
  }, []);
  const draft: OrderDraft = { items, name, phone, due, sameDay, dueTime, recv, addr, addr2, rcv, memo };
  const snap = JSON.stringify(draft);
  useEffect(() => {
    if (!ready) return;
    if (!first.current) return void (first.current = snap); // 아무것도 안 건드렸으면 저장하지 않음
    if (snap !== first.current) saveDraft(DRAFT, draft, workDayKST().day, { ...draft, items: items.map(({ pic, ...x }) => x) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, snap]);
  const restart = () => {
    dropDraft(DRAFT);
    const q = new URLSearchParams(location.search).get("item");
    location.href = "/order/" + (q ? `?item=${encodeURIComponent(q)}` : "");
  };

  // 당일(사이렌)을 켜면 페이지 전체 색이 급한 분위기로 바뀜
  useEffect(() => {
    const el = document.querySelector(".dn");
    el?.classList.toggle("urgent", sameDay);
    return () => el?.classList.remove("urgent");
  }, [sameDay]);

  // 당일 인쇄를 고르면 위 그림이 "땀 흘리며 급하게 뛰는" 영상으로 바뀜
  const rushRef = useRef<HTMLVideoElement>(null);
  const [rushOn, setRushOn] = useState(false);
  useEffect(() => {
    const v = rushRef.current;
    if (!v) return;
    if (sameDay) {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      v.currentTime = 0;
      v.play().then(() => setRushOn(true), () => {});
    } else {
      setRushOn(false);
      v.pause();
    }
  }, [sameDay]);

  const upd = (key: number, fn: (it: Item) => Item) => setItems((xs) => xs.map((x) => (x.key === key ? fn(x) : x)));

  const warns: string[] = [];
  const dueD = sameDay ? today : due;
  if (dueD && today) {
    const due = dueD;
    const wd = new Date(due + "T12:00:00+09:00").getUTCDay();
    if (due < today) warns.push("지난 날짜를 고르셨어요.");
    if (wd === 0 || wd === 6) warns.push("주말은 쉽니다. 주말 작업이 꼭 필요하면 미리 상의해 주세요 (협의 시 주말 출근 수당).");
    else if (HOLIDAYS[due]) warns.push(`${HOLIDAYS[due]}(공휴일)은 쉽니다. 꼭 필요하면 미리 상의해 주세요 (협의 시 휴일 출근 수당).`);
    if (due === today) {
      const slow = items.some((it) => SLOW_IDS.includes(it.pid) || it.pid === "sheet" || (it.pid === "postcard" && it.vals.fold !== "없음"));
      const base = "당일 인쇄는 평일 11시까지 접수된 건만 가능하고, 기기 결함이나 대량 작업이 있을 때는 불가할 수 있어요.\n먼저 전화나 카톡으로 가능 여부를 확인해 주세요.";
      warns.push(
        slow
          ? "중철 · 접지 작업은 당일 출고가 어려울 수 있어요.\n먼저 전화나 카톡으로 가능 여부를 확인해 주세요."
          : items.every((it) => it.pid === "card")
            ? "명함은 접수 후 파일에 이상이 없으면 보통 2~3시간 안에 나와요.\n다만 당일 인쇄는 특성상 기기 결함이나 대량 작업이 있을 때는 불가할 수 있어요."
            : base,
      );
    }
  }

  const [pfOn, setPfOn] = useState(false);
  useEffect(() => setPfOn(perfectPaused()), []);
  const pfBad = pfOn && items.some((it) => it.pid === "perfect");
  const FEW = ["perfect", "spring", "saddle"];
  const few = items.map((it) => ({ pid: it.pid, why: tooFew(prod(it.pid), it.vals) })).filter((x) => x.why);
  const fewBad = few.length > 0;
  const starBad = items.map((it) => starCheck(it.pid, it.vals)).find((c) => !c.ok);
  // 예상 금액 (사장님이 공개하기로 한 품목만). 받는 날이 당일이면 "일반 인쇄"를 골랐어도 당일 금액
  const rush = sameDay || (!!due && due === today);
  // 금액이 없는 주문: 오른쪽 칸도 왼쪽과 같이 내려가고, 끝이 보이면 거기서 멈춤
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = side.current;
    if (!el) return;
    const fit = () => (el.style.top = el.classList.contains("own") ? "" : `${Math.min(98, innerHeight - el.offsetHeight - 16)}px`);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    addEventListener("resize", fit);
    return () => (ro.disconnect(), removeEventListener("resize", fit));
  }, []);
  const quote = useMemo(() => {
    const list = items.map((it) => priceOf(it.pid, it.vals, rush));
    const known = list.filter((x) => x && x.amount != null) as { amount: number; note: string }[];
    const notes = Array.from(new Set(list.filter((x) => x && x.note).map((x) => (x as { note: string }).note)));
    const allKnown = list.length > 0 && list.every((x) => x && x.amount != null);
    const parcel = known.length && recv.startsWith("택배") ? PARCEL_FEE : 0; // 택배는 주문 한 건에 한 번
    const total = known.reduce((a, x) => a + x.amount, 0) + parcel;
    return { list, total, parcel, any: known.length > 0, allKnown, notes };
  }, [items, rush, recv]);
  const text = useMemo(() => {
    const L: string[] = [];
    const dd = sameDay ? today : due;
    const when = dd ? `${dd.slice(5).replace("-", ".")}(${dayName(dd)})${rush ? " " + SAME_AT : dueTime === "상관없음" ? "" : " " + dueTime}` : "급하지 않음";
    if (recv.startsWith("택배")) L.push("📦📦📦 택배 발송 📦📦📦", "");
    L.push(`[주문] ${name || "성함"} · ${phone || "연락처"}`);
    L.push(`${rush ? "★당일★ " : ""}${when} · ${recv.startsWith("택배") ? "📦★택배 발송★" : recv.replace(/ \(.*\)$/, "")}`);
    if (recv !== "방문 픽업" && (addr.trim() || addr2.trim())) L.push(`주소: ${[addr.trim(), addr2.trim()].filter(Boolean).join(" ")}`);
    if (recv !== "방문 픽업" && rcv.trim()) L.push(`받는 분: ${rcv.trim()}`);
    if (quote.any) {
      L.push("", `💰 예상 금액 : ${won(quote.total)}${quote.allKnown ? "" : " (금액이 나온 품목만)"}${rush ? " · 당일 인쇄 금액" : ""}`);
      if (quote.parcel) L.push(`   (택배비 ${won(quote.parcel)} 포함)`);
      L.push("   (현금가 기준 · 카드 결제 시 부가세 10% 별도)");
      quote.notes.forEach((n) => L.push(`   ※ ${n}`));
    } else if (quote.notes.length) quote.notes.forEach((n) => L.push("", `💰 ${n}`));
    if (recv.startsWith("택배") && !quote.any) L.push("", `📦 택배비 ${won(PARCEL_FEE)} 추가`);
    const special: string[] = [];
    if (rush) special.push(shifted && today ? `당일 필요 (${today.slice(5).replace("-", ".")}(${dayName(today)}) 받아야 함 · 영업시간 뒤 접수)` : "당일 필요 (오늘 받아야 함)");
    if (dd) {
      const wd = new Date(dd + "T12:00:00+09:00").getUTCDay();
      if (wd === 0 || wd === 6) special.push("주말 날짜");
      else if (HOLIDAYS[dd]) special.push(`공휴일 날짜 (${HOLIDAYS[dd]})`);
    }
    items.forEach((it) => it.inCover && special.push(`★표지가 내지 파일에 포함 (1p 앞표지 · ${it.inCover}p 뒤표지, 내지는 2~${it.inCover - 1}p)`));
    items.forEach((it) => it.check?.forEach((x) => special.push(`파일 검사: ${x}`)));
    items.forEach((it, i) => flags(it).forEach((x) => special.push(items.length > 1 ? `${NUM[i] ?? i + 1} ${x}` : x)));
    if (memo.trim()) special.push(`요청: ${memo.trim()}`);
    if (special.length) {
      L.push("", "⚠️ 특이사항");
      special.forEach((x) => L.push(`· ${x}`));
    }
    items.forEach((it, i) => {
      const d = describe(it);
      L.push("", "━━━━━━━━━━", `${items.length > 1 ? (NUM[i] ?? i + 1) + " " : ""}${d.name}`);
      d.rows.forEach(([k, v]) => L.push(`${k} : ${v}`));
      if (it.check && !it.check.length) L.push("파일 검사 : 이상 없음");
      const pr = quote.list[i];
      if (pr && pr.amount != null && items.length > 1) L.push(`금액 : ${won(pr.amount)}`);
    });
    return L.join("\n");
  }, [items, quote, name, phone, due, sameDay, rush, today, dueTime, recv, addr, addr2, rcv, memo, shifted]);

  const copy = async (tag: string) => {
    if (tag === "kakao") sendOrder(text);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(tag);
    window.setTimeout(() => setCopied(""), 2500);
  };
  const phoneBad = !!phone.trim() && !phoneOk(phone);
  const missing = !name.trim() || !phoneOk(phone);
  const noAddr = recv !== "방문 픽업" && !addr.trim();
  const needInfo = missing || noAddr;

  return (
    <>
      <section className="sp-hero od-hero">
        <div className="wrap od-hero-grid">
          <div className="sp-hero-copy">
            <nav className="sp-crumb" aria-label="현재 위치">
              <a href="/">다인인쇄소</a>
              <span aria-hidden="true">/</span>
              <span aria-current="page">간단하게 주문하기</span>
            </nav>
            <h1 className="serif">
              간단하게 주문하기,
              <br />
              <strong>눌러서 고르면 끝</strong>
            </h1>
            <p className="sp-lead">원하는 사양을 고르면 주문 내용이 자동으로 정리됩니다. 카톡으로 보내주시면 파일을 확인하고 견적과 일정을 알려드려요.</p>
            <ol className="od-steps">
              <li>
                <b>1</b>
                <span>
                  품목 · 사양 <em>고르기</em>
                </span>
              </li>
              <li>
                <b>2</b>
                <span>
                  날짜 · 받는 방법 <em>적기</em>
                </span>
              </li>
              <li>
                <b>3</b>
                <span>
                  카톡으로 <em>보내기</em>
                </span>
              </li>
            </ol>
            <Intake onFiles={(f) => (setPvFiles(f), setPv((items.find((it) => !it.check) || items[0]).key))} />
          </div>
          <div className="od-hero-img">
            <video
              className="od-hero-video"
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              poster="/assets/order-hero-loop.webp"
              width={960}
              height={720}
              aria-label="주문이 들어오면 출력해 앞뒤를 확인하고, 포장해 손님께 전해 드리는 다인인쇄소 모습"
              ref={(el) => {
                // 움직임 줄이기 설정을 켠 손님에게는 멈춘 그림만 보여 줌
                if (el && typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) el.pause();
              }}
            >
              <source src="/assets/order-hero-loop.webm" type="video/webm" />
              <source src="/assets/order-hero-loop.mp4" type="video/mp4" />
            </video>
            <video className={rushOn ? "od-hero-rush on" : "od-hero-rush"} ref={rushRef} muted loop playsInline preload="none" width={960} height={720} aria-hidden="true" tabIndex={-1}>
              <source src="/assets/order-hero-rush.mp4" type="video/mp4" />
            </video>
          </div>
        </div>
      </section>

      <section className="sp-sec od">
        <div className="wrap od-grid">
          <div className="od-form">
            {back && <DraftNote onReset={restart} />}
            <div className="od-card od-when">
              <div className="od-card-h">
                <h2>인쇄 일정</h2>
              </div>
              <div className="od-modes" role="radiogroup" aria-label="인쇄 일정">
                <button type="button" role="radio" aria-checked={sameDay} className={sameDay ? "od-mode rush on" : "od-mode rush"} onClick={() => { setSameDay(true); setDueTime("상관없음"); if (late && recv.startsWith("택배")) setRecv("방문 픽업"); }}>
                  <span className="od-siren">
                    <Siren />
                  </span>
                  <span className="od-mode-t">
                    <b>당일 인쇄</b>
                    <small>{shifted && today ? `영업시간이 끝나서 ${today.slice(5).replace("-", ".")}(${dayName(today)}) 기준 · ${SAME_AT} 받음` : late ? "원래 11시까지 · 여유가 있으면 가능해요" : `오늘 필요해요 · ${SAME_AT} 받음`}</small>
                  </span>
                  <em>{shifted ? "다음 영업일" : "오늘 필요"}</em>
                </button>
                <button type="button" role="radio" aria-checked={!sameDay} className={!sameDay ? "od-mode norm on" : "od-mode norm"} onClick={() => { setSameDay(false); setDueTime("상관없음"); }}>
                  <span className="od-doc">
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M7 3h7l5 5v13H7z" />
                      <path d="M14 3v5h5M10 13h6M10 17h6" />
                    </svg>
                  </span>
                  <span className="od-mode-t">
                    <b>일반 인쇄</b>
                    <small>여유 있는 일정 · 날짜를 정해 주세요</small>
                  </span>
                  <em>날짜 선택</em>
                </button>
              </div>
              {late && (
                <p className="od-late">
                  당일 인쇄는 원래 평일 11시까지 접수예요. 11시가 지나도 작업에 여유가 있으면 가능해요. 11시 이후에는 상담 인력도 작업 중이라 상담이 어려울 수 있지만, 그래도 먼저 연락 주세요. 11시 이후 당일은 택배를 고를 수 없어요(방문 픽업·퀵만).
                </p>
              )}
              {!sameDay && (
                <label className="od-field">
                  <span className="od-lab">언제까지 필요하세요?</span>
                  <input className="od-in" type="date" value={due} min={today || undefined} onChange={(e) => setDue(e.target.value)} />
                  <small className="od-hint">비워 두면 "급하지 않음"으로 보냅니다.</small>
                </label>
              )}
              {rush && <p className="od-day">당일 인쇄는 보통 <b>{SAME_AT}</b>에 받으실 수 있어요.{sameDay && shifted && today ? ` 지금은 영업시간이 끝나서 ${today.slice(5).replace("-", ".")}(${dayName(today)}) 당일로 접수돼요.` : ""}</p>}
              {!sameDay && due && !rush && (
                <div className="od-field">
                  <span className="od-lab">시간</span>
                  <div className="od-chips">
                    {["상관없음", "오전까지", "오후 5시쯤", "퇴근 전(7시)"].map((o) => (
                      <button type="button" key={o} className={dueTime === o ? "on" : undefined} onClick={() => setDueTime(o)}>
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {warns.map((w) => (
                <p className="od-warn od-warn-box" key={w}>
                  {w}
                </p>
              ))}
            </div>
            {items.map((it, idx) => {
              const p = prod(it.pid);
              return (
                <div className="od-card" key={it.key}>
                  <div className="od-card-h">
                    <h2>품목 {items.length > 1 ? idx + 1 : ""}</h2>
                    {items.length > 1 && (
                      <button type="button" className="od-del" onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))}>
                        삭제
                      </button>
                    )}
                  </div>
                  {idx === 0 && (
                    <a className="od-mini-card" href="/portfolio/">
                      <svg viewBox="0 0 64 56" aria-hidden="true">{PICS["p:perfect"]}</svg>
                      <span>
                        <b>극소량 포폴 <em>당일 포폴</em></b>
                        <small>무선 · 스프링 · 중철 1~4권은 여기로 · 평일 11시 전 접수</small>
                      </span>
                      <Arrow />
                    </a>
                  )}
                  <div className="od-field">
                    <span className="od-lab">무엇을 만드세요?</span>
                    <PicRow
                      label="품목"
                      value={it.pid}
                      onPick={(id) => upd(it.key, () => ({ key: it.key, pid: id, vals: defaults(prod(id)) }))}
                      items={PRODUCTS.map((pp) => ({ key: pp.id, label: PROD_LABEL[pp.id] ?? pp.name, sub: pfOn && pp.id === "perfect" ? "점검 중" : PROD_SUB[pp.id], art: PICS["p:" + pp.id], off: pfOn && pp.id === "perfect" }))}
                    />
                  </div>
                  <PvCard item={PV_ITEM[it.pid] || "sheet"} fill={!!FILL[it.pid]} done={it.check && { name: it.file || "", pic: it.pic, notes: it.check }} onOpen={() => setPv(it.key)} />
                  {p.note && <p className="od-note">{p.note}</p>}
                  {pfOn && it.pid === "perfect" && (
                    <p className="od-warn od-warn-box">{PF_NOTE} 다른 품목은 그대로 주문하실 수 있어요.</p>
                  )}
                  {FEW.includes(it.pid) && (Number(it.vals.qty) || 0) < 5 && (
                    <p className="od-warn od-warn-box">
                      4권 이하는 이 주문서로 받지 않아요. <a href="/portfolio/">극소량 포폴</a>에서 주문해 주세요.
                    </p>
                  )}
                  {MOCKS[p.id] && (
                    <div className="od-mock" aria-label="이런 모습이에요">
                      <p className="od-mock-t">이런 모습으로 만들어져요 <small>(참고용 목업 사진)</small></p>
                      <div className="od-mock-row">
                        {MOCKS[p.id].map((m) => (
                          <figure key={m.img}>
                            <img src={"/" + m.img} alt={m.cap} loading="lazy" />
                          </figure>
                        ))}
                      </div>
                    </div>
                  )}
                  {p.fields.map((f) => (
                    <Ctl key={f.k} f={f} pid={it.pid} v={it.vals} set={(k, x) => upd(it.key, (o) => ({ ...o, vals: settle(p, { ...o.vals, ...cardSize(o, k, x), [k]: x }) }))} />
                  ))}
                  {(() => {
                    const pr = quote.list[idx];
                    const f = it.pid === "sheet" || it.pid === "postcard" ? foldedText(openSize(it.vals), it.vals.fold) : "";
                    if (!pr) return null;
                    return (
                      <div className="od-won" aria-live="polite">
                        {f && <small>펼치면 {openSize(it.vals)!.join("×")}mm, 접으면 {f}mm</small>}
                        {pr.amount !== null ? (
                          <p><span>{rush && it.pid !== "card" ? "당일 인쇄 총 금액" : "총 금액"}</span><b>{won(pr.amount)}</b></p>
                        ) : (
                          <p>{pr.note}</p>
                        )}
                      </div>
                    );
                  })()}
                  {(p.guide || p.slug) && (
                    <a className="od-more" href={p.guide || `/${p.slug}/`} target="_blank" rel="noreferrer">
                      이 품목 안내 보기 <Arrow />
                    </a>
                  )}
                </div>
              );
            })}
            <button type="button" className="od-add" onClick={() => setItems((xs) => [...xs, newItem()])}>
              + 품목 추가
            </button>

            <div className="od-card">
              <div className="od-card-h">
                <h2>받는 분 · 받는 방법</h2>
              </div>
              <div className="od-field">
                <span className="od-lab">받는 방법</span>
                <PicRow big label="받는 방법" value={recv} onPick={setRecv} items={["방문 픽업", "택배 (CJ대한통운)", "퀵 (서울 근교)"].map((o) => ({ key: o, label: PIC_LABEL[o] ?? o, img: RECV_IMG[o], off: late && sameDay && o.startsWith("택배"), sub: late && sameDay && o.startsWith("택배") ? "당일 마감" : undefined }))} />
                {recv === "방문 픽업" && (
                  <div className="od-shop">
                    <img src="/assets/shop-front.webp" alt="다인인쇄소(다인시스템) 매장 외관 — 파란 다인시스템 간판" width={84} height={112} loading="lazy" />
                    <div>
                      <b>서울 중구 마른내로4길 27 다인시스템 1층 (파란 간판)</b>
                      <small>충무로역 7번 출구 도보 3분 · 주차장은 없고 매장 앞에 잠깐 정차 가능합니다.</small>
                    </div>
                  </div>
                )}
                {recv.startsWith("택배") && <small className="od-hint">택배비 {won(PARCEL_FEE)}이 더해져요. 발송 후 1~2일 걸리고 하루 더 걸릴 수 있어요. 날짜가 정해진 급한 인쇄물은 퀵을 권합니다.</small>}
              </div>
              <div className="od-row">
                <label className="od-field">
                  <span className="od-lab">성함 *</span>
                  <input className="od-in" value={name} onChange={(e) => setName(e.target.value)} placeholder="홍길동" />
                </label>
                <label className="od-field">
                  <span className="od-lab">연락처 *</span>
                  <input className="od-in" value={phone} inputMode="tel" onChange={(e) => setPhone(fmtPhone(e.target.value))} maxLength={13} placeholder="010-0000-0000" />
                </label>
              </div>
              {recv !== "방문 픽업" && (
                <div className="od-field">
                  <span className="od-lab">받으실 주소 *</span>
                  <AddrInput addr={addr} setAddr={setAddr} addr2={addr2} setAddr2={setAddr2} rcv={rcv} setRcv={setRcv} />
                </div>
              )}
              <label className="od-field">
                <span className="od-lab">요청사항</span>
                <textarea className="od-in" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="" />
              </label>
            </div>
          </div>

          {ask && typeof document !== "undefined" && createPortal(
            <div className="od-modal" role="dialog" aria-modal="true" aria-label="인쇄 데이터 유의사항" onClick={() => setAsk("")}>
              <div className="od-modal-in" onClick={(e) => e.stopPropagation()}>
                <h3>✋ 주문 전 잠깐 !</h3>
                <p className="od-modal-lead">보내시기 전에 파일을 이렇게 만들어 주셨는지 그림으로 한 번만 확인해 주세요.</p>
                {[...new Set(items.map((it) => it.pid))].filter((id) => FEW.includes(id)).map((id) => (
                  <FileGuide key={id} kind={id as GuideKind} common={false} />
                ))}
                {items.some((it) => FEW.includes(it.pid)) && <CommonGuide />}
                <section>
                  <h4>{ORDER_INFO.title}</h4>
                  <ul>{ORDER_INFO.items.map((t) => <li key={t}>{t}</li>)}</ul>
                </section>
                {[...new Set(items.map((it) => it.pid))].filter((id) => PRODUCT_NOTES[id]).map((id) => (
                  <section key={id} className="od-modal-spring">
                    <h4>{PRODUCT_NOTES[id].title}</h4>
                    <ul>{PRODUCT_NOTES[id].items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </section>
                ))}
                {items.some((it) => it.vals.fold && it.vals.fold !== "없음") && (
                  <section className="od-modal-spring">
                    <h4>{FOLD_NOTE.title}</h4>
                    <ul>{FOLD_NOTE.items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </section>
                )}
                {PRINT_NOTES.map((g) => (
                  <section key={g.title}>
                    <h4>{g.title}</h4>
                    <ul>{g.items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </section>
                ))}
                <p className="od-modal-end">{PRINT_NO_REPRINT}</p>
                <div className="od-modal-btn">
                  <button type="button" className="btn" onClick={() => setAsk("")}>돌아가기</button>
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={() => {
                      copy(ask);
                      window.open(CONTACT.kakao, "_blank", "noopener");
                      setAsk("");
                      setPaste(true);
                    }}
                  >
                    확인했습니다 · 카톡 열기
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )}
          {paste && <PasteDone onClose={() => setPaste(false)} />}
          <aside className={quote.any ? "od-out own" : "od-out"} ref={side} aria-label="완성된 주문 내용">
            <div className="od-out-in">
              <h2>주문 내용</h2>
              {quote.any && (
                <div className="od-quote" aria-live="polite">
                  <small>예상 금액{quote.allKnown ? "" : " (금액이 나온 품목만)"}</small>
                  <strong>{won(quote.total)}</strong>
                  <span>현금가 기준 · 카드 결제 시 부가세 10% 별도</span>
                  {quote.parcel > 0 && <span>택배비 {won(quote.parcel)} 포함</span>}
                  {quote.notes.map((n) => (
                    <em key={n}>※ {n}</em>
                  ))}
                  <QuoteBox
                    name={name}
                    off={!!starBad}
                    memo={rush ? "당일 인쇄 기준 금액입니다." : ""}
                    items={[...items.map((it, i) => {
                      const d = describe(it), n = /^(수량|권수|부수)$/;
                      return { name: d.name, spec: d.rows.filter(([k]) => !n.test(k) && k !== "페이지").map(([k, x]) => (k === "크기" || k === "용지" ? x : `${k} ${x}`)).join(" / ").replace(/★/g, ""), page: (d.rows.find(([k]) => k === "페이지")?.[1] ?? "").replace(/\D.*$/, ""), qty: d.rows.find(([k]) => n.test(k))?.[1] ?? "", amount: quote.list[i]?.amount ?? null };
                    }), ...(quote.parcel ? [{ name: "택배비", spec: "", qty: "1", amount: quote.parcel }] : [])]}
                  />
                </div>
              )}
              <pre className="od-text" onCopy={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>{text}</pre>
              {missing && <p className="od-warn od-warn-box">{!name.trim() ? "성함을 적어 주세요." : phoneBad ? "연락처는 010으로 시작하는 휴대폰 번호 11자리를 적어 주세요. (예: 010-1234-5678)" : "연락처를 적어 주세요. (010으로 시작하는 11자리)"}</p>}
              {!missing && noAddr && <p className="od-warn od-warn-box">{recv.startsWith("택배") ? "택배" : "퀵"}는 받으실 주소가 필요해요. 위에서 '주소 찾기'로 주소를 골라 주세요.</p>}
              {starBad && <p className="od-warn od-warn-box">별사이즈 확인이 필요해요. {starBad.msg}</p>}
              {pfBad && <p className="od-warn od-warn-box">무선제본은 지금 주문을 받지 않아요. 다른 품목으로 바꿔 주세요.</p>}
              {items.some((it) => FEW.includes(it.pid) && (Number(it.vals.qty) || 0) < 5) && <p className="od-warn od-warn-box">4권 이하는 <a href="/portfolio/">극소량 포폴</a>에서 주문해 주세요.</p>}
              {[...new Set(few.filter((x) => !FEW.includes(x.pid)).map((x) => x.why))].map((w) => <p className="od-warn od-warn-box" key={w}>{w}</p>)}
              {items.some((it) => !it.check) && (
                <button type="button" className="od-pv" onClick={() => setPv(items.find((it) => !it.check)!.key)}>
                  <b>아직 파일을 검사하지 않았어요</b>
                  <span>눌러서 완성된 모습을 먼저 확인해 보세요. 안 하셔도 주문은 됩니다.</span>
                </button>
              )}
              {pv > 0 && <PvModal item={PV_ITEM[items.find((x) => x.key === pv)?.pid || ""] || "perfect"} fold={pvFiles ? "" : String(items.find((x) => x.key === pv)?.vals.fold || "")} qty={pvFiles ? undefined : Number(items.find((x) => x.key === pv)?.vals.qty) || undefined} files={pvFiles} onClose={() => (setPv(0), setPvFiles(undefined))} onDone={(r) => {
                if (toMini(r) && items.length === 1) return handOver(r, "/portfolio/?check=1"); // 책 1~4권은 극소량 포폴 주문으로
                setItems((xs) => xs.map((x) => {
                  if (x.key !== pv) return x;
                  const to = backPid(r, x.pid);
                  return fromCheck(to !== x.pid ? { ...newItem(to), key: x.key } : x, r);
                }));
                setPv(0);
                setPvFiles(undefined);
                showPvc();
              }} />}
              <div className="od-send">
                <button
                  type="button"
                  className="btn btn-kakao"
                  disabled={!!starBad || fewBad || pfBad || needInfo}
                  onClick={() => setAsk("kakao")}
                >
                  <Ico k="talk" /> {copied === "kakao" ? "복사됨 · 채팅창에 붙여넣기" : "카톡으로 보내기"}
                </button>
              </div>
              <ul className="od-tips">
                <li>
                  <b>카톡</b>은 내용이 복사된 채로 상담창이 열려요. 채팅창에 붙여넣고, PDF 파일도 같은 채팅창에 함께 보내 주세요.
                </li>
                <li>{quote.any ? "표시된 금액은 예상 금액이에요. 파일을 확인한 뒤 최종 금액을 알려드립니다." : "가격은 파일을 확인한 뒤 견적으로 알려드립니다."}</li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
