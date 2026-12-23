// ===== scifi/archiv_wueste/wohnhaus_bungalow.js · Vorrat für einen späteren Wüsten-Style (Stand v0.3, erster Entwurf) =====
// Wird NICHT geladen (steht nicht in MODULES). Noah fand diesen Entwurf gut für ein Wüsten-Setting: Kuppeln, Bullaugen, runde Ecken, Rippen-Traufe.
// Dazu gehören bauteile.js (alte Formensprache) und tex.js (alte Hüllen-Textur) im selben Ordner.
// Beim Einbau: bungalow nutzt q.kuppeln, wohnhaus q.dach === "kuppel"; diese Regler gibt es in types.js nicht mehr (dort heißen sie q.aufbauten und q.dach).
import { add, sub, mul, lerp3, cross, norm, len, sh, face, teil, clamp, TAU, UP } from "ac/scifi/kit.js";
import { L2 } from "ac/core.js";

const rect = (cx, cz, w, d) => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
const inn = (r, a, b) => ({ x0: r.x0 + a, x1: r.x1 - a, z0: r.z0 + (b == null ? a : b), z1: r.z1 - (b == null ? a : b) });
const num = (n) => Math.round(n).toLocaleString("de-DE");

/* Hof mit Zaun oder Mauer, Weg, Garten; tor = x-Lage des Eingangs */
function hof(K, T, r, art, b, gruen, tor, R, frei) {
  if (art === "keiner") return; const v = b * 1.35 + 1.5, g = { x0: r.x0 - b, x1: r.x1 + b, z0: r.z0 - b, z1: r.z1 + v }, y = 0.08, h = art === "mauer" ? 2.1 : 1.35, C = K.C, m = 1.7;
  T.boden(g, y, C.ground, 0.3);
  const tx = clamp(tor, g.x0 + 3, g.x1 - 3), P = { a: [g.x0, 0, g.z1], b: [tx - m, 0, g.z1], c: [tx + m, 0, g.z1], d: [g.x1, 0, g.z1], e: [g.x1, 0, g.z0], f: [g.x0, 0, g.z0] };
  [[P.a, P.b], [P.c, P.d], [P.d, P.e], [P.e, P.f], [P.f, P.a]].forEach((s) => (art === "mauer" ? T.mauer(s[0], s[1], h, 0.42, R) : T.zaun(s[0], s[1], h)));
  [-1, 1].forEach((s) => { const x = tx + s * (m + 0.1); K.hull("hull", { x0: x - 0.42, x1: x + 0.42, z0: g.z1 - 0.62, z1: g.z1 + 0.22 }, [[0, -0.08], [0.4, -0.08], [0.5, 0], [h + 0.5, 0.05], [h + 0.75, 0.22]], sh(C.hull, 0.92), { cut: 0.16, lod: false }); K.lbox(x - 0.4, 0, g.z1 - 0.6, x + 0.4, h + 0.7, g.z1 + 0.2, sh(C.hull, 0.8)); K.fq("glow", face([x - 0.1, 0.8, g.z1 + 0.22], [1, 0, 0], UP, 0.2, 1), 0, 0.2, 0, 0.9, 0.0, sh(C.glow, 0.35)); });
  /* Weg aus Platten zum Haus */
  for (let z = g.z1 - 0.9; z > r.z1 + 1.4; z -= 1.25) K.hull("hull", rect(tx + (tor - tx) * (g.z1 - z) / Math.max(1, g.z1 - r.z1), z, 2.1, 1.02), [[y, 0], [y + 0.07, 0.03]], T.hell(R, 0.07), { cut: 0.16, lod: false, dirt: false });
  const bel = (frei || []).slice();
  if (gruen > 0.05) [-1, 1].forEach((s) => {   /* Beete vorne links und rechts vom Weg */
    const x0 = s < 0 ? g.x0 + 0.9 : tx + 2, x1 = s < 0 ? tx - 2 : g.x1 - 0.9, z1 = g.z1 - 0.9, z0 = Math.max(r.z1 + 2.2, z1 - 1.4 - b * 0.3); if (x1 - x0 < 1.4 || z1 - z0 < 0.8) return; const bt = { x0: x0, x1: x1, z0: z0, z1: z1 };
    K.hull("hull", bt, [[y, 0], [y + 0.32, 0], [y + 0.36, 0.2], [y + 0.26, 0.22, 0.5]], sh(C.hull, 0.82), { cut: 0.35, lod: false, deckC: C.bark, dirt: false }); const k = Math.max(1, Math.round((x1 - x0) * (z1 - z0) * gruen * 0.55)); for (let i = 0; i < Math.min(k, 26); i++) T.pflanze(x0 + 0.6 + R() * (x1 - x0 - 1.2), y + 0.24, z0 + 0.5 + R() * Math.max(0, z1 - z0 - 1), 0.75 + R() * 0.5, R); bel.push([(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2]);
  });
  /* Grünflächen hinten und an den Seiten, darin Pflanzen */
  if (gruen > 0.05 && b > 2.4) { const e = 0.9, gr = lerp3(C.plant, C.ground, 0.45); [{ x0: g.x0 + e, x1: r.x0 - 1.1, z0: g.z0 + e, z1: r.z1 - 2 }, { x0: r.x1 + 1.1, x1: g.x1 - e, z0: g.z0 + e, z1: r.z1 - 2 }, { x0: r.x0 - 0.6, x1: r.x1 + 0.6, z0: g.z0 + e, z1: r.z0 - 1.1 }].forEach((q, k) => {
    if (k < 2) { const an = bel.filter((o) => (k ? o[0] > r.x1 - 2 : o[0] < r.x0 + 2) && Math.abs(o[0]) > 0.1 && o[2] < 7); an.forEach((o) => { if (k) q.x0 = Math.max(q.x0, Math.min(o[0] + o[2] * 0.8, q.x1)); else q.x1 = Math.min(q.x1, Math.max(o[0] - o[2] * 0.8, q.x0)); }); }
    const bw = q.x1 - q.x0, bt = q.z1 - q.z0; if (bw < 1.1 || bt < 1.1) return; K.hull("feld", q, [[y, 0], [y + 0.14, 0.02]], sh(gr, 0.9), { cut: Math.min(bw, bt) * 0.3, seg: 3, lod: false, dirt: false }); const m = Math.min(34, Math.round(bw * bt * gruen * 0.3)), L = []; for (let i = 0; i < m * 5 && L.length < m; i++) { const x = q.x0 + 0.6 + R() * (bw - 1.2), zz = q.z0 + 0.6 + R() * (bt - 1.2), s = 0.8 + R() * 0.7; if (bel.some((o) => Math.hypot(o[0] - x, o[1] - zz) < o[2] * 0.9 + 0.5) || L.some((o) => Math.hypot(o[0] - x, o[1] - zz) < 0.9 * (o[2] + s) * 0.6)) continue; L.push([x, zz, s]); T.pflanze(x, y + 0.12, zz, s, R); } }); }
  if (b > 3.5) { T.kondensator(g.x1 - b * 0.42, y, r.z1 - 1, 3.2 + b * 0.12); T.lampe(tx - 2.3, y, g.z1 - 1.0, 2.5); if (b > 6) { T.tank(g.x0 + b * 0.45, y, r.z0 + 1.5, Math.min(1.5, b * 0.16), Math.min(3.6, b * 0.42)); T.kiste(g.x1 - b * 0.5, y, r.z0 + 1.5, 1.1, R); T.kiste(g.x1 - b * 0.5 + 0.3, y, r.z0 + 3.0, 0.8, R); } }
}
const kuppel = (K, T, x, y, z, r, h, o) => {   /* Kuppel mit Sockelring, Rippen und Bullaugen */
  o = o || {}; const n = K.lo ? 14 : 28, C = K.C, P = [[y, r * 1.06, 0.8], [y + 0.32, r * 1.06, 0.88], [y + 0.4, r]], s = h - 0.4; for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2 * 0.93; P.push([y + 0.4 + Math.sin(a) * s, Math.cos(a) * r, 0.94 + i * 0.012]); }
  K.drum("hull", x, z, n, P, o.col || C.hull, { smooth: true, dirt: y < 0.3, bild: false }); const t = P[P.length - 1]; K.cyl("tech", [x, t[0] - 0.05, z], [x, t[0] + 0.22, z], t[1] * 1.25, 10, sh(C.tech, 0.9)); if (r > 1.8) T.leuchtfeuer(x, t[0] + 0.2, z, 0.16);
  const k = o.rippen == null ? 6 : o.rippen; for (let i = 0; i < k; i++) { const a = i / k * TAU + (o.a || 0.4); for (let j = 2; j < P.length - 2; j++) { const p = (q) => [x + Math.sin(a) * q[1] * 1.012, q[0], z + Math.cos(a) * q[1] * 1.012]; K.beam("hull", p(P[j]), p(P[j + 1]), Math.max(0.12, r * 0.06), sh(C.hull, 0.86), 0.1); } }
};

