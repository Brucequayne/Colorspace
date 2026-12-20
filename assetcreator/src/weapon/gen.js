// ===== weapon/gen.js · Waffen-Generator des Weapon Creators (seit v0.22) =====
// Aus dem gemalten Seitenprofil (Farbklassen, siehe mask.js) wird die 3D-Waffe gebaut:
//   blau  Körper     → Querschnitt-Sweep (abgerundetes Rechteck) entlang X, in Paneele mit eigenen Farben geteilt
//   grün  Griff/Mag. → Sweep entlang Y; Magazin: Tiefe aus dem Kaliber, Länge aus Schusszahl, Biegung
//   rot   Lauf       → Drehkörper um die Waffenachse (Radius = gemalte Höhe / 2), Rippen, Mündungsgeräte, Minigun-Bündel, Raketenrohr, Taser-Kontakte
//   gelb  Schaft     → Sweep; vor dem Körper = Handschutz mit Schlitzen
//   pink  Optik      → Zielfernrohr (lang) oder Rotpunkt/Holo-Visier (kompakt)
// Dazu automatisch: Abzug und Bügel, Schienen, Kimme und Korn, Repetierhebel, Zweibein, Tragegriff, Gurt, Hahn (alte Epoche), Leuchtstreifen (Zukunft).
// Strecken (X/Y/Z) verformt das Raster mit geschützten Bereichen (Lauf-Durchmesser, Magazin-Breite bleiben) und rechnet alle Details neu.
// Koordinaten: Meter, X nach vorn (Mündung), Y nach oben, Z nach rechts.
import { hex2lin, rng, hash, clamp } from "ac/core.js";
import { GW, GH, CELL, decode } from "ac/weapon/mask.js";

const DEG = Math.PI / 180, DARK = [0.012, 0.012, 0.015];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];

/* ---------- Dreiecks-Suppe je Material ---------- */
class Soup {
  constructor() { this.P = []; this.C = []; }
  tri(a, b, c, col) { this.P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.C.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(b, d, c, col); }   /* gleiche Reihenfolge wie MeshBuilder.tube */
  get tris() { return this.P.length / 9; }
}
/* Fertiges Netz: Flächennormalen, weich über Kanten flacher als `ang` Grad (Auto-Smooth), Verschleiß in die Vertex-Farben */
function finish(S, ang, wear, metal, seed) {
  const P = S.P, n = P.length / 9, pos = new Float32Array(n * 9), nor = new Float32Array(n * 9), col = new Float32Array(n * 9), idx = new Uint32Array(n * 3);
  const fn = new Float32Array(n * 3), map = new Map(), key = (i) => Math.round(P[i] * 20000) + "," + Math.round(P[i + 1] * 20000) + "," + Math.round(P[i + 2] * 20000);
  for (let f = 0; f < n; f++) {
    const o = f * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2];
    fn[f * 3] = uy * vz - uz * vy; fn[f * 3 + 1] = uz * vx - ux * vz; fn[f * 3 + 2] = ux * vy - uy * vx;   /* Länge = doppelte Fläche */
    for (let c = 0; c < 3; c++) { const k = key(o + c * 3); let a = map.get(k); if (!a) map.set(k, a = []); a.push(f); }
  }
  const cs = Math.cos(ang * DEG);
  for (let f = 0; f < n; f++) {
    const fx = fn[f * 3], fy = fn[f * 3 + 1], fz = fn[f * 3 + 2], fl = Math.hypot(fx, fy, fz) || 1, nx = fx / fl, ny = fy / fl, nz = fz / fl;
    for (let c = 0; c < 3; c++) {
      const o = f * 9 + c * 3, a = map.get(key(o)); let sx = 0, sy = 0, sz = 0;
      for (let q = 0; q < a.length; q++) { const g = a[q], gx = fn[g * 3], gy = fn[g * 3 + 1], gz = fn[g * 3 + 2], gl = Math.hypot(gx, gy, gz) || 1; if ((gx * nx + gy * ny + gz * nz) / gl >= cs) { sx += gx; sy += gy; sz += gz; } }
      const l = Math.hypot(sx, sy, sz) || 1;
      pos[o] = P[o]; pos[o + 1] = P[o + 1]; pos[o + 2] = P[o + 2]; nor[o] = sx / l; nor[o + 1] = sy / l; nor[o + 2] = sz / l;
      let r = S.C[o], g2 = S.C[o + 1], b = S.C[o + 2];
      if (wear > 0.001) {
        const x = P[o], y = P[o + 1], z = P[o + 2], n1 = vnoise(x * 70, y * 70, z * 70, seed), n2 = vnoise(x * 11 + 5, y * 11, z * 11, seed + 7), n3 = vnoise(x * 190, y * 190, z * 190, seed + 3);
        const dk = 1 - wear * (0.28 * n1 + 0.2 * n3);
        r *= dk; g2 *= dk; b *= dk;
        if (metal) { const ru = wear * smooth(0.55, 0.8, n2 + (n1 - 0.5) * 0.4); r += (0.34 - r) * ru; g2 += (0.1 - g2) * ru; b += (0.035 - b) * ru; }
        else { const sc = wear * smooth(0.7, 0.9, n3) * 0.5; r += (0.5 - r) * sc; g2 += (0.5 - g2) * sc; b += (0.5 - b) * sc; }   /* abgeriebene Kanten heller */
      }
      col[o] = r; col[o + 1] = g2; col[o + 2] = b;
      idx[f * 3 + c] = f * 3 + c;
    }
  }
  return { pos: pos, nor: nor, col: col, idx: idx };
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function vh(x, y, z, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const a = (i, j, k) => vh(ix + i, iy + j, iz + k, s), l = (p, q, t) => p + (q - p) * t;
  return l(l(l(a(0, 0, 0), a(1, 0, 0), u), l(a(0, 1, 0), a(1, 1, 0), u), v), l(l(a(0, 0, 1), a(1, 0, 1), u), l(a(0, 1, 1), a(1, 1, 1), u), v), w);
}

/* ---------- Querschnitte und Sweeps ---------- */
function ringRR(hu, hw, rc, n) {
  hu = Math.max(hu, 0.0006); hw = Math.max(hw, 0.0006); rc = Math.max(0.0003, Math.min(rc, Math.min(hu, hw) - 0.0002));
  const cu = hu - rc, cw = hw - rc, pts = [];
  [[cu, cw, 0], [-cu, cw, 90], [-cu, -cw, 180], [cu, -cw, 270]].forEach((c) => { for (let k = 0; k <= n; k++) { const a = (c[2] + 90 * k / n) * DEG; pts.push([c[0] + rc * Math.cos(a), c[1] + rc * Math.sin(a)]); } });
  return pts;
}
function ringCirc(r, seg, off) { const pts = []; r = Math.max(r, 0.0004); for (let k = 0; k < seg; k++) { const a = (k / seg * 360 + (off || 0)) * DEG; pts.push([r * Math.cos(a), r * Math.sin(a)]); } return pts; }
/* Sweep: path = [{x, y, hu, hw, rc, ring?}]; Querschnitt steht senkrecht zur Bahn. o: n (Ecken je Rundung), col(i) oder col, fixedT = feste Richtung (Körper), axis ("x"|"y": Breite wird bei Schräglage korrigiert), caps */
function sweepPath(S, path, o) {
  const m = path.length; if (m < 2) return;
  const rings = [], cf = typeof o.col === "function" ? o.col : () => o.col, pts3 = [];
  for (let i = 0; i < m; i++) {
    const p = path[i]; let tx, ty;
    if (o.fixedT) { tx = o.fixedT[0]; ty = o.fixedT[1]; } else { const a = path[Math.max(0, i - 1)], b = path[Math.min(m - 1, i + 1)]; tx = b.x - a.x; ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; }
    const nx = -ty, ny = tx, k = o.fixedT ? 1 : Math.max(0.35, o.axis === "y" ? Math.abs(nx) : Math.abs(ny));
    const q = p.ring ? p.ring : ringRR(p.hu * k, p.hw, p.rc != null ? p.rc : o.rc || 0, o.n || 2);
    rings.push(q); pts3.push(q.map((u) => [p.x + nx * u[0], p.y + ny * u[0], u[1]]));
  }
  const n = rings[0].length;
  for (let i = 0; i < m - 1; i++) {
    if (rings[i + 1].length !== n) continue;
    const c = cf(i);
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; S.quad(pts3[i][k], pts3[i][k2], pts3[i + 1][k], pts3[i + 1][k2], c); }
  }
  const cap = (i, start) => {
    const q = pts3[i], c3 = [0, 0, 0]; q.forEach((p) => { c3[0] += p[0]; c3[1] += p[1]; c3[2] += p[2]; }); c3[0] /= n; c3[1] /= n; c3[2] /= n;
    const c = cf(Math.min(i, m - 2));
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; if (start) S.tri(c3, q[k2], q[k], c); else S.tri(c3, q[k], q[k2], c); }
  };
  if (o.capA !== false) cap(0, true);
  if (o.capB !== false) cap(m - 1, false);
}
/* Drehkörper um eine waagerechte Achse: pts = [{x, y (Mittellinie), r}] */
function lathe(S, pts, seg, col, o) {
  o = o || {};
  const path = pts.map((p) => ({ x: p.x, y: p.y, hu: p.r, hw: p.r, ring: ringCirc(p.r, seg, o.off != null ? o.off : seg === 8 ? 22.5 : 0) }));
  sweepPath(S, path, { fixedT: [1, 0], col: col, capA: o.capA, capB: o.capB });
}
/* Kegelstumpf / Zylinder zwischen zwei Punkten */
function cyl(S, p0, p1, r0, r1, seg, col, caps) {
  const a = norm3(sub3(p1, p0)), u = norm3(cross3(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross3(a, u), r = [];
  for (let e = 0; e < 2; e++) {
    const p = e ? p1 : p0, rr = e ? r1 : r0, q = [];
    for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); q.push([p[0] + (u[0] * c + w[0] * s) * rr, p[1] + (u[1] * c + w[1] * s) * rr, p[2] + (u[2] * c + w[2] * s) * rr]); }
    r.push(q);
  }
  for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg; S.quad(r[0][k], r[0][k2], r[1][k], r[1][k2], col); }
  if (caps !== false) for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg; if (r0 > 0) S.tri(p0, r[0][k2], r[0][k], col); if (r1 > 0) S.tri(p1, r[1][k], r[1][k2], col); }
}
/* Quader (achsparallel), optional mit Fase/Rundung (rcFrac = Anteil der kleinsten halben Kante) */
function box(S, cx, cy, cz, hx, hy, hz, col, rcFrac, n) {
  hx = Math.max(hx, 0.0003);
  sweepPath(S, [{ x: cx - hx, y: cy, hu: hy, hw: hz, rc: (rcFrac || 0) * Math.min(hy, hz) }, { x: cx + hx, y: cy, hu: hy, hw: hz, rc: (rcFrac || 0) * Math.min(hy, hz) }], { fixedT: [1, 0], col: col, n: n || 1 });
}

