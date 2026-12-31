// ===== scifi/kit.js · Baukasten für alle Sci-Fi-Styles (seit v0.3) =====
// Kennt keine Stilfragen: nur Netze, Grundkörper, Fassaden-Flächen (face) und die Hülle für den LOD-Export.
// Was ein Style daraus macht (Fensterform, Fugen, Schilder …), steht im Ordner des Styles.
// Koordinaten wie im ganzen Asset Creator: 1 Einheit = 1 m, Y oben, Boden bei 0. Fassade: u = entlang, v = hoch, w = nach außen.
import { rng, hash, hex2lin, clamp } from "ac/core.js";
import { icosa } from "ac/mesh.js";
import { hullTex, slabTex, TILE } from "ac/scifi/tex.js";

export { rng, hash, hex2lin, clamp };
export const TAU = Math.PI * 2, UP = [0, 1, 0];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const sh = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

/* Fassaden-Fläche: O = unten links, U = nach rechts, Vv = nach oben (darf geneigt sein) */
export function face(O, U, Vv, w, h) {
  const N = cross(U, Vv);
  return { O: O, U: U, V: Vv, N: N, w: w, h: h, P: (u, v, d) => { d = d || 0; return [O[0] + U[0] * u + Vv[0] * v + N[0] * d, O[1] + U[1] * u + Vv[1] * v + N[1] * d, O[2] + U[2] * u + Vv[2] * v + N[2] * d]; } };
}
/* Ausschnitt einer Fläche mit eigenem Nullpunkt */
export const teil = (F, u0, u1, v0, v1, d) => face(F.P(u0, v0, d || 0), F.U, F.V, u1 - u0, v1 - v0);

class Netz {
  constructor(uvT) { this.pos = []; this.nor = []; this.col = []; this.uv = uvT ? [] : null; this.T = uvT || 0; this.n = 0; }
  v(p, n, c, t) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); if (this.uv) this.uv.push(t[0], t[1]); this.n++; }
}

/* Materialien: Name im GLB und Eigenschaften. tex: hull | slab. licht = leuchtet in einer festen Farbe */
const MAT = {
  hull: { name: "Hülle", rough: 0.82, tex: "hull" }, tech: { name: "Technik", rough: 0.62, metal: 0.12 }, metal: { name: "Metall", rough: 0.42, metal: 0.3 },
  glass: { name: "Glas", rough: 0.12, metal: 0.1 }, sol: { name: "Solarmodule", rough: 0.18, metal: 0.2 }, warm: { name: "Licht Fenster", rough: 0.5, licht: "warm" }, warm2: { name: "Licht Fenster gedimmt", rough: 0.5, licht: "warm", st: 0.34 }, glow: { name: "Licht Akzent", rough: 0.5, licht: "glow" }, neon: { name: "Licht Neon", rough: 0.5, licht: "neon" },
  gnd: { name: "Boden", rough: 0.95, tex: "slab" }, feld: { name: "Sand und Rasen", rough: 1 }, org: { name: "Pflanzen", rough: 0.9 }, wat: { name: "Wasser", rough: 0.08, metal: 0.05, alpha: 0.78 }
};

/* Fertige Teile aus Rohdaten { Material: { pos, nor, col, uv?, n } }; idx läuft einfach durch. teile = { Material: [{ id, a, b }] } (Bereiche je Bauteil, seit v0.34) */
export function fertigeTeile(D, o, teile) {
  const C = o.C, parts = [], TX = o.tex || {}, MX = o.mat || {};   /* tex, mat: eigene Texturen und Oberflächen eines Styles (seit v0.35) */ Object.keys(MAT).forEach((k) => {
    const g = D[k]; if (!g || !g.n) return; const d = MX[k] ? Object.assign({}, MAT[k], MX[k]) : MAT[k], idx = new Uint32Array(g.n); for (let i = 0; i < g.n; i++) idx[i] = i; const m = { pos: g.pos, nor: g.nor, col: g.col, idx: idx }; if (g.uv) m.uv = g.uv; const p = { name: d.name, mesh: m, rough: d.rough, metal: d.metal || 0 };
    if (d.tex) p.tex = d.tex === "hull" ? (TX.hull || hullTex)(o.wear, o.texSize, o.fein) : (TX.slab || slabTex)(o.wear, o.texSize, o.fein);
    if (d.licht) p.emissive = C[d.licht].map((v) => v * o.glow * 0.85 * (d.st || 1));
    if (d.alpha) p.alpha = d.alpha; if (teile && teile[k]) p.teile = teile[k]; parts.push(p);
  }); return parts;
}
/* Drehung um Y (g in Grad) und Verschiebung */
export const lage = (x, y, z, g) => { const a = (g || 0) * Math.PI / 180; return { x: x, y: y, z: z, c: Math.cos(a), s: Math.sin(a) }; };
export const hin = (M, p) => [M.x + p[0] * M.c + p[2] * M.s, M.y + p[1], M.z - p[0] * M.s + p[2] * M.c], her = (M, p) => { const x = p[0] - M.x, z = p[2] - M.z; return [x * M.c - z * M.s, p[1] - M.y, x * M.s + z * M.c]; };
const dreh = (M, n) => [n[0] * M.c + n[2] * M.s, n[1], -n[0] * M.s + n[2] * M.c];
function lodLage(e, M) { if (e.pts) { e.pts = e.pts.map((p) => hin(M, p)); e.n = dreh(M, e.n); } if (e.P) e.P = e.P.map((p) => hin(M, p)); if (e.k === "c") { const q = hin(M, [e.x, 0, e.z]); e.x = q[0]; e.z = q[2]; e.y0 += M.y; e.y1 += M.y; } return e; }
/* Bauteile zusammenfügen (seit v0.34): list = [{ id, D: Rohdaten, L: LOD-Hülle, M: Lage }] → { parts, meta } */
export function fuege(list, o) {
  const G = {}, T = {}, L = []; Object.keys(MAT).forEach((k) => {
    let n = 0; list.forEach((e) => { if (e.D[k]) n += e.D[k].n; }); if (!n) return; const g = G[k] = { n: n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), col: new Float32Array(n * 3), uv: MAT[k].tex ? new Float32Array(n * 2) : null }, t = T[k] = []; let b = 0;
    list.forEach((e) => {
      const q = e.D[k]; if (!q) return; const M = e.M, P = q.pos, N = q.nor, gp = g.pos, gn = g.nor; let j = b * 3;
      for (let i = 0; i < q.n * 3; i += 3, j += 3) { gp[j] = M.x + P[i] * M.c + P[i + 2] * M.s; gp[j + 1] = M.y + P[i + 1]; gp[j + 2] = M.z - P[i] * M.s + P[i + 2] * M.c; gn[j] = N[i] * M.c + N[i + 2] * M.s; gn[j + 1] = N[i + 1]; gn[j + 2] = -N[i] * M.s + N[i + 2] * M.c; }
      g.col.set(q.col, b * 3); if (g.uv && q.uv) g.uv.set(q.uv, b * 2); t.push({ id: e.id, a: b / 3, b: (b + q.n) / 3 }); b += q.n;
    });
  });
  list.forEach((e) => e.L.forEach((q) => { const z = lodLage(Object.assign({}, q), e.M); if (z.same) z.same = e.id + ":" + z.same; if (typeof z.vorn === "string") z.vorn = e.id + ":" + z.vorn; L.push(z); }));
  return { parts: fertigeTeile(G, o, T), meta: { lod: { tief: 0.3, L: L } } };
}

