// ===== fenster.js · Passagierfenster und Türen im Rumpf (seit Euro Flight Simulator v0.30) =====
// Wie der Array-Modifier in Blender: Eine Fensterreihe oder Tür-Reihe hat eine Anzahl, eine Startstelle und einen Abstand. Jede Öffnung
// schneidet (wie ein Boolean) ein Loch in den Rumpf. Fenster: Vertiefung mit Glas am Boden. Tür: Vertiefung mit dunklem Boden, darin
// sitzt die Tür als eigenes Teil, das sich in zwei Schritten öffnet (1. nach außen, 2. um ein Gelenk drehen).
//
// Modell (def.mdl):
//   m.fen  = [{ typ, n, z, dz, y, w, h, r, d, gap }]   z = Mitte des vordersten Fensters, die weiteren folgen im Abstand dz nach hinten (−z)
//   m.tuer = [{ typ, n, z, dz, y, w, h, r, d, fen, a: { o, u, t1, hg, hx, hz, w, t2 } }]
//   y = Höhe der Mitte, w/h = Breite/Höhe, r = Rundung der Ecken (0…1, 1 = halbe kleinere Seite), d = Tiefe des Schnitts,
//   gap (Fenster) = Mindestabstand zu Türen, fen (Tür) = kleines Fenster in der Tür.
//   Tür-Animation a: o/u = Schritt 1 nach außen/oben (m), t1 = Dauer Schritt 1 (s), hg = Gelenk "v" (vorne) oder "h" (hinten),
//   sl/sa/sh (v0.39.3) = Schritt 2 zusätzlich schieben: längs (+ nach vorne), nach außen, nach oben (m), gleichzeitig mit der Drehung,
//   hx = Gelenk-Abstand nach außen (m), hz = Gelenk-Abstand längs über die Türkante hinaus (m), w = Winkel Schritt 2 (°), t2 = Dauer (s).
// Türen haben Vorrang: Fenster, die einer Tür (plus gap) zu nahe kommen, entfallen.
//
// Der Schnitt ist ein Boolean entlang der Querachse (x): Der Rumpf speichert nur die linke Hälfte (x ≥ 0), die Öffnung ist eine runde Rechteck-Form
// in der Seitenansicht (z, y). Rumpf-Dreiecke, die zur Seite zeigen (|Normale.x| > 0,2), werden in der Seitenansicht gegen die Form geschnitten
// (Teile außerhalb bleiben, innen fällt weg). Der Rand der Form wird an jeder Dreieckskante unterteilt, damit Wand und Rumpf ohne Spalt aneinander
// passen. Danach wird alles gespiegelt (rechte Seite). Das Netz im Editor (m.body) bleibt unverändert.
import { dreiecke } from "ef/carmesh.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = (v) => Math.round(v * 100) / 100;
export const FEN_TYPEN = { airliner: { n: ["Airliner", "Airliner"], w: 0.27, h: 0.37, r: 0.8, d: 0.05, dz: 0.53, gap: 0.3 } };
export const TUER_STILE = { airliner: { n: ["Airliner", "Airliner"], w: 1.07, h: 1.93, r: 0.22, d: 0.13, fen: true, a: { o: 0.12, u: 0.04, t1: 1.2, hg: "v", hx: 0.32, hz: 0.06, w: 105, t2: 2.4 } } };
export const TUER_DICKE = 0.09;   /* Türblatt (m); der Schnitt ist mindestens 3 cm tiefer */
export const TUER_SPALT = 0.012;  /* Spalt rund um die Tür (m) */
const NX_MIN = 0.2;

export const fensterReihen = (m) => (m && Array.isArray(m.fen) ? m.fen : []);
export const tuerReihen = (m) => (m && Array.isArray(m.tuer) ? m.tuer : []);

