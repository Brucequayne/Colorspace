// ===== rollfeld.js · Verbindungen zwischen Pisten, Rollwegen und Parkplätzen als eine glatte Fläche (seit v0.39.2) =====
// Bis v0.39.1 baute junction.js auch hier: Ecke für Ecke gerechnet und der Asphalt als Fächer um einen Mittelpunkt. Wo sich Streifen flach oder versetzt trafen, blieben
// unsichtbare Stufen (bis 40 cm) und Löcher, in denen die Räder „Gelände“ fanden – das riss Fahrwerke ab.
// Jetzt gilt für jede Stelle, an der sich Flughafen-Streifen berühren:
//   1. Umriss = Vereinigung aller Streifen + eine weite Kurve je Innenecke (Bézier, tangential an beiden Rändern, Radius nach Breite und Platz).
//   2. Höhe = eine einzige glatte Funktion: auf dem wichtigsten Streifen (Piste vor Rollweg vor Parkplatz) genau dessen Profil, daneben weicher Übergang zu den anderen.
//   3. Beides liegt auf EINEM Raster (1,4 m, sehr große Verbindungen 2 m). Netz, Physik (jQuery), Gelände und Pflanzenabstand lesen dieselben Zahlen – es kann nichts mehr auseinanderlaufen.
// Es wird beim Laden berechnet, bestehende Flughäfen müssen nicht neu gebaut werden. Ergebnisse werden je Verbindung gemerkt (CACHE), solange sich die Straßen nicht ändern.
import * as THREE from "three";
import { clamp, lerp, smooth } from "ef/core.js";
import { TYPEN, RCOL } from "ef/road.js";

const RW = [1.4, 2];  // Rasterweite (m): kleine Verbindungen fein, sehr große grob
const LB = 16;        // Übergangslänge der Höhe neben dem wichtigeren Streifen (m)
const AUS = 14;       // Raster reicht so weit über den Umriss hinaus (Böschung im Gelände)
const rang = (r) => ({ piste: 3, rollweg: 2, parkspot: 1 }[TYPEN[r.typ].mark] || 0);
export const istRollfeld = (r) => !!(r.typ && TYPEN[r.typ] && TYPEN[r.typ].mark) && r.S.length > 1;

// ---------- Streifen: Lage zu einem Punkt, schnell und ohne Objekte ----------
class Streifen {
  constructor(r, i0, i1) {
    this.r = r; const S = r.S, m = S.length; this.zu = r.closed; this.hw = S[0].w / 2; const n = i1 - i0 + 1, A = this.A = new Float64Array(n * 8);
    for (let k = 0; k < n; k++) { const s = S[(((i0 + k) % m) + m) % m]; A.set([s.p.x, s.p.y, s.p.z, s.r.x, s.r.z, s.tan, s.d, s.w / 2], k * 8); }
    this.n = n; this.a0 = !r.closed && i0 <= 0; this.a1 = !r.closed && i1 >= m - 1;   /* echtes Straßenende an diesem Rand? */
  }
  // setzt sd (Abstand zum Streifenrand, negativ = drauf), h (Höhe, neben dem Rand waagrecht weiter), d (Querabstand), pos (Streckenlage), br
  bei(x, z) {
    const A = this.A; let bd = 1e18, bi = 0, bu = 0;
    for (let i = 0; i + 1 < this.n; i++) { const a = i * 8, ax = A[a], az = A[a + 2], ux = A[a + 8] - ax, uz = A[a + 10] - az, l = ux * ux + uz * uz || 1; let u = ((x - ax) * ux + (z - az) * uz) / l; u = u < 0 ? 0 : u > 1 ? 1 : u; const dx = x - ax - ux * u, dz = z - az - uz * u, q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = i; bu = u; } }
    const a = bi * 8, b = a + 8, u = bu, cx = lerp(A[a], A[b], u), cz = lerp(A[a + 2], A[b + 2], u), rx = lerp(A[a + 3], A[b + 3], u), rz = lerp(A[a + 4], A[b + 4], u), rl = Math.hypot(rx, rz) || 1;
    const d = ((x - cx) * rx + (z - cz) * rz) / rl, hw = lerp(A[a + 7], A[b + 7], u), tan = lerp(A[a + 5], A[b + 5], u);
    let vor = 0, ins = 1e9;   /* vor = Abstand hinter dem Ende, ins = Abstand vor dem Ende */
    if (bi === 0) { const ux = A[8] - A[0], uz = A[10] - A[2], l = Math.hypot(ux, uz) || 1, s = ((x - A[0]) * ux + (z - A[2]) * uz) / l; if (s < 0) vor = -s; else if (this.a0) ins = s; }
    if (bi === this.n - 2) { const e = (this.n - 1) * 8, ux = A[e] - A[e - 8], uz = A[e + 2] - A[e - 6], l = Math.hypot(ux, uz) || 1, s = ((x - A[e]) * ux + (z - A[e + 2]) * uz) / l; if (s > 0) vor = Math.max(vor, s); else if (this.a1) ins = Math.min(ins, -s); }
    const quer = Math.abs(d) - hw; this.sd = vor > 0 ? Math.hypot(Math.max(0, quer), vor) : Math.max(quer, -ins);
    this.d = d; this.tan = tan; this.h = lerp(A[a + 1], A[b + 1], u) - clamp(d, -hw, hw) * tan; this.pos = lerp(A[a + 6], A[b + 6] < A[a + 6] ? A[b + 6] + this.r.len : A[b + 6], u); this.vor = vor; return this.sd;
  }
}

