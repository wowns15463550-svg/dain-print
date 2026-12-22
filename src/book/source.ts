// 파일 검사 · 책 미리보기: 파일 읽기 (손님 기기 안에서만 열고 어디로도 보내지 않음)
import { loadPdfjs } from "../filecheck";

export const MM = 25.4 / 72; // pt → mm
export type Src = {
  id: string;
  name: string;
  n: number;
  /** pdf = 실제 크기를 앎, img = 크기 정보 없음(300dpi로 가정) */
  kind: "pdf" | "img";
  size(i: number): { w: number; h: number }; // mm, i는 0부터
  /** 긴 변이 px쯤 되게 그린 그림 */
  draw(i: number, px: number): Promise<HTMLCanvasElement>;
  page?(i: number): Promise<any>;
  ops?: any;
  close(): void;
};
export class FileError extends Error {}

let seq = 0;
const newId = () => "f" + ++seq;

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

async function openPdf(file: File): Promise<Src> {
  let lib: any;
  try {
    lib = await loadPdfjs();
  } catch {
    throw new FileError("PDF를 여는 도구를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 넣어 주세요.");
  }
  let doc: any;
  try {
    doc = await lib.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
      cMapUrl: "/vendor/pdfjs/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
    }).promise;
  } catch (e: any) {
    if (e?.name === "PasswordException") throw new FileError("비밀번호가 걸린 PDF예요. 비밀번호를 풀고 다시 넣어 주세요.");
    throw new FileError("PDF를 열지 못했어요. 파일이 깨졌거나 PDF가 아닐 수 있어요.");
  }
  const n = doc.numPages;
  const sizes: { w: number; h: number }[] = [];
  for (let i = 1; i <= n; i++) {
    const v = (await doc.getPage(i)).getViewport({ scale: 1 });
    sizes.push({ w: v.width * MM, h: v.height * MM });
  }
  // 한 번에 하나씩만 그려서 휴대폰에서도 버티게
  let chain: Promise<any> = Promise.resolve();
  let closed = false;
  return {
    id: newId(),
    name: file.name,
    n,
    kind: "pdf",
    ops: lib.OPS,
    size: (i) => sizes[i],
    page: (i) => doc.getPage(i + 1),
    draw(i, px) {
      const job = chain.then(async () => {
        if (closed) throw new Error("closed");
        const pg = await doc.getPage(i + 1);
        const v1 = pg.getViewport({ scale: 1 });
        const v = pg.getViewport({ scale: px / Math.max(v1.width, v1.height) });
        const c = canvasOf(v.width, v.height);
        const g = c.getContext("2d")!;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: v }).promise;
        return c;
      });
      chain = job.catch(() => {});
      return job;
    },
    close() {
      closed = true;
      chain.then(() => doc.destroy());
    },
  };
}

async function openImages(files: File[]): Promise<Src> {
  const list = [...files].sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  const imgs: { im: HTMLImageElement; url: string }[] = [];
  for (const f of list) {
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.src = url;
    try {
      await im.decode();
    } catch {
      throw new FileError(`'${f.name}' 그림을 열지 못했어요.`);
    }
    imgs.push({ im, url });
  }
  return {
    id: newId(),
    name: list.length > 1 ? `${list[0].name} 외 ${list.length - 1}장` : list[0].name,
    n: imgs.length,
    kind: "img",
    size: (i) => ({ w: (imgs[i].im.naturalWidth / 300) * 25.4, h: (imgs[i].im.naturalHeight / 300) * 25.4 }),
    async draw(i, px) {
      const { im } = imgs[i];
      const k = Math.min(1, px / Math.max(im.naturalWidth, im.naturalHeight));
      const c = canvasOf(im.naturalWidth * k, im.naturalHeight * k);
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(im, 0, 0, c.width, c.height);
      return c;
    },
    close: () => imgs.forEach((x) => URL.revokeObjectURL(x.url)),
  };
}

export async function openFiles(files: File[]): Promise<Src> {
  if (!files.length) throw new FileError("파일이 없어요.");
  const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  const isImg = (f: File) => /^image\/(jpeg|png)$/.test(f.type) || /\.(jpe?g|png)$/i.test(f.name);
  const big = files.find((f) => f.size > 400 * 1024 * 1024);
  if (big) throw new FileError("파일이 400MB보다 커서 여기서는 열기 어려워요. 카톡으로 보내 주시면 저희가 확인할게요.");
  if (files.every(isImg)) return openImages(files);
  const pdf = files.filter(isPdf);
  if (pdf.length === 1 && files.length === 1) return openPdf(pdf[0]);
  if (pdf.length > 1) throw new FileError("PDF는 하나로 합쳐서 넣어 주세요.");
  throw new FileError("PDF, JPG, PNG만 열 수 있어요. 한글 · PPT · AI 파일은 PDF로 저장해서 넣어 주세요.");
}

