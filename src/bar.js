// Party bar: hero cards along the bottom of the screen, for everyone.
// Players: talking light, raise hand, quick emotes, say (speech bubble), whisper to the GM, BRB, spend Inspiration.
// GM: soft pings, nudge a player, quiet meter, "ask next", Inspiration, session recap stats.
import OBR from "@owlbear-rodeo/sdk";
import { ID, STATE_KEY, TALK_CH, PARTY_KEY, PEEK_KEY, EV_CH, CHAT_BC, NOTE_BC, gifFrom, sceneOf, partyOf, partyList, barLayout, directLink, isHero, getHeroImages, itemName, slotFor } from "./common.js";
import { CLASS_ICONS, SUBCLASS_ICONS } from "./classIcons.js";

const STATS_KEY = `${ID}/talkstats`; // room metadata: session recap (written by the GM's bar)
const MIC_PREF = `${ID}/mic`;
const OWN_PREF = `${ID}/own`;        // this browser: hand / brb, survives a bar reload
const QUIET_MIN = 10;
const EMOTES = ["😂", "😮", "😬", "💀", "❤️", "👍", "🎲", "🔥"];
const bar = document.getElementById("bar");
const layer = document.getElementById("layer");

let me = { id: null, role: "PLAYER" };
let roomMd = {};
let tokens = new Map();   // image url -> { id, name }
let turnUrls = new Set();
const started = Date.now();
const talking = new Map();   // pid -> last "on" time
const lastTalk = new Map();  // pid -> last talked / spotlit
const states = new Map();    // pid -> { mic, brb, hand, at }
const emotes = new Map();    // pid -> { e, at }
const says = new Map();      // pid -> { text, at }
const gifs = new Map();      // pid -> { url, kind, at }  (a GIF from the table chat, shown above the card)
const GIF_MS = 8000;
const chatBc = new BroadcastChannel(CHAT_BC);
let chatOpen = false, unread = 0;
let noteOpen = false;
const whispers = new Map();  // pid -> [{ text, at }]  (GM only)
// the GM's spotlight: the card lifts and glows blue with a "…" bubble, and stays that way until the GM clicks 🔦 again.
// Kept in room metadata so it survives reloads and shows for players who join later.
const SPOT_KEY = `${ID}/spotlight`;
const spotlit = () => (roomMd && roomMd[SPOT_KEY]) || {};
const gmNotes = [];          // private messages from the GM to me: [{ text, at }]
const moments = new Map();   // pid -> when the GM marked "had a moment" (GM only)
const MOMENT_MS = 10 * 60000; // for this long they are not flagged as quiet or picked for "ask next"
let own = { hand: false, brb: false };
try { own = { ...own, ...JSON.parse(localStorage.getItem(OWN_PREF) || "{}") }; } catch (_) {}
let mic = { state: "off", stream: null, ctx: null, timer: null, on: false, sentAt: 0, note: "" };
let openUi = null;           // "emote" | "say" | "whisper" | { read: pid } | { frame: url }
const micOnAt = new Map();   // pid -> when their talking light came on (the quiet timer can't start before that)
let draft = null;            // GM framing a picture: { u, x, y, z } (x/y in % of the card width)
let gmBell = false;          // GM has enabled ping sounds (needs a click first)
let audio = null;
let lastHtml = "";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const prefOn = () => { try { return localStorage.getItem(MIC_PREF) === "on"; } catch (_) { return false; } };
const setPref = (v) => { try { localStorage.setItem(MIC_PREF, v ? "on" : "off"); } catch (_) {} };
const saveOwn = () => { try { localStorage.setItem(OWN_PREF, JSON.stringify(own)); } catch (_) {} };
const isGM = () => me.role === "GM";
const ev = (data) => OBR.broadcast.sendMessage(EV_CH, { ...data, pid: data.pid || me.id }, { destination: "ALL" }).catch(() => {});

// ---------- sound ----------
function ensureAudio() {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return null; } }
  if (audio.state === "suspended") audio.resume().catch(() => {});
  return audio;
}
function chime(kind = "ping") {
  const a = ensureAudio();
  if (!a || a.state !== "running") return;
  const notes = kind === "nudge" ? [659, 880] : kind === "hand" ? [784, 1047] : [880];
  notes.forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = f;
    const t = a.currentTime + i * 0.12;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.65);
  });
}
const gmPing = (kind) => { if (isGM() && gmBell) chime(kind); };

