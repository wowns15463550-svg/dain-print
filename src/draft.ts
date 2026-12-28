// 적던 주문서를 손님 기기에만 하루 동안 잠깐 저장 (새로고침 · 카톡 보고 돌아왔을 때 이어서 쓰게). 서버로 보내지 않음
const TTL = 24 * 3600e3;
export type Draft<T> = T & { at: number; search: string; day: string };
export function loadDraft<T>(key: string): Draft<T> | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) || "null");
    if (d && Date.now() - d.at < TTL) return d;
    localStorage.removeItem(key);
  } catch {}
  return null;
}
/** lite: 저장 공간이 모자라면 대신 저장할 가벼운 것 (미리보기 그림을 뺀 것) */
export function saveDraft(key: string, data: object, day: string, lite?: object) {
  for (const d of [data, lite])
    if (d)
      try {
        return localStorage.setItem(key, JSON.stringify({ ...d, day, at: Date.now(), search: location.search }));
      } catch {}
}
export function dropDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
