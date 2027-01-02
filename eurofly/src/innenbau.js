// ===== innenbau.js · Prozedurale Innenräume: Aufteilung, Kabine, Frachtraum (seit Euro Flight Simulator v0.64) =====
// Alles entsteht aus dem Flugzeugmodell (def.mdl): Querschnitte des Rumpfs, Fensterreihen, Türen und die Cockpitscheiben (Flächen mit t = "win").
// aufteilung(d) rechnet nur (Böden, Sitze, Gänge, Bereiche zum Laufen), kabineBauen(A) macht daraus Netze. Das Cockpit baut cockpit.js.
// Koordinaten wie im Modell: +z = Bug, +y = oben, +x = links (rechts ist −x). Farben und Cockpit-Änderungen stehen in def.inn = { farben: {…}, cp: {…} }.
//   Arten: „pax“ (Reihen mit Gang), „klein“ (kein Gang, nicht begehbar), „truppe“ (Militär: Klappsitze längs), „fracht“ (keine Sitze)
import * as THREE from "three";
import { L2, clamp } from "ef/core.js";
import { dreiecke } from "ef/carmesh.js";
import { oeffnungen, tuerStellen } from "ef/fenster.js";

/* ---------- Farben ---------- */
export const FARBEN = { wand: "#E4E1DA", decke: "#F1EFEA", boden: "#3B4657", gang: "#46536A", sitz: "#33507A", kopf: "#D98E5F", cock: "#7F868D", brett: "#3A3F46", cboden: "#33373C", csitz: "#4A3F38", leiste: "#FFE4BC" };
export const FARB_MIL = { wand: "#8F958E", decke: "#9AA09A", boden: "#5A5F5C", gang: "#666B68", sitz: "#A04A32", kopf: "#7A3B2A", cock: "#6E756F", brett: "#33383A", cboden: "#383C3B", csitz: "#4C5147", leiste: "#C8D8B8" };
export const FARB_KEYS = ["wand", "decke", "boden", "gang", "sitz", "kopf", "leiste", "cock", "brett", "cboden", "csitz"];
export const FARB_N = { wand: L2("Wände", "Walls"), decke: L2("Decke", "Ceiling"), boden: L2("Boden", "Floor"), gang: L2("Gang", "Aisle"), sitz: L2("Sitze", "Seats"), kopf: L2("Kopfstützen", "Headrests"), leiste: L2("Lichtleiste", "Light strip"), cock: L2("Cockpit: Wände", "Cockpit: walls"), brett: L2("Cockpit: Instrumente", "Cockpit: panels"), cboden: L2("Cockpit: Boden", "Cockpit: floor"), csitz: L2("Cockpit: Sitze", "Cockpit: seats") };
const HEX = /^#[0-9a-f]{6}$/i;
export function farbenVon(d, art) { const o = Object.assign({}, art === "truppe" || art === "fracht" ? FARB_MIL : FARBEN), e = d.inn && d.inn.farben || {}; FARB_KEYS.forEach((k) => { if (HEX.test(e[k] || "")) o[k] = e[k]; }); return o; }

/* ---------- Netz-Baukasten: harte Kanten, Farbe je Fläche ---------- */
const CC = new Map(), farbe = (c) => { if (Array.isArray(c)) return c; let q = CC.get(c); if (!q) { const k = new THREE.Color(c); q = [k.r, k.g, k.b]; CC.set(c, q); } return q; };
export const ton = (c, k) => { const q = farbe(c); return [q[0] * k, q[1] * k, q[2] * k]; };
export class Netz {
  constructor() { this.B = {}; this.M = null; this.v = new THREE.Vector3(); }
  kanal(k) { k = k || "m"; return this.B[k] || (this.B[k] = { p: [], c: [] }); }
  pkt(a) { if (!this.M) return a; const v = this.v.set(a[0], a[1], a[2]).applyMatrix4(this.M); return [v.x, v.y, v.z]; }
  tri(a, b, c, f, k) { const B = this.kanal(k), q = farbe(f); [a, b, c].forEach((p) => { p = this.pkt(p); B.p.push(p[0], p[1], p[2]); B.c.push(q[0], q[1], q[2]); }); }
  /* konvexes Vieleck; zu = Punkt, zu dem die Vorderseite zeigt */
  vieleck(P, f, zu, k) {
    if (P.length < 3) return; let nx = 0, ny = 0, nz = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); }
    if (nx * nx + ny * ny + nz * nz < 1e-14) return; if (zu) { const c = P[0]; if ((zu[0] - c[0]) * nx + (zu[1] - c[1]) * ny + (zu[2] - c[2]) * nz < 0) P = P.slice().reverse(); }
    for (let i = 1; i < P.length - 1; i++) this.tri(P[0], P[i], P[i + 1], f, k);
  }
  quad(a, b, c, d, f, zu, k) { this.vieleck([a, b, c, d], f, zu, k); }
  /* Quader um die Mitte; o: { rx, ry, rz, k: Kanal, t: oben schmaler (Anteil in x), tz: oben schmaler in z, sz: oben verschoben in z } */
  box(x, y, z, w, h, d, f, o) {
    o = o || {}; const W = w / 2, H = h / 2, D = d / 2, T = (o.t == null ? 1 : o.t) * W, TZ = (o.tz == null ? 1 : o.tz) * D, s = o.sz || 0; let P = [[-W, -H, -D], [W, -H, -D], [W, -H, D], [-W, -H, D], [-T, H, -TZ + s], [T, H, -TZ + s], [T, H, TZ + s], [-T, H, TZ + s]];
    if (o.rx || o.ry || o.rz) { const e = new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0), v = new THREE.Vector3(); P = P.map((p) => { v.set(p[0], p[1], p[2]).applyEuler(e); return [v.x, v.y, v.z]; }); }
    P = P.map((p) => [p[0] + x, p[1] + y, p[2] + z]); const q = (a, b, c, e, g) => { this.tri(P[a], P[b], P[c], g, o.k); this.tri(P[a], P[c], P[e], g, o.k); };
    q(4, 7, 6, 5, f); q(0, 1, 2, 3, o.u || f); q(3, 2, 6, 7, f); q(1, 0, 4, 5, f); q(2, 1, 5, 6, f); q(0, 3, 7, 4, f);
  }
  /* Profil (Punkte [a, b]) entlang einer Achse ziehen: achse "z": a = x, b = y · achse "x": a = z, b = y */
  profil(P, s0, s1, f, o) {
    o = o || {}; const X = o.achse === "x", m = (p, s) => (X ? [s, p[1], p[0]] : [p[0], p[1], s]); let cx = 0, cy = 0; P.forEach((p) => { cx += p[0] / P.length; cy += p[1] / P.length; });
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[1] - a[1], ny = a[0] - b[0], s = nx * (mx - cx) + ny * (my - cy) > 0 ? 1 : -1; if (Math.hypot(nx, ny) < 1e-6) continue; this.quad(m(a, s0), m(b, s0), m(b, s1), m(a, s1), o.ff ? o.ff(i) : f, m([mx + nx * s * 9, my + ny * s * 9], (s0 + s1) / 2), o.k); }
    if (!o.offen) { const lo = Math.min(s0, s1), hi = Math.max(s0, s1); this.vieleck(P.map((p) => m(p, lo)), o.kappe || f, m([cx, cy], lo - 9), o.k); this.vieleck(P.map((p) => m(p, hi)), o.kappe || f, m([cx, cy], hi + 9), o.k); }
  }
  zyl(x, y, z, r, l, n, f, o) { o = o || {}; const P = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; P.push([Math.cos(a) * r, Math.sin(a) * r]); } const alt = this.M, e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)).setPosition(x, y, z); this.M = alt ? alt.clone().multiply(e) : e; this.profil(P, -l / 2, l / 2, f, { k: o.k, kappe: o.kappe }); this.M = alt; }
  mit(M, fn) { const a = this.M; this.M = a ? a.clone().multiply(M) : M; fn(); this.M = a; }
  geo(k) { const B = this.B[k || "m"]; if (!B || !B.p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(B.c, 3)); g.computeVertexNormals(); return g; }
}
export const verschoben = (x, y, z, ry) => { const m = new THREE.Matrix4(); if (ry) m.makeRotationY(ry); return m.setPosition(x, y, z); };

/* ---------- Rumpf-Querschnitte ---------- */
export class Rumpf {
  constructor(body) { this.b = body; this.T = []; this.C = new Map(); body.f.forEach((f) => dreiecke(body, f).forEach((t) => this.T.push(t.map((i) => body.p[i])))); this.z0 = 1e9; this.z1 = -1e9; body.p.forEach((p) => { this.z0 = Math.min(this.z0, p[2]); this.z1 = Math.max(this.z1, p[2]); }); }
  schnitt(z) {
    const k = Math.round(z * 50); let s = this.C.get(k); if (s) return s; z = k / 50 + 1e-4; const S = []; let y0 = 1e9, y1 = -1e9;
    for (const t of this.T) { let P = null; for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if ((a[2] - z) * (b[2] - z) < 0) { const u = (z - a[2]) / (b[2] - a[2]), q = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); if (P) S.push([P, q]); else P = q; } } }
    s = { S: S, y0: y0, y1: y1 }; this.C.set(k, s); return s;
  }
  /* halbe Breite außen auf Höhe y */
  hx(y, z) { const s = this.schnitt(z); let x = 0; for (const [a, b] of s.S) if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) x = Math.max(x, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); return x; }
  oben(z) { return this.schnitt(z).y1; }
  unten(z) { return this.schnitt(z).y0; }
}

