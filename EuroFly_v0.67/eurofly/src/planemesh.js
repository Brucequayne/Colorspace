// ===== planemesh.js · Flugzeug-Baukasten: Grundformen, Triebwerk-Ersteller (gedrehte Felge), fertiges Flugzeug für three.js (seit v0.1) =====
// Ein Flugzeug-Modell steckt in def.mdl (wird mit dem Flugzeug gespeichert und exportiert):
//   { v: 1, body: Rumpf, wing: Flügel, htail: Höhenleitwerk, vtail: Seitenleitwerk (seit v0.11), eng: Triebwerk, tf: Bugrad, tr: Hauptrad, wf: [x, z], wr: [x, z], gy: Fahrwerks-Anschlag (m), engs: [[x, y, z], …] }
//   Mesh-Format wie im Auto-Ersteller (carmesh.js): { p: [[x, y, z]], f: [{ v, c, r, m, t, rim? }] }
// Koordinaten: Boden y = 0 bei ausgefahrenem, ungefedertem Fahrwerk, vorne +z, links +x. Rumpf und Flügel speichern nur die linke Hälfte
// (x ≥ 0) und werden gespiegelt. Das Triebwerk ist ein ganzes Netz mit der Achse auf z (Mitte im Ursprung); es sitzt an jeder Stelle in engs,
// Stellen mit x > 5 cm bekommen rechts ein gespiegeltes zweites Triebwerk. Bugrad und Hauptrad sind Reifen wie beim Auto (Achse x).
// wf = Bugrad (x = halber Abstand der Zwillingsräder, unter 5 cm = ein einzelnes Rad in der Mitte), wr = Hauptfahrwerk (x = halbe Spur).
// fest = 1 (v0.54): Fahrwerk fährt nie ein, das Hauptbein wird nicht gezeichnet (Federbein als Rumpfteil). bd = Dicke der Beine (1 = normal). auge = [x, y, z] der Cockpit-Kamera (ohne: vorne oben im Rumpf).
// Die Fahrwerksbeine gehen senkrecht von der Radmitte bis zur Höhe gy hoch (dort sitzen sie am Rumpf/Flügel) und fahren beim Einfahren
// nach oben in den Rumpf (erst einmal einfach, wie Noah es wollte).
// Triebwerk-Ersteller: Die Front des Triebwerks ist eine runde Fläche in der Ebene z = konstant. Der Felgen-Modifier aus dem Auto-Ersteller
// (carmesh.js felgeTris) erwartet Flächen in der Ebene x = konstant – deshalb wird das Triebwerk für die Felge um 90° gedreht
// (p' = [z, y, −x]), die Felge dort gebaut und das Ergebnis zurückgedreht. So schaut der „Fan“ nach vorne.
import * as THREE from "three";
import { Flex, flexHinges, halbSpann } from "ef/wingflex.js";
import { TeilAnim, teile, teilPruefen, achseAuto, achse, teilX, klappeVon, TEIL_NAME, amFluegel } from "ef/klappen.js";
import { lukeNetz, schachtNetz, istLuke } from "ef/luken.js";   /* Fahrwerksklappen (v0.45) */
import { rumpfMitOeffnungen, hatOeffnungen, fensterReihen, tuerReihen, fenPruefen, tuerPruefen, tuerStellen, tuerTris } from "ef/fenster.js";
import { flNormal, meshTris, bodyGeo, tireGeo, geoAus, cylTire, reifenMass, bodyBox, istFelgenFlaeche, feinReifen, cloneMesh, felgeTris } from "ef/carmesh.js";

const r3 = (v) => Math.round(v * 1000) / 1000;
export const ENG_X = 0.05;   // Triebwerk / Bugrad mit |x| darüber wird gespiegelt
export const RIM_FAN = { st: "turbine", n: 18, bw: 0.62, tp: 1.0, tw: 0.55, dp: 0.12, th: 0.03, hub: 0.3, lip: 0.03, nuts: 0, cap: true, bk: false, c: "#B5B8BC", rg: 0.32, mt: 0.85, bg: "#121315", sp: 2.4 };   /* sp (seit v0.13): Spinner-Länge × Nabenradius */

