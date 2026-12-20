// ===== weapon/csg.js · Clipping und Export-Aufbau des Weapon Creators (seit v0.24) =====
// Beim Export werden alle sichtbaren Objekte zu EINER Form vereinigt (BSP-Vereinigung): Flächen im Inneren anderer Objekte fallen weg,
// an den Schnitten entstehen neue Kanten. Nur das Sichtbare bleibt übrig. Ausnahme: Objekte mit Haken „Individuelles Mesh“ (z. B. Magazin)
// bleiben eigene Meshes mit eigenem Ursprung (Pivot), damit sie in einer Animations-Software bewegt werden können.
// Nicht geschlossene Objekte (Flächen gelöscht) können nicht sauber vereinigt werden und gehen unverändert in die Form ein.
// Reine Rechen-Funktionen ohne Oberfläche (laufen auch in Node). Formen laufen als Dreiecke durch den Baum, Ergebnis = Dreiecke je Flächengruppe
// mit weichen Normalen (Kanten über dem Knickwinkel bleiben scharf).
import { aufklappen, dreiecke, geschlossen, boundingBox } from "ac/weapon/model.js";

const CE = 1e-6;
/* ---------- BSP-Baum (nach dem bekannten csg.js-Verfahren, eigene schlanke Fassung) ---------- */
class Pl {
  constructor(n, w) { this.n = n; this.w = w; }
  flipped() { return new Pl([-this.n[0], -this.n[1], -this.n[2]], -this.w); }
  split(p, cf, cb, fr, bk) {
    let pt = 0; const n = this.n, w = this.w, ty = p.v.map((q) => { const t = n[0] * q[0] + n[1] * q[1] + n[2] * q[2] - w, k = t < -CE ? 2 : t > CE ? 1 : 0; pt |= k; return k; });
    if (pt === 0) ((n[0] * p.pl.n[0] + n[1] * p.pl.n[1] + n[2] * p.pl.n[2]) > 0 ? cf : cb).push(p);
    else if (pt === 1) fr.push(p); else if (pt === 2) bk.push(p);
    else {
      const f = [], b = [];
      for (let i = 0; i < p.v.length; i++) {
        const j = (i + 1) % p.v.length, ti = ty[i], tj = ty[j], vi = p.v[i], vj = p.v[j];
        if (ti !== 2) f.push(vi); if (ti !== 1) b.push(vi);
        if ((ti | tj) === 3) { const d = [vj[0] - vi[0], vj[1] - vi[1], vj[2] - vi[2]], t = (w - (n[0] * vi[0] + n[1] * vi[1] + n[2] * vi[2])) / (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]), q = [vi[0] + d[0] * t, vi[1] + d[1] * t, vi[2] + d[2] * t]; f.push(q); b.push(q.slice()); }
      }
      if (f.length >= 3) fr.push(new Po(f, p.s, p.pl, p.o)); if (b.length >= 3) bk.push(new Po(b, p.s, p.pl, p.o));
    }
  }
}
class Po {
  constructor(v, s, pl, o) { this.v = v; this.s = s; this.pl = pl; this.o = o; }
  flip() { this.v = this.v.slice().reverse(); this.pl = this.pl.flipped(); }
}
function polyOf(v, s) {   /* Ebene per Newell aus allen Ecken (robust bei schlanken Dreiecken) */
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0; const k = v.length;
  for (let i = 0; i < k; i++) { const a = v[i], b = v[(i + 1) % k]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); cx += a[0]; cy += a[1]; cz += a[2]; }
  const l = Math.hypot(nx, ny, nz); if (l < 1e-13) return null;
  const n = [nx / l, ny / l, nz / l];
  return new Po(v, s, new Pl(n, (n[0] * cx + n[1] * cy + n[2] * cz) / k));
}
class Nd {
  constructor(ps) { this.pl = null; this.f = null; this.b = null; this.ps = []; if (ps) this.build(ps); }
  invert() { this.ps.forEach((p) => p.flip()); if (this.pl) this.pl = this.pl.flipped(); if (this.f) this.f.invert(); if (this.b) this.b.invert(); const t = this.f; this.f = this.b; this.b = t; }
  clip(ps) { if (!this.pl) return ps.slice(); let f = [], b = []; ps.forEach((p) => this.pl.split(p, f, b, f, b)); if (this.f) f = this.f.clip(f); b = this.b ? this.b.clip(b) : []; return f.concat(b); }
  clipTo(n) { this.ps = n.clip(this.ps); if (this.f) this.f.clipTo(n); if (this.b) this.b.clipTo(n); }
  all() { let a = this.ps.slice(); if (this.f) a = a.concat(this.f.all()); if (this.b) a = a.concat(this.b.all()); return a; }
  build(ps) {
    if (!ps.length) return; if (!this.pl) this.pl = ps[0].pl;
    const f = [], b = []; ps.forEach((p) => this.pl.split(p, this.ps, this.ps, f, b));
    if (f.length) { if (!this.f) this.f = new Nd(); this.f.build(f); } if (b.length) { if (!this.b) this.b = new Nd(); this.b.build(b); }
  }
}
const copyPolys = (L, off) => L.map((p, i) => new Po(p.v.map((q) => q.slice()), p.s, p.pl, (off || 0) + i));
const boxPoly = (p) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; p.v.forEach((q) => { for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } }); return { lo: lo, hi: hi }; };
const boxPolys = (L) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; L.forEach((p) => p.v.forEach((q) => { for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } })); return { lo: lo, hi: hi }; };
const nahe = (L, box) => L.map((p) => { const b = boxPoly(p); return ueber(b, box, 1e-5); });
/* Nur Flächen, die in den Hüllkasten des anderen Körpers reichen, werden geschnitten; alle anderen bleiben ganz (weniger Dreiecke) */
function vereinige(A, B) {
  const nA = A.length, nearA = nahe(A, boxPolys(B)), nearB = nahe(B, boxPolys(A));
  const a = new Nd(copyPolys(A, 0)), b = new Nd(copyPolys(B, nA));
  a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.all());
  const out = a.all().filter((p) => (p.o < nA ? nearA[p.o] : nearB[p.o - nA]));
  A.forEach((p, i) => { if (!nearA[i]) out.push(p); }); B.forEach((p, i) => { if (!nearB[i]) out.push(p); });
  return out;
}
function ziehAb(A, B) {
  const nA = A.length, nearA = nahe(A, boxPolys(B));
  const a = new Nd(copyPolys(A, 0)), b = new Nd(copyPolys(B, nA));
  a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.all()); a.invert();
  const out = a.all().filter((p) => (p.o < nA ? nearA[p.o] : true));
  A.forEach((p, i) => { if (!nearA[i]) out.push(p); });
  return out;
}
export const _bsp = { vereinige: vereinige, ziehAb: ziehAb, polyOf: polyOf };

