// ===== editors/weapon.js · Weapon Creator (seit v0.22) =====
// Waffen aus einem gemalten Seitenprofil: Typ und Epoche wählen, Form in Farbklassen malen, Stil und Farben einstellen, in X/Y/Z strecken, als GLB exportieren.
// Erste Ausbaustufe: Schusswaffen (Pistole, Taser, Scharfschützengewehr, LMG, MP, Sturmgewehr, Raketenwerfer, Minigun).
// Das Malen übernimmt weapon/paint.js (Mal-Fläche neben der 3D-Ansicht), den Bau weapon/gen.js, die Raster-Formate weapon/mask.js.
import { L2, registerEditor, hex2lin, clamp } from "ac/core.js";
import { templateText } from "ac/weapon/mask.js";
import { createPainter } from "ac/weapon/paint.js";
import { generate } from "ac/weapon/gen.js";

const G = {
  type: { id: "type", tab: "type", l: L2("Waffentyp und Epoche", "Weapon type and epoch") },
  style: { id: "style", tab: "type", l: L2("Style", "Style") },
  size: { id: "size", tab: "form", l: L2("Größe, Strecken und Detail", "Size, stretch and detail") },
  body: { id: "body", tab: "form", l: L2("Körper-Look", "Body look") },
  barrel: { id: "barrel", tab: "gen", l: L2("Lauf und Mündung", "Barrel and muzzle") },
  mag: { id: "mag", tab: "gen", l: L2("Magazin und Griff", "Magazine and grip") },
  det: { id: "det", tab: "gen", l: L2("Anbauteile", "Attachments") },
  pal: { id: "pal", tab: "look", l: L2("Farbpalette", "Colour palette") },
  s0: { id: "s0", tab: "look", l: L2("Farbe 1 · Hauptfarbe", "Colour 1 · main colour") },
  s1: { id: "s1", tab: "look", l: L2("Farbe 2 · Zweitfarbe", "Colour 2 · second colour"), closed: true },
  s2: { id: "s2", tab: "look", l: L2("Farbe 3 · Akzent", "Colour 3 · accent"), closed: true },
  s3: { id: "s3", tab: "look", l: L2("Farbe 4 · Metall und Details", "Colour 4 · metal and details"), closed: true },
  s4: { id: "s4", tab: "look", l: L2("Farbe 5 · Linsen und Leuchten", "Colour 5 · lenses and glow"), closed: true },
  wear: { id: "wear", tab: "look", l: L2("Abnutzung", "Wear") }
};
const R = (k, g, de, en, min, max, step, def, u, show) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "", show: show });
const S = (k, g, de, en, def, opts, show) => ({ k: k, g: g, type: "select", l: L2(de, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })), show: show });
const B = (k, g, de, en, def, show) => ({ k: k, g: g, type: "bool", l: L2(de, en), def: def, show: show });
const C = (k, g, de, en, def, show) => ({ k: k, g: g, type: "color", l: L2(de, en), def: def, show: show });
const A = (k, g, de, en) => ({ k: k, g: g, type: "action", l: L2(de, en), def: null });

