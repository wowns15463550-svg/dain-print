// 출고 확인표 (A4 PDF). 쿠팡 순서대로 한 장, 같은 종류끼리 한 장. 이 컴퓨터 안에서만 만듦
import { PDFDocument } from "pdf-lib";
const W = 1654, H = 2339, M = 70, ROW = 150; // 200dpi
const FONT = 'Pretendard,"Malgun Gothic","Apple SD Gothic Neo","Noto Sans CJK KR",sans-serif';
/** secs: [{ title, sub, heads: [{ at, text }], rows: [{ no, name, sub, side, size, qty, out, inv, note, pic, off }] }] */
export async function checklist(secs) {
  const doc = await PDFDocument.create();
  for (const s of secs) {
    let cv, g, y = 0, page = 0;
    const T = (t, x, yy, size, o = {}) => { g.font = `${o.b ? 700 : 400} ${size}px ${FONT}`; g.fillStyle = o.c || "#111"; g.textAlign = o.a || "left"; g.textBaseline = "middle"; g.fillText(t, x, yy, o.max); };
    const flush = async () => { if (!cv) return; const b = await new Promise((a) => cv.toBlob((v) => v.arrayBuffer().then(a), "image/png")), im = await doc.embedPng(b); doc.addPage([595.28, 841.89]).drawImage(im, { x: 0, y: 0, width: 595.28, height: 841.89 }); };
    const X = { no: M, pic: M + 92, name: M + 222, side: M + 620, qty: M + 800, inv: M + 1090, box: M + 1268 };
    const start = async () => {
      await flush(); page++; cv = Object.assign(document.createElement("canvas"), { width: W, height: H }); g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
      T(s.title, M, 92, 44, { b: 1 }); T(`${s.sub}  ·  ${page}쪽`, W - M, 94, 25, { a: "right", c: "#444", max: 800 });
      for (const [k, t] of [["no", "번호"], ["pic", "그림"], ["name", "받는 분"], ["side", "종류"], ["qty", "장수"], ["inv", "송장 끝"]]) T(t, X[k], 160, 24, { c: "#444" });
      ["출력", "포장", "송장"].forEach((t, i) => T(t, X.box + 28 + i * 88, 160, 24, { a: "center", c: "#444" }));
      g.fillStyle = "#111"; g.fillRect(M, 184, W - 2 * M, 4); y = 190;
    };
    await start();
    for (const it of s.rows) {
      if (it.head) { if (y + 70 + ROW > H - 60) await start(); g.fillStyle = "#e9ecf2"; g.fillRect(M, y, W - 2 * M, 64); T(it.head, M + 16, y + 33, 30, { b: 1, max: 1000 }); T(it.right, W - M - 16, y + 33, 28, { a: "right", b: 1 }); y += 64; continue; }
      if (y + ROW > H - 60) await start();
      const c = y + ROW / 2, dim = it.off ? "#777" : "#111";
      T(it.no, X.no, c, 46, { b: 1, c: dim });
      if (it.pic) { const k = Math.min(116 / it.pic.width, (ROW - 14) / it.pic.height), w = it.pic.width * k, h = it.pic.height * k; g.imageSmoothingQuality = "high"; g.drawImage(it.pic, X.pic, c - h / 2, w, h); g.strokeStyle = "#999"; g.lineWidth = 1.5; g.strokeRect(X.pic, c - h / 2, w, h); }
      T(it.name, X.name, it.sub || it.note ? c - 26 : c, 38, { b: 1, c: dim, max: 380 }); if (it.sub) T(it.sub, X.name, c + 13, 23, { c: "#444", max: 380 }); if (it.note) T(it.note, X.name, c + (it.sub ? 45 : 18), 24, { b: 1, max: 1030 });
      const two = it.side === "양면"; g.lineWidth = 3; g.strokeStyle = "#111"; if (two) { g.fillStyle = "#111"; g.fillRect(X.side, c - 55, 116, 54); } else g.strokeRect(X.side, c - 55, 116, 54); T(it.side || "확인", X.side + 58, c - 27, 32, { a: "center", b: 1, c: two ? "#fff" : "#111" }); T(it.size, X.side, c + 24, 27, { b: 1 });
      T(it.qty, X.qty, it.out ? c - 22 : c, 44, { b: 1, max: 270 }); if (it.out) T(it.out, X.qty, c + 24, 25, { c: "#333", max: 270 });
      T(it.inv || "없음", X.inv, c, 40, { b: 1 });
      for (let i = 0; i < 3; i++) { g.strokeStyle = "#111"; g.lineWidth = 3; g.strokeRect(X.box + i * 88, c - 28, 56, 56); }
      y += ROW; g.fillStyle = "#bbb"; g.fillRect(M, y - 1, W - 2 * M, 2);
    }
    await flush();
  }
  return doc.save();
}
