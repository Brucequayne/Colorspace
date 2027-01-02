// ===== mitflug.js · Zu zweit in einem Flugzeug: Halter und Co-Pilot (seit v0.53) =====
// Gehört zu multiplayer.js (MP.mf). Das Flugzeug gehört immer dem Halter: Miete, Kerosin, Verschleiß und Auftrag laufen bei ihm. Der Co-Pilot baut bei sich
// denselben Flug auf (KarriereFlug.mit, kf.f ist dann null), damit er alles sieht: Cockpit, Anzeigen, Kameras, Sound.
// Wer steuert, rechnet: Nur bei ihm läuft die Physik. Der andere folgt (folgt(fl) = true → flight.js ruft folgen() statt der Physik auf).
// ep = Nummer der Steuer-Übergabe. Sie steigt bei jedem Wechsel; wer Zustände mit höherer Nummer empfängt, folgt ab da. So kann es nie zwei Steuernde geben.
// Nachrichten { t: "mf", k }: ein (darf ich mit?), ja / nein, da (bin eingestiegen), aus (steige aus), raus (Flug des Halters endet), geb (Steuer übergeben), nimm (Halter holt es zurück),
//   geh (steht auf und läuft, o = 0 sitzt am Steuer, 1 läuft, 2 Fluggastsitz, w = Wagen), sv (Gast von Hand bedient), will (Co-Pilot bittet um das Steuer), bef (Klappen, Fahrwerk … vom Mitfliegenden), zus (1×/s und bei Änderung: Verschleiß, Auftrag, Ladung), td (Landung), cr (Absturz), ur (Opfer), lohn (Auftrag erledigt).
// Das Feld w ist in allen Nachrichten für den Absender reserviert (Weiterleitung in multiplayer.js), die Drehrate heißt deshalb dr.
// "mz" = Zustand des gemeinsamen Flugzeugs, 30×/s über den schnellen Kanal, immer vom Steuernden.
import * as THREE from "three";
import { t, addTexts, L2, clamp, el, esc, fmt, PR, DEG } from "ef/core.js";
import { atmo } from "ef/flugzeug.js";
import * as K from "ef/karriere.js";

addTexts({
  mfEin: L2("Mitfliegen als Co-Pilot · {n}", "Fly along as co-pilot · {n}"), mfVoll: L2("Hier sitzt schon jemand als Co-Pilot.", "Someone is already the co-pilot here."), mfNicht: L2("Einsteigen geht nur, wenn das Flugzeug steht.", "You can only get in while the aircraft is standing still."), mfWarte: L2("Einsteigen …", "Getting in …"), mfNoA: L2("Keine Antwort. Versuch es nochmal.", "No answer. Try again."),
  mfDa: L2("{n} sitzt als Co-Pilot neben dir", "{n} is now your co-pilot"), mfWeg: L2("{n} ist ausgestiegen", "{n} got out"), mfRaus: L2("{n} hat den Flug beendet", "{n} has ended the flight"), mfWillk: L2("Du bist Co-Pilot. Klappen, Luftbremsen, Fahrwerk, Autopilot und Anschnallzeichen kannst du immer bedienen.", "You are the co-pilot. You can always use flaps, airbrakes, gear, autopilot and the seat belt sign."),
  mfDu: L2("Du steuerst", "You are flying"), mfEr: L2("{n} steuert", "{n} is flying"), mfGeb: L2("Steuer übergeben", "Hand over control"), mfNimm: L2("Steuer zurückholen", "Take control back"), mfWill: L2("Um das Steuer bitten", "Ask for control"), mfPend: L2("Übergabe …", "Handing over …"),
  mfJetztDu: L2("Du hast das Steuer", "You have control"), mfJetztEr: L2("{n} hat das Steuer", "{n} has control"), mfBitte: L2("{n} möchte steuern. Tab = Steuer übergeben", "{n} would like to fly. Tab = hand over control"), mfGefragt: L2("{n} wurde gefragt", "{n} has been asked"), mfNurP: L2("{n} steuert gerade. Tab = um das Steuer bitten", "{n} is flying. Tab = ask for control"), mfNurH: L2("{n} steuert gerade. Tab = Steuer zurückholen", "{n} is flying. Tab = take control back"),
  mfSitz: L2("Das Steuer geht nur an jemanden, der im Flugzeug sitzt.", "Control can only go to someone sitting in the aircraft."), mfKaputt: L2("Nach einem Unfall kann das Steuer nicht mehr wechseln.", "Control can't change after an accident."), mfAp: L2("{n} ist weg. Du hast das Steuer, der Autopilot hält das Flugzeug.", "{n} is gone. You have control, the autopilot holds the aircraft."), mfAb: L2("{n} ist weg. Du hast das Steuer.", "{n} is gone. You have control."), mfStockt: L2("Verbindung zu {n} stockt …", "Connection to {n} is stalling …"),
  mfLohn: L2("Gemeinsam geschafft: {e}", "Done together: {e}"), mfHeim: L2("Zurück in den Hangar", "Back to the hangar"), mfTab: L2("Bei {n} mitfliegen", "Fly along with {n}"), mfTabX: L2("Als Co-Pilot sitzt du mit im selben Flugzeug. Ist ein Auftrag dabei, bekommt jeder die volle Belohnung.", "As co-pilot you sit in the same aircraft. If there is a contract, each of you gets the full reward."), mfTabB: L2("Einsteigen", "Get in"), mfTabN: L2("Geht, sobald das Flugzeug von {n} steht.", "Available once {n}'s aircraft is standing still."), mfTabO: L2("{n} hat gerade kein Flugzeug hier.", "{n} has no aircraft here right now."),
  mfBfl: L2("{n}: Klappen {v}", "{n}: flaps {v}"), mfBge: L2("{n}: Fahrwerk", "{n}: landing gear"), mfBsb: L2("{n}: Luftbremsen {v}", "{n}: airbrakes {v}"), mfBap: L2("{n}: Autopilot", "{n}: autopilot"), mfNurS: L2("Das bedient, wer steuert.", "Only the person flying can use this."), mfTeil: L2("Die Kosten für Todesfälle wurden mit {n} geteilt.", "The cost of the deaths was shared with {n}.")
});

