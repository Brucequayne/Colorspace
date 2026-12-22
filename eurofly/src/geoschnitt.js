// ===== geoschnitt.js · Netze an Schnittebenen zerlegen (seit Euro Flight Simulator v0.35, Zerstörung) =====
// Ein Netz (BufferGeometry ohne Index, mit Material-Gruppen) wird an senkrechten Ebenen entlang einer Achse (0 = x, 1 = y, 2 = z) in Scheiben
// zerlegt. Dreiecke, die eine Ebene schneiden, werden an der Ebene sauber aufgeteilt (alle Attribute werden mitgerechnet). Liegt eine
// Schnittebene genau auf einem Loop Cut des Modells, gibt es nichts zu teilen: die Scheibe endet an der Kante des Netzes.
import * as THREE from "three";

const EPS = 1e-5;
/* Ebenen auf vorhandene Loop-Stellen ziehen: liegt eine Stelle näher als tol, gilt sie (so reißt das Netz entlang seiner echten Kanten) */
export function einrasten(werte, stellen, tol) {
  return werte.map((w) => { let best = w, bd = tol; stellen.forEach((s) => { const d = Math.abs(s - w); if (d < bd) { bd = d; best = s; } }); return best; });
}
/* Stellen (Koordinaten entlang der Achse), an denen das Netz Punkte hat – die Loop Cuts (gerundet auf mm) */
export function netzStellen(geo, achse) {
  const P = geo.attributes.position.array, S = new Set(); for (let i = achse; i < P.length; i += 3) S.add(Math.round(P[i] * 1000) / 1000);
  return Array.from(S).sort((a, b) => a - b);
}
/* geo an den Werten cuts (aufsteigend) entlang achse zerlegen → Array mit cuts.length + 1 Geometrien (oder null, wenn leer).
   Scheibe k reicht von cuts[k-1] bis cuts[k]. */
export function zerlegen(geo, achse, cuts) {
  const nB = cuts.length + 1, names = Object.keys(geo.attributes), atts = names.map((n) => geo.attributes[n]), sz = atts.map((a) => a.itemSize), W = sz.reduce((q, s) => q + s, 0);
  const off = []; { let o = 0; sz.forEach((s) => { off.push(o); o += s; }); }
  const ax = off[names.indexOf("position")] + achse;
  const groups = geo.groups.length ? geo.groups : [{ start: 0, count: geo.attributes.position.count, materialIndex: 0 }];
  const out = []; for (let b = 0; b < nB; b++) out.push({ data: [], groups: [] });
  const bin = (v) => { let b = 0; while (b < cuts.length && v > cuts[b]) b++; return b; };
  const vert = (i) => { const v = new Float64Array(W); atts.forEach((a, k) => { for (let c = 0; c < sz[k]; c++) v[off[k] + c] = a.array[i * sz[k] + c]; }); return v; };
  const mix = (a, b, f) => { const v = new Float64Array(W); for (let c = 0; c < W; c++) v[c] = a[c] + (b[c] - a[c]) * f; return v; };
  /* Polygon an Ebene coord = c abschneiden; keep = +1 behält ≥ c, −1 behält ≤ c */
  const clip = (poly, c, keep) => {
    const res = []; for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length], da = (A[ax] - c) * keep, db = (B[ax] - c) * keep;
      if (da >= -EPS) res.push(A);
      if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) res.push(mix(A, B, da / (da - db)));
    }
    return res;
  };
  const put = (b, poly, gi) => { if (poly.length < 3) return; const D = out[b].data; for (let i = 1; i < poly.length - 1; i++) [poly[0], poly[i], poly[i + 1]].forEach((v) => { for (let c = 0; c < W; c++) D[gi].push(v[c]); }); };
  groups.forEach((g, gi) => {
    out.forEach((o) => { o.data[gi] = []; });
    for (let t = g.start; t < g.start + g.count; t += 3) {
      const A = vert(t), B = vert(t + 1), C = vert(t + 2), lo = Math.min(A[ax], B[ax], C[ax]), hi = Math.max(A[ax], B[ax], C[ax]);
      const b0 = bin(lo + EPS), b1 = bin(hi - EPS);
      if (b0 === b1) { put(b0, [A, B, C], gi); continue; }   /* ganz in einer Scheibe (auch: liegt mit einer Kante auf der Schnittebene) */
      for (let b = b0; b <= b1; b++) { let poly = [A, B, C]; if (b > 0) poly = clip(poly, cuts[b - 1], 1); if (b < cuts.length && poly.length) poly = clip(poly, cuts[b], -1); put(b, poly, gi); }
    }
  });
  return out.map((o) => {
    let n = 0; o.data.forEach((d) => { n += d.length; }); if (!n) return null;
    const g = new THREE.BufferGeometry(), arrs = names.map((nm, k) => new Float32Array((n / W) * sz[k])); let v = 0, start = 0;
    o.data.forEach((d, gi) => {
      const cnt = d.length / W; if (!cnt) return;
      for (let i = 0; i < cnt; i++, v++) names.forEach((nm, k) => { for (let c = 0; c < sz[k]; c++) arrs[k][v * sz[k] + c] = d[i * W + off[k] + c]; });
      g.addGroup(start, cnt, groups[gi].materialIndex != null ? groups[gi].materialIndex : 0); start += cnt;
    });
    names.forEach((nm, k) => g.setAttribute(nm, new THREE.BufferAttribute(arrs[k], sz[k])));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  });
}