// ── 예시 파일 (직접 그린 그림) ──
export type SampleKind = "cover" | "inner" | "booklet" | "leaflet" | "poster";
const HUES = ["#1E4BD2", "#E4572E", "#17A2A2", "#F0A202", "#8E44AD", "#2E8B57"];
export function openSample(kind: SampleKind): Src {
  const book = (i: number, n: number) => ({ w: 216, h: 303, p: i, n });
  const n = kind === "cover" ? 1 : kind === "inner" ? 40 : kind === "booklet" ? 16 : kind === "leaflet" ? 2 : 1;
  const T = 40 * 0.118 * 0.5; // 표지 예시의 책등 (40쪽 = 20장)
  const size = (i: number) =>
    kind === "cover" ? { w: 420 + T + 6, h: 303 } : kind === "leaflet" ? { w: 303, h: 216 } : kind === "poster" ? { w: 420, h: 594 } : { w: book(i, n).w, h: 303 };
  const paint = (g: CanvasRenderingContext2D, i: number) => {
    const { w, h } = size(i);
    const F = (px: number, wt = 700) => (g.font = `${wt} ${px}px Pretendard, "Pretendard Variable", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`);
    const hill = (x0: number, W: number, cs: string[]) => {
      const s = g.createLinearGradient(0, 0, 0, h);
      s.addColorStop(0, cs[0]);
      s.addColorStop(1, cs[1]);
      g.fillStyle = s;
      g.fillRect(x0, 0, W, h);
      g.fillStyle = cs[2];
      g.beginPath();
      g.arc(x0 + W * 0.66, h * 0.4, W * 0.17, 0, 7);
      g.fill();
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.moveTo(x0, h);
        for (let u = 0; u <= 1.001; u += 0.02) g.lineTo(x0 + u * W, h * (0.58 + k * 0.12) - h * 0.05 * Math.sin(u * (4 + k) + k * 2));
        g.lineTo(x0 + W, h);
        g.fillStyle = cs[3 + k];
        g.fill();
      }
    };
    const PAL = ["#FF8A5B", "#FFD36E", "#FFF3D6", "#17A2A2", "#0E6C8C", "#123B6D"];
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.textBaseline = "alphabetic";
    if (kind === "cover") {
      g.fillStyle = "#123B6D";
      g.fillRect(0, 0, w, h);
      hill(213 + T, 213, PAL);
      g.fillStyle = "#fff";
      F(26, 900);
      g.fillText("여름의 기록", 213 + T + 20, 50);
      F(7, 500);
      g.fillText("다인인쇄소 예시 책", 213 + T + 21, 64);
      F(8, 600);
      g.fillText("뒤표지", 24, 40);
      F(5, 400);
      g.fillText("뒤표지 · 책등 · 앞표지가 한 장으로 이어진 표지예요.", 24, 52);
      return;
    }
    if (kind === "poster") {
      hill(0, w, PAL);
      g.fillStyle = "#fff";
      F(64, 900);
      g.fillText("여름 전시", 34, 110);
      F(15, 600);
      g.fillText("2027. 7. 1 — 8. 31", 36, 140);
      F(9, 500);
      g.fillText("이 글자는 끝에 너무 붙어 있어요", 1.2, 592);
      return;
    }
    if (kind === "leaflet") {
      const cs = i === 0 ? ["#EAF1FF", "#ffffff", "#1E4BD2"] : ["#ffffff", "#FFF6E5", "#ffffff"];
      const xs = [0, 101, 202, 303]; // 일부러 똑같이 나눈 예시 (실제는 97·100·100)
      const tt = i === 0 ? ["안쪽으로 접히는 면", "뒤표지", "앞표지"] : ["안쪽 1", "안쪽 2", "안쪽 3"];
      cs.forEach((c, k) => {
        g.fillStyle = c;
        g.fillRect(xs[k], 0, xs[k + 1] - xs[k], h);
        g.fillStyle = c === "#1E4BD2" ? "#fff" : "#0D1526";
        F(9, 800);
        g.fillText(tt[k], xs[k] + 14, 40);
        g.fillStyle = c === "#1E4BD2" ? "rgba(255,255,255,.75)" : "#6E7684";
        F(4.6, 400);
        for (let r = 0; r < 9; r++) g.fillText("인쇄와 제본을 한 번에 살펴보는 예시 글", xs[k] + 14, 58 + r * 9);
        g.fillStyle = HUES[(k + i * 3) % 6];
        g.fillRect(xs[k] + 14, 146, 73, 44);
      });
      return;
    }
    // 책 속지 · 소책자
    if (kind === "booklet" && (i === 0 || i === n - 1)) {
      hill(0, w, i ? ["#123B6D", "#0E6C8C", "#17A2A2", "#0E6C8C", "#123B6D", "#0B2748"] : PAL);
      g.fillStyle = "#fff";
      F(i ? 8 : 28, 900);
      g.fillText(i ? "감사합니다" : "다인 매거진", 22, i ? 40 : 56);
      return;
    }
    const hue = HUES[i % 6];
    g.fillStyle = hue;
    g.fillRect(18, 24, 14, 3);
    g.fillStyle = "#0D1526";
    F(13, 800);
    g.fillText(`${Math.floor(i / 2) + 1}장. 종이 위의 이야기`, 18, 44);
    if (i % 2 === 0) {
      g.fillStyle = hue;
      g.globalAlpha = 0.16;
      g.fillRect(18, 56, 180, 96);
      g.globalAlpha = 1;
      g.fillStyle = hue;
      g.beginPath();
      g.arc(108, 104, 30, 0, 7);
      g.fill();
    }
    g.fillStyle = "#4A5363";
    F(5, 400);
    for (let r = 0; r < (i % 2 ? 24 : 12); r++) g.fillText("예시 본문이에요. 실제 파일을 넣으면 이 자리에 내용이 보여요.", 18, (i % 2 ? 62 : 168) + r * 9);
    g.fillStyle = "#6E7684";
    F(5, 500);
    g.fillText(String(i + 1), i % 2 ? 18 : 192, 286);
    if (i === 4) {
      g.fillStyle = "#C2544A";
      F(5.5, 700);
      g.fillText("끝에 너무 붙은 글자", 4, 200);
    }
  };
  return {
    id: newId(),
    name: "예시 파일",
    n,
    kind: "pdf",
    size,
    async draw(i, px) {
      const { w, h } = size(i);
      const k = px / Math.max(w, h);
      const c = canvasOf(w * k, h * k);
      const g = c.getContext("2d")!;
      g.scale(c.width / w, c.height / h);
      paint(g, i);
      return c;
    },
    close() {},
  };
}
