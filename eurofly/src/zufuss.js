// ===== zufuss.js · Aussteigen, herumlaufen, Hangar bedienen, am Laptop sitzen (seit v0.43) =====
// Hängt am laufenden Flug (flight.js, F.fuss). Taste E im Flugzeug lenkt immer; unten rechts steht die Taste „Aussteigen“, solange die Parkbremse an ist und das Flugzeug steht (v0.49.6, Klick oder Eingabetaste). E zu Fuß: einsteigen (unten vorne am Bug), Tor, Tür, Lichtschalter, Stuhl am Laptop.
// O im Flugzeug = Tor des nächsten eigenen Hangars auf/zu (bis 300 m). Das Flugzeug steht derweil mit Parkbremse und abgestellten Triebwerken weiter in der Physik.
import * as THREE from "three";
import { t, addTexts, L2, clamp, el } from "ef/core.js";
import { Player, HEIGHT } from "ef/figur.js";
import { MP } from "ef/multiplayer.js";
import { halleVon, welt, lokal, plaetze, strahl, drinnen, HallenLicht, BUERO } from "ef/hangar.js";

addTexts({
  zfOut: L2("Aussteigen", "Get out"), zfIn: L2("Einsteigen", "Get in"), zfSit: L2("An den Laptop setzen", "Sit down at the laptop"), zfUp: L2("Aufstehen", "Stand up"),
  zfTorA: L2("Hangartor öffnen", "Open hangar door"), zfTorZ: L2("Hangartor schließen", "Close hangar door"), zfTorB: L2("Das Flugzeug steht im Tor.", "The aircraft is standing in the doorway."), zfTorT: L2("Tor", "door"),
  zfTuerA: L2("Tür öffnen", "Open door"), zfTuerZ: L2("Tür schließen", "Close door"), zfLichtA: L2("Licht einschalten", "Switch light on"), zfLichtZ: L2("Licht ausschalten", "Switch light off"),
  zfZu: L2("Nicht dein Hangar", "Not your hangar"), zfKeinT: L2("Kein eigener Hangar in der Nähe.", "No hangar of yours nearby."), zfHalt: L2("Hält an …", "Stopping …"), zfAuf: L2("Hangartor öffnet sich", "Hangar door is opening"), zfZuG: L2("Hangartor schließt sich", "Hangar door is closing"), zfNicht: L2("Aussteigen geht gerade nicht.", "You can't get out right now."), zfEnter: L2("Enter", "Enter")
  /* Tasten zu Fuß stehen seit v0.47 im Pausenmenü (tasten.js) */
});

