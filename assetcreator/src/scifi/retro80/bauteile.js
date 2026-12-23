// ===== scifi/retro80/bauteile.js · Formensprache des Styles „80s Retro-Futurismus“ (seit v0.3) =====
// Alle 11 Gebäudetypen benutzen NUR diese Bauteile. Vorlage ist Noahs Referenzbild „9b7“. Die Gebäude unterscheiden sich im AUFBAU, nicht im Look:
//   1. Große, ruhige Körper (block) mit breiten 45°-Schrägen oben, oft auch unten, und 45°-Eckschnitten. Keine Kuppeln, keine Rundungen am Baukörper.
//   2. Unten ein breiter Sockel mit Schräge und Trapez-Kerben (sockel), darüber und zwischen allen Körpern eine dunkle Technik-Fuge (fuge).
//   3. Dächer sind abgestuft: Körper auf Körper, jede Stufe wieder mit 45° (stufendach), gern mit einer großen einseitigen Rampe (k je Seite).
//   4. Überstehende Kappen (kappe) und Ausleger mit schräger Unterseite (ausleger), darunter hängt Technik.
//   5. Aufgesetzte Panzerplatten mit dunklem Spalt dahinter (ruestung) und Nischen voller Technik (nische).
//   6. Fenster sind wenige, lange, dunkle Schlitze mit 45°-Ecken, meist als Paar hoch + schmal (schlitz, schlitzpaar).
//   7. Eingänge: dicker Trapezrahmen, darin eine leuchtende Tür in der Akzent-Lichtfarbe (tuer, tor).
//   8. Technik steht in Reihen: Solarpulte, flache Lüfter, gefasste Tanks, helle Zylinder, Schüssel, Radarbalken (dachreihe).
//   Rund sind nur Tanks, Zylinder, Rohre und Schüsseln.
import { add, sub, mul, lerp3, cross, norm, len, sh, face, teil, clamp, hash, TAU, UP } from "ac/scifi/kit.js";

/* Umriss mit abgeschrägten Ecken, e = nach außen versetzt. oben: nur die oberen Ecken schräg (Türen) */
function acht(u0, u1, v0, v1, c, e, nurOben) {
  const k = c + e * 0.414; u0 -= e; u1 += e; v1 += e; if (!nurOben) v0 -= e;
  return nurOben ? [[u0, v0], [u1, v0], [u1, v1 - k], [u1 - k, v1], [u0 + k, v1], [u0, v1 - k]] : [[u0 + k, v0], [u1 - k, v0], [u1, v0 + k], [u1, v1 - k], [u1 - k, v1], [u0 + k, v1], [u0, v1 - k], [u0, v0 + k]];
}
const DIG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };

