// ===== karriereflug.js · Karriere im laufenden Flug (seit v0.43) =====
// Verbindet flight.js mit den Regeln aus karriere.js: Startplatz und Zustand des eigenen Flugzeugs, Aufträge (parken, laden, fliegen, abliefern),
// Bewertung der Passagiere, Flugstunden, Kontostand oben rechts, Auftragskarte unten links, Absturz-Abrechnung, laufendes Speichern.
import { laden } from "ef/ladebild.js"; import { flugzeugBild } from "ef/flugbild.js";   /* v0.46 */
import * as THREE from "three";
import { t, addTexts, L2, tl, fmt, clamp, el, esc, DEG, PR } from "ef/core.js";
import { airportAt } from "ef/airport.js";
import { HG, HG_LISTE, halleVon, welt, plaetze, passt } from "ef/hangar.js";
import { Laptop } from "ef/laptop.js";
import * as K from "ef/karriere.js"; import * as GR from "ef/gross.js";
import { MP } from "ef/multiplayer.js";
import * as TZ from "ef/tagesziele.js";   /* Tagesziele (v0.77) */
import { audioCtx, masterOut } from "ef/jetsound.js";

addTexts({
  kfAb: L2("Auftrag abbrechen", "Cancel contract"), kfAbJ: L2("Wirklich abbrechen? {p} ★", "Really cancel? {p} ★"), kfAbZ: L2("Auftrag abgebrochen. Neues Ziel: {b} – dort landen und parken.", "Contract cancelled. New destination: {b} – land and park there."), kfAb0: L2("Auftrag abgebrochen · Reputation {p}", "Contract cancelled · reputation {p}"), kfAbS: L2("Abgebrochen: auf {b} landen und auf einem Parkplatz parken ({d} km)", "Cancelled: land at {b} and park at a stand ({d} km)"), kfAbK: L2("Abgebrochen, keine Bezahlung · Reputation {p}", "Cancelled, no payment · reputation {p}"),
  kfAuf: L2("📋 Aufträge", "📋 Contracts"), kfNone: L2("Kein Auftrag. I öffnet die Auftragsliste.", "No contract. Press I for the list."),
  kfPax: L2("{n} Passagiere", "{n} passengers"), kfT: L2("{n} t Fracht", "{n} t cargo"), kfToA: L2("Zu {a} fliegen und auf einem Parkplatz parken ({d} km)", "Fly to {a} and park on a stand ({d} km)"), kfToB: L2("Zu {b} fliegen und auf einem Parkplatz parken ({d} km)", "Fly to {b} and park on a stand ({d} km)"),
  kfTaxi: L2("Du bist an {a}. Roll auf einen freien Parkplatz (oder vor einen Hangar) und zieh die Parkbremse (P).", "You are at {a}. Taxi to a stand (or in front of a hangar) and set the parking brake (P)."), kfBrake: L2("Parkbremse ziehen (P) und Schub auf Leerlauf.", "Set the parking brake (P) and idle the thrust."),
  kfLaH: L2("Dein Hangar in {a}", "Your hangar at {a}"), kfLaW: L2("Weiter, wo dein Flugzeug steht", "Continue where your aircraft is parked"), kfLaL: L2("Weiter im Flug", "Continue in flight"), kfLoadP: L2("Einsteigen lassen", "Start boarding"), kfLoadF: L2("Fracht laden", "Load cargo"), kfUnP: L2("Aussteigen lassen", "Let passengers off"), kfUnF: L2("Fracht entladen", "Unload cargo"),
  kfIngP: L2("Einsteigen … {n} von {m}", "Boarding … {n} of {m}"), kfIngF: L2("Laden … {n} von {m} t", "Loading … {n} of {m} t"), kfOutP: L2("Aussteigen … noch {n}", "Disembarking … {n} left"), kfOutF: L2("Entladen … noch {n} t", "Unloading … {n} t left"),
  kfBei: L2("Beiladung (Kleinfracht im Laderaum)", "Belly cargo (extra freight in the hold)"), kfBeiV: L2("{v} von {m} kg · +{e}", "{v} of {m} kg · +{e}"), kfBeiNo: L2("Hier gibt es gerade keine Beiladung oder kein Platz mehr.", "No belly cargo available here right now, or no space left."),
  kfRat: L2("Passagiere", "Passengers"), kfRatF: L2("Ladung", "Cargo"), kfRuhe0: L2("fühlen sich wohl", "feel comfortable"), kfRuhe1: L2("werden unruhig", "are getting uneasy"), kfRuhe2: L2("haben Angst", "are scared"), kfRF0: L2("liegt fest", "secure"), kfRF1: L2("verrutscht", "shifting"),
  kfDone: L2("Auftrag erledigt: {e}", "Contract complete: {e}"), kfDone2: L2("Bewertung {r} % · Reputation {p}", "Rating {r} % · reputation {p}"), kfMieteAb: L2("Miete abgezogen", "rental fee deducted"),
  kfGurt: L2("Anschnallzeichen", "Seat belt sign"), kfGurtAn: L2("AN", "ON"), kfGurtAus: L2("AUS", "OFF"), kfGurtT: L2("Angeschnallte Passagiere halten kräftigeres Steuern, Bremsen und Aufsetzen besser aus (Taste U)", "With belts on, passengers cope better with firmer steering, braking and touchdowns (key U)"),
  anP0: L2("Entspannte Gäste", "Easy-going guests"), anP0T: L2("Verzeihen Schräglage und härteres Aufsetzen, zahlen aber etwas weniger", "Forgive steep turns and firmer touchdowns, but pay a little less"), anP2: L2("Anspruchsvolle Gäste", "Demanding guests"), anP2T: L2("Zahlen mehr, beschweren sich aber schneller. Flieg ruhig und setz weich auf", "Pay more but complain sooner. Fly smoothly and land softly"), anF: L2("Empfindliche Ware", "Fragile goods"), anFT: L2("Weich aufsetzen und ruhig fliegen. Bezahlt wird nur, was heil ankommt", "Land softly and fly smoothly. Only goods that arrive intact are paid"),
  bsBuch: L2("Board-Service buchen · {e}", "Book cabin service · {e}"), bsBuchT: L2("Personal verkauft Essen und Getränke, solange du fliegst und das Anschnallzeichen aus ist. Lohnt sich ab etwa {m} min Verkaufszeit. Bedienst du selbst (aufstehen, Wagen vorne oder hinten im Gang holen), kommt noch 80 bis 150 % dazu.", "Staff sell food and drinks while you are flying with the seat belt sign off. Pays off after about {m} min of sales. Serving by hand (stand up, get a trolley at the front or rear of the aisle) adds another 80 to 150 %."),
  bsN: L2("Board-Service", "Cabin service"), bsNein: L2("Board-Service kann freigeschaltet werden, wenn man vor dem Flug Board-Service mietet.", "Cabin service can be unlocked by hiring it before the flight."), bsJa: L2("Board-Service an / aus. Verkauft wird in der Luft, solange das Anschnallzeichen aus ist.", "Cabin service on / off. Sales run in the air while the seat belt sign is off."), bsAn: L2("AN", "ON"), bsWart: L2("WARTET", "WAITING"), bsAus: L2("AUS", "OFF"), bsLive: L2("Verdient: {e}", "Earned: {e}"), bsPers: L2("Personal: {e}", "Staff: {e}"),
  gbL: L2("Gelandet: {a} · Landegebühr {e}", "Landed: {a} · landing fee {e}"), gbG: L2("Go-around in {a}: {e} extra bei der Abrechnung", "Go-around at {a}: {e} extra on the bill"), gbG0: L2("Go-around in {a}: {e} extra", "Go-around at {a}: {e} extra"),
  fabT: L2("Flugabrechnung", "Flight statement"), fabE: L2("Einnahmen", "Income"), fabA: L2("Kosten", "Costs"), fabAuf: L2("Auftrag", "Contract"), fabBon: L2("Bonus zufriedene Gäste", "Bonus for happy guests"), fabBonF: L2("Bonus: 100 % heil", "Bonus: 100 % intact"), fabAb: L2("Abzug: unzufriedene Gäste", "Deduction: unhappy guests"), fabAbF: L2("Beschädigte Ware ({r} % heil)", "Damaged goods ({r} % intact)"), fabRuf: L2("Bonus für 100 ★ Reputation", "Bonus for 100 ★ reputation"), fabBei: L2("Beiladung", "Belly cargo"), fabPers: L2("Board-Personal", "Cabin staff"), fabLd: L2("Landegebühr {a}", "Landing fee {a}"), fabGa: L2("Go-around {a}", "Go-around {a}"), fabKe: L2("Kerosin ({l} l)", "Fuel ({l} l)"), fabSum: L2("Gewinn", "Profit"), fabSumN: L2("Verlust", "Loss"), fabVor: L2("Kerosin und Personal hast du schon vorher bezahlt. Jetzt auf dein Konto: {e}", "Fuel and staff were already paid. Now added to your account: {e}"), fabVor0: L2("Kerosin hast du schon beim Tanken bezahlt. Jetzt auf dein Konto: {e}", "Fuel was already paid when refuelling. Now added to your account: {e}"), fabZu: L2("Schließen", "Close"),
  kfAkt: L2("Aktueller Auftrag", "Current contract"), kfRein: L2("Steig ins Flugzeug, dann kannst du laden oder entladen.", "Get into the aircraft, then you can load or unload."),
  kfOhne: L2("keine Beschwerden: +2 dabei", "no complaints: +2 included"), kfBesch: L2("Passagiere haben sich beschwert", "passengers complained"), kfBeschF: L2("viel Ladung beschädigt", "much of the cargo damaged"), kfDoneF: L2("{r} % der Ware heil · Reputation {p}", "{r} % of the goods intact · reputation {p}"), kfHeil: L2("alles heil: +{e} Bonus", "all intact: +{e} bonus"), kfBruch: L2("−{e} für beschädigte Ware", "−{e} for damaged goods"), kfKaputt: L2("Ladung beschädigt: noch {r} % heil", "Cargo damaged: {r} % still intact"), kfPayF: L2("Bezahlt wird nur, was heil ankommt", "Only goods that arrive intact are paid"), kfWeg: L2("{n} gibt es nur noch im freien Flug. Du bekommst {e} zurück.", "{n} is only available in free flight now. You get {e} back."),
  kfHub: L2("Nur an deinem HUB", "Only at your HUB"), kfEnd: L2("Weiter in deinen Hangar", "Continue to your hangar"), kfEndS: L2("Abrechnung in {s} s …", "Settlement in {s} s …"), kfWrong: L2("Die Karriere passt nicht zu dieser Map: An deinem HUB steht kein Hangar. Wähle in der Karriere einen neuen HUB.", "The career doesn't match this map: there is no hangar at your HUB. Choose a new HUB in the career menu."),
  kfPfl: L2("PFLICHT-REPARATUR OFFEN", "MANDATORY REPAIR OPEN"),
  kfStufe: L2("An deinem HUB geht seit v0.44 höchstens „{n}“. Dein Hangar wurde angepasst, {e} kommen zurück.", "Since v0.44 your HUB allows “{n}” at most. Your hangar was adjusted, {e} refunded."), kfMAus: L2("Die Mietzeit für {n} ist abgelaufen. Das Flugzeug wurde zurückgegeben.", "The rental time for {n} is over. The aircraft was returned."), kfMBald: L2("Mietzeit: noch {m} min. Verlängern geht im Laptop (Markt) oder mit I.", "Rental time: {m} min left. Extend it on the laptop (market) or with I."), kfMUe: L2("Mietzeit abgelaufen. Bis zum Abliefern läuft die Miete zum gleichen Preis weiter.", "Rental time is over. Until you deliver, the rent continues at the same rate."), kfMR: L2("Miete {z}", "Rental {z}"), kfLade: L2("Zurück zum HUB …", "Back to the HUB …"), kfSaved: L2("Gespeichert", "Saved"), kfRep: L2("Reputation", "Reputation"), kfCheck: L2("{c}-CHECK FÄLLIG", "{c} CHECK DUE")
});