export class ZuFuss {
  constructor(fl, opts) {
    this.fl = fl; this.world = fl.world; this.eng = fl.eng; this.an = false; this.pl = null; this.act = null; this.sitz = null; this.look = opts && opts.look || null;
    this.cam = { yaw: 0, pitch: 0.3, dist: 5.2, ist: 5.2, snap: true, at: new THREE.Vector3() }; this.licht = new HallenLicht(this.eng); this.gest = 0; this.lockAt = 0; this.lockLost = 0; this.warLock = false;
    this.world.objs.hl.forEach((o) => { const e = o.e; if (!fl.karriere) e._offen = true; if (!fl.karriere && e._torZ == null) { e._torZ = 0; e._tor = 0; } });
    this.pr = el("div", "ef-fprompt"); this.pr.hidden = true; fl.root.appendChild(this.pr);
    this.bl = el("button", "ef-raus", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3H6v18h7M10 12h10M16.5 8.5 20 12l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span><kbd>' + t("zfEnter") + "</kbd>"); this.bl.type = "button"; this.bl.hidden = true; this.blT = 0; this.willT = 0; fl.root.appendChild(this.bl); this.bl.addEventListener("click", () => { this.bl.blur(); this.rausWollen(); });
    const c = this.cv = this.eng.renderer.domElement;
    this.onGest = () => { this.gest = performance.now(); }; this.onLock = () => { const on = document.pointerLockElement === c; if (this.warLock && !on) { if (this.selbst) this.selbst = false; else { this.lockLost = performance.now(); if ((this.an || (fl.inn && fl.inn.steht)) && !fl.menuAuf && !this.offen()) fl.pause(true); } } this.warLock = on; };
    window.addEventListener("pointerdown", this.onGest, true); window.addEventListener("keydown", this.onGest, true); document.addEventListener("pointerlockchange", this.onLock);
  }
  dispose() {
    window.removeEventListener("pointerdown", this.onGest, true); window.removeEventListener("keydown", this.onGest, true); document.removeEventListener("pointerlockchange", this.onLock); if (document.pointerLockElement === this.cv) document.exitPointerLock();
    if (this.lap) { this.lap.dispose(); this.lap = null; } if (this.pl) this.pl.dispose(); this.licht.dispose();
    this.world.objs.hl.slice().forEach((o) => { const e = o.e; e._offen = false; e._torZ = 0; e._tuerZ = 0; e._tor = 0; e._tuer = 0; e._licht = false; const n = e._name; e._name = ""; if (e._gr && "sh_" + e._gr !== e.k) this.world.objs.halleGroesse(o, e.k.slice(3)); else if (n) this.world.objs.neu(o); e._gr = null; });
  }
  offen() { return !!this.lap; }
  // ---------- Ein- und Aussteigen ----------
  /* Einstieg: neben dem Bug auf dem Boden, links vom Flugzeug */
  bug(seite) { const F = this.fl, b = F.M.body, cg = F.M.cg, v = new THREE.Vector3(seite ? b.W / 2 + 1.6 : 0, 0, b.z1 - cg[2] - Math.min(4.5, (b.z1 - b.z0) * 0.12)).applyQuaternion(F.q).add(F.p); return v; }
  darfRaus() { const F = this.fl; return this.kannRaus() && F.v.length() < 0.5 && F.thr <= 0.001 && F.n < 0.12; }
  /* grundsätzlich möglich: am Boden, heil (im freien Flug auch nach einem Rempler) */
  kannRaus() { const F = this.fl; return !this.an && !F.leer && !F.crashed && !F.air && !(F.Z && F.Z.unfall && F.karriere); }
  /* Taste „Aussteigen“ (v0.49.6): steht da, solange die Parkbremse an ist und das Flugzeug steht. Sobald es rollt oder die Bremse gelöst ist, verschwindet sie */
  blDa() { const F = this.fl; return this.kannRaus() && F.handbrake && F.v.length() < 0.5; }
  blTxt(k) { const s = this.bl.querySelector("span"); if (this.blK !== k) { this.blK = k; s.textContent = t(k); } this.bl.classList.toggle("ef-rauswart", k !== "zfOut"); }
  /* Taste gedrückt: rollt das Flugzeug noch, bremst es zuerst; ausgestiegen wird, sobald es steht */
  rausWollen() { const F = this.fl; if (!this.kannRaus()) { F.toast(t("zfNicht")); return; } if (MP.mf.co) { if (this.blDa()) MP.mf.aussteigen(); return; } MP.mf.zurueck(); F.thr = 0; F.handbrake = true; F.hebel(); if (this.darfRaus()) { this.blWeg(); this.raus(); return; } this.willT = 15; this.blTxt("zfHalt"); }
  blWeg() { this.blT = 0; this.willT = 0; this.bl.hidden = true; this.bl.classList.remove("ef-rauszu"); }
  blTick(dt) {
    const F = this.fl, b = this.bl; if (F.paused || F.rp || !this.kannRaus()) { if (!b.hidden) this.blWeg(); return; }
    if (this.willT > 0) { if (F.thr > 0.001 || !F.handbrake) { this.blWeg(); return; } if (this.darfRaus()) { this.blWeg(); this.raus(); } else if ((this.willT -= dt) <= 0) this.blWeg(); return; }
    if (this.blDa()) { this.blT = 1; this.blTxt("zfOut"); if (b.hidden || b.classList.contains("ef-rauszu")) { b.classList.remove("ef-rauszu"); b.hidden = false; b.style.animation = "none"; void b.offsetWidth; b.style.animation = ""; } }
    else if (!b.hidden) { if (this.blT > 0.22) this.blT = 0.22; b.classList.add("ef-rauszu"); if ((this.blT -= dt) <= 0) this.blWeg(); }
  }
  /* Eigener Hangar mit geschlossenem Tor, in dem oder vor dem das Flugzeug steht → Hinweis „O“ (v0.47) */
  torHinweis() {
    const F = this.fl; if (F.paused || F.rp || F.leer || F.crashed || F.air || F.v.length() > 8) return ""; const f = this.tv || (this.tv = new THREE.Vector3()); f.set(0, 0, F.M.body.z1 - F.M.cg[2]).applyQuaternion(F.q).add(F.p);
    return this.world.objs.hl.some((o) => { const e = o.e; if (!e._offen || e._torZ || Math.hypot(e.x - F.p.x, e.z - F.p.z) > 160) return false; if (drinnen(e, F.p.x, F.p.z)) return true; const h = halleVon(e), q = lokal(e, f.x, f.z); return Math.abs(q.x) < h.W / 2 && q.z > 0 && q.z < 45; }) ? t("zfTorA") : "";
  }
  raus() {
    const F = this.fl; if (this.an) return; if (F.inn) F.inn.zurueck(); MP.mf.zurueck(); this.blWeg(); F.handbrake = true; F.motorAus = true; F.thr = 0; F.hebel(); const q = this.bug(true), f = new THREE.Vector3(0, 0, 1).applyQuaternion(F.q);
    this.hin(q.x, q.z, Math.atan2(f.x, f.z) + Math.PI / 2); this.cam.yaw = Math.atan2(f.x, f.z) + 2.6;
  }
  /* zu Fuß an die Stelle x, z stellen (Blick face) */
  hin(x, z, face) { const F = this.fl; if (!this.pl) this.pl = new Player(this.world, this.look); this.pl.m.group.visible = true; this.pl.place(x, z, face); this.an = true; this.sitz = null; this.cam.yaw = face + Math.PI; this.cam.snap = true; F.root.classList.add("ef-fuss"); if (F.mm && F.mm.auf) F.mm.toggle(false); this.anzeigen(""); if (F.karriere) F.karriere.gewechselt(); }
  rein() {
    const F = this.fl; if (!this.an || F.leer) return; this.an = false; this.sitz = null; if (this.pl) { this.pl.dispose(); this.pl = null; } F.motorAus = false; F.root.classList.remove("ef-fuss"); this.anzeigen(""); if (document.pointerLockElement === this.cv) { this.selbst = true; document.exitPointerLock(); } F.look.yaw = 0; F.look.pitch = 0; if (F.karriere) F.karriere.gewechselt();
  }
  /* Flugzeug steht quer im Tor? */
  imTor(o) { const F = this.fl; if (F.leer) return false; const h = halleVon(o.e); return F.hull.concat([new THREE.Vector3(0, 0, F.M.body.z0 - F.M.cg[2]), new THREE.Vector3(0, 0, F.M.body.z1 - F.M.cg[2])]).map((v) => lokal(o.e, ...((w) => [w.x, w.z])(v.clone().applyQuaternion(F.q).add(F.p)))).reduce((R, q) => (Math.abs(q.x) < h.W / 2 + 2 ? [Math.min(R[0], q.z), Math.max(R[1], q.z)] : R), [1e9, -1e9]).every((v, i) => (i ? v > -1.6 : v < 0.8)); }
  tor(o) { const e = o.e; if (!e._offen) { this.fl.toast(t("zfZu")); return; } if (e._torZ && this.imTor(o)) { this.fl.toast(t("zfTorB")); return; } { const A = e._torZ ? MP.imTor(o, this) : null; if (A) { this.fl.toast(t("mpTorB").replace("{n}", A.name)); return; } } e._torZ = e._torZ ? 0 : 1; }
  /* O im Flugzeug: Fernbedienung */
  fern() { const p = this.an ? this.pl.p : this.fl.p; let b = null, bd = 300; this.world.objs.hl.forEach((o) => { const d = Math.hypot(o.e.x - p.x, o.e.z - p.z); if (o.e._offen && d < bd) { bd = d; b = o; } }); if (b) { const vor = b.e._torZ; this.tor(b); if (b.e._torZ !== vor) this.fl.toast(t(b.e._torZ ? "zfAuf" : "zfZuG")); } else this.fl.toast(t("zfKeinT")); }
  // ---------- Was ist in Reichweite? ----------
  suche() {
    const p = this.pl.p, F = this.fl; let best = null, bd = 1e9; const nimm = (d, lim, a) => { if (d < lim && d < bd) { bd = d; best = a; } };
    if (!F.leer && !F.crashed) { const a = this.bug(true), b = this.bug(false); nimm(Math.min(Math.hypot(a.x - p.x, a.z - p.z), Math.hypot(b.x - p.x, b.z - p.z)) - 0.8, 3.4, { t: "rein", txt: t("zfIn") + (F.d.name ? " · " + F.d.name : "") }); }
    if (MP.voll && F.karriere && !MP.mf.an) MP.leute.forEach((A) => {   /* v0.53: beim anderen als Co-Pilot einsteigen */
      if (!A.P || !A.typ || A.mitf || A.crashed || A.air || A.v.lengthSq() > 0.25 || Math.hypot(A.p.x - p.x, A.p.z - p.z) > 60) return; const N = { fl: { M: A.M, q: A.q, p: A.p } }, a = this.bug.call(N, true), b = this.bug.call(N, false); nimm(Math.min(Math.hypot(a.x - p.x, a.z - p.z), Math.hypot(b.x - p.x, b.z - p.z)) - 0.8, 3.4, { t: "mit", A: A, txt: t("mfEin").replace("{n}", A.T.name) });
    });
    this.world.objs.hl.forEach((o) => {
      const e = o.e, h = halleVon(e); if (Math.hypot(e.x - p.x, e.z - p.z) > h.W / 2 + BUERO.b + 12) return; const P = plaetze(h), q = lokal(e, p.x, p.z), d = (a) => Math.hypot(a.x - q.x, a.z - q.z);
      const zu = !e._offen; nimm(d(P.tuer), 1.5, { t: zu ? "zu" : "tuer", o: o, txt: zu ? t("zfZu") : t(e._tuerZ ? "zfTuerZ" : "zfTuerA") }); nimm(Math.min(d(P.tor), Math.hypot(q.x - h.W / 2, q.z - 0.6), Math.hypot(q.x + h.W / 2, q.z - 0.6)), 1.9, { t: zu ? "zu" : "tor", o: o, txt: zu ? t("zfZu") : t(e._torZ ? "zfTorZ" : "zfTorA") });
      if (zu) return; nimm(d(P.licht), 1.1, { t: "licht", o: o, txt: t(e._licht ? "zfLichtZ" : "zfLichtA") }); nimm(Math.min(d(P.stuhl), d({ x: P.tisch.x, z: P.tisch.z + 0.7 })), 1.25, { t: "sitz", o: o, txt: t("zfSit") });
    });
    return best;
  }
  benutzen() {
    if (this.sitz) { this.auf(); return; } const A = this.act; if (!A) return;
    if (A.t === "rein") this.rein(); else if (A.t === "mit") MP.mf.fragen(A.A); else if (A.t === "tuer") A.o.e._tuerZ = A.o.e._tuerZ ? 0 : 1; else if (A.t === "tor") this.tor(A.o); else if (A.t === "licht") { A.o.e._licht = !A.o.e._licht; klick(); } else if (A.t === "sitz") this.setzen(A.o); else this.fl.toast(t("zfZu"));
  }
  /* an den Schreibtisch setzen und den Laptop aufklappen */
  setzen(o) { const e = o.e, P = plaetze(halleVon(e)), s = welt(e, P.stuhl.x, P.stuhl.z - 0.14), f = welt(e, P.stuhl.x, P.stuhl.z - 1); if (!this.pl) this.hin(s.x, s.z, 0); this.pl.sitDown(s.x, s.z, e.y + 0.012, Math.atan2(f.x - s.x, f.z - s.z), 0.49, "lap"); this.sitz = { o: o }; this.act = null; this.lapT = 0.55; }
  auf() { if (!this.sitz) return; const o = this.sitz.o, P = plaetze(halleVon(o.e)), w = welt(o.e, P.stuhl.x - 0.2, P.stuhl.z + 0.75); if (this.lap) { this.lap.dispose(); this.lap = null; } this.sitz = null; this.lapT = 0; this.pl.standUp(w.x, w.z, o.e.y + 0.012); this.fl.root.classList.remove("ef-laptop"); this.cam.yaw = this.pl.face + Math.PI; this.cam.snap = true; }
  laptopAuf() { const F = this.fl; if (this.lap || !this.sitz) return; this.lap = F.karriere ? F.karriere.laptop(() => this.auf()) : new TestLaptop(F, () => this.auf(), this.sitz.o); if (this.lap) F.root.classList.add("ef-laptop"); }
  key(e) {
    const F = this.fl, c = e.code;
    if (this.lap) { if (c === "Escape" || (c === "KeyE" && !e.repeat)) { if (this.lap.zurueck && this.lap.zurueck()) return true; this.auf(); return true; } return true; }
    if (c === "Escape") { if (performance.now() - this.lockLost < 300) return true; F.pause(!F.menuAuf); return true; }
    if (F.menuAuf) return false; if (c === "KeyE" && !e.repeat) { this.benutzen(); return true; } if (c === "KeyO" && !e.repeat) { this.fern(); return true; } if (c === "KeyR" && F.crashed && !F.karriere) { F.neuStart(); return true; }
    if (c === "KeyK" && !e.ctrlKey && !e.metaKey && !this.sitz) { if (!e.repeat) F.mm.toggle(); return true; }   /* v0.56: Karte zu Fuß */
    if (c === "KeyI" && !e.repeat && F.karriere) { F.karriere.tablet(); return true; } if (c === "KeyM") return false; return /^(Space|Arrow\w+|Key[WASDQRFVXBGZTCNHJP]|Shift\w+|Home)$/.test(c);
  }
  anzeigen(txt, tst) { if (this.txt === txt && this.tst === tst) return; this.txt = txt; this.tst = tst; this.pr.hidden = !txt; this.pr.innerHTML = txt ? "<kbd>" + (tst || "E") + "</kbd> " + txt.replace(/[<&]/g, "") : ""; }
  // ---------- jedes Bild ----------
  update(dt) {
    const F = this.fl, dtw = F.paused ? 0 : Math.min(dt, 0.1); let bew = this.world.objs.bewegt;
    if (this.an) {
      const I = F.inp, c = this.cam, p = this.pl, busy = F.menuAuf || !!this.lap || F.blockiert; const cv = this.cv, on = document.pointerLockElement === cv, now = performance.now(), want = !busy && !this.sitz && !F.mm.auf;   /* v0.56: Karte offen → Maus frei, laufen geht weiter */
      if (!want && on) { this.selbst = true; document.exitPointerLock(); } else if (want && !on && now - this.gest < 4000 && now - this.lockAt > 600 && document.hasFocus()) { this.lockAt = now; try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { } }
      let f = 0, s = 0, run = I.k("ShiftLeft", "ShiftRight"), jump = false; const pad = I.poll();
      if (!busy) {
        f = (I.k("KeyW", "ArrowUp") ? 1 : 0) - (I.k("KeyS", "ArrowDown") ? 1 : 0); s = (I.k("KeyD", "ArrowRight") ? 1 : 0) - (I.k("KeyA", "ArrowLeft") ? 1 : 0); jump = I.k("Space"); if (this.sitz) f = s = jump = 0;
        if (pad) { const dz = (v) => (Math.abs(v || 0) < 0.15 ? 0 : v); if (dz(pad.axes[0]) || dz(pad.axes[1])) { s = dz(pad.axes[0]); f = -dz(pad.axes[1]); run = run || Math.hypot(s, f) > 0.92; } c.yaw -= dz(pad.axes[2]) * dt * 2.6; c.pitch = clamp(c.pitch + dz(pad.axes[3]) * dt * 1.6, -0.35, 1.3); if (pad.buttons[0] && pad.buttons[0].pressed) jump = true; const x = !!(pad.buttons[2] && pad.buttons[2].pressed); if (x && !this.padX) this.benutzen(); this.padX = x; if (!this.an) return; }
      }
      if (!F.leer) p.kreise = F.P.legs.map((L) => { const w = this.tw || (this.tw = new THREE.Vector3()); w.set(L.A[0], L.A[1] - L.Lr, L.A[2]).applyQuaternion(F.q).add(F.p); return [w.x, w.z, w.y - L.R, Math.max(0.5, L.R)]; }); else p.kreise = null;
      const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw); if (dtw > 0) p.update(dtw, { x: -sy * f + cy * s, z: -cy * f - sy * s, run: run, jump: jump }); if (p.speed > 0.05 || p.sit) bew = true;
      if (this.lapT > 0 && (this.lapT -= dtw) <= 0) this.laptopAuf();
      this.act = busy || this.sitz ? null : this.suche(); this.anzeigen(this.act ? this.act.txt : ""); 
    } else { this.anzeigen(this.torHinweis(), "O"); this.blTick(dt); }
    if (!F.leer && (F.v.lengthSq() > 1e-4 || F.w.lengthSq() > 1e-5 || F.doorT !== this.dT)) { bew = true; this.dT = F.doorT; } this.licht.update(this.world.objs.hl, dt, bew || this.erst !== 3 && (this.erst = (this.erst || 0) + 1));
  }
  maus(e) { const c = this.cam; if (document.pointerLockElement === this.cv) { c.yaw -= e.movementX * 0.0026; c.pitch = clamp(c.pitch + e.movementY * 0.002, -0.35, 1.3); return true; } return false; }
  drehen(dx, dy) { const c = this.cam; c.yaw -= dx * 0.0055; c.pitch = clamp(c.pitch + dy * 0.004, -0.35, 1.3); }
  rad(d) { const c = this.cam; c.dist = clamp(c.dist * Math.exp(d * 0.0012), 1.6, 14); }
  kamera(dt) {
    const c = this.cam, cam = this.eng.camera, p = this.pl.p; let ziel, pos;
    if (this.sitz) { const e = this.sitz.o.e, P = plaetze(halleVon(e)), l = welt(e, P.tisch.x + 0.12, P.tisch.z), k = welt(e, P.stuhl.x - 0.55, P.stuhl.z + 0.55); ziel = new THREE.Vector3(l.x, e.y + 0.9, l.z); pos = new THREE.Vector3(k.x, e.y + 1.62, k.z); }
    else {
      ziel = new THREE.Vector3(p.x, p.y + HEIGHT * 0.86, p.z); const cp = Math.cos(c.pitch), d = new THREE.Vector3(Math.sin(c.yaw) * cp, Math.sin(c.pitch), Math.cos(c.yaw) * cp), soll = ziel.clone().addScaledVector(d, c.dist); let u = 1; this.world.objs.hl.forEach((o) => { u = Math.min(u, strahl(o.e, ziel, soll)); });
      const w = Math.max(0.35, c.dist * u - (u < 1 ? 0.25 : 0)); c.ist = c.snap || w < c.ist ? w : c.ist + (w - c.ist) * Math.min(1, dt * 6); pos = ziel.clone().addScaledVector(d, c.ist); const g = this.world.ground(pos.x, pos.z, this.tg || (this.tg = {}), pos.y + 1).h + 0.25; if (pos.y < g) pos.y = g;
    }
    if (c.snap) { cam.position.copy(pos); c.at.copy(ziel); c.snap = false; } else { const k = 1 - Math.exp(-dt * (this.sitz ? 7 : 26)); cam.position.lerp(pos, k); c.at.lerp(ziel, k); }
    if (this.pl) this.pl.m.group.visible = this.sitz || cam.position.distanceTo(ziel) > 0.7; cam.lookAt(c.at); if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix(); }
    const n = this.world.objs.hl.some((o) => drinnen(o.e, cam.position.x, cam.position.z, -4)) ? 0.12 : 0.3; if (Math.abs(cam.near - n) > 1e-3) { cam.near = n; cam.updateProjectionMatrix(); }
    this.eng.focus(p); if (this.eng.style) this.eng.style.ctx.fokus = cam.position.distanceTo(p);
  }
}
import { audioCtx, masterOut } from "ef/jetsound.js";
import { TestLaptop } from "ef/laptop.js";
function klick() { const c = audioCtx(); if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = "square"; o.frequency.value = 1400; g.gain.setValueAtTime(0.09, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0005, c.currentTime + 0.035); o.connect(g); g.connect(masterOut(c)); o.start(); o.stop(c.currentTime + 0.05); }
