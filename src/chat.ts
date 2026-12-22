// 다인 AI 챗봇 — 모든 페이지 오른쪽 아래. 서버 없이 chat-kb.ts에 적힌 확인된 답만 보여줍니다.
// 로봇 표정: 되는 답 = 웃음, 안 되는 답 = 울음, 모르는 질문 = 갸우뚱
import { todayHoliday } from "./holidays";
import "./notice-modal";
import { checkFile } from "./filecheck";
import { CONTACT } from "./site-data";
import { perfectPaused, PF_BAR, PF_DAY } from "./pause";
import { byId, FALLBACK, findIntent, GREETING, Intent, L, Link, Mood, MORE_CHIPS, START_CHIPS } from "./chat-kb";

type Face = Mood | "idle";

// 하얀 로봇 머리 + 검은 화면 얼굴 (표정만 바뀜)
export function robot(face: Face = "idle") {
  const eye = "#62E6FF";
  let f = "";
  if (face === "happy") {
    f = `<path d="M33 51q6-8 12 0M55 51q6-8 12 0" stroke="${eye}" stroke-width="4.2" fill="none" stroke-linecap="round"/>
<path d="M44 59q6 6 12 0" stroke="${eye}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
<circle cx="31" cy="58" r="3.4" fill="#FF8FB1" opacity=".75"/><circle cx="69" cy="58" r="3.4" fill="#FF8FB1" opacity=".75"/>`;
  } else if (face === "sad") {
    f = `<path d="M33 51q5-5 11-4M67 51q-5-5-11-4" stroke="${eye}" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M44 62q6-5 12 0" stroke="${eye}" stroke-width="3.6" fill="none" stroke-linecap="round"/>
<path class="dc-tear" d="M36 54q-4 6 0 9q4-3 0-9z" fill="#7DD3FC"/><path class="dc-tear r" d="M64 54q-4 6 0 9q4-3 0-9z" fill="#7DD3FC"/>`;
  } else if (face === "unsure") {
    f = `<circle cx="39" cy="49" r="4.4" fill="${eye}"/><path d="M55 49h11" stroke="${eye}" stroke-width="4" stroke-linecap="round"/>
<path d="M42 60q3-3 6 0t6 0t6 0" stroke="${eye}" stroke-width="3.4" fill="none" stroke-linecap="round"/>
<text x="84" y="22" font-size="22" font-weight="800" fill="#2F6BFF" font-family="system-ui,sans-serif">?</text>`;
  } else {
    f = `<g class="dc-eyes"><ellipse cx="39" cy="49" rx="4.4" ry="5.2" fill="${eye}"/><ellipse cx="61" cy="49" rx="4.4" ry="5.2" fill="${eye}"/></g>
<path d="M44 58q6 5 12 0" stroke="${eye}" stroke-width="3.6" fill="none" stroke-linecap="round"/>`;
  }
  return `<svg class="dc-bot" viewBox="0 0 100 100" aria-hidden="true">
<line x1="50" y1="9" x2="50" y2="20" stroke="#B7C3DA" stroke-width="3.5" stroke-linecap="round"/><circle cx="50" cy="8" r="5.5" fill="#2F6BFF"/>
<rect x="9" y="40" width="9" height="20" rx="4.5" fill="#D6DFEE"/><rect x="82" y="40" width="9" height="20" rx="4.5" fill="#D6DFEE"/>
<rect x="15" y="19" width="70" height="62" rx="27" fill="#fff" stroke="#DCE4F2" stroke-width="2.5"/>
<rect x="23" y="31" width="54" height="40" rx="18" fill="#17203D"/>
${f}</svg>`;
}

const ICON_OUT = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_TEL = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
const ICON_CLIP = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_GO = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ss = {
  get(k: string) {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      sessionStorage.setItem(k, v);
    } catch {}
  },
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

