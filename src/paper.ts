// 견적서 (사장님 단가 계산기의 견적서 양식). 손님 기기 안에서만 만들고 어디로도 보내지 않음.
// 그릴 내용(ops)을 한 번 만들어 화면(canvas)과 PDF에 똑같이 그림 → PDF는 글자 · 선 모두 벡터.
import { PDFDocument, appendBezierCurve, closePath, fill, lineTo, moveTo, rgb, setFillingRgbColor, type PDFOperator } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { CONTACT } from "./site-data";
import { STAMP } from "./stamp";

export type PaperItem = { name: string; spec: string; page?: string; qty: string; amount: number | null };
export type Paper = {
  to: string;
  date: string; // YYYY-MM-DD
  items: PaperItem[];
  vat: boolean; // 부가세 10%를 더해 합계를 냄
  ceo?: string;
  addr?: string;
  stamp?: string; // 다른 도장을 쓸 때만 (data URL PNG)
  memo?: string;
  auto?: boolean; // 홈페이지에서 손님이 직접 만든 견적서
};
export const SHOP = { name: "다 인 시 스 템", reg: "205-03-58831", ceo: "한 덕 순", addr: "서울시 중구 충무로4가 1-11", biz: "제조", item: "인쇄.기획" };
const W = 794, H = 1123; // A4 (96dpi)
const FAM = "DainDoc";

export const sums = (p: Pick<Paper, "items" | "vat">) => {
  const supply = Math.floor(p.items.reduce((a, x) => a + (x.amount || 0), 0) / 10) * 10;
  const vat = p.vat ? Math.round(supply / 100) * 10 : 0;
  return { supply, vat, total: supply + vat };
};
/** 숫자 → 한글 금액 */
export function korean(n: number): string {
  if (!n) return "";
  const D = "영일이삼사오육칠팔구", U = ["", "십", "백", "천"], B = ["", "만", "억"];
  let out = "";
  for (let g = 0; n > 0; g++, n = Math.floor(n / 10000)) {
    let x = n % 10000, s = "";
    if (!x) continue;
    for (let u = 0; x > 0; u++, x = Math.floor(x / 10)) if (x % 10) s = D[x % 10] + U[u] + s;
    out = s + B[g] + out;
  }
  return `${out}원정`;
}
const won = (n: number) => n.toLocaleString("ko-KR");

// ── 글꼴: 견적서를 열 때만 받음 (나눔명조, OFL)
let fonts: Promise<[ArrayBuffer, ArrayBuffer]> | null = null;
let glyphs: Set<number> | null = null;
function loadFonts() {
  return (fonts ||= (async () => {
    const [r, b] = await Promise.all(["regular", "bold"].map(async (n) => {
      const x = await fetch(`/fonts/doc-${n}.ttf`);
      if (!x.ok) throw new Error("font");
      return x.arrayBuffer();
    }));
    for (const [d, w] of [[r, "400"], [b, "700"]] as const) document.fonts.add(await new FontFace(FAM, d.slice(0), { weight: w }).load());
    glyphs = new Set((fontkit as any).create(new Uint8Array(r)).characterSet);
    return [r, b] as [ArrayBuffer, ArrayBuffer];
  })().catch((e) => {
    fonts = null;
    throw e;
  }));
}
/** 글꼴에 없는 글자(이모지 등)는 뺌 */
const clean = (t: string) => [...t].filter((c) => glyphs!.has(c.codePointAt(0)!)).join("");

type Op =
  | { t: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; w: number; color: string }
  | { t: "text"; s: string; x: number; y: number; size: number; bold: boolean; color: string }
  | { t: "img"; src: string; x: number; y: number; w: number; h: number };

let ruler: CanvasRenderingContext2D | null = null;
const width = (s: string, size: number, bold: boolean) => {
  ruler ||= document.createElement("canvas").getContext("2d")!;
  ruler.font = `${bold ? 700 : 400} 100px ${FAM}`; // 크게 재서 줄임 (글자 크기에 따른 반올림 없이)
  return (ruler.measureText(s).width * size) / 100;
};