const rect = (cx, cz, w, d) => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
export function bauteile(K) {
  const C = K.C, T = {}, lo = K.lo, DK = sh(C.tech, 0.42), RD = K.r(71);
  T.zahl = String(1 + Math.floor(RD() * 98)).padStart(2, "0");
  T.hell = (R, a) => sh(C.hull, 1 - (a || 0.06) + R() * 2 * (a || 0.06));
  const strip = (m, F, A, wa, B, wb, col, zu) => { const n = A.length; for (let i = 0; i < (zu === false ? n - 1 : n); i++) { const j = (i + 1) % n; K.quad(m, F.P(A[i][0], A[i][1], wa), F.P(A[j][0], A[j][1], wa), F.P(B[j][0], B[j][1], wb), F.P(B[i][0], B[i][1], wb), col); } };
  T.licht = (R, p) => { const k = R(); return k < p * 0.86 ? "warm" : k < p ? "glow" : null; };

  /* ---------- Grundform des Styles: Block mit 45°-Schrägen ----------
     o.k = Schräge oben, o.u = Schräge unten, je als Zahl oder [vorne, rechts, hinten, links] in Metern; o.cut = Eckschnitt; o.rand = Dachvertiefung.
     Ergebnis zusätzlich: rampe(s) = Fläche der oberen Schräge, unten(s) = Fläche der unteren Schräge */
  T.block = (r, y0, y1, o) => {
    o = o || {}; const w = r.x1 - r.x0, d = r.z1 - r.z0, h = y1 - y0, mn = Math.min(w, d), vier = (v, def) => (Array.isArray(v) ? v.slice() : [v, v, v, v].map((e) => (e == null ? def : e))), k = vier(o.k, clamp(Math.min(mn * 0.5, h) * 0.24, 0.25, 3.2)), u = vier(o.u, 0);
    const eng = (a) => { [[0, 2, d], [1, 3, w]].forEach((e) => { const s = a[e[0]] + a[e[1]], m = e[2] * 0.78; if (s > m) { a[e[0]] *= m / s; a[e[1]] *= m / s; } }); }; eng(k); eng(u); const mk = Math.max(...k), mu = Math.max(...u); if (mk + mu > h * 0.94) { const f = h * 0.94 / (mk + mu); for (let i = 0; i < 4; i++) { k[i] *= f; u[i] *= f; } }
    const cut = o.cut == null ? clamp(mn * 0.1, 0.25, 3) : Math.min(o.cut, mn * 0.4), I = (y) => [0, 1, 2, 3].map((s) => Math.max(0, y0 + u[s] - y) + Math.max(0, y - (y1 - k[s]))), Y = [y0, y1].concat(u.map((e) => y0 + e), k.map((e) => y1 - e)).sort((a, b) => a - b).filter((e, i, A) => !i || e - A[i - 1] > 0.02);
    const P = Y.map((y) => [y, I(y), y >= y1 - 0.01 ? 1.07 : mu > 0.05 && y < y0 + 0.01 ? 0.74 : 1]), ra = o.rand == null ? (mn > 5 ? 0.3 : 0) : o.rand, L = I(y1), plus = (e) => L.map((v) => v + e); if (ra > 0) P.push([y1, plus(0.28), 1.05], [y1 - ra, plus(0.34), 0.62]);
    const B = K.hull(o.m || "hull", r, P, o.col || C.hull, { cut: cut, deckC: o.deckC || (ra > 0 ? C.roof : undefined), boden: o.boden, vor: o.vor, lod: o.lod, dirt: o.dirt }); B.k = k; B.u = u; B.top = y1; B.F = [0, 1, 2, 3].map((s) => K.flaeche(r, cut, [y0 + u[s], I(y0 + u[s])], [Math.max(y0 + u[s] + 0.02, y1 - k[s]), I(y1 - k[s])], s));
    B.rampe = (s) => K.flaeche(r, cut, [y1 - k[s], I(y1 - k[s])], [y1, L], s); B.unten = (s) => K.flaeche(r, cut, [y0, I(y0)], [y0 + u[s], I(y0 + u[s])], s); return B;
  };
  /* Sockel: breiter Fuß mit 45°-Schulter und Trapez-Kerben am Boden */
  T.sockel = (r, h, o) => {
    o = o || {}; const e = o.aus == null ? h * 0.55 : o.aus, q = { x0: r.x0 - e, x1: r.x1 + e, z0: r.z0 - e, z1: r.z1 + e }, B = T.block(q, 0, h, { k: Math.min(h * 0.55, e + 0.4), cut: o.cut, rand: 0, col: o.col || sh(C.hull, 0.95) });
    if (o.kerben !== false && h > 0.5) B.G.forEach((F) => { const n = Math.floor(F.w / Math.max(7, h * 5)); for (let i = 0; i < n; i++) T.kerbe(F, (i + 0.5) * F.w / n - h * 0.8, (i + 0.5) * F.w / n + h * 0.8, 0, h * 0.26); }); return B;
  };
  T.kerbe = (F, u0, u1, v0, v1) => { const c = Math.min(v1 - v0, (u1 - u0) * 0.4); K.poly("tech", [[u0, v0], [u1, v0], [u1 - c, v1], [u0 + c, v1]].map((p) => F.P(p[0], p[1], 0.03)), [0.015, 0.015, 0.017]); };
  T.kante = (x, z, b, y0, y1) => K.hull("hull", rect(x, z, b * 2, b * 2), [[y0, 0, 0.88], [y1 - 0.15, 0], [y1, 0.15, 1.06]], sh(C.hull, 0.96), { cut: b * 0.586, dirt: false });
  /* überstehende Kappe auf einer Fuge, mit Trapez-Kerbe unten in der Mitte (Vorlage: linkes Haus in Bild 2) */
  T.kappe = (r, y0, y1, o) => {
    o = o || {}; const f = o.fuge == null ? clamp((y1 - y0) * 0.09, 0.3, 1.1) : o.fuge, a = o.ueber == null ? clamp(Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.035, 0.25, 1.4) : o.ueber, q = { x0: r.x0 - a, x1: r.x1 + a, z0: r.z0 - a, z1: r.z1 + a }; T.fuge(r, y0 - 0.05, y0 + f + 0.05, Math.min(0.5, a + 0.2), { cut: o.cut, id: o.id });
    const B = T.block(q, y0 + f, y1, { k: o.k, u: o.u == null ? a : o.u, cut: o.cut, rand: o.rand, col: o.col, boden: true }); if (o.kerbe !== false) B.F.forEach((F, s) => { if (F.w > 4 && (o.kerbe == null || o.kerbe[s])) { const kw = F.w * 0.3, kh = Math.min(F.h * 0.22, 1.6); K.fbox("hull", F, F.w / 2 - kw - 0.12, F.w / 2 + kw + 0.12, -0.02, kh + 0.14, 0, 0.1, sh(C.hull, 1.06), 0.03); const c = Math.min(kh, kw * 0.5); K.poly("tech", [[F.w / 2 - kw, 0], [F.w / 2 + kw, 0], [F.w / 2 + kw - c, kh], [F.w / 2 - kw + c, kh]].map((p) => F.P(p[0], p[1], 0.12)), DK); } }); return B;
  };
  /* Ausleger: Körper, der auf Seite s über den Rand ragt, mit 45°-Unterseite; darunter hängende Technik und Streben */
  T.ausleger = (r, y0, y1, s, o) => {
    o = o || {}; const w = r.x1 - r.x0, d = r.z1 - r.z0, h = y1 - y0, l = s % 2 ? w : d, u = [0, 0, 0, 0], k = Array.isArray(o.k) ? o.k : [0, 0, 0, 0].map(() => o.k == null ? clamp(h * 0.2, 0.3, 2.6) : o.k), Q = K.r(o.id || 600 + K.L.length); u[s] = o.u == null ? Math.min(h * 0.55, l * 0.5) : o.u; [(s + 1) % 4, (s + 3) % 4].forEach((e) => { u[e] = Math.min(h * 0.12, 0.8); }); const B = T.block(r, y0, y1, { k: k, u: u, cut: o.cut, col: o.col, boden: true, rand: o.rand });
    /* Technikpaket unter dem flachen Teil */
    const t = clamp(h * 0.1, 0.25, 1.2), a = { x0: r.x0 + 0.5, x1: r.x1 - 0.5, z0: r.z0 + 0.5, z1: r.z1 - 0.5 }; if (s === 0) a.z1 -= u[0]; if (s === 1) a.x1 -= u[1]; if (s === 2) a.z0 += u[2]; if (s === 3) a.x0 += u[3]; if (a.x1 - a.x0 > 1 && a.z1 - a.z0 > 1 && o.technik !== false) { const P = K.hull("tech", a, [[y0 - t, 0], [y0 + 0.02, 0]], DK, { cut: 0.2, dirt: false, boden: true, lod: false }); P.F.forEach((F) => T.greeble(F, 0.05, F.w - 0.05, 0, t, t * 0.6, Q)); const n = lo ? 3 : 9; for (let i = 0; i < n; i++) { const x = a.x0 + 0.4 + Q() * (a.x1 - a.x0 - 0.8), z = a.z0 + 0.4 + Q() * (a.z1 - a.z0 - 0.8), b = t * (0.5 + Q()); K.box("tech", x - b * 0.6, y0 - t - b * 0.8, z - b * 0.4, x + b * 0.6, y0 - t, z + b * 0.4, sh(C.tech, 0.6 + Q() * 0.5), true); } K.lbox(a.x0, y0 - t, a.z0, a.x1, y0, a.z1, sh(DK, 0.9)); }
    return B;
  };
  /* Panzerplatte: dunkler Spalt, darauf eine dicke Platte mit 45°-Kanten */
  T.ruestung = (F, u0, u1, v0, v1, d, col, k) => { const e = Math.min(0.16, (u1 - u0) * 0.08) + K.eps, b = Math.min(k == null ? d : k, (u1 - u0) * 0.4, (v1 - v0) * 0.4); K.fq("tech", F, u0 - e, u1 + e, v0 - e, v1 + e, K.eps, DK); K.fbox("hull", F, u0, u1, v0, v1, K.eps, d, col || C.hull, b); K.lfbox(F, u0, u1, v0, v1, 0, d, sh(col || C.hull, 0.76), { nah: (u1 - u0) * (v1 - v0) < K.lodMin }); return teil(F, u0 + b, u1 - b, v0 + b, v1 - b, d); };
  /* Nische: Trapez-Öffnung voller Technik mit hellem Rahmen */
  T.nische = (F, u0, u1, v0, v1, R, o) => { o = o || {}; const t = o.t || 0.22, d = o.d || 0.4, c = Math.min(u1 - u0, v1 - v0) * 0.22, A = acht(u0, u1, v0, v1, c, t + d * 0.6), B = acht(u0, u1, v0, v1, c, t), I = acht(u0, u1, v0, v1, c, 0); strip("hull", F, A, 0, B, d, C.hull); strip("hull", F, B, d, I, d, sh(C.hull, 1.05)); strip("tech", F, I, d, I, 0.03, DK); K.poly("tech", I.map((q) => F.P(q[0], q[1], 0.03)), DK); T.greeble(F, u0 + c * 0.4, u1 - c * 0.4, v0 + c * 0.4, v1 - c * 0.4, d * 0.75, R); if (o.licht !== false) K.fq("glow", F, u0 + (u1 - u0) * 0.2, u1 - (u1 - u0) * 0.2, v1 - c * 0.5, v1 - c * 0.5 + Math.min(0.2, (v1 - v0) * 0.06), d * 0.8, sh(C.glow, 0.3)); };
  /* ---------- Technik ---------- */
  T.greeble = (F, u0, u1, v0, v1, d, R) => {
    const lo = K.lo || K.grob, w = u1 - u0, h = v1 - v0; if (w < 0.3 || h < 0.2) return; const cell = clamp(h * 0.9, 0.7, 1.9) * (lo ? 2 : K.hi ? 0.72 : 1), nu = Math.max(1, Math.min(K.hi ? 130 : 90, Math.round(w / cell))), nv = Math.max(1, Math.round(h / cell * 0.8)), cu = w / nu, cv = h / nv;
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
    o = o || {}; const lo = K.lo || K.grob, h = v1 - v0, w = u1 - u0; if (h < 0.15 || w < 0.2) return; const c = Math.min(o.c == null ? h * 0.42 : o.c, h * 0.49, w * 0.49), d = o.d || 0.13, t = o.t || 0.11, R = o.R || RD, fc = o.col || sh(C.hull, 1.04);
    const A = acht(u0, u1, v0, v1, c, t + d * 0.5), B = acht(u0, u1, v0, v1, c, t), I = acht(u0, u1, v0, v1, c, 0);
    if (!lo) strip("hull", F, A, 0, B, d, fc); strip("hull", F, lo ? A : B, d, I, d, sh(fc, 1.06)); strip("tech", F, I, d, I, 0.03, sh(DK, 1.3));
    K.poly("glass", I.map((q) => F.P(q[0], q[1], 0.03)), C.glass);
    const n = Math.max(1, Math.round((w - 2 * c * 0.6) / (o.teil || 2.2))), a0 = u0 + c * 0.6, cw = (w - 2 * c * 0.6) / n, p = o.lit == null ? K.lit : o.lit;
    for (let i = 0; i < n; i++) { const L = T.licht(R, p), e = 0.07; if (L) K.fq(L, F, a0 + i * cw + e, a0 + (i + 1) * cw - e, v0 + h * 0.14, v1 - h * (R() < 0.3 ? 0.42 : 0.14), 0.05, sh(C[L], 0.35)); if (i && !lo) K.fbox("tech", F, a0 + i * cw - 0.04, a0 + i * cw + 0.04, v0, v1, 0.03, d * 0.7, sh(C.tech, 0.7)); }
    if (K.hi) { const J = acht(u0, u1, v0, v1, c, -Math.min(0.045, h * 0.08)), z = Math.max(2, Math.round((w - 2 * c) / (0.62 * K.weit))), H = h > 1 ? 2 : 1; strip("metal", F, I, d * 0.62, J, d * 0.62, sh(C.metal, 0.62)); strip("metal", F, J, d * 0.62, J, 0.035, sh(C.metal, 0.4)); for (let i = 1; i < z; i++) K.leiste("metal", F, u0 + c + (w - 2 * c) * i / z - 0.014, u0 + c + (w - 2 * c) * i / z + 0.014, v0 + 0.02, v1 - 0.02, 0.055, 0.075, sh(C.metal, 0.5)); for (let i = 1; i < H; i++) K.leiste("metal", F, u0 + 0.04, u1 - 0.04, v0 + h * i / H - 0.014, v0 + h * i / H + 0.014, 0.056, 0.078, sh(C.metal, 0.5)); }
  };
  /* Schlitz und Schlitzpaar (hoch + schmal), die Fenster dieses Styles */
  T.schlitz = (F, u0, u1, v0, v1, o) => { if (u1 - u0 < 1.3) return; const m = Math.min(v1 - v0, (u1 - u0) * 0.42), c = (v0 + v1) / 2; T.fenster(F, u0, u1, c - m / 2, c + m / 2, o); };   /* immer deutlich breiter als hoch */
  T.schlitzpaar = (F, u0, u1, v0, v1, o) => { const h = v1 - v0; T.schlitz(F, u0, u1, v0 + h * 0.42, v1, o); T.schlitz(F, u0, u1, v0, v0 + h * 0.22, Object.assign({}, o, { lit: 0 })); };
  /* ruhige Fassade: seitliche Plattenfugen, in der Mitte je Stockwerk ein Schlitz(paar), manche Felder leer. o: fh, v0, nf, R, sperr, voll (Anteil belegter Felder), paar */
  T.fassade = (F, o) => {
    const R = o.R, w = F.w; if (w < 1.4) return; const rn = w > 5 ? Math.min(1.6, w * 0.1) : 0.35, n = Math.max(1, Math.round((w - 2 * rn) / (o.feld || 7.5))), a = (w - 2 * rn) / n; if (w > 5 && F.h > 2.5) [rn * 0.72, w - rn * 0.72].forEach((u) => T.naht(F, u, 0.05, F.h - 0.05)); const art = Array.from({ length: n }, () => R());
    for (let f = 0; f < o.nf; f++) { const y = o.v0 + f * o.fh; if (y + o.fh * 0.7 > F.h) break; for (let i = 0; i < n; i++) { const u0 = rn + i * a + 0.35, u1 = rn + (i + 1) * a - 0.35, z = R(); if (f === 0 && (o.sperr || []).some((q) => q[0] < u1 && q[1] > u0)) continue; if (z > (o.voll == null ? 0.85 : o.voll)) { if (R() < 0.35) T.lueftung(F, u0 + 0.2, u0 + Math.min(2, (u1 - u0) * 0.5), y + o.fh * 0.4, y + o.fh * 0.62); continue; } if (art[i] < (o.paar == null ? 0.5 : o.paar) && o.fh > 2.4) T.schlitzpaar(F, u0, u1, y + o.fh * 0.22, y + o.fh * 0.76, { R: R }); else T.schlitz(F, u0, u1, y + o.fh * 0.46, y + o.fh * 0.66, { R: R }); } }
  };
  T.naht = (F, u, v0, v1) => { K.fbox("hull", F, u + 0.05, u + 0.14, v0, v1, 0, 0.05, sh(C.hull, 1.08), 0.02); K.fq("tech", F, u - 0.05, u + 0.05, v0, v1, 0.02 + K.eps * 0.3, DK); };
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
    if (o.offen) { K.poly("warm", acht(u - w / 2, u + w / 2, 0, h, q.c, -0.03, true).map((p) => G.P(p[0], p[1], e + 0.02)), sh(C.warm, 0.4)); if (K.hi) K.laden(G, u - w * 0.48, u + w * 0.48, h * 0.95, e + 0.024); else [[-0.34, 0.5, 0.42], [0.1, 0.22, 0.3], [0.3, 0.75, 0.16]].forEach((p) => K.fbox("tech", G, u + p[0] * w, u + (p[0] + p[2]) * w, 0, h * p[1], e + 0.02, e + 0.12, DK)); }
    else { const e2 = w * 0.1, P = (x) => acht(u - w / 2 + e2, u + w / 2 - e2, h * 0.08, h * 0.9, q.c * 0.8, x, true); strip("hull", G, P(0.06), e + 0.02, P(0), e + 0.1, sh(C.hull2, 0.8)); K.poly(L, P(0).map((p) => G.P(p[0], p[1], e + 0.06)), sh(C[L], 0.22)); K.fq("tech", G, u - 0.04, u + 0.04, h * 0.08, h * 0.88, e + 0.08, DK); K.fq("tech", G, u - w / 2 + e2, u + w / 2 - e2, h * 0.46, h * 0.5, e + 0.08, DK); if (K.hi) { for (let i = 0; i < 7; i++) { const v = h * (0.12 + i * 0.1); if (Math.abs(v - h * 0.48) > h * 0.04) K.fq("tech", G, u - w / 2 + e2, u + w / 2 - e2, v, v + 0.02, e + 0.075, DK); } [-1, 1].forEach((k) => K.fbox("metal", G, u + k * 0.12 - 0.025, u + k * 0.12 + 0.025, h * 0.36, h * 0.62, e + 0.08, e + 0.15, sh(C.metal, 0.8), 0.01)); } }
    K.fbox("tech", G, u + w / 2 + t * 0.2, u + w / 2 + t * 0.8, 1.05, 1.5, d, d + 0.08, sh(C.tech, 0.8)); K.fq("neon", G, u + w / 2 + t * 0.32, u + w / 2 + t * 0.68, 1.25, 1.4, d + 0.09, sh(C.neon, 0.35));
    const S = G.P(u, 0, d + 0.5), a = w / 2 + t + 0.25; K.fbox("hull", G, u - a, u + a, 0, 0.14, d - 0.05, d + 0.95, sh(C.hull, 0.62), 0.05); void S;
  };
  /* Hallentor: Lamellen, Warnstreifen, seitliche Leuchten. offen 0 … 1 */
  T.tor = (G, u0, u1, h, o) => {
    o = o || {}; const w = u1 - u0, t = o.t || clamp(h * 0.12, 0.5, 1.5), d = o.d || clamp(h * 0.16, 0.8, 2.2), q = T.portal(G, u0, u1, h, { t: t, d: d, back: o.back, tief: d * 0.7, c: Math.min(h, w) * 0.2, col: o.col }), e = q.w, off = o.offen || 0, n = Math.max(3, Math.round(h * (1 - off) / 0.9)), y0 = h * off;
    if (off > 0.02) { K.fq("tech", G, u0, u1, 0, y0, e + 0.01, [0.012, 0.013, 0.015]); if (K.hi) { K.fq("warm", G, u0 + q.c * 0.3, u1 - q.c * 0.3, 0.05, y0 * 0.96, e + 0.02, sh(C.warm, 0.2)); K.lager(G, u0, u1, y0 * 0.98, e + 0.03); } else for (let i = 0; i < 4; i++) K.fq(i % 2 ? "glow" : "warm", G, u0 + w * (0.12 + i * 0.2), u0 + w * (0.2 + i * 0.2), y0 * (0.55 + (i % 2) * 0.2), y0 * (0.6 + (i % 2) * 0.2), e + 0.03, sh(C.warm, 0.35)); }
    for (let i = 0; i < n; i++) { const a = y0 + (h - y0) * i / n, b = y0 + (h - y0) * (i + 1) / n, cut = b > h - q.c ? Math.max(0, b - (h - q.c)) : 0; K.fbox("hull", G, u0 + 0.05 + cut, u1 - 0.05 - cut, a + 0.04, b - 0.03, e, e + 0.16, sh(C.hull2, 0.66 + (i % 2) * 0.07), 0.07); }
    if (K.hi) for (let i = 0; i < n * 3; i++) { const v = y0 + (h - y0) * (i + 0.5) / (n * 3), ct = v > h - q.c ? v - (h - q.c) : 0; K.fbox("metal", G, u0 + 0.12 + ct, u1 - 0.12 - ct, v - 0.02, v + 0.02, e + 0.15, e + 0.19, sh(C.metal, 0.6), 0); }
    T.warn(G, u0 + 0.05, u1 - 0.05, y0 + 0.02, y0 + Math.min(0.5, h * 0.08), e + 0.18);
    [u0 - t * 0.5, u1 + t * 0.5].forEach((u) => { for (let v = 0.8; v < h - 0.4; v += Math.max(1.4, h / 5)) K.fq("glow", G, u - t * 0.16, u + t * 0.16, v, v + Math.min(0.7, h * 0.1), d + 0.02, sh(C.glow, 0.35)); });
    const m = Math.max(1, Math.round(w / 6)); for (let i = 0; i < m; i++) T.strahler(teil(G, u0, u1, h + t * 0.5, h + t), (i + 0.5) * w / m, 0, d);
  };
  T.strahler = (F, u, v, w) => { K.fbox("tech", F, u - 0.22, u + 0.22, v - 0.12, v + 0.14, w, w + 0.35, sh(C.tech, 0.7), 0.04); K.fq("warm", F, u - 0.15, u + 0.15, v - 0.05, v + 0.07, w + 0.37, sh(C.warm, 0.5)); };
  T.warn = (F, u0, u1, v0, v1, w) => {
    const h = v1 - v0, st = h * 0.9, D = [0.02, 0.02, 0.02]; K.fq("tech", F, u0, u1, v0, v1, w, D); if (st < 0.05) return; const n = Math.min(120, Math.floor((u1 - u0 - h) / (st * 2)));
    const sx = (u1 - u0 - h) / Math.max(1, n); for (let i = 0; i < n; i++) { const a = u0 + i * sx; K.quad("tech", F.P(a, v0, w + 0.012), F.P(a + sx / 2, v0, w + 0.012), F.P(a + sx / 2 + h, v1, w + 0.012), F.P(a + h, v1, w + 0.012), C.acc); }
  };
  T.lueftung = (F, u0, u1, v0, v1) => { const n = Math.max(2, Math.min(K.hi ? 34 : 22, Math.round((v1 - v0) / (K.grob ? 0.5 : K.hi ? 0.11 : 0.22)))); K.fbox("hull", F, u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, 0, 0.09, sh(C.hull, 0.78), 0.03); K.fq("tech", F, u0, u1, v0, v1, 0.1, DK); for (let i = 0; i < n; i++) K.fbox("tech", F, u0, u1, v0 + (v1 - v0) * (i + 0.2) / n, v0 + (v1 - v0) * (i + 0.65) / n, 0.1, 0.2, sh(C.tech, 0.9)); };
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
  T.gelaender = (pts, h, m) => { h = h || 1.05; const D = K.hi ? 0.045 : 0.07, c = sh(C.metal, 0.62); for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], l = len(sub(b, a)), n = Math.max(1, Math.round(l / (K.grob ? 4 : K.hi ? 1.25 : 1.8))); (K.grob ? [h] : K.hi ? [h, h * 0.74, h * 0.48, h * 0.22] : [h, h * 0.55]).forEach((y) => K.beam(m || "metal", add(a, [0, y, 0]), add(b, [0, y, 0]), D, c)); for (let k = 0; k <= n; k++) { const p = lerp3(a, b, k / n); K.beam(m || "metal", p, add(p, [0, h, 0]), D, c); } } };
  T.balkon = (F, u0, u1, v, d) => { K.fbox("hull", F, u0, u1, v - 0.28, v, 0, d, sh(C.hull, 0.84), 0.06); T.gelaender([F.P(u0 + 0.06, v, 0), F.P(u0 + 0.06, v, d - 0.08), F.P(u1 - 0.06, v, d - 0.08), F.P(u1 - 0.06, v, 0)], 1.0); };
  /* Wohn-Wabe: vorstehende Zelle mit Fenster */
  T.wabe = (F, u0, u1, v0, v1, d, R) => { const c = sh(R() < 0.2 ? C.hull2 : C.hull, 0.94 + R() * 0.1), b = Math.min(d * 0.8, 0.5, (v1 - v0) * 0.2); K.fbox("hull", F, u0, u1, v0, v1, 0, d, c, b); const G = teil(F, u0 + b, u1 - b, v0 + b, v1 - b, d); T.fenster(G, 0.3, G.w - 0.3, G.h * 0.4, G.h * 0.78, { R: R, d: 0.1, t: 0.07 }); if (R() < 0.35) T.lueftung(teil(G, 0, G.w, 0, G.h, 0), 0.35, Math.min(1.3, G.w - 0.4), G.h * 0.07, G.h * 0.2); if (K.hi) { const m = Math.max(2, Math.round(G.w / 0.5)); for (let i = 0; i < m; i++) K.leiste("tech", G, (i + 0.2) * G.w / m, (i + 0.8) * G.w / m, G.h * 0.86, G.h * 0.93, 0, 0.03, sh(C.tech, 0.8)); K.fq("tech", G, 0, G.w, G.h * 0.24, G.h * 0.24 + 0.025, 0.012 + K.eps * 0.4, DK); [0.06, G.w - 0.06].forEach((u) => [0.08, G.h - 0.08].forEach((v) => K.niet("metal", G, u, v, 0.03, 0, 0.03 - (0), sh(C.metal, 0.8)))); } K.lfbox(F, u0, u1, v0, v1, 0, d, sh(c, 0.76), { nah: true, balk: true }); };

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
  T.tank = (x, y, z, r, h, col) => {
    const n = lo ? 10 : 18, c = col || sh(C.hull2, 0.9); K.lathe("hull", [x, 0, z], UP, n, [[y, r * 0.86, 0.6], [y + h * 0.08, r * 0.86, 0.7], [y + h * 0.1, r, 0.85], [y + h * 0.62, r, 1], [y + h * 0.65, r * 0.9, 0.7], [y + h * 0.72, r * 0.9, 0.7], [y + h * 0.75, r * 1.02, 1], [y + h * 0.94, r * 1.02, 1], [y + h, r * 0.82, 1.05]], c, { cap: true });
    const s = r * 1.18; for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, a2 = a + Math.PI / 2, p = [x + Math.cos(a) * s, 0, z + Math.sin(a) * s], q = [x + Math.cos(a2) * s, 0, z + Math.sin(a2) * s], m = sh(C.tech, 0.8); K.beam("tech", [p[0], y, p[2]], [p[0], y + h * 0.82, p[2]], r * 0.12, m); [0.25, 0.68].forEach((e) => K.beam("tech", [p[0], y + h * e, p[2]], [q[0], y + h * e, q[2]], r * 0.08, m)); }
    K.rohr("metal", [[x + r * 0.5, y + h, z], [x + r * 0.5, y + h * 1.12, z], [x + r * 1.35, y + h * 1.12, z], [x + r * 1.35, y, z]], r * 0.09, 6, sh(C.metal, 0.8)); K.lcyl(x, y, y + h, z, r * 1.05, r, sh(c, 0.76));
  };
  T.kasten = (x, y, z, b, t, h, R) => { const c = sh(R() < 0.4 ? C.hull2 : C.hull, 0.9 + R() * 0.1), H = K.hull("hull", { x0: x - b / 2, x1: x + b / 2, z0: z - t / 2, z1: z + t / 2 }, [[y, 0], [y + h * 0.68, 0], [y + h, h * 0.32]], c, { cut: Math.min(b, t) * 0.18, dirt: false, lod: false }); K.lbox(x - b / 2, y, z - t / 2, x + b / 2, y + h, z + t / 2, sh(c, 0.76), { nah: b * h < 12 }); const F = H.F[Math.floor(R() * 4)]; if (F.w > 0.7) T.lueftung(F, F.w * 0.18, F.w * 0.82, F.h * 0.2, F.h * 0.8); if (b > 1.4 && t > 1.4) { const r = Math.min(b, t) * 0.27; K.cyl("tech", [x, y + h, z], [x, y + h + 0.16, z], r, 10, sh(C.tech, 0.9)); K.cyl("tech", [x, y + h + 0.16, z], [x, y + h + 0.2, z], r * 0.8, 10, DK); } };
  T.luke = (x, y, z, b) => { K.hull("hull", { x0: x - b / 2, x1: x + b / 2, z0: z - b / 2, z1: z + b / 2 }, [[y, 0], [y + 0.25, 0.04], [y + 0.34, 0.14]], sh(C.hull2, 0.85), { cut: b * 0.22, dirt: false, lod: false }); K.beam("metal", [x - b * 0.2, y + 0.42, z], [x + b * 0.2, y + 0.42, z], 0.07, sh(C.metal, 0.7)); };
  T.abzug = (x, y, z, r, h) => { K.lathe("metal", [x, 0, z], UP, 10, [[y, r * 1.3, 0.7], [y + h * 0.12, r * 1.3, 0.7], [y + h * 0.14, r, 0.85], [y + h * 0.72, r, 0.95], [y + h * 0.74, r * 1.45], [y + h * 0.9, r * 1.45], [y + h, r * 0.7, 0.8]], sh(C.metal, 0.85), { cap: true }); };
  T.lampe = (x, y, z, h, m) => { m = m || "glow"; const e = { kant: true, cap: true }; K.lathe("hull", [x, 0, z], UP, 4, [[y, 0.3, 0.85], [y + 0.3, 0.3, 0.9], [y + 0.45, 0.13], [y + h * 0.8, 0.12]], sh(C.hull, 0.9), e); K.lathe(m, [x, 0, z], UP, 4, [[y + h * 0.8, 0.1], [y + h * 0.93, 0.1]], sh(C[m], 0.3), { kant: true }); K.lathe("hull", [x, 0, z], UP, 4, [[y + h * 0.93, 0.14], [y + h * 0.96, 0.2], [y + h, 0.12]], C.hull, e); };
  T.leuchtfeuer = (x, y, z, r) => { K.cyl("tech", [x, y, z], [x, y + r, z], r * 0.8, 8, sh(C.tech, 0.8)); K.kugel("neon", [x, y + r * 1.5, z], r * 0.6, r * 0.7, r * 0.6, sh(C.neon, 0.45), 1); };

  /* flacher dunkler Lüfter mit 45°-Kanten */
  T.flach = (x, y, z, b, t) => { const h = clamp(b * 0.13, 0.18, 0.9); K.hull("tech", { x0: x - b / 2, x1: x + b / 2, z0: z - t / 2, z1: z + t / 2 }, [[y, 0], [y + h * 0.5, 0], [y + h, h * 0.5]], sh(C.tech, 0.75), { cut: Math.min(b, t) * 0.16, dirt: false, lod: false }); const n = 3; for (let i = 0; i < n; i++) K.box("tech", x - b * 0.36 + i * b * 0.26, y + h, z - t * 0.3, x - b * 0.36 + i * b * 0.26 + b * 0.2, y + h + 0.05, z + t * 0.3, sh(C.tech, 0.45), false); K.lbox(x - b / 2, y, z - t / 2, x + b / 2, y + h, z + t / 2, sh(C.tech, 0.6), { nah: b < 5 }); };
  /* Solarpult: geneigte Fläche auf einem Gelenkfuß (Vorlage: Bild 3 links). quer = um die Z-Achse geneigt */
  T.pult = (x, y, z, b, nei, laenge) => { const e = Math.PI / 4 * (nei === 0 ? 1 : nei || 1), t = laenge || b * 0.8, h = b * 0.62, U = [Math.cos(e), Math.sin(e), 0], V = [0, 0, -1], F = face([x - U[0] * b / 2, y + h - U[1] * b / 2, z + t / 2], U, V, b, t); K.hull("hull", rect(x, z, b * 0.3, b * 0.3), [[y, -b * 0.05], [y + b * 0.08, -b * 0.05], [y + b * 0.18, b * 0.05]], sh(C.hull, 0.9), { cut: b * 0.08, dirt: false, lod: false }); K.beam("tech", [x, y + b * 0.1, z], [x, y + h - b * 0.05, z], b * 0.09, C.tech); K.beam("tech", [x, y + h - b * 0.08, z - t * 0.3], [x, y + h - b * 0.08, z + t * 0.3], b * 0.07, C.tech); K.fbox("metal", F, 0, b, 0, t, -b * 0.035, 0, sh(C.metal, 0.8), 0, true); T.solar(F, b * 0.03, b * 0.97, t * 0.03, t * 0.97, 0.01); K.lfbox(F, 0, b, 0, t, -b * 0.04, 0.02, sh(C.solar, 2.2), { nah: b < 3 }); };
  T.solar = (F, u0, u1, v0, v1, w) => { const s = clamp(Math.min(u1 - u0, v1 - v0) / 4, 0.5, 2.4), nu = Math.max(1, Math.round((u1 - u0) / s)), nv = Math.max(1, Math.round((v1 - v0) / s)), a = (u1 - u0) / nu, b = (v1 - v0) / nv, g = Math.min(a, b) * 0.05; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) K.fq("sol", F, u0 + i * a + g, u0 + (i + 1) * a - g, v0 + j * b + g, v0 + (j + 1) * b - g, w + 0.01, sh(C.solar, 0.85 + ((i * 3 + j * 5) % 4) * 0.12)); };
  /* Solarfeld mit dickem hellem Rahmen, z. B. auf einer 45°-Rampe (Vorlage: Bild 1) */
  T.solarrahmen = (F, u0, u1, v0, v1) => { const t = clamp(Math.min(u1 - u0, v1 - v0) * 0.06, 0.12, 0.6), d = t * 0.7 + 0.05, c = Math.min(u1 - u0, v1 - v0) * 0.09, A = acht(u0, u1, v0, v1, c, d * 0.5), B = acht(u0, u1, v0, v1, c, 0), I = acht(u0, u1, v0, v1, c, -t); strip("hull", F, A, 0, B, d, sh(C.hull, 0.98)); strip("hull", F, B, d, I, d, sh(C.hull, 1.1)); strip("tech", F, I, d, I, d * 0.45, DK); K.poly("tech", I.map((q) => F.P(q[0], q[1], d * 0.45)), sh(C.metal, 0.9)); T.solar(F, u0 + t * 1.5, u1 - t * 1.5, v0 + t * 1.5, v1 - t * 1.5, d * 0.45); };
  /* heller, glatter Zylinder mit 45°-Kante (Vorlage: Bild 2) */
  T.zylinder = (x, y, z, r, h) => { const n = lo ? 14 : 28, c = sh(lerp3(C.metal, C.hull, 0.45), 1.05), P = [[y, r * 1.08, 0.8], [y + h * 0.04, r * 1.08, 0.85], [y + h * 0.04 + r * 0.08, r, 0.95], [y + h - r * 0.16, r, 1], [y + h, r * 0.84, 1.08]]; K.lathe("metal", [x, 0, z], UP, n, P, c, { cap: true }); [0.34, 0.67].forEach((k) => K.lathe("tech", [x, 0, z], UP, n, [[y + h * k, r * 1.004], [y + h * k + Math.max(0.06, r * 0.03), r * 1.004]], DK)); K.beam("metal", [x + r * 0.72, y, z + r * 0.72], [x + r * 0.72, y + h * 0.96, z + r * 0.72], r * 0.12, sh(C.metal, 0.6)); K.lcyl(x, y, y + h, z, r, r * 0.95, sh(c, 0.8)); };
  /* liegender Gitterträger von a nach b, h = Bauhöhe, t = Breite */
  T.traeger = (a, b, h, t) => { const c = sh(C.tech, 0.9), d = sub(b, a), l = len(d), u = mul(d, 1 / l), q = norm(cross(UP, u)), n = Math.max(2, Math.round(l / h / 0.9)), s = Math.max(0.08, h * 0.09), p = (i, j, k) => add(add(add(a, mul(u, l * i / n)), [0, j ? h : 0, 0]), mul(q, k * t / 2)); [-1, 1].forEach((k) => { [0, 1].forEach((j) => K.beam("tech", p(0, j, k), p(n, j, k), s, c)); for (let i = 0; i < n; i++) K.beam("tech", p(i, i % 2, k), p(i + 1, (i + 1) % 2, k), s * 0.75, c); }); for (let i = 0; i <= n; i++) [0, 1].forEach((j) => K.beam("tech", p(i, j, -1), p(i, j, 1), s * 0.7, c)); const m = lerp3(a, b, 0.5), ex = Math.abs(d[0]) / 2 + Math.abs(q[0]) * t / 2, ez = Math.abs(d[2]) / 2 + Math.abs(q[2]) * t / 2; K.lbox(m[0] - ex, a[1], m[2] - ez, m[0] + ex, a[1] + h, m[2] + ez, sh(c, 0.6), { nah: h < K.lodMin * 0.2 }); };
  /* Radarbalken: gebogenes Gitterpaneel auf einem Fuß (Vorlage: Bild 1 oben) */
  T.radarbalken = (x, y, z, b, az) => { const c = sh(C.tech, 0.8), u = [Math.cos(az), 0, -Math.sin(az)], v = norm([Math.sin(az) * 0.5, 1, Math.cos(az) * 0.5]), h = b * 0.6, s = b * 0.03 + 0.02, n = lo ? 5 : 9, w = b * 0.34, m = [x, y + h, z], g = cross(u, v), p = (i, j) => { const e = (i / n - 0.5); return add(add(add(m, mul(u, e * b * 1.5)), mul(v, (j - 0.5) * w)), mul(g, e * e * b * 0.7)); }; K.box("tech", x - b * 0.16, y, z - b * 0.16, x + b * 0.16, y + b * 0.12, z + b * 0.16, sh(C.hull, 0.8)); K.beam("tech", [x, y, z], m, b * 0.09, c); for (let i = 0; i < n; i++) { [0, 0.5, 1].forEach((j) => K.beam("tech", p(i, j), p(i + 1, j), s, c)); K.beam("tech", p(i, i % 2), p(i + 1, (i + 1) % 2), s * 0.7, c); } for (let i = 0; i <= n; i++) K.beam("tech", p(i, 0), p(i, 1), s, c); K.lbox(x - b * 0.6, y + h - w / 2, z - b * 0.08, x + b * 0.6, y + h + w / 2, z + b * 0.08, sh(c, 0.7), { nah: b < 4 }); };
  /* gleichmäßige Reihe eines Teils entlang der längeren Dachseite */
  T.dachreihe = (D, art, n, o) => {
    o = o || {}; const w = D.x1 - D.x0, d = D.z1 - D.z0, lang = o.quer == null ? w >= d : !o.quer, l = lang ? w : d, br = lang ? d : w, m = o.lage == null ? 0.5 : o.lage; if (n < 1 || br < 1.2) return []; const s = Math.min(l / n * (o.fuell || 0.62), br * (o.breit || 0.62)), out = []; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n, x = lang ? D.x0 + a * w : D.x0 + m * w, z = lang ? D.z0 + m * d : D.z0 + a * d; out.push([x, z, s * 0.6]);
      if (art === "flach") lang ? T.flach(x, D.y, z, s, s * 0.6) : T.flach(x, D.y, z, s * 0.6, s); else if (art === "pult") T.pult(x, D.y, z, Math.min(s, o.gross || 9), o.nei); else if (art === "tank") T.tank(x, D.y, z, s * 0.38, s * (o.hoch || 0.95), o.col); else if (art === "schuessel") T.schuessel(x, D.y, z, s * 0.42, 0.7, 0.6); else if (art === "kasten") T.kasten(x, D.y, z, s, s * 0.7, s * 0.45, K.r(77 + i)); } return out;
  };
  /* abgestuftes Dach: n Blöcke übereinander, jeder kleiner, versetzt und mit 45°-Schrägen. Ergebnis: oberste Dachfläche; frei = verbleibende Fläche der untersten Stufe */
  T.stufendach = (D, n, h, id, o) => {
    o = o || {}; const Q = K.r(id), L = []; let E = D; for (let i = 0; i < n; i++) { const w = E.x1 - E.x0, d = E.z1 - E.z0; if (Math.min(w, d) < 3) break; const f = (o.f || 0.66) + Q() * 0.12, bw = w * f, bd = d * (f + 0.08), sx = o.mittig ? 0 : (Q() < 0.5 ? -1 : 1) * (w - bw) * 0.32, sz = o.mittig ? 0 : -(d - bd) * 0.3 * Q(), hh = h * (1 - i * 0.18), r = rect((E.x0 + E.x1) / 2 + sx, (E.z0 + E.z1) / 2 + sz, bw, bd), g = Math.min(hh * 0.8, bw * 0.3), kl = Math.min(hh * 0.4, bw * 0.14), k = [kl, kl, kl, kl]; if (Q() < 0.75) k[sx > 0 ? 3 : 1] = g; else k[0] = Math.min(hh * 0.8, bd * 0.3); T.fuge(r, E.y - 0.05, E.y + hh * 0.14, 0.25, { cut: 0.4, id: id * 7 + i }); const B = T.block(r, E.y + hh * 0.12, E.y + hh, { k: k, col: i % 2 ? sh(C.hull2, 1.02) : o.col, boden: false }); if (B.F[0].h > 0.7) T.schlitz(B.F[0], B.F[0].w * 0.16, B.F[0].w * 0.84, B.F[0].h * 0.36, B.F[0].h * 0.36 + Math.min(0.8, B.F[0].h * 0.36), { R: Q }); const s = sx > 0 ? 3 : 1, Ra = B.rampe(s); if (o.solar !== false && k[s] === g && Ra.w > 2.4 && Ra.h > 1.4 && Q() < 0.6) T.solarrahmen(Ra, Ra.w * 0.14, Ra.w * 0.86, Ra.h * 0.14, Ra.h * 0.86); L.push(B); E = B.deck; } return { deck: E, L: L, frei: L.length ? [[(L[0].r.x0 + L[0].r.x1) / 2, (L[0].r.z0 + L[0].r.z1) / 2, Math.min(L[0].r.x1 - L[0].r.x0, L[0].r.z1 - L[0].r.z0) * 0.56]] : [] };
  };
  /* Dach füllen: Teile ohne Überschneidung verteilen. art = Liste erlaubter Teile */
  T.dach = (D, dichte, id, o) => {
    o = o || {}; const R = K.r(id), w = D.x1 - D.x0, d = D.z1 - D.z0, m = o.rand == null ? 0.8 : o.rand; if (w < 2.2 || d < 2.2) return; const belegt = (o.frei || []).slice(), y = D.y, s = clamp(Math.sqrt(Math.min(w, d)) / 3.4, 0.55, o.max || 2.4);
    const setz = (r, mitte) => { for (let i = 0; i < 14; i++) { const x = mitte && !i ? (D.x0 + D.x1) / 2 : D.x0 + m + r + R() * Math.max(0, w - 2 * (m + r)), z = mitte && !i ? (D.z0 + D.z1) / 2 : D.z0 + m + r + R() * Math.max(0, d - 2 * (m + r)); if (w < 2 * (r + m * 0.5) || d < 2 * (r + m * 0.5)) return null; if (belegt.every((q) => Math.hypot(q[0] - x, q[1] - z) > q[2] + r + 0.25)) { belegt.push([x, z, r]); return [x, z]; } } return null; };
    const n = Math.min(o.maxN || 40, Math.round((2 + w * d / 26 / s) * dichte)), art = o.art || ["flach", "flach", "kasten", "luke", "pult", "schuessel", "mast", "flach", "kasten", "radar"];
    for (let i = 0; i < n; i++) {
      const a = i < (o.erst || []).length ? o.erst[i] : art[Math.floor(R() * art.length)], k = s * (0.75 + R() * 0.55); let q;
      if (a === "kasten") { const b = (1.3 + R() * 1.4) * k, t = (1.2 + R()) * k; if ((q = setz(Math.hypot(b, t) / 2))) T.kasten(q[0], y, q[1], b, t, (0.8 + R() * 0.8) * k, R); }
      else if (a === "schuessel") { if ((q = setz(1.15 * k))) T.schuessel(q[0], y, q[1], 1.05 * k, (o.az == null ? 0.6 : o.az) + (R() - 0.5) * 0.5, 0.5 + R() * 0.4); }
      else if (a === "luke") { if ((q = setz(0.8 * k))) T.luke(q[0], y, q[1], 1.1 * k); }
      else if (a === "abzug") { if ((q = setz(0.5 * k))) T.abzug(q[0], y, q[1], 0.24 * k, (1 + R()) * k); }
      else if (a === "mast") { if ((q = setz(0.6 * k))) T.gittermast(q[0], y, q[1], (3.2 + R() * 3) * k * (o.mast || 1), 0.7 * k); }
      else if (a === "flach") { const b = (2 + R() * 1.6) * k; if ((q = setz(b * 0.55))) T.flach(q[0], y, q[1], b, b * 0.55); }
      else if (a === "pult") { if ((q = setz(1.3 * k))) T.pult(q[0], y, q[1], 2.1 * k, 0); }
      else if (a === "radar") { if ((q = setz(1.3 * k))) T.radarbalken(q[0], y, q[1], 2.4 * k, 0.5 + R() * 0.6); }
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
        else if (t === "auge") T.schlitzpaar(F, u0 + 0.4, u1 - 0.4, y + fh * 0.26, y + fh * 0.76, { R: R });
        else if (t === "gitter") { if (k2 < 0.55) T.lueftung(F, u0 + 0.45, u0 + Math.min(g.l * cw - 0.4, 1.7), y + fh * 0.42, y + fh * 0.68); else T.platte(F, u0 + 0.3, u1 - 0.3, y + fh * 0.2, y + fh * 0.85, 0.12, sh(k2 < 0.6 ? C.hull2 : C.hull, 0.96)); }
      });
    }
    G.filter((g) => g.t === "rohr").slice(0, 3).forEach((g) => { const u = m + (g.a + 0.5) * cw; [0, 0.42].forEach((q, j) => T.fallrohr(F, u + q, Math.max(0.6, o.v0 - 0.2 + j * 0.6), Math.min(F.h - 0.4, o.v0 + o.nf * fh - 0.5 - j * 0.8), 0.11)); });
  };

  /* ---------- Hof, Boden, Pflanzen ---------- */
  T.boden = (r, y, col, cut) => { K.hull("gnd", r, [[0, 0], [y, 0]], col || C.ground, { cut: cut == null ? 0.8 : cut, dirt: false, lod: false }); K.lf([[r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0], [r.x0, y, r.z0]], UP, sh(col || C.ground, 0.76), { proj: "top", boden: true }); };
  T.mauer = (a, b, h, t, R) => { if (K.hi) { const dd = sub(b, a), ll = len(dd); if (ll > 0.4) { const G = face(add(a, mul(cross(mul(dd, 1 / ll), UP), t / 2)), mul(dd, 1 / ll), UP, ll, h), m = Math.max(1, Math.round(ll / 1.05)); for (let i = 0; i < m; i++) { K.fbox("hull", G, (i + 0.1) * ll / m, (i + 0.9) * ll / m, h * 0.08, h * 0.34, -t * 0.13, -t * 0.06, sh(C.hull, 0.9), 0.02); K.fbox("metal", G, (i + 0.47) * ll / m, (i + 0.53) * ll / m, h * 0.7, h * 0.76, -t * 0.13, -t * 0.05, sh(C.metal, 0.7), 0.01); } } }
    const d = sub(b, a), l = len(d); if (l < 0.4) return; const F = face(add(a, mul(cross(mul(d, 1 / l), UP), t / 2)), mul(d, 1 / l), UP, l, h), n = Math.max(1, Math.round(l / 4.2)), s = l / n;
    for (let i = 0; i < n; i++) { const c = T.hell(R, 0.05); K.fbox("hull", F, i * s + 0.18, (i + 1) * s - 0.18, 0, h * 0.86, -t * 0.88, -t * 0.12, c, 0, true); K.fbox("hull", F, i * s, (i + 1) * s, h * 0.86, h, -t * 1.05, t * 0.05, sh(c, 1.04), 0.04, true); if (R() < 0.4 && !lo) K.fbox("tech", F, i * s + s * 0.3, i * s + s * 0.7, h * 0.4, h * 0.52, -t * 0.12, -t * 0.08, DK); }
    for (let i = 0; i <= n; i++) K.fbox("hull", F, Math.max(0, i * s - 0.28), Math.min(l, i * s + 0.28), 0, h * 1.08, -t * 1.2, t * 0.2, sh(C.hull, 0.88), 0.05, true); K.lfbox(F, 0, l, 0, h, -t, 0, sh(C.hull, 0.76));
  };
  T.zaun = (a, b, h) => { const l = len(sub(b, a)); if (l < 0.4) return; const n = Math.max(1, Math.round(l / 2.4)); for (let i = 0; i <= n; i++) { const p = lerp3(a, b, i / n); K.lathe("tech", [p[0], 0, p[2]], UP, 6, [[p[1], 0.14, 0.8], [p[1] + h * 0.9, 0.09], [p[1] + h, 0.13], [p[1] + h + 0.08, 0.05]], sh(C.tech, 1.1), { cap: true }); if (i % 2 === 0) K.kugel("glow", [p[0], p[1] + h + 0.12, p[2]], 0.09, 0.09, 0.09, sh(C.glow, 0.4), 0); } [0.25, 0.52, 0.8].forEach((k) => K.beam("metal", add(a, [0, h * k, 0]), add(b, [0, h * k, 0]), 0.06, sh(C.metal, 0.75))); const m = lerp3(a, b, 0.5), w = Math.abs(b[0] - a[0]) / 2 + 0.03, z = Math.abs(b[2] - a[2]) / 2 + 0.03; K.lbox(m[0] - w, a[1], m[2] - z, m[0] + w, a[1] + h * 0.8, m[2] + z, sh(C.metal, 0.5), { nah: true }); };
  T.busch = (x, y, z, r, R) => { const c = lerp3(C.plant, C.plant2, R()); if (K.hi) { for (let i = 0; i < 6; i++) { const a = i * 2.4 + R(), e = Math.sqrt(i / 6), d = r * 0.72 * e, q = r * (0.5 - e * 0.14) * (0.85 + R() * 0.35); K.laub([x + Math.cos(a) * d, y + q * 0.55 + r * (0.42 - e * 0.3) * (0.7 + R() * 0.5), z + Math.sin(a) * d], q * 1.05, q * 0.85, q, 52, clamp(r * 0.14, 0.05, 0.2), sh(c, 0.75 + R() * 0.3), R); } return; } for (let i = 0; i < (lo ? (K.neu ? 2 : 1) : 3); i++) { const a = R() * TAU, d = i ? r * 0.55 : 0, q = r * (i ? 0.55 : 0.85) * (0.85 + R() * 0.3); K.kugel("org", [x + Math.cos(a) * d, y + q * 0.6, z + Math.sin(a) * d], q, q * 0.8, q, sh(c, 0.6), 1, sh(c, 1.2)); } };
  T.baum = (x, y, z, h, R) => { const c = lerp3(C.plant, C.plant2, R()), l = (R() - 0.5) * h * 0.12, k = [x + l, y + h * 0.62, z + l * 0.6]; K.rohr("org", [[x, y, z], [x + l * 0.3, y + h * 0.3, z], k], h * 0.035, 6, C.bark); if (K.hi) { for (let i = 0; i < 5; i++) { const a = i * 1.26 + R() * 0.7, d = h * (0.16 + R() * 0.08), b = [x + l * 0.7, y + h * (0.42 + i * 0.035), z + l * 0.3]; K.beam("org", b, [k[0] + Math.cos(a) * d, k[1] + h * 0.04, k[2] + Math.sin(a) * d], h * 0.02, C.bark); } for (let i = 0; i < 9; i++) { const a = i * 2.4, e = Math.sqrt((i + 0.3) / 9), d = h * 0.25 * e, q = h * (0.155 - e * 0.04) * (0.85 + R() * 0.35); K.laub([k[0] + Math.cos(a) * d, k[1] + h * (0.19 - e * e * 0.15) + (R() - 0.5) * h * 0.05, k[2] + Math.sin(a) * d], q * 1.1, q * 0.7, q * 1.05, 66, clamp(h * 0.026, 0.07, 0.3), sh(c, 0.75 + R() * 0.3), R); } K.lcyl(x, y, y + h * 0.5, z, h * 0.04, h * 0.03, C.bark, { nah: h < 5 }); K.lcyl(k[0], y + h * 0.45, y + h * 0.95, k[2], h * 0.32, h * 0.14, sh(c, 0.95), { nah: h < 5 }); return; } for (let i = 0; i < (lo ? (K.neu ? 3 : 2) : 5); i++) { const a = i * 1.9 + R(), q = h * (0.2 + R() * 0.08), d = i ? h * 0.17 : 0; K.kugel("org", [k[0] + Math.cos(a) * d, k[1] + (i ? R() * 0.12 : 0.18) * h, k[2] + Math.sin(a) * d], q, q * 0.62, q, sh(c, 0.55), 1, sh(c, 1.25)); } K.lcyl(x, y, y + h * 0.5, z, h * 0.04, h * 0.03, C.bark, { nah: h < 5 }); K.lcyl(k[0], y + h * 0.45, y + h * 0.95, k[2], h * 0.32, h * 0.14, sh(c, 0.95), { nah: h < 5 }); };
  /* fremde Sukkulente: dicke Blätter aus einem Punkt */
  T.stachel = (x, y, z, r, R) => { const n = lo ? 5 : K.hi ? 20 : 9, c = lerp3(C.plant, C.plant2, R()); for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.4, t = 0.5 + R() * 0.7, d = [Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)], l = r * (0.8 + R() * 0.5); K.lathe("org", [x, y, z], norm(d), 5, [[0, r * 0.1, 0.6], [l * 0.5, r * 0.15, 0.9], [l, 0.005, 1.3]], c); } };
  T.pflanze = (x, y, z, s, R) => { const k = R(); if (k < 0.42) T.busch(x, y, z, 0.7 * s, R); else if (k < 0.75) T.stachel(x, y, z, 1.0 * s, R); else T.baum(x, y, z, 3.6 * s, R); };
  T.kuebel = (x, y, z, b, R) => { K.hull("hull", { x0: x - b / 2, x1: x + b / 2, z0: z - b / 2, z1: z + b / 2 }, [[y, 0.08], [y + 0.5, 0], [y + 0.62, 0], [y + 0.62, 0.14], [y + 0.5, 0.16, 0.5]], sh(C.hull, 0.86), { cut: b * 0.24, lod: false, deckC: sh(C.bark, 0.6), dirt: false }); K.lbox(x - b / 2, y, z - b / 2, x + b / 2, y + 0.6, z + b / 2, sh(C.hull, 0.75), { nah: true }); T.pflanze(x, y + 0.5, z, b * 0.55, R); };
  T.bank = (x, y, z, l, quer) => { const a = quer ? 0.32 : l / 2, b = quer ? l / 2 : 0.32; K.hull("hull", { x0: x - a, x1: x + a, z0: z - b, z1: z + b }, [[y, 0.1], [y + 0.34, 0.06], [y + 0.36, 0], [y + 0.46, 0]], sh(C.hull, 0.9), { cut: 0.12, lod: false, dirt: false }); };
  T.kiste = (x, y, z, s, R) => { const c = sh([C.hull2, C.acc, C.tech, C.hull][Math.floor(R() * 4)], 0.7 + R() * 0.3); K.hull("hull", { x0: x - s * 0.7, x1: x + s * 0.7, z0: z - s * 0.5, z1: z + s * 0.5 }, [[y, 0.04], [y + 0.08, 0], [y + s * 0.8, 0], [y + s * 0.88, 0.06]], c, { cut: s * 0.12, lod: false, dirt: false }); K.lbox(x - s * 0.7, y, z - s * 0.5, x + s * 0.7, y + s * 0.85, z + s * 0.5, sh(c, 0.76), { nah: true }); };
  /* Statue: Wächterfigur mit Stab, Ringskulptur oder Obelisk */
  T.statue = (x, y, z, h, art, col) => {
    const c = col || sh(C.hull, 0.92), n = lo ? 10 : 18;
    if (art === "figur") {   /* Wächter aus kantigen Blöcken */
      const Bk = (cx, cz, w, d, P, cc) => K.hull("hull", { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 }, P.map((e) => [y + h * e[0], h * e[1], e[2]]), cc || c, { cut: Math.min(w, d) * 0.26, dirt: false, lod: false });
      Bk(x, z, h * 0.3, h * 0.22, [[0, 0, 0.85], [0.05, 0, 0.9], [0.08, 0.035], [0.44, 0.07]]); Bk(x, z, h * 0.19, h * 0.13, [[0.44, 0.02, 0.5], [0.47, 0.02, 0.5]], sh(C.tech, 0.8)); Bk(x, z, h * 0.3, h * 0.17, [[0.47, 0.07, 0.9], [0.62, 0.01], [0.73, 0], [0.78, 0.05, 1.06]], sh(c, 1.02));
      Bk(x, z, h * 0.09, h * 0.08, [[0.78, 0, 0.5], [0.81, 0, 0.5]], sh(C.tech, 0.8)); Bk(x, z + h * 0.005, h * 0.125, h * 0.14, [[0.81, 0.02, 0.9], [0.83, 0], [0.92, 0], [0.97, 0.04, 1.08]], sh(c, 1.05)); Bk(x, z - h * 0.02, h * 0.03, h * 0.12, [[0.95, 0], [1.0, 0], [1.02, 0.008]], sh(C.hull2, 0.95)); K.fq("glow", face([x - h * 0.045, y + h * 0.865, z + h * 0.075], [1, 0, 0], UP, h * 0.09, h * 0.02), 0, h * 0.09, 0, h * 0.018, 0.003, sh(C.glow, 0.35));
      [-1, 1].forEach((s) => { const ax = x + s * h * 0.18; Bk(ax, z, h * 0.09, h * 0.13, [[0.66, 0.012, 0.85], [0.68, 0], [0.75, 0], [0.79, 0.035, 1.06]], sh(C.hull2, 1)); K.beam("hull", [ax, y + h * 0.67, z], [ax, y + h * 0.53, z + h * 0.03], h * 0.055, sh(c, 0.95)); K.beam("hull", [ax, y + h * 0.54, z + h * 0.02], [s > 0 ? ax : x - h * 0.05, y + h * 0.56, z + h * 0.15], h * 0.05, sh(c, 0.92)); });
      const sx = x + h * 0.18, sz = z + h * 0.165; K.beam("metal", [sx, y, sz], [sx, y + h * 0.94, sz], h * 0.02, sh(C.metal, 0.8)); K.lathe("glow", [sx, y, sz], UP, 6, [[h * 0.94, h * 0.01], [h * 0.97, h * 0.028], [h * 1.0, h * 0.028], [h * 1.03, 0.004]], sh(C.glow, 0.4), { kant: true });
      K.lbox(x - h * 0.13, y, z - h * 0.09, x + h * 0.13, y + h * 0.46, z + h * 0.09, sh(c, 0.76)); K.lbox(x - h * 0.22, y + h * 0.47, z - h * 0.08, x + h * 0.22, y + h * 0.78, z + h * 0.08, sh(c, 0.76)); K.lbox(x - h * 0.06, y + h * 0.78, z - h * 0.07, x + h * 0.06, y + h, z + h * 0.07, sh(c, 0.8));
    } else if (art === "ring") {
      const m = [x, y + h * 0.56, z], tor = (ax, r, t, cc, mat) => { const u = norm(cross(ax, Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : UP)), w = cross(ax, u), N = 8; for (let i = 0; i < N; i++) { const p = (k) => { const a = (k + 0.5) / N * TAU; return add(m, add(mul(u, Math.cos(a) * r), mul(w, Math.sin(a) * r))); }; K.beam(mat || "hull", p(i), p(i + 1), t, cc, t * 1.7); } };
      K.lathe("hull", [x, y, z], UP, 8, [[0, h * 0.16, 0.75], [h * 0.05, h * 0.15, 0.8], [h * 0.16, h * 0.05]], c, { cap: true }); tor(norm([0.25, 0.1, 1]), h * 0.42, h * 0.045, c); tor(norm([1, 0.5, 0.2]), h * 0.32, h * 0.035, sh(C.metal, 0.9), "metal"); tor(norm([-0.4, 1, 0.3]), h * 0.23, h * 0.03, sh(C.hull2, 0.95)); K.lathe("glow", m, UP, 8, [[-h * 0.1, 0.01], [-h * 0.05, h * 0.075], [h * 0.05, h * 0.075], [h * 0.1, 0.01]], sh(C.glow, 0.35), { kant: true }); K.lcyl(x, y, y + h * 0.2, z, h * 0.15, h * 0.06, sh(c, 0.76)); K.lcyl(x, y + h * 0.2, y + h * 0.9, z, h * 0.3, h * 0.3, sh(c, 0.8));
    } else {
      const b = h * 0.09, H = K.hull("hull", { x0: x - b, x1: x + b, z0: z - b, z1: z + b }, [[y, -b * 0.5, 0.8], [y + h * 0.06, -b * 0.5, 0.85], [y + h * 0.08, 0], [y + h * 0.86, b * 0.42], [y + h, b * 0.93, 1.05]], c, { cut: b * 0.3, dirt: false }); H.F.forEach((F, s) => { K.fq("glow", F, F.w * 0.42, F.w * 0.58, F.h * 0.12, F.h * 0.72, 0.02, sh(C.glow, 0.35)); for (let i = 0; i < 4; i++) T.zeichen(F, F.w * 0.18, F.h * (0.74 + i * 0.05), F.h * 0.035, s * 9 + i, "tech", C.mark, 0.02); });
    }
  };
  /* Brunnen: Becken, Schalen, Wasserstrahlen. h = Höhe der Fontäne */
  T.brunnen = (x, y, z, r, h) => {
    const n = 8, c = sh(C.hull, 0.95), s = Math.min(r * 0.42, h * 0.3);
    K.drum("hull", x, z, n, [[y, r * 1.12, 0.85], [y + 0.25, r * 1.12, 0.9], [y + 0.25 + r * 0.1, r * 1.02], [y + 0.7, r * 1.02, 1.05], [y + 0.7, r * 0.9, 1.02], [y + 0.25, r * 0.89, 0.55]], c, { capC: sh(C.glass, 1.2), dirt: false, nur: true, kant: true }); K.lathe("wat", [x, 0, z], UP, n, [[y + 0.5, r * 0.895], [y + 0.5, 0.001]], C.water, { kant: true });
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, d = [Math.sin(a), Math.cos(a)]; K.fq("glow", K.df(x, z, r * 0.905, a, y + 0.52, r * 0.4, 0.2), r * 0.04, r * 0.36, 0, 0.1, 0.03, sh(C.glow, 0.35)); if (k % 2 === 0 || !lo) { const P = []; for (let i = 0; i <= 7; i++) { const t = i / 7, q = r * 0.8 - t * (r * 0.8 - s * 0.7); P.push([x + d[0] * q, y + 0.5 + Math.sin(t * Math.PI * 0.94) * h * 0.3, z + d[1] * q]); } K.rohr("wat", P, Math.max(0.05, r * 0.014), 5, C.water); } }
    K.lathe("hull", [x, 0, z], UP, n, [[y + 0.3, s * 0.42, 0.7], [y + h * 0.22, s * 0.2, 0.85], [y + h * 0.26, s * 0.75, 0.9], [y + h * 0.32, s, 1.05], [y + h * 0.32, s * 0.92], [y + h * 0.28, s * 0.86, 0.5], [y + h * 0.28, s * 0.2, 0.5], [y + h * 0.44, s * 0.13, 0.85], [y + h * 0.47, s * 0.42, 0.9], [y + h * 0.52, s * 0.55, 1.05], [y + h * 0.52, s * 0.48], [y + h * 0.49, s * 0.45, 0.5], [y + h * 0.49, 0.01, 0.5]], c, { kant: true });
    K.lathe("wat", [x, 0, z], UP, n, [[y + h * 0.31, s * 0.9], [y + h * 0.31, s * 0.14]], C.water, { kant: true }); for (let k = 0; k < (lo ? 5 : 10); k++) { const a = (k + 0.5) / (lo ? 5 : 10) * TAU, d = [Math.sin(a), Math.cos(a)], P = [[0.93, 0.312], [1.06, 0.3], [1.16, 0.2], [1.2, 0.0]].map((e) => [x + d[0] * s * e[0], Math.max(y + 0.45, y + h * e[1]), z + d[1] * s * e[0]]); K.rohr("wat", P, Math.max(0.05, s * 0.05), 5, C.water); } K.lathe("wat", [x, 0, z], UP, 8, [[y + h * 0.5, s * 0.1], [y + h * 0.85, s * 0.06], [y + h * 0.97, s * 0.13], [y + h, 0.01]], sh(C.water, 1.2));
    K.lcyl(x, y, y + h * 0.3, z, s * 0.5, s, sh(c, 0.76)); K.lcyl(x, y + h * 0.3, y + h * 0.95, z, s * 0.5, s * 0.08, sh(C.water, 1.0));
  };
  /* Pylon: kantiger Pfeiler mit 45°-Fuß, Leuchtschlitz und Kappe */
  T.saeule = (x, y, z, h, r) => { const q = { x0: x - r, x1: x + r, z0: z - r, z1: z + r }, B = K.hull("hull", q, [[y, -r * 0.7, 0.85], [y + h * 0.05, -r * 0.7, 0.9], [y + h * 0.05 + r * 0.7, 0], [y + h * 0.84, 0]], C.hull, { cut: r * 0.5, dirt: false, lod: false }); K.hull("tech", q, [[y + h * 0.84, r * 0.25], [y + h * 0.88, r * 0.25]], DK, { cut: r * 0.4, dirt: false, lod: false }); K.hull("hull", q, [[y + h * 0.88, 0, 0.8], [y + h * 0.88 + r * 0.5, -r * 0.5, 0.95], [y + h - r * 0.7, -r * 0.5], [y + h, r * 0.2, 1.06]], sh(C.hull2, 1.02), { cut: r * 0.6, dirt: false, lod: false }); B.F.forEach((F) => K.fq("glow", F, F.w * 0.36, F.w * 0.64, F.h * 0.2, F.h * 0.9, 0.02, sh(C.glow, 0.3))); K.lbox(x - r, y, z - r, x + r, y + h * 0.88, z + r, sh(C.hull, 0.76)); K.lbox(x - r * 1.5, y + h * 0.88, z - r * 1.5, x + r * 1.5, y + h, z + r * 1.5, sh(C.hull2, 0.78)); };
  T.lkasten = (x0, y0, z0, x1, y1, z1, c) => K.lbox(x0, y0, z0, x1, y1, z1, sh(c, 0.76));
  T.acht = acht; T.strip = strip; T.DK = DK;
  return T;
}