// ---------- session stats (GM) ----------
let stats = { since: Date.now(), p: {} };
let statsDirty = false;
const talkStart = new Map(); // pid -> start time of the current talking stretch
const recent = new Map();    // pid -> [[start, end], ...] last 10 minutes
function st(pid) { return (stats.p[pid] ||= { ms: 0, hands: 0, emotes: 0, says: 0, whispers: 0 }); }
function bump(pid, key) { if (!isGM() || !pid) return; st(pid)[key] += 1; statsDirty = true; }
function talkOn(pid) { if (!talkStart.has(pid)) talkStart.set(pid, Date.now()); }
function talkOff(pid) {
  const t0 = talkStart.get(pid);
  if (t0 === undefined) return;
  talkStart.delete(pid);
  const t1 = Date.now();
  if (isGM()) { st(pid).ms += t1 - t0; statsDirty = true; }
  const r = (recent.get(pid) || []).filter(([, e]) => t1 - e < QUIET_WIN);
  r.push([t0, t1]); recent.set(pid, r);
}
const airtime = (pid) => ((stats.p[pid] && stats.p[pid].ms) || 0) + (talkStart.has(pid) ? Date.now() - talkStart.get(pid) : 0);
const airSince = (pid, win) => (recent.get(pid) || []).reduce((t, [s, e]) => t + Math.max(0, e - Math.max(s, Date.now() - win)), 0)
  + (talkStart.has(pid) ? Date.now() - Math.max(talkStart.get(pid), Date.now() - win) : 0);
const recentAir = (pid) => airSince(pid, 600000);
// the blue "quiet" hint compares tonight's talk only: the recap totals run across sessions until the GM resets them,
// so someone who missed a session (or joined the room later) would otherwise stay blue for good
const QUIET_WIN = 45 * 60000;
const barStart = Date.now();
const quietAir = (pid) => airSince(pid, QUIET_WIN);
async function flushStats() {
  if (!isGM() || !statsDirty) return;
  statsDirty = false;
  const snap = { since: stats.since, p: {} };
  for (const [pid, v] of Object.entries(stats.p)) snap.p[pid] = { ...v, ms: airtime(pid) };
  await OBR.room.setMetadata({ [STATS_KEY]: snap }).catch(() => {});
}

// ---------- rendering ----------
let viewW = 1600; // Owlbear's viewport width, so the bar sizes cards exactly like the popover was sized
// Status heartbeats come every 4 s, but a browser only runs timers about once a minute in a tab that has
// been in the background for a while (a player alt-tabbed to Discord), so allow for that.
const live = (pid) => { const s = states.get(pid); return s && Date.now() - s.at < 75000 ? s : null; };

