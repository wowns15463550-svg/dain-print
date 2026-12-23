// 주문서 안에서 여는 파일 검사 창 (/preview/ 를 그대로 끼워 넣고, 결과만 받아 옴)
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { CheckResult } from "./PreviewPage";

export default function PvModal({ item, fold, qty, files, onDone, onClose }: { item: string; fold?: string; qty?: number; /** 큰 칸에 넣은 파일: 품목도 파일을 보고 고름 */ files?: File[]; onDone: (r: CheckResult) => void; onClose: () => void }) {
  const fr = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const m = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      if (e.data?.dainReady && files?.length) fr.current?.contentWindow?.postMessage({ dainFiles: files }, location.origin);
      if (e.data?.dainCheck) onDone(e.data.dainCheck);
    };
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("message", m);
    addEventListener("keydown", k);
    const old = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      removeEventListener("message", m);
      removeEventListener("keydown", k);
      document.documentElement.style.overflow = old;
    };
  }, []);
  return createPortal(
    <div className="pvm" role="dialog" aria-modal="true" aria-label="파일 검사">
      <div className="pvm-in">
        <div className="pvm-hd">
          <b>{files ? "완성된 모습과 금액" : "파일 검사 · 책 미리보기"}</b>
          <button type="button" onClick={onClose}>닫기 ✕</button>
        </div>
        <iframe ref={fr} src={`/preview/?embed=1&item=${item}${files ? "&auto=1" : ""}${qty ? `&qty=${qty}` : ""}${fold ? `&fold=${encodeURIComponent(fold)}` : ""}`} title="파일 검사" />
      </div>
    </div>,
    document.body,
  );
}

// 검사가 끝나면 결과 카드가 보이게
export const showPvc = () => setTimeout(() => document.querySelector(".pvc.ok")?.scrollIntoView({ block: "center" }), 250);

// 품목을 고르면 바로 아래에 보이는 큰 안내 카드
export function PvCard({ item, fill, done, onOpen }: { item: string; fill?: boolean; done?: { name: string; pic?: string; notes: string[] }; onOpen: () => void }) {
  // 파일 넣는 곳은 맨 위 빨간 박스 하나. 여기는 검사가 끝난 뒤 결과만 보여 줌
  if (done)
    return (
      <div className={"pvc ok" + (done.notes.length ? " warn" : "")}>
        <img src={done.pic || `/assets/pv-ad-${item}.webp`} alt={done.pic ? "내 파일 미리보기" : ""} />
        <div>
          <small>{done.name}</small>
          <b>{done.notes.length ? `확인할 곳이 ${done.notes.length}가지 있어요` : "파일 검사를 통과했어요"}</b>
          {done.notes.length > 0 && (
            <ul>
              {done.notes.slice(0, 4).map((n) => (
                <li key={n}>{n}</li>
              ))}
              {done.notes.length > 4 && <li>외 {done.notes.length - 4}가지</li>}
            </ul>
          )}
          <p>{fill ? (item === "card" ? "크기 · 용지 · 면 · 종류 수를" : "크기와 쪽수를") + " 아래에 채워 두었으니 맞는지 봐 주세요. " : ""}<strong>파일은 카톡 채팅창에 따로 보내 주셔야 해요.</strong></p>
          <button type="button" onClick={onOpen}>다시 검사하기</button>
        </div>
      </div>
    );
  return null;
}
