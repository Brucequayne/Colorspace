// ===== editors/tree.js · Tree Creator (seit v0.1, organisches Wachstum seit v0.11) =====
// Baum aus Stamm (optional gegabelt), Ästen (bis 3 Ebenen) und Blättern. Gleicher Startwert (Seed) = gleicher Baum.
// Seit v0.11: Jeder Ast hat seinen eigenen Zufall (aus Seed + Weg im Baum). Dadurch bleibt der Rest des Baums gleich,
// wenn man z. B. Blätter, Lücken oder die Zahl der Äste ändert. Das Ast-Gerüst wird immer fein (alle 15 cm) berechnet
// und erst fürs Netz je nach Detailgrad ausgedünnt: Low, Mid und High Poly zeigen denselben Baum.
import { L2, registerEditor, rng, hex2lin, clamp } from "ac/core.js";
import { MeshBuilder, V, icosa } from "ac/mesh.js";

const G = {
  gen: { id: "gen", l: L2("Allgemein", "General") },
  trunk: { id: "trunk", l: L2("Stamm", "Trunk") },
  br: { id: "br", l: L2("Äste", "Branches") },
  grow: { id: "grow", l: L2("Wuchs & Unregelmäßigkeit", "Growth & irregularity") },
  anch: { id: "anch", l: L2("Ankerpunkte am Stamm", "Trunk anchor points") },
  mag: { id: "mag", l: L2("Magnet (Ast-Ausrichtung)", "Magnet (branch direction)") },
  leaf: { id: "leaf", l: L2("Blätter", "Leaves") },
  leaf2: { id: "leaf2", l: L2("Blätter: Look & Ausrichtung", "Leaves: look & orientation"), closed: true }
};
const R = (k, g, de, en, min, max, step, def, u) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "" });

const LEAF_OPTS = [{ v: "auto", l: L2("Automatisch (nach Detailgrad)", "Automatic (by detail level)") }, { v: "blob", l: L2("Klumpen", "Clumps") }, { v: "raute", l: L2("Raute", "Diamond") }, { v: "blatt", l: L2("Blatt (gewölbt)", "Leaf (curved)") }, { v: "nadel", l: L2("Nadeln", "Needles") },
  { v: "oval", l: L2("Oval (Buche, Linde)", "Oval (beech, lime)") }, { v: "lanzett", l: L2("Lang & schmal (Weide)", "Long & narrow (willow)") }, { v: "herz", l: L2("Herzförmig", "Heart-shaped") }, { v: "ahorn", l: L2("Ahorn (gelappt)", "Maple (lobed)") },
  { v: "faecher", l: L2("Fächer (Ginkgo)", "Fan (ginkgo)") }, { v: "fieder", l: L2("Gefiedert (Farn, Esche)", "Pinnate (fern, ash)") }, { v: "buschel", l: L2("Nadelbüschel (Kiefer)", "Needle tuft (pine)") }, { v: "bluete", l: L2("Blüte", "Blossom") }];
