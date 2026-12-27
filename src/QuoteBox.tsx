// 견적서 받기 (주문서 · 극소량 포폴). 손님 기기 안에서 A4 한 장으로 만들어 PDF · 그림으로 저장
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Paper, PaperItem } from "./paper";

type Tool = { draw: (p: Paper, scale?: number) => Promise<HTMLCanvasElement>; pdf: (p: Paper) => Promise<Blob>; png: (c: HTMLCanvasElement) => Promise<Blob> };
// 견적서 도구와 글꼴은 처음 누를 때만 받음
let tool: Promise<Tool> | null = null;
const load = () =>
  (tool ||= new Promise<Tool>((ok, no) => {
    const j = document.createElement("script");
    j.src = "/paper.js?t=" + Math.floor(Date.now() / 36e5);
    j.onload = () => ok((window as any).dainPaper);
    j.onerror = () => ((tool = null), no(new Error("paper")));
    document.head.appendChild(j);
  }));
const nameOf = (p: Paper) => `견적서${p.to.trim() ? " " + p.to.trim().replace(/[\\/:*?"<>|&#']/g, " ").replace(/\s+/g, " ").trim() : ""} ${p.date.slice(5).replace("-", "")}`;
function saveBlob(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export default function QuoteBox({ items, name, memo, off }: { items: PaperItem[]; name: string; memo?: string; off?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="qb-open" disabled={off} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7" /></svg>
        견적서 받기
      </button>
      {open && <QuoteModal items={items} name={name} memo={memo} onClose={() => setOpen(false)} />}
    </>
  );
}

function QuoteModal({ items, name, memo, onClose }: { items: PaperItem[]; name: string; memo?: string; onClose: () => void }) {
  const [to, setTo] = useState(name.trim());
  const [vat, setVat] = useState(true);
  const [img, setImg] = useState("");
  const [msg, setMsg] = useState("");
  const paper: Paper = { to, date: today(), items, vat, memo, auto: true };
  const key = JSON.stringify(paper);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const cv = await (await load()).draw(paper);
        if (live) setImg(cv.toDataURL("image/png"));
      } catch {
        if (live) setMsg("견적서를 불러오지 못했어요. 인터넷을 확인하고 다시 열어 주세요.");
      }
    }, 200);
    return () => ((live = false), clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  const save = async (pdf: boolean) => {
    try {
      const t = await load();
      saveBlob(pdf ? await t.pdf(paper) : await t.png(await t.draw(paper, 4)), nameOf(paper) + (pdf ? ".pdf" : ".png"));
      setMsg("저장했어요. 파일이 안 보이면 위 그림을 꾹 눌러 저장해 주세요.");
    } catch {
      setMsg("저장이 안 됐어요. 위 그림을 꾹 눌러 저장해 주세요.");
    }
  };
  return createPortal(
    <div className="od-modal" role="dialog" aria-modal="true" aria-label="견적서 받기" onClick={onClose}>
      <div className="od-modal-in qb" onClick={(e) => e.stopPropagation()}>
        <h3>견적서 받기</h3>
        <label className="qb-to">
          <span>받는 곳</span>
          <input className="od-in" value={to} maxLength={40} onChange={(e) => setTo(e.target.value)} placeholder="회사 · 학교 · 이름" />
        </label>
        <div className="od-chips" role="radiogroup" aria-label="부가세">
          <button type="button" role="radio" aria-checked={vat} className={vat ? "on" : undefined} onClick={() => setVat(true)}>부가세 포함</button>
          <button type="button" role="radio" aria-checked={!vat} className={!vat ? "on" : undefined} onClick={() => setVat(false)}>부가세 별도</button>
        </div>
        <div className="qb-img">{img ? <img src={img} alt="견적서 미리보기" /> : <p>만드는 중이에요</p>}</div>
        {msg && <p className="qb-msg" role="status">{msg}</p>}
        <div className="od-modal-btn">
          <button type="button" className="btn" onClick={onClose}>닫기</button>
          <button type="button" className="btn" onClick={() => save(false)}>그림 저장</button>
          <button type="button" className="btn btn-accent" onClick={() => save(true)}>PDF 저장</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
