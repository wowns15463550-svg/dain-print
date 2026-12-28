import { unzipSync, zipSync } from "fflate";
import { open, plan, draw as paint, make, sheet as askPic } from "./fit.js";
import { PDFDocument } from "pdf-lib";
import { checklist } from "./list.js";
const $ = (s) => document.querySelector(s), esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const seen = new Set();
let rows = [], files = [], book = "", hit = null, only = false;
const mem = { get() { try { return JSON.parse(localStorage.getItem("dain-cp") || "{}"); } catch { return {}; } }, set(v) { try { localStorage.setItem("dain-cp", JSON.stringify(v)); } catch {} } };
let done = mem.get();
// 주문 목록은 이 컴퓨터에만 14일 보관 (주소 · 전화번호는 저장하지 않음, 손님 파일도 저장 안 함)
const KEEP = "dain-cp-list";
const keep = () => { try { rows.length ? localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), book, rows: rows.map(({ tel, ...r }) => r), seen: [...seen] })) : localStorage.removeItem(KEEP); } catch {} };
try { const k = JSON.parse(localStorage.getItem(KEEP) || "null"); if (k && Date.now() - k.at < 14 * 864e5) rows = k.rows, book = k.book, k.seen.forEach((x) => seen.add(x)); else localStorage.removeItem(KEEP); } catch {}
if (/[?&]in=1/.test(location.search)) document.documentElement.classList.add("in");
// ── 엑셀 읽기 (이 컴퓨터 안에서만)
function sheet(buf) {
  const z = unzipSync(new Uint8Array(buf)), txt = (n) => (z[n] ? new DOMParser().parseFromString(new TextDecoder().decode(z[n]), "text/xml") : null);
  const T = (e) => [...e.getElementsByTagNameNS("*", "t")].filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");
  const ss = txt("xl/sharedStrings.xml"), S = ss ? [...ss.getElementsByTagNameNS("*", "si")].map(T) : [];
  const name = Object.keys(z).filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))[0];
  if (!name) throw 0;
  return [...txt(name).getElementsByTagNameNS("*", "row")].map((r) => {
    const o = []; let k = 0;
    for (const c of r.getElementsByTagNameNS("*", "c")) {
      const m = (c.getAttribute("r") || "").match(/^[A-Z]+/); if (m) k = [...m[0]].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute("t"), v = c.getElementsByTagNameNS("*", "v")[0]?.textContent ?? "";
      o[k++] = t === "s" ? S[+v] ?? "" : t === "inlineStr" ? T(c) : /^\d+(\.\d+)?E\+?\d+$/i.test(v) ? String(BigInt(Math.round(Number(v)))) : v;
    }
    return o;
  });
}
const uniq = (s, re) => [...new Set([...String(s).matchAll(re)].map((m) => m[1].toUpperCase()))];
function parse(A) {
  const hi = A.findIndex((r) => r.some((c) => String(c).trim() === "주문번호") && r.some((c) => /등록옵션명/.test(c)));
  if (hi < 0) throw 0;
  const H = A[hi].map((x) => String(x ?? "").trim()), col = (...n) => { for (const k of n) { const i = H.indexOf(k); if (i >= 0) return i; } return -1; };
  const I = { no: col("번호"), pack: col("묶음배송번호"), ord: col("주문번호"), inv: col("운송장번호"), at: col("주문일"), prod: col("등록상품명"), opt: col("등록옵션명"), q: col("구매수(수량)"), buyer: col("구매자"), to: col("수취인이름"), tel: col("수취인전화번호"), memo: col("배송메세지"), m2: col("주문자 추가메시지"), m3: col("상품별 추가메시지") };
  if (I.q < 0) throw 0;
  return A.slice(hi + 1).filter((r) => r[I.ord]).map((r, i) => {
    const g = (k) => (I[k] < 0 ? "" : String(r[I[k]] ?? "").trim());
    const o = g("opt"), p = g("prod"), one = /단면/.test(o), two = /양면/.test(o);
    // 옵션에 적힌 것이 먼저, 없으면 상품명 (여러 개 적혀 있으면 모르는 것으로)
    const pick = (re) => { const a = uniq(o, re); if (a.length) return a.length === 1 ? a[0] : ""; const b = uniq(p, re); return b.length === 1 ? b[0] : ""; };
    const n = o.replace(/,/g, "").match(/(\d+)\s*(?:장|매)/), per = n ? +n[1] : 0, q = +g("q") || 0;
    return { i, n: i + 1, ord: g("ord"), pack: g("pack"), inv: g("inv").replace(/\D/g, ""), at: g("at"), prod: p, opt: o, q, per, all: per * q, side: one === two ? "" : two ? "양면" : "단면", gram: pick(/(\d{2,3})\s*[gG](?![a-zA-Z])/g), size: pick(/(?<![A-Za-z])([AB][3-6])(?!\d)/gi), buyer: g("buyer"), to: g("to"), tel: g("tel").replace(/\D/g, "").slice(-4), memo: [g("m2"), g("m3")].filter(Boolean).join(" / "), key: g("ord") + "|" + o };
  });
}
// ── 파일
async function info(f) {
  const x = { f, name: f.name.normalize("NFC"), path: (f.webkitRelativePath || f.name).normalize("NFC"), pages: 0, pg: [], way: {}, to: null, how: "", bad: "" };
  const e = x.name.split(".").pop().toLowerCase(), kind = /^(jpe?g|png|webp|gif|bmp|jfif)$/.test(e) ? "img" : /^(pdf|ai)$/.test(e) ? "pdf" : "";
  if (!kind) x.bad = /^hei[cf]$/.test(e) ? "아이폰 사진(HEIC)이라 JPG로 다시 받아 주세요" : "PDF나 JPG로 다시 받아 주세요";
  else {
    try { x.pg = await open(f, kind); x.pages = x.pg.length; }
    catch (err) {
      x.bad = err?.name === "PasswordException" ? "암호가 걸려 있어요" : "열 수 없어요";
      if (kind === "pdf" && !/Password/.test(err?.name)) try { x.pages = (await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })).getPageCount(); } catch {}
    }
  }
  return x;
}
const back = (n) => (/뒤|뒷|back|_b\b/i.test(n) ? 1 : 0);
const mine = (r) => files.filter((x) => x.to === r.i).sort((a, b) => back(a.name) - back(b.name) || a.name.localeCompare(b.name, "ko", { numeric: true }));
/** 이 주문의 모든 쪽과 맞추는 방법 */
const pagesOf = (r) => mine(r).flatMap((x) => x.pg.map((p, k) => { const pl = plan1(p, r.size); return { x, k, p, pl, f: x.f, way: pl && (x.way[k] && pl.ways[x.way[k]] ? x.way[k] : pl.best), picked: !!x.way[k] }; }));
const plan1 = (p, size) => ((p.memo ??= {})[size] ??= plan(p, size));
function match() {
  for (const x of files) {
    if (x.how === "직접 고름") continue;
    x.to = null, x.how = "";
    const flat = x.path.replace(/[\s_-]/g, "");
    let c = rows.filter((r) => r.ord && flat.includes(r.ord)), how = "주문번호로 찾음";
    if (!c.length) { c = rows.filter((r) => [r.to, r.buyer].some((n) => n && n.length > 1 && flat.includes(n.replace(/\s/g, "")))); how = "이름으로 찾음"; }
    if (c.length === 1) x.to = c[0].i, x.how = how;
    else x.maybe = c.map((r) => r.n);
  }
}
const won = (n) => n.toLocaleString("ko-KR");
function judge(r) {
  let asked = false;
  const F = mine(r), G = pagesOf(r), red = [], yel = [], tip = [];
  if (!r.side) red.push("단면인지 양면인지 옵션에 없어요");
  if (!r.per || !r.q) red.push("장수를 옵션에서 못 읽었어요");
  if (F.length) {
    for (const x of F) if (x.bad) red.push(`${x.name}: ${x.bad}`);
    const p = F.reduce((a, x) => a + x.pages, 0);
    if (p && r.side === "양면") { if (p % 2) red.push(p === 1 ? "양면 주문인데 파일이 한 쪽뿐이에요" : `양면 주문인데 ${p}쪽이라 짝이 안 맞아요`); else if (p > 2) kinds(p / 2); }
    if (p > 1 && r.side === "단면") p === 2 ? yel.push("단면 주문인데 2쪽이에요. 양면으로 잘못 주문했는지, 종류가 2개인지 확인") : kinds(p);
    if (!G.length || !G[0].pl) { if (!r.size) yel.push("크기(A4 · A5)를 주문에서 못 읽어 자동으로 맞추지 못했어요"); }
    const ask = G.filter((g) => g.pl?.ask && !g.picked), low = G.filter((g) => g.p.img && g.pl && g.pl.dpi < 100), other = G.find((g) => g.pl?.other), auto = G.filter((g) => g.pl && g.way !== "fit" && !(g.pl.ask && !g.picked));
    asked = ask.length > 0;
    if (ask.length) yel.push(ask[0].pl.ask + (ask.length > 1 ? ` (${ask.length}쪽)` : ""));
    if (low.length) yel.push(`사진이 작아서 흐릴 수 있어요 (약 ${Math.min(...low.map((g) => g.pl.dpi))}dpi). 원본을 받는 게 좋아요`);
    if (G.some((g) => g.p.lock)) yel.push("보안이 걸린 PDF라 글자까지 그림(300dpi)으로 바뀌어요. 보안을 푼 파일을 다시 받는 게 좋아요");
    if (G.some((g) => g.p.note)) yel.push("메모나 입력칸이 있는 PDF예요. 그 글자는 맞춘 파일에서 빠지니 원본과 비교");
    if (other) (other.pl.down ? tip : yel).push(other.pl.down ? `${other.pl.other} 파일을 ${r.size}로 줄였어요 (${other.pl.pct}%)` : `${other.pl.other}로 만든 파일이에요. ${r.size}가 맞는지 확인`);
    for (const t of new Set(G.filter((g) => g.pl?.warn && !g.picked).map((g) => g.pl.warn))) yel.push(t);
    if (auto.length) tip.push([...new Set(auto.map((g) => `${g.pl.ways[g.way].name}: ${g.pl.ways[g.way].say}`))].join(" / "));
    if (G.some((g) => g.pl?.tip)) tip.push(G.find((g) => g.pl?.tip).pl.tip);
    if (r.side === "양면" && G.length === 2 && G[0].pl && G[0].pl.land !== G[1].pl.land) yel.push("앞면과 뒷면의 가로 · 세로가 달라요");
  }
  function kinds(k) { const each = r.all / k; Number.isInteger(each) ? tip.push(`종류 ${k}개면 ${won(each)}장씩`) : yel.push(`종류 ${k}개로 ${won(r.all)}장이 나눠지지 않아요`); }
  if (r.size === "A5" && G.length && G[0].pl && r.all) tip.push(`A5 두 개를 A4 자리에 앉힘 · ${sheets(r) ? won(sheets(r)) + "장 출력" : "출력 장수 확인"}`);
  const okd = !asked && seen.has(r.key + "|" + [...red, ...yel].join());
  const st = done[r.key] ? "done" : okd && F.length ? "ok" : red.length ? "red" : !F.length ? "none" : yel.length ? "yel" : "ok";
  return { F, G, red, yel, tip, st, okd, asked, sig: r.key + "|" + [...red, ...yel].join() };
}
const up = (r) => (r.size === "A5" ? 2 : 1); // 대지 한 장에 들어가는 개수
/** 실제로 뽑을 장수 (종류가 여러 개면 종류마다). 확실하지 않으면 0 */
const sheets = (r) => { const n = pagesOf(r).length, k = r.side === "양면" ? n / 2 : n; return !k || k % 1 || (r.side !== "양면" && k === 2) || (r.all / k) % 1 ? 0 : Math.ceil(r.all / k / up(r)); };
const LB = { done: "포장 끝", red: "멈춤", none: "파일 없음", yel: "확인", ok: "출력 가능" };
const pill = (r) => `<b class="side s${r.side === "양면" ? 2 : r.side ? 1 : 0}">${r.side || "확인"}</b>`;
function draw() {
  const left = rows.filter((r) => !done[r.key]).length;
  try { localStorage.setItem("dain-cp-left", left); if (parent !== window) parent.postMessage({ dainCp: left }, location.origin); } catch {}
  $("#start").hidden = !!rows.length; $("#work").hidden = !rows.length; if (!rows.length) return;
  const J = rows.map(judge), N = (s) => J.filter((j) => j.st === s).length, packs = {};
  rows.forEach((r) => r.pack && (packs[r.pack] ??= []).push(r.n));
  $("#sum").innerHTML = `<span class="bk">${esc(book)}</span>` + [["", "전체", rows.length], ["ok", "출력 가능", N("ok")], ["yel", "확인", N("yel")], ["red", "멈춤", N("red")], ["none", "파일 없음", N("none")], ["done", "포장 끝", N("done")]].map(([c, t, n]) => `<span class="ct ${c}"><b>${n}</b>${t}</span>`).join("");
  $("#list").innerHTML = rows.map((r, i) => {
    const j = J[i]; if (only && (j.st === "ok" || j.st === "done")) return "";
    const mates = (packs[r.pack] || []).filter((n) => n !== r.n);
    return `<tr class="${j.st}${hit === i ? " hit" : ""}" data-i="${i}"><td class="no">${r.n}</td>
<td class="who"><b>${esc(r.to || r.buyer)}</b>${r.buyer && r.buyer !== r.to ? `<i>구매자 ${esc(r.buyer)}</i>` : ""}<i>${esc(r.ord)}</i>${mates.length ? `<em>${mates.join(", ")}번과 한 상자</em>` : ""}</td>
<td>${pill(r)}</td><td class="qty"><b>${won(r.all)}장</b><i>${won(r.per)}장 × ${r.q}</i></td><td class="pp"><select data-size="${i}" title="크기를 바꾸면 파일을 그 크기에 맞춥니다">${["", "A4", "A5", "B5", "A6", "B6", "B4", "A3"].map((z) => `<option value="${z}"${z === r.size ? " selected" : ""}>${z || "?"}</option>`).join("")}</select><i>${r.gram ? r.gram + "g" : "용지 확인"}</i></td>
<td class="fl">${j.F.map((x) => `<span class="f"><a data-open="${files.indexOf(x)}" title="열어 보기">${esc(x.name)}</a><i>${x.pages || "?"}쪽 · ${x.how}</i><button data-off="${files.indexOf(x)}" title="이 주문에서 빼기">빼기</button></span>`).join("") || '<span class="drop">여기에 파일을 놓아도 됩니다</span>'}
${j.G.some((g) => g.pl) ? `<div class="th" data-th="${i}"></div>` : ""}${j.red.map((t) => `<p class="r">${esc(t)}</p>`).join("")}${j.yel.map((t) => `<p class="y">${esc(t)}</p>`).join("")}${j.asked ? "" : j.red.length + j.yel.length ? `<button class="chk" data-seen="${i}">${j.okd ? "확인 취소" : "확인했음"}</button>` : ""}${j.tip.map((t) => `<p class="t">${esc(t)}</p>`).join("")}${r.memo ? `<p class="t">손님 메모: ${esc(r.memo)}</p>` : ""}</td>
<td class="inv">${r.inv ? esc(r.inv.replace(/(\d{4})(?=\d)/g, "$1-")) : "<i>아직 없음</i>"}</td><td class="st"><span class="tag ${j.st}">${LB[j.st]}</span><button data-done="${i}">${done[r.key] ? "되돌리기" : "포장 끝"}</button></td></tr>`;
  }).join("") || `<tr><td colspan="8" class="nil">살펴볼 주문이 없습니다.</td></tr>`;
  // 맞춘 모습 작은 그림
  document.querySelectorAll("[data-th]").forEach((el) => { const i = +el.dataset.th, G = J[i].G; G.slice(0, 8).forEach((g, k) => { if (!g.pl) return; const b = document.createElement("button"), c = paint(g.p, g.pl, g.way, 168); b.type = "button"; b.dataset.fit = i + "," + k; b.className = g.pl.ask && !g.picked ? "need" : ""; b.title = "눌러서 크게 보기 · 맞추는 방법 바꾸기"; b.append(c); const s = document.createElement("span"); s.textContent = rows[i].side === "양면" ? (k % 2 ? "뒷면" : "앞면") : G.length > 1 ? k + 1 + "쪽" : "크게"; b.append(s); el.append(b); }); if (G.length > 8) el.insertAdjacentHTML("beforeend", `<i>외 ${G.length - 8}쪽</i>`); });
  const can = rows.filter((r, i) => ready(r, J[i])).length; $("#getall").textContent = `맞춘 파일 받기 ${can}건`; $("#getall").disabled = !can;
  const L = files.filter((x) => x.to === null);
  $("#left").hidden = !L.length;
  $("#left").innerHTML = `<h2>주인을 못 찾은 파일 ${L.length}개</h2>` + L.map((x) => `<div class="lf"><a data-open="${files.indexOf(x)}">${esc(x.name)}</a><i>${x.bad || x.pages + "쪽"}${x.maybe?.length > 1 ? ` · ${x.maybe.join(", ")}번 중 하나` : ""}</i><select data-give="${files.indexOf(x)}"><option value="">누구 파일인가요?</option>${rows.map((r) => `<option value="${r.i}">${r.n}번 ${esc(r.to)} · ${r.side} ${won(r.all)}장</option>`).join("")}</select></div>`).join("");
  $("#only").textContent = only ? "전체 보기" : "살펴볼 것만 보기";
  $("#print").innerHTML = `<h1>쿠팡 전단지 작업표 <small>${esc(book)} · ${rows.length}건</small></h1><table><tr><th>번호</th><th>이름</th><th>면</th><th>장수</th><th>용지</th><th>운송장 끝 4자리</th><th>메모</th><th>출력</th><th>포장</th><th>송장</th></tr>${rows.map((r, i) => `<tr><td class="n">${r.n}</td><td><b>${esc(r.to)}</b><br>${esc(r.ord)}</td><td><b class="${r.side === "양면" ? "p2" : "p1"}">${r.side || "확인"}</b></td><td class="n">${won(r.all)}</td><td>${r.size || "?"} ${r.gram ? r.gram + "g" : "?"}</td><td class="n">${r.inv.slice(-4)}</td><td>${[...(J[i].F.length ? [] : ["파일 없음"]), ...J[i].red, ...J[i].yel, ...J[i].tip].map(esc).join("<br>")}</td><td>□</td><td>□</td><td>□</td></tr>`).join("")}</table>`;
}
const ready = (r, j) => (j.st === "ok" || (j.st === "done" && !j.red.length)) && j.G.length > 0 && j.G.every((g) => g.pl) && !j.F.some((x) => x.bad);
const save = (data, name, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
const fname = (r) => `${String(r.n).padStart(2, "0")}_${r.to || r.buyer}_${r.side || "면확인"}_${r.size}_${r.gram ? r.gram + "g_" : ""}${r.all}장${up(r) > 1 ? `_출력${sheets(r) || "확인"}장` : ""}.pdf`.replace(/[\\/:*?"<>|]/g, "");
// 버려지는 여백에 찍히는 이름표
const label = (r) => { const n = sheets(r); return [String(r.n).padStart(2, "0") + " " + (r.to || r.buyer).slice(0, 14), r.side || "면 확인", r.size, r.gram && r.gram + "g", up(r) > 1 ? `주문 ${won(r.all)}장` : "", n ? `${won(n)}장 출력` : `주문 ${won(r.all)}장 · 출력 장수 확인`].filter(Boolean).join("  |  "); };
const job = (r) => ({ items: pagesOf(r), text: label(r), duplex: r.side === "양면" });
// 같은 종류 = 크기 · 면 · 용지 · 주문 장수가 모두 같은 것. 순서는 A4 → A5, 단면 → 양면, 적은 장수부터
const ORD = ["A4", "A5", "B5", "A6", "B6", "B4", "A3"], rank = (r) => [ORD.indexOf(r.size) < 0 ? 9 : ORD.indexOf(r.size), r.side === "단면" ? 0 : r.side ? 1 : 2, r.all, +r.gram || 0];
const byKind = (a, b) => { const x = rank(a), y = rank(b), i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? a.i - b.i : x[i] - y[i]; };
const kindOf = (r) => { const n = sheets(r), odd = n !== Math.ceil(r.all / up(r)); return [r.size || "크기확인", r.side || "면확인", r.gram ? r.gram + "g" : "용지확인", r.all + "장", (up(r) > 1 || odd) && (n ? `출력${n}장` : "출력장수확인")].filter(Boolean).join(" "); };
const groups = (R) => { const T = new Map(); for (const r of [...R].sort(byKind)) { const k = kindOf(r); T.has(k) ? T.get(k).push(r) : T.set(k, [r]); } return [...T]; };
/** 출고 확인표: 파일이 빠진 주문도 모두 넣어서 놓치지 않게 */
function table(R) {
  const pack = {}; rows.forEach((r) => r.pack && (pack[r.pack] ??= []).push(r.n));
  const line = (r) => { const G = pagesOf(r), g = G[0], n = sheets(r), off = !R.includes(r), mate = (pack[r.pack] || []).filter((x) => x !== r.n); return { no: String(r.n), name: r.to || r.buyer, sub: r.ord, side: r.side, size: `${r.size || "크기?"} ${r.gram ? r.gram + "g" : ""}`, qty: won(r.all) + "장", out: n && n !== r.all ? `${won(n)}장 출력${G.length > 2 || (r.side === "단면" && G.length > 1) ? " (종류마다)" : ""}` : "", inv: r.inv.slice(-4), note: [off && (G.length ? "확인 남음, 파일에 없음" : "손님 파일 없음"), mate.length && `${mate.join(", ")}번과 한 상자`].filter(Boolean).join(" · "), pic: g?.pl && paint(g.p, g.pl, g.way, 260, false), off }; };
  const sub = `${book}  ·  ${rows.length}건`;
  return checklist([{ title: "출고 확인표 · 순서대로", sub, rows: rows.map(line) }, { title: "출고 확인표 · 같은 종류끼리", sub, rows: groups(rows).flatMap(([k, g]) => [{ head: k, right: `${g.length}건` }, ...g.map(line)]) }]);
}
const two = (n) => String(n).padStart(2, "0");
async function getAll() {
  const R = rows.filter((r) => ready(r, judge(r))), one = {}, out = {}, pdf = (b) => [b, { level: 0 }], rest = rows.filter((r) => !R.includes(r)).map((r) => r.n); $("#getall").disabled = true;
  try {
    for (const [k, r] of R.entries()) { say(`맞춘 파일을 만드는 중입니다… ${k + 1}/${R.length}`); try { one[fname(r)] = pdf(await make([job(r)])); } catch (e) { e.who = `${r.n}번 ${r.to} 파일`; throw e; } }
    say("합친 파일과 확인표를 만드는 중입니다…");
    out["0_출고 확인표.pdf"] = pdf(await table(R));
    out[`1_전체 ${R.length}건.pdf`] = pdf(await make(R.map(job)));
    for (const [i, [k, g]] of groups(R).entries()) out[`2_같은 종류끼리/${two(i + 1)}_${k}_${g.length}건.pdf`] = pdf(await make(g.map(job)));
    for (const n in one) out["3_순서대로/" + n] = one[n];
    save(zipSync(out), `${book} 맞춘 파일.zip`, "application/zip");
    draw(); say(`${R.length}건을 만들었습니다.${rest.length ? ` 빠진 번호: ${rest.join(", ")}번 (파일이 없거나 확인이 남음)` : ""}`);
  } catch (e) { console.error(e); draw(); say(`${e.who || "합친 파일"}을 만들지 못했습니다. 원본으로 작업해 주세요.`, "r"); }
}
// 크게 보고 맞추는 방법 고르기
let cur = null;
function openFit(i, k) {
  const G = judge(rows[i]).G, g = G[k]; if (!g) return; cur = { i, k }; const d = $("#fit"), W = g.pl.ways, keys = Object.keys(W), one = keys.length === 1;
  d.querySelector("h2").textContent = `${rows[i].n}번 ${rows[i].to} · ${rows[i].side === "양면" ? (k % 2 ? "뒷면" : "앞면") : k + 1 + "쪽"}`;
  d.querySelector("p").textContent = one ? `${rows[i].size}에 맞는 파일입니다. 분홍 점선이 재단되는 자리입니다.` : "분홍 점선이 재단되는 자리입니다. 쓸 방법을 누르세요. 비율이 같은 다른 쪽에도 같이 적용됩니다.";
  const box = d.querySelector(".ways"); box.innerHTML = "";
  const raw = document.createElement("figure"); raw.innerHTML = "<figcaption><b>받은 파일</b><span></span></figcaption>"; raw.querySelector("span").textContent = g.p.img ? `${g.p.w}×${g.p.h}화소` : `${Math.round(g.p.w)}×${Math.round(g.p.h)}mm`; const rc = document.createElement("canvas"); rc.width = g.p.cv.width; rc.height = g.p.cv.height; rc.getContext("2d").drawImage(g.p.cv, 0, 0); raw.prepend(rc); box.append(raw);
  for (const n of keys) { const b = document.createElement("button"); b.type = "button"; b.dataset.way = n; b.setAttribute("aria-pressed", n === g.way && (g.picked || !g.pl.ask)); b.append(paint(g.p, g.pl, n, one ? 900 : 640)); b.insertAdjacentHTML("beforeend", `<b>${one ? "맞춘 모습" : W[n].name}</b><span>${one ? "" : esc(W[n].say)}</span>`); box.append(b); }
  d.querySelector(".askrow").hidden = one; d.querySelector("#prev").disabled = k === 0; d.querySelector("#next").disabled = k === G.length - 1; if (!d.open) d.showModal();
}
function pick(way) { const G = judge(rows[cur.i]).G, a = G[cur.k], q = (a.p.crop.w * a.p.w) / (a.p.crop.h * a.p.h); for (const g of G) { const t = (g.p.crop.w * g.p.w) / (g.p.crop.h * g.p.h); if (g.pl.ways[way] && Math.abs(t / q - 1) < 0.01) g.x.way[g.k] = way; } draw(); openFit(cur.i, cur.k); }
const say = (t, c = "") => { const e = $("#msg"); e.textContent = t; e.className = c; };
async function take(list, to = null) {
  const X = list.filter((f) => /\.xlsx$/i.test(f.name)), F = list.filter((f) => !/\.xlsx?$/i.test(f.name) && !/^(\.|Thumbs\.db|desktop\.ini)/i.test(f.name));
  if (list.some((f) => /\.xls$/i.test(f.name))) say("옛 엑셀(.xls)은 못 읽습니다. .xlsx로 저장해 주세요.", "r");
  if (X.length) {
    try { rows = parse(sheet(await X[0].arrayBuffer())); book = X[0].name.replace(/\.xlsx$/i, ""); hit = null; seen.clear(); keep(); files.forEach((x) => (x.how = "", x.to = null)); say(`주문 ${rows.length}건을 읽었습니다.${X.length > 1 ? " 엑셀은 한 번에 하나만 읽습니다." : ""}`); }
    catch { say("쿠팡 배송 목록 엑셀(DeliveryList)이 아닌 것 같습니다. 주문번호·등록옵션명 칸을 찾지 못했습니다.", "r"); }
  }
  if (F.length) {
    say(`파일 ${F.length}개를 여는 중입니다…`);
    for (const f of F) { if (files.some((x) => x.f.name === f.name && x.f.size === f.size && x.f.lastModified === f.lastModified && to === null)) continue; const x = await info(f); if (to !== null) x.to = to, x.how = "직접 고름"; files.push(x); }
    say(rows.length ? "" : "파일은 받았습니다. 이제 쿠팡 엑셀을 넣어 주세요.");
  }
  match(); draw();
  if (F.length && rows.length) say(`파일 ${files.length}개 중 ${files.filter((x) => x.to !== null).length}개의 주인을 찾았습니다.`);
}
async function fromDrop(dt) {
  const E = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean); if (!E.length) return [...dt.files];
  const out = [], walk = async (e, path) => {
    if (e.isFile) { const f = await new Promise((a, b) => e.file(a, b)); if (path) Object.defineProperty(f, "webkitRelativePath", { value: path + f.name }); out.push(f); }
    else { const rd = e.createReader(); for (;;) { const c = await new Promise((a, b) => rd.readEntries(a, b)); if (!c.length) break; for (const x of c) await walk(x, path + e.name + "/"); } }
  };
  for (const e of E) await walk(e, ""); return out;
}
addEventListener("dragover", (e) => { e.preventDefault(); document.querySelectorAll("tr.over").forEach((x) => x.classList.remove("over")); e.target.closest?.("tr[data-i]")?.classList.add("over"); });
addEventListener("drop", async (e) => { e.preventDefault(); const t = e.target.closest?.("tr[data-i]"); document.querySelectorAll("tr.over").forEach((x) => x.classList.remove("over")); const l = await fromDrop(e.dataTransfer); take(l, t && !l.some((f) => /\.xlsx?$/i.test(f.name)) ? +t.dataset.i : null); });
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.type === "file") { take([...t.files]); t.value = ""; }
  else if (t.dataset.size) { rows[+t.dataset.size].size = t.value; keep(); draw(); }
  else if (t.dataset.give && t.value !== "") { const x = files[+t.dataset.give]; x.to = +t.value; x.how = "직접 고름"; draw(); }
});
document.addEventListener("click", (e) => {
  const w = e.target.closest("[data-way]"), ft = e.target.closest("[data-fit]");
  if (w) return Object.keys(judge(rows[cur.i]).G[cur.k].pl.ways).length > 1 ? pick(w.dataset.way) : undefined;
  if (ft) return openFit(...ft.dataset.fit.split(",").map(Number));
  if (e.target.id === "getall") return getAll();
  if (e.target.id === "prev" || e.target.id === "next") return openFit(cur.i, cur.k + (e.target.id === "next" ? 1 : -1));
  if (e.target.id === "askpic") { const g = judge(rows[cur.i]).G[cur.k]; return askPic(g.p, g.pl).toBlob((b) => save(b, `${rows[cur.i].to} 고르기.jpg`), "image/jpeg", 0.9); }
  if (e.target.id === "askmsg") { const r = rows[cur.i], g = judge(r).G[cur.k], t = `안녕하세요, 다인인쇄소입니다.\n보내 주신 파일이 ${r.size} 비율과 달라서 확인 부탁드립니다.\n\n${Object.values(g.pl.ways).map((v, n) => `${n + 1}번 ${v.name} (${v.say.split(". ")[0]})`).join("\n")}\n\n함께 보내 드린 그림을 보시고 번호로 답해 주세요. 답을 주시면 바로 작업하겠습니다.`; return navigator.clipboard.writeText(t).then(() => (e.target.textContent = "복사했습니다"), () => prompt("아래 글을 복사하세요", t)).finally(() => setTimeout(() => (e.target.textContent = "물어볼 글 복사"), 2500)); }
  const d = (e.target.closest("[data-open],[data-off],[data-done],[data-seen]") || e.target).dataset;
  if (d.open) { const u = URL.createObjectURL(/\.ai$/i.test(files[+d.open].name) ? new Blob([files[+d.open].f], { type: "application/pdf" }) : files[+d.open].f); window.open(u, "_blank"); }
  else if (d.off) { const x = files[+d.off]; x.to = null; x.how = "직접 고름"; draw(); }
  else if (d.done) mark(+d.done);
  else if (d.seen) { const k = judge(rows[+d.seen]).sig; seen.has(k) ? seen.delete(k) : seen.add(k); keep(); draw(); }
  else if (e.target.id === "only") { only = !only; draw(); }
  else if (e.target.id === "prn") window.print();
  else if (e.target.id === "clr") { if (e.target.dataset.sure) { rows = [], files = [], book = "", hit = null; seen.clear(); keep(); delete e.target.dataset.sure; e.target.textContent = "목록 비우기"; say("목록을 비웠습니다."); draw(); } else { e.target.dataset.sure = 1; e.target.textContent = "한 번 더 누르면 비웁니다"; setTimeout(() => { delete e.target.dataset.sure; e.target.textContent = "목록 비우기"; }, 4000); } }
});
function mark(i, on) { const k = rows[i].key; if (on ?? !done[k]) done[k] = Date.now(); else delete done[k]; const old = Date.now() - 60 * 864e5; for (const x in done) if (done[x] < old) delete done[x]; mem.set(done); draw(); }
// ── 포장 확인: 송장 바코드를 찍으면 무엇이 들어가야 하는지 크게
$("#scan").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const v = e.target.value.replace(/\D/g, ""), box = $("#big"); e.target.value = ""; if (!v) return;
  const C = rows.filter((r) => r.inv && (r.inv === v || (v.length >= 4 && v.length < 10 && r.inv.endsWith(v))));
  const inv = new Set(C.map((r) => r.inv));
  hit = null; box.hidden = false;
  if (!C.length) { box.className = "no"; box.innerHTML = "<b>이 목록에 없는 송장입니다</b><span>붙이지 말고 송장번호를 다시 확인해 주세요.</span>"; draw(); return; }
  if (inv.size > 1) { box.className = "no"; box.innerHTML = "<b>같은 끝번호가 여러 건입니다</b><span>송장번호 전체를 넣어 주세요.</span>"; draw(); return; }
  hit = C[0].i; const bad = C.some((r) => { const j = judge(r); return j.red.length && !j.okd; }), was = C.every((r) => done[r.key]);
  box.className = bad || was ? "no" : "yes";
  box.innerHTML = `<b>${esc(C[0].to)}</b>${C.map((r) => `<span class="ln">${r.n}번 ${pill(r)} <strong>${won(r.all)}장</strong> ${r.size || ""} ${r.gram ? r.gram + "g" : ""}</span>`).join("")}<span>${was ? "이미 포장 끝으로 표시된 주문입니다." : bad ? "멈춤 표시가 있는 주문입니다. 먼저 확인해 주세요." : C.length > 1 ? `한 상자에 ${C.length}가지가 모두 들어가야 합니다.` : "봉투 안 내용과 맞는지 보고 붙여 주세요."}</span>`;
  if (!bad && !was) { const b = document.createElement("button"); b.textContent = "맞음 · 포장 끝"; b.onclick = () => { C.forEach((r) => mark(r.i, true)); box.hidden = true; hit = null; draw(); $("#scan").focus(); }; box.append(b); }
  draw(); $(`tr[data-i="${hit}"]`)?.scrollIntoView({ block: "center" });
});
draw();
if (rows.length) say("지난번 목록입니다. 손님 파일은 다시 넣어 주세요. 새 엑셀을 넣으면 목록이 바뀝니다.");
