// 다인인쇄소 주문 받는 구글 시트 스크립트
// 1) 구글 시트 새로 만들기 → 확장 프로그램 → Apps Script → 이 글 전체 붙여넣기
// 2) 아래 PIN을 사장님만 아는 숫자로 바꾸기
// 3) 배포 → 새 배포 → 유형 '웹 앱' → 실행 계정 '나' → 액세스 '모든 사용자' → 배포 → 웹 앱 URL 복사
var PIN = "1234";            // ← 바꾸세요 (주문 관리 비밀번호. 영어 · 숫자를 섞어 8자 이상을 권함)
var SHEET = "주문";
var KEEP_DAYS = 60;         // 완료한 주문은 최근 며칠 것만 정리 창에 불러올지
var TG_TOKEN = "";          // 텔레그램 봇 토큰 (@BotFather가 준 것). 비우면 텔레그램 알림 꺼짐
var SITE = "https://www.dainprint.co.kr/orders/";

var TG_SECRET = "";         // 텔레그램 버튼용 비밀 글자 (아무 영어·숫자 20자 정도). 비우면 버튼이 안 눌림
var WEBAPP_URL = "https://script.google.com/macros/s/AKfycbx-diyRU_DdHyVuNf_ZY3VYT_uXtoI2e1EjLlDBN7iJ44rq7xR2dGeIKrUGJrdWxYX3tw/exec";

// 공휴일 (홈페이지 src/holidays.ts 와 같게). 주말·공휴일엔 정기 알림을 보내지 않음
var HOLIDAYS = {"2026-12-25":"성탄절","2027-01-01":"신정","2027-02-06":"설 연휴","2027-02-07":"설날","2027-02-08":"설 연휴","2027-02-09":"대체공휴일(설)","2027-03-01":"삼일절","2027-05-01":"노동절","2027-05-03":"대체공휴일(노동절)","2027-05-05":"어린이날","2027-05-13":"부처님오신날","2027-06-06":"현충일","2027-07-17":"제헌절","2027-07-19":"대체공휴일(제헌절)","2027-08-15":"광복절","2027-08-16":"대체공휴일(광복절)","2027-09-14":"추석 연휴","2027-09-15":"추석","2027-09-16":"추석 연휴","2027-10-03":"개천절","2027-10-04":"대체공휴일(개천절)","2027-10-09":"한글날","2027-10-11":"대체공휴일(한글날)","2027-12-25":"성탄절","2027-12-27":"대체공휴일(성탄절)"};

// ── 비밀번호: 5번 틀리면 잠김. 맞으면 그 기기에 긴 열쇠(토큰)를 주고, 다음부터는 열쇠로만 읽음 ──
// 잠겨도 이미 열려 있던 기기는 그대로 됨. 풀기: 텔레그램의 [잠금 풀기] 버튼, 또는 아래 '잠금풀기' 실행
// PIN을 바꿔 새 버전으로 배포하면 모든 기기에서 다시 비밀번호를 물음
var MAX_TRY = 5;
function 잠금풀기() {
  PropertiesService.getScriptProperties().deleteProperty("PWBAD");
  tg_("🔓 주문 관리 잠금을 풀었어요. 비밀번호를 다시 " + MAX_TRY + "번까지 넣을 수 있어요.");
}
function 모든기기로그아웃() { PropertiesService.getScriptProperties().deleteProperty("TOKENS"); }
function hash_(t) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8));
}
function tokens_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("TOKENS") || "{}"); } catch (e) { return {}; } }
function login_(pw) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var props = PropertiesService.getScriptProperties(), bad = Number(props.getProperty("PWBAD") || 0);
    if (bad >= MAX_TRY) return { ok: false, err: "lock" };
    if (String(pw || "") !== PIN) {
      props.setProperty("PWBAD", String(++bad));
      if (bad >= MAX_TRY) {
        try { tg_("🔒 주문 관리 비밀번호가 " + MAX_TRY + "번 틀려서 잠갔어요.\n사장님이 아니라면 그대로 두세요. 이미 열려 있는 기기는 계속 쓸 수 있어요.", [[{ text: "🔓 잠금 풀기", callback_data: "k:unlock" }]]); } catch (e) {}
        return { ok: false, err: "lock" };
      }
      return { ok: false, err: "pw", left: MAX_TRY - bad };
    }
    props.deleteProperty("PWBAD");
    var tk = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""), T = tokens_(), now = Date.now(), ph = hash_(PIN).slice(0, 10);
    Object.keys(T).forEach(function (k) { if (T[k].p !== ph || now - T[k].t > 90 * 864e5) delete T[k]; });
    var ks = Object.keys(T).sort(function (a, b) { return T[a].t - T[b].t; });
    while (ks.length >= 20) delete T[ks.shift()];
    T[hash_(tk)] = { t: now, p: ph };
    props.setProperty("TOKENS", JSON.stringify(T));
    return { ok: true, ver: 4, tk: tk };
  } finally { lock.releaseLock(); }
}
function okToken_(tk) {
  if (!tk || String(tk).length < 40) return false;
  var T = tokens_(), k = hash_(tk), r = T[k], now = Date.now();
  if (!r || r.p !== hash_(PIN).slice(0, 10) || now - r.t > 90 * 864e5) return false;
  if (now - r.t > 864e5) {                                     // 쓰고 있는 기기는 하루에 한 번 기한을 늘림
    var lock = LockService.getScriptLock();
    if (lock.tryLock(1000)) try { T = tokens_(); if (T[k]) { T[k].t = now; PropertiesService.getScriptProperties().setProperty("TOKENS", JSON.stringify(T)); } } finally { lock.releaseLock(); }
  }
  return true;
}

