// ===== editors/rock.js · Rock Creator (seit v0.14) =====
// Steine aus einer Würfel-Kugel (6 Flächen × N × N Quadrate): Grundform (Ellipsoid + Bruchflächen), Unebenheit, Risse, Poren,
// Sedimentschichten, Abschliff, gemalte Kerben und Moos. Alles hängt nur von der Richtung d ab (radiales Feld),
// deshalb passen Netz, Farbtextur und Normal-Map exakt zusammen und es gibt keine Nähte.
// Textur: Atlas 3 × 2 Kacheln (eine je Würfelfläche) mit Rand, Farbe + Normal-Map, im GLB eingebettet.
// Detail-Regler = grobe Dreieckszahl (N = √(Dreiecke / 12)). Feine Details, die das Netz nicht trägt, landen in der Normal-Map.
import { L2, registerEditor, rng, hex2lin, clamp, hash } from "ac/core.js";
import { MeshBuilder, V, icosa } from "ac/mesh.js";
import { make as makePool } from "ac/workers.js";

const G = {
  gen: { id: "gen", l: L2("Allgemein", "General") },
  form: { id: "form", l: L2("Form", "Shape") },
  surf: { id: "surf", l: L2("Oberfläche", "Surface"), closed: true },
  tex: { id: "tex", l: L2("Textur und Farben", "Texture and colours"), closed: true },
  notch: { id: "notch", l: L2("Kerben-Pinsel", "Notch brush"), closed: true },
  moss: { id: "moss", l: L2("Moos", "Moss"), closed: true }
};
const R = (k, g, de, en, min, max, step, def, u, show) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "", show: show });
const S = (k, g, de, en, def, opts, show) => ({ k: k, g: g, type: "select", l: L2(de, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })), show: show });
const B = (k, g, de, en, def, show) => ({ k: k, g: g, type: "bool", l: L2(de, en), def: def, show: show });
const C = (k, g, de, en, def, show) => ({ k: k, g: g, type: "color", l: L2(de, en), def: def, show: show });
const texOn = (p) => p.texture;

const TYPES = [["sandstein", "Sandstein (Schichten, geschliffen)", "Sandstone (layers, smoothed)"], ["granit", "Granit (gesprenkelt)", "Granite (speckled)"], ["schiefer", "Schiefer (Platten, kantig)", "Slate (plates, sharp)"],
  ["kalkstein", "Kalkstein (porös)", "Limestone (porous)"], ["basalt", "Basalt (dunkel, kantig)", "Basalt (dark, sharp)"], ["fluss", "Flussstein (rund geschliffen)", "River stone (smooth)"], ["lava", "Lavastein (Löcher)", "Lava rock (holes)"], ["marmor", "Marmor (Adern)", "Marble (veins)"]];
const SHAPES = [["findling", "Findling", "Boulder"], ["brocken", "Brocken", "Chunk"], ["platte", "Platte", "Slab"], ["saeule", "Säule", "Pillar"], ["spitze", "Felsnadel", "Spire"], ["kiesel", "Kiesel", "Pebble"], ["fels", "Felsblock", "Rock block"], ["splitter", "Splitter", "Shard"]];

