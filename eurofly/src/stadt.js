// ===== stadt.js · Kosmetische Städte (seit v0.17): Straßen (einzeln, Raster, Voronoi) und graue Stadtflächen =====
// Rein optisch: keine Kollision, keine Verbindung zu Rollwegen, Lotsen oder Straßen-Physik. Alles ist flach über das Gelände gelegt
// (Höhe aus terrain.heightAt) und zeichnet sich VOR den echten Straßen, Pisten und Objekten – die bleiben deshalb immer obenauf.
import * as THREE from "three";
import { inPoly } from "ef/airport.js";

export const SHADES = [0x66696c, 0x8a8d90, 0x4d5053];   // Asphalt, Hell (Beton), Dunkel
export const STREET_COL = 0x2c2e31;
const LIFT = 0.3;          // Höhe über dem Gelände (Dreiecke des Geländes liegen nicht exakt auf heightAt)
const MAXTRI = 160000;     // Obergrenze Dreiecke je Stadtfläche

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;

// ---------- Zufall (deterministisch, damit gespeicherte Städte immer gleich aussehen) ----------
function rng(seed) {
  let s = (seed | 0) >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hrand(i, j, seed, k) {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 2147483647) + Math.imul(k | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

// ---------- Geometrie-Hilfen ----------
// Strecke a→b gegen ein Polygon: liefert die Teilstücke innerhalb
export function clipSeg(poly, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, ts = [0, 1], n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p[0] - ax) * ez - (p[1] - az) * ex) / den, u = ((p[0] - ax) * dz - (p[1] - az) * dx) / den;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
  }
  ts.sort((a, b) => a - b);
  const out = []; let cur = null;
  for (let k = 0; k + 1 < ts.length; k++) {
    const t0 = ts[k], t1 = ts[k + 1]; if (t1 - t0 < 1e-7) continue;
    const tm = (t0 + t1) / 2;
    if (inPoly(poly, ax + dx * tm, az + dz * tm)) {
      if (cur && Math.abs(cur.t1 - t0) < 1e-7) cur.t1 = t1; else { cur = { t0: t0, t1: t1 }; out.push(cur); }
    }
  }
  return out.map((c) => [[ax + dx * c.t0, az + dz * c.t0], [ax + dx * c.t1, az + dz * c.t1]]);
}
function chaikin(P, n) {
  for (let it = 0; it < n; it++) {
    const Q = [P[0]];
    for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    Q.push(P[P.length - 1]); P = Q;
  }
  return P;
}
function polyBox(poly) { let x0 = 1e18, z0 = 1e18, x1 = -1e18, z1 = -1e18; poly.forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }); return { x0: x0, z0: z0, x1: x1, z1: z1 }; }