// ---------- 1. Wo berühren sich Streifen? ----------
function kaesten(r) { const S = r.S, hw = r.maxHalf() + 1, L = []; for (let i = 0; i < S.length; i += 16) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = i; k <= Math.min(S.length - 1, i + 16); k++) { const p = S[k].p; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } L.push([x0 - hw, z0 - hw, x1 + hw, z1 + hw, i]); } return L; }
// Bereiche auf r (Streckenlage), in denen der Streifen o berührt wird (gleiche Höhe, keine Brücke)
function kontakte(r, o, Kr, Ko, voll) {
  const S = r.S, treffer = [];
  for (const a of Kr) {
    if (!Ko.some((b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3])) continue;
    for (let i = a[4]; i <= Math.min(S.length - 1, a[4] + 16); i++) {
      const s = S[i]; if (s.br) continue; const hw = s.w / 2; let ja = false;
      for (let q = -4; q <= 4 && !ja; q++) { const x = s.p.x + s.r.x * hw * q / 4, z = s.p.z + s.r.z * hw * q / 4, y = s.p.y - hw * q / 4 * s.tan; voll.bei(x, z); if (voll.sd < 0.05 && Math.abs(voll.h - y) < 2.5) { const e = o.nearest(x, z); ja = !(e && e.br); } }
      if (ja) treffer.push(s.d);
    }
  }
  treffer.sort((a, b) => a - b); const B = []; treffer.forEach((d) => { const l = B[B.length - 1]; if (l && d - l[1] < 6) l[1] = Math.max(l[1], d); else B.push([d, d]); }); return B;
}

// ---------- 2. Umriss-Ecken ----------
function rand(r, a, b) {   /* Umriss eines Streifens zwischen den Streckenlagen a und b: linker Rand vorwärts, Ende, rechter Rand zurück */
  const S = r.S, L = [], R = []; S.forEach((s) => { let d = s.d; if (r.closed) { while (d < a - 0.01) d += r.len; if (d - r.len >= a - 0.01) d -= r.len; } if (d < a - 0.01 || d > b + 0.01) return; L.push([s.L.x, s.L.z, d]); R.push([s.R.x, s.R.z, d]); }); if (r.closed) { L.sort((p, q) => p[2] - q[2]); R.sort((p, q) => p[2] - q[2]); }
  return [L, R].concat(!r.closed && L.length ? [a <= 0.5 ? [L[0], R[0]] : null, b >= r.len - 0.5 ? [L[L.length - 1], R[R.length - 1]] : null].filter(Boolean) : []);
}
function schnitte(P, Q) {
  const out = [];
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], rx = b[0] - a[0], rz = b[1] - a[1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
    for (let j = 0; j + 1 < Q.length; j++) { const c = Q[j], d = Q[j + 1]; if (Math.max(c[0], d[0]) < x0 || Math.min(c[0], d[0]) > x1 || Math.max(c[1], d[1]) < z0 || Math.min(c[1], d[1]) > z1) continue;
      const sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue; const u = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, v = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den; if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      out.push({ i: i, u: u, j: j, v: v, x: a[0] + rx * u, z: a[1] + rz * u }); } }
  return out;
}
/* Weg auf einem Rand ab Stelle (i, u) in Richtung sg: Punkte mit Bogenlänge, höchstens max m */
function weg(P, i, u, sg, max) {
  const W = [[P[i][0] + (P[i + 1][0] - P[i][0]) * u, P[i][1] + (P[i + 1][1] - P[i][1]) * u, 0]]; let k = sg > 0 ? i + 1 : i, l = 0;
  while (k >= 0 && k < P.length && l < max) { const a = W[W.length - 1], q = P[k], s = Math.hypot(q[0] - a[0], q[1] - a[1]); if (s > 1e-6) { if (l + s > max) { const f = (max - l) / s; W.push([a[0] + (q[0] - a[0]) * f, a[1] + (q[1] - a[1]) * f, max]); return W; } l += s; W.push([q[0], q[1], l]); } k += sg; }
  return W;
}
function auf(W, t) { for (let k = 1; k < W.length; k++) if (W[k][2] >= t) { const a = W[k - 1], b = W[k], s = b[2] - a[2] || 1, f = (t - a[2]) / s; return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, tx: (b[0] - a[0]) / s, tz: (b[1] - a[1]) / s }; } const a = W[W.length - 2] || W[0], b = W[W.length - 1], s = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: b[0], z: b[1], tx: (b[0] - a[0]) / s, tz: (b[1] - a[1]) / s }; }

