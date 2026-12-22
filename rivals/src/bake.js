// ===== bake.js · Licht backen: Raytracing in Lightmaps, Volumen-Licht =====
// Ablauf (alles im Browser, auf allen Prozessorkernen über Web Worker):
//  1. Geometrie sammeln: Formen (je Fläche eine Lightmap-Karte, gepackt in einen Atlas) und Gelände (ein Texel je Rasterpunkt, 0,5 m).
//     Für die Strahlen: alle Dreiecke in einer BVH (Gelände in 1-m-Auflösung), Bodenplatte rechnerisch.
//  2. Direktes Licht je Texel: Lampen (Glühbirne mit weichen Schatten über die Birnengröße, Scheinwerfer mit Kegel, Fläche als Gitter von Punkten)
//     und Sonne, jeweils mit Schattenstrahlen; dazu eine grobe Himmels-Schätzung.
//  3. Sammeln: je Texel viele Strahlen in die Halbkugel (cos-gewichtet). Trifft ein Strahl eine Fläche, zählt deren Licht × Farbe (Farbbluten),
//     fliegt er ins Freie, zählt der Himmel (= Verdeckung/AO). Bei 2 Abprallern das Ganze zweimal.
//  4. Gespeichert wird: Lampenlicht + Himmel + Abprall (die direkte Sonne bleibt Echtzeit, damit Spieler Schatten werfen).
//     Ränder füllen, leicht entrauschen, als PNG (sRGB, mit Skalierung k) in der Map.
//  5. Volumen: je Volumen ein 3D-Raster: Streulicht der Lampen (mit Schatten) und ob die Sonne den Punkt sieht → Lichtkegel, God Rays.
import * as THREE from "three";
import { clamp, DEG } from "riv/core.js";
import { b64 } from "riv/terrain.js";
import { LAYER_ALBEDO } from "riv/textures.js";
import { volSig } from "riv/volumes.js";

export const BAKE_Q = {
  prev: { de: "Vorschau", en: "Preview", D: 2, rays: 24, ls: 3, ss: 2, bounces: 1, vc: 0.7, ide: "Schnell zum Ausprobieren: 2 Texel/m, 24 Strahlen, 1 Abprall.", ien: "Fast for trying things: 2 texels/m, 24 rays, 1 bounce." },
  mid: { de: "Mittel", en: "Medium", D: 4, rays: 64, ls: 6, ss: 4, bounces: 1, vc: 0.5, ide: "Gut fürs Spiel: 4 Texel/m, 64 Strahlen, 1 Abprall.", ien: "Good for play: 4 texels/m, 64 rays, 1 bounce." },
  high: { de: "Hoch", en: "High", D: 6, rays: 160, ls: 12, ss: 6, bounces: 2, vc: 0.35, ide: "Endfassung: 6 Texel/m, 160 Strahlen, 2 Abpraller (dauert deutlich länger).", ien: "Final: 6 texels/m, 160 rays, 2 bounces (takes much longer)." }
};
// Fingerabdruck von Licht, Himmel und Volumen (geändert → neu backen)
export function lightSig(m) { return JSON.stringify([m.sky, (m.lights || []).map((l) => [l.type, l.p, l.r, l.c, l.i, l.range, l.size, l.angle, l.pen, l.w, l.hgt]), (m.vols || []).map(volSig), (m.terrain || {}).h ? (m.terrain.h.length + ":" + m.terrain.w.length) : 0]); }

// ---------- BVH (Mitte-Teilung entlang der längsten Achse, 4 Dreiecke je Blatt) ----------
function buildBVH(tv, nt) {
  const idx = new Int32Array(nt); for (let i = 0; i < nt; i++) idx[i] = i;
  const cen = new Float32Array(nt * 3), lo = new Float32Array(nt * 3), hi = new Float32Array(nt * 3);
  for (let i = 0; i < nt; i++) for (let a = 0; a < 3; a++) {
    const v0 = tv[i * 9 + a], v1 = tv[i * 9 + 3 + a], v2 = tv[i * 9 + 6 + a];
    lo[i * 3 + a] = Math.min(v0, v1, v2); hi[i * 3 + a] = Math.max(v0, v1, v2); cen[i * 3 + a] = (v0 + v1 + v2) / 3;
  }
  const maxN = Math.max(1, 2 * Math.ceil(nt / 2) + 1), nb = new Float32Array(maxN * 6 * 2), nn = new Int32Array(maxN * 2 * 2); let n = 0;
  const stack = [[0, nt, n++]];
  while (stack.length) {
    const [s, e, node] = stack.pop();
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    for (let k = s; k < e; k++) { const t = idx[k] * 3; x0 = Math.min(x0, lo[t]); y0 = Math.min(y0, lo[t + 1]); z0 = Math.min(z0, lo[t + 2]); x1 = Math.max(x1, hi[t]); y1 = Math.max(y1, hi[t + 1]); z1 = Math.max(z1, hi[t + 2]);
      cx0 = Math.min(cx0, cen[t]); cy0 = Math.min(cy0, cen[t + 1]); cz0 = Math.min(cz0, cen[t + 2]); cx1 = Math.max(cx1, cen[t]); cy1 = Math.max(cy1, cen[t + 1]); cz1 = Math.max(cz1, cen[t + 2]); }
    nb.set([x0, y0, z0, x1, y1, z1], node * 6);
    if (e - s <= 4) { nn[node * 2] = -s - 1; nn[node * 2 + 1] = e - s; continue; }
    const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0, ax = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2, mid = [(cx0 + cx1) / 2, (cy0 + cy1) / 2, (cz0 + cz1) / 2][ax];
    let i = s, j = e - 1;
    while (i <= j) { if (cen[idx[i] * 3 + ax] < mid) i++; else { const tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp; j--; } }
    let m = i; if (m === s || m === e) m = (s + e) >> 1;
    const L = n++, R = n++; nn[node * 2] = L; nn[node * 2 + 1] = R;
    stack.push([s, m, L], [m, e, R]);
  }
  return { nb: nb.slice(0, n * 6), nn: nn.slice(0, n * 2), idx: idx };
}