function render() {
  const p = partyOf(roomMd);
  const L = barLayout(roomMd, viewW);
  const urls = L.urls;
  document.body.classList.toggle("cutouts", p.style === "cutouts");
  const scn = sceneOf(roomMd);
  let peeking = false;
  try { peeking = isGM() && localStorage.getItem(PEEK_KEY) === "1"; } catch (_) {}
  document.body.classList.toggle("camping", scn.on && scn.camp && !peeking);
  if (bar.style.gap !== L.gap + "px") bar.style.gap = L.gap + "px";
  // sink the pictures below the bottom edge so the screen edge cuts them
  const sink = Math.max(0, Math.min(80, p.offset)) + "px";
  if (bar.style.bottom !== "-" + sink && sink !== "0px") bar.style.bottom = "-" + sink;
  else if (sink === "0px" && bar.style.bottom) bar.style.bottom = "";
  const now = Date.now();
  const gm = isGM();
  // who is "quiet": players with a working mic, here (not BRB), ranked by airtime
  const hadMoment = (pid) => moments.has(pid) && now - moments.get(pid) < MOMENT_MS;
  const eligible = urls.filter((u) => !(p.members[u] || {}).absent).map((u) => (p.members[u] || {}).pid).filter((pid) => pid && live(pid) && live(pid).mic && !live(pid).brb);
  const longEnough = now - barStart > 5 * 60000;
  const byAir = [...eligible].sort((a, b) => quietAir(a) - quietAir(b));
  const maxAir = Math.max(1, ...eligible.map(airtime));
  const quietSet = gm && longEnough && eligible.length >= 3 ? new Set(byAir.filter((x) => !hadMoment(x)).slice(0, eligible.length >= 6 ? 2 : 1)) : new Set();
  const askNext = gm && eligible.length >= 2 ? [...eligible].filter((x) => !talking.has(x) && !hadMoment(x)).sort((a, b) => recentAir(a) - recentAir(b) || airtime(a) - airtime(b))[0] : null;

  const cards = urls.map((u) => {
    const m = p.members[u] || {};
    const tok = tokens.get(u);
    const name = m.name || (tok && tok.name) || "Hero";
    const pid = m.pid || "";
    const mine = pid && pid === me.id;
    const s = pid ? (mine ? { mic: mic.state === "on", ...own } : live(pid)) : null;
    const isTalking = pid && talking.has(pid) && now - talking.get(pid) < 2500;
    const brb = s && s.brb;
    const absent = !!m.absent;
    const hand = s && s.hand;
    const quietFor = pid ? Math.floor((now - Math.max(lastTalk.get(pid) || started, micOnAt.get(pid) || 0)) / 60000) : 0;
    const quietLong = gm && pid && s && s.mic && !brb && !absent && quietFor >= QUIET_MIN; // only when we can actually hear them
    const em = pid && emotes.get(pid);
    const say = pid && says.get(pid);
    const gif = pid && gifs.get(pid);
    const wh = gm && pid && (whispers.get(pid) || []).length;
    const insp = Number(m.insp) || 0;
    const nudgeOn = !!(pid && spotlit()[pid]);
    const subIcon = m.cls && m.sub ? SUBCLASS_ICONS[`${m.cls}/${m.sub}`] : null;
    const icon = subIcon || (m.cls && CLASS_ICONS[m.cls]) ? `<div class="badge" title="${esc(m.sub ? `${m.sub} (${m.cls})` : m.cls)}"><svg viewBox="0 0 512 512">${subIcon || CLASS_ICONS[m.cls]}</svg></div>` : "";
    const tools = mine ? `<div class="tools">
        <button class="${mic.state}" data-act="mic" title="${mic.state === "blocked" ? esc(mic.note) : mic.state === "lost" ? "Click to turn your mic back on" : "Light up my card when I talk"}">🎙</button>
        <button class="${own.hand ? "on" : ""}" data-act="hand" title="Raise / lower your hand">✋</button>
        <button data-act="emote" title="Quick reaction">😀</button>
        <button data-act="say" title="Say something (speech bubble)">💬</button>
        <button data-act="whisper" title="Whisper to the GM (only the GM sees it)">✉</button>
        <button class="${own.brb ? "on" : ""}" data-act="brb" title="Be right back">☕</button>
      </div>` : "";
    const absBtn = `<button class="${absent ? "on" : ""}" data-act="absent" data-url="${esc(u)}" title="${absent ? "Back to color" : "Gray out (absent, dead...)"}">💤</button>`;
    const gmTools = gm && !pid ? `<div class="gmtools"><button data-act="frame" data-url="${esc(u)}" title="Move / zoom this picture">✥</button>${absBtn}</div>`
      : gm && pid ? `<div class="gmtools">
        <button data-act="frame" data-url="${esc(u)}" title="Move / zoom this picture">✥</button>
        <button class="${nudgeOn ? "on" : ""}" data-act="nudge" data-pid="${esc(pid)}" title="${nudgeOn ? "Spotlight is on: click to turn it off" : "Spotlight: their card lifts and glows for everyone, with a &quot;…&quot; bubble (and a soft chime for them), until you turn it off"}">🔦</button>
        <button data-act="gmmsg" data-pid="${esc(pid)}" title="Private message: pops up on their screen only">✉</button>
        <button data-act="moment" data-pid="${esc(pid)}" title="Had a moment: not flagged as quiet or picked for &quot;ask next&quot; for 10 minutes">★</button>
        <button data-act="insp+" data-url="${esc(u)}" title="Give Inspiration">✦+</button>
        <button data-act="insp-" data-url="${esc(u)}" title="Take away Inspiration" ${insp ? "" : "disabled"}>✦−</button>
        ${absBtn}
      </div>` : "";
    const meter = gm && pid && s && s.mic ? `<div class="air" title="Share of talking this session"><i style="width:${Math.round((airtime(pid) / maxAir) * 20) * 5}%"></i></div>`
      : gm && pid && !brb ? `<div class="nomic" title="Their talking light is off, so airtime isn't counted">no mic</div>` : "";
    const cls = ["card", isTalking && "talk", turnUrls.has(u) && "turn", quietLong && "isquiet", quietSet.has(pid) && "lowair", brb && "brb", absent && "absent", nudgeOn && "nudge", mine && "mine"].filter(Boolean).join(" ");
    const w = L.widths[u];
    const sf = (m.frame && m.frame[p.style]) || {};
    const fr = draft && draft.u === u ? draft : { x: Number(sf.x) || 0, y: Number(sf.y) || 0, z: Number(sf.z) || 1 };
    return { u, pid, w, fr, cls: cls + (draft && draft.u === u ? " framing" : ""), inner: `
      ${gif && now - gif.at < GIF_MS ? `<div class="gifpop">${gif.kind === "video" ? `<video src="${esc(gif.url)}" autoplay loop muted playsinline></video>` : `<img src="${esc(gif.url)}" alt="">`}</div>`
        : say && now - say.at < Math.min(16000, 6000 + say.text.length * 60) ? `<div class="say${/!\s*$/.test(say.text) ? " shout" : ""}">${esc(say.text)}</div>` : ""}
      ${nudgeOn && !(gif && now - gif.at < GIF_MS) && !(say && now - say.at < 6000) ? `<div class="dots" title="All eyes on ${esc(name)}"><i></i><i></i><i></i></div>` : ""}
      ${mine && gmNotes.length ? `<div class="gmnote"><b>From the GM</b>${gmNotes.map((g) => `<p>${esc(g.text)}</p>`).join("")}<button data-act="gotit">Got it</button></div>` : ""}
      ${askNext === pid && !nudgeOn ? `<div class="asknext">▼ ask next</div>` : ""}
      ${em && now - em.at < 3500 ? `<div class="emote" data-at="${em.at}">${esc(em.e)}</div>` : ""}
      ${hand ? `<button class="hand" data-act="lower" data-pid="${esc(pid)}" title="${mine ? "Lower your hand" : gm ? "Lower their hand" : "Hand raised"}">!</button>` : ""}
      <div class="frame" title="${esc(name)}${m.pname ? " (" + esc(m.pname) + ")" : ""}"><div class="art" style="background-image:url('${esc(directLink(m.portrait) || u)}')"></div><img class="cut" src="${esc(directLink(m.portrait) || u)}" alt="" draggable="false">${icon}
        ${wh ? `<button class="mail" data-act="read" data-pid="${esc(pid)}" title="Whisper from ${esc(name)}">✉${wh > 1 ? wh : ""}</button>` : ""}
        ${insp ? `<button class="insp" data-act="spend" data-url="${esc(u)}" title="${mine ? "Spend Inspiration (click twice)" : "Inspiration"}">✦${insp > 1 ? insp : ""}</button>` : ""}
        ${brb ? `<div class="brbtag">BRB</div>` : ""}
        ${quietLong ? `<div class="quiet">quiet ${quietFor}m</div>` : ""}
        ${tools}${gmTools}
      </div>
      <div class="name">${esc(name)}</div>
      <div class="player">${esc(m.pname || "")}</div>${meter}` };
  });
  patchCards(cards);
  const extra = `<button class="notebtn${noteOpen ? " on" : ""}" data-act="notes" title="${noteOpen ? "Hide your notepad" : "Your notepad: write during the session, download it at the end"}">📝</button>`
    + `<button class="chatbtn${chatOpen ? " on" : ""}" data-act="chat" title="${chatOpen ? "Hide the table chat" : "Table chat: type and share GIFs without leaving Owlbear"}">💬${!chatOpen && unread ? `<b>${unread > 9 ? "9+" : unread}</b>` : ""}</button>`
    + (gm ? `<button class="bell ${gmBell ? "on" : ""}" data-act="bell" title="${gmBell ? "Pings on (hands, whispers, Inspiration)" : "Click to turn on soft pings for you"}">${gmBell ? "🔔" : "🔕"}</button>` : "")
    + (mic.note && (mic.state === "blocked" || mic.state === "lost") ? `<div class="note">${esc(mic.note)}</div>` : "");
  if (extra !== lastHtml) { extras.innerHTML = extra; lastHtml = extra; }
  renderLayer();
}