const HZ = 30, WART = 0.11, TOT = 2.6;   /* Zustände je Sekunde; Verzögerung beim Mitfliegenden (s); so lange still, dann übernimmt der Halter (s) */
const rn = (v, k) => Math.round(v * k) / k, V = () => new THREE.Vector3();

export class Mitflug {
  constructor(MP) { this.MP = MP; this.leeren(); }
  leeren() { this.rolle = null; this.von = null; this.mit = null; this.steuer = false; this.ep = 0; this.buf = []; this.vs = this.vz = null; this.da = false; this.pend = 0; this.zT = 0; this.sT = 0; this.zS = ""; this.off = null; this.wrack = false; this.urteil = null; this.hinT = 0; this.warte = 0; this.gast = null; if (this.ui) { this.ui.remove(); this.ui = null; } this.uS = ""; this.evN = null; }
  get an() { return !!this.rolle; }
  get co() { return this.rolle === "co"; }
  get halter() { return this.rolle === "halter"; }
  /* folgt dieses Flugzeug den Zuständen des anderen? */
  folgt() { return this.an && !this.steuer && !this.wrack && (this.co || this.da); }
  get fl() { return this.MP.kf ? this.MP.kf.fl : null; }
  name() { const A = this.MP.leute.get(this.von); return A ? A.name : this.nam || "?"; }
  sende(o, schnell) { const N = this.MP.net; if (N && this.von) N.send(Object.assign({ t: "mf" }, o), !!schnell, this.MP.host ? this.von : undefined); }
  sag(k, ms) { const f = this.fl; if (f) f.app.toast(fmt(t(k), { n: this.name() }), ms || 4000); }

  // ---------- Einsteigen (Co-Pilot) ----------
  /* Kann man beim Spieler A einsteigen? null = ja, sonst Textschlüssel */
  warumNicht(A) { return !A.P || !A.typ || A.mitf ? "mfTabO" : A.crashed || A.air || A.v.lengthSq() > 0.25 ? "mfTabN" : null; }
  fragen(A) { const MP = this.MP, kf = MP.kf; if (this.an || !kf || this.warte) return; if (this.warumNicht(A)) { kf.fl.app.toast(t("mfNicht"), 4000); return; } this.von = A.id; this.nam = A.name; this.warte = performance.now(); this.sag("mfWarte", 2500); this.sende({ k: "ein" }); clearTimeout(this.wT); this.wT = setTimeout(() => { if (this.warte && !this.an) { this.warte = 0; this.sag("mfNoA"); this.von = null; } }, 5000); }
  einsteigen(m) {
    const MP = this.MP, kf = MP.kf; if (!this.warte || !kf || this.an) return; this.warte = 0; clearTimeout(this.wT); kf.merken(); const z = MP.zustand(kf.fl); this.park = z.y ? { y: z.y, p: z.p, q: z.q, v: [0, 0, 0], f: 0, s: [0, 0, 0, 1, 0, 0, 0, 0, 0], c: z.c, l: z.l } : null;
    this.rolle = "co"; this.steuer = false; this.ep = m.ep; this.buf = [m.st]; this.vs = this.vz = this.versatz(); this.mit = { typ: m.typ, art: m.art, z: m.z, auf: m.auf, st: m.st, pax: m.pax, cargo: m.cargo }; kf.weg = true; K.sichern(); kf.neuStart({ mit: true });
  }
  /* Flug des Co-Piloten ist aufgebaut: Lage übernehmen und Bescheid sagen */
  bereit(kf) { const fl = kf.fl, s = this.mit.st; fl.d.pax = this.mit.pax; fl.d.cargo = this.mit.cargo; if (fl.Z) { fl.Z.insassen(); fl.Z.ruhig = false; fl.Z.schutzT = 0; } fl.p.fromArray(s.p); fl.q.fromArray(s.q); fl.camQ.copy(fl.q); this.setzen(fl, s, s, 0, 0); this.lastZ = performance.now(); this.da = true; this.sende({ k: "da" }); fl.app.toast(t("mfWillk"), 8000); }
  /* aussteigen: neben dem Bug weiter zu Fuß, das eigene Flugzeug steht noch, wo es stand */
  aussteigen(ohneWort) { const kf = this.MP.kf, fl = kf && kf.fl; if (!this.co || !fl) return; const b = fl.fuss.bug(true), f = new THREE.Vector3(0, 0, 1).applyQuaternion(fl.q), luft = fl.air || fl.crashed, wo = [b.x, b.z, Math.atan2(f.x, f.z) + Math.PI / 2]; if (!ohneWort) this.sende({ k: "aus", st: this.steuer ? this.paket(fl) : null }); this.schluss(); kf.weg = true; kf.neuStart(luft ? { halle: true } : { wo: wo }); }
  schluss() { clearTimeout(this.wT); this.leeren(); }