/* ---------- Neue Reihe mit sinnvollen Werten aus der Rumpf-Größe ---------- */
function rumpfMasse(m) {
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, x1 = 0; m.body.p.forEach((q) => { z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); x1 = Math.max(x1, q[0]); });
  return { z0: z0, z1: z1, L: z1 - z0, yc: (y0 + y1) / 2, R: Math.max(0.3, (y1 - y0) / 2), x1: x1 };
}
export function neueFensterReihe(m, typ) {
  const T = FEN_TYPEN[typ] || FEN_TYPEN.airliner, B = rumpfMasse(m), n = Math.max(1, Math.floor(B.L * 0.62 / T.dz));
  return fenPruefen({ typ: typ || "airliner", n: n, z: r2(B.z1 - B.L * 0.17), dz: T.dz, y: r2(B.yc + B.R * 0.18), w: T.w, h: T.h, r: T.r, d: T.d, gap: T.gap });
}
export function neueTuerReihe(m, typ) {
  const T = TUER_STILE[typ] || TUER_STILE.airliner, B = rumpfMasse(m), h = r2(Math.min(T.h, B.R * 1.25)), w = r2(Math.min(T.w, h * 0.56));
  return tuerPruefen({ typ: typ || "airliner", n: 2, z: r2(B.z1 - B.L * 0.13), dz: r2(B.L * 0.68), y: r2(B.yc + B.R * 0.08), w: w, h: h, r: T.r, d: T.d, fen: T.fen, a: Object.assign({}, T.a) });
}
const num = (v, d, a, b) => { v = +v; return isFinite(v) ? clamp(v, a, b) : d; };
export function fenPruefen(q) {
  const T = FEN_TYPEN[q.typ] ? q.typ : "airliner", D = FEN_TYPEN[T];
  return { typ: T, n: Math.round(num(q.n, 10, 1, 120)), z: num(q.z, 0, -80, 80), dz: num(q.dz, D.dz, 0.1, 6), y: num(q.y, 3, -2, 15), w: num(q.w, D.w, 0.05, 2), h: num(q.h, D.h, 0.05, 2), r: num(q.r, D.r, 0, 1), d: num(q.d, D.d, 0.01, 0.3), gap: num(q.gap, D.gap, 0, 3) };
}
export function tuerPruefen(q) {
  const T = TUER_STILE[q.typ] ? q.typ : "airliner", D = TUER_STILE[T], a = q.a || {}, A = D.a;
  return { typ: T, n: Math.round(num(q.n, 1, 1, 12)), z: num(q.z, 0, -80, 80), dz: num(q.dz, 10, 0.5, 80), y: num(q.y, 3, -2, 15), w: num(q.w, D.w, 0.3, 4), h: num(q.h, D.h, 0.3, 4), r: num(q.r, D.r, 0, 1), d: num(q.d, D.d, TUER_DICKE + 0.03, 0.4), fen: q.fen == null ? D.fen : !!q.fen,
    a: { o: num(a.o, A.o, 0, 1.5), u: num(a.u, A.u, -0.5, 0.5), t1: num(a.t1, A.t1, 0.1, 10), hg: a.hg === "h" ? "h" : "v", hx: num(a.hx, A.hx, -0.5, 2), hz: num(a.hz, A.hz, -1, 2), w: num(a.w, A.w, -180, 180), sl: num(a.sl, 0, -5, 5), sa: num(a.sa, 0, -1, 3), sh: num(a.sh, 0, -3, 3), t2: num(a.t2, A.t2, 0.1, 10) } };
}
/* Alle Öffnungen in der Seitenansicht: Türen zuerst (Vorrang), dann Fenster mit Abstand zu Türen. Rechtecke { k: "tuer"|"fen", ri: Reihe, zc, yc, w, h, r, d, q } */
export function oeffnungen(m) {
  const T = [], F = [], ueber = (a, b, g) => Math.abs(a.zc - b.zc) < (a.w + b.w) / 2 + g && Math.abs(a.yc - b.yc) < (a.h + b.h) / 2 + g;
  tuerReihen(m).forEach((q, ri) => { for (let i = 0; i < q.n; i++) { const o = { k: "tuer", ri: ri, i: i, zc: q.z - i * q.dz, yc: q.y, w: q.w, h: q.h, r: q.r, d: q.d, q: q }; if (!T.some((b) => ueber(o, b, 0.05))) T.push(o); } });
  let weg = 0;
  fensterReihen(m).forEach((q, ri) => { const dz = Math.max(q.dz, q.w + 0.03); for (let i = 0; i < q.n; i++) { const o = { k: "fen", ri: ri, i: i, zc: q.z - i * dz, yc: q.y, w: q.w, h: q.h, r: q.r, d: q.d, q: q }; if (T.some((b) => ueber(o, b, q.gap))) { weg++; continue; } if (F.some((b) => ueber(o, b, 0.02))) continue; F.push(o); } });
  return { tueren: T, fenster: F, wegTuer: weg };
}
/* Runde Rechteck-Form (u = z, v = y), gegen den Uhrzeigersinn, gerade Stücke höchstens ~0,12 m lang (damit Wand und Boden der Rumpfform folgen) */
export function umriss(zc, yc, w, h, rf, nk) {
  const rr = clamp(rf, 0, 1) * Math.min(w, h) / 2, a = w / 2 - rr, b = h / 2 - rr, P = [], N = nk || 8, MAXL = 0.12;
  const C = [[a, b, 0], [-a, b, Math.PI / 2], [-a, -b, Math.PI], [a, -b, Math.PI * 1.5]];   /* Ecken: oben vorne (+z), oben hinten, unten hinten, unten vorne */
  const seg = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / MAXL)); for (let k = 1; k < n; k++) P.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); };
  C.forEach((c, ci) => {
    if (rr > 1e-4) for (let k = 0; k <= N; k++) { const t = c[2] + k / N * Math.PI / 2; P.push([zc + c[0] + Math.cos(t) * rr, yc + c[1] + Math.sin(t) * rr]); }
    else P.push([zc + c[0], yc + c[1]]);
    const n = C[(ci + 1) % 4], last = P[P.length - 1], nx = rr > 1e-4 ? [zc + n[0] + Math.cos(n[2]) * rr, yc + n[1] + Math.sin(n[2]) * rr] : [zc + n[0], yc + n[1]];
    seg(last, nx);
  });
  /* doppelte Punkte (Ecken ohne Rundung) entfernen */
  return P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
}