const PARAMS = [
  { k: "seed", g: "gen", type: "seed", l: L2("Startwert (Seed)", "Seed"), def: 1 },
  S("rockType", "gen", "Steintyp", "Rock type", "sandstein", TYPES),
  S("shape", "gen", "Grundform", "Base shape", "findling", SHAPES),
  R("detail", "gen", "Detail (Dreiecke ca.)", "Detail (triangles approx.)", 12, 200000, 12, 8000),
  S("shading", "gen", "Schattierung", "Shading", "auto", [["auto", "Automatisch", "Automatic"], ["flat", "Facettiert (Low Poly)", "Faceted (low poly)"], ["smooth", "Weich", "Smooth"]]),
  R("size", "gen", "Größe (längste Seite)", "Size (longest side)", 0.05, 20, 0.01, 1.2, " m"),

  R("stretchX", "form", "Streckung X", "Stretch X", 0.3, 2.5, 0.01, 1),
  R("stretchY", "form", "Streckung Y (Höhe)", "Stretch Y (height)", 0.3, 2.5, 0.01, 1),
  R("stretchZ", "form", "Streckung Z", "Stretch Z", 0.3, 2.5, 0.01, 1),
  R("taper", "form", "Verjüngung nach oben", "Taper towards top", 0, 1, 0.01, 0),
  R("flatBottom", "form", "Flache Unterseite", "Flat bottom", 0, 1, 0.01, 0.45),
  R("angular", "form", "Kantigkeit (Bruchflächen)", "Angularity (fracture faces)", 0, 1, 0.01, 0.35),
  R("cuts", "form", "Anzahl Bruchflächen", "Number of fracture faces", 2, 40, 1, 12),
  R("edgeRound", "form", "Kantenrundung", "Edge rounding", 0, 1, 0.01, 0.35),

  R("bumps", "surf", "Unebenheit", "Bumpiness", 0, 1, 0.01, 0.4),
  R("bumpScale", "surf", "Größe der Unebenheit", "Bump scale", 0.3, 4, 0.01, 1.2),
  R("cracks", "surf", "Risse", "Cracks", 0, 1, 0.01, 0.15),
  R("crackScale", "surf", "Rissdichte", "Crack density", 0.5, 6, 0.01, 2),
  R("crackWidth", "surf", "Rissbreite", "Crack width", 0.01, 0.2, 0.005, 0.05),
  R("pores", "surf", "Poren und Löcher", "Pores and holes", 0, 1, 0.01, 0),
  R("poreSize", "surf", "Porengröße", "Pore size", 0, 1, 0.01, 0.4),
  R("strata", "surf", "Sedimentschichten", "Sediment layers", 0, 1, 0.01, 0.6),
  R("strataCount", "surf", "Anzahl Schichten", "Number of layers", 2, 40, 1, 10),
  R("strataTilt", "surf", "Neigung der Schichten", "Layer tilt", -45, 45, 1, 6, "°"),
  R("strataDepth", "surf", "Tiefe der Schichten", "Layer depth", 0, 1, 0.01, 0.5),
  R("polish", "surf", "Abschliff (Wasser, Wind)", "Polish (water, wind)", 0, 1, 0.01, 0.45),

  B("texture", "tex", "Textur erzeugen (Farbe + Normal-Map)", "Create texture (colour + normal map)", true),
  S("texRes", "tex", "Texturauflösung je Seite", "Texture resolution per side", "512", [["256", "256 px (schnell)", "256 px (fast)"], ["512", "512 px", "512 px"], ["1024", "1024 px (langsam)", "1024 px (slow)"]], texOn),
  B("normalMap", "tex", "Normal-Map (feine Kerben)", "Normal map (fine detail)", true, texOn),
  R("normalStrength", "tex", "Stärke der Normal-Map", "Normal map strength", 0, 3, 0.01, 1, "", (p) => p.texture && p.normalMap),
  C("color1", "tex", "Grundfarbe", "Base colour", "#c9a77c"), C("color2", "tex", "Zweitfarbe", "Second colour", "#a9855c"), C("color3", "tex", "Akzent (Sprenkel, Adern)", "Accent (speckles, veins)", "#7e5e40"),
  R("colorScale", "tex", "Fleckengröße", "Patch scale", 0.5, 8, 0.01, 2),
  R("speckles", "tex", "Sprenkel", "Speckles", 0, 1, 0.01, 0.1),
  R("veins", "tex", "Adern", "Veins", 0, 1, 0.01, 0),
  R("grain", "tex", "Körnung", "Grain", 0, 1, 0.01, 0.5),
  R("cavityDark", "tex", "Vertiefungen dunkler", "Darker crevices", 0, 1, 0.01, 0.6),
  R("dirt", "tex", "Erde unten", "Dirt at the bottom", 0, 1, 0.01, 0.3),

  R("brushR", "notch", "Pinselgröße", "Brush size", 0.04, 1, 0.01, 0.22),
  R("notchDepth", "notch", "Kerbentiefe", "Notch depth", 0.01, 0.5, 0.01, 0.2),
  R("notchHard", "notch", "Härte / Kantigkeit", "Hardness / angularity", 0, 1, 0.01, 0.7),
  R("notchRough", "notch", "Unregelmäßigkeit", "Irregularity", 0, 1, 0.01, 0.5),

  R("mossAuto", "moss", "Moos von oben (automatisch)", "Moss from above (automatic)", 0, 1, 0.01, 0),
  R("mossSpread", "moss", "Fleckigkeit", "Patchiness", 0, 1, 0.01, 0.5),
  R("mossBrushR", "moss", "Moos-Pinselgröße", "Moss brush size", 0.04, 1, 0.01, 0.3),
  B("mossGeo", "moss", "3D-Moos (Polster)", "3D moss (cushions)", true),
  R("mossDensity", "moss", "Dichte", "Density", 0, 1, 0.01, 0.5, "", (p) => p.mossGeo),
  R("mossSize", "moss", "Polstergröße", "Cushion size", 0.005, 0.12, 0.001, 0.025, " m", (p) => p.mossGeo),
  R("mossHeight", "moss", "Polsterhöhe", "Cushion height", 0.1, 2, 0.01, 0.6, "", (p) => p.mossGeo),
  C("mossColor1", "moss", "Moosfarbe 1", "Moss colour 1", "#4f6b2a"), C("mossColor2", "moss", "Moosfarbe 2", "Moss colour 2", "#8a9a3a"),
  { k: "strokes", g: "notch", type: "strokes", l: L2("Pinselstriche", "Brush strokes"), def: [] }
];

