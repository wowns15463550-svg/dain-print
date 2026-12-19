// 카톡 채널로 가는 링크를 누르면 먼저 "주문은 주문서로" 안내창을 보여 준다(2026-12-20 사장님).
// 큰 버튼 = 주문서 작성하기, 작은 글씨 = 단순 문의만(카톡 열기).
// 모든 페이지(chat.js)에서 클릭을 가로채므로 품목 페이지 같은 정적 페이지에서도 동작한다.
// 주문서·극소량 포폴의 '카톡으로 보내기'는 버튼(window.open)이라 여기 걸리지 않는다.
import { CONTACT } from "./site-data";

const ORDER_SLUGS = ["perfect-binding", "saddle-stitch", "spring-binding", "form-stapling", "flyer-leaflet", "business-card", "postcard-invitation", "poster"];

function open(href: string) {
  document.getElementById("nm-modal")?.remove();
  const slug = location.pathname.split("/").filter(Boolean)[0] ?? "";
  const orderUrl = ORDER_SLUGS.includes(slug) ? `/order/?item=${slug}` : "/order/";
  const box = document.createElement("div");
  box.id = "nm-modal";
  box.className = "od-modal nm-order";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "주문은 주문서로 접수해 주세요");
  box.innerHTML = `<div class="od-modal-in">
<h3>주문은 주문서로 접수해 주세요</h3>
<p class="od-modal-lead">카톡으로 바로 말씀하시면 빠지는 내용이 생겨 확인이 늦어집니다.<br>주문서에서 고르기만 하면 필요한 내용이 정리되어 카톡으로 그대로 보내집니다.</p>
<ol class="nm-steps"><li><b>1</b>주문서에서 품목 · 크기 · 수량 고르기</li><li><b>2</b>'카톡으로 보내기' 누르고 붙여넣기</li><li><b>3</b>같은 채팅창에 PDF 파일 보내기</li></ol>
<a class="btn btn-accent nm-go" href="${orderUrl}">주문서 작성하기 →</a>
<button type="button" class="nm-ask" data-nm="ask">주문이 아닌 단순 문의만 할게요 (카톡 열기)</button>
<button type="button" class="nm-x" data-nm="close" aria-label="닫기">×</button>
</div>`;
  const close = () => {
    box.remove();
    document.body.style.overflow = "";
    window.removeEventListener("keydown", onKey);
  };
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
  box.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t === box || t.closest('[data-nm="close"]')) close();
    else if (t.closest('[data-nm="ask"]')) {
      window.open(href, "_blank", "noopener");
      close();
    }
  });
  document.body.appendChild(box);
  document.body.style.overflow = "hidden";
  window.addEventListener("keydown", onKey);
  box.querySelector<HTMLAnchorElement>(".nm-go")?.focus();
}

document.addEventListener(
  "click",
  (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || a.closest(".od-modal")) return;
    const href = a.getAttribute("href") ?? "";
    if (href !== CONTACT.kakao) return;
    e.preventDefault();
    open(href);
  },
  true,
);