// Fläche mit gewünschter Normalen-Richtung anlegen (Reihenfolge wird bei Bedarf umgedreht)
function face(m, v, want, props) {
  const f = Object.assign({ v: v, c: "#D9DADC", r: 0.4, m: 0.3, t: "" }, props || {}), n = flNormal(m, f);
  if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) f.v = f.v.slice().reverse();
  m.f.push(f); return f;
}
// Drehkörper um die z-Achse (Mitte bei y = yc): prof = [[z, r], …] von hinten nach vorne. half = nur x ≥ 0 (für gespiegelte Teile).
// caps: [hinten, vorne] = Flächen-Eigenschaften oder null; ringProps(i) = Eigenschaften für das Band zwischen Ring i und i+1.
function lathe(prof, N, yc, half, caps, ringProps) {
  const m = { p: [], f: [] }, K = half ? N / 2 + 1 : N, ang = (k) => half ? k / (K - 1) * Math.PI : k / N * Math.PI * 2;
  prof.forEach((q) => { for (let k = 0; k < K; k++) { const a = ang(k); m.p.push([r3(half && (k === 0 || k === K - 1) ? 0 : q[1] * Math.sin(a)), r3(yc - q[1] * Math.cos(a)), r3(q[0])]); } });
  const at = (i, k) => i * K + (half ? k : k % N);
  for (let i = 0; i < prof.length - 1; i++) {
    const kk = half ? K - 1 : N;
    const dz = prof[i + 1][0] - prof[i][0], dr = prof[i + 1][1] - prof[i][1], nz = -dr, nr = dz;   /* Normale im Profil (z, r): Profil läuft hinten → vorne außen herum */
    for (let k = 0; k < kk; k++) { const am = (ang(k) + ang(k + 1)) / 2, out = [Math.sin(am) * nr, -Math.cos(am) * nr, nz]; face(m, [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], out, ringProps ? ringProps(i) : null); }
  }
  [0, prof.length - 1].forEach((i, j) => { const c = caps && caps[j]; if (!c) return; const v = []; for (let k = 0; k < K; k++) v.push(at(i, k)); face(m, v, [0, 0, j ? 1 : -1], c); });
  return m;
}
// ---------- Grundformen ----------
export function startRumpf(L, R, yc, col) { L = L || 36; R = R || 2; return lathe([[-L / 2, R], [L / 2, R]], 32, yc == null ? 3.2 : yc, true, [{ c: col || "#E9EAEC" }, { c: col || "#E9EAEC" }], () => ({ c: col || "#E9EAEC" })); }
export function startFluegel(span, chord, th, y0, col, zc) {
  span = span || 34; chord = chord || 4.6; th = th || 0.45; y0 = y0 == null ? 2.0 : y0; zc = zc || 0;
  const x1 = span / 2, z0 = zc - chord / 2, z1 = zc + chord / 2, y1 = y0 + th, m = { p: [[0, y0, z0], [x1, y0, z0], [x1, y1, z0], [0, y1, z0], [0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, y1, z1]], f: [] }, P = { c: col || "#D7D9DC", r: 0.45, m: 0.35 };
  face(m, [1, 2, 6, 5], [1, 0, 0], P); face(m, [3, 7, 6, 2], [0, 1, 0], P); face(m, [0, 1, 5, 4], [0, -1, 0], P); face(m, [4, 5, 6, 7], [0, 0, 1], P); face(m, [0, 3, 2, 1], [0, 0, -1], P);
  return m;
}
// Triebwerk: Gondel mit Einlauf-Lippe, Fan (Felgen-Modifier auf der runden Front-Fläche), schmalerer Auslass hinten
export function startTriebwerk(R, L, col) {
  R = R || 0.9; L = L || 3.6; const z0 = -L / 2, z1 = L / 2, lip = { c: "#C9CCD0", r: 0.3, m: 0.8 }, nac = { c: col || "#E4E5E7", r: 0.4, m: 0.3 }, dark = { c: "#202124", r: 0.7, m: 0.3 };
  // Außenhaut: hinten (Auslass) → vorne (Lippe), dann nach innen und ein Stück zurück zur Fan-Fläche
  const prof = [[z0, R * 0.62], [z0 + L * 0.3, R * 0.98], [z1 - L * 0.12, R], [z1, R * 0.96], [z1, R * 0.86], [z1 - 0.28, R * 0.84]];
  const m = lathe(prof, 32, 0, false, [dark, Object.assign({ rim: Object.assign({}, RIM_FAN) }, dark)], (i) => (i >= 3 ? lip : nac));
  return m;
}
// Leitwerke (seit v0.11): Quader wie der Flügel, am Rumpfende. Höhenleitwerk gespiegelt (Spannweite), Seitenleitwerk = halbe Dicke an der Mitte.
export const LEITWERK = ["htail", "vtail"];
export function startHoehenleitwerk(bb, col) { bb = bb || { z0: -18, y0: 1.2, y1: 5.2 }; return startFluegel(12, 3, 0.3, (bb.y0 + bb.y1) / 2 + 0.3, col || "#D7D9DC", bb.z0 + 2.2); }
export function startSeitenleitwerk(bb, col) { bb = bb || { z0: -18, y0: 1.2, y1: 5.2 }; return startFluegel(0.36, 4, 6, bb.y1 - 0.3, col || "#D7D9DC", bb.z0 + 2.6); }
// Einfahren (seit v0.12): je Fahrwerk eine eingefahrene Lage, um den Anschlag oben am Bein gedreht und verschoben.
//   rx = nach hinten klappen (+) / nach vorne (−), rz = zur Mitte klappen (+) / nach außen (−), ry = um die Bein-Achse drehen (°),
//   dx = zur Mitte (+), dy = hoch, dz = nach vorne (m), hide = ganz eingefahren ausblenden. Rechte Seite wird gespiegelt.
export const EIN_BUG = { rx: -90, ry: 0, rz: 0, dx: 0, dy: 0.2, dz: 0, hide: true }, EIN_HAUPT = { rx: 0, ry: 0, rz: 88, dx: 0, dy: 0.15, dz: 0, hide: true };
export function einfahrLage(m, nose) { return Object.assign({}, nose ? EIN_BUG : EIN_HAUPT, (nose ? m.rf : m.rm) || {}); }
const DEGR = Math.PI / 180, ease = (e) => e * e * (3 - 2 * e);
// Lage eines Beins bei Einfahr-Stand e (0 = draußen … 1 = drinnen): Verschiebung [x, y, z] und Drehung (Quaternion) am Anschlag
export function beinLage(E, sx, e, outQ) {
  const k = ease(Math.max(0, Math.min(1, e))), s = sx ? 1 : -1;   /* linkes Bein (x > 0): zur Mitte = −x */
  const qT = new THREE.Quaternion().setFromEuler(new THREE.Euler(E.rx * DEGR, s * E.ry * DEGR, s * E.rz * DEGR, "XYZ"));
  (outQ || (outQ = new THREE.Quaternion())).identity().slerp(qT, k);
  return { d: [s * E.dx * k, E.dy * k, E.dz * k], q: outQ, hide: E.hide && e > 0.985 };
}
// Flügelfläche (seit v0.12): Grundriss von oben, beide Hälften (Flügel bis zur Mitte, also auch der Teil im Rumpf – wie die echte Bezugsfläche)
export function fluegelFlaeche(m) {
  const W = m.wing; let A = 0;
  W.f.forEach((f) => { let y = 0; const v = f.v; for (let i = 0; i < v.length; i++) { const a = W.p[v[i]], b = W.p[v[(i + 1) % v.length]]; y += (a[2] - b[2]) * (a[0] + b[0]); } if (y > 0) A += y / 2; });
  return A * 2;
}
export function startModell() {
  return { v: 1, body: startRumpf(), wing: startFluegel(), htail: startHoehenleitwerk(), vtail: startSeitenleitwerk(), eng: startTriebwerk(), tf: cylTire(0.38, 0.26, 32), tr: cylTire(0.58, 0.42, 48), wf: [0.32, 12.5], wr: [3.6, -1.4], gy: 2.1, engs: [[5.8, 1.35, 2.4]] };
}
/* Schnitt eines Netzes mit der Ebene Koordinate a = c: Kasten der getroffenen Kanten oder null */
export function schnittBox(M, a, c) {
  const b = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]]; let n = 0;
  M.f.forEach((f) => { for (let i = 0; i < f.v.length; i++) { const A = M.p[f.v[i]], B = M.p[f.v[(i + 1) % f.v.length]], d = B[a] - A[a]; if ((A[a] - c) * (B[a] - c) > 0 || Math.abs(d) < 1e-6) continue; const u = (c - A[a]) / d; n++; for (let k = 0; k < 3; k++) { const v = A[k] + (B[k] - A[k]) * u; b[k][0] = Math.min(b[k][0], v); b[k][1] = Math.max(b[k][1], v); } } });
  return n ? { x0: b[0][0], x1: b[0][1], y0: b[1][0], y1: b[1][1], z0: b[2][0], z1: b[2][1] } : null;
}
/* Neues Seitenruder (v0.38): schmaler Kasten an der Hinterkante des Seitenleitwerks, vom Rumpfrücken bis kurz unter die Spitze */
function neuesSeitenruder(m, nr) {
  const V = m.vtail, ys = V.p.map((q) => q[1]), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), at = (y) => schnittBox(V, 1, Math.min(y1 - 0.02, Math.max(y0 + 0.02, y))) || bodyBox(V), P = { c: "#C9CDD2", r: 0.5, m: 0.3 };
  let ya = y0 + 0.05 * (y1 - y0); for (let k = 0; k < 3; k++) { const s = at(ya), r = schnittBox(m.body, 2, s.z0 + 0.15 * (s.z1 - s.z0)); if (r && r.y1 + 0.12 > ya && r.y1 < y0 + 0.6 * (y1 - y0)) ya = r.y1 + 0.12; }
  const yb = y0 + 0.93 * (y1 - y0), k = (nr || 0) % 2, h = (yb - ya) / (nr ? 2 : 1); if (nr) { ya += k ? 0 : h; }   /* weitere Ruder: halbe Höhe, oben oder unten */
  const ye = nr ? ya + h : yb, e = (y) => { const s = at(y), c = s.z1 - s.z0, mitte = s.x0 < 0.05, zf = s.z0 + Math.min(1.8, 0.32 * c), w = Math.max(0.05, mitte ? s.x1 * 0.8 : (s.x1 - s.x0) / 2 * 0.8), xm = mitte ? 0 : (s.x0 + s.x1) / 2; return { zb: s.z0 - 0.03, zf: zf, i0: mitte ? 0 : xm - 0.04, i1: mitte ? 0 : xm - w - 0.02, a0: xm + 0.04, a1: xm + w + 0.02 }; };
  const a = e(ya), b = e(ye), pt = { p: [[a.i0, ya, a.zb], [a.a0, ya, a.zb], [b.a0, ye, b.zb], [b.i0, ye, b.zb], [a.i1, ya, a.zf], [a.a1, ya, a.zf], [b.a1, ye, b.zf], [b.i1, ye, b.zf]], f: [] };
  face(pt, [1, 2, 6, 5], [1, 0, 0], P); face(pt, [3, 7, 6, 2], [0, 1, 0], P); face(pt, [0, 1, 5, 4], [0, -1, 0], P); face(pt, [4, 5, 6, 7], [0, 0, 1], P); face(pt, [0, 3, 2, 1], [0, 0, -1], P); if (a.i1 > 0.01) face(pt, [0, 4, 7, 3], [-1, 0, 0], P);
  pt.t = "rud"; pt.n = TEIL_NAME.rud + " " + ((nr || 0) + 1); pt.ax = achseAuto(pt); return teilPruefen(pt);
}
/* Taileron (v0.39.4): Das Höhenleitwerk wird außerhalb des Rumpfs abgeschnitten (Schnittflächen geschlossen) und dreht als Ganzes. Vorhandene Höhenruder werden mit eingebaut.
   Gibt null zurück, wenn sich das Leitwerk nicht sinnvoll teilen lässt (dann kommt ein Kasten an die Hinterkante wie beim Höhenruder) */
