// The GM's little bird in the corner: its speech bubble pops up whenever the GM talks (everyone sees it).
// The GM can also type a line for it to say: everyone sees the words in its bubble, and a line ending in ! is shouted.
import OBR from "@owlbear-rodeo/sdk";
import { TALK_CH, EV_CH, TIMER_KEY, NOTE_BC, notesKey } from "./common.js";
import { loadPlaces, rollPlace, rollTrail, lastPlace, setLastPlace, PLACES_KEY } from "./npc.js";

const micBtn = document.getElementById("mic");
const sayBtn = document.getElementById("saybtn");
const sayEl = document.getElementById("say");
const sayText = sayEl.querySelector("span");
const form = document.getElementById("sayform");
const input = form.querySelector("input");
const gifEl = document.getElementById("gif");
const PREF = "nimble-gm-bird-mic";
let me = { id: null, role: "PLAYER" };
let gmIds = new Set();
let talkingAt = 0;
let helper = null, micOn = false, micLost = false;
let saying = null; // { text, until }
let gifUntil = 0;   // a GIF the GM shared in the table chat, shown above the bird

function update() {
  const now = Date.now();
  const words = saying && now < saying.until;
  const pic = now < gifUntil;
  if (!pic && gifEl.firstChild) gifEl.innerHTML = "";
  document.body.classList.toggle("pic", pic);
  if (saying && !words) { saying = null; sayText.textContent = ""; }
  document.body.classList.toggle("talk", now - talkingAt < 2500 || !!words || pic);
  document.body.classList.toggle("words", !!words);
  document.body.classList.toggle("gm", me.role === "GM");
  micBtn.classList.toggle("on", micOn);
  micBtn.classList.toggle("lost", !micOn && micLost);
}
// a typed line: shown in the bubble for a while, longer for longer lines (like the party bar's speech bubbles)
function showSay(text) {
  const t = String(text || "").slice(0, 120);
  if (!t) return;
  saying = { text: t, until: Date.now() + Math.min(16000, 5000 + t.length * 60) };
  sayText.textContent = t;
  sayEl.classList.toggle("shout", /!\s*$/.test(t));
  sayEl.classList.remove("pop"); void sayEl.offsetWidth; sayEl.classList.add("pop");
  gifUntil = 0;
  update();
}
function showGif(url, kind) {
  if (typeof url !== "string" || !/^https?:\/\//.test(url)) return;
  const el = document.createElement(kind === "video" ? "video" : "img");
  if (kind === "video") { el.autoplay = true; el.loop = true; el.muted = true; el.playsInline = true; }
  el.src = url;
  gifEl.innerHTML = ""; gifEl.appendChild(el);
  gifUntil = Date.now() + 8000; saying = null;
  update();
}
async function refreshGms() {
  const ps = await OBR.party.getPlayers().catch(() => []);
  gmIds = new Set(ps.filter((p) => p.role === "GM").map((p) => p.id));
  if (me.role === "GM" && me.id) gmIds.add(me.id);
}
function setPref(v) { try { localStorage.setItem(PREF, v ? "1" : "0"); } catch (_) {} }

// The browser blocks the mic inside Owlbear, so (like the party bar) a small helper window listens for us.
function openHelper(fromClick) {
  const url = new URL("mic.html", import.meta.url).href;
  let w = null;
  try { w = window.open("", "nimble-mic", "width=400,height=340"); } catch (_) {}
  if (!w) { if (fromClick) OBR.notification.show("Allow pop-ups for Owlbear so the mic helper can open", "WARNING"); return false; }
  let fresh = false;
  try { fresh = w.location.href === "about:blank"; } catch (_) { fresh = false; }
  if (fresh) w.location.href = url; else w.postMessage({ type: "nimble-hello" }, location.origin);
  helper = w; micOn = true; micLost = false; setPref(true); update();
  return true;
}
function micOff() {
  micOn = false; micLost = false; setPref(false);
  try { if (helper && !helper.closed) helper.close(); } catch (_) {}
  helper = null;
  OBR.broadcast.sendMessage(TALK_CH, { pid: me.id, on: false }, { destination: "ALL" }).catch(() => {});
  update();
}
micBtn.addEventListener("click", () => (micOn ? micOff() : openHelper(true)));
// typing a line for the bird
sayBtn.addEventListener("click", () => {
  const open = !document.body.classList.contains("typing");
  document.body.classList.remove("timing", "npc");
  document.body.classList.toggle("typing", open);
  if (open) { input.value = ""; input.focus(); }
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  document.body.classList.remove("typing");
  // goes out like a table chat line, so it is in the chat log too
  if (text && me.role === "GM") OBR.broadcast.sendMessage(EV_CH, { k: "say", pid: me.id, text: text.slice(0, 140), at: Date.now(), id: `${me.id}-${Date.now()}` }, { destination: "ALL" }).catch(() => {});
});
input.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove("typing"); });
// the GM turns over an hourglass for everyone
const tBtn = document.getElementById("tbtn");
const tForm = document.getElementById("tform");
tBtn.addEventListener("click", () => {
  const open = !document.body.classList.contains("timing");
  document.body.classList.remove("typing", "npc");
  document.body.classList.toggle("timing", open);
});
// who walks in: roll an NPC's ancestry for a place (the GM's own mixes, from the Scene tab). Only the GM sees it.
const nBtn = document.getElementById("nbtn");
const nForm = document.getElementById("nform");
const nSel = nForm.querySelector(".nplace");
const nRes = nForm.querySelector(".nres");
const escH = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function fillPlaces() {
  const places = loadPlaces().filter((p) => p.spread && p.spread.trim());
  const keep = nSel.value || lastPlace();
  nSel.innerHTML = places.map((p) => `<option value="${escH(p.id)}">${escH(p.name || "Unnamed place")}</option>`).join("");
  if (places.some((p) => p.id === keep)) nSel.value = keep;
  nSel.disabled = !places.length;
  nForm.querySelector("button").disabled = !places.length;
  if (!places.length) nRes.innerHTML = `<span class="nnone">No places yet. Add them in the extension's Scene tab.</span>`;
  else if (nRes.querySelector(".nnone")) nRes.innerHTML = "";
}
nBtn.addEventListener("click", () => {
  const open = !document.body.classList.contains("npc");
  document.body.classList.remove("typing", "timing");
  document.body.classList.toggle("npc", open);
  if (open) fillPlaces();
});
nSel.addEventListener("change", () => setLastPlace(nSel.value));
nForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (me.role !== "GM") return;
  const p = loadPlaces().find((x) => x.id === nSel.value);
  const r = p && rollPlace(p);
  if (!r) return;
  setLastPlace(p.id);
  lastNpc = r;
  nRes.innerHTML = `<b>${escH(r.npcName)}</b><em>${escH(r.name)}</em><i>${escH(rollTrail(r))}</i><span>${escH(r.look)}</span><span class="nvoice">🗣 ${escH(r.voice)}</span><button type="button" class="nnote" title="Add this NPC to your notepad">📝</button>`;
  nRes.classList.remove("pop"); void nRes.offsetWidth; nRes.classList.add("pop");
});
nForm.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove("npc"); });
// put the NPC in my notepad, so they're in the session notes at the end
let lastNpc = null;
const noteBc = new BroadcastChannel(NOTE_BC);
nRes.addEventListener("click", (e) => {
  const b = e.target.closest(".nnote");
  if (!b || !lastNpc) return;
  const r = lastNpc, k = notesKey(OBR.room.id);
  let cur = "";
  try { cur = localStorage.getItem(k) || ""; } catch (_) {}
  const line = `**${r.npcName}** (${r.name}). ${r.look} ${r.voice}`;
  try { localStorage.setItem(k, cur + (cur && !cur.endsWith("\n") ? "\n" : "") + line + "\n"); } catch (_) {}
  noteBc.postMessage({ added: true });
  noteBc.postMessage({ note: "open" });
  b.textContent = "✓"; b.disabled = true;
});
// the Scene tab saves places as you type; keep the list in step
window.addEventListener("storage", (e) => { if (e.key === PLACES_KEY && document.body.classList.contains("npc")) fillPlaces(); });
function startTimer(sec) {
  if (me.role !== "GM" || !(sec > 0)) return;
  const label = tForm.querySelector(".tlabel").value.trim().slice(0, 40);
  const dur = Math.round(sec * 1000);
  OBR.room.setMetadata({ [TIMER_KEY]: { on: true, id: Date.now().toString(36), dur, endsAt: Date.now() + dur, left: null, label } }).catch(() => {});
  document.body.classList.remove("timing");
  tForm.reset();
}
tForm.addEventListener("click", (e) => { const b = e.target.closest("button[data-s]"); if (b) startTimer(Number(b.dataset.s)); });
tForm.addEventListener("submit", (e) => { e.preventDefault(); startTimer(Number(tForm.querySelector(".tmin").value) * 60); });
tForm.addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove("timing"); });
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== "nimble-talk" || me.role !== "GM") return;
  if (!micOn) { micOn = true; update(); }
  OBR.broadcast.sendMessage(TALK_CH, { pid: me.id, on: !!e.data.on }, { destination: "ALL" }).catch(() => {});
});
setInterval(() => { if (micOn && helper && helper.closed) { helper = null; micOff(); } update(); }, 500);

OBR.onReady(async () => {
  me.id = await OBR.player.getId();
  me.role = await OBR.player.getRole();
  await refreshGms();
  OBR.party.onChange(refreshGms);
  OBR.player.onChange(async (p) => { me.role = p.role; await refreshGms(); update(); });
  // the GM's chat lines and GIFs come out of the bird
  OBR.broadcast.onMessage(EV_CH, (ev) => {
    const d = ev.data || {};
    if (!d.pid || !gmIds.has(d.pid)) return;
    if (d.k === "say") showSay(d.text);
    else if (d.k === "gif") showGif(d.url, d.kind);
  });
  OBR.broadcast.onMessage(TALK_CH, (ev) => {
    const { pid, on } = ev.data || {};
    if (!pid || !gmIds.has(pid)) return;
    talkingAt = on ? Date.now() : 0;
    update();
  });
  // reconnect to an open helper window after a reload
  let pref = false;
  try { pref = localStorage.getItem(PREF) === "1"; } catch (_) {}
  // if the browser won't let us reconnect without a click, light up the mic button so it is one click
  if (me.role === "GM" && pref && !openHelper(false)) { micLost = true; }
  update();
});
