"use strict";

/* ------------------------------------------------------------ basics */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iPad = navigator.maxTouchPoints > 1 && /Mac|iPad/.test(navigator.platform);
const coarse = iPad || matchMedia("(pointer: coarse)").matches;
if (iPad) {
  document.body.classList.add("ipad");
  // Prevent Safari zooming on focus below 16px. iOS still allows pinch zoom.
  $('meta[name="viewport"]').content += ", maximum-scale=1";
}
const NAME_RE = /^[A-Za-z0-9_-]{1,40}$/;
const APP_TITLE = document.title;

const svg = (d, extra = "") => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  chevronR: svg('<path d="M9.5 6l6 6-6 6"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  refresh: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  more: svg('<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
  clip: svg('<path d="M20.5 11.2l-8.3 8.3a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>'),
  send: svg('<path d="M12 19V5.5M6 11l6-6 6 6"/>', 'stroke-width="2.2"'),
  moon: svg('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
  monitor: svg('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3M8 20h8"/>'),
  terminal: svg('<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M7.5 10l3 2.5-3 2.5M13 15.5h4"/>'),
  sparkle: svg('<path d="M12 3.5l1.7 5.2 5.3 1.8-5.3 1.8L12 17.5l-1.7-5.2L5 10.5l5.3-1.8z" fill="currentColor" stroke="none"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="currentColor" stroke="none"/>'),
  fontDown: svg('<path d="M3.5 18l4-11 4 11M5 14h5"/><path d="M15 12.5h6"/>'),
  fontUp: svg('<path d="M3.5 18l4-11 4 11M5 14h5"/><path d="M15 12.5h6M18 9.5v6"/>'),
  trash: svg('<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l.8 11.2A2 2 0 0 0 9.3 20h5.4a2 2 0 0 0 2-1.8L17.5 7M9 7V4.5h6V7"/>'),
  open: svg('<path d="M14 4.5h5.5V10M19.5 4.5L11 13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18"/>'),
  text: svg('<path d="M4.5 6h15M4.5 10h15M4.5 14h10M4.5 18h7"/>'),
  copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'),
  chart: svg('<path d="M5 20v-7M12 20V4M19 20V9" stroke-width="3"/>'),
  check: svg('<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M8 12.3l2.7 2.7L16 9.7" stroke="#1b1c1e" stroke-width="2"/>'),
  upload: svg('<path d="M12 15.5V4.5M7 9l5-5 5 5"/><path d="M4.5 15v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"/>'),
  chat: svg('<path d="M20 12a7.5 7.5 0 0 1-11 6.6L4.5 20l1.4-4.2A7.5 7.5 0 1 1 20 12z"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  folder: svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
  accounts: svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>'),
  settings: svg('<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>'),
  file: svg('<path d="M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z"/><path d="M13.5 3.5V9H19"/>'),
  image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4.5-8.5 8.5"/>'),
  android: svg('<path d="M5.5 16.5v-4a6.5 6.5 0 0 1 13 0v4z"/><path d="M8 7.5L6.5 5M16 7.5L17.5 5"/><circle cx="9.5" cy="12.5" r=".9" fill="currentColor" stroke="none"/><circle cx="14.5" cy="12.5" r=".9" fill="currentColor" stroke="none"/>'),
  edit: svg('<path d="M14.5 5.5l4 4M4.5 19.5l1-4.5L16 4.5a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2L9 18.5z"/>'),
  popout: svg('<path d="M13.5 4.5h6v6M19.5 4.5l-8 8M17.5 13.5v5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1h5"/>'),
  close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  alert: svg('<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M12 7.5v5.5M12 16.2v.3" stroke="#1b1c1e" stroke-width="2.2"/>'),
  // agent marks (monochrome, brand-like): Claude spark, OpenAI-style knot, Gemini star, shell prompt
  claude: svg('<path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21M5.6 5.6l4.6 4.6M13.8 13.8l4.6 4.6M18.4 5.6l-4.6 4.6M10.2 13.8l-4.6 4.6"/>', 'stroke-width="2.4"'),
  codex: svg('<ellipse cx="12" cy="12" rx="8.5" ry="3.6"/><ellipse cx="12" cy="12" rx="8.5" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="8.5" ry="3.6" transform="rotate(120 12 12)"/>'),
  gemini: svg('<path d="M12 2.5C12.6 7.6 16.4 11.4 21.5 12 16.4 12.6 12.6 16.4 12 21.5 11.4 16.4 7.6 12.6 2.5 12 7.6 11.4 11.4 7.6 12 2.5z" fill="currentColor" stroke="none"/>'),
  debate: svg('<path d="M15 11a2 2 0 0 1-2 2H7l-4 3V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2zM18 8h1a2 2 0 0 1 2 2v11l-4-3h-6a2 2 0 0 1-2-2"/>'),
  shell: svg('<path d="M4.5 7l5 5-5 5M12 17.5h7.5"/>', 'stroke-width="2.2"'),
};
const AGENT_NAMES = { claude: "Claude", codex: "Codex", gemini: "Gemini", shell: t("Shell") };
const agentIcon = (a) => AGENT_NAMES[a] ? `<span class="agent-ic" role="img" aria-label="${AGENT_NAMES[a]}" title="${AGENT_NAMES[a]}">${I[a]}</span>` : "";
const WIN_GROUP = "Windows PC"; // the Windows PC's `wm` sessions and past conversations, whatever their folder
const winBadge = (x) => (x?.host ? '<span class="badge neutral">Windows</span>' : "");
const profileName = (x) => x?.profile
  ? state.profiles?.find((p) => p.id === x.profile)?.label || x.profileLabel || ""
  : x?.profileLabel || "";
const profileBadge = (x) => {
  const label = profileName(x);
  return label ? `<span class="badge neutral profile-badge" title="${t("Account: {label}", { label: esc(label) })}">${esc(label)}</span>` : "";
};
const conversationKey = (x) => JSON.stringify([x.agent, x.id, x.profile || "", x.host || "", ...(x.pc ? [x.pc] : [])]);
// native Windows app: the Linux Domus's sessions and folders carry this prefix in the page; /api/linux proxies to it
const LX = "linux:";
const onLinux = (k) => typeof k === "string" && k.startsWith(LX);
const bare = (k) => (onLinux(k) ? k.slice(LX.length) : k);
const pcApi = (pc, path) => (pc ? "/api/linux" + path.slice(4) : path);
let linuxServer = "";
const conversationScope = (x) => new URLSearchParams({ profile: x.profile || "", host: x.host || "" });
// "" = the CLI's default (no flag). Keep in step with MODELS in server.py.
const MODELS = { claude: ["opus", "fable", "sonnet", "haiku"], codex: ["gpt-6.2-sol", "gpt-6.3-astra", "gpt-6.2-astra"], gemini: ["gemini-4-neon", "gemini-4-carbon", "gemini-helium", "gemini-4-hydrogen"] };
// "" = no flag. Claude and agy: --effort X; Codex: -c model_reasoning_effort=X. Keep in step with EFFORTS in server.py.
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const OPT_NAMES = { model: t("model"), effort: t("effort") };
// a running pane's select: Claude's model has a real "Default"; otherwise "" is only a placeholder for "not recorded"
const paneOptions = (agent, kind) => ["", ...(kind === "model" ? MODELS[agent] : EFFORTS)].map((v) => {
  const dflt = kind === "model" && agent === "claude";
  return `<option value="${esc(v)}"${v || dflt ? "" : " disabled"}>${v ? esc(v) : dflt ? t("Default") : OPT_NAMES[kind]}</option>`;
}).join("");
const subModel = (b) => [b.model, b.effort].filter(Boolean).join(" · ");

function setIcon(sel, icon) { $(sel).innerHTML = icon; }
setIcon("#btn-refresh", I.refresh);
setIcon("#btn-files", I.folder);
setIcon("#btn-setup", I.settings);
setIcon("#btn-accounts", I.accounts);
setIcon("#desk-accounts", I.accounts);
setIcon("#account-close", I.close);
setIcon("#btn-files-back", I.back);
setIcon("#btn-files-refresh", I.refresh);
setIcon("#btn-files-upload", I.upload);
setIcon("#btn-back", I.back);
setIcon("#btn-font-down", I.fontDown);
setIcon("#reader-bottom", I.down);
setIcon("#btn-font-up", I.fontUp);
setIcon("#btn-term-more", I.more);
setIcon("#token-close", I.close);
setIcon("#btn-attach", I.clip);
setIcon("#btn-send", I.send);
$("#btn-new").innerHTML = I.plus + `<span>${t("New session")}</span>`;

const state = {
  sessions: [],
  accounts: null,
  profiles: null,
  current: null,
  fromHome: false,
  fontSize: Math.min(20, Math.max(9, +localStorage.getItem("fontSize") || (coarse ? 12 : 14))),
  pendingShare: null,
  view: ["term", "reader", "chat"].includes(localStorage.getItem("view")) ? localStorage.getItem("view") : "term",
  reader: false,
};

async function api(path, opts = {}) {
  path = path.replace(/^\/api\/sessions\/linux%3A/, "/api/linux/sessions/");
  const headers = opts.body && !(opts.body instanceof FormData) ? { "Content-Type": "application/json" } : {};
  const res = await fetch(path, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const detail = data?.detail;
    const message = Array.isArray(detail) ? detail.map((issue) => issue.msg).filter(Boolean).map(tError).join(" ") : tError(detail);
    const err = new Error(message || `${res.status} ${res.statusText}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function ago(ts) {
  const s = Date.now() / 1000 - ts;
  if (s < 60) return t("just now");
  if (s < 3600) return t("{n}m ago", { n: Math.floor(s / 60) });
  if (s < 86400) return t("{n}h ago", { n: Math.floor(s / 3600) });
  return t("{n}d ago", { n: Math.floor(s / 86400) });
}

function buzz() { if (navigator.vibrate) navigator.vibrate(8); }

/* keep layout matched to the visible viewport (soft keyboard) */
function setAppHeight() {
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  if (iPad) {
    if (Math.abs((window.visualViewport?.scale || 1) - 1) > 0.01) return; // pinch-zoomed: the height says nothing about the keyboard
    document.body.classList.toggle("kb", window.innerHeight - h > 150);
  }
  document.documentElement.style.setProperty("--app-h", `${Math.round(h)}px`);
  window.scrollTo(0, 0);
}
(window.visualViewport || window).addEventListener("resize", setAppHeight);
if (iPad) window.visualViewport?.addEventListener("scroll", setAppHeight);
setAppHeight();

/* ------------------------------------------------------------ toast */
// Keep the live region inside the top modal, including when a nested dialog closes.
const toastLayer = new MutationObserver(() => {
  const host = $("dialog[open]:focus-within") || $("dialog[open]") || document.body;
  host.append($("#toast"));
});
for (const dialog of document.querySelectorAll("dialog")) toastLayer.observe(dialog, { attributeFilter: ["open"] });
let toastTimer;
function toast(msg, kind = "normal", ms = 2600) {
  const el = $("#toast");
  el.className = kind;
  el.innerHTML = (kind === "positive" ? I.check : kind === "negative" || kind === "cautionary" ? I.alert : "") + "<span></span>";
  $("span", el).textContent = msg;
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

/* ------------------------------------------------------------ sheets */
let openSheetEl = null;
function openSheet(el) {
  closeSheet(true);
  openSheetEl = el;
  el.style.transform = "";
  $("#scrim").classList.add("open");
  // closed again before this frame: adding the class then left the sheet on screen with nothing to close it
  requestAnimationFrame(() => { if (openSheetEl === el) el.classList.add("open"); });
}
function closeSheet(instant) {
  if (!openSheetEl) return;
  const el = openSheetEl;
  openSheetEl = null;
  el.classList.remove("open");
  el.style.transform = "";
  $("#scrim").classList.remove("open");
  if (instant) el.style.transition = "none", requestAnimationFrame(() => (el.style.transition = ""));
}
$("#scrim").addEventListener("click", () => closeSheet());
document.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openSheetEl && !$("dialog[open]")) closeSheet(); });

// drag the handle / header down to dismiss
document.querySelectorAll(".sheet").forEach((sheet) => {
  let y0 = null, dy = 0;
  const start = (e) => { y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = "none"; };
  const move = (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  };
  const end = () => {
    if (y0 === null) return;
    y0 = null;
    sheet.style.transition = "";
    if (dy > 90) closeSheet(); else sheet.style.transform = "";
  };
  for (const part of sheet.querySelectorAll(".handle, .sheet-head")) {
    part.addEventListener("touchstart", start, { passive: true });
    part.addEventListener("touchmove", move, { passive: true });
    part.addEventListener("touchend", end);
  }
});

/** Generic menu / confirm sheet. items: [{icon,label,negative,onClick}], actions: [{label,cls,onClick}] */
function menu({ title, desc = "", items = [], actions = [], bodyHTML = "" }) {
  $("#menu-title").textContent = title;
  $("#menu-desc").textContent = desc;
  $("#menu-desc").hidden = !desc;
  const body = $("#menu-body");
  body.onclick = null;
  body.innerHTML = bodyHTML;
  items.forEach((it) => {
    const b = document.createElement("button");
    b.className = "cell pressable" + (it.negative ? " negative" : "");
    if (it.dialog) b.setAttribute("aria-haspopup", "dialog");
    b.innerHTML = `<div class="lead">${it.icon || ""}</div><div class="body"><div class="label"><span></span></div>${it.desc ? '<div class="desc"></div>' : ""}</div>`;
    $(".label span", b).textContent = it.label;
    if (it.desc) $(".desc", b).textContent = it.desc;
    b.addEventListener("click", () => { closeSheet(true); it.onClick(); });
    body.appendChild(b);
  });
  const act = $("#menu-actions");
  act.innerHTML = "";
  act.hidden = !actions.length;
  actions.forEach((a) => {
    const b = document.createElement("button");
    b.className = `btn lg ${a.cls || "outlined assistive"}`;
    b.textContent = a.label;
    b.addEventListener("click", () => (a.onClick ? a.onClick(b) : closeSheet()));
    act.appendChild(b);
  });
  openSheet($("#sheet-menu"));
}

/* ------------------------------------------------------------ first-run setup */
const SETUP_KEY = "setupDismissed";
const SETUP_SETTINGS = ["desk", "deskFolders", "deskPcs", "deskOrder", "sideW", "fontSize", "view", "theme", "winNotify", "englishFb"];
const onWindows = /Windows/i.test(navigator.userAgent);
let windowsLocal = false;
function showWindowsTools() {
  if (windowsLocal) return;
  windowsLocal = true;
  $("#pick-folder").hidden = false;
  $("#setup-ssh-title").parentElement.hidden = true;
  renderShareHost();
  $("#setup-intro").textContent = t("Choose a folder on this PC and start PowerShell or an installed agent. Keep the Domus window open while you work.");
  $("#setup-agents-title").nextElementSibling.textContent = t("Install and sign in to Claude Code, Codex or Antigravity (agy) on this PC. Restart Domus after installing a CLI.");
  setupStart.textContent = t("New PowerShell session");
  AGENT_HINT.shell = t("Run PowerShell in this folder.");
  renderLinuxServer();
  checkUpdate();
  setInterval(checkUpdate, 6 * 3600e3);
}

// native Windows only: a newer GitHub release shows a notice until Later skips that version ("updateSkip")
async function checkUpdate() {
  let u;
  try { u = await api("/api/update"); } catch { return; }
  const show = !!u.latest && localStorage.getItem("updateSkip") !== u.latest;
  for (const el of document.querySelectorAll(".update-note")) {
    el.hidden = !show;
    if (!show) continue;
    el.innerHTML = `<span class="t-label1">${t("Domus v{version} is available", { version: esc(u.latest) })}</span><span class="update-acts">` +
      `<a class="btn sm solid primary" href="${esc(u.url)}" target="_blank" rel="noopener">${t("Download")}</a>` +
      `<button type="button" class="btn sm outlined assistive">${t("Later")}</button></span>`;
    el.querySelector("button").onclick = () => {
      localStorage.setItem("updateSkip", u.latest);
      for (const n of document.querySelectorAll(".update-note")) n.hidden = true;
    };
  }
}

const SETUP_TOOLS = ["tmux", "claude", "codex", "agy", "cswap", "ssh"];
const setupDialog = $("#setup-dialog");
const setupStatus = $("#setup-status");
const setupTools = $("#setup-tools");
const setupStart = $("#setup-start");
let offerSetup = false;
let setupCheck;

const rewriteSelect = $("#rewrite-provider");
const rewriteKey = "domusRewriteProvider";
const rewriteNames = { claude: "Claude", codex: "Codex", gemini: "Gemini" };
function rewriteProvider() {
  const value = localStorage.getItem(rewriteKey);
  return Object.hasOwn(rewriteNames, value) ? value : "";
}
function syncRewriteSettings() {
  const provider = rewriteProvider();
  rewriteSelect.value = provider;
  for (const s of [M, ...desk.panes.map(p => p.s)]) {
    s.showRewrite();
    if (!s.pasting && s.prompts.some(item => item.provider && item.provider !== provider)) {
      s.restorePrompts();
      s.setStatus(null);
    }
  }
}
$("#setup-idle").addEventListener("change", (e) => {
  api("/api/idle", { method: "POST", body: JSON.stringify({ days: +e.target.value }) }).catch((err) => toast(err.message, "negative"));
});
rewriteSelect.addEventListener("change", () => {
  localStorage.setItem(rewriteKey, rewriteSelect.value);
  syncRewriteSettings();
});
window.addEventListener("storage", e => { if (e.key === rewriteKey) syncRewriteSettings(); });

async function loadRewriteProviders(signal) {
  rewriteSelect.value = rewriteProvider();
  const options = [...rewriteSelect.options].slice(1);
  for (const option of options) option.disabled = true;
  try {
    const { providers } = await api("/api/coach", { signal });
    if (signal.aborted) return;
    for (const option of options) {
      option.disabled = !providers?.[option.value];
      const off = t(" · unavailable");
      option.textContent = option.textContent.replace(off, "") + (option.disabled ? off : "");
    }
  } catch { /* Keep Off available even when the host cannot be reached. */ }
}

async function openSetup() {
  if (setupDialog.open) return;
  offerSetup = false;
  setupCheck?.abort();
  setupCheck = new AbortController();
  const { signal } = setupCheck;
  setupDialog.showModal();
  $(".setup-body", setupDialog).scrollTop = 0;
  loadRewriteProviders(signal);
  setupStatus.textContent = t("Checking for tools…");
  setupTools.replaceChildren();
  setupStart.disabled = true;
  try {
    const { tools, windowsLocal: local } = await api("/api/setup", { signal });
    if (local) showWindowsTools();
    if (!SETUP_TOOLS.every((name) => typeof tools?.[name] === "boolean")) throw new Error(t("Tool status unavailable"));
    if (signal.aborted) return;
    const names = windowsLocal ? ["PowerShell", "claude", "codex", "agy"] : SETUP_TOOLS;
    setupTools.innerHTML = names.map((name) => {
      const found = name === "PowerShell" || tools[name];
      const required = name === "tmux";
      const status = found ? t("Detected") : required ? t("Required") : t("Not detected");
      const style = found ? "positive" : required ? "cautionary" : "neutral";
      return `<li><code>${name}</code><span class="badge ${style}">${status}</span></li>`;
    }).join("");
    setupStatus.textContent = windowsLocal ? t("Local Windows sessions use ConPTY.") : tools.tmux ? t("tmux is available for shell sessions.") : t("Install tmux on the session host, then reopen Settings to check again.");
    setupStart.disabled = !windowsLocal && !tools.tmux;
  } catch {
    if (signal.aborted) return;
    setupStatus.textContent = t("Tool status is unavailable. Reopen Settings to check again.");
    setupStart.disabled = false;
  }
}

setIcon("#setup-close", I.close);
$("#desk-setup").insertAdjacentHTML("beforeend", I.chevronR);
for (const button of [$("#btn-setup"), $("#desk-setup")]) button.addEventListener("click", openSetup);
for (const button of [$("#setup-close"), $("#setup-dismiss")]) button.addEventListener("click", () => setupDialog.close());
setupDialog.addEventListener("close", () => localStorage.setItem(SETUP_KEY, "1"));
setupStart.addEventListener("click", () => {
  setupDialog.close();
  openNewSession(null, "shell");
  requestAnimationFrame(() => { if (openSheetEl === $("#sheet-new")) form.dir.focus(); });
});

/* ------------------------------------------------------------ home */
async function loadSessions() {
  try {
    const { sessions, windowsLocal: local, projectNames = {}, linuxServer: lx = "", linuxState = null, home = "", shareHost: autoShare = "", coach: sharedCoach, web, idleDays } = await api("/api/sessions");
    // shortcut: the Windows app has no row for its Linux server's setting; add /api/linux/idle when that is wanted
    $("#setup-idle-row").hidden = idleDays === undefined;
    if (idleDays !== undefined && document.activeElement !== $("#setup-idle")) $("#setup-idle").value = idleDays;
    state.web ??= web;
    state.stale = web !== state.web;
    if (!local) syncCoach(sharedCoach);
    if (local) showWindowsTools();
    state.linuxState = linuxState;
    state.shareHost = autoShare;
    if (lx !== linuxServer) { linuxServer = lx; if (lx) { loadHistory(); loadUsage(); } }
    syncPcsHost();
    state.home = home;
    let remote = [], names = {};
    if (lx) {
      try {
        const r = await api("/api/linux/sessions");
        // the Linux server's `wm` sessions are this PC's own windows
        remote = r.sessions.filter((s) => !s.host).map((s) => ({ ...s, name: LX + s.name, pc: "linux" }));
        names = Object.fromEntries(Object.entries(r.projectNames || {}).map(([k, v]) => [LX + k, v]));
        state.linuxOffline = "";
        state.linuxShare = r.shareHost || "";
        syncCoach(r.coach);
      } catch (err) {
        state.linuxOffline = err.message;
        remote = state.sessions.filter((s) => s.pc); // keep panes on Linux sessions while it's unreachable
        names = Object.fromEntries(Object.entries(state.projectNames || {}).filter(([k]) => onLinux(k)));
      }
    }
    renderLinuxServer();
    renderShareHost();
    state.projectNames = { ...projectNames, ...names };
    state.sessions = [...sessions, ...remote];
    const folded = foldedDebates();
    const kept = folded.filter(key => (onLinux(key) && state.linuxOffline) ||
      state.sessions.some(s => s.debate && debateKey(s) === key));
    if (kept.length !== folded.length) localStorage.setItem("deskDebates", JSON.stringify(kept));
    for (const s of openSessions()) s.showRewrite();
    if (!desk.on) markSeen();
    if (desk.built) {
      const live = new Set(state.sessions.map((s) => s.name));
      let changed = false;
      for (const p of desk.panes) {
        const count = p.stack.length;
        p.stack = p.stack.filter((entry) => !entry.name || live.has(entry.name));
        if (count !== p.stack.length) changed = true;
      }
      if (changed) saveLayout();
    }
    renderDesk();
    updateTermSubtitle();
    if (offerSetup) {
      offerSetup = false;
      if (!sessions.length && (desk.on || homeOn()) && !openSheetEl && !$("dialog[open]") && $("#sub-view").hidden) openSetup();
    }
  } catch (err) {
    state.homeHTML = "";
    $("#sessions").innerHTML = `<div class="empty"><div class="t-headline2">${t("Can't reach the server")}</div><div class="t-body2"></div></div>`;
    $("#sessions .t-body2").textContent = err.message;
  }
}

// The phone app keeps its page open for days, so without this it would never get an update.
// Only from an idle home screen: a reload anywhere else would lose what is open.
function reloadIfStale() {
  if (state.stale && homeOn() && !openSheetEl && !state.pendingShare && !$("dialog[open], .inline-edit") && $("#sub-view").hidden) location.reload();
}

const STATUS = {
  running: `<span class="badge running"><i></i>${t("Running")}</span>`,
  done: `<span class="badge positive">${t("Done")}</span>`,
  waiting: `<span class="badge cautionary">${t("Needs approval")}</span>`,
  idle: `<span class="badge neutral">${t("Stopped")}</span>`,
};
const statusBadge = (st) => (st && STATUS[st.state]) || "";

function compactTokens(n) {
  if (n < 1000) return String(n);
  const [unit, suffix] = n >= 999500000 ? [1e9, "B"] : n >= 999500 ? [1e6, "M"] : [1e3, "k"];
  const scale = n >= 100 * unit ? 1 : 10;
  return Math.round(n * scale / unit) / scale + suffix;
}

const exactTokens = new Intl.NumberFormat("en-US");
function tokenDetails(tokens) {
  if (!tokens) return "";
  return t("Tokens used in this conversation: {n}", { n: exactTokens.format(tokens.total) }) +
    "\n" + t("Last request size (context in use): {n}", { n: exactTokens.format(tokens.context) }) +
    (tokens.window ? "\n" + t("Context window: {n}", { n: exactTokens.format(tokens.window) }) : "");
}

// Prompt cache, shown while typing: once it has expired, the next message sends the whole conversation again.
// Claude logs the lifetime. Codex and agy don't, so theirs is a guess from past gaps: warm within 1 h, cold after 3 h.
function renderCache(el, tokens) {
  const now = Date.now() / 1000;
  const left = tokens?.cacheUntil ? tokens.cacheUntil - now : null;
  const idle = left === null && tokens?.lastAt ? now - tokens.lastAt : null;
  const cold = left !== null ? left <= 0 : idle !== null && idle >= 3 * 3600;
  const n = cold && compactTokens(tokens.context);
  el.textContent = cold ? (left === null ? t("Cache likely cold · this message re-reads {n} tokens", { n }) : t("Cache cold · this message re-reads {n} tokens", { n }))
    : left !== null ? t("Cache warm · {n} min left", { n: Math.ceil(left / 60) })
    : idle !== null && idle < 3600 ? t("Cache likely warm") : "";
  el.classList.toggle("cold", cold);
}
function renderTokens(el, tokens, short = false) {
  const title = tokenDetails(tokens);
  if (el.title === title) return;
  el.title = title;
  el.textContent = tokens ? compactTokens(tokens.total) : "";
  if (!tokens || short) return;
  const ctx = document.createElement("span");
  ctx.textContent = t("ctx {n}", { n: compactTokens(tokens.context) + (tokens.window ? "/" + compactTokens(tokens.window) : "") });
  if (tokens.window && tokens.context >= tokens.window * 0.8) ctx.className = "hot";
  el.append(t(" tok · "), ctx);
}

/* ------------------------------------------------------------ session token report */
const tokenDialog = $("#token-dialog");
const tokenKinds = [
  ["new", t("New input")], ["cache_read", t("Cache read")], ["cache_write", t("Cache write")], ["output", t("Output")],
];
const tokenDate = new Intl.DateTimeFormat(LOCALE, {
  month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function tokenTime(ts) {
  const date = new Date(ts);
  if (!ts || isNaN(date.getTime())) return "<time>—</time>";
  return `<time datetime="${date.toISOString()}" title="${esc(date.toLocaleString(LOCALE))}">${tokenDate.format(date)}</time>`;
}

function tokenCount(n) {
  return n == null ? "—" : `<span title="${exactTokens.format(n)}">${compactTokens(n)}</span>`;
}

const requestCount = (n, format) => n === 1 ? t("{n} request", { n: format(n) }) : t("{n} requests", { n: format(n) });

function renderTokenAgent(agent) {
  $("#token-agent").innerHTML = agentIcon(agent) + esc(AGENT_NAMES[agent] || agent);
}

// Thinking is already included in output, so only the four additive kinds make up the bar.
function tokenBar(counts) {
  return tokenKinds.map(([key, label]) =>
    `<i data-kind="${key}" style="flex-grow:${counts[key]}" title="${label}: ${exactTokens.format(counts[key])}"></i>`).join("");
}

function tokenBreakdown(counts, total, thinkingKnown) {
  return [...tokenKinds, ["thinking", t("Thinking")]].map(([key, label]) => {
    const n = key === "thinking" && !thinkingKnown ? null : counts[key];
    const pct = total && n != null ? n * 100 / total : null;
    const share = pct == null ? "—" : pct > 0 && pct < 0.1 ? "&lt;0.1%" : Math.round(pct * 10) / 10 + "%";
    return `<div data-kind="${key}"><span>${label}</span><b>${tokenCount(n)}</b><span>${share}</span></div>`;
  }).join("");
}

function renderTokenSummary(report) {
  const { agent, total, totals, cacheHit, compactions, turns } = report;
  renderTokenAgent(agent);
  $("#token-total").innerHTML = tokenCount(total);
  $("#token-hit").textContent = cacheHit == null ? "—" : cacheHit + "%";
  $("#token-requests").innerHTML = tokenCount(totals.requests);
  $("#token-breakdown .token-bar").innerHTML = tokenBar(totals);
  $("#token-breakdown .token-kinds").innerHTML = tokenBreakdown(totals, total, report.thinkingKnown);
  $("#compaction-count").textContent = compactions.length;
  $("#no-compactions").hidden = !!compactions.length;
  $(".token-compactions").innerHTML = compactions.slice().reverse().map(c => {
    const trigger = { auto: t("Auto"), manual: t("Manual") }[c.trigger] || "—";
    return `<div>${tokenTime(c.ts)}<span class="badge neutral">${trigger}</span>
      <b>${tokenCount(c.before)} → ${tokenCount(c.after)}</b></div>`;
  }).join("");
  $("#turn-count").textContent = turns.length;
  $("#no-turns").hidden = !!turns.length;
}

function renderTokenTurn(row, turn, report) {
  const total = turn.new + turn.cache_read + turn.cache_write + turn.output;
  const prompt = esc(turn.prompt || t("No prompt recorded"));
  const limit = report.window ? " / " + tokenCount(report.window) : "";
  $("summary", row).innerHTML = `<span class="token-prompt" title="${prompt}">${prompt}</span>
    ${tokenTime(turn.ts)}<b>${tokenCount(total)}</b>
    <span class="token-bar" aria-hidden="true">${tokenBar(turn)}</span>${I.chevronR}`;
  $(".token-turn-info", row).innerHTML = `
    <div class="token-kinds">${tokenBreakdown(turn, total, report.thinkingKnown)}</div>
    <div class="t-caption1">${requestCount(turn.requests, tokenCount)} · ${t("Peak context {n}", { n: tokenCount(turn.peak) + limit })}</div>`;
}

function sessionQuota({agent, agents}) {
  const {weekUsed, fiveUsed, share} = agents[agent];
  const parts = [];
  const estimate = n => parts.length ? usagePoints(n) : t("≈{points}", {points: usagePoints(n)});
  if (weekUsed != null) parts.push(t("{points} of weekly quota", {points: estimate(weekUsed)}));
  if (fiveUsed != null) parts.push(t("{points} of 5-hour quota", {points: estimate(fiveUsed)}));
  if (share != null) parts.push(t("{percent} of {agent} tokens in this window", {
    percent: share.toLocaleString(LOCALE, {style:"percent", maximumFractionDigits:2}),
    agent: AGENT_NAMES[agent] || agent,
  }));
  return parts.map(part => `<span>${esc(part)}</span>`).join(" · ");
}

function bindSessionUsage(name, signal) {
  const plot = bindUsagePlot(tokenDialog, signal), quota = $("#token-quota");
  let request;
  function reset() {
    quota.textContent = "";
    plot.clear(t("Loading usage…"));
  }
  const selectedWindow = bindUsageWindow($("#token-window"), "sessionUsageWindow", signal, () => {
    request?.abort();
    reset();
    refresh();
  });
  signal.addEventListener("abort", () => request?.abort());
  reset();

  async function refresh() {
    if (request && !request.signal.aborted) return;
    const current = request = new AbortController();
    try {
      const next = await api(`/api/sessions/${encodeURIComponent(name)}/usage?window=${selectedWindow()}`, {signal:current.signal});
      if (current.signal.aborted || !tokenDialog.open) return;
      if (!next?.agents?.[next.agent]) throw new Error(t("Usage unavailable"));
      quota.innerHTML = sessionQuota(next);
      plot.update(next, true);
    } catch (err) {
      if (current.signal.aborted) return;
      quota.textContent = "";
      plot.clear(err.message);
    } finally {
      if (current === request) request = null;
    }
  }
  return refresh;
}

function openTokenReport(name) {
  const list = $("#token-turns"), more = $("#token-more"), status = $("#token-status");
  const controller = new AbortController();
  const refreshUsage = bindSessionUsage(name, controller.signal);
  const pageSize = 50;
  let timer, report, first;
  $("#token-session").textContent = bare(name);
  renderTokenAgent(agentOf(sessionInfo(name)));
  $("#token-content").hidden = true;
  status.textContent = t("Loading token report…");
  tokenDialog.showModal();
  $("#token-body").scrollTop = 0;

  function showTurns(next) {
    // Logs grow in chronological order. Keep the oldest visible index and reuse details
    // nodes so new turns can arrive above the reader without closing or moving the open turn.
    const turns = next.turns;
    if (!report || turns.length < report.turns.length) {
      list.replaceChildren();
      first = Math.max(0, turns.length - pageSize);
    }
    for (let i = turns.length - 1; i >= first; i--) {
      let row = list.children[turns.length - 1 - i];
      if (!row || +row.dataset.index !== i) {
        const detail = document.createElement("details");
        detail.dataset.index = i;
        detail.innerHTML = '<summary></summary><div class="token-turn-info"></div>';
        row = list.insertBefore(detail, row || null);
      } else if (report.window === next.window && report.thinkingKnown === next.thinkingKnown &&
                 JSON.stringify(report.turns[i]) === JSON.stringify(turns[i])) continue;
      renderTokenTurn(row, turns[i], next);
    }
    more.hidden = !first;
    report = next;
  }
  more.addEventListener("click", () => {
    first = Math.max(0, first - pageSize);
    showTurns(report);
  }, { signal: controller.signal });

  async function refresh() {
    refreshUsage();
    try {
      const next = await api(`/api/sessions/${encodeURIComponent(name)}/tokens`, { signal: controller.signal });
      if (controller.signal.aborted || !tokenDialog.open) return;
      status.textContent = "";
      renderTokenSummary(next);
      showTurns(next);
      $("#token-content").hidden = false;
    } catch (err) {
      if (controller.signal.aborted) return;
      status.textContent = err.message;
      if (err.status === 404) $("#token-content").hidden = true;
    }
    timer = setTimeout(refresh, 10000);
  }
  tokenDialog.addEventListener("close", () => {
    clearTimeout(timer);
    controller.abort();
    list.replaceChildren();
  }, { once: true });
  refresh();
}

$("#token-close").onclick = () => tokenDialog.close();
$("#term-tokens").onclick = () => openTokenReport(state.current);
const tokenMenuItem = (name) => ({
  icon: I.chart, label: t("Token report"), dialog: true, onClick: () => openTokenReport(name),
});

function sessionMenu(name) {
  const s = state.sessions.find((x) => x.name === name);
  menu({
    title: name,
    desc: s ? `${s.path} · ${s.command}` : "",
    items: [
      { icon: I.open, label: t("Open"), onClick: () => openSession(name) },
      tokenMenuItem(name),
      ...awayMenuItem(name),
      ...pcsMenuItems(),
      ...(windowsLocal && !onLinux(name) ? [] : [coachMenuItem()]),
      { icon: I.text, label: t("Theme: {name}", { name: THEME_NAMES[themePref()] }), desc: t("System → Light → Dark"), onClick: cycleTheme },
      { icon: I.globe, label: t("Language · 언어"), desc: LANG_NAMES[langPref()], dialog: true, onClick: openLanguage },
      { icon: I.trash, label: t("End session"), negative: true, onClick: () => confirmKill(name) },
    ],
  });
}

function awayMenuItem(name) {
  const s = state.sessions.find((x) => x.name === name);
  if (agentOf(s) !== "claude" || s.host || (windowsLocal && !onLinux(name))) return [];
  return [{
    icon: I.moon, label: s.away ? t("Away: On") : t("Away: Off"),
    desc: t("Claude keeps going until it needs your decision"),
    onClick: async () => {
      try {
        const { away } = await api(`/api/sessions/${encodeURIComponent(name)}/away`, { method: "POST", body: JSON.stringify({ on: !s.away }) });
        toast(away ? t("Away is on") : t("Away is off"), "positive");
        loadSessions();
      } catch (err) { toast(err.message, "negative"); }
    },
  }];
}

// Tell the server the user looked at a finished or waiting session, so its alert isn't repeated.
let seenKey = "";
function markSeen() {
  const name = desk.on ? desk.panes[desk.focused]?.s.name : state.current;
  const st = state.sessions.find((s) => s.name === name)?.status;
  if (document.visibilityState !== "visible" || !st || !(st.subs || ["done", "waiting"].includes(st.state))) return;
  const key = `${name} ${st.ts}`;
  if (key === seenKey) return;
  seenKey = key;
  api(`/api/sessions/${encodeURIComponent(name)}/seen`, { method: "POST", body: JSON.stringify({ ts: st.ts }) }).catch(() => { seenKey = ""; });
}
// A desktop window can stay open with nobody there, so only input counts; on a phone the screen being on is enough.
for (const type of ["click", "keydown", "wheel"]) document.addEventListener(type, markSeen, { passive: true });

function confirmKill(name) {
  menu({
    title: t("End “{name}”?", { name }),
    desc: sessionInfo(name)?.host ? t("This ends the CLI on the Windows PC (its wm window closes). It can't be undone.")
      : t("This ends the session and everything running in it. It can't be undone."),
    actions: [
      { label: t("Cancel") },
      {
        label: t("End session"), cls: "solid negative",
        onClick: async (btn) => {
          btn.classList.add("loading");
          try {
            await api(`/api/sessions/${encodeURIComponent(name)}`, { method: "DELETE" });
            closeSheet();
            toast(t("Ended {name}", { name }), "positive");
            if (state.current === name) goHome(); else loadSessions();
          } catch (err) {
            btn.classList.remove("loading");
            toast(err.message, "negative");
          }
        },
      },
    ],
  });
}

async function loadAccounts() {
  try {
    const { profiles, claude, debate } = await api("/api/profiles");
    state.debate = debate === true;
    state.profiles = profiles;
    state.accounts = claude;
  } catch (err) { return err; }
  renderAccounts();
  if (!form.pc) renderAccountChips();
  renderAccountManager();
  renderDesk();
  updateTermSubtitle();
}

function meter(label, pct) {
  if (pct == null) return "";
  const cls = pct >= 90 ? "full" : pct >= 70 ? "warn" : "";
  return `<span class="meter ${cls}">${label} <i><b style="width:${Math.min(100, pct)}%"></b></i> ${Math.round(pct)}%</span>`;
}

function claudeAccountRows(list) {
  return list.map((a) => `
    <div class="cell">
      <div class="lead${a.active ? " claude" : ""}"><span class="t-label1" style="font-weight:700">${esc(a.number)}</span></div>
      <div class="body">
        <div class="label"><span>${esc(a.label)}</span>${a.plan ? `<span class="badge neutral">${esc(a.plan)}</span>` : ""}${a.active ? `<span class="badge brand">${t("Active")}</span>` : ""}</div>
        <div class="usage">${meter(t("5h"), a.fiveHour)}${meter(t("7d"), a.sevenDay)}</div>
      </div>
    </div>`).join("");
}

function renderAccounts() {
  const list = state.accounts || [];
  $("#accounts").hidden = $("#accounts-label").hidden = !list.length;
  $("#accounts").innerHTML = claudeAccountRows(list);
}

const PROFILE_AGENTS = ["codex", "gemini"];
const accountDialog = $("#account-dialog");
const profileEditor = $("#profile-editor");
const profileLabel = $("#profile-label");
const profileStatus = $("#account-status");
let profileEdit = null;
let profilesBusy = false;

function renderAccountManager() {
  if (!accountDialog.open || state.profiles === null) return;
  const claude = state.accounts || [];
  $("#profile-list").innerHTML = PROFILE_AGENTS.map((agent) => {
    const rows = state.profiles.filter((p) => p.agent === agent).map((p) => `
      <div class="profile-row" data-id="${esc(p.id)}">
        <strong class="t-body2">${esc(p.label)}</strong>
        <div class="profile-row-actions">
          <button type="button" class="btn sm outlined assistive" data-profile-action="login" aria-label="${t("Sign in to {name}", { name: esc(p.label) })}">${t("Sign in")}</button>
          <button type="button" class="icon-btn" data-profile-action="rename" aria-label="${t("Rename {name}", { name: esc(p.label) })}" title="${t("Rename")}">${I.edit}</button>
          <button type="button" class="icon-btn" data-profile-action="remove" aria-label="${t("Remove {name}", { name: esc(p.label) })}" title="${t("Remove")}">${I.trash}</button>
        </div>
      </div>`).join("");
    return `<section class="profile-group"><h3 class="t-label1">${AGENT_NAMES[agent]}</h3>
      <div class="profile-row"><span class="t-body2">${t("Default CLI login")}</span></div>
      ${rows}</section>`;
  }).join("") + `<section class="profile-group"><h3 class="t-label1">${t("Claude accounts · cswap")}</h3>
    ${claude.length ? `<div class="list">${claudeAccountRows(claude)}</div>` : `<p class="t-body2">${t("Default Claude CLI login")}</p>`}
  </section>`;
}

function profileView(action, profile) {
  profileEdit = action ? { action, profile } : null;
  $("#account-main").hidden = !!action;
  profileEditor.hidden = !action;
  profileStatus.textContent = "";
  if (!action) { $("#add-profile").focus(); return; }
  const add = action === "add", remove = action === "remove";
  $("#profile-agent-field").hidden = !add;
  $("#profile-agent").value = profile?.agent || "codex";
  $("#profile-fields").hidden = remove;
  profileLabel.disabled = remove;
  profileLabel.value = profile?.label || "";
  const confirmation = $("#profile-remove-message"), save = $("#profile-save");
  confirmation.hidden = !remove;
  confirmation.textContent = remove ? t("Remove “{name}” from the account list? Its sign-in data will be kept.", { name: profile.label }) : "";
  save.textContent = add ? t("Add profile") : remove ? t("Remove profile") : t("Save name");
  save.classList.toggle("negative", remove);
  save.classList.toggle("primary", !remove);
  if (remove) $("#profile-back").focus();
  else { profileLabel.focus(); profileLabel.select(); }
}

async function openAccounts() {
  if (accountDialog.open || profilesBusy) return;
  accountDialog.showModal();
  profileView();
  $("#account-close").focus();
  renderAccountManager();
  const main = $("#account-main");
  main.inert = true;
  profileStatus.textContent = t("Loading accounts…");
  const error = await loadAccounts();
  main.inert = false;
  if (accountDialog.open) profileStatus.textContent = error?.message || "";
}

$("#btn-accounts").addEventListener("click", openAccounts);
$("#desk-accounts").addEventListener("click", openAccounts);
$("#setup-accounts").insertAdjacentHTML("beforeend", I.chevronR);
$("#setup-accounts").addEventListener("click", openAccounts);
$("#account-close").addEventListener("click", () => accountDialog.close());
$("#add-profile").addEventListener("click", () => profileView("add"));
$("#profile-back").addEventListener("click", () => profileView());

async function runProfileAction(button, action) {
  if (profilesBusy) return;
  profilesBusy = true;
  const view = button.closest("#account-main, #profile-editor");
  view.inert = true;
  profileStatus.textContent = t("Working…");
  try { await action(); }
  catch (err) { profileStatus.textContent = err.message; }
  finally {
    profilesBusy = false;
    view.inert = false;
    if (accountDialog.open && !view.hidden && button.isConnected) button.focus();
  }
}

$("#profile-list").addEventListener("click", (e) => {
  const button = e.target.closest("[data-profile-action]");
  if (!button || profilesBusy) return;
  const profile = state.profiles.find((p) => p.id === button.closest("[data-id]").dataset.id);
  if (!profile) return;
  const action = button.dataset.profileAction;
  if (action !== "login") { profileView(action, profile); return; }
  runProfileAction(button, async () => {
    const { name } = await api(`/api/profiles/${encodeURIComponent(profile.id)}/login`, { method: "POST" });
    accountDialog.close();
    closeSheet();
    await loadSessions();
    openSession(name, "term");
  });
});

profileEditor.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!profileEdit) return;
  const { action, profile } = profileEdit;
  const label = profileLabel.value.trim();
  if (action !== "remove" && !label) {
    profileStatus.textContent = t("Enter a profile name.");
    profileLabel.focus();
    return;
  }
  runProfileAction($("#profile-save"), async () => {
    const path = profile ? `/api/profiles/${encodeURIComponent(profile.id)}` : "/api/profiles";
    if (action === "add") {
      await api(path, { method: "POST", body: JSON.stringify({ agent: $("#profile-agent").value, label }) });
    } else if (action === "rename") {
      await api(path, { method: "PATCH", body: JSON.stringify({ label }) });
    } else {
      await api(path, { method: "DELETE" });
    }
    const error = await loadAccounts();
    if (accountDialog.open) {
      profileView();
      if (error) profileStatus.textContent = error.message;
    }
    loadSessions();
    loadHistory();
  });
});

$("#btn-refresh").addEventListener("click", () => { buzz(); loadSessions().then(reloadIfStale); loadAccounts(); loadHistory(); loadUsage(); });

/* ------------------------------------------------------------ new session */
const form = { dir: $("#new-dir"), name: $("#new-name"), nameTouched: false, account: "auto", profile: "", model: "", effort: "", pc: "" };
const accAgent = (acc) => (["codex", "gemini", "shell", "debate"].includes(acc) ? acc : "claude");

const baseName = (p) => p.replaceAll("\\", "/").replace(/\/+$/, "").split("/").pop().replace(/^~$/, "").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

function nameTaken(name, pc, debate) {
  const key = (pc ? LX : "") + name;
  return sessionInfo(key) || (debate && ["main", ...AGENTS].some(agent => sessionInfo(key + "-" + agent)));
}

function uniqueName(n, pc = form.pc, debate = false) {
  const limit = debate ? 33 : 40;
  n = n.slice(0, limit);
  if (!n || !nameTaken(n, pc, debate)) return n;
  for (let i = 2; i < 100; i++) {
    const suffix = "-" + i;
    const candidate = n.slice(0, limit - suffix.length) + suffix;
    if (!nameTaken(candidate, pc, debate)) return candidate;
  }
  return n;
}

function validateNew() {
  const name = form.name.value.trim();
  const debate = form.account === "debate";
  const msg = $("#new-name-msg");
  const valid = NAME_RE.test(name) && (!debate || name.length <= 33);
  const taken = valid && nameTaken(name, form.pc, debate);
  const ok = valid && !taken;
  msg.textContent = taken ? t("A session with this name already exists.")
    : debate ? t("Letters, numbers, - and _ only (max 33).")
    : name && !valid ? t("Letters, numbers, - and _ only (max 40).") : t("Letters, numbers, - and _ only.");
  msg.classList.toggle("negative", !!name && !ok);
  $("#new-name-field").classList.toggle("invalid", !!name && !ok);
  $("#workspace-preview").textContent = !form.autoFolder ? "" : debate ? t("Uses ~/Domus/debates")
    : ok ? t("Creates ~/Domus/{name} (numbered if taken)", { name }) : "";
  $("#btn-create").disabled = form.creating || !ok || (!form.autoFolder && !form.dir.value.trim());
  return !$("#btn-create").disabled;
}

// single-choice chip rows ("Default" = no flag): model and effort for individual agents
const choiceChips = (key, list, cur) => `<div class="chips" role="radiogroup" aria-label="${OPT_NAMES[key]}" data-opt="${key}">${["", ...list].map((v) =>
  `<button type="button" class="chip" role="radio" data-v="${esc(v)}" aria-checked="${v === cur}">${v ? esc(v) : t("Default")}</button>`).join("")}</div>`;

function renderAgentOpts(agent) {
  $("#agent-opts").hidden = !MODELS[agent];
  $("#agent-opts").innerHTML = !MODELS[agent] ? "" :
    `<div class="opt-row"><span>${t("Model")}</span>${choiceChips("model", MODELS[agent], form.model)}</div>` +
    `<div class="opt-row"><span>${t("Effort")}</span>${choiceChips("effort", EFFORTS, form.effort)}</div>`;
}
$("#agent-opts").addEventListener("click", (e) => {
  const c = e.target.closest("[data-v]");
  if (!c) return;
  form[c.parentElement.dataset.opt] = c.dataset.v;
  renderAccountChips();
});

const AGENT_HINT = {
  debate: t("Opens a neutral Main session where you type your question. Claude, Codex and Antigravity then debate it for up to 5 rounds, using quota on all three. You’ll get an alert with the verdict, or when Main needs your answer."),
  claude: t("Uses your Claude CLI login."), codex: t("Runs Codex CLI."), gemini: t("Runs Antigravity CLI (agy)."), shell: t("A plain login shell, no agent.") };

function renderAccountChips() {
  const choices = { ...AGENT_NAMES };
  if (!desk.on) choices.shell = t("Shell only");
  if ((form.pc ? state.linux : state)?.debate) choices.debate = t("Debate");
  else if (form.account === "debate") form.account = "auto";
  const agent = accAgent(form.account);
  const debate = agent === "debate";
  $("#account-chips").innerHTML = Object.entries(choices).map(([id, label]) =>
    `<button type="button" class="chip${desk.on ? " agent-chip" : ""}" data-acc="${id}" aria-pressed="${id === agent}"
      ${desk.on ? `aria-label="${label}" title="${label}"` : ""}>${desk.on ? I[id] : esc(label)}</button>`).join("");
  const maxLength = debate ? 33 : 40;
  if (form.name.maxLength !== maxLength) {
    $("#project-name-field").hidden = debate || !form.autoFolder;
    form.name.maxLength = maxLength;
    if (!form.nameTouched) suggestName();
  }
  validateNew();
  renderAgentOpts(agent);
  renderProfiles();
}

function renderProfiles() {
  const agent = accAgent(form.account);
  const claude = agent === "claude";
  const src = form.pc ? state.linux || {} : state;
  const accounts = claude ? src.accounts || [] : (src.profiles || []).filter((p) => p.agent === agent);
  const cswap = claude && accounts.length > 0;
  $("#session-profiles").hidden = !(cswap || PROFILE_AGENTS.includes(agent));
  $("#account-msg").textContent = cswap && form.model === "fable" ? t("Auto runs Fable on the account that has it.") : cswap ? t("Auto uses cswap’s account selection for this folder.")
    : form.pc && agent === "shell" ? t("A plain login shell on the Linux server.") : AGENT_HINT[agent];
  if ($("#session-profiles").hidden) return;
  const options = claude ? [["auto", t("Auto")], ...accounts.map(a => [
    String(a.number), [a.label || "#" + a.number, a.plan, a.fiveHour == null ? "" : t("5h") + " " + Math.round(a.fiveHour) + "%"].filter(Boolean).join(" · "),
  ])] : [["", t("Default")], ...accounts.map((p) => [p.id, p.label])];
  if (!claude && !options.some(([id]) => id === form.profile)) form.profile = "";
  $("#profile-chips").innerHTML = options.map(([id, label]) =>
    `<button type="button" class="chip" data-profile="${esc(id)}" aria-pressed="${(claude ? form.account : form.profile) === id}">${esc(label)}</button>`).join("");
}
$("#profile-chips").addEventListener("click", e => {
  const chip = e.target.closest("[data-profile]");
  if (!chip) return;
  if (accAgent(form.account) === "claude") form.account = chip.dataset.profile;
  else form.profile = chip.dataset.profile;
  renderProfiles();
  $("#profile-chips [aria-pressed=true]")?.focus();
});
$("#account-chips").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-acc]");
  if (!chip) return;
  const acc = chip.dataset.acc;
  if (acc !== accAgent(form.account)) form.model = form.effort = form.profile = "";
  form.account = acc === "claude" ? "auto" : acc;
  renderAccountChips();
});

function suggestName() {
  const debate = form.account === "debate";
  let name = baseName(form.dir.value) || (windowsLocal && !form.pc ? "project" : "");
  if (form.autoFolder) {
    const now = new Date();
    const stamp = [now.getMonth()+1, now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]
      .map(n => String(n).padStart(2, "0")).join("");
    name = `${debate ? "debate" : "session"}-${stamp.slice(0,4)}-${stamp.slice(4)}`;
  }
  form.name.value = uniqueName(name, form.pc, debate);
}

function setDir(dir) {
  form.dir.value = dir;
  if (!form.nameTouched) suggestName();
  validateNew();
}

function workspaceMode(auto) {
  form.autoFolder = auto;
  $("#project-name-field").hidden = !auto || form.account === "debate";
  clearTimeout(browse.typing);
  browse.seq++;
  $("#auto-folder").setAttribute("aria-pressed", String(auto));
  $("#existing-folder").setAttribute("aria-pressed", String(!auto));
  $("#folder-picker").hidden = auto;
  $("#workspace-preview").hidden = !auto;
  if (!form.nameTouched) suggestName();
  if (!auto) loadBrowse(form.dir.value);
  validateNew();
}
$("#auto-folder").onclick = () => workspaceMode(true);
$("#existing-folder").onclick = () => workspaceMode(false);

async function openNewSession(dir, account = "auto") {
  form.pc = onLinux(dir) ? "linux" : "";
  if (form.pc) {
    dir = bare(dir);
    const target = state.linux = {};
    api("/api/linux/profiles").then(({ profiles, claude, debate }) => {
      Object.assign(target, { profiles, accounts: claude, debate: debate === true });
      if (form.pc && state.linux === target) renderAccountChips();
    }, () => {});
  }
  $("#pick-folder").hidden = !windowsLocal || !!form.pc;
  $("#new-title").textContent = form.pc ? t("New session on Linux server") : t("New session");
  form.nameTouched = false;
  $("#new-project-name").value = "";
  form.account = account;
  form.model = form.effort = form.profile = "";
  form.autoFolder = typeof dir !== "string"; // also called as a click handler
  form.dir.value = form.autoFolder ? "~" : dir;
  renderAccountChips();
  browse.hidden = false;
  $("#browse-hidden").setAttribute("aria-pressed", "false");
  $("#browse-mk").hidden = true;
  workspaceMode(form.autoFolder);
  openSheet($("#sheet-new"));
}

$("#pick-folder").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  clearTimeout(browse.typing);
  try {
    const { path } = await api("/api/pick-folder", { method: "POST" });
    if (path && openSheetEl === $("#sheet-new")) await loadBrowse(path);
  } catch (err) { toast(err.message, "negative"); }
  finally { button.disabled = false; }
});
const browse = { path: "~", hidden: false, seq: 0, typing: 0 };

// quiet: keep the current listing when the path can't be opened (typing, chips outside home)
async function loadBrowse(path, quiet) {
  const seq = ++browse.seq;
  try {
    const d = await api(pcApi(form.pc, "/api/browse") + `?path=${encodeURIComponent(path)}&hidden=${browse.hidden ? 1 : 0}`);
    if (seq !== browse.seq) return;
    browse.path = d.path;
    if (!quiet) setDir(d.path); // the folder you browse to is the one the session starts in
    const parts = d.path.split("/").filter(Boolean);
    $("#browse-crumbs").innerHTML = parts.map((p, i) =>
      `<button type="button" data-path="${esc(parts.slice(0, i + 1).join("/") + (!i && p.endsWith(":") ? "/" : ""))}">${esc(p)}</button>`).join("<span>/</span>");
    $("#browse-list").innerHTML = (d.dirs.map((n) =>
      `<button type="button" class="browse-row" data-name="${esc(n)}">${I.folder}<span>${esc(n)}</span>${I.chevronR}</button>`).join("") ||
      `<div class="browse-note">${t("No subfolders")}</div>`) +
      (d.truncated ? `<div class="browse-note">${t("Showing the first {n} folders.", { n: d.dirs.length })}</div>` : "");
  } catch (err) {
    if (quiet || seq !== browse.seq) return;
    $("#browse-list").innerHTML = `<div class="browse-note negative"></div>`;
    $("#browse-list .browse-note").textContent = err.message;
  }
}
$("#browse-crumbs").addEventListener("click", (e) => { const b = e.target.closest("[data-path]"); if (b) loadBrowse(b.dataset.path); });
$("#browse-list").addEventListener("click", (e) => { const b = e.target.closest("[data-name]"); if (b) loadBrowse(`${browse.path}/${b.dataset.name}`); });
$("#browse-hidden").addEventListener("click", (e) => {
  browse.hidden = !browse.hidden;
  e.currentTarget.setAttribute("aria-pressed", browse.hidden);
  loadBrowse(browse.path);
});
$("#browse-new").addEventListener("click", () => {
  $("#browse-mk").hidden = !$("#browse-mk").hidden;
  if (!$("#browse-mk").hidden) $("#browse-mk-name").focus();
});
async function makeFolder() {
  const input = $("#browse-mk-name");
  if (!input.value.trim()) return;
  try {
    const { path } = await api(pcApi(form.pc, "/api/browse/mkdir"), { method: "POST", body: JSON.stringify({ path: browse.path, name: input.value }) });
    input.value = "";
    $("#browse-mk").hidden = true;
    setDir(path);
    loadBrowse(path);
  } catch (err) { toast(err.message, "negative"); }
}
$("#browse-mk-ok").addEventListener("click", makeFolder);
// Enter here makes the folder instead of submitting the form
$("#browse-mk-name").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); makeFolder(); } });

$("#btn-new").addEventListener("click", openNewSession);
form.dir.addEventListener("input", () => {
  if (!form.nameTouched) suggestName();
  validateNew();
  clearTimeout(browse.typing);
  browse.typing = setTimeout(() => loadBrowse(form.dir.value.trim() || "~", true), 300);
});
form.name.addEventListener("input", () => { form.nameTouched = form.name.value.length > 0; validateNew(); });
$("#form-new").addEventListener("submit", (e) => { e.preventDefault(); if (!$("#btn-create").disabled) createSession(); });

async function createSession() {
  if (!validateNew()) return;
  const btn = $("#btn-create");
  form.creating = btn.disabled = true;
  btn.classList.add("loading");
  try {
    const debate = form.account === "debate";
    const project = !debate && form.autoFolder && $("#new-project-name").value.trim();
    const pre = form.pc ? LX : "";
    const { name: created, debaters } = await api(pcApi(form.pc, "/api/sessions"), {
      method: "POST",
      body: JSON.stringify({ name: form.name.value.trim(), auto_folder: form.autoFolder, dir: form.dir.value.trim(), account: form.account,
        ...(debate ? {} : { profile: form.profile, model: form.model, effort: form.effort }) }),
    });
    const name = pre + created;
    closeSheet();
    if (debate) return openDebate(name, debaters.map(n => pre + n));
    await loadSessions();
    useFolder(name);
    if (project) {
      const cwd = sessionInfo(name)?.path;
      if (cwd) {
        try { await saveProjectName(pre + cwd, project); renderDesk(); }
        catch (err) { toast(err.message, "negative"); }
      } else toast(t("Session started. Use the folder pencil to name the project."), "cautionary");
    }
    // Use an empty pane first, then stack over the least recently active pane.
    if (desk.on) placeIn(subTarget(null) || desk.panes[desk.focused], name); else openSession(name);
  } catch (err) {
    toast(err.message, "negative", 4000);
  } finally {
    form.creating = false;
    btn.classList.remove("loading");
    validateNew();
  }
}
$("#btn-create").addEventListener("click", createSession);

function showDebaters(names) {
  if (!desk.on || WIN) return openSession(names[0]);
  setPreset(names.length);
  names.forEach((name, i) => assignPane(desk.panes[i], name));
  focusPane(0);
}

async function openDebate(runner, names) {
  let expired = false;
  const timeout = new Promise(resolve => setTimeout(() => { expired = true; resolve(); }, 15000));
  while (!expired) {
    await Promise.race([loadSessions(), timeout]);
    if (names.every(sessionInfo)) {
      useFolder(names[0]);
      return showDebaters(names);
    }
    if (!expired) await new Promise(resolve => setTimeout(resolve, 500));
  }
  useFolder(runner);
  openSession(runner, "term");
}

/* ------------------------------------------------------------ session: terminal + chat + composer */
// Everything that belongs to one open session. The phone UI binds one instance to its fixed
// DOM below; each desktop pane builds its own.
const fontsReady = Promise.race([
  Promise.all([document.fonts.load("14px D2Coding"), document.fonts.load("bold 14px D2Coding")]),
  new Promise((r) => setTimeout(r, 2500)),
]);
const DARK_TERM_THEME = {
  background: "#171719", foreground: "#E1E2E4", cursor: "#3385FF", cursorAccent: "#171719",
  selectionBackground: "rgba(51,133,255,0.35)",
  black: "#292A2D", red: "#FF6363", green: "#1ED45A", yellow: "#FFA938",
  blue: "#3385FF", magenta: "#B98CFF", cyan: "#2BC4E0", white: "#DBDCDF",
  brightBlack: "#70737C", brightRed: "#FF8C8C", brightGreen: "#49E57D", brightYellow: "#FFC06E",
  brightBlue: "#69A5FF", brightMagenta: "#D3B5FF", brightCyan: "#72DCF0", brightWhite: "#F7F7F8",
};
const LIGHT_TERM_THEME = {
  background: "#ffffff", foreground: "#171719", cursor: "#1556b0", cursorAccent: "#ffffff",
  selectionBackground: "rgba(21,86,176,0.20)",
  black: "#292a2d", red: "#b4232c", green: "#146b35", yellow: "#805000",
  blue: "#1556b0", magenta: "#7841a8", cyan: "#006675", white: "#393d46",
  brightBlack: "#555961", brightRed: "#c02c35", brightGreen: "#16773a", brightYellow: "#8b5900",
  brightBlue: "#1464c8", brightMagenta: "#8544b6", brightCyan: "#007482", brightWhite: "#6b6e76",
};
const LIGHT_TERM_CONTRAST = 4.5;
const lightTheme = () => document.documentElement.dataset.theme === "light";
const terminalAppearance = () => lightTheme()
  ? { theme: LIGHT_TERM_THEME, minimumContrastRatio: LIGHT_TERM_CONTRAST }
  : { theme: DARK_TERM_THEME, minimumContrastRatio: 1 };

const HISTORY_STATUS = [t("Viewing history · return to live"), t("Transcript · return to live")];

class Sess {
  /** el: {term, chat, list, foot, compose, status, chips?} (chips = desktop upload chips); a `.subs` row in chat is optional.
   *  hooks: {input(), chatLoaded(), view(name), ended(name), subs(list), openSub(bubble)} */
  constructor(el, hooks = {}) {
    Object.assign(this, {
      // past: {agent,id,title,cwd} read-only; {agent,id,title,sub:true} = a subagent (live-refreshed, info in subInfo)
      el, hooks, desktop: !!el.chips, name: null, mode: "term", past: null, subs: [], subInfo: null, subsHTML: "",
      term: null, fit: null, ws: null, retry: 0, retryTimer: null, want: false, scrolled: false, fitRaf: 0,
      prompts: [], promptTimer: null, parsed: false,
      size: { cols: 120, rows: 40 }, // used until a visible terminal has been fitted
      chatVersion: "", chatBusy: false, chatTick: 0, openGroups: new Set(), uploads: [],
    });
    const field = el.compose.closest(".field-dark");
    if (field) {
      const button = this.rewriteButton = document.createElement("button");
      button.type = "button";
      button.className = "icon-btn rewrite";
      button.hidden = true;
      button.innerHTML = I.sparkle;
      button.onclick = () => {
        if (rewriteProvider()) {
          localStorage.removeItem(rewriteKey);
          syncRewriteSettings();
          toast(t("Auto-rewrite off"));
        } else {
          openSetup();
          rewriteSelect.focus();
        }
      };
      field.before(button);
      this.buildChatActions(field.closest(".composer"));
    }
    this.bindCompose();
    this.bindChat();
    el.status.addEventListener("click", () => {
      if (this.prompts.length && !this.promptTimer) {
        this.restorePrompts();
        this.setStatus(null);
        return;
      }
      if (this.scrolled) { this.exitScroll(); return; }
      if (this.name && !this.ws) { this.retry = 0; this.connect(); }
    });
  }

  /* terminal + socket */
  initTerm() {
    if (this.term) return;
    const term = this.term = new Terminal({
      ...this.size, fontFamily: '"D2Coding", ui-monospace, "SF Mono", Menlo, monospace',
      fontSize: state.fontSize, lineHeight: 1.05, cursorBlink: false, scrollback: 5000,
      allowProposedApi: true, macOptionIsMeta: true, ...terminalAppearance(),
    });
    this.fit = new FitAddon.FitAddon();
    term.loadAddon(this.fit);
    term.open(this.el.term);
    this.bindScroll();
    // On phones, typing goes through the composer (proper IME for Korean etc.).
    // Tapping the terminal must not pop the soft keyboard; hardware keyboards still work.
    if (coarse && term.textarea) term.textarea.setAttribute("inputmode", "none");
    term.onData((d) => { this.exitScroll(); this.send({ t: "i", d }); });
    // tmux sizes the window to the latest client: only report sizes of a terminal you can see
    term.onResize(({ cols, rows }) => {
      if (!this.visible()) return;
      this.size = { cols, rows };
      this.send({ t: "r", cols, rows });
    });
    new ResizeObserver(() => this.fitSoon()).observe(this.el.term.parentElement);
  }

  visible() { return !!this.term && this.el.term.offsetParent !== null; }

  fitNow() {
    if (!this.visible()) return;
    if (this.fixed) { this.term.resize(this.fixed.cols, this.fixed.rows); return; } // a Windows session: its console's size
    try { this.fit.fit(); } catch { return; /* not laid out yet */ }
    this.size = { cols: this.term.cols, rows: this.term.rows };
  }

  fitSoon() {
    cancelAnimationFrame(this.fitRaf);
    this.fitRaf = requestAnimationFrame(() => this.fitNow());
  }

  send(msg) { if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg)); }

  sendInput(d) {
    this.exitScroll();
    this.send({ t: "i", d });
    this.hooks.input?.();
    if (this.mode === "chat") setTimeout(() => this.loadChat(), 600);
  }

  setStatus(text, dotColor) {
    const el = this.el.status;
    el.classList.toggle("show", !!text);
    if (text) el.lastElementChild.textContent = text;
    el.firstElementChild.style.background = dotColor || "#ffa938";
  }

  connect() {
    const name = this.name;
    clearTimeout(this.retryTimer);
    if (this.ws) { const old = this.ws; this.ws = null; old.close(); }
    this.want = true;
    this.parsed = false;
    this.closeAnswer();
    this.clearTrust();
    // Chat also needs a parsed screen: the socket opens before the CLI accepts input.
    this.initTerm();
    this.fitNow();
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const sock = new WebSocket(`${proto}://${location.host}/ws/${onLinux(name) ? "linux/" : ""}${encodeURIComponent(bare(name))}?cols=${this.size.cols}&rows=${this.size.rows}`);
    sock.binaryType = "arraybuffer";
    this.ws = sock;
    this.fixed = null;
    this.setStatus(this.retry ? t("Reconnecting…") : t("Connecting…"));
    sock.onopen = () => {
      if (this.ws !== sock) return;
      this.retry = 0;
      this.scrolled = false;
      this.setStatus(null);
      this.term.reset();
      this.flushPrompts();
      if (this.visible()) this.send({ t: "r", cols: this.term.cols, rows: this.term.rows });
    };
    sock.onmessage = (e) => {
      if (this.ws !== sock || !this.term) return;
      if (typeof e.data !== "string") {
        this.term.write(new Uint8Array(e.data), () => {
          if (this.ws !== sock) return;
          this.parsed = true;
          if (this.trust || (this.mode === "chat" && agentOf(sessionInfo(name)) === "gemini")) this.updateTrust();
          this.updateAnswer();
          if (this.prompts.length && !this.promptTimer) this.flushPrompts();
        });
        return;
      }
      const m = JSON.parse(e.data); // {"t":"size"}: a Windows session, sized by the console it runs in there
      if (m.t === "transcript") this.showTranscript();
      if (m.t === "size") { this.fixed = { cols: m.cols, rows: m.rows }; this.term.resize(m.cols, m.rows); }
    };
    sock.onclose = async (e) => {
      if (this.ws !== sock) return;
      this.ws = null;
      this.exitScroll();
      this.closeAnswer();
      this.clearTrust();
      if (!this.want || this.name !== name) return;
      if (e.code === 4404 || e.code === 4000) {
        await loadSessions();
        if (!this.want || this.name !== name || this.ws) return;
        if (!state.sessions.some((s) => s.name === name)) { this.want = false; this.hooks.ended?.(name); return; }
      }
      const delay = Math.min(1000 * 2 ** this.retry, 10000);
      this.retry++;
      this.setStatus(coarse ? t("Disconnected · tap to retry") : t("Disconnected · click to retry"), "#ff6363");
      this.retryTimer = setTimeout(() => this.name === name && this.connect(), delay);
    };
  }

  disconnect() {
    this.exitScroll();
    this.closeAnswer();
    this.clearTrust();
    this.restorePrompts();
    this.want = false;
    clearTimeout(this.retryTimer);
    if (this.ws) { const old = this.ws; this.ws = null; old.close(); }
    this.setStatus(null);
  }

  bindScroll() {
    const el = this.el.term;
    let y = null, fraction = 0;
    const move = pixels => {
      fraction += pixels / (state.fontSize * 1.15);
      const n = Math.trunc(fraction);
      if (!n) return;
      fraction -= n;
      if (this.historyView) {
        this.historyView.scrollTop -= n * state.fontSize * 1.3;
        if (n < 0 && atBottom(this.historyView)) this.exitScroll();
        return;
      }
      const sock = this.ws;
      if (sock?.readyState !== WebSocket.OPEN) return;
      this.scrollDelta = (this.scrollDelta || 0) + n;
      if (this.scrollTimer) return;
      this.scrollTimer = setTimeout(() => {
        const lines = this.scrollDelta;
        this.scrollTimer = this.scrollDelta = 0;
        if (!lines || this.ws !== sock || !this.visible() || this.mode !== "term") return;
        if (lines > 0 && !this.scrolled) {
          this.scrolled = true;
          this.setStatus(HISTORY_STATUS[0], "#3385ff");
        }
        if ((windowsLocal && !onLinux(this.name)) || this.fixed || sessionInfo(this.name)?.host) {
          const term = this.term;
          if (term.modes.mouseTrackingMode !== "none") {
            const wheel = lines > 0 ? "\x1b[<64;1;1M" : "\x1b[<65;1;1M";
            this.send({t:"i", d:wheel.repeat(Math.min(60, Math.abs(lines)))});
          } else if (term.buffer.active.type === "alternate") {
            if (lines > 0) this.showTranscript();
          } else {
            term.scrollLines(-lines);
            if (term.buffer.active.viewportY === term.buffer.active.baseY) this.exitScroll();
          }
        } else this.send({ t:"s", n:lines });
      }, 35);
    };
    const intercept = e => { e.preventDefault(); e.stopPropagation(); };
    const opts = {capture:true, passive:false};
    el.addEventListener("wheel", e => {
      if (e.ctrlKey || !e.deltaY || this.mode !== "term") return;
      intercept(e);
      move(-e.deltaY * (e.deltaMode === 1 ? state.fontSize * 1.2 : e.deltaMode === 2 ? el.clientHeight : 1));
    }, opts);
    el.addEventListener("touchstart", e => {
      y = e.touches.length === 1 ? e.touches[0].clientY : null;
      fraction = 0;
    }, {capture:true, passive:true});
    el.addEventListener("touchmove", e => {
      if (e.touches.length !== 1) y = null;
      if (y === null || this.mode !== "term") return;
      intercept(e);
      move(e.touches[0].clientY - y);
      y = e.touches[0].clientY;
    }, opts);
    el.addEventListener("touchend", () => { y = null; });
  }

  async showTranscript() {
    if (!this.scrolled || this.historyView || this.mode !== "term") return;
    const view = this.historyView = document.createElement("pre");
    view.className = "terminal-history";
    this.el.term.append(view);
    this.setStatus(HISTORY_STATUS[1], "#3385ff");
    try {
      const data = await api(`/api/sessions/${encodeURIComponent(this.name)}/chat?transcript=1`);
      if (this.historyView !== view) return;
      const text = (data.messages || [])
        .filter(m => m.kind === "assistant" || (m.kind === "user" && !debateRound(m.text)))
        .map(m => `${m.kind === "user" ? t("You") : t("Assistant")}\n${m.text.replace(DEBATE_STEP, "")}`).join("\n\n");
      view.textContent = text || t("No conversation messages yet.");
      view.scrollTop = view.scrollHeight - view.clientHeight - 80;
    } catch {
      if (this.historyView === view) this.exitScroll();
    }
  }

  exitScroll() {
    clearTimeout(this.scrollTimer);
    this.scrollTimer = this.scrollDelta = 0;
    if (!this.scrolled) return;
    this.scrolled = false;
    if (this.historyView) { this.historyView.remove(); this.historyView = null; }
    else if ((windowsLocal && !onLinux(this.name)) || this.fixed || sessionInfo(this.name)?.host) this.term?.scrollToBottom();
    else this.send({ t: "s", n: 0 });
    if (HISTORY_STATUS.includes(this.el.status.lastElementChild.textContent)) this.setStatus(null);
  }

  /* composer */
  bindCompose() {
    const c = this.el.compose;
    c.addEventListener("input", () => { this.grow(); this.saveDraft(); });
    c.addEventListener("keydown", (e) => {
      if (e.isComposing || (iPad && e.keyCode === 229)) return; // Safari can end composition before Enter
      const enterSends = iPad ? !document.body.classList.contains("kb") : !coarse;
      if (e.key === "Enter" && !e.shiftKey && enterSends) { e.preventDefault(); this.sendCompose(true, this.mode === "chat" && (e.ctrlKey || e.metaKey)); }
      else if (e.key === "Escape" && this.desktop) {
        e.preventDefault();
        if (c.value || this.uploads.length) c.blur(); else this.sendInput("\x1b");
      }
    });
    c.addEventListener("paste", (e) => {
      const files = [...(e.clipboardData?.files || [])];
      if (files.length) { e.preventDefault(); this.uploadFiles(files); }
    });
    if (this.el.chips) this.el.chips.addEventListener("click", (e) => {
      const b = e.target.closest("[data-rm]");
      if (!b) return;
      const [u] = this.uploads.splice(+b.dataset.rm, 1);
      if (u && u.url) URL.revokeObjectURL(u.url);
      this.renderUploads();
      c.focus();
    });
  }

  grow() {
    const c = this.el.compose;
    c.style.height = "auto";
    c.style.height = `${Math.min(c.scrollHeight, 132)}px`;
  }

  draftText() {
    return [...this.prompts.map((p) => p.text), this.el.compose.value].filter(Boolean).join("\n");
  }

  saveDraft() {
    if (!this.name) return;
    const text = this.draftText();
    if (text) localStorage.setItem(`draft:${this.name}`, text);
    else localStorage.removeItem(`draft:${this.name}`);
  }

  buildChatActions(composer) {
    const bar = this.actions = document.createElement("div");
    bar.hidden = true;
    bar.className = "chat-actions";
    bar.innerHTML = `<div class="answer-panel" hidden>
      <pre aria-label="${t("Live terminal question")}"></pre>
      <div class="answer-keys"></div>
      </div><div class="steer-popup" role="group" aria-label="${t("Message delivery")}" hidden>
        <span role="status">${t("Message queued")}</span>
        <button type="button" class="chip" data-wait>${t("Keep queued")}</button>
        <button type="button" class="chip" data-deliver>${t("Send now")}</button></div>`;
    composer.before(bar);
    this.answer = $(".answer-panel", bar);
    this.popup = $(".steer-popup", bar);
    this.placeholder = this.el.compose.placeholder;
    $("[data-wait]", bar).onclick = () => this.resolveQueue(false);
    $("[data-deliver]", bar).onclick = () => this.resolveQueue(true);
    for (const [label,key] of [["↑","\x1b[A"],["↓","\x1b[B"],["←","\x1b[D"],["→","\x1b[C"],["Tab","\t"],["Space"," "],["Enter","\r"],["Esc","\x1b"]]) {
      const b = document.createElement("button");
      b.className = "chip";
      b.type = "button";
      b.textContent = label;
      b.onclick = () => { if (this.canAnswer()) this.sendInput(key); };
      $(".answer-keys",bar).append(b);
    }
  }

  canAnswer() {
    return !this.answer.hidden && this.mode === "chat" && !this.trust && this.ws?.readyState === WebSocket.OPEN;
  }

  closeAnswer() {
    if (!this.actions) return;
    this.actions.hidden = this.answer.hidden = this.popup.hidden = true;
    this.el.compose.placeholder = this.placeholder;
    this.queueHint = this.dismissedHint = null;
    this.replying = false;
    $("pre", this.answer).textContent = "";
  }

  screenTail() {
    const buf = this.term.buffer.active, lines = [];
    for (let i = this.term.rows - 1; i >= 0 && lines.length < 12; i--) {
      const line = buf.getLine(buf.baseY + i)?.translateToString(true);
      if (line?.trim()) lines.unshift(line);
    }
    return lines;
  }

  updateAnswer() {
    if (!this.actions || this.rewriteButton.hidden || !this.parsed || this.trust ||
        this.mode !== "chat" || this.ws?.readyState !== WebSocket.OPEN) return;
    const agent = agentOf(sessionInfo(this.name));
    const lines = this.screenTail();
    const footer = lines.slice(-4).join(" ");
    const question = agent !== "claude" && !/trust this folder|would you like to run|approval required/i.test(lines.join(" ")) &&
      /(?:to (?:add|clear) notes|to submit answer|navigate questions|type (?:your |an )?(?:answer|response)|enter (?:your |an )?(?:answer|response)|enter to submit\b)/i.test(footer);
    this.answer.hidden = !question;
    this.el.compose.placeholder = question ? t("Reply to the question…") : this.placeholder;
    if (question) {
      const pre = $("pre", this.answer);
      const text = lines.join("\n");
      if (pre.textContent !== text) { pre.textContent = text; pre.scrollTop = pre.scrollHeight; }
    }
    // Accept action hints at the prompt, never a generic "working" or "queued" in output.
    const hint = !question && !/esc (?:to )?cancel|enter (?:to )?confirm/i.test(footer) &&
      agent === "claude" && /(?:↑|up) to edit queued messages|ctrl\+x\s+ctrl\+s to send now/i.test(footer);
    if (!hint) this.dismissedHint = null;
    this.queueHint = hint && !this.dismissedHint;
    const pending = this.prompts[0];
    this.popup.hidden = question || !(pending?.awaitDecision && this.promptReady() || this.queueHint);
    this.actions.hidden = this.answer.hidden && this.popup.hidden;
  }

  resolveQueue(now) {
    this.updateAnswer();
    if (this.popup.hidden || this.trust || this.ws?.readyState !== WebSocket.OPEN) return;
    const item = this.prompts[0];
    if (item?.awaitDecision) {
      item.awaitDecision = false;
      item.decided = true;
      item.steer = now;
      this.flushPrompts();
    } else if (this.queueHint && now) this.sendInput("\x18\x13");
    this.dismissedHint = true;
    this.updateAnswer();
  }

  reply(text, withEnter) {
    if (!this.canAnswer() || this.replying || this.pasting) return;
    if (this.uploads.length) return toast(t("Remove attachments before answering."));
    const sock = this.ws;
    if (!text) { if (withEnter) this.sendInput("\r"); return; }
    this.sendInput(`\x1b[200~${text}\x1b[201~`);
    this.el.compose.value = "";
    this.grow();
    this.saveDraft();
    if (!withEnter) return;
    this.replying = true;
    setTimeout(() => {
      if (sock !== this.ws) return;
      this.replying = false;
      if (this.canAnswer()) this.sendInput("\r");
      this.flushPrompts();
    }, 100);
  }

  showRewrite() {
    const button = this.rewriteButton;
    if (!button) return;
    const provider = rewriteProvider();
    button.hidden = this.mode !== "chat" || !this.name || !AGENTS.includes(agentOf(sessionInfo(this.name)));
    if (button.hidden) this.closeAnswer();
    else this.updateAnswer();
    button.setAttribute("aria-pressed", String(!!provider));
    button.title = provider ? t("Turn off auto-rewrite ({name})", { name: rewriteNames[provider] }) : t("Set up AI prompt rewriting");
    button.setAttribute("aria-label", button.title);
  }

  async rewrite(item) {
    const controller = this.rewriteRequest = new AbortController();
    this.setStatus(t("Rewriting with {name} · cancel", { name: rewriteNames[item.provider] }));
    try {
      const { prompt } = await api("/api/rewrite", {
        method: "POST", signal: controller.signal,
        body: JSON.stringify({ provider: item.provider, text: item.source }),
      });
      if (this.prompts[0] !== item || controller.signal.aborted) return;
      if (typeof prompt !== "string" || !prompt.trim() || item.provider !== rewriteProvider()) throw new Error();
      item.edited = prompt + (item.suffix && !/^\s/.test(item.suffix) ? " " : "") + item.suffix;
    } catch (err) {
      if (controller.signal.aborted || this.prompts[0] !== item) return;
      this.restorePrompts();
      this.setStatus(null);
      toast(t("Rewrite failed. Your original draft was restored. Check Settings or turn auto-rewrite off."), "cautionary", 6000);
    } finally {
      if (this.rewriteRequest === controller) {
        this.rewriteRequest = null;
        this.flushPrompts();
      }
    }
  }

  restorePrompts() {
    this.rewriteRequest?.abort();
    this.rewriteRequest = null;
    this.pasting = false;
    clearTimeout(this.promptTimer);
    this.promptTimer = null;
    if (!this.prompts.length) return;
    this.el.compose.value = this.draftText();
    this.prompts = [];
    this.updateAnswer();
    this.grow();
    this.saveDraft();
  }

  promptReady() {
    if (!this.parsed || this.replying || this.trust || this.trustAction || this.answer?.hidden === false) return false;
    const term = this.term, buf = term.buffer.active;
    const lines = [];
    for (let i = term.rows - 1; i >= 0 && lines.length < 8; i--) {
      const line = buf.getLine(buf.baseY + i)?.translateToString(true).trim();
      if (line) lines.push(line);
    }
    // Menu cursors share the prompt glyph. Never submit a queued message as a menu choice.
    const menu = /to add notes|to submit answer|navigate questions|esc (?:to )?cancel|enter (?:to )?(confirm|select)|trust this folder|^[❯›>]\s*\d+\./i;
    if (!lines.length || lines.slice(0, 4).some((l) => menu.test(l))) return false;
    if (lines.some((l) => /^[❯›](?:\s|$)/.test(l))) return true;
    const agent = agentOf(sessionInfo(this.name));
    if (agent === "claude" || agent === "codex") return false;
    if (windowsLocal && !onLinux(this.name) && agent === "shell") return /^PS .+>/.test(lines[0]);
    return lines.some((l) => /^[>»$#](?:\s|$)/.test(l)) || (agent === "shell" && term.modes.bracketedPasteMode);
  }

  flushPrompts(settled = false) {
    const sock = this.ws;
    if (!this.prompts.length || this.promptTimer || this.rewriteRequest) return;
    const item = this.prompts[0];
    if (item.provider && item.provider !== rewriteProvider()) {
      this.restorePrompts();
      this.setStatus(null);
      return;
    }
    if (sock?.readyState !== WebSocket.OPEN || !this.promptReady()) {
      if (item.awaitDecision) { item.awaitDecision = false; this.updateAnswer(); }
      const n = this.prompts.length;
      this.setStatus(item.steer ? (coarse ? t("{n} queued to steer · tap to edit", { n }) : t("{n} queued to steer · click to edit", { n }))
        : coarse ? t("{n} queued · tap to edit", { n }) : t("{n} queued · click to edit", { n }));
      return;
    }
    // Antigravity has no reliable recall after Enter. Hold the actual queued draft
    // locally while its busy footer is visible, and release it on the next idle prompt.
    const session = sessionInfo(this.name);
    if (!item.decided && !item.steer && item.withEnter && agentOf(session) === "gemini" &&
        !session.immediate && /esc (?:to )?(?:interrupt|stop)\b/i.test(this.screenTail().slice(-4).join(" "))) {
      item.awaitDecision = true;
      this.setStatus(null);
      this.updateAnswer();
      return;
    }
    if (item.awaitDecision) { item.awaitDecision = false; this.updateAnswer(); }
    // A redraw may split the selected row and its confirmation footer across frames.
    if (!settled) {
      this.promptTimer = setTimeout(() => {
        this.promptTimer = null;
        this.flushPrompts(this.ws === sock);
      }, 100);
      return;
    }
    this.setStatus(null);
    if (item.provider && !item.edited) return this.rewrite(item);
    const { text, withEnter } = item;
    const agent = agentOf(sessionInfo(this.name));
    this.pasting = true;
    this.sendInput(`\x1b[200~${item.edited || text}\x1b[201~`);
    // Keep the paste, Enter and optional steer together even with rapid submissions.
    this.promptTimer = setTimeout(() => {
      if (this.ws !== sock || sock.readyState !== WebSocket.OPEN) {
        this.restorePrompts();
        toast(t("Connection changed after paste. Check Terminal before resending."), "cautionary");
        return;
      }
      if (this.trust || this.answer?.hidden === false) {
        this.restorePrompts();
        this.setStatus(null);
        return;
      }
      const steer = item.steer;
      // Codex Enter steers. Antigravity Alt+M uses the alternate delivery mode.
      const alternate = steer && agent === "gemini" && !sessionInfo(this.name)?.immediate;
      if (withEnter) this.sendInput(alternate ? "\x1bm" : "\r");
      this.pasting = false;
      this.prompts.shift();
      this.dismissedHint = !!steer;
      this.updateAnswer();
      this.saveDraft();
      this.promptTimer = setTimeout(() => {
        if (steer && agent === "claude" && !this.trust && this.answer?.hidden !== false &&
            this.ws === sock && sock.readyState === WebSocket.OPEN) this.sendInput("\x18\x13");
        this.promptTimer = null;
        this.flushPrompts();
      }, steer ? 320 : 100);
    }, 80);
  }

  loadDraft() {
    this.el.compose.value = (this.name && localStorage.getItem(`draft:${this.name}`)) || "";
    this.grow();
  }

  sendCompose(withEnter, steer = false) {
    const c = this.el.compose;
    let text = c.value;
    if (this.mode === "chat" && this.answer?.hidden === false) return this.reply(text, withEnter);
    if (steer && (!text.trim() && !this.uploads.length || this.trust)) return;
    if (this.uploads.length) {
      // same text the phone ends up with: each uploaded path typed into the message
      text += (text && !/\s$/.test(text) ? " " : "") + this.uploads.map((u) => u.path + " ").join("");
      this.clearUploads();
    }
    if (this.mode === "chat" && this.trust && !text) return;
    const queued = this.mode === "chat" && text && (withEnter || this.trust);
    if (text && !queued && this.ws?.readyState !== WebSocket.OPEN) {
      c.value = text; // keep it (with any upload paths) rather than send into a closed socket
      this.grow();
      this.saveDraft();
      toast(t("Not connected. Your message is kept; send it again once reconnected."), "cautionary", 4000);
      return;
    }
    if (text) {
      if (queued) {
        const source = c.value;
        const rewrite = withEnter && AGENTS.includes(agentOf(sessionInfo(this.name))) &&
          source.trim() && !/^(?:[\/!$]|```|(?:y|n|yes|no|네|아니요|확인|취소|\d+)$)/i.test(source.trim());
        this.prompts.push({ text, steer, withEnter, source, suffix: text.slice(source.length),
          provider: rewrite ? rewriteProvider() : "" });
      }
      else this.sendInput(`\x1b[200~${text}\x1b[201~`);
      c.value = "";
      this.grow();
      this.saveDraft();
    }
    if (queued) this.flushPrompts();
    else if (withEnter && !(this.mode === "chat" && this.prompts.length)) {
      const sock = this.ws;
      setTimeout(() => { if (sock && this.ws === sock) this.sendInput("\r"); }, text ? 80 : 0);
      if (steer && agentOf(sessionInfo(this.name)) === "claude") setTimeout(() => { if (sock && this.ws === sock) this.sendInput("\x18\x13"); }, 400);
    }
    buzz();
  }

  insertAtCursor(text) {
    const c = this.el.compose;
    const start = c.selectionStart ?? c.value.length;
    const end = c.selectionEnd ?? c.value.length;
    const before = c.value.slice(0, start);
    const pad = before && !/\s$/.test(before) ? " " : "";
    c.value = before + pad + text + c.value.slice(end);
    const pos = (before + pad + text).length;
    c.setSelectionRange(pos, pos);
    this.grow();
    this.saveDraft();
  }

  async uploadFiles(files) {
    const list = [...files];
    for (const [i, raw] of list.entries()) {
      toast(list.length > 1 ? t("Uploading {i} of {n}…", { i: i + 1, n: list.length }) : t("Uploading…"), "normal", 60000);
      try {
        const file = await shrinkImage(raw);
        const fd = new FormData();
        fd.append("file", file, file.name || "pasted.png");
        const { path } = await api(pcApi(onLinux(this.name) && "linux", "/api/upload"), { method: "POST", body: fd });
        if (this.desktop) this.addUpload(path, file); else this.insertAtCursor(path + " ");
      } catch (err) {
        toast(err.message, "negative", 4000);
        return;
      }
    }
    toast(list.length > 1 ? t("{n} files attached", { n: list.length }) : this.desktop ? t("File attached") : t("Attached · path added to your message"), "positive");
  }

  addUpload(path, file) {
    this.uploads.push({ path, name: path.split("/").pop(), url: /^image\//.test(file.type) ? URL.createObjectURL(file) : "" });
    this.renderUploads();
  }

  clearUploads() {
    this.uploads.forEach((u) => u.url && URL.revokeObjectURL(u.url));
    this.uploads = [];
    this.renderUploads();
  }

  renderUploads() {
    const box = this.el.chips;
    if (!box) return;
    box.hidden = !this.uploads.length;
    box.innerHTML = this.uploads.map((u, i) => `<span class="up-chip" title="${esc(u.path)}">${u.url ? `<img src="${u.url}" alt="">` : I.file}<span>${esc(u.name)}</span><button type="button" class="icon-btn" data-rm="${i}" aria-label="${t("Remove {name}", { name: esc(u.name) })}">${I.close}</button></span>`).join("");
  }

  /* chat */
  sendOther(row) {
    const input = row.querySelector("input");
    input.blur(); // commits an IME syllable still being composed
    const text = input.value.trim(), sock = this.ws;
    if (!text) return;
    // The text stays in the field until the card goes away, so a dropped socket only needs a notice.
    const lost = () => toast(t("Connection dropped. Your text is still in the box; check Terminal, then Send again."), "cautionary", 5000);
    if (sock?.readyState !== WebSocket.OPEN) return lost();
    const steps = [...JSON.parse(row.dataset.keys), `\x1b[200~${text}\x1b[201~`, "\r"];
    let stopped = false;
    steps.forEach((k, i) => setTimeout(() => {
      if (stopped) return;
      if (this.ws !== sock || sock.readyState !== WebSocket.OPEN) { stopped = true; return lost(); }
      this.sendInput(k);
    }, i * 160));
    setTimeout(() => this.loadChat(true), steps.length * 160 + 350);
    buzz();
  }

  // Gemini asks for trust before creating a transcript. Use xterm's current
  // screen on both tmux and ConPTY, including wrapped lines and cursor redraws.
  trustScreen() {
    if (!this.parsed || this.ws?.readyState !== WebSocket.OPEN || agentOf(sessionInfo(this.name)) !== "gemini") return null;
    const buf = this.term.buffer.active, lines = [];
    for (let i = this.term.rows - 1; i >= 0; i--) {
      const line = buf.getLine(buf.baseY + i)?.translateToString(true).trim();
      if (line) lines.unshift(line);
      if (lines.length === 4 && !/enter\s+(?:to\s+)?confirm/i.test(lines.join(" "))) return null;
      if (/^Accessing workspace:/i.test(line)) break;
    }
    const screen = lines.join(" ");
    const workspace = screen.match(/^Accessing workspace:\s+(.+?)\s+Do you trust the contents of this project\?/i);
    const choices = screen.match(/([>❯›]?)\s*Yes, I trust this folder\s+([>❯›]?)\s*No, exit\s+.*?Navigate\s+·\s+enter (?:to )?Confirm\b/i);
    if (!workspace || !choices || !!choices[1] === !!choices[2]) return null;
    return { folder: workspace[1], cursor: choices[1] ? "yes" : "no" };
  }

  clearTrust() {
    this.trustAction = null;
    if (!this.trust) return;
    this.trust = null;
    this.el.chat.classList.remove("trust-open");
    this.el.foot.replaceChildren();
  }

  updateTrust() {
    const screen = this.trustScreen();
    if (!screen) { this.clearTrust(); return; }
    if (this.trust?.folder === screen.folder) return;
    this.clearTrust();
    this.closeAnswer();
    this.trust = screen;
    this.el.chat.classList.add("trust-open");
    this.el.foot.innerHTML = `<div class="approval" role="group" aria-label="${t("Gemini folder trust")}">
      <div class="t-label1">${t("Gemini · Do you trust this folder?")}</div>
      <p><strong dir="auto">${esc(screen.folder)}</strong></p>
      <p>${t("Antigravity CLI requires permission to read, edit, and execute files here.")}</p>
      <div class="opts"><button class="key opt" data-trust="yes">${t("Yes, I trust this folder")}</button>
      <button class="key opt" data-trust="no">${t("No, exit")}</button></div>
      <button class="key" data-view="term">${t("Open Terminal")}</button></div>`;
    this.el.chat.scrollTop = this.el.chat.scrollHeight;
  }

  async answerTrust(choice) {
    const sock = this.ws, card = this.trust;
    if (!card || this.trustAction) return;
    this.trustAction = card;
    const buttons = this.el.foot.querySelectorAll("[data-trust]");
    buttons.forEach(b => b.disabled = true);
    try {
      // Confirm only after the CLI itself shows the requested row selected.
      for (let i = 0; i < 50; i++) {
        if (this.ws !== sock || this.trustAction !== card || this.mode !== "chat") return;
        const screen = this.trustScreen();
        if (!screen || screen.folder !== card.folder) return;
        if (screen.cursor === choice) {
          if (choice === "no" && this.prompts.length) {
            this.restorePrompts();
            this.setStatus(null);
          }
          this.sendInput("\r");
          await new Promise(resolve => setTimeout(resolve, 500));
          return;
        }
        if (!i) this.sendInput(choice === "yes" ? "\x1b[A" : "\x1b[B");
        await new Promise(resolve => setTimeout(resolve, 40));
      }
      toast(t("Gemini did not change selection. Check Terminal."), "cautionary");
    } finally {
      if (this.trustAction === card) {
        this.trustAction = null;
        buttons.forEach(b => b.disabled = false);
      }
    }
  }

  bindChat() {
    if (onWindows) this.el.list.addEventListener("contextmenu", e => {
      const link = e.target.closest("a[data-project-file]");
      if (link) { e.preventDefault(); openProjectFile(link.href); }
    });
    this.el.list.addEventListener("click", e => {
      const copy = e.target.closest("[data-copy]");
      if (copy) {
        const text = copy.dataset.copy ? this.messages[copy.dataset.copy].text.replace(DEBATE_STEP, "") : copy.nextElementSibling.textContent;
        navigator.clipboard.writeText(text).then(() => toast(t("Copied"), "positive"),
          () => toast(t("Clipboard needs HTTPS. Select the text instead."), "cautionary"));
        return;
      }
      const link = e.target.closest("a[data-project-file]");
      if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        (onWindows ? openOnPc : openProjectFile)(link.href);
        return;
      }
      const button = e.target.closest("[data-preview]");
      if (!button) return;
      const img = new Image();
      img.className = "chat-image";
      img.referrerPolicy = "no-referrer";
      img.alt = t("Image preview");
      img.src = button.dataset.preview;
      button.previousElementSibling.append(img);
      button.remove();
    });
    this.el.foot.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      buzz();
      if (b.dataset.trust) this.answerTrust(b.dataset.trust);
      else if (b.dataset.view) this.hooks.view?.(b.dataset.view);
      else if (b.dataset.send) this.sendInput(b.dataset.send);
      else if (b.dataset.keys) {
        // arrow steps are spaced like the key bar's sendKeys; then re-read the prompt from the screen
        const steps = JSON.parse(b.dataset.keys);
        steps.forEach((k, i) => setTimeout(() => this.sendInput(k), i * 160));
        setTimeout(() => this.loadChat(true), steps.length * 160 + 350);
      } else if (b.dataset.otherSend) this.sendOther(b.closest(".other-row"));
    });
    // "Type something else": typed in the card; Enter or Send moves to that row, pastes the text, presses Enter
    this.el.foot.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing && e.target.matches(".other-in")) { e.preventDefault(); this.sendOther(e.target.closest(".other-row")); }
    });
    // subagent bubbles: click opens (desktop: a pane, phone: a read-only overlay); desktop drags one onto a pane
    const subs = this.el.subs = $(".subs", this.el.chat);
    if (subs) {
      subs.addEventListener("click", (e) => { const b = e.target.closest("[data-sub]"); if (b) this.hooks.openSub?.(this.subs[+b.dataset.sub]); });
      subs.addEventListener("dragstart", (e) => {
        const b = e.target.closest?.("[data-sub]");
        if (!b) return;
        e.dataTransfer.setData(SUB_MIME, JSON.stringify(this.subs[+b.dataset.sub]));
        e.dataTransfer.effectAllowed = "copy";
      });
    }
    this.el.chat.addEventListener("toggle", (e) => {
      const d = e.target;
      if (d.dataset && d.dataset.key) d.open ? this.openGroups.add(d.dataset.key) : this.openGroups.delete(d.dataset.key);
    }, true);
  }

  resetChat() {
    this.el.list.innerHTML = "";
    this.el.foot.innerHTML = "";
    this.openGroups.clear();
    this.chatVersion = "";
    this.subInfo = null;
    this.renderSubs([]);
  }

  renderSubs(list) {
    this.subs = list;
    if (!this.el.subs) return;
    const html = list.map((b, i) => `<button type="button" class="sub-b${b.running ? " on" : ""}" data-sub="${i}" draggable="${this.desktop}" title="${esc(b.title)}">
      <span class="t">${agentIcon(b.agent)} ${esc(b.title)}</span><span class="m">${b.running ? "<i></i>" + t("Running") : t("Done")}${subModel(b) ? ` · ${esc(subModel(b))}` : ""}</span></button>`).join("");
    if (html === this.subsHTML) return;
    this.subsHTML = html;
    this.el.subs.innerHTML = html;
    this.el.subs.hidden = !list.length;
  }

  renderChat(messages) {
    this.messages = messages;
    const scope = this.past ? (this.past.host || this.past.sub ? null :
      {agent:this.past.agent, sid:this.past.id, profile:this.past.profile || "", ...(this.past.pc ? {pc:this.past.pc} : {})}) :
      this.name && !sessionInfo(this.name)?.host ? {session:bare(this.name), ...(onLinux(this.name) ? {pc:"linux"} : {})} : null;
    const html = [];
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (m.kind === "tool") {
        const group = [m];
        while (i + 1 < messages.length && messages[i + 1].kind === "tool") group.push(messages[++i]);
        const key = `${m.ts}|${m.name}`;
        if (group.length <= 2) { html.push(`<div class="tools">${group.map(toolRow).join("")}</div>`); continue; }
        const errs = group.filter((t) => t.error).length;
        const last = group[group.length - 1];
        html.push(`<details class="tools" data-key="${esc(key)}"${this.openGroups.has(key) ? " open" : ""}><summary>${t("{n} tool calls", { n: group.length })}${errs ? " · " + t("{n} failed", { n: errs }) : ""} · <b>${esc(last.name)}</b> ${esc(last.text)}</summary>${group.map(toolRow).join("")}</details>`);
      } else if (m.kind === "user") {
        const round = debateRound(m.text);
        if (round) { html.push(`<div class="note">${t("Round {n}", { n: round })}</div>`); continue; }
        const previews = (m.previews || []).map(src => `<img class="chat-image" loading="lazy" src="${esc(src)}" alt="${t("Attached image")}">`).join("");
        const img = m.images ? `<span class="img">📷 ${m.images > 1 ? t("{n} images", { n: m.images }) : t("image")}</span>${m.text ? "\n" : ""}` : "";
        html.push(`<div class="bubble me">${img}${previews}${inline(esc(m.text), scope, false)}</div>`);
        if (m.text) html.push(copyButton(t("Copy message"), i).replace("copy-b", "copy-b me"));
        if (m.fb) html.push(fbHTML(m.fb, `fb|${m.ts}|${i}`, this.openGroups));
      } else if (m.kind === "assistant") {
        html.push(`<div class="bubble ai md">${md(m.text.replace(DEBATE_STEP, ""), scope)}</div>${copyButton(t("Copy message"), i)}`);
      } else if (m.kind === "note") {
        html.push(`<div class="note">${esc(SERVER_NOTES[m.text] || m.text)}</div>`);
      }
    }
    this.el.list.innerHTML = html.join("") ||
      `<div class="empty"><div class="t-headline2">${t("No messages yet")}</div><div class="t-body2">${t("Send Claude a message below.")}</div></div>`;
  }

  renderFoot(status, ch) {
    this.updateTrust();
    if (this.trust) return;
    const st = status && status.state;
    let html = "";
    if (ch && ch.options && ch.options.length) html = choicesHTML(ch);
    else if (st === "running") html = `<div class="typing"><i></i><i></i><i></i><span>${t("Working…")}</span></div>`;
    else if (st === "waiting") {
      html = `<div class="approval"><div class="t-label1">${t("Needs approval")}</div><p>${esc(status.message || t("Claude is waiting for your permission."))}</p>
        <div class="row">${[["1", "1"], ["2", "2"], ["3", "3"], [t("Esc · No"), "\x1b"]].map(([l, k]) => `<button class="key" data-send="${esc(k)}">${esc(l)}</button>`).join("")}
        <button class="key" data-view="reader">${t("See options")}</button></div></div>`;
    }
    // Compare serialized forms: esc's &#39; never round-trips, so a raw compare re-rendered (and wiped the Other field) every poll.
    const next = document.createElement("template"), foot = this.el.foot;
    next.innerHTML = html;
    if (foot.innerHTML === next.innerHTML) return;
    const old = foot.querySelector(".other-in"), focused = old && document.activeElement === old;
    foot.innerHTML = html;
    const now = old?.value && foot.querySelector(".other-in");
    if (now) { now.value = old.value; if (focused) now.focus(); }
  }

  async loadChat(force) {
    const name = this.name, past = this.past, chat = this.el.chat;
    if (!(name || past) || this.mode !== "chat" || this.chatBusy) return;
    if (!force && selectingIn(chat)) return;
    // unchanged transcripts are cheap, but there's no need to ask every second while idle
    if (!force && ++this.chatTick % 2 && !this.subInfo?.running && !(state.sessions.find((s) => s.name === name)?.status?.state === "running")) return;
    const coach = chatCoach(past, name);
    this.chatBusy = true;
    try {
      const url = past
        ? pcApi(past.pc, `/api/${past.sub ? "subagents" : "history"}/${past.agent}/${encodeURIComponent(past.id)}/chat`)
        : `/api/sessions/${encodeURIComponent(name)}/chat`;
      const query = past ? conversationScope(past) : new URLSearchParams();
      query.set("since", force ? "" : this.chatVersion);
      if (coach !== null) {
        query.set("fb", "1");
        query.set("coach", coach);
      }
      const data = await api(`${url}?${query}`);
      if (name !== this.name || past !== this.past || this.mode !== "chat" || coach !== chatCoach(past, name)) return;
      if (!force && selectingIn(chat)) return; // a selection begun while this request was on its way
      const stick = force || atBottom(chat);
      this.renderFoot(data.status, data.choices);
      if (past?.sub) this.subInfo = data.sub || this.subInfo;
      else if (!past) {
        const subs = (data.subagents || []).map((b) => (onLinux(name) ? { ...b, pc: "linux" } : b));
        this.renderSubs(subs); this.hooks.subs?.(subs);
      }
      if (!data.same) {
        this.chatVersion = data.version;
        if (!data.transcript) {
          const live = sessionInfo(name);
          const agent = past?.agent || live?.agent;
          const who = { claude: "Claude", codex: "Codex", gemini: "Gemini" }[agent];
          const other = windowsLocal ? t("Check Terminal for sign-in or approval prompts.") :
            this.desktop ? t("Try the Terminal view.") : t("Try the Reader view.");
          const asking = !past && live?.debate && isMain(live);
          const [head, body] = asking ? [t("What should they debate?"), t("Type your question below. Main asks first if something is missing, then Claude, Codex and Antigravity start.")]
            : who ? [t("No messages yet"), t("Start chatting with {who} below; the conversation shows up here once {who} writes it.", { who })]
            : agent === "shell" ? [t("Shell session"), t("A plain shell has no chat.")]
            : [t("No conversation here"), t("This session isn't running Claude, Codex or Gemini, or it hasn't written a transcript yet.")];
          this.el.list.innerHTML = `<div class="empty"><div class="t-headline2">${head}</div><div class="t-body2">${esc(body)} ${asking ? "" : other}</div></div>`;
        } else this.renderChat(data.messages);
      }
      if (stick) chat.scrollTop = chat.scrollHeight;
      this.hooks.chatLoaded?.();
    } catch (err) {
      // the status pill covers live sessions; a past one has nothing else to show the error
      if (past && past === this.past && coach === chatCoach(past, name)) this.el.list.innerHTML = `<div class="empty"><div class="t-headline2">${t("Can't open this conversation")}</div><div class="t-body2">${esc(err.message)}</div></div>`;
    }
    finally {
      this.chatBusy = false;
      if (name === this.name && past === this.past && coach !== chatCoach(past, name)) this.loadChat(true);
    }
  }
}

/* A numbered choice prompt on the session's screen (server: screen_choices) as buttons with the full option text.
   Verified on Claude Code 2.1.352: a number key picks a single choice (or toggles a multi-select row) wherever the
   cursor is; Submit/Next and a "Type something" row are reached with ↓/↑ from the cursor. */
function choicesHTML(ch) {
  const move = (to) => Array(Math.abs(to - ch.cursor)).fill(to > ch.cursor ? "\x1b[B" : "\x1b[A");
  const btn = (label, keys, cls = "", extra = "") =>
    `<button class="key${cls}" data-keys="${esc(JSON.stringify(keys))}"${extra}>${esc(label)}</button>`;
  const opts = ch.options.map((o, i) => o.other
    ? `<div class="other-row" data-keys="${esc(JSON.stringify(move(i)))}"><input class="other-in" placeholder="${esc(`${o.n}. ${o.label}…`)}" aria-label="${esc(o.label)}" enterkeyhint="send"><button class="key accent" data-other-send="1">${t("Send")}</button></div>`
    : o.keys ? btn(o.label, o.keys, " opt") // an unnumbered list: arrows from the cursor, then Enter
    : btn(`${o.n}. ${"checked" in o ? (o.checked ? "☑ " : "☐ ") : ""}${o.label}`, [String(o.n)], o.checked ? " opt on" : " opt", ` aria-pressed="${!!o.checked}"`));
  const submit = ch.multi && ch.submit ? btn(ch.submit, [...move(ch.options.length), "\r"], " accent") : "";
  return `<div class="approval"><div class="t-label1">${ch.multi ? t("Choose any") : t("Choose one")}</div><p>${esc(ch.title || "")}</p>
    <div class="opts">${opts.join("")}</div>
    <div class="row">${submit}<button class="key" data-send="\x1b">${t("Esc · Cancel")}</button><button class="key" data-view="reader">${t("See options")}</button></div></div>`;
}

/* ------------------------------------------------------------ Agent PC */
const pcsDialog = $("#pcs-dialog"), pcsList = $("#pcs-list"), pcsAll = $("#pcs-all");
const pcsStatus = $("#pcs-status"), macDialog = $("#mac-dialog"), macInput = $("#mac-address");
const pcsLink = $("#setup-pcs");
let pcsHost, pcsData, pcsRequest, pcsTimer;

function pcsChoice() {
  if (!pcsData) return pcsRequest ? t("Checking…") : t("Unavailable");
  return pcsData.default || (pcsData.active ? t("Auto · {name}", { name: pcsData.active }) : t("Auto"));
}
function pcsMenuItems() {
  return pcsHost ? [{ icon: I.monitor, label: t("Agent PC"), desc: pcsChoice(), dialog: true, onClick: openPcs }] : [];
}
function renderPcsLink() {
  pcsLink.hidden = !pcsHost;
  $("b", pcsLink).textContent = pcsLink.title = pcsChoice();
}
function syncPcsHost() {
  // One snapshot for Settings. The sessions poll must not trigger more probes.
  const host = windowsLocal ? linuxServer : "local";
  if (host === pcsHost) return;
  pcsHost = host;
  pcsRequest?.abort();
  pcsRequest = pcsData = null;
  macDialog.close();
  pcsDialog.close();
  if (host) requestPcs();
  renderPcsLink();
}

function renderPcs() {
  if (!pcsDialog.open || !pcsData) return;
  const {pcs, default: pinned, active} = pcsData;
  const all = pcsAll.getAttribute("aria-expanded") === "true";
  const cutoff = Date.now() - 30 * 86400e3;
  const recent = pcs.filter(p => {
    const seen = Date.parse(p.last_seen);
    return p.online || !Number.isFinite(seen) || seen >= cutoff;
  });
  pcsAll.hidden = recent.length === pcs.length;
  pcsAll.textContent = all ? t("Show fewer") : t("Show all ({n})", { n: pcs.length });
  function option(name, detail, actions = "") {
    return `<div class="cell">
      <label><input type="radio" name="agent-pc" id="pcs-radio-${esc(name)}" value="${esc(name)}" ${name === pinned ? "checked" : ""}>
        <span class="body"><span class="label"><span>${esc(name || t("Auto"))}</span>
          ${name && name === active ? `<span class="badge brand">${t("Active")}</span>` : ""}
        </span><span class="desc">${detail}</span></span>
      </label>${actions}</div>`;
  }
  const rows = (all ? pcs : recent).map(p => {
    const name = esc(p.name);
    const dot = `<i class="dot${p.online ? " online" : ""}"></i>`;
    let detail = p.online ? (p.ready ? t("Ready") : t("Helper not installed")) : t("Offline");
    if (p.idle != null) {
      const i = Math.floor(p.idle);
      detail += " · " + (i < 60 ? t("used {n}s ago", { n: i }) : i < 3600 ? t("used {n}m ago", { n: Math.floor(i / 60) }) : t("used {n}h ago", { n: Math.floor(i / 3600) }));
    }
    let actions = "";
    if (!p.online && p.mac) {
      actions = p.waking ? `<span class="badge cautionary">${t("Waking…")}</span>` :
        `<button class="btn sm outlined primary" id="pcs-wake-${name}" data-wake="${name}" aria-label="${t("Wake {name}", { name })}">${t("Wake")}</button>`;
    }
    actions += p.mac
      ? `<button class="icon-btn" id="pcs-mac-${name}" data-mac="${name}" title="${t("Edit MAC address for {name}", { name })}" aria-label="${t("Edit MAC address for {name}", { name })}">${I.edit}</button>`
      : `<button class="chip" id="pcs-mac-${name}" data-mac="${name}" aria-label="${t("Add MAC address for {name}", { name })}">${t("Add MAC")}</button>`;
    return option(p.name, dot + detail, actions);
  });
  const focus = pcsList.contains(document.activeElement) ? document.activeElement.id : "";
  pcsList.innerHTML = option(null, t("PC you used last")) + rows.join("");
  if (focus) document.getElementById(focus)?.focus({preventScroll:true});
}

async function requestPcs(path = "", body) {
  // A write supersedes a slow probe. Never let a poll overwrite a pending change.
  if (pcsRequest && (!path || pcsList.inert)) return;
  pcsRequest?.abort();
  const request = pcsRequest = new AbortController();
  const savingMac = path.endsWith("/mac");
  if (path || !pcsData) {
    pcsStatus.classList.remove("negative");
    pcsStatus.textContent = !path ? t("Checking PCs…") : path.endsWith("/wake") ? t("Sending wake request…") : t("Saving…");
  }
  pcsList.inert = !!path;
  if (savingMac) $("#mac-error").textContent = "";
  $("#mac-save").disabled = savingMac;
  try {
    const data = await api(pcApi(windowsLocal, "/api/pcs" + path), {
      method: path ? "POST" : "GET", body: JSON.stringify(body), signal: request.signal,
    });
    if (request.signal.aborted) return;
    if (!Array.isArray(data?.pcs)) throw new Error(t("PC status unavailable."));
    pcsData = data;
    pcsStatus.classList.remove("negative");
    pcsStatus.textContent = data.pcs.length ? "" : t("No Windows PCs found.");
    if (savingMac) macDialog.close();
  } catch (err) {
    if (request.signal.aborted) return;
    if (savingMac && macDialog.open) {
      $("#mac-error").textContent = err.message;
      pcsStatus.textContent = "";
    } else {
      pcsStatus.classList.add("negative");
      pcsStatus.textContent = err.message;
      if (path && !pcsDialog.open) toast(err.message, "negative");
    }
  } finally {
    if (!request.signal.aborted) {
      pcsRequest = null;
      pcsList.inert = false;
      $("#mac-save").disabled = false;
      renderPcsLink();
      renderPcs();
    }
  }
}
function openPcs() {
  pcsAll.setAttribute("aria-expanded", "false");
  pcsList.replaceChildren();
  pcsAll.hidden = true;
  pcsDialog.showModal();
  renderPcs();
  requestPcs();
  pcsTimer = setInterval(() => {
    if (pcsDialog.open && !document.hidden) requestPcs();
  }, 10000);
}
setIcon("#pcs-close", I.close);
pcsLink.insertAdjacentHTML("beforeend", I.chevronR);
pcsLink.addEventListener("click", openPcs);
$("#pcs-close").onclick = () => pcsDialog.close();
pcsDialog.onclose = () => clearInterval(pcsTimer);
pcsAll.onclick = () => {
  pcsAll.setAttribute("aria-expanded", String(pcsAll.getAttribute("aria-expanded") !== "true"));
  renderPcs();
};
pcsList.onchange = e => requestPcs("/default", {name:e.target.value || null});
pcsList.onclick = e => {
  const button = e.target.closest("button");
  if (!button) return;
  const {wake, mac} = button.dataset;
  if (wake) return requestPcs(`/${encodeURIComponent(wake)}/wake`);
  macInput.value = pcsData.pcs.find(p => p.name === mac).mac || "";
  macInput.dataset.pc = mac;
  $("#mac-form label").textContent = t("MAC address for {name}", { name: mac });
  $("#mac-error").textContent = "";
  macDialog.showModal();
};
$("#mac-cancel").onclick = () => macDialog.close();
$("#mac-form").onsubmit = e => {
  e.preventDefault();
  requestPcs(`/${encodeURIComponent(macInput.dataset.pc)}/mac`, {mac:macInput.value.trim()});
};

/* ------------------------------------------------------------ Language Coach */
const COACH_KEY = "languageCoachId";
const coachId = () => localStorage.getItem(COACH_KEY) || "";
const fbOn = () => localStorage.getItem("englishFb") === "1";
const coachState = () => fbOn() ? t("On") : t("Off");
// Windows app: the coach runs on the Linux server, so only Linux sessions get feedback
const chatCoach = (past, name) => (!windowsLocal || (past ? past.pc : onLinux(name))) && fbOn() && !past?.sub ? coachId() : null;
const coachApi = (path) => pcApi(windowsLocal, path);
const coachDialog = $("#coach-dialog");
const coachForm = $("#coach-form");
const coachFields = $("#coach-fields");
const coachStatus = $("#coach-status");
const coachSubmit = $("#coach-submit");
const coachDisable = $("#coach-disable");
const coachProvider = $("#coach-provider");
const coachModel = $("#coach-model");
const coachLanguage = $("#coach-language");
const coachDetail = $("#coach-detail");
const coachTranslate = $("#coach-translate");
const coachSaveErrors = $("#coach-save-errors");
const coachDirectory = $("#coach-directory");
const coachOptions = [...coachProvider.options].map((option) => ({ option, name: option.textContent }));
const COACH_MODEL_DEFAULTS = { claude: "haiku", codex: t("Codex CLI default"), gemini: "gemini-3.8-flash" };
const COACH_DIRECTORY_DEFAULT = "~/EnglishStudy";
let coachRequest;
let coachModels;
let previousCoachProvider;
let savedCoachDirectory;

function coachMenuItem() {
  return { icon: I.text, label: t("Language Coach · {state}", { state: coachState() }), desc: t("English feedback settings"), dialog: true, onClick: openCoach };
}

function renderCoachState() {
  $("#setup-coach-status").textContent = coachState();
  coachSubmit.textContent = fbOn() ? t("Save settings") : t("Turn on");
  coachDisable.hidden = !fbOn();
}

function updateCoachChats() {
  renderCoachState();
  const chats = desk.on ? desk.panes.slice(0, desk.preset).map((pane) => pane.s) : [M, SUBV];
  for (const s of chats) if (s.mode === "chat" && !s.past?.sub) s.loadChat(true);
}

function setFb(on) {
  localStorage.setItem("englishFb", on ? "1" : "0");
  updateCoachChats();
  coachChanged = Date.now();
  api(coachApi("/api/coach/active"), { method: "POST", body: JSON.stringify({ on, coach: coachId() }) }).catch(() => {});
}

// every device follows the coach choice kept on the (Linux) server
let coachChanged = 0;
function syncCoach(shared) {
  if (shared === undefined || Date.now() - coachChanged < 10000) return; // an older server, or our own change is still on its way
  if (shared === null) { if (fbOn()) setFb(true); return; } // nothing shared yet: this device's choice becomes it
  if (shared.on === fbOn() && shared.coach === coachId()) return;
  localStorage.setItem(COACH_KEY, shared.coach);
  localStorage.setItem("englishFb", shared.on ? "1" : "0");
  updateCoachChats();
}

function setCoachStatus(message, warning = false) {
  coachStatus.textContent = message;
  coachStatus.classList.toggle("coach-warning", warning);
}

function updateCoachFields() {
  const modelDefault = COACH_MODEL_DEFAULTS[coachProvider.value];
  coachModel.placeholder = modelDefault;
  $("#coach-model-default").textContent = t("Default model · {name}", { name: modelDefault });
  $("#coach-folder").hidden = !coachSaveErrors.checked;
  coachSubmit.disabled = coachFields.disabled || coachProvider.selectedOptions[0].disabled;
}

async function openCoach() {
  if (coachDialog.open) return;
  coachRequest?.abort();
  coachRequest = new AbortController();
  const { signal } = coachRequest;
  const id = coachId();
  const getSettings = (coach) => api(coachApi(`/api/coach?${new URLSearchParams({ coach })}`), { signal });
  renderCoachState();
  coachFields.disabled = true;
  coachFields.hidden = true;
  coachSubmit.disabled = true;
  setCoachStatus(t("Loading coach settings…"));
  coachDialog.showModal();
  $(".coach-body").scrollTop = 0;
  try {
    let recovered = false;
    let result;
    try {
      result = await getSettings(id);
    } catch (err) {
      if (!id || err.status !== 404) throw err;
      result = await getSettings("");
      recovered = true;
    }
    if (signal.aborted) return;
    const { settings, providers } = result;
    for (const { option, name } of coachOptions) {
      option.disabled = !providers[option.value];
      option.textContent = `${name}${option.disabled ? t(" (unavailable)") : ""}`;
    }
    const available = coachOptions.find(({ option }) => !option.disabled);
    coachModels = { [settings.provider]: settings.model };
    coachProvider.value = (!id && !fbOn() && !providers[settings.provider] && available)
      ? available.option.value : settings.provider;
    previousCoachProvider = coachProvider.value;
    coachModel.value = coachModels[coachProvider.value] || "";
    coachLanguage.value = settings.language;
    coachDetail.value = settings.detail;
    coachTranslate.checked = settings.translate;
    coachSaveErrors.checked = settings.save;
    savedCoachDirectory = settings.directory || COACH_DIRECTORY_DEFAULT;
    coachDirectory.value = savedCoachDirectory;
    coachFields.disabled = false;
    coachFields.hidden = false;
    $("#coach-provider-help").textContent = providers.gemini ? "" : t("Gemini requires GEMINI_API_KEY on the Domus host.");
    if (!available) setCoachStatus(t("No coach providers are available on the Domus host."), true);
    else if (recovered) setCoachStatus(t("Your saved settings are unavailable. Save a new configuration to resume feedback."), true);
    else if (!providers[coachProvider.value]) setCoachStatus(t("Your saved provider is unavailable. Choose an available provider to update your settings."), true);
    else setCoachStatus("");
    updateCoachFields();
  } catch (err) {
    if (!signal.aborted) setCoachStatus(t("Couldn’t load coach settings. {reason}", { reason: err.message }), true);
  }
}

setIcon("#coach-close", I.close);
$("#setup-coach").insertAdjacentHTML("beforeend", I.chevronR);
$("#setup-coach").addEventListener("click", openCoach);
for (const button of [$("#coach-close"), $("#coach-cancel")]) button.addEventListener("click", () => coachDialog.close());
coachDialog.addEventListener("close", () => {
  if (!coachDialog.open) coachRequest?.abort();
});
coachDisable.addEventListener("click", () => {
  setFb(false);
  coachDialog.close();
});
coachProvider.addEventListener("change", () => {
  coachModels[previousCoachProvider] = coachModel.value;
  previousCoachProvider = coachProvider.value;
  coachModel.value = coachModels[coachProvider.value] || "";
  updateCoachFields();
});
coachSaveErrors.addEventListener("change", updateCoachFields);
coachForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (coachSubmit.disabled) return;
  const { signal } = coachRequest;
  const settings = {
    provider: coachProvider.value,
    model: coachModel.value.trim(),
    language: coachLanguage.value.trim(),
    detail: coachDetail.value,
    translate: coachTranslate.checked,
    save: coachSaveErrors.checked,
    directory: coachSaveErrors.checked ? coachDirectory.value.trim() || COACH_DIRECTORY_DEFAULT : savedCoachDirectory,
  };
  coachFields.disabled = true;
  coachSubmit.disabled = true;
  setCoachStatus(t("Saving coach settings…"));
  try {
    const { id } = await api(coachApi("/api/coach"), { method: "POST", body: JSON.stringify(settings), signal });
    if (signal.aborted || !coachDialog.open) return;
    localStorage.setItem(COACH_KEY, id);
    setFb(true);
    coachDialog.close();
  } catch (err) {
    if (!signal.aborted) setCoachStatus(t("Couldn’t save coach settings. {reason}", { reason: err.message }), true);
  } finally {
    if (!signal.aborted && coachDialog.open) {
      coachFields.disabled = false;
      updateCoachFields();
    }
  }
});
window.addEventListener("storage", (e) => {
  if ([null, COACH_KEY, "englishFb"].includes(e.key)) updateCoachChats();
});

function fbHTML(fb, key, open) {
  if (fb.pending) return `<div class="fb">${t("Checking English…")}</div>`;
  if (fb.error) return `<div class="fb">${t("Feedback unavailable")}</div>`;
  const line = fb.translated ? "🌐 " + esc(fb.summary) : fb.ok ? t("Looks good ✓") : "✎ " + esc(fb.summary);
  const warning = fb.reportError ? `<div class="fb fb-warning">${t("Couldn’t save this correction to your study folder.")}</div>` : "";
  if (!fb.details) return `<div class="fb">${line}</div>${warning}`;
  return `<details class="fb" data-key="${esc(key)}"${open.has(key) ? " open" : ""}><summary>${line} <span class="fb-more">${t("Details")}</span></summary><div class="md">${md(fb.details)}</div></details>${warning}`;
}

function toolRow(t) {
  return `<div class="tool${t.error ? " err" : ""}"><b>${esc(t.name)}</b> ${esc(t.text)}</div>`;
}

// the only chat notes the server words itself; every other note is the agent's or the user's text
const SERVER_NOTES = { "Context compacted": t("Context compacted"), "Background task finished": t("Background task finished") };

// don't wipe a selection the user is making
const selectingIn = (el) => { const sel = getSelection(); return !!sel && !sel.isCollapsed && el.contains(sel.anchorNode); };
/* A selection handle dragged over the top bar or the composer selects everything up to that end of the transcript,
   and the phone can't scroll from there either. So while one end stays put (a drag: Select all moves both), the
   moving end is kept to what the transcript shows, and the transcript scrolls a little instead. */
let selAnchor = null, selScrolled = 0;
document.addEventListener("selectionchange", () => {
  const sel = getSelection(), last = selAnchor;
  selAnchor = sel.rangeCount && !sel.isCollapsed ? [sel.anchorNode, sel.anchorOffset] : null;
  if (!last || !selAnchor || last[0] !== selAnchor[0] || last[1] !== selAnchor[1]) return;
  const box = (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest(".chat, #reader");
  if (!box) return;
  const range = sel.getRangeAt(0), up = range.startContainer === sel.focusNode && range.startOffset === sel.focusOffset;
  const r = box.getBoundingClientRect(), q = range.getBoundingClientRect();
  if (box.contains(sel.focusNode) && (up ? q.top > r.top - 48 : q.bottom < r.bottom + 48)) return;
  if (Date.now() - selScrolled > 60) { selScrolled = Date.now(); box.scrollBy(0, up ? -48 : 48); } // stands in for auto-scroll
  const edge = document.caretRangeFromPoint(up ? r.left + 12 : r.right - 12, up ? r.top + 2 : r.bottom - 2);
  if (edge && box.contains(edge.startContainer)) sel.setBaseAndExtent(sel.anchorNode, sel.anchorOffset, edge.startContainer, edge.startOffset);
});
const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 48;

/* ------------------------------------------------------------ terminal (phone) */
const M = new Sess(
  { term: $("#term"), chat: $("#chat"), list: $("#chat-list"), foot: $("#chat-foot"), compose: $("#compose"), status: $("#term-status") },
  {
    input: () => { if (state.view === "reader") setTimeout(() => loadReader(), 250); },
    chatLoaded: () => { $("#reader-bottom").hidden = atBottom(M.el.chat); },
    view: (v) => setView(v),
    ended: (name) => { toast(t("Session “{name}” has ended", { name }), "cautionary"); goHome(); },
    openSub: (b) => openSubView(b),
  },
);
const compose = M.el.compose;

/* phone: a subagent's chat (over the terminal view, refreshes while it runs) or a past conversation (over home), read-only */
const SUBV = new Sess(
  { term: document.createElement("div"), chat: $("#sub-chat"), list: $("#sub-chat .chat-list"), foot: $("#sub-chat .chat-foot"),
    compose: document.createElement("textarea"), status: document.createElement("button") },
  { chatLoaded: () => renderSubHead() },
);
SUBV.mode = "chat";
const subPast = (b) => ({ agent: b.agent, id: b.id, title: b.title, cwd: "", sub: true, host: b.host, profile: b.profile, profileLabel: b.profileLabel, ...(b.pc === "linux" ? { pc: "linux" } : {}) });
function renderSubHead() {
  const b = SUBV.subInfo || {}, p = SUBV.past, sub = !p || p.sub;
  $("#btn-sub-continue").hidden = sub || !!p.host; // Windows: resume there with `wm claude --resume <id>`
  $("#sub-title").textContent = sub ? b.title || t("Subagent") : p.title || t("Past conversation");
  $("#sub-profile").innerHTML = profileBadge(p);
  $("#sub-meta").textContent = sub ? [b.running ? t("Running") : t("Done"), subModel(b), t("read-only")].filter(Boolean).join(" · ")
    : [AGENT_NAMES[p.agent], t("Past conversation"), t("read-only")].filter(Boolean).join(" · ");
}
// b: a subagent bubble; past: a past conversation {agent,id,title,cwd} instead
function openSubView(b, past = subPast(b)) {
  SUBV.resetChat();
  SUBV.past = past;
  SUBV.subInfo = past.sub ? b : null;
  renderSubHead();
  $("#sub-chat").style.fontSize = `${Math.max(13, state.fontSize + 3)}px`;
  $("#sub-view").hidden = false;
  SUBV.loadChat(true);
}
function closeSubView() { SUBV.past = null; SUBV.resetChat(); $("#sub-view").hidden = true; }
setIcon("#btn-sub-close", I.back);
$("#btn-sub-close").addEventListener("click", closeSubView);
$("#btn-sub-continue").addEventListener("click", (e) => continuePast(SUBV, e.currentTarget, openSession));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sub-view").hidden && !openSheetEl && !$("dialog[open]")) closeSubView(); });

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  for (const s of openSessions()) if (s.want && (!s.ws || s.ws.readyState > WebSocket.OPEN)) { s.retry = 0; s.connect(); }
  if (!state.current) loadSessions().then(reloadIfStale);
});

/* key bar */
const KEYS = [
  ["⌘", null, "accent-soft"],
  ["Esc", "\x1b"], ["⇧Tab", "\x1b[Z"], ["↑", "\x1b[A"], ["↓", "\x1b[B"], ["⏎", "\r", "accent"],
  ["←", "\x1b[D"], ["→", "\x1b[C"], ["Tab", "\t"], ["^C", "\x03"],
  ["1", "1"], ["2", "2"], ["3", "3"], ["/", "/"], ["^O", "\x0f"], ["^R", "\x12"],
];
// keep focus (and the soft keyboard) in the composer while tapping keys
function keepFocus(el) {
  el.addEventListener("pointerdown", (e) => e.preventDefault());
  el.addEventListener("mousedown", (e) => e.preventDefault());
}
function bindKeybar(bar, s) {
  bar.innerHTML = KEYS.map(([label, , cls], i) => `<button class="key ${cls || ""}" data-key="${i}">${esc(label)}</button>`).join("");
  keepFocus(bar);
  bar.addEventListener("click", (e) => {
    const k = e.target.closest("[data-key]");
    if (!k) return;
    buzz();
    const seq = KEYS[+k.dataset.key][1];
    if (seq === null) openShortcuts(s); else s.sendInput(seq);
  });
}
bindKeybar($("#keybar"), M);
keepFocus($("#btn-send"));

/* composer */
// tap = send with Enter, hold = insert without Enter
(() => {
  const btn = $("#btn-send");
  let holdTimer = null, held = false;
  btn.addEventListener("pointerdown", () => {
    held = false;
    holdTimer = setTimeout(() => {
      held = true;
      if (compose.value) { M.sendCompose(false); toast(t("Inserted without sending")); }
    }, 500);
  });
  const cancel = () => clearTimeout(holdTimer);
  btn.addEventListener("pointerup", cancel);
  btn.addEventListener("pointerleave", cancel);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  btn.addEventListener("click", () => { if (!held) M.sendCompose(true); held = false; });
})();

/* attachments */
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || !window.createImageBitmap) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const max = 2048;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 3.5e6 && file.type !== "image/heic" && file.type !== "image/heif") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    if (!blob) return file;
    return new File([blob], (file.name || "image").replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return file; }
}

function pickFiles(s) {
  const input = $("#file-input");
  input.onchange = () => { if (input.files.length) s.uploadFiles(input.files); input.value = ""; };
  input.click();
}
$("#btn-attach").addEventListener("click", () => pickFiles(M));

/* font size */
function setFont(size) {
  state.fontSize = Math.min(20, Math.max(9, size));
  localStorage.setItem("fontSize", state.fontSize);
  if (M.term) { M.term.options.fontSize = state.fontSize; M.fitSoon(); }
  $("#reader").style.fontSize = `${state.fontSize}px`;
  $("#chat").style.fontSize = `${Math.max(13, state.fontSize + 3)}px`;
}
$("#btn-font-down").addEventListener("click", () => setFont(state.fontSize - 1));
$("#btn-font-up").addEventListener("click", () => setFont(state.fontSize + 1));

/* terminal "more" menu */
function screenText() {
  const buf = M.term.buffer.active;
  const lines = [];
  for (let i = 0; i < buf.length; i++) lines.push(buf.getLine(i)?.translateToString(true) ?? "");
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join("\n");
}

$("#btn-term-more").addEventListener("click", () => {
  const name = state.current;
  menu({
    title: name,
    desc: tokenDetails(sessionInfo(name)?.tokens),
    items: [
      tokenMenuItem(name),
      {
        icon: I.text, label: t("Screen text"), desc: t("Select and copy what's on screen"),
        onClick: () => {
          const text = screenText();
          menu({
            title: t("Screen text"),
            bodyHTML: `<pre style="font-family:var(--mono);font-size:12px;line-height:16px;white-space:pre-wrap;word-break:break-all;user-select:text;-webkit-user-select:text;background:var(--surface-tertiary);border-radius:12px;padding:12px;margin:0 0 8px">${esc(text)}</pre>`,
            actions: [
              { label: t("Close") },
              {
                label: t("Copy all"), cls: "solid primary",
                onClick: async () => {
                  try { await navigator.clipboard.writeText(text); toast(t("Copied"), "positive"); closeSheet(); }
                  catch { toast(t("Clipboard needs HTTPS. Select the text instead."), "cautionary"); }
                },
              },
            ],
          });
        },
      },
      ...awayMenuItem(name),
      ...pcsMenuItems(),
      ...(windowsLocal && !onLinux(name) ? [] : [coachMenuItem()]),
      { icon: I.text, label: t("Theme: {name}", { name: THEME_NAMES[themePref()] }), desc: t("System → Light → Dark"), onClick: cycleTheme },
      { icon: I.globe, label: t("Language · 언어"), desc: LANG_NAMES[langPref()], dialog: true, onClick: openLanguage },
      { icon: I.trash, label: t("End session"), negative: true, onClick: () => confirmKill(name) },
    ],
  });
});

function updateTermSubtitle() {
  if (!state.current) return;
  const s = state.sessions.find((x) => x.name === state.current);
  $("#term-sub").textContent = s ? `${s.path} · ${s.command}` : "";
  $("#term-profile").innerHTML = profileBadge(s);
  renderTokens($("#term-tokens"), s?.tokens);
  renderCache($("#cache-note"), s?.tokens);
}

/* ------------------------------------------------------------ reader view */
// tmux capture-pane text (with SGR colors) rendered as HTML. The terminal stays connected
// underneath so the pane keeps the phone's width and input still goes through the websocket.
const ANSI_COLORS = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite"];
const ESC_RE = /\x1b\[([0-9;:]*)m|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b[()][0-9A-Za-z]|\x1b./g;
const RULE_RE = /^\s*[─━═╌┄▔▁-]{8,}\s*$/;

const rgbHex = (...rgb) => `#${rgb.map((n) => Math.min(255, n).toString(16).padStart(2, "0")).join("")}`;
const rgbChannels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (rgb) => rgb.reduce((sum, v, i) => {
  const c = v / 255;
  return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
}, 0);
const contrastRatio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

function readableColor(fg, bg, dim, cache) {
  const key = `${fg}${bg}${dim}`;
  if (cache.has(key)) return cache.get(key);
  const bgRGB = rgbChannels(bg), bgL = luminance(bgRGB);
  const mix = (rgb, target, amount) => rgb.map((n, i) => Math.round(n + (target[i] - n) * amount));
  let rgb = rgbChannels(fg);
  if (dim) rgb = mix(rgb, bgRGB, 0.4);
  if (contrastRatio(luminance(rgb), bgL) < LIGHT_TERM_CONTRAST) {
    const endpoint = contrastRatio(bgL, 0) > contrastRatio(bgL, 1) ? 0 : 255;
    const target = [endpoint, endpoint, endpoint];
    let lo = 0, hi = 1;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      if (contrastRatio(luminance(mix(rgb, target, mid)), bgL) < LIGHT_TERM_CONTRAST) lo = mid;
      else hi = mid;
    }
    rgb = mix(rgb, target, hi);
  }
  const color = rgbHex(...rgb);
  cache.set(key, color);
  return color;
}

function c256(n, palette) {
  if (n < 16) return palette[n];
  if (n < 232) { n -= 16; const v = [0, 95, 135, 175, 215, 255]; return rgbHex(v[Math.floor(n / 36)], v[Math.floor(n / 6) % 6], v[n % 6]); }
  const g = 8 + (Math.min(255, n) - 232) * 10;
  return rgbHex(g, g, g);
}

function applySGR(st, params, palette) {
  const p = params.replace(/([34]8):2:\d*:(\d+):(\d+):(\d+)(?=;|$)/g, "$1;2;$2;$3;$4").split(/[;:]/).map((x) => +x || 0);
  for (let i = 0; i < p.length; i++) {
    const x = p[i];
    if (x === 0) Object.assign(st, { fg: null, bg: null, b: 0, d: 0, it: 0, u: 0, inv: 0 });
    else if (x === 1) st.b = 1;
    else if (x === 2) st.d = 1;
    else if (x === 3) st.it = 1;
    else if (x === 4) st.u = 1;
    else if (x === 7) st.inv = 1;
    else if (x === 22) st.b = st.d = 0;
    else if (x === 23) st.it = 0;
    else if (x === 24) st.u = 0;
    else if (x === 27) st.inv = 0;
    else if (x >= 30 && x <= 37) st.fg = palette[x - 30];
    else if (x >= 90 && x <= 97) st.fg = palette[x - 82];
    else if (x >= 40 && x <= 47) st.bg = palette[x - 40];
    else if (x >= 100 && x <= 107) st.bg = palette[x - 92];
    else if (x === 39) st.fg = null;
    else if (x === 49) st.bg = null;
    else if (x === 38 || x === 48) {
      let c = null;
      if (p[i + 1] === 5) { c = c256(p[i + 2] || 0, palette); i += 2; }
      else if (p[i + 1] === 2) { c = rgbHex(p[i + 2] || 0, p[i + 3] || 0, p[i + 4] || 0); i += 4; }
      if (x === 38) st.fg = c; else st.bg = c;
    }
  }
}

function span(t, st, theme, contrastCache) {
  if (!t) return "";
  let fg = st.fg, bg = st.bg;
  if (st.inv) [fg, bg] = [bg || theme.background, fg || theme.foreground];
  if (contrastCache && (fg || bg || st.d)) {
    fg = readableColor(fg || theme.foreground, bg || theme.background, st.d, contrastCache);
  }
  const css = [];
  if (fg) css.push(`color:${fg}`);
  if (bg) css.push(`background:${bg}`);
  if (st.b) css.push("font-weight:700");
  if (st.d && !contrastCache) css.push("opacity:.6");
  if (st.it) css.push("font-style:italic");
  if (st.u) css.push("text-decoration:underline");
  return css.length ? `<span style="${css.join(";")}">${esc(t)}</span>` : esc(t);
}

function ansiToHtml(text) {
  const { theme } = terminalAppearance();
  const palette = ANSI_COLORS.map((key) => theme[key]);
  const contrastCache = lightTheme() ? new Map() : null;
  const st = { fg: null, bg: null, b: 0, d: 0, it: 0, u: 0, inv: 0 };
  return text.split("\n").map((line) => {
    let html = "", last = 0;
    for (const m of line.matchAll(ESC_RE)) {
      html += span(line.slice(last, m.index), st, theme, contrastCache);
      last = m.index + m[0].length;
      if (m[1] !== undefined) applySGR(st, m[1], palette);
    }
    html += span(line.slice(last), st, theme, contrastCache);
    return RULE_RE.test(line.replace(ESC_RE, "")) ? '<div class="rule"></div>' : `<div class="ln">${html}</div>`;
  }).join("");
}

let readerHash = "", readerBusy = false, readerCapture = null;
const reader = $("#reader");
const readerAtBottom = () => reader.scrollHeight - reader.scrollTop - reader.clientHeight < 48;

function renderReader(stick) {
  const top = reader.scrollTop;
  // Claude's fullscreen UI uses the alternate screen: tmux keeps no scrollback for it
  const note = readerCapture.alt ? `<div class="reader-note">${t("Fullscreen app: only the current screen is available here.")} <button data-view="chat">${t("Older messages → Chat")}</button></div>` : "";
  reader.innerHTML = note + ansiToHtml(readerCapture.text);
  reader.scrollTop = stick ? reader.scrollHeight : top;
  if (state.reader) $("#reader-bottom").hidden = readerAtBottom();
}

async function loadReader(force) {
  const name = state.current;
  if (!name || !state.reader || readerBusy) return;
  if (!force && selectingIn(reader)) return;
  readerBusy = true;
  try {
    const data = await api(`/api/sessions/${encodeURIComponent(name)}/text?since=${force ? "" : readerHash}`);
    if (name !== state.current || data.same || (!force && selectingIn(reader))) return;
    readerHash = data.hash;
    readerCapture = data;
    renderReader(force || readerAtBottom());
  } catch { /* the terminal's own status pill reports connection problems */ }
  finally { readerBusy = false; }
}

const VIEWS = {
  term: { label: t("Terminal"), desc: t("Live terminal (swipe scrolls tmux history)"), icon: () => I.terminal },
  reader: { label: t("Reader"), desc: t("Screen + scrollback as text, native scroll"), icon: () => I.text },
  chat: { label: t("Chat"), desc: t("Claude's conversation as bubbles"), icon: () => I.chat },
};

function setView(view) {
  state.view = view;
  state.reader = view === "reader";
  if (view !== "term") M.exitScroll();
  M.mode = view;
  M.showRewrite();
  localStorage.setItem("view", view);
  reader.hidden = view !== "reader";
  chat.hidden = view !== "chat";
  reader.style.fontSize = `${state.fontSize}px`;
  chat.style.fontSize = `${Math.max(13, state.fontSize + 3)}px`;
  setIcon("#btn-view", VIEWS[view].icon());
  $("#btn-view").setAttribute("aria-label", t("View: {name}", { name: VIEWS[view].label }));
  $("#reader-bottom").hidden = true;
  if (view !== "term") M.exitScroll();
  if (view === "reader") { readerHash = ""; loadReader(true); }
  else if (view === "chat") M.loadChat(true);
  else M.fitSoon();
}

reader.addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (b) setView(b.dataset.view); });
$("#btn-view").addEventListener("click", () => {
  buzz();
  menu({
    title: t("View"),
    items: Object.entries(VIEWS).map(([id, v]) => ({
      icon: v.icon(), label: v.label + (id === state.view ? " ✓" : ""), desc: v.desc, onClick: () => setView(id),
    })),
  });
});

const scroller = () => (state.view === "chat" ? chat : reader);
for (const el of [reader, document.getElementById("chat")]) {
  el.addEventListener("scroll", () => { $("#reader-bottom").hidden = atBottom(el); }, { passive: true });
}
$("#reader-bottom").addEventListener("click", () => { const el = scroller(); el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); });
setInterval(() => {
  if (document.visibilityState !== "visible") return;
  if (state.current && state.view === "reader") loadReader();
  for (const s of openSessions()) if (s.mode === "chat") s.loadChat();
}, 1000);

/* ------------------------------------------------------------ chat view */
const chat = $("#chat");

// Open a linked file with this PC's default app, a folder in File Explorer. The menu of other ways is on right-click.
async function openOnPc(href) {
  const {pathname, search} = new URL(href), query = new URLSearchParams(search);
  try {
    if (!windowsLocal) query.set("share", shareHost());
    else if (pathname.startsWith("/api/linux/")) {
      const {homePath} = await api("/api/linux/chat-file/info" + search);
      if (!homePath) throw new Error(t("Choose a path in the Linux home folder."));
      for (const key of [...query.keys()]) query.delete(key);
      query.set("path", homePath);
      query.set("share", shareHost());
    }
    await api("/api/chat-file/open?" + query, {method:"POST"});
  } catch (err) {
    toast(err.message, "negative");
    openProjectFile(href);
  }
}

async function openProjectFile(href) {
  const query = new URL(href).search;
  const lx = new URL(href).pathname.startsWith("/api/linux/");
  try {
    const {path, homePath, native, viewable} = await api(pcApi(lx && "linux", "/api/chat-file/info") + query);
    const host = shareHost();
    const share = onWindows && !native && homePath && /^[\w.-]+$/.test(host) &&
      !/^(localhost|127\.|.*\.localhost$)/i.test(host) && !/[\\:*?"<>|]/.test(homePath);
    const local = share ? `//${host}/home/${homePath}` : path;
    const items = [];
    if (/\.pdf$/i.test(path) && (native || share)) {
      items.push({icon:I.open, label:t("Open in SumatraPDF"),
        desc:native ? t("On this PC") : lx && windowsLocal ? t("Over the Windows share") : t("Requires the Domus PDF handler on this PC"),
        onClick:async () => {
          if (lx && windowsLocal) {
            try { await api("/api/chat-file/sumatra?" + new URLSearchParams({path:homePath, share:host}), {method:"POST"}); }
            catch (err) { toast(err.message, "negative"); }
            return;
          }
          if (!native) {
            const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(homePath)))
              .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
            location.href = "domus-pdf://open/" + encoded;
            return;
          }
          try { await api("/api/chat-file/sumatra" + query, {method:"POST"}); }
          catch (err) { toast(err.message, "negative"); }
        }});
    }
    if (share || native || !coarse) {
      const encoded = local.split("/").map(encodeURIComponent).join("/").replace(/^([a-z])%3A/i,"$1:");
      const url = native || share || /^(localhost|127\.|.*\.localhost$)/i.test(host)
        ? "vscode://file" + (local.startsWith("/") ? "" : "/") + encoded
        : `vscode://vscode-remote/ssh-remote+${host}${encoded}`;
      items.push({icon:I.open, label:t("Open in VS Code"), desc:share ? t("Windows home share") :
        url.startsWith("vscode://file") ? t("Local file") : t("Requires Remote - SSH"),
        onClick:() => { location.href = url; }});
    }
    if (viewable !== false) items.push({icon:I.text, label:t("View in browser"), onClick:() => window.open(href, "_blank", "noopener,noreferrer")});
    items.push({icon:I.folder, label:t("Copy file path"), onClick:async () => {
      try { await navigator.clipboard.writeText(onWindows ? local.replaceAll("/", "\\") : local); toast(t("Path copied")); }
      catch { toast(t("Could not copy path"), "negative"); }
    }});
    menu({title:path.split("/").pop(), desc:local, items, actions:[{label:t("Cancel")}]});
  } catch (err) { toast(err.message, "negative"); }
}

function chatLink(label, value, scope) {
  let raw = value.replaceAll("&amp;", "&").replaceAll("&#39;", "'").replaceAll("&quot;", '"');
  const web = /^https?:\/\//i.test(raw);
  let href = raw;
  if (!web) {
    raw = raw.replace(/^(.*[./][^:]*):\d[\d:,-]*$/, "$1");  // agents link to file.tex:97
    if (!scope || /^(?!file:\/\/|[a-z]:[\\/])[a-z][\w+.-]*:/i.test(raw)) return null;
    try {
      let path = raw;
      if (/^file:/i.test(raw)) {
        const url = new URL(raw);
        if (url.hostname) return null;
        path = url.pathname.replace(/^\/([a-z]:\/)/i, "$1");
      }
      path = decodeURIComponent(path.replace(/#L\d+.*$/, ""));
      const {pc, ...where} = scope;
      href = pcApi(pc, "/api/chat-file") + "?" + new URLSearchParams({...where, path});
    } catch { return null; }
  }
  const image = /\.(?:png|jpe?g|gif|webp|avif)(?:[?#]|$)/i.test(raw);
  const preview = image && !web ? `<img class="chat-image" loading="lazy" alt="${label}" src="${esc(href)}">` : "";
  const load = image && web ? ` <button class="chip" data-preview="${esc(href)}">${t("Load image")}</button>` : "";
  return `<a${!web && !image ? " data-project-file" : ""} href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label || t("Image")}${preview}</a>${load}`;
}

function inline(t, scope, format = true) {
  // Input and labels are already escaped. Keep generated markup out of emphasis parsing.
  const tokens = [];
  const save = html => `\u0000${tokens.push(html)-1}\u0000`;
  t = t.replaceAll("\u0000", "").replace(/`([^`\n]+)`|!?\[([^\]\n]*)\]\(([^)\n]+)\)|(?:https?:\/\/|file:\/\/\/)[^\s<>\u0000)]+|(?:[a-z]:[\\/]|\/)[^\s\u0000()]*?\.(?:png|jpe?g|gif|webp|avif)\b/gi,
    (all, code, label, url) => {
      if (code !== undefined) return save(format ? `<code>${code}</code>` : all);
      if (label) label = label.replace(/^`([^`]+)`$/, "$1");
      const clean = url || all.replace(/[.,!?;:]+$/, "");
      const link = chatLink(label ?? clean, clean, scope);
      return link ? save(link) + (url ? "" : all.slice(clean.length)) : all;
    });
  if (format) {
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>");
  }
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[+i]);
}

// in a <pre>: copies its code. Elsewhere data-copy is the message's index (Sess.messages).
const copyButton = (label, i = "") => `<button type="button" class="copy-b" data-copy="${i}" aria-label="${label}" title="${label}">${I.copy}</button>`;
function md(src, scope) {
  const rich = text => inline(esc(text), scope);
  const out = [], math = [];
  // fences may be indented (code inside a list item): [text, indent, code, text, ...]
  const parts = src.split(/^([ \t]*)```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/m);
  parts.forEach((part, idx) => {
    if (idx % 3 === 1) return;
    if (idx % 3 === 2) {
      const pad = parts[idx - 1].length;
      const code = part.replace(/\n$/, "").split("\n").map((l) => l.slice(Math.min(pad, l.length - l.trimStart().length))).join("\n");
      out.push(`<pre>${copyButton(t("Copy code"))}<code>${esc(code)}</code></pre>`);
      return;
    }
    const lines = typeset(part, math).split("\n");
    let i = 0;
    const para = [];
    const flush = () => { if (para.length) { out.push(`<p>${para.map((l) => rich(l)).join("<br>")}</p>`); para.length = 0; } };
    while (i < lines.length) {
      const l = lines[i];
      let m;
      if (!l.trim()) { flush(); i++; continue; }
      if ((m = l.match(/^(#{1,6})\s+(.*)$/))) { flush(); const n = Math.min(4, m[1].length); out.push(`<h${n}>${rich(m[2])}</h${n}>`); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); out.push("<hr>"); i++; continue; }
      if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        flush();
        const row = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => rich(c.trim()));
        const head = row(l);
        i += 2;
        const body = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) body.push(row(lines[i++]));
        out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
        flush();
        const ordered = /^\s*\d/.test(l);
        const start = ordered ? parseInt(l.trim(), 10) : 1;
        const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          let item = lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, "");
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) item += "\n" + lines[i++].trim();
          items.push(item.split("\n").map((x) => rich(x)).join("<br>"));
        }
        out.push(`<${ordered ? `ol${start > 1 ? ` start="${start}"` : ""}` : "ul"}>${items.map((x) => `<li>${x}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
        continue;
      }
      if (/^\s*>/.test(l)) {
        flush();
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
        out.push(`<blockquote>${q.map((x) => rich(x)).join("<br>")}</blockquote>`);
        continue;
      }
      para.push(l);
      i++;
    }
    flush();
  });
  return out.join("").replace(/\u0001(\d+)\u0001/g, (_, i) => math[+i]);
}

// TeX in \[..\], $$..$$, \(..\) and $..$ becomes KaTeX markup behind a \u0001n\u0001 token,
// so line parsing and escaping leave it alone. Inline code is skipped. A lone $..$ needs
// TeX-looking content (\ ^ _ { =) or ≤3 chars, so "$HOME and $PATH" stays text.
function typeset(src, math) {
  if (!window.katex) return src;
  return src.replaceAll("\u0001", "").replace(/`[^`\n]+`|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|(?<![\\$\w])\$(?=\S)([^$\n]+?)(?<=\S)\$(?![\d$\w])/g,
    (all, dd, bracket, paren, dollar) => {
      const tex = dd ?? bracket ?? paren ?? dollar;
      if (tex === undefined || (dollar !== undefined && dollar.length > 3 && !/[\\^_{=]/.test(dollar))) return all;
      const block = dd !== undefined || bracket !== undefined;
      const html = katex.renderToString(tex.trim(), { displayMode: block, throwOnError: false });
      return `\u0001${math.push(html) - 1}\u0001`;
    });
}

/* ------------------------------------------------------------ shortcuts */
// Keys per the Claude Code docs (interactive mode / keybindings). Arrays = separate
// keystrokes sent with a short pause, so a lone Esc isn't read as an Alt prefix.
const SHORTCUTS = [
  [t("Prompt"), [
    [t("Accept suggestion"), "→", t("Fill in Claude's greyed-out suggested prompt"), ["\x1b[C"]],
    [t("Accept suggestion & send"), "→ ⏎", t("Take the suggestion and submit it"), ["\x1b[C", "\r"]],
    [t("Send now (steer)"), "^X ^S", t("Deliver queued messages without waiting for the current step"), ["\x18\x13"]],
    [t("Newline"), "^J", t("Line break without sending"), ["\n"]],
    [t("Undo edit"), "^_", t("Undo the last input change"), ["\x1f"]],
    [t("History search"), "^R", t("Search earlier prompts"), ["\x12"]],
  ]],
  [t("Control"), [
    [t("Stop"), "Esc", t("Stop Claude; keeps work so far, then sends queued messages"), ["\x1b"]],
    [t("Rewind / clear input"), "Esc Esc", t("Empty input: rewind menu. With text: clears it"), ["\x1b", "\x1b"]],
    [t("Background task"), "^B ^B", t("Move a running command or agent to the background"), ["\x02\x02"]],
    [t("Interrupt"), "^C", t("Cancel the current operation"), ["\x03"]],
  ]],
  [t("Mode"), [
    [t("Permission mode"), "⇧Tab", t("Cycle default / accept edits / plan / auto. On a prompt: allow for session"), ["\x1b[Z"]],
    [t("Switch model"), "⌥P", t("Open the model picker"), ["\x1bp"]],
    [t("Toggle thinking"), "⌥T", t("Extended thinking on/off"), ["\x1bt"]],
    [t("Toggle fast mode"), "⌥O", t("Fast mode on/off"), ["\x1bo"]],
  ]],
  [t("View"), [
    [t("Transcript"), "", t("Your messages and agent replies"), (s) => {
      if (s.mode !== "term") s.hooks.view("term");
      if (s.historyView) return s.exitScroll();
      s.scrolled = true;
      s.showTranscript();
    }],
    [t("To-do list"), "^T", t("Show or hide Claude's task list"), ["\x14"]],
    [t("Help"), "?", t("Shortcut help (on an empty prompt)"), ["?"]],
    [t("Redraw"), "^L", t("Redraw the screen"), ["\x0c"]],
  ]],
  [t("Commands"), [
    ["/compact", "", t("Summarize the conversation to free context"), ["/compact", "\r"]],
    ["/context", "", t("Show what's using the context window"), ["/context", "\r"]],
    ["/usage", "", t("Plan usage limits"), ["/usage", "\r"]],
  ]],
];

function sendKeys(s, steps) {
  steps.forEach((k, i) => setTimeout(() => s.sendInput(k), i * 160));
}

function openShortcuts(s) {
  let n = 0;
  const flat = [];
  const body = SHORTCUTS.map(([group, list]) => `<div class="sc-group">${esc(group)}</div>${list.map(([label, keys, desc, seq]) => {
    flat.push(seq);
    return `<button class="cell pressable" data-sc="${n++}"><div class="body"><div class="label"><span>${esc(label)}</span></div><div class="desc">${esc(desc)}</div></div>${keys ? `<kbd>${esc(keys)}</kbd>` : ""}</button>`;
  }).join("")}`).join("");
  menu({ title: t("Shortcuts"), bodyHTML: body });
  $("#menu-body").onclick = (e) => {
    const b = e.target.closest("[data-sc]");
    if (!b) return;
    buzz();
    closeSheet(true);
    const action = flat[+b.dataset.sc];
    if (typeof action === "function") action(s); else sendKeys(s, action);
  };
}

/* ------------------------------------------------------------ shared files */
const files = { path: null, root: "~/shared", sig: "" };
const encPath = (p) => p.split("/").filter(Boolean).map(encodeURIComponent).join("/");

function size(n) {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB"];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${u[i]}`;
}

function fileIcon(name) {
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "apk") return ["apk", I.android];
  if (/^(png|jpe?g|gif|webp|heic|svg)$/.test(ext)) return ["", I.image];
  return ["", I.file];
}

async function loadFiles(quiet) {
  if (files.path === null) return;
  const asked = files.path;
  try {
    const data = await api(`/api/files?path=${encodeURIComponent(asked)}`);
    if (files.path !== asked) return;
    files.root = data.root;
    const sig = JSON.stringify(data.entries);
    if (quiet && sig === files.sig) return; // nothing changed: keep the DOM (and scroll) as is
    files.sig = sig;
    renderFiles(data.entries);
  } catch (err) {
    if (quiet) return;
    $("#files").innerHTML = `<div class="list"><div class="empty"><div class="t-headline2">${t("Can't open this folder")}</div><div class="t-body2"></div></div></div>`;
    $("#files .t-body2").textContent = err.message;
  }
}

function renderFiles(entries) {
  const path = files.path;
  $("#files-title").textContent = path ? path.split("/").pop() : t("Files");
  $("#files-sub").textContent = path ? `${files.root}/${path}` : files.root;
  if (!entries.length) {
    $("#files").innerHTML = `<div class="list"><div class="empty"><div class="t-headline2">${t("Empty folder")}</div><div class="t-body2">${t("Files saved to {folder} show up here.", { folder: esc(files.root) })}</div></div></div>`;
    return;
  }
  const now = Date.now() / 1000;
  $("#files").innerHTML = `<div class="list">${entries.map((e) => {
    const rel = path ? `${path}/${e.name}` : e.name;
    const fresh = !e.dir && now - e.mtime < 900;
    const [cls, icon] = e.dir ? ["", I.folder] : fileIcon(e.name);
    const desc = (e.dir ? [ago(e.mtime)] : [size(e.size), ago(e.mtime)]).join(" · ");
    const label = `<div class="label"><span>${esc(e.name)}</span>${fresh ? `<span class="badge new">${t("New")}</span>` : ""}</div>`;
    const inner = `<div class="lead ${cls}">${icon}</div><div class="body">${label}<div class="desc">${esc(desc)}</div></div>`;
    return e.dir
      ? `<a class="cell pressable" href="#/f/${encPath(rel)}">${inner}<span class="trail">${I.chevronR}</span></a>`
      : `<a class="cell pressable" href="/files/${encPath(rel)}" download="${esc(e.name)}" data-file>${inner}</a>`;
  }).join("")}</div>`;
}

$("#files").addEventListener("click", (e) => {
  const a = e.target.closest("a[data-file]");
  if (!a) return;
  buzz();
  toast(t("Downloading {name}", { name: a.getAttribute("download") }), "normal", 2000);
});

$("#btn-files").addEventListener("click", () => { location.hash = "#/f"; });
$("#btn-files-refresh").addEventListener("click", () => { buzz(); loadFiles(false); });
$("#btn-files-back").addEventListener("click", () => {
  const p = files.path || "";
  location.hash = p ? `#/f/${encPath(p.split("/").slice(0, -1).join("/"))}`.replace(/\/$/, "") : "#/";
});

$("#btn-files-upload").addEventListener("click", () => $("#files-input").click());
$("#files-input").addEventListener("change", async (e) => {
  const list = [...e.target.files];
  e.target.value = "";
  if (!list.length) return;
  const where = files.path ? `${files.root}/${files.path}` : files.root;
  for (const [i, f] of list.entries()) {
    try {
      await uploadShared(f, (pct) => toast(`${list.length > 1 ? `${i + 1}/${list.length} · ` : ""}${t("Uploading {name} · {pct}%", { name: f.name, pct })}`, "normal", 60000));
    } catch (err) {
      toast(err.message, "negative", 4000);
      loadFiles(true);
      return;
    }
  }
  toast(list.length > 1 ? t("{n} files uploaded to {folder}", { n: list.length, folder: where }) : t("Uploaded to {folder}", { folder: where }), "positive");
  loadFiles(false);
});

// XHR instead of fetch for upload progress (APKs and videos can be large)
function uploadShared(file, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("file", file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/files/upload?path=${encodeURIComponent(files.path || "")}`);
    let last = -1;
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.floor((e.loaded / e.total) * 100);
      if (pct !== last) { last = pct; onProgress(pct); }
    };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* not json */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error((data && tError(data.detail)) || t("Upload failed ({status})", { status: xhr.status })));
    };
    xhr.onerror = () => reject(new Error(t("Upload failed: connection lost")));
    xhr.send(fd);
  });
}

function showFiles(path) {
  M.disconnect();
  closeSheet(true);
  state.current = null;
  if (files.path !== path) { files.sig = ""; $("#files").innerHTML = ""; $("#view-files main").scrollTop = 0; }
  files.path = path;
  activate("view-files");
  loadFiles(false);
}

/* ------------------------------------------------------------ routing */
function activate(id) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === id));
  const offset = id === "view-term" ? $("#keybar").offsetHeight + $(".composer").offsetHeight : 76;
  document.documentElement.style.setProperty("--toast-offset", `${offset}px`);
}

function openSession(name, mode) {
  if (desk.on) { place(name, mode); return; }
  if (mode) state.view = mode;
  state.fromHome = !state.current;
  location.hash = `#/s/${encodeURIComponent(name)}`;
}

function goHome() {
  if (state.fromHome && history.length > 1) { state.fromHome = false; history.back(); }
  else location.replace("#/"); // not a new entry, or the next Back returns to this session
}
$("#btn-back").addEventListener("click", goHome);
// Android's Back button (MainActivity.onBackPressed): closes what is on top, and says whether it did.
// Without it Back on the home screen closed the app while New session or a dialog was open.
window.domusBack = () => {
  const dialog = [...document.querySelectorAll("dialog[open]")].pop();
  if (dialog) dialog.close();
  else if (openSheetEl) closeSheet();
  else if (!$("#sub-view").hidden) closeSubView();
  else if (M.historyView) M.exitScroll();
  else if (!desk.on && state.current) goHome(); // a session opened from an alert has no page to go back to
  else return false;
  return true;
};

async function showTerm(name) {
  closeSheet(true);
  M.disconnect();
  state.current = name;
  M.name = name;
  activate("view-term");
  $("#term-title").textContent = name;
  updateTermSubtitle();
  if (!state.sessions.length) loadSessions();
  M.loadDraft();
  if (state.pendingShare) {
    const { paths, text } = state.pendingShare;
    state.pendingShare = null;
    if (text) M.insertAtCursor(text + " ");
    paths.forEach((p) => M.insertAtCursor(p + " "));
    if (paths.length) toast(paths.length > 1 ? t("{n} shared files added to your message", { n: paths.length }) : t("1 shared file added to your message"), "positive");
  }
  readerCapture = null;
  reader.innerHTML = "";
  M.resetChat();
  setView(state.view);
  await fontsReady;
  if (state.current !== name) return;
  if (!M.term) { M.initTerm(); }
  M.term.reset();
  activate("view-term"); // recompute toast offset now that the composer is laid out
  requestAnimationFrame(() => { if (state.current === name) { M.retry = 0; M.connect(); } });
}

function showHome() {
  M.disconnect();
  state.current = null;
  files.path = null;
  activate("view-home");
  loadSessions().then(reloadIfStale);
  loadHistory();
  loadUsage();
}

function route() {
  if (!$("#sub-view").hidden) closeSubView();
  if (desk.on) return;
  const m = location.hash.match(/^#\/s\/(.+)$/);
  const f = location.hash.match(/^#\/f(?:\/(.*))?$/);
  if (m) { files.path = null; showTerm(decodeURIComponent(m[1])); }
  else if (f) showFiles((f[1] || "").split("/").filter(Boolean).map(decodeURIComponent).join("/"));
  else showHome();
}
window.addEventListener("hashchange", route);

// poll: home every 4s, terminal subtitle every 10s
let tick = 0;
setInterval(() => {
  if (document.visibilityState !== "visible") return;
  tick++;
  if (files.path !== null) return;
  loadSessions();
}, 4000);
// files view: re-list every 2s so new files appear almost at once
setInterval(() => { if (document.visibilityState === "visible" && files.path !== null) loadFiles(true); }, 2000);
setInterval(() => { if (document.visibilityState === "visible" && !state.current && !accountDialog.open) loadAccounts(); }, 60000);
const homeOn = () => !desk.on && $("#view-home").classList.contains("active");
setInterval(() => { if (document.visibilityState === "visible" && (desk.on || homeOn())) loadHistory(); }, 30000);
setInterval(() => { if (document.visibilityState === "visible" && (desk.on || homeOn())) loadUsage(); }, 60000);

/* share target: /share redirects to #shared=<json> */
function handleShare() {
  const m = location.hash.match(/^#shared=(.+)$/);
  if (!m) return false;
  try { state.pendingShare = JSON.parse(decodeURIComponent(m[1])); } catch { state.pendingShare = null; }
  history.replaceState(null, "", "#/");
  return !!state.pendingShare;
}

async function pickSessionForShare() {
  await loadSessions();
  const n = state.pendingShare.paths.length;
  if (!state.sessions.length) {
    toast(t("Create a session first. The shared file is waiting."), "cautionary", 4000);
    openNewSession();
    return;
  }
  menu({
    title: t("Send to which session?"),
    desc: n > 1 ? t("{n} files saved", { n }) : n ? t("1 file saved") : "",
    items: state.sessions.map((s) => ({
      icon: s.command === "claude" ? I.sparkle : I.terminal,
      label: s.name, desc: `${s.path} · ${s.command}`,
      onClick: () => openSession(s.name),
    })),
    actions: [{ label: t("Cancel"), onClick: () => { state.pendingShare = null; closeSheet(); } }],
  });
}

/* ------------------------------------------------------------ desktop: sidebar + 1 / 2 / 2×2 panes */
// Wide window + mouse (the Windows PWA). Each pane is its own Sess; the phone views stay hidden.
// each window keeps its own layout: the main window under "desk", a popped-out one under "desk:<win>"
const WIN = (/^[a-z0-9]{1,16}$/.exec(new URLSearchParams(location.search).get("win") || "") || [""])[0];
const DESK_KEY = WIN ? `desk:${WIN}` : "desk";
// a mouse means desktop; only a really narrow main window falls back to the phone UI (a popped-out pane never does)
const deskMQ = matchMedia(iPad ? "(min-width: 700px)" : WIN ? "(pointer: fine)" : "(min-width: 640px) and (pointer: fine)");
const PRESETS = [1, 2, 3, 4];
const AGENTS = ["claude", "codex", "gemini"];
const STACK_MIME = "application/x-domus-stack";
let stackDrag = null;
const SESSION_MIME = "application/x-mcc-session";
const FOLDER_MIME = "application/x-mcc-folder";
const SUB_MIME = "application/x-mcc-subagent";
const SUB_ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const loadJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const desk = { on: false, built: false, preset: 1, focused: 0, panes: [], alerts: new Set(), es: null, html: "", history: [], pastOpen: new Set() };
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// server may not send `agent` yet: fall back to the command name
const agentOf = (s) => (!s ? null : s.agent !== undefined ? s.agent : s.command === "claude" ? "claude" : null);
const sessionInfo = (name) => state.sessions.find((s) => s.name === name);

// sessions whose chat polls every second: live ones, and subagent views (past conversations don't refresh)
function openSessions() {
  if (desk.on) return desk.panes.filter((p) => p.i < desk.preset && (p.s.name || p.s.past?.sub)).map((p) => p.s);
  return [...(state.current ? [M] : []), ...(SUBV.past?.sub ? [SUBV] : [])];
}

// Store lightweight references only. A hidden entry has no socket or transcript poll.
const STACK_DEPTH = 6;
const entryKey = (x) => x.name ? "live:" + x.name : (x.past.sub ? "sub:" : "past:") + conversationKey(x.past);
const currentEntry = (p) => ({ name: p.s.name, mode: p.s.mode, past: p.s.past, slot: p.slot });
const occupied = (p) => !!(p.s.name || p.s.past);

function savedEntry(x, i) {
  if (!x) return null;
  const slot = Number.isInteger(x.slot) && x.slot >= 0 && x.slot < 4 && x.slot % desk.preset === i ? x.slot : i;
  if (typeof x.name === "string" && NAME_RE.test(bare(x.name))) {
    return { name: x.name, mode: x.mode === "term" ? "term" : "chat", past: null, slot };
  }
  const sp = x.past;
  if (!sp || !AGENTS.includes(sp.agent) || !(sp.sub ? SUB_ID_RE : ID_RE).test(sp.id || "")) return null;
  return { name: null, mode: "chat", slot, past: {
    agent: sp.agent, id: sp.id, title: String(sp.title || ""), cwd: String(sp.cwd || ""),
    host: sp.host, profile: sp.profile, profileLabel: sp.profileLabel, ...(sp.sub ? { sub: true } : {}), ...(sp.pc === "linux" ? { pc: "linux" } : {}),
  } };
}

function saveLayout() {
  localStorage.setItem(DESK_KEY, JSON.stringify({
    preset: desk.preset, focused: desk.focused, panes: desk.panes.map((p) => ({ ...currentEntry(p), stack: p.stack })),
  }));
}

function buildDesk() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(DESK_KEY) || "{}") || {}; } catch { /* reset */ }
  desk.preset = PRESETS.includes(saved.preset) ? saved.preset : 1;
  desk.focused = Math.min(Math.max(0, +saved.focused || 0), desk.preset - 1);
  $("#desk-new").innerHTML = I.plus + `<span>${t("New session")}</span>`;
  setIcon("#desk-refresh", I.refresh);
  for (let i = 0; i < 4; i++) {
    const root = document.createElement("section");
    root.className = "pane";
    root.setAttribute("aria-label", t("Pane {n}", { n: i + 1 }));
    root.innerHTML = `
      <header class="pane-head">
        <div class="pane-stack" hidden>
          <button type="button" data-back>${I.back}</button>
          <button type="button" data-stack aria-haspopup="dialog" aria-label="${t("Session stack for pane {n}", { n: i + 1 })}"><span></span></button>
        </div>
        <div class="pane-info">
          <div class="pane-title"><span class="pane-name"></span><button type="button" class="icon-btn" data-rename aria-label="${t("Rename")}" title="${t("Rename")}">${I.edit}</button><span class="pane-tags"></span></div>
          <button type="button" class="tokens t-caption1" aria-haspopup="dialog" aria-label="${t("Token report")}"></button>
        </div>
        <div class="pane-actions">
          <select class="sel pane-model" aria-label="${t("Model of pane {n}", { n: i + 1 })}" title="${t("Model for this session only")}" hidden></select>
          <select class="sel pane-effort" aria-label="${t("Effort of pane {n}", { n: i + 1 })}" title="${t("Effort for this session only")}" hidden></select>
          <button type="button" class="btn sm solid primary" data-continue hidden>${t("Continue")}</button>
          <div class="seg" role="group" aria-label="${t("View of pane {n}", { n: i + 1 })}">
            <button type="button" data-mode="chat" title="Alt+T">${t("Chat")}</button><button type="button" data-mode="term" title="Alt+T">${t("Terminal")}</button>
          </div>
          <button type="button" class="icon-btn" data-pop aria-label="${t("Pop out pane {n}", { n: i + 1 })}" title="${t("Open in a new window")}">${I.popout}</button>
          <button type="button" class="icon-btn" data-x aria-label="${t("Close pane {n}", { n: i + 1 })}" title="${t("Close pane (the session keeps running)")}">${I.close}</button>
        </div>
      </header>
      <div class="pane-body">
        <div class="pane-term" hidden></div>
        <div class="chat" hidden><div class="subs" hidden></div><div class="chat-list"></div><div class="chat-foot"></div></div>
        <div class="pane-empty empty"><div class="t-headline2">${t("Empty pane")}</div><div class="t-body2">${t("Pick a session on the left, or drag one here.")}</div></div>
        <button type="button" class="term-status"><span class="dot"></span><span></span></button>
      </div>
      <div class="up-chips" hidden></div>
      ${iPad ? '<div class="keybar" hidden></div>' : ""}
      <div class="cache-note t-caption1"></div>
      <div class="composer">
        ${iPad ? `<button type="button" class="icon-btn" data-attach aria-label="${t("Attach image or file")}">${I.clip}</button>` : ""}
        <div class="field-dark"><textarea rows="1" placeholder="${iPad ? t("Message…") : t("Message · Enter sends, Shift+Enter newline")}" autocomplete="off" aria-label="${t("Message for pane {n}", { n: i + 1 })}"></textarea></div>
        <button type="button" class="icon-btn solid" data-go aria-label="${t("Send")}">${I.send}</button>
      </div>`;
    const q = (s) => $(s, root);
    const p = { i, root, slot: i, stack: [] };
    p.s = new Sess(
      { term: q(".pane-term"), chat: q(".chat"), list: q(".chat-list"), foot: q(".chat-foot"), compose: q("textarea"), status: q(".term-status"), chips: q(".up-chips") },
      {
        view: () => setPaneMode(p, "term"), // "See options" on an approval prompt
        ended: (name) => { toast(t("Session “{name}” has ended", { name }), "cautionary"); assignPane(p, null); },
        chatLoaded: () => { if (p.s.past?.sub) renderPaneHead(p); },
        openSub: (b) => openSub(b, p),
      },
    );
    const sv = (Array.isArray(saved.panes) && saved.panes[i]) || {};
    const top = savedEntry(sv, i);
    if (top) {
      p.slot = top.slot;
      p.s.name = top.name;
      p.s.mode = top.mode;
      p.s.past = top.past;
    }
    if (Array.isArray(sv.stack)) {
      p.stack = sv.stack.slice(0, 4 * STACK_DEPTH - 1).map((x) => savedEntry(x, i)).filter(Boolean);
    }
    q("[data-back]").addEventListener("click", () => recallPane(p, 0));
    q("[data-stack]").addEventListener("click", (e) => openStack(p, e.currentTarget));
    q(".tokens").addEventListener("click", () => openTokenReport(p.s.name));
    p.s.loadDraft();
    if (iPad) {
      bindKeybar(q(".keybar"), p.s);
      q("[data-attach]").addEventListener("click", () => pickFiles(p.s));
    }
    q("[data-go]").addEventListener("click", () => { p.s.sendCompose(true); p.s.el.compose.focus(); });
    q(".seg").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) setPaneMode(p, b.dataset.mode); });
    q("[data-x]").addEventListener("click", () => assignPane(p, null));
    q("[data-pop]").addEventListener("click", () => popOut(p));
    q("[data-continue]").addEventListener("click", (e) => continuePast(p.s, e.currentTarget, (name) => placeIn(p, name)));
    q("[data-rename]").addEventListener("click", (e) => startRename(p.s.name, p.s.past, q(".pane-name"), e.currentTarget));
    for (const kind of ["model", "effort"]) q(`.pane-${kind}`).addEventListener("change", (e) => setModel(p.s.name, kind, e.currentTarget));
    root.addEventListener("focusin", () => focusPane(i));
    root.addEventListener("pointerdown", () => focusPane(i));
    root.addEventListener("dragover", (e) => { if (dragKind(e)) { e.preventDefault(); root.classList.add("drop"); } });
    root.addEventListener("dragleave", (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove("drop"); });
    root.addEventListener("drop", (e) => {
      root.classList.remove("drop");
      const kind = dragKind(e);
      if (!kind) return;
      e.preventDefault();
      if (kind === "stack") {
        const drag = stackDrag;
        if (!drag || drag.pane === p || !drag.pane.stack.includes(drag.entry)) return;
        const { name, past, mode } = drag.entry;
        assignPane(p, name, mode, past);
        focusPane(p.i);
      } else if (kind === "session") placeIn(p, e.dataTransfer.getData(SESSION_MIME));
      else if (kind === "sub") {
        let b = null;
        try { b = JSON.parse(e.dataTransfer.getData(SUB_MIME)); } catch { /* not ours */ }
        if (b && ["claude", "codex"].includes(b.agent) && SUB_ID_RE.test(b.id || "")) { assignPane(p, null, "chat", { ...subPast(b), info: b }); focusPane(i); }
      }
      else if (p.s.name) { focusPane(i); p.s.uploadFiles(e.dataTransfer.files); }
      else toast(t("Open a session in this pane first"), "cautionary");
    });
    $("#desk-grid").appendChild(root);
    desk.panes.push(p);
  }
}

function dragKind(e) {
  const types = [...(e.dataTransfer?.types || [])];
  if (stackDrag && types.includes(STACK_MIME)) return "stack";
  return types.includes(SESSION_MIME) ? "session" : types.includes(SUB_MIME) ? "sub" : types.includes("Files") ? "files" : null;
}

function defaultMode(name) {
  const s = sessionInfo(name);
  return !s || AGENTS.includes(agentOf(s)) ? "chat" : "term";
}

function ensureConn(s) { if (s.name && !s.ws) { s.retry = 0; s.connect(); } }

async function setPaneMode(p, mode) {
  const s = p.s;
  if (mode !== "term") s.exitScroll();
  s.mode = mode;
  s.showRewrite();
  s.el.chat.hidden = !(s.name || s.past) || mode !== "chat";
  s.el.term.hidden = !s.name || mode !== "term";
  p.root.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  saveLayout();
  if (s.past && mode === "chat" && p.i < desk.preset) s.loadChat(true);
  if (!s.name || p.i >= desk.preset) return;
  if (mode === "chat") { ensureConn(s); s.loadChat(true); return; }
  let fresh = false;
  if (!s.term) { await fontsReady; if (!s.term) { s.initTerm(); fresh = true; } }
  requestAnimationFrame(() => {
    if (!desk.on || p.i >= desk.preset || s.mode !== "term" || !s.name) return;
    s.fitNow();
    if (fresh && s.ws) { s.retry = 0; s.connect(); } // output was dropped while there was no terminal: re-attach to redraw
    else if (s.ws) s.send({ t: "r", ...s.size }); // showing the terminal claims the window size
    else ensureConn(s);
  });
}

function showPane(p) {
  const s = p.s, on = p.i < desk.preset;
  p.root.hidden = !on;
  if (!on || !s.name) s.disconnect();
  $(".pane-empty", p.root).hidden = !!(s.name || s.past);
  $(".composer", p.root).hidden = $(".seg", p.root).hidden = !!s.past; // read-only
  s.el.compose.disabled = !s.name;
  $("[data-go]", p.root).disabled = !s.name;
  if (iPad) $(".keybar", p.root).hidden = $("[data-attach]", p.root).disabled = !s.name;
  $("[data-x]", p.root).disabled = $("[data-pop]", p.root).disabled = !(s.name || s.past);
  p.root.querySelectorAll("[data-mode]").forEach((b) => { b.disabled = !s.name; });
  setPaneMode(p, s.mode);
  renderPaneHead(p);
}

// move a pane's session into a new window (e.g. on the other monitor), seeded with a one-pane layout
// shortcut: popped-out windows' layouts stay in localStorage after they close (tiny); prune if it ever matters
function popWindow(entry) {
  const win = Date.now().toString(36);
  localStorage.setItem(`desk:${win}`, JSON.stringify({ preset: 1, focused: 0, panes: [entry] }));
  if (window.open(`${location.pathname}?win=${win}`, `mcc-${win}`, "popup,width=1100,height=800")) return true;
  toast(t("The browser blocked the new window"), "cautionary");
  return false;
}

function popOut(p) {
  const s = p.s;
  if ((s.name || s.past) && popWindow({ name: s.name, mode: s.mode, past: s.past })) assignPane(p, null);
}

// A drag that ends outside this window, dropped on nothing, tears the session off into its own window.
const droppedOutside = (e) => !iPad && e.dataTransfer?.dropEffect === "none" && (e.screenX || e.screenY) &&
  (e.screenX < window.screenX || e.screenY < window.screenY || e.screenX >= window.screenX + window.outerWidth || e.screenY >= window.screenY + window.outerHeight);

const entryLabel = (x) => x.name || x.past.title || x.past.id;

function openStack(p, anchor) {
  // A non-modal popover lets the other panes receive the drop. Keep the source
  // mounted until dragend, even if its stack empties during the move.
  const menu = document.createElement("div");
  menu.className = "stack-menu";
  menu.popover = "auto";
  menu.setAttribute("role", "dialog");
  menu.setAttribute("aria-label", t("Previous sessions"));
  menu.innerHTML = `<header><strong>${t("Previous sessions")}</strong>
    <button class="icon-btn" aria-label="${t("Close stack menu")}">${I.close}</button></header>
    <div class="stack-list"></div><footer><small>${t("Drag to another pane or click to switch.")}</small></footer>`;
  $("header button", menu).onclick = () => menu.hidePopover();
  for (const [i, entry] of p.stack.entries()) {
    const row = document.createElement("div");
    const label = esc(entryLabel(entry));
    row.innerHTML = `<button draggable="true" data-recall="${i}" title="${label}">
      <span class="grip" aria-hidden="true">⠿</span><span>${label}</span><small>${entry.mode === "term" ? t("Terminal") : t("Chat")}</small>
      </button><button class="icon-btn" aria-label="${t("Remove {name} from stack", { name: label })}" title="${t("Remove from stack (session keeps running)")}">${I.close}</button>`;
    const item = $("[data-recall]", row);
    item.onclick = () => { menu.hidePopover(); recallPane(p, p.stack.indexOf(entry)); };
    item.ondragstart = e => {
      if (!p.stack.includes(entry)) { e.preventDefault(); return; }
      stackDrag = { pane: p, entry };
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(STACK_MIME, String(i));
      requestAnimationFrame(() => menu.classList.add("dragging"));
    };
    item.ondragend = (e) => {
      if (droppedOutside(e) && p.stack.includes(entry) && popWindow({ name: entry.name, mode: entry.mode, past: entry.past })) {
        p.stack = p.stack.filter(x => x !== entry);
        saveLayout();
        renderPaneHead(p);
      }
      stackDrag = null;
      desk.panes.forEach(q => q.root.classList.remove("drop"));
      menu.hidePopover();
    };
    $(".icon-btn", row).onclick = () => {
      p.stack = p.stack.filter(x => x !== entry);
      row.remove();
      saveLayout();
      renderPaneHead(p);
      if (!p.stack.length) menu.hidePopover();
    };
    $(".stack-list", menu).append(row);
  }
  menu.ontoggle = e => {
    if (e.newState === "closed") {
      if (stackDrag?.pane === p) stackDrag = null;
      menu.remove();
    }
  };
  document.body.append(menu);
  menu.showPopover();
  const rect = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(rect.bottom + 5, innerHeight - menu.offsetHeight - 8)) + "px";
}

function recallPane(p, index) {
  const entry = p.stack[index];
  if (!entry) return;
  assignPane(p, entry.name, entry.mode, entry.past);
  focusPane(p.i);
}

function assignPane(p, name, mode, past = null) {
  if (!name && !past) {
    // Closing, ending, or popping out consumes just the top entry.
    displayEntry(p, p.stack.shift());
  } else {
    const key = entryKey({ name, past });
    if (occupied(p) && entryKey(currentEntry(p)) === key) return;
    let previous;
    for (const q of desk.panes) {
      const index = q.stack.findIndex((x) => entryKey(x) === key);
      if (index >= 0) previous = q.stack.splice(index, 1)[0];
      if (q !== p && occupied(q) && entryKey(currentEntry(q)) === key) {
        previous = currentEntry(q);
        displayEntry(q, q.stack.shift());
      }
    }
    if (occupied(p)) p.stack.unshift(currentEntry(p));
    const slot = previous && previous.slot % desk.preset === p.i ? previous.slot : p.i;
    // Folding several panes together preserves each pane's own history allowance.
    let count = 1;
    p.stack = p.stack.filter((x) => x.slot !== slot || ++count <= STACK_DEPTH);
    displayEntry(p, { name, past, slot, mode: mode || previous?.mode || (name ? defaultMode(name) : "chat") });
  }
  p.used = Date.now();
  saveLayout();
  renderDesk();
}

function releaseEntry(p) {
  const s = p.s;
  s.disconnect();
  if (s.name && s.uploads.length) s.insertAtCursor(s.uploads.map((u) => u.path).join(" ") + " ");
  s.clearUploads();
  s.resetChat();
  if (s.term) s.term.reset();
  s.name = s.past = null;
}

function loadEntry(p, entry) {
  const { name = null, mode, past = null, slot = p.i } = entry || {};
  const s = p.s;
  p.slot = slot;
  s.name = name;
  s.past = name || !past ? null : (({ info, ...rest }) => rest)(past); // info: a subagent's bubble data, shown until the first load
  s.mode = past ? "chat" : mode || (name ? defaultMode(name) : s.mode);
  s.loadDraft();
  if (s.past?.sub) s.subInfo = past.info || null;
  if (name) desk.alerts.delete(name);
}

function displayEntry(p, entry) {
  releaseEntry(p);
  loadEntry(p, entry);
  showPane(p);
}

function placeIn(p, name, mode) {
  if (!NAME_RE.test(bare(name || ""))) return;
  if (p.s.name !== name) assignPane(p, name, mode);
  else if (mode && mode !== p.s.mode) setPaneMode(p, mode);
  focusPane(p.i, !iPad);
}

function sessionTarget() {
  const focused = desk.panes[desk.focused];
  if (!focused.s.name && !focused.s.past) return focused;
  return desk.panes.find((p) => p.i < desk.preset && !p.s.name && !p.s.past) || focused;
}

function place(name, mode) {
  const shown = desk.panes.find((q) => q.i < desk.preset && q.s.name === name);
  placeIn(shown || sessionTarget(), name, mode);
}

function placePast(e) {
  const shown = desk.panes.find((q) => q.i < desk.preset && q.s.past && conversationKey(q.s.past) === conversationKey(e));
  if (shown) { focusPane(shown.i); return; }
  const p = sessionTarget();
  assignPane(p, null, "chat", e);
  focusPane(p.i);
}

// resume a past conversation as a new tmux session, then open(name) if sess still shows it
async function continuePast(sess, btn, open) {
  const past = sess.past;
  if (!past) return;
  const name = uniqueName(`${(baseName(past.cwd) || "home").slice(0, 30)}-${past.id.slice(-4)}`, past.pc);
  btn.classList.add("loading");
  try {
    await api(pcApi(past.pc, "/api/sessions"), { method: "POST", body: JSON.stringify({ name, dir: past.cwd, account: "auto", resume: past.id, profile: past.profile || "" }) });
    await loadSessions();
    useFolder((past.pc ? LX : "") + name);
    if (sess.past === past) open((past.pc ? LX : "") + name);
    loadHistory();
  } catch (err) {
    toast(err.message, "negative", 4000);
  } finally {
    btn.classList.remove("loading");
  }
}

/* subagents open only from their bubble (click or drag), read-only: an empty pane, else the least recently talked-in one */
// when a pane last saw a conversation turn: its session's last prompt/answer (status ts from the hooks, else tmux
// activity); panes showing a past conversation or subagent count from when they were opened. Seconds.
function lastTalk(q) {
  const s = q.s.name && sessionInfo(q.s.name);
  return s ? (s.status?.ts || s.activity || 0) : q.s.past ? (q.used || 0) / 1000 : 0;
}
function subTarget(parent) {
  const panes = desk.panes.filter((q) => q.i < desk.preset && q !== parent);
  return panes.find((q) => !q.s.name && !q.s.past) || panes.sort((a, b) => lastTalk(a) - lastTalk(b))[0];
}
const subPane = (b) => desk.panes.find((q) => q.i < desk.preset && q.s.past?.sub && conversationKey(q.s.past) === conversationKey(b));

function openSub(b, parent) {
  const shown = subPane(b);
  const p = shown || (desk.preset > 1 && subTarget(parent)) || desk.panes[desk.focused];
  if (!shown) assignPane(p, null, "chat", { ...subPast(b), info: b });
  focusPane(p.i);
}

function focusPane(i, focusInput) {
  if (i >= desk.preset) return;
  desk.panes[i].used = Date.now();
  if (desk.focused !== i) { desk.focused = i; saveLayout(); }
  desk.panes.forEach((p) => p.root.classList.toggle("focused", p.i === i));
  const p = desk.panes[i];
  if (p.s.name && desk.alerts.delete(p.s.name)) renderDesk();
  if (focusInput && p.s.name) (p.s.mode === "term" && p.s.term ? p.s.term : p.s.el.compose).focus();
}

// Remember the original slot when folding, so a 4 → 1 → 4 round trip restores
// the same groups. A stack built in a single pane can also be split from scratch.
function redistribute(n) {
  const groups = Array.from({ length: n }, () => []);
  const focused = desk.panes[desk.focused];
  const focusKey = occupied(focused) && entryKey(currentEntry(focused));
  const recent = (q) => Math.max(lastTalk(q), (q.used || 0) / 1000);
  const order = [...desk.panes].sort((a, b) => Number(b === focused) - Number(a === focused) || recent(b) - recent(a));
  const lists = order.map((p) => occupied(p) ? [currentEntry(p), ...p.stack] : p.stack);
  // Deal the visible entries first, then one history level at a time.
  for (let level = 0; level < Math.max(...lists.map((xs) => xs.length)); level++) {
    for (const list of lists) {
      const entry = list[level];
      if (entry) groups[entry.slot % n].push(entry);
    }
  }
  for (let i = 0; i < n; i++) {
    if (groups[i].length) continue;
    // Split the largest stack in alternating order, leaving its top in place.
    const donor = groups.reduce((a, b) => a.length >= b.length ? a : b);
    if (donor.length < 2) break;
    groups[groups.indexOf(donor)] = donor.filter((_, k) => k % 2 === 0);
    groups[i] = donor.filter((_, k) => k % 2 === 1).map((x) => ({ ...x, slot: i }));
  }
  desk.preset = n;
  if (focusKey) desk.focused = Math.max(0, groups.findIndex((g) => g.length && entryKey(g[0]) === focusKey));
  // Release moving sessions before loading their drafts into new destinations.
  for (const p of desk.panes) {
    const top = groups[p.i]?.[0];
    if (occupied(p) && (!top || entryKey(top) !== entryKey(currentEntry(p)))) releaseEntry(p);
  }
  for (const p of desk.panes) {
    const [top, ...stack] = groups[p.i] || [];
    p.stack = stack;
    if (!occupied(p)) loadEntry(p, top);
  }
}

function setPreset(n) {
  if (n !== desk.preset || desk.panes.slice(n).some(occupied)) redistribute(n);
  desk.focused = Math.min(desk.focused, n - 1);
  $("#desk-grid").dataset.n = n;
  document.querySelectorAll("[data-preset]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.preset === n)));
  desk.panes.forEach(showPane);
  focusPane(desk.focused);
  saveLayout();
  renderDesk();
}

function renderPaneHead(p) {
  const stack = $(".pane-stack", p.root);
  stack.hidden = !p.stack.length;
  const close = $("[data-x]", p.root);
  close.title = p.stack.length ? t("Close and show previous session") : t("Close pane (the session keeps running)");
  if (p.stack.length) {
    const previous = entryLabel(p.stack[0]);
    const back = $("[data-back]", stack);
    back.title = t("Previous · {name} (Alt+Backquote)", { name: previous });
    back.setAttribute("aria-label", t("Back to {name}", { name: previous }));
    $("[data-stack]", stack).title = t("Switch, drag or remove previous sessions");
    $("span", stack).textContent = p.stack.length + 1;
  }
  const name = p.s.name, past = p.s.past, s = sessionInfo(name), agent = past ? past.agent : agentOf(s);
  $(".pane-name", p.root).textContent = name || (past && (past.title || t("Past conversation"))) || t("Pane {n}", { n: p.i + 1 });
  $(".pane-name", p.root).title = past ? (past.sub ? `${past.title} · ${t("subagent, read-only")}` : `${past.title} · ${past.cwd}`) : name || "";
  $("[data-rename]", p.root).hidden = !(name || past) || !!past?.sub || !!s?.host;
  $("[data-rename]", p.root).setAttribute("aria-label", name ? t("Rename session {name}", { name }) : t("Rename this conversation"));
  const cont = $("[data-continue]", p.root);
  cont.hidden = !past || !!past.sub || !!past.host; // Windows: resume there with `wm claude --resume <id>`
  if (past) cont.title = t("Resume this conversation in a new session in {folder}", { folder: past.cwd }) + `${{ claude: ` (${t("default Claude account")})`, codex: " (codex resume)", gemini: " (agy --conversation)" }[past.agent] || ""}`;
  const live = name && !past && s;
  renderTokens($(".tokens", p.root), live?.tokens);
  renderCache($(".cache-note", p.root), live?.tokens);
  for (const kind of ["model", "effort"]) { // Claude and Codex: switch for this session only (server drives the CLI's picker)
    const sel = $(`.pane-${kind}`, p.root);
    sel.hidden = (windowsLocal && !s?.pc) || !(live && !s.host && (agent === "claude" || agent === "codex"));
    if (sel.hidden) continue;
    if (sel.dataset.agent !== agent) { sel.innerHTML = paneOptions(agent, kind); sel.dataset.agent = agent; }
    if (document.activeElement !== sel && !sel.disabled) sel.value = s[kind] || "";
  }
  const info = past?.sub && p.s.subInfo, sm = info ? subModel(info) : "";
  const tags = agentIcon(agent) + winBadge(past || s) + profileBadge(past || s) + (live && agent === "gemini" && (s.model || s.effort) ? `<span class="badge neutral">${esc([s.model, s.effort].filter(Boolean).join(" · "))}</span>` : "") +
    (past?.sub ? (sm ? `<span class="badge neutral">${esc(sm)}</span>` : "") +
      (info ? statusBadge({ state: info.running ? "running" : "done" }) : `<span class="badge neutral">${t("subagent")}</span>`)
    : past ? `<span class="badge neutral">${t("past · read-only")}</span>` : statusBadge(agent && agent !== "shell" && s.status));
  const box = $(".pane-tags", p.root);
  if (box.innerHTML !== tags) box.innerHTML = tags;
  p.root.classList.toggle("alert", !!name && desk.alerts.has(name));
  if (WIN && p.i === 0) document.title = name || past?.title || APP_TITLE; // a popped-out window is named after its session
}

async function setModel(name, kind, sel) {
  const s = sessionInfo(name), v = sel.value;
  sel.disabled = true;
  const value = v || t("default");
  toast(kind === "model" ? t("Switching model to {value}…", { value }) : t("Switching effort to {value}…", { value }), "normal", 15000);
  try {
    await api(`/api/sessions/${encodeURIComponent(name)}/model`, { method: "POST", body: JSON.stringify({ [kind]: v }) });
    if (s) s[kind] = v;
    toast(kind === "model" ? t("Model: {value} (this session only)", { value }) : t("Effort: {value} (this session only)", { value }), "positive");
  } catch (err) {
    sel.value = (s && s[kind]) || "";
    toast(err.message, "negative", 5000);
  } finally {
    sel.disabled = false;
  }
}

/* ✎ rename in place: Enter saves, Esc or leaving the field cancels */
function editInline(target, value, max, label, save, btn) {
  const input = document.createElement("input");
  Object.assign(input, { className: "inline-edit", value, maxLength: max, spellcheck: false });
  input.setAttribute("aria-label", label);
  target.hidden = true;
  target.after(input);
  desk.editing = true;
  let done = false;
  const finish = async (ok) => {
    if (done) return;
    done = true;
    let kept = value, v = input.value.trim();
    if (ok && v !== value) try { await save(v); kept = v; } catch (err) { toast(err.message, "negative", 4000); }
    const refocus = document.activeElement === input;
    input.remove();
    target.hidden = false;
    desk.editing = false;
    renderDesk();
    // a re-rendered sidebar row has a new ✎ button: find it by what it renames
    const again = btn.isConnected ? btn : btn.dataset.projectName ?
      $(`[data-project-name="${CSS.escape(btn.dataset.projectName)}"]`, listEl()) : $(btn.dataset.renamePast ? `[data-rename-past="${CSS.escape(btn.dataset.renamePast)}"]` : `.ds[data-name="${CSS.escape(kept)}"] [data-rename]`, listEl());
    if (refocus && again) again.focus();
  };
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") finish(true);
    else if (e.key === "Escape") finish(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  input.addEventListener("blur", () => finish(false));
  input.focus();
  input.select();
}

function startRename(name, past, target, btn) {
  if (name) editInline(target, bare(name), 40, t("New name for {name}", { name: bare(name) }), (v) => renameSession(name, v), btn);
  else if (past) editInline(target, past.title, 120, t("Conversation title (empty = automatic)"), (v) => renamePast(past, v), btn);
}

async function renameSession(old, typed) {
  if (!NAME_RE.test(typed)) throw new Error(t("Use letters, numbers, - or _ (max 40)."));
  await api(`/api/sessions/${encodeURIComponent(old)}/rename`, { method: "POST", body: JSON.stringify({ name: typed }) });
  const name = (onLinux(old) ? LX : "") + typed;
  const draft = localStorage.getItem(`draft:${old}`);
  if (draft !== null) { localStorage.setItem(`draft:${name}`, draft); localStorage.removeItem(`draft:${old}`); }
  if (desk.alerts.delete(old)) desk.alerts.add(name);
  for (const p of desk.panes) for (const x of p.stack) if (x.name === old) x.name = name;
  for (const p of desk.panes) if (p.s.name === old) { p.s.name = name; if (p.s.ws) { p.s.retry = 0; p.s.connect(); } }
  saveLayout();
  await loadSessions();
}

async function renamePast(past, title) {
  const r = await api(pcApi(past.pc, `/api/history/${past.agent}/${encodeURIComponent(past.id)}/title`) + `?${conversationScope(past)}`, { method: "POST", body: JSON.stringify({ title }) });
  for (const x of [...desk.history.flatMap((f) => f.items), ...desk.panes.flatMap((p) => [p.s.past, ...p.stack.map((x) => x.past)]), SUBV.past]) {
    if (x && conversationKey(x) === conversationKey(past)) x.title = r.title;
  }
  saveLayout();
}

/* AI usage strip (desktop sidebar, top of the phone home): 5h % · week %, 5h reset time; weekly reset in the tooltip */
const hm = (t) => new Date(t * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dhm = (t) => new Date(t * 1000).toLocaleString(LANG === "ko" ? LOCALE : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
async function loadUsage() {
  let u, lx = null;
  const remote = linuxServer && api("/api/linux/usage").catch(() => null);
  try { u = await api("/api/usage"); lx = remote && await remote; } catch { return; }
  const rows = [...usageRows(u, lx ? t("This PC") : ""), ...(lx ? usageRows(lx, t("Linux server")) : [])];
  for (const el of [$("#desk-usage"), $("#home-usage")]) {
    el.innerHTML = rows.join("");
    el.setAttribute("aria-label", [t("Open usage report"), ...Array.from(el.querySelectorAll(".du"), row => row.title)].join(". "));
    el.hidden = !rows.length;
  }
}
function usageRows(u, where = "") {
  const pct = (v) => (v == null ? "–" : `${Math.round(v)}%`);
  const rows = [["claude", "Claude"], ["codex", "Codex"], ["gemini", "Gemini"]].filter(([k]) => u[k]).map(([k, name]) => {
    const x = u[k];
    const five = { pct: pct(x.five), time: x.fiveReset && hm(x.fiveReset) }, week = { pct: pct(x.week), time: x.weekReset && dhm(x.weekReset) };
    const tip = (k === "claude" ? t("{name} (active account)", { name }) : t("{name} (default CLI login)", { name })) + ": " +
      [x.fiveReset ? t("5-hour {pct}, resets {time}", five) : t("5-hour {pct}", five), x.weekReset ? t("week {pct}, resets {time}", week) : t("week {pct}", week)].join(" · ") +
      (x.asOf ? " " + t("(as of {time})", { time: hm(x.asOf) }) : "");
    // one thin line gauge each for the 5-hour and weekly windows
    const gauge = (label, v, reset) => `<span class="dg-gauge${v >= 80 ? " hot" : ""}"><b>${label}</b><i><u style="width:${Math.min(100, v || 0)}%"></u></i><span>${pct(v)}</span><span class="t-caption1">${reset}</span></span>`;
    // two lines per AI: the 5-hour window, then the week, each with its reset time
    const tip2 = where ? `${where} · ${tip}` : tip;
    return `<span class="du" role="group" title="${esc(tip2)}" aria-label="${esc(tip2)}">${I[k]}<span class="du-lines">${gauge(t("5h"), x.five, x.fiveReset ? hm(x.fiveReset) : t("reset"))}` +
      `${gauge(t("W"), x.week, x.weekReset ? dhm(x.weekReset) : t("reset"))}</span></span>`;
  });
  return where && rows.length ? [`<span class="du-pc t-caption1">${esc(where)}</span>`, ...rows] : rows;
}

/* ------------------------------------------------------------ usage history */
const usageAgents = [["claude", "Claude"], ["codex", "Codex"], ["gemini", "agy"]];
const usageKinds = {new:"new", cache_read:"read", cache_write:"write", output:"out"};
const usageDialog = $("#usage-dialog");
const usageDay = new Intl.DateTimeFormat(LOCALE, {month:"short", day:"numeric"});
const usageSum = (row, key) => usageAgents.reduce((sum, [agent]) => sum + (row[agent]?.[key] || 0), 0);
const usageMoney = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD", maximumFractionDigits:4});

function usagePoints(n) {
  return n == null ? "—" : n === 1 ? t("{n} pt", { n }) : t("{n} pts", { n });
}

function usageCard([agent, name], report) {
  const a = report.agents[agent], first = report.quota[agent][0];
  const input = a.new + a.read + a.write;
  const hit = input ? Math.round(1000 * a.read / input) / 10 + "%" : "—";
  return `<section data-agent="${agent}">
    <div class="usage-stats">
      <h3 class="t-body1">${I[agent]}${name}<b>${t("{n} tokens", { n: tokenCount(a.tokens) })}</b></h3>
      <dl><dt>${t("Requests")}</dt><dd>${exactTokens.format(a.requests)}</dd>
        <dt>${t("Cache hit")}</dt><dd>${hit}</dd>
        <dt>${t("Weekly quota used")}</dt><dd>${usagePoints(a.weekUsed)}</dd>
        <dt>${t("5-hour quota used")}</dt><dd>${usagePoints(a.fiveUsed)}</dd></dl>
      ${a.weekPerMillion == null ? "" : `<p>${t("≈{n}% of weekly quota per 1M tokens", { n: a.weekPerMillion })}</p>`}
      <p>${first ? t("Recording quota since {time}", { time: tokenDate.format(first[0] * 1000) }) : t("No quota readings yet")}</p>
    </div>
    ${agent === "codex" ? usageCost(report.codex) : ""}
  </section>`;
}

function usageCost({usd, allowanceUsd, priorityTokens, ultrafastTokens, unpriced}) {
  return `<div id="usage-cost"><div><h3 class="t-body1">${I.codex}${t("Codex pricing")}</h3>
    <span>${t("API-equivalent {cost}", { cost: `<b>${usageMoney.format(usd)}</b>` })}</span>
    <span>${t("Allowance-weighted {cost}", { cost: `<b>${usageMoney.format(allowanceUsd)}</b>` })}</span></div>
    ${priorityTokens ? `<p>${t("{n} priority tokens count without a multiplier.", { n: exactTokens.format(priorityTokens) })}</p>` : ""}
    ${ultrafastTokens ? `<p>${t("Ultrafast multipliers apply to {n} tokens.", { n: exactTokens.format(ultrafastTokens) })}</p>` : ""}
    ${unpriced.length ? `<p>${t("Costs exclude unpriced models ({models}).", { models: esc(unpriced.join(", ")) })}</p>` : ""}</div>`;
}

function usageBucketDetail(report, bucket) {
  const end = Math.min(report.end, bucket.t + report.step);
  const until = usageDay.format(end * 1000) === usageDay.format(bucket.t * 1000) ? hm(end) : tokenDate.format(end * 1000);
  const header = `<strong>${tokenDate.format(bucket.t * 1000)} – ${until}</strong>
    <div>${t("Total tokens")} <b>${exactTokens.format(usageSum(bucket, "tokens"))}</b></div>`;
  if (report.agent) {
    const counts = bucket[report.agent];
    const kinds = tokenKinds.map(([key, label]) =>
      `<div data-kind="${key}"><span>${label}</span> <b>${exactTokens.format(counts?.[usageKinds[key]] || 0)}</b></div>`);
    return `${header} ${kinds.join(" ")} <div>${t("Requests")} <b>${exactTokens.format(counts?.requests || 0)}</b></div>`;
  }
  const rows = usageAgents.map(([agent, name]) => {
    const a = bucket[agent];
    return `<div data-agent="${agent}"><span>${name}</span> <b>${exactTokens.format(a?.tokens || 0)}</b>
      <span>${requestCount(a?.requests || 0, exactTokens.format)}</span></div>`;
  });
  return `${header} ${rows.join(" ")} <div>${t("Codex API-equivalent")} <b>${usageMoney.format(bucket.codex?.usd || 0)}</b></div>`;
}

// Both plots reserve a full slot for the current, partial bucket. Quota points
// keep their actual timestamps inside each slot, including after a reset.
function usageAxes({buckets, start, step}, width) {
  const left = 46, right = width - 5;
  const slot = (right - left) / buckets.length;
  const x = t => left + (t - start) / step * slot;
  const daily = step >= 21600;
  const spacing = daily ? 60 : 54;
  let ticks = "", lastX = -Infinity;
  for (const {t} of buckets) {
    // Label the first slot of each day, even when the viewer and server use different time zones.
    if (daily && step < 86400 && new Date(t * 1000).getHours() >= step / 3600) continue;
    if (x(t) - lastX < spacing || x(t) > right - 22) continue;
    ticks += `<text x="${x(t)}" y="-5" text-anchor="middle">${daily ? usageDay.format(t * 1000) : hm(t)}</text>`;
    lastX = x(t);
  }
  function chart(title, height, max, format, marks) {
    const bottom = height + 10, y = n => bottom - height * n / max;
    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const value = max * i / 4;
      grid += `<path class="usage-grid" d="M${left} ${y(value)}H${right}"/>
        <text x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${format(value)}</text>`;
    }
    return `<svg role="img" aria-label="${title}" width="100%" height="${bottom + 26}">
      <title>${title}</title>${grid}<g transform="translate(0 ${bottom + 26})">${ticks}</g>${marks(y, bottom)}</svg>`;
  }
  return {chart, x, slot};
}

function usageBarChart({buckets, agents}, byKind, {chart, x, slot}, legend) {
  const series = byKind ? tokenKinds : usageAgents;
  const attr = byKind ? "data-kind" : "data-agent";
  const value = (row, key) => byKind ? usageSum(row, usageKinds[key]) : row[key]?.tokens || 0;
  if (legend) legend.innerHTML = series.map(([key, label]) =>
    `<span ${attr}="${key}">${label} <b>${tokenCount(value(agents, key))}</b></span>`).join("");
  const peak = Math.max(0, ...buckets.map(b => usageSum(b, "tokens")));
  if (!peak) return "";
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(peak / 4)));
  const max = Math.ceil(peak / (unit * 4)) * unit * 4;
  return chart(byKind ? t("Tokens by kind") : t("Tokens by agent"), 148, max, compactTokens, (y, bottom) =>
    buckets.map((b, index) => {
      let sum = 0;
      const stack = series.map(([key, label]) => {
        const count = value(b, key);
        if (!count) return "";
        const base = y(sum);
        sum += count;
        return `<rect ${attr}="${key}" x="${slot * 0.12}" width="${slot * 0.76}" y="${y(sum)}" height="${base - y(sum)}">
          <title>${label}: ${exactTokens.format(count)}</title></rect>`;
      }).join("");
      return `<g data-bucket="${index}" transform="translate(${x(b.t)} 0)">
        ${stack}<rect class="usage-hit" width="${slot}" height="${bottom}"/></g>`;
    }).join(""));
}

function drawUsageQuota({quota}, {chart, x}) {
  const active = [], descriptions = [];
  function quotaLines(y) {
    let lines = "";
    for (const [agent, name] of usageAgents) {
      const readings = quota[agent];
      if (!readings.length) continue;
      active.push(`<span data-agent="${agent}">${name}</span>`);
      for (const column of [2, 1]) {
        const points = [];
        let cx, cy, latest;
        for (const reading of readings) {
          if (reading[column] == null) continue;
          latest = reading[column];
          cx = x(reading[0]).toFixed(2);
          cy = y(latest);
          points.push(`${cx},${cy}`);
        }
        if (!points.length) continue;
        const title = column === 2 ? t("{name} weekly quota, latest {n}%", { name, n: latest }) : t("{name} 5-hour quota, latest {n}%", { name, n: latest });
        descriptions.push(title);
        lines += `<g data-agent="${agent}"><title>${title}</title>
          <polyline points="${points.join(" ")}" ${column === 1 ? 'stroke-dasharray="5 4"' : ""}/>
          <circle cx="${cx}" cy="${cy}" r="3"/></g>`;
      }
    }
    return lines;
  }
  const plot = chart(t("Subscription quota used over time"), 100, 100, n => n + "%", quotaLines);
  $("#usage-quota-key").innerHTML = active.join("");
  $("#usage-quota").innerHTML = descriptions.length ? plot : `<p>${t("No quota readings yet")}</p>`;
  $("#usage-quota svg")?.setAttribute("aria-label", descriptions.join(". "));
}

function bindUsagePlot(dialog, signal) {
  const plot = $(".usage-plot", dialog), legend = $("#usage-legend", dialog);
  const bars = $(".usage-bars", plot), detail = $(".usage-detail", plot), empty = $(".usage-empty", plot);
  let report, byKind, index, lastWidth = 0;
  function hideDetail() {
    detail.hidden = true;
    $(".selected", bars)?.classList.remove("selected");
  }
  function inspect(i, visible = true) {
    hideDetail();
    index = i;
    detail.innerHTML = usageBucketDetail(report, report.buckets[i]);
    bars.setAttribute("aria-valuenow", i + 1);
    bars.setAttribute("aria-valuetext", detail.textContent.replace(/\s+/g, " "));
    if (!visible) return;
    const bar = $(`[data-bucket="${i}"]`, bars);
    bar.classList.add("selected");
    detail.hidden = false;
    detail.classList.toggle("right", i < report.buckets.length / 2);
  }
  function draw() {
    if (!report || !dialog.open) return;
    lastWidth = plot.clientWidth;
    if (!lastWidth) return;
    const axes = usageAxes(report, lastWidth);
    const svg = usageBarChart(report, byKind, axes, legend);
    bars.innerHTML = svg;
    bars.hidden = !svg;
    empty.hidden = !!svg;
    if (!svg) empty.textContent = t("No tokens recorded in this window");
    if (dialog === usageDialog) drawUsageQuota(report, axes);
    if (bars.hidden) return hideDetail();
    bars.setAttribute("aria-valuemax", report.buckets.length);
    inspect(Math.min(index, report.buckets.length - 1), !detail.hidden);
  }
  // Changing width changes the tick spacing. A height change after drawing does not.
  const observer = new ResizeObserver(() => {
    if (lastWidth !== plot.clientWidth) draw();
  });
  observer.observe(plot);
  signal.addEventListener("abort", () => { observer.disconnect(); hideDetail(); });
  bars.addEventListener("keydown", e => {
    const last = report.buckets.length - 1;
    const next = {ArrowLeft:index-1, ArrowDown:index-1, ArrowRight:index+1, ArrowUp:index+1, Home:0, End:last}[e.key];
    if (next == null) return;
    e.preventDefault();
    inspect(Math.max(0, Math.min(next, last)));
  }, {signal});
  bars.addEventListener("focus", () => { if (bars.matches(":focus-visible")) inspect(index); }, {signal});
  bars.addEventListener("blur", hideDetail, {signal});
  $(".account-body", dialog).addEventListener("scroll", hideDetail, {signal});
  function atPointer(e) {
    const bar = e.target.closest("[data-bucket]");
    if (!bar) {
      if (!detail.hidden) hideDetail();
    } else if (detail.hidden || index !== +bar.dataset.bucket) inspect(+bar.dataset.bucket);
  }
  // Replacing the SVG on refresh can fire pointerover even when the pointer hasn't moved.
  bars.addEventListener("pointermove", e => { if (e.pointerType === "mouse") atPointer(e); }, {signal});
  bars.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hideDetail(); }, {signal});
  bars.addEventListener("click", atPointer, {signal});
  dialog.addEventListener("pointerdown", e => { if (!bars.contains(e.target)) hideDetail(); }, {signal});

  return {
    clear(message) {
      report = null;
      hideDetail();
      bars.hidden = true;
      bars.replaceChildren();
      empty.hidden = false;
      empty.textContent = message;
    },
    update(next, kind) {
      if (!report) index = next.buckets.length - 1;
      report = next;
      byKind = kind;
      draw();
    },
  };
}

function pressUsageButtons(buttons, active) {
  buttons.forEach(b => b.setAttribute("aria-pressed", b === active));
}

function bindUsageWindow(group, key, signal, onChange) {
  const buttons = [...group.children];
  let selected = buttons.find(b => b.dataset.window === localStorage[key]) || buttons[1];
  pressUsageButtons(buttons, selected);
  buttons.forEach(button => button.addEventListener("click", () => {
    if (selected === button) return;
    selected = button;
    localStorage[key] = button.dataset.window;
    pressUsageButtons(buttons, selected);
    onChange();
  }, {signal}));
  return () => selected.dataset.window;
}

function openUsageReport() {
  const body = $("#usage-body"), content = $("#usage-content"), status = $("#usage-status");
  const modes = [...$("#usage-mode").children];
  const controller = new AbortController(), {signal} = controller;
  const plot = bindUsagePlot(usageDialog, signal);
  let report, request, timer, byKind = false;
  const selectedWindow = bindUsageWindow($("#usage-window"), "usageWindow", signal, () => {
    report = null;
    plot.clear("");
    refresh();
  });

  async function refresh() {
    clearTimeout(timer);
    request?.abort();
    const current = request = new AbortController();
    const remote = windowsLocal && linuxServer;
    if (!report) {
      status.textContent = t("Loading usage…");
      content.hidden = true;
      body.scrollTop = 0;
    }
    try {
      const next = await api(pcApi(remote, "/api/usage/history") + "?window=" + selectedWindow(), {signal:current.signal});
      if (current.signal.aborted || !usageDialog.open) return;
      report = next;
      $("#usage-host").textContent = remote ? t("Linux server") : "";
      status.textContent = report.indexing ? t("Indexing CLI logs… Usage may be incomplete.") : "";
      $("#usage-tokens").innerHTML = t("{n} tokens", { n: tokenCount(usageSum(report.agents, "tokens")) });
      $("#usage-cards").innerHTML = usageAgents.map(agent => usageCard(agent, report)).join("");
      content.hidden = false;
      plot.update(report, byKind);
    } catch (err) {
      if (current.signal.aborted) return;
      status.textContent = err.message;
    }
    timer = setTimeout(refresh, 60000);
  }
  pressUsageButtons(modes, modes[0]);
  modes.forEach(button => button.addEventListener("click", () => {
    pressUsageButtons(modes, button);
    byKind = button === modes[1];
    plot.update(report, byKind);
  }, {signal}));
  usageDialog.addEventListener("close", () => {
    clearTimeout(timer);
    request.abort();
    controller.abort();
  }, {once:true});
  content.hidden = true;
  $("#usage-host").textContent = "";
  usageDialog.showModal();
  refresh();
}

setIcon("#usage-close", I.close);
$("#usage-close").onclick = () => usageDialog.close();
$("#desk-usage-report").insertAdjacentHTML("beforeend", I.chevronR);
for (const link of document.querySelectorAll(".desk-usage, #desk-usage-report")) link.onclick = openUsageReport;

// a Linux server folder as the page keys it; its Windows-PC group is this PC's own
const linuxFolder = (f) => ({ ...f, cwd: LX + f.cwd, pc: "linux", items: f.items.map((e) => ({ ...e, pc: "linux" })) });
async function loadHistory() {
  const remote = linuxServer && api("/api/linux/history").then(({ folders }) =>
    folders.filter((f) => f.cwd !== WIN_GROUP).map(linuxFolder), () => desk.history.filter((f) => f.pc));
  try {
    desk.history = [...(await api("/api/history")).folders, ...(remote ? await remote : [])];
    desk.historyLoaded = true;
    renderDesk();
  } catch { desk.historyLoaded = true; /* the sidebar still shows live sessions */ }
}

async function morePast(cwd) {
  const f = desk.history.find((x) => x.cwd === cwd);
  if (!f) return;
  try {
    const { folders } = await api(pcApi(f.pc, "/api/history") + `?cwd=${encodeURIComponent(bare(cwd))}&offset=${f.items.length}`);
    if (folders[0]) f.items.push(...(f.pc ? linuxFolder(folders[0]) : folders[0]).items);
    renderDesk();
  } catch (err) { toast(err.message, "negative"); }
}

// folders the user picked on this device ("myFolders"). Starting a session in one picks it too, or the new session would be hidden.
const groupKey = (s) => (s.pc ? LX + s.path : s.host ? WIN_GROUP : s.path);
const myFolders = () => new Set(loadJSON("myFolders", []));
const onlyMine = () => localStorage.getItem("myFoldersOnly") === "1";
function setMyFolder(cwd, on) {
  const mine = myFolders();
  if (mine.has(cwd) === on) return;
  on ? mine.add(cwd) : mine.delete(cwd);
  localStorage.setItem("myFolders", JSON.stringify([...mine]));
  renderDesk();
}
function useFolder(name) {
  const s = sessionInfo(name);
  if (s) setMyFolder(groupKey(s), true);
}

// one group per folder (live sessions + past conversations): folders never dragged come first, then the order saved
// by dragging folder headers ("deskOrder"). Recency orders folders and the sessions in them only when the page
// starts (user decision 2027-01-02: a list that re-sorted itself moved things away from where the user remembered
// them, and re-sorting when the app is reopened is enough). Until then a row keeps its place, and a new one joins the top.
const placed = new Map(); // folder path or "s:" + session name -> its place, lower is higher up
function keepPlace(items, key, time) {
  const fresh = items.filter((x) => !placed.has(key(x))).sort((a, b) => (time(b) || 0) - (time(a) || 0)); // ties keep the server's order
  const top = -(placed.size + fresh.length);
  fresh.forEach((x, i) => placed.set(key(x), top + i));
  return items.sort((a, b) => placed.get(key(a)) - placed.get(key(b)));
}
function deskGroups() {
  const groups = new Map();
  const get = (cwd) => groups.get(cwd) || groups.set(cwd, { cwd, t: 0, live: [], past: null }).get(cwd);
  for (const s of state.sessions) { const g = get(groupKey(s)); g.live.push(s); g.t = Math.max(g.t, s.activity); }
  for (const f of desk.history) { const g = get(f.cwd); g.past = f; g.t = Math.max(g.t, f.mtime); }
  const order = loadJSON("deskOrder", []);
  const rank = (g) => { const i = order.indexOf(g.cwd); return i < 0 ? -1 : i; };
  // not before the history is in: its folders would all count as new and land above the open ones
  if (!desk.historyLoaded) return [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.t - a.t);
  for (const g of groups.values()) keepPlace(g.live, (x) => "s:" + x.name, (x) => x.activity);
  return keepPlace([...groups.values()], (g) => g.cwd, (g) => g.t).sort((a, b) => rank(a) - rank(b));
}

async function saveProjectName(key, name) {
  const saved = await api(pcApi(onLinux(key) && "linux", "/api/projects/name"), {method:"POST", body:JSON.stringify({cwd:bare(key), name})});
  state.projectNames = {...state.projectNames, [key]:saved.name};
}

function explorerAvailable(key) {
  const cwd = bare(key), home = cwd === "~" || cwd.startsWith("~/");
  return cwd !== WIN_GROUP && (onLinux(key) ? home : windowsLocal || (onWindows && home));
}

async function openProjectFolder(key) {
  if (windowsLocal) {
    const body = onLinux(key) ? {cwd:bare(key), share:shareHost()} : {cwd:key};
    try { await api("/api/projects/explorer", {method:"POST", body:JSON.stringify(body)}); }
    catch (err) { toast(err.message, "negative"); }
    return;
  }
  const cwd = key;
  try { await api("/api/projects/explorer", {method:"POST", body:JSON.stringify({cwd, share:shareHost()})}); return; }
  catch { /* this PC has no `pc` helper: copy the path instead */ }
  const relative = cwd === "~" ? "." : cwd.slice(2);
  // No helper needed: copy the Samba path on the host serving this page (the Tailscale name) for Explorer's address bar.
  const unc = `\\\\${shareHost()}\\home` + (relative === "." ? "" : "\\" + relative.replaceAll("/", "\\"));
  navigator.clipboard?.writeText(unc).then(
    () => toast(t("Copied {path} — paste it in File Explorer's address bar (Win+E, Ctrl+L, Ctrl+V)", { path: unc }), "positive", 6000),
    () => {});
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(relative)))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  location.href = "domus-folder://open/" + encoded;
}

function editProjectName(cwd) {
  // The list may have refreshed while the details sheet was open.
  const btn = $(`[data-project-name="${CSS.escape(cwd)}"]`, listEl());
  if (!btn) return;
  const target = $(".dg-project", btn.closest(".dg-head"));
  editInline(target, state.projectNames?.[cwd] || "", 100, t("Project name (empty restores path)"),
    value => saveProjectName(cwd, value), btn);
}

function folderDetails(cwd) {
  const group = deskGroups().find((g) => g.cwd === cwd);
  if (!group) return;
  const path = bare(cwd), live = group.live.length, past = group.past?.total || 0;
  const items = [{icon:I.folder, label:t("Copy path"), onClick:async () => {
    try { await navigator.clipboard.writeText(path); toast(t("Path copied"), "positive"); }
    catch { toast(t("Could not copy path"), "negative"); }
  }}];
  if (explorerAvailable(cwd)) items.push({icon:I.open, label:t("Open in File Explorer"), onClick:() => openProjectFolder(cwd)});
  items.push({icon:I.edit, label:t("Name project"), onClick:() => editProjectName(cwd)});
  const mine = myFolders().has(cwd);
  items.push({icon:mine ? I.close : I.plus, label:mine ? t("Remove from my folders") : t("Add to my folders"), onClick:() => setMyFolder(cwd, !mine)});
  menu({
    title: state.projectNames?.[cwd] || t("Folder details"),
    desc: (live === 1 ? t("1 live session") : t("{n} live sessions", { n: live })) + " · " +
      (past === 1 ? t("1 past conversation") : t("{n} past conversations", { n: past })),
    bodyHTML: `<div class="folder-detail-path t-label1">${esc(path)}</div>`,
    items, actions:[{label:t("Cancel")}],
  });
  $("#menu-body button").focus({preventScroll:true});
}

function chooseFolders() {
  const all = deskGroups(), mine = myFolders();
  for (const cwd of mine) if (!all.some((g) => g.cwd === cwd)) all.push({cwd}); // picked, but nothing in it any more
  const labels = folderLabels(all);
  menu({
    title: t("Choose folders"), desc: t("Only ticked folders are listed on this device. Nothing is deleted."),
    bodyHTML: all.map(({cwd}) => `<label class="browse-row"><input type="checkbox" value="${esc(cwd)}"${mine.has(cwd) ? " checked" : ""}><span>${esc(labels.get(cwd))}<small>${esc(bare(cwd))}</small></span></label>`).join(""),
    items: [], actions: [{label:t("Done")}],
  });
}
$("#menu-body").addEventListener("change", (e) => {
  if (!e.target.matches(".browse-row input")) return;
  localStorage.setItem("myFoldersOnly", "1");
  setMyFolder(e.target.value, e.target.checked);
});

// folder accordion: saved open/closed per folder ("deskFolders"); unsaved ones are open when they have live sessions
const folderOpen = (g) => loadJSON("deskFolders", {})[g.cwd] ?? g.live.length > 0;

// the session list: desktop sidebar, or the phone home (no panes: nothing "shown"; no HTML5 drag, folders reorder by long-press)
const listEl = () => $(desk.on ? "#desk-sessions" : "#sessions");
// Keep changing counts out of the cached list HTML so polling preserves focus and drags.
function renderRowTokens() {
  const tokens = new Map(state.sessions.map(s => [s.name, s.tokens]));
  for (const row of listEl().querySelectorAll(".ds[data-name]")) {
    renderTokens($(".tokens", row), tokens.get(row.dataset.name), true);
  }
}
function renderDesk() {
  if (!desk.on) {
    const html = groupsHTML(new Map(), new Set(), true);
    if (html !== state.homeHTML && !desk.editing && !desk.drag?.on) { $("#sessions").innerHTML = html; state.homeHTML = html; }
    renderRowTokens();
    return;
  }
  const shown = new Map(desk.panes.filter((p) => p.i < desk.preset && p.s.name).map((p) => [p.s.name, p.i]));
  const pastShown = new Set(desk.panes.filter((p) => p.i < desk.preset && p.s.past).map((p) => conversationKey(p.s.past)));
  const html = groupsHTML(shown, pastShown, false);
  // keep the DOM (keyboard focus, a drag in progress, a rename being typed) when nothing changed
  if (html !== desk.html && !desk.editing) { $("#desk-sessions").innerHTML = html; desk.html = html; }
  renderRowTokens();
  desk.panes.forEach(renderPaneHead);
}

const foldedDebates = () => loadJSON("deskDebates", []);
// debate.py carries replies between the sessions as user messages. The chat shows only their round; Terminal has the text.
const DEBATE_PROMPT = /^(?:You are \w+, one of three AI models|You are Main, the neutral moderator|Round (\d+)(?: of (?:at most )?\d+)?\. The (?:other )?replies, word for word)/;
const DEBATE_STEP = /[\s*_`]*NEXT:\W*(?:START|CONTINUE|FINISH)\W*$/; // Main's last line, for the script
const debateRound = text => { const m = text?.trimStart().match(DEBATE_PROMPT); return m ? m[1] || 1 : 0; };
const debateKey = s => (s.pc ? LX : "") + s.debate;
const isMain = s => bare(s.name) === s.debate + "-main"; // the moderator
const debateRank = s => isMain(s) ? -1 : ["claude", "codex", "gemini", "shell"].indexOf(s.agent);
const byAgent = (a, b) => debateRank(a) - debateRank(b);

function groupsHTML(shown, pastShown, phone) {
  const drag = phone ? "" : ' draggable="true"';
  const folded = foldedDebates();
  const paneBadge = s => shown.has(s.name) ? `<span class="badge brand" title="${t("In pane {n}", { n: shown.get(s.name) + 1 })}">${shown.get(s.name) + 1}</span>` : "";
  const liveRow = (s) => {
    const agent = agentOf(s);
    const st = agent && agent !== "shell" ? s.status : null;
    const name = bare(s.name);
    const label = !s.debate ? name : agent === "shell" ? t("Progress") : isMain(s) ? t("Main") :
      name === s.debate + "-" + agent ? AGENT_NAMES[agent] : name;
    const full = s.debate ? ` title="${esc(name)}" aria-label="${esc(name)}"` : "";
    const att = phone && s.attached ? `<span class="badge neutral">${s.attached > 1 ? t("{n} attached", { n: s.attached }) : t("Attached")}</span>` : "";
    const preview = phone && st?.message && (st.subs || st.state === "done" || st.state === "waiting") ? `<span class="preview">${esc(st.message)}</span>` : "";
    const desc = s.host ? s.path : AGENT_NAMES[agent] ? [s.model, s.effort].filter(Boolean).join(" · ") : agent || s.command;
    return `<div class="ds${shown.has(s.name) ? " shown" : ""}${desk.alerts.has(s.name) ? " alert" : ""}"${drag} data-name="${esc(s.name)}">
      <button type="button" class="ds-main" data-open${full}><span class="label">${agentIcon(agent)}<span>${esc(label)}</span>${profileBadge(s)}${statusBadge(st)}${s.away ? `<span class="agent-ic" role="img" aria-label="${t("Away")}" title="${t("Away: Claude keeps going until it needs your decision")}">${I.moon}</span>` : ""}${winBadge(s)}${paneBadge(s)}${att}</span>
        <span class="ds-details"><span class="desc">${esc(desc)}</span><span class="tokens"></span></span>${preview}</button>
      ${s.host ? "" : `<button type="button" class="icon-btn" data-rename aria-label="${t("Rename {name}", { name: esc(s.name) })}" title="${t("Rename")}">${I.edit}</button>`}
      <button type="button" class="icon-btn" data-more aria-label="${t("Options for {name}", { name: esc(s.name) })}">${I.more}</button>
    </div>`;
  };
  const liveRows = (sessions) => {
    const debates = new Map();
    for (const s of sessions) if (s.debate) {
      const key = debateKey(s);
      if (!debates.has(key)) debates.set(key, []);
      debates.get(key).push(s);
    }
    return sessions.map(s => {
      if (!s.debate) return liveRow(s);
      const key = debateKey(s), members = debates.get(key);
      if (!members) return "";
      debates.delete(key); // emit the group at its first member
      const open = !folded.includes(key), name = esc(s.debate);
      const status = members.some(m => m.status?.state === "waiting") ? "waiting" :
        members.some(m => m.agent === "shell" || m.status?.state === "running") ? "running" :
        members.every(m => m.status?.state === "done") ? "done" : "";
      const panes = open ? "" : members.filter(m => shown.has(m.name))
        .sort((a, b) => shown.get(a.name) - shown.get(b.name)).map(paneBadge).join("");
      const alert = !open && members.some(m => desk.alerts.has(m.name));
      return `<div class="debate${panes ? " shown" : ""}${alert ? " alert" : ""}" data-debate="${esc(key)}">
        <button type="button" class="dg-toggle" aria-label="${t("Toggle {name}", { name })}" aria-expanded="${open}">${I.chevronR}</button>
        <button type="button" class="ds-main" title="${name}"><span class="label"><span class="agent-ic">${I.debate}</span><span>${name}</span>${statusBadge({state:status})}${panes}</span></button>
      </div>${open ? `<div class="debaters">${members.sort(byAgent).map(liveRow).join("")}</div>` : ""}`;
    }).join("");
  };
  const pastRows = (f) => f.items.map((e) => {
    const key = conversationKey(e);
    return `<div class="dpr${pastShown.has(key) ? " shown" : ""}"><button type="button" class="dp" data-past="${esc(key)}" title="${esc(e.title)}">
      <span class="label">${esc(e.title || t("(untitled)"))}</span><span class="desc">${agentIcon(e.agent)}${esc(ago(e.mtime))}${profileBadge(e)}</span></button>
      <button type="button" class="icon-btn" data-rename-past="${esc(key)}" aria-label="${t("Rename {name}", { name: esc(e.title || t("(untitled)")) })}" title="${t("Rename")}">${I.edit}</button></div>`;
  }).join("") +
    (f.items.length < f.total ? `<button type="button" class="dg-more" data-more-past="${esc(f.cwd)}">${t("More ({n})", { n: f.total - f.items.length })}</button>` : "");
  const groupHTML = (g, name) => {
    const open = desk.pastOpen.has(g.cwd), fold = folderOpen(g);
    const cwd = esc(g.cwd), path = esc(bare(g.cwd)), label = esc(name);
    const explorer = explorerAvailable(g.cwd);
    return `<div class="dg" data-dir="${cwd}">
      <div class="dg-head"${drag} title="${path} · ${phone ? t("Hold, then drag to reorder folders") : t("Drag to reorder folders")}">
        <button type="button" class="dg-toggle dg-fold" data-fold="${cwd}" aria-label="${t("Toggle {name}", { name: label })}" aria-expanded="${fold}">${I.chevronR}</button>
        <button type="button" class="dg-project" ${explorer ? "data-explorer" : "data-fold"}="${cwd}" title="${explorer ? t("Open in File Explorer") + " · " : ""}${path}"><span class="dg-path">${label}</span></button>
        ${!fold && g.live.length ? `<span class="dg-count">${g.live.length}</span>` : ""}
        ${g.cwd === WIN_GROUP ? "" : `<button type="button" class="icon-btn dg-details" data-details="${cwd}" title="${t("Folder details")}" aria-label="${t("Folder details for {name}", { name: label })}" aria-haspopup="dialog">${I.more}</button>
        <button type="button" class="icon-btn dg-rename" data-project-name="${cwd}" title="${t("Name project")}" aria-label="${t("Name project {name}", { name: label })}">${I.edit}</button>
        <button type="button" class="dg-new" data-new="${cwd}" title="${t("New session in {folder}", { folder: path })}" aria-label="${t("New session in {folder}", { folder: path })}">${I.plus}</button>`}</div>
      ${!fold ? "" : liveRows(g.live) +
        (g.past ? `<button type="button" class="dg-toggle" data-toggle="${esc(g.cwd)}" aria-expanded="${open}">${I.chevronR}<span>${t("Past conversations ({n})", { n: g.past.total })}</span></button>${open ? pastRows(g.past) : ""}` : "")}
    </div>`;
  };
  const all = deskGroups(), only = onlyMine(), mine = myFolders();
  const groups = only ? all.filter((g) => mine.has(g.cwd) || g.live.some((s) => shown.has(s.name))) : all;
  const waiting = all.some((g) => !groups.includes(g) && g.live.some((s) => s.status?.state === "waiting")); // hidden, but it needs the user
  const filter = all.length ? `<div class="dg-filter"><button type="button" class="dg-more" data-choose aria-haspopup="dialog">${t("Choose folders")}</button>${
    only ? `<button type="button" class="dg-more${waiting ? " waiting" : ""}" data-mine${waiting ? ` title="${t("Needs approval")}"` : ""}>${t("Show all ({n} hidden)", { n: all.length - groups.length })}</button>`
      : mine.size ? `<button type="button" class="dg-more" data-mine>${t("Show only my folders")}</button>` : ""}</div>` : "";
  const renderFolders = (list) => {
    const labels = folderLabels(list);
    return list.map((g) => groupHTML(g, labels.get(g.cwd))).join("");
  };
  const empty = only && all.length ? `<div class="empty"><div class="t-headline2">${t("No folders chosen yet")}</div><div class="t-body2">${t("Tick the ones you want in “Choose folders”.")}</div></div>`
    : `<div class="empty"><div class="t-headline2">${t("No sessions yet")}</div><div class="t-body2">${t("Start one with “New session”.")}</div></div>`;
  if (!linuxServer) return filter + (renderFolders(groups) || empty);
  // a Linux server is set: each PC is a collapsible section, its folders inside ("deskPcs" keeps the state)
  const pcs = loadJSON("deskPcs", {});
  return filter + [["local", t("This PC"), groups.filter((g) => !onLinux(g.cwd))], ["linux", t("Linux server"), groups.filter((g) => onLinux(g.cwd))]].map(([pc, name, list]) => {
    const fold = pcs[pc] ?? true, live = list.reduce((n, g) => n + g.live.length, 0);
    const off = pc === "linux" ? linuxStatusHTML() : "";
    return `<section class="pc" data-pc="${pc}"><div class="pc-head">
      <button type="button" class="pc-fold" data-pc-fold="${pc}" aria-expanded="${fold}" title="${pc === "linux" ? esc(linuxServer) : "Windows"}">${I.chevronR}<span>${name}</span>${!fold && live ? `<span class="dg-count">${live}</span>` : ""}</button>
      ${pc === "linux" ? `<button type="button" class="icon-btn" data-new="${LX}~" title="${t("New session on the Linux server")}" aria-label="${t("New session on the Linux server")}">${I.plus}</button>` : ""}</div>
      ${fold ? off + (renderFolders(list) || `<div class="pc-off t-caption1">${pc === "linux" && state.linuxOffline ? "" : only ? t("No folders chosen yet") : t("No sessions yet")}</div>`) : off}</section>`;
  }).join("");
}

// Within one PC, grow only the labels that still collide. Project names stay fixed.
function folderLabels(list) {
  const labels = new Map(), paths = [];
  const winPath = (p) => p.replaceAll("/", "\\").replace(/\\+$/, "");
  const home = winPath(state.home || "").toLowerCase();
  for (const {cwd} of list) {
    const path = bare(cwd), name = state.projectNames?.[cwd];
    const win = windowsLocal && !onLinux(cwd);
    const sep = win ? "\\" : "/";
    const full = win ? winPath(path) : path.replace(/\/+$/, "");
    const atHome = win && home && full.toLowerCase() === home;
    if (name || atHome || cwd === WIN_GROUP || !full || (win && /^[a-z]:$/i.test(full))) {
      labels.set(cwd, name || (atHome ? "~" : path));
    } else {
      const parts = full.split(sep);
      labels.set(cwd, parts.pop());
      paths.push({cwd, parts, sep});
    }
  }
  for (;;) {
    const counts = new Map();
    for (const label of labels.values()) counts.set(label, (counts.get(label) || 0) + 1);
    let changed = false;
    for (const {cwd, parts, sep} of paths) {
      const label = labels.get(cwd);
      if (counts.get(label) > 1 && parts.length) {
        labels.set(cwd, parts.pop() + sep + label);
        changed = true;
      }
    }
    if (!changed) return labels;
  }
}

/* in-app notifications from the hook events */
function startEvents() {
  if (desk.es || !window.EventSource) return;
  desk.es = new EventSource("/api/events");
  desk.es.onmessage = (e) => {
    let ev;
    try { ev = JSON.parse(e.data); } catch { return; }
    onDeskEvent(ev);
  };
}

function onDeskEvent(ev) {
  const what = { stop: t("done"), permission: t("needs approval") }[ev.kind];
  if (!what || !desk.on) return;
  loadSessions();
  if (desk.panes[desk.focused].s.name !== ev.session) { // the focused pane's session is already in view
    desk.alerts.add(ev.session);
    renderDesk();
    deskToast(ev, what);
  }
  if (localStorage.getItem("winNotify") === "1" && !document.hasFocus() && window.Notification && Notification.permission === "granted") {
    try {
      const n = new Notification(`${ev.session}: ${what}`, { body: ev.message || "", tag: `domus-${ev.session}`, silent: true });
      n.onclick = () => { window.focus(); place(ev.session); n.close(); };
    } catch { /* not allowed here */ }
  }
}

function deskToast(ev, what) {
  const box = $("#desk-toasts");
  box.querySelectorAll(".dtoast").forEach((t) => t.dataset.s === ev.session && t.remove());
  const b = document.createElement("button");
  b.type = "button";
  b.className = `dtoast${ev.kind === "permission" ? " cautionary" : ""}`;
  b.dataset.s = ev.session;
  b.innerHTML = "<b></b><span></span>";
  $("b", b).textContent = `${ev.session}: ${what}`;
  $("span", b).textContent = ev.message || "";
  b.addEventListener("click", () => { b.remove(); place(ev.session); });
  box.prepend(b);
  while (box.children.length > 4) box.lastElementChild.remove();
  setTimeout(() => b.remove(), 8000);
}

function renderNotifySwitch() {
  $("#desk-notify").setAttribute("aria-checked", String(localStorage.getItem("winNotify") === "1"));
}

const THEME_NAMES = { system: t("System"), light: t("Light"), dark: t("Dark") };
function renderTheme() { $("#desk-theme-val").textContent = THEME_NAMES[themePref()]; }
const LANG_NAMES = { system: t("System"), ko: "한국어", en: "English" };
function openLanguage() {
  menu({
    title: t("Language · 언어"),
    items: Object.entries(LANG_NAMES).map(([id, name]) => ({
      icon: I.globe, label: name + (id === langPref() ? " ✓" : ""), onClick: () => setLang(id),
    })),
  });
}
$("#setup-lang").value = langPref();
$("#setup-lang").addEventListener("change", (e) => setLang(e.target.value));
let lastLightTheme = lightTheme();
window.addEventListener("themechange", () => {
  renderTheme();
  if (lastLightTheme === lightTheme()) return;
  lastLightTheme = lightTheme();
  const appearance = terminalAppearance();
  for (const s of [M, SUBV, ...desk.panes.map((p) => p.s)]) {
    if (s.term) s.term.options = appearance;
  }
  if (readerCapture) renderReader(readerAtBottom());
});
$("#desk-theme").addEventListener("click", cycleTheme);
// Windows share host for \\host\home paths: a manual override, else the Linux server's own Tailscale IPv4 (it
// reports shareHost), else the server's name, else this page's host
const linuxHost = () => !linuxServer ? "" : /^https?:/.test(linuxServer) ? new URL(linuxServer).hostname : linuxServer.replace(/^.*@/, "").replace(/:\d+$/, "");
const autoShareHost = () => (linuxServer ? state.linuxShare || linuxHost() : state.shareHost) || location.hostname;
const shareHost = () => localStorage.getItem("shareHost") || autoShareHost();
function renderShareHost() {
  $("#desk-share-val").textContent = shareHost();
  $("#desk-share").hidden = $(".setup-coach").hidden = windowsLocal && !linuxServer;
}
// native Windows app: the Linux Domus listed next to this PC's sessions, reached over SSH (the local server keeps the tunnel)
const LINUX_WORDS = { connected: t("Connected"), connecting: t("Connecting"), key: t("SSH key needed"), offline: t("Offline") };
const linuxWord = () => LINUX_WORDS[state.linuxState?.state] || (state.linuxOffline ? t("Offline") : t("Connected"));
function linuxStatusHTML() {
  const st = state.linuxState?.state;
  if (st === "key") {
    const why = state.linuxState.detail === "SSH key needed" ? "" : ` · ${esc(tError(state.linuxState.detail))}`;
    return `<div class="pc-off pc-key t-caption1" role="status">${t("SSH key needed")}${why}
      <button type="button" class="btn sm outlined primary" data-linux-key>${t("Set up key")}</button></div>`;
  }
  if (st === "connecting") return `<div class="pc-off t-caption1" role="status">${t("Connecting over SSH…")}</div>`;
  if (st === "offline" || state.linuxOffline) return `<div class="pc-off t-caption1" role="status">${t("Offline")} · ${esc(tError(state.linuxState?.detail) || state.linuxOffline)}</div>`;
  return "";
}
function renderLinuxServer() {
  $("#desk-linux").hidden = !windowsLocal;
  $("#desk-linux-val").textContent = linuxServer ? linuxWord() : t("Off");
  $("#desk-linux").title = linuxServer ? t("{server} · click to change", { server: linuxServer }) : t("Connect to a Linux server over SSH");
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-linux-key]");
  if (!b) return;
  b.disabled = true;
  try {
    await api("/api/linux-server/key", { method: "POST" });
    toast(t("Type the server password in the SSH window that opened"), "normal", 6000);
  } catch (err) { toast(err.message, "negative", 5000); b.disabled = false; }
});
$("#desk-linux").addEventListener("click", async () => {
  const v = prompt(t("Linux server over SSH, like me@my-server or me@100.64.0.1:22 (as in ssh me@…). Empty = off."), linuxServer);
  if (v === null) return;
  try {
    ({ server: linuxServer, linuxState: state.linuxState } = await api("/api/linux-server", { method: "POST", body: JSON.stringify({ server: v.trim() }) }));
  } catch (err) { toast(err.message, "negative", 4000); return; }
  state.linuxOffline = "";
  syncPcsHost();
  renderLinuxServer();
  renderShareHost();
  if (!linuxServer) {
    state.sessions = state.sessions.filter((s) => !s.pc);
    desk.history = desk.history.filter((f) => !f.pc);
  }
  await loadSessions();
  loadHistory();
  loadUsage();
});
$("#desk-share").addEventListener("click", () => {
  const v = prompt(t("Server name or IP you use in File Explorer (\\\\<this>\\home). Empty = automatic ({host}).", { host: autoShareHost() }), shareHost());
  if (v === null) return;
  if (v.trim() && !/^[A-Za-z0-9][A-Za-z0-9.-]{0,251}[A-Za-z0-9]$/.test(v.trim())) { toast(t("Enter just a hostname or IP"), "negative"); return; }
  v.trim() ? localStorage.setItem("shareHost", v.trim()) : localStorage.removeItem("shareHost");
  renderShareHost();
});
renderShareHost();
renderTheme();
// Domus.exe's own window (pywebview): the browser fallback lives here
window.addEventListener("pywebviewready", () => { $("#desk-browser").hidden = !window.pywebview?.api?.browser; });
$("#desk-browser").addEventListener("click", () => window.pywebview?.api?.browser());

$("#desk-notify").addEventListener("click", async () => {
  if (localStorage.getItem("winNotify") === "1") { localStorage.setItem("winNotify", "0"); renderNotifySwitch(); return; }
  if (!window.Notification) { toast(t("This browser has no notifications"), "cautionary"); return; }
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (perm === "granted") localStorage.setItem("winNotify", "1");
  else toast(t("Notifications are blocked for this site"), "cautionary", 4000);
  renderNotifySwitch();
});

/* sidebar (desktop) and the phone home list */
function onListClick(e) {
  const debate = e.target.closest("[data-debate]");
  if (debate) {
    const key = debate.dataset.debate;
    if (!desk.on || e.target.closest(".dg-toggle")) {
      const folded = foldedDebates();
      localStorage.setItem("deskDebates", JSON.stringify(folded.includes(key) ? folded.filter(k => k !== key) : [...folded, key]));
      return renderDesk();
    }
    const cwd = debate.closest(".dg").dataset.dir;
    const members = state.sessions.filter(s => s.debate && debateKey(s) === key && groupKey(s) === cwd);
    const names = members.filter(s => s.agent !== "shell").sort(byAgent).map(s => s.name);
    if (names.length) showDebaters(names);
    else if (members.length) openSession(members[0].name, "term");
    return;
  }
  const b = e.target.closest("[data-explorer], [data-details], [data-project-name], [data-new], [data-toggle], [data-fold], [data-past], [data-more-past], [data-rename-past], [data-pc-fold], [data-mine], [data-choose]");
  if (b) {
    if (b.hasAttribute("data-mine")) {
      localStorage.setItem("myFoldersOnly", onlyMine() ? "0" : "1");
      renderDesk();
    } else if (b.hasAttribute("data-choose")) chooseFolders();
    else if (b.dataset.pcFold) {
      const pcs = loadJSON("deskPcs", {});
      pcs[b.dataset.pcFold] = !(pcs[b.dataset.pcFold] ?? true);
      localStorage.setItem("deskPcs", JSON.stringify(pcs));
      renderDesk();
    } else if (b.dataset.explorer) openProjectFolder(b.dataset.explorer);
    else if (b.dataset.details) folderDetails(b.dataset.details);
    else if (b.dataset.projectName) editProjectName(b.dataset.projectName);
    else if (b.dataset.new) openNewSession(b.dataset.new);
    else if (b.dataset.fold) {
      const saved = loadJSON("deskFolders", {}), g = deskGroups().find((x) => x.cwd === b.dataset.fold);
      saved[b.dataset.fold] = !(g ? folderOpen(g) : true);
      localStorage.setItem("deskFolders", JSON.stringify(saved));
      renderDesk();
    }
    else if (b.dataset.toggle) {
      const cwd = b.dataset.toggle;
      desk.pastOpen.has(cwd) ? desk.pastOpen.delete(cwd) : desk.pastOpen.add(cwd);
      renderDesk();
    } else if (b.dataset.morePast) morePast(b.dataset.morePast);
    else {
      const key = b.dataset.past || b.dataset.renamePast;
      const e2 = desk.history.flatMap((f) => f.items).find((x) => conversationKey(x) === key);
      if (e2 && b.dataset.renamePast) startRename(null, e2, b.previousElementSibling, b);
      else if (e2) desk.on ? placePast(e2) : openSubView(null, e2);
    }
    return;
  }
  const row = e.target.closest(".ds");
  if (!row) return;
  if (e.target.closest("[data-rename]")) startRename(row.dataset.name, null, $(".ds-main", row), e.target.closest("[data-rename]"));
  else if (e.target.closest("[data-more]")) sessionMenu(row.dataset.name);
  else if (e.target.closest("[data-open]")) openSession(row.dataset.name);
}
$("#desk-sessions").addEventListener("click", onListClick);
$("#sessions").addEventListener("click", onListClick);
$("#desk-sessions").addEventListener("dragstart", (e) => {
  const head = e.target.closest?.(".dg-head");
  if (head) { // a folder header: reorder folders (panes ignore this type)
    e.dataTransfer.setData(FOLDER_MIME, head.parentElement.dataset.dir);
    e.dataTransfer.effectAllowed = "move";
    return;
  }
  const row = e.target.closest?.(".ds");
  if (!row) return;
  e.dataTransfer.setData(SESSION_MIME, row.dataset.name);
  e.dataTransfer.effectAllowed = "move";
});
$("#desk-sessions").addEventListener("dragend", (e) => {
  const row = !e.target.closest?.(".dg-head") && e.target.closest?.(".ds");
  if (row?.dataset.name && droppedOutside(e)) popWindow({ name: row.dataset.name, mode: defaultMode(row.dataset.name) });
});
// drop on a folder: above it in its top half, below it in its bottom half
const folderAt = (dg, y) => { if (!dg) return null; const r = dg.getBoundingClientRect(); return { dg, after: y > r.top + r.height / 2 }; };
const folderDrop = (e) => folderAt([...(e.dataTransfer?.types || [])].includes(FOLDER_MIME) && e.target.closest?.(".dg"), e.clientY);
const clearFolderMarks = () => document.querySelectorAll(".dg.drop-before, .dg.drop-after").forEach((x) => x.classList.remove("drop-before", "drop-after"));
const markFolder = (t) => { clearFolderMarks(); t.dg.classList.add(t.after ? "drop-after" : "drop-before"); };
// save the folder order with `from` moved above / below `to` ("deskOrder")
function moveFolder(from, to, after) {
  if (from === to) return;
  const order = deskGroups().map((g) => g.cwd).filter((c) => c !== from);
  order.splice(order.indexOf(to) + (after ? 1 : 0), 0, from);
  localStorage.setItem("deskOrder", JSON.stringify(order));
  renderDesk();
}
$("#desk-sessions").addEventListener("dragover", (e) => {
  const t = folderDrop(e);
  if (!t) return;
  e.preventDefault();
  markFolder(t);
});
$("#desk-sessions").addEventListener("dragleave", (e) => { if (!$("#desk-sessions").contains(e.relatedTarget)) clearFolderMarks(); });
$("#desk-sessions").addEventListener("drop", (e) => {
  const t = folderDrop(e);
  clearFolderMarks();
  if (!t) return;
  e.preventDefault();
  moveFolder(e.dataTransfer.getData(FOLDER_MIME), t.dg.dataset.dir, t.after);
});
document.addEventListener("dragend", clearFolderMarks);

/* phone: hold a folder header ~400 ms, then drag it up/down (HTML5 drag-and-drop doesn't fire on touch).
   Moving before the hold ends is a scroll: the drag is dropped and the browser scrolls as usual. */
const homeList = $("#sessions");
const endHold = () => {
  const d = desk.drag;
  if (!d) return;
  clearTimeout(d.timer);
  d.dg.classList.remove("lifting");
  clearFolderMarks();
  desk.drag = null;
  if (d.on) renderDesk(); // re-renders were held off while dragging
};
homeList.addEventListener("pointerdown", (e) => {
  const head = e.target.closest(".dg-head");
  if (!head || e.button > 0 || desk.editing) return;
  endHold();
  const d = desk.drag = { dg: head.parentElement, from: head.parentElement.dataset.dir, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, to: null };
  d.timer = setTimeout(() => { d.on = true; d.dg.classList.add("lifting"); buzz(); }, 400);
});
homeList.addEventListener("pointermove", (e) => {
  const d = desk.drag;
  if (!d || e.pointerId !== d.id) return;
  if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) endHold(); return; }
  const main = homeList.closest("main"), r = main.getBoundingClientRect();
  if (e.clientY < r.top + 48) main.scrollBy(0, -12); else if (e.clientY > r.bottom - 48) main.scrollBy(0, 12);
  d.to = folderAt(document.elementFromPoint(e.clientX, e.clientY)?.closest("#sessions .dg"), e.clientY);
  if (d.to) markFolder(d.to); else clearFolderMarks();
});
homeList.addEventListener("pointerup", (e) => {
  const d = desk.drag;
  if (!d || e.pointerId !== d.id) return;
  if (d.on) { desk.dropAt = Date.now(); if (d.to) moveFolder(d.from, d.to.dg.dataset.dir, d.to.after); }
  endHold();
});
homeList.addEventListener("pointercancel", endHold);
// once lifted, the finger drags the folder instead of scrolling the page (needs a non-passive listener)
homeList.addEventListener("touchmove", (e) => { if (desk.drag?.on) e.preventDefault(); }, { passive: false });
homeList.addEventListener("contextmenu", (e) => { if (e.target.closest(".dg-head")) e.preventDefault(); });
// the click right after a drop must not fold the folder or open a row
homeList.addEventListener("click", (e) => { if (Date.now() - (desk.dropAt || 0) < 500) { e.stopPropagation(); e.preventDefault(); } }, true);
$("#desk-presets").addEventListener("click", (e) => { const b = e.target.closest("[data-preset]"); if (b) setPreset(+b.dataset.preset); });
$("#desk-new").addEventListener("click", openNewSession);
/* sidebar width: drag its right edge; double-click resets */
{
  const side = $(".desk-side"), grip = $("#desk-grip");
  const setW = (w) => { if (w) side.style.width = `${Math.min(Math.max(w, 200), 640)}px`; else side.style.width = ""; };
  setW(+localStorage.getItem("sideW") || 0);
  grip.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const x0 = e.clientX, w0 = side.offsetWidth;
    const move = (ev) => setW(w0 + ev.clientX - x0);
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", () => {
      grip.removeEventListener("pointermove", move);
      localStorage.setItem("sideW", String(side.offsetWidth));
    }, { once: true });
  });
  grip.addEventListener("dblclick", () => { setW(0); localStorage.removeItem("sideW"); });
}
$("#desk-refresh").addEventListener("click", () => { loadSessions(); loadHistory(); loadAccounts(); loadUsage(); });
// a file dropped outside a pane must not navigate away
for (const t of ["dragover", "drop"]) document.addEventListener(t, (e) => { if (desk.on && dragKind(e) === "files") e.preventDefault(); });

/* shortcuts: capture phase, so a focused terminal doesn't eat them */
window.addEventListener("keydown", (e) => {
  if (!desk.on || $("dialog[open]") || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const n = /^Digit([1-4])$/.exec(e.code);
  if (n) focusPane(+n[1] - 1, true);
  else if (e.code === "Backquote") recallPane(desk.panes[desk.focused], 0);
  else if (e.code === "KeyL" && !WIN) setPreset(PRESETS[(PRESETS.indexOf(desk.preset) + 1) % PRESETS.length]);
  else if (e.code === "KeyT") {
    const p = desk.panes[desk.focused];
    if (p.s.name) setPaneMode(p, p.s.mode === "chat" ? "term" : "chat");
  } else return;
  e.preventDefault();
  e.stopPropagation();
}, true);

function applyDeskMode() {
  const on = deskMQ.matches;
  if (on === desk.on) return;
  desk.on = on;
  document.body.classList.toggle("desktop", on);
  document.body.classList.toggle("popped", !!WIN); // a popped-out window shows just its one pane
  if (on) {
    M.disconnect();
    state.current = null;
    closeSheet(true);
    if (!$("#sub-view").hidden) closeSubView();
    if (!desk.built) { buildDesk(); desk.built = true; }
    renderNotifySwitch();
    desk.html = "";
    setPreset(desk.preset);
    startEvents();
    loadSessions();
    loadHistory();
    loadUsage();
  } else {
    desk.panes.forEach((p) => p.s.disconnect());
    if (desk.es) { desk.es.close(); desk.es = null; }
    route();
  }
}

/* ------------------------------------------------------------ boot */
const shared = handleShare();
renderCoachState();
offerSetup = !WIN && !shared && (location.hash === "" || location.hash === "#/")
  && !localStorage.getItem(SETUP_KEY) && !SETUP_SETTINGS.some((key) => localStorage.getItem(key) !== null);
deskMQ.addEventListener("change", applyDeskMode);
applyDeskMode();
route();
loadAccounts();
if (shared) pickSessionForShare();
if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
