// Make Camp: night falls over the scene backdrop, the party cards glide up from the bar into a ring,
// and the fire is heard rather than seen. Runs inside the main slice of the scene backdrop (scene.js).
// Everyone: poke the fire (embers drift up from the bottom of the screen), blow it out (the screen goes dark
// until someone strikes the flint), burn a note (everyone reads it as it burns), pass the waterskin. No sound.
// GM: drag the cards anywhere; something in the dark, flare, eyes in the dark, dawn. Positions only last while the camp does.
import OBR from "@owlbear-rodeo/sdk";
import { TALK_CH, CAMP_CH, CAMPSTATE_KEY, SCENE_KEY, partyOf, barLayout, directLink } from "./common.js";
import { CLASS_ICONS, SUBCLASS_ICONS } from "./classIcons.js";
import { createWeather } from "./weather.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const rand = (a, b) => a + Math.random() * (b - a);

let weather = null;
let root = null, cv = null, cx = null, ring = null, ctl = null, acts = null, noteForm = null, notesEl = null, skinEl = null, hintEl = null, toastEl = null;
let me = { id: "", role: "PLAYER" };
let md = {};
let W = 0, H = 0, S = 1;
let raf = 0, last = 0;
let running = false;
// heat 1 is a steady fire, more is a flare, less is guttering; it drives the light and the embers
const fire = { heat: 0.2, target: 1, dark: 0, dawn: 0, until: 0 };
const embers = [];
let emberSprite = null;
const seats = new Map(); // url -> { el, card, pid, home, spot }
const talking = new Map(); // pid -> last time heard
let lastPoke = 0, lastNote = 0, lastBlow = 0, lastStrike = 0;
// shared camp state (room metadata, so late joiners and every slice of the backdrop agree)
let st = { out: false, skin: "" };
let outAmt = 0; // how dark the screen is: 0 lit, 1 the fire is out
const smoke = [];
const ash = []; // flakes of burnt paper
let struck = 0, flash = 0;
// roasting: pid -> { food, target (seconds to just right), t0, end: { lvl, fire, at } }
const roasts = new Map();
const FOODS = [
  { n: "Sausage", shape: "long", raw: [222, 140, 140], ck: [140, 74, 42] },
  { n: "Mushroom", shape: "cap", raw: [232, 220, 200], ck: [158, 110, 70] },
  { n: "Marshmallow", shape: "puff", raw: [252, 248, 240], ck: [214, 156, 80] },
  { n: "Fish", shape: "fish", raw: [196, 204, 214], ck: [196, 140, 82] },
  { n: "Chunk of boar", shape: "long", raw: [200, 104, 104], ck: [118, 60, 34] },
  { n: "Apple", shape: "round", raw: [214, 60, 44], ck: [140, 60, 30] },
  { n: "Bread", shape: "round", raw: [236, 214, 168], ck: [170, 108, 52] },
]; // flint strikes since the fire went out, and the flash of the last one
const eyes = [];
let smokeSprite = null;
let picking = false, noteOpen = false;
const SKIN_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M30 7c-1 4-3 6-3 9" fill="none" stroke="#5b3a1e" stroke-width="2.5" stroke-linecap="round"/><path d="M26 15h12l-1 5c9 4 15 13 15 23 0 10-8 16-20 16S12 53 12 43c0-10 6-19 15-23z" fill="#9a6538" stroke="#3b2414" stroke-width="2.5" stroke-linejoin="round"/><path d="M25 10h14v6H25z" fill="#5f3c1f" stroke="#3b2414" stroke-width="2" stroke-linejoin="round"/><path d="M17 38c6 4 24 4 30 0" fill="none" stroke="#3b2414" stroke-width="2" opacity=".65"/><path d="M19 46c5 3 21 3 26 0" fill="none" stroke="#3b2414" stroke-width="1.6" opacity=".45"/><ellipse cx="24" cy="31" rx="4" ry="7" fill="#d09a62" opacity=".55"/></svg>`;

export function campStateOf(m) {
  const sc = m[SCENE_KEY] || {};
  const s = m[CAMPSTATE_KEY] || {};
  return s.at && s.at === sc.at ? { out: !!s.out, skin: s.skin || "", need: s.need || 8, wx: s.wx || "" } : { out: false, skin: "", need: 8, wx: "" };
}
async function setState(patch) {
  const live = await OBR.room.getMetadata();
  const sc = live[SCENE_KEY] || {};
  if (!sc.on || !sc.camp) return;
  await OBR.room.setMetadata({ [CAMPSTATE_KEY]: { ...campStateOf(live), ...patch, at: sc.at } });
}
let drag = null; // { u, el, dx, dy }

// ---------- layout ----------
function measure() {
  const dpr = window.devicePixelRatio || 1;
  W = root.clientWidth; H = root.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + "px"; cv.style.height = H + "px";
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  S = Math.max(0.55, Math.min(1.6, H / 1000));
  if (weather) weather.resize(W, H, S, dpr);
}

const cardHeight = (w, style) => style === "cutouts" ? w * 1.4 : w * 1.37;

// where each card sits on the party bar (so it can glide up from there) and in the ring
function places() {
  const p = partyOf(md);
  const vw = W + 32, vh = H + 32; // the main slice is 32px short of the window
  const L = barLayout(md, vw);
  const here = L.urls.filter((u) => !(p.members[u] || {}).absent);
  const sink = Math.max(0, Math.min(80, p.offset));
  let x = vw / 2 - L.total / 2 + 8;
  const home = {}, spot = {};
  for (const u of L.urls) {
    const w = L.widths[u], h = cardHeight(w, p.style);
    home[u] = { x: x + w / 2, y: vh + sink - h / 2, w, h };
    x += w + L.gap;
  }
  const saved = ((md[SCENE_KEY] || {}).campPos) || {};
  const n = here.length;
  const rx = W * 0.34, ry = H * 0.3;
  here.forEach((u, i) => {
    const w = L.widths[u], h = cardHeight(w, p.style);
    const a = -Math.PI / 2 + (i / Math.max(1, n)) * Math.PI * 2; // evenly round the ring, starting at the top
    const s = saved[u];
    spot[u] = s ? { x: s[0] * W, y: s[1] * H, w, h } : { x: W / 2 + rx * Math.cos(a), y: H * 0.5 + ry * Math.sin(a), w, h };
  });
  return { home, spot, here, style: p.style };
}

