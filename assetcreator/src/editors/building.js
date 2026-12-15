// ===== editors/building.js · Building Creator (seit v0.12) =====
// Prozeduraler Hausbauer. Erster Haustyp: Block (großes, städtisches Stadthaus).
// Alles hängt am Seed: jede Fassade, jedes Fenster, jeder Balkon, jede Dach-Anlage hat einen eigenen Zufallsstrom (hash),
// damit eine Vorlage mit anderen Seeds viele verschiedene, aber stimmige Häuser ergibt.
// Koordinaten: 1 Einheit = 1 m, Y oben, Haus mittig auf (0, 0, 0). Breite = Achsen × Achsbreite (X), Tiefe = Achsen Tiefe × Achsbreite (Z).
// Fassaden haben ein eigenes Koordinatensystem: u = entlang der Fassade, v = Höhe, w = nach außen.
import { L2, registerEditor, rng, hex2lin, clamp, hash } from "ac/core.js";
import { MeshBuilder, V } from "ac/mesh.js";

const Y = [0, 1, 0], DEG = Math.PI / 180;
const G = {
  gen: { id: "gen", l: L2("Allgemein", "General") },
  size: { id: "size", l: L2("Größe", "Size") },
  fac: { id: "fac", l: L2("Fassade", "Facade"), closed: true },
  win: { id: "win", l: L2("Fenster", "Windows"), closed: true },
  balc: { id: "balc", l: L2("Balkone", "Balconies"), closed: true },
  gf: { id: "gf", l: L2("Erdgeschoss", "Ground floor"), closed: true },
  tech: { id: "tech", l: L2("Lüftung, Regenrinnen & Feuerleiter", "Vents, gutters & fire escape"), closed: true },
  roof: { id: "roof", l: L2("Dach", "Roof"), closed: true },
  rass: { id: "rass", l: L2("Dach-Assets", "Roof assets"), closed: true },
  col: { id: "col", l: L2("Farben", "Colours"), closed: true }
};
const R = (k, g, de, en, min, max, step, def, u) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "" });
const S = (k, g, de, en, def, opts) => ({ k: k, g: g, type: "select", l: L2(de, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })) });
const B = (k, g, de, en, def) => ({ k: k, g: g, type: "bool", l: L2(de, en), def: def });
const C = (k, de, en, def) => ({ k: k, g: "col", type: "color", l: L2(de, en), def: def });

const FACADES = [["ziegel", "Ziegel", "Brick"], ["beton", "Beton", "Concrete"], ["sandstein", "Sandstein", "Sandstone"], ["putz", "Putz", "Plaster"], ["glas", "Glas", "Glass"], ["metall", "Metall", "Metal"], ["lehm", "Lehm", "Clay"], ["holz", "Holz", "Wood"]];

const PARAMS = [
  { k: "seed", g: "gen", type: "seed", l: L2("Startwert (Seed)", "Seed"), def: 1 },
  S("btype", "gen", "Haustyp", "Building type", "block", [["block", "Block (Stadthaus)", "Block (city building)"]]),
  S("detail", "gen", "Detailgrad der Bauteile", "Detail of parts", "hi", [["lo", "Einfach", "Simple"], ["hi", "Detailliert", "Detailed"]]),
  R("vary", "gen", "Seed-Variation", "Seed variation", 0, 1, 0.01, 0.45),

  R("floors", "size", "Stockwerke (mit EG)", "Floors (incl. ground)", 2, 30, 1, 7),
  R("bays", "size", "Achsen Breite (X)", "Bays width (X)", 2, 24, 1, 9),
  R("baysZ", "size", "Achsen Tiefe (Z)", "Bays depth (Z)", 2, 16, 1, 5),
  R("bayW", "size", "Achsbreite", "Bay width", 2.4, 5, 0.1, 3.2, " m"),
  R("floorH", "size", "Geschosshöhe", "Floor height", 2.6, 4.5, 0.05, 3.1, " m"),
  R("gfH", "size", "Höhe Erdgeschoss", "Ground floor height", 2.8, 6, 0.05, 4.3, " m"),

  S("facade", "fac", "Fassadenart", "Facade type", "ziegel", FACADES),
  B("belts", "fac", "Geschossbänder", "Floor bands", true),
  R("lisenen", "fac", "Lisenen alle n Achsen (0 = aus)", "Pilasters every n bays (0 = off)", 0, 6, 1, 0),
  B("cornice", "fac", "Kranzgesims oben", "Top cornice", true),

  S("winType", "win", "Fenstertyp", "Window type", "einfach", [["einfach", "Einfach", "Simple"], ["sprossen", "Sprossen (Kreuz)", "Mullions (cross)"], ["hoch", "Hoch, zweiflügelig", "Tall, double"], ["band", "Fensterband", "Ribbon window"], ["bogen", "Rundbogen", "Arched"]]),
  R("winW", "win", "Breite (Anteil der Achse)", "Width (share of bay)", 0.25, 0.95, 0.01, 0.48),
  R("winH", "win", "Höhe (Anteil des Geschosses)", "Height (share of floor)", 0.3, 0.9, 0.01, 0.56),
  R("reveal", "win", "Laibungstiefe", "Reveal depth", 0.04, 0.45, 0.01, 0.18, " m"),
  S("surround", "win", "Umrahmung", "Surround", "sturz", [["keine", "Keine", "None"], ["sturz", "Sturz oben", "Lintel"], ["rahmen", "Rahmen", "Frame"]]),
  B("sills", "win", "Fensterbänke", "Sills", true),
  R("shutters", "win", "Fensterläden (Anteil)", "Shutters (share)", 0, 1, 0.01, 0),
  R("glassVar", "win", "Innenleben (Licht, Vorhänge)", "Interior (lights, curtains)", 0, 1, 0.01, 0.45),

  S("balcType", "balc", "Balkonart", "Balcony type", "krag", [["none", "Keine", "None"], ["krag", "Kragbalkon", "Cantilever"], ["franz", "Französischer Balkon", "French balcony"], ["galerie", "Durchgehend (Galerie)", "Continuous (gallery)"]]),
  S("balcSides", "balc", "An welchen Seiten", "On which sides", "front", [["front", "Vorne", "Front"], ["frontback", "Vorne und hinten", "Front and back"], ["all", "Alle Seiten", "All sides"]]),
  R("balcEvery", "balc", "Jede n-te Achse", "Every n-th bay", 1, 4, 1, 2),
  R("balcChance", "balc", "Wahrscheinlichkeit je Achse", "Chance per bay", 0, 1, 0.01, 0.8),
  R("balcFrom", "balc", "Ab Stockwerk", "From floor", 1, 12, 1, 1),
  R("balcW", "balc", "Breite (Anteil der Achse)", "Width (share of bay)", 0.4, 1.6, 0.01, 0.82),
  R("balcD", "balc", "Tiefe", "Depth", 0.5, 2.2, 0.05, 1.2, " m"),
  S("railType", "balc", "Geländer", "Railing", "staebe", [["staebe", "Stäbe", "Bars"], ["glas", "Glas", "Glass"], ["massiv", "Massiv (Brüstung)", "Solid (parapet)"]]),

  S("gfType", "gf", "Nutzung", "Use", "laden", [["laden", "Läden mit Schaufenstern", "Shops with display windows"], ["wieoben", "Wie Obergeschosse", "Like upper floors"], ["geschlossen", "Geschlossen (Lager, Garagen)", "Closed (storage, garages)"]]),
  B("gfAllSides", "gf", "Gilt für alle Seiten", "Applies to all sides", false),
  S("entrance", "gf", "Haupteingang", "Main entrance", "mitte", [["mitte", "Mitte", "Centre"], ["links", "Links", "Left"], ["rechts", "Rechts", "Right"], ["keine", "Keiner", "None"]]),
  S("canopy", "gf", "Überdachung", "Canopy", "eingang", [["keine", "Keine", "None"], ["eingang", "Vordach am Eingang", "Entrance canopy"], ["durchgehend", "Durchgehendes Vordach", "Continuous canopy"], ["markisen", "Markisen über Schaufenstern", "Awnings over display windows"]]),
  B("gfOwn", "gf", "Eigene Fassade im EG", "Own facade on ground floor", true),
  S("gfFacade", "gf", "Fassadenart EG", "Ground floor facade type", "sandstein", FACADES.filter((f) => f[0] !== "glas")),
  R("plinth", "gf", "Sockelhöhe", "Plinth height", 0, 1.2, 0.01, 0.45, " m"),
  B("gfBand", "gf", "Gesims über dem EG", "Band above ground floor", true),
  B("signs", "gf", "Ladenschilder", "Shop signs", true),

  R("wallAC", "tech", "Klimageräte an Fenstern", "Window AC units", 0, 1, 0.01, 0.12),
  R("wallVents", "tech", "Lüftungsgitter", "Vent grilles", 0, 1, 0.01, 0.2),
  B("gutters", "tech", "Regenrinnen und Fallrohre", "Gutters and downpipes", true),
  R("pipeEvery", "tech", "Fallrohr alle n Achsen (0 = nur Ecken)", "Downpipe every n bays (0 = corners only)", 0, 8, 1, 4),
  S("fire", "tech", "Feuerleiter", "Fire escape", "rechts", [["keine", "Keine", "None"], ["vorne", "Vorne", "Front"], ["rechts", "Rechts", "Right"], ["hinten", "Hinten", "Back"], ["links", "Links", "Left"]]),
  R("firePos", "tech", "Feuerleiter Position", "Fire escape position", 0, 1, 0.01, 0.5),

  S("roof", "roof", "Dachform", "Roof shape", "flach", [["flach", "Flachdach mit Attika", "Flat with parapet"], ["sattel", "Satteldach", "Gable"], ["walm", "Walmdach", "Hip"], ["pult", "Pultdach", "Shed"], ["mansarde", "Mansarddach", "Mansard"]]),
  R("pitch", "roof", "Dachneigung", "Roof pitch", 10, 60, 1, 35, "°"),
  R("overhang", "roof", "Dachüberstand", "Overhang", 0, 1.2, 0.01, 0.4, " m"),
  R("parapet", "roof", "Attika-Höhe (Flachdach)", "Parapet height (flat)", 0, 1.6, 0.01, 0.8, " m"),

  B("roofHut", "rass", "Treppenhaus-Aufbau", "Stair bulkhead", true),
  B("waterTank", "rass", "Wassertank", "Water tank", true),
  R("acUnits", "rass", "Klimaanlagen", "AC units", 0, 12, 1, 3),
  R("vents", "rass", "Lüftungsrohre", "Vent pipes", 0, 16, 1, 4),
  R("antennas", "rass", "Antennen und Schüsseln", "Antennas and dishes", 0, 6, 1, 1),
  R("solar", "rass", "Solarmodule (Flachdach)", "Solar panels (flat roof)", 0, 1, 0.01, 0),
  R("chimneys", "rass", "Schornsteine", "Chimneys", 0, 8, 1, 0),

  C("facadeColor", "Fassade", "Facade", "#8a4b36"), C("accentColor", "Gesimse, Bänke, Stürze", "Cornices, sills, lintels", "#d6cab2"),
  C("gfColor", "Fassade EG", "Ground floor facade", "#4a4541"), C("plinthColor", "Sockel und Stufen", "Plinth and steps", "#6f6a63"),
  C("frameColor", "Fensterrahmen", "Window frames", "#2f2b28"), C("glassColor", "Glas", "Glass", "#33424c"),
  C("doorColor", "Türen und Läden", "Doors and shutters", "#3b2f27"), C("canopyColor", "Vordach und Markisen", "Canopy and awnings", "#2f5145"),
  C("balcColor", "Balkonplatten", "Balcony slabs", "#bdb5a6"), C("railColor", "Geländer", "Railings", "#2b2b2b"),
  C("roofColor", "Dach", "Roof", "#5b5550"), C("metalColor", "Rinnen und Technik", "Gutters and equipment", "#8d8f8f"),
  C("fireColor", "Feuerleiter", "Fire escape", "#2a2826")
];