/* ---------- Seitenansicht des Rumpfs: Dreiecke, Raster, Höhe x(z, y) ---------- */
function rumpfDreiecke(body) {
  const T = [];
  body.f.forEach((f) => dreiecke(body, f).forEach((tr) => {
    const A = body.p[tr[0]], B = body.p[tr[1]], C = body.p[tr[2]], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return; nx /= l; ny /= l; nz /= l;
    T.push({ q: [A, B, C], f: f, n: [nx, ny, nz], w: nx * A[0] + ny * A[1] + nz * A[2], seite: Math.abs(nx) > NX_MIN && (A[0] + B[0] + C[0]) > 0.03,
      u0: Math.min(A[2], B[2], C[2]), u1: Math.max(A[2], B[2], C[2]), v0: Math.min(A[1], B[1], C[1]), v1: Math.max(A[1], B[1], C[1]) });
  }));
  return T;
}
class Raster {
  constructor(T) { this.c = 0.5; this.m = new Map(); T.forEach((t, i) => { if (!t.seite) return; for (let a = Math.floor(t.u0 / this.c); a <= Math.floor(t.u1 / this.c); a++) for (let b = Math.floor(t.v0 / this.c); b <= Math.floor(t.v1 / this.c); b++) { const k = a * 100003 + b; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(i); } }); this.T = T; }
  bei(u, v) { return this.m.get(Math.floor(u / this.c) * 100003 + Math.floor(v / this.c)) || []; }
  box(u0, v0, u1, v1) { const s = new Set(); for (let a = Math.floor(u0 / this.c); a <= Math.floor(u1 / this.c); a++) for (let b = Math.floor(v0 / this.c); b <= Math.floor(v1 / this.c); b++) (this.m.get(a * 100003 + b) || []).forEach((i) => s.add(i)); return s; }
  /* äußerste Rumpf-Oberfläche bei (z = u, y = v): { x, t } oder null */
  x(u, v) {
    let best = null; const E = 1e-7;
    this.bei(u, v).forEach((i) => {
      const t = this.T[i], [A, B, C] = t.q; if (u < t.u0 - E || u > t.u1 + E || v < t.v0 - E || v > t.v1 + E) return;
      const d = (B[2] - A[2]) * (C[1] - A[1]) - (C[2] - A[2]) * (B[1] - A[1]); if (Math.abs(d) < 1e-14) return;
      const l1 = ((u - A[2]) * (C[1] - A[1]) - (C[2] - A[2]) * (v - A[1])) / d, l2 = ((B[2] - A[2]) * (v - A[1]) - (u - A[2]) * (B[1] - A[1])) / d;
      if (l1 < -1e-6 || l2 < -1e-6 || l1 + l2 > 1 + 1e-6) return;
      const x = (t.w - t.n[1] * v - t.n[2] * u) / t.n[0]; if (!best || x > best.x) best = { x: x, t: t };
    });
    return best;
  }
}
/* ---------- Glatte Schattierung (v0.39.3) ----------
   Der Schnitt zerlegt den Rumpf rund um Türen und Fenster in viele schmale Dreiecke. Wer die Normalen aus diesen Splittern mittelt, bekommt Knitterfalten.
   Deshalb kommen sie vom unzerschnittenen Rumpf: je Ecke gemittelt (gleiche Regel wie glatt() in planemesh.js: Kanten über 35° bleiben scharf, Spiegelhälfte zählt mit),
   dazwischen linear – die Schattierung ist damit dieselbe, als wäre kein Loch da. */
