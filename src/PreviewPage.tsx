// 파일 검사 · 책 미리보기 (/preview/) — 손님 기기 안에서만 파일을 열어 책 모양으로 보여 주고 간단한 실수를 알려 줌
import { FilmBox } from "./FilmBox";
import { handOver, quoteOf, sheetKind, stepOf, toMini } from "./quote";
import { PARCEL_FEE, won } from "./mini-price";
import { SADDLE_CHANGE_MAX } from "./order-options";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Arrow } from "./App";
import { Shell } from "./ServicePage";
import { FileError, openFiles, openSample, type Src } from "./book/source";
import { gather, guessFold, isZ, pageTrims, sideInfo } from "./book/leaf";
import { unfold, type Order } from "./book/impose";
import { toned, type Tone } from "./book/print";
import { panZoom } from "./book/wheel";
import { flipSound, soundOn } from "./book/sound";
import { Drop } from "./book/Drop";
import Overview, { type Side, type Spread } from "./Overview";
import { analyze, dangers, foldLines, judge, PAPERS, PAPER_OF, finOf, canCoat, coverFile, panelsOf, seamsOf, sheetTh, spineOf, paperName, guessTh, trimAt, baseSize, planCover, wrapTrim, SAFE, SIZES, trimOf, type Box, type Issue, type Opts, type PageInfo, type Product, type Trim } from "./book/checks";
import type { Face, Model, Sheet, View3D } from "./book/view3d";

const PRODUCTS: { id: Product; name: string; sub: string; slug: string; sizes: string[] }[] = [
  { id: "perfect", name: "무선제본", sub: "표지 + 내지", slug: "perfect-binding", sizes: ["A4", "A5", "B5", "B6"] },
  { id: "spring", name: "스프링제본", sub: "PDF 하나", slug: "spring-binding", sizes: ["A4"] },
  { id: "saddle", name: "중철제본", sub: "PDF 하나", slug: "saddle-stitch", sizes: ["A4", "A5", "B5", "B6"] },
  { id: "leaflet", name: "리플렛", sub: "접는 선 확인", slug: "leaflet", sizes: ["A4", "A3", "A5", "B4", "B5", "B6"] },
  { id: "sheet", name: "포스터 · 전단지", sub: "재단선 확인", slug: "poster", sizes: ["B2", "A2", "B3", "A3", "A4", "A5", "B4", "B5", "B6", "A6"] },
  { id: "card", name: "명함", sub: "앞 · 뒤 확인", slug: "business-card", sizes: ["명함", "90×45", "90×54", "90×90", "90×127", "90×136"] },
];
const FOLDS = ["3단 접지", "반접지", "3단 병풍", "4단 병풍"];
/** 파일 모양만 보고 가장 그럴듯한 품목을 고름 (손님이 위 탭에서 바꿀 수 있음) */
function guessProduct(s: Src): Product {
  const m = s.mark?.m || 0;
  const z = baseSize(s);
  const [w, h] = [z.w - 2 * m, z.h - 2 * m];
  const [a, b] = [Math.min(w, h), Math.max(w, h)];
  if (s.kind === "img") return s.n >= 8 ? "perfect" : Math.abs(b / a - 1.8) < 0.09 && s.n <= 2 ? "card" : "sheet";
  if (a <= 96 && b <= 142 && s.n % 1 === 0) return "card";
  if (s.spread?.sure && s.n * 2 >= 8) return "saddle";
  if (s.n <= 2) return s.n === 2 && w > h && b > 200 && b < 450 && a < 305 ? "leaflet" : "sheet";
  if (s.n <= 8 && guessFold(s) && (w / h < 0.6 || s.n === 4)) return "leaflet";
  if (w > h && b > 240) return "spring"; // 발표 자료 · 가로 보고서
  return s.n < 8 ? "spring" : "perfect";
}
const DEF: Opts = { size: "auto", side: "both", coverSide: "one", paper: "copy", fold: "3단 접지", joined: false, fit: "in", inner: "모조지 100g", coat: false, split: "auto" };
type SlotId = "cover" | "main";
type Ref = { slot: SlotId; page: number } | null;

// ── 한 면 그림 만들기 ──
type FaceOpt = { fin?: string; tone?: Tone; tint?: string; W: number; H: number; spine?: "l" | "r"; margin?: boolean; holes?: boolean; film?: boolean; top?: boolean };
function face(src: Src, i: number, crop: Box, o: FaceOpt): Face {
  const key = [src.id, i, crop.x, crop.y, crop.w, crop.h, JSON.stringify(o)].join("|");
  return {
    key,
    fin: o.fin,
    draw: async (px) => {
      const s = px / Math.max(o.W, o.H); // px / 완성 mm
      const k = o.W / crop.w; // 파일 mm → 완성 mm
      const z = src.size(i);
      const page = await src.draw(i, Math.min(4200, s * k * Math.max(z.w, z.h)));
      const f = page.width / z.w;
      let c = document.createElement("canvas");
      c.width = Math.round(o.W * s);
      c.height = Math.round(o.H * s);
      let g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(page, crop.x * f, crop.y * f, crop.w * f, crop.h * f, 0, 0, c.width, c.height);
      const tone = o.tone === "print" && src.color === "cmyk" ? "screen" : o.tone || "screen";
      if (tone !== "screen") {
        c = toned(c, tone);
        g = c.getContext("2d")!;
      }
      if (o.tint) {
        g.globalCompositeOperation = "multiply";
        g.fillStyle = o.tint;
        g.fillRect(0, 0, c.width, c.height);
        g.globalCompositeOperation = "source-over";
      }
      if (o.margin) {
        g.strokeStyle = "#fff";
        g.lineWidth = 10 * s; // 기본 인쇄는 사방 5mm가 비어서 나옴
        g.strokeRect(0, 0, c.width, c.height);
      }
      if (o.top) {
        const r = document.createElement("canvas");
        r.width = c.height;
        r.height = c.width;
        const q = r.getContext("2d")!;
        q.setTransform(0, -1, 1, 0, 0, c.width);
        q.drawImage(c, 0, 0);
        c = r;
        g = q;
        g.setTransform(1, 0, 0, 1, 0, 0);
      }
      finish(c, g, s, o);
      return c;
    },
  };
}
function finish(c: HTMLCanvasElement, g: CanvasRenderingContext2D, s: number, o: FaceOpt) {
  if (o.film) {
    // PVC 필름을 덮은 모습: 살짝 뿌옇고 비스듬한 빛 한 줄
    const q = g.createLinearGradient(0, 0, c.width, c.height);
    [[0, 0.17], [0.3, 0.2], [0.42, 0.36], [0.54, 0.2], [1, 0.17]].forEach(([k, a]) => q.addColorStop(k, `rgba(244,248,252,${a})`));
    g.fillStyle = q;
    g.fillRect(0, 0, c.width, c.height);
  }
  if (o.spine) {
    const L = o.spine === "l";
    const w = 13 * s;
    const q = L ? g.createLinearGradient(0, 0, w, 0) : g.createLinearGradient(c.width, 0, c.width - w, 0);
    q.addColorStop(0, "rgba(13,21,38,.26)");
    q.addColorStop(0.35, "rgba(13,21,38,.08)");
    q.addColorStop(1, "rgba(13,21,38,0)");
    g.fillStyle = q;
    g.fillRect(L ? 0 : c.width - w, 0, w, c.height);
    if (o.holes) {
      const pitch = 8.47 * s;
      const n = Math.floor((c.height - 10 * s) / pitch);
      const y0 = c.height / 2 - ((n - 1) * pitch) / 2;
      g.fillStyle = "#59606d";
      for (let i = 0; i < n; i++) g.fillRect(L ? 3.2 * s : c.width - 7.2 * s, y0 + i * pitch - 2 * s, 4 * s, 4 * s);
    }
  }
}
function blankFace(key: string, o: FaceOpt, color = o.tint || "#ffffff"): Face {
  if (!o.spine) return { key, color, fin: o.fin };
  return {
    key: "blank|" + key + JSON.stringify(o) + color,
    fin: o.fin,
    draw: async (px) => {
      const s = px / 2 / Math.max(o.W, o.H);
      const c = document.createElement("canvas");
      c.width = Math.round((o.top ? o.H : o.W) * s);
      c.height = Math.round((o.top ? o.W : o.H) * s);
      const g = c.getContext("2d")!;
      g.fillStyle = color;
      g.fillRect(0, 0, c.width, c.height);
      finish(c, g, s, o);
      return c;
    },
  };
}