const PRESETS = [
  { id: "ziegel", l: L2("Ziegel-Block", "Brick block"), v: {} },
  { id: "platte", l: L2("Plattenbau", "Panel block"), v: { floors: 11, bays: 14, baysZ: 4, bayW: 3.0, floorH: 2.8, gfH: 2.9, facade: "beton", belts: false, cornice: false, winType: "einfach", winW: 0.5, winH: 0.5, reveal: 0.1, surround: "keine", sills: false, glassVar: 0.5,
    balcType: "krag", balcSides: "frontback", balcEvery: 2, balcChance: 1, balcFrom: 1, balcW: 0.9, balcD: 1.2, railType: "massiv", gfType: "wieoben", gfOwn: false, entrance: "mitte", canopy: "eingang", plinth: 0.6, gfBand: false, signs: false,
    wallAC: 0.03, wallVents: 0.1, pipeEvery: 0, fire: "keine", roof: "flach", parapet: 0.45, roofHut: true, waterTank: false, acUnits: 0, vents: 6, antennas: 3, solar: 0,
    facadeColor: "#b9b3a6", accentColor: "#9d978c", plinthColor: "#7c776f", frameColor: "#e9e5dc", glassColor: "#3a4650", balcColor: "#a9a397", canopyColor: "#6b6a66", roofColor: "#6b6761" } },
  { id: "gruenderzeit", l: L2("Gründerzeit", "Wilhelminian"), v: { floors: 5, bays: 8, baysZ: 5, bayW: 3.3, floorH: 3.5, gfH: 4.4, facade: "putz", belts: true, lisenen: 0, cornice: true, winType: "sprossen", winW: 0.42, winH: 0.62, reveal: 0.22, surround: "rahmen", sills: true, shutters: 0, glassVar: 0.4,
    balcType: "krag", balcSides: "front", balcEvery: 3, balcChance: 0.9, balcFrom: 1, balcW: 0.9, balcD: 0.9, railType: "staebe", gfType: "laden", gfOwn: true, gfFacade: "sandstein", entrance: "mitte", canopy: "keine", plinth: 0.5, signs: true,
    wallAC: 0, wallVents: 0.05, pipeEvery: 4, fire: "keine", roof: "mansarde", pitch: 28, overhang: 0.25, roofHut: false, waterTank: false, acUnits: 0, vents: 0, antennas: 1, chimneys: 4,
    facadeColor: "#d8c6a2", accentColor: "#efe5d1", gfColor: "#bba57e", frameColor: "#ece6da", doorColor: "#4a3426", canopyColor: "#3b4b5c", roofColor: "#4f555a", railColor: "#262626" } },
  { id: "modern", l: L2("Modern Metall", "Modern metal"), v: { floors: 8, bays: 10, baysZ: 5, bayW: 3.4, floorH: 3.2, gfH: 4.6, facade: "metall", belts: false, cornice: false, winType: "band", winH: 0.52, reveal: 0.12, surround: "keine", sills: false, glassVar: 0.35,
    balcType: "galerie", balcSides: "front", balcFrom: 2, balcD: 1.4, railType: "glas", gfType: "laden", gfOwn: true, gfFacade: "beton", entrance: "rechts", canopy: "durchgehend", plinth: 0, gfBand: false, signs: false,
    wallAC: 0, wallVents: 0, pipeEvery: 0, fire: "keine", roof: "flach", parapet: 1.1, roofHut: true, waterTank: false, acUnits: 5, vents: 3, antennas: 0, solar: 0.6,
    facadeColor: "#4b5257", accentColor: "#2a2e31", gfColor: "#8e8b86", frameColor: "#1f2224", glassColor: "#3c5260", balcColor: "#9a9893", canopyColor: "#2a2e31", railColor: "#1f2224", roofColor: "#55585a" } },
  { id: "glas", l: L2("Glas-Block", "Glass block"), v: { floors: 12, bays: 10, baysZ: 6, bayW: 3.0, floorH: 3.4, gfH: 5, facade: "glas", belts: false, cornice: false, balcType: "none", gfType: "laden", gfOwn: true, gfFacade: "beton", entrance: "mitte", canopy: "durchgehend", plinth: 0, gfBand: true, signs: false,
    wallAC: 0, wallVents: 0, gutters: false, fire: "keine", roof: "flach", parapet: 1.2, roofHut: true, waterTank: false, acUnits: 6, vents: 2, antennas: 1, solar: 0.4, glassVar: 0.3,
    facadeColor: "#2e3437", accentColor: "#2e3437", gfColor: "#9b9892", frameColor: "#2b3033", glassColor: "#46606e", canopyColor: "#2b3033", roofColor: "#5d6062" } },
  { id: "lehm", l: L2("Lehm-Block", "Clay block"), v: { floors: 4, bays: 7, baysZ: 5, bayW: 3.2, floorH: 3.1, gfH: 3.4, facade: "lehm", belts: false, cornice: false, winType: "bogen", winW: 0.38, winH: 0.55, reveal: 0.32, surround: "keine", sills: true, shutters: 0.55, glassVar: 0.5,
    balcType: "franz", balcSides: "all", balcEvery: 2, balcChance: 0.6, railType: "staebe", gfType: "geschlossen", gfOwn: false, entrance: "mitte", canopy: "eingang", plinth: 0.5, gfBand: false, signs: false,
    wallAC: 0.2, wallVents: 0.1, pipeEvery: 0, fire: "keine", roof: "flach", parapet: 0.6, roofHut: true, waterTank: false, acUnits: 1, vents: 2, antennas: 2, solar: 0,
    facadeColor: "#b98c62", accentColor: "#8a6a4c", plinthColor: "#8d6b4e", frameColor: "#4b3a2c", doorColor: "#2f5a63", canopyColor: "#6b4f3a", railColor: "#2a2420", roofColor: "#a57e59" } }
];

