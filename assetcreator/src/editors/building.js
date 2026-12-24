// ===== editors/building.js · Building Creator (seit v0.12) =====
// Prozeduraler Hausbauer. Haustypen: Block (Stadthaus, seit v0.12) und Halle (Lager, Hangar, Logistik, seit v0.13).
// Seit v0.13 modular: Das Haus besteht aus Stufen (Basis + bis zu 4 Abstufungen). Jede Stufe hat eigene Stockwerke, Achsen und Versatz,
// dazwischen liegt ein Zwischendach. So entstehen schmaler werdende Hochhäuser wie der Sears Tower oder ein Bürotrakt auf einer Halle.
// Alles hängt am Seed: jede Fassade, jedes Fenster, jeder Balkon, jede Dach-Anlage hat einen eigenen Zufallsstrom (hash).
// Koordinaten: 1 Einheit = 1 m, Y oben, Basis mittig auf (0, 0, 0). Breite = Achsen × Achsbreite (X), Tiefe = Achsen Tiefe × Achsbreite (Z).
// Fassaden haben ein eigenes Koordinatensystem: u = entlang der Fassade, v = Höhe, w = nach außen.
import { L2, registerEditor, rng, hex2lin, clamp, hash } from "ac/core.js";
import { MeshBuilder, V } from "ac/mesh.js";
import { facadeTex, roofTex } from "ac/textures.js";
import { brick as brickFn, brickRow, brickTile, bakeBrick, blenderScript } from "ac/procedural.js";
import * as SCIFI from "ac/scifi/index.js";   /* Obergruppe Sci-Fi mit eigenen Styles und Gebäudetypen (seit v0.3) */
import { createWerk, ziehe, CSS as WERK_CSS } from "ac/scifi/baukasten.js";   /* Bedienung der einzelnen Bauteile (seit v0.34) */

const Y = [0, 1, 0], DEG = Math.PI / 180, MAXT = 4;
const G = {
  gen: { id: "gen", l: L2("Allgemein", "General") },
  size: { id: "size", l: L2("Größe", "Size") },
  tiers: { id: "tiers", l: L2("Abstufungen (modular)", "Setbacks (modular)"), closed: true },
  hall: { id: "hall", l: L2("Halle und Tore", "Hall and doors"), closed: true },
  fab: { id: "fab", l: L2("Fabrik: Fenster und Schornsteine", "Factory: windows and smokestacks") },
  fac: { id: "fac", l: L2("Fassade", "Facade"), closed: true },
  fdet: { id: "fdet", l: L2("Fassaden-Details (Textur, Ziegel)", "Facade details (texture, bricks)"), closed: true },
  win: { id: "win", l: L2("Fenster", "Windows"), closed: true },
  balc: { id: "balc", l: L2("Balkone", "Balconies"), closed: true },
  gf: { id: "gf", l: L2("Erdgeschoss", "Ground floor"), closed: true },
  tech: { id: "tech", l: L2("Lüftung, Regenrinnen & Feuerleiter", "Vents, gutters & fire escape"), closed: true },
  roof: { id: "roof", l: L2("Dach", "Roof"), closed: true },
  rass: { id: "rass", l: L2("Dach-Assets", "Roof assets"), closed: true },
  col: { id: "col", l: L2("Farben", "Colours"), closed: true },
  /* Detail-Painter (seit v0.16): eigener Reiter, die Parameter-Gruppen sind dort ausgeblendet */
  pbr: { id: "pbr", l: L2("Pinsel", "Brush"), tab: "paint" },
  pipe: { id: "pipe", l: L2("Rohre", "Pipes"), tab: "paint" },
  ivy: { id: "ivy", l: L2("Efeu", "Ivy"), tab: "paint" },
  brk: { id: "brk", l: L2("Brüche und Löcher", "Breaks and holes"), tab: "paint" },
  grid: { id: "grid", l: L2("Grundriss-Raster", "Floor-plan grid"), tab: "grid" }
};
/* Sichtbarkeit je Haustyp (seit v0.13) */
const isHall = (p) => p.btype === "halle" || p.btype === "fabrik", isFab = (p) => p.btype === "fabrik", isBlock = (p) => !isHall(p), hasT = (p) => Math.round(p.tiers) > 0, blocky = (p) => isBlock(p) || hasT(p);
const hasBrick = (p) => p.facade === "ziegel" || (isBlock(p) && p.gfOwn && p.gfFacade === "ziegel"), hasStone = (p) => p.facade === "sandstein" || (isBlock(p) && p.gfOwn && p.gfFacade === "sandstein");
const procOn = (p) => p.facTex && hasBrick(p) && p.brickMode === "proc", imgOn = (p) => p.facTex && hasBrick(p) && p.brickMode !== "proc";
const hasFw = (p) => p.facade === "fachwerk" || (isBlock(p) && p.gfOwn && p.gfFacade === "fachwerk");   /* Fachwerk (seit v0.20) */
const gridOn = (p) => isBlock(p) && p.form === "grid", planOn = (p) => p.interior && p.intPlan === "plan" && isBlock(p);
const plastery = (p) => p.facade === "putz" || p.facade === "lehm" || (isBlock(p) && p.gfOwn && (p.gfFacade === "putz" || p.gfFacade === "lehm"));
const topRoof = (p) => (isHall(p) && !hasT(p) ? p.hallRoof : p.roof), pitched = (p) => ["sattel", "walm", "pult", "mansarde", "tonne"].indexOf(topRoof(p)) >= 0;
const R = (k, g, de, en, min, max, step, def, u, show) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "", show: show });
const S = (k, g, de, en, def, opts, show) => ({ k: k, g: g, type: "select", l: L2(de, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })), show: show });
const B = (k, g, de, en, def, show) => ({ k: k, g: g, type: "bool", l: L2(de, en), def: def, show: show });
const C = (k, de, en, def) => ({ k: k, g: "col", type: "color", l: L2(de, en), def: def });

const FACADES = [["ziegel", "Ziegel", "Brick"], ["beton", "Beton", "Concrete"], ["sandstein", "Sandstein", "Sandstone"], ["putz", "Putz", "Plaster"], ["glas", "Glas", "Glass"], ["metall", "Metall", "Metal"], ["lehm", "Lehm", "Clay"], ["holz", "Holz", "Wood"], ["fachwerk", "Fachwerk (Balken und Putz)", "Half-timbered (beams and plaster)"]];
const SIDES = [["vorne", "Vorne", "Front"], ["rechts", "Rechts", "Right"], ["hinten", "Hinten", "Back"], ["links", "Links", "Left"]];
const SIDE_IX = { vorne: 0, rechts: 1, hinten: 2, links: 3 };
const TDEF = [[8, 7, 4], [6, 5, 3], [4, 3, 3], [3, 2, 2]];

const PARAMS = [
  { k: "seed", g: "gen", type: "seed", l: L2("Startwert (Seed)", "Seed"), def: 1 },
  S("btype", "gen", "Haustyp", "Building type", "block", [["block", "Block (Stadthaus, Hochhaus)", "Block (city building, tower)"], ["halle", "Halle (Lager, Hangar, Logistik)", "Hall (warehouse, hangar, logistics)"], ["fabrik", "Fabrik (Industrie, Schornsteine)", "Factory (industry, smokestacks)"]]),
  S("detail", "gen", "Detailgrad der Bauteile", "Detail of parts", "hi", [["lo", "Einfach", "Simple"], ["hi", "Detailliert", "Detailed"]]),
  R("vary", "gen", "Seed-Variation", "Seed variation", 0, 1, 0.01, 0.45),
  /* seit v0.20: der Seed verändert auch Grundform, Stockwerke und Maße (ältere Projektdateien: aus, damit sie gleich bleiben) */
  Object.assign(B("seedForm", "gen", "Seed verändert Grundform, Stockwerke und Maße", "Seed changes footprint, floors and size", true), { legacy: false }),
  R("seedFormAmt", "gen", "Stärke dieser Variation", "Strength of this variation", 0, 1, 0.01, 0.5, "", (p) => p.seedForm),

  S("form", "size", "Grundform", "Footprint", "rect", [["rect", "Rechteck aus Achsen (oder Seed-Form)", "Rectangle from bays (or seed shape)"], ["grid", "Eigener Grundriss (Raster im Reiter „Grundriss“ markieren)", "Own floor plan (mark grid in the “Floor plan” tab)"]], isBlock),
  R("floors", "size", "Stockwerke (mit EG)", "Floors (incl. ground)", 2, 60, 1, 7, "", isBlock),
  R("hallH", "size", "Hallenhöhe (Traufe)", "Hall height (eaves)", 4, 24, 0.5, 9, " m", isHall),
  R("bays", "size", "Achsen Breite (X)", "Bays width (X)", 2, 24, 1, 9, "", (p) => !gridOn(p)),
  R("baysZ", "size", "Achsen Tiefe (Z)", "Bays depth (Z)", 2, 16, 1, 5, "", (p) => !gridOn(p)),
  R("bayW", "size", "Achsbreite", "Bay width", 2.4, 12, 0.1, 3.2, " m"),
  R("floorH", "size", "Geschosshöhe", "Floor height", 2.6, 4.5, 0.05, 3.1, " m", blocky),
  R("gfH", "size", "Höhe Erdgeschoss", "Ground floor height", 2.8, 8, 0.05, 4.3, " m", isBlock),

  R("tiers", "tiers", "Anzahl Abstufungen", "Number of setbacks", 0, MAXT, 1, 0, "", (p) => !gridOn(p)),
  S("terrace", "tiers", "Rand der Zwischendächer", "Edge of intermediate roofs", "attika", [["attika", "Attika (Brüstung)", "Parapet"], ["gelaender", "Geländer (Dachterrasse)", "Railing (roof terrace)"], ["gesims", "Nur Gesims", "Cornice only"]], hasT)
];
for (let i = 1; i <= MAXT; i++) {
  const vis = (p) => Math.round(p.tiers) >= i && !gridOn(p), d = TDEF[i - 1];
  PARAMS.push(
    R("t" + i + "F", "tiers", "Stufe " + i + ": Stockwerke", "Setback " + i + ": floors", 1, 60, 1, d[0], "", vis),
    R("t" + i + "X", "tiers", "Stufe " + i + ": Achsen Breite (X)", "Setback " + i + ": bays width (X)", 1, 24, 1, d[1], "", vis),
    R("t" + i + "Z", "tiers", "Stufe " + i + ": Achsen Tiefe (Z)", "Setback " + i + ": bays depth (Z)", 1, 16, 1, d[2], "", vis),
    R("t" + i + "OX", "tiers", "Stufe " + i + ": Versatz X (Achsen)", "Setback " + i + ": offset X (bays)", -12, 12, 0.5, 0, "", vis),
    R("t" + i + "OZ", "tiers", "Stufe " + i + ": Versatz Z (Achsen)", "Setback " + i + ": offset Z (bays)", -12, 12, 0.5, 0, "", vis));
}
PARAMS.push(
  S("hallRoof", "hall", "Hallendach", "Hall roof", "sattel", [["flach", "Flachdach mit Attika", "Flat with parapet"], ["sattel", "Flaches Satteldach", "Low gable"], ["tonne", "Tonnendach (Hangar)", "Barrel roof (hangar)"], ["shed", "Sheddach (Sägezahn)", "Sawtooth roof"]], isHall),
  R("hallPlinth", "hall", "Betonsockel", "Concrete base", 0, 3, 0.05, 1.2, " m", isHall),
  B("hallBand", "hall", "Lichtband oben", "Window band at the top", true, isHall),
  B("hangar", "hall", "Hangartor vorne", "Hangar door at the front", false, isHall),
  R("hangarW", "hall", "Hangartor Breite (Anteil)", "Hangar door width (share)", 0.3, 0.98, 0.01, 0.82, "", (p) => isHall(p) && p.hangar),
  R("hangarH", "hall", "Hangartor Höhe (Anteil)", "Hangar door height (share)", 0.4, 0.98, 0.01, 0.88, "", (p) => isHall(p) && p.hangar),
  R("docks", "hall", "LKW-Rampen (Andocktore)", "Truck docks", 0, 20, 1, 0, "", isHall),
  S("dockSide", "hall", "Seite der Rampen", "Dock side", "vorne", SIDES, (p) => isHall(p) && p.docks > 0),
  B("dockCanopy", "hall", "Vordach über den Rampen", "Canopy over the docks", true, (p) => isHall(p) && p.docks > 0),
  B("apron", "hall", "LKW-Vorplatz mit Markierungen", "Truck yard with markings", false, (p) => isHall(p) && p.docks > 0),
  R("rollDoors", "hall", "Rolltore (ebenerdig)", "Roller doors (ground level)", 0, 10, 1, 1, "", isHall),
  S("rollSide", "hall", "Seite der Rolltore", "Roller door side", "rechts", SIDES, (p) => isHall(p) && p.rollDoors > 0),
  R("smallDoors", "hall", "Kleine Eingänge", "Small entrances", 0, 10, 1, 2, "", isHall),
  R("skylights", "hall", "Oberlichter", "Skylights", 0, 1, 0.01, 0.3, "", isHall),
  /* Fabrik (seit v0.17) */
  S("fabWin", "fab", "Fabrikfenster", "Factory windows", "bogen", [["bogen", "Rundbogen mit Sprossen", "Arched with glazing bars"], ["raster", "Sprossenraster (eckig)", "Grid of glazing bars"], ["keine", "Keine (nur Lichtband)", "None (band only)"]], isFab),
  R("fabWinW", "fab", "Fensterbreite (Anteil der Achse)", "Window width (share of bay)", 0.25, 0.9, 0.01, 0.55, "", (p) => isFab(p) && p.fabWin !== "keine"),
  R("fabWinH", "fab", "Fensterhöhe (Anteil der Wand)", "Window height (share of wall)", 0.25, 0.85, 0.01, 0.6, "", (p) => isFab(p) && p.fabWin !== "keine"),
  R("fabStacks", "fab", "Schornsteine", "Smokestacks", 0, 4, 1, 1, "", isFab),
  S("stackPos", "fab", "Schornstein-Platz", "Smokestack position", "hinten", [["hinten", "Frei stehend hinter der Halle", "Free-standing behind the hall"], ["seite", "Frei stehend rechts daneben", "Free-standing to the right"], ["dach", "Auf dem Dach", "On the roof"]], (p) => isFab(p) && p.fabStacks > 0),
  S("stackStyle", "fab", "Schornstein-Art", "Smokestack type", "ziegel", [["ziegel", "Backstein, verjüngt", "Brick, tapered"], ["beton", "Beton mit Warnringen", "Concrete with warning bands"], ["metall", "Stahlrohr", "Steel tube"]], (p) => isFab(p) && p.fabStacks > 0),
  R("stackH", "fab", "Schornstein-Höhe", "Smokestack height", 6, 90, 0.5, 30, " m", (p) => isFab(p) && p.fabStacks > 0),
  R("stackR", "fab", "Schornstein-Radius unten", "Smokestack radius at the base", 0.4, 4, 0.05, 1.3, " m", (p) => isFab(p) && p.fabStacks > 0),
  B("stackBands", "fab", "Zierringe / Warnringe", "Decorative / warning bands", true, (p) => isFab(p) && p.fabStacks > 0 && p.stackStyle !== "metall"),

  S("facade", "fac", "Fassadenart", "Facade type", "ziegel", FACADES),
  B("belts", "fac", "Geschossbänder", "Floor bands", true, blocky),
  R("lisenen", "fac", "Lisenen alle n Achsen (0 = aus)", "Pilasters every n bays (0 = off)", 0, 6, 1, 0, "", blocky),
  B("cornice", "fac", "Kranzgesims oben", "Top cornice", true, blocky),
  S("fwStyle", "fac", "Fachwerk: Muster", "Half-timbering: pattern", "mann", [["mann", "Mann-Figur (Streben zum Pfosten)", "Man figure (braces to the post)"], ["kreuz", "Andreaskreuze unter den Fenstern", "St Andrew's crosses below windows"], ["streben", "Kurze Fußstreben", "Short foot braces"], ["schlicht", "Schlicht (nur Riegel)", "Plain (rails only)"]], hasFw),
  R("fwBeam", "fac", "Fachwerk: Balkenbreite", "Half-timbering: beam width", 0.1, 0.3, 0.005, 0.17, " m", hasFw),

  B("facTex", "fdet", "Fassadentextur (Ziegel, Quader, Holz, Putz …)", "Facade texture (bricks, blocks, wood, plaster …)", true),
  S("texSize", "fdet", "Texturauflösung", "Texture resolution", "1024", [["512", "512 px (schnell)", "512 px (fast)"], ["1024", "1024 px", "1024 px"], ["2048", "2048 px (scharf)", "2048 px (sharp)"]], (p) => p.facTex),
  S("brickMode", "fdet", "Ziegel: Art", "Bricks: kind", "proc", [["proc", "Material (prozedural wie Blender Brick)", "Material (procedural like Blender Brick)"], ["bild", "Bildtextur mit Verbänden", "Image texture with bonds"]], (p) => p.facTex && hasBrick(p)),
  R("pbW", "fdet", "Ziegelbreite (mit Fuge)", "Brick width (incl. joint)", 0.05, 1, 0.005, 0.25, " m", procOn),
  R("pbH", "fdet", "Reihenhöhe (mit Fuge)", "Row height (incl. joint)", 0.02, 0.4, 0.001, 0.0775, " m", procOn),
  R("pbMortar", "fdet", "Fugengröße", "Mortar size", 0, 0.05, 0.0005, 0.005, " m", procOn),
  R("pbSmooth", "fdet", "Fugen weich", "Mortar smooth", 0, 1, 0.01, 0.1, "", procOn),
  R("pbOff", "fdet", "Versatz", "Offset", 0, 1, 0.01, 0.5, "", procOn),
  R("pbOffF", "fdet", "Versatz: jede n-te Reihe", "Offset: every n-th row", 1, 10, 1, 2, "", procOn),
  R("pbSq", "fdet", "Stauchung", "Squash", 0.1, 3, 0.01, 1, "", procOn),
  R("pbSqF", "fdet", "Stauchung: jede n-te Reihe", "Squash: every n-th row", 1, 10, 1, 2, "", procOn),
  R("pbBias", "fdet", "Farbverteilung (Bias)", "Colour bias", -1, 1, 0.01, 0, "", procOn),
  R("pbBump", "fdet", "Fugen-Relief im Material", "Joint relief in material", 0, 3, 0.01, 1, "", procOn),
  S("bond", "fdet", "Ziegel: Verband", "Bricks: bond", "laeufer", [["laeufer", "Läuferverband", "Running bond"], ["block", "Blockverband", "English bond"], ["kreuz", "Kreuzverband", "Cross bond"], ["flaemisch", "Flämischer Verband", "Flemish bond"], ["wild", "Wilder Verband", "Random bond"]], imgOn),
  R("brickL", "fdet", "Ziegel: Länge", "Bricks: length", 0.12, 0.5, 0.005, 0.24, " m", imgOn),
  R("brickH", "fdet", "Ziegel: Höhe", "Bricks: height", 0.03, 0.16, 0.001, 0.071, " m", imgOn),
  R("mortar", "fdet", "Fugenbreite", "Mortar joint", 0.003, 0.03, 0.001, 0.011, " m", (p) => imgOn(p) || (p.facTex && hasStone(p))),
  R("brickVar", "fdet", "Ziegel: Farbmischung", "Bricks: colour mix", 0, 1, 0.01, 0.55, "", imgOn),
  R("brickChip", "fdet", "Ziegel: abgeschlagene Ecken", "Bricks: chipped corners", 0, 1, 0.01, 0.15, "", imgOn),
  R("blockL", "fdet", "Quader: Länge", "Blocks: length", 0.3, 1.6, 0.01, 0.9, " m", (p) => p.facTex && hasStone(p)),
  R("blockH", "fdet", "Quader: Höhe", "Blocks: height", 0.15, 0.8, 0.01, 0.42, " m", (p) => p.facTex && hasStone(p)),
  R("boardW", "fdet", "Holz: Brettbreite", "Wood: board width", 0.08, 0.4, 0.005, 0.18, " m", (p) => p.facTex && (p.facade === "holz" || p.gfFacade === "holz")),
  B("brick3D", "fdet", "High Detail: 3D-Ziegel / Quader (folgt dem Material)", "High detail: 3D bricks / blocks (follows the material)", false, (p) => p.facTex && (hasBrick(p) || hasStone(p))),
  R("brickDepth", "fdet", "Fugentiefe (3D)", "Joint depth (3D)", 0.003, 0.04, 0.001, 0.012, " m", (p) => p.facTex && p.brick3D && (hasBrick(p) || hasStone(p))),

  S("winType", "win", "Fenstertyp", "Window type", "einfach", [["einfach", "Einfach", "Simple"], ["sprossen", "Sprossen (Kreuz)", "Mullions (cross)"], ["hoch", "Hoch, zweiflügelig", "Tall, double"], ["band", "Fensterband", "Ribbon window"], ["bogen", "Rundbogen", "Arched"]], blocky),
  R("winW", "win", "Breite (Anteil der Achse)", "Width (share of bay)", 0.25, 0.95, 0.01, 0.48, "", blocky),
  R("winH", "win", "Höhe (Anteil des Geschosses)", "Height (share of floor)", 0.3, 0.9, 0.01, 0.56, "", blocky),
  R("reveal", "win", "Laibungstiefe", "Reveal depth", 0.04, 0.45, 0.01, 0.18, " m"),
  S("surround", "win", "Umrahmung", "Surround", "sturz", [["keine", "Keine", "None"], ["sturz", "Sturz oben", "Lintel"], ["rahmen", "Rahmen", "Frame"]], blocky),
  B("sills", "win", "Fensterbänke", "Sills", true, blocky),
  R("shutters", "win", "Fensterläden (Anteil)", "Shutters (share)", 0, 1, 0.01, 0, "", blocky),
  R("glassVar", "win", "Innenleben (Licht, Vorhänge)", "Interior (lights, curtains)", 0, 1, 0.01, 0.45),
  B("interior", "win", "Durchsichtige Fenster mit Innenraum", "See-through windows with interior", false),
  S("intPlan", "win", "Innenraum-Art", "Interior type", "nische", [["nische", "Fake-Räume hinter jedem Fenster", "Fake rooms behind each window"], ["plan", "Ganzes Stockwerk mit Innenwänden und Räumen", "Whole floor with inner walls and rooms"]], (p) => p.interior),
  R("interiorDepth", "win", "Tiefe des Innenraums", "Interior depth", 0.3, 3, 0.05, 1.2, " m", (p) => p.interior && !planOn(p)),
  R("intRoom", "win", "Raumgröße (Achsen je Raum, höchstens)", "Room size (bays per room, max.)", 1, 5, 1, 2, "", planOn),
  B("intCorr", "win", "Flur in der Mitte (ab 8 m Tiefe)", "Central corridor (from 8 m depth)", true, planOn),
  B("intFurn", "win", "Einfache Möbel und Lampen", "Simple furniture and lamps", true, planOn),

  S("balcType", "balc", "Balkonart", "Balcony type", "krag", [["none", "Keine", "None"], ["krag", "Kragbalkon", "Cantilever"], ["franz", "Französischer Balkon", "French balcony"], ["galerie", "Durchgehend (Galerie)", "Continuous (gallery)"]], blocky),
  S("balcSides", "balc", "An welchen Seiten", "On which sides", "front", [["front", "Vorne", "Front"], ["frontback", "Vorne und hinten", "Front and back"], ["all", "Alle Seiten", "All sides"]], blocky),
  R("balcEvery", "balc", "Jede n-te Achse", "Every n-th bay", 1, 4, 1, 2, "", blocky),
  R("balcChance", "balc", "Wahrscheinlichkeit je Achse", "Chance per bay", 0, 1, 0.01, 0.8, "", blocky),
  R("balcFrom", "balc", "Ab Stockwerk", "From floor", 1, 60, 1, 1, "", blocky),
  R("balcW", "balc", "Breite (Anteil der Achse)", "Width (share of bay)", 0.4, 1.6, 0.01, 0.82, "", blocky),
  R("balcD", "balc", "Tiefe", "Depth", 0.5, 2.2, 0.05, 1.2, " m", blocky),
  S("railType", "balc", "Geländer", "Railing", "staebe", [["staebe", "Stäbe", "Bars"], ["glas", "Glas", "Glass"], ["massiv", "Massiv (Brüstung)", "Solid (parapet)"]], blocky),

  S("gfType", "gf", "Nutzung", "Use", "laden", [["laden", "Läden mit Schaufenstern", "Shops with display windows"], ["wieoben", "Wie Obergeschosse", "Like upper floors"], ["geschlossen", "Geschlossen (Lager, Garagen)", "Closed (storage, garages)"]], isBlock),
  B("gfAllSides", "gf", "Gilt für alle Seiten", "Applies to all sides", false, isBlock),
  S("entrance", "gf", "Haupteingang", "Main entrance", "mitte", [["mitte", "Mitte", "Centre"], ["links", "Links", "Left"], ["rechts", "Rechts", "Right"], ["keine", "Keiner", "None"]], isBlock),
  S("canopy", "gf", "Überdachung", "Canopy", "eingang", [["keine", "Keine", "None"], ["eingang", "Vordach am Eingang", "Entrance canopy"], ["durchgehend", "Durchgehendes Vordach", "Continuous canopy"], ["markisen", "Markisen über Schaufenstern", "Awnings over display windows"]], isBlock),
  B("gfOwn", "gf", "Eigene Fassade im EG", "Own facade on ground floor", true, isBlock),
  S("gfFacade", "gf", "Fassadenart EG", "Ground floor facade type", "sandstein", FACADES.filter((f) => f[0] !== "glas"), isBlock),
  R("plinth", "gf", "Sockelhöhe", "Plinth height", 0, 1.2, 0.01, 0.45, " m", isBlock),
  B("gfBand", "gf", "Gesims über dem EG", "Band above ground floor", true, isBlock),
  B("signs", "gf", "Ladenschilder", "Shop signs", true, isBlock),

  R("wallAC", "tech", "Klimageräte an Fenstern", "Window AC units", 0, 1, 0.01, 0.12, "", blocky),
  R("wallVents", "tech", "Lüftungsgitter", "Vent grilles", 0, 1, 0.01, 0.2, "", blocky),
  B("gutters", "tech", "Regenrinnen und Fallrohre", "Gutters and downpipes", true),
  R("pipeEvery", "tech", "Fallrohr alle n Achsen (0 = nur Ecken)", "Downpipe every n bays (0 = corners only)", 0, 8, 1, 4),
  S("fire", "tech", "Feuerleiter", "Fire escape", "rechts", [["keine", "Keine", "None"]].concat(SIDES), isBlock),
  R("firePos", "tech", "Feuerleiter Position", "Fire escape position", 0, 1, 0.01, 0.5, "", isBlock),

  S("roof", "roof", "Dachform", "Roof shape", "flach", [["flach", "Flachdach mit Attika", "Flat with parapet"], ["sattel", "Satteldach", "Gable"], ["walm", "Walmdach", "Hip"], ["pult", "Pultdach", "Shed"], ["mansarde", "Mansarddach", "Mansard"]], blocky),
  R("pitch", "roof", "Dachneigung", "Roof pitch", 5, 60, 1, 35, "°"),
  R("overhang", "roof", "Dachüberstand", "Overhang", 0, 1.2, 0.01, 0.4, " m"),
  R("parapet", "roof", "Attika-Höhe (Flachdach)", "Parapet height (flat)", 0, 1.6, 0.01, 0.8, " m"),
  S("roofCover", "roof", "Dacheindeckung (Schrägdach)", "Roof covering (pitched)", "biber", [["glatt", "Glatt (einfarbig)", "Plain"], ["biber", "Biberschwanz-Ziegel", "Plain clay tiles"], ["pfanne", "Dachpfannen", "Pantiles"], ["schiefer", "Schiefer", "Slate"], ["blech", "Blech (Stehfalz)", "Metal (standing seam)"]], pitched),
  R("tileW", "roof", "Ziegel: Breite", "Tiles: width", 0.1, 0.6, 0.005, 0.18, " m", (p) => pitched(p) && p.roofCover !== "glatt"),
  R("tileL", "roof", "Ziegel: sichtbare Länge", "Tiles: visible length", 0.08, 0.5, 0.005, 0.16, " m", (p) => pitched(p) && p.roofCover !== "glatt" && p.roofCover !== "blech"),
  R("tileVar", "roof", "Ziegel: Farbmischung", "Tiles: colour mix", 0, 1, 0.01, 0.45, "", (p) => pitched(p) && p.roofCover !== "glatt"),
  B("roof3D", "roof", "3D-Ziegel: jeder Ziegel als Körper", "3D tiles: every tile as geometry", false, (p) => pitched(p) && p.roofCover !== "glatt"),

  B("roofHut", "rass", "Treppenhaus-Aufbau", "Stair bulkhead", true, blocky),
  B("waterTank", "rass", "Wassertank", "Water tank", true, blocky),
  R("acUnits", "rass", "Klimaanlagen", "AC units", 0, 12, 1, 3),
  R("vents", "rass", "Lüftungsrohre", "Vent pipes", 0, 16, 1, 4),
  R("antennas", "rass", "Antennen und Schüsseln", "Antennas and dishes", 0, 6, 1, 1),
  R("solar", "rass", "Solarmodule (Flachdach)", "Solar panels (flat roof)", 0, 1, 0.01, 0),
  R("chimneys", "rass", "Schornsteine", "Chimneys", 0, 8, 1, 0),
  R("spires", "rass", "Antennenmasten auf der Spitze", "Masts on top", 0, 2, 1, 0),
  R("spireH", "rass", "Masthöhe", "Mast height", 2, 120, 1, 20, " m", (p) => p.spires > 0),

  C("facadeColor", "Fassade", "Facade", "#8a4b36"), C("accentColor", "Gesimse, Bänke, Stürze", "Cornices, sills, lintels", "#d6cab2"),
  C("gfColor", "Fassade EG", "Ground floor facade", "#4a4541"), C("plinthColor", "Sockel und Stufen", "Plinth and steps", "#6f6a63"),
  C("frameColor", "Fensterrahmen", "Window frames", "#2f2b28"), C("glassColor", "Glas", "Glass", "#33424c"),
  C("doorColor", "Türen, Tore und Läden", "Doors, gates and shutters", "#3b2f27"), C("canopyColor", "Vordach und Markisen", "Canopy and awnings", "#2f5145"),
  C("balcColor", "Balkonplatten", "Balcony slabs", "#bdb5a6"), C("railColor", "Geländer", "Railings", "#2b2b2b"),
  C("roofColor", "Dach", "Roof", "#5b5550"), C("metalColor", "Rinnen und Technik", "Gutters and equipment", "#8d8f8f"),
  C("fireColor", "Feuerleiter", "Fire escape", "#2a2826"),
  C("brick2Color", "Ziegel: Zweitfarbe", "Bricks: second colour", "#6a3326"), C("mortarColor", "Fugen", "Mortar", "#c3b8a6"),
  C("roof2Color", "Dach: Zweitfarbe", "Roof: second colour", "#7a3a2a"), C("stackColor", "Fabrik-Schornstein", "Factory smokestack", "#8a4a36"), C("interiorColor", "Innenraum", "Interior", "#d8cfc0"),
  C("floorColor", "Innenraum: Böden", "Interior: floors", "#8f7a60"), C("timberColor", "Fachwerk-Balken", "Half-timber beams", "#3b2819"),

  /* ---------- Detail-Painter (seit v0.16) ---------- */
  R("paintR", "pbr", "Pinselgröße (Radius)", "Brush size (radius)", 0.1, 4, 0.05, 0.7, " m"),
  R("pipeD", "pipe", "Durchmesser (aktuelles Rohr)", "Diameter (current pipe)", 0.04, 1.5, 0.01, 0.3, " m"),
  R("pipeGap", "pipe", "Abstand zur Wand", "Distance from the wall", 0.03, 1.2, 0.01, 0.22, " m"),
  S("pipeStyle", "pipe", "Art", "Type", "stahl", [["stahl", "Stahl (Farbe wählbar)", "Steel (colour below)"], ["isoliert", "Isoliert (Alu-Mantel)", "Insulated (aluminium jacket)"], ["rost", "Rostig", "Rusty"]]),
  B("pipeFlanges", "pipe", "Flansche", "Flanges", true),
  B("pipeBrackets", "pipe", "Wandhalter", "Wall brackets", true),
  { k: "pipeColor", g: "pipe", type: "color", l: L2("Rohrfarbe (Stahl)", "Pipe colour (steel)"), def: "#8a9296", show: (p) => p.pipeStyle === "stahl" },
  { k: "pipeId", g: "hid", type: "range", l: L2("Aktives Rohr", "Active pipe"), min: 0, max: 999, step: 1, def: 0 },
  { k: "strokes", g: "pbr", type: "strokes", l: L2("Pinselstriche", "Brush strokes"), def: [] },
  R("ivyDensity", "ivy", "Ranken je Meter", "Stems per metre", 0.3, 5, 0.1, 1.6),
  R("ivyLeaf", "ivy", "Blattgröße", "Leaf size", 0.03, 0.25, 0.005, 0.08, " m"),
  R("ivyFull", "ivy", "Blattfülle", "Leaf fullness", 0.1, 1, 0.01, 0.75),
  R("ivyDepth", "ivy", "Dicke des Bewuchses", "Thickness of growth", 0.02, 0.5, 0.01, 0.12, " m"),
  R("ivyWander", "ivy", "Ranken schlängeln", "Stems meander", 0, 1, 0.01, 0.45),
  R("ivyBranch", "ivy", "Verzweigung", "Branching", 0, 1, 0.01, 0.55),
  { k: "ivyColor1", g: "ivy", type: "color", l: L2("Blätter dunkel", "Leaves dark"), def: "#2c5222" },
  { k: "ivyColor2", g: "ivy", type: "color", l: L2("Blätter hell", "Leaves light"), def: "#6d8f34" },
  { k: "ivyStemColor", g: "ivy", type: "color", l: L2("Ranken", "Stems"), def: "#5b4a36" },
  R("breakDepth", "brk", "Tiefe (ab 0,42 m Loch durch die Wand)", "Depth (from 0.42 m hole through the wall)", 0.03, 0.8, 0.01, 0.3, " m"),
  R("breakLayer", "brk", "Ziegel/Stein bis Tiefe, dahinter Putz", "Bricks/stone down to, plaster behind", 0.05, 0.4, 0.005, 0.15, " m"),
  R("breakSkin", "brk", "Außenputz-Stärke (Putz, Lehm)", "Render thickness (plaster, clay)", 0.005, 0.06, 0.001, 0.025, " m", plastery),
  R("breakSpall", "brk", "Putz platzt weiter ab", "Plaster spalls further", 0, 1, 0.01, 0.4, "", plastery),
  R("breakSharp", "brk", "Ränder: weich ↔ steil", "Edges: soft ↔ steep", 0, 1, 0.01, 0.65),
  R("breakRough", "brk", "Zackigkeit", "Jaggedness", 0, 1, 0.01, 0.55),
  R("breakForm", "brk", "Form: breit ↔ hoch", "Shape: wide ↔ tall", -1, 1, 0.01, 0),
  R("breakLoose", "brk", "Lose und überstehende Steine", "Loose and protruding bricks", 0, 1, 0.01, 0.45),
  R("breakDebris", "brk", "Schutt am Boden", "Rubble on the ground", 0, 1, 0.01, 0.5),
  { k: "breakCore", g: "brk", type: "color", l: L2("Putz in der Tiefe", "Plaster in the depth"), def: "#c4bba9" },
  { k: "breakBrick", g: "brk", type: "color", l: L2("Mauerwerk unter dem Putz", "Masonry under the render"), def: "#8e4f39", show: plastery },
  /* ---------- Grundriss-Raster (seit v0.20): Zellen = Achse × Achse, (i, j) mit x = i · Achsbreite, z = j · Achsbreite ---------- */
  R("gridBrush", "grid", "Pinselgröße (Zellen)", "Brush size (cells)", 1, 5, 1, 1),
  { k: "cells", g: "hid", type: "cells", l: L2("Grundriss-Zellen", "Floor-plan cells"), def: [] }
);
/* Obergruppe (seit v0.3): era = gegenwart | scifi. Alle bisherigen Regler gelten nur für Gegenwärtig/Historisch, der Seed für beide (seit v0.34 hat Sci-Fi eine eigene Detailstufe) */
PARAMS.forEach((d) => { if (d.k === "seed") return; const f = d.show; d.show = (p) => p.era !== "scifi" && (!f || f(p)); });
SCIFI.PARAMS.forEach((d) => PARAMS.push(d));
const SF = SCIFI.isSF;
const PAINT_KEYS = PARAMS.filter((d) => G[d.g] && G[d.g].tab === "paint").map((d) => d.k);

