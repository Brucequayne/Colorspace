// ===== tuerblick.js · Blick durch offene Türen in die Kabine (seit Euro Flight Simulator v0.77) =====
// Bis v0.76 lag hinter jeder Tür ein schwarzer Boden. Er bleibt nur noch, solange die Tür zu ist. Beim Öffnen verschwindet er, und die Kabine aus innenbau.js (Wände, Boden, Sitze, Passagiere)
// wird von außen sichtbar: dieselben Netze wie beim Blick von innen, nur mit eigenen Materialien im Licht der Welt. Sie entsteht beim Öffnen und verschwindet nach dem Schließen wieder.
import * as THREE from "three";
import { tuerStand, tuerStellen } from "ef/fenster.js";

export const BODEN = "tuerboden";   /* Name des Materials hinter den Türen (carmesh.js) */
const U = { value: 0.3 };
function mat(basic) {
  if (basic) return new THREE.MeshBasicMaterial({ vertexColors: true }); const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => { sh.uniforms.uKab = U; sh.fragmentShader = "uniform float uKab;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * uKab * vec3(1.0, 0.95, 0.86);"); }; m.customProgramCacheKey = () => "eftuer1"; return m;
}
export class Tuerblick {
  constructor(fl) { this.fl = fl; this.g = null; this.M = null; }
  /* schwarze Böden am Rumpf finden; eigene Kopie des Materials, damit andere Flugzeuge gleicher Bauart ihren behalten */
  boeden() { const B = []; this.fl.P.group.traverse((o) => { if (!o.isMesh || !Array.isArray(o.material)) return; o.material.forEach((m, i) => { if (!m || m.name !== BODEN) return; if (!m.userData.eigen) { const k = m.clone(); k.name = BODEN; k.userData.eigen = true; o.material = o.material.slice(); o.material[i] = k; m = k; } B.push(m); }); }); return B; }
  /* Gepäckfächer und Verkleidungen ragen oben etwas durch die Außenhaut. Von innen fällt das nicht auf, von außen schon: hier werden die Punkte auf die Kabinenwand zurückgeholt */
  geo(g, A) {
    const C = this.C || (this.C = new Map()); let n = C.get(g); if (n) return n; n = g.clone(); const p = n.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let w = A.wand(y, z), d = A.decke(z); if (!isFinite(w)) continue; if (y > d) { p.setY(i, d); w = A.wand(d, z); } if (w > 0.25 && Math.abs(x) > w) p.setX(i, Math.sign(x) * w); } C.set(g, n); return n;
  }
  bauen() {
    const A0 = this.fl.inn && this.fl.inn.bild && this.fl.inn.bild.A;
    const I = this.fl.inn, B = I && I.bild; if (!B) return; this.M = this.M || { m: mat(false), l: mat(true) }; const g = this.g = new THREE.Group(), cg = this.fl.M.cg, K = B.K; g.position.set(-cg[0], -cg[1], -cg[2]); this.T = [];
    const ersatz = (m) => (m === K.l || m === K.l2 || m === K.w || m === K.bl || m === K.gurt ? this.M.l : m === K.g ? null : this.M.m);
    const kopie = (o, par) => { let n; if (o.isMesh) { const m = ersatz(o.material); if (!m || !o.visible) return; if (o.isInstancedMesh) { n = new THREE.InstancedMesh(o.geometry, m, 1); n.instanceMatrix = o.instanceMatrix; n.count = o.count; } else n = new THREE.Mesh(par === g ? this.geo(o.geometry, A0) : o.geometry, m); n.frustumCulled = false; n.receiveShadow = true; } else { if (!o.visible) return; n = new THREE.Group(); } n.position.copy(o.position); n.quaternion.copy(o.quaternion); n.scale.copy(o.scale); par.add(n); const t = B.tueren.find((q) => q.node === o); if (t) this.T.push({ node: n, D: t.D, sx: t.sx }); o.children.forEach((c) => kopie(c, n)); };
    B.kab.children.forEach((c) => kopie(c, g)); this.fl.P.group.add(g);
  }
  weg() { if (!this.g) return; this.g.traverse((o) => { if (o.isInstancedMesh) { o.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(16), 16); o.dispose(); } }); this.g.removeFromParent(); this.g = null; if (this.B) this.B.forEach((m) => { m.visible = true; }); this.B = null; }
  /* jedes Bild */
  update() {
    const f = this.fl, t = f.doorT || 0, I = f.inn, auf = t > 0.02 && !!(f.P.tueren && f.P.tueren.length) && !!(I && I.bild) && !f.crashed && !(f.Z && f.Z.unfall), nah = auf && f.eng.camera.position.distanceTo(f.p) < 220, innen = auf && I.sichtbar();
    if (!nah || innen) { this.weg(); return; } const k = (I.bild.paxN || 0) + "|" + I.bild.A.sitze.length; if (!this.g || k !== this.k) { this.weg(); this.k = k; this.bauen(); this.B = this.boeden(); this.B.forEach((m) => { m.visible = false; }); }
    const tg = f.eng.tagK == null ? 1 : f.eng.tagK; U.value = I.licht[1] ? 0.28 + 0.34 * tg : 0.03 + 0.2 * tg; this.T.forEach((T) => { const s = tuerStand(T.D, t); tuerStellen(T.node, T.D, s[0], s[1], T.sx); });
  }
  dispose() { this.weg(); if (this.C) this.C.forEach((g) => g.dispose()); if (this.M) { this.M.m.dispose(); this.M.l.dispose(); } }
}
