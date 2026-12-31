// ===== pinsel.js · Gelände-Pinsel (v0.68): formen und Erosion auf einem Ausschnitt des Höhenrasters =====
// Ein Ausschnitt F = { x0, z0 (Weltmeter des ersten Punkts), c (Zellgröße), w, d (Punkte), H (Höhen, zeilenweise), V (1 = Punkt gehört zu einer Kachel) }.
// Terrain und Welt schneiden F aus (fenster), rechnen hier und schreiben zurück. So laufen alle Pinsel über Kachelgrenzen hinweg.
import { clamp, lerp, hash2, fbm } from "ef/core.js";

const HM = 3000;
/* mode raise | lower | flatten | smooth | noise. x, z, r in Metern, str = Stärke, target = Zielhöhe (Ebnen) */
export function formen(F, mode, x, z, r, str, dt, target) {
  const H = F.H, w = F.w, d = F.d, c = F.c;
  let gl = null;
  if (mode === "smooth") {   /* Mittel über einen Kasten, der mit dem Pinsel wächst (sonst glättet das feine Raster bei großen Pinseln kaum) */
    const k = clamp(Math.round(r / c / 6), 1, 8), A = new Float32Array(w * d); gl = new Float32Array(w * d);
    const lauf = (Q, Z, n, m, s1, s2) => { for (let a = 0; a < m; a++) { let s = 0, q = 0; for (let b = 0; b <= Math.min(k, n - 1); b++) { s += Q[a * s2 + b * s1]; q++; } for (let b = 0; b < n; b++) { Z[a * s2 + b * s1] = s / q; if (b + k + 1 < n) { s += Q[a * s2 + (b + k + 1) * s1]; q++; } if (b - k >= 0) { s -= Q[a * s2 + (b - k) * s1]; q--; } } } };
    lauf(H, A, w, d, 1, w); lauf(A, gl, d, w, w, 1);
  }
  const wl = clamp(r / 2.2, c * 4, 700), okt = clamp(Math.floor(Math.log2(wl / (c * 1.6))), 1, 5);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const px = F.x0 + i * c, pz = F.z0 + j * c, q = ((px - x) * (px - x) + (pz - z) * (pz - z)) / (r * r); if (q >= 1) continue;
    const g = (1 - q) * (1 - q), k = j * w + i;
    if (mode === "raise") H[k] += str * 14 * dt * g;
    else if (mode === "lower") H[k] -= str * 14 * dt * g;
    else if (mode === "flatten") H[k] = lerp(H[k], target, clamp(str * 8 * dt * g, 0, 1));
    else if (mode === "smooth") H[k] = lerp(H[k], gl[k], clamp(str * 10 * dt * g, 0, 1));
    else if (mode === "noise") { const n = 1 - Math.abs(fbm(px / wl, pz / wl, 57, okt) * 2 - 1) * 2.2, f = (hash2(Math.round(px / c), Math.round(pz / c), 5) - 0.5) * c * 0.12; H[k] += ((n - 0.45) * wl * 0.05 + f) * str * dt * 0.55 * g; }   /* festes Muster aus Graten und Kerben: länger halten = schroffer */
    H[k] = clamp(H[k], -HM, HM);
  }
}

/* ---------- Erosion ----------
   Kein Zufallsregen mehr (bis v0.67 einzelne Tropfen): Je Bild wird für den ganzen Ausschnitt gerechnet, wie viel Wasser durch jeden Punkt läuft.
   1. Jeder Punkt verteilt sein Wasser auf die tieferen Nachbarn (steiler = mehr), von oben nach unten gesammelt → Einzugsgebiet A.
   2. Je mehr Wasser und je steiler, desto tiefer schneidet es ein (implizit gerechnet, bleibt auch bei großer Stärke stabil) → verzweigte Täler mit Graten dazwischen.
   3. Zu steile Talwände rutschen nach. 4. Wo es flach wird, bleibt ein Teil des Materials liegen → Schwemmfächer.
   Das läuft in drei Größen (4-, 2- und 1-faches Raster): große Täler, Seitentäler, feine Rinnen. Der Regler „grob“ verschiebt das Gewicht.
   o: str (Stärke), dt (s), grob 0…1, abl 0…1 (Ablagerung), see (Wasserspiegel in m, darunter passiert nichts) */