/* Steintypen: Farben und Oberflächenwerte (werden beim Wechsel des Typs gesetzt) */
const TYPEDEF = {
  sandstein: { color1: "#c9a77c", color2: "#a9855c", color3: "#7e5e40", strata: 0.7, strataCount: 10, strataDepth: 0.5, polish: 0.55, angular: 0.3, cracks: 0.12, pores: 0.08, speckles: 0.08, veins: 0, grain: 0.6, bumps: 0.3 },
  granit: { color1: "#a19c95", color2: "#837d76", color3: "#2a2826", strata: 0, polish: 0.25, angular: 0.45, cracks: 0.2, pores: 0, speckles: 0.85, veins: 0, grain: 0.7, bumps: 0.4 },
  schiefer: { color1: "#5d6267", color2: "#4a4f54", color3: "#868b90", strata: 0.9, strataCount: 24, strataDepth: 0.35, strataTilt: 8, polish: 0.05, angular: 0.85, cuts: 14, edgeRound: 0.08, cracks: 0.3, pores: 0, speckles: 0.05, veins: 0.1, grain: 0.4, bumps: 0.25 },
  kalkstein: { color1: "#d3ccbc", color2: "#b9b19f", color3: "#8d8677", strata: 0.25, polish: 0.3, angular: 0.4, cracks: 0.25, pores: 0.55, poreSize: 0.35, speckles: 0.15, veins: 0, grain: 0.5, bumps: 0.45 },
  basalt: { color1: "#45423f", color2: "#353331", color3: "#5f5852", strata: 0, polish: 0.15, angular: 0.9, cuts: 9, edgeRound: 0.12, cracks: 0.3, pores: 0.1, speckles: 0.2, veins: 0, grain: 0.6, bumps: 0.25 },
  fluss: { color1: "#8f8b83", color2: "#726e68", color3: "#b8b1a4", strata: 0.1, polish: 0.95, angular: 0.08, edgeRound: 0.8, cracks: 0.03, pores: 0, speckles: 0.3, veins: 0.15, grain: 0.3, bumps: 0.15 },
  lava: { color1: "#4c3d36", color2: "#2e2622", color3: "#7a3b27", strata: 0, polish: 0.1, angular: 0.5, cracks: 0.15, pores: 0.9, poreSize: 0.65, speckles: 0.2, veins: 0, grain: 0.8, bumps: 0.65 },
  marmor: { color1: "#e7e2d9", color2: "#d0c9bd", color3: "#77747a", strata: 0, polish: 0.6, angular: 0.45, cracks: 0.05, pores: 0, speckles: 0.05, veins: 0.85, grain: 0.25, bumps: 0.2 }
};
const SHAPEDEF = {
  findling: { stretchX: 1, stretchY: 0.75, stretchZ: 0.9, taper: 0, flatBottom: 0.45 },
  brocken: { stretchX: 1, stretchY: 0.8, stretchZ: 0.85, taper: 0.05, flatBottom: 0.5, angular: 0.65, cuts: 14 },
  platte: { stretchX: 1.3, stretchY: 0.32, stretchZ: 1, taper: 0, flatBottom: 0.7 },
  saeule: { stretchX: 0.55, stretchY: 1.8, stretchZ: 0.55, taper: 0.1, flatBottom: 0.9 },
  spitze: { stretchX: 0.6, stretchY: 2, stretchZ: 0.6, taper: 0.75, flatBottom: 0.9 },
  kiesel: { stretchX: 1, stretchY: 0.5, stretchZ: 0.75, taper: 0, flatBottom: 0.15, angular: 0.05, edgeRound: 0.9 },
  fels: { stretchX: 1.6, stretchY: 0.85, stretchZ: 1.15, taper: 0.15, flatBottom: 0.75, angular: 0.55 },
  splitter: { stretchX: 0.5, stretchY: 1.3, stretchZ: 0.32, taper: 0.4, flatBottom: 0.6, angular: 0.95, cuts: 7, edgeRound: 0.05 }
};
const PRESETS = [
  { id: "sand", l: L2("Sandstein-Findling", "Sandstone boulder"), v: {} },
  { id: "granit", l: L2("Granitbrocken", "Granite chunk"), v: Object.assign({ rockType: "granit", shape: "brocken" }, TYPEDEF.granit, SHAPEDEF.brocken) },
  { id: "schiefer", l: L2("Schieferplatte", "Slate slab"), v: Object.assign({ rockType: "schiefer", shape: "platte" }, TYPEDEF.schiefer, SHAPEDEF.platte, { size: 1.5 }) },
  { id: "basalt", l: L2("Basaltsäule", "Basalt pillar"), v: Object.assign({ rockType: "basalt", shape: "saeule" }, TYPEDEF.basalt, SHAPEDEF.saeule, { size: 2.2, cuts: 6, angular: 1 }) },
  { id: "fluss", l: L2("Flusskiesel", "River pebble"), v: Object.assign({ rockType: "fluss", shape: "kiesel" }, TYPEDEF.fluss, SHAPEDEF.kiesel, { size: 0.25 }) },
  { id: "kalk", l: L2("Kalkfels mit Moos", "Limestone with moss"), v: Object.assign({ rockType: "kalkstein", shape: "fels" }, TYPEDEF.kalkstein, SHAPEDEF.fels, { size: 3, mossAuto: 0.6 }) },
  { id: "lava", l: L2("Lavabrocken", "Lava chunk"), v: Object.assign({ rockType: "lava", shape: "brocken" }, TYPEDEF.lava, SHAPEDEF.brocken) },
  { id: "nadel", l: L2("Felsnadel", "Rock spire"), v: Object.assign({ rockType: "sandstein", shape: "spitze" }, TYPEDEF.sandstein, SHAPEDEF.spitze, { size: 6, strataCount: 18 }) },
  { id: "low", l: L2("Low-Poly-Stein", "Low poly rock"), v: Object.assign({ rockType: "granit", shape: "brocken" }, TYPEDEF.granit, SHAPEDEF.brocken, { detail: 240, shading: "flat", texture: false, angular: 0.8, cuts: 9, bumps: 0.5 }) }
];

/* ---------- Rauschen (3D-Wertrauschen, quintisch geglättet) ---------- */
function makeNoise(seed) {
  const r = rng(seed), P = new Uint8Array(512), Vv = new Float32Array(256), p = [];
  for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) Vv[i] = r() * 2 - 1;
  return function (x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10), w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const X = xi & 255, Yy = yi & 255, Z = zi & 255;
    const a = P[X] + Yy, b = P[X + 1] + Yy, aa = P[a] + Z, ab = P[a + 1] + Z, ba = P[b] + Z, bb = P[b + 1] + Z;
    const x1 = Vv[P[aa]] + (Vv[P[ba]] - Vv[P[aa]]) * u, x2 = Vv[P[ab]] + (Vv[P[bb]] - Vv[P[ab]]) * u;
    const x3 = Vv[P[aa + 1]] + (Vv[P[ba + 1]] - Vv[P[aa + 1]]) * u, x4 = Vv[P[ab + 1]] + (Vv[P[bb + 1]] - Vv[P[ab + 1]]) * u;
    const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
    return y1 + (y2 - y1) * w;
  };
}
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const toLin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));

/* Würfelflächen: Mitte n, Achsen u und v (v zeigt im Bild nach unten) */
const FACES = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];
const warp = (a) => Math.tan(a * Math.PI / 4);
function dirOf(f, a, b) { const F = FACES[f], x = warp(a), y = warp(b); return V.norm([F[0][0] + F[1][0] * x + F[2][0] * y, F[0][1] + F[1][1] * x + F[2][1] * y, F[0][2] + F[1][2] * x + F[2][2] * y]); }

