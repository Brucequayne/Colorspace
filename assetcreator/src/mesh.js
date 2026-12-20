// ===== mesh.js · gemeinsames Netz-Format für alle Editoren (Positionen, Normalen, Vertex-Farben, Indizes) =====
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  perp(a) { const x = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; return V.norm(V.cross(a, x)); },
  rot(v, axis, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), d = V.dot(axis, v) * (1 - c), k = V.cross(axis, v);
    return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
  },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};

export const ICO_V = (function () { const t = (1 + Math.sqrt(5)) / 2; return [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(V.norm); })();
export const ICO_F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const icoCache = {};
/* Kugel aus Dreiecken: sub 0 = 20 Flächen, 1 = 80, 2 = 320 */
export function icosa(sub) {
  if (icoCache[sub]) return icoCache[sub];
  let v = ICO_V.map((a) => a.slice()), f = ICO_F.map((a) => a.slice());
  for (let s = 0; s < sub; s++) {
    const mid = {}, nf = [];
    const m = (a, b) => { const k = a < b ? a + "_" + b : b + "_" + a; if (mid[k] === undefined) { v.push(V.norm(V.mix(v[a], v[b], 0.5))); mid[k] = v.length - 1; } return mid[k]; };
    f.forEach((q) => { const a = m(q[0], q[1]), b = m(q[1], q[2]), c = m(q[2], q[0]); nf.push([q[0], a, c], [q[1], b, a], [q[2], c, b], [a, b, c]); });
    f = nf;
  }
  return (icoCache[sub] = { v: v, f: f });
}

export class MeshBuilder {
  /* uv = true: Texturkoordinaten mitführen (seit v0.14) */
  constructor(uv) { this.pos = []; this.nor = []; this.col = []; this.idx = []; this.uv = uv ? [] : null; }
  get vcount() { return this.pos.length / 3; }
  get tcount() { return this.idx.length / 3; }
  vert(p, n, c, t) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); if (this.uv) this.uv.push(t ? t[0] : 0, t ? t[1] : 0); return this.pos.length / 3 - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /* einzelnes Dreieck mit eigener Flächennormale (für Blätter und Facetten) */
  triFlat(a, b, c, col, c2, c3, ta, tb, tc) {
    const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a)));
    const i = this.vert(a, n, col, ta); this.vert(b, n, c2 || col, tb); this.vert(c, n, c3 || col, tc);
    this.idx.push(i, i + 1, i + 2);
  }
  /* Röhre entlang einer Linie (Stamm, Ast). pts = Punkte, rad = Radius je Punkt, n = Ecken im Querschnitt.
     colFn(t) liefert die Farbe entlang der Röhre. o.apex = Spitze läuft auf einen Punkt zu, o.cap = unten verschließen, o.capEnd = oben verschließen, o.rough + o.rnd = unebene Rinde */
  tube(pts, rad, n, colFn, o) {
    o = o || {};
    const m = pts.length, apex = !!o.apex, rings = apex ? m - 1 : m, base = this.vcount;
    const T = pts.map((p, i) => V.norm(V.sub(pts[Math.min(i + 1, m - 1)], pts[Math.max(i - 1, 0)])));
    let u = V.perp(T[0]);
    for (let i = 0; i < rings; i++) {
      if (i > 0) { const d = V.sub(u, V.mul(T[i], V.dot(u, T[i]))); u = V.len(d) < 1e-6 ? V.perp(T[i]) : V.norm(d); }
      const w = V.cross(T[i], u), c = colFn(i / (m - 1));
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, nn = V.add(V.mul(u, Math.cos(a)), V.mul(w, Math.sin(a)));
        const rr = o.rough ? rad[i] * (1 + o.rough * (o.rnd() * 2 - 1)) : rad[i];   /* unebene Rinde (seit v0.11) */
        this.vert(V.add(pts[i], V.mul(nn, rr)), nn, c);
      }
    }
    for (let i = 0; i < rings - 1; i++) for (let k = 0; k < n; k++) {
      const a = base + i * n + k, b = base + i * n + (k + 1) % n, c = base + (i + 1) * n + k, d = base + (i + 1) * n + (k + 1) % n;
      this.tri(a, b, c); this.tri(b, d, c);
    }
    if (apex) {
      const ap = this.vert(pts[m - 1], T[m - 1], colFn(1)), r = base + (rings - 1) * n;
      for (let k = 0; k < n; k++) this.tri(r + k, r + (k + 1) % n, ap);
    }
    if (o.capEnd && !apex) {   /* oben verschließen (Stamm unter einer Gabelung, seit v0.11) */
      const ce = this.vert(pts[m - 1], T[m - 1], colFn(1)), r = base + (rings - 1) * n;
      for (let k = 0; k < n; k++) this.tri(r + k, r + (k + 1) % n, ce);
    }
    if (o.cap) {
      const c0 = this.vert(pts[0], V.mul(T[0], -1), colFn(0));
      for (let k = 0; k < n; k++) this.tri(c0, base + (k + 1) % n, base + k);
    }
  }
  /* fertige Daten für Viewport und Export. flat = jede Fläche bekommt eigene Normalen (Low-Poly-Look) */
  finish(flat) {
    if (!flat) { const o = { pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), col: new Float32Array(this.col), idx: new Uint32Array(this.idx) }; if (this.uv) o.uv = new Float32Array(this.uv); return o; }
    const N = this.idx.length, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 3), idx = new Uint32Array(N), UV = this.uv, uv = UV ? new Float32Array(N * 2) : null;
    const P = this.pos, C = this.col;
    for (let t = 0; t < N; t += 3) {
      const a = this.idx[t] * 3, b = this.idx[t + 1] * 3, c = this.idx[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      [a, b, c].forEach((s, j) => { const o = (t + j) * 3; pos[o] = P[s]; pos[o + 1] = P[s + 1]; pos[o + 2] = P[s + 2]; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; col[o] = C[s]; col[o + 1] = C[s + 1]; col[o + 2] = C[s + 2]; idx[t + j] = t + j; if (uv) { uv[(t + j) * 2] = UV[s / 3 * 2]; uv[(t + j) * 2 + 1] = UV[s / 3 * 2 + 1]; } });
    }
    const o = { pos: pos, nor: nor, col: col, idx: idx }; if (uv) o.uv = uv; return o;
  }
}

/* Netz verschieben (Kopie), z. B. für Paletten nebeneinander (seit v0.14) */
export function moved(mesh, dx, dy, dz) {
  const pos = new Float32Array(mesh.pos);
  for (let i = 0; i < pos.length; i += 3) { pos[i] += dx; pos[i + 1] += dy; pos[i + 2] += dz; }
  return Object.assign({}, mesh, { pos: pos });
}