type Built = { model: Model; f: Ref[]; b: Ref[]; wrap: boolean; /** 책등에 표지 그림이 그대로 들어감 */ art?: boolean };
async function build(product: Product, o: Opts, top: boolean, main: Src, mt: Trim, trims: Trim[], cover: Src | null, ct: Trim | null, tone: Tone, first = 0): Promise<Built> {
  const W = mt.W;
  const H = mt.H;
  const boxOf = (t: Trim): Box => ({ x: t.x, y: t.y, w: t.w, h: t.h });
  const cropM = boxOf(mt);
  const cropAt = (i: number) => boxOf(trims[i] || mt);
  if (product === "card") {
    // 책상 위에서 잘 보이게 2.5배로 키워 놓음 (그림 크기는 실제 mm로 계산)
    const z = 2.5;
    const fo: FaceOpt = { W, H, tone, fin: finOf(o.inner) };
    const back = o.side === "both" && first + 1 < main.n;
    return { model: { kind: "fold", W: W * z, H: H * z, panels: [W * z], inner: face(main, first, cropAt(first), fo), outer: back ? face(main, first + 1, cropAt(first + 1), fo) : { key: "wo", color: "#fff", fin: fo.fin }, type: "", zoom: z }, f: [], b: [], wrap: false };
  }
  if (product === "leaflet" || product === "sheet") {
    const ps = product === "leaflet" ? panelsOf(o.fold, W) : panelsOf("", W);
    const up = product === "sheet" || isZ(o.fold);
    const fo: FaceOpt = { W, H, tone, fin: o.coat && canCoat(o.inner) ? "matte" : finOf(o.inner) };
    return {
      model: {
        kind: "fold", W, H,
        // 안쪽면을 위로 놓고 접음. 낱장과 병풍은 1쪽이 위
        panels: ps.back,
        inner: up ? face(main, 0, cropAt(0), fo) : main.n > 1 ? face(main, 1, cropAt(1), fo) : { key: "wi", color: "#fff" },
        outer: up ? (main.n > 1 && (product !== "sheet" || o.side === "both") ? face(main, 1, cropAt(1), fo) : { key: "wo", color: "#fff" }) : face(main, 0, cropAt(0), fo),
        type: product === "sheet" ? "" : o.fold,
      },
      f: [], b: [], wrap: false,
    };
  }
  const spring = product === "spring";
  const joined = product === "perfect" && !cover && o.joined && main.n >= 3;
  const list: Ref[] = Array.from({ length: main.n }, (_, i) => ({ slot: "main" as const, page: i }));
  let inner = joined ? list.slice(1, -1) : list;
  if (product === "saddle") while (inner.length % 4 || inner.length < 8) inner = [...inner, null];
  const one = o.side === "one" && product !== "saddle";
  const f: Ref[] = [];
  const b: Ref[] = [];
  if (one) inner.forEach((r) => (f.push(r), b.push(null)));
  else for (let i = 0; i < inner.length; i += 2) f.push(inner[i]), b.push(inner[i + 1] ?? null);
  const last = f.length - 1;
  const mk = (r: Ref, right: boolean, i: number): Face => {
    const outer = (right && i === 0) || (!right && i === last);
    const fo: FaceOpt = { W, H, top, tone, tint: product === "perfect" ? PAPERS[o.inner]?.tint : undefined, holes: spring,
      fin: spring ? "mojo" : product === "saddle" && outer && o.coat && canCoat(o.inner) ? "matte" : finOf(o.inner), spine: spring || !outer || product === "perfect" ? (right ? "l" : "r") : undefined, margin: spring && o.paper === "copy" };
    return r ? face(main, r.page, cropAt(r.page), fo) : blankFace("b", fo);
  };
  const sheets: Sheet[] = f.map((r, i) => ({ f: mk(r, true, i), b: mk(b[i], false, i), th: spring ? 0.118 : sheetTh(o.inner) }));
  if (spring && sheets.length) {
    // 앞뒤 무광 반투명 PVC 필름
    const fo = (right: boolean): FaceOpt => ({ W, H, top, tone, fin: "snow", holes: true, film: true, spine: right ? "l" : "r", margin: o.paper === "copy" });
    const under = (r: Ref, right: boolean) => (r ? face(main, r.page, cropAt(r.page), fo(right)) : blankFace("fb", fo(right)));
    const pvc: Face = { key: "pvc", color: "#ffffff" };
    sheets.unshift({ f: under(f[0], true), b: pvc, th: 0.2, film: true });
    sheets.push({ f: pvc, b: under(b[b.length - 1], false), th: 0.2, film: true });
    f.unshift(f[0]);
    b.push(b[b.length - 1]);
    b.unshift(null);
    f.push(null);
  }
  let spine: Face | undefined;
  let wrap = false;
  if (product === "perfect") {
    const plan = planCover(cover, W, H, o.coverSide, sheets.length * sheetTh(o.inner));
    const T = sheets.length * sheetTh(o.inner) + 0.5;
    const fo: FaceOpt = { W, H, top, tone, fin: "matte" }; // 무선 표지는 스노우지 250g 무광코팅 고정
    const inn = (right: boolean, src?: Src, page = 0, crop?: Box): Face => {
      const q: FaceOpt = { ...fo, fin: "snow", spine: right ? "l" : "r" };
      return src && crop ? face(src, page, crop, q) : blankFace("in", q);
    };
    let cf: Face = { key: "cf", color: "#f1f3f7" };
    let cb: Face = { key: "cb", color: "#f1f3f7" };
    let ci = inn(false);
    let cj = inn(true);
    let rf: Ref = null, rb: Ref = null, ri: Ref = null, rj: Ref = null;
    spine = { key: "sp", color: "#e6e9ef" };
    const tint = async (s: Src, page: number, crop: Box) => {
      // 앞표지 왼쪽 끝과 비슷한 색
      const c = toned(await s.draw(page, 160), tone === "print" && s.color === "cmyk" ? "screen" : tone);
      const k = c.width / s.size(page).w;
      const t = document.createElement("canvas");
      t.width = t.height = 1;
      const g = t.getContext("2d")!;
      g.drawImage(c, crop.x * k, crop.y * k, Math.max(1, crop.w * k * 0.06), crop.h * k, 0, 0, 1, 1);
      const p = g.getImageData(0, 0, 1, 1).data;
      return `rgb(${p[0]},${p[1]},${p[2]})`;
    };
    if (cover && plan.mode === "wrap") {
      wrap = true;
      const z = cover.size(0);
      const y = Math.max(0, (z.h - H) / 2);
      const h = z.h - 2 * y;
      const cx = z.w / 2;
      const L: Box = { x: cx - plan.spine / 2 - W, y, w: W, h };
      const R: Box = { x: cx + plan.spine / 2, y, w: W, h };
      cf = face(cover, 0, R, fo);
      cb = face(cover, 0, L, fo);
      rf = rb = { slot: "cover", page: 0 };
      if (plan.spine > 0.4) {
        const sc: Box = { x: cx - plan.spine / 2, y, w: plan.spine, h };
        const base = face(cover, 0, sc, { W: plan.spine, H, tone });
        spine = { key: "spine" + cover.id, draw: base.draw };
      } else spine = { key: "sp", color: await tint(cover, 0, R) };
      if (plan.both) {
        ci = inn(false, cover, 1, L);
        cj = inn(true, cover, 1, R);
        ri = rj = { slot: "cover", page: 1 };
      }
    } else if (cover || joined) {
      const s = cover || main;
      const cz = s.size(0);
      const crop: Box = cover ? { x: Math.max(0, (cz.w - W) / 2), y: Math.max(0, (cz.h - H) / 2), w: Math.min(cz.w, W), h: Math.min(cz.h, H) } : cropM;
      if (cover && (cz.w < W * 0.9 || cz.h < H * 0.9 || s.kind === "img")) Object.assign(crop, { x: 0, y: 0, w: cz.w, h: cz.h });
      if (cover && ct && ct.name && ct.W === W && ct.H === H) Object.assign(crop, { x: ct.x, y: ct.y, w: ct.w, h: ct.h });
      const id: SlotId = cover ? "cover" : "main";
      cf = face(s, 0, crop, fo);
      rf = { slot: id, page: 0 };
      const col = await tint(s, 0, crop);
      spine = { key: "sp", color: col };
      if (s.n > 1) {
        cb = face(s, s.n - 1, crop, fo);
        rb = { slot: id, page: s.n - 1 };
      } else cb = { key: "cb", color: col };
      if (cover && plan.both) {
        ci = inn(false, s, 1, crop);
        cj = inn(true, s, s.n - 2, crop);
        ri = { slot: id, page: 1 };
        rj = { slot: id, page: s.n - 2 };
      }
    }
    sheets.unshift({ f: cf, b: ci, th: 0.25, cover: true });
    sheets.push({ f: cj, b: cb, th: 0.25, cover: true });
    f.unshift(rf);
    b.unshift(ri);
    f.push(rj);
    b.push(rb);
    if (spine.draw && T < 0.8) spine = { key: "sp", color: "#e6e9ef" };
  }
  const art = !!spine?.draw;
  return { model: { kind: "book", W: top ? H : W, H: top ? W : H, sheets, binding: product as any, spine, top, tint: product === "perfect" ? PAPERS[o.inner]?.tint : undefined }, f, b, wrap, art };
}

