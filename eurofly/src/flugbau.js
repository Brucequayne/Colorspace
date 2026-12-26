// ===== flugbau.js · Baukasten: Flügel, Rümpfe, Leitwerke, Triebwerke und Räder aus wenigen Maßen (seit v0.44) =====
// Baut fertige Netze im Format von planemesh.js ({ p, f }, linke Hälfte x ≥ 0, vorne = +z, Boden y = 0). Genutzt für die Bolder B-250 (standardflugzeuge.js)
// und für die mitgelieferten Prefabs (prefabs.js). Rechnet nur, braucht weder Three.js noch andere Module; gleiche Eingabe ergibt immer dasselbe Netz.
//
// Flügel: tab = Zeilen [x, Vorderkante z, Tiefe, Höhe y, Dicke/Tiefe], dazwischen gerade. Klappen, Querruder, Störklappen und Flaptracks sitzen genau in den Ausschnitten.
// Rumpf: Zeilen [Abstand von der Nase, y unten, y oben, halbe Breite], dazwischen weich.
const r3 = (v) => Math.round(v * 1000) / 1000, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const FARBE = { weiss: "#D6D9DB", bauch: "#A3AAB0", fluegel: "#838B92", dunkelgrau: "#6A737A", akzent: "#17405A", metall: "#B9BDC1", dunkel: "#1B1D20", gummi: "#17181A" };
const M = (c, r, m) => ({ c: c, r: r == null ? 0.4 : r, m: m == null ? 0.18 : m, t: "" });
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const netz = () => ({ p: [], f: [] });
const pt = (m, q) => { m.p.push(q.map(r3)); return m.p.length - 1; };
const mitte = (m, v) => { const c = [0, 0, 0]; v.forEach((i) => m.p[i].forEach((q, k) => { c[k] += q / v.length; })); return c; };
function nrm(m, v) { const n = [0, 0, 0]; for (let i = 0; i < v.length; i++) { const a = m.p[v[i]], b = m.p[v[(i + 1) % v.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return n; }
/* Fläche mit gewünschter Richtung; doppelte Ecken fallen weg */
function fl(m, v, want, P) { const u = []; v.forEach((i) => { const q = m.p[i]; if (!u.some((j) => Math.hypot(...sub(m.p[j], q)) < 2e-3)) u.push(i); }); if (u.length < 3) return; const n = nrm(m, u); if (Math.hypot(...n) < 1e-7) return; if (dot(n, want) < 0) u.reverse(); m.f.push(Object.assign({ v: u }, P)); }
/* Kurve ohne Überschwinger durch die Stützpunkte */
function kurve(X, Y) {
  const n = X.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i])); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 0; while (x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (x - X[i]) / h, a = t * t * t, b = t * t; return (2 * a - 3 * b + 1) * Y[i] + (a - 2 * b + t) * h * m[i] + (-2 * a + 3 * b) * Y[i + 1] + (a - b) * h * m[i + 1]; };
}
/* Körper aus Ringen quer zur Längsachse: S = [[z, y Mitte, Breite rx, unten ryU, oben ryO, x0]], von hinten nach vorne; halb = nur x ≥ 0 */
function ringe(m, S, N, halb, P, caps, n) {
  const K = halb ? N / 2 + 1 : N, e = 2 / (n || 2), id = S.map((q) => { const L = []; for (let k = 0; k < K; k++) { const a = halb ? k / (K - 1) * Math.PI : k / N * 2 * Math.PI, s = Math.sin(a), c = -Math.cos(a), ss = Math.sign(s) * Math.pow(Math.abs(s), e), cc = Math.sign(c) * Math.pow(Math.abs(c), e); L.push(pt(m, [(q[5] || 0) + (halb && (k === 0 || k === K - 1) ? 0 : q[2] * ss), q[1] + (c < 0 ? q[3] : q[4]) * cc, q[0]])); } return L; });
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < (halb ? K - 1 : N); k++) {
    const k1 = (k + 1) % K, v = [id[i][k], id[i][k1], id[i + 1][k1], id[i + 1][k]], c = mitte(m, v), dz = S[i + 1][0] - S[i][0], dr = (S[i + 1][2] + S[i + 1][4]) - (S[i][2] + S[i][4]), R = [c[0] - (S[i][5] || 0), c[1] - (S[i][1] + S[i + 1][1]) / 2], l = Math.hypot(...R) || 1;
    fl(m, v, [R[0] / l * dz, R[1] / l * dz, -dr / 2], typeof P === "function" ? P(i, k) : P);
  }
  if (caps) { if (caps[0]) fl(m, id[0], [0, 0, -1], caps[0]); if (caps[1]) fl(m, id[S.length - 1], [0, 0, 1], caps[1]); } return id;
}