// ── 텔레그램 ──
// 순서: ① 이 글 붙여넣기·저장 → ② 배포 관리 → 새 버전 배포 → ③ '텔레그램연결' 실행 → ④ '알림예약' 실행
// (처음이면 ③ 전에 휴대폰 텔레그램에서 내 봇에게 아무 말이나 한 번 보내 두기)
function 텔레그램연결() {
  if (!TG_TOKEN) throw new Error("TG_TOKEN 이 비어 있어요");
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("TG_CHAT")) {
    tgApi_("deleteWebhook", {});
    var r = tgApi_("getUpdates", {});
    var ms = (r.result || []).filter(function (u) { return u.message && u.message.chat; });
    if (!ms.length) throw new Error("휴대폰 텔레그램에서 봇에게 아무 말이나 먼저 보낸 뒤 다시 실행해 주세요");
    props.setProperty("TG_CHAT", String(ms[ms.length - 1].message.chat.id));
  }
  if (TG_SECRET) {
    var w = tgApi_("setWebhook", { url: WEBAPP_URL + "?tg=" + TG_SECRET, allowed_updates: JSON.stringify(["callback_query"]), drop_pending_updates: "true" });
    Logger.log("버튼 연결: " + JSON.stringify(w));
  }
  tg_("✅ 다인인쇄소 주문 알림이 연결됐어요.\n새 주문이 오면 여기로 알려 드리고, 아래 버튼으로 완료 처리할 수 있어요.");
}
// 아침 9시·오후 3시 정기 알림 + 보낼 시각 알림(1분마다 확인) 예약 (한 번만 실행하면 매일 자동)
function 알림예약() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (["아침알림", "오후알림", "보낼시각알림"].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("아침알림").timeBased().atHour(9).nearMinute(0).everyDays(1).inTimezone("Asia/Seoul").create();
  ScriptApp.newTrigger("오후알림").timeBased().atHour(15).nearMinute(0).everyDays(1).inTimezone("Asia/Seoul").create();
  ScriptApp.newTrigger("보낼시각알림").timeBased().everyMinutes(1).create();
  alNext_();
  tg_("⏰ 알림 예약 완료 — 평일 아침 9시, 오후 3시 (주말·공휴일은 쉼)\n주문 관리에서 정한 '보낼 시각'도 그 시각에 여기로 알려 드려요 (1~2분 차이가 날 수 있어요)");
}
function tgApi_(method, payload) {
  var res = UrlFetchApp.fetch("https://api.telegram.org/bot" + TG_TOKEN + "/" + method, { method: "post", payload: payload, muteHttpExceptions: true });
  try { return JSON.parse(res.getContentText()); } catch (e) { return {}; }
}
function tg_(text, buttons) {
  var chat = PropertiesService.getScriptProperties().getProperty("TG_CHAT");
  if (!TG_TOKEN || !chat) return;
  var p = { chat_id: chat, text: text.slice(0, 3900), disable_web_page_preview: "true" };
  if (buttons && buttons.length && TG_SECRET) p.reply_markup = JSON.stringify({ inline_keyboard: buttons });
  tgApi_("sendMessage", p);
}