function put(el, pos) { el.style.left = (pos.x - pos.w / 2) + "px"; el.style.top = (pos.y - pos.h / 2) + "px"; }

function cardHtml(u, m, style) {
  const src = directLink(m.portrait) || u;
  const subIcon = m.cls && m.sub ? SUBCLASS_ICONS[`${m.cls}/${m.sub}`] : null;
  const icon = subIcon || (m.cls && CLASS_ICONS[m.cls]) ? `<div class="badge"><svg viewBox="0 0 512 512">${subIcon || CLASS_ICONS[m.cls]}</svg></div>` : "";
  return `<div class="frame"><div class="art" style="background-image:url('${esc(src)}')"></div><img class="cut" src="${esc(src)}" alt="" draggable="false">${icon}</div>
    <div class="name">${esc(m.name || "Hero")}</div><div class="player">${esc(m.pname || "")}</div>`;
}

function buildCards(glide) {
  const p = partyOf(md);
  const { home, spot, here, style } = places();
  document.body.classList.toggle("cutouts", style === "cutouts");
  const want = new Set(here);
  for (const [u, s] of seats) if (!want.has(u)) { s.el.remove(); seats.delete(u); }
  for (const u of here) {
    const m = p.members[u] || {};
    let s = seats.get(u);
    if (!s) {
      const el = document.createElement("div");
      el.className = "seat still";
      el.dataset.url = u;
      el.innerHTML = `<div class="card"></div>`;
      ring.appendChild(el);
      s = { el, card: el.firstChild, html: "" };
      seats.set(u, s);
      if (glide && home[u]) { put(el, home[u]); el.style.opacity = "0"; } else put(el, spot[u]);
    }
    const html = cardHtml(u, m, style);
    if (s.html !== html) { s.card.innerHTML = html; s.html = html; }
    const w = (spot[u] || home[u]).w;
    s.card.style.setProperty("--w", `${w}px`);
    const fr = (m.frame && m.frame[style]) || {};
    s.card.style.setProperty("--fx", String(Number(fr.x) || 0));
    s.card.style.setProperty("--fy", String(Number(fr.y) || 0));
    s.card.style.setProperty("--fz", String(Number(fr.z) || 1));
    s.pid = m.pid || ""; s.home = home[u]; s.spot = spot[u];
    s.el.classList.toggle("movable", me.role === "GM");
  }
  // let the browser draw where they start, then glide them into place
  requestAnimationFrame(() => requestAnimationFrame(() => {
    let i = 0;
    for (const [u, s] of seats) {
      if (drag && drag.u === u) continue;
      const fresh = s.el.classList.contains("still");
      s.el.style.transitionDelay = fresh && glide ? `${i++ * 90}ms` : "0ms";
      s.el.classList.remove("still");
      s.el.style.opacity = "";
      put(s.el, s.spot);
    }
  }));
}

function goHome() {
  let i = 0;
  for (const s of seats.values()) {
    s.el.classList.remove("dragging");
    s.el.style.transitionDelay = `${i++ * 70}ms`;
    if (s.home) put(s.el, s.home);
    s.el.style.opacity = "0";
  }
}

// ---------- the GM moves cards around ----------
function onDown(e) {
  if (me.role !== "GM" || picking) return;
  const el = e.target.closest(".seat");
  if (!el) return;
  e.preventDefault();
  const r = el.getBoundingClientRect();
  drag = { u: el.dataset.url, el, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
  el.classList.add("dragging");
  el.setPointerCapture(e.pointerId);
}
function onMove(e) {
  if (!drag) return;
  drag.moved = true;
  drag.el.style.left = (e.clientX - drag.dx) + "px";
  drag.el.style.top = (e.clientY - drag.dy) + "px";
}
async function onUp() {
  if (!drag) return;
  const d = drag; drag = null;
  d.el.classList.remove("dragging");
  if (!d.moved) return;
  const r = d.el.getBoundingClientRect();
  const cxp = Math.max(0, Math.min(1, (r.left + r.width / 2) / W)), cyp = Math.max(0, Math.min(1, (r.top + r.height / 2) / H));
  const live = (await OBR.room.getMetadata())[SCENE_KEY] || {};
  if (!live.on || !live.camp) return;
  await OBR.room.setMetadata({ [SCENE_KEY]: { ...live, campPos: { ...(live.campPos || {}), [d.u]: [Math.round(cxp * 1000) / 1000, Math.round(cyp * 1000) / 1000] } } });
}

// ---------- embers and light ----------
function burst(n, wide = 0.6) {
  for (let i = 0; i < n; i++) {
    embers.push({ x: W / 2 + rand(-W * wide / 2, W * wide / 2), y: H + rand(0, 40), vx: rand(-25, 25) * S, vy: -rand(120, 260) * S, life: rand(2.4, 4.8), age: rand(0, 0.3), size: rand(1.6, 3.4) * S, sway: rand(0, 6.28) });
  }
}

function burstAt(x, y, n, spread = 30) {
  for (let i = 0; i < n; i++) {
    embers.push({ x: x + rand(-spread, spread), y: y + rand(-6, 6), vx: rand(-30, 30) * S, vy: -rand(60, 170) * S, life: rand(1.2, 2.6), age: 0, size: rand(1.2, 2.6) * S, sway: rand(0, 6.28) });
  }
}
function puff(n) {
  for (let i = 0; i < n; i++) {
    smoke.push({ x: W / 2 + rand(-W * 0.12, W * 0.12), y: H + rand(0, 60), vx: rand(-14, 14) * S, vy: -rand(40, 90) * S, life: rand(3.5, 6), age: rand(0, 0.6), size: rand(90, 170) * S });
  }
}

function step(dt, now) {
  if (fire.until && now > fire.until) { fire.until = 0; fire.target = fire.dawn ? 0.15 : st.out ? 0 : 1; fire.dark = 0; }
  // rain keeps the fire low and hissing; snow and wind take a little off it too
  if (!fire.until && !fire.dawn && !st.out) fire.target = st.wx === "rain" ? 0.7 : st.wx ? 0.9 : 1;
  if (st.wx === "rain" && !st.out && Math.random() < dt * 1.4) smoke.push({ x: W / 2 + rand(-W * 0.1, W * 0.1), y: H + rand(0, 20), vx: rand(-10, 10) * S, vy: -rand(50, 90) * S, life: rand(2, 3.5), age: 0, size: rand(50, 90) * S });
  const want = st.out && !fire.dawn ? 1 : 0;
  outAmt += (want - outAmt) * Math.min(1, dt * (want > outAmt ? 1.6 : 0.9));
  for (const m of smoke) { m.age += dt; m.x += (m.vx + Math.sin(m.age * 0.8) * 10 * S) * dt; m.y += m.vy * dt; }
  for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].age > smoke[i].life) smoke.splice(i, 1);
  for (const a of ash) { a.age += dt; a.vy -= 6 * S * dt; a.x += (a.vx + Math.sin(a.age * 3 + a.sway) * 18 * S) * dt; a.y += a.vy * dt; a.rot += a.vr * dt; }
  for (let i = ash.length - 1; i >= 0; i--) if (ash[i].age > ash[i].life) ash.splice(i, 1);
  flash *= Math.exp(-dt * 5);
  fire.heat += (fire.target - fire.heat) * Math.min(1, dt * (fire.heat < fire.target ? 1.3 : 0.9));
  if (Math.random() < 0.7 * fire.heat * dt) burst(1, 0.5); // a slow trickle while the fire burns
  for (const e of embers) { e.age += dt; e.vy *= 0.995; e.x += (e.vx + Math.sin(e.age * 2.4 + e.sway) * 34 * S) * dt; e.y += e.vy * dt; }
  for (let i = embers.length - 1; i >= 0; i--) if (embers[i].age > embers[i].life || embers[i].y < -20) embers.splice(i, 1);
}

