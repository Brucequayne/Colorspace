// ===== gunrig.js · Physische Waffe (seit v0.2, Vorbild TABG) =====
// Die Waffe ist ein Gegenstand in der Welt, gehalten von der Figur: Sie folgt dem Blick mit Trägheit (Feder), stößt an Wände und
// Kanten, wird dann zurückgezogen und abgeknickt (hoch, zur Seite oder runter) und richtet sich wieder gerade aus, sobald Platz ist.
// Geschossen wird immer aus der echten Mündung entlang des echten Laufs.
// Waffen-Koordinaten (wie die Modelle): Ursprung = Griff (rechte Hand), Lauf zeigt nach −Z, oben = +Y, Meter.
import * as THREE from "three";
import { clamp, lerp } from "riv/core.js";

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
// Kennpunkte der Platzhalter-Modelle (siehe weapons.js buildModel)
const BOX = {
  pistol: { muzzle: [0, 0.06, -0.17], sight: [0, 0.099, 0.03], fore: [-0.03, -0.03, 0.03], back: 0.045 },
  smg: { muzzle: [0, 0.06, -0.43], sight: [0, 0.112, -0.02], fore: [0, -0.005, -0.23], back: 0.2 }
};
// Rig einer Waffe: Mündung, Visierpunkt, Stützhand, Länge hinter dem Griff (Schaft) und die Haltepunkte vor der Kamera
export const HOLD = { x: 0, y: 0, z: 0, roll: 0, ads: 0 };
export function holdOf(w) { const h = (w && w.hold) || {}, o = {}; for (const k in HOLD) { const v = +h[k]; o[k] = isFinite(v) ? v : 0; } return o; }
export function rigOf(w) {
  if (w && w._rig) return w._rig;
  let R;
  if (w && w.glb && w.rig && w.rig.d) { const d = w.rig.d; R = { muzzle: V(d.mz), sight: V(d.sv), fore: d.fz ? V(d.fz) : null, back: Math.max(0, d.back || 0) }; }
  else { const b = BOX[w && w.cls === "smg" ? "smg" : "pistol"]; R = { muzzle: V(b.muzzle), sight: V(b.sight), fore: V(b.fore), back: b.back }; }
  const stock = R.back > 0.1;
  R.front = Math.max(0.05, -R.muzzle.z);
  R.hip = stock ? new THREE.Vector3(0.15, -0.21, -0.3) : new THREE.Vector3(0.16, -0.2, -0.42);
  R.ads = new THREE.Vector3(0, -R.sight.y, -(stock ? clamp(R.back + 0.07, 0.22, 0.42) : 0.34) - Math.max(0, R.sight.z));
  // Haltung je Waffe (Waffen-Editor, seit v0.21): Versatz in cm (Seite, Höhe, Abstand), Verkanten in Grad, Visier-Abstand in cm
  const H = holdOf(w);
  R.hip.x += H.x / 100; R.hip.y += H.y / 100; R.hip.z -= H.z / 100; R.ads.z -= H.ads / 100;
  R.roll = H.roll * Math.PI / 180;
  if (w) Object.defineProperty(w, "_rig", { value: R, enumerable: false, configurable: true });
  return R;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const FWD = new THREE.Vector3(0, 0, -1), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
// Suchreihenfolge beim Abknicken: hoch (wie in TABG), zur Seite nach innen, runter
const TRY = [[X, 1], [Y, 1], [X, -1]];

export class GunRig {
  constructor(world) {
    this.world = world; this.q = new THREE.Quaternion(); this.w = new THREE.Vector3(); this.grip = new THREE.Vector3(); this.init = false;
    this.ret = 0; this.retT = 0; this.defAx = new THREE.Vector3(1, 0, 0); this.defA = 0; this.defT = 0; this.colT = 0; this.block = 0;
    this.muzzle = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 0, -1); this.start = new THREE.Vector3(); this.qT = new THREE.Quaternion();
  }
  reset() { this.init = false; this.w.set(0, 0, 0); this.ret = 0; this.defA = 0; }
  // eye: Augenpunkt (Welt) · yaw/pitch: Blick · ads 0..1 · rig: rigOf(w) · o: { pos: Versatz (Kamera-Raum), rot: [rx,ry,rz] Zusatz-Drehung, stiff: 0..1 (Handhabung), kick: Rückstoß-Zurückschieben (m) }
  update(dt, eye, yaw, pitch, ads, rig, o) {
    o = o || {}; dt = Math.min(dt, 0.05);
    const qAim = _q.setFromEuler(_e.set(pitch, yaw + Math.PI, 0, "YXZ")), s = ads * ads * (3 - 2 * ads);
    const p = _a.copy(rig.hip).lerp(rig.ads, s); if (o.pos) p.add(o.pos);
    const gripT = _b.copy(p).applyQuaternion(qAim).add(eye);
    const qT = this.qT.copy(qAim);
    // Einschießen: Lauf zielt auf den Punkt unter dem Fadenkreuz (sonst trifft die Hüftwaffe immer daneben, weil sie seitlich hängt)
    if (o.conv) { const dw = o.conv.clone().sub(gripT); if (dw.lengthSq() > 1) { dw.normalize(); const fa = FWD.clone().applyQuaternion(qAim), ang = fa.angleTo(dw);
      if (ang > 1e-4) { const qd = new THREE.Quaternion().setFromUnitVectors(fa, dw); if (ang > 0.21) qd.slerp(new THREE.Quaternion(), 1 - 0.21 / ang); qT.premultiply(qd); } } }
    if (o.rot) qT.multiply(_q2.setFromEuler(_e.set(o.rot[0], o.rot[1], o.rot[2], "YXZ")));
    if (rig.roll) qT.multiply(_q2.setFromEuler(_e.set(0, 0, rig.roll * (1 - s), "YXZ")));   // Verkanten: nur aus der Hüfte
    const dT = _c.copy(FWD).applyQuaternion(qT);
    // --- Kollision (30×/s): Lauf vom Körper (Augentiefe neben dem Kopf) bis zur Mündung frei? ---
    this.colT -= dt;
    if (this.colT <= 0 && this.world) {
      this.colT = 1 / 30;
      const P0 = new THREE.Vector3(p.x, p.y, 0).applyQuaternion(qAim).add(eye);
      const depth = Math.max(0.05, gripT.clone().sub(P0).dot(dT)), need = depth + rig.front + 0.04;
      const h = this.world.ray(P0, dT, need, false), push = h ? need - h.distance : 0;
      const maxRet = Math.max(0, depth - 0.12);
      this.retT = Math.min(push, maxRet);
      let ang = 0, ax = null;
      if (push > maxRet + 0.01) {
        // Abknicken: kleinster Winkel, bei dem der Lauf (zurückgezogen) frei ist
        const len = depth - maxRet + rig.front + 0.04, d2 = new THREE.Vector3(), axW = new THREE.Vector3();
        search: for (let a = 10; a <= 90; a += 10) {
          for (const [A, sg] of TRY) {
            axW.copy(A).applyQuaternion(qT).multiplyScalar(sg);
            d2.copy(dT).applyAxisAngle(axW, a * Math.PI / 180);
            if (!this.world.ray(P0, d2, len, false)) { ang = a; ax = axW.clone(); break search; }
          }
        }
        if (!ax) { ang = 90; ax = new THREE.Vector3(1, 0, 0).applyQuaternion(qT); }
        // etwas mehr als nötig, damit die Mündung nicht an der Kante kratzt
        ang = Math.min(95, ang + 4);
      }
      if (ax) { this.defAx.copy(ax); this.defT = ang * Math.PI / 180; } else this.defT = 0;
      this.block = clamp(push / Math.max(0.1, depth + rig.front), 0, 1);
    }
    // --- Zurückziehen / Abknicken: schnell weg von der Wand, langsamer wieder gerade ---
    this.ret += (this.retT - this.ret) * (1 - Math.exp(-(this.retT > this.ret ? 40 : 11) * dt));
    this.defA += (this.defT - this.defA) * (1 - Math.exp(-(this.defT > this.defA ? 30 : 9) * dt));
    const qGoal = _q2.setFromAxisAngle(this.defAx, this.defA).multiply(qT);
    // --- Trägheit: Drehfeder zur Zielhaltung (Handhabung = Steifigkeit) ---
    if (!this.init) { this.q.copy(qGoal); this.w.set(0, 0, 0); this.init = true; }
    else {
      const err = qGoal.clone().multiply(this.q.clone().invert()); if (err.w < 0) { err.x = -err.x; err.y = -err.y; err.z = -err.z; err.w = -err.w; }
      const sa = Math.sqrt(err.x * err.x + err.y * err.y + err.z * err.z), ang = 2 * Math.atan2(sa, err.w);
      const ev = sa > 1e-6 ? new THREE.Vector3(err.x / sa, err.y / sa, err.z / sa).multiplyScalar(ang) : new THREE.Vector3();
      const om = lerp(15, 30, clamp(o.stiff == null ? 0.7 : o.stiff, 0, 1)), z = 0.85;
      this.w.addScaledVector(ev, om * om * dt).multiplyScalar(Math.exp(-2 * z * om * dt));
      const wl = this.w.length(); if (wl > 1e-6) this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt));
      this.q.normalize();
      if (ang > 0.6) this.q.slerp(qGoal, 0.5);   // nie weit zurückbleiben (Teleport, Respawn)
    }
    // --- Ergebnis ---
    this.dir.copy(FWD).applyQuaternion(this.q);
    this.grip.copy(gripT).addScaledVector(this.dir, -(this.ret + (o.kick || 0)));
    this.muzzle.copy(rig.muzzle).applyQuaternion(this.q).add(this.grip);
    // Schuss-Start: Punkt auf der Laufachse in Augentiefe (alles zwischen Körper und Mündung wird so mit getroffen)
    const back = Math.max(0, this.muzzle.clone().sub(eye).dot(this.dir));
    this.start.copy(this.muzzle).addScaledVector(this.dir, -back);
    return this;
  }
  // Wohin zeigt der Lauf gerade? (für den Laufpunkt im HUD)
  aimPoint(far) { const h = this.world.ray(this.start, this.dir, far || 80, false); return this.start.clone().addScaledVector(this.dir, h ? h.distance : far || 80); }
  place(obj) { obj.position.copy(this.grip); obj.quaternion.copy(this.q); }
}
