// 파일 검사 · 책 미리보기: 파일 읽기 (손님 기기 안에서만 열고 어디로도 보내지 않음)
import { Preflight, type Pre } from "./preflight";
import { loadPdfjs } from "../filecheck";
import { officeMsg } from "../office";
import { findSpread, type Spread } from "./impose";
import { inkOutside, marksOf, rawScan, type Color, type Rect } from "./marks";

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
  /** 파일 안에 재단선이 있으면: m = 쪽 끝에서 완성선까지 mm, bleed = 그 밖으로 이어진 그림, marks = 재단 표시가 그려져 있음 */
  mark?: { m: number; bleed: number; marks: boolean };
  /** 완성 자리가 한쪽으로 치우친 파일을 가운데로 맞추며 잘라 낸 만큼 (mm) */
  off?: { x: number; y: number };
  offAt?(i: number): { x: number; y: number };
  /** 파일의 색 방식 (알 때만) */
  color?: Color;
  /** PDF 속 인쇄 명령 살펴보기 (못 읽으면 null) */
  pre?(i: number): Promise<Pre | null>;
  /** 두 쪽이 한 장에 붙은 파일 */
  spread?: Spread | null;
  unfolded?: string;
  /** 여러 PDF를 이어 붙였을 때 파일 이름들 */
  joined?: string[];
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
  if (/\.ai$/i.test(file.name) && n === 1) {
    // 'PDF 호환 파일 만들기'를 끄고 저장한 AI에는 안내 글만 들어 있음
    const t = await doc.getPage(1).then((p: any) => p.getTextContent()).then((c: any) => c.items.map((x: any) => x.str).join(" ")).catch(() => "");
    if (/without PDF Content/i.test(t)) throw new FileError("이 AI 파일은 내용이 안 보이게 저장돼 있어요. 일러스트레이터에서 '다른 이름으로 저장 → PDF'로 저장해서 넣어 주세요.");
  }
  const sizes: { w: number; h: number }[] = [];
  for (let i = 1; i <= n; i++) {
    const pg = await doc.getPage(i);
    const v = pg.getViewport({ scale: 1 });
    const u = MM * (pg.userUnit || 1); // 아주 큰 도면은 단위를 키워 저장함
    sizes.push({ w: v.width * u, h: v.height * u });
  }
  const full = sizes.map((z) => ({ ...z }));
  const render = async (i: number, px: number) => {
    const pg = await doc.getPage(i + 1);
    const v1 = pg.getViewport({ scale: 1 });
    const v = pg.getViewport({ scale: px / Math.max(v1.width, v1.height) });
    const c = canvasOf(v.width, v.height);
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    // intent print: 화면 새로 고침을 기다리지 않아 훨씬 빠르고, 인쇄에 나오는 그대로 그림
    await pg.render({ canvasContext: g, viewport: v, intent: "print" }).promise;
    return c;
  };
  // 재단선이 들어 있는 파일이면 완성 자리를 찾아 둠
  let color: Color = null;
  let mark: Src["mark"];
  let cut: Rect | null = null; // 가운데로 맞춘 쪽 자리
  try {
    const pg = await doc.getPage(1);
    const z = full[0];
    const seen = await rawScan(file, pg.view);
    color = seen.color;
    let r = pg.rotate || (pg.userUnit || 1) !== 1 ? null : seen.trim;
    const c = await render(0, 1800);
    const drawn = marksOf(c, z.w, z.h);
    if (!r) r = drawn;
    if (r) {
      const gap = [r.x, r.y, z.w - r.x - r.w, z.h - r.y - r.h];
      const m = Math.max(0, Math.min(...gap));
      const bleed = m <= 5.5 ? Math.round(m * 10) / 10 : inkOutside(c, z.w, r);
      mark = { m, bleed, marks: m > 5.5 && !!drawn };
      if (Math.max(...gap) - m > 0.4) cut = { x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m };
    }
  } catch {}
  const same = (i: number) => !!cut && Math.abs(full[i].w - full[0].w) < 1 && Math.abs(full[i].h - full[0].h) < 1;
  if (cut) full.forEach((_, i) => same(i) && (sizes[i] = { w: cut!.w, h: cut!.h }));
  // 한 번에 하나씩만 그려서 휴대폰에서도 버티게
  let chain: Promise<any> = Promise.resolve();
  let closed = false;
  let pf: Promise<Preflight | null> | null = null;
  const last: { k: string; c: HTMLCanvasElement }[] = []; // 방금 그린 것 다시 쓰기 (판을 나눌 때 한 장을 두 번 씀)
  const out: Src = {
    id: newId(),
    name: file.name,
    n,
    kind: "pdf",
    color,
    ops: lib.OPS,
    mark,
    off: cut ? { x: cut.x, y: cut.y } : undefined,
    size: (i) => sizes[i],
    page: (i) => doc.getPage(i + 1),
    pre: async (i) => (pf ??= Preflight.open(file)).then((p) => (p && p.n === n ? p.page(i) : null)),
    draw(i, px) {
      const job = chain.then(async () => {
        if (closed) throw new Error("closed");
        const key = i + "|" + Math.round(px);
        const old = last.find((x) => x.k === key);
        if (old) return old.c;
        const c = await one();
        last.unshift({ k: key, c });
        last.length = Math.min(last.length, 2);
        return c;
      });
      const one = async () => {
        if (!same(i)) return render(i, px);
        const all = await render(i, (px * Math.max(full[i].w, full[i].h)) / Math.max(cut!.w, cut!.h));
        const k = all.width / full[i].w;
        const c = canvasOf(cut!.w * k, cut!.h * k);
        c.getContext("2d")!.drawImage(all, -cut!.x * k, -cut!.y * k);
        return c;
      };
      chain = job.catch(() => {});
      return job;
    },
    close() {
      closed = true;
      chain.then(() => doc.destroy());
    },
  };
  out.spread = await findSpread(out).catch(() => null);
  return out;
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
    color: "rgb",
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

