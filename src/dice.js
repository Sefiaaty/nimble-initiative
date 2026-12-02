// Dice inside the scene and the camp: a fair roller for everyone, with Nimble's attack rules built in.
// Rolls use the browser's secure random numbers. Each roll pops up big in the middle of everyone's screen,
// tumbles and lands, then drops into a small log in the corner. "GM only" rolls show to the GM and the roller.
import OBR from "@owlbear-rodeo/sdk";
import { ID, partyOf } from "./common.js";

export const ROLL_CH = `${ID}/roll`;
const SIZES = [4, 6, 8, 10, 12, 20, 100];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// a fair die: rejection sampling on crypto random numbers, so every face is exactly as likely
export function die(s) {
  const lim = Math.floor(0x100000000 / s) * s, buf = new Uint32Array(1);
  for (;;) { crypto.getRandomValues(buf); if (buf[0] < lim) return (buf[0] % s) + 1; }
}

// "2d6+1d4+3", "d20-1", "1d8 + 2"
export function parse(text) {
  const t = String(text || "").toLowerCase().replace(/\s+/g, "").replace(/d%/g, "d100");
  if (!t || !/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(t)) return null;
  const groups = []; let mod = 0;
  for (const m of t.matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
    if (m[3]) {
      const n = Math.max(1, Math.min(20, Number(m[2] || 1))), s = Number(m[3]);
      if (s < 2 || s > 1000) return null;
      groups.push({ n, s, neg: m[1] === "-" });
    } else if (m[5]) mod += (m[4] === "-" ? -1 : 1) * Number(m[5]);
  }
  return groups.length || mod ? { groups, mod } : null;
}

// Roll it. adv > 0 adds that many dice to the first group and drops the lowest; adv < 0 drops the highest.
// Attack: the first die you keep is the Primary die. A 1 misses; its max crits and explodes (roll again and add).
export function roll(spec, { adv = 0, attack = false } = {}) {
  const groups = spec.groups.map((g, gi) => {
    const extra = gi === 0 ? Math.abs(adv) : 0;
    const dice = Array.from({ length: g.n + extra }, () => ({ v: die(g.s) }));
    if (extra) {
      const order = dice.map((d, i) => i).sort((a, b) => (adv > 0 ? dice[a].v - dice[b].v : dice[b].v - dice[a].v));
      for (const i of order.slice(0, extra)) dice[i].drop = true;
    }
    return { s: g.s, neg: g.neg, dice };
  });
  let miss = false, crit = false;
  if (attack && groups[0]) {
    const g = groups[0], p = g.dice.find((d) => !d.drop);
    if (p) {
      p.primary = true;
      if (p.v === 1) miss = true;
      else if (p.v === g.s) {
        crit = true;
        for (let i = 0; i < 12; i++) { const v = die(g.s); g.dice.push({ v, boom: true }); if (v !== g.s) break; }
      }
    }
  }
  let total = spec.mod;
  for (const g of groups) for (const d of g.dice) if (!d.drop) total += g.neg ? -d.v : d.v;
  return { groups, mod: spec.mod, total: miss ? 0 : total, miss, crit };
}

// ---------- the panel, the big roll in the middle, the log in the corner ----------
let me = { id: "", role: "PLAYER", name: "" };
let md = {};
let root = null;
const ui = { adv: 0, attack: false, secret: false };

