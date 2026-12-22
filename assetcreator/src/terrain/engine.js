// ===== terrain/engine.js · Rechenkern des Terrain Generators (seit v0.18) =====
// Rauschen (Simplex, fBm, Ridged, Hex), Layer-Typen (Generatoren und Filter), Stapel-Auswertung mit Cache,
// Erosion (Tropfen-Simulation), thermische Erosion, Texturfarben nach Hang und Höhe, Kanten-Angleichung für Nachbar-Kacheln.
// Alle Koordinaten in Metern (Weltkoordinaten), damit Nachbar-Kacheln nahtlos weiterlaufen.
import { L2, rng, hash, clamp, lerp } from "ac/core.js";

/* ---------- Rauschen ---------- */
const GR = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
const NOISE = new Map();
export function freeCaches() { NOISE.clear(); }   /* beim Verlassen (seit v0.19) */
export function simplex(seed) {
  seed = seed | 0; if (NOISE.has(seed)) return NOISE.get(seed);
  const r = rng(hash(seed, 9137)), a = new Uint8Array(256), p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) a[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
  for (let i = 0; i < 512; i++) p[i] = a[i & 255];
  const f = function (x, y) {
    const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2, x0 = x - (i - t), y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1, x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2, ii = i & 255, jj = j & 255;
    let n = 0, t0 = 0.5 - x0 * x0 - y0 * y0, t1 = 0.5 - x1 * x1 - y1 * y1, t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t0 > 0) { const g = GR[p[ii + p[jj]] & 7]; t0 *= t0; n += t0 * t0 * (g[0] * x0 + g[1] * y0); }
    if (t1 > 0) { const g = GR[p[ii + i1 + p[jj + j1]] & 7]; t1 *= t1; n += t1 * t1 * (g[0] * x1 + g[1] * y1); }
    if (t2 > 0) { const g = GR[p[ii + 1 + p[jj + 1]] & 7]; t2 *= t2; n += t2 * t2 * (g[0] * x2 + g[1] * y2); }
    return 70 * n;
  };
  NOISE.set(seed, f); return f;
}
export function fbm(n, x, y, oct, lac, gain) {
  let s = 0, a = 1, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += a * n(x * f + o * 17.3, y * f - o * 31.7); norm += a; a *= gain; f *= lac; }
  return s / norm;
}
/* Ridged Multifractal (Musgrave): scharfe Grate, nach oben feiner */
export function ridged(n, x, y, oct, lac, gain, sharp) {
  let s = 0, a = 1, f = 1, w = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    let v = 1 - Math.abs(n(x * f + o * 13.1, y * f + o * 7.9)); v = Math.pow(v, sharp);
    s += v * a * w; norm += a; w = clamp(v * 1.6, 0, 1); a *= gain; f *= lac;
  }
  return s / norm;
}
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export { sstep };
/* Hexagon-Zelle: Mitte (cx, cy), Abstand zum Rand (0 = Mitte, 1 = Rand) */
function hexCell(x, y, s) {
  const q = (Math.sqrt(3) / 3 * x - y / 3) / s, r = (2 / 3 * y) / s;
  let rx = Math.round(q), ry = Math.round(-q - r), rz = Math.round(r);
  const dx = Math.abs(rx - q), dy = Math.abs(ry + q + r), dz = Math.abs(rz - r);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
  const cx = s * Math.sqrt(3) * (rx + rz / 2), cy = s * 1.5 * rz, px = (x - cx) / s, py = (y - cy) / s;
  const ax = Math.abs(px), ay = Math.abs(py), d = Math.max(ay * 1.1547005, ax + ay * 0.5773503) / 1.0;   /* 1 am Rand (Ecke = Spitze) */
  return { q: rx, r: rz, d: d };
}

/* ---------- Raster ---------- */
/* grid: { nx, nz, ox, oz, dx, dz } – Punkt (i, j) liegt bei x = ox + i*dx, z = oz + j*dz */
export function gridOf(sizeX, sizeZ, nx, nz, tx, tz) {
  return { nx: nx, nz: nz, ox: tx * sizeX, oz: tz * sizeZ, dx: sizeX / (nx - 1), dz: sizeZ / (nz - 1), sx: sizeX, sz: sizeZ };
}
export function resample(src, sw, sh, dw, dh, Ctor) {
  const out = new (Ctor || src.constructor)(dw * dh);
  if (sw === dw && sh === dh) { out.set(src); return out; }
  for (let j = 0; j < dh; j++) {
    const fy = (j / Math.max(1, dh - 1)) * (sh - 1), y0 = Math.min(sh - 2, Math.floor(fy)), ty = fy - y0;
    for (let i = 0; i < dw; i++) {
      const fx = (i / Math.max(1, dw - 1)) * (sw - 1), x0 = Math.min(sw - 2, Math.floor(fx)), tx = fx - x0, k = y0 * sw + x0;
      const a = src[k] + (src[k + 1] - src[k]) * tx, b = src[k + sw] + (src[k + sw + 1] - src[k + sw]) * tx;
      out[j * dw + i] = a + (b - a) * ty;
    }
  }
  return out;
}
export function sampleBil(h, nx, nz, fx, fz) {
  fx = clamp(fx, 0, nx - 1.0001); fz = clamp(fz, 0, nz - 1.0001);
  const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0, k = z0 * nx + x0;
  const a = h[k] + (h[k + 1] - h[k]) * tx, b = h[k + nx] + (h[k + nx + 1] - h[k + nx]) * tx;
  return a + (b - a) * tz;
}
/* Box-Weichzeichner (getrennt, mehrfach ≈ Gauß) */
export function blur(h, nx, nz, r, passes) {
  r = Math.max(1, Math.round(r)); let a = h, b = new Float32Array(h.length);
  for (let p = 0; p < (passes || 2); p++) {
    for (let j = 0; j < nz; j++) {
      const o = j * nx; let s = 0, c = 0;
      for (let i = -r; i <= r; i++) { const ii = clamp(i, 0, nx - 1); s += a[o + ii]; c++; }
      for (let i = 0; i < nx; i++) { b[o + i] = s / c; const ia = clamp(i - r, 0, nx - 1), ib = clamp(i + r + 1, 0, nx - 1); s += a[o + ib] - a[o + ia]; }
    }
    const t = a === h ? new Float32Array(h.length) : a;
    for (let i = 0; i < nx; i++) {
      let s = 0, c = 0;
      for (let j = -r; j <= r; j++) { const jj = clamp(j, 0, nz - 1); s += b[jj * nx + i]; c++; }
      for (let j = 0; j < nz; j++) { t[j * nx + i] = s / c; const ja = clamp(j - r, 0, nz - 1), jb = clamp(j + r + 1, 0, nz - 1); s += b[jb * nx + i] - b[ja * nx + i]; }
    }
    a = t;
  }
  return a;
}

