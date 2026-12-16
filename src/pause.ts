// 무선제본만 잠시 멈춤 (기계 부품 도착 대기) — 날짜(한국 시간)가 PF_UNTIL까지만 켜지고 다음 날 저절로 풀림
// 더 길어지면 PF_UNTIL·PF_DAY만 고치면 됨 (공지는 content/notices.json 의 until 도 같이)
export const PF_UNTIL = "2026-12-15";
export const PF_DAY = "이번 주 수요일(12월 16일)";
export const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const perfectPaused = () => kstDay() <= PF_UNTIL;
export const PF_SHORT = "무선제본 기계 부품이 오는 중이라 지금은 어렵습니다";
export const PF_NOTE = `${PF_SHORT}. ${PF_DAY}이 지나야 소량도 가능합니다.`;
export const PF_BAR = `${PF_NOTE} 다른 작업은 그대로 가능합니다.`;