/* Ab wann Passagiere unruhig werden (v0.49.8), ohne und mit Anschnallzeichen: Schräglage, Sinkwinkel, Nase hoch / runter (Grad), g nach unten (höchstens / mindestens), seitlich, Bremsen, Beschleunigen; f = Stärke darüber, frei = Unruhe, die noch nichts kostet */
const GURT = { aus: { bank: 32, sink: 7, hoch: 17, runter: 8, gMax: 1.28, gMin: 0.72, seit: 0.22, brems: 0.45, schub: 0.8, f: 1, frei: 0.14 }, an: { bank: 45, sink: 13, hoch: 28, runter: 17, gMax: 1.9, gMin: 0.25, seit: 0.4, brems: 0.85, schub: 1.2, f: 0.6, frei: 0.3 } };
const LADE_MIN = 7;
/* v0.46: Karriere mit Ladebildschirm betreten (Hauptmenü, Gründung). Wo es weitergeht, steht im Text */
export function karriereLaden(app, o) {
  const S = K.karriere(), f = S && K.aktiv(), hub = S ? K.apName(app.world, S.hub) : "", weg = f && f.ort && f.ort.w === "lage" && !(o && o.halle);
  return laden(app, { titel: S ? S.firma : "", text: weg ? t(f.ort.luft ? "kfLaL" : "kfLaW") : fmt(t("kfLaH"), { a: hub }), bild: f ? flugzeugBild(K.typ(f.typ).d) : null, max: 15000, kuer: 6000, machen: () => karriereStart(app, o || {}) });
}
/* Karriere betreten: Flugzeug, Platz und Figur nach Spielstand. o = { sitz: am Laptop, tab: Reiter, rein: gleich ins Flugzeug } */
export function karriereStart(app, o) {
  const S = K.karriere(), W = app.world; if (!S) return false; if (!K.halleAn(W, S.hub)) { app.toast(t("kfWrong"), 7000); return false; }
  if (S.offen) { const u = S.offen; S.offen = null; if (u.co) K.unfallCo(u); else K.unfall(W, u.s, u.total, u.teil, u.wo, u.mit, u.tech); o = { sitz: true, tab: "bericht" }; }
  const mit = MP.mf.mit; if (mit) {   /* v0.53: als Co-Pilot im Flugzeug eines anderen */
    app.go("flight", { karriere: true, start: { mit: true }, leer: false, planeDef: K.flugDef(mit), zustand: { get: () => mit.z, set: (z) => { mit.z = z; } } }); return true;
  }
  { const g = K.aussortieren(); if (g) app.toast(fmt(t("kfWeg"), { n: g.n, e: K.euro(g.e) }), 12000); }
  { const g = K.stufePruefen(W); if (g > 0) app.toast(fmt(t("kfStufe"), { n: tl(HG[HG_LISTE[S.stufe]].n), e: K.euro(g) }), 12000); }
  { const m = K.mietFlz(); if (m && !K.mietRest(m) && !(S.auftrag && S.akt === m.id)) { const n = K.typ(m.typ).name; const e = K.mietEnde(m); if (e != null) app.toast(fmt(t("kfMAus"), { n: n }) + " " + (e > 0 ? "+" : "") + K.euro(e), 9000); } }   /* v0.45: Mietzeit in der Zwischenzeit abgelaufen */
  let f = K.aktiv(); if (!f) { const n = S.flz.find((q) => K.amHub(q)); if (n) { K.stellen(n); f = n; } }
  if (f) f.sprit = Math.min(f.sprit, K.typ(f.typ).d.tank); if (f && f.ort.w === "lager") K.stellen(f); if (f && f.ort.w === "halle" && !K.imHangar(f)) f.ort = { w: "hub" }; if (f && f.ort.w === "lage" && f.ort.map !== W.name) f.ort = { w: "hub" };
  const leer = !f;
  const d = f ? K.flugDef(f) : JSON.parse(JSON.stringify(K.typ(K.MARKT[0].id).d)), m = S.auftrag; if (f && m && m.st >= 1) { if (m.art === "pax") { d.pax = m.st >= 2 ? m.n : 0; d.cargo = m.st >= 2 ? m.bei || 0 : 0; } else d.cargo = m.st >= 2 ? m.t * 1000 : 0; if (m.st === 1) { m.st = 0; GR.zurueck(m); } if (m.st === 3) m.st = 2; }
  app.go("flight", { karriere: true, start: o || {}, leer: leer, planeDef: d, zustand: f ? { get: () => f.z, set: (z) => { f.z = Object.assign(z, { nam: f.z.nam }); } } : null }); return true;
}

/* Schild für Ansprüche und empfindliche Ware (v0.61), auch in der Auftragsliste (laptop.js) */
export const anspruch = (m) => (m.art === "pax" ? (m.an === 0 ? ["gut", t("anP0"), t("anP0T")] : m.an === 2 ? ["hoch", t("anP2"), t("anP2T")] : null) : m.em ? ["hoch", t("anF"), t("anFT")] : null);
export const anspruchHtml = (m) => { const a = anspruch(m); return a ? '<p class="ef-anz ef-an' + a[0] + '" title="' + esc(a[2]) + '">' + a[1] + "</p>" : ""; };