const HALL = { btype: "halle", bays: 8, baysZ: 6, bayW: 6, facade: "metall", tiers: 0, gutters: true, pipeEvery: 2, parapet: 0.7, overhang: 0.3, vents: 3, antennas: 0, chimneys: 0, spires: 0, roofHut: false, waterTank: false, glassVar: 0.15, reveal: 0.12 };
const PRESETS = [
  { id: "ziegel", l: L2("Ziegel-Block", "Brick block"), v: {} },
  /* Fachwerkhaus (seit v0.20): Balken vor hellem Putz, Sockel aus Bruchstein, steiles Satteldach mit Biberschwanz */
  { id: "fachwerk", l: L2("Fachwerkhaus", "Half-timbered house"), v: { floors: 3, bays: 6, baysZ: 4, bayW: 2.5, floorH: 2.75, gfH: 2.9, facade: "fachwerk", fwStyle: "mann", fwBeam: 0.17, belts: false, lisenen: 0, cornice: false,
    winType: "sprossen", winW: 0.4, winH: 0.5, reveal: 0.12, surround: "keine", sills: true, shutters: 0.55, glassVar: 0.4,
    balcType: "none", gfType: "wieoben", gfOwn: false, gfAllSides: false, entrance: "mitte", canopy: "eingang", plinth: 0.55, gfBand: false, signs: false,
    wallAC: 0, wallVents: 0, gutters: true, pipeEvery: 0, fire: "keine", roof: "sattel", pitch: 50, overhang: 0.35, roofCover: "biber", tileW: 0.17, tileL: 0.15, tileVar: 0.5,
    roofHut: false, waterTank: false, acUnits: 0, vents: 0, antennas: 0, solar: 0, chimneys: 1, spires: 0,
    facadeColor: "#ebe3d0", timberColor: "#3b2819", accentColor: "#d9cfba", plinthColor: "#7d7466", frameColor: "#efeae0", glassColor: "#34424a", doorColor: "#3f5a3c", canopyColor: "#5a3b26", roofColor: "#8c3f2c", roof2Color: "#6b2c20", metalColor: "#8a7d6c" } },
  { id: "platte", l: L2("Plattenbau", "Panel block"), v: { floors: 11, bays: 14, baysZ: 4, bayW: 3.0, floorH: 2.8, gfH: 2.9, facade: "beton", belts: false, cornice: false, winType: "einfach", winW: 0.5, winH: 0.5, reveal: 0.1, surround: "keine", sills: false, glassVar: 0.5,
    balcType: "krag", balcSides: "frontback", balcEvery: 2, balcChance: 1, balcFrom: 1, balcW: 0.9, balcD: 1.2, railType: "massiv", gfType: "wieoben", gfOwn: false, entrance: "mitte", canopy: "eingang", plinth: 0.6, gfBand: false, signs: false,
    wallAC: 0.03, wallVents: 0.1, pipeEvery: 0, fire: "keine", roof: "flach", parapet: 0.45, roofHut: true, waterTank: false, acUnits: 0, vents: 6, antennas: 3, solar: 0,
    facadeColor: "#b9b3a6", accentColor: "#9d978c", plinthColor: "#7c776f", frameColor: "#e9e5dc", glassColor: "#3a4650", balcColor: "#a9a397", canopyColor: "#6b6a66", roofColor: "#6b6761" } },
  { id: "gruenderzeit", l: L2("Gründerzeit", "Wilhelminian"), v: { floors: 5, bays: 8, baysZ: 5, bayW: 3.3, floorH: 3.5, gfH: 4.4, facade: "putz", belts: true, lisenen: 0, cornice: true, winType: "sprossen", winW: 0.42, winH: 0.62, reveal: 0.22, surround: "rahmen", sills: true, shutters: 0, glassVar: 0.4,
    balcType: "krag", balcSides: "front", balcEvery: 3, balcChance: 0.9, balcFrom: 1, balcW: 0.9, balcD: 0.9, railType: "staebe", gfType: "laden", gfOwn: true, gfFacade: "sandstein", entrance: "mitte", canopy: "keine", plinth: 0.5, signs: true,
    wallAC: 0, wallVents: 0.05, pipeEvery: 4, fire: "keine", roof: "mansarde", pitch: 28, overhang: 0.25, roofCover: "schiefer", tileW: 0.24, tileL: 0.17, roof2Color: "#3a3f44", roofHut: false, waterTank: false, acUnits: 0, vents: 0, antennas: 1, chimneys: 4,
    facadeColor: "#d8c6a2", accentColor: "#efe5d1", gfColor: "#bba57e", frameColor: "#ece6da", doorColor: "#4a3426", canopyColor: "#3b4b5c", roofColor: "#4f555a", railColor: "#262626" } },
  { id: "modern", l: L2("Modern Metall", "Modern metal"), v: { floors: 8, bays: 10, baysZ: 5, bayW: 3.4, floorH: 3.2, gfH: 4.6, facade: "metall", belts: false, cornice: false, winType: "band", winH: 0.52, reveal: 0.12, surround: "keine", sills: false, glassVar: 0.35,
    balcType: "galerie", balcSides: "front", balcFrom: 2, balcD: 1.4, railType: "glas", gfType: "laden", gfOwn: true, gfFacade: "beton", entrance: "rechts", canopy: "durchgehend", plinth: 0, gfBand: false, signs: false,
    wallAC: 0, wallVents: 0, pipeEvery: 0, fire: "keine", roof: "flach", parapet: 1.1, roofHut: true, waterTank: false, acUnits: 5, vents: 3, antennas: 0, solar: 0.6,
    facadeColor: "#8f989d", accentColor: "#5d666b", gfColor: "#b4b1ab", frameColor: "#4a5156", glassColor: "#58717f", balcColor: "#c2c0bb", canopyColor: "#555d62", railColor: "#3c4246", roofColor: "#7a7d7f" } },
  { id: "glas", l: L2("Glas-Block", "Glass block"), v: { floors: 12, bays: 10, baysZ: 6, bayW: 3.0, floorH: 3.4, gfH: 5, facade: "glas", belts: false, cornice: false, balcType: "none", gfType: "laden", gfOwn: true, gfFacade: "beton", entrance: "mitte", canopy: "durchgehend", plinth: 0, gfBand: true, signs: false,
    wallAC: 0, wallVents: 0, gutters: false, fire: "keine", roof: "flach", parapet: 1.2, roofHut: true, waterTank: false, acUnits: 6, vents: 2, antennas: 1, solar: 0.4, glassVar: 0.3,
    facadeColor: "#6c767c", accentColor: "#5a6368", gfColor: "#bab7b0", frameColor: "#566066", glassColor: "#6789a0", canopyColor: "#4e575c", roofColor: "#7c8083" } },
  { id: "lehm", l: L2("Lehm-Block", "Clay block"), v: { floors: 4, bays: 7, baysZ: 5, bayW: 3.2, floorH: 3.1, gfH: 3.4, facade: "lehm", belts: false, cornice: false, winType: "bogen", winW: 0.38, winH: 0.55, reveal: 0.32, surround: "keine", sills: true, shutters: 0.55, glassVar: 0.5,
    balcType: "franz", balcSides: "all", balcEvery: 2, balcChance: 0.6, railType: "staebe", gfType: "geschlossen", gfOwn: false, entrance: "mitte", canopy: "eingang", plinth: 0.5, gfBand: false, signs: false,
    wallAC: 0.2, wallVents: 0.1, pipeEvery: 0, fire: "keine", roof: "flach", parapet: 0.6, roofHut: true, waterTank: false, acUnits: 1, vents: 2, antennas: 2, solar: 0,
    facadeColor: "#b98c62", accentColor: "#8a6a4c", plinthColor: "#8d6b4e", frameColor: "#4b3a2c", doorColor: "#2f5a63", canopyColor: "#6b4f3a", railColor: "#2a2420", roofColor: "#a57e59" } },
  { id: "wolkenkratzer", l: L2("Wolkenkratzer", "Skyscraper"), v: { floors: 50, bays: 6, baysZ: 6, bayW: 4.6, floorH: 3.9, gfH: 6.5, facade: "glas", belts: false, cornice: false, balcType: "none", gfType: "laden", gfOwn: true, gfFacade: "beton", entrance: "mitte", canopy: "durchgehend", plinth: 0, gfBand: true, signs: false,
    wallAC: 0, wallVents: 0, gutters: false, fire: "keine", roof: "flach", parapet: 1.5, roofHut: true, waterTank: false, acUnits: 4, vents: 2, antennas: 0, solar: 0, glassVar: 0.35,
    tiers: 3, terrace: "attika", t1F: 16, t1X: 6, t1Z: 4, t1OX: 0, t1OZ: -1, t2F: 24, t2X: 4, t2Z: 4, t2OX: 1, t2OZ: -1, t3F: 18, t3X: 2, t3Z: 4, t3OX: 0, t3OZ: -1, spires: 2, spireH: 85,
    facadeColor: "#6f777d", accentColor: "#5a6166", gfColor: "#b3b0aa", frameColor: "#565e63", glassColor: "#67899c", canopyColor: "#3d4246", roofColor: "#6a6d70", metalColor: "#9a9c9d" } },
  { id: "hochhaus", l: L2("Hochhaus", "High-rise"), v: { floors: 22, bays: 8, baysZ: 7, bayW: 3.4, floorH: 3.2, gfH: 4.8, facade: "beton", belts: true, cornice: false, winType: "einfach", winW: 0.62, winH: 0.6, reveal: 0.14, surround: "keine", sills: false, glassVar: 0.5,
    balcType: "none", gfType: "laden", gfOwn: true, gfFacade: "putz", entrance: "mitte", canopy: "durchgehend", plinth: 0, gfBand: true, signs: true, wallAC: 0.04, wallVents: 0.1, gutters: false, fire: "keine",
    roof: "flach", parapet: 1.0, roofHut: true, waterTank: false, acUnits: 4, vents: 4, antennas: 2, solar: 0, tiers: 1, terrace: "gelaender", t1F: 3, t1X: 6, t1Z: 5, t1OX: 0, t1OZ: 0, spires: 1, spireH: 14,
    facadeColor: "#c9c4b8", accentColor: "#a9a397", gfColor: "#5a5752", frameColor: "#3f4245", glassColor: "#4a5a66", canopyColor: "#3f4245", railColor: "#3a3a3a", roofColor: "#77736c" } },
  { id: "hangar", l: L2("Hangar", "Hangar"), v: Object.assign({}, HALL, { bays: 6, baysZ: 8, bayW: 7, hallH: 12, hallRoof: "tonne", pitch: 32, hallPlinth: 0.8, hallBand: true, hangar: true, hangarW: 0.86, hangarH: 0.9, docks: 0, rollDoors: 0, smallDoors: 3, skylights: 0.5, acUnits: 0, solar: 0,
    roofCover: "blech", tileW: 0.5, roof2Color: "#7c8488", facadeColor: "#9aa3a6", accentColor: "#5f686c", plinthColor: "#8e8b84", doorColor: "#b4b9ba", frameColor: "#4c5458", glassColor: "#5f7f8f", roofColor: "#848c90", metalColor: "#8c9396", canopyColor: "#4c5458" }) },
  { id: "lager", l: L2("Lagerhalle", "Warehouse"), v: Object.assign({}, HALL, { bays: 8, baysZ: 5, bayW: 6, hallH: 7, hallRoof: "sattel", pitch: 10, roofCover: "blech", tileW: 0.45, roof2Color: "#626364", hallPlinth: 1.2, hallBand: true, hangar: false, docks: 0, rollDoors: 2, rollSide: "vorne", smallDoors: 3, skylights: 0.3, acUnits: 1, solar: 0,
    facadeColor: "#b7b2a5", accentColor: "#6c6a64", plinthColor: "#8f8b83", doorColor: "#4f6f86", frameColor: "#4b4d4f", glassColor: "#5b7686", roofColor: "#6e6f70", canopyColor: "#4f6f86" }) },
  { id: "fabrik", l: L2("Backsteinfabrik", "Brick factory"), v: Object.assign({}, HALL, { btype: "fabrik", bays: 7, baysZ: 4, bayW: 5, hallH: 9, hallRoof: "shed", pitch: 30, facade: "ziegel", hallPlinth: 0.6, hallBand: false, fabWin: "bogen", fabWinW: 0.55, fabWinH: 0.62,
    docks: 0, rollDoors: 1, rollSide: "vorne", smallDoors: 2, skylights: 0, acUnits: 0, solar: 0, vents: 2, fabStacks: 1, stackPos: "hinten", stackStyle: "ziegel", stackH: 32, stackR: 1.4, stackBands: true, pipeEvery: 3,
    facadeColor: "#8a4b36", accentColor: "#cdbfa6", plinthColor: "#6f6a63", frameColor: "#2f3a3f", glassColor: "#4f6670", doorColor: "#3d4a45", roofColor: "#4f4c4a", metalColor: "#6d7173", stackColor: "#86452f", canopyColor: "#3d4a45" }) },
  { id: "werk", l: L2("Industriewerk", "Industrial plant"), v: Object.assign({}, HALL, { btype: "fabrik", bays: 9, baysZ: 6, bayW: 6, hallH: 12, hallRoof: "sattel", pitch: 8, roofCover: "blech", tileW: 0.45, roof2Color: "#6f7375", facade: "metall", hallPlinth: 1.4, hallBand: true, fabWin: "raster", fabWinW: 0.6, fabWinH: 0.35,
    docks: 2, dockSide: "rechts", rollDoors: 2, rollSide: "vorne", smallDoors: 3, skylights: 0.2, acUnits: 3, vents: 4, fabStacks: 2, stackPos: "seite", stackStyle: "beton", stackH: 40, stackR: 1.6, stackBands: true,
    facadeColor: "#a7aeb0", accentColor: "#3f6f8f", plinthColor: "#8f8d88", doorColor: "#3f6f8f", frameColor: "#3c4a52", glassColor: "#5d7a8c", roofColor: "#7b7e80", metalColor: "#8c9396", stackColor: "#b9b6ae", canopyColor: "#3f6f8f" }) },
  { id: "logistik", l: L2("Logistikhalle", "Logistics hall"), v: Object.assign({}, HALL, { bays: 14, baysZ: 9, bayW: 6, hallH: 11, hallRoof: "flach", parapet: 0.9, hallPlinth: 1.6, hallBand: true, hangar: false, docks: 10, dockSide: "vorne", dockCanopy: true, apron: true, rollDoors: 2, rollSide: "rechts", smallDoors: 3, skylights: 0.35, acUnits: 4, solar: 0.12,
    facadeColor: "#c9cdd0", accentColor: "#2f6f9f", plinthColor: "#8f8d88", doorColor: "#3c4f61", frameColor: "#3c4f61", glassColor: "#5d7a8c", roofColor: "#7b7e80", canopyColor: "#3c4f61" }) }
];

