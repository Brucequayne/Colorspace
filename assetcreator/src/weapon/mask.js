// ===== weapon/mask.js · Mal-Raster des Weapon Creators (seit v0.22) =====
// Seitenansicht der Waffe als Raster: 1 Zelle = 5 mm, 480 × 380 Zellen = 2,4 m × 1,9 m (X nach vorn, Y nach oben, Boden = 0).
// Jede Zelle trägt eine Farbklasse: 0 leer, 1 Körper (blau), 2 Magazin/Griff (grün), 3 Lauf (rot), 4 Schaft/Armlehne (gelb), 5 Optik (pink).
// Gespeichert wird das Raster als Lauflängen-Text ("a1523b12c…": Buchstabe = Klasse, Zahl = Anzahl), damit Rückgängig und Projektdatei klein bleiben.
import { L2 } from "ac/core.js";

export const GW = 480, GH = 380, CELL = 0.005, GX0 = -0.6;
export const CLS = [
  null,
  { id: 1, k: "body", col: "#3f78d8", l: L2("Körper", "Body"), hint: L2("Allgemeine Form der Waffe (Gehäuse, Schlitten, Verschluss)", "General shape of the weapon (housing, slide, receiver)") },
  { id: 2, k: "grip", col: "#35a853", l: L2("Magazin / Griff", "Magazine / grip"), hint: L2("Pistolengriff und/oder Magazin", "Pistol grip and/or magazine") },
  { id: 3, k: "barrel", col: "#d9453b", l: L2("Lauf", "Barrel"), hint: L2("Lauf, Rohr, Mündung: die Höhe der Fläche ist der Durchmesser", "Barrel, tube, muzzle: the height of the area is the diameter") },
  { id: 4, k: "stock", col: "#e3b723", l: L2("Schaft / Armlehne", "Stock / arm rest"), hint: L2("Schulterstütze, Armauflage, Handschutz", "Shoulder stock, arm rest, handguard") },
  { id: 5, k: "optic", col: "#e05db5", l: L2("Optik", "Optics"), hint: L2("Zielfernrohr, Rotpunkt, Visier", "Scope, red dot, sights") }
];
export const HUMAN_HAND = [0.42, 1.18];   /* Hand der Silhouette (m), an der die Vorlagen eingehängt werden */

export function emptyMask() { return new Uint8Array(GW * GH); }
export function encode(m) {
  let s = "", last = m[0], n = 0;
  for (let i = 0; i < m.length; i++) { if (m[i] === last) n++; else { s += String.fromCharCode(97 + last) + n; last = m[i]; n = 1; } }
  return s + String.fromCharCode(97 + last) + n;
}
export function decode(s) {
  const m = emptyMask(); let i = 0; const L = m.length;
  String(s || "").replace(/([a-f])(\d+)/g, (_, c, n) => { const k = +n, v = c.charCodeAt(0) - 97; if (i < L && v) m.fill(v, i, Math.min(L, i + k)); i += k; return ""; });
  return m;
}
/* Zelle (ix, iy) → Meter und zurück. Zeile 0 ist unten (Boden) */
export const cx2m = (ix) => GX0 + (ix + 0.5) * CELL, cy2m = (iy) => (iy + 0.5) * CELL;
export const m2cx = (x) => (x - GX0) / CELL, m2cy = (y) => y / CELL;

/* Flächen füllen (Koordinaten in Metern) */
export function fillPoly(m, cls, pts) {
  let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
  const j0 = Math.max(0, Math.floor(m2cy(y0))), j1 = Math.min(GH - 1, Math.ceil(m2cy(y1))), n = pts.length / 2;
  for (let j = j0; j <= j1; j++) {
    const y = cy2m(j), xs = [];
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n, ya = pts[a * 2 + 1], yb = pts[b * 2 + 1];
      if ((ya <= y && yb > y) || (yb <= y && ya > y)) xs.push(pts[a * 2] + (y - ya) / (yb - ya) * (pts[b * 2] - pts[a * 2]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil(m2cx(xs[k]) - 0.5)), i1 = Math.min(GW - 1, Math.floor(m2cx(xs[k + 1]) - 0.5));
      for (let i = i0; i <= i1; i++) m[j * GW + i] = cls;
    }
  }
}
export function fillRect(m, cls, x0, y0, x1, y1) { fillPoly(m, cls, [x0, y0, x1, y0, x1, y1, x0, y1]); }
export function fillEllipse(m, cls, cx, cy, rx, ry) {
  const pts = []; for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; pts.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); }
  fillPoly(m, cls, pts);
}

/* Vorlagen je Waffentyp (Maße in cm: x von hinten nach vorn, y von unten nach oben). hand = Griffmitte, sie wird an die Hand der Silhouette gesetzt.
   Typ: r = Rechteck (x0 y0 x1 y1), p = Vieleck (x y x y …), e = Ellipse (cx cy rx ry). Reihenfolge = Malreihenfolge */
