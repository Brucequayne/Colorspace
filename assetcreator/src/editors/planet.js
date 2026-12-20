// ===== editors/planet.js · Planet Creator (seit v0.23) =====
// Planeten, Monde und Sterne aus Ebenen (von Nordpol bis Südpol), je Ebene bis zu 3 Modifier (Rauschen, Voronoi, Wellen, Ziegel …),
// Farbverlauf (Color Ramp), Wasserstand, Wolken, Atmosphäre, Korona und bis zu 6 Ringe. Export als GLB mit einstellbarem Detailgrad.
// Die Ebenen-Ansicht (planet/layers.js) steht neben der 3D-Ansicht, den Bau übernimmt planet/gen.js.
import { L2, registerEditor, clamp, hex2lin } from "ac/core.js";
import { createLayers } from "ac/planet/layers.js";
import { generate, DETAIL_N, MAXL, MAXR } from "ac/planet/gen.js";

const G = {
  base: { id: "base", tab: "planet", l: L2("Größe, Detail und Form", "Size, detail and shape") },
  mat: { id: "mat", tab: "planet", l: L2("Material", "Material") },
  lay: { id: "lay", tab: "layers", l: L2("Ebene (Pol zu Pol)", "Layer (pole to pole)") },
  pat: { id: "pat", tab: "layers", l: L2("Muster der Ebene", "Layer pattern") },
  m0: { id: "m0", tab: "layers", l: L2("Modifier 1 (Grundform)", "Modifier 1 (base shape)") },
  m1: { id: "m1", tab: "layers", l: L2("Modifier 2", "Modifier 2") },
  m2: { id: "m2", tab: "layers", l: L2("Modifier 3", "Modifier 3"), closed: true },
  ramp: { id: "ramp", tab: "layers", l: L2("Farbverlauf (Color Ramp)", "Colour ramp") },
  sea: { id: "sea", tab: "layers", l: L2("Wasser", "Water") },
  pole: { id: "pole", tab: "shell", l: L2("Polkappen", "Polar caps") },
  atm: { id: "atm", tab: "shell", l: L2("Atmosphäre", "Atmosphere") },
  cloud: { id: "cloud", tab: "shell", l: L2("Wolken", "Clouds") },
  corona: { id: "corona", tab: "shell", l: L2("Korona (Stern)", "Corona (star)") },
  rings: { id: "rings", tab: "rings", l: L2("Ringe", "Rings") }
};
for (let i = 0; i < MAXR; i++) G["rg" + i] = { id: "rg" + i, tab: "rings", l: L2("Ring " + (i + 1), "Ring " + (i + 1)), closed: i > 0 };

const R = (k, g, de, en, min, max, step, def, u, show) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "", show: show });
const S = (k, g, de, en, def, opts, show) => ({ k: k, g: g, type: "select", l: L2(de, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })), show: show });
const B = (k, g, de, en, def, show) => ({ k: k, g: g, type: "bool", l: L2(de, en), def: def, show: show });
const C = (k, g, de, en, def, show) => ({ k: k, g: g, type: "color", l: L2(de, en), def: def, show: show });
const A = (k, g, de, en) => ({ k: k, g: g, type: "action", l: L2(de, en), def: null });

/* ---------- Modifier-Typen (wie die Texturen in Blender) ---------- */
const MTYPES = [
  ["none", "Aus", "Off"], ["noise", "Noise Texture (Rauschen, fraktal)", "Noise texture (fractal)"], ["ridged", "Fraktal-Gebirge (Grate)", "Fractal mountains (ridges)"], ["billow", "Wolkiges Rauschen (Billow)", "Billowy noise"],
  ["vcell", "Voronoi: Zellen (Felder)", "Voronoi: cells (fields)"], ["vdist", "Voronoi: Hügel (Abstand)", "Voronoi: bumps (distance)"], ["vedge", "Voronoi: Kanten (Risse)", "Voronoi: edges (cracks)"], ["crater", "Voronoi: Krater", "Voronoi: craters"],
  ["waveY", "Wave Texture: Bänder Nord–Süd", "Wave texture: bands north–south"], ["waveX", "Wave Texture: Bänder X", "Wave texture: bands X"], ["waveZ", "Wave Texture: Bänder Z", "Wave texture: bands Z"], ["waveD", "Wave Texture: diagonal", "Wave texture: diagonal"],
  ["brick", "Brick Texture (Platten)", "Brick texture (plates)"], ["pole", "Polverlauf", "Pole gradient"], ["warp", "Distortion (verzerrt die folgenden Modifier)", "Distortion (warps the following modifiers)"]
];
const MBLEND = [["mix", "Mischen / Ersetzen", "Mix / replace"], ["add", "Addieren", "Add"], ["sub", "Subtrahieren", "Subtract"], ["mul", "Multiplizieren", "Multiply"], ["max", "Maximum", "Maximum"], ["min", "Minimum", "Minimum"]];
const RAMPS = [["linear", "Linear", "Linear"], ["ease", "Weich (Ease)", "Smooth (ease)"], ["const", "Stufen (Constant)", "Steps (constant)"]];