// Update cards one by one: a class change (talking, turn...) only swaps classes, so bubbles and
// animations keep running; the inside of a card is only rebuilt when its content changed.
const extras = document.createElement("div");
function patchCards(cards) {
  const keep = new Set(cards.map((c) => c.u));
  for (const el of [...bar.querySelectorAll(":scope > .card")]) if (!keep.has(el.dataset.url)) el.remove();
  let prev = null;
  for (const c of cards) {
    let el = [...bar.querySelectorAll(":scope > .card")].find((x) => x.dataset.url === c.u);
    if (!el) { el = document.createElement("div"); el.dataset.url = c.u; el._inner = null; }
    if (el.className !== c.cls) el.className = c.cls;
    if (el.dataset.pid !== c.pid) el.dataset.pid = c.pid;
    if (el.style.getPropertyValue("--w") !== `${c.w}px`) el.style.setProperty("--w", `${c.w}px`);
    setFrameVars(el, c.fr);
    if (el._inner !== c.inner) { el.innerHTML = c.inner; el._inner = c.inner; }
    const want = prev ? prev.nextSibling : bar.firstChild;
    if (want !== el) bar.insertBefore(el, want);
    prev = el;
  }
  if (extras.parentNode !== bar) bar.appendChild(extras);
}

function setFrameVars(el, fr) {
  const v = { "--fx": String(fr.x), "--fy": String(fr.y), "--fz": String(fr.z) };
  for (const [k, val] of Object.entries(v)) if (el.style.getPropertyValue(k) !== val) el.style.setProperty(k, val);
}