function draw(now) {
  const h = fire.heat;
  cx.clearRect(0, 0, W, H);
  // night: darker edges, darker still when something is out there
  const edge = Math.min(0.9, 0.42 + fire.dark * 0.4 + (1 - Math.min(1, h)) * 0.15);
  const vg = cx.createRadialGradient(W / 2, H * 0.62, Math.min(W, H) * 0.2, W / 2, H * 0.62, Math.max(W, H) * 0.8);
  vg.addColorStop(0, `rgba(0,0,12,${edge * 0.25})`); vg.addColorStop(1, `rgba(0,0,14,${edge})`);
  cx.fillStyle = vg; cx.fillRect(0, 0, W, H);
  if (fire.dawn) {
    const dg = cx.createLinearGradient(0, 0, 0, H);
    dg.addColorStop(0, `rgba(255,170,120,${0.35 * fire.dawn})`); dg.addColorStop(0.6, `rgba(255,200,160,${0.18 * fire.dawn})`); dg.addColorStop(1, "rgba(0,0,0,0)");
    cx.fillStyle = dg; cx.fillRect(0, 0, W, H);
  }
  // warm light from below, where the fire would be, flickering with it
  const flick = 0.82 + 0.18 * Math.sin(now / 90) * Math.sin(now / 37);
  cx.globalCompositeOperation = "lighter";
  const gl = cx.createRadialGradient(W / 2, H + 60 * S, 0, W / 2, H + 60 * S, H * 0.75 * Math.min(1.6, 0.6 + 0.4 * h));
  gl.addColorStop(0, `rgba(255,140,50,${0.26 * Math.min(1.6, h) * flick})`); gl.addColorStop(0.55, `rgba(255,100,30,${0.08 * Math.min(1.6, h)})`); gl.addColorStop(1, "rgba(0,0,0,0)");
  cx.fillStyle = gl; cx.fillRect(0, 0, W, H);
  cx.globalCompositeOperation = "source-over";
  // the fire is out: almost black, with a little cold moonlight from above
  if (outAmt > 0.002) {
    cx.fillStyle = `rgba(2,3,10,${0.92 * outAmt})`; cx.fillRect(0, 0, W, H);
    const mg = cx.createRadialGradient(W * 0.5, -H * 0.25, 0, W * 0.5, -H * 0.25, H * 1.15);
    mg.addColorStop(0, `rgba(130,150,210,${0.12 * outAmt})`); mg.addColorStop(1, "rgba(0,0,0,0)");
    cx.fillStyle = mg; cx.fillRect(0, 0, W, H);
    // each strike of the flint lights the ground for a moment, and the tinder starts to glow
    const sm = Math.min(1, struck / Math.max(1, st.need)) * 0.18 + flash * 0.4;
    if (sm > 0.003) {
      const fg = cx.createRadialGradient(W / 2, H + 20 * S, 0, W / 2, H + 20 * S, H * 0.55);
      fg.addColorStop(0, `rgba(255,150,60,${sm * outAmt})`); fg.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = fg; cx.fillRect(0, 0, W, H);
    }
  }
  for (const a of ash) {
    const t = a.age / a.life;
    cx.save(); cx.translate(a.x, a.y); cx.rotate(a.rot);
    cx.globalAlpha = (1 - t) * 0.8;
    cx.fillStyle = a.hot && t < 0.35 ? "rgb(150,60,20)" : "rgb(38,32,30)";
    cx.fillRect(-a.size / 2, -a.size * 0.3, a.size, a.size * 0.6);
    cx.restore();
  }
  cx.globalAlpha = 1;
  for (const m of smoke) {
    const t = m.age / m.life;
    cx.globalAlpha = Math.max(0, Math.min(1, t * 4)) * (1 - t) * 0.5;
    const s = m.size * (0.6 + t);
    cx.drawImage(smokeSprite, m.x - s / 2, m.y - s / 2, s, s);
  }
  cx.globalAlpha = 1;
  cx.globalCompositeOperation = "lighter";
  for (const e of embers) {
    const t = e.age / e.life;
    cx.globalAlpha = Math.max(0, Math.min(1, (1 - t) * 1.4)) * (0.6 + 0.4 * Math.sin(e.age * 18 + e.sway));
    const s = e.size * 4;
    cx.drawImage(emberSprite, e.x - s / 2, e.y - s / 2, s, s);
  }
  cx.globalAlpha = 1;
  drawEyes(now);
  drawRoasts(now);
  cx.globalCompositeOperation = "source-over";
  // talking cards light up, like on the bar
  const t = Date.now();
  for (const s of seats.values()) {
    const on = s.pid && talking.has(s.pid) && t - talking.get(s.pid) < 2500;
    if (s.card.classList.contains("talk") !== !!on) s.card.classList.toggle("talk", !!on);
  }
}

