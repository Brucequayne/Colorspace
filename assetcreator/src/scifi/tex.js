// ===== scifi/tex.js · Kacheltexturen für die Sci-Fi-Gebäude (seit v0.3) =====
// Die Texturen sind neutral hell. Die Farbe kommt aus den Vertex-Farben (Textur × Farbe), deshalb reicht EINE Hüllen-Textur für alle Farbwelten.
// Jede Kachel wiederholt sich nahtlos (alles wird mit Versatz ±Breite/±Höhe gezeichnet). TILE = Weltgröße einer Kachel in Metern.
import { rng, clamp } from "ac/core.js";

export const TILE = { hull: 14, slab: 8 };
export const CACHE = new Map();
export const mk = (n) => { const c = document.createElement("canvas"); c.width = c.height = n; return c; };

/* Höhenbild → Normal-Map (OpenGL-Richtung wie glTF: Grün = oben im Bild) */
export function normalFrom(hc, k) {
  const n = hc.width, src = hc.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, n, n).data, out = mk(n), ctx = out.getContext("2d"), img = ctx.createImageData(n, n), d = img.data;
  const H = (x, y) => src[(((y + n) % n) * n + ((x + n) % n)) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let nx = (H(x - 1, y) - H(x + 1, y)) / 255 * k, ny = (H(x, y + 1) - H(x, y - 1)) / 255 * k; const l = 1 / Math.hypot(nx, ny, 1); const i = (y * n + x) * 4;
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return out;
}
export function grain(cv, amt, seed) {
  const ctx = cv.getContext("2d"), img = ctx.getImageData(0, 0, cv.width, cv.height), d = img.data, r = rng(seed);
  for (let i = 0; i < d.length; i += 4) { const k = 1 + (r() - 0.5) * amt; d[i] = clamp(d[i] * k, 0, 255); d[i + 1] = clamp(d[i + 1] * k, 0, 255); d[i + 2] = clamp(d[i + 2] * k, 0, 255); }
  ctx.putImageData(img, 0, 0);
}
/* Zeichenfläche in Metern, die über die Ränder hinaus wiederholt */
export function wrapper(cv, T) {
  const c = cv.getContext("2d"), s = cv.width / T;
  const rep = (x, y, w, h, f) => { for (let ox = -T; ox <= T; ox += T) for (let oy = -T; oy <= T; oy += T) if (x + ox < T && x + ox + w > 0 && y + oy < T && y + oy + h > 0) f((x + ox) * s, (y + oy) * s, w * s, h * s); };
  return { c: c, s: s, rep: rep, rect: (x, y, w, h, col) => rep(x, y, w, h, (a, b, e, f) => { c.fillStyle = col; c.fillRect(a, b, e, f); }) };
}
export function blot(W, r, n, col, al, big) {
  for (let i = 0; i < n; i++) {
    const R = (0.3 + r() * 1.2) * big, x = r() * W.cT, y = r() * W.cT;
    W.rep(x - R, y - R, R * 2, R * 2, (a, b, w, h) => { const g = W.c.createRadialGradient(a + w / 2, b + h / 2, 0, a + w / 2, b + h / 2, w / 2); g.addColorStop(0, "rgba(" + col + "," + al + ")"); g.addColorStop(1, "rgba(" + col + ",0)"); W.c.fillStyle = g; W.c.fillRect(a, b, w, h); });
  }
}