/* ---------- Aufteilung ---------- */
/* Sitze nebeneinander je Kabinenbreite (Innenmaß), z. B. B-250: 3 + 3 mit einem Gang */
const BLOECKE = { 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [2, 4, 2], 9: [3, 3, 3], 10: [3, 4, 3] };
const SB = 0.46, GANG = 0.46;
export function aufteilung(d) {
  const m = d.mdl, b = m.body, R = new Rumpf(b), O = oeffnungen(m), seats = Math.max(0, Math.round(d.seats || 0));
  /* Cockpitscheiben */
  const W = b.f.filter((f) => f.t === "win"), wp = []; W.forEach((f) => { const q = f.v.map((i) => b.p[i]), n = normale(q), c = mitte(q); wp.push({ f: f, q: q, n: n, c: c }); });
  const L = R.z1 - R.z0, zm = (R.z0 + R.z1) / 2, ymB = R.oben(zm) - R.unten(zm), klein = ymB < 2.1, vorn = wp.filter((w) => w.n[2] > 0.35 && w.c[0] < 0.95), vv = (vorn.length ? vorn : wp);
  let zf, yg, yo; if (vv.length) { const nah = vv.slice().sort((p, q) => Math.abs(p.c[0] - 0.45) - Math.abs(q.c[0] - 0.45)).slice(0, Math.max(2, Math.ceil(vv.length * 0.45))); zf = nah.reduce((a, w) => a + w.c[2], 0) / nah.length; yg = Math.min(...vv.map((w) => Math.min(...w.q.map((p) => p[1])))); yo = Math.max(...vv.map((w) => Math.max(...w.q.map((p) => p[1])))); }
  else { zf = R.z1 - Math.min(4, L * 0.1); yo = R.oben(zf) - 0.1; yg = yo - 0.45; }
  const auge = { x: 0, y: Math.max(yg + 0.16, (yg + yo) / 2 + 0.02), z: zf - (klein ? 0.62 : 0.74) }, dach = R.oben(auge.z) - (klein ? 0.05 : 0.09); auge.y = Math.min(auge.y, dach - (klein ? 0.13 : 0.2));
  const winZ = wp.length ? Math.min(...wp.map((w) => Math.min(...w.q.map((p) => p[2])))) : auge.z - 0.6, gross = O.tueren.filter((o) => o.h > 1.35), fenN = O.fenster.length;
  /* Kabinenboden = Unterkante der Türen, sonst unter den Fenstern */
  let yF = gross.length ? Math.min(...gross.map((o) => o.yc - o.h / 2)) : fenN ? O.fenster[0].yc - 0.98 : R.unten(zm) + ymB * 0.3; if (klein) yF = R.unten(zm) + 0.13;
  const tw = klein ? 0.045 : ymB > 5 ? 0.17 : 0.12, mil = !klein && fenN * 2 < Math.max(30, seats) * 0.25, art = !seats ? "fracht" : klein ? "klein" : mil ? "truppe" : "pax";
  const yK = klein ? yF : Math.max(yF, auge.y - 1.2), stufe = yK - yF < 0.07 ? 0 : yK - yF, zc = klein ? auge.z - 0.52 : Math.min(auge.z - (stufe > 1.5 ? 1.7 : 1.2), winZ - 0.12);
  /* hinteres Ende: solange man noch stehen kann */
  let zA = R.z0; { const h = klein ? 1.0 : 1.9, bm = R.hx(yF + 0.15, zm); for (let z = zm; z > R.z0; z -= 0.1) { if (R.oben(z) - tw - yF < h || R.unten(z) > yF + 0.06 || R.hx(yF + 0.1, z) < Math.max(klein ? 0.4 : 0.62, bm * 0.42)) break; zA = z; } }
  const wand = (y, z) => Math.max(0.05, R.hx(y, z) - tw), yC = (z) => (klein ? R.oben(z) - 0.06 : Math.min(R.oben(z) - (mil || art === "fracht" ? 0.16 : 0.24), yF + (art === "fracht" || art === "truppe" ? 9 : ymB > 5 ? 2.55 : 2.32)));
  const A = { d: d, R: R, O: O, art: art, klein: klein, mil: mil || art === "fracht", tw: tw, yF: yF, yK: yK, stufe: stufe, zc: zc, zA: zA, zK: R.z1 - 0.4, auge: auge, yg: yg, zf: zf, winZ: winZ, scheiben: wp, wand: wand, decke: yC, sitze: [], reihen: [], gaenge: [], lauf: [], zonen: [], tueren: gross, luken: O.tueren.filter((o) => o.h <= 1.35), fenster: O.fenster, farben: farbenVon(d, art), seats: seats, breite: ymB > 5 };
  A.sx = clamp(R.hx(auge.y - 0.15, auge.z) * 0.36, klein ? 0.27 : 0.4, 0.56);   /* Abstand der Pilotensitze von der Mitte */
  const run = stufe > 1.2 ? stufe * 0.8 : stufe ? Math.ceil(stufe / 0.23) * 0.26 : 0; A.zs = zc - run - 0.02; A.run = run;
  if (art === "pax") paxReihen(A); else if (art === "klein") kleinReihen(A); else if (art === "truppe") truppe(A); else fracht(A);
  laufbereiche(A); return A;
}
function normale(P) { let x = 0, y = 0, z = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; x += (p[1] - q[1]) * (p[2] + q[2]); y += (p[2] - q[2]) * (p[0] + q[0]); z += (p[0] - q[0]) * (p[1] + q[1]); } const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
const mitte = (P) => [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length);

