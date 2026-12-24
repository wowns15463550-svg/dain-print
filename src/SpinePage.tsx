// 책등(세네카) 계산기 (/spine/)
import { useEffect, useState } from "react";
import { Arrow } from "./App";
import { Shell } from "./ServicePage";
import { Drop } from "./book/Drop";
import { FileError, openFiles } from "./book/source";
import { PAPER_OF, SIZES, baseSize, coverFile, spineOf, paperName, guessTh, trimOf } from "./book/checks";

const SZ = ["A4", "A5", "B5", "B6"];
const KINDS: [string, string][] = [["모조지", "글 위주 책"], ["미색모조지", "눈이 편한 책"], ["스노우지", "사진 많은 책"], ["랑데뷰", "작품집"]];
const LIST = PAPER_OF.perfect;
const of = (k: string) => LIST.filter((x) => x.startsWith(k + " "));
const r1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const mm = (n: number) => (Number.isInteger(n) ? String(n) : r1(n));

function SpineView() {
  const [paper, setPaper] = useState("모조지 100g");
  const [pages, setPages] = useState("200");
  const [one, setOne] = useState(false);
  const [size, setSize] = useState("A4");
  const [land, setLand] = useState(false);
  // 내지 파일을 넣으면 쪽수와 크기는 파일에서 읽음
  const [file, setFile] = useState<{ name: string; n: number; W: number; H: number; size: string } | null>(null);
  const [withCover, setWithCover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const p = Number(q.get("p"));
    if (p > 0) setPages(String(Math.min(2000, Math.round(p))));
    const k = q.get("paper");
    if (k && LIST.includes(k)) setPaper(k);
    if (q.get("side") === "one") setOne(true);
    const s = q.get("size");
    if (s && SZ.includes(s)) setSize(s);
  }, []);
  const load = async (fs: File[]) => {
    if (!fs.length) return;
    setBusy(true);
    setErr("");
    try {
      const src = await openFiles(fs);
      // 두 쪽이 붙은 파일은 두 배로 셈
      const sp = src.spread?.sure ? src.spread : null;
      const z = sp ? sp.half : baseSize(src);
      const t = trimOf(z.w, z.h, "auto", src.kind === "img", SZ, sp ? undefined : src.mark);
      setFile({ name: src.name, n: src.n * (sp ? 2 : 1), W: Math.round(t.W), H: Math.round(t.H), size: t.name });
      setWithCover(false);
      src.close();
    } catch (e) {
      setFile(null);
      setErr(e instanceof FileError ? e.message : "파일을 열지 못했어요. 아래에 쪽수를 직접 적어 주세요.");
    }
    setBusy(false);
  };
  const kind = KINDS.find(([k]) => paper.startsWith(k + " "))![0];
  const n = file ? Math.max(0, file.n - (withCover ? 2 : 0)) : Math.max(0, Math.min(2000, Math.floor(Number(pages) || 0)));
  const sheets = one ? n : Math.ceil(n / 2);
  const T = spineOf(sheets, paper);
  const [a, b] = SIZES[size];
  const [W, H] = file ? [file.W, file.H] : land ? [b, a] : [a, b];
  // 가로형 A4 · B5 는 위로 넘기는 책이라 책등이 긴 변(위)에 있음
  const topBind = W > H && W > 213;
  const w = topBind ? H : W; // 책등에서 바깥쪽까지
  const h = topBind ? W : H; // 책등 길이
  const [FX, FY] = coverFile(W, H, T, topBind);
  const sizeName = file ? file.size || `${W}×${H}mm` : size;
  const FH = h + 6;
  const copy = async () => {
    const t = `책등 ${r1(T)}mm (${paperName(paper)}, ${n}쪽 ${one ? "단면" : "양면"})\n표지 파일 크기 ${mm(FX)}×${mm(FY)}mm (사방 재단 여백 3mm 포함, ${sizeName}${W > H ? " 가로형" : ""})`;
    try {
      await navigator.clipboard.writeText(t);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };
  // 그림: 표지를 펼친 모습 (상철은 세로로)
  const pad = 26;
  const sw = Math.max(T, 0.8);
  const X = [3, 3 + w, 3 + w + sw, 3 + 2 * w + sw];
  const tot = 2 * w + sw + 6;
  const vb = topBind ? [-pad, -pad, FH + 2 * pad, tot + 2 * pad] : [-pad, -pad, tot + 2 * pad, FH + 2 * pad];
  const R = (x: number, y: number, ww: number, hh: number) => (topBind ? { x: y, y: x, width: hh, height: ww } : { x, y, width: ww, height: hh });
  const C = (x: number, y: number) => (topBind ? { x: y, y: x } : { x, y });
  const fs = tot / 34;
  return (
    <>
      <section className="sp-hero pv-hero">
        <div className="wrap">
          <nav className="sp-crumb" aria-label="현재 위치">
            <a href="/">다인인쇄소</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">책등 계산기</span>
          </nav>
          <h1 className="serif">책등(세네카) 두께 계산기</h1>
          <p className="sp-lead">내지 파일을 넣고 종이만 고르세요. 책등이 몇 mm인지, 표지 파일을 몇 mm로 만들면 되는지 바로 나옵니다.</p>
        </div>
      </section>
      <section className="sp-sec sc">
        <div className="wrap sc-grid">
          <div className="sc-form">
            <div className="sc-f">
              <Drop id="sc-file" label="내지 파일" hint="PDF를 넣으면 쪽수와 크기를 알아서 읽어요" src={file} busy={busy} err={err} onFiles={load} onClear={() => setFile(null)} />
              {file ? (
                <>
                  <small>크기 {file.size ? `${file.size} ${W > H ? "가로형" : "세로형"} (${W}×${H}mm)` : `${W}×${H}mm`}</small>
                  <div className="sc-chips" role="group" aria-label="파일에 든 것">
                    <button type="button" aria-pressed={!withCover} onClick={() => setWithCover(false)}>내지만 있어요</button>
                    <button type="button" aria-pressed={withCover} onClick={() => setWithCover(true)}>앞뒤 표지도 있어요</button>
                  </div>
                </>
              ) : (
                <small>파일은 이 기기 안에서만 열려요. 파일이 없으면 아래에 쪽수를 적으셔도 돼요.</small>
              )}
            </div>
            <div className="sc-f" role="group" aria-label="내지 종이">
              <b>내지 종이</b>
              <div className="sc-kinds">
                {KINDS.map(([k, d]) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setPaper(of(k).find((x) => x.endsWith("100g")) || of(k)[1] || of(k)[0])}>
                    {k}
                    <small>{d}</small>
                  </button>
                ))}
              </div>
              <div className="sc-chips">
                {of(kind).map((x) => (
                  <button key={x} type="button" aria-pressed={paper === x} onClick={() => setPaper(x)}>
                    {x.split(" ")[1]}
                  </button>
                ))}
              </div>
            </div>
            <div className="sc-f" role="group" aria-label="인쇄 면">
              <b>인쇄 면</b>
              <div className="sc-chips">
                <button type="button" aria-pressed={!one} onClick={() => setOne(false)}>양면</button>
                <button type="button" aria-pressed={one} onClick={() => setOne(true)}>단면</button>
              </div>
            </div>
            {!file && (
              <>
            <div className="sc-f">
              <label htmlFor="sc-n"><b>내지 쪽수</b></label>
              <div className="sc-num">
                <button type="button" aria-label="10쪽 줄이기" onClick={() => setPages(String(Math.max(2, n - 10)))}>−</button>
                <input id="sc-n" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, "").slice(0, 4))} />
                <span>쪽</span>
                <button type="button" aria-label="10쪽 늘리기" onClick={() => setPages(String(Math.min(2000, n + 10)))}>+</button>
              </div>
              <small>표지는 빼고 내지만 세어 주세요. PDF 쪽수를 그대로 적으시면 돼요.</small>
            </div>
            <div className="sc-f" role="group" aria-label="책 크기">
              <b>책 크기</b>
              <div className="sc-chips">
                {SZ.map((s) => <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}>{s}</button>)}
              </div>
              <div className="sc-chips">
                <button type="button" aria-pressed={!land} onClick={() => setLand(false)}>세로형</button>
                <button type="button" aria-pressed={land} onClick={() => setLand(true)}>가로형</button>
              </div>
            </div>
              </>
            )}
          </div>
          <div className="sc-out">
            <div className="sc-top" aria-live="polite">
              <div>
                <span>책등 두께</span>
                <strong>{r1(T)}<i>mm</i></strong>
                <small>내지 {n}쪽 {one ? "단면" : "양면"} · 종이 {sheets}장{guessTh(paper) ? " · 어림값" : ""}</small>
              </div>
              <div>
                <span>표지 파일 크기</span>
                <strong className="s">{mm(FX)}×{mm(FY)}<i>mm</i></strong>
                <small>사방 재단 여백 3mm 포함</small>
              </div>
            </div>
            <svg className={topBind ? "tall" : ""} viewBox={vb.join(" ")} role="img" aria-label={`뒤표지 ${w}mm, 책등 ${r1(T)}mm, 앞표지 ${w}mm를 이은 표지 그림`}>
              <rect {...R(0, 0, tot, FH)} className="bleed" />
              <rect {...R(X[0], 3, w, h)} className="cv" />
              <rect {...R(X[2], 3, w, h)} className="cv" />
              <rect {...R(X[1], 3, sw, h)} className="sp" />
              {[X[1], X[2]].map((x) => <line key={x} className="ln" {...(topBind ? { x1: -4, x2: FH + 4, y1: x, y2: x } : { x1: x, x2: x, y1: -4, y2: FH + 4 })} strokeWidth={tot / 700} strokeDasharray={`${tot / 90} ${tot / 160}`} />)}
              <g fontSize={fs * 1.25} className="t">
                <text {...C(X[0] + w / 2, 3 + h / 2)}>뒤표지</text>
                <text {...C(X[2] + w / 2, 3 + h / 2)}>앞표지</text>
              </g>
              <g fontSize={fs} className="m">
                <text {...(topBind ? { x: 3 + h / 2, y: X[0] + w / 2 + fs * 1.6 } : { x: X[0] + w / 2, y: 3 + h / 2 + fs * 1.6 })}>{W}×{H}mm</text>
                <text {...(topBind ? { x: 3 + h / 2, y: X[2] + w / 2 + fs * 1.6 } : { x: X[2] + w / 2, y: 3 + h / 2 + fs * 1.6 })}>{W}×{H}mm</text>
                <text className="k" {...(topBind ? { x: FH + 5, y: X[1] + sw / 2 + fs * 0.35, style: { textAnchor: "start" as const } } : { x: X[1] + sw / 2, y: -8 })}>{topBind ? r1(T) : `책등 ${r1(T)}mm`}</text>
              </g>
            </svg>
            <p className="sc-tip">{topBind ? <>위로 넘기는 책(상철)이에요. 위에서부터 <b>뒤표지(거꾸로) · 책등 · 앞표지</b></> : <>왼쪽부터 <b>뒤표지 · 책등 · 앞표지</b></>} 순서로 이어서 한 장으로 만들어 주세요.{T < 5 && T > 0 ? " 책등이 얇아서 글자는 넣지 않는 편이 안전해요." : ""}</p>
            <p className="sc-tip">표지를 앞면 한 장만 주셔도 괜찮아요. 책등과 뒤표지는 앞표지와 비슷한 색으로 채워 드려요.</p>
            <div className="sc-btn">
              <button type="button" className="sc-copy" onClick={copy} disabled={!n}>{copied ? "복사했어요" : "계산 결과 복사"}</button>
              <a className="btn btn-accent" href="/preview/?item=perfect">파일 넣고 책으로 보기 <Arrow /></a>
            </div>
            <p className="pv-note">종이 두께로 계산한 값이라 실제 책과 조금 다를 수 있어요. {paper === "모조지 100g" ? "" : "가장 정확한 기준은 모조지 100g이고, 다른 종이는 참고값이에요. "}책등에 글자를 넣으실 때는 양쪽을 1mm 이상 비워 주세요.</p>
          </div>
        </div>
      </section>
    </>
  );
}
export function SpineRoot() {
  return (
    <Shell>
      <SpineView />
    </Shell>
  );
}
