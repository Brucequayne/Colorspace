// ===== scifi/index.js · Sci-Fi-Zweig des Building Creators: Styles, Parameter, Aufbau (seit v0.3) =====
// Neuer Style = eigener Ordner mit { id, name, desc, paletten, bauteile(K), typen: { … } } und eine Zeile in STYLES.
// Jeder Style MUSS alle Typen aus types.js bauen können; fehlt einer, meldet das die Konsole und der Style wird nicht angeboten.
// Seit v0.34 gibt es zwei Bauweisen (sfBau): „baukasten“ = Liste einzelner Bauteile (plan.js, plaene.js, bau.js, Bedienung in baukasten.js) und „klassisch“ = feste Gebäude aus typen.js wie bis v0.33.
import { L2, tl, hash, hex2lin, clamp, rng } from "ac/core.js";
import { makeKit } from "ac/scifi/kit.js";
import { hullDa } from "ac/scifi/tex.js";
import { baue } from "ac/scifi/bau.js";
import { grundplan } from "ac/scifi/plaene.js";
import { saeubern, kopie, ausdehnung, wuerfleForm, val, kinder } from "ac/scifi/plan.js";
import { griffe, wahl, verbinde } from "ac/scifi/baukasten.js";
import { TYPES, typById, werte } from "ac/scifi/types.js";
import { retro80 } from "ac/scifi/retro80/index.js";
import { outsider } from "ac/scifi/outsider/index.js";
import { crossaint } from "ac/scifi/crossaint/index.js";
import { dystopian } from "ac/scifi/dystopian/index.js";
import { neoceo } from "ac/scifi/neoceo/index.js";

export const STYLES = [retro80, outsider, crossaint, dystopian, neoceo].filter((s) => { const f = TYPES.filter((t) => typeof s.typen[t.id] !== "function" || typeof s.stil !== "function"); if (f.length) console.error("Sci-Fi-Style " + s.id + ": es fehlen " + f.map((t) => t.id).join(", ")); return !f.length; });
export const styleById = (id) => STYLES.find((s) => s.id === id) || STYLES[0];
export const isSF = (p) => p.era === "scifi";