function paxReihen(A) {
  const z0 = A.zs, W = A.wand(A.yF + 0.62, (z0 + A.zA) / 2) * 2, S = A.seats; let nMax = 2; for (const n in BLOECKE) { const B = BLOECKE[n]; if (n * SB + (B.length - 1) * GANG + 0.06 <= W) nMax = Math.max(nMax, +n); }
  /* Bereiche ohne Sitze: Türen, dazu Küche und Waschraum vorne und hinten */
  const zu = A.tueren.map((o) => [o.zc + o.w / 2 + 0.16, o.zc - o.w / 2 - 0.16]).sort((a, b) => b[0] - a[0]), len = z0 - A.zA, kueche = len > 14 ? 0.95 : 0.0;
  const vorne = zu.find((q) => q[0] > z0 - 3.2), hinten = zu.slice().reverse().find((q) => q[1] < A.zA + 3.4);
  let a = vorne ? Math.min(z0, vorne[1]) : z0 - 0.15, e = hinten ? Math.max(A.zA, hinten[0]) : A.zA + 0.1; const K = [];
  if (kueche) { K.push({ t: "vorn", z0: a, z1: a - kueche }); a -= kueche + 0.04; const platz = hinten ? hinten[1] - A.zA : 0; if (hinten && platz > 0.75) K.push({ t: "hinten", z0: hinten[1], z1: Math.max(A.zA, hinten[1] - Math.min(platz, 1.6)) }); else { K.push({ t: "hinten", z0: e + kueche, z1: e }); e += kueche + 0.04; } }
  else if (!hinten) e = Math.max(e, A.zA + 0.15);
  const frei = []; let z = a; zu.filter((q) => q[0] < a - 0.2 && q[1] > e + 0.2).forEach((q) => { frei.push([z, q[0]]); z = q[1]; }); frei.push([z, e]); A.kueche = K;
  const passt = (p, R) => frei.reduce((n, f) => n + Math.max(0, Math.floor((f[0] - f[1] - 0.12) / p + 1e-6)), 0) >= R;
  let n = nMax; for (let k = Math.max(2, nMax - 2); k <= nMax; k++) { if (passt(0.8, Math.ceil(S / k))) { n = k; break; } } if (nMax === 6 && n < 6) n = 6;   /* schmale Jets bleiben bei 3 + 3 */
  const Rn = Math.ceil(S / n); let lo = 0.4, hi = 1.25; for (let i = 0; i < 30; i++) { const p = (lo + hi) / 2; if (passt(p, Rn)) lo = p; else hi = p; } const p = lo, B = BLOECKE[n];
  const sb = clamp((W - (B.length - 1) * 0.5 - 0.08) / n, SB, 0.53), gb = clamp((W - n * sb - 0.06) / (B.length - 1), GANG, 0.75), X = []; let x = W / 2 - 0.03; B.forEach((k, bi) => { for (let i = 0; i < k; i++) { x -= sb; X.push({ x: x + sb / 2, b: bi, i: i, k: k }); } if (bi < B.length - 1) { A.gaenge.push({ x: x - gb / 2, w: gb }); x -= gb; } });
  const links = Math.max(...X.map((q) => q.x)), rand = W / 2 - 0.03 - links - sb / 2; if (Math.abs(rand) > 1e-3) X.forEach((q) => { q.x += rand / 2; });
  let r = 0, s = 0; for (const f of frei) { const k = Math.min(Rn - r, Math.floor((f[0] - f[1] - 0.12) / p + 1e-6)), rest = (f[0] - f[1]) - k * p; for (let i = 0; i < k; i++) { const zr = f[0] - Math.min(rest * 0.6, 0.35) - p * (i + 0.62), R = { z: zr, nr: ++r, n: 0 }; for (const q of X) { if (s >= S) break; A.sitze.push({ x: q.x, y: A.yF, z: zr, ry: 0, r: r, b: q.b, i: q.i, k: q.k }); s++; R.n++; } A.reihen.push(R); } }
  A.pitch = p; A.sb = sb; A.anord = B.join("-"); A.frei = frei; A.X = X; A.paxW = W;
}
function kleinReihen(A) {
  const S = A.seats, z0 = A.zc - 0.2, z1 = A.zA + 0.2, W = A.wand(A.yF + 0.4, (z0 + z1) / 2) * 2; let n = 2; if ((z0 - z1) / Math.ceil(S / 2) < 0.68) n = 3; const Rn = Math.ceil(S / n), p = Math.min(1.0, (z0 - z1) / Rn), sb = Math.min(0.48, (W - 0.06) / n - (n === 2 ? 0.08 : 0)); let s = 0;
  for (let r = 0; r < Rn; r++) for (let i = 0; i < n && s < S; i++, s++) A.sitze.push({ x: n === 2 ? (i ? -1 : 1) * (W / 2 - sb / 2 - 0.03) : (1 - i) * (sb + 0.01), y: A.yF, z: z0 - p * (r + 0.55), ry: 0, r: r + 1, b: i, i: 0, k: 1 }); A.pitch = p; A.sb = sb; A.anord = n === 2 ? "1-1" : "1-1-1"; A.kueche = [];
}
/* Militär: Klappsitze an den Wänden, bei Bedarf eine doppelte Reihe in der Mitte */
function truppe(A) {
  const z0 = A.zs - 0.5, z1 = A.zA + 0.6, S = A.seats, sb = 0.5, tuer = A.tueren.map((o) => [o.zc + o.w / 2 + 0.2, o.zc - o.w / 2 - 0.2]), P = []; for (let z = z0 - sb / 2; z > z1; z -= sb) if (!tuer.some((q) => z < q[0] && z > q[1])) P.push(z); A.kueche = []; A.sb = sb; A.pitch = sb;
  const sp = S <= P.length * 2 ? 2 : 4, je = Math.ceil(S / sp); let s = 0; const mz = []; for (let z = z0 - 1.1; z > z1 && mz.length < P.length; z -= sb) mz.push(z);
  for (let i = 0; i < Math.max(P.length, mz.length) && s < S; i++) for (let k = 0; k < sp && s < S; k++) { const wd = k < 2, z = (wd ? P : mz)[i]; if (z == null) continue; const sd = k % 2 ? -1 : 1, xw = wd ? A.wand(A.yF + 0.5, z) - 0.06 : 0.0; A.sitze.push({ x: wd ? sd * (xw - 0.2) : sd * 0.24, y: A.yF, z: z, ry: wd ? -sd * Math.PI / 2 : sd * Math.PI / 2, r: i + 1, b: k, i: 0, k: 1, truppe: true }); s++; }
  A.anord = sp === 2 ? "2 × längs" : "4 × längs"; A.mitteReihe = sp === 4; { const w = A.wand(A.yF + 0.5, (z0 + z1) / 2); A.dienst = [sp === 4 ? (0.5 + w - 0.5) / 2 + 0.05 : 0]; }
  const zh = Math.min(...A.sitze.map((q) => q.z)) - 0.9; if (zh - z1 > 3) frachtPlaetze(A, zh, z1, 0);   /* hinter den Sitzen bleibt Platz für Fracht */
}
/* Frachtraum: Plätze für Container bzw. Paletten, links bleibt ein Weg zum Durchlaufen */
function fracht(A) {
  const z0 = A.zs - (A.klein ? 0.15 : 0.9), z1 = A.zA + (A.klein ? 0.2 : 0.5), zm = (z0 + z1) / 2; A.kueche = []; const weg = A.klein ? 0 : 0.62; frachtPlaetze(A, z0, z1, weg); A.weg = weg;
  A.wegX = 0; if (weg) { const w = A.wand(A.yF + 0.3, zm); A.wegX = w - weg / 2 - 0.05; }
}
function frachtPlaetze(A, z0, z1, weg) {
  const zm = (z0 + z1) / 2, W = (A.wand(A.yF + 0.35, zm) - (A.art === "truppe" ? 0.6 : 0)) * 2; A.fracht = [];
  const sp = W - weg > 4.3 ? 2 : 1, bx = sp === 2 ? Math.min(2.44, (W - weg - 0.35) / 2) : Math.min(3.1, W - weg - 0.16), lz = A.klein ? 0.8 : W < 3 ? 1.2 : 1.6; A.cw = bx; A.cl = lz;
  for (let z = z0 - lz / 2; z > z1 + lz / 2 - 0.05; z -= lz + (A.klein ? 0.05 : 0.14)) { if (A.tueren.some((o) => Math.abs(o.zc - z) < (o.w + lz) / 2 + 0.1 && o.zc > z0 - 1.6)) continue; const w = A.wand(A.yF + 0.3, z), top = A.decke(z) - A.yF; for (let i = 0; i < sp; i++) { const x = sp === 1 ? (weg ? -w + bx / 2 + 0.06 : 0) : weg ? -w + bx * (i + 0.5) + 0.08 + i * 0.12 : (i ? 1 : -1) * (bx / 2 + 0.06); if (Math.abs(x) + bx / 2 > w + 0.05) continue; let h = A.klein ? 0.55 : clamp(top - 0.35, 0.8, 2.9); while (h > 0.6 && A.wand(A.yF + h, z) < Math.abs(x) + bx / 2 - 0.02) h -= 0.05; A.fracht.push({ x: x, z: z, w: bx, h: h, l: lz }); } }
}
/* Bereiche, in denen man laufen kann: { x0, x1, z0 (vorne), z1 (hinten), y0, y1 } mit linearer Höhe von vorne nach hinten; Körperbreite ist schon abgezogen */
function laufbereiche(A) {
  const L = A.lauf, r = 0.2, D = (x0, x1, z0, z1, y0, y1) => { if (x1 - x0 >= -1e-6 && z0 > z1) L.push({ x0: x0, x1: x1, z0: z0, z1: z1, y0: y0, y1: y1 == null ? y0 : y1 }); }; if (A.klein) return;
  D(-0.06, 0.06, A.auge.z - 0.18, A.zc - 0.05, A.yK);   /* zwischen den Pilotensitzen */
  { const w = Math.min(A.wand(A.yK + 0.3, A.zc + 0.4) - r, 0.55); D(-w, w, A.auge.z - 0.72, A.zc + r * 0.9, A.yK); D(-0.1, 0.1, A.zc + 0.4, A.zc - 0.15, A.yK); }
  if (A.stufe) D(-0.12, 0.12, A.zc + 0.02, A.zc - A.run - 0.1, A.yK, A.yF);
  const breit = (z0, z1) => { const w = Math.min(A.wand(A.yF + 0.5, z0 - 0.05), A.wand(A.yF + 0.5, z1 + 0.05), A.wand(A.yF + 1.6, (z0 + z1) / 2) + 0.05) - r - 0.03; D(-w, w, z0, z1, A.yF); };
  if (A.art === "pax") {
    A.tueren.forEach((o) => breit(Math.min(A.zs, o.zc + o.w / 2 + 0.1), Math.max(A.zA + 0.15, o.zc - o.w / 2 - 0.1))); const e = A.zA + 0.25; A.gaenge.forEach((g) => D(g.x - Math.max(0, g.w / 2 - r), g.x + Math.max(0, g.w / 2 - r), A.zs, e, A.yF));
    if (A.tueren.length === 0 || A.tueren[0].zc < A.zs - 1.4) { const g = A.gaenge[0]; D(Math.min(-0.12, g ? g.x : 0), Math.max(0.12, g ? g.x : 0), A.zs + 0.02, A.zs - 0.3, A.yF); } if (A.gaenge.length > 1) D(A.gaenge[A.gaenge.length - 1].x, A.gaenge[0].x, A.zs, A.zs - 0.35, A.yF);
    A.kueche.forEach((k) => { if (k.t === "hinten") D(-0.3, 0.3, k.z0, k.z1 + 0.1, A.yF); });
  } else if (A.art === "truppe") { const w = A.wand(A.yF + 0.5, (A.zs + A.zA) / 2); breit(A.zs, A.zs - 0.9); if (A.mitteReihe) [1, -1].forEach((s) => { const x0 = 0.5 + r, x1 = w - 0.5 - r; D(Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), A.zs, A.zA + 0.3, A.yF); }); else D(-w + 0.5 + r, w - 0.5 - r, A.zs, A.zA + 0.3, A.yF); breit(A.zA + 1.0, A.zA + 0.25); }
  else { breit(A.zs, A.zs - 0.8); D(A.wegX - 0.1, A.wegX + 0.1, A.zs, A.zA + 0.3, A.yF); breit(A.zA + 0.5, A.zA + 0.2); }
}
/* Fußhöhe an der Stelle (x, z) oder null, wenn dort kein Weg ist */
export function wegHoehe(A, x, z, y) { let b = null; for (const q of A.lauf) { if (x < q.x0 - 1e-4 || x > q.x1 + 1e-4 || z > q.z0 || z < q.z1) continue; const h = q.y0 + (q.y1 - q.y0) * (q.z0 - z) / (q.z0 - q.z1); if (y == null) { if (b == null || h > b) b = h; } else if (Math.abs(h - y) < 0.4 && (b == null || Math.abs(h - y) < Math.abs(b - y))) b = h; } return b; }

