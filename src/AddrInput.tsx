import { useEffect, useState } from "react";

// 도로명주소 검색(다음 우편번호 서비스, 무료·키 없음). 처음 눌렀을 때 느리지 않게 미리 불러 둔다.
declare global {
  interface Window {
    daum?: { Postcode: new (o: { oncomplete: (d: DaumAddr) => void; popupTitle?: string }) => { open: () => void } };
  }
}
type DaumAddr = { zonecode: string; roadAddress: string; jibunAddress: string; userSelectedType: string; buildingName: string; apartment: string };

let loading: Promise<void> | null = null;
export function loadPostcode(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject();
  if (window.daum?.Postcode) return Promise.resolve();
  if (!loading) {
    loading = new Promise<void>((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
      s.onload = () => res();
      s.onerror = () => {
        loading = null;
        rej();
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}
export function searchAddress(done: (r: { zip: string; addr: string }) => void, fail: () => void) {
  loadPostcode()
    .then(() => {
      new window.daum!.Postcode({
        popupTitle: "주소 찾기",
        oncomplete: (d) => {
          const base = d.userSelectedType === "J" ? d.jibunAddress : d.roadAddress;
          const bld = d.userSelectedType !== "J" && d.buildingName ? ` (${d.buildingName})` : "";
          done({ zip: d.zonecode, addr: `${base}${bld}` });
        },
      }).open();
    })
    .catch(fail);
}

// 택배·퀵 주소 칸: 주소 찾기 → 상세주소 → (받는 분이 다를 때만) 받는 분·연락처
export function AddrInput({ addr, setAddr, addr2, setAddr2, rcv, setRcv }: { addr: string; setAddr: (s: string) => void; addr2: string; setAddr2: (s: string) => void; rcv: string; setRcv: (s: string) => void }) {
  const [err, setErr] = useState("");
  useEffect(() => {
    loadPostcode().catch(() => {});
  }, []);
  const find = () => {
    setErr("");
    searchAddress(
      (r) => setAddr(`(${r.zip}) ${r.addr}`),
      () => setErr("주소 검색을 열지 못했어요. 인터넷을 확인하고 주소 찾기를 다시 눌러 주세요."),
    );
  };
  return (
    <div className="od-addr">
      <div className="od-addr-row">
        <input className="od-in od-addr-ro" value={addr} readOnly onClick={find} onFocus={(e) => { if (!addr) { e.currentTarget.blur(); find(); } }} placeholder="주소 찾기를 눌러 검색하세요 (예: 마른내로4길 27)" aria-label="주소 (주소 찾기로만 입력)" />
        <button type="button" className="od-find" onClick={find}>
          주소 찾기
        </button>
      </div>
      <input className="od-in" value={addr2} onChange={(e) => setAddr2(e.target.value)} disabled={!addr} placeholder={addr ? "상세주소 (동 · 호수 · 층 등)" : "먼저 주소 찾기를 눌러 주세요"} aria-label="상세주소" />
      <input className="od-in" value={rcv} onChange={(e) => setRcv(e.target.value)} placeholder="받는 분 · 연락처 (주문하시는 분과 다를 때만)" aria-label="받는 분 · 연락처" />
      {err && <small className="od-hint">{err}</small>}
    </div>
  );
}

// 연락처: 010 + 8자리(총 11자리)만. 입력하는 동안 010-0000-0000 모양으로 자동 정리
export function fmtPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}
export const phoneOk = (v: string) => /^010\d{8}$/.test(v.replace(/\D/g, ""));
