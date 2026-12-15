// ===== terrain/brushes.js · Pinsel des Terrain Generators (seit v0.18) =====
// Geometrie-Pinsel arbeiten zerstörend auf der Pinsel-Ebene (Delta-Raster D über dem Feld B darunter): H = B + D.
// Masken- und Textur-Pinsel malen in Uint8-Raster. Jeder Pinsel hat einen Radierer.
import { clamp, lerp, rng, hash } from "ac/core.js";
import { simplex, fbm, makeEroder, droplet, thermal, blur, sstep } from "ac/terrain/engine.js";

export const GEO_TOOLS = ["heben", "senken", "erosion", "sediment", "noise", "glaetten", "hoehe", "rampe", "wasser", "spur"];

/* Pinsel-Abfall: hart innen (hardness), weich zum Rand */
const fall = (d, r, hard) => (d >= r ? 0 : d <= r * hard ? 1 : 1 - sstep(r * hard, r, d));
function rectOf(g, x, z, r, m) {
  const i0 = clamp(Math.floor((x - r - g.ox) / g.dx) - (m || 0), 0, g.nx - 1), i1 = clamp(Math.ceil((x + r - g.ox) / g.dx) + (m || 0), 0, g.nx - 1);
  const j0 = clamp(Math.floor((z - r - g.oz) / g.dz) - (m || 0), 0, g.nz - 1), j1 = clamp(Math.ceil((z + r - g.oz) / g.dz) + (m || 0), 0, g.nz - 1);
  return [i0, j0, i1, j1];
}
/* Fenster: H = B + D im Rechteck, fn arbeitet darauf, danach D = H − B */
function windowed(B, D, g, R, fn) {
  const w = R[2] - R[0] + 1, h = R[3] - R[1] + 1, H = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (R[1] + j) * g.nx + R[0] + i; H[j * w + i] = B[k] + D[k]; }
  fn(H, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (R[1] + j) * g.nx + R[0] + i; D[k] = H[j * w + i] - B[k]; }
}