/* ---------- Erosion: Tropfen (nach H. Beyer), Parameter in Metern ---------- */
export function makeEroder(nx, nz, cell, radiusM) {
  const R = Math.max(1, Math.round(radiusM / cell)), offs = [], ws = [];
  let sum = 0;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot(dx, dz); if (d <= R) { const w = 1 - d / (R + 1e-6) + 1e-3; offs.push(dx, dz); ws.push(w); sum += w; } }
  for (let k = 0; k < ws.length; k++) ws[k] /= sum;
  return { R: R, offs: offs, ws: ws, nx: nx, nz: nz, cell: cell };
}
/* opt: { erode, deposit, evap, inertia, capacity, minSlope, steps, gravity }, bounds: [x0,z0,x1,z1] in Zellen, weight(x,z) optional */
export function droplet(h, E, sx, sz, opt, bounds, weight) {
  const nx = E.nx, nz = E.nz, cell = E.cell;
  let x = sx, z = sz, dirX = 0, dirZ = 0, speed = 1, water = 1, sed = 0;
  const b0 = bounds ? bounds[0] : 0, b1 = bounds ? bounds[1] : 0, b2 = bounds ? bounds[2] : nx - 2, b3 = bounds ? bounds[3] : nz - 2;
  for (let s = 0; s < opt.steps; s++) {
    const ix = Math.floor(x), iz = Math.floor(z);
    if (ix < b0 || iz < b1 || ix > b2 || iz > b3) break;
    const fx = x - ix, fz = z - iz, k = iz * nx + ix;
    const h00 = h[k], h10 = h[k + 1], h01 = h[k + nx], h11 = h[k + nx + 1];
    const gx = ((h10 - h00) * (1 - fz) + (h11 - h01) * fz) / cell, gz = ((h01 - h00) * (1 - fx) + (h11 - h10) * fx) / cell;
    const hOld = h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz;
    dirX = dirX * opt.inertia - gx * (1 - opt.inertia); dirZ = dirZ * opt.inertia - gz * (1 - opt.inertia);
    const L = Math.hypot(dirX, dirZ); if (L < 1e-9) break;
    dirX /= L; dirZ /= L; x += dirX; z += dirZ;
    const jx = Math.floor(x), jz = Math.floor(z);
    if (jx < b0 || jz < b1 || jx > b2 || jz > b3) break;
    const ux = x - jx, uz = z - jz, kk = jz * nx + jx;
    const hNew = h[kk] * (1 - ux) * (1 - uz) + h[kk + 1] * ux * (1 - uz) + h[kk + nx] * (1 - ux) * uz + h[kk + nx + 1] * ux * uz;
    const dh = hNew - hOld, wgt = weight ? weight(ix, iz) : 1;
    const cap = Math.max(-dh / cell, opt.minSlope) * speed * water * opt.capacity * cell;
    if (sed > cap || dh > 0) {   /* ablagern */
      const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * opt.deposit, a = amt * wgt;
      sed -= amt;
      h[k] += a * (1 - fx) * (1 - fz); h[k + 1] += a * fx * (1 - fz); h[k + nx] += a * (1 - fx) * fz; h[k + nx + 1] += a * fx * fz;
    } else {   /* abtragen, mit Pinsel-Gewichten */
      const amt = Math.min((cap - sed) * opt.erode, -dh) * wgt, o = E.offs, ws = E.ws;
      for (let q = 0, m = 0; q < ws.length; q++, m += 2) {
        const cx = ix + o[m], cz = iz + o[m + 1]; if (cx < 0 || cz < 0 || cx >= nx || cz >= nz) continue;
        const c = cz * nx + cx, d = Math.min(amt * ws[q], Math.max(0, h[c] - hNew + 1e-4) + amt * ws[q] * 0.25);
        h[c] -= d; sed += d;
      }
    }
    speed = Math.sqrt(Math.max(0, speed * speed + (-dh) * opt.gravity)); water *= 1 - opt.evap;
    if (water < 0.01) break;
  }
  return sed;
}
/* thermische Erosion: Material rutscht ab, wo der Hang steiler als der Schüttwinkel ist */
export function thermal(h, nx, nz, cell, talusDeg, iters, amount, bounds, weight) {
  const T = Math.tan(talusDeg * Math.PI / 180) * cell, x0 = bounds ? Math.max(1, bounds[0]) : 1, z0 = bounds ? Math.max(1, bounds[1]) : 1, x1 = bounds ? Math.min(nx - 2, bounds[2]) : nx - 2, z1 = bounds ? Math.min(nz - 2, bounds[3]) : nz - 2;
  for (let it = 0; it < iters; it++) for (let z = z0 + (it & 1); z <= z1; z += 1) for (let x = x0; x <= x1; x++) {
    const k = z * nx + x, hk = h[k]; let maxD = 0, tot = 0;
    const nb = [k - 1, k + 1, k - nx, k + nx];
    for (let q = 0; q < 4; q++) { const d = hk - h[nb[q]]; if (d > T) { tot += d - T; if (d > maxD) maxD = d; } }
    if (tot <= 0) continue;
    const mv = (maxD - T) * 0.5 * amount * (weight ? weight(x, z) : 1);
    for (let q = 0; q < 4; q++) { const d = hk - h[nb[q]]; if (d > T) { const m = mv * (d - T) / tot; h[nb[q]] += m; h[k] -= m; } }
  }
}
/* volle Erosion eines Feldes (Layer und Generator „Gebirge erosiv“).
   v0.27 mit Pool: das Feld wird in Kacheln geteilt (Seite ≥ 2 × Tropfen-Reichweite). In vier Farben-Durchgängen rechnen alle Kacheln
   einer Farbe gleichzeitig – sie liegen so weit auseinander, dass sich ihre Tropfen nie berühren. Jede Kachel bekommt ihr Stück
   samt Rand, ihre Tropfen starten in der Kachel und laufen höchstens bis in den Rand. Kein Aufsummieren, keine Löcher.
   Die Kachel-Aufteilung hängt nur vom Raster ab: gleicher Seed = gleiches Gelände auf jedem Rechner. */