/* ---------- Objekt → Dreiecke ---------- */
export function objektDreiecke(o) {
  const M = o.mirror ? aufklappen(o.mesh) : o.mesh, T = [];
  M.f.forEach((f) => dreiecke(M, f).forEach((t) => T.push({ q: [M.p[t[0]], M.p[t[1]], M.p[t[2]]], g: f.g | 0 })));
  return { mesh: M, tris: T, closed: geschlossen(M) };
}
const polysAus = (T) => { const out = []; T.forEach((t) => { const p = polyOf(t.q.map((q) => q.slice()), t.g); if (p) out.push(p); }); return out; };
function trisAusPolys(L) {
  const out = [];
  L.forEach((p) => { const v = p.v; for (let i = 1; i < v.length - 1; i++) { const a = v[0], b = v[i], c = v[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-10) out.push({ q: [a, b, c], g: p.s }); } });
  return out;
}
const boxOf = (T) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; T.forEach((t) => t.q.forEach((q) => { for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } })); return { lo: lo, hi: hi }; };
const ueber = (a, b, e) => a.lo[0] <= b.hi[0] + e && b.lo[0] <= a.hi[0] + e && a.lo[1] <= b.hi[1] + e && b.lo[1] <= a.hi[1] + e && a.lo[2] <= b.hi[2] + e && b.lo[2] <= a.hi[2] + e;