// ---------- Rumpf ----------
/* o: { zN: z der Nase, zeilen, ringe (Abstände von der Nase), farbe(i, k, s), K, n } n(s) = Rundung des Querschnitts (v0.54): 2 = Ellipse, größer = kastiger */
export function rumpf(o) {
  const Z = o.zeilen, X = Z.map((q) => q[0]), kU = kurve(X, Z.map((q) => q[1])), kO = kurve(X, Z.map((q) => q[2])), kW = kurve(X, Z.map((q) => q[3])), K = o.K || 25, m = netz(), R = o.ringe, oben = M(FARBE.weiss);
  const id = R.map((s) => { const L = [], u = kU(s), h = kO(s), w = kW(s), yc = lerp(u, h, 0.49), ex = o.n ? 2 / o.n(s) : 1; for (let k = 0; k < K; k++) { const a = k / (K - 1) * Math.PI, c0 = -Math.cos(a), c = ex === 1 ? c0 : Math.sign(c0) * Math.pow(Math.abs(c0), ex), si = ex === 1 ? Math.sin(a) : Math.pow(Math.max(0, Math.sin(a)), ex); L.push(pt(m, [k === 0 || k === K - 1 ? 0 : w * si, yc + (c < 0 ? yc - u : h - yc) * c, o.zN - s])); } return L; });
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < K - 1; k++) { const v = [id[i][k], id[i][k + 1], id[i + 1][k + 1], id[i + 1][k]], c = mitte(m, v), s = (R[i] + R[i + 1]) / 2, yc = lerp(kU(s), kO(s), 0.49), vorn = kW(R[i + 1]) - kW(R[i]); fl(m, v, [c[0] + 1e-3, c[1] - yc, vorn * 1.2], o.farbe ? o.farbe(i, k, s, c) : oben); }
  fl(m, id[0], [0, 0, 1], o.farbe ? o.farbe(0, 12, 0, [0, 0, 0]) : oben); fl(m, id[R.length - 1], [0, 0, -1], M(FARBE.dunkel, 0.7, 0.3)); return m;
}
/* Verkehrsflugzeug-Rumpf aus Länge, Breite und Höhe: Nase und Heck sind an der B-250 ausgemessen und werden mitskaliert */
const NASE = [[0, 0.345, 0.375, 0.03], [0.1, 0.285, 0.43, 0.17], [0.3, 0.23, 0.487, 0.31], [0.7, 0.178, 0.553, 0.475], [1.2, 0.13, 0.604, 0.62], [1.6, 0.1, 0.65, 0.7], [2, 0.07, 0.732, 0.775], [2.5, 0.044, 0.805, 0.845], [3.2, 0.018, 0.885, 0.908], [4, 0.006, 0.942, 0.955], [5, 0, 0.982, 0.988], [6.2, 0, 0.998, 1], [7.4, 0, 1, 1]];
const HECK = [[0, 0, 1, 1], [2, 0.038, 1, 0.99], [4, 0.142, 0.998, 0.94], [6, 0.277, 0.99, 0.833], [8, 0.424, 0.968, 0.665], [10, 0.572, 0.932, 0.45], [11.4, 0.672, 0.894, 0.262], [12, 0.722, 0.862, 0.13]];
export function rumpfZeilen(L, W, H, yU, nf, hf) { const r = W / 3.76, a = r * (nf || 1), b = r * (hf || 1), y = (u) => yU + u * H, z = NASE.map((q) => [q[0] * a, y(q[1]), y(q[2]), q[3] * W / 2]); HECK.forEach((q) => z.push([L - (12 - q[0]) * b, y(q[1]), y(q[2]), q[3] * W / 2])); return z; }
export function rumpfRinge(L, W, nf, hf, schritt) {
  const r = W / 3.76, a = r * (nf || 1), b = r * (hf || 1), N = [0, 0.05, 0.14, 0.3, 0.52, 0.82, 1.2, 1.65, 2.15, 2.7, 3.3, 4, 4.85, 5.9, 7.4].map((q) => q * a), H = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10.8, 11.4, 11.8, 12].map((q) => L - (12 - q) * b), n = Math.max(1, Math.round((H[0] - N[N.length - 1]) / (schritt || 1.55))), z = N[N.length - 1];
  for (let i = 1; i < n; i++) N.push(lerp(z, H[0], i / n)); return N.concat(H).map(r3);
}
/* Verkleidung zwischen Flügel und Rumpf (eigenes Rumpfteil): zv/zh = Anfang und Ende, w = halbe Breite, yU = Unterkante, yc = Mitte, ho = Höhe darüber */
export function bauchwanne(zv, zh, w, yU, yc, ho, farbe) {
  const m = netz(), U = [[0, 0.03, 0.05], [0.05, 0.48, 0.45], [0.12, 0.8, 0.74], [0.22, 0.96, 0.95], [0.36, 1, 1.03], [0.58, 1, 1.05], [0.74, 0.96, 1], [0.86, 0.76, 0.76], [0.95, 0.42, 0.4], [1, 0.03, 0.05]]; ringe(m, U.map((q) => [lerp(zv, zh, q[0]), yc, w * q[1], (yc - yU) * q[2], ho * q[1]]).reverse(), 32, true, M(farbe || FARBE.bauch), [M(farbe || FARBE.bauch), M(farbe || FARBE.bauch)], 2.3);
  m.p.forEach((q) => { q[1] = r3(Math.max(q[1], yU)); }); m.t = "body"; m.n = "Flügelverkleidung"; m.pa = "wing"; return m;
}
/* Verkleidung mit freiem Verlauf (v0.49): Z = Zeilen [z, halbe Breite, y unten, y Mitte, y oben] von hinten nach vorne, n = Rundung (2 = Ellipse, größer = kastiger), N = Punkte rundum */
export function verkleidung(Z, name, farbe, pa, n, N) { const m = netz(), P = M(farbe || FARBE.weiss); ringe(m, Z.map((q) => [q[0], q[3], q[1], q[3] - q[2], q[4] - q[3]]), N || 32, true, P, [P, P], n || 2.3); m.t = "body"; m.n = name; if (pa) m.pa = pa; return m; }
/* Strebe oder Federbein (v0.54): stromlinienförmiges Rohr durch die Punkte P = [[x, y, z, halbe Dicke, halbe Tiefe], …], vorne rund, hinten spitz */
export function strebe(P, name, farbe, pa) {
  const m = netz(), Q = M(farbe || FARBE.weiss), N = 14, id = P.map((q, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l, d[0] / l], L = []; for (let k = 0; k < N; k++) { const w = k / N * 2 * Math.PI, z = Math.cos(w), t = Math.sin(w) * (z < 0 ? 1 + 0.55 * z : 1); L.push(pt(m, [q[0] + n[0] * t * q[3], q[1] + n[1] * t * q[3], q[2] + z * q[4]])); } return L; });
  for (let i = 0; i < id.length - 1; i++) { const c0 = mitte(m, id[i].concat(id[i + 1])); for (let k = 0; k < N; k++) { const v = [id[i][k], id[i][(k + 1) % N], id[i + 1][(k + 1) % N], id[i + 1][k]], c = mitte(m, v); fl(m, v, sub(c, c0), Q); } }
  const E = P.length - 1, r = (i, j) => sub(P[i].slice(0, 3), P[j].slice(0, 3)); fl(m, id[0], r(0, 1), Q); fl(m, id[E], r(E, E - 1), Q); m.t = "body"; m.n = name; if (pa) m.pa = pa; return m;
}
/* Antenne: flache Finne; oben = −1 zeigt nach unten */
export function antenne(z, y, oben, L, H, name) { const m = netz(), h = H * (oben < 0 ? -1 : 1), P = M("#E4E6E8"), q = [[0, y, z], [0.03, y, z - L * 0.35], [0, y, z - L], [0, y + h, z - L * 0.55], [0.018, y + h, z - L * 0.8], [0, y + h, z - L * 1.05]].map((v) => pt(m, v)); fl(m, [q[0], q[1], q[4], q[3]], [1, 0, 0.3], P); fl(m, [q[1], q[2], q[5], q[4]], [1, 0, -0.3], P); fl(m, [q[3], q[4], q[5]], [0, h, 0], P); fl(m, [q[0], q[1], q[2]], [0, -h, 0], P); m.t = "body"; m.n = name || "Antenne"; return m; }

