// ===== terrainimport.js · Gelände-Import aus Höhenkarte (16-Bit-PNG) und Biome-Maske (seit v0.19) =====
// Drei Stufen, damit Regler schnell bleiben:
//   1. pngLesen(): 16-Bit-Graustufen-PNG selbst entpacken (der Browser macht beim Laden sonst 8 Bit daraus)  → { w, h, data }
//   2. vorbereiten(): Höhenkarte auf das Spielraster (res+1)² herunterrechnen: Mittel der Land-Pixel + Landanteil je Gitterpunkt; Biome-Mehrheit je Gitterpunkt
//   3. rechnen(): Meter, Meeresspiegel = 0 m, Küstenrand, Meeresboden, Bodenarten (Biome + Höhe + Hang)  → { h, paint }
// Das Meer wird als größte völlig flache Fläche erkannt (Anteil ≥ 1 %, niedrigster Wert), nicht als kleinster Wert: Seen liegen höher als das Minimum.
import { clamp, fbm, lerp } from "ef/core.js";
import { HMAX } from "ef/terrain.js";

/* ---------- PNG ---------- */
export async function pngLesen(buf) {
  const u = new Uint8Array(buf), dv = new DataView(buf);
  if (u[0] !== 0x89 || u[1] !== 0x50 || u[2] !== 0x4E || u[3] !== 0x47) throw new Error("kein PNG");
  let p = 8, w = 0, h = 0, depth = 0, ct = 0, il = 0; const idat = []; let total = 0;
  while (p < u.length) {
    const len = dv.getUint32(p), ty = String.fromCharCode(u[p + 4], u[p + 5], u[p + 6], u[p + 7]); p += 8;
    if (ty === "IHDR") { w = dv.getUint32(p); h = dv.getUint32(p + 4); depth = u[p + 8]; ct = u[p + 9]; il = u[p + 12]; }
    else if (ty === "IDAT") { idat.push(u.subarray(p, p + len)); total += len; }
    else if (ty === "IEND") break;
    p += len + 4;
  }
  if (il) throw new Error("interlaced");
  if (depth !== 8 && depth !== 16) throw new Error("depth " + depth);
  const ch = ct === 0 ? 1 : ct === 3 ? 1 : ct === 4 ? 2 : ct === 2 ? 3 : ct === 6 ? 4 : 0; if (!ch) throw new Error("colortype " + ct);
  const all = new Uint8Array(total); let o = 0; idat.forEach((c) => { all.set(c, o); o += c.length; });
  const raw = new Uint8Array(await new Response(new Blob([all]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  const bpp = ch * depth / 8, stride = w * bpp, out = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], s0 = y * (stride + 1) + 1, d0 = y * stride, pv = d0 - stride;
    for (let x = 0; x < stride; x++) {
      const r = raw[s0 + x], a = x >= bpp ? out[d0 + x - bpp] : 0, b = y ? out[pv + x] : 0, c = x >= bpp && y ? out[pv + x - bpp] : 0; let v;
      if (ft === 0) v = r; else if (ft === 1) v = r + a; else if (ft === 2) v = r + b; else if (ft === 3) v = r + ((a + b) >> 1);
      else { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v = r + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      out[d0 + x] = v & 255;
    }
  }
  /* erster Kanal als Wert */
  if (depth === 16) { const d = new Uint16Array(w * h); for (let i = 0; i < w * h; i++) d[i] = (out[i * bpp] << 8) | out[i * bpp + 1]; return { w: w, h: h, depth: 16, data: d }; }
  if (bpp === 1) return { w: w, h: h, depth: 8, data: out };
  const d = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) d[i] = out[i * bpp]; return { w: w, h: h, depth: 8, data: d };
}

/* ---------- Stufe 1: Meer finden ---------- */
export function meerFinden(hm) {
  const H = hm.data, hist = new Uint32Array(65536); let mx = 0, mn = 65535;
  for (let i = 0; i < H.length; i++) { const v = H[i]; hist[v]++; if (v > mx) mx = v; if (v < mn) mn = v; }
  const need = H.length * 0.01; let sea = -1;
  for (let v = 0; v < 65536; v++) if (hist[v] >= need) { sea = v; break; }   /* niedrigster Wert, der ≥ 1 % der Fläche einnimmt = flache Wasserfläche */
  return { sea: sea >= 0 ? sea : mn, found: sea >= 0, share: sea >= 0 ? hist[sea] / H.length : 0, max: mx, min: mn };
}

/* ---------- Stufe 2: aufs Spielraster herunterrechnen ---------- */
export function vorbereiten(hm, bm, res, sea) {
  const N = res + 1, hv = new Float32Array(N * N), lf = new Float32Array(N * N), bio = new Uint8Array(N * N), W = hm.w, H = hm.h, D = hm.data, tol = 2;
  const hx = (W - 1) / res / 2, hz = (H - 1) / res / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const cx = i / res * (W - 1), cz = j / res * (H - 1), x0 = Math.max(0, Math.round(cx - hx)), x1 = Math.min(W - 1, Math.round(cx + hx)), z0 = Math.max(0, Math.round(cz - hz)), z1 = Math.min(H - 1, Math.round(cz + hz));
    let s = 0, n = 0, c = 0;
    for (let z = z0; z <= z1; z++) { const r = z * W; for (let x = x0; x <= x1; x++) { const v = D[r + x]; c++; if (v > sea + tol) { s += v; n++; } } }
    hv[j * N + i] = n ? s / n : sea; lf[j * N + i] = c ? n / c : 0;
  }
  if (bm) {
    const M = bm.data, mw = bm.w, mh = bm.h, bx = mw / res / 2, bz = mh / res / 2, cnt = [0, 0, 0, 0, 0];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cx = i / res * mw - 0.5, cz = j / res * mh - 0.5, x0 = Math.max(0, Math.ceil(cx - bx + 0.01)), x1 = Math.min(mw - 1, Math.floor(cx + bx - 0.01)), z0 = Math.max(0, Math.ceil(cz - bz + 0.01)), z1 = Math.min(mh - 1, Math.floor(cz + bz - 0.01));
      cnt[0] = cnt[1] = cnt[2] = cnt[3] = cnt[4] = 0;
      if (x1 < x0 || z1 < z0) { const g = M[clamp(Math.round(cz), 0, mh - 1) * mw + clamp(Math.round(cx), 0, mw - 1)]; cnt[clamp(Math.round((g - 26) / 51), 0, 4)] = 1; }
      else for (let z = z0; z <= z1; z++) { const r = z * mw; for (let x = x0; x <= x1; x++) cnt[clamp(Math.round((M[r + x] - 26) / 51), 0, 4)]++; }
      let b = 0; for (let k = 1; k < 5; k++) if (cnt[k] > cnt[b]) b = k; bio[j * N + i] = b;
    }
  }
  let mx = sea + 1; for (let k = 0; k < N * N; k++) if (lf[k] >= 0.5 && hv[k] > mx) mx = hv[k];   /* höchster Gitterwert nach dem Mitteln: damit trifft „Höchster Punkt“ genau */
  return { N: N, res: res, hv: hv, lf: lf, bio: bio, hasBio: !!bm, mx: mx };
}

