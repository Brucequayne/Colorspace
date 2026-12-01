// ===== faecher/formeln.js · Mathe „Formeln“ (seit v0.28) =====
// Multiple Choice: Wie lautet die Formel für …? 3 Formeln, eine stimmt. 5 Fragen, je 2 Punkte.
// Jede Formel hat eine Klassenstufe. Leicht = Klasse 5–7, Mittel = Klasse 7–8, Schwer = Klasse 9–10 (Klasse 7 kommt absichtlich in Leicht und Mittel vor).
// Eintrag: [Klasse, Frage de, Frage en, [richtig, falsch, falsch], Erklärung de, Erklärung en]. Eine Formel ist ein Text oder [de, en].
import { L2 } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel, mcSpiel } from "le/faecher/spiele.js";

const F = [
  // ----- Klasse 5–6 -----
  [5, "Fläche eines Rechtecks", "Area of a rectangle", ["A = a · b", "A = 2 · a + 2 · b", "A = a + b"], "Länge mal Breite: so viele Einheitsquadrate passen hinein.", "Length times width: that many unit squares fit inside."],
  [5, "Umfang eines Rechtecks", "Perimeter of a rectangle", ["u = 2 · a + 2 · b", "u = a · b", "u = a + b"], "Einmal ringsherum: zwei lange und zwei kurze Seiten.", "Once all the way round: two long and two short sides."],
  [5, "Fläche eines Quadrats", "Area of a square", ["A = a²", "A = 4 · a", "A = 2 · a"], "Alle Seiten sind gleich lang, also a · a = a².", "All sides are equal, so a · a = a²."],
  [5, "Umfang eines Quadrats", "Perimeter of a square", ["u = 4 · a", "u = a²", "u = 2 · a"], "Vier gleich lange Seiten.", "Four sides of equal length."],
  [6, "Fläche eines Dreiecks", "Area of a triangle", ["A = ½ · g · h", "A = g · h", "A = ½ · (g + h)"], "Ein Dreieck ist ein halbes Parallelogramm mit derselben Grundseite und Höhe.", "A triangle is half a parallelogram with the same base and height."],
  [6, "Volumen eines Quaders", "Volume of a cuboid", ["V = a · b · c", "V = 2 · (a · b + a · c + b · c)", "V = a + b + c"], "Länge mal Breite mal Höhe: so viele Einheitswürfel passen hinein.", "Length times width times height: that many unit cubes fit inside."],
  [6, "Oberfläche eines Quaders", "Surface area of a cuboid", ["O = 2 · (a · b + a · c + b · c)", "O = a · b · c", "O = a · b + a · c + b · c"], "Sechs Flächen, je zwei sind gleich groß.", "Six faces, each pair is the same size."],
  [6, "Volumen eines Würfels", "Volume of a cube", ["V = a³", "V = 6 · a²", "V = 3 · a"], "Alle Kanten sind gleich lang: a · a · a.", "All edges are equal: a · a · a."],
  [6, "Oberfläche eines Würfels", "Surface area of a cube", ["O = 6 · a²", "O = a³", "O = 4 · a²"], "Sechs gleiche Quadrate mit der Fläche a².", "Six equal squares with area a²."],
  [6, "Fläche eines Parallelogramms", "Area of a parallelogram", ["A = g · h", "A = ½ · g · h", "A = 2 · g + 2 · h"], "Ein Dreieck abschneiden und auf der anderen Seite anlegen ergibt ein Rechteck g · h.", "Cut off a triangle and move it to the other side: you get a rectangle g · h."],
  [6, "Mittelwert (Durchschnitt)", "Mean (average)", [["Summe aller Werte : Anzahl der Werte", "sum of all values ÷ number of values"], ["(größter + kleinster Wert) : 2", "(largest + smallest value) ÷ 2"], ["Summe aller Werte · Anzahl der Werte", "sum of all values × number of values"]], "Alles zusammenzählen und gerecht auf alle Werte verteilen.", "Add everything up and share it out evenly between all values."],
  // ----- Klasse 7 (Leicht und Mittel) -----
  [7, "Prozentwert", "Percentage amount", ["W = G · p / 100", "W = G / p · 100", "W = p / G · 100"], "p % vom Grundwert: G durch 100 teilen (1 %) und mal p nehmen.", "p % of the base: divide G by 100 (1 %) and multiply by p."],
  [7, "Grundwert", "Base value", ["G = W · 100 / p", "G = W · p / 100", "G = p · 100 / W"], "Die Prozentwert-Formel nach G umgestellt.", "The percentage formula rearranged for G."],
  [7, "Prozentsatz", "Percentage rate", ["p = W / G · 100", "p = G / W · 100", "p = W · G / 100"], "Welcher Anteil ist W von G? W durch G, dann mal 100.", "What share of G is W? W divided by G, then times 100."],
  [7, "Winkelsumme im Dreieck", "Angle sum in a triangle", ["α + β + γ = 180°", "α + β + γ = 360°", "α + β + γ = 90°"], "Die drei Winkel ergeben zusammen einen gestreckten Winkel.", "The three angles together make a straight angle."],
  [7, "Jahreszinsen", "Annual interest", ["Z = K · p / 100", "Z = K / p · 100", "Z = K · p"], "Zinsen sind der Prozentwert vom Kapital K beim Zinssatz p %.", "Interest is the percentage amount of the capital K at rate p %."],
  [7, "Geschwindigkeit", "Speed", ["v = s / t", "v = s · t", "v = t / s"], "Weg geteilt durch Zeit, z. B. Kilometer pro Stunde.", "Distance divided by time, e.g. kilometres per hour."],
  // ----- Klasse 8 -----
  [8, "Winkelsumme im Viereck", "Angle sum in a quadrilateral", ["α + β + γ + δ = 360°", "α + β + γ + δ = 180°", "α + β + γ + δ = 540°"], "Eine Diagonale teilt das Viereck in zwei Dreiecke: 2 · 180°.", "A diagonal splits it into two triangles: 2 · 180°."],
  [8, "Fläche eines Trapezes", "Area of a trapezium", ["A = ½ · (a + c) · h", "A = (a + c) · h", "A = ½ · a · c · h"], "Mittellinie (a + c) / 2 mal Höhe.", "Midline (a + c) / 2 times height."],
  [8, "Fläche eines Drachens oder einer Raute", "Area of a kite or rhombus", ["A = ½ · e · f", "A = e · f", "A = ½ · (e + f)"], "Halbes Rechteck aus den beiden Diagonalen e und f.", "Half the rectangle made by the two diagonals e and f."],
  [8, "Umfang eines Kreises", "Circumference of a circle", ["u = 2 · π · r", "u = π · r²", "u = π · r"], "u = π · d, und der Durchmesser ist d = 2 · r.", "u = π · d, and the diameter is d = 2 · r."],
  [8, "Fläche eines Kreises", "Area of a circle", ["A = π · r²", "A = 2 · π · r", "A = π · d²"], "Pi mal Radius im Quadrat.", "Pi times radius squared."],
  [8, "Volumen eines Prismas", "Volume of a prism", ["V = G · h", "V = ½ · G · h", "V = G + h"], "Grundfläche mal Höhe, genau wie beim Quader.", "Base area times height, just like a cuboid."],
  [8, "Lineare Funktion", "Linear function", ["y = m · x + b", "y = m · x² + b", "y = x / m + b"], "m ist die Steigung, b der y-Achsenabschnitt.", "m is the gradient, b the y-intercept."],
  [8, "Steigung einer Geraden durch zwei Punkte", "Gradient of a line through two points", ["m = (y₂ − y₁) / (x₂ − x₁)", "m = (x₂ − x₁) / (y₂ − y₁)", "m = (y₂ + y₁) / (x₂ + x₁)"], "Höhenunterschied geteilt durch Seitenunterschied.", "Rise divided by run."],
  [8, "1. binomische Formel", "1st binomial formula", ["(a + b)² = a² + 2ab + b²", "(a + b)² = a² + b²", "(a + b)² = a² + ab + b²"], "Ausmultiplizieren: a² + ab + ba + b².", "Multiply out: a² + ab + ba + b²."],
  [8, "2. binomische Formel", "2nd binomial formula", ["(a − b)² = a² − 2ab + b²", "(a − b)² = a² − b²", "(a − b)² = a² + 2ab − b²"], "(−b)² ist positiv, nur das Mischglied ist negativ.", "(−b)² is positive, only the middle term is negative."],
  [8, "3. binomische Formel", "3rd binomial formula", ["(a + b) · (a − b) = a² − b²", "(a + b) · (a − b) = a² + b²", "(a + b) · (a − b) = a² − 2ab − b²"], "Die Mischglieder +ab und −ab heben sich auf.", "The middle terms +ab and −ab cancel out."],
  // ----- Klasse 9–10 -----
  [9, "Satz des Pythagoras (c ist die Hypotenuse)", "Pythagorean theorem (c is the hypotenuse)", ["a² + b² = c²", "a + b = c", "a² − b² = c²"], "Im rechtwinkligen Dreieck: Die Quadrate über den Katheten sind zusammen so groß wie das über der Hypotenuse.", "In a right triangle the squares on the two legs add up to the square on the hypotenuse."],
  [9, "Volumen eines Zylinders", "Volume of a cylinder", ["V = π · r² · h", "V = 2 · π · r · h", "V = ⅓ · π · r² · h"], "Prisma mit Kreis als Grundfläche: G · h = π r² · h.", "A prism with a circular base: G · h = π r² · h."],
  [9, "Mantelfläche eines Zylinders", "Curved surface of a cylinder", ["M = 2 · π · r · h", "M = π · r² · h", "M = π · r · h"], "Abgerollt ist der Mantel ein Rechteck: Kreisumfang mal Höhe.", "Unrolled, it is a rectangle: circumference times height."],
  [9, "Volumen einer Pyramide", "Volume of a pyramid", ["V = ⅓ · G · h", "V = G · h", "V = ½ · G · h"], "Eine Pyramide hat ein Drittel des Volumens eines Prismas mit gleicher Grundfläche und Höhe.", "A pyramid holds a third of a prism with the same base and height."],
  [9, "Volumen eines Kegels", "Volume of a cone", ["V = ⅓ · π · r² · h", "V = π · r² · h", "V = ½ · π · r² · h"], "Wie die Pyramide: ein Drittel vom Zylinder.", "Like the pyramid: a third of the cylinder."],
  [10, "Volumen einer Kugel", "Volume of a sphere", ["V = ⁴⁄₃ · π · r³", "V = 4 · π · r²", "V = ⅔ · π · r³"], "Volumen wächst mit r³, die Oberfläche mit r².", "Volume grows with r³, surface area with r²."],
  [10, "Oberfläche einer Kugel", "Surface area of a sphere", ["O = 4 · π · r²", "O = ⁴⁄₃ · π · r³", "O = 2 · π · r²"], "Genau vier Kreisflächen mit demselben Radius.", "Exactly four circles with the same radius."],
  [9, "p-q-Formel für x² + px + q = 0", "p-q formula for x² + px + q = 0", ["x₁,₂ = −p/2 ± √((p/2)² − q)", "x₁,₂ = p/2 ± √((p/2)² + q)", "x₁,₂ = −p/2 ± √(p² − q)"], "Quadratische Ergänzung, dann Wurzel ziehen.", "Complete the square, then take the root."],
  [9, "Lösungsformel für ax² + bx + c = 0", "Quadratic formula for ax² + bx + c = 0", ["x₁,₂ = (−b ± √(b² − 4ac)) / (2a)", "x₁,₂ = (b ± √(b² − 4ac)) / (2a)", "x₁,₂ = (−b ± √(b² + 4ac)) / (2a)"], "Die Diskriminante b² − 4ac entscheidet, wie viele Lösungen es gibt.", "The discriminant b² − 4ac decides how many solutions there are."],
  [9, "Scheitelpunktform mit Scheitel S(d | e)", "Vertex form with vertex S(d | e)", ["y = a · (x − d)² + e", "y = a · (x + d)² + e", "y = a · x² + d · x + e"], "Bei x = d wird die Klammer null, dann ist y = e.", "At x = d the bracket is zero, so y = e."],
  [10, "Sinus im rechtwinkligen Dreieck", "Sine in a right triangle", [["sin α = Gegenkathete / Hypotenuse", "sin α = opposite / hypotenuse"], ["sin α = Ankathete / Hypotenuse", "sin α = adjacent / hypotenuse"], ["sin α = Gegenkathete / Ankathete", "sin α = opposite / adjacent"]], "Merkhilfe: GAGA HühnerHof AG – sin = G/H, cos = A/H, tan = G/A.", "Memory aid SOH CAH TOA: sin = O/H, cos = A/H, tan = O/A."],
  [10, "Kosinus im rechtwinkligen Dreieck", "Cosine in a right triangle", [["cos α = Ankathete / Hypotenuse", "cos α = adjacent / hypotenuse"], ["cos α = Gegenkathete / Hypotenuse", "cos α = opposite / hypotenuse"], ["cos α = Ankathete / Gegenkathete", "cos α = adjacent / opposite"]], "Kosinus: Ankathete durch Hypotenuse.", "Cosine: adjacent over hypotenuse."],
  [10, "Tangens im rechtwinkligen Dreieck", "Tangent in a right triangle", [["tan α = Gegenkathete / Ankathete", "tan α = opposite / adjacent"], ["tan α = Ankathete / Gegenkathete", "tan α = adjacent / opposite"], ["tan α = Gegenkathete / Hypotenuse", "tan α = opposite / hypotenuse"]], "Tangens: Gegenkathete durch Ankathete (auch sin α / cos α).", "Tangent: opposite over adjacent (also sin α / cos α)."],
  [10, "Exponentielles Wachstum (p % pro Schritt)", "Exponential growth (p % per step)", ["K(n) = K₀ · (1 + p/100)ⁿ", "K(n) = K₀ · (1 + n · p/100)", "K(n) = K₀ + (p/100)ⁿ"], "Jeder Schritt multipliziert mit dem Wachstumsfaktor 1 + p/100.", "Each step multiplies by the growth factor 1 + p/100."],
  [9, "Potenzgesetz für aᵐ · aⁿ", "Power law for aᵐ · aⁿ", ["aᵐ · aⁿ = aᵐ⁺ⁿ", "aᵐ · aⁿ = aᵐ·ⁿ", "aᵐ · aⁿ = (2a)ᵐ⁺ⁿ"], "Gleiche Basis: die Hochzahlen addieren.", "Same base: add the exponents."]
];
const BEREICH = [[5, 7], [7, 8], [9, 10]];
const txt = (o) => (Array.isArray(o) ? L2(o[0], o[1]) : L2(o, o));

