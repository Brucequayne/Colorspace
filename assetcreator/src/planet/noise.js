// ===== planet/noise.js · Rauschen für den Planet Creator (seit v0.23) =====
// Alles auf Punkten im Raum (x, y, z), nicht auf Bildern: Die Kugel hat darum keine Naht und keine Pole-Verzerrung.
// Gradient-Rauschen (Perlin), fBm-Varianten, Voronoi (F1, Kanten, Zellen, Krater), Ziegel und Wellen wie die Texturen in Blender.

/* Zufalls-Tabelle je Startwert */
export function makeNoise(seed) {
  const perm = new Uint8Array(512); const p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
  let s = (seed | 0) * 2654435761 + 12345; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const seedH = Math.imul(seed | 0, 0x9E3779B1) | 0;
  const G = new Float32Array(48); [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [-1, 1, 0], [0, -1, 1], [0, -1, -1]].forEach((g, i) => { G[i * 3] = g[0]; G[i * 3 + 1] = g[1]; G[i * 3 + 2] = g[2]; });
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  /* Perlin-Rauschen, Ergebnis etwa −1 … 1 */
  function n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255, u = fade(x), v = fade(y), w = fade(z);
    const A = perm[xi] + yi, AA = perm[A] + zi, AB = perm[A + 1] + zi, B = perm[xi + 1] + yi, BA = perm[B] + zi, BB = perm[B + 1] + zi;
    const gd = (h, dx, dy, dz) => { const k = (h & 15) * 3; return G[k] * dx + G[k + 1] * dy + G[k + 2] * dz; };
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(gd(perm[AA], x, y, z), gd(perm[BA], x - 1, y, z), u), l(gd(perm[AB], x, y - 1, z), gd(perm[BB], x - 1, y - 1, z), u), v),
      l(l(gd(perm[AA + 1], x, y, z - 1), gd(perm[BA + 1], x - 1, y, z - 1), u), l(gd(perm[AB + 1], x, y - 1, z - 1), gd(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w) * 1.15;
  }
  /* fBm-Varianten, Ergebnis 0 … 1 (grob). v: 0 fBm, 1 ridged (Fraktal-Gebirge), 2 billow (Wolken) */
  function fbm(x, y, z, oct, gain, v) {
    let a = 1, f = 1, sum = 0, nrm = 0, prev = 1;
    for (let i = 0; i < oct; i++) {
      let n = n3(x * f + i * 19.19, y * f + i * 7.7, z * f + i * 3.3);
      if (v === 1) { n = 1 - Math.abs(n); n *= n; n *= prev; prev = Math.min(1, n * 1.6); sum += n * a; }
      else if (v === 2) sum += (Math.abs(n) * 2 - 0.5) * a;
      else sum += n * a;
      nrm += a; a *= gain; f *= 2.02;
    }
    sum /= nrm || 1;
    if (v === 1) return Math.min(1, Math.max(0, sum * 1.15));
    return Math.min(1, Math.max(0, sum * 0.5 + 0.5 + (v === 2 ? 0 : 0.03)));
  }
  /* Hash auf ganzzahlige Zellen → 0 … 1 */
  const hs = (x, y, z, k) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(k + 1, 1274126177) ^ seedH; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const vo = { f1: 0, f2: 0, id: 0, r: 0 };
  /* Voronoi: kürzester und zweitkürzester Abstand, Zellnummer (0…1), Zellgröße (für Krater) */
  function voronoi(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d1 = 9, d2 = 9, id = 0, rr = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = X + i, cy = Y + j, cz = Z + k, dx = cx + hs(cx, cy, cz, 0) * 0.9 + 0.05 - x, dy = cy + hs(cx, cy, cz, 1) * 0.9 + 0.05 - y, dz = cz + hs(cx, cy, cz, 2) * 0.9 + 0.05 - z, d = dx * dx + dy * dy + dz * dz;
      if (d < d1) { d2 = d1; d1 = d; id = hs(cx, cy, cz, 3); rr = hs(cx, cy, cz, 4); } else if (d < d2) d2 = d;
    }
    vo.f1 = Math.sqrt(d1); vo.f2 = Math.sqrt(d2); vo.id = id; vo.r = rr; return vo;
  }
  return { n3: n3, fbm: fbm, voronoi: voronoi, hs: hs };
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a || 1e-9))); return t * t * (3 - 2 * t); };
