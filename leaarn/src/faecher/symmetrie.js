// ===== faecher/symmetrie.js · Mathe „Achse oder Punkt?“ (seit v0.23) =====
// Figur ansehen: achsensymmetrisch, punktsymmetrisch, beides oder keins? Danach zeigt eine Animation die Spiegelung bzw. Drehung.
// Die Symmetrien werden aus den Koordinaten berechnet (nicht von Hand eingetragen), Fehler in den Daten sind so ausgeschlossen.
// Leicht: geometrische Figuren. Mittel: Buchstaben und Zeichen aus Kästchen. Schwer: zufällige Kästchenfiguren, zusätzlich Anzahl der Achsen.
import { L2, PR } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";
import { aufgabenSpiel } from "le/faecher/aufgaben.js";

const OPT = [L2("nur achsensymmetrisch", "line symmetry only"), L2("nur punktsymmetrisch", "point symmetry only"), L2("beides", "both"), L2("keins von beiden", "neither")];

// ---------- Vielecke (Leicht) ----------
const reg = (n, r, rot) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; });
const stern = (n, r1, r2) => Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)]; });
const VIEL = [
  [L2("Quadrat", "Square"), [[20, 20], [80, 20], [80, 80], [20, 80]]], [L2("Rechteck", "Rectangle"), [[10, 30], [90, 30], [90, 70], [10, 70]]],
  [L2("Gleichseitiges Dreieck", "Equilateral triangle"), reg(3, 44, -Math.PI / 2)], [L2("Gleichschenkliges Dreieck", "Isosceles triangle"), [[50, 10], [78, 85], [22, 85]]],
  [L2("Allgemeines Dreieck", "Scalene triangle"), [[12, 80], [88, 80], [34, 18]]], [L2("Parallelogramm", "Parallelogram"), [[8, 72], [64, 72], [92, 28], [36, 28]]],
  [L2("Raute", "Rhombus"), [[50, 8], [78, 50], [50, 92], [22, 50]]], [L2("Drachenviereck", "Kite"), [[50, 8], [78, 38], [50, 92], [22, 38]]],
  [L2("Gleichschenkliges Trapez", "Isosceles trapezium"), [[8, 75], [92, 75], [70, 25], [30, 25]]], [L2("Allgemeines Trapez", "Trapezium"), [[8, 75], [92, 75], [62, 25], [22, 25]]],
  [L2("Regelmäßiges Sechseck", "Regular hexagon"), reg(6, 42, 0)], [L2("Regelmäßiges Fünfeck", "Regular pentagon"), reg(5, 42, -Math.PI / 2)],
  [L2("Rechtwinkliges, gleichschenkliges Dreieck", "Right isosceles triangle"), [[18, 82], [82, 82], [18, 18]]], [L2("Pfeil", "Arrow"), [[10, 40], [55, 40], [55, 22], [90, 50], [55, 78], [55, 60], [10, 60]]],
  [L2("Stern", "Star"), stern(5, 44, 18)], [L2("Blitz", "Zigzag"), [[20, 20], [60, 20], [45, 45], [80, 45], [80, 80], [40, 80], [55, 55], [20, 55]]],
  [L2("Rechtwinkliges Dreieck", "Right triangle"), [[15, 80], [85, 80], [15, 30]]], [L2("Doppelpfeil", "Double arrow"), [[5, 50], [25, 28], [25, 42], [75, 42], [75, 28], [95, 50], [75, 72], [75, 58], [25, 58], [25, 72]]]
];
// Symmetrie eines Punktsatzes um den Schwerpunkt der Punkte: Achsen (Winkel in Grad, 0 = waagerecht) und Punktsymmetrie
function symPunkte(pts, tol) {
  const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
  const hat = (q) => pts.some((p) => Math.abs(p[0] - q[0]) < tol && Math.abs(p[1] - q[1]) < tol);
  const pass = [];
  for (let d = 0; d < 180; d += 0.5) {
    const a = d * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a);
    if (pts.every((p) => { const x = p[0] - c[0], y = p[1] - c[1], k = 2 * (x * ux + y * uy); return hat([c[0] + k * ux - x, c[1] + k * uy - y]); })) pass.push(d);
  }
  // benachbarte Treffer (Toleranz) zu einer Achse zusammenfassen, auch über 180° → 0° hinweg
  const gr = []; pass.forEach((d) => { const g = gr.find((x) => x.some((b) => Math.abs(b - d) <= 1 || Math.abs(b - d) >= 179)); if (g) g.push(d); else gr.push([d]); });
  const achsen = gr.map((g) => { const m = g.map((d) => (g.some((b) => b > 170) && d < 10 ? d + 180 : d)); return Math.round((m.reduce((x, y) => x + y, 0) / m.length) % 180); });
  return { c: c, achsen: achsen, punkt: pts.every((p) => hat([2 * c[0] - p[0], 2 * c[1] - p[1]])) };
}