/* ---------- Das Feld: Radius und Oberflächenwerte für eine Richtung d ---------- */
function makeField(p, N) {
  const seed = p.seed | 0, n1 = makeNoise(hash(seed, 1)), n2 = makeNoise(hash(seed, 2)), n3 = makeNoise(hash(seed, 3)), n4 = makeNoise(hash(seed, 4)), n5 = makeNoise(hash(seed, 5));
  const R0 = rng(hash(seed, 7)), sx = p.stretchX, sy = p.stretchY, sz = p.stretchZ;
  const off = [R0() * 50, R0() * 50, R0() * 50];
  const rE = (d) => { const t = clamp((d[1] + 1) / 2, 0, 1), k = 1 - p.taper * 0.75 * t * t; return 1 / Math.sqrt((d[0] / (sx * k)) ** 2 + (d[1] / sy) ** 2 + (d[2] / (sz * k)) ** 2); };
  /* Bruchflächen */
  const planes = []; const nc = Math.round(p.cuts);
  for (let i = 0; i < nc; i++) {
    let n = V.norm([R0() * 2 - 1, (R0() * 2 - 1) * (p.shape === "saeule" ? 0.25 : 1), R0() * 2 - 1]);
    if (i === 0 && p.shape !== "kiesel") n = V.norm([R0() * 0.3 - 0.15, 1, R0() * 0.3 - 0.15]);
    planes.push({ n: n, h: rE(n) * (1 - (0.1 + 0.32 * R0())) });
  }
  const k = 0.002 + p.edgeRound * p.edgeRound * 0.14 + p.polish * 0.05;
  const base = (d) => {
    const e = rE(d); if (p.angular <= 0.001) return e;
    let m = e; const ts = [e];
    for (const pl of planes) { const c = d[0] * pl.n[0] + d[1] * pl.n[1] + d[2] * pl.n[2]; if (c > 0.03) { const t = pl.h / c; ts.push(t); if (t < m) m = t; } }
    let s = 0; for (const t of ts) s += Math.exp(-(t - m) / k);
    const poly = m - k * Math.log(s);
    const a = Math.min(1, p.angular * 1.25); return e + (poly - e) * a;
  };
  /* Rauschbänder: was das Netz tragen kann, geht ins Netz, der Rest in die Normal-Map */
  const cut = Math.max(1.5, N / 3.2), pol = 1 - p.polish * 0.75;
  const bf = 1.1 * p.bumpScale, bOct = [];
  for (let o = 0; o < 7; o++) { const f = bf * Math.pow(2.03, o); bOct.push({ f: f, a: Math.pow(0.5, o) * (o > 2 ? pol : 1), geo: f < cut }); }
  const cf = 1.3 * p.crackScale, cw = p.crackWidth;
  const strataOn = p.strata > 0.001, tilt = p.strataTilt * Math.PI / 180, ct = Math.cos(tilt), stl = Math.sin(tilt), sc = p.strataCount;
  const layerRand = (L) => { const h = hash(seed + 77, L); return ((h >>> 0) % 1000) / 1000; };
  /* Pinselstriche vorbereiten */
  const dabs = (p.strokes || []).map((s, i) => Object.assign({ cosR: Math.cos(Math.min(Math.PI, (s.r || 0.2) * 1.45)), i: i }, s));
  const notches = dabs.filter((s) => s.k === "kerbe"), mosses = dabs.filter((s) => s.k === "moos");
  notches.forEach((s) => {
    const r = rng(hash(seed, 900 + (s.s || s.i)));
    const j = V.norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]);
    s.m = V.norm(V.add(s.d, V.mul(j, 0.55 * (s.h != null ? s.h : 0.7))));
  });

  function sample(d, wantColor) {
    const x = d[0] + off[0], y = d[1] + off[1], z = d[2] + off[2];
    const rb = base(d);
    let geo = 0, fine = 0;
    for (const o of bOct) { const v = n1(x * o.f, y * o.f, z * o.f) * o.a; if (o.geo) geo += v; else fine += v; }
    const bA = p.bumps * 0.16 * pol;
    geo *= bA; fine *= bA;
    /* Risse: schmale Rinnen dort, wo das Rauschen die Null kreuzt */
    let crack = 0;
    if (p.cracks > 0) {
      const wx = n3(x * 1.7, y * 1.7, z * 1.7) * 0.35;
      const c1 = Math.abs(n2(x * cf + wx, y * cf, z * cf)), c2 = Math.abs(n2(x * cf * 2.3 + 11, y * cf * 2.3 - wx, z * cf * 2.3));
      crack = (1 - sstep(0, cw, c1)) + 0.5 * (1 - sstep(0, cw * 0.7, c2));
      crack *= p.cracks * (1 - p.polish * 0.7);
    }
    /* Poren */
    let pore = 0;
    if (p.pores > 0) { const pf = 6 + (1 - p.poreSize) * 22, t = 0.45 - p.poreSize * 0.25; pore = sstep(t, t + 0.1, n4(x * pf, y * pf, z * pf)) * p.pores; }
    /* Schichten: Höhe entlang der geneigten Achse, jede Schicht springt unterschiedlich weit zurück */
    let layer = 0, strat = 0;
    if (strataOn) {
      const hy = (d[1] * ct + d[0] * stl) * rb, ph = (hy + 1.2) * sc * 0.5 + n3(x * 2, y * 0.5, z * 2) * 0.25;
      const L = Math.floor(ph), fr = ph - L, w = 0.06 + p.polish * 0.35;
      const a0 = layerRand(L), a1 = layerRand(L + 1), am = layerRand(L - 1);
      let rec = a0; if (fr > 1 - w) rec = a0 + (a1 - a0) * sstep(1 - w, 1, fr); else if (fr < w) rec = am + (a0 - am) * sstep(-w, w, fr) ;
      const groove = Math.max(0, 1 - Math.min(fr, 1 - fr) / Math.max(0.02, w * 0.6));
      strat = p.strata * p.strataDepth * (rec * 0.11 + groove * 0.045);
      layer = a0;
    }
    let r = rb * (1 + geo - crack * 0.045 - pore * 0.05 - strat);
    /* Flache Unterseite */
    if (p.flatBottom > 0 && d[1] < -0.02) { const hb = sy * (1 - 0.6 * p.flatBottom); r = Math.min(r, hb / -d[1]); }
    /* Gemalte Kerben: weiche Mulde (weich) oder Abplatzung entlang einer Bruchebene (hart) */
    let chip = 0;
    for (const s of notches) {
      const c = d[0] * s.d[0] + d[1] * s.d[1] + d[2] * s.d[2];
      if (c < s.cosR) continue;
      const a = Math.acos(clamp(c, -1, 1)), Rr = s.r * (1 + (s.rg || 0) * 0.45 * n5(d[0] * 9 + s.i, d[1] * 9, d[2] * 9));
      const rc = s.rc != null ? s.rc : r, dp = s.dp || 0.1, h = s.h != null ? s.h : 0.7;
      const soft = r - dp * rc * Math.exp(-((a / Math.max(0.01, Rr)) ** 2) * 2.2);
      const mc = d[0] * s.m[0] + d[1] * s.m[1] + d[2] * s.m[2];
      let hardR = r; if (mc > 0.1) { const t = rc * (1 - dp * 1.15) / mc, fall = 1 - sstep(Rr * 0.75, Rr * 1.12, a); hardR = r + (Math.min(r, t) - r) * fall; }
      const nr = soft + (hardR - soft) * h;
      if (nr < r) { chip = Math.max(chip, (r - nr) / Math.max(1e-4, dp * rc)); r = nr; }
    }
    const out = { r: r, fine: fine - crack * 0.02 - pore * 0.03, cav: crack * 0.6 + pore + strat * 8 + Math.max(0, -geo / Math.max(0.01, bA)) * 0.25, layer: layer, chip: Math.min(1, chip) };
    if (wantColor) out.col = colorOf(d, out, x, y, z);
    return out;
  }

  const c1 = srgb(p.color1), c2 = srgb(p.color2), c3 = srgb(p.color3), m1 = srgb(p.mossColor1), m2 = srgb(p.mossColor2), dirtC = [0.24, 0.19, 0.14];
  function mossOf(d, x, y, z) {
    let m = 0;
    if (p.mossAuto > 0) { const up = sstep(0.15, 0.75, d[1]), nz = n3(x * 3, y * 3, z * 3) * p.mossSpread * 1.6; m = clamp(up * p.mossAuto * 1.4 + nz - (1 - p.mossAuto) * 0.4, 0, 1); }
    for (const s of mosses) {
      const c = d[0] * s.d[0] + d[1] * s.d[1] + d[2] * s.d[2];
      if (c < s.cosR) continue;
      const a = Math.acos(clamp(c, -1, 1)), edge = n3(x * 7 + 3, y * 7, z * 7) * p.mossSpread * 0.5;
      m = Math.max(m, clamp(1 - sstep(s.r * 0.6, s.r * 1.2, a) + edge, 0, 1) * (s.a || 1));
    }
    return m;
  }
  function colorOf(d, o, x, y, z) {
    const cs = p.colorScale;
    let c = mix3(c1, c2, sstep(-0.35, 0.35, n3(x * cs, y * cs, z * cs) + n3(x * cs * 3.1, y * cs * 3.1, z * cs * 3.1) * 0.35));
    if (strataOn) { const lc = o.layer < 0.33 ? mix3(c1, [1, 1, 1], 0.12) : o.layer < 0.66 ? c2 : mix3(c2, c3, 0.55); c = mix3(c, lc, p.strata * 0.75); }
    if (p.speckles > 0) { const s = n4(x * 55, y * 55, z * 55); if (s > 0.42 - p.speckles * 0.3) c = mix3(c, c3, clamp((s - (0.42 - p.speckles * 0.3)) * 6, 0, 1) * 0.9); if (s < -0.5 + p.speckles * 0.15) c = mix3(c, [1, 1, 1], 0.25 * p.speckles); }
    if (p.veins > 0) { const wv = n5(x * 1.3, y * 1.3, z * 1.3) * 0.8, v = Math.abs(n2(x * 2.2 + wv, y * 2.2 - wv, z * 2.2)); c = mix3(c, c3, (1 - sstep(0, 0.035 + p.veins * 0.03, v)) * p.veins); }
    if (p.grain > 0) { const g = n1(x * 150, y * 150, z * 150) * 0.09 * p.grain; c = [c[0] * (1 + g), c[1] * (1 + g), c[2] * (1 + g)]; }
    if (o.chip > 0) c = mix3(c, mix3(c1, [1, 1, 1], 0.25), o.chip * 0.45);
    const cav = clamp(o.cav, 0, 1) * p.cavityDark; c = [c[0] * (1 - cav * 0.55), c[1] * (1 - cav * 0.55), c[2] * (1 - cav * 0.5)];
    if (p.dirt > 0 && d[1] < 0.1) c = mix3(c, dirtC, sstep(0.1, -0.6, d[1]) * p.dirt * 0.8);
    const m = mossOf(d, x, y, z);
    if (m > 0) c = mix3(c, mix3(m1, m2, sstep(-0.3, 0.4, n4(x * 12, y * 12, z * 12))), m);
    return [clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)];
  }
  /* Radius an den Pinselmitten vorab bestimmen (ohne Kerben), damit Kerben unabhängig voneinander tief sind */
  notches.forEach((s) => { const save = notches.slice(); notches.length = 0; s.rc = sample(s.d, false).r; save.forEach((q) => notches.push(q)); });
  return { sample: sample, moss: (d) => mossOf(d, d[0] + off[0], d[1] + off[1], d[2] + off[2]) };
}

