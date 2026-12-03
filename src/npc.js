// Who walks in? The GM writes each place's mix of ancestries once ("Human 55, Dwarf 20, Rare 5"),
// then rolls it whenever an unplanned NPC shows up. "Rare" rolls again on the rare table.
// Kept in the GM's browser (like scene presets); the bird and the Scene tab both read it. Nothing is broadcast.
import { ID } from "./common.js";
import { die } from "./dice.js";

export const PLACES_KEY = `${ID}/npc-places`;  // [{ id, name, spread }]
export const RARE_KEY = `${ID}/npc-rare`;      // the rare table, same format
export const LASTPLACE_KEY = `${ID}/npc-last`; // the place the bird rolled for last

// Nimble Core 3.3 ancestries (pages 23 to 26), plus the table's Tidewalkers
export const ANCESTRIES = ["Human", "Dwarf", "Elf", "Halfling", "Gnome",
  "Dragonborn", "Kobold", "Goblin", "Fiendkin", "Orc", "Bunbun",
  "Birdfolk", "Celestial", "Changeling", "Crystalborn", "Dryad/Shroomling", "Half-Giant", "Minotaur/Beastfolk",
  "Oozeling/Construct", "Planarbeing", "Ratfolk", "Stoatling", "Turtle/Stonefolk", "Wyrdling", "Tidewalker"];
const STRANGE = ["Celestial", "Crystalborn", "Dryad/Shroomling", "Half-Giant", "Oozeling/Construct", "Planarbeing", "Wyrdling"];
export const DEFAULT_RARE = "Orc 3, Goblin 3, Kobold 2, Dragonborn 2, Fiendkin 2, Bunbun 1, Birdfolk 1, Ratfolk 1, Stoatling 1, Turtle/Stonefolk 1, Minotaur/Beastfolk 1, Changeling 1, Something strange 1";

const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (_) { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
export function loadPlaces() { try { const l = JSON.parse(get(PLACES_KEY, "[]")); return Array.isArray(l) ? l : []; } catch (_) { return []; } }
export const savePlaces = (l) => set(PLACES_KEY, JSON.stringify(l));
export const loadRare = () => get(RARE_KEY, DEFAULT_RARE);
export const saveRare = (t) => set(RARE_KEY, t);
export const lastPlace = () => get(LASTPLACE_KEY, "");
export const setLastPlace = (id) => set(LASTPLACE_KEY, id);

// "Human 55, Dwarf 20%, Elf: 5" (commas or new lines) -> [{ name, w }]
export function parseSpread(text) {
  const rows = [];
  for (const part of String(text || "").split(/[,;\n]+/)) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(.*?)[\s:=]*(\d+(?:\.\d+)?)\s*%?$/);
    const name = (m ? m[1] : p).replace(/[\s:=-]+$/, "").trim();
    const w = m ? Number(m[2]) : 1;
    if (name && w > 0) rows.push({ name, w });
  }
  return rows;
}
const isRare = (n) => /^(rare|someone rare|others?)$/i.test(n);
const isStrange = (n) => /strange/i.test(n);

// the die to roll and each row's range on it (decimals are scaled up so every row stays a whole range)
export function ranges(rows) {
  const k = rows.some((r) => !Number.isInteger(r.w)) ? 10 : 1;
  let at = 0;
  const out = rows.map((r) => { const lo = at + 1; at += Math.round(r.w * k); return { name: r.name, lo, hi: at }; }).filter((r) => r.hi >= r.lo);
  return { size: at, rows: out };
}
export function rangeText(rows) {
  const { size, rows: rs } = ranges(rows);
  if (!size) return "";
  const pad = (n) => (size === 100 ? (n === 100 ? "00" : String(n).padStart(2, "0")) : String(n));
  return `d${size}: ` + rs.map((r) => `${r.lo === r.hi ? pad(r.lo) : `${pad(r.lo)}–${pad(r.hi)}`} ${r.name}`).join(" · ");
}
function rollRows(rows) {
  const { size, rows: rs } = ranges(rows);
  if (!size) return null;
  const n = die(size);
  return { n, size, name: rs.find((r) => n >= r.lo && n <= r.hi).name };
}

