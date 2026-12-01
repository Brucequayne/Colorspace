// ===== faecher/mathe7.js · Mathe-Übungen mit Eingabefeldern (seit v0.23) =====
// Wertetabelle füllen (Zuordnungen), Rabatt-Shop (Prozentrechnung), Fläche & Umfang (Figuren), Glücksrad-Wette (Stochastik).
// Alle laufen über aufgabenSpiel() aus aufgaben.js. Zahlen sind so gewählt, dass die Ergebnisse glatt oder auf Cent genau sind.
import { L2, PR } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";
import { aufgabenSpiel, zf, geld, kuerze } from "le/faecher/aufgaben.js";

const ri = (R, a, b) => a + Math.floor(R() * (b - a + 1)), pick = (R, l) => l[Math.floor(R() * l.length)];
const en = () => PR.lang === "en";
const r2 = (x) => Math.round(x * 100) / 100, glatt = (x, d) => Math.abs(x * Math.pow(10, d) - Math.round(x * Math.pow(10, d))) < 1e-7;

// =====================================================================
// 1) Wertetabelle füllen (Zuordnungen, Klasse 7)
// =====================================================================
const PROP = [
  [L2("Äpfel (kg)", "Apples (kg)"), L2("Preis (€)", "Price (€)"), [2, 3, 4, 5], [1.5, 2.5, 1.2, 3.5, 0.8]],
  [L2("Hefte (Stück)", "Exercise books"), L2("Preis (€)", "Price (€)"), [2, 3], [1.5, 1.25, 0.9, 2.4]],
  [L2("Zeit (h)", "Time (h)"), L2("Strecke (km)", "Distance (km)"), [40, 50, 60, 80], [45, 75, 12.5]],
  [L2("Benzin (l)", "Petrol (l)"), L2("Preis (€)", "Price (€)"), [2], [1.8, 1.75, 1.6]],
  [L2("Kinokarten", "Cinema tickets"), L2("Preis (€)", "Price (€)"), [8, 9, 12], [7.5, 8.5, 9.5]],
  [L2("Mehl (g)", "Flour (g)"), L2("Kekse (Stück)", "Biscuits"), [], []],
  [L2("Arbeitszeit (h)", "Working time (h)"), L2("Lohn (€)", "Wage (€)"), [12, 15, 20], [13.5, 12.5, 14.5]]
];
const ANTI = [
  [L2("Arbeiter", "Workers"), L2("Tage", "Days"), [24, 36, 48, 60, 72, 120], 2, 12],
  [L2("Geschwindigkeit (km/h)", "Speed (km/h)"), L2("Fahrzeit (h)", "Travel time (h)"), [240, 360, 600, 720], 20, 120],
  [L2("Personen", "People"), L2("Pizzastücke pro Person", "Pizza slices each"), [24, 36, 48, 60], 2, 12],
  [L2("Pumpen", "Pumps"), L2("Stunden zum Leeren", "Hours to empty"), [24, 36, 48, 72], 2, 12],
  [L2("Breite (m)", "Width (m)"), L2("Länge (m) bei gleicher Fläche", "Length (m), same area"), [36, 48, 60, 72, 120], 2, 20],
  [L2("Kinder", "Children"), L2("Bonbons pro Kind", "Sweets each"), [60, 72, 84, 90, 120], 2, 15]
];
const teiler = (P) => { const d = []; for (let i = 1; i <= P; i++) if (P % i === 0) d.push(i); return d; };
function tabelle(R, lvl) {
  const anti = lvl > 0 && R() < 0.5, nGap = lvl === 0 ? 2 : 3;
  let xs, ys, ctx, regel;
  if (!anti) {
    ctx = pick(R, PROP.filter((c) => c[2].length || lvl === 0));
    let k = lvl === 0 ? (ctx[2].length ? pick(R, ctx[2]) : ri(R, 2, 9)) : lvl === 1 ? (R() < 0.5 && ctx[2].length ? pick(R, ctx[2]) : pick(R, ctx[3].length ? ctx[3] : [2, 3, 5])) : pick(R, ctx[3].length ? ctx[3] : [1.5, 2.5]);
    if (ctx[0].de.startsWith("Mehl")) k = 0.2;   // 100 g → 20 Kekse
    const pool = ctx[0].de.startsWith("Mehl") ? [50, 100, 150, 200, 250, 300, 400, 500] : lvl === 2 ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15] : [1, 2, 3, 4, 5, 6, 8, 10];
    xs = shuffle(pool, R).slice(0, 5).sort((a, b) => a - b); ys = xs.map((x) => r2(x * k)); regel = k;
  } else {
    ctx = pick(R, ANTI); const P = pick(R, ctx[2]), d = teiler(P).filter((x) => x > 1 && x < P && (lvl === 2 || P / x === Math.round(P / x)));
    xs = shuffle(d, R).slice(0, 5).sort((a, b) => a - b); ys = xs.map((x) => r2(P / x)); regel = P;
  }
  // Lücken: Leicht nur y-Werte, sonst darf auch ein x fehlen. Mindestens ein vollständiges Paar bleibt stehen.
  const ref = ri(R, 0, 4), idx = shuffle([0, 1, 2, 3, 4].filter((i) => i !== ref), R).slice(0, nGap).sort();
  const gaps = idx.map((i, g) => ({ i: i, x: lvl > 0 && g === nGap - 1 && R() < 0.6 }));
  const B = "ABC";
  const cell = (row, i) => { const gi = gaps.findIndex((g) => g.i === i && g.x === (row === 0)); if (gi >= 0) return '<td class="le-tgap">' + B[gi] + "</td>"; return "<td>" + zf(row === 0 ? xs[i] : ys[i]) + "</td>"; };
  const bild = '<table class="le-wt"><tr><th>' + tlx(ctx[0]) + "</th>" + xs.map((x, i) => cell(0, i)).join("") + "</tr><tr><th>" + tlx(ctx[1]) + "</th>" + ys.map((y, i) => cell(1, i)).join("") + "</tr></table>";
  const felder = [{ art: "wahl", lab: L2("Art der Zuordnung", "Type of relation"), optionen: [L2("proportional", "proportional"), L2("antiproportional", "inversely proportional")], antwort: anti ? 1 : 0 }]
    .concat(gaps.map((g, gi) => ({ art: "zahl", lab: B[gi] + " =", antwort: g.x ? xs[g.i] : ys[g.i], tol: 0.005 })));
  const erkl = anti ? L2("Antiproportional: Das Produkt bleibt gleich, " + zf(xs[ref]) + " · " + zf(ys[ref]) + " = " + zf(regel) + ". Also y = " + zf(regel) + " : x.", "Inversely proportional: the product stays the same, " + zf(xs[ref]) + " · " + zf(ys[ref]) + " = " + zf(regel) + ". So y = " + zf(regel) + " ÷ x.")
    : L2("Proportional: Der Quotient bleibt gleich, " + zf(ys[ref]) + " : " + zf(xs[ref]) + " = " + zf(regel) + ". Also y = " + zf(regel) + " · x.", "Proportional: the quotient stays the same, " + zf(ys[ref]) + " ÷ " + zf(xs[ref]) + " = " + zf(regel) + ". So y = " + zf(regel) + " · x.");
  return { text: L2("Ist die Zuordnung proportional oder antiproportional? Ergänze dann die Lücken.", "Is the relation proportional or inversely proportional? Then fill in the gaps."), bild: bild, felder: felder, erkl: erkl };
}