const TYPES = [["pistol", "Pistole", "Pistol"], ["taser", "Taser", "Taser"], ["smg", "MP (Maschinenpistole)", "SMG (submachine gun)"], ["ar", "Sturmgewehr (AR)", "Assault rifle (AR)"], ["sniper", "Scharfschützengewehr", "Sniper rifle"], ["lmg", "LMG (leichtes Maschinengewehr)", "LMG (light machine gun)"], ["rocket", "Raketenwerfer", "Rocket launcher"], ["minigun", "Minigun", "Minigun"]];
const TPL = {}; TYPES.forEach((q) => { TPL[q[0]] = templateText(q[0]); });
/* Werte je Waffentyp (gelten, wenn die Form noch eine unveränderte Vorlage ist oder per Knopf geladen wird) */
const TYPE_DEF = {
  pistol: { bodyW: 3, gripW: 3.2, caliber: 9, shots: 15, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "none", ribs: 0, rails: false, trigger: true, guard: true, optic: "auto", irons: true, bipod: "none", bolt: false, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true },
  taser: { bodyW: 4.4, gripW: 3.6, caliber: 9, shots: 1, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "none", ribs: 0, rails: false, trigger: true, guard: true, optic: "none", irons: false, bipod: "none", bolt: false, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true },
  smg: { bodyW: 4, gripW: 3.2, caliber: 9, shots: 30, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "none", ribs: 20, rails: true, trigger: true, guard: true, optic: "auto", irons: true, bipod: "none", bolt: false, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true },
  ar: { bodyW: 4.2, gripW: 3.2, caliber: 5.56, shots: 30, bend: 25, magKind: "auto", greenMode: "auto", muzzle: "flash", ribs: 0, rails: true, trigger: true, guard: true, optic: "auto", irons: true, bipod: "none", bolt: false, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true },
  sniper: { bodyW: 4.4, gripW: 3.2, caliber: 8.6, shots: 5, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "brake", ribs: 0, rails: true, trigger: true, guard: true, optic: "auto", irons: false, bipod: "open", bolt: true, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true },
  lmg: { bodyW: 5.6, gripW: 3.4, caliber: 7.62, shots: 100, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "flash", ribs: 60, rails: true, trigger: true, guard: true, optic: "auto", irons: true, bipod: "open", bolt: false, handle: true, barrels: 6, barrelAuto: true, shotsAuto: true },
  rocket: { bodyW: 6, gripW: 3.4, caliber: 84, shots: 1, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "none", ribs: 0, rails: false, trigger: true, guard: true, optic: "auto", irons: true, bipod: "none", bolt: false, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true },
  minigun: { bodyW: 14, gripW: 3.6, caliber: 7.62, shots: 250, bend: 0, magKind: "auto", greenMode: "auto", muzzle: "none", ribs: 0, rails: false, trigger: false, guard: false, optic: "none", irons: false, bipod: "none", bolt: false, handle: false, barrels: 6, barrelAuto: true, shotsAuto: true }
};

