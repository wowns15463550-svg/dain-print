// 넘기는 영상 저장 (MP4). 손님 기기 안에서만 만들어지고 어디로도 보내지 않음
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { paper } from "./sound";
import type { View3D } from "./view3d";

export type Shape = "tall" | "square" | "wide";
export type Film = { blob: Blob; w: number; h: number; sec: number; sound: boolean; /** 어디서나 열리는 형식인지 (H.264) */ wide: boolean };
/** 영상에 넣는 글: 사양 줄과, n장 넘겼을 때 왼쪽 · 오른쪽 이름 */
export type Look = "card" | "navy" | "plain" | "ticket";
export type FilmText = { look?: Look; rows: [string, string][]; sides?: (n: number) => [string, string]; folds?: FoldTags | null; /** 낱장(포스터 · 명함) */ loose?: boolean };
/** 리플렛 칸 이름 · 폭과 접는 선에서 벗어난 mm. 0 = 겉면, 1 = 안쪽면 */
export type FoldTags = { panels: [string, number][][]; off: (number | undefined)[][]; steps: string[] };
export const canFilm = () => typeof window !== "undefined" && "VideoEncoder" in window && "VideoFrame" in window;

/** 영상 아래에 작게 들어가는 안내 */
export const NOTE = ["쪽 순서와 왼쪽 · 오른쪽을 확인하는 참고용 영상이에요.", "실제 인쇄물과 색 · 질감은 다를 수 있어요."];
const FPS = (typeof window !== "undefined" && (window as any).__filmFps) || 30; // 시험할 때만 낮춤
const SR = 48000;
const SIZE: Record<Shape, [number, number]> = { tall: [1080, 1920], square: [1080, 1080], wide: [1920, 1080] };

async function pickVideo(w: number, h: number) {
  const rate = Math.round(w * h * FPS * 0.13);
  for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42e028", "avc1.42001f"])
    for (const hardwareAcceleration of ["no-preference", "prefer-software"] as const) {
      const c: VideoEncoderConfig = { codec, width: w, height: h, bitrate: rate, framerate: FPS, hardwareAcceleration, avc: { format: "avc" } };
      try {
        if ((await VideoEncoder.isConfigSupported(c)).supported) return { c, avc: true };
      } catch {}
    }
  const c: VideoEncoderConfig = { codec: "vp09.00.40.08", width: w, height: h, bitrate: rate, framerate: FPS };
  try {
    if ((await VideoEncoder.isConfigSupported(c)).supported) return { c, avc: false };
  } catch {}
  return null;
}
async function pickAudio() {
  if (!("AudioEncoder" in window)) return null;
  const c = { codec: "mp4a.40.2", sampleRate: SR, numberOfChannels: 2, bitrate: 128000 };
  try {
    return (await AudioEncoder.isConfigSupported(c)).supported ? c : null;
  } catch {
    return null;
  }
}
const tick = (() => {
  // 다른 탭을 보고 있어도 느려지지 않게
  const ch = new MessageChannel();
  const q: (() => void)[] = [];
  ch.port1.onmessage = () => q.shift()?.();
  return () => new Promise<void>((ok) => (q.push(ok), ch.port2.postMessage(0)));
})();
const pic = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });

