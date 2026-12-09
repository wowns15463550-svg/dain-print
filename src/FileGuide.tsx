// 파일 만드는 법 그림 안내 — 무선·스프링·중철을 고르면 주문서·극소량 포폴에서 보여줍니다
import type { ReactNode } from "react";

export type GuideKind = "perfect" | "spring" | "saddle";

// 한 장짜리 작은 종이 (번호·글자 넣기)
function Sheet({ x, y, w, h, hi, children }: { x: number; y: number; w: number; h: number; hi?: boolean; children?: ReactNode }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={4} className={hi ? "fg-pg hi" : "fg-pg"} />
      {children}
    </g>
  );
}
const Cross = ({ x, y }: { x: number; y: number }) => (
  <g className="fg-x" transform={`translate(${x} ${y})`}>
    <circle r="9" />
    <path d="M-4 -4l8 8M4 -4l-8 8" />
  </g>
);
const Check = ({ x, y }: { x: number; y: number }) => (
  <g className="fg-ok" transform={`translate(${x} ${y})`}>
    <circle r="9" />
    <path d="M-4.5 0.5l3.2 3.4 6-7" />
  </g>
);

// ── 무선: 표지 따로 · 내지 따로 ──
const PerfectFiles = (
  <svg viewBox="0 0 240 150" role="img" aria-label="표지 파일과 내지 파일을 따로 보냅니다">
    <Sheet x={20} y={18} w={74} h={100} hi>
      <text x={57} y={62} className="fg-t b">표지</text>
      <text x={57} y={80} className="fg-t s">단면 · 1장</text>
    </Sheet>
    <text x={57} y={138} className="fg-t s">파일 ①</text>
    <text x={120} y={74} className="fg-t plus">+</text>
    <g>
      <rect x={156} y={26} width={64} height={92} rx={4} className="fg-pg" />
      <rect x={150} y={22} width={64} height={92} rx={4} className="fg-pg" />
      <rect x={144} y={18} width={64} height={92} rx={4} className="fg-pg" />
      <text x={176} y={62} className="fg-t b">내지</text>
      <text x={176} y={80} className="fg-t s">1p ~ 끝</text>
    </g>
    <text x={182} y={138} className="fg-t s">파일 ②</text>
  </svg>
);

// ── 무선: 표지 1p만 vs 앞뒤 ──
const PerfectCover = (
  <svg viewBox="0 0 240 150" role="img" aria-label="표지가 1p만 오면 뒤표지와 책등은 비슷한 색으로 덮고, 앞뒤로 오면 앞뒤로 넣습니다">
    <text x={10} y={14} className="fg-t s l b2">표지 1p만 주시면</text>
    <rect x={10} y={20} width={54} height={48} rx={3} className="fg-fill" />
    <rect x={64} y={20} width={10} height={48} className="fg-fill" />
    <rect x={74} y={20} width={54} height={48} rx={3} className="fg-pg hi" />
    <text x={37} y={48} className="fg-t xs">뒤표지</text>
    <text x={101} y={50} className="fg-t b">1p</text>
    <text x={138} y={40} className="fg-t s l">뒤표지·책등은</text>
    <text x={138} y={54} className="fg-t s l r">비슷한 색으로</text>
    <text x={138} y={68} className="fg-t s l r">덮어 드려요</text>
    <text x={10} y={92} className="fg-t s l b2">앞뒤로 주시면</text>
    <rect x={10} y={98} width={54} height={44} rx={3} className="fg-pg hi" />
    <rect x={64} y={98} width={10} height={44} className="fg-fill" />
    <rect x={74} y={98} width={54} height={44} rx={3} className="fg-pg hi" />
    <text x={37} y={124} className="fg-t s b">뒤표지</text>
    <text x={101} y={124} className="fg-t s b">앞표지</text>
    <text x={138} y={116} className="fg-t s l">주신 대로</text>
    <text x={138} y={130} className="fg-t s l b2">앞뒤로 넣어요</text>
  </svg>
);

// ── 무선: 표지를 넘기면 오른쪽부터 1p ──
const PerfectFirst = (
  <svg viewBox="0 0 240 150" role="img" aria-label="표지를 넘기면 오른쪽 면이 내지 1쪽입니다">
    <Sheet x={14} y={30} w={62} h={86} hi>
      <text x={45} y={78} className="fg-t b">표지</text>
    </Sheet>
    <path d="M30 26 Q 60 8 92 26" className="fg-arrow" />
    <text x={62} y={10} className="fg-t s">넘기면</text>
    <Sheet x={104} y={30} w={58} h={86}>
      <text x={133} y={68} className="fg-t s">표지</text>
      <text x={133} y={82} className="fg-t s">뒷면</text>
      <text x={133} y={98} className="fg-t s gray">(빈 면)</text>
    </Sheet>
    <Sheet x={162} y={30} w={58} h={86} hi>
      <text x={191} y={82} className="fg-t big">1p</text>
    </Sheet>
    <text x={191} y={134} className="fg-t s b2">내지 1쪽은 여기!</text>
  </svg>
);