/* Stile: Palette (5 Farbplätze), Material, Anteile der ersten vier Farben, Look */
const STYLES = [
  { id: "mil", ep: "modern", l: ["Militär Oliv", "Military olive"], c: ["#51593a", "#3a402b", "#8a7a4a", "#2c2f33", "#8fd0e8"], m: [0.05, 0.05, 0.2, 0.85, 0], r: [0.62, 0.7, 0.45, 0.42, 0.05], s: [55, 22, 6, 17], wear: 35, edge: 55, clean: 60, glow: 0 },
  { id: "tac", ep: "modern", l: ["Taktisch Schwarz", "Tactical black"], c: ["#1b1c1f", "#2b2d31", "#6b6f76", "#33363b", "#9fd7ff"], m: [0.1, 0.1, 0.5, 0.85, 0], r: [0.5, 0.55, 0.4, 0.4, 0.05], s: [55, 25, 5, 15], wear: 20, edge: 70, clean: 75, glow: 0 },
  { id: "desert", ep: "modern", l: ["Wüste", "Desert"], c: ["#b8996a", "#8c7650", "#5a4a32", "#2f3033", "#cfe8f5"], m: [0.05, 0.05, 0.3, 0.85, 0], r: [0.65, 0.7, 0.5, 0.45, 0.05], s: [55, 25, 5, 15], wear: 45, edge: 55, clean: 55, glow: 0 },
  { id: "wood", ep: "modern", l: ["Jagd (Holz und Stahl)", "Hunting (wood and steel)"], c: ["#5b3a22", "#2d2e31", "#b08d3a", "#3a3d41", "#9ec9e0"], m: [0, 0.85, 0.9, 0.85, 0], r: [0.55, 0.4, 0.35, 0.4, 0.05], s: [45, 30, 5, 20], wear: 25, edge: 20, clean: 50, glow: 0 },
  { id: "police", ep: "modern", l: ["Polizei (Marineblau)", "Police (navy)"], c: ["#1f2d46", "#12161f", "#d9c043", "#2c2f34", "#8fd0ff"], m: [0.1, 0.1, 0.6, 0.85, 0], r: [0.45, 0.5, 0.35, 0.4, 0.05], s: [55, 25, 6, 14], wear: 15, edge: 50, clean: 80, glow: 0 },
  { id: "arctic", ep: "modern", l: ["Arktis", "Arctic"], c: ["#dfe3e6", "#9aa3ab", "#3a4d6b", "#3a3d42", "#b8e4ff"], m: [0.05, 0.1, 0.2, 0.85, 0], r: [0.55, 0.6, 0.5, 0.4, 0.05], s: [55, 25, 5, 15], wear: 25, edge: 55, clean: 65, glow: 0 },
  { id: "flint", ep: "old", l: ["Steinschloss (Nussholz, Messing)", "Flintlock (walnut, brass)"], c: ["#6a4426", "#4b2f1a", "#b88a3a", "#3f3c38", "#cfcfcf"], m: [0, 0, 0.9, 0.85, 0], r: [0.55, 0.65, 0.35, 0.6, 0.1], s: [50, 20, 10, 20], wear: 55, edge: 10, clean: 25, glow: 0 },
  { id: "ironoak", ep: "old", l: ["Eisen und Eiche", "Iron and oak"], c: ["#4c331f", "#2e2924", "#8a6a2a", "#4a4642", "#cfcfcf"], m: [0, 0.2, 0.8, 0.8, 0], r: [0.6, 0.7, 0.45, 0.65, 0.1], s: [40, 20, 6, 34], wear: 60, edge: 10, clean: 15, glow: 0 },
  { id: "steam", ep: "old", l: ["Steampunk (Kupfer, Messing)", "Steampunk (copper, brass)"], c: ["#a8643a", "#c9a24a", "#3a2a22", "#52555a", "#6ee0e8"], m: [0.85, 0.9, 0.1, 0.85, 0], r: [0.38, 0.3, 0.6, 0.5, 0.05], s: [40, 30, 10, 20], wear: 40, edge: 25, clean: 55, glow: 1.2 },
  { id: "rust", ep: "old", l: ["Rost und Schrott", "Rust and scrap"], c: ["#7b4a2e", "#5a5448", "#8a7a55", "#3a3733", "#ffb35a"], m: [0.5, 0.4, 0.2, 0.7, 0], r: [0.8, 0.75, 0.8, 0.7, 0.2], s: [45, 25, 10, 20], wear: 90, edge: 60, clean: 15, glow: 0 },
  { id: "white", ep: "future", l: ["Sci-Fi Weiß", "Sci-fi white"], c: ["#eceff2", "#bfc6cd", "#2f9ad6", "#474d55", "#57d6ff"], m: [0.1, 0.2, 0.5, 0.9, 0], r: [0.3, 0.4, 0.3, 0.3, 0.05], s: [55, 25, 8, 12], wear: 5, edge: 20, clean: 90, glow: 2.2 },
  { id: "orange", ep: "future", l: ["Sci-Fi Industrie (Orange)", "Sci-fi industrial (orange)"], c: ["#d9771f", "#2c3034", "#ecc33c", "#565b61", "#ffb347"], m: [0.2, 0.2, 0.3, 0.85, 0], r: [0.45, 0.5, 0.4, 0.4, 0.1], s: [55, 25, 8, 12], wear: 35, edge: 70, clean: 60, glow: 2 },
  { id: "neon", ep: "future", l: ["Cyber Neon", "Cyber neon"], c: ["#15121f", "#241f3a", "#ff2fa8", "#2e2c40", "#2ff5ff"], m: [0.3, 0.2, 0.6, 0.9, 0], r: [0.3, 0.4, 0.3, 0.3, 0.05], s: [55, 25, 8, 12], wear: 10, edge: 60, clean: 85, glow: 3 },
  { id: "alien", ep: "future", l: ["Alien Grün", "Alien green"], c: ["#2d4a39", "#1b2b23", "#9cff4f", "#34413a", "#b6ff3a"], m: [0.3, 0.2, 0.1, 0.5, 0], r: [0.35, 0.45, 0.3, 0.4, 0.05], s: [55, 25, 8, 12], wear: 20, edge: 10, clean: 70, glow: 2.5 },
  { id: "toy", ep: "future", l: ["Spielzeug (Plastik)", "Toy (plastic)"], c: ["#ff5a4d", "#ffd23f", "#3bb4ff", "#f2f2f2", "#7fe3ff"], m: [0, 0, 0, 0, 0], r: [0.35, 0.35, 0.35, 0.35, 0.1], s: [50, 25, 15, 10], wear: 0, edge: 5, clean: 100, glow: 0 }
];
const EPOCHS = [["old", "Altmodisch (Steinschloss, Eisen, Holz)", "Old-fashioned (flintlock, iron, wood)"], ["modern", "Gegenwart", "Present day"], ["future", "Futuristisch", "Futuristic"]];
const styleOf = (id) => STYLES.find((q) => q.id === id) || STYLES[0];
function applyStyle(p, st) {
  p.style = st.id;
  for (let i = 0; i < 5; i++) { p["c" + i] = st.c[i]; p["m" + i] = st.m[i]; p["r" + i] = st.r[i]; }
  for (let i = 0; i < 4; i++) p["s" + i] = st.s[i];
  p.wear = st.wear; p.edge = st.edge; p.clean = st.clean; p.glow = st.glow;
}
/* Zufallspalette für den schnellen Look */
function randomPalette(p) {
  const rnd = Math.random, hsl = (h, s, l) => { h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1); const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12, v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0"); }; return "#" + f(0) + f(8) + f(4); };
  const h = rnd() * 360, mode = rnd(), neutral = mode < 0.3;
  p.c0 = hsl(h, neutral ? 0.08 + rnd() * 0.15 : 0.3 + rnd() * 0.5, 0.2 + rnd() * 0.5);
  p.c1 = hsl(h + (rnd() < 0.5 ? 25 : -25) + rnd() * 20, 0.2 + rnd() * 0.4, 0.12 + rnd() * 0.4);
  p.c2 = hsl(h + 150 + rnd() * 60, 0.6 + rnd() * 0.4, 0.45 + rnd() * 0.2);
  p.c3 = hsl(h + rnd() * 40, 0.05 + rnd() * 0.15, 0.12 + rnd() * 0.3);
  p.c4 = hsl(h + 170 + rnd() * 40, 0.8 + rnd() * 0.2, 0.55 + rnd() * 0.15);
  const matt = rnd() < 0.45;
  p.m0 = matt ? Math.round(rnd() * 20) / 100 : Math.round(30 + rnd() * 70) / 100; p.r0 = Math.round((matt ? 0.5 + rnd() * 0.45 : 0.2 + rnd() * 0.35) * 100) / 100;
  p.m1 = Math.round(rnd() * 60) / 100; p.r1 = Math.round((0.3 + rnd() * 0.5) * 100) / 100; p.m2 = Math.round(rnd() * 100) / 100; p.r2 = Math.round((0.25 + rnd() * 0.5) * 100) / 100;
  p.m3 = Math.round((0.7 + rnd() * 0.3) * 100) / 100; p.r3 = Math.round((0.25 + rnd() * 0.4) * 100) / 100; p.m4 = 0; p.r4 = 0.08;
  p.s0 = 40 + Math.round(rnd() * 30); p.s1 = 10 + Math.round(rnd() * 25); p.s2 = Math.round(rnd() * 15); p.s3 = 5 + Math.round(rnd() * 20);
}
const isTpl = (sh) => !sh || Object.keys(TPL).some((k) => TPL[k] === sh);

