// 블렌더에서 만든 사무실 모양(pv-of.bin)을 읽음: 벽마다 한 덩어리. 색과 빛은 그림(pv-of-*.webp)에 들어 있음
// 만드는 법: scripts/office-blender/
import * as THREE from "three";
// @ts-ignore three에 들어 있는 압축 풀기
import { gunzipSync } from "three/examples/jsm/libs/fflate.module.js";

export async function loadOffice(url: string): Promise<any[]> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  let raw = new Uint8Array(await r.arrayBuffer());
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = gunzipSync(raw);
  const d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let at = 0;
  // 앞 값과의 차이로 적혀 있는 줄 하나
  const row = (n: number) => {
    const o = new Uint16Array(n);
    for (let i = 0, v = 0; i < n; i++, at += 2) o[i] = v = (v + d.getUint16(at, true)) & 65535;
    return o;
  };
  const out: any[] = [];
  while (at < raw.length) {
    const nv = d.getUint32(at, true), ni = d.getUint32(at + 4, true);
    at += 8;
    const [x, y, z, u, v] = [row(nv), row(nv), row(nv), row(nv), row(nv)];
    const p = new Float32Array(nv * 3), t = new Float32Array(nv * 2), k = 27 / 32767;
    for (let i = 0; i < nv; i++) {
      p[i * 3] = ((x[i] << 16) >> 16) * k, p[i * 3 + 1] = ((y[i] << 16) >> 16) * k, p[i * 3 + 2] = ((z[i] << 16) >> 16) * k;
      t[i * 2] = u[i] / 65535, t[i * 2 + 1] = v[i] / 65535;
    }
    const ix = new Uint32Array(ni);
    for (let i = 0, c = 0; i < ni; i++) {
      const e = d.getUint16(at + i * 2, true) + d.getUint16(at + (ni + i) * 2, true) * 65536;
      ix[i] = c += e & 1 ? -(e + 1) / 2 : e / 2;
    }
    at += ni * 4;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)), g.setAttribute("uv", new THREE.BufferAttribute(t, 2)), g.setIndex(new THREE.BufferAttribute(ix, 1));
    out.push(g);
  }
  return out;
}
