// ===== harkons500.js · Harkon-S500: Regionalflugzeug mit zwei Turboprops (seit Euro Flight Simulator v0.49) =====
// Gebaut aus dem Baukasten (flugbau.js), beim ersten Zugriff. Maße und Werte nach einer ATR 42-600: Länge 22,67 m, Spannweite 24,57 m, Höhe 7,59 m, Flügelfläche rund 54 m²,
// Radstand 8,78 m, Spur 4,1 m, Propeller 3,93 m mit 6 Blättern, 48 Plätze, höchstens 18,6 t. Cockpit-Fenster fehlen absichtlich, die baut Noah selbst.
// Angaben längs sind Abstände s von der Nase in Metern, z = ZN − s.
import { FARBE, rumpf, verkleidung, antenne, fluegel, hoehenleitwerk, seitenleitwerk, propgondel, raeder } from "ef/flugbau.js";
import { lukeBauen, randKanten, kantenZug } from "ef/luken.js";
import { jetPreset } from "ef/jetsound.js";

const r3 = (v) => Math.round(v * 1000) / 1000, ZN = 10.03, z = (s) => r3(ZN - s), ROT = "#A63D2A", NASE = "#1A1C1F";
const M = (c, r, m) => ({ c: c, r: r == null ? 0.4 : r, m: m == null ? 0.18 : m, t: "" });
export const S500 = { ZN: ZN, L: 22.67, W: 2.865, yU: 1.0, yO: 3.87 };

function bauRumpf() {
  /* [s, y unten, y oben, halbe Breite] */
  const zeilen = [[0, 2.05, 2.2, 0.05], [0.08, 1.84, 2.4, 0.24], [0.28, 1.65, 2.57, 0.43], [0.65, 1.44, 2.76, 0.66], [1.1, 1.28, 2.96, 0.87], [1.55, 1.18, 3.24, 1.04], [2.05, 1.1, 3.53, 1.19], [2.65, 1.045, 3.73, 1.31], [3.45, 1.01, 3.845, 1.4], [4.5, 1, 3.87, 1.4325], [9, 1, 3.87, 1.4325], [13.6, 1, 3.87, 1.4325], [15.1, 1.075, 3.87, 1.42], [16.6, 1.3, 3.865, 1.345], [18, 1.62, 3.85, 1.175], [19.4, 1.98, 3.8, 0.92], [20.8, 2.35, 3.7, 0.61], [21.8, 2.6, 3.57, 0.38], [22.4, 2.76, 3.43, 0.23], [22.67, 2.92, 3.28, 0.09]];
  const ringe = [0, 0.03, 0.09, 0.2, 0.35, 0.55, 0.8, 1.05, 1.35, 1.7, 2.05, 2.4, 2.8, 3.3, 3.9, 4.6, 5.5, 6.4, 7.3, 8.2, 9.1, 10, 10.9, 11.8, 12.7, 13.6, 14.4, 15.2, 16, 16.8, 17.6, 18.4, 19.2, 20, 20.8, 21.5, 22, 22.35, 22.56, 22.67];
  const W = M(FARBE.weiss), G = M(FARBE.bauch), R = M(ROT, 0.38, 0.15);
  return rumpf({ zN: ZN, zeilen: zeilen, ringe: ringe, K: 27, farbe: (i, k, s) => (s > 20 ? R : k < 6 ? G : k === 6 && s > 1 ? R : W) });
}
/* Fahrwerksverkleidung am Bauch: seitliche Wülste, darin verschwindet das Hauptfahrwerk */
function bauWulst() {
  const Q = [[14.3, 0.05, 1.32, 1.38, 1.44], [14, 0.62, 1.12, 1.38, 1.6], [13.5, 1.12, 0.95, 1.38, 1.83], [12.8, 1.56, 0.82, 1.39, 2.04], [12, 1.83, 0.745, 1.4, 2.16], [11.35, 1.93, 0.72, 1.4, 2.2], [10.72, 1.95, 0.715, 1.4, 2.21], [10.1, 1.95, 0.715, 1.4, 2.21], [9.4, 1.93, 0.72, 1.4, 2.19], [8.7, 1.82, 0.75, 1.4, 2.12], [8.1, 1.58, 0.82, 1.39, 2], [7.65, 1.2, 0.92, 1.38, 1.82], [7.3, 0.66, 1.08, 1.38, 1.6], [7.1, 0.05, 1.32, 1.38, 1.44]];
  const m = verkleidung(Q.map((q) => [z(q[0])].concat(q.slice(1))), "Fahrwerksverkleidung", FARBE.bauch, "body", 2.5, 36); m.id = "k9"; return m;
}
/* Rücken über dem Flügelmittelstück */
function bauRuecken() {
  const Q = [[13.6, 0.04, 3.68, 3.74, 3.8], [13.1, 0.5, 3.5, 3.7, 3.96], [12.5, 0.88, 3.4, 3.7, 4.16], [11.9, 1.08, 3.36, 3.72, 4.32], [11.2, 1.17, 3.34, 3.74, 4.43], [10.4, 1.2, 3.34, 3.76, 4.5], [9.75, 1.19, 3.34, 3.76, 4.49], [9.3, 1.14, 3.36, 3.74, 4.4], [8.85, 1, 3.4, 3.72, 4.22], [8.4, 0.74, 3.48, 3.7, 4.04], [7.95, 0.4, 3.58, 3.72, 3.9], [7.6, 0.04, 3.7, 3.74, 3.8]];
  return verkleidung(Q.map((q) => [z(q[0])].concat(q.slice(1))), "Flügelmitte", FARBE.weiss, "wing", 2.5, 28);
}
const mitte = (N, f) => { const c = [0, 0, 0]; f.v.forEach((i) => N.p[i].forEach((v, k) => { c[k] += v / f.v.length; })); return c; };
/* Fahrwerksklappe wie im Flugzeug-Ersteller: Flächen nach Lage wählen, Scharnier = Längskante, die wahl() vorne sortiert */
function klappe(m, N, von, ok, wahl, mehr) {
  const F = []; N.f.forEach((f, i) => { if (ok(mitte(N, f))) F.push(i); }); const R = randKanten(N, F), k = R.filter((e) => !e.mitte && Math.abs(N.p[e.a][2] - N.p[e.b][2]) > 0.15).map((e) => ({ k: e.k, x: (N.p[e.a][0] + N.p[e.b][0]) / 2, y: (N.p[e.a][1] + N.p[e.b][1]) / 2 })).sort(wahl)[0];
  return Object.assign(lukeBauen(m, N, von, F, new Set(kantenZug(N, R, k.k))), mehr);
}
const TUER = { o: 0.14, u: 0.04, t1: 1.2, hg: "v", hx: 0.02, hz: 0.05, w: 0, sl: 1, sa: 0, sh: 0, t2: 2.4 }, NOT = { o: 0.02, u: 0, t1: 0.6, hg: "v", hx: 0, hz: 0, w: 0, sl: 0, sa: 0, sh: 0, t2: 0.4 };