// two eyes in the treeline: fade in, blink once, fade out
function drawEyes(now) {
  for (let i = eyes.length - 1; i >= 0; i--) {
    const e = eyes[i], t = (now - e.t0) / 1000;
    if (t > 4.2) { eyes.splice(i, 1); continue; }
    const a = t < 0.9 ? t / 0.9 : t > 3.4 ? Math.max(0, 1 - (t - 3.4) / 0.8) : 1;
    const lid = t > 2.0 && t < 2.18 ? 0.12 : 1; // the blink
    for (const dx of [-e.gap / 2, e.gap / 2]) {
      const x = e.x + dx, r = 3.2 * S;
      const g = cx.createRadialGradient(x, e.y, 0, x, e.y, 16 * S);
      g.addColorStop(0, `rgba(230,255,150,${0.5 * a * lid})`); g.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = g; cx.fillRect(x - 16 * S, e.y - 16 * S, 32 * S, 32 * S);
      cx.fillStyle = `rgba(245,255,190,${0.95 * a})`;
      cx.beginPath(); cx.ellipse(x, e.y, r * 1.3, r * lid, 0, 0, Math.PI * 2); cx.fill();
    }
  }
}

function loop() {
  if (!running) return;
  const now = performance.now();
  const dt = Math.min(0.05, (now - (last || now)) / 1000);
  last = now;
  step(dt, now);
  draw(now);
  if (weather) weather.frame(dt, Math.min(1, fire.heat) * (1 - outAmt), outAmt);
  raf = requestAnimationFrame(loop);
}

// ---------- events ----------
function onCamp(d) {
  const now = performance.now();
  if (d.k === "poke") {
    if (st.out) return;
    burst(34);
    fire.heat = Math.min(2.4, fire.heat + 0.5);
    const s = [...seats.values()].find((x) => x.pid && x.pid === d.pid);
    if (s) { s.card.classList.remove("poked"); void s.card.offsetWidth; s.card.classList.add("poked"); }
  } else if (d.k === "flare") {
    fire.heat = 2.4; fire.target = 1; burst(70, 0.9);
  } else if (d.k === "dark") {
    fire.target = 0.3; fire.dark = 1; fire.until = now + 5000;
  } else if (d.k === "dawn") {
    fire.dawn = 0.01; fire.target = 0.15; fire.until = 0;
    const t0 = performance.now();
    const rise = () => { if (!running) return; fire.dawn = Math.min(1, (performance.now() - t0) / 2500); if (fire.dawn < 1) requestAnimationFrame(rise); };
    rise();
    setTimeout(goHome, 900);
    hideSkin();
  } else if (d.k === "eyes") {
    eyes.push({ x: d.x * W, y: d.y * H, gap: 26 * S, t0: now });
  } else if (d.k === "note" && d.text) {
    burnNote(d);
  } else if (d.k === "roast" && d.pid) {
    if (d.s === "on") roasts.set(d.pid, { food: FOODS[d.food] || FOODS[0], target: d.target || 5, t0: now, end: null });
    else {
      const r = roasts.get(d.pid);
      if (r && !r.end) { r.end = { lvl: d.lvl || 0, fire: !!d.fire, at: now }; roastDone(d.pid, r); }
    }
    if (d.pid === me.id) renderCtl();
  } else if (d.k === "strike") {
    if (!st.out) return;
    struck++;
    const p = Math.min(1, struck / Math.max(1, st.need));
    flash = 1;
    burstAt(W / 2 + rand(-40, 40) * S, H - 14 * S, Math.round(6 + p * 18), 18 * S);
    // whoever's strike finally catches the tinder lights the fire for everyone
    if (d.pid === me.id && struck >= st.need) setState({ out: false });
  }
}

const seatOf = (pid) => [...seats.values()].find((x) => x.pid && x.pid === pid);
function glow(s, cls) {
  if (!s) return;
  s.card.classList.remove(cls); void s.card.offsetWidth; s.card.classList.add(cls);
}

// ---------- the fire goes out / comes back ----------
// ---------- roasting ----------
const roastLvl = (r, now) => r.end ? r.end.lvl : (now - r.t0) / 1000 / r.target;
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, k))));
function foodColor(f, lvl) {
  return lvl <= 1 ? mix(f.raw, f.ck, lvl) : mix(f.ck, [24, 17, 13], (lvl - 1) / 0.6);
}
function roastVerdict(r) {
  const l = r.end.lvl;
  if (r.end.fire) return "it caught fire!";
  if (l < 0.5) return "still raw";
  if (l < 0.85) return "a bit underdone";
  if (l <= 1.15) return "just right!";
  if (l <= 1.45) return "a bit overdone";
  return "burnt to a crisp";
}
function roastDone(pid, r) {
  const s = seatOf(pid);
  if (!s || !s.spot) return;
  const el = document.createElement("div");
  const good = !r.end.fire && r.end.lvl >= 0.85 && r.end.lvl <= 1.15;
  el.className = "roastlbl" + (good ? " good" : "");
  el.textContent = `${r.food.n}: ${roastVerdict(r)}`;
  el.style.left = s.spot.x + "px"; el.style.top = (s.spot.y - s.spot.h / 2 - 8) + "px";
  ring.appendChild(el);
  if (good) glow(s, "poked");
  setTimeout(() => el.remove(), 3400);
}
function myRoast() { const r = roasts.get(me.id); return r && !r.end ? r : null; }
function toggleRoast() {
  const r = myRoast();
  if (r) { if (!r.sent) { r.sent = true; send("roast", { s: "off", lvl: roastLvl(r, performance.now()) }); } return; }
  if (st.out || !seatOf(me.id)) return;
  send("roast", { s: "on", food: Math.floor(Math.random() * FOODS.length), target: rand(4, 7) });
}

