// ===== play.js · Testlauf: Runner steuern, Verfolgerkamera, Zeitfahren von Start bis Ziel, Bestzeiten, Checkpoints + Missionsmarker (seit v0.27.5) =====
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, clamp, damp, dampAngle, ftime, lerp } from "pru/core.js";
import { Runner } from "pru/runner.js";
import { Mover, ScaledWorld } from "pru/move.js";
import { Tweak, loadTune, kOf, TW } from "pru/tweak.js";
import { Figur, loadFigur, cloneLook } from "pru/figur.js";
import { FINISH_R } from "pru/world.js";

addTexts({
  pClick: L2("Klicken zum Steuern", "Click to control"), pReady: L2("Los geht's, sobald du dich bewegst", "Starts as soon as you move"),
  pBest: L2("Bestzeit", "Best"), pPart: L2("Teilstrecke ab Test-Start · zählt nicht als Bestzeit", "Section from test start · does not count as best time"),
  pDone: L2("Ziel!", "Finish!"), pNew: L2("Neue Bestzeit", "New best time"), pTop: L2("Deine besten Zeiten", "Your best times"),
  pNoFinish: L2("Kein Ziel gesetzt – freies Testen", "No finish placed – free testing"),
  pPause: L2("Pause", "Paused"), pCont: L2("Weiter", "Continue"), pRestart: L2("Neu starten (R)", "Restart (R)"), pBack: L2("Zurück zum Editor (Esc)", "Back to the editor (Esc)"),
  pKeys: L2("WASD laufen (Blick = Maus) · Shift sprinten · Leertaste springen, an der Wand abstoßen, an der Kante hochziehen (Kamera von der Wand weg gedreht: abstoßen), beim Aufkommen abrollen · Frei hängen (Plattform-Rand, Stange): W/S schwingen, Leertaste loslassen, W + Leertaste hochziehen · Linke Maustaste halten: niedriges Gelände automatisch (Mini-Hüpfer, Schwung-Klettern, Mauer-Flanke), kurz vor dem Sprung: beidbeinig · Rechte Maustaste halten + springen: Stufensprung (auf jeder höheren Stufe stößt er sich an der Kante wieder ab, jedes Mal höher) · Q/E Slide auf linker/rechter Hüfte, direkt nach dem Absprung: Flug-Slide (weiter, aber kein Abrollen) · Alt halten: Kamera frei um die Figur drehen · Strg/C ducken, Kante loslassen · R zum letzten Checkpoint (ohne Checkpoint: neu), Shift+R ganz neu · Esc Pause · T Tweaker · F Dummy/Charakter",
    "WASD run (look = mouse) · Shift sprint · Space jump, kick off walls, pull up on a ledge (camera turned away from the wall: push off), roll on landing · Free hang (platform edge, bar): W/S swing, Space let go, W + Space pull up · hold left mouse button: low terrain automatically (mini hop, swing vault, wall side vault), just before a jump: two-footed · hold right mouse button + jump: step jump (on every higher step he kicks off at the edge again, higher each time) · Q/E slide on left/right hip, right after take-off: air slide (further, but no roll) · hold Alt: orbit the camera freely around the figure · Ctrl/C crouch, let go of a ledge · R back to the last checkpoint (none yet: restart), Shift+R from the very start · Esc pause · T tweaker · F dummy/character"),
  pCp: L2("Checkpoint {i}/{n}", "Checkpoint {i}/{n}"), pFromCp: L2("Ab Checkpoint (R)", "From checkpoint (R)"), pRestartAll: L2("Ganz neu (Shift+R)", "From the very start (Shift+R)"),
  pCpMiss: L2("Erst alle Checkpoints! Noch {n}", "All checkpoints first! {n} left"), pGoal: L2("Ziel", "Finish"),
  pBroken: L2("Beine gebrochen", "Broken legs"), pBrokenSub: L2("Zu tief gefallen. Ab 3 m: Leertaste beim Aufkommen zum Abrollen, ab 10 m hilft auch das nicht mehr.", "Fell too far. From 3 m: press Space on landing to roll; from 10 m even that won't help.")
});