export function erodeTile(h, rw, rh, cell, o, seed, n, sx0, sz0, sx1, sz1) {
  const E = makeEroder(rw, rh, cell, o.radius), r = rng(seed), b = [0, 0, rw - 2, rh - 2];
  const opt = { erode: o.erode, deposit: o.deposit, evap: o.evap, inertia: o.inertia, capacity: o.capacity, minSlope: 0.01, steps: o.steps, gravity: 4 };
  for (let i = 0; i < n; i++) droplet(h, E, sx0 + r() * (sx1 - sx0), sz0 + r() * (sz1 - sz0), opt, b, null);
  return h;
}
export async function erodeField(h, g, o, tick, pool) {
  const n = Math.round(o.drops * g.nx * g.nz), nx = g.nx, nz = g.nz, cell = (g.dx + g.dz) / 2;
  const M = Math.ceil(o.steps + o.radius / cell + 3), Ts = Math.max(2 * M + 2, Math.ceil(Math.max(nx, nz) / 8)), tx = Math.ceil((nx - 2) / Ts), tz = Math.ceil((nz - 2) / Ts);
  if (pool && n > 20000 && tx * tz >= 8) {
    const PASSES = 4, tiles = []; let done = 0;
    for (let b = 0; b < tz; b++) for (let a = 0; a < tx; a++) { const x0 = 1 + a * Ts, z0 = 1 + b * Ts, x1 = Math.min(nx - 2, x0 + Ts), z1 = Math.min(nz - 2, z0 + Ts); tiles.push({ a: a, b: b, x0: x0, z0: z0, x1: x1, z1: z1, n: Math.round(n * ((x1 - x0) * (z1 - z0)) / ((nx - 3) * (nz - 3)) / PASSES) }); }
    const total = PASSES * tiles.length, seed0 = hash(o.seed | 0, 4242);
    for (let ps = 0; ps < PASSES; ps++) for (let col = 0; col < 4; col++) {
      const list = tiles.filter((T) => (T.a & 1) + 2 * (T.b & 1) === col);
      await Promise.all(list.map((T) => {
        const rx0 = Math.max(0, T.x0 - M), rz0 = Math.max(0, T.z0 - M), rx1 = Math.min(nx - 1, T.x1 + M), rz1 = Math.min(nz - 1, T.z1 + M), rw = rx1 - rx0 + 1, rh = rz1 - rz0 + 1, part = new Float32Array(rw * rh);
        for (let j = 0; j < rh; j++) part.set(h.subarray((rz0 + j) * nx + rx0, (rz0 + j) * nx + rx0 + rw), j * rw);
        return pool.run("erodeTile", [part, rw, rh, cell, o, hash(seed0, ps * 10007 + T.b * 131 + T.a), T.n, T.x0 - rx0, T.z0 - rz0, T.x1 - rx0, T.z1 - rz0], [part.buffer]).then(async (r) => {
          for (let j = 0; j < rh; j++) h.set(r.subarray(j * rw, j * rw + rw), (rz0 + j) * nx + rx0);
          done++; if (tick) await tick(done / total);
        });
      }));
    }
  } else {
    const E = makeEroder(g.nx, g.nz, (g.dx + g.dz) / 2, o.radius), r = rng(hash(o.seed | 0, 4242));
    const opt = { erode: o.erode, deposit: o.deposit, evap: o.evap, inertia: o.inertia, capacity: o.capacity, minSlope: 0.01, steps: o.steps, gravity: 4 };
    for (let i = 0; i < n; i++) {
      droplet(h, E, 1 + r() * (g.nx - 3), 1 + r() * (g.nz - 3), opt, null, null);
      if ((i & 8191) === 8191 && tick) await tick(i / n);
    }
  }
  if (o.talus) thermal(h, g.nx, g.nz, (g.dx + g.dz) / 2, o.talus, 6, 0.6);
  /* Tropfen-Treppchen glätten: nur kleine Ausreißer, Rinnen bleiben */
  const b = blur(h, g.nx, g.nz, 1, 1);
  for (let k = 0; k < h.length; k++) h[k] += (b[k] - h[k]) * 0.35;
}