/* ---------- Grundformen ---------- */
class Geo {
  /* uv = true: Texturkoordinaten über uvFn(Punkt) (seit v0.14) */
  constructor(uv) { this.m = new MeshBuilder(uv); this.uvFn = null; }
  tri(a, b, c, col, nd) {
    if (nd) { const n = V.cross(V.sub(b, a), V.sub(c, a)); if (V.dot(n, nd) < 0) { const t = b; b = c; c = t; } }
    const U = this.uvFn; if (U) this.m.triFlat(a, b, c, col, null, null, U(a), U(b), U(c)); else this.m.triFlat(a, b, c, col);
  }
  quad(a, b, c, d, col, nd) {
    if (nd) { const n = V.cross(V.sub(b, a), V.sub(c, a)); if (V.dot(n, nd) < 0) { const t = b; b = d; d = t; } }
    const U = this.uvFn;
    if (U) { const ua = U(a), uc = U(c); this.m.triFlat(a, b, c, col, null, null, ua, U(b), uc); this.m.triFlat(a, c, d, col, null, null, ua, uc, U(d)); }
    else { this.m.triFlat(a, b, c, col); this.m.triFlat(a, c, d, col); }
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

const DARK2 = [0.018, 0.018, 0.02], ASPHALT = hex2lin("#4a4b4e"), PAINT = hex2lin("#d9d6cc"), YELLOW = hex2lin("#d9a520");
const barrelRise = (p, W) => Math.min(W / 2, W / 2 * Math.tan(p.pitch * DEG) * 0.8);

/* Aufbau aus Stufen (seit v0.13): Basis (Block oder Halle) + Abstufungen, jede mit eigenem Rechteck und Stockwerken */
function layout(p) {
  const bw = p.bayW, fh = p.floorH, hall = isHall(p), T = [];
  const nf0 = hall ? 1 : Math.round(p.floors);
  T.push({ i: 0, kind: hall ? "hall" : "block", nbx: Math.round(p.bays), nbz: Math.round(p.baysZ), cx: 0, cz: 0, y0: 0, y1: hall ? p.hallH : p.gfH + (nf0 - 1) * fh, nf: nf0, fb: 0 });
  for (let i = 1; i <= Math.min(MAXT, Math.round(p.tiers)); i++) {
    const prev = T[T.length - 1], nf = Math.round(p["t" + i + "F"]);
    T.push({ i: i, kind: "block", nbx: Math.round(p["t" + i + "X"]), nbz: Math.round(p["t" + i + "Z"]), cx: p["t" + i + "OX"] * bw, cz: p["t" + i + "OZ"] * bw, y0: prev.y1, y1: prev.y1 + nf * fh, nf: nf, fb: prev.fb + prev.nf });
  }
  T.forEach((t) => { t.W = t.nbx * bw; t.D = t.nbz * bw; t.x0 = t.cx - t.W / 2; t.x1 = t.cx + t.W / 2; t.z0 = t.cz - t.D / 2; t.z1 = t.cz + t.D / 2; t.top = false; });
  const top = T[T.length - 1]; top.top = true;
  top.roof = top.kind === "hall" ? p.hallRoof : p.roof;
  const tn = Math.tan(p.pitch * DEG), short = Math.min(top.W, top.D), H = top.y1;
  let peak = H;
  if (top.roof === "flach") peak = H + p.parapet;
  else if (top.roof === "sattel") peak = H + tn * (top.kind === "hall" || top.W < top.D ? top.W : top.D) / 2;
  else if (top.roof === "walm") peak = H + tn * short / 2;
  else if (top.roof === "pult") peak = H + tn * top.D;
  else if (top.roof === "mansarde") { const mh = Math.min(3.2, fh * 1.05), ins = mh / Math.tan(72 * DEG); peak = H + mh + Math.tan(Math.min(p.pitch, 25) * DEG) * Math.max(0, short / 2 - ins); }
  else if (top.roof === "tonne") peak = H + barrelRise(p, top.W);
  else if (top.roof === "shed") peak = H + Math.min(bw, top.D) * tn;
  top.peak = peak;
  return { T: T, top: top, bw: bw, fh: fh };
}

function buildOne(p, ctx) {
  const quick = !!(ctx && ctx.quick), det = p.detail === "hi", seedW = hash(p.seed | 0, 4242), BR = rng(hash(seedW, 1)), PLAN = planOn(p);
  const L = layout(p), T = L.T, bw = L.bw, fh = L.fh, gfH = p.gfH, T0 = T[0], topT = L.top;
  const col = {}; PARAMS.forEach((d) => { if (d.type === "color") col[d.k.replace("Color", "")] = hex2lin(p[d.k]); });
  col.shutter = col.door;
  const tint = 1 + (BR() - 0.5) * 0.24 * p.vary, tint2 = 1 + (BR() - 0.5) * 0.24 * p.vary;
  col.facade = sh(col.facade, tint); col.gf = sh(col.gf, tint2);
  const balcOff = Math.floor(BR() * Math.round(p.balcEvery)), signShift = Math.floor(BR() * 8);
  const gW = new Geo(), gG = new Geo(), gT = new Geo(), gR = new Geo(), gM = new Geo(), gB = new Geo(), gI = new Geo(), gS = new Geo();
  /* Fassadentexturen (seit v0.14): eine Textur und ein Netz je Fassadenart und Farbe */
  const texPx = quick ? Math.min(512, +p.texSize) : +p.texSize, TEXC = new Map();
  const tOpt = { brickL: p.brickL, brickH: p.brickH, mortar: p.mortar, bond: p.bond, brickVar: p.brickVar, brickChip: p.brickChip, blockL: p.blockL, blockH: p.blockH, boardW: p.boardW, brick2: col.brick2, mortarCol: col.mortar, seed: p.seed | 0 };
  const TNAME = { ziegel: "Ziegel", sandstein: "Sandstein", holz: "Holz", beton: "Beton", putz: "Putz", lehm: "Lehm", metall: "Metall" };
  function facTexOf(m) {
    if (!p.facTex || !TNAME[m.type]) return null;
    const key = m.type + m.col.join(",");
    if (!TEXC.has(key) && m.type === "ziegel" && p.brickMode === "proc") {   /* prozedurales Ziegel-Material (seit v0.15) */
      const P = { w: p.pbW, h: p.pbH, mortar: p.pbMortar, smooth: p.pbSmooth, bias: p.pbBias, off: p.pbOff, offF: Math.round(p.pbOffF), sq: p.pbSq, sqF: Math.round(p.pbSqF), bump: p.brick3D && !quick ? 0 : p.pbBump, c1: m.col, c2: col.brick2, cm: col.mortar };
      const T = brickTile(P); P.tile = [T.tw, T.th];
      const bk = bakeBrick(P, quick ? Math.min(512, texPx) : texPx), same = [...TEXC.values()].filter((q) => q.type === "ziegel").length;
      TEXC.set(key, { canvas: bk.canvas, tw: T.tw, th: T.th, proc: P, geo: new Geo(true), type: "ziegel", name: "Fassade Ziegel" + (same ? " " + (same + 1) : "") });
    }
    if (!TEXC.has(key)) { const tx = facadeTex(m.type, m.col, tOpt, texPx), same = [...TEXC.values()].filter((q) => q.type === m.type).length; tx.geo = new Geo(true); tx.type = m.type; tx.name = "Fassade " + TNAME[m.type] + (same ? " " + (same + 1) : ""); TEXC.set(key, tx); }
    return TEXC.get(key);
  }
  const facOf = (t) => [frame([t.x0, 0, t.z1], [1, 0, 0], t.W), frame([t.x1, 0, t.z1], [0, 0, -1], t.D), frame([t.x1, 0, t.z0], [-1, 0, 0], t.W), frame([t.x0, 0, t.z0], [0, 0, 1], t.D)];
  const nbOf = (t, s) => (s % 2 === 0 ? t.nbx : t.nbz);
  const floorY = (t, li) => (t.i === 0 && t.kind === "block" ? (li === 0 ? 0 : gfH + (li - 1) * fh) : t.y0 + li * fh);
  const mat = { type: p.facade, col: col.facade }, gfMat = p.gfOwn ? { type: p.gfFacade, col: col.gf } : mat;
  /* Freie Stellen je Fassade für Fallrohre (seit v0.13): Fenster, Türen, Balkone, Feuerleiter tragen sich hier ein */
  const HOLES = T.map(() => [[], [], [], []]); let curHoles = null;
  const block = (a, b) => { if (curHoles) curHoles.push([a, b]); };

  /* Feuerleiter-Platz (nur an der Basis eines Blocks) */
  const fireSide = isBlock(p) ? SIDE_IX[p.fire] : undefined;
  const fireSb = fireSide == null ? -1 : clamp(Math.round(p.firePos * (nbOf(T0, fireSide) - 2)), 0, Math.max(0, nbOf(T0, fireSide) - 2));
  const fireOn = fireSide != null && T0.nf >= 3 && nbOf(T0, fireSide) >= 2;

  /* ---------- Fassaden-Helfer ---------- */
  const fq = (g, F, u0, v0, u1, v1, w, c) => g.quad(F.P(u0, v0, w), F.P(u1, v0, w), F.P(u1, v1, w), F.P(u0, v1, w), c, F.N);
  const fbox = (g, F, u0, u1, v0, v1, w0, w1, c, skip) => g.hexa((i, j, k) => F.P(i ? u1 : u0, j ? v1 : v0, k ? w1 : w0), F.U, Y, F.N, c, skip == null ? 1 : skip);

  /* Hülle für den LOD-Export (seit v0.28): der Generator weiß genau, wo Wände, Giebel und Dachflächen liegen, und schreibt sie hier als wenige einfache Flächen mit.
     lod.js malt darauf später das fertige Haus. k: "w" = Wandstück einer Fassade, "f" = Fläche aus 3–4 Punkten, "b" = Kasten an einer Fassade oder frei, "c" = Rohr/Kegel.
     nah = nur in der nahen Stufe (LOD1), same = Flächen mit gleichem Namen teilen sich ein Bild, proj "top" = Bild von oben */
  const LD = [];
  const ldW = (F, t, s, a, b, v0, v1) => { if (b - a > 0.02 && v1 - v0 > 0.02) LD.push({ k: "w", t: t.i, s: s, O: F.O, U: F.U, N: F.N, a: a, b: b, v0: v0, v1: v1, c: v0 < gfH - 0.01 && t.i === 0 ? col.gf : col.facade }); };
  const ldF = (pts, n, c, o) => LD.push(Object.assign({ k: "f", pts: pts, n: n, c: c }, o));
  const ldB = (F, a, b, v0, v1, w0, w1, c, o) => LD.push(Object.assign({ k: "b", P: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => F.P(i & 1 ? b : a, i & 2 ? v1 : v0, i & 4 ? w1 : w0)), c: c }, o));
  const ldX = (x0, y0, z0, x1, y1, z1, c, o) => LD.push(Object.assign({ k: "b", P: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]), c: c }, o));
  const ldC = (x, y0, y1, z, r0, r1, c, o) => LD.push(Object.assign({ k: "c", x: x, z: z, y0: y0, y1: y1, r0: r0, r1: r1, n: 8, c: c }, o));

  /* 3D-Mauerwerk: Fugenebene zurückgesetzt, jeder Stein als Körper. Das Raster ist dasselbe wie in der Textur. */
  function masonry3D(g, F, u0, v0, u1, v1, M, c) {
    const dp = p.brickDepth, e = 1e-4;
    fq(g, F, u0, v0, u1, v1, -dp, sh(c, 0.92));
    for (let k = Math.floor(v0 / M.course); k * M.course < v1; k++) {
      const by = k * M.course + M.m / 2, ty = by + M.H, a = Math.max(v0, by), b = Math.min(v1, ty); if (b - a < 0.003) continue;
      const row = M.segs[((k % M.rows) + M.rows) % M.rows];
      for (let n = Math.floor(u0 / M.W) - 1; n * M.W < u1 + M.W; n++) row.forEach((sg) => {
        const bx = sg[0] + n * M.W, x0 = Math.max(u0, bx), x1 = Math.min(u1, bx + sg[1]); if (x1 - x0 < 0.003) return;
        fq(g, F, x0, a, x1, b, 0, c);
        if (x0 > u0 + e) g.quad(F.P(x0, a, 0), F.P(x0, a, -dp), F.P(x0, b, -dp), F.P(x0, b, 0), sh(c, 0.85), V.mul(F.U, -1));
        if (x1 < u1 - e) g.quad(F.P(x1, a, 0), F.P(x1, a, -dp), F.P(x1, b, -dp), F.P(x1, b, 0), sh(c, 0.85), F.U);
        if (a > v0 + e) g.quad(F.P(x0, a, 0), F.P(x1, a, 0), F.P(x1, a, -dp), F.P(x0, a, -dp), sh(c, 0.7), [0, -1, 0]);
        if (b < v1 - e) g.quad(F.P(x0, b, 0), F.P(x1, b, 0), F.P(x1, b, -dp), F.P(x0, b, -dp), sh(c, 1.05), Y);
      });
    }
  }
  /* 3D-Ziegel nach dem prozeduralen Material: gleiche Reihen, Breiten, Versätze und Fugen wie im Shader (seit v0.15) */
  function brickProc3D(g, F, u0, v0, u1, v1, P, c) {
    const dp = p.brickDepth, ms = Math.max(0.0005, P.mortar), e = 1e-4;
    fq(g, F, u0, v0, u1, v1, -dp, sh(c, 0.92));
    for (let k = Math.floor(v0 / P.h); k * P.h < v1; k++) {
      const Rw = brickRow(P, k), a = Math.max(v0, k * P.h + ms), b = Math.min(v1, (k + 1) * P.h - ms); if (b - a < 0.002) continue;
      for (let n = Math.floor((u0 + Rw.off) / Rw.w); n * Rw.w - Rw.off < u1; n++) {
        const bx0 = n * Rw.w - Rw.off + ms, bx1 = (n + 1) * Rw.w - Rw.off - ms, x0 = Math.max(u0, bx0), x1 = Math.min(u1, bx1); if (x1 - x0 < 0.002) continue;
        fq(g, F, x0, a, x1, b, 0, c);
        if (x0 > u0 + e) g.quad(F.P(x0, a, 0), F.P(x0, a, -dp), F.P(x0, b, -dp), F.P(x0, b, 0), sh(c, 0.85), V.mul(F.U, -1));
        if (x1 < u1 - e) g.quad(F.P(x1, a, 0), F.P(x1, a, -dp), F.P(x1, b, -dp), F.P(x1, b, 0), sh(c, 0.85), F.U);
        if (a > v0 + e) g.quad(F.P(x0, a, 0), F.P(x1, a, 0), F.P(x1, a, -dp), F.P(x0, a, -dp), sh(c, 0.7), [0, -1, 0]);
        if (b < v1 - e) g.quad(F.P(x0, b, 0), F.P(x1, b, 0), F.P(x1, b, -dp), F.P(x0, b, -dp), sh(c, 1.05), Y);
      }
    }
  }
  function plainPiece(F, u0, v0, u1, v1, m, gf, r, fl) {
    if (u1 - u0 < 0.004 || v1 - v0 < 0.004) return;
    const tx = facTexOf(m);
    if (tx) {
      const g = tx.geo, k = 1 + (r - 0.5) * 0.05, c = [k, k, k];
      g.uvFn = (q) => [((q[0] - F.O[0]) * F.U[0] + (q[2] - F.O[2]) * F.U[2]) / tx.tw, q[1] / tx.th];
      if (tx.proc && p.brick3D && !quick) brickProc3D(g, F, u0, v0, u1, v1, tx.proc, c);
      else if (tx.masonry && p.brick3D && !quick) masonry3D(g, F, u0, v0, u1, v1, tx.masonry, c); else fq(g, F, u0, v0, u1, v1, 0, c);
      if (m.type === "metall") for (let x = Math.ceil(u0 / 0.42) * 0.42; x < u1 - 0.03; x += 0.42) if (x - u0 > 0.03) fbox(gW, F, x - 0.025, x + 0.025, v0, v1, 0, 0.045, sh(m.col, 1.12));
      return;
    }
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
  const pr01 = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
  /* Wand mit beliebigen rechteckigen Löchern (Hallen): in senkrechte Streifen zerlegen, je Streifen die Lücken füllen */
  function wallHoles(F, len, H, holes, pl, plMat) {
    const xs = new Set([0, len]); holes.forEach((h) => { if (h.u0 > 0 && h.u0 < len) xs.add(h.u0); if (h.u1 > 0 && h.u1 < len) xs.add(h.u1); });
    const X = [...xs].sort((a, b) => a - b);
    const piece = (a, b, y0, y1) => {
      if (y0 < pl) wallPiece(F, a, y0, b, Math.min(y1, pl), plMat, false, pr01(a, y0), false);
      if (y1 > pl) wallPiece(F, a, Math.max(y0, pl), b, y1, mat, false, pr01(a, y1), false);
    };
    for (let k = 0; k < X.length - 1; k++) {
      const a = X[k], b = X[k + 1], mid = (a + b) / 2; if (b - a < 0.004) continue;
      const cov = holes.filter((h) => h.u0 <= mid && h.u1 >= mid).map((h) => [h.v0, h.v1]).sort((q, r) => q[0] - r[0]);
      let y = 0; cov.forEach((c) => { if (c[0] > y) piece(a, b, y, c[0]); y = Math.max(y, c[1]); }); if (y < H) piece(a, b, y, H);
    }
  }

  /* ---------- Detail-Painter (seit v0.16): Brüche und Efeu, mit dem Pinsel an die Fassade gemalt ----------
     Ein Pinselstrich merkt sich Stufe (t), Seite (s) und Lage auf der Fassade (d = [u, v, Radius]).
     Brüche: ein Tiefenfeld aus allen Tupfern (mit Rauschen) entscheidet je ganzem Stein, ob er fehlt. Steine brechen nie,
     sie fehlen ganz, stehen lose über oder hängen halb heraus. Schichten von außen nach innen:
     Ziegel → Ziegel bis "breakLayer" → Putz; Putz/Lehm → Außenputz → verdecktes Mauerwerk → Putz; Beton → Beton mit Bewehrung. */
  const SKEY = new Map();
  (p.strokes || []).forEach((s) => {
    if (!s || !s.d || s.t == null || s.s == null) return;
    const key = s.t + ":" + s.s; if (!SKEY.has(key)) SKEY.set(key, { brk: [], ivy: [] });
    const o = SKEY.get(key), q = { u: +s.d[0], v: +s.d[1], r: Math.max(0.05, +s.d[2] || 0.5) };
    if (s.k === "bruch") o.brk.push(q); else if (s.k === "efeu") o.ivy.push(q);
  });
  const PSEED = hash(p.seed | 0, 16016);
  const h01 = (a, b) => ((hash(hash(PSEED, a | 0), b | 0) >>> 0) / 4294967296);
  function vn(x, y) {   /* weiches Wertrauschen −1..1 */
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = h01(ix * 7 + 1, iy), b = h01(ix * 7 + 8, iy), c = h01(ix * 7 + 1, iy + 1), d = h01(ix * 7 + 8, iy + 1);
    return (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * 2 - 1;
  }
  const BSX = Math.exp(-p.breakForm * 0.55), BSY = Math.exp(p.breakForm * 0.55), BSW = 0.04 + (1 - p.breakSharp) * 0.6;
  const gK = new Geo(), gD = new Geo(), gV = new Geo(), RUST = hex2lin("#6e4630");
  /* Raster-Index der Tupfer (1-m-Felder): jede Abfrage prüft nur Tupfer in der Nähe */
  const NOL = [];
  function mkIdx(L, sc, sx, sy) {
    const m = new Map();
    L.forEach((d) => {
      const eu = d.r * sc * sx + 0.05, ev = d.r * sc * sy + 0.05;
      for (let i = Math.floor(d.u - eu); i <= Math.floor(d.u + eu); i++) for (let j = Math.floor(d.v - ev); j <= Math.floor(d.v + ev); j++) { const k = i * 100003 + j; let a = m.get(k); if (!a) m.set(k, (a = [])); a.push(d); }
    });
    return { list: L, m: m };
  }
  const near = (X, u, v) => X.m.get(Math.floor(u) * 100003 + Math.floor(v)) || NOL;
  /* Abdeckung: > 0 heißt "hier ist ein Bruch" */
  function covAt(X, u, v) {
    const L = near(X, u, v);
    let s = -9;
    for (let i = 0; i < L.length; i++) { const d = L[i], q = 1 - Math.hypot((u - d.u) / BSX, (v - d.v) / BSY) / d.r; if (q > s) s = q; }
    if (s < -1.6) return s;
    return s + p.breakRough * (0.34 * vn(u * 2.7, v * 2.7) + 0.2 * vn(u * 8.3 + 17.1, v * 8.3 - 3.7));
  }
  const depthOf = (S, u, v) => (S <= 0 ? 0 : p.breakDepth * (1 - Math.pow(1 - Math.min(1, S / BSW), 2)) * (0.8 + 0.2 * vn(u * 4.1 + 31, v * 4.1 + 7)));
  const reach = (d) => [d.r * 1.9 * BSX + 0.3, d.r * 1.9 * BSY + 0.3];
  function prepF(F, t, s) {
    F.ti = t.i; F.si = s; F.base = t.i === 0 ? 0 : t.y0; F.top = t.y1;
    const o = SKEY.get(t.i + ":" + s); F.ivy = o && o.ivy.length ? o.ivy : null;
    if (!o || !o.brk.length) return;
    F.allL = mkIdx(o.brk, 2.7, BSX, BSY); F.pieces = []; F.deb = [];
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    o.brk.forEach((q) => { const e = reach(q); a = Math.min(a, q.u - e[0]); b = Math.max(b, q.u + e[0]); c = Math.min(c, q.v - e[1]); d = Math.max(d, q.v + e[1]); });
    F.bb = [a, c, b, d];
  }
  /* Bänder, Gesimse, Sockel: dort aussparen, wo die Wand weggebrochen ist */
  function cutU(F, a, b, v) {
    if (!F.allL || v < F.bb[1] || v > F.bb[3] || b < F.bb[0] || a > F.bb[2]) return [[a, b]];
    const out = []; let s0 = null;
    for (let u = a; ; u = Math.min(b, u + 0.04)) {
      const inn = covAt(F.allL, u, v) > 0;
      if (!inn && s0 == null) s0 = u;
      if (inn && s0 != null) { if (u - s0 > 0.03) out.push([s0, u]); s0 = null; }
      if (u >= b) break;
    }
    if (s0 != null && b - s0 > 0.03) out.push([s0, b]);
    return out;
  }
  function cutV(F, u, a, b) {
    if (!F.allL || u < F.bb[0] || u > F.bb[2] || b < F.bb[1] || a > F.bb[3]) return [[a, b]];
    const out = []; let s0 = null;
    for (let v = a; ; v = Math.min(b, v + 0.04)) {
      const inn = covAt(F.allL, u, v) > 0;
      if (!inn && s0 == null) s0 = v;
      if (inn && s0 != null) { if (v - s0 > 0.03) out.push([s0, v]); s0 = null; }
      if (v >= b) break;
    }
    if (s0 != null && b - s0 > 0.03) out.push([s0, b]);
    return out;
  }
  function wallPiece(F, u0, v0, u1, v1, m, gf, r, fl) {
    if (F.pieces && m.type !== "glas" && u1 - u0 >= 0.004 && v1 - v0 >= 0.004 && u1 > F.bb[0] && u0 < F.bb[2] && v1 > F.bb[1] && v0 < F.bb[3]) { F.pieces.push({ u0: u0, v0: v0, u1: u1, v1: v1, m: m, gf: gf, r: r, fl: fl }); return; }
    plainPiece(F, u0, v0, u1, v1, m, gf, r, fl);
  }

  /* Stein-Raster: row(k, u0, u1, out) liefert [u0, u1, id] je Stein der Reihe k, at(u, v) den Stein an der Stelle */
  const imod = (a, n) => ((a % n) + n) % n;
  function gridP(P, sh0) {
    return {
      rowH: P.h, ms: Math.max(0.002, P.mortar || 0.005),
      row(k, u0, u1, out) { const R = brickRow(P, k), w = R.w, o = R.off + sh0; for (let n = Math.floor((u0 + o) / w); n * w - o < u1; n++) out.push([n * w - o, (n + 1) * w - o, k * 7919 + n * 13]); },
      at(u, v) { const k = Math.floor(v / P.h), R = brickRow(P, k), w = R.w, o = R.off + sh0, n = Math.floor((u + o) / w); return [n * w - o, (n + 1) * w - o, k * P.h, (k + 1) * P.h, k * 7919 + n * 13, k]; }
    };
  }
  function gridM(M, sh0) {
    return {
      rowH: M.course, ms: M.m / 2,
      row(k, u0, u1, out) {
        const row = M.segs[imod(k, M.rows)], hm = M.m / 2;
        for (let n = Math.floor((u0 - sh0) / M.W) - 1; n * M.W + sh0 - M.m < u1; n++) row.forEach((sg, i) => {
          if (sg[0] < 0 || sg[0] >= M.W) return;
          const a = sg[0] + n * M.W + sh0 - hm, b = a + sg[1] + M.m; if (b > u0 && a < u1) out.push([a, b, k * 7919 + n * 131 + i]);
        });
      },
      at(u, v) { const k = Math.floor(v / M.course), tmp = []; this.row(k, u - 1e-4, u + 1e-4, tmp); const c = tmp.find((q) => u >= q[0] && u < q[1]) || tmp[0] || [u - 0.05, u + 0.05, k * 7919]; return [c[0], c[1], k * M.course, (k + 1) * M.course, c[2], k]; }
    };
  }
  function gridF(g) {
    return {
      rowH: g, ms: 0, fine: true,
      row(k, u0, u1, out) { for (let n = Math.floor(u0 / g); n * g < u1; n++) out.push([n * g, (n + 1) * g, k * 7919 + n * 13]); },
      at(u, v) { const k = Math.floor(v / g), n = Math.floor(u / g); return [n * g, (n + 1) * g, k * g, (k + 1) * g, k * 7919 + n * 13, k]; }
    };
  }
  const DEFB = { w: 0.25, h: 0.0775, mortar: 0.005, off: 0.5, offF: 2, sq: 1, sqF: 2 };
  function layersOf(m, tx) {
    const t = m.type, Lz = p.breakLayer, nb = Math.max(1, Math.round(Lz / 0.115)), Lb = Lz / nb, out = [], FG = quick ? 0.08 : 0.045;
    const bricks = (z, mk, cA, cB) => { for (let i = 0; i < nb; i++) out.push({ z0: z + i * Lb, z1: z + (i + 1) * Lb, G: mk(i % 2), cA: cA, cB: cB, brick: true }); };
    let zEnd = Lz, core = col.breakCore, rebar = false;
    if (t === "ziegel") {
      const mk = tx && tx.proc ? (o) => gridP(tx.proc, o ? tx.proc.w / 2 : 0) : tx && tx.masonry ? (o) => gridM(tx.masonry, o ? tx.masonry.u / 2 : 0) : (o) => gridP(DEFB, o ? 0.125 : 0);
      bricks(0, mk, m.col, col.brick2);
    } else if (t === "sandstein") {
      const G0 = tx && tx.masonry ? gridM(tx.masonry, 0) : gridP({ w: p.blockL + 0.01, h: p.blockH + 0.01, mortar: 0.005, off: 0.5, offF: 2, sq: 1, sqF: 2 }, 0);
      out.push({ z0: 0, z1: Lz, G: G0, cA: m.col, cB: sh(m.col, 1.12), brick: true });
    } else if (t === "holz") {
      out.push({ z0: 0, z1: 0.025, G: gridP({ w: 1.8, h: p.boardW, mortar: 0.002, off: 0.5, offF: 2, sq: 1, sqF: 2 }, 0), cA: m.col, cB: sh(m.col, 0.85) });
      zEnd = 0.025; core = mixc(col.breakCore, DARK, 0.55);
    } else if (t === "beton") { out.push({ z0: 0, z1: 0.02, G: gridF(FG), cA: m.col, cB: m.col }); zEnd = 0.02; core = sh(m.col, 0.78); rebar = true; }
    else if (t === "metall") { out.push({ z0: 0, z1: 0.015, G: gridF(FG), cA: m.col, cB: m.col }); zEnd = 0.015; core = mixc(col.breakCore, [0.62, 0.45, 0.14], 0.55); }   /* Dämmung hinter dem Blech */
    else {   /* Putz, Lehm: Außenputz, dahinter verdecktes Mauerwerk, dahinter Putz */
      const sk = p.breakSkin; out.push({ z0: 0, z1: sk, G: gridF(FG), cA: m.col, cB: m.col, skin: true });
      bricks(sk, (o) => gridP(DEFB, o ? 0.125 : 0), col.breakBrick, sh(col.breakBrick, 0.72)); zEnd = sk + Lz;
    }
    return { L: out, zEnd: zEnd, core: core, rebar: rebar, wallT: Math.max(0.42, zEnd + 0.06) };
  }
  const dk = (z) => 1 - 0.45 * Math.min(1, z / 0.45);
  const cellCol = (ly, id) => sh(mixc(ly.cA, ly.cB, Math.pow(h01(id, 3), 1.5) * 0.85), 0.88 + 0.22 * h01(id, 4));
  /* Quader im Fassaden-System: Mitte (u, v, w), Halbmaße, gedreht um Hochachse (yaw) und Querachse (pitch) */
  function fobox(g, F, u, v, w, hx, hy, hz, yaw, pitch, c) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const ax = V.add(V.mul(F.U, cy), V.mul(F.N, sy)), az0 = V.add(V.mul(F.N, cy), V.mul(F.U, -sy));
    const ay = V.add(V.mul(Y, cp), V.mul(az0, -sp)), az = V.add(V.mul(az0, cp), V.mul(Y, sp));
    g.obox(F.P(u, v, w), ax, ay, az, hx, hy, hz, c, 0);
  }

  function brokenPiece(F, q, inPiece) {
    const MG = 1.0, L0 = F.allL.list.filter((d) => { const e = reach(d); return d.u + e[0] > q.u0 - MG && d.u - e[0] < q.u1 + MG && d.v + e[1] > q.v0 - MG && d.v - e[1] < q.v1 + MG; });
    const whole = () => plainPiece(F, q.u0, q.v0, q.u1, q.v1, q.m, q.gf, q.r, q.fl);
    if (!L0.length) return whole();
    const L = mkIdx(L0, 2.7, BSX, BSY);
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    L0.forEach((o) => { const e = reach(o); a = Math.min(a, o.u - e[0]); b = Math.max(b, o.u + e[0]); c = Math.min(c, o.v - e[1]); d = Math.max(d, o.v + e[1]); });
    const ra = { u0: Math.max(q.u0, a), u1: Math.min(q.u1, b), v0: Math.max(q.v0, c), v1: Math.min(q.v1, d) };
    if (ra.u1 - ra.u0 < 0.01 || ra.v1 - ra.v0 < 0.01) return whole();
    const pp = (u0, v0, u1, v1) => plainPiece(F, u0, v0, u1, v1, q.m, q.gf, q.r, q.fl && v0 <= q.v0 + 1e-6);
    pp(q.u0, q.v0, q.u1, ra.v0); pp(q.u0, ra.v1, q.u1, q.v1); pp(q.u0, ra.v0, ra.u0, ra.v1); pp(ra.u1, ra.v0, q.u1, ra.v1);

    const m = q.m, tx = facTexOf(m), LS = layersOf(m, tx), salt = F.ti * 8 + F.si + 1, EPS = 1e-3;
    const memo = new Map();
    const remCell = (li, cl) => {
      const key = li + "," + cl[5] + "," + Math.round(cl[0] * 2000);
      let r = memo.get(key); if (r != null) return r;
      const ly = LS.L[li], cu = (cl[0] + cl[1]) / 2, cv = (cl[2] + cl[3]) / 2, S = covAt(L, cu, cv);
      if (ly.skin) r = S + p.breakSpall * 0.35 > 0;
      else if (ly.G.fine) r = S > 0;
      else r = depthOf(S, cu, cv) > ly.z0 + 0.4 * (ly.z1 - ly.z0);
      memo.set(key, r); return r;
    };
    const remAt = (li, u, v) => inPiece(u, v) && remCell(li, LS.L[li].G.at(u, v));
    const nAmt = m.type === "ziegel" || m.type === "lehm" ? 0.1 : m.type === "beton" ? 0.07 : 0.035, plainC = sh(m.col, 1 + (q.r - 0.5) * nAmt);
    if (tx) { const k = 1 + (q.r - 0.5) * 0.05; tx.geo.uvFn = (pt) => [((pt[0] - F.O[0]) * F.U[0] + (pt[2] - F.O[2]) * F.U[2]) / tx.tw, pt[1] / tx.th]; tx.kc = [k, k, k]; }
    const frontTop = (u0, v0, u1, v1, grid) => {
      if (!tx) { fq(gW, F, u0, v0, u1, v1, 0, plainC); return; }
      const g = tx.geo;
      if (grid && tx.proc && p.brick3D && !quick) brickProc3D(g, F, u0, v0, u1, v1, tx.proc, tx.kc);
      else if (grid && tx.masonry && p.brick3D && !quick) masonry3D(g, F, u0, v0, u1, v1, tx.masonry, tx.kc);
      else fq(g, F, u0, v0, u1, v1, 0, tx.kc);
    };
    const sideU = (u, v0, v1, z0, z1, cc, dir) => gK.quad(F.P(u, v0, -z0), F.P(u, v0, -z1), F.P(u, v1, -z1), F.P(u, v1, -z0), cc, V.mul(F.U, dir));
    const sideV = (v, u0, u1, z0, z1, cc, dir) => gK.quad(F.P(u0, v, -z0), F.P(u1, v, -z0), F.P(u1, v, -z1), F.P(u0, v, -z1), cc, [0, dir, 0]);
    /* Kante oben/unten: Nachbarsteine der anderen Reihe einzeln prüfen (Versatz im Verband) */
    const edgeV = (li, v, side, u0, u1, z0, z1, cc) => {
      const G = LS.L[li].G, sv = v + side * EPS, kk = Math.floor(sv / G.rowH), nb = [];
      G.row(kk, u0, u1, nb);
      nb.forEach((n) => { const x0 = Math.max(u0, n[0]), x1 = Math.min(u1, n[1]); if (x1 - x0 < 1e-4) return; if (!remAt(li, (x0 + x1) / 2, sv)) sideV(v, x0, x1, z0, z1, cc, -side); });
    };
    let removedBricks = 0;
    LS.L.forEach((ly, li) => {
      const G = ly.G, top = li === 0, k0 = Math.floor(ra.v0 / G.rowH), k1 = Math.ceil(ra.v1 / G.rowH), cells = [];
      for (let k = k0; k < k1; k++) {
        const va = Math.max(ra.v0, k * G.rowH), vb = Math.min(ra.v1, (k + 1) * G.rowH); if (vb - va < 1e-4) continue;
        cells.length = 0; G.row(k, ra.u0, ra.u1, cells);
        let run = null;
        const flush = () => {
          if (!run) return;
          if (top) frontTop(run[0], va, run[1], vb, false); else fq(gK, F, run[0], va, run[1], vb, -ly.z0, sh(ly.cA, 0.9 * dk(ly.z0)));
          run = null;
        };
        cells.forEach((cl) => {
          const ua = Math.max(ra.u0, cl[0]), ub = Math.min(ra.u1, cl[1]); if (ub - ua < 1e-4) return;
          const full = [cl[0], cl[1], k * G.rowH, (k + 1) * G.rowH, cl[2], k], id = cl[2] * 31 + salt * 977 + li * 7;
          const rm = remCell(li, full), cu = (cl[0] + cl[1]) / 2, cv = (k + 0.5) * G.rowH;
          if (!rm) {
            if (!top) {   /* tiefere Schicht: nur zeichnen, wo die Schicht davor fehlt */
              const xs = [(ua + ub) / 2, ua + (ub - ua) * 0.2, ub - (ub - ua) * 0.2], ys = [(va + vb) / 2, va + (vb - va) * 0.2, vb - (vb - va) * 0.2];
              if (!(remAt(li - 1, xs[0], ys[0]) || remAt(li - 1, xs[1], ys[1]) || remAt(li - 1, xs[2], ys[2]) || remAt(li - 1, xs[1], ys[2]) || remAt(li - 1, xs[2], ys[1]))) { flush(); return; }
            }
            if (G.fine) { if (run && Math.abs(run[1] - ua) < 1e-6) run[1] = ub; else { flush(); run = [ua, ub]; } return; }
            const ms = G.ms;
            if (top) {
              const S = covAt(L, cu, cv);
              if (ly.brick && S > -0.14 && h01(id, 7) < p.breakLoose * 0.5 && ub - ua > (cl[1] - cl[0]) * 0.8) {   /* lockerer Stein: steht etwas über, leicht verdreht */
                const out = 0.006 + 0.04 * h01(id, 8), hz = Math.min(ly.z1, 0.12) / 2;
                fobox(gK, F, cu, cv, out - hz, (cl[1] - cl[0]) / 2 - ms, G.rowH / 2 - ms, hz, (h01(id, 9) - 0.5) * 0.12, (h01(id, 10) - 0.5) * 0.08, cellCol(ly, id));
                return;
              }
              frontTop(ua, va, ub, vb, true); return;
            }
            const bc = sh(cellCol(ly, id), 0.86 * dk(ly.z0));
            fq(gK, F, Math.min(ub, ua + ms), Math.min(vb, va + ms), Math.max(ua, ub - ms), Math.max(va, vb - ms), -ly.z0, bc);
            fq(gK, F, ua, va, ub, vb, -ly.z0 - 0.006, sh(col.mortar, 0.7 * dk(ly.z0)));
            return;
          }
          flush();
          const cc = sh(G.fine ? ly.cA : cellCol(ly, id + 1), (ly.skin ? 0.92 : 0.8) * dk(ly.z0));
          if (!remAt(li, ua - EPS, (va + vb) / 2)) sideU(ua, va, vb, ly.z0, ly.z1, cc, 1);
          if (!remAt(li, ub + EPS, (va + vb) / 2)) sideU(ub, va, vb, ly.z0, ly.z1, cc, -1);
          edgeV(li, va, -1, ua, ub, ly.z0, ly.z1, sh(cc, 1.08));
          edgeV(li, vb, 1, ua, ub, ly.z0, ly.z1, sh(cc, 0.75));
          if (G.fine) { if (h01(id, 11) < (ly.skin ? 0.22 : 0.12)) F.deb.push({ u: cu, v: cv, hx: G.rowH * (0.4 + h01(id, 12) * 0.5), hy: (ly.z1 - ly.z0) * 0.5 + 0.004, hz: G.rowH * (0.3 + h01(id, 13) * 0.4), c: ly.cA, flat: true }); return; }
          if (ub - ua < (cl[1] - cl[0]) * 0.5) return;
          removedBricks++;
          const hx = (cl[1] - cl[0]) / 2 - G.ms, hy = G.rowH / 2 - G.ms, hz = Math.min(ly.z1 - ly.z0, 0.12) / 2;
          if (top && ly.brick && depthOf(covAt(L, cu, cv), cu, cv) < ly.z1 * 1.25 && h01(id, 14) < p.breakLoose * 0.32 && !remAt(li, cu, k * G.rowH - EPS)) {
            /* halb herausgezogener Stein, vorne etwas abgesackt */
            const pull = (ly.z1 - ly.z0) * (0.35 + 0.3 * h01(id, 15)), pit = 0.05 + 0.18 * h01(id, 16);
            fobox(gK, F, cu, cv - Math.sin(pit) * hz, -ly.z0 - hz + pull, hx, hy, hz, (h01(id, 17) - 0.5) * 0.2, -pit, cellCol(ly, id));
          } else F.deb.push({ u: cu, v: cv, hx: hx, hy: hy, hz: hz, c: cellCol(ly, id) });
        });
        flush();
      }
    });

    /* Putz bzw. Kern in der Tiefe: Höhenfeld, das der Bruchtiefe folgt; bei Durchbruch offen */
    const gc = quick ? 0.12 : 0.07, nu = Math.max(1, Math.ceil((ra.u1 - ra.u0) / gc)), nv = Math.max(1, Math.ceil((ra.v1 - ra.v0) / gc));
    const du = (ra.u1 - ra.u0) / nu, dv = (ra.v1 - ra.v0) / nv, Z = new Float32Array((nu + 1) * (nv + 1)), SS = new Float32Array((nu + 1) * (nv + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = ra.u0 + i * du, v = ra.v0 + j * dv, S = covAt(L, u, v), ix = j * (nu + 1) + i;
      const zz = Math.max(LS.zEnd, depthOf(S, u, v)); SS[ix] = S;
      Z[ix] = Math.min(LS.wallT, zz + (zz > LS.zEnd + 0.004 ? 0.005 * vn(u * 9 + 5, v * 9 - 9) : 0));
    }
    const vc = (u, v, z) => sh(LS.core, (0.84 + 0.1 * vn(u * 5 + 3, v * 5) + 0.06 * vn(u * 17, v * 17 + 4)) * dk(z));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a0 = j * (nu + 1) + i, a1 = a0 + 1, a2 = a0 + nu + 2, a3 = a0 + nu + 1;
      if (Math.max(SS[a0], SS[a1], SS[a2], SS[a3]) < -0.35) continue;
      const u0 = ra.u0 + i * du, v0 = ra.v0 + j * dv, u1 = u0 + du, v1 = v0 + dv, zt = LS.wallT - 1e-3;
      if (Z[a0] >= zt && Z[a1] >= zt && Z[a2] >= zt && Z[a3] >= zt) {
        const T0 = F.thru || (F.thru = [1e9, 1e9, -1e9, -1e9]); T0[0] = Math.min(T0[0], u0); T0[1] = Math.min(T0[1], v0); T0[2] = Math.max(T0[2], u1); T0[3] = Math.max(T0[3], v1); F.wallT = LS.wallT; continue;
      }
      const za = (Z[a0] + Z[a1] + Z[a2] + Z[a3]) / 4, A = F.P(u0, v0, -Z[a0]), B = F.P(u1, v0, -Z[a1]), C = F.P(u1, v1, -Z[a2]), D = F.P(u0, v1, -Z[a3]);
      const cA = vc(u0, v0, Z[a0]), cB = vc(u1, v0, Z[a1]), cC = vc(u1, v1, Z[a2]), cD = vc(u0, v1, Z[a3]);
      gK.m.triFlat(A, B, C, cA, cB, cC); gK.m.triFlat(A, C, D, cA, cC, cD);
      if (za > LS.zEnd + 0.03 && h01(a0 + salt * 100000, 19) < 0.1) F.deb.push({ u: (u0 + u1) / 2, v: (v0 + v1) / 2, hx: 0.015 + 0.03 * h01(a0, 20), hy: 0.012 + 0.02 * h01(a0, 21), hz: 0.015 + 0.03 * h01(a0, 22), c: LS.core });
    }
    /* Beton: Bewehrungsstäbe, wo der Beton bis hinter die Stäbe fehlt */
    if (LS.rebar) {
      const bar = (vert, at, s0, s1) => {
        let st = null;
        for (let x = s0; ; x = Math.min(s1, x + 0.03)) {
          const u = vert ? at : x, v = vert ? x : at, ok = depthOf(covAt(L, u, v), u, v) > 0.065;
          if (ok && st == null) st = x;
          if ((!ok || x >= s1) && st != null) { if (x - st > 0.04) { if (vert) fbox(gM, F, at - 0.006, at + 0.006, st, x, -0.052, -0.04, RUST, 0); else fbox(gM, F, st, x, at - 0.006, at + 0.006, -0.064, -0.052, RUST, 0); } st = null; }
          if (x >= s1) break;
        }
      };
      for (let u = Math.ceil(ra.u0 / 0.15) * 0.15; u < ra.u1; u += 0.15) bar(true, u, ra.v0, ra.v1);
      for (let v = Math.ceil(ra.v0 / 0.15) * 0.15 + 0.07; v < ra.v1; v += 0.15) bar(false, v, ra.u0, ra.u1);
    }
    F.removed = (F.removed || 0) + removedBricks;
  }

  /* Dunkler Raum hinter einem Durchbruch */
  function cavity(F) {
    const T0 = F.thru, wT = F.wallT, wb = wT + 2.4, u0 = Math.max(-0.2, T0[0] - 0.8), u1 = Math.min(F.len + 0.2, T0[2] + 0.8), v0 = Math.max(F.base + 0.05, T0[1] - 0.8), v1 = Math.min(F.top - 0.05, T0[3] + 0.8);
    const c = sh(col.interior, 0.22), c2 = sh(col.interior, 0.15);
    gI.quad(F.P(u0, v0, -wb), F.P(u1, v0, -wb), F.P(u1, v1, -wb), F.P(u0, v1, -wb), c, F.N);
    gI.quad(F.P(u0, v0, -wT), F.P(u0, v0, -wb), F.P(u0, v1, -wb), F.P(u0, v1, -wT), c2, F.U);
    gI.quad(F.P(u1, v0, -wT), F.P(u1, v0, -wb), F.P(u1, v1, -wb), F.P(u1, v1, -wT), c2, V.mul(F.U, -1));
    gI.quad(F.P(u0, v0, -wT), F.P(u1, v0, -wT), F.P(u1, v0, -wb), F.P(u0, v0, -wb), sh(col.interior, 0.3), Y);
    gI.quad(F.P(u0, v1, -wT), F.P(u1, v1, -wT), F.P(u1, v1, -wb), F.P(u0, v1, -wb), c2, [0, -1, 0]);
  }
  /* Schutt: herausgefallene Steine, Putzbrocken und Krümel am Fuß der Wand */
  function debris(F) {
    const list = F.deb; if (!list || !list.length || p.breakDebris <= 0) return;
    let yb = 0;
    for (let j = F.ti - 1; j >= 0; j--) { const t = T[j], P0 = F.P(((F.bb[0] + F.bb[2]) / 2), 0, 0.6); if (P0[0] > t.x0 && P0[0] < t.x1 && P0[2] > t.z0 && P0[2] < t.z1) { yb = t.y1; break; } }
    const hm = new Map(), cap = quick ? 250 : 900, R = rng(hash(PSEED, 5000 + F.ti * 8 + F.si));
    let n = 0;
    for (let i = 0; i < list.length && n < cap; i++) {
      const d = list[i]; if (R() > p.breakDebris) continue; n++;
      const fall = Math.max(0, d.v - yb), g = (R() + R() + R() - 1.5) * 0.7;
      const u = clamp(d.u + g * (0.25 + fall * 0.04), 0.05, F.len - 0.05), w = 0.05 + Math.pow(R(), 1.7) * (0.35 + Math.min(1.6, fall * 0.09));
      const key = Math.round(u / 0.18) + "," + Math.round(w / 0.18), h = hm.get(key) || 0;
      const lie = d.flat ? 0 : (R() < 0.6 ? 1 : 0);   /* Steine liegen meist flach */
      const hx = d.hx, hy = lie ? Math.min(d.hy, d.hz) : d.hy, hz = lie ? Math.max(d.hy, d.hz) : d.hz;
      fobox(gD, F, u, yb + h + hy * 0.95, w + hz, hx, hy, hz, R() * Math.PI * 2, (R() - 0.5) * 0.5, sh(d.c, 0.82 + R() * 0.3));
      hm.set(key, Math.min(0.7, h + hy * 1.3));
    }
  }
  function brokenFacade(F) {
    const PC = F.pieces;
    const PB = new Map();   /* Wandstücke nach 1-m-Feldern, damit die Nachbarsuche schnell bleibt */
    PC.forEach((q) => { for (let i = Math.floor(q.u0); i <= Math.floor(q.u1); i++) for (let j = Math.floor(q.v0); j <= Math.floor(q.v1); j++) { const k = i * 100003 + j; let a = PB.get(k); if (!a) PB.set(k, (a = [])); a.push(q); } });
    const inPiece = (u, v) => { const A = PB.get(Math.floor(u) * 100003 + Math.floor(v)); if (!A) return false; for (let i = 0; i < A.length; i++) { const q = A[i]; if (u > q.u0 && u < q.u1 && v > q.v0 && v < q.v1) return true; } return false; };
    PC.forEach((q) => brokenPiece(F, q, inPiece));
    if (F.thru) cavity(F);
    debris(F);
  }

  /* Efeu: Ranken wachsen von unten in die gemalte Fläche, verzweigen sich, Blätter stehen vor der Wand ab */
  let IVYN = 0, IVYT = 0;
  function ivyOn(F, topY) {
    const Ls = F.ivy, IX = mkIdx(Ls, 1.35, 1, 1), R = rng(hash(PSEED, 9000 + F.ti * 8 + F.si)), st = 0.07;
    const mask = (u, v) => {
      if (u < 0.02 || u > F.len - 0.02 || v < F.base || v > topY) return -1;
      const Ln = near(IX, u, v); if (!Ln.length) return -1;
      let s = -9; for (let i = 0; i < Ln.length; i++) { const d = Ln[i], q = 1 - Math.hypot(u - d.u, v - d.v) / d.r; if (q > s) s = q; }
      return s + 0.22 * vn(u * 1.9 + 50, v * 1.9 - 20);
    };
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    Ls.forEach((q) => { a = Math.min(a, q.u - q.r * 1.3); b = Math.max(b, q.u + q.r * 1.3); c = Math.min(c, q.v - q.r * 1.3); d = Math.max(d, q.v + q.r * 1.3); });
    const sp = 0.5 / p.ivyDensity, queue = [], stems = [];
    for (let u = a + sp * (0.3 + R() * 0.4); u < b; u += sp * (0.7 + R() * 0.6)) {
      let inside = false;
      for (let v = Math.max(F.base, c); v < Math.min(topY, d); v += 0.08) { const mm = mask(u, v) > 0; if (mm && !inside) queue.push({ u: u, v: v, th: Math.PI / 2 + (R() - 0.5) * 0.5, lvl: 0 }); inside = mm; }
    }
    const wan = p.ivyWander;
    while (queue.length && stems.length < 2500) {
      const s0 = queue.shift(); let u = s0.u, v = s0.v, th = s0.th; const pts = [[u, v, th]];
      for (let i = 0; i < 300; i++) {
        th += (R() - 0.5) * wan * 0.9; th += (Math.PI / 2 - th) * (0.1 - wan * 0.06);
        let nu = u + Math.cos(th) * st, nv = v + Math.sin(th) * st;
        if (mask(nu, nv) <= 0) { const t2 = th + (R() < 0.5 ? 1 : -1) * (0.9 + R() * 0.5); nu = u + Math.cos(t2) * st; nv = v + Math.sin(t2) * st; if (mask(nu, nv) <= 0) break; th = t2; }
        u = nu; v = nv; pts.push([u, v, th]);
        if (R() < p.ivyBranch * 0.05 && queue.length < 4000) queue.push({ u: u, v: v, th: th + (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.8), lvl: s0.lvl + 1 });
      }
      if (pts.length > 2) stems.push({ pts: pts, lvl: s0.lvl });
    }
    const leafMax = quick ? 9000 : 24000, step = p.ivyLeaf * (1.3 - p.ivyFull * 0.85);
    const O = quick ? [[0, 1], [0.6, 0.1], [0, -0.15], [-0.6, 0.1]] : [[0, 1], [0.55, 0.42], [0.62, -0.05], [0, -0.12], [-0.62, -0.05], [-0.55, 0.42]];
    let leaves = IVYN;
    stems.forEach((S) => {
      if (!quick && S.lvl < 2 && IVYT < 70000) {
        const P3 = S.pts.filter((_, i) => i % 3 === 0 || i === S.pts.length - 1).map((q) => F.P(q[0], q[1], 0.012 + 0.006 * vn(q[0] * 7, q[1] * 7)));
        const r0 = Math.max(0.004, 0.013 - S.lvl * 0.003);
        if (P3.length > 1) { gV.m.tube(P3, P3.map((_, i) => r0 * (1 - 0.55 * i / P3.length)), 3, () => col.ivyStem, {}); IVYT += P3.length * 6; }
      }
      let acc = 0;
      for (let i = 1; i < S.pts.length && leaves < leafMax; i++) {
        acc += st; if (acc < step) continue; acc -= step;
        const nL = p.ivyFull > 0.6 && R() < p.ivyFull - 0.4 ? 2 : 1;
        for (let j = 0; j < nL; j++) {
          const q = S.pts[i], th = q[2], s = p.ivyLeaf * (0.55 + R() * 0.75), lat = (R() - 0.5) * p.ivyLeaf * 2.4, alo = (R() - 0.5) * p.ivyLeaf;
          const cu = q[0] - Math.sin(th) * lat + Math.cos(th) * alo, cv = q[1] + Math.cos(th) * lat + Math.sin(th) * alo, w = 0.02 + Math.pow(R(), 0.8) * p.ivyDepth;
          const C = F.P(cu, cv, w), n = V.norm(V.add(V.add(F.N, V.mul(F.U, (R() - 0.5) * 0.9)), V.mul(Y, R() * 0.7 - 0.15)));
          const t0 = V.add(V.add(V.mul(Y, -0.6), V.mul(F.U, (R() - 0.5) * 1.6)), V.mul(F.N, 0.25)), tip = V.norm(V.sub(t0, V.mul(n, V.dot(t0, n)))), sd = V.cross(n, tip);
          const pt = (x, y, z) => V.add(C, V.add(V.add(V.mul(sd, x * s), V.mul(tip, y * s)), V.mul(n, z * s)));
          const cc = sh(mixc(col.ivy1, col.ivy2, Math.pow(R(), 1.4)), 0.78 + R() * 0.35), ctr = pt(0, 0.2, 0.1);
          for (let k = 0; k < O.length; k++) { const e0 = O[k], e1 = O[(k + 1) % O.length]; gV.tri(ctr, pt(e0[0], e0[1], 0), pt(e1[0], e1[1], 0), cc, n); }
          leaves++;
        }
      }
    });
    IVYN = leaves;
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
    const sw = o.shutter && !o.door && !o.shop && o.type !== "band" ? Math.min(hw, 0.7) : 0;
    block(x0 - 0.15 - sw, x1 + 0.15 + sw);
    const ap = []; if (arch) for (let k = 0; k <= AN; k++) { const th = Math.PI * (1 - k / AN); ap.push([cx + hw * Math.cos(th), ys + (y1 - ys) * Math.sin(th)]); }
    gW.quad(F.P(x0, y0, 0), F.P(x0, y0, -d), F.P(x0, ys, -d), F.P(x0, ys, 0), revC, F.U);
    gW.quad(F.P(x1, y0, 0), F.P(x1, y0, -d), F.P(x1, ys, -d), F.P(x1, ys, 0), revC, V.mul(F.U, -1));
    gW.quad(F.P(x0, y0, 0), F.P(x1, y0, 0), F.P(x1, y0, -d), F.P(x0, y0, -d), sh(revC, 1.08), Y);
    if (!arch) gW.quad(F.P(x0, ys, 0), F.P(x1, ys, 0), F.P(x1, ys, -d), F.P(x0, ys, -d), sh(revC, 0.85), [0, -1, 0]);
    else for (let k = 0; k < AN; k++) {
      const a = ap[k], b = ap[k + 1], mu = (a[0] + b[0]) / 2 - cx, mv = (a[1] + b[1]) / 2 - ys;
      gW.quad(F.P(a[0], a[1], 0), F.P(b[0], b[1], 0), F.P(b[0], b[1], -d), F.P(a[0], a[1], -d), sh(revC, 0.9), V.add(V.mul(F.U, -mu), V.mul(Y, -mv)));
    }
    const gc = o.glass || glassCol(o.r[0], o.r[1]), gw = -d + 0.02;
    if (o.door && !o.shop) {
      const dt = Math.min(o.doorTop || ys, ys);
      if (o.hangar) {   /* Hangartor: Schiebeflügel im Wechsel vorne/hinten, oben eine Laufschiene */
        const n = Math.max(2, Math.round((x1 - x0) / 3.6));
        for (let i = 0; i < n; i++) {
          const u0 = x0 + (x1 - x0) * i / n, u1 = x0 + (x1 - x0) * (i + 1) / n, wo = gw + (i % 2 ? 0 : 0.14), pc = sh(col.door, i % 2 ? 1 : 0.93);
          fbox(gT, F, u0 + 0.01, u1 - 0.01, y0, dt, wo - 0.01, wo + 0.06, pc, 1);
          if (det) {
            fq(gG, F, u0 + 0.3, dt - Math.min(1.7, (dt - y0) * 0.26), u1 - 0.3, dt - 0.55, wo + 0.065, gc);
            for (let k = 1; k < 4; k++) { const v = y0 + (dt - y0) * 0.6 * k / 4; fq(gT, F, u0 + 0.08, v - 0.03, u1 - 0.08, v + 0.03, wo + 0.062, sh(pc, 0.82)); }
          }
        }
        fbox(gM, F, x0 - 0.5, x1 + 0.5, ys, ys + 0.35, 0, 0.35, sh(col.metal, 0.9), 1);
      } else if (o.roll) {   /* Rolltor */
        const n = Math.max(4, Math.round((dt - y0) / 0.22));
        for (let i = 0; i < n; i++) fq(gM, F, x0, y0 + (dt - y0) * i / n, x1, y0 + (dt - y0) * (i + 1) / n, gw, sh(o.rollCol || col.metal, i % 2 ? 0.82 : 0.95));
      } else if (o.single) {
        fbox(gT, F, x0 + 0.02, x1 - 0.02, y0, dt, gw - 0.01, gw + 0.05, col.door, 1);
        if (det) fq(gG, F, x0 + 0.2, y0 + (dt - y0) * 0.55, x1 - 0.2, dt - 0.2, gw + 0.055, gc);
      } else {
        const lc = col.door;
        fbox(gT, F, x0 + 0.02, cx - 0.01, y0, dt, gw - 0.01, gw + 0.05, lc, 1); fbox(gT, F, cx + 0.01, x1 - 0.02, y0, dt, gw - 0.01, gw + 0.05, lc, 1);
        if (det) { const gy0 = y0 + (dt - y0) * 0.45, gy1 = dt - 0.18; fq(gG, F, x0 + 0.14, gy0, cx - 0.12, gy1, gw + 0.055, gc); fq(gG, F, cx + 0.12, gy0, x1 - 0.14, gy1, gw + 0.055, gc); }
      }
      if (ys - dt > 0.12) { fq(gG, F, x0, dt, x1, ys, gw, gc); fbox(gT, F, x0, x1, dt - 0.04, dt + 0.04, gw - 0.01, gw + 0.06, col.frame); }
    } else {
      const glc = p.interior ? col.glass : gc;
      fq(gG, F, x0, y0, x1, ys, gw, glc);
      if (arch) { const c0 = F.P(cx, ys, gw); for (let k = 0; k < AN; k++) gG.tri(c0, F.P(ap[k][0], ap[k][1], gw), F.P(ap[k + 1][0], ap[k + 1][1], gw), glc, F.N); }
      if (p.interior) { if (PLAN) (F.ops || (F.ops = [])).push([x0, x1, y0, y1]); else room(F, x0, x1, y0, y1, gw - 0.01, o.shop ? Math.max(p.interiorDepth, 2.5) : p.interiorDepth, o.r); }
    }
    if ((det || o.shop) && !o.roll && !o.hangar) {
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
        if (o.trans) o.trans.forEach(tra);
      }
    }
    if (p.sills && !o.door && !o.shop && !o.balconyDoor && !o.noSill) fbox(gT, F, x0 - 0.06, x1 + 0.06, y0 - 0.06, y0, -d + 0.02, 0.07, col.accent);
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
    if (sw) {
      [[x0 - sw - 0.03, x0 - 0.03], [x1 + 0.03, x1 + sw + 0.03]].forEach((q) => {
        fbox(gT, F, q[0], q[1], y0, ys, 0, 0.04, col.shutter);
        if (det) for (let k = 1; k < 6; k++) { const v = y0 + (ys - y0) * k / 6; fq(gT, F, q[0] + 0.05, v - 0.015, q[1] - 0.05, v + 0.015, 0.042, sh(col.shutter, 0.6)); }
      });
    }
    if (arch && o.wallTop > y1 + 0.004) {
      const tx = facTexOf(m), g = tx ? tx.geo : gW, kk = 1 + (o.r[2] - 0.5) * 0.05, c = tx ? [kk, kk, kk] : sh(m.col, 1 + (o.r[2] - 0.5) * 0.06), TL = F.P(x0, o.wallTop, 0), TR = F.P(x1, o.wallTop, 0), half = AN / 2;
      if (tx) g.uvFn = (q) => [((q[0] - F.O[0]) * F.U[0] + (q[2] - F.O[2]) * F.U[2]) / tx.tw, q[1] / tx.th];   /* Zwickel über dem Bogen mit Fassadentextur (seit v0.17) */
      for (let k = 0; k < half; k++) g.tri(TL, F.P(ap[k][0], ap[k][1], 0), F.P(ap[k + 1][0], ap[k + 1][1], 0), c, F.N);
      for (let k = half; k < AN; k++) g.tri(TR, F.P(ap[k][0], ap[k][1], 0), F.P(ap[k + 1][0], ap[k + 1][1], 0), c, F.N);
      g.tri(TL, F.P(ap[half][0], ap[half][1], 0), TR, c, F.N);
    }
  }

  /* Innenraum hinter durchsichtigem Glas (seit v0.14): flache Raumnische mit Rückwand, Boden, Decke, Seiten; Licht oder Vorhang je nach Zufall */
  function room(F, x0, x1, y0, y1, wf, depth, r) {
    const wb = wf - depth, base = col.interior, gv = p.glassVar, k = 0.55 + (r[1] || 0.5) * 0.45;
    let back = sh(base, k);
    if (r[0] < gv * 0.3) back = mixc(base, [0.95, 0.72, 0.4], 0.6);
    gI.quad(F.P(x0, y0, wb), F.P(x1, y0, wb), F.P(x1, y1, wb), F.P(x0, y1, wb), back, F.N);
    gI.quad(F.P(x0, y0, wf), F.P(x0, y0, wb), F.P(x0, y1, wb), F.P(x0, y1, wf), sh(back, 0.8), F.U);
    gI.quad(F.P(x1, y0, wf), F.P(x1, y0, wb), F.P(x1, y1, wb), F.P(x1, y1, wf), sh(back, 0.8), V.mul(F.U, -1));
    gI.quad(F.P(x0, y0, wf), F.P(x1, y0, wf), F.P(x1, y0, wb), F.P(x0, y0, wb), sh(base, 0.45), Y);
    gI.quad(F.P(x0, y1, wf), F.P(x1, y1, wf), F.P(x1, y1, wb), F.P(x0, y1, wb), sh(back, 1.05), [0, -1, 0]);
    if (r[0] >= gv * 0.3 && r[0] < gv * 0.65) {   /* Vorhänge links und rechts */
      const cw = (x1 - x0) * (0.22 + (r[2] || 0.5) * 0.2), cc = sh(col.accent, 0.9);
      gI.quad(F.P(x0, y0 + 0.05, wf - 0.06), F.P(x0 + cw, y0 + 0.05, wf - 0.06), F.P(x0 + cw, y1, wf - 0.06), F.P(x0, y1, wf - 0.06), cc, F.N);
      gI.quad(F.P(x1 - cw, y0 + 0.05, wf - 0.06), F.P(x1, y0 + 0.05, wf - 0.06), F.P(x1, y1, wf - 0.06), F.P(x1 - cw, y1, wf - 0.06), cc, F.N);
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

  function balcAt(t, s, f, b) {
    if (p.balcType === "none" || f < p.balcFrom) return null;
    const ok = p.balcSides === "all" || (p.balcSides === "frontback" ? s % 2 === 0 : s === 0);
    if (!ok || p.facade === "glas" && p.balcType === "franz") return null;
    if (t.i === 0 && fireOn && s === fireSide && (b === fireSb || b === fireSb + 1)) return null;
    if (p.balcType === "galerie") return "galerie";
    const ev = Math.round(p.balcEvery); if ((b + balcOff) % ev !== 0) return null;
    return rng(hash(seedW, 70000 + t.i * 5000 + s * 1000 + b))() < p.balcChance ? p.balcType : null;
  }

  /* ---------- Fachwerk (seit v0.20): Balken liegen vor der Putzfläche (Teil „Rahmen und Details“) ----------
     Je Achse: Eckpfosten bzw. Bundpfosten an den Achsgrenzen, Schwelle unten, Rähm oben, Fensterpfosten, Brüstungs- und Sturzriegel,
     Streben in den Feldern neben dem Fenster (Mann-Figur: oben am Bundpfosten, unten am Fensterpfosten). */
  const FW = p.fwBeam, fwC = col.timber;
  function fwBox(F, u0, u1, v0, v1) { if (u1 - u0 > 0.01 && v1 - v0 > 0.01) fbox(gT, F, u0, u1, v0, v1, 0, 0.045, sh(fwC, 0.93 + pr01(u0 * 3.1 + F.O[0], v0 * 1.7 + F.O[2]) * 0.14)); }
  function fwDiag(F, ua, va, ub, vb) { if (Math.hypot(ub - ua, vb - va) > FW * 1.5) gT.beam(F.P(ua, va, 0.0225), F.P(ub, vb, 0.0225), F.N, 0.045, FW * 0.85, sh(fwC, 0.9)); }
  function fwBay(F, b0, b1, f0, f1, x0, x1, y0, y1, len) {
    const hp = FW / 2, first = b0 < 0.01, last = b1 > len - 0.01, st = p.fwStyle;
    const L0 = first ? FW : b0 + hp, R0 = last ? len - FW : b1 - hp, va = f0 + FW, vb = f1 - FW;
    fwBox(F, first ? 0 : b0 - hp, first ? FW : b0 + hp, f0, f1);
    if (last) fwBox(F, len - FW, len, f0, f1);
    fwBox(F, b0, b1, f0, va); fwBox(F, b0, b1, vb, f1);
    const win = x1 - x0 > 0.2 && y1 - y0 > 0.2;
    if (win) {
      const wa = Math.max(L0, x0 - FW), wb = Math.min(R0, x1 + FW);
      if (x0 - FW > L0 + 0.02) fwBox(F, x0 - FW, x0, va, vb);
      if (x1 + FW < R0 - 0.02) fwBox(F, x1, x1 + FW, va, vb);
      if (y0 - va > FW * 1.5) fwBox(F, wa, wb, y0 - FW, y0);
      if (vb - y1 > FW * 1.2) fwBox(F, wa, wb, y1, y1 + FW);
      const lf = [L0, x0 - FW], rf = [x1 + FW, R0], mid = (va + vb) / 2;
      if (st === "schlicht") { [lf, rf].forEach((q) => { if (q[1] - q[0] > 0.15) fwBox(F, q[0], q[1], mid - hp, mid + hp); }); }
      else {
        const top = st === "streben" ? mid : vb;
        if (lf[1] - lf[0] > 0.22) fwDiag(F, lf[0], top, lf[1], va);
        if (rf[1] - rf[0] > 0.22) fwDiag(F, rf[0], va, rf[1], top);
      }
      if (st === "kreuz" && y0 - FW - va > 0.35 && x1 - x0 > 0.3) { fwDiag(F, x0, va, x1, y0 - FW); fwDiag(F, x0, y0 - FW, x1, va); }
    } else if (R0 - L0 > 0.3) {
      if (st === "kreuz") { fwDiag(F, L0, va, R0, vb); fwDiag(F, L0, vb, R0, va); }
      else if (st === "schlicht") fwBox(F, L0, R0, (va + vb) / 2 - hp, (va + vb) / 2 + hp);
      else fwDiag(F, L0, vb, R0, va);
    }
  }
  /* Giebeldreieck mit Fachwerk: Mittelpfosten, Kehlriegel, zwei Stiele */
  function fwGable(F, len, H, yt) {
    const mid = len / 2, k = (yt - H) / Math.max(0.1, len / 2), hp = FW / 2;
    fwBox(F, mid - hp, mid + hp, H, yt - 0.12);
    const vc = H + (yt - H) * 0.45, hw = (yt - vc) / k;
    if (hw > 0.4) { fwBox(F, mid - hw + 0.05, mid + hw - 0.05, vc - hp, vc + hp); [-1, 1].forEach((sg) => { const u = mid + sg * hw * 0.6; fwBox(F, u - hp, u + hp, H, vc - hp); fwDiag(F, mid + sg * hw * 0.95, H + 0.02, mid + sg * hw * 0.62, vc - hp); }); }
  }

  /* ---------- Obergeschosse einer Block-Stufe ---------- */
  function blockUpper(t, FAC) {
    for (let s = 0; s < 4; s++) {
      const F = FAC[s], nb = nbOf(t, s), len = F.len; curHoles = HOLES[t.i][s];
      for (let li = t.i === 0 ? 1 : 0; li < t.nf; li++) {
        const f = t.fb + li, f0 = floorY(t, li), f1 = floorY(t, li + 1);
        if (p.facade === "glas") {   /* Vorhangfassade */
          const sp = Math.min(0.9, fh * 0.3), r = rng(hash(hash(seedW, 30000 + t.i * 10 + s), f));
          fq(gW, F, 0, f0, len, f0 + sp, 0, sh(col.facade, 1 + (r() - 0.5) * 0.05));
          for (let b = 0; b < nb; b++) { const r1 = r(), r2 = r(); fq(gG, F, b * bw, f0 + sp, (b + 1) * bw, f1, -0.02, p.interior ? col.glass : glassCol(r1, r2)); if (p.interior) { if (PLAN) (F.ops || (F.ops = [])).push([b * bw, (b + 1) * bw, f0 + sp, f1]); else room(F, b * bw + 0.05, (b + 1) * bw - 0.05, f0 + sp, f1, -0.03, p.interiorDepth, [r1, r2, 0.5]); } }
          const fc = col.frame;
          for (let b = 0; b <= nb; b++) { const x = clamp(b * bw, 0.04, len - 0.04); fbox(gT, F, x - 0.04, x + 0.04, f0 + sp, f1, -0.02, 0.06, fc); if (det && b < nb) fbox(gT, F, (b + 0.5) * bw - 0.025, (b + 0.5) * bw + 0.025, f0 + sp, f1, -0.02, 0.04, fc); }
          fbox(gT, F, 0, len, f0 + sp - 0.04, f0 + sp + 0.04, -0.02, 0.06, fc);
        }
        if (p.balcType === "galerie" && balcAt(t, s, f, -1) === "galerie") {
          fbox(gT, F, 0, len, f0 - 0.16, f0 + 0.02, 0, p.balcD, col.balc, 1); if (p.railType !== "staebe") ldB(F, 0, len, f0 - 0.16, f0 + 1, 0, p.balcD, p.railType === "glas" ? sh(col.glass, 1.2) : col.balc, { nah: true, balk: true, c2: sh(col.balc, 0.75) });
          railing(F, 0.02, len - 0.02, p.balcD, f0 + 0.02, true); block(0, len);
        }
        for (let b = 0; b < nb; b++) {
          const b0 = b * bw, b1 = b0 + bw, cx = b0 + bw / 2, rr = rng(hash(hash(seedW, t.i * 100 + s * 10000 + b), f));
          const R6 = [rr(), rr(), rr(), rr(), rr(), rr(), rr(), rr()];
          const bt = balcAt(t, s, f, b), door = !!bt, band = p.winType === "band";
          if (p.facade !== "glas") {
            let ww = band ? bw : bw * p.winW, wh = fh * p.winH, y0 = f0 + (fh - wh) * 0.55, y1 = y0 + wh;
            if (door) { if (!band) ww = Math.max(ww, Math.min(0.95, bw * 0.9)); y0 = f0 + 0.04; y1 = Math.max(y1, f0 + Math.min(fh - 0.32, 2.25)); }
            y1 = Math.min(y1, f1 - 0.12);
            const x0 = band ? b0 : cx - ww / 2, x1 = band ? b1 : cx + ww / 2;
            if (!band) { wallPiece(F, b0, f0, x0, f1, mat, false, R6[2], true); wallPiece(F, x1, f0, b1, f1, mat, false, R6[3], true); }
            wallPiece(F, x0, f0, x1, y0, mat, false, R6[4], true);
            if (!(p.winType === "bogen" && !door)) wallPiece(F, x0, y1, x1, f1, mat, false, R6[5], false);
            opening(F, x0, x1, y0, y1, { type: door ? "hoch" : p.winType, door: false, balconyDoor: door, mat: mat, r: R6, shutter: R6[6] < p.shutters, wallTop: f1, mull: band && det ? [cx] : null });
            if (mat.type === "fachwerk") fwBay(F, b0, b1, f0, f1, x0, x1, y0, y1, len);
            if (!door && R6[7] < p.wallAC && y0 - f0 > 0.75) {
              const a0 = cx - 0.34, a1 = cx + 0.34, v1 = y0 - 0.12, v0 = v1 - 0.45, ac = sh(col.metal, 1.25);
              fbox(gM, F, a0, a1, v0, v1, 0, 0.38, ac);
              if (det) for (let k = 1; k < 5; k++) fq(gM, F, a0 + 0.05, v0 + (v1 - v0) * k / 5 - 0.012, a1 - 0.05, v0 + (v1 - v0) * k / 5 + 0.012, 0.381, sh(col.metal, 0.6));
            }
            if (!band && rr() < p.wallVents && b1 - x1 > 0.55) {
              const a0 = x1 + 0.16, a1 = a0 + 0.3, v1 = y1 - 0.05, v0 = v1 - 0.3;
              fbox(gM, F, a0, a1, v0, v1, 0, 0.03, sh(col.metal, 1.1)); block(a0 - 0.1, a1 + 0.1);
              if (det) for (let k = 1; k < 4; k++) fq(gM, F, a0 + 0.03, v0 + (v1 - v0) * k / 4 - 0.015, a1 - 0.03, v0 + (v1 - v0) * k / 4 + 0.015, 0.031, DARK);
            }
            if (bt === "franz") railing(F, x0 + 0.02, x1 - 0.02, 0.06, y0, false);
          }
          if (bt === "krag") {
            const bwid = bw * p.balcW, u0 = cx - bwid / 2, u1 = cx + bwid / 2;
            fbox(gT, F, u0, u1, f0 - 0.16, f0 + 0.02, 0, p.balcD, col.balc, 1); if (p.railType !== "staebe") ldB(F, u0, u1, f0 - 0.16, f0 + 1, 0, p.balcD, p.railType === "glas" ? sh(col.glass, 1.2) : col.balc, { nah: true, balk: true, c2: sh(col.balc, 0.75) });
            railing(F, u0 + 0.02, u1 - 0.02, p.balcD, f0 + 0.02, true); block(u0 - 0.1, u1 + 0.1);
          }
        }
      }
      if (p.belts && p.facade !== "glas") for (let li = t.i === 0 ? 2 : 1; li < t.nf; li++) { const v = floorY(t, li); cutU(F, -0.07, len + 0.07, v).forEach((q) => fbox(gT, F, q[0], q[1], v - 0.06, v + 0.06, 0, 0.06, col.accent)); }
      const ln = Math.round(p.lisenen);
      if (ln > 0 && p.facade !== "glas") for (let k = 0; k <= nb; k += ln) { const u = k * bw, a = Math.max(0, u - 0.17), b = Math.min(len, u + 0.17); cutV(F, u, t.i === 0 ? gfH : t.y0, t.y1).forEach((q) => fbox(gW, F, a, b, q[0], q[1], 0, 0.07, sh(col.facade, 0.93))); }
      if (p.cornice) cutU(F, -0.34, len + 0.34, t.y1 - 0.2).forEach((q) => { const a = Math.max(-0.25, q[0]), b = Math.min(len + 0.25, q[1]); if (b > a) fbox(gT, F, a, b, t.y1 - 0.34, t.y1 - 0.2, 0, 0.16, col.accent); fbox(gT, F, q[0], q[1], t.y1 - 0.2, t.y1 - 0.04, 0, 0.3, col.accent); });
    }
    curHoles = null;
  }

  /* ---------- Erdgeschoss eines Blocks ---------- */
  const ebFront = p.entrance === "keine" ? -1 : p.entrance === "links" ? 0 : p.entrance === "rechts" ? T0.nbx - 1 : Math.floor(T0.nbx / 2);
  function blockGF(t, FAC) {
    for (let s = 0; s < 4; s++) {
      const F = FAC[s], nb = nbOf(t, s), len = F.len, style = s === 0 || p.gfAllSides ? p.gfType : "wieoben", eb = s === 0 ? ebFront : -1;
      const shopTop = Math.min(gfH * 0.8, gfH - 0.5); curHoles = HOLES[t.i][s];
      for (let b = 0; b < nb; b++) {
        const b0 = b * bw, b1 = b0 + bw, cx = b0 + bw / 2, rr = rng(hash(seedW, 90000 + s * 1000 + b)), R6 = [rr(), rr(), rr(), rr(), rr(), rr(), rr(), rr()];
        const pl = p.plinth, plinthSeg = (a, c) => { if (pl > 0.01 && c - a > 0.004) cutU(F, a, c, pl / 2).forEach((q) => fbox(gW, F, q[0], q[1], 0, pl, 0, 0.05, sh(col.plinth, 1 + (R6[5] - 0.5) * 0.06), 1)); };
        const pa = b === 0 ? -0.05 : b0, pb = b === nb - 1 ? b1 + 0.05 : b1;
        let x0, x1, y0, y1; const o = { mat: gfMat, r: R6 };
        if (b === eb) {
          const dw = Math.min(bw * 0.72, 2.3); x0 = cx - dw / 2; x1 = cx + dw / 2; y0 = 0.02; y1 = Math.max(2.3, Math.min(gfH - 0.45, 3.4));
          o.door = true; o.doorTop = Math.min(2.45, y1); o.noSurround = true;
          fbox(gT, F, x0 - 0.35, x1 + 0.35, 0, 0.16, 0, 0.55, sh(STONE, 1.05), 1); if (det) fbox(gT, F, x0 - 0.2, x1 + 0.2, 0, 0.08, 0.55, 0.85, sh(STONE, 0.95), 1);
          block(x0 - 0.5, x1 + 0.5);
          if (p.canopy === "eingang" || p.canopy === "markisen") {
            const cy = y1 + 0.15; fbox(gT, F, x0 - 0.6, x1 + 0.6, cy, cy + 0.16, 0, 1.5, col.canopy, 1); ldB(F, x0 - 0.6, x1 + 0.6, cy, cy + 0.16, 0, 1.5, col.canopy, { nah: true }); block(x0 - 0.7, x1 + 0.7);
            if (det) [x0 - 0.4, x1 + 0.4].forEach((u) => gM.beam(F.P(u, cy + 1.0, 0.02), F.P(u, cy + 0.16, 1.4), F.U, 0.035, 0.035, col.metal));
          }
        } else if (style === "laden") {
          const shopDoor = R6[3] < 0.28 && Math.abs(b - eb) > 1;
          x0 = cx - bw * 0.42; x1 = cx + bw * 0.42; y0 = shopDoor ? 0.04 : Math.max(0.35, pl + 0.05); y1 = shopTop;
          o.shop = true; o.door = shopDoor;
          if (p.signs) {
            const sc = p.vary > 0 ? SIGN[(Math.floor(R6[4] * 8) + signShift) % 8] : col.canopy, sv0 = y1 + 0.1, sv1 = Math.min(gfH - 0.2, sv0 + 0.5);
            if (sv1 - sv0 > 0.15) { fbox(gT, F, b0 + 0.18, b1 - 0.18, sv0, sv1, 0, 0.07, sc); block(b0 + 0.1, b1 - 0.1); if (det) fbox(gT, F, cx - bw * 0.22, cx + bw * 0.22, sv0 + (sv1 - sv0) * 0.3, sv1 - (sv1 - sv0) * 0.3, 0.07, 0.085, sh(sc, 2.6)); }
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
        if (gfMat.type === "fachwerk") fwBay(F, b0, b1, Math.min(pl, gfH - 1), gfH, x0, x1, y0, y1, len);
        if (y0 > pl + 0.01) plinthSeg(pa, pb); else { plinthSeg(pa, x0); plinthSeg(x1, pb); }
      }
      if (p.gfBand) cutU(F, -0.08, len + 0.08, gfH - 0.04).forEach((q) => fbox(gT, F, q[0], q[1], gfH - 0.14, gfH + 0.06, 0, 0.1, col.accent));
      if (s === 0 && p.canopy === "durchgehend") {
        const cy = gfH - 0.55; fbox(gT, F, 0.1, len - 0.1, cy, cy + 0.15, 0, 1.8, col.canopy, 1); ldB(F, 0.1, len - 0.1, cy - 0.22, cy + 0.15, 0, 1.8, col.canopy, { nah: true }); fbox(gT, F, 0.1, len - 0.1, cy - 0.22, cy, 1.72, 1.8, sh(col.canopy, 0.8), 1);
        if (det) for (let k = 1; k < nb; k += 2) gM.beam(F.P(k * bw, gfH + 0.7, 0.02), F.P(k * bw, cy + 0.15, 1.7), F.U, 0.04, 0.04, col.metal);
      }
    }
    curHoles = null;
  }

  /* ---------- Halle (seit v0.13): Sockel, Lichtband, Hangartor, LKW-Rampen, Rolltore, kleine Eingänge ---------- */
  function hallBase(t, FAC) {
    const H = t.y1, pl = Math.min(p.hallPlinth, H - 1), plMat = { type: "beton", col: col.plinth }, holes = [[], [], [], []];
    const fits = (s, u0, u1, v0, v1, m) => u0 >= 0.45 && u1 <= FAC[s].len - 0.45 && !holes[s].some((h) => h.u0 < u1 + m && h.u1 > u0 - m && h.v0 < v1 + m && h.v1 > v0 - m);
    const slot = (s, w, v0, v1, m, centre) => {
      const len = FAC[s].len, c = (len - w) / 2, cand = [];
      for (let u = 1.0; u <= len - w - 1.0 + 1e-6; u += 0.25) cand.push(u);
      if (centre) cand.sort((a, b) => Math.abs(a - c) - Math.abs(b - c));
      for (const u of cand) if (fits(s, u, u + w, v0, v1, m)) return u;
      return null;
    };
    if (p.hangar) { const len = FAC[0].len, w = Math.min(len - 1.2, len * p.hangarW), h = Math.max(2.5, Math.min(H - 0.7, H * p.hangarH)); holes[0].push({ u0: (len - w) / 2, u1: (len + w) / 2, v0: 0.02, v1: h, k: "hangar" }); }
    const ds = SIDE_IX[p.dockSide], dv0 = 1.25, dv1 = Math.max(dv0 + 2.2, Math.min(H - 0.6, 4.25)), dw = 3.0, dp = 3.8; let dockRange = null;
    if (p.docks > 0 && H > 4) {
      const len = FAC[ds].len, n = Math.min(Math.round(p.docks), Math.floor((len - 1.5) / dp)), us = [];
      const st = (len - n * dp) / 2 + (dp - dw) / 2; let all = n > 0;
      for (let i = 0; i < n && all; i++) if (!fits(ds, st + i * dp, st + i * dp + dw, dv0, dv1, 0.3)) all = false;
      for (let i = 0; i < n; i++) { const u = all ? st + i * dp : slot(ds, dw, dv0, dv1, 0.8, true); if (u == null) break; us.push(u); holes[ds].push({ u0: u, u1: u + dw, v0: dv0, v1: dv1, k: "dock" }); }
      if (us.length) dockRange = [Math.min(...us), Math.max(...us) + dw];
    }
    const rs = SIDE_IX[p.rollSide], rh = Math.max(2.5, Math.min(H - 0.8, 4.6));
    for (let i = 0; i < Math.round(p.rollDoors); i++) { const u = slot(rs, 4, 0.02, rh, 1.0, true); if (u == null) break; holes[rs].push({ u0: u, u1: u + 4, v0: 0.02, v1: rh, k: "roll" }); }
    const order = [0, 2, 1, 3];
    for (let i = 0; i < Math.round(p.smallDoors); i++) { const s = order[i % 4], u = slot(s, 1.1, 0.02, 2.25, 1.0, false); if (u != null) holes[s].push({ u0: u, u1: u + 1.1, v0: 0.02, v1: 2.25, k: "small" }); }
    const bv1 = H - 0.9, bv0 = Math.max(H - 2.3, pl + 0.6);
    if (isFab(p) && p.fabWin !== "keine") {   /* große Fabrikfenster je Achse (seit v0.17) */
      const fv0 = pl + 0.45, fh0 = Math.max(1, (H - pl - 0.9) * p.fabWinH), fv1 = Math.min(H - 0.5, fv0 + fh0 + (H - pl - 0.9 - fh0) * 0.3);
      for (let s = 0; s < 4; s++) for (let b = 0; b < nbOf(t, s); b++) { const ww = bw * p.fabWinW, u0 = b * bw + (bw - ww) / 2, u1 = u0 + ww; if (fv1 - fv0 > 0.8 && fits(s, u0, u1, fv0, fv1, 0.25)) holes[s].push({ u0: u0, u1: u1, v0: fv0, v1: fv1, k: "fab" }); }
    }
    if (p.hallBand && bv1 - bv0 > 0.6) for (let s = 0; s < 4; s++) for (let b = 0; b < nbOf(t, s); b++) { const u0 = b * bw + 0.3, u1 = (b + 1) * bw - 0.3; if (u1 - u0 > 0.8 && fits(s, u0, u1, bv0, bv1, 0.25)) holes[s].push({ u0: u0, u1: u1, v0: bv0, v1: bv1, k: "band" }); }

    for (let s = 0; s < 4; s++) {
      const F = FAC[s], len = F.len; curHoles = HOLES[t.i][s];
      wallHoles(F, len, H, holes[s], pl, plMat);
      holes[s].forEach((h, n) => {
        const R6 = (() => { const r = rng(hash(seedW, 120000 + s * 1000 + n)); return [r(), r(), r(), r(), r(), r()]; })();
        const o = { mat: h.v0 < pl ? plMat : mat, r: R6, noSurround: true, noSill: true };
        if (h.k === "fab") {
          const nm = Math.max(1, Math.round((h.u1 - h.u0) / 0.6)), nt = Math.max(1, Math.round((h.v1 - h.v0) / 0.55)), arch = p.fabWin === "bogen";
          o.type = arch ? "bogen" : "einfach"; o.noSill = false; o.wallTop = h.v1;
          o.mull = det ? Array.from({ length: nm - 1 }, (_, k) => h.u0 + (h.u1 - h.u0) * (k + 1) / nm) : null;
          o.trans = det ? Array.from({ length: nt - 1 }, (_, k) => h.v0 + (h.v1 - h.v0) * (k + 1) / nt).filter((v) => !arch || v < h.v1 - (h.u1 - h.u0) / 2) : null;
          opening(F, h.u0, h.u1, h.v0, arch ? h.v1 - 0.012 : h.v1, o); return;
        }
        if (h.k === "band") { o.type = "einfach"; o.mull = det ? Array.from({ length: Math.max(0, Math.floor((h.u1 - h.u0) / 1.4)) }, (_, k) => h.u0 + (h.u1 - h.u0) * (k + 1) / (Math.floor((h.u1 - h.u0) / 1.4) + 1)) : null; opening(F, h.u0, h.u1, h.v0, h.v1, o); return; }
        o.door = true;
        if (h.k === "hangar") o.hangar = true;
        else if (h.k === "small") { o.single = true; o.doorTop = h.v1; }
        else { o.roll = true; o.rollCol = h.k === "roll" ? col.door : sh(col.metal, 0.95); }
        opening(F, h.u0, h.u1, h.v0, h.v1, o);
        if (h.k === "small") { fbox(gT, F, h.u0 - 0.35, h.u1 + 0.35, h.v1 + 0.2, h.v1 + 0.32, 0, 1.0, col.canopy, 1); fbox(gT, F, h.u0 - 0.25, h.u1 + 0.25, 0, 0.14, 0, 0.6, sh(STONE, 1.05), 1); }
        if (h.k === "roll" && det) [h.u0 - 0.35, h.u1 + 0.35].forEach((u) => gM.cyl(F.P(u, 0, 0.45), F.P(u, 1.0, 0.45), 0.09, 8, YELLOW, false));
        if (h.k === "dock") {
          const u0 = h.u0, u1 = h.u1, v0 = h.v0, v1 = h.v1;
          fbox(gT, F, u0 - 0.35, u0, v0 - 0.05, v1 + 0.35, 0, 0.6, DARK2, 1); fbox(gT, F, u1, u1 + 0.35, v0 - 0.05, v1 + 0.35, 0, 0.6, DARK2, 1); fbox(gT, F, u0, u1, v1, v1 + 0.35, 0, 0.6, DARK2, 1);
          fbox(gT, F, u0 + 0.15, u0 + 0.45, v0 - 0.5, v0 - 0.08, 0, 0.15, DARK2); fbox(gT, F, u1 - 0.45, u1 - 0.15, v0 - 0.5, v0 - 0.08, 0, 0.15, DARK2);
          fbox(gM, F, u0 + 0.1, u1 - 0.1, v0 - 0.05, v0, -0.05, 0.35, sh(col.metal, 0.75), 1);
          if (det) { fbox(gM, F, u1 + 0.45, u1 + 0.55, v1 - 0.35, v1 - 0.25, 0, 0.7, col.metal); fbox(gM, F, u1 + 0.42, u1 + 0.58, v1 - 0.45, v1 - 0.25, 0.6, 0.78, sh(YELLOW, 1.2)); }
        }
      });
      holes[s].forEach((h) => block(h.u0 - (h.k === "dock" ? 0.5 : 0.15), h.u1 + (h.k === "dock" ? 0.5 : 0.15)));
      fbox(gT, F, 0, 0.16, 0, H, 0, 0.04, col.accent, 1); fbox(gT, F, len - 0.16, len, 0, H, 0, 0.04, col.accent, 1);
      cutU(F, -0.06, len + 0.06, H - 0.17).forEach((q) => fbox(gT, F, q[0], q[1], H - 0.35, H, 0, 0.07, col.accent, 1));
      if (s === ds && dockRange) {
        const [a, b] = dockRange;
        if (p.dockCanopy) {
          const cy = Math.min(H - 0.4, dv1 + 1.0);
          fbox(gT, F, a - 0.6, b + 0.6, cy, cy + 0.25, 0, 4.2, col.canopy, 1); ldB(F, a - 0.6, b + 0.6, cy - 0.3, cy + 0.25, 0, 4.2, col.canopy); fbox(gT, F, a - 0.6, b + 0.6, cy - 0.3, cy, 4.1, 4.2, sh(col.canopy, 0.8), 1);
          if (det) for (let u = a; u <= b + 0.01; u += Math.max(4, (b - a) / Math.max(1, Math.round((b - a) / 6)))) gM.beam(F.P(u, Math.min(H - 0.1, cy + 2.4), 0.02), F.P(u, cy + 0.25, 4.0), F.U, 0.04, 0.04, col.metal);
          block(a - 0.7, b + 0.7);
        }
        if (p.apron) {
          const A0 = a - 3, A1 = b + 3, wd = 20;
          gB.quad(F.P(A0, 0.012, 0), F.P(A1, 0.012, 0), F.P(A1, 0.012, wd), F.P(A0, 0.012, wd), ASPHALT, Y); ldF([F.P(A0, 0.02, 0), F.P(A1, 0.02, 0), F.P(A1, 0.02, wd), F.P(A0, 0.02, wd)], Y, ASPHALT, { boden: true });
          holes[s].filter((h) => h.k === "dock").forEach((h) => {
            [h.u0 - 0.4, h.u1 + 0.4].forEach((u) => gB.quad(F.P(u - 0.07, 0.02, 1.5), F.P(u + 0.07, 0.02, 1.5), F.P(u + 0.07, 0.02, 17), F.P(u - 0.07, 0.02, 17), PAINT, Y));
            if (det) [h.u0 + 0.1, h.u1 - 0.3].forEach((u) => fbox(gT, F, u, u + 0.2, 0, 0.25, 0.3, 2.2, YELLOW, 2));
          });
          gB.quad(F.P(A0 + 1, 0.02, 17.6), F.P(A1 - 1, 0.02, 17.6), F.P(A1 - 1, 0.02, 17.8), F.P(A0 + 1, 0.02, 17.8), PAINT, Y);
        }
      }
    }
    curHoles = null;
  }

  /* ---------- Dächer ---------- */
  const tn = Math.tan(p.pitch * DEG);
  /* Dacheindeckung (seit v0.14): Textur in der Ebene jeder Dachfläche, optional jeder Ziegel als Körper */
  const RTX = pitched(p) && p.roofCover !== "glatt" ? Object.assign(roofTex(p.roofCover, col.roof, col.roof2, { tileW: p.tileW, tileL: p.roofCover === "blech" ? Math.max(0.5, p.tileW) : p.tileL, tileVar: p.tileVar, seed: p.seed | 0 }, quick ? 512 : Math.min(1024, +p.texSize)), { geo: new Geo(true) }) : null;
  const r3D = RTX && p.roof3D && !quick && p.roofCover !== "blech";
  function sRange(P2, t) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < P2.length; i++) { const a = P2[i], b = P2[(i + 1) % P2.length]; if ((a[1] - t) * (b[1] - t) > 0 || a[1] === b[1]) continue; const s = a[0] + (b[0] - a[0]) * (t - a[1]) / (b[1] - a[1]); lo = Math.min(lo, s); hi = Math.max(hi, s); }
    return lo <= hi ? [lo, hi] : null;
  }
  function roofFace(pts, nd, c, no3D) {
    if (!no3D) ldF(pts, nd, c, { roof: true });
    if (!RTX) { if (pts.length === 3) gR.tri(pts[0], pts[1], pts[2], c, nd); else gR.quad(pts[0], pts[1], pts[2], pts[3], c, nd); return; }
    const a = pts[0], sA = V.norm(V.sub(pts[1], a)); let n = V.norm(V.cross(V.sub(pts[1], a), V.sub(pts[2], a))); if (V.dot(n, nd) < 0) n = V.mul(n, -1);
    let tA = V.norm(V.cross(n, sA)); if (tA[1] < 0) tA = V.mul(tA, -1);
    const g = RTX.geo; g.uvFn = (q) => { const d = V.sub(q, a); return [V.dot(d, sA) / RTX.tw, V.dot(d, tA) / RTX.th]; };
    const k = c[0] / Math.max(1e-4, col.roof[0]), w = [k, k, k];
    if (!r3D || no3D) { if (pts.length === 3) g.tri(pts[0], pts[1], pts[2], w, nd); else g.quad(pts[0], pts[1], pts[2], pts[3], w, nd); return; }
    if (pts.length === 3) g.tri(pts[0], pts[1], pts[2], sh(w, 0.4), nd); else g.quad(pts[0], pts[1], pts[2], pts[3], sh(w, 0.4), nd);
    const P2 = pts.map((q) => { const d = V.sub(q, a); return [V.dot(d, sA), V.dot(d, tA)]; }), tmax = Math.max(...P2.map((q) => q[1]));
    const P3 = (s2, t2, l) => V.add(a, V.add(V.add(V.mul(sA, s2), V.mul(tA, t2)), V.mul(n, l)));
    const Lr = p.tileL, Wt = p.tileW, th = Math.min(0.03, Lr * 0.18), ov = Math.min(0.04, Lr * 0.25), gap = p.roofCover === "pfanne" ? 0 : Math.min(0.008, Wt * 0.05);
    for (let row = 0, t0 = 0; t0 < tmax - 0.02; row++, t0 += Lr) {
      const t1 = Math.min(t0 + Lr, tmax), r0 = sRange(P2, t0 + 1e-3), r1 = sRange(P2, t1 - 1e-3); if (!r0 || !r1) continue;
      const sl = Math.max(r0[0], r1[0]), sr = Math.min(r0[1], r1[1]); if (sr - sl < 0.03) continue;
      const te = Math.min(tmax, t1 + ov), off = p.roofCover === "pfanne" ? 0 : (row % 2) * Wt / 2;
      for (let x = Math.floor((sl - off) / Wt) * Wt + off; x < sr; x += Wt) {
        const s0 = Math.max(sl, x + gap), s1 = Math.min(sr, x + Wt - gap); if (s1 - s0 < 0.01) continue;
        g.quad(P3(s0, t0, th), P3(s1, t0, th), P3(s1, te, 0.004), P3(s0, te, 0.004), w, n);
        g.quad(P3(s0, t0, 0), P3(s1, t0, 0), P3(s1, t0, th), P3(s0, t0, th), sh(w, 0.7), V.mul(tA, -1));
      }
    }
  }
  function frustum(o, i, yb, yt, c, gable) {
    const P = [[o[0], yb, o[3]], [o[1], yb, o[3]], [o[1], yb, o[2]], [o[0], yb, o[2]]], Q = [[i[0], yt, i[3]], [i[1], yt, i[3]], [i[1], yt, i[2]], [i[0], yt, i[2]]];
    const N = [[0, 0.6, 1], [1, 0.6, 0], [0, 0.6, -1], [-1, 0.6, 0]];
    for (let s = 0; s < 4; s++) {
      if (gable === "x" && s % 2 === 1 || gable === "z" && s % 2 === 0) continue;
      const a = P[s], b = P[(s + 1) % 4], qa = Q[s], qb = Q[(s + 1) % 4];
      if (V.len(V.sub(qa, qb)) < 1e-6) roofFace([a, b, qa], N[s], c); else roofFace([a, b, qb, qa], N[s], c);
      if (RTX) {   /* Grat- und Firstabdeckung */
        if (V.len(V.sub(a, qa)) > 0.05 && !(gable && (Math.abs(a[0] - qa[0]) < 1e-6 && gable === "x" || Math.abs(a[2] - qa[2]) < 1e-6 && gable === "z"))) gR.beam(a, qa, Y, 0.16, 0.08, sh(col.roof2, 0.8));
        if (V.len(V.sub(qa, qb)) > 0.05 && s < 2) gR.beam(qa, qb, Y, 0.2, 0.1, sh(col.roof2, 0.8));
      }
    }
  }
  /* Rand eines Flachdachs: Stück der Kante, das nicht von der nächsten Stufe überbaut ist */
  function freeEdges(F, up) {
    const len = F.len; if (!up) return [[0, len]];
    const A = F.P(0, 0, 0), e = 0.02; let cov = null;
    if (Math.abs(F.U[0]) > 0.5) { if (A[2] >= up.z0 - e && A[2] <= up.z1 + e) cov = [(up.x0 - A[0]) * F.U[0], (up.x1 - A[0]) * F.U[0]]; }
    else if (A[0] >= up.x0 - e && A[0] <= up.x1 + e) cov = [(up.z0 - A[2]) * F.U[2], (up.z1 - A[2]) * F.U[2]];
    if (!cov) return [[0, len]];
    const c0 = Math.max(0, Math.min(cov[0], cov[1])), c1 = Math.min(len, Math.max(cov[0], cov[1])), out = [];
    if (c1 <= c0) return [[0, len]];
    if (c0 > 0.05) out.push([0, c0]); if (c1 < len - 0.05) out.push([c1, len]);
    return out;
  }
  function flatRoof(t, FAC, edge) {
    const H = t.y1, up = T[t.i + 1];
    gR.quad([t.x0, H, t.z1], [t.x1, H, t.z1], [t.x1, H, t.z0], [t.x0, H, t.z0], col.roof, Y);
    ldF([[t.x0, H, t.z1], [t.x1, H, t.z1], [t.x1, H, t.z0], [t.x0, H, t.z0]], Y, col.roof, { roof: true, flach: true });
    const ph = p.parapet;
    for (let s = 0; s < 4; s++) {
      const F = FAC[s];
      freeEdges(F, up).forEach(([a, b]) => {
        if (edge === "attika" && ph > 0.02) { ldW(F, t, s, a, b, H, H + ph + 0.06); LD.push({ k: "p", t: t.i, s: s, O: F.O, U: F.U, N: F.N, a: a, b: b, v0: H, v1: H + ph + 0.06, w: -0.28, c: sh(col.facade, 0.97), c2: col.accent, nah: true }); fbox(gW, F, a, b, H, H + ph, -0.25, 0, sh(col.facade, 0.97), 0); fbox(gT, F, a - (a < 0.01 ? 0.04 : 0), b + (b > F.len - 0.01 ? 0.04 : 0), H + ph, H + ph + 0.06, -0.3, 0.05, col.accent, 2); }
        else if (edge === "gelaender") railing(F, a + 0.05, b - 0.05, -0.08, H, false);
      });
    }
  }
  function roofTop(t, FAC) {
    const rt = t.roof, H = t.y1, W = t.W, D = t.D, cx = t.cx, cz = t.cz, hall = t.kind === "hall", info = { roofY: () => H, eaves: [], eaveY: H, ohU: 0 };
    const alongX = t.alongX != null ? t.alongX : hall ? false : W >= D, span = alongX ? D : W;
    if (rt === "flach") { flatRoof(t, FAC, "attika"); info.eaves = [0, 1, 2, 3]; info.flat = true; return info; }
    if (rt === "sattel" || rt === "walm") {
      const oh = p.overhang, yb = H - tn * oh, yt = H + tn * (rt === "walm" ? Math.min(W, D) : span) / 2, x0 = t.x0 - oh, x1 = t.x1 + oh, z0 = t.z0 - oh, z1 = t.z1 + oh;
      const Lh = rt === "walm" ? Math.abs(W - D) / 2 : null, wx = rt === "walm" ? (t.alongX != null ? t.alongX : W >= D) : alongX;
      const inner = rt === "sattel" ? (alongX ? [x0, x1, cz, cz] : [cx, cx, z0, z1]) : (wx ? [cx - Lh, cx + Lh, cz, cz] : [cx, cx, cz - Lh, cz + Lh]);
      frustum([x0, x1, z0, z1], inner, yb, yt, col.roof, rt === "sattel" ? (alongX ? "x" : "z") : null);
      if (rt === "sattel") {
        (alongX ? [-1, 1].map((sg) => [[cx + sg * W / 2, H, sg < 0 ? t.z0 : t.z1], [cx + sg * W / 2, H, sg < 0 ? t.z1 : t.z0], [cx + sg * W / 2, yt, cz]]) : [-1, 1].map((sg) => [[sg > 0 ? t.x0 : t.x1, H, cz + sg * D / 2], [sg > 0 ? t.x1 : t.x0, H, cz + sg * D / 2], [cx, yt, cz + sg * D / 2]])).forEach((q, i) => ldF(q, alongX ? [i ? 1 : -1, 0, 0] : [0, 0, i ? 1 : -1], col.facade, { wand: true }));
        if (alongX) [-1, 1].forEach((sg) => gW.tri([cx + sg * W / 2, H, t.z0], [cx + sg * W / 2, H, t.z1], [cx + sg * W / 2, yt, cz], col.facade, [sg, 0, 0]));
        else [-1, 1].forEach((sg) => gW.tri([t.x0, H, cz + sg * D / 2], [t.x1, H, cz + sg * D / 2], [cx, yt, cz + sg * D / 2], col.facade, [0, 0, sg]));
        if (!hall && p.facade === "fachwerk") (alongX ? [1, 3] : [0, 2]).forEach((s) => fwGable(FAC[s], FAC[s].len, H, yt));
        info.roofY = alongX ? (x, z) => yt - tn * Math.abs(z - cz) : (x, z) => yt - tn * Math.abs(x - cx);
        info.eaves = alongX ? [0, 2] : [1, 3];
        if (hall && p.skylights > 0) {   /* Lichtfirst */
          const ls = (D - 2) * p.skylights, hw = 0.9;
          if (ls > 0.5) [-1, 1].forEach((sg) => gG.quad([cx, yt + 0.25, cz - ls / 2], [cx, yt + 0.25, cz + ls / 2], [cx + sg * hw, yt - tn * hw + 0.06, cz + ls / 2], [cx + sg * hw, yt - tn * hw + 0.06, cz - ls / 2], sh(col.glass, 1.3), [sg, 1, 0]));
        }
      } else {
        info.roofY = wx ? (x, z) => Math.min(yt - tn * Math.abs(z - cz), yt - tn * (Math.abs(x - cx) - Lh)) : (x, z) => Math.min(yt - tn * Math.abs(x - cx), yt - tn * (Math.abs(z - cz) - Lh));
        info.eaves = [0, 1, 2, 3];
      }
      info.eaveY = yb; info.ohU = oh; return info;
    }
    if (rt === "pult") {
      const oh = p.overhang, yf = H - tn * oh, yk = H + tn * (D + oh);
      roofFace([[t.x0 - oh, yf, t.z1 + oh], [t.x1 + oh, yf, t.z1 + oh], [t.x1 + oh, yk, t.z0 - oh], [t.x0 - oh, yk, t.z0 - oh]], [0, 1, 0.3], col.roof);
      [-1, 1].forEach((sg) => gW.tri([cx + sg * W / 2, H, t.z1], [cx + sg * W / 2, H, t.z0], [cx + sg * W / 2, H + tn * D, t.z0], col.facade, [sg, 0, 0]));
      gW.quad([t.x0, H, t.z0], [t.x1, H, t.z0], [t.x1, H + tn * D, t.z0], [t.x0, H + tn * D, t.z0], col.facade, [0, 0, -1]);
      [-1, 1].forEach((sg) => ldF([[cx + sg * W / 2, H, t.z1], [cx + sg * W / 2, H, t.z0], [cx + sg * W / 2, H + tn * D, t.z0]], [sg, 0, 0], col.facade, { wand: true })); ldF([[t.x1, H, t.z0], [t.x0, H, t.z0], [t.x0, H + tn * D, t.z0], [t.x1, H + tn * D, t.z0]], [0, 0, -1], col.facade, { wand: true });
      info.roofY = (x, z) => H + tn * (t.z1 - z); info.eaves = [0]; info.eaveY = yf; info.ohU = oh; return info;
    }
    if (rt === "mansarde") {
      const mh = Math.min(3.2, fh * 1.05), st = Math.tan(72 * DEG), ins = mh / st, oh = Math.min(p.overhang, 0.35), yb = H - st * oh;
      const ix0 = t.x0 + ins, ix1 = t.x1 - ins, iz0 = t.z0 + ins, iz1 = t.z1 - ins;
      frustum([t.x0 - oh, t.x1 + oh, t.z0 - oh, t.z1 + oh], [ix0, ix1, iz0, iz1], yb, H + mh, sh(col.roof, 0.95), null);
      const up = Math.tan(Math.min(p.pitch, 25) * DEG), hs = Math.max(0, Math.min(ix1 - ix0, iz1 - iz0) / 2), Lh = Math.abs((ix1 - ix0) - (iz1 - iz0)) / 2, yt = H + mh + up * hs;
      frustum([ix0, ix1, iz0, iz1], (ix1 - ix0) >= (iz1 - iz0) ? [cx - Lh, cx + Lh, cz, cz] : [cx, cx, cz - Lh, cz + Lh], H + mh, yt, col.roof, null);
      if (det) [0, 2].forEach((s) => {
        const F = FAC[s];
        for (let b = 0; b < t.nbx; b++) {
          const bcx = (b + 0.5) * bw, gw = Math.min(1.1, bw * 0.4), v0 = H + 0.45, v1 = Math.min(H + mh - 0.35, v0 + 1.4), wf = -(v0 - 0.1 - H) / st + 0.05;
          fbox(gW, F, bcx - gw / 2 - 0.12, bcx + gw / 2 + 0.12, v0 - 0.1, v1 + 0.15, -ins, wf, sh(col.roof, 0.9), 1);
          fq(gG, F, bcx - gw / 2, v0, bcx + gw / 2, v1, wf + 0.01, glassCol(rng(hash(seedW, 5000 + s * 100 + b))(), 0.5));
          fbox(gT, F, bcx - gw / 2 - 0.16, bcx + gw / 2 + 0.16, v1 + 0.15, v1 + 0.27, -ins, wf + 0.1, col.accent, 1);
          ldB(F, bcx - gw / 2 - 0.12, bcx + gw / 2 + 0.12, v0 - 0.1, v1 + 0.27, -ins, wf, sh(col.roof, 0.9), { nah: true, vorn: "gaube" + s, c2: col.accent });
        }
      });
      /* Höhe des Daches über einem Punkt (Hotfix v0.13: Schornsteine stehen jetzt über dem oberen Dachteil) */
      info.roofY = (x, z) => { const de = Math.min(W / 2 - Math.abs(x - cx), D / 2 - Math.abs(z - cz)); return de < ins ? H + st * Math.max(0, de) : Math.min(yt, H + mh + up * (de - ins)); };
      info.eaves = [0, 1, 2, 3]; info.eaveY = yb; info.ohU = oh; return info;
    }
    if (rt === "tonne") {   /* Tonnendach: Kreisbogen über die Breite, First entlang Z */
      const r = barrelRise(p, W), Rr = (W * W / 4 + r * r) / (2 * r), yc = H + r - Rr, n = det ? 16 : 9, oh = p.overhang, pts = [];
      for (let k = 0; k <= n; k++) { const x = -W / 2 + W * k / n; pts.push([cx + x, yc + Math.sqrt(Math.max(0, Rr * Rr - x * x))]); }
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[k + 1], nd = [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - yc, 0];
        roofFace([[a[0], a[1], t.z1 + oh], [b[0], b[1], t.z1 + oh], [b[0], b[1], t.z0 - oh], [a[0], a[1], t.z0 - oh]], nd, col.roof, true);
      }
      {   /* LOD: Bogen aus 8 Streifen mit einem Bild von oben, Stirnseiten als Vieleck */
        const L8 = Array.from({ length: 9 }, (_, k) => { const x = -W / 2 + W * k / 8; return [cx + x, yc + Math.sqrt(Math.max(0, Rr * Rr - x * x))]; });
        for (let k = 0; k < 8; k++) { const a = L8[k], b = L8[k + 1]; ldF([[a[0], a[1], t.z1 + oh], [b[0], b[1], t.z1 + oh], [b[0], b[1], t.z0 - oh], [a[0], a[1], t.z0 - oh]], [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - yc, 0], col.roof, { roof: true, proj: "top" }); }
        [t.z1, t.z0].forEach((z, i) => { const q = L8.map((e) => [e[0], e[1], z]); ldF(i ? q : q.reverse(), [0, 0, i ? -1 : 1], col.facade, { wand: true }); });
      }
      [t.z1, t.z0].forEach((z, i) => { const c = [cx, H, z]; for (let k = 0; k < n; k++) gW.tri(c, [pts[k][0], pts[k][1], z], [pts[k + 1][0], pts[k + 1][1], z], col.facade, [0, 0, i ? -1 : 1]); });
      if (p.skylights > 0) {
        const ls = (D - 2) * p.skylights, k0 = Math.floor(n / 2) - 1;
        if (ls > 0.5) for (let k = k0; k < k0 + 2; k++) { const a = pts[k], b = pts[k + 1], nd = [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - yc, 0], e = V.mul(V.norm(nd), 0.06); gG.quad([a[0] + e[0], a[1] + e[1], cz + ls / 2], [b[0] + e[0], b[1] + e[1], cz + ls / 2], [b[0] + e[0], b[1] + e[1], cz - ls / 2], [a[0] + e[0], a[1] + e[1], cz - ls / 2], sh(col.glass, 1.3), nd); }
      }
      info.roofY = (x) => yc + Math.sqrt(Math.max(0, Rr * Rr - (x - cx) * (x - cx))); info.eaves = [1, 3]; info.eaveY = H; return info;
    }
    if (rt === "shed") {   /* Sheddach: Zähne entlang Z, senkrechte Glasflächen nach hinten */
      const n = Math.max(1, Math.round(D / bw)), dz = D / n, r = dz * tn;
      for (let i = 0; i < n; i++) {
        const za = t.z1 - i * dz, zb = za - dz;
        gR.quad([t.x0, H, za], [t.x1, H, za], [t.x1, H + r, zb], [t.x0, H + r, zb], col.roof, [0, 1, 0.4]);
        gG.quad([t.x0, H, zb], [t.x1, H, zb], [t.x1, H + r, zb], [t.x0, H + r, zb], sh(col.glass, 1.15), [0, 0, -1]);
        if (det) for (let x = t.x0 + bw; x < t.x1 - 0.1; x += bw) gT.box(x - 0.04, H, zb - 0.06, x + 0.04, H + r, zb, col.frame, 0);
        [t.x0, t.x1].forEach((x, j) => gW.tri([x, H, za], [x, H, zb], [x, H + r, zb], col.facade, [j ? 1 : -1, 0, 0]));
        ldF([[t.x0, H, za], [t.x1, H, za], [t.x1, H + r, zb], [t.x0, H + r, zb]], [0, 1, 0.4], col.roof, { roof: true, proj: "top" }); ldF([[t.x1, H, zb], [t.x0, H, zb], [t.x0, H + r, zb], [t.x1, H + r, zb]], [0, 0, -1], col.glass, { wand: true, same: "shed", nah0: 0.25 });
        [t.x0, t.x1].forEach((x, j) => ldF([[x, H, za], [x, H, zb], [x, H + r, zb]], [j ? 1 : -1, 0, 0], col.facade, { wand: true, same: "zahn" + j }));
      }
      info.roofY = (x, z) => { const q = (t.z1 - z) / dz; return H + r * (q - Math.floor(q)); }; info.eaves = [1, 3]; info.eaveY = H; return info;
    }
    return info;
  }

  /* ---------- Stufen bauen ---------- */
  const ROOF = [];
  T.forEach((t) => {
    const FAC = facOf(t); t.FAC = FAC; FAC.forEach((F, s) => prepF(F, t, s));
    if (t.kind === "hall") hallBase(t, FAC);
    else { if (t.i === 0) blockGF(t, FAC); blockUpper(t, FAC); }
    FAC.forEach((F, s) => ldW(F, t, s, 0, F.len, t.y0, t.y1)); if (t.i > 0) { const q = T[t.i - 1]; if (t.x0 < q.x0 - 0.05 || t.x1 > q.x1 + 0.05 || t.z0 < q.z0 - 0.05 || t.z1 > q.z1 + 0.05) ldF([[t.x0, t.y0, t.z0], [t.x1, t.y0, t.z0], [t.x1, t.y0, t.z1], [t.x0, t.y0, t.z1]], [0, -1, 0], sh(col.facade, 0.8), { glatt: true }); }
    if (t.i > 0) gW.quad([t.x0, t.y0 - 0.01, t.z1], [t.x1, t.y0 - 0.01, t.z1], [t.x1, t.y0 - 0.01, t.z0], [t.x0, t.y0 - 0.01, t.z0], sh(col.facade, 0.8), [0, -1, 0]);
    if (t.top) {
      /* Flügel eines Grundrisses (seit v0.20): Satteldach/Walmdach läuft bis zum First des Nachbarflügels weiter, so entstehen echte Kehlen */
      let rt0 = t, rf = FAC; const X = p._wing && p._wing.ext;
      if (X && X.length && t.i === 0 && (t.roof === "sattel" || t.roof === "walm")) {
        rt0 = Object.assign({}, t, { alongX: t.W >= t.D });
        X.forEach((q) => { if (q[0] === 0) rt0.z1 += q[1]; else if (q[0] === 1) rt0.x1 += q[1]; else if (q[0] === 2) rt0.z0 -= q[1]; else rt0.x0 -= q[1]; });
        rt0.W = rt0.x1 - rt0.x0; rt0.D = rt0.z1 - rt0.z0; rt0.cx = (rt0.x0 + rt0.x1) / 2; rt0.cz = (rt0.z0 + rt0.z1) / 2; rf = facOf(rt0);
      }
      ROOF[t.i] = roofTop(rt0, rf);
    }
    else { flatRoof(t, FAC, p.terrace); ROOF[t.i] = { roofY: () => t.y1, eaves: [0, 1, 2, 3], eaveY: t.y1, ohU: 0, flat: true, terrace: true }; }
  });

  /* ---------- Innenraum als ganzes Stockwerk (seit v0.20) ----------
     Je Block-Stufe und Geschoss: Boden, Decke, Innenseite der Außenwand (mit Löchern an den Fenstern), Innenwände.
     Grundriss je Stufe aus dem Seed: Flur in der Mitte entlang der langen Seite (ab 8 m Tiefe), links und rechts Räume aus 1 … n Achsen,
     Trennwände immer auf Achsgrenzen (also zwischen den Fenstern), Türen zum Flur. Erdgeschoss mit Läden: größere Räume ohne Flur. */
  if (PLAN) T.forEach((t) => {
    if (t.kind !== "block") return;
    const d = p.reveal + 0.012, X0 = t.x0 + d, X1 = t.x1 - d, Z0 = t.z0 + d, Z1 = t.z1 - d, ax = t.W >= t.D;
    const LA = ax ? X1 - X0 : Z1 - Z0, LB = ax ? Z1 - Z0 : X1 - X0, nA = ax ? t.nbx : t.nbz;
    const W3 = (a, b, y) => (ax ? [X0 + a, y, Z0 + b] : [X0 + b, y, Z0 + a]);
    const box = (a0, a1, b0, b1, y0, y1, c) => { const A = W3(a0, b0, 0), B = W3(a1, b1, 0); gI.box(Math.min(A[0], B[0]), y0, Math.min(A[2], B[2]), Math.max(A[0], B[0]), y1, Math.max(A[2], B[2]), c); };
    const rect = (a0, a1, b0, b1, y, c, up) => { const q = [W3(a0, b0, y), W3(a1, b0, y), W3(a1, b1, y), W3(a0, b1, y)]; gI.quad(q[0], q[1], q[2], q[3], c, up ? Y : [0, -1, 0]); };
    const TH = 0.05, DW = 0.9, wallC = sh(col.interior, 0.97);
    /* Wand entlang a (bei festem b) oder entlang b (bei festem a), mit Türlücken */
    const wall = (alongA, fix, s0, s1, doors, y0, y1) => {
      if (s1 - s0 < 0.05) return;
      const dh = Math.min(2.1, y1 - y0 - 0.15), cuts = (doors || []).map((c) => [clamp(c - DW / 2, s0, s1), clamp(c + DW / 2, s0, s1)]).filter((c) => c[1] - c[0] > 0.3).sort((m, n) => m[0] - n[0]);
      const seg = (a, b, v0, v1) => { if (b - a > 0.01 && v1 - v0 > 0.01) { if (alongA) box(a, b, fix - TH, fix + TH, v0, v1, wallC); else box(fix - TH, fix + TH, a, b, v0, v1, wallC); } };
      let u = s0; cuts.forEach((c) => { seg(u, c[0], y0, y1); seg(c[0], c[1], y0 + dh, y1); u = Math.max(u, c[1]); }); seg(u, s1, y0, y1);
    };
    const plans = {};
    const planOf = (gf) => {
      const key = gf ? "gf" : "up"; if (plans[key]) return plans[key];
      const R = rng(hash(seedW, 123000 + t.i * 97 + (gf ? 1 : 0))), shop = gf && p.gfType === "laden", kmax = shop ? Math.max(2, Math.round(p.intRoom) + 1) : Math.max(1, Math.round(p.intRoom));
      const corr = p.intCorr && !shop && LB >= 8, cw = 1.7, cb = corr ? clamp(LB / 2 + (R() - 0.5) * 1.2, 2.6 + cw / 2, LB - 2.6 - cw / 2) : 0;
      const bands = corr ? [[0, cb - cw / 2], [cb + cw / 2, LB]] : [[0, LB]], rooms = [];
      bands.forEach((B, bi) => {
        let k0 = 0;
        while (k0 < nA) {
          const k = Math.min(nA - k0, (shop ? 2 : 1) + Math.floor(R() * kmax)), a0 = k0 === 0 ? 0 : k0 * bw - d, a1 = k0 + k >= nA ? LA : (k0 + k) * bw - d;
          rooms.push({ a0: a0, a1: a1, b0: B[0], b1: B[1], band: bi, r: [R(), R(), R(), R()] }); k0 += k;
        }
      });
      return (plans[key] = { corr: corr, cb: cb, cw: cw, rooms: rooms, doorB: 0.25 + R() * 0.5 });
    };
    const furnOK = det && p.intFurn && !quick && t.nf * nA < 900;
    for (let li = 0; li < t.nf; li++) {
      const f0 = floorY(t, li), f1 = li === t.nf - 1 ? t.y1 : floorY(t, li + 1), y0 = f0 + 0.02, yc = f1 - 0.04, PL = planOf(t.i === 0 && li === 0);
      /* Böden je Raum (Farbe leicht verschieden), Flur, Decken */
      PL.rooms.forEach((rm) => rect(rm.a0, rm.a1, rm.b0, rm.b1, y0, sh(col.floor, 0.85 + rm.r[0] * 0.3), true));
      if (PL.corr) rect(0, LA, PL.cb - PL.cw / 2, PL.cb + PL.cw / 2, y0, sh(col.floor, 0.72), true);
      rect(0, LA, 0, LB, yc, sh(col.interior, 1.08), false);
      /* Flurwände mit Türen in jeden Raum */
      if (PL.corr) [0, 1].forEach((bi) => { const fix = bi ? PL.cb + PL.cw / 2 : PL.cb - PL.cw / 2; wall(true, fix, 0, LA, PL.rooms.filter((rm) => rm.band === bi && rm.a1 - rm.a0 > 1.2).map((rm) => (rm.a0 + rm.a1) / 2 + (rm.r[1] - 0.5) * Math.max(0, rm.a1 - rm.a0 - 2)), y0, yc); });
      /* Trennwände zwischen den Räumen (ohne Flur mit Tür) */
      PL.rooms.forEach((rm) => { if (rm.a1 < LA - 0.01) wall(false, rm.a1, rm.b0, rm.b1, PL.corr ? null : [rm.b0 + (rm.b1 - rm.b0) * PL.doorB], y0, yc); });
      /* Lampe und einfache Möbel */
      PL.rooms.forEach((rm) => {
        const ca = (rm.a0 + rm.a1) / 2, cb = (rm.b0 + rm.b1) / 2, lit = rm.r[2] < 0.25 + p.glassVar * 0.5;
        if (p.intFurn) rect(ca - 0.3, ca + 0.3, cb - 0.3, cb + 0.3, yc - 0.01, lit ? [1, 0.86, 0.58] : sh(col.interior, 1.15), false);
        if (!furnOK || rm.a1 - rm.a0 < 1.6 || rm.b1 - rm.b0 < 1.6) return;
        const wc = sh(WOOD, 0.8 + rm.r[3] * 0.5), ty = y0 + 0.74;
        box(ca - 0.55, ca + 0.55, cb - 0.35, cb + 0.35, ty - 0.05, ty, wc); box(ca - 0.06, ca + 0.06, cb - 0.06, cb + 0.06, y0, ty - 0.05, sh(wc, 0.7));
        const sa = rm.r[3] < 0.5 ? rm.a0 + 0.12 : rm.a1 - 0.52, sb = rm.r[1] < 0.5 ? rm.b0 + 0.35 : rm.b1 - 1.35;
        if (sb > rm.b0 && sb + 1 < rm.b1) box(sa, sa + 0.4, sb, sb + 1.0, y0, Math.min(yc - 0.2, y0 + 1.8), sh(wc, 0.9));
      });
      /* Innenseite der Außenwände mit Löchern an den Fenstern */
      t.FAC.forEach((F) => {
        const hs = (F.ops || []).filter((h) => (h[2] + h[3]) / 2 > f0 && (h[2] + h[3]) / 2 < f1), u0 = d - 0.012, u1 = F.len - d + 0.012, nI = V.mul(F.N, -1), lc = sh(col.interior, 0.92);
        const xs = new Set([u0, u1]); hs.forEach((h) => { if (h[0] > u0 && h[0] < u1) xs.add(h[0]); if (h[1] > u0 && h[1] < u1) xs.add(h[1]); });
        const X = [...xs].sort((m, n) => m - n);
        const pc = (a, b, v0, v1) => { if (b - a > 0.004 && v1 - v0 > 0.004) gI.quad(F.P(a, v0, -d), F.P(b, v0, -d), F.P(b, v1, -d), F.P(a, v1, -d), lc, nI); };
        for (let k = 0; k < X.length - 1; k++) {
          const a = X[k], b = X[k + 1], mid = (a + b) / 2;
          const cov = hs.filter((h) => h[0] <= mid && h[1] >= mid).map((h) => [Math.max(f0, h[2]), Math.min(f1, h[3])]).sort((m, n) => m[0] - n[0]);
          let y = f0; cov.forEach((c) => { if (c[0] > y) pc(a, b, y, c[0]); y = Math.max(y, c[1]); }); if (y < f1) pc(a, b, y, f1);
        }
      });
    }
  });

  /* Brüche erst jetzt bauen: alle Wandstücke einer Fassade sind bekannt (Nachbarn über Fenster und Geschosse hinweg) */
  T.forEach((t) => t.FAC.forEach((F) => { if (F.pieces && F.pieces.length) brokenFacade(F); }));

  /* ---------- Feuerleiter (Block-Basis) ---------- */
  if (fireOn) {
    const F = T0.FAC[fireSide], u0 = fireSb * bw + 0.15, u1 = (fireSb + 2) * bw - 0.15, pd = 1.25, fc = col.fire, NF = T0.nf;
    HOLES[0][fireSide].push([u0 - 0.25, u1 + 0.25]);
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
        for (let k = 1; k < n; k++) { const q = k / n, u = ua + (ub - ua) * q, y = yA + (yB - yA) * q; fbox(gM, F, u - 0.11, u + 0.11, y - 0.03, y, wa, wb, fc, 1); }
      } else gM.quad(F.P(ua, yA, wa), F.P(ub, yB, wa), F.P(ub, yB, wb), F.P(ua, yA, wb), fc, Y);
      gM.beam(F.P(ua, yA + 0.95, wb), F.P(ub, yB + 0.95, wb), side, 0.035, 0.035, fc);
    }
    const ladder = (u, ya, yb, w) => {
      [u - 0.22, u + 0.22].forEach((x) => fbox(gM, F, x - 0.02, x + 0.02, ya, yb, w - 0.02, w + 0.02, fc, 0));
      const n = Math.round((yb - ya) / (det ? 0.3 : 0.6)); for (let k = 1; k < n; k++) { const y = ya + (yb - ya) * k / n; fbox(gM, F, u - 0.22, u + 0.22, y - 0.015, y + 0.015, w - 0.015, w + 0.015, fc, 0); }
    };
    ladder(u0 + 0.6, Math.max(1.8, gfH - 2.0), gfH + 0.9, pd - 0.25);
    const R0 = ROOF[0];
    if (R0.flat) ladder(u1 - 0.6, lv(NF - 1), T0.y1 + (R0.terrace && p.terrace !== "attika" ? 0 : p.parapet) + 0.9, pd * 0.25);
  }

  /* ---------- Regenrinnen und Fallrohre (Hotfix v0.13: nur an freien Stellen, nie durch Fenster oder Türen) ---------- */
  if (p.gutters) {
    const pr = 0.055, n = det ? 6 : 4, mc = col.metal, pe = Math.round(p.pipeEvery);
    const freeU = (hs, u, len, span) => {
      const ok = (x) => x > 0.18 && x < len - 0.18 && !hs.some((h) => x + 0.1 > h[0] && x - 0.1 < h[1]);
      if (ok(u)) return u;
      for (let d = 0.05; d <= span + 1e-6; d += 0.05) { if (ok(u - d)) return u - d; if (ok(u + d)) return u + d; }
      return null;
    };
    T.forEach((t) => {
      const R = ROOF[t.i], base = t.i === 0 ? 0 : t.y0, below = T[t.i - 1];
      for (let s = 0; s < 4; s++) {
        if (R.eaves.indexOf(s) < 0) continue;
        const F = t.FAC[s], nb = nbOf(t, s), len = F.len, cand = [], us = [];
        if (!R.flat || s % 2 === 0) cand.push([0.32, 0.45], [len - 0.32, 0.45]);
        if (pe > 0) for (let k = pe; k < nb; k += pe) cand.push([k * bw, bw * 0.48]);
        cand.forEach(([u, span]) => { const v = freeU(HOLES[t.i][s], u, len, span); if (v != null && !us.some((q) => Math.abs(q - v) < 0.6)) us.push(v); });
        const flat = R.flat, top = flat ? t.y1 - 0.3 : R.eaveY - 0.1, wt = flat ? 0.12 : R.ohU + 0.06;
        if (!flat) fbox(gM, F, -R.ohU, len + R.ohU, R.eaveY - 0.15, R.eaveY - 0.02, R.ohU - 0.02, R.ohU + 0.13, mc, 0);
        us.forEach((u) => {
          const bot = base;   /* Rohre einer Stufe enden auf dem Zwischendach bzw. am Fuß der Stufe (seit v0.14 auch bei überstehenden Stufen) */
          if (flat) fbox(gM, F, u - 0.16, u + 0.16, t.y1 - 0.3, t.y1 - 0.02, 0, 0.24, sh(mc, 0.9));
          const pts = [F.P(u, top, wt), F.P(u, top - 0.35, 0.13), F.P(u, bot + 0.32, 0.13), F.P(u, bot + 0.06, 0.32)];
          if (wt <= 0.14) pts.splice(0, 2, F.P(u, top, 0.13));
          gM.pipe(pts, pr, n, mc);
          if (det) for (let y = bot + 1.2; y < top - 0.6; y += 2.4) fbox(gM, F, u - 0.07, u + 0.07, y, y + 0.05, 0, 0.13, sh(mc, 0.8));
        });
      }
    });
  }

  /* ---------- Dach-Assets (oberste Stufe) ---------- */
  const RA = rng(hash(seedW, 9)), RT = ROOF[topT.i], blockTop = topT.kind === "block";
  if (RT.flat) {
    const m = 0.9, gx0 = topT.x0 + m, gz0 = topT.z0 + m, cw = 0.5, nx = Math.max(0, Math.floor((topT.W - 2 * m) / cw)), nz = Math.max(0, Math.floor((topT.D - 2 * m) / cw));
    const occ = new Uint8Array(nx * nz);
    const mark = (ix, iz, ax, az) => { for (let a = 0; a < ax; a++) for (let c = 0; c < az; c++) occ[(iz + c) * nx + ix + a] = 1; };
    const place = (sx, sz, tries) => {
      const ax = Math.ceil(sx / cw), az = Math.ceil(sz / cw);
      if (ax > nx || az > nz) return null;
      for (let t = 0; t < (tries || 40); t++) {
        const ix = Math.floor(RA() * (nx - ax + 1)), iz = Math.floor(RA() * (nz - az + 1)); let ok = true;
        for (let a = 0; a < ax && ok; a++) for (let c = 0; c < az; c++) if (occ[(iz + c) * nx + ix + a]) { ok = false; break; }
        if (!ok) continue;
        mark(ix, iz, ax, az);
        return [gx0 + (ix + ax / 2) * cw, gz0 + (iz + az / 2) * cw];
      }
      return null;
    };
    const y0 = topT.y1;
    if (p.spires > 0) { const ax = Math.ceil(2.4 / cw), sxs = p.spires > 1 ? [-topT.W * 0.22, topT.W * 0.22] : [0]; sxs.forEach((dx) => { const ix = Math.floor((topT.cx + dx - 1.2 - gx0) / cw), iz = Math.floor((topT.cz - 1.2 - gz0) / cw); if (ix >= 0 && iz >= 0 && ix + ax <= nx && iz + ax <= nz) mark(ix, iz, ax, ax); }); }
    if (blockTop && p.roofHut) { const q = place(3.4, 2.8); if (q) {
      const [x, z] = q, hh = 2.7; ldX(x - 1.5, y0, z - 1.2, x + 1.5, y0 + hh + 0.14, z + 1.2, sh(col.facade, 0.95), { c2: col.accent }); gW.box(x - 1.5, y0, z - 1.2, x + 1.5, y0 + hh, z + 1.2, sh(col.facade, 0.95), 2);
      gT.box(x - 1.65, y0 + hh, z - 1.35, x + 1.65, y0 + hh + 0.14, z + 1.35, col.accent, 0);
      gT.box(x - 0.45, y0, z + 1.2, x + 0.45, y0 + 2.1, z + 1.24, col.door, 2);
    } }
    if (blockTop && p.waterTank) { const q = place(3.0, 3.0); if (q) {
      const [x, z] = q, lh = 2.1, r = 1.3, th = 2.5, n = det ? 12 : 8; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => ldX(x + a * 0.95 - 0.1, y0, z + c * 0.95 - 0.1, x + a * 0.95 + 0.1, y0 + lh, z + c * 0.95 + 0.1, sh(WOOD, 0.7), { nah: true })); ldC(x, y0 + lh, y0 + lh + 0.12 + th, z, r, r, WOOD); ldC(x, y0 + lh + 0.12 + th, y0 + lh + 1.02 + th, z, r + 0.1, 0, sh(WOOD, 0.75));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => gT.box(x + a * 0.95 - 0.08, y0, z + c * 0.95 - 0.08, x + a * 0.95 + 0.08, y0 + lh, z + c * 0.95 + 0.08, sh(WOOD, 0.7), 2));
      if (det) { gM.beam([x - 0.95, y0 + 0.3, z - 0.95], [x + 0.95, y0 + lh - 0.2, z + 0.95], [0, 1, 0], 0.04, 0.04, col.metal); gM.beam([x + 0.95, y0 + 0.3, z - 0.95], [x - 0.95, y0 + lh - 0.2, z + 0.95], [0, 1, 0], 0.04, 0.04, col.metal); }
      gT.box(x - 1.2, y0 + lh, z - 1.2, x + 1.2, y0 + lh + 0.12, z + 1.2, sh(WOOD, 0.8), 0);
      gT.cyl([x, y0 + lh + 0.12, z], [x, y0 + lh + 0.12 + th, z], r, n, WOOD, true);
      if (det) [0.35, 1.25, 2.15].forEach((h) => gM.cyl([x, y0 + lh + 0.12 + h, z], [x, y0 + lh + 0.18 + h, z], r + 0.03, n, sh(col.metal, 0.6), false));
      gR.m.tube([[x, y0 + lh + 0.12 + th, z], [x, y0 + lh + 0.12 + th + 0.9, z]], [r + 0.1, 0.0], n, () => sh(WOOD, 0.75), { apex: true, cap: true });
    } }
    if (!blockTop && p.skylights > 0) {   /* Lichtkuppeln auf dem Hallendach */
      for (let x = topT.x0 + bw / 2; x < topT.x1 - 1; x += bw) for (let z = topT.z0 + 3; z < topT.z1 - 2; z += 4) {
        if (RA() > p.skylights) continue;
        const ix = Math.floor((x - 0.8 - gx0) / cw), iz = Math.floor((z - 0.8 - gz0) / cw); if (ix < 0 || iz < 0 || ix + 4 > nx || iz + 4 > nz) continue;
        let free = true; for (let a = 0; a < 4 && free; a++) for (let c = 0; c < 4; c++) if (occ[(iz + c) * nx + ix + a]) { free = false; break; }
        if (!free) continue; mark(ix, iz, 4, 4);
        gT.box(x - 0.75, y0, z - 0.75, x + 0.75, y0 + 0.3, z + 0.75, col.accent, 2);
        const a = [x - 0.7, y0 + 0.3, z - 0.7], b = [x + 0.7, y0 + 0.3, z - 0.7], c = [x + 0.7, y0 + 0.3, z + 0.7], d = [x - 0.7, y0 + 0.3, z + 0.7], tp = [x, y0 + 0.65, z], gc = sh(col.glass, 1.35);
        gG.tri(a, b, tp, gc, [0, 1, -1]); gG.tri(b, c, tp, gc, [1, 1, 0]); gG.tri(c, d, tp, gc, [0, 1, 1]); gG.tri(d, a, tp, gc, [-1, 1, 0]);
      }
    }
    for (let i = 0; i < Math.round(p.acUnits); i++) { const q = place(1.5, 1.9); if (!q) break;
      const [x, z] = q, ac = sh(col.metal, 1.3), hh = 1.05; ldX(x - 0.6, y0, z - 0.8, x + 0.6, y0 + hh, z + 0.8, ac, { nah: true });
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
      /* Solarmodule in geschlossenen Reihen von hinten nach vorne, bis der gewünschte Anteil erreicht ist (seit v0.13) */
      const target = Math.round(Math.floor(nz / 4) * Math.floor(nx / 2) * p.solar); let placed = 0;
      for (let iz = 0; iz + 4 <= nz && placed < target; iz += 4) for (let ix = 0; ix + 2 <= nx && placed < target; ix += 2) {
        let free = true; for (let a = 0; a < 2 && free; a++) for (let c = 0; c < 4; c++) if (occ[(iz + c) * nx + ix + a]) { free = false; break; }
        if (!free) continue;
        mark(ix, iz, 2, 4); placed++;
        const x = gx0 + (ix + 1) * cw, z = gz0 + (iz + 2) * cw, c = [x, y0 + 0.45, z];
        gS.obox(c, [1, 0, 0], az, ay, pw / 2 - 0.03, 0.025, pl / 2, SOLAR, 0);
        if (det) { gM.box(x - 0.4, y0, z + 0.55, x - 0.35, y0 + 0.18, z + 0.6, col.metal, 2); gM.box(x + 0.35, y0, z + 0.55, x + 0.4, y0 + 0.18, z + 0.6, col.metal, 2); }
      }
    }
  }
  for (let i = 0; i < Math.round(p.chimneys); i++) {
    const x = topT.cx + (RA() - 0.5) * Math.max(0, topT.W - 2.4), z = topT.cz + (RA() - 0.5) * Math.max(0, topT.D - 2.4);
    const ry = Math.max(RT.roofY(x - 0.35, z - 0.35), RT.roofY(x + 0.35, z + 0.35), RT.roofY(x - 0.35, z + 0.35), RT.roofY(x + 0.35, z - 0.35));
    const top = ry + (RT.flat ? 1.4 : 1.0), cc = sh(col.facade, 0.78);
    gW.box(x - 0.35, topT.y1 - 0.1, z - 0.35, x + 0.35, top, z + 0.35, cc, 2); ldX(x - 0.38, topT.y1 - 0.1, z - 0.38, x + 0.38, top + 0.12, z + 0.38, cc, { c2: col.accent });
    gT.box(x - 0.42, top, z - 0.42, x + 0.42, top + 0.12, z + 0.42, col.accent, 0);
  }
  /* Antennenmasten auf der Spitze (seit v0.13) */
  if (p.spires > 0) {
    const xs = p.spires > 1 ? [-topT.W * 0.22, topT.W * 0.22] : [0], n = det ? 8 : 5;
    xs.forEach((dx) => {
      const x = topT.cx + dx, z = topT.cz, yb = RT.flat ? topT.y1 : RT.roofY(x, z) - 0.2, hh = p.spireH;
      gM.box(x - 1.1, yb, z - 1.1, x + 1.1, yb + 1.2, z + 1.1, sh(col.metal, 0.7), 2); ldX(x - 1.1, yb, z - 1.1, x + 1.1, yb + 1.2, z + 1.1, sh(col.metal, 0.7)); ldC(x, yb + 1.2, yb + 1.2 + hh, z, Math.min(0.7, 0.08 + hh * 0.008), 0.04, sh(col.metal, 1.15), { n: 5 });
      gM.m.tube([[x, yb + 1.2, z], [x, yb + 1.2 + hh * 0.55, z], [x, yb + 1.2 + hh, z]], [Math.min(0.7, 0.08 + hh * 0.008), Math.min(0.4, 0.06 + hh * 0.005), 0.04], n, () => sh(col.metal, 1.15), { capEnd: true });
      if (det) for (let k = 1; k < 5; k++) { const y = yb + 1.2 + hh * 0.18 * k; gM.cyl([x, y, z], [x, y + 0.25, z], Math.min(0.8, 0.14 + hh * 0.009) * (1 - 0.15 * k), n, sh(col.metal, 0.75), true); }
      gT.box(x - 0.08, yb + 1.2 + hh, z - 0.08, x + 0.08, yb + 1.4 + hh, z + 0.08, hex2lin("#c0392b"), 0);
    });
  }


  /* ---------- Fabrik-Schornsteine (seit v0.17): frei stehend hinter/neben der Halle oder auf dem Dach ---------- */
  const gC = new Geo(), gP = new Geo();
  if (isFab(p) && Math.round(p.fabStacks) > 0) {
    const n = Math.round(p.fabStacks), R0 = p.stackR, st = p.stackStyle, NS = det ? 18 : 10, sc = col.stack;
    const stack = (x, z, yb, i) => {
      const RS = rng(hash(seedW, 31000 + i)), hh = p.stackH * (1 + (RS() - 0.5) * 0.25 * p.vary), onRoof = yb > 0.01;
      let y0 = yb;
      if (!onRoof) {   /* Sockel */
        const s = R0 * 1.25 + 0.3, bh = Math.min(4, 1.2 + hh * 0.08); ldX(x - s, 0, z - s, x + s, bh + 0.3, z + s, sh(sc, 0.82), { c2: sh(col.accent, 0.9) });
        gC.box(x - s, 0, z - s, x + s, bh, z + s, sh(sc, 0.82), 2); gC.box(x - s - 0.12, bh, z - s - 0.12, x + s + 0.12, bh + 0.3, z + s + 0.12, sh(col.accent, 0.9), 0);
        y0 = bh + 0.3;
      }
      const metal = st === "metall", r0 = metal ? R0 * 0.55 : R0, r1 = metal ? r0 : R0 * (st === "ziegel" ? 0.58 : 0.7), top = y0 + hh;
      const rAt = (y) => r0 + (r1 - r0) * clamp((y - y0) / hh, 0, 1), soot = DARK;
      const ring = (y, h, k, c) => gC.cyl([x, y, z], [x, y + h, z], rAt(y) * k, NS, c, true);
      {   /* LOD: Rohr in Ringen, damit Rußkante und Streifen bleiben */
        const R3 = (a, b, c) => ldC(x, a, b, z, rAt(a), rAt(b), c), oben = top - (metal ? 0.25 : 1.05); let y = y0; const bis = (yy, c) => { if (yy > y + 0.05) { R3(y, yy, c); y = yy; } }, gc = metal ? sh(col.metal, 1.05) : sc;
        if (!metal && p.stackBands && st === "beton") { bis(top - 1.1 - 4 * hh * 0.035, gc); for (let k = 3; k >= 0; k--) bis(top - 1.1 - k * hh * 0.035, k % 2 ? hex2lin("#e8e4dc") : hex2lin("#b5362b")); }
        bis(oben, gc); LD.push({ k: "c", x: x, z: z, y0: y, y1: top, r0: rAt(top) * 1.12, r1: rAt(top) * 1.12, n: 8, c: metal ? sh(col.metal, 0.6) : mixc(sc, soot, 0.45), deckel: DARK });
      }
      const nSeg = metal ? 2 : 8, pts = [], rad = [];
      for (let k = 0; k <= nSeg; k++) { const y = y0 + hh * k / nSeg; pts.push([x, y, z]); rad.push(rAt(y)); }
      gC.m.tube(pts, rad, NS, (t) => mixc(metal ? sh(col.metal, 1.05) : sc, soot, Math.max(0, (t - 0.8) / 0.2) * 0.55), { capEnd: true });
      gC.cyl([x, top - 0.01, z], [x, top + 0.02, z], r1 * 0.82, NS, DARK, true);   /* dunkle Öffnung */
      if (metal) {
        for (let y = y0 + 4; y < top - 0.5; y += 4) ring(y, 0.12, 1.12, sh(col.metal, 0.75));
        ring(top - 0.25, 0.25, 1.15, sh(col.metal, 0.6));
      } else {
        ring(top - 0.9, 0.9, 1.13, mixc(sc, soot, 0.45)); ring(top - 1.05, 0.15, 1.08, mixc(sc, soot, 0.3));
        if (p.stackBands) {
          if (st === "beton") for (let k = 0; k < 4; k++) ring(top - 1.1 - (k + 1) * hh * 0.035, hh * 0.035, 1.01, k % 2 ? hex2lin("#e8e4dc") : hex2lin("#b5362b"));
          else [0.62, 0.78].forEach((f) => ring(y0 + hh * f, 0.35, 1.06, sh(sc, 0.75)));
        }
      }
      if (det) {   /* Steigleiter vorne */
        const ys = y0 + 2.2, yt = top - 0.3, d = 0.18;
        [-0.2, 0.2].forEach((dx) => gM.beam([x + dx, ys, z + rAt(ys) + d], [x + dx, yt, z + rAt(yt) + d], [1, 0, 0], 0.03, 0.03, col.metal));
        for (let y = ys + 0.2; y < yt; y += 0.45) { const zz = z + rAt(y) + d; gM.box(x - 0.2, y - 0.012, zz - 0.012, x + 0.2, y + 0.012, zz + 0.012, col.metal, 0); }
      }
    };
    const clear = (si) => (p.docks > 0 && SIDE_IX[p.dockSide] === si ? (p.dockCanopy ? 4.6 : 1.5) + (p.apron ? 19 : 0) : 0);   /* Platz vor Rampen und Vordach lassen */
    for (let i = 0; i < n; i++) {
      if (p.stackPos === "dach") {
        const x = topT.cx + (i - (n - 1) / 2) * Math.min(topT.W / n, Math.max(R0 * 4, topT.W * 0.25)), z = topT.cz + (i % 2 ? 1 : -1) * Math.min(topT.D * 0.15, 3) * (n > 1 ? 1 : 0);
        const yb = Math.max(RT.roofY(x - R0, z - R0), RT.roofY(x + R0, z + R0), RT.roofY(x - R0, z + R0), RT.roofY(x + R0, z - R0), RT.roofY(x, z)) - 0.15;
        stack(x, z, yb, i);
      } else if (p.stackPos === "seite") {
        const z = T0.cz + (i - (n - 1) / 2) * Math.max(R0 * 4, T0.D / (n + 0.5)), x = T0.x1 + R0 * 1.25 + 3 + clear(1);
        stack(x, z, 0, i);
      } else {
        const x = T0.cx + (i - (n - 1) / 2) * Math.max(R0 * 4, T0.W / (n + 0.5)), z = T0.z0 - R0 * 1.25 - 3 - clear(2);
        stack(x, z, 0, i);
      }
    }
  }

  /* ---------- Rohre (seit v0.17): im Detail-Painter Punkt für Punkt gesetzt ----------
     Jeder Punkt: { k: "rohr", t, s, d: [u, v, Rohr-Nr.], r: Durchmesser }. Zwischen zwei Punkten läuft das Rohr erst waagerecht
     an der Wand entlang (über Ecken hinweg auf dem kürzeren Weg, außen um die Ecke gebogen), dann senkrecht. Enden gehen in die Wand
     oder, wenn sie tief liegen, in den Boden. Knicke werden mit Bögen gerundet. */
  const PIPES = new Map();
  (p.strokes || []).forEach((s) => { if (s && s.k === "rohr" && s.d && T[s.t]) { const id = s.d[2] | 0; if (!PIPES.has(id)) PIPES.set(id, []); PIPES.get(id).push(s); } });
  const pst = p.pipeStyle, PN = det ? 12 : 8;
  const pipeCol = pst === "isoliert" ? hex2lin("#c9ced1") : pst === "rost" ? hex2lin("#7a4a30") : col.pipe;
  PIPES.forEach((list, id) => {
    const t = T[list[0].t], FAC = t.FAC, L = list.filter((q) => q.t === list[0].t), cum = [0];
    FAC.forEach((F) => cum.push(cum[cum.length - 1] + F.len));
    const Lp = cum[4], R = Math.max(0.02, (+L[0].r || p.pipeD) / 2), w = p.pipeGap + R;
    const toP = (q) => cum[q.s] + clamp(q.d[0], 0, FAC[q.s].len);
    const side = (P) => { P = ((P % Lp) + Lp) % Lp; let s = 0; while (s < 3 && P >= cum[s + 1]) s++; return [s, P - cum[s]]; };
    const at = (P, v, ww) => { const q = side(P); return FAC[q[0]].P(q[1], v, ww); };
    /* Knoten im Fassaden-Raum (P = Umfang, fortlaufend, v = Höhe) */
    const nodes = [[toP(L[0]), Math.max(0, L[0].d[1])]];
    for (let i = 1; i < L.length; i++) {
      const A = nodes[nodes.length - 1], bv = Math.max(0, L[i].d[1]);
      let d = toP(L[i]) - (((A[0] % Lp) + Lp) % Lp); if (d > Lp / 2) d -= Lp; if (d < -Lp / 2) d += Lp;
      if (Math.abs(d) < 0.06) d = 0;
      if (d !== 0 && Math.abs(bv - A[1]) > 0.06) nodes.push([A[0] + d, A[1]]);
      if (d !== 0 || Math.abs(bv - A[1]) > 0.06) nodes.push([A[0] + d, Math.abs(bv - A[1]) > 0.06 ? bv : A[1]]);
    }
    const lowS = nodes[0][1] < 0.4, lowE = nodes[nodes.length - 1][1] < 0.4 && nodes.length > 1;
    if (lowS) nodes[0][1] = 0; if (lowE) nodes[nodes.length - 1][1] = 0;
    /* 3D-Linie */
    const pts = [];
    const push = (q) => { const l = pts[pts.length - 1]; if (!l || V.len(V.sub(q, l)) > 1e-4) pts.push(q); };
    if (!lowS) push(at(nodes[0][0], nodes[0][1], -0.05));
    push(at(nodes[0][0], nodes[0][1], w));
    for (let i = 1; i < nodes.length; i++) {
      const A = nodes[i - 1], B = nodes[i];
      if (A[0] !== B[0]) {   /* waagerecht, Ecken außen umrunden */
        const dir = B[0] > A[0] ? 1 : -1, lo = Math.min(A[0], B[0]), hi = Math.max(A[0], B[0]), cs = [];
        for (let m = Math.floor(lo / Lp) - 1; m <= Math.ceil(hi / Lp) + 1; m++) for (let k = 1; k <= 4; k++) { const c = m * Lp + cum[k]; if (c > lo + 1e-4 && c < hi - 1e-4) cs.push(c); }
        cs.sort((a, b) => (a - b) * dir);
        cs.forEach((c) => {
          const kk = c - Math.floor(c / Lp) * Lp, s = [1, 2, 3, 4].findIndex((k) => Math.abs(cum[k] - kk) < 1e-3 || (k === 4 && Math.abs(kk) < 1e-3));
          if (s < 0) return;
          const F = FAC[s], corner = F.P(F.len, A[1], 0), N1 = F.N, U1 = F.U, NA = det ? 7 : 4;
          for (let j = 0; j <= NA; j++) { const a = (dir > 0 ? j : NA - j) / NA * Math.PI / 2; push(V.add(corner, V.mul(V.add(V.mul(N1, Math.cos(a)), V.mul(U1, Math.sin(a))), w))); }
        });
        push(at(B[0], A[1], w));
      }
      if (A[1] !== B[1]) push(at(B[0], B[1], w));
    }
    const lastN = nodes[nodes.length - 1];
    if (nodes.length === 1 && !lowS) push(at(lastN[0], lastN[1], w + R * 0.2));
    else if (!lowE) push(at(lastN[0], lastN[1], -0.05));
    if (lowS) pts.unshift(V.add(pts[0], [0, -0.15, 0])); if (lowE && nodes.length > 1) pts.push(V.add(pts[pts.length - 1], [0, -0.15, 0]));
    if (pts.length < 2) return;
    /* Knicke runden */
    const rb = Math.max(R * 1.8, 0.1), out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1], d1 = V.sub(b, a), d2 = V.sub(c, b), l1 = V.len(d1), l2 = V.len(d2);
      if (V.dot(d1, d2) / (l1 * l2) > 0.9) { out.push(b); continue; }
      const e = Math.min(rb, l1 * 0.48, l2 * 0.48), p0 = V.sub(b, V.mul(d1, e / l1)), p2 = V.add(b, V.mul(d2, e / l2)), NB = det ? 7 : 4;
      for (let j = 0; j <= NB; j++) { const q = j / NB; out.push(V.add(V.add(V.mul(p0, (1 - q) * (1 - q)), V.mul(b, 2 * q * (1 - q))), V.mul(p2, q * q))); }
    }
    out.push(pts[pts.length - 1]);
    const RP = rng(hash(PSEED, 77000 + id));
    gP.m.tube(out, out.map(() => R), PN, () => (pst === "rost" ? mixc(pipeCol, hex2lin("#a0603a"), RP() * 0.6) : pipeCol), { capEnd: true, cap: true });
    /* Flansche, Bänder und Halter auf geraden Stücken */
    const ringAt = (q, dvec, rr, len, c) => gP.cyl(V.sub(q, V.mul(dvec, len / 2)), V.add(q, V.mul(dvec, len / 2)), rr, PN, c, true);
    const flC = sh(pipeCol, 0.8), step = pst === "isoliert" ? 1.0 : 3.0;
    for (let i = 0; i < out.length - 1; i++) {
      const a = out[i], b = out[i + 1], dv = V.sub(b, a), l = V.len(dv); if (l < 0.6) continue;
      const u = V.mul(dv, 1 / l);
      if (p.pipeFlanges || pst === "isoliert") for (let s = step / 2; s < l - 0.25; s += step) if (s > 0.25) ringAt(V.add(a, V.mul(u, s)), u, R * (pst === "isoliert" ? 1.04 : 1.3), pst === "isoliert" ? 0.025 : 0.07, pst === "isoliert" ? sh(pipeCol, 0.85) : flC);
    }
    if (p.pipeBrackets) for (let i = 1; i < nodes.length; i++) {
      const A = nodes[i - 1], B = nodes[i], horiz = A[0] !== B[0], len = horiz ? Math.abs(B[0] - A[0]) : Math.abs(B[1] - A[1]);
      for (let s = 0.8; s < len - 0.4; s += 1.6) {
        const P = horiz ? A[0] + Math.sign(B[0] - A[0]) * s : A[0], v = horiz ? A[1] : A[1] + Math.sign(B[1] - A[1]) * s, q = side(P), F = FAC[q[0]];
        if (q[1] < 0.2 || q[1] > F.len - 0.2) continue;
        fbox(gP, F, q[1] - 0.025, q[1] + 0.025, v - 0.025, v + 0.025, 0, w, sh(col.metal, 0.7), 0);
        ringAt(F.P(q[1], v, w), horiz ? F.U : Y, R * 1.1, 0.05, sh(col.metal, 0.7));
      }
    }
    /* Wandplatten an den Enden */
    if (!lowS) gP.cyl(at(nodes[0][0], nodes[0][1], 0), at(nodes[0][0], nodes[0][1], 0.03), R * 1.7, PN, flC, true);
    if (!lowE && nodes.length > 1) gP.cyl(at(lastN[0], lastN[1], 0), at(lastN[0], lastN[1], 0.03), R * 1.7, PN, flC, true);
    if (lowS) { const q = at(nodes[0][0], 0, w); gP.cyl(q, V.add(q, [0, 0.06, 0]), R * 1.6, PN, flC, true); }
    if (lowE && nodes.length > 1) { const q = at(lastN[0], 0, w); gP.cyl(q, V.add(q, [0, 0.06, 0]), R * 1.6, PN, flC, true); }
  });

  /* ---------- Efeu (seit v0.16) ---------- */
  T.forEach((t) => t.FAC.forEach((F) => {
    const Rf = ROOF[t.i], topY = t.y1 + (Rf && Rf.flat && (!Rf.terrace || p.terrace === "attika") ? p.parapet * 0.95 : 0);
    F.paintTop = topY; if (F.ivy) ivyOn(F, topY);
  }));

  const parts = [
    { name: "Fassade", mesh: gW.m.finish(true), rough: 0.92 }
  ];
  TEXC.forEach((tx) => parts.push({ name: tx.name, mesh: tx.geo.m.finish(true), rough: 0.9, tex: { map: tx.canvas, wrap: "repeat" }, proc: tx.proc || undefined }));
  if (RTX) parts.push({ name: "Dacheindeckung", mesh: RTX.geo.m.finish(true), rough: p.roofCover === "blech" ? 0.45 : 0.85, metal: p.roofCover === "blech" ? 0.3 : 0, doubleSided: true, tex: { map: RTX.canvas, wrap: "repeat" } });
  parts.push(
    { name: "Glas", mesh: gG.m.finish(true), rough: 0.05, doubleSided: true, alpha: p.interior ? 0.28 : 1 },
    { name: "Innenraum", mesh: gI.m.finish(true), rough: 0.9 },
    { name: "Solarmodule", mesh: gS.m.finish(true), rough: 0.15, metal: 0.2 },
    { name: "Rahmen und Details", mesh: gT.m.finish(true), rough: 0.75 },
    { name: "Dach", mesh: gR.m.finish(true), rough: 0.9, doubleSided: true },
    { name: "Metall", mesh: gM.m.finish(true), rough: 0.45, metal: 0.35 },
    { name: "Boden", mesh: gB.m.finish(true), rough: 0.95 },
    { name: "Bruchstellen", mesh: gK.m.finish(true), rough: 0.95 },
    { name: "Schutt", mesh: gD.m.finish(true), rough: 0.95 },
    { name: "Efeu", mesh: gV.m.finish(true), rough: 0.6, doubleSided: true },
    { name: "Schornsteine", mesh: gC.m.finish(true), rough: 0.9 },
    { name: "Rohre", mesh: gP.m.finish(true), rough: pst === "rost" ? 0.85 : pst === "isoliert" ? 0.35 : 0.45, metal: pst === "rost" ? 0.2 : 0.6 });
  /* Fassaden für den Detail-Painter: Pinseltupfer werden auf u/v der getroffenen Fassade umgerechnet */
  const facades = [];
  T.forEach((t) => t.FAC.forEach((F, s) => facades.push({ t: t.i, s: s, O: F.O, U: F.U, N: F.N, len: F.len, base: F.base, top: F.paintTop })));
  return { parts: parts.filter((q) => q.mesh.idx.length), meta: { facades: facades, lod: { tief: p.reveal || 0.1, L: LD } } };
}


