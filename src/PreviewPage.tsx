// 파일 검사 · 책 미리보기 (/preview/) — 손님 기기 안에서만 파일을 열어 책 모양으로 보여 주고 간단한 실수를 알려 줌
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Arrow } from "./App";
import { Shell } from "./ServicePage";
import { FileError, openFiles, openSample, type Src } from "./book/source";
import { analyze, dangers, foldLines, judge, PAGE_TH, panelsOf, planCover, SAFE, SIZES, trimOf, type Box, type Issue, type Opts, type PageInfo, type Product, type Trim } from "./book/checks";
import type { Face, Model, Sheet, View3D } from "./book/view3d";

const PRODUCTS: { id: Product; name: string; sub: string; slug: string; sizes: string[] }[] = [
  { id: "perfect", name: "무선제본", sub: "표지 + 내지", slug: "perfect-binding", sizes: ["A4", "A5", "B5", "B6"] },
  { id: "spring", name: "스프링제본", sub: "PDF 하나", slug: "spring-binding", sizes: ["A4"] },
  { id: "saddle", name: "중철제본", sub: "PDF 하나", slug: "saddle-stitch", sizes: ["A4", "A5", "B5", "B6"] },
  { id: "leaflet", name: "리플렛", sub: "접는 선 확인", slug: "postcard-invitation", sizes: ["A4", "A3", "A5", "B4", "B5", "B6"] },
  { id: "sheet", name: "포스터 · 전단 · 명함", sub: "재단선 확인", slug: "poster", sizes: ["B2", "A2", "B3", "A3", "A4", "A5", "B4", "B5", "B6", "A6", "명함"] },
];
const FOLDS = ["3단 접지", "반접지", "3단 병풍", "4단 병풍"];
const DEF: Opts = { size: "auto", side: "both", coverSide: "one", paper: "copy", fold: "3단 접지", joined: false, fit: "in" };
type SlotId = "cover" | "main";
type Ref = { slot: SlotId; page: number } | null;

