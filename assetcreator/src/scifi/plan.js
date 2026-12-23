// ===== scifi/plan.js · Baukasten: Bauteile, ihre Einstellungen und alle Werkzeuge auf dem Bauplan (seit v0.34) =====
// Ein Gebäude ist eine Liste von Bauteilen. Jedes Teil hat eigene Maße, Lage, Drehung und eigene Einstellungen. Wie es aussieht, baut bau.js mit den Formen des Styles.
// Teil = { id, a: Art, x, z (Mitte), y (Höhe über dem Boden oder über dem Teil darunter), g (Drehung in Grad), w, d, h, auf: id des Teils darunter oder 0, s: eigener Seed, … }
// Gespeichert werden nur Werte, die vom Standard abweichen. val(t, k) liest einen Wert samt Standard.
// Regel: Größe ändern heißt neu aufteilen (mehr Fensterfelder, mehr Stockwerke), nie strecken.
import { L2, clamp } from "ac/core.js";
import { TYPES, typById } from "ac/scifi/types.js";

const R = (k, g, de, en, min, max, step, def, u, show) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "", show: show });
const S = (k, g, de, en, def, opts, show) => ({ k: k, g: g, type: "select", l: L2(de, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })), show: show });
const B = (k, g, de, en, def, show) => ({ k: k, g: g, type: "bool", l: L2(de, en), def: def, show: show });

export const GRUPPEN = [
  { id: "form", l: L2("Größe und Grundform", "Size and base shape") },
  { id: "kante", l: L2("Schrägen, Überhang, Rücksprünge", "Slopes, overhang, setbacks") },
  { id: "dach", l: L2("Dach", "Roof") },
  { id: "fas", l: L2("Fassade und Fenster", "Facade and windows") },
  { id: "anb", l: L2("Details an der Wand", "Wall details") },
  { id: "eg", l: L2("Erdgeschoss und Eingänge", "Ground floor and entrances"), closed: true },
  { id: "look", l: L2("Farbe und Licht", "Colour and light"), closed: true },
  { id: "lage", l: L2("Lage und Drehung", "Position and rotation"), closed: true }
];
const SEITE = [["vorne", "Vorne", "Front"], ["rechts", "Rechts", "Right"], ["hinten", "Hinten", "Back"], ["links", "Links", "Left"]];
export const SEITEN = SEITE.map((s) => s[0]);
const W = (max, def, min) => R("w", "form", "Breite", "Width", min || 1.5, max, 0.5, def, " m"), D = (max, def, min) => R("d", "form", "Tiefe", "Depth", min || 1.5, max, 0.5, def, " m");
const LAGE = (un) => [R("x", "lage", "Lage links/rechts (X)", "Position left/right (X)", -250, 250, 0.25, 0, " m"), R("z", "lage", "Lage hinten/vorne (Z)", "Position back/front (Z)", -250, 250, 0.25, 0, " m"), R("y", "lage", "Höhe über dem Untergrund", "Height above the base", 0, 400, 0.25, 0, " m"), R("g", "lage", "Drehung", "Rotation", -180, 180, 5, 0, "°")].concat(un ? [S("un", "lage", "Stütze, wenn das Teil frei schwebt", "Support when the part floats", "auto", [["auto", "Automatisch", "Automatic"], ["frei", "Keine", "None"], ["streben", "Schräge Streben", "Diagonal struts"], ["saeulen", "Säulen bis zum Boden", "Columns to the ground"], ["traeger", "Gitterträger", "Truss"]])] : []);
const FARBE = S("fw", "look", "Farbe der Hülle", "Hull colour", "auto", [["auto", "Automatisch (leicht wechselnd)", "Automatic (slightly varying)"], ["hull", "Erste Hüllenfarbe", "First hull colour"], ["hull2", "Zweite Hüllenfarbe", "Second hull colour"], ["roof", "Dachfarbe", "Roof colour"], ["acc", "Akzentfarbe", "Accent colour"], ["tech", "Dunkle Technik", "Dark machinery"]]);
const LICHT = R("li", "look", "Helle Fenster (1 = wie im ganzen Gebäude)", "Lit windows (1 = same as whole building)", 0, 2.5, 0.05, 1);
const T01 = (k, g, de, en, def, show) => R(k, g, de, en, 0, 1, 0.01, def, "", show);
const FENSTER = [["auto", "Passend zum Style", "Matching the style"], ["schlitz", "Lange Schlitze", "Long slits"], ["klein", "Kleine Einzelfenster", "Small single windows"], ["hoch", "Hohe Fenster über mehrere Stockwerke", "Tall windows across floors"], ["raster", "Dichtes Raster", "Dense grid"], ["band", "Durchgehende Fensterbänder", "Continuous window bands"], ["gross", "Große Glasflächen", "Large glass areas"], ["lamellen", "Lamellen vor Glas", "Slats in front of glass"], ["misch", "Gemischt", "Mixed"], ["zu", "Geschlossen", "Closed"]];
const geschlossen = (t) => val(t, "fa") !== "zu";

