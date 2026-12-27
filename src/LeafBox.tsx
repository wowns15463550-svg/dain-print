// 리플렛 금액 바로 보기 (전단지 · 리플렛 안내 페이지). 인쇄 · 접지 · 재단을 더한 총액만 보여줌
import { useState } from "react";
import { LEAF_FOLDS, LEAF_MAX, LEAF_PAPERS, foldedText, leafPrice, openSize } from "./leaflet-price";
import { won } from "./order-price";
import { STAR, sizeMM, starCheck } from "./order-options";

const SIZES = ["A3", "A4", "A5", "A6", "B4", "B5", "B6", STAR];
const QTYS = [50, 100, 200, 300, 500, 1000];

function Pick({ label, opts, v, on }: { label: string; opts: string[]; v: string; on: (x: string) => void }) {
  return (
    <div className="lfb-f">
      <span>{label}</span>
      <div className="od-chips" role="radiogroup" aria-label={label}>
        {opts.map((o) => (
          <button type="button" key={o} role="radio" aria-checked={v === o} className={v === o ? "on" : undefined} onClick={() => on(o)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function LeafBox() {
  const [size, setSize] = useState("A4");
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const [fold, setFold] = useState("3단 접지");
  const [paper, setPaper] = useState("스노우지 200g");
  const [side, setSide] = useState("양면");
  const [qtyT, setQty] = useState("100");
  const qty = Math.max(1, Number(qtyT) || 1);
  const v = { size, size_w: w, size_h: h };
  const chk = starCheck("sheet", v);
  const typed = !!Number(w) && !!Number(h);
  const price = (q: number, rush = false) => (chk.ok ? leafPrice({ size, w: Number(w), h: Number(h), paper, side, fold, qty: q }, rush) : { amount: null, note: chk.msg });
  const now = price(qty);
  const open = openSize(v);
  const folded = foldedText(open, fold);
  const rows = [...new Set([...QTYS, ...(qty <= LEAF_MAX ? [qty] : [])])].sort((a, b) => a - b);
  const q = new URLSearchParams({ item: "sheet", size, fold, paper, side, qty: String(qty), ...(size === STAR ? { w, h } : {}) });
  const digits = (x: string, n: number) => x.replace(/\D/g, "").slice(0, n);
  return (
    <div className="lfb">
      <div className="lfb-in">
        <Pick label="펼쳤을 때 크기" opts={SIZES} v={size} on={setSize} />
        {size === STAR && (
          <div className="lfb-star">
            <label>가로 <input inputMode="numeric" value={w} onChange={(e) => setW(digits(e.target.value, 3))} aria-label="펼친 가로 mm" /> mm</label>
            <b>×</b>
            <label>세로 <input inputMode="numeric" value={h} onChange={(e) => setH(digits(e.target.value, 3))} aria-label="펼친 세로 mm" /> mm</label>
          </div>
        )}
        <Pick label="접지" opts={LEAF_FOLDS} v={fold} on={setFold} />
        <Pick label="용지" opts={LEAF_PAPERS} v={paper} on={setPaper} />
        <Pick label="인쇄" opts={["단면", "양면"]} v={side} on={setSide} />
        <div className="lfb-f">
          <span>수량</span>
          <label className="lfb-q"><input inputMode="numeric" value={qtyT} onChange={(e) => setQty(digits(e.target.value, 5))} onBlur={() => setQty(String(qty))} aria-label="수량" /> 장</label>
        </div>
      </div>
      <div className="lfb-out" aria-live="polite">
        {open && folded && chk.ok && (
          <p className="lfb-size">펼치면 <b>{open[0]}×{open[1]}mm</b>, 접으면 <b>{folded}mm</b></p>
        )}
        {now.amount !== null ? (
          <>
            <dl>
              <div><dt>일반 인쇄</dt><dd>{won(now.amount)}</dd></div>
              <div className="rush"><dt>당일 인쇄</dt><dd>{won(price(qty, true).amount!)}</dd></div>
            </dl>
            <p className="lfb-inc">{side} {paper} {qty.toLocaleString()}장, 인쇄 · 접지 · 재단을 모두 더한 금액이에요.</p>
            <table>
              <thead><tr><th>수량</th><th>일반</th><th>당일</th></tr></thead>
              <tbody>
                {rows.map((n) => {
                  const a = price(n).amount!;
                  return <tr key={n} className={n === qty ? "on" : undefined}><td>{n.toLocaleString()}장</td><td>{won(a)}</td><td>{won(price(n, true).amount!)}</td></tr>;
                })}
              </tbody>
            </table>
          </>
        ) : (
          <p className="lfb-no">{size === STAR && !typed ? "가로와 세로를 적으시면 금액이 나와요." : now.note}</p>
        )}
        <a className="btn btn-accent" href={`/order/?${q}`}>이대로 주문하기</a>
      </div>
    </div>
  );
}