/* Farbplätze, für alle Styles gleich */
const FARBEN = [["hull", "Hülle", "Hull"], ["hull2", "Hülle, zweite Farbe", "Hull, second colour"], ["acc", "Akzent und Warnstreifen", "Accent and hazard stripes"], ["roof", "Dachflächen", "Roof surfaces"], ["tech", "Technik in den Fugen", "Machinery in the gaps"], ["metal", "Metall und Rohre", "Metal and pipes"], ["glass", "Glas", "Glass"], ["mark", "Nummern und Schrift", "Numbers and lettering"], ["ground", "Boden", "Ground"], ["dust", "Staub und Dreck", "Dust and dirt"], ["plant", "Pflanzen", "Plants"], ["water", "Wasser", "Water"], ["warm", "Licht: Fenster", "Light: windows"], ["glow", "Licht: Akzent", "Light: accent"], ["neon", "Licht: Schilder und Leuchtfeuer", "Light: signs and beacons"]];
const FK = (k) => "sfc_" + k;
export const GROUPS = [
  { id: "sfm", l: L2("Maße und Formen", "Size and shapes") },
  { id: "sfd", l: L2("Details für das ganze Gebäude", "Details for the whole building") },
  { id: "sfl", l: L2("Look: Farbwelt, Alter, Licht", "Look: colour world, age, light") },
  { id: "sfc", l: L2("Farben einzeln", "Individual colours"), closed: true }
];
const palOpts = []; STYLES.forEach((s) => s.paletten.forEach((q) => palOpts.push({ v: s.id + "." + q.id, l: L2(q.l.de + " (" + s.name.de + ")", q.l.en + " (" + s.name.en + ")"), s: s.id }))); palOpts.push({ v: "eigen", l: L2("Eigene Farben", "Own colours") });
const SF = (f) => (p) => isSF(p) && (!f || f(p));
/* Baukasten an? Eigener Plan (jemand hat Teile angefasst)? */
export const istBau = (p) => isSF(p) && (p.sfBau !== "klassisch" || !!styleById(p.sfStyle).nurBau);
export const eigen = (p) => istBau(p) && Array.isArray(p.sfPlan) && p.sfPlan.length > 0;
const P0 = STYLES[0].paletten[0];
export const PARAMS = [
  { k: "era", g: "hid", type: "select", l: L2("Epoche", "Era"), def: "gegenwart", opts: [{ v: "gegenwart", l: L2("Gegenwärtig / Historisch", "Contemporary / Historic") }, { v: "scifi", l: L2("Sci-Fi", "Sci-fi") }] },
  { k: "sfStyle", g: "hid", type: "select", l: L2("Style", "Style"), def: STYLES[0].id, opts: STYLES.map((s) => ({ v: s.id, l: s.name })) },
  { k: "sfType", g: "hid", type: "select", l: L2("Gebäudetyp", "Building type"), def: "wohnhaus", opts: TYPES.map((t) => ({ v: t.id, l: t.name })) }
];
TYPES.forEach((t) => t.params.forEach((d) => PARAMS.push(Object.assign({}, d, { k: t.kurz + "_" + d.k, g: "sfm", show: SF((p) => !eigen(p) && p.sfType === t.id && (!d.show || d.show(werte(p, t)))) }))));
const DETAIL = [["fen", "Fenster", "Windows"], ["wand", "Rippen, Platten und Linien", "Ribs, plates and lines"], ["anb", "Balkone und Kapseln", "Balconies and pods"], ["tek", "Technik und Rohre", "Machinery and pipes"], ["dach", "Dachaufbauten und Antennen", "Roof units and antennas"], ["sch", "Leuchtschilder", "Neon signs"], ["gru", "Pflanzen", "Plants"]];
PARAMS.push(
  { k: "sfBau", g: "hid", type: "select", l: L2("Bauweise", "Construction"), def: "baukasten", legacy: "klassisch", opts: [{ v: "baukasten", l: L2("Baukasten: jedes Teil einzeln", "Modular: every part on its own") }, { v: "klassisch", l: L2("Klassisch: aus einem Guss", "Classic: all in one") }] },
  { k: "sfPlan", g: "hid", type: "plan", l: L2("Bauteile", "Parts"), def: [], san: saeubern },
  { k: "sfVar", g: "hid", type: "range", l: L2("Abweichung der Variante", "Variation"), min: -1, max: 1, step: 0.01, def: 0, u: "" },
  { k: "sfWild", g: "sfm", type: "range", l: L2("Eigenwilligkeit der Form", "Quirkiness of the shape"), min: 0, max: 1, step: 0.01, def: 0.15, u: "", show: SF((p) => istBau(p) && !eigen(p)) },
  { k: "sfReset", g: "sfm", type: "action", l: L2("↺ Eigene Form verwerfen, zurück zu den Reglern", "↺ Discard own shape, back to the sliders"), def: 0, show: SF((p) => eigen(p)) },
  { k: "sfDet", g: "hid", type: "select", l: L2("Detailstufe", "Detail level"), def: "mid", opts: [{ v: "lo", l: L2("Niedrig", "Low") }, { v: "mid", l: L2("Mittel", "Medium") }, { v: "hi", l: L2("Hoch", "High") }] });
DETAIL.forEach((d) => PARAMS.push({ k: "sfg_" + d[0], g: "sfd", type: "range", l: L2(d[1], d[2]), min: 0, max: 2.5, step: 0.05, def: 1, u: "×", show: SF(istBau) }));
PARAMS.push(
  { k: "sfPal", g: "sfl", type: "select", l: L2("Farbwelt", "Colour world"), def: STYLES[0].id + "." + P0.id, opts: palOpts, show: SF() },
  { k: "sfWear", g: "sfl", type: "range", l: L2("Alter und Verschmutzung", "Age and dirt"), min: 0, max: 1, step: 0.05, def: 0.35, u: "", show: SF() },
  { k: "sfLit", g: "sfl", type: "range", l: L2("Beleuchtete Fenster", "Lit windows"), min: 0, max: 1, step: 0.01, def: 0.35, u: "", show: SF() },
  { k: "sfGlow", g: "sfl", type: "range", l: L2("Leuchtstärke", "Glow strength"), min: 0, max: 4, step: 0.05, def: 1, u: "", show: SF() },
  { k: "sfTex", g: "sfl", type: "select", l: L2("Texturauflösung", "Texture resolution"), def: "1024", opts: [["512", "512 px"], ["1024", "1024 px"], ["2048", "2048 px"]].map((o) => ({ v: o[0], l: L2(o[1], o[1]) })), show: SF() });