// Composer / emote picker / whisper reader live outside the bar, so the 1-second redraw doesn't eat what you type.
function renderLayer() {
  if (!openUi) { if (layer.innerHTML) layer.innerHTML = ""; return; }
  if (layer.dataset.ui === JSON.stringify(openUi)) return;
  layer.dataset.ui = JSON.stringify(openUi);
  if (openUi === "emote") {
    layer.innerHTML = `<div class="panel emotes">${EMOTES.map((e) => `<button data-act="pick" data-e="${e}">${e}</button>`).join("")}<button class="x" data-act="close">✕</button></div>`;
  } else if (openUi === "say" || openUi === "whisper") {
    layer.innerHTML = `<form class="panel compose" data-act="send">
      <span>${openUi === "say" ? "💬 Say" : "✉ Whisper to GM"}</span>
      <input type="text" maxlength="140" placeholder="${openUi === "say" ? "Shown above your card for everyone" : "Only the GM sees this"}" autocomplete="off">
      <button type="submit">Send</button><button type="button" class="x" data-act="close">✕</button></form>`;
    setTimeout(() => { const i = layer.querySelector("input"); if (i) i.focus(); }, 0);
  } else if (openUi && openUi.gmmsg) {
    const m = Object.values(partyOf(roomMd).members).find((x) => x.pid === openUi.gmmsg);
    layer.innerHTML = `<form class="panel compose" data-act="send">
      <span>✉ To ${esc((m && m.name) || "them")}</span>
      <input type="text" maxlength="140" placeholder="Only they see this, on their screen" autocomplete="off">
      <button type="submit">Send</button><button type="button" class="x" data-act="close">✕</button></form>`;
    setTimeout(() => { const i = layer.querySelector("input"); if (i) i.focus(); }, 0);
  } else if (openUi && openUi.frame) {
    layer.innerHTML = `<div class="panel framer"><span>Drag to move · scroll to zoom</span>
      <button data-act="fzoom" data-d="-0.1">−</button><button data-act="fzoom" data-d="0.1">+</button>
      <button data-act="freset">Reset</button><button class="ok" data-act="flock">Lock ✓</button><button class="x" data-act="fcancel">✕</button></div>`;
  } else if (openUi && openUi.read) {
    const list = whispers.get(openUi.read) || [];
    layer.innerHTML = `<div class="panel reader"><b>Whispers</b>${list.map((w) => `<p>${esc(w.text)}</p>`).join("")}
      <button data-act="done" data-pid="${esc(openUi.read)}">Got it</button><button class="x" data-act="close">✕</button></div>`;
  }
  // place it above my card (or the card being read)
  const pid = openUi && openUi.read ? openUi.read : openUi && openUi.gmmsg ? openUi.gmmsg : me.id;
  const card = openUi && openUi.frame ? [...bar.querySelectorAll(".card")].find((x) => x.dataset.url === openUi.frame)
    : bar.querySelector(`.card[data-pid="${CSS.escape(pid)}"]`);
  const panel = layer.firstElementChild;
  if (card && panel) {
    const r = card.getBoundingClientRect();
    const left = Math.max(4, Math.min(window.innerWidth - panel.offsetWidth - 4, r.left + r.width / 2 - panel.offsetWidth / 2));
    panel.style.left = left + "px";
    panel.style.bottom = (window.innerHeight - r.top + 8) + "px";
  }
}

// ---------- microphone ----------
async function startMic() {
  try {
    mic.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (err) {
    if (await openHelper()) return;
    mic.state = "blocked";
    mic.note = err && err.name === "NotAllowedError"
      ? "Microphone not allowed here. Check your browser's mic permission for Owlbear, or allow pop-ups so the helper window can open."
      : "No microphone found.";
    setTimeout(() => { mic.note = ""; render(); }, 8000);
    render();
    return;
  }
  mic.ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = mic.ctx.createAnalyser();
  an.fftSize = 1024;
  mic.ctx.createMediaStreamSource(mic.stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  let floor = 0.01, above = 0, below = 0;
  mic.state = "on";
  setPref(true);
  heartbeat();
  render();
  mic.timer = setInterval(() => {
    if (mic.ctx.state === "suspended") mic.ctx.resume().catch(() => {});
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    if (!mic.on) floor = floor * 0.98 + rms * 0.02;
    const thr = Math.max(0.012, floor * 2.6);
    if (rms > thr) { above += 1; below = 0; } else { below += 1; above = 0; }
    const now = Date.now();
    if (!mic.on && above >= 3) send(true);
    else if (mic.on && below >= 14) send(false);
    else if (mic.on && now - mic.sentAt > 1500) send(true);
  }, 50);
}

function micOff() {
  clearInterval(mic.timer);
  if (mic.stream) mic.stream.getTracks().forEach((t) => t.stop());
  if (mic.ctx) mic.ctx.close().catch(() => {});
  if (mic.on) send(false);
  mic = { state: "off", stream: null, ctx: null, timer: null, on: false, sentAt: 0, note: "" };
  setPref(false);
  heartbeat();
  render();
}

function send(on) {
  mic.on = on;
  mic.sentAt = Date.now();
  OBR.broadcast.sendMessage(TALK_CH, { pid: me.id, on }, { destination: "ALL" }).catch(() => {});
  beatSoon();
}

let helper = null;
async function openHelper() {
  const url = new URL("mic.html", import.meta.url).href;
  let w = null;
  try { w = window.open("", "nimble-mic", "width=400,height=340"); } catch (_) {}
  if (!w) return false;
  let fresh = false;
  try { fresh = w.location.href === "about:blank"; } catch (_) { fresh = false; }
  if (fresh) w.location.href = url; else w.postMessage({ type: "nimble-hello" }, location.origin);
  helper = w;
  mic.state = "on"; mic.helper = true; mic.note = "";
  setPref(true); // so the bar reconnects by itself after Owlbear reloads it
  heartbeat();
  render();
  return true;
}
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "nimble-talk") return;
  if (mic.state !== "on") { mic.state = "on"; mic.helper = true; heartbeat(); render(); }
  send(!!e.data.on);
});
setInterval(() => {
  if (mic.helper && helper && helper.closed) { helper = null; micOff(); }
}, 1500);

// my state, repeated so late joiners and reloaded bars catch up
let lastBeat = 0;
function heartbeat() { if (!me.id) return; lastBeat = Date.now(); ev({ k: "st", mic: mic.state === "on", brb: !!own.brb, hand: !!own.hand }); }
const beatSoon = () => { if (Date.now() - lastBeat > 3000) heartbeat(); };
document.addEventListener("visibilitychange", beatSoon);