// ---------- Flügel ----------
const XC = [0, 0.012, 0.04, 0.09, 0.17, 0.28, 0.4, 0.52, 0.62, 0.7, 0.78, 0.88, 1];
const dick = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * x * x * x * x) + 0.01 * x, woelb = (x, c) => (x < 0.4 ? c / 0.16 * (0.8 * x - x * x) : c / 0.36 * (0.2 + 0.8 * x - x * x));
/* Profilpunkt bei Tiefe xc, o = Oberseite: [z, Höhe über der Sehne] */
const prof = (g, xc, o) => { const a = xc * g.t, h = (woelb(xc, g.c || 0) + (o ? 1 : -1) * g.d * dick(xc)) * g.t; return [g.zv - a * Math.cos(g.inz || 0), h - (a - 0.3 * g.t) * Math.sin(g.inz || 0)]; };
const lage = (g, q) => { const s = Math.sin(g.cant || 0), c = Math.cos(g.cant || 0); return [g.x - s * q[1], g.y + c * q[1], q[0]]; };
/* Ring um das Profil: oben von hinten nach vorn, unten zurück; k < 1 = hinten bei k gerade abgeschnitten */
function ring(m, g, k) {
  const N = XC.length, L = [], ci = XC.findIndex((v) => v >= k - 1e-6), an = (i, o) => { const x = XC[i]; if (x <= k) return prof(g, x, o); const u = prof(g, k, 1), d = prof(g, k, 0), f = (i - ci) / Math.max(1, N - 1 - ci), y = (u[1] + d[1]) / 2; return o ? [u[0], lerp(u[1], y, clamp(f, 0, 1))] : [d[0], lerp(d[1], y, clamp(f, 0, 1))]; };
  for (let i = N - 1; i >= 0; i--) L.push(pt(m, lage(g, an(i, 1)))); for (let i = 1; i < N; i++) L.push(pt(m, lage(g, an(i, 0)))); return L;
}
function huelle(m, st, P) {   /* st = [{ g, k, id }] */
  const n = st[0].id.length; for (let i = 0; i < st.length - 1; i++) { const A = st[i], B = st[i + 1], stufe = Math.hypot(B.g.x - A.g.x, B.g.y - A.g.y) < 0.05, c0 = mitte(m, A.id.concat(B.id)); for (let k = 0; k < n; k++) { const k1 = (k + 1) % n, v = [A.id[k], B.id[k], B.id[k1], A.id[k1]], c = mitte(m, v); fl(m, v, stufe ? [A.k > B.k ? 1 : -1, 0, 0] : [c[0] - c0[0], c[1] - c0[1], (c[2] - c0[2]) * (k === XC.length - 1 || (k >= XC.length - 3 && k <= XC.length + 1) ? 1 : 0.04)], P(i, k, A.g)); } }
}
const tabGeo = (T, mehr) => (x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], u = clamp((x - a[0]) / (b[0] - a[0]), 0, 1), q = a.map((v, k) => lerp(v, b[k], u)); return Object.assign({ x: x, zv: q[1], t: q[2], y: q[3], d: q[4] }, mehr); };
function achseSetzen(m, ax) { const b = [1e9, -1e9, 1e9, -1e9]; m.p.forEach((q) => { b[0] = Math.min(b[0], q[2]); b[1] = Math.max(b[1], q[2]); b[2] = Math.min(b[2], q[1]); b[3] = Math.max(b[3], q[1]); }); const dz = b[1] - b[0], dy = b[3] - b[2]; m.ax = ax; m.ar = { zi: (ax.zi - b[0]) / dz, zo: (ax.zo - b[0]) / dz, yi: (ax.yi - b[2]) / dy, yo: (ax.yo - b[2]) / dy }; if (ax.xi != null) { m.ar.xi = 0; m.ar.xo = 0; } Object.keys(ax).forEach((k) => { ax[k] = r3(ax[k]); }); return m; }
/* Klappe oder Ruder: hinterer Teil des Profils mit runder Nase, a…b entlang der Spannweite */
function hinterteil(typ, n, a, b, geo, kap, P, schritt) {
  const m = netz(), X = [kap + 0.012, kap + 0.05, kap + 0.1, 0.9, 1].filter((v, i, A) => !i || v > A[i - 1] + 0.01), c = Math.max(1, Math.round((b - a) / (schritt || 1.6))), id = [];
  for (let i = 0; i <= c; i++) { const g = geo(lerp(a + 0.02, b - 0.02, i / c)), L = []; for (let j = X.length - 1; j >= 0; j--) { const q = prof(g, X[j], 1); L.push([q[0], q[1] - 0.004]); } const u = L[L.length - 1], d = prof(g, X[0], 0); [0.25, 0.5, 0.75].forEach((f) => L.push([u[0] + Math.sin(f * Math.PI) * 0.02 * g.t, lerp(u[1], d[1], f)])); for (let j = 0; j < X.length; j++) { const q = prof(g, X[j], 0); L.push([q[0], q[1] + 0.004]); } id.push(L.map((q) => pt(m, lage(g, q)))); }
  const nn = id[0].length; for (let i = 0; i < id.length - 1; i++) for (let k = 0; k < nn; k++) fl(m, [id[i][k], id[i + 1][k], id[i + 1][(k + 1) % nn], id[i][(k + 1) % nn]], k < X.length - 1 ? [0, 1, 0] : k > X.length + 2 && k < nn - 1 ? [0, -1, 0] : k === nn - 1 ? [0, 0, -1] : [0, 0, 1], P);
  fl(m, id[0], [-1, 0, 0], P); fl(m, id[id.length - 1], [1, 0, 0], P); m.t = typ; m.n = n; return m;
}
/* o: { tab, wo (Wölbung), inz, kap, klappen: [[a, b, kap?]], quer: [a, b], stoer: [[a, b]], tracks: [[x, Klappe]], winglet: { r, h, w, t, pf } | null, farbe, akz, aus: [Winkel je Stufe], schub }
   gibt { wing, parts } zurück */