// ── 스프링: 전체 양면, 순서대로 ──
const SpringOrder = (
  <svg viewBox="0 0 240 150" role="img" aria-label="표지부터 마지막 쪽까지 전체 양면으로, 순서대로 파일 하나로 보냅니다">
    {[0, 1, 2].map((i) => (
      <Sheet key={i} x={14 + i * 52} y={22} w={44} h={62} hi={i === 0}>
        <text x={36 + i * 52} y={58} className="fg-t b">{i + 1}p</text>
      </Sheet>
    ))}
    <text x={174} y={58} className="fg-t b">…</text>
    <Sheet x={190} y={22} w={36} h={62}>
      <text x={208} y={58} className="fg-t s b">끝</text>
    </Sheet>
    <path d="M20 100 H220" className="fg-arrow flat" />
    <path d="M212 94 l8 6 -8 6" className="fg-arrow" />
    <rect x={44} y={114} width={152} height={26} rx={13} className="fg-pill" />
    <text x={120} y={131} className="fg-t s w">전체 양면 · PDF 한 파일</text>
  </svg>
);

// ── 스프링: 기본은 사방 약 3mm 여백 (얇게) ──
const SpringMargin = (
  <svg viewBox="0 0 240 150" role="img" aria-label="기본은 종이 사방 가장자리 약 3mm만 출력되지 않습니다">
    <rect x={14} y={12} width={86} height={126} rx={3} className="fg-margin" />
    <rect x={19} y={17} width={76} height={116} rx={1.5} className="fg-inner" />
    <text x={57} y={72} className="fg-t s b2">거의 다</text>
    <text x={57} y={86} className="fg-t s b2">인쇄돼요</text>
    <path d="M97 14 H112" className="fg-lead" />
    <text x={116} y={18} className="fg-t s r l">가장자리 약 3mm만</text>
    <text x={116} y={32} className="fg-t s r l">출력 안 돼요 (사방)</text>
    <text x={116} y={104} className="fg-t s gray l">기본(복사용지)은</text>
    <text x={116} y={118} className="fg-t s gray l">이렇게 나와요</text>
  </svg>
);

// ── 중철: 1p부터 낱장 순서 vs 펼침면 ──
const SaddleOrder = (
  <svg viewBox="0 0 240 150" role="img" aria-label="1쪽부터 한 쪽씩 순서대로 주세요. 펼침면 파일은 위치가 잘 안 맞습니다">
    <Check x={16} y={34} />
    {[0, 1, 2, 3].map((i) => (
      <Sheet key={i} x={34 + i * 46} y={12} w={38} h={46} hi={i === 0}>
        <text x={53 + i * 46} y={40} className="fg-t b">{i + 1}p</text>
      </Sheet>
    ))}
    <text x={120} y={74} className="fg-t s b2">한 쪽씩, 순서대로 (PDF 하나)</text>
    <Cross x={16} y={112} />
    <rect x={34} y={92} width={96} height={46} rx={4} className="fg-pg bad" />
    <path d="M82 92v46" className="fg-fold" />
    <text x={58} y={120} className="fg-t b">2p</text>
    <text x={106} y={120} className="fg-t b">3p</text>
    <text x={184} y={110} className="fg-t s r">펼침면(스프레드)</text>
    <text x={184} y={124} className="fg-t s r">위치가 안 맞아요</text>
  </svg>
);

// ── 공통: 재단 안전 여백 ──
const Safe = (
  <svg viewBox="0 0 240 150" role="img" aria-label="재단할 때 가장자리 1~3mm가 잘릴 수 있어 글자와 중요한 그림은 안쪽에 둡니다">
    <rect x={12} y={12} width={88} height={126} rx={3} className="fg-cut" />
    <rect x={22} y={22} width={68} height={106} className="fg-inner" />
    <rect x={32} y={32} width={48} height={86} className="fg-safe" />
    <text x={56} y={78} className="fg-t b">글자</text>
    <text x={56} y={94} className="fg-t s b2">안전!</text>
    <text x={56} y={20} className="fg-t xs r">잘림</text>
    <path d="M104 24 H114" className="fg-lead" />
    <text x={118} y={22} className="fg-t s r l">재단 때 1~3mm</text>
    <text x={118} y={36} className="fg-t s r l">잘려요</text>
    <path d="M84 76 H114" className="fg-lead b" />
    <text x={118} y={74} className="fg-t s b2 l">글자·중요한 그림은</text>
    <text x={118} y={88} className="fg-t s b2 l">끝에서 3mm 안쪽</text>
  </svg>
);