// ── 한 면 그림 만들기 ──
type FaceOpt = { W: number; H: number; spine?: "l" | "r"; margin?: boolean; holes?: boolean; film?: boolean; top?: boolean };
function face(src: Src, i: number, crop: Box, o: FaceOpt): Face {
  const key = [src.id, i, crop.x, crop.y, crop.w, crop.h, JSON.stringify(o)].join("|");
  return {
    key,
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
      if (o.margin) {
        g.strokeStyle = "#fff";
        g.lineWidth = 6 * s;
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
    g.fillStyle = "rgba(244,246,250,.3)";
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
function blankFace(key: string, o: FaceOpt, color = "#ffffff"): Face {
  if (!o.spine) return { key, color };
  return {
    key: "blank|" + key + JSON.stringify(o) + color,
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

type Built = { model: Model; f: Ref[]; b: Ref[]; wrap: boolean };
async function build(product: Product, o: Opts, top: boolean, main: Src, mt: Trim, cover: Src | null, ct: Trim | null): Promise<Built> {
  const W = mt.W;
  const H = mt.H;
  const cropM: Box = { x: mt.x, y: mt.y, w: mt.w, h: mt.h };
  if (product === "leaflet" || product === "sheet") {
    const ps = product === "leaflet" ? panelsOf(o.fold, W) : panelsOf("", W);
    const fo = { W, H };
    return {
      model: {
        kind: "fold", W, H,
        // 안쪽면을 위로 놓고 접음. 낱장은 1쪽이 위
        panels: ps.back,
        inner: product === "sheet" ? face(main, 0, cropM, fo) : main.n > 1 ? face(main, 1, cropM, fo) : { key: "wi", color: "#fff" },
        outer: product === "sheet" ? (main.n > 1 ? face(main, 1, cropM, fo) : { key: "wo", color: "#fff" }) : face(main, 0, cropM, fo),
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
    const fo: FaceOpt = { W, H, top, holes: spring, film: spring && outer, spine: spring || !outer || product === "perfect" ? (right ? "l" : "r") : undefined, margin: spring && o.paper === "copy" };
    return r ? face(main, r.page, cropM, fo) : blankFace("b", fo);
  };
  const sheets: Sheet[] = f.map((r, i) => ({ f: mk(r, true, i), b: mk(b[i], false, i), th: PAGE_TH }));
  let spine: Face | undefined;
  let wrap = false;
  if (product === "perfect") {
    const plan = planCover(cover, W, H, o.coverSide);
    const T = sheets.length * PAGE_TH + 0.5;
    const fo: FaceOpt = { W, H, top };
    const inn = (right: boolean, src?: Src, page = 0, crop?: Box): Face => {
      const q: FaceOpt = { ...fo, spine: right ? "l" : "r" };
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
      const c = await s.draw(page, 160);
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
        const base = face(cover, 0, sc, { W: plan.spine, H });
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
  return { model: { kind: "book", W: top ? H : W, H: top ? W : H, sheets, binding: product as any, spine, top }, f, b, wrap };
}

// ── 평면 · 재단선 보기 ──
function Flat({ src, i, trim, info, folds, spine, wrap, title }: { src: Src; i: number; trim: Trim; info?: PageInfo | null; folds?: { x: number[]; w: number[]; n: string[] }; spine?: "l" | "r"; wrap?: { spine: number; bleed: number }; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const z = src.size(i);
  useEffect(() => {
    let on = true;
    const el = box.current;
    if (!el) return;
    src.draw(i, Math.min(2200, Math.max(z.w, z.h) > 320 ? 2000 : 1500)).then((c) => {
      if (!on) return;
      el.replaceChildren(c);
    }).catch(() => {});
    return () => {
      on = false;
    };
  }, [src, i]);
  const t = trim;
  const s = SAFE / t.k;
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
        <path className="risk" fillRule="evenodd" d={`M${t.x} ${t.y}H${t.x + t.w}V${t.y + t.h}H${t.x}ZM${t.x + s} ${t.y + s}V${t.y + t.h - s}H${t.x + t.w - s}V${t.y + s}Z`} />
        <rect className="cut" x={t.x} y={t.y} width={t.w} height={t.h} strokeWidth={u * 0.22} />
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

function Drop({ id, label, hint, src, onFiles, onClear, busy, err }: { id: string; label: string; hint: string; src: Src | null; onFiles: (f: File[]) => void; onClear: () => void; busy: boolean; err: string }) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFiles([...e.dataTransfer.files]);
  };
  return (
    <div className={"pv-drop" + (over ? " over" : "") + (src ? " has" : "") + (err ? " err" : "")} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={drop}>
      <input id={id} type="file" multiple accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={(e) => (onFiles([...(e.target.files || [])]), (e.target.value = ""))} />
      <label htmlFor={id}>
        <b>{label}</b>
        <span>{busy ? "파일을 여는 중이에요…" : src ? `${src.name} · ${src.n}쪽` : hint}</span>
        <em>{src ? "바꾸기" : "파일 고르기"}</em>
      </label>
      {src && (
        <button type="button" onClick={onClear} aria-label={`${label} 빼기`}>
          ×
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  );
}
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
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<View3D | null>(null);
  const live = useRef(src);
  live.current = src;
  const P = PRODUCTS.find((x) => x.id === product)!;
  const set = (x: Partial<Opts>) => setO((v) => ({ ...v, ...x }));
  const main = src.main;
  const cover = product === "perfect" ? src.cover : null;

  // 주소에 ?item= 이 있으면 그 품목부터
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("item");
    const p = PRODUCTS.find((x) => x.id === q || x.slug === q || (q === "flyer-leaflet" || q === "business-card" ? x.id === "sheet" : false));
    if (p) setProduct(p.id);
    return () => {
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
  const load = async (k: SlotId, files: File[]) => {
    if (!files.length) return;
    setOpen(k);
    try {
      const s = await openFiles(files);
      setSample(false);
      if (sample) put(k === "main" ? "cover" : "main", null);
      put(k, s);
      if (k === "cover" && s.n === 4) set({ coverSide: "both" });
      if (k === "cover") set({ joined: false });
      if (k === "main") set({ fit: "in" });
    } catch (e) {
      setErr((v) => ({ ...v, [k]: e instanceof FileError ? e.message : "파일을 열지 못했어요. 다른 파일로 해 보시거나 카톡으로 보내 주세요." }));
    }
    setOpen("");
  };
  const demo = () => {
    setSample(true);
    setO(DEF);
    setTop(false);
    put("cover", product === "perfect" ? openSample("cover") : null);
    put("main", openSample(product === "perfect" || product === "spring" ? "inner" : product === "saddle" ? "booklet" : product === "leaflet" ? "leaflet" : "poster"));
  };
  const pick = (p: Product) => {
    if (p === product) return;
    setProduct(p);
    setCur(0);
    setTop(false);
    set({ size: "auto", joined: false });
    setMode(p === "sheet" ? "flat" : "3d");
    if (sample) {
      put("cover", null);
      put("main", null);
      setSample(false);
    }
  };

  const trim = useMemo(() => {
    if (!main) return null;
    const z = main.size(0);
    return trimOf(z.w, z.h, o.size, main.kind === "img", P.sizes.includes("A5") ? P.sizes : ["A4", "A5", "B5", "B6"], main.mark, o.fit);
  }, [main, o.size, o.fit, product]);
  const plan = useMemo(() => planCover(cover, trim?.W || 210, trim?.H || 297, o.coverSide), [cover, trim, o.coverSide]);
  const coverTrim = useMemo<Trim | null>(() => {
    if (!cover) return null;
    const z = cover.size(0);
    if (plan.mode === "wrap") return { x: plan.bleed, y: plan.bleed, w: z.w - 2 * plan.bleed, h: z.h - 2 * plan.bleed, W: z.w, H: z.h, name: "표지", bleed: plan.cut, k: 1, marks: !!cover.mark?.marks };
    return trimOf(z.w, z.h, trim?.name || "auto", cover.kind === "img", ["A4", "A5", "B5", "B6"], cover.mark, o.fit);
  }, [cover, plan, trim, o.fit]);

  // 쪽마다 살펴보기 (한 쪽씩, 화면이 멈추지 않게)
  const run = useCallback((k: SlotId, s: Src | null, t: Trim | null, lines: boolean) => {
    let on = true;
    if (!s || !t) {
      setInfo((v) => ({ ...v, [k]: [] }));
      return () => {};
    }
    const arr: (PageInfo | null)[] = Array(s.n).fill(null);
    setInfo((v) => ({ ...v, [k]: arr.slice() }));
    (async () => {
      let shown = performance.now();
      for (let i = 0; i < s.n && on; i++) {
        try {
          arr[i] = await analyze(s, i, t, lines);
        } catch {
          const z = s.size(i);
          arr[i] = { w: z.w, h: z.h, blank: false, text: [], blobs: [], edgeInk: 0, dpi: null, num: [], noFont: false, vlines: [] };
        }
        if (on && (i === s.n - 1 || performance.now() - shown > 400)) {
          shown = performance.now();
          const snap = arr.slice();
          setInfo((v) => ({ ...v, [k]: snap }));
        }
        await new Promise((r) => setTimeout(r, 0));
      }
    })();
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => run("main", main, trim, product === "leaflet"), [main, trim, product]);
  useEffect(() => run("cover", cover, coverTrim, false), [cover, coverTrim]);

  // 3D 만들기
  useEffect(() => {
    if (!main || !trim) {
      setBuilt(null);
      return;
    }
    let on = true;
    build(product, o, top, main, trim, cover, coverTrim).then((x) => on && setBuilt(x)).catch(() => {});
    return () => {
      on = false;
    };
  }, [main, cover, trim, coverTrim, product, o.side, o.coverSide, o.paper, o.fold, o.joined, top]);
  const lastMain = useRef("");
  useEffect(() => {
    if (!built) {
      view.current?.dispose();
      view.current = null;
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
          lastMain.current = "";
        } catch {
          setNo3d(true);
          setMode("flat");
          return;
        }
      }
      const id = (main?.id || "") + product;
      view.current.set(built.model, lastMain.current === id);
      lastMain.current = id;
    })();
    return () => {
      on = false;
    };
  }, [built]);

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
    () => (main || cover ? judge(product, o, main && trim ? { src: main, trim, pages: info.main } : null, cover && coverTrim ? { src: cover, trim: coverTrim, pages: info.cover } : null, plan) : []),
    [product, o, main, cover, trim, coverTrim, info, plan],
  );
  const doneN = info.main.filter(Boolean).length + info.cover.filter(Boolean).length;
  const allN = info.main.length + info.cover.length;
  const checking = doneN < allN;
  const nBad = issues.filter((x) => x.lv === "bad").length;
  const nWarn = issues.filter((x) => x.lv === "warn").length;

  // 파일이 처음 열리면 미리보기가 한눈에 보이게
  const had = useRef(false);
  useEffect(() => {
    if (main && !had.current && innerWidth > 1020) document.querySelector(".pv-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
    had.current = !!main;
  }, [main]);

  const jump = (slot: SlotId, page: number) => {
    setMode("flat");
    if (isBook && built) {
      const hit = (a: Ref[]) => a.findIndex((r) => r && r.slot === slot && r.page === page);
      const i = hit(built.f);
      const j = hit(built.b);
      const to = i >= 0 ? i : j >= 0 ? j + 1 : cur;
      view.current?.goto(to);
      setCur(to);
    } else setCur(page);
    stage.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // 지금 펼쳐진 쪽
  const L: Ref = built && isBook && cur > 0 ? built.b[cur - 1] ?? null : null;
  const R: Ref = built && isBook && cur < total ? built.f[cur] ?? null : null;
  const pname = (r: Ref, left: boolean) => (r ? (r.slot === "cover" ? "표지" : `${r.page + 1}쪽`) : left ? (cur === 0 ? "" : "빈 면") : cur === total ? "" : "빈 면");
  const where = !isBook ? "" : cur === 0 ? "앞표지" : cur === total ? "뒤표지" : [pname(L, true), pname(R, false)].filter(Boolean).join(" · ");
  const flatOf = (r: Ref, side: "l" | "r") => {
    if (!r) return <div className="pv-flat pv-none" style={{ ["--ar" as any]: (trim?.W || 1) / (trim?.H || 1), aspectRatio: `${trim?.W} / ${trim?.H}` }}><span>빈 면</span></div>;
    const s = r.slot === "cover" ? cover : main;
    const t = r.slot === "cover" ? coverTrim : trim;
    if (!s || !t || r.page >= s.n) return null;
    return <Flat key={s.id + r.page} src={s} i={r.page} trim={t} info={info[r.slot][r.page]} spine={product === "spring" && !top ? side : undefined} wrap={r.slot === "cover" && plan.mode === "wrap" ? plan : undefined} title={r.slot === "cover" ? (plan.mode === "wrap" ? "뒤표지 · 책등 · 앞표지" : `표지 ${r.page + 1}쪽`) : `${r.page + 1}쪽`} />;
  };
  const folds = trim && product === "leaflet" ? panelsOf(o.fold, trim.W) : null;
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

          <div className="pv-grid">
            <div className="pv-files">
              {product === "perfect" && <Drop id="pv-cover" label="표지" hint="앞면 1쪽, 앞뒤 2쪽, 이어진 한 장 모두 돼요" src={src.cover} busy={open === "cover"} err={err.cover} onFiles={(f) => load("cover", f)} onClear={() => put("cover", null)} />}
              <Drop
                id="pv-main"
                label={product === "perfect" ? "내지" : product === "leaflet" ? "리플렛 파일" : product === "sheet" ? "인쇄할 파일" : "표지부터 끝까지 PDF 하나"}
                hint={product === "perfect" ? "1쪽부터 순서대로 PDF 하나로 넣어 주세요" : product === "leaflet" ? "1쪽은 겉면, 2쪽은 안쪽면이에요" : product === "sheet" ? "PDF, JPG, PNG를 넣어 주세요" : "표지와 내지가 하나로 된 PDF를 넣어 주세요"}
                src={main}
                busy={open === "main"}
                err={err.main}
                onFiles={(f) => load("main", f)}
                onClear={() => put("main", null)}
              />
              <div className="pv-opts">
                {(product === "perfect" || product === "spring") && <Seg label={product === "perfect" ? "내지 인쇄" : "인쇄"} v={o.side} opts={[["both", "양면"], ["one", "단면"]]} on={(v) => set({ side: v })} />}
                {product === "perfect" && <Seg label="표지 인쇄" v={o.coverSide} opts={[["one", "단면"], ["both", "양면"]]} on={(v) => set({ coverSide: v })} />}
                {product === "perfect" && !src.cover && main && <Seg label="표지가 내지 파일 안에 있나요?" v={o.joined ? "y" : "n"} opts={[["n", "따로예요"], ["y", "같이 있어요"]]} on={(v) => set({ joined: v === "y" })} />}
                {product === "spring" && <Seg label="종이" v={o.paper} opts={[["copy", "복사용지 80g"], ["mojo", "모조지 100g"]]} on={(v) => set({ paper: v })} />}
                {isBook && <Seg label="넘기는 방향" v={top ? "t" : "l"} opts={[["l", "옆으로"], ["t", "위로"]]} on={(v) => setTop(v === "t")} />}
                {product === "leaflet" && <Seg label="접는 방법" v={o.fold} opts={FOLDS.map((x) => [x, x])} on={(v) => set({ fold: v })} />}
                {sizeOpts.length > 0 && (
                  <label className="pv-opt pv-size">
                    <span>완성 크기</span>
                    <select value={o.size} onChange={(e) => set({ size: e.target.value, fit: "in" })}>
                      <option value="auto">파일 크기대로{trim?.name && o.size === "auto" ? ` (${trim.name})` : ""}</option>
                      {sizeOpts.map((s) => (
                        <option key={s} value={s}>
                          {s} ({SIZES[s].join("×")}mm)
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {trim?.fit && <Seg label="비율이 달라요. 어떻게 맞출까요?" v={o.fit} opts={[["in", "여백 두고 다 보이게"], ["fill", "꽉 채우기 (잘림)"]]} on={(v) => set({ fit: v })} />}
              </div>
            </div>

            <div className="pv-left">
            <div className="pv-stage" ref={stage} tabIndex={0} onKeyDown={keys} aria-label="미리보기" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), load("main", [...e.dataTransfer.files]))}>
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
                    main && Array.from({ length: Math.min(main.n, product === "leaflet" ? 2 : 1) }, (_, k) => {
                      const i = product === "leaflet" ? k : Math.min(cur, main.n - 1);
                      return <Flat key={main.id + i} src={main} i={i} trim={trim} info={info.main[i]} title={product === "leaflet" ? (k ? "안쪽면 (2쪽)" : "겉면 (1쪽)") : `${i + 1}쪽`} folds={folds ? { x: foldLines(k ? folds.back : folds.front), w: k ? folds.back : folds.front, n: folds.names[k ? 1 : 0] } : undefined} />;
                    })
                  )}
                </div>
              )}
              {main && (
                <div className="pv-mode" role="group" aria-label="보는 방법">
                  <button type="button" aria-pressed={mode === "3d"} disabled={no3d} onClick={() => setMode("3d")}>
                    {isBook ? "책으로 보기" : product === "leaflet" ? "접어 보기" : "입체로 보기"}
                  </button>
                  <button type="button" aria-pressed={mode === "flat"} onClick={() => setMode("flat")}>
                    재단선 보기
                  </button>
                </div>
              )}
              {main && mode === "3d" && !busy3 && <img className="pv-logo" src="/assets/logo-dain.svg" alt="" />}
              {main && mode === "3d" && (
                <div className="pv-tools">
                  <button type="button" onClick={() => view.current?.zoom(0.78)} aria-label="크게">＋</button>
                  <button type="button" onClick={() => view.current?.zoom(1.28)} aria-label="작게">－</button>
                  <button type="button" onClick={() => view.current?.home(true, true)}>위에서</button>
                  <button type="button" onClick={() => view.current?.home()}>처음 자리</button>
                </div>
              )}
              {busy3 && mode === "3d" && <span className="pv-busy">그림을 불러오는 중…</span>}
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
                  </>
                ) : mode === "flat" ? (
                  product === "sheet" && main.n > 1 ? (
                    <>
                      <button type="button" onClick={() => setCur(Math.max(0, cur - 1))} disabled={cur <= 0} aria-label="앞 쪽">‹</button>
                      <b>{Math.min(cur, main.n - 1) + 1} / {main.n}쪽</b>
                      <button type="button" onClick={() => setCur(Math.min(main.n - 1, cur + 1))} disabled={cur >= main.n - 1} aria-label="다음 쪽">›</button>
                    </>
                  ) : (
                    <Legend fold={product === "leaflet"} bleed={!!trim && (trim.x > 0.4 || trim.y > 0.4)} hole={false} />
                  )
                ) : (
                  <>
                    {product === "leaflet" && (
                      <>
                        <button type="button" className="t" onClick={() => view.current?.setFold(0)}>펼치기</button>
                        <button type="button" className="t" onClick={() => view.current?.setFold(1)}>접기</button>
                      </>
                    )}
                    <button type="button" className="t" onClick={() => view.current?.flip()}>뒤집기</button>
                  </>
                )}
              </div>
            )}
            {main && mode === "flat" && (isBook || (product === "sheet" && main.n > 1)) && (
              <div className="pv-bar pv-leg">
                <Legend fold={!!built?.wrap && (cur === 0 || cur === total)} bleed={!!trim && (trim.x > 0.4 || trim.y > 0.4)} hole={product === "spring" && !top} />
              </div>
            )}

            </div>

            <aside className="pv-res" aria-live="polite">
              {!main && !cover ? (
                <>
                  <h2>이런 걸 찾아 드려요</h2>
                  <ul className="pv-can">
                    <li>재단할 때 잘릴 수 있는 글자와 그림</li>
                    <li>중철 4의 배수, 스프링 50장 같은 쪽수 규칙</li>
                    <li>크기나 방향이 다른 쪽, 표지와 내지 크기 차이</li>
                    <li>리플렛 접는 선과 디자인이 어긋난 자리</li>
                    <li>흐리게 나올 사진, 빠진 글꼴, 바뀐 쪽 순서</li>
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
                  <a className="btn btn-accent pv-order" href={`/order/?item=${P.slug}`}>
                    {P.name.split(" ")[0]} 주문하기 <Arrow />
                  </a>
                </>
              )}
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}
function Legend({ fold, bleed, hole }: { fold: boolean; bleed: boolean; hole: boolean }) {
  return (
    <ul className="pv-legend">
      <li className="cut">자르는 선</li>
      <li className="risk">잘릴 수 있는 3mm</li>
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