export function fluegel(o) {
  const T = o.tab, xs = T[T.length - 1][0], kap = o.kap || 0.73, geo = tabGeo(T, { c: o.wo == null ? 0.018 : o.wo, inz: 0 }), g0 = (x) => { const g = geo(x); g.inz = lerp(o.inz == null ? 0.03 : o.inz, 0, clamp(x / xs, 0, 1)); return g; }, P = M(o.farbe || FARBE.fluegel, 0.42, 0.25), PV = o.nase ? M(o.nase, 0.75, 0.05) : M(FARBE.metall, 0.28, 0.7), PA = M(o.akz || o.farbe || FARBE.fluegel, 0.4, 0.2), sch = o.schritt || 1.7;
  const S = (o.klappen || []).map((q) => [q[0], q[1], q[2] || kap]).concat(o.quer ? [[o.quer[0], o.quer[1], kap]] : []).sort((a, b) => a[0] - b[0]), kn = T.map((q) => q[0]), pkt = [], rein = (x, k) => { if (!pkt.some((q) => Math.abs(q[0] - x) < 0.004)) pkt.push([x, k]); }, zwischen = (a, b, k) => { const E = [a].concat(kn.filter((x) => x > a + 0.15 && x < b - 0.15), [b]); for (let i = 0; i < E.length - 1; i++) { const n = Math.max(1, Math.round((E[i + 1] - E[i]) / sch)); for (let j = i ? 0 : 1; j < n; j++) rein(lerp(E[i], E[i + 1], j / n), k); } };
  let x = 0; rein(0, 1); S.forEach((q) => { if (q[0] - 0.012 > x + 0.02) { zwischen(x, q[0] - 0.012, 1); rein(q[0] - 0.012, 1); } rein(q[0], q[2]); zwischen(q[0], q[1], q[2]); rein(q[1], q[2]); rein(q[1] + 0.012, 1); x = q[1] + 0.012; }); if (x < xs - 0.05) { zwischen(x, xs, 1); rein(xs, 1); } pkt.sort((a, b) => a[0] - b[0]);
  const m = netz(), st = pkt.map((q) => { const g = g0(q[0]); return { g: g, k: q[1], id: ring(m, g, q[1]) }; }), W = o.winglet, nF = st.length - 1;
  if (W) {   /* Winglet mit weichem Übergang: Bogen, dann gerade nach oben */
    const e = g0(xs), l1 = W.r * W.w, l = l1 + W.h, bei = (s) => { const th = Math.min(W.w, s / W.r), dx = W.r * Math.sin(th), dy = W.r * (1 - Math.cos(th)), g = Math.max(0, s - l1), u = s / l; return { x: xs + dx + Math.cos(W.w) * g, y: e.y + dy + Math.sin(W.w) * g, zv: e.zv - W.pf * s * (0.6 + 0.4 * u), t: lerp(e.t, W.t, Math.pow(u, 0.9)), d: lerp(e.d, 0.075, Math.min(1, u * 2)), c: 0.004, inz: 0, cant: th }; };
    for (let i = 1; i <= 5; i++) { const g = bei(l1 * i / 5); st.push({ g: g, k: 1, id: ring(m, g, 1) }); } for (let i = 1; i <= 3; i++) { const g = bei(l1 + W.h * i / 3); if (i === 3) { g.t *= 0.8; g.d *= 0.5; } st.push({ g: g, k: 1, id: ring(m, g, 1) }); }
  } else { const e = g0(xs), g = Object.assign({}, e, { x: xs + Math.min(0.22, e.t * 0.12), zv: e.zv - e.t * 0.14, t: e.t * 0.72, d: e.d * 0.4 }); st.push({ g: g, k: 1, id: ring(m, g, 1) }); }
  huelle(m, st, (i, k) => (k >= XC.length - 4 && k <= XC.length + 1 ? PV : i >= nF + (W ? 3 : 1) ? PA : P)); { const e = st[st.length - 1]; fl(m, e.id, [Math.cos(e.g.cant || 0), Math.sin(e.g.cant || 0), 0], W ? PA : P); }
  // Klappen, Querruder
  const parts = [], hk = (a, b, k, f) => { const h = (x1) => { const g = g0(x1), q = prof(g, k + 0.06, f ? 0 : 1); if (f) return [q[0], g.y + q[1] - 0.05 * g.t]; const u = prof(g, k + 0.015, 0), v = prof(g, k + 0.015, 1); return [v[0], g.y + (u[1] + v[1]) / 2]; }, p = h(a), q = h(b); return { zi: p[0], zo: q[0], yi: p[1], yo: q[1] }; };
  const nK = (o.klappen || []).length; (o.klappen || []).forEach((q, i) => { const k = q[2] || kap, e = hinterteil("flap", "Klappe" + (nK < 2 ? "" : nK === 2 ? (i ? " außen" : " innen") : " " + (i + 1)), q[0], q[1], g0, k, P); e.a = (o.aus || [0, 8, 18, 28, 38]).slice(); const s = o.schub || g0((q[0] + q[1]) / 2).t * 0.09; e.s = [0, 0.45, 0.72, 0.9, 1].map((v) => r3(v * s)); e.id = "k" + (i + 1); parts.push(achseSetzen(e, hk(q[0], q[1], k, true))); });
  if (o.quer) { const e = hinterteil("ail", "Querruder", o.quer[0], o.quer[1], g0, kap, P); e.a = [22, 16]; e.s = []; parts.push(achseSetzen(e, hk(o.quer[0], o.quer[1], kap, false))); }
  // Störklappen auf der Oberseite, direkt vor den Klappen
  (o.stoer || []).forEach((q, i) => {
    const e = netz(), k = q[2] || kap, X = [k - 0.155, k - 0.1, k - 0.05, k - 0.01], PS = M(FARBE.dunkelgrau, 0.45, 0.3), mk = (x1) => { const g = g0(x1), zeile = (dy) => X.map((v) => { const w = prof(g, v, 1); return pt(e, lage(g, [w[0], w[1] + dy])); }); return [zeile(0.016), zeile(-0.03)]; }, A = mk(q[0]), B = mk(q[1]);
    for (let j = 0; j < 3; j++) { fl(e, [A[0][j], A[0][j + 1], B[0][j + 1], B[0][j]], [0, 1, 0], PS); fl(e, [A[1][j], A[1][j + 1], B[1][j + 1], B[1][j]], [0, -1, 0], PS); fl(e, [A[0][j], A[0][j + 1], A[1][j + 1], A[1][j]], [-1, 0, 0], PS); fl(e, [B[0][j], B[0][j + 1], B[1][j + 1], B[1][j]], [1, 0, 0], PS); }
    fl(e, [A[0][0], B[0][0], B[1][0], A[1][0]], [0, 0, 1], PS); fl(e, [A[0][3], B[0][3], B[1][3], A[1][3]], [0, 0, -1], PS); e.t = "brake"; e.n = "Störklappe " + (i + 1); e.a = [0, 24, 50]; e.s = [0, 0, 0]; const a = e.p[A[0][0]], b = e.p[B[0][0]]; parts.push(achseSetzen(e, { zi: a[2], zo: b[2], yi: a[1], yo: b[1] }));
  });
  // Flaptracks: vorne fest am Flügel, hinten an der Klappe, spitz auslaufend
  (o.tracks || []).forEach((q, i) => {
    const x1 = q[0], g = g0(x1), k = (o.klappen[q[1]] || [])[2] || kap, un = (c) => { const w = prof(g, Math.min(1, c), 0); return [w[0] - Math.max(0, c - 1) * g.t, g.y + w[1] - Math.max(0, c - 1) * 0.02 * g.t]; }, R = q[2] || clamp(0.036 * g.t, 0.1, 0.3), N = 12, PT = M(o.farbe || FARBE.fluegel, 0.45, 0.2);
    const bau = (L, nm, kl) => { const e = netz(), id = L.map((v) => { const w = un(v[0]), l = []; for (let j = 0; j <= N; j++) { const a = j / N * Math.PI; l.push(pt(e, [x1 + Math.cos(a) * v[1] * 0.75, w[1] + 0.05 - Math.sin(a) * v[1] * 2, w[0]])); } return l; }); for (let a = 0; a < id.length - 1; a++) { for (let j = 0; j < N; j++) { const an = (j + 0.5) / N * Math.PI; fl(e, [id[a][j], id[a][j + 1], id[a + 1][j + 1], id[a + 1][j]], [Math.cos(an), -Math.sin(an), 0], PT); } fl(e, [id[a][0], id[a][N], id[a + 1][N], id[a + 1][0]], [0, 1, 0], PT); } fl(e, id[0], [0, 0, 1], PT); fl(e, id[id.length - 1], [0, 0, -1], PT); e.t = "track"; e.n = nm; if (kl) e.kl = kl; e.a = []; e.s = []; return e; };
    parts.push(bau([[k - 0.3, 0.02], [k - 0.25, R * 0.45], [k - 0.17, R * 0.82], [k - 0.08, R], [k - 0.004, R]], "Flaptrack " + (i + 1) + " fest")); parts.push(bau([[k + 0.004, R], [k + 0.1, R * 0.95], [k + 0.2, R * 0.75], [1.04, R * 0.42], [1.13, 0.02]], "Flaptrack " + (i + 1) + " Klappe", "k" + (q[1] + 1)));
  });
  return { wing: m, parts: parts, geo: g0 };
}
/* Höhenleitwerk mit Höhenruder: tab wie beim Flügel, ruder = [a, b], kap */
export function hoehenleitwerk(o) {
  const geo = tabGeo(o.tab, { c: -0.004, inz: 0 }), xs = o.tab[o.tab.length - 1][0], k = o.kap || 0.7, P = M(o.farbe || FARBE.weiss), a = o.ruder[0], b = o.ruder[1], L = [[0, 1], [a - 0.012, 1], [a, k]], n = Math.max(2, Math.round((b - a) / 1.6)); for (let i = 1; i < n; i++) L.push([lerp(a, b, i / n), k]); L.push([b, k], [b + 0.012, 1], [xs, 1]);
  const m = netz(), st = L.map((q) => { const g = geo(q[0]); return { g: g, k: q[1], id: ring(m, g, q[1]) }; }); { const e = geo(xs), g = Object.assign({}, e, { x: xs + Math.min(0.16, e.t * 0.12), zv: e.zv - e.t * 0.14, t: e.t * 0.72, d: e.d * 0.4 }); st.push({ g: g, k: 1, id: ring(m, g, 1) }); }
  const PV = o.nase ? M(o.nase, 0.75, 0.05) : M(FARBE.metall, 0.3, 0.6); huelle(m, st, (i, j) => (j >= XC.length - 3 && j <= XC.length ? PV : P)); fl(m, st[st.length - 1].id, [1, 0, 0], P);
  const e = hinterteil("elev", "Höhenruder", a, b, geo, k, P), h = (x) => { const g = geo(x); return [prof(g, k + 0.012, 1)[0], g.y]; }, p = h(a), q = h(b); e.a = [25, 18]; e.s = []; return { htail: m, parts: [achseSetzen(e, { zi: p[0], zo: q[0], yi: p[1], yo: q[1] })] };
}
/* Seitenleitwerk mit Seitenruder: tab = [y, Vorderkante z, Tiefe, Dicke], ruder = [y0, y1]; halbes Netz an der Mitte */
export function seitenleitwerk(o) {
  const T = o.tab, geo = (y) => { let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], u = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return { zv: lerp(a[1], b[1], u), t: lerp(a[2], b[2], u), d: lerp(a[3], b[3], u), c: 0, inz: 0 }; }, k = o.kap || 0.7, a = o.ruder[0], b = o.ruder[1], y0 = T[0][0], y1 = T[T.length - 1][0], P = M(o.farbe || FARBE.akzent, 0.38, 0.15), m = netz(), N = XC.length, L = [[y0, 1]];
  T.slice(1, -1).forEach((q) => { if (q[0] < a - 0.1) L.push([q[0], 1]); }); L.push([a - 0.012, 1], [a, k]); const n = Math.max(2, Math.round((b - a) / 1.5)); for (let i = 1; i < n; i++) L.push([lerp(a, b, i / n), k]); L.push([b, k], [b + 0.012, 1], [y1, 1]);
  const te = 0.012, st = L.map((q) => { const g = geo(q[0]); return { y: q[0], k: q[1], id: XC.map((x, i) => { const w = prof(g, Math.min(x, q[1]), 1); let h = w[1]; if (x > q[1]) { const c = XC.findIndex((v) => v >= q[1] - 1e-6); h *= 1 - (i - c) / (N - 1 - c); } return pt(m, [i === 0 ? 0 : i === N - 1 && q[1] === 1 ? te : Math.max(0, h), q[0], w[0]]); }) }; }); { const e = geo(y1), g = { zv: e.zv - e.t * 0.1, t: e.t * 0.8, d: e.d * 0.35, c: 0, inz: 0 }; st.push({ y: y1 + Math.min(0.14, e.t * 0.07), k: 1, id: XC.map((x, i) => { const w = prof(g, x, 1); return pt(m, [i === 0 ? 0 : i === N - 1 ? te : Math.max(0, w[1]), y1 + Math.min(0.14, e.t * 0.07), w[0]]); }) }); }
  const PV = o.nase ? M(o.nase, 0.75, 0.05) : M(FARBE.metall, 0.3, 0.6); for (let i = 0; i < st.length - 1; i++) { const A = st[i], B = st[i + 1], stufe = B.y - A.y < 0.05; for (let j = 0; j < N - 1; j++) { const v = [A.id[j], A.id[j + 1], B.id[j + 1], B.id[j]], p = m.p[A.id[j]], q = m.p[A.id[j + 1]]; fl(m, v, stufe ? [0, A.k > B.k ? 1 : -1, 0] : Math.abs(p[2] - q[2]) < 1e-3 ? [0, 0, -1] : [1, 0, j < 2 ? 0.5 : 0], j < 2 && A.y >= a ? PV : P); } if (A.k === 1 && B.k === 1) { const u = pt(m, [0, A.y, m.p[A.id[N - 1]][2]]), h = pt(m, [0, B.y, m.p[B.id[N - 1]][2]]); fl(m, [A.id[N - 1], u, h, B.id[N - 1]], [0, 0, -1], P); } }
  fl(m, st[st.length - 1].id, [0, 1, 0], P); fl(m, st[0].id, [0, -1, 0], P);
  const e = netz(), X = [k + 0.012, k + 0.06, k + 0.14, 0.92, 1], Y = [a + 0.02]; for (let i = 1; i < n; i++) Y.push(lerp(a, b, i / n)); Y.push(b - 0.02); const id = Y.map((y) => { const g = geo(y), l = [pt(e, [0, y, prof(g, X[0], 1)[0] + 0.05])]; X.forEach((x, i) => { const w = prof(g, x, 1); l.push(pt(e, [i === X.length - 1 ? te : w[1], y, w[0]])); }); l.push(pt(e, [0, y, prof(g, 1, 1)[0]])); return l; }), nn = id[0].length;
  for (let i = 0; i < Y.length - 1; i++) for (let j = 0; j < nn - 1; j++) fl(e, [id[i][j], id[i][j + 1], id[i + 1][j + 1], id[i + 1][j]], j === 0 ? [0.5, 0, 1] : j === nn - 2 ? [0, 0, -1] : [1, 0, 0], P); fl(e, id[0], [0, -1, 0], P); fl(e, id[Y.length - 1], [0, 1, 0], P); e.t = "rud"; e.n = "Seitenruder"; e.a = [26, 26]; e.s = []; const z = (y) => prof(geo(y), k + 0.02, 1)[0]; return { vtail: m, parts: [achseSetzen(e, { zi: z(a), zo: z(b), yi: a + 0.02, yo: b - 0.02, xi: 0, xo: 0 })] };
}