let lastTrunk = null;   /* Stammpunkte des letzten Baus: damit neue Ankerpunkte gleich auf dem Stamm landen */
function addAnchor(p) {
  const pts = lastTrunk; if (!pts || pts.length < 3) return [0, 1, 0];
  const n = (p.anchors || []).length, t = (n + 1) / (n + 2), q = pts[Math.round(t * (pts.length - 1))];
  return q.map((v) => Math.round(v * 100) / 100);
}
const PARAMS = [
  { k: "seed", g: "gen", type: "seed", l: L2("Startwert (Seed)", "Seed"), def: 1 },
  { k: "poly", g: "gen", type: "select", l: L2("Detailgrad", "Detail level"), def: "mid",
    opts: [{ v: "low", l: L2("Low Poly", "Low poly") }, { v: "mid", l: L2("Mid Poly", "Mid poly") }, { v: "high", l: L2("High Poly", "High poly") }] },
  { k: "flat", g: "gen", type: "bool", l: L2("Facettiert (Flat Shading)", "Faceted (flat shading)"), def: true },

  R("height", "trunk", "Höhe", "Height", 1, 30, 0.1, 8, " m"),
  R("trunkR", "trunk", "Dicke unten (Radius)", "Thickness at base (radius)", 0.03, 1.5, 0.01, 0.3, " m"),
  R("taper", "trunk", "Verjüngung", "Taper", 0, 1, 0.01, 0.75),
  R("flare", "trunk", "Wurzelanlauf", "Root flare", 0, 1, 0.01, 0.35),
  R("trunkBend", "trunk", "Krümmung", "Curvature", 0, 1, 0.01, 0.25),
  R("forks", "trunk", "Gabelung in Leittriebe", "Fork into leaders", 1, 4, 1, 1),
  R("forkAt", "trunk", "Gabelung bei (Anteil der Höhe)", "Fork at (share of height)", 0.15, 0.9, 0.01, 0.45),
  R("forkAngle", "trunk", "Winkel der Leittriebe", "Angle of leaders", 5, 70, 1, 28, "°"),
  { k: "trunkColor", g: "trunk", type: "color", l: L2("Rindenfarbe", "Bark colour"), def: "#6b4a30" },
  R("barkVar", "trunk", "Farbvariation Rinde", "Bark colour variation", 0, 1, 0.01, 0.35),

  R("levels", "br", "Astebenen", "Branch levels", 0, 3, 1, 2),
  R("branches", "br", "Äste am Stamm", "Branches on trunk", 1, 40, 1, 9),
  R("branchStart", "br", "Astansatz ab (Anteil der Höhe)", "Branches start at (share of height)", 0, 0.95, 0.01, 0.38),
  R("crown", "br", "Kegelform der Krone", "Cone shape of crown", 0, 1, 0.01, 0.25),
  R("angle", "br", "Astwinkel", "Branch angle", 5, 120, 1, 52, "°"),
  R("angleVar", "br", "Winkel-Streuung", "Angle variation", 0, 60, 1, 14, "°"),
  R("spiral", "br", "Drehung je Ast", "Rotation per branch", 0, 360, 1, 137, "°"),
  R("lenRatio", "br", "Länge der Hauptäste", "Length of main branches", 0.1, 1.2, 0.01, 0.55),
  R("subLen", "br", "Länge der Unteräste", "Length of sub-branches", 0.1, 1, 0.01, 0.55),
  R("childBranches", "br", "Unteräste je Ast", "Sub-branches per branch", 1, 12, 1, 4),
  R("radRatio", "br", "Dicke der Äste", "Branch thickness", 0.1, 0.95, 0.01, 0.55),
  R("gravity", "br", "Hängen (+) / Streben (−)", "Droop (+) / reach up (−)", -1, 1, 0.01, 0.2),
  R("bend", "br", "Astkrümmung", "Branch curvature", 0, 1, 0.01, 0.35),

  R("kink", "grow", "Knicke (zackig)", "Kinks (jagged)", 0, 1, 0.01, 0.25),
  R("wobble", "grow", "Schlängeln (organisch)", "Meander (organic)", 0, 1, 0.01, 0.35),
  R("photo", "grow", "Astspitzen streben zum Licht", "Branch tips reach for light", 0, 1, 0.01, 0.15),
  R("lenVar", "grow", "Längen-Streuung", "Length variation", 0, 1, 0.01, 0.3),
  R("attachJitter", "grow", "Unregelmäßiger Astansatz", "Irregular branch placement", 0, 1, 0.01, 0.4),
  R("prune", "grow", "Lücken (fehlende Äste)", "Gaps (missing branches)", 0, 0.8, 0.01, 0.05),
  R("asym", "grow", "Schiefe / Windform", "Lean / wind shape", 0, 1, 0.01, 0),
  R("knots", "grow", "Knubbel & Verdickungen", "Knots & bulges", 0, 1, 0.01, 0.2),
  R("barkRough", "grow", "Rinde uneben", "Rough bark", 0, 1, 0.01, 0.2),

  { k: "anchors", g: "anch", type: "points", sel: "anchorSel", def: [], maxN: 12, lo: [-30, -2, -30], hi: [30, 45, 30],
    l: L2("Der Stamm läuft genau durch diese Punkte (Stamm-Gabelung ist aus, solange es Ankerpunkte gibt). Im 3D-Bild: Kugel ziehen = Boden-Ebene, Pfeile = X (rot), Y (grün), Z (blau).", "The trunk passes exactly through these points (trunk forking is off while anchors exist). In the 3D view: drag the ball = ground plane, arrows = X (red), Y (green), Z (blue)."),
    addL: L2("Ankerpunkt hinzufügen", "Add anchor point"), delL: L2("Punkt löschen", "Delete point"), emptyL: L2("Noch keine Ankerpunkte. Mit „Hinzufügen“ setzt du einen Punkt auf den Stamm und ziehst ihn dann an die gewünschte Stelle.", "No anchor points yet. “Add” puts a point on the trunk, then drag it where you want it."),
    add: (p) => addAnchor(p) },
  { k: "anchorSel", g: "anch", type: "hidden", def: 0 },
  R("magnet", "mag", "Magnet-Stärke (+ zieht an, − stößt ab)", "Magnet strength (+ attracts, − repels)", -1, 1, 0.01, 0),
  R("magX", "mag", "Magnet X", "Magnet X", -30, 30, 0.1, 0, " m"),
  R("magY", "mag", "Magnet Y (Höhe)", "Magnet Y (height)", -2, 45, 0.1, 10, " m"),
  R("magZ", "mag", "Magnet Z", "Magnet Z", -30, 30, 0.1, 0, " m"),
  R("magAim", "mag", "Sofort ausrichten (Astansatz)", "Aim immediately (branch start)", 0, 1, 0.01, 0.5),

  { k: "leafShape", g: "leaf", type: "select", l: L2("Blattform", "Leaf shape"), def: "auto", opts: LEAF_OPTS },
  R("leafCount", "leaf", "Menge je Astende", "Amount per branch end", 0, 60, 1, 14),
  R("leafSize", "leaf", "Größe", "Size", 0.03, 2.5, 0.01, 0.5, " m"),
  R("leafVar", "leaf", "Größen-Streuung", "Size variation", 0, 1, 0.01, 0.3),
  R("leafStretch", "leaf", "Streckung", "Stretch", 0.4, 4, 0.05, 1.4),
  R("leafStart", "leaf", "Beginnt am Ast ab", "Starts on branch at", 0, 0.95, 0.01, 0.3),
  { k: "leafColor", g: "leaf", type: "color", l: L2("Blattfarbe 1", "Leaf colour 1"), def: "#4f8a3a" },
  { k: "leafColor2", g: "leaf", type: "color", l: L2("Blattfarbe 2", "Leaf colour 2"), def: "#8cb546" },
  { k: "leafAll", g: "leaf", type: "select", l: L2("Blätter an …", "Leaves on …"), def: "last", opts: [{ v: "last", l: L2("letzter Astebene", "last branch level") }, { v: "outer", l: L2("den beiden äußeren Ebenen", "the two outer levels") }] },

  { k: "leafShape2", g: "leaf2", type: "select", l: L2("Zweite Blattform (Mischung)", "Second leaf shape (mix)"), def: "bluete", opts: LEAF_OPTS.filter((o) => o.v !== "auto") },
  R("leafMix", "leaf2", "Anteil der zweiten Form", "Share of second shape", 0, 1, 0.01, 0),
  R("leafCurl", "leaf2", "Wölbung (Rinne in der Mitte)", "Cupping (channel along the middle)", 0, 1, 0.01, 0),
  R("leafAim", "leaf2", "Ausrichtung entlang des Astes", "Alignment along the branch", 0, 4, 0.05, 1),
  R("leafDroop", "leaf2", "Hängen (+) / Aufrichten (−)", "Droop (+) / upright (−)", -1, 1, 0.01, 0),
  R("leafTaper", "leaf2", "Kleiner zur Astspitze", "Smaller towards branch tip", 0, 1, 0.01, 0),
  { k: "leafTip", g: "leaf2", type: "color", l: L2("Farbe der Blattspitze", "Leaf tip colour"), def: "#c8e07a" },
  R("leafGrad", "leaf2", "Farbverlauf zur Spitze", "Gradient towards tip", 0, 1, 0.01, 0),
  { k: "leafColor3", g: "leaf2", type: "color", l: L2("Herbst-/Sonderfarbe", "Autumn / special colour"), def: "#c9602b" },
  R("leafAutumn", "leaf2", "Anteil Herbst-/Sonderfarbe", "Share of autumn / special colour", 0, 1, 0.01, 0),
  R("leafBright", "leaf2", "Helligkeits-Streuung", "Brightness variation", 0, 1, 0.01, 0.24)
];

