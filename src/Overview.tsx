// 전체 보기: 펼침면을 한눈에. 고칠 곳이 있는 쪽에는 표시가 붙음
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Src } from "./book/source";
import type { Box } from "./book/checks";
import { toned, type Tone } from "./book/print";

export type Side = { src: Src; page: number; crop: Box; lv?: "bad" | "warn"; why?: string } | null;
export type Spread = { i: number; name: string; sides: Side[] };

function Mini({ s, ar, tone, root }: { s: Side; ar: number; tone: Tone; root: React.RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x = 0, y = 0, w = 0, h = 0 } = s?.crop || {};
  useEffect(() => {
    const c = ref.current;
    if (!s || !c) return;
    let off = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      try {
        const z = s.src.size(s.page);
        const k = 300 / Math.max(w, h); // px / mm
        const im = await s.src.draw(s.page, k * Math.max(z.w, z.h));
        if (off) return;
        const f = im.width / z.w;
        let t = document.createElement("canvas");
        t.width = Math.round(w * k);
        t.height = Math.round(h * k);
        const g = t.getContext("2d")!;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, t.width, t.height);
        g.drawImage(im, x * f, y * f, w * f, h * f, 0, 0, t.width, t.height);
        if (tone !== "screen" && !(tone === "print" && s.src.color === "cmyk")) t = toned(t, tone);
        c.width = t.width;
        c.height = t.height;
        c.getContext("2d")!.drawImage(t, 0, 0);
      } catch {}
    }, { root: root.current, rootMargin: "300px" });
    io.observe(c);
    return () => {
      off = true;
      io.disconnect();
    };
  }, [s?.src, s?.page, x, y, w, h, tone]);
  return (
    <span className={"pv-mini" + (s ? "" : " none") + (s?.lv ? " " + s.lv : "")} style={{ aspectRatio: String(ar) }}>
      {s && <canvas ref={ref} />}
    </span>
  );
}

export default function Overview({ list, cur, ar, tone, top, onPick, onClose }: { list: Spread[]; cur: number; ar: number; tone: Tone; top?: boolean; onPick: (i: number) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [only, setOnly] = useState(false);
  const flagged = useMemo(() => list.filter((x) => x.sides.some((s) => s?.lv)), [list]);
  const show = only && flagged.length ? flagged : list;
  useEffect(() => {
    const b = box.current?.querySelector<HTMLElement>("[aria-current=true]");
    if (b && box.current) box.current.scrollTop = Math.max(0, b.offsetTop - 80);
    b?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  }, []);
  return (
    <div className="pv-all" role="dialog" aria-label="전체 보기">
      <div className="pv-all-hd">
        <b>전체 보기</b>
        {flagged.length > 0 && (
          <button type="button" aria-pressed={only} onClick={() => setOnly(!only)}>
            표시된 곳만 ({flagged.length})
          </button>
        )}
        <button type="button" className="x" onClick={onClose}>닫기</button>
      </div>
      <div className="pv-all-bd" ref={box}>
        {show.map((x) => {
          const lv = x.sides.some((s) => s?.lv === "bad") ? "bad" : x.sides.some((s) => s?.lv) ? "warn" : "";
          const why = [...new Set(x.sides.map((s) => s?.why).filter(Boolean))].join(", ");
          return (
            <button key={x.i} type="button" className={"pv-sp" + (x.sides.length > 1 ? " two" : "") + (top ? " top" : "")} aria-current={x.i === cur} onClick={() => onPick(x.i)}>
              <span className="pg">{x.sides.map((s, k) => <Mini key={k} s={s} ar={ar} tone={tone} root={box} />)}</span>
              <em>{x.name}</em>
              {lv && <small className={lv}>{why}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
