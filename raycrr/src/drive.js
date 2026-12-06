// ===== drive.js · Testfahrt: Auto auf der Strecke, Verfolgerkamera (3rd Person), Anzeige =====
import { MotorSound, audioCtx, sndOf } from "rc/motorsound.js";
import { CurbSound } from "rc/curbsound.js";
import * as THREE from "three";
// Drehzahlmesser (seit v0.18): analoge Nadel, 270° von unten links nach unten rechts, roter Bereich ab der Drehzahlgrenze
const TACHO_R = 130;
function tachoWinkel(rpm, max) { return 135 + 270 * Math.max(0, Math.min(1.04, rpm / max)); }
function tachoSVG(red) {
  const max = Math.ceil((red + 600) / 1000) * 1000, c = TACHO_R, P = (a, r) => [c + Math.cos(a * Math.PI / 180) * r, c + Math.sin(a * Math.PI / 180) * r];
  const arc = (a0, a1, r) => { const p0 = P(a0, r), p1 = P(a1, r); return "M" + p0[0].toFixed(1) + " " + p0[1].toFixed(1) + " A" + r + " " + r + " 0 " + (a1 - a0 > 180 ? 1 : 0) + " 1 " + p1[0].toFixed(1) + " " + p1[1].toFixed(1); };
  let h = '<svg viewBox="0 0 260 260" class="rc-tsvg"><circle cx="130" cy="130" r="124" class="rc-tbg"/>' +
    '<path d="' + arc(135, 405, 112) + '" class="rc-tarc"/><path d="' + arc(tachoWinkel(red, max), 405, 112) + '" class="rc-tred"/>';
  for (let r = 0; r <= max; r += 500) {
    const a = tachoWinkel(r, max), big = r % 1000 === 0, p0 = P(a, big ? 100 : 105), p1 = P(a, 112), hot = r >= red;
    h += '<line x1="' + p0[0].toFixed(1) + '" y1="' + p0[1].toFixed(1) + '" x2="' + p1[0].toFixed(1) + '" y2="' + p1[1].toFixed(1) + '" class="' + (big ? "rc-tbig" : "rc-tsml") + (hot ? " rc-thot" : "") + '"/>';
    if (big) { const q = P(a, 86); h += '<text x="' + q[0].toFixed(1) + '" y="' + (q[1] + 5).toFixed(1) + '" class="rc-tnum' + (hot ? " rc-thot" : "") + '">' + r / 1000 + "</text>"; }
  }
  h += '<text x="130" y="104" class="rc-tunit">×1000 ' + (PR.lang === "en" ? "rpm" : "U/min") + '</text>';
  h += '<g id="rc-needle" transform="rotate(135 130 130)"><path d="M118 127 L224 129.2 L224 130.8 L118 133 Z" class="rc-tneedle"/></g><circle cx="130" cy="130" r="9" class="rc-tcap"/></svg>';
  return { svg: h, max: max };
}
import { t, addTexts, L2, clamp, el, store, KEYS, PR } from "rc/core.js";
import { Car } from "rc/car.js";
import { RaceRun, GateMarkers, Ghost, raceOk, raceKey, fmtTime, fmtDelta } from "rc/race.js";   // Rennstrecken (seit Raycrr v0.12)
import { aktuellesAuto } from "rc/autos.js";
import { capOf } from "rc/car.js";
import { save, persist } from "rc/save.js";

