// 다인인쇄소 주문 받는 구글 시트 스크립트
// 1) 구글 시트 새로 만들기 → 확장 프로그램 → Apps Script → 이 글 전체 붙여넣기
// 2) 아래 PIN을 사장님만 아는 숫자로 바꾸기
// 3) 배포 → 새 배포 → 유형 '웹 앱' → 실행 계정 '나' → 액세스 '모든 사용자' → 배포 → 웹 앱 URL 복사
var PIN = "1234";            // ← 바꾸세요 (주문 정리 창 비밀번호)
var SHEET = "주문";

function sh_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (s.getLastRow() === 0) s.appendRow(["번호", "접수시각", "주문 글", "완료"]);
  return s;
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
// 손님이 카톡 보내기를 누르면 들어오는 곳
function doPost(e) {
  var t = (e.postData && e.postData.contents) || "";
  if (t.indexOf("[주문") < 0 || t.length > 8000) return out_({ ok: false });
  var lock = LockService.getScriptLock(); lock.waitLock(5000);
  try {
    var s = sh_(), n = s.getLastRow();
    var from = Math.max(2, n - 200), vals = n >= 2 ? s.getRange(from, 3, n - from + 1, 1).getValues() : [];
    for (var i = 0; i < vals.length; i++) if (vals[i][0] === t) return out_({ ok: true, dup: true });
    s.appendRow([Utilities.getUuid().slice(0, 8), new Date(), t, ""]);
  } finally { lock.releaseLock(); }
  return out_({ ok: true });
}
// 사장님 정리 창이 읽는 곳 (PIN 필요)
function doGet(e) {
  var p = e.parameter || {};
  if (p.pin !== PIN) return out_({ ok: false, err: "pin" });
  var s = sh_();
  if (p.act === "done" || p.act === "del") {
    var n = s.getLastRow();
    for (var r = 2; r <= n; r++) {
      if (String(s.getRange(r, 1).getValue()) === p.id) {
        if (p.act === "del") s.deleteRow(r); else s.getRange(r, 4).setValue(p.v === "1" ? (p.t || "Y") : "");
        break;
      }
    }
  }
  var rows = s.getLastRow() < 2 ? [] : s.getRange(2, 1, s.getLastRow() - 1, 4).getValues();
  return out_({ ok: true, list: rows.map(function (r) { return { id: String(r[0]), at: new Date(r[1]).getTime(), raw: String(r[2]), done: r[3] !== "", doneAt: Number(r[3]) || 0 }; }) });
}
