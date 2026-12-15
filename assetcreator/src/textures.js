// ===== textures.js · prozedurale Kacheltexturen für Fassaden und Dächer (seit v0.14) =====
// Jede Textur wiederholt sich nahtlos. tw/th = Weltgröße einer Kachel in Metern (UV = Weltkoordinate / Kachelgröße).
// Das Mauerwerk-Raster (masonry) wird von Textur UND 3D-Ziegeln benutzt, deshalb liegen beide immer genau übereinander.
import { rng, hash, clamp } from "ac/core.js";

const lin2s = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export const css = (c, k) => { k = k == null ? 1 : k; return "rgb(" + [0, 1, 2].map((i) => Math.round(clamp(lin2s(clamp(c[i] * k, 0, 1)), 0, 1) * 255)).join(",") + ")"; };
const mixL = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function canvas(w, h) { const c = document.createElement("canvas"); c.width = Math.max(4, Math.round(w)); c.height = Math.max(4, Math.round(h)); return c; }
/* feines Pixelrauschen darüberlegen (Helligkeit ± amt) */
function grain(cv, amt, seed) {
  const ctx = cv.getContext("2d"), img = ctx.getImageData(0, 0, cv.width, cv.height), d = img.data, r = rng(seed);
  for (let i = 0; i < d.length; i += 4) { const k = 1 + (r() - 0.5) * amt; d[i] = clamp(d[i] * k, 0, 255); d[i + 1] = clamp(d[i + 1] * k, 0, 255); d[i + 2] = clamp(d[i + 2] * k, 0, 255); }
  ctx.putImageData(img, 0, 0);
}
/* weiche Flecken (große Wolken) für Putz, Beton, Lehm */
function blotches(ctx, w, h, n, c, alpha, r) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = (0.05 + r() * 0.25) * Math.max(w, h), k = 0.85 + r() * 0.3;
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, css(c, k).replace("rgb", "rgba").replace(")", "," + alpha + ")")); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
}

/* ---------- Mauerwerk: Verbände ---------- */
// o: { L (Steinlänge), H (Steinhöhe), m (Fuge), bond, seed }
export function masonry(o) {
  const u = o.L + o.m, c = o.H + o.m, h = (o.L - o.m) / 2, rows = 8, W = 12 * u;
  const segs = [];
  for (let k = 0; k < rows; k++) {
    const row = [], r = rng(hash(o.seed | 0, 500 + k));
    const run = (off, pattern) => { let x = off - 2 * u, i = 0; while (x < W + u) { const len = pattern(i); row.push([x, len]); x += len + o.m; i++; } };
    if (o.bond === "block") k % 2 ? run(u / 4, () => h) : run(0, () => o.L);
    else if (o.bond === "kreuz") k % 2 ? run(u / 4, () => h) : run(k % 4 === 0 ? 0 : u / 2, () => o.L);
    else if (o.bond === "flaemisch") run(k % 2 ? 0.75 * u : 0, (i) => (i % 2 ? h : o.L));
    else if (o.bond === "wild") run(r() * u, () => (r() < 0.7 ? o.L : h));
    else run(k % 2 ? u / 2 : 0, () => o.L);
    segs.push(row);
  }
  return { u: u, course: c, rows: rows, W: W, Hh: rows * c, segs: segs, L: o.L, H: o.H, m: o.m };
}