export const ARTEN = {
  koerper: { name: L2("Baukörper", "Body"), kurz: L2("Körper", "Body"), icon: '<path d="M6 27V9l4-4h12l4 4v18z"/><path fill="var(--c-card)" d="M10 11h12v2H10zM10 16h12v2H10zM10 21h12v2H10z"/>', neu: { w: 12, d: 10, h: 10 }, felder: [
    W(160, 12), D(160, 10), R("f", "form", "Stockwerke", "Floors", 1, 120, 1, 3), R("h", "form", "Höhe", "Height", 1.5, 420, 0.1, 10, " m"), R("fh", "form", "Höhe je Stockwerk", "Height per floor", 2.4, 12, 0.1, 3.1, " m"), T01("ec", "form", "Ecken: scharf bis stark gebrochen", "Corners: sharp to heavily cut", 0.4),
    R("kv", "kante", "Oberkante vorne: Schräge (+) oder Überhang (−)", "Top edge front: slope (+) or overhang (−)", -10, 30, 0.25, 0, " m"), R("kr", "kante", "Oberkante rechts", "Top edge right", -10, 30, 0.25, 0, " m"), R("kh", "kante", "Oberkante hinten", "Top edge back", -10, 30, 0.25, 0, " m"), R("kl", "kante", "Oberkante links", "Top edge left", -10, 30, 0.25, 0, " m"), T01("kk", "kante", "Kantenbruch rundum", "Edge chamfer all round", 0.35),
    R("vj", "kante", "Nach oben schmaler (−: breiter)", "Narrower towards the top (−: wider)", -0.4, 0.8, 0.02, 0), R("dr", "kante", "In sich verdreht", "Twisted", -180, 180, 5, 0, "°"), R("st", "kante", "Rücksprünge (Stufen)", "Setbacks (steps)", 0, 8, 1, 0), R("sw", "kante", "Tiefe je Rücksprung", "Depth per setback", 0.25, 12, 0.25, 1.5, " m", (t) => val(t, "st") > 0),
    S("ss", "kante", "Rücksprung an", "Setback on", "alle", [["alle", "allen Seiten", "all sides"], ["laengs", "vorne und hinten", "front and back"], ["quer", "links und rechts", "left and right"]].concat(SEITE.map((s) => [s[0], "nur " + s[1].toLowerCase(), "only " + s[2].toLowerCase()])), (t) => val(t, "st") > 0), R("ab", "kante", "Dunkle Fuge alle … Stockwerke (0 = automatisch)", "Dark joint every … floors (0 = automatic)", 0, 24, 1, 0),
    S("da", "dach", "Dachform", "Roof shape", "auto", [["auto", "Passend zum Style", "Matching the style"], ["flach", "Flach mit Brüstung", "Flat with parapet"], ["terrasse", "Dachterrasse", "Roof terrace"], ["garten", "Dachgarten", "Roof garden"], ["stufen", "Abgestuft", "Stepped"], ["pult", "Einseitige Schräge", "Single slope"], ["sattel", "Zwei Schrägen", "Two slopes"], ["tonne", "Tonne / Bogen", "Barrel / arch"], ["zacken", "Sägezahn", "Sawtooth"], ["kuppel", "Kuppel", "Dome"], ["spitze", "Spitz zulaufend", "Pointed"]]),
    R("dh", "dach", "Dachhöhe (0 = automatisch)", "Roof height (0 = automatic)", 0, 60, 0.25, 0, " m", (t) => !/^(flach|terrasse|garten)$/.test(val(t, "da"))), S("di", "dach", "Dach zeigt nach", "Roof faces", "vorne", SEITE, (t) => /^(auto|pult|sattel|tonne|zacken)$/.test(val(t, "da"))), T01("dt", "dach", "Technik auf dem Dach", "Roof machinery", 0.45), R("an", "dach", "Antennen und Schüsseln", "Antennas and dishes", 0, 10, 1, 0), T01("so", "dach", "Solarflächen", "Solar panels", 0.2),
    S("fa", "fas", "Fensterart", "Window type", "auto", FENSTER), S("mu", "fas", "Anordnung", "Arrangement", "ruhig", [["ruhig", "Ruhig und symmetrisch", "Calm and symmetric"], ["spalten", "Wechselnde Spalten", "Alternating columns"], ["versetzt", "Versetzt je Stockwerk", "Staggered per floor"], ["wild", "Wild gemischt", "Wildly mixed"]], geschlossen), R("fb", "fas", "Breite je Fensterfeld", "Width per window bay", 1.4, 16, 0.1, 3.6, " m"), T01("fg", "fas", "Fenstergröße", "Window size", 0.5, geschlossen), T01("fd", "fas", "Wie viele Felder Fenster haben", "Share of bays with windows", 0.86, geschlossen), T01("ge", "fas", "Linien zwischen den Stockwerken", "Lines between the floors", 0.3),
    T01("ba", "anb", "Balkone", "Balconies", 0), T01("er", "anb", "Wohnkapseln und Erker", "Pods and bays", 0), T01("ri", "anb", "Senkrechte Rippen und Pfeiler", "Vertical ribs and pillars", 0.15), T01("pa", "anb", "Aufgesetzte Platten", "Applied plates", 0.15), T01("te", "anb", "Technik in der Wand", "Machinery in the wall", 0.12), T01("ro", "anb", "Rohre und Leitungen", "Pipes and cables", 0.15), T01("sc", "anb", "Leuchtschilder und Schrift", "Neon signs and lettering", 0), T01("gr", "anb", "Pflanzen", "Plants", 0),
    S("eg", "eg", "Erdgeschoss", "Ground floor", "eingang", [["eingang", "Eingang mit Fenstern", "Entrance with windows"], ["laeden", "Läden", "Shops"], ["tore", "Große Tore", "Large gates"], ["stuetzen", "Offen auf Stützen", "Open on pillars"], ["zu", "Geschlossen", "Closed"]]), S("es", "eg", "Eingang an", "Entrance on", "vorne", SEITE.concat([["beide", "vorne und hinten", "front and back"], ["alle", "allen Seiten", "all sides"]])), R("eh", "eg", "Höhe des Erdgeschosses", "Ground floor height", 2.6, 24, 0.1, 3.7, " m"), R("to", "eg", "Türen oder Tore je Seite", "Doors or gates per side", 1, 10, 1, 1), T01("of", "eg", "Geöffnet", "Open", 0)
  ].concat([FARBE, LICHT], LAGE(true)) },
  rund: { name: L2("Rundbau", "Round body"), kurz: L2("Rund", "Round"), icon: '<path d="M8 27V10a8 4 0 0116 0v17a8 3 0 01-16 0z"/><path fill="var(--c-card)" d="M11 14h10v2H11zM11 19h10v2H11z"/>', neu: { w: 10, d: 10, h: 12 }, felder: [
    W(160, 10), D(160, 10), R("f", "form", "Stockwerke", "Floors", 1, 120, 1, 4), R("h", "form", "Höhe", "Height", 1.5, 420, 0.1, 12, " m"), R("fh", "form", "Höhe je Stockwerk", "Height per floor", 2.4, 12, 0.1, 3.1, " m"), S("nk", "form", "Grundriss", "Footprint", "auto", [["auto", "Passend zum Style", "Matching the style"], ["rund", "Rund", "Round"], ["acht", "Achteck", "Octagon"], ["sechs", "Sechseck", "Hexagon"]]),
    R("fu", "kante", "Fuß schwingt aus", "Flared foot", 0, 1.5, 0.02, 0.06), R("ko", "kante", "Kopf kragt aus", "Flared head", -0.6, 1.5, 0.02, 0), R("ta", "kante", "Taille", "Waist", 0, 0.7, 0.01, 0), R("vj", "kante", "Nach oben schmaler", "Narrower towards the top", -0.4, 0.8, 0.02, 0),
    S("da", "dach", "Dachform", "Roof shape", "auto", [["auto", "Passend zum Style", "Matching the style"], ["flach", "Flach mit Brüstung", "Flat with parapet"], ["terrasse", "Dachterrasse", "Roof terrace"], ["kuppel", "Kuppel", "Dome"], ["teller", "Flacher Teller", "Flat saucer"], ["spitze", "Kegel", "Cone"]]), R("dh", "dach", "Dachhöhe (0 = automatisch)", "Roof height (0 = automatic)", 0, 60, 0.25, 0, " m", (t) => !/^(flach|terrasse)$/.test(val(t, "da"))), T01("dt", "dach", "Technik auf dem Dach", "Roof machinery", 0.4), R("an", "dach", "Antennen und Schüsseln", "Antennas and dishes", 0, 10, 1, 0),
    S("fa", "fas", "Fensterart", "Window type", "auto", FENSTER.filter((f) => /^(auto|band|klein|hoch|lamellen|misch|zu)$/.test(f[0]))), R("fb", "fas", "Breite je Fensterfeld", "Width per window bay", 1.4, 16, 0.1, 3, " m"), T01("fg", "fas", "Fenstergröße", "Window size", 0.5, geschlossen), T01("fd", "fas", "Wie viele Felder Fenster haben", "Share of bays with windows", 0.85, geschlossen), T01("ge", "fas", "Ringe zwischen den Stockwerken", "Rings between the floors", 0.4),
    T01("ri", "anb", "Senkrechte Rippen", "Vertical ribs", 0.2), T01("te", "anb", "Technik in der Wand", "Machinery in the wall", 0.1), T01("ro", "anb", "Rohre und Leitungen", "Pipes and cables", 0.1),
    S("eg", "eg", "Erdgeschoss", "Ground floor", "eingang", [["eingang", "Eingang", "Entrance"], ["tore", "Große Tore", "Large gates"], ["zu", "Geschlossen", "Closed"]]), S("es", "eg", "Eingang an", "Entrance on", "vorne", SEITE.concat([["beide", "vorne und hinten", "front and back"], ["alle", "allen Seiten", "all sides"]])), T01("of", "eg", "Geöffnet", "Open", 0)
  ].concat([FARBE, LICHT], LAGE(true)) },
  bruecke: { name: L2("Brücke", "Bridge"), kurz: L2("Brücke", "Bridge"), icon: '<path d="M2 12h28v7H2z"/><path fill="var(--c-card)" d="M5 14h4v3H5zM11 14h4v3h-4zM17 14h4v3h-4zM23 14h4v3h-4z"/><path d="M4 19l6 7 6-7 6 7 6-7" fill="none" stroke="currentColor" stroke-width="1.8"/>', neu: { w: 14, d: 3, h: 3.2, y: 8 }, felder: [
    R("w", "form", "Länge", "Length", 2, 160, 0.5, 14, " m"), D(30, 3), R("h", "form", "Höhe", "Height", 1, 20, 0.1, 3.2, " m"), S("ar", "form", "Bauart", "Construction", "zu", [["zu", "Geschlossener Gang", "Enclosed walkway"], ["offen", "Offener Steg", "Open footbridge"], ["rohre", "Rohrbrücke", "Pipe bridge"]]), T01("tr", "anb", "Gitterträger darunter", "Truss underneath", 0.6), T01("fd", "fas", "Fenster", "Windows", 0.9)
  ].concat([FARBE, LICHT], LAGE(true)) },
  plattform: { name: L2("Plattform", "Platform"), kurz: L2("Plattform", "Platform"), icon: '<path d="M8 9h16l6 5-6 5H8l-6-5z"/><path d="M13 19h6l2 9H11z"/><path fill="var(--c-card)" d="M13 11h1.600v2.200h2.800V11H19v6h-1.600v-2.200h-2.800V17H13z"/>', neu: { w: 12, d: 12, h: 1.2, y: 6 }, felder: [
    W(120, 12), D(120, 12), R("h", "form", "Dicke", "Thickness", 0.3, 12, 0.1, 1.2, " m"), S("fo", "form", "Form", "Shape", "auto", [["auto", "Passend zum Style", "Matching the style"], ["rund", "Rund", "Round"], ["acht", "Achteck", "Octagon"], ["eck", "Rechteck", "Rectangle"]]), S("mk", "form", "Oben drauf", "On top", "landung", [["landung", "Landefläche", "Landing pad"], ["terrasse", "Terrasse mit Geländer", "Terrace with railing"], ["dach", "Nichts (Vordach)", "Nothing (canopy)"], ["technik", "Technik", "Machinery"]]), T01("gr", "anb", "Pflanzen", "Plants", 0, (t) => val(t, "mk") === "terrasse")
  ].concat([FARBE], LAGE(true)) },
  tank: { name: L2("Tanks und Silos", "Tanks and silos"), kurz: L2("Tanks", "Tanks"), icon: '<path d="M5 26V10a4 3 0 018 0v16zM15 26V7a5 3 0 0110 0v19z"/>', neu: { w: 8, d: 3.5, h: 7, n: 2 }, felder: [
    W(120, 8), D(60, 3.5), R("h", "form", "Höhe", "Height", 1, 160, 0.25, 7, " m"), R("n", "form", "Anzahl nebeneinander", "Number side by side", 1, 16, 1, 2), S("ar", "form", "Art", "Kind", "tank", [["tank", "Gefasster Tank", "Banded tank"], ["zylinder", "Glatter Zylinder", "Smooth cylinder"], ["schlot", "Schornstein", "Smokestack"]]), T01("ro", "anb", "Rohre dazwischen", "Pipes in between", 0.6)
  ].concat(LAGE(false)) },
  mast: { name: L2("Mast, Antenne, Schild", "Mast, antenna, sign"), kurz: L2("Mast", "Mast"), icon: '<path d="M15 6h2l3 21h-8z"/><path d="M8 4a11 11 0 000 10M24 4a11 11 0 010 10" fill="none" stroke="currentColor" stroke-width="2"/>', neu: { w: 2, d: 2, h: 9 }, felder: [
    S("ar", "form", "Art", "Kind", "gitter", [["gitter", "Gittermast", "Lattice mast"], ["antenne", "Schlanke Antenne", "Slim antenna"], ["schuessel", "Funkschüssel", "Radio dish"], ["radar", "Radarbalken", "Radar bar"], ["nadel", "Turmspitze", "Spire"], ["flut", "Flutlichtmast", "Floodlight mast"], ["schild", "Leuchtschild", "Neon sign"]]), R("h", "form", "Höhe", "Height", 0.5, 220, 0.25, 9, " m"), R("w", "form", "Breite", "Width", 0.3, 40, 0.1, 2, " m")
  ].concat(LAGE(false)) },
  platz: { name: L2("Hof oder Platz", "Yard or square"), kurz: L2("Hof", "Yard"), icon: '<path d="M2 20l5-7h18l5 7-3 6H5z"/><path fill="var(--c-card)" d="M8 16h5l-1 3H6.500zM19 16h5l1.500 3H20z"/>', neu: { w: 24, d: 20, h: 0.1 }, felder: [
    W(260, 24), D(260, 20), S("ra", "form", "Rand", "Edge", "offen", [["offen", "Offen", "Open"], ["zaun", "Zaun", "Fence"], ["mauer", "Mauer", "Wall"], ["stufen", "Treppenstufen rundum", "Steps all round"]]), S("es", "eg", "Zugang an", "Access on", "vorne", SEITE, (t) => /zaun|mauer/.test(val(t, "ra"))), S("mk", "form", "Bodenmuster", "Ground pattern", "keins", [["keins", "Platten", "Slabs"], ["bahn", "Rollfeld mit Lichtern", "Apron with lights"], ["ringe", "Ringe", "Rings"]]), T01("gr", "anb", "Pflanzen", "Plants", 0.4), T01("mo", "anb", "Lampen, Bänke, Kisten", "Lamps, benches, crates", 0.4)
  ].concat(LAGE(false).filter((f) => f.k !== "y")) },
  zeichen: { name: L2("Wahrzeichen", "Landmark"), kurz: L2("Denkmal", "Landmark"), icon: '<path d="M14 4h4l1 15h-6zM10 20h12v3H10zM7 24h18v3H7z"/>', neu: { w: 4, d: 4, h: 9 }, felder: [
    S("ar", "form", "Art", "Kind", "obelisk", [["obelisk", "Obelisk", "Obelisk"], ["figur", "Statue", "Statue"], ["ring", "Ringskulptur", "Ring sculpture"], ["brunnen", "Brunnen", "Fountain"]]), R("h", "form", "Höhe", "Height", 2, 90, 0.5, 9, " m"), R("w", "form", "Breite des Sockels", "Width of the base", 1, 40, 0.25, 4, " m")
  ].concat(LAGE(false)) },
  saeulen: { name: L2("Säulenreihe", "Row of columns"), kurz: L2("Säulen", "Columns"), icon: '<path d="M4 7h24v3H4zM5 11h4v16H5zM14 11h4v16h-4zM23 11h4v16h-4z"/>', neu: { w: 16, d: 1.5, h: 6, n: 4 }, felder: [
    R("w", "form", "Länge", "Length", 2, 200, 0.5, 16, " m"), R("h", "form", "Höhe", "Height", 2, 40, 0.25, 6, " m"), R("n", "form", "Anzahl", "Number", 2, 30, 1, 4), B("bk", "form", "Balken darüber", "Beam on top", true)
  ].concat(LAGE(false)) },
  ganz: { name: L2("Ganzes Gebäude (klassisch)", "Whole building (classic)"), kurz: L2("Gebäude", "Building"), icon: '<path d="M4 27V14h8v13zM13 27V6h8v21zM22 27V17h6v10z"/>', neu: { ty: "bungalow" }, felder: [S("ty", "form", "Gebäudetyp", "Building type", "bungalow", TYPES.map((t) => [t.id, t.name.de, t.name.en]))].concat(LAGE(false)) }
};
export const ART_LISTE = Object.keys(ARTEN);
/* „Ganzes Gebäude“ zeigt zusätzlich die Regler seines Typs, gespeichert als q_<name> */
const GANZ = {}; TYPES.forEach((ty) => { GANZ[ty.id] = ty.params.map((d) => Object.assign({}, d, { k: "q_" + d.k, g: "form", show: d.show ? (t) => d.show(ganzWerte(t)) : undefined })); });
export function felder(t) { const L = ARTEN[t.a].felder; return t.a === "ganz" ? L.slice(0, 1).concat(GANZ[val(t, "ty")] || [], L.slice(1)) : L; }
const DEFS = {}; ART_LISTE.forEach((a) => { DEFS[a] = {}; ARTEN[a].felder.forEach((f) => { DEFS[a][f.k] = f; }); });
export const feld = (t, k) => DEFS[t.a][k] || (t.a === "ganz" && k.indexOf("q_") === 0 ? (GANZ[val(t, "ty")] || []).find((f) => f.k === k) : null);
export function val(t, k) { if (k === "f") return stockwerke(t); if (t[k] !== undefined) return t[k]; const f = DEFS[t.a] && DEFS[t.a][k]; return f ? f.def : t.a === "ganz" && k.indexOf("q_") === 0 ? (feld(t, k) || {}).def : 0; }
export function ganzWerte(t) { const ty = typById(t.ty || "bungalow"), q = {}; ty.params.forEach((d) => { const v = t["q_" + d.k]; q[d.k] = v !== undefined ? v : d.def; }); return q; }