function teileNetz(M, x) {
  const neu = () => ({ p: [], f: [], id: new Map() }), I = neu(), A = neu(), seg = [];
  const pkt = (T, k, q) => { if (!T.id.has(k)) { T.id.set(k, T.p.length); T.p.push(q.slice()); } return T.id.get(k); };
  M.f.forEach((f) => {
    const vi = [], va = [], cut = [];
    for (let i = 0; i < f.v.length; i++) {
      const a = f.v[i], b = f.v[(i + 1) % f.v.length], P = M.p[a], Q = M.p[b], ina = P[0] < x; (ina ? vi : va).push(pkt(ina ? I : A, a, P));
      if (ina !== Q[0] < x) { const u = (x - P[0]) / (Q[0] - P[0]), c = [x, P[1] + (Q[1] - P[1]) * u, P[2] + (Q[2] - P[2]) * u], k = "c" + Math.min(a, b) + "_" + Math.max(a, b); vi.push(pkt(I, k, c)); va.push(pkt(A, k, c)); cut.push(k); }
    }
    if (vi.length > 2) I.f.push(Object.assign({}, f, { v: vi })); if (va.length > 2) A.f.push(Object.assign({}, f, { v: va })); if (cut.length === 2) seg.push(cut);
  });
  const P0 = Object.assign({ c: "#C9CDD2", r: 0.5, m: 0.3 }, M.f[0] ? { c: M.f[0].c, r: M.f[0].r, m: M.f[0].m } : {});
  while (seg.length > 2) {   /* Schnittkanten zu Ringen verketten und schließen */
    const R = seg.shift().slice(); for (let ok = true; ok;) { ok = false; for (let i = 0; i < seg.length; i++) { const e = seg[i], l = R[R.length - 1], n = e[0] === l ? e[1] : e[1] === l ? e[0] : null; if (n == null) continue; seg.splice(i, 1); if (n !== R[0]) { R.push(n); ok = true; } break; } }
    if (R.length > 2) { face(I, R.map((k) => I.id.get(k)), [1, 0, 0], P0); face(A, R.map((k) => A.id.get(k)), [-1, 0, 0], P0); }
  }
  return { innen: { p: I.p, f: I.f }, aussen: { p: A.p, f: A.f } };
}
const netzDazu = (T, Q) => { const n = T.p.length; Q.p.forEach((q) => T.p.push(q.slice())); Q.f.forEach((f) => T.f.push(Object.assign({}, f, { v: f.v.map((i) => i + n) }))); };
function neuesTaileron(m, nr) {
  const H = m.htail, b = bodyBox(H), sp = H.p.reduce((q, a) => Math.max(q, a[0]), 0), r = schnittBox(m.body, 2, (b.z0 + b.z1) / 2), amRumpf = r && b.y0 < r.y1 + 0.1 && b.y1 > r.y0; if (sp < 0.8) return null;
  const x = Math.round(Math.min(sp * 0.45, Math.max(sp * 0.08, amRumpf ? r.x1 + 0.06 : 0)) * 1000) / 1000 + 0.0003, S = teileNetz(H, x); if (S.innen.f.length < 3 || S.aussen.f.length < 3) return null;
  const pt = { p: S.aussen.p, f: S.aussen.f, t: "tail", ganz: true, n: TEIL_NAME.tail + " " + ((nr || 0) + 1) }; m.htail = Object.assign({}, H, S.innen);
  m.parts = (m.parts || []).filter((q) => { if (q.t !== "elev") return true; netzDazu(pt, q); return false; });
  pt.ax = achseAuto(pt); return teilPruefen(pt);
}
/* Ein aus dem Leitwerk geschnittenes Taileron wird gelöscht: Netz zurück ins Höhenleitwerk */
export function taileronZurueck(m, pt) { if (pt && pt.ganz) netzDazu(m.htail, pt); }
/* ---------- Flaptracks (v0.39.5) ---------- */
/* tiefster Punkt eines Netzes senkrecht über/unter (x, z) oder null */
function unterkante(M, x, z) {
  let y = null; M.f.forEach((f) => { const V = f.v.map((i) => M.p[i]); for (let k = 1; k < V.length - 1; k++) { const a = V[0], b = V[k], c = V[k + 1], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-7) continue; const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const h = u * a[1] + v * b[1] + (1 - u - v) * c[1]; if (y == null || h < y) y = h; } }); return y;
}
/* Lage der Klappenachse an der Stelle x: [y, z] */
function achsStelle(q, x) { const A = achse(q), d = A.Q[0] - A.P[0], u = Math.abs(d) < 1e-3 ? 0 : (x - A.P[0]) / d; return [A.P[1] + (A.Q[1] - A.P[1]) * u, A.P[2] + (A.Q[2] - A.P[2]) * u]; }
/* Neues Flaptrack (v0.41): schlichter halber Zylinder, flache Seite oben an der Flügel-Unterseite, die Rundung mit KANTEN Längskanten nach unten. Alles Weitere formt Noah selbst.
   Sitzt unter der gewählten Klappe (sonst unter der mit den wenigsten Flaptracks) an der Hinterkante und ist zuerst fest am Flügel; verbunden wird im Teil-Fenster */
const KANTEN = 16;
export function neuesFlaptrack(m, nr, klappe) {
  const K = teile(m).filter((q) => q.t === "flap"), mitte = (q) => { const X = teilX(q); return (X[0] + X[1]) / 2; }, zahl = (q) => { const X = teilX(q); return teile(m).filter((x) => x.t === "track" && mitte(x) >= X[0] && mitte(x) <= X[1]).length; }, kl = klappe || K.slice().sort((a, b) => zahl(a) - zahl(b))[0] || null, W = m.wing, b2 = halbSpann(m);
  let x = b2 * 0.35; if (kl) { const X = teilX(kl), P = [0.5, 0.25, 0.75, 0.1, 0.9, 0.38, 0.62]; x = X[0] + (X[1] - X[0]) * P[zahl(kl) % P.length]; }
  const w = schnittBox(W, 0, Math.min(b2 - 0.02, x)) || bodyBox(W), tief = w.z1 - w.z0, r = Math.min(0.24, Math.max(0.1, 0.045 * tief)), L = Math.min(2.4, Math.max(0.8, 0.45 * tief)), zH = w.z0 + 0.05, zV = zH + L, un = (z) => { const y = unterkante(W, x, Math.max(w.z0 + 0.03, Math.min(w.z1 - 0.03, z))); return (y == null ? w.y0 : y) + 0.02; };
  const pt = { p: [], f: [] }, P = { c: "#D7D9DC", r: 0.45, m: 0.2 }, N = KANTEN;
  [[zV, un(zV)], [zH, un(zH)]].forEach((e) => { for (let i = 0; i < N; i++) { const a = i / (N - 1) * Math.PI; pt.p.push([x + Math.cos(a) * r, e[1] - Math.sin(a) * r, e[0]]); } });
  for (let i = 0; i < N - 1; i++) { const a = (i + 0.5) / (N - 1) * Math.PI; face(pt, [i, i + 1, N + i + 1, N + i], [Math.cos(a), -Math.sin(a), 0], P); }
  face(pt, [0, N - 1, 2 * N - 1, N], [0, 1, 0], P); face(pt, Array.from({ length: N }, (_, i) => i), [0, 0, 1], P); face(pt, Array.from({ length: N }, (_, i) => N + i), [0, 0, -1], P);
  pt.t = "track"; pt.n = TEIL_NAME.track + " " + ((nr || 0) + 1); return teilPruefen(pt);
}
/* Flaptrack entlang der Klappe (oder des Flügels) auf die Mitte x schieben: folgt der Pfeilung und der Unterseite */
export function trackNach(m, pt, x) {
  const X = teilX(pt), x0 = (X[0] + X[1]) / 2, kl = klappeVon(m, pt), W = m.wing, lage = (q) => { if (kl) { const z = achsStelle(kl, q)[1]; return [z, unterkante(W, q, z + 0.4)]; } const s = schnittBox(W, 0, Math.min(halbSpann(m) - 0.02, Math.max(0.02, q))) || bodyBox(W), z = s.z0 + 0.25 * (s.z1 - s.z0); return [z, unterkante(W, q, z)]; };
  const hb = (X[1] - X[0]) / 2; x = Math.max(hb + 0.02, Math.min(halbSpann(m), x)); const A = lage(x0), B = lage(x), dz = B[0] - A[0], dy = A[1] != null && B[1] != null ? B[1] - A[1] : 0; pt.p.forEach((q) => { q[0] += x - x0; q[1] += dy; q[2] += dz; });
}
/* Neue Klappe oder Luftbremse (seit v0.22): flacher Kasten auf dem Flügel, folgt Hinterkante (Klappe) oder Oberseite (Luftbremse) */
export function neuesTeil(m, typ, nr, klappe) {
  if (typ === "track") return neuesFlaptrack(m, nr, klappe);
  if (typ === "rud") return neuesSeitenruder(m, nr);
  if (typ === "tail" && !nr) { const T = neuesTaileron(m, nr); if (T) return T; }
  /* v0.29: Querruder (außen an der Flügel-Hinterkante) und Höhenruder (Hinterkante des Höhenleitwerks) kommen dazu */
  const elev = typ === "elev" || typ === "tail", ail = typ === "ail", flap = typ === "flap" || ail || elev, src = elev ? teile(m).find((q) => q.ganz) || m.htail : m.wing, b2 = elev ? Math.max(0.5, src.p.reduce((q, a) => Math.max(q, a[0]), 0)) : halbSpann(m), cl = {};
  src.p.forEach((q) => { const k = Math.round(q[0] * 10) / 10, c = cl[k] || (cl[k] = { x: q[0], z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9 }); c.z0 = Math.min(c.z0, q[2]); c.z1 = Math.max(c.z1, q[2]); c.y0 = Math.min(c.y0, q[1]); c.y1 = Math.max(c.y1, q[1]); });
  const L = Object.keys(cl).map((k) => cl[k]).sort((a, b) => a.x - b.x), at = (x, key) => {
    if (x <= L[0].x) return L[0][key]; for (let i = 1; i < L.length; i++) if (x <= L[i].x) { const u = (x - L[i - 1].x) / Math.max(1e-6, L[i].x - L[i - 1].x); return L[i - 1][key] + (L[i][key] - L[i - 1][key]) * u; } return L[L.length - 1][key];
  };
  const k = (nr || 0) % 2, x0 = elev ? b2 * 0.14 : ail ? b2 * (0.7 + 0.04 * k) : b2 * (flap ? 0.15 + 0.37 * k : 0.45 + 0.1 * k), x1 = elev ? b2 * 0.94 : ail ? b2 * 0.94 : x0 + b2 * (flap ? 0.33 : 0.22), P = { c: flap ? "#C9CDD2" : "#B4BAC2", r: 0.5, m: 0.3 }, e = (x) => {
    const ch = at(x, "z1") - at(x, "z0"), len = Math.min(flap ? 1.8 : 1.5, (elev ? 0.32 : ail ? 0.24 : 0.3) * ch), zb = flap ? at(x, "z0") : at(x, "z0") + 0.35 * ch, ym = (at(x, "y0") + at(x, "y1")) / 2;
    return flap ? { zb: zb, zf: zb + len, ya: ym - 0.07, yb: ym + 0.07 } : { zb: zb, zf: zb + len, ya: at(x, "y1") + 0.005, yb: at(x, "y1") + 0.09 };
  }, a = e(x0), b = e(x1), pt = { p: [[x0, a.ya, a.zb], [x1, b.ya, b.zb], [x1, b.yb, b.zb], [x0, a.yb, a.zb], [x0, a.ya, a.zf], [x1, b.ya, b.zf], [x1, b.yb, b.zf], [x0, a.yb, a.zf]], f: [] };
  face(pt, [1, 2, 6, 5], [1, 0, 0], P); face(pt, [3, 7, 6, 2], [0, 1, 0], P); face(pt, [0, 1, 5, 4], [0, -1, 0], P); face(pt, [4, 5, 6, 7], [0, 0, 1], P); face(pt, [0, 3, 2, 1], [0, 0, -1], P);
  pt.t = typ; pt.n = TEIL_NAME[typ] + " " + ((nr || 0) + 1); pt.ax = achseAuto(pt); return teilPruefen(pt);
}
export function normModell(m) {
  if (!m || !m.body) return startModell();
  const o = JSON.parse(JSON.stringify(m)), S = startModell(); o.v = 1;
  ["body", "wing", "eng", "tf", "tr"].forEach((k) => { if (!o[k] || !o[k].p || !o[k].f) o[k] = S[k]; });
  if (!o.htail || !o.htail.p) o.htail = startHoehenleitwerk(bodyBox(o.body));   /* Flugzeuge aus v0.1: Leitwerke am Ende ihres Rumpfs */
  if (!o.vtail || !o.vtail.p) o.vtail = startSeitenleitwerk(bodyBox(o.body));
  if (!Array.isArray(o.wf)) o.wf = S.wf; if (!Array.isArray(o.wr)) o.wr = S.wr; if (!(o.gy > 0)) o.gy = S.gy;
  o.parts = (Array.isArray(o.parts) ? o.parts : []).filter((q) => q && Array.isArray(q.p) && Array.isArray(q.f)).map(teilPruefen); if (!o.parts.length) delete o.parts;   /* Klappen und Luftbremsen (v0.22) */
  o.fen = fensterReihen(o).filter((q) => q && typeof q === "object").map(fenPruefen); if (!o.fen.length) delete o.fen;   /* Fenster und Türen (v0.30) */
  o.tuer = tuerReihen(o).filter((q) => q && typeof q === "object").map(tuerPruefen); if (!o.tuer.length) delete o.tuer;
  if (o.brk && !(isFinite(o.brk.v) && isFinite(o.brk.h))) delete o.brk;   /* Sollbruchstellen (v0.35) */
  if (!Array.isArray(o.engs)) o.engs = S.engs; o.engs = o.engs.filter((e) => Array.isArray(e) && e.length === 3); if (o.engPa && (!Array.isArray(o.engPa) || !o.engPa.some(Boolean))) delete o.engPa;
  return o;
}
export function rundeModell(m) { ["body", "wing", "htail", "vtail", "eng", "tf", "tr"].concat(teile(m).map((q, i) => i)).forEach((k) => { const x = typeof k === "number" ? m.parts[k] : m[k]; x.p = x.p.map((q) => q.map(r3)); x.f.forEach((f) => { f.r = r3(f.r); f.m = r3(f.m); }); }); return m; }