/* ---------- Layer-Typen ---------- */
const R = (k, l, en, min, max, step, def, u) => ({ k: k, type: "range", l: L2(l, en), min: min, max: max, step: step, def: def, u: u || "" });
const S = (k, l, en, def, opts) => ({ k: k, type: "select", l: L2(l, en), def: def, opts: opts.map((o) => ({ v: o[0], l: L2(o[1], o[2]) })) });
export const BLENDS = [["add", "Addieren", "Add"], ["max", "Maximum (höher gewinnt)", "Maximum"], ["min", "Minimum (tiefer gewinnt)", "Minimum"], ["sub", "Abziehen", "Subtract"], ["replace", "Ersetzen", "Replace"]];
export const LTYPES = [
  { id: "huegel", kind: "gen", l: L2("Hügelland", "Rolling hills"), params: [R("scale", "Größe der Formen", "Feature size", 20, 6000, 10, 700, " m"), R("height", "Höhe", "Height", 0, 2000, 1, 80, " m"), R("oct", "Detail (Oktaven)", "Detail (octaves)", 1, 10, 1, 6), R("rough", "Rauheit", "Roughness", 0.25, 0.75, 0.01, 0.5), R("warp", "Verwirbelung", "Warp", 0, 1, 0.01, 0.3)] },
  { id: "erosiv", kind: "gen", l: L2("Gebirge erosiv", "Eroded mountains"), heavy: true, params: [R("scale", "Größe der Berge", "Mountain size", 100, 8000, 10, 1600, " m"), R("height", "Höhe", "Height", 10, 3000, 5, 300, " m"), R("sharp", "Grat-Schärfe", "Ridge sharpness", 1, 3, 0.05, 1.3), R("oct", "Detail (Oktaven)", "Detail (octaves)", 2, 10, 1, 7), R("erosion", "Erosion", "Erosion", 0, 1, 0.01, 0.6), R("rills", "Rinnen-Feinheit", "Rill fineness", 0, 1, 0.01, 0.6), R("talus", "Schutthalden", "Scree", 0, 1, 0.01, 0.4)] },
  { id: "felsig", kind: "gen", l: L2("Gebirge felsig", "Rocky mountains"), params: [R("scale", "Größe der Berge", "Mountain size", 100, 8000, 10, 1000, " m"), R("height", "Höhe", "Height", 10, 3000, 5, 260, " m"), R("strata", "Gesteinsschichten", "Rock strata", 0, 1, 0.01, 0.55), R("strataH", "Schichthöhe", "Strata height", 1, 120, 0.5, 16, " m"), R("cliff", "Klippen", "Cliffs", 0, 1, 0.01, 0.5), R("oct", "Detail (Oktaven)", "Detail (octaves)", 2, 10, 1, 7)] },
  { id: "duenen", kind: "gen", l: L2("Wüste / Dünen", "Desert / dunes"), params: [R("wave", "Dünen-Abstand", "Dune spacing", 6, 600, 1, 70, " m"), R("height", "Dünen-Höhe", "Dune height", 0, 120, 0.5, 9, " m"), R("dir", "Windrichtung", "Wind direction", 0, 360, 1, 60, "°"), R("asym", "Steile Leeseite", "Steep lee side", 0, 1, 0.01, 0.7), R("chaos", "Unregelmäßigkeit", "Irregularity", 0, 1, 0.01, 0.45), R("ripple", "Sandrippel", "Sand ripples", 0, 1, 0.01, 0.3)] },
  { id: "canyon", kind: "gen", l: L2("Canyon", "Canyon"), params: [R("scale", "Größe", "Size", 100, 8000, 10, 1600, " m"), R("height", "Hochebene", "Plateau height", 0, 2000, 1, 160, " m"), R("depth", "Schlucht-Tiefe", "Gorge depth", 5, 2000, 1, 140, " m"), R("width", "Schlucht-Breite", "Gorge width", 0.02, 0.6, 0.01, 0.22), R("terr", "Stufen in den Wänden", "Wall steps", 0, 16, 1, 5), R("steep", "Steilheit", "Steepness", 0, 1, 0.01, 0.7)] },
  { id: "hexagon", kind: "gen", l: L2("Hexagon (Basaltsäulen)", "Hexagon (basalt columns)"), params: [R("cell", "Säulen-Größe", "Column size", 0.2, 40, 0.05, 1.2, " m"), R("height", "Grundhöhe", "Base height", 0, 500, 0.5, 4, " m"), R("vary", "Höhen-Streuung", "Height variation", 0, 20, 0.05, 0.8, " m"), R("joint", "Fugen-Tiefe", "Joint depth", 0, 2, 0.01, 0.12, " m"), R("ramp", "Großform (Abstufung)", "Large-scale stepping", 0, 200, 0.5, 6, " m"), R("rscale", "Größe der Großform", "Large-scale size", 5, 2000, 1, 60, " m")] },
  { id: "flaeche", kind: "gen", l: L2("Ebene / Grundhöhe", "Flat / base height"), params: [R("height", "Höhe", "Height", -500, 2000, 0.5, 0, " m")] },
  { id: "erosion", kind: "filter", l: L2("Filter: Erosion (Wasser)", "Filter: erosion (water)"), heavy: true, params: [R("amount", "Menge (Tropfen)", "Amount (droplets)", 0.05, 3, 0.05, 0.6), R("erode", "Abtrag", "Erosion", 0.05, 1, 0.01, 0.35), R("deposit", "Ablagerung", "Deposition", 0, 1, 0.01, 0.3), R("radius", "Rinnen-Breite", "Channel width", 0.25, 40, 0.25, 3, " m"), R("steps", "Fließweg", "Flow length", 10, 200, 1, 60), R("talus", "Schutthalden (Winkel)", "Scree (angle)", 0, 60, 1, 38, "°")] },
  { id: "thermisch", kind: "filter", l: L2("Filter: Abrutschen (thermisch)", "Filter: slumping (thermal)"), params: [R("angle", "Schüttwinkel", "Talus angle", 5, 70, 1, 34, "°"), R("iters", "Durchgänge", "Passes", 1, 60, 1, 12)] },
  { id: "terrassen", kind: "filter", l: L2("Filter: Terrassen", "Filter: terraces"), params: [R("step", "Stufenhöhe", "Step height", 0.2, 200, 0.1, 12, " m"), R("sharp", "Kantenschärfe", "Edge sharpness", 0, 1, 0.01, 0.6), R("noise", "Unregelmäßigkeit", "Irregularity", 0, 1, 0.01, 0.3)] },
  { id: "glaetten", kind: "filter", l: L2("Filter: Glätten", "Filter: smooth"), params: [R("radius", "Radius", "Radius", 0.25, 200, 0.25, 6, " m")] },
  { id: "detail", kind: "filter", l: L2("Filter: Detail-Rauschen", "Filter: detail noise"), params: [R("scale", "Größe", "Size", 0.5, 500, 0.5, 18, " m"), R("height", "Stärke", "Strength", 0, 100, 0.1, 2.5, " m"), R("oct", "Oktaven", "Octaves", 1, 8, 1, 4), R("slope", "Nur an Hängen", "Slopes only", 0, 1, 0.01, 0)] },
  { id: "insel", kind: "filter", l: L2("Filter: Rand absenken (Insel)", "Filter: lower edges (island)"), params: [R("width", "Breite des Randes", "Edge width", 0.02, 0.5, 0.01, 0.2), R("depth", "Absenkung", "Lowering", 0, 2000, 1, 60, " m"), S("shape", "Form", "Shape", "rund", [["rund", "Rund", "Round"], ["eckig", "Eckig", "Square"]])] },
  { id: "pinsel", kind: "sculpt", l: L2("Pinsel-Ebene (Sculpt)", "Brush layer (sculpt)"), params: [] }
];
export const ltype = (id) => LTYPES.find((t) => t.id === id);