function eckNormalen(T) {
  const M = new Map(), key = (p, s) => Math.round(p[0] * s * 2000) + "," + Math.round(p[1] * 2000) + "," + Math.round(p[2] * 2000), cos = Math.cos(35 * Math.PI / 180);
  T.forEach((t) => { const [A, B, C] = t.q, u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; t.fl = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    t.q.forEach((p) => [1, -1].forEach((s) => { const k = key(p, s); let l = M.get(k); if (!l) M.set(k, (l = [])); l.push([t.n[0] * s, t.n[1], t.n[2], t.fl]); })); });
  T.forEach((t) => { t.en = t.q.map((p) => { let x = 0, y = 0, z = 0; M.get(key(p, 1)).forEach((m) => { if (m[0] * t.n[0] + m[1] * t.n[1] + m[2] * t.n[2] >= cos) { x += m[0] * m[3]; y += m[1] * m[3]; z += m[2] * m[3]; } }); const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }); });
}
/* Normale des Rumpf-Dreiecks t an der Stelle (z = u, y = v) */
function normaleBei(t, u, v) {
  const [A, B, C] = t.q, d = (B[2] - A[2]) * (C[1] - A[1]) - (C[2] - A[2]) * (B[1] - A[1]); if (Math.abs(d) < 1e-14) return t.n;
  const l1 = clamp(((u - A[2]) * (C[1] - A[1]) - (C[2] - A[2]) * (v - A[1])) / d, 0, 1), l2 = clamp(((B[2] - A[2]) * (v - A[1]) - (u - A[2]) * (B[1] - A[1])) / d, 0, 1 - l1), l0 = 1 - l1 - l2, e = t.en, n = [0, 1, 2].map((k) => e[0][k] * l0 + e[1][k] * l1 + e[2][k] * l2), l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}