/* ---------- Kabine bauen ---------- */
/* Fensterring: n Punkte einer runden Rechteckform, in Bezugswinkeln, bei denen das Rechteck außen herum genau seine Ecken trifft */
const NR = 16; const RING = Array.from({ length: NR }, (_, i) => { const a = i / NR * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = Math.SQRT2; return { r: [Math.sign(c) * Math.sqrt(Math.abs(c)), Math.sign(s) * Math.sqrt(Math.abs(s))], e: [clamp(c * q, -1, 1), clamp(s * q, -1, 1)] }; }).map((q) => { const k = 0.93; q.r = [clamp(q.r[0] * 1, -1, 1) * k + (1 - k) * Math.sign(q.r[0]) * Math.abs(q.r[0]), q.r[1]]; return q; });
export function kabineBauen(A) {
  const N = new Netz(), F = A.farben, yF = A.yF, W = (y, z) => A.wand(y, z), T = { netz: N, tueren: [], blenden: [], lampen: [] }, zv = A.klein ? A.zc : A.zs, zh = A.zA, mil = A.mil, B = A.breite, mz = (z) => [0, yF + 1, z];
  /* Stellen längs: Fenster- und Türkanten, dazwischen höchstens 0,7 m */
  const oben = (z) => A.decke(z), luft = 0.055, FE = A.fenster.filter((o) => o.zc + o.w / 2 < A.zc - 0.02 && o.zc - o.w / 2 > zh + 0.02), TU = A.tueren.concat(A.luken).filter((o) => o.zc + o.w / 2 < A.zc - 0.01 && o.zc - o.w / 2 > zh + 0.01), z = new Set([A.zc, zh]);
  FE.forEach((o) => { z.add(o.zc + o.w / 2 + luft); z.add(o.zc - o.w / 2 - luft); }); TU.forEach((o) => { z.add(o.zc + o.w / 2 + 0.01); z.add(o.zc - o.w / 2 - 0.01); }); let Z = [...z].filter((v) => v <= A.zc + 1e-6 && v >= zh - 1e-6).sort((p, q) => q - p); Z = Z.filter((v, i) => i === 0 || Z[i - 1] - v > 0.004 || v === zh);
  { const V = [Z[0]]; for (let i = 1; i < Z.length; i++) { const a = Z[i - 1], b = Z[i], n = Math.max(1, Math.ceil((a - b) / 0.7)); for (let k = 1; k <= n; k++) V.push(a + (b - a) * k / n); } Z = V; }
  /* Höhen: gemeinsam für die ganze Wand, damit keine Spalten entstehen */
  const yT = (zz) => (mil ? Math.min(oben(zz), A.R.oben(zz) - A.tw - 0.02) : Math.min(oben(zz) - (A.klein ? 0.12 : 0.16), A.R.oben(zz) - A.tw)), yMax = Math.max(...Z.map(yT)), Y = new Set([yF]); for (let y = yF + (A.klein ? 0.25 : 0.35); y < yMax - 0.08; y += A.klein ? 0.3 : 0.42) Y.add(y);
  FE.forEach((o) => { Y.add(o.yc - o.h / 2 - luft); Y.add(o.yc + o.h / 2 + luft); }); TU.forEach((o) => { Y.add(Math.max(yF, o.yc - o.h / 2 - 0.01)); Y.add(o.yc + o.h / 2 + 0.01); }); const fest = new Set(); FE.concat(TU).forEach((o) => { [o.yc - o.h / 2 - luft, o.yc + o.h / 2 + luft, Math.max(yF, o.yc - o.h / 2 - 0.01), o.yc + o.h / 2 + 0.01].forEach((v) => fest.add(v)); });
  let YY = [...Y].sort((p, q) => p - q); YY = YY.filter((v, i) => fest.has(v) || v === yF || (!YY.some((u, j) => j !== i && fest.has(u) && Math.abs(u - v) < 0.12))); YY = YY.filter((v, i) => i === 0 || v - YY[i - 1] > 0.003); YY.push(1e9);
  /* Wandbreite wie sie die Wandflächen wirklich haben: zwischen den Stützstellen gerade (sonst entstehen am Fensterrand feine Spalten) */
  const WL = (y, zz) => { let i = 0; while (i < Z.length - 2 && Z[i + 1] > zz + 1e-9) i++; let k = 0; while (k < YY.length - 2 && YY[k + 1] < y - 1e-9) k++; const ya = YY[k], yb = Math.min(YY[k + 1], yMax), u = clamp((Z[i] - zz) / (Z[i] - Z[i + 1]), 0, 1), v = yb - ya > 1e-6 ? clamp((y - ya) / (yb - ya), 0, 1) : 0, l = (z0) => W(ya, z0) + (W(yb, z0) - W(ya, z0)) * v; return l(Z[i]) + (l(Z[i + 1]) - l(Z[i])) * u; };
  const yy = (i, zz) => Math.min(YY[i], yT(zz)), P = (s, y, zz, dx) => [s * (W(y, zz) - (dx || 0)), y, zz], offen = (za, zb, ya, yb, L, r) => L.find((o) => (za + zb) / 2 < o.zc + o.w / 2 + r && (za + zb) / 2 > o.zc - o.w / 2 - r && (ya + yb) / 2 < o.yc + o.h / 2 + r && (ya + yb) / 2 > o.yc - o.h / 2 - r);
  for (const s of [1, -1]) {
    for (let i = 0; i < Z.length - 1; i++) { const za = Z[i], zb = Z[i + 1], zm = (za + zb) / 2; for (let k = 0; k < YY.length - 1; k++) {
      const a0 = yy(k, za), a1 = yy(k + 1, za), b0 = yy(k, zb), b1 = yy(k + 1, zb); if (a1 - a0 < 1e-4 && b1 - b0 < 1e-4) continue; const ya = YY[k], yb = Math.min(YY[k + 1], yMax);
      if (offen(za, zb, ya, yb, TU, 0) || offen(za, zb, ya, yb, FE, luft - 0.002)) continue;
      const dado = ya < yF + 0.3, f = mil ? ton(F.wand, 0.82 + 0.1 * ((i + k) % 2)) : dado ? ton(F.wand, 0.72) : ton(F.wand, 0.97 - 0.05 * clamp((yF + 0.9 - ya) / 0.9, 0, 1)); N.quad(P(s, a0, za), P(s, b0, zb), P(s, b1, zb), P(s, a1, za), f, mz(zm)); } }
    /* Fenster: Verkleidung mit runder Öffnung, tiefe Laibung bis zur Außenhaut */
    FE.forEach((o) => {
      const hw = o.w / 2 + luft, hh = o.h / 2 + luft, iw = Math.min(hw - 0.012, o.w / 2 * 1.2), ih = Math.min(hh - 0.012, o.h / 2 * 1.14), I = [], E = [], Q = [], K = [], S = []; RING.forEach((q) => { const p = (kx, ky, a, dx) => { const zz = o.zc + kx * a[0], y = o.yc + ky * a[1]; return [s * (WL(y, zz) - dx), y, zz]; }; E.push(p(hw, hh, q.e, 0)); S.push(p(hw + 0.035, hh + 0.035, q.e, -0.012)); I.push(p(iw, ih, q.r, 0)); K.push(p(iw * 0.95, ih * 0.96, q.r, 0.012)); const zz = o.zc + o.w / 2 * q.r[0], y = o.yc + o.h / 2 * q.r[1]; Q.push([s * (A.R.hx(y, zz) - 0.012), y, zz]); });
      const z2 = [0, o.yc, o.zc]; for (let j = 0; j < NR; j++) { const j2 = (j + 1) % NR; N.quad(E[j], E[j2], I[j2], I[j], mil ? ton(F.wand, 0.9) : ton(F.wand, 1.0), z2); N.quad(E[j], E[j2], S[j2], S[j], ton(F.wand, 0.95), z2);   /* Schürze hinter der Wand: schließt feine Spalten */ N.quad(I[j], I[j2], K[j2], K[j], ton(F.wand, 1.08), z2); N.quad(K[j], K[j2], Q[j2], Q[j], ton(F.wand, mil ? 0.62 : 0.8), [Q[j][0] * 0.9, o.yc, o.zc]); }
      const xg = s * (A.R.hx(o.yc, o.zc) - A.tw * 0.35); T.blenden.push({ x: xg, y: o.yc, z: o.zc, w: o.w * 1.12, h: o.h * 1.12, s: s, n: [s * (W(o.yc + o.h / 2, o.zc) - W(o.yc - o.h / 2, o.zc)), o.h] });
    });
  }
  bodenDecke(A, N, Z, yT, zv);
  if (mil) spanten(A, N, T); else if (!A.klein) ablagen(A, N, T);
  if (A.zc - zh > 0.5) { if (!A.klein) trennwand(A, N, A.zc, A.stufe ? A.yK : yF, true, T); trennwand(A, N, zh, yF, false, T); }
  if (A.stufe) treppe(A, N);
  TU.forEach((o) => tuer(A, o, T, N));
  /* v0.74: Lichtschalter der Flugbegleiter an der Cockpitwand neben der Tür: Tafel mit sechs Farbtasten (Lichtart) und Balken (Helligkeit) */
  if (!A.klein && A.zc - zh > 0.5) { const y = yF + 1.38, x = Math.min((A.stufe > 1.2 ? 0.36 : 0.34) + 0.26, A.wand(y + 0.15, A.zc - 0.02) - 0.14), z = A.zc - 0.014; T.schalter = [x, y, z]; N.box(x, y, z, 0.22, 0.3, 0.022, "#20262D"); N.box(x, y, z - 0.012, 0.2, 0.28, 0.006, "#2E3740"); ["#FFF6E8", "#FFC27A", "#F07A55", "#3F6BE0", "#F0503A", "#56616D"].forEach((f, i) => N.box(x + 0.056 - (i % 3) * 0.056, y + 0.075 - Math.floor(i / 3) * 0.056, z - 0.018, 0.042, 0.042, 0.01, f, { k: "w" })); N.box(x, y - 0.06, z - 0.016, 0.16, 0.018, 0.006, "#0E1216"); N.box(x + 0.025, y - 0.06, z - 0.02, 0.11, 0.012, 0.006, "#F2D9A8", { k: "w" }); N.box(x, y - 0.105, z - 0.017, 0.07, 0.022, 0.008, "#8FA0AE"); }
  if (A.kueche.length) A.kueche.forEach((k) => kueche(A, N, k, T));
  if (A.art === "truppe") truppeGestell(A, N);
  return T;
}
function bodenDecke(A, N, Z, yT, zv) {
  const F = A.farben, yF = A.yF, mil = A.mil, G = A.gaenge.map((g) => [g.x - g.w / 2 + 0.02, g.x + g.w / 2 - 0.02]);
  for (let i = 0; i < Z.length - 1; i++) {
    const za = Z[i], zb = Z[i + 1], xa = A.wand(yF, za) + 0.015, xb = A.wand(yF, zb) + 0.015, hoch = [0, 99, (za + zb) / 2], q = (x0a, x1a, x0b, x1b, f) => N.quad([x0a, yF, za], [x1a, yF, za], [x1b, yF, zb], [x0b, yF, zb], f, hoch); let ca = -xa, cb = -xb; const S = G.slice().sort((p, r) => p[0] - r[0]);
    const im = A.art === "pax" && A.reihen.length && za < A.reihen[0].z + 1.2 && zb > A.reihen[A.reihen.length - 1].z - 0.8; if (im) S.forEach((g) => { q(ca, g[0], cb, g[0], ton(F.boden, 0.92)); q(g[0], g[1], g[0], g[1], F.gang); ca = cb = g[1]; }); q(ca, xa, cb, xb, mil ? ton(F.boden, 0.9 + 0.1 * (i % 2)) : ton(F.boden, 0.92));
    /* Decke: von der Wandkante schräg zur Deckenhöhe, in der Mitte flach mit Lichtband */
    const da = A.decke(za), db = A.decke(zb), ya = yT(za), yb = yT(zb), wa = A.wand(ya, za), wb = A.wand(yb, zb), ma = mil ? wa * 0.5 : wa * 0.55, mb = mil ? wb * 0.5 : wb * 0.55, u = [0, yF, (za + zb) / 2], fd = mil ? ton(F.decke, 0.85) : ton(F.decke, 0.96);
    for (const s of [1, -1]) N.quad([s * wa, ya, za], [s * wb, yb, zb], [s * mb, db, zb], [s * ma, da, za], fd, u); N.quad([-ma, da, za], [ma, da, za], [mb, db, zb], [-mb, db, zb], ton(F.decke, 1), u);
  }
  /* Lichtbänder */
  const zz0 = Z[0] - 0.4, zz1 = Z[Z.length - 1] + 0.4; if (A.klein) { N.box(0, A.decke((zz0 + zz1) / 2) - 0.01, (zz0 + zz1) / 2, 0.1, 0.02, 0.3, "#FFFFFF", { k: "l" }); return; }
  for (let z = zz0; z > zz1; z -= 1.5) { const l = Math.min(1.36, z - zz1), zm = z - l / 2, y = Math.min(A.decke(z), A.decke(z - l)) - 0.012; if (mil) { const x = A.wand(A.yF + 1.4, zm) * 0.42; [x, -x].forEach((q) => { N.box(q, y - 0.05, zm, 0.16, 0.06, 0.5, ton(F.decke, 0.6)); N.box(q, y - 0.085, zm, 0.12, 0.02, 0.44, "#FFFFFF", { k: "l" }); }); } else (A.gaenge.length > 1 ? A.gaenge.map((g) => g.x) : [0]).forEach((q) => { N.box(q, y, zm, 0.22, 0.02, l, "#FFFFFF", { k: "l" }); }); }
  if (A.art === "pax" && A.reihen.length) { const a = A.reihen[0].z + 0.5, b = A.reihen[A.reihen.length - 1].z - 0.5; G.forEach((g) => { [g[0] + 0.02, g[1] - 0.02].forEach((x) => N.box(x, yF + 0.005, (a + b) / 2, 0.028, 0.01, a - b, "#FFFFFF", { k: "bl" })); }); A.streif = [a, b]; }   /* Leuchtstreifen am Boden; v0.74: durchgehend, eigener Kanal, leuchtet nachts (innenbild.js: lampen) */
}
/* Gepäckfächer über den Sitzen mit Klappen, Leseleuchten und Schildern */
function ablagen(A, N, T) {
  if (!A.reihen.length) return; const F = A.farben, yF = A.yF, B = A.breite, zv = A.reihen[0].z + 0.45, zh = A.reihen[A.reihen.length - 1].z - 0.45, tief = A.paxW > 3 ? 0.62 : 0.44, n = Math.max(1, Math.round((zv - zh) / 1.55)), l = (zv - zh) / n, frei = A.tueren.map((o) => [o.zc + o.w / 2 + 0.05, o.zc - o.w / 2 - 0.05]);
  const fach = (x0, x1, yu, yo, za, zb, dir) => { const s = Math.sign(x1 - x0) || 1; const P = [[x0, yu + 0.02], [x1 - s * 0.06, yu], [x1, yu + 0.08], [x1 - s * 0.02, yu + 0.2], [x1 - s * 0.16, yo], [x0, yo]]; N.profil(P, za - 0.008, zb + 0.008, ton(F.decke, 0.95), { ff: (i) => (i === 1 || i === 2 ? ton(F.decke, 1.02) : i === 0 ? ton(F.decke, 0.82) : ton(F.decke, 0.96)) }); N.box(x1 - s * 0.012, yu + 0.105, (za + zb) / 2, 0.014, 0.03, 0.12, "#8C929A"); N.box((x0 + x1) / 2 + s * 0.05, yu + 0.008, (za + zb) / 2, 0.16, 0.02, 0.3, "#C9CDD2"); N.box((x0 + x1) / 2 + s * 0.05, yu - 0.003, (za + zb) / 2 + 0.07, 0.05, 0.01, 0.05, "#FFF3D0", { k: "l" }); N.box((x0 + x1) / 2 + s * 0.05, yu - 0.003, (za + zb) / 2 - 0.08, 0.12, 0.01, 0.045, "#FFFFFF", { k: "gurt" }); };
  for (let i = 0; i < n; i++) { const za = zv - i * l, zb = za - l, zm = (za + zb) / 2; if (frei.some((f) => zm < f[0] && zm > f[1])) continue; const yC = Math.min(A.decke(za), A.decke(zb)), yu = Math.max(yF + 1.48, yC - 0.62), yo = yC - 0.1;
    for (const s of [1, -1]) { const w = Math.min(A.wand(yu, za), A.wand(yu, zb)) - 0.005; if (w < 0.7) continue; fach(s * w, s * (w - Math.min(tief, w * 0.52)), yu, Math.min(yo, yu + 0.52), za, zb); const wl = Math.min(A.wand(yu + 0.02, za), A.wand(yu + 0.02, zb)); N.box(s * (wl - 0.03), yu - 0.02, zm, 0.05, 0.02, l - 0.02, F.leiste, { k: "l2" }); }
    if (A.gaenge.length > 1) { const w = (A.gaenge[0].x - A.gaenge[1].x) / 2 - A.gaenge[0].w * 0.32; fach(0, w, yu + 0.06, yo, za, zb); fach(0, -w, yu + 0.06, yo, za, zb); } }
}
/* Militär und Fracht: sichtbare Spanten, Längsträger, Leitungen, Rollen und Zurrösen */
function spanten(A, N, T) {
  const F = A.farben, yF = A.yF, z0 = A.zc - 0.1, z1 = A.zA + 0.1, st = A.breite ? 1.0 : 0.6, H = 7, frei = (z, y) => A.tueren.concat(A.luken, A.fenster).some((o) => Math.abs(o.zc - z) < o.w / 2 + 0.1 && Math.abs(o.yc - y) < o.h / 2 + 0.12);
  for (let z = z0; z > z1; z -= st) for (const s of [1, -1]) { const yo = A.decke(z) - 0.06; for (let k = 0; k < H; k++) { const a = yF + (yo - yF) * k / H, b = yF + (yo - yF) * (k + 1) / H; if (frei(z, (a + b) / 2)) continue; const xa = A.wand(a, z), xb = A.wand(b, z), l = Math.hypot(xa - xb, b - a); N.box(s * ((xa + xb) / 2 - 0.035), (a + b) / 2, z, 0.075, l + 0.02, 0.07, ton(F.wand, 1.05), { rz: s * Math.atan2(xa - xb, b - a) }); } }
  [0.55, 1.5, 2.3].forEach((h, i) => { for (const s of [1, -1]) for (let z = z0; z > z1 + 0.6; z -= 1.2) { const zb = Math.max(z1, z - 1.2), y = yF + h; if (y > A.decke(z) - 0.3 || y > A.decke(zb) - 0.3 || frei((z + zb) / 2, y) || A.tueren.some((o) => o.zc < z + 0.2 && o.zc > zb - 0.2 && Math.abs(o.yc - y) < o.h / 2)) continue; const xa = A.wand(y, z) - 0.09, xb = A.wand(y, zb) - 0.09; N.quad([s * xa, y, z], [s * xb, y, zb], [s * xb, y + 0.06, zb], [s * xa, y + 0.06, z], i === 1 ? "#B8743A" : ton(F.wand, 0.7), [0, y, z]); } });
  for (let z = z0 - 0.4; z > z1; z -= 0.8) { const w = A.wand(yF, z) - 0.15; for (let x = -Math.floor(w / 0.9) * 0.9; x <= w; x += 0.9) { N.box(x, yF + 0.006, z, 0.1, 0.012, 0.1, "#2C2F31"); N.zyl(x, yF + 0.014, z, 0.028, 0.02, 6, "#9BA1A3", { rx: Math.PI / 2 }); } }
  if (A.fracht && !A.klein) A.fracht.forEach((c) => { [-0.36, 0.36].forEach((k) => { N.box(c.x + c.w * k, yF + 0.02, c.z, 0.12, 0.04, c.l + 0.12, "#6F7678"); for (let i = -2; i <= 2; i++) N.zyl(c.x + c.w * k, yF + 0.045, c.z + i * c.l / 5, 0.024, 0.1, 6, "#C2C7C9", { ry: Math.PI / 2 }); }); });
}
/* Wand quer durch den Rumpf: vorne zum Cockpit mit offener Tür, hinten geschlossen (Druckspant) */
function trennwand(A, N, z, yB, vorne, T) {
  const F = A.farben, yF = A.yF, yo = vorne ? A.R.oben(z) - 0.03 : Math.min(A.R.oben(z) - A.tw * 0.7, A.decke(z) + 0.05), n = 14, tb = 0.34, th = Math.min(yB + 1.92, yo - 0.08, A.stufe < 1.2 ? A.decke(z) - 0.05 : 99), bw = (y) => (vorne ? A.R.hx(y, z) - 0.03 : A.wand(y, z) + 0.02), Yv = new Set([yF, yo]); for (let i = 1; i < n; i++) Yv.add(yF + (yo - yF) * i / n); if (vorne) { Yv.add(yB); Yv.add(th); } const Y = [...Yv].sort((a, b) => a - b), f = A.mil ? ton(F.wand, 0.9) : ton(F.wand, 0.93), d = 0.05;
  for (let i = 0; i < Y.length - 1; i++) { const a = Y[i], b = Y[i + 1]; if (b - a < 1e-4) continue; const xa = bw(a), xb = bw(b), loch = vorne && a >= yB - 1e-4 && b <= th + 1e-4, teil = loch ? [[tb, xa, xb], [-tb, -xa, -xb]] : [[-xa, xa, xb]];
    teil.forEach((q) => { const lo = loch ? [q[0], q[1], q[2], q[0]] : [-xa, xa, xb, -xb]; N.quad([lo[0], a, z], [lo[1], a, z], [lo[2], b, z], [lo[3], b, z], f, [0, a, z + (vorne ? -9 : 9)]); if (vorne) N.quad([lo[0], a, z + d], [lo[1], a, z + d], [lo[2], b, z + d], [lo[3], b, z + d], ton(F.cock, 0.95), [0, a, z + 9]); }); }
  if (!vorne) { if (!A.mil && !A.klein) N.box(0, yF + 1.0, z + 0.02, 0.6, 1.95, 0.03, ton(F.wand, 0.84)); return; }
  /* Türrahmen und nach hinten aufgeklappte Cockpittür */
  [tb, -tb].forEach((x) => N.box(x, (yB + th) / 2, z + d / 2, 0.045, th - yB, d + 0.03, "#A9AEB3")); N.box(0, th, z + d / 2, tb * 2 + 0.045, 0.045, d + 0.03, "#A9AEB3"); if (A.stufe < 1.2) N.mit(verschoben(-tb, yB, z - 0.01, -1.52), () => { N.box(0.33, (th - yB) / 2, 0, 0.64, th - yB - 0.03, 0.035, ton(F.wand, 1.0)); N.box(0.58, 0.98, 0.03, 0.09, 0.03, 0.03, "#7C8288"); N.box(0.58, 0.98, -0.03, 0.09, 0.03, 0.03, "#7C8288"); N.box(0.33, 1.45, 0.02, 0.05, 0.05, 0.01, "#22262B"); });
}
function treppe(A, N) {
  const n = Math.max(1, Math.ceil(A.stufe / 0.23)), h = A.stufe / n, l = A.run / n, w = A.stufe > 1.2 ? 0.72 : 0.68, F = A.farben; for (let i = 0; i < n; i++) { const y = A.yK - h * i, z = A.zc - l * (i + 0.5), hh = A.stufe > 1.2 ? 0.05 : y - A.yF; if (hh < 0.01) continue; N.box(0, y - hh / 2, z, w, hh, l + 0.01, ton(F.gang, 1.0)); N.box(0, y - 0.008, z - l / 2 + 0.01, w, 0.018, 0.03, "#E8C75A"); }
  if (A.stufe > 1.2) for (const s of [1, -1]) { const a = Math.atan2(A.stufe, A.run), L = Math.hypot(A.stufe, A.run); N.box(s * (w / 2 + 0.02), (A.yK + A.yF) / 2 - 0.08, A.zc - A.run / 2, 0.04, 0.16, L, ton(F.wand, 0.6), { rx: -a }); N.box(s * (w / 2 + 0.02), (A.yK + A.yF) / 2 + 0.85, A.zc - A.run / 2, 0.035, 0.035, L, "#E8C75A", { rx: -a }); [0.05, 0.5, 0.95].forEach((k) => N.box(s * (w / 2 + 0.02), A.yK - A.stufe * k + 0.42, A.zc - A.run * k, 0.03, 0.88, 0.03, "#E8C75A")); }
}
/* Tür von innen: Rahmen, gewölbte Verkleidung, Fenster, großer Hebel, Kasten der Notrutsche. Das Türblatt hängt an demselben Gelenk wie außen (tuerStellen) */
function tuer(A, o, T, N) {
  const F = A.farben, a = A.tw, hoch = o.h > 1.35, X = (y, z) => A.wand(y, z), R = A.R, y0 = Math.max(A.yF, o.yc - o.h / 2), y1 = o.yc + o.h / 2, z0 = o.zc + o.w / 2, z1 = o.zc - o.w / 2, ny = 7, Yv = Array.from({ length: ny + 1 }, (_, i) => y0 + (y1 - y0) * i / ny);
  const D = { ri: o.ri, zc: o.zc, yc: o.yc, w: o.w, h: o.h, a: o.q.a, H: null, sg: o.q.a.hg !== "h" ? -1 : 1 }; { const vorn = o.q.a.hg !== "h", ze = o.zc + (vorn ? 1 : -1) * o.w / 2, xe = R.hx(o.yc, ze - (vorn ? 1 : -1) * 0.02); D.H = [xe + o.q.a.hx, o.yc, ze + (vorn ? 1 : -1) * o.q.a.hz]; }
  for (const s of [1, -1]) {
    /* Laibung im Rumpf (bleibt stehen, wenn die Tür offen ist); beginnt hinter der Wand, damit am Rand kein Spalt bleibt */
    const r0 = 0.012, ze0 = z0 + r0, ze1 = z1 - r0, yo = y1 + r0, yu = Math.max(A.yF - 0.004, y0 - r0), xi = (y, z) => s * (X(y, z) - 0.012), xo = (y, z) => s * (R.hx(y, z) - 0.01), ins2 = [s * X(o.yc, o.zc), o.yc, o.zc];
    for (let i = 0; i < ny; i++) { const a0 = i ? Yv[i] : yu, a1 = i < ny - 1 ? Yv[i + 1] : yo; for (const z of [ze0, ze1]) N.quad([xi(a0, z), a0, z], [xi(a1, z), a1, z], [xo(a1, z), a1, z], [xo(a0, z), a0, z], ton(F.wand, 0.7), ins2); }
    for (const y of [yu, yo]) N.quad([xi(y, ze0), y, ze0], [xi(y, ze1), y, ze1], [xo(y, ze1), y, ze1], [xo(y, ze0), y, ze0], y === yu ? "#7B8187" : ton(F.wand, 0.75), ins2);
    const fr = A.mil ? "#D9B23C" : "#B9BEC4"; [z0 + 0.025, z1 - 0.025].forEach((z) => { for (let i = 0; i < ny; i++) N.box(s * ((X(Yv[i], z) + X(Yv[i + 1], z)) / 2 - 0.008), (Yv[i] + Yv[i + 1]) / 2, z, 0.03, (y1 - y0) / ny * 1.06, 0.05, fr, { rz: s * Math.atan2(X(Yv[i], z) - X(Yv[i + 1], z), Yv[i + 1] - Yv[i]) }); });
    { const n = Math.max(1, Math.round(o.w / 0.4)); for (let i = 0; i < n; i++) { const za = z0 - o.w * i / n, zb = z0 - o.w * (i + 1) / n; [y1 + 0.004].concat(hoch ? [] : [y0]).forEach((y) => N.box(s * ((X(y, za) + X(y, zb)) / 2 - 0.008), y, (za + zb) / 2, 0.034, 0.05, o.w / n + 0.01, fr, { ry: s * Math.atan2(X(y, zb) - X(y, za), zb - za) })); } }
    if (hoch) { const ys = Math.min(y1 + 0.13, A.decke(o.zc) - 0.08), xs = X(ys, o.zc) - 0.05; N.box(s * xs, ys, o.zc, 0.05, 0.13, 0.36, "#1E2A22"); N.box(s * (xs - 0.028), ys, o.zc, 0.01, 0.1, 0.32, "#35D06A", { k: "w" }); }
    /* Türblatt */
    const M = new Netz(), g = 0.012, dx = 0.004, p = (y, z, k) => [s * (X(y, z) + (k || 0)), y, z], ins = [0, o.yc, o.zc], fw = Math.min(0.2, o.w * 0.28), fh = Math.min(0.27, o.h * 0.2), fy = hoch ? o.yc + o.h * 0.2 : o.yc + o.h * 0.14, Zt = [z0 - g, o.zc + fw / 2 + 0.06, o.zc - fw / 2 - 0.06, z1 + g], Yt = [...new Set([y0 + g, ...Yv.slice(1, -1).filter((y) => Math.abs(y - fy) > fh / 2 + 0.1), fy - fh / 2 - 0.05, fy + fh / 2 + 0.05, y1 - g])].sort((u, v) => u - v), fen = !!o.q.fen || !hoch;
    for (let i = 0; i < Yt.length - 1; i++) for (let j = 0; j < 3; j++) { const ym = (Yt[i] + Yt[i + 1]) / 2; if (fen && j === 1 && Math.abs(ym - fy) < fh / 2 + 0.04) continue; M.quad(p(Yt[i], Zt[j], dx), p(Yt[i], Zt[j + 1], dx), p(Yt[i + 1], Zt[j + 1], dx), p(Yt[i + 1], Zt[j], dx), ton(F.wand, (j === 1 ? 0.98 : 0.9)), ins); }
    if (fen) { const I = [], E = [], Q = []; RING.forEach((q) => { E.push(p(fy + (fh / 2 + 0.05) * q.e[1], o.zc + (fw / 2 + 0.06) * q.e[0], dx)); I.push(p(fy + fh / 2 * q.r[1], o.zc + fw / 2 * q.r[0], dx)); Q.push([s * (R.hx(fy + fh / 2 * 0.86 * q.r[1], o.zc + fw / 2 * 0.86 * q.r[0]) - 0.01), fy + fh / 2 * 0.86 * q.r[1], o.zc + fw / 2 * 0.86 * q.r[0]]); }); for (let j = 0; j < NR; j++) { const k = (j + 1) % NR; M.quad(E[j], E[k], I[k], I[j], F.wand, ins); M.quad(I[j], I[k], Q[k], Q[j], ton(F.wand, 0.6), [I[j][0], fy, o.zc]); } }
    const xh = (y) => X(y, o.zc) - 0.05, yh = hoch ? o.yc - o.h * 0.02 : o.yc + o.h * 0.4; M.box(s * xh(yh), yh, o.zc, 0.03, 0.15, 0.17, "#8E949B"); M.box(s * (xh(yh) - 0.035), yh + (hoch ? 0.03 : 0), o.zc - o.w * 0.12, 0.03, 0.045, o.w * 0.42, hoch ? "#C8CDD2" : "#C4392E", { rx: hoch ? 0.16 : 0 }); if (hoch) { M.box(s * (xh(yh) - 0.035), yh + 0.03, o.zc - o.w * 0.33, 0.034, 0.06, 0.12, "#C4392E", { rx: 0.16 });
      const yr = y0 + o.h * 0.13; if (!A.mil) { M.box(s * (X(yr, o.zc) - 0.07), yr, o.zc, 0.2, o.h * 0.2, o.w * 0.86, ton(F.wand, 0.8), { t: 0.7, tz: 0.94 }); M.box(s * (X(yr, o.zc) - 0.172), yr + 0.03, o.zc, 0.01, 0.05, 0.24, "#C4392E"); } M.box(s * (X(fy, o.zc) - 0.03), y1 - 0.12, o.zc, 0.04, 0.03, o.w * 0.5, "#A5ABB1"); }
    T.tueren.push({ D: D, sx: s < 0, netz: M });
  }
}
/* Bordküche und Waschraum */
function kueche(A, N, k, T) {
  const F = A.farben, yF = A.yF, z0 = k.z0 - 0.02, z1 = k.z1 + 0.02, zm = (z0 + z1) / 2, l = z0 - z1, h = Math.min(A.decke(z0), A.decke(z1)) - yF - 0.06, gx = A.gaenge.length > 1 ? A.gaenge.map((g) => g.x) : [A.gaenge[0] ? A.gaenge[0].x : 0], gb = 0.36;
  const block = (x0, x1, art) => { const w = Math.abs(x1 - x0); if (w < 0.45) return; const xm = (x0 + x1) / 2; N.box(xm, yF + h / 2, zm, w, h, l, ton(F.wand, art ? 0.9 : 0.96));
    for (const [z, r] of [[z0 + 0.004, 1], [z1 - 0.004, -1]]) { if (art) { for (let i = 0; i < Math.floor(w / 0.32); i++) { const x = xm - (Math.floor(w / 0.32) - 1) * 0.16 + i * 0.32; N.box(x, yF + 0.53, z, 0.28, 0.98, 0.02, "#B7BDC3"); N.box(x, yF + 0.92, z + r * 0.012, 0.16, 0.03, 0.02, "#6B7177"); N.box(x, yF + 0.1, z + r * 0.012, 0.2, 0.06, 0.012, "#C4392E"); [1.35, 1.68].forEach((y) => { if (y + 0.14 < h) { N.box(x, yF + y, z, 0.28, 0.28, 0.02, "#D5D9DC"); N.box(x, yF + y - 0.08, z + r * 0.014, 0.1, 0.025, 0.015, "#6B7177"); } }); } N.box(xm, yF + 1.08, z, w - 0.04, 0.05, 0.06, "#8F969D"); }
      else { N.box(xm, yF + 0.98, z, Math.min(0.62, w - 0.08), 1.9, 0.02, ton(F.wand, 0.86)); N.box(xm + 0.2, yF + 1.0, z + r * 0.015, 0.05, 0.12, 0.02, "#6B7177"); N.box(xm, yF + 1.62, z + r * 0.015, 0.12, 0.05, 0.01, "#35D06A", { k: "w" }); } } };
  const w = Math.min(A.wand(yF + 0.1, z0), A.wand(yF + 0.1, z1), A.wand(yF + h * 0.8, zm) + 0.12) - 0.03; block(gx[0] + gb, w, k.t === "vorn" ? 0 : 1); block(-w, gx[gx.length - 1] - gb, k.t === "vorn" ? 1 : 0); if (gx.length > 1) block(gx[1] + gb, gx[0] - gb, 1);
}
function truppeGestell(A, N) { if (!A.mitteReihe) return; const L = A.sitze.filter((s) => s.b === 2); if (!L.length) return; const a = L[0].z + 0.4, b = L[L.length - 1].z - 0.4; for (let z = a; z > b - 0.01; z -= Math.min(2, Math.max(0.5, a - b))) N.box(0, A.yF + 0.8, z, 0.05, 1.6, 0.05, "#8C9296"); N.box(0, A.yF + 1.6, (a + b) / 2, 0.05, 0.05, a - b, "#8C9296"); }

