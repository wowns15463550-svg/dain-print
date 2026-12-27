// 파일 검사 화면의 금액: 책 1~4권은 극소량 포폴 금액, 명함 · 전단지 · 포스터는 공개한 금액표
import type { Product } from "./book/checks";
import { BASE_PAPER, KINDS, PERFECT_CHANGE, SADDLE_ALL, SIZES, miniCheck, miniPrice, type Kind, type MiniIn } from "./mini-price";
import { priceOf } from "./order-price";
import { leafPrice, rushFee } from "./leaflet-price";

export type QuoteIn = { product: Product; size: string; W: number; H: number; pages: number; kinds: number; side: "both" | "one"; coverSide: "both" | "one"; inner: string; fold?: string; full: boolean; coat: boolean; qty: number };
export type Quote = { /** 당일 인쇄 총액 (일반과 다를 때만) */ rush?: number; total: number | null; rows: [string, number][]; why: string; mini: boolean };
export const MINI_MAX = 4;
export const isBookP = (p: Product) => p === "perfect" || p === "spring" || p === "saddle";
/** 낱장 파일이 포스터인지 전단지인지 (금액표 · 주문서 품목이 다름) */
export const sheetKind = (size: string, W: number, H: number) => (["A2", "B2", "B3", "A3"].includes(size) || Math.max(W, H) > 320 ? "poster" : "flyer");
export const stepOf = (p: Product, size: string, W: number, H: number) => (p === "card" || (p === "sheet" && sheetKind(size, W, H) === "flyer") ? 100 : 1);
/** 검사 화면 종이 이름 → 극소량 포폴 종이 이름 */
export const miniPaper = (inner: string) => inner.replace("모조지", "모조").replace("스노우지", "스노우");

export function quoteOf(q: QuoteIn): Quote {
  const no = (why: string, mini = false): Quote => ({ total: null, rows: [], why, mini });
  if (isBookP(q.product)) {
    const kind = q.product as Kind;
    if (q.qty > MINI_MAX) return no(`${MINI_MAX + 1}권부터는 파일을 확인하고 견적을 알려 드려요. 권수가 많을수록 한 권 금액이 내려가요.`);
    const paper = kind === "spring" ? (q.full ? BASE_PAPER : "복사용지 80g") : miniPaper(q.inner);
    if (kind === "perfect" && paper !== BASE_PAPER && !PERFECT_CHANGE.includes(paper)) return no(`${q.inner}는 금액 상담이 필요해요. 모조지 100g으로 바꾸면 바로 나와요.`, true);
    if (kind === "saddle" && paper !== BASE_PAPER && !SADDLE_ALL.includes(paper)) return no(`${q.inner}는 금액 상담이 필요해요.`, true);
    if (kind === "saddle" && q.coat) return no("표지 코팅은 금액 상담이 필요해요. 코팅을 빼면 바로 나와요.", true);
    const known = SIZES.includes(q.size);
    if (!known && kind === "spring") return no("스프링은 A4만 만들어요. 완성 크기를 A4로 맞춰 주세요.", true);
    const v: MiniIn = { kind, cover: q.coverSide === "both" ? "양면" : "단면", size: known ? q.size : "별사이즈", starW: Math.round(q.W), starH: Math.round(q.H), pages: kind === "saddle" ? Math.max(8, Math.ceil(q.pages / 4) * 4) : q.pages, qty: q.qty, paper, full: q.full, side: q.side === "one" ? "단면" : "양면" };
    const { errs } = miniCheck(v);
    if (errs.length) return no(kind === "saddle" || !errs[0].startsWith("별사이즈") ? errs[0].replace(" 이 코너에서", "") : "A4보다 큰 책은 만들기 어려워요. 완성 크기를 A4로 맞추면 금액이 나와요.", true);
    const p = miniPrice(v);
    p.rows[0][0] = `${KINDS.find((k) => k.id === kind)!.name} ${q.qty}권`;
    return { total: p.total, rows: p.rows, why: "", mini: true };
  }
  if (q.product === "leaflet") {
    const leaf = { size: q.size, w: q.W, h: q.H, paper: q.inner, side: q.pages > 1 ? "양면" : "단면", fold: q.fold || "", qty: q.qty };
    const r = leafPrice(leaf);
    return r.amount === null ? no(r.note) : { total: r.amount, rush: leafPrice(leaf, true).amount!, rows: [["리플렛", r.amount]], why: "인쇄, 접지, 재단을 모두 더한 금액이에요", mini: false };
  }
  if (q.product === "card") {
    const r = priceOf("card", { csize: q.size === "명함" ? "90×50 (기본)" : q.size, kinds: q.kinds, qty: q.qty, side: q.side === "one" ? "단면" : "양면" })!;
    return r.amount === null ? no(r.note) : { total: r.amount, rows: [[`명함 ${q.kinds}종 × ${q.qty}장`, r.amount]], why: r.note, mini: false };
  }
  const poster = sheetKind(q.size, q.W, q.H) === "poster";
  const r = priceOf(poster ? "poster" : "flyer", { size: q.size, side: q.side === "both" ? "양면" : "단면", paper: q.inner, coat: q.coat ? "무광코팅" : "없음", kinds: q.kinds, qty: q.qty })!;
  if (r.amount === null) return no(!poster && q.inner !== "스노우지 100g" ? "전단지 금액은 스노우지 100g 기준이에요. 다른 종이는 상담이 필요해요." : r.note);
  const total = poster ? r.amount : r.amount * q.kinds;
  return { total, rush: total + rushFee(poster ? "poster" : "flyer", total), rows: [[`${poster ? "포스터" : "전단지"} ${q.size} ${q.side === "both" ? "양면" : "단면"} ${q.kinds > 1 ? q.kinds + "종 × " : ""}${q.qty}장`, total]], why: r.note, mini: false };
}

/** 검사 결과를 어느 주문 페이지로 보낼지: 책 1~4권은 극소량 포폴, 나머지는 주문서 */
export const toMini = (r: { product: Product; qty?: number }) => isBookP(r.product) && (r.qty ?? 9) <= MINI_MAX;
export const handOver = (r: object, url: string) => {
  try {
    sessionStorage.setItem("dain-check", JSON.stringify(r));
  } catch {}
  location.href = url;
};