// ---------- Worker (als Text, läuft in mehreren Kopien) ----------
const WORKER = `
let S = null;
const EPS = 1e-6;
function rng(seed){ let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
// Strahl gegen Szene: nächster Treffer (any = früh aufhören). Gibt t und Dreieck (oder -2 = Boden, -1 = nichts).
const HIT = { t: 0, tri: -1, u: 0, v: 0 };
const ST = new Int32Array(128);
function trace(ox, oy, oz, dx, dy, dz, tmax, any) {
  const nb = S.nb, nn = S.nn, idx = S.idx, tv = S.tv; let best = tmax, bt = -1, bu = 0, bv = 0;
  const ix = 1 / (Math.abs(dx) > EPS ? dx : EPS), iy = 1 / (Math.abs(dy) > EPS ? dy : EPS), iz = 1 / (Math.abs(dz) > EPS ? dz : EPS);
  let sp = 0; ST[sp++] = 0;
  while (sp) {
    const node = ST[--sp], b = node * 6;
    let t0 = (nb[b] - ox) * ix, t1 = (nb[b + 3] - ox) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    let u0 = (nb[b + 1] - oy) * iy, u1 = (nb[b + 4] - oy) * iy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; }
    if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
    let w0 = (nb[b + 2] - oz) * iz, w1 = (nb[b + 5] - oz) * iz; if (w0 > w1) { const q = w0; w0 = w1; w1 = q; }
    if (w0 > t0) t0 = w0; if (w1 < t1) t1 = w1;
    if (t1 < Math.max(t0, 0) || t0 > best) continue;
    const a = nn[node * 2], c = nn[node * 2 + 1];
    if (a < 0) {
      const s = -a - 1;
      for (let k = s; k < s + c; k++) {
        const tr = idx[k], o = tr * 9;
        const e1x = tv[o + 3] - tv[o], e1y = tv[o + 4] - tv[o + 1], e1z = tv[o + 5] - tv[o + 2], e2x = tv[o + 6] - tv[o], e2y = tv[o + 7] - tv[o + 1], e2z = tv[o + 8] - tv[o + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-9 && det < 1e-9) continue;
        const id = 1 / det, sx = ox - tv[o], sy = oy - tv[o + 1], sz = oz - tv[o + 2], u = (sx * px + sy * py + sz * pz) * id; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * id; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * id;
        if (t > 1e-4 && t < best) { best = t; bt = tr; bu = u; bv = v; if (any) { HIT.t = t; HIT.tri = tr; return true; } }
      }
    } else { if (sp < 126) { ST[sp++] = a; ST[sp++] = c; } }
  }
  // Bodenplatte (y = 0): überall ohne Gelände, sonst außerhalb des Geländequadrats
  if (dy < -EPS) { const t = -oy / dy; if (t > 1e-4 && t < best) { const x = ox + dx * t, z = oz + dz * t; if (!S.terr || Math.abs(x) > S.half || Math.abs(z) > S.half) { best = t; bt = -2; } } }
  HIT.t = best; HIT.tri = bt; HIT.u = bu; HIT.v = bv;
  return bt !== -1;
}
function falloff(d, R) { let f = 1 / Math.max(d * d, 0.01); if (R > 0) { const k = Math.min(1, Math.max(0, 1 - Math.pow(d / R, 4))); f *= k * k; } return f; }
function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
// Licht aller Lampen an Punkt p mit Normale n (n = null: Volumen, ohne Kosinus, 1/(4π))
function lamps(px, py, pz, nx, ny, nz, R, out, ns) {
  out[0] = out[1] = out[2] = 0;
  for (const L of S.lights) {
    let dx = L.p[0] - px, dy = L.p[1] - py, dz = L.p[2] - pz, d = Math.hypot(dx, dy, dz); if (L.range > 0 && d > L.range) continue;
    if (L.type === "area") {
      // Gitter auf der Fläche, zufällig verschoben
      const n = Math.max(2, Math.round(Math.sqrt(ns * 2))); let acc = 0;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const ua = ((a + R()) / n - 0.5) * L.w, vb = ((b + R()) / n - 0.5) * L.h;
        const qx = L.p[0] + L.ux * ua + L.vx * vb, qy = L.p[1] + L.uy * ua + L.vy * vb, qz = L.p[2] + L.uz * ua + L.vz * vb;
        let lx = qx - px, ly = qy - py, lz = qz - pz; const dd = Math.hypot(lx, ly, lz); if (dd < 1e-4) continue; lx /= dd; ly /= dd; lz /= dd;
        const cs = -(lx * L.dx + ly * L.dy + lz * L.dz); if (cs <= 0) continue;
        const cr = nx == null ? 1 : lx * nx + ly * ny + lz * nz; if (cr <= 0) continue;
        if (trace(px + lx * 0.01, py + ly * 0.01, pz + lz * 0.01, lx, ly, lz, dd - 0.02, true)) continue;
        acc += cs * cr * falloff(dd, L.range);
      }
      const k = L.I * acc / (n * n) * (nx == null ? 1 / 12.566 : 1);
      out[0] += L.c[0] * k; out[1] += L.c[1] * k; out[2] += L.c[2] * k;
      continue;
    }
    if (d < 1e-4) continue;
    let lx = dx / d, ly = dy / d, lz = dz / d;
    const cr = nx == null ? 1 : lx * nx + ly * ny + lz * nz; if (cr <= 0 && nx != null) continue;
    let spot = 1;
    if (L.type === "spot") { const ca = -(lx * L.dx + ly * L.dy + lz * L.dz); spot = smooth(L.cc, L.pc, ca); if (spot <= 0) continue; }
    // Schatten: Punkte in der Birne (weich), sonst ein Strahl
    let vis = 0; const m = L.size > 0.02 ? ns : 1;
    for (let s = 0; s < m; s++) {
      let tx = L.p[0], ty = L.p[1], tz = L.p[2];
      if (m > 1) { let a, b, c, q; do { a = R() * 2 - 1; b = R() * 2 - 1; c = R() * 2 - 1; q = a * a + b * b + c * c; } while (q > 1 || q < 1e-6); tx += a * L.size; ty += b * L.size; tz += c * L.size; }
      let sx = tx - px, sy = ty - py, sz = tz - pz; const sd = Math.hypot(sx, sy, sz); sx /= sd; sy /= sd; sz /= sd;
      if (!trace(px + sx * 0.01, py + sy * 0.01, pz + sz * 0.01, sx, sy, sz, sd - 0.03 - L.size * 0.5, true)) vis++;
    }
    if (!vis) continue;
    const k = L.I * (vis / m) * spot * falloff(d, L.range) * (nx == null ? 1 / 12.566 : Math.max(0, cr));
    out[0] += L.c[0] * k; out[1] += L.c[1] * k; out[2] += L.c[2] * k;
  }
}
function sunVis(px, py, pz, R, ns) {
  let v = 0; const s = S.sun;
  for (let i = 0; i < ns; i++) {
    let dx = s.d[0] + (R() - 0.5) * 0.02, dy = s.d[1] + (R() - 0.5) * 0.02, dz = s.d[2] + (R() - 0.5) * 0.02; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    if (!trace(px + dx * 0.01, py + dy * 0.01, pz + dz * 0.01, dx, dy, dz, 400, true)) v++;
  }
  return v / ns;
}
function sky(dy, out) { const k = Math.min(1, Math.max(0, (dy + 0.2) / 0.8)), w = k * k * (3 - 2 * k), g = S.skyG, c = S.skyC; out[0] = g[0] + (c[0] - g[0]) * w; out[1] = g[1] + (c[1] - g[1]) * w; out[2] = g[2] + (c[2] - g[2]) * w; }
// Licht, das eine getroffene Fläche abstrahlt (aus dem vorigen Durchgang)
function lookup(tri, u, v, page, out) {
  if (tri === -2) { const a = S.ground; const k = Math.max(0, S.sun.d[1]); out[0] = a[0] / Math.PI * (S.sun.c[0] * k + S.skyC[0] * Math.PI * 0.8); out[1] = a[1] / Math.PI * (S.sun.c[1] * k + S.skyC[1] * Math.PI * 0.8); out[2] = a[2] / Math.PI * (S.sun.c[2] * k + S.skyC[2] * Math.PI * 0.8); return; }
  const uv = S.uv, o = tri * 6, w = 1 - u - v, U = uv[o] * w + uv[o + 2] * u + uv[o + 4] * v, V = uv[o + 1] * w + uv[o + 3] * u + uv[o + 5] * v, pg = S.page[tri];
  const P = page[pg]; if (!P) { out[0] = out[1] = out[2] = 0; return; }
  const x = Math.min(P.w - 1, Math.max(0, Math.floor(U * P.w))), y = Math.min(P.h - 1, Math.max(0, Math.floor(V * P.h))), i = (y * P.w + x) * 3;
  out[0] = P.L[i]; out[1] = P.L[i + 1]; out[2] = P.L[i + 2];
}
const T3 = new Float32Array(3), T4 = new Float32Array(3);
onmessage = (e) => {
  const m = e.data;
  if (m.type === "init") { S = m.S; postMessage({ type: "ready" }); return; }
  if (m.type === "direct") {
    const X = m.X, n = X.length / 6, D = new Float32Array(n * 9), Q = m.Q;
    for (let i = 0; i < n; i++) {
      const px = X[i * 6], py = X[i * 6 + 1], pz = X[i * 6 + 2], nx = X[i * 6 + 3], ny = X[i * 6 + 4], nz = X[i * 6 + 5], R = rng(m.seed + i * 7919 + 13);
      const ox = px + nx * 0.015, oy = py + ny * 0.015, oz = pz + nz * 0.015;
      lamps(ox, oy, oz, nx, ny, nz, R, T3, Q.ls); D[i * 9] = T3[0]; D[i * 9 + 1] = T3[1]; D[i * 9 + 2] = T3[2];
      const cs = nx * S.sun.d[0] + ny * S.sun.d[1] + nz * S.sun.d[2];
      if (cs > 0 && S.sun.d[1] > -0.05) { const v = sunVis(ox, oy, oz, R, Q.ss) * cs; D[i * 9 + 3] = S.sun.c[0] * v; D[i * 9 + 4] = S.sun.c[1] * v; D[i * 9 + 5] = S.sun.c[2] * v; }
      // grobe Himmels-Schätzung (8 Strahlen), nur für den ersten Abprall
      let ar = 0, ag = 0, ab = 0; const N8 = 8;
      for (let k = 0; k < N8; k++) { const r1 = (k + R()) / N8, r2 = R(), dir = cosdir(nx, ny, nz, r1, r2); if (!trace(ox, oy, oz, dir[0], dir[1], dir[2], 200, true)) { sky(dir[1], T4); ar += T4[0]; ag += T4[1]; ab += T4[2]; } }
      D[i * 9 + 6] = ar / N8 * Math.PI; D[i * 9 + 7] = ag / N8 * Math.PI; D[i * 9 + 8] = ab / N8 * Math.PI;
      if ((i & 255) === 0) postMessage({ type: "prog", n: i });
    }
    postMessage({ type: "done", id: m.id, D: D }, [D.buffer]); return;
  }
  if (m.type === "gather") {
    const X = m.X, n = X.length / 6, E = new Float32Array(n * 3), N = m.rays;
    for (let i = 0; i < n; i++) {
      const px = X[i * 6], py = X[i * 6 + 1], pz = X[i * 6 + 2], nx = X[i * 6 + 3], ny = X[i * 6 + 4], nz = X[i * 6 + 5], R = rng(m.seed + i * 104729 + 7);
      const ox = px + nx * 0.015, oy = py + ny * 0.015, oz = pz + nz * 0.015, rot = R();
      let ar = 0, ag = 0, ab = 0;
      for (let k = 0; k < N; k++) {
        const r1 = ((k + 0.5) / N + rot) % 1, r2 = (radInv(k) + R() * 0.15) % 1, dir = cosdir(nx, ny, nz, r1, r2);
        if (trace(ox, oy, oz, dir[0], dir[1], dir[2], 300, false)) {
          const tr = HIT.tri;
          if (tr >= 0) { const o = tr * 9, e1x = S.tv[o + 3] - S.tv[o], e1y = S.tv[o + 4] - S.tv[o + 1], e1z = S.tv[o + 5] - S.tv[o + 2], e2x = S.tv[o + 6] - S.tv[o], e2y = S.tv[o + 7] - S.tv[o + 1], e2z = S.tv[o + 8] - S.tv[o + 2];
            const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x; if (gx * dir[0] + gy * dir[1] + gz * dir[2] > 0) continue; }   // Rückseite: dunkel
          lookup(tr, HIT.u, HIT.v, m.pages, T3); ar += T3[0]; ag += T3[1]; ab += T3[2];
        } else { sky(dir[1], T3); ar += T3[0]; ag += T3[1]; ab += T3[2]; }
      }
      E[i * 3] = ar / N * Math.PI; E[i * 3 + 1] = ag / N * Math.PI; E[i * 3 + 2] = ab / N * Math.PI;
      if ((i & 127) === 0) postMessage({ type: "prog", n: i });
    }
    postMessage({ type: "done", id: m.id, E: E }, [E.buffer]); return;
  }
  if (m.type === "vol") {
    const X = m.X, n = X.length / 3, V = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const R = rng(m.seed + i * 31 + 5); lamps(X[i * 3], X[i * 3 + 1], X[i * 3 + 2], null, null, null, R, T3, 4); V[i * 4] = T3[0]; V[i * 4 + 1] = T3[1]; V[i * 4 + 2] = T3[2]; V[i * 4 + 3] = S.sun.d[1] > -0.05 ? sunVis(X[i * 3], X[i * 3 + 1], X[i * 3 + 2], R, 2) : 0; if ((i & 255) === 0) postMessage({ type: "prog", n: i }); }
    postMessage({ type: "done", id: m.id, V: V }, [V.buffer]); return;
  }
};
function radInv(b) { b = ((b << 16) | (b >>> 16)) >>> 0; b = (((b & 0x55555555) << 1) | ((b & 0xAAAAAAAA) >>> 1)) >>> 0; b = (((b & 0x33333333) << 2) | ((b & 0xCCCCCCCC) >>> 2)) >>> 0; b = (((b & 0x0F0F0F0F) << 4) | ((b & 0xF0F0F0F0) >>> 4)) >>> 0; b = (((b & 0x00FF00FF) << 8) | ((b & 0xFF00FF00) >>> 8)) >>> 0; return b / 4294967296; }
const CD = [0, 0, 0];
function cosdir(nx, ny, nz, r1, r2) {
  const r = Math.sqrt(r1), ph = 6.2831853 * r2, x = r * Math.cos(ph), y = r * Math.sin(ph), z = Math.sqrt(Math.max(0, 1 - r1));
  let ax = Math.abs(nx) > 0.9 ? 0 : 1, ay = Math.abs(nx) > 0.9 ? 1 : 0, az = 0;
  let tx = ay * nz - az * ny, ty = az * nx - ax * nz, tz = ax * ny - ay * nx; const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
  const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
  CD[0] = tx * x + bx * y + nx * z; CD[1] = ty * x + by * y + ny * z; CD[2] = tz * x + bz * y + nz * z; return CD;
}
`;