/* ---------- Grundformen ---------- */
class Geo {
  constructor() { this.m = new MeshBuilder(); }
  tri(a, b, c, col, nd) {
    if (nd) { const n = V.cross(V.sub(b, a), V.sub(c, a)); if (V.dot(n, nd) < 0) { const t = b; b = c; c = t; } }
    this.m.triFlat(a, b, c, col);
  }
  quad(a, b, c, d, col, nd) {
    if (nd) { const n = V.cross(V.sub(b, a), V.sub(c, a)); if (V.dot(n, nd) < 0) { const t = b; b = d; d = t; } }
    this.m.triFlat(a, b, c, col); this.m.triFlat(a, c, d, col);
  }
  /* Quader aus 8 Ecken P(i,j,k). skip: 1 hinten(−w) 2 unten 4 oben 8 links(−u) 16 rechts(+u) 32 vorne(+w) */
  hexa(P, nu, nv, nw, col, skip) {
    skip = skip || 0; const ng = (a) => [-a[0], -a[1], -a[2]];
    if (!(skip & 32)) this.quad(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1), col, nw);
    if (!(skip & 1)) this.quad(P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0), col, ng(nw));
    if (!(skip & 8)) this.quad(P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0), col, ng(nu));
    if (!(skip & 16)) this.quad(P(1, 0, 0), P(1, 0, 1), P(1, 1, 1), P(1, 1, 0), col, nu);
    if (!(skip & 2)) this.quad(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1), col, ng(nv));
    if (!(skip & 4)) this.quad(P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1), col, nv);
  }
  box(x0, y0, z0, x1, y1, z1, col, skip) { this.hexa((i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0], [1, 0, 0], Y, [0, 0, 1], col, skip); }
  obox(c, ax, ay, az, hx, hy, hz, col, skip) {
    this.hexa((i, j, k) => [0, 1, 2].map((q) => c[q] + ax[q] * (i ? hx : -hx) + ay[q] * (j ? hy : -hy) + az[q] * (k ? hz : -hz)), ax, ay, az, col, skip);
  }
  /* schräger Balken von a nach b (Querschnitt sx × sy, sx entlang 'side') */
  beam(a, b, side, sx, sy, col) {
    const ax = V.norm(V.sub(b, a)), az = V.norm(V.cross(ax, side)), ay = V.norm(V.cross(az, ax));
    this.obox(V.mix(a, b, 0.5), ax, ay, az, V.len(V.sub(b, a)) / 2, sx / 2, sy / 2, col);
  }
  cyl(p0, p1, r, n, col, cap) { this.m.tube([p0, p1], [r, r], n, () => col, { cap: !!cap, capEnd: true }); }
  pipe(pts, r, n, col) { this.m.tube(pts, pts.map(() => r), n, () => col, { capEnd: true }); }
}
const sh = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function frame(O, U, len) {
  const N = V.cross(U, Y);
  return { O: O, U: U, N: N, len: len, P: (u, v, w) => [O[0] + U[0] * u + N[0] * w, O[1] + v, O[2] + U[2] * u + N[2] * w] };
}
const SIGN = ["#7a3b2e", "#2f4f4f", "#b08a2a", "#3b5b7a", "#5c3d5e", "#2e5d3a", "#8a5a2b", "#1f2b38"].map(hex2lin);
const WOOD = hex2lin("#6b4c33"), DARK = [0.02, 0.02, 0.022], SOLAR = hex2lin("#1b2433"), STONE = hex2lin("#8c877f");

/* Maße, die Generator und Griffe beide brauchen */
function dims(p) {
  const bw = p.bayW, NF = Math.round(p.floors), W = Math.round(p.bays) * bw, D = Math.round(p.baysZ) * bw, H = p.gfH + (NF - 1) * p.floorH;
  const tn = Math.tan(p.pitch * DEG), short = Math.min(W, D);
  let top = H;
  if (p.roof === "flach") top = H + p.parapet;
  else if (p.roof === "sattel" || p.roof === "walm") top = H + tn * short / 2;
  else if (p.roof === "pult") top = H + tn * D;
  else if (p.roof === "mansarde") { const mh = Math.min(3.2, p.floorH * 1.05), ins = mh / Math.tan(72 * DEG); top = H + mh + Math.tan(Math.min(p.pitch, 25) * DEG) * Math.max(0, short / 2 - ins); }
  return { bw: bw, NF: NF, W: W, D: D, H: H, top: top };
}