/* ---------- Bauen ---------- */
/* ---------- v0.27: Rechnen auf allen Kernen ----------
   Die Worker laden dieses Modul selbst und bauen dasselbe Feld (gleicher Seed = gleiches Ergebnis). Gerechnet werden die
   Netz-Punkte je Würfelfläche (rkSamples) und die Textur in Zeilen-Stücken (rkBake); zusammengesetzt wird im Hauptthread. */
let FC = { key: "", F: null };
function fieldOf(p, N) { const k = JSON.stringify(p) + "|" + N; if (FC.key !== k) FC = { key: k, F: makeField(p, N) }; return FC.F; }
export function rkSamples(p, N, f, wantColor) {
  const F = fieldOf(p, N), n = (N + 1) * (N + 1), r = new Float32Array(n), col = wantColor ? new Float32Array(n * 3) : null;
  for (let j = 0, q = 0; j <= N; j++) for (let i = 0; i <= N; i++, q++) { const s = F.sample(dirOf(f, i / N * 2 - 1, j / N * 2 - 1), wantColor); r[q] = s.r; if (col) { const c = toLin(s.col); col[q * 3] = c[0]; col[q * 3 + 1] = c[1]; col[q * 3 + 2] = c[2]; } }
  return { r: r, col: col };
}
export function rkBake(p, N, T, pad, f, y0, y1) {
  const F = fieldOf(p, N), inner = T - 2 * pad, rows = y1 - y0, col = new Uint8ClampedArray(T * rows * 4), hgt = new Float32Array(T * rows);
  for (let py = y0; py < y1; py++) for (let px = 0; px < T; px++) {
    const a = ((px + 0.5 - pad) / inner) * 2 - 1, b = ((py + 0.5 - pad) / inner) * 2 - 1, s = F.sample(dirOf(f, a, b), true), q = (py - y0) * T + px, o = q * 4;
    col[o] = s.col[0] * 255; col[o + 1] = s.col[1] * 255; col[o + 2] = s.col[2] * 255; col[o + 3] = 255; hgt[q] = s.fine + s.r * 0.02;
  }
  return { col: col, hgt: hgt };
}
const POOL = { p: null };
async function buildAsync(p, ctx) {
  if (ctx && ctx.quick) return build(p, ctx);
  const pool = POOL.p || (POOL.p = makePool("ac/editors/rock.js"));
  if (!pool) return build(p, ctx);
  p = JSON.parse(JSON.stringify(p));
  const N = clamp(Math.round(Math.sqrt(p.detail / 12)), 1, 128), tex = p.texture, T = +p.texRes, pad = 2;
  try {
    const sampP = Promise.all([0, 1, 2, 3, 4, 5].map((f) => pool.run("rkSamples", [p, N, f, !tex])));
    let texData = null;
    if (tex) {
      const W = 3 * T, H = 2 * T, D = new Uint8ClampedArray(W * H * 4), hgt = new Float32Array(W * H), per = Math.max(8, Math.ceil(T / Math.max(1, Math.round(pool.size * 1.5 / 6)))), jobs = [];
      for (let f = 0; f < 6; f++) for (let y = 0; y < T; y += per) {
        const y1 = Math.min(T, y + per), cx = (f % 3) * T, cy = Math.floor(f / 3) * T;
        jobs.push(pool.run("rkBake", [p, N, T, pad, f, y, y1]).then((r) => { for (let py = y; py < y1; py++) { const Y = cy + py; D.set(r.col.subarray((py - y) * T * 4, (py - y + 1) * T * 4), (Y * W + cx) * 4); hgt.set(r.hgt.subarray((py - y) * T, (py - y + 1) * T), Y * W + cx); } }));
      }
      await Promise.all(jobs); texData = { D: D, hgt: hgt };
    }
    const samp = await sampP;
    return build(p, ctx, samp, texData);
  } catch (e) { console.warn("Rock Creator: Worker nicht verfügbar, rechne im Hauptthread", e); POOL.p = null; return build(p, ctx); }
}
function build(p, ctx, samp, texData) {
  const quick = ctx && ctx.quick;
  let N = clamp(Math.round(Math.sqrt(p.detail / 12)), 1, 128);
  if (quick) N = Math.min(N, 40);
  const F = makeField(p, N), flat = p.shading === "flat" || (p.shading === "auto" && p.detail < 5000);
  const scale = p.size / (2 * Math.max(p.stretchX, p.stretchY, p.stretchZ));
  const T = quick ? 128 : +p.texRes, pad = 2, tex = p.texture;
  const verts = [], uvs = [], cols = [], dirs = [], idx = [];
  const gridIdx = (f, i, j) => f * (N + 1) * (N + 1) + j * (N + 1) + i;
  for (let f = 0; f < 6; f++) {
    const col = f % 3, row = Math.floor(f / 3);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const d = dirOf(f, i / N * 2 - 1, j / N * 2 - 1), q = j * (N + 1) + i, s = samp ? { r: samp[f].r[q], cl: samp[f].col ? [samp[f].col[q * 3], samp[f].col[q * 3 + 1], samp[f].col[q * 3 + 2]] : null } : F.sample(d, !tex), r = s.r * scale;
      verts.push(d[0] * r, d[1] * r, d[2] * r); dirs.push(d);
      uvs.push((col * T + pad + (i / N) * (T - 2 * pad)) / (3 * T), (row * T + pad + (j / N) * (T - 2 * pad)) / (2 * T));
      const c = tex ? [1, 1, 1] : s.cl || toLin(s.col); cols.push(c[0], c[1], c[2]);
    }
    const F0 = FACES[f], cr = V.dot(V.cross(F0[1], F0[2]), F0[0]) > 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = gridIdx(f, i, j), b = gridIdx(f, i + 1, j), c = gridIdx(f, i, j + 1), e = gridIdx(f, i + 1, j + 1);
      if (cr) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e);
    }
  }
  /* Boden: tiefster Punkt auf y = 0 */
  let minY = Infinity; for (let i = 1; i < verts.length; i += 3) minY = Math.min(minY, verts[i]);
  for (let i = 1; i < verts.length; i += 3) verts[i] -= minY;
  /* Normalen: Flächen aufsummieren, Nähte über gleiche Positionen zusammenführen */
  const nv = verts.length / 3, nor = new Float32Array(verts.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = verts[b] - verts[a], uy = verts[b + 1] - verts[a + 1], uz = verts[b + 2] - verts[a + 2], vx = verts[c] - verts[a], vy = verts[c + 1] - verts[a + 1], vz = verts[c + 2] - verts[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    [a, b, c].forEach((q) => { nor[q] += nx; nor[q + 1] += ny; nor[q + 2] += nz; });
  }
  const key = (i) => Math.round(verts[i * 3] * 2e4) + "," + Math.round(verts[i * 3 + 1] * 2e4) + "," + Math.round(verts[i * 3 + 2] * 2e4), groups = new Map();
  for (let i = 0; i < nv; i++) { const k = key(i), g = groups.get(k); if (g) g.push(i); else groups.set(k, [i]); }
  groups.forEach((g) => { if (g.length < 2) return; let x = 0, y = 0, z = 0; g.forEach((i) => { x += nor[i * 3]; y += nor[i * 3 + 1]; z += nor[i * 3 + 2]; }); g.forEach((i) => { nor[i * 3] = x; nor[i * 3 + 1] = y; nor[i * 3 + 2] = z; }); });
  for (let i = 0; i < nv; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; nor[i * 3] /= l; nor[i * 3 + 1] /= l; nor[i * 3 + 2] /= l; }
  const mb = new MeshBuilder(true);
  mb.pos = verts; mb.nor = Array.from(nor); mb.col = cols; mb.idx = idx; mb.uv = uvs;
  const mesh = mb.finish(flat);
  const part = { name: "Stein", mesh: mesh, rough: 0.88 - p.polish * 0.3 };
  if (tex) part.tex = bake(F, p, T, pad, quick, texData);
  const parts = [part];

  /* 3D-Moos: kleine Polster auf den bemoosten Flächen */
  if (p.mossGeo && p.mossDensity > 0 && (p.mossAuto > 0 || (p.strokes || []).some((s) => s.k === "moos"))) {
    const mm = new MeshBuilder(), R = rng(hash(p.seed | 0, 31)), ico = icosa(quick ? 0 : (p.mossSize > 0.03 ? 1 : 0)), lm1 = hex2lin(p.mossColor1), lm2 = hex2lin(p.mossColor2);
    const cap = quick ? 1500 : 9000, perM2 = p.mossDensity * 0.9 / (p.mossSize * p.mossSize); let count = 0;
    for (let t = 0; t < idx.length && count < cap; t += 3) {
      const ia = idx[t], ib = idx[t + 1], ic = idx[t + 2];
      const A = [verts[ia * 3], verts[ia * 3 + 1], verts[ia * 3 + 2]], Bv = [verts[ib * 3], verts[ib * 3 + 1], verts[ib * 3 + 2]], Cc = [verts[ic * 3], verts[ic * 3 + 1], verts[ic * 3 + 2]];
      const cr = V.cross(V.sub(Bv, A), V.sub(Cc, A)), area = V.len(cr) / 2; if (area <= 0) continue;
      const dm = V.norm(V.add(V.add(dirs[ia], dirs[ib]), dirs[ic])), m = F.moss(dm); if (m < 0.25) continue;
      let n = area * perM2 * m; const nn = Math.floor(n) + (R() < n - Math.floor(n) ? 1 : 0), nrm = V.norm(cr);
      for (let q = 0; q < nn && count < cap; q++) {
        let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const P0 = V.add(A, V.add(V.mul(V.sub(Bv, A), u), V.mul(V.sub(Cc, A), v)));
        const rr = p.mossSize * (0.55 + R() * 0.7), hh = rr * p.mossHeight, uA = V.perp(nrm), vA = V.cross(nrm, uA), cc = V.mix(lm1, lm2, R()), sh = 0.8 + R() * 0.3;
        const vs = ico.v.map((w) => V.add(P0, V.add(V.add(V.mul(uA, w[0] * rr * (0.85 + R() * 0.3)), V.mul(vA, w[2] * rr * (0.85 + R() * 0.3))), V.mul(nrm, (w[1] * 0.5 + 0.35) * hh))));
        ico.f.forEach((fc) => { const up = (ico.v[fc[0]][1] + ico.v[fc[1]][1] + ico.v[fc[2]][1]) / 3, k = sh * (0.75 + up * 0.3); mm.triFlat(vs[fc[0]], vs[fc[1]], vs[fc[2]], [cc[0] * k, cc[1] * k, cc[2] * k]); });
        count++;
      }
    }
    if (mm.tcount) parts.push({ name: "Moos", mesh: mm.finish(false), rough: 0.95 });
  }
  return { parts: parts, meta: { center: [0, -minY, 0], scale: scale, avgR: scale * (p.stretchX + p.stretchY + p.stretchZ) / 3 } };
}

