// ===== carmesh.js · Auto-Baukasten: Mesh-Daten, Modellier-Operationen, Radhaus-Boolean, Aufbau für three.js (seit v0.30) =====
// Ein Auto-Modell steckt in def.mdl (wird mit dem Auto gespeichert und exportiert):
//   { v: 1, body: Mesh, tf: Mesh, tr: Mesh, wf: [x, z], wr: [x, z], arch: Luft im Radhaus (m), archOn: true, wfv: Gewicht vorne (0–1) }
//   Mesh = { p: [[x, y, z], …], f: [{ v: [Eckpunkt-Indizes gegen den Uhrzeigersinn von außen], c: "#rrggbb", r: Rauheit, m: Metall, t: "" | "win" | "fl" | "rl" }] }
// Koordinaten im Modell: Boden y = 0, vorne +z, links +x (wie die Physik). Die Karosserie speichert nur die linke Hälfte (x ≥ 0),
// gespiegelt wird beim Zeichnen (wie ein Mirror-Modifier mit Clipping in Blender). Reifen sind ganze Meshes mit der Achse auf x,
// Mitte im Ursprung; rechts werden sie gespiegelt. wf/wr = Radmitte links (x = halbe Spur, z), die Höhe ergibt sich aus dem Reifenradius.
// Radhaus: live (wie ein Boolean-Modifier) werden Zylinder um jedes Rad aus der gespiegelten Karosserie geschnitten (BSP-CSG unten).
import * as THREE from "three";

export const EPS_X = 1e-4;
const r3 = (v) => Math.round(v * 1000) / 1000;
export const cloneMesh = (m) => ({ p: m.p.map((q) => q.slice()), f: m.f.map((f) => { const g = Object.assign({}, f, { v: f.v.slice() }); if (f.rim) g.rim = Object.assign({}, f.rim); return g; }) });
export const ekey = (a, b) => (a < b ? a + "_" + b : b + "_" + a);