/* ==================== Wohnhaus ==================== */
function wohnhaus(K, T, q) {
  const C = K.C, R = K.r(1), fh = 3.1, r = rect(0, 0, q.w, q.d), nu = Math.ceil(q.f / 2), no = q.f - nu, y1 = nu * fh + 0.55, tx = (R() < 0.5 ? -1 : 1) * q.w * (0.08 + R() * 0.12), tw = 1.7;
  const A = T.koerper(r, 0, y1, { cut: Math.min(1.5, q.w * 0.11), seg: 3, fuss: 0.32, tap: 0.22 }), F = A.F[0], ut = F.w / 2 + tx;
  T.wand(F, { fh: fh, v0: 0.25, nf: nu, R: K.r(2), sperr: [[ut - 1.7, ut + 1.7]], balkon: 0.25 }); [1, 2, 3].forEach((s) => T.wand(A.F[s], { fh: fh, v0: 0.25, nf: nu, R: K.r(2 + s) }));
  T.tuer(A.G[0], A.G[0].w / 2 + tx, tw, 2.35, { back: 0.9 }); T.schriftband(F, ut + 1.55, 1.9, 0.34, 3, "tech", 3);
  K.fbox("hull", A.G[0], A.G[0].w / 2 + tx - tw * 0.95, A.G[0].w / 2 + tx + tw * 0.95, 2.95, 3.14, 0, 1.75, sh(C.acc, 0.9), 0.06, true);
  let top = A, y = y1, rr = r;
  if (no > 0) {
    const a = Math.min(1.1, q.w * 0.07), v = Math.min(2.6, q.d * 0.2); rr = { x0: r.x0 + a, x1: r.x1 - a, z0: r.z0 + 0.5, z1: r.z1 - v }; T.fuge(inn(rr, 0.1), y1 - 0.4, y1 + 0.35, 0.3, { cut: 0.9, id: 21 }); y = y1 + 0.35; const y2 = y + no * fh + 0.3;
    top = T.koerper(rr, y, y2, { cut: Math.min(1.3, q.w * 0.1), seg: 3, tap: 0.16 }); top.F.forEach((G, s) => T.wand(G, { fh: fh, v0: 0.1, nf: no, R: K.r(11 + s), balkon: 0.2 })); y = y2;
    const e = A.deck, h = e.y; T.gelaender([[e.x0 + 0.25, h, rr.z1], [e.x0 + 0.25, h, e.z1 - 0.1], [e.x1 - 0.25, h, e.z1 - 0.1], [e.x1 - 0.25, h, rr.z1]], 1.35); T.kuebel(e.x0 + 1.4, h, e.z1 - 1.1, 0.9, R);
  }
  const D = top.deck, W = D.x1 - D.x0, TI = D.z1 - D.z0;
  if (q.dach === "schraeg") {
    const ry = y - 0.05, s = Math.min(W, TI) * 0.24, h = s * 0.62; top.F.forEach((G) => T.rippen(G, 0.15, G.w - 0.15, G.h - 0.62, G.h - 0.05, 0.42, 0.85));
    const B = K.hull("hull", inn(rr, 0.1), [[ry, -0.3, 0.8], [ry + 0.3, -0.34, 0.95], [ry + 0.42, -0.1, 0.9], [ry + 0.42 + h, s, 1], [ry + 0.5 + h, s + 0.35, 1.03]], sh(C.hull2, 0.95), { cut: 0.9, seg: 2, deckC: C.roof });
    B.F.forEach((G) => { const n = Math.max(1, Math.round(G.w / 2.6)); for (let i = 0; i < n; i++) if (R() < 0.75) K.fbox("tech", G, (i + 0.22) * G.w / n, (i + 0.78) * G.w / n, G.h * 0.28, G.h * 0.72, 0, 0.1, sh(C.tech, 0.85), 0.05); }); T.dach(B.deck, 0.9, 31, { erst: ["schuessel", "kondensator", "luke"], rand: 0.2, max: 0.9 });
  } else if (q.dach === "kuppel") { const m = Math.min(W, TI) / 2 * 0.86, cx = (D.x0 + D.x1) / 2, cz = (D.z0 + D.z1) / 2; kuppel(K, T, cx, D.y, cz, m, m * 0.78, { rippen: 8 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.12; T.bullauge(K.df(cx, cz, m * 0.96, a, D.y + 0.3, 1.2, 1.2, 0.22), 0.6, 0.65, 0.34, { R: R }); } if (Math.abs(W - TI) > 3) T.dach(D, 0.7, 32, { frei: [[cx, cz, m]], max: 0.8, rand: 0.3, erst: ["schuessel", "kondensator"] }); }
  else { T.gelaender([[D.x0 + 0.2, D.y, D.z0 + 0.2], [D.x1 - 0.2, D.y, D.z0 + 0.2], [D.x1 - 0.2, D.y, D.z1 - 0.2], [D.x0 + 0.2, D.y, D.z1 - 0.2], [D.x0 + 0.2, D.y, D.z0 + 0.2]], 1.4); const hx = D.x0 + W * 0.28, hz = D.z0 + TI * 0.32, hb = Math.min(4, W * 0.4), ht = Math.min(3.4, TI * 0.42), H = T.koerper(rect(hx, hz, hb, ht), D.y, D.y + 2.6, { cut: 0.5, tap: 0.1, rand: 0.15 }); T.tuer(face([hx - hb / 2 + 0.5, D.y, hz + ht / 2], [1, 0, 0], UP, hb - 1, 2.6), hb / 2 - 0.5, 1.1, 2.0, { d: 0.4, t: 0.2, back: 0.3 }); T.schuessel(hx, H.deck.y, hz, 0.8, 0.8, 0.7); for (let i = 0; i < 3 + W * 0.25; i++) T.kuebel(D.x0 + W * (0.55 + (i % 3) * 0.16), D.y, D.z0 + TI * (0.2 + Math.floor(i / 3) * 0.28), 0.85, R); T.bank(D.x0 + W * 0.7, D.y, D.z1 - 1.1, 2.4); }
  /* Anbauten: rechts, links, hinten */
  const frei = []; for (let i = 0; i < q.anbau; i++) {
    const s = [1, -1, 0][i], b = clamp(q.w * 0.34, 3.4, 7), t = clamp(q.d * 0.55, 3.4, 8), cx = s ? s * (q.w / 2 + b / 2 - 0.8) : q.w * 0.12, cz = s ? -q.d * 0.12 + (i ? q.d * 0.1 : 0) : -(q.d / 2 + b / 2 - 0.8), ar = s ? rect(cx, cz, b, t) : rect(cx, cz, t, b), ah = fh * (0.95 + R() * 0.12), art = (i + Math.floor(R() * 2)) % 2;
    const B = T.koerper(ar, 0, ah, { cut: 0.8, seg: 2, fuss: 0.28, tap: 0.18, col: sh(C.hull2, 1) }); B.F.forEach((G, k) => { if ((s === 1 && k === 3) || (s === -1 && k === 1) || (!s && k === 0)) return; T.wand(G, { fh: fh * 0.9, v0: 0.1, nf: 1, R: K.r(40 + i * 5 + k) }); }); const m = Math.min(ar.x1 - ar.x0, ar.z1 - ar.z0) / 2;
    if (art) kuppel(K, T, cx, B.deck.y, (ar.z0 + ar.z1) / 2, m * 0.72, m * 0.62, { rippen: 4 }); else T.dach(B.deck, 0.9, 50 + i, { max: 0.85, rand: 0.2, erst: ["tank", "kasten"] }); frei.push([cx, (ar.z0 + ar.z1) / 2, Math.hypot(b, t) / 2]);
  }
  const sF = A.F[2]; T.fallrohr(sF, sF.w * 0.2, 0.3, y1 - 0.9, 0.12); T.fallrohr(sF, sF.w * 0.2 + 0.4, 0.8, y1 - 1.3, 0.09);
  hof(K, T, r, q.hof, q.hofB, q.gruen, tx, K.r(7), frei); return L2(q.f + " Stockwerke", q.f + " floors");
}

/* ==================== Bungalow ==================== */
function bungalow(K, T, q) {
  const C = K.C, R = K.r(1), h = q.h, r = rect(0, 0, q.w, q.d), cut = Math.min(q.w, q.d) * 0.2, tx = q.w * (0.06 + R() * 0.12) * (R() < 0.5 ? -1 : 1);
  const A = T.koerper(r, 0, h, { cut: cut, seg: K.lo ? 2 : 5, fuss: 0.85, fussH: 0.55, tap: 0.45, kante: 0.5 }), F = A.F[0], ut = F.w / 2 + tx, D = A.deck;
  /* lange Schlitzfenster, vorne beidseits der Tür */
  A.F.forEach((G, s) => { const v0 = h * 0.36, v1 = h * 0.62, Q = K.r(3 + s); if (s === 0) { if (ut - 2.2 > 1.6) T.fenster(G, 0.4, ut - 2.2, v0, v1, { R: Q }); if (G.w - ut - 2.2 > 1.6) T.fenster(G, ut + 2.2, G.w - 0.4, v0, v1, { R: Q }); } else { const n = Math.max(1, Math.round(G.w / 5)); for (let i = 0; i < n; i++) { const a = (i + 0.14) * G.w / n, b = (i + 0.86) * G.w / n; if (Q() < 0.6) T.fenster(G, a, b, v0, v1, { R: Q }); else if (Q() < 0.5) T.bullauge(G, (a + b) / 2, h * 0.5, 0.45, { R: Q }); else T.lueftung(G, a + 0.3, Math.min(b, a + 1.8), h * 0.35, h * 0.55); } } });
  T.tuer(A.G[0], A.G[0].w / 2 + tx, 1.8, Math.min(2.5, h * 0.72), { d: 1.35, back: 1.2 }); T.ziffern(F, ut + 1.7, h * 0.7, 0.42, T.zahl);
  /* überstehende Dachplatte mit Rippen */
  const P = K.hull("hull", inn(r, 0.45), [[h - 0.42, -0.35, 0.8], [h - 0.1, -0.5, 0.95], [h + 0.12, -0.5, 1.02], [h + 0.3, -0.2, 1.04], [h + 0.3, 0.1], [h + 0.12, 0.2, 0.6]], sh(C.hull2, 1), { cut: cut, seg: K.lo ? 2 : 5, deckC: C.roof, dirt: false });
  /* Kuppeln: die größte in der Mitte, weitere je nach Breite */
  const dk = P.deck, W = dk.x1 - dk.x0, TI = dk.z1 - dk.z0, bel = [], m = Math.min(W * 0.3, TI * 0.42); for (let i = 0; i < q.kuppeln; i++) {
    let rr = i ? m * (0.42 + R() * 0.2) : m, best = null; for (let k = 0; k < 90; k++) { const x = i ? dk.x0 + rr + 0.4 + R() * Math.max(0, W - 2 * rr - 0.8) : -tx * 0.8, z = i ? dk.z0 + rr + 0.4 + R() * Math.max(0, TI - 2 * rr - 0.8) : (dk.z0 + dk.z1) / 2; if (bel.every((b) => Math.hypot(b[0] - x, b[1] - z) > (b[2] + rr) * 0.98)) { best = [x, z]; break; } if (k % 22 === 21) rr *= 0.8; }
    if (!best) continue; bel.push([best[0], best[1], rr]); kuppel(K, T, best[0], dk.y, best[1], rr, rr * 0.72, { rippen: i ? 4 : 8, a: R() }); if (rr > 1.6) for (let k = 0; k < 5; k++) T.bullauge(K.df(best[0], best[1], rr * 0.97, k / 5 * TAU + 0.15, dk.y + 0.3, 1, 1, 0.24), 0.5, 0.5, Math.min(0.32, rr * 0.13), { R: R });
  }
  T.dach(dk, 0.75, 31, { frei: bel, max: 0.95, rand: 0.4, erst: ["kondensator", "schuessel", "kasten"] });
  if (q.vordach) {
    const w = clamp(q.w * 0.42, 5, 13), t = clamp(q.d * 0.28, 2.6, 5), z0 = r.z1 - 0.4, y = h * 0.82, V = rect(tx, z0 + t / 2, w, t); K.hull("hull", V, [[y, 0.25, 0.8], [y + 0.14, 0], [y + 0.36, 0], [y + 0.46, 0.18]], sh(C.hull2, 0.96), { cut: 0.8, dirt: false }); const G = face([V.x0 + 0.8, y, V.z1], [1, 0, 0], UP, w - 1.6, 0.4); T.warn(G, 0, w - 1.6, 0.17, 0.33, 0.01);
    [-1, 1].forEach((s) => { const x = tx + s * (w / 2 - 0.7); K.lathe("hull", [x, 0, V.z1 - 0.7], UP, 10, [[0, 0.42, 0.75], [0.35, 0.4, 0.8], [0.45, 0.2, 0.85], [y - 0.35, 0.17], [y, 0.36, 0.85]], C.hull); K.lcyl(x, 0, y, V.z1 - 0.7, 0.22, 0.22, sh(C.hull, 0.8)); T.strahler(face([x - 0.3, y - 0.3, V.z1 - 0.42], [1, 0, 0], UP, 0.6, 0.4), 0.3, 0.1, 0); });
  }
  const sF = A.F[1]; T.fallrohr(sF, sF.w * 0.82, 0.3, h * 0.82, 0.1); T.kasten(r.x1 + 1.6, 0, r.z0 + q.d * 0.3, 1.5, 1.3, 1.3, R);
  hof(K, T, r, q.hof, q.hofB, q.gruen, tx, K.r(7), [[r.x1 + 1.6, r.z0 + q.d * 0.3, 1.4]]); return L2("1 Geschoss, " + bel.length + " Kuppeln", "1 storey, " + bel.length + " domes");
}

export { wohnhaus, bungalow };