/* ---------- Generatoren und Filter ---------- */
/* Teil-Raster (Zeilen j0 … j1−1) für die Worker */
export function subGrid(g, j0, j1) { return Object.assign({}, g, { oz: g.oz + j0 * g.dz, nz: j1 - j0 }); }
export async function genRows(L, g) { return genBase(L, g, null); }
async function genField(L, g, tick, pool) {
  let out;
  if (pool && g.nx * g.nz > 40000) {
    out = new Float32Array(g.nx * g.nz); let done = 0;
    await pool.rows(g.nz, "genRows", (a, b) => [L, subGrid(g, a, b)], async (a, b, r) => { out.set(r, a * g.nx); done += b - a; if (tick) await tick(done / g.nz); });
  } else out = await genBase(L, g, tick);
  const P = L.p, T = L.type;
  if (T === "erosiv" && P.erosion > 0) await erodeErosiv(out, L, g, tick, pool);
  return out;
}
async function genBase(L, g, tick) {
  const P = L.p, n = simplex(L.seed), n2 = simplex(L.seed + 101), out = new Float32Array(g.nx * g.nz), T = L.type;
  for (let j = 0; j < g.nz; j++) {
    const z = g.oz + j * g.dz, o = j * g.nx;
    for (let i = 0; i < g.nx; i++) {
      const x = g.ox + i * g.dx; let v = 0;
      if (T === "huegel") {
        const s = 1 / P.scale, wx = P.warp * fbm(n2, x * s * 0.7, z * s * 0.7, 3, 2, 0.5), wz = P.warp * fbm(n2, x * s * 0.7 + 5.2, z * s * 0.7 + 1.3, 3, 2, 0.5);
        v = P.height * (fbm(n, x * s + wx, z * s + wz, P.oct, 2, P.rough) * 0.5 + 0.5);
      } else if (T === "erosiv") {
        const s = 1 / P.scale, wx = 0.5 * fbm(n2, x * s * 0.8, z * s * 0.8, 3, 2, 0.5), wz = 0.5 * fbm(n2, x * s * 0.8 + 7.7, z * s * 0.8 - 3.1, 3, 2, 0.5);
        const base = fbm(n, x * s * 0.35 + 11, z * s * 0.35, 3, 2, 0.5) * 0.5 + 0.5;   /* Massiv: Berge stehen nicht überall gleich hoch */
        v = P.height * Math.pow(ridged(n, x * s + wx, z * s + wz, P.oct, 2.0, 0.48, P.sharp), 1.15) * (0.35 + 0.85 * base);
      } else if (T === "felsig") {
        const s = 1 / P.scale; let r = ridged(n, x * s + 0.4 * n2(x * s * 0.7, z * s * 0.7), z * s, P.oct, 2.1, 0.5, 1.6) * P.height * (0.45 + 0.75 * (fbm(n2, x * s * 0.3 + 5, z * s * 0.3, 2, 2, 0.5) * 0.5 + 0.5));
        if (P.strata > 0) { const sh = P.strataH * (1 + 0.25 * n2(x * s * 3, z * s * 3)), q = r / sh, f = q - Math.floor(q), st = (Math.floor(q) + sstep(0.55 - P.strata * 0.45, 1, f)) * sh; r = lerp(r, st, P.strata); }
        if (P.cliff > 0) { const c = sstep(0.35, 0.65, fbm(n2, x * s * 2 + 9, z * s * 2, 3, 2, 0.5) * 0.5 + 0.5); r += c * P.cliff * P.height * 0.12; }
        v = r;
      } else if (T === "duenen") {
        const a = P.dir * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), u = x * ca + z * sa, w = -x * sa + z * ca, lam = P.wave;
        const war = P.chaos * (fbm(n, u / (lam * 3), w / (lam * 2.2), 4, 2, 0.5) * 2.4), ph = u / lam + war + 0.5 * P.chaos * n2(w / lam, u / (lam * 4));
        const f = ph - Math.floor(ph), as = 0.5 + P.asym * 0.42, prof = f < as ? f / as : (1 - f) / (1 - as);
        const env = clamp(0.25 + 0.95 * (fbm(n2, x / (lam * 3.5), z / (lam * 3.5), 3, 2, 0.5) * 0.5 + 0.5) - P.chaos * 0.25 * Math.abs(n(w / (lam * 0.8) + 3, u / (lam * 2))), 0.05, 1);
        v = P.height * env * Math.pow(sstep(0, 1, prof), 1.15);
        if (P.ripple > 0) v += P.ripple * 0.035 * Math.sin((u + 0.3 * w) / 0.45 + 2 * n2(x * 0.4, z * 0.4)) * (0.6 + 0.4 * prof);
      } else if (T === "canyon") {
        const s = 1 / P.scale, wv = 0.4 * fbm(n2, x * s * 1.3, z * s * 1.3, 4, 2, 0.5), r = Math.abs(fbm(n, x * s + wv, z * s - wv, 5, 2, 0.5));
        let c = 1 - sstep(P.width * 0.35, P.width, r);   /* 1 = Schluchtboden */
        c = Math.pow(c, 1 - P.steep * 0.75);
        if (P.terr > 0) { const q = c * P.terr, fl = Math.floor(q); c = (fl + sstep(0.65, 1, q - fl)) / P.terr; }
        v = P.height - P.depth * c + 2.5 * fbm(n2, x * 0.05, z * 0.05, 3, 2, 0.5);
      } else if (T === "hexagon") {
        const hc = hexCell(x, z, P.cell), hv = ((hash(hash(L.seed, hc.q), hc.r) >>> 0) / 4294967296);
        const big = P.ramp > 0 ? Math.round((fbm(n, x / P.rscale, z / P.rscale, 3, 2, 0.5) * 0.5 + 0.5) * 6) / 6 * P.ramp : 0;
        v = P.height + big + hv * P.vary - P.joint * sstep(0.86, 1.0, hc.d);
      } else if (T === "flaeche") v = P.height;
      out[o + i] = v;
    }
    if ((j & 31) === 31 && tick) await tick(j / g.nz);
  }
  return out;
}
async function erodeErosiv(out, L, g, tick, pool) {
  const P = L.p;
  await erodeField(out, g, { seed: L.seed, drops: 0.08 + P.erosion * 0.32, erode: 0.35 + 0.35 * P.erosion, deposit: 0.25, evap: 0.015, inertia: 0.1, capacity: 8, steps: 60, radius: Math.max((g.dx + g.dz) * 0.9, P.scale * 0.004 * (1.4 - P.rills)), talus: 32 + 12 * (1 - P.talus) }, tick, pool);
}
/* Zeilen-Filter für die Worker: h und Hang nur für die eigenen Zeilen */
export async function filterRows(L, h, g, sl) { return filterField(L, h, g, null, null, sl); }
async function filterField(L, h, g, tick, pool, slIn) {
  const P = L.p, T = L.type, nx = g.nx, nz = g.nz, out = new Float32Array(h), cell = (g.dx + g.dz) / 2;
  if (pool && (T === "detail" || T === "terrassen") && nx * nz > 40000) {
    const sl = T === "detail" && P.slope > 0 ? slopeMap(h, g) : null; let done = 0;
    await pool.rows(nz, "filterRows", (a, b) => [L, h.slice(a * nx, b * nx), subGrid(g, a, b), sl ? sl.slice(a * nx, b * nx) : null], async (a, b, r) => { out.set(r, a * nx); done += b - a; if (tick) await tick(done / nz); });
    return out;
  }
  if (T === "erosion") await erodeField(out, g, { seed: L.seed, drops: P.amount, erode: P.erode, deposit: P.deposit, evap: 0.02, inertia: 0.06, capacity: 5, steps: P.steps, radius: P.radius, talus: P.talus }, tick, pool);
  else if (T === "thermisch") thermal(out, nx, nz, cell, P.angle, P.iters, 1);
  else if (T === "glaetten") return blur(h, nx, nz, P.radius / cell, 3);
  else if (T === "terrassen") {
    const n = simplex(L.seed);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = g.ox + i * g.dx, z = g.oz + j * g.dz, st = P.step * (1 + P.noise * 0.4 * n(x / (P.step * 8), z / (P.step * 8))), q = h[k] / st, f = q - Math.floor(q); out[k] = (Math.floor(q) + sstep(1 - (1 - P.sharp) * 0.95 - 0.04, 1, f)) * st; }
  } else if (T === "detail") {
    const n = simplex(L.seed), sl = P.slope > 0 ? (slIn || slopeMap(h, g)) : null;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = g.ox + i * g.dx, z = g.oz + j * g.dz; let a = P.height * fbm(n, x / P.scale, z / P.scale, P.oct, 2, 0.5); if (sl) a *= lerp(1, sstep(15, 45, sl[k]), P.slope); out[k] += a; }
  } else if (T === "insel") {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const u = i / (nx - 1) * 2 - 1, v = j / (nz - 1) * 2 - 1, d = P.shape === "rund" ? Math.hypot(u, v) / Math.SQRT2 * 1.25 : Math.max(Math.abs(u), Math.abs(v));
      out[j * nx + i] -= P.depth * sstep(1 - P.width * 2, 1, d);
    }
  }
  return out;
}
/* Mischen: Ergebnis r mit dem Feld darunter (inp) nach Modus, Stärke und Maske */
export function combine(L, inp, raw, mask, out, rect, nx) {
  const op = L.opacity, mode = L.blend || "add", kind = ltype(L.type).kind, x0 = rect ? rect[0] : 0, z0 = rect ? rect[1] : 0, x1 = rect ? rect[2] : nx - 1, z1 = rect ? rect[3] : inp.length / nx - 1;
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const k = j * nx + i, a = inp[k]; let w = op * (mask ? mask[k] / 255 : 1); if (L.inv && mask) w = op * (1 - mask[k] / 255);
    let v;
    if (kind === "gen") { const r = raw[k]; v = mode === "add" ? a + r : mode === "max" ? Math.max(a, r) : mode === "min" ? Math.min(a, r) : mode === "sub" ? a - r : r; }
    else if (kind === "sculpt") v = a + raw[k];
    else v = raw[k];
    out[k] = a + (v - a) * w;
  }
}