// ---------- clicks ----------
async function setInsp(u, delta) {
  const md = await OBR.room.getMetadata();
  const p = partyOf(md);
  const m = (p.members[u] ||= {});
  m.insp = Math.max(0, (Number(m.insp) || 0) + delta);
  await OBR.room.setMetadata({ [PARTY_KEY]: p });
}
let spendArm = null;

function noteUnread(pid) { if (!chatOpen && pid !== me.id) unread += 1; }
chatBc.onmessage = (e) => { const d = e.data || {}; if ("chatState" in d) { chatOpen = !!d.chatState; if (chatOpen) unread = 0; render(); } };
chatBc.postMessage({ ask: "state" });
const noteBc = new BroadcastChannel(NOTE_BC);
noteBc.onmessage = (e) => { const d = e.data || {}; if ("noteState" in d) { noteOpen = !!d.noteState; render(); } };
noteBc.postMessage({ ask: "state" });

async function act(a, el) {
  const pid = el.dataset.pid;
  switch (a) {
    case "chat": chatBc.postMessage({ chat: "toggle" }); return;
    case "notes": noteBc.postMessage({ note: "toggle" }); return;
    case "mic":
      if (mic.state === "on" && mic.helper) { try { helper && helper.close(); } catch (_) {} helper = null; micOff(); }
      else if (mic.state === "on") micOff();
      else startMic();
      return;
    case "hand":
      own.hand = !own.hand; saveOwn(); heartbeat(); if (own.hand) ev({ k: "hand" }); render(); return;
    case "brb":
      own.brb = !own.brb; if (own.brb) own.hand = false; saveOwn(); heartbeat(); render(); return;
    case "lower":
      if (pid === me.id) { own.hand = false; saveOwn(); heartbeat(); render(); }
      else if (isGM()) { ev({ k: "lower", pid }); const s = states.get(pid); if (s) s.hand = false; render(); }
      return;
    case "emote": case "say": case "whisper":
      openUi = openUi === a ? null : a; layer.dataset.ui = ""; renderLayer(); return;
    case "pick":
      ev({ k: "emote", e: el.dataset.e }); openUi = null; renderLayer(); return;
    case "close":
      openUi = null; renderLayer(); return;
    case "read":
      openUi = { read: pid }; layer.dataset.ui = ""; renderLayer(); return;
    case "done":
      whispers.delete(pid); openUi = null; renderLayer(); render(); return;
    case "gmmsg":
      if (!isGM()) return;
      openUi = { gmmsg: pid }; layer.dataset.ui = ""; renderLayer(); return;
    case "gotit":
      gmNotes.length = 0; render(); return;
    case "bell":
      gmBell = !gmBell; if (gmBell) { ensureAudio(); setTimeout(() => chime("ping"), 50); } render(); return;
    case "nudge": {
      if (!isGM()) return;
      const md = await OBR.room.getMetadata();
      const cur = { ...(md[SPOT_KEY] || {}) };
      if (cur[pid]) delete cur[pid];
      else { cur[pid] = Date.now(); ev({ k: "nudge", pid }); lastTalk.set(pid, Date.now()); }
      roomMd = { ...roomMd, [SPOT_KEY]: cur }; render();
      await OBR.room.setMetadata({ [SPOT_KEY]: cur }).catch(() => {});
      return;
    }
    case "moment":
      // they just had their spotlight: reset the quiet timer and leave them out of the quiet picks for a while
      lastTalk.set(pid, Date.now()); moments.set(pid, Date.now());
      emotes.set(pid, { e: "★", at: Date.now() }); // a star floats up on their card (on the GM's screen)
      render(); return;
    case "frame": {
      if (!isGM()) return;
      const u = el.dataset.url, p = partyOf(roomMd), m = p.members[u] || {};
      const sf = (m.frame && m.frame[p.style]) || {};
      draft = { u, x: Number(sf.x) || 0, y: Number(sf.y) || 0, z: Number(sf.z) || 1 };
      openUi = { frame: u }; layer.dataset.ui = ""; render(); return;
    }
    case "fzoom": if (draft) { draft.z = clampZ(draft.z + Number(el.dataset.d)); render(); } return;
    case "freset": if (draft) { draft.x = 0; draft.y = 0; draft.z = 1; render(); } return;
    case "fcancel": draft = null; openUi = null; render(); return;
    case "flock": {
      if (!draft) return;
      const d = draft;
      const md = await OBR.room.getMetadata();
      const p = partyOf(md);
      const m = (p.members[d.u] ||= {});
      m.frame = { ...(m.frame || {}), [p.style]: { x: Math.round(d.x * 10) / 10, y: Math.round(d.y * 10) / 10, z: Math.round(d.z * 100) / 100 } };
      await OBR.room.setMetadata({ [PARTY_KEY]: p });
      draft = null; openUi = null; render(); return;
    }
    case "absent": {
      if (!isGM()) return;
      const md = await OBR.room.getMetadata();
      const p = partyOf(md);
      const m = (p.members[el.dataset.url] ||= {});
      m.absent = !m.absent;
      await OBR.room.setMetadata({ [PARTY_KEY]: p });
      return;
    }
    case "insp+": await setInsp(el.dataset.url, 1); return;
    case "insp-": await setInsp(el.dataset.url, -1); return;
    case "spend": {
      const card = el.closest(".card");
      if (!card || card.dataset.pid !== me.id) return;
      if (spendArm !== el.dataset.url) { spendArm = el.dataset.url; el.textContent = "spend?"; setTimeout(() => { spendArm = null; render(); }, 3000); return; }
      spendArm = null;
      await setInsp(el.dataset.url, -1);
      ev({ k: "spent" });
      return;
    }
    default:
  }
}