// ---------- Triebwerke ----------
const FAN = { st: "turbine", n: 24, bw: 0.62, tp: 1.0, tw: 0.62, dp: 0.1, th: 0.028, hub: 0.3, lip: 0.02, nuts: 0, cap: true, bk: false, c: "#A9ADB3", rg: 0.3, mt: 0.85, bg: "#121315", sp: 1.9 };
/* Turbofan mit Einlauflippe, Nebenstrom-Düse, Kerngondel und Kegel. R = größter Radius, L = Länge der Fan-Gondel, flach 0…1 = unten abgeflacht (B-250), arm: { h, l } Höhe des Flügels über der Triebwerksachse und Länge des Trägers unter dem Flügel */
export function turbofan(o) {
  const m = netz(), R = o.R, L = o.L, N = 40, P = M(o.farbe || FARBE.akzent, 0.32, 0.25), LP = M(FARBE.metall, 0.22, 0.85), DU = M("#2A2C30", 0.7, 0.4), KE = M("#8E8F90", 0.35, 0.75), f = o.flach || 0, zv = L * 0.5, Rf = R * 0.735;
  /* Außenhaut hinten → vorn, um die Lippe herum, innen bis zum Fan; ab der Lippe wird der Querschnitt nach innen rund */
  const S = [[-0.5, 0.79, 1], [-0.34, 0.88, 1], [-0.12, 0.965, 1], [0.1, 1, 1], [0.26, 0.99, 1], [0.38, 0.955, 1], [0.455, 0.905, 1], [0.488, 0.865, 0.95], [0.5, 0.825, 0.8], [0.488, 0.79, 0.6], [0.45, 0.76, 0.35], [0.36, 0.74, 0.1], [0.25, 0.735, 0]].map((q) => [q[0] * L, q[1] * R, q[2] * f]);
  const punkt = (r, fk, a) => { const s = Math.sin(a), c = -Math.cos(a); if (c >= 0 || !fk) return [r * s, r * c]; const e = 1 - 0.28 * fk; return [r * Math.sign(s) * Math.pow(Math.abs(s), e) * (1 + 0.03 * fk), -r * Math.pow(-c, 1 - 0.1 * fk) * (1 - 0.13 * fk)]; };
  const id = S.map((q) => { const l = []; for (let k = 0; k < N; k++) { const w = punkt(q[1], q[2], k / N * 2 * Math.PI); l.push(pt(m, [w[0], w[1], q[0]])); } return l; });
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < N; k++) { const v = [id[i][k], id[i][(k + 1) % N], id[i + 1][(k + 1) % N], id[i + 1][k]], c = mitte(m, v), l = Math.hypot(c[0], c[1]) || 1, dz = S[i + 1][0] - S[i][0], dr = S[i + 1][1] - S[i][1]; fl(m, v, [c[0] / l * dz, c[1] / l * dz, -dr], i >= 10 ? M("#6F757B", 0.5, 0.4) : i >= 5 ? LP : P); }
  fl(m, id[S.length - 1], [0, 0, 1], Object.assign(M(FARBE.dunkel, 0.7, 0.3), { rim: Object.assign({}, FAN, o.fan || {}) }));
  /* hinten: Nebenstrom-Ringspalt, Kerngondel, Düse, Kegel */
  const hinten = [[-0.5, 0.79], [-0.44, 0.76], [-0.36, 0.56], [-0.5, 0.55], [-0.66, 0.5], [-0.82, 0.41], [-0.9, 0.36], [-0.86, 0.3], [-0.84, 0.21], [-0.94, 0.15], [-1.04, 0.02]].map((q) => [q[0] * L, q[1] * R]), hi = hinten.map((q, i) => { if (!i) return id[0]; const l = []; for (let k = 0; k < N; k++) { const a = k / N * 2 * Math.PI; l.push(pt(m, [Math.sin(a) * q[1], -Math.cos(a) * q[1], q[0]])); } return l; });
  const DREH = [[0, -1, 0], [0, 0, -1], [1, 0, -0.1], [1, 0, -0.2], [1, 0, -0.3], [1, 0, -0.3], [-1, 0, -1], [0, 0, -1], [1, 0, -0.5], [1, 0, -0.5]]; for (let i = 0; i < hinten.length - 1; i++) for (let k = 0; k < N; k++) { const v = [hi[i][k], hi[i][(k + 1) % N], hi[i + 1][(k + 1) % N], hi[i + 1][k]], c = mitte(m, v), l = Math.hypot(c[0], c[1]) || 1, w = i === 0 ? [-1, -0.2] : [DREH[i][0], DREH[i][2]]; fl(m, v, [c[0] / l * w[0], c[1] / l * w[0], w[1]], i < 2 ? DU : i < 6 ? KE : i < 8 ? DU : KE); } fl(m, hi[hinten.length - 1], [0, 0, -1], KE);
  if (o.arm) traeger(m, R, L, o.arm, P); return m;
}
/* Träger (Pylon): schlanke Finne vom Rücken der Gondel nach hinten oben unter den Flügel */
function traeger(m, R, L, A, P) {
  const y = A.h, zb = -L * 0.62, S = [[L * 0.3, R * 0.93, R * 0.985, 0.015], [L * 0.14, R * 0.6, R * 1.02, 0.09], [-L * 0.1, R * 0.55, R * 1.04, 0.15], [-L * 0.34, R * 0.5, lerp(R, y, 0.3), 0.17], [-L * 0.5, R * 0.45, lerp(R, y, 0.75), 0.17], [zb, R * 0.4, y, 0.16], [zb - A.l * 0.6, y - R * 0.34, y, 0.1], [zb - A.l, y - 0.08, y, 0.015]].map((q) => [q[0], q[1], Math.max(q[1] + 0.03, q[2]), q[3] * (A.b || 1)]);
  [1, -1].forEach((sg) => { const id = S.map((q) => [pt(m, [sg * q[3], q[1], q[0]]), pt(m, [sg * q[3], q[2], q[0]])]); for (let i = 0; i < S.length - 1; i++) fl(m, [id[i][0], id[i][1], id[i + 1][1], id[i + 1][0]], [sg, 0, 0], P); });
  const u = S.map((q) => [pt(m, [q[3], q[1], q[0]]), pt(m, [-q[3], q[1], q[0]]), pt(m, [q[3], q[2], q[0]]), pt(m, [-q[3], q[2], q[0]])]); for (let i = 0; i < S.length - 1; i++) { fl(m, [u[i][0], u[i][1], u[i + 1][1], u[i + 1][0]], [0, -1, 0], P); fl(m, [u[i][2], u[i][3], u[i + 1][3], u[i + 1][2]], [0, 1, 0.1], P); } fl(m, u[0], [0, 0, 1], P);
}
/* Turboprop-Gondel (ohne Propeller, der kommt aus den Propeller-Werten): R = Radius, L = Länge */
export function propgondel(o) { const m = netz(), R = o.R, L = o.L, P = M(o.farbe || FARBE.weiss), S = [[0.5, 0, 0.55], [0.46, 0, 0.7], [0.36, -0.03, 0.86], [0.15, -0.05, 0.96], [-0.05, -0.03, 1], [-0.25, 0.06, 0.92], [-0.4, 0.2, 0.62], [-0.5, 0.32, 0.05]].map((q) => [q[0] * L, q[1] * R, q[2] * R * 0.92, q[2] * R * 1.05, q[2] * R]).reverse(); ringe(m, S, 28, false, P, [P, M(FARBE.dunkel)]); const E = [[0.44, -0.95, 0.45, 0.2, 0.22], [0.45, -0.95, 0.5, 0.26, 0.28], [0.3, -0.92, 0.54, 0.3, 0.4], [0.05, -0.75, 0.48, 0.3, 0.45], [-0.15, -0.5, 0.2, 0.2, 0.3]].map((q) => [q[0] * L, q[1] * R, q[2] * R, q[3] * R, q[4] * R]).reverse(); ringe(m, E, 20, false, (i) => (i > 2 ? M(FARBE.metall, 0.3, 0.7) : P), [P, M("#101214", 0.9, 0)]); [1, -1].forEach((s) => ringe(m, [[-0.02, -0.35, 0.14], [-0.14, -0.36, 0.22], [-0.3, -0.34, 0.2]].map((q) => [q[0] * L, q[1] * R, q[2] * R, q[2] * R, q[2] * R, s * R * 0.86]).reverse(), 14, false, M("#8D8F90", 0.45, 0.6), [M("#0E0F10", 0.9, 0), M("#8D8F90", 0.45, 0.6)])); return m; }

