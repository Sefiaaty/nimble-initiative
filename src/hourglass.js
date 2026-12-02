// The GM's hourglass: shown to everyone at the top of the screen while it runs. The sand drains from the top
// bulb through the neck into a growing heap below; there are no numbers for the players, only the sand.
// When it runs out the glass shakes and glows red. The GM sees the time left and controls on hover.
import OBR from "@owlbear-rodeo/sdk";
import { TIMER_KEY, timerOf, timerLeft } from "./common.js";

const cv = document.getElementById("glass");
const cx = cv.getContext("2d");
const labelEl = document.getElementById("label");
const leftEl = document.getElementById("left");
const wrap = document.getElementById("wrap");
let me = { role: "PLAYER" };
let tm = timerOf({});
let seenId = "";

// ---- shape (css px) ----
const CW = 110, CH = 190, X0 = CW / 2;
const TOP = 24, BOT = 166, MID = (TOP + BOT) / 2, HH = (BOT - TOP) / 2;
const NECK = 2.6, R = 33, CAP = 23;
function radius(y) {
  const u = Math.min(1, Math.abs(y - MID) / HH);
  if (u < 0.62) { const s = u / 0.62; return NECK + (R - NECK) * (1 - Math.pow(1 - s, 2.4)); }
  const k = (u - 0.62) / 0.38;
  return R - (R - CAP) * k * k;
}
// sand volume per row (the bulb is round, so it goes with the radius squared)
const rows = [];
for (let y = TOP; y <= BOT; y++) rows.push(radius(y) ** 2);
const vol = (a, b) => { let v = 0; for (let y = Math.ceil(a); y <= Math.floor(b); y++) v += rows[y - TOP]; return v; };
const FULL = vol(TOP + HH * 0.2, MID); // all the sand fills the top bulb up to here
// the row where sand of volume v reaches, filling the top bulb from the neck up / the bottom bulb from the floor up
function topLevel(v) { let acc = 0; for (let y = MID; y >= TOP; y--) { acc += rows[y - TOP]; if (acc >= v) return y; } return TOP; }
function botLevel(v) { let acc = 0; for (let y = BOT; y >= MID; y--) { acc += rows[y - TOP]; if (acc >= v) return y; } return MID; }

let grain = null, dpr = 1;
function setup() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = CW * dpr; cv.height = CH * dpr; cv.style.width = CW + "px"; cv.style.height = CH + "px";
  // a speckled sand texture
  grain = document.createElement("canvas"); grain.width = grain.height = 48;
  const g = grain.getContext("2d");
  for (let i = 0; i < 700; i++) {
    const l = Math.random();
    g.fillStyle = l < 0.5 ? `rgba(90,55,20,${0.25 + Math.random() * 0.3})` : `rgba(255,236,190,${0.2 + Math.random() * 0.35})`;
    g.fillRect(Math.random() * 48, Math.random() * 48, 1, 1);
  }
}

function bulbPath(x, half) { // the outline of one bulb (half: "top" | "bot" | "all")
  x.beginPath();
  const a = half === "bot" ? MID : TOP, b = half === "top" ? MID : BOT;
  for (let y = a; y <= b; y++) x.lineTo(X0 - radius(y), y);
  for (let y = b; y >= a; y--) x.lineTo(X0 + radius(y), y);
  x.closePath();
}
function sandFill(x) {
  const g = x.createLinearGradient(0, TOP, 0, BOT);
  g.addColorStop(0, "#e8c27c"); g.addColorStop(1, "#c08a45");
  x.fillStyle = g; x.fill();
  x.save(); x.clip();
  x.globalAlpha = 0.6; x.fillStyle = x.createPattern(grain, "repeat"); x.fillRect(0, 0, CW, CH);
  x.restore();
}
function wood(x, x0, y0, w, h, r) {
  const g = x.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, "#7a4a28"); g.addColorStop(0.5, "#4f2d17"); g.addColorStop(1, "#2e190c");
  x.fillStyle = g;
  x.beginPath(); x.roundRect(x0, y0, w, h, r); x.fill();
  x.strokeStyle = "rgba(214,170,90,.75)"; x.lineWidth = 1; // brass trim
  x.beginPath(); x.moveTo(x0 + 3, y0 + h / 2); x.lineTo(x0 + w - 3, y0 + h / 2); x.stroke();
}

