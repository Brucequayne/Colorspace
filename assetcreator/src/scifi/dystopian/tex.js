// ===== scifi/dystopian/tex.js · Beton und rissige Bodenplatten für „Dystopian Brutalist“ (seit v0.35) =====
// Sichtbeton: Schalbretter, versetzte Tafeln, Ankerlöcher, Wasserläufer, Ausblühungen, Poren, Risse, wenig Rost. Neutral hell, die Farbe kommt aus den Vertex-Farben.
// Alles kachelt nahtlos: Rauschfelder sind periodisch, Zeichnungen laufen über die Ränder.
import { rng, clamp } from "ac/core.js";
import { CACHE, mk, normalFrom, wrapper, blot } from "ac/scifi/tex.js";

export const tile = { hull: 16, slab: 12 };
/* periodisches Rauschfeld: nx × ny Stützstellen über die ganze Kachel, weich interpoliert, Werte 0 … 1 */
function feld(seed, nx, ny) {
  const r = rng(seed), G = new Float32Array(nx * ny); for (let i = 0; i < G.length; i++) G[i] = r();
  return (u, v) => { const x = u * nx, y = v * ny; let i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); i = ((i % nx) + nx) % nx; j = ((j % ny) + ny) % ny; const k = (i + 1) % nx, l = (j + 1) % ny; return (G[j * nx + i] * (1 - a) + G[j * nx + k] * a) * (1 - b) + (G[l * nx + i] * (1 - a) + G[l * nx + k] * a) * b; };
}
/* Linienzug, der über die Ränder weiterläuft */
function linie(W, L, T, b, col) { const c = W.c, s = W.s; c.strokeStyle = col; c.lineWidth = b * s; c.lineJoin = "round"; for (let ox = -T; ox <= T; ox += T) for (let oy = -T; oy <= T; oy += T) { c.beginPath(); L.forEach((p, i) => (i ? c.lineTo((p[0] + ox) * s, (p[1] + oy) * s) : c.moveTo((p[0] + ox) * s, (p[1] + oy) * s))); c.stroke(); } }
const name = (k, wear, size, fein) => "dy" + k + Math.round(wear * 10) / 10 + "|" + size + (fein ? "|f" : "");
export const da = (wear, size, fein) => CACHE.has(name("b", wear, size, fein));

