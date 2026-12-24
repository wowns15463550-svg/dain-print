// 파일 검사: 넘기는 영상 저장 창
import { useEffect, useRef, useState } from "react";
import type { Film, FilmText, Look, Shape } from "./book/film";
import type { View3D } from "./book/view3d";

const SHAPES: [Shape, string, string][] = [["tall", "세로", "릴스 · 쇼츠"], ["square", "정사각", "피드 · 카톡"], ["wide", "가로", "컴퓨터 · 유튜브"]];

const LOOKS: [Look, string][] = [["plain", "글자만"], ["card", "하얀 카드"], ["navy", "남색 카드"], ["ticket", "작업표"]];
const lastLook = (): Look => {
  try {
    const x = localStorage.getItem("dain-film-look2") as Look;
    if (LOOKS.some(([k]) => k === x)) return x;
  } catch {}
  return "plain";
};

export function FilmBox({ view, text, name, onClose, onRun }: { view: () => View3D | null; text: FilmText; /** 저장할 파일 이름 (확장자 빼고) */ name: string; onClose: () => void; onRun: (on: boolean) => void }) {
  const [shape, setShape] = useState<Shape>("tall");
  const [sound, setSound] = useState(true);
  const [spec, setSpec] = useState(true);
  const [look, setLook] = useState<Look>(lastLook);
  const pickLook = (x: Look) => {
    setLook(x);
    try {
      localStorage.setItem("dain-film-look2", x); // 다음에도 같은 모양
    } catch {}
  };
  const [k, setK] = useState<number | null>(null);
  const [out, setOut] = useState<(Film & { url: string }) | null>(null);
  const [err, setErr] = useState("");
  const halt = useRef(false);
  const url = useRef("");
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
    halt.current = true;
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);
  const drop = () => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
    setOut(null);
  };
  const make = async () => {
    const v = view();
    if (!v) return;
    setErr("");
    drop();
    halt.current = false;
    setK(0);
    onRun(true);
    let lock: any = null;
    try {
      lock = await (navigator as any).wakeLock?.request("screen").catch(() => null); // 휴대폰 화면이 꺼지면 멈춰서
      const { canFilm, makeFilm } = await import("./book/film");
      if (!canFilm()) throw new Error("no encoder");
      let shown = 0;
      const f = await makeFilm(v, shape, sound, spec ? { ...text, look } : null, (x) => {
        const p = Math.round(x * 100);
        if (p !== shown) setK((shown = p) / 100);
      }, () => halt.current);
      if (f && !halt.current) {
        url.current = URL.createObjectURL(f.blob);
        setOut({ ...f, url: url.current });
      }
    } catch {
      if (alive.current) setErr("이 브라우저에서는 영상을 만들 수 없어요. 크롬이나 사파리에서 열어 주세요.");
    }
    lock?.release?.().catch?.(() => {});
    if (!alive.current) return; // 만드는 중에 파일이나 품목을 바꿨음
    setK(null);
    onRun(false);
  };
  const file = () => new File([out!.blob], `${name}.mp4`, { type: "video/mp4" });
  const canShare = !!out && typeof navigator.canShare === "function" && matchMedia("(pointer: coarse)").matches && navigator.canShare({ files: [file()] });
  if (k !== null)
    return (
      <div className="pv-film run" role="status">
        <b>영상을 만들고 있어요 {Math.round(k * 100)}%</b>
        <span className="pv-fbar"><i style={{ width: `${k * 100}%` }} /></span>
        <button type="button" onClick={() => (halt.current = true)}>그만두기</button>
      </div>
    );
  return (
    <div className="pv-film" role="dialog" aria-label="넘기는 영상 저장">
      <button type="button" className="x" aria-label="닫기" onClick={onClose}>✕</button>
      <b>{out ? "영상이 다 됐어요" : "넘기는 영상 저장"}</b>
      {out ? (
        <>
          <video controlsList="nodownload" src={out.url} controls autoPlay muted loop playsInline style={{ aspectRatio: `${out.w}/${out.h}` }} />
          <small>
            {Math.round(out.sec)}초 · {(out.blob.size / 1048576).toFixed(1)}MB{sound && !out.sound ? " · 이 브라우저는 소리를 넣지 못해 소리 없이 만들었어요" : ""}
            {!out.wide ? " · 일부 앱에서 안 열릴 수 있어요. 크롬에서 만들면 어디서나 열려요" : ""}
          </small>
          <div className="go">
            <a className="hot" href={out.url} download={`${name}.mp4`}>저장하기</a>
            {canShare && <button type="button" onClick={() => navigator.share({ files: [file()] }).catch(() => {})}>공유하기</button>}
            <button type="button" onClick={drop}>다시 만들기</button>
          </div>
        </>
      ) : (
        <>
          <div className="sh" role="radiogroup" aria-label="화면 모양">
            {SHAPES.map(([id, n, d]) => (
              <button key={id} type="button" role="radio" aria-checked={shape === id} onClick={() => setShape(id)}>
                <i className={id} />
                {n}
                <small>{d}</small>
              </button>
            ))}
          </div>
          <label>
            <input type="checkbox" checked={spec} onChange={(e) => setSpec(e.target.checked)} /> 크기 · 종이 · 코팅 사양 넣기
          </label>
          {spec && (
            <div className="lk" role="radiogroup" aria-label="사양 글자 모양">
              {LOOKS.map(([id, n]) => (
                <button key={id} type="button" role="radio" aria-checked={look === id} onClick={() => pickLook(id)}>
                  <img src={`/assets/pv-film-${id}.webp`} alt="" width={120} height={120} />
                  {n}
                </button>
              ))}
            </div>
          )}
          <label>
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> 넘기는 소리 넣기
          </label>
          {err && <p role="alert">{err}</p>}
          <button type="button" className="hot" onClick={make}>영상 만들기</button>
          <small>{text.folds ? "접히는 자리를" : text.loose ? "앞뒤 모습을" : "쪽 순서와 왼쪽 · 오른쪽을"} 확인하는 참고용이에요. 실제 인쇄물과 색 · 질감은 다를 수 있어요. 영상도 이 기기 안에서만 만들어져요.</small>
        </>
      )}
    </div>
  );
}
