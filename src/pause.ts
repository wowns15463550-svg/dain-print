// 무선제본만 잠시 멈춤 (기기 점검) — 날짜(한국 시간)가 PF_UNTIL까지만 켜지고 다음 날 저절로 풀림
// 다시 쓸 땐 PF_UNTIL·PF_REOPEN·PF_CHECK만 고치면 됨
export const PF_UNTIL = "2026-12-16";
export const PF_CHECK = "12월 16일(수)";
export const PF_REOPEN = "12월 17일(목)";
export const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const perfectPaused = () => kstDay() <= PF_UNTIL;
export const PF_BAR = `무선제본은 기기 점검(${PF_CHECK})으로 잠시 주문을 받지 않습니다. ${PF_REOPEN}부터 다시 받을 예정이며, 다른 작업은 그대로 가능합니다.`;
export const PF_SHORT = "무선제본은 기기 점검으로 잠시 주문을 받지 않습니다";
