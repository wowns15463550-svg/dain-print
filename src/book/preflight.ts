// PDF 속 인쇄 명령을 직접 읽어서 화면에는 안 보이는 문제를 찾음:
// 빠진 글꼴 · 없는 글자(빈 네모) · 오버프린트 · 별색 · 잉크 과다 · 너무 가는 선
export type Pre = {
  fonts: string[]; // 파일 안에 안 들어 있는 글꼴 이름
  notdef: boolean; // 글꼴에 없는 글자를 찍음 (빈 네모로 나옴)
  type3: string[];
  whiteOver: boolean; // 흰색 오버프린트 → 인쇄하면 사라질 수 있음
  over: boolean; // 색 오버프린트 → 아래 색과 섞임
  blackOver: boolean; // 검정(K)만 오버프린트 → 정상
  spots: string[];
  ink: number; // 잉크 합계 최댓값 (%)
  thin: number; // 가장 가는 선 (mm), 없으면 Infinity
  rich: number; // 네 잉크로 만든 작은 검정 글자 수
};
class Ref { constructor(public n: number) {} }
class Name { constructor(public v: string) {} }
class Str { constructor(public b: string) {} }
class Op { constructor(public v: string) {} }
type Dict = Map<string, any>;
type Stream = { d: Dict; a: number; e: number };
const isD = (x: any): x is Dict => x instanceof Map;
const WS = /[\0\t\n\f\r ]/;
const DEL = /[\0\t\n\f\r ()<>[\]{}/%]/;

/** PDF 글자 읽개 */
class Lex {
  constructor(public s: string, public i = 0, private ops = false) {}
  next(): any {
    const s = this.s;
    for (;;) {
      const c = s[this.i];
      if (c === undefined) return undefined;
      if (WS.test(c)) this.i++;
      else if (c === "%") while (this.i < s.length && s[this.i] !== "\n" && s[this.i] !== "\r") this.i++;
      else break;
    }
    const c = s[this.i];
    if (c === "/") {
      let j = ++this.i;
      while (j < s.length && !DEL.test(s[j])) j++;
      const v = s.slice(this.i, j).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      this.i = j;
      return new Name(v);
    }
    if (c === "(") {
      let d = 1;
      let o = "";
      this.i++;
      while (d && this.i < s.length) {
        const k = s[this.i++];
        if (k === "\\") {
          const n = s[this.i++];
          const oct = /[0-7]/.test(n) ? s.slice(this.i - 1, this.i + 2).match(/^[0-7]{1,3}/)![0] : "";
          if (oct) {
            this.i += oct.length - 1;
            o += String.fromCharCode(parseInt(oct, 8) & 255);
          } else if (n === "\r") {
            if (s[this.i] === "\n") this.i++;
          } else if (n !== "\n") o += ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" } as any)[n] ?? n;
        } else {
          if (k === "(") d++;
          else if (k === ")" && !--d) break;
          o += k;
        }
      }
      return new Str(o);
    }
    if (c === "<" && s[this.i + 1] === "<") {
      this.i += 2;
      const m: Dict = new Map();
      for (;;) {
        const k = this.next();
        if (k === undefined || (k instanceof Op && k.v === ">>")) return m;
        if (!(k instanceof Name)) continue;
        const v = this.val();
        if (v instanceof Op && v.v === ">>") return m;
        m.set(k.v, v);
      }
    }
    if (c === "<") {
      const e = s.indexOf(">", this.i);
      let h = s.slice(this.i + 1, e < 0 ? s.length : e).replace(/[^0-9a-fA-F]/g, "");
      this.i = e < 0 ? s.length : e + 1;
      if (h.length % 2) h += "0";
      let o = "";
      for (let k = 0; k < h.length; k += 2) o += String.fromCharCode(parseInt(h.slice(k, k + 2), 16));
      return new Str(o);
    }
    if (c === ">" && s[this.i + 1] === ">") {
      this.i += 2;
      return new Op(">>");
    }
    if (c === "[") {
      this.i++;
      const a: any[] = [];
      for (;;) {
        const v = this.val();
        if (v === undefined || (v instanceof Op && v.v === "]")) return a;
        a.push(v);
      }
    }
    if (c === "]" || c === "{" || c === "}" || c === ")" || c === ">") {
      this.i++;
      return new Op(c);
    }
    let j = this.i;
    while (j < s.length && !DEL.test(s[j])) j++;
    const w = s.slice(this.i, j);
    this.i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)/.test(w)) return parseFloat(w);
    return w === "true" ? true : w === "false" ? false : w === "null" ? null : new Op(w);
  }
  /** 값 하나 (12 0 R 같은 참조까지) */
  val(): any {
    const v = this.next();
    if (this.ops || typeof v !== "number" || v % 1 || v < 0) return v;
    const m = /^[\0\t\n\f\r ]+\d+[\0\t\n\f\r ]+R(?![a-zA-Z0-9])/.exec(this.s.slice(this.i, this.i + 24));
    if (!m) return v;
    this.i += m[0].length;
    return new Ref(v);
  }
}