function draw(now) {
  const x = cx;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, CW, CH);
  const left = timerLeft(tm, Date.now());
  const f = tm.dur > 0 ? Math.max(0, Math.min(1, left / tm.dur)) : 0;
  const running = tm.on && tm.left == null && left > 0;

  // pillars behind the glass
  for (const sx of [-1, 1]) {
    const px = X0 + sx * (R + 9) - 3;
    const g = x.createLinearGradient(px, 0, px + 6, 0);
    g.addColorStop(0, "#3a2010"); g.addColorStop(0.45, "#8a5a32"); g.addColorStop(1, "#2a160a");
    x.fillStyle = g; x.fillRect(px, TOP - 2, 6, BOT - TOP + 4);
    x.beginPath(); x.ellipse(px + 3, MID, 4.5, 7, 0, 0, Math.PI * 2); x.fill(); // a turned bead in the middle
  }

  // the glass, faintly
  bulbPath(x, "all");
  x.fillStyle = "rgba(200,220,255,.07)"; x.fill();

  // sand in the top bulb, dipping in the middle where it drains
  const vTop = FULL * f, vBot = FULL * (1 - f);
  if (vTop > 0.5) {
    const yt = topLevel(vTop);
    const rt = radius(yt);
    const dip = f < 0.999 ? Math.min(9, (MID - yt) * 0.45) : 0;
    x.save(); bulbPath(x, "top"); x.clip();
    x.beginPath();
    x.moveTo(X0 - rt - 1, yt);
    x.quadraticCurveTo(X0, yt + dip * 2, X0 + rt + 1, yt);
    x.lineTo(X0 + R + 2, MID + 1); x.lineTo(X0 - R - 2, MID + 1); x.closePath();
    sandFill(x);
    x.restore();
  }
  // the heap in the bottom bulb, peaked under the stream
  let heapTop = BOT;
  if (vBot > 0.5) {
    const yb = botLevel(vBot);
    const rb = radius(yb);
    const mound = Math.min(11, (BOT - yb) * 0.6 + 2);
    heapTop = yb - mound;
    x.save(); bulbPath(x, "bot"); x.clip();
    x.beginPath();
    x.moveTo(X0 - rb - 2, yb + 1);
    x.quadraticCurveTo(X0 - rb * 0.35, yb - mound * 0.2, X0, yb - mound);
    x.quadraticCurveTo(X0 + rb * 0.35, yb - mound * 0.2, X0 + rb + 2, yb + 1);
    x.lineTo(X0 + R + 2, BOT + 2); x.lineTo(X0 - R - 2, BOT + 2); x.closePath();
    sandFill(x);
    x.restore();
  }
  // the falling stream, with grains catching the light
  if (running && f > 0.001) {
    x.strokeStyle = "rgba(214,168,96,.95)"; x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(X0, MID - 1); x.lineTo(X0, heapTop); x.stroke();
    const t = now / 1000;
    x.fillStyle = "rgba(255,236,190,.9)";
    for (let i = 0; i < 7; i++) {
      const k = (t * 1.7 + i / 7) % 1;
      x.fillRect(X0 - 0.6 + Math.sin(i * 7 + t * 9) * 0.5, MID + k * (heapTop - MID), 1.2, 1.2);
    }
    // a little puff where it lands
    x.fillStyle = "rgba(230,190,120,.5)";
    for (let i = 0; i < 3; i++) x.fillRect(X0 + Math.sin(t * 13 + i * 2) * 3, heapTop - 1 - Math.abs(Math.sin(t * 17 + i)) * 2, 1, 1);
  }

  // glass edge and highlights
  bulbPath(x, "all");
  x.strokeStyle = "rgba(225,238,255,.6)"; x.lineWidth = 1.3; x.stroke();
  x.strokeStyle = "rgba(255,255,255,.45)"; x.lineWidth = 2; x.lineCap = "round";
  for (const [a, b] of [[TOP + 10, MID - 16], [MID + 16, BOT - 10]]) {
    x.beginPath();
    for (let y = a; y <= b; y += 2) x.lineTo(X0 - radius(y) + 5, y);
    x.stroke();
  }
  x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 3;
  for (const [a, b] of [[TOP + 16, MID - 22], [MID + 22, BOT - 16]]) {
    x.beginPath();
    for (let y = a; y <= b; y += 2) x.lineTo(X0 + radius(y) - 6, y);
    x.stroke();
  }

  // the caps
  wood(x, X0 - R - 16, TOP - 14, (R + 16) * 2, 14, 4);
  wood(x, X0 - R - 16, BOT, (R + 16) * 2, 14, 4);

  // the state around it
  const done = tm.on && tm.left == null && left <= 0;
  wrap.classList.toggle("low", running && (left < 10000 || f < 0.12));
  wrap.classList.toggle("done", done);
  wrap.classList.toggle("paused", tm.on && tm.left != null);
  const s = Math.max(0, Math.ceil(left / 1000));
  leftEl.textContent = done ? "Time's up" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${tm.left != null ? " (paused)" : ""}`;
  // the GM clears it a little while after it runs out
  if (done && me.role === "GM" && left < -15000) clearTimer();
}

function loop(now) { draw(now); requestAnimationFrame(loop); }

async function patch(p) {
  const md = await OBR.room.getMetadata();
  const cur = timerOf(md);
  if (!cur.on) return;
  await OBR.room.setMetadata({ [TIMER_KEY]: { ...cur, ...p } });
}
function clearTimer() { tm = { ...tm, on: false }; OBR.room.setMetadata({ [TIMER_KEY]: { on: false } }).catch(() => {}); }

document.getElementById("ctl").addEventListener("click", (e) => {
  const b = e.target.closest("[data-c]");
  if (!b || me.role !== "GM") return;
  const now = Date.now();
  const left = timerLeft(tm, now);
  if (b.dataset.c === "pause") {
    if (tm.left == null) patch({ left: Math.max(0, left) });
    else patch({ left: null, endsAt: now + tm.left });
  } else if (b.dataset.c === "add") {
    const add = 30000;
    if (tm.left != null) patch({ left: tm.left + add, dur: Math.max(tm.dur, tm.left + add) });
    else { const nl = Math.max(0, left) + add; patch({ endsAt: now + nl, dur: Math.max(tm.dur, nl) }); }
  } else if (b.dataset.c === "stop") clearTimer();
});

function apply(md) {
  tm = timerOf(md);
  labelEl.textContent = tm.label || "";
  document.getElementById("pause").textContent = tm.left != null ? "▶" : "⏸";
  // a new hourglass flips over as it starts
  if (tm.on && tm.id && tm.id !== seenId) {
    const fresh = seenId !== "" || Date.now() - (tm.endsAt - tm.dur) < 3000;
    seenId = tm.id;
    if (fresh) { wrap.classList.remove("flip"); void wrap.offsetWidth; wrap.classList.add("flip"); }
  }
}

OBR.onReady(async () => {
  me.role = await OBR.player.getRole();
  document.body.classList.toggle("gm", me.role === "GM");
  OBR.player.onChange((p) => { me.role = p.role; document.body.classList.toggle("gm", me.role === "GM"); });
  setup();
  apply(await OBR.room.getMetadata());
  OBR.room.onMetadataChange(apply);
  requestAnimationFrame(loop);
});
