// 포폴 극소량 (/portfolio/) — 1~4권 책 만드는 분들을 위한 정액 주문 코너. 사장님이 정한 가격을 그대로 보여줌.
import { type Kind, KINDS, SIZES, SIZE_MM, TOTAL, EXTRA_SPRING_FULL, over2From, overFrom, SADDLE_SPLIT, SADDLE_PAPER_LIMIT, SADDLE_MAX, maxOf, BASE_PAPER, SADDLE_LONG, PARCEL_FEE, won, type MiniIn, miniCheck, miniPrice, otherPapers, defPaper } from "./mini-price";
import type { CheckResult } from "./PreviewPage";
import Intake from "./Intake";
import { handOver, miniPaper, toMini } from "./quote";
import PvModal, { PvCard, showPvc } from "./PvModal";
import { perfectPaused, PF_NOTE } from "./pause";
import { sendOrder } from "./order-hook";
import { AddrInput, fmtPhone, phoneOk } from "./AddrInput";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Arrow, Ico } from "./App";
import { Shell } from "./ServicePage";
import { dropDraft, loadDraft, saveDraft } from "./draft";
import QuoteBox from "./QuoteBox";
import { PICS, PIC_LABEL, RECV_IMG, PicRow, artOf, PasteDone, DraftNote, SAME_AT, workDayKST } from "./OrderPage";
import { FileGuide, CommonGuide } from "./FileGuide";
import { CONTACT, ORDER_INFO, PRINT_NOTES, PRINT_NO_REPRINT, PRODUCT_NOTES } from "./site-data";

const qtyArt = (n: number): ReactNode => (
  <>
    {n >= 4 &&
      Array.from({ length: n }).map((_, i) => {
        const x = 3 + i * 15;
        return (
          <g key={i}>
            <path className="w" d={`M${x} 12h13v34h-13z`} />
            <path className="b" d={`M${x} 12h4v34h-4z`} />
          </g>
        );
      })}
    {n < 4 && Array.from({ length: n }).map((_, i) => {
      const x = 5 + i * (n === 1 ? 0 : n === 2 ? 28 : 19) + (n === 1 ? 20 : n === 2 ? 4 : 0);
      return (
        <g key={i}>
          <path className="w" d={`M${x} 10h20v38h-20z`} />
          <path className="b" d={`M${x} 10h5v38h-5z`} />
        </g>
      );
    })}
  </>
);
export function MiniRoot() {
  return (
    <Shell>
      <MiniView />
    </Shell>
  );
}

function Chips({ opts, value, onPick, label }: { opts: { k: string; t: string; s?: string; off?: boolean }[]; value: string; onPick: (k: string) => void; label: string }) {
  return (
    <div className="od-chips" role="radiogroup" aria-label={label}>
      {opts.map((o) => (
        <button type="button" key={o.k} role="radio" aria-checked={value === o.k} disabled={o.off} className={value === o.k ? "on" : undefined} onClick={() => onPick(o.k)}>
          {o.t}
          {o.s && <small className="mi-sub"> {o.s}</small>}
        </button>
      ))}
    </div>
  );
}

