// ===== avatar.js · Sichtbare Spielfigur (Test-Dummy aus PolyRunner) mit Waffe, Namensschild und Trefferzonen =====
// Für Gegner im Online-Spiel, Trainings-Dummies und die eigene Figur im Replay. Die Animation kommt aus runner.js (gleiche Zustände wie die Bewegung).
// Zustand übers Netz: packAnim/unpackAnim (Zahlenliste statt Objekt, Vektoren nur bei Klettern/Hängen).
import * as THREE from "three";
import { Runner } from "riv/runner.js";
import { buildModel } from "riv/weapons.js";
import { GunRig, rigOf } from "riv/gunrig.js";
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

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _c = new THREE.Vector3();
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

let INVIS = null;
export class Avatar {
  constructor(scene, world, o) {
    this.id = o.id; this.name = o.name || "?"; this.color = o.color || "#E8622C"; this.scene = scene; this.world = world;
    this.runner = new Runner(scene, this.color); this.runner.world = world;
    this.runner.root.traverse((x) => { x.userData.noProbe = true; });
    this.runner.root.userData.noProbe = true;
    this.rig = new GunRig(world); this.busyK = 0; this.adsK = 0; this.visible = true;
    this.gun = null; this.setWeapon(o.weapon || null);
    this.label = o.label === false ? null : nameSprite(this.name, this.color); if (this.label) scene.add(this.label);
    this.pos = new THREE.Vector3(); this.yaw = 0; this.aimYaw = 0; this.pitch = 0; this.flashT = 0; this.alive = true; this.s = { mode: "idle", speed: 0 };
    this.bones = {}; this.fp = false; if (o.fp) this.setFP(true);
  }
  // Waffe hängt seit v0.2 frei in der Welt (gunrig.js), die Hände greifen per IK an Griff und Stütze
  setWeapon(def) {
    if (this.gun) { this.scene.remove(this.gun); this.gun.traverse((x) => { if (x.geometry && !x.userData.shared) x.geometry.dispose(); }); this.gun = null; }
    this.wdef = def; this.rigD = def ? rigOf(def) : null; this.rig.reset(); if (!def) return;
    this.gun = buildModel(def); this.gun.userData.noProbe = true; this.gun.traverse((x) => { x.userData.noProbe = true; }); this.scene.add(this.gun); this.gun.visible = this.visible;
  }
  // Ego-Ansicht: Kopf und Hals für die Kamera unsichtbar (schreibt weder Farbe noch Tiefe), der Schatten bleibt
  setFP(on) {
    this.fp = !!on;
    ["Head", "Neck"].forEach((n) => this.runner.b[n].children.forEach((m) => {
      if (!m.isMesh) return; if (!m.userData.mat0) m.userData.mat0 = m.material;
      m.material = on ? (INVIS || (INVIS = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))) : m.userData.mat0;
    }));
  }
  setVisible(v) { this.visible = v; this.runner.setVisible(v); if (this.label) this.label.visible = v; if (this.gun) this.gun.visible = v; }
  // Augenpunkt aus dem Kopf-Knochen (vor die Stirn, in Blickrichtung)
  eyePos(aimYaw, out) {
    const h = this.runner.b.Head; out = out || new THREE.Vector3();
    h.getWorldPosition(out); out.addScaledVector(_w.set(0, 1, 0).applyQuaternion(h.getWorldQuaternion(_q)), 0.11);
    out.x += Math.sin(aimYaw) * 0.09; out.z += Math.cos(aimYaw) * 0.09; out.y += 0.02; return out;
  }
  // pos = Füße, bodyYaw = Hüfte (Bewegung), aimYaw/pitch = Blick, s = Animationszustand
  update(dt, pos, bodyYaw, aimYaw, pitch, s, ads, o) {
    this.updateBody(dt, pos, bodyYaw, s);
    this.updateGun(dt, (o && o.eye) || this.eyePos(aimYaw), aimYaw, pitch, ads ? 1 : 0, o && o.pose, !(o && o.adsK != null));
  }
  updateBody(dt, pos, bodyYaw, s) {
    this.pos.copy(pos); this.yaw = bodyYaw; this.s = s;
    const R = this.runner; R.place(pos, bodyYaw); R.update(dt, s); R.root.updateMatrixWorld(true);
    const busy = s.mode === "hang" || s.mode === "vault" || s.mode === "pullup" || s.mode === "climb" || s.mode === "broken";
    this.busyK += ((busy ? 1 : 0) - this.busyK) * (1 - Math.exp(-(busy ? 22 : 16) * Math.min(dt, 0.05)));
    if (this.label) { const h = R.b.Head.getWorldPosition(_v); this.label.position.set(h.x, h.y + 0.42, h.z); }
    if (this.flashT > 0) { this.flashT -= dt; const k = Math.max(0, this.flashT / 0.12); R.mat.emissive.setRGB(k * 0.9, k * 0.25, k * 0.1); }
  }
  // Waffe physisch führen (Trägheit, Kollision), danach Hände an Griff und Stütze. adsSmooth: Ziel-Wert glätten (andere Spieler)
  updateGun(dt, eye, aimYaw, pitch, ads, pose, adsSmooth) {
    this.aimYaw = aimYaw; this.pitch = pitch;
    if (!this.gun) return;
    this.adsK = adsSmooth ? this.adsK + (ads - this.adsK) * (1 - Math.exp(-12 * Math.min(dt, 0.05))) : ads;
    const b = this.busyK, P = pose ? Object.assign({}, pose) : {};
    // Klettern/Hängen: Waffe nach unten weg (Hände am Rand), danach schnell wieder hoch
    if (b > 0.001) { P.pos = (P.pos ? P.pos.clone() : new THREE.Vector3()).add(_c.set(0.05 * b, -0.42 * b, 0.12 * b)); const r = P.rot || [0, 0, 0]; P.rot = [r[0] - 1.0 * b, r[1] + 0.5 * b, r[2]]; }
    this.rig.update(dt, eye, aimYaw, pitch, this.adsK, this.rigD, P);
    this.rig.place(this.gun); this.gun.visible = this.visible && b < 0.9; this.gun.updateMatrixWorld(true);
    if (b < 0.6 && this.visible) {
      const R = this.runner, w = 1 - b / 0.6, right = _a.set(-Math.cos(aimYaw), 0, Math.sin(aimYaw));
      const grip = new THREE.Vector3(0, -0.035, 0.02).applyMatrix4(this.gun.matrixWorld);
      R.armIK("Right", grip, new THREE.Vector3(0, -1, 0).addScaledVector(right, 0.6), w);
      if (this.rigD.fore) { const fore = this.rigD.fore.clone().applyMatrix4(this.gun.matrixWorld); R.armIK("Left", fore, new THREE.Vector3(0, -1, 0).addScaledVector(right, -0.6), w); }
    }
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
    this.scene.remove(this.runner.root); if (this.gun) this.scene.remove(this.gun);
    this.runner.root.traverse((x) => { if (x.geometry) x.geometry.dispose(); });
    this.runner.mat.dispose(); this.runner.dark.dispose();
    if (this.label) { this.scene.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose(); }
  }
}