export const TEMPLATES = {
  pistol: { hand: [3.4, 6], p: [
    [1, "p", 1.2, 10.2, 19.5, 10.2, 19.5, 13.8, 1.2, 14.1],
    [1, "p", 2, 10.2, 19.5, 10.2, 19.5, 8.6, 11, 8.6, 9.5, 9.6, 2, 9.8],
    [2, "p", 1.3, 10.1, 7.0, 10.1, 5.2, 0, -0.4, 0.3],
    [3, "r", 19.5, 11.1, 20.8, 12.9]] },
  taser: { hand: [3.6, 5], p: [
    [1, "p", 0, 6.6, 13, 6.6, 13, 11.2, 1.5, 11.8],
    [2, "p", 1, 6.7, 7, 6.7, 5.6, 0, 0, 0.5],
    [3, "r", 13, 7.6, 17.5, 10.4]] },
  sniper: { hand: [29.5, 7], p: [
    [4, "p", 0, 6, 0, 17.5, 11, 17.8, 31, 15.5, 31, 9.5, 19, 8.6, 8, 6.2],
    [1, "r", 31, 12.4, 56, 17.6],
    [2, "r", 37, 6.2, 45, 12.4],
    [2, "p", 28, 12, 32.4, 12, 31, 2.5, 26.6, 3],
    [4, "r", 56, 10.6, 82, 14.2],
    [3, "r", 56, 14.2, 113, 16],
    [3, "r", 113, 13.5, 119, 16.7],
    [5, "r", 34, 18, 60, 21.8]] },
  lmg: { hand: [33.5, 6], p: [
    [4, "p", 0, 6, 0, 18, 10, 19.3, 24, 18.5, 24, 10.5, 10, 7],
    [1, "r", 24, 9.6, 64, 19.6],
    [2, "p", 30.5, 10, 35.8, 10, 34.4, 0.5, 29.2, 1],
    [2, "r", 44, -1.5, 57, 9.6],
    [3, "r", 64, 12.2, 88, 19.2],
    [3, "r", 88, 14.8, 102, 16.8],
    [3, "r", 102, 14.2, 106, 17.4],
    [5, "r", 28, 19.6, 36, 21.8]] },
  smg: { hand: [15.5, 5], p: [
    [4, "p", 0, 11, 0, 15.2, 12, 15.8, 12, 12],
    [1, "r", 12, 9, 36, 16],
    [2, "p", 13.5, 9.2, 19.7, 9.2, 18.2, 0, 12, 0.6],
    [2, "r", 24.5, -11.5, 29.5, 9.2],
    [3, "r", 36, 11.4, 45, 13.6],
    [5, "r", 19, 16.2, 27, 19.6]] },
  ar: { hand: [28.7, 7], p: [
    [4, "p", 0, 9, 0, 19.5, 6, 19, 6, 10.5],
    [4, "p", 6, 14.4, 22, 14.7, 22, 17.6, 6, 17.4],
    [1, "r", 22, 13, 47, 19],
    [1, "p", 22, 9.5, 40, 9.5, 42, 13, 22, 13],
    [2, "p", 27, 12.6, 32, 12.6, 30.6, 2, 25.4, 2.6],
    [2, "p", 35, 12.6, 41, 12.6, 43, 3, 39.5, 0.5],
    [4, "r", 47, 13.4, 72, 19.4],
    [3, "r", 72, 15.2, 86, 17.2],
    [3, "r", 86, 14.8, 90.5, 17.6],
    [5, "r", 26, 19.6, 40, 23.2]] },
  rocket: { hand: [40.2, 4], p: [
    [3, "r", 8, 12, 108, 24],
    [4, "p", 0, 13, 0, 25, 10, 24.4, 10, 13.6],
    [1, "p", 32, 8, 56, 8, 56, 12, 32, 12],
    [2, "p", 38, 8.2, 43, 8.2, 41.6, -3, 36.4, -2.6],
    [2, "p", 70, 8, 75, 8, 74, -1, 69, -1],
    [5, "r", 30, 24, 40, 29],
    [5, "r", 88, 24, 92, 28]] },
  minigun: { hand: [18, 5], p: [
    [1, "r", 0, 12, 8, 22],
    [1, "r", 8, 10, 40, 24],
    [3, "r", 40, 12, 90, 22],
    [2, "p", 15, 10, 21.5, 10, 20.5, 0, 14, 0.5],
    [2, "r", 26, 0, 40, 10],
    [4, "r", 14, 24, 17, 29],
    [4, "r", 31, 24, 34, 29],
    [4, "r", 14, 29, 34, 32]] }
};

/* Vorlage als Raster: die Griffmitte wird auf die Hand der Silhouette gelegt */
export function templateMask(type, into) {
  const T = TEMPLATES[type] || TEMPLATES.ar, m = into || emptyMask(), ox = HUMAN_HAND[0] - T.hand[0] / 100, oy = HUMAN_HAND[1] - T.hand[1] / 100;
  T.p.forEach((q) => {
    const cls = q[0], k = q[1], a = q.slice(2).map((v, i) => v / 100 + (i % 2 ? oy : ox));
    if (k === "r") fillRect(m, cls, a[0], a[1], a[2], a[3]); else if (k === "p") fillPoly(m, cls, a); else fillEllipse(m, cls, a[0], a[1], a[2] - ox + 0, a[3] - oy + 0);
  });
  return m;
}
export const templateText = (type) => encode(templateMask(type));

/* Rasterteile für die Mal-Fläche: Begrenzungsrahmen der bemalten Zellen (in Zellen) oder null */
export function bboxOf(m) {
  let x0 = GW, x1 = -1, y0 = GH, y1 = -1;
  for (let j = 0; j < GH; j++) for (let i = 0, o = j * GW; i < GW; i++) if (m[o + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  return x1 < 0 ? null : { x0: x0, x1: x1, y0: y0, y1: y1 };
}
