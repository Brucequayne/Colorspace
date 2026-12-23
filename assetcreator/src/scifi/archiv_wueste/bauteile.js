// ARCHIV für einen späteren Wüsten-Style, wird nicht geladen. Siehe wohnhaus_bungalow.js
// ===== scifi/retro80/bauteile.js · Formensprache des Styles „80s Retro-Futurismus“ (seit v0.3) =====
// Alle 11 Gebäudetypen benutzen NUR diese Bauteile, deshalb passen sie zusammen. Die Regeln des Styles:
//   1. Schwere Hüllkörper mit abgeschrägten Ecken und Kanten, Wände leicht nach innen geneigt, breiter Fuß (Schürze).
//   2. Zwischen zwei Körpern liegt immer eine dunkle Fuge voller Technik (fuge).
//   3. Fenster sind waagerechte Schlitze oder Bullaugen in dicken Rahmen, innen warmes Licht (fenster, bullauge, lichtband).
//   4. Eingänge sind Trapeztore mit Leuchtstreifen in der Akzent-Lichtfarbe (tuer, tor).
//   5. Alles ist gebraucht: Dreck am Fuß, Laufspuren, aufgemalte Nummern, Warnstreifen, Rohre, eigene Schriftzeichen.
//   6. Auf jedem Dach steht Funktechnik: Schüsseln, Gittermasten, Radarkugeln, Kondensatoren, Tanks.
import { add, sub, mul, lerp3, cross, norm, len, sh, face, teil, clamp, hash, TAU, UP } from "ac/scifi/kit.js";

/* Umriss mit abgeschrägten Ecken, e = nach außen versetzt. oben: nur die oberen Ecken schräg (Türen) */
function acht(u0, u1, v0, v1, c, e, nurOben) {
  const k = c + e * 0.414; u0 -= e; u1 += e; v1 += e; if (!nurOben) v0 -= e;
  return nurOben ? [[u0, v0], [u1, v0], [u1, v1 - k], [u1 - k, v1], [u0 + k, v1], [u0, v1 - k]] : [[u0 + k, v0], [u1 - k, v0], [u1, v0 + k], [u1, v1 - k], [u1 - k, v1], [u0 + k, v1], [u0, v1 - k], [u0, v0 + k]];
}
const DIG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };

export function bauteile(K) {
  const C = K.C, T = {}, lo = K.lo, DK = sh(C.tech, 0.42), RD = K.r(71);
  T.zahl = String(1 + Math.floor(RD() * 98)).padStart(2, "0");
  T.hell = (R, a) => sh(C.hull, 1 - (a || 0.06) + R() * 2 * (a || 0.06));
  const strip = (m, F, A, wa, B, wb, col, zu) => { const n = A.length; for (let i = 0; i < (zu === false ? n - 1 : n); i++) { const j = (i + 1) % n; K.quad(m, F.P(A[i][0], A[i][1], wa), F.P(A[j][0], A[j][1], wa), F.P(B[j][0], B[j][1], wb), F.P(B[i][0], B[i][1], wb), col); } };
  T.licht = (R, p) => { const k = R(); return k < p * 0.86 ? "warm" : k < p ? "glow" : null; };

  /* ---------- Hüllkörper ---------- o: cut, seg, tap (Neigung gesamt), fuss (Schürze), kante (Schräge oben), rand (Brüstung), col, deck */
  T.koerper = (r, y0, y1, o) => {
    o = o || {}; const h = y1 - y0, tap = o.tap == null ? Math.min(0.6, h * 0.05) : o.tap, ka = o.kante == null ? Math.min(0.55, h * 0.2) : o.kante, ra = o.rand == null ? 0.35 : o.rand, P = [];
    if (o.fuss) { const f = o.fuss, fh = Math.min(o.fussH || 0.7, h * 0.3); P.push([y0, -f, 0.82], [y0 + fh, -f, 0.86], [y0 + fh + f * 0.7, 0]); } else P.push([y0, 0]);
    P.push([y1 - ka, tap], [y1, tap + ka, 1.05]); if (ra > 0) P.push([y1, tap + ka + 0.3, 1.02], [y1 - ra, tap + ka + 0.38, 0.6]);
    const B = K.hull("hull", r, P, o.col || C.hull, { cut: o.cut, seg: o.seg, deckC: o.deckC || C.roof, boden: o.boden, vor: o.vor, lod: o.lod }); B.top = y1; B.tap = tap + ka; return B;
  };
  /* ---------- Technik ---------- */
  T.greeble = (F, u0, u1, v0, v1, d, R) => {
    const lo = K.lo || K.grob, w = u1 - u0, h = v1 - v0; if (w < 0.3 || h < 0.2) return; const cell = clamp(h * 0.9, 0.7, 1.9) * (lo ? 2 : 1), nu = Math.max(1, Math.min(90, Math.round(w / cell))), nv = Math.max(1, Math.round(h / cell * 0.8)), cu = w / nu, cv = h / nv;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = R(), a = u0 + i * cu, b = v0 + j * cv, g = 0.05 + R() * 0.12, c = sh(R() < 0.18 ? C.metal : R() < 0.12 ? C.hull : C.tech, 0.6 + R() * 0.7), q = d * (0.35 + R() * 0.65);
      if (k < 0.42) { K.fbox("tech", F, a + cu * g, a + cu * (1 - g), b + cv * g, b + cv * (1 - g), 0, q, c, Math.min(cu, cv) * 0.08); if (!lo && R() < 0.35) K.fbox("tech", F, a + cu * 0.3, a + cu * 0.6, b + cv * 0.3, b + cv * 0.7, q, q + d * 0.25, sh(c, 1.25)); }
      else if (k < 0.58) { for (let s = 0; s < 3; s++) K.fbox("tech", F, a + cu * g, a + cu * (1 - g), b + cv * (0.16 + s * 0.26), b + cv * (0.3 + s * 0.26), 0, q * 0.6, c); }
      else if (k < 0.74) { const rr = Math.min(cu, cv, d * 1.2) * 0.14; for (let s = 0; s < 2; s++) { const u = a + cu * (0.3 + s * 0.36); K.cyl("metal", F.P(u, b, rr * 1.4), F.P(u, b + cv, rr * 1.4), rr, 6, sh(C.metal, 0.6 + R() * 0.5)); } }
      else if (k < 0.8) { K.fbox("tech", F, a + cu * 0.2, a + cu * 0.8, b + cv * 0.25, b + cv * 0.75, 0, d * 0.4, sh(C.tech, 0.7)); K.fq(R() < 0.7 ? "glow" : "warm", F, a + cu * 0.32, a + cu * 0.68, b + cv * 0.45, b + cv * 0.55, d * 0.4 + 0.02, sh(C.glow, 0.4)); }
    }
  };
  /* dunkle Technik-Fuge zwischen zwei Körpern */
  T.fuge = (r, y0, y1, ein, o) => {
    o = o || {}; const B = K.hull("tech", r, [[y0, ein], [y1, ein]], DK, { cut: o.cut == null ? 0.4 : o.cut, seg: o.seg, dirt: false, boden: !!o.boden, vor: 1.0 + ein }), R = K.r(o.id || 900 + K.L.length);
    B.F.forEach((F) => T.greeble(F, 0.1, F.w - 0.1, 0.05, y1 - y0 - 0.05, Math.min(ein * 0.85, 0.7), R)); return B;
  };
  T.platte = (F, u0, u1, v0, v1, d, col) => K.fbox("hull", F, u0, u1, v0, v1, 0, d, col || C.hull, Math.min(d, 0.25));

  /* ---------- Fenster ---------- */
  T.fenster = (F, u0, u1, v0, v1, o) => {
    o = o || {}; const lo = K.lo || K.grob, h = v1 - v0, w = u1 - u0; if (h < 0.15 || w < 0.2) return; const c = Math.min(o.c == null ? h * 0.32 : o.c, h * 0.49, w * 0.49), d = o.d || 0.17, t = o.t || 0.13, R = o.R || RD, fc = o.col || sh(C.hull, 0.8);
    const A = acht(u0, u1, v0, v1, c, t + d * 0.5), B = acht(u0, u1, v0, v1, c, t), I = acht(u0, u1, v0, v1, c, 0);
    if (!lo) strip("hull", F, A, 0, B, d, fc); strip("hull", F, lo ? A : B, d, I, d, sh(fc, 1.06)); strip("tech", F, I, d, I, 0.03, sh(DK, 1.3));
    K.poly("glass", I.map((q) => F.P(q[0], q[1], 0.03)), C.glass);
    const n = Math.max(1, Math.round((w - 2 * c * 0.6) / (o.teil || 1.5))), a0 = u0 + c * 0.6, cw = (w - 2 * c * 0.6) / n, p = o.lit == null ? K.lit : o.lit;
    for (let i = 0; i < n; i++) { const L = T.licht(R, p), e = 0.07; if (L) K.fq(L, F, a0 + i * cw + e, a0 + (i + 1) * cw - e, v0 + h * 0.14, v1 - h * (R() < 0.3 ? 0.42 : 0.14), 0.05, sh(C[L], 0.35)); if (i && !lo) K.fbox("tech", F, a0 + i * cw - 0.04, a0 + i * cw + 0.04, v0, v1, 0.03, d * 0.7, sh(C.tech, 0.7)); }
  };
  T.bullauge = (F, u, v, r, o) => {
    o = o || {}; const n = lo || K.grob ? 8 : 14, d = 0.2, k = (q) => Array.from({ length: n }, (_, i) => [u + Math.cos(i / n * TAU) * q, v + Math.sin(i / n * TAU) * q]), A = k(r * 1.36 + 0.06), B = k(r * 1.24), I = k(r);
    strip("hull", F, A, 0, B, d, sh(C.hull, 0.8)); strip("hull", F, B, d, I, d, sh(C.hull, 0.86)); strip("tech", F, I, d, I, 0.03, DK); const L = T.licht(o.R || RD, o.lit == null ? K.lit : o.lit); K.poly(L || "glass", I.map((q) => F.P(q[0], q[1], 0.03)), L ? sh(C[L], 0.35) : C.glass);
    K.fbox("tech", F, u - r, u + r, v - 0.04, v + 0.04, 0.03, 0.1, sh(C.tech, 0.7));
  };
  /* durchgehendes Fensterband für hohe Häuser: dunkler Schlitz, Licht je Feld, Lippe oben */
  T.lichtband = (F, u0, u1, v0, v1, R, o) => {
    o = o || {}; const e = K.eps, cw = o.teil || 1.6, n = Math.max(1, Math.round((u1 - u0) / cw)), w = (u1 - u0) / n, h = v1 - v0; K.fq("glass", F, u0, u1, v0, v1, e, sh(C.glass, 0.8 + R() * 0.3)); let i = 0;
    while (i < n) { const l = Math.min(n - i, 1 + Math.floor(R() * 4)), L = T.licht(R, o.lit == null ? K.lit : o.lit); if (L) for (let k = i; k < i + l; k++) K.fq(L, F, u0 + k * w + w * 0.08, u0 + (k + 1) * w - w * 0.08, v0 + h * 0.15, v1 - h * 0.18, e * 2, sh(C[L], 0.35)); i += l; }
    if (o.lippe !== false) K.fbox("hull", F, u0 - 0.15, u1 + 0.15, v1, v1 + (o.lh || 0.22), 0, o.ld || 0.28, sh(C.hull, 0.96), 0.06);
  };
  /* ---------- Türen und Tore ---------- Fläche G = senkrecht am Boden */
  T.portal = (G, u0, u1, h, o) => {   /* dicker Trapezrahmen; Ergebnis: Fläche des Türblatts */
    const t = o.t, d = o.d, b = o.back == null ? 1.2 : o.back, c = o.c == null ? Math.min(h, u1 - u0) * 0.24 : o.c, tief = o.tief == null ? d * 0.8 : o.tief, col = o.col || sh(C.hull, 0.9), A = acht(u0, u1, 0, h, c, t + 0.12, true), B = acht(u0, u1, 0, h, c, t, true), I = acht(u0, u1, 0, h, c, 0, true), off = (P) => P.slice(1).concat([P[0]]);
    strip("hull", G, off(A), -b, off(A), d - 0.12, col, false); strip("hull", G, off(A), d - 0.12, off(B), d, sh(col, 1.08), false); strip("hull", G, off(B), d, off(I), d, col, false); strip("tech", G, off(I), d, off(I), d - tief, sh(C.tech, 0.7), false);
    K.poly("tech", I.map((q) => G.P(q[0], q[1], d - tief)), o.blatt || sh(C.tech, 0.6)); K.lfbox(G, u0 - t, u1 + t, 0, h + t, -0.2, d, sh(col, 0.76), { nah: true, vorn: "P" + K.L.length, tief: tief + 0.4 }); return { c: c, w: d - tief };
  };
  T.tuer = (G, u, w, h, o) => {
    o = o || {}; const d = o.d || 0.9, t = o.t || 0.38, q = T.portal(G, u - w / 2, u + w / 2, h, { t: t, d: d, back: o.back, tief: d * 0.62, col: o.col }), e = q.w, L = o.licht || "glow";
    if (o.offen) { K.poly("warm", acht(u - w / 2, u + w / 2, 0, h, q.c, -0.03, true).map((p) => G.P(p[0], p[1], e + 0.02)), sh(C.warm, 0.4)); [[-0.34, 0.5, 0.42], [0.1, 0.22, 0.3], [0.3, 0.75, 0.16]].forEach((p) => K.fbox("tech", G, u + p[0] * w, u + (p[0] + p[2]) * w, 0, h * p[1], e + 0.02, e + 0.12, DK)); }
    else { K.fbox("hull", G, u - w / 2 + 0.05, u - 0.05, 0.06, h - q.c - 0.05, e, e + 0.12, sh(C.hull2, 0.75), 0.04); K.fbox("hull", G, u + 0.05, u + w / 2 - 0.05, 0.06, h - q.c - 0.05, e, e + 0.12, sh(C.hull2, 0.7), 0.04); K.fq(L, G, u - w * 0.36, u + w * 0.36, h * 0.52, h * 0.52 + 0.16, e + 0.14, sh(C[L], 0.35)); }
    K.fq(L, G, u - w / 2 + q.c * 0.6, u + w / 2 - q.c * 0.6, h - 0.2, h - 0.08, e + 0.16, sh(C[L], 0.35)); K.fq(L, G, u - w * 0.3, u + w * 0.3, h + t * 0.35, h + t * 0.62, d + 0.015, sh(C[L], 0.35));
    K.fbox("tech", G, u + w / 2 + t * 0.2, u + w / 2 + t * 0.8, 1.05, 1.5, d, d + 0.08, sh(C.tech, 0.8)); K.fq("neon", G, u + w / 2 + t * 0.32, u + w / 2 + t * 0.68, 1.25, 1.4, d + 0.09, sh(C.neon, 0.35));
    const S = G.P(u, 0, d + 0.5), a = w / 2 + t + 0.25; K.fbox("hull", G, u - a, u + a, 0, 0.14, d - 0.05, d + 0.95, sh(C.hull, 0.62), 0.05); void S;
  };
  /* Hallentor: Lamellen, Warnstreifen, seitliche Leuchten. offen 0 … 1 */
  T.tor = (G, u0, u1, h, o) => {
    o = o || {}; const w = u1 - u0, t = o.t || clamp(h * 0.12, 0.5, 1.5), d = o.d || clamp(h * 0.16, 0.8, 2.2), q = T.portal(G, u0, u1, h, { t: t, d: d, back: o.back, tief: d * 0.7, c: Math.min(h, w) * 0.2, col: o.col }), e = q.w, off = o.offen || 0, n = Math.max(3, Math.round(h * (1 - off) / 0.9)), y0 = h * off;
    if (off > 0.02) { K.fq("tech", G, u0, u1, 0, y0, e + 0.01, [0.012, 0.013, 0.015]); for (let i = 0; i < 4; i++) K.fq(i % 2 ? "glow" : "warm", G, u0 + w * (0.12 + i * 0.2), u0 + w * (0.2 + i * 0.2), y0 * (0.55 + (i % 2) * 0.2), y0 * (0.6 + (i % 2) * 0.2), e + 0.03, sh(C.warm, 0.35)); }
    for (let i = 0; i < n; i++) { const a = y0 + (h - y0) * i / n, b = y0 + (h - y0) * (i + 1) / n, cut = b > h - q.c ? Math.max(0, b - (h - q.c)) : 0; K.fbox("hull", G, u0 + 0.05 + cut, u1 - 0.05 - cut, a + 0.04, b - 0.03, e, e + 0.16, sh(C.hull2, 0.66 + (i % 2) * 0.07), 0.07); }
    T.warn(G, u0 + 0.05, u1 - 0.05, y0 + 0.02, y0 + Math.min(0.5, h * 0.08), e + 0.18);
    [u0 - t * 0.5, u1 + t * 0.5].forEach((u) => { for (let v = 0.8; v < h - 0.4; v += Math.max(1.4, h / 5)) K.fq("glow", G, u - t * 0.16, u + t * 0.16, v, v + Math.min(0.7, h * 0.1), d + 0.02, sh(C.glow, 0.35)); });
    const m = Math.max(1, Math.round(w / 6)); for (let i = 0; i < m; i++) T.strahler(teil(G, u0, u1, h + t * 0.5, h + t), (i + 0.5) * w / m, 0, d);
  };
  T.strahler = (F, u, v, w) => { K.fbox("tech", F, u - 0.22, u + 0.22, v - 0.12, v + 0.14, w, w + 0.35, sh(C.tech, 0.7), 0.04); K.fq("warm", F, u - 0.15, u + 0.15, v - 0.05, v + 0.07, w + 0.37, sh(C.warm, 0.5)); };
  T.warn = (F, u0, u1, v0, v1, w) => {
    const h = v1 - v0, st = h * 0.9, D = [0.02, 0.02, 0.02]; K.fq("tech", F, u0, u1, v0, v1, w, D); if (st < 0.05) return; const n = Math.min(120, Math.floor((u1 - u0 - h) / (st * 2)));
    const sx = (u1 - u0 - h) / Math.max(1, n); for (let i = 0; i < n; i++) { const a = u0 + i * sx; K.quad("tech", F.P(a, v0, w + 0.012), F.P(a + sx / 2, v0, w + 0.012), F.P(a + sx / 2 + h, v1, w + 0.012), F.P(a + h, v1, w + 0.012), C.acc); }
  };
  /* Reihe dicker Blöcke unter der Traufe */
  T.rippen = (F, u0, u1, v0, v1, d, s, col) => { const n = Math.max(1, Math.round((u1 - u0) / (s || 0.9))), w = (u1 - u0) / n; for (let i = 0; i < n; i++) K.fbox("hull", F, u0 + i * w + w * 0.09, u0 + (i + 1) * w - w * 0.09, v0, v1, 0, d, sh(col || C.hull, 0.94 + (i * 7 % 5) * 0.03), Math.min(d * 0.45, w * 0.16)); };
  T.lueftung = (F, u0, u1, v0, v1) => { const n = Math.max(2, Math.min(22, Math.round((v1 - v0) / (K.grob ? 0.5 : 0.22)))); K.fbox("hull", F, u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, 0, 0.09, sh(C.hull, 0.78), 0.03); K.fq("tech", F, u0, u1, v0, v1, 0.1, DK); for (let i = 0; i < n; i++) K.fbox("tech", F, u0, u1, v0 + (v1 - v0) * (i + 0.2) / n, v0 + (v1 - v0) * (i + 0.65) / n, 0.1, 0.2, sh(C.tech, 0.9)); };
  /* ---------- Schrift ---------- */
  T.ziffern = (F, u, v, h, txt, col, w) => {
    const b = h * 0.56, t = h * 0.15, g = 0.02 * h; col = col || C.mark; w = w == null ? K.eps : w; String(txt).split("").forEach((z, i) => {
      const x = u + i * b * 1.32, s = DIG[z] || "", H = (y) => K.quad("tech", F.P(x + g, v + y, w), F.P(x + b - g, v + y, w), F.P(x + b - g, v + y + t, w), F.P(x + g, v + y + t, w), col), S = (a, y0, y1) => K.quad("tech", F.P(x + a, v + y0, w), F.P(x + a + t, v + y0, w), F.P(x + a + t, v + y1, w), F.P(x + a, v + y1, w), col), m = h / 2;
      if (s.includes("a")) H(h - t); if (s.includes("g")) H(m - t / 2); if (s.includes("d")) H(0); if (s.includes("f")) S(0, m + g, h - t * 0.7); if (s.includes("b")) S(b - t, m + g, h - t * 0.7); if (s.includes("e")) S(0, t * 0.7, m - g); if (s.includes("c")) S(b - t, t * 0.7, m - g);
    });
  };
  /* Nummer auf eigener Platte (über Fensterbändern) */
  T.nummer = (F, u, v, h, txt, w) => { const b = h * 0.56 * 1.32 * txt.length; K.fbox("hull", F, u - h * 0.3, u + b + h * 0.12, v - h * 0.28, v + h * 1.28, 0, w, sh(C.hull2, 1), 0.12); T.ziffern(F, u, v, h, txt, null, w + K.eps); };
  /* erfundene Schriftzeichen auf einem 3 × 4-Raster */
  T.zeichen = (F, u, v, h, id, m, col, w) => {
    const R = K.r(hash(4711, id)), b = h * 0.62, t = h * 0.12, S = [[0, 0, 0, 3], [2, 0, 2, 3], [0, 3, 2, 3], [0, 0, 2, 0], [0, 1.5, 2, 1.5], [0, 0, 2, 3], [1, 0, 1, 3], [0, 3, 1, 1.5], [1, 1.5, 2, 0], [0, 1, 2, 1], [1, 3, 2, 2]], n = 2 + Math.floor(R() * 2), used = {};
    for (let i = 0; i < n; i++) { const k = Math.floor(R() * S.length); if (used[k]) continue; used[k] = 1; const s = S[k], a = [u + s[0] / 2 * b, v + s[1] / 3 * h], e = [u + s[2] / 2 * b, v + s[3] / 3 * h], l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, dx = (e[0] - a[0]) / l, dy = (e[1] - a[1]) / l, p = (q, k1, k2) => F.P(q[0] + dx * k1 * t / 2 - dy * k2 * t / 2, q[1] + dy * k1 * t / 2 + dx * k2 * t / 2, w); K.quad(m, p(a, -1, -1), p(e, 1, -1), p(e, 1, 1), p(a, -1, 1), col); }
    if (R() < 0.4) K.quad(m, F.P(u + b * 1.05, v, w), F.P(u + b * 1.05 + t, v, w), F.P(u + b * 1.05 + t, v + t, w), F.P(u + b * 1.05, v + t, w), col);
  };
  /* Leuchtschild (senkrecht) an einer Fassade, steht nach vorne ab */
  T.schild = (F, u, v, b, h, m, id) => {
    const S = face(F.P(u, v, 0.55), F.N, F.V, b, h), S2 = face(F.P(u + 0.3, v, 0.55 + b), mul(F.N, -1), F.V, b, h), A = acht(0, b, 0, h, b * 0.3, 0);
    K.poly("tech", A.map((q) => S.P(q[0], q[1], 0)), DK); K.poly("tech", A.map((q) => S2.P(q[0], q[1], 0)), DK); strip("metal", S, A, -0.3, A, 0, sh(C.metal, 0.7));
    [S, S2].forEach((G) => { const I = acht(0, b, 0, h, b * 0.3, -b * 0.07), J = acht(0, b, 0, h, b * 0.3, -b * 0.13); strip(m, G, I, 0.02, J, 0.02, sh(C[m], 0.35)); const n = Math.max(1, Math.floor((h - b * 0.5) / (b * 0.72))), s = (h - b * 0.5) / n; for (let i = 0; i < n; i++) T.zeichen(G, b * 0.27, b * 0.25 + (n - 1 - i) * s + s * 0.12, Math.min(s * 0.72, b * 0.7), id * 31 + i, m, sh(C[m], 0.35), 0.025); });
    [0.2, 0.8].forEach((k) => K.beam("metal", F.P(u + 0.15, v + h * k, 0), F.P(u + 0.15, v + h * k, 0.6), 0.12, sh(C.metal, 0.6))); K.lfbox(F, u, u + 0.3, v, v + h, 0.55, 0.55 + b, sh(C[m], 0.7), { nah: h < 6 });
  };
  T.schriftband = (F, u, v, h, n, m, id) => { for (let i = 0; i < n; i++) T.zeichen(F, u + i * h * 0.92, v, h, id * 17 + i, m, m === "tech" ? C.mark : sh(C[m], 0.35), K.eps); };

  /* ---------- Rohre an der Fassade ---------- */
  T.fallrohr = (F, u, v0, v1, r, col) => { K.rohr("metal", [F.P(u, v0, -0.1), F.P(u, v0, r * 2.4), F.P(u, v1, r * 2.4), F.P(u, v1, -0.1)], r, lo ? 5 : 8, col || sh(C.metal, 0.8)); for (let v = v0 + 1; v < v1 - 0.5; v += Math.max(2, (v1 - v0) / 8)) K.fbox("tech", F, u - r * 1.5, u + r * 1.5, v, v + r * 0.8, 0, r * 3.6, sh(C.tech, 0.8)); };
  /* senkrechte Technik-Rinne: dunkler Streifen mit Greeble, links und rechts Hüllrippen */
  T.rinne = (F, u0, u1, v0, v1, R, d) => { d = d || 0.45; const t = Math.min(0.5, (u1 - u0) * 0.2); K.fq("tech", F, u0, u1, v0, v1, 0.03, DK); T.greeble(teil(F, u0 + t, u1 - t, v0, v1, 0.03), 0, u1 - u0 - 2 * t, 0.1, v1 - v0 - 0.1, d * 0.8, R); K.fbox("hull", F, u0 - 0.1, u0 + t, v0, v1, 0, d, sh(C.hull, 0.95), 0.12); K.fbox("hull", F, u1 - t, u1 + 0.1, v0, v1, 0, d, sh(C.hull, 0.95), 0.12); };
  T.solarfeld = (F, u0, u1, v0, v1, w) => { K.fbox("metal", F, u0 - 0.15, u1 + 0.15, v0 - 0.15, v1 + 0.15, w || 0, (w || 0) + 0.16, sh(C.metal, 0.9), 0.05); const nu = Math.max(1, Math.round((u1 - u0) / 1.1)), nv = Math.max(1, Math.round((v1 - v0) / 1.1)), a = (u1 - u0) / nu, b = (v1 - v0) / nv; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) K.fq("sol", F, u0 + i * a + 0.04, u0 + (i + 1) * a - 0.04, v0 + j * b + 0.04, v0 + (j + 1) * b - 0.04, (w || 0) + 0.18, sh(C.solar, 0.85 + ((i * 3 + j * 5) % 4) * 0.12)); };
  T.gelaender = (pts, h, m) => { h = h || 1.05; const c = sh(C.metal, 0.62); for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = len(sub(b, a)), n = Math.max(1, Math.round(l / (K.grob ? 4 : 1.8))); (K.grob ? [h] : [h, h * 0.55]).forEach((y) => K.beam(m || "metal", add(a, [0, y, 0]), add(b, [0, y, 0]), 0.07, c)); for (let k = 0; k <= n; k++) { const p = lerp3(a, b, k / n); K.beam(m || "metal", p, add(p, [0, h, 0]), 0.07, c); } } };
  T.balkon = (F, u0, u1, v, d) => { K.fbox("hull", F, u0, u1, v - 0.28, v, 0, d, sh(C.hull, 0.84), 0.06); T.gelaender([F.P(u0 + 0.06, v, 0), F.P(u0 + 0.06, v, d - 0.08), F.P(u1 - 0.06, v, d - 0.08), F.P(u1 - 0.06, v, 0)], 1.0); };
  /* Wohn-Wabe: vorstehende Zelle mit Fenster */
  T.wabe = (F, u0, u1, v0, v1, d, R) => { const c = sh(R() < 0.3 ? C.hull2 : C.hull, 0.86 + R() * 0.2), b = 0.28; K.fbox("hull", F, u0, u1, v0, v1, 0, d, c, b); const G = teil(F, u0 + b, u1 - b, v0 + b, v1 - b, d); T.fenster(G, 0.4, G.w - 0.4, G.h * 0.34, G.h * 0.8, { R: R, d: 0.12, t: 0.09 }); if (R() < 0.35) T.lueftung(teil(G, 0, G.w, 0, G.h, 0), 0.35, Math.min(1.3, G.w - 0.4), G.h * 0.07, G.h * 0.2); K.lfbox(F, u0, u1, v0, v1, 0, d, sh(c, 0.76), { nah: true, balk: true }); };

  /* ---------- Dach-Technik ---------- (x, y, z) = Fußpunkt */
  T.schuessel = (x, y, z, r, az, el) => {
    const ax = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], h = r * 1.15, m = [x, y + h, z], n = lo ? 10 : 18, col = sh(C.hull, 1.02);
    K.cyl("tech", [x, y, z], [x, y + 0.18, z], r * 0.42, 8, sh(C.tech, 0.8)); K.cyl("metal", [x, y, z], m, r * 0.12, 8, sh(C.metal, 0.75), r * 0.09); K.beam("tech", add(m, [0, -r * 0.1, 0]), add(m, mul(ax, r * 0.25)), r * 0.28, sh(C.tech, 0.9));
    const O = add(m, mul(ax, r * 0.2)); K.lathe("hull", O, ax, n, [[0, r * 0.12, 0.7], [r * 0.09, r * 0.5, 0.8], [r * 0.22, r * 0.82, 0.86], [r * 0.36, r]], col, { smooth: true }); K.lathe("hull", O, ax, n, [[r * 0.36, r], [r * 0.38, r * 0.97], [r * 0.25, r * 0.8, 0.95], [r * 0.12, r * 0.5, 0.9], [r * 0.05, 0.001, 0.8]], col, { smooth: true });
    const s = add(O, mul(ax, r * 0.95)); [0, 1, 2].forEach((k) => { const u = norm(cross(ax, UP)), w = cross(ax, u), a = k * TAU / 3 + 0.5, e = add(add(O, mul(ax, r * 0.36)), add(mul(u, Math.cos(a) * r * 0.95), mul(w, Math.sin(a) * r * 0.95))); K.beam("metal", e, s, r * 0.03 + 0.02, sh(C.metal, 0.7)); }); K.cyl("tech", s, add(s, mul(ax, r * 0.18)), r * 0.1, 6, C.acc);
    K.lcyl(x, y, y + h, z, r * 0.15, r * 0.12, sh(C.metal, 0.7), { nah: true }); const u = norm(cross(ax, UP)), w = cross(ax, u); K.lf(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return add(add(O, mul(ax, r * 0.3)), add(mul(u, Math.cos(a) * r), mul(w, Math.sin(a) * r))); }), ax, sh(col, 0.86), { glatt: true });
  };
  T.gittermast = (x, y, z, h, b, o) => {
    o = o || {}; const n = Math.max(2, Math.round(h / (b * 1.5))), p = (i, k) => { const s = b / 2 * (1 - 0.72 * i / n); return [x + (k === 0 || k === 3 ? -s : s), y + h * i / n, z + (k < 2 ? s : -s)]; }, c = sh(C.metal, 0.6), t = Math.max(0.06, b * 0.08), N = Math.min(n, 26);
    for (let k = 0; k < 4; k++) K.beam("metal", p(0, k), p(n, k), t, c); for (let j = 0; j < N; j++) { const i = Math.floor(j * n / N); for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; K.beam("metal", p(i, k), p(Math.min(n, i + 1), q), t * 0.6, c); if (!lo) K.beam("metal", p(i, k), p(i, q), t * 0.6, c); } }
    K.cyl("metal", [x, y + h, z], [x, y + h * 1.22, z], t * 0.5, 5, c); K.kugel("neon", [x, y + h * 1.22, z], t * 1.4, t * 1.4, t * 1.4, sh(C.neon, 0.4), 1);
    if (o.arme !== false) [0.55, 0.75, 0.9].forEach((q, i) => { const l = b * (1.1 - i * 0.25), a = i * 1.1; K.beam("metal", [x - Math.cos(a) * l, y + h * q, z - Math.sin(a) * l], [x + Math.cos(a) * l, y + h * q, z + Math.sin(a) * l], t * 0.8, c); K.box("tech", x + Math.cos(a) * l - t * 2, y + h * q - t * 3, z + Math.sin(a) * l - t * 2, x + Math.cos(a) * l + t * 2, y + h * q + t * 3, z + Math.sin(a) * l + t * 2, sh(C.hull, 0.8)); });
    K.lcyl(x, y, y + h * 1.2, z, b * 0.32, b * 0.06, sh(c, 0.8), { nah: h < 8 });
  };
  T.radarkugel = (x, y, z, r) => { const n = lo ? 12 : 20, P = [[y, r * 0.8, 0.7], [y + r * 0.35, r * 0.8, 0.75], [y + r * 0.35, r * 0.9, 0.9]]; for (let i = 0; i <= 7; i++) { const a = -0.42 + i / 7 * (Math.PI / 2 + 0.42); P.push([y + r * 0.78 + Math.sin(a) * r, Math.max(0.001, Math.cos(a) * r)]); } K.lathe("hull", [x, 0, z], UP, n, P, sh(C.hull, 1.05), { smooth: true }); K.lcyl(x, y, y + r * 1.0, z, r * 0.85, r, sh(C.hull, 0.76)); K.lcyl(x, y + r, y + r * 1.75, z, r, r * 0.2, sh(C.hull, 0.9)); };
  T.tank = (x, y, z, r, h, col) => {
    const n = lo ? 10 : 18, c = col || sh(C.hull2, 0.9); K.lathe("hull", [x, 0, z], UP, n, [[y, r * 0.86, 0.6], [y + h * 0.08, r * 0.86, 0.7], [y + h * 0.1, r, 0.85], [y + h * 0.62, r, 1], [y + h * 0.65, r * 0.9, 0.7], [y + h * 0.72, r * 0.9, 0.7], [y + h * 0.75, r * 1.02, 1], [y + h * 0.94, r * 1.02, 1], [y + h, r * 0.82, 1.05]], c, { cap: true });
    const s = r * 1.18; for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, a2 = a + Math.PI / 2, p = [x + Math.cos(a) * s, 0, z + Math.sin(a) * s], q = [x + Math.cos(a2) * s, 0, z + Math.sin(a2) * s], m = sh(C.tech, 0.8); K.beam("tech", [p[0], y, p[2]], [p[0], y + h * 0.82, p[2]], r * 0.12, m); [0.25, 0.68].forEach((e) => K.beam("tech", [p[0], y + h * e, p[2]], [q[0], y + h * e, q[2]], r * 0.08, m)); }
    K.rohr("metal", [[x + r * 0.5, y + h, z], [x + r * 0.5, y + h * 1.12, z], [x + r * 1.35, y + h * 1.12, z], [x + r * 1.35, y, z]], r * 0.09, 6, sh(C.metal, 0.8)); K.lcyl(x, y, y + h, z, r * 1.05, r, sh(c, 0.76));
  };
  T.kasten = (x, y, z, b, t, h, R) => { const c = sh(R() < 0.4 ? C.hull2 : C.hull, 0.78 + R() * 0.2), H = K.hull("hull", { x0: x - b / 2, x1: x + b / 2, z0: z - t / 2, z1: z + t / 2 }, [[y, 0], [y + h * 0.75, 0.02], [y + h, h * 0.2]], c, { cut: Math.min(b, t) * 0.12, dirt: false, lod: false }); K.lbox(x - b / 2, y, z - t / 2, x + b / 2, y + h, z + t / 2, sh(c, 0.76), { nah: b * h < 12 }); const F = H.F[Math.floor(R() * 4)]; if (F.w > 0.7) T.lueftung(F, F.w * 0.18, F.w * 0.82, F.h * 0.2, F.h * 0.8); if (b > 1.4 && t > 1.4) { const r = Math.min(b, t) * 0.27; K.cyl("tech", [x, y + h, z], [x, y + h + 0.16, z], r, 10, sh(C.tech, 0.9)); K.cyl("tech", [x, y + h + 0.16, z], [x, y + h + 0.2, z], r * 0.8, 10, DK); } };
  T.luke = (x, y, z, b) => { K.hull("hull", { x0: x - b / 2, x1: x + b / 2, z0: z - b / 2, z1: z + b / 2 }, [[y, 0], [y + 0.25, 0.04], [y + 0.34, 0.14]], sh(C.hull2, 0.85), { cut: b * 0.22, dirt: false, lod: false }); K.beam("metal", [x - b * 0.2, y + 0.42, z], [x + b * 0.2, y + 0.42, z], 0.07, sh(C.metal, 0.7)); };
  T.abzug = (x, y, z, r, h) => { K.lathe("metal", [x, 0, z], UP, 10, [[y, r * 1.3, 0.7], [y + h * 0.12, r * 1.3, 0.7], [y + h * 0.14, r, 0.85], [y + h * 0.72, r, 0.95], [y + h * 0.74, r * 1.45], [y + h * 0.9, r * 1.45], [y + h, r * 0.7, 0.8]], sh(C.metal, 0.85), { cap: true }); };
  /* Kondensator: schlanker Mast mit Lamellen (typisch für trockene Welten) */
  T.kondensator = (x, y, z, h) => { const n = lo ? 8 : 12, r = h * 0.045, c = sh(C.hull, 0.95); K.lathe("hull", [x, 0, z], UP, n, [[y, r * 3.2, 0.7], [y + h * 0.05, r * 3, 0.75], [y + h * 0.09, r * 1.3, 0.85], [y + h * 0.42, r * 1.1], [y + h * 0.44, r * 1.9], [y + h * 0.56, r * 1.9], [y + h * 0.58, r, 0.7], [y + h * 0.66, r, 0.7], [y + h * 0.68, r * 1.6], [y + h * 0.76, r * 1.6], [y + h * 0.78, r * 0.7, 0.7], [y + h * 0.9, r * 0.6, 0.7], [y + h, 0.01]], c); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6, d = [Math.cos(a), 0, Math.sin(a)]; K.beam("metal", [x + d[0] * r, y + h * 0.5, z + d[2] * r], [x + d[0] * r * 4.2, y + h * 0.46, z + d[2] * r * 4.2], r * 0.7, sh(C.metal, 0.8), r * 2.4); } K.lcyl(x, y, y + h, z, r * 2, r * 0.6, sh(c, 0.76), { nah: h < 7 }); };
  T.lampe = (x, y, z, h, m) => { m = m || "warm"; K.lathe("tech", [x, 0, z], UP, 8, [[y, 0.22, 0.8], [y + 0.3, 0.2, 0.9], [y + 0.36, 0.08], [y + h, 0.07]], sh(C.tech, 1.0)); K.lathe("hull", [x, 0, z], UP, 10, [[y + h, 0.1], [y + h + 0.06, 0.34], [y + h + 0.14, 0.34], [y + h + 0.16, 0.2]], sh(C.hull, 0.9)); K.kugel(m, [x, y + h + 0.32, z], 0.24, 0.24, 0.24, sh(C[m], 0.45), 1); };
  T.leuchtfeuer = (x, y, z, r) => { K.cyl("tech", [x, y, z], [x, y + r, z], r * 0.8, 8, sh(C.tech, 0.8)); K.kugel("neon", [x, y + r * 1.5, z], r * 0.6, r * 0.7, r * 0.6, sh(C.neon, 0.45), 1); };

  /* Dach füllen: Teile ohne Überschneidung verteilen. art = Liste erlaubter Teile */
  T.dach = (D, dichte, id, o) => {
    o = o || {}; const R = K.r(id), w = D.x1 - D.x0, d = D.z1 - D.z0, m = o.rand == null ? 0.8 : o.rand; if (w < 2.2 || d < 2.2) return; const belegt = (o.frei || []).slice(), y = D.y, s = clamp(Math.sqrt(Math.min(w, d)) / 3.4, 0.55, o.max || 2.4);
    const setz = (r, mitte) => { for (let i = 0; i < 14; i++) { const x = mitte && !i ? (D.x0 + D.x1) / 2 : D.x0 + m + r + R() * Math.max(0, w - 2 * (m + r)), z = mitte && !i ? (D.z0 + D.z1) / 2 : D.z0 + m + r + R() * Math.max(0, d - 2 * (m + r)); if (w < 2 * (r + m * 0.5) || d < 2 * (r + m * 0.5)) return null; if (belegt.every((q) => Math.hypot(q[0] - x, q[1] - z) > q[2] + r + 0.25)) { belegt.push([x, z, r]); return [x, z]; } } return null; };
    const n = Math.min(o.maxN || 40, Math.round((2 + w * d / 26 / s) * dichte)), art = o.art || ["kasten", "kasten", "schuessel", "luke", "abzug", "mast", "kasten", "kondensator", "abzug", "kugel", "tank"];
    for (let i = 0; i < n; i++) {
      const a = i < (o.erst || []).length ? o.erst[i] : art[Math.floor(R() * art.length)], k = s * (0.75 + R() * 0.55); let q;
      if (a === "kasten") { const b = (1.3 + R() * 1.4) * k, t = (1.2 + R()) * k; if ((q = setz(Math.hypot(b, t) / 2))) T.kasten(q[0], y, q[1], b, t, (0.8 + R() * 0.8) * k, R); }
      else if (a === "schuessel") { if ((q = setz(1.15 * k))) T.schuessel(q[0], y, q[1], 1.05 * k, (o.az == null ? 0.6 : o.az) + (R() - 0.5) * 0.5, 0.5 + R() * 0.4); }
      else if (a === "luke") { if ((q = setz(0.8 * k))) T.luke(q[0], y, q[1], 1.1 * k); }
      else if (a === "abzug") { if ((q = setz(0.5 * k))) T.abzug(q[0], y, q[1], 0.24 * k, (1 + R()) * k); }
      else if (a === "mast") { if ((q = setz(0.6 * k))) T.gittermast(q[0], y, q[1], (3.2 + R() * 3) * k * (o.mast || 1), 0.7 * k); }
      else if (a === "kondensator") { if ((q = setz(0.7 * k))) T.kondensator(q[0], y, q[1], (2.6 + R() * 1.4) * k); }
      else if (a === "kugel") { if ((q = setz(1.1 * k))) T.radarkugel(q[0], y, q[1], 0.95 * k); }
      else if (a === "tank") { if ((q = setz(1.45 * k))) T.tank(q[0], y, q[1], 1.0 * k, 2.3 * k); }
    }
    return belegt;
  };

  /* ---------- Fassaden füllen ---------- Achsen mit wiederkehrendem Muster, je Stockwerk leicht verändert.
     o: fh, v0, nf, R, sperr (belegte Bereiche im untersten Stock [[a, b], …]), waben 0 … 1, zahl */
  T.wand = (F, o) => {
    const R = o.R, m = 0.45, w = F.w - 2 * m; if (w < 1.6) return; const n = Math.max(1, Math.round(w / (o.achse || 3.1))), cw = w / n, fh = o.fh, G = []; let i = 0;
    while (i < n) { const k = R(), l = Math.min(n - i, k < 0.4 ? 1 : k < 0.75 ? 2 : 3); G.push({ a: i, l: l, t: R() < (o.waben || 0) ? "wabe" : R() < 0.62 || n < 3 ? "schlitz" : R() < 0.45 ? "auge" : R() < 0.5 ? "rohr" : "gitter" }); i += l; }
    for (let f = 0; f < o.nf; f++) {
      const y = o.v0 + f * fh; if (y + fh * 0.8 > F.h) break;
      G.forEach((g) => {
        const u0 = m + g.a * cw, u1 = u0 + g.l * cw, sp = (a, b) => f === 0 && (o.sperr || []).some((q) => q[0] < b && q[1] > a), zu = sp(u0, u1), k = R(), k2 = R(); if (zu) { if (g.l > 1) for (let q = 0; q < g.l; q++) { const a = u0 + q * cw; if (!sp(a, a + cw)) T.fenster(F, a + 0.4, a + cw - 0.4, y + fh * 0.4, y + fh * 0.68, { R: R }); } return; } let t = g.t; if (k < 0.14) t = "gitter"; else if (k < 0.2) t = "schlitz";
        if (t === "wabe") { for (let q = 0; q < g.l; q++) if (R() < 0.85) T.wabe(F, u0 + q * cw + 0.12, u0 + (q + 1) * cw - 0.12, y + 0.25, y + fh - 0.12, 0.7 + k2 * 0.8, R); }
        else if (t === "schlitz") { if (o.balkon && k2 < o.balkon && g.l > 1) { T.fenster(F, u0 + 0.35, u1 - 0.35, y + 0.3, y + fh * 0.76, { R: R }); T.balkon(F, u0 + 0.1, u1 - 0.1, y + 0.05, 1.3); } else T.fenster(F, u0 + 0.4, u1 - 0.4, y + fh * 0.4, y + fh * (0.66 + k2 * 0.08), { R: R }); if (!lo && k2 > 0.7) T.platte(F, u0 + 0.25, u1 - 0.25, y + fh * 0.08, y + fh * 0.26, 0.1, sh(C.hull, 0.9)); }
        else if (t === "auge") { for (let q = 0; q < g.l; q++) T.bullauge(F, u0 + (q + 0.5) * cw, y + fh * 0.55, Math.min(0.52, fh * 0.17), { R: R }); }
        else if (t === "gitter") { if (k2 < 0.55) T.lueftung(F, u0 + 0.45, u0 + Math.min(g.l * cw - 0.4, 1.7), y + fh * 0.42, y + fh * 0.68); else T.platte(F, u0 + 0.3, u1 - 0.3, y + fh * 0.2, y + fh * 0.85, 0.12, sh(k2 < 0.65 ? C.acc : C.hull, 0.92)); }
      });
    }
    G.filter((g) => g.t === "rohr").slice(0, 3).forEach((g) => { const u = m + (g.a + 0.5) * cw; [0, 0.42].forEach((q, j) => T.fallrohr(F, u + q, Math.max(0.6, o.v0 - 0.2 + j * 0.6), Math.min(F.h - 0.4, o.v0 + o.nf * fh - 0.5 - j * 0.8), 0.11)); });
  };

  /* ---------- Hof, Boden, Pflanzen ---------- */
  T.boden = (r, y, col, cut) => { K.hull("gnd", r, [[0, 0], [y, 0]], col || C.ground, { cut: cut == null ? 0.8 : cut, dirt: false, lod: false }); K.lf([[r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0], [r.x0, y, r.z0]], UP, sh(col || C.ground, 0.76), { proj: "top", boden: true }); };
  T.mauer = (a, b, h, t, R) => {
    const d = sub(b, a), l = len(d); if (l < 0.4) return; const F = face(add(a, mul(cross(mul(d, 1 / l), UP), t / 2)), mul(d, 1 / l), UP, l, h), n = Math.max(1, Math.round(l / 4.2)), s = l / n;
    for (let i = 0; i < n; i++) { const c = T.hell(R, 0.05); K.fbox("hull", F, i * s + 0.18, (i + 1) * s - 0.18, 0, h * 0.86, -t * 0.88, -t * 0.12, c, 0, true); K.fbox("hull", F, i * s, (i + 1) * s, h * 0.86, h, -t * 1.05, t * 0.05, sh(c, 1.04), 0.04, true); if (R() < 0.4 && !lo) K.fbox("tech", F, i * s + s * 0.3, i * s + s * 0.7, h * 0.4, h * 0.52, -t * 0.12, -t * 0.08, DK); }
    for (let i = 0; i <= n; i++) K.fbox("hull", F, Math.max(0, i * s - 0.28), Math.min(l, i * s + 0.28), 0, h * 1.08, -t * 1.2, t * 0.2, sh(C.hull, 0.88), 0.05, true); K.lfbox(F, 0, l, 0, h, -t, 0, sh(C.hull, 0.76));
  };
  T.zaun = (a, b, h) => { const l = len(sub(b, a)); if (l < 0.4) return; const n = Math.max(1, Math.round(l / 2.4)); for (let i = 0; i <= n; i++) { const p = lerp3(a, b, i / n); K.lathe("tech", [p[0], 0, p[2]], UP, 6, [[p[1], 0.14, 0.8], [p[1] + h * 0.9, 0.09], [p[1] + h, 0.13], [p[1] + h + 0.08, 0.05]], sh(C.tech, 1.1), { cap: true }); if (i % 2 === 0) K.kugel("glow", [p[0], p[1] + h + 0.12, p[2]], 0.09, 0.09, 0.09, sh(C.glow, 0.4), 0); } [0.25, 0.52, 0.8].forEach((k) => K.beam("metal", add(a, [0, h * k, 0]), add(b, [0, h * k, 0]), 0.06, sh(C.metal, 0.75))); const m = lerp3(a, b, 0.5), w = Math.abs(b[0] - a[0]) / 2 + 0.03, z = Math.abs(b[2] - a[2]) / 2 + 0.03; K.lbox(m[0] - w, a[1], m[2] - z, m[0] + w, a[1] + h * 0.8, m[2] + z, sh(C.metal, 0.5), { nah: true }); };
  T.busch = (x, y, z, r, R) => { const c = lerp3(C.plant, C.plant2, R()); for (let i = 0; i < (lo ? 1 : 3); i++) { const a = R() * TAU, d = i ? r * 0.55 : 0, q = r * (i ? 0.55 : 0.85) * (0.85 + R() * 0.3); K.kugel("org", [x + Math.cos(a) * d, y + q * 0.6, z + Math.sin(a) * d], q, q * 0.8, q, sh(c, 0.6), 1, sh(c, 1.2)); } };
  T.baum = (x, y, z, h, R) => { const c = lerp3(C.plant, C.plant2, R()), l = (R() - 0.5) * h * 0.12, k = [x + l, y + h * 0.62, z + l * 0.6]; K.rohr("org", [[x, y, z], [x + l * 0.3, y + h * 0.3, z], k], h * 0.035, 6, C.bark); for (let i = 0; i < (lo ? 2 : 5); i++) { const a = i * 1.9 + R(), q = h * (0.2 + R() * 0.08), d = i ? h * 0.17 : 0; K.kugel("org", [k[0] + Math.cos(a) * d, k[1] + (i ? R() * 0.12 : 0.18) * h, k[2] + Math.sin(a) * d], q, q * 0.62, q, sh(c, 0.55), 1, sh(c, 1.25)); } K.lcyl(x, y, y + h * 0.5, z, h * 0.04, h * 0.03, C.bark, { nah: h < 5 }); K.lcyl(k[0], y + h * 0.45, y + h * 0.95, k[2], h * 0.32, h * 0.14, sh(c, 0.95), { nah: h < 5 }); };
  /* fremde Sukkulente: dicke Blätter aus einem Punkt */
  T.stachel = (x, y, z, r, R) => { const n = lo ? 5 : 9, c = lerp3(C.plant, C.plant2, R()); for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.4, t = 0.5 + R() * 0.7, d = [Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)], l = r * (0.8 + R() * 0.5); K.lathe("org", [x, y, z], norm(d), 5, [[0, r * 0.1, 0.6], [l * 0.5, r * 0.15, 0.9], [l, 0.005, 1.3]], c); } };
  T.pflanze = (x, y, z, s, R) => { const k = R(); if (k < 0.42) T.busch(x, y, z, 0.7 * s, R); else if (k < 0.75) T.stachel(x, y, z, 1.0 * s, R); else T.baum(x, y, z, 3.6 * s, R); };
  T.kuebel = (x, y, z, b, R) => { K.hull("hull", { x0: x - b / 2, x1: x + b / 2, z0: z - b / 2, z1: z + b / 2 }, [[y, 0.08], [y + 0.5, 0], [y + 0.62, 0], [y + 0.62, 0.14], [y + 0.5, 0.16, 0.5]], sh(C.hull, 0.86), { cut: b * 0.24, lod: false, deckC: sh(C.bark, 0.6), dirt: false }); K.lbox(x - b / 2, y, z - b / 2, x + b / 2, y + 0.6, z + b / 2, sh(C.hull, 0.75), { nah: true }); T.pflanze(x, y + 0.5, z, b * 0.55, R); };
  T.bank = (x, y, z, l, quer) => { const a = quer ? 0.32 : l / 2, b = quer ? l / 2 : 0.32; K.hull("hull", { x0: x - a, x1: x + a, z0: z - b, z1: z + b }, [[y, 0.1], [y + 0.34, 0.06], [y + 0.36, 0], [y + 0.46, 0]], sh(C.hull, 0.9), { cut: 0.12, lod: false, dirt: false }); };
  T.kiste = (x, y, z, s, R) => { const c = sh([C.hull2, C.acc, C.tech, C.hull][Math.floor(R() * 4)], 0.7 + R() * 0.3); K.hull("hull", { x0: x - s * 0.7, x1: x + s * 0.7, z0: z - s * 0.5, z1: z + s * 0.5 }, [[y, 0.04], [y + 0.08, 0], [y + s * 0.8, 0], [y + s * 0.88, 0.06]], c, { cut: s * 0.12, lod: false, dirt: false }); K.lbox(x - s * 0.7, y, z - s * 0.5, x + s * 0.7, y + s * 0.85, z + s * 0.5, sh(c, 0.76), { nah: true }); };
  /* Statue: Wächterfigur mit Stab, Ringskulptur oder Obelisk */
  T.statue = (x, y, z, h, art, col) => {
    const c = col || sh(C.hull, 0.92), n = lo ? 10 : 18;
    if (art === "figur") {
      const e = { sx: 1, sz: 0.72, smooth: false };
      K.lathe("hull", [x, y, z], UP, n, [[0, h * 0.17, 0.8], [h * 0.04, h * 0.17, 0.85], [h * 0.06, h * 0.145, 0.8], [h * 0.36, h * 0.105, 0.95], [h * 0.52, h * 0.088], [h * 0.55, h * 0.098, 0.7], [h * 0.58, h * 0.092], [h * 0.72, h * 0.128], [h * 0.79, h * 0.135], [h * 0.825, h * 0.07], [h * 0.84, h * 0.038, 0.7]], c, e);
      K.lathe("hull", [x, y, z], UP, n, [[h * 0.835, h * 0.04, 0.8], [h * 0.86, h * 0.058], [h * 0.915, h * 0.062], [h * 0.965, h * 0.044], [h * 0.99, h * 0.002]], sh(c, 1.05), { sx: 0.92, sz: 1.05, smooth: true }); K.fbox("tech", face([x - h * 0.036, y + h * 0.89, z + h * 0.052], [1, 0, 0], UP, h * 0.072, h * 0.02), 0, h * 0.072, 0, h * 0.016, 0, h * 0.02, DK); K.quad("hull", [x, y + h * 0.92, z - h * 0.075], [x, y + h * 0.92, z + h * 0.03], [x, y + h * 1.03, z - h * 0.02], [x, y + h * 1.02, z - h * 0.09], c); K.quad("hull", [x, y + h * 0.92, z + h * 0.03], [x, y + h * 0.92, z - h * 0.075], [x, y + h * 1.02, z - h * 0.09], [x, y + h * 1.03, z - h * 0.02], c);
      [-1, 1].forEach((s) => { K.kugel("hull", [x + s * h * 0.135, y + h * 0.775, z], h * 0.05, h * 0.045, h * 0.055, c, 1); K.cyl("hull", [x + s * h * 0.142, y + h * 0.77, z], [x + s * h * 0.155, y + h * 0.6, z + h * 0.035], h * 0.03, 8, c, h * 0.026); });
      K.cyl("hull", [x + h * 0.155, y + h * 0.6, z + h * 0.035], [x + h * 0.15, y + h * 0.62, z + h * 0.16], h * 0.026, 8, c, h * 0.02); K.cyl("hull", [x - h * 0.155, y + h * 0.6, z + h * 0.035], [x - h * 0.06, y + h * 0.63, z + h * 0.13], h * 0.026, 8, c, h * 0.02);
      K.cyl("metal", [x + h * 0.15, y, z + h * 0.17], [x + h * 0.15, y + h * 0.98, z + h * 0.17], h * 0.011, 8, sh(C.metal, 0.8)); K.kugel("glow", [x + h * 0.15, y + h * 1.01, z + h * 0.17], h * 0.032, h * 0.032, h * 0.032, sh(C.glow, 0.4), 1);
      K.lcyl(x, y, y + h * 0.55, z, h * 0.15, h * 0.09, sh(c, 0.76)); K.lcyl(x, y + h * 0.55, y + h * 0.82, z, h * 0.09, h * 0.14, sh(c, 0.76)); K.lcyl(x, y + h * 0.82, y + h, z, h * 0.06, h * 0.04, sh(c, 0.9));
    } else if (art === "ring") {
      const m = [x, y + h * 0.56, z], tor = (ax, r, t, cc, mat) => { const u = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : UP)), w = cross(ax, u), N = lo ? 16 : 30; for (let i = 0; i < N; i++) { const p = (k) => { const a = k / N * TAU; return add(m, add(mul(u, Math.cos(a) * r), mul(w, Math.sin(a) * r))); }; K.beam(mat || "hull", p(i), p(i + 1), t, cc, t * 1.7); } };
      K.lathe("hull", [x, y, z], UP, 8, [[0, h * 0.16, 0.75], [h * 0.05, h * 0.15, 0.8], [h * 0.16, h * 0.05]], c, { cap: true }); tor(norm([0.25, 0.1, 1]), h * 0.42, h * 0.045, c); tor(norm([1, 0.5, 0.2]), h * 0.32, h * 0.035, sh(C.metal, 0.9), "metal"); tor(norm([-0.4, 1, 0.3]), h * 0.23, h * 0.03, sh(C.acc, 0.9)); K.kugel("glow", m, h * 0.09, h * 0.09, h * 0.09, sh(C.glow, 0.45), lo ? 1 : 2); K.lcyl(x, y, y + h * 0.2, z, h * 0.15, h * 0.06, sh(c, 0.76)); K.lcyl(x, y + h * 0.2, y + h * 0.9, z, h * 0.3, h * 0.3, sh(c, 0.8));
    } else {
      const b = h * 0.09, H = K.hull("hull", { x0: x - b, x1: x + b, z0: z - b, z1: z + b }, [[y, -b * 0.5, 0.8], [y + h * 0.06, -b * 0.5, 0.85], [y + h * 0.08, 0], [y + h * 0.86, b * 0.42], [y + h, b * 0.93, 1.05]], c, { cut: b * 0.3, dirt: false }); H.F.forEach((F, s) => { K.fq("glow", F, F.w * 0.42, F.w * 0.58, F.h * 0.12, F.h * 0.72, 0.02, sh(C.glow, 0.35)); for (let i = 0; i < 4; i++) T.zeichen(F, F.w * 0.18, F.h * (0.74 + i * 0.05), F.h * 0.035, s * 9 + i, "tech", C.mark, 0.02); });
    }
  };
  /* Brunnen: Becken, Schalen, Wasserstrahlen. h = Höhe der Fontäne */
  T.brunnen = (x, y, z, r, h) => {
    const n = lo ? 16 : 32, c = sh(C.hull, 0.95), s = Math.min(r * 0.42, h * 0.3);
    K.drum("hull", x, z, n, [[y, r, 0.8], [y + 0.55, r], [y + 0.7, r * 0.99, 1.05], [y + 0.7, r * 0.9, 1.02], [y + 0.25, r * 0.89, 0.55]], c, { capC: sh(C.glass, 1.2), dirt: false, nur: true }); K.lathe("wat", [x, 0, z], UP, n, [[y + 0.5, r * 0.895], [y + 0.5, 0.001]], C.water);
    for (let k = 0; k < (lo ? 6 : 12); k++) { const a = k / (lo ? 6 : 12) * TAU, d = [Math.sin(a), Math.cos(a)]; K.fq("glow", K.df(x, z, r * 0.995, a, y + 0.18, r * 0.2, 0.2), r * 0.03, r * 0.17, 0, 0.14, 0.03, sh(C.glow, 0.35)); if (k % 2 === 0) { const P = []; for (let i = 0; i <= 7; i++) { const t = i / 7, q = r * 0.8 - t * (r * 0.8 - s * 0.7); P.push([x + d[0] * q, y + 0.5 + Math.sin(t * Math.PI * 0.94) * h * 0.3, z + d[1] * q]); } K.rohr("wat", P, Math.max(0.05, r * 0.014), 5, C.water); } }
    K.lathe("hull", [x, 0, z], UP, n, [[y + 0.3, s * 0.42, 0.7], [y + h * 0.22, s * 0.2, 0.85], [y + h * 0.26, s * 0.75, 0.9], [y + h * 0.32, s, 1.05], [y + h * 0.32, s * 0.92], [y + h * 0.28, s * 0.86, 0.5], [y + h * 0.28, s * 0.2, 0.5], [y + h * 0.44, s * 0.13, 0.85], [y + h * 0.47, s * 0.42, 0.9], [y + h * 0.52, s * 0.55, 1.05], [y + h * 0.52, s * 0.48], [y + h * 0.49, s * 0.45, 0.5], [y + h * 0.49, 0.01, 0.5]], c);
    K.lathe("wat", [x, 0, z], UP, n, [[y + h * 0.31, s * 0.9], [y + h * 0.31, s * 0.14]], C.water); for (let k = 0; k < (lo ? 5 : 10); k++) { const a = (k + 0.5) / (lo ? 5 : 10) * TAU, d = [Math.sin(a), Math.cos(a)], P = [[0.93, 0.312], [1.06, 0.3], [1.16, 0.2], [1.2, 0.0]].map((e) => [x + d[0] * s * e[0], Math.max(y + 0.45, y + h * e[1]), z + d[1] * s * e[0]]); K.rohr("wat", P, Math.max(0.05, s * 0.05), 5, C.water); } K.lathe("wat", [x, 0, z], UP, 8, [[y + h * 0.5, s * 0.1], [y + h * 0.85, s * 0.06], [y + h * 0.97, s * 0.13], [y + h, 0.01]], sh(C.water, 1.2));
    K.lcyl(x, y, y + h * 0.3, z, s * 0.5, s, sh(c, 0.76)); K.lcyl(x, y + h * 0.3, y + h * 0.95, z, s * 0.5, s * 0.08, sh(C.water, 1.0));
  };
  /* Säule mit Kapitell und Lichtring */
  T.saeule = (x, y, z, h, r) => { const n = lo ? 8 : 14, c = sh(C.hull, 0.95); K.lathe("hull", [x, 0, z], UP, n, [[y, r * 1.6, 0.8], [y + h * 0.05, r * 1.6, 0.85], [y + h * 0.07, r * 1.1], [y + h * 0.8, r * 0.88], [y + h * 0.82, r * 0.7, 0.5], [y + h * 0.86, r * 0.7, 0.5], [y + h * 0.88, r * 1.3], [y + h * 0.97, r * 1.45], [y + h, r * 1.2, 1.05]], c, { cap: true }); K.lathe("glow", [x, 0, z], UP, n, [[y + h * 0.825, r * 0.74], [y + h * 0.855, r * 0.74]], sh(C.glow, 0.4)); K.lcyl(x, y, y + h, z, r * 1.2, r, sh(c, 0.76)); };
  T.lkasten = (x0, y0, z0, x1, y1, z1, c) => K.lbox(x0, y0, z0, x1, y1, z1, sh(c, 0.76));
  T.acht = acht; T.strip = strip; T.DK = DK;
  return T;
}