const copyOf = (c: HTMLCanvasElement) => {
  const d = document.createElement("canvas");
  d.width = c.width;
  d.height = c.height;
  d.getContext("2d")!.drawImage(c, 0, 0);
  return d;
};
// ── 평면 · 재단선 보기 ──
function Flat({ hi, tone, margin, src, i, trim, info, folds, spine, wrap, title }: { hi?: boolean; tone: Tone; margin?: boolean; src: Src; i: number; trim: Trim; info?: PageInfo | null; folds?: { x: number[]; w: number[]; n: string[] }; spine?: "l" | "r"; wrap?: { spine: number; bleed: number }; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const z = src.size(i);
  useEffect(() => {
    let on = true;
    const el = box.current;
    if (!el) return;
    src.draw(i, hi ? 3600 : Math.max(z.w, z.h) > 320 ? 2000 : 1500).then((c) => {
      if (!on) return;
      el.replaceChildren(tone === "screen" || (tone === "print" && src.color === "cmyk") ? copyOf(c) : toned(c, tone));
    }).catch(() => {});
    return () => {
      on = false;
    };
  }, [src, i, tone, hi]);
  const t = trim;
  const s = (t.safe ?? SAFE) / t.k;
  const bad = info ? dangers(info, t) : [];
  const u = Math.max(z.w, z.h) / 100; // 글씨 · 선 굵기 기준
  const cut = t.x > 0.4 || t.y > 0.4;
  // 여백을 두고 맞추면 완성 자리가 파일보다 큼
  const ox = Math.max(0, -t.x);
  const oy = Math.max(0, -t.y);
  const vw = z.w + 2 * ox;
  const vh = z.h + 2 * oy;
  return (
    <figure className="pv-flat" style={{ aspectRatio: `${vw} / ${vh}`, ["--ar" as any]: vw / vh }}>
      <div ref={box} className="pv-flat-c" style={ox || oy ? { inset: `${(oy / vh) * 100}% ${(ox / vw) * 100}%`, width: "auto", height: "auto" } : undefined} />
      <svg viewBox={`${-ox} ${-oy} ${vw} ${vh}`} aria-hidden="true">
        {cut && <path className="out" fillRule="evenodd" d={`M0 0H${z.w}V${z.h}H0ZM${t.x} ${t.y}V${t.y + t.h}H${t.x + t.w}V${t.y}Z`} />}
        <path className={margin ? "white" : "risk"} fillRule="evenodd" d={`M${t.x} ${t.y}H${t.x + t.w}V${t.y + t.h}H${t.x}ZM${t.x + s} ${t.y + s}V${t.y + t.h - s}H${t.x + t.w - s}V${t.y + s}Z`} />
        <rect className={margin ? "paper" : "cut"} x={t.x} y={t.y} width={t.w} height={t.h} strokeWidth={u * 0.22} />
        <rect className="safe" x={t.x + s} y={t.y + s} width={t.w - 2 * s} height={t.h - 2 * s} strokeWidth={u * 0.16} strokeDasharray={`${u} ${u * 0.7}`} />
        {spine && <rect className="hole" x={spine === "l" ? t.x : t.x + t.w - 8 / t.k} y={t.y} width={8 / t.k} height={t.h} />}
        {wrap && [-1, 1].map((k) => <line key={k} className="fold" x1={z.w / 2 + (k * wrap.spine) / 2} x2={z.w / 2 + (k * wrap.spine) / 2} y1={0} y2={z.h} strokeWidth={u * 0.2} strokeDasharray={`${u * 1.2} ${u * 0.6}`} />)}
        {folds?.x.map((x, k) => <line key={k} className="fold" x1={t.x + x / t.k} x2={t.x + x / t.k} y1={0} y2={z.h} strokeWidth={u * 0.28} strokeDasharray={`${u * 1.4} ${u * 0.7}`} />)}
        {folds?.w.map((w, k) => {
          const x = t.x + ((folds.x[k - 1] || 0) + w / 2) / t.k;
          const W = u * 15;
          return (
            <g key={k} className="lab">
              <rect x={x - W / 2} y={t.y + u * 1.6} width={W} height={u * 5.4} rx={u * 0.9} />
              <text x={x} y={t.y + u * 3.9} fontSize={u * 1.9}>{folds.n[k]}</text>
              <text x={x} y={t.y + u * 6.2} fontSize={u * 1.7} className="m">{+w.toFixed(1)}mm</text>
            </g>
          );
        })}
        {bad.map((b, k) => <rect key={k} className="hit" x={b.x - u * 0.5} y={b.y - u * 0.5} width={b.w + u} height={b.h + u} rx={u * 0.5} strokeWidth={u * 0.35} />)}
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

const Mk = { bad: "고쳐야 해요", warn: "확인해 주세요", info: "참고", ok: "좋아요" } as const;

function Seg<T extends string>({ label, v, opts, on }: { label: string; v: T; opts: [T, string][]; on: (v: T) => void }) {
  return (
    <div className="pv-opt" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {opts.map(([k, n]) => (
          <button key={k} type="button" aria-pressed={v === k} onClick={() => on(k)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

const SADDLE_THICK_OK = ["모조지 100g", "스노우지 100g", "스노우지 120g"]; // 28쪽부터 고를 수 있는 종이
const DESKS: [string, string][] = [["wood", "나무 책상"], ["mat", "작업대"], ["linen", "린넨"], ["none", "기본"]];
const deskUrl = (k: string) => (k === "none" ? "" : `/assets/pv-top-${k}.webp`);

/** 검사 결과를 주문서로 넘길 때 쓰는 값 (주문서 OrderPage applyCheck와 짝) */
export type CheckResult = { product: Product; size: string; w: number; h: number; pages: number; side: "both" | "one"; coverSide: "one" | "both"; top: boolean; full: boolean; inner: string; coat: boolean; fold: string; gray: boolean; name: string; notes: string[]; pic?: string; kinds?: number; /** 고른 권수 · 장수 */ qty?: number; /** 표지가 내지 파일에 들어 있음: 파일 전체 쪽수 (마지막 쪽 = 뒤표지) */ inCover?: number };

function PreviewView() {
  const [product, setProduct] = useState<Product>("perfect");
  const [o, setO] = useState<Opts>(DEF);
  const [top, setTop] = useState(false);
  const [src, setSrc] = useState<Record<SlotId, Src | null>>({ cover: null, main: null });
  const [err, setErr] = useState<Record<SlotId, string>>({ cover: "", main: "" });
  const [open, setOpen] = useState<SlotId | "">("");
  const [info, setInfo] = useState<Record<SlotId, (PageInfo | null)[]>>({ cover: [], main: [] });
  const [mode, setMode] = useState<"3d" | "flat">("3d");
  const [cur, setCur] = useState(0);
  const [built, setBuilt] = useState<Built | null>(null);
  const [busy3, setBusy3] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const [sample, setSample] = useState(false);
  const [tone, setTone] = useState<Tone>("print");
  const [desk, setDesk] = useState("wood");
  const [big, setBig] = useState(false);
  const [embed, setEmbed] = useState(false);
  const [qty, setQty] = useState(1); // 권수 · 장수
  const [guess, setGuess] = useState(false); // 파일을 보고 품목을 골랐음
  const [all, setAll] = useState(false);
  const [up, setUp] = useState<"" | "stop" | "spin">(""); // 책을 세워서 돌려 보는 중
  const [film, setFilm] = useState<"" | "open" | "run">(""); // 넘기는 영상 저장 창
  const [sound, setSound] = useState(false); // 처음에는 늘 무음
  const snd = useRef(false);
  snd.current = sound;
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<View3D | null>(null);
  const live = useRef(src);
  live.current = src;
  useEffect(() => setFilm(""), [product, src]);
  const P = PRODUCTS.find((x) => x.id === product)!;
  const set = (x: Partial<Opts>) => setO((v) => ({ ...v, ...x }));
  // 중철: 판이 짜진 파일이면 한 쪽씩 풀어서 씀
  const main = useMemo(() => {
    const m = src.main;
    if (product !== "saddle" || !m?.spread || o.split === "none") return m;
    if (o.split === "auto") return m.spread.sure ? unfold(m, m.spread, m.spread.order) : m;
    return unfold(m, m.spread, o.split);
  }, [src.main, product, o.split]);
  const cover = product === "perfect" ? src.cover : null;
  // 리플렛: 접은 한 면씩 온 파일이면 겉면 · 안쪽면으로 짜맞춤
  const canLeaf = useMemo(() => (product === "leaflet" && main ? gather(main, o.fold) : null), [main, product, o.fold]);
  const leaf = o.split === "none" ? null : canLeaf;
  const paper = leaf ? leaf.src : main; // 실제로 인쇄되는 종이

  // 주소에 ?item= 이 있으면 그 품목부터
  useEffect(() => {
    if (new URLSearchParams(location.search).get("embed")) setEmbed(true);
    try {
      const d = localStorage.getItem("dain-pv-desk");
      if (d && DESKS.some(([k]) => k === d)) setDesk(d);
    } catch {}
    const q = new URLSearchParams(location.search).get("item");
    const p = PRODUCTS.find((x) => x.id === q || x.slug === q || (q === "flyer-leaflet" || q === "postcard-invitation" ? x.id === "sheet" : false));
    if (p) {
      setProduct(p.id);
      prep(p.id);
    }
    const qn = Number(new URLSearchParams(location.search).get("qty"));
    if (qn > 0) setQty(qn);
    const fd = new URLSearchParams(location.search).get("fold") || "";
    if (FOLDS.includes(fd)) set({ fold: fd });
    // 주문서의 큰 칸에서 넣은 파일을 받음
    const got = (e: MessageEvent) => {
      if (e.origin === location.origin && Array.isArray(e.data?.dainFiles)) autoRef.current(e.data.dainFiles);
    };
    addEventListener("message", got);
    if (new URLSearchParams(location.search).get("auto") && parent !== window) parent.postMessage({ dainReady: 1 }, location.origin);
    return () => {
      removeEventListener("message", got);
      Object.values(live.current).forEach((s) => s?.close());
      view.current?.dispose();
      view.current = null;
    };
  }, []);

  const put = (k: SlotId, s: Src | null) => {
    setSrc((v) => {
      v[k]?.close();
      return { ...v, [k]: s };
    });
    setErr((v) => ({ ...v, [k]: "" }));
    if (k === "main") setCur(0);
  };
  const loose0 = product === "card" || product === "sheet";
  const turnNo = useRef({ cover: 0, main: 0 });
  const load = async (k: SlotId, files: File[]) => {
    if (!files.length) return;
    // 표지 · 내지 두 파일을 한꺼번에 놓으면 이름을 보고 나눠 넣음
    if (product === "perfect" && files.length === 2) {
      const cv = files.filter((f) => /표지|cover|커버/i.test(f.name));
      if (cv.length === 1) {
        await load("cover", cv);
        return load("main", files.filter((f) => f !== cv[0]));
      }
    }
    const no = ++turnNo.current[k];
    setOpen(k);
    try {
      const s = await openFiles(files);
      if (turnNo.current[k] !== no) return s.close(); // 그 사이 다른 파일을 넣었음
      setSample(false);
      if (sample) put(k === "main" ? "cover" : "main", null);
      put(k, s);
      if (k === "cover") set({ coverSide: s.n >= 4 ? "both" : "one" });
      if (k === "cover") set({ joined: false });
      if (k === "main") set({ fit: "in", split: "auto" });
      if (k === "main") fitFold(s);
      if (k === "main" && loose0) set({ side: s.n === 1 || (product === "sheet" && s.n > 2) ? "one" : "both" });
    } catch (e) {
      if (turnNo.current[k] !== no) return;
      setErr((v) => ({ ...v, [k]: e instanceof FileError ? e.message : "파일을 열지 못했어요. 다른 파일로 해 보시거나 카톡으로 보내 주세요." }));
    }
    setOpen("");
  };
  /** 파일만 받아서 품목까지 알아서 고름 */
  const auto = async (files: File[]) => {
    const cv = files.length === 2 ? files.filter((f) => /표지|cover|커버/i.test(f.name)) : [];
    const mine = cv.length === 1 ? files.filter((f) => f !== cv[0]) : files;
    const no = ++turnNo.current.main;
    setOpen("main");
    setErr({ cover: "", main: "" });
    try {
      const s = await openFiles(mine);
      if (turnNo.current.main !== no) return s.close();
      const p = cv.length === 1 ? "perfect" : guessProduct(s);
      setProduct(p);
      setTop(false);
      setCur(0);
      prep(p);
      put("cover", null);
      put("main", s);
      set({ fit: "in", split: "auto", ...(p === "card" || p === "sheet" ? { side: s.n === 1 || (p === "sheet" && s.n > 2) ? "one" : "both" } : { side: "both" }) });
      if (p === "leaflet") fitFold(s);
      setGuess(true);
      if (cv.length === 1) {
        const c = await openFiles(cv);
        if (turnNo.current.main !== no) return c.close();
        put("cover", c);
        set({ coverSide: c.n >= 4 ? "both" : "one", joined: false });
      }
    } catch (e) {
      setErr((v) => ({ ...v, main: e instanceof FileError ? e.message : "파일을 열지 못했어요. 다른 파일로 해 보시거나 카톡으로 보내 주세요." }));
    }
    setOpen("");
  };
  const autoRef = useRef(auto);
  autoRef.current = auto;
  // 쪽수에 맞는 접는 방법으로 (4쪽 = 반접지, 6쪽 = 3단, 8쪽 = 4단 병풍)
  const fitFold = (s: Src) => setO((v) => {
    const g = guessFold(s);
    return g && !gather(s, v.fold) ? { ...v, fold: g } : v;
  });
  const demo = () => {
    setSample(true);
    setO(DEF);
    setTop(false);
    put("cover", product === "perfect" ? openSample("cover") : null);
    put("main", openSample(product === "perfect" || product === "spring" ? "inner" : product === "saddle" ? "booklet" : product === "leaflet" ? "leaflet" : product === "card" ? "card" : "poster"));
  };
  // 품목마다 기본 종이와 처음 보는 화면
  const prep = (p: Product) => {
    set({ size: "auto", joined: false, split: "auto", coat: false, inner: p === "leaflet" ? "스노우지 200g" : p === "sheet" ? "스노우지 100g" : p === "card" ? "랑데뷰 240g" : "모조지 100g" });
    if (p === "card") set({ side: "both" });
    if (p === "sheet") set({ side: "one" });
    setQty(p === "card" ? 100 : 1);
    setMode(p === "sheet" || p === "card" ? "flat" : "3d");
  };
  const pick = (p: Product) => {
    if (p === product) return;
    setGuess(false);
    setAll(false);
    setProduct(p);
    setCur(0);
    setTop(false);
    prep(p);
    if (p === "leaflet" && src.main && !sample) fitFold(src.main);
    if (sample) {
      put("cover", null);
      put("main", null);
      setSample(false);
    }
  };

  const bookT = main ? (o.side === "both" ? Math.ceil(main.n / 2) : main.n) * sheetTh(o.inner) : 0; // 내지 두께
  const trim = useMemo<Trim | null>(() => {
    if (!main || !paper) return null;
    const z = baseSize(paper);
    if (product === "card") {
      // 정해진 명함 크기가 아니면 90×50에 맞춰 봄
      const c = trimOf(z.w, z.h, o.size, main.kind === "img", P.sizes, paper.mark, o.fit);
      return c.name ? c : trimOf(z.w, z.h, "명함", main.kind === "img", P.sizes, paper.mark, o.fit);
    }
    const t = trimOf(z.w, z.h, o.size, main.kind === "img", product === "spring" ? ["A4", "A5", "B5", "B6"] : P.sizes.includes("A5") ? P.sizes : ["A4", "A5", "B5", "B6"], paper.mark, o.fit);
    return product === "spring" && o.paper === "copy" ? { ...t, safe: 5 } : t;
  }, [main, paper, o.size, o.fit, o.paper, product]);
  // 크기가 섞인 파일은 가장 많은 크기로 통일
  const trims = useMemo<Trim[]>(() => (main && trim ? (leaf ? pageTrims(main, leaf, trim) : Array.from({ length: main.n }, (_, i) => trimAt(main, i, trim, o.fit))) : []), [main, leaf, trim, o.fit]);
  const mixed = !leaf && trims.some((t) => t !== trim);
  // 한 장으로 이어진 표지가 2쪽이면 바깥 · 안쪽이 짜진 양면 표지
  useEffect(() => {
    if (cover && trim && cover.n === 2 && planCover(cover, trim.W, trim.H, "one", bookT).mode === "wrap") set({ coverSide: "both" });
  }, [cover, trim?.W, trim?.H]);
  // A4 · B5 가로형 무선·중철은 위로 넘기는 책만 가능
  const topOnly = !!trim && (product === "perfect" || product === "saddle") && trim.W > trim.H && trim.W > 213;
  const topE = top || topOnly;
  // 쪽수가 많은 중철은 두꺼운 종이를 못 씀
  useEffect(() => {
    if (product === "saddle" && main && main.n > SADDLE_CHANGE_MAX && !SADDLE_THICK_OK.includes(o.inner)) set({ inner: "모조지 100g", coat: false });
  }, [product, main, o.inner]);
  const plan = useMemo(() => planCover(cover, trim?.W || 210, trim?.H || 297, o.coverSide, bookT), [cover, trim, o.coverSide, bookT]);
  const coverTrim = useMemo<Trim | null>(() => {
    if (!cover) return null;
    const z = cover.size(0);
    if (plan.mode === "wrap") return wrapTrim(plan, z, !!cover.mark?.marks);
    return trimOf(z.w, z.h, trim?.name || "auto", cover.kind === "img", ["A4", "A5", "B5", "B6"], cover.mark, o.fit);
  }, [cover, plan, trim, o.fit]);

  // 쪽마다 살펴보기 (한 쪽씩, 화면이 멈추지 않게)
  const run = useCallback((k: SlotId, s: Src | null, t: Trim | null, lines: boolean, ts?: Trim[]) => {
    let on = true;
    if (!s || !t) {
      setInfo((v) => ({ ...v, [k]: [] }));
      return () => {};
    }
    const arr: (PageInfo | null)[] = Array(s.n).fill(null);
    setInfo((v) => ({ ...v, [k]: arr.slice() }));
    (async () => {
      let shown = performance.now();
      let rest = shown;
      const every = s.n > 80 ? 900 : 400;
      for (let i = 0; i < s.n && on; i++) {
        try {
          arr[i] = await analyze(s, i, ts?.[i] || t, lines);
        } catch {
          const z = s.size(i);
          arr[i] = { w: z.w, h: z.h, blank: false, text: [], blobs: [], edgeInk: 0, dpi: null, num: [], noFont: false, vivid: false, colored: true, vlines: [] };
        }
        if (on && (i === s.n - 1 || performance.now() - shown > every)) {
          shown = performance.now();
          const snap = arr.slice();
          setInfo((v) => ({ ...v, [k]: snap }));
        }
        // 쪽마다 쉬지 않고, 화면이 굳지 않을 만큼만 쉼
        if (performance.now() - rest > 40) {
          await new Promise((r) => setTimeout(r, 0));
          rest = performance.now();
        }
      }
    })();
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => run("main", main, trim, product === "leaflet" && !leaf, trims), [main, trims, product]);
  useEffect(() => run("cover", cover, coverTrim, false), [cover, coverTrim]);

  // 명함: 앞 · 뒤 두 쪽(단면은 한 쪽)이 한 종류
  const per = product === "card" && o.side === "both" ? 2 : 1;
  const units = product === "card" && main ? Math.ceil(main.n / per) : main?.n || 0;
  const first = product === "card" ? Math.min(cur, Math.max(0, units - 1)) * per : 0;
  const loose = product === "sheet" || product === "card";
  // 3D 만들기
  useEffect(() => {
    if (!main || !paper || !trim) {
      setBuilt(null);
      return;
    }
    let on = true;
    build(product, o, topE, paper, trim, leaf ? [] : trims, cover, coverTrim, tone, first).then((x) => on && setBuilt(x)).catch(() => {});
    return () => {
      on = false;
    };
  }, [main, cover, trims, coverTrim, product, o.side, o.coverSide, o.paper, o.inner, o.coat, o.fold, o.joined, topE, tone, first]);
  const lastMain = useRef("");
  useEffect(() => {
    if (!built) {
      view.current?.dispose();
      view.current = null;
      setUp("");
      return;
    }
    let on = true;
    (async () => {
      if (!view.current) {
        try {
          const { View3D } = await import("./book/view3d");
          if (!on || !host.current || view.current) return;
          view.current = new View3D(host.current);
          view.current.onChange = (c) => setCur(c);
          view.current.onBusy = setBusy3;
          view.current.onTurn = (stiff) => snd.current && flipSound(stiff);
          view.current.onStand = (on, spin) => setUp(on ? (spin ? "spin" : "stop") : "");
          view.current.setDesk(deskUrl(desk));
          lastMain.current = "";
        } catch {
          setNo3d(true);
          setMode("flat");
          return;
        }
      }
      const id = (paper?.id || "") + product;
      view.current.set(built.model, lastMain.current === id);
      if (leaf && lastMain.current !== id) view.current.pose2(leaf.one ? 0 : 1, 0); // 한 면씩 온 파일은 앞표지로 접힌 모습부터
      lastMain.current = id;
    })();
    return () => {
      on = false;
    };
  }, [built]);

  useEffect(() => view.current?.setDesk(deskUrl(desk)), [desk]);
  // 재단선 보기: 휠 확대 · 끌어서 옮기기. 많이 키우면 더 또렷하게 다시 그림
  const flats = useRef<HTMLDivElement>(null);
  const pz = useRef<ReturnType<typeof panZoom> | null>(null);
  const [hi, setHi] = useState(false);
  const flatOn = !!main && mode === "flat" && !!trim;
  useEffect(() => {
    if (!flatOn || !flats.current) return;
    const p = panZoom(flats.current, (k) => setHi((v) => (k > 1.8 ? true : k < 1.05 ? false : v)));
    pz.current = p;
    return () => {
      p.off();
      pz.current = null;
      setHi(false);
    };
  }, [flatOn]);
  useEffect(() => pz.current?.reset(), [cur, product, main]);
  const isBook = product === "perfect" || product === "spring" || product === "saddle";
  const total = built?.model.kind === "book" ? built.model.sheets.length : 1;
  const turn = (d: number) => {
    const to = Math.max(0, Math.min(total, cur + d));
    if (view.current && isBook) view.current.goto(to);
    setCur(to);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (!isBook || (e.target as HTMLElement).tagName === "INPUT") return;
    if (e.key === "ArrowRight") turn(1);
    if (e.key === "ArrowLeft") turn(-1);
  };

  const issues = useMemo<Issue[]>(
    () => (main || cover ? judge(product, o, main && trim ? { src: main, trim: leaf ? trims[0] : trim, pages: info.main, trims, leaf, sheet: leaf ? trim : undefined } : null, cover && coverTrim ? { src: cover, trim: coverTrim, pages: info.cover } : null, plan) : []),
    [product, o, main, leaf, cover, trim, coverTrim, info, plan, trims],
  );
  const doneN = info.main.filter(Boolean).length + info.cover.filter(Boolean).length;
  const allN = info.main.length + info.cover.length;
  // 막 넣은 순간(아직 한 쪽도 안 본 때)도 살펴보는 중으로 봄
  const checking = doneN < allN || (!!main && !!trim && !info.main.length) || (!!cover && !!coverTrim && !info.cover.length);
  const nBad = issues.filter((x) => x.lv === "bad").length;
  const nWarn = issues.filter((x) => x.lv === "warn").length;

  // 파일이 처음 열리면 미리보기가 한눈에 보이게
  const had = useRef(false);
  useEffect(() => {
    if (main && !had.current && innerWidth > 1020) document.querySelector(".pv-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
    had.current = !!main;
  }, [main]);

  const pickDesk = (k: string) => {
    setDesk(k);
    try {
      localStorage.setItem("dain-pv-desk", k);
    } catch {}
  };
  // 저장 이름: 내지(또는 인쇄할) 파일 제목 + 미리보기
  const saveName = `${sample || !main ? "다인인쇄소 예시" : main.name.normalize("NFC").replace(/\.[a-z0-9]{2,5}(?= 외 |$)/i, "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 70) || "다인인쇄소"} 미리보기`;
  const savePic = async () => {
    const b = await view.current?.shot();
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `${saveName}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  useEffect(() => {
    if (!big) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    addEventListener("keydown", k);
    document.documentElement.style.overflow = "hidden";
    document.documentElement.dataset.pvbig = "1";
    return () => {
      removeEventListener("keydown", k);
      document.documentElement.style.overflow = "";
      delete document.documentElement.dataset.pvbig;
    };
  }, [big]);
  // 검사 결과를 주문서로
  // 주문서에 보여 줄 작은 사진 (손님 기기 안에서만 씀)
  const thumb = async () => {
    try {
      if (main && trim && !isBook && (host.current?.clientWidth || 0) < 50) {
        // 재단선 보기 중에는 3D가 꺼져 있어서 첫 쪽을 바로 그림
        const t = trims[first] || trim;
        const pg = await main.draw(first, 900);
        const k = pg.width / main.size(first).w;
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 640;
        const g = c.getContext("2d")!;
        g.fillStyle = "#DFE5EF";
        g.fillRect(0, 0, 640, 640);
        const s = Math.min(560 / t.w, 560 / t.h);
        g.shadowColor = "rgba(13,21,38,.28)";
        g.shadowBlur = 18;
        g.shadowOffsetY = 6;
        g.fillStyle = "#fff";
        g.fillRect(320 - (t.w * s) / 2, 320 - (t.h * s) / 2, t.w * s, t.h * s);
        g.shadowColor = "transparent";
        g.drawImage(pg, t.x * k, t.y * k, t.w * k, t.h * k, 320 - (t.w * s) / 2, 320 - (t.h * s) / 2, t.w * s, t.h * s);
        return c.toDataURL("image/jpeg", 0.85);
      }
      const b = await Promise.race([view.current?.shot(), new Promise<null>((ok) => setTimeout(() => ok(null), 2500))]);
      if (!b) return undefined;
      const im = await createImageBitmap(b);
      const c = document.createElement("canvas");
      c.width = 640;
      const ih = im.height * 0.94; // 아래 글자(워터마크)는 빼고
      c.height = Math.round((ih / im.width) * 640);
      c.getContext("2d")!.drawImage(im, 0, 0, im.width, ih, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.82);
    } catch {
      return undefined;
    }
  };
  const toOrder = async () => {
    if (!main || !trim) return;
    const notes = issues.filter((x) => x.lv === "bad" || x.lv === "warn").map((x) => {
      const p = x.at?.pages || [];
      return x.t.replace(/ \(지금.*\)$/, "") + (p.length ? ` (${x.at!.slot === "cover" ? "표지 " : ""}${p.slice(0, 5).join("·")}${p.length > 5 ? ` 외 ${p.length - 5}` : ""}쪽)` : "");
    });
    const r: CheckResult = { product, size: trim.name, w: Math.round(trim.W), h: Math.round(trim.H), pages: product === "perfect" ? innerN : product === "leaflet" ? leafN : main.n, side: o.side, coverSide: o.coverSide, top: topE, full: o.paper === "mojo", inner: o.inner, coat: o.coat, fold: o.fold, gray: tone === "gray" || colN === 0, name: main.name, notes, pic: await thumb(), kinds: product === "card" || product === "sheet" ? kindsN : undefined, qty: qtyN, inCover: inCover ? main.n : undefined };
    if (embed) return parent.postMessage({ dainCheck: r }, location.origin);
    handOver(r, toMini(r) ? "/portfolio/?check=1" : `/order/?item=${P.slug}&check=1`);
  };

  const jump = (slot: SlotId, page: number) => {
    setMode("flat");
    if (isBook && built) {
      const hit = (a: Ref[]) => a.findIndex((r) => r && r.slot === slot && r.page === page);
      const i = built.f.map((r) => !!r && r.slot === slot && r.page === page).lastIndexOf(true); // 스프링은 필름 다음 장이 진짜 1쪽
      const j = hit(built.b);
      const to = i >= 0 ? i : j >= 0 ? j + 1 : cur;
      view.current?.goto(to);
      setCur(to);
    } else setCur(product === "card" ? Math.floor(page / per) : page);
    stage.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // 지금 펼쳐진 쪽
  const L: Ref = built && isBook && cur > 0 ? built.b[cur - 1] ?? null : null;
  const R: Ref = built && isBook && cur < total ? built.f[cur] ?? null : null;
  const pvc = product === "spring" && isBook;
  const pname = (r: Ref, left: boolean, at = cur) => (pvc && (left ? at === 1 : at === total - 1) ? "PVC 필름" : r ? (r.slot === "cover" ? "표지" : `${r.page + 1}쪽`) : left ? (at === 0 ? "" : "빈 면") : at === total ? "" : "빈 면");
  const LRof = (at: number): [Ref, Ref] => [built && isBook && at > 0 ? built.b[at - 1] ?? null : null, built && isBook && at < total ? built.f[at] ?? null : null];
  const whereOf = (at: number) => !isBook ? "" : at === 0 ? (pvc ? "앞 필름 덮은 모습" : "앞표지") : at === total ? (pvc ? "뒤 필름 덮은 모습" : "뒤표지") : [pname(LRof(at)[0], true, at), pname(LRof(at)[1], false, at)].filter(Boolean).join(" · ");
  const where = whereOf(cur);
  // 전체 보기에 넣을 펼침면 목록
  const canAll = !!main && !!trim && (isBook ? !!built : loose && main.n > per);
  const spreads = useMemo<Spread[]>(() => {
    if (!all || !canAll || !main || !trim) return [];
    const mark = new Map<string, { lv: "bad" | "warn"; why: string }>();
    for (const x of issues) {
      if (x.lv !== "bad" && x.lv !== "warn") continue;
      const why = x.t.replace(/ \(지금.*\)$/, "");
      if (!x.at || x.at.pages.length > 0.6 * (x.at.slot === "cover" ? 99 : Math.max(8, main.n))) continue; // 거의 모든 쪽에 붙는 것은 빼고
      for (const p of x.at.pages) {
        const k = x.at.slot + p;
        const o = mark.get(k);
        if (!o) mark.set(k, { lv: x.lv, why });
        else if (o.lv === "warn" && x.lv === "bad") mark.set(k, { lv: "bad", why });
      }
    }
    const side = (r: Ref, left: boolean): Side => {
      const s = r?.slot === "cover" ? cover : main;
      const t = r?.slot === "cover" ? coverTrim : r ? trims[r.page] || trim : null;
      if (!r || !s || !t || r.page >= s.n) return null;
      const wrap = r.slot === "cover" && plan.mode === "wrap";
      const w = wrap ? Math.min(t.w, trim.w) : t.w;
      return { src: s, page: r.page, crop: { x: wrap && !left ? t.x + t.w - w : t.x, y: t.y, w, h: t.h }, ...mark.get(r.slot + (r.page + 1)) };
    };
    if (!isBook) return Array.from({ length: main.n }, (_, i) => ({ i, name: `${i + 1}쪽`, sides: [side({ slot: "main", page: i }, true)] }));
    return Array.from({ length: total + 1 }, (_, i) => {
      const [l, r] = LRof(i);
      return { i, name: whereOf(i), sides: i === 0 ? [side(r, false)] : i === total ? [side(l, true)] : [side(l, true), side(r, false)] };
    });
  }, [all, canAll, built, issues, trims, main, cover]);
  const bare = product === "spring" && o.paper === "copy"; // 재단하지 않는 기본 스프링
  const flatOf = (r: Ref, side: "l" | "r") => {
    const none = pvc && (side === "r" ? cur === 1 : cur === total - 1) ? "PVC 필름 (투명)" : "빈 면";
    if (!r) return <div className="pv-flat pv-none" style={{ ["--ar" as any]: (trim?.W || 1) / (trim?.H || 1), aspectRatio: `${trim?.W} / ${trim?.H}` }}><span>{none}</span></div>;
    const s = r.slot === "cover" ? cover : main;
    const t = r.slot === "cover" ? coverTrim : trims[r.page] || trim;
    if (!s || !t || r.page >= s.n) return null;
    return <Flat hi={hi} tone={tone} margin={bare} key={s.id + r.page} src={s} i={r.page} trim={t} info={info[r.slot][r.page]} spine={product === "spring" && !topE ? side : undefined} wrap={r.slot === "cover" && plan.mode === "wrap" ? plan : undefined} title={r.slot === "cover" ? (plan.mode === "wrap" ? "뒤표지 · 책등 · 앞표지" : `표지 ${r.page + 1}쪽`) : `${r.page + 1}쪽`} />;
  };
  const folds = trim && product === "leaflet" ? panelsOf(o.fold, trim.W) : null;
  // 접는 선 이름표 (0 = 겉면 · 앞면, 1 = 안쪽면 · 뒷면). 병풍은 화면에 먼저 보이는 면이 앞면
  const foldTags = folds && folds.front.length > 1 && main && trim ? (() => {
    const zf = isZ(o.fold);
    const of = (i: number) => {
      const w = i ? folds.back : folds.front;
      const s = leaf || i >= main.n ? [] : seamsOf(info.main[i], trims[i] || trim, w);
      return { p: w.map((x, k): [string, number] => [folds.names[i][k], x]), off: w.slice(1).map((_, k) => s[k]?.off) };
    };
    const sd = zf ? [of(1), of(0)] : [of(0), of(1)]; // 화면에서 위로 놓인 면이 1번
    return {
      panels: sd.map((x) => x.p),
      off: sd.map((x) => x.off),
      steps: o.fold === "3단 접지" ? [`먼저 ${+folds.front[0].toFixed(1)}mm 칸을 안으로 접어요`, "그 위로 앞표지를 덮어요"] : ["", "", o.fold === "반접지" ? "가운데를 반으로 접어요" : "번갈아 지그재그로 접어요"],
    };
  })() : null;
  // 책등: 내지 쪽수 + 면 + 종이로 자동 계산
  const inCover = !!main && product === "perfect" && !cover && o.joined && main.n >= 3; // 내지 1쪽 · 마지막 쪽으로 표지
  const innerN = main ? (inCover ? main.n - 2 : main.n) : 0;
  const innerS = Math.ceil(innerN / (o.side === "both" ? 2 : 1));
  const spineT = spineOf(innerS, o.inner);
  const cfS = trim ? coverFile(trim.W, trim.H, spineT, topE).map((x) => (x % 1 ? x.toFixed(1) : String(x))).join("×") : "";
  // 한눈에 보는 요약과 금액
  const leafN = leaf ? (leaf.one ? 1 : 2) : main?.n ?? 0; // 리플렛에서 인쇄되는 면 수
  const kindsN = main && (product === "card" || product === "sheet") ? Math.ceil(main.n / (o.side === "both" ? 2 : 1)) : 1;
  const step = trim ? stepOf(product, trim.name, trim.W, trim.H) : 1;
  const qtyN = Math.max(step, Math.round(qty / step) * step);
  const quote = main && trim ? quoteOf({ product, size: trim.name, W: trim.W, H: trim.H, pages: product === "perfect" ? innerN : product === "leaflet" ? leafN : main.n, kinds: kindsN, side: o.side, coverSide: o.coverSide, inner: o.inner, fold: o.fold, full: o.paper === "mojo", coat: o.coat, qty: qtyN }) : null;
  const colN = info.main.filter((x) => x?.colored).length;
  const inkT = tone === "gray" || (!checking && colN === 0) ? "흑백" : "칼라"; // 한 쪽이라도 칼라면 칼라
  // 사양 (화면 요약과 영상에 같이 씀)
  const spec: [string, string][] = [];
  if (main && trim) {
    const sd = o.side === "both" ? "양면" : "단면";
    const mm = `${Math.round(trim.W)}×${Math.round(trim.H)}mm`;
    const named = trim.name && trim.name !== "명함";
    const coat = o.coat && canCoat(o.inner) ? "무광코팅" : "코팅 없음";
    spec.push(["크기", named ? `${trim.name} · ${mm}` : mm]);
    if (product === "card" || product === "sheet") spec.unshift(["품목", product === "card" ? "명함" : sheetKind(trim.name, trim.W, trim.H) === "poster" ? "포스터" : "전단지"]);
    if (product === "perfect") {
      spec.push(["제본", `무선제본 · 책등 ${spineT.toFixed(1)}mm`], ["표지", `스노우지 250g · ${o.coverSide === "both" && !inCover ? "양면" : "단면"} · 무광코팅`], ["내지", `${paperName(o.inner)} · ${sd} · ${inkT}`], ["쪽수", `내지 ${innerN}쪽 · ${innerS}장`]);
    } else if (product === "spring") {
      spec.push(["제본", "스프링제본 · 검정 트윈링"], ["앞뒤", "무광 반투명 PVC"], ["종이", `${o.paper === "copy" ? "복사용지 80g" : "모조지 100g"} · ${sd} · ${inkT}`], ["쪽수", `${main.n}쪽 · ${innerS}장`]);
    } else if (product === "saddle") {
      spec.push(["제본", "중철제본"], ["표지", `${paperName(o.inner)} · 양면 · ${coat}`], ["내지", `${paperName(o.inner)} · 양면 · ${inkT}`], ["쪽수", `표지 포함 ${Math.max(8, Math.ceil(main.n / 4) * 4)}쪽`]);
    } else {
      const two = product === "leaflet" ? leafN > 1 : o.side === "both" && main.n > 1;
      if (product === "leaflet") spec.push(["접지", o.fold]);
      spec.push(["종이", paperName(o.inner)], ["인쇄", `${two ? "양면" : "단면"} · ${inkT}`]);
      if (product !== "leaflet") spec.push(["코팅", product === "card" || !o.coat || !canCoat(o.inner) ? "없음" : "무광"]);
    }
  }
  /** n장 넘겼을 때 왼쪽 · 오른쪽에 보이는 쪽 */
  const sidesOf = (n: number): [string, string] => {
    const nm = (r: Ref, left: boolean) => {
      if (!r) return product === "perfect" && (left ? n === 1 : n === total - 1) ? "표지 안쪽 (백지)" : product === "saddle" ? "빈 쪽" : "뒷면 (백지)";
      if (r.slot === "cover") return "표지 안쪽";
      return product === "perfect" ? `내지 ${r.page + (inCover ? 0 : 1)}쪽` : `${r.page + 1}쪽`;
    };
    const [l, r] = LRof(n);
    return [`${topE ? "위" : "왼쪽"} · ${nm(l, true)}`, `${topE ? "아래" : "오른쪽"} · ${nm(r, false)}`];
  };
  // 표지를 넘겨 처음 펼친 자리 (스프링은 필름 다음)에서만 왼쪽 · 오른쪽 안내
  const firstAt = product === "spring" ? 2 : 1;
  const [crease, setCrease] = useState(true);
  const tagEls = useRef<HTMLElement[]>([]);
  const tagRef = (i: number) => (el: HTMLElement | null) => {
    if (el) tagEls.current[i] = el;
    else tagEls.current = [];
    view.current?.track(tagEls.current.filter(Boolean));
  };
  const [cp, setCp] = useState(false);
  const copySpine = async () => {
    try {
      await navigator.clipboard.writeText(`책등 ${spineT.toFixed(1)}mm (${paperName(o.inner)}, 내지 ${innerN}쪽 ${o.side === "both" ? "양면" : "단면"})\n표지 파일 크기 ${cfS}mm (사방 재단 여백 3mm 포함)`);
      setCp(true);
      setTimeout(() => setCp(false), 1800);
    } catch {}
  };
  const sizeOpts = P.sizes.length > 1 ? P.sizes : [];

  return (
    <>
      <section className="sp-hero pv-hero">
        <div className="wrap">
          <nav className="sp-crumb" aria-label="현재 위치">
            <a href="/">다인인쇄소</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">파일 검사 · 책 미리보기</span>
          </nav>
          <h1 className="serif">파일을 넣으면, 책으로 펼쳐집니다</h1>
          <p className="sp-lead">인쇄하기 전에 완성된 모습을 넘겨 보고, 잘리는 글자나 안 맞는 쪽수를 미리 찾아 보세요.</p>
          <p className="pv-safe">파일은 지금 쓰시는 기기 안에서만 열려요. 어디로도 보내거나 저장하지 않아요.</p>
        </div>
      </section>

      <section className="sp-sec pv">
        <div className="wrap">
          <div className="pv-tabs" role="tablist" aria-label="품목">
            {PRODUCTS.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={x.id === product} onClick={() => pick(x.id)}>
                <b>{x.name}</b>
                <span>{x.sub}</span>
              </button>
            ))}
          </div>

          {guess && main && <p className="pv-guess">파일을 보고 <b>{P.name}</b>{/[가-힣]$/.test(P.name) && (P.name.charCodeAt(P.name.length - 1) - 44032) % 28 ? "으로" : "로"} 열었어요. 다르면 위에서 바꿔 주세요.</p>}
          <div className="pv-grid">
            {main && trim && quote && (
              <section className="pv-sum" aria-label="한눈에 보기">
                <dl>
                  {spec.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                  {kindsN > 1 && <div><dt>종류</dt><dd>{kindsN}종</dd></div>}
                  <div><dt>파일 상태</dt><dd className={checking ? "" : nBad ? "bad" : nWarn ? "warn" : "ok"}>{checking ? "살펴보는 중이에요" : nBad ? `고칠 곳 ${nBad}가지` : nWarn ? `확인할 곳 ${nWarn}가지` : "문제없어요"}</dd></div>
                </dl>
                <div className="pv-qty">
                  <label htmlFor="pv-q">{isBook ? "몇 권 만드세요?" : product === "card" || product === "sheet" ? "종류마다 몇 장?" : "몇 장 만드세요?"}</label>
                  <div>
                    <button type="button" aria-label="줄이기" disabled={qtyN <= step} onClick={() => setQty(qtyN - step)}>−</button>
                    <input id="pv-q" inputMode="numeric" value={qty || ""} onChange={(e) => setQty(Math.min(9999, Number(e.target.value.replace(/\D/g, "")) || 0))} onBlur={() => setQty(qtyN)} />
                    <span>{isBook ? "권" : "장"}</span>
                    <button type="button" aria-label="늘리기" onClick={() => setQty(qtyN + step)}>+</button>
                  </div>
                </div>
                <div className="pv-won" aria-live="polite">
                  {quote.total !== null ? (
                    <>
                      <strong>{won(quote.total)}</strong>
                      {quote.rush && <p className="pv-rush">당일 인쇄는 <b>{won(quote.rush)}</b></p>}
                      {quote.rows.length > 1 && <ul>{quote.rows.map(([a, b]) => <li key={a}><span>{a}</span><span>{won(b)}</span></li>)}</ul>}
                      <small>{quote.why ? quote.why + ". " : ""}현금가 기준이고 카드는 부가세 10%가 더해져요.{quote.mini ? ` 택배로 받으시면 ${won(PARCEL_FEE)}이 더해져요.` : " 파일을 확인한 뒤 최종 금액을 알려 드려요."}</small>
                    </>
                  ) : (
                    <p>{quote.why}</p>
                  )}
                </div>
                <button type="button" className="btn btn-accent pv-order" disabled={sample || checking} onClick={toOrder}>
                  {sample ? "예시 파일이에요" : quote.total !== null ? "이대로 주문하기" : "이대로 견적 받기"} <Arrow />
                </button>
              </section>
            )}
            <div className="pv-files">
              {product === "perfect" && <Drop id="pv-cover" label="표지" hint={inCover ? `내지 1쪽 → 앞표지, ${main!.n}쪽 → 뒤표지` : o.joined ? "내지를 넣으면 1쪽과 마지막 쪽으로 만들어요" : "앞면 1쪽, 앞뒤 2쪽, 이어진 한 장 모두 돼요"} action={o.joined && !src.cover ? "따로 넣기" : undefined} src={src.cover} busy={open === "cover"} err={err.cover} onFiles={(f) => load("cover", f)} onClear={() => put("cover", null)}>
                {!src.cover && (
                  <button type="button" className="pv-in" role="checkbox" aria-checked={o.joined} onClick={() => (setCur(0), set({ joined: !o.joined, coverSide: "one" }))}>
                    <i aria-hidden="true">{o.joined ? "✓" : ""}</i>
                    <b>내지에 포함</b>
                    <small>1쪽과 마지막 쪽으로 표지 만들기</small>
                  </button>
                )}
              </Drop>}
              <Drop
                id="pv-main"
                label={product === "perfect" ? "내지" : product === "leaflet" ? "리플렛 파일" : product === "card" ? "명함 파일" : product === "sheet" ? "인쇄할 파일" : "표지부터 끝까지 PDF 하나"}
                hint={product === "perfect" ? "1쪽부터 순서대로 PDF 하나로 넣어 주세요" : product === "leaflet" ? "펼친 앞뒤 2쪽도, 한 면씩 4쪽 · 6쪽도 돼요" : product === "card" ? "앞 · 뒤 2쪽 PDF, 작업 크기 94×54mm" : product === "sheet" ? "PDF, JPG, PNG를 넣어 주세요" : "표지와 내지가 하나로 된 PDF를 넣어 주세요"}
                src={main}
                busy={open === "main"}
                err={err.main}
                onFiles={(f) => load("main", f)}
                onClear={() => put("main", null)}
              />
              <div className="pv-opts">
                {(product === "perfect" || product === "spring") && <Seg label={product === "perfect" ? "내지 인쇄" : "인쇄"} v={o.side} opts={[["both", "양면"], ["one", "단면"]]} on={(v) => set({ side: v })} />}
                {product === "sheet" && main && main.n > 1 && <Seg label="쪽이 여러 개예요. 어떤 파일인가요?" v={o.side} opts={[["both", "앞 · 뒤 (양면)"], ["one", "쪽마다 다른 종류"]]} on={(v) => set({ side: v })} />}
                {product === "card" && <Seg label="인쇄" v={o.side} opts={[["both", "양면 (앞 · 뒤)"], ["one", "단면"]]} on={(v) => (setCur(0), set({ side: v }))} />}
                {product === "perfect" && !(o.joined && !src.cover) && <Seg label="표지 인쇄" v={o.coverSide} opts={[["one", "단면"], ["both", "양면"]]} on={(v) => set({ coverSide: v })} />}
                {product === "spring" && <Seg label="인쇄 방식" v={o.paper} opts={[["copy", "기본 (흰 여백 5mm)"], ["mojo", "풀페이지 (잘라서 꽉)"]]} on={(v) => set({ paper: v })} />}
                {isBook && <Seg label="넘기는 방향" v={topE ? "t" : "l"} opts={topOnly ? [["t", "위로 (상철)"]] : [["l", "옆으로"], ["t", "위로"]]} on={(v) => setTop(v === "t")} />}
                {product === "saddle" && src.main?.spread && (
                  <Seg<string>
                    label="판 순서 (두 쪽이 붙은 파일)"
                    v={o.split === "auto" ? (src.main.spread.sure ? src.main.spread.order : "none") : o.split}
                    opts={[["print", "인쇄용 판"], ["read", "펼침면 순서"], ["seq", "1·2 | 3·4"], ["none", "안 나눔"]]}
                    on={(v) => set({ split: v as Order | "none" })}
                  />
                )}
                {PAPER_OF[product].length > 0 && (
                  <label className={"pv-opt pv-size" + (product === "perfect" ? " pv-up1" : "")}>
                    <span>{product === "perfect" ? "내지 종이 (책등 두께 · 질감)" : "종이 (질감)"}</span>
                    <select value={o.inner} onChange={(e) => set({ inner: e.target.value, coat: o.coat && canCoat(e.target.value) })}>
                      {PAPER_OF[product].filter((x) => product !== "saddle" || !main || main.n <= SADDLE_CHANGE_MAX || SADDLE_THICK_OK.includes(x)).map((x) => <option key={x} value={x}>{paperName(x)}</option>)}
                    </select>
                  </label>
                )}
                {product === "perfect" && main && cfS && (
                  <div className="pv-sbox" aria-live="polite">
                    <span>책등(세네카)</span>
                    <strong>{spineT.toFixed(1)}<i>mm</i></strong>
                    <small>내지 {innerN}쪽 {o.side === "both" ? "양면" : "단면"} · 종이 {innerS}장{guessTh(o.inner) ? " · 어림값" : ""}</small>
                    <p>표지를 한 장으로 이어 만드실 때 <b>{cfS}mm</b><br />(재단 여백 3mm 포함)</p>
                    <button type="button" onClick={copySpine}>{cp ? "복사했어요" : "복사"}</button>
                  </div>
                )}
                {product === "perfect" && !main && <a className="pv-calc" href="/spine/" target="_blank" rel="noopener">파일 만들기 전이라면 책등 계산기 <Arrow /></a>}
                {product !== "perfect" && product !== "card" && product !== "leaflet" && canCoat(o.inner) && <Seg label={product === "saddle" ? "표지 코팅" : "코팅"} v={o.coat ? "y" : "n"} opts={[["n", "없음"], ["y", "무광코팅"]]} on={(v) => set({ coat: v === "y" })} />}
                {product === "leaflet" && <Seg label="접는 방법" v={o.fold} opts={FOLDS.map((x) => [x, x])} on={(v) => set({ fold: v })} />}
                {canLeaf && <Seg label="파일 한 쪽이 무엇인가요?" v={leaf ? "p" : "s"} opts={[["p", "접은 한 면"], ["s", "펼친 전체"]]} on={(v) => set({ split: v === "p" ? "auto" : "none" })} />}
                {sizeOpts.length > 0 && (
                  <label className="pv-opt pv-size">
                    <span>{product === "leaflet" ? "완성 크기 (펼쳤을 때)" : "완성 크기"}</span>
                    <select value={o.size} onChange={(e) => set({ size: e.target.value, fit: "in" })}>
                      <option value="auto">파일 크기대로{trim?.name && o.size === "auto" ? ` (${trim.name})` : ""}</option>
                      {sizeOpts.map((s) => (
                        <option key={s} value={s}>
                          {product === "card" && s !== "명함" ? "명함" : s} ({SIZES[s].join("×")}mm)
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {(trim?.fit || mixed) && <Seg label="비율이 달라요. 어떻게 맞출까요?" v={o.fit} opts={[["in", "여백 두고 다 보이게"], ["fill", "꽉 채우기 (잘림)"]]} on={(v) => set({ fit: v })} />}
              </div>
            </div>

            <div className="pv-left">
            <div className={"pv-stage" + (big ? " big" : "") + (mode === "3d" && main && up && desk === "none" ? " up" : mode === "3d" && main && desk !== "none" ? " desk" : "")} ref={stage} tabIndex={0} onKeyDown={keys} aria-label="미리보기" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), load("main", [...e.dataTransfer.files]))}>
              {!main && (
                <div className="pv-empty">
                  <svg viewBox="0 0 120 84" aria-hidden="true">
                    <path d="M60 16C48 7 28 6 10 10v58c18-4 38-3 50 6 12-9 32-10 50-6V10C92 6 72 7 60 16Z" />
                    <path d="M60 16v58M22 24c10-1 20 0 28 4M22 36c10-1 20 0 28 4M70 28c8-4 18-5 28-4M70 40c8-4 18-5 28-4" />
                  </svg>
                  <b>{product === "perfect" ? "내지 PDF를 여기에 놓아 주세요" : "PDF를 여기에 놓아 주세요"}</b>
                  <span>JPG · PNG 그림도 돼요</span>
                  <div>
                    <label className="btn btn-accent" htmlFor="pv-main">
                      파일 고르기
                    </label>
                    <button type="button" className="pv-ghost" onClick={demo}>
                      예시로 먼저 보기
                    </button>
                  </div>
                </div>
              )}
              <div className="pv-3d" ref={host} hidden={!main || mode !== "3d"} />
              {main && mode === "flat" && trim && (
                <div className="pv-pz" ref={flats}>
                <div className={"pv-flats" + (isBook ? " two" : "")}>
                  {isBook && built ? (
                    built.wrap && (cur === 0 || cur === total) ? (
                      flatOf({ slot: "cover", page: 0 }, "l")
                    ) : (
                      <>
                        {cur > 0 && flatOf(L, "r")}
                        {cur < total && flatOf(R, "l")}
                      </>
                    )
                  ) : (
                    paper && Array.from({ length: product === "card" ? Math.min(per, paper.n - first) : Math.min(paper.n, product === "leaflet" ? 2 : 1) }, (_, k) => {
                      const i = product === "card" ? first + k : product === "leaflet" ? k : Math.min(cur, paper.n - 1);
                      const pn = leaf ? leaf.sides[k].map((p) => (p < 0 ? "빈 면" : `${p + 1}쪽`)).join(" | ") : `${k + 1}쪽`;
                      const sd = isZ(o.fold) ? ["앞면", "뒷면"] : ["겉면", "안쪽면"];
                      return <Flat hi={hi} tone={tone} key={paper.id + i} src={paper} i={i} trim={leaf ? trim : trims[i] || trim} info={leaf ? sideInfo(leaf, i, info.main) : info.main[i]} title={product === "leaflet" ? `${sd[k]} (${pn})` : product === "card" ? `${k ? "뒷면" : "앞면"} (${i + 1}쪽)` : `${i + 1}쪽`} folds={folds ? { x: foldLines(k ? folds.back : folds.front), w: k ? folds.back : folds.front, n: folds.names[k ? 1 : 0] } : undefined} />;
                    })
                  )}
                </div>
                </div>
              )}
              {main && !(mode === "3d" && (busy3 || up)) && <span className="pv-hint">{mode === "flat" ? "휠로 확대 · 끌어서 옮기기" : "휠로 확대 · 끌어서 돌리기 (확대하면 옮기기)"}</span>}
              {main && (
                <div className="pv-mode" role="group" aria-label="보는 방법">
                  <button type="button" aria-pressed={mode === "3d"} disabled={no3d} onClick={() => setMode("3d")}>
                    {isBook ? "책으로 보기" : product === "leaflet" ? "접어 보기" : "입체로 보기"}
                  </button>
                  <button type="button" aria-pressed={mode === "flat"} onClick={() => setMode("flat")}>
                    재단선 보기
                  </button>
                  {canAll && <button type="button" onClick={() => setAll(true)}>전체 보기</button>}
                </div>
              )}
              {main && mode === "3d" && spec.length > 0 && film !== "run" && (
                <dl className={"pv-spec" + (desk === "none" ? " ink" : "")} aria-hidden="true">
                  {spec.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              )}
              {main && isBook && built && mode === "3d" && !up && !film && cur === firstAt && cur < total && (
                <div className="pv-look1" key={main.id} aria-live="polite">
                  <p><b>{topE ? "위 · 아래" : "왼쪽 · 오른쪽"}</b> 쪽이 맞는지 꼭 확인해 보세요</p>
                  {sidesOf(cur).map((t, i) => <span key={i} ref={tagRef(i)}><em style={{ animationDelay: ".7s" }}>{t}</em></span>)}
                </div>
              )}
              {main && foldTags && built && mode === "3d" && !film && (
                <div className={"pv-look1 pv-crease" + (crease ? "" : " off")} key={main.id + o.fold}>
                  {crease && cur < 0.5 && <p><b>분홍 선</b>이 접히는 자리예요. 디자인과 맞는지 확인해 보세요</p>}
                  {folds!.front.map((_, i) => (
                    <span key={"p" + i} ref={tagRef(i)}>
                      {foldTags.panels.map((s, k) => <em key={k} className={k ? "in" : "out"}><b>{+s[i][1].toFixed(1)}mm</b>{s[i][0]}</em>)}
                    </span>
                  ))}
                  {folds!.front.slice(1).map((_, i) => (
                    <span key={"l" + i} className="ln" ref={tagRef(folds!.front.length + i)}>
                      {foldTags.off.map((s, k) => {
                        const bad = s[i] !== undefined && Math.abs(s[i]!) > 0.9;
                        return <em key={k} className={(k ? "in" : "out") + (bad ? " bad" : "")}>{bad ? <><b>접는 선</b>{Math.abs(s[i]!).toFixed(1)}mm 어긋남</> : "접는 선"}</em>;
                      })}
                    </span>
                  ))}
                </div>
              )}
              {main && mode === "3d" && !busy3 && <img className="pv-logo" src="/assets/logo-dain.svg" alt="" />}
              {main && mode === "3d" && up && (
                <div className="pv-tools">
                <span className="pv-spn">
                  {product === "perfect" ? <><b>책등 약 {spineT.toFixed(1)}mm</b><i> {paperName(o.inner)} · 종이 {innerS}장{built?.art ? "" : " · 앞표지와 비슷한 색으로 채워요"}</i></> : product === "saddle" ? "접힌 등 쪽에 호치케스 두 방이 보여요" : "검정 트윈링이 끼워진 모습이에요"}
                </span>
                  <button type="button" onClick={() => view.current?.stand("front")}>앞표지</button>
                  <button type="button" onClick={() => view.current?.stand("spine")}>책등</button>
                  <button type="button" onClick={() => view.current?.stand("back")}>뒤표지</button>
                  <button type="button" aria-pressed={up === "spin"} onClick={() => view.current?.spin(up !== "spin")}>{up === "spin" ? "멈추기" : "돌려 보기"}</button>
                  <button type="button" onClick={savePic}>사진 저장</button>
                  <button type="button" onClick={() => setFilm("open")}>영상 저장</button>
                  <button type="button" onClick={() => view.current?.home()}>책 눕히기</button>
                </div>
              )}
              {main && mode === "3d" && !up && (
                <div className="pv-tools">
                  {isBook && <button type="button" className="hot" onClick={() => view.current?.stand("front", true, true)}>360° · 책등 보기</button>}
                  <button type="button" onClick={() => view.current?.zoom(0.78)} aria-label="크게">＋</button>
                  <button type="button" onClick={() => view.current?.zoom(1.28)} aria-label="작게">－</button>
                  <button type="button" onClick={() => view.current?.home(true, true)}>위에서</button>
                  {desk !== "none" && <button type="button" onClick={() => view.current?.home(true, "room")}>방에서</button>}
                  <button type="button" onClick={() => view.current?.home()}>처음 자리</button>
                  {foldTags && <button type="button" aria-pressed={crease} onClick={() => { view.current?.showCreases(!crease); setCrease(!crease); }}>{crease ? "접는 선 숨기기" : "접는 선 보기"}</button>}
                  <button type="button" onClick={() => view.current?.feel()}>종이 질감</button>
                  <button type="button" onClick={savePic}>사진 저장</button>
                  <button type="button" onClick={() => setFilm("open")}>영상 저장</button>
                </div>
              )}
              {main && mode === "flat" && (
                <div className="pv-tools">
                  <button type="button" onClick={() => pz.current?.zoom(1.4)} aria-label="크게">＋</button>
                  <button type="button" onClick={() => pz.current?.zoom(1 / 1.4)} aria-label="작게">－</button>
                  <button type="button" onClick={() => pz.current?.reset()}>처음 자리</button>
                </div>
              )}
              {main && mode === "3d" && (
                <button type="button" className={"pv-snd" + (sound ? " on" : "")} aria-pressed={sound} onClick={() => { if (sound) setSound(false); else if (soundOn()) { setSound(true); flipSound(); } }}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5H4z" />{sound ? <path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.8 6.4a7.8 7.8 0 0 1 0 11.2" /> : <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />}</svg>
                  {sound ? "소리 켜짐" : "소리 꺼짐"}
                </button>
              )}
              {main && mode === "3d" && film && <FilmBox name={saveName} view={() => view.current} text={{ rows: spec, sides: isBook ? sidesOf : undefined, folds: foldTags, loose: !isBook && !foldTags }} onClose={() => setFilm("")} onRun={(on) => setFilm(on ? "run" : "open")} />}
              {main && <button type="button" className="pv-big" onClick={() => setBig(!big)}>{big ? "작게" : "크게 보기"}</button>}
              {big && isBook && mode === "3d" && (
                <>
                  <button type="button" className="pv-side-l" onClick={() => turn(-1)} disabled={cur <= 0} aria-label="앞 장">‹</button>
                  <button type="button" className="pv-side-r" onClick={() => turn(1)} disabled={cur >= total} aria-label="다음 장">›</button>
                </>
              )}
              {busy3 && mode === "3d" && <span className="pv-busy">그림을 불러오는 중…</span>}
              {all && canAll && trim && (
                <Overview list={spreads} cur={product === "card" ? first : cur} ar={trim.W / trim.H} tone={tone} top={topE} onClose={() => setAll(false)} onPick={(i) => {
                  setAll(false);
                  if (isBook) view.current?.goto(i);
                  setCur(product === "card" ? Math.floor(i / per) : i);
                }} />
              )}
              {sample && main && <span className="pv-tag">예시 파일</span>}
            </div>

            {main && (
              <div className="pv-bar">
                {isBook ? (
                  <>
                    <button type="button" onClick={() => turn(-1)} disabled={cur <= 0} aria-label="앞으로">‹</button>
                    <input type="range" min={0} max={total} value={Math.min(cur, total)} onChange={(e) => turn(Number(e.target.value) - cur)} aria-label="쪽 옮기기" aria-valuetext={where} />
                    <button type="button" onClick={() => turn(1)} disabled={cur >= total} aria-label="다음으로">›</button>
                    <b aria-live="polite">{where}</b>
                    {product === "saddle" && mode === "3d" && <button type="button" className="pv-mid" onClick={() => turn(total / 2 - cur)}>철침 보기</button>}
                  </>
                ) : mode === "flat" ? (
                  loose && units > 1 ? (
                    <>
                      <button type="button" onClick={() => setCur(Math.max(0, cur - 1))} disabled={cur <= 0} aria-label="앞 쪽">‹</button>
                      <b>{Math.min(cur, units - 1) + 1} / {units}{product === "card" ? "종" : "쪽"}</b>
                      <button type="button" onClick={() => setCur(Math.min(units - 1, cur + 1))} disabled={cur >= units - 1} aria-label="다음 쪽">›</button>
                    </>
                  ) : (
                    <Legend fold={product === "leaflet"} bleed={!!trim && (trim.x > 0.4 || trim.y > 0.4)} hole={false} />
                  )
                ) : (
                  <>
                    {product === "leaflet" && (
                      <>
                        {(isZ(o.fold) ? [["접은 앞", 1, 0], ["펼친 앞면", 0, 0], ["접은 뒤", 1, 1], ["펼친 뒷면", 0, 1]] : [["앞표지", 1, 0], ["안쪽 펼치기", 0, 0], ["뒤표지", 1, 1], ["겉면 펼치기", 0, 1]] as [string, number, number][]).map(([n, a, b]) => (
                          <button key={n} type="button" className="t" onClick={() => view.current?.pose2(a as number, b as number)}>{n}</button>
                        ))}
                      </>
                    )}
                    {product === "card" && units > 1 && (
                      <>
                        <button type="button" onClick={() => setCur(Math.max(0, cur - 1))} disabled={cur <= 0} aria-label="앞 명함">‹</button>
                        <b>{Math.min(cur, units - 1) + 1} / {units}종</b>
                        <button type="button" onClick={() => setCur(Math.min(units - 1, cur + 1))} disabled={cur >= units - 1} aria-label="다음 명함">›</button>
                      </>
                    )}
                    {product !== "leaflet" && <button type="button" className="t" onClick={() => view.current?.flip()}>뒤집기</button>}
                  </>
                )}
              </div>
            )}
            {main && mode === "flat" && (isBook || (loose && units > 1)) && (
              <div className="pv-bar pv-leg">
                <Legend fold={!!built?.wrap && (cur === 0 || cur === total)} bleed={!!trim && (trim.x > 0.4 || trim.y > 0.4)} hole={product === "spring" && !topE} bare={bare} />
              </div>
            )}

              {main && (
                <div className="pv-look">
                  <div role="group" aria-label="색 보기">
                    <span>색</span>
                    {([["print", "인쇄 색"], ["screen", "화면 색"], ["gray", "흑백 인쇄"]] as [Tone, string][]).map(([k, n]) => <button key={k} type="button" aria-pressed={tone === k} onClick={() => setTone(k)}>{n}</button>)}
                  </div>
                  {mode === "3d" && (
                    <div role="group" aria-label="배경">
                      <span>배경</span>
                      {DESKS.map(([k, n]) => <button key={k} type="button" aria-pressed={desk === k} onClick={() => pickDesk(k)}>{n}</button>)}
                    </div>
                  )}
                </div>
              )}
            </div>

            <aside className="pv-res" aria-live="polite">
              {!main && !cover ? (
                <>
                  <h2>이런 걸 찾아 드려요</h2>
                  <ul className="pv-can">
                    <li>끝에 딱 붙어서 잘릴 수 있는 글자</li>
                    <li>중철 4의 배수, 스프링 50장 같은 쪽수 규칙</li>
                    <li>크기나 방향이 다른 쪽, 표지와 내지 크기 차이</li>
                    <li>리플렛 접는 선과 디자인이 어긋난 자리</li>
                    <li>바뀐 쪽 순서, 많이 흐린 사진</li>
                    <li>빠진 글꼴, 글꼴에 없는 글자, 오버프린트, 별색</li>
                  </ul>
                </>
              ) : (
                <>
                  <h2 className={checking ? "" : nBad ? "bad" : nWarn ? "warn" : "ok"}>
                    {checking ? `살펴보는 중이에요 (${doneN} / ${allN}쪽)` : nBad ? `고칠 곳이 ${nBad}가지 있어요` : nWarn ? `확인할 곳이 ${nWarn}가지 있어요` : "눈에 띄는 문제가 없어요"}
                  </h2>
                  {checking && <i className="pv-prog"><b style={{ width: `${(doneN / Math.max(1, allN)) * 100}%` }} /></i>}
                  <ul className="pv-list">
                    {issues.map((x, i) => (
                      <li key={x.t + i} className={x.lv}>
                        <em>{Mk[x.lv]}</em>
                        <b>{x.t}</b>
                        {x.d && <p>{x.d}</p>}
                        {x.at && <Pages at={x.at} go={jump} />}
                        {x.size && (
                          <div className="pv-pages">
                            <button type="button" onClick={() => set({ size: x.size! })}>{x.size}에 맞춰 보기</button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="pv-note">자동 검사는 참고용이라 모든 실수를 찾지는 못해요. 색과 내용, 오타는 꼭 직접 확인해 주세요.</p>
                  <p className="pv-note">{sample ? "예시 파일이라 주문서로 넘길 수 없어요. 내 파일을 넣어 주세요." : "크기 · 쪽수 · 권수와 검사 결과가 주문서에 자동으로 들어가요. 파일은 카톡으로 따로 보내 주세요."}</p>
                </>
              )}
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
function Legend({ fold, bleed, hole, bare }: { fold: boolean; bleed: boolean; hole: boolean; bare?: boolean }) {
  return (
    <ul className="pv-legend">
      {bare ? <li className="white">인쇄되지 않는 흰 여백 5mm</li> : <><li className="cut">자르는 선</li><li className="risk">너무 끝인 자리 (1mm)</li></>}
      {bleed && <li className="out">잘려 나가는 여백</li>}
      {fold && <li className="fold">접는 선</li>}
      {hole && <li className="hole">스프링 구멍</li>}
    </ul>
  );
}
function Pages({ at, go }: { at: NonNullable<Issue["at"]>; go: (s: SlotId, p: number) => void }) {
  const [all, setAll] = useState(false);
  const ps = all ? at.pages : at.pages.slice(0, 8);
  return (
    <div className="pv-pages">
      {ps.map((p) => (
        <button key={p} type="button" onClick={() => go(at.slot, p - 1)}>
          {at.slot === "cover" ? "표지 " : ""}
          {p}쪽 보기
        </button>
      ))}
      {at.pages.length > ps.length && (
        <button type="button" className="more" onClick={() => setAll(true)}>
          외 {at.pages.length - ps.length}쪽
        </button>
      )}
    </div>
  );
}

export function PreviewRoot() {
  return (
    <Shell>
      <PreviewView />
    </Shell>
  );
}
