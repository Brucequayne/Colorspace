// ===== car.js · Fahrzeug: Starrkörper, 4 Räder mit Federung, Reifenmodell, Motor, Getriebe, Antrieb =====
// Grundlage für die spätere Simulation: Jedes Rad hat eigene Federung, Last, Drehzahl und Schlupf (längs und quer).
// Reifenkraft nach vereinfachter Pacejka-Formel mit Reibungsellipse. Motor mit Drehmomentkurve (nicht linear),
// Getriebe automatisch, Antrieb vorne, hinten oder Allrad (offene Differentiale: Kraft je Seite gleich verteilt).
// Raddrehzahl wird halb-implizit gerechnet, damit es auch bei großer Reifensteifigkeit stabil bleibt. Fester Takt 240 Hz.
import * as THREE from "three";
import { clamp, lerp, DEG } from "rc/core.js";
import { carModel } from "rc/models.js";
import { carAusModell } from "rc/carmesh.js";

export const CAR_DEF = {
  name: "Testwagen", color: "#D8452A",
  cam: { x: 0, y: 0.75, z: 0.6, pitch: 0, fov: 55 },       // Motorhaubenkamera (C-Taste, 3. Ansicht), relativ zur Fahrzeugmitte; seit v0.30.2 im Auto-Ersteller einstellbar
  mass: 1180, size: [1.8, 1.2, 4.2],                       // Breite, Höhe, Länge (für Trägheit und Karosserie-Kontakt)
  cgY: -0.12,                                              // Schwerpunkt unter Karosserie-Mitte
  wheels: [[0.8, 1.32], [-0.8, 1.32], [0.82, -1.3], [-0.82, -1.3]],   // [x, z] (vorne links/rechts, hinten links/rechts)
  ride: 0, niveau: true,                                   // Fahrwerk (seit v0.30.3): ride = Höhe gegenüber dem Modell (m), niveau = Federn so vorgespannt, dass das Auto unabhängig von Gewicht/Federhärte auf Modellhöhe steht
  mountY: -0.05, R: 0.33, rest: 0.32, k: 48000, c: 4200, Iw: 1.4, arb: [20000, 12000], rollC: 0.72,   // arb: Stabilisatoren vorne/hinten (N/m), rollC: Reifenkräfte greifen um diesen Anteil höher an (Rollzentrum)
  drive: "rwd", awdFront: 0.4,
  // v0.11: Drehmoment +35 % (Leistung +35 %), Bremse +40 %, Asphalt-Haftung +35 % (world.js), straffere Reifen und Stabilisatoren
  engine: { idle: 950, red: 7400, torque: [[0, 162], [1000, 216], [2500, 290], [4000, 344], [5500, 358], [6500, 335], [7400, 297], [8000, 203]], brakeTq: 55 },
  gears: [3.35, 2.25, 1.65, 1.3, 1.06, 0.88], rev: 3.1, final: 3.8, eff: 0.88, shiftTime: 0.22,
  brake: 3640, bias: 0.62, hand: 2400,
  tire: { mu: 1.08, B: 11.5, C: 1.7, Bx: 12, Cx: 1.6 },
  steer: 31, cd: 0.33, area: 2.05, down: 0.35,
  // seit v0.26 (Auto-Ersteller): Lenkung, Begrenzer, Assistenten, Spoiler, Verbrauch
  steerRate: 3.2, steerSens: 1, vmax: 0, abs: false, tcs: false, downF: 0, downR: 0,
  tank: 50, eta: 0.3, idleL: 0.9, cut: true,
  // seit v0.27: Elektroauto (Akku statt Tank): Kapazität kWh, Wirkungsgrad Motor+Elektronik, Rekuperation (Anteil Bremsenergie zurück), Ladeleistung kW
  elektro: false, akku: 60, etaE: 0.9, reku: 0.6, ladeKW: 11
};
export const capOf = (d) => (d.elektro ? d.akku : d.tank);   // Tank in Litern bzw. Akku in kWh
const G = 9.81, DT = 1 / 240, LHV = 32.0e6;   // Heizwert Benzin ≈ 32 MJ pro Liter
const FORM = [0, 0.135, 0.34, 0.54, 0.74, 0.88, 1, 1.08];   // Drehzahl-Stützstellen relativ zur Drehzahlgrenze
const LOW = [0.55, 0.86, 1, 1, 0.95, 0.85, 0.72, 0.5], HIGH = [0.42, 0.58, 0.78, 0.93, 1, 0.97, 0.88, 0.6];   // Drehmoment-Form: Turbo (viel unten) ↔ Sauger (dreht hoch)
// Drehmomentkurve aus Leistung (PS), Drehzahlgrenze und Charakter (0 = viel Drehmoment unten, 1 = dreht hoch)
const EFORM = [0, 0.1, 0.2, 0.35, 0.5, 0.7, 0.85, 1, 1.08];   // Elektromotor: volles Drehmoment ab 0, ab etwa 35 % der Höchstdrehzahl konstante Leistung
export function genTorque(ps, red, ch, ev) {
  const tab = ev ? EFORM.map((f) => [Math.round(f * red), f <= 0.35 ? 1 : f > 1 ? 0.2 : 0.35 / f]) : FORM.map((f, i) => [Math.round(f * red), lerp(LOW[i], HIGH[i], ch)]);
  let pk = 0; for (let r = 500; r <= red; r += 50) pk = Math.max(pk, curve(tab, r) * r);
  const k = ps * 735.5 / (pk * Math.PI / 30); return tab.map((x) => [x[0], Math.round(x[1] * k)]);
}
export function peakPS(d) { let pk = 0; for (let r = 500; r <= d.engine.red; r += 25) pk = Math.max(pk, curve(d.engine.torque, r) * r * Math.PI / 30); return pk / 735.5; }
export function peakNm(d) { return Math.max(...d.engine.torque.filter((x) => x[0] <= d.engine.red).map((x) => x[1])); }
// Radstand, Gewichtsverteilung (Anteil vorne), Spurweite ↔ Radpositionen (Schwerpunkt bei z = 0)
export function geoOf(d) { const w = d.wheels, zf = (w[0][1] + w[1][1]) / 2, zr = (w[2][1] + w[3][1]) / 2, wb = zf - zr; return { wb: wb, wf: -zr / wb, track: (Math.abs(w[0][0]) + Math.abs(w[1][0]) + Math.abs(w[2][0]) + Math.abs(w[3][0])) / 2 }; }
export function wheelsOf(g) { const zf = g.wb * (1 - g.wf), zr = -g.wb * g.wf, x = g.track / 2; return [[x, zf], [-x, zf], [x, zr], [-x, zr]]; }
// vollständige Fahrzeugdaten (fehlende Werte aus CAR_DEF), tief kopiert
/* Fahrwerk (seit v0.30.3): höheres Fahrwerk = Aufhängung sitzt tiefer unter der Karosserie, die Karosserie steht also höher über den Rädern */
export function mountOf(d) { return d.mountY - clamp(d.ride || 0, -0.3, 0.3); }
/* Vorspannung je Rad [vorne, hinten] in N: im Stand ist die Feder dann genau zu 75 % eingefedert, wie es das Modell annimmt */
export function vorspannung(d) {
  if (d.niveau === false || !d.wheels || d.wheels.length < 4) return [0, 0];
  const zf = d.wheels[0][1], zr = d.wheels[2][1], wf = zf - zr > 0.1 ? clamp(-zr / (zf - zr), 0.2, 0.8) : 0.5, G = d.mass * 9.81;
  return [G * wf / 2 - d.k * d.rest * 0.75, G * (1 - wf) / 2 - d.k * d.rest * 0.75];
}
export function normCar(d0) {
  const d = JSON.parse(JSON.stringify(Object.assign({}, CAR_DEF, d0 || {})));
  d.engine = Object.assign({}, JSON.parse(JSON.stringify(CAR_DEF.engine)), d0 && d0.engine); d.tire = Object.assign({}, CAR_DEF.tire, d0 && d0.tire); d.cam = Object.assign({}, CAR_DEF.cam, d0 && d0.cam);
  return d;
}
// Wirkungsgrad des Motors: am besten bei mittlerer Drehzahl und viel Last, schlechter bei hoher Drehzahl (sportlich) und wenig Last
export function effic(d, rpm, load) {
  const n = rpm / d.engine.red, fr = n > 0.4 ? 1 - 0.5 * Math.pow((n - 0.4) / 0.6, 2) : 1 - 0.3 * Math.pow((0.4 - n) / 0.4, 2);
  return Math.max(0.04, d.eta * fr * (0.45 + 0.55 * Math.sqrt(clamp(load, 0, 1))));
}