function build(p) {
  const det = p.detail === "hi", seedW = hash(p.seed | 0, 4242), BR = rng(hash(seedW, 1));
  const { bw, NF, W, D, H } = dims(p), fh = p.floorH, gfH = p.gfH, NB = [Math.round(p.bays), Math.round(p.baysZ)];
  const col = {}; PARAMS.forEach((d) => { if (d.type === "color") col[d.k.replace("Color", "")] = hex2lin(p[d.k]); });
  col.shutter = col.door;
  const tint = 1 + (BR() - 0.5) * 0.24 * p.vary, tint2 = 1 + (BR() - 0.5) * 0.24 * p.vary;
  col.facade = sh(col.facade, tint); col.gf = sh(col.gf, tint2);
  const balcOff = Math.floor(BR() * Math.round(p.balcEvery)), signShift = Math.floor(BR() * 8);
  const gW = new Geo(), gG = new Geo(), gT = new Geo(), gR = new Geo(), gM = new Geo();
  const FAC = [frame([-W / 2, 0, D / 2], [1, 0, 0], W), frame([W / 2, 0, D / 2], [0, 0, -1], D), frame([W / 2, 0, -D / 2], [-1, 0, 0], W), frame([-W / 2, 0, -D / 2], [0, 0, 1], D)];
  const nbOf = (s) => NB[s % 2];
  const mat = { type: p.facade, col: col.facade }, gfMat = p.gfOwn ? { type: p.gfFacade, col: col.gf } : mat;

  /* Feuerleiter-Platz (damit dort keine Balkone sitzen) */
  const fireSide = { vorne: 0, rechts: 1, hinten: 2, links: 3 }[p.fire];
  const fireSb = fireSide == null ? -1 : clamp(Math.round(p.firePos * (nbOf(fireSide) - 2)), 0, Math.max(0, nbOf(fireSide) - 2));
  const fireOn = fireSide != null && NF >= 3 && nbOf(fireSide) >= 2;

  /* ---------- Fassaden-Helfer ---------- */
  const fq = (g, F, u0, v0, u1, v1, w, c) => g.quad(F.P(u0, v0, w), F.P(u1, v0, w), F.P(u1, v1, w), F.P(u0, v1, w), c, F.N);
  const fbox = (g, F, u0, u1, v0, v1, w0, w1, c, skip) => g.hexa((i, j, k) => F.P(i ? u1 : u0, j ? v1 : v0, k ? w1 : w0), F.U, Y, F.N, c, skip == null ? 1 : skip);

  function wallPiece(F, u0, v0, u1, v1, m, gf, r, fl) {
    if (u1 - u0 < 0.004 || v1 - v0 < 0.004) return;
    const t = m.type, nAmt = t === "ziegel" || t === "lehm" ? 0.1 : t === "beton" ? 0.07 : 0.035;
    const c = sh(m.col, 1 + (r - 0.5) * nAmt);
    if (t === "holz") {
      const n = Math.max(1, Math.round((v1 - v0) / 0.24));
      for (let i = 0; i < n; i++) fq(gW, F, u0, v0 + (v1 - v0) * i / n, u1, v0 + (v1 - v0) * (i + 1) / n, 0, sh(c, i % 2 ? 0.9 : 1));
      return;
    }
    if (t === "sandstein" && gf) {
      const n = Math.max(1, Math.round((v1 - v0) / 0.5));
      for (let i = 0; i < n; i++) {
        const a = v0 + (v1 - v0) * i / n, b = v0 + (v1 - v0) * (i + 1) / n, gr = Math.min(0.045, (b - a) * 0.2);
        fq(gW, F, u0, a, u1, b - gr, 0, c); fq(gW, F, u0, b - gr, u1, b, 0, sh(c, 0.7));
      }
      return;
    }
    fq(gW, F, u0, v0, u1, v1, 0, c);
    if (t === "beton") {
      for (let k = Math.ceil((u0 - 1e-6) / bw); k * bw < u1 - 1e-6; k++) { const b = k * bw; if (b > 0.02 && b < F.len - 0.02) fq(gW, F, b - 0.015, v0, b + 0.015, v1, 0.004, sh(c, 0.75)); }
      if (fl) fq(gW, F, u0, v0, u1, v0 + 0.03, 0.004, sh(c, 0.75));
    } else if (t === "metall") {
      for (let x = Math.ceil(u0 / 0.42) * 0.42; x < u1 - 0.03; x += 0.42) if (x - u0 > 0.03) fbox(gW, F, x - 0.025, x + 0.025, v0, v1, 0, 0.045, sh(c, 1.12));
    }
  }

  /* Glasfarbe: Grundton, Licht oder Vorhang je Fenster */
  function glassCol(r1, r2) {
    const gv = p.glassVar;
    if (r1 < gv * 0.3) return mixc(col.glass, [0.55, 0.42, 0.22], 0.55 + r2 * 0.3);
    if (r1 < gv * 0.65) return mixc(col.glass, sh(col.accent, 0.8), 0.45 + r2 * 0.35);
    return sh(col.glass, 0.85 + r2 * 0.3);
  }

  /* Fenster- oder Türöffnung mit Laibung, Glas, Rahmen, Sprossen, Bank, Umrahmung, Läden */
  function opening(F, x0, x1, y0, y1, o) {
    const d = p.reveal, m = o.mat, revC = sh(m.col, 0.8), cx = (x0 + x1) / 2, hw = (x1 - x0) / 2;
    const arch = o.type === "bogen" && !o.door && !o.shop;
    const ys = arch ? y1 - Math.min(hw, (y1 - y0) * 0.45) : y1, AN = det ? 6 : 4;
    const ap = []; if (arch) for (let k = 0; k <= AN; k++) { const th = Math.PI * (1 - k / AN); ap.push([cx + hw * Math.cos(th), ys + (y1 - ys) * Math.sin(th)]); }
    /* Laibung */
    gW.quad(F.P(x0, y0, 0), F.P(x0, y0, -d), F.P(x0, ys, -d), F.P(x0, ys, 0), revC, F.U);
    gW.quad(F.P(x1, y0, 0), F.P(x1, y0, -d), F.P(x1, ys, -d), F.P(x1, ys, 0), revC, V.mul(F.U, -1));
    gW.quad(F.P(x0, y0, 0), F.P(x1, y0, 0), F.P(x1, y0, -d), F.P(x0, y0, -d), sh(revC, 1.08), Y);
    if (!arch) gW.quad(F.P(x0, ys, 0), F.P(x1, ys, 0), F.P(x1, ys, -d), F.P(x0, ys, -d), sh(revC, 0.85), [0, -1, 0]);
    else for (let k = 0; k < AN; k++) {
      const a = ap[k], b = ap[k + 1], mu = (a[0] + b[0]) / 2 - cx, mv = (a[1] + b[1]) / 2 - ys;
      gW.quad(F.P(a[0], a[1], 0), F.P(b[0], b[1], 0), F.P(b[0], b[1], -d), F.P(a[0], a[1], -d), sh(revC, 0.9), V.add(V.mul(F.U, -mu), V.mul(Y, -mv)));
    }
    /* Füllung */
    const gc = o.glass || glassCol(o.r[0], o.r[1]), gw = -d + 0.02;
    if (o.door && !o.shop) {
      const dt = Math.min(o.doorTop || ys, ys);
      if (o.roll) {   /* Rolltor */
        const n = Math.max(4, Math.round((dt - y0) / 0.22));
        for (let i = 0; i < n; i++) fq(gM, F, x0, y0 + (dt - y0) * i / n, x1, y0 + (dt - y0) * (i + 1) / n, gw, sh(col.metal, i % 2 ? 0.82 : 0.95));
      } else {
        const lc = col.door;
        fbox(gT, F, x0 + 0.02, cx - 0.01, y0, dt, gw - 0.01, gw + 0.05, lc, 1); fbox(gT, F, cx + 0.01, x1 - 0.02, y0, dt, gw - 0.01, gw + 0.05, lc, 1);
        if (det) { const gy0 = y0 + (dt - y0) * 0.45, gy1 = dt - 0.18; fq(gG, F, x0 + 0.14, gy0, cx - 0.12, gy1, gw + 0.055, gc); fq(gG, F, cx + 0.12, gy0, x1 - 0.14, gy1, gw + 0.055, gc); }
      }
      if (ys - dt > 0.12) { fq(gG, F, x0, dt, x1, ys, gw, gc); fbox(gT, F, x0, x1, dt - 0.04, dt + 0.04, gw - 0.01, gw + 0.06, col.frame); }
    } else {
      fq(gG, F, x0, y0, x1, ys, gw, gc);
      if (arch) { const c0 = F.P(cx, ys, gw); for (let k = 0; k < AN; k++) gG.tri(c0, F.P(ap[k][0], ap[k][1], gw), F.P(ap[k + 1][0], ap[k + 1][1], gw), gc, F.N); }
    }
    /* Rahmen und Sprossen */
    if ((det || o.shop) && !o.roll) {
      const ft = o.shop ? 0.08 : 0.06, w0 = gw - 0.01, w1 = gw + 0.06, fc = o.shop ? sh(col.frame, 0.9) : col.frame;
      fbox(gT, F, x0, x0 + ft, y0, ys, w0, w1, fc); fbox(gT, F, x1 - ft, x1, y0, ys, w0, w1, fc);
      if (!arch) fbox(gT, F, x0, x1, ys - ft, ys, w0, w1, fc);
      if (!o.door) fbox(gT, F, x0, x1, y0, y0 + ft, w0, w1, fc);
      const mul = (u) => fbox(gT, F, u - 0.025, u + 0.025, y0, ys, w0, w1, fc), tra = (v) => fbox(gT, F, x0, x1, v - 0.025, v + 0.025, w0, w1, fc);
      if (o.shop) { tra(ys - Math.min(0.55, (ys - y0) * 0.25)); if (o.door) mul(cx); }
      else if (!o.door) {
        if (o.type === "sprossen") { mul(cx); tra(y0 + (ys - y0) * 0.64); }
        else if (o.type === "hoch" || o.type === "bogen") { mul(cx); if (o.type === "hoch" && ys - y0 > 1.4) tra(ys - (ys - y0) * 0.22); }
        else if (o.type === "einfach" && ys - y0 > 1.3) tra(ys - (ys - y0) * 0.26);
        if (o.mull) o.mull.forEach(mul);
      }
    }
    /* Fensterbank */
    if (p.sills && !o.door && !o.shop && !o.balconyDoor) fbox(gT, F, x0 - 0.06, x1 + 0.06, y0 - 0.06, y0, -d + 0.02, 0.07, col.accent);
    /* Umrahmung */
    if (!o.shop && !o.noSurround) {
      if (p.surround === "sturz") {
        if (arch) fbox(gT, F, cx - 0.13, cx + 0.13, y1 - 0.08, y1 + 0.2, 0, 0.05, col.accent);
        else fbox(gT, F, x0 - 0.1, x1 + 0.1, y1, y1 + 0.22, 0, 0.035, col.accent);
      } else if (p.surround === "rahmen") {
        const b = 0.11, lo = p.sills && !o.door ? y0 : y0 - b;
        fbox(gT, F, x0 - b, x0, lo, y1 + (arch ? 0 : b), 0, 0.04, col.accent); fbox(gT, F, x1, x1 + b, lo, y1 + (arch ? 0 : b), 0, 0.04, col.accent);
        if (!arch) fbox(gT, F, x0 - b, x1 + b, y1, y1 + b, 0, 0.04, col.accent);
        else fbox(gT, F, cx - 0.14, cx + 0.14, y1 - 0.1, y1 + 0.22, 0, 0.06, col.accent);
        if (!p.sills && !o.door) fbox(gT, F, x0 - b, x1 + b, y0 - b, y0, 0, 0.04, col.accent);
      }
    }
    /* Fensterläden */
    if (o.shutter && !o.door && !o.shop && o.type !== "band") {
      const sw = Math.min(hw, 0.7);
      [[x0 - sw - 0.03, x0 - 0.03], [x1 + 0.03, x1 + sw + 0.03]].forEach((q) => {
        fbox(gT, F, q[0], q[1], y0, ys, 0, 0.04, col.shutter);
        if (det) for (let k = 1; k < 6; k++) { const v = y0 + (ys - y0) * k / 6; fq(gT, F, q[0] + 0.05, v - 0.015, q[1] - 0.05, v + 0.015, 0.042, sh(col.shutter, 0.6)); }
      });
    }
    /* Mauer über dem Rundbogen */
    if (arch && o.wallTop > y1 + 0.004) {
      const c = sh(m.col, 1 + (o.r[2] - 0.5) * 0.06), TL = F.P(x0, o.wallTop, 0), TR = F.P(x1, o.wallTop, 0), half = AN / 2;
      for (let k = 0; k < half; k++) gW.tri(TL, F.P(ap[k][0], ap[k][1], 0), F.P(ap[k + 1][0], ap[k + 1][1], 0), c, F.N);
      for (let k = half; k < AN; k++) gW.tri(TR, F.P(ap[k][0], ap[k][1], 0), F.P(ap[k + 1][0], ap[k + 1][1], 0), c, F.N);
      gW.tri(TL, F.P(ap[half][0], ap[half][1], 0), TR, c, F.N);
    }
  }

  /* Geländer: entlang u (vorne bei w = wf) und optional an den Seiten */
  function railing(F, u0, u1, wf, vb, sides) {
    const h = 1.0, t = 0.045, rc = col.rail, rt = p.railType;
    if (rt === "massiv") {
      fbox(gW, F, u0, u1, vb, vb + h, wf - 0.1, wf, col.balc, 0);
      if (sides) { fbox(gW, F, u0, u0 + 0.1, vb, vb + h, 0, wf - 0.1, col.balc, 1); fbox(gW, F, u1 - 0.1, u1, vb, vb + h, 0, wf - 0.1, col.balc, 1); }
      return;
    }
    fbox(gM, F, u0, u1, vb + h - t, vb + h, wf - t, wf, rc, 0);
    fbox(gM, F, u0, u0 + t, vb, vb + h - t, wf - t, wf, rc, 4); fbox(gM, F, u1 - t, u1, vb, vb + h - t, wf - t, wf, rc, 4);
    if (sides) { fbox(gM, F, u0, u0 + t, vb + h - t, vb + h, 0, wf - t, rc, 1); fbox(gM, F, u1 - t, u1, vb + h - t, vb + h, 0, wf - t, rc, 1); }
    if (rt === "glas") {
      const gc = sh(col.glass, 1.5);
      fq(gG, F, u0 + t, vb + 0.06, u1 - t, vb + h - t, wf - t / 2, gc);
      if (sides) [u0 + t / 2, u1 - t / 2].forEach((u, i) => gG.quad(F.P(u, vb + 0.06, 0.02), F.P(u, vb + 0.06, wf - t), F.P(u, vb + h - t, wf - t), F.P(u, vb + h - t, 0.02), gc, V.mul(F.U, i ? 1 : -1)));
      return;
    }
    fbox(gM, F, u0, u1, vb + 0.08, vb + 0.08 + t, wf - t, wf, rc, 0);
    const sp = det ? 0.13 : 0.32, n = Math.max(1, Math.round((u1 - u0) / sp));
    for (let i = 1; i < n; i++) { const x = u0 + (u1 - u0) * i / n; fbox(gM, F, x - 0.012, x + 0.012, vb + 0.08 + t, vb + h - t, wf - 0.033, wf - 0.012, rc, 1 | 2 | 4); }
    if (sides) {
      const ns = Math.max(1, Math.round(wf / sp));
      fbox(gM, F, u0, u0 + t, vb + 0.08, vb + 0.08 + t, 0, wf - t, rc, 1); fbox(gM, F, u1 - t, u1, vb + 0.08, vb + 0.08 + t, 0, wf - t, rc, 1);
      for (let i = 1; i < ns; i++) { const w = wf * i / ns; [u0 + 0.01, u1 - 0.035].forEach((u) => fbox(gM, F, u, u + 0.025, vb + 0.08 + t, vb + h - t, w - 0.012, w + 0.012, rc, 2 | 4)); }
    }
  }

  function balcAt(s, f, b) {
    if (p.balcType === "none" || f < p.balcFrom) return null;
    const ok = p.balcSides === "all" || (p.balcSides === "frontback" ? s % 2 === 0 : s === 0);
    if (!ok || p.facade === "glas" && p.balcType === "franz") return null;
    if (fireOn && s === fireSide && (b === fireSb || b === fireSb + 1)) return null;
    if (p.balcType === "galerie") return "galerie";
    const ev = Math.round(p.balcEvery); if ((b + balcOff) % ev !== 0) return null;
    return rng(hash(seedW, 70000 + s * 1000 + b))() < p.balcChance ? p.balcType : null;
  }

  /* ---------- Obergeschosse ---------- */
  for (let s = 0; s < 4; s++) {
    const F = FAC[s], nb = nbOf(s), len = F.len;
    for (let f = 1; f < NF; f++) {
      const f0 = gfH + (f - 1) * fh, f1 = f0 + fh;
      if (p.facade === "glas") {   /* Vorhangfassade */
        const sp = Math.min(0.9, fh * 0.3), r = rng(hash(seedW, 30000 + s * 1000 + f));
        fq(gW, F, 0, f0, len, f0 + sp, 0, sh(col.facade, 1 + (r() - 0.5) * 0.05));
        for (let b = 0; b < nb; b++) fq(gG, F, b * bw, f0 + sp, (b + 1) * bw, f1, -0.02, glassCol(r(), r()));
        const fc = col.frame;
        for (let b = 0; b <= nb; b++) { const x = clamp(b * bw, 0.04, len - 0.04); fbox(gT, F, x - 0.04, x + 0.04, f0 + sp, f1, -0.02, 0.06, fc); if (det && b < nb) fbox(gT, F, (b + 0.5) * bw - 0.025, (b + 0.5) * bw + 0.025, f0 + sp, f1, -0.02, 0.04, fc); }
        fbox(gT, F, 0, len, f0 + sp - 0.04, f0 + sp + 0.04, -0.02, 0.06, fc);
      }
      if (p.balcType === "galerie" && balcAt(s, f, -1) === "galerie") {
        fbox(gT, F, 0, len, f0 - 0.16, f0 + 0.02, 0, p.balcD, col.balc, 1);
        railing(F, 0.02, len - 0.02, p.balcD, f0 + 0.02, true);
      }
      for (let b = 0; b < nb; b++) {
        const b0 = b * bw, b1 = b0 + bw, cx = b0 + bw / 2, rr = rng(hash(seedW, s * 100000 + f * 1000 + b));
        const R6 = [rr(), rr(), rr(), rr(), rr(), rr(), rr(), rr()];
        const bt = balcAt(s, f, b), door = !!bt, band = p.winType === "band";
        if (p.facade !== "glas") {
          let ww = band ? bw : bw * p.winW, wh = fh * p.winH, y0 = f0 + (fh - wh) * 0.55, y1 = y0 + wh;
          if (door) { if (!band) ww = Math.max(ww, Math.min(0.95, bw * 0.9)); y0 = f0 + 0.04; y1 = Math.max(y1, f0 + Math.min(fh - 0.32, 2.25)); }
          y1 = Math.min(y1, f1 - 0.12);
          const x0 = band ? b0 : cx - ww / 2, x1 = band ? b1 : cx + ww / 2;
          if (!band) { wallPiece(F, b0, f0, x0, f1, mat, false, R6[2], true); wallPiece(F, x1, f0, b1, f1, mat, false, R6[3], true); }
          wallPiece(F, x0, f0, x1, y0, mat, false, R6[4], true);
          if (!(p.winType === "bogen" && !door)) wallPiece(F, x0, y1, x1, f1, mat, false, R6[5], false);
          opening(F, x0, x1, y0, y1, { type: door ? "hoch" : p.winType, door: false, balconyDoor: door, mat: mat, r: R6, shutter: R6[6] < p.shutters, wallTop: f1, mull: band && det ? [cx] : null });
          /* Klimagerät unter dem Fenster, Lüftungsgitter daneben */
          if (!door && R6[7] < p.wallAC && y0 - f0 > 0.75) {
            const a0 = cx - 0.34, a1 = cx + 0.34, v1 = y0 - 0.12, v0 = v1 - 0.45, ac = sh(col.metal, 1.25);
            fbox(gM, F, a0, a1, v0, v1, 0, 0.38, ac);
            if (det) for (let k = 1; k < 5; k++) fq(gM, F, a0 + 0.05, v0 + (v1 - v0) * k / 5 - 0.012, a1 - 0.05, v0 + (v1 - v0) * k / 5 + 0.012, 0.381, sh(col.metal, 0.6));
          }
          if (!band && rr() < p.wallVents && b1 - x1 > 0.55) {
            const a0 = x1 + 0.16, a1 = a0 + 0.3, v1 = y1 - 0.05, v0 = v1 - 0.3;
            fbox(gM, F, a0, a1, v0, v1, 0, 0.03, sh(col.metal, 1.1));
            if (det) for (let k = 1; k < 4; k++) fq(gM, F, a0 + 0.03, v0 + (v1 - v0) * k / 4 - 0.015, a1 - 0.03, v0 + (v1 - v0) * k / 4 + 0.015, 0.031, DARK);
          }
          if (bt === "franz") railing(F, x0 + 0.02, x1 - 0.02, 0.06, y0, false);
        }
        if (bt === "krag") {
          const bwid = bw * p.balcW, u0 = cx - bwid / 2, u1 = cx + bwid / 2;
          fbox(gT, F, u0, u1, f0 - 0.16, f0 + 0.02, 0, p.balcD, col.balc, 1);
          railing(F, u0 + 0.02, u1 - 0.02, p.balcD, f0 + 0.02, true);
        }
      }
    }
    /* Geschossbänder, Lisenen, Kranzgesims */
    if (p.belts && p.facade !== "glas") for (let f = 2; f < NF; f++) { const v = gfH + (f - 1) * fh; fbox(gT, F, -0.07, len + 0.07, v - 0.06, v + 0.06, 0, 0.06, col.accent); }
    const ln = Math.round(p.lisenen);
    if (ln > 0 && p.facade !== "glas") for (let k = 0; k <= nb; k += ln) { const u = k * bw, a = Math.max(0, u - 0.17), b = Math.min(len, u + 0.17); fbox(gW, F, a, b, gfH, H, 0, 0.07, sh(col.facade, 0.93)); }
    if (p.cornice) { fbox(gT, F, -0.25, len + 0.25, H - 0.34, H - 0.2, 0, 0.16, col.accent); fbox(gT, F, -0.34, len + 0.34, H - 0.2, H - 0.04, 0, 0.3, col.accent); }
  }

  /* ---------- Erdgeschoss ---------- */
  const ebFront = p.entrance === "keine" ? -1 : p.entrance === "links" ? 0 : p.entrance === "rechts" ? NB[0] - 1 : Math.floor(NB[0] / 2);
  for (let s = 0; s < 4; s++) {
    const F = FAC[s], nb = nbOf(s), len = F.len, style = s === 0 || p.gfAllSides ? p.gfType : "wieoben", eb = s === 0 ? ebFront : -1;
    const shopTop = Math.min(gfH * 0.8, gfH - 0.5);
    for (let b = 0; b < nb; b++) {
      const b0 = b * bw, b1 = b0 + bw, cx = b0 + bw / 2, rr = rng(hash(seedW, 90000 + s * 1000 + b)), R6 = [rr(), rr(), rr(), rr(), rr(), rr(), rr(), rr()];
      const pl = p.plinth, plinthSeg = (a, c) => { if (pl > 0.01 && c - a > 0.004) fbox(gW, F, a, c, 0, pl, 0, 0.05, sh(col.plinth, 1 + (R6[5] - 0.5) * 0.06), 1); };
      const pa = b === 0 ? -0.05 : b0, pb = b === nb - 1 ? b1 + 0.05 : b1;
      let x0, x1, y0, y1, o = { mat: gfMat, r: R6 };
      if (b === eb) {
        const dw = Math.min(bw * 0.72, 2.3); x0 = cx - dw / 2; x1 = cx + dw / 2; y0 = 0.02; y1 = Math.max(2.3, Math.min(gfH - 0.45, 3.4));
        o.door = true; o.doorTop = Math.min(2.45, y1); o.noSurround = true;
        fbox(gT, F, x0 - 0.35, x1 + 0.35, 0, 0.16, 0, 0.55, sh(STONE, 1.05), 1); if (det) fbox(gT, F, x0 - 0.2, x1 + 0.2, 0, 0.08, 0.55, 0.85, sh(STONE, 0.95), 1);
        if (p.canopy === "eingang" || p.canopy === "markisen") {
          const cy = y1 + 0.15; fbox(gT, F, x0 - 0.6, x1 + 0.6, cy, cy + 0.16, 0, 1.5, col.canopy, 1);
          if (det) [x0 - 0.4, x1 + 0.4].forEach((u) => gM.beam(F.P(u, cy + 1.0, 0.02), F.P(u, cy + 0.16, 1.4), F.U, 0.035, 0.035, col.metal));
        }
      } else if (style === "laden") {
        const shopDoor = R6[3] < 0.28 && Math.abs(b - eb) > 1;
        x0 = cx - bw * 0.42; x1 = cx + bw * 0.42; y0 = shopDoor ? 0.04 : Math.max(0.35, pl + 0.05); y1 = shopTop;
        o.shop = true; o.door = shopDoor;
        if (p.signs) {
          const sc = p.vary > 0 ? SIGN[(Math.floor(R6[4] * 8) + signShift) % 8] : col.canopy, sv0 = y1 + 0.1, sv1 = Math.min(gfH - 0.2, sv0 + 0.5);
          if (sv1 - sv0 > 0.15) { fbox(gT, F, b0 + 0.18, b1 - 0.18, sv0, sv1, 0, 0.07, sc); if (det) fbox(gT, F, cx - bw * 0.22, cx + bw * 0.22, sv0 + (sv1 - sv0) * 0.3, sv1 - (sv1 - sv0) * 0.3, 0.07, 0.085, sh(sc, 2.6)); }
        }
        if (p.canopy === "markisen") {
          const yt = y1 + 0.06, yb = y1 - 0.5, wf = 1.0, a0 = x0 - 0.08, a1 = x1 + 0.08, n = det ? Math.max(2, Math.round((a1 - a0) / 0.35)) : 1, light = sh(col.canopy, 2.2);
          for (let i = 0; i < n; i++) {
            const u0 = a0 + (a1 - a0) * i / n, u1 = a0 + (a1 - a0) * (i + 1) / n, c = i % 2 ? light : col.canopy;
            gT.quad(F.P(u0, yt, 0.02), F.P(u1, yt, 0.02), F.P(u1, yb, wf), F.P(u0, yb, wf), c, V.add(Y, F.N));
            fq(gT, F, u0, yb - 0.22, u1, yb, wf, c);
          }
          [a0, a1].forEach((u, i) => gT.tri(F.P(u, yt, 0.02), F.P(u, yb, wf), F.P(u, yb, 0.02), col.canopy, V.mul(F.U, i ? 1 : -1)));
        }
      } else if (style === "geschlossen") {
        if (b % 3 === 1) { x0 = cx - Math.min(1.35, bw * 0.42); x1 = cx + Math.min(1.35, bw * 0.42); y0 = 0.02; y1 = Math.min(gfH - 0.5, 3.0); o.door = true; o.roll = true; o.noSurround = true; }
        else { x0 = cx - bw * 0.25; x1 = cx + bw * 0.25; y0 = gfH * 0.58; y1 = gfH * 0.84; o.type = p.winType === "bogen" ? "bogen" : "einfach"; }
      } else {
        const band = p.winType === "band", wh = Math.min(gfH - 0.7, fh * p.winH * gfH / fh);
        x0 = band ? b0 : cx - bw * p.winW / 2; x1 = band ? b1 : cx + bw * p.winW / 2;
        y0 = Math.max(pl + 0.3, (gfH - wh) * 0.55); y1 = Math.min(y0 + wh, gfH - 0.3); o.type = p.winType; o.shutter = R6[6] < p.shutters;
        if (band && det) o.mull = [cx];
      }
      if (!o.type) o.type = "einfach";
      o.wallTop = gfH;
      const band = !o.door && !o.shop && o.type === "band";
      if (!band) { wallPiece(F, b0, 0, x0, gfH, gfMat, true, R6[0], true); wallPiece(F, x1, 0, b1, gfH, gfMat, true, R6[1], true); }
      wallPiece(F, x0, 0, x1, y0, gfMat, true, R6[2], true);
      if (!(o.type === "bogen" && !o.door && !o.shop)) wallPiece(F, x0, y1, x1, gfH, gfMat, true, R6[3], false);
      opening(F, x0, x1, y0, y1, o);
      if (y0 > pl + 0.01) plinthSeg(pa, pb); else { plinthSeg(pa, x0); plinthSeg(x1, pb); }
    }
    if (p.gfBand) fbox(gT, F, -0.08, len + 0.08, gfH - 0.14, gfH + 0.06, 0, 0.1, col.accent);
    if (s === 0 && p.canopy === "durchgehend") {
      const cy = gfH - 0.55; fbox(gT, F, 0.1, len - 0.1, cy, cy + 0.15, 0, 1.8, col.canopy, 1); fbox(gT, F, 0.1, len - 0.1, cy - 0.22, cy, 1.72, 1.8, sh(col.canopy, 0.8), 1);
      if (det) for (let k = 1; k < nb; k += 2) gM.beam(F.P(k * bw, gfH + 0.7, 0.02), F.P(k * bw, cy + 0.15, 1.7), F.U, 0.04, 0.04, col.metal);
    }
  }

  /* ---------- Dach ---------- */
  const tn = Math.tan(p.pitch * DEG), rt = p.roof, short = Math.min(W, D), alongX = W >= D;
  let roofY = () => H, eaves = [], eaveY = H, ohU = 0;
  function frustum(o, i, yb, yt, c, gable) {
    const P = [[o[0], yb, o[3]], [o[1], yb, o[3]], [o[1], yb, o[2]], [o[0], yb, o[2]]], Q = [[i[0], yt, i[3]], [i[1], yt, i[3]], [i[1], yt, i[2]], [i[0], yt, i[2]]];
    const N = [[0, 0.6, 1], [1, 0.6, 0], [0, 0.6, -1], [-1, 0.6, 0]];
    for (let s = 0; s < 4; s++) {
      if (gable === "x" && s % 2 === 1 || gable === "z" && s % 2 === 0) continue;
      const a = P[s], b = P[(s + 1) % 4], qa = Q[s], qb = Q[(s + 1) % 4];
      if (V.len(V.sub(qa, qb)) < 1e-6) gR.tri(a, b, qa, c, N[s]); else gR.quad(a, b, qb, qa, c, N[s]);
    }
  }
  if (rt === "flach") {
    gR.quad([-W / 2, H, D / 2], [W / 2, H, D / 2], [W / 2, H, -D / 2], [-W / 2, H, -D / 2], col.roof, Y);
    const ph = p.parapet;
    if (ph > 0.02) for (let s = 0; s < 4; s++) {
      const F = FAC[s];
      fbox(gW, F, 0, F.len, H, H + ph, -0.25, 0, sh(col.facade, 0.97), 0);
      fbox(gT, F, -0.04, F.len + 0.04, H + ph, H + ph + 0.06, -0.3, 0.05, col.accent, 2);
    }
    roofY = () => H; eaveY = H + ph;
  } else if (rt === "sattel" || rt === "walm") {
    const oh = p.overhang, yb = H - tn * oh, yt = H + tn * short / 2, x0 = -W / 2 - oh, x1 = W / 2 + oh, z0 = -D / 2 - oh, z1 = D / 2 + oh;
    const L = rt === "walm" ? Math.abs(W - D) / 2 : null;
    const inner = rt === "sattel" ? (alongX ? [x0, x1, 0, 0] : [0, 0, z0, z1]) : (alongX ? [-L, L, 0, 0] : [0, 0, -L, L]);
    frustum([x0, x1, z0, z1], inner, yb, yt, col.roof, rt === "sattel" ? (alongX ? "x" : "z") : null);
    if (rt === "sattel") {
      if (alongX) [-1, 1].forEach((sg) => gW.tri([sg * W / 2, H, -D / 2], [sg * W / 2, H, D / 2], [sg * W / 2, yt, 0], col.facade, [sg, 0, 0]));
      else [-1, 1].forEach((sg) => gW.tri([-W / 2, H, sg * D / 2], [W / 2, H, sg * D / 2], [0, yt, sg * D / 2], col.facade, [0, 0, sg]));
      roofY = alongX ? (x, z) => yt - tn * Math.abs(z) : (x, z) => yt - tn * Math.abs(x);
      eaves = alongX ? [0, 2] : [1, 3];
    } else {
      roofY = alongX ? (x, z) => Math.min(yt - tn * Math.abs(z), yt - tn * (Math.abs(x) - L)) : (x, z) => Math.min(yt - tn * Math.abs(x), yt - tn * (Math.abs(z) - L));
      eaves = [0, 1, 2, 3];
    }
    eaveY = yb; ohU = oh;
  } else if (rt === "pult") {
    const oh = p.overhang, yf = H - tn * oh, yk = H + tn * (D + oh);
    gR.quad([-W / 2 - oh, yf, D / 2 + oh], [W / 2 + oh, yf, D / 2 + oh], [W / 2 + oh, yk, -D / 2 - oh], [-W / 2 - oh, yk, -D / 2 - oh], col.roof, [0, 1, 0.3]);
    [-1, 1].forEach((sg) => gW.tri([sg * W / 2, H, D / 2], [sg * W / 2, H, -D / 2], [sg * W / 2, H + tn * D, -D / 2], col.facade, [sg, 0, 0]));
    gW.quad([-W / 2, H, -D / 2], [W / 2, H, -D / 2], [W / 2, H + tn * D, -D / 2], [-W / 2, H + tn * D, -D / 2], col.facade, [0, 0, -1]);
    roofY = (x, z) => H + tn * (D / 2 - z); eaves = [0]; eaveY = yf; ohU = oh;
  } else if (rt === "mansarde") {
    const mh = Math.min(3.2, fh * 1.05), st = Math.tan(72 * DEG), ins = mh / st, oh = Math.min(p.overhang, 0.35), yb = H - st * oh;
    const ix0 = -W / 2 + ins, ix1 = W / 2 - ins, iz0 = -D / 2 + ins, iz1 = D / 2 - ins;
    frustum([-W / 2 - oh, W / 2 + oh, -D / 2 - oh, D / 2 + oh], [ix0, ix1, iz0, iz1], yb, H + mh, sh(col.roof, 0.95), null);
    const up = Math.tan(Math.min(p.pitch, 25) * DEG), hs = Math.max(0, Math.min(ix1 - ix0, iz1 - iz0) / 2), L = Math.abs((ix1 - ix0) - (iz1 - iz0)) / 2, yt = H + mh + up * hs;
    frustum([ix0, ix1, iz0, iz1], alongX ? [-L, L, 0, 0] : [0, 0, -L, L], H + mh, yt, col.roof, null);
    /* Gauben im steilen Teil: ein Fenster je Achse vorne und hinten */
    if (det) [0, 2].forEach((s) => {
      const F = FAC[s];
      for (let b = 0; b < NB[0]; b++) {
        const cx = (b + 0.5) * bw, gw = Math.min(1.1, bw * 0.4), v0 = H + 0.45, v1 = Math.min(H + mh - 0.35, v0 + 1.4), wf = -(v0 - 0.1 - H) / st + 0.05;
        fbox(gW, F, cx - gw / 2 - 0.12, cx + gw / 2 + 0.12, v0 - 0.1, v1 + 0.15, -ins, wf, sh(col.roof, 0.9), 1);
        fq(gG, F, cx - gw / 2, v0, cx + gw / 2, v1, wf + 0.01, glassCol(rng(hash(seedW, 5000 + s * 100 + b))(), 0.5));
        fbox(gT, F, cx - gw / 2 - 0.16, cx + gw / 2 + 0.16, v1 + 0.15, v1 + 0.27, -ins, wf + 0.1, col.accent, 1);
      }
    });
    roofY = (x, z) => H + mh; eaves = [0, 1, 2, 3]; eaveY = yb; ohU = oh;
  }
  if (rt !== "flach" && p.cornice) eaveY = Math.min(eaveY, H - 0.05);

  /* ---------- Regenrinnen und Fallrohre ---------- */
  if (p.gutters) {
    const pr = 0.055, n = det ? 6 : 4, mc = col.metal, pe = Math.round(p.pipeEvery);
    const pipeAt = (F, u, top, wt) => {
      const pts = [F.P(u, top, wt), F.P(u, top - 0.35, 0.13), F.P(u, 0.32, 0.13), F.P(u, 0.06, 0.32)];
      if (wt <= 0.14) pts.splice(0, 2, F.P(u, top, 0.13));
      gM.pipe(pts, pr, n, mc);
      if (det) for (let y = 1.2; y < top - 0.6; y += 2.4) fbox(gM, F, u - 0.07, u + 0.07, y, y + 0.05, 0, 0.13, sh(mc, 0.8));
    };
    for (let s = 0; s < 4; s++) {
      const F = FAC[s], nb = nbOf(s), len = F.len, us = [];
      const isEave = rt === "flach" ? true : eaves.indexOf(s) >= 0;
      if (!isEave) continue;
      if (rt !== "flach" || s % 2 === 0) us.push(0.35, len - 0.35);
      if (pe > 0) for (let k = pe; k < nb; k += pe) us.push(k * bw + (s === 0 && k === ebFront ? bw * 0.5 : 0) + (s === 0 && k === ebFront + 1 ? 0.35 : 0));
      if (fireOn && s === fireSide) { const a = fireSb * bw, b = (fireSb + 2) * bw; for (let i = us.length - 1; i >= 0; i--) if (us[i] > a - 0.2 && us[i] < b + 0.2) us.splice(i, 1); }
      if (rt === "flach") {
        us.forEach((u) => { fbox(gM, F, u - 0.16, u + 0.16, H - 0.3, H - 0.02, 0, 0.24, sh(mc, 0.9)); pipeAt(F, u, H - 0.3, 0.12); });
      } else {
        const ge = eaveY;
        fbox(gM, F, -ohU, len + ohU, ge - 0.15, ge - 0.02, ohU - 0.02, ohU + 0.13, mc, 0);
        us.forEach((u) => pipeAt(F, u, ge - 0.1, ohU + 0.06));
      }
    }
  }

  /* ---------- Feuerleiter ---------- */
  if (fireOn) {
    const F = FAC[fireSide], u0 = fireSb * bw + 0.15, u1 = (fireSb + 2) * bw - 0.15, pd = 1.25, fc = col.fire;
    const lv = (f) => gfH + (f - 1) * fh;
    for (let f = 1; f < NF; f++) {
      const y = lv(f);
      fbox(gM, F, u0, u1, y - 0.06, y, 0.02, pd, fc, 1);
      const h = 1.0, t = 0.04;
      fbox(gM, F, u0, u1, y + h - t, y + h, pd - t, pd, fc, 0); fbox(gM, F, u0, u1, y + 0.45, y + 0.45 + t, pd - t, pd, fc, 0);
      [u0, u1 - t].forEach((u) => { fbox(gM, F, u, u + t, y + h - t, y + h, 0.02, pd, fc, 1); fbox(gM, F, u, u + t, y, y + h, pd - t, pd, fc, 4); });
      const sp = det ? 0.2 : 0.55, nn = Math.round((u1 - u0) / sp);
      for (let i = 1; i < nn; i++) { const x = u0 + (u1 - u0) * i / nn; fbox(gM, F, x - 0.01, x + 0.01, y, y + h - t, pd - 0.03, pd - 0.01, fc, 1 | 2 | 4); }
      if (det) [u0 + 0.25, u1 - 0.25].forEach((u) => gM.beam(F.P(u, y - 0.9, 0.02), F.P(u, y - 0.06, pd - 0.15), F.U, 0.04, 0.04, fc));
    }
    for (let f = 1; f < NF - 1; f++) {
      const yA = lv(f), yB = lv(f + 1), dir = f % 2 ? 1 : -1, ua = dir > 0 ? u0 + 0.35 : u1 - 0.35, ub = ua + dir * ((u1 - u0) - 0.7);
      const wa = pd * 0.42, wb = pd - 0.08, side = F.N;
      [wa, wb].forEach((w) => gM.beam(F.P(ua, yA, w), F.P(ub, yB, w), side, 0.04, 0.2, fc));
      if (det) {
        const n = Math.max(4, Math.round((yB - yA) / 0.22));
        for (let k = 1; k < n; k++) { const t = k / n, u = ua + (ub - ua) * t, y = yA + (yB - yA) * t; fbox(gM, F, u - 0.11, u + 0.11, y - 0.03, y, wa, wb, fc, 1); }
      } else gM.quad(F.P(ua, yA, wa), F.P(ub, yB, wa), F.P(ub, yB, wb), F.P(ua, yA, wb), fc, Y);
      gM.beam(F.P(ua, yA + 0.95, wb), F.P(ub, yB + 0.95, wb), side, 0.035, 0.035, fc);
    }
    /* Leiter nach unten (endet über dem Gehweg) und zum Dach */
    const ladder = (u, ya, yb, w) => {
      [u - 0.22, u + 0.22].forEach((x) => fbox(gM, F, x - 0.02, x + 0.02, ya, yb, w - 0.02, w + 0.02, fc, 0));
      const n = Math.round((yb - ya) / (det ? 0.3 : 0.6)); for (let k = 1; k < n; k++) { const y = ya + (yb - ya) * k / n; fbox(gM, F, u - 0.22, u + 0.22, y - 0.015, y + 0.015, w - 0.015, w + 0.015, fc, 0); }
    };
    ladder(u0 + 0.6, Math.max(1.8, gfH - 2.0), gfH + 0.9, pd - 0.25);
    if (rt === "flach") ladder(u1 - 0.6, lv(NF - 1), H + p.parapet + 0.9, pd * 0.25);
  }

  /* ---------- Dach-Assets ---------- */
  const RA = rng(hash(seedW, 9));
  if (rt === "flach") {
    const m = 0.9, gx0 = -W / 2 + m, gz0 = -D / 2 + m, cw = 0.5, nx = Math.max(0, Math.floor((W - 2 * m) / cw)), nz = Math.max(0, Math.floor((D - 2 * m) / cw));
    const occ = new Uint8Array(nx * nz);
    const place = (sx, sz, tries) => {
      const ax = Math.ceil(sx / cw), az = Math.ceil(sz / cw);
      if (ax > nx || az > nz) return null;
      for (let t = 0; t < (tries || 40); t++) {
        const ix = Math.floor(RA() * (nx - ax + 1)), iz = Math.floor(RA() * (nz - az + 1)); let ok = true;
        for (let a = 0; a < ax && ok; a++) for (let c = 0; c < az; c++) if (occ[(iz + c) * nx + ix + a]) { ok = false; break; }
        if (!ok) continue;
        for (let a = 0; a < ax; a++) for (let c = 0; c < az; c++) occ[(iz + c) * nx + ix + a] = 1;
        return [gx0 + (ix + ax / 2) * cw, gz0 + (iz + az / 2) * cw];
      }
      return null;
    };
    const y0 = H;
    if (p.roofHut) { const q = place(3.4, 2.8); if (q) {
      const [x, z] = q, hh = 2.7; gW.box(x - 1.5, y0, z - 1.2, x + 1.5, y0 + hh, z + 1.2, sh(col.facade, 0.95), 2);
      gT.box(x - 1.65, y0 + hh, z - 1.35, x + 1.65, y0 + hh + 0.14, z + 1.35, col.accent, 0);
      gT.box(x - 0.45, y0, z + 1.2, x + 0.45, y0 + 2.1, z + 1.24, col.door, 2);
    } }
    if (p.waterTank) { const q = place(3.0, 3.0); if (q) {
      const [x, z] = q, lh = 2.1, r = 1.3, th = 2.5, n = det ? 12 : 8;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => gT.box(x + a * 0.95 - 0.08, y0, z + c * 0.95 - 0.08, x + a * 0.95 + 0.08, y0 + lh, z + c * 0.95 + 0.08, sh(WOOD, 0.7), 2));
      if (det) { gM.beam([x - 0.95, y0 + 0.3, z - 0.95], [x + 0.95, y0 + lh - 0.2, z + 0.95], [0, 1, 0], 0.04, 0.04, col.metal); gM.beam([x + 0.95, y0 + 0.3, z - 0.95], [x - 0.95, y0 + lh - 0.2, z + 0.95], [0, 1, 0], 0.04, 0.04, col.metal); }
      gT.box(x - 1.2, y0 + lh, z - 1.2, x + 1.2, y0 + lh + 0.12, z + 1.2, sh(WOOD, 0.8), 0);
      gT.cyl([x, y0 + lh + 0.12, z], [x, y0 + lh + 0.12 + th, z], r, n, WOOD, true);
      if (det) [0.35, 1.25, 2.15].forEach((h) => gM.cyl([x, y0 + lh + 0.12 + h, z], [x, y0 + lh + 0.18 + h, z], r + 0.03, n, sh(col.metal, 0.6), false));
      gR.m.tube([[x, y0 + lh + 0.12 + th, z], [x, y0 + lh + 0.12 + th + 0.9, z]], [r + 0.1, 0.0], n, () => sh(WOOD, 0.75), { apex: true, cap: true });
    } }
    for (let i = 0; i < Math.round(p.acUnits); i++) { const q = place(1.5, 1.9); if (!q) break;
      const [x, z] = q, ac = sh(col.metal, 1.3), hh = 1.05;
      gM.box(x - 0.6, y0, z - 0.8, x + 0.6, y0 + hh, z + 0.8, ac, 2);
      if (det) { [-0.38, 0.38].forEach((dz) => gM.cyl([x, y0 + hh, z + dz], [x, y0 + hh + 0.02, z + dz], 0.3, 8, DARK, false)); for (let k = 1; k < 5; k++) gM.box(x + 0.6, y0 + hh * k / 5 - 0.02, z - 0.7, x + 0.62, y0 + hh * k / 5 + 0.02, z + 0.7, sh(col.metal, 0.55), 0); }
    }
    for (let i = 0; i < Math.round(p.vents); i++) { const q = place(0.6, 0.6, 20); if (!q) break;
      const [x, z] = q, hh = 0.55 + RA() * 0.8, n = det ? 8 : 6, vc = sh(col.metal, 1.1);
      gM.cyl([x, y0, z], [x, y0 + hh, z], 0.11, n, vc, false);
      if (RA() < 0.5) gM.cyl([x, y0 + hh + 0.1, z], [x, y0 + hh + 0.2, z], 0.24, n, vc, true);
      else gM.pipe([[x, y0 + hh, z], [x + 0.25, y0 + hh + 0.22, z]], 0.11, n, vc);
    }
    for (let i = 0; i < Math.round(p.antennas); i++) { const q = place(1.0, 1.0, 20); if (!q) break;
      const [x, z] = q;
      if (RA() < 0.5) {
        const hh = 2.5 + RA() * 2.5; gM.cyl([x, y0, z], [x, y0 + hh, z], 0.035, 5, col.metal, false);
        [0.7, 0.88].forEach((k, j) => gM.box(x - 0.5 + j * 0.15, y0 + hh * k - 0.015, z - 0.015, x + 0.5 - j * 0.15, y0 + hh * k + 0.015, z + 0.015, col.metal, 0));
      } else {
        const a = RA() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), c = [x, y0 + 0.9, z];
        gM.cyl([x, y0, z], c, 0.04, 5, col.metal, false);
        gM.m.tube([V.add(c, [dx * 0.12, 0.1, dz * 0.12]), V.add(c, [-dx * 0.18, -0.05, -dz * 0.18])], [0.45, 0.04], det ? 10 : 7, () => sh(col.metal, 1.4), { cap: true, apex: false, capEnd: true });
      }
    }
    if (p.solar > 0) {
      const tilt = 25 * DEG, pw = 1.0, pl = 1.65, ay = [0, Math.cos(tilt), -Math.sin(tilt)], az = [0, Math.sin(tilt), Math.cos(tilt)];
      for (let iz = 0; iz + 4 <= nz; iz += 4) for (let ix = 0; ix + 2 <= nx; ix += 2) {
        if (RA() > p.solar) continue;
        let free = true; for (let a = 0; a < 2 && free; a++) for (let c = 0; c < 4; c++) if (occ[(iz + c) * nx + ix + a]) { free = false; break; }
        if (!free) continue;
        for (let a = 0; a < 2; a++) for (let c = 0; c < 4; c++) occ[(iz + c) * nx + ix + a] = 1;
        const x = gx0 + (ix + 1) * cw, z = gz0 + (iz + 2) * cw, c = [x, y0 + 0.45, z];
        gG.obox(c, [1, 0, 0], az, ay, pw / 2 - 0.03, 0.025, pl / 2, SOLAR, 0);
        if (det) { gM.box(x - 0.4, y0, z + 0.55, x - 0.35, y0 + 0.18, z + 0.6, col.metal, 2); gM.box(x + 0.35, y0, z + 0.55, x + 0.4, y0 + 0.18, z + 0.6, col.metal, 2); }
      }
    }
  }
  for (let i = 0; i < Math.round(p.chimneys); i++) {
    const x = (RA() - 0.5) * Math.max(0, W - 2.4), z = (RA() - 0.5) * Math.max(0, D - 2.4), ry = Math.max(roofY(x - 0.35, z - 0.35), roofY(x + 0.35, z + 0.35), roofY(x - 0.35, z + 0.35), roofY(x + 0.35, z - 0.35));
    const top = ry + (rt === "flach" ? 1.4 : 1.0), cc = sh(col.facade, 0.78);
    gW.box(x - 0.35, H - 0.1, z - 0.35, x + 0.35, top, z + 0.35, cc, 2);
    gT.box(x - 0.42, top, z - 0.42, x + 0.42, top + 0.12, z + 0.42, col.accent, 0);
  }

  const parts = [
    { name: "Fassade", mesh: gW.m.finish(true), rough: 0.92 },
    { name: "Glas", mesh: gG.m.finish(true), rough: 0.12, doubleSided: true },
    { name: "Rahmen und Details", mesh: gT.m.finish(true), rough: 0.75 },
    { name: "Dach", mesh: gR.m.finish(true), rough: 0.9, doubleSided: true },
    { name: "Metall", mesh: gM.m.finish(true), rough: 0.45, metal: 0.35 }
  ];
  return { parts: parts.filter((q) => q.mesh.idx.length) };
}