// ---------- Grundformen ----------
export function boxHalf(W, H, L, y0, col) {
  const x1 = W / 2, z0 = -L / 2, z1 = L / 2, y1 = y0 + H;
  const p = [[0, y0, z0], [x1, y0, z0], [x1, y1, z0], [0, y1, z0], [0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, y1, z1]];
  const F = (v) => ({ v: v, c: col, r: 0.4, m: 0.35, t: "" });
  return { p: p, f: [F([1, 2, 6, 5]), F([3, 7, 6, 2]), F([0, 1, 5, 4]), F([4, 5, 6, 7]), F([0, 3, 2, 1])] };
}
export const TIRE_N = 64;   // Reifen-Auflösung (seit Raycrr v0.12, vorher 12)
export function cylTire(R, W, N) {
  N = N || TIRE_N; const p = [], f = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; p.push([W / 2, R * Math.cos(a), R * Math.sin(a)]); }
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; p.push([-W / 2, R * Math.cos(a), R * Math.sin(a)]); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; f.push({ v: [i, N + i, N + j, j], c: "#1C1C1C", r: 0.9, m: 0, t: "" }); }
  f.push({ v: Array.from({ length: N }, (_, i) => i), c: "#BDBDB6", r: 0.35, m: 0.8, t: "" });
  f.push({ v: Array.from({ length: N }, (_, i) => 2 * N - 1 - i), c: "#BDBDB6", r: 0.35, m: 0.8, t: "" });
  return { p: p, f: f };
}
// Startmodell aus den bisherigen Werten des Autos (Maße, Räder, Farbe)
export function startModell(d) {
  const W = (d.size && d.size[0]) || 1.8, L = (d.size && d.size[2]) || 4.2, R = d.R || 0.33, w = d.wheels;
  const zf = (w[0][1] + w[1][1]) / 2, zr = (w[2][1] + w[3][1]) / 2, xf = Math.abs(w[0][0]), xr = Math.abs(w[2][0]);
  return { v: 1, body: boxHalf(W, 0.85, L, 0.28, d.color || "#D8452A"), tf: cylTire(R, 0.24), tr: cylTire(R, 0.24), wf: [r3(xf), r3(zf)], wr: [r3(xr), r3(zr)], arch: 0.05, archOn: true, wfv: r3(-zr / (zf - zr)) };
}
export function normModell(m) {
  if (!m || !m.body || !m.tf || !m.tr) return null;
  const o = JSON.parse(JSON.stringify(m)); o.v = 1; o.tf = feinReifen(o.tf); o.tr = feinReifen(o.tr); if (!o.wf) o.wf = [0.8, 1.3]; if (!o.wr) o.wr = [0.8, -1.3]; if (o.arch == null) o.arch = 0.05; if (o.archOn == null) o.archOn = true; if (o.wfv == null) o.wfv = 0.5;
  return o;
}
// Reifen feiner machen (seit Raycrr v0.12): Ein Reifen ist ein Drehkörper um die x-Achse – jedes Profil (x, Radius) kommt in N gleichen
// Winkelschritten vor. Daraus wird derselbe Reifen mit TIRE_N Schritten neu gebaut (Farben/Material je Fläche bleiben). Passt das Netz
// nicht in dieses Muster (frei modelliert), bleibt es unverändert.
export function feinReifen(t, N) {
  N = N || TIRE_N; if (!t || !t.p || !t.f) return t;
  const P = t.p, TAU = Math.PI * 2, tolP = 0.006;   // Toleranzen: Noahs Reifen sind gerundet und leicht verschoben
  const info = P.map((q) => { const r = Math.hypot(q[1], q[2]); return { x: q[0], r: r, a: r < 1e-4 ? null : ((Math.atan2(q[2], q[1]) % TAU) + TAU) % TAU }; });
  const angs = []; info.forEach((o) => { if (o.a == null) return; const c = angs.find((g) => Math.min(Math.abs(g.a - o.a), TAU - Math.abs(g.a - o.a)) < 0.02); if (c) c.n++; else angs.push({ a: o.a, n: 1 }); });
  const M = angs.length; if (M < 3 || M >= N) return t;
  const st = TAU / M, a0 = angs.reduce((m, g) => (g.a < m ? g.a : m), 9);
  // Winkelschritt je Punkt, Achspunkte (r = 0)
  const axis = [], vp = P.map(() => null);
  for (let i = 0; i < P.length; i++) {
    const o = info[i];
    if (o.a == null) { let k = axis.findIndex((x) => Math.abs(x - o.x) < tolP); if (k < 0) { axis.push(o.x); k = axis.length - 1; } vp[i] = { ax: k }; continue; }
    const fa = (o.a - a0) / st, ai0 = Math.round(fa); if (Math.abs(fa - ai0) > 0.25) return t;
    vp[i] = { ai: ((ai0 % M) + M) % M };
  }
  // Profile über die Topologie: Kanten zwischen zwei Winkelschritten verbinden Punkte desselben Profils (Union-Find)
  const par = P.map((_, i) => i), fd = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  t.f.forEach((f) => f.v.forEach((u, k) => { const v = f.v[(k + 1) % f.v.length], A = vp[u], B = vp[v]; if (A.ai == null || B.ai == null || A.ai === B.ai) return; const d = (B.ai - A.ai + M) % M; if (d === 1 || d === M - 1) par[fd(u)] = fd(v); }));
  const prof = [], gi = new Map();
  vp.forEach((v, i) => { if (v.ai == null) return; const r = fd(i); if (!gi.has(r)) { gi.set(r, prof.length); prof.push({ sx: 0, sr: 0, n: 0 }); } const k = gi.get(r), q = prof[k]; q.sx += info[i].x; q.sr += info[i].r; q.n++; v.pi = k; });
  prof.forEach((q) => { q[0] = q.sx / q.n; q[1] = q.sr / q.n; });
  const seen = new Set(); for (const v of vp) if (v.pi != null) { const key = v.pi + "_" + v.ai; if (seen.has(key)) return t; seen.add(key); }
  if (seen.size !== prof.length * M) return t;
  // Jeder alte Winkelschritt wird in K feine Schritte geteilt (K·M ≈ TIRE_N), so bleiben Muster wie Speichen in ihrer Breite erhalten
  const K = Math.max(1, Math.round(N / M)), NN = K * M; if (NN <= M) return t;
  const caps = [], bands = [];
  for (const f of t.f) {
    const V = f.v.map((i) => vp[i]); const ais = [...new Set(V.filter((v) => v.pi != null).map((v) => v.ai))];
    if (V.every((v) => v.pi != null && v.pi === V[0].pi) && ais.length === M && V.length === M) {   // Deckel
      const dir = ((V[1].ai - V[0].ai + M) % M) === 1 ? 1 : -1; caps.push({ pi: V[0].pi, dir: dir, f: f }); continue;
    }
    let base = -1; for (const a of ais) if (ais.every((b) => b === a || b === (a + 1) % M)) { base = a; break; }
    if (base < 0 || ais.length > 2) return t;
    bands.push({ base: base, rel: V.map((v) => v.pi != null ? { pi: v.pi, d: (v.ai - base + M) % M } : { ax: v.ax }), f: f });
  }
  // neues Netz
  const np = [], idx = {}, at = (pi, s) => idx[pi + "_" + ((s % NN) + NN) % NN];
  prof.forEach((q, pi) => { for (let s = 0; s < NN; s++) { const a = a0 + s * TAU / NN; idx[pi + "_" + s] = np.length; np.push([q[0], q[1] * Math.cos(a), q[1] * Math.sin(a)]); } });
  const axi = axis.map((x) => { np.push([x, 0, 0]); return np.length - 1; });
  const nf = [], cp = (f, v) => Object.assign({}, f, { v: v });
  bands.forEach((B) => { for (let j = 0; j < K; j++) { const s = B.base * K + j; nf.push(cp(B.f, B.rel.map((r) => r.ax != null ? axi[r.ax] : at(r.pi, s + r.d)))); } });
  caps.forEach((c) => nf.push(cp(c.f, Array.from({ length: NN }, (_, k) => at(c.pi, c.dir > 0 ? k : -k)))));
  return { p: np.map((q) => q.map((x) => Math.round(x * 1000) / 1000)), f: nf };
}
export function rundeModell(m) { [m.body, m.tf, m.tr].forEach((x) => { x.p = x.p.map((q) => q.map(r3)); x.f.forEach((f) => { f.r = r3(f.r); f.m = r3(f.m); }); }); return m; }

// ---------- Kenngrößen ----------
export function reifenMass(t) { let R = 0, W = 0; t.p.forEach((q) => { R = Math.max(R, Math.hypot(q[1], q[2])); W = Math.max(W, Math.abs(q[0])); }); return { R: R || 0.3, hw: W || 0.1 }; }
export function bodyBox(b) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  b.p.forEach((q) => { for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], q[i]); mx[i] = Math.max(mx[i], q[i]); } });
  return { W: mx[0] * 2, H: mx[1] - mn[1], L: mx[2] - mn[2], y0: mn[1], y1: mx[1], z0: mn[2], z1: mx[2] };
}
// Physik-Werte aus dem Modell: Räder, Radius, Maße, Stirnfläche, Versatz Modell → Fahrzeugmitte
export function specAusModell(d) {
  const m = d.mdl; if (!m) return;
  const tf = reifenMass(m.tf), tr = reifenMass(m.tr), wb = Math.max(0.5, m.wf[1] - m.wr[1]), wfv = Math.min(0.8, Math.max(0.2, m.wfv));
  const dz = m.wr[1] + wfv * wb;   // Fahrzeugmitte (Schwerpunkt längs) liegt so, dass vorne der Anteil wfv lastet
  d.wheels = [[r3(m.wf[0]), r3(m.wf[1] - dz)], [r3(-m.wf[0]), r3(m.wf[1] - dz)], [r3(m.wr[0]), r3(m.wr[1] - dz)], [r3(-m.wr[0]), r3(m.wr[1] - dz)]];
  d.R = r3((tf.R + tr.R) / 2);
  const bb = bodyBox(m.body); d.size = [r3(Math.max(1, bb.W)), r3(Math.min(1.6, Math.max(0.6, bb.H))), r3(Math.max(2, bb.L))];
  d.area = r3(Math.min(3.2, Math.max(1.2, bb.W * (bb.y1 - Math.max(0.1, bb.y0)) * 0.85)));
  return { dz: dz, tf: tf, tr: tr };
}

