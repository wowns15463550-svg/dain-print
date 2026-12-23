// 주문서 · 극소량 포폴 맨 위: 파일만 넣으면 모습과 금액이 나오는 큰 칸
import { useState } from "react";
import { OFFICE_MAIN, officeHelp } from "./office";
import { miniPrice, won } from "./mini-price";

// 옆에 보이는 예시 (우리 예시 책 40쪽) — 금액은 실제 계산과 같은 함수로
const EX = miniPrice({ kind: "perfect", cover: "단면", size: "A4", starW: 0, starH: 0, pages: 40, qty: 1, paper: "모조 100g", full: false, side: "양면" }).total;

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
    <section className="ink" aria-labelledby="ink-t">
      <div className="wrap ink-in">
        <div className="ink-l">
          <h2 id="ink-t">
            파일만 넣어 주세요.
            <br />
            <em>완성된 모습과 금액</em>이 나와요
          </h2>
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
          <p className="ink-safe">파일은 지금 쓰시는 기기 안에서만 열려요. 어디에도 올라가지 않아요.</p>
        </div>
        <div className="ink-r" aria-label="파일을 넣으면 보이는 예시">
          <span>넣으면 이렇게 나와요</span>
          <img src="/assets/pv-ad-perfect.webp" alt="예시 파일로 만든 책 미리보기" width={640} height={420} />
          <dl>
            <div><dt>크기 · 쪽수</dt><dd>A4 · 40쪽</dd></div>
            <div><dt>제본</dt><dd>무선 · 책등 2.4mm</dd></div>
            <div><dt>파일 상태</dt><dd className="ok">문제없어요</dd></div>
            <div className="won"><dt>1권 금액</dt><dd>{won(EX)}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}