/* ---------- Raster: Verformung, Spuren ---------- */
function labelComps(m, w, h, cls) {
  const lab = new Int32Array(w * h).fill(-1), comps = [];
  for (let s = 0; s < w * h; s++) {
    if (m[s] !== cls || lab[s] >= 0) continue;
    const id = comps.length, st = [s]; lab[s] = id; const c = { id: id, n: 0, x0: w, x1: -1, y0: h, y1: -1, sx: 0, sy: 0 };
    while (st.length) {
      const v = st.pop(), i = v % w, j = (v / w) | 0; c.n++; c.sx += i; c.sy += j; if (i < c.x0) c.x0 = i; if (i > c.x1) c.x1 = i; if (j < c.y0) c.y0 = j; if (j > c.y1) c.y1 = j;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= w || jj >= h) continue; const u = jj * w + ii; if (m[u] === cls && lab[u] < 0) { lab[u] = id; st.push(u); } }
    }
    c.cx = c.sx / c.n; c.cy = c.sy / c.n; comps.push(c);
  }
  return { lab: lab, comps: comps };
}
/* Intelligentes Strecken: Spalten mit Magazin/Griff (grün) und Zeilen mit Lauf (rot) wachsen kaum mit, damit Magazinbreite und Laufdurchmesser bleiben */
function warp(m, w, h, sx, sy) {
  if (Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002) return { m: m, w: w, h: h };
  const wc = new Float32Array(w).fill(1), wr = new Float32Array(h).fill(1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = m[j * w + i]; if (c === 2) wc[i] = 0.12; if (c === 3) wr[j] = 0.2; }
  const mapAxis = (wt, n, S) => {
    const N = Math.max(2, Math.round(n * S)), cum = new Float64Array(n + 1); for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + wt[i];
    const inv = new Int32Array(N), k = cum[n] / N; let s = 0;
    for (let d = 0; d < N; d++) { const t = (d + 0.5) * k; while (s < n - 1 && cum[s + 1] < t) s++; inv[d] = s; }
    return inv;
  };
  const ix = mapAxis(wc, w, sx), iy = mapAxis(wr, h, sy), W = ix.length, H = iy.length, o = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) o[j * W + i] = m[iy[j] * w + ix[i]];
  return { m: o, w: W, h: H };
}
const runsCol = (b, w, h, i) => { const r = []; let s = -1; for (let j = 0; j < h; j++) { const on = b[j * w + i]; if (on && s < 0) s = j; else if (!on && s >= 0) { r.push([s, j]); s = -1; } } if (s >= 0) r.push([s, h]); return r; };
const runsRow = (b, w, h, j) => { const r = []; let s = -1, o = j * w; for (let i = 0; i < w; i++) { const on = b[o + i]; if (on && s < 0) s = i; else if (!on && s >= 0) { r.push([s, i]); s = -1; } } if (s >= 0) r.push([s, w]); return r; };
/* Spuren: runsAt(t) liefert die Läufe der Spalte/Zeile t. Daraus werden zusammenhängende Spuren [{t, a0, a1}] (a = Zellen quer dazu) */
function mkTracks(runsAt, lo, hi, step, J) {
  const all = []; for (let t = lo; t <= hi; t++) all.push(runsAt(t));
  const brk = new Uint8Array(all.length + 1);
  for (let k = 1; k < all.length; k++) {
    const A = all[k - 1], B = all[k]; if (A.length !== B.length) { brk[k] = 1; continue; }
    for (let q = 0; q < A.length; q++) if (Math.abs(A[q][0] - B[q][0]) > J || Math.abs(A[q][1] - B[q][1]) > J) { brk[k] = 1; break; }
  }
  const done = [], act = [];
  for (let k = 0; k < all.length; k++) {
    if (!(k === 0 || k === all.length - 1 || k % step === 0 || brk[k] || brk[k + 1])) continue;
    const used = new Set(), t = lo + k;
    all[k].forEach((r) => {
      let best = null, bo = 0;
      act.forEach((tr) => { if (used.has(tr)) return; const l = tr[tr.length - 1], ov = Math.min(l.a1, r[1]) - Math.max(l.a0, r[0]); if (ov > bo) { bo = ov; best = tr; } });
      if (best) { best.push({ t: t, a0: r[0], a1: r[1] }); used.add(best); } else { const tr = [{ t: t, a0: r[0], a1: r[1] }]; act.push(tr); used.add(tr); }
    });
    for (let q = act.length - 1; q >= 0; q--) if (!used.has(act[q])) { done.push(act[q]); act.splice(q, 1); }
  }
  act.forEach((a) => done.push(a));
  return done.filter((tr) => tr.length >= 2 || tr[0]);
}
function smoothTrack(tr, J, passes) {
  for (let p = 0; p < passes; p++) {
    const a0 = tr.map((q) => q.a0), a1 = tr.map((q) => q.a1);
    for (let i = 1; i < tr.length - 1; i++) {
      if (Math.abs(a0[i] - a0[i - 1]) > J || Math.abs(a0[i] - a0[i + 1]) > J || Math.abs(a1[i] - a1[i - 1]) > J || Math.abs(a1[i] - a1[i + 1]) > J) continue;
      tr[i].a0 = (a0[i - 1] + 2 * a0[i] + a0[i + 1]) / 4; tr[i].a1 = (a1[i - 1] + 2 * a1[i] + a1[i + 1]) / 4;
    }
  }
}

/* ---------- Detailstufen ---------- */
export const DETAILS = [
  { step: 6, cn: 1, seg: 6, det: 0.15, smooth: 20, tube: 6 },
  { step: 4, cn: 1, seg: 8, det: 0.4, smooth: 30, tube: 8 },
  { step: 3, cn: 2, seg: 12, det: 0.7, smooth: 38, tube: 10 },
  { step: 2, cn: 3, seg: 18, det: 1, smooth: 45, tube: 14 },
  { step: 1, cn: 4, seg: 28, det: 1.3, smooth: 50, tube: 20 }
];

