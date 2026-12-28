// 손님 파일 한 쪽을 완성 크기에 맞추기. 단위는 mm. 화면 그림과 PDF가 같은 계산(place)을 씀
import { PDFDocument, pushGraphicsState, popGraphicsState, concatTransformationMatrix, rectangle, clip, endPath, drawObject, moveTo, lineTo, stroke, setLineWidth, setStrokingCmykColor } from "pdf-lib";
export const B = 3; // 재단 여백
const K = 72 / 25.4, canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
let lib;
const pdfjs = () => (lib ??= new Promise((a, b) => { const s = document.createElement("script"); s.src = "/vendor/pdfjs/pdf.min.js"; s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js"; a(pdfjsLib); }; s.onerror = () => { lib = null; b(new Error("pdfjs")); }; document.head.append(s); }));
const PX = 640;
/** 파일 → 쪽마다 { cv 작은 그림, w, h(mm 또는 화소), img?, crop, ... } */
export async function open(f, kind, max = 40) {
  const out = [];
  if (kind === "img") {
    const bm = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, PX / Math.max(bm.width, bm.height)), cv = canvas(bm.width * k, bm.height * k), g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = "high"; g.drawImage(bm, 0, 0, cv.width, cv.height);
    out.push({ cv, w: bm.width, h: bm.height, img: true }); bm.close();
  } else {
    const m = await pdfjs(), base = "/vendor/pdfjs/", d = await m.getDocument({ data: await f.arrayBuffer(), cMapUrl: base + "cmaps/", cMapPacked: true, standardFontDataUrl: base + "standard_fonts/" }).promise;
    // 보안이 걸린 파일은 그대로 옮길 수 없어 그림이 되고, 메모 · 입력칸은 옮겨지지 않음 → 알려 줌
    const lock = new TextDecoder("latin1").decode(await f.arrayBuffer()).includes("/Encrypt");
    for (let i = 1; i <= Math.min(d.numPages, max); i++) {
      const p = await d.getPage(i), v = p.getViewport({ scale: 1 }), s = PX / Math.max(v.width, v.height), vp = p.getViewport({ scale: s }), cv = canvas(vp.width, vp.height);
      await p.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "#fff" }).promise;
      const note = (await p.getAnnotations().catch(() => [])).some((x) => !["Link", "Popup", "Text"].includes(x.subtype) && !x.hidden && (x.hasAppearance || x.fieldValue || x.subtype === "FreeText"));
      out.push({ cv, w: v.width / K, h: v.height / K, pdf: d, i, lock, note });
    }
  }
  for (const p of out) look(p);
  return out;
}
/** 파일 안에 같이 들어온 흰 테두리 찾기: 테두리 바로 안쪽이 곧은 색 가장자리일 때만 잘라 냄 */
function look(p) {
  const { width: W, height: H } = p.cv, D = p.cv.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  p.D = D; const ink = (x, y) => { const i = (y * W + x) * 4; return Math.min(D[i], D[i + 1], D[i + 2]) < 243; };
  const share = (v, n, a, b) => { let c = 0; for (let t = a; t < b; t++) c += v ? ink(n, t) : ink(t, n); return c / Math.max(1, b - a); };
  const edge = (v, rev, a, b) => { const N = v ? W : H; let n = 0; while (n < N * 0.45 && share(v, rev ? N - 1 - n : n, a, b) < 0.02) n++; const q = n + 3, s = share(v, rev ? N - 1 - q : q, a, b); return { n, hard: n >= 3 && n < N * 0.45 && s > 0.86 }; };
  const t0 = edge(false, false, 0, W), b0 = edge(false, true, 0, W), y0 = t0.n, y1 = H - b0.n, l = edge(true, false, y0, y1), r = edge(true, true, y0, y1), x0 = l.n, x1 = W - r.n, t = edge(false, false, x0, x1), b = edge(false, true, x0, x1);
  const cut = (e) => (e.hard ? e.n + (p.img ? 3 : 1) : 0), c = { l: cut(l), r: cut(r), t: cut(t), b: cut(b) };
  p.crop = { x: c.l / W, y: c.t / H, w: 1 - (c.l + c.r) / W, h: 1 - (c.t + c.b) / H }; p.had = c.l + c.r + c.t + c.b > 0;
}
/** 가장자리에서 frac 만큼의 띠가 단순한 배경인지 */
function plain(p, side, frac) {
  const { width: W, height: H } = p.cv, c = p.crop, D = p.D, v = side === "l" || side === "r", X0 = Math.round(c.x * W), X1 = Math.round((c.x + c.w) * W) - 1, Y0 = Math.round(c.y * H), Y1 = Math.round((c.y + c.h) * H) - 1;
  const n = Math.max(3, Math.ceil(frac * (v ? X1 - X0 : Y1 - Y0))); let bad = 0, all = 0;
  const at = (x, y, k) => D[(y * W + x) * 4 + k];
  for (let a = 1; a < n; a++) for (let t = v ? Y0 : X0; t < (v ? Y1 : X1) - 2; t += 2) {
    const x = v ? (side === "l" ? X0 + a : X1 - a) : t, y = v ? t : side === "t" ? Y0 + a : Y1 - a, ix = v ? (side === "l" ? x - 1 : x + 1) : x, iy = v ? y : side === "t" ? y - 1 : y + 1; let d = 0;
    for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(at(x, y, k) - at(v ? x : x + 2, v ? y + 2 : y, k)), Math.abs(at(x, y, k) - at(ix, iy, k)));
    all++; bad += d > 22;
  }
  return bad / all < 0.0008;
}
export const GROW = 1.015; // 재단 여백 때문에 키우는 한도 (사장님 2026-12-28)
const EDGE = 2.5, LAP = 0.3; // 배경을 늘릴 때 쓰는 가장자리 띠, 이음매가 안 보이게 겹치는 폭 (mm)
const STD = { A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148], B4: [257, 364], B5: [182, 257], B6: [128, 182] };
/** 이 쪽을 size에 맞추는 방법들 */
export function plan(p, size) {
  const S = size === "A5" ? [148.5, 210] : STD[size]; if (!S) return null; // A5는 A4를 가운데에서 한 번 자른 크기
  const land = p.crop.w * p.w > p.crop.h * p.h, W = land ? S[1] : S[0], H = land ? S[0] : S[1], cw = p.crop.w * p.w, ch = p.crop.h * p.h;
  const o = { W, H, land, ways: {}, tip: "", ask: "", dpi: 0 };
  const box = (w, h) => ({ x: B + (W - w) / 2, y: B + (H - h) / 2, w, h });
  // 이미 재단 여백을 두고 만든 파일은 원래 크기 그대로
  if (!p.img && !p.had && cw >= W + 1 && cw <= W + 14 && ch >= H + 1 && ch <= H + 14 && Math.abs(cw - W - (ch - H)) < 3) { o.ways.fit = { P: box(cw, ch), mx: true, my: true }; o.best = "fit"; return o; }
  // 다른 규격으로 만든 파일 (예: A5 주문에 A4). 재단 여백까지 있으면 그 안쪽 완성선을 맞춤
  if (!p.img) for (const k in STD) { const a = STD[k], m = Math.min(cw, ch), l = Math.max(cw, ch), e = Math.min(m - a[0], l - a[1]); if (k !== size && m >= a[0] - 2 && m <= a[0] + 7 && l >= a[1] - 2 && l <= a[1] + 7 && Math.abs(a[0] / a[1] - S[0] / S[1]) < 0.02) { o.other = k; o.down = a[0] > S[0]; o.pct = Math.round((S[0] / a[0]) * 100); if (e >= 1 && !p.had) { const z = Math.max(S[0] / a[0], S[1] / a[1]); o.ways.fit = { P: box(cw * z, ch * z), mx: true, my: true }; o.best = "fit"; return o; } } }
  // 완성 크기에 딱 맞춘 뒤 101.5%까지만 키움. 남는 재단 여백은 가장자리를 이어서 채움
  const r = (x) => (x < 1 ? "1" : Math.round(x)), s = Math.min(W / cw, H / ch), S2 = Math.max(W / cw, H / ch), whole = Math.min(S[0] / Math.min(p.w, p.h), S[1] / Math.max(p.w, p.h)), cap = whole * GROW;
  const clear = (z) => { const a = (W - cw * z) / 2 > 0.05, b = (H - ch * z) / 2 > 0.05; return (!a || (plain(p, "l", EDGE / (cw * z)) && plain(p, "r", EDGE / (cw * z)))) && (!b || (plain(p, "t", EDGE / (ch * z)) && plain(p, "b", EDGE / (ch * z)))); };
  const turned = p.had && p.w > p.h !== land && Math.abs(p.w / p.h - 1) > 0.02, grow = { P: box(cw * S2, ch * S2), mx: true, my: true };
  const seen = (z) => { if (p.img) o.dpi = Math.round(25.4 / z); else if (z > 1.03 && !o.other) o.tip = `작은 파일이라 ${Math.round(z * 100)}%로 키웠어요`; };
  if (p.had && !turned && s > cap * 1.002) {
    // 흰 테두리를 잘라 내고 키우면 101.5%보다 커지는 파일
    const ok = clear(cap), up = Math.round((S2 / whole) * 100), rim = Math.max((1 - p.crop.w) * p.w, (1 - p.crop.h) * p.h) * whole / 2;
    if (ok) o.ways.extend = { P: box(cw * cap, ch * cap), mx: cw * cap < W ? "pull" : true, my: ch * cap < H ? "pull" : true, name: "배경 이어 붙이기", say: "크기는 그대로, 흰 테두리만 배경으로 채움" };
    o.ways.keep = { P: box(p.w * cap, p.h * cap), c: { x: 0, y: 0, w: 1, h: 1 }, mx: true, my: true, name: "흰 테두리 그대로", say: `받은 모습 그대로, 흰 테두리 약 ${r(rim)}mm` };
    o.ways.cover = { ...grow, name: "키워서 채우기", say: `그림이 ${up}%로 커짐` };
    o.best = ok ? "extend" : "keep"; if (!ok) o.warn = `파일에 흰 테두리가 약 ${r(rim)}mm 있어요. 그대로 둘지 확인`;
    seen(cap); return o;
  }
  const z = turned ? s * GROW : s * Math.max(1, Math.min(GROW, cap / s)), gx = (W - cw * z) / 2, gy = (H - ch * z) / 2, side = gx > gy, g = Math.max(gx, gy), lose = Math.max(cw * S2 - W, ch * S2 - H) / 2, sd = side ? "양옆" : "위아래", ot = side ? "위아래" : "양옆";
  seen(z);
  if (g <= 1.4) { o.ways.fit = { P: box(cw * z, ch * z), mx: true, my: true }; o.best = "fit"; }
  else {
    const ok = clear(z), w0 = Math.max(W - cw * s, H - ch * s) / 2;
    o.ways = {
      extend: { P: box(cw * z, ch * z), mx: side && ok ? "pull" : true, my: !side && ok ? "pull" : true, name: "배경 이어 붙이기", say: `${sd} ${r(g)}mm를 배경으로 채움` + (ok ? "" : ". 그림이 비쳐 보일 수 있음") },
      cover: { ...grow, name: "꽉 채우기", say: `${ot} ${r(lose)}mm씩 잘림` },
      contain: { P: box(cw * s, ch * s), mx: !side, my: side, name: "여백 두기", say: `${sd} 흰 여백 ${r(w0)}mm` },
      stretch: { P: box(W * GROW, H * GROW), mx: true, my: true, name: "늘려 맞추기", say: `${side ? "가로" : "세로"}로 ${Math.max(1, Math.round((S2 / s - 1) * 100))}% 늘어남` },
    };
    o.best = ok ? "extend" : "contain";
    if (!ok) o.ask = `${size}와 비율이 달라요. 어떻게 맞출지 골라 주세요`;
  }
  if (p.had) o.tip = "파일에 있던 흰 테두리를 잘라 냈어요";
  if (turned && z / whole > 1.03) o.warn = `큰 종이 가운데에 놓인 그림이라 ${Math.round((z / whole) * 100)}%로 키웠어요. 확인`;
  return o;
}
/** 놓을 조각들. 한 방향씩: 가운데(0)는 원래 그림, 바깥(-1, 1)은 거울처럼 뒤집거나(true) 가장자리 띠를 잡아 늘림("pull")
 *  a: 그림에서 쓸 부분(0..1), d: 놓을 자리(mm), f: 뒤집기 */
