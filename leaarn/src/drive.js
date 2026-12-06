// ===== drive.js · Testfahrt: Auto auf der Strecke, Verfolgerkamera (3rd Person), Anzeige =====
import { MotorSound, audioCtx, sndOf } from "le/motorsound.js";
import * as THREE from "three";
import { t, addTexts, L2, clamp, el } from "le/core.js";
import { Car } from "le/car.js";
import { Race, CheckpointMarkers, fmtTime, fmtDelta } from "le/race.js";
import { aktuellesAuto } from "le/autos.js";
import { capOf } from "le/car.js";
import { save, persist } from "le/save.js";

addTexts({
  dHelp: L2("W/↑ Gas · S/↓ Bremse, im Stand rückwärts · A/D lenken · Leertaste Handbremse · T Tempomat (Q/E −/+ 5 km/h) · F tanken · C Kamera (Mausrad: Abstand) · M Motorsound · Alt halten: umschauen · R zurück zum Start · Esc Pause", "W/↑ throttle · S/↓ brake, reverse when stopped · A/D steer · Space handbrake · T cruise control (Q/E −/+ 5 km/h) · F refuel · C camera (wheel: distance) · M engine sound · hold Alt: look around · R back to start · Esc pause"),
  dTank: L2("Tank", "Fuel"), dAkku: L2("Akku", "Battery"), dEvF: L2("E-Auto: auf einer Ladeplatte anhalten, dann lädt der Akku.", "Electric car: stop on a charging pad to charge the battery."),
  dLaedt: L2("⚡ Lädt · {p} %", "⚡ Charging · {p} %"), dEmptyE: L2("Akku leer! Zu einer Ladeplatte schieben lassen (R = zurück zum Start).", "Battery empty! R = back to start."), dConsE: L2("{n} kWh/100 km · Ø {a} · Reichweite {r} km", "{n} kWh/100 km · avg {a} · range {r} km"), dCruise: L2("Tempomat {v} km/h", "Cruise {v} km/h"), dCruiseOff: L2("Tempomat aus", "Cruise off"), dCruiseMin: L2("Tempomat ab 20 km/h", "Cruise control from 20 km/h"),
  dEmpty: L2("Tank leer! F zum Tanken.", "Out of fuel! F to refuel."), dFuel: L2("Getankt: +{l} l · Tank {p} %", "Refuelled: +{l} l · fuel {p} %"), dFull: L2("Der Tank ist voll.", "The tank is full."),
  dCons: L2("{n} l/100 km · Ø {a} · Reichweite {r} km", "{n} l/100 km · avg {a} · range {r} km"), dCarEd: L2("Zum Auto-Ersteller", "To car creator"),
  dPause: L2("Pause", "Paused"), dGo: L2("Weiterfahren", "Continue"), dRestart: L2("Zum Start", "Back to start"), dEditor: L2("Zum Map-Editor", "To map editor"), dMenu: L2("Hauptmenü", "Main menu"),
  dNoRoad: L2("Keine Straße in der Szene – im Developer Tool erst eine Strecke bauen.", "No road in the scene – build a track in the developer tool first."),
  dLap: L2("Runde", "Lap"), dBest: L2("Beste", "Best"), dLast: L2("Letzte", "Last"), dGoLine: L2("Über die Startlinie fahren, dann läuft die Zeit", "Cross the start line to start the timer"),
  dNewBest: L2("Neue Bestzeit", "New best lap"), dRaceNo: L2("Für ein Test-Rennen braucht die Hauptstrecke einen Rundkurs – jetzt Testfahrt.", "A test race needs the main road to be a circuit – starting a test drive."), dDrive: L2("Antrieb", "Drive"), dSurf: { de: "Untergrund", en: "Surface" }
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
    { const ac = audioCtx(); this.msnd = ac ? new MotorSound(sndOf(this.car.def), ac) : null; if (this.msnd) this.msnd.red = this.car.def.engine.red; }   /* Motorsound live (seit v0.31), M = stumm */
    this.zoom = 7.4; this.onWh = (e) => { if (this.paused) return; e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0012), 3.2, 26); };   /* seit v0.31.3: eine Außenansicht, Mausrad = Abstand */
    this.app.engine.renderer.domElement.addEventListener("wheel", this.onWh, { passive: false });
    this.camMode = 0; this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.paused = false;
    this.camDir = new THREE.Vector3(0, 0, 1); this.hq = new THREE.Quaternion(); this.hqInit = false;   /* seit v0.30.2: träge Kamera */
    this.alt = false; this.altRef = { x: 0, y: 0 }; this.mp = { x: innerWidth / 2, y: innerHeight / 2 }; this.ly = 0; this.lp = 0;   /* Alt gehalten = Umschauen */
    this.onMP = (e) => { this.mp.x = e.clientX; this.mp.y = e.clientY; };
    this.onKU = (e) => { if (e.code === "AltLeft" || e.code === "AltRight") this.alt = false; };
    this.onBl = () => { this.alt = false; };
    window.addEventListener("pointermove", this.onMP); window.addEventListener("keyup", this.onKU); window.addEventListener("blur", this.onBl);
    const race = !!this.opts.race;
    if (race && !(this.world.road && this.world.road.closed && this.world.road.S.length > 1)) { this.app.toast(t("dRaceNo")); this.opts.race = false; }
    this.race = new Race(this.world, this.opts.race); this.cpm = new CheckpointMarkers(this.world, this.opts.race); this.cpm.build();
    this.hud = el("div", "le-hud", '<div class="le-cpd" id="le-cpd"></div><div class="le-delta" id="le-delta"></div>' + (this.opts.race ? '<div class="le-timer" id="le-timer"></div>' : "") + '<div class="le-spd"><b id="le-kmh">0</b><span>km/h</span></div><div class="le-gear" id="le-gear">1</div>' +
      '<div class="le-rpm"><i id="le-rpmb"></i></div><div class="le-info" id="le-info"></div><div class="le-hunger le-tank" id="le-tank"><span>' + t(this.car.def.elektro ? "dAkku" : "dTank") + '</span><i><b id="le-tbar"></b></i><em id="le-tpct"></em></div><div class="le-cruise" id="le-cruise"></div><div class="le-cons" id="le-cons"></div><div class="le-help">' + t("dHelp") + (this.opts.besitz != null ? t("dOutHelp") : "") + "</div>");
    app.ui.appendChild(this.hud);
    this.reset();
  }
  reset() {
    const B = this.besitz();
    if (B) {   /* eigenes Auto im Spiel (seit v0.31.3): Start am Parkplatz, Tank wie beim Aussteigen */
      const a = (B.pos.a || 0) * Math.PI / 180; this.car.fuel = B.fuel != null ? Math.min(B.fuel, capOf(this.car.def)) : capOf(this.car.def); this.car.setCruise(null);
      this.car.place(new THREE.Vector3(B.pos.x, 0, B.pos.z), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))); this.snapCam(); return;
    }
    this.car.fuel = capOf(this.car.def); this.car.setCruise(null);   // zurück zum Start = voll getankt (seit v0.26)
    const s = this.world.road.start(8);
    if (!s) { this.app.toast(t("dNoRoad")); this.car.place(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)); }
    else this.car.place(s.p, s.t);
    if (this.race) this.race.reset();
    this.snapCam();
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
    if (e.code === "Escape") { this.pause(!this.paused); return true; }
    if (this.paused) return false;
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
    if (e.code === "KeyF" && !e.repeat) { this.tanken(); return true; }
    return false;
  }
  pause(on) {
    this.paused = on;
    if (this.pm) { this.pm.remove(); this.pm = null; }
    if (!on) return;
    this.pm = el("div", "le-pause", "<h2>" + t("dPause") + '</h2><button data-d="go">' + t("dGo") + '</button><button data-d="restart">' + t("dRestart") + "</button>" +
      (this.opts.fromEditor ? '<button data-d="editor">' + t("dEditor") + "</button>" : "") + (this.opts.fromCars ? '<button data-d="cars">' + t("dCarEd") + "</button>" : "") + (this.besitz() ? '<button data-d="out">' + t("dOut") + "</button>" : "") + '<button data-d="menu">' + t("dMenu") + "</button>");
    this.pm.addEventListener("click", (e) => {
      const b = e.target.closest("[data-d]"); if (!b) return; const a = b.getAttribute("data-d");
      if (a === "out") { this.pause(false); this.aussteigen(); return; }
      if (a === "go") this.pause(false); else if (a === "restart") { this.reset(); this.pause(false); } else if (a === "editor") this.app.go("editor"); else if (a === "cars") this.app.go("cars"); else this.app.go("menu");
    });
    this.app.ui.appendChild(this.pm);
  }
  update(dt) {
    const c = this.car, inp = this.app.input.drive(dt);
    if (inp.pause) this.pause(!this.paused);
    if (!this.paused) c.update(dt, inp);
    // Kamera: 0 = Verfolger, 1 = weit, 2 = Motorhaube
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(c.q); fwd.y = 0; fwd.normalize();
    const vdir = c.v.clone().setY(0); const sp = vdir.length(); if (sp > 3) fwd.lerp(vdir.normalize(), 0.35).normalize();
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
      this.camDir.lerp(fwd, 1 - Math.exp(-dt * 2.2)); if (this.camDir.lengthSq() < 1e-6) this.camDir.copy(fwd); this.camDir.normalize();   /* Blickrichtung hängt träge hinter der Fahrtrichtung */
      // seit v0.34: Abstand bleibt fast gleich – bei hohem Tempo weich bis 1,5 m weiter weg (ab ~160 km/h ganz), die Kamera hängt nicht mehr mit dem Tempo hinterher
      this.camX = (this.camX || 0) + (clamp(sp / 45, 0, 1) * 1.5 - (this.camX || 0)) * (1 - Math.exp(-dt * 1.6));
      const dist = this.zoom + this.camX, ht = 0.6 + this.zoom * 0.38;
      const want = c.p.clone().addScaledVector(this.camDir, -dist).add(new THREE.Vector3(0, ht, 0));
      if (!this.camRel) this.camRel = this.camPos.clone().sub(c.p);
      this.camRel.lerp(want.clone().sub(c.p), 1 - Math.exp(-dt * 3.4)); this.camPos.copy(c.p).add(this.camRel);   /* Versatz zum Auto wird weich nachgeführt, nicht die Weltposition */
      const g0 = this.world.ground(this.camPos.x, this.camPos.z, {}); if (this.camPos.y < g0.h + 1) this.camPos.y = g0.h + 1;
      if (!this.lookRel) this.lookRel = this.camLook.clone().sub(c.p);
      this.lookRel.lerp(this.camDir.clone().multiplyScalar(4).add(new THREE.Vector3(0, 1.3, 0)), 1 - Math.exp(-dt * 5)); this.camLook.copy(c.p).add(this.lookRel);   /* Blickpunkt ebenfalls relativ (seit v0.34) */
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
    cam.fov = (hood ? hc.fov : 55) + clamp(sp * 0.35, 0, 14); cam.updateProjectionMatrix();
    this.app.engine.focus(c.p);
    if (this.msnd) this.msnd.set(c.rpm, c.load || 0, !this.paused && !STUMM && c.fuel > 0);
    this.raceHud(dt); this.fuelHud(dt);
    // Anzeige
    const kmh = Math.round(Math.abs(c.fwdSpeed()) * 3.6);
    this.set("le-kmh", kmh); this.set("le-gear", c.gear === -1 ? "R" : c.gear === 0 ? "N" : c.gear);
    const rb = document.getElementById("le-rpmb"); if (rb) { const r = clamp(c.rpm / c.def.engine.red, 0, 1.05); rb.style.width = r * 100 + "%"; rb.style.background = r > 0.92 ? "#E8503A" : "#E8A04A"; }
    const wk = c.wh.map((w) => (w.contact ? (w.kind === "road" ? "■" : w.kind === "curb" ? "▣" : "□") : "·")).join("");
    this.set("le-info", t("dDrive") + ": " + DRIVES[c.def.drive][this.app.lang] + " · " + Math.round(c.rpm) + " U/min · " + wk);
  }
  raceHud(dt) {
    const r = this.race; if (!this.paused) r.update(dt, this.car.p);
    const tg = r.target(); this.set("le-cpd", tg ? Math.max(0, Math.round(tg.m)) + " m" : "");
    if (tg) { if (this.hl !== tg.d) { this.hl = tg.d; this.cpm.highlight(tg.d); } }
    const de = document.getElementById("le-delta"), m = r.msg;
    if (de) {
      let txt = "", cls = "";
      if (m) { txt = m.lap ? (m.best && m.delta != null ? t("dNewBest") + " " : "") + fmtTime(m.t) + (m.delta != null ? "  " + fmtDelta(m.delta) : "") : fmtTime(m.t) + (m.delta != null ? "  " + fmtDelta(m.delta) : ""); cls = m.delta == null ? "" : m.delta < 0 ? "le-good" : "le-bad"; }
      if (de.textContent !== txt) de.textContent = txt; de.className = "le-delta " + cls; de.style.opacity = m ? String(Math.min(1, (3 - m.age) * 2)) : "0";
    }
    if (this.opts.race) {
      const lines = r.running ? [t("dLap") + " " + r.lap + "  " + fmtTime(r.t)] : [t("dGoLine")];
      lines.push(t("dBest") + " " + fmtTime(r.best && r.best.t)); if (r.last != null) lines.push(t("dLast") + " " + fmtTime(r.last));
      const tx = document.getElementById("le-timer"), h = lines.join("<br>"); if (tx && tx.innerHTML !== h) tx.innerHTML = h;
    }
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
    const p = c.fuel / cap, b = document.getElementById("le-tbar"), pe = document.getElementById("le-tpct"), box = document.getElementById("le-tank");
    if (b) { b.style.width = (p * 100).toFixed(1) + "%"; b.style.background = p < 0.15 ? "#ED6A5E" : "#E3C567"; }
    if (pe) pe.textContent = Math.ceil(p * 100) + " %"; if (box) box.classList.toggle("le-low", p < 0.15);
    const v = Math.abs(c.fwdSpeed()), now = v > 1 ? c.flow / v * 100000 : 0; this.consS += (Math.min(now, 99) - this.consS) * (1 - Math.exp(-dt * 1.5));
    const avg = c.dist > 200 ? c.used / c.dist * 100000 : null, fx = (n) => n == null ? "–" : n.toFixed(1).replace(".", this.app.lang === "en" ? "." : ",");
    const rng = avg ? Math.round(c.fuel / (avg * c.fuelX) * 100) : null;
    this.set("le-cons", c.fuel <= 0 ? t(ev ? "dEmptyE" : "dEmpty") : t(ev ? "dConsE" : "dCons").replace("{n}", v > 1 ? fx(this.consS) : "–").replace("{a}", fx(avg)).replace("{r}", rng == null ? "–" : rng));
    this.set("le-cruise", this.laedt ? t("dLaedt").replace("{p}", Math.floor(p * 100)) : c.cruise ? t("dCruise").replace("{v}", Math.round(c.cruise.v * 3.6)) : "");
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
  dispose() { this.app.engine.renderer.domElement.removeEventListener("wheel", this.onWh); if (this.msnd) this.msnd.stop(); window.removeEventListener("pointermove", this.onMP); window.removeEventListener("keyup", this.onKU); window.removeEventListener("blur", this.onBl); this.cpm.dispose(); this.car.dispose(); this.hud.remove(); if (this.pm) this.pm.remove(); }
}