export function beton(wear, size, fein) {
  wear = Math.round(wear * 10) / 10; const key = name("b", wear, size, fein); if (CACHE.has(key)) return CACHE.get(key);
  const T = tile.hull, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(3311), px = T / size, P = [], ROW = [1.5, 1.1, 2.2, 1.5, 0.9, 2.6, 1.3, 1.9, 1.5, 1.5], Y = []; A.cT = T;
  /* Tafeln: Lagen unterschiedlicher Höhe, Stöße versetzt */
  let y = 0; ROW.forEach((h) => { Y.push(y); let sum = 0, x = r() * 4; const ws = []; while (sum < T - 2.6) { const w = Math.min(T - sum, 2.2 + r() * r() * 6.4); ws.push(w); sum += w; } if (sum < T) ws[ws.length - 1] += T - sum; ws.forEach((w) => { P.push([x % T, y, w, h, 0.9 + r() * 0.16, r()]); x += w; }); y += h; });
  A.rect(0, 0, T, T, "rgb(196,193,186)"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  P.forEach((q) => { const g = q[4]; A.rect(q[0], q[1], q[2], q[3], "rgb(" + [234 * g, (230 + q[5] * 3) * g, (221 + q[5] * 5) * g].map((v) => Math.min(255, Math.round(v))).join(",") + ")"); const e = Math.round(143 + r() * 18); H.rect(q[0], q[1], q[2], q[3], "rgb(" + e + "," + e + "," + e + ")"); });
  /* Rauschen je Bildpunkt: Wolken, Schalbretter mit Maserung, Poren, Wasserläufer unter jedem Lagenstoß */
  const ctx = cv.getContext("2d", { willReadFrequently: true }), im = ctx.getImageData(0, 0, size, size), d = im.data, hx = hc.getContext("2d"), hi = hx.getImageData(0, 0, size, size), e = hi.data;
  const N1 = feld(11, 5, 4), N2 = feld(12, 14, 13), N3 = feld(13, 46, 44), N4 = feld(14, 190, 180), M1 = feld(15, 30, 330), M2 = feld(16, 90, 640), S1 = feld(17, 70, 5), S2 = feld(18, 230, 7), S3 = feld(19, 24, 3), PO = feld(20, 420, 420), BR = 0.16, brett = Math.round(T / BR), BT = Array.from({ length: brett }, () => r()), fall = (dy, l) => Math.exp(-dy / l);
  const lage = new Int16Array(size); for (let j = 0; j < size; j++) { const m = (j + 0.5) * px; let k = 0; while (k + 1 < Y.length && Y[k + 1] <= m) k++; lage[j] = k; }
  for (let j = 0; j < size; j++) {
    const v = (j + 0.5) / size, m = v * T, k = lage[j], dy = m - Y[k], dv = dy + ROW[(k + ROW.length - 1) % ROW.length], bi = Math.floor(m / BR) % brett, bt = BT[bi], bf = m / BR - Math.floor(m / BR), nut = bf < 0.09 ? 1 : 0;
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size, o = (j * size + i) * 4, a = N1(u, v), b = N2(u, v), c = N3(u, v), f = N4(u, v), ma = M1(u, v), mb = fein ? M2(u, v) : 0.5;
      let g = 1 + (a - 0.5) * (0.16 + wear * 0.16) + (b - 0.5) * (0.1 + wear * 0.14) + (c - 0.5) * 0.12 + (f - 0.5) * 0.1 + (bt - 0.5) * 0.07 + (ma - 0.5) * 0.08 + (mb - 0.5) * 0.07 - nut * 0.055;
      /* Läufer */
      const s0 = S1(u, k * 0.2 + 0.05) * 0.6 + S2(u, k * 0.14 + 0.02) * 0.4, s1 = S1(u, k * 0.2 - 0.15 + 1) * 0.6 + S2(u, k * 0.14 + 0.88) * 0.4, l0 = 0.5 + S3(u, 0.2) * 2.6; let s = Math.max(0, s0 - 0.5) * 2.2 * fall(dy, l0) + Math.max(0, s1 - 0.55) * 1.4 * fall(dv, l0 * 1.2); s *= (0.12 + wear * 0.62) * Math.max(0, a * 0.9 + b * 0.9 - 0.42);
      const weiss = Math.max(0, S2(u, k * 0.14 + 0.5) - 0.74) * 2.4 * fall(dy, 0.9) * wear * (0.4 + c), nass = Math.max(0, a * 0.6 + b * 0.4 - 0.6) * wear * 1.1; g *= 1 - Math.min(0.5, s) - Math.min(0.2, nass); const po = PO(u, v), loch = po > 0.93 && b > 0.35 ? 1 : 0; if (loch) g *= 0.72;
      d[o] = clamp(d[o] * g + weiss * 60, 0, 255); d[o + 1] = clamp(d[o + 1] * g * (1 + nass * 0.05) + weiss * 60, 0, 255); d[o + 2] = clamp(d[o + 2] * g * (1 - s * 0.1) + weiss * 58, 0, 255);
      e[o] = e[o + 1] = e[o + 2] = clamp(e[o] + (bt - 0.5) * 16 - nut * 26 + (ma - 0.5) * 16 + (mb - 0.5) * 14 + (f - 0.5) * 20 + (c - 0.5) * 12 - loch * 60, 0, 255);
    }
  }
  ctx.putImageData(im, 0, 0); hx.putImageData(hi, 0, 0);
  /* Stöße: dunkler Schatten, ausgebrochene Kanten */
  const fu = Math.max(px * 1.5, 0.026); P.forEach((q) => {
    A.rect(q[0], q[1], q[2], fu, "rgba(24,22,20,0.62)"); A.rect(q[0], q[1], fu, q[3], "rgba(24,22,20,0.5)"); A.rect(q[0], q[1] + fu, q[2], fu * 0.8, "rgba(255,252,244,0.12)"); H.rect(q[0], q[1], q[2], fu * 1.3, "rgb(38,38,38)"); H.rect(q[0], q[1], fu * 1.2, q[3], "rgb(44,44,44)");
    const n = Math.round((1 + q[2] * 0.7) * (0.4 + wear)); for (let i = 0; i < n; i++) { const a = 0.04 + r() * 0.16, b = 0.03 + r() * 0.07, x = q[0] + r() * q[2]; A.rect(x, q[1] - b * 0.4, a, b, r() < 0.6 ? "rgba(36,33,30,0.5)" : "rgba(228,222,208,0.35)"); H.rect(x, q[1] - b * 0.4, a, b, "rgb(70,70,70)"); }
    /* Ankerlöcher */
    if (q[3] > 1.2 && q[5] < 0.7) { const nx = Math.max(2, Math.round(q[2] / 1.25)); for (let i = 0; i < nx; i++) [0.22, 0.78].forEach((t) => { const x = q[0] + q[2] * (i + 0.5) / nx, yy = q[1] + q[3] * t, s = Math.max(px * 2, 0.045); A.rect(x - s / 2, yy - s / 2, s, s, "rgba(20,18,16,0.72)"); H.rect(x - s / 2, yy - s / 2, s, s, "rgb(24,24,24)"); if (wear > 0.2 && r() < 0.4) A.rep(x - s * 0.35, yy, s * 0.7, 0.3 + r() * 0.7, (a, b, w, h) => { const G = A.c.createLinearGradient(0, b, 0, b + h); G.addColorStop(0, "rgba(58,44,32,0.34)"); G.addColorStop(1, "rgba(58,44,32,0)"); A.c.fillStyle = G; A.c.fillRect(a, b, w, h); }); }); }
  });
  /* geflickte Stellen, Rostfahnen, Risse */
  for (let i = 0; i < 5 + 9 * wear; i++) { const q = P[Math.floor(r() * P.length)], w = 0.3 + r() * 1.1, h = 0.25 + r() * 0.6, x = q[0] + r() * Math.max(0.1, q[2] - w), yy = q[1] + r() * Math.max(0.1, q[3] - h); A.rect(x, yy, w, h, r() < 0.5 ? "rgba(214,210,200,0.24)" : "rgba(60,57,52,0.22)"); H.rect(x, yy, w, h, "rgba(170,170,170,0.5)"); }
  for (let i = 0; i < 16 * wear; i++) { const x = r() * T, yy = r() * T, w = 0.04 + r() * 0.12, l = 0.7 + r() * 2.2; A.rep(x, yy, w, l, (a, b, e2, f) => { const G = A.c.createLinearGradient(0, b, 0, b + f); G.addColorStop(0, "rgba(112,58,30,0.5)"); G.addColorStop(1, "rgba(112,58,30,0)"); A.c.fillStyle = G; A.c.fillRect(a, b, e2, f); }); }
  const riss = (n, al) => { for (let i = 0; i < n; i++) { let x = r() * T, yy = r() * T, w = r() * 6.28; const L = [[x, yy]], m = 8 + Math.floor(r() * 22); for (let k = 0; k < m; k++) { const l = 0.06 + r() * 0.12; x += Math.cos(w) * l; yy += Math.sin(w) * l; w += (r() - 0.5) * 1.3; L.push([x, yy]); } linie(A, L, T, Math.max(px * 1.1, 0.011), "rgba(20,18,16," + al + ")"); linie(H, L, T, Math.max(px * 1.6, 0.016), "rgb(56,56,56)"); } }; riss(Math.round((fein ? 26 : 14) * wear), 0.5);
  blot(A, r, Math.round(16 * wear), "34,33,31", 0.2, 1.8); blot(A, r, Math.round(8 * wear), "206,202,190", 0.14, 1.3); blot(A, r, Math.round(9 * wear * wear), "62,72,44", 0.2, 1.1);
  const o = { map: cv, normal: normalFrom(hc, size / 1024 * 2.6), wrap: "repeat", nscale: fein ? 0.5 : 0.8 }; CACHE.set(key, o); return o;
}