// ---------- Topologie ----------
export function kantenMap(m) {   // Kante → Flächen
  const E = new Map();
  m.f.forEach((f, fi) => f.v.forEach((a, i) => { const b = f.v[(i + 1) % f.v.length], k = ekey(a, b); if (!E.has(k)) E.set(k, { a: Math.min(a, b), b: Math.max(a, b), f: [] }); E.get(k).f.push(fi); }));
  return E;
}
export function flNormal(m, f) {   // Newell
  let x = 0, y = 0, z = 0; const v = f.v;
  for (let i = 0; i < v.length; i++) { const a = m.p[v[i]], b = m.p[v[(i + 1) % v.length]]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
export function flMitte(m, f) { const c = [0, 0, 0]; f.v.forEach((i) => { c[0] += m.p[i][0]; c[1] += m.p[i][1]; c[2] += m.p[i][2]; }); return c.map((x) => x / f.v.length); }

// Kantenring für Loop Cut (wie Blender): von der Kante a–b über gegenüberliegende Kanten der Vierecke weiter, bis zu einem Rand,
// einem Nicht-Viereck oder zurück zum Anfang. Ergebnis: gerichtete Kanten [u, v] (u liegen alle auf derselben Seite)
export function kantenRing(m, a, b) {
  const E = kantenMap(m), e0 = E.get(ekey(a, b)); if (!e0) return null;
  const k0 = ekey(a, b);
  const walk = (u, v, F0) => {
    const out = []; let F = F0; const seen = new Set();
    for (let n = 0; n < 2000; n++) {
      if (F == null || seen.has(F)) break; const q = m.f[F].v; if (q.length !== 4) break; seen.add(F);
      const iu = q.indexOf(u), iv = q.indexOf(v); let nu, nv;
      if (iv === (iu + 1) % 4) { nu = q[(iu + 3) % 4]; nv = q[(iu + 2) % 4]; } else { nu = q[(iu + 1) % 4]; nv = q[(iu + 2) % 4]; }
      const k = ekey(nu, nv); if (k === k0) return { e: out, closed: true };
      out.push([nu, nv]); const ee = E.get(k); F = ee.f.find((x) => x !== F && !seen.has(x)); u = nu; v = nv;
      if (F == null) break;
    }
    return { e: out, closed: false };
  };
  const w1 = walk(a, b, e0.f[0]); if (w1.closed) return { e: [[a, b]].concat(w1.e), closed: true };
  const w2 = e0.f.length > 1 ? walk(a, b, e0.f[1]) : { e: [] };
  return { e: w2.e.reverse().concat([[a, b]], w1.e), closed: false };
}
// Loop Cut ausführen: n Schnitte (Anteile ts), gibt die neuen Eckpunkte je Ringkante zurück (für das Verschieben danach)
export function loopCut(m, ring, ts) {
  const ins = new Map(), cuts = [];
  ring.e.forEach(([u, v]) => {
    const ids = ts.map((t) => { const a = m.p[u], b = m.p[v]; m.p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); return m.p.length - 1; });
    ins.set(ekey(u, v), { u: u, ids: ids }); cuts.push({ u: u, v: v, ids: ids });
  });
  const along = (a, b) => { const x = ins.get(ekey(a, b)); if (!x) return null; return x.u === a ? x.ids.slice() : x.ids.slice().reverse(); };
  const nf = [];
  m.f.forEach((f) => {
    const q = f.v;
    if (q.length === 4) {
      for (let r = 0; r < 2; r++) {
        const s0 = along(q[r], q[r + 1]), s1 = along(q[(r + 3) % 4], q[(r + 2) % 4]);
        if (s0 && s1 && !along(q[r + 1], q[(r + 2) % 4])) {
          const A = [q[r]].concat(s0, [q[r + 1]]), B = [q[(r + 3) % 4]].concat(s1, [q[(r + 2) % 4]]);
          for (let j = 0; j < A.length - 1; j++) nf.push(Object.assign({}, f, { v: [A[j], A[j + 1], B[j + 1], B[j]] }));
          return;
        }
      }
    }
    const v2 = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; v2.push(a); const s = along(a, b); if (s) v2.push(...s); });
    nf.push(Object.assign({}, f, { v: v2 }));
  });
  m.f = nf; return cuts;
}
// Flächen extrudieren (zusammenhängend wie in Blender): neue Eckpunkte für die Auswahl, Seitenwände an den Rändern.
// Seitenwände genau auf der Spiegelebene x = 0 entfallen (die Spiegelung schließt dort). Gibt die neuen Eckpunkte zurück.
export function extrude(m, faces, mirror) {
  const S = new Set(faces), cnt = new Map(), map = new Map();
  faces.forEach((fi) => { const v = m.f[fi].v; v.forEach((a, i) => { const b = v[(i + 1) % v.length], k = ekey(a, b); cnt.set(k, (cnt.get(k) || 0) + 1); }); });
  faces.forEach((fi) => m.f[fi].v.forEach((a) => { if (!map.has(a)) { m.p.push(m.p[a].slice()); map.set(a, m.p.length - 1); } }));
  const side = [];
  faces.forEach((fi) => { const f = m.f[fi], v = f.v; v.forEach((a, i) => {
    const b = v[(i + 1) % v.length]; if (cnt.get(ekey(a, b)) !== 1) return;
    if (mirror && Math.abs(m.p[a][0]) < EPS_X && Math.abs(m.p[b][0]) < EPS_X) return;
    side.push(Object.assign({}, f, { v: [a, b, map.get(b), map.get(a)] }));
  }); });
  faces.forEach((fi) => { m.f[fi].v = m.f[fi].v.map((a) => map.get(a)); });
  m.f.push(...side); void S;
  return Array.from(map.values());
}
// Flächen löschen und nicht mehr benutzte Punkte entfernen
export function loescheFlaechen(m, faces) { const S = new Set(faces); m.f = m.f.filter((f, i) => !S.has(i)); aufraeumen(m); }
export function aufraeumen(m) {
  const used = new Set(); m.f.forEach((f) => f.v.forEach((a) => used.add(a)));
  const map = new Map(), p = []; m.p.forEach((q, i) => { if (used.has(i)) { map.set(i, p.length); p.push(q); } });
  m.p = p; m.f.forEach((f) => { f.v = f.v.map((a) => map.get(a)); });
  m.f = m.f.filter((f) => new Set(f.v).size >= 3);
}