/* ---------- Zusammenfügen: Dreiecke in einer Ebene (gleiche Gruppe), die sich Kanten teilen, werden zu einem Vieleck und neu zerlegt ----------
   Der Baum schneidet Flächen auch dort, wo gar nichts zu schneiden ist; hier werden solche Schnipsel wieder zusammengesetzt (weniger Dreiecke).
   Nur Flächen ohne Loch werden zusammengesetzt; alles Unklare bleibt, wie es ist. */
export function verschmelze(T) {
  const Q = 1e6, vid = new Map(), V = [], pk = (q) => Math.round(q[0] * Q) + "," + Math.round(q[1] * Q) + "," + Math.round(q[2] * Q);
  const id = (q) => { const k = pk(q); let i = vid.get(k); if (i == null) { i = V.length; vid.set(k, i); V.push(q); } return i; };
  const tr = [];
  T.forEach((t) => { const a = id(t.q[0]), b = id(t.q[1]), c = id(t.q[2]); if (a === b || b === c || a === c) return; tr.push({ a: a, b: b, c: c, g: t.g, q: t.q }); });
  const planeOf = (t) => { const A = V[t.a], B = V[t.b], C = V[t.c], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; return Math.round(x * 1e4) + "," + Math.round(y * 1e4) + "," + Math.round(z * 1e4) + "," + Math.round((x * A[0] + y * A[1] + z * A[2]) * 1e5) + "," + t.g; };
  const byPlane = new Map(); tr.forEach((t, i) => { const k = planeOf(t); let L = byPlane.get(k); if (!L) { L = []; byPlane.set(k, L); } L.push(i); });
  const out = [], K = (a, b) => a + ">" + b;
  byPlane.forEach((L) => {
    if (L.length === 1) { out.push(T[0] && { q: tr[L[0]].q, g: tr[L[0]].g }); return; }
    const par = L.map((_, i) => i), root = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, em = new Map();
    L.forEach((ti, i) => { const t = tr[ti]; [[t.a, t.b], [t.b, t.c], [t.c, t.a]].forEach(([u, w]) => { const k = u < w ? u + "_" + w : w + "_" + u, j = em.get(k); if (j == null) em.set(k, i); else par[root(i)] = root(j); }); });
    const comp = new Map(); L.forEach((ti, i) => { const r = root(i); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(ti); });
    comp.forEach((C) => {
      const keep = () => C.forEach((ti) => out.push({ q: tr[ti].q, g: tr[ti].g }));
      if (C.length === 1) { keep(); return; }
      const dir = new Set(); C.forEach((ti) => { const t = tr[ti]; dir.add(K(t.a, t.b)); dir.add(K(t.b, t.c)); dir.add(K(t.c, t.a)); });
      const nxt = new Map(); let bad = false;
      dir.forEach((k) => { const [u, w] = k.split(">").map(Number); if (dir.has(K(w, u))) return; if (nxt.has(u)) bad = true; nxt.set(u, w); });
      if (bad || !nxt.size) { keep(); return; }
      const start = nxt.keys().next().value, loop = [start]; let cur = nxt.get(start), guard = 0;
      while (cur !== start && guard++ < 5000) { loop.push(cur); cur = nxt.get(cur); if (cur == null) break; }
      if (cur !== start || loop.length !== nxt.size) { keep(); return; }   /* mehr als ein Rand = Loch: nicht zusammensetzen */
      /* Punkte auf geraden Strecken weglassen */
      let P = loop.slice(), ch = true;
      while (ch && P.length > 3) { ch = false; for (let i = 0; i < P.length; i++) { const a = V[P[(i + P.length - 1) % P.length]], b = V[P[i]], c = V[P[(i + 1) % P.length]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
        const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
        if (Math.hypot(cx, cy, cz) <= 1e-7 * lu * lv && ux * vx + uy * vy + uz * vz > 0) { P.splice(i, 1); ch = true; break; } } }
      if (P.length < 3) { keep(); return; }
      const mesh = { p: P.map((i) => V[i]), f: [{ v: P.map((_, i) => i), g: 0 }] }, tris = dreiecke(mesh, mesh.f[0]);
      const area = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; };
      const aOld = C.reduce((s, ti) => s + area(V[tr[ti].a], V[tr[ti].b], V[tr[ti].c]), 0), aNew = tris.reduce((s, q) => s + area(mesh.p[q[0]], mesh.p[q[1]], mesh.p[q[2]]), 0);
      if (tris.length >= C.length || Math.abs(aOld - aNew) > 1e-6 * Math.max(aOld, 1e-9)) { keep(); return; }   /* kein Gewinn oder Zerlegung ging schief */
      const g = tr[C[0]].g; tris.forEach((q) => out.push({ q: [mesh.p[q[0]], mesh.p[q[1]], mesh.p[q[2]]], g: g }));
    });
  });
  return out.filter(Boolean);
}