function shape(s) { // a rough outline of each die, so a d20 doesn't look like a d6
  const pts = {
    4: "50,6 94,88 6,88", 6: "10,10 90,10 90,90 10,90", 8: "50,4 94,50 50,96 6,50",
    10: "50,4 92,40 50,96 8,40", 12: "50,4 94,36 78,92 22,92 6,36", 20: "50,3 92,27 92,73 50,97 8,73 8,27",
  }[s] || "50,3 92,27 92,73 50,97 8,73 8,27";
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${pts}"/></svg>`;
}
function dieTile(s, d, live) {
  const cls = ["die", `d${s}`, d.drop ? "drop" : "", d.primary ? "primary" : "", d.boom ? "boom" : "", d.primary && d.v === 1 ? "one" : "", (d.primary || d.boom) && d.v === s ? "max" : ""].filter(Boolean).join(" ");
  return `<span class="${cls}" data-s="${s}" data-v="${d.v}">${shape(s)}<b>${live ? "?" : d.v}</b></span>`;
}
function describe(r) {
  const parts = r.groups.map((g) => `${g.neg ? "-" : ""}${g.dice.filter((d) => !d.boom).length - (g.dice.filter((d) => d.drop).length)}d${g.s}`);
  return parts.join("+").replace(/\+-/g, "-") + (r.mod ? (r.mod > 0 ? `+${r.mod}` : `${r.mod}`) : "");
}

function renderPanel() {
  const p = root.querySelector(".dpanel");
  const advTxt = ui.adv > 0 ? `Advantage${ui.adv > 1 ? ` ${ui.adv}` : ""}` : ui.adv < 0 ? `Disadvantage${ui.adv < -1 ? ` ${-ui.adv}` : ""}` : "Normal";
  p.querySelector(".adv span").textContent = advTxt;
  p.querySelector("[data-d=attack]").classList.toggle("on", ui.attack);
  p.querySelector("[data-d=secret]").classList.toggle("on", ui.secret);
}

export function hookDice(el, opts = {}) {
  root = el;
  root.innerHTML = `<button class="dbtn" data-d="open" title="Roll dice (everyone sees it)">🎲</button>
    <div class="dpanel" hidden>
      <div class="dq">${SIZES.map((s) => `<button data-d="add" data-s="${s}" title="Add a d${s}">d${s}</button>`).join("")}</div>
      <form class="drow"><input class="dnot" type="text" maxlength="40" placeholder="2d6+3" autocomplete="off" spellcheck="false"><button type="button" data-d="clear" title="Clear">✕</button></form>
      <div class="drow"><div class="adv"><button data-d="dis" title="Disadvantage">−</button><span>Normal</span><button data-d="adv" title="Advantage">+</button></div>
        <button data-d="attack" title="Nimble attack: the first die is the Primary die. A 1 misses, its max crits and explodes">⚔ Attack</button>
        <button data-d="secret" title="Only the GM (and you) see this roll">🔒 GM only</button></div>
      <button class="dgo" data-d="roll">Roll</button>
    </div>
    <div class="dstage"></div><div class="dlog"></div>`;
  const panel = root.querySelector(".dpanel"), input = root.querySelector(".dnot");
  const doRoll = () => {
    const spec = parse(input.value);
    if (!spec) { input.classList.remove("bad"); void input.offsetWidth; input.classList.add("bad"); return; }
    const r = roll(spec, { adv: ui.adv, attack: ui.attack });
    const msg = { k: "roll", id: `${me.id}-${Date.now()}`, pid: me.id, name: me.name, text: input.value.trim(), secret: ui.secret, attack: ui.attack, adv: ui.adv, ...r };
    OBR.broadcast.sendMessage(ROLL_CH, msg, { destination: "ALL" }).catch(() => {});
    ui.adv = 0; renderPanel();
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-d]");
    if (!b) return;
    const d = b.dataset.d;
    if (d === "open") { panel.hidden = !panel.hidden; if (!panel.hidden) setTimeout(() => input.focus(), 0); return; }
    if (d === "add") { // clicking d6 twice makes 2d6
      const s = b.dataset.s, re = new RegExp(`(^|[+-])(\\d*)d${s}(?!\\d)`);
      const m = input.value.match(re);
      input.value = m ? input.value.replace(re, (_, a, n) => `${a}${(Number(n || 1) + 1)}d${s}`) : (input.value ? input.value + "+" : "") + `1d${s}`;
      input.focus(); return;
    }
    if (d === "clear") { input.value = ""; input.focus(); return; }
    if (d === "adv") ui.adv = Math.min(3, ui.adv + 1);
    if (d === "dis") ui.adv = Math.max(-3, ui.adv - 1);
    if (d === "attack") ui.attack = !ui.attack;
    if (d === "secret") ui.secret = !ui.secret;
    if (d === "roll") { doRoll(); return; }
    renderPanel();
  });
  root.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); doRoll(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") panel.hidden = true; });
  if (opts.md) md = opts.md;
}
export function updateDiceMd(m) { md = m; refreshName(); }

