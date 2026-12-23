// 책장 넘기는 소리: 파일 없이 브라우저가 바로 만들어 냄. 처음에는 늘 꺼져 있음
let ac: AudioContext | null = null;
let last = 0;

/** 켤 때 (손님이 버튼을 누른 순간에만 소리를 낼 수 있음) */
export function soundOn(): boolean {
  try {
    ac ??= new AudioContext();
    ac.resume();
    return true;
  } catch {
    return false;
  }
}
const bump = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

/** 종이 한 장 소리를 그려 냄: 집어 듦(바스락) → 넘어가며 스침(쉬익) → 내려앉음(탁) */
export function paper(sr: number, stiff: boolean): Float32Array<ArrayBuffer> {
  const D = stiff ? 0.72 : 0.6;
  const n = Math.floor(sr * D);
  const out = new Float32Array(n);
  let lo = 0, b1 = 0, b2 = 0, hp = 0, prev = 0, crk = 0, slap = 0;
  const v = 0.9 + Math.random() * 0.2;
  for (let i = 0; i < n; i++) {
    const t = i / sr / D;
    const w = Math.random() * 2 - 1;
    // 스침: 가운데로 갈수록 밝아지는 바람 소리
    const fc = (stiff ? 700 : 1100) + (stiff ? 1900 : 3600) * bump(t, 0.56, 0.24);
    const k = 1 - Math.exp((-2 * Math.PI * fc) / sr);
    b1 += (w - b1) * k;
    b2 += (b1 - b2) * k;
    lo += (b2 - lo) * (1 - Math.exp((-2 * Math.PI * 320) / sr));
    const swish = (b2 - lo) * (0.35 * bump(t, 0.13, 0.08) + 1.0 * bump(t, 0.56, 0.17)) * 1.5;
    // 바스락: 드문드문 튀는 짧은 소리
    if (Math.random() < 0.0011 * (0.25 + 2.4 * bump(t, 0.1, 0.09) + 1.3 * bump(t, 0.6, 0.2))) crk = 0.25 + Math.random() * 0.75;
    crk *= stiff ? 0.9925 : 0.988;
    hp = 0.86 * (hp + w - prev);
    prev = w;
    const crackle = hp * crk * 0.42;
    // 내려앉음
    const s = t - 0.84;
    const e = s > 0 ? Math.exp(-s * (stiff ? 26 : 38)) * Math.min(1, s * 260) : 0;
    slap += (w - slap) * (stiff ? 0.09 : 0.16);
    const land = slap * e * (stiff ? 2.6 : 1.7) + Math.sin(2 * Math.PI * (stiff ? 105 : 150) * s * D) * e * (stiff ? 0.3 : 0.12);
    out[i] = (swish + crackle + land) * v * Math.min(1, t * 40) * Math.min(1, (1 - t) * 25);
  }
  let p = 0;
  for (const x of out) p = Math.max(p, Math.abs(x));
  const g = 0.62 / (p || 1);
  for (let i = 0; i < n; i++) out[i] *= g;
  return out;
}
/** 한 장 넘기는 소리. stiff = 표지처럼 두꺼운 장 */
export function flipSound(stiff = false) {
  if (!ac) return;
  const t = ac.currentTime;
  if (t - last < 0.16 && last) return; // 빠르게 훑을 때 겹쳐서 시끄럽지 않게
  last = t;
  const d = paper(ac.sampleRate, stiff);
  const b = ac.createBuffer(1, d.length, ac.sampleRate);
  b.copyToChannel(d, 0);
  const s = ac.createBufferSource();
  s.buffer = b;
  s.connect(ac.destination);
  s.start();
}