// ---------- Straßenmuster ----------
function gridLines(s) {
  const poly = s.poly, a = (s.ang || 0) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), jit = clampN(s.jit == null ? 0.3 : s.jit, 0, 1), R = rng(s.seed);
  const toUV = (x, z) => [x * c + z * sn, -x * sn + z * c], toW = (u, v) => [u * c - v * sn, u * sn + v * c];
  let u0 = 1e18, u1 = -1e18, v0 = 1e18, v1 = -1e18; poly.forEach((p) => { const q = toUV(p[0], p[1]); u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); });
  const cell = Math.max(s.cell || 120, 15, (u1 - u0) / 250, (v1 - v0) / 250), pad = cell, out = [];
  const axis = (lo, hi, lo2, hi2, isU) => {
    const n = Math.ceil((hi - lo) / cell) + 1;
    for (let k = 0; k <= n; k++) {
      const pos = lo + (k + 0.5) * cell + (R() - 0.5) * jit * cell * 0.8, e0 = (R() - 0.5) * jit * cell * 0.6, e1 = (R() - 0.5) * jit * cell * 0.6;
      const A = isU ? toW(pos + e0, lo2 - pad) : toW(lo2 - pad, pos + e0), B = isU ? toW(pos + e1, hi2 + pad) : toW(hi2 + pad, pos + e1);
      clipSeg(poly, A[0], A[1], B[0], B[1]).forEach((sg) => out.push(sg));
    }
  };
  axis(u0, u1, v0, v1, true); axis(v0, v1, u0, u1, false);
  return out;
}
function clipHalf(P, nx, nz, d) {   // behält alles mit n·p ≤ d
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], da = nx * a[0] + nz * a[1] - d, db = nx * b[0] + nz * b[1] - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
function voroLines(s) {
  const poly = s.poly, B = polyBox(poly), jit = clampN(s.jit == null ? 0.6 : s.jit, 0, 1), seed = s.seed | 0;
  const cell = Math.max(s.cell || 180, 30, (B.x1 - B.x0) / 70, (B.z1 - B.z0) / 70);
  const site = (i, j) => [(i + 0.5 + (hrand(i, j, seed, 0) - 0.5) * jit) * cell, (j + 0.5 + (hrand(i, j, seed, 1) - 0.5) * jit) * cell];
  const i0 = Math.floor(B.x0 / cell) - 1, i1 = Math.floor(B.x1 / cell) + 1, j0 = Math.floor(B.z0 / cell) - 1, j1 = Math.floor(B.z1 / cell) + 1;
  const seen = new Set(), out = [], K = (p) => Math.round(p[0] * 4) + "," + Math.round(p[1] * 4);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const S = site(i, j), h = cell * 2.6; let C = [[S[0] - h, S[1] - h], [S[0] + h, S[1] - h], [S[0] + h, S[1] + h], [S[0] - h, S[1] + h]];
    for (let di = -2; di <= 2 && C.length > 2; di++) for (let dj = -2; dj <= 2 && C.length > 2; dj++) {
      if (!di && !dj) continue; const O = site(i + di, j + dj), nx = O[0] - S[0], nz = O[1] - S[1];
      C = clipHalf(C, nx, nz, nx * (S[0] + O[0]) / 2 + nz * (S[1] + O[1]) / 2);
    }
    for (let k = 0; k < C.length; k++) {
      const a = C[k], b = C[(k + 1) % C.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.5) continue;
      const ka = K(a), kb = K(b), key = ka < kb ? ka + "|" + kb : kb + "|" + ka; if (seen.has(key)) continue; seen.add(key);
      clipSeg(poly, a[0], a[1], b[0], b[1]).forEach((sg) => out.push(sg));
    }
  }
  return out;
}
// Alle Linien (Liste von Punktfolgen) einer Straßengruppe
export function genLines(s) {
  if (s.kind === "line") { if (!s.pts || s.pts.length < 2) return []; return [s.round && s.pts.length > 2 ? chaikin(s.pts, 2) : s.pts]; }
  const poly = s.poly; if (!poly || poly.length < 3) return [];
  const out = s.kind === "grid" ? gridLines(s) : voroLines(s);
  if (s.edge) for (let i = 0; i < poly.length; i++) out.push([poly[i], poly[(i + 1) % poly.length]]);
  return out;
}

// ---------- Flächen: Polygon in Dreiecke, dann fein genug, damit sie dem Gelände folgen ----------
function earClip(poly) {
  const n = poly.length; let ar = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; }
  const idx = []; for (let i = 0; i < n; i++) idx.push(ar >= 0 ? i : n - 1 - i);
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  const inTri = (p, a, b, c) => { const d1 = cr(a, b, p), d2 = cr(b, c, p), d3 = cr(c, a, p); return d1 >= 0 && d2 >= 0 && d3 >= 0; };
  const tris = []; let guard = n * n + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = -1;
    for (let k = 0; k < idx.length && cut < 0; k++) {
      const a = poly[idx[(k + idx.length - 1) % idx.length]], b = poly[idx[k]], c = poly[idx[(k + 1) % idx.length]];
      if (cr(a, b, c) <= 1e-9) continue;
      let ok = true; for (let m = 0; m < idx.length && ok; m++) { const p = poly[idx[m]]; if (p === a || p === b || p === c) continue; if (inTri(p, a, b, c)) ok = false; }
      if (ok) cut = k;
    }
    if (cut < 0) cut = 0;   // entartetes Polygon: trotzdem weiter, damit nichts hängt
    const L = idx.length; tris.push([poly[idx[(cut + L - 1) % L]], poly[idx[cut]], poly[idx[(cut + 1) % L]]]); idx.splice(cut, 1);
  }
  if (idx.length === 3) tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]);
  return tris;
}
// Längste Kante halbieren, bis alle Kanten ≤ step: Nachbardreiecke teilen gemeinsame Kanten an denselben Punkten (keine Risse)
function areaTris(poly, step) {
  const tris = earClip(poly); let est = 0; tris.forEach((t) => { est += Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2; });
  step = Math.max(step, Math.sqrt(est * 2 / MAXTRI) * 1.6);
  const s2 = step * step, out = [], st = tris.map((t) => [t[0][0], t[0][1], t[1][0], t[1][1], t[2][0], t[2][1]]);
  while (st.length) {
    const t = st.pop(), l0 = (t[2] - t[0]) ** 2 + (t[3] - t[1]) ** 2, l1 = (t[4] - t[2]) ** 2 + (t[5] - t[3]) ** 2, l2 = (t[0] - t[4]) ** 2 + (t[1] - t[5]) ** 2, m = Math.max(l0, l1, l2);
    if (m <= s2) { out.push(t); continue; }
    if (m === l0) { const mx = (t[0] + t[2]) / 2, mz = (t[1] + t[3]) / 2; st.push([t[0], t[1], mx, mz, t[4], t[5]], [mx, mz, t[2], t[3], t[4], t[5]]); }
    else if (m === l1) { const mx = (t[2] + t[4]) / 2, mz = (t[3] + t[5]) / 2; st.push([t[2], t[3], mx, mz, t[0], t[1]], [mx, mz, t[4], t[5], t[0], t[1]]); }
    else { const mx = (t[4] + t[0]) / 2, mz = (t[5] + t[1]) / 2; st.push([t[4], t[5], mx, mz, t[2], t[3]], [mx, mz, t[0], t[1], t[2], t[3]]); }
  }
  return out;
}