/* ---------- Haupt-Generator ---------- */
export function generate(P, opt) {
  opt = opt || {};
  const out = { parts: [], meta: { info: "" } };
  let m0 = decode(P.shape);
  let x0 = GW, x1 = -1, y0 = GH, y1 = -1;
  for (let j = 0; j < GH; j++) for (let i = 0, o = j * GW; i < GW; i++) if (m0[o + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) { out.meta.info = ""; return out; }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, crop = new Uint8Array(bw * bh);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) crop[j * bw + i] = m0[(y0 + j) * GW + x0 + i];
  const sx = clamp(P.sx / 100, 0.2, 4), sy = clamp(P.sy / 100, 0.2, 4), sz = clamp(P.sz / 100, 0.2, 4);
  const G = warp(crop, bw, bh, sx, sy), w = G.w, h = G.h, M = G.m;
  const q = DETAILS[clamp(Math.round(opt.quick && P.detail > 2 ? 2 : P.detail), 0, 4)];
  const epoch = P.epoch, old = epoch === "old", fut = epoch === "future";
  const seed = P.seed | 0, R = rng(hash(seed, 11));
  const cell = CELL, X = (i) => (i + 0.5) * cell, Y = (j) => (j + 0.5) * cell;
  const edgeN = clamp(P.edge / 100, 0, 1), rcFrac = old ? Math.max(0.2, 0.55 * (1 - edgeN) + 0.1) : 0.9 * (1 - edgeN) + 0.08 * edgeN, cn = edgeN > 0.78 ? 1 : q.cn;
  const detAmt = q.det * (0.2 + 0.8 * clamp(P.clean / 100, 0, 1)), wear = clamp(P.wear / 100, 0, 1);

  /* Palette */
  const slotCol = [0, 1, 2, 3, 4].map((i) => hex2lin(P["c" + i]));
  const S = [0, 1, 2, 3, 4].map(() => new Soup());
  const shares = [0, 1, 2, 3].map((i) => Math.max(0, P["s" + i]));
  const pick = (r, allow) => {   /* Material nach Anteil wählen */
    let tot = 0; allow.forEach((s) => { tot += shares[s]; }); if (tot <= 0) return allow[0];
    let t = r() * tot; for (const s of allow) { t -= shares[s]; if (t <= 0) return s; } return allow[allow.length - 1];
  };
  const tint = (c, r, a) => { const k = 1 + (r() * 2 - 1) * (a == null ? 0.05 : a) * (0.4 + 0.6 * P.clean / 100); return [c[0] * k, c[1] * k, c[2] * k]; };

  /* Klassen-Masken und Bauteile */
  const bin = (cls) => { const b = new Uint8Array(w * h); let n = 0; for (let i = 0; i < M.length; i++) if (M[i] === cls) { b[i] = 1; n++; } return n ? b : null; };
  const B = { body: bin(1), grip: bin(2), barrel: bin(3), stock: bin(4), optic: bin(5) };
  const bounds = (b) => { let a0 = w, a1 = -1, c0 = h, c1 = -1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (b[j * w + i]) { if (i < a0) a0 = i; if (i > a1) a1 = i; if (j < c0) c0 = j; if (j > c1) c1 = j; } return { x0: a0, x1: a1, y0: c0, y1: c1 }; };
  const all = bounds(M);
  const bb = B.body ? bounds(B.body) : { x0: all.x0, x1: all.x1, y0: all.y0, y1: all.y1 };
  const bodyLen = (bb.x1 - bb.x0 + 1) * cell;
  const tracksX = (b, step, J) => { const bd = bounds(b); return mkTracks((i) => runsCol(b, w, h, i), bd.x0, bd.x1, step, J); };
  const tracksY = (b, step, J) => { const bd = bounds(b); return mkTracks((j) => runsRow(b, w, h, j), bd.y0, bd.y1, step, J); };
  /* Oberkante und Unterkante des Körpers (m) an der Stelle x */
  /* Spalte nahe der Mitte des Bauteils, die wirklich bemalt ist (Lücken überspringen) */
  const midRuns = (b, bd) => { const m = Math.round((bd.x0 + bd.x1) / 2); for (let d = 0; d <= bd.x1 - bd.x0; d++) for (const i of [m + d, m - d]) if (i >= bd.x0 && i <= bd.x1) { const r = runsCol(b, w, h, i); if (r.length) return r; } return [[0, 1]]; };
  const colTop = (b, i) => { for (let j = h - 1; j >= 0; j--) if (b[j * w + clamp(i, 0, w - 1)]) return Y(j) + cell / 2; return null; };
  const colBot = (b, i) => { for (let j = 0; j < h; j++) if (b[j * w + clamp(i, 0, w - 1)]) return Y(j) - cell / 2; return null; };
  const bodyTop = (xm) => B.body ? colTop(B.body, Math.round(xm / cell - 0.5)) : null, bodyBot = (xm) => B.body ? colBot(B.body, Math.round(xm / cell - 0.5)) : null;

  const hwBody = Math.max(0.006, P.bodyW / 200 * sz), hwGrip = Math.max(0.005, P.gripW / 200 * sz);
  const info = {};

  /* ===== Körper (blau) ===== */
  if (B.body) {
    tracksX(B.body, q.step, 5).forEach((tr) => {
      if (tr.length < 2) return; smoothTrack(tr, 5, q.step > 2 ? 1 : 2);
      const path = tr.map((p) => ({ x: X(p.t), y: (p.a0 + p.a1) / 2 * cell, hu: (p.a1 - p.a0) / 2 * cell, hw: hwBody, rc: 0 }));
      path.forEach((p) => { p.rc = rcFrac * Math.min(p.hu, p.hw); });
      /* in Paneele teilen (eigene Farben) */
      const len = path[path.length - 1].x - path[0].x; let i0 = 0, next = path[0].x + (0.045 + R() * 0.07) * (1.4 - P.clean / 100 * 0.6);
      const panels = [];
      for (let i = 1; i < path.length; i++) if (path[i].x >= next && path.length - i > 1 && len > 0.07) { panels.push([i0, i]); i0 = i; next = path[i].x + (0.045 + R() * 0.07) * (1.4 - P.clean / 100 * 0.6); }
      panels.push([i0, path.length - 1]);
      panels.forEach((pn, k) => {
        const seg = path.slice(pn[0], pn[1] + 1); if (seg.length < 2) return;
        const slot = pick(R, [0, 1, 2, 3].filter((s, ix) => ix !== 2 || R() < 0.35)), c = tint(slotCol[slot], R, 0.06);
        sweepPath(S[slot], seg, { fixedT: [1, 0], col: c, n: cn });
      });
    });
  }

  /* ===== Griff und Magazin (grün) ===== */
  const green = B.grip ? labelComps(M.map((v) => (v === 2 ? 2 : 0)), w, h, 2).comps : [];
  const types = { pistol: 1, taser: 1 };
  let gripC = null, magCs = [], gripHasMag = false;
  if (green.length) {
    green.sort((a, b) => a.cx - b.cx);
    const mode = P.greenMode;
    if (mode === "grip") gripC = green; else if (mode === "mag") magCs = green;
    else if (mode === "both") { gripC = [green[0]]; gripHasMag = true; magCs = green.slice(1); }
    else if (green.length >= 2) { gripC = [green[0]]; magCs = green.slice(1); }
    else {
      const g = green[0], rel = (g.cx - bb.x0) / Math.max(1, bb.x1 - bb.x0);
      if (types[P.type]) { gripC = [g]; gripHasMag = true; } else if (P.type === "minigun" || P.type === "rocket") gripC = [g];
      else if (rel > 0.5) magCs = [g]; else gripC = [g];
    }
    if (gripC && !Array.isArray(gripC)) gripC = [gripC];
  }
  const compBin = (c) => { const b = new Uint8Array(w * h); for (let j = c.y0; j <= c.y1; j++) for (let i = c.x0; i <= c.x1; i++) if (M[j * w + i] === 2) b[j * w + i] = 1; const lab = labelComps(b, w, h, 1); const keep = lab.comps.reduce((a, k) => (k.n > a.n ? k : a), { n: -1 }); return b.map((v, ix) => (v && lab.lab[ix] === keep.id ? 1 : 0)); };
  let gripFront = null;   /* vorderste Kante der Griff-Oberseite für den Abzug */
  (gripC || []).forEach((c) => {
    const b = compBin(c), tr = tracksY(b, Math.max(2, q.step), 6).sort((a, z) => z.length - a.length)[0]; if (!tr) return; smoothTrack(tr, 6, 2);
    const ordered = tr.slice().sort((a, z) => z.t - a.t);   /* von oben (am Körper) nach unten */
    const path = ordered.map((p) => ({ x: (p.a0 + p.a1) / 2 * cell, y: Y(p.t), hu: (p.a1 - p.a0) / 2 * cell, hw: hwGrip, rc: 0 }));
    path.forEach((p) => { p.rc = Math.min(p.hu, p.hw) * (0.25 + 0.6 * (1 - edgeN)); });
    const slot = pick(R, [0, 1]), col = tint(slotCol[slot], R, 0.04);
    sweepPath(S[slot], path, { col: col, n: cn, axis: "y" });
    const top = ordered[0], low = ordered[Math.min(ordered.length - 1, Math.floor(ordered.length * 0.25))];
    gripFront = { xf: low.a1 * cell + 0.001, yt: Y(top.t), x0: (top.a0) * cell, xr: low.a0 * cell, ybot: Y(ordered[ordered.length - 1].t), top: path[0], bot: path[path.length - 1] };
    /* Rillen am Griff */
    const gr = clamp(P.gripRibs / 100, 0, 1) * detAmt;
    if (gr > 0.05 && path.length > 3) {
      const nr = Math.round(3 + gr * 9);
      for (let k = 0; k < nr; k++) {
        const t = 0.12 + 0.7 * (k + 0.5) / nr, p = path[Math.min(path.length - 1, Math.floor(t * path.length))];
        box(S[3], p.x, p.y, 0, p.hu * 1.005, 0.0007, p.hw * 1.008, tint(slotCol[3], R, 0.03), 0, 1);
      }
    }
    if (gripHasMag) {   /* Magazin im Griff: Bodenplatte schaut etwas heraus */
      const e = path[path.length - 1];
      box(S[3], e.x, e.y - 0.002, 0, e.hu * 1.07, 0.005, e.hw * 1.08, tint(slotCol[3], R, 0.04), 0.4, cn);
    }
  });

  const caliber = clamp(P.caliber, 1, 200), magDepth = (1.9 * caliber + 4) / 1000, stack = magDepth > 1.5 * caliber / 1000 ? 0.5 : 1;
  const roundLen = (n) => n * 1.6 * caliber / 1000 * stack + 0.012;
  magCs.forEach((c, mi) => {
    const b = compBin(c), tr = tracksY(b, Math.max(2, q.step), 8).sort((a, z) => z.length - a.length)[0]; if (!tr) return; smoothTrack(tr, 8, 2);
    const ordered = tr.slice().sort((a, z) => z.t - a.t);
    let pts = ordered.map((p) => ({ x: (p.a0 + p.a1) / 2 * cell, y: Y(p.t), hu: (p.a1 - p.a0) / 2 * cell }));
    const paintedLen = Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) + cell, auto = P.shotsAuto;
    let wantLen = auto ? paintedLen : roundLen(P.shots);
    info.mag = auto ? Math.max(1, Math.round((paintedLen - 0.012) / (1.6 * caliber / 1000 * stack))) : P.shots;
    if (auto && (P.magKind === "box" || (P.magKind === "auto" && (P.type === "lmg" || P.type === "minigun")))) { const bwid = (pts[0].hu * 2) * 1000, bh = paintedLen * 1000, bd = Math.max(magDepth, pts[0].hu * 1.7) * 1000, rl = caliber * 6.7; info.mag = Math.max(1, Math.round(bwid * bh * bd / (caliber * caliber * rl * 1.8))); }   /* Kasten: Rauminhalt geteilt durch Patronenraum */
    const drum = P.magKind === "drum" || (P.magKind === "auto" && wantLen > 0.34);
    const top = pts[0];
    if (drum) {   /* Trommel: Scheibe um die Z-Achse, Radius aus Schusszahl, Breite aus Kaliber */
      const nShots = auto ? Math.max(20, info.mag) : P.shots, rad = Math.max(top.hu * 1.0, Math.sqrt(nShots * caliber * caliber * 1.5 / Math.PI) / 1000 * 1.1 + 0.025), depth = Math.max(magDepth * 1.2, 0.03);
      const cy = top.y - rad * 0.9, cxm = top.x, slot = pick(R, [1, 3]), col = tint(slotCol[slot], R, 0.04);
      const ringPts = (r) => ringCirc(r, Math.max(10, q.seg), 0);
      const pathD = [{ x: 0, y: 0, hu: rad, hw: depth / 2, ring: null }];
      const rr = [0.82, 1, 1, 0.82].map((f) => f);   /* Wölbung der Trommel */
      /* um Z gedreht: Sweep entlang Z */
      const dz = [-depth / 2, -depth / 2 * 0.86, depth / 2 * 0.86, depth / 2], fz = [0.8, 1, 1, 0.8], rings = dz.map((z, k) => ringCirc(rad * fz[k], Math.max(10, q.seg), 0).map((u) => [cxm + u[0], cy + u[1], z]));
      for (let k = 0; k < 3; k++) for (let a = 0; a < rings[0].length; a++) { const a2 = (a + 1) % rings[0].length; S[slot].quad(rings[k][a2], rings[k][a], rings[k + 1][a2], rings[k + 1][a], col); }
      rings[0].forEach((p, a) => { const a2 = (a + 1) % rings[0].length; S[slot].tri([cxm, cy, dz[0]], rings[0][a], rings[0][a2], col); S[slot].tri([cxm, cy, dz[3]], rings[3][a2], rings[3][a], col); });
      cyl(S[3], [cxm, cy, dz[3] - 0.0005], [cxm, cy, dz[3] + 0.006], rad * 0.22, rad * 0.18, Math.max(8, q.seg / 2), tint(slotCol[3], R, 0.03));
      info.drum = true; return;
    }
    /* gerades/gebogenes Magazin: Länge anpassen, Biegung aufbringen */
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const L0 = cum[cum.length - 1] || cell;
    if (!auto && Math.abs(wantLen - paintedLen) > 0.002) {
      const f = wantLen / paintedLen;
      if (f < 1) { const keep = []; for (let i = 0; i < pts.length; i++) if (cum[i] <= L0 * f) keep.push(pts[i]); if (keep.length < 2) keep.push(pts[1]); pts = keep; }
      else {
        const e = pts[pts.length - 1], a = pts[Math.max(0, pts.length - 4)], dx = e.x - a.x, dy = e.y - a.y, dl = Math.hypot(dx, dy) || 1, ext = L0 * (f - 1), nst = Math.max(2, Math.round(ext / (cell * q.step * 2)));
        for (let k = 1; k <= nst; k++) pts.push({ x: e.x + dx / dl * ext * k / nst, y: e.y + dy / dl * ext * k / nst, hu: e.hu });
      }
    }
    const boxy = P.magKind === "box" || (P.magKind === "auto" && (P.type === "lmg" || P.type === "minigun")), hwMag = boxy ? Math.max(magDepth / 2, pts[0].hu * 0.85) : magDepth / 2;   /* Munitionskasten: so tief wie breit */
    const bend = P.bend / 100 * 55 * DEG, p0 = pts[0], far = pts[pts.length - 1], sg = far.y < p0.y ? 1 : -1;
    const tot = pts.reduce((s, p, i) => s + (i ? Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0) || 1; let run = 0;
    const path = pts.map((p, i) => {
      if (i) run += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
      const a = sg * bend * Math.pow(run / tot, 1.15) , ca = Math.cos(a), sa = Math.sin(a), dx = p.x - p0.x, dy = p.y - p0.y;
      return { x: p0.x + dx * ca - dy * sa, y: p0.y + dx * sa + dy * ca, hu: p.hu, hw: hwMag, rc: 0 };
    });
    path.forEach((p) => { p.rc = Math.min(p.hu, p.hw) * (0.2 + 0.6 * (1 - edgeN)); });
    const slot = pick(R, [1, 3, 3]), col = tint(slotCol[slot], R, 0.04);
    sweepPath(S[slot], path, { col: col, n: cn, axis: "y" });
    const e = path[path.length - 1], pe = path[Math.max(0, path.length - 2)], ta = Math.atan2(e.y - pe.y, e.x - pe.x);
    /* Bodenplatte */
    const pl = [{ x: e.x, y: e.y, hu: e.hu * 1.08, hw: e.hw * 1.12, rc: Math.min(e.hu, e.hw) * 0.35 }, { x: e.x + Math.cos(ta) * 0.008, y: e.y + Math.sin(ta) * 0.008, hu: e.hu * 1.08, hw: e.hw * 1.12, rc: Math.min(e.hu, e.hw) * 0.35 }];
    sweepPath(S[3], pl, { col: tint(slotCol[3], R, 0.04), n: cn, axis: "y" });
    /* Rillen, Schuss-Fenster */
    if (detAmt > 0.3 && path.length > 3) {
      const nr = Math.round(Math.min(14, 2 + detAmt * 7)); for (let k = 0; k < nr; k++) {
        const p = path[Math.min(path.length - 2, 1 + Math.floor((k + 0.5) / nr * (path.length - 2)))];
        box(S[3], p.x, p.y, p.hw + 0.0005, p.hu * 0.82, 0.0011, 0.0006, DARK, 0, 1); box(S[3], p.x, p.y, -(p.hw + 0.0005), p.hu * 0.82, 0.0011, 0.0006, DARK, 0, 1);
      }
    }
    if (fut && path.length > 3) {   /* Energiezellen-Fenster */
      const a = path[1], z = path[path.length - 2];
      [1, -1].forEach((sd) => sweepPath(S[4], [{ x: a.x, y: a.y, hu: a.hu * 0.34, hw: 0.0006, rc: 0.0003 }, { x: z.x, y: z.y, hu: z.hu * 0.34, hw: 0.0006, rc: 0.0003 }].map((p) => ({ x: p.x, y: p.y, hu: p.hu, hw: p.hw, rc: p.rc })), { col: slotCol[4], n: 1, axis: "y" }));
    }
    if (mi === 0) info.magTop = path[0];
    info.magPath = path;
  });

  /* ===== Schaft / Armlehne (gelb) und Handschutz ===== */
  const handguards = [];
  if (B.stock) {
    const comps = labelComps(M.map((v) => (v === 4 ? 4 : 0)), w, h, 4).comps, bodyC = (bb.x0 + bb.x1) / 2;
    comps.forEach((c) => {
      const b = new Uint8Array(w * h); for (let j = c.y0; j <= c.y1; j++) for (let i = c.x0; i <= c.x1; i++) if (M[j * w + i] === 4) b[j * w + i] = 1;
      const fore = c.cx > bb.x1 - 0.1 * (bb.x1 - bb.x0) || (c.cx > bodyC && c.x0 > bb.x1 - 4), vert = (c.y1 - c.y0) > (c.x1 - c.x0) * 1.2;
      const bd = { x0: c.x0, x1: c.x1 };
      if (vert) {   /* Griffe, Henkel, senkrechte Teile: Sweep entlang Y */
        tracksY(b, Math.max(2, q.step), 5).forEach((tr) => {
          if (tr.length < 2) return; smoothTrack(tr, 5, 1); const o = tr.slice().sort((a, z) => z.t - a.t);
          const path = o.map((p) => ({ x: (p.a0 + p.a1) / 2 * cell, y: Y(p.t), hu: (p.a1 - p.a0) / 2 * cell, hw: hwBody * 0.55, rc: 0 })); path.forEach((p) => { p.rc = Math.min(p.hu, p.hw) * rcFrac; });
          const slot = pick(R, [1, 3]); sweepPath(S[slot], path, { col: tint(slotCol[slot], R, 0.04), n: cn, axis: "y" });
        }); return;
      }
      tracksX(b, q.step, 5).forEach((tr) => {
        if (tr.length < 2) return; smoothTrack(tr, 5, q.step > 2 ? 1 : 2);
        const bw2 = fore ? Math.max(hwBody * 0.9, 0.018) : hwBody * 0.85;
        const path = tr.map((p) => { const t = (p.t - c.x0) / Math.max(1, c.x1 - c.x0); return { x: X(p.t), y: (p.a0 + p.a1) / 2 * cell, hu: (p.a1 - p.a0) / 2 * cell, hw: fore ? bw2 : bw2 * (1 - 0.18 * (1 - t)), rc: 0 }; });
        path.forEach((p) => { p.rc = rcFrac * Math.min(p.hu, p.hw) * (fore ? 0.8 : 1); });
        const slot = pick(R, [1, 1, 0]), col = tint(slotCol[slot], R, 0.05);
        sweepPath(S[slot], path, { fixedT: [1, 0], col: col, n: cn });
        if (fore) handguards.push({ path: path, slot: slot });
        else if (detAmt > 0.5) {   /* Schaftkappe */
          const e = path[0]; box(S[3], e.x - 0.003, e.y, 0, 0.004, e.hu * 1.01, e.hw * 1.01, tint(slotCol[3], R, 0.04), 0.3, 1);
        }
      });
    });
  }

  /* ===== Lauf (rot) ===== */
  let barrelEnd = null, barrelPath = null;
  const barrelSeg = old ? 8 : q.seg;
  if (B.barrel && P.type !== "minigun" && P.type !== "rocket" && P.type !== "taser") {
    const prof = [], bd = bounds(B.barrel);
    for (let i = bd.x0; i <= bd.x1; i++) { const rs = runsCol(B.barrel, w, h, i); if (!rs.length) continue; const a0 = rs[0][0], a1 = rs[rs.length - 1][1]; prof.push({ i: i, y: (a0 + a1) / 2 * cell, r: (a1 - a0) / 2 * cell }); }
    /* Lauf geht durch Handschutz und Körper bis zum Verschluss */
    const lead = handguards.length ? handguards.reduce((a, g) => (g.path[0].x < a ? g.path[0].x : a), 1e9) : null, first = prof[0];
    let medR = prof.slice().sort((a, z) => a.r - z.r)[Math.floor(prof.length / 2)].r;
    const k = P.barrelAuto ? 1 : clamp(P.barrelDia / 2000 / medR, 0.1, 6);
    let pts = prof.map((p) => ({ x: X(p.i), y: p.y, r: Math.max(0.0012, p.r * k) }));
    if (lead != null && lead < pts[0].x - 0.004) { const r0 = pts[0].r; const sx0 = Math.max(bb.x1 * cell - 0.02, lead); pts.unshift({ x: sx0, y: pts[0].y, r: r0 }); }
    /* glätten, Sprünge behalten */
    for (let p = 0; p < 2; p++) { const r = pts.map((a) => a.r); for (let i = 1; i < pts.length - 1; i++) if (Math.abs(r[i] - r[i - 1]) < 0.004 && Math.abs(r[i] - r[i + 1]) < 0.004) pts[i].r = (r[i - 1] + 2 * r[i] + r[i + 1]) / 4; }
    /* dünn ausdünnen */
    const keep = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const a = keep[keep.length - 1], b = pts[i], c = pts[i + 1]; if (Math.abs(b.r - a.r) > 0.0008 || Math.abs(b.y - a.y) > 0.0008 || Math.abs(c.r - b.r) > 0.0008 || b.x - a.x > 0.04 / (q.step > 2 ? 1 : 2)) keep.push(b); } keep.push(pts[pts.length - 1]);
    barrelPath = keep; barrelEnd = keep[keep.length - 1];
    const col = tint(slotCol[3], R, 0.03);
    lathe(S[3], keep, barrelSeg, col);
    /* Mündungsloch */
    const bore = Math.min(barrelEnd.r * 0.7, caliber / 2000);
    const disc = ringCirc(bore, barrelSeg, barrelSeg === 8 ? 22.5 : 0).map((u) => [barrelEnd.x + 0.0004, barrelEnd.y + u[0], u[1]]);
    for (let k2 = 0; k2 < disc.length; k2++) S[3].tri([barrelEnd.x + 0.0004, barrelEnd.y, 0], disc[k2], disc[(k2 + 1) % disc.length], DARK);
    /* Rippen und Kühlschlitze */
    const thin = keep.filter((p) => p.r <= medR * 1.25), thinX0 = thin.length ? thin[0].x : null;
    if (P.ribs > 5 && detAmt > 0.25) {
      const sp = 0.026 - P.ribs / 100 * 0.014;
      for (let x = keep[0].x + 0.02; x < barrelEnd.x - 0.02; x += sp) {
        let a = keep[0]; for (const p of keep) { if (p.x <= x) a = p; else break; }
        if (a.r <= medR * 1.35 && a.r > 0.003) lathe(S[3], [{ x: x, y: a.y, r: a.r * 1.22 }, { x: x + 0.0035, y: a.y, r: a.r * 1.22 }], Math.max(8, barrelSeg), col);
      }
    }
    const big = keep.filter((p) => p.r > medR * 1.7);
    if (big.length > 3 && detAmt > 0.3 && !old) {   /* Lüftungsschlitze am Mantel */
      const xa = big[0].x + 0.012, xb = big[big.length - 1].x - 0.012, ns = Math.max(0, Math.floor((xb - xa) / 0.017));
      for (let s2 = 0; s2 < ns; s2++) {
        const x = xa + s2 * 0.017; let a = big[0]; for (const p of big) { if (p.x <= x) a = p; else break; }
        [-45, 0, 45, 135, 180, 225].forEach((ang) => { const c = Math.cos(ang * DEG), s3 = Math.sin(ang * DEG); box(S[3], x, a.y + a.r * c * 0.985, a.r * s3 * 0.985, 0.005, 0.0016 + Math.abs(s3) * 0.003, 0.0016 + Math.abs(c) * 0.003, DARK, 0, 1); });
      }
    }
    if (old) {   /* Messingringe */
      const bands = Math.floor((barrelEnd.x - keep[0].x) / 0.14);
      for (let b2 = 0; b2 <= bands; b2++) { const x = keep[0].x + 0.02 + b2 * 0.14; if (x > barrelEnd.x - 0.01) break; let a = keep[0]; for (const p of keep) { if (p.x <= x) a = p; else break; } lathe(S[2], [{ x: x, y: a.y, r: a.r * 1.18 }, { x: x + 0.011, y: a.y, r: a.r * 1.18 }], barrelSeg, tint(slotCol[2], R, 0.03)); }
    }
    /* Mündungsgerät */
    const mu = P.muzzle, ex = barrelEnd.x, ey = barrelEnd.y, er = barrelEnd.r;
    if (mu === "flash") { lathe(S[3], [{ x: ex, y: ey, r: er * 1.28 }, { x: ex + 0.055, y: ey, r: er * 1.28 }], Math.max(8, barrelSeg), col); for (let k3 = 0; k3 < 5; k3++) { const a = k3 / 5 * Math.PI * 2; box(S[3], ex + 0.03, ey + Math.cos(a) * er * 1.27, Math.sin(a) * er * 1.27, 0.014, 0.0035, 0.0035, DARK, 0, 1); } barrelEnd = { x: ex + 0.055, y: ey, r: er * 1.28 }; }
    else if (mu === "brake") { lathe(S[3], [{ x: ex, y: ey, r: er * 1.55 }, { x: ex + 0.075, y: ey, r: er * 1.55 }], Math.max(8, barrelSeg), col); for (let k3 = 0; k3 < 3; k3++) { const x = ex + 0.016 + k3 * 0.017; box(S[3], x, ey + er * 1.55, 0, 0.004, 0.003, er * 1.1, DARK, 0, 1); box(S[3], x, ey, er * 1.55, 0.004, er * 1.1, 0.003, DARK, 0, 1); box(S[3], x, ey, -er * 1.55, 0.004, er * 1.1, 0.003, DARK, 0, 1); } barrelEnd = { x: ex + 0.075, y: ey, r: er * 1.55 }; }
    else if (mu === "suppressor") { const L = Math.max(0.12, er * 12); lathe(S[3], [{ x: ex - 0.01, y: ey, r: er * 2.5 }, { x: ex + L, y: ey, r: er * 2.5 }], Math.max(10, barrelSeg), tint(slotCol[3], R, 0.05)); lathe(S[3], [{ x: ex + L, y: ey, r: er * 2.5 }, { x: ex + L + 0.002, y: ey, r: er * 1.0 }], Math.max(10, barrelSeg), DARK); barrelEnd = { x: ex + L, y: ey, r: er * 2.5 }; }
    else if (mu === "funnel") { lathe(S[2], [{ x: ex - 0.01, y: ey, r: er * 1.1 }, { x: ex + 0.045, y: ey, r: er * 2.1 }], Math.max(8, barrelSeg), tint(slotCol[2], R, 0.03)); barrelEnd = { x: ex + 0.045, y: ey, r: er * 2.1 }; }
    info.barrelR = medR;
  }
  /* Minigun: Läufe im Bündel, Halteringe */
  if (B.barrel && P.type === "minigun") {
    const bd = bounds(B.barrel), rs = midRuns(B.barrel, bd), a0 = rs[0][0], a1 = rs[rs.length - 1][1], R0 = (a1 - a0) / 2 * cell, yc = (a0 + a1) / 2 * cell;
    const xs = X(bd.x0) - 0.01, xe = X(bd.x1), nb = clamp(P.barrels, 2, 12), rb = Math.max(0.004, R0 * (nb > 6 ? 0.16 : 0.2) * (caliber < 15 ? 1 : 1)), dist = Math.max(0, R0 - rb * 1.25);
    const col = tint(slotCol[3], R, 0.03);
    for (let k = 0; k < nb; k++) {
      const a = k / nb * Math.PI * 2, py = yc + Math.cos(a) * dist, pz = Math.sin(a) * dist;
      cyl(S[3], [xs, py, pz], [xe, py, pz], rb, rb, Math.max(8, barrelSeg), col); cyl(S[3], [xe, py, pz], [xe + 0.0004, py, pz], rb * 0.55, 0, 8, DARK);
    }
    lathe(S[3], [{ x: xs, y: yc, r: R0 * 0.35 }, { x: xe, y: yc, r: R0 * 0.35 }], Math.max(8, barrelSeg), tint(slotCol[3], R, 0.03));
    const nr = old ? 3 : 4;
    for (let k = 0; k < nr; k++) { const x = xs + 0.012 + (xe - xs - 0.03) * k / (nr - 1); lathe(S[k === 0 ? 3 : pick(R, [3, 3, 0])], [{ x: x, y: yc, r: R0 }, { x: x + 0.012, y: yc, r: R0 }], Math.max(12, barrelSeg), tint(slotCol[3], R, 0.04)); }
    barrelEnd = { x: xe, y: yc, r: R0 }; info.barrelR = rb;
  }
  /* Raketenrohr: Wandstärke, offene Enden, Trichter */
  if (B.barrel && P.type === "rocket") {
    const bd = bounds(B.barrel), rs = midRuns(B.barrel, bd), a0 = rs[0][0], a1 = rs[rs.length - 1][1], R0 = (a1 - a0) / 2 * cell, yc = (a0 + a1) / 2 * cell, xs = X(bd.x0), xe = X(bd.x1) + cell / 2, wall = Math.max(0.004, R0 * 0.07);
    const col = tint(slotCol[3], R, 0.03), sg = Math.max(14, barrelSeg), slot = pick(R, [0, 1, 3]), colT = tint(slotCol[slot], R, 0.04);
    lathe(S[slot], [{ x: xs + 0.05, y: yc, r: R0 }, { x: xe - 0.05, y: yc, r: R0 }], sg, colT, { capA: false, capB: false });
    lathe(S[3], [{ x: xs, y: yc, r: R0 * 1.22 }, { x: xs + 0.05, y: yc, r: R0 }], sg, col, { capA: false, capB: false });
    lathe(S[3], [{ x: xe - 0.05, y: yc, r: R0 }, { x: xe, y: yc, r: R0 * 1.08 }], sg, col, { capA: false, capB: false });
    lathe(S[3], [{ x: xs, y: yc, r: R0 * 1.22 }, { x: xs - 0.003, y: yc, r: R0 * 1.22 - wall }, { x: xs - 0.003, y: yc, r: R0 * 1.22 - wall }].slice(0, 2), sg, col, { capA: false, capB: false });
    /* Innenseite (Normalen nach innen) */
    const inner = (xa, xb2, r) => { const ra = ringCirc(r, sg, 0); for (let k = 0; k < sg; k++) { const k2 = (k + 1) % sg, a = [xa, yc + ra[k][0], ra[k][1]], b = [xa, yc + ra[k2][0], ra[k2][1]], c = [xb2, yc + ra[k][0], ra[k][1]], d = [xb2, yc + ra[k2][0], ra[k2][1]]; S[3].quad(b, a, d, c, [0.02, 0.02, 0.025]); } };
    inner(xe - 0.18, xe, R0 * 0.9); inner(xs, xs + 0.18, R0 * 0.88);
    /* Ringe als Rand */
    [[xs, R0 * 1.22, R0 * 0.88], [xe, R0 * 1.08, R0 * 0.9]].forEach((e, ei) => {
      const ro = ringCirc(e[1], sg, 0), ri = ringCirc(e[2], sg, 0), xx = e[0];
      for (let k = 0; k < sg; k++) { const k2 = (k + 1) % sg; const o1 = [xx, yc + ro[k][0], ro[k][1]], o2 = [xx, yc + ro[k2][0], ro[k2][1]], i1 = [xx, yc + ri[k][0], ri[k][1]], i2 = [xx, yc + ri[k2][0], ri[k2][1]]; if (ei === 1) S[3].quad(o1, o2, i1, i2, col); else S[3].quad(o2, o1, i2, i1, col); }
    });
    const nb = old ? 3 : 2; for (let k = 0; k < nb; k++) { const x = xs + (xe - xs) * (0.3 + 0.4 * k / Math.max(1, nb - 1)); lathe(S[2], [{ x: x, y: yc, r: R0 * 1.03 }, { x: x + 0.012, y: yc, r: R0 * 1.03 }], sg, tint(slotCol[2], R, 0.04)); }
    barrelEnd = { x: xe, y: yc, r: R0 }; info.barrelR = R0;
  }
  /* Taser: zwei Kontakt-Dorne und Lichtbogen */
  if (B.barrel && P.type === "taser") {
    const bd = bounds(B.barrel), rs = midRuns(B.barrel, bd), a0 = rs[0][0], a1 = rs[rs.length - 1][1], R0 = (a1 - a0) / 2 * cell, yc = (a0 + a1) / 2 * cell, xs = X(bd.x0), xe = X(bd.x1) + cell / 2;
    const dz = Math.max(R0 * 0.62, 0.01), pr = Math.max(0.0025, R0 * 0.2), nose = tint(slotCol[1], R, 0.04), sg = Math.max(8, barrelSeg);
    lathe(S[pick(R, [0, 1])], [{ x: xs - 0.004, y: yc, r: R0 }, { x: xe - 0.012, y: yc, r: R0 * 0.94 }], sg, nose);
    [-1, 1].forEach((sd) => { cyl(S[3], [xe - 0.014, yc, sd * dz], [xe + 0.016, yc, sd * dz], pr * 1.4, pr, Math.max(8, sg / 2), tint(slotCol[3], R, 0.03)); cyl(S[3], [xe + 0.016, yc, sd * dz], [xe + 0.026, yc, sd * dz], pr, 0.0006, 8, tint(slotCol[3], R, 0.03)); });
    for (let k = 0; k < 4; k++) { const x = xe + 0.003 + k * 0.006, z = (k % 2 ? 0.5 : -0.5) * dz * 0.6; box(S[4], x, yc + (k % 2 ? 0.0015 : -0.0015), z, 0.0035, 0.0007, dz * (0.5 - k * 0.07), slotCol[4], 0, 1); }
    barrelEnd = { x: xe + 0.026, y: yc, r: pr }; info.barrelR = R0;
  }

  /* ===== Optik (pink) ===== */
  if (B.optic) {
    const comps = labelComps(M.map((v) => (v === 5 ? 5 : 0)), w, h, 5).comps;
    comps.forEach((c) => {
      const L = (c.x1 - c.x0 + 1) * cell, Hh = (c.y1 - c.y0 + 1) * cell, cxm = (X(c.x0) + X(c.x1)) / 2, cym = (Y(c.y0) + Y(c.y1)) / 2;
      let kind = P.optic; if (kind === "auto") kind = L / Hh > 2.1 ? "scope" : L / Hh > 1.2 ? "reddot" : "iron";
      if (kind === "none") return;
      const top = bodyTop(cxm), baseY = c.y0 * cell, rr = Math.min(Hh / 2, 0.07);
      const metalCol = tint(slotCol[3], R, 0.03), bodyCol = tint(slotCol[pick(R, [0, 3])], R, 0.03);
      if (kind === "scope") {
        const r0 = Hh / 2 * 0.62, rb2 = Hh / 2, sg = Math.max(10, q.seg);
        const x0m = X(c.x0), x1m = X(c.x1), ym = cym + Hh * 0.08;
        const prof = [{ x: x0m, y: ym, r: r0 * 1.12 }, { x: x0m + L * 0.1, y: ym, r: r0 * 1.12 }, { x: x0m + L * 0.17, y: ym, r: r0 }, { x: x0m + L * 0.45, y: ym, r: r0 }, { x: x0m + L * 0.55, y: ym, r: r0 * 0.96 }, { x: x1m - L * 0.2, y: ym, r: r0 * 1.05 }, { x: x1m - L * 0.12, y: ym, r: rb2 * 0.92 }, { x: x1m, y: ym, r: rb2 }];
        lathe(S[3], prof, sg, bodyCol);
        const lens = (x, r, sgn) => { const ring = ringCirc(r * 0.9, sg, 0); for (let k = 0; k < sg; k++) { const k2 = (k + 1) % sg; if (sgn > 0) S[4].tri([x, ym, 0], [x, ym + ring[k][0], ring[k][1]], [x, ym + ring[k2][0], ring[k2][1]], slotCol[4]); else S[4].tri([x, ym, 0], [x, ym + ring[k2][0], ring[k2][1]], [x, ym + ring[k][0], ring[k][1]], slotCol[4]); } };
        lens(x1m + 0.0006, rb2, 1); lens(x0m - 0.0006, r0 * 1.12, -1);
        /* Montageringe und Türme */
        [0.3, 0.74].forEach((t) => { const x = x0m + L * t; lathe(S[3], [{ x: x - 0.008, y: ym, r: r0 * 1.2 }, { x: x + 0.008, y: ym, r: r0 * 1.2 }], sg, metalCol); const gap = ym - r0 * 1.2 - (top != null ? top + 0.004 : baseY); if (gap > 0.002) box(S[3], x, ym - r0 * 1.2 - gap / 2, 0, 0.007, gap / 2 + 0.001, 0.009, metalCol, 0.2, 1); });
        if (detAmt > 0.25) { const tx = x0m + L * 0.5; cyl(S[3], [tx, ym + r0 * 0.95, 0], [tx, ym + r0 * 1.0 + 0.012, 0], 0.0075, 0.0075, 10, metalCol); cyl(S[3], [tx - L * 0.1, ym, r0 * 0.95], [tx - L * 0.1, ym, r0 + 0.012], 0.007, 0.007, 10, metalCol); }
        info.scope = true;
      } else if (kind === "reddot" || kind === "holo") {
        const hz = clamp(L * 0.4, 0.014, 0.028), hx = L / 2, hy = Hh / 2, ym = cym;
        const bsy = top != null ? Math.min(c.y0 * cell, top) : c.y0 * cell, bh = Math.max(0.004, (ym - hy * 0.45) - (bsy)), base = tint(slotCol[3], R, 0.03);
        box(S[3], cxm, bsy + 0.003, 0, hx * 0.9, 0.003, hz * 0.7, base, 0.3, 1);
        box(S[3], cxm, ym - hy * 0.55, 0, hx, hy * 0.25, hz, bodyCol, 0.3, cn);
        [1, -1].forEach((sd) => box(S[0], cxm, ym + hy * 0.2, sd * (hz - 0.003), hx, hy * 0.78, 0.003, bodyCol, 0.4, 1));
        box(S[3], cxm, ym + hy * 0.95, 0, hx, 0.003, hz, bodyCol, 0.3, cn);
        box(S[4], cxm + hx * 0.8, ym + hy * 0.25, 0, 0.0007, hy * 0.62, hz * 0.8, slotCol[4], 0, 1);
        if (kind === "reddot" || fut) box(S[4], cxm + hx * 0.8 + 0.0012, ym + hy * 0.28, 0, 0.0004, 0.0016, 0.0016, [1, 0.12, 0.08], 0, 1);
      } else {   /* offene Visierung gemalt */
        box(S[3], cxm, (c.y0 + c.y1) / 2 * cell + cell / 2, 0, L / 2, Hh / 2, Math.min(0.012, hwBody * 0.6), metalCol, 0.25, 1);
      }
    });
  }

  /* ===== automatische Details ===== */
  const bt = B.body ? bounds(B.body) : bb, bxm0 = X(bt.x0), bxm1 = X(bt.x1);
  const mcol = () => tint(slotCol[3], R, 0.03);
  /* Schienen */
  if (P.rails && !old && B.body && detAmt > 0.15) {
    const cols = [], flat = [];
    let top = 0; for (let i = bt.x0; i <= bt.x1; i++) { const t = colTop(B.body, i); if (t != null && t > top) top = t; }
    let xs0 = null, xs1 = null; for (let i = bt.x0; i <= bt.x1; i++) { const t = colTop(B.body, i); if (t != null && t > top - 0.003) { if (xs0 == null) xs0 = i; xs1 = i; } }
    const hg = handguards.length ? handguards.reduce((a, g) => (g.path[g.path.length - 1].x > a ? g.path[g.path.length - 1].x : a), 0) : null, hgTop = handguards.length ? Math.max(...handguards[0].path.map((p) => p.y + p.hu)) : null;
    const xa = X(xs0) - 0.004, xb = hg != null && hgTop != null && hgTop > top - 0.012 ? hg : X(xs1) + 0.004;
    const topAt = (x) => { let t = bodyTop(x); handguards.forEach((g) => g.path.forEach((p) => { if (Math.abs(p.x - x) < 0.004) t = Math.max(t || 0, p.y + p.hu); })); return t; };
    const hw = 0.0105;
    if (q.step >= 4) { box(S[3], (xa + xb) / 2, top + 0.003, 0, (xb - xa) / 2, 0.003, hw, mcol(), 0, 1); }
    else for (let x = xa; x < xb - 0.002; x += 0.01) { const t = topAt(x + 0.004) || top; box(S[3], x + 0.004, t + 0.0026, 0, 0.0042, 0.0026, hw, mcol(), 0, 1); }
    if (q.step < 4) { const t0 = topAt((xa + xb) / 2) || top; box(S[3], (xa + xb) / 2, t0 + 0.0008, 0, (xb - xa) / 2, 0.0008, hw * 0.8, mcol(), 0, 1); }
    info.rail = { x0: xa, x1: xb, top: top };
  }
  /* Abzug und Bügel */
  if (P.trigger && gripFront && B.body) {
    const xf = gripFront.xf, yb = bodyBot(xf + 0.03) != null ? bodyBot(xf + 0.03) : gripFront.yt - 0.01, yb2 = bodyBot(xf) != null ? bodyBot(xf) : yb;
    const gl = clamp(0.058, 0.04, 0.07), dep = Math.min(0.03, Math.max(0.018, (gripFront.yt - gripFront.ybot) * 0.22));
    if (P.guard) {
      const path = [{ x: xf, y: yb2 + 0.002 }, { x: xf + 0.003, y: yb2 - dep * 0.7 }, { x: xf + gl * 0.3, y: yb2 - dep }, { x: xf + gl * 0.75, y: yb2 - dep * 0.9 }, { x: xf + gl, y: yb2 - dep * 0.3 }, { x: xf + gl * 1.02, y: yb2 + 0.002 }].map((p) => Object.assign(p, { hu: 0.0028, hw: 0.0042, rc: 0.002 }));
      sweepPath(S[3], path, { col: mcol(), n: 1, axis: "x" });
    }
    box(S[pick(R, [3, 2])], xf + 0.012, yb2 - dep * 0.45, 0, 0.0028, dep * 0.45, 0.0032, tint(slotCol[3], R, 0.03), 0.4, 1);
    sweepPath(S[3], [{ x: xf + 0.014, y: yb2 - 0.001, hu: 0.0025, hw: 0.0032, rc: 0.0015 }, { x: xf + 0.009, y: yb2 - dep * 0.85, hu: 0.0025, hw: 0.0032, rc: 0.0015 }], { col: mcol(), n: 1, axis: "y" });
  }
  /* Kimme und Korn */
  const useIrons = P.irons && !B.optic && B.body;
  if (useIrons && P.type !== "rocket" || (P.irons && P.type === "rocket" && !B.optic)) {
    const topR = bodyTop(bxm0 + 0.02) || bb.y1 * cell, tr2 = bodyTop(bxm1 - 0.02) || topR;
    box(S[3], bxm0 + 0.018, topR + 0.005, 0, 0.007, 0.005, hwBody * 0.55, mcol(), 0.3, 1); box(S[3], bxm0 + 0.018, topR + 0.012, 0, 0.0035, 0.002, hwBody * 0.55 * 0.9, DARK, 0, 1);
    const fx = barrelEnd ? Math.min(barrelEnd.x - 0.02, (barrelPath ? barrelPath[0].x : bxm1) + (barrelEnd.x - (barrelPath ? barrelPath[0].x : bxm1)) * 0.82) : bxm1 - 0.015;
    const fy = barrelEnd ? barrelEnd.y + (info.barrelR || 0.006) : tr2;
    box(S[3], fx, fy + 0.006, 0, 0.005, 0.006, 0.0022, mcol(), 0.2, 1);
  }
  /* Repetierhebel (Scharfschützengewehr) */
  if (P.bolt && B.body) {
    const x = bxm0 + (bxm1 - bxm0) * 0.55, a = bounds(B.body), yc = (colTop(B.body, Math.round(x / cell)) + colBot(B.body, Math.round(x / cell))) / 2, z = hwBody;
    cyl(S[3], [x, yc, z * 0.9], [x - 0.004, yc - 0.006, z + 0.045], 0.0034, 0.0034, 8, mcol());
    const kn = [x - 0.006, yc - 0.008, z + 0.052], r = 0.0085; cyl(S[3], [x - 0.0045, yc - 0.0065, z + 0.043], [kn[0] - 0.001, kn[1] - 0.002, kn[2] + 0.002], r * 0.75, r, Math.max(8, q.seg / 2), mcol());
    box(S[3], x, yc, z, 0.014, 0.006, 0.001, DARK, 0, 1);
  }
  /* Auswurffenster, Schrauben, Paneel-Linien */
  if (B.body && detAmt > 0.35 && !fut) {
    const ex = bxm0 + (bxm1 - bxm0) * 0.58, a = Math.round(ex / cell), t = colTop(B.body, a), b = colBot(B.body, a);
    if (t != null && b != null && t - b > 0.02 && P.type !== "rocket") { const ww = Math.min(0.03, (bxm1 - bxm0) * 0.2); [1, -1].forEach((sd) => box(S[3], ex, t - (t - b) * 0.38, sd * (hwBody + 0.0004), ww / 2, Math.min(0.009, (t - b) * 0.18), 0.0008, DARK, 0, 1)); }
    const nsc = Math.round(detAmt * 6); for (let k = 0; k < nsc; k++) { const x = bxm0 + (bxm1 - bxm0) * (0.1 + 0.8 * R()), a2 = Math.round(x / cell), t2 = colTop(B.body, a2), b2 = colBot(B.body, a2); if (t2 == null || t2 - b2 < 0.015) continue; const yy = b2 + (t2 - b2) * (0.25 + 0.5 * R()); [1, -1].forEach((sd) => cyl(S[3], [x, yy, sd * (hwBody - 0.001)], [x, yy, sd * (hwBody + 0.0012)], 0.0016, 0.0016, 6, mcol())); }
  }
  if (fut && B.body && detAmt > 0.15) {   /* Leuchtstreifen */
    const gs = 0.35 + 0.65 * clamp(P.glow / 1.5, 0.2, 2);
    for (let k = 0; k < 3; k++) {
      const x = bxm0 + (bxm1 - bxm0) * (0.12 + 0.3 * k + R() * 0.05), a2 = Math.round(x / cell), t2 = colTop(B.body, a2), b2 = colBot(B.body, a2); if (t2 == null) continue;
      const len = (bxm1 - bxm0) * (0.12 + R() * 0.1), yy = b2 + (t2 - b2) * (0.3 + R() * 0.4);
      [1, -1].forEach((sd) => box(S[4], x + len / 2, yy, sd * (hwBody + 0.0004), len / 2, 0.0016 * gs, 0.0006, slotCol[4], 0, 1));
    }
    handguards.forEach((g) => { const a = g.path[1], z = g.path[g.path.length - 2]; [1, -1].forEach((sd) => box(S[4], (a.x + z.x) / 2, a.y, sd * (g.path[1].hw + 0.0004), (z.x - a.x) / 2 * 0.85, 0.0018, 0.0006, slotCol[4], 0, 1)); });
  }
  /* Handschutz: Schlitze */
  handguards.forEach((g) => {
    if (detAmt < 0.3 || old) return;
    const a = g.path[1], z = g.path[g.path.length - 2], hh = (a.hu + z.hu) / 2; if (hh < 0.008) return;
    const ns = Math.floor((z.x - a.x - 0.03) / 0.018);
    for (let k = 0; k < ns; k++) { const x = a.x + 0.015 + k * 0.018; let p = g.path[0]; for (const pp of g.path) { if (pp.x <= x) p = pp; else break; } [1, -1].forEach((sd) => box(S[3], x, p.y, sd * (p.hw + 0.0004), 0.0065, p.hu * 0.28, 0.0007, DARK, 0, 1)); }
  });
  /* Zweibein */
  if (P.bipod !== "none" && barrelPath) {
    const bx = barrelPath[0].x + (barrelEnd.x - barrelPath[0].x) * 0.7, by = barrelPath[0].y - (info.barrelR || 0.008) * 1.1, dep = P.bipod === "open";
    [1, -1].forEach((sd) => {
      const z0 = sd * 0.014, L = 0.15;
      box(S[3], bx, by - 0.004, sd * 0.008, 0.014, 0.004, 0.0045, mcol(), 0.3, 1);
      if (dep) { const ex2 = bx + 0.012, ey2 = by - L * 0.94, ez2 = sd * (0.014 + 0.065); cyl(S[3], [bx, by - 0.006, z0], [ex2, ey2, ez2], 0.0032, 0.0028, 8, mcol()); cyl(S[3], [ex2, ey2, ez2], [ex2 + 0.002, ey2 - 0.007, ez2], 0.0055, 0.0055, 8, tint(slotCol[1], R, 0.03)); }
      else { cyl(S[3], [bx, by - 0.006, z0], [bx + L * 0.9, by - 0.012, z0 + sd * 0.008], 0.0032, 0.0028, 8, mcol()); }
    });
  }
  /* Tragegriff (LMG) */
  if (P.handle && B.body) {
    const xa = bxm0 + (bxm1 - bxm0) * 0.35, xb = bxm0 + (bxm1 - bxm0) * 0.72, tt = Math.max(bodyTop(xa) || 0, bodyTop(xb) || 0), hh = 0.045, r = 0.006;
    [xa, xb].forEach((x) => cyl(S[3], [x, bodyTop(x) - 0.003, 0], [x, tt + hh, 0], r * 1.1, r, 8, mcol()));
    cyl(S[3], [xa, tt + hh, 0], [xb, tt + hh, 0], r * 1.3, r * 1.3, 10, tint(slotCol[1], R, 0.03));
  }
  /* Hahn und Pfanne (alte Epoche) */
  if (old && B.body && (P.type === "pistol" || P.type === "ar" || P.type === "sniper" || P.type === "smg")) {
    const x = bxm0 + (bxm1 - bxm0) * 0.12, t = bodyTop(x) || 0;
    sweepPath(S[3], [{ x: x + 0.004, y: t - 0.002, hu: 0.0045, hw: 0.0038, rc: 0.002 }, { x: x - 0.006, y: t + 0.02, hu: 0.0045, hw: 0.0038, rc: 0.002 }, { x: x - 0.016, y: t + 0.03, hu: 0.0055, hw: 0.0048, rc: 0.002 }], { col: mcol(), n: 1, axis: "y" });
    const px = bxm0 + (bxm1 - bxm0) * 0.3; box(S[2], px, (bodyTop(px) || t) - 0.004, hwBody + 0.004, 0.011, 0.005, 0.004, tint(slotCol[2], R, 0.03), 0.3, 1);
    if (barrelPath) cyl(S[3], [barrelPath[0].x + 0.02, barrelPath[0].y - (info.barrelR || 0.008) * 1.5, 0], [barrelEnd.x - 0.04, barrelPath[0].y - (info.barrelR || 0.008) * 1.5, 0], 0.0028, 0.0028, 8, mcol());   /* Ladestock */
  }
  /* Munitionsgurt (LMG, Minigun) */
  if ((P.type === "lmg" || P.type === "minigun") && info.magTop && B.body) {
    const a = info.magTop, nb2 = Math.round(10 + 10 * clamp(detAmt, 0.2, 1.3)), sc = caliber / 7.62, rl = 0.0135 * sc, rr2 = 0.0038 * sc, start = [a.x, a.y, 0], endp = [a.x - 0.02, a.y + 0.045, hwBody + 0.012];
    for (let k = 0; k <= nb2; k++) {
      const t = k / nb2, x = a.x - 0.02 * t, y = a.y + 0.045 * t - 0.006 * Math.sin(t * Math.PI), z = (hwBody + 0.012) * Math.pow(t, 0.8) * (1) + (1 - t) * 0.0;
      cyl(S[2], [x, y, z - rl], [x, y, z + rl], rr2, rr2, 8, tint(slotCol[2], R, 0.04)); cyl(S[3], [x, y, z + rl], [x, y, z + rl * 1.55], rr2 * 0.96, 0.0008, 8, mcol(), false);
    }
  }
  if (P.type === "pistol" && old && !B.body) { /* nichts */ }

  /* ===== Teile ausgeben, Ursprung, Größe ===== */
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  S.forEach((s) => { for (let i = 0; i < s.P.length; i += 3) for (let a = 0; a < 3; a++) { const v = s.P[i + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; } });
  let ox = (mn[0] + mx[0]) / 2, oy = mn[1], oz = 0;
  if (P.origin === "grip" && gripFront) { ox = (gripFront.x0 + gripFront.xr) / 2; oy = (gripFront.yt + gripFront.ybot) / 2; }
  else if (P.origin === "center") oy = (mn[1] + mx[1]) / 2;
  const k = clamp(P.scale / 100, 0.05, 4), NAMES = ["Hauptfarbe", "Zweitfarbe", "Akzent", "Metall", "Glas/Glühen"];
  S.forEach((s, i) => {
    if (!s.P.length) return;
    for (let a = 0; a < s.P.length; a += 3) { s.P[a] = (s.P[a] - ox) * k; s.P[a + 1] = (s.P[a + 1] - oy) * k; s.P[a + 2] = (s.P[a + 2] - oz) * k; }
    const metal = P["m" + i] > 0.5, mesh = finish(s, q.smooth, wear, metal, seed);
    const part = { name: NAMES[i] + " (" + (i + 1) + ")", mesh: mesh, rough: clamp(P["r" + i], 0.04, 1), metal: clamp(P["m" + i], 0, 1) };
    if (i === 4) { part.emissive = slotCol[4].map((v) => v * clamp(P.glow, 0, 3)); if (P.glass) { part.alpha = 0.55; } }
    out.parts.push(part);
  });
  const len = (mx[0] - mn[0]) * k * 100, hei = (mx[1] - mn[1]) * k * 100, wid = (mx[2] - mn[2]) * k * 100;
  out.meta = { info: Math.round(len) + " × " + Math.round(hei) + " × " + Math.round(wid) + " cm" + (info.mag ? " · " + (info.drum ? "Trommel " : "Magazin ≈ ") + info.mag + " Schuss" : ""), size: [len, hei, wid], helper: false };
  return out;
}
