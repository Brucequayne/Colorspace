// ===== core.js · Namensraum, Texte (L2), Zufall, Farben, Editor-Register =====
export const AC = { lang: "de", VERSION: "0.34", stamp: "" };
export function L2(de, en) { return { de: de, en: en }; }
export function tl(v) { return v && typeof v === "object" ? (v[AC.lang] || v.de) : v; }
const TX = {};
export function addTexts(o) { Object.assign(TX, o); }
export function t(k) { const v = TX[k]; return v ? (v[AC.lang] || v.de) : k; }
export function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }
export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }

/* Zufall: gleicher Startwert = gleicher Baum */
export function rng(seed) {
  let s = (seed | 0) + 0x6D2B79F5;
  const r = function () { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.sign = () => r() * 2 - 1;
  return r;
}

/* Farben: im Editor als sRGB-Hex, im Netz (Viewport und GLB) als lineare Werte, wie es der glTF-Standard verlangt */
export function srgb2lin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
export function hex2lin(hex) {
  const h = String(hex || "#808080").replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16) || 0;
  return [srgb2lin(((n >> 16) & 255) / 255), srgb2lin(((n >> 8) & 255) / 255), srgb2lin((n & 255) / 255)];
}

/* Editor-Register: jeder Editor liegt in einer Datei unter editors/ und meldet sich hier an */
export const EDITORS = [];
export function registerEditor(def) { if (!EDITORS.some((e) => e.id === def.id)) EDITORS.push(def); }
export function editorById(id) { return EDITORS.find((e) => e.id === id) || null; }
export function defaultsOf(ed) { const o = {}; ed.params.forEach((p) => { o[p.k] = Array.isArray(p.def) ? p.def.slice() : p.def; }); return o; }
/* Fremde Werte (Autospeicher, Projektdatei) auf das Schema des Editors zurechtstutzen */
export function sanitize(ed, src) {
  const o = defaultsOf(ed);
  if (!src || typeof src !== "object") return o;
  ed.params.forEach((p) => {
    const v = src[p.k]; if (v === undefined) return;
    if (p.san) { o[p.k] = p.san(v); return; }   /* eigene Prüfung des Editors (seit v0.34, Sci-Fi: Bauteile) */
    if (p.type === "strokes") { if (Array.isArray(v)) o[p.k] = v.filter((q) => q && Array.isArray(q.d) && q.d.length === 3).slice(0, 4000); return; }
    if (p.type === "cells") { if (Array.isArray(v)) o[p.k] = v.filter((q) => Array.isArray(q) && q.length === 2 && isFinite(q[0]) && isFinite(q[1])).map((q) => [Math.round(clamp(+q[0], -40, 40)), Math.round(clamp(+q[1], -40, 40))]).slice(0, 3000); return; }   /* Raster-Zellen (seit v0.20, Grundriss) */
    if (p.type === "points") { if (Array.isArray(v)) o[p.k] = v.filter((q) => Array.isArray(q) && q.length === 3 && q.every((x) => isFinite(+x))).slice(0, p.maxN || 12).map((q) => q.map((x, i) => Math.round(clamp(+x, p.lo[i], p.hi[i]) * 1000) / 1000)); return; }   /* frei setzbare 3D-Punkte (seit v0.26, Tree Creator: Ankerpunkte) */
    if (p.type === "hidden") { const n = +v; if (isFinite(n)) o[p.k] = Math.round(clamp(n, 0, 99)); return; }
    if (p.type === "mask") { if (typeof v === "string" && v.length < 120000 && /^[a-f0-9]*$/.test(v)) o[p.k] = v; return; }   /* Mal-Raster als Lauflängen-Text (seit v0.22, Weapon Creator) */
    if (p.type === "range" || p.type === "seed") { const n = +v; if (isFinite(n)) o[p.k] = p.type === "seed" ? Math.round(clamp(n, 1, 999999)) : clamp(n, p.min, p.max); }
    else if (p.type === "select") { if (p.opts.some((q) => q.v === v)) o[p.k] = v; }
    else if (p.type === "bool") o[p.k] = !!v;
    else if (p.type === "color") { if (/^#[0-9a-fA-F]{6}$/.test(v)) o[p.k] = v; }
  });
  /* legacy (seit v0.20): Wert für ältere Projektdateien und eigene Vorlagen, in denen der Schalter noch fehlt (damit sie gleich aussehen wie vorher) */
  ed.params.forEach((p) => { if (p.legacy !== undefined && src[p.k] === undefined) o[p.k] = p.legacy; });
  return o;
}

/* Ganzzahl-Hash: eigener Zufallsstrom je Bauteil (seit v0.12 hier zentral) */
export function hash(a, b) { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h | 0; }