/* Ist die Hüllen-Textur schon fertig gezeichnet? (Vorschau beim Ziehen nimmt sonst die schnelle) */
export const hullDa = (wear, size, fein) => CACHE.has("h" + Math.round(wear * 10) / 10 + "|" + size + (fein ? "|f" : ""));
/* Hüllenplatten: unregelmäßige Platten mit Fugen, Klappen, Schlitzen, Nieten, Laufspuren. wear 0 … 1 = Verschmutzung */
export function hullTex(wear, size, fein) {   /* fein (v0.34, Detailgrad Hoch): zusätzliche dünne Teilfugen, Schraubenreihen, kleine Klappen, feine Kratzer. Eigener Zufallsstrom, ohne fein bleibt das Bild gleich */
  wear = Math.round(wear * 10) / 10; const key = "h" + wear + "|" + size + (fein ? "|f" : ""); if (CACHE.has(key)) return CACHE.get(key);
  const T = TILE.hull, cv = mk(size), hc = mk(size), A = wrapper(cv, T), H = wrapper(hc, T), r = rng(7741), px = T / size; A.cT = T;
  A.rect(0, 0, T, T, "#e9e7e3"); H.rect(0, 0, T, T, "rgb(150,150,150)");
  const seam = Math.max(px * 1.6, 0.022), P = [];
  const rows = [3.0, 4.5, 2.0, 4.5];   /* große, ruhige Platten (Noahs Referenzbild), wenig Kleinteile */ let y = 0;
  rows.forEach((h) => {
    let x = r() * 3; const x0 = x; const ws = []; let sum = 0; while (sum < T - 2.4) { const w = Math.min(T - sum, 2.8 + Math.floor(r() * 5) * 0.95); ws.push(w); sum += w; } if (sum < T) ws[ws.length - 1] += T - sum;
    ws.forEach((w) => { if (h > 4 && r() < 0.3) { const k = 0.35 + r() * 0.3; P.push([x, y, w, h * k], [x, y + h * k, w, h * (1 - k)]); } else P.push([x, y, w, h]); x += w; });
    y += h; void x0;
  });
  P.forEach((q) => {
    const g = 0.965 + r() * 0.055, warm = (r() - 0.5) * 0.03, c = [233 * g * (1 + warm), 231 * g, 227 * g * (1 - warm)].map((v) => Math.round(clamp(v, 0, 255)));
    A.rect(q[0], q[1], q[2], q[3], "rgb(" + c.join(",") + ")"); const hh = Math.round(146 + r() * 14); H.rect(q[0], q[1], q[2], q[3], "rgb(" + hh + "," + hh + "," + hh + ")");
  });
  /* Fugen: dunkle Linie, darunter eine helle Kante */
  P.forEach((q) => {
    A.rect(q[0], q[1], q[2], seam, "rgba(44,40,36,0.46)"); A.rect(q[0], q[1], seam, q[3], "rgba(44,40,36,0.42)");
    A.rect(q[0] + seam, q[1] + seam, q[2] - seam, seam * 0.7, "rgba(255,255,255,0.32)");
    H.rect(q[0], q[1], q[2], seam, "rgb(48,48,48)"); H.rect(q[0], q[1], seam, q[3], "rgb(48,48,48)");
  });
  /* Klappen, Schlitze, Nieten */
  P.forEach((q) => {
    const k = r(), m = 0.18, w = q[2], h = q[3];
    if (w > 1.4 && h > 0.9 && k < 0.2) {   /* Wartungsklappe */
      const a = 0.45 + r() * 0.5, b = 0.35 + r() * 0.4, x = q[0] + m + r() * (w - a - 2 * m), yy = q[1] + m + r() * Math.max(0, h - b - 2 * m);
      A.rect(x, yy, a, b, "rgba(60,55,50,0.10)"); [[x, yy, a, seam * 0.8], [x, yy + b, a, seam * 0.8], [x, yy, seam * 0.8, b], [x + a, yy, seam * 0.8, b]].forEach((e) => { A.rect(e[0], e[1], e[2], e[3], "rgba(40,36,32,0.5)"); H.rect(e[0], e[1], e[2], e[3], "rgb(70,70,70)"); });
    } else if (w > 1.2 && k < 0.28) {   /* Lüftungsschlitze */
      const a = 0.5 + r() * 0.5, x = q[0] + m + r() * (w - a - 2 * m), yy = q[1] + h * 0.3; for (let i = 0; i < 4; i++) { A.rect(x, yy + i * 0.085, a, 0.035, "rgba(28,26,24,0.72)"); H.rect(x, yy + i * 0.085, a, 0.035, "rgb(60,60,60)"); }
    }
    if (r() < 0.12) for (let x = q[0] + 0.12; x < q[0] + w - 0.06; x += 0.42) { A.rect(x, q[1] + 0.07, 0.03, 0.03, "rgba(50,46,42,0.4)"); H.rect(x, q[1] + 0.07, 0.035, 0.035, "rgb(205,205,205)"); }
  });
  if (fein) {
    const q0 = rng(90417), d = Math.max(px * 1.05, 0.011), niet = (x, y, k) => { A.rect(x - 0.013, y - 0.013, 0.026, 0.026, "rgba(46,42,38," + (k || 0.42) + ")"); H.rect(x - 0.016, y - 0.016, 0.032, 0.032, "rgb(212,212,212)"); };
    const fuge = (x, y, w, h) => { A.rect(x, y, w, h, "rgba(48,44,40,0.30)"); H.rect(x, y, w, h, "rgb(96,96,96)"); };
    P.forEach((p) => {
      const [x, y, w, h] = p, k = q0(), nu = Math.max(1, Math.round(w / (0.9 + q0() * 0.7))), nv = Math.max(1, Math.round(h / (0.8 + q0() * 0.8)));
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {   /* Unterplatten: jede einen Hauch anders */
        const a = x + w * i / nu, b = y + h * j / nv, e = w / nu, f = h / nv, z = q0();
        A.rect(a, b, e, f, z < 0.5 ? "rgba(70,64,58," + (z * 0.075).toFixed(3) + ")" : "rgba(255,253,248," + ((z - 0.5) * 0.13).toFixed(3) + ")");
        if (q0() < 0.16) { const m = 0.1 + q0() * 0.1; fuge(a + m, b + m, e - 2 * m, d); fuge(a + m, b + f - m, e - 2 * m, d); fuge(a + m, b + m, d, f - 2 * m); fuge(a + e - m, b + m, d, f - 2 * m); [[m, m], [e - m, m], [m, f - m], [e - m, f - m]].forEach((g) => niet(a + g[0] + (g[0] > m ? -0.05 : 0.05), b + g[1] + (g[1] > m ? -0.05 : 0.05), 0.5)); }
        else if (q0() < 0.09) { const n = 5 + Math.floor(q0() * 5), l = Math.min(e * 0.5, 0.34); for (let t = 0; t < n; t++) { A.rect(a + e * 0.25, b + f * 0.3 + t * 0.045, l, 0.018, "rgba(26,24,22,0.66)"); H.rect(a + e * 0.25, b + f * 0.3 + t * 0.045, l, 0.018, "rgb(66,66,66)"); } }
      }
      for (let i = 1; i < nu; i++) fuge(x + w * i / nu, y, d, h); for (let j = 1; j < nv; j++) fuge(x, y + h * j / nv, w, d);
      const s2 = 0.16 + Math.round(k * 2) * 0.05; if (k < 0.72) for (let a = x + 0.09; a < x + w - 0.04; a += s2) { niet(a, y + 0.055); if (k < 0.4) niet(a, y + h - 0.045); }
      if (k > 0.3 && k < 0.8) for (let b = y + 0.12; b < y + h - 0.05; b += s2) niet(x + 0.055, b, 0.36);
      for (let i = 0; i < 5; i++) { const a = x + q0() * w, b = y + q0() * h, l = 0.05 + q0() * 0.4; A.rect(a, b, q0() < 0.5 ? l : 0.008, q0() < 0.5 ? 0.008 : l * 0.5, q0() < 0.5 ? "rgba(255,255,255,0.22)" : "rgba(60,54,48,0.20)"); }
    });
  }
  /* Verwitterung: Laufspuren unter den Fugen, Flecken, Abplatzer */
  if (wear > 0) {
    const n = Math.round((fein ? 300 : 170) * wear);
    for (let i = 0; i < n; i++) {
      const q = P[Math.floor(r() * P.length)], w = 0.05 + r() * 0.4, x = q[0] + r() * q[2], l = 0.6 + r() * 3.4, al = (0.04 + r() * 0.12) * (0.5 + wear * 0.7), c = r() < 0.6 ? "72,60,48" : "50,48,46";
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
