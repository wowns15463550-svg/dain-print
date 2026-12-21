// 다인인쇄소 주문 받는 구글 시트 스크립트
// 1) 구글 시트 새로 만들기 → 확장 프로그램 → Apps Script → 이 글 전체 붙여넣기
// 2) 아래 PIN을 사장님만 아는 숫자로 바꾸기
// 3) 배포 → 새 배포 → 유형 '웹 앱' → 실행 계정 '나' → 액세스 '모든 사용자' → 배포 → 웹 앱 URL 복사
var PIN = "1234";            // ← 바꾸세요 (주문 정리 창 비밀번호)
var SHEET = "주문";
var KEEP_DAYS = 60;         // 완료한 주문은 최근 며칠 것만 정리 창에 불러올지
var TG_TOKEN = "";          // 텔레그램 봇 토큰 (@BotFather가 준 것). 비우면 텔레그램 알림 꺼짐
var SITE = "https://www.dainprint.co.kr/orders/";

// ── 텔레그램 ──
// 처음 한 번: 휴대폰 텔레그램에서 내 봇에게 아무 말이나 보낸 뒤, 위 메뉴에서 '텔레그램연결' 선택 → ▶실행
function 텔레그램연결() {
  if (!TG_TOKEN) throw new Error("TG_TOKEN 이 비어 있어요");
  var r = JSON.parse(UrlFetchApp.fetch("https://api.telegram.org/bot" + TG_TOKEN + "/getUpdates").getContentText());
  var ms = (r.result || []).filter(function (u) { return u.message && u.message.chat; });
  if (!ms.length) throw new Error("봇에게 먼저 아무 말이나 보낸 뒤 다시 실행해 주세요");
  var id = String(ms[ms.length - 1].message.chat.id);
  PropertiesService.getScriptProperties().setProperty("TG_CHAT", id);
  tg_("✅ 다인인쇄소 주문 알림이 연결됐어요.\n이제 손님이 주문서를 보내면 여기로 알려 드릴게요.");
  Logger.log("연결 완료: " + id);
}
function tg_(text) {
  var chat = PropertiesService.getScriptProperties().getProperty("TG_CHAT");
  if (!TG_TOKEN || !chat) return;
  UrlFetchApp.fetch("https://api.telegram.org/bot" + TG_TOKEN + "/sendMessage", {
    method: "post", muteHttpExceptions: true,
    payload: { chat_id: chat, text: text.slice(0, 3800), disable_web_page_preview: "true" },
  });
}
function tgOrder_(t) {
  var body = t.replace(/^\s*📦📦📦[^\n]*\n+/, "");
  var lines = body.split("\n"), l2 = lines[1] || "";
  var kind = /택배/.test(l2) ? "📦 택배" : /퀵/.test(l2) ? "🛵 퀵" : "🏪 방문";
  var rush = /당일/.test(l2) ? " · 🚨당일" : "";
  tg_("🔔 새 주문 · " + kind + rush + "\n\n" + body + "\n\n▶ 주문 관리: " + SITE);
}

function sh_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (s.getLastRow() === 0) s.appendRow(["번호", "접수시각", "주문 글", "완료", "메모", "입금"]);
  if (s.getRange(1, 5).getValue() === "") s.getRange(1, 5, 1, 2).setValues([["메모", "입금"]]); // 예전 시트에 칸 추가
  return s;
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
// 손님이 카톡 보내기를 누르면 들어오는 곳
function doPost(e) {
  var t = (e.postData && e.postData.contents) || "";
  // 가짜 주문 걸러내기: [주문]으로 시작 + 연락처 모양 + 적당한 길이 + 짧은 시간에 너무 많이 오면 막기
  if (t.indexOf("[주문") !== 0 || t.length < 40 || t.length > 8000) return out_({ ok: false });
  if (!/0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}/.test(t)) return out_({ ok: false });
  var cache = CacheService.getScriptCache(), cnt = Number(cache.get("cnt") || 0);
  if (cnt >= 40) return out_({ ok: false, err: "busy" });   // 10분에 40건 넘으면 잠시 거절
  cache.put("cnt", String(cnt + 1), 600);
  var lock = LockService.getScriptLock(); lock.waitLock(5000);
  try {
    var s = sh_(), n = s.getLastRow();
    var from = Math.max(2, n - 200), vals = n >= 2 ? s.getRange(from, 3, n - from + 1, 1).getValues() : [];
    for (var i = 0; i < vals.length; i++) if (vals[i][0] === t) return out_({ ok: true, dup: true });
    s.appendRow([Utilities.getUuid().slice(0, 8), new Date(), t, ""]);
  } finally { lock.releaseLock(); }
  try { tgOrder_(t); } catch (err) {}   // 텔레그램이 안 돼도 주문 저장은 그대로
  return out_({ ok: true });
}
// 사장님 정리 창이 읽는 곳 (PIN 필요)
function doGet(e) {
  var p = e.parameter || {};
  if (p.pin !== PIN) return out_({ ok: false, err: "pin" });
  var s = sh_();
  if (p.act === "done" || p.act === "del" || p.act === "memo" || p.act === "pay") {
    var n = s.getLastRow(), ids = n >= 2 ? s.getRange(2, 1, n - 1, 1).getValues() : [];
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === p.id) {
        var r = i + 2;
        if (p.act === "del") s.deleteRow(r);
        else if (p.act === "done") s.getRange(r, 4).setValue(p.v === "1" ? (p.t || "Y") : "");
        else if (p.act === "memo") s.getRange(r, 5).setValue(String(p.v || "").slice(0, 1000));   // 사장님 메모
        else s.getRange(r, 6).setValue(String(p.v || "").slice(0, 300));                       // 입금 확인 {amt, ts, by}
        break;
      }
    }
  }
  var rows = s.getLastRow() < 2 ? [] : s.getRange(2, 1, s.getLastRow() - 1, 6).getValues();
  // 속도 유지: 진행 중인 주문 + 최근 KEEP_DAYS일 안에 완료한 주문만 보냄 (오래된 건 시트에 그대로 남아 있음)
  var cut = Date.now() - KEEP_DAYS * 86400000;
  rows = rows.filter(function (r) {
    if (r[3] === "") return true;
    var t = Number(r[3]) || new Date(r[1]).getTime();
    return t >= cut;
  });
  return out_({ ok: true, ver: 2, list: rows.map(function (r) { return { id: String(r[0]), at: new Date(r[1]).getTime(), raw: String(r[2]), done: r[3] !== "", doneAt: Number(r[3]) || 0, memo: String(r[4] || ""), paid: String(r[5] || "") }; }) });
}
