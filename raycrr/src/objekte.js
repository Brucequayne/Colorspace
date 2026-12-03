// ===== objekte.js · Objekte auf der Map (seit v0.19): Straßenlaternen und später weitere Assets =====
// Ein Asset in OBJEKTE: n = Name, col = Kollisionsradius (m, 0 = keine), build() = THREE.Group (vorne = +z).
// Später kommen auch FBX-Modelle von Noah dazu (three/addons/loaders/FBXLoader.js liegt in polyracer/lib/addons/):
// dann build() durch ein geladenes, skaliertes und eingefärbtes Modell ersetzen.
// Map-Eintrag: { k: Asset, x, z, y (Bodenhöhe), a (Drehung in Grad) } – gespeichert in der Map (raycrr-scene-v1 → objs).
import * as THREE from "three";
import { L2, tl } from "rc/core.js";
import { part, merge, M } from "rc/models.js";
import { fbxGeo } from "rc/fbxdaten.js";
import { SPIELAUTOS, lackiert } from "rc/spielautos.js";
import { carAusModell } from "rc/carmesh.js";
import { normCar, mountOf } from "rc/car.js";

const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const LIGHT = new THREE.MeshBasicMaterial({ color: 0xFFE6A8 });   // Leuchtfläche (unbeleuchtet hell)

// Noahs Blender-Modelle (seit v0.25, fbxdaten.js): vorne = +z, mit „zur Straße drehen“ zeigt die Vorderseite zur Straße.
// cols = Kollisionskreise [dx, dz, Radius] relativ zum Objekt (werden mitgedreht), für lange Objekte statt eines Kreises.
function fbxObj(k) { return () => { const g = new THREE.Group(), m = new THREE.Mesh(fbxGeo(k), MAT); m.geometry.computeVertexNormals(); m.castShadow = true; m.receiveShadow = true; g.add(m); return g; }; }
const reihe = (w, z, r) => { const n = Math.max(2, Math.ceil(w / (r * 1.6))), out = []; for (let i = 0; i < n; i++) out.push([-w / 2 + r + (w - 2 * r) * i / (n - 1), z, r]); return out; };

export const OBJEKTE = {
  laterne: {
    n: L2("Straßenlaterne", "Street lamp"), col: 0.16,
    // Mast 5,6 m mit Ausleger nach vorne (+z, zur Straße), Leuchte mit heller Unterseite
    build() {
      const C = "#3A3F44", C2 = "#4A5055", g = new THREE.Group();
      const body = merge([
        part(new THREE.CylinderGeometry(0.2, 0.24, 0.45, 8), C, M(0, 0.225, 0, 1)),
        part(new THREE.CylinderGeometry(0.06, 0.085, 5.4, 8), C2, M(0, 2.9, 0, 1)),
        part(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), C, M(0, 1.1, 0, 1)),
        part(new THREE.BoxGeometry(0.07, 0.07, 1.45), C2, M(0, 5.62, 0.68, 1)),
        part(new THREE.BoxGeometry(0.05, 0.05, 0.75), C2, new THREE.Matrix4().makeTranslation(0, 5.35, 0.3).multiply(new THREE.Matrix4().makeRotationX(-0.75))),
        part(new THREE.BoxGeometry(0.34, 0.12, 0.62), C, M(0, 5.6, 1.45, 1)),
        part(new THREE.BoxGeometry(0.3, 0.04, 0.56), C2, M(0, 5.67, 1.45, 1))
      ]);
      const m = new THREE.Mesh(body, MAT); m.castShadow = true; m.receiveShadow = true; g.add(m);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.5), LIGHT); l.position.set(0, 5.535, 1.45); g.add(l);
      return g;
    }
  }
};
Object.assign(OBJEKTE, {
  bushaltestelle: { n: L2("Bushaltestelle", "Bus stop"), cols: reihe(5.0, -0.6, 0.18).concat([[-2.45, 0.55, 0.12], [2.45, 0.55, 0.12]]), build: fbxObj("bushaltestelle") },
  hotdog: { n: L2("Hotdog-Stand", "Hot dog stand"), col: 0.75, build: fbxObj("hotdog") },
  atm: { n: L2("Geldautomat", "Cash machine"), col: 0.45, build: fbxObj("atm") },
  hydrant: { n: L2("Hydrant", "Hydrant"), col: 0.2, build: fbxObj("hydrant") },
  container: { n: L2("Müllcontainer", "Dumpster"), cols: reihe(2.0, 0, 0.52), build: fbxObj("container") },
  betonsperre: { n: L2("Betonsperre", "Concrete barrier"), cols: reihe(2.0, 0, 0.4), build: fbxObj("betonsperre") }
});
/* Autos aus spielautos.js (seit v0.31.2): Schlüssel "auto-<id>", Map-Eintrag e.l = Lackfarbe (Index). Stehen still, wie im Stand eingefedert. */
SPIELAUTOS.forEach((a) => {
  const d0 = a.def, L = (d0.size && d0.size[2]) || 4, B = (d0.size && d0.size[0]) || 1.8, r = B / 2 * 0.95, n = Math.max(2, Math.ceil(L / r / 1.3)), cols = [];
  for (let i = 0; i < n; i++) cols.push([0, -L / 2 + r + (L - 2 * r) * i / (n - 1), r]);
  OBJEKTE["auto-" + a.id] = { n: L2(d0.name, d0.name), auto: a.id, cols: cols, build(e, world) { return autoModell(a, e ? e.l : 0, world); } };
});
export function autoModell(a, lack, world) {
  const g = new THREE.Group(), d = normCar(lackiert(a, lack || 0)), rn = world && world.engine && world.engine.renderer;
  if (!d.mdl || !rn) { const m = new THREE.Mesh(new THREE.BoxGeometry(d.size[0], d.size[1], d.size[2]), new THREE.MeshLambertMaterial({ color: d.color })); m.position.y = d.size[1] / 2 + 0.3; g.add(m); return g; }
  const c = carAusModell(d, rn), h = d.R + d.rest * 0.25 - mountOf(d);   /* Fahrzeugmitte über dem Boden im Stand (Feder zu 75 % eingefedert) */
  c.group.position.y = h; c.wheels.forEach((w, i) => { const q = d.wheels[i]; w.pivot.position.set(q[0], mountOf(d) - d.rest * 0.25, q[1]); });
  c.group.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  g.add(c.group); return g;
}
/* Auto auf den nächsten Anker eines Autohauses (Rampe/Stellplatz) einrasten, wenn näher als 3 m. Gibt true zurück, wenn eingerastet. */
export function einrasten(world, e) {
  if (!istAuto(e.k)) return false; let best = null, bd = 3;
  world.houses.forEach((h) => { if (!h.anker) return; h.anker(false).forEach((q) => { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; best = q; } }); });
  if (!best) { e.p = 0; return false; }
  e.x = best.x; e.z = best.z; e.y = best.y; e.a = Math.round(best.a * 10) / 10; e.p = best.p || 0; return true;
}
export const istAuto = (k) => !!(OBJEKTE[k] && OBJEKTE[k].auto);
export const objName = (k) => (OBJEKTE[k] ? tl(OBJEKTE[k].n) : k);