const PRESETS = [
  { id: "laub", l: L2("Laubbaum", "Broadleaf"), v: {} },
  { id: "eiche", l: L2("Knorrige Eiche", "Gnarled oak"), v: { height: 11, trunkR: 0.5, taper: 0.7, flare: 0.6, trunkBend: 0.3, forks: 3, forkAt: 0.36, forkAngle: 34, trunkColor: "#5c4a3a", barkVar: 0.45, levels: 3, branches: 10, branchStart: 0.4, crown: 0.05, angle: 58, angleVar: 24, lenRatio: 0.62, subLen: 0.58, childBranches: 4, radRatio: 0.55, gravity: 0.12, bend: 0.4, kink: 0.7, wobble: 0.55, photo: 0.25, lenVar: 0.5, attachJitter: 0.75, prune: 0.18, knots: 0.55, barkRough: 0.5, leafCount: 11, leafSize: 0.5, leafColor: "#466f2f", leafColor2: "#7c9a3c" } },
  { id: "birke", l: L2("Birke", "Birch"), v: { height: 10, trunkR: 0.17, taper: 0.8, flare: 0.1, trunkBend: 0.18, trunkColor: "#d9d5c9", barkVar: 0.5, levels: 2, branches: 11, branchStart: 0.3, crown: 0.45, angle: 38, angleVar: 14, lenRatio: 0.4, subLen: 0.5, childBranches: 4, radRatio: 0.5, gravity: 0.5, bend: 0.3, kink: 0.15, wobble: 0.35, leafCount: 9, leafSize: 0.3, leafStretch: 1.5, leafColor: "#7fae3c", leafColor2: "#b7d25a" } },
  { id: "nadel", l: L2("Nadelbaum", "Conifer"), v: { height: 14, trunkR: 0.3, taper: 0.95, flare: 0.25, trunkBend: 0.06, trunkColor: "#5a4030", levels: 1, branches: 26, branchStart: 0.12, crown: 0.92, angle: 80, angleVar: 8, lenRatio: 0.42, radRatio: 0.35, gravity: 0.35, bend: 0.2, kink: 0.08, wobble: 0.15, photo: 0.1, lenVar: 0.2, attachJitter: 0.25, knots: 0.1, leafShape: "nadel", leafCount: 24, leafSize: 0.55, leafStretch: 2.2, leafStart: 0.15, leafColor: "#2a5a35", leafColor2: "#3f7a45" } },
  { id: "wind", l: L2("Windflüchter", "Windswept"), v: { height: 6, trunkR: 0.28, taper: 0.75, flare: 0.5, trunkBend: 0.45, levels: 3, branches: 9, branchStart: 0.3, crown: 0.1, angle: 62, angleVar: 20, lenRatio: 0.7, subLen: 0.55, childBranches: 3, radRatio: 0.55, gravity: 0.05, bend: 0.3, kink: 0.55, wobble: 0.5, photo: 0.1, lenVar: 0.45, attachJitter: 0.6, prune: 0.12, asym: 0.85, knots: 0.45, barkRough: 0.45, trunkColor: "#5e5246", leafCount: 10, leafSize: 0.42, leafColor: "#4d6e3a", leafColor2: "#83994a" } },
  { id: "busch", l: L2("Busch", "Bush"), v: { height: 1.8, trunkR: 0.05, taper: 0.5, flare: 0, trunkBend: 0.3, trunkColor: "#5d4630", levels: 3, branches: 12, branchStart: 0.05, crown: 0, angle: 55, angleVar: 25, lenRatio: 0.8, subLen: 0.6, childBranches: 4, radRatio: 0.6, gravity: 0.1, bend: 0.4, leafCount: 7, leafSize: 0.28, leafColor: "#3f7d3b", leafColor2: "#79a845" } },
  { id: "kahl", l: L2("Kahler Baum", "Bare tree"), v: { height: 9, trunkR: 0.34, taper: 0.8, flare: 0.5, trunkBend: 0.35, forks: 2, forkAt: 0.5, forkAngle: 24, trunkColor: "#4d4238", barkVar: 0.4, levels: 3, branches: 8, branchStart: 0.3, crown: 0.1, angle: 45, angleVar: 25, lenRatio: 0.6, subLen: 0.6, childBranches: 4, radRatio: 0.55, gravity: -0.1, bend: 0.55, kink: 0.6, wobble: 0.5, lenVar: 0.45, attachJitter: 0.6, prune: 0.12, knots: 0.4, barkRough: 0.4, leafCount: 0 } }
];