addTexts({
  dHelp: L2("W/↑ Gas · S/↓ Bremse, im Stand rückwärts · A/D lenken · J Maussteuerung · Leertaste Handbremse · T Tempomat (Q/E −/+ 5 km/h) · F tanken · C Kamera (Mausrad: Abstand) · M Motorsound · Alt halten: umschauen · R zurück zum Start · Esc Pause", "W/↑ throttle · S/↓ brake, reverse when stopped · A/D steer · J mouse steering · Space handbrake · T cruise control (Q/E −/+ 5 km/h) · F refuel · C camera (wheel: distance) · M engine sound · hold Alt: look around · R back to start · Esc pause"),
  dTank: L2("Tank", "Fuel"), dAkku: L2("Akku", "Battery"), dEvF: L2("E-Auto: auf einer Ladeplatte anhalten, dann lädt der Akku.", "Electric car: stop on a charging pad to charge the battery."),
  dLaedt: L2("⚡ Lädt · {p} %", "⚡ Charging · {p} %"), dEmptyE: L2("Akku leer! Zu einer Ladeplatte schieben lassen (R = zurück zum Start).", "Battery empty! R = back to start."), dConsE: L2("{n} kWh/100 km · Ø {a} · Reichweite {r} km", "{n} kWh/100 km · avg {a} · range {r} km"), dCruise: L2("Tempomat {v} km/h", "Cruise {v} km/h"), dCruiseOff: L2("Tempomat aus", "Cruise off"), dCruiseMin: L2("Tempomat ab 20 km/h", "Cruise control from 20 km/h"),
  dHelpM: L2("Manuelle Schaltung: Umschalt hoch · F runter (über N in R) · G tanken · Controller: B hoch, A runter, X Handbremse", "Manual gearbox: Shift up · F down (via N to R) · G refuel · controller: B up, A down, X handbrake"),
  dShRpm: L2("Zu schnell für den kleineren Gang", "Too fast for the lower gear"), dShFast: L2("Rückwärts erst im Stand", "Reverse only when stopped"),
  dEmpty: L2("Tank leer! F zum Tanken.", "Out of fuel! F to refuel."), dFuel: L2("Getankt: +{l} l · Tank {p} %", "Refuelled: +{l} l · fuel {p} %"), dFull: L2("Der Tank ist voll.", "The tank is full."),
  dCons: L2("{n} l/100 km · Ø {a} · Reichweite {r} km", "{n} l/100 km · avg {a} · range {r} km"), dCarEd: L2("Zum Auto-Ersteller", "To car creator"),
  dFov: L2("Sichtfeld (FOV)", "Field of view (FOV)"), dPause: L2("Pause", "Paused"), dGo: L2("Weiterfahren", "Continue"), dRestart: L2("Zum Start", "Back to start"), dEditor: L2("Zum Map-Editor", "To map editor"), dMenu: L2("Hauptmenü", "Main menu"),
  dNoRoad: L2("Keine Straße in der Szene – im Developer Tool erst eine Strecke bauen.", "No road in the scene – build a track in the developer tool first."),
  dLap: L2("Runde", "Lap"), dBest: L2("Beste", "Best"), dLast: L2("Letzte", "Last"), dGoLine: L2("Über die Startlinie fahren, dann läuft die Zeit", "Cross the start line to start the timer"),
  dNewBest: L2("Neue Bestzeit", "New best time"), dRaceNo: L2("Diese Map hat noch keine fertige Rennstrecke (Start, im One-Way-Modus auch Ziel) – jetzt Testfahrt.", "This map has no complete race track yet (start, in one-way mode also finish) – starting a test drive."),
  dLapN: L2("Runde {n}/{m}", "Lap {n}/{m}"), dTotal: L2("Gesamt", "Total"), dBestLap: L2("Beste Runde", "Best lap"), dTime: L2("Zeit", "Time"), dBestRun: L2("Bestzeit", "Best time"),
  dNextStart: L2("Start", "Start"), dNextCp: L2("CP {n}/{m}", "CP {n}/{m}"), dNextFin: L2("Ziel", "Finish"), dNextSF: L2("Start/Ziel", "Start/finish"),
  dLapMsg: L2("Runde {n}", "Lap {n}"), dDone: L2("Ziel!", "Finish!"), dResT: L2("Gesamtzeit", "Total time"), dResBest: L2("Neuer Rekord!", "New record!"), dResOld: L2("Bisheriger Rekord", "Previous record"),
  dAgain: L2("Nochmal fahren", "Race again"), dTracks: L2("Rennstrecken", "Race tracks"), dRestartR: L2("Rennen neu starten", "Restart race"), dGhost: L2("Ghost: deine Bestzeit", "Ghost: your best time"),
  dMouseOn: L2("Maussteuerung an (J): Das Auto lenkt dorthin, wohin die Maus schaut. A/D lenken weiter direkt.", "Mouse steering on (J): the car steers to where the mouse looks. A/D still steer directly."), dMouseOff: L2("Maussteuerung aus (J)", "Mouse steering off (J)"),
  dMouseLock: L2("Klick ins Bild, um die Maus zu fangen", "Click into the view to capture the mouse"), dDrive: L2("Antrieb", "Drive"), dSurf: { de: "Untergrund", en: "Surface" }
});
let STUMM = false;
addTexts({ dOut: L2("Aussteigen", "Get out"), dOutSlow: L2("Erst anhalten, dann aussteigen.", "Stop first, then get out."), dOutHelp: L2(" · E aussteigen (im Stand)", " · E get out (when stopped)"), dSndOff: L2("Motorsound aus", "Engine sound off"), dSndOn: L2("Motorsound an", "Engine sound on") });
const DRIVES = { rwd: L2("Heck", "RWD"), fwd: L2("Front", "FWD"), awd: L2("Allrad", "AWD") };

