// ===== play.js · Spiel: Ego-Ansicht, Bewegung, Waffen, Treffer, HUD, Training mit Dummies, Online (FFA) =====
// Arten: "training" (offline, Dummies als Ziele), "online" (Lobby mit Einladungscode, net.js), "test" (aus dem Map-Editor).
// Wer die Regeln führt (Host bzw. offline): this.match (FFA). Gäste bekommen Ereignisse und Punktestände vom Host.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, RIV, clamp, lerp, damp, DEG } from "riv/core.js";
import { Mover, TUNE } from "riv/move.js";
import { Avatar, packAnim, unpackAnim } from "riv/avatar.js";
import { weaponList, weaponById, derive, damageAt, sprayAt, buildModel, Sfx } from "riv/weapons.js";
import { FFA, COLORS, MAX_HP } from "riv/match.js";
import { Recorder } from "riv/replay.js";

addTexts({
  pClick: L2("Klicken zum Spielen", "Click to play"), pPause: L2("Pause", "Paused"), pCont: L2("Weiter", "Continue"), pStyle: L2("Style-Editor", "Style editor"), pReplay: L2("Replay ansehen", "Watch replay"),
  pLeave: L2("Verlassen", "Leave"), pBackEd: L2("Zurück zum Editor", "Back to editor"), pRespawn: L2("Wiederbelebung in {s} s", "Respawning in {s} s"), pKilledBy: L2("Eliminiert von {n}", "Eliminated by {n}"),
  pYouKilled: L2("Du hast {n} eliminiert", "You eliminated {n}"), pScore: L2("Punkte", "Score"), pWin: L2("{n} gewinnt!", "{n} wins!"), pYouWin: L2("Du gewinnst!", "You win!"), pAgain: L2("Neue Runde", "New round"),
  pReload: L2("Nachladen", "Reloading"), pTrain: L2("Training", "Training"), pTest: L2("Test", "Test"), pName: L2("Name", "Name"), pK: L2("K", "K"), pD: L2("D", "D"), pPing: L2("Verbindung", "Connection"),
  pDummy: L2("Dummy", "Dummy"), pBots: L2("Dummies bewegen sich", "Dummies move"), pHostLeft: L2("Der Host hat das Spiel verlassen.", "The host left the game."), pJoined: L2("{n} ist beigetreten", "{n} joined"), pLeft: L2("{n} hat das Spiel verlassen", "{n} left"),
  pKeys: L2("WASD laufen · Shift sprinten · Leertaste springen/hochziehen · Strg/C ducken & sliden (kurz nach dem Sprung: weiter springen) · linke Maus schießen · rechte Maus zielen · R nachladen · 1/2/Mausrad Waffe · Tab Punkte · Esc Pause",
    "WASD move · Shift sprint · Space jump/pull up · Ctrl/C crouch & slide (right after a jump: longer jump) · left mouse fire · right mouse aim · R reload · 1/2/wheel weapon · Tab scores · Esc pause"),
  pNoClimb: L2("Zweihandwaffe: kein Klettern", "Two-handed weapon: no climbing"), pSpeed: L2("Tempo", "Speed")
});

const UP = new THREE.Vector3(0, 1, 0);
const EYE = 1.62, EYE_LOW = 0.9, EYE_SLIDE = 0.78;

// ---------- Trainings-Dummy: läuft zwischen Punkten hin und her (oder steht), schießt nicht ----------
class Bot {
  constructor(play, id, name, color, wdef) {
    this.play = play; this.id = id; this.mover = new Mover(play.world); this.mover.canClimb = !!wdef.oneHand; this.mover.speedK = derive(wdef).moveK * 0.8;
    this.av = new Avatar(play.engine.scene, play.world, { id: id, name: name, color: color, weapon: wdef }); this.av.setVisible(false); this.av.alive = false;
    this.inp = { wish: new THREE.Vector3(), aim: 0, sprint: false, jump: false, crouchHeld: false, slideHeld: false, slide: false };
    this.goal = null; this.tGoal = 0; this.strafe = 1; this.tStr = 0; this.aimYaw = 0;
  }
  spawn(p, yaw) { this.mover.spawn(p, yaw); this.aimYaw = yaw; this.av.alive = true; this.av.setVisible(true); this.goal = null; }
  die() { this.av.alive = false; this.av.setVisible(false); }
  update(dt, move) {
    if (!this.av.alive) return;
    const m = this.mover, I = this.inp; I.wish.set(0, 0, 0); I.jump = false; I.slide = false;
    if (move) {
      this.tGoal -= dt; this.tStr -= dt;
      if (!this.goal || this.tGoal <= 0 || this.goal.distanceTo(m.pos) < 1.5) { this.goal = this.play.randomPoint(); this.tGoal = 4 + Math.random() * 4; }
      const d = this.goal.clone().sub(m.pos); d.y = 0; if (d.lengthSq() > 0.01) d.normalize();
      if (this.tStr <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.tStr = 0.6 + Math.random() * 1.2; }
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(this.strafe * 0.6);
      I.wish.copy(d).add(side).normalize(); I.sprint = Math.random() < 0.02 ? !I.sprint : I.sprint;
      if (m.grounded && Math.random() < dt * 0.25) I.jump = true;
      if (m.grounded && I.sprint && Math.random() < dt * 0.15) I.slide = true;
      const tp = this.play.myFeet(); if (tp) this.aimYaw = Math.atan2(tp.x - m.pos.x, tp.z - m.pos.z);
    }
    I.aim = this.aimYaw;
    const s = m.update(dt, I);
    this.av.update(dt, m.view, m.yaw, this.aimYaw, 0, s, false);
    if (m.pos.y < -50) this.play.matchDamage(this.id, this.id, 999, false, "fall");
  }
  dispose() { this.av.dispose(); }
}