// 주문 글 읽기 (정리 창과 같은 규칙)
function kst_(d) { return Utilities.formatDate(d || new Date(), "Asia/Seoul", "yyyy-MM-dd"); }
function off_(ymd) { var w = new Date(ymd + "T12:00:00+09:00").getUTCDay(); return w === 0 || w === 6 || !!HOLIDAYS[ymd]; }
function workDay_(at) {
  var d = new Date(at.getTime() + 9 * 3600e3);               // 한국 시각을 UTC 칸에 담아 계산
  if (d.getUTCHours() >= 19) d.setUTCDate(d.getUTCDate() + 1);
  while (off_(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function info_(raw, at) {
  var body = String(raw).replace(/^\s*📦📦📦[^\n]*\n+/, ""), L = body.split("\n");
  var h = (L[0] || "").match(/^\[(주문[^\]]*)\]\s*(.*?)\s*·\s*(.*)$/), l2 = L[1] || "";
  var o = {
    name: h ? h[2] : "(이름 없음)", phone: h ? h[3] : "", digits: (h ? h[3] : "").replace(/\D/g, ""),
    kind: /택배/.test(l2) ? "p" : /퀵/.test(l2) ? "q" : "v", rush: /당일/.test(l2),
    title: (body.match(/━━━━━━━━━━\n(.+)/) || [])[1] || "",
    time: (l2.replace(/\d{2}\.\d{2}\([^)]*\)/, "").match(/(오전|오후|저녁|아침)?\s*\d{1,2}\s*시(\s*\d{1,2}\s*분|\s*반)?|퇴근 전\(7시\)|오전까지/) || [""])[0],
    day: ""
  };
  var m = l2.match(/(\d{2})\.(\d{2})\(/), a = new Date(at), ak = new Date(a.getTime() + 9 * 3600e3);
  if (m) {
    var y = ak.getUTCFullYear(), mm = +m[1], am = ak.getUTCMonth() + 1;
    if (mm < am - 6) y++; else if (mm > am + 6) y--;
    o.day = y + "-" + m[1] + "-" + m[2];
  }
  if (o.rush) { var wd = workDay_(a); if (!o.day || o.day < wd) o.day = wd; }
  return o;
}
var KIND_ = { p: "📦 택배", q: "🛵 퀵", v: "🏪 방문" };
function line_(o) { return "• " + KIND_[o.kind].split(" ")[0] + " " + o.name + (o.title ? " · " + o.title : "") + (o.time ? " · " + o.time : "") + (o.rush ? " 🚨" : ""); }
function doneBtns_(list) {
  var b = [], row = [];
  list.slice(0, 40).forEach(function (o) { row.push({ text: "✅ " + o.name, callback_data: "d:" + o.id }); if (row.length === 2) { b.push(row); row = []; } });
  if (row.length) b.push(row);
  return b;
}
function regCount_(s, digits) {
  if (digits.length < 9) return 0;
  var n = s.getLastRow(); if (n < 2) return 0;
  return s.getRange(2, 3, n - 1, 1).getValues().filter(function (r) { return String(r[0]).replace(/\D/g, "").indexOf(digits) >= 0; }).length;
}
function tgOrder_(t, id, s) {
  var o = info_(t, new Date());
  var body = t.replace(/^\s*📦📦📦[^\n]*\n+/, "");
  var reg = s ? regCount_(s, o.digits) : 0;
  tg_("🔔 새 주문 · " + KIND_[o.kind] + (o.rush ? " · 🚨당일 " + o.day.slice(5).replace("-", ".") : "") + (reg >= 2 ? "\n⭐ 단골 — " + reg + "번째 주문" : "")
    + "\n\n" + body + "\n\n▶ 주문 관리: " + SITE, [[{ text: "✅ 완료 처리", callback_data: "d:" + id }]]);
}
// 진행 중 주문 모두 읽기
function openOrders_() {
  var s = sh_(), n = s.getLastRow(); if (n < 2) return [];
  return s.getRange(2, 1, n - 1, 4).getValues().filter(function (r) { return r[3] === ""; }).map(function (r) {
    var o = info_(r[2], new Date(r[1])); o.id = String(r[0]); o.at = new Date(r[1]).getTime(); return o;
  });
}
function 아침알림() {
  var today = kst_();
  if (off_(today)) return;
  var all = openOrders_(), hol = function (d) { return d && HOLIDAYS[d] ? " (" + HOLIDAYS[d] + ")" : ""; };
  var late = all.filter(function (o) { return o.day && o.day < today; });
  var now = all.filter(function (o) { return o.day === today; });
  var parcel = all.filter(function (o) { return o.kind === "p" && !(o.day && o.day <= today); });
  var none = all.filter(function (o) { return !o.day && o.kind !== "p"; });
  var tmr = all.filter(function (o) { return o.day && o.day > today; }).sort(function (a, b) { return a.day < b.day ? -1 : 1; });
  var T = ["☀️ 오늘 할 일 · " + today.slice(5).replace("-", ".") + " — 진행 중 " + all.length + "건"];
  if (late.length) T.push("", "⛔ 날짜 지남 " + late.length + "건", late.map(function (o) { return line_(o) + " (" + o.day.slice(5).replace("-", ".") + ")"; }).join("\n"));
  if (now.length) T.push("", "📌 오늘 받는 날 " + now.length + "건", now.map(line_).join("\n"));
  if (parcel.length) T.push("", "📦 그 밖의 택배 " + parcel.length + "건 (발송 잊지 마세요)", parcel.map(line_).join("\n"));
  if (none.length) T.push("", "🗂 날짜 없음(급하지 않음) " + none.length + "건", none.map(line_).join("\n"));
  if (tmr.length) T.push("", "🗓 다음 일정: " + tmr.slice(0, 5).map(function (o) { return o.day.slice(5).replace("-", ".") + hol(o.day) + " " + o.name; }).join(", ") + (tmr.length > 5 ? " 외 " + (tmr.length - 5) + "건" : ""));
  if (!all.length) T.push("", "진행 중인 주문이 없어요 👍");
  T.push("", "▶ " + SITE);
  tg_(T.join("\n"), doneBtns_(late.concat(now, parcel)));
}
function 오후알림() {
  var today = kst_();
  if (off_(today)) return;
  var all = openOrders_();
  var parcel = all.filter(function (o) { return o.kind === "p"; });
  var due = all.filter(function (o) { return o.kind !== "p" && o.day && o.day <= today; });
  if (!parcel.length && !due.length) { tg_("👍 오후 3시 점검 — 오늘 남은 택배·마감 주문이 없어요"); return; }
  var T = ["⚠️ 오후 3시 점검"];
  if (parcel.length) T.push("", "📦 아직 안 나간 택배 " + parcel.length + "건", parcel.map(line_).join("\n"));
  if (due.length) T.push("", "📌 오늘(또는 지난) 날짜인데 미완료 " + due.length + "건", due.map(line_).join("\n"));
  T.push("", "끝났으면 아래 버튼으로 완료 처리하세요.");
  tg_(T.join("\n"), doneBtns_(parcel.concat(due)));
}
// ── 보낼 시각 알림: 주문 관리에서 정한 시각이 되면 텔레그램으로. 시각은 메모 칸 첫 줄 "⏰ 2026-12-29 15:00"
// (주문이 아닌 알림은 스크립트 속성 ALS). 1분마다 도는 확인은 다음 시각(ALNEXT)만 보고 끝나서 가벼움
function alList_() {
  var s = sh_(), n = s.getLastRow(), o = [];
  if (n >= 2) s.getRange(2, 1, n - 1, 5).getValues().forEach(function (r) {
    if (r[3] !== "") return;
    var m = String(r[4]).match(/^⏰ (\d{4}-\d\d-\d\d) (\d\d:\d\d)/); if (!m) return;
    var i = info_(r[2], new Date(r[1]));
    o.push({ id: String(r[0]), t: new Date(m[1] + "T" + m[2] + ":00+09:00").getTime(), at: m[2], order: true, text: KIND_[i.kind] + " · " + i.name + (i.title ? "\n" + i.title : "") + (i.time ? "\n받는 시간 " + i.time : "") + (i.phone ? "\n" + i.phone : "") });
  });
  als_().forEach(function (a) { o.push({ id: a.id, t: a.t, at: Utilities.formatDate(new Date(a.t), "Asia/Seoul", "HH:mm"), text: a.n }); });
  return o;
}
function als_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("ALS") || "[]"); } catch (e) { return []; } }
function alState_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("ALSENT") || "{}"); } catch (e) { return {}; } }
// 아직 안 보낸 알림 중 가장 빠른 시각. ALSENT = {번호: {t: 보낸 알림 시각, z: 다시 알릴 시각}}
function alAt_(a, st) { var k = st[a.id]; return k && k.t === a.t ? (k.z || 0) : a.t; }
function alNext_() {
  var st = alState_(), cut = Date.now() - 3600e3;
  var ts = alList_().map(function (a) { return alAt_(a, st); }).filter(function (t) { return t > cut; });
  PropertiesService.getScriptProperties().setProperty("ALNEXT", String(ts.length ? Math.min.apply(null, ts) : 0));
}
function 보낼시각알림() {
  var props = PropertiesService.getScriptProperties(), nx = Number(props.getProperty("ALNEXT") || 0);
  if (!nx || nx > Date.now()) return;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) return;
  try {
    var now = Date.now(), st = alState_(), list = alList_(), keep = {};
    list.forEach(function (a) {
      var t = alAt_(a, st);
      if (t && t <= now && t > now - 3600e3) {
        tg_("🚨 지금 보내야 해요 (" + a.at + " 알림)\n\n" + a.text + "\n\n▶ " + SITE,
          a.order ? [[{ text: "✅ 보냈어요 (완료)", callback_data: "d:" + a.id }, { text: "⏱ 10분 뒤 다시", callback_data: "z:" + a.id }]] : [[{ text: "⏱ 10분 뒤 다시", callback_data: "z:" + a.id }]]);
        st[a.id] = { t: a.t, z: 0 };
      }
      if (st[a.id]) keep[a.id] = st[a.id];
    });
    props.setProperty("ALSENT", JSON.stringify(keep));
    alNext_();
  } finally { lock.releaseLock(); }
}
// 텔레그램 버튼을 눌렀을 때 (doPost에서 ?tg=비밀글자 로 들어옴)
function tgHook_(e) {
  var u = {}; try { u = JSON.parse(e.postData.contents); } catch (er) { return; }
  var cache = CacheService.getScriptCache();
  if (cache.get("u" + u.update_id)) return;                  // 같은 알림이 두 번 와도 한 번만 처리
  cache.put("u" + u.update_id, "1", 21600);
  var q = u.callback_query; if (!q) return;
  var chat = PropertiesService.getScriptProperties().getProperty("TG_CHAT");
  if (!q.message || String(q.message.chat.id) !== chat) { tgApi_("answerCallbackQuery", { callback_query_id: q.id, text: "권한이 없어요" }); return; }
  var m = String(q.data || "").match(/^([duzk]):(.+)$/); if (!m) return;
  if (m[1] === "k") {
    PropertiesService.getScriptProperties().deleteProperty("PWBAD");
    tgApi_("answerCallbackQuery", { callback_query_id: q.id, text: "🔓 잠금을 풀었어요" });
    tgApi_("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id });
    return;
  }
  if (m[1] === "z") {
    var st = alState_(), a = alList_().filter(function (x) { return x.id === m[2]; })[0];
    if (a) { st[a.id] = { t: a.t, z: Date.now() + 600e3 }; PropertiesService.getScriptProperties().setProperty("ALSENT", JSON.stringify(st)); alNext_(); }
    tgApi_("answerCallbackQuery", { callback_query_id: q.id, text: a ? "⏱ 10분 뒤에 다시 알려 드릴게요" : "이미 끝났거나 꺼진 알림이에요" });
    return;
  }
  var s = sh_(), n = s.getLastRow(), ids = n >= 2 ? s.getRange(2, 1, n - 1, 3).getValues() : [], msg = "주문을 찾지 못했어요 (지워졌을 수 있어요)";
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === m[2]) {
      var nm = info_(ids[i][2], new Date(ids[i][1])).name;
      if (m[1] === "d") { s.getRange(i + 2, 4).setValue(Date.now()); msg = "✅ " + nm + " 님 완료 처리했어요"; }
      else { s.getRange(i + 2, 4).setValue(""); msg = "↩ " + nm + " 님 완료를 취소했어요"; }
      break;
    }
  }
  tgApi_("answerCallbackQuery", { callback_query_id: q.id, text: msg });
  // 누른 버튼 글자 바꾸기 (✅ → ✔ 완료됨, 다시 누르면 되돌리기)
  var kb = (q.message.reply_markup && q.message.reply_markup.inline_keyboard) || [];
  kb.forEach(function (row) { row.forEach(function (b) {
    if (b.callback_data === q.data) {
      var who = b.text.replace(/^[✅✔↩]\s*/, "").replace(/ 완료됨.*$/, "").replace(/^완료 처리$/, "");
      if (m[1] === "d") { b.text = "✔ " + (who ? who + " " : "") + "완료됨 (되돌리기)"; b.callback_data = "u:" + m[2]; }
      else { b.text = "✅ " + (who || "완료 처리"); b.callback_data = "d:" + m[2]; }
    }
  }); });
  tgApi_("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: JSON.stringify({ inline_keyboard: kb }) });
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
  // 텔레그램 버튼 (비밀 글자가 맞을 때만)
  if (TG_SECRET && e.parameter && e.parameter.tg === TG_SECRET) {
    try { tgHook_(e); } catch (er) {}
    return HtmlService.createHtmlOutput("ok");               // 텔레그램은 200 응답이 필요
  }
  var t = (e.postData && e.postData.contents) || "";
  if (t.charAt(0) === "{") {                                   // 주문 관리 창 (비밀번호 · 열쇠 필요)
    var p = {}; try { p = JSON.parse(t); } catch (er) { return out_({ ok: false, err: "json" }); }
    return out_(admin_(p));
  }
  // 가짜 주문 걸러내기: [주문]으로 시작 + 연락처 모양 + 적당한 길이 + 짧은 시간에 너무 많이 오면 막기
  // 택배 주문은 맨 위에 "📦📦📦 택배 발송 📦📦📦" 줄이 있어서 그 줄을 건너뛰고 확인
  if (!/^\s*(📦[^\n]*\n+)?\[주문/.test(t) || t.length < 40 || t.length > 8000) return out_({ ok: false });
  if (!/0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{4}/.test(t)) return out_({ ok: false });
  var cache = CacheService.getScriptCache(), cnt = Number(cache.get("cnt") || 0);
  if (cnt >= 40) return out_({ ok: false, err: "busy" });   // 10분에 40건 넘으면 잠시 거절
  cache.put("cnt", String(cnt + 1), 600);
  var lock = LockService.getScriptLock(); lock.waitLock(5000);
  try {
    var s = sh_(), n = s.getLastRow();
    var from = Math.max(2, n - 200), vals = n >= 2 ? s.getRange(from, 3, n - from + 1, 1).getValues() : [];
    for (var i = 0; i < vals.length; i++) if (vals[i][0] === t) return out_({ ok: true, dup: true });
    var id = Utilities.getUuid().slice(0, 8);
    s.appendRow([id, new Date(), t, ""]);
  } finally { lock.releaseLock(); }
  try { tgOrder_(t, id, s); } catch (err) {}   // 텔레그램이 안 돼도 주문 저장은 그대로
  return out_({ ok: true });
}
// 예전 방식(주소에 비밀번호)은 막음. 화면을 새로고침하면 새 방식으로 들어옴
function doGet() { return out_({ ok: false, err: "old" }); }

// 사장님 주문 관리 창이 쓰는 곳
function admin_(p) {
  if (p.act === "login") return login_(p.pw);
  if (!okToken_(p.tk)) return { ok: false, err: "auth" };
  if (p.act === "logout") { var T = tokens_(); delete T[hash_(p.tk)]; PropertiesService.getScriptProperties().setProperty("TOKENS", JSON.stringify(T)); return { ok: true }; }
  if (p.act === "sales") return salesGet_(p);
  if (p.act === "salesPut") return salesPut_(p);
  if (p.act === "add" || p.act === "fix") {                    // 직접 붙여넣은 주문 · 고친 택배 주소
    var lk = LockService.getScriptLock(); lk.waitLock(10000);
    try {
      if (p.act === "fix") kvPut_(sheet_("주문정보", ["이름", "값"]), one_("fix:" + p.id, p.v ? JSON.stringify(p.v).slice(0, 2000) : null));
      else {
        var s0 = sh_(), n0 = s0.getLastRow(), have = {};
        if (n0 >= 2) s0.getRange(2, 1, n0 - 1, 3).getValues().forEach(function (r) { have[String(r[0])] = 1; have[String(r[2])] = 1; });
        (p.list || []).slice(0, 200).forEach(function (x) {
          var raw = String(x.raw || ""), id = String(x.id || "").replace(/[^\w-]/g, "").slice(0, 20);
          if (!id || raw.length > 8000 || have[id] || have[raw]) return;
          s0.appendRow([id, new Date(Number(x.at) || Date.now()), raw, x.done ? (Number(x.doneAt) || "Y") : "", safe_(String(x.memo || "").slice(0, 1000)), x.paid ? String(x.paid).slice(0, 300) : ""]); have[id] = have[raw] = 1;
        });
      }
    } finally { lk.releaseLock(); }
    if (p.act === "fix") return { ok: true };
  }
  var s = sh_();
  if (p.act === "done" || p.act === "del" || p.act === "memo" || p.act === "pay") {
    var n = s.getLastRow(), ids = n >= 2 ? s.getRange(2, 1, n - 1, 1).getValues() : [];
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(p.id)) {
        var r = i + 2;
        if (p.act === "del") s.deleteRow(r);
        else if (p.act === "done") s.getRange(r, 4).setValue(p.v === "1" ? (p.t || "Y") : "");
        else if (p.act === "memo") s.getRange(r, 5).setValue(safe_(String(p.v || "").slice(0, 1000)));   // 사장님 메모
        else s.getRange(r, 6).setValue(String(p.v || "").slice(0, 300));                                // 입금 확인 {amt, ts, by}
        break;
      }
    }
  }
  if (p.act === "als") {                                       // 주문이 아닌 보낼 시각 알림
    var L = []; try { L = JSON.parse(p.v || "[]"); } catch (er) {}
    PropertiesService.getScriptProperties().setProperty("ALS", JSON.stringify(L.slice(0, 12).map(function (a) { return { id: String(a.id).slice(0, 20), n: String(a.n).slice(0, 40), t: Number(a.t) || 0 }; })));
  }
  if (p.act === "als" || p.act === "memo") alNext_();
  if (p.act && p.act !== "list" && p.act !== "add") return { ok: true };
  var rows = s.getLastRow() < 2 ? [] : s.getRange(2, 1, s.getLastRow() - 1, 6).getValues();
  // 속도 유지: 진행 중인 주문 + 최근 KEEP_DAYS일 안에 완료한 주문만 보냄 (오래된 건 시트에 그대로 남아 있음)
  var cut = Date.now() - KEEP_DAYS * 86400000;
  rows = rows.filter(function (r) {
    if (r[3] === "") return true;
    var t = Number(r[3]) || new Date(r[1]).getTime();
    return t >= cut;
  });
  var fix = {}, kv = kvAll_(sheet_("주문정보", ["이름", "값"]));
  Object.keys(kv).forEach(function (k) { if (k.indexOf("fix:") === 0) try { fix[k.slice(4)] = JSON.parse(kv[k]); } catch (e) {} });
  return { ok: true, ver: 4, als: als_(), fix: fix, list: rows.map(function (r) { return { id: String(r[0]), at: new Date(r[1]).getTime(), raw: String(r[2]), done: r[3] !== "", doneAt: Number(r[3]) || 0, memo: String(r[4] || "").replace(/^'/, ""), paid: String(r[5] || "") }; }) };
}
// "=", "+" 로 시작하는 글이 시트에서 계산식으로 바뀌지 않게
function safe_(t) { return /^[=+@-]/.test(t) ? "'" + t : t; }
function one_(k, v) { var o = {}; o[k] = v; return o; }

// ── 매출 ── '매출' 탭 = 은행 입금 한 줄씩, '매출설정' 탭 = 쿠팡 · 네이버 금액, 마감, 분류 규칙
// 나만 보는 시트이니 공유하지 마세요
function sheet_(name, head) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(name);
  if (!s) { s = ss.insertSheet(name); s.getRange(1, 1, 1, head.length).setValues([head]); s.getRange(1, 1, s.getMaxRows(), head.length).setNumberFormat("@"); }
  return s;
}
function kvAll_(s) {
  var n = s.getLastRow(), o = {};
  if (n >= 2) s.getRange(2, 1, n - 1, 2).getValues().forEach(function (r) { if (r[0] !== "") o[String(r[0])] = String(r[1]); });
  return o;
}
// 바뀐 이름만 고침 (값이 null이면 비움)
function kvPut_(s, kv) {
  var n = s.getLastRow(), at = {}, add = [];
  if (n >= 2) s.getRange(2, 1, n - 1, 1).getValues().forEach(function (r, i) { at[String(r[0])] = i + 2; });
  Object.keys(kv).forEach(function (k) {
    if (at[k]) { if (kv[k] === null) s.getRange(at[k], 1, 1, 2).setValues([["", ""]]); else s.getRange(at[k], 2).setValue(String(kv[k])); }
    else if (kv[k] !== null) add.push([k, String(kv[k])]);
  });
  if (add.length) s.getRange(s.getLastRow() + 1, 1, add.length, 2).setNumberFormat("@").setValues(add);
}
var SALES_HEAD = ["번호", "입금 시각", "입금자", "금액", "계좌 끝자리", "직접 지정", "시각값"];
function salesSheets_() { return [sheet_("매출", SALES_HEAD), sheet_("매출설정", ["이름", "값"])]; }
function rev_() { return Number(PropertiesService.getScriptProperties().getProperty("SALESREV") || 0); }
function salesGet_(p) {
  var rev = rev_();
  if (p.rev !== undefined && Number(p.rev) === rev) return { ok: true, rev: rev, same: true };
  var S = salesSheets_(), n = S[0].getLastRow();
  var tx = n < 2 ? [] : S[0].getRange(2, 1, n - 1, 7).getValues().map(function (r) { return [String(r[0]), Number(r[6]), String(r[2]).replace(/^'/, ""), Number(r[3]), String(r[4]), String(r[5])]; });
  return { ok: true, rev: rev, tx: tx, kv: kvAll_(S[1]) };
}
// add: [[번호, 시각, 이름, 금액, 계좌 끝자리, 직접 지정]], cat: {번호: 분류}, del: [번호], kv: {이름: 값}
function salesPut_(p) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var S = salesSheets_(), s = S[0], n = s.getLastRow(), dup = 0;
    if ((p.add && p.add.length) || p.cat || (p.del && p.del.length)) {
      var V = n < 2 ? [] : s.getRange(2, 1, n - 1, 7).getValues(), at = {}, key = {};
      V.forEach(function (r, i) { at[String(r[0])] = i; key[r[6] + "_" + String(r[2]).replace(/^'/, "") + "_" + Number(r[3])] = 1; });
      if (p.cat) {
        var C = V.map(function (r) { return [String(r[5])]; }), ch = false;
        Object.keys(p.cat).forEach(function (id) { if (at[id] !== undefined) { C[at[id]][0] = String(p.cat[id] || "").slice(0, 10); ch = true; } });
        if (ch) s.getRange(2, 6, C.length, 1).setValues(C);
      }
      var add = [];
      (p.add || []).slice(0, 3000).forEach(function (r) {
        var id = String(r[0]).replace(/[^\w-]/g, "").slice(0, 30), t = Number(r[1]), nm = String(r[2]).slice(0, 80), a = Number(r[3]), k = t + "_" + nm + "_" + a;
        if (!id || !t || !a || key[k] || at[id] !== undefined) { dup++; return; }
        key[k] = 1; at[id] = -1;
        add.push([id, Utilities.formatDate(new Date(t), "Asia/Seoul", "yyyy-MM-dd HH:mm:ss"), safe_(nm), String(a), String(r[4] || "").slice(0, 8), String(r[5] || "").slice(0, 10), String(t)]);
      });
      if (add.length) {
        var from = s.getLastRow() + 1, need = from + add.length - 1 - s.getMaxRows();
        if (need > 0) s.insertRowsAfter(s.getMaxRows(), need);
        s.getRange(from, 1, add.length, 7).setNumberFormat("@").setValues(add);
      }
      if (p.del && p.del.length) {
        p.del.map(function (id) { return at[id]; }).filter(function (i) { return i >= 0; }).sort(function (a, b) { return b - a; }).forEach(function (i) { s.deleteRow(i + 2); });
      }
    }
    if (p.kv) kvPut_(S[1], p.kv);
    var rev = rev_() + 1;
    PropertiesService.getScriptProperties().setProperty("SALESREV", String(rev));
    return { ok: true, rev: rev, dup: dup };
  } finally { lock.releaseLock(); }
}