function drawFood(f, col, x, y, ang) {
  const c = `rgb(${col.join(",")})`, dk = `rgb(${col.map((v) => Math.round(v * 0.7)).join(",")})`;
  cx.save(); cx.translate(x, y); cx.rotate(f.shape === "cap" || f.shape === "round" ? 0 : ang); // mushrooms stay upright
  cx.fillStyle = c; cx.strokeStyle = dk; cx.lineWidth = 1.5 * S;
  const u = S * 1.9;
  cx.beginPath();
  if (f.shape === "long") cx.ellipse(0, 0, 17 * u, 7 * u, 0, 0, Math.PI * 2);
  else if (f.shape === "round") cx.arc(0, 0, 10 * u, 0, Math.PI * 2);
  else if (f.shape === "puff") { cx.roundRect(-14 * u, -7 * u, 12 * u, 14 * u, 3 * u); cx.roundRect(2 * u, -7 * u, 12 * u, 14 * u, 3 * u); }
  else if (f.shape === "cap") { cx.ellipse(0, -2 * u, 13 * u, 9 * u, 0, Math.PI, 0); cx.lineTo(13 * u, -2 * u); cx.closePath(); }
  else if (f.shape === "fish") { cx.ellipse(-3 * u, 0, 15 * u, 7 * u, 0, 0, Math.PI * 2); cx.moveTo(10 * u, 0); cx.lineTo(19 * u, -7 * u); cx.lineTo(19 * u, 7 * u); cx.closePath(); }
  cx.fill(); cx.stroke();
  if (f.shape === "cap") { cx.fillStyle = dk; cx.fillRect(-3 * u, -2 * u, 6 * u, 8 * u); }
  cx.fillStyle = "rgba(255,255,255,.22)"; // a little shine
  cx.beginPath(); cx.ellipse(-4 * u, -3 * u, 4 * u, 1.8 * u, 0, 0, Math.PI * 2); cx.fill();
  cx.restore();
}
function drawRoasts(now) {
  cx.globalCompositeOperation = "source-over";
  for (const [pid, r] of roasts) {
    const s = seatOf(pid);
    const fade = r.end ? 1 - (now - r.end.at) / 1400 : 1;
    if (!s || !s.spot || fade <= 0) { if (fade <= 0 || !s) roasts.delete(pid); continue; }
    let lvl = roastLvl(r, now);
    // only the person roasting decides when it's off; past 1.75 it catches fire
    if (!r.end && !r.sent && pid === me.id && lvl >= 1.75) { r.sent = true; send("roast", { s: "off", lvl, fire: true }); }
    if (!r.end && lvl > 2.6) { r.end = { lvl, fire: true, at: now }; roastDone(pid, r); } // the roaster left: let it burn out
    // the stick points from the card to the fire in the middle of the ring
    const ox = s.spot.x, oy = s.spot.y, dx = W / 2 - ox, dy = H * 0.5 - oy, dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl;
    // start at the edge of the card, so the whole stick and the food sit out in the open
    const a0 = Math.min(s.spot.w / 2 / Math.max(0.01, Math.abs(ux)), s.spot.h / 2 / Math.max(0.01, Math.abs(uy))) - 6 * S, len = 105 * S;
    const x0 = ox + ux * a0, y0 = oy + uy * a0, x1 = x0 + ux * len, y1 = y0 + uy * len;
    cx.globalAlpha = Math.max(0, fade);
    cx.strokeStyle = "#6b4526"; cx.lineWidth = 3 * S; cx.lineCap = "round";
    cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x1 + ux * 8 * S, y1 + uy * 8 * S); cx.stroke();
    const fx = x0 + ux * len * 0.8, fy = y0 + uy * len * 0.8, ang = Math.atan2(uy, ux);
    drawFood(r.food, foodColor(r.food, lvl), fx, fy, ang);
    // overdone: smoke; caught fire: flames
    if (!r.end && lvl > 1.2 && Math.random() < (lvl - 1.1) * 0.5) smoke.push({ x: fx, y: fy, vx: rand(-8, 8) * S, vy: -rand(30, 60) * S, life: rand(1.2, 2), age: 0, size: rand(14, 26) * S });
    if (lvl >= 1.75 || (r.end && r.end.fire)) {
      cx.globalCompositeOperation = "lighter";
      const fl = 0.8 + 0.2 * Math.sin(now / 50);
      const g = cx.createRadialGradient(fx, fy - 6 * S, 0, fx, fy - 6 * S, 24 * S * fl);
      g.addColorStop(0, `rgba(255,230,140,${0.9 * fade})`); g.addColorStop(0.45, `rgba(255,140,40,${0.6 * fade})`); g.addColorStop(1, "rgba(255,80,20,0)");
      cx.fillStyle = g; cx.beginPath(); cx.ellipse(fx, fy - 10 * S, 13 * S * fl, 22 * S * fl, 0, 0, Math.PI * 2); cx.fill();
      if (Math.random() < 0.3) burstAt(fx, fy - 8 * S, 1, 6 * S);
      cx.globalCompositeOperation = "source-over";
    } else if (!r.end && lvl > 0.3 && Math.random() < 0.04) burstAt(fx, fy, 1, 4 * S); // a sizzle now and then
    cx.globalAlpha = 1;
  }
}

function blownOut() {
  const r = myRoast();
  if (r) send("roast", { s: "off", lvl: roastLvl(r, performance.now()) });
  struck = 0;
  fire.target = 0; fire.until = 0; fire.dark = 0;
  fire.heat = Math.min(fire.heat, 0.5);
  puff(16);
}
function relit() {
  struck = 0;
  fire.heat = 0.08; fire.target = 1; fire.until = 0;
  burstAt(W / 2, H - 10, 26, W * 0.08);
}

// ---------- burn a note ----------
// The note is drawn on a canvas. When it catches, a burn front spreads from one spot on its bottom edge,
// ragged with noise: scorched brown ahead of it, a glowing line of embers, a thin black char, then nothing.
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => vnoise(x, y) * 0.5 + vnoise(x * 2.1, y * 2.1) * 0.27 + vnoise(x * 4.3, y * 4.3) * 0.15 + vnoise(x * 8.7, y * 8.7) * 0.08;