/** 영상을 만듦. stop()이 true면 그만둠 (null을 돌려줌) */
export async function makeFilm(view: View3D, shape: Shape, sound: boolean, text: FilmText | null, onStep: (k: number) => void, stop: () => boolean): Promise<Film | null> {
  let [w, h] = SIZE[shape];
  const small = Math.min(innerWidth, innerHeight) < 700 ? 2 / 3 : 1; // 휴대폰은 720p
  const s = (window as any).__filmScale || small;
  [w, h] = [w, h].map((x) => Math.round((x * s) / 2) * 2);
  const v = await pickVideo(w, h);
  if (!v) throw new Error("no encoder");
  const a = sound ? await pickAudio() : null;
  const target = new ArrayBufferTarget();
  const mux = new Muxer({ target, fastStart: "in-memory", video: { codec: v.avc ? "avc" : "vp9", width: w, height: h, frameRate: FPS }, ...(a ? { audio: { codec: "aac" as const, sampleRate: SR, numberOfChannels: 2 } } : {}) });
  let bad: any = null;
  const enc = new VideoEncoder({ output: (c, meta) => mux.addVideoChunk(c, meta), error: (e) => (bad = e) });
  enc.configure(v.c);
  const logo = await pic("/assets/logo-dain.svg");
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const g = cv.getContext("2d")!;
  const m = Math.min(w, h);
  const font = (px: number, b = 700) => `${b} ${Math.round(px)}px Pretendard, "Noto Sans KR", sans-serif`;
  const lw = m * 0.2;
  const lh = logo ? (lw * logo.height) / logo.width : 0;
  const noteA = text?.folds ? "접히는 자리를 확인하는 참고용 영상이에요." : text?.loose ? "앞뒤 모습을 확인하는 참고용 영상이에요." : NOTE[0];
  await (document as any).fonts?.load?.("700 30px Pretendard", (text?.rows.flat().join("") || "") + "왼쪽오른쪽위아래내지표지안쪽백지뒷면빈쪽·()0123456789dainprint.co.kr제작 사양" + NOTE.join("") + noteA + "접는 선어긋남mm" + (text?.folds ? text.folds.steps.join("") + text.folds.panels.flat().map((x) => x[0]).join("") : "")).catch?.(() => {});
  const rows = text?.rows || [];
  const top = shape === "tall" ? h * 0.075 : m * 0.045; // 로고 자리
  const p0 = m * 0.018;
  const look = text?.look || "plain";
  const [pillBg, pillInk] = look === "navy" ? ["#0E1A33", "#fff"] : look === "plain" ? ["#FFE14A", "#0D1526"] : look === "ticket" ? ["#fff", "#0D1526"] : ["#1E4BD2", "#fff"];
  const board = rows.length ? specBoard(rows, shape, w, h, m, top + lh + p0 * 2 + m * 0.02, font, look) : null;
  const room = !board ? { x: 0, y: 0, k: 1, up: 1 } : shape === "tall" ? { x: 0, y: 0.115, k: 1, up: 1.22 } : shape === "square" ? { x: 0, y: -0.095, k: 1.2, up: 1.12 } : { x: 0.135, y: 0, k: 1.06, up: 1 };
  const pill = (t: string, x: number, y: number) => {
    g.font = font(m * 0.034);
    const W = g.measureText(t).width + m * 0.05;
    const H = m * 0.062;
    const X = Math.min(w - W - m * 0.02, Math.max(m * 0.02, x - W / 2));
    g.fillStyle = pillBg;
    g.beginPath();
    g.roundRect ? g.roundRect(X, y - H / 2, W, H, H / 2) : g.rect(X, y - H / 2, W, H);
    g.fill();
    if (look === "ticket") {
      g.strokeStyle = "#0D1526";
      g.lineWidth = m * 0.003;
      g.stroke();
    }
    g.fillStyle = pillInk;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(t, X + W / 2, y + m * 0.002);
    g.textBaseline = "alphabetic";
  };
  /** 가운데 놓는 이름표: 굵은 한 줄 + 작은 한 줄 */
  const tag = (a: string, b: string, x: number, y: number, bg: string, ink: string, k: number) => {
    const px = m * k;
    const small = px * 0.74;
    g.font = font(small, 600);
    const wb = b ? g.measureText(b).width : 0;
    g.font = font(px, 800);
    const W = Math.max(wb, g.measureText(a).width) + px * 1.3;
    const H = px * (b ? 2.55 : 1.75);
    const X = Math.min(w - W - m * 0.012, Math.max(m * 0.012, x - W / 2));
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect ? g.roundRect(X, y - H / 2, W, H, px * 0.55) : g.rect(X, y - H / 2, W, H);
    g.fill();
    g.fillStyle = ink;
    g.textAlign = "center";
    g.fillText(a, X + W / 2, y + px * (b ? -0.1 : 0.36));
    if (b) (g.font = font(small, 600)), g.fillText(b, X + W / 2, y + px * 0.82);
  };
  // 바탕 없이 흰 글씨 두 줄. '참고용'만 굵은 노란색. y는 첫 줄 자리
  const note = (x: number, y: number, k: number) => {
    const px = m * k;
    const [a, b] = noteA.split("참고용");
    const parts: [string, string, number][] = [[a, "#fff", 600], ["참고용", "#FFE14A", 800], [b, "#fff", 600]];
    const wide = parts.map(([t, , b]) => ((g.font = font(px, b)), g.measureText(t).width));
    g.shadowColor = "rgba(10,16,30,.85)";
    g.lineJoin = "round";
    const put = (t: string, X: number, Y: number, c: string) => {
      g.shadowBlur = px * 0.5;
      g.strokeStyle = "rgba(20,26,40,.55)";
      g.lineWidth = px * 0.1;
      g.strokeText(t, X, Y);
      g.shadowBlur = 0;
      g.fillStyle = c;
      g.fillText(t, X, Y);
    };
    g.textAlign = "left";
    let X = x - wide.reduce((p, q) => p + q, 0) / 2;
    parts.forEach(([t, c, b], n) => ((g.font = font(px, b)), put(t, X, y, c), (X += wide[n])));
    g.textAlign = "center";
    g.font = font(px, 600);
    put(NOTE[1], x, y + px * 1.45, "#fff");
    g.shadowColor = "transparent";
  };
  let i = 0;
  let sec = 0;
  try {
    const res = await view.film(w, h, FPS, room, async (gl, t, total, spot, on, memo) => {
      sec = total;
      if (stop() || bad) return false;
      const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      bg.addColorStop(0, "#FBFCFE");
      bg.addColorStop(1, "#DDE4F0");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.drawImage(gl, 0, 0, w, h);
      if (board && on > 0) {
        g.globalAlpha = on; // 처음에만 보이고, 책장을 넘기기 시작하면 사라짐
        g.drawImage(board.cv, board.x, board.y);
        g.globalAlpha = 1;
      }
      if (logo) {
        // 작은 로고 (릴스 · 쇼츠 글자에 안 가리게 왼쪽 위)
        const p = m * 0.018;
        const [x, y] = [m * 0.045, top];
        g.fillStyle = "rgba(255,255,255,.82)";
        g.beginPath();
        g.roundRect ? g.roundRect(x, y, lw + p * 2, lh + p * 2, m * 0.012) : g.rect(x, y, lw + p * 2, lh + p * 2);
        g.fill();
        g.drawImage(logo, x + p, y + p, lw, lh);
      }
      if (spot?.fold && text?.folds) {
        const { out, panels, lines, step } = spot.fold;
        const F = text.folds;
        g.globalAlpha = Math.max(0, spot.a);
        if (step) tag(F.steps[Math.min(step, F.steps.length) - 1], "", w / 2, shape === "tall" ? h * 0.8 : h - m * 0.09, "#E5006D", "#fff", 0.044);
        else {
          const k = out ? 0 : 1;
          lines.forEach(([x, y], i) => {
            const d = F.off[k][i];
            const bad = d !== undefined && Math.abs(d) > 0.9;
            tag("접는 선", bad ? `${Math.abs(d).toFixed(1)}mm 어긋남` : "", x * w, y * h - m * (bad ? 0.055 : 0.035), bad ? "#D92B20" : "#E5006D", "#fff", 0.03);
          });
          panels.forEach(([x, y], i) => F.panels[k][i] && tag(`${+F.panels[k][i][1].toFixed(1)}mm`, F.panels[k][i][0], x * w, y * h + m * 0.05, pillBg, pillInk, 0.034));
        }
        g.globalAlpha = 1;
      }
      const nm = spot && !spot.fold && text?.sides?.(spot.at);
      if (spot && nm) {
        g.globalAlpha = Math.max(0, spot.a);
        const d = m * 0.045;
        if (nm[0]) pill(nm[0], spot.l[0] * w, spot.l[1] * h + d);
        if (nm[1]) pill(nm[1], spot.r[0] * w, spot.r[1] * h + d);
        g.globalAlpha = 1;
      }
      // 참고용 안내: 사양이 사라진 뒤 첫 장을 보는 동안만, 빨리 넘기기 시작하면 사라짐
      const nt = Math.min(board ? 1 - on : 1, memo);
      if (nt > 0) {
        g.globalAlpha = nt;
        if (shape === "wide") note(w - m * (text?.folds ? 0.335 : 0.425), m * 0.065, 0.033); // 가로는 책 아래에 자리가 없어 오른쪽 위
        else note(w / 2, shape === "tall" ? h * 0.8 : h - m * (text?.folds ? 0.066 : 0.085), text?.folds && shape === "square" ? 0.036 : 0.0385);
        g.globalAlpha = 1;
      }
      const e = Math.min(1, Math.max(0, (t - (total - 1.8)) / 0.5));
      if (e > 0) {
        g.globalAlpha = e;
        g.fillStyle = "#fff";
        g.fillRect(0, 0, w, h);
        if (logo) {
          const W = m * 0.5;
          const H = (W * logo.height) / logo.width;
          g.drawImage(logo, (w - W) / 2, h / 2 - H, W, H);
        }
        g.fillStyle = "#0D1526";
        g.textAlign = "center";
        g.font = font(m * 0.036);
        g.fillText("dainprint.co.kr", w / 2, h / 2 + m * 0.075);
        g.globalAlpha = 1;
      }
      const f = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(f, { keyFrame: i % (FPS * 2) === 0 });
      f.close();
      i++;
      onStep(t / total);
      do await tick();
      while (enc.encodeQueueSize > 6 && !bad && !stop());
      return true;
    });
    if (bad) throw bad;
    if (!res?.ok) return null;
    await enc.flush();
    if (a) await addSound(mux, a, res.turns, sec);
    if (bad) throw bad;
    mux.finalize();
    return { blob: new Blob([target.buffer], { type: "video/mp4" }), w, h, sec, sound: !!a, wide: v.avc };
  } finally {
    if (enc.state !== "closed") enc.close();
  }
}

