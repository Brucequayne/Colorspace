// ===== veglod.js · Low-Detail-Modelle (LOD) für Bäume und Steine (seit v0.15.5) =====
// Noahs LOD-Dateien (.glb aus Blender) liegen in eurofly/assets/vegetation/lod/. Welche Pflanze sie ersetzen, steht im Dateinamen.
// Beim Laden werden sie an das normale Modell angepasst (Maß und Lage), denn sie sind nach Augenmaß skaliert:
//   Bäume: Höhe und Breite getrennt auf die Maße des normalen Modells, Unterkante und Mitte angeglichen.
//   Steine/Felsen: gleichmäßig auf die mittlere Kantenlänge, Mitte angeglichen (die normalen Steine liegen zufällig im Raum gedreht, nur Größe zählt).
// Die Platzierung (Position, Drehung, Größe min/max) übernimmt die Vegetation unverändert: LOD und normales Modell teilen sich den Eintrag.
import * as THREE from "three";
import { PR } from "ef/core.js";
import { MODELS } from "ef/models.js";
import { glbLesen } from "ef/bauten.js";

export const LOD_DATEI = { pine: ["Kiefer", "baum"], fir: ["Tanne", "baum"], oak: ["Laubbaum", "baum"], birch: ["Birke", "baum"], bush: ["Busch", "baum"], rock: ["Stein", "fels"], cliff: ["Felsen", "fels"] };
export const LODG = {};   /* fertige, angepasste Geometrien je normalem Typ */
export const LOD_MASS = {};   /* Faktoren zur Kontrolle */

function box(g) { g.computeBoundingBox(); return g.boundingBox.clone(); }
export function anpassen(typ, lod, art) {
  const N = MODELS[typ](), bn = box(N), bl = box(lod), sn = bn.getSize(new THREE.Vector3()), sl = bl.getSize(new THREE.Vector3()), cn = bn.getCenter(new THREE.Vector3()), cl = bl.getCenter(new THREE.Vector3());
  let sx, sy, sz;
  if (art === "baum") { sy = sn.y / sl.y; sx = sz = Math.sqrt((sn.x * sn.z) / (sl.x * sl.z)); }
  else { sx = sy = sz = ((sn.x + sn.y + sn.z) / 3) / ((sl.x + sl.y + sl.z) / 3); }
  const pos = lod.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = art === "baum" ? bn.min.y + (pos.getY(i) - bl.min.y) * sy : cn.y + (pos.getY(i) - cl.y) * sy;
    pos.setXYZ(i, cn.x + (pos.getX(i) - cl.x) * sx, y, cn.z + (pos.getZ(i) - cl.z) * sz);
  }
  pos.needsUpdate = true; lod.computeVertexNormals(); lod.computeBoundingBox(); lod.computeBoundingSphere();
  LOD_MASS[typ] = { sx: +sx.toFixed(2), sy: +sy.toFixed(2), sz: +sz.toFixed(2) };
  return lod;
}
/* v0.25.5: Das Grün der Nadelbaum-LODs war zu grell: weniger Sättigung, etwas dunkler */
export const NADEL_SAT = 0.5, NADEL_HELL = 0.8;
function nadelGruen(g) {
  const c = g.attributes.color; if (!c) return; const C = new THREE.Color(), h = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < c.count; i++) { C.setRGB(c.getX(i), c.getY(i), c.getZ(i)); C.getHSL(h); C.setHSL(h.h, h.s * NADEL_SAT, h.l * NADEL_HELL); c.setXYZ(i, C.r, C.g, C.b); }
  c.needsUpdate = true;
}
/* v0.72: Stein- und Felsen-LOD waren fast weiß. Sie bekommen die mittlere Farbe des normalen Modells (nach Fläche gewichtet) */
function steinFarbe(g, typ) {
  const N = MODELS[typ](), n = N.index ? N.toNonIndexed() : N, p = n.attributes.position, c = n.attributes.color, a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), S = [0, 0, 0]; let F = 0; if (!c) return;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); const f = b.cross(d).length(); F += f; S[0] += c.getX(i) * f; S[1] += c.getY(i) * f; S[2] += c.getZ(i) * f; }
  const q = g.attributes.position.count, z = new Float32Array(q * 3); for (let i = 0; i < q; i++) z.set([S[0] / F, S[1] / F, S[2] / F], i * 3); g.setAttribute("color", new THREE.BufferAttribute(z, 3));
}
let LADEN = null;
export function lodLaden() {
  if (LADEN) return LADEN;
  return (LADEN = Promise.all(Object.keys(LOD_DATEI).map((t) => fetch("eurofly/assets/vegetation/lod/" + LOD_DATEI[t][0] + "_LOD.glb" + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((b) => { LODG[t] = anpassen(t, glbLesen(b), LOD_DATEI[t][1]); if (t === "pine" || t === "fir") nadelGruen(LODG[t]); if (LOD_DATEI[t][1] === "fels") steinFarbe(LODG[t], t); }).catch((e) => { console.warn("LOD " + t + " nicht geladen", e); }))).then(() => Object.keys(LODG).length));
}
