// 견적서 · 거래명세서 그리기 (A4 한 장). 손님 기기 안에서만 만들고 어디로도 보내지 않음.
// 주문서 · 극소량 포폴(QuoteBox)과 주문 관리(/orders/, paper-client)가 같이 씀.
import { CONTACT } from "./site-data";

export type PaperItem = { name: string; spec: string; qty: string; amount: number | null };
export type Paper = {
  kind: "quote" | "trade";
  to: string;
  date: string; // YYYY-MM-DD
  items: PaperItem[];
  vat: boolean; // 부가세 10%를 더해 합계를 냄
  ceo?: string;
  addr?: string;
  stamp?: HTMLImageElement | null;
  memo?: string;
  auto?: boolean; // 홈페이지에서 손님이 직접 만든 견적서
};
export const TITLE = { quote: "견적서", trade: "거래명세서" } as const;
export const SHOP = { reg: "205-03-58831", name: "다인시스템 (다인인쇄소)", addr: "서울 중구 마른내로4길 27, 1층", tel: "0507-1461-0552" };
const W = 794, H = 1123, S = 3, M = 52;
const FONT = '"Pretendard Variable", Pretendard, "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

export const sums = (p: Paper) => {
  const supply = Math.floor(p.items.reduce((a, x) => a + (x.amount || 0), 0) / 10) * 10;
  const vat = p.vat ? Math.round(supply / 100) * 10 : 0;
  return { supply, vat, total: supply + vat };
};
/** 숫자 → 한글 금액 (일금 …원정) */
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
  return `일금 ${out}원정`;
}
const c = (n: number) => n.toLocaleString("ko-KR");