function ecken(K) {   /* K.str = [{ r, a, b, st: Streifen }] → K.kurven = [{ poly, bez, ra, rb }] */
  const E = [], T = K.str; T.forEach((q) => { q.rand = rand(q.r, q.a - 90, q.b + 90); });
  const frei = (x, z, ohne) => T.every((q) => ohne.indexOf(q) >= 0 || q.st.bei(x, z) > -0.05);
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) T[i].rand.forEach((P, pi) => T[j].rand.forEach((Q, qi) => schnitte(P, Q).forEach((X) => {
    if (!frei(X.x, X.z, [T[i], T[j]])) return;
    /* freie Seite: vom Schnittpunkt auf dem Rand von A weg aus B heraus und umgekehrt */
    const ri = (A, k, u, B) => { let g = 0; [1, -1].forEach((sg) => { const W = weg(A, k, u, sg, 1.2); if (W.length < 2) return; const e = W[W.length - 1]; if (B.st.bei(e[0], e[1]) > 0.02) g = g ? 2 : sg; }); return g; };
    const ga = ri(P, X.i, X.u, T[j]), gb = ri(Q, X.j, X.v, T[i]); if (Math.abs(ga) !== 1 || Math.abs(gb) !== 1) return;
    E.push({ x: X.x, z: X.z, A: T[i], B: T[j], WA: weg(P, X.i, X.u, ga, 90), WB: weg(Q, X.j, X.v, gb, 90) });
  })));
  /* wie lang ist der Rand ab der Ecke frei? Ende an einem anderen Streifen (= dort sitzt die nächste Ecke) → höchstens knapp die Hälfte */
  const laenge = (W, eig) => { let l = W[W.length - 1][2]; for (let t = 1; t < l; t += 1) { const p = auf(W, t); for (const q of T) if (q !== eig && q.st.bei(p.x, p.z) < -0.02) return t * 0.47; } return l - 0.5; };
  K.kurven = [];
  E.forEach((e) => {
    const a = auf(e.WA, 0.5), b = auf(e.WB, 0.5); let phi = Math.acos(clamp(a.tx * b.tx + a.tz * b.tz, -1, 1)); if (phi > Math.PI - 0.06 || phi < 0.05) return;
    const wa = e.A.st.hw * 2, wb = e.B.st.hw * 2, kl = Math.min(wa, wb), pk = [e.A.r, e.B.r].some((r) => TYPEN[r.typ].mark === "parkspot"), pi = [e.A.r, e.B.r].some((r) => TYPEN[r.typ].mark === "piste");
    const R = kl * (pk ? 0.7 : pi ? 1.5 : 1.25), la = laenge(e.WA, e.A), lb = laenge(e.WB, e.B); let t = Math.min(R / Math.tan(phi / 2), 75); const ta = Math.min(t, la), tb = Math.min(t, lb); if (Math.min(ta, tb) < 0.4) return;
    /* etwas ungleiche Schenkel sind erlaubt (bis 1 : 2), das gibt trotzdem eine glatte Kurve */
    const t1 = Math.min(ta, tb * 2), t2 = Math.min(tb, ta * 2), p = auf(e.WA, t1), q = auf(e.WB, t2), kf = 4 / 3 * Math.tan((Math.PI - phi) / 4) * Math.tan(phi / 2), n = Math.max(8, Math.ceil((t1 + t2) / 2.5)), bez = [];
    const c1x = p.x - p.tx * t1 * kf, c1z = p.z - p.tz * t1 * kf, c2x = q.x - q.tx * t2 * kf, c2z = q.z - q.tz * t2 * kf;
    for (let k = 0; k <= n; k++) { const s = k / n, m = 1 - s; bez.push([m * m * m * p.x + 3 * m * m * s * c1x + 3 * m * s * s * c2x + s * s * s * q.x, m * m * m * p.z + 3 * m * m * s * c1z + 3 * m * s * s * c2z + s * s * s * q.z]); }
    /* Füllfläche: Kurve, dann ein Stück in beide Streifen hinein, damit innen keine Naht bleibt */
    const rein = (W, tt, st) => { const v = auf(W, tt), o = Math.min(3, st.hw * 0.6), n1 = [v.x - v.tz * 0.5, v.z + v.tx * 0.5], s = st.bei(n1[0], n1[1]) < 0 ? 1 : -1; return [v.x - v.tz * o * s, v.z + v.tx * o * s]; };
    const poly = bez.slice(); const hin = (W, tt, st, um) => { const L = []; const m = Math.max(1, Math.ceil(tt / 6)); for (let k = 0; k <= m; k++) L.push(rein(W, tt * k / m, st)); return um ? L.reverse() : L; };
    hin(e.WB, t2, e.B.st, true).forEach((v) => poly.push(v)); { let bx = -(a.tx + b.tx), bz = -(a.tz + b.tz); const l = Math.hypot(bx, bz) || 1; poly.push([e.x + bx / l * 2, e.z + bz / l * 2]); } hin(e.WA, t1, e.A.st, false).forEach((v) => poly.push(v));
    const kb = [1e9, 1e9, -1e9, -1e9]; poly.forEach((v) => { kb[0] = Math.min(kb[0], v[0]); kb[1] = Math.min(kb[1], v[1]); kb[2] = Math.max(kb[2], v[0]); kb[3] = Math.max(kb[3], v[1]); });
    K.kurven.push({ poly: poly, box: kb, piste: pi, A: e.A, B: e.B, pa: p, pb: q });
  });
}
function polySd(P, x, z) { let d = 1e18, c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j], ex = b[0] - a[0], ez = b[1] - a[1], u = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), dx = x - a[0] - ex * u, dz = z - a[1] - ez * u; d = Math.min(d, dx * dx + dz * dz); if ((a[1] > z) !== (b[1] > z) && x < ex * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c ? -Math.sqrt(d) : Math.sqrt(d); }

// ---------- 3. Bereiche sammeln ----------
const mitte = (r, d) => { const s = r.secAt(d); return s.p; };
function streifenVon(r, a, b) { const S = r.S, m = S.length; let i0 = 0, i1 = m - 1; if (r.closed) { i0 = 0; i1 = m; } else { while (i0 + 1 < m && S[i0 + 1].d < a) i0++; while (i1 > 0 && S[i1 - 1].d > b) i1--; if (i1 <= i0) { i0 = Math.max(0, i0 - 1); i1 = Math.min(m - 1, i0 + 1); } } return new Streifen(r, i0, i1); }

