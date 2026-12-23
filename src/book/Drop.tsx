// 파일 넣는 칸 (파일 검사 · 책등 계산기 공용)
import { useState, type DragEvent, type ReactNode } from "react";
import type { Src } from "./source";

export function Drop({ id, label, hint, src, onFiles, onClear, busy, err, action, children }: { /** 오른쪽 파란 글자 */ action?: string; /** 칸 아래에 붙는 버튼 */ children?: ReactNode; id: string; label: string; hint: string; src: Pick<Src, "name" | "n"> | null; onFiles: (f: File[]) => void; onClear: () => void; busy: boolean; err: string }) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFiles([...e.dataTransfer.files]);
  };
  return (
    <div className={"pv-drop" + (over ? " over" : "") + (src ? " has" : "") + (err ? " err" : "")} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={drop}>
      <input id={id} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.ai,.jpg,.jpeg,.png,.webp" onChange={(e) => (onFiles([...(e.target.files || [])]), (e.target.value = ""))} />
      <label htmlFor={id}>
        <b>{label}</b>
        <span>{busy ? "파일을 여는 중이에요…" : src ? `${src.name} · ${src.n}쪽` : hint}</span>
        <em>{action || (src ? "바꾸기" : "파일 고르기")}</em>
      </label>
      {src && (
        <button type="button" onClick={onClear} aria-label={`${label} 빼기`}>
          ×
        </button>
      )}
      {children}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