/* Griffe in der 3D-Ansicht: hoch = Stockwerke, X = Breite, Z = Tiefe (in ganzen Achsen) */
function handles(p) {
  const d = dims(p);
  return [
    { id: "floors", k: "floors", pos: [0, d.top + 0.5, 0], dir: [0, 1, 0], per: p.floorH, sym: false, color: 0x4f9a5b, l: L2("Stockwerke", "Floors") },
    { id: "bays", k: "bays", pos: [d.W / 2 + 0.6, d.H, 0], dir: [1, 0, 0], per: p.bayW, sym: true, color: 0xc0574a, l: L2("Achsen Breite", "Bays width") },
    { id: "baysZ", k: "baysZ", pos: [0, d.H, d.D / 2 + 0.6], dir: [0, 0, 1], per: p.bayW, sym: true, color: 0x4a74b8, l: L2("Achsen Tiefe", "Bays depth") }
  ];
}

registerEditor({
  id: "building", name: L2("Building Creator", "Building Creator"), version: "0.12",
  desc: L2("Prozedurale Stadthäuser: Stockwerke und Achsen per Pfeil ziehen, Fassaden, Fenster, Balkone, Erdgeschoss, Dach, Regenrinnen, Feuerleitern.", "Procedural city buildings: drag arrows for floors and bays, facades, windows, balconies, ground floor, roof, gutters, fire escapes."),
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 58V14h30v44zM40 58V26h14v32z" fill="currentColor"/><g fill="var(--c-card)"><rect x="16" y="20" width="6" height="7" rx="1"/><rect x="28" y="20" width="6" height="7" rx="1"/><rect x="16" y="33" width="6" height="7" rx="1"/><rect x="28" y="33" width="6" height="7" rx="1"/><rect x="21" y="46" width="8" height="12" rx="1"/><rect x="44" y="32" width="6" height="6" rx="1"/><rect x="44" y="44" width="6" height="6" rx="1"/></g></svg>',
  groups: [G.gen, G.size, G.fac, G.win, G.balc, G.gf, G.tech, G.roof, G.rass, G.col], params: PARAMS, presets: PRESETS, keep: ["seed", "detail"], build: build, handles: handles
});