function wrapText(c, text, max) {
  const words = text.split(/\s+/), lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (c.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function makePaper(text) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pad = 16;
  const pw = Math.round(Math.max(200, Math.min(280, W * 0.18)));
  const fs = Math.round(pw * 0.115);
  const m = document.createElement("canvas").getContext("2d");
  m.font = `600 ${fs}px Caveat, cursive`;
  const lines = wrapText(m, text, pw - 40);
  const lh = fs * 1.08;
  const ph = Math.round(Math.max(pw * 0.5, lines.length * lh + 44));
  const cw = pw + pad * 2, ch = ph + pad * 2;
  const c = document.createElement("canvas");
  c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr);
  c.style.width = cw + "px"; c.style.height = ch + "px";
  const x = c.getContext("2d");
  x.scale(dpr, dpr);
  // a sheet with slightly ragged edges
  x.beginPath();
  const j = () => rand(-1.4, 1.4);
  for (let i = 0; i <= pw; i += 9) x.lineTo(pad + i, pad + j());
  for (let i = 0; i <= ph; i += 9) x.lineTo(pad + pw + j(), pad + i);
  for (let i = pw; i >= 0; i -= 9) x.lineTo(pad + i, pad + ph + j());
  for (let i = ph; i >= 0; i -= 9) x.lineTo(pad + j(), pad + i);
  x.closePath();
  const g = x.createRadialGradient(pad + pw * 0.5, pad + ph * 0.42, pw * 0.1, pad + pw * 0.5, pad + ph * 0.5, pw * 0.75);
  g.addColorStop(0, "#f1e5c8"); g.addColorStop(0.7, "#e4d2a8"); g.addColorStop(1, "#c9ad78");
  x.fillStyle = g; x.fill();
  x.save(); x.clip();
  for (let i = 0; i < 4; i++) { // a few faint stains
    const sx = pad + rand(0, pw), sy = pad + rand(0, ph), sr = rand(10, 30);
    const sg = x.createRadialGradient(sx, sy, 0, sx, sy, sr);
    sg.addColorStop(0, "rgba(150,110,60,.10)"); sg.addColorStop(1, "rgba(150,110,60,0)");
    x.fillStyle = sg; x.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  }
  x.restore();
  x.fillStyle = "#3a2612"; x.font = m.font; x.textAlign = "center"; x.textBaseline = "middle";
  const top = pad + ph / 2 - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => x.fillText(l, pad + pw / 2, top + i * lh));
  return { c, x, dpr, cw, ch, pad, pw, ph };
}

function burnPaper(P, el, dur, done) {
  const { c, dpr, pad, pw, ph } = P;
  const w = c.width, h = c.height, n = w * h;
  const base = P.x.getImageData(0, 0, w, h);
  const field = new Float32Array(n), wob = new Float32Array(n);
  // where it catches: somewhere along the bottom edge
  const ix = (pad + pw * rand(0.2, 0.8)) * dpr, iy = (pad + ph) * dpr;
  const sc = 1 / (38 * dpr), seed = rand(0, 100);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx;
    if (!base.data[i * 4 + 3]) continue;
    const d = Math.hypot(xx - ix, (y - iy) * 1.25);
    const f = d + (fbm(xx * sc + seed, y * sc) - 0.5) * 150 * dpr;
    field[i] = f; wob[i] = vnoise(xx * sc * 3 + seed, y * sc * 3);
    if (f < lo) lo = f; if (f > hi) hi = f;
  }
  for (let i = 0; i < n; i++) field[i] = (field[i] - lo) / (hi - lo);
  const out = new ImageData(w, h), glowD = new ImageData(w, h);
  const bc = document.createElement("canvas"); bc.width = w; bc.height = h;
  const gc = document.createElement("canvas"); gc.width = w; gc.height = h;
  const bx = bc.getContext("2d"), gx = gc.getContext("2d"), vx = c.getContext("2d");
  const B = base.data, O = out.data, G = glowD.data;
  const t0 = performance.now();
  const frame = () => {
    if (!c.isConnected || !running) { done(); return; }
    const k = Math.min(1, (performance.now() - t0) / dur);
    const t = Math.pow(k, 1.25) * 1.16 - 0.06; // slow to catch, then it takes off
    const tm = performance.now() / 1000;
    const hot = [];
    for (let i = 0; i < n; i++) {
      const p = i * 4, a = B[p + 3];
      G[p + 3] = 0;
      if (!a) { O[p + 3] = 0; continue; }
      const d = field[i] - t;
      if (d < -0.06) { O[p + 3] = 0; continue; }
      if (d < -0.022) { // char, crumbling away
        const q = (d + 0.06) / 0.038;
        O[p] = 26; O[p + 1] = 19; O[p + 2] = 15; O[p + 3] = a * q * q;
        continue;
      }
      if (d < 0.004) { // the glowing edge
        const q = (d + 0.022) / 0.026;
        const fl = 0.7 + 0.3 * Math.sin(tm * 14 + wob[i] * 30);
        const r = (110 + 145 * q) * fl, gg = (25 + 175 * q * q) * fl, b = (5 + 70 * q * q * q) * fl;
        O[p] = r; O[p + 1] = gg; O[p + 2] = b; O[p + 3] = a;
        G[p] = r; G[p + 1] = gg * 0.8; G[p + 2] = b * 0.5; G[p + 3] = 255 * fl;
        if (hot.length < 6 && Math.random() < 0.0015) hot.push(i);
        continue;
      }
      if (d < 0.1) { // scorched brown ahead of the flame
        const q = Math.pow(1 - d / 0.1, 1.6);
        O[p] = B[p] + (55 - B[p]) * q; O[p + 1] = B[p + 1] + (28 - B[p + 1]) * q; O[p + 2] = B[p + 2] + (10 - B[p + 2]) * q; O[p + 3] = a;
        continue;
      }
      O[p] = B[p]; O[p + 1] = B[p + 1]; O[p + 2] = B[p + 2]; O[p + 3] = a;
    }
    bx.putImageData(out, 0, 0); gx.putImageData(glowD, 0, 0);
    vx.setTransform(1, 0, 0, 1, 0, 0);
    vx.clearRect(0, 0, w, h);
    vx.drawImage(bc, 0, 0);
    vx.globalCompositeOperation = "lighter";
    vx.filter = `blur(${5 * dpr}px)`; vx.drawImage(gc, 0, 0); vx.drawImage(gc, 0, 0);
    vx.filter = "none"; vx.globalCompositeOperation = "source-over";
    // sparks and flakes off the burning edge, in screen space
    if (hot.length) {
      const r = c.getBoundingClientRect(), rr = root.getBoundingClientRect();
      const ang = (Number(el.dataset.tilt) || 0) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
      const cxp = r.left - rr.left + r.width / 2, cyp = r.top - rr.top + r.height / 2;
      for (const i of hot) {
        const lx = (i % w) / dpr - P.cw / 2, ly = Math.floor(i / w) / dpr - P.ch / 2;
        const sx = cxp + lx * ca - ly * sa, sy = cyp + lx * sa + ly * ca;
        if (Math.random() < 0.6) burstAt(sx, sy, 1, 2);
        else ash.push({ x: sx, y: sy, vx: rand(-15, 15) * S, vy: -rand(20, 60) * S, rot: rand(0, 6.28), vr: rand(-3, 3), size: rand(3, 7) * S, age: 0, life: rand(1.8, 3.2), sway: rand(0, 6.28), hot: Math.random() < 0.5 });
      }
    }
    if (k < 1) requestAnimationFrame(frame); else done();
  };
  requestAnimationFrame(frame);
}