/* ---------- 2D: konvexes Vieleck P minus konvexes Vieleck Q (gegen den Uhrzeigersinn) → Liste konvexer Stücke ---------- */
function halb(P, a, b, aussen) {   /* Teil von P links (innen) bzw. rechts (außen) der Geraden a→b */
  const out = [], s = (p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * (aussen ? -1 : 1);
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], sp = s(p), sq = s(q);
    if (sp >= 0) out.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
const flaeche2 = (P) => { let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } return A / 2; };
function minus(P, Q) {
  const out = []; let rest = P, ccwP = flaeche2(P) > 0;
  for (let i = 0; i < Q.length && rest.length >= 3; i++) {
    const a = Q[i], b = Q[(i + 1) % Q.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) continue;
    const o = halb(rest, a, b, true); if (o.length >= 3 && Math.abs(flaeche2(o)) > 1e-10) out.push(o);
    rest = halb(rest, a, b, false); if (rest.length < 3 || Math.abs(flaeche2(rest)) < 1e-12) { rest = []; break; }
  }
  out.forEach((o) => { if ((flaeche2(o) > 0) !== ccwP) o.reverse(); });
  return out;
}
/* Strecke a→b (2D) mit allen Kanten der Dreiecke schneiden → Parameter t (0…1) */
function schnitte(a, b, T, ids) {
  const out = [], dx = b[0] - a[0], dy = b[1] - a[1];
  ids.forEach((i) => { const q = T[i].q; for (let k = 0; k < 3; k++) {
    const p = [q[k][2], q[k][1]], r = [q[(k + 1) % 3][2], q[(k + 1) % 3][1]], ex = r[0] - p[0], ey = r[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-14) continue;
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, s = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den;
    if (t > 1e-7 && t < 1 - 1e-7 && s > -1e-9 && s < 1 + 1e-9) out.push(t);
  } });
  out.sort((x, y) => x - y); return out.filter((t, i) => i === 0 || t - out[i - 1] > 1e-7);
}
const dunkler = (c, k) => { const n = parseInt(String(c || "#d9dadc").slice(1), 16); if (isNaN(n)) return "#9a9c9f"; const f = (s) => Math.round(((n >> s) & 255) * k).toString(16).padStart(2, "0"); return "#" + f(16) + f(8) + f(0); };
/* Fläche als Dreiecke mit gewünschter Normalen-Richtung */
function tri(out, a, b, c, want, fp, nn) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (Math.hypot(n[0], n[1], n[2]) < 1e-12) return; const vor = n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0; out.push({ q: vor ? [a, b, c] : [a, c, b], f: fp, n: nn && (vor ? nn : [nn[0], nn[2], nn[1]]) });
}