/* o: { r, s (0..1), hard, target, seed, detail, scale, … }, gibt das geänderte Rechteck [i0, j0, i1, j1] zurück */
export function geoDab(tool, B, D, g, x, z, o) {
  const r = o.r, s = o.s, cell = (g.dx + g.dz) / 2;
  if (tool === "wasser") return waterDab(B, D, g, x, z, o);
  const margin = tool === "erosion" ? Math.ceil(r * 0.25 / cell) + 3 : tool === "glaetten" || tool === "sediment" ? Math.ceil(r * 0.3 / cell) + 2 : 0;
  const R = rectOf(g, x, z, r, margin);
  const W = (i, j) => fall(Math.hypot(g.ox + i * g.dx - x, g.oz + j * g.dz - z), r, o.hard);
  if (tool === "heben" || tool === "senken" || tool === "radierer") {
    const amt = (tool === "senken" ? -1 : 1) * s * Math.max(0.02, r * 0.035);
    for (let j = R[1]; j <= R[3]; j++) for (let i = R[0]; i <= R[2]; i++) {
      const w = W(i, j); if (w <= 0) continue; const k = j * g.nx + i;
      if (tool === "radierer") D[k] *= 1 - Math.min(1, w * s * 0.35); else D[k] += amt * w;
    }
    return R;
  }
  if (tool === "noise") {
    const n = simplex(o.seed | 0), sc = Math.max(cell * 2, o.scale || r * 0.3), amp = s * Math.max(0.02, r * 0.03);
    for (let j = R[1]; j <= R[3]; j++) for (let i = R[0]; i <= R[2]; i++) {
      const w = W(i, j); if (w <= 0) continue; const xx = g.ox + i * g.dx, zz = g.oz + j * g.dz;
      D[j * g.nx + i] += amp * w * fbm(n, xx / sc, zz / sc, 4, 2, 0.55) * 0.35;
    }
    return R;
  }
  if (tool === "hoehe") {
    for (let j = R[1]; j <= R[3]; j++) for (let i = R[0]; i <= R[2]; i++) {
      const w = W(i, j); if (w <= 0) continue; const k = j * g.nx + i, H = B[k] + D[k];
      D[k] += (o.target - H) * Math.min(1, w * s * 0.35);
    }
    return R;
  }
  if (tool === "glaetten" || tool === "sediment") {
    windowed(B, D, g, R, (H, w, h) => {
      const rk = tool === "glaetten" ? Math.max(1, r * 0.12 / cell) : Math.max(2, r * 0.3 / cell), Hb = blur(H, w, h, rk, 2);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = j * w + i, ww = W(R[0] + i, R[1] + j); if (ww <= 0) continue;
        if (tool === "glaetten") H[k] += (Hb[k] - H[k]) * Math.min(1, ww * s * 0.6);
        else { const fill = Hb[k] - H[k]; if (fill > 0) H[k] += fill * ww * s * 0.35; else H[k] += fill * ww * s * 0.04; }   /* Mulden füllen, Kuppen kaum */
      }
    });
    return R;
  }
  if (tool === "erosion") {
    windowed(B, D, g, R, (H, w, h) => {
      const det = o.detail == null ? 0.6 : o.detail, E = makeEroder(w, h, cell, Math.max(cell, cell * (1 + (1 - det) * 2.5)));
      const rr = rng(hash(o.seed | 0, Math.floor(x * 7.1 + z * 13.3))), area = Math.PI * Math.pow(r / cell, 2), n = Math.min(5000, Math.round(area * s * 0.06) + 20);
      const opt = { erode: 0.25 + 0.35 * s, deposit: 0.2 + 0.3 * (o.depo == null ? 0.4 : o.depo), evap: 0.025, inertia: 0.05, capacity: 4 + 4 * det, minSlope: 0.015, steps: Math.round(30 + Math.min(120, r / cell * 0.5)), gravity: 4 };
      const cx = (x - g.ox) / g.dx - R[0], cz = (z - g.oz) / g.dz - R[1], rc = r / cell;
      const wf = (ix, iz) => fall(Math.hypot(ix - cx, iz - cz) * cell, r, o.hard);
      for (let q = 0; q < n; q++) { const a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * rc; droplet(H, E, clamp(cx + Math.cos(a) * d, 1, w - 3), clamp(cz + Math.sin(a) * d, 1, h - 3), opt, [1, 1, w - 3, h - 3], wf); }
      thermal(H, w, h, cell, 42 - 10 * det, 2, 0.5 * s, null, wf);
    });
    return R;
  }
  return null;
}
/* Wasserfluss: Tropfen starten im Pinsel und fließen über das ganze Gelände bergab, graben Rinnen, lagern unten ab */
function waterDab(B, D, g, x, z, o) {
  const cell = (g.dx + g.dz) / 2, R = [0, 0, g.nx - 1, g.nz - 1], rr = rng(hash(o.seed | 0, Math.floor(x * 3.7 + z * 5.3)));
  const H = new Float32Array(g.nx * g.nz); for (let k = 0; k < H.length; k++) H[k] = B[k] + D[k];
  const E = makeEroder(g.nx, g.nz, cell, Math.max(cell, o.r * 0.12));
  const n = Math.round(8 + o.s * 50), opt = { erode: 0.3 + 0.4 * o.s, deposit: 0.35, evap: 0.004, inertia: 0.25, capacity: 10, minSlope: 0.004, steps: Math.min(4000, Math.round((g.nx + g.nz) * 1.5)), gravity: 6 };
  const bb = [g.nx, g.nz, 0, 0], track = (ix, iz) => { if (ix < bb[0]) bb[0] = ix; if (iz < bb[1]) bb[1] = iz; if (ix > bb[2]) bb[2] = ix; if (iz > bb[3]) bb[3] = iz; return 1; };
  for (let q = 0; q < n; q++) { const a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * o.r; droplet(H, E, clamp((x + Math.cos(a) * d - g.ox) / g.dx, 1, g.nx - 3), clamp((z + Math.sin(a) * d - g.oz) / g.dz, 1, g.nz - 3), opt, null, track); }
  const m = E.R + 2, r2 = [clamp(bb[0] - m, 0, g.nx - 1), clamp(bb[1] - m, 0, g.nz - 1), clamp(bb[2] + m, 0, g.nx - 1), clamp(bb[3] + m, 0, g.nz - 1)];
  if (r2[2] < r2[0]) return null;
  for (let j = r2[1]; j <= r2[3]; j++) for (let i = r2[0]; i <= r2[2]; i++) { const k = j * g.nx + i; D[k] = H[k] - B[k]; }
  return r2;
}

