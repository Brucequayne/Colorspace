// ===== scifi/index.js · Sci-Fi-Zweig des Building Creators: Styles, Parameter, Aufbau (seit v0.3) =====
// Neuer Style = eigener Ordner mit { id, name, desc, paletten, bauteile(K), typen: { … } } und eine Zeile in STYLES.
// Jeder Style MUSS alle Typen aus types.js bauen können; fehlt einer, meldet das die Konsole und der Style wird nicht angeboten.
import { L2, tl, hash, hex2lin, clamp } from "ac/core.js";
import { makeKit } from "ac/scifi/kit.js";
import { TYPES, typById, werte } from "ac/scifi/types.js";
import { retro80 } from "ac/scifi/retro80/index.js";
import { outsider } from "ac/scifi/outsider/index.js";
import { crossaint } from "ac/scifi/crossaint/index.js";

export const STYLES = [retro80, outsider, crossaint].filter((s) => { const f = TYPES.filter((t) => typeof s.typen[t.id] !== "function"); if (f.length) console.error("Sci-Fi-Style " + s.id + ": es fehlen " + f.map((t) => t.id).join(", ")); return !f.length; });
export const styleById = (id) => STYLES.find((s) => s.id === id) || STYLES[0];
export const isSF = (p) => p.era === "scifi";

/* Farbplätze, für alle Styles gleich */
const FARBEN = [["hull", "Hülle", "Hull"], ["hull2", "Hülle, zweite Farbe", "Hull, second colour"], ["acc", "Akzent und Warnstreifen", "Accent and hazard stripes"], ["roof", "Dachflächen", "Roof surfaces"], ["tech", "Technik in den Fugen", "Machinery in the gaps"], ["metal", "Metall und Rohre", "Metal and pipes"], ["glass", "Glas", "Glass"], ["mark", "Nummern und Schrift", "Numbers and lettering"], ["ground", "Boden", "Ground"], ["dust", "Staub und Dreck", "Dust and dirt"], ["plant", "Pflanzen", "Plants"], ["water", "Wasser", "Water"], ["warm", "Licht: Fenster", "Light: windows"], ["glow", "Licht: Akzent", "Light: accent"], ["neon", "Licht: Schilder und Leuchtfeuer", "Light: signs and beacons"]];
const FK = (k) => "sfc_" + k;
export const GROUPS = [
  { id: "sfm", l: L2("Maße und Formen", "Size and shapes") },
  { id: "sfl", l: L2("Look: Farbwelt, Alter, Licht", "Look: colour world, age, light") },
  { id: "sfc", l: L2("Farben einzeln", "Individual colours"), closed: true }
];
const palOpts = []; STYLES.forEach((s) => s.paletten.forEach((q) => palOpts.push({ v: s.id + "." + q.id, l: L2(q.l.de + " (" + s.name.de + ")", q.l.en + " (" + s.name.en + ")"), s: s.id }))); palOpts.push({ v: "eigen", l: L2("Eigene Farben", "Own colours") });
const SF = (f) => (p) => isSF(p) && (!f || f(p));
const P0 = STYLES[0].paletten[0];
export const PARAMS = [
  { k: "era", g: "hid", type: "select", l: L2("Epoche", "Era"), def: "gegenwart", opts: [{ v: "gegenwart", l: L2("Gegenwärtig / Historisch", "Contemporary / Historic") }, { v: "scifi", l: L2("Sci-Fi", "Sci-fi") }] },
  { k: "sfStyle", g: "hid", type: "select", l: L2("Style", "Style"), def: STYLES[0].id, opts: STYLES.map((s) => ({ v: s.id, l: s.name })) },
  { k: "sfType", g: "hid", type: "select", l: L2("Gebäudetyp", "Building type"), def: "wohnhaus", opts: TYPES.map((t) => ({ v: t.id, l: t.name })) }
];
TYPES.forEach((t) => t.params.forEach((d) => PARAMS.push(Object.assign({}, d, { k: t.kurz + "_" + d.k, g: "sfm", show: SF((p) => p.sfType === t.id && (!d.show || d.show(werte(p, t)))) }))));
PARAMS.push(
  { k: "sfPal", g: "sfl", type: "select", l: L2("Farbwelt", "Colour world"), def: STYLES[0].id + "." + P0.id, opts: palOpts, show: SF() },
  { k: "sfWear", g: "sfl", type: "range", l: L2("Alter und Verschmutzung", "Age and dirt"), min: 0, max: 1, step: 0.05, def: 0.35, u: "", show: SF() },
  { k: "sfLit", g: "sfl", type: "range", l: L2("Beleuchtete Fenster", "Lit windows"), min: 0, max: 1, step: 0.01, def: 0.35, u: "", show: SF() },
  { k: "sfGlow", g: "sfl", type: "range", l: L2("Leuchtstärke", "Glow strength"), min: 0, max: 4, step: 0.05, def: 1, u: "", show: SF() },
  { k: "sfTex", g: "sfl", type: "select", l: L2("Texturauflösung", "Texture resolution"), def: "1024", opts: [["512", "512 px"], ["1024", "1024 px"], ["2048", "2048 px"]].map((o) => ({ v: o[0], l: L2(o[1], o[1]) })), show: SF() });
FARBEN.forEach((f) => PARAMS.push({ k: FK(f[0]), g: "sfc", type: "color", l: L2(f[1], f[2]), def: P0.c[f[0]], show: SF() }));
export const FARB_KEYS = FARBEN.map((f) => FK(f[0]));