/* Länge des Bereichs je Streifen: so weit, bis kein anderer Streifen näher als LB ist und keine Kurve mehr anliegt */
function ausdehnen(K) {
  let mehr = false;
  K.str.forEach((q) => {
    const r = q.r, pr = (d) => { const s = r.secAt(d), hw = s.w / 2; for (const o of K.str) if (o !== q) for (let k = -2; k <= 2; k++) if (o.st.bei(s.p.x + s.r.x * hw * k / 2, s.p.z + s.r.z * hw * k / 2) < LB) return true; return false; };
    let a = q.a, b = q.b; for (let k = 0; k < 22 && (r.closed || a > 0) && pr(a - 2); k++) a -= 2; for (let k = 0; k < 22 && (r.closed || b < r.len) && pr(b + 2); k++) b += 2;
    K.kurven.forEach((e) => { [[e.A, e.pa], [e.B, e.pb]].forEach(([o, p]) => { if (o !== q) return; q.st.bei(p.x, p.z); let d = q.st.pos; if (r.closed) { while (d < (a + b) / 2 - r.len / 2) d += r.len; while (d > (a + b) / 2 + r.len / 2) d -= r.len; } a = Math.min(a, d - 2); b = Math.max(b, d + 2); }); });
    if (!r.closed) { if (a < 8) a = 0; if (b > r.len - 8) b = r.len; a = Math.max(0, a); b = Math.min(r.len, b); } else if (b - a > r.len) { a = 0; b = r.len; }
    if (a < q.a - 0.01 || b > q.b + 0.01) mehr = true; q.a = Math.min(a, q.a); q.b = Math.max(b, q.b);
  }); return mehr;
}

function sammeln(R) {
  const Kb = R.map(kaesten), voll = R.map((r) => new Streifen(r, 0, r.closed ? r.S.length : r.S.length - 1)), Kn = [];
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const A = kontakte(R[i], R[j], Kb[i], Kb[j], voll[j]), B = kontakte(R[j], R[i], Kb[j], Kb[i], voll[i]);
    if (!A.length || !B.length) { const X = A.length ? A : B; if (!X.length) continue; const r = A.length ? R[i] : R[j], v = A.length ? voll[j] : voll[i], Y = X.map((q) => { const p = mitte(r, (q[0] + q[1]) / 2); v.bei(p.x, p.z); return [v.pos - 1, v.pos + 1]; }); (A.length ? B : A).push(...Y); }
    /* Kontakt auf A und B paaren: nächstgelegene Mitten */
    A.forEach((a) => { const p = mitte(R[i], (a[0] + a[1]) / 2); let best = null; B.forEach((b) => { const q = mitte(R[j], (b[0] + b[1]) / 2), d = Math.hypot(p.x - q.x, p.z - q.z); if (!best || d < best.d) best = { b: b, d: d }; }); Kn.push({ str: [{ r: R[i], a: a[0], b: a[1] }, { r: R[j], a: best.b[0], b: best.b[1] }] }); });
  }
  const verbinden = (X, Y) => { Y.str.forEach((q) => { const p = X.str.find((o) => o.r === q.r && (o.a <= q.b + 6 && q.a <= o.b + 6)); if (p) { p.a = Math.min(p.a, q.a); p.b = Math.max(p.b, q.b); } else X.str.push(q); }); };
  const nah = (X, Y) => X.str.some((q) => Y.str.some((o) => o.r === q.r && o.a <= q.b + 6 && q.a <= o.b + 6));
  let L = Kn;
  for (let it = 0; it < 14; it++) {
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) if (nah(L[a], L[b])) { verbinden(L[a], L[b]); L.splice(b, 1); b = a; }
    let mehr = false; L.forEach((K) => { if (K.fertig === K.str.length && !K.neu) return; K.str.forEach((q) => { q.st = streifenVon(q.r, q.a - 120, q.b + 120); }); ecken(K); K.neu = ausdehnen(K); if (K.neu) mehr = true; K.fertig = K.str.length; });
    if (!mehr) { let zu = false; for (let a = 0; a < L.length && !zu; a++) for (let b = a + 1; b < L.length && !zu; b++) if (nah(L[a], L[b])) zu = true; if (!zu) break; L.forEach((K) => { K.neu = true; }); }
  }
  return L;
}