function bauen() {
  /* Flügel: innen gleiche Tiefe, ab dem Triebwerk zugespitzt */
  const F = fluegel({ tab: [[0, z(9.38), 2.57, 4.12, 0.18], [4.6, z(9.38), 2.57, 4.12, 0.18], [12.115, z(9.72), 1.41, 4.45, 0.13]], inz: 0.035, wo: 0.026, kap: 0.74, klappen: [[1.45, 3.4, 0.74], [4.7, 8.5, 0.74]], quer: [8.75, 11.8], stoer: [[6.5, 8.2, 0.74]], tracks: [[2.5, 0, 0.085], [5.5, 1, 0.09], [7.6, 1, 0.08]], farbe: FARBE.weiss, akz: FARBE.weiss, nase: NASE, aus: [0, 10, 18, 27, 35], schub: 0.24, schritt: 1.35 });
  const H = hoehenleitwerk({ tab: [[0, z(19.62), 1.98, 7, 0.11], [3.5, z(20.12), 1.26, 7, 0.095]], ruder: [0.4, 3.36], kap: 0.68, farbe: FARBE.weiss, nase: NASE });
  const V = seitenleitwerk({ tab: [[3.55, z(14.2), 7.35, 0.035], [3.92, z(15.5), 6.07, 0.045], [4.2, z(16.5), 5.08, 0.06], [4.6, z(17.4), 4.21, 0.085], [5.2, z(18.05), 3.6, 0.105], [7, z(19.38), 2.35, 0.12], [7.48, z(19.72), 2.04, 0.11]], ruder: [4.5, 6.78], kap: 0.7, farbe: ROT });
  const mdl = { v: 1, body: bauRumpf(), wing: F.wing, htail: H.htail, vtail: V.vtail, eng: propgondel({ R: 0.67, L: 4.7 }), tf: raeder(0.225, 0.17, [-0.15, 0.15]), tr: raeder(0.43, 0.25, [-0.02, 0.36]), wf: [0, z(1.95)], wr: [1.88, z(10.73)], gy: 1.38, engs: [[4.05, 3.5, z(9.75)]],
    rf: { rx: -95, ry: 0, rz: 0, dx: 0, dy: 0.12, dz: 0, hide: true }, rm: { rx: 0, ry: 0, rz: 88, dx: 0, dy: -0.12, dz: 0, hide: true }, art: "prop", pr: { n: 6, d: 3.93, bw: 0.15, tw: 32, sw: 0.75, sr: 0.15, sp: 1.8, dz: 0.08, gondel: true, c: "#1E2023", cs: "#1E2023", tip: true },
    flex: { h: [[5.4, 0.3, 50], [7.6, 0.45, 46], [9.6, 0.6, 42], [11.2, 0.7, 38]].map((q) => ({ x: q[0], deg: q[1], st: q[2] })) },
    parts: F.parts.concat(H.parts, V.parts, [bauWulst(), bauRuecken(), antenne(z(3.5), 3.835, 1, 0.34, 0.32, "Antenne oben"), antenne(z(14.4), 3.86, 1, 0.34, 0.28, "Antenne oben hinten"), antenne(z(5.6), 1.01, -1, 0.34, 0.26, "Antenne unten")]),
    fen: [{ typ: "airliner", n: 15, z: z(7.85), dz: 0.53, y: 2.78, w: 0.26, h: 0.38, r: 0.6, d: 0.05, gap: 0.12 }],
    tuer: [{ typ: "airliner", n: 1, z: z(4.95), dz: 10, y: 2.38, w: 1.27, h: 1.53, r: 0.14, d: 0.12, fen: false, a: Object.assign({}, TUER, { sl: 1.4 }) }, { typ: "airliner", n: 1, z: z(7.15), dz: 10, y: 2.7, w: 0.52, h: 0.94, r: 0.2, d: 0.05, fen: true, a: Object.assign({}, NOT) }, { typ: "airliner", n: 1, z: z(16.5), dz: 10, y: 2.52, w: 0.76, h: 1.75, r: 0.2, d: 0.12, fen: true, a: Object.assign({}, TUER, { sl: -0.95, hg: "h" }) }] };
  /* Bug: zwei Klappen bis zur Mitte. Hauptfahrwerk: untere Außenseite der Verkleidung, öffnet nach außen und bleibt offen; die innere Klappe macht nur beim Ein- und Ausfahren auf */
  const wulst = mdl.parts.find((q) => q.id === "k9"), n = klappe(mdl, mdl.body, "body", (c) => c[2] < z(1.05) && c[2] > z(2.4) && c[0] < 0.36 && c[1] < 1.6, (a, b) => b.x - a.x, { w: 95, zt: 1.2 });
  const h = klappe(mdl, wulst, wulst, (c) => c[2] < z(10.1) && c[2] > z(11.35) && c[0] > 1.3 && c[1] < 1.3, (a, b) => b.y - a.y, { w: 80, zt: 1.6 }); 
  const i = klappe(mdl, wulst, wulst, (c) => c[2] < z(10.1) && c[2] > z(11.35) && c[0] > 0.45 && c[0] < 1.75 && c[1] < 1.1, (a, b) => a.x - b.x, { w: 100, zt: 1.6, zu: 1 }); n.n = "Bugklappe"; h.n = "Fahrwerksklappe außen"; i.n = "Fahrwerksklappe innen";
  return { name: "Harkon-S500", color: FARBE.weiss, mass: 11700, seats: 48, pax: 30, cargo: 0, maxPayload: 5300, mtow: 18600, thrust: 22.5, idle: 6, spool: 2.6, burn: 620, burnIdle: 110, tank: 5625, fuelStart: 40, revThrust: 45, revTime: 1, vr: 195, liftK: 150, vmax: 600, vmo: 463, stall: 17, flapLift: 72, flapDrag: 120, brakeDrag: 70, brakeLift: 25, gearDrag: 32, roll: 22, pitch: 8, yaw: 6, resp: 0.85, gearTime: 7, flapTime: 11, kMain: 290, cMain: 28, travelMain: 0.36, kNose: 125, cNose: 13, travelNose: 0.32, rebound: 1.6, brake: 80, steer: 60, steerFast: 6, steerRate: 18, snd: jetPreset("prop6"), mdl: mdl };
}
let D = null;
/* ganzes Flugzeug, wird einmal gebaut */
export const harkonS500 = () => D || (D = bauen());