const NI = [-1, 0, 1, -1, 1, -1, 0, 1], NJ = [-1, -1, -1, 0, 0, 1, 1, 1], ND = [1.41421356, 1, 1.41421356, 1, 1, 1.41421356, 1, 1.41421356];
/* Rauschen je Rasterpunkt, gemerkt (Ring aus 512 × 512 Punkten je Größe): beim Halten kostet es nur einmal Zeit. Lenkt nur das Wasser, sonst laufen auf glatten Hängen alle Rinnen parallel zum Raster */
const RING = {};
function rausch(gx, gz, s) {
  const R = RING[s] || (RING[s] = { t: new Float64Array(262144).fill(NaN), v: new Float32Array(262144) }), k = (gz & 511) * 512 + (gx & 511), id = gx * 1048576 + gz;
  if (R.t[k] !== id) { R.t[k] = id; R.v[k] = (fbm(gx * 0.11, gz * 0.11, 91 + s, 3) - 0.5) * 2.6 + (hash2(gx, gz, 17 + s) - 0.5) * 0.3; } return R.v[k];
}
const PUF = {};
function puffer(n, s) { let B = PUF[s]; if (!B || B.n < n) { n = Math.ceil(n * 1.3); B = PUF[s] = { n: n, R: new Float32Array(n), key: new Uint16Array(n), ord: new Uint32Array(n), A: new Float32Array(n), Q: new Float32Array(n), M: new Float32Array(n), H: new Float32Array(n), D: new Float32Array(n), cnt: new Uint32Array(65537) }; } return B; }
const FW = new Float32Array(8);
/* eine Größe: ändert H in place. K = Stärke dieser Größe */
function lauf(P, H, M, w, d, c, gx0, gz0, s, K, tK, abl, tal, see) {
  const N = w * d, R = P.R, A = P.A, Q = P.Q, ord = P.ord, key = P.key, cnt = P.cnt; let lo = 1e9, hi = -1e9;
  for (let j = 0, k = 0; j < d; j++) for (let i = 0; i < w; i++, k++) { const h = R[k] = H[k] + rausch(gx0 + i, gz0 + j, s) * c * 0.5; if (h < lo) lo = h; if (h > hi) hi = h; A[k] = 1; Q[k] = 0; }
  if (hi - lo < 1e-3) return;
  { const f = 65535 / (hi - lo); cnt.fill(0); for (let k = 0; k < N; k++) { const v = key[k] = ((R[k] - lo) * f) | 0; cnt[v + 1]++; } for (let q = 1; q < 65537; q++) cnt[q] += cnt[q - 1]; for (let k = 0; k < N; k++) ord[cnt[key[k]]++] = k; }
  const innen = (k) => { const i = k % w; return i > 0 && i < w - 1 && k >= w && k < N - w; };
  for (let q = N - 1; q >= 0; q--) {
    const k = ord[q]; if (!innen(k) || H[k] <= see) continue; let sum = 0; const h = R[k], ky = key[k];
    for (let y = 0; y < 8; y++) { const m = k + NJ[y] * w + NI[y], g = key[m] < ky ? (h - R[m]) / ND[y] : 0; sum += FW[y] = g > 0 ? g * g : 0; }
    if (sum > 0) for (let y = 0; y < 8; y++) if (FW[y] > 0) A[k + NJ[y] * w + NI[y]] += A[k] * FW[y] / sum;
  }
  /* Einschneiden: von unten nach oben, jeder Punkt sieht schon die neue Höhe seines Abflusses */
  for (let q = 0; q < N; q++) {
    const k = ord[q]; if (M[k] <= 0 || !innen(k) || H[k] <= see) continue; const h = H[k]; let sum = 0, hr = 0, dd = 0;
    for (let y = 0; y < 8; y++) { const m = k + NJ[y] * w + NI[y], g = (h - H[m]) / ND[y]; if (g <= 0) continue; const f = g * g; sum += f; hr += f * Math.max(H[m], see); dd += f * ND[y]; }
    if (sum <= 0) continue; hr /= sum; dd = dd / sum * c; if (h <= hr) continue; const a = A[k] - 1.5; if (a <= 0) continue;
    const f = K * Math.sqrt(a) * Math.min(1, (h - hr) / dd * 2), e = (h - hr) * f / (1 + f) * M[k]; H[k] = h - e; Q[k] = e;
  }
  /* Hangrutsch: Wände steiler als tal geben nach */
  const t = tal * c; for (let q = N - 1; q >= 0; q--) {
    const k = ord[q]; if (M[k] <= 0 || !innen(k)) continue; let b = -1, bs = 0, bd = 1; const h = H[k];
    for (let y = 0; y < 8; y++) { const m = k + NJ[y] * w + NI[y], g = (h - H[m]) / ND[y]; if (g > bs) { bs = g; b = m; bd = ND[y]; } }
    if (b < 0 || M[b] <= 0) continue; const ex = h - H[b] - t * bd; if (ex > 0) { const e = ex * tK * M[k]; H[k] -= e; H[b] += e; }
  }
  /* Ablagern: was unten im Flachen ankommt, bleibt zum Teil liegen; Senken füllen sich */
  if (abl > 0) for (let q = N - 1; q >= 0; q--) {
    const k = ord[q]; let s0 = Q[k]; if (s0 <= 1e-6 || !innen(k)) continue; let sum = 0, up = 1e9, dn = 1e9; const h = R[k], ky = key[k];
    for (let y = 0; y < 8; y++) { const m = k + NJ[y] * w + NI[y], g = key[m] < ky ? (h - R[m]) / ND[y] : 0; sum += FW[y] = g > 0 ? g * g : 0; if (H[m] > H[k]) up = Math.min(up, H[m]); else dn = Math.min(dn, H[m]); }
    if (M[k] > 0 && up < 1e9) { const S = dn < 1e9 ? (H[k] - dn) / c : 0, g = clamp(1 - S / 0.35, 0, 1), e = Math.min(s0 * abl * 0.35 * g, (up - H[k]) * 0.5, c * 0.05) * M[k]; H[k] += e; s0 -= e; }
    if (sum > 0) for (let y = 0; y < 8; y++) if (FW[y] > 0) Q[k + NJ[y] * w + NI[y]] += s0 * FW[y] / sum;
  }
}
export function erosion(F, x, z, r, o) {
  const H = F.H, w = F.w, d = F.d, c = F.c, N = w * d, grob = clamp(o.grob, 0, 1), abl = clamp(o.abl, 0, 1), see = o.see == null ? -1e9 : o.see, kd = o.str * o.dt;
  const maske = (px, pz) => { const q = Math.sqrt((px - x) * (px - x) + (pz - z) * (pz - z)) / r, u = clamp((1 - q) / 0.55, 0, 1); return u * u * (3 - 2 * u); };
  const G = [[4, 0.15 + 1.25 * grob], [2, 0.45 + 0.35 * grob], [1, 1.0 - 0.8 * grob]], gx0 = Math.round(F.x0 / c), gz0 = Math.round(F.z0 / c), rc = r / c;
  for (const [s, g] of G) {
    if (rc / s < 3) continue;   /* Pinsel zu klein für diese Größe */
    const K = kd * g * 1.3, tal = Math.tan((s === 1 ? 50 : 42) * Math.PI / 180), tK = clamp(kd * 5, 0, 0.35);
    if (s === 1) { const P = puffer(N, 1), M = P.M; for (let j = 0, k = 0; j < d; j++) for (let i = 0; i < w; i++, k++) M[k] = F.V[k] ? maske(F.x0 + i * c, F.z0 + j * c) : 0; lauf(P, H, M, w, d, c, gx0, gz0, 1, K, tK, abl, tal, see); const g2 = clamp(kd * 1.1, 0, 0.15), Q = P.Q; Q.set(H); for (let j = 1; j < d - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (M[k] > 0) H[k] += ((Q[k - 1] + Q[k + 1] + Q[k - w] + Q[k + w]) / 4 - Q[k]) * g2 * M[k]; } continue; }   /* leicht verrunden: keine Zacken von Punkt zu Punkt */
    /* grobes Raster: liegt fest in der Welt (Vielfache von s), Höhe = Mittel, die Änderung kommt weich (kubisch) auf das feine Raster zurück */
    const a0 = Math.floor(gx0 / s) - 1, b0 = Math.floor(gz0 / s) - 1, W2 = Math.ceil((gx0 + w) / s) + 2 - a0, D2 = Math.ceil((gz0 + d) / s) + 2 - b0, P = puffer(W2 * D2, s), h2 = P.H, D = P.D, M = P.M, hs = s >> 1;
    for (let b = 0; b < D2; b++) for (let a = 0; a < W2; a++) { const ci = (a0 + a) * s - gx0, cj = (b0 + b) * s - gz0; let t = 0, q = 0; for (let v = -hs; v <= hs; v++) for (let u = -hs; u <= hs; u++) { const f = (Math.abs(u) === hs ? 0.5 : 1) * (Math.abs(v) === hs ? 0.5 : 1); t += f * H[clamp(cj + v, 0, d - 1) * w + clamp(ci + u, 0, w - 1)]; q += f; } const k = b * W2 + a; h2[k] = t / q; D[k] = h2[k]; M[k] = maske((a0 + a) * s * c, (b0 + b) * s * c); }
    lauf(P, h2, M, W2, D2, c * s, a0, b0, s, K, tK, abl, tal, see); for (let k = 0; k < W2 * D2; k++) D[k] = h2[k] - D[k];
    for (let j = 0, k = 0; j < d; j++) for (let i = 0; i < w; i++, k++) {
      if (!F.V[k]) continue; const fx = (gx0 + i) / s - a0, fz = (gz0 + j) / s - b0, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz; let t = 0;
      const u0 = (1 - u) * (1 - u) * (1 - u) / 6, u1 = (3 * u * u * u - 6 * u * u + 4) / 6, u3 = u * u * u / 6, u2 = 1 - u0 - u1 - u3, v0 = (1 - v) * (1 - v) * (1 - v) / 6, v1 = (3 * v * v * v - 6 * v * v + 4) / 6, v3 = v * v * v / 6, v2 = 1 - v0 - v1 - v3;
      for (let q = -1; q <= 2; q++) { const kz = (iz + q) * W2 + ix; t += (q < 0 ? v0 : q === 0 ? v1 : q === 1 ? v2 : v3) * (D[kz - 1] * u0 + D[kz] * u1 + D[kz + 1] * u2 + D[kz + 2] * u3); }
      H[k] += t;
    }
  }
  return true;
}