// ---------- Räder ----------
const FELGE = { st: "speichen", n: 10, bw: 0.55, tp: 0.85, tw: 0, dp: 0.03, th: 0.03, hub: 0.38, lip: 0.08, nuts: 8, cap: true, bk: true, c: "#B9BEC2", rg: 0.35, mt: 0.7, bg: "#1C1D1F" };
function rad(m, R, W, x, y, z) {
  const N = 32, pr = [[-W * 0.36, R * 0.46], [-W / 2, R * 0.5], [-W / 2, R * 0.86], [-W * 0.36, R * 0.97], [-W * 0.2, R], [W * 0.2, R], [W * 0.36, R * 0.97], [W / 2, R * 0.86], [W / 2, R * 0.5], [W * 0.36, R * 0.46]], g = M(FARBE.gummi, 0.9, 0), met = M("#A9AEB2", 0.4, 0.6), id = pr.map((q) => { const l = []; for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI; l.push(pt(m, [x + q[0], y + q[1] * Math.cos(a), z + q[1] * Math.sin(a)])); } return l; });
  for (let k = 0; k < pr.length - 1; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, am = (i + 0.5) / N * 2 * Math.PI, dr = pr[k + 1][1] - pr[k][1], dx = pr[k + 1][0] - pr[k][0]; fl(m, [id[k][i], id[k][j], id[k + 1][j], id[k + 1][i]], [-dr, Math.cos(am) * dx, Math.sin(am) * dx], k === 0 || k === pr.length - 2 ? met : g); }
  fl(m, id[pr.length - 1], [1, 0, 0], Object.assign({}, met, { rim: Object.assign({}, FELGE) })); fl(m, id[0], [-1, 0, 0], Object.assign({}, met, { rim: Object.assign({}, FELGE) })); return m;
}
/* Räder an einem Bein: xs = seitliche Stellen, zs = Achsen hintereinander */
export function raeder(R, W, xs, zs) { const m = netz(); (zs || [0]).forEach((z) => xs.forEach((x) => rad(m, R, W, x, 0, z))); return m; }

// ---------- Fertige Rümpfe mit Fahrwerk, Fenstern, Türen ----------
const TUER = { o: 0.16, u: 0.05, t1: 1.3, hg: "v", hx: 0.02, hz: 0.05, w: 0, sl: 1.05, sa: 0, sh: 0, t2: 2.6 }, NOT = { o: 0.02, u: 0, t1: 0.6, hg: "v", hx: 0, hz: 0, w: 0, sl: 0, sa: 0, sh: 0, t2: 0.4 };
const biegung = (b, L) => ({ h: L.map((q) => ({ x: r3(q[0] * b), deg: q[1], st: q[2] })) });