async function refreshName() {
  const hero = Object.values(partyOf(md).members).find((m) => m.pid && m.pid === me.id && m.name);
  me.name = hero ? hero.name : me.role === "GM" ? "GM" : (await OBR.player.getName().catch(() => "")) || "Someone";
}

// a roll arrives: big in the middle, dice tumbling, then settled; later it moves to the log
function showRoll(r) {
  if (!root) return;
  if (r.secret && me.role !== "GM" && r.pid !== me.id) return;
  const stage = root.querySelector(".dstage");
  const card = document.createElement("div");
  card.className = "droll" + (r.crit ? " crit" : "") + (r.miss ? " miss" : "") + (r.secret ? " secret" : "");
  const dice = r.groups.map((g) => g.dice.map((d) => dieTile(g.s, d, true)).join("")).join(`<i class="sep">+</i>`);
  const tag = r.miss ? `<em class="tag miss">Miss</em>` : r.crit ? `<em class="tag crit">Crit!</em>` : "";
  const sub = [r.text || describe(r), r.adv > 0 ? "advantage" : r.adv < 0 ? "disadvantage" : "", r.attack ? "attack" : "", r.secret ? "🔒 GM only" : ""].filter(Boolean).join(" · ");
  card.innerHTML = `<div class="who">${esc(r.name || "Someone")}<span>${esc(sub)}</span></div>
    <div class="dice">${dice}${r.mod ? `<i class="mod">${r.mod > 0 ? "+" : "−"}${Math.abs(r.mod)}</i>` : ""}</div>
    <div class="tot"><b>?</b>${tag}</div>`;
  stage.appendChild(card);
  while (stage.children.length > 3) stage.firstElementChild.remove();
  // tumble: faces flicker, then each die lands one after another
  const tiles = [...card.querySelectorAll(".die")];
  const t0 = performance.now();
  const spin = setInterval(() => {
    const k = performance.now() - t0;
    tiles.forEach((t, i) => {
      if (t.classList.contains("landed")) return;
      if (k > 650 + i * 110) { t.classList.add("landed"); t.querySelector("b").textContent = t.dataset.v; return; }
      t.querySelector("b").textContent = String(1 + Math.floor(Math.random() * Number(t.dataset.s)));
    });
    if (tiles.every((t) => t.classList.contains("landed"))) {
      clearInterval(spin);
      card.querySelector(".tot b").textContent = r.miss ? "0" : String(r.total);
      card.classList.add("done");
    }
  }, 60);
  setTimeout(() => {
    card.classList.add("away");
    setTimeout(() => card.remove(), 500);
    addLog(r);
  }, 4200 + tiles.length * 110);
}
function addLog(r) {
  const log = root && root.querySelector(".dlog");
  if (!log) return;
  const el = document.createElement("div");
  el.className = "dl" + (r.crit ? " crit" : "") + (r.miss ? " miss" : "");
  el.innerHTML = `<b>${esc(r.name || "Someone")}</b> ${esc(r.text || describe(r))} <span>${r.miss ? "Miss" : r.total}${r.crit ? " crit" : ""}${r.secret ? " 🔒" : ""}</span>`;
  log.appendChild(el);
  while (log.children.length > 4) log.firstElementChild.remove();
  setTimeout(() => { el.classList.add("away"); setTimeout(() => el.remove(), 600); }, 45000);
}

export async function startDice() {
  me.id = await OBR.player.getId();
  me.role = await OBR.player.getRole();
  md = await OBR.room.getMetadata();
  await refreshName();
  OBR.player.onChange((p) => { me.role = p.role; refreshName(); });
  OBR.broadcast.onMessage(ROLL_CH, (e) => { const d = e.data || {}; if (d.k === "roll") showRoll(d); });
}