// ---------- Triebwerk: gedrehte Felge ----------
const rot = (p) => [p[2], p[1], -p[0]], back = (q) => [-q[2], q[1], q[0]];
export function gedreht(m) { return { p: m.p.map(rot), f: m.f }; }
// Seit v0.12: Die Fan-Fläche muss nicht auf der Triebwerks-Achse liegen (verschobene Triebwerks-Netze behalten ihren Fan).
function fanCheck(M, f) {
  if (!f || f.v.length < 8) return false;
  const P = f.v.map((i) => M.p[i]); let x0 = 0, cy = 0, cz = 0; P.forEach((q) => { x0 += q[0]; cy += q[1]; cz += q[2]; }); x0 /= P.length; cy /= P.length; cz /= P.length;
  let rmin = 1e9, rmax = 0; for (const q of P) { if (Math.abs(q[0] - x0) > 0.012 * Math.max(1, Math.hypot(q[1] - cy, q[2] - cz))) return false; const r = Math.hypot(q[1] - cy, q[2] - cz); rmin = Math.min(rmin, r); rmax = Math.max(rmax, r); }
  return rmax > 0.04 && rmin / rmax > 0.85;
}
export function istFanFlaeche(m, f) { return fanCheck(gedreht(m), f); }
export function fanFlaecheGedreht(M, f) { return fanCheck(M, f); }
export function triebwerkTris(m, ohneFan) {
  const M = gedreht(m), fan = new Set(), weg = ohneFan === "weg"; M.f.forEach((f, i) => { if (f.rim && fanCheck(M, f) && (!ohneFan || weg)) fan.add(i); });   /* "weg" (v0.15.5): Fan-Fläche ganz weglassen, weil der Fan als eigenes drehendes Teil kommt (vorher blieb eine Scheibe stehen und verdeckte ihn) */
  const rest = meshTris({ p: M.p, f: M.f.filter((_, i) => !fan.has(i)).map((f) => (f.rim ? Object.assign({}, f, { rim: null }) : f)) }, false);
  if (!weg) fan.forEach((i) => { const f = M.f[i]; felgeTris(M, Object.assign({}, f, { rim: Object.assign({ sp: RIM_FAN.sp }, f.rim) })).forEach((t) => rest.push(t)); });   /* ältere Fans bekommen den Spinner auch */
  return rest.map((t) => ({ q: t.q.map(back), f: t.f }));
}
const spiegelTris = (tris) => tris.map((t) => { const q = t.q.map((v) => [-v[0], v[1], v[2]]); return { q: [q[0], q[2], q[1]], f: t.f }; });
const versetzt = (tris, o) => tris.map((t) => ({ q: t.q.map((v) => [v[0] + o[0], v[1] + o[1], v[2] + o[2]]), f: t.f }));
/* Fans als eigene drehbare Teile (seit v0.15.4): je Fan-Fläche { c: Mittelpunkt im Triebwerks-Netz, g: Geometrie um den Mittelpunkt }. Achse = z des Triebwerks. */
export function triebwerkFans(m, renderer, sx) {
  const M = gedreht(m), out = [];
  M.f.forEach((f) => {
    if (!f.rim || !fanCheck(M, f)) return;
    const T = felgeTris(M, Object.assign({}, f, { rim: Object.assign({ sp: RIM_FAN.sp }, f.rim) })).map((t) => ({ q: t.q.map(back), f: t.f }));
    const P = f.v.map((i) => m.p[i]), c = [0, 0, 0]; P.forEach((q) => { c[0] += q[0] / P.length; c[1] += q[1] / P.length; c[2] += q[2] / P.length; });
    const V = versetzt(T, [-c[0], -c[1], -c[2]]);
    out.push({ c: sx ? [-c[0], c[1], c[2]] : c, g: glatt(geoAus(sx ? spiegelTris(V) : V, renderer)) });
  });
  return out;
}
export function triebwerkGeo(m, renderer, sx, ohneFan) { const T = triebwerkTris(m, ohneFan); return geoAus(sx ? spiegelTris(T) : T, renderer); }
// Alle Triebwerks-Stellen (gespiegelt)
export function alleTriebwerke(m) { const out = []; (m.engs || []).forEach((e, i) => { out.push({ p: e, i: i, sx: false }); if (e[0] > ENG_X) out.push({ p: [-e[0], e[1], e[2]], i: i, sx: true }); }); return out; }
export function anzahlTriebwerke(m) { return alleTriebwerke(m).length; }

