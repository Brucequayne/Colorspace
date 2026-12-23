// ===== buendel.js · Weniger Zeichenbefehle: viele kleine Pflanzen-Netze zu großen zusammenfassen (seit Euro Flight Simulator v0.40) =====
// Jede Vegetations-Kachel hat je Pflanzenart ein eigenes Netz. Im Tiefflug sind das weit über tausend, und jedes kostet den Prozessor einen eigenen Zeichenbefehl.
// Weit weg sind die Kacheln klein am Bildschirm: dort legt Buendel alle Netze eines großen Quadrats (G Meter) mit gleichem Modell und Material zusammen. Das Bild bleibt gleich.
//   rein(netz, x, z, sofort)  Netz soll gezeichnet werden (sofort = bis zum Zusammenfassen einzeln zeigen)      raus(netz)  nicht mehr zeichnen / wird gelöscht
import * as THREE from "three";

/* Gruppe, deren Inhalt sich nie bewegt: three.js rechnet sonst in jedem Bild für jedes Objekt die Lage neu (bei 9000 Objekten rund 3 ms).
   Neue Kinder bekommen ihre Lage einmal beim Einhängen. */
export function statisch(g) {
  if (g.userData.statisch) return g; g.userData.statisch = true; const add = g.add, voll = THREE.Object3D.prototype.updateMatrixWorld;
  g.updateMatrixWorld = function () { if (this.userData.lage) { this.userData.lage = false; voll.call(this, true); } };
  g.add = function (...k) { add.apply(this, k); let p = this; while (p) { if (p.matrixAutoUpdate) p.updateMatrix(); p = p.parent; } p = this; const L = []; while (p) { L.push(p); p = p.parent; } for (let i = L.length - 1; i >= 0; i--) { if (L[i].parent) L[i].matrixWorld.multiplyMatrices(L[i].parent.matrixWorld, L[i].matrix); else L[i].matrixWorld.copy(L[i].matrix); } k.forEach((q) => { if (q.userData.statisch) q.userData.lage = true; q.updateMatrixWorld(true); }); return this; };
  g.userData.lage = true; return g;
}

const WART = 220;   /* ms Ruhe, bevor ein Quadrat neu zusammengefasst wird */
export class Buendel {
  constructor(parent, G) { this.g = new THREE.Group(); this.g.name = "buendel"; statisch(this.g); parent.add(this.g); this.G = G; this.S = new Map(); this.neu = new Set(); }
  rein(m, x, z, sofort) {
    if (m.userData.bu) return; const a = Math.floor(x / this.G), b = Math.floor(z / this.G), k = a + "," + b; let S = this.S.get(k); if (!S) this.S.set(k, (S = { k: k, L: new Set(), M: [], t: 0 }));
    S.L.add(m); m.userData.bu = S; m.visible = !!sofort; S.t = performance.now(); this.neu.add(S);
  }
  raus(m) { const S = m.userData.bu; if (!S) return; S.L.delete(m); m.userData.bu = null; m.visible = false; S.t = performance.now(); this.neu.add(S); }
  /* jedes Bild: höchstens ms Rechenzeit */
  pflege(ms) { if (!this.neu.size) return; const t0 = performance.now(); for (const S of this.neu) { if (t0 - S.t < WART) continue; this.neu.delete(S); this.bau(S); if (performance.now() - t0 > ms) break; } }
  bau(S) {
    S.M.forEach((m) => { this.g.remove(m); m.dispose(); }); S.M = []; if (!S.L.size) { this.S.delete(S.k); return; }
    const by = new Map(); S.L.forEach((m) => { const k = m.geometry.id + "|" + m.material.id + "|" + (m.castShadow ? 1 : 0), l = by.get(k); if (l) l.push(m); else by.set(k, [m]); });
    by.forEach((l) => {
      if (l.length === 1) { l[0].visible = true; return; } let n = 0; l.forEach((m) => { n += m.count; }); const A = new Float32Array(n * 16); let o = 0; const sp = new THREE.Sphere(); let da = false;
      l.forEach((m) => { A.set(m.count * 16 === m.instanceMatrix.array.length ? m.instanceMatrix.array : m.instanceMatrix.array.subarray(0, m.count * 16), o); o += m.count * 16; if (!m.boundingSphere) m.computeBoundingSphere(); if (da) sp.union(m.boundingSphere); else { sp.copy(m.boundingSphere); da = true; } m.visible = false; });
      const M = new THREE.InstancedMesh(l[0].geometry, l[0].material, 0); M.instanceMatrix = new THREE.InstancedBufferAttribute(A, 16); M.count = n; M.boundingSphere = sp; M.castShadow = l[0].castShadow; M.receiveShadow = true; M.userData.bund = true; this.g.add(M); S.M.push(M);
    });
  }
  leeren() { this.S.forEach((S) => { S.M.forEach((m) => { this.g.remove(m); m.dispose(); }); S.L.forEach((m) => { m.userData.bu = null; }); }); this.S.clear(); this.neu.clear(); }
}