function axis(m, i, at, len, full) {
  if (!i) return { a: [0, 1], d: [at, len], f: false };
  if (m === "pull") { const e = Math.min(0.2, (EDGE * 0.8) / len), z = (0.3 / len), d = i < 0 ? [-1, at + LAP + 1] : [at + len - LAP, full - at - len + LAP + 1]; return { a: i < 0 ? [z, e] : [1 - e, 1 - z], d, f: false }; }
  return { a: [0, 1], d: [at + i * len - i * LAP, len], f: true };
}
const tiles = (w, pl) => { const o = []; for (const j of w.my ? [-1, 1, 0] : [0]) for (const i of w.mx ? [-1, 1, 0] : [0]) o.push([axis(w.mx, i, w.P.x, w.P.w, pl.W + 2 * B), axis(w.my, j, w.P.y, w.P.h, pl.H + 2 * B)]); return o; };
export function draw(p, pl, way, px, trim = true) {
  const w = pl.ways[way], k = px / (pl.H + 2 * B), cv = canvas((pl.W + 2 * B) * k, px), g = cv.getContext("2d"), { P } = w, c = w.c || p.crop;
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = "high";
  for (const [X, Y] of tiles(w, pl)) {
    g.save(); g.translate((X.d[0] + (X.f ? X.d[1] : 0)) * k, (Y.d[0] + (Y.f ? Y.d[1] : 0)) * k); g.scale(X.f ? -1 : 1, Y.f ? -1 : 1);
    g.drawImage(p.cv, (c.x + X.a[0] * c.w) * p.cv.width, (c.y + Y.a[0] * c.h) * p.cv.height, (X.a[1] - X.a[0]) * c.w * p.cv.width, (Y.a[1] - Y.a[0]) * c.h * p.cv.height, 0, 0, X.d[1] * k, Y.d[1] * k); g.restore();
  }
  if (!trim) { const o = canvas(pl.W * k, pl.H * k); o.getContext("2d").drawImage(cv, -B * k, -B * k); return o; }
  g.strokeStyle = "rgba(230,0,110,.75)"; g.lineWidth = Math.max(1, px / 500); g.setLineDash([px / 90, px / 130]); g.strokeRect(B * k, B * k, pl.W * k, pl.H * k); return cv;
}
const toBytes = (cv, type, q) => new Promise((a) => cv.toBlob((b) => b.arrayBuffer().then(a), type, q));
const upright = (u) => { // JPG를 다시 압축하지 않고 넣어도 되는지 (휴대폰 회전 표시가 없을 때)
  if (u[0] !== 255 || u[1] !== 216) return false;
  for (let i = 2; i < u.length - 4 && u[i] === 255; ) { const m = u[i + 1], n = u[i + 2] * 256 + u[i + 3]; if (m === 0xda) break; if (m === 0xe1 && u[i + 4] === 69 && u[i + 5] === 120) { const t = i + 10, le = u[t] === 73, r = (o, z) => { let v = 0; for (let q = 0; q < z; q++) v += u[t + o + q] * 256 ** (le ? q : z - 1 - q); return v; }, d = r(4, 4); for (let e = 0, c = r(d, 2); e < c; e++) if (r(d + 2 + e * 12, 2) === 0x112) return r(d + 10 + e * 12, 2) === 1; } i += 2 + n; }
  return true;
};
/** items: [{ f, page(p), pl, way }] → 완성 크기 + 사방 3mm PDF */
/** 대지: A4 완성선(210×297)이 233×315 한가운데. A5는 그 자리에 두 개, 더 큰 크기만 대지를 키움 */
export const PAN = [233, 315];
const layout = (pl, back) => {
  const land = pl.W > pl.H, a5 = Math.min(pl.W, pl.H) === 148.5, turn = a5 ? !land : land; // 세로 대지에 맞게 눕힘
  const w = turn ? pl.H : pl.W, h = turn ? pl.W : pl.H, aw = a5 ? 210 : w, ah = a5 ? 297 : h, PW = Math.max(PAN[0], aw + 23), PH = Math.max(PAN[1], ah + 18), x = (PW - aw) / 2, y = (PH - ah) / 2;
  const cell = (cy, lo, hi) => ({ x, y: cy, w, h, clip: [x - B, cy - lo, w + 2 * B, h + lo + hi] });
  // 긴 쪽으로 넘기는 양면에서 앞뒤 머리가 같은 쪽에 오도록, 눕힌 뒷면은 반대로 돌림
  return { PW, PH, x, y, aw, ah, mid: a5, turn: turn ? (back ? -1 : 1) : 0, cells: a5 ? [cell(y + h, 0, B), cell(y, B, 0)] : [cell(y, B, B)] };
};
/** 재단된 뒤 버려지는 왼쪽 여백에 넣는 작은 이름표 */
async function tag(out, text) {
  const px = 72, cv = canvas(10, 10), F = `700 ${px * 0.78}px Pretendard,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif`; let g = cv.getContext("2d"); g.font = F;
  cv.width = Math.ceil(g.measureText(text).width) + 8; cv.height = px; g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, px); g.fillStyle = "#000"; g.font = F; g.textBaseline = "middle"; g.fillText(text, 4, px / 2);
  const im = await out.embedPng(await toBytes(cv, "image/png")); await im.embed(); return { ref: im.ref, r: cv.width / px };
}
/** jobs: [{ items, text }] → 한 PDF */
export async function make(jobs) {
  const out = await PDFDocument.create(), src = new Map(), pics = new Map();
  for (const { items, text, duplex } of jobs) {
    const name = await tag(out, text);
    for (const [n, { f, p, pl, way }] of items.entries()) {
      const w = pl.ways[way], L = layout(pl, duplex && n % 2), pg = out.addPage([L.PW * K, L.PH * K]), PH = pl.H + 2 * B, PW = pl.W + 2 * B, c = w.c || p.crop;
      pg.setTrimBox(L.x * K, L.y * K, L.aw * K, L.ah * K);
      let got = pics.get(p); if (!got) pics.set(p, (got = await bring(out, src, f, p))); const { ref, base } = got, nm = pg.node.newXObject("P", ref);
      for (const q of L.cells) {
        const ox = (q.x - B) * K, oy = (q.y - B) * K;
        pg.pushOperators(pushGraphicsState(), rectangle(...q.clip.map((v) => v * K)), clip(), endPath(), concatTransformationMatrix(...(L.turn > 0 ? [0, -1, 1, 0, ox, oy + PW * K] : L.turn < 0 ? [0, 1, -1, 0, ox + PH * K, oy] : [1, 0, 0, 1, ox, oy])));
        for (const [X, Y] of tiles(w, pl)) {
          const x = X.d[0] * K, y = (PH - Y.d[0] - Y.d[1]) * K, pw = X.d[1] * K, ph = Y.d[1] * K, fx = X.f ? -1 : 1, fy = Y.f ? -1 : 1;
          // 그림에서 이 조각이 쓰는 부분이 칸을 꽉 채우게 (PDF는 아래가 0)
          const sw = c.w * (X.a[1] - X.a[0]), sh = c.h * (Y.a[1] - Y.a[0]), l = c.x + c.w * X.a[0], by = 1 - c.y - c.h * Y.a[1], sx = pw / sw, sy = ph / sh;
          pg.pushOperators(pushGraphicsState(), rectangle(x, y, pw, ph), clip(), endPath(), concatTransformationMatrix(fx * sx, 0, 0, fy * sy, x + (fx > 0 ? -l * sx : pw + l * sx), y + (fy > 0 ? -by * sy : ph + by * sy)), concatTransformationMatrix(...base), drawObject(nm), popGraphicsState());
        }
        pg.pushOperators(popGraphicsState());
      }
      marks(pg, L);
      const tn = pg.node.newXObject("T", name.ref), th = 2.7, tw = Math.min(name.r * th, L.ah / 2 - 24); // 왼쪽 아래 절반, 아래에서 위로 읽음
      pg.pushOperators(pushGraphicsState(), concatTransformationMatrix(0, tw * K, -th * K, 0, (L.x - B - 0.9) * K, (L.y + 14) * K), drawObject(tn), popGraphicsState());
    }
  }
  return out.save();
}
/** 재단선: 완성선 네 귀퉁이, A5 두 개는 가운데도 */
function marks(pg, { PW, PH, x, y, aw, ah, mid }) {
  const o = [pushGraphicsState(), setStrokingCmykColor(0, 0, 0, 1), setLineWidth(0.3)], ln = (a, b, c, d) => o.push(moveTo(a * K, b * K), lineTo(c * K, d * K), stroke()), g = B + 0.5, e = 4.5;
  const L = Math.max(1.5, x - g - e), R = Math.min(PW - 1.5, x + aw + g + e), D = Math.max(1, y - g - e), U = Math.min(PH - 1, y + ah + g + e);
  for (const v of mid ? [y, y + ah / 2, y + ah] : [y, y + ah]) ln(L, v, x - g, v), ln(x + aw + g, v, R, v);
  for (const v of [x, x + aw]) ln(v, D, v, y - g), ln(v, y + ah + g, v, U);
  pg.pushOperators(...o, popGraphicsState());
}
/** 손님 파일 한 쪽을 그대로 가져옴. base: (0..1 × 0..1) → 그림 좌표 */
async function bring(out, src, f, p) {
    let ref, base;
    if (p.img) {
      const u = new Uint8Array(await f.arrayBuffer()); let im;
      try { im = upright(u) ? await out.embedJpg(u) : u[0] === 137 ? await out.embedPng(u) : null; } catch { im = null; }
      if (!im) { const bm = await createImageBitmap(f, { imageOrientation: "from-image" }), cv = canvas(bm.width, bm.height), g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bm, 0, 0); im = await out.embedJpg(await toBytes(cv, "image/jpeg", 0.95)); }
      ref = im.ref; await im.embed(); base = [1, 0, 0, 1, 0, 0];
    } else {
      try {
        let d = src.get(f); if (!d) src.set(f, (d = await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false })));
        const s = d.getPage(p.i - 1), b = s.getCropBox(), rot = ((s.getRotation().angle % 360) + 360) % 360, e = await out.embedPage(s, { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height }); await e.embed();
        ref = e.ref; const x = 1 / b.width, y = 1 / b.height; // 넣은 쪽의 왼쪽 아래가 0,0
        base = { 0: [x, 0, 0, y, 0, 0], 90: [0, -x, y, 0, 0, 1], 180: [-x, 0, 0, -y, 1, 1], 270: [0, x, -y, 0, 1, 0] }[rot];
      } catch { // 암호가 걸린 파일 등: 300dpi 그림으로
        const q = await p.pdf.getPage(p.i), v = q.getViewport({ scale: 300 / 72 }), cv = canvas(v.width, v.height); await q.render({ canvasContext: cv.getContext("2d"), viewport: v, background: "#fff" }).promise;
        const im = await out.embedJpg(await toBytes(cv, "image/jpeg", 0.95)); await im.embed(); ref = im.ref; base = [1, 0, 0, 1, 0, 0];
      }
    }
    return { ref, base };
}
/** 손님에게 보낼 고르기 그림: 방법들을 번호 붙여 나란히 */
export function sheet(p, pl) {
  const L = Object.keys(pl.ways), h = 640, im = L.map((k) => draw(p, pl, k, h, false)), gap = 36, W = im.reduce((a, c) => a + c.width + gap, gap), cv = canvas(W, h + 150), g = cv.getContext("2d"), F = 'Pretendard,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif';
  g.fillStyle = "#e9ecf2"; g.fillRect(0, 0, W, h + 150); let x = gap;
  im.forEach((c, i) => { g.drawImage(c, x, 100); g.strokeStyle = "#aab3c5"; g.strokeRect(x + 0.5, 100.5, c.width - 1, c.height - 1); g.fillStyle = "#17203a"; g.font = `700 30px ${F}`; g.fillText(`${i + 1}. ${pl.ways[L[i]].name}`, x, 48); g.font = `20px ${F}`; g.fillStyle = "#46506a"; g.fillText(pl.ways[L[i]].say.split(". ")[0], x, 80); x += c.width + gap; });
  return cv;
}
