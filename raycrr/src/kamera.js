// ===== kamera.js · Außenansicht (3rd Person) mit einstellbaren Werten (seit Raycrr v0.19) =====
// Die Fahrt (drive.js) und der Replay-Editor (replay.js) benutzen genau diese Kamera. Im Replay-Editor stellt Noah die Werte ein,
// exportiert sie (Raycrr_Kamera_Look.json) und Claude trägt sie hier in KAMERA_STD ein. Seit v0.19.1 sind Noahs Werte der Standard.
import * as THREE from "three";
import { L2, clamp } from "rc/core.js";

// Standard seit v0.19.1 = Noahs Export aus dem Replay-Editor (06.12.2026). Bis v0.19: abstand 7.4, hoehe 3.41, tempoAbstand 1.5, richtTr 2.2, fahrtrichtung 0.35, posTr 3.4, neigung 0, fov 55, fovTempo 0.35, boden 1, kurvenRoll 0, wackeln 0
export const KAMERA_STD = {
  abstand: 4.5,      // m hinter dem Auto (Mausrad in der Fahrt skaliert Abstand und Höhe gemeinsam)
  hoehe: 1.6,       // m über dem Auto
  seite: 0,          // m seitlich versetzt (+ = rechts)
  tempoAbstand: 1.9, // zusätzlicher Abstand bei 300 km/h (linear)
  tempoTr: 1.6,      // wie schnell sich der Tempo-Abstand anpasst
  richtTr: 9.55,      // wie schnell die Kamera der Fahrtrichtung folgt (klein = träge)
  fahrtrichtung: 0.42, // 0 = Kamera schaut wie das Auto, 1 = in die tatsächliche Bewegungsrichtung (Driften)
  posTr: 6.85,        // wie fest die Kamera am Auto hängt (klein = mehr Nachziehen)
  voraus: 4,         // Blickpunkt m vor dem Auto
  blickHoehe: 1.3,   // Blickpunkt m über dem Auto
  blickTr: 5,        // wie schnell der Blickpunkt folgt
  neigung: -1.5,        // zusätzliche Neigung in Grad (+ = mehr nach unten)
  fov: 53.5,           // Sichtfeld im Stand (Grad); Spieler-Einstellung „Sichtfeld“ ersetzt diesen Wert im Spiel
  fovTempo: 1.5,    // Grad mehr Sichtfeld je m/s
  fovMax: 14,        // höchstens so viel Grad mehr
  boden: 1.85,          // Mindesthöhe über dem Boden (m)
  kurvenRoll: -1.5,     // Kamera kippt in Kurven mit (Grad bei voller Lenkung)
  wackeln: 2         // leichtes Wackeln bei hohem Tempo (0–100)
};
// Bedienung im Replay-Editor: [Schlüssel, Name, min, max, Schritt, Einheit, Gruppe]
export const KAMERA_INFO = [
  ["abstand", L2("Abstand", "Distance"), 2.5, 20, 0.05, " m", 0], ["hoehe", L2("Höhe", "Height"), 0.3, 10, 0.05, " m", 0], ["seite", L2("Seitlich", "Sideways"), -3, 3, 0.05, " m", 0],
  ["neigung", L2("Neigung", "Tilt"), -20, 30, 0.25, "°", 0], ["voraus", L2("Blickpunkt voraus", "Look ahead"), -4, 20, 0.1, " m", 0], ["blickHoehe", L2("Blickpunkt Höhe", "Look height"), -1, 4, 0.05, " m", 0],
  ["fov", L2("Sichtfeld (FOV)", "Field of view"), 30, 110, 0.5, "°", 1], ["fovTempo", L2("FOV mehr je m/s", "FOV gain per m/s"), 0, 1.5, 0.01, "°", 1], ["fovMax", L2("FOV höchstens mehr", "FOV max gain"), 0, 40, 0.5, "°", 1],
  ["tempoAbstand", L2("Abstand mehr bei 300 km/h", "Extra distance at 300 km/h"), 0, 8, 0.05, " m", 1], ["tempoTr", L2("Tempo-Abstand Reaktion", "Speed distance response"), 0.2, 8, 0.05, "", 1],
  ["richtTr", L2("Folgt der Richtung (schnell = hoch)", "Follows direction (fast = high)"), 0.3, 12, 0.05, "", 2], ["fahrtrichtung", L2("Blick in Bewegungsrichtung (Drift)", "Look along motion (drift)"), 0, 1, 0.01, "", 2],
  ["posTr", L2("Hängt am Auto (fest = hoch)", "Attached to car (tight = high)"), 0.5, 20, 0.05, "", 2], ["blickTr", L2("Blickpunkt Reaktion", "Look point response"), 0.5, 20, 0.05, "", 2],
  ["kurvenRoll", L2("In Kurven mitkippen", "Roll in corners"), -8, 8, 0.1, "°", 3], ["wackeln", L2("Wackeln bei Tempo", "Shake at speed"), 0, 100, 1, " %", 3], ["boden", L2("Mindesthöhe über Boden", "Min. height above ground"), 0.3, 3, 0.05, " m", 3]
];
export const KAMERA_GRUPPEN = [L2("Position", "Position"), L2("Sichtfeld und Tempo", "Field of view and speed"), L2("Trägheit", "Smoothing"), L2("Stil", "Style")];
export const kameraWerte = (o) => { const K = Object.assign({}, KAMERA_STD); if (o) Object.keys(KAMERA_STD).forEach((k) => { if (typeof o[k] === "number" && isFinite(o[k])) K[k] = o[k]; }); return K; };