/* Auflösung je Detailgrad: seg = Netz-Abschnitt in Metern, segMin/segMax = Grenzen je Ast */
const POLY = {
  low: { radial: 5, radialB: 4, seg: 2.6, segMin: 2, segMax: 4, kinks: false, shape: "blob", sub: 0, leafMul: 0.3, leafSegs: 2 },
  mid: { radial: 7, radialB: 5, seg: 0.9, segMin: 2, segMax: 10, kinks: true, shape: "raute", sub: 1, leafMul: 1, leafSegs: 2 },
  high: { radial: 12, radialB: 8, seg: 0.3, segMin: 3, segMax: 32, kinks: true, shape: "blatt", sub: 2, leafMul: 1.8, leafSegs: 4 }
};
const MAX_LEAVES = 60000, TWO_PI = Math.PI * 2, DEG = Math.PI / 180, STEP = 0.15;

function hsh(a, b) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h | 0; }

function build(p) {
  const poly = POLY[p.poly] || POLY.mid, bark = new MeshBuilder(), fol = new MeshBuilder();
  const cBark = hex2lin(p.trunkColor), cL1 = hex2lin(p.leafColor), cL2 = hex2lin(p.leafColor2);
  const shape = p.leafShape === "auto" ? poly.shape : p.leafShape, levels = Math.round(p.levels), forks = (p.anchors && p.anchors.length) ? 1 : Math.round(p.forks);   /* mit Ankerpunkten läuft ein einzelner Stamm durch die Punkte (Gabelung aus) */
  const root = hsh(p.seed | 0, 77), lr = rng(hsh(root, 5)), la = lr() * TWO_PI, lean = [Math.cos(la), 0, Math.sin(la)];
  let leaves = 0;
  const MAG = [p.magX, p.magY, p.magZ];
  /* Ankerpunkte: Der Stamm wird so verschoben, dass er genau durch jeden Punkt läuft. Jeder Punkt wird auf den Stamm projiziert (stetig, ohne Sprünge),
     die Verschiebung dazwischen weich überblendet, oberhalb des letzten Punktes bleibt sie erhalten. Der Fuß bleibt stehen. */
  function anchorPts(pts, A) {
    const n = pts.length, keys = [];
    A.forEach((a) => {
      let bf = 0, bd = Infinity, bp = pts[0];
      for (let i = 0; i < n - 1; i++) {
        const q = pts[i], r = pts[i + 1], dx = r[0] - q[0], dy = r[1] - q[1], dz = r[2] - q[2], l2 = dx * dx + dy * dy + dz * dz || 1;
        const t = clamp(((a[0] - q[0]) * dx + (a[1] - q[1]) * dy + (a[2] - q[2]) * dz) / l2, 0, 1), c = [q[0] + dx * t, q[1] + dy * t, q[2] + dz * t], d = (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 + (c[2] - a[2]) ** 2;
        if (d < bd) { bd = d; bf = i + t; bp = c; }
      }
      if (bf >= 0.05) keys.push({ f: bf, o: [a[0] - bp[0], a[1] - bp[1], a[2] - bp[2]] });
    });
    keys.sort((x, y) => x.f - y.f); const ks = [{ f: 0, o: [0, 0, 0] }]; keys.forEach((k) => { if (k.f - ks[ks.length - 1].f > 0.02) ks.push(k); });
    if (ks.length < 2) return;
    let k = 0;
    for (let i = 1; i < n; i++) {
      while (k < ks.length - 2 && i > ks[k + 1].f) k++;
      const a = ks[k], b = ks[k + 1]; let o;
      if (i >= b.f && k === ks.length - 2) o = b.o; else { const t = clamp((i - a.f) / (b.f - a.f), 0, 1), w = t * t * (3 - 2 * t); o = [a.o[0] + (b.o[0] - a.o[0]) * w, a.o[1] + (b.o[1] - a.o[1]) * w, a.o[2] + (b.o[2] - a.o[2]) * w]; }
      pts[i] = [pts[i][0] + o[0], pts[i][1] + o[1], pts[i][2] + o[2]];
    }
  }

  /* bs = eigener Zufallswert des Astes; zone = Höhenbereich eines Stammstücks (z0..z1 von 0..1), fork = Leittrieb nach einer Gabelung */
  function grow(o, d, len, r0, level, bs, zone) {
    zone = zone || { z0: 0, z1: 1 };
    const rnd = rng(bs), trunk = level === 0, forkBase = trunk && !zone.fork && forks > 1;
    const L = forkBase ? len * p.forkAt : len, z1 = forkBase ? p.forkAt : zone.z1;
    const nF = clamp(Math.ceil(L / STEP), 6, 80);
    const u0 = V.perp(d), w0 = V.cross(d, u0), ph = rnd() * TWO_PI;
    const axis = V.add(V.mul(u0, Math.cos(ph)), V.mul(w0, Math.sin(ph)));
    const bendTot = (trunk ? p.trunkBend : p.bend) * (0.35 + 0.65 * rnd()) * 1.1;
    const grav = trunk ? 0 : p.gravity, tip = trunk ? 1 - p.taper : 0, ws = trunk ? 0.5 : 1;
    const kn = []; for (let i = 0; i <= Math.ceil(nF / 5) + 1; i++) kn.push(rnd.sign());
    const pts = [o.slice()], rad = [], kinks = [];
    let cur = d.slice(), pos = o.slice(), wv = [0, 0, 0];
    for (let i = 0; i <= nF; i++) {
      const tt = i / nF, gt = trunk ? zone.z0 + tt * (z1 - zone.z0) : tt;
      let r = trunk ? (zone.fork ? r0 * (1 - (1 - tip) * tt) : r0 * (1 - (1 - tip) * gt)) : r0 * (1 - tt);
      if (trunk && !zone.fork) r *= 1 + p.flare * 1.6 * Math.exp(-gt * 9);
      const kf = i / 5, ki = Math.floor(kf), ks = kf - ki, kv = kn[ki] + (kn[ki + 1] - kn[ki]) * (ks * ks * (3 - 2 * ks));
      r *= 1 + p.knots * 0.32 * kv * Math.min(1, (1 - tt) * 4);
      rad.push(Math.max(r, 0.004));
      if (i === nF) break;
      /* Zufall immer ziehen, damit ein Regler auf 0 den restlichen Baum nicht verändert */
      const rv = V.norm([rnd.sign(), rnd.sign(), rnd.sign()]), kr = rnd(), kp = rnd() * TWO_PI, ka = rnd();
      cur = V.rot(cur, axis, bendTot / nF);
      wv = V.add(V.mul(wv, 0.82), V.mul(rv, 0.18));
      const wx = V.cross(cur, wv), wl = V.len(wx);
      if (wl > 1e-6 && p.wobble > 0) cur = V.rot(cur, V.mul(wx, 1 / wl), p.wobble * 0.32 * wl * ws);
      const spacing = 2.6 - 2.0 * p.kink;
      if (p.kink > 0 && i > 0 && kr < STEP / spacing) {
        const ku = V.perp(cur), kw = V.cross(cur, ku), kax = V.add(V.mul(ku, Math.cos(kp)), V.mul(kw, Math.sin(kp)));
        cur = V.rot(cur, kax, p.kink * (0.25 + 0.75 * ka) * 0.8 * ws); kinks.push(i);
      }
      if (grav) cur = [cur[0], cur[1] - grav * 1.1 / nF, cur[2]];
      if (!trunk && p.photo) cur = [cur[0], cur[1] + p.photo * 2.2 * tt / nF, cur[2]];
      if (trunk && p.asym) cur = V.add(cur, V.mul(lean, p.asym * 0.5 / nF));
      if (!trunk && p.magnet) { const tv = V.sub(MAG, pos), tl2 = V.len(tv); if (tl2 > 1e-4) cur = V.add(cur, V.mul(tv, p.magnet * 3.2 / nF / tl2)); }   /* Magnet: zieht alle Äste in Richtung des Punktes */
      cur = V.norm(cur);
      pos = V.add(pos, V.mul(cur, L / nF)); pts.push(pos.slice());
    }
    if (trunk && !zone.fork) { if (p.anchors && p.anchors.length) anchorPts(pts, p.anchors); lastTrunk = pts.map((q) => q.slice()); }
    /* Netz: Gerüst je nach Detailgrad ausdünnen, Knickstellen behalten */
    const nM = clamp(Math.ceil(L / poly.seg), poly.segMin + (trunk ? 1 : 0), poly.segMax);
    const set = new Set(); for (let k = 0; k <= nM; k++) set.add(Math.round(k * nF / nM));
    if (poly.kinks) kinks.forEach((k) => set.add(k));
    const idx = [...set].sort((a, b) => a - b);
    const bm = p.barkVar, br = 1 + (rnd() - 0.5) * bm * 0.6;
    const colFn = (t) => { const k = br * (1 - 0.18 * bm * t); return [cBark[0] * k, cBark[1] * k, cBark[2] * k]; };
    const radial = trunk ? poly.radial : Math.max(3, poly.radialB - (level > 1 ? 1 : 0));
    bark.tube(idx.map((i) => pts[i]), idx.map((i) => rad[i]), radial, colFn,
      { apex: !forkBase && (level > 0 || tip < 0.02), cap: trunk && !zone.fork, capEnd: forkBase, rough: p.barkRough * (trunk ? 0.22 : 0.3), rnd: rng(hsh(bs, 3)) });

    const at = (t) => {
      const f = clamp(t, 0, 1) * nF, i = Math.min(nF - 1, Math.floor(f)), k = f - i;
      return { p: V.mix(pts[i], pts[i + 1], k), d: V.norm(V.sub(pts[i + 1], pts[i])), r: rad[i] + (rad[i + 1] - rad[i]) * k };
    };

    if (level < levels) {
      let n, start;
      const bst = p.branchStart;
      if (trunk) {
        const cov = Math.max(0, z1 - Math.max(zone.z0, bst)) / Math.max(0.05, 1 - bst);
        n = Math.round(p.branches * cov * (zone.fork ? 1.35 / forks : 1));
        start = clamp((bst - zone.z0) / Math.max(0.01, z1 - zone.z0), 0, 1);
      } else { n = Math.round(p.childBranches); start = 0.22; }
      for (let i = 0; i < n; i++) {
        const cs = hsh(bs, i + 1), cr = rng(hsh(cs, 11));
        const rj = cr(), rp = cr(), ra = cr(), rl = cr(), rx = cr();
        const t = start + (1 - start) * clamp((i + 0.35 + (rj - 0.5) * (0.7 + 1.3 * p.attachJitter)) / n, 0, 1) * 0.97, s = at(t);
        const gt = trunk ? zone.z0 + t * (z1 - zone.z0) : t;
        let env = trunk ? 1 - p.crown * 0.85 * clamp((gt - bst) / Math.max(0.05, 1 - bst), 0, 1) : 1 - 0.3 * t;
        const phi = i * p.spiral * DEG + (rp - 0.5) * (0.5 + 2.5 * p.attachJitter), ang = clamp((p.angle + (ra * 2 - 1) * p.angleVar) * DEG, 0.05, 2.2);
        const pu = V.perp(s.d), pw = V.cross(s.d, pu), side = V.add(V.mul(pu, Math.cos(phi)), V.mul(pw, Math.sin(phi)));
        let cd = V.norm(V.add(V.mul(s.d, Math.cos(ang)), V.mul(side, Math.sin(ang))));
        if (p.asym && level < 2) {
          const hl = Math.hypot(cd[0], cd[2]) || 1, dot = (cd[0] * lean[0] + cd[2] * lean[2]) / hl;
          env *= 1 + p.asym * 0.5 * dot;
          cd = V.norm(V.add(cd, V.mul(lean, p.asym * (level === 0 ? 0.7 : 0.35))));
        }
        if (p.magnet && p.magAim > 0) { const tv = V.sub(MAG, s.p), tl2 = V.len(tv); if (tl2 > 1e-4) cd = V.norm(V.add(cd, V.mul(tv, p.magnet * p.magAim * 1.6 / tl2))); }
        const lf = Math.max(0.2, 1 + (rl * 2 - 1) * (0.12 + 0.6 * p.lenVar));
        if (rx < p.prune) continue;
        grow(s.p, cd, len * (trunk ? p.lenRatio : p.subLen) * Math.max(0.1, env) * lf, s.r * p.radRatio, level + 1, cs);
      }
      if (trunk && !forkBase) { const s = at(1); grow(s.p, s.d, len * p.lenRatio * 0.4 * (1 - p.crown * 0.6), s.r * p.radRatio, 1, hsh(bs, 999)); }
    }
    if (forkBase) {
      const s = at(1), rEnd = rad[nF];
      for (let f = 0; f < forks; f++) {
        const fs = hsh(bs, 1000 + f), fr = rng(hsh(fs, 1));
        const phi = f * TWO_PI / forks + fr() * 0.8, ang = p.forkAngle * DEG * (0.7 + 0.6 * fr());
        const pu = V.perp(s.d), pw = V.cross(s.d, pu), side = V.add(V.mul(pu, Math.cos(phi)), V.mul(pw, Math.sin(phi)));
        const cd = V.norm(V.add(V.mul(s.d, Math.cos(ang)), V.mul(side, Math.sin(ang))));
        grow(s.p, cd, len * (1 - p.forkAt) * (0.8 + 0.35 * fr()), rEnd * (forks === 2 ? 0.8 : 0.7), 0, fs, { z0: p.forkAt, z1: 1, fork: true });
      }
    }
    if ((level === levels || (p.leafAll === "outer" && level === levels - 1 && level >= 1)) && !forkBase && p.leafCount > 0) leafBranch(at, bs, trunk ? len : 0, level === levels ? 1 : 0.5);
  }

  const hr = (a, b) => (hsh(a, b) >>> 0) / 4294967296;   /* Zufall aus Hash: zieht nichts aus dem Ast-Zufall, alte Bäume bleiben gleich */
  const cL3 = hex2lin(p.leafColor3), cLT = hex2lin(p.leafTip), shape2 = p.leafShape2 === "auto" ? "blatt" : p.leafShape2;
  function leafBranch(at, bs, trunkLen, share) {
    const LR = rng(hsh(bs, 99));
    if (shape === "blob" && poly.sub === 0 && (bs & 1)) return;   /* Low Poly: nur etwa jedes zweite Astende bekommt einen Klumpen */
    let n = Math.round(p.leafCount * poly.leafMul * (trunkLen ? 4 : 1) * (0.75 + 0.5 * LR()) * share);
    if (n < 1 && p.leafCount > 0) n = 1;
    if (shape === "blob" && poly.sub === 0) n = Math.min(n, 2);
    for (let j = 0; j < n && leaves < MAX_LEAVES; j++) {
      const t = p.leafStart + (1 - p.leafStart) * ((j + LR()) / n), s = at(t);
      const sz = p.leafSize * (1 + LR.sign() * p.leafVar) * (1 - p.leafTaper * 0.8 * t);
      const off = V.mul(V.norm([LR.sign(), LR.sign(), LR.sign()]), sz * 0.35 + s.r);
      const pos = V.add(s.p, off); let out = V.norm(V.add(V.mul(s.d, 0.5 * p.leafAim), V.mul(V.norm([LR.sign(), LR.sign() * 0.6 + 0.2, LR.sign()]), 0.9)));
      if (p.leafDroop) out = V.norm([out[0], out[1] - p.leafDroop * 0.9, out[2]]);
      const k = LR(), br = 1 - p.leafBright * 0.5 + LR() * p.leafBright;
      let c1 = cL1, c2 = cL2; if (p.leafAutumn > 0 && hr(bs, j * 31 + 5) < p.leafAutumn) { c1 = cL3; c2 = cL3; }
      const col = [0, 1, 2].map((q) => (c1[q] + (c2[q] - c1[q]) * k) * br);
      const kind = p.leafMix > 0 && hr(bs, j * 31 + 9) < p.leafMix ? shape2 : shape;
      leaves++;
      if (kind === "blob") blob(pos, sz * (poly.sub === 0 ? 0.68 : 0.5), col, LR); else leaf(kind, pos, out, sz, col);
    }
  }

  function blob(c, r, col, LR) {
    const ico = icosa(poly.sub), sy = clamp(1 / p.leafStretch, 0.35, 1.5), vs = ico.v.map((v) => { const j = 1 + LR.sign() * 0.18; return [c[0] + v[0] * r * j, c[1] + v[1] * r * j * sy, c[2] + v[2] * r * j]; });
    ico.f.forEach((f) => {
      const a = vs[f[0]], b = vs[f[1]], d = vs[f[2]], ny = clamp(((a[1] + b[1] + d[1]) / 3 - c[1]) / (r * 1.2), -1, 1), sh = 0.8 + 0.24 * ny;
      fol.triFlat(a, b, d, [col[0] * sh, col[1] * sh, col[2] * sh]);
    });
  }

  function leaf(kind, o, f, size, col) {
    const up = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], s = V.norm(V.cross(f, up)), n = V.cross(s, f);
    const needle = kind === "nadel" || kind === "buschel", L = size * (needle ? p.leafStretch : Math.sqrt(p.leafStretch)) * 0.9, W = needle ? size * 0.12 : size / Math.sqrt(p.leafStretch) * 0.6;
    const P = (a, b, c) => V.add(o, V.add(V.add(V.mul(f, a), V.mul(s, b)), V.mul(n, c)));
    /* Farbverlauf zur Spitze: t = Anteil der Blattlänge (0 Stiel, 1 Spitze) */
    const cg = (t) => { const k = clamp(t, 0, 1) * p.leafGrad; return k > 0 ? [col[0] + (cLT[0] - col[0]) * k, col[1] + (cLT[1] - col[1]) * k, col[2] + (cLT[2] - col[2]) * k] : col; };
    const tri = (a, b, c, t) => fol.triFlat(a, b, c, cg(t));
    const m = poly.leafSegs, curl = p.leafCurl;
    /* Klinge: Blattspreite mit Mittelrippe; prof = Breite über die Länge, drop = Durchhängen zur Spitze, wid = Breitenfaktor */
    const blade = (prof, drop, wid, segs) => {
      const rl = [], rr = [], rc = [];
      for (let k = 1; k < segs; k++) { const t = k / segs, wd = W * wid * prof(t) * 0.5, dr = -drop * L * t * t; rl.push(P(L * t, wd, dr + wd * 0.2 + wd * curl * 0.7)); rr.push(P(L * t, -wd, dr + wd * 0.2 + wd * curl * 0.7)); rc.push(P(L * t, 0, dr - wd * curl * 0.5)); }
      const tp = P(L, 0, -drop * L);
      if (curl > 0.02) {   /* Rinne: zusätzliche Mittellinie, die Hälften knicken */
        tri(o, rl[0], rc[0], 0.05); tri(o, rc[0], rr[0], 0.05);
        for (let k = 0; k < rl.length - 1; k++) { const t = (k + 1.5) / segs; tri(rl[k], rl[k + 1], rc[k], t); tri(rc[k], rl[k + 1], rc[k + 1], t); tri(rc[k], rc[k + 1], rr[k], t); tri(rr[k], rc[k + 1], rr[k + 1], t); }
        const e = rl.length - 1; tri(rl[e], tp, rc[e], 0.95); tri(rc[e], tp, rr[e], 0.95);
      } else {
        tri(o, rl[0], rr[0], 0.05);
        for (let k = 0; k < rl.length - 1; k++) { const t = (k + 1.5) / segs; tri(rl[k], rl[k + 1], rr[k], t); tri(rr[k], rl[k + 1], rr[k + 1], t); }
        tri(rl[rl.length - 1], tp, rr[rl.length - 1], 0.95);
      }
    };
    if (kind === "raute") {
      const l = P(L * 0.4, W * 0.5, W * 0.12 + W * curl * 0.3), r = P(L * 0.4, -W * 0.5, W * 0.12 + W * curl * 0.3), tp = P(L, 0, -L * 0.08);
      tri(o, l, tp, 0.5); tri(o, tp, r, 0.5);
    } else if (kind === "nadel") {
      const tp = P(L, 0, -L * 0.05); tri(P(0, W, 0), P(0, -W, 0), tp, 0.5);
      if (poly.sub > 0) tri(P(0, 0, W), P(0, 0, -W), tp, 0.5);
    } else if (kind === "oval") blade((t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.55), 0.12, 1.15, m + 1);
    else if (kind === "lanzett") blade((t) => Math.sin(Math.PI * Math.pow(t, 0.6)), 0.4, 0.55, m + 1);
    else if (kind === "herz") {
      const N = poly.sub > 0 ? 12 : 8, ring = []; for (let i = 0; i < N; i++) { const a = i / N * TWO_PI, x = 16 * Math.pow(Math.sin(a), 3), y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); ring.push([(13 - y) / 30 * L, x / 32 * W * 1.7, 0]); }
      const c = P(L * 0.42, 0, W * 0.05 + W * curl * 0.3); for (let i = 0; i < N; i++) { const a = ring[i], b = ring[(i + 1) % N]; tri(c, P(a[0], a[1], -a[0] * 0.15 + W * curl * 0.2), P(b[0], b[1], -b[0] * 0.15 + W * curl * 0.2), a[0] / L); }
    } else if (kind === "ahorn") {
      const N = poly.sub > 0 ? 20 : 10, c = P(L * 0.3, 0, W * curl * 0.2), pr = []; for (let i = 0; i <= N; i++) { const a = -Math.PI * 0.62 + i / N * Math.PI * 1.24, lobe = Math.pow(Math.abs(Math.cos(a * 2.5)), 1.6), r = L * (0.38 + 0.62 * lobe) * (0.65 + 0.35 * Math.cos(a)); pr.push(P(L * 0.3 + Math.cos(a) * r, Math.sin(a) * r * 0.75, -r * 0.1)); }
      for (let i = 0; i < N; i++) tri(c, pr[i], pr[i + 1], i / N * 0.4 + 0.5);
    } else if (kind === "faecher") {
      const N = poly.sub > 0 ? 12 : 6; let prev = null; for (let i = 0; i <= N; i++) { const a = -Math.PI * 0.42 + i / N * Math.PI * 0.84, r = L * (1 - (i === N / 2 ? 0.32 : 0) * (poly.sub > 0 ? 1 : 0)), q = P(Math.cos(a) * r, Math.sin(a) * r * 1.05, -Math.abs(a) * 0.12 * L + W * curl * 0.2); if (prev) tri(o, prev, q, 0.8); prev = q; }
    } else if (kind === "fieder") {
      const pairs = poly.sub > 0 ? 6 : 3, rib = P(L, 0, -L * 0.12); tri(P(0, W * 0.04, 0), P(0, -W * 0.04, 0), rib, 0.5);
      for (let k = 0; k < pairs; k++) { const t = (k + 0.7) / (pairs + 0.3), w = W * 0.9 * (1 - 0.55 * t), ln = L * 0.32 * (1 - 0.35 * t), b = P(L * t, 0, -L * 0.12 * t * t); [1, -1].forEach((sd) => { const e = P(L * t + ln * 0.7, sd * w, -L * 0.12 * t * t - ln * 0.1 + W * curl * 0.3); tri(b, e, P(L * (t + 0.09), 0, -L * 0.12 * (t + 0.09) ** 2), t + 0.1); }); }
    } else if (kind === "buschel") {
      const N = poly.sub > 0 ? 7 : 4; for (let i = 0; i < N; i++) { const a = i / N * TWO_PI, sp = 0.28; const tp = P(L, Math.cos(a) * L * sp, Math.sin(a) * L * sp); tri(P(0, W * 0.5, 0), P(0, -W * 0.5, 0), tp, 0.5); }
    } else if (kind === "bluete") {
      const N = poly.sub > 0 ? 5 : 4, R = L * 0.55, cc = P(L * 0.2, 0, 0), cen = [0.62, 0.45, 0.06];
      for (let i = 0; i < N; i++) { const a = i / N * TWO_PI, b = (i + 1) / N * TWO_PI, a2 = (a + b) / 2, d = (ang, r, h) => P(L * 0.2 + h, Math.cos(ang) * r, Math.sin(ang) * r); tri(cc, d(a, R * 0.3, R * 0.05), d(a2, R, R * 0.18), 0.9); tri(cc, d(a2, R, R * 0.18), d(b, R * 0.3, R * 0.05), 0.9); fol.triFlat(cc, d(a, R * 0.12, R * 0.08), d(b, R * 0.12, R * 0.08), cen); }
    } else blade((t) => Math.sin(Math.PI * Math.pow(t, 0.8)), 0.25, 1, m);
  }

  grow([0, 0, 0], [0, 1, 0], p.height, p.trunkR, 0, root);
  const parts = [{ name: "Rinde", mesh: bark.finish(p.flat), doubleSided: false, rough: 0.95 }];
  if (fol.tcount) parts.push({ name: "Blätter", mesh: fol.finish(false), doubleSided: true, rough: 0.8 });
  return { parts: parts };
}