// ---------- 4. Raster füllen ----------
function raster(K) {
  const T = K.str.slice().sort((a, b) => rang(a.r) - rang(b.r) || a.r.prio() - b.r.prio()), J = { feld: true, str: T, arms: T.map((q) => ({ r: q.r })), kurven: K.kurven };
  T.forEach((q) => { q.st = streifenVon(q.r, q.a - 40, q.b + 40); });
  /* Enden, die auf dem Ende eines anderen Streifens liegen: runde Kappe (sauberer Knick) */
  const kappen = []; T.forEach((q) => { if (q.r.closed) return; [[q.a <= 0.01, 0], [q.b >= q.r.len - 0.01, q.r.len]].forEach(([da, d]) => { if (!da) return; const s = q.r.secAt(d); let r = 0, inn = false; T.forEach((o) => { if (o === q) return; o.st.bei(s.p.x, s.p.z); const e = Math.min(o.st.pos, o.r.len - o.st.pos); if (o.st.sd < 0.5 || o.st.vor < 1.5 && Math.abs(o.st.d) < o.st.hw) { if (!o.r.closed && e < 1.5) r = Math.max(r, Math.min(o.st.hw, s.w / 2)); else inn = true; } }); if (r && !inn) kappen.push([s.p.x, s.p.z, r]); }); });
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const nimm = (x, z, m) => { x0 = Math.min(x0, x - m); x1 = Math.max(x1, x + m); z0 = Math.min(z0, z - m); z1 = Math.max(z1, z + m); };
  T.forEach((q) => { for (let d = q.a; ; d += 6) { const e = Math.min(d, q.b), s = q.r.secAt(e); nimm(s.L.x, s.L.z, AUS); nimm(s.R.x, s.R.z, AUS); if (e >= q.b) break; } }); K.kurven.forEach((k) => { nimm(k.box[0], k.box[1], AUS); nimm(k.box[2], k.box[3], AUS); });
  const C = (x1 - x0) * (z1 - z0) < 60000 ? RW[0] : RW[1]; x0 = Math.floor(x0 / C) * C; z0 = Math.floor(z0 / C) * C; const n = Math.ceil((x1 - x0) / C) + 1, m = Math.ceil((z1 - z0) / C) + 1, sd = new Float32Array(n * m), h = new Float32Array(n * m), wq = new Float64Array(T.length), hq = new Float64Array(T.length), dq = new Float64Array(T.length);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * C, z = z0 + j * C; let s = 1e9, W = 0, H = 0, eig = 1;
    for (let k = 0; k < T.length; k++) {
      const q = T[k], st = q.st; st.bei(x, z); dq[k] = st.sd; hq[k] = st.h; if (st.sd < s) s = st.sd; const d = Math.max(0, st.sd), w = 1 / (d * d + 0.05); W += w; H += w * st.h;
      /* Nähe zum Schnitt des eigenen Streifens: dort muss die Höhe genau die der Straße sein */
      let pos = st.pos; if (q.r.closed) { while (pos < (q.a + q.b) / 2 - q.r.len / 2) pos += q.r.len; while (pos > (q.a + q.b) / 2 + q.r.len / 2) pos -= q.r.len; }
      const t = Math.min(q.a <= 0 && !q.r.closed ? 1e9 : pos - q.a, q.b >= q.r.len && !q.r.closed ? 1e9 : q.b - pos); wq[k] = clamp((t - C) / 10, 0, 1);
    }
    let y = H / W; for (let k = 0; k < T.length; k++) { const w = 1 - smooth(clamp(dq[k] / LB, 0, 1)); if (w > 0) y = lerp(y, hq[k], w); }
    for (let k = 0; k < T.length; k++) if (wq[k] < 1) { const w = (1 - smooth(wq[k])) * (1 - smooth(clamp(dq[k] / 6, 0, 1))); y = lerp(y, hq[k], w); }
    for (const e of K.kurven) { const b = e.box; if (x < b[0] - AUS || x > b[2] + AUS || z < b[1] - AUS || z > b[3] + AUS) continue; s = Math.min(s, polySd(e.poly, x, z)); }
    for (const e of kappen) s = Math.min(s, Math.hypot(x - e[0], z - e[1]) - e[2]);
    sd[j * n + i] = s; h[j * n + i] = y;
  }
  Object.assign(J, { c: C, x0: x0, z0: z0, n: n, m: m, sd: sd, h: h, box: [x0, z0, x0 + (n - 1) * C, z0 + (m - 1) * C], fall: Math.max(4, Math.min(...T.map((q) => q.r.fall || 8))) });
  /* Schnitte: dahinter gilt wieder die Straße */
  J.cuts = []; T.forEach((q) => { if (q.a > 0 || q.r.closed) { const s = q.r.secAt(q.a), l = Math.hypot(s.t.x, s.t.z) || 1; J.cuts.push({ x: s.p.x, z: s.p.z, ux: -s.t.x / l, uz: -s.t.z / l, half: s.w / 2, q: q, st: q.st, pos: q.a, sg: -1 }); } if (q.b < q.r.len || q.r.closed) { const s = q.r.secAt(q.b), l = Math.hypot(s.t.x, s.t.z) || 1; J.cuts.push({ x: s.p.x, z: s.p.z, ux: s.t.x / l, uz: s.t.z / l, half: s.w / 2, q: q, st: q.st, pos: q.b, sg: 1 }); } });
  return J;
}
function lies(J, F, x, z) { const C = J.c, u = clamp((x - J.x0) / C, 0, J.n - 1.0001), v = clamp((z - J.z0) / C, 0, J.m - 1.0001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * J.n + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + J.n] * (1 - a) + F[k + J.n + 1] * a) * b; }
/* hinter einem Schnitt (dort zeichnet die Straße)? rand = Zugabe quer */
function hinter(J, x, z, rand, zu, lage) { for (const c of J.cuts) { const vx = x - c.x, vz = z - c.z, s = vx * c.ux + vz * c.uz; if (!(s > (zu || 0) && s < 40 && Math.abs(vx * c.uz - vz * c.ux) < c.half + rand + 3)) continue; if (c.st.bei(x, z) <= rand && !(lage && !c.q.r.closed && (c.pos - c.st.pos) * c.sg > -0.02)) return true; } return false; }   /* genau prüfen: liegt der Punkt wirklich auf dem Streifen hinter dem Schnitt (auch in Kurven)? lage: zählt nur, wenn auch seine Streckenlage dahinter liegt – sonst klafft am schrägen Schnitt ein Spalt */
const drin = (J, x, z) => x > J.box[0] && x < J.box[2] && z > J.box[1] && z < J.box[3];
const NV = new THREE.Vector3();
export function fQuery(J, x, z) {
  if (!drin(J, x, z) || lies(J, J.sd, x, z) > 0 || hinter(J, x, z, 0, 0.02, true)) return null; const h = lies(J, J.h, x, z), e = 1.5;
  NV.set(lies(J, J.h, x - e, z) - lies(J, J.h, x + e, z), 2 * e, lies(J, J.h, x, z - e) - lies(J, J.h, x, z + e)).normalize();
  return { h: h, n: NV.clone(), kind: "road", dist: 0, d: 0, br: false };
}
/* weicher Rand für die Räder: Asphalt fällt außen über 1,5 m auf das Gelände ab statt als Kante */
export function fRand(J, x, z) { if (!drin(J, x, z)) return null; const s = lies(J, J.sd, x, z); return s > 0 && s < 1.5 && !hinter(J, x, z, 1.5) ? { s: s, h: lies(J, J.h, x, z) } : null; }
export function fDist(J, x, z) { if (!drin(J, x, z) || hinter(J, x, z, 3)) return Infinity; return lies(J, J.sd, x, z); }
export function fCarve(J, x, z) {
  if (!drin(J, x, z)) return null; const s = lies(J, J.sd, x, z), M = 2.5 + J.fall; if (s > M || hinter(J, x, z, M)) return null; const h = lies(J, J.h, x, z);
  return s <= 0 ? { h: h - 0.15 - (s > -2 ? 0 : 0.05), w: 1, inside: true } : { h: h - 0.03, w: s <= 2.5 ? 1 : 1 - smooth((s - 2.5) / J.fall), inside: false };
}