/* ---------- Weiche Normalen: Dreiecke → indiziertes Netz je Flächengruppe ---------- */
export function glaette(T, winkel) {
  const cosA = Math.cos((winkel == null ? 35 : winkel) * Math.PI / 180), Q = 1e5, key = (q) => Math.round(q[0] * Q) + "," + Math.round(q[1] * Q) + "," + Math.round(q[2] * Q);
  const n = T.length, N = new Float64Array(n * 3), A = new Float64Array(n), at = new Map();
  for (let i = 0; i < n; i++) {
    const [a, b, c] = T[i].q, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; A[i] = l;
    for (let k = 0; k < 3; k++) { const s = key(T[i].q[k]); let L = at.get(s); if (!L) { L = []; at.set(s, L); } L.push(i); }
  }
  const out = [];   /* je Dreieck 3 Ecken: Position und Normale */
  for (let i = 0; i < n; i++) {
    const row = [];
    for (let k = 0; k < 3; k++) {
      const L = at.get(key(T[i].q[k])); let x = 0, y = 0, z = 0;
      for (const j of L) { const d = N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2]; if (d >= cosA) { x += N[j * 3] * A[j]; y += N[j * 3 + 1] * A[j]; z += N[j * 3 + 2] * A[j]; } }
      const l = Math.hypot(x, y, z); row.push(l > 1e-12 ? [x / l, y / l, z / l] : [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]);
    }
    out.push(row);
  }
  return out;
}
/* Dreiecke einer Gruppe → { pos, nor, idx } (gleiche Position und Normale werden geteilt) */
export function netzAus(T, winkel) {
  const NR = glaette(T, winkel), pos = [], nor = [], idx = [], map = new Map();
  T.forEach((t, i) => t.q.forEach((q, k) => {
    const nn = NR[i][k], key = Math.round(q[0] * 1e5) + "," + Math.round(q[1] * 1e5) + "," + Math.round(q[2] * 1e5) + "|" + Math.round(nn[0] * 500) + "," + Math.round(nn[1] * 500) + "," + Math.round(nn[2] * 500);
    let id = map.get(key); if (id == null) { id = pos.length / 3; map.set(key, id); pos.push(q[0], q[1], q[2]); nor.push(nn[0], nn[1], nn[2]); }
    idx.push(id);
  }));
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}