/* Rampe: gerade Bahn von A nach B, Höhe linear von hA nach hB */
export function rampApply(B, D, g, A, Bp, o) {
  const r = o.r, x0 = Math.min(A.x, Bp.x), x1 = Math.max(A.x, Bp.x), z0 = Math.min(A.z, Bp.z), z1 = Math.max(A.z, Bp.z);
  const R = [clamp(Math.floor((x0 - r - g.ox) / g.dx), 0, g.nx - 1), clamp(Math.floor((z0 - r - g.oz) / g.dz), 0, g.nz - 1), clamp(Math.ceil((x1 + r - g.ox) / g.dx), 0, g.nx - 1), clamp(Math.ceil((z1 + r - g.oz) / g.dz), 0, g.nz - 1)];
  const vx = Bp.x - A.x, vz = Bp.z - A.z, L2 = vx * vx + vz * vz || 1e-9;
  for (let j = R[1]; j <= R[3]; j++) for (let i = R[0]; i <= R[2]; i++) {
    const px = g.ox + i * g.dx - A.x, pz = g.oz + j * g.dz - A.z, t = clamp((px * vx + pz * vz) / L2, 0, 1), d = Math.hypot(px - vx * t, pz - vz * t);
    const w = fall(d, r, o.hard) * o.s; if (w <= 0) continue;
    const k = j * g.nx + i, H = B[k] + D[k], T = A.h + (Bp.h - A.h) * t;
    D[k] += (T - H) * w;
  }
  return R;
}