  // ---------- Steuer wechseln ----------
  /* der eine Knopf (Tab): übergeben, zurückholen oder bitten */
  taste() {
    const fl = this.fl; if (!this.an || !this.da || !fl || this.pend) return; if (fl.crashed || this.wrack) { this.sag("mfKaputt"); return; }
    if (this.steuer) { const A = this.MP.leute.get(this.von); if ((this.co && A && A.fuss) || (this.halter && fl.fuss.an) || (this.gast && this.gast.o)) { this.sag("mfSitz"); return; } this.pend = performance.now(); this.sende({ k: "geb", ep: this.ep + 1, st: this.paket(fl) }); }
    else if (this.halter) this.zurueck(); else if (performance.now() - this.hinT > 1500) { this.hinT = performance.now(); this.sende({ k: "will" }); this.sag("mfGefragt"); }
    this.zeigen();
  }
  /* Halter holt sich das Steuer sofort (auch vor dem Aussteigen, Tanken, Warten oder wenn der andere nicht mehr antwortet) */
  zurueck(still) { const fl = this.fl; if (!this.halter || this.steuer || !fl) return; const s = this.buf[this.buf.length - 1]; this.uebernehmen(this.ep + 1, s, still); this.sende({ k: "nimm", ep: this.ep }); }
  /* ab jetzt rechnet dieser Rechner: von der gezeigten Lage aus weiter, damit nichts springt */
  uebernehmen(ep, s, still) {
    const fl = this.fl; this.ep = ep; this.steuer = true; this.pend = 0; this.buf.length = 0; this.off = null; this.zT = 1; if (!fl) return;
    if (s) { fl.w.fromArray(s.dr); this.schalter(fl, s); fl.fuel = s.fu; } fl.hold = null; fl.spur = null; fl.td = null; fl.pIn = fl.rIn = fl.yIn = 0; fl.idleHold = false; fl.revOk = false; fl.sinkMax = 0; if (fl.Z) { fl.Z.ruhig = false; fl.Z.schutzT = Math.max(fl.Z.schutzT || 0, 0.4); fl.Z.vPrev = null; this.evN = fl.Z.ev.length; } this.MP.kf.v0 = null; fl.hebel(); fl.apPanel(true);
    if (!still) { this.sag("mfJetztDu"); this.MP.gong(); } this.zeigen();
  }
  folgenAb(ep) { const fl = this.fl; this.ep = ep; const war = this.steuer; this.steuer = false; this.pend = 0; this.buf.length = 0; this.vs = this.vz = this.versatz(); this.lastZ = performance.now(); if (war && fl) { this.off = { p: fl.p.clone(), q: fl.q.clone(), k: 1, neu: true }; fl.td = null; this.sag("mfJetztEr"); } this.zeigen(); }
  /* Unterschied der beiden Uhren: kennt die Anzeige des anderen Spielers schon (gleiche Uhr wie bei „z“) */
  versatz() { const A = this.MP.leute.get(this.von); return A && A.versatz != null ? A.versatz : null; }
  /* Schalter und Hebel aus einem Zustand */
  schalter(fl, s) { fl.n = s.n; fl.thr = s.th; fl.flapI = s.fi; fl.flaps = s.fs; fl.sbL = s.bl; fl.sbA = !!(s.f & 32); fl.sb = s.bs; fl.gearL = s.gl; fl.gear = s.g; fl.revDep = s.rv; fl.handbrake = !!(s.f & 1); fl.doorZ = !!(s.f & 2); fl.motorAus = !!(s.f & 4) && !this.steuer; fl.doorT = s.dt; if (s.l) s.l.forEach((v, i) => { fl.lk.s[i] = v; }); const A = fl.ap, a = s.ap; A.sm = a[4] & 7; A.m = a[0] & 7; A.spd = a[1]; A.hdg = a[2]; A.alt = a[3]; }