async function inflate(b: Uint8Array): Promise<string> {
  const ds = new DecompressionStream("deflate");
  const rd = new Blob([b as BlobPart]).stream().pipeThrough(ds).getReader();
  const out: string[] = [];
  const td = new TextDecoder("latin1");
  try {
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      out.push(td.decode(value, { stream: true }));
    }
  } catch (e) {
    if (!out.length) throw e; // 끝이 조금 깨져도 앞부분은 씀
  }
  return out.join("");
}

function a85(t: string): Uint8Array {
  const out: number[] = [];
  let g: number[] = [];
  for (let i = t.startsWith("<~") ? 2 : 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c === 126) break;
    if (c === 122 && !g.length) out.push(0, 0, 0, 0);
    if (c < 33 || c > 117) continue;
    g.push(c - 33);
    if (g.length === 5) {
      const v = g.reduce((a, b) => a * 85 + b, 0);
      out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
      g = [];
    }
  }
  if (g.length > 1) {
    const n = g.length - 1;
    while (g.length < 5) g.push(84);
    const v = g.reduce((a, b) => a * 85 + b, 0);
    out.push(...[(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255].slice(0, n));
  }
  return Uint8Array.from(out);
}

export class Preflight {
  private at = new Map<number, number>(); // 번호 → 원문 자리
  private objs = new Map<number, any>();
  private raw = "";
  private pages: { d: Dict; res: Dict | null }[] = [];
  private fontInfo = new Map<any, { name: string; miss: boolean; t3: boolean; two: boolean }>();
  private constructor(private buf: Uint8Array) {}