export const WERTETABELLE = minispiel({
  id: "wertetabelle", name: L2("Wertetabelle füllen", "Fill the table"), klasse: 7, stufe: null, spiel: aufgabenSpiel(L2("Zuordnungen", "Relations"), "le-afwt", { rechner: true }),
  info: L2("Proportional oder antiproportional? Art erkennen und Lücken in der Tabelle füllen.", "Proportional or inversely proportional? Spot the type and fill the gaps."),
  regeln: L2("Du bekommst 4 Wertetabellen. Entscheide zuerst, ob die Zuordnung proportional oder antiproportional ist, dann trag die fehlenden Werte A, B (und C) ein. Jedes richtige Feld zählt. Kommazahlen mit Komma oder Punkt.",
    "You get 4 tables. First decide whether the relation is proportional or inversely proportional, then enter the missing values A, B (and C). Every correct field counts. Decimals with comma or point."),
  stufen: stufen(L2("Nur proportional, ganze Zahlen, 2 Lücken", "Proportional only, whole numbers, 2 gaps"), L2("Proportional und antiproportional gemischt, 3 Lücken", "Both types mixed, 3 gaps"), L2("Kommazahlen, auch fehlende x-Werte", "Decimals, missing x values too")),
  erzeugen(R, opt) { const lv = (opt && opt.lvl) | 0; return [{ art: "spiel", aufgaben: [0, 1, 2, 3].map(() => tabelle(R, lv)) }]; }
});

// =====================================================================
// 2) Rabatt-Shop (Prozentrechnung, Klasse 7)
// =====================================================================
const WAREN = [[L2("Sneaker", "Trainers"), 60, 140], [L2("Kopfhörer", "Headphones"), 40, 200], [L2("Rucksack", "Backpack"), 30, 90], [L2("Winterjacke", "Winter coat"), 80, 220], [L2("Skateboard", "Skateboard"), 50, 160],
  [L2("Fahrradhelm", "Bike helmet"), 30, 100], [L2("Videospiel", "Video game"), 40, 80], [L2("Armbanduhr", "Watch"), 50, 300], [L2("Schreibtischlampe", "Desk lamp"), 20, 70], [L2("Hoodie", "Hoodie"), 30, 70], [L2("Fußball", "Football"), 20, 50], [L2("Bluetooth-Box", "Bluetooth speaker"), 40, 150]];