  // ---------- Zustand packen und zeigen ----------
  paket(fl) {
    const A = fl.ap, L = fl.legs, i = fl.P.legs.findIndex((q) => q.nose); return { t: "mz", ep: this.ep, T: rn(this.MP.sz, 1e4), p: [rn(fl.p.x, 1e3), rn(fl.p.y, 1e3), rn(fl.p.z, 1e3)], q: fl.q.toArray().map((v) => rn(v, 1e6)), v: fl.v.toArray().map((v) => rn(v, 1e3)), dr: fl.w.toArray().map((v) => rn(v, 1e4)), n: rn(fl.n, 1e4), th: rn(fl.thr, 1e3), fi: fl.flapI, fs: rn(fl.flaps, 1e3), bl: fl.sbL, bs: rn(fl.sb, 1e3), gl: fl.gearL, g: rn(fl.gear, 1e3), rv: rn(fl.revDep, 100), dt: rn(fl.doorT || 0, 100), fu: rn(fl.fuel, 100), lp: rn(fl.lps, 1e4), at: rn(Math.min(fl.airT, 1e4), 100), na: rn(fl.nA || 0, 100), al: rn(fl.alpha || 0, 100),
      ru: [rn(fl.ruderR || 0, 100), rn(fl.ruderP || 0, 100), rn(fl.ruderY || 0, 100)], c: L.map((q) => rn(q.c, 1e3)), o: L.reduce((a, q, k) => a | (q.on ? 1 << k : 0), 0), sr: rn(i >= 0 ? L[i].steer || 0 : 0, 1e3), l: fl.lk.s.length ? fl.lk.s.map((v) => rn(v, 100)) : undefined, ap: [A.m, A.spd, A.hdg, A.alt, A.sm, fl.apAktiv ? 1 : 0], f: (fl.handbrake ? 1 : 0) | (fl.doorZ ? 2 : 0) | (fl.motorAus ? 4 : 0) | (fl.air ? 8 : 0) | (fl.brakes ? 16 : 0) | (fl.sbA ? 32 : 0) };
  }
  /* Zustand zwischen a und b (Anteil f) ins laufende Flugzeug; alles, was Anzeigen und Darstellung brauchen, wird daraus gerechnet */
  setzen(fl, a, b, f, dt) {
    const mix = (x, y) => x + (y - x) * f, T = this.tmp || (this.tmp = { q: new THREE.Quaternion(), u: V(), l: V(), f: V(), va: V() }), vor = clamp(this.ueber || 0, -0.4, 0.35); for (let i = 0; i < 3; i++) { const k = "xyz"[i]; fl.p[k] = mix(a.p[i], b.p[i]) + a.v[i] * vor; fl.v[k] = mix(a.v[i], b.v[i]); fl.w[k] = mix(a.dr[i], b.dr[i]); } fl.q.fromArray(a.q).slerp(T.q.fromArray(b.q), f).normalize();
    const ap0 = [fl.ap.m, fl.ap.spd, fl.ap.hdg, fl.ap.alt].join(), hb0 = [fl.thr, fl.flapI, fl.sbL, fl.sbA, fl.gearL].join(), hoerPanel = fl.root.querySelector(".ef-appan"), tippt = hoerPanel && hoerPanel.contains(document.activeElement); const alt = tippt ? Object.assign({}, fl.ap) : null; this.schalter(fl, b); if (alt) Object.assign(fl.ap, { spd: alt.spd, hdg: alt.hdg, alt: alt.alt }); fl.n = mix(a.n, b.n); fl.flaps = mix(a.fs, b.fs); fl.sb = mix(a.bs, b.bs); fl.gear = mix(a.g, b.g); fl.doorT = mix(a.dt, b.dt);
    if (ap0 !== [fl.ap.m, fl.ap.spd, fl.ap.hdg, fl.ap.alt].join() && !tippt) fl.apPanel(true); if (hb0 !== [fl.thr, fl.flapI, fl.sbL, fl.sbA, fl.gearL].join()) fl.hebel(); fl.apAktiv = !!b.ap[5]; fl.fuel = b.fu; fl.lps = b.lp; fl.nA = mix(a.na, b.na); fl.alpha = mix(a.al, b.al); fl.ruderR = mix(a.ru[0], b.ru[0]); fl.ruderP = mix(a.ru[1], b.ru[1]); fl.ruderY = mix(a.ru[2], b.ru[2]); fl.brakes = a.f & 16 ? 1 : 0; fl.air = !!(a.f & 8); fl.airT = a.at;
    const u = T.u.set(0, 1, 0).applyQuaternion(fl.q), l = T.l.set(1, 0, 0).applyQuaternion(fl.q), fw = T.f.set(0, 0, 1).applyQuaternion(fl.q), Vg = fl.v.length(); fl.bank = Math.atan2(l.y, u.y); fl.pitchA = Math.asin(clamp(fw.y, -1, 1)); fl.gamma = Vg > 5 ? Math.asin(clamp(fl.v.y / Vg, -1, 1)) : fl.pitchA; fl.atm = atmo(fl.p.y); fl.Vair = T.va.copy(fl.v).sub(fl.windV).length(); fl.mach = fl.Vair / fl.atm.a;
    const roll = fl.v.dot(fw); fl.legs.forEach((S, i) => {
      const war = S.on, Lg = fl.P.legs[i]; S.on = !!(a.o & (1 << i)); S.c = mix(a.c[i] || 0, b.c[i] || 0); if (Lg.nose) S.steer = mix(a.sr, b.sr); if (S.on) { S.spin += roll / Lg.R * dt; if (!war && dt > 0 && Vg > 12 && (S.airT || 0) > 0.2) { const A = V().set(Lg.A[0], Lg.A[1], Lg.A[2]).applyQuaternion(fl.q).add(fl.p); fl.quiet.push({ i: i, v: Vg, sink: 0.8 }); if (!Lg.nose && Vg > 20 && (fl.world.ground(A.x, A.z, {}, A.y).kind || "terrain") !== "terrain") S.smk = { t: 0.35, k: clamp(Vg / 70, 0.45, 1), n: 0, c: V(), acc: 0 }; } S.airT = 0; if (S.smk) (S.cp || (S.cp = V())).set(Lg.A[0], Lg.A[1] - Lg.Lr + S.c - Lg.R, Lg.A[2]).applyQuaternion(fl.q).add(fl.p); } else S.airT = (S.airT || 0) + dt;
    }); fl.alleRaeder = fl.gear > 0.98 && fl.legs.every((S) => S.on);
  }
  /* jedes Bild statt der Physik (flight.js) */
  folgen(fl, dt) {
    const B = this.buf, now = performance.now(); if (this.vs != null) { const x = this.vz - this.vs; this.vs = Math.abs(x) > 0.4 ? this.vz : this.vs + clamp(x, -0.06 * dt, 0.06 * dt); }   /* Uhren sanft angleichen, sonst springt das Bild */
    if (B.length) {
      const tt = this.vs == null ? 0 : this.MP.sz - this.vs - WART; while (B.length > 2 && B[1].T <= tt) B.shift(); const a = B[0], b = B[1] || a, f = this.vs != null && b.T > a.T ? clamp((tt - a.T) / (b.T - a.T), 0, 1) : 0; let A2 = a, F2 = f; this.ueber = 0; if (this.vs != null) { if (f >= 1 || b === a) { A2 = b; F2 = 0; this.ueber = tt - b.T; } else if (tt < a.T) this.ueber = tt - a.T; } this.setzen(fl, A2, b, F2, dt);   /* ueber: vor dem ersten und nach dem letzten Zustand geradeaus weiterrechnen */
      const O = this.off; if (O && this.vs != null) { if (O.neu) { O.neu = false; O.p.addScaledVector(fl.v, dt); O.dp = O.p.clone().sub(fl.p); O.dq = fl.q.clone().invert().multiply(O.q); const D = O.dp.length(); if (D > 250) O.k = 0; O.T = clamp(1.5 * D / Math.max(1, 0.12 * fl.v.length()), 0.8, 6); }   /* so lange angleichen, dass sich das gezeigte Tempo höchstens um 12 % ändert */ O.k = Math.max(0, O.k - dt / O.T); const s = O.k * O.k * (3 - 2 * O.k); fl.p.addScaledVector(O.dp, s); fl.q.multiply(new THREE.Quaternion().slerp(O.dq, s)); if (O.k <= 0) this.off = null; }
    } else if (this.off) { this.off.p.addScaledVector(fl.v, dt); fl.p.copy(this.off.p); }   /* bis der erste Zustand des neuen Steuernden da ist: geradeaus weiter */
    fl.simT += dt; const still = now - (this.lastZ || now); if (still > TOT * 1000 && this.da) { if (this.halter) this.ausfall(); else if (now - this.hinT > 4000) { this.hinT = now; this.sag("mfStockt", 3500); } }
    /* wer mitfliegt und trotzdem lenkt, bekommt den Hinweis */
    const I = fl.inp; if (!fl.fuss.an && !fl.menuAuf && !fl.zs && I.k("KeyW", "KeyS", "KeyA", "KeyD", "KeyQ", "KeyE", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "KeyC", "Space")) this.hinweis();
    fl.apT = (fl.apT || 0) + dt; if (fl.apT > 0.4) { fl.apT = 0; fl.apPanel(false); }
  }
  hinweis() { const now = performance.now(); if (now - this.hinT < 5000) return; this.hinT = now; this.sag(this.halter ? "mfNurH" : "mfNurP"); }
  /* der Steuernde antwortet nicht mehr: Halter übernimmt, in der Luft hält der Autopilot Tempo, Kurs und Höhe */
  ausfall() { const fl = this.fl; if (!this.halter || !fl) return; if (this.steuer) return; const hoch = fl.air && fl.airT > 1 && (fl.hoehe || 0) > 120; this.zurueck(true); if (hoch) { Object.assign(fl.ap, fl.apWerte(), { set: true, on: true }); fl.apPanel(true); } this.sag(hoch ? "mfAp" : "mfAb", 8000); }