/* ---------- Stapel auswerten (mit Cache je Layer) ----------
   layers: [{ id, type, on, blend, opacity, seed, p, inv }], ctx: { grid, rasters(id, kind) → Array|null, cache: Map, tick } */
export async function evalStack(layers, ctx) {
  const g = ctx.grid, N = g.nx * g.nz, key0 = g.nx + "x" + g.nz + "@" + g.ox + "," + g.oz + "/" + g.sx + "," + g.sz;
  let h = new Float32Array(N), sig = key0, steps = [];
  const act = layers.filter((L) => L.on);
  for (let li = 0; li < act.length; li++) {
    const L = act[li], T = ltype(L.type); if (!T) continue;
    const rv = ctx.version ? ctx.version(L.id) : "";
    const lsig = JSON.stringify([L.type, L.blend, L.opacity, L.seed, L.p, L.inv]) + rv;
    const rawSig = (T.kind === "gen" ? key0 : sig) + "#" + JSON.stringify([L.type, L.seed, L.p]) + (T.kind === "sculpt" ? rv : "");
    sig = sig + "|" + lsig;
    const c = ctx.cache.get(sig);
    if (c) { steps.push({ L: L, inp: h, raw: c.raw, out: c.out }); h = c.out; continue; }
    if (ctx.label) ctx.label(L);
    let raw = ctx.cache.get("raw:" + rawSig);
    if (!raw) {
      if (T.kind === "gen") raw = await genField(L, g, ctx.tick, ctx.pool);
      else if (T.kind === "filter") raw = await filterField(L, h, g, ctx.tick, ctx.pool);
      else raw = ctx.rasters(L.id, "sculpt") || new Float32Array(N);
      ctx.cache.set("raw:" + rawSig, raw);
    }
    const out = new Float32Array(N), mask = ctx.rasters(L.id, "mask");
    combine(L, h, raw, mask, out, null, g.nx);
    ctx.cache.set(sig, { raw: raw, out: out });
    steps.push({ L: L, inp: h, raw: raw, out: out }); h = out;
  }
  /* Cache klein halten: nur Einträge der aktuellen Kette und ihrer Roh-Felder behalten */
  if (ctx.cache.size > act.length * 3 + 8) {
    const keepOut = new Set(steps.map((s) => s.out)), keepRaw = new Set(steps.map((s) => s.raw));
    ctx.cache.forEach((v, k) => { if (k.indexOf("raw:") === 0 ? !keepRaw.has(v) : !keepOut.has(v.out)) ctx.cache.delete(k); });
  }
  return { h: h, steps: steps };
}

