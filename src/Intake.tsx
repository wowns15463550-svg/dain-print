// 주문서 · 극소량 포폴 첫 칸의 작은 빨간 테두리 박스: 파일을 넣으면 모습과 금액이 나옴
import { useState } from "react";
import { OFFICE_MAIN, officeHelp } from "./office";

export default function Intake({ onFiles }: { onFiles: (f: File[]) => void }) {
  const [over, setOver] = useState(false);
  const [help, setHelp] = useState(false);
  const [bad, setBad] = useState<{ app: string; how: string } | null>(null);
  const take = (fs: File[]) => {
    if (!fs.length) return;
    const h = fs.map((f) => officeHelp(f.name)).find(Boolean) || null;
    setBad(h);
    if (!h) onFiles(fs);
  };
  return (
    <div className="ink">
          <div
            className={"ink-drop" + (over ? " over" : "")}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), take([...e.dataTransfer.files]))}
          >
            <input id="ink-f" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.ai,.jpg,.jpeg,.png,.webp,.hwp,.hwpx,.ppt,.pptx,.doc,.docx" onChange={(e) => (take([...(e.target.files || [])]), (e.target.value = ""))} />
            <label htmlFor="ink-f">
              <svg viewBox="0 0 64 64" aria-hidden="true">
                <path className="p" d="M16 6h22l12 12v40H16z" />
                <path d="M38 6v12h12M33 48V28M25 35l8-8 8 8" />
              </svg>
              <b>여기에 파일을 놓거나 눌러서 고르세요</b>
              <span>책은 표지와 내지를 같이 넣으셔도 돼요</span>
              <i>파일 고르기</i>
              <small>PDF · JPG · PNG · AI</small>
            </label>
          </div>
          {bad ? (
            <p className="ink-bad" role="alert">
              <b>{bad.app} 파일은 PDF로 저장해서 넣어 주세요.</b>
              {bad.app}에서 <u>{bad.how}</u>
            </p>
          ) : (
            <div className="ink-help">
              <button type="button" aria-expanded={help} onClick={() => setHelp(!help)}>한글 · 워드 · PPT 파일이라면?</button>
              {help && (
                <ul>
                  {OFFICE_MAIN.map(([a, h]) => (
                    <li key={a}>
                      <b>{a}</b> {h}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p className="ink-safe">넣으면 완성된 모습과 금액을 바로 볼 수 있어요. 파일은 쓰시는 기기 안에서만 열려요.</p>
    </div>
  );
}