// a quick look, so the NPC is easy to picture
const AGES = ["Young", "Young", "Adult", "Adult", "Adult", "Middle-aged", "Middle-aged", "Old", "Old", "Very old"];
const BUILDS = ["short", "tall", "stocky", "thin", "heavyset", "wiry", "broad-shouldered", "slight"];
const DETAILS = ["a crooked nose", "ink-stained fingers", "a scar across one cheek", "a missing tooth", "bright, nervous eyes",
  "a loud laugh", "smells of woodsmoke", "far too much jewellery", "a slight limp", "patched, well-loved clothes",
  "a hood always up", "tattooed hands", "freckles everywhere", "a voice like gravel", "always chewing something",
  "a sleeping pet tucked in their coat", "spotless, expensive boots", "hums while they talk", "a burn mark on one hand",
  "an eyepatch", "an unblinking stare", "fidgets with a coin", "flour on their apron", "muddy to the knees",
  "a fresh black eye", "brightly dyed hair", "speaks very softly", "a missing finger", "braids threaded with beads",
  "a wide, easy smile", "squints at everything", "a fine hat, badly dented", "chipped, painted nails", "a nervous laugh",
  "rings on every finger", "sunburnt and peeling", "a clerk's neat collar", "a fishing hook stuck in their sleeve",
  "a prayer charm they keep touching", "soot on their face"];
// and how they sound: a voice, a habit, and about half the time an accent to lean on
const VOICES = ["gravelly", "nasal", "breathy", "booming", "squeaky", "raspy", "sing-song", "flat and bored", "deep and slow",
  "high and quick", "warm and husky", "thin and reedy", "hoarse", "honey-smooth", "wheezy", "crisp and clipped"];
const HABITS = ["talks too fast", "takes long pauses", "ends everything like a question", "far too formal", "calls everyone \"friend\"",
  "half whispers", "laughs at their own jokes", "stutters when nervous", "drops the ends of words", "repeats your last few words",
  "swears creatively", "sighs before answering", "never uses names", "talks about themselves in the third person",
  "trails off mid-sentence", "loves a long word they use wrong", "hums between sentences", "clicks their tongue a lot"];
const ACCENTS = ["a Scottish burr", "an Irish lilt", "a Cockney twang", "a posh, clipped accent", "a West Country farmer's drawl",
  "a French accent", "a German accent", "a Russian accent", "an Italian accent", "a Spanish accent", "a Southern drawl",
  "an Australian twang", "a Scandinavian sing-song", "a Welsh lilt", "a Yorkshire accent", "a New York accent", "a Dutch accent"];
const pick = (l) => l[die(l.length) - 1];

export function rollPlace(place, rareText = loadRare()) {
  const main = rollRows(parseSpread(place && place.spread));
  if (!main) return null;
  const res = { main, name: main.name };
  if (isRare(main.name)) {
    const rare = rollRows(parseSpread(rareText).filter((r) => !isRare(r.name)));
    if (rare) { res.rare = rare; res.name = rare.name; }
  }
  if (isStrange(res.name)) { res.strange = pick(STRANGE); res.name = res.strange; }
  res.look = `${pick(AGES)}, ${pick(BUILDS)}, ${pick(DETAILS)}.`;
  const v = `${pick(VOICES)} voice, ${pick(HABITS)}`;
  res.voice = (die(2) === 1 ? `${v}, ${pick(ACCENTS)}` : v).replace(/^./, (c) => c.toUpperCase()) + ".";
  return res;
}
// how the roll went, in one short line: "d100: 97 Rare · d20: 13 Something strange · Crystalborn"
export function rollTrail(res) {
  const t = [`d${res.main.size}: ${res.main.n} ${res.main.name}`];
  if (res.rare) t.push(`d${res.rare.size}: ${res.rare.n} ${res.rare.name}`);
  if (res.strange) t.push(res.strange);
  return t.join(" · ");
}