/* ---------- Maße ---------- */
export const hatEG = (P, t) => (t.a === "koerper" || t.a === "rund") && !t.auf && !(t.y > 0.05);
export const egHoehe = (t) => t.a === "rund" ? Math.min(val(t, "fh"), 3.6) : val(t, "eh");
export function stockwerke(t) { const boden = !t.auf && !(t.y > 0.05), e = boden ? egHoehe(t) : 0; return Math.max(1, (boden ? 1 : 0) + Math.round((val2(t, "h") - e) / val2(t, "fh"))); }
const val2 = (t, k) => (t[k] !== undefined ? t[k] : DEFS[t.a][k] ? DEFS[t.a][k].def : 0);
export function setzeStockwerke(t, n) { const boden = !t.auf && !(t.y > 0.05), e = boden ? egHoehe(t) : 0; t.h = rund(Math.max(2, e + Math.max(boden ? 0 : 1, n - (boden ? 1 : 0)) * val2(t, "fh") + (boden && n < 2 ? 0.3 : 0)), 0.1); }
const rund = (v, st) => Math.round(Math.round(v / st) * st * 1000) / 1000;
export function masse(t) {
  if (t.a === "ganz") { const ty = typById(t.ty || "bungalow"), e = ty.ext(ganzWerte(t)); return { w: e[0] * 2, d: e[2] * 2, h: e[1] }; }
  if (t.a === "mast") return { w: val(t, "w"), d: val(t, "w"), h: val(t, "h") }; if (t.a === "zeichen") return { w: val(t, "w"), d: val(t, "w"), h: val(t, "h") };
  if (t.a === "saeulen") return { w: val(t, "w"), d: Math.max(1, val(t, "h") * 0.22), h: val(t, "h") }; if (t.a === "platz") return { w: val(t, "w"), d: val(t, "d"), h: 0.12 };
  return { w: val(t, "w"), d: val(t, "d"), h: val(t, "h") };
}
export const teil = (P, id) => P.find((t) => t.id === id) || null;
export const kinder = (P, id) => P.filter((t) => t.auf === id);
export function nachkommen(P, id, out) { out = out || []; kinder(P, id).forEach((t) => { if (out.indexOf(t) < 0) { out.push(t); nachkommen(P, t.id, out); } }); return out; }
export function basisY(P, t, tief) { const u = t.auf && (tief || 0) < 40 ? teil(P, t.auf) : null; return (t.y || 0) + (u ? basisY(P, u, (tief || 0) + 1) + masse(u).h : 0); }
export function kasten(P, t) { const m = masse(t), y = basisY(P, t); return { id: t.id, x: t.x || 0, z: t.z || 0, g: t.g || 0, w: m.w, d: m.d, h: m.h, y0: y, y1: y + m.h }; }
const cs = (g) => { const a = (g || 0) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };
/* örtliche Achsen: U = rechts, N = vorne, als Weltrichtung [x, z] */
export function achsen(g) { const q = cs(g); return { U: [q[0], -q[1]], N: [q[1], q[0]] }; }
export function ausdehnung(P) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0; P.forEach((t) => { const k = kasten(P, t), a = achsen(k.g), ex = Math.abs(a.U[0]) * k.w / 2 + Math.abs(a.N[0]) * k.d / 2, ez = Math.abs(a.U[1]) * k.w / 2 + Math.abs(a.N[1]) * k.d / 2; x0 = Math.min(x0, k.x - ex); x1 = Math.max(x1, k.x + ex); z0 = Math.min(z0, k.z - ez); z1 = Math.max(z1, k.z + ez); y1 = Math.max(y1, k.y1); }); return P.length ? { x0: x0, x1: x1, z0: z0, z1: z1, y1: y1 } : { x0: -5, x1: 5, z0: -5, z1: 5, y1: 5 }; }