/* Textur backen: Farbe je Texel aus demselben Feld, Normal-Map aus der feinen Höhe (Differenzen zu den Nachbar-Texeln) */
function bake(F, p, T, pad, quick, pre) {
  const W = 3 * T, H = 2 * T, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), hgt = pre ? pre.hgt : new Float32Array(W * H), D = img.data, inner = T - 2 * pad;
  if (pre) D.set(pre.D);
  else for (let f = 0; f < 6; f++) {
    const col = f % 3, row = Math.floor(f / 3);
    for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
      const a = ((px + 0.5 - pad) / inner) * 2 - 1, b = ((py + 0.5 - pad) / inner) * 2 - 1;
      const d = dirOf(f, a, b), s = F.sample(d, true), X = col * T + px, Yp = row * T + py, o = (Yp * W + X) * 4;
      D[o] = s.col[0] * 255; D[o + 1] = s.col[1] * 255; D[o + 2] = s.col[2] * 255; D[o + 3] = 255;
      hgt[Yp * W + X] = s.fine + s.r * 0.02;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = { map: cv, wrap: "clamp" };
  if (p.normalMap) {
    const nc = document.createElement("canvas"); nc.width = W; nc.height = H;
    const nctx = nc.getContext("2d"), nimg = nctx.createImageData(W, H), ND = nimg.data, k = p.normalStrength * inner * 0.9;
    for (let f = 0; f < 6; f++) {
      const col = f % 3, row = Math.floor(f / 3);
      for (let py = 0; py < T; py++) for (let px = 0; px < T; px++) {
        const X = col * T + px, Yp = row * T + py, xl = col * T + Math.max(0, px - 1), xr = col * T + Math.min(T - 1, px + 1), yu = row * T + Math.max(0, py - 1), yd = row * T + Math.min(T - 1, py + 1);
        const dx = (hgt[Yp * W + xr] - hgt[Yp * W + xl]) / (xr - xl || 1), dy = (hgt[yu * W + X] - hgt[yd * W + X]) / (yd - yu || 1);
        let nx = -dx * k, ny = -dy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        const o = (Yp * W + X) * 4; ND[o] = (nx * 0.5 + 0.5) * 255; ND[o + 1] = (ny * 0.5 + 0.5) * 255; ND[o + 2] = (nz * 0.5 + 0.5) * 255; ND[o + 3] = 255;
      }
    }
    nctx.putImageData(nimg, 0, 0); out.normal = nc; out.nscale = 1;
  }
  return out;
}