/* ---------- Griffe im 3D-Bild (seit v0.26): Ankerpunkte (Kugel = Bodenebene, gewählter Punkt zusätzlich X/Y/Z-Pfeile) und Magnet ---------- */
const AXC = [0xd0503f, 0x5aa04a, 0x4a7ad0], AXN = ["X", "Y", "Z"];
function handles(p) {
  const out = [], A = p.anchors || [], sel = Math.min(p.anchorSel | 0, A.length - 1);
  A.forEach((a, i) => {
    out.push({ id: "a" + i, custom: "a", i: i, planar: true, pos: a.slice(), color: i === sel ? 0xffa03a : 0x9fb8b4, l: L2("Ankerpunkt " + (i + 1), "Anchor " + (i + 1)) });
    if (i === sel) for (let k = 0; k < 3; k++) out.push({ id: "a" + i + AXN[k], custom: "a", i: i, ax: k, pos: a.slice(), dir: [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0], per: 1, color: AXC[k], l: L2("Ankerpunkt " + (i + 1) + " " + AXN[k], "Anchor " + (i + 1) + " " + AXN[k]) });
  });
  if (p.magnet) for (let k = 0; k < 3; k++) out.push({ id: "m" + AXN[k], custom: "m", ax: k, pos: [p.magX, p.magY, p.magZ], dir: [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0], per: 1, color: [0xb8458f, 0xd98ac0, 0x8a2f6b][k], l: L2("Magnet " + AXN[k], "Magnet " + AXN[k]) });
  return out;
}
let hStart = null;
const snap = (v) => Math.round(v * 20) / 20;
function dragHandle(h, d, ph, P) {
  if (h.custom === "m") {
    const key = ["magX", "magY", "magZ"][h.ax], def = PARAMS.find((q) => q.k === key);
    if (ph === "start") { hStart = P[key]; return false; }
    const v = clamp(snap(hStart + d), def.min, def.max); if (v === P[key]) return false; P[key] = v; return true;
  }
  const A = P.anchors; if (!A || !A[h.i]) return false;
  if (ph === "start") { hStart = A[h.i].slice(); const ch = P.anchorSel !== h.i; P.anchorSel = h.i; return ch; }
  if (!hStart) return false;
  const q = hStart.slice(), lo = [-30, -2, -30], hi = [30, 45, 30];
  if (h.planar) { q[0] += d.x; q[2] += d.z; } else q[h.ax] += d;
  const nq = q.map((v, k) => clamp(snap(v), lo[k], hi[k]));
  if (nq.every((v, k) => v === A[h.i][k])) return false;
  P.anchors = A.map((a, i) => (i === h.i ? nq : a)); return true;
}