function curve(tab, rpm) {
  if (rpm <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (rpm <= tab[i][0]) { const a = tab[i - 1], b = tab[i]; return lerp(a[1], b[1], (rpm - a[0]) / (b[0] - a[0])); }
  return tab[tab.length - 1][1];
}

export class Car {
  constructor(world, def) {
    this.world = world; this.def = normCar(def);
    const d = this.def, [W, H, L] = d.size, m = d.mass;
    this.I = new THREE.Vector3(m * (H * H + L * L) / 12 * 1.25, m * (W * W + L * L) / 12 * 1.2, m * (W * W + H * H) / 12 * 1.25);
    this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.w = new THREE.Vector3();
    this.wh = d.wheels.map((xz, i) => ({ x: xz[0], z: xz[1], front: i < 2, om: 0, comp: 0, prevComp: 0, spin: 0, steer: 0, contact: false, load: 0, slip: 0, sr: 0, kind: "" }));
    this.gear = 1; this.rpm = d.engine.idle; this.shiftT = 0; this.steerA = 0; this.revT = 0; this.acc = 0;
    this.ctl = { throttle: 0, brake: 0, steer: 0, hand: false };
    // Tank und Verbrauch (seit v0.26): fuel in Litern, fuelX = Spiel-Faktor (wie schnell der Tank im Spiel leer wird), used/dist für l/100 km
    this.fuel = capOf(d); this.fuelX = 1; this.flow = 0; this.used = 0; this.dist = 0; this.thrS = 0; this.cruise = null;
    const mdl = d.mdl && world.engine.renderer ? carAusModell(d, world.engine.renderer) : carModel(d.color);   /* gebautes Modell aus dem Auto-Baukasten (seit v0.30) */ this.group = mdl.group; this.wheelMeshes = mdl.wheels; world.engine.scene.add(this.group);
    this.wheelMeshes.forEach((m) => m.mesh.scale.setScalar(d.R / 0.33));   // Reifenradius aus den Fahrzeugdaten
    this.gr = {}; this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this.F = new THREE.Vector3(); this.T = new THREE.Vector3();
  }
  dispose() { this.world.engine.scene.remove(this.group); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  place(p, dir) {
    const g = this.world.ground(p.x, p.z, {});
    this.p.set(p.x, g.h + this.def.R + this.def.rest * 0.75 - mountOf(this.def) + 0.1, p.z);
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(dir.x, dir.z));
    this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.wh.forEach((w) => { w.om = 0; w.comp = 0; w.prevComp = 0; });
    this.gear = 1; this.rpm = this.def.engine.idle; this.sync();
  }
  speed() { return this.v.length(); }
  fwdSpeed() { return this.v.dot(this._fwd || new THREE.Vector3(0, 0, 1).applyQuaternion(this.q)); }
  ratio() { const d = this.def; return this.gear === -1 ? -d.rev * d.final : this.gear === 0 ? 0 : d.gears[this.gear - 1] * d.final; }
  // Tempomat (seit v0.26): v in m/s, null = aus. Bremse oder Handbremse schaltet ihn ab, Gas geben übersteuert.
  setCruise(v) { this.cruise = v == null ? null : { v: Math.max(0, v), i: 0 }; }
  update(dt, ctl) {
    if (this.cruise) {
      if (ctl.brake > 0.1 || ctl.hand || this.gear === -1) this.cruise = null;
      else {
        const e = this.cruise.v - this.fwdSpeed(); this.cruise.i = clamp(this.cruise.i + e * dt, -15, 40);
        const thr = clamp(0.32 * e + 0.07 * this.cruise.i, 0, 1); ctl = Object.assign({}, ctl, { throttle: Math.max(ctl.throttle, thr) });
      }
    }
    this.ctl = ctl;
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT) { this.step(DT); this.acc -= DT; }
    this.sync(dt);
  }
  step(dt) {
    const d = this.def, wld = this.world, q = this.q, p = this.p, ctl = this.ctl;
    const up = this._v[0].set(0, 1, 0).applyQuaternion(q), fwd = this._v[1].set(0, 0, 1).applyQuaternion(q);
    this._fwd = fwd;
    const F = this.F.set(0, -d.mass * G, 0), T = this.T.set(0, 0, 0);
    const vf = this.v.dot(fwd), spd = this.v.length();
    // Lenkung: geschwindigkeitsabhängig, + = rechts
    const maxA = d.steer * DEG / (1 + Math.max(0, Math.abs(vf) - 8) / 22 * d.steerSens), tgt = -ctl.steer * maxA;
    this.steerA += clamp(tgt - this.steerA, -d.steerRate * dt, d.steerRate * dt);
    this.thrS = lerp(this.thrS, ctl.throttle, 1 - Math.exp(-dt * 2.5));   // geglättetes Gas für die Schaltpunkte
    // Handbremse (seit v0.21.2): Stärke hbK zieht schnell an und lässt nach dem Lösen langsam nach, damit der Drift weiterläuft
    this.hbK = (this.hbK || 0) + ((ctl.hand ? 1 : 0) - (this.hbK || 0)) * (1 - Math.exp(-dt * (ctl.hand ? 30 : 5)));
    // Gangwahl und Rückwärts
    this.autoShift(dt, vf, ctl);
    const rev = this.gear === -1, sw = rev && !this.manual, brk = sw ? ctl.throttle : ctl.brake; let thr = sw ? ctl.brake : ctl.throttle;   // manuell: auch im R ist W Gas

    if (this.fuel <= 0) thr = 0;                                          // Tank leer
    if (d.vmax > 0) thr *= clamp((d.vmax - Math.abs(vf) * 3.6) / 4, 0, 1);   // Höchstgeschwindigkeit begrenzt
    if (d.tcs && thr > 0) { const ms = Math.max(...this.wh.filter((w) => d.drive === "awd" || (d.drive === "fwd" ? w.front : !w.front)).map((w) => (w.contact ? Math.abs(w.sr) : 0))); if (ms > 0.12) thr *= clamp(1 - (ms - 0.12) * 6, 0.2, 1); }   // Traktionskontrolle
    // Motor: Drehzahl aus den angetriebenen Rädern, darunter rutscht die Kupplung (Anfahren)
    const drv = this.wh.filter((w) => d.drive === "awd" || (d.drive === "fwd" ? w.front : !w.front));
    const ratio = this.ratio(), omD = drv.reduce((s, w) => s + w.om, 0) / drv.length;
    let rpmW = Math.abs(omD * ratio) * 60 / (2 * Math.PI); this.rpmW = rpmW;   // Drehzahl aus den Rädern (für die Schaltpunkte, ohne schleifende Kupplung)
    const launch = d.engine.idle + thr * 2600;
    // seit v0.26: schleifende Kupplung nur beim Anfahren (1. Gang/Rückwärts), sonst ist die Kupplung zu und die Drehzahl kommt von den Rädern
    const slipC = thr > 0.05 && (this.gear === 1 || this.gear === -1) && !d.elektro;   // Elektromotor braucht keine schleifende Kupplung
    this.rpm = lerp(this.rpm, ratio ? Math.max(rpmW, slipC ? Math.min(launch, d.engine.red) : d.engine.idle) : d.engine.idle + thr * (d.engine.red - d.engine.idle), 1 - Math.exp(-dt * 18));
    let te = curve(d.engine.torque, this.rpm) * thr;
    if (this.rpm > d.engine.red) te = 0;                                  // Begrenzer
    if (thr < 0.05 && ratio) te = -d.engine.brakeTq * clamp(this.rpm / d.engine.red, 0, 1);   // Motorbremse
    if (this.shiftT > 0) { this.shiftT -= dt; te = 0; }
    this.load = this.shiftT > 0 ? 0 : thr;   /* für den Motorsound (seit v0.31) */
    // Verbrauch (seit v0.26): Motorleistung / (Wirkungsgrad · Heizwert) + Leerlauf; im Schub ohne Gas abgeschaltet (Schubabschaltung)
    if (d.elektro) {   // Elektro (seit v0.27): kWh. Antrieb / Wirkungsgrad, Motorbremse und ein Teil der Bremse laden den Akku (Rekuperation)
      const om = this.rpm * Math.PI / 30, Pe = te > 0 ? te * om : 0, wv = Math.abs(vf);
      let Pr = te < 0 ? -te * om * d.reku : 0; if (brk > 0.05 && wv > 1 && !rev) Pr += Math.min(4 * brk * d.brake * wv / d.R * 0.5, (this.pkW || (this.pkW = peakPS(d) * 735.5)) * 0.6) * d.reku;
      const fl = (Pe / d.etaE + (wv > 0.1 || thr > 0 ? 300 : 0) - Pr * d.etaE) / 3.6e6;
      this.flow = fl; this.used += fl * dt; this.dist += wv * dt; this.fuel = clamp(this.fuel - fl * dt * this.fuelX, 0, d.akku);
    } else { const Pe = te > 0 ? te * this.rpm * Math.PI / 30 : 0; let fl = this.fuel > 0 && !(d.cut && thr < 0.05 && ratio && this.rpm > 1300) ? d.idleL / 3600 : 0;
      if (Pe > 0) fl = Math.max(fl, Pe / (effic(d, this.rpm, thr) * LHV));   // Leerlaufverbrauch ist das Minimum, solange der Motor läuft
      this.flow = fl; this.used += fl * dt; this.dist += Math.abs(vf) * dt; this.fuel = Math.max(0, this.fuel - fl * dt * this.fuelX); }
    const wheelTq = te * ratio * d.eff;
    // Radkräfte
    const contact = this._v[2], vc = this._v[3], wf = this._v[4], lat = this._v[5], rel = this._v[6], tmp = this._v[7], g = this.gr;
    const my = mountOf(d), pre = vorspannung(d);
    this.wh.forEach((w, i) => {
      const mount = rel.set(w.x, my, w.z).applyQuaternion(q).add(p);
      wld.ground(mount.x, mount.z, g, mount.y);
      const n = g.n, nu = Math.max(0.25, n.dot(up)), s = n.y * (mount.y - g.h) / nu;
      // s = Abstand Aufhängung → Boden entlang der Federachse
      let comp = d.rest + d.R - s; w.kind = g.kind;
      // Antriebs- und Bremsmoment für dieses Rad
      let tq = 0;
      if (drv.indexOf(w) >= 0) tq = wheelTq * (d.drive === "awd" ? (w.front ? d.awdFront : 1 - d.awdFront) : 1) / 2;
      if (ctl.hand && !w.front) tq = 0;   // Handbremse: hinten ausgekuppelt wie beim echten Handbremsen-Drift
      let bt = brk * d.brake * (w.front ? d.bias : 1 - d.bias) * 2; if (d.abs && w.sr < -0.14 && Math.abs(this.v.dot(fwd)) > 2) bt *= 0.3; if (ctl.hand && !w.front) bt += d.hand;   // ABS lässt blockierende Räder kurz los
      w.steer = w.front ? this.steerA : 0;
      if (comp <= 0) {   // Rad in der Luft: dreht frei weiter
        w.contact = false; w.load = 0; w.comp = 0; w.prevComp = 0;
        w.om += tq / d.Iw * dt; w.om = this.brakeOm(w.om, bt, dt); w.slip = 0; return;
      }
      w.contact = true;
      if (comp > d.rest) comp = d.rest + (comp - d.rest) * 0.3;
      const cv = (comp - w.prevComp) / dt; w.prevComp = comp; w.comp = comp;
      let fs = d.k * comp + (w.front ? pre[0] : pre[1]) + d.c * cv; if (comp >= d.rest) fs += (comp - d.rest) * d.k * 6;
      const pair = this.wh[i ^ 1]; fs += d.arb[w.front ? 0 : 1] * (comp - (pair.contact ? pair.comp : 0));   // Stabilisator gegen Wanken
      fs = Math.max(0, fs); w.load = fs;
      contact.copy(mount).addScaledVector(up, -s);
      // Radrichtung auf der Bodenebene
      wf.copy(fwd).applyAxisAngle(up, w.steer); wf.addScaledVector(n, -wf.dot(n)).normalize();
      lat.crossVectors(n, wf).normalize();                  // zeigt nach links
      vc.copy(this.w).cross(tmp.subVectors(contact, p)).add(this.v);
      const vl = vc.dot(wf), vy = vc.dot(lat), mu = d.tire.mu * g.mu, Fz = fs;
      // Raddrehzahl halb-implizit: Längskraft wirkt linearisiert zurück aufs Rad
      const den = Math.max(Math.abs(vl), 3), Kx = mu * Fz * d.tire.Bx * d.tire.Cx;     // Steigung der Längskraft am Nullpunkt
      const a = dt / d.Iw;
      w.om = (w.om + a * (tq + Kx * d.R * vl / den)) / (1 + a * Kx * d.R * d.R / den);
      w.om = this.brakeOm(w.om, bt, dt);
      const sr = (w.om * d.R - vl) / den;
      let fx = mu * Fz * Math.sin(d.tire.Cx * Math.atan(d.tire.Bx * sr));
      const sa = Math.atan2(vy, Math.max(Math.abs(vl), 2.5));
      let fy = -mu * Fz * Math.sin(d.tire.C * Math.atan(d.tire.B * sa));
      if (!w.front && this.hbK > 0.01) { fy *= 1 - 0.55 * this.hbK; fx *= 1 - 0.35 * this.hbK; }   // Handbremse: Heck verliert Seitenhalt und bremst weniger stark → dreht ein statt nur zu bremsen
      const lim = mu * Fz * (w.front ? 1 : 1 - 0.25 * this.hbK), tot = Math.hypot(fx, fy);
      if (tot > lim) { fx *= lim / tot; fy *= lim / tot; }
      // Rollwiderstand
      fx -= Math.sign(vl) * Math.min(1, Math.abs(vl) / 0.5) * g.rr * Fz;
      w.sr = sr; w.slip = Math.hypot(sr, sa);
      // Federkraft am Aufstandspunkt, Reifenkräfte etwas höher (Rollzentrum) – sonst kippt ein griffiges Auto in der Kurve um
      tmp.copy(up).multiplyScalar(fs); F.add(tmp); T.add(rel.subVectors(contact, p).cross(tmp));
      tmp.set(0, 0, 0).addScaledVector(wf, fx).addScaledVector(lat, fy); F.add(tmp);
      rel.subVectors(contact, p).addScaledVector(up, s * d.rollC); T.add(rel.cross(tmp));
    });
    // Luftwiderstand und Abtrieb
    const drag = 0.5 * 1.2 * (d.cd + 0.1 * (d.downF + d.downR)) * d.area * spd;   // Spoiler kosten etwas Luftwiderstand
    F.addScaledVector(this.v, -drag); F.addScaledVector(up, -0.5 * 1.2 * d.down * d.area * vf * vf);
    // Front- und Heckspoiler: Abtrieb an der Vorder- bzw. Hinterachse (verschiebt die Balance)
    if (d.downF || d.downR) { const q2 = 0.5 * 1.2 * d.area * vf * vf, zf = (d.wheels[0][1] + d.wheels[1][1]) / 2, zr = (d.wheels[2][1] + d.wheels[3][1]) / 2;
      [[d.downF, zf], [d.downR, zr]].forEach((a) => { if (!a[0]) return; const f = up.clone().multiplyScalar(-q2 * a[0]), r = new THREE.Vector3(0, 0, a[1]).applyQuaternion(q); F.add(f); T.add(r.cross(f)); }); }
    // Karosserie-Kontakt (Unfall, Überschlag): Ecken, die im Boden stecken, werden herausgedrückt
    this.bodyContact(F, T, up);
    // Hindernisse (Baumstämme, Felsen): Stoß wie gegen eine feste Säule
    this.obstacles(fwd, up);
    // Integration
    this.v.addScaledVector(F, dt / d.mass);
    const qinv = this._qi || (this._qi = new THREE.Quaternion());
    qinv.copy(q).invert();
    const tb = T.clone().applyQuaternion(qinv), wb = this.w.clone().applyQuaternion(qinv);
    wb.x += tb.x / this.I.x * dt; wb.y += tb.y / this.I.y * dt; wb.z += tb.z / this.I.z * dt;
    wb.multiplyScalar(1 - 0.3 * dt);
    this.w.copy(wb).applyQuaternion(q);
    p.addScaledVector(this.v, dt);
    const wq = new THREE.Quaternion(this.w.x * dt * 0.5, this.w.y * dt * 0.5, this.w.z * dt * 0.5, 0).multiply(q);
    q.set(q.x + wq.x, q.y + wq.y, q.z + wq.z, q.w + wq.w).normalize();
  }
  // Kollision der Karosserie (Rechteck von oben) mit runden Hindernissen: Rauslösen + Stoß mit wenig Rückprall und Reibung
  obstacles(fwd) {
    const d = this.def, W = d.size[0] / 2 + 0.05, L = d.size[2] / 2 + 0.05, p = this.p, rx = fwd.z, rz = -fwd.x;   // r = Seitenrichtung in der Ebene
    const col = (cx, cz, r) => {
      const ox = cx - p.x, oz = cz - p.z, lf = ox * fwd.x + oz * fwd.z, ls = ox * rx + oz * rz;
      const qf = clamp(lf, -L, L), qs = clamp(ls, -W, W), ex = lf - qf, es = ls - qs, dd = Math.hypot(ex, es);
      let nf, ns, pen;
      if (dd > 1e-4) { if (dd >= r) return; nf = ex / dd; ns = es / dd; pen = r - dd; }
      else { const a = L - Math.abs(lf), b = W - Math.abs(ls); if (a < b) { nf = Math.sign(lf) || 1; ns = 0; pen = a + r; } else { nf = 0; ns = Math.sign(ls) || 1; pen = b + r; } }
      // Normale zeigt vom Auto zum Hindernis (Weltkoordinaten, waagrecht)
      const n = new THREE.Vector3(fwd.x * nf + rx * ns, 0, fwd.z * nf + rz * ns).normalize();
      const cpt = new THREE.Vector3(p.x + fwd.x * qf + rx * qs, p.y, p.z + fwd.z * qf + rz * qs);
      this.impulse(cpt, n, pen);
    };
    /* Pflanzen und Steine (seit v0.22.1): nur, wenn sie auf Höhe des Autos stehen. Vorher blockierten Bäume, Büsche und Steine unter einer Brücke (oder tief unter einer Hochstraße) Autos auf der Brücke: unsichtbare Hitbox auf der Fahrbahn. */
    const Tr = this.world.terrain;
    this.world.veg.near(p.x, p.z, 4 + L, (cx, cz, r) => { if (p.y - Tr.heightAt(cx, cz) > 2.5) return; col(cx, cz, r); });
    // Brückenpfeiler (nur wenn das Auto darunter fährt)
    for (const R of this.world.roads) {
    if (R.pillars.length) for (const pl of R.pillars) { const dx = pl[0] - p.x, dz = pl[1] - p.z; if (p.y < pl[3] && dx * dx + dz * dz < (L + 3) * (L + 3)) col(pl[0], pl[1], pl[2]); }
    // Brüstungen auf Brücken: Ecken der Karosserie, die über die Innenseite hinausragen, werden zurückgestoßen.
    // Seit v0.22.1 nur, wenn das Auto wirklich auf dieser Brücke fährt (Mitte zwischen den Brüstungen, Höhe der Platte) und nur dort, wo die Brüstung
    // auch gebaut ist (beide Querschnitte Brücke). Vorher stießen Autos auf Nachbarstraßen auf gleicher Höhe gegen unsichtbare Brüstungen.
    if (R.anyBridge) {
      const deckY = (q) => q.y - q.d * q.tan, onDeck = (q, y) => { if (!q || !q.br || !q.a.br || !q.b.br) return false; const dy = y - deckY(q); return dy > -0.3 && dy < 2.2; };
      const qc = R.nearest(p.x, p.z);
      if (onDeck(qc, p.y) && Math.abs(qc.d) < R.face(qc, Math.sign(qc.d) || 1)) for (let ix = -1; ix <= 1; ix += 2) for (let iz = -1; iz <= 1; iz += 2) {
        const cx = p.x + fwd.x * L * iz + rx * W * ix, cz = p.z + fwd.z * L * iz + rz * W * ix, q = R.nearest(cx, cz), sg = q ? Math.sign(q.d) || 1 : 1;
        if (!onDeck(q, p.y)) continue;
        const pen = Math.abs(q.d) - R.face(q, sg); if (pen <= 0 || pen > 1.6) continue;
        this.impulse(new THREE.Vector3(cx, p.y, cz), new THREE.Vector3(q.r.x * sg, 0, q.r.z * sg).normalize(), pen);
      }
    }
    }
  }
  // Stoß gegen eine feste Wand/Säule am Punkt cpt, Normale n zeigt vom Auto weg zum Hindernis
  impulse(cpt, n, pen) {
      const d = this.def, p = this.p, r0 = cpt.clone().sub(p);
      p.addScaledVector(n, -pen * 0.8);
      const vp = this.w.clone().cross(r0).add(this.v), vn = vp.dot(n);
      if (vn <= 0) return;
      const qinv = this.q.clone().invert(), Iinv = (v3) => { const b = v3.clone().applyQuaternion(qinv); b.x /= this.I.x; b.y /= this.I.y; b.z /= this.I.z; return b.applyQuaternion(this.q); };
      const rn = r0.clone().cross(n), k = 1 / d.mass + n.dot(Iinv(rn).cross(r0)), j = (1 + 0.15) * vn / k;
      const imp = n.clone().multiplyScalar(-j);
      const vt = vp.clone().addScaledVector(n, -vn), vtl = vt.length();
      if (vtl > 1e-3) imp.addScaledVector(vt, -Math.min(0.5 * j, vtl / k) / vtl);
      this.v.addScaledVector(imp, 1 / d.mass); this.w.add(Iinv(r0.clone().cross(imp)));
      this.hit = Math.max(this.hit || 0, vn);
  }
  brakeOm(om, bt, dt) { if (bt <= 0) return om; const dv = bt / this.def.Iw * dt; return Math.abs(om) <= dv ? 0 : om - Math.sign(om) * dv; }
  bodyContact(F, T, up) {
    const d = this.def, [W, H, L] = d.size, q = this.q, p = this.p, c = this._v[6], g = this.gr, f = this._v[7];
    for (let ix = -1; ix <= 1; ix += 2) for (let iy = -1; iy <= 1; iy += 2) for (let iz = -1; iz <= 1; iz += 2) {
      c.set(ix * W / 2, iy * H / 2 * (iy > 0 ? 1 : 0.5) + 0.1, iz * L / 2).applyQuaternion(q).add(p);
      this.world.ground(c.x, c.z, g, c.y + 0.5);
      const pen = g.h - c.y; if (pen <= 0) continue;
      const r = c.clone().sub(p), vp = this.w.clone().cross(r).add(this.v), vn = vp.dot(g.n);
      const fn = Math.max(0, 120000 * pen - 9000 * vn);
      f.copy(g.n).multiplyScalar(fn);
      const vt = vp.clone().addScaledVector(g.n, -vn), vtl = vt.length();
      if (vtl > 0.01) f.addScaledVector(vt, -Math.min(fn * 0.6, vtl * d.mass * 4) / vtl);
      F.add(f); T.add(r.cross(f));
      this.scrape = Math.max(this.scrape || 0, Math.min(1, pen * 4));
    }
  }
  // Manuelle Schaltung (seit Raycrr v0.15): R ↔ N ↔ 1 … n, schalten ohne Wartezeit hintereinander möglich.
  // Runter in R nur fast im Stand, runter in einen Gang nur, wenn die Drehzahl danach nicht weit über den Begrenzer geht.
  shiftUp() { const n = this.def.gears.length; if (this.gear >= n) return false; this.gear = this.gear === -1 ? 0 : this.gear + 1; this.shiftT = this.gear >= 2 ? this.def.shiftTime : 0.06; this.cruise = this.gear >= 1 ? this.cruise : null; return true; }
  shiftDown() {
    const d = this.def; if (this.gear === -1) return false;
    if (this.gear === 0) { if (this.fwdSpeed() > 1.5 || this.v.length() > 4) return "fast"; this.gear = -1; this.shiftT = 0.06; return true; }
    if (this.gear >= 2 && (this.rpmW || 0) * d.gears[this.gear - 2] / d.gears[this.gear - 1] > d.engine.red * 1.04) return "rpm";
    this.gear--; this.shiftT = this.gear >= 1 ? d.shiftTime * 0.7 : 0.06; if (this.gear < 1) this.cruise = null; return true;
  }
  autoShift(dt, vf, ctl) {
    const d = this.def;
    if (this.manual) { this.revT = 0; return; }
    if (this.gear === -1) { if (ctl.throttle > 0.1 && vf > -1.5) this.gear = 1; return; }
    if (ctl.brake > 0.1 && ctl.throttle < 0.05 && vf < 0.6) { this.revT += dt; if (this.revT > 0.35) { this.gear = -1; this.revT = 0; } return; }
    this.revT = 0;
    if (this.upT > 0) this.upT -= dt;
    if (this.shiftT > 0 || this.gear < 1) return;
    // seit v0.26: Schaltpunkt hängt vom Gas ab (wenig Gas = früh hochschalten, Vollgas = bis kurz vor den Begrenzer); mit Tempomat besonders früh (spart Sprit)
    const red = d.engine.red, rw = this.rpmW || 0, up = red * (this.cruise ? 0.4 : lerp(0.45, 0.94, Math.pow(clamp(Math.max(this.thrS, ctl.throttle), 0, 1), 0.8)));
    const next = this.gear < d.gears.length ? rw * d.gears[this.gear] / d.gears[this.gear - 1] : 0;
    if (rw > up && this.gear < d.gears.length && next > Math.max(red * 0.26, d.engine.idle * 1.4) && this.wh.some((w) => w.contact)) { this.gear++; this.shiftT = d.shiftTime; this.upT = 1.2; }
    else if (this.gear > 1) { const lower = rw * d.gears[this.gear - 2] / d.gears[this.gear - 1]; if (rw < Math.max(red * 0.22, d.engine.idle * 1.15) || (ctl.throttle > 0.85 && lower < Math.min(red * 0.86, up * 0.92) && rw < red * 0.6 && (this.upT || 0) <= 0)) { this.gear--; this.shiftT = d.shiftTime * 0.7; } }
  }
  // Modell an die Physik angleichen (Karosserie, Räder mit Federweg, Lenkung, Drehung)
  sync(dt) {
    const d = this.def; dt = dt || 0;
    this.group.position.copy(this.p); this.group.quaternion.copy(this.q);
    this.wheelMeshes.forEach((m, i) => {
      const w = this.wh[i], dist = d.rest - clamp(w.comp, 0, d.rest);
      m.pivot.position.set(w.x, mountOf(d) - dist, w.z); m.pivot.rotation.set(0, w.steer, 0);
      w.spin = (w.spin + w.om * dt) % (Math.PI * 2); m.mesh.rotation.set(w.spin, 0, 0);
    });
  }
}