function mount() {
  if (document.querySelector(".dc-launch")) return;
  const root = el("div", "dc");
  if (document.querySelector(".qm-hot")) root.classList.add("dc-up");

  const launch = el("button", "dc-launch", `<span class="dc-l-av">${robot()}</span><span class="dc-l-tx"><b>AI 챗봇</b><small>바로 물어보기</small></span><i class="dc-l-badge">AI</i>`) as HTMLButtonElement;
  launch.type = "button";
  launch.setAttribute("aria-label", "AI 챗봇 이용하기");
  launch.setAttribute("aria-expanded", "false");

  const tip = el("div", "dc-tip", `<span>궁금한 건 <b>AI 챗봇</b>에게 물어보세요!</span><button type="button" aria-label="닫기">×</button>`);

  const panel = el("section", "dc-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "다인 AI 챗봇");
  panel.hidden = true;
  panel.innerHTML = `
<header class="dc-hd">
  <span class="dc-av hd">${robot("happy")}</span>
  <div><b>다인 AI 챗봇</b><small>무엇을 도와드릴까요?</small></div>
  <button type="button" class="dc-x" aria-label="닫기"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>
</header>
<div class="dc-log" aria-live="polite"></div>
<form class="dc-in">
  <input type="text" placeholder="궁금한 내용을 입력하세요" aria-label="질문 입력" maxlength="200" autocomplete="off">
  <button type="button" class="dc-clip" aria-label="파일 올려서 확인하기" data-tip="간단하게 파일 확인해 드려요"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  <input type="file" class="dc-file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" hidden>
  <button type="button" class="dc-mic" aria-label="말로 물어보기" data-tip="말로 물어보기" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
  <button type="submit" aria-label="보내기"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M3.4 20.4l17.5-7.5a1 1 0 0 0 0-1.8L3.4 3.6a.7.7 0 0 0-1 .8L4 10.7l9 1.3-9 1.3-1.6 6.3a.7.7 0 0 0 1 .8z" fill="currentColor"/></svg></button>
</form>
<p class="dc-note">자동 응답입니다. 정확한 견적·일정은 사장님께 확인해 주세요.</p>`;

  root.append(panel, tip, launch);
  document.body.appendChild(root);

  const log = panel.querySelector(".dc-log") as HTMLDivElement;
  const form = panel.querySelector(".dc-in") as HTMLFormElement;
  const input = form.querySelector("input") as HTMLInputElement;
  let started = false;
  let busy = false;

  let lastPages = 0; // 마지막으로 확인한 PDF 쪽수 (중철 쪽수 확인용)
  // 다른 페이지로 넘어가도 대화가 이어지도록 이 탭(sessionStorage)에 저장
  const KEY = "dc-chat";
  const save = (isOpen = !panel.hidden) => {
    const c = log.cloneNode(true) as HTMLElement;
    c.querySelectorAll(".dc-typing").forEach((n) => n.remove());
    let html = c.innerHTML;
    if (html.length > 200000) html = "";
    ss.set(KEY, JSON.stringify({ html, open: isOpen, started, lastPages }));
  };
  const scroll = () => {
    log.scrollTop = log.scrollHeight;
    save();
  };

  function linkBtns(links: Link[]) {
    const wrap = el("div", "dc-acts");
    for (const l of links) {
      const tel = l.href.startsWith("tel:");
      const a = el("a", "dc-act", `${tel ? ICON_TEL : l.ext ? ICON_OUT : ICON_GO}<span>${esc(l.label)}</span>`) as HTMLAnchorElement;
      a.href = l.href;
      if (l.ext) {
        a.target = "_blank";
        a.rel = "noreferrer";
      }
      wrap.appendChild(a);
    }
    return wrap;
  }

  function chips(ids: string[], more = false) {
    const wrap = el("div", "dc-chips");
    for (const id of ids) {
      const it = byId(id);
      if (!it?.chip) continue;
      const b = el("button", "dc-chip") as HTMLButtonElement;
      b.type = "button";
      b.textContent = it.chip;
      b.dataset.id = id;
      wrap.appendChild(b);
    }
    if (more) {
      const b = el("button", "dc-chip ghost") as HTMLButtonElement;
      b.type = "button";
      b.textContent = "+ 더 보기";
      b.dataset.more = "1";
      wrap.appendChild(b);
    }
    return wrap;
  }

  function bot(text: string, face: Face, links?: Link[], next?: string[], more = false) {
    const row = el("div", "dc-row bot");
    row.appendChild(el("span", `dc-av ${face}`, robot(face)));
    const col = el("div", "dc-col");
    col.appendChild(el("div", "dc-msg", esc(text).replace(/\n/g, "<br>")));
    if (links?.length) col.appendChild(linkBtns(links));
    row.appendChild(col);
    log.appendChild(row);
    if (next?.length || more) log.appendChild(chips(next || [], more));
    scroll();
  }

  function user(text: string) {
    const row = el("div", "dc-row me");
    row.appendChild(el("div", "dc-msg", esc(text)));
    log.appendChild(row);
    scroll();
  }

  function answer(it: Intent | undefined, also: Intent[] = []) {
    if (!it) {
      bot(FALLBACK, "unsure", [L.kakao, L.tel]);
      return;
    }
    const next = [...also.map((a) => a.id), ...(it.next || [])].filter((id, i, a) => id !== it.id && a.indexOf(id) === i).slice(0, 3);
    bot(it.a, it.mood || "happy", it.links, next);
    if (it.id === "check") {
      const b = el("button", "dc-act dc-pick", `${ICON_CLIP}<span>파일 올리기</span>`) as HTMLButtonElement;
      b.type = "button";
      const acts = el("div", "dc-acts");
      acts.appendChild(b);
      const cols = log.querySelectorAll(".dc-row.bot .dc-col");
      (cols[cols.length - 1] as HTMLElement)?.appendChild(acts);
    }
  }

  // 파일 확인: 손님 기기 안에서만 열어 봄
  async function runCheck(file: File) {
    if (busy) return;
    busy = true;
    user(`📎 ${file.name}`);
    const typing = el("div", "dc-row bot dc-typing", `<span class="dc-av">${robot()}</span><div class="dc-msg"><i></i><i></i><i></i></div>`);
    log.appendChild(typing);
    scroll();
    let r;
    try {
      r = await checkFile(file);
    } catch {
      r = { ok: false, unsure: true, lines: ["파일을 확인하지 못했습니다."] };
    }
    typing.remove();
    const head = r.ok ? "파일을 확인했습니다. 큰 문제는 없어 보입니다." : "파일을 확인했습니다. 아래 내용을 확인해 주세요.";
    if (r.pages) lastPages = r.pages;
    bot(`${head}\n${r.lines.join("\n")}\n보내실 때는 같은 크기·같은 수량끼리 PDF 하나로 묶어 주세요.\n정확한 확인은 사장님께서 해 드립니다.`, r.ok ? "happy" : "unsure", [L.kakao]);
    busy = false;
  }
  const fileIn = form.querySelector(".dc-file") as HTMLInputElement;
  (form.querySelector(".dc-clip") as HTMLButtonElement).onclick = () => fileIn.click();
  fileIn.onchange = () => {
    const f = fileIn.files?.[0];
    fileIn.value = "";
    if (f) runCheck(f);
  };

  log.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest("button") as HTMLButtonElement | null;
    if (!t) return;
    if (t.classList.contains("dc-pick")) fileIn.click();
    else if (t.dataset.more) {
      const wrap = t.parentElement as HTMLElement;
      t.remove();
      wrap.after(chips(MORE_CHIPS));
      scroll();
    } else if (t.dataset.id) {
      const it = byId(t.dataset.id);
      if (it?.chip) ask(it.chip, it);
    }
  });
  function ask(text: string, it?: Intent) {
    if (busy) return;
    // 파일 확인 뒤 "중철로 할게요" → 쪽수가 모자랄 때만 알려줌
    if (!it && lastPages > 1 && /중철/.test(text) && !(lastPages >= 8 && lastPages % 4 === 0)) {
      const need = Math.max(8, Math.ceil(lastPages / 4) * 4);
      user(text);
      bot(`올려주신 파일은 ${lastPages}쪽이십니다. 중철은 8쪽 이상 4의 배수여야 하므로 ${need}쪽으로 맞춰 주셔야 합니다. (빈 쪽을 넣어 맞추시면 됩니다)`, "sad", [{ label: "중철제본 안내", href: "/saddle-stitch/" }]);
      return;
    }
    user(text);
    busy = true;
    const typing = el("div", "dc-row bot dc-typing", `<span class="dc-av">${robot()}</span><div class="dc-msg"><i></i><i></i><i></i></div>`);
    log.appendChild(typing);
    scroll();
    const r = it ? { best: it, also: [] as Intent[] } : findIntent(text);
    setTimeout(() => {
      typing.remove();
      answer(r.best, r.also);
      busy = false;
    }, reduce ? 0 : 500);
  }

  function open() {
    panel.hidden = false;
    root.classList.add("open");
    launch.setAttribute("aria-expanded", "true");
    tip.remove();
    ss.set("dc-tip", "1");
    if (!started) {
      started = true;
      bot(GREETING, "happy", undefined, START_CHIPS, true);
    }
    save(true);
    scroll();
    if (matchMedia("(min-width: 701px)").matches) setTimeout(() => input.focus(), 50);
  }
  function close() {
    panel.hidden = true;
    root.classList.remove("open");
    launch.setAttribute("aria-expanded", "false");
    save(false);
    launch.focus();
  }

  launch.onclick = () => (panel.hidden ? open() : close());
  (panel.querySelector(".dc-x") as HTMLButtonElement).onclick = close;
  tip.onclick = (e) => {
    if ((e.target as HTMLElement).tagName === "BUTTON") {
      tip.remove();
      ss.set("dc-tip", "1");
    } else open();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) close();
  });
  // 마이크: 말하면 글자로 바꿔 질문 (브라우저 음성 인식, 서버로 보내지 않음)
  const mic = form.querySelector(".dc-mic") as HTMLButtonElement;
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  const inApp = /NAVER|KAKAOTALK|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent);
  if (SR && !inApp) {
    mic.hidden = false;
    let rec: any = null;
    let heard = "";
    const stop = () => {
      mic.classList.remove("on");
      mic.setAttribute("aria-label", "말로 물어보기");
      input.placeholder = "궁금한 내용을 입력하세요";
    };
    mic.onclick = () => {
      if (rec) {
        rec.stop();
        return;
      }
      rec = new SR();
      rec.lang = "ko-KR";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      heard = "";
      rec.onresult = (ev: any) => {
        heard = Array.from(ev.results as ArrayLike<any>).map((r: any) => r[0].transcript).join("");
        input.value = heard;
      };
      rec.onerror = (ev: any) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") bot("마이크 사용이 막혀 있습니다. 브라우저에서 마이크를 허용하시거나 글로 적어 주세요.", "unsure");
        else if (ev.error === "no-speech") bot("잘 들리지 않았습니다. 다시 한번 말씀해 주세요.", "unsure");
      };
      rec.onend = () => {
        rec = null;
        stop();
        const v = heard.trim();
        if (v) {
          input.value = "";
          ask(v);
        }
      };
      try {
        rec.start();
        mic.classList.add("on");
        mic.setAttribute("aria-label", "듣는 중 · 누르면 멈춤");
        input.value = "";
        input.placeholder = "듣고 있습니다… 말씀해 주세요";
      } catch {
        rec = null;
        stop();
      }
    };
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    input.value = "";
    ask(v);
  };

  // 이전 페이지에서 하던 대화 복원
  try {
    const raw = ss.get(KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (d && d.started && d.html) {
      log.innerHTML = d.html;
      started = true;
      lastPages = d.lastPages || 0;
      log.querySelectorAll(".dc-typing").forEach((n) => n.remove());
      if (d.open) {
        panel.hidden = false;
        root.classList.add("open");
        launch.setAttribute("aria-expanded", "true");
        tip.remove();
        scroll();
      }
    }
  } catch {}

  if (ss.get("dc-tip")) tip.remove();
  else {
    setTimeout(() => tip.classList.add("show"), 2500);
    setTimeout(() => tip.classList.remove("show"), 11000);
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
else mount();

// 평일 영업시간(09:30~19:00, 한국 시간) 밖이면 머리글 칩을 '영업 종료'로
{
  const k = new Date(Date.now() + 9 * 3600e3);
  const d = k.getUTCDay();
  const m = k.getUTCHours() * 60 + k.getUTCMinutes();
  const hol = !!todayHoliday();
  if (!hol && d >= 1 && d <= 5 && (m < 9 * 60 + 30 || m >= 19 * 60)) document.documentElement.dataset.off = "1";
  // 평일 11시 이후: 당일 접수 마감 표시(머리글 칩·첫 화면 문구 색)
  if (!hol && d >= 1 && d <= 5 && m >= 11 * 60) document.documentElement.dataset.late = "1";
}

// 오늘 하루 주문 마감 (업무량 과다) — 날짜(한국 시간)가 CLOSED_DAYS에 있는 날만 켜지고, 다음 날 저절로 풀림
{
  const CLOSED_DAYS = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-13", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-22", "2026-12-23"];
  const REOPEN = "12월 24일(목) 09:30";
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  // 사장님 확인용: 주소 뒤에 ?preview=1 을 붙여 열면 그 브라우저에서만 덮개 없이 보임 (?preview=0 으로 끔). 손님에겐 계속 닫혀 있음
  let preview = false;
  try {
    if (/[?&]preview=0\b/.test(location.search)) sessionStorage.removeItem("dc-preview");
    else if (/[?&]preview=1\b/.test(location.search)) sessionStorage.setItem("dc-preview", "1");
    preview = sessionStorage.getItem("dc-preview") === "1";
  } catch { /* 무시 */ }
  if (preview && CLOSED_DAYS.includes(day)) {
    const tag = () => {
      const t = document.createElement("div");
      t.id = "cl-preview";
      t.textContent = "미리보기 · 손님에게는 홈페이지가 닫혀 있습니다";
      document.body.appendChild(t);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tag);
    else tag();
  }
  if (CLOSED_DAYS.includes(day) && !preview) {
    document.documentElement.dataset.closed = "1";
    const MSG = "업무량이 과다하여 주문·카톡·전화 접수가 어렵습니다. " + REOPEN + "부터 가능합니다. 죄송합니다.";
    const SUB = REOPEN + "부터 다시 주문·문의해 주세요. 이미 접수된 주문은 순서대로 정성껏 작업하고 있습니다.";
    const bar = () => {
      if (document.getElementById("cl-bar")) return;
      const b = document.createElement("div");
      b.id = "cl-bar";
      b.setAttribute("role", "status");
      b.innerHTML = `<b>오늘 주문 마감</b><span>${MSG}</span>`;
      document.body.prepend(b);
    };
    // 화면 전체 덮개 (닫을 수 없음, 뒤쪽 내용은 숨김·클릭 불가)
    const cover = () => {
      if (document.getElementById("cl-cover")) return;
      const el = document.createElement("div");
      el.id = "cl-cover";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-label", "홈페이지 잠시 폐쇄 안내");
      el.innerHTML = `<div class="cl-card"><img src="/assets/closed-bow-a.webp" alt="다인이와 준이가 꾸벅 인사하는 그림" width="640" height="480">
<span class="wk-tag">홈페이지 잠시 폐쇄</span><h1>오늘·내일은 홈페이지를 닫습니다</h1>
<ul><li>업무량이 과다하여 주문과 카톡·전화 접수가 어렵습니다.</li><li>이미 접수된 주문 작업을 먼저 마무리하고 있습니다.</li></ul>
<p class="cl-open"><b>${REOPEN}</b>부터 다시 이용하실 수 있습니다.</p>
<p class="cl-sorry">불편을 드려 진심으로 죄송합니다. 감사합니다.<br>다인인쇄소 드림</p></div>`;
      document.body.appendChild(el);
    };
    // 카톡·전화 링크 막기 (모든 연락 연결을 가로채 안내만 띄움)
    window.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest?.("a") as HTMLAnchorElement | null;
      const href = a?.getAttribute("href") || "";
      if (!a || !/kakao|^tel:|^mailto:|mail\.naver\.com/i.test(href + " " + (a.href || ""))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      let t = document.getElementById("cl-toast");
      if (!t) { t = document.createElement("div"); t.id = "cl-toast"; document.body.appendChild(t); }
      t.textContent = "지금은 카톡·전화 문의가 모두 마감되었습니다. " + REOPEN + "부터 가능합니다.";
      t.classList.add("on");
      setTimeout(() => t && t.classList.remove("on"), 3500);
    }, true);
    const go = () => { cover(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go);
    else go();
  }
}

// 무선제본만 잠시 멈춤 안내 띠 (날짜는 pause.ts, 지나면 저절로 사라짐). 머리글 바로 아래에 붙고 ×로 닫을 수 있음
if (perfectPaused()) {
  let shut = false;
  try { shut = sessionStorage.getItem("dc-pf-shut") === "1"; } catch { /* 무시 */ }
  const put = () => {
    if (shut || document.getElementById("pf-bar") || document.documentElement.dataset.closed) return;
    const b = document.createElement("div");
    b.id = "pf-bar";
    b.setAttribute("role", "status");
    b.innerHTML = `<b>무선제본 잠시 중단</b><span>${PF_BAR}</span><button type="button" aria-label="안내 닫기">×</button>`;
    document.body.appendChild(b);
    const place = () => {
      const h = document.querySelector(".hdr") as HTMLElement | null;
      b.style.top = (h ? Math.max(0, Math.round(h.getBoundingClientRect().bottom)) : 0) + "px";
    };
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    setTimeout(place, 600);
    b.querySelector("button")!.addEventListener("click", () => {
      b.remove();
      try { sessionStorage.setItem("dc-pf-shut", "1"); } catch { /* 무시 */ }
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", put);
  else put();
}

// 무선제본 안내 팝업 (평일, 처음 들어올 때 한 번. 날짜는 pause.ts — 지나면 저절로 안 뜸)
if (perfectPaused()) {
  const k = new Date(Date.now() + 9 * 3600e3);
  const wkd = k.getUTCDay();
  const day = k.toISOString().slice(0, 10);
  const KEYH = "dc-pf-hide";
  let skip = wkd === 0 || wkd === 6 || !!todayHoliday();
  try { if (localStorage.getItem(KEYH) === day || sessionStorage.getItem("dc-pf-pop") === "1") skip = true; } catch { /* 저장 불가면 그냥 보여줌 */ }
  if (!skip && !document.documentElement.dataset.closed) {
    const show = () => {
      if (document.getElementById("pf-pop") || document.getElementById("wk-pop")) return;
      const el = document.createElement("div");
      el.className = "wk-pop";
      el.id = "pf-pop";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-labelledby", "pf-t");
      el.innerHTML = `<div class="wk-box"><button class="wk-x" type="button" aria-label="닫기">×</button>
<img class="wk-img" src="/assets/pf-parts-b.webp" alt="다인이와 준이가 기계 부품 상자를 들고 꾸벅 인사하는 그림" width="640" height="480" onerror="this.remove()">
<div class="wk-body"><span class="wk-tag">무선제본 안내</span><h2 id="pf-t">무선제본은 지금 어렵습니다</h2>
<ul><li>무선제본(떡제본) 기계 부품이 오는 중입니다.</li><li>${PF_DAY}이 지나야 소량도 가능합니다.</li><li>스프링 · 중철 · 전단지 · 명함 등 다른 작업은 그대로 가능합니다.</li></ul>
<p>무선이 꼭 필요하시면 카카오톡으로 먼저 문의해 주세요. 주문서와 극소량 포폴에서도 무선은 잠시 선택할 수 없습니다.</p>
<div class="wk-act"><a href="${CONTACT.kakao}" target="_blank" rel="noopener">카톡으로 문의</a><button class="ok" type="button">확인했습니다</button></div>
<button class="wk-skip" type="button">오늘 하루 보지 않기</button></div></div>`;
      document.body.appendChild(el);
      const close = (hideToday: boolean) => {
        try {
          sessionStorage.setItem("dc-pf-pop", "1");
          if (hideToday) localStorage.setItem(KEYH, day);
        } catch { /* 무시 */ }
        el.remove();
        document.removeEventListener("keydown", esc);
      };
      const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
      document.addEventListener("keydown", esc);
      el.addEventListener("click", (e) => {
        const t = e.target as HTMLElement;
        if (t === el || t.closest(".wk-x") || t.closest(".ok") || t.closest(".wk-act a")) close(false);
        else if (t.closest(".wk-skip")) close(true);
      });
      el.classList.add("on");
      (el.querySelector(".ok") as HTMLElement).focus();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(show, 700));
    else setTimeout(show, 700);
  }
}

// 주말 휴무 안내창 (오늘 하루 보지 않기)
{
  const k = new Date(Date.now() + 9 * 3600e3);
  const d = k.getUTCDay();
  const day = k.toISOString().slice(0, 10);
  const KEYP = "dc-wk-hide";
  let hidden = false;
  try { hidden = localStorage.getItem(KEYP) === day; } catch { /* 저장 불가면 그냥 보여줌 */ }
  const holName = todayHoliday();
  if ((d === 0 || d === 6 || holName) && !hidden && !document.documentElement.dataset.closed) {
    const show = () => {
      if (document.getElementById("wk-pop")) return;
      const el = document.createElement("div");
      el.className = "wk-pop";
      el.id = "wk-pop";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-labelledby", "wk-t");
      el.innerHTML = `<div class="wk-box"><button class="wk-x" type="button" aria-label="닫기">×</button>
<img class="wk-img" src="/assets/closed-bow-a.webp" alt="다인이와 준이가 꾸벅 인사하는 그림" width="640" height="480">
<div class="wk-body"><span class="wk-tag">${holName ? "공휴일 휴무 안내 · " + holName : "주말 휴무 안내"}</span><h2 id="wk-t">오늘은 다인인쇄소 휴무일입니다</h2>
<ul><li>전화 연결에 어려움이 있을 수 있습니다.</li><li>${holName ? "휴무일" : "주말"}에는 보내 주신 데이터(파일) 확인이 어렵습니다.</li><li>${holName ? "다음 영업일" : "월요일"} 오전까지 받아야 하는 인쇄물은 어렵습니다.</li><li>${holName ? "휴일" : "주말"} 출근 시 출근비가 추가됩니다.</li><li>${holName ? "휴일" : "주말"} 작업은 미리 연락 주세요.</li></ul>
<p>주문과 파일은 지금 남겨 두셔도 괜찮습니다. 다만 확인과 작업은 평일 영업시간(09:30~19:00)에 순서대로 진행됩니다. 꼭 주말에 필요한 작업이라면 카카오톡으로 먼저 말씀해 주세요. 가능 여부와 주말 출근비를 확인해 안내해 드립니다.</p>
<div class="wk-act"><a href="${CONTACT.kakao}" target="_blank" rel="noopener">카톡으로 미리 연락</a><button class="ok" type="button">확인했습니다</button></div>
<button class="wk-skip" type="button">오늘 하루 보지 않기</button></div></div>`;
      document.body.appendChild(el);
      const close = (skip: boolean) => {
        if (skip) try { localStorage.setItem(KEYP, day); } catch { /* 무시 */ }
        el.remove();
        document.removeEventListener("keydown", esc);
      };
      const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
      document.addEventListener("keydown", esc);
      el.addEventListener("click", (e) => {
        const t = e.target as HTMLElement;
        if (t === el || t.closest(".wk-x") || t.closest(".ok")) close(false);
        else if (t.closest(".wk-skip")) close(true);
      });
      el.classList.add("on");
      (el.querySelector(".ok") as HTMLElement).focus();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(show, 600));
    else setTimeout(show, 600);
  }
}

// 주말(한국 시간)에는 화면의 전화번호를 유선(02-2271-0496)으로 바꿔 보여줌
{
  const wk = new Date(Date.now() + 9 * 3600e3).getUTCDay();
  if (wk === 0 || wk === 6 || todayHoliday()) {
    document.documentElement.dataset.wk = "1"; // 머리글 휴무 표시를 '오늘은 휴무일'로 바꿈(CSS)
    const FROM = CONTACT.phone;
    const TO = CONTACT.phoneWeekend;
    const swap = () => {
      document.querySelectorAll<HTMLAnchorElement>('a[href^="tel:"]').forEach((a) => {
        if (a.getAttribute("href") === `tel:${FROM.replace(/-/g, "")}`) a.setAttribute("href", `tel:${TO.replace(/-/g, "")}`);
      });
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue && n.nodeValue.includes(FROM)) n.nodeValue = n.nodeValue.split(FROM).join(TO);
    };
    let t = 0;
    const later = () => {
      clearTimeout(t);
      t = window.setTimeout(swap, 150);
    };
    window.addEventListener("load", () => window.setTimeout(swap, 1200));
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  }
}