/* ===================== Grundform (seit v0.20) =====================
   Der Grundriss ist eine Menge von Rasterzellen (Achse × Achse). Er kommt entweder vom Seed (Rechteck, L, T, U, versetzt)
   oder aus dem Reiter „Grundriss“ (eigene Markierung). Die Zellen werden in möglichst große Rechtecke (Flügel) zerlegt,
   jeder Flügel wird mit buildOne() wie ein normales Haus gebaut, danach verschoben und zusammengeführt. Dreiecke, die ganz
   im Inneren eines anderen Flügels liegen (gemeinsame Wände, Attika, Rinnen, Balkone dort), fallen weg. */
const SHAPE_N = { rect: L2("Rechteck", "rectangle"), L: L2("L-Form", "L shape"), T: L2("T-Form", "T shape"), U: L2("U-Form", "U shape"), Z: L2("versetzt", "offset"), grid: L2("eigener Grundriss", "own floor plan") };
const tlx = (o) => (o ? o.de : "");
function shapeCells(kind, W, D, R) {
  const rI = (a, b) => (b <= a ? a : a + Math.floor(R() * (b - a + 1))), cut = [];
  if (kind === "L") { const a = rI(Math.ceil(W * 0.35), W - 2), c = rI(Math.ceil(D * 0.35), D - 2), left = R() < 0.5; cut.push([left ? 0 : W - a, 0, a, c]); }
  else if (kind === "T") { const c1 = rI(2, D - 2), a = rI(2, W - 2), s0 = Math.floor((W - a) / 2); cut.push([0, 0, s0, D - c1], [s0 + a, 0, W - s0 - a, D - c1]); }
  else if (kind === "U") { const a = rI(1, W - 4), c = rI(1, D - 2), s0 = Math.floor((W - a) / 2); cut.push([s0, 0, a, c]); }
  else if (kind === "Z") { const a = rI(1, Math.max(1, Math.floor(W / 2) - 1)), c = rI(1, Math.max(1, Math.floor(D / 2) - 1)); cut.push([0, 0, a, c], [W - a, D - c, a, c]); }
  const out = [];
  for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) if (!cut.some((q) => i >= q[0] && i < q[0] + q[2] && j >= q[1] && j < q[1] + q[3])) out.push([i, j]);
  return out;
}
/* Zellen → möglichst große Rechtecke (gierig: immer das größte, das noch ganz frei ist) */
function decompose(cells) {
  const S = new Set(cells.map((c) => c[0] + "," + c[1])), has = (i, j) => S.has(i + "," + j), out = [];
  while (S.size) {
    let best = null;
    S.forEach((k) => {
      const q = k.split(","), i0 = +q[0], j0 = +q[1]; if (has(i0 - 1, j0) && has(i0, j0 - 1)) return;
      let w = 0; while (has(i0 + w, j0)) w++;
      for (let ww = w; ww >= 1; ww--) { let d = 1; for (;;) { let ok = true; for (let i = i0; i < i0 + ww; i++) if (!has(i, j0 + d)) { ok = false; break; } if (!ok) break; d++; } const A = ww * d; if (!best || A > best.A || (A === best.A && (j0 + d > best.j + best.d))) best = { i: i0, j: j0, w: ww, d: d, A: A }; }
    });
    if (!best) break;
    for (let i = best.i; i < best.i + best.w; i++) for (let j = best.j; j < best.j + best.d; j++) S.delete(i + "," + j);
    out.push(best);
  }
  return out;
}
/* Wirksame Werte: Seed-Variation von Stockwerken und Maßen, Grundform. Ergebnis: { p, rects | null, gx, gz, kind } */
function effective(p) {
  const q = Object.assign({}, p), R = rng(hash(p.seed | 0, 51515)), amt = p.seedFormAmt, grid = gridOn(p);
  const vi = (v, f, mn, mx) => clamp(Math.round(v + (R() * 2 - 1) * amt * f), mn, mx);
  let kind = "rect";
  const rf = R(), rk = R();   /* immer gleich viele Zufallszahlen ziehen: gleicher Seed = gleiche Form */
  if (p.seedForm) {
    if (isBlock(p)) q.floors = vi(p.floors, Math.max(1.4, p.floors * 0.3), 2, 60);
    else q.hallH = clamp(Math.round(p.hallH * (1 + (R() * 2 - 1) * amt * 0.25) * 2) / 2, 4, 24);
    if (!grid) { q.bays = vi(p.bays, Math.max(1.4, p.bays * 0.3), 2, 24); q.baysZ = vi(p.baysZ, Math.max(1.4, p.baysZ * 0.3), 2, 16); }
    if (!grid && isBlock(p) && !hasT(p) && rf < 0.1 + amt * 0.75) {
      const W = Math.round(q.bays), D = Math.round(q.baysZ);
      kind = rk < 0.35 ? "L" : rk < 0.55 ? "T" : rk < 0.75 ? "U" : "Z";
      if (W < 4 || D < 4 || (kind === "U" && W < 5)) kind = W >= 3 && D >= 3 ? "L" : "rect";
      if (kind === "L" && (W < 3 || D < 3)) kind = "rect";
    }
  }
  if (grid && p.cells && p.cells.length) { q.tiers = 0; return { p: q, rects: decompose(p.cells), gx: 0, gz: 0, kind: "grid" }; }
  if (kind === "rect") return { p: q, rects: null, kind: kind };
  const W = Math.round(q.bays), D = Math.round(q.baysZ), RS = rng(hash(p.seed | 0, 61616));
  return { p: q, rects: decompose(shapeCells(kind, W, D, RS)), gx: -W / 2 * q.bayW, gz: -D / 2 * q.bayW, kind: kind, W: W, D: D };
}
function infoOf(E, p) {
  const q = E.p, parts = [];
  if (isBlock(p)) parts.push(Math.round(q.floors) + " Stockwerke"); else parts.push("Höhe " + q.hallH + " m");
  if (E.kind === "grid") parts.push(E.rects.length + (E.rects.length === 1 ? " Flügel" : " Flügel") + " aus dem Raster");
  else parts.push(Math.round(q.bays) + " × " + Math.round(q.baysZ) + " Achsen" + (E.kind !== "rect" ? ", " + tlx(SHAPE_N[E.kind]) : ""));
  return (p.seedForm ? "Seed: " : "") + parts.join(", ");
}
/* Raster-Zellen der aktuellen Form (zum Übernehmen in den eigenen Grundriss) */
function cellsOf(p) {
  const E = effective(Object.assign({}, p, { form: "rect" })), W = Math.round(E.p.bays), D = Math.round(E.p.baysZ), oi = -Math.floor(W / 2), oj = -Math.floor(D / 2);
  const list = E.rects ? [] : null;
  if (E.rects) E.rects.forEach((r) => { for (let i = r.i; i < r.i + r.w; i++) for (let j = r.j; j < r.j + r.d; j++) list.push([i + oi, j + oj]); });
  else { const out = []; for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) out.push([i + oi, j + oj]); return out; }
  return list;
}