// ---------- Kästchenfiguren (Mittel/Schwer) ----------
const ZEI = {
  H: "1...1/1...1/1...1/11111/1...1/1...1/1...1", I: "11111/..1../..1../..1../..1../..1../11111", O: ".111./1...1/1...1/1...1/1...1/1...1/.111.", X: "1...1/1...1/.1.1./..1../.1.1./1...1/1...1",
  N: "1...1/11..1/1.1.1/1..11/1...1", Z: "11111/...1./..1../.1.../11111", S: "11111/1..../11111/....1/11111", E: "11111/1..../11111/1..../11111", F: "11111/1..../1111./1..../1....",
  L: "1..../1..../1..../1..../11111", T: "11111/..1../..1../..1../..1..", A: ".111./1...1/11111/1...1/1...1", M: "1...1/11.11/1.1.1/1...1/1...1", U: "1...1/1...1/1...1/1...1/.111.",
  D: "1111./1...1/1...1/1...1/1111.", C: ".1111/1..../1..../1..../.1111", K: "1...1/1..1./111../1..1./1...1", P: "1111./1...1/1111./1..../1....", R: "1111./1...1/1111./1..1./1...1",
  G: ".1111/1..../1.111/1...1/.111.", J: "....1/....1/....1/1...1/.111.", "8": ".111./1...1/.111./1...1/.111.", "+": ".1./111/.1.", "↑": "..1../.111./1.1.1/..1../..1..", "⇔": ".1...1./1111111/.1...1."
};
const zellen = (s) => { const out = []; s.split("/").forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "1") out.push([x, y]); })); return out; };
// Symmetrie von Kästchen um die Mitte ihres Rahmens: senkrecht, waagerecht, zwei Diagonalen (nur bei quadratischem Rahmen), Punkt
function symZellen(cells) {
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const key = new Set(cells.map((c) => c[0] + "," + c[1])), ok = (f) => cells.every((c) => key.has(f(c).join(",")));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, achsen = [];
  if (ok((c) => [x0 + x1 - c[0], c[1]])) achsen.push(90);
  if (ok((c) => [c[0], y0 + y1 - c[1]])) achsen.push(0);
  if (x1 - x0 === y1 - y0) { if (ok((c) => [c[1] - y0 + x0, c[0] - x0 + y0])) achsen.push(45); if (ok((c) => [x1 - (c[1] - y0), y1 - (c[0] - x0)])) achsen.push(135); }
  return { c: [cx + 0.5, cy + 0.5], achsen: achsen, punkt: ok((c) => [x0 + x1 - c[0], y0 + y1 - c[1]]), box: [x0, y0, x1, y1] };
}
function zufallsFigur(R) {
  const N = 6, ziel = Math.floor(R() * 4);   // 0 Achse, 1 Punkt, 2 beides, 3 keins (Ergebnis wird danach berechnet)
  const blob = (w, h, n) => { const s = new Set([Math.floor(R() * w) + "," + Math.floor(R() * h)]); let v = 0; while (s.size < n && v++ < 500) { const a = [...s][Math.floor(R() * s.size)].split(",").map(Number), d = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(R() * 4)], x = a[0] + d[0], y = a[1] + d[1]; if (x >= 0 && y >= 0 && x < w && y < h) s.add(x + "," + y); } return [...s].map((k) => k.split(",").map(Number)); };
  let cells;
  if (ziel === 0) { const h = blob(3, N, 6 + Math.floor(R() * 4)); if (!h.some((c) => c[0] === 2)) h.push([2, h[0][1]]); cells = h.concat(h.map((c) => [N - 1 - c[0], c[1]])); if (R() < 0.35) cells = cells.map((c) => [c[1], c[0]]); }
  else if (ziel === 1) { const h = blob(3, N, 6 + Math.floor(R() * 4)); if (!h.some((c) => c[0] === 2)) h.push([2, h[0][1]]); cells = h.concat(h.map((c) => [N - 1 - c[0], N - 1 - c[1]])); }
  else if (ziel === 2) { const h = blob(3, 3, 3 + Math.floor(R() * 4)); if (!h.some((c) => c[0] === 2)) h.push([2, 2]); if (!h.some((c) => c[1] === 2)) h.push([0, 2]); cells = h.concat(h.map((c) => [N - 1 - c[0], c[1]]), h.map((c) => [c[0], N - 1 - c[1]]), h.map((c) => [N - 1 - c[0], N - 1 - c[1]])); }
  else cells = blob(N, N, 9 + Math.floor(R() * 6));
  const m = new Map(); cells.forEach((c) => m.set(c.join(","), c)); return [...m.values()];
}