/* ---------- Prüfen geladener Pläne ---------- */
export const MAX = 260;
export function saeubern(v) {
  if (!Array.isArray(v)) return []; const out = [], ids = {}; v.slice(0, MAX).forEach((q) => {
    if (!q || typeof q !== "object" || !ARTEN[q.a]) return; const id = Math.round(+q.id); if (!(id > 0) || id > 1e6 || ids[id]) return; ids[id] = 1; const t = { id: id, a: q.a, s: Math.round(clamp(+q.s || 1, 1, 999999)) }; if (q.a === "ganz" && typeof q.ty === "string" && TYPES.some((e) => e.id === q.ty)) t.ty = q.ty;
    if (typeof q.nm === "string" && q.nm.trim()) t.nm = q.nm.trim().slice(0, 30); felder(t).forEach((f) => {
      const x = q[f.k]; if (x === undefined || f.k === "f" || f.k === "ty") return; if (f.type === "range") { const n = +x; if (isFinite(n)) t[f.k] = clamp(n, f.min, f.max); } else if (f.type === "bool") t[f.k] = !!x; else if (f.type === "select" && f.opts.some((o) => o.v === x)) t[f.k] = x;
    }); ["x", "z"].forEach((k) => { t[k] = isFinite(+q[k]) ? clamp(+q[k], -250, 250) : 0; }); const auf = Math.round(+q.auf); if (auf > 0 && auf !== id) t.auf = auf; out.push(t);
  });
  out.forEach((t) => { if (t.auf && !ids[t.auf]) delete t.auf; });
  out.forEach((t) => { let u = t, n = 0; while (u && u.auf && n++ < 60) u = teil(out, u.auf); if (n >= 60) delete t.auf; }); return out;
}