const pz = (p) => zf(p, 1) + " %";
function schild(name, alt, badge, neu) {
  return '<div class="le-tag"><b>' + name + "</b>" + (alt != null ? "<s>" + alt + "</s>" : "") + (badge ? "<i>" + badge + "</i>" : "") + "<span>" + neu + "</span></div>";
}
function rabatt(R, lvl) {
  for (let v = 0; v < 200; v++) {
    const w = pick(R, WAREN), nm = en() ? w[0].en : w[0].de;
    const typ = lvl === 0 ? pick(R, ["neu", "neu", "spar"]) : lvl === 1 ? pick(R, ["neu", "auf", "grund", "satz", "spar"]) : pick(R, ["grund", "satz", "zwei", "auf", "grund"]);
    const P = lvl === 0 ? [10, 20, 25, 50] : lvl === 1 ? [5, 10, 15, 20, 25, 30, 40, 50, 75] : [8, 12.5, 15, 35, 40, 60, 2.5, 22];
    const p = pick(R, P), q = p / 100;
    const G = lvl === 0 ? ri(R, w[1] / 10, w[2] / 10) * 10 : lvl === 1 ? ri(R, w[1] / 5, w[2] / 5) * 5 : r2(ri(R, w[1] * 10, w[2] * 10) / 10 - (R() < 0.5 ? 0.01 : 0));
    const okd = (x) => glatt(x, lvl === 0 ? 0 : 2) && x > 0;
    if (typ === "neu" || typ === "auf") {
      const auf = typ === "auf", N = G * (auf ? 1 + q : 1 - q); if (!okd(N)) continue;
      return { text: auf ? L2("Der Preis steigt um " + pz(p) + ". Was kostet es jetzt?", "The price goes up by " + pz(p) + ". What does it cost now?") : L2("Wie viel kostet es nach dem Rabatt?", "How much does it cost after the discount?"),
        bild: schild(nm, geld(G), (auf ? "+" : "−") + pz(p), "? €"), felder: [{ art: "zahl", lab: L2("neuer Preis", "new price"), einheit: "€", antwort: r2(N), tol: 0.005, zeige: geld(N) }],
        erkl: L2(geld(G) + " · " + zf(auf ? 1 + q : 1 - q, 3) + " = " + geld(N) + (auf ? " (100 % + " + pz(p) + ")" : " (100 % − " + pz(p) + ")"), geld(G) + " · " + zf(auf ? 1 + q : 1 - q, 3) + " = " + geld(N) + (auf ? " (100 % + " + pz(p) + ")" : " (100 % − " + pz(p) + ")")) };
    }
    if (typ === "spar") {
      const W = G * q; if (!okd(W)) continue;
      return { text: L2("Wie viel Euro sparst du?", "How many euros do you save?"), bild: schild(nm, null, "−" + pz(p), geld(G)), felder: [{ art: "zahl", lab: L2("Ersparnis", "saving"), einheit: "€", antwort: r2(W), tol: 0.005, zeige: geld(W) }],
        erkl: L2(pz(p) + " von " + geld(G) + " = " + geld(G) + " · " + zf(q, 3) + " = " + geld(W), pz(p) + " of " + geld(G) + " = " + geld(G) + " · " + zf(q, 3) + " = " + geld(W)) };
    }
    if (typ === "grund") {
      const N = G * (1 - q); if (!okd(N) || !glatt(G, 2)) continue;
      return { text: L2("Jetzt mit " + pz(p) + " Rabatt. Was hat es vorher gekostet?", "Now " + pz(p) + " off. What did it cost before?"), bild: schild(nm, "? €", "−" + pz(p), geld(N)),
        felder: [{ art: "zahl", lab: L2("alter Preis", "old price"), einheit: "€", antwort: r2(G), tol: 0.005, zeige: geld(G) }],
        erkl: L2(geld(N) + " sind " + pz(100 - p) + " des alten Preises: " + geld(N) + " : " + zf(1 - q, 3) + " = " + geld(G), geld(N) + " is " + pz(100 - p) + " of the old price: " + geld(N) + " ÷ " + zf(1 - q, 3) + " = " + geld(G)) };
    }
    if (typ === "satz") {
      const N = G * (1 - q); if (!okd(N)) continue;
      return { text: L2("Um wie viel Prozent wurde der Preis gesenkt?", "By what percentage was the price cut?"), bild: schild(nm, geld(G), "−? %", geld(N)),
        felder: [{ art: "zahl", lab: L2("Rabatt", "discount"), einheit: "%", antwort: p, tol: 0.05, zeige: pz(p) }],
        erkl: L2("Ersparnis " + geld(G - N) + " von " + geld(G) + ": " + zf(G - N) + " : " + zf(G) + " = " + zf(q, 3) + " = " + pz(p), "Saving " + geld(G - N) + " of " + geld(G) + ": " + zf(G - N) + " ÷ " + zf(G) + " = " + zf(q, 3) + " = " + pz(p)) };
    }
    if (typ === "zwei") {   // erst Aufschlag, dann Rabatt – Achtung: nicht einfach verrechnen
      const p2 = pick(R, [10, 20, 25, 50]), M = r2(G * (1 + p2 / 100)), N = M * (1 - q); if (!glatt(G * (1 + p2 / 100), 2) || !okd(N)) continue;
      return { text: L2("Erst wird der Preis um " + pz(p2) + " erhöht, später gibt es " + pz(p) + " Rabatt auf den neuen Preis. Was kostet es am Ende?", "First the price rises by " + pz(p2) + ", later there is " + pz(p) + " off the new price. What does it cost in the end?"),
        bild: schild(nm, geld(G), "+" + pz(p2) + " / −" + pz(p), "? €"), felder: [{ art: "zahl", lab: L2("Endpreis", "final price"), einheit: "€", antwort: r2(N), tol: 0.005, zeige: geld(N) }],
        erkl: L2(geld(G) + " · " + zf(1 + p2 / 100, 3) + " = " + geld(M) + ", dann " + geld(M) + " · " + zf(1 - q, 3) + " = " + geld(N) + ". Die Prozente darf man nicht einfach verrechnen.", geld(G) + " · " + zf(1 + p2 / 100, 3) + " = " + geld(M) + ", then " + geld(M) + " · " + zf(1 - q, 3) + " = " + geld(N) + ". You can't just add the percentages.") };
    }
  }
  return rabatt(R, 0);
}
export const RABATT = minispiel({
  id: "rabatt-shop", name: L2("Rabatt-Shop", "Discount shop"), klasse: 7, stufe: null, spiel: aufgabenSpiel(L2("Prozentrechnung", "Percentages"), "le-afshop", { rechner: true }),
  info: L2("Preisschilder mit Rabatt und Aufschlag: neuer Preis, alter Preis oder Prozentsatz.", "Price tags with discounts and mark-ups: new price, old price or percentage."),
  regeln: L2("5 Preisschilder. Mal ist der neue Preis gesucht, mal der alte Preis (Grundwert), mal der Prozentsatz. Ergebnis eintippen, Cent mit Komma (z. B. 12,50).",
    "5 price tags. Sometimes you need the new price, sometimes the old price (base value), sometimes the percentage. Type the result, cents after a comma or point (e.g. 12.50)."),
  stufen: stufen(L2("Neuer Preis und Ersparnis bei 10, 20, 25, 50 %", "New price and saving at 10, 20, 25, 50 %"), L2("Alle drei Grundaufgaben, auch Preiserhöhung", "All three basic types, price rises too"), L2("Krumme Prozente, Cent-Beträge, Aufschlag und Rabatt nacheinander", "Odd percentages, cents, mark-up then discount")),
  erzeugen(R, opt) { const lv = (opt && opt.lvl) | 0; return [{ art: "spiel", aufgaben: [0, 1, 2, 3, 4].map(() => rabatt(R, lv)) }]; }
});

