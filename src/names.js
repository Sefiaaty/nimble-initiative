// A name to fit the ancestry: first names are built from syllables (a start and an end), and some
// ancestries add a family name, a clan, or an epithet. Unknown ancestries get a human-style name.
import { die } from "./dice.js";

const pick = (l) => l[die(l.length) - 1];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const STYLES = {
  human: {
    a: ["Al", "Bran", "Cor", "Da", "El", "Fen", "Gar", "Hal", "Is", "Jo", "Ka", "Le", "Mar", "Ned", "Os", "Per", "Ro", "Sa", "Tam", "Wil", "Ber", "Mi", "Ri", "Ed"],
    b: ["ric", "na", "den", "wyn", "o", "ra", "mund", "a", "ton", "ella", "ric", "ise", "an", "ine", "ard", "ey", "lan", "ia", "rick", "ma"],
    sur: ["Ashby", "Brook", "Carter", "Dunmore", "Fletcher", "Greaves", "Hale", "Ironside", "Kettle", "Lowe", "Marsh", "Oakes", "Penwick",
      "Quill", "Redfern", "Stone", "Thatcher", "Underhill", "Vance", "Wren", "Barrow", "Coldwell", "Fairweather", "Holt"],
    surChance: 3, // out of 4
  },
  dwarf: {
    a: ["Bal", "Brom", "Dur", "Gim", "Har", "Kor", "Mor", "Thar", "Ulf", "Vor", "Dag", "Gru", "Ond", "Rag", "Bur", "Hild", "Ing", "Sig"],
    b: ["din", "rak", "grim", "dek", "nar", "rim", "bek", "gar", "dris", "hild", "una", "ra", "dun", "thor", "li", "grun"],
    sur: (n) => pick(["Iron", "Stone", "Copper", "Deep", "Flint", "Coal", "Granite", "Anvil", "Gold", "Ember", "Silver", "Rune"])
      + pick(["brow", "fist", "beard", "hammer", "delve", "forge", "shield", "helm", "vein", "mantle", "axe", "heart"]),
    surChance: 4,
  },
  elf: {
    a: ["Ae", "Ca", "El", "Fae", "Gal", "Ith", "Lor", "Mae", "Nae", "Sil", "Tha", "Va", "Ya", "Il", "Syl", "Ari", "Eli", "Ny"],
    b: ["rion", "lith", "wen", "dril", "nor", "riel", "las", "thiel", "vane", "ndra", "lis", "mir", "sael", "rin", "eth", "andor"],
    sur: (n) => pick(["Moon", "Star", "Silver", "Dawn", "Leaf", "Mist", "Wind", "Dusk", "Rain", "Sun"])
      + pick(["whisper", "song", "brook", "bough", "shade", "glade", "petal", "light", "fall", "thread"]),
    surChance: 2,
  },
  halfling: {
    a: ["Bil", "Cam", "Dob", "Fil", "Hob", "Lil", "Mer", "Nim", "Pip", "Rosi", "Sam", "Tob", "Wil", "Bel", "Cor", "Dai"],
    b: ["bo", "lie", "my", "ry", "son", "ly", "wise", "pin", "do", "kin", "sy", "nell", "by", "wick", "sa"],
    sur: ["Applebrook", "Bramblefoot", "Cobbletoe", "Dimblewick", "Fernhollow", "Greenbottle", "Honeypot", "Kettleby",
      "Mossburrow", "Puddingstone", "Quickstep", "Thistledown", "Underbank", "Warmhearth", "Butterbun", "Hedgerow"],
    surChance: 4,
  },
  gnome: {
    a: ["Bim", "Fiz", "Glim", "Nack", "Orl", "Pell", "Quib", "Tink", "Wizz", "Zook", "Dob", "Jeb", "Lop", "Nibb", "Sprock", "Twee"],
    b: ["ble", "wick", "o", "zle", "pip", "nock", "erby", "ster", "wit", "kin", "bottom", "a"],
    sur: (n) => `"${pick(["Cog", "Spark", "Fuse", "Sprocket", "Gadget", "Whistle", "Button", "Widget", "Bellows", "Gizmo", "Thimble", "Fizz"])}"`,
    surChance: 2,
  },
  dragonborn: {
    a: ["Ar", "Bal", "Dra", "Ghe", "Kri", "Med", "Nad", "Rha", "Sor", "Tor", "Vrax", "Zor", "Kav", "Ix", "Thar"],
    b: ["ash", "rix", "ven", "thar", "khan", "zith", "nor", "gax", "osh", "ruun", "dra", "ix"],
    sur: (n) => `of Clan ${pick(["Ashmaw", "Kethrax", "Scaleborn", "Vorundar", "Embercoil", "Thrazzik", "Goldspire", "Hruuk"])}`,
    surChance: 3,
  },
  kobold: {
    a: ["Snik", "Tak", "Mik", "Vex", "Kip", "Zik", "Rik", "Pok", "Dex", "Yip", "Krik", "Nib", "Tix", "Skrit"],
    b: ["", "", "ka", "ki", "o", "yik", "zz", "et"],
    sur: (n) => `the ${pick(["Trapper", "Digger", "Shiny", "Quick", "Clever", "Lucky", "Small", "Sneaky", "Egg-keeper", "Loud"])}`,
    surChance: 2,
  },
  goblin: {
    a: ["Grub", "Snag", "Nix", "Blik", "Zog", "Rat", "Gnash", "Skab", "Mog", "Wort", "Pug", "Klax", "Drib", "Fitch"],
    b: ["", "", "gle", "nik", "bit", "ik", "sy", "o"],
    sur: (n) => `${pick(["Boils", "Two-Teeth", "Muckfoot", "Ear-biter", "Pockets", "Stinky", "Half-Ear", "Lucky", "Sly", "Nose"])}`,
    surChance: 2,
  },
  fiendkin: {
    a: ["Az", "Bel", "Ca", "Dam", "Ez", "Ka", "Lil", "Mal", "Nem", "Ra", "Sar", "Vel", "Xa", "Zeph"],
    b: ["rael", "eth", "ira", "kai", "ith", "ora", "zar", "phine", "ael", "ex", "ysse", "ion"],
    sur: ["Hope", "Sorrow", "Patience", "Ember", "Ash", "Mercy", "Tempest", "Doubt", "Ruin", "Reverie", "Grace", "Torment"],
    surOnly: 3, // out of 10: a virtue name instead of a given one
  },
  orc: {
    a: ["Brak", "Dur", "Ghor", "Hruk", "Kar", "Mog", "Rhog", "Shag", "Thok", "Ugr", "Vorg", "Yag", "Grisha", "Oza", "Baga"],
    b: ["", "ash", "gul", "nak", "uk", "ra", "dush", "ga", "oth", "a"],
    sur: (n) => `${pick(["Skullsplitter", "Bonejaw", "Ironhide", "the Quiet", "Tusk", "Bloodaxe", "Ashfist", "Wolfbane", "the Patient", "Stormcaller"])}`,
    surChance: 3,
  },
  bunbun: {
    a: ["Clo", "Thi", "Dai", "Pip", "Bun", "Hop", "Fluf", "Ber", "Clov", "Mos", "Nib", "Wil"],
    b: ["ver", "stle", "sy", "kin", "ny", "per", "fy", "ry", "ble", "lo"],
    sur: (n) => `${pick(["Longears", "Softpaw", "Quickhop", "Burrowdeep", "Snowtail", "Meadowfoot", "Twitchnose", "Carrotcap"])}`,
    surChance: 3,
  },
  birdfolk: {
    a: ["Kree", "Tsik", "Wee", "Kaw", "Chir", "Pree", "Hoo", "Tuu", "Kik"],
    b: ["", "-ree", "-tik", "lo", "rip", "-ah", "wit"],
    sur: (n) => `${pick(["Who-Sings-at-Dawn", "Sharp-Eye", "Grey-Wing", "Rides-the-Storm", "Little-Song", "First-Feather", "High-Nest", "Quiet-Flight"])}`,
    surChance: 2,
  },
  ratfolk: {
    a: ["Skit", "Nib", "Squee", "Rattle", "Whisk", "Gnaw", "Tittle", "Scrap", "Pell", "Snip"],
    b: ["", "", "er", "ly", "ick", "y", "wick"],
    sur: (n) => `${pick(["Sewerson", "Crumbs", "Tailtwist", "Gutterkin", "Cheesewise", "Whiskers", "Patchcoat", "Rafters"])}`,
    surChance: 3,
  },
  stoatling: {
    a: ["Fen", "Ash", "Bri", "Ermi", "Kes", "Sab", "Tam", "Wis", "Ros", "Mar"],
    b: ["nick", "lin", "a", "ric", "trel", "elle", "by", "tin", "wen"],
    sur: (n) => `${pick(["of the Brambles", "Whitecoat", "Quickfang", "Hedgeborn", "Sharpwhisker", "of the Long Grass", "Swiftbrook"])}`,
    surChance: 3,
  },
  turtle: {
    a: ["Oom", "Bol", "Gra", "Mo", "Tor", "Una", "Shel", "Pum", "Ka", "Lum"],
    b: ["a-uum", "dor", "nith", "olo", "toh", "ba", "mmon", "wa", "ruu"],
    sur: (n) => `${pick(["Who-Waits-by-the-River", "Moss-on-Shell", "Slow-Tide", "Old-as-Hills", "Patient-Stone", "Under-the-Bank", "Long-Remembering"])}`,
    surChance: 2,
  },
  beastfolk: {
    a: ["Bra", "Gor", "Hro", "Kal", "Mor", "Tau", "Ur", "Vor", "Ash", "Dhu"],
    b: ["nn", "dax", "gar", "ra", "thun", "ok", "mar", "rus", "va"],
    sur: (n) => `${pick(["Hornbreaker", "Mazeborn", "of the Herd", "Longstride", "Ironhoof", "Bellow", "Stampede", "Wildmane"])}`,
    surChance: 3,
  },
  celestial: {
    a: ["Ae", "Ser", "Lu", "Ori", "Sol", "Ce", "Ura", "Theo", "Ira", "El"],
    b: ["riel", "aphine", "mina", "on", "ace", "lestine", "ndael", "phiel", "sia", "ias"],
    sur: (n) => `${pick(["of the Third Choir", "Dawnbearer", "the Fallen", "Lightkeeper", "of the High Gate", "Starward"])}`,
    surChance: 2,
  },
  changeling: {
    a: ["Ves", "Mi", "Ash", "Lo", "Sen", "Tav", "Iz", "Qui", "Fen"],
    b: ["", "ra", "et", "n", "is", "o"],
    sur: (n) => `(who goes by ${pick(["Anna", "Tom", "Greta", "Bram", "Lisette", "Old Pell", "Sweet Marrow", "Jack"])} today)`,
    surChance: 3,
  },
  crystalborn: {
    a: ["Qua", "Ame", "Ony", "Bery", "Topa", "Jas", "Opa", "Gar", "Spi", "Cel"],
    b: ["rtz", "thyst", "x", "l", "zine", "per", "line", "net", "nel", "stine"],
    sur: (n) => `${pick(["Facet-of-Seven", "Clearvein", "Deepglow", "Shardsong", "of the Geode", "Prismheart"])}`,
    surChance: 2,
  },
  dryad: {
    a: ["Wil", "Ash", "Fern", "Bri", "Hol", "Mos", "Ro", "Thi", "Lich", "Puff", "Sporo", "Cap"],
    b: ["low", "ling", "a", "ar", "ly", "wen", "en", "stle", "mel", "ball"],
    sur: (n) => `${pick(["of the Old Oak", "Rootsong", "Underleaf", "Mosswhisper", "of the Ring of Caps", "Rainbloom", "Thornhollow"])}`,
    surChance: 2,
  },
  halfgiant: {
    a: ["Bor", "Gru", "Haf", "Jorm", "Kol", "Magn", "Ost", "Thra", "Ulf", "Ygg"],
    b: ["gar", "ni", "dur", "und", "brand", "ild", "rik", "a", "mund"],
    sur: (n) => `${pick(["the Tall", "Hillshoulder", "Treebreaker", "Stonelifter", "the Gentle", "Cloudhead"])}`,
    surChance: 3,
  },
  construct: {
    a: ["Unit", "Model", "Seventh", "Cog", "Ward", "Glob", "Drip", "Burble", "Plink"],
    b: [""],
    sur: (n) => `${pick(["IX", "XII", "of Brass", "Mark Three", "the Patient", "of the Workshop", "Who-Was-Spilled", "Never-Still"])}`,
    surChance: 4,
  },
  planar: {
    a: ["Xi", "Oth", "Ve", "Qa", "Ul", "Zy", "Ess", "Ny", "Aum"],
    b: ["'ra", "'el", "-thul", "n", "'q", "mor", "rr", "'ix"],
    sur: (n) => `${pick(["of Elsewhere", "Who-Is-Not-Here", "of the Seventh Sphere", "Between-Doors", "the Unmoored"])}`,
    surChance: 2,
  },
  wyrdling: {
    a: ["Zib", "Pop", "Wob", "Flick", "Gleep", "Mizz", "Bonk", "Tizz", "Skree"],
    b: ["", "ble", "it", "zle", "o", "y", "erwump"],
    sur: (n) => `${pick(["(or Tuesday)", "the Unlikely", "Sixfingers", "Sometimes-Blue", "Upside", "the Bit Odd"])}`,
    surChance: 3,
  },
  tidewalker: {
    a: ["Cor", "Mar", "Nai", "Pel", "Sel", "Tal", "Wav", "Kai", "Bri", "Ond"],
    b: ["al", "ina", "o", "agos", "ene", "assa", "ine", "u", "ny", "ra"],
    sur: (n) => `${pick(["Saltwater", "Deepcurrent", "Shellsong", "of the Reef", "Foamborn", "Tidecaller", "Kelpwood", "Driftwood"])}`,
    surChance: 3,
  },
};

