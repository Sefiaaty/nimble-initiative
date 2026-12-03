// A name to fit the ancestry: first names are built from syllables (a start and an end), and some
// ancestries add a family name, a clan or an epithet. Unknown ancestries get a human-style name.
// Lists are long on purpose, so names rarely repeat across a campaign.
import { die } from "./dice.js";

const pick = (l) => l[die(l.length) - 1];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const W = (s) => s.split("|"); // compact word lists

// sur: a list of family names · join: [first halves, second halves] glued into one word · tpl: a template around a list
const STYLES = {
  human: {
    a: W("Al|Bran|Cor|Da|El|Fen|Gar|Hal|Is|Jo|Ka|Le|Mar|Ned|Os|Per|Ro|Sa|Tam|Wil|Ber|Mi|Ri|Ed|An|Ce|Dor|Em|Gwen|Har|Ja|Lu|Mat|Nor|Oli|Pa|Ros|Ste|Ty|Wal"),
    b: W("ric|na|den|wyn|o|ra|mund|a|ton|ella|ise|an|ine|ard|ey|lan|ia|rick|ma|bert|da|ett|ion|lie|ry|son|tha|ward|vin|nora"),
    sur: W("Ashby|Brook|Carter|Dunmore|Fletcher|Greaves|Hale|Ironside|Kettle|Lowe|Marsh|Oakes|Penwick|Quill|Redfern|Stone|Thatcher|Underhill|Vance|Wren|Barrow|Coldwell|Fairweather|Holt"
      + "|Abbot|Bellamy|Cobb|Dyer|Esterly|Forde|Gage|Harrow|Ivers|Joiner|Knapp|Lark|Miller|Nettle|Orchard|Pike|Rook|Shaw|Tanner|Upton|Vale|Whitlock|Yew|Cross|Hartley|Mercer|Rowe|Sallow|Thorne|Wick"),
    surChance: 3, // out of 4
  },
  dwarf: {
    a: W("Bal|Brom|Dur|Gim|Har|Kor|Mor|Thar|Ulf|Vor|Dag|Gru|Ond|Rag|Bur|Hild|Ing|Sig|Ath|Bof|Dvar|Eld|Frun|Gorm|Hel|Kil|Nor|Ragn|Skal|Torg|Yr|Brun"),
    b: W("din|rak|grim|dek|nar|rim|bek|gar|dris|hild|una|ra|dun|thor|li|grun|bor|dain|gunn|ka|mek|rek|sa|tok|vild|run"),
    join: [W("Iron|Stone|Copper|Deep|Flint|Coal|Granite|Anvil|Gold|Ember|Silver|Rune|Bronze|Slate|Boulder|Cinder|Tin|Mithril|Grey|Black|Hammer|Forge"),
      W("brow|fist|beard|hammer|delve|forge|shield|helm|vein|mantle|axe|heart|bellows|braid|tongs|pick|gut|grip|crown|back|chain|stout")],
    surChance: 4,
  },
  elf: {
    a: W("Ae|Ca|El|Fae|Gal|Ith|Lor|Mae|Nae|Sil|Tha|Va|Ya|Il|Syl|Ari|Eli|Ny|Aer|Cel|Ere|Fi|Ga|Ia|Lia|Me|Nim|Qui|Ri|Sae|Te|Ul|Vae|Zin"),
    b: W("rion|lith|wen|dril|nor|riel|las|thiel|vane|ndra|lis|mir|sael|rin|eth|andor|ael|dhel|iel|lanthe|lor|nae|ndil|rael|sse|thas|vyre|wyn"),
    join: [W("Moon|Star|Silver|Dawn|Leaf|Mist|Wind|Dusk|Rain|Sun|Ever|Night|Willow|Frost|Amber|River|Thorn|Sky|Glimmer|Morning"),
      W("whisper|song|brook|bough|shade|glade|petal|light|fall|thread|wing|bloom|veil|runner|dew|heart|weaver|mere|spire|leaf")],
    surChance: 2,
  },
  halfling: {
    a: W("Bil|Cam|Dob|Fil|Hob|Lil|Mer|Nim|Pip|Rosi|Sam|Tob|Wil|Bel|Cor|Dai|Ad|Bram|Cel|Dud|Em|Fred|Hal|Ivy|Jas|Lob|Mil|Nell|Ol|Pol|Tam|Wen"),
    b: W("bo|lie|my|ry|son|ly|wise|pin|do|kin|sy|nell|by|wick|sa|bert|die|go|ma|ney|o|sie|ton|wyn"),
    join: [W("Apple|Bramble|Cobble|Dimble|Fern|Green|Honey|Kettle|Moss|Pudding|Quick|Thistle|Under|Warm|Butter|Hedge|Barley|Clover|Dumpling|Goodby|Hill|Muffin|Pickle|Tater"),
      W("brook|foot|toe|wick|hollow|bottle|pot|by|burrow|stone|step|down|bank|hearth|bun|row|bottom|cake|field|leaf|gate|well")],
    surChance: 4,
  },
  gnome: {
    a: W("Bim|Fiz|Glim|Nack|Orl|Pell|Quib|Tink|Wizz|Zook|Dob|Jeb|Lop|Nibb|Sprock|Twee|Alb|Bel|Ced|Dimp|Erky|Fen|Gib|Hob|Jinx|Kib|Mup|Nod|Pim|Rix|Tib|Wob"),
    b: W("ble|wick|o|zle|pip|nock|erby|ster|wit|kin|bottom|a|bee|dle|gin|ix|let|mop|nob|perry|sy|tock"),
    tpl: ['"', W("Cog|Spark|Fuse|Sprocket|Gadget|Whistle|Button|Widget|Bellows|Gizmo|Thimble|Fizz|Gear|Bolt|Lens|Spring|Tinder|Bobbin|Ratchet|Doohickey|Quickfix|Kaboom|Smudge|Wobble"), '"'],
    surChance: 2,
  },
  dragonborn: {
    a: W("Ar|Bal|Dra|Ghe|Kri|Med|Nad|Rha|Sor|Tor|Vrax|Zor|Kav|Ix|Thar|Akr|Brex|Dhar|Esh|Har|Jhe|Kor|Mish|Pan|Qar|Shed|Ulk|Vyr|Yrr|Zha"),
    b: W("ash|rix|ven|thar|khan|zith|nor|gax|osh|ruun|dra|ix|ak|esh|inn|jar|kesh|mir|on|rax|sa|tra|ur|zar"),
    tpl: ["of Clan ", W("Ashmaw|Kethrax|Scaleborn|Vorundar|Embercoil|Thrazzik|Goldspire|Hruuk|Brightscale|Dhurrak|Flamecrest|Kepeshk|Myastan|Obsidia|Rhazzir|Sunclaw|Tarrovar|Verthisa|Yarjerit|Zorrathi"), ""],
    surChance: 3,
  },
  kobold: {
    a: W("Snik|Tak|Mik|Vex|Kip|Zik|Rik|Pok|Dex|Yip|Krik|Nib|Tix|Skrit|Bik|Chak|Dib|Fik|Gix|Hik|Jix|Kak|Lik|Pip|Rax|Sik|Tok|Vik|Wik|Zub"),
    b: W("||ka|ki|o|yik|zz|et|ik|ro|sik|tak|i"),
    tpl: ["the ", W("Trapper|Digger|Shiny|Quick|Clever|Lucky|Small|Sneaky|Egg-keeper|Loud|Scale-polisher|Tunnel-mother|Wire-twister|Fire-sniffer|Gem-counter|Drum|Spear|Pebble|Squeaker|Lamp-bearer"), ""],
    surChance: 2,
  },
  goblin: {
    a: W("Grub|Snag|Nix|Blik|Zog|Rat|Gnash|Skab|Mog|Wort|Pug|Klax|Drib|Fitch|Bog|Crug|Dreg|Flem|Gak|Hob|Krug|Lug|Murk|Nub|Rot|Slob|Toad|Ugg|Vile|Yap"),
    b: W("||gle|nik|bit|ik|sy|o|bo|gut|lip|snot|toe|y"),
    tpl: ["", W("Boils|Two-Teeth|Muckfoot|Ear-biter|Pockets|Stinky|Half-Ear|Lucky|Sly|Nose|Knees|Grin|Scabs|Bootlicker|Mudpie|Rattail|Sticky|Squint|Burps|Fingers"), ""],
    surChance: 2,
  },
  fiendkin: {
    a: W("Az|Bel|Ca|Dam|Ez|Ka|Lil|Mal|Nem|Ra|Sar|Vel|Xa|Zeph|Ak|Bar|Cree|Dis|Ery|Ira|Jez|Kal|Mor|Ny|Orl|Ruv|Sev|Ty|Var|Zor"),
    b: W("rael|eth|ira|kai|ith|ora|zar|phine|ael|ex|ysse|ion|aan|bel|ces|dra|is|kas|neth|oth|ria|sha|thra|us"),
    virtues: W("Hope|Sorrow|Patience|Ember|Ash|Mercy|Tempest|Doubt|Ruin|Reverie|Grace|Torment|Faith|Glory|Kindness|Lament|Malice|Nowhere|Quiet|Rapture|Silence|Solace|Temperance|Vigil|Want|Yearning"),
    surOnly: 2, // out of 10: a virtue name instead
  },
  orc: {
    a: W("Brak|Dur|Ghor|Hruk|Kar|Mog|Rhog|Shag|Thok|Ugr|Vorg|Yag|Grisha|Oza|Baga|Arg|Bol|Dhak|Gor|Hag|Kesh|Lur|Mur|Nar|Ruk|Sha|Tug|Urz|Vash|Zug"),
    b: W("|ash|gul|nak|uk|ra|dush|ga|oth|a|ba|dak|ek|gra|hak|ma|osh|rek|tha|um"),
    tpl: ["", W("Skullsplitter|Bonejaw|Ironhide|the Quiet|Tusk|Bloodaxe|Ashfist|Wolfbane|the Patient|Stormcaller|Broadback|Deadeye|Firebrand|Gravedigger|Hollowbelly|Longwalker|Mudfoot|Oathkeeper|Redhand|Snowtooth|the Wise|Thunderhoof|Twice-Born|Warsong"), ""],
    surChance: 3,
  },
  bunbun: {
    a: W("Clo|Thi|Dai|Pip|Bun|Hop|Fluf|Ber|Clov|Mos|Nib|Wil|Ap|Bel|Cin|Dan|Fen|Hon|Ju|Lav|Mar|Pep|Sor|Tans"),
    b: W("ver|stle|sy|kin|ny|per|fy|ry|ble|lo|bell|by|ie|ley|nie|pa|ra|ty"),
    tpl: ["", W("Longears|Softpaw|Quickhop|Burrowdeep|Snowtail|Meadowfoot|Twitchnose|Carrotcap|Cloverheart|Dandelion|Featherfoot|Flopear|Hedgehop|Moonwhisker|Puddlejump|Thumpleg|Velvetnose|Warrenwise"), ""],
    surChance: 3,
  },
  birdfolk: {
    a: W("Kree|Tsik|Wee|Kaw|Chir|Pree|Hoo|Tuu|Kik|Ark|Chee|Fwee|Kraa|Pik|Quor|Ruk|Skaw|Too|Wik|Yoo"),
    b: W("|-ree|-tik|lo|rip|-ah|wit|-kaw|-oo|-chik|lee|rr"),
    tpl: ["", W("Who-Sings-at-Dawn|Sharp-Eye|Grey-Wing|Rides-the-Storm|Little-Song|First-Feather|High-Nest|Quiet-Flight|Broken-Beak|Counts-the-Stars|Dives-Deep|Far-Caller|Fog-Wing|Hollow-Bone|Last-to-Leave|Seed-Finder|Speaks-Twice|Thunder-Hatched|Wind-Reader|Yellow-Crest"), ""],
    surChance: 2,
  },
  ratfolk: {
    a: W("Skit|Nib|Squee|Rattle|Whisk|Gnaw|Tittle|Scrap|Pell|Snip|Burr|Chitter|Dusk|Fidget|Grist|Itch|Morsel|Nettle|Rind|Smudge|Tatter|Wick"),
    b: W("||er|ly|ick|y|wick|kin|let|s|tail"),
    tpl: ["", W("Sewerson|Crumbs|Tailtwist|Gutterkin|Cheesewise|Whiskers|Patchcoat|Rafters|Binfoot|Candlewax|Drainsong|Grainsack|Knotted-Tail|Lantern-Eye|Mousetrap|Ninelives|Oddsocks|Quicknibble|Rustbucket|Tunnels"), ""],
    surChance: 3,
  },
  stoatling: {
    a: W("Fen|Ash|Bri|Ermi|Kes|Sab|Tam|Wis|Ros|Mar|Al|Bel|Cor|Dar|Ell|Fer|Hol|Ivo|Lin|Pell|Sil|Ver"),
    b: W("nick|lin|a|ric|trel|elle|by|tin|wen|ette|ian|mond|o|ra|vere"),
    tpl: ["", W("of the Brambles|Whitecoat|Quickfang|Hedgeborn|Sharpwhisker|of the Long Grass|Swiftbrook|Blacktip|Burnet|Coppercoat|Frostfur|of the Old Wall|Nimblepaw|Ribbonback|Snowmantle|Thornbury"), ""],
    surChance: 3,
  },
  turtle: {
    a: W("Oom|Bol|Gra|Mo|Tor|Una|Shel|Pum|Ka|Lum|Ab|Dun|Gol|Hum|Mur|Nok|Ol|Sum|Tum|Wum"),
    b: W("a-uum|dor|nith|olo|toh|ba|mmon|wa|ruu|bor|go|ma|norr|olm|uun"),
    tpl: ["", W("Who-Waits-by-the-River|Moss-on-Shell|Slow-Tide|Old-as-Hills|Patient-Stone|Under-the-Bank|Long-Remembering|Counts-the-Rings|Deep-Rooted|Hears-the-Rain|Mud-Sleeper|Pebble-Keeper|Seven-Winters|Sun-on-Back|Turns-Slowly|Weathers-All"), ""],
    surChance: 2,
  },
  beastfolk: {
    a: W("Bra|Gor|Hro|Kal|Mor|Tau|Ur|Vor|Ash|Dhu|Ak|Bel|Dro|Gav|Hul|Kro|Ma|Rhu|Sto|Tor|Vel|Zha"),
    b: W("nn|dax|gar|ra|thun|ok|mar|rus|va|bor|dra|gus|ka|mok|nar|tas"),
    tpl: ["", W("Hornbreaker|Mazeborn|of the Herd|Longstride|Ironhoof|Bellow|Stampede|Wildmane|Bramblehide|Bullheart|Darkmane|Fieldwalker|Goldhorn|Hornsong|Muddyhoof|Ringnose|Stonebrow|Thunderhide|Twinhorn|Wanderhoof"), ""],
    surChance: 3,
  },
  celestial: {
    a: W("Ae|Ser|Lu|Ori|Sol|Ce|Ura|Theo|Ira|El|Abi|Cas|Dan|Ezr|Gab|Haz|Is|Jo|Mi|Rapha|Sar|Tha|Uri|Zad"),
    b: W("riel|aphine|mina|on|ace|lestine|ndael|phiel|sia|ias|ael|el|iah|ion|ith|kiel|nael|thiel|uel|yel"),
    tpl: ["", W("of the Third Choir|Dawnbearer|the Fallen|Lightkeeper|of the High Gate|Starward|Brightwing|of the Seventh Bell|Choirborn|Gracefall|of the Silver Stair|Morningsong|of the Last Light|Sunward|the Witness|Vowkeeper"), ""],
    surChance: 2,
  },
  changeling: {
    a: W("Ves|Mi|Ash|Lo|Sen|Tav|Iz|Qui|Fen|Aj|Bex|Cy|Dax|Eko|Jin|Kay|Nox|Pell|Rue|Sy|Vey|Wren|Xan"),
    b: W("|ra|et|n|is|o|a|el|ix|y"),
    tpl: ["(who goes by ", W("Anna|Tom|Greta|Bram|Lisette|Old Pell|Sweet Marrow|Jack|Captain Rell|Granny Bo|Hesper|Little Ned|Madame Orr|Sister Ivy|the Baker|Tobias"), " today)"],
    surChance: 3,
  },
  crystalborn: {
    a: W("Qua|Ame|Ony|Bery|Topa|Jas|Opa|Gar|Spi|Cel|Aga|Cor|Gal|Iol|Kun|Lap|Mal|Peri|Rho|Sard|Tur|Zir"),
    b: W("rtz|thyst|x|l|zine|per|line|net|nel|stine|chite|dite|ena|ite|lite|on|quoise|ys"),
    tpl: ["", W("Facet-of-Seven|Clearvein|Deepglow|Shardsong|of the Geode|Prismheart|Bright-Fracture|Cold-Lattice|Dawnfacet|Echo-Stone|Hollowcore|Lightbender|Many-Sided|Quietshine|Ringing-Edge|Splinterlight"), ""],
    surChance: 2,
  },
  dryad: {
    a: W("Wil|Ash|Fern|Bri|Hol|Mos|Ro|Thi|Lich|Puff|Sporo|Cap|Al|Bir|Cedr|Elm|Gil|Haz|Ivy|Lar|Mor|Ol|Rowa|Tru"),
    b: W("low|ling|a|ar|ly|wen|en|stle|mel|ball|bark|dew|el|fle|ia|ip|n|wort"),
    tpl: ["", W("of the Old Oak|Rootsong|Underleaf|Mosswhisper|of the Ring of Caps|Rainbloom|Thornhollow|Barkskin|Damp-Cellar|Fernshade|Gillcap|Lichenbeard|Mushroom-Ring|of the Still Pond|Sapheart|Sporecloud|Twigfinger|Wildroot"), ""],
    surChance: 2,
  },
  halfgiant: {
    a: W("Bor|Gru|Haf|Jorm|Kol|Magn|Ost|Thra|Ulf|Ygg|Ask|Brag|Dag|Eir|Frey|Gun|Hrot|Ivar|Sten|Tor"),
    b: W("gar|ni|dur|und|brand|ild|rik|a|mund|bjorn|dis|grim|hild|leif|ny|ulf"),
    tpl: ["", W("the Tall|Hillshoulder|Treebreaker|Stonelifter|the Gentle|Cloudhead|Bridgefoot|Doorframe|Earthshaker|Gatepost|Longarm|Mountainback|Oakhand|Roofbrush|Stoops-Low|Wallwalker"), ""],
    surChance: 3,
  },
  construct: {
    a: W("Unit|Model|Seventh|Cog|Ward|Glob|Drip|Burble|Plink|Bellow|Clank|Dollop|Gear|Gloop|Kettle|Pewter|Rivet|Slosh|Tick|Wobble|Anvil|Bolt|Custard|Dredge|Flux|Grease|Hinge|Jelly|Latch|Mortar|Ooze|Pipe|Quiver|Splat|Tallow|Vat"),
    b: [""],
    tpl: ["", W("IX|XII|of Brass|Mark Three|the Patient|of the Workshop|Who-Was-Spilled|Never-Still|Ninety-One|of Copper and Glass|the Unfinished|Bucket-Born|Spare Parts|of the Great Kiln|Who-Hums|Not-a-Puddle|Twenty-Two|of the Cellar|Still-Warm|of Iron and Oil|the Leaking|Who-Was-Left-Behind|of the Alchemist|Oiled-Daily"), ""],
    surChance: 4,
  },
  planar: {
    a: W("Xi|Oth|Ve|Qa|Ul|Zy|Ess|Ny|Aum|Ix|Khe|Mo|Ory|Phae|Thu|Ya"),
    b: W("'ra|'el|-thul|n|'q|mor|rr|'ix|'ath|-ul|eth|'o|ssa|vh"),
    tpl: ["", W("of Elsewhere|Who-Is-Not-Here|of the Seventh Sphere|Between-Doors|the Unmoored|of the Pale Tide|Far-Lost|of No Fixed Place|Mirror-Walker|of the Outer Hall|the Echo|of the Ninth Wind"), ""],
    surChance: 2,
  },
  wyrdling: {
    a: W("Zib|Pop|Wob|Flick|Gleep|Mizz|Bonk|Tizz|Skree|Blip|Doodle|Fizz|Gubbins|Jibber|Kerplunk|Noodle|Plop|Squib|Twiddle|Zap"),
    b: W("|ble|it|zle|o|y|erwump|kins|ly|sy"),
    tpl: ["", W("(or Tuesday)|the Unlikely|Sixfingers|Sometimes-Blue|Upside|the Bit Odd|Backwards|the Fourth|Inside-Out|Maybe|Not-Quite|Probably|the Sideways|Twice|Wrongfoot|Yesterday"), ""],
    surChance: 3,
  },
  tidewalker: {
    a: W("Cor|Mar|Nai|Pel|Sel|Tal|Wav|Kai|Bri|Ond|Ae|Bal|Del|Gal|Ish|Lor|Mer|Nere|Shu|Ula"),
    b: W("al|ina|o|agos|ene|assa|ine|u|ny|ra|ea|is|ith|on|ys|wen"),
    tpl: ["", W("Saltwater|Deepcurrent|Shellsong|of the Reef|Foamborn|Tidecaller|Kelpwood|Driftwood|Brinehand|Coralheart|Gullfriend|Low-Tide|Pearlkeeper|Riptide|Seaglass|Spindrift|Starfish|Wavebreaker"), ""],
    surChance: 3,
  },
};

