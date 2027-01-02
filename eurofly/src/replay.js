// ===== replay.js · Aufnahme und Replay-Editor (seit v0.26) =====
// Aufnahme: der Testflug schreibt 30-mal pro Sekunde den sichtbaren Zustand des Flugzeugs in einen Ring-Puffer (5 Minuten).
// Replay: im Pausenmenü startbar. Die Simulation steht, das Flugzeug wird aus der Aufnahme gestellt (Klappen, Fahrwerk,
// Federung, Fans, Kondensstreifen laufen mit). Kameras: Spielkamera (Verfolger), Cockpit, Free Cam (frei platzieren, bleibt stehen,
// Blick folgt wahlweise dem Flugzeug). Mausrad zoomt, Bewegung und Zoom werden geglättet (Regler „Glättung“).
// Beim Beenden wird der Flug genau so wiederhergestellt, wie er beim Öffnen war.
import * as THREE from "three";
import { t, addTexts, L2, clamp, el, edKnoepfe } from "ef/core.js";

addTexts({
  rpBtn: L2("🎬 Replay", "🎬 Replay"), rpNone: L2("Noch keine Aufnahme – erst ein Stück fliegen.", "No recording yet – fly a bit first."),
  rpCamGame: L2("Spielkamera", "Game camera"), rpCamCock: L2("Cockpit", "Cockpit"), rpCamFree: L2("Free Cam", "Free cam"),
  rpSmooth: L2("Glättung", "Smoothing"), rpFollow: L2("Blick folgt dem Flugzeug", "Look follows the aircraft"), rpToPlane: L2("Free Cam ans Flugzeug", "Free cam to aircraft"), rpCarry: L2("Mit Flugzeug fliegen", "Fly along with the aircraft"),
  rpStyle: L2("🎨 Style Editor", "🎨 Style editor"), rpExit: L2("✕ Replay beenden", "✕ Exit replay"), rpSpeed: L2("Tempo", "Speed"), rpZoom: L2("Zoom", "Zoom"),
  rpHintGame: L2("Mausrad: Abstand · rechte Maus: umschauen · Mausrad gedrückt: Kamera versetzen · Leertaste: Play/Pause · ←/→: 5 s · 1/2/3: Kamera · Esc: zurück", "Wheel: distance · right mouse: look around · hold wheel button: shift camera · Space: play/pause · ←/→: 5 s · 1/2/3: camera · Esc: back"),
  rpHintCock: L2("Mausrad: Zoom · rechte Maus: umschauen · Mausrad gedrückt: Kamera versetzen · Leertaste: Play/Pause · ←/→: 5 s · 1/2/3: Kamera · Esc: zurück", "Wheel: zoom · right mouse: look around · hold wheel button: shift camera · Space: play/pause · ←/→: 5 s · 1/2/3: camera · Esc: back"),
  rpHintFree: L2("Free Cam: W/A/S/D fahren, Q/E runter/hoch, Umschalt schnell · Maus ziehen: drehen (schaltet „Blick folgt“ aus) · Mausrad gedrückt: Kamera seitlich verschieben · Mausrad: Zoom · die Kamera bleibt stehen, wo du sie loslässt", "Free cam: W/A/S/D move, Q/E down/up, Shift fast · drag mouse: rotate (turns off “look follows”) · hold wheel button: shift camera sideways · wheel: zoom · the camera stays where you leave it")
});