/** PDF 여러 개를 이름 순서로 이어 붙여 한 파일처럼 봄 */
async function join(files: File[]): Promise<Src> {
  const list = [...files].sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  const ss: Src[] = [];
  try {
    for (const f of list) ss.push(await openPdf(f));
  } catch (e) {
    ss.forEach((s) => s.close());
    if (e instanceof FileError) throw new FileError(`'${list[ss.length].name}' ${e.message}`);
    throw e;
  }
  const at: [Src, number][] = ss.flatMap((s) => Array.from({ length: s.n }, (_, i): [Src, number] => [s, i]));
  const m0 = ss[0].mark;
  const alike = ss.every((s) => (!s.mark && !m0) || (s.mark && m0 && Math.abs(s.mark.m - m0.m) < 0.5));
  const cs = new Set(ss.map((s) => s.color));
  const out: Src = {
    id: newId(),
    name: `${list[0].name} 외 ${list.length - 1}개`,
    n: at.length,
    kind: "pdf",
    joined: list.map((f) => f.name),
    color: cs.size === 1 ? ss[0].color : "mixed",
    ops: ss[0].ops,
    mark: alike ? m0 : undefined,
    size: (i) => at[i][0].size(at[i][1]),
    offAt: (i) => at[i][0].off || { x: 0, y: 0 },
    page: (i) => at[i][0].page!(at[i][1]),
    pre: (i) => at[i][0].pre!(at[i][1]),
    draw: (i, px) => at[i][0].draw(at[i][1], px),
    close: () => ss.forEach((s) => s.close()),
  };
  out.spread = await findSpread(out).catch(() => null);
  return out;
}

