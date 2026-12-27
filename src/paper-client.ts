// 주문 관리(/orders/)의 견적서 · 거래명세서 창. window.dainPaper.open(주문)
// 대표 이름 · 도장은 저장소에 넣지 않고 사장님이 넣은 것을 그 컴퓨터(localStorage dain-biz)에만 둠.
import { SHOP, TITLE, drawPaper, paperName, saveBlob, sums, toPdf, toPng, type Paper, type PaperItem } from "./paper";

type Src = { name: string; items: { title: string; rows: [string, string][] }[]; quote: string };
type Biz = { ceo?: string; addr?: string; stamp?: string };
const KEY = "dain-biz";
const num = (s: string) => Number(String(s).replace(/\(.*$/, "").replace(/[^\d]/g, "")) || 0;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const load = (): Biz => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
};

/** 주문 글에서 품목 줄 만들기 */
export function fromOrder(o: Src): PaperItem[] {
  const out: PaperItem[] = [];
  for (const it of o.items) {
    const get = (re: RegExp) => it.rows.find(([k]) => re.test(k))?.[1] ?? "";
    const own = num(get(/^금액$/)), parcel = num(get(/^택배비$/));
    out.push({
      name: it.title.replace(/^[①-⑩]\s*/, "").replace(/\s*\(포폴 극소량\)/, ""),
      spec: it.rows.filter(([k]) => k && !/^(수량|권수|부수|금액|택배비|파일|파일 검사)$/.test(k)).map(([k, v]) => (/^(크기|용지)$/.test(k) ? v : `${k} ${v}`)).join(" / ").replace(/★/g, ""),
      qty: get(/^(수량|권수|부수)$/),
      amount: own ? own - parcel : o.items.length === 1 && num(o.quote) ? num(o.quote) : null,
    });
    if (parcel) out.push({ name: "택배비", spec: "", qty: "1", amount: parcel });
  }
  return out;
}