function build(p, ctx) {
  if (SF(p)) return SCIFI.build(p, ctx);
  if (ctx && ctx.tab === "grid") return gridView(p);
  const E = effective(p);
  if (!E.rects) { const out = buildOne(E.p, ctx); out.meta = Object.assign(out.meta || {}, { info: infoOf(E, p) }); return out; }
  return buildWings(E, p, ctx);
}
function wingsOf(E) {
  const bw = E.p.bayW;
  const W = E.rects.map((r) => ({ r: r, x0: E.gx + r.i * bw, x1: E.gx + (r.i + r.w) * bw, z0: E.gz + r.j * bw, z1: E.gz + (r.j + r.d) * bw, A: r.w * r.d }));
  W.sort((a, b) => b.A - a.A || b.z1 - a.z1);
  return W;
}
function buildWings(E, p0, ctx) {
  const q = E.p, bw = q.bayW, WG = wingsOf(E), roof = q.roof, pit = roof === "sattel" || roof === "walm";
  /* Dach-Verlängerung: ein Flügel, dessen First auf einen breiteren (oder gleich breiten) Nachbarn zuläuft, verlängert sein Dach bis zu dessen First */
  WG.forEach((A, k) => {
    A.ext = []; if (!pit) return;
    const aw = A.x1 - A.x0, ad = A.z1 - A.z0, ax = aw >= ad, spanA = ax ? ad : aw, e = 0.01;
    WG.forEach((N, m) => {
      if (m === k) return;
      const nw = N.x1 - N.x0, nd = N.z1 - N.z0, nx = nw >= nd, spanN = nx ? nd : nw;
      if (ax && !nx && spanN + e >= spanA && N.z0 <= A.z0 + e && N.z1 >= A.z1 - e) {   /* A läuft in X auf N zu, N hat First in Z */
        if (Math.abs(N.x0 - A.x1) < e) A.ext.push([1, nw / 2]); else if (Math.abs(N.x1 - A.x0) < e) A.ext.push([3, nw / 2]);
      }
      if (!ax && nx && spanN + e >= spanA && N.x0 <= A.x0 + e && N.x1 >= A.x1 - e) {
        if (Math.abs(N.z0 - A.z1) < e) A.ext.push([0, nd / 2]); else if (Math.abs(N.z1 - A.z0) < e) A.ext.push([2, nd / 2]);
      }
    });
  });
  const H0 = layout(Object.assign({}, q, { tiers: 0 })).T[0].y1, flat = !pit && roof !== "pult" && roof !== "mansarde";
  const yTop = H0 + (flat ? p0.parapet + 0.4 : 0.06);
  const inW = (W, x, y, z) => x > W.x0 - 0.035 && x < W.x1 + 0.035 && z > W.z0 - 0.035 && z < W.z1 + 0.035 && y > -0.6 && y < yTop;
  const merged = new Map(), facades = [], LD = [];
  /* Hülle für das LOD je Flügel: verschieben, gemeinsame Innenwände herausschneiden, alles weglassen, was ganz in einem anderen Flügel steckt (seit v0.28) */
  const ldFluegel = (list, ox, oz, others) => {
    const mv = (q) => [q[0] + ox, q[1], q[2] + oz], tief = (q, m) => others.some((W) => q[0] > W.x0 + m && q[0] < W.x1 - m && q[2] > W.z0 + m && q[2] < W.z1 - m);
    list.forEach((e) => {
      if (e.k === "w" || e.k === "p") {
        const O = mv(e.O), ax = Math.abs(e.U[0]) > 0.5; let seg = [[e.a, e.b]];
        others.forEach((W) => {
          const l = ax ? O[2] : O[0], lo = ax ? W.z0 : W.x0, hi = ax ? W.z1 : W.x1; if (l < lo - 0.02 || l > hi + 0.02) return;
          const s = ax ? e.U[0] : e.U[2], o0 = ax ? O[0] : O[2], c = [((ax ? W.x0 : W.z0) - o0) * s, ((ax ? W.x1 : W.z1) - o0) * s].sort((a, b) => a - b), out = [];
          seg.forEach(([a, b]) => { if (c[1] <= a + 0.01 || c[0] >= b - 0.01) { out.push([a, b]); return; } if (c[0] > a + 0.05) out.push([a, c[0]]); if (c[1] < b - 0.05) out.push([c[1], b]); }); seg = out;
        });
        seg.forEach(([a, b]) => LD.push(Object.assign({}, e, { O: O, a: a, b: b })));
      } else if (e.k === "f") { const pts = e.pts.map(mv); if (e.wand && pts.every((q) => tief(q, 0.05))) return; LD.push(Object.assign({}, e, { pts: pts, same: e.same ? e.same + "|" + ox + "|" + oz : undefined })); }
      else if (e.k === "b") { const P = e.P.map(mv), c = P.reduce((m, q) => [m[0] + q[0] / 8, 0, m[2] + q[2] / 8], [0, 0, 0]), y = P[0][1]; if (y < H0 - 0.3 && tief(c, 0)) return; LD.push(Object.assign({}, e, { P: P })); }
      else LD.push(Object.assign({}, e, { x: e.x + ox, z: e.z + oz }));
    });
  };
  WG.forEach((A, k) => {
    const pk = Object.assign({}, q, { bays: A.r.w, baysZ: A.r.d, tiers: 0, _wing: { ext: A.ext, k: k } });
    pk.strokes = (p0.strokes || []).filter((st) => st.t === k).map((st) => Object.assign({}, st, { t: 0 }));
    if (k > 0) Object.assign(pk, { fire: "keine", roofHut: false, waterTank: false, spires: 0, antennas: 0, acUnits: Math.round(q.acUnits * A.A / WG[0].A), chimneys: Math.floor(q.chimneys * A.A / WG[0].A), solar: q.solar });
    const out = buildOne(pk, ctx), ox = (A.x0 + A.x1) / 2, oz = (A.z0 + A.z1) / 2, others = WG.filter((_, m) => m !== k);
    out.parts.forEach((part) => {
      const M = part.mesh, P = M.pos, n = M.idx.length, keep = [];
      for (let t = 0; t < n; t += 3) {
        let inside = true;
        for (let j = 0; j < 3 && inside; j++) { const o = (t + j) * 3, x = P[o] + ox, y = P[o + 1], z = P[o + 2] + oz; if (!others.some((W) => inW(W, x, y, z))) inside = false; }
        if (!inside) keep.push(t);
      }
      let g = merged.get(part.name);
      if (!g) { g = { part: Object.assign({}, part), chunks: [] }; merged.set(part.name, g); }
      g.chunks.push({ M: M, keep: keep, ox: ox, oz: oz });
    });
    ldFluegel(out.meta.lod.L, ox, oz, others);
    if (out.meta && out.meta.facades) out.meta.facades.forEach((fc) => facades.push(Object.assign({}, fc, { t: k, O: [fc.O[0] + ox, fc.O[1], fc.O[2] + oz] })));
  });
  const parts = [];
  merged.forEach((g) => {
    let N = 0; g.chunks.forEach((c) => { N += c.keep.length * 3; });
    const uv = g.chunks[0].M.uv ? new Float32Array(N * 2) : null, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), idx = new Uint32Array(N);
    let v = 0;
    g.chunks.forEach((c) => c.keep.forEach((t) => {
      for (let j = 0; j < 3; j++, v++) {
        const s3 = (t + j) * 3, d3 = v * 3;
        pos[d3] = c.M.pos[s3] + c.ox; pos[d3 + 1] = c.M.pos[s3 + 1]; pos[d3 + 2] = c.M.pos[s3 + 2] + c.oz;
        nor[d3] = c.M.nor[s3]; nor[d3 + 1] = c.M.nor[s3 + 1]; nor[d3 + 2] = c.M.nor[s3 + 2];
        col[d3] = c.M.col[s3]; col[d3 + 1] = c.M.col[s3 + 1]; col[d3 + 2] = c.M.col[s3 + 2];
        if (uv && c.M.uv) { uv[v * 2] = c.M.uv[(t + j) * 2]; uv[v * 2 + 1] = c.M.uv[(t + j) * 2 + 1]; }
        idx[v] = v;
      }
    }));
    const mesh = { pos: pos, nor: nor, col: col, idx: idx }; if (uv) mesh.uv = uv;
    g.part.mesh = mesh; if (N) parts.push(g.part);
  });
  return { parts: parts, meta: { facades: facades, info: infoOf(E, p0), lod: { tief: q.reveal || 0.1, L: LD } } };
}