export class KarriereFlug {
  constructor(fl, opts) {
    this.fl = fl; this.W = fl.world; this.S = K.karriere(); this.mit = MP.mf.mit; this.f = this.mit ? null : K.aktiv();   /* v0.53: mit = Flug als Co-Pilot, dann gehört das Flugzeug nicht zu dieser Karriere */ this.o = opts.start || {}; this.halle = K.halleAn(this.W, this.S.hub); this.hub = this.S.hub; this.stress = 0; this.ung = 0; this.saveT = 0; this.uiT = 0; this.flog = false; this.ladeP = null;
    MP.anKF(this);   /* Größe, Schild und Zugang der Hangars: multiplayer.js, hallen() */ if (this.f) this.f.z.nam = fl.z.namen;
    this.onHide = () => { if (document.visibilityState === "hidden") this.merken(); }; document.addEventListener("visibilitychange", this.onHide); this.onZu = () => this.merken(); window.addEventListener("pagehide", this.onZu);
  }
  /* laufender Auftrag dieses Flugs: der eigene, als Co-Pilot der des Halters (nur zum Anzeigen und Bewerten) */
  get auftrag() { return this.mit ? this.mit.auf : this.S.auftrag; }
  /* Multiplayer: Reiter bzw. Auftragsliste neu zeichnen, wenn sie gerade offen sind. Beim Tippen des Codes nicht */
  mpLap() { return this.tb || (this.fl.fuss && this.fl.fuss.lap) || null; }
  mpNeu() { const L = this.mpLap(); this.leisteTxt(); if (!L || L.tab !== "mp" || !L.root.isConnected) return; const a = document.activeElement; if (a && a.matches("[data-mpc]") && MP.phase === "aus" && L.root.contains(a)) return; if (L.root.querySelector(".ef-ja")) return; L.zeichnen(); }
  mpListe() { const L = this.mpLap(); if (L && L.tab === "auf" && L.root.isConnected && !L.root.querySelector(".ef-ja")) L.zeichnen(); }
  leisteTxt() { const L = this.leiste; if (!L) return; const x = !MP.an ? "" : "👥 " + (MP.voll ? Array.from(MP.leute.values()).map((A) => "<b>" + esc(A.name) + "</b>").join(", ") : "") + (MP.host ? (MP.voll ? " · " : "") + esc(MP.code) : ""); if (x !== this.lTxt) { this.lTxt = x; L.innerHTML = x; L.hidden = !x; } }
  // ---------- Platz ----------
  /* Startplatz fürs Flugzeug: in der Halle, auf dem Parkplatz am HUB oder dort, wo es zuletzt stand */
  platz() {
    if (this.mit) { const s = this.mit.st, a = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion().fromArray(s.q)); return { x: s.p[0], z: s.p[2], hdg: Math.atan2(a.x, a.z) }; }
    const f = this.f, e = this.halle.e, M = this.fl.M, cg = M.cg; if (!f) { const q = welt(e, 0, -halleVon(e).D / 2); return { x: q.x, z: q.z, hdg: (e.a || 0) * DEG }; }
    let z0 = 1e9, z1 = -1e9; [M.body, M.wing, M.htail, M.vtail].forEach((b) => { if (b && isFinite(b.z0)) { z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); } }); const o = f.ort, a = (e.a || 0) * DEG;
    const stand = (P) => { const s = cg[2] - z0 + 4; return { x: P.end.x - P.u.x * s, z: P.end.z - P.u.z * s, hdg: Math.atan2(-P.u.x, -P.u.z) }; }, mitte = () => { const h = halleVon(e), q = welt(e, 0, -h.D / 2 - ((z0 + z1) / 2 - cg[2])); return { x: q.x, z: q.z, hdg: a }; };
    if (o.w === "lage" && o.soll != null) { const F = K.info(this.W, o.ap), P = typeof o.soll === "number" && F && F.park[o.soll]; if (o.soll === "halle") return mitte(); if (P) return stand(P); const q = welt(e, 0, cg[2] - z0 + 6); return { x: q.x, z: q.z, hdg: a }; }   /* v0.52: Gast holt sein Flugzeug zum Host */
    if (o.w === "lage") return { x: o.p[0], z: o.p[2], hdg: o.hdg };
    const T = K.typ(f.typ), gross = passt(HG[HG_LISTE[MP.stufeAn(this.S.hub)]], T.B, T.L, T.H), voll = (MP.an && MP.inHalle(e)) || (o.w === "halle" && !gross); if (o.w === "halle" && !voll) return mitte(); if (voll && voll !== true) this.vollN = voll.name;   /* v0.52: Steht der Gast noch drin, kommt das eigene Flugzeug auf den Parkplatz */
    if (f.miete && !voll) { const q = welt(e, 0, cg[2] - z0 + 3); return { x: q.x, z: q.z, hdg: a }; }   /* v0.45: passt das Mietflugzeug nicht hinein, steht es direkt vor dem Tor */
    const F = K.info(this.W, this.S.hub), P = F && F.park.length ? F.park.filter((p) => !MP.an || F.park.length < 2 || MP.frei(p.end.x - p.u.x * M.L / 2, p.end.z - p.u.z * M.L / 2, M.span / 2)).sort((p, q) => Math.hypot(p.end.x - e.x, p.end.z - e.z) - Math.hypot(q.end.x - e.x, q.end.z - e.z))[0] : null;
    if (P) return stand(P);
    const q = welt(e, 0, cg[2] - z0 + 6); return { x: q.x, z: q.z, hdg: a };
  }
  /* nach dem Aufbau: Lage in der Luft wiederherstellen, Figur setzen */
  bereit() { this.bereit1(); MP.bereit(); }
  bereit1() {
    const fl = this.fl, f = this.f, o = f && f.ort, st = this.o, e = this.halle.e, P = plaetze(halleVon(e)); this.ui(); e._licht = true; if (this.mit) { MP.mf.bereit(this); return; }
    if (o && o.w === "lage" && o.luft) { fl.p.set(o.p[0], o.p[1], o.p[2]); fl.q.set(o.q[0], o.q[1], o.q[2], o.q[3]); fl.v.set(o.v[0], o.v[1], o.v[2]); fl.w.set(0, 0, 0); fl.n = o.n; fl.thr = o.thr; fl.flapI = o.flapI; fl.flaps = [0, 0.25, 0.5, 0.75, 1][o.flapI]; fl.gearL = o.gear; fl.gear = o.gear; fl.lk.snap(o.gear); fl.air = true; fl.airT = 10; if (fl.Z) fl.Z.schutzT = 0; fl.camQ.copy(fl.q); fl.hebel(); this.flog = true; this.luftT = 61; fl.pause(true); }
    else if (o && o.w === "lage") { fl.handbrake = true; this.flog = false; }
    else fl.handbrake = true;
    if (f && f.ab) { if (o.w === "lage") this.bruchSetzen(f.ab); else delete f.ab; }
    if (st.wo) { if (!fl.leer) { fl.motorAus = true; fl.n = 0; } fl.fuss.hin(st.wo[0], st.wo[1], st.wo[2]); fl.fuss.cam.yaw = st.wo[2] + 0.9; return; }   /* v0.53: als Co-Pilot ausgestiegen */
    const auswaerts = f && o.w === "lage"; if (st.rein && f) { fl.motorAus = false; return; }
    if (auswaerts && !st.sitz && !st.halle) return;
    if (!fl.leer) { fl.motorAus = true; fl.n = 0; }
    if (st.sitz) { this.tab = st.tab; fl.fuss.setzen(this.halle); fl.fuss.lapT = 0.05; } else { const w = welt(e, P.start.x, P.start.z); fl.fuss.hin(w.x, w.z, (e.a || 0) * DEG - Math.PI / 2 + Math.PI); fl.fuss.cam.yaw = (e.a || 0) * DEG + 0.9; }
  }
  laptop(zu) { const b = this.tab; this.tab = null; return new Laptop(this, { ort: "laptop", zu: zu, tab: b }); }
  /* Tablet im Flugzeug (Taste I): Aufträge, Kerosin, Flugzeug */
  tablet() { if (this.tb) { this.tb.dispose(); return; } if (this.fl.fuss.lap || this.fl.crashed) return; this.tb = new Laptop(this, { ort: "tablet", zu: () => { this.tb = null; } }); this.fl.blockiert = this.fl.fuss.an; }
  gewechselt() { this.uiT = 0; }
  /* am selben Ort neu aufstellen (Hangar anders groß oder belegt): am Laptop bleibt man sitzen */
  neu1() { const Z = this.fl.fuss, o = Z.sitz ? { sitz: true, tab: Z.lap ? Z.lap.tab : "mp" } : Z.an ? { halle: true } : { rein: true }; this.merken(); this.weg = true; this.neuStart(o); }
  neuStart(o) { this.merken(); const app = this.fl.app; laden(app, { nurWeit: 700, titel: this.S.firma, text: t("kfLade"), machen: () => karriereStart(app, o) }); }   /* v0.46: Ladebild nur, wenn es an einen anderen Ort geht */

  // ---------- Speichern ----------
  merken(ohneStore) {
    const fl = this.fl, f = this.f; if (this.weg || this.ende) return; if (f && !fl.leer && fl.p) {
      f.sprit = fl.fuel; this.bruchMerken(); fl.z.speichern(true); const F = airportAt(this.W, fl.p.x, fl.p.z), a = new THREE.Vector3(0, 0, 1).applyQuaternion(fl.q), luft = fl.air && fl.airT > 1;
      if (f.ort.w === "lage" || luft || fl.v.length() > 0.5 || (this.p0 && this.p0.distanceTo(fl.p) > 1.5)) f.ort = { w: "lage", ap: F ? F.ap.id : null, map: this.W.name, p: fl.p.toArray().map((v) => Math.round(v * 100) / 100), hdg: Math.round(Math.atan2(a.x, a.z) * 1e4) / 1e4, luft: luft, gast: f.ort.gast, q: luft ? fl.q.toArray() : undefined, v: luft ? fl.v.toArray() : undefined, n: fl.n, thr: Math.max(0, fl.thr), flapI: fl.flapI, gear: fl.gearL };
    } if (!ohneStore) K.sichern();
  }
  /* Abgebrochene Teile (v0.56): Das beschädigte Flugzeug fliegt weiter. Damit Neuladen nichts repariert, stehen sie im Spielstand (f.ab) und fehlen danach wieder */
  bruchMerken() { const Z = this.fl.Z, L = Z.unfall && !this.fl.crashed ? Z.ev.filter((e) => e.typ === "bruch").map((e) => e.i) : []; if (L.length) this.f.ab = L; else delete this.f.ab; }
  bruchSetzen(L) { const fl = this.fl, Z = fl.Z, an = fl.sndAn; fl.sndAn = false; L.forEach((i) => { const X = Z.teile[i]; if (X && !X.weg && X.art !== "rumpf") Z.abtrennen(X, "last"); }); fl.sndAn = an; }
  /* Zustand aus dem Spielstand ins laufende Flugzeug (nach Wartung am Laptop) */
  zustandNeu() { MP.mf.zurueck(); const z = this.fl.z, s = this.f.z; z.fed = s.fed; z.reif = s.reif; z.brem = s.brem; z.tw = s.tw.slice(); z.tank = s.tank == null ? 100 : s.tank; if (s.pump && s.pump.length === z.pump.length) z.pump = s.pump.slice(); z.heiss.fill(0); Object.keys(z.tl).forEach((k) => { const q = s.tl && s.tl[k]; if (!q) { z.tl[k].v = 100; z.tl[k].f = null; } }); if (!Object.keys(s.tl || {}).length) this.fl.ul.heil(); z.speichern(true); this.fl.zsPanel(true); }
  /* Werte des laufenden Flugs in den Spielstand (vor Anzeige und Wartung) */
  stand() { if (this.f && !this.fl.leer) { this.fl.z.speichern(true); this.f.sprit = this.fl.fuel; } }
  sprit() { MP.mf.zurueck(); this.fl.fuel = this.f.sprit; }
  // ---------- Wo stehe ich? ----------
  flughafen() { const p = this.fl.p; return airportAt(this.W, p.x, p.z); }
  steht() { const fl = this.fl; return !fl.leer && !fl.air && !fl.crashed && fl.v.length() < 0.4; }
  /* Flughafen, auf dessen Parkplatz das Flugzeug steht (oder im eigenen Hangar), sonst null */
  parkt() {
    const fl = this.fl; if (!this.steht()) return null; const F = this.flughafen(); if (!F) return null; const N = fl.atc.nose(), P = [N, fl.p];
    if (F.park.some((p) => P.some((q) => { const x = q.x - p.end.x, z = q.z - p.end.z, along = x * p.u.x + z * p.u.z, lat = x * -p.u.z + z * p.u.x; return along > -Math.max(60, p.road.len + 5) && along < 10 && Math.abs(lat) < p.w / 2 + 4; }))) return F;
    return this.W.objs.hl.some((o) => { const h = halleVon(o.e), q = fl.p, a = (o.e.a || 0) * DEG, dx = q.x - o.e.x, dz = q.z - o.e.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a); return Math.abs(lx) < h.W / 2 && lz < h.stub + 10 && lz > -h.D; }) ? F : null;
  }
  /* Preisfaktor für Reparaturen hier: 1 = eigener Hangar und das Flugzeug passt hinein, sonst 1,25; null = hier gibt es keinen Hangar */
  werkstatt() { const F = this.steht() ? this.flughafen() : null; if (!this.f || this.f.miete || !F || !K.halleAn(this.W, F.ap.id)) return null; return F.ap.id === this.S.hub && K.imHangar(this.f) ? 1 : 1 + K.ECO.fremd; }

  // ---------- Oberfläche ----------
  ui() {
    const R = this.fl.root; R.classList.add("ef-karr"); this.g = el("div", "ef-geld", '<div><small></small><b></b></div><i title="' + t("kfRep") + '"></i>'); R.appendChild(this.g); this.g.querySelector("small").textContent = this.S.firma; this.zeig = this.S.geld;
    this.k = el("div", "ef-auftrag"); R.appendChild(this.k); this.kb = el("button", "ef-gwbtn ef-aufbtn", t("kfAuf") + " <kbd>I</kbd>"); R.appendChild(this.kb); this.kb.addEventListener("click", () => this.tablet());
    this.k.addEventListener("click", (e) => { const b = e.target.closest("[data-kf]"); if (b) this.tat(b.getAttribute("data-kf")); }); this.k.addEventListener("input", (e) => { if (e.target.matches("[data-bei]")) { this.bei = +e.target.value; this.beiText(); } if (e.target.matches("[data-bsw]")) this.bsW = e.target.checked; if (e.target.matches("[data-gra]")) { this.grN = +e.target.value; this.grText(); } });
    this.onGeld = (e) => { if (e.detail.k !== "tagesziel") this.pop(e.detail.e); }; window.addEventListener("ef-geld", this.onGeld); this.konto(1);
    this.p0 = this.fl.p.clone(); this.leiste = el("div", "ef-mpleiste"); this.leiste.hidden = true; R.appendChild(this.leiste); this.leisteTxt(); if (this.vollN) { const n = this.vollN; this.vollN = null; setTimeout(() => this.fl.app.toast(fmt(t("mpBel"), { n: n }), 6000), 400); }
  }
  /* Betrag, der kurz unter dem Konto aufblinkt */
  pop(e) { const d = el("div", "ef-geldd " + (e < 0 ? "ef-schl" : "ef-gut"), (e > 0 ? "+" : "") + K.euro(e)); this.g.appendChild(d); setTimeout(() => d.remove(), 2600); }
  konto(dt) { const z = this.S.geld - (this.tzW || 0); if (Math.abs(z - this.zeig) < 1) this.zeig = z; else this.zeig += (z - this.zeig) * Math.min(1, dt * 5); const s = K.euro(this.zeig); if (s !== this.gTxt) { this.gTxt = s; const b = this.g.querySelector("b"); b.textContent = s; b.classList.toggle("ef-schl", z < 0); } const r = "★ " + K.zahl(this.S.rep, this.S.rep % 1 ? 1 : 0); if (r !== this.rTxt) { this.rTxt = r; this.g.querySelector("i").textContent = r; } }
  name(m) { if (m.vt && !m.vv) return t("gxN"); return (m.art === "pax" ? fmt(t("kfPax"), { n: m.n }) : fmt(t("kfT"), { n: K.zahl(m.t, 1) })) + " · " + (m.vt ? t("gxN") : tl(K.WAREN[m.art][m.w]) + GR.teile(m)); }
  /* v0.66: Regler für den Großauftrag; Beiladung und Personalkosten hängen daran */
  grText() { const m = this.auftrag; if (!m || m.st || this.mit) return; const P = GR.ladeText(this, m), i = this.k.querySelector("[data-bei]"), b = this.k.querySelector(".ef-bsb b"); if (i) { this.beiM = this.beiMax(P.q); this.bei = Math.min(this.bei || 0, this.beiM); i.max = this.beiM; i.value = this.bei; this.beiText(); } if (b) b.textContent = fmt(t("bsBuch"), { e: K.euro(K.serviceKosten(P.q)) }); }
  /* freier Laderaum für Beiladung (kg) */
  beiMax(m) { const c = K.kapazitaet(this.f), platz = Math.min(c.kg - K.kg(m), c.mtow - c.oew - K.kg(m) - this.fl.fuel * 0.8); return Math.max(0, Math.floor(Math.min(platz, K.beiladung(this.W, m.a)) / 50) * 50); }
  beiText() { const b = this.k.querySelector(".ef-beiv"), m = this.auftrag; if (b && m) b.textContent = fmt(t("kfBeiV"), { v: K.zahl(this.bei || 0), m: K.zahl(this.beiM || 0), e: K.euro((this.bei || 0) / 1000 * K.beiPreis(m.km)) }); }
  karte() {
    const m = this.auftrag, fl = this.fl; let key, h, txt = ""; if (this.abr && m) this.abr = null; this.k.classList.toggle("ef-abr", !!this.abr); if (this.abr) { key = "abr" + this.abr.id; h = this.abrHtml(); } else if (!m) { key = "0" + GR.karteKey(); h = '<p class="ef-dim">' + t("kfNone") + "</p>" + GR.karteHtml(this); } else {
      const pk = this.parkt(), F = this.flughafen(), z = m.st < 2 ? m.a : m.b, an = pk && pk.ap.id === z, Zi = K.info(this.W, z), km = Zi ? Math.hypot(Zi.cx - fl.p.x, Zi.cz - fl.p.z) / 1000 : 0, bereit = an && fl.handbrake && fl.thr <= 0.001 && !this.ladeP, pax = m.art === "pax", zf = fl.fuss.an;
      let s = "", b = ""; if (this.ladeP) { const p = this.ladeP.p, q = this.ladeP.raus; s = pax ? fmt(t(q ? "kfOutP" : "kfIngP"), { n: Math.round(m.n * (q ? 1 - p : p)), m: m.n }) : fmt(t(q ? "kfOutF" : "kfIngF"), { n: K.zahl(m.t * (q ? 1 - p : p), 1), m: K.zahl(m.t, 1) }); b = '<div class="ef-kbar"><u style="width:' + Math.round(p * 100) + '%"></u></div>'; }
      else if (bereit && zf) s = t("kfRein"); else if (bereit) { if (m.st < 2) { const P = GR.plan(this, m); b = this.mit ? "" : GR.ladeHtml(P, m); if (pax && !this.mit) { this.beiM = this.beiMax(P.q); this.bei = Math.min(this.bei == null ? 0 : this.bei, this.beiM); b += '<div class="ef-bei"><span>' + t("kfBei") + '</span>' + (this.beiM >= 50 ? '<input type="range" data-bei min="0" max="' + this.beiM + '" step="50" value="' + (this.bei || 0) + '" aria-label="' + t("kfBei") + '"><em class="ef-beiv"></em>' : '<em class="ef-dim">' + t("kfBeiNo") + "</em>") + "</div>" + this.serviceBuch(P.q); } b += '<button class="ef-pri" data-kf="laden">' + t(pax ? "kfLoadP" : "kfLoadF") + "</button>"; } else b = '<button class="ef-pri" data-kf="entladen">' + t(pax ? "kfUnP" : "kfUnF") + "</button>"; }
      else if (an) s = t("kfBrake"); else if (F && F.ap.id === z && !fl.air) s = fmt(t("kfTaxi"), { a: esc(K.apName(this.W, z)) }); else s = fmt(t(m.st < 2 ? "kfToA" : m.umw ? "kfAbS" : "kfToB"), { a: esc(K.apName(this.W, m.a)), b: esc(K.apName(this.W, m.b)), d: K.zahl(km, km < 10 ? 1 : 0) });
      key = [m.id, m.st, bereit, this.ladeP ? Math.round(this.ladeP.p * 100) : "", this.beiM > 0, m.gurt, zf, this.abS > 0, m.umw, this.serviceStand(m), this.S.geld >= K.serviceKosten(GR.plan(this, m).q), GR.karteKey(), m.n, m.t].join("|"); const st = m.st >= 2 ? '<div class="ef-krat"><span></span><i><u></u></i><b></b></div>' : "";
      h = '<div class="ef-kt"><span>' + t("kfAkt") + "</span><span>" + K.zahl(m.km, 1) + " km · +" + K.zahl(K.repKm(m), 1) + " ★</span></div>" + '<header><b>' + esc(K.apName(this.W, m.a)) + " → " + esc(K.apName(this.W, m.b)) + "</b><em" + (m.umw ? ' class="ef-abgs"' : "") + ">" + (m.vt ? "" : K.euro(m.geld)) + '</em></header><p class="ef-dim">' + this.name(m) + (m.bei ? " · +" + K.zahl(m.bei) + " kg" : "") + "</p>" + anspruchHtml(m) + '<p class="ef-ks"></p>' + b + st + (pax && m.st === 2 && !this.ladeP && !zf ? '<button class="ef-gurt" data-kf="gurt" aria-pressed="' + !!m.gurt + '" title="' + t("kfGurtT") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="4.6" r="2.6"/><path d="M7.2 9.2 8 15.4h6l2.8 5.6M4.6 10.4l1.2 8.2h7.4M4.4 14.2l8.4-3"/></svg><span>' + t("kfGurt") + "</span><kbd>U</kbd><b>" + t(m.gurt ? "kfGurtAn" : "kfGurtAus") + "</b></button>" + this.serviceKnopf(m) : "") + (this.ladeP || this.mit || m.umw ? "" : '<button class="ef-abbr' + (this.abS > 0 ? " ef-abja" : "") + '" data-kf="abbr">' + (this.abS > 0 ? fmt(t("kfAbJ"), { p: "−" + (m.st < 2 ? (m.vt ? 0 : 3) : K.UMWEG) }) : t("kfAb")) + "</button>") + GR.karteHtml(this); txt = s;
    }
    if (key !== this.kKey) { this.kKey = key; if (this.k.contains(document.activeElement) && document.activeElement.matches("[data-bei]")) document.activeElement.blur(); this.k.innerHTML = h; this.sTxt = null; this.beiText(); this.grText(); } if (txt !== this.sTxt) { this.sTxt = txt; const q = this.k.querySelector(".ef-ks"); if (q) { q.innerHTML = txt; q.hidden = !txt; } }   /* v0.49.8: Entfernung einzeln ändern, sonst verschwindet eine Taste mitten im Klick */
    GR.karteText(this); if (m && m.bs) this.serviceText(m); if (m && m.st >= 2) { const r = this.k.querySelector(".ef-krat"); if (r) { const v = m.rating, c = v > 75 ? "var(--ef-gut)" : v > 45 ? "var(--ef-acht)" : "var(--ef-gef)", pax = m.art === "pax", T = pax ? t("kfRat") + " " + t(this.stress > 0.75 ? "kfRuhe2" : this.stress > 0.2 ? "kfRuhe1" : "kfRuhe0") : t("kfRatF") + " " + t(this.stress > 0.3 ? "kfRF1" : "kfRF0"); r.children[0].textContent = T; r.querySelector("u").style.cssText = "width:" + v.toFixed(0) + "%;background:" + c; r.children[2].textContent = Math.round(v) + " %"; } }
  }
  // ---------- Laden und Abliefern ----------
  /* Anschnallzeichen (v0.49.8): nur mit Passagieren an Bord. Der Gong kommt beim Ein- und Ausschalten */
  gurt() {
    const m = this.auftrag, fl = this.fl; if (!m || m.art !== "pax" || m.st !== 2 || this.ladeP || this.ende) return false; if (MP.mf.befehl("gurt")) return true; m.gurt = !m.gurt; this.gong(); this.uiT = 0; this.karte(); return true;
  }
  static ladeGong(c) { return KarriereFlug.gong || (KarriereFlug.gong = fetch("eurofly/sounds/anschnallzeichen.mp3" + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).catch(() => { KarriereFlug.gong = null; return null; })); }
  gong() {
    const c = this.fl.sndAn ? audioCtx() : null; if (!c) return; KarriereFlug.ladeGong(c).then((buf) => { if (!buf || this.weg) return; if (this.gs) try { this.gs.stop(); } catch (e) {} const s = this.gs = c.createBufferSource(), g = c.createGain(); s.buffer = buf; g.gain.value = this.fl.camMode === 1 ? 0.6 : 0.42; s.connect(g); g.connect(masterOut(c)); s.start(); });
  }
  tat(a) {
    if (a === "abbr") { this.abbruch(); return; } if (a === "gurt") { this.gurt(); return; } if (a === "abrzu") { this.abr = null; this.uiT = 0; this.karte(); return; } if (this.mit) { MP.mf.sende({ k: "bef", n: "tat", v: a }); return; }
    const m = this.S.auftrag, fl = this.fl; if (!m || this.ladeP) return; if (a === "service") { if (m.bs && m.st === 2) { m.bsX = m.bsX ? 0 : 1; this.uiT = 0; this.karte(); } return; } const pk = this.parkt(); if (!pk || !fl.handbrake) return;
    if (a === "laden" && m.st === 0 && pk.ap.id === m.a) { { const P = GR.plan(this, m); if (m.vt && !P.vv) { fl.app.toast(t("gxNull"), 4000); return; } GR.einladen(m, P); } m.bei = m.art === "pax" ? Math.min(this.bei || 0, this.beiMax(m)) : 0; if (m.bei) { this.S.bei[m.a].v -= m.bei; } m.bsV = m.art === "pax" && this.bsW && this.S.geld >= K.serviceKosten(m) ? 1 : 0; m.st = 1; this.ladeP = { p: 0, dauer: clamp(m.art === "pax" ? m.n * 0.13 : m.t * 0.6, LADE_MIN, 20), raus: false }; if (!fl.doorZ && (fl.P.tueren || []).length) fl.tueren(); }
    else if (a === "entladen" && m.st === 2 && pk.ap.id === m.b) { m.st = 3; this.ladeP = { p: 0, dauer: clamp(m.art === "pax" ? m.n * 0.1 : m.t * 0.5, LADE_MIN, 16), raus: true }; if (!fl.doorZ && (fl.P.tueren || []).length) fl.tueren(); }
    this.uiT = 0; this.karte();
  }
  /* v0.64: Auftrag abbrechen (zweimal drücken). Ohne Ladung ist er sofort weg, mit Ladung geht es zum nächsten Flughafen */
  abbruch() {
    const m = this.S.auftrag; if (!m || this.mit || this.ladeP || m.umw) return; if (!(this.abS > 0)) { this.abS = 5; this.uiT = 0; this.karte(); return; } this.abS = 0;
    if (m.st >= 2) this.umleiten(); else { const r = this.S.rep; K.abbrechen(this.W); this.bei = 0; this.fl.app.toast(fmt(t("kfAb0"), { p: K.zahl(this.S.rep - r, 1) }), 5000); } this.uiT = 0; this.kKey = null; this.karte(); this.mpListe();
  }
  umleiten() { const p = this.fl.p, F = K.ausweichen(this.W, p.x, p.z); if (!F) return; const m = this.S.auftrag; m.bsX = 1; this.kKey = null; this.uiT = 0; this.merken(); this.fl.app.toast(fmt(t("kfAbZ"), { b: F.ap.name.trim() }), 7000); }
  umgeleitet() {
    const S = this.S, m = S.auftrag, A = K.apName(this.W, m.a) + " → " + K.apName(this.W, m.b); S.auftrag = null; const sv = m.bs ? Math.round(m.bsE || 0) : 0; if (sv) K.buchen("service", sv, A); this.abr = { id: Date.now(), m: m, umw: true, bo: 0, r: m.rating, hl: K.heil(m), bei: 0, sv: sv, gb: (m.geb || []).slice(), lv: m.lv || 0, le: m.le || 0 }; K.gebAbrechnen(m, this.W);
    const d = K.ruf(-K.UMWEG); this.abr.d = d; this.fl.app.toast(fmt(t("kfAb0"), { p: K.zahl(d, 1) }), 6000); this.bei = 0; this.kKey = null; this.merken();
  }
  ladung(p) { const m = this.S.auftrag, d = this.fl.d; if (m.art === "pax") { d.pax = Math.round(m.n * p); d.cargo = Math.round((m.bei || 0) * p); } else d.cargo = Math.round(m.t * 1000 * p); }
  laden(dt) {
    const L = this.ladeP, m = this.S.auftrag, fl = this.fl; if (!L) return; if (!m) { this.ladeP = null; return; } if (!fl.handbrake || !this.steht()) { if (L.raus) { m.st = 2; this.ladung(1); } else { m.st = 0; if (m.bei && this.S.bei[m.a]) this.S.bei[m.a].v += m.bei; m.bei = 0; GR.zurueck(m); this.ladung(0); } this.ladeP = null; return; }
    L.p = Math.min(1, L.p + dt / L.dauer); this.ladung(L.raus ? 1 - L.p : L.p); if (L.p < 1) return; this.ladeP = null; if (fl.doorZ) fl.tueren(); fl.Z.insassen();
    if (!L.raus) { m.st = 2; if (m.bsV) { m.bsV = 0; m.bs = 1; m.bsK = K.serviceKosten(m); m.bsE = 0; m.bsT = 0; m.bsP = 0; m.bsS = []; m.bsH = 0; m.bsG = 0; K.buchen("personal", -m.bsK, K.apName(this.W, m.a) + " → " + K.apName(this.W, m.b)); } this.bsW = false; m.gurt = false; m.rating = 100; this.stress = 0; this.ung = 0; this.merken(); return; } this.abliefern();
  }
  abliefern() {
    if (this.S.auftrag.umw) { this.umgeleitet(); return; }
    const ruf1 = this.S.rep >= 100;   /* v0.77: vor der Änderung durch diesen Auftrag */
    const S = this.S, m = S.auftrag, f = this.f, pax = m.art === "pax", r = m.rating, hl = K.heil(m), bo = pax ? (r >= 85 ? 1.05 : r < 40 ? 0.85 : 1) : hl >= 100 ? 1 + K.WARE.bonus : hl / 100,   /* v0.61: Fracht wird nach dem heilen Anteil bezahlt */ A = K.apName(this.W, m.a) + " → " + K.apName(this.W, m.b); let e = m.geld * bo; const mi = 0; S.auftrag = null;
    if (e) K.buchen("auftrag", e, A); const rb = ruf1 && r >= 50 ? Math.round(m.geld * bo * K.ECO.ruf100) : 0; if (rb) { K.buchen("ruf100", rb, A); e += rb; } const vg = GR.abliefern(this.W, m); if (m.bei) { const b = m.bei / 1000 * K.beiPreis(m.km); K.buchen("beiladung", b, K.zahl(m.bei) + " kg"); e += b; }
    { const id = Date.now(), bei = m.bei ? m.bei / 1000 * K.beiPreis(m.km) : 0, sv = m.bs ? Math.round(m.bsE || 0) : 0, gb = (m.geb || []).slice(); if (sv) K.buchen("service", sv, A); this.abr = { id: id, m: m, bo: bo, r: r, hl: hl, bei: bei, sv: sv, gb: gb, lv: m.lv || 0, le: m.le || 0, vg: vg, rb: rb }; K.gebAbrechnen(m, this.W); }
    const l = K.lohn(m, r), d = K.ruf(l.km + l.plus + l.ab), zus = !pax ? (hl >= 100 ? fmt(t("kfHeil"), { e: K.euro(m.geld * K.WARE.bonus) }) : fmt(t("kfBruch"), { e: K.euro(m.geld * (1 - hl / 100)) })) + (l.ab ? " · " + t("kfBeschF") : "") : l.plus ? t("kfOhne") : l.ab ? t("kfBesch") : ""; S.stat.fluege++; S.stat.km += m.km; if (pax) { S.stat.pax += m.n; TZ.zaehlen("pax", m.n, this); if (m.bei) { S.stat.t += m.bei / 1000; TZ.zaehlen("t", m.bei / 1000, this); } } else { S.stat.t += m.t; TZ.zaehlen("t", m.t, this); } if (Math.round(r) >= 100) TZ.zaehlen("perf", 1, this); S.letzt = { t: Date.now(), a: m.a, b: m.b, e: Math.round(e - mi), r: Math.round(r), d: d };
    this.fl.app.toast((vg ? (vg.fertig ? GR.fertigText(this.W, vg) : GR.flugText(vg)) + (m.vt ? "" : " · ") : "") + (m.vt ? "" : fmt(t("kfDone"), { e: K.euro(e - mi) })) + " · " + fmt(t(pax ? "kfDone2" : "kfDoneF"), { r: Math.round(r), p: (d >= 0 ? "+" : "") + K.zahl(d, 1) }) + (zus ? " · " + zus : ""), 8000); MP.mf.lohn(m, e + (vg ? vg.ant : 0), r, l.km + l.plus + l.ab); this.bei = 0; this.kKey = null; this.merken();
  }
  // ---------- Landegebühr und Go-around (v0.61.1, von landung.js) ----------
  gebText(f) { return K.euro(K.landeGeb(f)); }
  gelandet(f) { if (this.mit) return; const e = K.gebuehr(this.W, f, "l"); setTimeout(() => { if (!this.weg) this.fl.app.toast(fmt(t("gbL"), { a: f.ap.name.trim(), e: K.euro(e) }), 5000); }, 2600); }
  durchgestartet(f) { if (this.mit) return; const m = this.S.auftrag, e = K.gebuehr(this.W, f, "g"); this.fl.app.toast(fmt(t(m ? "gbG" : "gbG0"), { a: f.ap.name.trim(), e: K.euro(e) }), 6000); }
  abgeflogen() { if (this.abr) { this.abr = null; this.uiT = 0; } }
  // ---------- Board-Service (v0.61.1) ----------
  serviceBuch(m) { const k = K.serviceKosten(m), geht = this.S.geld >= k; if (!geht) this.bsW = false; return '<label class="ef-bsb"><input type="checkbox" data-bsw' + (this.bsW ? " checked" : "") + (geht ? "" : " disabled") + "><span><b>" + fmt(t("bsBuch"), { e: K.euro(k) }) + "</b><em>" + fmt(t("bsBuchT"), { m: Math.ceil(K.serviceLohnt(m)) }) + "</em></span></label>"; }
  /* 0 nicht gebucht, 1 aus, 2 wartet (Anschnallzeichen an oder am Boden), 3 verkauft */
  serviceStand(m) { const fl = this.fl; return !m || !m.bs || m.st !== 2 ? 0 : m.bsX ? 1 : m.gurt || !fl.air || fl.airT < 10 || fl.crashed ? 2 : 3; }
  serviceKnopf(m) { const s = this.serviceStand(m); return '<button class="ef-gurt ef-bsk ef-bs' + s + '" data-kf="service"' + (s ? ' aria-pressed="' + (s > 1) + '"' : ' aria-disabled="true"') + ' title="' + t(s ? "bsJa" : "bsNein") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8 3v3M12 3v3"/></svg><span>' + t("bsN") + "</span><b>" + (s ? t(["", "bsAus", "bsWart", "bsAn"][s]) : "–") + "</b></button>" + (s ? '<div class="ef-bsl"><b></b><span></span><em></em></div>' : ""); }
  serviceText(m) { const q = this.k.querySelector(".ef-bsl"); if (!q) return; const e = Math.round(m.bsE || 0), x = [fmt(t("bsLive"), { e: K.euro(e) }), fmt(t("bsPers"), { e: K.euro(-m.bsK) }), m.bsL ? "+" + K.euro(m.bsL[0]) + " " + tl(K.SNACKS[m.bsL[1]] || K.SNACKS[0]) : ""], s = x.join("|"); if (q._t === s) return; q._t = s; [0, 1, 2].forEach((i) => { q.children[i].textContent = x[i]; }); q.classList.toggle("ef-plus", e >= m.bsK); }
  serviceTick(dt) {
    const m = this.S.auftrag; if (!m || this.mit || this.serviceStand(m) !== 3 || this.stress > 0.75) return; m.bsT = (m.bsT || 0) + dt / 60; m.bsP = (m.bsP || 0) + K.serviceRate(m, m.bsT) * dt / 60; if (this.bsN == null) this.bsN = 8 + Math.random() * 8; if ((this.bsN -= dt) > 0) return;
    this.bsN = 9 + Math.random() * 13; const e = Math.round(m.bsP * (0.7 + Math.random() * 0.55) / 10) * 10; if (e < 10) return; m.bsP -= e; m.bsE = (m.bsE || 0) + e; m.bsL = [e, Math.floor(Math.random() * K.SNACKS.length)];
  }
  /* v0.65: ein Gast wurde von Hand bedient. q = { i: Sitz, a: Sorte, e: Betrag }. Das Geld kommt zu den Einnahmen des Fluges, beim Halter des Flugzeugs; der Mitspieler erfährt nur, wer schon bedient ist */
  handVerkauf(q) { const m = this.auftrag; if (!this.handMerken(m, q)) return; MP.mf.sende({ k: "sv", i: q.i, a: q.a, e: q.e }); m.bsE = (m.bsE || 0) + q.e; m.bsH = (m.bsH || 0) + q.e; m.bsG = (m.bsG || 0) + 1; this.uiT = 0; }
  handMerken(m, q) { if (!m || !m.bs || m.st !== 2) return false; const L = m.bsS || (m.bsS = []), k = q.i * 3 + q.a; if (L.includes(k)) return false; L.push(k); return true; }
  handRein(q) { const m = this.auftrag, i = q.i | 0, a = clamp(q.a | 0, 0, 2); if (!this.handMerken(m, { i: i, a: a }) || this.mit) return; const e = clamp(Math.round(+q.e) || 0, 0, 400 + K.handBonus(m, 1e3, 3).b * 2); m.bsE = (m.bsE || 0) + e; m.bsH = (m.bsH || 0) + e; m.bsG = (m.bsG || 0) + 1; this.uiT = 0; }
  /* verbrauchtes Kerosin dieses Auftrags zum zuletzt bezahlten Preis (nur für die Abrechnung) */
  spritTick() { const m = this.S.auftrag, v = this.fl.fuel, a = this.lvF; this.lvF = v; if (!m || this.mit || a == null || !(v < a) || a - v > 50) return; const L = this.S.kero.last, p = L.length ? L[L.length - 1].p : K.ECO.kerosin; m.lv = (m.lv || 0) + a - v; m.le = (m.le || 0) + (a - v) * p; }
  // ---------- Flugabrechnung (v0.61.1) ----------
  abrHtml() {
    const q = this.abr, m = q.m, pax = m.art === "pax", nm = (i) => esc(K.apName(this.W, i)), d = Math.round(m.geld * (q.bo - 1)), E = q.umw || m.vt ? [] : [[t("fabAuf"), m.vw ? m.g0 : m.geld]], A = []; if (m.vw && !q.umw) E.push([fmt(t("gxAbrL"), { n: m.vw }), m.geld - m.g0]); if (q.vg && q.vg.fertig) E.push([t("gxAbrF"), q.vg.geld]); if (d > 0) E.push([t(pax ? "fabBon" : "fabBonF"), d]); if (q.rb) E.push([t("fabRuf"), q.rb]); if (q.bei) E.push([t("fabBei") + " (" + K.zahl(m.bei) + " kg)", q.bei]); if (q.sv) { const h = Math.min(q.sv, Math.round(m.bsH || 0)); if (q.sv > h) E.push([t("bsN"), q.sv - h]); if (h) E.push([m.bsG === 1 ? t("svHand1") : fmt(t("svHand"), { n: m.bsG || 0 }), h]); }
    if (d < 0 && !q.umw) A.push([pax ? t("fabAb") : fmt(t("fabAbF"), { r: q.hl }), d]); q.gb.forEach((g) => A.push([fmt(t(g.k === "g" ? "fabGa" : "fabLd"), { a: nm(g.a) }), -g.e, g.k === "g"])); if (m.bs) A.push([t("fabPers"), -m.bsK]); if (q.lv >= 1) A.push([fmt(t("fabKe"), { l: K.zahl(q.lv) }), -q.le]);
    const sum = (L) => L.reduce((a, x) => a + Math.round(x[1]), 0), se = sum(E), sa = sum(A), g = se + sa, jetzt = g + (m.bs ? m.bsK : 0) + (q.lv >= 1 ? Math.round(q.le) : 0), Z = (L, ti, su, c) => "<h4><span>" + ti + '</span><b class="' + c + '">' + K.euro(su) + "</b></h4>" + L.map((x) => "<div" + (x[2] ? ' class="ef-abga"' : "") + "><span>" + x[0] + "</span><b>" + (x[1] > 0 ? "+" : "") + K.euro(x[1]) + "</b></div>").join("");
    return '<div class="ef-kt"><span>' + t("fabT") + "</span><span>" + Math.round(q.r) + " % · ★ " + K.zahl(this.S.rep, this.S.rep % 1 ? 1 : 0) + "</span></div><header><b>" + nm(m.a) + " → " + nm(m.b) + '</b></header><p class="ef-dim">' + this.name(m) + "</p>" + (q.umw ? '<p class="ef-anz ef-anhoch">' + fmt(t("kfAbK"), { p: K.zahl(q.d, 1) }) + "</p>" : "") + '<div class="ef-abl">' + Z(E, t("fabE"), se, "ef-gut") + Z(A, t("fabA"), sa, "ef-schl") + '</div>' + (q.vg ? '<p class="ef-gut ef-abgr">' + GR.flugText(q.vg) + "</p>" : "") + '<div class="ef-absum"><span>' + t(g < 0 ? "fabSumN" : "fabSum") + '</span><b class="' + (g < 0 ? "ef-schl" : "ef-gut") + '">' + K.euro(g) + '</b></div><p class="ef-dim">' + fmt(t(m.bs ? "fabVor" : "fabVor0"), { e: K.euro(jetzt) }) + '</p><button class="ef-pri" data-kf="abrzu">' + t("fabZu") + "</button>";
  }
  /* Wie ruhig ist der Flug? Kurze Manöver bauen nur Unruhe auf (stress), erst wenn sie anhält, sinkt die Bewertung – und mit der Zeit schneller (ung) */
  bewerten(dt) {
    const m = this.auftrag, fl = this.fl; if (!m || m.st !== 2 || this.ladeP || fl.crashed || dt <= 0) return; if (MP.mf.folgt()) { this.v0 = null; return; } const v0 = this.v0 || (this.v0 = fl.v.clone()), a = fl.v.clone().sub(v0).multiplyScalar(1 / dt); v0.copy(fl.v); const A = this.aS || (this.aS = new THREE.Vector3()); a.clampLength(0, 60); A.lerp(a, Math.min(1, dt / 0.25)); const pax = m.art === "pax", G = pax && m.gurt ? GURT.an : GURT.aus, Q = K.regeln(m), tol = Q.tol;
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(fl.q), g = A.clone(); g.y += 9.81; const gN = g.dot(u) / 9.81, gF = g.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(fl.q)) / 9.81, gQ = Math.abs(g.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(fl.q))) / 9.81; let x = 0;   /* gN = nach unten in den Sitz, gF = nach vorn (Start darf kräftig sein), gQ = seitlich */
    if (fl.air) { const bank = Math.abs(fl.bank) / DEG, ga = fl.gamma / DEG, ni = fl.pitchA / DEG; x += Math.max(0, bank - G.bank * tol) / 22 + Math.max(0, -ga - G.sink * tol) / 5 + Math.max(0, ni - G.hoch * tol) / 10 + Math.max(0, -ni - G.runter * tol) / 7; } x += Math.max(0, gN - G.gMax) / 0.45 + Math.max(0, G.gMin - gN) / 0.35 + Math.max(0, gQ - G.seit) / 0.25 + Math.max(0, -gF - G.brems) / 0.3 + Math.max(0, gF - G.schub) / 0.4; x = Math.min(x, 3) * G.f * (Q.f < 1 ? Q.f : 1);   /* Q (v0.61): Ansprüche der Gäste, Empfindlichkeit der Ware */
    this.stress += (Math.min(1.6, x) - this.stress) * Math.min(1, dt / (x > this.stress ? 3.2 : 6)); const s = Math.max(0, this.stress - G.frei); this.ung = clamp(this.ung + (s > 0 ? s * dt / 45 : -dt / 240), 0, 1.5); if (s > 0) m.rating = Math.max(0, m.rating - s * (1.1 + this.ung * 2.2) * Math.max(1, Q.f) * dt);
  }
  /* harte Landung kostet sofort etwas (aus flight.js tdAuswerten) */
  aufsetzen(sink) { const m = this.auftrag; if (m && m.st === 2) { const Q = K.regeln(m), k = Math.max(0, sink - Q.sink - (m.gurt ? 0.5 : 0)), a = Math.min(60, (k * k * 3.2 + k * 3) * Q.hart); m.rating = Math.max(0, m.rating - a); if (m.art !== "pax" && a >= 0.5) setTimeout(() => { if (!this.weg) this.fl.app.toast(fmt(t("kfKaputt"), { r: K.heil(m) }), 5000); }, 2300); } }

  // ---------- Absturz ----------
  unfallTick(dt) {
    /* v0.56: Abgerechnet wird erst, wenn der Flug wirklich vorbei ist: Rumpf zerstört, oder ein beschädigtes Flugzeug steht am Boden. Vorher lief die Uhr ab dem ersten abgebrochenen Teil,
       und nach 80 s kam der Absturzbericht mitten in der Luft */
    const fl = this.fl, Z = fl.Z; if (!this.ende) { if (!(fl.crashed || (Z.unfall && Z.halt)) || fl.leer) return; this.ende = { t: 0, n: 0, s: null }; if (MP.mf.halter && MP.mf.da) this.mitN = MP.mf.name(); if (this.tb) this.tb.dispose(); } const E = this.ende, s = Z.summe(); if (E.te == null) E.te = !!(this.tech || fl.z.fed <= 0); E.t += dt; E.n -= dt;
    if (E.n <= 0) { E.n = 1; const R = Z.rumpf, F = this.flughafen(); if (this.mit) { const u = MP.mf.urteil; this.S.offen = { co: MP.mf.name(), frei: u ? u.fr : 0, flz: this.fl.d.name, s: u ? u.s : { n: s.n, tot: s.tot, schw: s.schw, leicht: s.leicht }, total: u ? u.total : !!(Z.zerstoert || s.tot > 0 || Z.sb.an || Z.explN), wo: F ? F.ap.name.trim() : "" }; } else this.S.offen = { mit: this.mitN, tech: E.te, s: { n: s.n, tot: s.tot, schw: s.schw, leicht: s.leicht }, total: !!(Z.zerstoert || s.tot > 0 || Z.sb.an || Z.explN || Z.wp.sinkt || Z.wp.weg || Z.nass || R.some((X) => X.weg || X.getrennt || X.hp < 0.6) || Z.teile.some((X) => X.weg && X.art !== "bein")), teil: clamp(Z.teile.reduce((a, X) => a + (X.weg ? 1 : 1 - clamp(X.hp, 0, 1)), 0) / Math.max(1, Z.teile.length) * 3, 0, 1), wo: F ? F.ap.name.trim() : "" }; K.sichern(); }
    const fertig = (Z.halt && (s.drin === 0 || E.t > 40) && E.t > 5) || (E.t > 80 && (Z.halt || fl.v.length() < 4)) || E.t > 240; if (fertig && E.z == null) E.z = 8; if (E.z != null) { E.z -= dt; const b = fl.root.querySelector("[data-kend]"); if (b) b.textContent = fmt(t("kfEndS"), { s: Math.max(0, Math.ceil(E.z)) }); if (E.z <= 0) this.abrechnen(); }
  }
  abrechnen() { if (this.weg) return; this.weg = true; if (this.mit) { const u = MP.mf.urteil, o = this.S.offen; if (u && o) { o.s = u.s; o.total = u.total; o.frei = u.fr; } MP.mf.schluss(); } const app = this.fl.app; setTimeout(() => karriereStart(app, { sitz: true, tab: "bericht" }), 0); }

  // ---------- jedes Bild ----------
  /* Mietzeit (v0.45): Hinweise, Überziehen nur mit laufendem Auftrag oder in der Luft, sonst Rückgabe */
  mietTick(dt) {
    const f = this.f, S = this.S; if (!f || !f.miete || this.ende || this.weg) return; const r = K.mietRest(f), m = Math.ceil(r / 6e4); if (r > 0) { this.mW = this.mW == null ? 99 : this.mW; const g = m <= 2 ? 2 : m <= 10 ? 10 : 99; if (g < this.mW) { this.mW = g; this.fl.app.toast(fmt(t("kfMBald"), { m: m }), 8000); } if (m > 10) this.mW = 99; return; }
    if (S.auftrag || (!this.fl.leer && (this.fl.air || !this.steht()))) { if (!f.mUe) { f.mUe = 0; if (this.mW !== -1) { this.mW = -1; this.fl.app.toast(t("kfMUe"), 9000); } } f.mUe += dt; if (f.mUe > 300) K.ueberzogen(f); return; }
    const n = K.typ(f.typ).name; if (this.tb) this.tb.dispose(); this.merken(); const mE = K.mietEnde(f); if (mE == null) return; this.weg = true; const app = this.fl.app; setTimeout(() => { karriereStart(app, { halle: true }); app.toast(fmt(t("kfMAus"), { n: n }) + " " + (mE > 0 ? "+" : "") + K.euro(mE), 9000); }, 0);
  }
  update(dt) {
    if (this.abS > 0 && (this.abS -= dt) <= 0) this.uiT = 0;   /* Rückfrage „Wirklich abbrechen?“ verfällt nach 5 s */
    GR.tick(this, this.fl.paused); MP.tick(dt); const fl = this.fl, f = this.f, dt0 = fl.paused ? 0 : Math.min(dt, 0.1); this.konto(dt); if (dt0 > 0 && f && !fl.leer) {
      if (!this.ende && !fl.crashed && !fl.Z.unfall) this.tech = fl.z.technik(fl.fuel <= 0);   /* v0.67: hat vor dem Unfall die Technik versagt? */
      this.unfallTick(dt0); if (this.ende) { this.k.hidden = true; return; } this.laden(dt0); this.bewerten(dt0); this.serviceTick(dt0); this.spritTick();
      if (fl.air && fl.airT > 4 && !this.flog) { this.flog = true; f.st++; } if (!fl.air) { this.bodT = (this.bodT || 0) + dt0; if (this.flog && this.bodT > 3) { this.flog = false; f.ld++; if (this.luftT > 60) { K.zyklus(f); TZ.zaehlen("land", 1, this); const F = this.flughafen(); if (F) { const n = F.ap.name.trim(), a = this.S.stat.ap || (this.S.stat.ap = {}); a[n] = (a[n] || 0) + 1; } } this.luftT = 0; } } else this.bodT = 0; if (this.flog) f.h += dt0 / 3600; if (fl.air) this.luftT = (this.luftT || 0) + dt0;   /* Flight Cycle erst ab 1 min in der Luft, ein Hüpfer zählt nicht */
      if (fl.air) { const km = Math.hypot(fl.v.x, fl.v.z) * dt0 / 1000; this.S.stat.kmF += km; this.kmT = (this.kmT || 0) + km; } if (this.stF != null && fl.fuel < this.stF && this.stF - fl.fuel < 50) this.S.stat.l += this.stF - fl.fuel; this.stF = fl.fuel; if (this.kmT > 0.25) { TZ.zaehlen("km", this.kmT, this); this.kmT = 0; }   /* v0.77 */
      if ((this.saveT += dt0) > 5) { this.saveT = 0; this.merken(); }
    }
    if (this.mit && dt0 > 0 && MP.mf.an) { if (MP.mf.wrack) this.unfallTick(dt0); if (this.ende) { this.k.hidden = true; return; } this.bewerten(dt0); }   /* v0.53: Co-Pilot */
    if (dt0 > 0) this.S.stat.sek += dt0; this.mietTick(dt0); if (this.weg) return;
    if ((this.uiT -= dt) <= 0) { this.uiT = 0.25; { const s = this.S.firma + (f && f.nm ? " · " + f.nm : "") + (f && f.miete ? " · " + fmt(t("kfMR"), { z: K.stdText(K.mietRest(f)) }) : ""); if (s !== this.fTxt) { this.fTxt = s; this.g.querySelector("small").textContent = s; } } const zeigen = !fl.leer && !fl.fuss.lap && (!fl.fuss.an || !!this.auftrag || !!this.abr);   /* v0.49.9: läuft ein Auftrag, steht das Fenster auch zu Fuß da */ this.k.hidden = !zeigen; if (zeigen) this.karte(); const mA = this.auftrag, Zi = mA ? (mA.st < 2 ? mA.a : mA.b) : null; fl.atc.dots.childNodes.forEach((b) => { const q = this.W.apInfo[+b.getAttribute("data-i")]; b.classList.toggle("ef-ziel", !!q && q.ap.id === Zi); }); }
  }
  warnungen(W) { if (this.f) K.faellig(this.f).forEach((c) => W.push("<b class='ef-wamber'>" + fmt(t("kfCheck"), { c: c }) + "</b>")); if (this.f && K.pflicht(this.f).length) W.push("<b class='ef-wamber'>" + t("kfPfl") + "</b>"); }
  dispose() { this.merken(); this.weg = true; MP.abKF(this); if (this.tb) this.tb.dispose(); document.removeEventListener("visibilitychange", this.onHide); window.removeEventListener("pagehide", this.onZu); window.removeEventListener("ef-geld", this.onGeld); }
}
void HG;