registerEditor({
  id: "tree", name: L2("Tree Creator", "Tree Creator"), version: "0.26",
  desc: L2("Bäume und Büsche mit Reglern für Stamm, Äste, Wuchs und Blätter, dazu frei setzbare Ankerpunkte am Stamm und ein Magnet für die Ast-Ausrichtung. 13 Blattformen. Low, Mid und High Poly.", "Trees and bushes with sliders for trunk, branches, growth and leaves, plus freely placed trunk anchor points and a magnet for branch direction. 13 leaf shapes. Low, mid and high poly."),
  icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 48 27h-8l11 15H13l11-15h-8z" fill="currentColor"/><path d="M32 42v16M32 50l-7-5M32 47l6-4" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/></svg>',
  groups: [G.gen, G.trunk, G.br, G.anch, G.mag, G.grow, G.leaf, G.leaf2], params: PARAMS, handles: handles, dragHandle: dragHandle, presets: PRESETS, keep: ["seed", "poly", "flat"], build: build,
  palette: [{ k: "height", type: "pct", l: L2("Höhe ±", "Height ±"), def: 15, max: 60 }, { k: "branches", type: "int", l: L2("Äste am Stamm ±", "Branches ±"), def: 2, max: 10 }, { k: "leafCount", type: "pct", l: L2("Blattmenge ±", "Leaf amount ±"), def: 20, max: 80 }, { k: "lenRatio", type: "pct", l: L2("Astlänge ±", "Branch length ±"), def: 10, max: 40 }]
});