/* ---------- Fassaden ---------- */
// type: ziegel | sandstein | holz | beton | putz | lehm | metall ; col = lineare Grundfarbe; o = Parameter
export function facadeTex(type, col, o, px) {
  const seed = hash(o.seed | 0, type.length * 31 + 7), r = rng(seed);
  if (type === "ziegel" || type === "sandstein") {
    const M = type === "ziegel" ? masonry({ L: o.brickL, H: o.brickH, m: o.mortar, bond: o.bond, seed: seed }) : masonry({ L: o.blockL, H: o.blockH, m: Math.max(0.006, o.mortar * 0.7), bond: "laeufer", seed: seed });
    const s = px / M.W, cv = canvas(px, M.Hh * s), ctx = cv.getContext("2d");
    const c2 = type === "ziegel" ? o.brick2 : mixL(col, [1, 1, 1], 0.12), mort = type === "ziegel" ? o.mortarCol : mixL(col, [1, 1, 1], 0.35);
    ctx.fillStyle = css(mort); ctx.fillRect(0, 0, cv.width, cv.height);
    M.segs.forEach((row, k) => {
      const y0 = (k * M.course + M.m / 2) * s, hh = M.H * s;
      row.forEach((sg, i) => {
        const rb = rng(hash(seed, k * 1000 + i)), t = rb(), kk = 1 + (rb() - 0.5) * (type === "ziegel" ? o.brickVar * 0.5 : 0.12);
        const c = mixL(col, c2, type === "ziegel" ? t * o.brickVar + (1 - o.brickVar) * 0.25 : t * 0.4);
        for (const ox of [-M.W, 0, M.W]) {
          const x0 = (sg[0] + ox) * s, ww = sg[1] * s; if (x0 > cv.width || x0 + ww < 0) continue;
          ctx.fillStyle = css(c, kk); ctx.fillRect(x0, y0, ww, hh);
          ctx.fillStyle = css(c, kk * 0.82); ctx.fillRect(x0, y0 + hh * 0.86, ww, hh * 0.14); ctx.fillRect(x0 + ww * 0.95, y0, ww * 0.05, hh);
          ctx.fillStyle = css(c, kk * 1.08); ctx.fillRect(x0, y0, ww, hh * 0.1);
          const ch = type === "ziegel" ? o.brickChip : 0.2;
          if (rb() < ch) { ctx.fillStyle = css(mixL(mort, c, 0.35), 0.8); const cr = hh * (0.1 + rb() * 0.18); ctx.beginPath(); ctx.arc(x0 + (rb() < 0.5 ? 0 : ww), y0 + (rb() < 0.5 ? 0 : hh), cr, 0, Math.PI * 2); ctx.fill(); }
        }
      });
    });
    grain(cv, 0.14, seed + 1);
    return { canvas: cv, tw: M.W, th: M.Hh, masonry: M };
  }
  if (type === "holz") {
    const bw = o.boardW, n = 8, W = 3.6, s = px / W, cv = canvas(px, n * bw * s), ctx = cv.getContext("2d");
    for (let k = 0; k < n; k++) {
      const y0 = k * bw * s, cut = r() * px;
      [[0, cut], [cut, px]].forEach(([a, b]) => {
        const kk = 0.86 + r() * 0.28; ctx.fillStyle = css(col, kk); ctx.fillRect(a, y0, b - a, bw * s);
        for (let g = 0; g < 7; g++) { ctx.fillStyle = css(col, kk * (0.8 + r() * 0.15)); ctx.fillRect(a, y0 + r() * bw * s, b - a, Math.max(1, s * 0.004)); }
        ctx.fillStyle = css(col, 0.55); ctx.fillRect(b - 1, y0, 2, bw * s);
      });
      ctx.fillStyle = css(col, 0.5); ctx.fillRect(0, y0 + bw * s - Math.max(1, s * 0.01), px, Math.max(1, s * 0.01));
    }
    grain(cv, 0.1, seed + 1);
    return { canvas: cv, tw: W, th: n * bw };
  }
  /* Putz, Beton, Lehm, Metall: Flecken und Struktur */
  const W = type === "metall" ? 1.68 : 3, s = px / W, cv = canvas(px, px), ctx = cv.getContext("2d");
  ctx.fillStyle = css(col); ctx.fillRect(0, 0, px, px);
  blotches(ctx, px, px, type === "metall" ? 6 : 22, col, type === "beton" ? 0.3 : 0.16, r);
  if (type === "beton") for (let x = 0.5; x < W; x += 0.75) for (let y = 0.375; y < W; y += 0.75) { ctx.fillStyle = css(col, 0.6); ctx.beginPath(); ctx.arc(x * s, y * s, Math.max(1.5, 0.015 * s), 0, Math.PI * 2); ctx.fill(); }
  if (type === "lehm") for (let i = 0; i < 260; i++) { ctx.strokeStyle = css(col, 0.78 + r() * 0.3); ctx.lineWidth = Math.max(1, s * 0.006); const x = r() * px, y = r() * px, a = r() * Math.PI; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * s * 0.06, y + Math.sin(a) * s * 0.06); ctx.stroke(); }
  if (type === "metall") for (let x = 0; x < W; x += 0.14) { ctx.fillStyle = css(col, 1.12); ctx.fillRect(x * s, 0, Math.max(1, s * 0.01), px); ctx.fillStyle = css(col, 0.85); ctx.fillRect(x * s + s * 0.012, 0, Math.max(1, s * 0.006), px); }
  grain(cv, type === "putz" || type === "lehm" ? 0.16 : 0.08, seed + 1);
  return { canvas: cv, tw: W, th: W };
}

