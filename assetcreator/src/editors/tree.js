// ===== editors/tree.js · Tree Creator (seit v0.1) =====
// Baum aus Stamm, Ästen (bis 3 Ebenen) und Blättern. Gleicher Startwert (Seed) = gleicher Baum.
import { L2, registerEditor, rng, hex2lin, clamp } from "ac/core.js";
import { MeshBuilder, V, icosa } from "ac/mesh.js";

const G = {
  gen: { id: "gen", l: L2("Allgemein", "General") },
  trunk: { id: "trunk", l: L2("Stamm", "Trunk") },
  br: { id: "br", l: L2("Äste", "Branches") },
  leaf: { id: "leaf", l: L2("Blätter", "Leaves") }
};
const R = (k, g, de, en, min, max, step, def, u) => ({ k: k, g: g, type: "range", l: L2(de, en), min: min, max: max, step: step, def: def, u: u || "" });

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
  R("gravity", "br", "Hängen (−) / Streben (+ nach unten)", "Droop (+) / reach up (−)", -1, 1, 0.01, 0.2),
  R("bend", "br", "Astkrümmung", "Branch curvature", 0, 1, 0.01, 0.35),

  { k: "leafShape", g: "leaf", type: "select", l: L2("Blattform", "Leaf shape"), def: "auto",
    opts: [{ v: "auto", l: L2("Automatisch (nach Detailgrad)", "Automatic (by detail level)") }, { v: "blob", l: L2("Klumpen", "Clumps") }, { v: "raute", l: L2("Raute", "Diamond") }, { v: "blatt", l: L2("Blatt (gewölbt)", "Leaf (curved)") }, { v: "nadel", l: L2("Nadeln", "Needles") }] },
  R("leafCount", "leaf", "Menge je Astende", "Amount per branch end", 0, 60, 1, 14),
  R("leafSize", "leaf", "Größe", "Size", 0.03, 2.5, 0.01, 0.5, " m"),
  R("leafVar", "leaf", "Größen-Streuung", "Size variation", 0, 1, 0.01, 0.3),
  R("leafStretch", "leaf", "Streckung", "Stretch", 0.4, 4, 0.05, 1.4),
  R("leafStart", "leaf", "Beginnt am Ast ab", "Starts on branch at", 0, 0.95, 0.01, 0.3),
  { k: "leafColor", g: "leaf", type: "color", l: L2("Blattfarbe 1", "Leaf colour 1"), def: "#4f8a3a" },
  { k: "leafColor2", g: "leaf", type: "color", l: L2("Blattfarbe 2", "Leaf colour 2"), def: "#8cb546" }
];

const PRESETS = [
  { id: "laub", l: L2("Laubbaum", "Broadleaf"), v: {} },
  { id: "birke", l: L2("Birke", "Birch"), v: { height: 10, trunkR: 0.17, taper: 0.8, flare: 0.1, trunkBend: 0.18, trunkColor: "#d9d5c9", barkVar: 0.5, levels: 2, branches: 11, branchStart: 0.3, crown: 0.45, angle: 38, angleVar: 14, lenRatio: 0.4, subLen: 0.5, childBranches: 4, radRatio: 0.5, gravity: 0.5, bend: 0.3, leafCount: 9, leafSize: 0.3, leafStretch: 1.5, leafColor: "#7fae3c", leafColor2: "#b7d25a" } },
  { id: "nadel", l: L2("Nadelbaum", "Conifer"), v: { height: 14, trunkR: 0.3, taper: 0.95, flare: 0.25, trunkBend: 0.06, trunkColor: "#5a4030", levels: 1, branches: 26, branchStart: 0.12, crown: 0.92, angle: 80, angleVar: 8, lenRatio: 0.42, radRatio: 0.35, gravity: 0.35, bend: 0.2, leafShape: "nadel", leafCount: 24, leafSize: 0.55, leafStretch: 2.2, leafStart: 0.15, leafColor: "#2a5a35", leafColor2: "#3f7a45" } },
  { id: "busch", l: L2("Busch", "Bush"), v: { height: 1.8, trunkR: 0.05, taper: 0.5, flare: 0, trunkBend: 0.3, trunkColor: "#5d4630", levels: 3, branches: 12, branchStart: 0.05, crown: 0, angle: 55, angleVar: 25, lenRatio: 0.8, subLen: 0.6, childBranches: 4, radRatio: 0.6, gravity: 0.1, bend: 0.4, leafCount: 7, leafSize: 0.28, leafColor: "#3f7d3b", leafColor2: "#79a845" } },
  { id: "kahl", l: L2("Kahler Baum", "Bare tree"), v: { height: 9, trunkR: 0.34, taper: 0.8, flare: 0.5, trunkBend: 0.35, trunkColor: "#4d4238", barkVar: 0.4, levels: 3, branches: 8, branchStart: 0.3, crown: 0.1, angle: 45, angleVar: 25, lenRatio: 0.6, subLen: 0.6, childBranches: 4, radRatio: 0.55, gravity: -0.1, bend: 0.55, leafCount: 0 } }
];

