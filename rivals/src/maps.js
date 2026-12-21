// ===== maps.js · Eingebaute Maps =====
// Testarena: aus Code gebaut (bis Noahs erste Map kommt). Enthält alles, was die Bewegung braucht: lange Wände für Wallruns,
// Kanten zum Hochziehen (2,2–2,6 m), niedrige Deckungen zum Drüberflanken, Rampen und eine Mulde zum Sliden, Plattformen mit Brücken,
// gemalte Böden (Asphalt, Gras, Erde, Pfützen), Lampen, ein Volumen mit Scheinwerfer (Lichtkegel nach dem Backen) und eine Reflexions-Sonde.
// Später: fertig gebackene Maps als Datei in rivals/maps/ (Eintrag mit file).
import { DEG } from "riv/core.js";
import { Terrain, packRLE, mixPaint } from "riv/terrain.js";

export const MAPS = [
  { id: "testarena", de: "Testarena", en: "Test arena", d: ["Kleine Arena zum Ausprobieren von Bewegung und Waffen", "Small arena for trying movement and weapons"], file: "Testarena.json", gen: () => testArena() }
];

const r3 = (v) => Math.round(v * 1000) / 1000;
let N = 0; const id = (p) => p + (++N);
function rot(a, deg) { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [r3(a[0] * c + a[2] * s), a[1], r3(-a[0] * s + a[2] * c)]; }
// Quader auf dem Boden (Mitte cx/cz, Breite w entlang x, Tiefe d entlang z, Höhe h, ab Höhe y0, gedreht um deg)
function box(cx, cz, w, d, h, y0, c, deg) { const u = rot([1, 0, 0], deg || 0); return { id: id("s"), s: "rect", o: [cx, y0 || 0, cz], n: [0, 1, 0], u: u, pts: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], h: h, c: c }; }
function cyl(cx, cz, r, h, y0, c) { const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; pts.push([r3(Math.cos(a) * r), r3(Math.sin(a) * r)]); } return { id: id("s"), s: "circle", o: [cx, y0 || 0, cz], n: [0, 1, 0], u: [1, 0, 0], pts: pts, h: h, c: c }; }
// Rampe: steigt entlang der Richtung deg (0 = +x) um h auf der Länge len, Breite w; Start-Mitte bei x0/z0
function ramp(x0, z0, len, w, h, deg, c, y0) {
  const f = rot([1, 0, 0], deg), side = rot([0, 0, 1], deg), o = [r3(x0 - side[0] * w / 2), y0 || 0, r3(z0 - side[2] * w / 2)];
  return { id: id("s"), s: "tri", o: o, n: side, u: f, pts: [[0, 0], [len, 0], [len, h]], h: w, c: c };
}

const C = { wall: "#C9C7C1", wall2: "#9EA1A5", dark: "#6E7176", deep: "#3A3C40", light: "#E9E5DC", orange: "#E2621B", teal: "#5FC2CF", yellow: "#E8C547", blue: "#3F7CAC", green: "#7A9E7E", rose: "#C97B84" };