/* ---------- Export-Aufbau ---------- */
const DREH = { z: 0, x: Math.PI / 2, "-z": Math.PI };   /* Mündung zeigt nach +Z (Standard), +X (alter Weapon Creator) oder −Z */
const drehY = (q, a) => (a === 0 ? q : [q[0] * Math.cos(a) + q[2] * Math.sin(a), q[1], -q[0] * Math.sin(a) + q[2] * Math.cos(a)]);
const hexLin = (h) => { const n = parseInt(String(h || "#808080").replace("#", ""), 16) || 0, f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]; };
function teileAus(T, doc, name, pos, wk) {
  T = verschmelze(T);
  const byG = new Map(); T.forEach((t) => { if (!byG.has(t.g)) byG.set(t.g, []); byG.get(t.g).push(t); });
  const subs = [];
  Array.from(byG.keys()).sort((a, b) => a - b).forEach((g) => {
    const gr = doc.groups.find((x) => x.id === g) || doc.groups[0], L = byG.get(g), mesh = netzAus(L, wk);
    const e = gr.ei > 0 ? hexLin(gr.e || "#ffffff").map((v) => v * gr.ei) : null;
    subs.push({ name: gr.name, mesh: mesh, base: hexLin(gr.c), rough: gr.r, metal: gr.m, emissive: e, tris: L.length });
  });
  return { name: name, subs: subs, pos: pos || null, tris: T.length };
}
/* doc: { name, groups, objs: [{ name, mesh, mirror, indiv, vis, pivot, cut }] }; opt: { fwd: "z"|"x"|"-z", winkel: 35, clip: true } */
export function baueExport(doc, opt) {
  opt = opt || {}; const warn = [], ang = DREH[opt.fwd || "z"] || 0, clip = opt.clip !== false;
  const vis = doc.objs.filter((o) => o.vis !== false && o.mesh.f.length);
  const info = vis.map((o) => Object.assign({ o: o }, objektDreiecke(o)));
  const trisIn = info.reduce((a, q) => a + q.tris.length, 0);
  const haupt = info.filter((q) => !q.o.indiv), indiv = info.filter((q) => q.o.indiv);
  let mainT = [];
  if (!clip) haupt.forEach((q) => { mainT = mainT.concat(q.tris); });
  else {
    const zu = haupt.filter((q) => q.closed), offen = haupt.filter((q) => !q.closed);
    offen.forEach((q) => { warn.push({ k: "open", n: q.o.name }); mainT = mainT.concat(q.tris); });
    zu.forEach((q) => { q.box = boxOf(q.tris); });
    /* Gruppen von Objekten, deren Hüllkästen sich berühren: nur dort muss vereinigt werden */
    const par = zu.map((_, i) => i), wurzel = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let i = 0; i < zu.length; i++) for (let j = i + 1; j < zu.length; j++) if (ueber(zu[i].box, zu[j].box, 1e-4)) par[wurzel(i)] = wurzel(j);
    const comp = new Map(); zu.forEach((q, i) => { const r = wurzel(i); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(q); });
    const cutters = indiv.filter((q) => q.o.cut && q.closed);
    comp.forEach((L) => {
      let T = null;
      if (L.length === 1 && !cutters.some((c) => ueber(c.box || (c.box = boxOf(c.tris)), boxOf(L[0].tris), 1e-4))) { mainT = mainT.concat(L[0].tris); return; }
      try {
        const total = L.reduce((a, q) => a + q.tris.length, 0); if (total > 9000) throw new Error("zu gross");
        let acc = polysAus(L[0].tris); for (let i = 1; i < L.length; i++) acc = vereinige(acc, polysAus(L[i].tris));
        const cb = boxOf(trisAusPolys(acc));
        cutters.forEach((c) => { if (ueber(c.box || (c.box = boxOf(c.tris)), cb, 1e-4)) acc = ziehAb(acc, polysAus(c.tris)); });
        T = trisAusPolys(acc);
      } catch (e) { warn.push({ k: "fail", n: L.map((q) => q.o.name).join(", ") }); T = null; }
      if (T) mainT = mainT.concat(T); else L.forEach((q) => { mainT = mainT.concat(q.tris); });
    });
  }
  const rot = (T) => (ang ? T.map((t) => ({ q: t.q.map((q) => drehY(q, ang)), g: t.g })) : T);
  const parts = [];
  if (mainT.length) parts.push(teileAus(rot(mainT), doc, doc.partName || "Waffe", null, opt.winkel));
  indiv.forEach((q) => {
    const piv = (q.o.pivot || boundingBox(q.mesh).c).slice(), P = drehY(piv, ang);
    const T = rot(q.tris).map((t) => ({ q: t.q.map((v) => [v[0] - P[0], v[1] - P[1], v[2] - P[2]]), g: t.g }));
    if (!q.closed) warn.push({ k: "openI", n: q.o.name });
    parts.push(teileAus(T, doc, q.o.name || "Teil", P, opt.winkel));
  });
  return { parts: parts, trisIn: trisIn, trisOut: parts.reduce((a, p) => a + p.tris, 0), warn: warn };
}