const D0 = styleOf("mil");
const PARAMS = [
  S("type", "type", "Waffentyp", "Weapon type", "ar", TYPES),
  S("epoch", "type", "Epoche", "Epoch", "modern", EPOCHS),
  A("applyType", "type", "↺ Form und Werte des Typs laden", "↺ Load shape and values of this type"),
  S("style", "style", "Style (Look)", "Style (look)", "mil", STYLES.map((q) => [q.id, q.l[0], q.l[1]])),
  A("applyStyle", "style", "Style anwenden (Farben und Material zurücksetzen)", "Apply style (reset colours and material)"),
  { k: "shape", g: "none", type: "mask", def: TPL.ar },
  R("scale", "size", "Größe gesamt (100 % = gemalte Größe)", "Overall size (100 % = painted size)", 5, 400, 1, 100, "%"),
  R("sx", "size", "Strecken X (Länge)", "Stretch X (length)", 40, 300, 1, 100, "%"),
  R("sy", "size", "Strecken Y (Höhe)", "Stretch Y (height)", 40, 300, 1, 100, "%"),
  R("sz", "size", "Strecken Z (Breite)", "Stretch Z (width)", 40, 300, 1, 100, "%"),
  R("detail", "size", "Detail (0 = Low Poly … 4 = hochauflösend)", "Detail (0 = low poly … 4 = high resolution)", 0, 4, 1, 2),
  S("origin", "size", "Nullpunkt", "Origin", "bottom", [["bottom", "Unten Mitte (Boden)", "Bottom centre (ground)"], ["grip", "Griffmitte", "Grip centre"], ["center", "Mitte", "Centre"]]),
  { k: "seed", g: "size", type: "seed", l: L2("Startwert (Seed)", "Seed"), def: 1 },
  R("edge", "body", "Form: abgerundet ↔ kantig", "Shape: rounded ↔ angular", 0, 100, 1, 55, "%"),
  R("clean", "body", "Look: clean ↔ detailliert", "Look: clean ↔ detailed", 0, 100, 1, 60, "%"),
  R("bodyW", "body", "Körperbreite", "Body width", 1.5, 16, 0.1, 4.2, "cm"),
  R("gripW", "body", "Griffbreite", "Grip width", 1.5, 8, 0.1, 3.2, "cm"),
  R("gripRibs", "body", "Griffrillen", "Grip ribs", 0, 100, 1, 50, "%"),
  B("barrelAuto", "barrel", "Laufdurchmesser aus der Zeichnung", "Barrel diameter from the drawing", true),
  R("barrelDia", "barrel", "Laufdurchmesser", "Barrel diameter", 3, 150, 0.5, 14, "mm", (p) => !p.barrelAuto),
  S("muzzle", "barrel", "Mündungsgerät", "Muzzle device", "flash", [["none", "Keines", "None"], ["flash", "Mündungsfeuerdämpfer", "Flash hider"], ["brake", "Mündungsbremse", "Muzzle brake"], ["suppressor", "Schalldämpfer", "Suppressor"], ["funnel", "Trichter", "Funnel"]], (p) => p.type !== "minigun" && p.type !== "rocket" && p.type !== "taser"),
  R("ribs", "barrel", "Kühlrippen am Lauf", "Cooling fins on the barrel", 0, 100, 1, 0, "%", (p) => p.type !== "minigun" && p.type !== "rocket" && p.type !== "taser"),
  R("barrels", "barrel", "Anzahl Läufe (Minigun)", "Number of barrels (minigun)", 2, 12, 1, 6, "", (p) => p.type === "minigun"),
  S("greenMode", "mag", "Grün bedeutet", "Green means", "auto", [["auto", "Automatisch (Griff und Magazin erkennen)", "Automatic (detect grip and magazine)"], ["grip", "nur Griff", "grip only"], ["mag", "nur Magazin", "magazine only"], ["both", "Griff mit Magazin darin", "grip with magazine inside"]]),
  S("magKind", "mag", "Magazinform", "Magazine kind", "auto", [["auto", "Automatisch", "Automatic"], ["straight", "Stangenmagazin", "Stick magazine"], ["drum", "Trommel", "Drum"], ["box", "Munitionskasten", "Ammo box"]]),
  R("bend", "mag", "Magazin: gerade ↔ gebogen", "Magazine: straight ↔ curved", -100, 100, 1, 25, "%"),
  B("shotsAuto", "mag", "Schusszahl aus der gemalten Länge", "Round count from the painted length", true),
  R("shots", "mag", "Magazin: 1 ↔ 250 Schuss", "Magazine: 1 ↔ 250 rounds", 1, 250, 1, 30, "", (p) => !p.shotsAuto),
  R("caliber", "mag", "Projektil 1 ↔ 200 mm (bestimmt die Magazintiefe)", "Projectile 1 ↔ 200 mm (sets the magazine depth)", 1, 200, 0.1, 5.56, "mm"),
  B("trigger", "det", "Abzug", "Trigger", true), B("guard", "det", "Abzugsbügel", "Trigger guard", true, (p) => p.trigger),
  B("rails", "det", "Schienen (Picatinny)", "Rails (Picatinny)", true),
  S("optic", "det", "Optik (pink gemalt)", "Optics (painted pink)", "auto", [["auto", "Automatisch nach Form", "Automatic by shape"], ["scope", "Zielfernrohr", "Scope"], ["reddot", "Rotpunkt", "Red dot"], ["holo", "Holo-Visier", "Holo sight"], ["iron", "offene Visierung", "Open sights"], ["none", "Keine", "None"]]),
  B("irons", "det", "Kimme und Korn (ohne Optik)", "Iron sights (without optics)", true),
  S("bipod", "det", "Zweibein", "Bipod", "none", [["none", "Keines", "None"], ["folded", "Eingeklappt", "Folded"], ["open", "Ausgeklappt", "Open"]]),
  B("bolt", "det", "Repetierhebel", "Bolt handle", false),
  B("handle", "det", "Tragegriff", "Carry handle", false),
  A("randomPalette", "pal", "🎲 Zufalls-Palette", "🎲 Random palette"),
  { k: "wear", g: "wear", type: "range", l: L2("Look: neu ↔ abgenutzt", "Look: new ↔ worn"), min: 0, max: 100, step: 1, def: D0.wear, u: "%" },
  R("glow", "s4", "Leuchtstärke", "Glow strength", 0, 4, 0.1, D0.glow),
  B("glass", "s4", "Linsen halbtransparent", "Lenses semi-transparent", false)
];
/* Farbplätze: Farbe, Anteil (die ersten vier), Metallic, Rauheit */
[["s0", "Hauptfarbe", "Main colour"], ["s1", "Zweitfarbe", "Second colour"], ["s2", "Akzent", "Accent"], ["s3", "Metall und Details", "Metal and details"], ["s4", "Linsen und Leuchten", "Lenses and glow"]].forEach((q, i) => {
  PARAMS.push(C("c" + i, q[0], q[1] + " (Farbe)", q[2] + " (colour)", D0.c[i]));
  if (i < 4) PARAMS.push(R("s" + i, q[0], "Anteil an der Waffe", "Share of the weapon", 0, 100, 1, D0.s[i], "%"));
  PARAMS.push(R("m" + i, q[0], "Metallic", "Metallic", 0, 1, 0.01, D0.m[i]));
  PARAMS.push(R("r" + i, q[0], "Rauheit (Roughness)", "Roughness", 0.04, 1, 0.01, D0.r[i]));
});
/* die Gruppe „wear“ gehört in die Look-Reiter: Abnutzung zuerst */