// ---------- Hauptteil ----------
const toLin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
function srgb(x) { x = Math.max(0, Math.min(1, x)); return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; }

export async function bakeMap(world, engine, Q, prog, job) {
  const map = world.map, T = world.terrain, items = world.items;
  prog(0, "…");
  // --- 1. Lightmap-Atlas der Formen ---
  let D = Q.D, L = [], aw = 0, ah = 0;
  for (let tries = 0; tries < 6; tries++) {
    L = items.map((it) => ({ it: it, lay: it.prism.lmLayout(D) }));
    const area = L.reduce((s, x) => s + x.lay.W * x.lay.H, 0);
    aw = 64; while (aw * aw < area * 1.25 && aw < 4096) aw *= 2;
    L.sort((a, b) => b.lay.H - a.lay.H);
    let x = 0, y = 0, rowH = 0, ok = true;
    for (const r of L) { if (x + r.lay.W > aw) { x = 0; y += rowH; rowH = 0; } r.px = x; r.py = y; x += r.lay.W; rowH = Math.max(rowH, r.lay.H); if (r.lay.W > aw) ok = false; }
    ah = y + rowH; if (ok && ah <= 4096) break;
    D *= 0.7;
  }
  ah = Math.max(1, ah); aw = Math.max(1, aw);
  // Texel sammeln: Position, Normale, Farbe (linear), Karte
  const tex = [];   // { pg, x, y, p, n, a, chart }
  const valid0 = new Uint8Array(aw * ah), chart0 = new Int32Array(aw * ah).fill(-1);
  let chartN = 0;
  L.forEach((r) => {
    const pr = r.it.prism, alb = world.albedoOf(r.it), C = new THREE.Vector3();
    const base = chartN; chartN += r.lay.charts.length;
    pr.lmTexels(r.lay, (x, y, P, N, inside) => {
      const gx = r.px + x, gy = r.py + y, k = gy * aw + gx;
      // welche Karte? (über die Lage im Rechteck)
      let ci = 0; for (let j = 0; j < r.lay.charts.length; j++) { const c = r.lay.charts[j]; if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) { ci = j; break; } }
      chart0[k] = base + ci; if (!inside) return; valid0[k] = 1;
      // ein Stück zur Flächenmitte hin, damit Kanten-Texel nicht in der Nachbarwand landen
      C.copy(P);
      tex.push({ pg: 0, k: k, p: [P.x, P.y, P.z], n: [N.x, N.y, N.z], a: alb });
    });
    r.it.prism.setLm(r.lay, r.px, r.py, aw, ah);   // für die Dreiecke unten (uv1)
  });
  const nPrism = tex.length;
  // Gelände: ein Texel je Rasterpunkt
  const tn = T.res + 1, terr = T.active;
  const valid1 = terr ? new Uint8Array(tn * tn).fill(1) : null;
  if (terr) {
    const base = toLin(T.base), N = new THREE.Vector3();
    for (let j = 0; j < tn; j++) for (let i = 0; i < tn; i++) {
      const x = T.org + i * T.cell, z = T.org + j * T.cell; T.normalAt(Math.min(x, T.org + T.size - 0.01), Math.min(z, T.org + T.size - 0.01), N);
      tex.push({ pg: 1, k: j * tn + i, p: [x, T.h[j * tn + i], z], n: [N.x, N.y, N.z], a: T.albedoAt(j * tn + i, base, LAYER_ALBEDO) });
    }
  }
  if (!tex.length && !map.vols.length) throw new Error("Keine Flächen zum Backen");
  // --- Dreiecke für die Strahlen ---
  const tv = [], uv = [], pg = [], albT = [];
  items.forEach((it) => {
    const g = it.prism.geometry(), P = g.attributes.position.array, U = g.attributes.uv1 ? g.attributes.uv1.array : null, n = P.length / 9;
    for (let t = 0; t < n; t++) { for (let q = 0; q < 9; q++) tv.push(P[t * 9 + q]); for (let q = 0; q < 6; q++) uv.push(U ? U[t * 6 + q] : 0); pg.push(0); }
    g.dispose();
  });
  if (terr) {
    const st = 2, res = T.res;   // 1-m-Dreiecke
    for (let j = 0; j < res; j += st) for (let i = 0; i < res; i += st) {
      const i2 = Math.min(res, i + st), j2 = Math.min(res, j + st), V = (a, b) => [T.org + a * T.cell, T.h[b * tn + a], T.org + b * T.cell], W = (a, b) => [(a + 0.5) / tn, (b + 0.5) / tn];
      const A = V(i, j), B = V(i2, j), Cc = V(i, j2), Dd = V(i2, j2), a = W(i, j), b = W(i2, j), c = W(i, j2), d = W(i2, j2);
      tv.push(...A, ...Cc, ...Dd, ...A, ...Dd, ...B); uv.push(...a, ...c, ...d, ...a, ...d, ...b); pg.push(1, 1);
    }
  }
  const nt = tv.length / 9, TV = new Float32Array(tv);
  prog(0.02, "BVH …"); await tick();
  const bvh = nt ? buildBVH(TV, nt) : { nb: new Float32Array([0, -1e9, 0, 0, -1e9, 0]), nn: new Int32Array([-1, 0]), idx: new Int32Array(0) };
  // --- Licht und Himmel aus der Engine (Stand der Map-Uhrzeit) ---
  engine.setEnv({ time: map.sky.time, az: map.sky.az, sunI: map.sky.sunI, ambI: map.sky.ambI });
  const sunC = engine.sun.color, sunI = engine.sun.intensity, hemi = engine.hemi;
  const S = {
    tv: TV, uv: new Float32Array(uv), page: new Uint8Array(pg), nb: bvh.nb, nn: bvh.nn, idx: bvh.idx, terr: terr, half: T.size / 2,
    ground: (() => { const c = toLin("#D6D1C6"); return [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9]; })(),
    sun: { d: engine.lightDir.toArray(), c: [sunC.r * sunI, sunC.g * sunI, sunC.b * sunI] },
    skyC: [hemi.color.r * hemi.intensity / Math.PI, hemi.color.g * hemi.intensity / Math.PI, hemi.color.b * hemi.intensity / Math.PI],
    skyG: [hemi.groundColor.r * hemi.intensity / Math.PI, hemi.groundColor.g * hemi.intensity / Math.PI, hemi.groundColor.b * hemi.intensity / Math.PI],
    lights: map.lights.map((l) => {
      const c = toLin(l.c || "#ffffff"), e = new THREE.Euler((l.r && l.r[0] || 0) * DEG, (l.r && l.r[1] || 0) * DEG, (l.r && l.r[2] || 0) * DEG, "YXZ");
      const dir = new THREE.Vector3(0, 0, l.type === "area" ? 1 : -1).applyEuler(e), u = new THREE.Vector3(1, 0, 0).applyEuler(e), v = new THREE.Vector3(0, 1, 0).applyEuler(e), ang = clamp(l.angle || 30, 1, 85) * DEG;
      return { type: l.type || "bulb", p: l.p, c: c, I: l.i == null ? 20 : l.i, range: l.range || 10, size: l.type === "bulb" ? (l.size || 0.1) : 0, dx: dir.x, dy: dir.y, dz: dir.z,
        cc: Math.cos(ang), pc: Math.cos(ang * (1 - clamp((l.pen == null ? 35 : l.pen) / 100, 0, 1))), w: l.w || 2, h: l.hgt || 1, ux: u.x, uy: u.y, uz: u.z, vx: v.x, vy: v.y, vz: v.z };
    })
  };
  // --- Worker starten ---
  const NW = clamp(navigator.hardwareConcurrency || 4, 1, 12), url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
  const W = []; for (let i = 0; i < NW; i++) W.push(new Worker(url));
  const stopAll = () => { W.forEach((w) => w.terminate()); URL.revokeObjectURL(url); };
  try {
    await Promise.all(W.map((w) => new Promise((res) => { w.onmessage = (e) => { if (e.data.type === "ready") res(); }; w.postMessage({ type: "init", S: S }); })));
    // Aufgaben verteilen: Liste in Stücke, jeder Worker holt sich das nächste
    const run = (type, nItems, pack, extra, weight, k0, k1, onDone) => new Promise((res, rej) => {
      const CH = 2048, chunks = []; for (let s = 0; s < nItems; s += CH) chunks.push([s, Math.min(nItems, s + CH)]);
      let next = 0, done = 0, prog2 = 0; const part = new Array(chunks.length); const busy = new Map();
      const give = (w) => { if (job && job.cancel) { rej(new Error("abgebrochen")); return; } if (next >= chunks.length) return; const c = next++; busy.set(w, { c: c, n: 0 }); w.postMessage(Object.assign({ type: type, id: c, X: pack(chunks[c][0], chunks[c][1]), seed: c * 977 + 1 }, extra)); };
      W.forEach((w) => {
        w.onmessage = (e) => {
          const m = e.data;
          if (m.type === "prog") { const b = busy.get(w); if (b) { b.n = m.n; } let s = done * CH; busy.forEach((x) => { s += x.n; }); const k = Math.min(1, s / Math.max(1, nItems)); if (k - prog2 > 0.004) { prog2 = k; prog(k0 + (k1 - k0) * k); } return; }
          if (m.type === "done") { part[m.id] = m; done++; busy.delete(w); onDone(chunks[m.id], m); if (done === chunks.length) res(); else give(w); }
        };
        w.onerror = (e) => rej(new Error(e.message || "Worker"));
        give(w);
      });
      if (!chunks.length) res();
    });
    const packTex = (a, b) => { const X = new Float32Array((b - a) * 6); for (let i = a; i < b; i++) { const t = tex[i], o = (i - a) * 6; X[o] = t.p[0]; X[o + 1] = t.p[1]; X[o + 2] = t.p[2]; X[o + 3] = t.n[0]; X[o + 4] = t.n[1]; X[o + 5] = t.n[2]; } return X; };
    const nT = tex.length, Dl = new Float32Array(nT * 3), Ds = new Float32Array(nT * 3), Sk = new Float32Array(nT * 3);
    const tVol = map.vols.length ? 0.12 : 0, nb = Q.bounces || 1, span = (0.96 - tVol) / (1 + nb * 2.2);
    await run("direct", nT, packTex, { Q: Q }, 1, 0.03, 0.03 + span, (c, m) => { for (let i = c[0]; i < c[1]; i++) { const o = (i - c[0]) * 9; Dl.set(m.D.subarray(o, o + 3), i * 3); Ds.set(m.D.subarray(o + 3, o + 6), i * 3); Sk.set(m.D.subarray(o + 6, o + 9), i * 3); } });
    // Seiten mit abgestrahltem Licht (L = Farbe/π × Einstrahlung) für den Abprall
    const pages = (E) => {
      const P0 = { w: aw, h: ah, L: new Float32Array(aw * ah * 3) }, P1 = terr ? { w: tn, h: tn, L: new Float32Array(tn * tn * 3) } : null;
      for (let i = 0; i < nT; i++) { const t = tex[i], P = t.pg ? P1 : P0, o = t.k * 3; for (let c = 0; c < 3; c++) P.L[o + c] = t.a[c] / Math.PI * (Dl[i * 3 + c] + Ds[i * 3 + c] + E[i * 3 + c]); }
      dilate(P0.L, aw, ah, valid0, 3); if (P1) dilate(P1.L, tn, tn, valid1, 1);
      return [P0, P1];
    };
    let E = Sk, Ei = new Float32Array(nT * 3);
    for (let b = 0; b < nb; b++) {
      const pg2 = pages(E), k0 = 0.03 + span * (1 + b * 2.2), k1 = k0 + span * 2.2;
      await run("gather", nT, packTex, { pages: pg2, rays: Q.rays }, 1, k0, k1, (c, m) => Ei.set(m.E, c[0] * 3));
      E = Ei; Ei = new Float32Array(nT * 3);
    }
    // --- Ergebnis: Lampen + Himmel/Abprall (Sonne direkt bleibt Echtzeit) ---
    const out0 = new Float32Array(aw * ah * 3), out1 = terr ? new Float32Array(tn * tn * 3) : null;
    // Farbreflexion (v0.22): Abprall-Anteil (gesammelt minus reines Himmelslicht) verstärkbar, Q.bleed (1 = physikalisch)
    const bl = Q.bleed == null ? 1 : Q.bleed;
    for (let i = 0; i < nT; i++) { const t = tex[i], O = t.pg ? out1 : out0, o = t.k * 3; for (let c = 0; c < 3; c++) { const sk = Sk[i * 3 + c], e = E[i * 3 + c]; O[o + c] = Dl[i * 3 + c] + Math.max(0, sk + (e - sk) * bl); } }
    denoise(out0, aw, ah, valid0, chart0, 2); dilate(out0, aw, ah, valid0, 4);
    if (out1) { denoise(out1, tn, tn, valid1, null, 1); }
    // --- Volumen ---
    const vols = {};
    for (const v of map.vols) {
      const s = v.s || [6, 4, 6], cell = Q.vc, nx = clamp(Math.round(s[0] / cell), 4, 48), ny = clamp(Math.round(s[1] / cell), 4, 32), nz = clamp(Math.round(s[2] / cell), 4, 48), n = nx * ny * nz;
      const M = new THREE.Matrix4().compose(new THREE.Vector3(v.p[0], v.p[1], v.p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler((v.r && v.r[0] || 0) * DEG, (v.r && v.r[1] || 0) * DEG, (v.r && v.r[2] || 0) * DEG, "YXZ")), new THREE.Vector3(s[0], s[1], s[2]));
      const X = new Float32Array(n * 3), P = new THREE.Vector3();
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { P.set((x + 0.5) / nx - 0.5, (y + 0.5) / ny - 0.5, (z + 0.5) / nz - 0.5).applyMatrix4(M); const i = (z * ny + y) * nx + x; X[i * 3] = P.x; X[i * 3 + 1] = P.y; X[i * 3 + 2] = P.z; }
      const VV = new Float32Array(n * 4), nVol = n;
      await run("vol", nVol, (a, b) => X.slice(a * 3, b * 3), {}, 1, 0.96 - tVol, 0.96, (c, m) => VV.set(m.V, c[0] * 4));
      let k = 1e-4; for (let i = 0; i < n; i++) k = Math.max(k, VV[i * 4], VV[i * 4 + 1], VV[i * 4 + 2]);
      const u8 = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) u8[i * 4 + c] = Math.round(Math.sqrt(Math.max(0, VV[i * 4 + c]) / k) * 255); u8[i * 4 + 3] = Math.round(clamp(VV[i * 4 + 3], 0, 1) * 255); }
      vols[v.id] = { nx: nx, ny: ny, nz: nz, k: k, data: b64(u8), sig: volSig(v) };
    }
    prog(0.97, "PNG …"); await tick();
    // --- Speichern als PNG (sRGB) mit Skalierung k ---
    const enc = (F, w, h) => {
      const vals = []; for (let i = 0; i < F.length; i += 3) vals.push(Math.max(F[i], F[i + 1], F[i + 2]));
      vals.sort((a, b) => a - b); const k = Math.max(1e-3, vals[Math.floor(vals.length * 0.998)] || 1) * 1.05;
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d"), im = g.createImageData(w, h);
      // v0.22: zu helle Stellen (direkt unter einer Lampe) farbtreu begrenzen statt je Kanal abschneiden – sonst werden sie weiß
      for (let i = 0, j = 0; i < F.length; i += 3, j += 4) { const m = Math.max(F[i], F[i + 1], F[i + 2]) / k, d = m > 1 ? k * m : k; im.data[j] = Math.round(srgb(F[i] / d) * 255); im.data[j + 1] = Math.round(srgb(F[i + 1] / d) * 255); im.data[j + 2] = Math.round(srgb(F[i + 2] / d) * 255); im.data[j + 3] = 255; }
      g.putImageData(im, 0, 0); return { k: k, png: cv.toDataURL("image/png") };
    };
    const A = nPrism ? enc(out0, aw, ah) : null, Tt = out1 ? enc(out1, tn, tn) : null;
    const itemsOut = {}; L.forEach((r) => { itemsOut[r.it.d.id] = [r.px, r.py, r.it.prism.sig()]; });
    items.forEach((it) => it.prism.setLm(null));
    prog(1, "✓");
    return { v: 1, at: Date.now(), D: D, aw: aw, ah: ah, k: A ? A.k : 1, png: A ? A.png : null, items: itemsOut, t: Tt ? { res: tn, k: Tt.k, png: Tt.png } : null, vols: vols, q: Q.de };
  } finally { stopAll(); }
}
function tick() { return new Promise((r) => setTimeout(r, 0)); }
// leere Texel (außerhalb der Flächen, Ränder) aus den Nachbarn füllen
function dilate(F, w, h, valid, iters) {
  let V = valid.slice();
  for (let it = 0; it < iters; it++) {
    const N = V.slice(); let any = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x; if (V[k]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (!V[q]) continue; r += F[q * 3]; g += F[q * 3 + 1]; b += F[q * 3 + 2]; n++; }
      if (n) { F[k * 3] = r / n; F[k * 3 + 1] = g / n; F[k * 3 + 2] = b / n; N[k] = 1; any = true; }
    }
    V = N; if (!any) break;
  }
}
// leichtes Entrauschen innerhalb einer Karte (gleiche Fläche), Radius r Texel
function denoise(F, w, h, valid, chart, r) {
  const O = F.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; if (!valid[k]) continue; const ck = chart ? chart[k] : 0; let R = 0, G = 0, B = 0, W = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = yy * w + xx; if (!valid[q] || (chart && chart[q] !== ck)) continue;
      const wt = 1 / (1 + dx * dx + dy * dy); R += O[q * 3] * wt; G += O[q * 3 + 1] * wt; B += O[q * 3 + 2] * wt; W += wt;
    }
    if (W > 0) { F[k * 3] = R / W; F[k * 3 + 1] = G / W; F[k * 3 + 2] = B / W; }
  }
}