// ---------- Dreiecke (Ear Clipping in der Flächenebene) ----------
export function dreiecke(m, f) {
  const v = f.v; if (v.length === 3) return [[v[0], v[1], v[2]]]; if (v.length === 4) { const a = m.p[v[0]], c = m.p[v[2]], b = m.p[v[1]], d = m.p[v[3]]; return dist2(a, c) <= dist2(b, d) ? [[v[0], v[1], v[2]], [v[0], v[2], v[3]]] : [[v[0], v[1], v[3]], [v[1], v[2], v[3]]]; }
  const n = flNormal(m, f), ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
  const i0 = (ax + 1) % 3, i1 = (ax + 2) % 3, sg = n[ax] >= 0 ? 1 : -1, P = v.map((i) => [m.p[i][i0], m.p[i][i1]]);
  const idx = v.map((_, i) => i), out = [], cr = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg;
  let guard = 0;
  while (idx.length > 3 && guard++ < 500) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length], A = P[ia], B = P[ib], C = P[ic];
      if (cr(A, B, C) <= 1e-12) continue;
      let inside = false; for (const j of idx) { if (j === ia || j === ib || j === ic) continue; const Q = P[j]; if (cr(A, B, Q) >= 0 && cr(B, C, Q) >= 0 && cr(C, A, Q) >= 0) { inside = true; break; } }
      if (inside) continue;
      out.push([v[ia], v[ib], v[ic]]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length > 3) for (let k = 1; k < idx.length - 1; k++) out.push([v[idx[0]], v[idx[k]], v[idx[k + 1]]]);   // Notfall: Fächer
  else out.push([v[idx[0]], v[idx[1]], v[idx[2]]]);
  return out;
}
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// ---------- BSP-CSG (nach dem bekannten csg.js-Verfahren, eigene schlanke Fassung) ----------
const CE = 1e-5;
class Pl { constructor(n, w) { this.n = n; this.w = w; } clone() { return new Pl(this.n.slice(), this.w); } flip() { this.n = this.n.map((x) => -x); this.w = -this.w; }
  static of(a, b, c) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-12) return null; n[0] /= l; n[1] /= l; n[2] /= l; return new Pl(n, n[0] * a[0] + n[1] * a[1] + n[2] * a[2]); }
  split(p, cf, cb, fr, bk) {
    let pt = 0; const ty = p.v.map((q) => { const t = this.n[0] * q[0] + this.n[1] * q[1] + this.n[2] * q[2] - this.w, k = t < -CE ? 2 : t > CE ? 1 : 0; pt |= k; return k; });
    if (pt === 0) ((this.n[0] * p.pl.n[0] + this.n[1] * p.pl.n[1] + this.n[2] * p.pl.n[2]) > 0 ? cf : cb).push(p);
    else if (pt === 1) fr.push(p); else if (pt === 2) bk.push(p);
    else {
      const f = [], b = [];
      for (let i = 0; i < p.v.length; i++) {
        const j = (i + 1) % p.v.length, ti = ty[i], tj = ty[j], vi = p.v[i], vj = p.v[j];
        if (ti !== 2) f.push(vi); if (ti !== 1) b.push(vi);
        if ((ti | tj) === 3) { const d = [vj[0] - vi[0], vj[1] - vi[1], vj[2] - vi[2]], t = (this.w - (this.n[0] * vi[0] + this.n[1] * vi[1] + this.n[2] * vi[2])) / (this.n[0] * d[0] + this.n[1] * d[1] + this.n[2] * d[2]), q = [vi[0] + d[0] * t, vi[1] + d[1] * t, vi[2] + d[2] * t]; f.push(q); b.push(q.slice()); }
      }
      if (f.length >= 3) { const x = Po.of(f, p.s); if (x) fr.push(x); } if (b.length >= 3) { const x = Po.of(b, p.s); if (x) bk.push(x); }
    }
  }
}
class Po { constructor(v, s, pl) { this.v = v; this.s = s; this.pl = pl; } static of(v, s) { const pl = Pl.of(v[0], v[1], v[2]); return pl ? new Po(v, s, pl) : null; } flip() { this.v.reverse(); this.pl.flip(); } }
class Nd {
  constructor(ps) { this.pl = null; this.f = null; this.b = null; this.ps = []; if (ps) this.build(ps); }
  invert() { this.ps.forEach((p) => p.flip()); if (this.pl) this.pl.flip(); if (this.f) this.f.invert(); if (this.b) this.b.invert(); const t = this.f; this.f = this.b; this.b = t; }
  clip(ps) { if (!this.pl) return ps.slice(); let f = [], b = []; ps.forEach((p) => this.pl.split(p, f, b, f, b)); if (this.f) f = this.f.clip(f); b = this.b ? this.b.clip(b) : []; return f.concat(b); }
  clipTo(n) { this.ps = n.clip(this.ps); if (this.f) this.f.clipTo(n); if (this.b) this.b.clipTo(n); }
  all() { let a = this.ps.slice(); if (this.f) a = a.concat(this.f.all()); if (this.b) a = a.concat(this.b.all()); return a; }
  build(ps) {
    if (!ps.length) return; if (!this.pl) this.pl = ps[0].pl.clone(); const f = [], b = [];
    ps.forEach((p) => this.pl.split(p, this.ps, this.ps, f, b));
    if (f.length) { if (!this.f) this.f = new Nd(); this.f.build(f); } if (b.length) { if (!this.b) this.b = new Nd(); this.b.build(b); }
  }
}
function csgMinus(A, B) {
  const a = new Nd(A), b = new Nd(B);
  a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.all()); a.invert(); return a.all();
}
// Zylinder (Achse x) als Polygone: von x0 bis x1, Mitte (y, z), Radius r
function zylinder(x0, x1, y, z, r, N, s) {
  const out = [], P = (x, i) => { const a = i / N * Math.PI * 2; return [x, y + r * Math.cos(a), z + r * Math.sin(a)]; };
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; const q = Po.of([P(x1, i), P(x0, i), P(x0, j), P(x1, j)], s); if (q) out.push(q); }
  const c1 = [], c0 = []; for (let i = 0; i < N; i++) { c1.push(P(x1, i)); c0.push(P(x0, N - 1 - i)); }
  const a = Po.of(c1, s), b = Po.of(c0, s); if (a) out.push(a); if (b) out.push(b);
  return out;
}