// which style an ancestry name uses (works with your own spellings too)
const KEYS = [["half-giant", "halfgiant"], ["halfgiant", "halfgiant"], ["dwarf", "dwarf"], ["elf", "elf"], ["halfling", "halfling"],
  ["gnome", "gnome"], ["dragon", "dragonborn"], ["kobold", "kobold"], ["goblin", "goblin"], ["fiend", "fiendkin"], ["tiefling", "fiendkin"],
  ["orc", "orc"], ["bun", "bunbun"], ["bird", "birdfolk"], ["rat", "ratfolk"], ["stoat", "stoatling"], ["turtle", "turtle"], ["stone", "turtle"],
  ["minotaur", "beastfolk"], ["beast", "beastfolk"], ["celestial", "celestial"], ["changeling", "changeling"], ["crystal", "crystalborn"],
  ["dryad", "dryad"], ["shroom", "dryad"], ["ooze", "construct"], ["construct", "construct"], ["planar", "planar"], ["wyrd", "wyrdling"],
  ["tide", "tidewalker"], ["triton", "tidewalker"]];
function styleFor(ancestry) {
  const a = String(ancestry || "").toLowerCase();
  for (const [k, s] of KEYS) if (a.includes(k)) return STYLES[s];
  return STYLES.human;
}

export function nameFor(ancestry) {
  const st = styleFor(ancestry);
  if (st.virtues && die(10) <= st.surOnly) return pick(st.virtues);
  const a = pick(st.a), b = pick(st.b);
  // smooth the join: no "ii" or "aa" where the syllables meet, and never three of a letter in a row
  const joined = /[aeiou]$/i.test(a) && b && a.slice(-1).toLowerCase() === b[0].toLowerCase() ? a + b.slice(1) : a + b;
  const given = cap(joined.replace(/(.)\1\1+/gi, "$1$1"));
  if (die(4) > (st.surChance || 0)) return given;
  if (st.sur) return `${given} ${pick(st.sur)}`;
  if (st.join) return `${given} ${pick(st.join[0])}${pick(st.join[1])}`;
  if (st.tpl) return `${given} ${st.tpl[0]}${pick(st.tpl[1])}${st.tpl[2]}`;
  return given;
}