/** 사양표: 세로는 로고 아래, 정사각은 맨 아래 두 줄, 가로는 왼쪽. 모양 4가지 */
function specBoard(rows: [string, string][], shape: Shape, w: number, h: number, m: number, below: number, font: (px: number, b?: number) => string, look: Look) {
  const cv = document.createElement("canvas");
  const g = cv.getContext("2d")!;
  const tick = look === "ticket";
  const plain = look === "plain";
  const pad = m * (tick ? 0.022 : 0.028);
  const x = m * 0.045;
  const cols = shape === "square" ? 2 : 1;
  const px = shape === "tall" ? m * 0.036 : shape === "square" ? m * 0.026 : m * 0.028;
  const W = shape === "wide" ? w * 0.255 : w - 2 * x;
  const colW = (W - pad * 2 - (cols - 1) * pad * (tick ? 2 : 1)) / cols;
  const stack = shape === "wide"; // 좁은 칸은 이름 아래에 값
  const key = px * (stack ? 0 : 3.1);
  const line = px * 1.42;
  const gap = px * (tick ? 0.62 : 0.42);
  const head = tick && shape !== "square" ? px * 1.9 : 0; // 작업표 머리
  // 긴 값은 줄을 나눔 (가운뎃점 자리에서)
  const wrap = (t: string) => {
    g.font = font(px);
    const out: string[] = [];
    let cur = "";
    for (const part of t.split(" · ")) {
      const next = cur ? `${cur} · ${part}` : part;
      if (cur && g.measureText(next).width > colW - key) out.push(cur), (cur = part);
      else cur = next;
    }
    return [...out, cur];
  };
  const cells = rows.map(([k, v]) => ({ k, v: wrap(v) }));
  const hOf = (c: { v: string[] }) => c.v.length * line + (stack ? px * 1.25 : 0) + gap;
  const per = Math.ceil(cells.length / cols);
  const colsOf = Array.from({ length: cols }, (_, i) => cells.slice(i * per, (i + 1) * per));
  const H = Math.max(...colsOf.map((c) => c.reduce((a, b) => a + hOf(b), 0))) + pad * 2 - gap + head;
  const y0 = shape === "square" ? h - H - x : below;
  // 글자만: 화면 전체를 쓰고 글자 뒤만 어둡게
  cv.width = Math.ceil(plain ? w : W);
  cv.height = Math.ceil(plain ? h : H);
  if (plain) {
    const q = shape === "wide" ? g.createLinearGradient(0, 0, w * 0.34, 0) : shape === "tall" ? g.createLinearGradient(0, 0, 0, y0 + H * 1.35) : g.createLinearGradient(0, h, 0, y0 - H * 0.3);
    q.addColorStop(0, "rgba(10,16,30,.78)");
    q.addColorStop(0.6, "rgba(10,16,30,.6)");
    q.addColorStop(1, "rgba(10,16,30,0)");
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.translate(x, y0);
  } else {
    g.fillStyle = look === "navy" ? "rgba(14,26,51,.94)" : tick ? "#fff" : "rgba(255,255,255,.93)";
    g.beginPath();
    tick ? g.rect(0, 0, W, H) : g.roundRect(0, 0, W, H, m * 0.014);
    g.fill();
  }
  g.textBaseline = "middle";
  if (look === "navy") {
    // 왼쪽 CMYK 세로 띠
    g.save();
    g.clip();
    ["#1FAFE6", "#E5127D", "#FFE600", "#2B3A5C"].forEach((c, i) => ((g.fillStyle = c), g.fillRect(0, (H * i) / 4, m * 0.009, H / 4 + 1)));
    g.restore();
  }
  if (tick) {
    g.fillStyle = "#0D1526";
    g.fillRect(0, 0, W, head);
    g.fillStyle = "#fff";
    g.font = font(px * 0.95);
    if (head) g.fillText("제작 사양", pad, head / 2);
    if (!stack) {
      g.fillStyle = "#EEF1F6";
      for (let i = 0; i < cols; i++) g.fillRect(i * (colW + pad * 2), head, pad + key - px * 0.45, H - head);
    }
  }
  const [cKey, cVal] = look === "navy" ? ["#9DB4E8", "#fff"] : plain ? ["#FFE14A", "#fff"] : ["#5B6577", "#0D1526"];
  colsOf.forEach((c, i) => {
    let y = pad + head;
    const X = pad + i * (colW + pad * (tick ? 2 : 1));
    c.forEach((r, n) => {
      if (tick && n) {
        g.fillStyle = "#C9D0DC";
        g.fillRect(X - pad, y - gap / 2, colW + pad * 2, Math.max(1, m * 0.0016));
      }
      g.fillStyle = cKey;
      g.font = font(stack ? px * 0.8 : px, plain ? 700 : 600);
      g.fillText(r.k, X, y + (stack ? px * 0.55 : line / 2));
      if (stack) y += px * 1.25;
      g.fillStyle = cVal;
      g.font = font(px);
      for (const t of r.v) {
        g.fillText(t, X + key, y + line / 2, colW - key);
        y += line;
      }
      y += gap;
    });
  });
  if (tick) {
    g.strokeStyle = "#0D1526";
    g.lineWidth = m * 0.004;
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, W - g.lineWidth, H - g.lineWidth);
    if (cols > 1) g.fillStyle = "#0D1526", g.fillRect(colW + pad * 2, head, m * 0.002, H - head);
  }
  return { cv, x: plain ? 0 : x, y: plain ? 0 : y0 };
}