/* ---------- Kanten an Nachbar-Kacheln angleichen ----------
   edges: { n|s|w|e: Float32Array (Länge nx bzw. nz) | null }, band: Breite in Punkten */
export function pinEdges(h, nx, nz, edges, band) {
  const B = Math.max(2, band | 0);
  const put = (k, target, d) => { const w = 1 - sstep(0, 1, d / B); h[k] = h[k] + (target - h[k]) * w; };
  for (let d = B - 1; d >= 0; d--) {
    if (edges.n) for (let i = 0; i < nx; i++) put(d * nx + i, edges.n[i], d);
    if (edges.s) for (let i = 0; i < nx; i++) put((nz - 1 - d) * nx + i, edges.s[i], d);
    if (edges.w) for (let j = 0; j < nz; j++) put(j * nx + d, edges.w[j], d);
    if (edges.e) for (let j = 0; j < nz; j++) put(j * nx + nx - 1 - d, edges.e[j], d);
  }
}
export function edgesOf(h, nx, nz) {
  const n = new Float32Array(nx), s = new Float32Array(nx), w = new Float32Array(nz), e = new Float32Array(nz);
  for (let i = 0; i < nx; i++) { n[i] = h[i]; s[i] = h[(nz - 1) * nx + i]; }
  for (let j = 0; j < nz; j++) { w[j] = h[j * nx]; e[j] = h[j * nx + nx - 1]; }
  return { n: n, s: s, w: w, e: e };
}
export function resample1(a, n) {
  if (a.length === n) return a;
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const f = i / (n - 1) * (a.length - 1), k = Math.min(a.length - 2, Math.floor(f)), t = f - k; o[i] = a[k] + (a[k + 1] - a[k]) * t; }
  return o;
}

/* ---------- Hang (Grad) und Normalen ---------- */
export function slopeMap(h, g, rect) {
  const nx = g.nx, nz = g.nz, out = new Float32Array(nx * nz), x0 = rect ? rect[0] : 0, z0 = rect ? rect[1] : 0, x1 = rect ? rect[2] : nx - 1, z1 = rect ? rect[3] : nz - 1;
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const a = i > 0 ? i - 1 : i, b = i < nx - 1 ? i + 1 : i, c = j > 0 ? j - 1 : j, d = j < nz - 1 ? j + 1 : j;
    const gx = (h[j * nx + b] - h[j * nx + a]) / ((b - a) * g.dx || 1), gz = (h[d * nx + i] - h[c * nx + i]) / ((d - c) * g.dz || 1);
    out[j * nx + i] = Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  }
  return out;
}

/* ---------- Textur-Layer ----------
   { id, name, on, mat, c1, c2, scale, opacity, sMin, sMax, sSoft, hMin, hMax, hSoft, breakup, src: "regel"|"pinsel", inv }
   Gewicht = Deckkraft × Hang-Regel × Höhen-Regel × Aufbrechen × Maske. Ohne gemalte Maske: „regel“ = überall, „pinsel“ = nirgends. */
