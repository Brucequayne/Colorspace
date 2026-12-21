// ===== avatar.js · Sichtbare Spielfigur (Test-Dummy aus PolyRunner) mit Waffe, Namensschild und Trefferzonen =====
// Für Gegner im Online-Spiel, Trainings-Dummies und die eigene Figur im Replay. Die Animation kommt aus runner.js (gleiche Zustände wie die Bewegung).
// Zustand übers Netz: packAnim/unpackAnim (Zahlenliste statt Objekt, Vektoren nur bei Klettern/Hängen).
import * as THREE from "three";
import { Runner } from "riv/runner.js";
import { buildModel } from "riv/weapons.js";
import { clamp } from "riv/core.js";

export const MODES = ["idle", "run", "crouch", "air", "slide", "wallrun", "climb", "hang", "vault", "pullup", "roll", "stun", "getup", "impact", "broken"];
const N = ["speed", "vy", "acc", "lat", "twist", "moveRel", "wallSide", "land", "wallJump", "airT", "fall", "slideSide", "slideT", "jumpId", "up", "down", "rough", "stepH", "stepId", "lag"];
const B = ["back", "turning", "braking", "sprint", "airSlide", "jumpBoth", "grounded"];
const r3 = (v) => Math.round(v * 1000) / 1000;
function vec(o) { if (!o) return o; if (o.isVector3) return [r3(o.x), r3(o.y), r3(o.z)]; const c = {}; for (const k in o) { const v = o[k]; c[k] = v && v.isVector3 ? { v: [r3(v.x), r3(v.y), r3(v.z)] } : typeof v === "number" ? r3(v) : v; } return c; }
function unvec(o) { if (!o) return o; const c = {}; for (const k in o) { const v = o[k]; c[k] = v && v.v ? new THREE.Vector3(v.v[0], v.v[1], v.v[2]) : v; } return c; }
export function packAnim(s) {
  const a = [MODES.indexOf(s.mode)];
  N.forEach((k) => a.push(r3(+s[k] || 0)));
  let bits = 0; B.forEach((k, i) => { if (s[k]) bits |= 1 << i; }); a.push(bits);
  a.push(s.climb ? vec(s.climb) : 0, s.hang ? vec(s.hang) : 0, s.climbUp ? vec(s.climbUp) : 0, s.brush ? { n: [r3(s.brush.n.x), r3(s.brush.n.y), r3(s.brush.n.z)], side: s.brush.side } : 0, s.hop ? vec(s.hop) : 0);
  return a;
}
export function unpackAnim(a) {
  const s = { mode: MODES[a[0]] || "idle" };
  N.forEach((k, i) => { s[k] = a[1 + i]; });
  const bits = a[1 + N.length]; B.forEach((k, i) => { s[k] = !!(bits & (1 << i)); });
  const o = 2 + N.length;
  s.climb = a[o] ? unvec(a[o]) : null; s.hang = a[o + 1] ? unvec(a[o + 1]) : null; s.climbUp = a[o + 2] ? unvec(a[o + 2]) : null;
  s.brush = a[o + 3] ? { n: new THREE.Vector3(a[o + 3].n[0], a[o + 3].n[1], a[o + 3].n[2]), side: a[o + 3].side } : null; s.hop = a[o + 4] ? unvec(a[o + 4]) : null;
  s.getup = null; s.rollK = 0; s.impactK = 0; s.stunK = null; s.breakVel = new THREE.Vector3(); s.chain = 0; s.lmb = false;
  return s;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();
function nameSprite(name, col) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d");
  g.font = "700 30px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "rgba(14,15,17,0.6)"; const w = Math.min(250, g.measureText(name).width + 28); g.fillRect(128 - w / 2, 10, w, 44);
  g.fillStyle = col; g.fillRect(128 - w / 2, 50, w, 4); g.fillStyle = "#fff"; g.fillText(name, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false })); s.scale.set(1.0, 0.25, 1); s.renderOrder = 30; s.userData.noProbe = true;
  return s;
}
// Abstand Strahl ↔ Strecke (Kapsel): kleinster Abstand und Strahl-Parameter
function rayCapsule(o, d, a, b, r) {
  const ba = _v.copy(b).sub(a), oa = _w.copy(o).sub(a);
  const baba = ba.dot(ba), bard = ba.dot(d), baoa = ba.dot(oa), rdoa = d.dot(oa), oaoa = oa.dot(oa);
  let A = baba - bard * bard, Bq = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = Bq * Bq - A * C;
  if (h >= 0) {
    const t = (-Bq - Math.sqrt(h)) / A, y = baoa + t * bard;
    if (y > 0 && y < baba && t > 0) return t;
    const oc = y <= 0 ? oa : _w.copy(o).sub(b), bb = d.dot(oc), cc = oc.dot(oc) - r * r, hh = bb * bb - cc;
    if (hh > 0) { const tt = -bb - Math.sqrt(hh); if (tt > 0) return tt; }
  }
  return -1;
}
function raySphere(o, d, c, r) { const oc = _v.copy(o).sub(c), b = oc.dot(d), cc = oc.dot(oc) - r * r, h = b * b - cc; if (h < 0) return -1; const t = -b - Math.sqrt(h); return t > 0 ? t : -1; }

