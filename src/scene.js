// Scene backdrop: a picture or looping video over the whole screen for everyone, with a caption.
// mode=full is the backdrop itself; mode=pill is the GM's small "scene is live" bar while peeking.
import OBR from "@owlbear-rodeo/sdk";
import { ID, SCENE_KEY, PEEK_KEY, SCENE_CH, sceneOf, isVideo, todOf, todLook } from "./common.js";
import { startCamp, updateCamp, stopCamp, hookCamp, campStateOf } from "./camp.js";
import { hookDice, startDice, updateDiceMd } from "./dice.js";
const campEl = document.getElementById("camp");

const qs = new URLSearchParams(location.search);
const mode = qs.get("mode") || "full";
const part = qs.get("part") || "main";   // main, right, bottom or corner slice of the backdrop
const ox = Number(qs.get("x")) || 0, oy = Number(qs.get("y")) || 0;
const fullW = Number(qs.get("vw")) || 0, fullH = Number(qs.get("vh")) || 0;
const stage = document.getElementById("stage");
const cap = document.getElementById("cap");
const gmBox = document.getElementById("gm");
const bc = new BroadcastChannel(SCENE_CH);
let role = "PLAYER";
let shown = { url: "", title: "", sub: "" };

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function setPeek(v) {
  try { localStorage.setItem(PEEK_KEY, v ? "1" : "0"); } catch (_) {}
  bc.postMessage({ peek: v });
}
async function endScene() {
  const md = await OBR.room.getMetadata();
  const sc = md[SCENE_KEY] || {};
  setPeek(false);
  await OBR.room.setMetadata({ [SCENE_KEY]: { ...sc, on: false, at: Date.now() } });
}

// Browsers sometimes pause a looping video and never start it again: the tab was in the
// background, the network hiccuped, or the loop point stuck. Check every couple of seconds and
// nudge it back to life: play() if it's paused, jump back to the start if it's stuck at the end,
// and reload it if it hasn't moved for a while.
let liveVideo = null, lastTime = -1, stuckFor = 0;
function keepPlaying() {
  const v = liveVideo;
  if (!v || !v.isConnected || document.hidden || document.body.classList.contains("out")) { stuckFor = 0; return; }
  if (v.readyState < 2 && v.networkState === 3) { reloadVideo(v); return; } // NETWORK_NO_SOURCE
  if (v.paused || v.ended) { v.play().catch(() => {}); }
  if (v.duration && v.currentTime >= v.duration - 0.15) { v.currentTime = 0; v.play().catch(() => {}); }
  if (Math.abs(v.currentTime - lastTime) < 0.01) stuckFor += 2; else stuckFor = 0;
  lastTime = v.currentTime;
  if (stuckFor >= 8) reloadVideo(v);
}
function reloadVideo(v) {
  stuckFor = 0;
  const t = v.currentTime || 0;
  const src = v.src;
  v.removeAttribute("src"); v.load();
  v.src = src;
  v.addEventListener("loadeddata", () => { try { v.currentTime = t; } catch (_) {} v.play().catch(() => {}); }, { once: true });
}
setInterval(keepPlaying, 2000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && liveVideo) liveVideo.play().catch(() => {}); });

function showMedia(sc) {
  if (sc.url === shown.url) return;
  shown.url = sc.url;
  const el = isVideo(sc.url, sc.kind) ? document.createElement("video") : document.createElement("img");
  el.className = "layer";
  if (el.tagName === "VIDEO") {
    el.autoplay = true; el.loop = true; el.muted = true; el.playsInline = true; el.preload = "auto";
    liveVideo = el; lastTime = -1; stuckFor = 0;
    // a stall or a pause nobody asked for: try again straight away
    el.addEventListener("pause", () => { if (!document.hidden) setTimeout(() => el.play().catch(() => {}), 300); });
    el.addEventListener("stalled", () => el.play().catch(() => {}));
  } else liveVideo = null;
  const reveal = () => {
    el.classList.add("in");
    // drop the old picture once the new one has faded in
    setTimeout(() => { for (const o of [...stage.children]) if (o !== el) o.remove(); }, 1000);
  };
  el.addEventListener(el.tagName === "VIDEO" ? "loadeddata" : "load", reveal, { once: true });
  el.addEventListener("error", reveal, { once: true });
  el.src = sc.url;
  stage.appendChild(el);
}
function showCaption(sc) {
  if (sc.title === shown.title && sc.sub === shown.sub) return;
  shown.title = sc.title; shown.sub = sc.sub;
  cap.classList.remove("in");
  setTimeout(() => {
    cap.querySelector(".t").textContent = sc.title;
    cap.querySelector(".s").textContent = sc.sub;
    if (sc.title || sc.sub) requestAnimationFrame(() => cap.classList.add("in"));
  }, shown.first ? 350 : 0);
  shown.first = true;
}