/* Pinsel: Treffer in der Ansicht → neuer Strich (Richtung vom Steinmittelpunkt aus) */
function dab(p, meta, hit, tool) {
  if (!meta || !hit) return null;
  const c = meta.center, d = V.norm([hit.p[0] - c[0], hit.p[1] - c[1], hit.p[2] - c[2]]), list = (p.strokes || []).slice();
  const R = tool === "moos" ? p.mossBrushR : p.brushR;
  if (tool === "weg") { const cr = Math.cos(R); return list.filter((s) => V.dot(s.d, d) < cr); }
  if (list.length >= 4000) return list;
  const r3 = (v) => Math.round(v * 1e4) / 1e4, dd = d.map(r3);
  if (tool === "kerbe") list.push({ k: "kerbe", d: dd, r: R, dp: p.notchDepth, h: p.notchHard, rg: p.notchRough, s: (list.length * 7919 + 13) % 100000 });
  else if (tool === "moos") list.push({ k: "moos", d: dd, r: R, a: 1 });
  return list;
}
function brushRadius(p, meta, tool) { return ((tool === "moos" ? p.mossBrushR : p.brushR) * ((meta && meta.avgR) || 0.5)); }

function onParam(k, p) {
  if (k === "rockType" && TYPEDEF[p.rockType]) { Object.assign(p, TYPEDEF[p.rockType]); return true; }
  if (k === "shape" && SHAPEDEF[p.shape]) { Object.assign(p, SHAPEDEF[p.shape]); return true; }
  return false;
}