export class Avatar {
  constructor(scene, world, o) {
    this.id = o.id; this.name = o.name || "?"; this.color = o.color || "#E8622C"; this.scene = scene;
    this.runner = new Runner(scene, this.color); this.runner.world = world;
    this.runner.root.traverse((x) => { x.userData.noProbe = true; });
    this.runner.root.userData.noProbe = true;
    this.gun = null; this.setWeapon(o.weapon || null);
    this.label = o.label === false ? null : nameSprite(this.name, this.color); if (this.label) scene.add(this.label);
    this.pos = new THREE.Vector3(); this.yaw = 0; this.aimYaw = 0; this.pitch = 0; this.flashT = 0; this.alive = true; this.s = { mode: "idle", speed: 0 };
    this.bones = {};
  }
  setWeapon(def) {
    if (this.gun) { this.runner.root.remove(this.gun); this.gun.traverse((x) => { if (x.geometry) x.geometry.dispose(); }); this.gun = null; }
    this.wdef = def; if (!def) return;
    this.gun = buildModel(def); this.gun.scale.setScalar(1.0); this.runner.root.add(this.gun);
  }
  setVisible(v) { this.runner.setVisible(v); if (this.label) this.label.visible = v; }
  // pos = Füße, bodyYaw = Hüfte (Bewegung), aimYaw/pitch = Blick, s = Animationszustand
  update(dt, pos, bodyYaw, aimYaw, pitch, s, ads) {
    this.pos.copy(pos); this.yaw = bodyYaw; this.aimYaw = aimYaw; this.pitch = pitch; this.s = s;
    const R = this.runner;
    R.place(pos, bodyYaw); R.update(dt, s);
    R.root.updateMatrixWorld(true);
    // Waffe vor der Brust in Blickrichtung, Hände per IK an Griff und Vorderschaft (nicht beim Klettern/Hängen)
    const busy = s.mode === "hang" || s.mode === "vault" || s.mode === "pullup" || s.mode === "climb" || s.mode === "broken";
    if (this.gun) {
      this.gun.visible = !busy;
      if (!busy) {
        const chest = R.b.Chest.getWorldPosition(new THREE.Vector3()), f = new THREE.Vector3(Math.sin(aimYaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(aimYaw) * Math.cos(pitch));
        const right = new THREE.Vector3(-Math.cos(aimYaw), 0, Math.sin(aimYaw));
        const gp = chest.clone().addScaledVector(f, ads ? 0.42 : 0.36).addScaledVector(right, ads ? 0.02 : 0.08); gp.y += ads ? 0.18 : 0.06;
        // in lokale Koordinaten der Wurzel
        const inv = new THREE.Matrix4().copy(R.root.matrixWorld).invert(), lp = gp.clone().applyMatrix4(inv);
        this.gun.position.copy(lp);
        const lookQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, aimYaw + Math.PI, 0, "YXZ")), rootQ = R.root.getWorldQuaternion(new THREE.Quaternion()).invert();
        this.gun.quaternion.copy(rootQ.multiply(lookQ));
        this.gun.updateMatrixWorld(true);
        const grip = new THREE.Vector3(0, -0.02, 0.0).applyMatrix4(this.gun.matrixWorld), fore = new THREE.Vector3(0, 0.0, this.wdef && this.wdef.cls === "smg" ? -0.2 : 0.02).applyMatrix4(this.gun.matrixWorld);
        const pole = new THREE.Vector3(0, -1, 0).addScaledVector(right, 0.6);
        R.armIK("Right", grip, pole, 1); R.armIK("Left", fore.addScaledVector(right, this.wdef && this.wdef.cls === "smg" ? 0 : -0.02), new THREE.Vector3(0, -1, 0).addScaledVector(right, -0.6), 1);
      }
    }
    if (this.label) { const h = R.b.Head.getWorldPosition(_v); this.label.position.set(h.x, h.y + 0.42, h.z); }
    if (this.flashT > 0) { this.flashT -= dt; const k = Math.max(0, this.flashT / 0.12); R.mat.emissive.setRGB(k * 0.9, k * 0.25, k * 0.1); }
  }
  hitFlash() { this.flashT = 0.12; }
  // Treffer: Kopf (Kugel), Rumpf, Beine, Arme (Kapseln) aus den Knochen der aktuellen Haltung. Gibt { t, head } oder null.
  hitTest(o, d, far) {
    if (!this.alive || !this.runner.root.visible) return null;
    const b = this.runner.b, P = (n) => b[n].getWorldPosition(new THREE.Vector3());
    // grober Test gegen eine Kugel um die Figur
    const c = this.pos.clone(); c.y += 0.9; if (raySphere(o, d, c, 1.4) < 0 && c.distanceTo(o) > 1.4) return null;
    let best = null;
    const test = (t, head) => { if (t > 0 && t < far && (!best || t < best.t)) best = { t: t, head: head }; };
    const head = P("Head").add(new THREE.Vector3(0, 0.1, 0).applyQuaternion(b.Head.getWorldQuaternion(_q)));
    test(raySphere(o, d, head, 0.16), true);
    test(rayCapsule(o, d, P("Hips"), P("Neck"), 0.2), false);
    ["Left", "Right"].forEach((s) => { test(rayCapsule(o, d, P(s + "UpperLeg"), P(s + "LowerLeg"), 0.11), false); test(rayCapsule(o, d, P(s + "LowerLeg"), P(s + "Foot"), 0.09), false); test(rayCapsule(o, d, P(s + "UpperArm"), P(s + "Hand"), 0.08), false); });
    return best;
  }
  headPos() { return this.runner.b.Head.getWorldPosition(new THREE.Vector3()); }
  dispose() {
    this.scene.remove(this.runner.root);
    this.runner.root.traverse((x) => { if (x.geometry) x.geometry.dispose(); });
    this.runner.mat.dispose(); this.runner.dark.dispose();
    if (this.label) { this.scene.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose(); }
  }
}