// ── 공통: 글자 윤곽선 ──
const Outline = (
  <svg viewBox="0 0 240 150" role="img" aria-label="글자는 모두 윤곽선 처리 후 저장해야 인쇄할 때 깨지지 않습니다">
    <rect x={10} y={14} width={104} height={96} rx={8} className="fg-box bad" />
    <text x={62} y={34} className="fg-t s r">윤곽선 안 함</text>
    <text x={62} y={78} className="fg-t sample plain">가나다</text>
    <text x={62} y={98} className="fg-t xs gray">화면엔 보여도…</text>
    <Cross x={100} y={26} />
    <rect x={126} y={14} width={104} height={96} rx={8} className="fg-box good" />
    <text x={178} y={34} className="fg-t s b2">윤곽선 처리</text>
    <text x={178} y={78} className="fg-t sample line">가나다</text>
    <text x={178} y={98} className="fg-t xs b2">도형이 되어 안전</text>
    <Check x={216} y={26} />
    <text x={120} y={134} className="fg-t s">인쇄 때 깨지거나 안 보일 수 있어요</text>
  </svg>
);

type Card = { id: string; title: string; svg: ReactNode; cap: string };

export const COMMON: Card[] = [
  { id: "safe", title: "글자는 끝에서 안쪽으로", svg: Safe, cap: "재단 때 1~3mm 정도는 잘릴 수 있어요. 글자나 중요한 그림이 파일 끝에 붙어 있으면 잘려요." },
  { id: "outline", title: "글자는 윤곽선으로", svg: Outline, cap: "화면에서 잘 보여도 인쇄할 때 글자가 깨지거나 안 보일 수 있어요. 글자는 꼭 윤곽선 처리하고 저장해 주세요. 이건 파일(데이터) 문제로 봐요." },
];

const GUIDES: Record<GuideKind, { head: string; cards: Card[] }> = {
  perfect: {
    head: "무선제본 파일은 이렇게 주세요",
    cards: [
      { id: "files", title: "표지 따로 · 내지 따로", svg: PerfectFiles, cap: "표지 파일과 내지 파일(1p~끝)을 따로 보내 주세요. 표지는 기본이 단면이에요." },
      { id: "cover", title: "표지가 1p만 오면?", svg: PerfectCover, cap: "표지를 1p(앞표지)만 주시면 뒤표지와 책등(세네카)은 앞표지와 비슷한 색으로 덮어 드려요. 앞뒤로 주시면 주신 대로 앞뒤에 넣어요." },
      { id: "first", title: "내지 1p는 오른쪽부터", svg: PerfectFirst, cap: "표지를 넘기면 오른쪽 면에서 내지 1p가 시작돼요. 이건 표지가 단면이든 양면이든 같아요." },
      ...COMMON,
    ],
  },
  spring: {
    head: "스프링 파일은 이렇게 주세요",
    cards: [
      { id: "order", title: "전체 양면 · 순서대로", svg: SpringOrder, cap: "표지부터 마지막 쪽까지 전체 양면이에요. 1p부터 끝까지 순서대로 PDF 하나로 주세요." },
      { id: "margin", title: "기본은 가장자리 약 3mm만", svg: SpringMargin, cap: "기본(복사용지)은 종이 가장자리 사방 약 3mm가 출력되지 않아요. 가장자리까지 꽉 채운 풀페이지가 필요하면 요청해 주세요." },
      ...COMMON,
    ],
  },
  saddle: {
    head: "중철 파일은 이렇게 주세요",
    cards: [
      { id: "order", title: "1p부터 순서대로", svg: SaddleOrder, cap: "1p부터 한 쪽씩 순서대로 PDF 하나로 주세요. 펼침면(스프레드)으로 만들면 위치가 잘 안 맞아서, 판 짜는 건 저희가 직접 해요." },
      ...COMMON,
    ],
  },
};

export function FileGuide({ kind, common = true }: { kind: GuideKind; common?: boolean }) {
  const g = GUIDES[kind];
  const cards = common ? g.cards : g.cards.filter((c) => !COMMON.includes(c));
  return (
    <section className="fg" aria-label={g.head}>
      <h3 className="fg-h">
        <span className="fg-bang" aria-hidden="true">!</span>
        {g.head}
        <small>그림으로 확인해 주세요</small>
      </h3>
      <div className="fg-grid">
        {cards.map((c, i) => (
          <figure key={c.id} className="fg-card">
            <figcaption className="fg-ct">
              <i>{i + 1}</i>
              {c.title}
            </figcaption>
            <div className="fg-art">{c.svg}</div>
            <p className="fg-cap">{c.cap}</p>
          </figure>
        ))}
      </div>
    </section>
  );
}

// 공통 그림(재단 안전 여백·글자 윤곽선) — 여러 품목이어도 한 번만
export function CommonGuide() {
  return (
    <section className="fg" aria-label="모든 파일 공통">
      <h3 className="fg-h">
        <span className="fg-bang" aria-hidden="true">!</span>
        모든 파일 공통
        <small>꼭 확인해 주세요</small>
      </h3>
      <div className="fg-grid">
        {COMMON.map((c, i) => (
          <figure key={c.id} className="fg-card">
            <figcaption className="fg-ct">
              <i>{i + 1}</i>
              {c.title}
            </figcaption>
            <div className="fg-art">{c.svg}</div>
            <p className="fg-cap">{c.cap}</p>
          </figure>
        ))}
      </div>
    </section>
  );
}