/* ---------- Vorlagen für Ebenen ---------- */
/* Modifier: [Typ, Mischen, Stärke %, Größe, Verzerrung, Oktaven] */
const N0 = ["none", "mix", 100, 1, 0, 3];
const KINDS = {
  earth: { l: ["Erde (Kontinente und Meer)", "Earth (continents and sea)"], sea: 50, con: 1.6, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#e0d39a"], [10, "#7ea84c"], [36, "#3f7a38"], [70, "#7d6f5c"], [93, "#f4f6f8"]], m: [["noise", "mix", 100, 1.05, 28, 6], ["ridged", "add", 14, 3.2, 12, 5], ["noise", "add", 8, 9, 0, 3]] },
  ocean: { l: ["Wasserwelt (Inseln)", "Water world (islands)"], sea: 74, con: 1.3, bias: 0, scale: 1, ramp: "linear", deep: "#06204a", shal: "#2aa0c8", st: [[0, "#f0e2a8"], [12, "#79b655"], [40, "#2f7d3c"], [70, "#6e665a"], [92, "#eef2f4"]], m: [["noise", "mix", 100, 1.5, 28, 6], ["ridged", "add", 16, 4, 12, 5], N0] },
  desert: { l: ["Wüste (Dünen)", "Desert (dunes)"], sea: 0, con: 1.9, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#a9743c"], [30, "#d6a867"], [60, "#e4c185"], [85, "#c0884f"], [100, "#8d5d36"]], m: [["noise", "mix", 100, 1.2, 30, 6], ["waveD", "add", 34, 11, 45, 3], ["ridged", "add", 18, 3.5, 12, 4]] },
  mars: { l: ["Rotes Gestein mit Kratern", "Red rock with craters"], sea: 0, con: 1.25, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#4a2418"], [30, "#8e4a2b"], [60, "#b5693a"], [85, "#d89a6a"], [100, "#e8c9a6"]], m: [["noise", "mix", 100, 2.4, 20, 6], ["crater", "add", 55, 4, 0, 3], ["ridged", "add", 18, 6, 10, 4]] },
  moon: { l: ["Mond (Krater)", "Moon (craters)"], sea: 0, con: 1.15, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#3b3b3d"], [35, "#6f6f72"], [65, "#a2a2a4"], [90, "#cfcfcf"], [100, "#efefef"]], m: [["noise", "mix", 100, 2.8, 15, 6], ["crater", "add", 120, 3.2, 0, 4], ["crater", "add", 70, 9, 0, 3]] },
  rock: { l: ["Fels und Gestein", "Rock and stone"], sea: 0, con: 1.0, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#4a443c"], [35, "#7a7064"], [65, "#9a8f80"], [85, "#bdb2a1"], [100, "#dcd2c0"]], m: [["ridged", "mix", 100, 1.6, 15, 7], ["noise", "add", 20, 7, 0, 4], ["crater", "add", 35, 4.5, 0, 2]] },
  ice: { l: ["Eiswelt (Risse)", "Ice world (cracks)"], sea: 0, con: 1.9, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#6fa3cf"], [30, "#b6d7ee"], [60, "#e6f3fb"], [85, "#cfe6f5"], [100, "#ffffff"]], m: [["noise", "mix", 100, 1.8, 20, 6], ["vedge", "add", 70, 2.4, 18, 2], ["ridged", "add", 24, 4, 0, 4]] },
  polar: { l: ["Eis und Schnee (Polgebiet)", "Ice and snow (polar region)"], sea: 0, con: 1.1, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#c3d3df"], [40, "#e4eef5"], [70, "#f8fbfd"], [90, "#ffffff"], [100, "#ffffff"]], m: [["noise", "mix", 100, 2.5, 25, 6], ["ridged", "add", 18, 4, 0, 4], N0] },
  lava: { l: ["Lava (glühende Risse)", "Lava (glowing cracks)"], sea: 0, con: 1.4, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#120706"], [30, "#3a0e08"], [50, "#a3200a"], [75, "#ff6a10"], [100, "#ffd24a"]], m: [["noise", "mix", 100, 2, 30, 6], ["vedge", "max", 80, 3.2, 30, 2], ["ridged", "add", 20, 6, 0, 4]] },
  gas: { l: ["Gasriese (Bänder, Jupiter)", "Gas giant (bands, Jupiter)"], sea: 0, con: 1.25, bias: 0, scale: 1, ramp: "ease", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#6d4a31"], [25, "#b48a5c"], [50, "#e3c9a0"], [75, "#c98f5a"], [100, "#8a5a3a"]], m: [["warp", "mix", 16, 1.1, 0, 3], ["waveY", "mix", 100, 8, 16, 3], ["billow", "add", 12, 4, 0, 4]] },
  icegas: { l: ["Eisriese (Neptun)", "Ice giant (Neptune)"], sea: 0, con: 1.1, bias: 0, scale: 1, ramp: "ease", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#14306e"], [35, "#2a5db8"], [65, "#4f8fe0"], [85, "#8cc0f2"], [100, "#d6ecff"]], m: [["warp", "mix", 14, 1, 0, 3], ["waveY", "mix", 100, 6, 14, 3], ["noise", "add", 12, 3, 0, 4]] },
  star: { l: ["Stern (Sonne)", "Star (Sun)"], sea: 0, con: 1.2, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#a8260a"], [30, "#e8590c"], [55, "#ffa31a"], [80, "#ffd966"], [100, "#fffbe0"]], m: [["billow", "mix", 100, 4, 40, 6], ["vdist", "add", 40, 7, 20, 2], ["noise", "add", 25, 14, 0, 4]] },
  bluestar: { l: ["Stern (blau, heiß)", "Star (blue, hot)"], sea: 0, con: 1.2, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#1d3d8f"], [30, "#3d7dff"], [60, "#8ec1ff"], [85, "#d6ecff"], [100, "#ffffff"]], m: [["billow", "mix", 100, 4, 40, 6], ["vdist", "add", 40, 7, 20, 2], ["noise", "add", 25, 14, 0, 4]] },
  alien: { l: ["Alien (Dschungel in Lila)", "Alien (purple jungle)"], sea: 38, con: 1.3, bias: 0, scale: 1, ramp: "linear", deep: "#0a1f45", shal: "#33c4b8", st: [[0, "#e8d27a"], [12, "#5ad06b"], [40, "#1e8f5a"], [70, "#7a3fb0"], [100, "#f2a6ff"]], m: [["noise", "mix", 100, 2.1, 40, 7], ["vdist", "add", 22, 6, 30, 2], N0] },
  tech: { l: ["Kachelplanet (Platten)", "Tile planet (plates)"], sea: 0, con: 1.1, bias: 0, scale: 1, ramp: "linear", deep: "#08254d", shal: "#2d7fb0", st: [[0, "#1b2430"], [30, "#34465c"], [60, "#5f7a96"], [85, "#9bb4cc"], [100, "#e9f4ff"]], m: [["brick", "mix", 100, 18, 25, 1], ["noise", "add", 15, 6, 0, 3], N0] }
};
const KIND_OPTS = Object.keys(KINDS).map((k) => [k, KINDS[k].l[0], KINDS[k].l[1]]);

/* ---------- Felder einer Ebene: l0_w … l7_w (gespeichert) und cur_w … (Anzeige der gewählten Ebene) ---------- */
const LF = [
  ["w", "lay", "range", "Dicke (Anteil von Pol zu Pol)", "Thickness (share from pole to pole)", { min: 0.5, max: 100, step: 0.5, def: 34, u: "%" }],
  ["kind", "lay", "select", "Vorlage (lädt Modifier und Farben)", "Preset (loads modifiers and colours)", { def: "earth", opts: KIND_OPTS }],
  ["wob", "lay", "range", "Grenze nach oben: wellig", "Upper border: wavy", { min: 0, max: 40, step: 0.5, def: 0, u: "%", show: (p) => p.sel > 1 }],
  ["wf", "lay", "range", "Grenze nach oben: Wellenzahl", "Upper border: wave count", { min: 0.5, max: 14, step: 0.1, def: 3, show: (p) => p.sel > 1 && p.cur_wob > 0 }],
  ["soft", "lay", "range", "Grenze nach oben: weicher Übergang", "Upper border: soft transition", { min: 0, max: 40, step: 0.5, def: 3, u: "%", show: (p) => p.sel > 1 }],
  ["scale", "pat", "range", "Größe der Muster", "Pattern size", { min: 0.2, max: 8, step: 0.05, def: 1 }],
  ["off", "pat", "range", "Muster verschieben (Variante)", "Shift pattern (variant)", { min: 0, max: 99, step: 1, def: 0 }],
  ["con", "ramp", "range", "Kontrast der Höhenkarte", "Height map contrast", { min: 0.2, max: 4, step: 0.05, def: 1.3 }],
  ["bias", "ramp", "range", "Höhenkarte heller / dunkler", "Height map brighter / darker", { min: -50, max: 50, step: 1, def: 0, u: "%" }],
  ["ramp", "ramp", "select", "Übergang zwischen den Farben", "Blend between the colours", { def: "linear", opts: RAMPS }],
  ["sea", "sea", "range", "Wasserstand (0 = kein Wasser)", "Water level (0 = no water)", { min: 0, max: 95, step: 1, def: 0, u: "%" }],
  ["deep", "sea", "color", "Wasser: tief", "Water: deep", { def: "#08254d", show: (p) => p.cur_sea > 0 }],
  ["shal", "sea", "color", "Wasser: flach (Küste)", "Water: shallow (coast)", { def: "#2d7fb0", show: (p) => p.cur_sea > 0 }]
];
for (let k = 0; k < 5; k++) { LF.push(["p" + k, "ramp", "range", "Farbe " + (k + 1) + ": Position", "Colour " + (k + 1) + ": position", { min: 0, max: 100, step: 1, def: k * 25, u: "%" }]); LF.push(["c" + k, "ramp", "color", "Farbe " + (k + 1), "Colour " + (k + 1), { def: ["#2d4a3a", "#4b7a4a", "#8aa05a", "#c9b57a", "#f0e9d0"][k] }]); }
for (let j = 0; j < 3; j++) {
  const g = "m" + j, on = (p) => p["cur_m" + j + "t"] !== "none", pre = "m" + j;
  LF.push([pre + "t", g, "select", "Typ", "Type", { def: "none", opts: MTYPES }]);
  LF.push([pre + "b", g, "select", "Verrechnen mit dem Bisherigen", "Combine with the result so far", { def: "mix", opts: MBLEND, show: on }]);
  LF.push([pre + "a", g, "range", "Stärke", "Strength", { min: 0, max: 150, step: 1, def: 100, u: "%", show: on }]);
  LF.push([pre + "s", g, "range", "Größe (Frequenz; bei Ziegel: Reihen)", "Size (frequency; for brick: rows)", { min: 0.2, max: 64, step: 0.1, def: 2, show: on }]);
  LF.push([pre + "d", g, "range", "Verzerrung (bei Ziegel: Fugenbreite)", "Distortion (for brick: mortar width)", { min: 0, max: 100, step: 1, def: 0, u: "%", show: on }]);
  LF.push([pre + "o", g, "range", "Detail (Oktaven / Wiederholungen)", "Detail (octaves / repeats)", { min: 1, max: 10, step: 1, def: 5, show: on }]);
}
const LKEYS = LF.map((f) => f[0]);

/* Werte einer Vorlage als {l0_…} und {cur_…} bereitstellen */
function kindVals(kind) {
  const K = KINDS[kind], v = { kind: kind, scale: K.scale, con: K.con, bias: K.bias, ramp: K.ramp, sea: K.sea, deep: K.deep, shal: K.shal };
  K.st.forEach((q, i) => { v["p" + i] = q[0]; v["c" + i] = q[1]; });
  K.m.forEach((m, j) => { v["m" + j + "t"] = m[0]; v["m" + j + "b"] = m[1]; v["m" + j + "a"] = m[2]; v["m" + j + "s"] = m[3]; v["m" + j + "d"] = m[4]; v["m" + j + "o"] = m[5]; });
  return v;
}
const LAYER_DEF = { w: 34, wob: 0, wf: 3, soft: 3, off: 0 };
function setLayer(p, i, vals) { LKEYS.forEach((k) => { if (vals[k] !== undefined) p["l" + i + "_" + k] = vals[k]; }); }
function getLayer(p, i) { const o = {}; LKEYS.forEach((k) => { o[k] = p["l" + i + "_" + k]; }); return o; }
function toCur(p) { const i = clamp(p.sel, 1, p.nl) - 1; LKEYS.forEach((k) => { p["cur_" + k] = p["l" + i + "_" + k]; }); }

/* Alle Parameter */
const PARAMS = [];
const P_ = (d) => PARAMS.push(d);
P_(R("radius", "base", "Radius", "Radius", 0.1, 100, 0.1, 1, "m"));
P_(R("detail", "base", "Detailgrad (1 = grob … 10 = sehr fein)", "Detail level (1 = coarse … 10 = very fine)", 1, 10, 1, 7));
P_(B("flat", "base", "Low-Poly-Look (Dreiecke einzeln gefärbt, höchstens 46 000)", "Low-poly look (each triangle one colour, at most 46,000)", false));
{ P_({ k: "seed", g: "base", type: "seed", l: L2("Startwert (Seed)", "Seed"), def: 7 }); }
P_(R("relief", "base", "Relief: Berge verformen die Kugel", "Relief: mountains reshape the sphere", 0, 15, 0.1, 2.5, "%"));
P_(R("bump", "base", "Schein-Relief (nur Schattierung)", "Bump (shading only)", 0, 100, 1, 28, "%"));
P_(R("tilt", "base", "Achsneigung des Planeten", "Axial tilt of the planet", 0, 90, 1, 0, "°"));
P_(R("rough", "mat", "Land: Rauheit", "Land: roughness", 0.04, 1, 0.01, 0.85));
P_(R("metal", "mat", "Land: Metallic", "Land: metallic", 0, 1, 0.01, 0));
P_(R("wrough", "mat", "Wasser: Rauheit", "Water: roughness", 0.02, 1, 0.01, 0.07));
P_(R("wmetal", "mat", "Wasser: Metallic", "Water: metallic", 0, 1, 0.01, 0.05));
P_(B("unlit", "mat", "Selbstleuchtend (Stern: ohne Schatten, reine Farbe)", "Self-lit (star: no shading, pure colour)", false));
/* Ebenen */
P_(R("nl", "lay", "Anzahl Ebenen (Pol zu Pol)", "Number of layers (pole to pole)", 1, MAXL, 1, 3));
P_(R("sel", "lay", "Gewählte Ebene (1 = Nordpol)", "Selected layer (1 = north pole)", 1, MAXL, 1, 1));
/* Reihenfolge in der Anzeige: Schalter der Ebene zuerst, dann die Felder der Ebene */
for (let i = 0; i < MAXL; i++) LF.forEach((f) => {
  const o = f[5], base = { k: "l" + i + "_" + f[0], g: "none", type: f[2], def: o.def };
  if (f[2] === "range") { base.min = o.min; base.max = o.max; base.step = o.step; }
  if (f[2] === "select") base.opts = o.opts.map((q) => ({ v: q[0], l: L2(q[1], q[2]) }));
  base.l = L2(f[3], f[4]);
  if (f[0] in LAYER_DEF) base.def = LAYER_DEF[f[0]];
  if (i > 0 && f[0] === "w") base.def = 33; if (f[0] === "kind") base.def = "earth";
  PARAMS.push(base);
});
LF.forEach((f) => {
  const o = f[5], d = { k: "cur_" + f[0], g: f[1], type: f[2], l: L2(f[3], f[4]), def: o.def, u: o.u || "", show: o.show };
  if (f[2] === "range") { d.min = o.min; d.max = o.max; d.step = o.step; }
  if (f[2] === "select") d.opts = o.opts.map((q) => ({ v: q[0], l: L2(q[1], q[2]) }));
  if (f[0] in LAYER_DEF) d.def = LAYER_DEF[f[0]];
  PARAMS.push(d);
});
P_(A("addLayer", "lay", "＋ Ebene hinzufügen (teilt die gewählte)", "＋ Add layer (splits the selected one)"));
P_(A("dupLayer", "lay", "⧉ Ebene kopieren", "⧉ Copy layer"));
P_(A("delLayer", "lay", "✕ Ebene löschen", "✕ Delete layer"));
P_(A("layerUp", "lay", "▲ Ebene nach Norden", "▲ Move layer north"));
P_(A("layerDown", "lay", "▼ Ebene nach Süden", "▼ Move layer south"));
P_(A("layerHue", "lay", "🎲 Farben der Ebene würfeln", "🎲 Randomise layer colours"));
/* Polkappen, Atmosphäre, Wolken, Korona */
P_(R("pole", "pole", "Größe der Kappen (0 = keine)", "Cap size (0 = none)", 0, 100, 1, 0, "%"));
P_(C("poleC", "pole", "Farbe der Kappen", "Cap colour", "#f3f7fa", (p) => p.pole > 0));
P_(R("poleN", "pole", "Rand: unregelmäßig", "Edge: irregular", 0, 100, 1, 55, "%", (p) => p.pole > 0));
P_(R("atm", "atm", "Atmosphäre: Deckkraft (0 = keine)", "Atmosphere: opacity (0 = none)", 0, 95, 1, 18, "%", (p) => !p.unlit));
P_(R("atmH", "atm", "Atmosphäre: Dicke", "Atmosphere: thickness", 0.5, 20, 0.1, 3.5, "%", (p) => !p.unlit && p.atm > 0));
P_(C("atmC", "atm", "Atmosphäre: Farbe", "Atmosphere: colour", "#6fa8ff", (p) => !p.unlit && p.atm > 0));
P_(R("cloud", "cloud", "Wolken: Menge (0 = keine)", "Clouds: coverage (0 = none)", 0, 100, 1, 42, "%"));
P_(R("cloudA", "cloud", "Wolken: Deckkraft", "Clouds: opacity", 5, 100, 1, 88, "%", (p) => p.cloud > 0));
P_(R("cloudScale", "cloud", "Wolken: Größe der Muster", "Clouds: pattern size", 0.5, 10, 0.1, 2.6, "", (p) => p.cloud > 0));
P_(R("cloudDet", "cloud", "Wolken: Detail", "Clouds: detail", 1, 8, 1, 5, "", (p) => p.cloud > 0));
P_(R("cloudSoft", "cloud", "Wolken: weiche Ränder", "Clouds: soft edges", 0, 100, 1, 55, "%", (p) => p.cloud > 0));
P_(R("cloudSwirl", "cloud", "Wolken: Wirbel", "Clouds: swirl", 0, 100, 1, 35, "%", (p) => p.cloud > 0));
P_(R("cloudH", "cloud", "Wolken: Höhe über der Oberfläche", "Clouds: height above surface", 0.3, 8, 0.1, 1.2, "%", (p) => p.cloud > 0));
P_(C("cloudC", "cloud", "Wolken: Farbe", "Clouds: colour", "#ffffff", (p) => p.cloud > 0));
P_(R("corona", "corona", "Korona: Stärke (0 = keine)", "Corona: strength (0 = none)", 0, 100, 1, 60, "%", (p) => p.unlit));
P_(R("coronaS", "corona", "Korona: Größe", "Corona: size", 0, 100, 1, 50, "%", (p) => p.unlit && p.corona > 0));
P_(C("coronaC", "corona", "Korona: Farbe", "Corona: colour", "#ffb347", (p) => p.unlit && p.corona > 0));
/* Ringe */
P_(R("nr", "rings", "Anzahl Ringe", "Number of rings", 0, MAXR, 1, 0));
const RING_DEF = [[1.35, 1.95, "#cdb892", "#8a7556"], [2.05, 2.35, "#b9a584", "#7d6a4f"], [1.2, 1.3, "#d9d2c4", "#9a9283"], [2.5, 3.1, "#a9b8c6", "#6d7f90"], [3.2, 3.4, "#c9c2b4", "#8b8577"], [1.6, 2.7, "#c8a27a", "#7b5a3a"]];
for (let i = 0; i < MAXR; i++) {
  const g = "rg" + i, pre = "r" + i + "_", sh = (p) => p.nr > i, d = RING_DEF[i];
  P_(S(pre + "axis", g, "Achse (Normale des Rings)", "Axis (normal of the ring)", ["y", "x", "z", "y", "x", "z"][i], [["y", "Y (Ring liegt wie ein Äquator)", "Y (ring lies like an equator)"], ["x", "X (Ring steht um die X-Achse)", "X (ring around the X axis)"], ["z", "Z (Ring steht um die Z-Achse)", "Z (ring around the Z axis)"]], sh));
  P_(R(pre + "tilt", g, "Neigung", "Tilt", 0, 90, 1, [0, 18, 0, 30, 60, 10][i], "°", sh));
  P_(R(pre + "turn", g, "Drehung der Neigung", "Rotation of the tilt", 0, 360, 1, [0, 40, 0, 120, 250, 300][i], "°", sh));
  P_(R(pre + "in", g, "Innenradius (Planetenradius = 1)", "Inner radius (planet radius = 1)", 1.02, 8, 0.01, d[0], "×", sh));
  P_(R(pre + "out", g, "Außenradius", "Outer radius", 1.05, 10, 0.01, d[1], "×", sh));
  P_(C(pre + "c1", g, "Farbe innen/hell", "Colour light", d[2], sh)); P_(C(pre + "c2", g, "Farbe dunkel", "Colour dark", d[3], sh));
  P_(R(pre + "bands", g, "Bänder (Feinheit)", "Bands (fineness)", 1, 80, 1, [18, 10, 30, 14, 22, 12][i], "", sh));
  P_(R(pre + "con", g, "Bänder: Kontrast", "Bands: contrast", 0.1, 3, 0.05, 1.2, "", sh));
  P_(R(pre + "gaps", g, "Lücken (z. B. Cassini)", "Gaps (e.g. Cassini)", 0, 12, 1, [2, 1, 0, 2, 1, 0][i], "", sh));
  P_(R(pre + "gapw", g, "Lücken: Breite", "Gaps: width", 5, 100, 1, 45, "%", (p) => p.nr > i && p[pre + "gaps"] > 0));
  P_(R(pre + "op", g, "Deckkraft (leicht durchsichtig)", "Opacity (slightly transparent)", 5, 100, 1, [62, 55, 40, 50, 45, 58][i], "%", sh));
  P_(R(pre + "fade", g, "Ränder weich ausblenden", "Soft fade at the edges", 0, 100, 1, 14, "%", sh));
  P_(R(pre + "rough", g, "Rauheit", "Roughness", 0.04, 1, 0.01, 0.9, "", sh));
}

/* ---------- Vorlagen für ganze Planeten ---------- */
const LAYER_ORDER = ["w", "wob", "wf", "soft", "off"];
function lay(kind, o) { return { kind: kind, o: o || {} }; }
function makePreset(spec) {
  const v = Object.assign({}, spec.v || {});
  v.nl = spec.layers.length; v.sel = 1;
  spec.layers.forEach((L, i) => {
    const kv = kindVals(L.kind), o = L.o;
    Object.keys(o).forEach((k) => { kv[k] = o[k]; });
    LAYER_ORDER.forEach((k) => { if (kv[k] === undefined) kv[k] = LAYER_DEF[k]; });
    LKEYS.forEach((k) => { v["l" + i + "_" + k] = kv[k] !== undefined ? kv[k] : undefined; });
  });
  /* Reste: unbenutzte Ebenen bekommen die Werte „Fels“ */
  for (let i = spec.layers.length; i < MAXL; i++) { const kv = kindVals("rock"); LAYER_ORDER.forEach((k) => { kv[k] = LAYER_DEF[k]; }); LKEYS.forEach((k) => { v["l" + i + "_" + k] = kv[k]; }); }
  LKEYS.forEach((k) => { v["cur_" + k] = v["l0_" + k]; });
  if (spec.rings) { v.nr = spec.rings.length; spec.rings.forEach((r, i) => { Object.keys(r).forEach((k) => { v["r" + i + "_" + k] = r[k]; }); }); } else v.nr = 0;
  return v;
}
const NONE = { cloud: 0, atm: 0, pole: 0, unlit: false, corona: 0, flat: false, relief: 2.5, bump: 28, tilt: 0, rough: 0.85, metal: 0, wrough: 0.07, wmetal: 0.05 };
const SPECS = [
  { id: "earth", l: ["Erde", "Earth"], layers: [lay("polar", { w: 9, wob: 0 }), lay("earth", { w: 82, wob: 7, wf: 3.2, soft: 3, off: 1 }), lay("polar", { w: 9, wob: 7, wf: 2.6, soft: 3, off: 5 })], v: Object.assign({}, NONE, { cloud: 45, atm: 20, atmC: "#6fa8ff", atmH: 3.5, tilt: 0, seed: 7 }) },
  { id: "desert", l: ["Wüstenplanet", "Desert planet"], layers: [lay("desert", { w: 100 })], v: Object.assign({}, NONE, { atm: 14, atmC: "#f0b27a", atmH: 3, relief: 1.8, bump: 22, seed: 11 }) },
  { id: "mars", l: ["Mars-artig", "Mars-like"], layers: [lay("mars", { w: 100 })], v: Object.assign({}, NONE, { atm: 10, atmC: "#e8a07a", atmH: 2.5, pole: 22, poleC: "#f4efe9", poleN: 60, relief: 2, bump: 24, seed: 23 }) },
  { id: "moon", l: ["Mond", "Moon"], layers: [lay("moon", { w: 100 })], v: Object.assign({}, NONE, { relief: 2.2, bump: 40, seed: 5 }) },
  { id: "ice", l: ["Eiswelt", "Ice world"], layers: [lay("ice", { w: 100 })], v: Object.assign({}, NONE, { atm: 12, atmC: "#bfe3ff", atmH: 3, relief: 1.2, bump: 20, seed: 31 }) },
  { id: "lava", l: ["Lavawelt", "Lava world"], layers: [lay("lava", { w: 100 })], v: Object.assign({}, NONE, { atm: 22, atmC: "#ff7a3a", atmH: 3, relief: 2.5, bump: 20, rough: 0.7, seed: 19 }) },
  { id: "water", l: ["Wasserwelt", "Water world"], layers: [lay("ocean", { w: 100 })], v: Object.assign({}, NONE, { cloud: 55, atm: 22, atmC: "#7ab8ff", atmH: 3.5, seed: 41 }) },
  { id: "alien", l: ["Alien-Dschungel", "Alien jungle"], layers: [lay("polar", { w: 8 }), lay("alien", { w: 84, wob: 6, wf: 3, soft: 3 }), lay("polar", { w: 8, wob: 6, wf: 3, soft: 3, off: 3 })], v: Object.assign({}, NONE, { cloud: 30, cloudC: "#f5d9ff", atm: 24, atmC: "#c58aff", atmH: 4, seed: 13 }) },
  { id: "jupiter", l: ["Gasriese (Jupiter)", "Gas giant (Jupiter)"], layers: [lay("gas", { w: 14, off: 0 }), lay("gas", { w: 22, wob: 4, wf: 2.4, soft: 6, off: 7, c0: "#7a5638", c1: "#c59a6a", c2: "#f0dcb9", c3: "#d6a06c", c4: "#9a6844" }), lay("gas", { w: 28, wob: 5, wf: 2.1, soft: 6, off: 14, c0: "#8c5a3a", c1: "#d9a470", c2: "#f7e6c6", c3: "#d9965f", c4: "#a2603a" }), lay("gas", { w: 22, wob: 4, wf: 2.7, soft: 6, off: 21, c0: "#7a5638", c1: "#c59a6a", c2: "#f0dcb9", c3: "#d6a06c", c4: "#9a6844" }), lay("gas", { w: 14, wob: 3, wf: 2.2, soft: 6, off: 28, c0: "#6d5a4a", c1: "#a58f78", c2: "#d9cbb4", c3: "#b4987c", c4: "#7f6a56" })], v: Object.assign({}, NONE, { relief: 0, bump: 0, atm: 10, atmC: "#f0d9b0", atmH: 2.5, rough: 0.9, seed: 3 }) },
  { id: "saturn", l: ["Ringplanet (Saturn)", "Ringed planet (Saturn)"], layers: [lay("gas", { w: 20, c0: "#8a7a5a", c1: "#c9b68a", c2: "#efe2bf", c3: "#cdb88a", c4: "#9a8660", m0a: 6, m1s: 8 }), lay("gas", { w: 60, wob: 3, wf: 2.5, soft: 8, off: 9, c0: "#9a8660", c1: "#d9c79a", c2: "#f7ecca", c3: "#dcc894", c4: "#a8946a", m0a: 6, m1s: 7 }), lay("gas", { w: 20, wob: 3, wf: 2.5, soft: 8, off: 17, c0: "#8a7a5a", c1: "#c9b68a", c2: "#efe2bf", c3: "#cdb88a", c4: "#9a8660", m0a: 6, m1s: 8 })], v: Object.assign({}, NONE, { relief: 0, bump: 0, atm: 8, atmC: "#f0e2b8", atmH: 2.5, tilt: 27, seed: 9 }), rings: [{ axis: "y", tilt: 0, turn: 0, in: 1.35, out: 1.95, c1: "#d8c7a0", c2: "#9a8561", bands: 20, con: 1.2, gaps: 0, op: 58, fade: 10 }, { axis: "y", tilt: 0, turn: 0, in: 2.02, out: 2.38, c1: "#cdbb92", c2: "#8c7852", bands: 16, con: 1.1, gaps: 1, gapw: 30, op: 52, fade: 10 }] },
  { id: "neptune", l: ["Eisriese (Neptun)", "Ice giant (Neptune)"], layers: [lay("icegas", { w: 30 }), lay("icegas", { w: 40, wob: 4, wf: 2.5, soft: 8, off: 6, c0: "#1a3c88", c1: "#3469c9", c2: "#5a9be8", c3: "#92c8f5", c4: "#dff1ff" }), lay("icegas", { w: 30, wob: 4, wf: 2.5, soft: 8, off: 12 })], v: Object.assign({}, NONE, { relief: 0, bump: 0, cloud: 18, cloudC: "#eaf5ff", cloudScale: 4, atm: 12, atmC: "#7fb2ff", atmH: 3, seed: 17 }), rings: [{ axis: "y", tilt: 14, turn: 80, in: 1.7, out: 1.85, c1: "#b9c9d9", c2: "#7f93a8", bands: 6, con: 1, gaps: 0, op: 22, fade: 30 }] },
  { id: "sun", l: ["Sonne (Stern)", "Sun (star)"], layers: [lay("star", { w: 100 })], v: Object.assign({}, NONE, { unlit: true, corona: 70, coronaC: "#ffb347", coronaS: 55, relief: 0.5, bump: 0, seed: 29 }) },
  { id: "bluestar", l: ["Blauer Stern", "Blue star"], layers: [lay("bluestar", { w: 100 })], v: Object.assign({}, NONE, { unlit: true, corona: 70, coronaC: "#7fb0ff", coronaS: 60, relief: 0.5, bump: 0, seed: 37 }) },
  { id: "tech", l: ["Kachelplanet", "Tile planet"], layers: [lay("tech", { w: 100 })], v: Object.assign({}, NONE, { relief: 1.5, bump: 30, rough: 0.5, metal: 0.45, atm: 8, atmC: "#8ad7ff", atmH: 2.5, seed: 2 }) },
  { id: "ringrock", l: ["Felsplanet mit Ringen", "Rock planet with rings"], layers: [lay("rock", { w: 100, sea: 0 })], v: Object.assign({}, NONE, { relief: 3, bump: 30, atm: 0, tilt: 12, seed: 47 }), rings: [{ axis: "y", tilt: 28, turn: 20, in: 1.5, out: 2.4, c1: "#a8a39a", c2: "#5e5a52", bands: 26, con: 1.5, gaps: 3, gapw: 40, op: 60, fade: 12 }, { axis: "x", tilt: 62, turn: 300, in: 1.25, out: 1.32, c1: "#d0c8bc", c2: "#8c857a", bands: 4, con: 1, gaps: 0, op: 46, fade: 40 }] }
];
const PRESETS = SPECS.map((s) => ({ id: s.id, l: L2(s.l[0], s.l[1]), v: makePreset(s) }));
/* Standard = Erde */
{ const E = PRESETS[0].v; PARAMS.forEach((d) => { if (E[d.k] !== undefined && d.type !== "action") d.def = E[d.k]; }); }
const KEEP = ["seed", "detail", "flat", "radius"];

/* ---------- Ebenen bearbeiten ---------- */
function curIndex(p) { return clamp(Math.round(p.sel), 1, p.nl) - 1; }
function renorm(p) { let s = 0; for (let i = 0; i < p.nl; i++) s += Math.max(0.5, p["l" + i + "_w"]); for (let i = 0; i < p.nl; i++) p["l" + i + "_w"] = Math.max(0.5, Math.round(Math.max(0.5, p["l" + i + "_w"]) / s * 1000) / 10); }
function shiftDown(p, from) { for (let i = p.nl; i > from; i--) setLayer(p, i, getLayer(p, i - 1)); }
function shiftUp(p, from) { for (let i = from; i < p.nl - 1; i++) setLayer(p, i, getLayer(p, i + 1)); }
function hueShift(hex, deg, sat) {
  const c = hex2lin(hex), s2 = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055), r = s2(c[0]), g = s2(c[1]), b = s2(c[2]);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
  if (d > 1e-6) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  h = (((h + deg) % 360) + 360) % 360; s = clamp(s * sat, 0, 1);
  const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12, v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
}
function action(k, p) {
  const i = curIndex(p);
  if (k === "addLayer") {
    if (p.nl >= MAXL) return false;
    const w = Math.max(1, p["l" + i + "_w"]) / 2; shiftDown(p, i + 1);
    setLayer(p, i + 1, getLayer(p, i)); p["l" + i + "_w"] = Math.max(0.5, w); p["l" + (i + 1) + "_w"] = Math.max(0.5, w);
    p["l" + (i + 1) + "_off"] = (p["l" + i + "_off"] + 7) % 100; p["l" + (i + 1) + "_wob"] = Math.max(p["l" + i + "_wob"], 4); p.nl++; p.sel = i + 2; renorm(p); toCur(p); return true;
  }
  if (k === "dupLayer") return action("addLayer", p);
  if (k === "delLayer") {
    if (p.nl <= 1) return false;
    shiftUp(p, i); p.nl--; p.sel = Math.min(p.sel, p.nl); renorm(p); toCur(p); return true;
  }
  if (k === "layerUp" || k === "layerDown") {
    const j = k === "layerUp" ? i - 1 : i + 1; if (j < 0 || j >= p.nl) return false;
    const a = getLayer(p, i), b = getLayer(p, j); setLayer(p, i, b); setLayer(p, j, a); p.sel = j + 1; toCur(p); return true;
  }
  if (k === "layerHue") {
    const deg = Math.random() * 300 + 30, sat = 0.8 + Math.random() * 0.5;
    for (let c = 0; c < 5; c++) p["l" + i + "_c" + c] = hueShift(p["l" + i + "_c" + c], deg, sat);
    p["l" + i + "_deep"] = hueShift(p["l" + i + "_deep"], deg * 0.3, 1); p["l" + i + "_shal"] = hueShift(p["l" + i + "_shal"], deg * 0.3, 1);
    p["l" + i + "_off"] = Math.floor(Math.random() * 100); toCur(p); return true;
  }
  return false;
}
function onParam(k, p) {
  if (k === "nl") { p.sel = Math.min(p.sel, p.nl); renorm(p); toCur(p); return true; }
  if (k === "sel") { p.sel = clamp(Math.round(p.sel), 1, p.nl); toCur(p); return true; }
  if (k.startsWith("cur_")) {
    const f = k.slice(4), i = curIndex(p);
    if (f === "kind") {   /* Vorlage: Modifier und Farben laden, Dicke und Grenze bleiben */
      const kv = kindVals(p.cur_kind); ["w", "wob", "wf", "soft", "off"].forEach((q) => { delete kv[q]; });
      setLayer(p, i, kv); toCur(p); return true;
    }
    p["l" + i + "_" + f] = p[k]; return false;
  }
  return false;
}
const wrapApi = (api) => Object.assign({}, api, { action: (k) => { if (action(k, api.get())) { api.set("sel", api.get().sel); api.commit(); } } });

let lastDetail = 7;
function build(p, o) { lastDetail = +p.detail; const out = generate(p, { quick: !!(o && o.quick) }); return { parts: out.parts, meta: out.meta }; }

registerEditor({
  id: "planet", name: L2("Planet Creator", "Planet Creator"), version: "0.23", get heavy() { return lastDetail > 4; }, small: false, space: true, scaleOn: false,
  refit: (k) => k === "radius" || k === "nr" || k === "atmH" || k === "corona" || k === "coronaS",
  desc: L2("Planeten, Monde und Sterne: Ebenen von Pol zu Pol mit eigenen Farben und Formen, Modifier wie Noise, Voronoi, Wave und Brick, Wasserstand, Wolken, Atmosphäre und bis zu 6 Ringe. Export als GLB mit einstellbarem Detailgrad.", "Planets, moons and stars: layers from pole to pole with their own colours and shapes, modifiers like noise, Voronoi, wave and brick, water level, clouds, atmosphere and up to 6 rings. GLB export with adjustable detail."),
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="15" fill="currentColor"/><ellipse cx="32" cy="34" rx="28" ry="8" fill="none" stroke="currentColor" stroke-width="3.5" transform="rotate(-18 32 34)"/><path d="M19 28q13 5 26-2" fill="none" stroke="var(--c-card)" stroke-width="2.5" stroke-linecap="round" opacity=".7"/></svg>',
  tabs: [{ id: "planet", l: L2("1 Planet", "1 Planet") }, { id: "layers", l: L2("2 Ebenen", "2 Layers"), nopre: true }, { id: "shell", l: L2("3 Hüllen", "3 Shells"), nopre: true }, { id: "rings", l: L2("4 Ringe", "4 Rings"), nopre: true }],
  groups: [G.base, G.mat, G.lay, G.pat, G.m0, G.m1, G.m2, G.ramp, G.sea, G.pole, G.atm, G.cloud, G.corona, G.rings].concat(Array.from({ length: MAXR }, (_, i) => G["rg" + i])),
  params: PARAMS, presets: PRESETS, keep: KEEP, build: build, onParam: onParam, action: action,
  stage: { tab: "layers", create: (host, api) => createLayers(host, wrapApi(api)) },
  views: [{ id: "side", l: L2("Seite", "Side") }, { id: "top", l: L2("Oben", "Top") }, { id: "front", l: L2("Vorne", "Front") }, { id: "free", l: L2("Schräg", "3D") }]
});