// which style an ancestry name uses (works with your own spellings too)
function styleFor(ancestry) {
  const a = String(ancestry || "").toLowerCase();
  const keys = [["half-giant", "halfgiant"], ["halfgiant", "halfgiant"], ["dwarf", "dwarf"], ["elf", "elf"], ["halfling", "halfling"],
    ["gnome", "gnome"], ["dragon", "dragonborn"], ["kobold", "kobold"], ["goblin", "goblin"], ["fiend", "fiendkin"], ["tiefling", "fiendkin"],
    ["orc", "orc"], ["bun", "bunbun"], ["bird", "birdfolk"], ["rat", "ratfolk"], ["stoat", "stoatling"], ["turtle", "turtle"], ["stone", "turtle"],
    ["minotaur", "beastfolk"], ["beast", "beastfolk"], ["celestial", "celestial"], ["changeling", "changeling"], ["crystal", "crystalborn"],
    ["dryad", "dryad"], ["shroom", "dryad"], ["ooze", "construct"], ["construct", "construct"], ["planar", "planar"], ["wyrd", "wyrdling"],
    ["tide", "tidewalker"], ["triton", "tidewalker"]];
  for (const [k, s] of keys) if (a.includes(k)) return STYLES[s];
  return STYLES.human;
}

export function nameFor(ancestry) {
  const st = styleFor(ancestry);
  const a = pick(st.a), b = pick(st.b);
  // smooth the join: no "ii" or "aa" where the syllables meet, and never three of a letter in a row
  const joined = /[aeiou]$/i.test(a) && b && a.slice(-1).toLowerCase() === b[0].toLowerCase() ? a + b.slice(1) : a + b;
  const given = cap(joined.replace(/(.)\1\1+/gi, "$1$1"));
  if (st.surOnly && die(10) <= st.surOnly) return pick(st.sur);
  if (!st.sur || die(4) > (st.surChance || 0)) return given;
  const sur = typeof st.sur === "function" ? st.sur(given) : pick(st.sur);
  return `${given} ${sur}`;
}