// ---------- Materialien ----------
let ENV = null;
function envMap(renderer) {
  if (ENV || !renderer) return ENV;
  const sc = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 12), col = [], pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10, c = new THREE.Color(y > 0 ? "#BFD6EA" : "#3A3A36").lerp(new THREE.Color(y > 0 ? "#FFFFFF" : "#6E6A60"), y > 0 ? Math.pow(1 - y, 3) : Math.pow(1 + y, 4)); col.push(c.r, c.g, c.b); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(sc, 0.02).texture; pm.dispose(); g.dispose();
  return ENV;
}
export const ARCH = { c: "#151515", r: 0.95, m: 0, t: "arch" };
const matKey = (f) => (f.t === "win" || f.t === "fl" || f.t === "rl" || f.t === "arch" ? f.t : f.c + "|" + r3(f.r) + "|" + r3(f.m));
function material(f, renderer) {
  const env = envMap(renderer), base = { flatShading: true, envMap: env, envMapIntensity: 1 };
  if (f.t === "win") return new THREE.MeshStandardMaterial(Object.assign(base, { color: 0x1A242C, roughness: 0.06, metalness: 0.55 }));
  if (f.t === "fl") return new THREE.MeshStandardMaterial(Object.assign(base, { color: 0xFFF6DE, emissive: 0xFFF1C8, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0 }));
  if (f.t === "rl") return new THREE.MeshStandardMaterial(Object.assign(base, { color: 0xC81810, emissive: 0xE21A12, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0 }));
  return new THREE.MeshStandardMaterial(Object.assign(base, f.c === "#17191C" && f.r === 0.95 ? { name: "tuerboden" } : {}, { color: new THREE.Color(f.c || "#888888"), roughness: f.r == null ? 0.5 : f.r, metalness: f.m == null ? 0 : f.m }));
}
// Dreiecke [Punkte, Flächen-Eigenschaften] → BufferGeometry mit Gruppen und Materialliste
export function geoAus(tris, renderer) {
  const keys = new Map(), mats = [], buckets = [];
  tris.forEach((t) => { const k = matKey(t.f); if (!keys.has(k)) { keys.set(k, mats.length); mats.push(material(t.f, renderer)); buckets.push([]); } buckets[keys.get(k)].push(t); });
  const mitN = tris.some((t) => t.n), nv = mitN ? [] : null, pos = [], g = new THREE.BufferGeometry(); let off = 0;
  buckets.forEach((b, mi) => { b.forEach((t) => { t.q.forEach((v) => pos.push(v[0], v[1], v[2])); if (mitN) for (let i = 0; i < 3; i++) { const n = t.n && t.n[i]; if (n) nv.push(n[0], n[1], n[2]); else nv.push(0, 0, 0); } }); g.addGroup(off, b.length * 3, mi); off += b.length * 3; });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return { geo: g, mats: mats, nv: nv };   /* nv (v0.39.3): vorgegebene Normalen je Punkt, 0/0/0 = keine; glatt() übernimmt sie */
}
// Dreiecke eines Meshes (optional gespiegelt) als Liste { q: [a, b, c], f }
// Seit Raycrr v0.14: Flächen mit Felgen-Modifier (f.rim) liefern statt der flachen Fläche die erzeugte Felge.
export function meshTris(m, mirror, sx) {
  const out = [];
  const put = (q, fp) => {
    if (sx) q = q.map((v) => [-v[0], v[1], v[2]]);   // neue Punkte: Dreiecke teilen sich Punkt-Objekte
    out.push({ q: sx ? [q[0], q[2], q[1]] : q, f: fp });
    if (mirror) { const r = q.map((v) => [-v[0], v[1], v[2]]); out.push({ q: [r[0], r[2], r[1]], f: fp }); }
  };
  m.f.forEach((f) => {
    if (f.rim && istFelgenFlaeche(m, f)) { felgeTris(m, f).forEach((t) => put(t.q, t.f)); return; }
    dreiecke(m, f).forEach((t) => put(t.map((i) => m.p[i].slice()), f));
  });
  return out;
}