const _up = new THREE.Vector3(0, 0.5, 0);
export class Play {
  constructor(app, opts) {
    this.app = app; this.world = app.world; this.engine = app.engine; this.cv = app.engine.renderer.domElement;
    const m = this.world.map;
    this.from = opts && opts.from === "test" && m.test ? "test" : "start";
    this.spawnAt = this.from === "test" ? m.test : m.start;
    this.world.setShowTest(false);
    // Größe: Bewegung und Runner rechnen in 1,8-m-Einheiten, alles hängt in einer auf die Figurgröße skalierten Gruppe (Tweaker: Körpergröße)
    loadTune(); this.k = kOf(); this.sw = new ScaledWorld(this.world, this.k);
    this.rg = new THREE.Group(); this.rg.scale.setScalar(this.k); this.engine.scene.add(this.rg);
    this.runner = new Runner(this.engine.scene); this.runner.world = this.sw; this.runner.ws = this.k; this.rg.add(this.runner.root);
    this.mover = new Mover(this.sw);
    this.figMode = store.get(KEYS.ui, {}).fig === "char" ? "char" : "dummy"; this.fig = null; this.wind = new THREE.Vector3();
    this.m = { speed: 0, jh: null, jw: null, fall: null, air: false, p0: new THREE.Vector3(), top: 0 };
    this.keys = {}; this.inp = { wish: new THREE.Vector3(), jump: false, crouch: false, crouchHeld: false, sprint: false, slide: null, slideHeld: false };
    const s = app.settings;
    this.sens = s.sens || 1; this.invert = !!s.invert; this.fov = s.fov || 72; this.camDist = s.camDist || 3.6;
    this.ui = el("div", "pru-hud",
      '<div class="pru-time" id="pru-t">0:00.000</div><div class="pru-sub" id="pru-sub"></div>' +
      '<div class="pru-keys">' + esc(t("pKeys")) + "</div>" +
      '<div class="pru-click" id="pru-click">' + t("pClick") + "</div>" +
      '<div class="pru-cpmsg" id="pru-cpmsg"></div><div class="pru-mm" id="pru-mm" hidden><i></i><span></span></div>' +
      '<div class="pru-over" id="pru-over" hidden></div><div class="pru-hurt" id="pru-hurt"></div>');
    app.ui.appendChild(this.ui);
    this.$ = (q) => this.ui.querySelector(q);
    this.h = {
      down: (e) => { if (!this.locked() && e.button === 0 && this.$("#pru-over").hidden) this.lock(); else if (this.locked() && e.button === 0) { this.inp.both = true; this.lmb = true; } else if (this.locked() && e.button === 2) this.rmb = true; },
      up: (e) => { if (e.button === 0) this.lmb = false; if (e.button === 2) this.rmb = false; },
      move: (e) => {
        if (!this.locked()) return; const dy = -e.movementX * 0.0024 * this.sens;
        this.camYaw += dy; this.camPitch = clamp(this.camPitch + e.movementY * 0.0022 * this.sens * (this.invert ? -1 : 1), -0.9, 1.25);
        if (this.camBack) this.camBack.yaw += dy;   // Kamera kehrt gerade zurück: Mausbewegung zählt weiter
      },
      ctx: (e) => e.preventDefault(),
      lock: () => { const L = this.locked(), end = this.state === "done" || (this.state === "fail" && !this.$("#pru-over").hidden); this.$("#pru-click").hidden = L || end; if (!L && !end && this.wasLocked && !(this.tw && this.tw.open)) this.pause(true); this.wasLocked = L; },
      kup: (e) => { this.keys[e.code] = false; }, blur: () => { this.keys = {}; this.lmb = false; this.rmb = false; }
    };
    this.cv.addEventListener("mousedown", this.h.down); document.addEventListener("mousemove", this.h.move); window.addEventListener("mouseup", this.h.up); this.cv.addEventListener("contextmenu", this.h.ctx);
    document.addEventListener("pointerlockchange", this.h.lock); window.addEventListener("keyup", this.h.kup); window.addEventListener("blur", this.h.blur);
    this.ui.addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (!b) return; const a = b.getAttribute("data-p"); if (a === "cont") { this.pause(false); this.lock(); } else if (a === "restart") { this.restart(); this.lock(); } else if (a === "fromcp") { this.respawnCp(); this.lock(); } else if (a === "back") this.back(); });
    this.tw = new Tweak(this);
    this.setFigure(this.figMode);
    this.restart();
    this.lock();
  }
  // Dummy oder echter Charakter (mit Frisur und Kleidung aus dem Charakter-Editor)
  setFigure(m) {
    this.figMode = m; const u = store.get(KEYS.ui, {}); u.fig = m; store.set(KEYS.ui, u);
    if (m === "char" && !this.fig && !this.figLoading) {
      this.figLoading = true;
      loadFigur().then((d) => { if (this.dead) return; this.fig = new Figur(this.engine.scene, d, cloneLook(store.get(KEYS.char, null))); this.figLoading = false; this.rescale(); this.syncFig(); }).catch(() => { this.figLoading = false; this.figMode = "dummy"; this.syncFig(); });
    }
    this.syncFig();
  }
  syncFig() { const c = this.figMode === "char" && !!this.fig; this.runner.setVisible(!c); if (this.fig) this.fig.setVisible(c); this.runner.setBody(c ? this.fig.runnerBody() : null); }
  // Körpergröße geändert: Maßstab überall nachziehen
  rescale() {
    this.k = kOf(); this.sw.k = this.k; this.runner.ws = this.k; this.rg.scale.setScalar(this.k);
    if (this.fig) this.fig.root.scale.setScalar(TW.size / 1.4);
  }
  locked() { return document.pointerLockElement === this.cv; }
  lock() { try { const r = this.cv.requestPointerLock && this.cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
  restart() {
    const sp = this.spawnAt;
    this.mover.spawn([sp.p[0] / this.k, sp.p[1] / this.k, sp.p[2] / this.k], sp.yaw || 0); this.runner.rag = null; this.brokenT = 0; this.shake = 0; this.$("#pru-hurt").style.opacity = 0;
    this.camYaw = (sp.yaw || 0) + Math.PI; this.camPitch = 0.28; this.camD = this.camDist; this.freeCam = null; this.camBack = null;
    this.camPos = null; this.time = 0; this.state = "ready"; this.paused = false;
    this.$("#pru-over").hidden = true;
    this.cps = this.world.cpAreas(); this.cpDone = 0; this.cpAt = null; this.cpMsgT = 0; this.$("#pru-cpmsg").style.opacity = 0;
    this.world.setCpState({ done: 0, t: 0 });
    this.best = this.loadBest();
    this.$("#pru-sub").textContent = !this.world.map.finish ? t("pNoFinish") : this.from === "test" ? t("pPart") : (this.best.length ? t("pBest") + " " + ftime(this.best[0]) : t("pReady"));
    this.$("#pru-t").textContent = ftime(0);
  }
  // zurück an den zuletzt erreichten Checkpoint (Uhr läuft weiter); ohne Checkpoint = Neustart
  respawnCp() {
    if (!this.cpAt) { this.restart(); return; }
    const A = this.cpAt, c = A.center, nx = this.nextTarget(), yaw = nx ? Math.atan2(nx.x - c.x, nx.z - c.z) : this.mover.yaw;
    this.mover.spawn([c.x / this.k, c.y / this.k, c.z / this.k], yaw); this.runner.rag = null; this.brokenT = 0; this.shake = 0; this.$("#pru-hurt").style.opacity = 0;
    this.camYaw = yaw + Math.PI; this.camPitch = 0.28; this.camD = this.camDist; this.freeCam = null; this.camBack = null; this.camTgt = null;
    if (this.state === "fail") this.state = "run"; this.paused = false; this.$("#pru-over").hidden = true;
  }
  // nächstes Ziel: nächster Checkpoint, sonst das Ziel (Weltkoordinaten, Meter)
  nextTarget() {
    if (this.cpDone < this.cps.length) return this.cps[this.cpDone].center;
    const f = this.world.map.finish; return f ? new THREE.Vector3(f.p[0], f.p[1], f.p[2]) : null;
  }
  checkCps(p) {
    // erreicht zählt jeder noch nicht erreichte Checkpoint (auch übersprungene davor gelten dann als erreicht)
    for (let i = this.cps.length - 1; i >= this.cpDone; i--) {
      if (!this.cps[i].contains(p)) continue;
      this.cpDone = i + 1; this.cpAt = this.cps[i];
      const m = this.$("#pru-cpmsg"); m.textContent = t("pCp").replace("{i}", i + 1).replace("{n}", this.cps.length) + (this.state === "run" ? " · " + ftime(this.time) : ""); m.style.opacity = 1; this.cpMsgT = 2.2;
      break;
    }
  }
  // Missionsmarker: Pfeil/Raute zum nächsten Ziel am Bildschirm, mit Entfernung
  missionMarker() {
    const mm = this.$("#pru-mm"), P = this.world.map.mission && this.state !== "done" ? this.nextTarget() : null;
    if (!P) { mm.hidden = true; return; }
    const cam = this.engine.camera, W = this.cv.clientWidth, H = this.cv.clientHeight, q = P.clone(); q.y += 1.4;
    const d = this.mover.pos.clone().multiplyScalar(this.k).distanceTo(P);
    const v = q.clone().project(cam), behind = q.clone().sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) < 0;
    let x = v.x, y = v.y; if (behind) { x = -x; y = -y; }
    const pad = 0.86, off = behind || Math.abs(x) > pad || Math.abs(y) > pad;
    if (off) { const m = Math.max(Math.abs(x), Math.abs(y), 1e-6); if (behind && m < 1) { x /= m; y /= m; } else { x = x / m; y = y / m; } x *= pad; y *= pad; }
    mm.hidden = false; mm.classList.toggle("pru-off", off);
    mm.style.left = ((x + 1) / 2 * W) + "px"; mm.style.top = ((1 - y) / 2 * H) + "px";
    mm.querySelector("i").style.transform = off ? "rotate(" + Math.atan2(x, y) + "rad)" : "";
    mm.querySelector("span").textContent = (this.cpDone < this.cps.length ? String(this.cpDone + 1) : t("pGoal")) + " · " + Math.round(d) + " m";
  }
  loadBest() { const all = store.get(KEYS.best, {}); return (all[this.world.map.id] || []).slice(); }
  saveBest(tm) {
    const all = store.get(KEYS.best, {}), id = this.world.map.id, L = (all[id] || []).concat([tm]).sort((a, b) => a - b).slice(0, 5);
    all[id] = L; store.set(KEYS.best, all); return L;
  }
  pause(on) {
    this.paused = on; const o = this.$("#pru-over");
    if (on) { o.hidden = false; o.innerHTML = '<div class="pru-box"><h2>' + t("pPause") + '</h2><button class="pru-pri" data-p="cont">' + t("pCont") + "</button>" + (this.cpAt ? '<button data-p="fromcp">' + t("pFromCp") + '</button><button data-p="restart">' + t("pRestartAll") + "</button>" : '<button data-p="restart">' + t("pRestart") + "</button>") + '<button data-p="back">' + t("pBack") + "</button></div>"; }
    else o.hidden = true;
  }
  finish() {
    this.state = "done"; const tm = this.time;
    let html = '<div class="pru-box pru-res"><h2>' + t("pDone") + '</h2><div class="pru-big">' + ftime(tm) + "</div>";
    if (this.from === "start") {
      const prev = this.best[0], L = this.saveBest(tm), isNew = prev == null || tm < prev;
      if (isNew) html += '<p class="pru-new">' + t("pNew") + "</p>";
      else html += "<p>" + t("pBest") + " " + ftime(prev) + " · +" + (tm - prev).toFixed(3) + " s</p>";
      html += '<h4>' + t("pTop") + "</h4><ol>" + L.map((x) => "<li" + (x === tm ? ' class="pru-me"' : "") + ">" + ftime(x) + "</li>").join("") + "</ol>";
      this.best = L;
    } else html += "<p>" + t("pPart") + "</p>";
    html += '<button class="pru-pri" data-p="restart">' + t("pRestart") + '</button><button data-p="back">' + t("pBack") + "</button></div>";
    const o = this.$("#pru-over"); o.innerHTML = html; o.hidden = false;
    if (document.exitPointerLock) document.exitPointerLock();
  }
  showBroken() {
    const o = this.$("#pru-over");
    o.innerHTML = '<div class="pru-box pru-res"><h2>' + t("pBroken") + "</h2><p>" + t("pBrokenSub") + "</p>" + (this.cpAt ? '<button class="pru-pri" data-p="fromcp">' + t("pFromCp") + '</button><button data-p="restart">' + t("pRestartAll") + "</button>" : '<button class="pru-pri" data-p="restart">' + t("pRestart") + "</button>") + '<button data-p="back">' + t("pBack") + "</button></div>";
    o.hidden = false; if (document.exitPointerLock && this.locked()) document.exitPointerLock();
  }
  back() { if (document.exitPointerLock && this.locked()) document.exitPointerLock(); this.app.go("editor"); }
  key(e) {
    const c = e.code;
    if (c === "Escape") { if (this.state === "done" || this.paused || (this.state === "fail" && !this.$("#pru-over").hidden)) this.back(); else if (!this.locked()) this.pause(true); return true; }
    if (c === "KeyR") { if (e.shiftKey || !this.cpAt || this.state === "done") this.restart(); else this.respawnCp(); if (!this.locked()) this.lock(); return true; }
    if (c === "KeyT" && !e.repeat) { this.tw.toggle(); if (this.paused) this.pause(false); if (this.tw.open && this.locked() && document.exitPointerLock) document.exitPointerLock(); return true; }
    if (c === "KeyF" && !e.repeat) { this.setFigure(this.figMode === "char" ? "dummy" : "char"); if (this.tw.open) this.tw.render(); return true; }
    if (this.paused || this.state === "done") return false;
    if (!this.keys[c]) {
      if (c === "Space") this.inp.jump = true;
      if (c === "ControlLeft" || c === "ControlRight" || c === "KeyC") this.inp.crouch = true;
      if (c === "KeyQ") this.inp.slide = "L"; if (c === "KeyE") this.inp.slide = "R";
    }
    this.keys[c] = true;
    return /^(Space|KeyW|KeyA|KeyS|KeyD|KeyC|KeyQ|KeyE|ControlLeft|ControlRight|ShiftLeft|ShiftRight|AltLeft|AltRight|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(c);
  }
  update(dt) {
    dt *= this.tw.slow;
    const k = this.keys, mv = this.mover, K = this.k;
    if (!this.paused && this.state !== "done") {
      const fx = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), sx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      // Alt gehalten (seit v0.26): Kamera dreht frei um die Figur, Lauf- und Blickrichtung bleiben, wo sie beim Drücken waren; beim Loslassen zurück
      const alt = !!(k.AltLeft || k.AltRight);
      if (alt && !this.freeCam) { this.freeCam = { yaw: this.camBack ? this.camBack.yaw : this.camYaw, pitch: this.camBack ? this.camBack.pitch : this.camPitch }; this.camBack = null; }
      else if (!alt && this.freeCam) { this.camBack = this.freeCam; this.freeCam = null; }
      const by = this.freeCam ? this.freeCam.yaw : this.camBack ? this.camBack.yaw : this.camYaw;
      const f = new THREE.Vector3(-Math.sin(by), 0, -Math.cos(by)), r = new THREE.Vector3(-f.z, 0, f.x);
      const w = this.inp.wish.set(0, 0, 0).addScaledVector(f, fx).addScaledVector(r, sx); if (w.lengthSq() > 1) w.normalize();
      this.inp.sprint = !!(k.ShiftLeft || k.ShiftRight); this.inp.lmb = !!this.lmb || !!this.botLmb; this.inp.rmb = !!this.rmb || !!this.botRmb; this.inp.aim = by + Math.PI; this.inp.crouchHeld = !!(k.ControlLeft || k.ControlRight || k.KeyC); this.inp.slideHeld = !!(k.KeyQ || k.KeyE);
      if (this.state === "ready" && (w.lengthSq() > 0.01 || this.inp.jump)) { this.state = "run"; if (this.world.map.finish && this.from === "start") this.$("#pru-sub").textContent = this.best.length ? t("pBest") + " " + ftime(this.best[0]) : ""; }
      const s = mv.update(dt, this.inp);
      if (this.cps.length && this.state !== "fail") this.checkCps(mv.pos.clone().multiplyScalar(K));
      this.inp.jump = false; this.inp.crouch = false; this.inp.slide = null; this.inp.both = false;
      this.runner.place(mv.view, mv.yaw);
      this.runner.update(dt, s);
      if (mv.mode === "broken" && this.state !== "fail") { this.state = "fail"; this.shake = 1; this.$("#pru-hurt").style.opacity = 1; }
      if (this.state === "run") { this.time += dt; this.$("#pru-t").textContent = ftime(this.time); }
      // Ziel erreicht?
      const fin = this.world.map.finish;
      if (fin && this.state === "run") { const p = mv.pos.clone().multiplyScalar(K), dx = p.x - fin.p[0], dz = p.z - fin.p[2]; if (dx * dx + dz * dz < FINISH_R * FINISH_R && p.y > fin.p[1] - 0.6 && p.y < fin.p[1] + 4) {
        if (this.from === "start" && this.cpDone < this.cps.length) { if (this.cpMsgT <= 0) { const m = this.$("#pru-cpmsg"); m.textContent = t("pCpMiss").replace("{n}", this.cps.length - this.cpDone); m.style.opacity = 1; this.cpMsgT = 1.5; } }
        else this.finish();
      } }
    } else { this.runner.place(mv.view, mv.yaw); this.runner.update(dt * 0.0001, mv.animState(this.inp)); }
    // Charakter übernimmt die Pose, Haare und Stoff spüren die echte Bewegung + Fahrtwind
    if (this.fig && this.figMode === "char") { this.fig.follow(this.runner, K); this.wind.copy(mv.vel).multiplyScalar(-K); this.fig.simulate(Math.max(dt, 1e-4), this.wind); }
    this.measure(dt);
    if (this.cps.length) { this.cpPulse = (this.cpPulse || 0) + dt; this.world.setCpState({ done: this.cpDone, t: this.cpPulse }); }
    if (this.cpMsgT > 0) { this.cpMsgT -= dt; if (this.cpMsgT <= 0) this.$("#pru-cpmsg").style.opacity = 0; }
    if (this.state === "fail") {
      // Beinbruch: Ragdoll fällt, kurz rot, dann die Auswahl
      this.brokenT += dt; this.shake = Math.max(0, this.shake - dt * 2.5); this.$("#pru-hurt").style.opacity = Math.max(0.25, 1 - this.brokenT * 1.5);
      if (this.brokenT > 1.6 && this.$("#pru-over").hidden && !this.paused) this.showBroken();
    }
    this.camera(dt);
    this.missionMarker();
    this.engine.tick(dt);
  }
  camera(dt) {
    const mv = this.mover, cam = this.engine.camera;
    if (this.camBack) {
      // nach freiem Umsehen (Alt): Kamera fährt zügig hinter die Figur zurück
      this.camYaw = dampAngle(this.camYaw, this.camBack.yaw, 9, dt); this.camPitch = damp(this.camPitch, this.camBack.pitch, 9, dt);
      if (Math.abs(((this.camYaw - this.camBack.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.01 && Math.abs(this.camPitch - this.camBack.pitch) < 0.01) this.camBack = null;
    }
    const K = this.k, H = mv.mode === "hang" && mv.hang && mv.hang.free ? mv.hang : null;
    // frei hängen: Kamera bleibt ruhig unter den Händen, statt jedem Schwung der Füße zu folgen
    const tgt = (mv.mode === "broken" && this.runner.rag ? this.runner.rag.pts[0].p.clone().add(_up) : H ? H.grip.clone().setY(H.grip.y - 0.35) : mv.view.clone()).multiplyScalar(K);
    if (mv.mode !== "broken" && !H) tgt.y += (mv.low ? 1.05 : mv.mode === "hang" ? 1.75 : 1.55) * K;
    if (!this.camTgt) this.camTgt = tgt.clone(); else { this.camTgt.x = damp(this.camTgt.x, tgt.x, 30, dt); this.camTgt.z = damp(this.camTgt.z, tgt.z, 30, dt); this.camTgt.y = damp(this.camTgt.y, tgt.y, 12, dt); }
    const T = this.camTgt, cp = Math.cos(this.camPitch);
    const back = new THREE.Vector3(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    // leicht über die rechte Schulter
    const side = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).multiplyScalar(0.32 * K);
    const piv = T.clone().add(side);
    let want = this.camDist * K;   // Kameraabstand wächst mit der Figurgröße
    const hit = this.world.ray(piv, back, want + 0.3, false);
    if (hit) want = Math.max(0.6, hit.distance - 0.3);
    this.camD = want < this.camD ? want : damp(this.camD, want, 4, dt);
    cam.position.copy(piv).addScaledVector(back, this.camD);
    // an einer Wand hängen und die Kamera von der Wand weg gedreht (seit v0.24): Kamera hoch über der Kante (hinter der Wand),
    // Blick in Kamerarichtung schräg nach unten – man sieht die Figur an der Kante und dahinter das Ziel
    let look = piv;
    const HW = mv.mode === "hang" && mv.hang && !mv.hang.free ? mv.hang : null, tw = HW ? clamp((Math.abs(HW.turn || 0) - 1.1) / 1.0, 0, 1) : 0;
    if (tw > 0) {
      const w = tw * tw * (3 - 2 * tw), n = HW.n, fwd = back.clone().negate().setY(0).normalize();
      const e = HW.edge.clone().multiplyScalar(K), top = HW.top * K;
      const sp2 = e.clone().addScaledVector(fwd, -1.3 * K).addScaledVector(side, 0.8); sp2.y = top + 1.55 * K;
      const lk = e.clone().addScaledVector(fwd, 2.6 * K); lk.y = top - 0.35 * K;
      cam.position.lerp(sp2, w); look = piv.clone().lerp(lk, w);
    }
    { const gy = this.app.world.terrain ? this.app.world.terrain.heightAt(cam.position.x, cam.position.z) : 0; if (cam.position.y < gy + 0.15) cam.position.y = gy + 0.15; }
    cam.lookAt(look);
    if (this.shake > 0) { const a = this.shake * this.shake * 0.12; cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a; }
    // Sichtfeld weitet sich bei hohem Tempo
    const sp = Math.hypot(mv.vel.x, mv.vel.z) * K, fov = this.fov + clamp((sp - 7) / 4, 0, 1) * 8;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 5, dt); cam.updateProjectionMatrix(); }
    this.engine.focus(mv.view.clone().multiplyScalar(K));
  }
  // Messung in echten Metern: Tempo, letzter Sprung (Höhe über dem Absprung, Weite bis zur Landung), letzter Fall
  measure(dt) {
    const mv = this.mover, K = this.k, M = this.m, p = mv.pos;
    M.speed = Math.hypot(mv.vel.x, mv.vel.z) * K;
    const air = !mv.grounded && mv.mode === "normal";
    if (air && !M.air) { M.air = true; M.p0.copy(p).multiplyScalar(K); M.top = M.p0.y; }
    if (M.air) M.top = Math.max(M.top, p.y * K);
    if (!air && M.air) { M.air = false; const y = p.y * K; M.jh = M.top - M.p0.y; M.jw = Math.hypot(p.x * K - M.p0.x, p.z * K - M.p0.z); M.fall = M.top - y; }
    this.mt = (this.mt || 0) + dt; if (this.mt > 0.1) { this.mt = 0; this.tw.measure(M); }
  }
  dispose() {
    this.cv.removeEventListener("mousedown", this.h.down); document.removeEventListener("mousemove", this.h.move); window.removeEventListener("mouseup", this.h.up); this.cv.removeEventListener("contextmenu", this.h.ctx);
    document.removeEventListener("pointerlockchange", this.h.lock); window.removeEventListener("keyup", this.h.kup); window.removeEventListener("blur", this.h.blur);
    if (this.locked() && document.exitPointerLock) document.exitPointerLock();
    this.dead = true; this.tw.dispose(); if (this.fig) this.fig.dispose();
    this.runner.dispose(); this.engine.scene.remove(this.rg); this.ui.remove(); this.world.setShowTest(true); this.world.setCpState(null);
  }
}
