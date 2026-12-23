// ARCHIV für einen späteren Wüsten-Style, wird nicht geladen. Siehe wohnhaus_bungalow.js
// ===== scifi/tex.js · Kacheltexturen für die Sci-Fi-Gebäude (seit v0.3) =====
// Die Texturen sind neutral hell. Die Farbe kommt aus den Vertex-Farben (Textur × Farbe), deshalb reicht EINE Hüllen-Textur für alle Farbwelten.
// Jede Kachel wiederholt sich nahtlos (alles wird mit Versatz ±Breite/±Höhe gezeichnet). TILE = Weltgröße einer Kachel in Metern.
import { rng, clamp } from "ac/core.js";

export const TILE = { hull: 10, slab: 8 };
const CACHE = new Map();
const mk = (n) => { const c = document.createElement("canvas"); c.width = c.height = n; return c; };

/* Höhenbild → Normal-Map (OpenGL-Richtung wie glTF: Grün = oben im Bild) */
function normalFrom(hc, k) {
  const n = hc.width, src = hc.getContext("2d").getImageData(0, 0, n, n).data, out = mk(n), ctx = out.getContext("2d"), img = ctx.createImageData(n, n), d = img.data;
  const H = (x, y) => src[(((y + n) % n) * n + ((x + n) % n)) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let nx = (H(x - 1, y) - H(x + 1, y)) / 255 * k, ny = (H(x, y + 1) - H(x, y - 1)) / 255 * k; const l = 1 / Math.hypot(nx, ny, 1); const i = (y * n + x) * 4;
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return out;
}
function grain(cv, amt, seed) {
  const ctx = cv.getContext("2d"), img = ctx.getImageData(0, 0, cv.width, cv.height), d = img.data, r = rng(seed);
  for (let i = 0; i < d.length; i += 4) { const k = 1 + (r() - 0.5) * amt; d[i] = clamp(d[i] * k, 0, 255); d[i + 1] = clamp(d[i + 1] * k, 0, 255); d[i + 2] = clamp(d[i + 2] * k, 0, 255); }
  ctx.putImageData(img, 0, 0);
}
/* Zeichenfläche in Metern, die über die Ränder hinaus wiederholt */
function wrapper(cv, T) {
  const c = cv.getContext("2d"), s = cv.width / T;
  const rep = (x, y, w, h, f) => { for (let ox = -T; ox <= T; ox += T) for (let oy = -T; oy <= T; oy += T) if (x + ox < T && x + ox + w > 0 && y + oy < T && y + oy + h > 0) f((x + ox) * s, (y + oy) * s, w * s, h * s); };
  return { c: c, s: s, rep: rep, rect: (x, y, w, h, col) => rep(x, y, w, h, (a, b, e, f) => { c.fillStyle = col; c.fillRect(a, b, e, f); }) };
}
function blot(W, r, n, col, al, big) {
  for (let i = 0; i < n; i++) {
    const R = (0.3 + r() * 1.2) * big, x = r() * W.cT, y = r() * W.cT;
    W.rep(x - R, y - R, R * 2, R * 2, (a, b, w, h) => { const g = W.c.createRadialGradient(a + w / 2, b + h / 2, 0, a + w / 2, b + h / 2, w / 2); g.addColorStop(0, "rgba(" + col + "," + al + ")"); g.addColorStop(1, "rgba(" + col + ",0)"); W.c.fillStyle = g; W.c.fillRect(a, b, w, h); });
  }
}

/* Hüllenplatten: unregelmäßige Platten mit Fugen, Klappen, Schlitzen, Nieten, Laufspuren. wear 0 … 1 = Verschmutzung */
export function hullTex(wear, size) {
  wear = Math.round(wear * 10) / 10; const key = "h" + wear + "|" + size; if (CACHE.has(key)) return CACHE.get(key);
  const T = TILE.hull, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(7741), px = T / size; A.cT = T;
  A.rect(0, 0, T, T, "#e9e7e3"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  const seam = Math.max(px * 1.6, 0.022), P = [];
  const rows = [1.5, 2.25, 1.0, 1.75, 1.25, 2.25]; let y = 0;
  rows.forEach((h) => {
    let x = r() * 3; const x0 = x; const ws = []; let sum = 0; while (sum < T - 1.2) { const w = Math.min(T - sum, 1.1 + Math.floor(r() * 5) * 0.65); ws.push(w); sum += w; } if (sum < T) ws[ws.length - 1] += T - sum;
    ws.forEach((w) => { if (h > 1.7 && r() < 0.38) { const k = 0.35 + r() * 0.3; P.push([x, y, w, h * k], [x, y + h * k, w, h * (1 - k)]); } else P.push([x, y, w, h]); x += w; });
    y += h; void x0;
  });
  P.forEach((q) => {
    const g = 0.93 + r() * 0.1, warm = (r() - 0.5) * 0.03, c = [233 * g * (1 + warm), 231 * g, 227 * g * (1 - warm)].map((v) => Math.round(clamp(v, 0, 255)));
    A.rect(q[0], q[1], q[2], q[3], "rgb(" + c.join(",") + ")"); const hh = Math.round(146 + r() * 14); H.rect(q[0], q[1], q[2], q[3], "rgb(" + hh + "," + hh + "," + hh + ")");
  });
  /* Fugen: dunkle Linie, darunter eine helle Kante */
  P.forEach((q) => {
    A.rect(q[0], q[1], q[2], seam, "rgba(44,40,36,0.62)"); A.rect(q[0], q[1], seam, q[3], "rgba(44,40,36,0.55)");
    A.rect(q[0] + seam, q[1] + seam, q[2] - seam, seam * 0.7, "rgba(255,255,255,0.32)");
    H.rect(q[0], q[1], q[2], seam, "rgb(48,48,48)"); H.rect(q[0], q[1], seam, q[3], "rgb(48,48,48)");
  });
  /* Klappen, Schlitze, Nieten */
  P.forEach((q) => {
    const k = r(), m = 0.18, w = q[2], h = q[3];
    if (w > 1.4 && h > 0.9 && k < 0.3) {   /* Wartungsklappe */
      const a = 0.45 + r() * 0.5, b = 0.35 + r() * 0.4, x = q[0] + m + r() * (w - a - 2 * m), yy = q[1] + m + r() * Math.max(0, h - b - 2 * m);
      A.rect(x, yy, a, b, "rgba(60,55,50,0.10)"); [[x, yy, a, seam * 0.8], [x, yy + b, a, seam * 0.8], [x, yy, seam * 0.8, b], [x + a, yy, seam * 0.8, b]].forEach((e) => { A.rect(e[0], e[1], e[2], e[3], "rgba(40,36,32,0.5)"); H.rect(e[0], e[1], e[2], e[3], "rgb(70,70,70)"); });
    } else if (w > 1.2 && k < 0.44) {   /* Lüftungsschlitze */
      const a = 0.5 + r() * 0.5, x = q[0] + m + r() * (w - a - 2 * m), yy = q[1] + h * 0.3; for (let i = 0; i < 4; i++) { A.rect(x, yy + i * 0.085, a, 0.035, "rgba(28,26,24,0.72)"); H.rect(x, yy + i * 0.085, a, 0.035, "rgb(60,60,60)"); }
    }
    if (r() < 0.55) for (let x = q[0] + 0.12; x < q[0] + w - 0.06; x += 0.42) { A.rect(x, q[1] + 0.07, 0.03, 0.03, "rgba(50,46,42,0.4)"); H.rect(x, q[1] + 0.07, 0.035, 0.035, "rgb(205,205,205)"); }
  });
  /* Verwitterung: Laufspuren unter den Fugen, Flecken, Abplatzer */
  if (wear > 0) {
    const n = Math.round(170 * wear);
    for (let i = 0; i < n; i++) {
      const q = P[Math.floor(r() * P.length)], w = 0.03 + r() * 0.16, x = q[0] + r() * q[2], l = 0.4 + r() * 2.4, al = (0.08 + r() * 0.2) * (0.5 + wear * 0.7), c = r() < 0.6 ? "72,60,48" : "50,48,46";
      A.rep(x, q[1], w, l, (a, b, e, f) => { const g = A.c.createLinearGradient(0, b, 0, b + f); g.addColorStop(0, "rgba(" + c + "," + al + ")"); g.addColorStop(1, "rgba(" + c + ",0)"); A.c.fillStyle = g; A.c.fillRect(a, b, e, f); });
    }
    blot(A, r, Math.round(26 * wear), "88,74,58", 0.16, 1.5); blot(A, r, Math.round(10 * wear), "255,252,244", 0.14, 1.2);
    for (let i = 0; i < 90 * wear; i++) { const q = P[Math.floor(r() * P.length)], e = r() < 0.5; A.rect(q[0] + (e ? r() * q[2] : seam), q[1] + (e ? seam : r() * q[3]), 0.03 + r() * 0.12, 0.02 + r() * 0.05, r() < 0.6 ? "rgba(70,62,54,0.55)" : "rgba(255,255,255,0.4)"); }
  }
  grain(cv, 0.05, 99);
  const o = { map: cv, normal: normalFrom(hc, size / 1024 * 2.2), wrap: "repeat", nscale: 0.8 }; CACHE.set(key, o); return o;
}

/* Bodenplatten für Höfe, Plätze, Vorfelder */
export function slabTex(wear, size) {
  wear = Math.round(wear * 10) / 10; const key = "s" + wear + "|" + size; if (CACHE.has(key)) return CACHE.get(key);
  const T = TILE.slab, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(5519), s = 0.03; A.cT = T;
  A.rect(0, 0, T, T, "#dcd9d2"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 2, y = j * 2, cut = r(), Q = cut < 0.5 ? [[x, y, 2, 2]] : cut < 0.75 ? [[x, y, 1, 2], [x + 1, y, 1, 2]] : [[x, y, 2, 1], [x, y + 1, 2, 1]];
    Q.forEach((q) => { const g = 0.9 + r() * 0.13, h = Math.round(144 + r() * 14); A.rect(q[0], q[1], q[2], q[3], "rgb(" + [222, 218, 210].map((v) => Math.round(clamp(v * g, 0, 255))).join(",") + ")"); H.rect(q[0], q[1], q[2], q[3], "rgb(" + h + "," + h + "," + h + ")");
      [[q[0], q[1], q[2], s], [q[0], q[1], s, q[3]]].forEach((e) => { A.rect(e[0], e[1], e[2], e[3], "rgba(50,45,40,0.5)"); H.rect(e[0], e[1], e[2], e[3], "rgb(60,60,60)"); }); });
    if (r() < 0.12) for (let k = 0; k < 6; k++) { A.rect(x + 0.6, y + 0.5 + k * 0.17, 0.8, 0.07, "rgba(24,22,20,0.7)"); H.rect(x + 0.6, y + 0.5 + k * 0.17, 0.8, 0.07, "rgb(50,50,50)"); }
  }
  blot(A, r, 8 + Math.round(24 * wear), "84,72,58", 0.10 + 0.1 * wear, 1.4); blot(A, r, 6, "255,250,240", 0.12, 1.4); grain(cv, 0.08, 31);
  const o = { map: cv, normal: normalFrom(hc, size / 1024 * 1.8), wrap: "repeat", nscale: 0.7 }; CACHE.set(key, o); return o;
}