// ---------- 5. Netz und Markierungen ----------
function zeichnen(J) {
  const C = J.c, P = [], N = [], Co = [], sd = J.sd, H = J.h, n = J.n, W = RCOL.asphalt.clone().multiplyScalar(0.985), UEB = 1.2;   /* 1,2 m über den Schnitt hinaus, liegt genau auf der Straße */
  const norm = (x, z) => { const e = C; return new THREE.Vector3(lies(J, H, x - e, z) - lies(J, H, x + e, z), 2 * e, lies(J, H, x, z - e) - lies(J, H, x, z + e)).normalize(); };
  const pk = (p, c, nn) => { P.push(p[0], p[1], p[2]); N.push(nn.x, nn.y, nn.z); Co.push(c.r, c.g, c.b); }, oben = new THREE.Vector3(0, 1, 0);
  const seg = [];   /* Umriss-Stücke */
  const kette = (lev, fn) => { for (let j = 0; j + 1 < J.m; j++) for (let i = 0; i + 1 < n; i++) { const k = j * n + i, v = [sd[k], sd[k + 1], sd[k + n + 1], sd[k + n]]; let a = 0; v.forEach((q) => { if (q <= lev) a++; }); if (a === 0 || a === 4) continue; const x = J.x0 + i * C, z = J.z0 + j * C, E = [[x, z], [x + C, z], [x + C, z + C], [x, z + C]], pts = []; for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if ((v[e] <= lev) !== (v[f] <= lev)) { const t = (lev - v[e]) / (v[f] - v[e]); pts.push([E[e][0] + (E[f][0] - E[e][0]) * t, E[e][1] + (E[f][1] - E[e][1]) * t]); } } if (pts.length === 2) fn(pts[0], pts[1]); else if (pts.length === 4) { fn(pts[0], pts[1]); fn(pts[2], pts[3]); } } };
  for (let j = 0; j + 1 < J.m; j++) for (let i = 0; i + 1 < n; i++) {
    const k = j * n + i, v = [sd[k], sd[k + n], sd[k + n + 1], sd[k + 1]]; if (v[0] > 0 && v[1] > 0 && v[2] > 0 && v[3] > 0) continue; const x = J.x0 + i * C, z = J.z0 + j * C; if (hinter(J, x + C / 2, z + C / 2, 1, UEB)) continue;
    const E = [[x, H[k], z], [x, H[k + n], z + C], [x + C, H[k + n + 1], z + C], [x + C, H[k + 1], z]], poly = [];
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, a = v[e], b = v[f]; if (a <= 0) poly.push(E[e]); if ((a <= 0) !== (b <= 0)) { const t = a / (a - b); poly.push([lerp(E[e][0], E[f][0], t), lerp(E[e][1], E[f][1], t), lerp(E[e][2], E[f][2], t)]); } }
    const nn = poly.map((p) => norm(p[0], p[2])); for (let e = 1; e + 1 < poly.length; e++) { pk(poly[0], W, nn[0]); pk(poly[e], W, nn[e]); pk(poly[e + 1], W, nn[e + 1]); }
  }
  const yy = (x, z, o) => lies(J, H, x, z) + o, viereck = (a, b, c, d, col, nv) => {   /* Vorderseite immer zur Normale hin, sonst wird die Linie dunkel gezeichnet */
    const o = nv || oben, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = (u[1] * w[2] - u[2] * w[1]) * o.x + (u[2] * w[0] - u[0] * w[2]) * o.y + (u[0] * w[1] - u[1] * w[0]) * o.z;
    (g >= 0 ? [a, b, d, b, c, d] : [a, d, b, b, d, c]).forEach((p) => pk(p, col, o)); };
  /* Seitenwand am Rand */
  kette(0, (a, b) => { if (hinter(J, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1, 1)) return; const ya = yy(a[0], a[1], 0), yb = yy(b[0], b[1], 0), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, nv = new THREE.Vector3(lies(J, sd, mx + 0.7, mz) - lies(J, sd, mx - 0.7, mz), 0, lies(J, sd, mx, mz + 0.7) - lies(J, sd, mx, mz - 0.7)).normalize(); viereck([a[0], ya, a[1]], [a[0], ya - 1.3, a[1]], [b[0], yb - 1.3, b[1]], [b[0], yb, b[1]], RCOL.skirt, nv); });
  /* Randlinien 0,2–0,32 m innen: weiß an der Piste, sonst gelb. Beide Kanten kommen aus demselben Raster, die Linie läuft daher ohne Knick um jede Kurve */
  const pisten = J.str.filter((q) => TYPEN[q.r.typ].mark === "piste");
  kette(-0.26, (a, b) => {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (hinter(J, mx, mz, 1, 1)) return; const w = pisten.some((q) => Math.abs(q.st.bei(mx, mz) + 0.26) < 0.12) ? RCOL.line : RCOL.yellow;
    const g = (p) => { const e = 0.6, x = lies(J, sd, p[0] + e, p[1]) - lies(J, sd, p[0] - e, p[1]), z = lies(J, sd, p[0], p[1] + e) - lies(J, sd, p[0], p[1] - e), l = Math.hypot(x, z) || 1; return [x / l * 0.06, z / l * 0.06]; }, ga = g(a), gb = g(b), V = (p, q, s) => { const x = p[0] + q[0] * s, z = p[1] + q[1] * s; return [x, yy(x, z, 0.02), z]; };
    viereck(V(a, ga, 1), V(a, ga, -1), V(b, gb, -1), V(b, gb, 1), w);
  });
  /* Piste läuft durch: Mittellinie mit demselben Takt wie auf der Bahn (30 m Strich, 20 m Lücke) */
  pisten.forEach((q) => { const r = q.r; if (r.closed) return; const D0 = 90; for (let k = 0; D0 + k * 50 + 30 <= r.len - D0; k++) { const a = Math.max(q.a, D0 + k * 50), b = Math.min(q.b, D0 + k * 50 + 30); if (b - a < 0.1) continue; const m = Math.ceil((b - a) / 3); for (let i = 0; i < m; i++) { const s = r.secAt(lerp(a, b, i / m)), t = r.secAt(lerp(a, b, (i + 1) / m)), w = clamp(s.w * 0.02, 0.45, 1.1) / 2, V = (e, o) => { const x = e.p.x + e.r.x * o, z = e.p.z + e.r.z * o; return [x, yy(x, z, 0.021), z]; }; viereck(V(s, -w), V(s, w), V(t, w), V(t, -w), RCOL.line); } } });
  /* gelbe Leitlinien (Rollweg, Parkplatz): Die Mittellinie läuft gerade durch, an jeder Stelle, an der sich zwei Mittellinien treffen, verbindet eine Kurve jede sinnvolle Richtung */
  const mk = (q) => TYPEN[q.r.typ].mark, streif = (T) => {   /* Linienzug aus [x, z] */
    const m = T.length - 1; if (m < 1) return; const nm = T.map((v, i) => { const a = T[Math.max(0, i - 1)], b = T[Math.min(m, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * 0.1, (b[0] - a[0]) / l * 0.1]; });
    const V = (i, s) => { const x = T[i][0] + nm[i][0] * s, z = T[i][1] + nm[i][1] * s; return [x, yy(x, z, 0.022), z]; }; for (let i = 0; i < m; i++) viereck(V(i, -1), V(i, 1), V(i + 1, 1), V(i + 1, -1), RCOL.yellow); };
  const ML = J.str.map((q) => { const L = [], n = Math.max(1, Math.ceil((q.b - q.a) / 3)); for (let k = 0; k <= n; k++) { const d = lerp(q.a, q.b, k / n), p = q.r.secAt(d).p; L.push([p.x, p.z, d]); } return L; }), treff = [];
  for (let i = 0; i < ML.length; i++) for (let j = i + 1; j < ML.length; j++) {
    const A = J.str[i], B = J.str[j], X = schnitte(ML[i], ML[j]).map((x) => ({ i: i, j: j, pa: lerp(ML[i][x.i][2], ML[i][x.i + 1][2], x.u), pb: lerp(ML[j][x.j][2], ML[j][x.j + 1][2], x.v) }));
    /* Enden, die auf der anderen Mittellinie aufhören (Einmündung), ohne sie zu kreuzen */
    [[A, B, 0], [B, A, 1]].forEach(([e, o, sw]) => { if (e.r.closed) return; [[e.a <= 0.01, 0], [e.b >= e.r.len - 0.01, e.r.len]].forEach(([da, d]) => { if (!da) return; const p = e.r.secAt(d).p; if (o.st.bei(p.x, p.z) > 0.5) return; const T = sw ? { i: i, j: j, pa: o.st.pos, pb: d } : { i: i, j: j, pa: d, pb: o.st.pos }; X.push(T); }); });
    X.forEach((x) => { if (!treff.some((t) => t.i === x.i && t.j === x.j && Math.abs(t.pa - x.pa) < 12 && Math.abs(t.pb - x.pb) < 12)) treff.push(x); });
  }
  const weglass = J.str.map(() => []);
  treff.forEach((t) => {
    const A = J.str[t.i], B = J.str[t.j]; if (mk(A) === "piste" && mk(B) === "piste") return;
    const nach = (k, pos, sg) => { let l = sg > 0 ? J.str[k].b - pos : pos - J.str[k].a; treff.forEach((o) => { if (o === t) return; const p = o.i === k ? o.pa : o.j === k ? o.pb : null; if (p != null && (p - pos) * sg > 1) l = Math.min(l, (p - pos) * sg * 0.5); }); return l; };
    const C0 = A.r.secAt(t.pa).p, richt = (q, pos, sg) => { const s = q.r.secAt(pos), l = Math.hypot(s.t.x, s.t.z) || 1; return { x: s.t.x / l * sg, z: s.t.z / l * sg }; };
    [1, -1].forEach((sa) => [1, -1].forEach((sb) => {
      const la = nach(t.i, t.pa, sa), lb = nach(t.j, t.pb, sb); if (la < 6 || lb < 6) return; const u = richt(A, t.pa, sa), v = richt(B, t.pb, sb), c = u.x * v.x + u.z * v.z; if (c > 0.72) return;   /* spitze Kehren weglassen */
      const w = Math.min(60, 1.3 * Math.max(A.st.hw, B.st.hw) + 14), l = Math.min(la, lb, w), p = A.r.secAt(t.pa + sa * l).p, q = B.r.secAt(t.pb + sb * l).p, m = Math.max(10, Math.ceil(l / 1.5)), T = [], up = richt(A, t.pa + sa * l, sa), uq = richt(B, t.pb + sb * l, sb), wp = 0.62 * Math.hypot(p.x - C0.x, p.z - C0.z), wq = 0.62 * Math.hypot(q.x - C0.x, q.z - C0.z);
      for (let k = 0; k <= m; k++) { const f = k / m, g = 1 - f, a = [p.x - up.x * wp, p.z - up.z * wp], b = [q.x - uq.x * wq, q.z - uq.z * wq]; T.push([g * g * g * p.x + 3 * g * g * f * a[0] + 3 * g * f * f * b[0] + f * f * f * q.x, g * g * g * p.z + 3 * g * g * f * a[1] + 3 * g * f * f * b[1] + f * f * f * q.z]); }
      streif(T);
      /* endet ein Streifen hier, hört seine Mittellinie am Kurvenanfang auf */
      [[A, t.pa, sa, t.i], [B, t.pb, sb, t.j]].forEach(([e, pos, sg, k]) => { if (e.r.closed) return; if (pos < 3 && sg > 0) weglass[k].push([-1, pos + l]); if (pos > e.r.len - 3 && sg < 0) weglass[k].push([pos - l, e.r.len + 1]); });
    }));
  });
  J.str.forEach((q, k) => {
    if (mk(q) === "piste") return; const T = ML[k]; let L = [];
    const ein = mk(q) === "parkspot" ? 3 : 0;   /* freies Parkplatz-Ende: 3 m Abstand wie auf der Straße selbst */
    T.forEach((p) => { const zu = weglass[k].some((w) => p[2] > w[0] + 3.2 && p[2] < w[1] - 3.2) || pisten.some((o) => o.st.bei(p[0], p[1]) < 0) || (ein && ((p[2] < ein && !weglass[k].length) || (p[2] > q.r.len - ein && !weglass[k].length))); if (zu) { streif(L); L = []; } else L.push([p[0], p[1]]); }); streif(L);
  });
  J.netz = { P: new Float32Array(P), N: new Float32Array(N), Co: new Float32Array(Co) };
}