// ---------- Zeichnen ----------
const S = 150;
function svgVieleck(pts, extra) { return '<svg class="le-sym" viewBox="0 0 100 100" width="' + S + '">' + '<polygon class="le-symf" points="' + pts.map((p) => p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" ") + '"/>' + (extra || "") + "</svg>"; }
function svgZellen(cells, extra) {
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1, n = Math.max(w, h) + 2;
  const ox = (n - w) / 2 - Math.min(...xs), oy = (n - h) / 2 - Math.min(...ys);
  return { ox: ox, oy: oy, n: n, svg: (inner) => '<svg class="le-sym" viewBox="0 0 ' + n + " " + n + '" width="' + S + '">' + inner + (extra || "") + "</svg>", cells: (cls) => cells.map((c) => '<rect class="' + cls + '" x="' + (c[0] + ox) + '" y="' + (c[1] + oy) + '" width="1" height="1"/>').join("") };
}
// Animation danach: Achsen gestrichelt, eine Kopie klappt um die erste Achse bzw. dreht sich um 180°
function nachher(form, sym, isZ) {
  const L = isZ ? svgZellen(form) : null, n = isZ ? L.n : 100, cx = isZ ? sym.c[0] + L.ox : sym.c[0], cy = isZ ? sym.c[1] + L.oy : sym.c[1], sw = isZ ? 0.12 : 1.2;
  const shape = (cls) => (isZ ? L.cells(cls) : '<polygon class="' + cls + '" points="' + form.map((p) => p[0].toFixed(2) + "," + p[1].toFixed(2)).join(" ") + '"/>');
  const axLines = sym.achsen.map((d) => { const a = d * Math.PI / 180, r = n * 0.7; return '<line class="le-symax" stroke-width="' + sw + '" x1="' + (cx - r * Math.cos(a)) + '" y1="' + (cy - r * Math.sin(a)) + '" x2="' + (cx + r * Math.cos(a)) + '" y2="' + (cy + r * Math.sin(a)) + '"/>'; }).join("");
  const box = (inner, cap) => '<figure><svg class="le-sym" viewBox="0 0 ' + n + " " + n + '" width="' + S + '">' + inner + "</svg><figcaption>" + cap + "</figcaption></figure>";
  const de = PR.lang !== "en", parts = [];
  const flip = (d, bad) => { const g = '<g class="le-symflip' + (bad ? " le-symbad" : "") + '" style="transform-origin:' + cx + "px " + cy + 'px">' + '<g transform="rotate(' + (-d) + " " + cx + " " + cy + ')">' + shape("le-symg") + "</g></g>"; return shape("le-symf") + '<g transform="rotate(' + d + " " + cx + " " + cy + ')">' + g + "</g>"; };
  if (sym.achsen.length) parts.push(box(flip(sym.achsen.includes(90) ? 90 : sym.achsen[0]) + axLines, (de ? sym.achsen.length + (sym.achsen.length === 1 ? " Symmetrieachse" : " Symmetrieachsen") : sym.achsen.length + (sym.achsen.length === 1 ? " line of symmetry" : " lines of symmetry"))));
  if (sym.punkt) parts.push(box(shape("le-symf") + '<g class="le-symrot" style="transform-origin:' + cx + "px " + cy + 'px">' + shape("le-symg") + "</g>" + '<circle class="le-symc" cx="' + cx + '" cy="' + cy + '" r="' + (isZ ? 0.25 : 2.5) + '"/>', de ? "Drehung um 180° passt" : "180° turn fits"));
  if (!sym.achsen.length && !sym.punkt) parts.push(box(flip(90, true), de ? "Gespiegelt passt es nicht" : "Mirrored, it doesn't fit"), box(shape("le-symf") + '<g class="le-symrot le-symbad" style="transform-origin:' + cx + "px " + cy + 'px">' + shape("le-symg") + "</g>", de ? "Gedreht auch nicht" : "Turned, neither"));
  return '<div class="le-symn">' + parts.join("") + "</div>";
}
const klasse = (sym) => (sym.achsen.length && sym.punkt ? 2 : sym.achsen.length ? 0 : sym.punkt ? 1 : 3);
function aufgabe(form, isZ, name, lvl) {
  const sym = isZ ? symZellen(form) : symPunkte(form, 0.8), k = klasse(sym);
  const bild = isZ ? (() => { const L = svgZellen(form); return L.svg(L.cells("le-symf")); })() : svgVieleck(form);
  const felder = [{ art: "wahl", lab: L2("Die Figur ist …", "The shape has …"), optionen: OPT, antwort: k }];
  if (lvl === 2) felder.push({ art: "zahl", lab: L2("Anzahl Symmetrieachsen", "Number of lines of symmetry"), antwort: sym.achsen.length });
  const a = sym.achsen.length, n = name ? name.de + ": " : "", ne = name ? name.en + ": " : "";
  const erkl = L2(n + (a ? a + (a === 1 ? " Symmetrieachse" : " Symmetrieachsen") : "keine Symmetrieachse") + (sym.punkt ? ", und nach einer halben Drehung (180°) sieht sie gleich aus." : ", nach einer halben Drehung sieht sie anders aus."),
    ne + (a ? a + (a === 1 ? " line of symmetry" : " lines of symmetry") : "no line of symmetry") + (sym.punkt ? ", and after a half turn (180°) it looks the same." : ", after a half turn it looks different."));
  return { text: L2("Welche Symmetrie hat diese Figur?", "What symmetry does this shape have?"), bild: bild, felder: felder, erkl: erkl, nachher: nachher(form, sym, isZ) };
}
function runde(R, lvl) {
  if (lvl === 0) return shuffle(VIEL, R).slice(0, 6).map((v) => aufgabe(v[1], false, v[0], 0));
  if (lvl === 1) return shuffle(Object.keys(ZEI), R).slice(0, 6).map((k) => aufgabe(zellen(ZEI[k]), true, L2("„" + k + "“", "“" + k + "”"), 1));
  const out = [], seen = new Set();   // Schwer: möglichst alle vier Antworten vertreten
  for (let v = 0; out.length < 6 && v < 400; v++) { const f = zufallsFigur(R), kk = klasse(symZellen(f)); const cnt = out.filter((x) => x.k === kk).length; if (cnt >= 2) continue; out.push({ f: f, k: kk }); seen.add(kk); }
  return out.map((x) => aufgabe(x.f, true, null, 2));
}