function PaperSelect({ base, others, value, onPick }: { base: string; others: string[]; value: string; onPick: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  const other = value !== base;
  return (
    <>
      <div className="od-chips" role="radiogroup" aria-label="종이">
        <button type="button" role="radio" aria-checked={!other} className={!other ? "on" : undefined} onClick={() => { onPick(base); setOpen(false); }}>
          {base} <small className="mi-sub">기본</small>
        </button>
        <button type="button" role="radio" aria-checked={other} aria-expanded={open} className={other ? "on" : undefined} onClick={() => setOpen((o) => !o)}>
          {other ? value : "다른 종이"} ▾
        </button>
      </div>
      {open && (
        <div className="od-chips mi-more" role="listbox" aria-label="다른 종이">
          {others.map((p) => (
            <button type="button" key={p} role="option" aria-selected={value === p} className={value === p ? "on" : undefined} onClick={() => { onPick(p); setOpen(false); }}>
              {p}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const DRAFT = "dain-mini-draft";

export default function MiniView() {
  const [pv, setPv] = useState(false);
  const [pvFiles, setPvFiles] = useState<File[] | undefined>();
  const [doneF, setDoneF] = useState<{ name: string; pic?: string; inCover?: number }>({ name: "" });
  const [check, setCheck] = useState<string[] | null>(null);
  const [kind, setKind] = useState<Kind>("perfect");
  const [size, setSize] = useState("A5");
  const [starW, setStarW] = useState(0);
  const [starH, setStarH] = useState(0);
  const [pages, setPages] = useState(60);
  const [qty, setQty] = useState(1);
  const [paper, setPaper] = useState("모조 100g");
  const [full, setFull] = useState(false);
  const [cover, setCover] = useState("단면");
  const [color, setColor] = useState("칼라");
  const [side, setSide] = useState("양면");
  const [recv, setRecv] = useState("방문 픽업");
  const [addr, setAddr] = useState("");
  const [addr2, setAddr2] = useState("");
  const [rcv, setRcv] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [memo, setMemo] = useState("");
  const [ask, setAsk] = useState(false);
  const [paste, setPaste] = useState(false);
  const [late, setLate] = useState(false);
  // 영업시간 뒤(평일 19시 이후·주말)엔 다음 영업일이 '당일'
  const [wday, setWday] = useState({ day: "", shifted: false });
  useEffect(() => {
    const w = workDayKST();
    setLate(w.late);
    setWday({ day: w.day, shifted: w.shifted });
  }, []);
  const wdLabel = wday.day ? `${wday.day.slice(5).replace("-", ".")}(${"일월화수목금토"[new Date(wday.day + "T12:00:00+09:00").getUTCDay()]})` : "";
  const [copied, setCopied] = useState("");
  const [pfOn, setPfOn] = useState(false);

  const v: MiniIn = { cover, kind, size, starW, starH, pages, qty, paper, full, side, parcel: recv.startsWith("택배") };
  const { errs } = miniCheck(v);
  const price = miniPrice(v);
  const others = otherPapers(v);

  const pickKind = (k: Kind) => {
    if (k !== kind) setCheck(null); // 품목이 바뀌면 검사도 다시
    setKind(k);
    setFull(false);
    setPaper(defPaper(k));
    if (k === "spring") setSize("A4");
    if (k !== "saddle") setPages((p) => Math.min(Math.max(p, 1), maxOf(k)));
    if (k === "saddle") setPages((p) => Math.min(SADDLE_MAX, Math.max(8, Math.round(p / 4) * 4)));
    if (k === "spring" && size === "별사이즈") setSize("A5");
  };
  useEffect(() => {
    const on = perfectPaused();
    setPfOn(on);
    if (on) pickKind("saddle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pickFull = (f: boolean) => {
    setFull(f);
    setPaper(defPaper("spring", f));
  };
  const setPg = (n: number) => {
    const x = Math.max(0, Math.min(maxOf(kind), n || 0));
    setPages(x);
    if (kind === "saddle" && x > SADDLE_PAPER_LIMIT && paper !== BASE_PAPER && !SADDLE_LONG.includes(paper)) setPaper(BASE_PAPER);
  };

  // 파일 검사 결과로 제본·크기·쪽수·면·색 채우기
  const fromCheck = (r: CheckResult) => {
    const k = KINDS.find((x) => x.id === r.product)?.id ?? kind;
    if (k !== kind) pickKind(k);
    const notes = [...r.notes];
    if (r.qty) setQty(Math.min(4, Math.max(1, r.qty)));
    if (k !== "spring" && SIZES.includes(r.size)) setSize(r.size);
    else if (k !== "spring") {
      setSize("별사이즈");
      setStarW(r.w);
      setStarH(r.h);
    }
    else if (k !== "spring") notes.push(`파일 크기 ${r.w}×${r.h}mm`);
    const sd = r.side === "one" ? "단면" : "양면";
    setSide(sd);
    setColor(r.gray ? "흑백" : "칼라");
    if (k === "perfect") setCover(r.coverSide === "both" ? "양면" : "단면");
    const mx = maxOf(k, sd);
    const n = k === "saddle" ? Math.max(8, Math.ceil(r.pages / 4) * 4) : r.pages;
    if (n > mx) notes.push(`파일이 ${r.pages}쪽이에요 (이 코너는 ${mx}쪽까지)`);
    setPages(Math.min(n, mx));
    if (k === "saddle" && n > SADDLE_PAPER_LIMIT && paper !== BASE_PAPER && !SADDLE_LONG.includes(paper)) setPaper(BASE_PAPER);
    if (k === "spring") pickFull(r.full);
    else {
      const pp = miniPaper(r.inner);
      const can = [BASE_PAPER, ...otherPapers({ kind: k, pages: n })];
      if (can.includes(pp)) setPaper(pp);
      else notes.push(`파일 검사에서 고른 종이: ${r.inner}`);
    }
    if (r.w > r.h) notes.push(r.top ? "가로형 · 위로 넘김(상철)" : "가로형 · 옆으로 넘김(좌철)");
    setCheck(notes);
    setDoneF({ name: r.name, pic: r.pic, inCover: r.inCover });
    setPv(false);
    setPvFiles(undefined);
    showPvc();
  };
  // 파일 검사 화면이나 주문서에서 1~4권을 골라 넘어온 결과
  useEffect(() => {
    if (!new URLSearchParams(location.search).get("check")) return;
    try {
      const r = JSON.parse(sessionStorage.getItem("dain-check") || "null") as CheckResult | null;
      sessionStorage.removeItem("dain-check");
      if (r) got.current = true, fromCheck(r);
    } catch {}
  }, []);

  // 적던 내용 이어서 쓰기 (손님 기기에만 하루 저장)
  const [ready, setReady] = useState(false);
  const [back, setBack] = useState(false);
  const first = useRef("");
  const got = useRef(false); // 파일 검사 결과를 받아 들어왔는지
  const draft = { kind, size, starW, starH, pages, qty, paper, full, cover, color, side, check, doneF, recv, addr, addr2, rcv, name, phone, memo };
  const snap = JSON.stringify(draft);
  useEffect(() => {
    const d = loadDraft<typeof draft>(DRAFT);
    if (d) {
      setName(d.name), setPhone(d.phone), setAddr(d.addr), setAddr2(d.addr2), setRcv(d.rcv);
      setRecv(workDayKST().late && d.recv.startsWith("택배") ? "방문 픽업" : d.recv);
      if (!got.current && !(perfectPaused() && d.kind === "perfect")) {
        setKind(d.kind), setSize(d.size), setStarW(d.starW), setStarH(d.starH), setPages(d.pages), setQty(d.qty), setPaper(d.paper), setFull(d.full), setCover(d.cover), setColor(d.color), setSide(d.side);
        setCheck(d.check), setDoneF(d.doneF), setMemo(d.memo);
      }
      setBack(true);
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (!first.current) return void (first.current = snap);
    if (snap !== first.current) saveDraft(DRAFT, draft, workDayKST().day, { ...draft, doneF: { ...doneF, pic: undefined } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, snap]);

  const inCover = check && kind === "perfect" ? doneF.inCover : undefined;
  const text = useMemo(() => {
    const L: string[] = [];
    const base = defPaper(kind, full);
    const changed = paper !== base;
    const star = (on: boolean, t: string) => (on ? "★" + t : t);
    const recvName = recv.replace(/ \(.*\)$/, "");
    if (recv.startsWith("택배")) L.push("📦📦📦 택배 발송 📦📦📦", "");
    L.push(`[주문·당일 포폴 극소량] ${name || "성함"} · ${phone || "연락처"}`);
    L.push(`★당일 포폴★ ${wdLabel ? wdLabel + " " : ""}· ${SAME_AT} · ${star(recv.startsWith("택배"), recvName)}`);
    if (recv !== "방문 픽업" && (addr.trim() || addr2.trim())) L.push(`주소: ${[addr.trim(), addr2.trim()].filter(Boolean).join(" ")}`);
    if (recv !== "방문 픽업" && rcv.trim()) L.push(`받는 분: ${rcv.trim()}`);
    const sp: string[] = ["당일 포폴 (극소량) — 11시 전 접수 기준"];
    if (recv.startsWith("택배")) sp.push("📦★택배 발송★ — 당일 출고 어려울 수 있음");
    if (size === "별사이즈") sp.push(`★별사이즈 ${starW}×${starH}mm (가로×세로)`);
    if (kind === "spring" && full) sp.push("★스프링 모조 100g (풀페이지)");
    if (kind === "perfect" && cover === "양면") sp.push("★무선 표지 양면");
    if (kind !== "spring") if (changed) sp.push(`★내지 종이 변경: ${paper}`);
    if (kind !== "saddle" && side === "단면") sp.push("★내지 단면");
    if (kind === "perfect" && pages >= over2From(side)) sp.push(`★${pages}쪽 (${over2From(side)}쪽 이상)`);
    else if (kind !== "saddle" && pages >= overFrom(side)) sp.push(`${pages}쪽 (${overFrom(side)}쪽 이상)`);
    if (kind === "saddle" && pages > SADDLE_SPLIT) sp.push(`중철 ${SADDLE_SPLIT}쪽 초과 (${pages}쪽)`);
    if (inCover) sp.push(`★표지가 내지 파일에 포함 (1p 앞표지 · ${inCover}p 뒤표지, 내지는 2~${inCover - 1}p)`);
    check?.forEach((x) => sp.push(`파일 검사: ${x}`));
    if (memo.trim()) sp.push(`요청: ${memo.trim()}`);
    L.push("", "⚠️ 특이사항");
    sp.forEach((x) => L.push(`· ${x}`));
    const kn = KINDS.find((k) => k.id === kind)!.name;
    L.push("", "━━━━━━━━━━", `${kn} (포폴 극소량)`);
    L.push(`크기 : ${size === "별사이즈" ? `★별사이즈 ${starW}×${starH}mm` : `${size} (${SIZE_MM[size]})`}`);
    const paperTxt = star(kind === "spring" ? full : changed, paper);
    if (kind === "perfect") {
      L.push(`내지 : ${paperTxt} · ${star(side === "단면", side)} · ${color}`, `표지 : 스노우지 250g · ${cover === "양면" ? "★양면" : "단면"} · 무광코팅`, `페이지 : ${pages}p`);
      L.push(inCover ? "파일 : 표지 · 내지 PDF 하나 (내지 첫 쪽은 표지 넘겼을 때 오른쪽부터)" : "파일 : 표지 따로 · 내지 따로 (내지 1쪽은 표지 넘겼을 때 오른쪽부터)");
    } else if (kind === "saddle") {
      L.push(`용지 : ${paperTxt} (표지·내지 같은 종이) · ${color}`, `페이지 : ${pages}p (표지 포함)`);
      L.push("파일 : 1p부터 순서대로 PDF 하나");
    } else {
      L.push(`내지 : ${paperTxt === "복사용지 80g" ? "복사용지 80g" : paperTxt} (표지·내지 같음) · ${star(side === "단면", side)} · ${color}`, `페이지 : ${pages}p (표지 포함)`);
    }
    L.push(`권수 : ${qty}권`);
    if (recv.startsWith("택배")) L.push(`택배비 : ${won(PARCEL_FEE)} 포함`);
    L.push(`금액 : ${won(price.total)} (현금가 기준 · 카드결제 시 부가세 10% 별도)`);
    return L.join("\n");
  }, [check, inCover, cover, name, phone, recv, addr, addr2, rcv, size, starW, starH, kind, full, paper, pages, qty, color, side, memo, price.total, wdLabel]);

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
  const bad = errs.length > 0;
  const phoneBad = !!phone.trim() && !phoneOk(phone);
  const missing = !name.trim() || !phoneOk(phone);
  const noAddr = recv !== "방문 픽업" && !addr.trim();
  const needInfo = missing || noAddr;

  return (
    <>
      <section className="sp-hero od-hero mi-hero">
        <div className="wrap">
          <div className="sp-hero-copy">
            <nav className="sp-crumb" aria-label="현재 위치">
              <a href="/">다인인쇄소</a>
              <span aria-hidden="true">/</span>
              <span aria-current="page">포폴 극소량</span>
            </nav>
            <h1 className="serif">
              급한 포트폴리오,
              <br />
              <strong>당일 포폴 1~4권</strong>
            </h1>
            <p className="sp-lead">포트폴리오 · 졸업작품처럼 무선 · 중철 · 스프링 책을 1권부터 4권까지만 급하게 만들고 싶은 분을 위한 당일 인쇄 코너예요. 고르면 금액이 바로 계산되고 카톡 주문 글이 만들어집니다.</p>
            <Intake onFiles={(f) => (setPvFiles(f), setPv(true))} />
          </div>
        </div>
      </section>

      <section className="sp-sec od">
        <div className="wrap od-grid">
          <div className="od-form">
            {back && <DraftNote onReset={() => (dropDraft(DRAFT), (location.href = "/portfolio/"))} />}
            <div className="od-card mi-rule">
              <div className="od-card-h">
                <h2>당일 포폴 안내</h2>
              </div>
              <ul>
                <li>당일 인쇄 기준이에요. <b>평일 11시 전</b>에 파일을 주셔야 해요.</li>
                <li>파일(데이터)이 잘 안 되어 있으면 당일이 어려워요.</li>
                <li>택배는 당일 출고가 어려울 수 있어요. 당일 받으시려면 방문 픽업이나 퀵을 권해요.</li>
                <li><b>11시 이후</b>에는 상담 인력도 작업 중이라 연락을 늦게 확인할 수 있어요. 그래도 먼저 연락 주세요. 될 수도 있어요.</li>
                <li>1권 · 2권처럼 아주 적은 수량은 특히 어려울 수 있어요. 가게 사정에 따라 가능해요.</li>
              </ul>
              {wday.shifted && wdLabel && <p className="od-warn od-warn-box">지금은 영업시간이 끝났어요. 지금 주문하시면 다음 영업일 {wdLabel} 당일 작업으로 접수돼요.</p>}
              {late && <p className="od-warn od-warn-box">지금은 11시가 지났어요. 원래 11시까지 접수지만 여유가 있으면 가능해요. 11시 이후에는 상담이 어려울 수 있지만 그래도 먼저 연락 주세요. 택배는 고를 수 없어요(방문 픽업·퀵만).</p>}
            </div>
            <div className="od-card">
              <div className="od-card-h">
                <h2>어떤 책이에요?</h2>
              </div>
              <div className="od-field">
                <span className="od-lab">제본</span>
                <PicRow label="제본" value={kind} onPick={(k) => pickKind(k as Kind)} items={KINDS.map((k) => ({ key: k.id, label: k.name, sub: pfOn && k.id === "perfect" ? "점검 중" : k.sub, art: PICS["p:" + k.id], off: pfOn && k.id === "perfect" }))} />
                {pfOn && <p className="od-warn od-warn-box">{PF_NOTE} 스프링 · 중철은 그대로 주문하실 수 있어요.</p>}
              </div>
              <PvCard item={kind} fill done={check ? { name: doneF.name, pic: doneF.pic, notes: check } : undefined} onOpen={() => setPv(true)} />
              {kind !== "spring" && (
                <p className="od-note">
                  {kind === "perfect" ? "무선은 표지 파일과 내지 파일을 따로 주세요. 표지는 단면이 기본이고, 내지 1쪽은 표지를 넘겼을 때 오른쪽부터 시작해요." : "중철은 1쪽부터 쭉 순서대로, PDF 하나로 주세요."}
                </p>
              )}
              <div className="od-field">
                <span className="od-lab">크기</span>
                <PicRow
                  label="크기"
                  value={size}
                  onPick={setSize}
                  items={[...(kind === "spring" ? ["A4"] : SIZES), ...(kind !== "spring" ? ["별사이즈"] : [])].map((o) => ({ key: o, label: o, sub: o === "별사이즈" ? "직접 입력" : SIZE_MM[o], art: artOf("size", o, SIZES) }))}
                />
                {size === "별사이즈" && (
                  <div className="mi-star">
                    <input className="od-in" inputMode="numeric" aria-label="가로 mm" placeholder="가로" value={starW || ""} onChange={(e) => setStarW(Number(e.target.value.replace(/\D/g, "")) || 0)} />
                    <span>×</span>
                    <input className="od-in" inputMode="numeric" aria-label="세로 mm" placeholder="세로" value={starH || ""} onChange={(e) => setStarH(Number(e.target.value.replace(/\D/g, "")) || 0)} />
                    <span>mm</span>
                  </div>
                )}
                {kind === "perfect" && <small className="od-hint">별사이즈는 A4 이하만 가능하고, 좌철(가로형)은 안 돼요.</small>}
                {kind === "saddle" && <small className="od-hint">별사이즈는 펼쳤을 때 A3(420×297mm) 이하만 가능해요.</small>}
              </div>
              <div className="od-field">
                <label className="od-lab" htmlFor="mi-pages">
                  {kind === "perfect" ? "쪽수 (표지 제외)" : "쪽수 (표지 포함)"}
                </label>
                <div className="od-num">
                  <button type="button" aria-label="줄이기" onClick={() => setPg(pages - (kind === "saddle" ? 4 : 1))}>
                    −
                  </button>
                  <input id="mi-pages" inputMode="numeric" value={pages || ""} onChange={(e) => setPg(Number(e.target.value.replace(/\D/g, "")))} />
                  <span>쪽</span>
                  <button type="button" aria-label="늘리기" onClick={() => setPg(pages + (kind === "saddle" ? 4 : 1))}>
                    +
                  </button>
                </div>
                <small className="od-hint">
                  {kind === "saddle" ? `8쪽부터 4의 배수, 최대 ${SADDLE_MAX}쪽` : `최대 ${maxOf(kind, side)}쪽`}
                </small>
              </div>
              <div className="od-field">
                <span className="od-lab">권수</span>
                <PicRow label="권수" value={String(qty)} onPick={(k) => setQty(Number(k))} items={[1, 2, 3, 4].map((n) => ({ key: String(n), label: `${n}권`, sub: won(TOTAL[kind][n - 1] + (kind === "spring" && full ? EXTRA_SPRING_FULL * n : 0)) + " (합계)", art: qtyArt(n) }))} />
              </div>
            </div>

            {kind === "perfect" && (
              <div className="od-card">
                <div className="od-card-h">
                  <h2>표지</h2>
                </div>
                <div className="od-field">
                  <span className="od-lab">표지 종이</span>
                  <PicRow label="표지 종이" value="c" onPick={() => {}} items={[{ key: "c", label: "스노우 250g", sub: "무광코팅 (기본)", art: PICS["무광코팅"] }]} />
                </div>
                <div className="od-field">
                  <span className="od-lab">표지 인쇄 면</span>
                  <Chips label="표지 면" value={cover} onPick={setCover} opts={[{ k: "단면", t: "단면", s: "기본" }, { k: "양면", t: "양면" }]} />
                </div>
              </div>
            )}

            <div className="od-card">
              <div className="od-card-h">
                <h2>종이 · 인쇄</h2>
              </div>
              {kind === "spring" && (
                <div className="od-field">
                  <span className="od-lab">내지 방식</span>
                  <Chips label="스프링 방식" value={full ? "full" : "basic"} onPick={(k) => pickFull(k === "full")} opts={[{ k: "basic", t: "복사용지 80g", s: "기본 · 추가금 없음" }, { k: "full", t: "모조 100g", s: "권당 +3,000원" }]} />
                  <small className="od-hint">스프링은 A4만 가능하고, 표지와 내지 모두 같은 종이로 들어가요. 기본(복사용지)은 전체적으로 흰 여백이 생겨요. 가장자리까지 꽉 찬 풀페이지가 필요하면 모조 100g를 골라 주세요(권당 3,000원 추가).</small>
                </div>
              )}
              {kind !== "spring" && (
                <div className="od-field">
                  <span className="od-lab">{kind === "perfect" ? "내지 종이" : "종이 (표지·내지 같게)"}</span>
                  <PaperSelect base={BASE_PAPER} others={others} value={paper} onPick={setPaper} />
                  {kind === "saddle" && <small className="od-hint">중철은 표지와 내지가 같은 종이예요. {SADDLE_PAPER_LIMIT}쪽을 넘으면 모조 100g · 스노우 100g · 120g만 가능해요.</small>}
                </div>
              )}
              <div className="od-field">
                <span className="od-lab">색</span>
                <PicRow label="색" value={color} onPick={setColor} items={[{ key: "칼라", label: "칼라", art: PICS["칼라"] }, { key: "흑백", label: "흑백", art: PICS["흑백"] }]} />
                <small className="od-hint">칼라 · 흑백 금액은 같아요.</small>
              </div>
              {kind !== "saddle" && (
                <div className="od-field">
                  <span className="od-lab">면</span>
                  <Chips label="면" value={side} onPick={setSide} opts={[{ k: "양면", t: "양면" }, { k: "단면", t: "단면" }]} />
                </div>
              )}
            </div>

            <div className="od-card">
              <div className="od-card-h">
                <h2>받는 분 · 받는 방법</h2>
              </div>
              <div className="od-field">
                <span className="od-lab">받는 방법</span>
                <PicRow big label="받는 방법" value={recv} onPick={setRecv} items={["방문 픽업", "택배 (CJ대한통운)", "퀵 (서울 근교)"].map((o) => ({ key: o, label: PIC_LABEL[o] ?? o, img: RECV_IMG[o], off: late && o.startsWith("택배"), sub: late && o.startsWith("택배") ? "당일 마감" : undefined }))} />
                {recv.startsWith("택배") && (
                  <p className="mi-parcel">
                    <b>택배는 당일 출고가 어려울 수 있어요.</b> 택배비 {won(PARCEL_FEE)}이 더해지고, 발송 후 1~2일(하루 더 걸릴 수 있어요)이라 급하면 <b>퀵</b>을 권해요.
                  </p>
                )}
              </div>
              <p className="od-day">당일 인쇄는 보통 <b>{SAME_AT}</b>에 받으실 수 있어요.</p>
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

          {paste && <PasteDone onClose={() => setPaste(false)} />}
          {ask &&
            typeof document !== "undefined" &&
            createPortal(
              <div className="od-modal" role="dialog" aria-modal="true" aria-label="인쇄 데이터 유의사항" onClick={() => setAsk(false)}>
                <div className="od-modal-in" onClick={(e) => e.stopPropagation()}>
                  <h3>✋ 주문 전 잠깐 !</h3>
                  <p className="od-modal-lead">보내시기 전에 파일을 이렇게 만들어 주셨는지 그림으로 한 번만 확인해 주세요.</p>
                  <FileGuide kind={kind as "perfect" | "spring" | "saddle"} common={false} />
                  <CommonGuide />
                  <section>
                    <h4>{ORDER_INFO.title}</h4>
                    <ul>{ORDER_INFO.items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </section>
                  {PRODUCT_NOTES[kind] && (
                    <section className="od-modal-spring">
                      <h4>{PRODUCT_NOTES[kind].title}</h4>
                      <ul>{PRODUCT_NOTES[kind].items.map((t) => <li key={t}>{t}</li>)}</ul>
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
                    <button type="button" className="btn" onClick={() => setAsk(false)}>돌아가기</button>
                    <button
                      type="button"
                      className="btn btn-accent"
                      onClick={() => {
                        copy("kakao");
                        window.open(CONTACT.kakao, "_blank", "noopener");
                        setAsk(false);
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

          <aside className="od-out own" aria-label="금액과 주문 내용">
            <div className="od-out-in">
              <h2>금액</h2>
              <div className="mi-price">
                <ul>
                  {price.rows.map(([k, n]) => (
                    <li key={k}>
                      <span>{k}</span>
                      <b>{won(n)}</b>
                    </li>
                  ))}
                </ul>
                <p className="mi-total">
                  <span>합계</span>
                  <b>{bad ? "—" : won(price.total)}</b>
                </p>
                <small>
                  <span>현금가 기준이에요.</span>
                  <b>카드결제 시 부가세 10%가 따로 붙어요.</b>
                  <span>최종 금액은 파일을 확인한 뒤 확정돼요.</span>
                </small>
                <QuoteBox
                  name={name}
                  off={bad}
                  memo="당일 인쇄 기준 금액입니다."
                  items={[
                    { name: `${KINDS.find((k) => k.id === kind)!.name} 책`, spec: `${size === "별사이즈" ? `${starW}×${starH}mm` : `${size} (${SIZE_MM[size]})`} / ${paper} · ${kind === "saddle" ? "양면" : side} · ${color}${kind === "perfect" ? ` / 표지 스노우지 250g ${cover} 무광코팅` : ""}`, page: String(pages), qty: `${qty}권`, amount: price.total - (recv.startsWith("택배") ? PARCEL_FEE : 0) },
                    ...(recv.startsWith("택배") ? [{ name: "택배비", spec: "", qty: "1", amount: PARCEL_FEE }] : []),
                  ]}
                />
              </div>
              {errs.map((e) => (
                <p className="od-warn od-warn-box" key={e}>
                  {e}
                </p>
              ))}
              <h2 className="mi-h2">주문 내용</h2>
              <pre className="od-text" onCopy={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>{text}</pre>
              {missing && <p className="od-warn od-warn-box">{!name.trim() ? "성함을 적어 주세요." : phoneBad ? "연락처는 010으로 시작하는 휴대폰 번호 11자리를 적어 주세요. (예: 010-1234-5678)" : "연락처를 적어 주세요. (010으로 시작하는 11자리)"}</p>}
              {!missing && noAddr && <p className="od-warn od-warn-box">{recv.startsWith("택배") ? "택배" : "퀵"}는 받으실 주소가 필요해요. 위에서 '주소 찾기'로 주소를 골라 주세요.</p>}
              {!check && (
                <button type="button" className="od-pv" onClick={() => setPv(true)}>
                  <b>아직 파일을 검사하지 않았어요</b>
                  <span>눌러서 완성된 모습을 먼저 확인해 보세요. 안 하셔도 주문은 됩니다.</span>
                </button>
              )}
              {pv && <PvModal item={kind} qty={pvFiles ? undefined : qty} files={pvFiles} onClose={() => (setPv(false), setPvFiles(undefined))} onDone={(r) => (toMini(r) ? fromCheck(r) : handOver(r, "/order/?check=1"))} />}
              <div className="od-send">
                <button type="button" className="btn btn-kakao" disabled={bad || needInfo} onClick={() => setAsk(true)}>
                  <Ico k="talk" /> {copied === "kakao" ? "복사됨 · 채팅창에 붙여넣기" : "카톡으로 보내기"}
                </button>
              </div>
              <ul className="od-tips">
                <li>
                  <b>카톡</b>은 내용이 복사된 채로 상담창이 열려요. 채팅창에 붙여넣고, PDF 파일도 같은 채팅창에 함께 보내 주세요.
                </li>
                <li>1~4권 소량만 받는 코너예요. 5권 이상은 <a href="/order/">주문서</a>로 주문해 주세요.</li>
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