const HZ = 30, CAP = HZ * 60 * 5 + 30;   /* 5 Minuten */
export class Recorder {
  constructor(nLegs, nLuken) { this.nL = nLegs; this.nK = nLuken || 0; this.W = 20 + nLegs * 4 + this.nK;   /* v0.45: + Fahrwerksklappen */   /* v0.38: + Seitenruder, Einsinken je Rad */   /* v0.29: + Querruder, Höhenruder; v0.30: + Türen */ this.a = new Float32Array(CAP * this.W); this.n = 0; this.head = 0; this.last = -1e9; }
  clear() { this.n = 0; this.head = 0; this.last = -1e9; }
  push(time, F) {
    if (time - this.last < 1 / HZ - 1e-4) return; this.last = time;
    const W = this.W, o = this.head * W, a = this.a, p = F.p, q = F.q;
    a[o] = time; a[o + 1] = p.x; a[o + 2] = p.y; a[o + 3] = p.z; a[o + 4] = q.x; a[o + 5] = q.y; a[o + 6] = q.z; a[o + 7] = q.w;
    a[o + 8] = F.flaps; a[o + 9] = F.sb; a[o + 10] = F.gear; a[o + 11] = F.n; a[o + 12] = F.fuel > 0 ? 1 : 0; a[o + 13] = F.crashed ? 1 : 0; a[o + 14] = F.nA || 0; a[o + 15] = F.air ? 1 : 0;
    F.legs.forEach((S, i) => { a[o + 16 + i * 3] = S.c; a[o + 17 + i * 3] = S.steer; a[o + 18 + i * 3] = S.spin; });
    a[o + 16 + this.nL * 3] = F.ruderR || 0; a[o + 17 + this.nL * 3] = F.ruderP || 0; a[o + 18 + this.nL * 3] = F.doorT || 0; a[o + 19 + this.nL * 3] = F.ruderY || 0; F.legs.forEach((S, i) => { a[o + 20 + this.nL * 3 + i] = S.ein || 0; }); for (let i = 0; i < this.nK; i++) a[o + 20 + this.nL * 4 + i] = F.lk.s[i];
    this.head = (this.head + 1) % CAP; this.n = Math.min(CAP, this.n + 1);
  }
  idx(k) { return ((this.head - this.n + k) % CAP + CAP) % CAP; }   /* k = 0 älteste Aufnahme */
  time(k) { return this.a[this.idx(k) * this.W]; }
  get t0() { return this.n ? this.time(0) : 0; }
  get t1() { return this.n ? this.time(this.n - 1) : 0; }
  /* Zustand zur Zeit tt (linear, Drehung per slerp) in das Flugzeug schreiben */
  apply(tt, F) {
    if (this.n < 1) return; let lo = 0, hi = this.n - 1;
    if (tt <= this.time(0)) hi = 0; else if (tt >= this.time(hi)) lo = hi; else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.time(m) <= tt) lo = m; else hi = m; } }
    const W = this.W, A = this.idx(lo) * W, B = this.idx(hi) * W, a = this.a, ta = a[A], tb = a[B], f = tb > ta ? clamp((tt - ta) / (tb - ta), 0, 1) : 0, L = (k) => a[A + k] + (a[B + k] - a[A + k]) * f;
    F.p.set(L(1), L(2), L(3));
    const qa = this._qa || (this._qa = new THREE.Quaternion()), qb = this._qb || (this._qb = new THREE.Quaternion());
    qa.set(a[A + 4], a[A + 5], a[A + 6], a[A + 7]); qb.set(a[B + 4], a[B + 5], a[B + 6], a[B + 7]); F.q.copy(qa).slerp(qb, f);
    F.flaps = L(8); F.sb = L(9); F.gear = L(10); F.n = L(11); if (this.tank != null) F.fuel = a[A + 12] > 0.5 ? Math.max(1, this.tank) : 0;   /* v0.36: ausgelaufenes Kerosin stoppt die Triebwerke im Replay nicht schon vor dem Unfall */
    F.crashed = a[A + 13] > 0.5; F.nA = L(14); F.air = a[A + 15] > 0.5;
    F.legs.forEach((S, i) => { S.c = L(16 + i * 3); S.steer = L(17 + i * 3); S.spin = L(18 + i * 3); S.on = S.c > 0.001; });
    F.ruderR = L(16 + this.nL * 3); F.ruderP = L(17 + this.nL * 3); F.doorT = L(18 + this.nL * 3); F.ruderY = L(19 + this.nL * 3); F.legs.forEach((S, i) => { S.ein = L(20 + this.nL * 3 + i); }); for (let i = 0; i < this.nK; i++) F.lk.s[i] = L(20 + this.nL * 4 + i);
  }
}

