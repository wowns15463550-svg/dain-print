// 넘기는 영상 저장 (MP4). 손님 기기 안에서만 만들어지고 어디로도 보내지 않음
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { paper } from "./sound";
import type { View3D } from "./view3d";

export type Shape = "tall" | "square" | "wide";
export type Film = { blob: Blob; w: number; h: number; sec: number; sound: boolean; /** 어디서나 열리는 형식인지 (H.264) */ wide: boolean };
export const canFilm = () => typeof window !== "undefined" && "VideoEncoder" in window && "VideoFrame" in window;

const FPS = 30;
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
export async function makeFilm(view: View3D, shape: Shape, sound: boolean, onStep: (k: number) => void, stop: () => boolean): Promise<Film | null> {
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
  let i = 0;
  let sec = 0;
  try {
    const res = await view.film(w, h, FPS, async (gl, t, total) => {
      sec = total;
      if (stop() || bad) return false;
      const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      bg.addColorStop(0, "#FBFCFE");
      bg.addColorStop(1, "#DDE4F0");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.drawImage(gl, 0, 0, w, h);
      if (logo) {
        // 작은 로고 (릴스 · 쇼츠 글자에 안 가리게 왼쪽 위)
        const p = m * 0.018;
        const [x, y] = [m * 0.045, shape === "tall" ? h * 0.075 : m * 0.045];
        g.fillStyle = "rgba(255,255,255,.82)";
        g.beginPath();
        g.roundRect ? g.roundRect(x, y, lw + p * 2, lh + p * 2, m * 0.012) : g.rect(x, y, lw + p * 2, lh + p * 2);
        g.fill();
        g.drawImage(logo, x + p, y + p, lw, lh);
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