function layout(p: Paper): Op[] {
  const ops: Op[] = [], X0 = 42, S = 710 / 106; // 계산기 양식의 칸 너비 (합 106)
  const col = [6, 11, 11, 11, 6, 6, 9, 9, 9, 9, 10, 10].reduce<number[]>((a, w) => [...a, a[a.length - 1] + w * S], [X0]);
  const BD = "#555555", BEIGE = "#F3EDE0", BROWN = "#9B4423", INK = "#111111";
  const rect = (x: number, y: number, w: number, h: number, fill: string) => ops.push({ t: "rect", x, y, w, h, fill });
  const line = (x1: number, y1: number, x2: number, y2: number, w = 0.8, color = BD) => ops.push({ t: "line", x1, y1, x2, y2, w, color });
  const box = (x: number, y: number, w: number, h: number, bw = 0.8, color = BD) => {
    const o = bw / 2; // 모서리가 비지 않게
    line(x - o, y, x + w + o, y, bw, color), line(x - o, y + h, x + w + o, y + h, bw, color), line(x, y, x, y + h, bw, color), line(x + w, y, x + w, y + h, bw, color);
  };
  /** cy = 글자 가운데 높이, gap = 글자 사이 */
  const text = (raw: string, x: number, cy: number, size: number, o: { bold?: boolean; a?: "l" | "c" | "r"; color?: string; max?: number; gap?: number } = {}) => {
    const s = clean(raw), bold = o.bold ?? false, gap = o.gap ?? 0;
    if (!s) return;
    const wd = (z: number) => width(s, z, bold) + gap * ([...s].length - 1);
    while (o.max && size > 6 && wd(size) > o.max) size -= 0.25;
    let at = o.a === "c" ? x - wd(size) / 2 : o.a === "r" ? x - wd(size) : x;
    const y = cy + size * 0.33, color = o.color ?? INK;
    if (!gap) ops.push({ t: "text", s, x: at, y, size, bold, color });
    else for (const c of s) (c !== " " && ops.push({ t: "text", s: c, x: at, y, size, bold, color }), (at += width(c, size, bold) + gap));
  };
  const wrap = (raw: string, size: number, max: number) => {
    const out: string[] = [];
    let cur = "";
    for (const w of clean(raw).split(/(?<=\s)/)) {
      if (cur && width((cur + w).trimEnd(), size, false) > max) (out.push(cur.trim()), (cur = ""));
      cur += w;
      while (width(cur.trimEnd(), size, false) > max) {
        let k = cur.length - 1;
        while (k > 1 && width(cur.slice(0, k), size, false) > max) k--;
        out.push(cur.slice(0, k));
        cur = cur.slice(k);
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const R = col[12], mid = (a: number, b: number) => (col[a] + col[b]) / 2;
  const cell = (a: number, b: number, y: number, h: number, fill?: string) => (fill && rect(col[a], y, col[b] - col[a], h, fill), box(col[a], y, col[b] - col[a], h));
  const lab = (a: number, b: number, y: number, h: number, t: string, size = 14) => (cell(a, b, y, h, BEIGE), text(t, mid(a, b), y + h / 2, size, { bold: true, a: "c" }));
  const val = (a: number, b: number, y: number, h: number, t: string, size = 16) => (cell(a, b, y, h), text(t, mid(a, b), y + h / 2, size, { bold: true, a: "c", max: col[b] - col[a] - 10 }));
  const s = sums(p), [yy, mm, dd] = p.date.split("-").map(Number);

  let y = 48;
  text("견적서", (X0 + R) / 2, y + 29, 26, { bold: true, a: "c", gap: 32 });
  const titleY = y;
  y += 58;
  // 받는 곳 · 공급자
  const rh = 38;
  box(X0, y, col[6] - X0, rh * 3);
  text(p.to.trim() ? `${p.to.trim()}님` : "님", p.to.trim() ? mid(0, 6) : col[6] - 60, y + 64, 19, { bold: true, a: "c", max: col[6] - X0 - 30 });
  line(X0 + 10, y + 82, col[6] - 10, y + 82, 1.3, "#222222");
  text("귀중", col[6] - 10, y + 98, 12, { a: "r", color: "#444444" });
  text(`${yy}. ${mm}. ${dd}.`, mid(0, 6), y + rh * 4, 15, { bold: true, a: "c" });
  ([["상 호", SHOP.name], ["등록번호", SHOP.reg], ["성 명", p.ceo || SHOP.ceo]] as const).forEach(([k, v], i) => (lab(6, 8, y + rh * i, rh, k), val(8, 12, y + rh * i, rh, v)));
  lab(6, 8, y + rh * 3, rh, "주 소");
  cell(8, 12, y + rh * 3, rh);
  text(p.addr || SHOP.addr, col[8] + 7, y + rh * 3.5, 13.5, { bold: true, max: col[12] - col[8] - 14 });
  lab(6, 8, y + rh * 4, rh, "업 태"), val(8, 10, y + rh * 4, rh, SHOP.biz, 13.5), lab(10, 11, y + rh * 4, rh, "종목", 13.5), val(11, 12, y + rh * 4, rh, SHOP.item, 12.5);
  ops.push({ t: "img", src: p.stamp || STAMP, x: R - 54, y: y + rh * 2.5 - 24, w: 50, h: 48 });
  y += rh * 5;
  text("아래와 같이 청구합니다", X0 + 2, y + 17, 13, { bold: true });
  y += 32;
  // 합계
  cell(0, 10, y, 31), cell(10, 12, y, 31);
  text(korean(s.total), mid(0, 10), y + 15.5, 16, { bold: true, a: "c", gap: 2 });
  text(`₩ ${won(s.total)}`, R - 8, y + 15.5, 16, { bold: true, a: "r", max: col[12] - col[10] - 14 });
  y += 31;
  // 품목
  const C = [0, 1, 4, 6, 8, 10, 12];
  rect(X0, y, R - X0, 30, BROWN);
  ["날짜", "품  명", "page", "수  량", "단  가", "금  액"].forEach((t, i) => (box(col[C[i]], y, col[C[i + 1]] - col[C[i]], 30, 0.8, "#7A3318"), text(t, mid(C[i], C[i + 1]), y + 15, 13.5, { bold: true, a: "c", color: "#FFFFFF" })));
  y += 30;
  const end = y + 24 * 15 + 40; // 표가 끝나는 자리 (품목이 많아도 한 장)
  const per = (end - y) / Math.max(1, p.items.length);
  p.items.forEach((it) => {
    const nameW = col[4] - col[1] - 12;
    let fs = 11, sp = it.spec ? wrap(it.spec, fs, nameW) : [], h = 25 + sp.length * 14 + (sp.length ? 3 : 0);
    while (h > per && fs > 6) ((fs -= 0.5), (sp = wrap(it.spec, fs, nameW)), (h = 16 + sp.length * fs * 1.2));
    h = Math.min(h, per);
    const lh = sp.length ? Math.min(14, (h - 16) / sp.length) : 0, c = y + h / 2, top = sp.length ? c - (sp.length * lh) / 2 : c;
    for (let i = 0; i < 6; i++) box(col[C[i]], y, col[C[i + 1]] - col[C[i]], h);
    text(String(dd), mid(0, 1), c, 13, { a: "c" });
    text(it.name, col[1] + 6, top, Math.min(13, h * 0.6), { bold: sp.length > 0, max: nameW });
    sp.forEach((t, i) => text(t, col[1] + 6, top + 7 + (i + 0.5) * lh, fs, { color: "#333333" }));
    text(it.page || "", mid(4, 6), c, 13, { a: "c", max: col[6] - col[4] - 8 });
    text(it.qty, col[8] - 7, c, 13, { a: "r", max: col[8] - col[6] - 12 });
    text(it.amount === null ? "확인 후 안내" : won(it.amount), R - 8, c, it.amount === null ? 12 : 13, { a: "r" });
    y += h;
  });
  while (y + 24 <= end) {
    for (let i = 0; i < 6; i++) box(col[C[i]], y, col[C[i + 1]] - col[C[i]], 24);
    y += 24;
  }
  // 계좌 · 합계
  box(X0, y, col[8] - X0, 78);
  text(CONTACT.bankNo, X0 + 6, y + 48, 12, { bold: true });
  text(`${CONTACT.bankName} 다인(${(p.ceo || SHOP.ceo).replace(/\s/g, "")})`, X0 + 6, y + 66, 12, { bold: true });
  ([["공급가액", won(s.supply)], ["세  액", p.vat ? won(s.vat) : "별도"], ["합  계", won(s.total)]] as const).forEach(([k, v], i) => {
    lab(8, 10, y + 26 * i, 26, k, 13);
    cell(10, 12, y + 26 * i, 26);
    text(v, R - 8, y + 26 * i + 13, 13, { bold: true, a: "r" });
  });
  y += 78;
  // 합계 줄 · 제목은 굵은 테두리
  box(X0, titleY, R - X0, 58, 1.8, "#222222");
  const notes = [p.memo?.trim() || "", p.items.some((x) => x.amount === null) ? "'확인 후 안내' 품목은 합계에 들어 있지 않습니다." : "", p.auto ? "홈페이지에서 만든 견적서입니다. 파일을 확인한 뒤 최종 금액을 알려 드립니다." : ""].filter(Boolean);
  y += 20;
  for (const n of notes) for (const l of wrap(n, 11.5, R - X0)) (text(l, X0 + 2, y, 11.5, { color: "#444444" }), (y += 17));
  return ops;
}

const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = no;
  i.src = src;
});

/** 화면 · 그림 저장용. scale 4 = 약 400dpi */
export async function drawPaper(p: Paper, scale = 3): Promise<HTMLCanvasElement> {
  await loadFonts();
  const cv = document.createElement("canvas"), g = cv.getContext("2d")!;
  cv.width = W * scale;
  cv.height = H * scale;
  g.scale(scale, scale);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  for (const o of layout(p)) {
    if (o.t === "rect") (g.fillStyle = o.fill), g.fillRect(o.x, o.y, o.w, o.h);
    else if (o.t === "line") {
      g.strokeStyle = o.color;
      g.lineWidth = o.w;
      g.beginPath();
      g.moveTo(o.x1, o.y1);
      g.lineTo(o.x2, o.y2);
      g.stroke();
    } else if (o.t === "text") {
      g.fillStyle = o.color;
      g.font = `${o.bold ? 700 : 400} ${o.size}px ${FAM}`;
      g.fillText(o.s, o.x, o.y);
    } else g.drawImage(await image(o.src), o.x, o.y, o.w, o.h);
  }
  return cv;
}

/** 글자를 윤곽선(벡터 도형)으로 바꿔 넣음 → 얼마나 키워도 안 깨지고, 글꼴이 없는 컴퓨터에서도 똑같이 보임 */
function outline(font: any, s: string, x: number, y: number, size: number, c: [number, number, number]): PDFOperator[] {
  const k = size / font.unitsPerEm, out: PDFOperator[] = [setFillingRgbColor(...c)];
  for (const ch of s) {
    const g = font.glyphForCodePoint(ch.codePointAt(0)!);
    let px = 0, py = 0;
    const X = (v: number) => x + v * k, Y = (v: number) => y + v * k;
    for (const { command, args: a } of g.path.commands) {
      if (command === "moveTo") out.push(moveTo(X(a[0]), Y(a[1])));
      else if (command === "lineTo") out.push(lineTo(X(a[0]), Y(a[1])));
      else if (command === "quadraticCurveTo") out.push(appendBezierCurve(X(px + (2 * (a[0] - px)) / 3), Y(py + (2 * (a[1] - py)) / 3), X(a[2] + (2 * (a[0] - a[2])) / 3), Y(a[3] + (2 * (a[1] - a[3])) / 3), X(a[2]), Y(a[3])));
      else if (command === "bezierCurveTo") out.push(appendBezierCurve(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), X(a[4]), Y(a[5])));
      else out.push(closePath());
      if (a.length) [px, py] = a.slice(-2);
    }
    if (g.path.commands.length) out.push(fill());
    x += g.advanceWidth * k;
  }
  return out;
}