async function addSound(mux: Muxer<ArrayBufferTarget>, c: AudioEncoderConfig, turns: { t: number; stiff: boolean }[], sec: number) {
  const n = Math.ceil(sec * SR);
  const mono = new Float32Array(n);
  for (const x of turns) {
    const p = paper(SR, x.stiff);
    const o = Math.round((x.t + 0.04) * SR);
    for (let j = 0; j < p.length && o + j < n; j++) mono[o + j] = Math.max(-1, Math.min(1, mono[o + j] + p[j]));
  }
  let bad: any = null;
  const enc = new AudioEncoder({ output: (k, meta) => mux.addAudioChunk(k, meta), error: (e) => (bad = e) });
  enc.configure(c);
  const B = SR / 10;
  for (let o = 0; o < n; o += B) {
    const len = Math.min(B, n - o);
    const d = new Float32Array(len * 2);
    d.set(mono.subarray(o, o + len), 0);
    d.set(mono.subarray(o, o + len), len);
    const f = new AudioData({ format: "f32-planar", sampleRate: SR, numberOfFrames: len, numberOfChannels: 2, timestamp: Math.round((o / SR) * 1e6), data: d });
    enc.encode(f);
    f.close();
  }
  await enc.flush();
  enc.close();
  if (bad) throw bad;
}