// ---------- Propeller (seit v0.14) ----------
// m.art = "turbine" (Standard) oder "prop". Propeller stehen frei vor der Gondel (das Triebwerks-Netz ohne Fan; mit pr.gondel = false ganz ohne),
// Blätter prozedural aus m.pr: n Blätter, d Durchmesser (m), bw größte Blatttiefe (× Radius), tw Anstellwinkel bei 75 % (°), sw Pfeilung der Spitze,
// sr Spinner-Radius (× Radius), sp Spinner-Länge (× Spinner-Radius), dz Abstand vor der Gondel (m), Farben c (Blätter), cs (Spinner), tip = gelbe Spitzen.
export const PROP_DEF = { n: 4, d: 3.4, bw: 0.2, tw: 28, sw: 0.25, sr: 0.13, sp: 1.7, dz: 0.12, gondel: true, c: "#2B2D31", cs: "#E9EAEC", tip: true };
export const istProp = (m) => m.art === "prop";
export function propParams(m) { return Object.assign({}, PROP_DEF, m.pr || {}); }
export function propellerTris(pr) {
  const out = [], R = Math.max(0.2, pr.d / 2), n = Math.max(1, Math.min(8, Math.round(pr.n))), rs = Math.max(0.03, R * pr.sr), K = 12, TAU = Math.PI * 2;
  const BL = { c: pr.c, r: 0.45, m: 0.35, t: "" }, TIP = { c: "#E8C547", r: 0.5, m: 0.1, t: "" }, SP = { c: pr.cs, r: 0.3, m: 0.6, t: "" };
  const tri = (a, b, c, want, fp) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; out.push({ q: nn[0] * want[0] + nn[1] * want[1] + nn[2] * want[2] >= 0 ? [a, b, c] : [a, c, b], f: fp }); };
  const quad = (a, b, c, d, want, fp) => { tri(a, b, c, want, fp); tri(a, c, d, want, fp); };
  for (let k = 0; k < n; k++) {
    const ph = k / n * TAU, er = [Math.cos(ph), Math.sin(ph), 0], et = [-Math.sin(ph), Math.cos(ph), 0], secs = [];
    for (let j = 0; j <= K; j++) {
      const u = j / K, r = rs * 0.85 + (R - rs * 0.85) * u, ch = Math.max(0.02, pr.bw * R * (0.55 + 1.5 * u - 1.75 * u * u) * (j === K ? 0.45 : 1)), th = ch * (0.12 - 0.07 * u);
      const be = (pr.tw + 24 * (0.75 - u)) * Math.PI / 180, cd = [et[0] * Math.cos(be), et[1] * Math.cos(be), Math.sin(be)], nd = [-et[0] * Math.sin(be), -et[1] * Math.sin(be), Math.cos(be)];
      const sw = -pr.sw * R * 0.3 * u * u, c0 = [er[0] * r + et[0] * sw, er[1] * r + et[1] * sw, 0], P = (a, b) => [c0[0] + cd[0] * a + nd[0] * b, c0[1] + cd[1] * a + nd[1] * b, c0[2] + cd[2] * a + nd[2] * b];
      secs.push({ p: [P(0.4 * ch, 0), P(0.02 * ch, th / 2), P(-0.6 * ch, 0), P(0.02 * ch, -th / 2)], c: c0, u: u });
    }
    for (let j = 0; j < K; j++) { const A = secs[j], B = secs[j + 1], fp = pr.tip && A.u >= 0.9 ? TIP : BL; for (let i = 0; i < 4; i++) { const i2 = (i + 1) % 4, mid = [(A.p[i][0] + A.p[i2][0]) / 2 - A.c[0], (A.p[i][1] + A.p[i2][1]) / 2 - A.c[1], (A.p[i][2] + A.p[i2][2]) / 2 - A.c[2]]; quad(A.p[i], A.p[i2], B.p[i2], B.p[i], mid, fp); } }
    const T = secs[K]; tri(T.p[0], T.p[1], T.p[2], er, pr.tip ? TIP : BL); tri(T.p[0], T.p[2], T.p[3], er, pr.tip ? TIP : BL);
  }
  // Spinner: von etwas hinter der Blattebene bis zur Spitze nach vorne (+z)
  const L = rs * pr.sp, z0 = -rs * 0.6, M = 32, J = 10, rr = (u) => rs * Math.pow(Math.max(0, 1 - u * u), 0.5) * Math.pow(1 - u, 0.3), zz = (u) => u * L, pt = (z, r, a) => [r * Math.cos(a), r * Math.sin(a), z];
  for (let k = 0; k < M; k++) {
    const a = k / M * TAU, b = (k + 1) / M * TAU, am = (a + b) / 2, out2 = [Math.cos(am), Math.sin(am), 0];
    quad(pt(z0, rs, a), pt(z0, rs, b), pt(0, rs, b), pt(0, rs, a), out2, SP); tri([0, 0, z0], pt(z0, rs, a), pt(z0, rs, b), [0, 0, -1], SP);
    for (let j = 0; j < J; j++) { const u0 = j / J, u1 = (j + 1) / J, w = [Math.cos(am), Math.sin(am), 0.6]; if (j === J - 1) tri(pt(zz(u0), rr(u0), a), pt(zz(u0), rr(u0), b), [0, 0, zz(1)], w, SP); else quad(pt(zz(u0), rr(u0), a), pt(zz(u0), rr(u0), b), pt(zz(u1), rr(u1), b), pt(zz(u1), rr(u1), a), w, SP); }
  }
  return out;
}
export function propGeo(pr, renderer, sx) { const T = propellerTris(pr); return glatt(geoAus(sx ? spiegelTris(T) : T, renderer), 30); }
// Lage des Propellers relativ zur Triebwerks-Stelle: vor der Gondel (Gondel-Front + Abstand) oder direkt an der Stelle
export function propOffset(m) { const pr = propParams(m); return [0, 0, (pr.gondel ? bodyBox(m.eng).z1 : 0) + pr.dz]; }
// Anzahl der Antriebe setzen (seit v0.14): Turbine 2 oder 4, Propeller 1 (vorne an der Nase), 2 oder 4. Stellen grob am Flügel.
export function setzeAnzahl(m, n) {
  delete m.engPa;   /* Parents der alten Stellen (v0.44) */
  const wb = bodyBox(m.wing), bb = bodyBox(m.body), eb = bodyBox(m.eng), R = reifenMass(gedreht(m.eng)).R, half = wb.W / 2, prop = istProp(m);
  if (!m.pr) m.pr = {};
  if (n === 1) { m.engs = [[0, Math.round((bb.y0 + bb.y1) / 2 * 100) / 100, Math.round((bb.z1 + 0.05) * 100) / 100]]; m.pr.gondel = false; return; }
  if (prop) m.pr.gondel = true;
  const y = prop ? wb.y0 + R * 0.3 : wb.y0 - R * 0.95, z = prop ? wb.z1 - eb.L * 0.15 : wb.z1 + eb.L * 0.15, r2 = (v) => Math.round(v * 100) / 100;
  const x1 = (m.engs[0] && m.engs[0][0] > ENG_X) ? m.engs[0][0] : Math.max(bb.W / 2 + R + 1, half * 0.34);
  m.engs = [[r2(x1), r2(y), r2(z)]];
  if (n === 4) m.engs.push([r2(Math.max(x1 + 2 * R + 1.5, half * 0.62)), r2(y + (prop ? 0 : 0.25)), r2(z - (prop ? 0.4 : 1.2))]);
}
// Fahrwerksbeine: [x, z, Reifen, Bug?] (Modell-Koordinaten, x mit Vorzeichen)
export function alleBeine(m) {
  const out = [], nf = m.wf[0] > ENG_X;
  out.push({ x: nf ? m.wf[0] : 0, z: m.wf[1], k: "tf", nose: true, sx: false }); if (nf) out.push({ x: -m.wf[0], z: m.wf[1], k: "tf", nose: true, sx: true });
  out.push({ x: m.wr[0], z: m.wr[1], k: "tr", nose: false, sx: false }); out.push({ x: -m.wr[0], z: m.wr[1], k: "tr", nose: false, sx: true });
  out.forEach((b) => { const rm = reifenMass(m[b.k]); b.R = rm.R; if (m[b.k].p.length) { let Rt = 0; reifenTeile(m[b.k]).forEach((w) => { Rt = Math.max(Rt, w.R - w.c[1]); }); if (Rt > 0.05) b.R = Rt; }   /* Aufstandstiefe unter der Achse: bei verschobenen Rädern nicht der Abstand zum Ursprung (v0.15.4) */
    const g0 = reifenGruppen(m[b.k])[0]; let hw = 0; if (g0) g0.v.forEach((i) => { hw = Math.max(hw, Math.abs(m[b.k].p[i][0])); }); b.hw = hw || rm.hw; });   /* Beinabstand nach dem ersten Rad (v0.15.4) */
  return out;
}
// ---------- Rumpfteile (v0.44) ----------
/* Netz eines beweglichen Teils zum Zeichnen (Fahrwerksklappen bekommen Dicke) */
export const teilNetz = (q) => (istLuke(q) ? lukeNetz(q) : q);
/* Modell fürs Spiel: alle Rumpfteile in den Rumpf eingebaut, damit Schaden, Zerbrechen, Verformen und Wasser sie wie bisher als Rumpf behandeln. Ohne Rumpfteile kommt m selbst zurück */
export function rumpfGanz(m) {
  const R = teile(m).filter((q) => q.t === "body"), S = teile(m).filter((q) => istLuke(q) && q.sch > 0.02); if (!R.length && !S.length) return m; const kopie = (M) => ({ p: M.p.slice(), f: M.f.slice() }), b = kopie(m.body), w = S.some(amFluegel) ? kopie(m.wing) : m.wing; R.forEach((q) => netzDazu(b, q));
  S.forEach((q) => { const N = schachtNetz(q); if (N) netzDazu(amFluegel(q) ? w : b, N); });   /* Schächte hinter den Fahrwerksklappen (v0.45), danach sch = 0, damit sie nicht doppelt kommen */
  const o = Object.assign({}, m, { body: b, wing: w, parts: teile(m).filter((q) => q.t !== "body").map((q) => (S.indexOf(q) >= 0 ? Object.assign({}, q, { sch: 0 }) : q)) }); if (!o.parts.length) delete o.parts; return o;
}
/* zusammenhängende Körper eines Netzes: [[Flächen-Nummern] …], der größte (nach Oberfläche) zuerst */
export function koerper(M) {
  const A = (f) => { const n = [0, 0, 0]; f.v.forEach((i, k) => { const a = M.p[i], b = M.p[f.v[(k + 1) % f.v.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }); return Math.hypot(n[0], n[1], n[2]) / 2; };
  return reifenGruppen(M).map((g) => ({ f: g.f, a: g.f.reduce((s, fi) => s + A(M.f[fi]), 0) })).sort((a, b) => b.a - a.a).map((g) => g.f);
}
/* Flächen aus einem Netz herausnehmen: gibt das neue Netz zurück, M behält den Rest */
export function herausnehmen(M, flaechen) {
  const S = new Set(flaechen), nimm = (ok) => { const id = new Map(), p = [], f = []; M.f.forEach((q, fi) => { if (S.has(fi) !== ok) return; f.push(Object.assign({}, q, { v: q.v.map((i) => { if (!id.has(i)) { id.set(i, p.length); p.push(M.p[i].slice()); } return id.get(i); }) })); }); return { p: p, f: f }; };
  const neu = nimm(true), rest = nimm(false); M.p = rest.p; M.f = rest.f; return neu;
}
const kNr = (m, base) => { const v = new Set(teile(m).map((q) => q.n)); let i = 1; while (v.has(base + " " + i)) i++; return base + " " + i; };
/* Lose Körper im Rumpf zu eigenen Rumpfteilen machen (der größte bleibt der Rumpf). sehr kleine, die sich berühren, bleiben eigene Teile. Gibt die Anzahl zurück */
export function koerperTrennen(m, Q) {
  const M = Q || m.body, K = koerper(M); if (K.length < 2) return 0; const L = K.slice(1).map((f) => herausKopie(M, f)), alle = []; K.slice(1).forEach((f) => f.forEach((i) => alle.push(i))); herausnehmen(M, alle); if (!Array.isArray(m.parts)) m.parts = [];
  L.forEach((n) => { n.t = "body"; n.n = Q ? kNr(m, String(Q.n || TEIL_NAME.body).replace(/ \d+$/, "")) : kNr(m, TEIL_NAME.body); if (Q && Q.pa) n.pa = Q.pa; m.parts.push(teilPruefen(n)); }); return L.length;
}
function herausKopie(M, fl) { const id = new Map(), o = { p: [], f: [] }; fl.forEach((fi) => { const q = M.f[fi]; o.f.push(Object.assign({}, q, { v: q.v.map((i) => { if (!id.has(i)) { id.set(i, o.p.length); o.p.push(M.p[i].slice()); } return id.get(i); }) })); }); return o; }
/* Neues Rumpfteil: form = "quader" | "zylinder" | "halb" | "kuppel" | "tropfen"; seite = links und rechts je eins, sonst mittig (halbes Netz, wird gespiegelt) */
export function neuesRumpfteil(m, form, seite) {
  const b = bodyBox(m.body), zm = (b.z0 + b.z1) / 2, r = Math.max(0.3, b.W / 2 * 0.45), L = Math.max(1.2, (b.z1 - b.z0) * 0.14), P = { c: (m.body.f.find((f) => !f.t) || {}).c || "#D7D9DC", r: 0.45, m: 0.2 }, s = schnittBox(m.body, 2, zm + 0.013) || b, x0 = seite ? s.x1 : 0, y0 = seite ? (s.y0 + s.y1) / 2 : form === "kuppel" || form === "halb" ? s.y1 : s.y0; let q;
  if (form === "quader") { q = startFluegel(r * 2, L, r, 0, P.c, 0); if (seite) q = voll(q); q.p.forEach((p) => { p[1] -= r / 2; }); }
  else if (form === "zylinder") q = lathe([[-L / 2, r * 0.6], [L / 2, r * 0.6]], 24, 0, !seite, [P, P], () => P);
  else if (form === "kuppel") { const n = 6; q = drehHoch(Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8]; }), 24, !seite, P); }
  else { const n = 12, prof = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, v = form === "tropfen" ? Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.8) : Math.pow(Math.sin(Math.PI * u), 0.55); return [(u - 0.5) * L * 1.6, Math.max(0.02, v * r * 0.75)]; }); q = lathe(prof, 24, 0, !seite, [P, P], () => P); }
  q.p.forEach((p) => { p[0] = Math.max(0, r3(p[0] + x0)); p[1] = r3(p[1] + y0); p[2] = r3(p[2] + zm); });
  q.t = "body"; q.n = kNr(m, TEIL_NAME.body); return teilPruefen(q);
}
/* gespiegelte Hälfte dazu, damit ein mittig gebautes Teil auch seitlich stehen kann */
function voll(q) { const n = q.p.length, o = { p: q.p.map((p) => p.slice()), f: q.f.map((f) => Object.assign({}, f, { v: f.v.slice() })) }, id = q.p.map((p, i) => { if (Math.abs(p[0]) < 1e-6) return i; o.p.push([-p[0], p[1], p[2]]); return o.p.length - 1; }); void n; q.f.forEach((f) => o.f.push(Object.assign({}, f, { v: f.v.map((i) => id[i]).reverse() }))); return o; }
/* Drehkörper um die Hochachse: prof = [[Radius, Höhe] …] von unten nach oben */
function drehHoch(prof, N, half, P) {
  const m = { p: [], f: [] }, K = half ? N / 2 + 1 : N, ring = prof.map((q) => { if (q[0] < 1e-3) { m.p.push([0, r3(q[1]), 0]); return [m.p.length - 1]; } const l = []; for (let k = 0; k < K; k++) { const a = half ? k / (K - 1) * Math.PI : k / N * Math.PI * 2; m.p.push([half && (k === 0 || k === K - 1) ? 0 : r3(q[0] * Math.sin(a)), r3(q[1]), r3(-q[0] * Math.cos(a))]); l.push(m.p.length - 1); } return l; });
  for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < (half ? K - 1 : N); k++) { const a = ring[i], b = ring[i + 1], k1 = (k + 1) % a.length, v = b.length === 1 ? [a[k], a[k1], b[0]] : [a[k], a[k1], b[k1], b[k]], c = m.p[a[k]], d = m.p[a[k1]]; face(m, v, [(c[0] + d[0]) / 2 + 1e-4, 0.3, (c[2] + d[2]) / 2], P); }
  face(m, ring[0].slice(), [0, -1, 0], P); return m;
}
// Maße und Schwerpunkt: Schwerpunkt längs knapp vor dem Hauptfahrwerk (Bugrad trägt ≈ 8 %), Höhe = Rumpfmitte
/* Kasten des Höhenleitwerks samt herausgeschnittenem Taileron */
function hlwBox(m) { const g = teile(m).filter((q) => q.ganz); return bodyBox(g.length ? { p: g.reduce((a, q) => a.concat(q.p), m.htail.p) } : m.htail); }
export function masse(m) {
  m = rumpfGanz(m);
  const bb = bodyBox(m.body), wb = bodyBox(m.wing), hb = hlwBox(m), vb = bodyBox(m.vtail); let ex = 0, ey0 = 1e9, ez0 = 1e9, ez1 = -1e9; const er = reifenMass(gedreht(m.eng));   // Triebwerk-Radius (gedreht: Achse x)
  const eb = bodyBox({ p: m.eng.p.map((q) => [Math.abs(q[0]), q[1], q[2]]) });
  const pR = istProp(m) ? propParams(m).d / 2 : 0;
  alleTriebwerke(m).forEach((e) => { ex = Math.max(ex, Math.abs(e.p[0]) + Math.max(er.R, pR)); ey0 = Math.min(ey0, e.p[1] + eb.y0); ez0 = Math.min(ez0, e.p[2] + eb.z0); ez1 = Math.max(ez1, e.p[2] + eb.z1); });
  const zcg = m.wr[1] + 0.08 * (m.wf[1] - m.wr[1]), ycg = (bb.y0 + bb.y1) / 2;
  return { L: Math.max(bb.z1, wb.z1, ez1, hb.z1, vb.z1) - Math.min(bb.z0, wb.z0, ez0, hb.z0, vb.z0), span: Math.max(bb.W, wb.W, ex * 2, hb.W), H: Math.max(bb.y1, wb.y1, hb.y1, vb.y1), body: bb, wing: wb, htail: hb, vtail: vb, cg: [0, ycg, zcg], engR: er.R, engY0: ey0 === 1e9 ? null : ey0 };
}
// Glatt schattieren (seit v0.13): Normalen je Punkt aus den angrenzenden Dreiecken mitteln, aber nur über Kanten flacher als „grad“ –
// runde Teile (Rumpf, Triebwerk, Spinner) wirken glatt, echte Kanten (Flügelkante, Deckel, Fenster-Ränder) bleiben scharf.
export const GLATT_GRAD = 35;
export function glatt(G, grad) {
  const g = G.geo, P = g.attributes.position.array, nT = P.length / 9, cosG = Math.cos((grad || GLATT_GRAD) * Math.PI / 180), fn = new Float32Array(nT * 3), fa = new Float32Array(nT);
  for (let t = 0; t < nT; t++) { const o = t * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; fa[t] = l; }
  const key = (i) => Math.round(P[i] * 2000) + "," + Math.round(P[i + 1] * 2000) + "," + Math.round(P[i + 2] * 2000), M = new Map();
  for (let v = 0; v < nT * 3; v++) { const k = key(v * 3); let l = M.get(k); if (!l) M.set(k, (l = [])); l.push(v); }
  const N = new Float32Array(P.length);
  M.forEach((l) => l.forEach((v) => { const t = (v / 3) | 0; let x = 0, y = 0, z = 0; l.forEach((w) => { const u = (w / 3) | 0, d = fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2]; if (d >= cosG) { x += fn[u * 3] * fa[u]; y += fn[u * 3 + 1] * fa[u]; z += fn[u * 3 + 2] * fa[u]; } }); const n = Math.hypot(x, y, z) || 1; N[v * 3] = x / n; N[v * 3 + 1] = y / n; N[v * 3 + 2] = z / n; }));
  if (G.nv) for (let i = 0; i < N.length; i += 3) if (G.nv[i] || G.nv[i + 1] || G.nv[i + 2]) { N[i] = G.nv[i]; N[i + 1] = G.nv[i + 1]; N[i + 2] = G.nv[i + 2]; }   /* Rumpf mit Türen und Fenstern: Normalen vom unzerschnittenen Rumpf (v0.39.3) */
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  G.mats.forEach((m) => { m.flatShading = false; m.needsUpdate = true; });
  return G;
}
// Fahrwerksbein als Zylinder (Länge 1, von y = 0 nach unten), skaliert beim Federn
export function beinGeo() { const g = new THREE.CylinderGeometry(0.11, 0.13, 1, 10); g.translate(0, -0.5, 0); return g; }
export const BEIN_MAT = new THREE.MeshStandardMaterial({ color: 0x9C9FA4, roughness: 0.35, metalness: 0.85, flatShading: true });