/* Auflösung je Detailgrad */
const POLY = {
  low: { radial: 5, radialB: 4, trunkSegs: 3, branchSegs: 2, shape: "blob", sub: 0, leafMul: 0.3, leafSegs: 2 },
  mid: { radial: 7, radialB: 5, trunkSegs: 6, branchSegs: 3, shape: "raute", sub: 1, leafMul: 1, leafSegs: 2 },
  high: { radial: 12, radialB: 8, trunkSegs: 12, branchSegs: 5, shape: "blatt", sub: 2, leafMul: 1.8, leafSegs: 4 }
};
const MAX_LEAVES = 60000, TWO_PI = Math.PI * 2, DEG = Math.PI / 180;

function build(p) {
  const poly = POLY[p.poly] || POLY.mid, rnd = rng(p.seed), bark = new MeshBuilder(), fol = new MeshBuilder();
  const cBark = hex2lin(p.trunkColor), cL1 = hex2lin(p.leafColor), cL2 = hex2lin(p.leafColor2);
  const shape = p.leafShape === "auto" ? poly.shape : p.leafShape, levels = Math.round(p.levels);
  let bi = 0, leaves = 0;

  function grow(o, d, len, r0, level) {
    const myId = ++bi, segs = level === 0 ? poly.trunkSegs : Math.max(2, poly.branchSegs - (level > 1 ? 1 : 0));
    const radial = level === 0 ? poly.radial : Math.max(3, poly.radialB - (level > 1 ? 1 : 0));
    const u = V.perp(d), w = V.cross(d, u), ph = rnd() * TWO_PI;
    const axis = V.add(V.mul(u, Math.cos(ph)), V.mul(w, Math.sin(ph)));
    const bendTot = (level === 0 ? p.trunkBend : p.bend) * (0.35 + 0.65 * rnd()) * 1.1, per = bendTot / segs;
    const grav = level === 0 ? 0 : p.gravity;
    const pts = [o.slice()], dirs = [], rad = [];
    let cur = d.slice(), pos = o.slice();
    const tip = level === 0 ? 1 - p.taper : 0;
    for (let i = 0; i <= segs; i++) {
      const tt = i / segs; let r = r0 * (1 - (1 - tip) * tt);
      if (level === 0) r *= 1 + p.flare * 1.6 * Math.exp(-tt * 9);
      rad.push(Math.max(r, 0.004));
      if (i === segs) break;
      cur = V.rot(cur, axis, per);
      if (grav) cur = V.norm([cur[0], cur[1] - grav * 1.1 / segs, cur[2]]);
      dirs.push(cur.slice());
      pos = V.add(pos, V.mul(cur, len / segs)); pts.push(pos.slice());
    }
    dirs.push(dirs[dirs.length - 1]);
    const apex = level > 0 || tip < 0.02;
    const bm = p.barkVar, br = 1 + (rnd() - 0.5) * bm * 0.6;
    const colFn = (t) => { const k = br * (1 - 0.18 * bm * t); return [cBark[0] * k, cBark[1] * k, cBark[2] * k]; };
    bark.tube(pts, rad, radial, colFn, { apex: apex, cap: level === 0 });
    const at = (t) => {
      const f = clamp(t, 0, 1) * segs, i = Math.min(segs - 1, Math.floor(f)), k = f - i;
      return { p: V.mix(pts[i], pts[i + 1], k), d: V.norm(V.mix(dirs[i], dirs[i + 1], k)), r: rad[i] + (rad[i + 1] - rad[i]) * k };
    };
    if (level < levels) {
      const n = Math.round(level === 0 ? p.branches : p.childBranches), start = level === 0 ? p.branchStart : 0.22;
      for (let i = 0; i < n; i++) {
        const t = start + (1 - start) * ((i + rnd() * 0.7) / n) * 0.97, s = at(t);
        const env = level === 0 ? 1 - p.crown * 0.85 * ((t - start) / Math.max(0.05, 1 - start)) : 1 - 0.3 * t;
        const phi = i * p.spiral * DEG + rnd() * 0.5, ang = clamp((p.angle + (rnd() * 2 - 1) * p.angleVar) * DEG, 0.05, 2.2);
        const pu = V.perp(s.d), pw = V.cross(s.d, pu), side = V.add(V.mul(pu, Math.cos(phi)), V.mul(pw, Math.sin(phi)));
        const cd = V.norm(V.add(V.mul(s.d, Math.cos(ang)), V.mul(side, Math.sin(ang))));
        grow(s.p, cd, len * (level === 0 ? p.lenRatio : p.subLen) * env * (0.85 + 0.3 * rnd()), s.r * p.radRatio, level + 1);
      }
      if (level === 0) { const s = at(1); grow(s.p, s.d, len * p.lenRatio * 0.4 * (1 - p.crown * 0.6), s.r * p.radRatio, 1); }
    }
    if (level === levels && p.leafCount > 0) leafBranch(at, r0, myId, level === 0 ? len : 0);
  }

  function leafBranch(at, r0, id, trunkLen) {
    const LR = rng(p.seed * 1000003 + id * 7919);
    let n = Math.round(p.leafCount * poly.leafMul * (trunkLen ? 4 : 1) * (0.75 + 0.5 * LR()));
    if (n < 1 && p.leafCount > 0) n = 1;
    if (shape === "blob" && poly.sub === 0) n = Math.min(n, 2);
    if (shape === "blob" && poly.sub === 0 && id % 2 === 0) return;   /* Low Poly: nur jedes zweite Astende bekommt einen Klumpen (spart Dreiecke) */
    for (let j = 0; j < n && leaves < MAX_LEAVES; j++) {
      const t = p.leafStart + (1 - p.leafStart) * ((j + LR()) / n), s = at(t);
      const sz = p.leafSize * (1 + LR.sign() * p.leafVar);
      const off = V.mul(V.norm([LR.sign(), LR.sign(), LR.sign()]), sz * 0.35 + s.r);
      const pos = V.add(s.p, off), out = V.norm(V.add(V.mul(s.d, 0.5), V.mul(V.norm([LR.sign(), LR.sign() * 0.6 + 0.2, LR.sign()]), 0.9)));
      const k = LR(), br = 0.88 + LR() * 0.24, col = [0, 1, 2].map((q) => (cL1[q] + (cL2[q] - cL1[q]) * k) * br);
      leaves++;
      if (shape === "blob") blob(pos, sz * (poly.sub === 0 ? 0.68 : 0.5), col, LR); else leaf(shape, pos, out, sz, col, LR);
    }
  }

  function blob(c, r, col, LR) {
    const ico = icosa(poly.sub), sy = clamp(1 / p.leafStretch, 0.35, 1.5), vs = ico.v.map((v) => { const j = 1 + LR.sign() * 0.18; return [c[0] + v[0] * r * j, c[1] + v[1] * r * j * sy, c[2] + v[2] * r * j]; });
    ico.f.forEach((f) => {
      const a = vs[f[0]], b = vs[f[1]], d = vs[f[2]], ny = clamp(((a[1] + b[1] + d[1]) / 3 - c[1]) / (r * 1.2), -1, 1), sh = 0.8 + 0.24 * ny;
      fol.triFlat(a, b, d, [col[0] * sh, col[1] * sh, col[2] * sh]);
    });
  }

  function leaf(kind, o, f, size, col, LR) {
    const up = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], s = V.norm(V.cross(f, up)), n = V.cross(s, f);
    const L = size * (kind === "nadel" ? p.leafStretch : Math.sqrt(p.leafStretch)) * 0.9, W = kind === "nadel" ? size * 0.12 : size / Math.sqrt(p.leafStretch) * 0.6;
    const P = (a, b, c) => V.add(o, V.add(V.add(V.mul(f, a), V.mul(s, b)), V.mul(n, c)));
    if (kind === "raute") {
      const l = P(L * 0.4, W * 0.5, W * 0.12), r = P(L * 0.4, -W * 0.5, W * 0.12), tp = P(L, 0, -L * 0.08);
      fol.triFlat(o, l, tp, col); fol.triFlat(o, tp, r, col);
    } else if (kind === "nadel") {
      const tp = P(L, 0, -L * 0.05); fol.triFlat(P(0, W, 0), P(0, -W, 0), tp, col);
      if (poly.sub > 0) fol.triFlat(P(0, 0, W), P(0, 0, -W), tp, col);
    } else {
      const m = poly.leafSegs, rl = [], rr = [];
      for (let k = 1; k < m; k++) { const t = k / m, wd = W * Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.5, dr = -0.25 * L * t * t; rl.push(P(L * t, wd, dr + wd * 0.2)); rr.push(P(L * t, -wd, dr + wd * 0.2)); }
      const tp = P(L, 0, -0.25 * L);
      fol.triFlat(o, rl[0], rr[0], col);
      for (let k = 0; k < rl.length - 1; k++) { fol.triFlat(rl[k], rl[k + 1], rr[k], col); fol.triFlat(rr[k], rl[k + 1], rr[k + 1], col); }
      fol.triFlat(rl[rl.length - 1], tp, rr[rr.length - 1], col);
    }
  }

  grow([0, 0, 0], [0, 1, 0], p.height, p.trunkR, 0);
  const parts = [{ name: "Rinde", mesh: bark.finish(p.flat), doubleSided: false, rough: 0.95 }];
  if (fol.tcount) parts.push({ name: "Blätter", mesh: fol.finish(false), doubleSided: true, rough: 0.8 });
  return { parts: parts };
}

registerEditor({
  id: "tree", name: L2("Tree Creator", "Tree Creator"), version: "0.1",
  groups: [G.gen, G.trunk, G.br, G.leaf], params: PARAMS, presets: PRESETS, keep: ["seed", "poly", "flat"], build: build
});