export function areaPositions(T, poly, step) {
  const tr = areaTris(poly, step), pos = new Float32Array(tr.length * 9);
  for (let i = 0; i < tr.length; i++) for (let k = 0; k < 3; k++) { const x = tr[i][k * 2], z = tr[i][k * 2 + 1], o = i * 9 + k * 3; pos[o] = x; pos[o + 1] = T.heightAt(x, z) + LIFT; pos[o + 2] = z; }
  return pos;
}
// Straßenbänder: Stücke ≤ step, links/rechts einzeln aufs Gelände gelegt; runde Enden
export function streetPositions(T, lines, w, step) {
  const pos = [], hw = w / 2, caps = new Set(), Y = (x, z) => T.heightAt(x, z) + LIFT + 0.12;
  const cap = (x, z) => {
    const key = Math.round(x * 2) + "," + Math.round(z * 2); if (caps.has(key)) return; caps.add(key);
    const y0 = Y(x, z), N = 10, R = [];
    for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, px = x + Math.cos(a) * hw, pz = z + Math.sin(a) * hw; R.push([px, Y(px, pz), pz]); }
    for (let k = 0; k < N; k++) { const a = R[k], b = R[(k + 1) % N]; pos.push(x, y0, z, a[0], a[1], a[2], b[0], b[1], b[2]); }
  };
  lines.forEach((P) => {
    if (P.length < 2) return;
    const X = [P[0][0]], Z = [P[0][1]];
    for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let j = 1; j <= n; j++) { X.push(a[0] + (b[0] - a[0]) * j / n); Z.push(a[1] + (b[1] - a[1]) * j / n); } }
    const m = X.length, tx = [], tz = []; let prev = null;
    for (let i = 0; i + 1 < m; i++) { const dx = X[i + 1] - X[i], dz = Z[i + 1] - Z[i], L = Math.hypot(dx, dz) || 1; tx.push(dx / L); tz.push(dz / L); }
    const Lp = [], Rp = [];
    for (let i = 0; i < m; i++) {
      let ux, uz; if (i === 0) { ux = tx[0]; uz = tz[0]; } else if (i === m - 1) { ux = tx[m - 2]; uz = tz[m - 2]; } else { ux = tx[i - 1] + tx[i]; uz = tz[i - 1] + tz[i]; const L = Math.hypot(ux, uz); if (L < 1e-6) { ux = tx[i]; uz = tz[i]; } else { ux /= L; uz /= L; } }
      const inx = i > 0 ? tx[i - 1] : tx[0], inz = i > 0 ? tz[i - 1] : tz[0], k = 1 / Math.max(0.55, ux * inx + uz * inz), nx = -uz * hw * k, nz = ux * hw * k;
      Lp.push([X[i] + nx, Z[i] + nz]); Rp.push([X[i] - nx, Z[i] - nz]);
    }
    const yl = Lp.map((p) => Y(p[0], p[1])), yr = Rp.map((p) => Y(p[0], p[1]));
    for (let i = 0; i + 1 < m; i++) {
      pos.push(Lp[i][0], yl[i], Lp[i][1], Rp[i][0], yr[i], Rp[i][1], Lp[i + 1][0], yl[i + 1], Lp[i + 1][1]);
      pos.push(Rp[i][0], yr[i], Rp[i][1], Rp[i + 1][0], yr[i + 1], Rp[i + 1][1], Lp[i + 1][0], yl[i + 1], Lp[i + 1][1]);
    }
    cap(X[0], Z[0]); cap(X[m - 1], Z[m - 1]);
  });
  return new Float32Array(pos);
}