function setPal(p, v) { const o = String(v).split("."), s = STYLES.find((q) => q.id === o[0]), q = s && s.paletten.find((e) => e.id === o[1]); if (!q) return; p.sfPal = v; FARBEN.forEach((f) => { p[FK(f[0])] = q.c[f[0]]; }); }
/* Reaktion auf geänderte Werte; true = Panel neu zeichnen */
export function onParam(k, p) {
  if (k === "sfPal") { setPal(p, p.sfPal); return true; }
  if (k === "sfStyle") { const s = styleById(p.sfStyle); setPal(p, s.id + "." + s.paletten[0].id); return true; }
  if (FARB_KEYS.includes(k) && p.sfPal !== "eigen") { p.sfPal = "eigen"; return true; }
  return k === "era" || k === "sfType";
}
export const refit = (k) => k === "era" || k === "sfType" || k === "sfStyle";

/* Vorlagen: je Typ drei Größen, gelten für jeden Style. Style, Farben und Look bleiben beim Anklicken erhalten */
export const PRESETS = [];
TYPES.forEach((t) => t.presets.forEach((q, i) => { const v = { era: "scifi", sfType: t.id }; t.params.forEach((d) => { v[t.kurz + "_" + d.k] = q[2][d.k] !== undefined ? q[2][d.k] : d.def; }); PRESETS.push({ id: "sf_" + t.id + "_" + (i + 1), l: L2(q[0], q[1]), v: v, keepAll: true, show: (p) => isSF(p) && p.sfType === t.id }); }));

export function build(p, ctx) {
  const t = typById(p.sfType), s = styleById(p.sfStyle), q = werte(p, t), C = {}; FARBEN.forEach((f) => { C[f[0]] = hex2lin(p[FK(f[0])]); });
  C.plant2 = [C.plant[0] * 1.5, C.plant[1] * 1.25, C.plant[2] * 0.8]; C.bark = [0.09, 0.06, 0.04]; C.solar = [0.018, 0.028, 0.06];
  const e = t.ext(q), K = makeKit({ seed: hash(p.seed | 0, TYPES.indexOf(t) + 1), lo: p.detail === "lo", C: C, wear: p.sfWear, glow: p.sfGlow, texSize: +p.sfTex }); K.lit = p.sfLit;
  const gr = Math.max(e[0], e[1] / 2, e[2]) * 2; K.lodMin = clamp(gr * gr * 0.0016, 3, 220); K.eps = clamp(gr * 0.0004, 0.02, 0.12);
  const T = s.bauteile(K), info = s.typen[t.id](K, T, q), out = K.fertig(); out.meta.info = tl(t.name) + ": " + tl(info); return out;
}

/* Griffe: Breite, Tiefe, Höhe */
export function handles(p) {
  const t = typById(p.sfType), q = werte(p, t), e = t.ext(q), key = (k) => t.kurz + "_" + k, lab = (k) => t.params.find((d) => d.k === k).l, st = (k) => t.params.find((d) => d.k === k).step, H = [];
  H.push({ id: "floors", k: key(t.hk), pos: [0, e[1] + Math.max(0.5, e[1] * 0.03), 0], dir: [0, 1, 0], per: t.hz * (t.hs || 1) * (t.hk === "f" ? st("f") : 1), step: t.hk === "f" ? st("f") : t.hs || 1, sym: false, color: 0x4f9a5b, l: lab(t.hk) });
  const y = Math.min(e[1] * 0.5, 30); H.push({ id: "bays", k: key("w"), pos: [e[0] + 0.6, y, 0], dir: [1, 0, 0], per: st("w"), step: st("w"), sym: true, color: 0xc0574a, l: lab("w") });
  if (!t.wd) H.push({ id: "baysZ", k: key("d"), pos: [0, y, e[2] + 0.6], dir: [0, 0, 1], per: st("d"), step: st("d"), sym: true, color: 0x4a74b8, l: lab("d") }); return H;
}
/* Streuung für die Palette (Varianten) */
export function palette(p) { const t = typById(p.sfType), o = [{ k: t.kurz + "_w", type: "pct", l: L2("Breite ±", "Width ±"), def: 12, max: 50 }]; if (!t.wd) o.push({ k: t.kurz + "_d", type: "pct", l: L2("Tiefe ±", "Depth ±"), def: 12, max: 50 }); o.push(t.hk === "f" ? { k: t.kurz + "_f", type: "int", l: L2("Höhe ±", "Height ±"), def: 1, max: 12 } : { k: t.kurz + "_h", type: "pct", l: L2("Höhe ±", "Height ±"), def: 15, max: 50 }); return o; }

/* Auswahl oben im Panel: erst die Obergruppe, dann der Style, dann der Gebäudetyp */
export function nav(p) {
  const N = [{ k: "era", art: "seg", opts: PARAMS[0].opts }]; if (!isSF(p)) return N;
  N.push({ k: "sfStyle", art: "karten", l: L2("Style", "Style"), opts: STYLES.map((s) => ({ v: s.id, l: s.name, d: s.desc, farben: ["hull", "hull2", "acc", "tech", "glow", "neon"].map((c) => (s.id === p.sfStyle ? p[FK(c)] : s.paletten[0].c[c])) })), fuss: L2("Weitere Styles folgen. Jeder Style hat dieselben Gebäudetypen, die Maße bleiben beim Wechsel erhalten.", "More styles will follow. Every style has the same building types, sizes stay the same when you switch.") });
  N.push({ k: "sfType", art: "raster", l: L2("Gebäudetyp", "Building type"), opts: TYPES.map((t) => ({ v: t.id, l: t.name, icon: t.icon })) }); return N;
}