// =====================================================================
// 3) Fläche & Umfang (Figuren, Klasse 6)
// =====================================================================
const C = 22, PAD = 26;   // Pixel pro Kästchen (1 Kästchen = 1 cm)
function raster(w, h, inner) {
  let g = ""; for (let x = 0; x <= w; x++) g += '<line x1="' + (PAD + x * C) + '" y1="' + PAD + '" x2="' + (PAD + x * C) + '" y2="' + (PAD + h * C) + '"/>';
  for (let y = 0; y <= h; y++) g += '<line x1="' + PAD + '" y1="' + (PAD + y * C) + '" x2="' + (PAD + w * C) + '" y2="' + (PAD + y * C) + '"/>';
  return '<svg class="le-fl" viewBox="0 0 ' + (w * C + PAD * 2) + " " + (h * C + PAD * 2) + '" width="' + (w * C + PAD * 2) + '"><g class="le-flg">' + g + "</g>" + inner + "</svg>";
}
const P = (x, y) => (PAD + x * C) + "," + (PAD + y * C);
const poly = (pts) => '<polygon class="le-flf" points="' + pts.map((p) => P(p[0], p[1])).join(" ") + '"/>';
const lab = (x, y, s, cls) => '<text class="le-flt' + (cls ? " " + cls : "") + '" x="' + (PAD + x * C) + '" y="' + (PAD + y * C) + '">' + s + "</text>";
const hl = (x1, y1, x2, y2) => '<line class="le-flh" x1="' + (PAD + x1 * C) + '" y1="' + (PAD + y1 * C) + '" x2="' + (PAD + x2 * C) + '" y2="' + (PAD + y2 * C) + '"/>';
const cm = (n) => zf(n) + " cm";
function figur(R, lvl, wantUmfang) {
  const W = 12, H = 8, ox = 1, oy = 1, F = (lab0, wert, einh) => ({ art: "zahl", lab: lab0, einheit: einh, antwort: wert, tol: 0.005 });
  const FL = L2("Fläche A =", "Area A ="), UM = L2("Umfang u =", "Perimeter P =");
  const typ = lvl === 0 ? pick(R, ["rechteck", "rechteck", "quadrat"]) : lvl === 1 ? pick(R, ["dreieck", "rdreieck", "parallelogramm", "trapez"]) : pick(R, ["L", "U", "trapez", "dreieck", "parallelogramm"]);
  if (typ === "rechteck" || typ === "quadrat") {
    const a = ri(R, 3, 10), b = typ === "quadrat" ? Math.min(a, 6) : ri(R, 2, 6), aa = typ === "quadrat" ? b : a, um = wantUmfang;
    const svg = raster(W, H, poly([[ox, oy], [ox + aa, oy], [ox + aa, oy + b], [ox, oy + b]]) + lab(ox + aa / 2, oy + b + 0.75, cm(aa)) + lab(ox + aa + 0.3, oy + b / 2 + 0.15, cm(b), "le-fll"));
    const nm = typ === "quadrat" ? L2("Quadrat", "square") : L2("Rechteck", "rectangle");
    return { text: um ? L2("Berechne den Umfang (" + nm.de + ").", "Work out the perimeter (" + nm.en + ").") : L2("Berechne die Fläche (" + nm.de + ").", "Work out the area (" + nm.en + ")."), bild: svg,
      felder: [um ? F(UM, 2 * (aa + b), "cm") : F(FL, aa * b, "cm²")], erkl: um ? L2("u = 2 · (" + aa + " + " + b + ") = " + 2 * (aa + b) + " cm", "P = 2 · (" + aa + " + " + b + ") = " + 2 * (aa + b) + " cm") : L2("A = " + aa + " · " + b + " = " + aa * b + " cm²", "A = " + aa + " · " + b + " = " + aa * b + " cm²") };
  }
  if (typ === "dreieck" || typ === "rdreieck") {
    const g = ri(R, 4, 10), h = ri(R, 3, 6), tx = typ === "rdreieck" ? 0 : ri(R, 1, g - 1), A = g * h / 2;
    if (lvl < 2 && !glatt(A, 0) && R() < 0.5) return figur(R, lvl, wantUmfang);
    const svg = raster(W, H, poly([[ox, oy + h], [ox + g, oy + h], [ox + tx, oy]]) + (typ === "rdreieck" ? "" : hl(ox + tx, oy, ox + tx, oy + h)) + lab(ox + g / 2, oy + h + 0.75, "g = " + cm(g)) + lab(ox + tx + 0.25, oy + h / 2 + 0.15, "h = " + cm(h), "le-fll"));
    return { text: L2("Berechne die Fläche des Dreiecks.", "Work out the area of the triangle."), bild: svg, felder: [F(FL, A, "cm²")], erkl: L2("A = g · h : 2 = " + g + " · " + h + " : 2 = " + zf(A) + " cm²", "A = base · height ÷ 2 = " + g + " · " + h + " ÷ 2 = " + zf(A) + " cm²") };
  }
  if (typ === "parallelogramm") {
    const g = ri(R, 4, 8), h = ri(R, 2, 6), s = ri(R, 1, 3), A = g * h;
    const svg = raster(W, H, poly([[ox, oy + h], [ox + g, oy + h], [ox + g + s, oy], [ox + s, oy]]) + hl(ox + s, oy, ox + s, oy + h) + lab(ox + g / 2, oy + h + 0.75, "g = " + cm(g)) + lab(ox + s + 0.25, oy + h / 2 + 0.15, "h = " + cm(h), "le-fll"));
    return { text: L2("Berechne die Fläche des Parallelogramms.", "Work out the area of the parallelogram."), bild: svg, felder: [F(FL, A, "cm²")], erkl: L2("A = g · h = " + g + " · " + h + " = " + A + " cm²", "A = base · height = " + g + " · " + h + " = " + A + " cm²") };
  }
  if (typ === "trapez") {
    const a = ri(R, 6, 10), c = ri(R, 2, a - 2), h = ri(R, 2, 6), s = ri(R, 0, a - c), A = (a + c) / 2 * h;
    if (lvl === 1 && !glatt(A, 0)) return figur(R, lvl, wantUmfang);
    const svg = raster(W, H, poly([[ox, oy + h], [ox + a, oy + h], [ox + s + c, oy], [ox + s, oy]]) + hl(ox + s, oy, ox + s, oy + h) + lab(ox + a / 2, oy + h + 0.75, "a = " + cm(a)) + lab(ox + s + c / 2, oy - 0.3, "c = " + cm(c)) + lab(ox + s + 0.25, oy + h / 2 + 0.15, "h = " + cm(h), "le-fll"));
    return { text: L2("Berechne die Fläche des Trapezes.", "Work out the area of the trapezium."), bild: svg, felder: [F(FL, A, "cm²")], erkl: L2("A = (a + c) : 2 · h = (" + a + " + " + c + ") : 2 · " + h + " = " + zf(A) + " cm²", "A = (a + c) ÷ 2 · h = (" + a + " + " + c + ") ÷ 2 · " + h + " = " + zf(A) + " cm²") };
  }
  if (typ === "L") {   // Rechteck mit ausgeschnittener Ecke oben rechts
    const w = ri(R, 6, 10), h = ri(R, 4, 6), cw = ri(R, 2, w - 3), ch = ri(R, 1, h - 2), A = w * h - cw * ch, u = 2 * (w + h);
    const svg = raster(W, H, poly([[ox, oy], [ox + w - cw, oy], [ox + w - cw, oy + ch], [ox + w, oy + ch], [ox + w, oy + h], [ox, oy + h]]) +
      lab(ox + w / 2, oy + h + 0.75, cm(w)) + lab(ox - 0.3, oy + h / 2 + 0.15, cm(h), "le-flr") + lab(ox + (w - cw) / 2, oy - 0.3, cm(w - cw)) + lab(ox + w + 0.3, oy + ch + (h - ch) / 2 + 0.15, cm(h - ch), "le-fll"));
    return { text: L2("Berechne Fläche und Umfang der Figur.", "Work out the area and perimeter of the shape."), bild: svg, felder: [F(FL, A, "cm²"), F(UM, u, "cm")],
      erkl: L2("Fläche: großes Rechteck " + w + " · " + h + " minus Ecke " + cw + " · " + ch + " = " + A + " cm². Umfang: Die Stufe ist so lang wie die fehlenden Rechteck-Kanten, also u = 2 · (" + w + " + " + h + ") = " + u + " cm.",
        "Area: big rectangle " + w + " · " + h + " minus corner " + cw + " · " + ch + " = " + A + " cm². Perimeter: the step is as long as the missing edges, so P = 2 · (" + w + " + " + h + ") = " + u + " cm.") };
  }
  // U-Form: Rechteck mit Kerbe in der Mitte oben
  const w = ri(R, 7, 10), h = ri(R, 4, 6), nw = ri(R, 2, w - 4), nh = ri(R, 1, h - 2), l = ri(R, 2, w - nw - 2), A = w * h - nw * nh, u = 2 * (w + h) + 2 * nh;
  const svg = raster(W, H, poly([[ox, oy], [ox + l, oy], [ox + l, oy + nh], [ox + l + nw, oy + nh], [ox + l + nw, oy], [ox + w, oy], [ox + w, oy + h], [ox, oy + h]]) +
    lab(ox + w / 2, oy + h + 0.75, cm(w)) + lab(ox - 0.3, oy + h / 2 + 0.15, cm(h), "le-flr") + lab(ox + l + nw / 2, oy + nh + 0.75, cm(nw)) + lab(ox + l + nw + 0.25, oy + nh / 2 + 0.15, cm(nh), "le-fll") + lab(ox + l / 2, oy - 0.3, cm(l)));
  return { text: L2("Berechne Fläche und Umfang der Figur.", "Work out the area and perimeter of the shape."), bild: svg, felder: [F(FL, A, "cm²"), F(UM, u, "cm")],
    erkl: L2("Fläche: " + w + " · " + h + " − " + nw + " · " + nh + " = " + A + " cm². Umfang: wie beim Rechteck 2 · (" + w + " + " + h + ") plus die beiden Seiten der Kerbe 2 · " + nh + " = " + u + " cm.",
      "Area: " + w + " · " + h + " − " + nw + " · " + nh + " = " + A + " cm². Perimeter: like the rectangle 2 · (" + w + " + " + h + ") plus both sides of the notch 2 · " + nh + " = " + u + " cm.") };
}
export const FLAECHE = minispiel({
  id: "flaeche-umfang", name: L2("Fläche & Umfang", "Area & perimeter"), klasse: 6, stufe: null, spiel: aufgabenSpiel(L2("1 Kästchen = 1 cm", "1 square = 1 cm"), "le-affl"),
  info: L2("Rechteck, Dreieck, Parallelogramm, Trapez und zusammengesetzte Figuren berechnen.", "Rectangles, triangles, parallelograms, trapeziums and composite shapes."),
  regeln: L2("5 Figuren auf Kästchenpapier (1 Kästchen = 1 cm). Berechne Fläche oder Umfang und tipp das Ergebnis ein. Bei zusammengesetzten Figuren sind beide gefragt.",
    "5 shapes on squared paper (1 square = 1 cm). Work out area or perimeter and type the result. Composite shapes ask for both."),
  stufen: stufen(L2("Rechteck und Quadrat, Fläche und Umfang", "Rectangle and square, area and perimeter"), L2("Dreieck, Parallelogramm, Trapez", "Triangle, parallelogram, trapezium"), L2("L- und U-Formen mit Fläche und Umfang, auch halbe cm²", "L and U shapes with area and perimeter, half cm² too")),
  erzeugen(R, opt) { const lv = (opt && opt.lvl) | 0; return [{ art: "spiel", aufgaben: [0, 1, 2, 3, 4].map((i) => figur(R, lv, lv === 0 ? i % 2 === 1 : false)) }]; }
});