export async function drawPaper(p: Paper): Promise<HTMLCanvasElement> {
  const cv = document.createElement("canvas");
  cv.width = W * S;
  cv.height = H * S;
  const g = cv.getContext("2d")!;
  const all = JSON.stringify(p) + "견적서거래명세귀하공급자등록번호상호대표주소전화품명규격수량금액합계부가세별도인수일금원정영일이삼사오육칠팔구십백천만억0123456789";
  try {
    await Promise.all([400, 600, 800].map((w) => document.fonts.load(`${w} 14px ${FONT}`, all)));
  } catch {}
  g.scale(S, S);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, W, H);
  g.textBaseline = "middle";
  const text = (t: string, x: number, y: number, size: number, weight = 400, align: CanvasTextAlign = "left", color = "#151B28", max = 0) => {
    g.fillStyle = color;
    g.textAlign = align;
    g.font = `${weight} ${size}px ${FONT}`;
    while (max && size > 8 && g.measureText(t).width > max) g.font = `${weight} ${(size -= 0.5)}px ${FONT}`;
    g.fillText(t, x, y);
  };
  const line = (x1: number, y1: number, x2: number, y2: number, w = 0.7, color = "#B9C0CC") => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  const fill = (x: number, y: number, w: number, h: number, color: string) => ((g.fillStyle = color), g.fillRect(x, y, w, h));
  /** 칸 너비에 맞춰 줄 나누기 */
  const wrap = (t: string, size: number, weight: number, max: number) => {
    g.font = `${weight} ${size}px ${FONT}`;
    const out: string[] = [];
    for (const para of t.split("\n")) {
      let cur = "";
      for (const word of para.split(/(?<=\s)/)) {
        if (cur && g.measureText(cur + word).width > max) (out.push(cur.trimEnd()), (cur = ""));
        cur += word;
        while (g.measureText(cur).width > max) {
          let k = cur.length - 1;
          while (k > 1 && g.measureText(cur.slice(0, k)).width > max) k--;
          out.push(cur.slice(0, k));
          cur = cur.slice(k);
        }
      }
      out.push(cur.trimEnd());
    }
    return out;
  };
  const INK = "#0E1830", R = W - M, trade = p.kind === "trade";
  const [y, m, d] = p.date.split("-").map(Number);

  // 제목
  text([...TITLE[p.kind]].join(" "), W / 2, 84, 32, 800, "center", INK);
  line(M, 116, R, 116, 2, INK);

  // 받는 분
  const top = 142, sx = 392;
  const to = p.to.trim();
  text(to || "", M, top + 20, 20, 700, "left", INK, sx - M - 74);
  text("귀하", sx - 24, top + 20, 15, 500, "right");
  line(M, top + 38, sx - 24, top + 38, 1, INK);
  text(`${y}년 ${m}월 ${d}일`, M, top + 62, 13.5, 500);
  text(trade ? "아래와 같이 납품합니다." : "아래와 같이 견적합니다.", M, top + 86, 13.5, 400);

  // 공급자
  const rows: [string, string][] = [["등록번호", SHOP.reg], ["상호", SHOP.name], ...(p.ceo ? [["대표", p.ceo] as [string, string]] : []), ["주소", p.addr || SHOP.addr], ["전화", SHOP.tel]];
  const rh = 25, bh = rh * rows.length;
  fill(sx, top, 28, bh, "#EEF1F6");
  [..."공급자"].forEach((ch, i) => text(ch, sx + 14, top + bh / 2 + (i - 1) * 22, 13, 600, "center"));
  rows.forEach(([k, v], i) => {
    const yy = top + i * rh;
    fill(sx + 28, yy, 66, rh, "#F6F8FB");
    text(k, sx + 61, yy + rh / 2, 12, 500, "center", "#465064");
    text(v, sx + 104, yy + rh / 2 + 0.5, 13, k === "등록번호" ? 700 : 500, "left", "#151B28", R - sx - 112);
    if (i) line(sx + 28, yy, R, yy);
  });
  line(sx + 28, top, sx + 28, top + bh);
  line(sx + 94, top, sx + 94, top + bh);
  g.strokeStyle = "#7C8699";
  g.lineWidth = 1;
  g.strokeRect(sx, top, R - sx, bh);
  if (p.stamp) {
    const k = Math.min(54 / p.stamp.width, 54 / p.stamp.height);
    g.drawImage(p.stamp, R - 62, top + (p.ceo ? 36 : 12), p.stamp.width * k, p.stamp.height * k);
  }

  // 합계
  const s = sums(p), unknown = p.items.some((x) => x.amount === null);
  let yy = 300;
  fill(M, yy, R - M, 48, INK);
  text(p.vat ? "합계 (부가세 포함)" : "합계 (부가세 별도)", M + 16, yy + 24.5, 14, 600, "left", "#fff");
  text(korean(s.total), M + 160, yy + 24.5, 15, 600, "left", "#fff", 290);
  text(`${c(s.total)}원`, R - 16, yy + 25, 22, 800, "right", "#fff");

  // 품목
  yy += 66;
  const X = [M, M + 156, M + 470, M + 570, R];
  fill(M, yy, R - M, 30, "#EEF1F6");
  ["품명", "규격", "수량", p.vat ? "공급가액" : "금액"].forEach((t, i) => text(t, (X[i] + X[i + 1]) / 2, yy + 15.5, 13, 700, "center", INK));
  const t0 = yy;
  yy += 30;
  line(M, yy, R, yy, 1, "#7C8699");
  const end = 838; // 표가 내려올 수 있는 끝
  let n = 0;
  for (const it of p.items) {
    let fs = 12.5;
    const lines = wrap(it.spec, fs, 400, X[2] - X[1] - 20), names = wrap(it.name, 13.5, 600, X[1] - X[0] - 18);
    const need = Math.max(34, Math.max(lines.length, names.length) * 18 + 16);
    const left = p.items.length - n;
    const h = Math.min(need, Math.max(20, (end - yy) / left)); // 품목이 많으면 한 장에 들어가게
    const fit = Math.max(1, Math.floor((h - 4) / 16));
    const L = lines.length > fit ? [...lines.slice(0, fit - 1), lines.slice(fit - 1).join(" ")] : lines;
    const lh = Math.min(18, (h - 4) / L.length);
    L.forEach((t, i) => text(t, X[1] + 10, yy + h / 2 + (i - (L.length - 1) / 2) * lh, fs, 400, "left", "#2B3446", X[2] - X[1] - 20));
    names.slice(0, fit).forEach((t, i, a) => text(t, X[0] + 10, yy + h / 2 + (i - (a.length - 1) / 2) * 17, 13.5, 600, "left", "#151B28", X[1] - X[0] - 18));
    text(it.qty, (X[2] + X[3]) / 2, yy + h / 2, 13, 500, "center", "#151B28", X[3] - X[2] - 12);
    text(it.amount === null ? "확인 후 안내" : c(it.amount), X[4] - 12, yy + h / 2, it.amount === null ? 12 : 14, 700, "right");
    yy += h;
    line(M, yy, R, yy);
    n++;
  }
  while (n < 8 && yy + 34 <= end) ((yy += 34), line(M, yy, R, yy), n++);
  g.strokeStyle = "#7C8699";
  g.lineWidth = 1;
  g.strokeRect(M, t0, R - M, yy - t0);
  X.slice(1, 4).forEach((x) => line(x, t0, x, yy));

  // 공급가액 · 부가세 · 합계
  const tw = 270, tx = R - tw, ty = yy;
  const tot: [string, string][] = p.vat ? [["공급가액", c(s.supply)], ["부가세 (10%)", c(s.vat)], ["합계", `${c(s.total)}원`]] : [["합계", `${c(s.total)}원`], ["부가세", "별도"]];
  tot.forEach(([k, v], i) => {
    fill(tx, ty + i * 30, 110, 30, "#F6F8FB");
    text(k, tx + 55, ty + i * 30 + 15.5, 13, 600, "center");
    text(v, R - 12, ty + i * 30 + 15.5, k === "합계" ? 16 : 14, k === "합계" ? 800 : 500, "right");
    line(tx, ty + (i + 1) * 30, R, ty + (i + 1) * 30);
  });
  g.strokeRect(tx, ty, tw, tot.length * 30);
  text("입금 계좌", M, ty + 24, 12, 600, "left", "#465064");
  text(`${CONTACT.bankName} ${CONTACT.bankNo}`, M, ty + 45, 15, 700);
  text(`예금주 ${p.ceo ? `다인(${p.ceo.replace(/\s/g, "")})` : CONTACT.bankHolder}`, M, ty + 66, 12.5, 400, "left", "#465064");

  // 비고
  let my = ty + 114;
  const notes = [p.memo?.trim() || "", unknown ? "'확인 후 안내' 품목은 합계에 들어 있지 않습니다." : "", p.auto ? "홈페이지에서 자동으로 만든 견적서입니다. 파일을 확인한 뒤 최종 금액을 알려 드립니다. 배송비는 따로 적힌 경우가 아니면 별도입니다." : ""].filter(Boolean);
  for (const t of notes) for (const l of wrap(t, 12, 400, trade ? 400 : R - M)) (text(l, M, my, 12, 400, "left", "#465064"), (my += 18));
  if (trade) {
    text("인수자", R - 190, ty + 150, 13, 600);
    line(R - 140, ty + 162, R, ty + 162, 1, INK);
    text("(인)", R - 4, ty + 150, 12, 400, "right", "#465064");
  }
  line(M, H - 58, R, H - 58);
  text("다인인쇄소 · 충무로역 7번 출구 도보 3분", M, H - 40, 11, 400, "left", "#6B7486");
  text("www.dainprint.co.kr", R, H - 40, 11, 500, "right", "#6B7486");
  return cv;
}