export class Play {
  constructor(app, o) {
    this.app = app; this.engine = app.engine; this.world = app.world; this.cv = app.engine.renderer.domElement; this.o = o = o || {};
    this.kind = o.kind || "training"; this.net = o.net || null; this.S = app.settings;
    const W = this.world, E = this.engine;
    W.helpers.visible = false; W.setLightMode("game");
    E.scene.add(E.camera); E.camera.near = 0.04; E.camera.updateProjectionMatrix();
    this.sfx = app.sfx; this.sfx.setVol(this.S.vol);
    // Waffen aus dem Loadout
    this.wl = weaponList(); const lo = Object.assign({ primary: "smg", secondary: "pistol" }, store.get(KEYS.loadout, {}));
    this.slots = [weaponById(lo.primary, this.wl), weaponById(lo.secondary, this.wl)].map((w) => ({ w: w, D: derive(w), mag: w.mag, res: w.reserve, model: null }));
    this.slot = 0; this.swapT = 0; this.reloadT = 0; this.fireCd = 0; this.bloom = 0; this.shots = 0; this.lastShot = -9; this.adsK = 0; this.recoil = { p: 0, y: 0, vp: 0, vy: 0 }; this.sprintT = 0; this.trig = false; this.trigEdge = false;
    this.mover = new Mover(W);
    this.inp = { wish: new THREE.Vector3(), aim: 0, sprint: false, jump: false, crouchHeld: false, slideHeld: false, slide: false };
    this.keys = {}; this.yaw = 0; this.pitch = 0; this.roll = 0; this.eye = EYE; this.fovK = 0; this.time = 0; this.alive = false; this.hp = MAX_HP; this.deadT = 0; this.killer = null; this.hurt = 0;
    this.buildHUD();
    this.avatars = new Map(); this.bots = []; this.fx = []; this.feed = [];
    this.myId = this.net ? this.net.myId : "me"; this.myName = (o.name || this.S.name || "Spieler").slice(0, 16);
    this.myColor = o.color || COLORS[0];
    this.buildBody();
    this.rec = new Recorder(this.world.map); this.recT = 0;
    this.authority = !this.net || this.net.isHost;
    if (this.authority) {
      this.match = new FFA({ scoreLimit: o.scoreLimit || (this.kind === "online" ? 20 : 999), timeLimit: o.timeLimit || (this.kind === "online" ? 600 : 36000), spawn: (id) => this.pickSpawn(id), regen: true });
      this.match.addPlayer(this.myId, this.myName, this.myColor);
      if (this.kind !== "online") this.makeBots(o.bots == null ? 4 : o.bots);
      if (this.net) (o.players || []).forEach((p) => { if (p.id !== this.myId) this.match.addPlayer(p.id, p.name, p.color); });
    }
    this.ms = null; this.netT = 0; this.snapT = 0; this.botsMove = store.get(KEYS.ui, {}).botsMove !== false;
    this.pw = {};   // Waffen der anderen Spieler (Werte + Modell), je Spieler: { id: def }
    if (this.net) { this.bindNet(); this.bgTicker(); this.sendDefs(); if (!this.net.isHost) this.net.send({ t: "wq" }); }
    // Shader vorab im Hintergrund übersetzen (parallel, ohne Ruckler), statt beim ersten Sichtkontakt mitten im Spiel
    try { const r = this.engine.renderer; if (r.compileAsync) r.compileAsync(this.engine.scene, this.engine.camera).catch(() => {}); } catch (e) { /* egal */ }
    this.bind();
    this.paused = false; this.click = true;
    this.pause(false); this.$("#rv-click").hidden = false;
  }
  $(s) { return this.root.querySelector(s); }
  // ---------- Eigene Figur (seit v0.2 sichtbar: Körper, Arme, Füße) mit physischer Waffe ----------
  buildBody() {
    // Ein einziges Mündungsfeuer-Licht, immer in der Szene (Stärke 0 = aus). Nie ein-/ausblenden: sonst übersetzt three.js alle Shader neu.
    this.mflash = new THREE.PointLight(0xFFB050, 0, 6, 2); this.engine.scene.add(this.mflash);
    // Effekt-Materialien (Leuchtspur, Einschuss, Staub) werden nach jedem Schuss freigegeben. Damit three.js ihr Shader-Programm dabei
    // nicht jedes Mal wegwirft und beim nächsten Schuss neu übersetzt, bleibt je Art ein unsichtbarer „Halter“ in der Szene.
    const kg = new THREE.BufferGeometry(); kg.setAttribute("position", new THREE.Float32BufferAttribute([0, -500, 0, 0, -500, 0, 0, -500, 0], 3));
    this.keep = [new THREE.Line(kg, new THREE.LineBasicMaterial({ transparent: true, opacity: 0, fog: false })), new THREE.Mesh(kg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))];
    this.keep.forEach((o) => { o.frustumCulled = false; o.userData.noProbe = true; this.engine.scene.add(o); });
    this.me = new Avatar(this.engine.scene, this.world, { id: this.myId, name: this.myName, color: this.myColor, weapon: this.slots[0].w, label: false, fp: true });
    this.me.setVisible(false); this.me.alive = false; this.camOff = new THREE.Vector3();
    this.setSlot(0, true);
  }
  setSlot(i, instant) {
    if (i === this.slot && !instant) return; if (i < 0 || i >= this.slots.length) return;
    this.slot = i; this.reloadT = 0; this.swapT = instant ? 0 : this.slots[i].D.swap; this.shots = 0;
    if (this.me) this.me.setWeapon(this.slots[i].w);
    const W = this.slots[i].w; this.mover.canClimb = !!W.oneHand; this.mover.speedK = this.slots[i].D.moveK;
  }
  get cur() { return this.slots[this.slot]; }
  // ---------- HUD ----------
  buildHUD() {
    this.root = el("div", "rv-hud",
      '<div class="rv-xh" id="rv-xh"><i></i><i></i><i></i><i></i><b id="rv-hm"></b></div><b class="rv-bd" id="rv-bd"></b>' +
      '<div class="rv-dmgdir" id="rv-dd"></div><div class="rv-hurt" id="rv-hurt"></div>' +
      '<div class="rv-hp"><div class="rv-hpbar"><i id="rv-hpi"></i></div><b id="rv-hpn">100</b></div>' +
      '<div class="rv-ammo"><span id="rv-wn"></span><b id="rv-am"></b><em id="rv-res"></em><div class="rv-rl" id="rv-rl"><i></i></div><small id="rv-nc"></small></div>' +
      '<div class="rv-top" id="rv-top"></div><div class="rv-feed" id="rv-feed"></div><div class="rv-msg" id="rv-msg"></div><div class="rv-spd" id="rv-spd"></div>' +
      '<div class="rv-board" id="rv-board" hidden></div>' +
      '<div class="rv-keys" id="rv-keys">' + esc(t("pKeys")) + '</div>' +
      '<div class="rv-click" id="rv-click" hidden>' + t("pClick") + "</div>" +
      '<div class="rv-over" id="rv-over" hidden></div>');
    this.app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.clickUI(e));
    this.keysT = 9;
  }
  pause(on) {
    this.paused = on; const o = this.$("#rv-over");
    if (!on) { o.hidden = true; return; }
    const btn = (k, l, pri) => '<button data-p="' + k + '"' + (pri ? ' class="rv-pri"' : "") + ">" + l + "</button>";
    o.innerHTML = '<div class="rv-box"><h2>' + t("pPause") + "</h2>" + btn("cont", t("pCont"), true) + btn("style", t("pStyle")) + btn("gfx", RIV.lang === "en" ? "Graphics" : "Grafik") + (this.kind !== "online" ? btn("replay", t("pReplay")) : "") +
      (this.kind === "training" ? '<label class="rv-chk"><input type="checkbox" id="rv-bm"' + (this.botsMove ? " checked" : "") + "> " + t("pBots") + "</label>" : "") +
      btn("leave", this.kind === "test" ? t("pBackEd") : t("pLeave")) + "</div>";
    o.hidden = false;
    const bm = this.$("#rv-bm"); if (bm) bm.addEventListener("change", (e) => { this.botsMove = e.target.checked; const u = store.get(KEYS.ui, {}); u.botsMove = this.botsMove; store.set(KEYS.ui, u); });
  }
  clickUI(e) {
    const b = e.target.closest("[data-p]"); if (!b) return;
    const k = b.getAttribute("data-p");
    if (k === "cont") { this.pause(false); this.lock(); }
    else if (k === "style") { this.pause(false); this.app.openStyle(true); }
    else if (k === "gfx") { this.pause(false); this.app.openGfx(true); }
    else if (k === "replay") { this.app.go("replay", { rec: this.rec.data(), back: this.kind === "test" ? "editor" : "menu" }); }
    else if (k === "leave") this.leave();
    else if (k === "again" && this.match) { this.match.restart(); this.$("#rv-over").hidden = true; this.lock(); }
  }
  leave() { if (document.exitPointerLock && this.locked()) document.exitPointerLock(); this.app.go(this.kind === "test" ? "editor" : "menu", this.kind === "online" ? { tab: "play" } : null); }
  // ---------- Eingabe ----------
  bind() {
    const cv = this.cv;
    this.h = {
      down: (e) => {
        if (this.app.styleOpen && this.app.styleOpen()) return;
        if (!this.locked()) { if (!this.paused && (!this.ended || this.kind !== "online")) this.lock(); return; }
        if (e.button === 0) { this.trig = true; this.trigEdge = true; } if (e.button === 2) this.adsHeld = true;
      },
      up: (e) => { if (e.button === 0) this.trig = false; if (e.button === 2) this.adsHeld = false; },
      move: (e) => {
        if (!this.locked() || this.paused) return;
        const k = 0.0022 * this.S.sens * (this.adsK > 0.5 ? this.S.adsSens : 1) / (1 + (this.cur.w.zoom - 1) * this.adsK * 0.5);
        this.yaw -= e.movementX * k; this.pitch = clamp(this.pitch - e.movementY * k * (this.S.invert ? -1 : 1), -1.52, 1.52);
        this.swayX = (this.swayX || 0) + e.movementX * 0.0004; this.swayY = (this.swayY || 0) + e.movementY * 0.0004;
      },
      wheel: (e) => { if (this.locked()) this.setSlot((this.slot + (e.deltaY > 0 ? 1 : this.slots.length - 1)) % this.slots.length); },
      ctx: (e) => e.preventDefault(),
      kup: (e) => { this.keys[e.code] = false; },
      lock: () => { const L = this.locked(); this.$("#rv-click").hidden = L || this.paused; if (!L && !this.paused && !this.ended && !(this.app.styleOpen && this.app.styleOpen())) this.pause(true); if (!L) { this.trig = false; this.adsHeld = false; this.keys = {}; } },
      blur: () => { this.keys = {}; this.trig = false; }
    };
    cv.addEventListener("mousedown", this.h.down); window.addEventListener("mouseup", this.h.up); window.addEventListener("mousemove", this.h.move);
    cv.addEventListener("wheel", this.h.wheel, { passive: true }); cv.addEventListener("contextmenu", this.h.ctx);
    window.addEventListener("keyup", this.h.kup); document.addEventListener("pointerlockchange", this.h.lock); window.addEventListener("blur", this.h.blur);
  }
  locked() { return document.pointerLockElement === this.cv; }
  lock() { try { const r = this.cv.requestPointerLock && this.cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} this.sfx.ensure(); }
  key(e) {
    const c = e.code;
    if (c === "Escape") { if (this.app.styleOpen && this.app.styleOpen()) { this.app.openStyle(false); return true; } if (this.paused) { this.pause(false); this.lock(); } else if (!this.locked()) this.pause(true); return true; }
    if (c === "Tab") { this.$("#rv-board").hidden = false; this.boardHeld = true; this.renderBoard(); return true; }
    if (this.paused) return false;
    if (!this.keys[c]) {
      if (c === "Space") this.inp.jump = true;
      if (c === "ControlLeft" || c === "ControlRight" || c === "KeyC") this.inp.slide = true;
      if (c === "KeyR") this.startReload();
      if (c === "Digit1") this.setSlot(0); if (c === "Digit2") this.setSlot(1);
      if (c === "KeyQ") this.setSlot(this.lastSlot != null ? this.lastSlot : 1 - this.slot);
    }
    this.keys[c] = true;
    return /^(Space|KeyW|KeyA|KeyS|KeyD|KeyC|KeyR|KeyQ|ControlLeft|ControlRight|ShiftLeft|ShiftRight|Digit1|Digit2)$/.test(c);
  }
  keyUp(e) { if (e.code === "Tab") { this.$("#rv-board").hidden = true; this.boardHeld = false; } }
  // ---------- Spawns ----------
  spawns() { const L = this.world.map.spawns || []; return L.length ? L : [{ p: [0, 0, 0], yaw: 0 }]; }
  pickSpawn(id) {
    const L = this.spawns(), others = [];
    if (id !== this.myId && this.alive) others.push(this.mover.pos.clone());
    this.avatars.forEach((A, k) => { if (k !== id && A.av.alive) others.push(A.av.pos.clone()); });
    this.bots.forEach((b) => { if (b.id !== id && b.av.alive) others.push(b.mover.pos.clone()); });
    let best = null, bd = -1;
    L.forEach((s) => { const p = new THREE.Vector3(s.p[0], s.p[1], s.p[2]); let d = others.length ? Infinity : Math.random() * 10; others.forEach((o) => { d = Math.min(d, o.distanceTo(p)); }); d += Math.random() * 3; if (d > bd) { bd = d; best = s; } });
    const p = best.p.slice(); if (L.length === 1 && others.length) { const a = Math.random() * Math.PI * 2; p[0] += Math.cos(a) * 3; p[2] += Math.sin(a) * 3; }
    const sf = this.world.surfaceAt(p[0], p[2], p[1] + 1.5, 6); if (sf) p[1] = sf.y;
    return { p: p, yaw: best.yaw || 0 };
  }
  randomPoint() {
    const b = this.world.bounds(), L = this.spawns();
    for (let i = 0; i < 8; i++) {
      const x = b.c.x + (Math.random() - 0.5) * b.r * 1.4, z = b.c.z + (Math.random() - 0.5) * b.r * 1.4, sf = this.world.surfaceAt(x, z, 60, 120);
      if (sf && sf.n.y > 0.7) return new THREE.Vector3(x, sf.y, z);
    }
    const s = L[Math.floor(Math.random() * L.length)]; return new THREE.Vector3(s.p[0], s.p[1], s.p[2]);
  }
  myFeet() { return this.alive ? this.mover.pos : null; }
  makeBots(n) {
    const w = this.wl.find((x) => x.id === "smg") || this.wl[0];
    for (let i = 0; i < n; i++) {
      const id = "bot" + i, b = new Bot(this, id, t("pDummy") + " " + (i + 1), COLORS[(i + 1) % COLORS.length], w);
      this.bots.push(b); this.match.addPlayer(id, b.av.name, b.av.color);
    }
  }
  respawn(p, yaw) {
    this.mover.spawn(p, yaw);
    // Spawn steckt in einer Form (Map-Fehler): die Kollision drückt dann nach unten weg → oben auf die Form stellen
    if (this.mover.pos.y < p[1] - 0.3) { const h = this.world.ray(new THREE.Vector3(p[0], p[1] + 30, p[2]), new THREE.Vector3(0, -1, 0), 40, false); if (h) this.mover.spawn([p[0], h.point.y, p[2]], yaw); }
    this.yaw = yaw; this.pitch = 0; this.alive = true; this.hp = MAX_HP; this.killer = null;
    this.slots.forEach((S) => { S.mag = S.w.mag; S.res = S.w.reserve; }); this.reloadT = 0; this.recoil = { p: 0, y: 0, vp: 0, vy: 0 }; this.bloom = 0;
    this.me.setVisible(true); this.me.alive = true; this.me.rig.reset(); this.camOff.set(0, 0, 0); this.$("#rv-msg").textContent = "";
  }
  // ---------- Regeln (Host/offline) und Ereignisse ----------
  matchDamage(att, vic, dmg, head, wid) { if (this.match) this.match.damage(att, vic, dmg, head, wid); }
  nameOf(id) { if (id === this.myId) return this.myName; const A = this.avatars.get(id) || this.bots.find((b) => b.id === id); if (A) return A.av ? A.av.name : A.name; const p = this.ms && this.ms.p.find((x) => x[0] === id); return p ? p[1] : "?"; }
  avOf(id) { const A = this.avatars.get(id); if (A) return A.av; const b = this.bots.find((x) => x.id === id); return b ? b.av : null; }
  applyEvents(L) {
    L.forEach((e) => {
      this.rec.event(this.time, e);
      if (e.type === "join") { if (e.id !== this.myId && !this.bots.some((b) => b.id === e.id)) this.ensureAv(e.id, e.name, e.color); if (this.kind === "online" && e.id !== this.myId) this.toastFeed(t("pJoined").replace("{n}", e.name)); }
      else if (e.type === "leave") { const A = this.avatars.get(e.id); if (A) { this.toastFeed(t("pLeft").replace("{n}", A.av.name)); A.av.dispose(); this.avatars.delete(e.id); } }
      else if (e.type === "dmg") {
        if (e.vic === this.myId) { this.hp = e.hp; this.hurt = Math.min(1, this.hurt + e.dmg / 60); this.dmgFrom(e.att); }
        else { const a = this.avOf(e.vic); if (a) a.hitFlash(); }
      } else if (e.type === "kill") {
        this.addFeed(e);
        if (e.vic === this.myId) { this.alive = false; this.deadT = 0; this.killer = e.att; this.me.setVisible(false); this.me.alive = false; this.$("#rv-msg").textContent = t("pKilledBy").replace("{n}", this.nameOf(e.att)); }
        else { const b = this.bots.find((x) => x.id === e.vic); if (b) b.die(); const A = this.avatars.get(e.vic); if (A) { A.av.alive = false; A.av.setVisible(false); } }
        if (e.att === this.myId && e.vic !== this.myId) { this.sfx.kill(); this.flashMsg(t("pYouKilled").replace("{n}", this.nameOf(e.vic))); }
      } else if (e.type === "spawn") {
        if (e.id === this.myId) this.respawn(e.p, e.yaw);
        else { const b = this.bots.find((x) => x.id === e.id); if (b) b.spawn(e.p, e.yaw); const A = this.avatars.get(e.id); if (A) { A.av.alive = true; A.av.setVisible(true); A.buf = []; } }
      } else if (e.type === "end") this.showEnd(e.win);
      else if (e.type === "restart") { this.ended = false; this.$("#rv-over").hidden = true; }
    });
  }
  ensureAv(id, name, color) {
    let A = this.avatars.get(id); if (A) return A;
    A = { av: new Avatar(this.engine.scene, this.world, { id: id, name: name || "?", color: color || "#888", weapon: this.wl[0] }), buf: [], wid: null };
    A.av.setVisible(false); A.av.alive = false; this.avatars.set(id, A); return A;
  }
  showEnd(win) {
    this.ended = true; const o = this.$("#rv-over");
    const me = win === this.myId, n = win ? this.nameOf(win) : "–";
    o.innerHTML = '<div class="rv-box"><h2>' + esc(me ? t("pYouWin") : t("pWin").replace("{n}", n)) + "</h2>" + this.boardHtml() + (this.authority ? '<button class="rv-pri" data-p="again">' + t("pAgain") + "</button>" : "") +
      (this.kind !== "online" ? '<button data-p="replay">' + t("pReplay") + "</button>" : "") + '<button data-p="leave">' + t("pLeave") + "</button></div>";
    o.hidden = false; if (document.exitPointerLock && this.locked()) document.exitPointerLock();
  }
  dmgFrom(id) {
    const a = this.avOf(id); if (!a) return;
    const d = a.pos.clone().sub(this.mover.pos), ang = Math.atan2(d.x, d.z) - this.yaw;
    const i = el("i", ""); i.style.transform = "rotate(" + (-ang) + "rad)"; this.$("#rv-dd").appendChild(i); setTimeout(() => i.remove(), 900);
  }
  addFeed(e) {
    const w = this.wl.find((x) => x.id === e.wid), row = el("div", "", '<b style="color:' + esc((this.colorOf(e.att)) || "#fff") + '">' + esc(this.nameOf(e.att)) + "</b> <span>" + esc(w ? w.name : e.wid === "fall" ? "⤓" : "✕") + (e.head ? " ◎" : "") + '</span> <b style="color:' + esc(this.colorOf(e.vic) || "#fff") + '">' + esc(this.nameOf(e.vic)) + "</b>");
    if (e.att === e.vic) row.innerHTML = '<span>✕</span> <b style="color:' + esc(this.colorOf(e.vic) || "#fff") + '">' + esc(this.nameOf(e.vic)) + "</b>";
    const f = this.$("#rv-feed"); f.appendChild(row); setTimeout(() => row.remove(), 5000); while (f.children.length > 5) f.firstChild.remove();
  }
  toastFeed(s) { const f = this.$("#rv-feed"), row = el("div", "rv-info", esc(s)); f.appendChild(row); setTimeout(() => row.remove(), 4000); }
  colorOf(id) { if (id === this.myId) return this.myColor; const a = this.avOf(id); if (a) return a.color; const p = this.ms && this.ms.p.find((x) => x[0] === id); return p ? p[2] : null; }
  flashMsg(s) { const m = this.$("#rv-msg"); if (this.alive) { m.textContent = s; clearTimeout(this.msgT); this.msgT = setTimeout(() => { if (this.alive) m.textContent = ""; }, 1600); } }
  scoreRows() {
    const S = this.match ? this.match.snapshot() : this.ms; if (!S) return [];
    return S.p.slice().sort((a, b) => b[3] - a[3] || a[4] - b[4]);
  }
  boardHtml() {
    const rows = this.scoreRows();
    return '<table class="rv-tab"><tr><th></th><th>' + t("pName") + "</th><th>" + t("pK") + "</th><th>" + t("pD") + "</th></tr>" + rows.map((r, i) => "<tr" + (r[0] === this.myId ? ' class="rv-me"' : "") + "><td>" + (i + 1) + '</td><td><i style="background:' + esc(r[2]) + '"></i>' + esc(r[1]) + "</td><td>" + r[3] + "</td><td>" + r[4] + "</td></tr>").join("") + "</table>";
  }
  renderBoard() { this.$("#rv-board").innerHTML = '<h3>Free for All</h3>' + this.boardHtml(); }
  // ---------- Netz ----------
  bindNet() {
    const N = this.net;
    N.on("msg", (from, m) => this.netMsg(from, m));
    N.on("peer", (id, joined) => {
      if (!joined) {
        if (!N.isHost && id === N.hostId) { this.toastFeed(t("pHostLeft")); this.hostGone = true; this.showEnd(null); return; }
        if (this.match) this.match.removePlayer(id);
      }
    });
  }
  netMsg(from, m) {
    if (m.t === "s" && this.net.isHost) { const A = this.avatars.get(from); if (A) this.pushState(A, m.d); }
    else if (m.t === "S" && !this.net.isHost) m.l.forEach((x) => { if (x[0] === this.myId) return; const A = this.ensureAv(x[0], x[1], x[2]); if (A.av.name !== x[1] && x[1]) { /* Name kommt mit dem Spielstand */ } this.pushState(A, x[3]); });
    else if (m.t === "w" && m.id && m.id !== this.myId && Array.isArray(m.l)) {
      const P = this.pw[m.id] = {}; m.l.forEach((w) => { if (w && w.id) P[w.id] = w; });
      const A = this.avatars.get(m.id); if (A) A.wid = null;
      if (this.net.isHost) this.net.send(m, false, null, from);
    }
    else if (m.t === "wq" && this.net.isHost) { this.sendDefs(from); for (const id in this.pw) if (id !== from) this.net.send({ t: "w", id: id, l: Object.values(this.pw[id]) }, false, from); }
    else if (m.t === "f") { this.shotFx(m); if (this.net.isHost) this.net.send(m, true, null, from); }
    else if (m.t === "h" && this.net.isHost) this.match.damage(from, m.v, clamp(+m.d || 0, 0, 250), !!m.hd, m.w);
    else if (m.t === "e" && !this.net.isHost) this.applyEvents(m.l);
    else if (m.t === "m" && !this.net.isHost) { this.ms = m.m; this.ms.p.forEach((p) => { if (p[0] !== this.myId) { const A = this.ensureAv(p[0], p[1], p[2]); if (A.av.name !== p[1]) { A.av.name = p[1]; } } else this.hp = p[5]; }); }
    else if (m.t === "hello" && this.net.isHost) {
      // Beitritt während des laufenden Spiels: Farbe vergeben, Map und Spielerliste schicken
      const used = []; this.match.players.forEach((p) => used.push(p.color)); const col = COLORS.find((c) => used.indexOf(c) < 0) || COLORS[this.match.players.size % COLORS.length], name = String(m.name || "?").slice(0, 16);
      this.match.addPlayer(from, name, col); this.ensureAv(from, name, col);
      const pl = []; this.match.players.forEach((p) => pl.push({ id: p.id, name: p.name, color: p.color, host: p.id === this.myId }));
      const mp = this.o.mapRef && this.o.mapRef.ref ? { ref: this.o.mapRef.ref } : this.world.toJSON();
      this.net.send({ t: "start", map: mp, rules: { scoreLimit: this.match.scoreLimit, timeLimit: this.match.timeLimit }, players: pl }, false, from);
    }
  }
  pushState(A, d) {
    const now = performance.now(); A.buf.push({ tm: now, d: d }); while (A.buf.length > 30) A.buf.shift();
    if (d[9] !== A.wid) { A.wid = d[9]; A.av.setWeapon(this.wdefOf(A.av.id, d[9])); }
  }
  // Eigene Waffen (mit Modell) an alle: Gäste schicken an den Host, der verteilt weiter
  sendDefs(to) { const l = this.slots.map((S) => S.w); this.net.send({ t: "w", id: this.myId, l: l }, false, to || null); }
  wdefOf(owner, wid) { const P = this.pw[owner]; return (P && P[wid]) || weaponById(wid, this.wl); }
  myState() {
    const m = this.mover, s = this.lastAnim || m.animState(this.inp), r3 = (v) => Math.round(v * 1000) / 1000;
    return [r3(m.view.x), r3(m.view.y), r3(m.view.z), r3(m.vel.x), r3(m.vel.y), r3(m.vel.z), r3(m.yaw), r3(this.yaw), r3(this.pitch), this.cur.w.id, this.adsK > 0.5 ? 1 : 0, this.alive ? 1 : 0, packAnim(s)];
  }
  // Andere Spieler: 100 ms in der Vergangenheit zwischen zwei Ständen
  remoteUpdate(dt) {
    const now = performance.now() - 100;
    this.avatars.forEach((A) => {
      const B = A.buf; if (!B.length) return;
      let i = B.length - 1; while (i > 0 && B[i - 1].tm > now) i--;
      const b = B[i], a = i > 0 ? B[i - 1] : b, k = b.tm > a.tm ? clamp((now - a.tm) / (b.tm - a.tm), 0, 1) : 1, d0 = a.d, d1 = b.d;
      if (!d1[11]) { if (A.av.alive && !this.authority) { A.av.alive = false; A.av.setVisible(false); } return; }
      if (!A.av.alive && !this.authority) { A.av.alive = true; A.av.setVisible(true); }
      if (!A.av.alive) return;
      const p = new THREE.Vector3(lerp(d0[0], d1[0], k), lerp(d0[1], d1[1], k), lerp(d0[2], d1[2], k));
      if (p.distanceTo(new THREE.Vector3(d1[0], d1[1], d1[2])) > 4) p.set(d1[0], d1[1], d1[2]);
      const la = (x, y) => x + (((y - x + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * k;
      A.av.update(dt, p, la(d0[6], d1[6]), la(d0[7], d1[7]), lerp(d0[8], d1[8], k), unpackAnim(d1[12]), !!d1[10]);
    });
  }
  // Spielstand und Netz laufen in echter Zeit (nicht mit dem gedeckelten Bild-dt), damit Respawn/Zeitlimit bei Rucklern stimmen.
  // Im Hintergrund-Tab gibt es kein requestAnimationFrame mehr: dann tickt ein kleiner Worker (30×/s) weiter, sonst friert beim Host das Spiel für alle ein.
  serverTick() {
    const now = performance.now(), dt = Math.min(1, Math.max(0, (now - (this.rt || now)) / 1000)); this.rt = now;
    if (this.match) { this.match.update(dt); if (!this.net) this.applyEvents(this.match.take()); }
    if (this.net) this.netTick(dt);
  }
  bgTicker() {
    if (!this.net || typeof Worker === "undefined") return;
    try {
      const url = URL.createObjectURL(new Blob(["setInterval(function(){postMessage(0)},33)"], { type: "text/javascript" }));
      this.bgW = new Worker(url); URL.revokeObjectURL(url);
      this.bgW.onmessage = () => { if (document.hidden && !this.disposed) this.serverTick(); };
    } catch (e) { this.bgW = null; }
  }
  netTick(dt) {
    const N = this.net; this.netT += dt; this.snapT += dt;
    if (this.netT >= 1 / 30) {
      this.netT = 0;
      if (N.isHost) {
        const L = [[this.myId, this.myName, this.myColor, this.myState()]];
        this.avatars.forEach((A, id) => { if (A.buf.length) { const p = this.match.players.get(id); L.push([id, p ? p.name : A.av.name, p ? p.color : A.av.color, A.buf[A.buf.length - 1].d]); } });
        N.peers().forEach((pid) => N.send({ t: "S", l: L.filter((x) => x[0] !== pid) }, true, pid));
      } else N.send({ t: "s", d: this.myState() }, true);
    }
    if (N.isHost) {
      const ev = this.match.take(); if (ev.length) { N.send({ t: "e", l: ev }); this.applyEvents(ev); }
      if (this.snapT > 0.5) { this.snapT = 0; N.send({ t: "m", m: this.match.snapshot() }); }
    }
  }
  // ---------- Schießen ----------
  canFire() {
    const m = this.mover.mode; if (!this.alive || this.paused || this.ended) return false;
    // v0.21: Abzug geht immer (Sprint, Klettern, Wand) – der Schuss geht dorthin, wohin die Waffe gerade zeigt. Nur Wechseln und Nachladen sperren.
    return this.swapT <= 0 && this.reloadT <= 0;
  }
  startReload() { const S = this.cur; if (this.reloadT > 0 || S.mag >= S.w.mag || S.res <= 0 || !this.alive) return; this.reloadT = S.D.reload; this.reloadDur = S.D.reload; this.sfx.play("mag", { v: 0.5 }); }
  fire() {
    const S = this.cur, W = S.w, D = S.D, cam = this.engine.camera;
    if (S.mag <= 0) { if (this.trigEdge) this.sfx.play("click", { v: 0.6 }); if (S.res > 0) this.startReload(); return; }
    S.mag--; this.fireCd = D.interval; this.shots++; this.lastShot = this.time;
    // Schuss aus dem echten Lauf (gunrig.js): Start auf der Laufachse, Richtung = Lauf, darum herum die Streuung
    const rig = this.me.rig, sp = this.spread() * DEG, o = rig.start.clone(), f = rig.dir.clone();
    const r = new THREE.Vector3().crossVectors(f, Math.abs(f.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : UP).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * Math.tan(sp);
    const dir = f.clone().addScaledVector(r, Math.cos(a) * rr).addScaledVector(u, Math.sin(a) * rr).normalize();
    const wh = this.world.ray(o, dir, 400, false), far = wh ? wh.distance : 400;
    let best = null, bid = null;
    const test = (id, av) => { if (!av || !av.alive) return; const h = av.hitTest(o, dir, far); if (h && (!best || h.t < best.t)) { best = h; bid = id; } };
    this.avatars.forEach((A, id) => test(id, A.av)); this.bots.forEach((b) => test(b.id, b.av));
    const end = o.clone().addScaledVector(dir, best ? best.t : far);
    if (best) {
      const dmg = damageAt(W, best.t, best.head);
      if (this.authority) this.match.damage(this.myId, bid, dmg, best.head, W.id); else this.net.send({ t: "h", v: bid, d: dmg, hd: best.head ? 1 : 0, w: W.id });
      this.hitMark(best.head); this.sfx.hit(best.head); const av = this.avOf(bid); if (av) av.hitFlash();
    }
    const mz = rig.muzzle.clone();
    const fx = { t: "f", id: this.myId, o: [mz.x, mz.y, mz.z].map((v) => Math.round(v * 100) / 100), e: [end.x, end.y, end.z].map((v) => Math.round(v * 100) / 100), w: W.id, hit: best ? 1 : 0, n: wh && !best && wh.face ? (() => { const n = wh.face.normal.clone(); if (wh.object && wh.object.matrixWorld && !wh.terrain) n.transformDirection(wh.object.matrixWorld); return [n.x, n.y, n.z].map((v) => Math.round(v * 100) / 100); })() : null };
    this.shotFx(fx, true);
    if (this.net) this.net.send(fx, true);
    this.rec.event(this.time, fx);
    // Rückstoß: Muster (lernbar) + etwas Zufall, Stärke nach Kontrolle; im Visier weniger
    const pat = sprayAt(this.shots), adsK = 1 - this.adsK * 0.35;
    this.recoil.vp += D.kick * (0.85 + Math.random() * 0.3) * adsK * 14;
    this.recoil.vy += (pat[0] * D.pattern + (Math.random() - 0.5)) * D.kickSide * adsK * 10;
    this.bloom = Math.min(D.bloomMax, this.bloom + D.bloom);
    this.kickT = 1; this.sfx.shot(W, { v: 0.55 });
    const G = this.me.gun.userData, fl = G.flash; fl.visible = true; fl.rotation.z = Math.random() * 3; this.mflash.position.copy(mz); this.mflash.intensity = 3; this.flashT = 0.04;
  }
  spread() {
    const D = this.cur.D, m = this.mover, sp = Math.hypot(m.vel.x, m.vel.z), air = !m.grounded && m.mode !== "wallrun";
    return lerp(D.hip, D.ads, this.adsK) + this.bloom + D.movePen * clamp(sp / TUNE.run, 0, 1.4) * (1 - this.adsK * 0.5) + (air ? D.airPen : 0) + (m.mode === "slide" ? D.movePen * 0.3 : 0);
  }
  hitMark(head) { const h = this.$("#rv-hm"); h.className = head ? "rv-head" : ""; h.style.opacity = 1; clearTimeout(this.hmT); this.hmT = setTimeout(() => { h.style.opacity = 0; }, 180); }
  shotFx(m, mine) {
    const o = new THREE.Vector3(m.o[0], m.o[1], m.o[2]), e = new THREE.Vector3(m.e[0], m.e[1], m.e[2]), W = m.id && m.id !== this.myId ? this.wdefOf(m.id, m.w) : (this.wl.find((x) => x.id === m.w) || this.wl[0]);
    const g = new THREE.BufferGeometry().setFromPoints([o, e]), line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: W.tracer || "#FFD27A", transparent: true, opacity: 0.85, fog: false }));
    line.userData.noProbe = true; this.engine.scene.add(line); this.fx.push({ o: line, t: 0, d: 0.07 });
    if (!m.hit && m.n) {
      const n = new THREE.Vector3(m.n[0], m.n[1], m.n[2]), puff = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), new THREE.MeshBasicMaterial({ color: 0x1A1B1E, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      puff.position.copy(e).addScaledVector(n, 0.01); puff.lookAt(e.clone().add(n)); puff.userData.noProbe = true; this.engine.scene.add(puff); this.fx.push({ o: puff, t: 0, d: 6, fade: true });
      const dust = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), new THREE.MeshBasicMaterial({ color: 0xD8D2C4, transparent: true, opacity: 0.7, depthWrite: false }));
      dust.position.copy(e).addScaledVector(n, 0.05); dust.userData.noProbe = true; this.engine.scene.add(dust); this.fx.push({ o: dust, t: 0, d: 0.35, grow: 4, fade: true });
    }
    if (!mine && m.id) { const av = this.avOf(m.id); if (av && this.alive) { const d = av.pos.distanceTo(this.mover.pos), pan = clamp(new THREE.Vector3().subVectors(av.pos, this.mover.pos).normalize().dot(new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw))) * -1, -1, 1); this.sfx.shot(W, { v: clamp(0.5 / (1 + d * 0.06), 0.04, 0.5), pan: pan, dist: d }); } }
  }
  fxUpdate(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const F = this.fx[i]; F.t += dt; const k = F.t / F.d;
      if (F.grow) F.o.scale.setScalar(1 + k * F.grow);
      if (F.fade || F.o.isLine) F.o.material.opacity = (F.o.isLine ? 0.85 : 0.8) * (1 - k);
      if (k >= 1) { this.engine.scene.remove(F.o); F.o.geometry.dispose(); F.o.material.dispose(); this.fx.splice(i, 1); }
    }
  }
  // ---------- Schleife ----------
  update(dt) {
    this.time += dt; const k = this.keys, mv = this.mover, cam = this.engine.camera, S = this.cur, D = S.D;
    this.serverTick();
    // Eingabe → Bewegung
    const active = this.alive && !this.paused && !this.ended && this.locked();
    const fx = active ? (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) : 0, sx = active ? (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) : 0;
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), r = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const w = this.inp.wish.set(0, 0, 0).addScaledVector(f, fx).addScaledVector(r, sx); if (w.lengthSq() > 1) w.normalize();
    const firing = this.trig && active, ads = !!this.adsHeld && active && this.reloadT <= 0;
    this.inp.sprint = active && !!(k.ShiftLeft || k.ShiftRight) && !firing && !ads && fx > 0;
    this.inp.aim = this.yaw; this.inp.crouchHeld = active && !!(k.ControlLeft || k.ControlRight || k.KeyC); this.inp.slideHeld = this.inp.crouchHeld;
    if (!active) { this.inp.jump = false; this.inp.slide = false; }
    mv.speedK = lerp(D.moveK, D.adsMoveK, this.adsK);
    if (this.alive) {
      const s = mv.update(dt, this.inp); this.lastAnim = s;
      if (mv.pos.y < -40) { if (this.authority) this.matchDamage(this.myId, this.myId, 999, false, "fall"); else if (!this.fellT || this.time - this.fellT > 2) { this.fellT = this.time; this.net.send({ t: "h", v: this.myId, d: 999, hd: 0, w: "fall" }); } }
      mv.events.forEach((ev) => { if (ev === "slide" || ev === "airslide") this.sfx.play("slide", { v: 0.35 }); else if (ev === "land" || ev === "hard") this.sfx.play("land", { v: 0.5 }); else if (ev === "jump" || ev === "walljump" || ev === "hangjump") this.sfx.play("step", { v: 0.4, rate: 0.7 }); }); mv.events.length = 0;
    }
    this.inp.jump = false; this.inp.slide = false;
    // Sprint → Schießen erst nach kurzer Zeit (Handhabung)
    if (this.inp.sprint && mv.grounded && Math.hypot(mv.vel.x, mv.vel.z) > TUNE.run * 0.9) this.sprintT = D.sprintOut; else this.sprintT = Math.max(0, this.sprintT - dt);
    // Waffe
    this.fireCd -= dt; this.swapT = Math.max(0, this.swapT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const need = S.w.mag - S.mag, take = Math.min(need, S.res); S.mag += take; S.res -= take; this.shots = 0; } }
    this.adsK = clamp(this.adsK + (ads ? 1 : -1) * dt / D.adsTime, 0, 1);
    if (firing && this.canFire() && this.fireCd <= 0 && (S.w.mode === "auto" || this.trigEdge)) this.fire();
    else if (firing && this.trigEdge && S.mag <= 0 && this.reloadT <= 0) this.fire();
    this.trigEdge = false;
    if (!firing || this.time - this.lastShot > D.interval * 2.5) { this.bloom = Math.max(0, this.bloom - D.bloomDecay * dt); if (this.time - this.lastShot > 0.35) this.shots = 0; }
    // Rückstoß: Stoß (Geschwindigkeit) → Winkel, danach Rückkehr zur Hälfte
    const R = this.recoil; this.pitch = clamp(this.pitch + R.vp * dt * DEG, -1.52, 1.52); this.yaw += R.vy * dt * DEG; R.p += R.vp * dt; R.y += R.vy * dt;
    R.vp *= Math.exp(-22 * dt); R.vy *= Math.exp(-22 * dt);
    if (!firing || this.time - this.lastShot > D.interval * 1.5) { const back = Math.min(Math.abs(R.p) * 0.5, D.recover * dt); if (R.p > 0) { this.pitch -= back * DEG; R.p -= back * 2; } R.p = Math.max(0, R.p); R.y *= Math.exp(-3 * dt); }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) { if (this.me.gun) this.me.gun.userData.flash.visible = false; this.mflash.intensity = 0; } }
    // Kamera
    const md = mv.mode, eyeT = md === "slide" ? EYE_SLIDE : mv.low ? EYE_LOW : EYE;
    this.eye = damp(this.eye, eyeT, 14, dt);
    const rollT = md === "wallrun" ? -(mv.wallSide || 1) * 0.11 : md === "slide" ? 0.035 : 0;
    this.roll = damp(this.roll, rollT, 8, dt);
    if (this.alive) {
      // Kamera im Kopf der eigenen Figur: Grundhöhe aus der Bewegung, Versatz zum Kopf-Knochen geglättet (kein Wackeln, kein Nachziehen)
      this.me.updateBody(dt, mv.view, mv.yaw, this.lastAnim || mv.animState(this.inp));
      const base = new THREE.Vector3(mv.view.x, mv.view.y + this.eye, mv.view.z), off = this.me.eyePos(this.yaw).sub(base);
      off.y = clamp(off.y, -0.15, 0.1); if (off.length() > 0.7) off.setLength(0.7);   // Höhe kommt aus der Bewegung, der Kopf darf sie nur leicht verschieben
      this.camOff.lerp(off, 1 - Math.exp(-12 * Math.min(dt, 0.05)));
      const down = Math.max(0, -Math.sin(this.pitch));   // beim Runterschauen Kopf etwas vor (Füße sehen statt in die Brust)
      cam.position.copy(base).add(this.camOff); cam.position.x += Math.sin(this.yaw) * 0.07 * down; cam.position.z += Math.cos(this.yaw) * 0.07 * down;
      cam.rotation.set(this.pitch, this.yaw + Math.PI, this.roll, "YXZ"); cam.updateMatrixWorld();
    } else this.deathCam(dt);
    const sp = Math.hypot(mv.vel.x, mv.vel.z), fovKick = (md === "slide" ? 6 : 0) + clamp((sp - TUNE.run) / (TUNE.sprint - TUNE.run), 0, 1) * 4 + (md === "wallrun" ? 3 : 0);
    this.fovK = damp(this.fovK, fovKick, 6, dt);
    const hf = this.S.fov + this.fovK, zoom = 1 + (S.w.zoom - 1) * this.adsK, vf = 2 * Math.atan(Math.tan(hf * DEG / 2) / Math.max(0.5, cam.aspect)) / DEG / zoom;
    if (Math.abs(cam.fov - vf) > 0.01) { cam.fov = vf; cam.updateProjectionMatrix(); }
    if (this.alive) this.vmUpdate(dt, sp);
    this.engine.focus(mv.pos);
    // andere
    this.bots.forEach((b) => b.update(dt, this.botsMove));
    if (this.net) this.remoteUpdate(dt);
    this.fxUpdate(dt);
    this.hud(dt, sp);
    // Aufnahme (30 Bilder/s) fürs Replay
    this.recT += dt; if (this.recT >= 1 / 30) { this.recT = 0; this.record(); }
  }
  record() {
    const L = [];
    L.push([this.myId, this.myName, this.myColor, this.myState()]);
    this.bots.forEach((b) => { const m = b.mover; L.push([b.id, b.av.name, b.av.color, [m.view.x, m.view.y, m.view.z, m.vel.x, m.vel.y, m.vel.z, m.yaw, b.aimYaw, 0, "smg", 0, b.av.alive ? 1 : 0, packAnim(b.av.s)]]); });
    this.avatars.forEach((A, id) => { if (A.buf.length) L.push([id, A.av.name, A.av.color, A.buf[A.buf.length - 1].d]); });
    this.rec.frame(this.time, L);
  }
  deathCam(dt) {
    this.deadT += dt; const cam = this.engine.camera, mv = this.mover, a = this.killer ? this.avOf(this.killer) : null;
    const base = mv.pos.clone(); base.y += 1.2 + Math.min(1.5, this.deadT * 1.2);
    cam.position.lerp(base.clone().add(new THREE.Vector3(Math.sin(this.yaw) * -2.2, 0, Math.cos(this.yaw) * -2.2)), 1 - Math.exp(-3 * dt));
    if (a && a.alive) cam.lookAt(a.pos.x, a.pos.y + 1.2, a.pos.z); else cam.lookAt(mv.pos.x, mv.pos.y + 0.6, mv.pos.z);
  }
  // Haltung der Waffe (Versatz zur Hüft-/Visierhaltung): Wippen, Nachschwingen, Rückstoß, Sprint, Slide, Nachladen, Wechsel.
  // Die Waffe selbst ist physisch (gunrig.js): Trägheit, Kollision mit der Welt, Schuss aus der Mündung.
  vmUpdate(dt, sp) {
    const S = this.cur, W = S.w, mv = this.mover, a = this.adsK, md = mv.mode;
    this.bobT = (this.bobT || 0) + dt * (mv.grounded && md === "normal" ? sp * 1.25 : 0);
    const bob = mv.grounded && md === "normal" ? clamp(sp / 8, 0, 1.2) * (1 - a * 0.85) : 0;
    const p = new THREE.Vector3();
    p.x += Math.sin(this.bobT) * 0.012 * bob; p.y += Math.abs(Math.cos(this.bobT)) * 0.012 * bob;
    this.swayX = (this.swayX || 0) * Math.exp(-10 * dt); this.swayY = (this.swayY || 0) * Math.exp(-10 * dt);
    p.x -= clamp(this.swayX, -0.05, 0.05) * (1 - a * 0.8); p.y += clamp(this.swayY, -0.05, 0.05) * (1 - a * 0.8);
    this.kickT = Math.max(0, (this.kickT || 0) - dt * 14); const kick = this.kickT * 0.04 * (W.cls === "smg" ? 0.8 : 1.2);
    let rx = this.kickT * 0.08, ry = 0, rz = 0;
    const sprint = this.inp.sprint && mv.grounded && sp > TUNE.run * 0.9 ? 1 : 0; this.sprK = damp(this.sprK || 0, sprint, 10, dt);
    rx -= this.sprK * 0.35; ry += this.sprK * 0.6; p.x -= this.sprK * 0.05; p.y -= this.sprK * 0.03;
    this.slK = damp(this.slK || 0, md === "slide" ? 1 : 0, 10, dt); rz += this.slK * 0.25; p.x += this.slK * 0.04; p.y += this.slK * 0.03;   // Slide: Waffe etwas zur Seite, Beine frei
    // Steil nach unten schauen: Waffe bleibt vor der Brust (zeigt nicht auf die Füße), damit man Körper und Füße sieht
    const lookDown = Math.max(0, -this.pitch - 0.7); rx += lookDown * 0.85; p.z += lookDown * 0.06;
    if (this.reloadT > 0) { const k = 1 - this.reloadT / Math.max(0.01, this.reloadDur), d = Math.sin(Math.PI * k); p.y -= d * 0.08; rx -= d * 0.5; rz += d * 0.35; }
    if (this.swapT > 0) { const d = this.swapT / Math.max(0.01, S.D.swap); p.y -= d * 0.3; rx -= d * 0.8; }
    // Punkt unter dem Fadenkreuz (Welt und Spieler), darauf wird der Lauf eingeschossen
    const cam = this.engine.camera, co = cam.position, cd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const wh = this.world.ray(co, cd, 80, false); let cdist = wh ? wh.distance : 80;
    const tst = (av) => { if (av && av.alive && av.visible) { const h = av.hitTest(co, cd, cdist); if (h && h.t < cdist) cdist = h.t; } };
    this.avatars.forEach((A) => tst(A.av)); this.bots.forEach((b) => tst(b.av));
    const conv = co.clone().addScaledVector(cd, clamp(cdist, 3, 80));
    this.me.updateGun(dt, co, this.yaw, this.pitch, a, { pos: p, rot: [rx, ry, rz], kick: kick, stiff: clamp(W.handling / 100, 0, 1), conv: conv }, false);
  }
  hud(dt, sp) {
    const S = this.cur, D = S.D;
    // Fadenkreuz: Abstand nach Streuung
    const cam = this.engine.camera, px = Math.tan(this.spread() * DEG) / Math.tan(cam.fov * DEG / 2) * (this.cv.clientHeight / 2), gap = clamp(px, 3, 120);
    const xh = this.$("#rv-xh"); xh.style.setProperty("--g", gap.toFixed(1) + "px"); xh.style.opacity = this.alive ? (1 - this.adsK * 0.9) : 0;
    // Laufpunkt: wohin der Lauf gerade wirklich zeigt (Trägheit, Wand, Rückstoß)
    const bd = this.$("#rv-bd"), G = this.me.gun;
    if (this.alive && G && G.visible) {
      const P = this.me.rig.aimPoint(120).project(cam), ok = P.z < 1 && Math.abs(P.x) < 1.05 && Math.abs(P.y) < 1.05;
      bd.style.opacity = ok ? 1 : 0; if (ok) bd.style.transform = "translate(" + ((P.x * 0.5 + 0.5) * this.cv.clientWidth).toFixed(1) + "px," + ((-P.y * 0.5 + 0.5) * this.cv.clientHeight).toFixed(1) + "px)";
      bd.classList.toggle("rv-blk", this.me.rig.block > 0.15);
    } else bd.style.opacity = 0;
    this.$("#rv-hpi").style.width = clamp(this.hp, 0, 100) + "%"; this.$("#rv-hpn").textContent = Math.ceil(this.hp);
    this.$("#rv-hpi").style.background = this.hp > 50 ? "#ECEAE4" : this.hp > 25 ? "#E8C547" : "#ED6A5E";
    this.$("#rv-wn").textContent = S.w.name; this.$("#rv-am").textContent = S.mag; this.$("#rv-res").textContent = "/ " + S.res;
    const rl = this.$("#rv-rl"); rl.style.visibility = this.reloadT > 0 ? "visible" : "hidden"; if (this.reloadT > 0) rl.firstChild.style.width = (100 * (1 - this.reloadT / this.reloadDur)) + "%";
    this.$("#rv-nc").textContent = S.w.oneHand ? "" : t("pNoClimb");
    this.hurt = Math.max(0, this.hurt - dt * 0.8); this.$("#rv-hurt").style.opacity = Math.max(this.hurt, this.alive ? clamp((40 - this.hp) / 60, 0, 0.6) : 0.6);
    if (!this.alive) { const P = this.match ? this.match.players.get(this.myId) : null, rs = P ? Math.max(0, P.respawn) : Math.max(0, 3 - this.deadT); this.$("#rv-msg").textContent = t("pKilledBy").replace("{n}", this.nameOf(this.killer)) + " · " + t("pRespawn").replace("{s}", Math.ceil(rs)); }
    // oben: Zeit und Punkte
    this.hudT = (this.hudT || 0) + dt;
    if (this.hudT > 0.25) {
      this.hudT = 0; const M = this.match ? this.match.snapshot() : this.ms;
      if (M) {
        const left = Math.max(0, M.tl - M.t), me = M.p.find((p) => p[0] === this.myId), rows = this.scoreRows(), lead = rows[0];
        this.$("#rv-top").innerHTML = (this.kind === "online" ? '<b>' + Math.floor(left / 60) + ":" + String(Math.floor(left % 60)).padStart(2, "0") + "</b>" : "<b>" + esc(this.kind === "test" ? t("pTest") : t("pTrain")) + "</b>") +
          "<span>" + t("pScore") + " " + (me ? me[3] : 0) + (this.kind === "online" ? " / " + M.lim : "") + "</span>" + (lead && lead[0] !== this.myId && this.kind === "online" ? '<em><i style="background:' + esc(lead[2]) + '"></i>' + esc(lead[1]) + " " + lead[3] + "</em>" : "");
      }
      if (this.boardHeld) this.renderBoard();
      this.$("#rv-spd").textContent = this.S.showSpeed ? t("pSpeed") + " " + sp.toFixed(1) + " m/s · " + this.mover.mode + (this.mover.low ? " · low" : "") : "";
    }
    this.keysT -= dt; if (this.keysT < 0 && !this.keysHidden) { this.keysHidden = true; this.$("#rv-keys").style.opacity = 0; }
  }
  dispose() {
    const cv = this.cv; this.disposed = true; if (this.bgW) { this.bgW.terminate(); this.bgW = null; }
    cv.removeEventListener("mousedown", this.h.down); window.removeEventListener("mouseup", this.h.up); window.removeEventListener("mousemove", this.h.move);
    cv.removeEventListener("wheel", this.h.wheel); cv.removeEventListener("contextmenu", this.h.ctx);
    window.removeEventListener("keyup", this.h.kup); document.removeEventListener("pointerlockchange", this.h.lock); window.removeEventListener("blur", this.h.blur);
    if (document.exitPointerLock && this.locked()) document.exitPointerLock();
    this.me.dispose(); this.engine.scene.remove(this.mflash); this.mflash.dispose(); this.keep.forEach((o) => { this.engine.scene.remove(o); o.material.dispose(); }); this.keep[0].geometry.dispose();
    this.bots.forEach((b) => b.dispose()); this.avatars.forEach((A) => A.av.dispose()); this.avatars.clear();
    this.fx.forEach((F) => { this.engine.scene.remove(F.o); F.o.geometry.dispose(); F.o.material.dispose(); });
    if (this.net && this.o.closeNet !== false) { this.net.close(); }
    this.app.lastRec = this.rec.data();
    this.root.remove(); this.engine.camera.rotation.set(0, 0, 0);
  }
}