/* Reifenspuren entlang einer gezeichneten Route (geglättet): zwei Rillen je Fahrzeug, Wülste daneben, Weg leicht geebnet */
export function wheelApply(B, D, g, pts, o) {
  if (pts.length < 2) return null;
  let P = pts.map((p) => [p.x, p.z]);
  for (let it = 0; it < 3; it++) {   /* Chaikin: weiche Kurven */
    const Q = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } Q.push(P[P.length - 1]); P = Q;
  }
  /* gleichmäßig neu abtasten */
  const step = Math.max(Math.min(g.dx, g.dz) * 0.7, 0.05), S = [P[0]];
  for (let i = 1; i < P.length; i++) { const a = S[S.length - 1], b = P[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < step) continue; const n = Math.floor(d / step); for (let k = 1; k <= n; k++) S.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  if (S.length < 2) return null;
  const track = o.track, tire = o.tire, half = track / 2 + tire * 1.5 + 0.3, corr = Math.max(half, o.flatW || 0);
  /* Mittellinien-Höhe (geglättet entlang des Weges) */
  const hc = S.map((q) => { const fi = clamp((q[0] - g.ox) / g.dx, 0, g.nx - 1.001), fj = clamp((q[1] - g.oz) / g.dz, 0, g.nz - 1.001), i = Math.floor(fi), j = Math.floor(fj), k = j * g.nx + i; return B[k] + D[k]; });
  const hs = new Float32Array(hc.length), win = Math.max(1, Math.round(2.5 / step));
  for (let i = 0; i < hc.length; i++) { let s = 0, c = 0; for (let q = -win; q <= win; q++) { const ii = clamp(i + q, 0, hc.length - 1); s += hc[ii]; c++; } hs[i] = s / c; }
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; S.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); });
  const R = [clamp(Math.floor((x0 - corr - g.ox) / g.dx), 0, g.nx - 1), clamp(Math.floor((z0 - corr - g.oz) / g.dz), 0, g.nz - 1), clamp(Math.ceil((x1 + corr - g.ox) / g.dx), 0, g.nx - 1), clamp(Math.ceil((z1 + corr - g.oz) / g.dz), 0, g.nz - 1)];
  const w = R[2] - R[0] + 1, h = R[3] - R[1] + 1, best = new Float32Array(w * h).fill(1e9), lat = new Float32Array(w * h), idx = new Int32Array(w * h);
  for (let s = 0; s < S.length - 1; s++) {
    const a = S[s], b = S[s + 1], vx = b[0] - a[0], vz = b[1] - a[1], L = Math.hypot(vx, vz) || 1e-9, nxv = -vz / L, nzv = vx / L;
    const i0 = clamp(Math.floor((Math.min(a[0], b[0]) - corr - g.ox) / g.dx), R[0], R[2]), i1 = clamp(Math.ceil((Math.max(a[0], b[0]) + corr - g.ox) / g.dx), R[0], R[2]);
    const j0 = clamp(Math.floor((Math.min(a[1], b[1]) - corr - g.oz) / g.dz), R[1], R[3]), j1 = clamp(Math.ceil((Math.max(a[1], b[1]) + corr - g.oz) / g.dz), R[1], R[3]);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = g.ox + i * g.dx - a[0], pz = g.oz + j * g.dz - a[1], t = clamp((px * vx + pz * vz) / (L * L), 0, 1), dx = px - vx * t, dz = pz - vz * t, d = Math.hypot(dx, dz), k = (j - R[1]) * w + (i - R[0]);
      if (d < best[k]) { best[k] = d; lat[k] = dx * nxv + dz * nzv; idx[k] = t < 0.5 ? s : s + 1; }
    }
  }
  const bump = (t) => (t >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * t)), n = simplex((o.seed | 0) + 5), passes = Math.max(1, Math.round(o.passes || 1));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, d = best[k]; if (d > corr) continue;
    const gi = (R[1] + j) * g.nx + R[0] + i, H = B[gi] + D[gi], xx = g.ox + (R[0] + i) * g.dx, zz = g.oz + (R[1] + j) * g.dz;
    let Hn = H;
    if (o.flat > 0) { const fw = o.flatW || track + tire * 2, wf = (1 - sstep(fw * 0.5, fw * 0.5 + 1.2, d)) * o.flat; Hn = lerp(Hn, hs[idx[k]], wf); }
    let cut = 0;
    for (let ps = 0; ps < passes; ps++) {
      const jit = ps === 0 ? 0 : (n(ps * 3.1, xx * 0.02 + zz * 0.02) * 0.5) * tire * 1.6, dep = o.depth * (ps === 0 ? 1 : 0.55);
      [-1, 1].forEach((sd) => {
        const off = sd * track / 2 + jit, q = Math.abs(lat[k] - off) / (tire / 2), vary = 1 + 0.25 * n(xx * 0.7 + sd * 9, zz * 0.7);
        cut -= dep * vary * bump(q * 0.9);
        const qb = (Math.abs(lat[k] - off) - tire * 0.55) / (tire * 0.7);
        if (qb > -0.2 && qb < 1) cut += dep * o.berm * 0.6 * bump(Math.abs(qb - 0.35) / 0.65);
      });
    }
    D[gi] = Hn + cut - B[gi];
  }
  return R;
}

/* Masken- und Textur-Pinsel (Uint8): add > 0 malen, < 0 radieren; slope: { min, max, soft, map } optional */
export function paintDab(M, g, x, z, o, add, slope) {
  const R = rectOf(g, x, z, o.r, 0), rate = 255 * o.s * 0.5;
  for (let j = R[1]; j <= R[3]; j++) for (let i = R[0]; i <= R[2]; i++) {
    let w = fall(Math.hypot(g.ox + i * g.dx - x, g.oz + j * g.dz - z), o.r, o.hard); if (w <= 0) continue;
    const k = j * g.nx + i;
    if (slope && add > 0) { const sl = slope.map[k]; w *= sstep(slope.min - slope.soft, slope.min + slope.soft, sl) * (1 - sstep(slope.max - slope.soft, slope.max + slope.soft, sl)); if (w <= 0) continue; }
    M[k] = clamp(M[k] + add * rate * w, 0, 255);
  }
  return R;
}
