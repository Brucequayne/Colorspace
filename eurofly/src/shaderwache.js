// ===== shaderwache.js · Kein Standbild durch Shader (seit Euro Flight Simulator v0.72) =====
// Jedes Material braucht ein Programm auf der Grafikkarte. Das Übersetzen dauert unter Windows 0,1 bis mehrere Sekunden. Zeichnet das Spiel etwas, dessen Programm noch nicht fertig ist,
// steht das Bild so lange. Diese Wache sitzt vor renderer.renderBufferDirect:
//  · Im Spiel (an): Taucht in der Welt ein ganz neues Material auf (Gebäude wird nachgeladen, neue Pflanzenart …), lässt sie es im Hintergrund übersetzen und zeigt das Objekt erst, wenn es fertig ist.
//    Gibt es das Programm schon (häufigster Fall), wird das Bild gleich noch einmal gezeichnet, nichts flackert.
//  · Im Ladebild (trocken): Probebilder, bei denen alles Unfertige ausgelassen und gemerkt wird, auch Schatten, Wolken, Spiegelung und Nachbearbeitung. Das Ladebild wartet, bis alles fertig ist.
import * as THREE from "three";

const PRO_BILD = 8;
export class ShaderWache {
  constructor(engine) {
    const r = engine.renderer, me = this, orig = r.renderBufferDirect; this.E = engine; this.r = r; this.an = false; this.L = new Map(); this.V = new WeakMap(); this.zahl = 0; this.lauf = false; r._trocken = false;
    this.kann = r.extensions.has("KHR_parallel_shader_compile"); this.leer = new THREE.Scene();
    r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) { if (me.kann && (r._trocken || (me.an && scene === engine.scene && !scene.overrideMaterial)) && !me.darf(cam, scene, mat, obj)) return; orig.call(r, cam, scene, geo, mat, obj, group); };
  }
  /* Programm schon benutzbar? Je Material zählt auch die Art des Objekts (Instanzen, Bewegung) und das Ziel: daraus macht three.js verschiedene Programme */
  darf(cam, scene, m, o) {
    const rt = this.r.getRenderTarget(), inst = o.isInstancedMesh === true, ic = inst && o.instanceColor !== null, haut = o.isSkinnedMesh === true, fog = scene && m.fog ? scene.fog : null, k = (inst ? 1 : 0) + (ic ? 2 : 0) + (haut ? 4 : 0) + (rt ? 0 : 8) + (fog ? 16 : 0);
    let v = this.V.get(m); if (v && v[k] === true) return true; if (!v) this.V.set(m, (v = {}));
    let p = v[k]; if (!p) { const q = this.r.properties.get(m); if (q.currentProgram && q.instancing === inst && (!inst || !!q.instancingColor === ic) && !!q.skinning === haut && (q.outputColorSpace === undefined || (q.outputColorSpace === THREE.LinearSRGBColorSpace) === !!rt)) p = v[k] = q.currentProgram; }
    if (p) { if (!p.isReady || p.isReady()) { v[k] = true; return true; } return false; }
    let e = this.L.get(m); if (!e) { if (scene === this.E.scene && this.E.style && this.E.style.aktiv()) this.E.style.einer(o, m); this.L.set(m, (e = {})); } if (!e[k]) e[k] = { o: o, scene: scene, cam: cam, rt: rt, fog: fog }; return false;
  }
  /* nach dem Bild: gemerkte Materialien übersetzen lassen, mit demselben Ziel wie beim Zeichnen. Gibt die Programme zurück, die noch laufen */
  nach(max) {
    const aus = []; if (!this.L.size) return aus; const r = this.r, alt = r.getRenderTarget(); let n = 0;
    for (const [m, e] of this.L) {
      if (max && n >= max) break; this.L.delete(m);
      for (const k in e) {
        const q = e[k], S = q.scene || this.leer, W = { traverseVisible() {}, traverse(f) { const a = q.o.material; q.o.material = m; try { f(q.o); } finally { q.o.material = a; } } }, fog = S.fog, v = this.V.get(m); n++;
        try { r.setRenderTarget(q.rt); S.fog = q.fog; r.compile(W, q.cam, S); const p = r.properties.get(m).currentProgram; if (p) { v[k] = p; if (!p.isReady()) aus.push(p); } else v[k] = true; } catch (er) { v[k] = true; console.warn("Shader vorbereiten", er); } finally { S.fog = fog; }
      }
    }
    this.zahl += n; r.setRenderTarget(alt); return aus;
  }
  /* im Spiel nach jedem Bild (engine.js). true = alles war schon da, das Bild kann sofort vollständig gezeichnet werden */
  spiel() { if (this.r._trocken || !this.an || !this.L.size) return false; const war = this.L.size; return !this.nach(PRO_BILD).length && war <= PRO_BILD; }
  /* Probebild: zeichnet nur, was fertig ist, und gibt die Programme zurück, die dafür noch fehlen */
  probe(zeichnen) { const r = this.r; if (!this.kann) return []; r._trocken = true; try { zeichnen(); } finally { r._trocken = false; } return this.nach(); }
}