/* o: { seed, lo (einfach), fein (hoch), C: { warm, glow, neon, … linear }, wear, glow (Stärke), texSize } */
export function makeKit(o) {
  const M = {}, L = [], C = o.C, K = { C: C, lo: !!o.lo, hi: !!o.fein, wear: o.wear, L: L, eps: 0.02, weit: 1, lodMin: 6, GR: [] };
  const N = (m) => M[m] || (M[m] = new Netz(MAT[m].tex ? (o.tile || TILE)[MAT[m].tex] : 0));
  K.r = (id) => rng(hash(o.seed | 0, id | 0));

  /* ---------- Dreiecke, Flächen ---------- */
  const uvOf = (p, n, T) => { if (Math.abs(n[1]) > 0.75) return [p[0] / T, p[2] / T]; const l = Math.hypot(n[0], n[2]) || 1, u = (p[0] * n[2] - p[2] * n[0]) / l; return [u / T, -p[1] / Math.max(0.5, l) / T]; };
  function tri(m, a, b, c, ca, cb, cc, na, nb, nc, ta, tb, tc) {
    const g = N(m), nn = norm(cross(sub(b, a), sub(c, a))); if (!isFinite(nn[0]) || (nn[0] === 0 && nn[1] === 0 && nn[2] === 0)) return;
    if (g.T && !ta) { ta = uvOf(a, nn, g.T); tb = uvOf(b, nn, g.T); tc = uvOf(c, nn, g.T); }
    g.v(a, na || nn, ca, ta); g.v(b, nb || nn, cb || ca, tb); g.v(c, nc || nn, cc || ca, tc);
  }
  /* Viereck a unten links, b unten rechts, c oben rechts, d oben links (von außen gesehen) */
  function quad(m, a, b, c, d, col, top) { tri(m, a, b, c, col, col, top || col); tri(m, a, c, d, col, top || col, top || col); }
  /* konvexes Vieleck, gegen den Uhrzeigersinn von außen */
  const dunkel = (m) => (m === "warm" && K.dim && K.dim() < 0.42 ? "warm2" : m);   /* Baukasten (seit v0.34): ein Teil der Fenster ist gedimmt */
  function poly(m, pts, col) {
    m = dunkel(m); if (K.hi && m === "glass" && pts.length > 2) {   /* Glas auf Hoch: nach oben heller, wie eine Spiegelung des Himmels */
      let a = Infinity, b = -Infinity; pts.forEach((p) => { a = Math.min(a, p[1]); b = Math.max(b, p[1]); }); const f = (p) => himmel(col, (p[1] - a) / Math.max(0.01, b - a)); for (let i = 1; i + 1 < pts.length; i++) tri(m, pts[0], pts[i], pts[i + 1], f(pts[0]), f(pts[i]), f(pts[i + 1])); return;
    }
    for (let i = 1; i + 1 < pts.length; i++) tri(m, pts[0], pts[i], pts[i + 1], col);
  }
  const himmel = (c, t) => [c[0] * (0.7 + t * 0.9) + t * t * 0.035, c[1] * (0.7 + t * 0.9) + t * t * 0.045, c[2] * (0.7 + t * 0.9) + t * t * 0.055];
  K.tri = tri; K.quad = quad; K.poly = poly;
  K.fq = (m, F, u0, u1, v0, v1, w, col) => {
    m = dunkel(m); quad(m, F.P(u0, v0, w), F.P(u1, v0, w), F.P(u1, v1, w), F.P(u0, v1, w), K.hi && m === "glass" ? himmel(col, 0) : col, K.hi && m === "glass" ? himmel(col, 1) : undefined);
    if (K.hi && (m === "warm" || m === "warm2") && u1 - u0 > 0.42 && v1 - v0 > 0.24) innen(F, u0, u1, v0, v1, w);
  };
  /* Auf Hoch sieht man hinter hellen Fenstern etwas: Jalousie, Möbel, Personen als Schattenriss (eigener Zufall, damit die Form gleich bleibt) */
  const RI = rng(hash(o.seed | 0, 90210)), DUNK = [0.05, 0.036, 0.02];
  function innen(F, u0, u1, v0, v1, w) {
    const b = u1 - u0, h = v1 - v0, k = RI(), z = w + 0.004 + K.eps * 0.12, q = (a, c, d, e, f) => quad("tech", F.P(u0 + b * a, v0 + h * d, z), F.P(u0 + b * c, v0 + h * d, z), F.P(u0 + b * c, v0 + h * e, z), F.P(u0 + b * a, v0 + h * e, z), f || DUNK);
    if (k < 0.34) { const n = Math.max(2, Math.min(9, Math.round(h / 0.13))), t = Math.ceil(n * (0.3 + RI() * 0.6)); for (let i = 0; i < t; i++) q(0, 1, 1 - (i + 0.62) / n, 1 - i / n, [0.13, 0.1, 0.066]); }
    else if (k < 0.62) { let a = RI() * 0.2; while (a < 0.9) { const c = Math.min(1, a + 0.1 + RI() * 0.25); q(a, c, 0, 0.16 + RI() * 0.36); a = c + 0.06 + RI() * 0.3; } }
    else if (k < 0.8) { const a = 0.12 + RI() * 0.6, s = Math.min(0.24, 0.42 / b); q(a, a + s, 0, 0.62); q(a + s * 0.27, a + s * 0.73, 0.62, 0.86); }
    else { const n = Math.max(2, Math.round(b / 0.7)); for (let i = 1; i < n; i++) q(i / n - 0.02 / b, i / n + 0.02 / b, 0, 1); }
  }

  /* Blattwerk auf Hoch: viele kleine Blätter auf einem dunklen Kern statt glatter Ballen. n Blätter, Blattgröße g */
  K.laub = (c, rx, ry, rz, n, g, col, R) => {
    K.kugel("org", c, rx * 0.68, ry * 0.62, rz * 0.68, sh(col, 0.3), 0, sh(col, 0.62));
    for (let i = 0; i < n; i++) {
      const y = 1 - 1.7 * (i + 0.5) / n, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + R() * 0.5, N = [Math.cos(a) * r, y, Math.sin(a) * r], k = 0.7 + R() * 0.42, p = [c[0] + N[0] * rx * k, c[1] + N[1] * ry * k, c[2] + N[2] * rz * k];
      const D = norm([N[0] + (R() - 0.5) * 1.1, N[1] * 0.7 + 0.35 + (R() - 0.5) * 0.8, N[2] + (R() - 0.5) * 1.1]), X = norm(cross(D, Math.abs(D[1]) > 0.9 ? [1, 0, 0] : UP)), Y = cross(D, X), w = R() * 6.28, U = add(mul(X, Math.cos(w)), mul(Y, Math.sin(w))), V = add(mul(X, -Math.sin(w)), mul(Y, Math.cos(w))), l = g * (0.75 + R() * 0.6), h = (0.62 + 0.3 * y + R() * 0.34), q = sh(col, h), e = l * 0.42;
      quad("org", add(p, mul(U, -l)), add(p, mul(V, -e)), add(p, mul(U, l)), add(p, mul(V, e)), q, sh(q, 1.18));
    }
  };
  /* Offene Tür auf Hoch: Blick in einen Laden mit Decke, Regalen, Tresen und Leuten statt einer leeren hellen Fläche. eigener Zufall */
  K.laden = (F, u0, u1, h, w) => {
    const b = u1 - u0, z = K.eps * 0.12 + 0.004, q = (a, c, d, e, l, f) => { const g = w + z * (l || 1); quad("tech", F.P(u0 + b * a, h * d, g), F.P(u0 + b * c, h * d, g), F.P(u0 + b * c, h * e, g), F.P(u0 + b * a, h * e, g), f); }, W = [0.2, 0.125, 0.07], X = [0.11, 0.07, 0.04], ware = [[0.16, 0.05, 0.03], [0.04, 0.08, 0.09], [0.2, 0.16, 0.1], [0.06, 0.07, 0.04], [0.1, 0.04, 0.06]];
    q(0.02, 0.98, 0, 0.16, 1, [0.16, 0.1, 0.055]); q(0.02, 0.2, 0.16, 0.8, 1, W); q(0.8, 0.98, 0.16, 0.8, 1, W);   /* Boden und Seitenwände, dazwischen leuchtet die Rückwand */
    const s = RI() < 0.5, a = s ? 0.24 : 0.52, c = a + 0.24, m = 4; for (let i = 0; i < m; i++) { const y = 0.24 + i * 0.14; q(a, c, y, y + 0.014, 2, X); let x = a + 0.01; while (x < c - 0.03) { const l = 0.025 + RI() * 0.05; if (RI() < 0.82) q(x, Math.min(c, x + l), y + 0.014, y + 0.05 + RI() * 0.06, 2, ware[Math.floor(RI() * 5)]); x += l + 0.008; } } q(a - 0.012, a, 0.16, 0.8, 2, X); q(c, c + 0.012, 0.16, 0.8, 2, X);
    const t = s ? 0.54 : 0.2; q(t, t + 0.3, 0.1, 0.36, 3, X); q(t - 0.015, t + 0.315, 0.36, 0.385, 3, [0.3, 0.2, 0.12]); q(t + 0.05, t + 0.12, 0.385, 0.45, 3, ware[1]);
    const n = RI() < 0.75 ? 1 : 0, g = t + 0.12 + RI() * 0.1, r = Math.min(0.13, 0.46 / b), y = Math.min(0.72, 1.72 / h); if (n) { q(g - r * 0.5, g + r * 0.5, 0.385, y - 0.09, 2, DUNK); q(g - r * 0.22, g + r * 0.22, y - 0.08, y, 2, DUNK); q(g - r * 0.16, g + r * 0.16, y - 0.1, y - 0.07, 2, DUNK); }
    [0.3, 0.6].forEach((u) => { q(u + 0.045, u + 0.055, 0.8, 0.98, 2, X); q(u, u + 0.1, 0.785, 0.8, 2, X); });
  };

  /* offenes Tor auf Hoch: Blick in eine Lagerhalle mit Trägern, Regalen und Kisten */
  K.lager = (F, u0, u1, h, w) => {
    const b = u1 - u0, z = K.eps * 0.12 + 0.004, X = [0.1, 0.066, 0.04], q = (a, c, d, e, l, f) => { const g = w + z * l; a = clamp(a, 0, 1); c = clamp(c, 0, 1); quad("tech", F.P(u0 + b * a, h * d, g), F.P(u0 + b * c, h * d, g), F.P(u0 + b * c, h * e, g), F.P(u0 + b * a, h * e, g), f); }, K2 = [[0.2, 0.09, 0.035], [0.09, 0.075, 0.05], [0.15, 0.13, 0.1], [0.05, 0.075, 0.08], [0.17, 0.05, 0.03]];
    q(0, 1, 0, 0.07, 1, [0.15, 0.1, 0.06]); const n = Math.max(3, Math.min(9, Math.round(b / 1.5))), m = Math.max(2, Math.min(6, Math.round(h / 1.3)));
    for (let i = 0; i < n; i++) { if (RI() < 0.22) continue; const a = (i + 0.06) / n, c = (i + 0.94) / n, o = 0.42 + RI() * 0.36; q(a, a + 0.05 / n, 0.07, o, 2, X); q(c - 0.05 / n, c, 0.07, o, 2, X); for (let j = 0; j < m; j++) { const y = 0.07 + (o - 0.07) * j / m, l = (o - 0.07) / m; q(a, c, y, y + l * 0.1, 2, X); let x = a + 0.08 / n; while (x < c - 0.2 / n) { const e = (0.16 + RI() * 0.26) / n; if (RI() < 0.8) q(x, Math.min(c - 0.06 / n, x + e), y + l * 0.1, y + l * (0.4 + RI() * 0.45), 1, K2[Math.floor(RI() * 5)]); x += e + 0.03 / n; } } }
    q(0.02, 0.98, 0.86, 0.885, 2, X); const t = Math.max(4, n * 2); for (let i = 0; i < t; i++) { const a = (i + 0.5) / t; q(a - 0.004, a + 0.004, 0.8, 0.86, 2, X); if (i % 2) q(a - 0.03, a + 0.03, 0.785, 0.8, 2, X); }
  };

  /* ---------- LOD-Hülle (siehe lod.js) ---------- */
  const lt = o.lodTon ? (c) => sh(c, o.lodTon) : (c) => c;   /* dunkle Texturen: einfarbige LOD-Flächen angleichen (seit v0.35) */
  K.lf = (pts, n, c, e) => { L.push(Object.assign({ k: "f", pts: pts, n: n, c: lt(c) }, e)); };
  K.lbox = (x0, y0, z0, x1, y1, z1, c, e) => { L.push(Object.assign({ k: "b", P: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]), c: lt(c) }, e)); };
  K.lfbox = (F, u0, u1, v0, v1, w0, w1, c, e) => { L.push(Object.assign({ k: "b", P: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => F.P(i & 1 ? u1 : u0, i & 2 ? v1 : v0, i & 4 ? w1 : w0)), c: lt(c) }, e)); };
  K.lcyl = (x, y0, y1, z, r0, r1, c, e) => { L.push(Object.assign({ k: "c", x: x, z: z, y0: y0, y1: y1, r0: r0, r1: r1, n: 8, c: lt(c) }, e)); };

  /* ---------- Quader ---------- */
  K.box = (m, x0, y0, z0, x1, y1, z1, col, unten) => {
    const p = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    quad(m, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), col); quad(m, p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), col); quad(m, p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), col); quad(m, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), col);
    quad(m, p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), col); if (unten !== false && y0 > 0.02) quad(m, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), sh(col, 0.75));
  };
  /* Kasten an einer Fassade, vorne um b schmaler (abgeschrägte Kanten); ohne Rückseite */
  /* Feine Teile (Detailgrad Hoch): Leiste nur mit sichtbaren Flächen, Schraube als flache Pyramide */
  K.leiste = (m, F, u0, u1, v0, v1, w0, w1, col) => {
    const q = (u, v, w) => F.P(u, v, w), d = sh(col, 0.72); K.quad(m, q(u0, v0, w1), q(u1, v0, w1), q(u1, v1, w1), q(u0, v1, w1), col);
    if (u1 - u0 > v1 - v0) { K.quad(m, q(u0, v1, w1), q(u1, v1, w1), q(u1, v1, w0), q(u0, v1, w0), sh(col, 1.12)); K.quad(m, q(u0, v0, w0), q(u1, v0, w0), q(u1, v0, w1), q(u0, v0, w1), d); }
    else { K.quad(m, q(u1, v0, w1), q(u1, v0, w0), q(u1, v1, w0), q(u1, v1, w1), d); K.quad(m, q(u0, v0, w0), q(u0, v0, w1), q(u0, v1, w1), q(u0, v1, w0), d); }
  };
  K.niet = (m, F, u, v, r, w, h, col) => { const a = F.P(u, v, w + h), P = [F.P(u - r, v - r, w), F.P(u + r, v - r, w), F.P(u + r, v + r, w), F.P(u - r, v + r, w)]; for (let i = 0; i < 4; i++) K.poly(m, [P[i], P[(i + 1) % 4], a], sh(col, i === 2 ? 1.1 : i ? 0.9 : 0.75)); };
  K.fbox = (m, F, u0, u1, v0, v1, w0, w1, col, b, hinten) => {
    b = b || 0; const a = [F.P(u0, v0, w0), F.P(u1, v0, w0), F.P(u1, v1, w0), F.P(u0, v1, w0)], q = [F.P(u0 + b, v0 + b, w1), F.P(u1 - b, v0 + b, w1), F.P(u1 - b, v1 - b, w1), F.P(u0 + b, v1 - b, w1)];
    quad(m, q[0], q[1], q[2], q[3], col); quad(m, a[0], a[1], q[1], q[0], sh(col, 0.82)); quad(m, a[1], a[2], q[2], q[1], sh(col, 0.95)); quad(m, a[2], a[3], q[3], q[2], sh(col, 1.05)); quad(m, a[3], a[0], q[0], q[3], sh(col, 0.95));
    if (hinten) quad(m, a[1], a[0], a[3], a[2], sh(col, 0.8));
  };
  /* Balken von a nach b, Querschnitt s × t */
  K.beam = (m, a, b, s, col, t) => {
    const d = sub(b, a), l = len(d); if (l < 1e-4) return; const ax = mul(d, 1 / l), h = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : UP, sx = norm(cross(ax, h)), sy = cross(sx, ax); t = (t || s) / 2; s /= 2;
    const p = (q, i, j) => add(q, add(mul(sx, i * s), mul(sy, j * t))), A = [p(a, -1, -1), p(a, 1, -1), p(a, 1, 1), p(a, -1, 1)], B = [p(b, -1, -1), p(b, 1, -1), p(b, 1, 1), p(b, -1, 1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(m, A[j], A[i], B[i], B[j], col); } quad(m, A[0], A[1], A[2], A[3], col); quad(m, B[1], B[0], B[3], B[2], col);
  };

  /* ---------- Drehkörper um eine beliebige Achse: prof = [[Lage auf der Achse, Radius, Farbfaktor?], …], e.kant = flache Flächen (n = 8 → achteckig) ---------- */
  K.lathe = (m, O, ax, n, prof, col, e) => {
    e = e || {}; if (K.hi && !e.kant && n >= 8) n = Math.round(n * 1.5); const senk = ax[1] > 0.999, X = senk ? [0, 0, 1] : norm(cross(Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : UP, ax)), Z = senk ? [1, 0, 0] : cross(ax, X), sx = e.sx || 1, sz = e.sz || 1, T = N(m).T;
    const kant = e.kant, a0 = e.a0 || (kant ? -Math.PI / n : 0), a1 = e.a1 != null ? e.a1 : a0 + TAU, rund = e.a1 == null, dir = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), s = Math.sin(a); dir.push({ p: add(mul(X, c * sz), mul(Z, s * sx)), n: norm(add(mul(X, c / sz), mul(Z, s / sx))) }); }
    const pt = (q, i) => add(add(O, mul(ax, q[0])), mul(dir[i].p, q[1]));
    let len0 = 0; const segN = []; for (let k = 0; k + 1 < prof.length; k++) { const dy = prof[k + 1][0] - prof[k][0], dr = prof[k + 1][1] - prof[k][1], l = Math.hypot(dy, dr) || 1; segN.push([dy / l, -dr / l]); }
    for (let k = 0; k + 1 < prof.length; k++) {
      const A = prof[k], B = prof[k + 1], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 1e-5) continue; const ca = sh(col, A[2] || 1), cb = sh(col, B[2] || 1);
      const n0 = e.smooth && k > 0 ? norm([segN[k][0] + segN[k - 1][0], segN[k][1] + segN[k - 1][1], 0]) : segN[k], n1 = e.smooth && k + 1 < segN.length ? norm([segN[k][0] + segN[k + 1][0], segN[k][1] + segN[k + 1][1], 0]) : segN[k];
      const no = (q, i) => (kant ? undefined : norm(add(mul(dir[i].n, q[0]), mul(ax, q[1])))), RR = Math.max(A[1], B[1]) * Math.max(sx, sz), um = T ? Math.max(1, Math.round(RR * (a1 - a0) / T)) : 0;
      for (let i = 0; i < n; i++) {
        const j = i + 1, a = pt(A, i), b = pt(A, j), c = pt(B, j), d = pt(B, i); let ta, tb, tc, td;
        if (T) { const v0 = -(len0 + (senk ? O[1] : 0)) / T, v1 = v0 - l / T; ta = [i / n * um, v0]; tb = [j / n * um, v0]; tc = [j / n * um, v1]; td = [i / n * um, v1]; }
        if (A[1] > 1e-4) tri(m, a, b, c, ca, ca, cb, no(n0, i), no(n0, j), no(n1, j), ta, tb, tc);
        if (B[1] > 1e-4) tri(m, a, c, d, ca, cb, cb, no(n0, i), no(n1, j), no(n1, i), ta, tc, td);
      }
      len0 += l;
    }
    if (e.cap && rund) { const q = prof[prof.length - 1], c = sh(col, (q[2] || 1) * (e.capK || 1)); poly(e.capM || m, dir.slice(0, n).map((_, i) => pt(q, i)), e.capC || c); }
    if (e.cap0 && rund) { const q = prof[0]; poly(m, dir.slice(0, n).map((_, i) => pt(q, i)).reverse(), sh(col, 0.75)); }
  };
  K.cyl = (m, a, b, r, n, col, r2) => { const d = sub(b, a), l = len(d); if (l < 1e-4) return; K.lathe(m, a, mul(d, 1 / l), n, [[0, r], [l, r2 == null ? r : r2]], col, { cap: true, cap0: true }); };
  /* Rohr entlang einer Linie, Knicke werden gerundet */
  K.rohr = (m, pts, r, n, col) => {
    if (K.hi) n = Math.round(n * 1.4); const out = [pts[0]], NB = K.lo ? 2 : K.hi ? 5 : 3; for (let i = 1; i < pts.length - 1; i++) { const a = pts[i - 1], b = pts[i], c = pts[i + 1], l1 = len(sub(b, a)), l2 = len(sub(c, b)), e = Math.min(r * 2.2, l1 * 0.48, l2 * 0.48), p = lerp3(b, a, e / l1), q = lerp3(b, c, e / l2); for (let j = 0; j <= NB; j++) { const t = j / NB; out.push(add(add(mul(p, (1 - t) * (1 - t)), mul(b, 2 * t * (1 - t))), mul(q, t * t))); } } out.push(pts[pts.length - 1]);
    let u = null; const R = [], P = out.filter((p, i) => !i || len(sub(p, out[i - 1])) > 1e-4);
    P.forEach((p, i) => { const t = norm(sub(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)])); if (!u) u = norm(cross(t, Math.abs(t[1]) < 0.9 ? UP : [1, 0, 0])); u = norm(sub(u, mul(t, dot(u, t)))); const w = cross(t, u); R.push(Array.from({ length: n + 1 }, (_, k) => { const a = k / n * TAU, d = add(mul(u, Math.cos(a)), mul(w, Math.sin(a))); return { p: add(p, mul(d, r)), n: d }; })); });
    for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < n; k++) { const a = R[i][k], b = R[i][k + 1], c = R[i + 1][k + 1], d = R[i + 1][k]; tri(m, a.p, b.p, c.p, col, col, col, a.n, b.n, c.n); tri(m, a.p, c.p, d.p, col, col, col, a.n, c.n, d.n); }
    poly(m, R[R.length - 1].slice(0, n).map((q) => q.p), col); poly(m, R[0].slice(0, n).map((q) => q.p).reverse(), col);
  };
  K.kugel = (m, c, rx, ry, rz, col, s, col2) => { const q = icosa(s == null ? 1 : s); q.f.forEach((f) => { const P = f.map((i) => { const v = q.v[i]; return [c[0] + v[0] * rx, c[1] + v[1] * ry, c[2] + v[2] * rz]; }); const k = (q.v[f[0]][1] + q.v[f[1]][1] + q.v[f[2]][1]) / 3; tri(m, P[0], P[1], P[2], lerp3(col, col2 || col, k * 0.5 + 0.5)); }); };

  /* ---------- Kantiger Hüllkörper ----------
     r = { x0, x1, z0, z1 }, prof = [[y, Einzug (− = nach außen) oder [vorne, rechts, hinten, links], Farbfaktor?], …], e.cut = Eckschnitt in Metern, e.seg = 1 Schräge, ab 2 Rundung.
     Ergebnis: F[0..3] = Fassaden (vorne, rechts, hinten, links) des höchsten geraden Stücks, G[0..3] = senkrechte Flächen am Fuß, deck = oberste Fläche. */
  const ein = (i, s) => (typeof i === "number" ? i : i[s]), mitt = (a, b, t) => (typeof a === "number" && typeof b === "number" ? a + (b - a) * t : [0, 1, 2, 3].map((s) => ein(a, s) + (ein(b, s) - ein(a, s)) * t)), abst = (a, b) => Math.max(...[0, 1, 2, 3].map((s) => Math.abs(ein(b, s) - ein(a, s))));
  /* Fassadenfläche der Seite s zwischen zwei Profilpunkten q0, q1 = [y, Einzug]; an den Enden um Eckschnitt und Nachbar-Schräge schmaler */
  K.flaeche = (r, cut, q0, q1, s) => {
    const L = (s + 3) % 4, Rr = (s + 1) % 4, a = Math.max(ein(q0[1], L), ein(q1[1], L)) + cut, b = Math.max(ein(q0[1], Rr), ein(q1[1], Rr)) + cut, i = ein(q0[1], s), di = ein(q1[1], s) - i, dy = q1[0] - q0[0], y = q0[0], U = [[1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 0, 1]][s], No = cross(U, UP);
    const O = [[r.x0 + a, y, r.z1 - i], [r.x1 - i, y, r.z1 - a], [r.x1 - a, y, r.z0 + i], [r.x0 + i, y, r.z0 + a]][s], w = (s % 2 ? r.z1 - r.z0 : r.x1 - r.x0) - a - b, f = face(O, U, norm(add(mul(UP, dy || 1e-6), mul(No, -di))), Math.max(0.1, w), Math.max(0.02, Math.hypot(dy, di))); f.s = s; return f;
  };
  function ring(r, i, cut, seg) {
    const x0 = r.x0 + ein(i, 3), x1 = r.x1 - ein(i, 1), z0 = r.z0 + ein(i, 2), z1 = r.z1 - ein(i, 0), c = Math.max(0.001, Math.min(cut, (x1 - x0) * 0.49, (z1 - z0) * 0.49)), P = [];
    const ek = (cx, cz, a) => { for (let k = 0; k <= seg; k++) { const w = a + k / seg * Math.PI / 2, s = Math.sin(w), q = Math.cos(w); P.push({ x: cx + s * c, z: cz + q * c, nx: s, nz: q, k: k }); } };
    /* Start: vorne links → vorne rechts → rechts hinten → … (Ecke hinten links zuletzt) */
    ek(x1 - c, z1 - c, 0); ek(x1 - c, z0 + c, Math.PI / 2); ek(x0 + c, z0 + c, Math.PI); ek(x0 + c, z1 - c, Math.PI * 1.5);
    return P;
  }
  K.hull = (m, r, prof, col, e) => {
    e = e || {}; const seg = K.hi && e.seg > 1 ? Math.round(e.seg * 1.6) : e.seg || 1, cut = e.cut == null ? 0.6 : e.cut, y0 = prof[0][0], dirt = e.dirt === false ? 0 : (y0 < 0.3 ? 0.5 : 0.25) * (0.35 + 0.65 * K.wear);
    const PR = []; prof.forEach((q, i) => { PR.push(q); const n = prof[i + 1]; if (dirt && n && n[0] - q[0] > 3 && q[0] - y0 < 2.2) PR.push([q[0] + 1.4, mitt(q[1], n[1], 1.4 / (n[0] - q[0])), q[2]]); });
    const cAt = (q) => { const k = dirt * Math.exp(-Math.max(0, q[0] - y0) / 1.1); return sh(lerp3(col, C.dust, k * 0.75), (q[2] || 1) * (1 - k * 0.28)); };
    const RG = PR.map((q) => ring(r, q[1], cut, seg)), n = RG[0].length, nurL = !!e.nurLod;   /* nurLod: nur Flächen und LOD-Hülle, keine Dreiecke (seit v0.35). eck: breite gebrochene Ecken bekommen im LOD ein eigenes Bild (seit v0.36) */
    if (!nurL) for (let k = 0; k + 1 < PR.length; k++) {
      const A = RG[k], B = RG[k + 1], ya = PR[k][0], yb = PR[k + 1][0], di = abst(PR[k][1], PR[k + 1][1]) * (typeof PR[k][1] === "number" && PR[k + 1][1] < PR[k][1] ? -1 : 1), dy = yb - ya, l = Math.hypot(di, dy); if (l < 1e-5) continue; const ca = cAt(PR[k]), cb = cAt(PR[k + 1]);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = [A[i].x, ya, A[i].z], b = [A[j].x, ya, A[j].z], c = [B[j].x, yb, B[j].z], d = [B[i].x, yb, B[i].z];
        if (seg > 1 && A[i].k < seg) { const nn = (q) => norm([q.nx * dy / l, di / l, q.nz * dy / l]); tri(m, a, b, c, ca, ca, cb, nn(A[i]), nn(A[j]), nn(A[j])); tri(m, a, c, d, ca, cb, cb, nn(A[i]), nn(A[j]), nn(A[i])); }
        else { tri(m, a, b, c, ca, ca, cb); tri(m, a, c, d, ca, cb, cb); }
      }
    }
    const lq = PR[PR.length - 1], lr = RG[RG.length - 1]; if (!e.offen && !nurL) poly(e.deckM || m, lr.map((q) => [q.x, lq[0], q.z]), e.deckC || cAt(lq));
    if (!nurL && (e.unten || y0 > 0.05 && e.boden !== false)) poly(m, RG[0].map((q) => [q.x, y0, q.z]).reverse(), sh(col, 0.6));
    /* Hauptwand = höchstes Stück */
    let mi = 0, mh = 0; for (let k = 0; k + 1 < prof.length; k++) { const h = prof[k + 1][0] - prof[k][0]; if (h > mh) { mh = h; mi = k; } }
    const cc = Math.max(0, cut), F = [], G = [], gm = [0, 1, 2, 3].map((s) => Math.min(...prof.map((q) => ein(q[1], s)))); for (let s = 0; s < 4; s++) { F.push(K.flaeche(r, cc, prof[mi], prof[mi + 1] || prof[mi], s)); const g = K.flaeche(r, cc, [y0, gm], [y0 + mh, gm], s); G.push(g); }
    /* LOD: gerade Stücke als Bild, kleine Teile nur mit Farbe */
    if (e.lod !== false) {
      const lc = sh(e.lodC || col, 0.76), cK = Math.min(cc, 99);
      for (let k = 0; k + 1 < prof.length; k++) {
        const a = prof[k], b = prof[k + 1], dy = b[0] - a[0], dd = abst(a[1], b[1]); if (Math.hypot(dy, dd) < 0.12) continue; if (dy < 0.05 && k > 0 && k + 2 < prof.length && Math.abs(dd) < 0.7) continue;
        const Pa = ring(r, a[1], cK, 1), Pb = ring(r, b[1], cK, 1); if (dy < 0 ) continue;
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8, pts = [[Pa[i].x, a[0], Pa[i].z], [Pa[j].x, a[0], Pa[j].z], [Pb[j].x, b[0], Pb[j].z], [Pb[i].x, b[0], Pb[i].z]], wb = len(sub(pts[1], pts[0])), ec = Pa[i].k === 0, nn = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); if (wb < 0.06 || !isFinite(nn[0])) continue;
          const gross = (!ec || e.eck) && wb * Math.hypot(dy, dd) > K.lodMin && dy > 0.6;
          K.lf(pts, nn, gross ? lc : sh(lc, 0.98), gross ? (e.hin ? { wand: true, nah0: e.vor || 1.35, hin0: e.hin } : { wand: true, nah0: e.vor || 1.35 }) : { glatt: true });
        }
      }
      const ly = lq[0], Pt = ring(r, lq[1], cK, 1); if (!e.offen) K.lf(Pt.map((q) => [q.x, ly, q.z]), UP, sh(e.deckC || col, 0.86), { proj: "top" });
    }
    const d2 = (s) => ein(lq[1], s); return { r: r, y0: y0, y1: lq[0], F: F, G: G, cut: cut, deck: { x0: r.x0 + d2(3), x1: r.x1 - d2(1), z0: r.z0 + d2(2), z1: r.z1 - d2(0), y: lq[0], cut: cut } };
  };

  /* ---------- Runder Körper (Turm, Tank, Kuppel) ---------- prof = [[y, Radius, Farbfaktor?], …] */
  K.drum = (m, cx, cz, n, prof, col, e) => {
    e = e || {}; const y0 = prof[0][0], dirt = e.dirt === false ? 0 : (y0 < 0.3 ? 0.5 : 0) * (0.35 + 0.65 * K.wear);
    K.lathe(m, [cx, 0, cz], UP, n, prof.map((q) => { const k = dirt * Math.exp(-(q[0] - y0) / 1.4); return [q[0], q[1], (q[2] || 1) * (1 - k * 0.45)]; }), col, Object.assign({ cap: prof[prof.length - 1][1] > 0.02 }, e));
    if (e.lod === false) return; const g = K.lo ? 10 : 12, lc = sh(e.lodC || col, 0.76), sx = e.sx || 1, sz = e.sz || 1, rm = Math.max(...prof.map((q) => q[1])); if (e.nur || rm < 1) { K.lcyl(cx, y0, prof[prof.length - 1][0], cz, prof[0][1], prof[prof.length - 1][1], lc, { nah: rm < 0.6 }); return; }
    const id = "d" + L.length;
    for (let k = 0; k + 1 < prof.length; k++) {
      const a = prof[k], b = prof[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.15 || b[0] < a[0]) continue; const bild = e.bild !== false && sx === sz && b[0] - a[0] > 1.5 && l * a[1] * 0.52 > K.lodMin;
      for (let i = 0; i < g; i++) { const w0 = (i - 0.5) / g * TAU, w1 = (i + 0.5) / g * TAU, p = (q, w) => [cx + Math.sin(w) * q[1] * sx, q[0], cz + Math.cos(w) * q[1] * sz], pts = [p(a, w0), p(a, w1), p(b, w1), p(b, w0)].filter((v, j, A) => !j || len(sub(v, A[j - 1])) > 0.01); if (pts.length < 3) continue; const nn = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); K.lf(pts, nn, lc, bild ? { wand: true, same: id + "|" + k, nah0: 1.35 + a[1] * 0.05 } : { glatt: true }); }
    }
    const q = prof[prof.length - 1]; if (q[1] > 0.3) K.lf(Array.from({ length: g }, (_, i) => { const w = (i - 0.5) / g * TAU; return [cx + Math.sin(w) * q[1] * sx, q[0], cz + Math.cos(w) * q[1] * sz]; }), UP, lc, { proj: "top" });
  };
  /* Tangential-Fläche an einem runden Körper (Mitte unten bei Winkel a; a = 0 zeigt nach vorne +Z) */
  K.df = (cx, cz, r, a, y, w, h, nei) => { const U = [Math.cos(a), 0, -Math.sin(a)], No = [Math.sin(a), 0, Math.cos(a)], Vv = nei ? norm([-No[0] * nei, 1, -No[2] * nei]) : UP; return face([cx + No[0] * r - U[0] * w / 2, y, cz + No[2] * r - U[2] * w / 2], U, Vv, w, h); };

  /* ---------- Strangkörper: Querschnitt [[x, y], …] (von rechts unten über oben nach links unten) entlang Z ---------- */
  K.strang = (m, cx, prof, z0, z1, col, e) => {
    e = e || {}; const P = (q, z) => [cx + q[0], q[1], z], nrm = []; for (let i = 0; i + 1 < prof.length; i++) { const dx = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dy) || 1; nrm.push([dy / l, -dx / l, 0]); }
    for (let i = 0; i + 1 < prof.length; i++) {
      const a = P(prof[i], z1), b = P(prof[i], z0), c = P(prof[i + 1], z0), d = P(prof[i + 1], z1), f = (q) => { const k = e.dirt === false ? 0 : 0.45 * Math.exp(-q[1] / 1.3) * (0.35 + 0.65 * K.wear); return sh(lerp3(col, C.dust, k * 0.7), 1 - k * 0.3); }, ca = f(prof[i]), cb = f(prof[i + 1]);
      const n0 = e.smooth && i > 0 && dot(nrm[i], nrm[i - 1]) > 0.8 ? norm(add(nrm[i], nrm[i - 1])) : nrm[i], n1 = e.smooth && i + 1 < nrm.length && dot(nrm[i], nrm[i + 1]) > 0.8 ? norm(add(nrm[i], nrm[i + 1])) : nrm[i];
      tri(m, a, b, c, ca, ca, cb, n0, n0, n1); tri(m, a, c, d, ca, cb, cb, n0, n1, n1);
      if (e.lod) { const pts = [a, b, c, d], h = Math.abs(prof[i + 1][1] - prof[i][1]), w = nrm[i][1] < 0.5; if (len(sub(d, a)) > 0.05) K.lf(pts, nrm[i], sh(col, 0.76), w ? (h * (z1 - z0) > K.lodMin && h > 1.2 ? { wand: true, nah0: e.vor || 1.35 } : { glatt: true }) : { proj: "top" }); }
    }
    if (e.enden !== false) { const A = prof.map((q) => P(q, z1)), B = prof.map((q) => P(q, z0)).reverse(); poly(m, A, col); poly(m, B, col); if (e.lod) { K.lf(A, [0, 0, 1], sh(col, 0.76), { wand: true, nah0: e.vor || 1.35 }); K.lf(B, [0, 0, -1], sh(col, 0.76), { wand: true, nah0: e.vor || 1.35 }); } }
  };

  /* ---------- Gruppen (seit v0.34) ---------- alles, was fn baut, danach um Y drehen und verschieben. K.welt(p) = Punkt außerhalb aller Gruppen */
  K.gruppe = (G, fn) => {
    const n0 = {}; Object.keys(M).forEach((k) => { n0[k] = M[k].n; }); const l0 = L.length; K.GR.push(G); let r; try { r = fn(); } finally { K.GR.pop(); }
    Object.keys(M).forEach((k) => { const g = M[k], P = g.pos, N = g.nor; for (let i = (n0[k] || 0) * 3; i < g.n * 3; i += 3) { const x = P[i], z = P[i + 2], a = N[i], b = N[i + 2]; P[i] = G.x + x * G.c + z * G.s; P[i + 1] += G.y; P[i + 2] = G.z - x * G.s + z * G.c; N[i] = a * G.c + b * G.s; N[i + 2] = -a * G.s + b * G.c; } });
    for (let i = l0; i < L.length; i++) lodLage(L[i], G); return r;
  };
  K.welt = (p) => { for (let i = K.GR.length - 1; i >= 0; i--) p = hin(K.GR[i], p); return p; };
  K.stand = () => Object.keys(M).reduce((a, k) => a + M[k].n / 3, 0);

  /* ---------- Fertige Teile für Ansicht und GLB ---------- */
  K.daten = () => { const D = {}; Object.keys(M).forEach((k) => { const g = M[k]; if (g.n) D[k] = { n: g.n, pos: new Float32Array(g.pos), nor: new Float32Array(g.nor), col: new Float32Array(g.col), uv: g.uv ? new Float32Array(g.uv) : null }; }); return { D: D, L: L }; };
  K.fertig = () => { const q = K.daten(); return { parts: fertigeTeile(q.D, o), meta: { lod: { tief: 0.3, L: L } } }; };
  return K;
}