// ---------- Die Welt-Seite ----------
export class Stadt {
  constructor(world) {
    this.w = world; this.group = new THREE.Group(); this.areas = []; this.sets = []; this.timer = 0;
    const mk = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, side: THREE.DoubleSide, depthWrite: false });
    this.areaMat = SHADES.map(mk); this.streetMat = mk(STREET_COL);
  }
  isEmpty() { return !this.areas.length && !this.sets.length; }
  get step() { return clampN(this.w.terrain.cell, 8, 30); }
  dirty() { clearTimeout(this.timer); this.timer = setTimeout(() => { this.timer = 0; this.rebuildAll(); }, 150); }
  flush() { if (this.timer) { clearTimeout(this.timer); this.timer = 0; this.rebuildAll(); } }
  drop(o) { if (o._m) { this.group.remove(o._m); o._m.geometry.dispose(); o._m = null; } }
  mesh(pos, mat, order) {
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.userData.stadt = true; this.group.add(m); return m;
  }
  rebuildArea(a) { this.drop(a); if (a.poly.length >= 3) a._m = this.mesh(areaPositions(this.w.terrain, a.poly, this.step), this.areaMat[a.c] || this.areaMat[0], -2); }
  lines(s) { return s._L || (s._L = genLines(s)); }
  rebuildSet(s) { this.drop(s); s._m = this.mesh(streetPositions(this.w.terrain, this.lines(s), s.w, this.step), this.streetMat, -1.9); }
  rebuildAll() { this.areas.forEach((a) => this.rebuildArea(a)); this.sets.forEach((s) => this.rebuildSet(s)); }
  clear() { this.areas.concat(this.sets).forEach((o) => this.drop(o)); this.areas = []; this.sets = []; }
  toJSON() {
    const P = (p) => p.map((q) => [r1(q[0]), r1(q[1])]);
    return {
      areas: this.areas.map((a) => ({ id: a.id, c: a.c, poly: P(a.poly) })),
      sets: this.sets.map((s) => { const o = { id: s.id, kind: s.kind, w: s.w }; if (s.kind === "line") { o.pts = P(s.pts); o.round = !!s.round; } else { o.poly = P(s.poly); o.cell = s.cell; o.jit = s.jit; o.seed = s.seed; o.edge = !!s.edge; if (s.kind === "grid") o.ang = s.ang; } return o; })
    };
  }
  fromJSON(o) {
    this.clear(); if (!o) return;
    const P = (p) => (Array.isArray(p) ? p.filter((q) => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])).map((q) => [+q[0], +q[1]]) : []);
    (o.areas || []).forEach((a) => { const poly = P(a.poly); if (poly.length >= 3) this.areas.push({ id: String(a.id || "ca" + this.areas.length), c: clampN(a.c | 0, 0, SHADES.length - 1), poly: poly }); });
    (o.sets || []).forEach((s) => {
      const kind = s.kind === "grid" || s.kind === "vor" ? s.kind : "line", w = clampN(+s.w || 8, 2, 60), r = { id: String(s.id || "cs" + this.sets.length), kind: kind, w: w };
      if (kind === "line") { r.pts = P(s.pts); r.round = !!s.round; if (r.pts.length < 2) return; }
      else { r.poly = P(s.poly); if (r.poly.length < 3) return; r.cell = clampN(+s.cell || 120, 15, 2000); r.jit = clampN(s.jit == null ? 0.4 : +s.jit, 0, 1); r.seed = s.seed | 0; r.edge = !!s.edge; if (kind === "grid") r.ang = +s.ang || 0; }
      this.sets.push(r);
    });
    this.dirty();
  }
}