function renderFull(md) {
  const sc = sceneOf(md);
  document.body.classList.toggle("out", !sc.on);
  document.body.classList.toggle("camp", sc.on && sc.camp);
  document.body.classList.toggle("campout", sc.on && sc.camp && campStateOf(md).out);
  if (!sc.on) return;
  showMedia(sc);
  showCaption(sc);
  if (part === "main") {
    if (sc.camp) startCamp(campEl, md).then(() => updateCamp(md)); else stopCamp();
  }
}
function renderGm() {
  if (role !== "GM" || part !== "main") { gmBox.innerHTML = ""; return; }
  gmBox.innerHTML = `<button data-act="peek" title="Hide the scene for you only, so you can work on the map">👁 Peek</button><button class="end" data-act="end" title="Fade the scene out for everyone">End scene</button>`;
}
function renderPill(md) {
  const sc = sceneOf(md);
  document.body.innerHTML = `<div class="pill"><span>Players see <b>${esc(sc.title || "the scene")}</b></span><button data-act="back">Back to scene</button><button class="end" data-act="end">End scene</button></div>`;
}

// the time of day of the current map tints the backdrop too, so the scene and the map match
function applyTod(md) {
  const tod = todOf(md);
  const look = tod.on ? todLook(tod.t) : { tint: [1, 1, 1], desat: 0 };
  stage.style.setProperty("--tod", `rgb(${look.tint.map((v) => Math.round(v * 255)).join(",")})`);
  stage.style.setProperty("--todsat", String(1 - look.desat));
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || role !== "GM") return;
  if (b.dataset.act === "peek") setPeek(true);
  if (b.dataset.act === "back") setPeek(false);
  if (b.dataset.act === "end") await endScene();
});

// every slice lays the picture out at full window size, shifted so its own piece shows
if (mode === "full" && fullW && fullH) {
  for (const el of [stage, cap]) Object.assign(el.style, { left: -ox + "px", top: -oy + "px", width: fullW + "px", height: fullH + "px", right: "auto", bottom: "auto" });
  cap.style.top = (-oy + fullH * 0.22) + "px"; cap.style.height = "auto";
}
if (part !== "main") { cap.style.display = "none"; gmBox.style.display = "none"; }

OBR.onReady(async () => {
  role = await OBR.player.getRole();
  document.body.classList.add(mode === "pill" ? "pill" : "full");
  if (part === "main") document.body.classList.add("main-part");
  const md = await OBR.room.getMetadata();
  if (mode === "pill") { renderPill(md); OBR.room.onMetadataChange(renderPill); return; }
  // if the backdrop gets closed some other way (Escape), the background reopens it while the scene is on
  if (part === "main") window.addEventListener("pagehide", () => bc.postMessage({ sceneClosed: true }));
  hookCamp();
  if (part === "main") { hookDice(document.getElementById("dice")); await startDice(); OBR.room.onMetadataChange(updateDiceMd); }
  renderGm();
  renderFull(md);
  OBR.room.onMetadataChange(renderFull);
  const todNow = async () => { if (await OBR.scene.isReady()) applyTod(await OBR.scene.getMetadata()); else applyTod({}); };
  todNow();
  OBR.scene.onMetadataChange(applyTod);
  OBR.scene.onReadyChange(todNow);
  OBR.player.onChange((p) => { if (p.role !== role) { role = p.role; renderGm(); } });
});