/* Boden: große Betonplatten, gerissen, Moos und Dreck in den Fugen */
export function platten(wear, size, fein) {
  wear = Math.round(wear * 10) / 10; const key = name("s", wear, size, fein); if (CACHE.has(key)) return CACHE.get(key);
  const T = tile.slab, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(7003), px = T / size, P = []; A.cT = T; A.rect(0, 0, T, T, "#dcd8cd"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  for (let j = 0; j < 4; j++) { const z = j * 3; let x = r() * 3, s = 0; const ws = [[3, 3, 6], [4, 4, 4], [6, 3, 3], [2, 4, 6]][j]; ws.forEach((w) => { P.push([(x + s) % T, z, w, 3]); s += w; }); }
  P.forEach((q) => { const g = 0.88 + r() * 0.18, h = Math.round(138 + r() * 26); A.rect(q[0], q[1], q[2], q[3], "rgb(" + [226, 221, 209].map((v) => Math.round(v * g)).join(",") + ")"); H.rect(q[0], q[1], q[2], q[3], "rgb(" + h + "," + h + "," + h + ")"); });
  const ctx = cv.getContext("2d", { willReadFrequently: true }), im = ctx.getImageData(0, 0, size, size), d = im.data, hx = hc.getContext("2d"), hi = hx.getImageData(0, 0, size, size), e = hi.data, N1 = feld(31, 6, 6), N2 = feld(32, 20, 21), N3 = feld(33, 80, 82), N4 = feld(34, 300, 300);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const u = (i + 0.5) / size, v = (j + 0.5) / size, o = (j * size + i) * 4, a = N1(u, v), b = N2(u, v), c = N3(u, v), f = N4(u, v), nass = Math.max(0, a * 0.55 + b * 0.45 - 0.56) * (0.4 + wear * 1.2), g = (1 + (a - 0.5) * 0.3 + (b - 0.5) * 0.26 + (c - 0.5) * 0.2 + (f - 0.5) * 0.22) * (1 - Math.min(0.5, nass)); d[o] = clamp(d[o] * g, 0, 255); d[o + 1] = clamp(d[o + 1] * g, 0, 255); d[o + 2] = clamp(d[o + 2] * g, 0, 255); e[o] = e[o + 1] = e[o + 2] = clamp(e[o] + (c - 0.5) * 30 + (f - 0.5) * 44, 0, 255); }
  ctx.putImageData(im, 0, 0); hx.putImageData(hi, 0, 0); const fu = 0.05;
  P.forEach((q) => { [[q[0], q[1], q[2], fu], [q[0], q[1], fu, q[3]]].forEach((s, k) => { A.rect(s[0], s[1], s[2], s[3], "rgba(26,25,20,0.72)"); H.rect(s[0], s[1], s[2], s[3], "rgb(34,34,34)"); const l = k ? s[3] : s[2], n = Math.round(l * 5 * wear); for (let i = 0; i < n; i++) { const t = r() * l, g = 0.05 + r() * 0.2, h = 0.04 + r() * 0.12; A.rect(s[0] + (k ? -h * 0.4 : t), s[1] + (k ? t : -h * 0.4), k ? h : g, k ? g : h, r() < 0.62 ? "rgba(66,78,40,0.5)" : "rgba(40,36,30,0.5)"); } }); });
  for (let i = 0; i < 9 + 16 * wear; i++) { let x = r() * T, y = r() * T, w = r() * 6.28; const L = [[x, y]], m = 10 + Math.floor(r() * 26); for (let k = 0; k < m; k++) { const l = 0.08 + r() * 0.2; x += Math.cos(w) * l; y += Math.sin(w) * l; w += (r() - 0.5) * 1.2; L.push([x, y]); } linie(A, L, T, Math.max(px * 1.4, 0.02), "rgba(22,20,17,0.72)"); linie(H, L, T, Math.max(px * 2, 0.026), "rgb(38,38,38)"); }
  blot(A, r, Math.round(10 * wear), "58,68,38", 0.26, 1.0); blot(A, r, 8, "30,28,25", 0.2, 1.5);
  const o = { map: cv, normal: normalFrom(hc, size / 1024 * 2.4), wrap: "repeat", nscale: 0.9 }; CACHE.set(key, o); return o;
}