export class Objekte {
  constructor(world) { this.world = world; this.group = new THREE.Group(); this.list = []; }
  // Objekt in die Welt setzen (e = Map-Eintrag), gibt { e, root } zurück
  add(e) {
    const A = OBJEKTE[e.k]; if (!A) return null;
    const o = { e: e, root: A.build(e, this.world) }; this.place(o); this.group.add(o.root); this.list.push(o); return o;
  }
  place(o) { const e = o.e; o.root.position.set(e.x, e.y, e.z); o.root.rotation.order = "YXZ"; o.root.rotation.set(-(e.p || 0) * Math.PI / 180, (e.a || 0) * Math.PI / 180, 0); o.root.updateMatrixWorld(true); }   /* p = Neigung nach vorne oben (Rampe im Autohaus) */
  neu(o) { const i = this.list.indexOf(o); if (i < 0) return; this.group.remove(o.root); o.root = OBJEKTE[o.e.k].build(o.e, this.world); this.place(o); this.group.add(o.root); }   /* nach Änderung (z. B. Lackfarbe) neu bauen */
  remove(o) { const i = this.list.indexOf(o); if (i < 0) return; this.list.splice(i, 1); this.group.remove(o.root); if (!istAuto(o.e.k)) o.root.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }   /* Auto-Geometrien liegen im Zwischenspeicher von carmesh.js */
  clear() { this.list.slice().forEach((o) => this.remove(o)); }
  at(x, z, r) { let best = null, bd = r || 1; for (const o of this.list) { const d = Math.hypot(o.e.x - x, o.e.z - z); if (d < bd) { bd = d; best = o; } } return best; }
  // Kollision: Kreise (x, z, Radius) in der Nähe
  near(x, z, R, cb) {
    for (const o of this.list) {
      const A = OBJEKTE[o.e.k] || {};
      if (A.cols) {   // mehrere Kreise (seit v0.25), mit dem Objekt gedreht (rotation.y = a)
        if (Math.abs(o.e.x - x) > R + 3 || Math.abs(o.e.z - z) > R + 3) continue;
        const a = (o.e.a || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        A.cols.forEach((q) => cb(o.e.x + q[0] * ca + q[1] * sa, o.e.z - q[0] * sa + q[1] * ca, q[2]));
        continue;
      }
      const c = A.col; if (!c) continue; if (Math.abs(o.e.x - x) < R && Math.abs(o.e.z - z) < R) cb(o.e.x, o.e.z, c);
    }
  }
  // Bodenhöhe eines Objekts: Straße/Gehweg, sonst Gelände
  groundY(x, z) { return this.world.ground(x, z, {}).h; }
  // Drehung, damit der Ausleger zur nächsten Straße zeigt (null = keine Straße in der Nähe)
  faceRoad(x, z, R) {
    let best = null, bd = R || 9;
    for (const r of this.world.roads) { if (r.S.length < 2) continue; const q = r.nearest(x, z); if (!q) continue; const d = Math.abs(q.d); if (d < bd) { bd = d; best = q; } }
    return best ? Math.atan2(best.cx - x, best.cz - z) * 180 / Math.PI : null;
  }
  toJSON() { return this.list.filter((o) => !o.e.temp).map((o) => ({ k: o.e.k, x: Math.round(o.e.x * 100) / 100, z: Math.round(o.e.z * 100) / 100, y: Math.round(o.e.y * 100) / 100, a: Math.round((o.e.a || 0) * 10) / 10, l: o.e.l || undefined, p: o.e.p || undefined }));   /* temp = geparktes eigenes Auto im Spiel, nicht in der Map */ }
  fromJSON(a) { this.clear(); (Array.isArray(a) ? a : []).forEach((e) => { if (OBJEKTE[e.k]) this.add(Object.assign({}, e)); }); }
}