/* ---------- Einzelne Teile zum Vervielfältigen ---------- */
/* Sitz: Mitte unten bei 0/0/0, Blick +z */
export function sitzNetz(A) {
  const N = new Netz(), F = A.farben, w = A.sb - 0.02; if (A.art === "truppe") { N.box(0, 0.44, 0.02, w, 0.035, 0.4, F.sitz); N.box(0, 0.78, -0.2, w, 0.62, 0.03, F.sitz, { rx: -0.06 }); [0.62, 0.78, 0.94].forEach((y) => N.box(0, y, -0.18, w + 0.004, 0.035, 0.02, F.kopf, { rx: -0.06 })); [w / 2, -w / 2].forEach((x) => { N.box(x, 0.22, 0.18, 0.025, 0.44, 0.025, "#9AA0A4"); N.box(x, 0.44, 0.02, 0.025, 0.03, 0.42, "#9AA0A4"); N.box(x, 0.7, -0.21, 0.025, 0.9, 0.025, "#9AA0A4"); }); return N; }
  const kl = A.klein, h0 = kl ? 0.3 : 0.42, bh = kl ? 0.52 : 0.62; N.box(0, h0, 0.03, w - 0.03, 0.12, 0.44, F.sitz, { tz: 0.96 }); N.box(0, h0 + 0.045, 0.21, w - 0.05, 0.05, 0.09, ton(F.sitz, 1.12)); N.box(0, h0 + 0.04 + bh / 2, -0.23, w - 0.04, bh, 0.1, F.sitz, { rx: -0.16, t: 0.96, tz: 0.8 }); N.box(0, h0 + bh + 0.03, -0.265, w * 0.7, 0.2, 0.105, F.kopf, { rx: -0.16 }); N.box(0, h0 + bh * 0.52, -0.285, w - 0.1, bh * 0.62, 0.02, ton(F.sitz, 0.62), { rx: -0.16 });   /* Tasche und Klapptisch hinten */ N.box(0, h0 + bh * 0.72, -0.3, w - 0.09, 0.24, 0.018, "#C9CCD0", { rx: -0.16 }); N.box(0, h0 + bh * 0.72 + 0.1, -0.325, 0.06, 0.03, 0.012, "#7A8087", { rx: -0.16 });
  [w / 2, -w / 2].forEach((x) => { N.box(x, h0 + 0.21, 0.0, 0.04, 0.035, 0.36, "#5A6068"); N.box(x, h0 + 0.1, -0.12, 0.03, 0.2, 0.05, "#5A6068"); }); [w * 0.32, -w * 0.32].forEach((x) => { N.box(x, h0 / 2 - 0.02, 0.12, 0.035, h0 - 0.02, 0.035, "#8C939B", { rx: 0.12 }); N.box(x, h0 / 2 - 0.02, -0.16, 0.035, h0 - 0.02, 0.035, "#8C939B", { rx: -0.2 }); }); N.box(0, 0.012, -0.02, w * 0.72, 0.024, 0.36, "#70777F"); return N;
}
/* Ladung: Container (große Flugzeuge) oder Palette mit Kisten und Netz */
export function ladungNetz(c, art, i) {
  const N = new Netz(), w = c.w - 0.06, l = c.l - 0.06, h = c.h - 0.08, zf = ((i * 7919) % 100) / 100; if (art === "kiste") { N.box(0, 0.05, 0, w, 0.1, l, "#8A6B45"); const n = 2 + i % 2; for (let k = 0; k < n; k++) { const b = w / n; N.box(-w / 2 + b * (k + 0.5), 0.1 + h * (0.3 + 0.12 * ((i + k) % 3)), 0, b - 0.04, h * (0.6 + 0.24 * ((i + k) % 3)), l - 0.08, ["#B98F5C", "#A67C4B", "#C29A68"][(i + k) % 3]); } return N; }
  if (art === "alu") { const f = ["#C6CBCF", "#BCC2C7", "#CDD1D4"][i % 3], P = [[-w / 2, 0.06], [w / 2, 0.06], [w / 2, h * 0.72], [w / 2 - w * 0.12, h], [-w / 2 + w * 0.12, h], [-w / 2, h * 0.72]]; N.profil(P, -l / 2, l / 2, f, { kappe: ton(f, 0.92) }); N.box(0, 0.03, 0, w, 0.06, l, "#7D8488"); [-0.33, 0, 0.33].forEach((k) => { N.box(k * w, h * 0.4, l / 2 + 0.008, 0.03, h * 0.66, 0.02, "#8F969B"); N.box(k * w, h * 0.4, -l / 2 - 0.008, 0.03, h * 0.66, 0.02, "#8F969B"); }); [1, -1].forEach((s) => { N.box(s * (w / 2 + 0.004), h * 0.42, 0, 0.02, 0.05, l * 0.96, "#8F969B"); N.box(s * (w / 2 + 0.006), h * 0.52, l * 0.18, 0.015, 0.22, 0.34, ["#2F6EA8", "#D98E5F", "#3F8F63"][i % 3]); }); return N; }
  N.box(0, 0.04, 0, w, 0.08, l, "#9AA1A5"); const nx = Math.max(2, Math.round(w / 0.8)), nz = 2; for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const hh = h * (0.62 + 0.36 * (((i * 5 + a * 3 + b * 7) % 10) / 10)), bx = w / nx, bz = l / nz; N.box(-w / 2 + bx * (a + 0.5), 0.08 + hh / 2, -l / 2 + bz * (b + 0.5), bx - 0.03, hh, bz - 0.03, ["#C09A66", "#B08753", "#8FA3AE", "#A9B7A0", "#CBAA78"][(i + a * 2 + b) % 5]); }
  const hn = h * 0.92; for (let k = -2; k <= 2; k++) { N.box(k * w / 4.4, hn / 2, l / 2 + 0.01, 0.022, hn, 0.012, "#E0A93B"); N.box(k * w / 4.4, hn / 2, -l / 2 - 0.01, 0.022, hn, 0.012, "#E0A93B"); } for (let k = 1; k < 4; k++) { N.box(0, hn * k / 4, l / 2 + 0.012, w, 0.022, 0.012, "#E0A93B"); N.box(0, hn * k / 4, -l / 2 - 0.012, w, 0.022, 0.012, "#E0A93B"); [1, -1].forEach((s) => N.box(s * (w / 2 + 0.01), hn * k / 4, 0, 0.012, 0.022, l, "#E0A93B")); } return N;
}
/* Servicewagen, Blick +z, 0,3 m breit */
export function wagenNetz(o) { o = o || {}; const N = new Netz(); N.box(0, 0.53, 0, 0.29, 0.9, 0.72, "#B9C0C6"); N.box(0, 0.995, 0, 0.31, 0.03, 0.74, "#7E868D"); [0.37, -0.37].forEach((z) => { N.box(0, 0.55, z, 0.25, 0.78, 0.015, "#9EA6AD"); N.box(0, 0.93, z * 1.03, 0.22, 0.025, 0.03, "#5F666D"); }); [[0.11, 0.3], [-0.11, 0.3], [0.11, -0.3], [-0.11, -0.3]].forEach((p) => N.zyl(p[0], 0.045, p[1], 0.045, 0.03, 8, "#2A2D30", { ry: Math.PI / 2 })); if (!o.leer) [["#2F8F5B", 0.24], ["#C4392E", 0.16], ["#E3A23C", 0.24], ["#3F72B8", 0.2], ["#E9ECEE", 0.17]].forEach((q, i) => N.zyl(-0.08 + (i % 2) * 0.13, 1.01 + q[1] / 2, 0.24 - i * 0.09, 0.034, q[1], 7, q[0], { rx: Math.PI / 2 })); if (!o.leer) N.box(0.02, 1.06, -0.25, 0.22, 0.1, 0.16, "#F1F1EC"); if (o.f) { N.box(0, 0.62, 0.38, 0.2, 0.2, 0.01, o.f); [1, -1].forEach((s) => N.box(s * 0.1475, 0.6, 0, 0.004, 0.3, 0.6, o.f)); } else N.box(0, 0.62, 0.38, 0.12, 0.12, 0.01, "#D98E5F"); return N; }   /* o (v0.65): leer = ohne Flaschen, f = Farbe der Sorte (service.js) */
export { tuerStellen };