/* ---------- Stufe 3: Meter und Bodenarten ---------- */
export const BIOM_LAYER = [0, 2, 1, 6, 8];   /* Biome 0…4 → Bodenart: Wiese, Wald, trockenes Gras (Acker), Fels/Sand, Buschland (Weinberg/Obst/Heide) */
// o: { sea, max (höchster Wert), peak (m), cell (m), size (m), tree, snow, band (m), edge[N,O,S,W] (1 = Meer, 0 = Land) }
export function rechnen(P, o) {
  const N = P.N, hv = P.hv, lf = P.lf, bio = P.bio, cell = o.cell, f = o.peak / Math.max(1, o.max - o.sea), h = new Float32Array(N * N), paint = new Uint8Array(N * N), water = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) { if (lf[k] < 0.5) water[k] = 1; else h[k] = Math.max(0, (hv[k] - o.sea) * f); }
  /* Abstand zum Land (Zellen) für die Wassertiefe: Fasenabstand 3-4 */
  const dist = new Float32Array(N * N), INF = 1e9; for (let k = 0; k < N * N; k++) dist[k] = water[k] ? INF : 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; let d = dist[k]; if (!d) continue; if (i) d = Math.min(d, dist[k - 1] + 3); if (j) { d = Math.min(d, dist[k - N] + 3); if (i) d = Math.min(d, dist[k - N - 1] + 4); if (i < N - 1) d = Math.min(d, dist[k - N + 1] + 4); } dist[k] = d; }
  for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const k = j * N + i; let d = dist[k]; if (!d) continue; if (i < N - 1) d = Math.min(d, dist[k + 1] + 3); if (j < N - 1) { d = Math.min(d, dist[k + N] + 3); if (i < N - 1) d = Math.min(d, dist[k + N + 1] + 4); if (i) d = Math.min(d, dist[k + N - 1] + 4); } dist[k] = d; }
  for (let k = 0; k < N * N; k++) if (water[k]) h[k] = -clamp(3 + dist[k] / 3 * cell * 0.08, 3, 100);
  /* Küstenrand: an den als „Meer“ gewählten Kanten läuft das Land mit unregelmäßigem Rand ins Meer aus */
  const E = o.edge || [1, 1, 1, 1], band = Math.max(50, o.band || 2000);
  if (E[0] || E[1] || E[2] || E[3]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell, z = j * cell; let d = 1e9;
    if (E[0]) d = Math.min(d, z); if (E[2]) d = Math.min(d, o.size - z); if (E[3]) d = Math.min(d, x); if (E[1]) d = Math.min(d, o.size - x);
    if (d >= band * 1.4) continue;
    const dn = d + (fbm(x * 0.0007, z * 0.0007, 21, 3) - 0.5) * band * 1.1, t0 = clamp(dn / band, 0, 1), t = t0 * t0 * (3 - 2 * t0), k = j * N + i;
    h[k] = lerp(-100, h[k], t);
  }
  for (let k = 0; k < N * N; k++) h[k] = clamp(h[k], -HMAX, HMAX);
  /* Bodenarten */
  const wet = new Uint8Array(N * N); for (let k = 0; k < N * N; k++) wet[k] = h[k] <= 0 ? 1 : 0;
  const tree = o.tree == null ? 1900 : o.tree, snow = o.snow == null ? 2600 : o.snow;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, y = h[k];
    if (y <= 0) { paint[k] = 5; continue; }
    const gx = ((i < N - 1 ? h[k + 1] : y) - (i ? h[k - 1] : y)) / ((i && i < N - 1 ? 2 : 1) * cell), gz = ((j < N - 1 ? h[k + N] : y) - (j ? h[k - N] : y)) / ((j && j < N - 1 ? 2 : 1) * cell), slope = Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
    let L = P.hasBio ? BIOM_LAYER[bio[k]] : (y < tree ? 0 : 6);
    if (y < 5) { let nearWet = false; for (let b = -2; b <= 2 && !nearWet; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < N && jj < N && wet[jj * N + ii]) { nearWet = true; break; } } if (nearWet) L = 5; }
    if (L !== 5) {
      if (y > tree - 150 && L === 2) L = 8;
      if (y > tree) L = slope > 32 ? 6 : y > tree + 450 ? 6 : 0;
      if (y > snow) L = slope > 48 ? 6 : 7;
      else if (slope > 50) L = 6;
    }
    paint[k] = L;
  }
  const lands = water.reduce((s, v) => s + (v ? 0 : 1), 0);
  return { h: h, paint: paint, f: f, landShare: lands / (N * N) };
}

/* ---------- Vorschau ---------- */
export function vorschau(cv, P, R, o, cols) {
  const N = P.N, S = cv.width, ctx = cv.getContext("2d"), im = ctx.createImageData(S, S), h = R.h, pa = R.paint;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = Math.min(N - 1, Math.round(x / (S - 1) * (N - 1))), j = Math.min(N - 1, Math.round(y / (S - 1) * (N - 1))), k = j * N + i, q = (y * S + x) * 4;
    const hy = h[k], sh = clamp(1 + ((i > 0 ? h[k - 1] : hy) - (i < N - 1 ? h[k + 1] : hy) + (j > 0 ? h[k - N] : hy) - (j < N - 1 ? h[k + N] : hy)) / (o.cell * 3), 0.5, 1.4);
    let r, g, b;
    if (hy <= 0) { const d = clamp(-hy / 100, 0, 1); r = 46 - d * 22; g = 111 - d * 40; b = 142 - d * 30; }
    else { const c = cols[pa[k]]; r = c[0] * sh; g = c[1] * sh; b = c[2] * sh; }
    im.data[q] = r; im.data[q + 1] = g; im.data[q + 2] = b; im.data[q + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}