const PRESETS = TYPES.map((q) => ({ id: q[0], l: L2(q[1].replace(/ \(.*\)/, ""), q[2].replace(/ \(.*\)/, "")), v: Object.assign({ type: q[0], shape: TPL[q[0]] }, TYPE_DEF[q[0]]) }));
const KEEP = ["seed", "epoch", "style", "detail", "scale", "sx", "sy", "sz", "origin", "edge", "clean", "wear", "glow", "glass", "gripRibs"];
for (let i = 0; i < 5; i++) KEEP.push("c" + i, "m" + i, "r" + i); for (let i = 0; i < 4; i++) KEEP.push("s" + i);

let lastDetail = 2;
function build(p, o) {
  lastDetail = +p.detail;
  const out = generate(p, { quick: !!(o && o.quick) });
  return { parts: out.parts, meta: out.meta };
}
function onParam(k, p) {
  if (k === "type") { if (isTpl(p.shape)) { p.shape = TPL[p.type]; Object.assign(p, TYPE_DEF[p.type]); } return true; }
  if (k === "epoch") { if (styleOf(p.style).ep !== p.epoch) applyStyle(p, STYLES.find((q) => q.ep === p.epoch)); return true; }
  if (k === "style") { applyStyle(p, styleOf(p.style)); p.epoch = styleOf(p.style).ep; return true; }
  return false;
}
function action(k, p) {
  if (k === "applyType") { p.shape = TPL[p.type]; Object.assign(p, TYPE_DEF[p.type]); return true; }
  if (k === "applyStyle") { applyStyle(p, styleOf(p.style)); return true; }
  if (k === "randomPalette") { randomPalette(p); return true; }
  return false;
}