// Click a card: the map glides to that hero's token at your current zoom. Your own hero (or any, for the GM) gets selected,
// so Shift+L and Shift+F work straight away.
async function findHero(u) {
  const tok = tokens.get(u);
  const m = partyOf(roomMd).members[u] || {};
  if (!tok) { try { await OBR.notification.show(`${m.name || "That hero"} isn't on this map`); } catch (_) {} return; }
  try {
    const [b, scale, vw, vh] = await Promise.all([OBR.scene.items.getItemBounds([tok.id]), OBR.viewport.getScale(), OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
    await OBR.viewport.animateTo({ position: { x: vw / 2 - b.center.x * scale, y: vh / 2 - b.center.y * scale }, scale });
    if (me.role === "GM" || (m.pid && m.pid === me.id)) await OBR.player.select([tok.id]);
  } catch (_) {}
}

document.addEventListener("click", async (e) => {
  ensureAudio(); // any click unlocks sound for this window
  const btn = e.target.closest("[data-act]");
  if (btn && btn.tagName !== "FORM") { e.stopPropagation(); if (!btn.disabled) await act(btn.dataset.act, btn); return; }
  const card = e.target.closest(".card");
  if (!card || card.classList.contains("framing") || dragMoved) return;
  await findHero(card.dataset.url);
});
layer.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = layer.querySelector("input");
  const text = input ? input.value.trim() : "";
  if (text && openUi && openUi.gmmsg) ev({ k: "gmmsg", to: openUi.gmmsg, text });
  else if (text) ev({ k: openUi === "say" ? "say" : "whisper", text });
  openUi = null; renderLayer();
});
layer.addEventListener("keydown", (e) => { if (e.key === "Escape") { openUi = null; renderLayer(); } });
window.addEventListener("resize", render);

// ---------- GM framing: drag the picture, scroll to zoom ----------
const clampZ = (z) => Math.max(0.3, Math.min(4, z));
let drag = null, dragMoved = false;
bar.addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".card.framing");
  if (!card || !draft || e.target.closest("button")) return;
  e.preventDefault();
  drag = { x: e.clientX, y: e.clientY, fx: draft.x, fy: draft.y, w: card.offsetWidth || 140 };
  dragMoved = false;
  card.setPointerCapture(e.pointerId);
});
bar.addEventListener("pointermove", (e) => {
  if (!drag || !draft) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved = true;
  draft.x = drag.fx + (dx / drag.w) * 100;
  draft.y = drag.fy + (dy / drag.w) * 100;
  const card = [...bar.querySelectorAll(".card")].find((x) => x.dataset.url === draft.u);
  if (card) setFrameVars(card, draft);
});
const endDrag = () => { drag = null; setTimeout(() => { dragMoved = false; }, 0); };
bar.addEventListener("pointerup", endDrag);
bar.addEventListener("pointercancel", endDrag);
bar.addEventListener("wheel", (e) => {
  const card = e.target.closest(".card.framing");
  if (!card || !draft) return;
  e.preventDefault();
  draft.z = clampZ(draft.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
  setFrameVars(card, draft);
}, { passive: false });

// ---------- incoming ----------
function onEvent(d) {
  const pid = d.pid;
  if (!pid) return;
  const now = Date.now();
  switch (d.k) {
    case "st": {
      const prev = states.get(pid);
      if (isGM() && d.hand && !(prev && prev.hand) && pid !== me.id) { gmPing("hand"); bump(pid, "hands"); }
      if (d.mic && !(prev && prev.mic)) micOnAt.set(pid, now);
      states.set(pid, { mic: !!d.mic, brb: !!d.brb, hand: !!d.hand, at: now });
      break;
    }
    case "hand": break; // the heartbeat carries the hand state
    case "lower": if (pid === me.id) { own.hand = false; saveOwn(); heartbeat(); } break;
    case "emote": emotes.set(pid, { e: String(d.e).slice(0, 4), at: now }); bump(pid, "emotes"); break;
    case "imgpart": if (Number(d.i) === 0) { lastTalk.set(pid, now); noteUnread(pid); } break; // a picture in the chat
    case "say": says.set(pid, { text: String(d.text).slice(0, 140), at: now }); gifs.delete(pid); lastTalk.set(pid, now); bump(pid, "says"); noteUnread(pid); break;
    case "gif": {
      const g = typeof d.url === "string" && /^https?:\/\//.test(d.url) ? { url: d.url, kind: d.kind === "video" ? "video" : "img" } : gifFrom(d.url);
      if (g) { gifs.set(pid, { ...g, at: now }); says.delete(pid); lastTalk.set(pid, now); bump(pid, "says"); noteUnread(pid); }
      break;
    }
    case "whisper":
      if (isGM()) { const l = whispers.get(pid) || []; l.push({ text: String(d.text).slice(0, 140), at: now }); whispers.set(pid, l); gmPing("ping"); bump(pid, "whispers"); }
      break;
    case "nudge": if (pid === me.id) chime("nudge"); break; // the glow itself comes from room metadata
    case "gmmsg": // the GM wrote to me privately: it stays above my card until I click "Got it"
      if (d.to === me.id) { gmNotes.push({ text: String(d.text || "").slice(0, 140), at: now }); if (gmNotes.length > 3) gmNotes.shift(); chime("nudge"); }
      break;
    case "spent": gmPing("ping"); break;
    default:
  }
  render();
}

async function loadTokens() {
  tokens = new Map();
  turnUrls = new Set();
  if (!(await OBR.scene.isReady())) return;
  const heroes = await getHeroImages();
  const rmd = await OBR.room.getMetadata();
  const items = await OBR.scene.items.getItems((i) => i.layer === "CHARACTER");
  for (const it of items) {
    const slot = slotFor(it.image && it.image.url, rmd);
    if (slot && isHero(it, heroes) && !tokens.has(slot)) tokens.set(slot, { id: it.id, name: itemName(it) });
  }
  const s = (await OBR.scene.getMetadata())[STATE_KEY];
  const e = s && s.started && Array.isArray(s.entries) ? s.entries.find((x) => x.id === s.active) : null;
  if (e && e.kind === "hero") {
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const id of e.items) { const it = byId.get(id); const slot = it && slotFor(it.image && it.image.url, rmd); if (slot) turnUrls.add(slot); }
  }
}