registerEditor({
  id: "rock", name: L2("Rock Creator", "Rock Creator"), version: "0.14", heavy: true,
  desc: L2("Steine von Low Poly bis hochdetailliert mit Textur: Steintypen, Grundformen, Schichten, Risse, Kerben und Moos mit dem Pinsel malen.", "Rocks from low poly to highly detailed with textures: rock types, base shapes, layers, cracks, paint notches and moss with a brush."),
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 50l6-20 14-12 16 4 12 14 2 14z" fill="currentColor"/><path d="M28 18l4 14-18 -2M32 32l12-10M32 32l8 18" stroke="var(--c-card)" stroke-width="2.5" fill="none" stroke-linejoin="round"/></svg>',
  groups: [G.gen, G.form, G.surf, G.tex, G.notch, G.moss], params: PARAMS, presets: PRESETS, keep: ["seed", "strokes"], build: build, buildAsync: buildAsync, onParam: onParam,
  brushes: [{ id: "kerbe", l: L2("Kerben", "Notches"), clr: L2("Alle Kerben löschen", "Clear all notches") }, { id: "moos", l: L2("Moos", "Moss"), clr: L2("Alles Moos löschen", "Clear all moss") }, { id: "weg", l: L2("Radierer", "Eraser") }],
  dab: dab, brushRadius: brushRadius,
  palette: [{ k: "size", type: "pct", l: L2("Größe ±", "Size ±"), def: 25, max: 80 }, { k: "stretchY", type: "pct", l: L2("Höhe ±", "Height ±"), def: 15, max: 60 }, { k: "stretchX", type: "pct", l: L2("Breite ±", "Width ±"), def: 15, max: 60 }, { k: "angular", type: "add", l: L2("Kantigkeit ±", "Angularity ±"), def: 0.1, max: 0.5 }]
});
