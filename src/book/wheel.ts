/** 페이지를 내리다가 마우스가 그림 위를 지나갈 때는 확대하지 않고 페이지가 그대로 움직이게 */
let lastOut = -1e9;
if (typeof window !== "undefined")
  window.addEventListener("wheel", (e) => {
    if (!(e.target as Element)?.closest?.(".pv-stage")) lastOut = e.timeStamp;
  }, { capture: true, passive: true });
export function passing(e: WheelEvent) {
  const on = !document.querySelector(".pv-stage.big") && e.timeStamp - lastOut < 260;
  if (on) lastOut = e.timeStamp;
  return on;
}
/** 휠 한 번에 움직이는 양 (마우스 · 노트북 터치패드 · 두 손가락 벌리기 모두 비슷하게) */
export const wheelK = (e: WheelEvent) => e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1) * (e.ctrlKey ? 0.008 : 0.0017);

type Pt = { x: number; y: number };
/** 재단선 보기: 휠로 확대, 끌어서 옮기기, 두 손가락 벌리기 */
export function panZoom(box: HTMLElement, on: (k: number) => void) {
  const el = box.firstElementChild as HTMLElement;
  let k = 1, x = 0, y = 0;
  const pts = new Map<number, Pt>();
  const put = () => {
    const w = box.clientWidth, h = box.clientHeight;
    const mx = (w * (k - 1)) / 2, my = (h * (k - 1)) / 2;
    x = Math.max(-mx, Math.min(mx, x));
    y = Math.max(-my, Math.min(my, y));
    el.style.transform = k > 1.001 ? `translate(${x}px,${y}px) scale(${k})` : "";
    box.style.cursor = k > 1.001 ? "move" : "";
    box.style.touchAction = k > 1.001 ? "none" : "pan-y";
    on(k);
  };
  const at = (n: number, p?: Pt) => {
    const b = box.getBoundingClientRect();
    const cx = (p ? p.x - b.left : b.width / 2) - b.width / 2;
    const cy = (p ? p.y - b.top : b.height / 2) - b.height / 2;
    const m = Math.max(1, Math.min(8, n));
    x = cx - ((cx - x) * m) / k;
    y = cy - ((cy - y) * m) / k;
    k = m;
    put();
  };
  const wheel = (e: WheelEvent) => {
    if (passing(e)) return;
    const n = k * Math.exp(-wheelK(e));
    if ((n <= 1 && k === 1) || (n >= 8 && k === 8)) return;
    e.preventDefault();
    at(n, { x: e.clientX, y: e.clientY });
  };
  const down = (e: PointerEvent) => {
    if (e.button > 1) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.button === 1) e.preventDefault();
    if (k > 1 || pts.size > 1) box.setPointerCapture(e.pointerId);
  };
  const gap = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  const move = (e: PointerEvent) => {
    const o = pts.get(e.pointerId);
    if (!o) return;
    const g0 = pts.size === 2 ? gap() : null;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g0) {
      const g = gap();
      x += g.c.x - g0.c.x;
      y += g.c.y - g0.c.y;
      at((k * g.d) / Math.max(1, g0.d), g.c);
    } else if (k > 1) {
      x += e.clientX - o.x;
      y += e.clientY - o.y;
      put();
    }
  };
  const up = (e: PointerEvent) => pts.delete(e.pointerId);
  const two = (e: TouchEvent) => e.touches.length > 1 && e.preventDefault();
  const dbl = (e: MouseEvent) => at(k > 1.01 ? 1 : 2.5, { x: e.clientX, y: e.clientY });
  box.addEventListener("wheel", wheel, { passive: false });
  box.addEventListener("touchmove", two, { passive: false });
  box.addEventListener("pointerdown", down);
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerup", up);
  box.addEventListener("pointercancel", up);
  box.addEventListener("dblclick", dbl);
  put();
  return {
    zoom: (f: number) => at(k * f),
    reset: () => at(1),
    off() {
      box.removeEventListener("wheel", wheel);
      box.removeEventListener("touchmove", two);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      box.removeEventListener("dblclick", dbl);
    },
  };
}