/* ---------- Rumpf mit Öffnungen (linke Hälfte als Dreiecke) und Türen ---------- */
const CACHE = new Map();
export function hatOeffnungen(m) { return fensterReihen(m).length > 0 || tuerReihen(m).length > 0; }
export function rumpfMitOeffnungen(m) {
  const key = JSON.stringify([m.body, m.fen || null, m.tuer || null]); let c = CACHE.get(key);
  if (c) return c;
  c = baue(m); CACHE.set(key, c); if (CACHE.size > 6) CACHE.delete(CACHE.keys().next().value);
  return c;
}
function baue(m) {
  const T = rumpfDreiecke(m.body); eckNormalen(T); const R = new Raster(T), O = oeffnungen(m), out = [], tueren = [], fehl = { fen: 0, tuer: 0 };
  /* Stücke je Seiten-Dreieck (2D in z, y), anfangs das ganze Dreieck */
  const stueck = new Map();
  const schneide = (Q, i) => {
    const t = T[i]; let L = stueck.get(i); if (!L) { L = [t.q.map((p) => [p[2], p[1]])]; stueck.set(i, L); }
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; Q.forEach((p) => { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]); });
    const neu = []; L.forEach((P) => { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; P.forEach((p) => { a0 = Math.min(a0, p[0]); a1 = Math.max(a1, p[0]); b0 = Math.min(b0, p[1]); b1 = Math.max(b1, p[1]); });
      if (a1 < u0 || a0 > u1 || b1 < v0 || b0 > v1) { neu.push(P); return; } minus(P, Q).forEach((x) => neu.push(x)); });
    stueck.set(i, neu);
  };
  const loch = (o, wandF, bodenF) => {
    const Q0 = umriss(o.zc, o.yc, o.w, o.h, o.r, o.k === "tuer" ? 6 : 8), mid = R.x(o.zc, o.yc);
    if (!mid || Q0.some((p) => !R.x(p[0], p[1]))) return null;
    const ids = R.box(o.zc - o.w / 2 - 0.01, o.yc - o.h / 2 - 0.01, o.zc + o.w / 2 + 0.01, o.yc + o.h / 2 + 0.01), Q = [];
    for (let k = 0; k < Q0.length; k++) { const a = Q0[k], b = Q0[(k + 1) % Q0.length]; Q.push(a); schnitte(a, b, T, ids).forEach((s) => Q.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s])); }
    ids.forEach((i) => schneide(Q, i));
    const fp = mid.t.f, W = Object.assign({}, fp, wandF || { c: dunkler(fp.c, 0.86), t: "" }), Bf = bodenF, d = o.d, au = Q.map((p) => { const h = R.x(p[0], p[1]); return [h ? h.x : mid.x, p[1], p[0]]; }), inn = au.map((p) => [p[0] - d, p[1], p[2]]);
    for (let k = 0; k < Q.length; k++) { const j = (k + 1) % Q.length, mu = (Q[k][0] + Q[j][0]) / 2, mv = (Q[k][1] + Q[j][1]) / 2, want = [0, o.yc - mv, o.zc - mu]; tri(out, au[k], au[j], inn[j], want, W); tri(out, au[k], inn[j], inn[k], want, W); }
    const ci = [mid.x - d, o.yc, o.zc]; for (let k = 0; k < Q.length; k++) tri(out, ci, inn[k], inn[(k + 1) % Q.length], [1, 0, 0], Bf);
    return { mid: mid, fp: fp };
  };
  O.tueren.forEach((o) => {
    const L = loch(o, { c: "#3B3F45", r: 0.7, m: 0.15, t: "" }, { c: "#17191C", r: 0.95, m: 0, t: "" }); if (!L) { fehl.tuer++; return; }
    tueren.push(tuerBlatt(o, R, L.fp));
  });
  O.fenster.forEach((o) => { if (!loch(o, null, { c: "#1A242C", r: 0.06, m: 0.55, t: "win" })) fehl.fen++; });
  /* Rumpf: unberührte Flächen wie bisher, geschnittene Dreiecke aus ihren Stücken (x aus der Ebene des Dreiecks) */
  T.forEach((t, i) => {
    const L = stueck.get(i); if (!L) { out.push({ q: t.q.map((p) => p.slice()), f: t.f, n: t.en }); return; }
    L.forEach((P) => { const Q3 = P.map((p) => [(t.w - t.n[1] * p[1] - t.n[2] * p[0]) / t.n[0], p[1], p[0]]); const Nn = P.map((p) => normaleBei(t, p[0], p[1])); for (let k = 1; k < Q3.length - 1; k++) out.push({ q: [Q3[0], Q3[k], Q3[k + 1]], f: t.f, n: [Nn[0], Nn[k], Nn[k + 1]] }); });
  });
  const voll = []; out.forEach((t) => { voll.push(t); const r = t.q.map((v) => [-v[0], v[1], v[2]]); const s = t.n && t.n.map((v) => [-v[0], v[1], v[2]]); voll.push({ q: [r[0], r[2], r[1]], f: t.f, n: s && [s[0], s[2], s[1]] }); });
  return { tris: voll, tueren: tueren, fehl: fehl, wegTuer: O.wegTuer, n: { fen: O.fenster.length - fehl.fen, tuer: O.tueren.length - fehl.tuer } };
}
/* Türblatt: folgt der Rumpf-Oberfläche (Ringe von der Kante zur Mitte), Dicke TUER_DICKE nach innen, Spalt rundum, optional kleines Fenster */
function tuerBlatt(o, R, fp) {
  const g = TUER_SPALT, w = o.w - 2 * g, h = o.h - 2 * g, rr = clamp((o.r * Math.min(o.w, o.h) / 2 - g) / Math.max(1e-3, Math.min(w, h) / 2), 0, 1), U = umriss(o.zc, o.yc, w, h, rr, 6), J = 5, rings = [], tris = [];
  const Nb = (p, s) => { const h = R.x(p[2], p[1]), n = h ? normaleBei(h.t, p[2], p[1]) : [1, 0, 0]; return s ? [-n[0], -n[1], -n[2]] : n; };
  const X = (u, v, d0) => { const hh = R.x(u, v); return [(hh ? hh.x : R.x(o.zc, o.yc).x) - (d0 || 0), v, u]; };
  for (let j = 0; j < J; j++) { const s = 1 - j / J; rings.push(U.map((p) => X(o.zc + (p[0] - o.zc) * s, o.yc + (p[1] - o.yc) * s))); }
  const c = X(o.zc, o.yc), P = Object.assign({}, fp, { t: "" }), t0 = TUER_DICKE, innen = (p) => [p[0] - t0, p[1], p[2]], N = U.length;
  for (let j = 0; j < J; j++) for (let k = 0; k < N; k++) {
    const k2 = (k + 1) % N, a = rings[j][k], b = rings[j][k2];
    if (j < J - 1) { const cc = rings[j + 1][k2], d = rings[j + 1][k], na = Nb(a), nb = Nb(b), nc = Nb(cc), nd = Nb(d), um = (n) => [-n[0], -n[1], -n[2]]; tri(tris, a, b, cc, [1, 0, 0], P, [na, nb, nc]); tri(tris, a, cc, d, [1, 0, 0], P, [na, nc, nd]); tri(tris, innen(a), innen(b), innen(cc), [-1, 0, 0], P, [um(na), um(nb), um(nc)]); tri(tris, innen(a), innen(cc), innen(d), [-1, 0, 0], P, [um(na), um(nc), um(nd)]); }
    else { tri(tris, a, b, c, [1, 0, 0], P, [Nb(a), Nb(b), Nb(c)]); tri(tris, innen(a), innen(b), innen(c), [-1, 0, 0], P, [Nb(a, 1), Nb(b, 1), Nb(c, 1)]); }
  }
  for (let k = 0; k < N; k++) { const k2 = (k + 1) % N, a = rings[0][k], b = rings[0][k2], mu = (a[2] + b[2]) / 2, mv = (a[1] + b[1]) / 2, want = [0, mv - o.yc, mu - o.zc]; tri(tris, a, b, innen(b), want, P); tri(tris, a, innen(b), innen(a), want, P); }
  if (o.q.fen) {   /* kleines Fenster oben in der Tür */
    const fw = Math.min(0.22, w * 0.3), fh = Math.min(0.27, h * 0.16), fy = o.yc + h * 0.2, F = umriss(o.zc, fy, fw, fh, 0.7, 6), fc = X(o.zc, fy, -0.005), WIN = { c: "#1A242C", r: 0.06, m: 0.55, t: "win" };
    const FP = F.map((p) => X(p[0], p[1], -0.005)); for (let k = 0; k < FP.length; k++) tri(tris, fc, FP[k], FP[(k + 1) % FP.length], [1, 0, 0], WIN);
  }
  /* Gelenk: an der vorderen (v) oder hinteren (h) Türkante, auf halber Höhe, hx außerhalb der Oberfläche, hz über die Kante hinaus */
  const A = o.q.a, vorn = A.hg !== "h", ze = o.zc + (vorn ? 1 : -1) * o.w / 2, xe = X(ze - (vorn ? 1 : -1) * 0.02, o.yc)[0];
  return { tris: tris, H: [xe + A.hx, o.yc, ze + (vorn ? 1 : -1) * A.hz], sg: vorn ? -1 : 1, a: A, ri: o.ri, zc: o.zc, yc: o.yc, w: o.w, h: o.h };
}
/* Öffnungs-Stand aus der Zeit seit „öffnen“ (s): 0 = zu, Schritt 1 bis t1, danach Schritt 2 bis t1 + t2 */
export function tuerStand(D, zeit) { const A = D.a, s1 = clamp(zeit / A.t1, 0, 1), s2 = clamp((zeit - A.t1) / A.t2, 0, 1), e = (x) => x * x * (3 - 2 * x); return [e(s1), e(s2)]; }
export const tuerDauer = (D) => D.a.t1 + D.a.t2;
/* Knoten stellen: node sitzt am Gelenk (plus Schritt 1), das Türblatt ist um −Gelenk versetzt. sx = rechte Seite (gespiegelt) */
export function tuerStellen(node, D, s1, s2, sx) {
  const A = D.a, k = sx ? -1 : 1;
  node.position.set(k * (D.H[0] + A.o * s1 + (A.sa || 0) * s2), D.H[1] + A.u * s1 + (A.sh || 0) * s2, D.H[2] + (A.sl || 0) * s2);
  node.rotation.set(0, k * D.sg * A.w * Math.PI / 180 * s2, 0);
}
export const tuerTris = (D, sx) => {
  const o = [-D.H[0], -D.H[1], -D.H[2]], mv = (v) => [v[0] + o[0], v[1] + o[1], v[2] + o[2]];
  return D.tris.map((t) => { const q = t.q.map(mv); if (!sx) return { q: q, f: t.f, n: t.n }; const r = q.map((v) => [-v[0], v[1], v[2]]), s = t.n && t.n.map((v) => [-v[0], v[1], v[2]]); return { q: [r[0], r[2], r[1]], f: t.f, n: s && [s[0], s[2], s[1]] }; });
};