// ---------- Aufruf ----------
let CACHE = new Map();
const kenn = (r) => { let h = 17; const f = (v) => { h = (Math.imul(h, 31) + Math.round(v * 100)) | 0; }; r.S.forEach((s, i) => { if (i % 3 === 0 || i === r.S.length - 1) { f(s.p.x); f(s.p.y); f(s.p.z); f(s.tan * 50); f(s.w); f(s.br ? 1 : 0); } }); return r.typ + ":" + r.S.length + ":" + h + ":" + (r.closed ? 1 : 0); };
export function baueRollfeld(roads) {
  const R = roads.filter(istRollfeld); if (R.length < 2) { CACHE.clear(); return []; }
  const id = new Map(R.map((r) => [r, kenn(r)])), alt = CACHE, neu = CACHE = new Map(), L = sammeln(R), out = [];
  L.forEach((K) => {
    if (K.str.length < 2) return; const key = K.str.map((q) => id.get(q.r) + "@" + q.a.toFixed(1) + "-" + q.b.toFixed(1)).sort().join("|"); let J = alt.get(key);
    if (J) { const T = K.str.slice().sort((a, b) => rang(a.r) - rang(b.r) || a.r.prio() - b.r.prio()); J.arms = T.map((q) => ({ r: q.r })); J.str = T; J.cuts.forEach((c) => { c.q = T.find((q) => q.a === c.q.a && q.b === c.q.b && id.get(q.r) === c.kn) || c.q; }); }
    else { J = raster(K); J.cuts.forEach((c) => { c.kn = id.get(c.q.r); }); zeichnen(J); }
    neu.set(key, J); out.push(J);
    K.str.forEach((q) => { let a = q.a, b = q.b; if (!q.r.closed) { if (a <= 0.5) { a = 0; q.r.jEnd[0] = true; } if (b >= q.r.len - 0.5) { b = q.r.len; q.r.jEnd[1] = true; } } else if (a < 0) { q.r.jz.push([a + q.r.len, q.r.len]); a = 0; } q.r.jz.push([a, b]); });
  });
  return out;
}