export function testArena() {
  N = 0; const S = [];
  // Außenmauer (60 × 60 m) mit Lücken an den Ecken für Wallruns entlang der Innenseite
  const R = 30, H = 5;
  S.push(box(0, -R, 2 * R - 8, 1, H, 0, C.wall2), box(0, R, 2 * R - 8, 1, H, 0, C.wall2), box(-R, 0, 1, 2 * R - 8, H, 0, C.wall2), box(R, 0, 1, 2 * R - 8, H, 0, C.wall2));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((q) => S.push(box(q[0] * (R - 3), q[1] * (R - 3), 6, 6, H + 1.5, 0, C.dark, 45)));
  // Zentrum: zweistöckiger Turm mit Treppe (Rampe) und Brücken zu zwei Plattformen
  S.push(box(0, 0, 8, 8, 3.2, 0, C.light));                       // Sockel (Kante 3,2 m: nur mit Wand-Hochlaufen)
  S.push(box(0, 0, 4, 4, 2.4, 3.2, C.orange));                    // Turmspitze (vom Sockel aus 2,4 m: hängen und hochziehen)
  S.push(ramp(-14, 0, 10, 3, 3.2, 0, C.wall));                     // Rampe auf den Sockel (von Westen)
  S.push(box(-4.5 - 0.0, 0, 1, 3, 3.2, 0, C.light));               // Anschluss Rampe
  S.push(box(14, -12, 7, 7, 2.6, 0, C.teal), box(14, 12, 7, 7, 2.6, 0, C.yellow));   // Plattformen (2,6 m: hochziehen)
  S.push(box(8.7, -7.2, 1.6, 10, 0.4, 2.9, C.wall2, -40), box(8.7, 7.2, 1.6, 10, 0.4, 2.9, C.wall2, 40));   // Brücken
  // Wallrun-Wände: lange, dünne Wände über Gruben-Abschnitten
  S.push(box(-16, -18, 12, 0.5, 4.5, 0, C.blue), box(-16, 18, 12, 0.5, 4.5, 0, C.blue));
  S.push(box(20, 0, 0.5, 12, 4.5, 0, C.rose));
  S.push(box(-23, -9, 0.5, 9, 4, 0, C.green), box(-23, 9, 0.5, 9, 4, 0, C.green));
  // Deckungen zum Flanken (0,9–1,2 m) und Kanten zum Hochziehen (2,2 m)
  [[-6, -14, 4, 1, 1.0], [6, 14, 4, 1, 1.0], [-8, 10, 1, 4, 1.15], [8, -10, 1, 4, 1.15], [0, 20, 6, 1, 0.9], [0, -20, 6, 1, 0.9], [22, -20, 3, 3, 1.1], [-22, 22, 3, 3, 1.1]].forEach((b) => S.push(box(b[0], b[1], b[2], b[3], b[4], 0, C.wall)));
  S.push(box(-12, -6, 3, 3, 2.2, 0, C.dark), box(-12, 6, 3, 3, 2.2, 0, C.dark), box(22, 20, 4, 2, 2.4, 0, C.deep));
  // Säulen
  S.push(cyl(6, -4, 0.6, 6, 3.2, C.light), cyl(-6, 4, 0.6, 3.2, 0, C.wall2), cyl(-4, -22, 0.8, 4.5, 0, C.wall2), cyl(4, 22, 0.8, 4.5, 0, C.wall2));
  // Überdachter Gang im Nordosten (für das Volumen mit Scheinwerfer)
  S.push(box(18, 24.5, 10, 0.4, 4, 0, C.wall2), box(18, 19.5 - 0.0, 10, 0.4, 4, 0, C.wall2, 0), box(18, 22, 10, 5.4, 0.4, 4, C.deep));
  S[S.length - 2].o = [18, 0, 19.3]; S[S.length - 2].h = 1.2;   // niedrige Brüstung an der offenen Seite
  // Gelände: Mulde im Südwesten (Slide wird abwärts schneller), sanfte Hügel im Nordwesten, gemalte Böden
  const T = new Terrain(), n = T.n, H0 = T.h, W = T.w, cell = T.cell, org = T.org;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = org + i * cell, z = org + j * cell, k = j * n + i;
    if (Math.abs(x) > R + 0.5 || Math.abs(z) > R + 0.5) { if (Math.abs(x) < 90 && Math.abs(z) < 90) H0[k] = Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - R - 6) * 0.25) * (1 + 0.3 * Math.sin(x * 0.07 + z * 0.05)); continue; }
    const dx = x + 14, dz = z + 12, d = Math.hypot(dx * 0.8, dz);
    if (d < 9) H0[k] = -1.6 * Math.cos(Math.min(1, d / 9) * Math.PI / 2) ** 2;
    const hx = x + 14, hz = z - 14, dh = Math.hypot(hx, hz); if (dh < 7) H0[k] += 0.9 * Math.cos(dh / 7 * Math.PI / 2) ** 2;
    // Böden: Asphalt-Wege (Kreuz durch die Mitte), Gras außen, Erde in der Mulde, Pfützen auf dem Asphalt
    const kw = k * 4, road = Math.abs(x) < 3.2 || Math.abs(z) < 3.2;
    if (road) mixPaint(W, kw, 2, 255);
    else if (d < 10) mixPaint(W, kw, 1, 230);
    else if (Math.abs(x) > 24 || Math.abs(z) > 24 || dh < 8) mixPaint(W, kw, 0, 210);
    else if ((x * 7 + z * 13) % 11 > 9) mixPaint(W, kw, 1, 90);
    const p1 = Math.hypot(x - 1.5, z + 9), p2 = Math.hypot(x + 7, z - 1.2), p3 = Math.hypot(x - 10, z - 1.0);
    const wet = Math.max(1 - p1 / 1.8, 1 - p2 / 1.3, 1 - Math.hypot((x - 10) * 0.5, z - 1.0) / 1.2, 1 - Math.hypot(x + 14, z + 12) / 2.2);
    if (wet > 0) W[kw + 3] = Math.min(255, Math.round(wet * 2.2 * 255));
  }
  const terrain = T.toJSON(); T.dispose();
  // Ecken nicht direkt in die Eck-Pfeiler (die reichen bis ±24,9 auf der Diagonale)
  const spawns = [[-23.5, -23.5, 45], [23.5, -23.5, -45], [-19, 25.5, 143], [25, 17, -124], [0, -26, 0], [0, 26, 180], [-26, 0, 90], [26, 0, -90]].map((s, i) => ({ id: "sp" + i, p: [s[0], 0, s[1]], yaw: s[2] * DEG }));
  const lights = [
    { id: "l1", type: "bulb", p: [0, 7.2, 0], c: "#FFD9A0", i: 30, range: 14, size: 0.15 },
    { id: "l2", type: "spot", p: [18, 3.7, 22], r: [-70, 0, 0], c: "#FFE2B0", i: 120, range: 9, angle: 28, pen: 40 },
    { id: "l3", type: "area", p: [14, 2.7, -8.45], r: [0, 0, 0], c: "#8FD3FF", i: 18, range: 8, w: 3, hgt: 0.5 },
    { id: "l4", type: "bulb", p: [-12, 2.7, -6], c: "#FFB070", i: 12, range: 8, size: 0.1 }
  ];
  const vols = [{ id: "v1", p: [18, 2, 22], r: [0, 0, 0], s: [9.6, 3.9, 4.8], c: "#ffffff", d: 30, sun: 40, amb: 20 }];
  const probes = [{ id: "pr1", p: [0, 2.5, -9], s: [60, 14, 60] }, { id: "pr2", p: [-14, 1.5, -12], s: [24, 8, 24] }];
  return { format: "rivals-map", v: 1, id: "testarena", name: "Testarena", sky: { time: 16.5, az: 30, sunI: 1, ambI: 1 }, structs: S, spawns: spawns, lights: lights, vols: vols, probes: probes, terrain: terrain };
}