export const SYMMETRIE = minispiel({
  id: "achse-oder-punkt", name: L2("Achse oder Punkt?", "Line or point?"), klasse: 6, stufe: null, spiel: aufgabenSpiel(L2("Symmetrie", "Symmetry"), "le-afsym"),
  info: L2("Achsensymmetrisch, punktsymmetrisch, beides oder keins? Mit Animation zur Auflösung.", "Line symmetry, point symmetry, both or neither? Animated answers."),
  regeln: L2("6 Figuren. Entscheide, ob sie achsensymmetrisch (man kann sie so falten, dass beide Hälften aufeinanderliegen), punktsymmetrisch (nach einer halben Drehung sieht sie gleich aus), beides oder keins davon ist. Danach zeigt eine Animation die Lösung. Auf Schwer zählst du auch die Symmetrieachsen.",
    "6 shapes. Decide whether each has line symmetry (it can be folded so both halves match), point symmetry (it looks the same after a half turn), both or neither. An animation then shows the answer. On hard you also count the lines of symmetry."),
  stufen: stufen(L2("Dreiecke, Vierecke, Vielecke", "Triangles, quadrilaterals, polygons"), L2("Buchstaben und Zeichen", "Letters and symbols"), L2("Zufällige Kästchenfiguren, dazu die Anzahl der Achsen", "Random grid shapes, plus the number of lines")),
  erzeugen(R, opt) { const lv = (opt && opt.lvl) | 0; return [{ art: "spiel", aufgaben: runde(R, lv) }]; }
});
export const _test = { symPunkte, symZellen, zellen, ZEI, VIEL, zufallsFigur };