export async function openFiles(files: File[]): Promise<Src> {
  if (!files.length) throw new FileError("파일이 없어요.");
  const ai = new Set<File>(); // 일러스트 파일은 속이 PDF인 것이 많음
  for (const f of files) if (/\.ai$/i.test(f.name) && (await f.slice(0, 1024).text().catch(() => "")).includes("%PDF")) ai.add(f);
  const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name) || ai.has(f);
  const isImg = (f: File) => /^image\/(jpeg|png|webp)$/.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);
  if (files.some((f) => f.size === 0)) throw new FileError("속이 빈 파일이에요(0KB). 다 받아졌는지 확인하고 다시 넣어 주세요.");
  const big = files.find((f) => f.size > 400 * 1024 * 1024);
  if (big) throw new FileError("파일이 400MB보다 커서 여기서는 열기 어려워요. 카톡으로 보내 주시면 저희가 확인할게요.");
  if (files.every(isImg)) return openImages(files);
  const pdf = files.filter(isPdf);
  if (pdf.length === 1 && files.length === 1) return openPdf(pdf[0]);
  if (pdf.length > 1 && pdf.length === files.length) return join(pdf);
  if (files.some((f) => /\.hei[cf]$/i.test(f.name))) throw new FileError("아이폰 사진(HEIC)은 열 수 없어요. JPG로 바꿔서 넣어 주세요.");
  const om = files.map((f) => officeMsg(f.name)).find(Boolean);
  if (om) throw new FileError(om);
  throw new FileError("PDF와 JPG · PNG 그림만 열 수 있어요. 한글 · PPT · AI 파일은 PDF로 저장해서 넣어 주세요.");
}