/* Reiter „Grundriss“: Raster am Boden, markierte Zellen, darüber die Flügel als durchsichtige Körper */
const GRID_N = 14;
function gridView(p) {
  const bw = p.bayW, gL = new Geo(), gC = new Geo(), gH = new Geo(), lc = hex2lin("#9c9078"), cc = hex2lin("#5b8a86"), hc = hex2lin("#c9a46a");
  const E = effective(Object.assign({}, p, { form: "grid" })), q = E.p, H = isBlock(p) ? layout(Object.assign({}, q, { tiers: 0 })).T[0].y1 : q.hallH;
  const ext = GRID_N * bw, lw = Math.max(0.03, bw * 0.012);
  for (let k = -GRID_N; k <= GRID_N; k++) {
    const x = k * bw, strong = k === 0 ? 2.2 : 1;
    gL.quad([x - lw * strong, 0.006, -ext], [x + lw * strong, 0.006, -ext], [x + lw * strong, 0.006, ext], [x - lw * strong, 0.006, ext], k === 0 ? sh(lc, 0.7) : lc, Y);
    gL.quad([-ext, 0.006, x - lw * strong], [ext, 0.006, x - lw * strong], [ext, 0.006, x + lw * strong], [-ext, 0.006, x + lw * strong], k === 0 ? sh(lc, 0.7) : lc, Y);
  }
  /* Pfeil zur Vorderseite (+Z, dort sind Eingang und Läden) */
  const fz = ext + bw * 0.4; gL.tri([-bw * 0.6, 0.006, fz], [bw * 0.6, 0.006, fz], [0, 0.006, fz + bw * 0.8], sh(cc, 0.8), Y);
  const cells = gridOn(p) && p.cells && p.cells.length ? p.cells : cellsOf(p);
  cells.forEach((c) => { const x0 = c[0] * bw + lw * 2, x1 = (c[0] + 1) * bw - lw * 2, z0 = c[1] * bw + lw * 2, z1 = (c[1] + 1) * bw - lw * 2; gC.quad([x0, 0.012, z1], [x1, 0.012, z1], [x1, 0.012, z0], [x0, 0.012, z0], sh(cc, 0.9 + ((c[0] + c[1]) & 1) * 0.12), Y); });
  /* Flügel als Körper (zeigen, wie der Grundriss in Rechtecke zerlegt wird) */
  const rects = decompose(cells);
  rects.forEach((r, k) => { const g = 0.05, x0 = r.i * bw + g, x1 = (r.i + r.w) * bw - g, z0 = r.j * bw + g, z1 = (r.j + r.d) * bw - g; gH.box(x0, 0.02, z0, x1, H, z1, sh(hc, 0.85 + (k % 3) * 0.1)); });
  return { parts: [
    { name: "Raster", mesh: gL.m.finish(true), rough: 1, helper: true },
    { name: "Zellen", mesh: gC.m.finish(true), rough: 1, helper: true },
    { name: "Flügel", mesh: gH.m.finish(true), rough: 0.9, alpha: 0.32, helper: true }
  ], meta: { helper: true, info: (gridOn(p) ? "" : "Noch Rechteck/Seed-Form – Malen übernimmt sie als eigenen Grundriss. ") + cells.length + " Zellen, " + rects.length + " Flügel" } };
}

