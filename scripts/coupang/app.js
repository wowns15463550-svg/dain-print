import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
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
const SZ = { A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148], B4: [257, 364], B5: [182, 257], B6: [128, 182] };
async function info(f) {
  const x = { f, name: f.name.normalize("NFC"), path: (f.webkitRelativePath || f.name).normalize("NFC"), pages: 0, sizes: [], to: null, how: "", bad: "" };
  const e = x.name.split(".").pop().toLowerCase();
  if (/^(jpe?g|png|webp)$/.test(e)) x.pages = 1;
  else if (/^(pdf|ai)$/.test(e)) {
    try {
      const d = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
      x.pages = d.getPageCount();
      x.sizes = d.getPages().map((p) => { const c = p.getCropBox(), k = 25.4 / 72, r = p.getRotation().angle % 180; return r ? [c.height * k, c.width * k] : [c.width * k, c.height * k]; });
    } catch { x.bad = "열 수 없어요"; }
  } else x.bad = "PDF로 바꿔 주세요";
  return x;
}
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
  const F = files.filter((x) => x.to === r.i), red = [], yel = [], tip = [];
  if (!r.side) red.push("단면인지 양면인지 옵션에 없어요");
  if (!r.per || !r.q) red.push("장수를 옵션에서 못 읽었어요");
  if (F.length) {
    for (const x of F) if (x.bad) red.push(`${x.name}: ${x.bad}`);
    const p = F.reduce((a, x) => a + x.pages, 0);
    if (p && r.side === "양면") { if (p % 2) red.push(p === 1 ? "양면 주문인데 파일이 한 쪽뿐이에요" : `양면 주문인데 ${p}쪽이라 짝이 안 맞아요`); else if (p > 2) kinds(p / 2); }
    if (p > 1 && r.side === "단면") p === 2 ? yel.push("단면 주문인데 2쪽이에요. 양면으로 잘못 주문했는지, 종류가 2개인지 확인") : kinds(p);
    const S = SZ[r.size];
    if (S) { const w = F.flatMap((x) => x.sizes).find(([a, b]) => { const s = Math.min(a, b), l = Math.max(a, b); return s < S[0] - 2 || s > S[0] + 13 || l < S[1] - 2 || l > S[1] + 16; }); if (w) yel.push(`파일 크기가 ${r.size}와 달라요 (${Math.round(w[0])}×${Math.round(w[1])}mm)`); }
  }
  function kinds(k) { const each = r.all / k; Number.isInteger(each) ? tip.push(`종류 ${k}개면 ${won(each)}장씩`) : yel.push(`종류 ${k}개로 ${won(r.all)}장이 나눠지지 않아요`); }
  const okd = seen.has(r.key + "|" + [...red, ...yel].join());
  const st = done[r.key] ? "done" : okd && F.length ? "ok" : red.length ? "red" : !F.length ? "none" : yel.length ? "yel" : "ok";
  return { F, red, yel, tip, st, okd, sig: r.key + "|" + [...red, ...yel].join() };
}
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
<td>${pill(r)}</td><td class="qty"><b>${won(r.all)}장</b><i>${won(r.per)}장 × ${r.q}</i></td><td class="pp">${r.size || "?"}<i>${r.gram ? r.gram + "g" : "용지 확인"}</i></td>
<td class="fl">${j.F.map((x) => `<span class="f"><a data-open="${files.indexOf(x)}" title="열어 보기">${esc(x.name)}</a><i>${x.pages || "?"}쪽 · ${x.how}</i><button data-off="${files.indexOf(x)}" title="이 주문에서 빼기">빼기</button></span>`).join("") || '<span class="drop">여기에 파일을 놓아도 됩니다</span>'}
${j.red.map((t) => `<p class="r">${esc(t)}</p>`).join("")}${j.yel.map((t) => `<p class="y">${esc(t)}</p>`).join("")}${j.red.length + j.yel.length ? `<button class="chk" data-seen="${i}">${j.okd ? "확인 취소" : "확인했음"}</button>` : ""}${j.tip.map((t) => `<p class="t">${esc(t)}</p>`).join("")}${r.memo ? `<p class="t">손님 메모: ${esc(r.memo)}</p>` : ""}</td>
<td class="inv">${r.inv ? esc(r.inv.replace(/(\d{4})(?=\d)/g, "$1-")) : "<i>아직 없음</i>"}</td><td class="st"><span class="tag ${j.st}">${LB[j.st]}</span><button data-done="${i}">${done[r.key] ? "되돌리기" : "포장 끝"}</button></td></tr>`;
  }).join("") || `<tr><td colspan="8" class="nil">살펴볼 주문이 없습니다.</td></tr>`;
  const L = files.filter((x) => x.to === null);
  $("#left").hidden = !L.length;
  $("#left").innerHTML = `<h2>주인을 못 찾은 파일 ${L.length}개</h2>` + L.map((x) => `<div class="lf"><a data-open="${files.indexOf(x)}">${esc(x.name)}</a><i>${x.bad || x.pages + "쪽"}${x.maybe?.length > 1 ? ` · ${x.maybe.join(", ")}번 중 하나` : ""}</i><select data-give="${files.indexOf(x)}"><option value="">누구 파일인가요?</option>${rows.map((r) => `<option value="${r.i}">${r.n}번 ${esc(r.to)} · ${r.side} ${won(r.all)}장</option>`).join("")}</select></div>`).join("");
  $("#only").textContent = only ? "전체 보기" : "살펴볼 것만 보기";
  $("#print").innerHTML = `<h1>쿠팡 전단지 작업표 <small>${esc(book)} · ${rows.length}건</small></h1><table><tr><th>번호</th><th>이름</th><th>면</th><th>장수</th><th>용지</th><th>운송장 끝 4자리</th><th>메모</th><th>출력</th><th>포장</th><th>송장</th></tr>${rows.map((r, i) => `<tr><td class="n">${r.n}</td><td><b>${esc(r.to)}</b><br>${esc(r.ord)}</td><td><b class="${r.side === "양면" ? "p2" : "p1"}">${r.side || "확인"}</b></td><td class="n">${won(r.all)}</td><td>${r.size || "?"} ${r.gram ? r.gram + "g" : "?"}</td><td class="n">${r.inv.slice(-4)}</td><td>${[...(J[i].F.length ? [] : ["파일 없음"]), ...J[i].red, ...J[i].yel, ...J[i].tip].map(esc).join("<br>")}</td><td>□</td><td>□</td><td>□</td></tr>`).join("")}</table>`;
}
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
  else if (t.dataset.give && t.value !== "") { const x = files[+t.dataset.give]; x.to = +t.value; x.how = "직접 고름"; draw(); }
});
document.addEventListener("click", (e) => {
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