async function burnNote(d) {
  const s = seatOf(d.pid);
  glow(s, "poked");
  try { await Promise.race([document.fonts.load("600 30px Caveat"), new Promise((r) => setTimeout(r, 1200))]); } catch (_) {}
  if (!running) return;
  const from = s && s.spot ? { x: s.spot.x, y: s.spot.y } : { x: W / 2, y: H * 0.35 };
  const to = { x: W / 2 + rand(-50, 50), y: H * 0.5 }; // the middle of the ring
  const tilt = rand(-7, 7);
  const P = makePaper(d.text);
  const el = document.createElement("div");
  el.className = "paper";
  el.dataset.tilt = String(tilt);
  el.appendChild(P.c);
  el.style.left = to.x + "px"; el.style.top = to.y + "px";
  notesEl.appendChild(el);
  const base = "translate(-50%,-50%)";
  el.animate([
    { transform: `translate(${from.x - to.x}px,${from.y - to.y}px) ${base} scale(.35) rotate(${-tilt * 3}deg)`, opacity: 0 },
    { offset: 0.2, opacity: 1 },
    { transform: `${base} scale(1) rotate(${tilt}deg)`, opacity: 1 },
  ], { duration: 1500, easing: "cubic-bezier(.25,.75,.3,1)", fill: "forwards" });
  // time to read it, then it catches and burns away, drifting up a little on the heat
  setTimeout(() => {
    if (!el.isConnected) return;
    const dur = 4400;
    fire.heat = Math.min(2.4, fire.heat + 0.35);
    P.c.animate([{ transform: "none" }, { transform: `translateY(${-26 * S}px) scale(.97)` }], { duration: dur, easing: "ease-in", fill: "forwards" });
    burnPaper(P, el, dur, () => el.remove());
  }, 1500 + 2800);
}

// ---------- the waterskin ----------
function holder() {
  if (st.skin && seats.has(st.skin)) return st.skin;
  return seats.keys().next().value || "";
}
function canPass() {
  if (me.role === "GM") return true;
  const s = seats.get(holder());
  return !!(s && s.pid && s.pid === me.id);
}
function placeSkin(hop) {
  if (!skinEl) return;
  const u = holder(), s = seats.get(u);
  if (!s || !s.spot) { skinEl.style.opacity = "0"; return; }
  const sz = Math.round(46 * Math.max(0.8, S));
  skinEl.style.width = skinEl.style.height = sz + "px";
  skinEl.style.left = (s.spot.x + s.spot.w * 0.34) + "px";
  skinEl.style.top = (s.spot.y + s.spot.h * 0.36) + "px";
  skinEl.style.opacity = "1";
  skinEl.classList.toggle("mine", canPass());
  if (hop) skinEl.animate([{ transform: "translate(-50%,-50%)" }, { transform: "translate(-50%,-50%) translateY(-90px) rotate(-25deg) scale(1.15)", offset: 0.45 }, { transform: "translate(-50%,-50%)" }], { duration: 1300, easing: "ease-in-out" });
}
function hideSkin() { if (skinEl) skinEl.style.opacity = "0"; }
function setPicking(v) {
  picking = v && canPass();
  root.classList.toggle("picking", picking);
  if (hintEl) hintEl.classList.toggle("in", picking);
  for (const [u, s] of seats) s.el.classList.toggle("self", picking && u === holder());
  renderCtl();
}
function passTo(u) {
  setPicking(false);
  if (!u || u === holder()) return;
  setState({ skin: u });
}
let toastT = 0;
function toast(text) {
  if (!toastEl) return;
  toastEl.textContent = text;
  toastEl.classList.add("in");
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove("in"), 3200);
}

// the shared state changed (or just arrived)
function applyState(first) {
  const s = campStateOf(md);
  const prevHolder = holder();
  if (!first && s.out !== st.out) { st.out = s.out; if (s.out) blownOut(); else relit(); }
  st = s;
  if (first) { outAmt = st.out ? 1 : 0; if (st.out) { fire.heat = 0; fire.target = 0; } }
  root.classList.toggle("out", st.out);
  if (weather) weather.set(st.wx);
  const now = holder();
  const moved = !first && prevHolder && now !== prevHolder;
  placeSkin(moved);
  if (moved) {
    const p = partyOf(md).members;
    const a = (p[prevHolder] || {}).name || "Someone", b = (p[now] || {}).name || "someone";
    toast(`${a} passes the waterskin to ${b}.`);
    glow(seats.get(now), "handed");
  }
  if (picking && !canPass()) setPicking(false);
  renderCtl();
}

function send(k, extra) { OBR.broadcast.sendMessage(CAMP_CH, { k, pid: me.id, at: Date.now(), ...extra }, { destination: "ALL" }).catch(() => {}); }

function poke() {
  const now = Date.now();
  if (now - lastPoke < 1200) return;
  lastPoke = now;
  send("poke");
  renderCtl();
}

function renderCtl() {
  if (!acts) return;
  const gm = me.role === "GM";
  const fireBtns = st.out
    ? `<button class="poke" data-c="light" title="Strike the flint and bring the fire back for everyone">🔥 Strike the flint</button>`
    : `<button class="poke" data-c="poke" title="Poke the fire with a stick">🪵 Poke the fire</button><button data-c="blow" title="Blow the fire out: the camp goes dark for everyone until someone lights it again">💨 Blow it out</button>`
      + (seatOf(me.id) ? (myRoast() ? `<button class="on" data-c="roast" title="Take it off the fire before it burns">🍽 Take it off</button>` : `<button data-c="roast" title="Put something on a stick over the fire. Take it off when it looks right, before it burns.">🍖 Roast something</button>`) : "");
  const skin = canPass() ? `<button class="skinbtn${picking ? " on" : ""}" data-c="skin" title="Pass the waterskin to someone">${picking ? "✖ Keep it" : "💧 Pass the waterskin"}</button>` : "";
  acts.innerHTML = `${fireBtns}<button class="${noteOpen ? "on" : ""}" data-c="note" title="Write something and toss it in the fire. Everyone reads it as it burns.">📜 Burn a note</button>${skin}
    ${gm ? `<div class="lev">${st.out ? "" : `<button data-c="dark" title="The fire gutters and the dark closes in">🌑 Something in the dark</button><button data-c="flare" title="The fire roars up">🔥 Flare</button>`}<button data-c="eyes" title="Two eyes blink in the treeline, then they're gone">👀 Eyes in the dark</button><div class="wxrow">${[["rain", "🌧 Rain"], ["snow", "❄ Snow"], ["sand", "🌪 Sand"], ["", "☀ Clear"]].map(([w, l]) => `<button class="${st.wx === w ? "on" : ""}" data-c="wx" data-w="${w}" title="${w ? "Change the weather over the camp" : "Clear skies"}">${l}</button>`).join("")}</div><button class="dawn" data-c="dawn" title="Morning comes: the camp fades back to the map">🌅 Dawn</button></div>` : ""}`;
}

