// 손님이 '카톡으로 보내기'를 누르면 주문 글을 사장님 구글 시트(Apps Script)로도 몰래 한 줄 저장.
// 주소(웹앱 URL)가 비어 있으면 아무 일도 안 함. 설정 방법은 docs/orders-setup.md
export const ORDER_HOOK = "https://script.google.com/macros/s/AKfycbx-diyRU_DdHyVuNf_ZY3VYT_uXtoI2e1EjLlDBN7iJ44rq7xR2dGeIKrUGJrdWxYX3tw/exec";

export function sendOrder(text: string) {
  if (!ORDER_HOOK || !/\[주문/.test(text)) return;
  try {
    fetch(ORDER_HOOK, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: text }).catch(() => {});
  } catch {
    /* 손님 주문에는 영향 없음 */
  }
}