FARBEN.forEach((f) => PARAMS.push({ k: FK(f[0]), g: "sfc", type: "color", l: L2(f[1], f[2]), def: P0.c[f[0]], show: SF() }));
export const FARB_KEYS = FARBEN.map((f) => FK(f[0]));

function setPal(p, v) { const o = String(v).split("."), s = STYLES.find((q) => q.id === o[0]), q = s && s.paletten.find((e) => e.id === o[1]); if (!q) return; p.sfPal = v; FARBEN.forEach((f) => { p[FK(f[0])] = q.c[f[0]]; }); }
let LOOK = null;   /* Startwerte des Looks (Alter, Licht), die ein Style mitbringt; beim Verlassen gehen unveränderte Werte zurück (seit v0.35) */
/* Reaktion auf geänderte Werte; true = Panel neu zeichnen */
export function onParam(k, p) {
  if (k === "sfPal") { setPal(p, p.sfPal); return true; }
  if (k === "sfStyle") { const s = styleById(p.sfStyle); setPal(p, s.id + "." + s.paletten[0].id); if (s.start) { Object.assign(p, s.start); LOOK = s.start; } else if (LOOK) { Object.keys(LOOK).forEach((k) => { if (p[k] === LOOK[k]) p[k] = PARAMS.find((d) => d.k === k).def; }); LOOK = null; } return true; }
  if (FARB_KEYS.includes(k) && p.sfPal !== "eigen") { p.sfPal = "eigen"; return true; }
  if (k === "sfDet") { p.detail = "hi"; return true; }
  if (k === "sfType" || k === "sfBau") { p.sfPlan = []; p.sfVar = 0; wahl([]); return true; }
  return k === "era" || k === "sfPlan";
}
export const refit = (k) => k === "era" || k === "sfType" || k === "sfStyle" || k === "sfBau" || k === "sfReset";
export function action(k, p) { if (k !== "sfReset") return false; p.sfPlan = []; p.sfVar = 0; wahl([]); return true; }

/* Vorlagen: je Typ drei Größen, gelten für jeden Style. Style, Farben und Look bleiben beim Anklicken erhalten */
export const PRESETS = [];
TYPES.forEach((t) => t.presets.forEach((q, i) => { const v = { era: "scifi", sfType: t.id, sfPlan: [], sfVar: 0 }; t.params.forEach((d) => { v[t.kurz + "_" + d.k] = q[2][d.k] !== undefined ? q[2][d.k] : d.def; }); PRESETS.push({ id: "sf_" + t.id + "_" + (i + 1), l: L2(q[0], q[1]), v: v, keepAll: true, show: (p) => isSF(p) && p.sfType === t.id }); }));

