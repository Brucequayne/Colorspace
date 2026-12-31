// ===== scifi/neoceo/stil.js · Style 5 „Neo-CEO“ für den Baukasten (seit v0.36) =====
// Vorlage: weiße Konzernzentrale mit orangen Lichtlinien. Ein Baukörper besteht aus Decks (S.block): breite weiße Brüstungsbänder mit schräger Untersicht und
// gebrochenen, weich gerundeten Ecken, dazwischen tief zurückgesetztes dunkles Glas, das ohne Unterbrechung um die Ecken läuft.
// Dazu wenige große Gesten: Bügel über den ganzen Körper, schräge Beine am Boden, Glaserker. Farbe nur als Linie oder kleine Fläche, nie als Muster.
import { add, sub, mul, lerp3, norm, cross, len, sh, face, teil, clamp, hash, rng, TAU, UP } from "ac/scifi/kit.js";
import { rumpf, rect, inn, mass, mix } from "ac/scifi/bau.js";
import { stil as basis } from "ac/scifi/retro80/stil.js";

const hf = (a, b, c) => (hash(hash(a | 0, b | 0), c | 0) >>> 0) / 4294967296, W2 = Math.SQRT1_2;
const NK = [[W2, W2], [1, 0], [W2, -W2], [0, -1], [-W2, -W2], [-1, 0], [-W2, W2], [0, 1]], HAUPT = [7, 1, 3, 5];   /* acht Kanten des Grundrisses; HAUPT = vorne, rechts, hinten, links */
const vier = (i) => (Array.isArray(i) ? i : [i, i, i, i]), plus = (a, e) => { const A = vier(a), E = vier(e); return A.map((v, s) => v + E[s]); };

/* Grundriss mit gebrochenen Ecken auf Einzug i. Der Eckschnitt schrumpft mit, damit alle acht Kanten gleich weit zurückspringen */
export function achteck(r, i, cut) {
  const I = vier(i), x0 = r.x0 + I[3], x1 = r.x1 - I[1], z0 = r.z0 + I[2], z1 = r.z1 - I[0], c = clamp(cut - 0.586 * (I[0] + I[1] + I[2] + I[3]) / 4, 0.02, Math.max(0.03, Math.min(x1 - x0, z1 - z0) * 0.46));
  return [[x1 - c, z1], [x1, z1 - c], [x1, z0 + c], [x1 - c, z0], [x0 + c, z0], [x0, z0 + c], [x0, z1 - c], [x0 + c, z1]];
}

