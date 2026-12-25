// ===== luken.js · Fahrwerksklappen: Flächen, die sich an einer Kante öffnen, damit das Fahrwerk nicht durch die Hülle geht (seit v0.45) =====
// Im Flugzeug-Ersteller gebaut (planebau.js, Abschnitt „Fahrwerksklappen“): Flächen markieren, dann die Kante fürs Scharnier. Die Flächen kommen aus dem Netz (Rumpf, Flügel oder Rumpfteil)
// heraus und werden ein eigenes Teil in m.parts: { t: "luke", n, p, f (Außenfläche, linke Hälfte, rechts gespiegelt),
//   ax / ar: Drehachse wie bei den Klappen (klappen.js), so gerichtet, dass ein positiver Winkel nach außen öffnet,
//   w: Öffnungswinkel in °, zt: Zeit zum Öffnen in s, sch: Tiefe des dunklen Schachts dahinter in m (0 = keiner), um: 1 = Drehrichtung umgekehrt,
//   zu: 1 = schließt wieder, wenn das Fahrwerk ganz draußen ist, pa: "wing", "body" oder die Kennung eines Rumpfteils (daher kommt sie und dahin geht sie beim Auflösen zurück) }
// Ablauf im Flug (LukenLauf): Klappen auf, dann fährt das Fahrwerk, danach wieder zu. Solange eine Klappe noch nicht offen ist, wartet das Fahrwerk.
import { achse, achseFest, kennung, teilPruefen, teile } from "ef/klappen.js";
import { dreiecke, EPS_X } from "ef/carmesh.js";

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), eins = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, r3 = (v) => Math.round(v * 1000) / 1000, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const LUKE_DICKE = 0.035;
export const istLuke = (q) => !!q && q.t === "luke";
export const luken = (m) => teile(m).filter(istLuke);
/* Flächennormale mit der Fläche als Länge (Newell, halbe Länge = Fläche) */
function normale(M, f) { const n = [0, 0, 0]; for (let i = 0; i < f.v.length; i++) { const a = M.p[f.v[i]], b = M.p[f.v[(i + 1) % f.v.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return n; }
/* Mitte und mittlere Normale der gewählten Flächen */
function lage(M, F) { const n = [0, 0, 0], c = [0, 0, 0]; let s = 0; F.forEach((fi) => { const f = M.f[fi], q = normale(M, f), a = len(q) || 1e-9; for (let k = 0; k < 3; k++) { n[k] += q[k]; let m = 0; f.v.forEach((i) => { m += M.p[i][k]; }); c[k] += m / f.v.length * a; } s += a; }); return { n: eins(n), c: c.map((v) => v / s) }; }

// ---------- Rand und Scharnier ----------
/* Randkanten der Flächen F als [[a, b]] in Laufrichtung der Fläche; Kanten auf der Mittelebene (Spiegelnaht) haben mitte = true */
export function randKanten(M, F) { const z = new Map(); F.forEach((fi) => { const v = M.f[fi].v; v.forEach((a, i) => { const b = v[(i + 1) % v.length], k = Math.min(a, b) + "_" + Math.max(a, b), e = z.get(k); if (e) e.n++; else z.set(k, { a: a, b: b, n: 1 }); }); }); return Array.from(z.values()).filter((e) => e.n === 1).map((e) => ({ a: e.a, b: e.b, k: Math.min(e.a, e.b) + "_" + Math.max(e.a, e.b), mitte: Math.abs(M.p[e.a][0]) < EPS_X && Math.abs(M.p[e.b][0]) < EPS_X })); }
/* von einer Randkante aus gerade weiter (Knick unter 20°): Liste der Kantenschlüssel */
export function kantenZug(M, R, k0) {
  const s = R.find((e) => e.k === k0); if (!s) return []; const out = new Set([k0]), ri = (a, b) => eins(sub(M.p[b], M.p[a]));
  const geh = (von, bis) => { for (let n = 0; n < 200; n++) { const d = ri(von, bis), nx = R.find((e) => !out.has(e.k) && (e.a === bis || e.b === bis) && dot(d, ri(bis, e.a === bis ? e.b : e.a)) > 0.94); if (!nx) return; out.add(nx.k); von = bis; bis = nx.a === von ? nx.b : nx.a; } }; geh(s.a, s.b); geh(s.b, s.a); return Array.from(out);
}
/* Achse aus den gewählten Kanten: die zwei am weitesten entfernten Punkte */
function achseAus(M, R, K) { const P = []; R.forEach((e) => { if (K.has(e.k)) P.push(M.p[e.a], M.p[e.b]); }); let best = [P[0], P[1]], d = -1; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const l = len(sub(P[i], P[j])); if (l > d) { d = l; best = [P[i], P[j]]; } } return best; }
/* Achse so herum, dass ein positiver Winkel nach außen dreht */
function richten(L, P, Q) { const k = eins(sub(Q, P)), v = cross(k, sub(L.c, P)); return dot(v, L.n) >= 0 ? [P, Q] : [Q, P]; }
const achseSetzen = (q, P, Q) => { q.ax = { xi: r3(P[0]), yi: r3(P[1]), zi: r3(P[2]), xo: r3(Q[0]), yo: r3(Q[1]), zo: r3(Q[2]) }; delete q.ar; achseFest(q); };

// ---------- Bauen und auflösen ----------
/* Abstand von c entgegen n bis zur nächsten Fläche der Netze L (oder unendlich) */
function platz(c, n, L) {
  let best = Infinity; const o = [c[0] - n[0] * 0.02, c[1] - n[1] * 0.02, c[2] - n[2] * 0.02], d = [-n[0], -n[1], -n[2]];
  L.forEach((M) => M.f.forEach((f) => dreiecke(M, f).forEach((t) => { const a = M.p[t[0]], e1 = sub(M.p[t[1]], a), e2 = sub(M.p[t[2]], a), h = cross(d, e2), k = dot(e1, h); if (Math.abs(k) < 1e-9) return; const s = sub(o, a), u = dot(s, h) / k; if (u < 0 || u > 1) return; const q = cross(s, e1), v = dot(d, q) / k; if (v < 0 || u + v > 1) return; const w = dot(e2, q) / k; if (w > 0.005 && w < best) best = w; }))); return best;
}
/* M = Netz, aus dem die Flächen F kommen (m.body, m.wing oder ein Rumpfteil), von = "body" | "wing" | das Rumpfteil, K = Set der Scharnier-Kanten. Hängt die Klappe an m.parts und gibt sie zurück */
export function lukeBauen(m, M, von, F, K) {
  const L = lage(M, F), R = randKanten(M, F), A = achseAus(M, R, K), S = new Set(F), alt = new Map(), q = { p: [], f: [] };
  F.forEach((fi) => { const f = M.f[fi]; q.f.push(Object.assign({}, f, { v: f.v.map((i) => { if (!alt.has(i)) { alt.set(i, q.p.length); q.p.push(M.p[i].slice()); } return alt.get(i); }) })); });
  const id = new Map(), p = [], f = []; M.f.forEach((g, fi) => { if (S.has(fi)) return; f.push(Object.assign({}, g, { v: g.v.map((i) => { if (!id.has(i)) { id.set(i, p.length); p.push(M.p[i]); } return id.get(i); }) })); }); M.p = p; M.f = f;
  const frei = platz(L.c, L.n, [m.body, m.wing].concat(teile(m).filter((x) => x.t === "body"))), wunsch = L.n[1] < -0.5 ? clamp((m.gy || 2) - L.c[1] + 0.2, 0.4, 2) : 0.8;
  const v = new Set(teile(m).map((x) => x.n)); let i = 1; while (v.has("Fahrwerksklappe " + i)) i++;
  q.t = "luke"; q.n = "Fahrwerksklappe " + i; q.w = 95; q.zt = 1.5; q.zu = 0; q.sch = r3(clamp(Math.min(wunsch, frei * 0.85), 0, 3)); q.pa = typeof von === "string" ? von : kennung(m, von);
  const r = richten(L, A[0], A[1]); achseSetzen(q, r[0], r[1]); if (!Array.isArray(m.parts)) m.parts = []; m.parts.push(teilPruefen(q)); return q;
}
/* anderes Scharnier für eine fertige Klappe */
export function scharnierNeu(q, K) { const F = q.f.map((_, i) => i), R = randKanten(q, F), A = achseAus(q, R, K), r = richten(lage(q, F), A[0], A[1]); achseSetzen(q, r[0], r[1]); delete q.um; }
/* Klappe auflösen: Flächen zurück ins Netz, gleiche Punkte werden wieder verbunden */
export function lukeAufloesen(m, q) {
  const Z = q.pa === "wing" ? m.wing : (q.pa && q.pa !== "body" && teile(m).find((x) => x.id === q.pa && x.t === "body")) || m.body, key = (p) => p.map((v) => Math.round(v * 500)).join(","), K = new Map(); Z.p.forEach((p, i) => { if (!K.has(key(p))) K.set(key(p), i); });
  const id = q.p.map((p) => { const k = key(p); if (!K.has(k)) { K.set(k, Z.p.length); Z.p.push(p.slice()); } return K.get(k); }); q.f.forEach((f) => { const v = f.v.map((i) => id[i]).filter((i, k, A) => A.indexOf(i) === k); if (v.length > 2) Z.f.push(Object.assign({}, f, { v: v })); }); m.parts = teile(m).filter((x) => x !== q); if (!m.parts.length) delete m.parts; return Z;
}

// ---------- Netze zum Zeichnen ----------
const punktNormalen = (q) => { const N = q.p.map(() => [0, 0, 0]); q.f.forEach((f) => { const n = normale(q, f); f.v.forEach((i) => { N[i][0] += n[0]; N[i][1] += n[1]; N[i][2] += n[2]; }); }); return N.map((n, i) => { if (Math.abs(q.p[i][0]) < EPS_X) n[0] = 0; return eins(n); }); };
/* Bugklappen an der Mitte (v0.48): Punkte genau auf der Spiegelebene gehören zu keiner Seite. Der Shader dreht sie mit der linken Klappe, auf der rechten Hälfte spannte sich dadurch
   beim Öffnen eine Fläche quer hinüber. Deshalb rückt die Naht je Seite um SPALT von der Mitte weg: zwei getrennte Klappen mit 1,2 cm Fuge. Nur wenn das Scharnier quer liegt, bleibt es eine Klappe */
const SPALT = 0.006;
/* Klappe mit Dicke: außen die Flächen, innen eine graue Rückseite, dazwischen der Rand */
export function lukeNetz(q) {
  const n0 = q.p.length, N = punktNormalen(q), p = q.p.map((v) => v.slice()), f = q.f.map((g) => g), I = { c: "#878E94", r: 0.55, m: 0.25, t: "" }, A = achse(q), k = eins(sub(A.Q, A.P)), quer = Math.abs(k[0]) > 0.7;
  q.p.forEach((v, i) => p.push([Math.max(0, v[0] - N[i][0] * LUKE_DICKE), v[1] - N[i][1] * LUKE_DICKE, v[2] - N[i][2] * LUKE_DICKE])); q.f.forEach((g) => f.push(Object.assign({}, I, { v: g.v.map((i) => i + n0).reverse() })));
  randKanten(q, q.f.map((_, i) => i)).forEach((e) => { if (e.mitte && quer) return; f.push(Object.assign({}, I, { v: [e.b, e.a, e.a + n0, e.b + n0] })); }); if (!quer) p.forEach((v) => { if (v[0] < SPALT) v[0] = SPALT; }); return { p: p, f: f };
}
/* dunkler Schacht hinter der Öffnung (null = keiner) */
export function schachtNetz(q) {
  const t = +q.sch || 0; if (t < 0.02) return null; const F = q.f.map((_, i) => i), n = lage(q, F).n, n0 = q.p.length, D = { c: "#1E2124", r: 0.95, m: 0, t: "" }, W = { c: "#2B2F33", r: 0.9, m: 0.05, t: "" }, p = q.p.map((v) => v.slice()), f = [];
  q.p.forEach((v) => p.push([Math.abs(v[0]) < EPS_X ? 0 : Math.max(0, v[0] - n[0] * t), v[1] - n[1] * t, v[2] - n[2] * t])); q.f.forEach((g) => f.push(Object.assign({}, D, { v: g.v.map((i) => i + n0) })));
  randKanten(q, F).forEach((e) => { if (!e.mitte) f.push(Object.assign({}, W, { v: [e.a, e.b, e.b + n0, e.a + n0] })); }); return { p: p, f: f };
}

// ---------- Ablauf ----------
/* L = Klappen (Teile). s[i] = 0 zu … 1 offen */
export class LukenLauf {
  constructor(L) { this.L = L; this.s = L.map(() => 0); this.snap(1); }
  /* sofort in den Zustand, der zu einem ruhenden Fahrwerk gehört (1 = draußen, 0 = drinnen) */
  snap(gear) { this.L.forEach((q, i) => { this.s[i] = gear > 0.5 && !q.zu ? 1 : 0; }); }
  /* ein Schritt; ziel = Hebel (1 draußen, 0 drinnen), gear = Stand des Fahrwerks. true = Fahrwerk muss noch warten */
  schritt(dt, ziel, gear) { const bewegt = Math.abs(gear - ziel) > 1e-4; let halt = false; this.L.forEach((q, i) => { const auf = bewegt || (ziel > 0.5 && !q.zu) ? 1 : 0, v = dt / Math.max(0.05, q.zt || 1.5); this.s[i] += clamp(auf - this.s[i], -v, v); if (bewegt && this.s[i] < 0.995) halt = true; }); return halt; }
}
