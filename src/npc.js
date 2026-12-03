// Who walks in? The GM writes each place's mix of ancestries once ("Human 55, Dwarf 20, Rare 5"),
// then rolls it whenever an unplanned NPC shows up. "Rare" rolls again on the rare table.
// Kept in the GM's browser (like scene presets); the bird and the Scene tab both read it. Nothing is broadcast.
import { ID } from "./common.js";
import { die } from "./dice.js";
import { nameFor } from "./names.js";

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
// Sparks (after Mythic Bastionland): two words, one from each column, read together and filled in by the GM.
// "Painted" + "teeth", "Gravelly" + "whispered". 40 x 40 = 1,600 pairs each.
const LOOK_A = ["Crooked", "Scarred", "Painted", "Missing", "Gleaming", "Patched", "Tattooed", "Burnt", "Braided", "Huge",
  "Tiny", "Filthy", "Jewelled", "Twitching", "Ink-stained", "Bandaged", "Pierced", "Faded", "Spotless", "Sunburnt",
  "Moss-flecked", "Ash-grey", "Gold-capped", "Salt-crusted", "Bone-white", "Blood-red", "Thorn-scratched", "Rust-stained", "Feathered", "Silvered",
  "Cracked", "Hollow", "Knotted", "Freckled", "Weathered", "Waxen", "Soot-black", "Copper", "Stitched", "Mismatched"];
const LOOK_B = ["nose", "hands", "teeth", "eyes", "ears", "hair", "boots", "hat", "coat", "fingers",
  "neck", "eyebrows", "smile", "belt", "cloak", "gloves", "lips", "chin", "knuckles", "apron",
  "shoulders", "beard", "scalp", "wrists", "cheeks", "forehead", "pipe", "staff", "satchel", "buttons",
  "sleeves", "collar", "earrings", "rings", "scarf", "sandals", "walking stick", "hood", "sash", "palms"];
const VOICE_A = ["Gravelly", "Nasal", "Breathy", "Booming", "Squeaky", "Raspy", "Husky", "Reedy", "Hoarse", "Honeyed",
  "Wheezy", "Crisp", "Rumbling", "Shrill", "Velvety", "Croaking", "Lisping", "Whistling", "Mumbled", "Bright",
  "Silken", "Brassy", "Cracked", "Smoky", "Soft", "Thunderous", "Tinny", "Throaty", "Lilting", "Grating",
  "Muffled", "Sweet", "Wet", "Dry", "Droning", "Piping", "Trembling", "Purring", "Hollow", "Loud"];
const VOICE_B = ["rushed", "halting", "sing-song", "whispered", "formal", "lazy", "theatrical", "clipped", "rambling", "sharp",
  "gentle", "bored", "eager", "suspicious", "cheerful", "mournful", "pompous", "nervous", "blunt", "dreamy",
  "sly", "weary", "giddy", "solemn", "flirtatious", "grumbling", "preachy", "fawning", "curt", "wistful",
  "secretive", "boastful", "kindly", "distracted", "bitter", "playful", "careful", "haughty", "frantic", "sleepy"];
const HABITS = ["ends everything like a question", "calls everyone \"friend\"", "laughs at their own jokes", "stutters when nervous",
  "repeats your last few words", "swears creatively", "sighs before answering", "never uses names", "talks about themselves in the third person",
  "trails off mid-sentence", "loves a long word they use wrong", "hums between sentences", "clicks their tongue a lot",
  "cracks their knuckles", "never meets your eyes", "stares a moment too long", "touches your arm when they talk", "quotes their mother",
  "counts on their fingers", "answers a question with a question", "keeps glancing at the door", "whistles through their teeth",
  "talks to their pet instead of you", "interrupts", "agrees with everything", "gets your name wrong every time", "chews on a pipe or a straw",
  "snorts when they laugh", "slaps the table to make a point", "always mentions the weather", "haggles over everything",
  "brags about a cousin", "speaks very slowly to strangers", "goes quiet when a guard walks by", "finishes your sentences",
  "says \"as they say\" before made-up sayings", "keeps apologising", "taps the table in a rhythm", "has an opinion on everything",
  "won't stop eating while they talk",
  "sniffs everything you hand them", "speaks in proverbs", "has a name for each of their tools", "keeps score of every favour",
  "asks where you're from", "laughs at the wrong moments", "warns you about curses", "won't sit with their back to a door",
  "corrects how you talk", "gives you a nickname at once", "spits before making a promise", "sings under their breath",
  "talks with their hands", "keeps polishing something", "tells you last night's dream", "asks for news from the road",
  "swears by a saint nobody has heard of", "has gossip on everyone", "stops to listen to birds", "always about to sneeze"];
const ACCENTS = ["a Scottish burr", "an Irish lilt", "a Cockney twang", "a posh, clipped accent", "a West Country drawl",
  "a French accent", "a German accent", "a Russian accent", "an Italian accent", "a Spanish accent", "a Southern drawl",
  "an Australian twang", "a Scandinavian sing-song", "a Welsh lilt", "a Yorkshire accent", "a New York accent", "a Dutch accent",
  "a Texan drawl", "a Geordie accent", "a Greek accent", "a Polish accent", "a Portuguese accent", "a South African accent", "a Boston accent",
  "a Scouse accent", "a Brummie accent", "a Cajun drawl", "a Minnesota accent", "a Hungarian accent", "a Turkish accent",
  "a Czech accent", "a Lithuanian accent"];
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
  res.look = `${pick(AGES)}, ${pick(BUILDS)}. ${pick(LOOK_A)} ${pick(LOOK_B)}.`;
  const v = `${pick(VOICE_A)}, ${pick(VOICE_B)}. ${pick(HABITS).replace(/^./, (c) => c.toUpperCase())}`;
  res.voice = die(2) === 1 ? `${v}. ${pick(ACCENTS).replace(/^./, (c) => c.toUpperCase())}.` : `${v}.`;
  res.npcName = nameFor(res.name);
  return res;
}
// how the roll went, in one short line: "d100: 97 Rare · d20: 13 Something strange · Crystalborn"
export function rollTrail(res) {
  const t = [`d${res.main.size}: ${res.main.n} ${res.main.name}`];
  if (res.rare) t.push(`d${res.rare.size}: ${res.rare.n} ${res.rare.name}`);
  if (res.strange) t.push(res.strange);
  return t.join(" · ");
}