registerEditor({
  id: "weapon", name: L2("Weapon Creator", "Weapon Creator"), version: "0.22", get heavy() { return lastDetail > 2; }, small: true, scaleOn: false,
  refit: (k) => k === "type" || k === "applyType",   /* Ansicht neu einpassen, wenn sich die Waffe stark ändert */
  desc: L2("Schusswaffen aus einem gemalten Seitenprofil: Waffentyp, Epoche und Style wählen, Form in Farbklassen malen (Körper, Magazin/Griff, Lauf, Schaft, Optik), strecken, umfärben und als GLB exportieren.", "Firearms from a painted side profile: choose weapon type, epoch and style, paint the shape in colour classes (body, magazine/grip, barrel, stock, optics), stretch, recolour and export as GLB."),
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 22h38l4-4h10v8h-8l-3 3h-9l-3 15H22l3-15H6z" fill="currentColor"/><rect x="30" y="38" width="9" height="3" rx="1.5" fill="var(--c-card)"/></svg>',
  tabs: [{ id: "type", l: L2("1 Typ", "1 Type") }, { id: "form", l: L2("2 Form", "2 Shape"), nopre: true }, { id: "gen", l: L2("3 Teile", "3 Parts"), nopre: true }, { id: "look", l: L2("4 Look", "4 Look") }],
  groups: [G.type, G.style, G.size, G.body, G.barrel, G.mag, G.det, G.pal, G.wear, G.s0, G.s1, G.s2, G.s3, G.s4],
  params: PARAMS, presets: PRESETS, keep: KEEP, build: build, onParam: onParam, action: action,
  stage: { tab: "form", create: (host, api) => createPainter(host, api) },
  views: [{ id: "side", l: L2("Seite", "Side") }, { id: "top", l: L2("Oben", "Top") }, { id: "front", l: L2("Vorne", "Front") }, { id: "back", l: L2("Hinten", "Back") }, { id: "free", l: L2("Schräg", "3D") }]
});