const UP = new THREE.Vector3(0, 1, 0);
export class Verfolger {
  constructor(world, K) { this.world = world; this.K = K || kameraWerte(); this.camDir = new THREE.Vector3(0, 0, 1); this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camRel = null; this.lookRel = null; this.camX = 0; this.roll = 0; this.t = 0; this.g = {}; }
  // sofort hinter das Auto setzen (Start, Neustart, Sprung im Replay)
  snap(p, q) { this.camRel = this.lookRel = null; this.camPos.copy(p).add(new THREE.Vector3(0, 3, -8).applyQuaternion(q)); this.camLook.copy(p); this.camDir.set(0, 0, 1).applyQuaternion(q).setY(0).normalize(); this.camX = 0; this.roll = 0; this.yaw = null; }
  // S = { p, q, v }, o = { aim: Richtung oder null (Maussteuerung), zoomK, ly, lp (Umschauen) }; setzt cam und gibt das Sichtfeld zurück
  update(dt, S, o, cam, fovBasis) {
    const K = this.K, p = S.p; o = o || {}; this.t += dt;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(S.q); fwd.y = 0; fwd.normalize();
    const yaw = Math.atan2(fwd.x, fwd.z); let yr = 0; if (this.yaw != null && dt > 1e-4) { let d = yaw - this.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; yr = d / dt; } this.yaw = yaw;   // Drehrate fürs Mitkippen
    const vdir = S.v.clone().setY(0), sp = vdir.length(); if (sp > 3) fwd.lerp(vdir.normalize(), K.fahrtrichtung).normalize();
    if (o.aim) fwd.copy(o.aim);
    this.camDir.lerp(fwd, 1 - Math.exp(-dt * (o.aim ? 9 : K.richtTr))); if (this.camDir.lengthSq() < 1e-6) this.camDir.copy(fwd); this.camDir.normalize();
    this.camX += (clamp(sp / (300 / 3.6), 0, 1) * K.tempoAbstand - this.camX) * (1 - Math.exp(-dt * K.tempoTr));
    const zk = o.zoomK || 1, dist = K.abstand * zk + this.camX, ht = K.hoehe + K.abstand * (zk - 1) * 0.38;   // Zoom wie bisher: Höhe wächst mit 0,38 je m Abstand
    const side = new THREE.Vector3(this.camDir.z, 0, -this.camDir.x).multiplyScalar(-1);   // rechts vom Auto (in Blickrichtung)
    const want = p.clone().addScaledVector(this.camDir, -dist).add(new THREE.Vector3(0, ht, 0)).addScaledVector(side, K.seite);
    if (!this.camRel) this.camRel = this.camPos.clone().sub(p);
    this.camRel.lerp(want.clone().sub(p), 1 - Math.exp(-dt * K.posTr)); this.camPos.copy(p).add(this.camRel);
    this.world.ground(this.camPos.x, this.camPos.z, this.g); if (this.camPos.y < this.g.h + K.boden) this.camPos.y = this.g.h + K.boden;
    if (!this.lookRel) this.lookRel = this.camLook.clone().sub(p);
    this.lookRel.lerp(this.camDir.clone().multiplyScalar(K.voraus).add(new THREE.Vector3(0, K.blickHoehe, 0)).addScaledVector(side, K.seite * 0.5), 1 - Math.exp(-dt * K.blickTr)); this.camLook.copy(p).add(this.lookRel);
    let cp = this.camPos.clone(), lk = this.camLook.clone();
    const ly = o.ly || 0, lp = o.lp || 0;
    if (Math.abs(ly) + Math.abs(lp) > 0.002) {   /* Kamera um das Auto herumschwenken (Alt gehalten) */
      const P = p.clone().add(new THREE.Vector3(0, 1.2, 0)), rel = cp.clone().sub(P), len = rel.length(), hr = Math.hypot(rel.x, rel.z) || 1e-3;
      const el = clamp(Math.atan2(rel.y, hr) + lp, -0.15, 1.45), hd = new THREE.Vector3(rel.x, 0, rel.z).normalize().applyAxisAngle(UP, ly);
      cp = P.clone().addScaledVector(hd, Math.cos(el) * len).add(new THREE.Vector3(0, Math.sin(el) * len, 0));
      this.world.ground(cp.x, cp.z, this.g); if (cp.y < this.g.h + 0.8) cp.y = this.g.h + 0.8;
      lk.lerp(P, clamp((Math.abs(ly) + Math.abs(lp)) * 4, 0, 1));
    }
    if (K.wackeln > 0 && sp > 15) {   // feines Wackeln, stärker mit dem Tempo
      const a = K.wackeln / 100 * clamp((sp - 15) / 60, 0, 1) * 0.06, t = this.t;
      cp.add(new THREE.Vector3(Math.sin(t * 23.1) + Math.sin(t * 37.7) * 0.5, Math.sin(t * 29.3 + 1) + Math.sin(t * 41.9) * 0.5, 0).multiplyScalar(a));
    }
    cam.position.copy(cp); cam.lookAt(lk);
    if (K.neigung) cam.rotateX(-K.neigung * Math.PI / 180);
    this.roll += (clamp(-yr / 0.9, -1, 1) * K.kurvenRoll * clamp(sp / 20, 0, 1) - this.roll) * (1 - Math.exp(-dt * 4));
    if (Math.abs(this.roll) > 1e-3) cam.rotateZ(this.roll * Math.PI / 180);
    return clamp((fovBasis == null ? K.fov : fovBasis) + clamp(sp * K.fovTempo, 0, K.fovMax), 20, 130);
  }
}