OBR.onReady(async () => {
  me = { id: await OBR.player.getId(), role: await OBR.player.getRole() };
  roomMd = await OBR.room.getMetadata();
  const syncView = async () => { const v = await OBR.viewport.getWidth().catch(() => viewW); if (v !== viewW) { viewW = v; render(); } };
  await syncView();
  setInterval(syncView, 2000);
  if (roomMd[STATS_KEY] && roomMd[STATS_KEY].p) stats = structuredClone(roomMd[STATS_KEY]);
  await loadTokens();
  render();
  OBR.room.onMetadataChange((md) => {
    roomMd = md;
    const s = md[STATS_KEY];
    if (s && s.since !== stats.since) { stats = structuredClone(s); talkStart.clear(); recent.clear(); } // the GM reset the recap
    render();
  });
  OBR.player.onChange((pl) => { if (pl.role !== me.role) { me.role = pl.role; render(); } });
  OBR.scene.onReadyChange(async () => { await loadTokens(); render(); });
  OBR.scene.items.onChange(async () => { await loadTokens(); render(); });
  OBR.scene.onMetadataChange(async () => { await loadTokens(); render(); });
  OBR.broadcast.onMessage(TALK_CH, (event) => {
    const { pid, on } = event.data || {};
    if (!pid) return;
    const now = Date.now();
    if (on) { talking.set(pid, now); lastTalk.set(pid, now); talkOn(pid); } else { talking.delete(pid); talkOff(pid); }
    // someone we can hear has a working mic, even if their last status (maybe from a throttled tab) said otherwise
    const prev = states.get(pid);
    if (!(prev && prev.mic)) micOnAt.set(pid, now);
    states.set(pid, { brb: false, hand: false, ...(prev || {}), mic: true, at: now });
    // a raised hand drops by itself after its owner has talked for a few seconds
    if (pid === me.id && own.hand && talkStart.has(pid) && now - talkStart.get(pid) > 3000) { own.hand = false; saveOwn(); heartbeat(); }
    render();
  });
  OBR.broadcast.onMessage(EV_CH, (event) => onEvent(event.data || {}));
  setInterval(() => {
    for (const [pid, t] of talking) if (Date.now() - t > 2500) { talking.delete(pid); talkOff(pid); }
    render();
  }, 1000);
  setInterval(heartbeat, 4000);
  setInterval(flushStats, 20000);
  heartbeat();
  // The mic was on before this bar loaded (a scene change, camp or a page refresh reloads the bar):
  // turn it back on by itself. Use the mic directly if this page may, otherwise find the helper window
  // again. If the browser won't let us without a click, light up the mic button so it is one click.
  if (prefOn() && mic.state !== "on") {
    let granted = false;
    try { granted = (await navigator.permissions.query({ name: "microphone" })).state === "granted"; } catch (_) {}
    if (granted) startMic();
    else if (!(await openHelper())) {
      mic.state = "lost";
      mic.note = "Your mic got disconnected when Owlbear reloaded. Click 🎙 on your card to turn it back on.";
      setTimeout(() => { if (mic.state === "lost") { mic.note = ""; render(); } }, 15000);
      render();
    }
  }
});