// ---------- Bolder B-250 ----------
// Maße nach einem echten Kurz- und Mittelstreckenjet dieser Klasse: Rumpf 38,0 m, gesamt 39,5 m, Spannweite 35,8 m mit Winglets, Höhe 12,5 m,
// Rumpfquerschnitt 3,76 × 4,01 m, Radstand 15,6 m, Spur 5,7 m. Der Rumpf hat zwischen 7,4 und 26 m hinter der Nase überall denselben Querschnitt: dort lässt er sich verlängern.
export const B250 = { zN: 18.7, L: 38, W: 3.76, H: 4.01, yU: 1.36 };
export function b250Rumpf() {
  const B = B250, z = (s) => r3(B.zN - s), body = rumpf({ zN: B.zN, zeilen: rumpfZeilen(B.L, B.W, B.H, B.yU), ringe: rumpfRinge(B.L, B.W) }), top = B.yU + B.H;
  return { body: body, tf: raeder(0.343, 0.2, [0]), tr: raeder(0.565, 0.42, [-0.43, 0.43]), wf: [0.21, z(4)], wr: [2.86, z(19.6)], gy: 1.95, rf: { rx: -95, ry: 0, rz: 0, dx: 0, dy: 0.1, dz: 0, hide: true }, rm: { rx: 0, ry: 0, rz: 88, dx: 0, dy: 0.05, dz: 0, hide: true },
    parts: [bauchwanne(z(11.9), z(24.4), 2.14, 1.08, 2.05, 0.75), antenne(z(9.6), top - 0.01, 1, 0.42, 0.34, "Antenne oben"), antenne(z(22.5), top - 0.01, 1, 0.42, 0.34, "Antenne oben hinten"), antenne(z(9.2), B.yU + 0.01, -1, 0.4, 0.3, "Antenne unten")],
    fen: [{ typ: "airliner", n: 47, z: z(6.55), dz: 0.508, y: 3.78, w: 0.25, h: 0.36, r: 0.45, d: 0.05, gap: 0.12 }],
    tuer: [{ typ: "airliner", n: 1, z: z(4.95), dz: 10, y: 3.62, w: 0.86, h: 1.84, r: 0.18, d: 0.12, fen: true, a: Object.assign({}, TUER) }, { typ: "airliner", n: 1, z: z(31.15), dz: 10, y: 3.66, w: 0.76, h: 1.78, r: 0.18, d: 0.12, fen: true, a: Object.assign({}, TUER, { sl: -0.95, hg: "h" }) }, { typ: "airliner", n: 2, z: z(16.55), dz: 0.98, y: 3.62, w: 0.52, h: 0.98, r: 0.14, d: 0.05, fen: true, a: Object.assign({}, NOT) }] };
}
export function b250Fluegel(farbe, akz) {
  const z = (s) => B250.zN - s, F = fluegel({ tab: [[0, z(12.35), 8.35, 1.8, 0.15], [1.88, z(13.45), 7.15, 1.9, 0.145], [5.75, z(15.62), 4.95, 2.31, 0.125], [16.85, z(21.45), 1.62, 3.47, 0.105]], inz: 0.025, wo: 0.018, klappen: [[2.05, 5.6, 0.76], [5.85, 12.3, 0.71]], quer: [12.75, 16.05], stoer: [[2.55, 4.1, 0.76], [6.0, 7.35, 0.71], [7.4, 8.75, 0.71], [8.8, 10.1, 0.71], [10.15, 11.4, 0.71]], tracks: [[3.65, 0, 0.17], [6.75, 1, 0.19], [9.95, 1, 0.17]], winglet: { r: 0.8, w: 1.4, h: 1.75, t: 0.55, pf: 0.8 }, farbe: farbe, akz: akz || FARBE.akzent, aus: [0, 5, 15, 30, 40], schub: 0.5 });
  return { wing: F.wing, parts: F.parts, flex: { h: [[4.6, 0.4, 50], [7.2, 0.6, 48], [9.6, 0.8, 46], [11.9, 1, 44], [14, 1.2, 42], [15.8, 1.3, 40]].map((q) => ({ x: q[0], deg: q[1], st: q[2] })) } };
}
export function b250Leitwerk() {
  const z = (s) => B250.zN - s, H = hoehenleitwerk({ tab: [[0, z(33.05), 4.45, 4.32, 0.11], [7.02, z(37.85), 1.5, 5.12, 0.09]], ruder: [1.15, 6.75], kap: 0.7 }), V = seitenleitwerk({ tab: [[4.95, z(26.9), 10.55, 0.05], [5.42, z(28.1), 9.45, 0.055], [6.35, z(31.9), 5.8, 0.105], [12.36, z(36.75), 1.95, 0.1]], ruder: [6.2, 11.95], kap: 0.7 });
  return { htail: H.htail, hparts: H.parts, vtail: V.vtail, vparts: V.parts };
}
export const b250Triebwerk = (farbe) => turbofan({ R: 1.06, L: 3.15, flach: 1, farbe: farbe, arm: { h: 0.76, l: 1.9 } });
/* Rumpf der B-250 mit Ankern für die Prefabs */
export function b250RumpfSatz() { const R = b250Rumpf(), z = (s) => r3(B250.zN - s); return Object.assign(R, { ank: { wing: [1.9, z(15.2)], leit: [4.95, z(33)] } }); }
export const B250_ENG = [[4.83, 1.5, 5.3]];
/* ganzes Flugzeug. snd = Sound-Werte (oder weglassen: Standard) */
export function b250(snd) {
  const R = b250Rumpf(), F = b250Fluegel(), T = b250Leitwerk();
  const mdl = { v: 1, body: R.body, wing: F.wing, htail: T.htail, vtail: T.vtail, eng: b250Triebwerk(), tf: R.tf, tr: R.tr, wf: R.wf, wr: R.wr, gy: R.gy, engs: B250_ENG.map((e) => e.slice()), rf: R.rf, rm: R.rm, art: "turbine", flex: F.flex, parts: F.parts.concat(T.hparts, T.vparts, R.parts), fen: R.fen, tuer: R.tuer };
  /* Gewichte, Schub, Tank wie beim Vorbild: Leergewicht 41,4 t, höchstens 79 t, 2 × 121 kN, 26.000 l, 189 Plätze */
  const d = { name: "Bolder B-250", color: FARBE.weiss, mass: 41400, seats: 189, pax: 120, cargo: 1500, maxPayload: 21300, mtow: 79000, thrust: 121.4, idle: 6, spool: 6.5, burn: 4700, burnIdle: 430, tank: 26000, fuelStart: 40, revThrust: 38, revTime: 1.5, vr: 250, liftK: 122, vmax: 905, stall: 17.5, flapLift: 72, flapDrag: 130, brakeDrag: 160, brakeLift: 38, gearDrag: 38, roll: 23, pitch: 7, yaw: 5, resp: 0.95, gearTime: 8, flapTime: 16, kMain: 1150, cMain: 110, travelMain: 0.45, kNose: 260, cNose: 27, travelNose: 0.45, rebound: 1.6, brake: 310, steer: 60, steerFast: 5, steerRate: 14, mdl: mdl };
  if (snd) d.snd = snd; return d;
}