/** 글자와 선이 모두 벡터인 A4 PDF */
export async function toPdf(p: Paper): Promise<Blob> {
  const [r, b] = await loadFonts();
  const doc = await PDFDocument.create();
  doc.setTitle(paperName(p));
  const F = [r, b].map((d) => (fontkit as any).create(new Uint8Array(d)));
  const K = 72 / 96, pg = doc.addPage([W * K, H * K]);
  const num = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number], color = (h: string) => rgb(...num(h));
  const Y = (y: number) => (H - y) * K;
  for (const o of layout(p)) {
    if (o.t === "rect") pg.drawRectangle({ x: o.x * K, y: Y(o.y + o.h), width: o.w * K, height: o.h * K, color: color(o.fill) });
    else if (o.t === "line") pg.drawLine({ start: { x: o.x1 * K, y: Y(o.y1) }, end: { x: o.x2 * K, y: Y(o.y2) }, thickness: o.w * K, color: color(o.color) });
    else if (o.t === "text") pg.pushOperators(...outline(F[o.bold ? 1 : 0], o.s, o.x * K, Y(o.y), o.size * K, num(o.color)));
    else pg.drawImage(await doc.embedPng(o.src), { x: o.x * K, y: Y(o.y + o.h), width: o.w * K, height: o.h * K });
  }
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}
export const toPng = (cv: HTMLCanvasElement) => new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"));
export const paperName = (p: Paper) => `견적서${p.to.trim() ? " " + p.to.trim().replace(/[\\/:*?"<>|&#']/g, " ").replace(/\s+/g, " ").trim() : ""} ${p.date.slice(5).replace("-", "")}`;
export function saveBlob(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