// ---------- Prozedurale Felgen (seit Raycrr v0.14) ----------
// Die Felge ist ein Modifier auf der runden Mittelfläche eines Rads (Fläche mit f.rim = Einstellungen). Die Fläche selbst bleibt im Netz
// (zum Auswählen und Bearbeiten); beim Bauen entsteht an ihrer Stelle die Felge: Felgenhorn außen, Speichen (oder Scheibe) bis zur Nabe,
// Nabe mit Radmuttern und Kappe, dahinter ein dunkles Felgenbett mit Bremsscheibe. Größe und Lage kommen aus der Fläche
// (Mitte, mittlerer Radius, Ebene x = konstant, Außenseite = Richtung ihrer Normale).
export const RIM_STILE = ["speichen", "doppel", "turbine", "kreuz", "scheibe"];
export const RIM_DEF = { st: "speichen", n: 5, bw: 0.38, tp: 0.6, tw: 0, dp: 0.035, th: 0.025, hub: 0.24, lip: 0.07, nuts: 5, cap: true, bk: true, c: "#C9CBCE", rg: 0.3, mt: 0.85, bg: "#1C1D1F" };
export function rimParams(r) { return Object.assign({}, RIM_DEF, r || {}); }
// Runde, ebene Fläche quer zur Achse (Mitte nahe der Achse, Ecken etwa gleich weit von der Mitte) – nur solche können Felge werden
export function istFelgenFlaeche(m, f) {
  if (!f || f.v.length < 8) return false;
  const P = f.v.map((i) => m.p[i]); let x0 = 0, cy = 0, cz = 0; P.forEach((q) => { x0 += q[0]; cy += q[1]; cz += q[2]; }); x0 /= P.length; cy /= P.length; cz /= P.length;
  let rmin = 1e9, rmax = 0; for (const q of P) { if (Math.abs(q[0] - x0) > 0.012) return false; const r = Math.hypot(q[1] - cy, q[2] - cz); rmin = Math.min(rmin, r); rmax = Math.max(rmax, r); }
  return rmax > 0.04 && rmin / rmax > 0.85 && Math.hypot(cy, cz) < rmax * 0.12;
}
export function felgeTris(m, f) {
  const p = rimParams(f.rim), P = f.v.map((i) => m.p[i]);
  let x0 = 0, cy = 0, cz = 0, R = 0; P.forEach((q) => { x0 += q[0]; cy += q[1]; cz += q[2]; }); x0 /= P.length; cy /= P.length; cz /= P.length;
  P.forEach((q) => { R += Math.hypot(q[1] - cy, q[2] - cz); }); R /= P.length;
  const nr = flNormal(m, f), s = nr[0] >= 0 ? 1 : -1;   // Außenseite
  const out = [], N = 64, TAU = Math.PI * 2;
  const MAT = { c: p.c, r: p.rg, m: p.mt, t: "" }, DARK = { c: p.bg, r: 0.8, m: 0.2, t: "" }, BRAKE = { c: "#8C8E92", r: 0.45, m: 0.65, t: "" }, NUT = { c: "#9A9CA0", r: 0.35, m: 0.9, t: "" };
  const ri = R * (1 - Math.max(0, Math.min(0.3, p.lip))), rh = Math.max(0.02, R * Math.max(0.1, Math.min(0.5, p.hub))), dp = Math.max(0, p.dp), th = Math.max(0.004, p.th);
  const pt = (x, r, a) => [x, cy + r * Math.cos(a), cz + r * Math.sin(a)];
  // Tiefe der Speichen-Oberseite: Nabe liegt um dp tiefer als das Felgenhorn (Schüssel)
  const xs = (r) => { const u = Math.max(0, Math.min(1, (r - rh) / Math.max(1e-4, ri - rh))); return x0 - s * dp * (1 - u) * (1 - u * 0.35); };
  const tri = (a, b, c, want, fp) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    out.push({ q: n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0 ? [a, b, c] : [a, c, b], f: fp });
  };
  const quad = (a, b, c, d, want, fp) => { tri(a, b, c, want, fp); tri(a, c, d, want, fp); };
  const OUT = [s, 0, 0], IN = [-s, 0, 0];
  const radial = (a) => [0, Math.cos(a), Math.sin(a)];
  // Felgenhorn: Ring von ri bis R, außen leicht erhöht, innen fällt eine Wand ins Felgenbett
  const xb = x0 - s * (dp + 0.075);   // Boden des Felgenbetts
  for (let k = 0; k < N; k++) {
    const a = k / N * TAU, b = (k + 1) / N * TAU;
    quad(pt(x0, ri, a), pt(x0, ri, b), pt(x0 + s * 0.004, R, b), pt(x0 + s * 0.004, R, a), OUT, MAT);
    const am = (a + b) / 2, inward = [0, -Math.cos(am), -Math.sin(am)];
    quad(pt(x0, ri, a), pt(x0, ri, b), pt(xb, ri, b), pt(xb, ri, a), inward, DARK);
    tri(pt(xb, 0, 0), pt(xb, ri, a), pt(xb, ri, b), OUT, DARK);   // Boden
    if (p.bk) { const xr = x0 - s * (dp + 0.04), rb = ri * 0.8, rk = ri * 0.38; quad(pt(xr, rk, a), pt(xr, rk, b), pt(xr, rb, b), pt(xr, rb, a), OUT, BRAKE); quad(pt(xr, rb, a), pt(xr, rb, b), pt(xr - s * 0.02, rb, b), pt(xr - s * 0.02, rb, a), [0, Math.cos(am), Math.sin(am)], BRAKE); }
  }
  // Speichen als Bänder von der Nabe zum Horn: Winkel-Halbbreite aus Breite und Verjüngung, Schwung verdreht zum Horn hin
  const spoke = (a0, wHub, wRim, twist, curve) => {
    const K = 8, L = [], Rr = [];
    for (let i = 0; i <= K; i++) {
      const u = i / K, r = rh * 0.92 + (ri * 1.02 - rh * 0.92) * u, w = wHub + (wRim - wHub) * u, a = a0 + twist * (curve ? u * u : u), ha = w / 2 / r;
      L.push([r, a - ha]); Rr.push([r, a + ha]);
    }
    for (let i = 0; i < K; i++) {
      const A = pt(xs(L[i][0]), L[i][0], L[i][1]), B = pt(xs(L[i + 1][0]), L[i + 1][0], L[i + 1][1]), C = pt(xs(Rr[i + 1][0]), Rr[i + 1][0], Rr[i + 1][1]), D = pt(xs(Rr[i][0]), Rr[i][0], Rr[i][1]);
      quad(A, B, C, D, OUT, MAT);
      // Seitenwände nach hinten (Dicke th)
      const back = (q) => [q[0] - s * th, q[1], q[2]], ml = (L[i][1] + L[i + 1][1]) / 2, mr = (Rr[i][1] + Rr[i + 1][1]) / 2;
      quad(A, B, back(B), back(A), [0, Math.sin(ml), -Math.cos(ml)], MAT);
      quad(D, C, back(C), back(D), [0, -Math.sin(mr), Math.cos(mr)], MAT);
    }
  };
  const n = Math.max(2, Math.min(24, Math.round(p.n))), sec = TAU / n, bw = Math.max(0.05, Math.min(1, p.bw)), tp = Math.max(0.2, Math.min(2.5, p.tp));
  const wH = bw * sec * rh, wR = bw * sec * ri * tp * 0.55, tw = p.tw * sec;
  if (p.st === "scheibe") {
    // geschlossene Schüssel mit n runden Löchern: ebener Ring mit den Löchern (sauber schattiert), innen und außen je ein Kegel zur Nabe und zum Horn
    const hr = Math.min((ri - rh) * 0.4, sec * (rh + ri) / 2 * 0.42 * (0.45 + bw), (ri - rh) * 0.4 * (0.45 + bw)), hc = (rh + ri) / 2, mg = Math.max(0.004, Math.min(hr * 0.18, (ri - rh) * 0.06));
    const r1 = Math.max(rh + 0.002, hc - hr - mg), r2 = Math.min(ri * 1.01, hc + hr + mg), xp = xs(hc), M2 = 72;
    const ring = (r, dir) => { const A = []; for (let k = 0; k < M2; k++) { const a = dir * k / M2 * TAU; A.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a))); } return A; };
    const outer = ring(r2, 1), inner = ring(r1, -1), holes = [inner];
    for (let j = 0; j < n; j++) { const a0 = j * sec + tw * 0.5, cx = hc * Math.cos(a0), cyy = hc * Math.sin(a0), H = []; for (let k = 0; k < 20; k++) { const a = -k / 20 * TAU; H.push(new THREE.Vector2(cx + hr * Math.cos(a), cyy + hr * Math.sin(a))); } holes.push(H); }
    const all = outer.concat(...holes), tris = THREE.ShapeUtils.triangulateShape(outer, holes);
    const P3 = all.map((v) => [xp, cy + v.x, cz + v.y]);
    tris.forEach((t) => tri(P3[t[0]], P3[t[1]], P3[t[2]], OUT, MAT));
    holes.slice(1).forEach((H, hi) => { const off = outer.length + inner.length + hi * 20, hx = H.reduce((q, z) => q + z.x, 0) / 20, hy = H.reduce((q, z) => q + z.y, 0) / 20;
      H.forEach((v, k) => { const w = H[(k + 1) % 20], A = P3[off + k], B = P3[off + (k + 1) % 20]; quad(A, B, [B[0] - s * th, B[1], B[2]], [A[0] - s * th, A[1], A[2]], [0, hx - (v.x + w.x) / 2, hy - (v.y + w.y) / 2], MAT); }); });
    // Kegel: Nabe → Ring innen, Ring außen → Horn (je 2 Stufen, folgen der Schüssel)
    const cone = (ra, xa, rb, xb2) => { const S = 3; for (let i = 0; i < S; i++) { const u0 = i / S, u1 = (i + 1) / S, e = (u) => u * u * (3 - 2 * u), ua = ra + (rb - ra) * u0, ub = ra + (rb - ra) * u1, x1 = xa + (xb2 - xa) * e(u0), x2 = xa + (xb2 - xa) * e(u1);
      for (let k = 0; k < M2; k++) { const a = k / M2 * TAU, b = (k + 1) / M2 * TAU; quad(pt(x1, ua, a), pt(x1, ua, b), pt(x2, ub, b), pt(x2, ub, a), OUT, MAT); } } };
    cone(rh * 0.99, xs(rh), r1, xp); cone(r2, xp, ri * 1.01, xs(ri));
  } else {
    for (let j = 0; j < n; j++) {
      const a0 = j * sec;
      if (p.st === "speichen") spoke(a0, wH, wR, tw, false);
      else if (p.st === "doppel") { const g = sec * 0.13 * (0.6 + bw); spoke(a0 - g, wH * 0.42, wR * 0.42, tw, false); spoke(a0 + g, wH * 0.42, wR * 0.42, tw, false); }
      else if (p.st === "turbine") spoke(a0, wH * 0.8, wR * 0.9, (Math.abs(p.tw) < 0.05 ? 0.8 : p.tw) * sec * 1.6, true);
      else if (p.st === "kreuz") { const t2 = (Math.abs(p.tw) < 0.05 ? 0.6 : Math.abs(p.tw)) * sec; spoke(a0, wH * 0.45, wR * 0.45, t2, false); spoke(a0 + sec / 2, wH * 0.45, wR * 0.45, -t2, false); }
    }
  }
  // Nabe: Scheibe auf Nabentiefe, Kante, Radmuttern, Kappe
  const xh = xs(rh) + s * 0.006;
  // Euro Flight Simulator v0.13: Spinner (p.sp > 0) = runde, spitze Nabe wie bei Triebwerken; Länge = sp × Nabenradius. Ersetzt Scheibe, Muttern und Kappe.
  if (p.sp > 0) {
    const Lsp = rh * p.sp, K = 14, rr = (u) => rh * Math.pow(Math.max(0, 1 - u * u), 0.5) * Math.pow(1 - u, 0.35), xx = (u) => xh + s * Lsp * u;
    for (let k = 0; k < N; k++) {
      const a = k / N * TAU, b = (k + 1) / N * TAU, am = (a + b) / 2;
      quad(pt(xh, rh, a), pt(xh, rh, b), pt(xh - s * th, rh, b), pt(xh - s * th, rh, a), [0, Math.cos(am), Math.sin(am)], MAT);
      for (let j = 0; j < K; j++) {
        const u0 = j / K, u1 = (j + 1) / K, want = [s * 0.6, Math.cos(am), Math.sin(am)];
        if (j === K - 1) tri(pt(xx(u0), rr(u0), a), pt(xx(u0), rr(u0), b), [xx(1), cy, cz], want, MAT);
        else quad(pt(xx(u0), rr(u0), a), pt(xx(u0), rr(u0), b), pt(xx(u1), rr(u1), b), pt(xx(u1), rr(u1), a), want, MAT);
      }
    }
    return out;
  }
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * TAU, b = (k + 1) / 40 * TAU, am = (a + b) / 2;
    tri(pt(xh, 0, 0), pt(xh, rh, a), pt(xh, rh, b), OUT, MAT);
    quad(pt(xh, rh, a), pt(xh, rh, b), pt(xh - s * th, rh, b), pt(xh - s * th, rh, a), [0, Math.cos(am), Math.sin(am)], MAT);
  }
  const nn = Math.round(p.nuts) || 0, rn = rh * 0.58, ns = Math.min(rh * 0.16, 0.02);
  for (let j = 0; j < nn; j++) {
    const a0 = j / nn * TAU + (n ? sec / 2 : 0), c0 = [cy + rn * Math.cos(a0), cz + rn * Math.sin(a0)], xt = xh + s * 0.012;
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU, b = (k + 1) / 6 * TAU, P1 = [xh, c0[0] + ns * Math.cos(a), c0[1] + ns * Math.sin(a)], P2 = [xh, c0[0] + ns * Math.cos(b), c0[1] + ns * Math.sin(b)];
      tri([xt, c0[0], c0[1]], [xt, P1[1], P1[2]], [xt, P2[1], P2[2]], OUT, NUT);
      quad(P1, P2, [xt, P2[1], P2[2]], [xt, P1[1], P1[2]], [0, Math.cos((a + b) / 2), Math.sin((a + b) / 2)], NUT);
    }
  }
  if (p.cap) { const rc = rh * 0.36, xc = xh + s * 0.01; for (let k = 0; k < 32; k++) { const a = k / 32 * TAU, b = (k + 1) / 32 * TAU, am = (a + b) / 2; tri(pt(xc, 0, 0), pt(xc, rc, a), pt(xc, rc, b), OUT, MAT); quad(pt(xc, rc, a), pt(xc, rc, b), pt(xh, rc, b), pt(xh, rc, a), [0, Math.cos(am), Math.sin(am)], MAT); } }
  return out;
}
// Karosserie mit Radhäusern: gespiegelte Hälfte minus 4 Zylinder. Schneller Weg ohne Schnitt, wenn archOn aus ist.
export function bodyTris(m) {
  const tris = meshTris(m.body, true);
  if (!m.archOn) return tris;
  const polys = []; tris.forEach((t) => { const p = Po.of(t.q, t.f); if (p) polys.push(p); });
  let cyl = [];
  [["f", m.wf, m.tf], ["r", m.wr, m.tr]].forEach(([, w, tm]) => {
    const rm = reifenMass(tm), r = rm.R + m.arch, hw = rm.hw + m.arch * 0.6;
    cyl = cyl.concat(zylinder(w[0] - hw, w[0] + 4, rm.R, w[1], r, 20, ARCH), zylinder(-w[0] - 4, -w[0] + hw, rm.R, w[1], r, 20, ARCH));
  });
  let res; try { res = csgMinus(polys, cyl); } catch (e) { return tris; }
  // Sicherheitsnetz: bei verdrehter (sich selbst schneidender) Karosserie keine Zylinderreste außerhalb der Karosserie zeigen
  const bb = bodyBox(m.body), xm = bb.W / 2 + 0.01, ym = bb.y1 + 0.01, zl = bb.z0 - 0.01, zh = bb.z1 + 0.01, raus = (p) => p.s === ARCH && p.v.some((v) => Math.abs(v[0]) > xm || v[1] > ym || v[2] < zl || v[2] > zh);
  const out = []; res.forEach((p) => { if (raus(p)) return; for (let k = 1; k < p.v.length - 1; k++) out.push({ q: [p.v[0], p.v[k], p.v[k + 1]], f: p.s }); });
  return out;
}
export function bodyGeo(m, renderer) { return geoAus(bodyTris(m), renderer); }
export function tireGeo(t, renderer, sx) { return geoAus(meshTris(t, false, sx), renderer); }