/* ---------- Detail-Painter: Pinseltupfer auf die getroffene Fassade (seit v0.16) ---------- */
function dab(p, meta, hit, tool, ph) {
  if (tool === "zelle" || tool === "zweg") {   /* Grundriss-Raster (seit v0.20): Zellen setzen oder löschen */
    if (!hit || !isBlock(p)) return null;
    const bw = p.bayW, ci = Math.floor(hit.p[0] / bw), cj = Math.floor(hit.p[2] / bw), n = Math.round(p.gridBrush), h = Math.floor((n - 1) / 2);
    const base = gridOn(p) && p.cells && p.cells.length ? p.cells : cellsOf(p), S = new Map(base.map((c) => [c[0] + "," + c[1], c]));
    let ch = !gridOn(p);
    for (let i = ci - h; i < ci - h + n; i++) for (let j = cj - h; j < cj - h + n; j++) {
      if (Math.abs(i) > GRID_N || Math.abs(j) > GRID_N) continue; const k = i + "," + j;
      if (tool === "zelle" && !S.has(k)) { S.set(k, [i, j]); ch = true; } else if (tool === "zweg" && S.has(k)) { S.delete(k); ch = true; }
    }
    return ch ? { set: { form: "grid", cells: [...S.values()] } } : null;
  }
  if (!meta || !meta.facades || !hit) return null;
  if (tool === "rohr" && ph !== "start") return null;   /* Rohr: ein Punkt je Klick */
  const list = (p.strokes || []).slice();
  let best = null, bs = 9;
  meta.facades.forEach((f) => {
    const dx = hit.p[0] - f.O[0], dz = hit.p[2] - f.O[2], u = dx * f.U[0] + dz * f.U[2], w = dx * f.N[0] + dz * f.N[2], v = hit.p[1];
    if (u < -0.3 || u > f.len + 0.3 || v < f.base - 0.3 || v > f.top + 0.6 || w < -0.9 || w > 2.6) return;
    const al = hit.n[0] * f.N[0] + hit.n[2] * f.N[2], sc = Math.abs(w) + (al > 0.4 ? 0 : 0.8);
    if (sc < bs) { bs = sc; best = { f: f, u: u, v: v }; }
  });
  if (!best || bs > 1.6) return null;
  const R = p.paintR, f = best.f;
  if (tool === "weg") return list.filter((s) => !(s.t === f.t && s.s === f.s && Math.hypot(s.d[0] - best.u, s.d[1] - best.v) < R + (s.k === "rohr" ? 0 : s.d[2] * 0.5)));
  const r3 = (x) => Math.round(x * 1000) / 1000;
  if (tool === "rohr") {
    const mine = list.filter((s) => s.k === "rohr" && (s.d[2] | 0) === p.pipeId);
    if (mine.length && mine[0].t !== f.t) return null;   /* ein Rohr bleibt auf einer Stufe */
    list.push({ k: "rohr", t: f.t, s: f.s, d: [r3(clamp(best.u, 0, f.len)), r3(Math.max(0, best.v)), p.pipeId], r: p.pipeD });
    return list;
  }
  if (list.length >= 4000 || (tool !== "efeu" && tool !== "bruch")) return list;
  list.push({ k: tool, t: f.t, s: f.s, d: [r3(clamp(best.u, 0, f.len)), r3(best.v), r3(R)] });
  return list;
}