/** 그림 한 장을 담은 A4 PDF */
export async function toPdf(cv: HTMLCanvasElement): Promise<Blob> {
  const jpg = new Uint8Array(await (await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("jpg"))), "image/jpeg", 0.95))).arrayBuffer());
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = [];
  let len = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    parts.push(b);
    len += b.length;
  };
  const obj = (s: string) => (at.push(len), put(`${at.length} 0 obj\n${s}`));
  const draw = "q 595.28 0 0 841.89 0 0 cm /I Do Q";
  put("%PDF-1.4\n");
  obj("<</Type/Catalog/Pages 2 0 R>>\nendobj\n");
  obj("<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n");
  obj("<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>\nendobj\n");
  obj(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream\nendobj\n`);
  obj(`<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`);
  put(jpg);
  put("\nendstream\nendobj\n");
  const xref = len;
  put(`xref\n0 6\n0000000000 65535 f \n${at.map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
export const toPng = (cv: HTMLCanvasElement) => new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"));
export const paperName = (p: Paper) => `${TITLE[p.kind]}${p.to.trim() ? " " + p.to.trim().replace(/[\\/:*?"<>|&#']/g, " ").replace(/\s+/g, " ").trim() : ""} ${p.date.slice(5).replace("-", "")}`;
export function saveBlob(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