/* Einzelne Sitzschalen auf einem Tribünensegment i (Detailgrad Hoch, seit v0.34): pt(i, Abstand, Höhe) gibt den Weltpunkt */
export function sitze(K, pt, i, o, y, m, c) {
  const a = pt(i, o, y), b = pt(i + 1, o, y), n = Math.max(1, Math.min(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.62)));
  for (let k = 0; k < n; k++) {
    const u = i + (k + 0.08) / n, v = i + (k + 0.92) / n, A = (s, w, h) => pt(s ? v : u, w, y + h), d = c.map((q) => q * 0.7);
    K.quad("tech", A(0, o - 0.1 - m, 0.34), A(1, o - 0.1 - m, 0.34), A(1, o - 0.1 - m, 0.22), A(0, o - 0.1 - m, 0.22), d);   /* Kante der Sitzfläche */
    K.quad("tech", A(0, o - 0.1, 0.03), A(1, o - 0.1, 0.03), A(1, o - 0.1 - m, 0.34), A(0, o - 0.1 - m, 0.34), c);
    K.quad("tech", A(1, o - 0.45, 0.03), A(0, o - 0.45, 0.03), A(0, o - 0.42, 0.42), A(1, o - 0.42, 0.42), c);
    K.quad("tech", A(0, o - 0.42, 0.42), A(0, o - 0.47, 0.42), A(1, o - 0.47, 0.42), A(1, o - 0.42, 0.42), d);
  }
}