  static async open(file: Blob): Promise<Preflight | null> {
    if (file.size > 60 * 1024 * 1024 || !("DecompressionStream" in window)) return null;
    try {
      const p = new Preflight(new Uint8Array(await file.arrayBuffer()));
      return (await p.load()) ? p : null;
    } catch {
      return null;
    }
  }
  private async load() {
    // windows-1252로 읽히는 128~159 자리를 바이트 그대로 되돌리는 대신, 바이트를 그대로 글자로 옮김
    const b = this.buf;
    const parts: string[] = [];
    for (let i = 0; i < b.length; i += 32768) parts.push(String.fromCharCode.apply(null, b.subarray(i, i + 32768) as any));
    this.raw = parts.join("");
    const raw = this.raw;
    if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(raw)) return false; // 잠긴 파일은 속을 못 읽음
    for (const m of raw.matchAll(/(?:^|[\r\n\s])(\d{1,8})\s+\d{1,5}\s+obj\b/g)) this.at.set(Number(m[1]), m.index! + m[0].length);
    // 묶어서 압축한 객체들
    for (const [n] of [...this.at]) {
      const o = this.get(new Ref(n));
      if (o?.d?.get?.("Type") instanceof Name && o.d.get("Type").v === "ObjStm") {
        const t = await this.read(o);
        if (t === null) return false;
        const N = this.get(o.d.get("N")), first = this.get(o.d.get("First"));
        const lx = new Lex(t);
        const idx: [number, number][] = [];
        for (let i = 0; i < N; i++) idx.push([lx.next(), lx.next()]);
        for (const [k, off] of idx) if (!this.at.has(k)) this.objs.set(k, new Lex(t, first + off).val());
      }
    }
    let root: any = null;
    const roots = [...raw.matchAll(/\/Root\s+(\d+)\s+\d+\s+R/g)];
    for (const m of roots.reverse()) {
      const r = this.get(new Ref(Number(m[1])));
      if (isD(r) && r.has("Pages")) { root = r; break; }
    }
    if (!root) return false;
    const seen = new Set<any>();
    const walk = (x: any, res: any) => {
      const d = this.get(x);
      if (!isD(d) || seen.has(d)) return;
      seen.add(d);
      const r = this.get(d.get("Resources")) || res;
      const kids = this.get(d.get("Kids"));
      if (Array.isArray(kids)) kids.forEach((k) => walk(k, r));
      else this.pages.push({ d, res: isD(r) ? r : null });
    };
    walk(root.get("Pages"), null);
    return this.pages.length > 0;
  }
  get n() {
    return this.pages.length;
  }
  private get(x: any): any {
    for (let k = 0; x instanceof Ref && k < 20; k++) {
      const n: number = x.n;
      if (!this.objs.has(n)) {
        const p = this.at.get(n);
        if (p === undefined) return null;
        const lx = new Lex(this.raw, p);
        let v = lx.val();
        if (isD(v)) {
          const m = /^[\0\t\n\f\r ]*stream(\r\n|\n|\r)/.exec(this.raw.slice(lx.i, lx.i + 40));
          if (m) {
            const a = lx.i + m[0].length;
            const L = v.get("Length");
            this.objs.set(n, null);
            const len = Number(this.get(L));
            let e = a + len;
            if (!(len >= 0) || !/^\s*endstream/.test(this.raw.slice(e, e + 14))) e = this.raw.indexOf("endstream", a);
            v = { d: v, a, e: e < 0 ? this.raw.length : e } as Stream;
          }
        }
        this.objs.set(n, v);
      }
      x = this.objs.get(n);
    }
    return x;
  }
  private dict(x: any): Dict | null {
    const v = this.get(x);
    return isD(v) ? v : isD(v?.d) ? v.d : null;
  }
  private async read(s: Stream): Promise<string | null> {
    const f = this.get(s.d.get("Filter"));
    const list = (Array.isArray(f) ? f : f ? [f] : []).map((x) => this.get(x)?.v);
    if (!list.length) return this.raw.slice(s.a, s.e);
    let bytes = this.buf.subarray(s.a, s.e);
    if (/^(ASCII85Decode|A85)$/.test(list[0])) bytes = a85(this.raw.slice(s.a, s.e)), list.shift();
    if (!list.length) return Array.from(bytes, (c) => String.fromCharCode(c)).join("");
    if (list.length > 1 || !/^(FlateDecode|Fl)$/.test(list[0])) return null;
    let pr = this.get(s.d.get("DecodeParms"));
    if (Array.isArray(pr)) pr = this.get(pr[pr.length - 1]);
    if (isD(pr) && Number(this.get(pr.get("Predictor")) || 1) > 1) return null;
    try {
      return await inflate(bytes);
    } catch {
      return null;
    }
  }
  private font(x: any) {
    const d = this.dict(x);
    if (!d) return null;
    const got = this.fontInfo.get(d);
    if (got) return got;
    const sub = this.get(d.get("Subtype"))?.v;
    const de = sub === "Type0" ? this.dict((this.get(d.get("DescendantFonts")) || [])[0]) : d;
    const fd = de && this.dict(de.get("FontDescriptor"));
    const base = this.get(d.get("BaseFont"))?.v || this.get(d.get("Name"))?.v || "";
    // 한글 이름은 UTF-8 또는 EUC-KR 바이트로 적혀 있음
    const bytes = Uint8Array.from(base, (c: string) => c.charCodeAt(0) & 255);
    let name = base;
    if (/[\x80-\xff]/.test(base)) {
      try { name = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { name = new TextDecoder("euc-kr").decode(bytes); }
    }
    name = name.replace(/^[A-Z]{6}\+/, "").replace(/-(Identity|KSC\w*|KSCms\w*|UniKS)[-\w]*$/, "").replace(/,/g, " ").trim();
    const enc = this.get(d.get("Encoding"));
    const map = de && this.get(de.get("CIDToGIDMap"));
    const r = {
      name: name || "이름 없는 글꼴",
      t3: sub === "Type3",
      miss: sub !== "Type3" && !(fd && ["FontFile", "FontFile2", "FontFile3"].some((k) => fd.has(k))),
      two: sub === "Type0" && enc instanceof Name && /^Identity-/.test(enc.v) && (!map || map instanceof Name),
    };
    this.fontInfo.set(d, r);
    return r;
  }

  /** 한 쪽 살펴보기. 읽지 못하면 null */
  async page(i: number): Promise<Pre | null> {
    const p = this.pages[i];
    if (!p) return null;
    const out: Pre = { fonts: [], notdef: false, type3: [], whiteOver: false, over: false, blackOver: false, spots: [], ink: 0, thin: Infinity, rich: 0 };
    try {
      const c = this.get(p.d.get("Contents"));
      const list = Array.isArray(c) ? c.map((x) => this.get(x)) : c ? [c] : [];
      let t = "";
      for (const s of list) {
        if (!s?.d) continue;
        const r = await this.read(s);
        if (r === null) return null;
        t += r + "\n";
      }
      const st = { left: 3e6, bad: false };
      await this.run(t, p.res, out, [1, 0, 0, 1, 0, 0], st, 0, null);
      return st.bad ? null : out;
    } catch {
      return null;
    }
  }
  private color(space: any, res: Dict | null, v: number[], out: Pre): { k: string; c: number[]; spot?: string } {
    let cs = this.get(space);
    if (cs instanceof Name) {
      const q = this.get(this.dict(res?.get("ColorSpace"))?.get(cs.v));
      if (q) cs = q;
    }
    const nm = (x: any) => this.get(x)?.v as string;
    const t = Array.isArray(cs) ? nm(cs[0]) : cs?.v;
    if (/^(DeviceGray|G|CalGray)$/.test(t)) return { k: "gray", c: v };
    if (/^(DeviceCMYK|CMYK)$/.test(t)) return { k: "cmyk", c: v };
    if (t === "ICCBased") {
      const n = Number(this.get(this.dict(cs[1])?.get("N")));
      return { k: n === 4 ? "cmyk" : n === 1 ? "gray" : "rgb", c: v };
    }
    if (t === "Separation" || t === "DeviceN") {
      const names = t === "Separation" ? [nm(cs[1])] : (this.get(cs[1]) || []).map(nm);
      const sp = names.filter((x: string) => x && !/^(All|None|Cyan|Magenta|Yellow|Black|Process\w*)$/i.test(x));
      if (sp.length && v.some((x) => x > 0)) sp.forEach((x: string) => {
        let y = x;
        if (/[\x80-\xff]/.test(x)) {
          const b = Uint8Array.from(x, (c) => c.charCodeAt(0) & 255);
          try { y = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { y = new TextDecoder("euc-kr").decode(b); }
        }
        if (!out.spots.includes(y)) out.spots.push(y);
      });
      return { k: names.length === 1 && /^Black$/i.test(names[0]) ? "black" : "sep", c: v };
    }
    return { k: "rgb", c: v };
  }
  private async run(t: string, res: Dict | null, out: Pre, ctm0: number[], st: { left: number; bad: boolean }, depth: number, base: any) {
    if ((st.left -= t.length) < 0) return void (st.bad = true);
    const lx = new Lex(t, 0, true);
    const black = { k: "gray", c: [0] };
    let g: any = base ? { ...base } : { fcs: new Name("DeviceGray"), scs: new Name("DeviceGray"), f: black, s: black, op: false, OP: false, lw: 1, font: null, tr: 0 };
    g.m = ctm0;
    const stack: any[] = [];
    let a: any[] = [];
    const mul = (x: number[], y: number[]) => [x[0] * y[0] + x[1] * y[2], x[0] * y[1] + x[1] * y[3], x[2] * y[0] + x[3] * y[2], x[2] * y[1] + x[3] * y[3], x[4] * y[0] + x[5] * y[2] + y[4], x[4] * y[1] + x[5] * y[3] + y[5]];
    const nums = () => a.filter((x) => typeof x === "number") as number[];
    const paint = (stroke: boolean) => {
      const c = stroke ? g.s : g.f;
      if (!c) return;
      const ov = stroke ? g.OP : g.op;
      if (c.k === "cmyk") out.ink = Math.max(out.ink, Math.round(c.c.reduce((x: number, y: number) => x + y, 0) * 100));
      if (!ov) return;
      const white = c.k === "gray" ? c.c[0] >= 0.995 : c.k === "cmyk" || c.k === "sep" || c.k === "black" ? c.c.length > 0 && c.c.every((x: number) => x <= 0.005) : false;
      const kOnly = c.k === "black" || (c.k === "gray" && c.c[0] < 0.9) || (c.k === "cmyk" && c.c.length === 4 && c.c[0] + c.c[1] + c.c[2] <= 0.01 && c.c[3] > 0);
      if (white) out.whiteOver = true;
      else if (kOnly) out.blackOver = true;
      else if (c.k !== "rgb") out.over = true;
    };
    const line = () => {
      const s = Math.sqrt(Math.abs(g.m[0] * g.m[3] - g.m[1] * g.m[2])) || 1;
      out.thin = Math.min(out.thin, g.lw * s * (25.4 / 72));
      paint(true);
    };
    const show = (s: any) => {
      const strs = (Array.isArray(s) ? s : [s]).filter((x) => x instanceof Str) as Str[];
      if (!strs.some((x) => x.b.length)) return;
      const f = g.font;
      if (g.tr === 3 || g.tr === 7) return; // 안 보이는 글자 (스캔본의 글자 인식 등)
      if (f) {
        if (f.miss && !out.fonts.includes(f.name)) out.fonts.push(f.name);
        if (f.t3 && !out.type3.includes(f.name)) out.type3.push(f.name);
        if (f.two && !f.miss) for (const x of strs) for (let k = 0; k + 1 < x.b.length; k += 2) if (!x.b.charCodeAt(k) && !x.b.charCodeAt(k + 1)) out.notdef = true;
      }
      // 작은 검정 글자를 네 잉크로 만들면 조금만 어긋나도 번져 보임
      if (g.f?.k === "cmyk" && g.f.c.length === 4 && g.f.c[3] >= 0.5 && g.f.c.slice(0, 3).filter((x: number) => x >= 0.3).length >= 2) {
        const pt = (g.fs || 0) * (g.ts || 1) * Math.sqrt(Math.abs(g.m[0] * g.m[3] - g.m[1] * g.m[2]));
        if (pt > 1 && pt < 14) out.rich += strs.reduce((x, y) => x + y.b.length, 0);
      }
      if (g.tr % 4 !== 1) paint(false);
      if (g.tr % 4 === 1 || g.tr % 4 === 2) line();
    };
    for (let k = 0; ; k++) {
      if (k % 60000 === 59999) await new Promise((r) => setTimeout(r)); // 화면이 멈추지 않게
      const v = lx.next();
      if (v === undefined) break;
      if (!(v instanceof Op)) {
        a.push(v);
        if (a.length > 400) a = a.slice(-40);
        continue;
      }
      const n = nums();
      switch (v.v) {
        case "q": stack.push({ ...g }); break;
        case "Q": if (stack.length) g = stack.pop(); break;
        case "cm": if (n.length >= 6) g.m = mul(n.slice(-6), g.m); break;
        case "w": if (n.length) g.lw = n[0]; break;
        case "gs": {
          const e = a[0] instanceof Name ? this.dict(this.dict(res?.get("ExtGState"))?.get(a[0].v)) : null;
          if (e) {
            const OP = this.get(e.get("OP")), op = this.get(e.get("op")), lw = this.get(e.get("LW"));
            if (typeof OP === "boolean") { g.OP = OP; g.op = OP; }
            if (typeof op === "boolean") g.op = op;
            if (typeof lw === "number") g.lw = lw;
            const ft = this.get(e.get("Font"));
            if (Array.isArray(ft)) g.font = this.font(ft[0]);
          }
          break;
        }
        case "g": g.f = { k: "gray", c: n }; break;
        case "G": g.s = { k: "gray", c: n }; break;
        case "rg": g.f = { k: "rgb", c: n }; break;
        case "RG": g.s = { k: "rgb", c: n }; break;
        case "k": g.f = { k: "cmyk", c: n }; break;
        case "K": g.s = { k: "cmyk", c: n }; break;
        case "cs": g.fcs = a[0]; g.f = null; break;
        case "CS": g.scs = a[0]; g.s = null; break;
        case "sc": case "scn": g.f = a.some((x) => x instanceof Name) ? null : this.color(g.fcs, res, n, out); break;
        case "SC": case "SCN": g.s = a.some((x) => x instanceof Name) ? null : this.color(g.scs, res, n, out); break;
        case "BT": g.ts = 1; break;
        case "Tm": if (n.length >= 6) g.ts = Math.sqrt(Math.abs(n[0] * n[3] - n[1] * n[2])) || 1; break;
        case "Tf": g.fs = Math.abs(n[n.length - 1] || 0); if (a[0] instanceof Name) g.font = this.font(this.dict(res?.get("Font"))?.get(a[0].v)); break;
        case "Tr": g.tr = n[0] || 0; break;
        case "Tj": case "'": show(a[a.length - 1]); break;
        case '"': show(a[a.length - 1]); break;
        case "TJ": show(a[0]); break;
        case "f": case "F": case "f*": paint(false); break;
        case "S": case "s": line(); break;
        case "B": case "B*": case "b": case "b*": paint(false); line(); break;
        case "BI": {
          // 글 속에 박힌 작은 그림은 건너뜀
          const e = /[\s]EI(?=[\s]|$)/g;
          e.lastIndex = t.indexOf("ID", lx.i) + 3;
          const m = e.exec(t);
          lx.i = m ? m.index + 3 : t.length;
          break;
        }
        case "Do": {
          const x = a[0] instanceof Name ? this.get(this.dict(res?.get("XObject"))?.get(a[0].v)) : null;
          if (x?.d && this.get(x.d.get("Subtype"))?.v === "Form" && depth < 8) {
            const s = await this.read(x);
            if (s === null) { st.bad = true; break; }
            const mt = this.get(x.d.get("Matrix"));
            await this.run(s, this.dict(x.d.get("Resources")) || res, out, Array.isArray(mt) && mt.length === 6 ? mul(mt.map((y) => Number(this.get(y))), g.m) : g.m, st, depth + 1, g);
          }
          break;
        }
      }
      a = [];
    }
  }
}