// ---------- Fertiges Auto fürs Spiel (gleiche Schnittstelle wie carModel: group + wheels[{ pivot, mesh }]) ----------
const CACHE = new Map();
const SCHATTEN_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });
export function carAusModell(d, renderer) {
  const m = d.mdl, sp = specAusModell(Object.assign({}, d, { wheels: d.wheels.map((w) => w.slice()) })), key = JSON.stringify(m);
  let c = CACHE.get(key);
  if (!c) { const tf = feinReifen(m.tf), tr = feinReifen(m.tr); c = { body: bodyGeo(m, renderer), tf: [tireGeo(tf, renderer, false), tireGeo(tf, renderer, true)], tr: [tireGeo(tr, renderer, false), tireGeo(tr, renderer, true)] }; CACHE.set(key, c); if (CACHE.size > 6) CACHE.delete(CACHE.keys().next().value); }
  const H0 = d.R + d.rest * 0.25 - d.mountY, g = new THREE.Group(), b = new THREE.Mesh(c.body.geo, c.body.mats);
  b.position.set(0, -H0, -sp.dz); b.castShadow = false; b.receiveShadow = true; g.add(b);
  // Schatten-Körper (seit v0.17.2): Die Karosserie ist unten offen und einseitig, von oben gesehen fehlten ihr die Rückseiten → kaum Schatten.
  // Darum wirft eine unsichtbare, um 3 % zur Mitte verkleinerte Kopie den Schatten von beiden Seiten. Verkleinert, damit die echte Oberfläche davor liegt (kein Streifen-Flimmern).
  if (!c.body.geo.boundingBox) c.body.geo.computeBoundingBox();
  const bc = c.body.geo.boundingBox.getCenter(new THREE.Vector3()), K = 0.97, px = new THREE.Mesh(c.body.geo, SCHATTEN_MAT);
  px.scale.setScalar(K); px.position.copy(b.position).addScaledVector(bc, 1 - K); px.castShadow = true; px.receiveShadow = false; px.userData.schattenProxy = true; g.add(px);
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const front = i < 2, left = i % 2 === 0, G = (front ? c.tf : c.tr)[left ? 0 : 1], R = (front ? sp.tf : sp.tr).R;
    const w = new THREE.Mesh(G.geo, G.mats); w.castShadow = true; w.position.y = R - d.R;
    const pivot = new THREE.Group(); pivot.add(w); g.add(pivot); wheels.push({ pivot: pivot, mesh: w });
  }
  return { group: g, wheels: wheels };
}