/* ---------- Bauplan ---------- entweder der eigene (sfPlan) oder der Grundplan des Typs aus Reglern und Seed */
let PM = { k: "", P: null };
/* Styles aus geraden Riegeln: Klötze verschieben und strecken statt Schrägen und Rundungen (seit v0.35) */
function wildBeton(P, t, r, w) { if (t.a !== "koerper" || val(t, "h") < 2) return; const e = (0.3 + w) * (t.auf ? 1 : 0.4), k = kinder(P, t.id).length; const mv = (v, m) => Math.round((v || 0) * 100 + (r() - 0.5) * m * e * 100) / 100; if (t.auf && !k) { t.x = mv(t.x, t.w * 0.24); t.z = mv(t.z, t.d * 0.24); } if (!k) t.h = Math.round(Math.max(1.2, t.h * (1 + (r() - 0.4) * e * 0.5)) * 10) / 10; if (val(t, "fd") > 0.3) { t.pa = Math.round(r() * 80) / 100; t.ge = Math.round(r() * 100) / 100; if (r() < 0.4) t.fa = ["auto", "misch", "schlitz", "band", "raster", "lamellen"][Math.floor(r() * 6)]; } }
function verwildern(P, w, seed, nurBau) {   /* Form einzelner Teile nach Zufall ändern; w = 0 … 1 */
  P.forEach((t) => { const r = rng(hash(seed, t.id * 31 + 7)); if (r() > w * 0.8 || !/koerper|rund/.test(t.a)) return; if (nurBau) { wildBeton(P, t, r, w); return; } const alt = Object.assign({}, t); wuerfleForm(P, t.id, r); const eng = /tore|laeden/.test(val(alt, "eg")) && !alt.auf; if (eng || val(alt, "h") < 5) { ["dr", "vj"].forEach((k) => { delete t[k]; }); } if (kinder(P, t.id).length) { ["kv", "kr", "kh", "kl", "dr", "vj", "st"].forEach((k) => { if (alt[k] === undefined) delete t[k]; else t[k] = alt[k]; }); } ["kv", "kr", "kh", "kl"].forEach((k) => { if (t[k] < 0 && !alt.auf && !(alt.y > 0)) t[k] = Math.max(t[k], -1.5); }); if (alt.da !== undefined) { t.da = alt.da; if (alt.di !== undefined) t.di = alt.di; } if (alt.dh !== undefined) t.dh = alt.dh; t.s = alt.s; }); return P;
}
export function planVon(p) {
  const t = typById(p.sfType), s = styleById(p.sfStyle), q = werte(p, t), v = Math.abs(p.sfVar || 0), k = eigen(p) ? "e" + JSON.stringify(p.sfPlan) + "|" + v + (v ? "|" + p.seed : "") : [t.id, s.id, p.seed, p.sfWild, v, JSON.stringify(q)].join("|"); if (PM.k === k) return PM.P;
  let P = eigen(p) ? kopie(p.sfPlan) : grundplan(t.id, q, p.seed, s.id); if (!eigen(p) && p.sfWild > 0.005) verwildern(P, p.sfWild, p.seed, s.nurBau); if (v > 0.01) verwildern(P, v, hash(p.seed, 99), s.nurBau); PM = { k: k, P: P }; return P;
}
verbinde({ planVon: planVon, istBau: istBau });
const num = (n) => (Math.round(n * 10) / 10).toLocaleString("de-DE");
export function build(p, ctx) {
  const t = typById(p.sfType), s = styleById(p.sfStyle), q = werte(p, t), C = {}, det = p.sfDet === "lo" || (p.detail === "lo" && p.sfDet === "mid") ? 0 : p.sfDet === "hi" && !(ctx && ctx.palette) ? 2 : 1; FARBEN.forEach((f) => { C[f[0]] = hex2lin(p[FK(f[0])]); });
  C.plant2 = [C.plant[0] * 1.5, C.plant[1] * 1.25, C.plant[2] * 0.8]; C.bark = [0.09, 0.06, 0.04]; C.solar = [0.018, 0.028, 0.06]; const tx2 = Math.max(2048, +p.sfTex), schnell = ctx && ctx.quick && !((s.tex && s.tex.da) || hullDa)(p.sfWear, det === 2 ? tx2 : +p.sfTex, det === 2), tex = schnell ? 512 : det === 2 ? tx2 : +p.sfTex;
  if (istBau(p)) {
    const P = planVon(p), ges = {}; DETAIL.forEach((d) => { ges[d[0]] = p["sfg_" + d[0]]; }); const out = baue(P, { stil: s, C: C, seed: p.seed | 0, det: det, wear: p.sfWear, glow: p.sfGlow, lit: p.sfLit, texSize: tex, texFein: det === 2 && !schnell, ges: ges }), a = ausdehnung(P); out.meta.info = tl(t.name) + ": " + tl(L2(P.length + (P.length === 1 ? " Bauteil" : " Bauteile"), P.length + (P.length === 1 ? " part" : " parts"))) + ", " + num(a.x1 - a.x0) + " × " + num(a.z1 - a.z0) + " m"; return out;
  }
  const e = t.ext(q), K = makeKit({ seed: hash(p.seed | 0, TYPES.indexOf(t) + 1), lo: det === 0, fein: det === 2, C: C, wear: p.sfWear, glow: p.sfGlow, texSize: tex }); K.lit = p.sfLit;
  const gr = Math.max(e[0], e[1] / 2, e[2]) * 2; K.lodMin = clamp(gr * gr * 0.0016, 3, 220); K.eps = clamp(gr * 0.0004, 0.02, 0.12);
  const T = s.bauteile(K), info = s.typen[t.id](K, T, q), out = K.fertig(); out.meta.info = tl(t.name) + ": " + tl(info); return out;
}