export function stil(K, T) {
  const C = K.C, S = basis(K, T), alt = Object.assign({}, S), lo = K.lo, hi = K.hi, grob = K.grob, W = K.weit, B = T.B, NR = lo ? 0 : grob ? 1 : hi ? 4 : 2, DU = sh(C.tech, 0.5);
  Object.assign(S, { seg: 3, zweit: C.hull2, kante: 0.12, rundecken: 0, plattform: "acht", rundfenster: "band", arten: ["band", "band", "gross", "schlitz", "lamellen"], tuerH: 0.78 });
  S.rand = (w) => (w > 5 ? 0.6 : 0.25); S.ecke = (mn, ec) => clamp(mn * (0.03 + ec * 0.3), 0.05, 7); S.fensterart = () => "band"; S.fugeAlle = (nf) => (nf < 16 ? 99 : Math.ceil(nf / Math.round(nf / 13))); S.fugeH = (mn, fh) => clamp(fh * 0.2, 0.3, 1.2);
  S.dachauto = (t, z) => (z < 0.6 ? "flach" : "stufen"); S.rundauto = (t, z) => (z < 0.7 ? "flach" : "teller");
  const egT = (r) => { const m = mass(r), mn = Math.min(m.w, m.d); return mn < 5 ? 0.25 : clamp(mn * 0.085, 0.6, 3.4); }, glasT = (mn) => clamp(mn * 0.07, 0.35, 1.9);

  /* ---------- Schale ---------- prof = [[y, Einzug (Zahl oder vier Seiten), Helligkeit, Stoff?, Farbe?], …]; Stoff und Farbe gelten für das Stück bis zum nächsten Punkt */
  const ringe = (r, i, cut) => {
    const V = achteck(r, i, cut), P = [], rt = Math.min(1.3, cut * 0.3);
    for (let k = 0; k < 8; k++) {
      const v = V[k], a = V[(k + 7) % 8], b = V[(k + 1) % 8], la = Math.hypot(v[0] - a[0], v[1] - a[1]) || 1, lb = Math.hypot(b[0] - v[0], b[1] - v[1]) || 1, t = Math.min(rt, la * 0.42, lb * 0.42), A = [v[0] + (a[0] - v[0]) / la * t, v[1] + (a[1] - v[1]) / la * t], E = [v[0] + (b[0] - v[0]) / lb * t, v[1] + (b[1] - v[1]) / lb * t], n0 = NK[(k + 7) % 8], n1 = NK[k];
      if (!NR) { P.push({ x: v[0], z: v[1], n: n0 }, { x: v[0], z: v[1], n: n1 }); continue; }
      for (let j = 0; j <= NR; j++) { const q = j / NR, u = 1 - q, nx = n0[0] * u + n1[0] * q, nz = n0[1] * u + n1[1] * q, l = Math.hypot(nx, nz); P.push({ x: A[0] * u * u + 2 * v[0] * u * q + E[0] * q * q, z: A[1] * u * u + 2 * v[1] * u * q + E[1] * q * q, n: [nx / l, nz / l] }); }
    } return P;
  };
  const schale = (m0, r, prof, col, e) => {
    e = e || {}; const cut = e.cut, R = prof.map((q) => ringe(r, q[1], cut)), n = R[0].length;
    for (let k = 0; k + 1 < prof.length; k++) {
      const A = R[k], D = R[k + 1], ya = prof[k][0], yb = prof[k + 1][0], ia = vier(prof[k][1]), ib = vier(prof[k + 1][1]), di = (ib[0] + ib[1] + ib[2] + ib[3] - ia[0] - ia[1] - ia[2] - ia[3]) / 4, dy = yb - ya, l = Math.hypot(di, dy); if (l < 1e-4) continue; const m = prof[k][3] || m0, c0 = prof[k][4] || col, ca = prof[k][4] ? c0 : sh(c0, prof[k][2] || 1), cb = prof[k][4] ? c0 : sh(c0, prof[k + 1][2] || 1);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = [A[i].x, ya, A[i].z], b = [A[j].x, ya, A[j].z], c = [D[j].x, yb, D[j].z], d = [D[i].x, yb, D[i].z]; if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 1e-4 && Math.hypot(c[0] - d[0], c[2] - d[2]) < 1e-4) continue; const N = (q) => norm([q.n[0] * dy / l, di / l, q.n[1] * dy / l]), na = N(A[i]), nb = N(A[j]); K.tri(m, a, b, c, ca, ca, cb, na, nb, nb); K.tri(m, a, c, d, ca, cb, cb, na, nb, na); }
    }
    const o = prof.length - 1; if (e.oben) K.poly(e.obenM || "hull", R[o].map((q) => [q.x, prof[o][0], q.z]), e.obenC || C.roof); if (e.unten) K.poly("hull", R[0].map((q) => [q.x, prof[0][0], q.z]).reverse(), sh(col, 0.62));
  };
  /* ebene Fläche der Kante k zwischen q0 und q1 = [y, Einzug] */
  const seite = (r, cut, q0, q1, k) => { const A = achteck(r, q0[1], cut), D = achteck(r, q1[1], cut), a = A[k], b = A[(k + 1) % 8], c = D[k], d = D[(k + 1) % 8], w0 = Math.hypot(b[0] - a[0], b[1] - a[1]), w1 = Math.hypot(d[0] - c[0], d[1] - c[1]), w = Math.max(0.02, Math.min(w0, w1)), U = [NK[k][1], 0, -NK[k][0]], ma = [(a[0] + b[0]) / 2, q0[0], (a[1] + b[1]) / 2], mb = [(c[0] + d[0]) / 2, q1[0], (c[1] + d[1]) / 2], V = sub(mb, ma), s = V[0] * U[0] + V[2] * U[2], Vv = [V[0] - U[0] * s, V[1], V[2] - U[2] * s], F = face(add(ma, mul(U, -w / 2)), U, norm(Vv), w, len(Vv)); F.s = HAUPT.indexOf(k); return F; };
  /* konvexe Tafel auf einer Fläche: pts gegen den Uhrzeigersinn, vorne um b gebrochen */
  const tafel = (m, F, pts, w0, w1, b, col) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length, I = pts.map((p) => { const dx = p[0] - cx, dy = p[1] - cy; return [p[0] - Math.sign(dx) * Math.min(b, Math.abs(dx)), p[1] - Math.sign(dy) * Math.min(b, Math.abs(dy))]; }), n = pts.length; K.poly(m, I.map((p) => F.P(p[0], p[1], w1)), col); for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = pts[i], d = pts[j]; K.quad(m, F.P(a[0], a[1], w0), F.P(d[0], d[1], w0), F.P(d[0], d[1], w1 - b), F.P(a[0], a[1], w1 - b), sh(col, 0.94)); if (b > 0.005) K.quad(m, F.P(a[0], a[1], w1 - b), F.P(d[0], d[1], w1 - b), F.P(I[j][0], I[j][1], w1), F.P(I[i][0], I[i][1], w1), sh(col, 1.03)); } };
  const eckig = (u0, u1, v0, v1, c) => { c = Math.min(c, (u1 - u0) * 0.45, (v1 - v0) * 0.45); return [[u0 + c, v0], [u1 - c, v0], [u1, v0 + c], [u1, v1 - c], [u1 - c, v1], [u0 + c, v1], [u0, v1 - c], [u0, v0 + c]]; };
  /* eingelassene Lichtlinie mit schrägen Enden */
  const licht = (F, u0, u1, v, h, w) => { if (u1 - u0 < h * 3) return; const p = (e, s) => [[u0 - e, v - h / 2 - e], [u1 - h * s - e * 0.2, v - h / 2 - e], [u1 + e, v + h / 2 + e], [u0 + h * s + e * 0.2, v + h / 2 + e]]; w = (w || 0) + 0.02 + K.eps * 1.5; const A = p(0, 1).map((q) => F.P(q[0], q[1], w)), D = p(0, 1).map((q) => F.P(q[0], q[1], w - 0.03 - K.eps * 1.5)); K.poly("glow", A, sh(C.glow, 0.9)); if (hi) for (let i = 0; i < 4; i++) K.quad("tech", D[i], D[(i + 1) % 4], A[(i + 1) % 4], A[i], DU); };

  /* ---------- Glasfront ---------- Fläche F, Felder von u0 bis u1. art steuert die Teilung davor */
  const glas = (F, u0, u1, R, li, o) => {
    o = o || {}; const h = F.h, b = u1 - u0; if (b < 0.25 || h < 0.15) return; const sp = (o.feld || (lo ? 5 : grob ? 3.6 : hi ? 1.35 : 1.9)) * (lo ? 1 : W), n = Math.max(1, Math.round(b / sp)), a = b / n, w = 0.012 + K.eps * 0.4;
    for (let i = 0; i < n; i++) {
      const x = u0 + i * a, z = R(), g = (0.7 + z * 0.55) * (o.hell || 1); if (!o.nurLicht) K.quad("glass", F.P(x, 0, w), F.P(x + a, 0, w), F.P(x + a, h, w), F.P(x, h, w), sh(C.glass, g * 2.3), sh(C.glass, g * 0.8));
      if (R() < li * 0.62) {   /* bewohnt: dunkler Raum mit warmem Schimmer nach oben, darin die Deckenleuchten */
        const k = R(), v0 = h * 0.03, v1 = h * 0.95, e = w + K.eps * 0.6; K.quad("glass", F.P(x + 0.03, v0, e), F.P(x + a - 0.03, v0, e), F.P(x + a - 0.03, v1, e), F.P(x + 0.03, v1, e), lerp3(C.glass, C.warm, 0.05 + k * 0.03), lerp3(C.glass, C.warm, 0.15 + k * 0.15)); const b = Math.min(0.1 * W, h * 0.05); (lo ? [0.5] : [0.3, 0.72]).forEach((q) => K.fq("warm", F, x + a * (q - 0.15), x + a * (q + 0.15), h * 0.86, h * 0.86 + b, w + K.eps * 1.4, sh(C.warm, 0.7)));
        if (hi && h > 1.6) { const q = x + a * (0.15 + k * 0.4); K.fq("tech", F, q, q + a * 0.34, v0, h * 0.27, w + K.eps * 1.4, [0.03, 0.028, 0.026]); if (k < 0.4) K.fq("tech", F, q + a * 0.1, q + a * 0.18, h * 0.27, h * 0.5, w + K.eps * 1.4, [0.03, 0.028, 0.026]); }
      }
      if (i && !lo) K.leiste("tech", F, x - 0.035, x + 0.035, 0, h, w, w + 0.09, sh(C.tech, 1.1));
    }
    if (hi && h > 2.2) K.leiste("tech", F, u0, u1, h * 0.3, h * 0.3 + 0.05, w, w + 0.07, sh(C.tech, 1.1));
  };
  const lamellen = (F, u0, u1, t) => { const n = Math.max(2, Math.round(F.h / ((lo ? 1.2 : grob ? 0.9 : hi ? 0.36 : 0.55) * W))), a = F.h / n; for (let i = 0; i < n; i++) K.leiste("hull", F, u0, u1, (i + 0.32) * a, (i + 0.32) * a + clamp(a * 0.26, 0.06, 0.3), t * 0.3, t * 0.86, sh(C.hull, 0.96)); };
  const finnen = (F, u0, u1, sp, t, col) => { const n = Math.max(1, Math.round((u1 - u0) / sp)), a = (u1 - u0) / n, b = clamp(sp * 0.09, 0.09, 0.42); for (let i = 0; i <= n; i++) { const u = clamp(u0 + i * a, u0 + b / 2, u1 - b / 2); K.leiste("hull", F, u - b / 2, u + b / 2, 0, F.h, 0.02, t, col || sh(C.hull, 0.97)); } };
  const gitter = (F, u0, u1, t) => { const g = (lo ? 3.4 : grob ? 2.6 : 1.7) * W, n = Math.max(1, Math.round((u1 - u0) / g)), m = Math.max(1, Math.round(F.h / g)), b = 0.16; for (let i = 0; i <= n; i++) { const u = clamp(mix(u0, u1, i / n), u0 + b / 2, u1 - b / 2); K.leiste("hull", F, u - b / 2, u + b / 2, 0, F.h, 0.02, t * 0.8, sh(C.hull, 0.95)); } for (let j = 1; j < m; j++) K.leiste("hull", F, u0, u1, F.h * j / m - b / 2, F.h * j / m + b / 2, 0.02, t * 0.76, sh(C.hull, 0.95)); };

  /* ---------- Körper ohne eigene Decks (Aufbauten, Plattformen, Erdgeschosskern) ---------- */
  /* gebrochene Ecken eines zurückgesetzten Erdgeschosses: Glas und Lichtband laufen um die Ecke */
  const eckglas = (r, t, cut, y0, y1) => { const Q = K.r(91); [0, 2, 4, 6].forEach((k) => { const F = seite(r, cut, [y0, t], [y1, t], k); if (F.w < 0.4 || F.h < 1) return; glas(teil(F, 0, F.w, F.h * 0.04, F.h * 0.9), 0.02, F.w - 0.02, Q, K.lit * 0.6, { hell: 1.7 }); const b = clamp(F.h * 0.03, 0.06, 0.24); K.fq("glow", F, 0, F.w, F.h * 0.95 - b / 2, F.h * 0.95 + b / 2, 0.05, sh(C.glow, 0.9)); }); };
  S.rumpf = (r, y0, y1, o) => {
    const m = mass(r), mn = Math.min(m.w, m.d); if (!o.erd || mn < 5) return rumpf(K, r, y0, y1, Object.assign({ seg: o.rund ? 6 : 3 }, o, { dirt: false }));
    const t = egT(r), b = rumpf(K, inn(r, t), y0, y1, Object.assign({}, o, { seg: 1, k: 0, cut: Math.max(0.05, o.cut - 0.586 * t), col: sh(C.tech, 0.8), lod: false, m: "tech", dirt: false })); rumpf(K, r, y0, y1, Object.assign({}, o, { seg: 1, k: 0, nurLod: true, eck: true, hin: t + 0.8 })); eckglas(r, t, o.cut, y0, y1); b.t = t; return b;
  };
  S.fuge = (r, a, b, o) => { const m = mass(r), e = glasT(Math.min(m.w, m.d)) * 0.7; schale("tech", r, [[a - 0.05, e], [b + 0.06, e]], DU, { cut: o.cut }); };
  S.fuss = (r, o) => { const h = clamp(o.h * 0.4, 0.12, 0.3); schale("hull", r, [[0, -h * 2.2, 0.82], [h - 0.03, -h * 2.2, 0.88], [h, -h * 2.2 + 0.05, 0.94]], sh(C.hull2, 0.94), { cut: Math.max(0.1, o.cut), oben: true, obenC: sh(C.hull2, 0.9) }); };

  /* ---------- ein Deck ---------- von yb bis yt; e = Einzug der Vorderkante, ta/tb = Einzug des Glases darunter und darüber */
  const deck = (r, I, yb, yt, e, ta, tb, o) => {
    const h = yt - yb, E = vier(e), em = (E[0] + E[1] + E[2] + E[3]) / 4, s = clamp(Math.min(h * 0.44, (ta - em) * 0.75), 0.02, 2.4), b = Math.min(0.1, h * 0.14), l = Math.min(h * 0.1, 0.24), P = (y, a, k, m, c) => [y, plus(I(clamp(y, o.y0, o.y1)), a), k, m, c], q = (f) => E.map((v) => mix(ta, v, f)), L = [P(yb, ta + 0.06, 0.6)];
    if (o.glow && !lo) L.push(P(yb + s * 0.2, q(0.2), 0.66, "glow", sh(C.glow, 0.85)), P(yb + s * 0.52, q(0.52), 0.72)); else if (!lo) L.push(P(yb + s * 0.5, q(0.5), 0.7));
    L.push(P(yb + s, E, 0.9), P(Math.max(yb + s + 0.02, yt - b), E.map((v) => v + l), 1), P(yt, E.map((v) => v + l + b), 1.05));
    const par = o.rand || (tb == null ? 0 : Math.min(0.42, h * 0.3)); if (par && !(lo && grob)) { L.push(P(yt, E.map((v) => v + l + b + 0.24), 1.03), P(yt - par, E.map((v) => v + l + b + 0.26), 0.8)); } if (!o.oben) L.push(P(yt - par, (tb == null ? em + l + b + 0.3 : tb) + 0.1, 0.8));
    schale("hull", r, L, o.col, { cut: o.cut, oben: o.oben, obenC: C.roof, unten: o.unten }); return { F: (k) => seite(r, o.cut, [yb + s, plus(I(clamp(yb + s, o.y0, o.y1)), E)], [Math.max(yb + s + 0.03, yt - b), plus(I(clamp(yt - b, o.y0, o.y1)), E.map((v) => v + l))], k), y: yt - par, kante: E.map((v) => v + l + b + 0.12), yt: yt };
  };
  /* Geländer auf einem Deck: dünne Pfosten, Handlauf, zwei Drähte */
  const reling = (r, i, cut, y, h) => { const V = achteck(r, i, cut).map((p) => [p[0], y, p[1]]); V.push(V[0]); T.gelaender(V, h || 0.9); };

  /* ---------- Baukörper aus Decks ---------- */
  S.block = (c, r, y0, y1, o, q) => {
    const m = mass(r), mn = Math.min(m.w, m.d), H = y1 - y0, V = c.V, id = hash(c.t.s, 700), col = o.col, cut = o.cut; if (mn < 1.7 || H < 1.1) return S.rumpf(r, y0, y1, o);
    const t = glasT(mn), eg = egT(r), N = rumpf(K, r, y0, y1, Object.assign({}, o, { seg: 1, nurLod: true, eck: true, hin: (q.nur ? eg : t * 1.6) + 0.8 })), I = N.I, fa = V("fa"), fd = V("fd"), fg = V("fg"), ge = V("ge"), ri = V("ri"), pa = V("pa"), er = V("er"), ba = V("ba"), te = V("te"), li = c.li, steil = Math.max(...N.hk) > 0.6 ? y1 - Math.max(...N.hk) : 1e9, rand = q.top && o.rand ? o.rand : 0, D = { y0: y0, y1: y1, cut: cut, col: col }, frei = (F, a, b) => c.frei(F, a, b, F.h * 0.2, F.h * 0.8), linien = (a, b) => [a].concat(N.Y.filter((y) => y > a + 0.03 && y < b - 0.03), [b]);
    const wand = (a, b, e, k, oben) => { const L = linien(a, b).map((y) => [y, plus(I(y), e), k]); if (oben && rand) L.push([y1, plus(I(y1), vier(e).map((v) => v + 0.26)), 1.03], [y1 - rand, plus(I(y1), vier(e).map((v) => v + 0.28)), 0.8]); schale("hull", r, L, col, { cut: cut, oben: oben, obenC: rand ? C.roof : sh(col, 1.02), unten: false }); };
    let y = y0, nf = q.nf, fh = q.fh, yb = q.ya, tu = t;   /* tu = Glaseinzug unter dem nächsten Deck */
    /* Hallen und Flachbauten: das Erdgeschoss nimmt den unteren Teil ein, darüber liegt ein schweres Deck */
    if (q.nur) { const yT = y0 + (H < 6 ? clamp(H * 0.72, Math.min(2.5, H * 0.8), H - 0.55) : H * 0.6), k = K.hull("tech", inn(r, eg), [[y0, 0], [yT + 0.1, 0]], sh(C.tech, 0.8), { cut: Math.max(0.05, cut - 0.586 * eg), lod: false, dirt: false }); N.G = k.G; eckglas(r, eg, cut, y0, yT); N.egH = yT - y0; y = yb = yT; nf = H < 7 ? 1 : Math.max(1, Math.round((y1 - yT) / clamp(H * 0.2, 2.8, 5))); fh = (y1 - yT) / nf; tu = eg; }
    const unten = q.unten && (c.X.boden || c.X.auf || c.X.y > 0.4), nd = nf * (q.nur ? 1 : 1);
    /* Sockeldeck: untere Kante des schwebenden Körpers */
    if (q.nur || (q.unten && nf > 0 && !(mn < 5 && fa === "zu"))) {
      const h = q.nur && nf === 1 ? y1 - y : clamp(fh * 0.34, 0.45, 1.7), top = q.nur && nf === 1, d = deck(r, I, y, y + h, 0, c.X.boden ? eg : t, top ? null : t, Object.assign({ glow: true, oben: top, rand: top ? rand : 0, unten: !c.X.boden }, D)); if (top) { zier(d, 0); if (H > 3) beine(y); aufsatz(); return N; } zier(d, 0); y += h; y = d.y; tu = t;
    }
    /* Zonen festlegen: für alle Seiten gleich, damit Decks und Glas um die Ecke laufen */
    const Z = []; for (let f = 0; f < nf; f++) {
      const g = q.f0 + f, z = hf(id, g, 1), z2 = hf(id, g, 2), z3 = hf(id, g, 3); let art = fa, n = 1; if (fa === "auto") art = nd < 4 ? (z3 < 0.86 ? "band" : "gross") : z3 < 0.5 ? "band" : z3 < 0.62 ? "gross" : z3 < 0.8 ? "hoch" : z3 < 0.9 ? "lamellen" : "schlitz"; else if (fa === "misch") art = ["band", "gross", "schlitz", "lamellen", "raster", "hoch"][Math.floor(z3 * 6)]; if (z > fd * 1.05 || (fa === "auto" && pa > 0.5 && z2 < (pa - 0.5) * 0.5)) art = "zu";
      if (art === "hoch") n = Math.min(nf - f, 2 + Math.floor(z2 * (nf > 14 ? 5 : 3))); else if (art === "zu" && mn < 5) n = Math.min(nf - f, 4); else if (art === "raster" && f + 1 < nf && z2 < 0.6) n = 2; if (nf - f - n === 0 && n > 2) n--; const a = Math.max(y, yb + f * fh), b = f + n >= nf ? y1 : yb + (f + n) * fh; if (b > steil) art = "zu"; Z.push({ a: a, b: b, art: art, g: g, n: n }); f += n - 1;
    }
    const vor = (g, oben) => (oben ? 0 : [0, 0.05, 0.3, 0.55, 0.1, 0.4][Math.floor(hf(id, g, 20) * 6)] * t), seiten = (g, e) => [0, 1, 2, 3].map((s) => Math.min(t * 0.72, e * (0.5 + hf(id, g, 30 + s) * 0.9)));
    Z.forEach((e, zi) => {
      const letzte = zi === Z.length - 1, oben = q.top && letzte, h = e.b - e.a, ev = seiten(e.g, vor(e.g, oben)), Q = rng(hash(id, e.g * 7 + 1)); e.a = y;
      if (e.art === "zu" || e.art === "klein") {   /* geschlossene Schale mit Schattenfuge */
        const f0 = Math.min(0.16, h * 0.08); schale("tech", r, [[e.a - 0.02, plus(I(e.a), 0.34)], [e.a + f0 + 0.02, plus(I(e.a + f0), 0.34)]], DU, { cut: cut }); const a1 = e.a + f0; wand(a1, e.b, oben ? 0 : 0.04, 1, oben); if (!oben) { const L = plus(I(e.b), 0.04); schale("hull", r, [[e.b, L, 1], [e.b, plus(L, t + 0.1), 0.9]], col, { cut: cut }); } y = e.b;
        if (e.b <= steil) HAUPT.forEach((k) => { const F = seite(r, cut, [a1, plus(I(a1), 0.04)], [Math.min(e.b, steil) - (oben ? rand : 0), plus(I(Math.min(e.b, steil) - 0.01), 0.04)], k); zuwand(F, e, Q); }); return;
      }
      const anteil = { band: mix(0.62, 0.3, fg), gross: mix(0.34, 0.14, fg), schlitz: mix(0.82, 0.58, fg), lamellen: 0.3, raster: 0.24, hoch: 0.3 }[e.art] || 0.42, hd = Math.max(clamp(h / e.n * anteil, 0.34, oben ? 3.2 : 2.6), oben ? rand + 0.3 : 0), g1 = e.b - hd, d = deck(r, I, g1, e.b, oben ? 0 : ev, t, letzte ? null : t, Object.assign({ glow: hf(id, e.g, 5) < 0.16 + ge * 0.5, oben: oben, rand: oben ? rand : 0 }, D)); y = letzte ? e.b : d.y;
      schale("glass", r, [[e.a - 0.05, plus(I(e.a), t), 1.2], [g1 + 0.06, plus(I(g1), t), 0.5]], C.glass, { cut: cut });
      for (let k = 0; k < 8; k++) {
        const F = seite(r, cut, [e.a, plus(I(e.a), t)], [g1 + 0.02, plus(I(g1), t)], k); if (F.w < 0.5) continue; const haupt = F.s >= 0; if (haupt && !frei(F, F.w * 0.3, F.w * 0.7) && !frei(F, 0, F.w * 0.2) && !frei(F, F.w * 0.8, F.w)) continue;
        glas(F, 0.02, F.w - 0.02, Q, li); const v = t * 0.8; if (e.art === "lamellen") lamellen(F, 0, F.w, v); else if (e.art === "raster") gitter(F, 0, F.w, v); else if (e.art === "hoch") { for (let j = 1; j < e.n; j++) K.leiste("hull", F, 0, F.w, F.h * j / e.n - 0.12, F.h * j / e.n + 0.12, 0.02, v * 0.36, sh(col, 0.88)); if (haupt || F.w > 2.5) finnen(F, 0.1, F.w - 0.1, clamp(V("fb") * (lo ? 1.5 : grob ? 1.2 : 0.8), 1.6, 9), v * 0.8); } else if (haupt && ri > 0.45 && !grob) finnen(F, 0.1, F.w - 0.1, V("fb") * 1.8, v * 0.5);
      }
      zier(d, e.g + 1);
      if (!letzte && !lo && !grob && (ba > 0.04 ? hf(id, e.g, 6) < 0.25 + ba : hf(id, e.g, 6) < 0.2)) reling(r, plus(I(Math.min(e.b, y1)), d.kante), cut, d.yt - 0.02, 0.7);
      if (er > 0.02 && h > 2.2) HAUPT.forEach((k, s) => { const F = seite(r, cut, [e.a - 0.1, plus(I(e.a), 0)], [e.b, plus(I(e.b), 0)], k), w = clamp(F.w * 0.2, 2.2, 9), n = Math.floor(F.w / (w * 1.7)); for (let i = 0; i < n; i++) if (hf(id, e.g * 9 + s, i + 80) < er * 0.6) { const u = F.w * (i + 0.5) / n; if (frei(F, u - w / 2, u + w / 2)) S.erker(F, u - w / 2, u + w / 2, 0, F.h, clamp(w * 0.22, 0.5, 1.6), Q, li); } });
    });
    if (unten && c.X.boden && !q.nur) beine(y0 + 0.3); aufsatz(); return N;

    /* Lichtlinien und Fugen auf der Vorderkante eines Decks */
    function zier(d, g) { HAUPT.forEach((k, s) => { const F = d.F(k); if (F.w < 2.5 || F.h < 0.3) return; const z = hf(id, g * 4 + s, 50); if (z < 0.14 + ge * 0.55) { const l = F.w * (0.24 + hf(id, g * 4 + s, 51) * 0.36), u = z * 97 % 1 < 0.5 ? F.w * 0.05 : F.w * 0.95 - l; if (frei(F, u, u + l)) licht(F, u, u + l, F.h * 0.6, clamp(F.h * 0.15, 0.1, 0.32)); } if (hi && !grob) K.leiste("tech", F, 0, F.w, F.h * 0.22, F.h * 0.22 + 0.025, 0, 0.004 + K.eps * 0.3, sh(C.hull, 0.35)); }); if (V("sc") > 0.05 && c.nSch < 3 && g > 0) { const F = d.F(7); if (F.h > 0.7 && F.w > 9 && hf(id, g, 55) < V("sc") && frei(F, F.w * 0.08, F.w * 0.4)) { c.nSch++; T.schriftband(F, F.w * 0.08, F.h * 0.26, F.h * 0.5, 6, "tech", id % 997); } } }
    /* geschlossene Wand: kleine Fenster, Platten, Technikfeld */
    function zuwand(F, e, Q) {
      if (F.w < 2 || F.h < 0.8) return; const s = F.s, n = Math.max(1, Math.round(F.w / clamp(V("fb") * 1.1, 2, 9))), a = F.w / n; for (let i = 0; i < n; i++) {
        const u0 = i * a, u1 = u0 + a, z = hf(id, e.g * 11 + s, i + 100); if (!frei(F, u0, u1)) continue;
        if (e.art === "klein") { const w = a * mix(0.3, 0.7, fg), h = F.h * mix(0.24, 0.5, fg); S.fenster(F, "klein", (u0 + u1 - w) / 2, (u0 + u1 + w) / 2, F.h * 0.4, F.h * 0.4 + h, { R: Q, li: li }); continue; }
        if (z < te * 0.5) T.lueftung(F, u0 + a * 0.2, u1 - a * 0.2, F.h * 0.25, F.h * 0.72); else if (z < te * 0.5 + pa * 0.4 && !lo) tafel("hull", F, eckig(u0 + a * 0.08, u1 - a * 0.08, F.h * 0.14, F.h * 0.84, a * 0.12), 0, 0.12, 0.05, sh(C.hull2, 1)); else if (i && !lo) K.leiste("tech", F, u0 - 0.012, u0 + 0.012, 0.02, F.h - 0.02, 0, 0.004, sh(C.hull, 0.35));
      } if (hf(id, e.g * 11 + s, 3) < 0.2 + ge * 0.4) licht(F, F.w * 0.08, F.w * (0.3 + hf(id, e.g, s) * 0.3), F.h * 0.86, clamp(F.h * 0.05, 0.08, 0.26));
    }
    /* Bügel: eine flache Schale, die vorne hoch, übers Dach und hinten wieder herunter läuft */
    function aufsatz() {
      if (ri < 0.1 || H < 5 || mn < 6 || !q.unten && !q.top || Math.max(...N.hk, ...N.hu) > 1.2 || Math.abs(V("vj")) > 0.01 || (c.X.D.length && !q.top)) return; const lx = m.w >= m.d, L = Math.max(m.w, m.d), ganz = q.top && !c.X.D.length, w = clamp(L * 0.11, 1.4, 8), rechts = hf(c.t.s, 8, 8) < 0.5, dk = clamp(w * 0.18, 0.3, 1.1), va = q.nur ? y - y0 - 0.2 : 0;
      const P = [0, 1].map((h) => { const k = lx ? (h ? 3 : 7) : h ? 5 : 1, F = seite(r, cut, [y0, 0], [y1, 0], k), uu = rechts === !h ? F.w * 0.97 - w : F.w * 0.03, ok = frei(F, uu, uu + w) && F.w > w * 2.4; if (!ok) return null; const o0 = ganz ? H + dk : H - (rand || 0.1), cc = w * 0.2; tafel("hull", F, [[uu + cc, va - 0.1], [uu + w - cc, va - 0.1], [uu + w, va + cc], [uu + w, o0 - cc], [uu + w - cc, o0], [uu + cc, o0], [uu, o0 - cc], [uu, va + cc]], -t - 0.1, dk, dk * 0.4, col); 
        const lv = clamp(w * 0.07, 0.08, 0.34), x = rechts === !h ? uu + w * 0.2 : uu + w * 0.8 - lv; if (o0 - va > 3) { if (!lo) K.fq("tech", F, x - lv * 0.4, x + lv * 1.4, va + cc * 1.3, o0 - cc * 1.3, dk + K.eps * 0.5, DU); K.fq("glow", F, x, x + lv, va + cc * 1.5, o0 - cc * 1.5, dk + K.eps, sh(C.glow, 0.9)); const x2 = rechts === !h ? x + lv * 3 : x - w * 0.36 - lv * 2, b2 = w * 0.36, h2 = Math.min((o0 - va) * 0.4, w * 2.6), v2 = o0 - cc * 1.6 - h2; if (w > 1.8) { tafel("tech", F, eckig(x2 - 0.06, x2 + b2 + 0.06, v2 - 0.06, v2 + h2 + 0.06, b2 * 0.2), dk - 0.02, dk + K.eps, 0, DU); tafel("tech", F, eckig(x2, x2 + b2, v2, v2 + h2, b2 * 0.2), dk, dk + 0.09, 0.04, C.acc); } }
        K.lfbox(F, uu, uu + w, Math.max(0, va), o0, -0.1, dk, sh(col, 0.8)); return F.P(uu + w / 2, H, 0); });
      if (ganz && P[0] && P[1]) { const x = P[0][0], z = P[0][2], a = w / 2 - w * 0.06; if (lx) { K.box("hull", x - a, y1 - rand, P[1][2] - dk * 0.3, x + a, y1 + dk, z + dk * 0.3, sh(col, 1)); if (!lo) K.box("tech", x - a * 0.5, y1 + dk, P[1][2] + 0.6, x + a * 0.5, y1 + dk + 0.05, z - 0.6, sh(C.tech, 0.9)); K.lbox(x - a, y1 - rand, P[1][2], x + a, y1 + dk, z, sh(col, 0.8)); } else { K.box("hull", P[1][0] - dk * 0.3, y1 - rand, z - a, x + dk * 0.3, y1 + dk, z + a, sh(col, 1)); if (!lo) K.box("tech", P[1][0] + 0.6, y1 + dk, z - a * 0.5, x - 0.6, y1 + dk + 0.05, z + a * 0.5, sh(C.tech, 0.9)); K.lbox(P[1][0], y1 - rand, z - a, x, y1 + dk, z + a, sh(col, 0.8)); } }
    }
    /* Beine: schräge Scheiben, die den schwebenden Körper am Boden abfangen */
    function beine(yo) {
      if (ri < 0.1 || yo < 2.2 || mn < 6) return; const l = clamp(yo * 0.8, 1.4, 8), n = 6, es = V("eg") === "zu" ? "" : V("es"), zug = (s) => es === "alle" || es === ["vorne", "rechts", "hinten", "links"][s] || (es === "beide" && s % 2 === 0); [1, 3].forEach((s) => { if (zug(s)) return;   /* nur an den Schmalseiten ohne Eingang */
        const F = seite(r, cut, [0, 0], [yo, 0], HAUPT[s]), G = face(F.P(0, 0, l * 0.5), F.U, F.V, F.w, F.h), b = clamp(F.w * 0.26, 0.9, 7); [0.17, 0.83].forEach((e) => {
          const u = F.w * e; if (!c.frei(F, u - b / 2, u + b / 2, 0.3, yo * 0.6) || !c.frei(G, u - b / 2, u + b / 2, 0.3, yo * 0.6)) return; const A = [[l, 0], [l * 0.98, yo * 0.16], [l * 0.9, yo * 0.26], [l * 0.42, yo * 0.68], [l * 0.2, yo * 0.84], [0.1, yo * 1.02]], J = [[l * 0.3, 0], [l * 0.26, yo * 0.14], [l * 0.1, yo * 0.26], [-eg * 0.6, yo * 0.4], [-eg - 0.1, yo * 0.5], [-eg - 0.1, yo * 0.98]], p = (w, k) => F.P(u + k * b / 2, w[1], w[0]);
          for (let i = 0; i + 1 < n; i++) { const a = A[i], d = A[i + 1], g = J[i], h = J[i + 1], bv = Math.min(0.12, b * 0.1) / b * 2, q2 = (w, k) => F.P(u + k * b / 2, w[1], w[0]); void q2; K.quad("hull", p(a, -1 + bv), p(a, 1 - bv), p(d, 1 - bv), p(d, -1 + bv), sh(col, 1)); [-1, 1].forEach((k) => { const ein = (w, v) => { const x = mix(w[0], v[0], 0.06); return [x, w[1]]; }, a2 = ein(a, g), d2 = ein(d, h), Q = [p(a, k * (1 - bv)), p(a2, k), p(d2, k), p(d, k * (1 - bv))], S2 = [p(a2, k), p(g, k), p(h, k), p(d2, k)]; if (k > 0) { K.quad("hull", Q[0], Q[1], Q[2], Q[3], sh(col, 1.03)); K.quad("hull", S2[0], S2[1], S2[2], S2[3], sh(col, 0.95)); } else { K.quad("hull", Q[1], Q[0], Q[3], Q[2], sh(col, 1.03)); K.quad("hull", S2[1], S2[0], S2[3], S2[2], sh(col, 0.95)); } }); K.quad("hull", p(g, 1), p(g, -1), p(h, -1), p(h, 1), sh(col, 0.7)); }
          if (b > 1.2) { const a = A[2], d = A[3], G2 = face(F.P(u - b / 2, a[1], a[0]), F.U, norm(sub(F.P(u, d[1], d[0]), F.P(u, a[1], a[0]))), b, len(sub(F.P(u, d[1], d[0]), F.P(u, a[1], a[0])))); K.fq("glow", G2, b * 0.76, b * 0.76 + clamp(b * 0.05, 0.05, 0.16), G2.h * 0.1, G2.h * 0.9, K.eps, sh(C.glow, 0.9)); }
          const f = sh(col, 0.78); [[A[0], A[2], J[2], J[0]], [A[2], A[3], J[3], J[2]], [A[3], A[5], J[5], J[3]]].forEach((w) => { K.lf([p(w[0], -1), p(w[0], 1), p(w[1], 1), p(w[1], -1)], norm(add(F.N, mul(UP, 0.4))), f, { glatt: true }); [-1, 1].forEach((k) => K.lf([p(w[0], k), p(w[1], k), p(w[2], k), p(w[3], k)], mul(F.U, k), sh(f, 0.92), { glatt: true })); });
        });
      });
    }
  };

  /* ---------- Erdgeschoss ---------- dunkle Glasfront unter dem Deck, weiße Finnen, Lichtband an der Decke */
  S.fassade = (c, F, o) => {
    const h = F.h, w = F.w, V = c.V, id = hash(c.t.s, o.id), Q = rng(id), sp = o.sperr || [], schmal = Math.min(c.t.w || 9, c.t.d || 9) < 5; if (w < 1.2 || h < 1 || (schmal && V("eg") === "zu")) return; const te = egT(rect(0, 0, c.t.w || 10, c.t.d || 10)), n = Math.max(1, Math.round(w / clamp(V("fb") * 1.2, 2.6, 11))), a = w / n, hoch = h > 5.4, gesperrt = (u0, u1) => sp.some((q) => q[0] < u1 && q[1] > u0);
    for (let i = 0; i < n; i++) {
      const u0 = i * a, u1 = u0 + a; if (!c.frei(F, u0, u1, h * 0.2, h * 0.8)) continue; if (gesperrt(u0 + 0.1, u1 - 0.1)) { const g = teil(F, u0, u1, h * 0.04, h * 0.9); if (!o.leer) K.quad("glass", g.P(0, 0, 0.015), g.P(a, 0, 0.015), g.P(a, g.h, 0.015), g.P(0, g.h, 0.015), sh(C.glass, 3.4), sh(C.glass, 1.4)); continue; }   /* neben Türen und Toren: ruhige Glasfläche */ const zu = o.leer || hf(id, i, 1) > V("fd") * 1.05;
      if (zu) { tafel("hull", F, [[u0 + 0.05, 0.05], [u1 - 0.05, 0.05], [u1 - 0.05, h * 0.9], [u0 + 0.05, h * 0.9]], 0, 0.2, 0.04, sh(C.hull, 0.94)); if (hf(id, i, 2) < 0.2 + V("te") && a > 2) T.lueftung(teil(F, u0, u1, 0, h, 0.2), a * 0.25, a * 0.75, h * 0.3, h * 0.62); }
      else { const G = teil(F, u0, u1, 0.12, h * 0.9); glas(G, 0.04, a - 0.04, Q, c.li * 1.3, { feld: hoch ? 2.4 : undefined, hell: 1.7 }); if (hoch) for (let k = 1; k < Math.round(h / 3.2); k++) K.leiste("tech", G, 0, a, G.h * k / Math.round(h / 3.2) - 0.06, G.h * k / Math.round(h / 3.2) + 0.06, 0.02, 0.14, sh(C.tech, 1.2)); }
      if (i && !gesperrt(u0 - 0.3, u0 + 0.3)) K.leiste("hull", F, u0 - 0.09, u0 + 0.09, 0, h * 0.95, 0, clamp(te * 0.35, 0.15, 0.9), sh(C.hull, 0.95));
    }
    if (h > 1.6) { const b = clamp(h * 0.03, 0.06, 0.24); K.fq("tech", F, 0, w, h * 0.9, h, 0.03, DU); let i = 0; while (i < n) { if (!c.frei(F, i * a, (i + 1) * a, h * 0.5, h * 0.8)) { i++; continue; } let j = i; while (j < n && c.frei(F, j * a, (j + 1) * a, h * 0.5, h * 0.8)) j++; K.fq("glow", F, i * a, j * a, h * 0.95 - b / 2, h * 0.95 + b / 2, 0.05, sh(C.glow, 0.9)); i = j; } }
  };

  /* ---------- einzelne Elemente ---------- */
  S.fenster = (F, art, u0, u1, v0, v1, o) => {
    const w = u1 - u0, h = v1 - v0; if (w < 0.3 || h < 0.18) return; const R = o && o.R || K.r(3), li = o && o.li != null ? o.li : K.lit, c = art === "klein" || art === "hoch" ? Math.min(w, h) * 0.22 : Math.min(w, h) * 0.12, b = clamp(Math.min(w, h) * 0.08, 0.05, 0.14), G = teil(F, u0, u1, v0, v1);
    if (!lo) tafel("hull", F, eckig(u0 - b, u1 + b, v0 - b, v1 + b, c + b * 0.5), 0, 0.07, 0.02, C.hull); tafel("glass", F, eckig(u0, u1, v0, v1, c), 0, 0.085 + K.eps * 0.4, 0, sh(C.glass, 0.95)); const L = teil(F, u0 + c * 0.6, u1 - c * 0.6, v0 + c * 0.4, v1 - c * 0.4, 0.085 + K.eps * 0.4); glas(L, 0, L.w, R, li, { nurLicht: true }); if (art === "lamellen") lamellen(G, 0, w, 0.3); else if (art === "raster") gitter(G, 0, w, 0.24);
  };
  S.band = (F, u0, u1, v0, v1, o) => S.fenster(F, "band", u0, u1, v0, v1, o); S.hoch = (F, u0, u1, v0, v1, o) => S.fenster(F, "hoch", u0, u1, v0, v1, o);
  /* Glaserker: weiße Lippe unten und oben, dazwischen geknicktes dunkles Glas */
  S.erker = (F, u0, u1, v0, v1, d, R, li) => {
    const w = u1 - u0, h = v1 - v0, c = Math.min(d, w * 0.22), P = (v, e, k) => [F.P(u0 + e * 0.4, v, -0.1), F.P(u0 + c + e * 0.5, v, d - e), F.P(u1 - c - e * 0.5, v, d - e), F.P(u1 - e * 0.4, v, -0.1)].map((p) => (void k, p)), ab = (m, A, D, c0, c1) => { for (let i = 0; i < 3; i++) K.quad(m, A[i], A[i + 1], D[i + 1], D[i], c0, c1); }, cw = C.hull, v = [0, h * 0.1, h * 0.2, h * 0.84, h * 0.94, h].map((q) => v0 + q);
    ab("hull", P(v[0], d * 0.6), P(v[1], 0), sh(cw, 0.7), sh(cw, 0.86)); ab("hull", P(v[1], 0), P(v[2], 0), cw); K.poly("hull", P(v[2], 0), sh(cw, 0.9)); ab("glass", P(v[2], 0.14), P(mix(v[2], v[3], 0.5), 0.02), sh(C.glass, 1.3), sh(C.glass, 0.9)); ab("glass", P(mix(v[2], v[3], 0.5), 0.02), P(v[3], 0.2), sh(C.glass, 0.9), sh(C.glass, 0.6)); ab("hull", P(v[3], 0.02), P(v[4], 0), sh(cw, 0.94)); ab("hull", P(v[4], 0), P(v[5], d * 0.3), cw, sh(cw, 1.03)); K.poly("hull", P(v[5], d * 0.3), sh(cw, 1.02)); K.poly("hull", P(v[0], d * 0.6).reverse(), sh(cw, 0.6)); K.poly("hull", P(v[3], 0.02).reverse(), sh(cw, 0.6));
    const G = face(F.P(u0 + c + 0.1, v[2], d - 0.01), F.U, F.V, w - 2 * c - 0.2, v[3] - v[2]); if (!lo) { glas(G, 0, G.w, R, li, { nurLicht: true }); licht(face(F.P(u0 + c, v[1], d), F.U, F.V, w - 2 * c, v[2] - v[1]), w * 0.08, w * 0.5, (v[2] - v[1]) / 2, clamp(h * 0.03, 0.05, 0.16)); } K.lfbox(F, u0, u1, v0, v1, 0, d, sh(C.glass, 1.2), { nah: true, balk: true });
  };
  S.balkon = (F, u0, u1, v, d) => { const c = C.hull; K.fbox("hull", F, u0, u1, v - 0.26, v + 0.5, -0.02, d, c, 0.12); T.gelaender([F.P(u0 + 0.1, v + 0.5, 0.05), F.P(u0 + 0.1, v + 0.5, d - 0.16), F.P(u1 - 0.1, v + 0.5, d - 0.16), F.P(u1 - 0.1, v + 0.5, 0.05)], 0.6); K.lfbox(F, u0, u1, v - 0.26, v + 0.5, 0, d, sh(c, 0.76), { nah: true, balk: true }); };
  S.rippe = (F, u, b, v0, v1, d) => { K.fbox("hull", F, u - b / 2, u + b / 2, v0, v1, -0.02, d, C.hull, Math.min(b * 0.24, d * 0.5)); if (b > 0.5 && v1 - v0 > 4) K.fq("glow", F, u - b * 0.07, u + b * 0.07, v0 + b, v1 - b, d + K.eps, sh(C.glow, 0.9)); if (b * (v1 - v0) > 8) K.lfbox(F, u - b / 2, u + b / 2, v0, v1, 0, d, sh(C.hull, 0.78), { balk: true }); };
  S.linie = (F, u0, u1, v, d) => K.leiste("hull", F, u0, u1, v - 0.1, v + 0.1, 0, d + 0.05, sh(C.hull, 0.98));
  S.platte = (F, u0, u1, v0, v1, R) => { tafel("hull", F, eckig(u0, u1, v0, v1, (u1 - u0) * 0.1), 0, 0.16, 0.05, R() < 0.3 ? C.hull2 : C.hull); return teil(F, u0, u1, v0, v1, 0.16); };
  S.technik = (F, u0, u1, v0, v1) => { tafel("tech", F, eckig(u0, u1, v0, v1, (u1 - u0) * 0.12), 0, 0.04, 0, DU); const n = Math.max(2, Math.round((v1 - v0) / (lo ? 1.6 : hi ? 0.34 : 0.6))), a = (v1 - v0) / n; for (let i = 1; i + 1 < n; i++) K.leiste("metal", F, u0 + (u1 - u0) * 0.1, u1 - (u1 - u0) * 0.1, v0 + i * a, v0 + (i + 0.42) * a, 0.04, 0.16, sh(C.metal, 0.6)); };
  S.leer = (F, u0, u1, v0, v1, R) => { if (u1 - u0 > 1 && R() < 0.5) K.leiste("tech", F, u0, u0 + 0.024, v0 + 0.05, v1 - 0.05, 0, 0.004, sh(C.hull, 0.35)); };
  S.rohr = (F, u, v0, v1, r) => K.leiste("hull", F, u - r, u + r, v0, v1, 0, r * 1.6, C.hull2);
  S.unterseite = (U) => { if (U.h > 0.6) licht(U, U.w * 0.12, U.w * 0.88, U.h * 0.5, clamp(U.h * 0.1, 0.08, 0.3)); };
  S.stuetze = (x, y, z, h, b) => { if (h < 3 && y > -0.01) { K.hull("hull", rect(x, z, b * 1.7, b * 1.7), [[y, 0], [y + h - 0.06, 0], [y + h, 0.06]], C.hull, { cut: b * 0.3, dirt: false }); return; } const r = rect(x, z, b * 2, b * 2), k = Math.min(h * 0.24, b * 1.6); K.hull("hull", r, [[y, -b * 0.3, 0.9], [y + Math.min(0.16, h * 0.05), -b * 0.3, 0.94], [y + k, b * 0.3], [y + h - k, b * 0.3], [y + h, -b * 0.5, 0.92]], C.hull, { cut: b * 0.5, seg: 3, lod: false, dirt: false }); if (b > 0.4 && h > 3 && !lo) K.fq("glow", face([x - b, y, z + b * 0.7], [1, 0, 0], UP, b * 2, h), b * 0.94, b * 1.06, k * 1.2, h - k * 1.2, K.eps, sh(C.glow, 0.9)); K.lbox(x - b * 0.7, y, z - b * 0.7, x + b * 0.7, y + h, z + b * 0.7, sh(C.hull, 0.78), { nah: b < 0.5 }); };
  S.strebe = (a, b, s) => K.beam("hull", a, b, s * 1.1, C.hull, s * 1.6);
  /* ---------- Türen, Tore ---------- */
  const rahmen = (G, u0, u1, h, j, d) => {   /* weißer Portalrahmen mit gebrochenen Ecken, innen eine Lichtkante */
    const c = Math.min(h, u1 - u0) * 0.16, A = [[u1 + j, 0], [u1 + j, h + j - c], [u1 + j - c, h + j], [u0 - j + c, h + j], [u0 - j, h + j - c], [u0 - j, 0]], I = [[u1, 0], [u1, h - c], [u1 - c, h], [u0 + c, h], [u0, h - c], [u0, 0]], L = clamp(j * 0.16, 0.03, 0.14), Z = [[u1 + L, 0], [u1 + L, h - c + L * 0.5], [u1 - c + L * 0.5, h + L], [u0 + c - L * 0.5, h + L], [u0 - L, h - c + L * 0.5], [u0 - L, 0]], p = (q, w) => G.P(q[0], q[1], w);
    for (let i = 0; i < 5; i++) { const k = i + 1; K.quad("hull", p(A[i], d), p(A[k], d), p(Z[k], d), p(Z[i], d), C.hull); K.quad("glow", p(Z[i], d), p(Z[k], d), p(I[k], d), p(I[i], d), sh(C.glow, 0.9)); K.quad("hull", p(A[i], -0.1), p(A[k], -0.1), p(A[k], d), p(A[i], d), sh(C.hull, 0.9)); K.quad("hull", p(I[i], d), p(I[k], d), p(I[k], 0), p(I[i], 0), sh(C.hull, 0.6)); } K.lfbox(G, u0 - j, u1 + j, 0, h + j, 0, d, sh(C.hull, 0.8), { nah: true, vorn: "N" + K.L.length, tief: d + 0.4 }); return [[u0, 0], [u1, 0], [u1, h - c], [u1 - c, h], [u0 + c, h], [u0, h - c]];
  };
  S.tuer = (G, u, w, h, o) => {
    const d = o.klein ? 0.22 : 0.7, j = o.klein ? 0.14 : 0.32, u0 = u - w / 2, u1 = u + w / 2, I = rahmen(G, u0, u1, h, j, d); K.poly("glass", I.map((p) => G.P(p[0], p[1], 0.05)), sh(C.glass, 0.9)); if (o.offen) { K.fq("warm2", G, u0 + 0.08, u1 - 0.08, 0.04, h * 0.84, 0.06 + K.eps * 0.2, sh(C.warm, 0.3)); if (!lo) K.laden(G, u0 + 0.08, u1 - 0.08, h * 0.84, 0.065 + K.eps * 0.3); }
    const n = w > 1.5 ? 2 : 1; if (!lo) for (let i = 0; i <= n; i++) K.leiste("metal", G, clamp(u0 + w * i / n - 0.03, u0, u1 - 0.06), clamp(u0 + w * i / n + 0.03, u0 + 0.06, u1), 0.02, i % n ? h : h * 0.82, 0.05, 0.13, sh(C.metal, 0.8)); if (!lo && !o.offen) for (let i = 0; i < n; i++) K.leiste("metal", G, u0 + w * (i + (n > 1 ? (i ? 0.1 : 0.86) : 0.84)) / n, u0 + w * (i + (n > 1 ? (i ? 0.14 : 0.9) : 0.88)) / n, h * 0.36, h * 0.58, 0.1, 0.17, C.metal);
    if (!o.klein) K.fbox("hull", G, u0 - j, u1 + j, 0, 0.1, 0, d + 0.9, sh(C.hull2, 0.9), 0.03);
  };
  S.tor = (G, u0, u1, h, o) => {
    const w = u1 - u0, j = clamp(h * 0.11, 0.3, 1.5), d = clamp(h * 0.15, 0.5, 2.2), I = rahmen(G, u0, u1, h, j, d), v = h * clamp(o.offen || 0, 0, 0.9), c = Math.min(h, w) * 0.16; K.poly("tech", I.map((p) => G.P(p[0], p[1], 0.03)), DU);
    if (v > 0.3) { K.fq("warm2", G, u0 + 0.02, u1 - 0.02, 0.03, Math.min(v, h - c), 0.05, sh(C.warm, 0.2)); if (!lo) K.lager(G, u0, u1, Math.min(v, h - c) * 0.98, 0.055); }
    const n = Math.max(2, Math.round((h - v) / clamp(h * 0.2, 0.8, 1.9))), a = (h - v) / n; for (let i = 0; i < n; i++) { const y0 = v + i * a + 0.03, y1 = v + (i + 1) * a - 0.03, e = Math.max(0, y1 - (h - c)); K.leiste("tech", G, u0 + 0.05 + e, u1 - 0.05 - e, y0, y1, 0.05, 0.17, sh(C.tech, 1.5 + (i % 2) * 0.25)); if (i === Math.floor(n / 2) || hi) { const m = Math.max(2, Math.round(w / 1.6)); for (let k = 0; k < m; k++) if (i === Math.floor(n / 2)) K.fq("glass", G, u0 + e + (w - 2 * e) * (k + 0.14) / m, u0 + e + (w - 2 * e) * (k + 0.86) / m, mix(y0, y1, 0.22), mix(y0, y1, 0.78), 0.175 + K.eps * 0.2, sh(C.glass, 1.4)); } }
    licht(G, u0 + w * 0.3, u1 - w * 0.3, h + j * 0.62, clamp(j * 0.2, 0.06, 0.24), d);
  };

  /* ---------- Dächer ---------- */
  /* Staffelgeschoss: zurückgesetztes Glas mit weit auskragendem Dachdeck */
  const staffel = (D, h, R, li, col) => { const r = D, m = mass(r), mn = Math.min(m.w, m.d), cut = S.ecke(mn, 0.5), t = clamp(mn * 0.1, 0.3, 1.6), hd = clamp(h * 0.3, 0.3, 1.4), y0 = D.y, y1 = y0 + h, I = () => [0, 0, 0, 0]; schale("glass", r, [[y0 - 0.02, t, 1.2], [y1 - hd + 0.05, t, 0.5]], C.glass, { cut: cut }); for (let k = 0; k < 8; k++) { const F = seite(r, cut, [y0, t], [y1 - hd, t], k); if (F.w > 0.5) glas(F, 0, F.w, R, li); } deck(r, I, y1 - hd, y1, 0, t, null, { glow: true, oben: true, rand: 0.2, cut: cut, col: col || C.hull, y0: y0, y1: y1 }); K.lbox(r.x0 + t * 0.5, y0, r.z0 + t * 0.5, r.x1 - t * 0.5, y1 - hd, r.z1 - t * 0.5, sh(C.glass, 1.1)); K.lbox(r.x0, y1 - hd, r.z0, r.x1, y1, r.z1, sh(C.hull, 0.8)); return Object.assign(inn(r, 0.5), { y: y1 - 0.2 }); };
  S.dach = (D, art, o) => {
    if (art === "teller") art = "stufen"; if (art !== "stufen") return alt.dach(D, art, o); const m = mass(D), mn = Math.min(m.w, m.d); if (mn < 3) return { deck: D }; const R = K.r(o.id), h = o.h || clamp(mn * 0.2, 2.6, 5.5), sx = (R() - 0.5) * m.w * 0.16, w = m.w * (0.52 + R() * 0.16), d = m.d * (0.54 + R() * 0.12), E = Object.assign(rect(m.x + sx, m.z - m.d * 0.06, w, d), { y: D.y }); if ((o.frei || []).length) return { deck: D };
    const top = staffel(E, h, R, K.lit, o.col); if (!lo && !grob) reling(D, 0.1, S.ecke(mn, 0.5), D.y, 0.95); return { deck: top };
  };
  S.dachtechnik = (D, dt, id, frei) => {   /* wenige große, saubere Kästen in einer Reihe, dazu flache Felder */
    const m = mass(D), mn = Math.min(m.w, m.d); if (mn < 2 || dt < 0.05) return; const R = K.r(id), y = D.y, L = frei.slice(), A = m.w * m.d, n = Math.min(lo ? 6 : hi ? 26 : 16, Math.round((0.8 + A / 70 / W) * dt * 1.5)); for (let i = 0; i < n; i++) {
      const g = clamp(mn * 0.11, 0.8, 4) * (0.8 + R() * 0.5), k = R(), w = k < 0.5 ? g * 1.8 : g, d = g; let p = null; for (let e = 0; e < 8 && !p; e++) { const x = m.x + (R() - 0.5) * (m.w - w - 1), z = m.z + (R() - 0.5) * (m.d - d - 1), q = Math.hypot(w, d) / 2; if (w > m.w * 0.8 || d > m.d * 0.8 || L.some((f) => Math.hypot(f[0] - x, f[1] - z) < f[2] + q)) continue; L.push([x, z, q]); p = [x, z]; } if (!p) continue; const r = rect(p[0], p[1], w, d);
      if (k < 0.5) { const h = g * 0.55; K.hull("hull", r, [[y, 0], [y + h * 0.84, 0], [y + h, h * 0.16]], C.hull2, { cut: g * 0.16, seg: 3, lod: false, dirt: false }); const F = face([r.x0, y, r.z1], [1, 0, 0], UP, w, h); if (!lo) T.lueftung(F, w * 0.2, w * 0.8, h * 0.24, h * 0.7); K.lbox(r.x0, y, r.z0, r.x1, y + h, r.z1, sh(C.hull2, 0.78), { nah: true }); }
      else if (k < 0.74) { const F = face([r.x0, y + 0.18, r.z1], [1, 0, 0], norm([0, 0.22, -1]), w, d); K.fbox("metal", F, 0, w, 0, d, -0.06, 0.02, sh(C.metal, 0.7), 0.02, true); const a = 3, b = 2; for (let u = 0; u < a; u++) for (let v = 0; v < b; v++) K.fq("sol", F, w * (u + 0.05) / a, w * (u + 0.95) / a, d * (v + 0.05) / b, d * (v + 0.95) / b, 0.03, C.solar); }
      else { const h = g * 0.34; K.lathe("hull", [p[0], 0, p[1]], UP, lo ? 10 : 22, [[y, g * 0.46, 0.85], [y + h * 0.7, g * 0.46], [y + h, g * 0.4, 1.04], [y + h, g * 0.34, 0.5], [y + h * 0.7, g * 0.33, 0.25]], C.hull2, { cap: true, capC: DU }); if (!lo) for (let e = 0; e < 3; e++) { const a = e / 3 * Math.PI; K.beam("metal", [p[0] - Math.cos(a) * g * 0.36, y + h * 0.94, p[1] - Math.sin(a) * g * 0.36], [p[0] + Math.cos(a) * g * 0.36, y + h * 0.94, p[1] + Math.sin(a) * g * 0.36], 0.04, sh(C.metal, 0.6)); } }
    }
  };
  S.antenne = (x, y, z, h, art) => { const b = clamp(h * 0.02, 0.05, 0.5); K.hull("hull", rect(x, z, b * 2.6, b * 7), [[y, 0], [y + h * 0.5, [b * 1.4, 0, b * 2.2, 0]], [y + h * 0.52, [b * 2, b * 0.5, b * 2.6, b * 0.5]], [y + h, [b * 3.3, b * 1.1, b * 3.3, b * 1.1]]], C.hull, { cut: b * 0.3, lod: false, dirt: false }); if (art === 1 && h > 3) K.lathe("hull", [x, 0, z], UP, lo ? 10 : 20, [[y + h * 0.42, b * 1.2, 0.8], [y + h * 0.45, h * 0.1], [y + h * 0.47, h * 0.1], [y + h * 0.5, b * 1.2]], C.hull2); K.kugel("neon", [x, y + h, z], b * 0.7, b * 0.7, b * 0.7, sh(C.neon, 0.8), 0); K.lcyl(x, y, y + h, z, b * 2.4, b * 0.5, sh(C.hull, 0.78), { nah: h < 6 }); };
  /* Spitze: zwei schlanke Klingen mit Lichtfuge */
  S.nadel = (x, y, z, h, b) => { [[-1, 1], [1, 0.8]].forEach((e) => { const w = b * 0.26, r = rect(x + e[0] * b * 0.17, z, w, b * 0.8), H = h * e[1], k = (f) => [b * 0.3 * f, e[0] > 0 ? w * 0.62 * f : 0, b * 0.36 * f, e[0] < 0 ? w * 0.62 * f : 0]; K.hull("hull", r, [[y - 0.05, 0], [y + H * 0.3, k(0.18)], [y + H * 0.62, k(0.52)], [y + H, k(1)]], e[0] < 0 ? C.hull : C.hull2, { cut: w * 0.2, dirt: false }); }); const F = face([x - b * 0.028, y, z + b * 0.14], [1, 0, 0], UP, b * 0.056, h * 0.74); K.fbox("glow", F, 0, F.w, 0, F.h, -b * 0.28, 0, sh(C.glow, 0.9), 0, true); };
  S.landeplatz = (x, y, z, r) => {
    const h = clamp(r * 0.16, 0.5, 2.4), q = rect(x, z, r * 2, r * 2), cut = r * 0.586; schale("hull", q, [[y - h, r * 0.34, 0.66], [y - h * 0.62, r * 0.12, 0.76, "glow", sh(C.glow, 0.85)], [y - h * 0.54, r * 0.07, 0.8], [y - h * 0.34, 0, 0.95], [y - 0.05, 0.02, 1], [y, 0.12, 1.04]], C.hull, { cut: cut, oben: true, obenC: sh(C.roof, 0.92), unten: true });
    const P = (a, w) => achteck(rect(x, z, a * 2, a * 2), 0, a * 0.586).map((p) => [p[0], y + w, p[1]]), ring = (a, b, m, c, w) => { const A = P(a, w), D = P(b, w); for (let i = 0; i < 8; i++) K.quad(m, D[i], D[(i + 1) % 8], A[(i + 1) % 8], A[i], c); }; ring(r * 0.8, r * 0.84, "glow", sh(C.glow, 0.9), 0.012); K.poly("tech", P(r * 0.56, 0.01), sh(C.tech, 1.5)); ring(r * 0.52, r * 0.55, "tech", C.hull, 0.016); const F = face([x, y + 0.02, z], [1, 0, 0], [0, 0, -1], 1, 1), e = r * 0.28; [[-1, -0.66, -1, 1], [0.66, 1, -1, 1], [-0.66, 0.66, -0.17, 0.17]].forEach((p) => K.fq("tech", F, p[0] * e, p[1] * e, p[2] * e, p[3] * e, 0, C.hull)); K.lf(P(r, 0), UP, sh(C.roof, 0.8), { proj: "top" }); { const A = P(r, 0), D = achteck(q, r * 0.34, cut).map((p) => [p[0], y - h, p[1]]); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, Q = [D[i], D[j], A[j], A[i]]; K.lf(Q, norm(cross(sub(Q[1], Q[0]), sub(Q[2], Q[0]))), sh(C.hull, 0.72), { glatt: true }); } }
  };
  /* geschlossene Brücke: weiße Schale mit durchgehendem Glas */
  S.gang = (r, h, o) => { const m = mass(r), t = clamp(m.d * 0.09, 0.12, 0.6), c = o.col, a = h * 0.3, b = h * 0.76; S.rumpf(r, 0, h, { k: 0, u: 0, cut: 0.03, col: c, nurLod: true, hin: t + 0.4, dirt: false }); const Q = (L) => { for (let i = 0; i + 1 < L.length; i++) { const p = L[i], q = L[i + 1]; [1, -1].forEach((s) => { const z = (w) => m.z + s * (m.d / 2 - w), A = [[r.x0, p[0], z(p[1])], [r.x1, p[0], z(p[1])], [r.x1, q[0], z(q[1])], [r.x0, q[0], z(q[1])]]; if (s < 0) A.reverse(); K.quad(p[2] || "hull", A[0], A[1], A[2], A[3], p[3] || sh(c, 0.96)); }); } }; Q([[0, m.d * 0.3, "hull", sh(c, 0.64)], [h * 0.12, 0], [a, 0.02], [a, t, "glass", sh(C.glass, 0.9)], [b, t, "hull", sh(c, 0.6)], [b, 0], [h * 0.92, 0.04, "hull", sh(c, 1.03)], [h, 0.3]]); K.quad("hull", [r.x0, h, r.z1 - 0.3], [r.x1, h, r.z1 - 0.3], [r.x1, h, r.z0 + 0.3], [r.x0, h, r.z0 + 0.3], sh(c, 1)); K.quad("hull", [r.x0, 0, r.z0 + m.d * 0.3], [r.x1, 0, r.z0 + m.d * 0.3], [r.x1, 0, r.z1 - m.d * 0.3], [r.x0, 0, r.z1 - m.d * 0.3], sh(c, 0.6)); [[[r.x0, 0, r.z1 - t], [1, 0, 0]], [[r.x1, 0, r.z0 + t], [-1, 0, 0]]].forEach((e) => { const F = face(e[0], e[1], UP, m.w, h); if (o.fd > 0.1) glas(teil(F, 0, m.w, a, b), 0, m.w, o.R, o.li); K.fq("glow", face(F.P(0, 0, t), F.U, UP, m.w, h), m.w * 0.06, m.w * 0.94, h * 0.2, h * 0.2 + clamp(h * 0.03, 0.05, 0.16), K.eps, sh(C.glow, 0.9)); }); };
  void hf; void TAU; void rng; void lerp3; void B; return S;
}