  // ---------- jedes Bild (aus MP.tick) ----------
  tick(dt) {
    if (!this.an || !this.da) return; const kf = this.MP.kf, fl = kf.fl; if (this.halter && fl.leer) { this.sende({ k: "raus" }); this.leeren(); return; }
    if (this.pend && performance.now() - this.pend > 3000) { this.pend = 0; if (this.halter) { this.ep += 2; this.sende({ k: "nimm", ep: this.ep }); } this.zeigen(); }
    if (this.steuer && !this.wrack) {
      /* v0.56: Bricht nur ein Teil ab, geht der Flug für beide weiter (br = welches Teil). Vorbei ist er erst mit zerstörtem Rumpf oder wenn das beschädigte Flugzeug steht (h) */
      const V = fl.Z.ev; if (this.evN == null || this.evN > V.length) this.evN = V.length; if (!fl.crashed) while (this.evN < V.length) { const e = V[this.evN++]; if (e.typ === "bruch") this.sende({ k: "br", i: e.i }); }
      if (fl.crashed || (fl.Z.unfall && fl.Z.halt)) { this.wrack = true; this.sende({ k: "cr", ep: this.ep + 1, h: fl.crashed ? 0 : 1, st: fl.crashed ? this.letzt || this.paket(fl) : this.paket(fl) }); this.zeigen(); }
      else if ((this.zT += dt) >= 1 / HZ) { this.zT = Math.min(this.zT - 1 / HZ, 0.04); this.letzt = this.paket(fl); this.MP.net.send(this.letzt, true, this.MP.host ? this.von : undefined); }
    }
    const m = kf.auftrag; if (this.halter && m && m.st === 2 && fl.air && fl.airT > 2 && !this.wrack) m.mit = 1;
    this.sT += dt; const o = this.zusatz(kf), s = JSON.stringify([o.m, o.auf, o.pax, o.cargo, o.lp && o.lp.raus]); if (this.sT > 1 || s !== this.zS) { this.sT = 0; this.zS = s; this.sende(o); }
    if (this.halter && this.wrack && kf.ende && (this.uT = (this.uT || 0) - dt) <= 0) { this.uT = 1; const q = kf.S.offen; if (q) this.sende({ k: "ur", s: q.s, total: q.total, wo: q.wo, fr: K.totFrei(kf.f, q.tech) ? 1 : 0 }); }
    this.zeigen();
  }
  /* Der Steuernde weiß Verschleiß und Bewertung, der Halter Auftrag und Ladung */
  zusatz(kf) {
    const fl = kf.fl, m = kf.auftrag, o = { k: "zus" }; if (this.steuer) { const z = fl.z, tl = {}; Object.keys(z.tl).forEach((k) => { const q = z.tl[k]; if (q.v < 99.9 || q.f != null) tl[k] = [rn(q.v, 10), q.f]; }); o.z = { fed: rn(z.fed, 100), reif: rn(z.reif, 100), brem: rn(z.brem, 100), tw: z.tw.map((v) => rn(v, 1e4)), ta: rn(z.tank, 1e3), pu: z.pump.map((v) => rn(v, 1e3)), h: z.heiss.map((v) => rn(v, 10)), voll: z.voll ? 1 : 0, tl: tl }; if (m) { o.m = m.gurt ? 1 : 0; o.r = rn(m.rating == null ? 100 : m.rating, 100); o.st = rn(kf.stress, 1e3); } }
    if (this.halter) { o.auf = m ? { id: m.id, art: m.art, a: m.a, b: m.b, umw: m.umw, n: m.n, t: m.t, w: m.w, vt: m.vt, vv: m.vv, vw: m.vw, an: m.an, em: m.em, km: m.km, geld: m.geld, st: m.st, bei: m.bei || 0, bs: m.bs, bsK: m.bsK, bsE: m.bsE, bsX: m.bsX, bsL: m.bsL, bsT: m.bsT, bsH: m.bsH, bsG: m.bsG } : null; o.pax = fl.d.pax || 0; o.cargo = fl.d.cargo || 0; o.lp = kf.ladeP ? { p: rn(kf.ladeP.p, 100), raus: kf.ladeP.raus } : null; } return o;
  }
  zusRein(m) {
    const kf = this.MP.kf, fl = kf && kf.fl; if (!fl || this.wrack || !this.da) return;
    if (this.co && m.pax != null) { const alt = this.mit.auf; if (m.auf) this.mit.auf = Object.assign(alt && alt.id === m.auf.id ? alt : { rating: 100, gurt: false }, m.auf); else this.mit.auf = null; kf.ladeP = m.lp ? { p: m.lp.p, raus: m.lp.raus } : null; if (fl.d.pax !== m.pax || fl.d.cargo !== m.cargo) { fl.d.pax = m.pax; fl.d.cargo = m.cargo; if (!m.lp) fl.Z.insassen(); } this.mit.pax = m.pax; this.mit.cargo = m.cargo; }
    if (m.z && !this.steuer) { const z = fl.z, q = m.z; z.fed = q.fed; z.reif = q.reif; z.brem = q.brem; if (q.ta != null) z.tank = q.ta; if (q.pu && q.pu.length === z.pump.length) z.pump = q.pu.slice(); if (q.tw.length === z.tw.length) { z.tw = q.tw.slice(); z.heiss = q.h.slice(); } z.voll = !!q.voll; let neu = false; Object.keys(q.tl).forEach((k) => { const T = z.tl[k] || (z.tl[k] = { v: 100, f: null }); if (T.f !== q.tl[k][1]) neu = true; T.v = q.tl[k][0]; T.f = q.tl[k][1]; }); if (neu) fl.ul.rechne(); z.dirty = true; const a = kf.auftrag; if (a && m.r != null) { if (!!m.m !== !!a.gurt) { a.gurt = !!m.m; kf.gong(); } a.rating = m.r; kf.stress = m.st; } }
  }