/* Griffe: Breite, Tiefe, Höhe */
export function handles(p) {
  if (istBau(p)) { const G = griffe(planVon(p)); if (G || eigen(p)) return G || []; }
  const t = typById(p.sfType), q = werte(p, t), A = istBau(p) ? ausdehnung(planVon(p).filter((o) => o.a !== "platz" && o.a !== "mast")) : null, e = A ? [Math.max(A.x1, -A.x0), A.y1, Math.max(A.z1, -A.z0)] : t.ext(q), key = (k) => t.kurz + "_" + k, lab = (k) => t.params.find((d) => d.k === k).l, st = (k) => t.params.find((d) => d.k === k).step, H = [];
  H.push({ id: "floors", k: key(t.hk), pos: [0, e[1] + Math.max(0.5, e[1] * 0.03), 0], dir: [0, 1, 0], per: t.hz * (t.hs || 1) * (t.hk === "f" ? st("f") : 1), step: t.hk === "f" ? st("f") : t.hs || 1, sym: false, color: 0x4f9a5b, l: lab(t.hk) });
  const y = Math.min(e[1] * 0.5, 30); H.push({ id: "bays", k: key("w"), pos: [e[0] + 0.6, y, 0], dir: [1, 0, 0], per: st("w"), step: st("w"), sym: true, color: 0xc0574a, l: lab("w") });
  if (!t.wd) H.push({ id: "baysZ", k: key("d"), pos: [0, y, e[2] + 0.6], dir: [0, 0, 1], per: st("d"), step: st("d"), sym: true, color: 0x4a74b8, l: lab("d") }); return H;
}
/* Streuung für die Palette (Varianten) */
export function palette(p) { const VA = { k: "sfVar", type: "add", l: L2("Form der Teile ±", "Shape of the parts ±"), def: 0.35, max: 1 }; if (eigen(p)) return [VA]; const t = typById(p.sfType), o = (istBau(p) ? [VA] : []).concat([{ k: t.kurz + "_w", type: "pct", l: L2("Breite ±", "Width ±"), def: 12, max: 50 }]); if (!t.wd) o.push({ k: t.kurz + "_d", type: "pct", l: L2("Tiefe ±", "Depth ±"), def: 12, max: 50 }); o.push(t.hk === "f" ? { k: t.kurz + "_f", type: "int", l: L2("Höhe ±", "Height ±"), def: 1, max: 12 } : { k: t.kurz + "_h", type: "pct", l: L2("Höhe ±", "Height ±"), def: 15, max: 50 }); return o; }

/* Auswahl oben im Panel: erst die Obergruppe, dann der Style, dann der Gebäudetyp */
export function nav(p) {
  const N = [{ k: "era", art: "seg", opts: PARAMS[0].opts }]; if (!isSF(p)) return N;
  N.push({ k: "sfStyle", art: "karten", l: L2("Style", "Style"), opts: STYLES.map((s) => ({ v: s.id, l: s.name, d: s.desc, farben: ["hull", "hull2", "acc", "tech", "glow", "neon"].map((c) => (s.id === p.sfStyle ? p[FK(c)] : s.paletten[0].c[c])) })), fuss: L2("Weitere Styles folgen. Jeder Style hat dieselben Gebäudetypen, die Maße bleiben beim Wechsel erhalten.", "More styles will follow. Every style has the same building types, sizes stay the same when you switch.") });
  N.push({ k: "sfType", art: "raster", l: eigen(p) ? L2("Gebäudetyp (Wechsel ersetzt deine eigene Form)", "Building type (switching replaces your own shape)") : L2("Gebäudetyp", "Building type"), opts: TYPES.map((t) => ({ v: t.id, l: t.name, icon: t.icon })) }); if (!styleById(p.sfStyle).nurBau) N.push({ k: "sfBau", art: "klein", l: L2("Bauweise", "Construction"), opts: PARAMS.find((d) => d.k === "sfBau").opts });
  if (p.detail === "lo" && p.sfDet === "mid") p.sfDet = "lo";   /* alte Dateien mit „Einfach“ */
  N.push({ k: "sfDet", art: "klein", l: L2("Detailstufe (etwa halb, normal, doppelt so viele Dreiecke)", "Detail level (about half, normal, double the triangles)"), opts: PARAMS.find((d) => d.k === "sfDet").opts }); return N;
}