/* Griffe in der 3D-Ansicht: hoch = Stockwerke (bzw. Hallenhöhe), X = Breite, Z = Tiefe (in ganzen Achsen), je Stufe */
function handles(p) {
  if (SF(p)) return SCIFI.handles(p);
  const E = effective(p);
  if (E.rects) {   /* Grundriss aus Flügeln (seit v0.20): nur der Stockwerk-Griff */
    const W = wingsOf(E), A = W[0], Lw = layout(Object.assign({}, E.p, { bays: A.r.w, baysZ: A.r.d, tiers: 0 }));
    return isBlock(p) ? [{ id: "floors", k: "floors", pos: [(A.x0 + A.x1) / 2, Lw.top.peak + 0.5, (A.z0 + A.z1) / 2], dir: [0, 1, 0], per: p.floorH, sym: false, color: 0x4f9a5b, l: L2("Stockwerke", "Floors") }] : [];
  }
  const L = layout(E.p), T = L.T, top = L.top, n = T.length - 1, out = [];
  if (n > 0) out.push({ id: "floors", k: "t" + n + "F", pos: [top.cx, top.peak + 0.5, top.cz], dir: [0, 1, 0], per: p.floorH, sym: false, color: 0x4f9a5b, l: L2("Stockwerke Stufe " + n, "Floors setback " + n) });
  else if (isHall(p)) out.push({ id: "floors", k: "hallH", pos: [0, top.peak + 0.5, 0], dir: [0, 1, 0], per: 0.5, step: 0.5, sym: false, color: 0x4f9a5b, l: L2("Hallenhöhe", "Hall height") });
  else out.push({ id: "floors", k: "floors", pos: [0, top.peak + 0.5, 0], dir: [0, 1, 0], per: p.floorH, sym: false, color: 0x4f9a5b, l: L2("Stockwerke", "Floors") });
  T.forEach((t) => {
    const kx = t.i ? "t" + t.i + "X" : "bays", kz = t.i ? "t" + t.i + "Z" : "baysZ", lab = t.i ? " (" + t.i + ")" : "";
    out.push({ id: kx, k: kx, pos: [t.x1 + 0.6, t.y1, t.cz], dir: [1, 0, 0], per: L.bw, sym: true, color: t.i ? 0xd98a7f : 0xc0574a, l: L2("Achsen Breite" + lab, "Bays width" + lab) });
    out.push({ id: kz, k: kz, pos: [t.cx, t.y1, t.z1 + 0.6], dir: [0, 0, 1], per: L.bw, sym: true, color: t.i ? 0x86a5d6 : 0x4a74b8, l: L2("Achsen Tiefe" + lab, "Bays depth" + lab) });
    /* Versatz der Stufe: grüner Punkt (bei der obersten Stufe am Fuß des grünen Pfeils), auf der Ebene ziehen (seit v0.14) */
    if (t.i) out.push({ id: "off" + t.i, planar: true, kx: "t" + t.i + "OX", kz: "t" + t.i + "OZ", pos: [t.cx, t.top ? top.peak + 0.5 : t.y1 + 0.3, t.cz], per: L.bw, step: 0.5, color: 0x4f9a5b, l: L2("Versatz Stufe " + t.i, "Offset setback " + t.i) });
  });
  return out;
}

/* Beim Wechsel des Haustyps passende Größen setzen (seit v0.13) */
function onParam(k, p) {
  if (SCIFI.onParam(k, p)) return true;
  if (k === "form" && p.form === "grid" && !(p.cells && p.cells.length)) { p.cells = cellsOf(Object.assign({}, p, { form: "rect" })); return true; }   /* eigener Grundriss startet mit der aktuellen Form (seit v0.20) */
  if (k === "pipeD") { p.strokes = (p.strokes || []).map((s) => (s.k === "rohr" && s.d && (s.d[2] | 0) === p.pipeId ? Object.assign({}, s, { r: p.pipeD }) : s)); return false; }
  if (k !== "btype") return false;
  if (p.btype === "fabrik") Object.assign(p, { bayW: Math.max(p.bayW, 5), bays: Math.min(p.bays, 10), baysZ: Math.min(p.baysZ, 8), facade: "ziegel", hallRoof: "shed", hallBand: false, tiers: 0 });
  else if (p.btype === "halle") Object.assign(p, { bayW: Math.max(p.bayW, 6), bays: Math.min(p.bays, 10), baysZ: Math.min(p.baysZ, 8), facade: "metall", tiers: 0 });
  else if (p.bayW > 5) Object.assign(p, { bayW: 3.2, bays: 9, baysZ: 5 });
  return true;
}

registerEditor({
  id: "building", name: L2("Building Creator", "Building Creator"), version: "0.35", lod: true, heavy: true, tabBuild: true,
  desc: L2("Prozedurale Gebäude: Gegenwärtig und historisch (Stadthäuser, Fachwerk, Hochhäuser, Hallen, Fabriken) und Sci-Fi mit eigenen Styles und 11 Gebäudetypen. Eigener Grundriss per Raster. Größe per Pfeil ziehen, Fassaden, Fenster, Balkone, Tore, Dach, Regenrinnen.", "Procedural buildings: contemporary and historic (city blocks, half-timbered, high-rises, halls, factories) and sci-fi with its own styles and 11 building types. Drag arrows for size, facades, windows, balconies, doors, roofs, gutters."),
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 58V14h30v44zM40 58V26h14v32z" fill="currentColor"/><g fill="var(--c-card)"><rect x="16" y="20" width="6" height="7" rx="1"/><rect x="28" y="20" width="6" height="7" rx="1"/><rect x="16" y="33" width="6" height="7" rx="1"/><rect x="28" y="33" width="6" height="7" rx="1"/><rect x="21" y="46" width="8" height="12" rx="1"/><rect x="44" y="32" width="6" height="6" rx="1"/><rect x="44" y="44" width="6" height="6" rx="1"/></g></svg>',
  nav: SCIFI.nav, refit: SCIFI.refit, action: SCIFI.action, dragHandle: ziehe,
  /* Baukasten (seit v0.34): Bauteile anklicken, ziehen, hinzufügen */
  trueb: (p) => SF(p) && !!SCIFI.styleById(p.sfStyle).trueb,   /* Style wünscht sich trübes Licht in der Ansicht (seit v0.35) */
  css: WERK_CSS, werk: { create: createWerk, on: SCIFI.istBau, tab: "teile" },
  groups: [G.gen].concat(SCIFI.GROUPS, [G.size, G.tiers, G.hall, G.fac, G.fdet, G.win, G.balc, G.gf, G.tech, G.roof, G.rass, G.col, G.fab, G.pbr, G.pipe, G.ivy, G.brk, G.grid]), params: PARAMS, presets: PRESETS.map((q) => Object.assign({ show: (p) => !SF(p) }, q)).concat(SCIFI.PRESETS), keep: ["seed", "detail", "pipeId"].concat(PAINT_KEYS), build: build, handles: handles, onParam: onParam,
  /* Detail-Painter (seit v0.16): eigener Reiter mit Pinseln für Efeu und Brüche */
  tabs: [{ id: "param", l: L2("Parameter", "Parameters") }, { id: "teile", l: L2("🧩 Bauteile", "🧩 Parts"), nopre: true, show: SCIFI.istBau }, { id: "paint", l: L2("Detail-Painter", "Detail painter"), brush: true, show: (p) => !SF(p) }, { id: "grid", l: L2("Grundriss", "Floor plan"), brush: true, show: (p) => !SF(p) }],
  brushes: [{ id: "efeu", l: L2("🌿 Efeu", "🌿 Ivy"), clr: L2("Allen Efeu löschen", "Clear all ivy") }, { id: "bruch", l: L2("🧱 Bruch", "🧱 Break"), clr: L2("Alle Brüche löschen", "Clear all breaks") },
    { id: "rohr", l: L2("🔧 Rohr", "🔧 Pipe"), clr: L2("Alle Rohre löschen", "Clear all pipes"),
      hint: L2("Rohr: Punkte nacheinander auf die Fassade klicken. Das Rohr läuft im rechten Winkel (erst waagerecht, dann senkrecht), auch um Hausecken herum. Enden gehen in die Wand, tiefe Punkte in den Boden. Rechts ziehen dreht.", "Pipe: click points one after another on the facade. The pipe runs at right angles (first horizontal, then vertical), around building corners too. Ends go into the wall, low points into the ground. Right-drag orbits."),
      acts: [{ id: "pipeNew", l: L2("＋ Neues Rohr beginnen", "＋ Start a new pipe") }, { id: "pipeUndo", l: L2("Letzten Punkt entfernen", "Remove last point") }] }, { id: "weg", l: L2("Radierer", "Eraser") },
    /* Grundriss (seit v0.20): Zellen auf dem Boden-Raster markieren */
    { id: "zelle", tab: "grid", ground: true, l: L2("▦ Zellen markieren", "▦ Mark cells"), hint: L2("Links auf das Raster am Boden malen: jede Zelle ist eine Achse breit und tief. Das Gebäude wächst in der Form der markierten Zellen (mehrere Flügel mit eigenen Dächern). Der Pfeil zeigt nach vorne (Eingang, Läden). Rechts ziehen dreht.", "Paint on the ground grid with the left button: every cell is one bay wide and deep. The building grows in the shape of the marked cells (several wings with their own roofs). The arrow points to the front (entrance, shops). Right-drag orbits."),
      acts: [{ id: "cellsRect", l: L2("Aus Achsen/Seed-Form neu anlegen", "Recreate from bays/seed shape") }, { id: "cellsClear", l: L2("Raster leeren (zurück zum Rechteck)", "Clear grid (back to rectangle)") }] },
    { id: "zweg", tab: "grid", ground: true, l: L2("Zellen löschen", "Erase cells"), hint: L2("Links über markierte Zellen ziehen löscht sie. Ein Loch in der Mitte ergibt einen Innenhof. Rechts ziehen dreht.", "Drag over marked cells with the left button to erase them. A hole in the middle makes a courtyard. Right-drag orbits.") }],
  brushHint: L2("Links auf die Fassade malen · rechts ziehen dreht · Rad zoomt. Efeu wächst von unten in die gemalte Fläche, Brüche nehmen ganze Steine heraus.", "Paint on the facade with the left button · right-drag orbits · wheel zooms. Ivy grows up into the painted area, breaks remove whole bricks."),
  dab: dab, brushRadius: (p, meta, tool) => (tool === "zelle" || tool === "zweg" ? p.bayW * Math.round(p.gridBrush) * 0.5 : tool === "rohr" ? Math.max(0.12, p.pipeD * 0.6) : p.paintR),
  /* Knöpfe im Pinsel-Kasten (seit v0.17): neues Rohr, letzten Punkt weg */
  brushAct: (id, p) => {
    if (id === "cellsRect") { p.cells = cellsOf(Object.assign({}, p, { form: "rect" })); p.form = "grid"; return true; }
    if (id === "cellsClear") { p.cells = []; p.form = "rect"; return true; }
    const rs = (p.strokes || []).filter((s) => s.k === "rohr");
    if (id === "pipeNew") { const used = rs.map((s) => s.d[2] | 0); p.pipeId = rs.length ? Math.max(...used) + 1 : 0; return true; }
    if (id === "pipeUndo") {
      let i = -1; (p.strokes || []).forEach((s, j) => { if (s.k === "rohr") i = j; }); if (i < 0) return false;
      p.strokes = p.strokes.slice(0, i).concat(p.strokes.slice(i + 1)); return true;
    }
    return false;
  },
  /* Zusatz-Export: Blender-Skript für das prozedurale Ziegel-Material (seit v0.15) */
  extras: [{ id: "blend", l: L2("Blender-Material (.py)", "Blender material (.py)"), show: (p) => !SF(p) && procOn(p), make: (p, parts, base) => {
    const list = parts.filter((q) => q.proc).map((q) => ({ name: q.name, P: q.proc }));
    return list.length ? { name: base + "_Ziegel_Blender.py", data: blenderScript(list, base), mime: "text/x-python" } : null;
  } }],
  paletteOf: (p) => (SF(p) ? SCIFI.palette(p) : null),
  palette: [{ k: "floors", type: "int", l: L2("Stockwerke ±", "Floors ±"), def: 2, max: 12 }, { k: "bays", type: "int", l: L2("Achsen Breite ±", "Bays width ±"), def: 1, max: 6 }, { k: "baysZ", type: "int", l: L2("Achsen Tiefe ±", "Bays depth ±"), def: 1, max: 4 }, { k: "hallH", type: "pct", l: L2("Hallenhöhe ±", "Hall height ±"), def: 10, max: 40 }]
});