function openNote(v) {
  noteOpen = v;
  noteForm.hidden = !v;
  if (v) { const i = noteForm.querySelector("input"); i.value = ""; setTimeout(() => i.focus(), 0); }
  renderCtl();
}
function tossNote() {
  const text = noteForm.querySelector("input").value.trim().slice(0, 80);
  if (!text) return;
  const now = Date.now();
  if (now - lastNote < 5000) return;
  lastNote = now;
  send("note", { text });
  openNote(false);
}
function sendEyes() {
  // the dark edges of the screen, clear of the cards and the buttons
  const left = Math.random() < 0.5;
  send("eyes", { x: left ? rand(0.03, 0.12) : rand(0.88, 0.96), y: left ? rand(0.12, 0.4) : rand(0.5, 0.72) });
}

// ---------- start / stop ----------
export async function startCamp(container, roomMd) {
  if (running) { md = roomMd; buildCards(false); return; }
  running = true;
  md = roomMd;
  me = { id: await OBR.player.getId(), role: await OBR.player.getRole() };
  root = container;
  root.innerHTML = `<canvas class="fire"></canvas><div class="ring"></div><canvas class="wx"></canvas><div class="notes"></div><div class="skin">${SKIN_SVG}</div>
    <div class="pickhint">Who gets the waterskin? Click their card.</div><div class="toast"></div>
    <div class="ctl"><div class="acts"></div><form class="notef" hidden><input maxlength="80" placeholder="Write it, then toss it in" autocomplete="off"><button type="submit">Toss it in</button></form></div>`;
  root.classList.add("on");
  cv = root.querySelector("canvas.fire"); cx = cv.getContext("2d");
  weather = createWeather(root.querySelector("canvas.wx"));
  ring = root.querySelector(".ring"); ctl = root.querySelector(".ctl");
  acts = ctl.querySelector(".acts"); noteForm = ctl.querySelector(".notef");
  notesEl = root.querySelector(".notes"); skinEl = root.querySelector(".skin");
  hintEl = root.querySelector(".pickhint"); toastEl = root.querySelector(".toast");
  picking = false; noteOpen = false; smoke.length = 0; eyes.length = 0; ash.length = 0; struck = 0; flash = 0; roasts.clear();
  noteForm.addEventListener("submit", (e) => { e.preventDefault(); tossNote(); });
  noteForm.addEventListener("keydown", (e) => { if (e.key === "Escape") openNote(false); });
  if (!emberSprite) {
    emberSprite = document.createElement("canvas"); emberSprite.width = emberSprite.height = 64;
    const x = emberSprite.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,220,150,1)"); gr.addColorStop(0.3, "rgba(255,150,50,.7)"); gr.addColorStop(1, "rgba(255,90,20,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  }
  if (!smokeSprite) {
    smokeSprite = document.createElement("canvas"); smokeSprite.width = smokeSprite.height = 64;
    const x = smokeSprite.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(150,150,160,.55)"); gr.addColorStop(1, "rgba(120,120,130,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  }
  measure();
  Object.assign(fire, { heat: 0.2, target: 1, dark: 0, dawn: 0, until: 0 });
  embers.length = 0;
  st = { out: false, skin: "" };
  buildCards(true);
  applyState(true);
  ring.addEventListener("pointerdown", onDown);
  ring.addEventListener("pointermove", onMove);
  ring.addEventListener("pointerup", onUp);
  ring.addEventListener("pointercancel", onUp);
  if (!root.dataset.hooked) root.addEventListener("click", onClick);
  root.dataset.hooked = "1";
  last = 0;
  raf = requestAnimationFrame(loop);
}

function onClick(e) {
  if (!running) return;
  if (picking) {
    const seat = e.target.closest(".seat");
    if (seat) { passTo(seat.dataset.url); return; }
  }
  if (e.target.closest(".skin")) { if (canPass()) setPicking(!picking); return; }
  const b = e.target.closest("[data-c]");
  if (!b) return;
  const c = b.dataset.c;
  const now = Date.now();
  if (c === "poke") poke();
  else if (c === "blow") {
    if (now - lastBlow < 2500) return;
    lastBlow = now;
    setState({ out: true, need: 6 + Math.floor(Math.random() * 5) }); // the flint takes 6 to 10 strikes to catch
  }
  else if (c === "light") {
    if (now - lastStrike < 280) return;
    lastStrike = now;
    send("strike");
  }
  else if (c === "note") openNote(!noteOpen);
  else if (c === "roast") toggleRoast();
  else if (c === "skin") setPicking(!picking);
  else if (me.role === "GM" && c === "eyes") sendEyes();
  else if (me.role === "GM" && c === "wx") setState({ wx: b.dataset.w || "" });
  else if (me.role === "GM" && (c === "dark" || c === "flare" || c === "dawn")) send(c);
}

export function updateCamp(roomMd) { if (!running) return; md = roomMd; buildCards(false); applyState(false); }

export function stopCamp() {
  if (!running) return;
  running = false;
  cancelAnimationFrame(raf);
  seats.clear();
  drag = null;
  picking = false; noteOpen = false; eyes.length = 0; smoke.length = 0;
  acts = noteForm = notesEl = skinEl = hintEl = toastEl = null;
  weather = null;
  if (root) { root.innerHTML = ""; root.classList.remove("on"); }
  document.body.classList.remove("cutouts");
}

let hooked = false;
export function hookCamp() {
  if (hooked) return;
  hooked = true;
  OBR.broadcast.onMessage(CAMP_CH, (e) => { if (running) onCamp(e.data || {}); });
  OBR.broadcast.onMessage(TALK_CH, (e) => { const { pid, on } = e.data || {}; if (!pid) return; if (on) talking.set(pid, Date.now()); else talking.delete(pid); });
  window.addEventListener("resize", () => { if (running) { measure(); buildCards(false); placeSkin(false); } });
  window.addEventListener("keydown", (e) => { if (running && e.key === "Escape" && picking) setPicking(false); });
}