export class Drive {
  constructor(app, opts) {
    this.app = app; this.world = app.world; this.opts = opts || {};
    // seit v0.26: Auto aus dem Auto-Ersteller (gewähltes Auto, oder das übergebene bei der Probefahrt)
    const ak = aktuellesAuto(), def = this.opts.carDef || ak.def;
    this.car = new Car(this.world, def); this.car.fuelX = ak.fuelX; this.consS = 0;
    { const ac = audioCtx(); this.msnd = ac ? new MotorSound(sndOf(this.car.def), ac) : null; if (this.msnd) this.msnd.red = this.car.def.engine.red; this.csnd = new CurbSound(ac, PR.stamp); }   /* Curb-Rattern (seit v0.16) */   /* Motorsound live (seit v0.31), M = stumm */
    this.zoom = 7.4; this.onWh = (e) => { if (this.paused) return; e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0012), 3.2, 26); };   /* seit v0.31.3: eine Außenansicht, Mausrad = Abstand */
    this.app.engine.renderer.domElement.addEventListener("wheel", this.onWh, { passive: false });
    this.camMode = 0; this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.paused = false;
    this.camDir = new THREE.Vector3(0, 0, 1); this.hq = new THREE.Quaternion(); this.hqInit = false;   /* seit v0.30.2: träge Kamera */
    this.alt = false; this.altRef = { x: 0, y: 0 }; this.mp = { x: innerWidth / 2, y: innerHeight / 2 }; this.ly = 0; this.lp = 0;   /* Alt gehalten = Umschauen */
    this.onMP = (e) => { this.mp.x = e.clientX; this.mp.y = e.clientY; };
    this.onKU = (e) => { if (e.code === "AltLeft" || e.code === "AltRight") this.alt = false; };
    this.onBl = () => { this.alt = false; };
    window.addEventListener("pointermove", this.onMP); window.addEventListener("keyup", this.onKU); window.addEventListener("blur", this.onBl);
    // Rennen (seit Raycrr v0.12): Tore aus world.race, Zeiten gegen die Bestzeit, Ghost der Bestzeit
    let RC = this.world.race; if (RC && RC.mode === "lap" && this.opts.laps) RC = Object.assign({}, RC, { laps: Math.max(1, Math.min(20, this.opts.laps | 0)) });   /* Rundenzahl aus dem Menü (seit v0.17) */
    this.raceOn = !!(this.opts.race && raceOk(RC));
    if (this.opts.race && !this.raceOn) this.app.toast(t("dRaceNo"));
    this.gates = new GateMarkers(this.world);
    if (this.raceOn) {
      const pre = this.opts.track && this.opts.track.id !== "editor" ? "b:" + this.opts.track.id : "e:" + (this.world.name || "map");
      this.run = new RaceRun(RC, raceKey(RC, pre), this.car.def.name); this.ghost = new Ghost(this.world, this.car.def);
    }
    this.prevP = new THREE.Vector3(); this.stS = 0; this.stM = 0;
    // Maussteuerung (seit v0.12, Taste J): Zielrichtung aimYaw folgt der Maus, das Auto lenkt, bis es in diese Richtung zeigt
    this.mouseSteer = !!(store.get(KEYS.ui, {}).mouseSteer); this.aimYaw = null; this.lockLost = 0;
    this.cv = this.app.engine.renderer.domElement;
    this.onMM = (e) => { if (!this.mouseSteer || this.paused || document.pointerLockElement !== this.cv || this.aimYaw == null) return; this.aimYaw -= e.movementX * 0.0024; };
    this.onPL = () => { if (document.pointerLockElement !== this.cv && this.mouseSteer && !this.paused && !this.done) { this.lockLost = performance.now(); this.pause(true); } };
    this.onCvDown = () => { if (this.mouseSteer && !this.paused && document.pointerLockElement !== this.cv) this.lock(); };
    window.addEventListener("mousemove", this.onMM); document.addEventListener("pointerlockchange", this.onPL); this.cv.addEventListener("pointerdown", this.onCvDown);
    this.hud = el("div", "rc-hud", '<div class="rc-cpd" id="rc-cpd"></div><div class="rc-delta" id="rc-delta"></div>' + (this.raceOn ? '<div class="rc-timer rc-rtimer" id="rc-timer"></div>' : "") + '<div class="rc-aim" id="rc-aim"></div>' + '' + (() => { const T = tachoSVG(this.car.def.engine.red); this.tMax = T.max; return '<div class="rc-tacho">' + T.svg + '<div class="rc-tgear" id="rc-gear">1</div><div class="rc-tspd"><b id="rc-kmh">0</b><span>km/h</span></div></div>'; })() + '<div class="rc-info" id="rc-info"></div><div class="rc-hunger rc-tank" id="rc-tank"><span>' + t(this.car.def.elektro ? "dAkku" : "dTank") + '</span><i><b id="rc-tbar"></b></i><em id="rc-tpct"></em></div><div class="rc-cruise" id="rc-cruise"></div><div class="rc-cons" id="rc-cons"></div><div class="rc-help">' + (this.app.settings.manual ? t("dHelp").replace(/ · F (tanken|refuel)/, "") + " · " + t("dHelpM") : t("dHelp")) + (this.opts.besitz != null ? t("dOutHelp") : "") + "</div>");
    app.ui.appendChild(this.hud);
    this.reset();
  }
  reset() {
    if (this.raceOn) {   // Rennen: 9 m vor dem Start-Tor, in Fahrtrichtung
      const G = this.world.race.start, fx = Math.sin(G.a), fz = Math.cos(G.a);
      this.car.fuel = capOf(this.car.def); this.car.setCruise(null);
      this.car.place(new THREE.Vector3(G.x - fx * 9, 0, G.z - fz * 9), new THREE.Vector3(fx, 0, fz));
      this.run.reset(); this.done = false; if (this.res) { this.res.remove(); this.res = null; }
      this.loadGhost(); this.prevP.copy(this.car.p); this.aimYaw = null; this.snapCam(); return;
    }
    const B = this.besitz();
    if (B) {   /* eigenes Auto im Spiel (seit v0.31.3): Start am Parkplatz, Tank wie beim Aussteigen */
      const a = (B.pos.a || 0) * Math.PI / 180; this.car.fuel = B.fuel != null ? Math.min(B.fuel, capOf(this.car.def)) : capOf(this.car.def); this.car.setCruise(null);
      this.car.place(new THREE.Vector3(B.pos.x, 0, B.pos.z), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))); this.snapCam(); return;
    }
    this.car.fuel = capOf(this.car.def); this.car.setCruise(null);   // zurück zum Start = voll getankt (seit v0.26)
    const s = this.world.road.start(8);
    if (!s) { this.app.toast(t("dNoRoad")); this.car.place(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)); }
    else this.car.place(s.p, s.t);
    this.aimYaw = null; this.snapCam();
  }
  loadGhost() { if (!this.ghost) return; const b = this.run.ref(); this.ghost.setTrack(b && b.g); }
  lock() { try { const r = this.cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
  heading() { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(this.car.q); return Math.atan2(f.x, f.z); }
  setMouse(on) {
    this.mouseSteer = on; const u = store.get(KEYS.ui, {}); u.mouseSteer = on; store.set(KEYS.ui, u);
    this.aimYaw = null; this.app.toast(t(on ? "dMouseOn" : "dMouseOff"));
    if (on) this.lock(); else if (document.pointerLockElement === this.cv) document.exitPointerLock();
  }
  // Lenkung (seit v0.12): Tastatur ab 60 km/h geglättet, Maussteuerung richtet das Auto auf die Mausrichtung aus
  steering(dt, inp) {
    const c = this.car, kmh = Math.abs(c.fwdSpeed()) * 3.6, keys = this.app.input.k("KeyA", "KeyD", "ArrowLeft", "ArrowRight");
    if (this.mouseSteer && !keys && c.fwdSpeed() > -1) {
      const hd = this.heading(); if (this.aimYaw == null) this.aimYaw = hd;
      let e = this.aimYaw - hd; e = Math.atan2(Math.sin(e), Math.cos(e));
      if (Math.abs(e) > 1.5) { this.aimYaw = hd + Math.sign(e) * 1.5; e = Math.sign(e) * 1.5; }   // höchstens ~85° vor das Auto zielen
      const yr = this.prevHd == null ? 0 : Math.atan2(Math.sin(hd - this.prevHd), Math.cos(hd - this.prevHd)) / Math.max(dt, 1e-3);
      // Wunsch-Drehrate aus dem Richtungsfehler (begrenzt auf ~1,1 g Querbeschleunigung), daraus der Lenkwinkel wie beim Einspurmodell + Korrektur
      const d = c.def, v = Math.max(Math.abs(c.fwdSpeed()), 4), wb = Math.abs(d.wheels[0][1] - d.wheels[2][1]) || 2.6, maxA = d.steer * Math.PI / 180 / (1 + Math.max(0, v - 8) / 22 * (d.steerSens || 1));
      const rmax = 11 / v, rdes = clamp(e * 2.4, -rmax, rmax);
      const cmd = clamp(-rdes * wb / (v * maxA) + (yr - rdes) * 0.35, -1, 1);
      this.stM += (cmd - this.stM) * (1 - Math.exp(-dt * 7)); inp.steer = this.stM; this.stS = inp.steer;
    } else {
      if (this.mouseSteer) this.aimYaw = null;
      const sm = clamp((this.app.settings.steerSmooth == null ? 100 : this.app.settings.steerSmooth) / 100, 0, 2);   // Stärke aus den Einstellungen (seit v0.13), 0 = aus
      const f = clamp((kmh - 60) / 100, 0, 1) * sm;   // ab 60 km/h glätten, bei 160 km/h voll
      if (f > 0 && !this.app.input.pad) { const tau = 0.04 + 0.32 * f, target = inp.steer * (1 - Math.min(0.6, 0.3 * f)); this.stS += (target - this.stS) * (1 - Math.exp(-dt / tau)); inp.steer = this.stS; }
      else this.stS = inp.steer;
      this.stM = inp.steer;
    }
    this.prevHd = this.heading();
  }
  besitz() { const i = this.opts.besitz; if (i == null) return null; const c = (save().autos || [])[i]; return c && c.pos ? c : null; }
  aussteigen() {
    const B = this.besitz(), c = this.car; if (!B) return;
    if (c.v.length() > 1.5) { this.app.toast(t("dOutSlow")); return; }
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(c.q), a = Math.atan2(f.x, f.z), g = this.world.ground(c.p.x, c.p.z, {});
    B.pos = { x: Math.round(c.p.x * 100) / 100, z: Math.round(c.p.z * 100) / 100, y: Math.round(g.h * 100) / 100, a: Math.round(a * 1800 / Math.PI) / 10 }; B.fuel = Math.round(c.fuel * 100) / 100; persist();
    const s = (c.def.size ? c.def.size[0] : 1.8) / 2 + 0.8;
    this.app.go("play", { spawn: { x: c.p.x + Math.cos(a) * s, z: c.p.z - Math.sin(a) * s, h: a } });
  }
  snapCam() { const c = this.car; this.camRel = this.lookRel = null; this.camPos.copy(c.p).add(new THREE.Vector3(0, 3, -8).applyQuaternion(c.q)); this.camLook.copy(c.p); this.camDir.set(0, 0, 1).applyQuaternion(c.q).setY(0).normalize(); this.hq.copy(c.q); this.ly = this.lp = 0; }
  key(e) {
    if (e.code === "Escape") { if (performance.now() - this.lockLost < 400) return true; if (this.done) return true; this.pause(!this.paused); return true; }
    if (this.paused || this.done) return false;
    if (e.code === "KeyJ" && !e.repeat) { this.setMouse(!this.mouseSteer); return true; }
    if ((e.code === "AltLeft" || e.code === "AltRight") && this.mouseSteer) return true;
    if ((e.code === "AltLeft" || e.code === "AltRight") && !e.repeat) { this.alt = true; this.altRef = { x: this.mp.x, y: this.mp.y }; return true; }
    if (e.code === "AltLeft" || e.code === "AltRight") return true;
    if (e.code === "KeyC") { this.camMode = this.camMode === 2 ? 0 : 2; return true; }
    if (e.code === "KeyE" && !e.repeat && this.besitz() && !this.car.cruise) { this.aussteigen(); return true; }
    if (e.code === "KeyR") { this.reset(); return true; }
    if (e.code === "KeyM" && !e.repeat) { STUMM = !STUMM; this.app.toast(t(STUMM ? "dSndOff" : "dSndOn")); return true; }
    if (e.code === "KeyT" && !e.repeat) {   // Tempomat an/aus (seit v0.26)
      const c = this.car; if (c.cruise) { c.setCruise(null); this.app.toast(t("dCruiseOff")); }
      else { const v = c.fwdSpeed() * 3.6; if (v < 20) this.app.toast(t("dCruiseMin")); else c.setCruise(Math.round(v / 5) * 5 / 3.6); }
      return true;
    }
    if ((e.code === "KeyE" || e.code === "KeyQ") && this.car.cruise) { const c = this.car.cruise; c.v = Math.max(20, Math.round(c.v * 3.6 / 5) * 5 + (e.code === "KeyE" ? 5 : -5)) / 3.6; return true; }
    if (this.app.settings.manual) {   // Manuelle Schaltung (seit v0.15): Umschalt hoch, F runter; Tanken dann mit G
      if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) { this.schalten(1); return true; }
      if (e.code === "KeyF" && !e.repeat) { this.schalten(-1); return true; }
      if (e.code === "KeyG" && !e.repeat) { this.tanken(); return true; }
      return false;
    }
    if (e.code === "KeyF" && !e.repeat) { this.tanken(); return true; }
    return false;
  }
  schalten(dir) {
    const c = this.car; c.manual = true;
    const r = dir > 0 ? c.shiftUp() : c.shiftDown();
    if (r === "rpm") this.app.toast(t("dShRpm"), 1200); else if (r === "fast") this.app.toast(t("dShFast"), 1200);
  }
  pause(on) {
    this.paused = on;
    if (this.pm) { this.pm.remove(); this.pm = null; }
    if (!on) { if (this.mouseSteer) this.lock(); return; }
    if (document.pointerLockElement === this.cv) document.exitPointerLock();
    this.pm = el("div", "rc-pause", "<h2>" + t("dPause") + '</h2><button data-d="go">' + t("dGo") + '</button><button data-d="restart">' + t(this.raceOn ? "dRestartR" : "dRestart") + "</button>" + (this.opts.fromTracks ? '<button data-d="tracks">' + t("dTracks") + "</button>" : "") +
      (this.opts.fromEditor ? '<button data-d="editor">' + t("dEditor") + "</button>" : "") + (this.opts.fromCars ? '<button data-d="cars">' + t("dCarEd") + "</button>" : "") + (this.besitz() ? '<button data-d="out">' + t("dOut") + "</button>" : "") + '<button data-d="menu">' + t("dMenu") + "</button>" +
      '<div class="rc-pfov"><label>' + t("dFov") + ' <b id="rc-pfv">' + (this.app.settings.fov == null ? 55 : this.app.settings.fov) + '°</b></label><input type="range" min="40" max="100" step="1" value="' + (this.app.settings.fov == null ? 55 : this.app.settings.fov) + '" data-pfov></div>');
    this.pm.addEventListener("input", (e) => { if (!e.target.hasAttribute || !e.target.hasAttribute("data-pfov")) return; const S = this.app.settings; S.fov = +e.target.value; store.set(KEYS.settings, S); const b = this.pm.querySelector("#rc-pfv"); if (b) b.textContent = S.fov + "°"; });
    this.pm.addEventListener("click", (e) => {
      const b = e.target.closest("[data-d]"); if (!b) return; const a = b.getAttribute("data-d");
      if (a === "out") { this.pause(false); this.aussteigen(); return; }
      if (a === "go") this.pause(false); else if (a === "restart") { this.reset(); this.pause(false); } else if (a === "tracks") this.app.go("menu", { tracks: true }); else if (a === "editor") this.app.go("editor"); else if (a === "cars") this.app.go("cars"); else this.app.go("menu");
    });
    this.app.ui.appendChild(this.pm);
  }
  update(dt) {
    const man = !!this.app.settings.manual, c = this.car; c.manual = man;
    const inp = this.app.input.drive(dt, man);
    if (man && !this.paused && !this.done) { if (inp.up) this.schalten(1); if (inp.down) this.schalten(-1); }
    if (inp.pause) this.pause(!this.paused);
    if (this.done) { inp.throttle = 0; inp.brake = 1; inp.steer = 0; }
    if (!this.paused) { this.steering(dt, inp); c.update(dt, inp); }
    // Kamera: 0 = Verfolger, 1 = weit, 2 = Motorhaube
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(c.q); fwd.y = 0; fwd.normalize();
    const vdir = c.v.clone().setY(0); const sp = vdir.length(); if (sp > 3) fwd.lerp(vdir.normalize(), 0.35).normalize();
    if (this.mouseSteer && this.aimYaw != null && !this.paused) fwd.set(Math.sin(this.aimYaw), 0, Math.cos(this.aimYaw));   // Maussteuerung: Kamera schaut in Zielrichtung
    const cam = this.app.engine.camera, hc = Object.assign({ x: 0, y: 0.75, z: 0.6, pitch: 0, fov: 55 }, c.def.cam || {}), UP = new THREE.Vector3(0, 1, 0);
    // Umschauen mit gehaltener Alt-Taste (Maus relativ zur Position beim Drücken); beim Loslassen weich zurück
    const W = Math.max(400, innerWidth), H = Math.max(300, innerHeight), hood = this.camMode === 2;
    const ty = this.alt && !this.paused ? clamp(-(this.mp.x - this.altRef.x) / W * 3.4, hood ? -2.6 : -3.1, hood ? 2.6 : 3.1) : 0;
    const tp = this.alt && !this.paused ? clamp((this.mp.y - this.altRef.y) / H * 1.6, hood ? -0.9 : -0.5, hood ? 0.9 : 1.2) : 0;
    const kl = 1 - Math.exp(-dt * (this.alt ? 14 : 4.5)); this.ly += (ty - this.ly) * kl; this.lp += (tp - this.lp) * kl;
    if (hood) {
      if (!this.hqInit) { this.hq.copy(c.q); this.hqInit = true; }
      this.hq.slerp(c.q, 1 - Math.exp(-dt * 11));   /* Blick folgt dem Auto minimal verzögert */
      cam.position.copy(c.p).add(new THREE.Vector3(hc.x, hc.y, hc.z).applyQuaternion(c.q));
      cam.quaternion.copy(this.hq).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.ly)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -this.lp + (hc.pitch || 0) * Math.PI / 180));
      this.camPos.copy(cam.position); this.camLook.copy(c.p); this.camRel = this.lookRel = null;
    } else {
      this.hqInit = false;
      this.camDir.lerp(fwd, 1 - Math.exp(-dt * (this.mouseSteer && this.aimYaw != null ? 9 : 2.2))); if (this.camDir.lengthSq() < 1e-6) this.camDir.copy(fwd); this.camDir.normalize();   /* Blickrichtung hängt träge hinter der Fahrtrichtung */
      // seit v0.16: Abstand wächst mit dem Tempo nur noch linear bis +1,5 m bei 300 km/h (weich animiert);
      // geglättet wird der Versatz zum Auto, nicht die Weltposition – so fällt die Kamera bei hohem Tempo nicht mehr zurück
      this.camX = (this.camX || 0) + (clamp(sp / (300 / 3.6), 0, 1) * 1.5 - (this.camX || 0)) * (1 - Math.exp(-dt * 1.6));
      const dist = this.zoom + this.camX, ht = 0.6 + this.zoom * 0.38;
      const want = c.p.clone().addScaledVector(this.camDir, -dist).add(new THREE.Vector3(0, ht, 0));
      if (!this.camRel) this.camRel = this.camPos.clone().sub(c.p);
      this.camRel.lerp(want.clone().sub(c.p), 1 - Math.exp(-dt * 3.4)); this.camPos.copy(c.p).add(this.camRel);
      const g0 = this.world.ground(this.camPos.x, this.camPos.z, {}); if (this.camPos.y < g0.h + 1) this.camPos.y = g0.h + 1;
      if (!this.lookRel) this.lookRel = this.camLook.clone().sub(c.p);
      this.lookRel.lerp(this.camDir.clone().multiplyScalar(4).add(new THREE.Vector3(0, 1.3, 0)), 1 - Math.exp(-dt * 5)); this.camLook.copy(c.p).add(this.lookRel);
      let cp = this.camPos.clone(), lk = this.camLook.clone();
      if (Math.abs(this.ly) + Math.abs(this.lp) > 0.002) {   /* Kamera um das Auto herumschwenken */
        const P = c.p.clone().add(new THREE.Vector3(0, 1.2, 0)), rel = cp.clone().sub(P), len = rel.length(), hr = Math.hypot(rel.x, rel.z) || 1e-3;
        const el = clamp(Math.atan2(rel.y, hr) + this.lp, -0.15, 1.45), hd = new THREE.Vector3(rel.x, 0, rel.z).normalize().applyAxisAngle(UP, this.ly);
        cp = P.clone().addScaledVector(hd, Math.cos(el) * len).add(new THREE.Vector3(0, Math.sin(el) * len, 0));
        const g1 = this.world.ground(cp.x, cp.z, {}); if (cp.y < g1.h + 0.8) cp.y = g1.h + 0.8;
        lk.lerp(P, clamp((Math.abs(this.ly) + Math.abs(this.lp)) * 4, 0, 1));
      }
      cam.position.copy(cp); cam.lookAt(lk);
    }
    const fs = this.app.settings.fov == null ? 55 : this.app.settings.fov;   // Sichtfeld aus den Einstellungen (seit v0.16), Motorhaube um gleich viel verschoben
    cam.fov = clamp((hood ? hc.fov + fs - 55 : fs) + clamp(sp * 0.35, 0, 14), 20, 130); cam.updateProjectionMatrix();
    this.app.engine.focus(c.p);
    if (this.msnd) this.msnd.set(c.rpm, c.load || 0, !this.paused && !STUMM && c.fuel > 0);
    if (this.csnd) this.csnd.update(this.paused ? 0 : dt, c, this.world, !this.paused);
    this.raceHud(dt); this.fuelHud(dt);
    // Anzeige
    const kmh = Math.round(Math.abs(c.fwdSpeed()) * 3.6);
    this.set("rc-kmh", kmh); this.set("rc-gear", c.gear === -1 ? "R" : c.gear === 0 ? "N" : c.gear);
    // Nadel mit leichter Trägheit; ab 92 % der Drehzahlgrenze leuchtet der Gang (Schaltpunkt)
    this.nd = this.nd == null ? c.rpm : this.nd + (c.rpm - this.nd) * (1 - Math.exp(-dt * 18));
    const nd = this.ndEl || (this.ndEl = document.getElementById("rc-needle")); if (nd) nd.setAttribute("transform", "rotate(" + tachoWinkel(this.nd, this.tMax).toFixed(2) + " 130 130)");
    const ge = this.geEl || (this.geEl = document.getElementById("rc-gear")); if (ge) ge.classList.toggle("rc-shift", c.rpm > c.def.engine.red * 0.92);
    const wk = c.wh.map((w) => (w.contact ? (w.kind === "road" ? "■" : w.kind === "curb" ? "▣" : "□") : "·")).join("");
    this.set("rc-info", t("dDrive") + ": " + DRIVES[c.def.drive][this.app.lang] + " · " + Math.round(c.rpm) + " U/min · " + wk);
  }
  raceHud(dt) {
    const aim = document.getElementById("rc-aim"); if (aim) { const on = this.mouseSteer && !this.paused && !this.done; aim.style.display = on ? "" : "none"; aim.textContent = on && document.pointerLockElement !== this.cv ? t("dMouseLock") : ""; aim.classList.toggle("rc-aimtxt", on && document.pointerLockElement !== this.cv); }
    if (!this.raceOn) { this.set("rc-cpd", ""); return; }
    const r = this.run, c = this.car;
    if (!this.paused) { r.update(dt, this.prevP, c.p, { p: c.group.position, q: c.group.quaternion }); this.prevP.copy(c.p); }
    if (r.ghostNew) { r.ghostNew = false; if (r.lapMode && r.state === "run") this.loadGhost(); }
    this.ghost.update(this.paused ? this.ghostT : (this.ghostT = r.ghostTime()));
    const nid = r.nextId(); this.gates.build(this.world.race, { next: nid, done: r.state === "run" ? r.next : 0, dim: true });
    const G = r.nextGate(), n = r.r.cps.length;
    this.set("rc-cpd", G ? (nid === "start" ? (r.state === "ready" ? t("dNextStart") : t("dNextSF")) : nid === "finish" ? t("dNextFin") : t("dNextCp").replace("{n}", nid + 1).replace("{m}", n)) + " · " + Math.round(Math.hypot(G.x - c.p.x, G.z - c.p.z)) + " m" : "");
    const de = document.getElementById("rc-delta"), m = r.msg;
    if (de) {
      let txt = "", cls = "";
      if (m) { txt = (m.lap ? (m.best && m.delta != null ? t("dNewBest") + "  " : m.n ? t("dLapMsg").replace("{n}", m.n) + "  " : "") : "") + fmtTime(m.t) + (m.delta != null ? "  " + fmtDelta(m.delta) : ""); cls = m.delta == null ? "" : m.delta < 0 ? "rc-good" : "rc-bad"; }
      if (de.textContent !== txt) de.textContent = txt; de.className = "rc-delta " + cls; de.style.opacity = m ? String(Math.min(1, (3 - m.age) * 2)) : "0";
    }
    const B = r.best, L = [];
    if (r.lapMode) {
      L.push(r.state === "run" ? "<b>" + t("dLapN").replace("{n}", r.lap).replace("{m}", r.r.laps) + "  " + fmtTime(r.lapT) + "</b>" : r.state === "ready" ? t("dGoLine") : "");
      if (r.state !== "ready") L.push(t("dTotal") + " " + fmtTime(r.t)); L.push(t("dBestLap") + " " + fmtTime(B.lap && B.lap.t));
    } else {
      L.push(r.state === "run" ? "<b>" + t("dTime") + "  " + fmtTime(r.t) + "</b>" : r.state === "ready" ? t("dGoLine") : ""); L.push(t("dBestRun") + " " + fmtTime(B.run && B.run.t));
    }
    if (this.ghost.g) L.push('<small>' + t("dGhost") + "</small>");
    const tx = document.getElementById("rc-timer"), h = L.filter(Boolean).join("<br>"); if (tx && tx.innerHTML !== h) tx.innerHTML = h;
    if (r.state === "done" && !this.done) this.zeigeErgebnis();
  }
  // Ergebnis nach dem Ziel (seit v0.12)
  zeigeErgebnis() {
    this.done = true; const r = this.run, R = r.result, lap = r.lapMode;
    if (document.pointerLockElement === this.cv) document.exitPointerLock();
    let h = "<h2>" + t("dDone") + "</h2><p class='rc-resbig'>" + t("dResT") + " <b>" + fmtTime(R.total) + "</b></p>";
    if (R.better && R.old != null) h += "<p class='rc-resgood'>" + t("dResBest") + "  " + fmtDelta(R.total - R.old) + "</p>"; else if (R.better) h += "<p class='rc-resgood'>" + t("dResBest") + "</p>";
    else h += "<p>" + t("dResOld") + " " + fmtTime(R.old) + "  <span class='rc-resbad'>" + fmtDelta(R.total - R.old) + "</span></p>";
    if (lap) h += "<div class='rc-reslaps'>" + R.laps.map((x, i) => "<span" + (x === R.bestLap ? " class='rc-resgood'" : "") + ">" + t("dLapMsg").replace("{n}", i + 1) + " " + fmtTime(x) + "</span>").join("") + "</div><p>" + t("dBestLap") + " " + fmtTime(r.best.lap && r.best.lap.t) + "</p>";
    h += '<button data-d="again" class="rc-pri">' + t("dAgain") + "</button>" + (this.opts.fromTracks ? '<button data-d="tracks">' + t("dTracks") + "</button>" : "") + (this.opts.fromEditor ? '<button data-d="editor">' + t("dEditor") + "</button>" : "") + '<button data-d="menu">' + t("dMenu") + "</button>";
    this.res = el("div", "rc-pause rc-result", h);
    this.res.addEventListener("click", (e) => { const b = e.target.closest("[data-d]"); if (!b) return; const a = b.getAttribute("data-d"); if (a === "again") { this.reset(); if (this.mouseSteer) this.lock(); } else if (a === "tracks") this.app.go("menu", { tracks: true }); else if (a === "editor") this.app.go("editor"); else this.app.go("menu"); });
    this.app.ui.appendChild(this.res);
  }
  // Tanken wie Essen (seit v0.26): ein Kanister = 10 Liter. In der Testfahrt unbegrenzt, im Spiel später an der Tankstelle bzw. mit Kanister aus dem Inventar.
  tanken() {
    if (this.car.def.elektro) { this.app.toast(t("dEvF")); return; }
    const c = this.car, cap = c.def.tank, add = Math.min(10, cap - c.fuel);
    if (add < 0.05) { this.app.toast(t("dFull")); return; }
    c.fuel += add; this.app.toast(t("dFuel").replace("{l}", add.toFixed(1).replace(".", this.app.lang === "en" ? "." : ",")).replace("{p}", Math.round(c.fuel / cap * 100)));
  }
  fuelHud(dt) {
    const c = this.car, ev = c.def.elektro, cap = capOf(c.def);
    // Laden (seit v0.27): E-Auto steht auf einer Ladeplatte (Boden „Ladeplatte“ aus dem Haus-Editor) → Akku füllt sich, bei 11 kW in etwa 50 s
    this.laedt = ev && Math.abs(c.fwdSpeed()) < 0.6 && this.aufLadeplatte();
    if (this.laedt) c.fuel = Math.min(cap, c.fuel + cap * 0.02 * Math.min(4, c.def.ladeKW / 11) * dt);
    const p = c.fuel / cap, b = document.getElementById("rc-tbar"), pe = document.getElementById("rc-tpct"), box = document.getElementById("rc-tank");
    if (b) { b.style.width = (p * 100).toFixed(1) + "%"; b.style.background = ""; }
    if (pe) pe.textContent = Math.ceil(p * 100) + " %"; if (box) box.classList.toggle("rc-low", p < 0.15);
    const v = Math.abs(c.fwdSpeed()), now = v > 1 ? c.flow / v * 100000 : 0; this.consS += (Math.min(now, 99) - this.consS) * (1 - Math.exp(-dt * 1.5));
    const avg = c.dist > 200 ? c.used / c.dist * 100000 : null, fx = (n) => n == null ? "–" : n.toFixed(1).replace(".", this.app.lang === "en" ? "." : ",");
    const rng = avg ? Math.round(c.fuel / (avg * c.fuelX) * 100) : null;
    this.set("rc-cons", c.fuel <= 0 ? t(ev ? "dEmptyE" : "dEmpty") : t(ev ? "dConsE" : "dCons").replace("{n}", v > 1 ? fx(this.consS) : "–").replace("{a}", fx(avg)).replace("{r}", rng == null ? "–" : rng));
    this.set("rc-cruise", this.laedt ? t("dLaedt").replace("{p}", Math.floor(p * 100)) : c.cruise ? t("dCruise").replace("{v}", Math.round(c.cruise.v * 3.6)) : "");
  }
  // steht das Auto auf einer Ladeplatte eines Hauses (Erdgeschoss)?
  aufLadeplatte() {
    const P = this.car.p;
    for (const h of this.world.houses) {
      const S = h.b && h.b.strom; if (!S || Math.abs(h.e.x - P.x) > 80 || Math.abs(h.e.z - P.z) > 80 || Math.abs(P.y - h.e.y) > 2.5) continue;
      const q = h.toLocal(P.x, P.z), cx = Math.floor(q.x), cz = Math.floor(q.z);
      if (S.some((c) => c[2] === 0 && c[0] === cx && c[1] === cz)) return true;
    }
    return false;
  }
  set(id, v) { const e = document.getElementById(id); if (e && e.textContent !== String(v)) e.textContent = v; }
  dispose() { this.app.engine.renderer.domElement.removeEventListener("wheel", this.onWh); if (this.msnd) this.msnd.stop(); if (this.csnd) this.csnd.stop(); window.removeEventListener("pointermove", this.onMP); window.removeEventListener("keyup", this.onKU); window.removeEventListener("blur", this.onBl); this.gates.dispose(); if (this.ghost) this.ghost.dispose(); if (this.res) this.res.remove(); window.removeEventListener("mousemove", this.onMM); document.removeEventListener("pointerlockchange", this.onPL); this.cv.removeEventListener("pointerdown", this.onCvDown); if (document.pointerLockElement === this.cv) document.exitPointerLock(); this.car.dispose(); this.hud.remove(); if (this.pm) this.pm.remove(); }
}