/* ---------- Werkzeuge ---------- alle ändern P direkt (P ist eine Kopie) und geben die betroffenen ids zurück */
export const kopie = (P) => P.map((t) => Object.assign({}, t));
export const neueId = (P) => P.reduce((m, t) => Math.max(m, t.id), 0) + 1;
export function neu(P, a, o) { const n = ARTEN[a].neu, t = Object.assign({ id: neueId(P), a: a, x: 0, z: 0, s: 1 + Math.floor(Math.random() * 9999) }, n, o || {}); P.push(t); return t; }
const mitKindern = (P, ids) => { const L = []; ids.forEach((id) => { const t = teil(P, id); if (t && L.indexOf(t) < 0) L.push(t); nachkommen(P, id).forEach((k) => { if (L.indexOf(k) < 0) L.push(k); }); }); return L; };
export function verschiebe(P, ids, dx, dz) { mitKindern(P, ids).forEach((t) => { t.x = rund((t.x || 0) + dx, 0.05); t.z = rund((t.z || 0) + dz, 0.05); }); }
export function drehe(P, ids, dg, c) {
  const L = mitKindern(P, ids); if (!L.length) return; if (!c) { const h = ids.map((id) => teil(P, id)).filter(Boolean); c = [h.reduce((a, t) => a + (t.x || 0), 0) / h.length, h.reduce((a, t) => a + (t.z || 0), 0) / h.length]; }
  const q = cs(dg); L.forEach((t) => { const x = (t.x || 0) - c[0], z = (t.z || 0) - c[1]; t.x = rund(c[0] + x * q[0] + z * q[1], 0.01); t.z = rund(c[1] - x * q[1] + z * q[0], 0.01); let g = (t.g || 0) + dg; g = ((g + 180) % 360 + 360) % 360 - 180; t.g = rund(g, 0.5); if (!t.g) delete t.g; });
}
/* Nachbarn, deren Kante an Seite s des Kastens k anliegt */
const berührt = (P, k, s, aus) => {
  const a = achsen(k.g), R0 = s % 2 ? k.w / 2 : k.d / 2, v = s === 0 ? a.N : s === 1 ? a.U : s === 2 ? [-a.N[0], -a.N[1]] : [-a.U[0], -a.U[1]], q = s % 2 ? a.N : a.U, br = s % 2 ? k.d / 2 : k.w / 2, out = []; P.forEach((t) => {
    if (aus.indexOf(t.id) >= 0 || t.a === "platz") return; const b = kasten(P, t); if (b.y0 > k.y1 - 0.4 || b.y1 < k.y0 + 0.4) return; const dg = ((b.g - k.g) % 90 + 90) % 90; if (dg > 1 && dg < 89) return; const quer = Math.round((b.g - k.g) / 90) % 2 !== 0, bl = s % 2 ? (quer ? b.d : b.w) / 2 : (quer ? b.w : b.d) / 2, bq = s % 2 ? (quer ? b.w : b.d) / 2 : (quer ? b.d : b.w) / 2;
    const dx = b.x - k.x, dz = b.z - k.z, l = dx * v[0] + dz * v[1], m = dx * q[0] + dz * q[1]; if (Math.abs(l - bl - R0) < 0.8 && Math.abs(m) < br + bq - 0.6 && l > 0) out.push({ t: t, quer: quer, bl: bl });
  }); return { L: out, v: v };
};
export const gegen = (s) => (s + 2) % 4;
/* Seite eines Teils ziehen: die gegenüberliegende Wand bleibt stehen. nb: schieben | teilen | frei. Ergebnis: wirklicher Weg */
export function zieheSeite(P, id, s, weg, nb) {
  const t = teil(P, id); if (!t || t.a === "ganz") return 0; const kx = s % 2 ? "w" : "d", f = feld(t, kx); if (!f) return 0; const alt = val(t, kx), v0 = rund(clamp(alt + weg, f.min, f.max), 0.25), k = kasten(P, t); let ist = v0 - alt; if (!ist) return 0;
  const N = nb === "frei" ? null : berührt(P, k, s, [id].concat(nachkommen(P, id).map((e) => e.id))), a = achsen(k.g), v = s === 0 ? a.N : s === 1 ? a.U : s === 2 ? [-a.N[0], -a.N[1]] : [-a.U[0], -a.U[1]];
  if (N && nb === "teilen") { N.L.forEach((n) => { const ff = feld(n.t, schluessel(n.t, k.g, s)); if (ff) ist = Math.min(ist, val(n.t, ff.k) - Math.max(ff.min, 2)); }); ist = rund(ist, 0.25); if (!ist) return 0; }
  t[kx] = rund(alt + ist, 0.25); t.x = rund((t.x || 0) + v[0] * ist / 2, 0.005); t.z = rund((t.z || 0) + v[1] * ist / 2, 0.005);
  /* Was auf dem Teil steht und an der gezogenen Seite bündig war, bleibt mit der Mitte dort, wo es war; es wandert nur mit, wenn es sonst in der Luft hinge */
  if (N && nb === "teilen") N.L.forEach((n) => { const kk = schluessel(n.t, k.g, s); if (!feld(n.t, kk)) return; n.t[kk] = rund(val(n.t, kk) - ist, 0.25); n.t.x = rund((n.t.x || 0) + v[0] * ist / 2, 0.005); n.t.z = rund((n.t.z || 0) + v[1] * ist / 2, 0.005); });
  if (N && nb === "schieben" && N.L.length) { const L = [id], los = []; let W2 = N.L.map((n) => n.t); while (W2.length) { const nx = []; W2.forEach((e) => { if (L.indexOf(e.id) >= 0) return; L.push(e.id); los.push(e.id); berührt(P, kasten(P, e), lokal(e.g || 0, k.g, s), L.concat(nachkommen(P, e.id).map((q) => q.id))).L.forEach((n) => nx.push(n.t)); }); W2 = nx; } verschiebe(P, los, v[0] * ist, v[1] * ist); }
  return ist;
}
/* Seite s eines Teils mit Drehung g0, ausgedrückt als Seite eines Teils mit Drehung g */
const lokal = (g, g0, s) => ((s + Math.round((g0 - g) / 90)) % 4 + 4) % 4;
const schluessel = (t, g0, s) => (lokal(t.g || 0, g0, s) % 2 ? "w" : "d");
export function zieheHoehe(P, id, weg) { const t = teil(P, id); if (!t) return 0; const f = feld(t, "h"); if (!f) return 0; const st = t.a === "koerper" || t.a === "rund" ? val(t, "fh") : t.a === "plattform" ? 0.1 : 0.5, n = Math.round(weg / st); if (!n) return 0; const alt = val(t, "h"); let v = clamp(alt + n * st, Math.max(f.min, t.a === "koerper" || t.a === "rund" ? 2 : f.min), f.max); t.h = rund(v, 0.05); return t.h - alt; }
export function loesche(P, ids) { const weg = mitKindern(P, ids).map((t) => t.id); return P.filter((t) => weg.indexOf(t.id) < 0); }
/* Kopie samt allem, was darauf steht, neben das Original gesetzt */
export function kopiere(P, ids, versatz) {
  const L = mitKindern(P, ids), um = {}, neuL = []; let n = neueId(P); L.forEach((t) => { um[t.id] = n++; }); let v = versatz; if (!v) { const A = L.filter((t) => ids.indexOf(t.id) >= 0).map((t) => kasten(P, t)), a = achsen(A[0].g), b = Math.max(...A.map((k) => k.w)); v = [a.U[0] * b, a.U[1] * b]; }
  L.forEach((t) => { const c = Object.assign({}, t, { id: um[t.id], x: rund((t.x || 0) + v[0], 0.05), z: rund((t.z || 0) + v[1], 0.05), s: 1 + Math.floor(Math.random() * 9999) }); if (t.auf && um[t.auf]) c.auf = um[t.auf]; P.push(c); if (ids.indexOf(t.id) >= 0) neuL.push(c.id); }); return neuL;
}
/* ein Teil in zwei teilen: längs der breiteren Seite oder (hoch = true) in unten und oben */
export function schneide(P, id, hoch) {
  const t = teil(P, id); if (!t || !/koerper|platz|bruecke|tank/.test(t.a)) return null; const c = Object.assign({}, t, { id: neueId(P), s: (t.s * 7 + 13) % 99991 + 1 });
  if (hoch) { if (t.a !== "koerper") return null; const h = val(t, "h"), fh = val(t, "fh"), e = !t.auf && !(t.y > 0.05) ? val(t, "eh") : 0, n = Math.floor((h - e) / fh); if (n < 1) return null; const unten = rund(e + Math.max(e ? 0 : 1, Math.floor(n / 2)) * fh, 0.05); if (h - unten < 2) return null; c.h = rund(h - unten, 0.05); t.h = unten; c.auf = t.id; delete c.y; delete c.eg; kinder(P, id).forEach((k) => { k.auf = c.id; }); ["kv", "kr", "kh", "kl"].forEach((k) => { if (c[k] > 0) delete t[k]; else if (c[k] < 0) delete c[k]; }); t.da = "flach"; t.an = 0; P.push(c); return c.id; }
  const m = masse(t), quer = m.w >= m.d, kx = quer ? "w" : "d", l = quer ? m.w : m.d, f = feld(t, kx); if (l < f.min * 2) return null; const a = achsen(t.g), v = quer ? a.U : a.N, h2 = rund(l / 2, 0.25); t[kx] = h2; c[kx] = l - h2; const x = t.x || 0, z = t.z || 0; t.x = rund(x - v[0] * (l - h2) / 2, 0.005); t.z = rund(z - v[1] * (l - h2) / 2, 0.005); c.x = rund(x + v[0] * h2 / 2, 0.005); c.z = rund(z + v[1] * h2 / 2, 0.005); if (t.a === "tank") { const n = val(t, "n"); t.n = Math.max(1, Math.ceil(n / 2)); c.n = Math.max(1, Math.floor(n / 2)); } P.push(c); return c.id;
}
/* spiegelt die Auswahl links/rechts um die Mitte des ganzen Gebäudes (als Kopie) */
export function spiegle(P, ids) { const L = mitKindern(P, ids), A = ausdehnung(P), m = (A.x0 + A.x1) / 2, um = {}, out = []; let n = neueId(P); L.forEach((t) => { um[t.id] = n++; }); L.forEach((t) => { const c = Object.assign({}, t, { id: um[t.id], x: rund(2 * m - (t.x || 0), 0.05) }); if (c.g) c.g = -c.g; [["kr", "kl"]].forEach((k) => { const a = c[k[0]], b = c[k[1]]; delete c[k[0]]; delete c[k[1]]; if (b !== undefined) c[k[0]] = b; if (a !== undefined) c[k[1]] = a; }); const sp = { rechts: "links", links: "rechts" }; ["di", "es", "ss"].forEach((k) => { if (sp[c[k]]) c[k] = sp[c[k]]; }); if (t.auf && um[t.auf]) c.auf = um[t.auf]; P.push(c); if (ids.indexOf(t.id) >= 0) out.push(c.id); }); return out; }
/* neues Teil genau auf ein vorhandenes setzen */
export function setzeAuf(P, id, a, o) { const u = teil(P, id); if (!u) return null; const m = masse(u), n = ARTEN[a].neu, e = {}; if (a === "koerper" || a === "rund") { e.w = rund(Math.max(2.5, m.w * 0.78), 0.5); e.d = rund(Math.max(2.5, m.d * 0.78), 0.5); e.h = rund(val2(Object.assign({ a: a }, n), "fh") * 2, 0.1); if (a === "rund") e.w = e.d = Math.min(e.w, e.d); } else if (n.w) { e.w = rund(Math.min(n.w, m.w * 0.8), 0.5) || 1; if (n.d) e.d = rund(Math.min(n.d, m.d * 0.8), 0.5) || 1; } const t = neu(P, a, Object.assign({ x: u.x || 0, z: u.z || 0, auf: id }, e, o || {})); delete t.y; if (u.g) t.g = u.g; return t.id; }
/* Form eines Teils neu würfeln, ohne Lage und Grundfläche anzufassen */
export function wuerfleForm(P, id, r) {
  const t = teil(P, id); if (!t) return; const g = kinder(P, id).length > 0, w = (L) => L[Math.floor(r() * L.length)], set = (k, v) => { t[k] = v; };
  if (t.a === "koerper") { const m = masse(t), mn = Math.min(m.w, m.d); ["kv", "kr", "kh", "kl"].forEach((k) => { delete t[k]; if (r() < 0.35) t[k] = rund((r() < 0.68 ? r() * mn * 0.32 : -r() * Math.min(3, mn * 0.18)), 0.25); }); set("kk", rund(r() * 0.8, 0.01)); set("ec", rund(r(), 0.01)); set("vj", r() < 0.25 ? rund(r() * 0.3, 0.02) : 0); set("dr", r() < 0.1 && m.h > 14 ? rund((r() - 0.5) * 90, 5) : 0); set("st", m.h > 9 && r() < 0.4 ? 1 + Math.floor(r() * 3) : 0); set("sw", rund(0.75 + r() * mn * 0.09, 0.25)); set("ss", w(["alle", "alle", "laengs", "quer", "vorne", "rechts", "links"])); if (!g) { set("da", w(["auto", "flach", "terrasse", "garten", "stufen", "pult", "sattel", "tonne", "zacken", "kuppel"])); set("di", w(SEITEN)); set("dh", 0); } if (val(t, "h") > 7) { const f = stockwerke(t); setzeStockwerke(t, Math.max(2, Math.round(f * (0.75 + r() * 0.6)))); } }
  else if (t.a === "rund") { set("fu", rund(r() < 0.5 ? r() * 0.7 : 0.05, 0.02)); set("ko", rund(r() < 0.5 ? r() * 0.8 : 0, 0.02)); set("ta", rund(r() < 0.4 ? r() * 0.4 : 0, 0.01)); set("vj", rund(r() < 0.4 ? r() * 0.3 : 0, 0.02)); if (!g) set("da", w(["auto", "flach", "terrasse", "kuppel", "teller", "spitze"])); }
  t.s = 1 + Math.floor(r() * 99990);
}
/* Fassade und Wanddetails neu würfeln */
export function wuerfleDetails(P, id, r) {
  const t = teil(P, id); if (!t) return; t.s = 1 + Math.floor(r() * 99990); const w = (L) => L[Math.floor(r() * L.length)], z = (k, p, m) => { if (feld(t, k)) t[k] = r() < p ? rund(r() * m, 0.01) : 0; };
  if (feld(t, "fa")) { t.fa = t.a === "rund" ? w(["auto", "band", "hoch", "lamellen", "klein"]) : w(["auto", "auto", "schlitz", "klein", "hoch", "raster", "band", "gross", "lamellen", "misch"]); t.fb = rund(2.2 + r() * r() * 7, 0.1); t.fg = rund(0.25 + r() * 0.65, 0.01); t.fd = rund(0.6 + r() * 0.4, 0.01); t.ge = rund(r() * 0.8, 0.01); } if (feld(t, "mu")) t.mu = w(["ruhig", "ruhig", "spalten", "versetzt", "wild"]);
  z("ba", 0.35, 0.8); z("er", 0.3, 0.8); z("ri", 0.6, 1); z("pa", 0.5, 0.8); z("te", 0.5, 0.6); z("ro", 0.6, 0.7); z("sc", 0.25, 0.6); z("dt", 0.9, 1);
}
/* Einstellungen (ohne Lage, Größe, Art) auf andere Teile derselben Art übertragen */
export const STIL_KEYS = ["fh", "ec", "kk", "da", "dt", "so", "fa", "mu", "fb", "fg", "fd", "ge", "ba", "er", "ri", "pa", "te", "ro", "sc", "gr", "fw", "li", "nk"];
export function uebertrage(P, von, ids) { const q = teil(P, von); if (!q) return; ids.forEach((id) => { const t = teil(P, id); if (!t || t.a !== q.a || t === q) return; STIL_KEYS.forEach((k) => { if (!feld(t, k)) return; if (q[k] === undefined) delete t[k]; else t[k] = q[k]; }); }); }
export function name(t) { return t.nm || ARTEN[t.a].name; }