  // ---------- Klappen, Fahrwerk … vom Mitfliegenden ----------
  /* true = der Befehl ging an den Steuernden, hier nichts tun */
  befehl(n, v) { if (!this.folgt()) return false; if (n === "sperr") { const now = performance.now(); if (now - this.hinT > 1500) { this.hinT = now; this.sag("mfNurS", 2500); } return true; } this.sende({ k: "bef", n: n, v: v }); return true; }
  befehlRein(m) {
    const kf = this.MP.kf, fl = kf && kf.fl; if (!fl || !this.steuer || this.wrack) return; const n = m.n, v = m.v, sag = (k, x) => fl.app.toast(fmt(t(k), { n: this.name(), v: x }), 2200);
    if (n === "sb") { const x = +v === -1 ? -1 : clamp(Math.round((+v || 0) * 4) / 4, 0, 1); fl.sbSetze(x); sag("mfBsb", x < 0 ? "ARM" : x ? Math.round(x * 100) + " %" : "RET"); } else if (n === "klappen") { const i = clamp(Math.round(v) || 0, 0, 4); fl.flapI = i; fl.hebel(); sag("mfBfl", ["0", "1", "2", "3", "F"][i]); } else if (n === "gear") { fl.fahrwerk(!!v); sag("mfBge"); } else if (n === "ap") { fl.apSetze(v | 0); sag("mfBap"); } else if (n === "apw" && isFinite(v[1]) && /^(spd|hdg|alt)$/.test(v[0])) { fl.ap[v[0]] = +v[1]; fl.ap.sm |= { spd: 1, hdg: 2, alt: 4 }[v[0]]; fl.apPanel(true); }
    else if (n === "gurt") kf.gurt(); else if (n === "tueren") fl.tueren(); else if (n === "tat" && this.halter) kf.tat(v);
  }
  tatRein(m) { const kf = this.MP.kf; if (kf && this.halter && (m.v === "laden" || m.v === "entladen" || m.v === "service")) kf.tat(m.v); }
  landung(sink, R) { if (this.an && this.steuer) this.sende({ k: "td", s: rn(sink, 10), f: rn(R.f, 10), r: rn(R.r, 10) }); }