function open(o: Src, kind: Paper["kind"] = "trade") {
  document.getElementById("paper-pop")?.remove();
  const biz = load();
  const st = { kind, to: o.name, date: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), vat: true, memo: "", items: fromOrder(o) };
  if (!st.items.length) st.items.push({ name: "", spec: "", qty: "", amount: null });
  let stamp: HTMLImageElement | null = null;
  const box = document.createElement("div");
  box.id = "paper-pop";
  document.body.appendChild(box);
  const close = () => (box.remove(), removeEventListener("keydown", onKey));
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
  addEventListener("keydown", onKey);
  const paper = (): Paper => ({ ...st, ceo: biz.ceo, addr: biz.addr, stamp });
  let no = 0;
  const show = async () => {
    const me = ++no;
    const cv = await drawPaper(paper());
    const img = box.querySelector<HTMLImageElement>("[data-img]");
    if (me === no && img) img.src = cv.toDataURL("image/jpeg", 0.9);
    const s = sums(paper()), t = box.querySelector("[data-sum]");
    if (t) t.textContent = `합계 ${s.total.toLocaleString()}원`;
    const w = box.querySelector<HTMLElement>("[data-warn]");
    if (w) w.hidden = !st.items.some((x) => x.amount === null);
  };
  let timer = 0;
  const later = () => (clearTimeout(timer), (timer = window.setTimeout(show, 250)));
  const useStamp = () => {
    if (!biz.stamp) return (stamp = null), later();
    const i = new Image();
    i.onload = () => ((stamp = i), later());
    i.src = biz.stamp;
  };
  const saveBiz = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(biz));
    } catch {}
  };
  const render = () => {
    box.innerHTML = `<div class="ppr" role="dialog" aria-modal="true" aria-label="견적서 · 거래명세서">
<div class="pp-l">
 <div class="pp-tabs">${(["trade", "quote"] as const).map((k) => `<button type="button" data-kind="${k}" class="${st.kind === k ? "on" : ""}">${TITLE[k]}</button>`).join("")}<button type="button" class="pp-x" data-close aria-label="닫기">✕</button></div>
 <div class="pp-2"><label>받는 곳<input data-st="to" value="${esc(st.to)}"></label><label>날짜<input type="date" data-st="date" value="${st.date}"></label></div>
 <div class="pp-items">${st.items.map((it, i) => `<div class="pp-it" data-i="${i}"><input data-f="name" value="${esc(it.name)}" placeholder="품명" aria-label="품명"><input data-f="qty" value="${esc(it.qty)}" placeholder="수량" aria-label="수량"><input data-f="amount" inputmode="numeric" value="${it.amount === null ? "" : it.amount.toLocaleString()}" placeholder="금액" aria-label="금액"><button type="button" data-del aria-label="줄 지우기">✕</button><textarea data-f="spec" rows="2" placeholder="규격" aria-label="규격">${esc(it.spec)}</textarea></div>`).join("")}</div>
 <button type="button" class="pp-add" data-add>+ 줄 추가</button>
 <label class="pp-ck"><input type="checkbox" data-vat ${st.vat ? "checked" : ""}> 부가세 10%를 더해서 합계 내기</label>
 <label>비고<input data-st="memo" value="${esc(st.memo)}"></label>
 <details ${biz.ceo ? "" : "open"}><summary>우리 가게 정보 (이 컴퓨터에만 저장)</summary>
  <label>대표 이름<input data-biz="ceo" value="${esc(biz.ceo || "")}"></label><label>주소<input data-biz="addr" value="${esc(biz.addr || "")}" placeholder="${SHOP.addr}"></label>
  <div class="pp-st">${biz.stamp ? `<img src="${biz.stamp}" alt="도장"><button type="button" data-nostamp>도장 빼기</button>` : `<label class="pp-file">도장 그림 넣기<input type="file" accept="image/png,image/jpeg,image/webp" data-stamp></label>`}</div>
 </details>
</div>
<div class="pp-r"><div class="pp-v"><img data-img alt="미리보기"></div><p class="pp-w" data-warn hidden>금액이 빈 줄이 있어요. 합계에 안 들어가요.</p><div class="pp-b"><b data-sum></b><button type="button" data-print>인쇄</button><button type="button" data-png>그림 저장</button><button type="button" class="go" data-pdf>PDF 저장</button></div></div>
</div>`;
    show();
  };
  box.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.st) (st as any)[t.dataset.st] = t.value || (t.dataset.st === "date" ? st.date : "");
    else if (t.dataset.biz) ((biz as any)[t.dataset.biz] = t.value.trim()), saveBiz();
    else if (t.dataset.f) {
      const it = st.items[Number(t.closest<HTMLElement>("[data-i]")!.dataset.i)];
      if (t.dataset.f === "amount") {
        const n = t.value.replace(/\D/g, "").slice(0, 10);
        it.amount = n ? Number(n) : null;
        t.value = n ? Number(n).toLocaleString() : "";
      } else (it as any)[t.dataset.f] = t.value;
    } else return;
    later();
  });
  box.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if ("vat" in t.dataset) ((st.vat = t.checked), later());
    if ("stamp" in t.dataset && t.files?.[0]) {
      const i = new Image(), u = URL.createObjectURL(t.files[0]);
      i.onload = () => {
        const k = Math.min(1, 300 / Math.max(i.width, i.height)), cv = document.createElement("canvas");
        cv.width = Math.round(i.width * k);
        cv.height = Math.round(i.height * k);
        cv.getContext("2d")!.drawImage(i, 0, 0, cv.width, cv.height);
        biz.stamp = cv.toDataURL("image/png");
        URL.revokeObjectURL(u);
        saveBiz();
        useStamp();
        render();
      };
      i.src = u;
    }
  });
  box.addEventListener("click", async (e) => {
    const t = e.target as HTMLElement, b = t.closest<HTMLElement>("button");
    if (t === box) return close();
    if (!b) return;
    const d = b.dataset;
    if (d.kind) return (st.kind = d.kind as Paper["kind"]), render();
    if ("close" in d) return close();
    if ("add" in d) return st.items.push({ name: "", spec: "", qty: "", amount: null }), render();
    if ("del" in d) return st.items.splice(Number(b.closest<HTMLElement>("[data-i]")!.dataset.i), 1), render();
    if ("nostamp" in d) return delete biz.stamp, (stamp = null), saveBiz(), render();
    if (!("print" in d || "png" in d || "pdf" in d)) return;
    const p = paper(), cv = await drawPaper(p);
    if ("pdf" in d) saveBlob(await toPdf(cv), paperName(p) + ".pdf");
    else if ("png" in d) saveBlob(await toPng(cv), paperName(p) + ".png");
    else {
      const f = document.createElement("iframe");
      f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
      document.body.appendChild(f);
      const doc = f.contentDocument!;
      doc.write(`<!doctype html><title>${esc(paperName(p))}</title><style>@page{size:A4;margin:0}body{margin:0}img{display:block;width:210mm;height:296.5mm}</style><img src="${cv.toDataURL("image/png")}">`);
      doc.close();
      await doc.images[0].decode();
      f.contentWindow!.print();
      setTimeout(() => f.remove(), 60000);
    }
  });
  render();
  useStamp();
}
(window as any).dainPaper = { open, fromOrder };