// ---------- Weitere Größen für die Prefabs ----------
/* Rumpf mit Fahrwerk, Fenstern, Türen in anderer Größe, Aufteilung wie bei der B-250. o: { L, W, H, achsen (Achsen je Hauptfahrwerk), tueren (je Seite), farbe } */
export function rumpfSatz(o) {
  const k = o.W / B250.W, k6 = Math.pow(k, 0.6), L = o.L, H = o.H, yU = r3(B250.yU * k6), zN = L * 0.492, z = (s) => r3(zN - s), top = yU + H, R = 0.565 * k6, W = 0.42 * k6, a = o.achsen || 1, sp = 1.42 * k6, zs = a === 1 ? [0] : a === 2 ? [-sp / 2, sp / 2] : [-sp, 0, sp], n = Math.max(6, Math.floor((L - 14.6 * k) / 0.508)), yF = yU + H * 0.603, T = [], nT = o.tueren || 2, tw = Math.min(1.07, 0.86 * k6), s0 = 4.95 * k, s1 = L - 6.85 * k;
  for (let i = 0; i < nT; i++) T.push({ typ: "airliner", n: 1, z: z(lerp(s0, s1, i / (nT - 1))), dz: 10, y: r3(yU + H * 0.565), w: r3(tw), h: 1.84, r: 0.18, d: 0.12, fen: true, a: Object.assign({}, TUER, { sl: (i === nT - 1 ? -1 : 1) * r3(tw + 0.2), hg: i === nT - 1 ? "h" : "v" }) });
  return { body: rumpf({ zN: zN, zeilen: rumpfZeilen(L, o.W, H, yU), ringe: rumpfRinge(L, o.W, 1, 1, 1.55 * Math.max(1, k)) }), tf: raeder(0.343 * k6, 0.2 * k6, [0]), tr: raeder(R, W, [-0.43 * k6, 0.43 * k6], zs), wf: [r3(0.21 * k6), z(4 * k)], wr: [r3(2.86 * Math.pow(k, 0.8)), z(L * 0.5158)], gy: r3(yU + 0.59 * k6), rf: { rx: -95, ry: 0, rz: 0, dx: 0, dy: 0.1, dz: 0, hide: true }, rm: { rx: 0, ry: 0, rz: 88, dx: 0, dy: 0.05, dz: 0, hide: true },
    parts: [bauchwanne(z(L * 0.313), z(L * 0.642), o.W * 0.569, r3(yU - 0.28 * k6), yU + 0.69 * k, 0.75 * k), antenne(z(9.6 * k), top - 0.01, 1, 0.42, 0.34, "Antenne oben"), antenne(z(9.2 * k), yU + 0.01, -1, 0.4, 0.3, "Antenne unten")],
    fen: [{ typ: "airliner", n: n, z: z(6.55 * k), dz: 0.508, y: r3(yF), w: 0.25, h: 0.36, r: 0.45, d: 0.05, gap: 0.12 }], tuer: T, ank: { wing: [r3(yU + 0.135 * H), z(L * 0.4)], leit: [r3(yU + 0.895 * H), z(L - 5.02 * k)] } };
}
/* Flügel anderer Größe. o wie bei fluegel(), dazu biege: [[Anteil der halben Spannweite, Grad, Stärke]], engs */
export function fluegelSatz(o) { const F = fluegel(o), b = o.tab[o.tab.length - 1][0]; return { wing: F.wing, parts: F.parts, flex: biegung(b, o.biege || [[0.28, 0.4, 50], [0.44, 0.6, 48], [0.58, 0.8, 46], [0.71, 1, 44], [0.84, 1.2, 42], [0.94, 1.3, 40]]), engs: o.engs || null }; }
export const FLUEGEL = {
  turboprop: () => fluegelSatz({ tab: [[0, 1.55, 2.62, 3.6, 0.18], [4.7, 1.5, 2.6, 3.66, 0.18], [13.35, 0.95, 1.42, 3.95, 0.13]], inz: 0.035, wo: 0.026, klappen: [[1.6, 4.5, 0.74], [4.75, 9.4, 0.74]], quer: [9.7, 12.85], stoer: [[5.6, 6.9, 0.74], [7, 8.3, 0.74]], tracks: [[2.6, 0, 0.1], [6.2, 1, 0.1], [8.5, 1, 0.09]], aus: [0, 10, 18, 27, 35], engs: [[4.05, 4.05, 1.9]] }),
  regional: () => fluegelSatz({ tab: [[0, 3.6, 5.2, 0, 0.145], [1.5, 2.95, 4.6, 0.06, 0.14], [4.4, 1.5, 3.2, 0.33, 0.125], [13.4, -3.3, 1.22, 1.2, 0.105]], klappen: [[1.65, 4.2, 0.75], [4.45, 9.3, 0.72]], quer: [9.7, 12.7], stoer: [[2.1, 3.5, 0.75], [4.7, 5.9, 0.72], [5.95, 7.15, 0.72], [7.2, 8.4, 0.72]], tracks: [[3, 0, 0.12], [5.6, 1, 0.13], [7.9, 1, 0.12]], winglet: { r: 0.6, w: 1.35, h: 1.1, t: 0.42, pf: 0.8 }, engs: [[3.95, -0.15, 3.7]] }),
  mittel: () => fluegelSatz({ tab: [[0, 7.4, 11.6, 0, 0.145], [2.5, 6, 10.2, 0.14, 0.14], [7.9, 2.75, 6.75, 0.72, 0.12], [23.4, -6.6, 2.15, 2.4, 0.1]], klappen: [[2.7, 7.6, 0.77], [8, 17.2, 0.73]], quer: [17.7, 22.4], stoer: [[3.4, 5.2, 0.77], [8.3, 10.1, 0.73], [10.15, 11.95, 0.73], [12, 13.8, 0.73], [13.85, 15.6, 0.73]], tracks: [[4.6, 0], [9.6, 1], [13, 1], [16, 1]], schritt: 2.1, winglet: { r: 1, w: 1.36, h: 2, t: 0.75, pf: 0.85 }, engs: [[7.9, -0.35, 6.2]] }),
  gross: () => fluegelSatz({ tab: [[0, 9.6, 13.6, 0, 0.145], [2.9, 7.9, 12, 0.17, 0.14], [9.4, 3.9, 7.9, 0.9, 0.12], [28.8, -8.6, 2.45, 3.1, 0.098]], klappen: [[3.1, 9.1, 0.78], [9.5, 20.6, 0.74]], quer: [21.2, 27.6], stoer: [[4, 5.9, 0.78], [6, 7.9, 0.78], [9.9, 12, 0.74], [12.05, 14.1, 0.74], [14.15, 16.2, 0.74], [16.25, 18.3, 0.74]], tracks: [[6, 0], [11.4, 1], [15.2, 1], [18.9, 1]], schritt: 2.4, winglet: { r: 1.4, w: 0.95, h: 1.6, t: 0.7, pf: 1 }, engs: [[9.4, -0.55, 8.1]] }),
  jumbo: () => fluegelSatz({ tab: [[0, 12.8, 17.2, 0, 0.14], [3.25, 10.4, 14.9, 0.2, 0.135], [11.7, 4, 9.5, 1.15, 0.11], [31.2, -10.8, 3.2, 3.5, 0.09]], klappen: [[3.5, 10.6, 0.79], [12.4, 21.6, 0.75]], quer: [22.6, 29.6], stoer: [[4.6, 6.6, 0.79], [6.7, 8.7, 0.79], [12.8, 14.9, 0.75], [15, 17.1, 0.75], [17.2, 19.3, 0.75]], tracks: [[5.6, 0], [9.4, 0], [14, 1], [17.4, 1], [20.6, 1]], schritt: 2.6, winglet: { r: 0.9, w: 1.15, h: 1.5, t: 1.1, pf: 1 }, engs: [[11.7, -0.6, 7.6], [20.8, 0.55, 0.6]] })
};
export const LEITWERKE = {
  tleitwerk: () => { const H = hoehenleitwerk({ tab: [[0, -14.4, 2.6, 4.7, 0.11], [4.1, -15.8, 1.35, 4.62, 0.095]], ruder: [0.45, 3.9], kap: 0.68 }), V = seitenleitwerk({ tab: [[-0.4, -6.2, 8.6, 0.05], [0, -7.6, 7.3, 0.06], [0.8, -10.3, 4.9, 0.115], [4.55, -13.6, 3.1, 0.11]], ruder: [0.75, 4.1], kap: 0.68 }); return { htail: H.htail, vtail: V.vtail, parts: H.parts.concat(V.parts) }; },
  gross: () => { const H = hoehenleitwerk({ tab: [[0, -24.4, 7.1, -0.9, 0.11], [9.9, -31.2, 2.4, 0.25, 0.09]], ruder: [1.75, 9.4], kap: 0.72 }), V = seitenleitwerk({ tab: [[-0.7, -16.6, 14.4, 0.045], [0, -18.6, 12.9, 0.055], [1.2, -22.8, 8.9, 0.1], [9.4, -29, 3.2, 0.095]], ruder: [1.1, 8.8], kap: 0.7 }); return { htail: H.htail, vtail: V.vtail, parts: H.parts.concat(V.parts) }; }
};
export const TRIEBWERKE = {
  klein: () => ({ eng: turbofan({ R: 0.78, L: 2.9, flach: 0, arm: { h: 0.6, l: 1.2, b: 0.8 }, fan: { n: 22 } }), art: "turbine" }),
  gross: () => ({ eng: turbofan({ R: 1.72, L: 4.9, flach: 0, arm: { h: 1.35, l: 2.8, b: 1.5 }, fan: { n: 20, sp: 1.6 } }), art: "turbine" }),
  prop: () => ({ eng: propgondel({ R: 0.62, L: 4.6 }), art: "prop", pr: { n: 6, d: 3.93, bw: 0.15, tw: 32, sw: 0.7, sr: 0.15, sp: 1.9, dz: 0.08, gondel: true, c: "#24262A", cs: "#D6D9DB", tip: true } })
};