  // ---------- Auftrag geschafft ----------
  lohn(m, e, r, d) { if (this.halter && this.da && m.mit) this.sende({ k: "lohn", a: m.a, b: m.b, art: m.art, n: m.n, tt: m.t, km: m.km, e: Math.round(e), h: Math.round(m.bsH || 0), r: Math.round(r), d: d }); }
  lohnRein(m) {
    const S = K.karriere(), W = this.MP.kf.W, e = clamp(+m.e || 0, 0, 5e7), d = clamp(+m.d || 0, -10, 30); K.buchen("auftrag", e, K.apName(W, m.a) + " → " + K.apName(W, m.b) + " · Co-Pilot"); const h = clamp(+m.h || 0, 0, 5e7); if (h) K.buchen("service", h, K.apName(W, m.a) + " → " + K.apName(W, m.b) + " · Co-Pilot"); const g = K.ruf(d); S.stat.fluege++; S.stat.km += +m.km || 0; if (m.art === "pax") S.stat.pax += m.n || 0; else S.stat.t += m.tt || 0; S.stat.zy++; S.serie++; S.letzt = { t: Date.now(), a: m.a, b: m.b, e: e, r: m.r, d: g }; K.sichern();
    this.fl.app.toast(fmt(t("mfLohn"), { e: K.euro(e + h) }) + " · " + fmt(t("kfDone2"), { r: m.r, p: (g >= 0 ? "+" : "") + K.zahl(g, 1) }), 8000);
  }

  // ---------- Nachrichten ----------
  zRein(von, m) { if (!this.an || von !== this.von || this.wrack || typeof m.T !== "number") return; if (m.ep > this.ep) this.folgenAb(m.ep); if (m.ep !== this.ep || this.steuer) return; const now = performance.now(), d = now / 1000 - m.T; this.lastZ = now; if (this.vz == null || d < this.vz || Math.abs(d - this.vz) > 2) this.vz = d; else this.vz += (d - this.vz) * 0.002; if (this.vs == null) this.vs = this.vz; const L = this.buf[this.buf.length - 1]; if (L && m.T <= L.T) { if (L.T - m.T < 5) return; this.buf.length = 0; } this.buf.push(m); if (this.buf.length > 45) this.buf.shift(); }
  rein(von, m) {
    const kf = this.MP.kf, fl = kf && kf.fl, k = m.k;
    if (k === "ein") {
      const nein = (x) => this.MP.net.send({ t: "mf", k: "nein", x: x }, false, this.MP.host ? von : undefined), f = kf && kf.f; if (this.an) { nein("mfVoll"); return; } if (!fl || fl.leer || !f || kf.ende || kf.weg || fl.crashed || fl.Z.unfall || fl.air || fl.v.length() > 0.5) { nein("mfNicht"); return; }
      this.leeren(); this.rolle = "halter"; this.von = von; this.nam = this.name(); this.steuer = true; this.ep = (this.epAlt || 0) + 1; fl.z.speichern(true); const o = this.zusatz(kf); this.sende({ k: "ja", ep: this.ep, typ: f.typ, art: f.art, z: f.z, st: this.paket(fl), auf: o.auf && Object.assign({ rating: 100, gurt: false }, o.auf, { gurt: !!(kf.auftrag && kf.auftrag.gurt), bsS: (kf.auftrag && kf.auftrag.bsS || []).slice() }), pax: o.pax, cargo: o.cargo }); this.anT = performance.now(); return;
    }
    if (von !== this.von) return;
    if (k === "ja") this.einsteigen(m); else if (k === "nein") { if (this.warte) { this.warte = 0; this.von = null; if (fl) fl.app.toast(t(m.x), 4500); } }
    else if (k === "da" && this.halter) { this.da = true; this.zS = ""; this.sag("mfDa", 5000); this.MP.gong(); this.zeigen(); this.MP.neu(); }
    else if (k === "aus" && this.halter) { if (!this.steuer) this.uebernehmen(this.ep + 1, m.st, true); this.sag("mfWeg"); this.epAlt = this.ep; this.leeren(); this.MP.neu(); }
    else if (k === "raus" && this.co) { this.sag("mfRaus", 5000); if (!this.wrack) this.aussteigen(true); }
    else if (k === "geb") { if (m.ep > this.ep && !this.steuer && fl && !this.wrack && !(this.halter && fl.fuss.an)) this.uebernehmen(m.ep, m.st); else if (this.halter && fl && fl.fuss.an) this.uebernehmen(m.ep, m.st, true); }
    else if (k === "nimm") { if (m.ep > this.ep) this.folgenAb(m.ep); } else if (k === "will") { if (this.steuer) { this.sag("mfBitte", 7000); this.MP.gong(); } } else if (k === "bef") { if (m.n === "tat") this.tatRein(m); else this.befehlRein(m); } else if (k === "zus") this.zusRein(m);
    else if (k === "td" && fl && !this.steuer) { const nf = (v) => v.toFixed(1).replace(".", PR.lang === "en" ? "." : ","); fl.toast(t("fLandRep").replace("{v}", nf(m.s)).replace("{f}", nf(m.f)).replace("{r}", nf(m.r))); }
    else if (k === "geh") { const z = (v) => clamp(+v || 0, -200, 200); this.gast = { o: clamp(m.o | 0, 0, 2), x: z(m.x), y: z(m.y), z: z(m.z), r: +m.r || 0, w: clamp(m.w | 0, -1, 2), s: m.s < 0 ? -1 : 1, i: m.i | 0 }; } else if (k === "sv") { if (kf) kf.handRein(m); }   /* v0.65: der andere läuft durchs Flugzeug bzw. hat einen Gast bedient */
    else if (k === "lohn" && this.co && kf) this.lohnRein(m); else if (k === "ur" && this.co) this.urteil = m; else if (k === "cr" && fl && !this.wrack) this.absturz(m); else if (k === "br" && fl && !this.steuer && !this.wrack) kf.bruchSetzen([m.i]);
  }
  /* Der Steuernde ist verunglückt: ab der letzten Lage davor rechnet jeder den Unfall bei sich. Was gilt (Opfer, Kosten), entscheidet der Halter */
  absturz(m) {
    const fl = this.fl, s = m.st; this.wrack = true; this.ep = m.ep; this.steuer = this.halter; this.buf.length = 0; this.off = null; fl.p.fromArray(s.p); fl.q.fromArray(s.q); fl.v.fromArray(s.v); fl.w.fromArray(s.dr); const st = this.steuer; this.steuer = true; this.schalter(fl, s); this.steuer = st; fl.legs.forEach((S, i) => { S.c = s.c[i] || 0; S.on = !!(s.o & (1 << i)); S.bh = null; }); fl.Z.ruhig = false; fl.Z.schutzT = 0; fl.Z.vPrev = null; fl.hold = null; fl.pIn = fl.rIn = fl.yIn = 0;
    if (m.h) { fl.Z.unfall = true; fl.Z.halt = true; fl.Z.evT = 0; this.zeigen(); return; }   /* beschädigt gelandet und steht: Bericht statt Absturz */
    const app = fl.app; setTimeout(() => { if (app.mode === fl && !fl.crashed) { fl.absturz("mit"); fl.Z.unfall = true; } }, 2500); this.zeigen();
  }
  /* der andere ist nicht mehr da (Verbindung weg oder Lobby verlassen). true = dieser Flug ist damit vorbei (Co-Pilot) */
  verloren(id) {
    if (this.warte && this.von === id) { this.warte = 0; this.von = null; } if (!this.an || (id != null && id !== this.von)) return false;
    if (this.halter) { if (!this.steuer && !this.wrack) this.ausfall(); this.epAlt = this.ep; this.leeren(); return false; } if (this.wrack) return false; this.schluss(); return true;
  }