export const FORMELN = minispiel({
  id: "formeln", name: L2("Formeln", "Formulas"), klasse: 5,
  spiel: mcSpiel(L2("Wie lautet die Formel?", "What is the formula?"), "le-fo"),
  info: L2("5 Fragen: Welche der drei Formeln stimmt?", "5 questions: which of the three formulas is right?"),
  regeln: L2("Gefragt ist eine Formel aus dem Matheunterricht. Wähle eine von 3 Formeln (Tasten 1–3), danach kommt eine kurze Erklärung. Jede richtige Antwort bringt 2 Punkte.",
    "You are asked for a formula from maths lessons. Choose one of 3 formulas (keys 1–3), then you get a short explanation. Each correct answer is worth 2 points."),
  stufen: stufen(L2("Formeln aus Klasse 5–7: Rechteck, Dreieck, Quader, Prozente", "Formulas from years 5–7: rectangle, triangle, cuboid, percentages"), L2("Formeln aus Klasse 7–8: Prozente, Kreis, Trapez, Geraden, binomische Formeln", "Formulas from years 7–8: percentages, circle, trapezium, lines, binomial formulas"), L2("Formeln aus Klasse 9–10: Pythagoras, Körper, quadratische Gleichungen, Trigonometrie", "Formulas from years 9–10: Pythagoras, solids, quadratic equations, trigonometry")),
  erzeugen(R, opt) {
    const lv = (opt && opt.lvl) | 0, b = BEREICH[lv] || BEREICH[0], k = shuffle(F.filter((x) => x[0] >= b[0] && x[0] <= b[1]), R).slice(0, 5);
    return [{ art: "spiel", fragen: k.map((x) => { const ord = shuffle([0, 1, 2], R); return { text: L2(x[1], x[2]), sub: L2("Klasse " + x[0], "Year " + x[0]), optionen: ord.map((j) => txt(x[3][j])), richtig: ord.indexOf(0), erkl: L2(x[4], x[5]) }; }) }];
  }
});