export const TMATS = [
  ["eigen", "Eigene Farben", "Custom colours", "#8a8a7a", "#6f6f62"], ["gras", "Gras", "Grass", "#5f7a35", "#87973f"], ["erde", "Erde", "Soil", "#6b5641", "#8a7155"],
  ["fels", "Fels", "Rock", "#7c7468", "#a39a8c"], ["sand", "Sand", "Sand", "#cdb48a", "#dcc7a0"], ["schnee", "Schnee", "Snow", "#eef1f4", "#d6dde6"],
  ["kies", "Kies / Geröll", "Gravel / scree", "#8f877b", "#6e675e"], ["moos", "Moos / Wald", "Moss / forest", "#3f5a2a", "#56703a"]
];
const hex = (s) => { const v = parseInt(String(s).slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
export function texWeight(T, hgt, sl, mv, x, z, n) {
  let w = T.opacity;
  if (T.sMin > 0) w *= sstep(T.sMin - T.sSoft, T.sMin + T.sSoft, sl);
  if (T.sMax < 90) w *= 1 - sstep(T.sMax - T.sSoft, T.sMax + T.sSoft, sl);
  if (T.hMin > -9000) w *= sstep(T.hMin - T.hSoft, T.hMin + T.hSoft, hgt);
  if (T.hMax < 9000) w *= 1 - sstep(T.hMax - T.hSoft, T.hMax + T.hSoft, hgt);
  if (T.breakup > 0 && w > 0) w *= clamp(1 + T.breakup * 1.6 * fbm(n, x / (T.scale * 6), z / (T.scale * 6), 3, 2, 0.5) , 0, 1);
  return w * mv;
}
/* Farbe (sRGB 0..1) eines Textur-Layers an einer Stelle: zwei Töne, Rauschen, je Material eigene Struktur */
export function texColor(T, x, z, hgt, n, out) {
  const a = T._c1 || (T._c1 = hex(T.c1)), b = T._c2 || (T._c2 = hex(T.c2)), s = T.scale;
  let t = fbm(n, x / s, z / s, 3, 2, 0.55) * 0.5 + 0.5;
  if (T.mat === "fels") t = clamp(t * 0.6 + 0.4 * (Math.sin(hgt / (s * 0.35) + 2 * n(x / (s * 4), z / (s * 4))) * 0.5 + 0.5), 0, 1);
  else if (T.mat === "gras" || T.mat === "moos") t = clamp(t * 0.8 + 0.25 * (n(x / (s * 0.15), z / (s * 0.15)) * 0.5 + 0.5) - 0.1, 0, 1);
  else if (T.mat === "kies") t = (n(x / (s * 0.08), z / (s * 0.08)) > 0.1 ? 0.85 : 0.2) * 0.7 + t * 0.3;
  else if (T.mat === "sand") t = clamp(t * 0.7 + 0.3 * (Math.sin((x + z * 0.4) / (s * 0.06)) * 0.5 + 0.5), 0, 1);
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
}
export function texClearCache(T) { delete T._c1; delete T._c2; }
/* Farben eines Rasters (Uint8 RGB) aus Höhe, Hang und Textur-Layern; base = Grundfarbe */
export function colorize(h, g, tlayers, masks, base, out, rect, slope) {
  const nx = g.nx, x0 = rect ? rect[0] : 0, z0 = rect ? rect[1] : 0, x1 = rect ? rect[2] : nx - 1, z1 = rect ? rect[3] : g.nz - 1;
  const sl = slope || slopeMap(h, g, rect), act = tlayers.filter((T) => T.on), nz = act.map((T) => simplex(hash(T.seed || 7, 77))), c = [0, 0, 0], bc = hex(base);
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const k = j * nx + i, x = g.ox + i * g.dx, z = g.oz + j * g.dz, hg = h[k];
    let r = bc[0], gg = bc[1], b = bc[2];
    for (let q = 0; q < act.length; q++) {
      const T = act[q], m = masks(T.id);
      let mv = m ? m[k] / 255 : T.src === "pinsel" ? 0 : 1; if (T.inv) mv = 1 - mv;
      if (mv <= 0.002) continue;
      const w = texWeight(T, hg, sl[k], mv, x, z, nz[q]);
      if (w <= 0.002) continue;
      texColor(T, x, z, hg, nz[q], c); r += (c[0] - r) * w; gg += (c[1] - gg) * w; b += (c[2] - b) * w;
    }
    /* leichte Hang-Schattierung als Höhlen-/Kanten-Andeutung */
    out[k * 3] = clamp(r * 255, 0, 255); out[k * 3 + 1] = clamp(gg * 255, 0, 255); out[k * 3 + 2] = clamp(b * 255, 0, 255);
  }
}

/* v0.27: Farben auf allen Kernen – jedes Stück bekommt nur seine Zeilen (Höhe, Hang, Masken) */
export function colorRows(h, g, tlayers, masks, base, slope) { const out = new Uint8Array(g.nx * g.nz * 3); colorize(h, g, tlayers, (id) => masks[id] || null, base, out, null, slope); return out; }
export async function colorizePar(h, g, tlayers, masks, base, out, slope, pool, prog) {
  const nx = g.nx, sl = slope || slopeMap(h, g), act = tlayers.filter((T) => T.on);
  if (!pool || nx * g.nz < 250000) { colorize(h, g, tlayers, masks, base, out, null, sl); return out; }
  const M = {}; act.forEach((T) => { const m = masks(T.id); if (m) M[T.id] = m; });
  const tl = act.map((T) => { const c = Object.assign({}, T); delete c._c1; delete c._c2; return c; }); let done = 0;
  await pool.rows(g.nz, "colorRows", (a, b) => { const mm = {}; for (const id in M) mm[id] = M[id].slice(a * nx, b * nx); return [h.slice(a * nx, b * nx), subGrid(g, a, b), tl, mm, base, sl.slice(a * nx, b * nx)]; },
    (a, b, r) => { out.set(r, a * nx * 3); done += b - a; if (prog) prog(done / g.nz); });
  return out;
}

/* ---------- PNG schreiben (8 bit RGB/Grau oder 16 bit Grau) ---------- */
const CRCT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc(u8, c) { c = c === undefined ? 0xFFFFFFFF : c; for (let i = 0; i < u8.length; i++) c = CRCT[(c ^ u8[i]) & 255] ^ (c >>> 8); return c; }
async function zlib(u8) {
  const cs = new CompressionStream("deflate"), w = cs.writable.getWriter(); w.write(u8); w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
export async function png(w, h, data, channels, bits) {
  const bpp = channels * (bits / 8), row = w * bpp, raw = new Uint8Array((row + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (row + 1)] = 0;
    if (bits === 16) for (let x = 0; x < w * channels; x++) { const v = data[y * w * channels + x]; raw[y * (row + 1) + 1 + x * 2] = v >> 8; raw[y * (row + 1) + 2 + x * 2] = v & 255; }
    else raw.set(data.subarray(y * row, y * row + row), y * (row + 1) + 1);
  }
  const idat = await zlib(raw), chunks = [];
  const chunk = (type, body) => { const b = new Uint8Array(12 + body.length), dv = new DataView(b.buffer); dv.setUint32(0, body.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i); b.set(body, 8); dv.setUint32(8 + body.length, (crc(b.subarray(4, 8 + body.length)) ^ 0xFFFFFFFF) >>> 0); chunks.push(b); };
  const ih = new Uint8Array(13), dv = new DataView(ih.buffer); dv.setUint32(0, w); dv.setUint32(4, h); ih[8] = bits; ih[9] = channels === 3 ? 2 : channels === 4 ? 6 : 0; ih[10] = 0; ih[11] = 0; ih[12] = 0;
  chunk("IHDR", ih); chunk("IDAT", idat); chunk("IEND", new Uint8Array(0));
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])].concat(chunks), { type: "image/png" });
}