// ---------- Reifen in einzelne Räder teilen (seit v0.15.4) ----------
// Ein Reifen-Netz kann mehrere getrennte Räder enthalten (Zwillingsreifen, Bogie: „Reifen duplizieren“). Jedes Rad bekommt seine eigene Drehachse
// durch seine eigene Mitte (y, z), auch wenn es im Editor verschoben wurde – sonst eiert es. Rückgabe: [{ c: [0, cy, cz], t: Netz um die Mitte, R }]
export function reifenGruppen(mesh) {
  const par = mesh.p.map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  mesh.f.forEach((f) => { for (let k = 1; k < f.v.length; k++) par[find(f.v[k])] = find(f.v[0]); });
  const groups = new Map(); mesh.f.forEach((f, fi) => { const r = find(f.v[0]); let g = groups.get(r); if (!g) groups.set(r, (g = { f: [], v: new Set() })); g.f.push(fi); f.v.forEach((i) => g.v.add(i)); });
  return Array.from(groups.values()).map((g) => ({ f: g.f, v: Array.from(g.v) }));
}
export function reifenTeile(mesh) {
  const out = [];
  reifenGruppen(mesh).forEach((g) => {
    const idx = g.v, map = new Map(); idx.forEach((i, k) => map.set(i, k));
    let cy = 0, cz = 0; idx.forEach((i) => { cy += mesh.p[i][1] / idx.length; cz += mesh.p[i][2] / idx.length; });
    const t = { p: idx.map((i) => [mesh.p[i][0], mesh.p[i][1] - cy, mesh.p[i][2] - cz]), f: g.f.map((fi) => { const f = mesh.f[fi], h = Object.assign({}, f, { v: f.v.map((i) => map.get(i)) }); if (f.rim) h.rim = Object.assign({}, f.rim); return h; }) };
    let R = 0; t.p.forEach((q) => { R = Math.max(R, Math.hypot(q[1], q[2])); });
    out.push({ c: [0, cy, cz], t: t, R: R || 0.3 });
  });
  return out;
}
/* Rumpf fürs Rendern (v0.30): mit Fenstern und Türen als Boolean-Schnitt, sonst wie bisher */
export function rumpfGeo(m, renderer) { return hatOeffnungen(m) ? glatt(geoAus(rumpfMitOeffnungen(m).tris, renderer)) : glatt(bodyGeo({ body: m.body, archOn: false }, renderer)); }
// ---------- Fertiges Flugzeug fürs Spiel ----------
// group liegt im Schwerpunkt (Modell-Koordinaten minus cg). legs[i]: { node (oben am Anschlag), strut, wheel (Gruppe mit Reifen), A: Anschlag
// relativ zum Schwerpunkt, R, nose, Lr: Beinlänge ungefedert (Anschlag → Radmitte) }.
const CACHE = new Map();
export function flugzeugAusModell(d, renderer) {
  const m = rumpfGanz(d.mdl), key = JSON.stringify(m), M = masse(m), cg = M.cg;
  let c = CACHE.get(key);
  if (!c) {
    const rad = (t, N) => reifenTeile(t).map((w) => ({ c: w.c, R: w.R, g: [tireGeo(feinReifen(w.t, N), renderer, false), tireGeo(feinReifen(w.t, N), renderer, true)] })), tf = rad(m.tf, 32), tr = rad(m.tr, 48);
    c = { prop: istProp(m) ? [propGeo(propParams(m), renderer, false), propGeo(propParams(m), renderer, true)] : null, body: rumpfGeo(m, renderer), wing: glatt(bodyGeo({ body: m.wing, archOn: false }, renderer)), htail: glatt(bodyGeo({ body: m.htail, archOn: false }, renderer)), vtail: glatt(bodyGeo({ body: m.vtail, archOn: false }, renderer)), eng: [glatt(triebwerkGeo(m.eng, renderer, false, istProp(m) ? true : "weg")), glatt(triebwerkGeo(m.eng, renderer, true, istProp(m) ? true : "weg"))], fans: istProp(m) ? [[], []] : [triebwerkFans(m.eng, renderer, false), triebwerkFans(m.eng, renderer, true)],
      tf: tf, tr: tr, leg: beinGeo(), parts: teile(m).map((q) => glatt(bodyGeo({ body: teilNetz(q), archOn: false }, renderer))),
      tueren: hatOeffnungen(m) ? rumpfMitOeffnungen(m).tueren.map((D) => ({ D: D, g: [glatt(geoAus(tuerTris(D, false), renderer)), glatt(geoAus(tuerTris(D, true), renderer))] })) : [] };
    CACHE.set(key, c); if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
  }
  const g = new THREE.Group(), add = (G, x, y, z, par) => { const o = new THREE.Mesh(G.geo, G.mats); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; (par || g).add(o); return o; };
  const fx = flexHinges(m).length ? new Flex(d) : null;   /* Flügelbiegung (seit v0.21): eigene Materialien, damit gleiche Modelle nicht zusammen biegen */
  const netz = {};   /* v0.35: Netze der Teile für das Schadensmodell (zerstoerung.js zerlegt sie an den Bruchstellen) */
  netz.body = add(c.body, -cg[0], -cg[1], -cg[2]);
  if (fx) { const wo = new THREE.Mesh(c.wing.geo, fx.macheMats(c.wing.mats)); wo.position.set(-cg[0], -cg[1], -cg[2]); wo.castShadow = true; wo.receiveShadow = true; wo.customDepthMaterial = fx.tiefe(); g.add(wo); netz.wing = wo; } else netz.wing = add(c.wing, -cg[0], -cg[1], -cg[2]);
  netz.htail = add(c.htail, -cg[0], -cg[1], -cg[2]); netz.vtail = add(c.vtail, -cg[0], -cg[1], -cg[2]); netz.parts = [];
  const teileAn = teile(m).map((q, i) => {   /* Klappen und Luftbremsen (v0.22): eigene Material-Kopien, Drehung im Shader */
    const an = new TeilAnim(q, fx && amFluegel(q) ? fx.uni : null, klappeVon(m, q)), G = c.parts[i], o = new THREE.Mesh(G.geo, an.macheMats(G.mats)); o.position.set(-cg[0], -cg[1], -cg[2]); o.castShadow = true; o.receiveShadow = true; o.customDepthMaterial = an.tiefe(); g.add(o); netz.parts.push({ mesh: o, pt: q }); if (istLuke(q)) an.setze(q.zu ? 0 : 1); return an;
  });
  const engs = [], props = [], fans = [], pr = propParams(m), po = propOffset(m);
  alleTriebwerke(m).forEach((e, k) => {
    if (!istProp(m) || pr.gondel) {
      const eo = add(c.eng[e.sx ? 1 : 0], e.p[0] - cg[0], e.p[1] - cg[1], e.p[2] - cg[2]); engs.push(eo); eo.userData.k = k; eo.userData.p = e.p; if (fx) fx.anhaengen(eo, e.p[0]);
      c.fans[e.sx ? 1 : 0].forEach((F, k) => { const n = new THREE.Group(); n.position.set(F.c[0], F.c[1], F.c[2]); eo.add(n); add(F.g, 0, 0, 0, n); fans.push({ node: n, dir: (e.i + k) % 2 ? -1 : 1, a: Math.random() * 6 }); });   /* Fan dreht um die Triebwerksachse (z) */
    }
    if (istProp(m)) { const pn = propNode(c.prop[e.sx ? 1 : 0], pr, e.sx, [e.p[0] - cg[0] + po[0], e.p[1] - cg[1] + po[1], e.p[2] - cg[2] + po[2]], g); pn.k = k; pn.p = e.p; props.push(pn); if (fx) fx.anhaengen(pn.node, e.p[0]); }
  });
  const legs = alleBeine(m).map((b) => {
    const node = new THREE.Group(); node.position.set(b.x - cg[0], m.gy - cg[1], b.z - cg[2]); g.add(node);
    const steer = new THREE.Group(); node.add(steer);
    const strut = new THREE.Mesh(c.leg, BEIN_MAT); strut.castShadow = true; strut.position.x = b.sx ? b.hw * 0.9 : -b.hw * 0.9; if (b.nose && Math.abs(b.x) < ENG_X) strut.position.x = 0; const paar = b.nose && Math.abs(b.x) >= ENG_X && Math.abs(b.x) < PAAR_X; if (paar) strut.position.x = -b.x;   /* v0.67: Doppelrad am Bug = ein Bein in der Mitte */ if (m.bd > 0) strut.scale.x = strut.scale.z = m.bd; if (m.fest && !b.nose) strut.visible = false; steer.add(strut);   /* v0.54: bd = Dicke der Beine; fest = festes Fahrwerk, das Hauptbein ist dann ein Rumpfteil (Federbein) */
    /* v0.28: Drehgestell (Bogie). Hat ein Hauptfahrwerk Räder hintereinander (z-Abstand über 0,3 m), hängen sie an einem Gelenk in ihrer Mitte
       und können wippen: in der Luft hängen die hinteren Räder tiefer, beim Aufsetzen kommen sie zuerst auf, dann legt sich das Gestell flach. */
    const zs = c[b.k].map((W) => W.c[2]), zMin = Math.min.apply(null, zs), zMax = Math.max.apply(null, zs), bogie = !b.nose && c[b.k].length > 1 && zMax - zMin > 0.3;
    const wheel = new THREE.Group(); let piv = wheel, pc = [0, 0, 0];
    if (bogie) { pc = [0, c[b.k].reduce((q, W) => q + W.c[1], 0) / c[b.k].length, (zMin + zMax) / 2]; piv = new THREE.Group(); piv.position.set(0, pc[1], pc[2]); wheel.add(piv); }
    const tyres = c[b.k].map((W) => { const G = W.g[b.sx ? 1 : 0], o = new THREE.Mesh(G.geo, G.mats); o.position.set(W.c[0] - pc[0], W.c[1] - pc[1], W.c[2] - pc[2]); o.castShadow = true; piv.add(o); return { m: o, R: W.R }; }), tm = tyres[0].m; steer.add(wheel); if (paar) { const ax = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), BEIN_MAT), r = Math.max(0.03, b.R * 0.13); ax.scale.set(r, Math.abs(b.x), r); ax.rotation.z = Math.PI / 2; ax.position.set(-b.x / 2, c[b.k][0].c[1], c[b.k][0].c[2]); ax.castShadow = true; wheel.add(ax); }   /* Achse vom Bein zum Rad */
    const Lr = Math.max(0.2, m.gy - b.R);
    const bog = bogie ? { node: piv, pc: pc, pts: c[b.k].map((W) => ({ y: W.c[1] - pc[1], z: W.c[2] - pc[2], R: W.R })), a: BOGIE_LUFT, v: 0 } : null;
    return { node: node, steer: steer, strut: strut, wheel: wheel, tyre: tm, tyres: tyres, bog: bog, A: [b.x - cg[0], m.gy - cg[1], b.z - cg[2]], R: b.R, nose: b.nose, Lr: Lr, spin: 0, ein: einfahrLage(m, b.nose), sx: b.sx && !(b.nose && Math.abs(b.x) < ENG_X), x: b.x, paar: paar };
  });
  const tueren = [];   /* Türen (v0.30): Knoten am Gelenk, Türblatt um −Gelenk versetzt; geschlossen gestellt */
  if (c.tueren.length) { const tg = new THREE.Group(); tg.position.set(-cg[0], -cg[1], -cg[2]); g.add(tg); c.tueren.forEach((T) => [false, true].forEach((sx) => { const n = new THREE.Group(); tg.add(n); add(T.g[sx ? 1 : 0], 0, 0, 0, n); tuerStellen(n, T.D, 0, 0, sx); tueren.push({ node: n, D: T.D, sx: sx }); })); }
  if (fx) fx.boden();
  return { group: g, legs: legs, engs: engs, props: props, fans: fans, M: M, flex: fx, teile: teileAn, tueren: tueren, netz: netz };
}
// Propeller-Knoten: drehender Rotor + halbdurchsichtige Scheibe (Bewegungsunschärfe bei hoher Drehzahl)
export function propNode(G, pr, sx, pos, par) {
  const node = new THREE.Group(); node.position.set(pos[0], pos[1], pos[2]); par.add(node);
  const rotor = new THREE.Mesh(G.geo, G.mats); rotor.castShadow = true; node.add(rotor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(pr.d / 2, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(pr.c).lerp(new THREE.Color("#9AA0A6"), 0.4), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.z = 0.01; node.add(disc);
  return { node: node, rotor: rotor, disc: disc, dir: sx ? -1 : 1, a: Math.random() * 6 };
}
/* Drehgestell-Winkel in der Luft (rad, um die Querachse): negativ = hintere Räder tiefer (v0.28) */
export const BOGIE_LUFT = -0.17;
/* Bugräder, die näher als das (m) an der Mitte stehen, gehören zu einem Bein und lenken um dessen Achse (v0.67) */
export const PAAR_X = 1.3;
// Bein zeichnen: Federweg c (m, eingefedert), Einfahren e (0 = draußen … 1 = drinnen), Lenkwinkel, Raddrehung
export function beinStellen(L, c, e, steer, spin) {
  const len = Math.max(0.05, L.Lr - c);
  const P = beinLage(L.ein, L.sx, e, L.node.quaternion);   /* seit v0.12: weich in die eingestellte Lage klappen */
  L.node.visible = !P.hide;
  L.node.position.set(L.A[0] + P.d[0], L.A[1] + P.d[1], L.A[2] + P.d[2]);
  const w = steer || 0; L.steer.rotation.y = w; if (L.paar) L.steer.position.set(-L.x * (1 - Math.cos(w)), 0, -L.x * Math.sin(w));   /* um das Bein in der Mitte drehen, nicht jedes Rad um sich selbst */
  L.strut.scale.y = len; L.wheel.position.y = -len; if (L.bog) L.bog.node.rotation.x = L.bog.a; if (L.tyres) L.tyres.forEach((W) => { W.m.rotation.x = (spin || 0) * L.R / W.R; }); else L.tyre.rotation.x = spin || 0;   /* jedes Rad dreht um seine eigene Achse (v0.15.4) */
}
export { cloneMesh };
