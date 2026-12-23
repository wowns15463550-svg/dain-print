// 책장 넘기는 소리: 파일 없이 브라우저가 바로 만들어 냄. 처음에는 늘 꺼져 있음
let ac: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let last = 0;

/** 켤 때 (손님이 버튼을 누른 순간에만 소리를 낼 수 있음) */
export function soundOn(): boolean {
  try {
    ac ??= new AudioContext();
    ac.resume();
    if (!noise) {
      noise = ac.createBuffer(1, ac.sampleRate * 1.2, ac.sampleRate);
      const d = noise.getChannelData(0);
      // 고른 바람 소리 + 드문드문 바스락
      let g = 0;
      for (let i = 0; i < d.length; i++) {
        if (Math.random() < 0.0022) g = 0.5 + Math.random() * 0.9;
        g *= 0.994;
        d[i] = (Math.random() * 2 - 1) * (0.32 + g);
      }
    }
    return true;
  } catch {
    return false;
  }
}
/** 한 장 넘기는 소리. stiff = 표지처럼 두꺼운 장 */
export function flipSound(stiff = false) {
  if (!ac || !noise) return;
  const t = ac.currentTime + 0.02;
  if (t - last < 0.14) return; // 빠르게 훑을 때 겹쳐서 시끄럽지 않게
  last = t;
  const len = stiff ? 0.62 : 0.5;
  const r = 0.92 + Math.random() * 0.16;
  const s = ac.createBufferSource();
  s.buffer = noise;
  s.playbackRate.value = r * (stiff ? 0.72 : 1);
  const f = ac.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 0.65;
  f.frequency.setValueAtTime(stiff ? 900 : 1500, t);
  f.frequency.exponentialRampToValueAtTime(stiff ? 2400 : 4600, t + len * 0.55);
  f.frequency.exponentialRampToValueAtTime(stiff ? 700 : 1700, t + len);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.1, t + 0.07); // 집어 들고
  g.gain.exponentialRampToValueAtTime(0.05, t + len * 0.4);
  g.gain.exponentialRampToValueAtTime(0.17, t + len * 0.72); // 넘어가며 스침
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(ac.destination);
  s.start(t, Math.random() * 0.4, len + 0.05);
  // 툭 내려앉는 소리
  const o = ac.createOscillator();
  const og = ac.createGain();
  const e = t + len * 0.86;
  o.frequency.setValueAtTime(stiff ? 120 : 165, e);
  o.frequency.exponentialRampToValueAtTime(58, e + 0.11);
  og.gain.setValueAtTime(0.0001, e);
  og.gain.exponentialRampToValueAtTime(stiff ? 0.12 : 0.035, e + 0.012);
  og.gain.exponentialRampToValueAtTime(0.0001, e + 0.13);
  o.connect(og).connect(ac.destination);
  o.start(e);
  o.stop(e + 0.15);
}