// ── 예시 파일 (직접 그린 그림) ──
export type SampleKind = "cover" | "inner" | "booklet" | "leaflet" | "poster" | "card";
const HUES = ["#00AEEF", "#EC008C", "#02377C", "#F2B600", "#1E4BD2", "#EC008C"]; // 다인 로고 색
export function openSample(kind: SampleKind): Src {
  const book = (i: number, n: number) => ({ w: 216, h: 303, p: i, n });
  const n = kind === "cover" ? 1 : kind === "inner" ? 40 : kind === "booklet" ? 16 : kind === "leaflet" || kind === "card" ? 2 : 1;
  const T = 40 * 0.118 * 0.5; // 표지 예시의 책등 (40쪽 = 20장)
  const size = (i: number) =>
    kind === "cover" ? { w: 420 + T + 6, h: 303 } : kind === "leaflet" ? { w: 303, h: 216 } : kind === "poster" ? { w: 420, h: 594 } : kind === "card" ? { w: 94, h: 54 } : { w: book(i, n).w, h: 303 };
  const paint = (g: CanvasRenderingContext2D, i: number) => {
    const { w, h } = size(i);
    const F = (px: number, wt = 700) => (g.font = `${wt} ${px}px Pretendard, "Pretendard Variable", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`);
    // 다인 로고의 네 조각(파랑 · 자홍 · 노랑 · 남색)을 크게 놓은 표지
    const mark = (x: number, y: number, S: number) => {
      const a = S * 0.4646;
      const b = S * 0.5354;
      const r = S * 0.33;
      const cell = (c: string, X: number, Y: number, rr: number[]) => {
        g.fillStyle = c;
        g.beginPath();
        const [tl, tr, br, bl] = rr;
        g.moveTo(X + tl, Y);
        g.arcTo(X + a, Y, X + a, Y + a, tr);
        g.arcTo(X + a, Y + a, X, Y + a, br);
        g.arcTo(X, Y + a, X, Y, bl);
        g.arcTo(X, Y, X + a, Y, tl);
        g.fill();
      };
      cell("#00AEEF", x, y, [0, 0, 0, 0]);
      cell("#FFF200", x, y + b, [0, 0, 0, 0]);
      cell("#EC008C", x + b, y, [0, r, 0, 0]);
      cell("#02377C", x + b, y + b, [0, 0, r, 0]);
    };
    const NAVY = "#02377C";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.textBaseline = "alphabetic";
    if (kind === "cover") {
      g.fillStyle = NAVY;
      g.fillRect(0, 0, 213 + T, h);
      const x = 213 + T;
      mark(x + 26, 112, 158);
      g.fillStyle = NAVY;
      F(27, 900);
      g.fillText("다인인쇄소", x + 25, 52);
      F(8, 600);
      g.fillText("종이가 책이 되기까지", x + 26, 68);
      F(5.5, 700);
      g.fillText("DAIN PRINT · 예시 책", x + 26, 286);
      g.fillStyle = "#fff";
      F(8, 700);
      g.fillText("뒤표지", 27, 40);
      F(5, 400);
      g.fillText("뒤표지 · 책등 · 앞표지가 한 장으로 이어진 표지예요.", 27, 52);
      ["#00AEEF", "#EC008C", "#FFF200", "#ffffff"].forEach((c, k) => {
        g.fillStyle = c;
        g.fillRect(27 + k * 13, 268, 10, 10);
      });
      return;
    }
    if (kind === "card") {
      if (i) {
        g.fillStyle = NAVY;
        g.fillRect(0, 0, w, h);
        mark(35, 15, 24);
        return;
      }
      mark(11, 11, 12);
      g.fillStyle = NAVY;
      F(6.4, 900);
      g.fillText("김다인", 11, 34);
      F(2.5, 600);
      g.fillText("다인인쇄소 · 예시 명함", 11, 39.5);
      g.fillStyle = "#4A5363";
      F(2.3, 500);
      ["010-0000-0000", "서울 중구 충무로", "www.dainprint.co.kr"].forEach((x, k) => g.fillText(x, 55, 34 + k * 4.2));
      return;
    }
    if (kind === "poster") {
      mark(50, 210, 320);
      g.fillStyle = NAVY;
      F(58, 900);
      g.fillText("다인 인쇄전", 48, 112);
      F(15, 600);
      g.fillText("서울 충무로 · 예시 포스터", 50, 142);
      F(9, 500);
      g.fillText("이 글자는 끝에 너무 붙어 있어요", 1.2, 592);
      return;
    }
    if (kind === "leaflet") {
      const cs = i === 0 ? ["#E9F6FD", "#ffffff", "#02377C"] : ["#ffffff", "#FFFBD6", "#ffffff"];
      const xs = [0, 101, 202, 303]; // 일부러 똑같이 나눈 예시 (실제는 97·100·100)
      const tt = i === 0 ? ["안쪽으로 접히는 면", "뒤표지", "앞표지"] : ["안쪽 1", "안쪽 2", "안쪽 3"];
      cs.forEach((c, k) => {
        g.fillStyle = c;
        g.fillRect(xs[k], 0, xs[k + 1] - xs[k], h);
        g.fillStyle = c === NAVY ? "#fff" : "#0D1526";
        F(9, 800);
        g.fillText(tt[k], xs[k] + 14, 40);
        g.fillStyle = c === NAVY ? "rgba(255,255,255,.75)" : "#6E7684";
        F(4.6, 400);
        for (let r = 0; r < 9; r++) g.fillText("인쇄와 제본을 한 번에 살펴보는 예시 글", xs[k] + 14, 58 + r * 9);
        g.fillStyle = HUES[(k + i * 3) % 6];
        g.fillRect(xs[k] + 14, 146, 73, 44);
      });
      return;
    }
    // 책 속지 · 소책자
    if (kind === "booklet" && (i === 0 || i === n - 1)) {
      g.fillStyle = i ? NAVY : "#FFF200";
      g.fillRect(0, 0, w, h);
      if (!i) {
        g.fillStyle = "#fff";
        g.fillRect(0, 96, w, h - 96);
        mark(29, 118, 158);
      }
      g.fillStyle = i ? "#fff" : NAVY;
      F(i ? 9 : 27, 900);
      g.fillText(i ? "감사합니다" : "다인 매거진", 28, i ? 42 : 62);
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