  // ---------- Anzeige ----------
  zeigen() {
    const fl = this.fl; if (!fl || !this.an || !this.da) { if (this.ui) { this.ui.remove(); this.ui = null; } this.uS = ""; return; } if (!this.ui || this.ui.parentNode !== fl.root) { if (this.ui) this.ui.remove(); this.ui = el("div", "ef-mf", "<span></span><button><b></b><kbd>Tab</kbd></button>"); this.ui.querySelector("button").addEventListener("click", (e) => { e.currentTarget.blur(); this.taste(); }); fl.root.appendChild(this.ui); this.uS = ""; }
    const s = this.wrack ? "w" : [this.steuer, this.pend ? 1 : 0, this.halter, this.name(), fl.fuss.an].join("|"); if (s === this.uS) return; this.uS = s; const U = this.ui, b = U.querySelector("button"); U.hidden = this.wrack || (this.halter && fl.fuss.an); U.classList.toggle("ef-mfan", this.steuer); U.querySelector("span").innerHTML = this.steuer ? t("mfDu") : fmt(t("mfEr"), { n: esc(this.name()) }); b.disabled = !!this.pend; b.querySelector("b").textContent = t(this.pend ? "mfPend" : this.steuer ? "mfGeb" : this.halter ? "mfNimm" : "mfWill");
  }
  /* Karte im Reiter Multiplayer */
  html(tablet) {
    const MP = this.MP, kf = MP.kf; let h = ""; if (this.co) return "";   if (this.halter) return "";
    MP.leute.forEach((A) => { const x = this.warumNicht(A); h += '<section class="ef-lkarte"><h3>' + fmt(t("mfTab"), { n: esc(A.name) }) + "</h3><p>" + t("mfTabX") + "</p>" + (x ? '<p class="ef-dim">' + fmt(t(x), { n: esc(A.name) }) + "</p>" : "") + '<div class="ef-lbtn"><button class="ef-pri" data-mf="' + esc(A.id) + '"' + (x || (tablet && !kf.fl.fuss.an) ? " disabled" : "") + ">" + t("mfTabB") + "</button></div></section>"; }); return h;
  }
}
export const MF_CSS = `
.ef-mf{position:absolute;left:14px;top:62px;z-index:8;display:flex;align-items:center;gap:10px;background:rgba(22,30,43,.9);border:1px solid rgba(166,180,198,.2);border-left:4px solid #6E97B5;border-radius:14px;padding:7px 8px 7px 12px;color:#DCE6F0;font-size:14px;font-weight:700}.ef-mf[hidden]{display:none}.ef-mf.ef-mfan{border-left-color:#EFAE8B}.ef-root .ef-mf button{display:flex;align-items:center;gap:7px;padding:6px 10px!important;font-size:13px!important}.ef-mf button b{font-weight:700}.ef-mf kbd{padding:1px 6px;border-radius:5px;background:#E9EFF6;color:#121924;font:700 11px system-ui,sans-serif}.ef-laptop .ef-mf{display:none}
`;