// =====================================================================
// 4) Glücksrad-Wette (Stochastik, Klasse 7)
// =====================================================================
const FARBEN = [{ c: "#ED6A5E", n: L2("rot", "red") }, { c: "#62929E", n: L2("blau", "blue") }, { c: "#E3C567", n: L2("gelb", "yellow") }, { c: "#7FA36B", n: L2("grün", "green") }];
const tlx = (o) => (en() ? o.en : o.de);
function rad(sek) {   // sek: Liste von Farbindizes, gleich große Felder
  const n = sek.length, R0 = 74, cx = 90, cy = 92; let s = "";
  sek.forEach((f, i) => {
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2;
    s += '<path d="M' + cx + "," + cy + " L" + (cx + R0 * Math.cos(a0)).toFixed(2) + "," + (cy + R0 * Math.sin(a0)).toFixed(2) + " A" + R0 + "," + R0 + " 0 0 1 " + (cx + R0 * Math.cos(a1)).toFixed(2) + "," + (cy + R0 * Math.sin(a1)).toFixed(2) + ' Z" fill="' + FARBEN[f].c + '"/>';
  });
  return '<svg class="le-rad" viewBox="0 0 180 180" width="180">' + s + '<circle cx="' + cx + '" cy="' + cy + '" r="' + R0 + '" fill="none" stroke="#1B1C1F" stroke-width="2"/><circle cx="' + cx + '" cy="' + cy + '" r="6" fill="#1B1C1F"/><path d="M' + cx + ",14 l-8,-11 h16 z\" fill=\"#ECEAE4\"/></svg>";
}
function urne(cnt) {   // cnt: Anzahl je Farbe
  const balls = []; cnt.forEach((k, f) => { for (let i = 0; i < k; i++) balls.push(f); });
  const b = balls.map((f, i) => { const col = i % 6, row = Math.floor(i / 6); return '<circle cx="' + (40 + col * 20 + (row % 2) * 10) + '" cy="' + (150 - row * 19) + '" r="8.5" fill="' + FARBEN[f].c + '"/>'; }).join("");
  return '<svg class="le-rad" viewBox="0 0 180 180" width="180"><path d="M28,40 v118 q0,10 10,10 h104 q10,0 10,-10 v-118" fill="none" stroke="#C6C5B9" stroke-width="3"/>' + b + "</svg>";
}
function wuerfel(z) { const D = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] }; return '<svg viewBox="0 0 60 60" width="44"><rect x="3" y="3" width="54" height="54" rx="0" fill="#ECEAE4"/>' + D[z].map((p) => '<circle cx="' + (15 + p[0] * 15) + '" cy="' + (15 + p[1] * 15) + '" r="5" fill="#1B1C1F"/>').join("") + "</svg>"; }
const W6 = '<div class="le-wrow">' + [1, 2, 3, 4, 5, 6].map(wuerfel).join("") + "</div>";
const BR = (z, n, lab0) => ({ art: "bruch", lab: lab0 || "P =", antwort: z / n, zeige: kuerze(z, n), ph: L2("z. B. 3/8", "e.g. 3/8") });
function zufall(R, lvl) {
  const typ = lvl === 0 ? pick(R, ["rad", "rad", "urne"]) : lvl === 1 ? pick(R, ["radnicht", "radoder", "urnenicht", "wuerfel", "karten"]) : pick(R, ["vergleich", "vergleich", "zwei", "zwei", "urnezwei"]);
  if (typ === "rad" || typ === "radnicht" || typ === "radoder") {
    const n = pick(R, [4, 5, 6, 8, 10, 12]), k = Math.min(4, ri(R, 2, 4)), sek = []; for (let i = 0; i < n; i++) sek.push(i < k ? i : ri(R, 0, k - 1)); const s2 = shuffle(sek, R);
    const cnt = [0, 1, 2, 3].map((f) => s2.filter((x) => x === f).length), f = pick(R, [0, 1, 2, 3].filter((x) => cnt[x] > 0)), fn = tlx(FARBEN[f].n);
    if (typ === "rad") return { text: L2("Das Glücksrad wird einmal gedreht. Wie wahrscheinlich ist " + fn + "?", "The wheel is spun once. How likely is " + fn + "?"), bild: rad(s2), felder: [BR(cnt[f], n)], erkl: L2("günstige Felder : alle Felder = " + cnt[f] + " : " + n + " = " + kuerze(cnt[f], n), "favourable : all sectors = " + cnt[f] + " : " + n + " = " + kuerze(cnt[f], n)) };
    if (typ === "radnicht") return { text: L2("Das Glücksrad wird einmal gedreht. Wie wahrscheinlich ist es, dass NICHT " + fn + " kommt?", "The wheel is spun once. How likely is it NOT to land on " + fn + "?"), bild: rad(s2), felder: [BR(n - cnt[f], n)], erkl: L2("Gegenereignis: 1 − " + kuerze(cnt[f], n) + " = " + kuerze(n - cnt[f], n), "Complement: 1 − " + kuerze(cnt[f], n) + " = " + kuerze(n - cnt[f], n)) };
    const g = pick(R, [0, 1, 2, 3].filter((x) => cnt[x] > 0 && x !== f)), gn = tlx(FARBEN[g].n);
    return { text: L2("Wie wahrscheinlich ist " + fn + " oder " + gn + "?", "How likely is " + fn + " or " + gn + "?"), bild: rad(s2), felder: [BR(cnt[f] + cnt[g], n)], erkl: L2("(" + cnt[f] + " + " + cnt[g] + ") : " + n + " = " + kuerze(cnt[f] + cnt[g], n), "(" + cnt[f] + " + " + cnt[g] + ") ÷ " + n + " = " + kuerze(cnt[f] + cnt[g], n)) };
  }
  if (typ === "urne" || typ === "urnenicht") {
    const cnt = [ri(R, 1, 6), ri(R, 1, 6), lvl ? ri(R, 0, 4) : 0, 0], n = cnt.reduce((s, x) => s + x, 0), f = ri(R, 0, 1), fn = tlx(FARBEN[f].n);
    if (typ === "urne") return { text: L2("Du ziehst blind eine Kugel. Wie wahrscheinlich ist sie " + fn + "?", "You draw one ball without looking. How likely is it " + fn + "?"), bild: urne(cnt), felder: [BR(cnt[f], n)], erkl: L2(cnt[f] + " " + fn + "e von " + n + " Kugeln: " + kuerze(cnt[f], n), cnt[f] + " " + fn + " out of " + n + " balls: " + kuerze(cnt[f], n)) };
    return { text: L2("Du ziehst blind eine Kugel. Wie wahrscheinlich ist sie NICHT " + fn + "?", "You draw one ball. How likely is it NOT " + fn + "?"), bild: urne(cnt), felder: [BR(n - cnt[f], n)], erkl: L2((n - cnt[f]) + " von " + n + " Kugeln sind nicht " + fn + ": " + kuerze(n - cnt[f], n), (n - cnt[f]) + " of " + n + " balls are not " + fn + ": " + kuerze(n - cnt[f], n)) };
  }
  if (typ === "wuerfel") {
    const E = pick(R, [[L2("eine gerade Zahl", "an even number"), [2, 4, 6]], [L2("eine Zahl größer als 4", "a number greater than 4"), [5, 6]], [L2("eine Primzahl", "a prime number"), [2, 3, 5]], [L2("höchstens eine 2", "at most 2"), [1, 2]], [L2("eine Zahl kleiner als 5", "a number less than 5"), [1, 2, 3, 4]], [L2("eine 6", "a 6"), [6]]]);
    return { text: L2("Du würfelst einmal. Wie wahrscheinlich ist " + E[0].de + "?", "You roll a dice once. How likely is " + E[0].en + "?"), bild: W6, felder: [BR(E[1].length, 6)], erkl: L2("Günstig: " + E[1].join(", ") + ", also " + E[1].length + " von 6 = " + kuerze(E[1].length, 6), "Favourable: " + E[1].join(", ") + ", so " + E[1].length + " of 6 = " + kuerze(E[1].length, 6)) };
  }
  if (typ === "karten") {
    const N = pick(R, [10, 12, 20]), d = pick(R, [3, 4, 5]), k = Math.floor(N / d);
    return { text: L2("Karten mit den Zahlen 1 bis " + N + " werden gemischt, du ziehst eine. Wie wahrscheinlich ist die Zahl durch " + d + " teilbar?", "Cards numbered 1 to " + N + " are shuffled and you draw one. How likely is the number divisible by " + d + "?"),
      bild: '<div class="le-karten">' + Array.from({ length: N }, (_, i) => "<span>" + (i + 1) + "</span>").join("") + "</div>", felder: [BR(k, N)], erkl: L2("Durch " + d + " teilbar: " + Array.from({ length: k }, (_, i) => d * (i + 1)).join(", ") + ", also " + k + " von " + N + " = " + kuerze(k, N), "Divisible by " + d + ": " + Array.from({ length: k }, (_, i) => d * (i + 1)).join(", ") + ", so " + k + " of " + N + " = " + kuerze(k, N)) };
  }
  if (typ === "vergleich") {
    for (let v = 0; v < 50; v++) {
      const n1 = pick(R, [4, 6, 8, 10, 12]), k1 = ri(R, 1, n1 - 1), r = ri(R, 1, 7), b = ri(R, 1, 7), n2 = r + b;
      const sek = shuffle(Array.from({ length: n1 }, (_, i) => (i < k1 ? 0 : 1 + (i % 3))), R), p1 = k1 / n1, p2 = r / n2;
      if (Math.abs(p1 - p2) > 0.17 || (v < 40 && p1 !== p2 && R() < 0.15)) continue;
      const ans = Math.abs(p1 - p2) < 1e-9 ? 2 : p1 > p2 ? 0 : 1;
      return { text: L2("Wo ist Rot wahrscheinlicher: einmal am Glücksrad A drehen oder eine Kugel aus Urne B ziehen?", "Where is red more likely: spinning wheel A once or drawing one ball from urn B?"),
        bild: '<div class="le-two"><div><b>A</b>' + rad(sek) + "</div><div><b>B</b>" + urne([r, b, 0, 0]) + "</div></div>",
        felder: [{ art: "wahl", lab: "", optionen: [L2("Glücksrad A", "Wheel A"), L2("Urne B", "Urn B"), L2("gleich wahrscheinlich", "equally likely")], antwort: ans }],
        erkl: L2("A: " + kuerze(k1, n1) + " ≈ " + zf(p1 * 100, 0) + " %, B: " + kuerze(r, n2) + " ≈ " + zf(p2 * 100, 0) + " %. Brüche vergleicht man am besten als Prozent oder mit gleichem Nenner.", "A: " + kuerze(k1, n1) + " ≈ " + zf(p1 * 100, 0) + " %, B: " + kuerze(r, n2) + " ≈ " + zf(p2 * 100, 0) + " %. Compare fractions as percentages or with a common denominator.") };
    }
  }
  if (typ === "urnezwei") {   // zweimal ziehen mit Zurücklegen
    const r = ri(R, 1, 4), b = ri(R, 1, 4), n = r + b;
    return { text: L2("Du ziehst eine Kugel, legst sie zurück und ziehst noch einmal. Wie wahrscheinlich ist zweimal Rot?", "You draw a ball, put it back and draw again. How likely is red twice?"), bild: urne([r, b, 0, 0]), felder: [BR(r * r, n * n)],
      erkl: L2("Pfadregel: " + r + "/" + n + " · " + r + "/" + n + " = " + kuerze(r * r, n * n), "Multiply along the path: " + r + "/" + n + " · " + r + "/" + n + " = " + kuerze(r * r, n * n)) };
  }
  const Z = pick(R, [
    [L2("Zwei Münzen werden geworfen. Wie wahrscheinlich ist zweimal Kopf?", "Two coins are tossed. How likely is two heads?"), 1, 4, L2("Mögliche Ergebnisse: KK, KZ, ZK, ZZ. Nur eins passt: 1/4.", "Outcomes: HH, HT, TH, TT. Only one fits: 1/4.")],
    [L2("Zwei Münzen werden geworfen. Wie wahrscheinlich ist einmal Kopf und einmal Zahl?", "Two coins are tossed. How likely is one head and one tail?"), 2, 4, L2("KZ und ZK passen, also 2 von 4 = 1/2.", "HT and TH fit, so 2 of 4 = 1/2.")],
    [L2("Du würfelst zweimal. Wie wahrscheinlich ist ein Sechser-Pasch (6 und 6)?", "You roll a dice twice. How likely is a double six?"), 1, 36, L2("1/6 · 1/6 = 1/36", "1/6 · 1/6 = 1/36")],
    [L2("Du würfelst zweimal. Wie wahrscheinlich ist die Augensumme 7?", "You roll a dice twice. How likely is a total of 7?"), 6, 36, L2("Passend: 1+6, 2+5, 3+4, 4+3, 5+2, 6+1, also 6 von 36 = 1/6.", "Fitting: 1+6, 2+5, 3+4, 4+3, 5+2, 6+1, so 6 of 36 = 1/6.")],
    [L2("Du würfelst zweimal. Wie wahrscheinlich ist ein Pasch (zwei gleiche Zahlen)?", "You roll twice. How likely are two equal numbers?"), 6, 36, L2("6 Pasche (1-1 bis 6-6) von 36 Möglichkeiten = 1/6.", "6 doubles (1-1 to 6-6) out of 36 = 1/6.")],
    [L2("Drei Münzen werden geworfen. Wie wahrscheinlich ist dreimal Zahl?", "Three coins are tossed. How likely is three tails?"), 1, 8, L2("1/2 · 1/2 · 1/2 = 1/8", "1/2 · 1/2 · 1/2 = 1/8")]
  ]);
  return { text: Z[0], bild: Z[2] === 36 ? W6 : "", felder: [BR(Z[1], Z[2])], erkl: Z[3] };
}
export const GLUECKSRAD = minispiel({
  id: "gluecksrad-wette", name: L2("Glücksrad-Wette", "Spin & bet"), klasse: 7, stufe: null, spiel: aufgabenSpiel(L2("Wahrscheinlichkeit", "Probability"), "le-afst"),
  info: L2("Glücksräder, Urnen und Würfel: Wahrscheinlichkeiten als Bruch angeben und vergleichen.", "Wheels, urns and dice: give and compare probabilities as fractions."),
  regeln: L2("5 Zufallsversuche. Gib die Wahrscheinlichkeit als Bruch an (z. B. 3/8). Kürzen musst du nicht, auch 0,375 oder 37,5 % zählt. Auf Schwer vergleichst du auch zwei Versuche und rechnest mit zwei Stufen.",
    "5 random experiments. Give the probability as a fraction (e.g. 3/8). No need to simplify, 0.375 or 37.5 % also count. On hard you also compare two experiments and work with two stages."),
  stufen: stufen(L2("Ein Glücksrad oder eine Urne, eine Farbe", "One wheel or urn, one colour"), L2("„nicht“, „oder“, Würfel und Zahlenkarten", "“not”, “or”, dice and number cards"), L2("Vergleichen, zweimal ziehen, Münzen und zwei Würfel", "Compare, draw twice, coins and two dice")),
  erzeugen(R, opt) { const lv = (opt && opt.lvl) | 0; return [{ art: "spiel", aufgaben: [0, 1, 2, 3, 4].map(() => zufall(R, lv)) }]; }
});