const fmtT = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ":" + String(r).padStart(2, "0"); };

export class Replay {
  constructor(F) {
    this.F = F; const R = F.rec; this.t = Math.max(R.t0, R.t1 - 0.01); this.playing = false; this.speed = 1; this.cam = "spiel"; this.glatt = 50;
    /* Zustand merken, damit der Flug beim Beenden unverändert weitergeht */
    this.snap = {
      p: F.p.clone(), q: F.q.clone(), v: F.v.clone(), flaps: F.flaps, sb: F.sb, gear: F.gear, lk: F.lk.s.slice(), doorT: F.doorT || 0, n: F.n, crashed: F.crashed, fuel: F.fuel, nA: F.nA, air: F.air, camMode: F.camMode, camDist: F.camDist, camQ: F.camQ.clone(), camPF: F.camPF,
      look: { yaw: F.look.yaw, pitch: F.look.pitch }, legs: F.legs.map((S) => Object.assign({}, S)), fov: F.eng.camera.fov
    };
    R.tank = F.fuel; this.t = R.t0; this.distT = F.camDist; this.zoom = 1; this.zoomT = 1;
    const cam = F.eng.camera; this.fc = { pos: cam.position.clone(), yaw: 0, pitch: 0, follow: true }; this.sp = cam.position.clone(); this.sq = cam.quaternion.clone();
    { const e = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ"); this.fc.yaw = e.y; this.fc.pitch = e.x; }
    if (F.ct) F.ct.clear();
    F.root.classList.add("ef-rpmode"); F.root.querySelector(".ef-fpause").hidden = true;
    this.buildUI(); this.anzeige();
  }
  buildUI() {
    const R = this.F.rec, u = this.ui = el("div", "ef-rx");
    u.innerHTML = '<div class="ef-rxrow"><button data-rp="play" class="ef-rxplay">▶</button><button data-rp="back">−5 s</button><button data-rp="fwd">+5 s</button>' +
      '<input type="range" class="ef-rxtl" min="0" max="1000" step="1" value="0"><span class="ef-rxtime"></span>' +
      '<label class="ef-rxsel">' + t("rpSpeed") + ' <select data-rp="speed">' + [0.1, 0.25, 0.5, 1, 2, 4].map((v) => '<option value="' + v + '"' + (v === 1 ? " selected" : "") + ">" + String(v).replace(".", ",") + "×</option>").join("") + "</select></label></div>" +
      '<div class="ef-rxrow"><div class="ef-rxseg">' + [["spiel", "rpCamGame"], ["cockpit", "rpCamCock"], ["frei", "rpCamFree"]].map((c, i) => '<button data-rpcam="' + c[0] + '"><kbd>' + (i + 1) + "</kbd> " + t(c[1]) + "</button>").join("") + "</div>" +
      '<label class="ef-rxsl">' + t("rpSmooth") + ' <input type="range" data-rp="glatt" min="0" max="100" step="1" value="' + this.glatt + '"><em>' + this.glatt + " %</em></label>" +
      '<label class="ef-rxchk ef-rxfree"><input type="checkbox" data-rp="follow" checked> ' + t("rpFollow") + '</label><label class="ef-rxchk ef-rxfree"><input type="checkbox" data-rp="carry"> ' + t("rpCarry") + '</label><button data-rp="toplane" class="ef-rxfree">' + t("rpToPlane") + "</button>" +
      '<span class="ef-rxzoom"></span><span class="ef-rxgap"></span>' + (edKnoepfe() ? '<button data-rp="style" class="ef-rxstyle">' + t("rpStyle") + "</button>" : "") + '<button data-rp="exit">' + t("rpExit") + "</button></div>" +
      '<p class="ef-rxhint"></p>';
    this.F.app.ui.appendChild(u);
    const tl = u.querySelector(".ef-rxtl");
    tl.addEventListener("input", () => { this.springen(R.t0 + (R.t1 - R.t0) * (+tl.value / 1000)); });
    u.addEventListener("input", (e) => {
      const k = e.target.getAttribute("data-rp");
      if (k === "speed") this.speed = +e.target.value;
      else if (k === "glatt") { this.glatt = +e.target.value; e.target.nextElementSibling.textContent = this.glatt + " %"; }
      else if (k === "follow") this.fc.follow = e.target.checked;
      else if (k === "carry") { this.carry = e.target.checked; this.carryP = null; }
    });
    u.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return; const a = b.getAttribute("data-rp"), c = b.getAttribute("data-rpcam");
      if (c) { this.setCam(c); return; }
      if (a === "play") this.play(!this.playing); else if (a === "back") this.springen(this.t - 5); else if (a === "fwd") this.springen(this.t + 5);
      else if (a === "toplane") this.freiAnsFlugzeug(); else if (a === "style") this.F.app.styleEditor && this.F.app.styleEditor.toggle(); else if (a === "exit") this.F.replayEnde();
      b.blur();
    });
  }
  play(on) { const R = this.F.rec; if (on && this.t >= R.t1 - 0.02) this.springen(R.t0); this.playing = !!on; this.anzeige(); }
  springen(tt) { const R = this.F.rec; this.t = clamp(tt, R.t0, R.t1); if (this.F.ct) this.F.ct.clear(); this.sprung = true; this.anzeige(); }
  setCam(c) {
    const F = this.F, cam = F.eng.camera;
    if (c === "frei" && this.cam !== "frei") { this.fc.pos.copy(cam.position); const e = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ"); this.fc.yaw = e.y; this.fc.pitch = e.x; this.sp.copy(cam.position); this.sq.copy(cam.quaternion); }
    this.cam = c; F.camMode = c === "cockpit" ? 1 : 0; F.look.yaw = 0; F.look.pitch = 0; F.pan.x = F.pan.y = 0; this.carryP = null; this.zoomT = 1; this.zoom = 1; this.sprung = true; this.anzeige();
  }
  freiAnsFlugzeug() {
    const F = this.F, d = Math.max(30, F.camDist0 * 1.6), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(F.q); fw.y = 0; if (fw.lengthSq() < 1e-6) fw.set(0, 0, 1); fw.normalize();
    this.fc.pos.copy(F.p).addScaledVector(fw, d).add(new THREE.Vector3(fw.z, 0, -fw.x).multiplyScalar(d * 0.5)); this.fc.pos.y += d * 0.15;
    const gh = Math.max(F.Z.wp.wy, F.world.ground(this.fc.pos.x, this.fc.pos.z, {}).h) + 2; if (this.fc.pos.y < gh) this.fc.pos.y = gh;
    this.fc.follow = true; const cb = this.ui.querySelector('[data-rp="follow"]'); if (cb) cb.checked = true; this.sprung = true;
  }
  anzeige() {
    const R = this.F.rec, u = this.ui; if (!u) return;
    u.querySelector(".ef-rxplay").textContent = this.playing ? "❚❚" : "▶";
    const tl = u.querySelector(".ef-rxtl"); if (document.activeElement !== tl) tl.value = R.t1 > R.t0 ? Math.round((this.t - R.t0) / (R.t1 - R.t0) * 1000) : 0;
    u.querySelector(".ef-rxtime").textContent = fmtT(this.t - R.t0) + " / " + fmtT(R.t1 - R.t0);
    u.querySelectorAll("[data-rpcam]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-rpcam") === this.cam)));
    u.querySelectorAll(".ef-rxfree").forEach((x) => { x.hidden = this.cam !== "frei"; });
    u.querySelector(".ef-rxhint").textContent = t(this.cam === "frei" ? "rpHintFree" : this.cam === "cockpit" ? "rpHintCock" : "rpHintGame");
    u.querySelector(".ef-rxzoom").textContent = this.cam !== "spiel" ? t("rpZoom") + " " + this.zoomT.toFixed(1).replace(".", ",") + "×" : "";
  }
  // ---------- Eingaben ----------
  wheel(e) {
    const k = Math.exp(e.deltaY * 0.0012);
    if (this.cam === "spiel") this.distT = clamp(this.distT * k, 6, 800); else this.zoomT = clamp(this.zoomT / k, 1, 12);
    this.anzeige();
  }
  down(e) { if (this.cam !== "frei") return false; this.drag = { x: e.clientX, y: e.clientY, pan: e.button === 1 }; e.preventDefault(); return true; }
  move(e) {
    const d = this.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (d.pan) {   /* v0.29.4: Mausrad gedrückt = Free Cam seitlich/hoch-runter versetzen, Blickrichtung bleibt */
      const cam = this.F.eng.camera, k = Math.max(8, cam.position.distanceTo(this.F.p)) * 0.0014 / this.zoomT;
      this.fc.pos.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(this.sq), -dx * k).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(this.sq), dy * k); return;
    }
    if (this.fc.follow && Math.abs(dx) + Math.abs(dy) > 0) { const cam = this.F.eng.camera, el2 = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ"); this.fc.yaw = el2.y; this.fc.pitch = el2.x; this.fc.follow = false; const cb = this.ui.querySelector('[data-rp="follow"]'); if (cb) cb.checked = false; }
    const z = 1 / this.zoomT; this.fc.yaw -= dx * 0.005 * z; this.fc.pitch = clamp(this.fc.pitch - dy * 0.004 * z, -1.5, 1.5);
  }
  up() { this.drag = null; }
  key(e) {
    const c = e.code;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return false;
    if (c === "Escape") { if (this.F.app.styleEditor && this.F.app.styleEditor.offen) { this.F.app.styleEditor.toggle(false); return true; } this.F.replayEnde(); return true; }
    if (c === "Space") { this.play(!this.playing); return true; }
    if (c === "ArrowLeft") { this.springen(this.t - 5); return true; } if (c === "ArrowRight") { this.springen(this.t + 5); return true; }
    if (c === "Digit1") { this.setCam("spiel"); return true; } if (c === "Digit2") { this.setCam("cockpit"); return true; } if (c === "Digit3") { this.setCam("frei"); return true; }
    return /^(KeyW|KeyA|KeyS|KeyD|KeyQ|KeyE|ShiftLeft|ShiftRight)$/.test(c);
  }
  // ---------- Bild für Bild ----------
  update(dt) {
    const F = this.F, R = F.rec, cam = F.eng.camera;
    const adv = this.playing ? dt * this.speed : 0;
    if (this.playing) { this.t += adv; if (this.t >= R.t1) { this.t = R.t1; this.playing = false; } }
    R.apply(this.t, F);
    const k = 1 - Math.exp(-dt * (30 - 28.5 * this.glatt / 100)), jump = this.sprung; this.sprung = false;
    this.zoom += (this.zoomT - this.zoom) * (jump ? 1 : k);
    if (F.replayEffekte) F.replayEffekte(adv, jump || this.erst !== false); this.erst = false;   /* v0.28.2: Reifenrauch und Wirbelschleppen auch im Replay */
    F.darstellen(adv, adv);
    if (this.cam === "frei") {
      if (this.carry) {   /* v0.29.4: Free Cam fliegt mit dem Flugzeug (Position wird mitgenommen, Blickrichtung bleibt) */
        if (this.carryP) { const dx = F.p.x - this.carryP.x, dy = F.p.y - this.carryP.y, dz = F.p.z - this.carryP.z; this.fc.pos.x += dx; this.fc.pos.y += dy; this.fc.pos.z += dz; this.sp.x += dx; this.sp.y += dy; this.sp.z += dz; }
        (this.carryP || (this.carryP = new THREE.Vector3())).copy(F.p);
      }
      const I = F.inp, fast = I.k("ShiftLeft", "ShiftRight") ? 8 : 1, v = 45 * fast * dt, fw = new THREE.Vector3(-Math.sin(this.fc.yaw), 0, -Math.cos(this.fc.yaw)), rt = new THREE.Vector3(-fw.z, 0, fw.x);
      if (I.k("KeyW")) this.fc.pos.addScaledVector(fw, v); if (I.k("KeyS")) this.fc.pos.addScaledVector(fw, -v);
      if (I.k("KeyD")) this.fc.pos.addScaledVector(rt, v); if (I.k("KeyA")) this.fc.pos.addScaledVector(rt, -v);
      if (I.k("KeyE")) this.fc.pos.y += v; if (I.k("KeyQ")) this.fc.pos.y -= v;
      const gh = Math.max(F.Z.wp.wy, F.world.ground(this.fc.pos.x, this.fc.pos.z, this.gt || (this.gt = {})).h) + 1; if (this.fc.pos.y < gh) this.fc.pos.y = gh;
      const tq = this.tq || (this.tq = new THREE.Quaternion());
      if (this.fc.follow) { const m = new THREE.Matrix4().lookAt(this.sp, F.p.clone().add(new THREE.Vector3(0, F.M.H * 0.3, 0)), new THREE.Vector3(0, 1, 0)); tq.setFromRotationMatrix(m); }
      else tq.setFromEuler(new THREE.Euler(this.fc.pitch, this.fc.yaw, 0, "YXZ"));
      if (jump) { this.sp.copy(this.fc.pos); this.sq.copy(tq); } else { this.sp.lerp(this.fc.pos, k); this.sq.slerp(tq, k); }
      cam.position.copy(this.sp); cam.quaternion.copy(this.sq);
      const fov = 55 / this.zoom; if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
      F.eng.focus(F.p);
    } else {
      F.camDist += (this.distT - F.camDist) * (jump ? 1 : k);
      if (jump) F.camQ.copy(F.q);
      F.kameraStellen(jump ? 10 : dt);
      if (this.cam === "cockpit") { const fov = 62 / this.zoom; if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); } }
    }
    cam.userData.zoom = this.zoom;
    F.nahbereich(cam); if (F.eng.style) F.eng.style.ctx.fokus = cam.position.distanceTo(F.p);
    const was = F.paused; F.paused = !this.playing; F.ton(); F.paused = was;
    if ((this.uiT = (this.uiT || 0) + dt) > 0.1) { this.uiT = 0; this.anzeige(); }
  }
  ende() {
    const F = this.F, s = this.snap;
    F.rec.tank = null; F.fuel = s.fuel; F.p.copy(s.p); F.q.copy(s.q); F.v.copy(s.v); if (F.rauch) { F.rauch.clear(); F.wb.clear(); F.legs.forEach((S) => { S.smk = null; }); } F.rpOn = null; F.flaps = s.flaps; F.sb = s.sb; F.gear = s.gear; s.lk.forEach((v, i) => { F.lk.s[i] = v; }); F.doorT = s.doorT || 0; F.n = s.n; F.crashed = s.crashed; F.nA = s.nA; F.air = s.air; F.camMode = s.camMode; F.camDist = s.camDist; F.camQ.copy(s.camQ); F.camPF = s.camPF;
    F.look.yaw = s.look.yaw; F.look.pitch = s.look.pitch; F.legs.forEach((S, i) => Object.assign(S, s.legs[i]));
    const cam = F.eng.camera; cam.userData.zoom = 1; if (cam.fov !== s.fov) { cam.fov = s.fov; cam.updateProjectionMatrix(); }
    if (F.ct) F.ct.clear(); F.root.classList.remove("ef-rpmode"); this.ui.remove(); this.ui = null;
    F.darstellen(0, 0); F.kameraStellen(10);
  }
}
