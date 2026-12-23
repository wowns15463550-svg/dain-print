// 주문서 안에서 여는 파일 검사 창 (/preview/ 를 그대로 끼워 넣고, 결과만 받아 옴)
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { CheckResult } from "./PreviewPage";

export default function PvModal({ item, onDone, onClose }: { item: string; onDone: (r: CheckResult) => void; onClose: () => void }) {
  useEffect(() => {
    const m = (e: MessageEvent) => {
      if (e.origin === location.origin && e.data?.dainCheck) onDone(e.data.dainCheck);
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
          <b>파일 검사 · 책 미리보기</b>
          <button type="button" onClick={onClose}>닫기 ✕</button>
        </div>
        <iframe src={`/preview/?embed=1&item=${item}`} title="파일 검사" />
      </div>
    </div>,
    document.body,
  );
}