/* ---------- Dächer ---------- */
// cover: biber | pfanne | schiefer | blech ; c1/c2 lineare Farben ; tW Breite, tL sichtbare Länge eines Ziegels
export function roofTex(cover, c1, c2, o, px) {
  const seed = hash(o.seed | 0, 600 + cover.length), r = rng(seed), cols = 8, rows = 8, tw = cols * o.tileW, th = rows * o.tileL;
  const s = px / tw, cv = canvas(px, th * s), ctx = cv.getContext("2d"), W = cv.width, H = cv.height, wx = o.tileW * s, hy = o.tileL * s;
  const pick = () => { const k = 1 + (r() - 0.5) * o.tileVar * 0.5; return [mixL(c1, c2, r() * o.tileVar), k]; };
  ctx.fillStyle = css(c1, 0.55); ctx.fillRect(0, 0, W, H);
  if (cover === "blech") {
    ctx.fillStyle = css(c1); ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < cols; i++) { const x = i * wx; ctx.fillStyle = css(c1, 1.25); ctx.fillRect(x, 0, Math.max(2, wx * 0.06), H); ctx.fillStyle = css(c1, 0.75); ctx.fillRect(x + wx * 0.06, 0, Math.max(1, wx * 0.03), H); }
    grain(cv, 0.06, seed); return { canvas: cv, tw: tw, th: th };
  }
  for (let k = 0; k < rows; k++) {
    /* Zeile k liegt bei t = k·L (Traufe unten = Bildzeile 0) */
    const y0 = k * hy, off = cover === "pfanne" ? 0 : (k % 2) * wx / 2;
    for (let i = -1; i <= cols; i++) {
      const x0 = i * wx + off, [c, kk] = pick();
      if (cover === "pfanne") {
        const g = ctx.createLinearGradient(x0, 0, x0 + wx, 0);
        g.addColorStop(0, css(c, kk * 0.75)); g.addColorStop(0.35, css(c, kk * 1.12)); g.addColorStop(0.7, css(c, kk * 0.95)); g.addColorStop(1, css(c, kk * 0.7));
        ctx.fillStyle = g; ctx.fillRect(x0, y0, wx, hy);
        ctx.fillStyle = css(c, kk * 0.55); ctx.fillRect(x0, y0, wx, Math.max(1, hy * 0.08));
      } else if (cover === "biber") {
        ctx.fillStyle = css(c, kk); ctx.beginPath(); const gap = Math.max(1, wx * 0.04);
        ctx.moveTo(x0 + gap, y0 + hy); ctx.lineTo(x0 + wx - gap, y0 + hy); ctx.lineTo(x0 + wx - gap, y0 + hy * 0.35);
        ctx.quadraticCurveTo(x0 + wx / 2, y0 - hy * 0.25, x0 + gap, y0 + hy * 0.35); ctx.closePath(); ctx.fill();
        ctx.fillStyle = css(c, kk * 0.7); ctx.fillRect(x0 + gap, y0 + hy * 0.9, wx - 2 * gap, hy * 0.1);
      } else {
        const gap = Math.max(1, wx * 0.035); ctx.fillStyle = css(c, kk); ctx.fillRect(x0 + gap, y0, wx - 2 * gap, hy - gap);
        ctx.fillStyle = css(c, kk * 1.18); ctx.fillRect(x0 + gap, y0, wx - 2 * gap, Math.max(1, hy * 0.06));
      }
    }
  }
  grain(cv, 0.1, seed + 1);
  return { canvas: cv, tw: tw, th: th };
}
