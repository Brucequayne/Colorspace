// ===== flight.js · Testflug: Flugzeug auf der Testfläche, Steuerung, Hebel, HUD mit künstlichem Horizont (seit v0.1) =====
// Flugmodell bewusst einfach („gefühlt echt“, keine Strömungssimulation). Alle Werte aus flugzeug.js (Noahs Specs):
//  · Auftrieb L = ½ · ρ · v² · Flügelfläche · c(α) (seit v0.12; ρ = Luftdichte der Höhe, siehe flugzeug.js atmo). c(α) = (α + 2°) / 10°,
//    über dem Abriss-Winkel fällt c ab (Strömungsabriss). Klappen erhöhen c, Luftbremsen senken c.
//  · Widerstand: parasitär kD · σ · v² (seit v0.12: vmax gilt mit vollem Schub in 11 km Höhe), dazu Klappen/Luftbremsen/Fahrwerk in %,
//    induzierter Widerstand = Auftrieb · c · 0,06 (Gleitzahl ≈ 16 bei c = 1). Seitliches Rutschen wird schnell ausgeglichen.
//  · Drehung: Ruder geben Drehraten vor (Roll-/Nick-/Gierrate), die Ruder-Trägheit glättet sie; Wirkung wächst mit (v / 0,85 vr)².
//    Lässt man den Knüppel los, hält das Flugzeug Bahnwinkel und Querneigung (bis 33°) wie ein Fly-by-Wire-Airliner.
//  · Fahrwerk: jedes Bein ist eine Feder (Härte, Federweg) mit hydraulischer Dämpfung (Ausfedern × rebound), Kräfte am Rad erzeugen
//    echte Drehmomente am Rumpf (Trägheit aus Länge/Spannweite) – daher das Einfedern, Nicken und Wanken beim Rollen und Aufsetzen.
//    Reifen haften quer, Bremsen mit Anti-Skid (nie über den Grip), Bugradlenkung je nach Tempo.
// Koordinaten: Körper x = links, y = oben, z = vorne (wie im Modell). Drehraten w im Körper-System.
import { tastenHtml } from "ef/tasten.js";   /* v0.47 */
import { laden } from "ef/ladebild.js"; import { flugzeugBild } from "ef/flugbild.js";   /* v0.46 */
import * as THREE from "three";
import { t, addTexts, L2, fmt, clamp, lerp, el, PR, DEG, store, KEYS, edKnoepfe } from "ef/core.js";
import { gewichtHtml, UEBER_MAX } from "ef/gewichtui.js";   // Gewichts-Übersicht (seit v0.14)
import { gewicht, zuladung, startStrecke, PAX_KG, aktuellesFlugzeug, KEROSIN, normPlane, widerstandK, atmo, schubFaktor, verbrauchFaktor, wellenWiderstand, auftriebK, RHO0 } from "ef/flugzeug.js";
import { TYPEN } from "ef/road.js";
import { Atc } from "ef/atc.js";   // Flughafen im Flug (seit v0.16)
import { JetSound, audioCtx, jetOf, masterOut, setVolume } from "ef/jetsound.js";   // Triebwerk-Sound (seit v0.11)
import { Abdruecke } from "ef/abdruecke.js"; import { grafikHtml, grafikKlick } from "ef/grafik.js";   /* v0.67 */
import { Zustand, zustandHtml, zustandWarnungen, triebwerkNamen, SINK_CRASH, HEISS_W, HEISS_P } from "ef/zustand.js";   // Zustand und Verschleiß (seit v0.18)
import { Contrails, ctStaerke } from "ef/contrail.js";   /* Kondensstreifen (seit v0.25.6) */
import { halleVon, lokal, strahl } from "ef/hangar.js";
import { Bahnlichter } from "ef/bahnlichter.js";   /* Pistenlichter, PAPI (v0.56) */
import { Innenraum } from "ef/innenraum.js";   /* Kabine, Cockpit, freie Kamera (v0.64) */
import { LiveryBild } from "ef/livery.js"; import { liveryFuer } from "ef/liveryui.js";   /* eigene Lackierungen (v0.64) */
import { Zuschauer, STUMM } from "ef/zuschauen.js";   /* Mitspielern zuschauen (v0.56) */
import { Recorder, Replay } from "ef/replay.js";   /* Replay-Editor (seit v0.26) */
import { WolkenEditor } from "ef/wolkenui.js"; import { Regen } from "ef/regen.js";   /* v0.70 */
import { StyleEditor } from "ef/styleui.js";   /* Style Editor (seit v0.26) */
import { Wind, WindUI } from "ef/wind.js";   /* Wind (seit v0.28) */
import { StartWahl, gewaehlterStart } from "ef/startwahl.js";   /* Flughafen und Startbahn wählen (v0.37) */
import { WetterUI } from "ef/wetter.js";   /* Wetter (v0.37) */
import { Landewache } from "ef/landung.js"; import { MausSteuer } from "ef/maus.js"; import { HandyLenkrad } from "ef/handy.js";   /* v0.74 */   /* v0.61.1 */
import { Wetterlauf } from "ef/wetterlauf.js";   /* Wetter ändert sich von selbst (v0.61) */
import { Blinklichter } from "ef/blinklicht.js"; import { Tuerblick } from "ef/tuerblick.js";   /* v0.77 */
import { ZeitUI } from "ef/zeit.js";   /* Tageszeit (v0.40.1) */
import { Wirbel, ReifenRauch, Kondens } from "ef/effekte.js";   /* Wirbelschleppen, Reifenrauch (seit v0.28) */
import { Ueberlast } from "ef/ueberlast.js";   /* Schaden durch zu hohes Tempo (v0.39.4) */
import { FlugSchatten } from "ef/flugschatten.js";   /* scharfer Flugzeugschatten (seit v0.28) */
import { MP } from "ef/multiplayer.js";   /* Zusammen spielen (v0.52) */
import { Minimap } from "ef/minimap.js";   /* Karte (seit v0.28) */
import { BOGIE_LUFT } from "ef/planemesh.js";
import { verschiebbar, platzieren } from "ef/popup.js";
import { tuerStand, tuerStellen, tuerDauer } from "ef/fenster.js";
import { LukenLauf, istLuke } from "ef/luken.js"; import { ZuFuss } from "ef/zufuss.js"; import { KarriereFlug } from "ef/karriereflug.js"; import { inHalle } from "ef/laptop.js";   /* zu Fuß, Karriere (v0.43) */
import { Zerstoerung } from "ef/zerstoerung.js";   /* Schadensmodell: Bruch, Trümmer, Feuer, Opfer (v0.35) */   /* Türen (seit v0.30) */   // frei verschiebbare Fenster (seit v0.18)
import { istProp, propParams, propOffset, flugzeugAusModell, rumpfGanz, beinStellen, anzahlTriebwerke, alleTriebwerke, fluegelFlaeche } from "ef/planemesh.js";

addTexts({
  apBtn: L2("✈ Autopilot", "✈ Autopilot"), apTitle: L2("Autopilot", "Autopilot"), apSpd: L2("Geschwindigkeit (IAS)", "Speed (IAS)"), apHdg: L2("Kurs", "Heading"), apAlt: L2("Flughöhe", "Altitude"),
  apOnT: L2("Autopilot AN (Y)", "Autopilot ON (Y)"), apOffT: L2("Autopilot AUS (Y)", "Autopilot OFF (Y)"), apOffMan: L2("Autopilot AUS (Steuereingabe)", "Autopilot OFF (manual input)"),
  apSt0: L2("AUS", "OFF"), apSt1: L2("BEREIT – schaltet sich in der Luft zu", "ARMED – engages once airborne"), apSt2: L2("AKTIV", "ACTIVE"), apTog: L2("Alles (Y)", "All (Y)"),
  apTeilT: L2("Autopilot hält", "Autopilot holds"), apAusT: L2("Autopilot: {n} AUS, du steuerst", "Autopilot: {n} OFF, you have control"), apN1: L2("Tempo", "speed"), apN2: L2("Kurs", "heading"), apN4: L2("Höhe", "altitude"), apAn: L2("AN", "ON"), apAu: L2("AUS", "OFF"),
  apLahm: L2("Autopilot: zu langsam zum Steigen, gib Schub", "Autopilot: too slow to climb, add thrust"), apLahmK: L2("Zu langsam, holt erst Fahrt", "Too slow, gaining speed first"), apMinT: L2("Mindesttempo {v} km/h", "Minimum speed {v} km/h"),
  apKuehl: L2("Triebwerke kühlen ab, Schub höchstens 93 % N1 (noch {s} s)", "Engines cooling down, thrust limited to 93 % N1 ({s} s left)"),
  apHint: L2("Werte eintippen oder mit den Pfeilen ändern. Jeder Teil lässt sich einzeln einschalten, Y schaltet alles ein oder aus. Steuerst du selbst, geht nur der passende Teil aus: Nase = Höhe, Rollen = Kurs, Schub = Tempo.", "Type values or use the arrows. Each part can be switched on its own, Y switches everything on or off. If you take over, only the matching part switches off: nose = altitude, roll = heading, thrust = speed."),
  fPfd1: L2("Fluganzeige: Fenster (K)", "Flight display: window (K)"), fPfd2: L2("Fluganzeige: durchsichtig (K)", "Flight display: see-through (K)"), fPfd3: L2("Fluganzeige: aus (K)", "Flight display: off (K)"),
  volT: L2("Lautstärke", "Volume"),
  fThr: L2("Schub", "Thrust"), fFlaps: L2("Klappen", "Flaps"), fSb: L2("Luftbr.", "Airbrake"), fSbArmT: L2("Störklappen scharf (ARM): öffnen beim Aufsetzen ganz", "Speedbrake armed (ARM): opens fully at touchdown"), fGear: L2("Fahrwerk", "Gear"), fUp: L2("UP", "UP"), fDn: L2("DOWN", "DOWN"),
  fDoorOpen: L2("Türen öffnen (T)", "Opening doors (T)"), fDoorClose: L2("Türen schließen (T)", "Closing doors (T)"), fDoorNone: L2("Dieses Flugzeug hat keine Türen", "This aircraft has no doors"), fDoorMove: L2("Türen nur im Stand", "Doors only when stopped"),
  fFuel: L2("Kerosin", "Fuel"), fStall: L2("STALL", "STALL"), fBrk: L2("BREMSEN", "BRAKES"), fHand: L2("PARKBREMSE", "PARKING BRAKE"), fHandOn: L2("Parkbremse AN (P)", "Parking brake ON (P)"), fHandOff: L2("Parkbremse AUS", "Parking brake OFF"), fGearUnsafe: L2("FAHRWERK!", "GEAR!"),
  fCrash: L2("Absturz", "Crash"), fCrashT: L2("R = neu starten · Esc = Menü", "R = restart · Esc = menu"), fHard: L2("Harte Landung ({v} m/s)", "Hard landing ({v} m/s)"), fLand: L2("Aufgesetzt mit {v} m/s", "Touchdown at {v} m/s"),
  fEmpty: L2("Tank leer – Triebwerke aus", "Out of fuel – engines off"), fGearFix: L2("Festes Fahrwerk, fährt nicht ein", "Fixed landing gear, doesn't retract"), fGearWow: L2("Fahrwerk lässt sich am Boden nicht einfahren.", "The gear can't retract on the ground."),
  fSaveMenu: L2("Speichern und Hauptmenü", "Save and main menu"), fHalle: L2("Zum nächsten Hangar (Test)", "To the nearest hangar (test)"),
  fRestartAp: L2("An anderem Flughafen starten …", "Start at another airport …"), fPause: L2("Pause", "Paused"), fGo: L2("Weiterfliegen", "Continue"), fRestart: L2("Neu starten", "Restart"), fPlanes: L2("Flugzeug-Ersteller", "Aircraft creator"), fEditor: L2("Map-Editor", "Map editor"), fMenu: L2("Hauptmenü", "Main menu"),
  fRevArm: L2("REV ARMED", "REV ARMED"), fRev: L2("REV", "REV"), fCamPlane: L2("Kamera: dreht mit dem Flugzeug (J)", "Camera: turns with the aircraft (J)"), fCamWorld: L2("Kamera: bleibt starr an den Welt-Achsen (J)", "Camera: fixed to the world axes (J)"),
  fCamCockpit: L2("Im Cockpit schaut die Kamera immer mit dem Flugzeug. J gilt für die Verfolger-Kamera.", "In the cockpit the camera always turns with the aircraft. J applies to the chase camera."), fSndOn: L2("Triebwerk-Sound an (M)", "Engine sound on (M)"), fSndOff: L2("Triebwerk-Sound aus (M)", "Engine sound off (M)"),
  fWeich: L2("WEICHER BODEN", "SOFT GROUND"), fSink: L2("EINGESUNKEN · VIEL SCHUB NÖTIG", "SUNK IN · NEEDS A LOT OF THRUST"), fFest: L2("STECKT FEST", "STUCK"),
  fFestT: L2("Das Flugzeug steckt im weichen Boden fest: Die Triebwerke sind zu schwach für dieses Gewicht. Leichter machen (⚖ Gewicht) oder neu starten (R).", "The aircraft is stuck in soft ground: the engines are too weak for this weight. Make it lighter (⚖ Weight) or restart (R)."),
  fRange: L2("Reichweite", "Range"), fUeber: L2("ÜBER MTOW · LANGER STARTLAUF", "OVER MTOW · LONG TAKE-OFF RUN"), fGw: L2("⚖ Gewicht", "⚖ Weight"), fGwFuel: L2("Kerosin", "Fuel"), fGwPax: L2("Passagiere", "Passengers"), fGwCargo: L2("Fracht", "Cargo"),
  fGwKarr: L2("In der Karriere: Tanken und Beladen am Parkplatz (I).", "In the career: fuel and load at a stand (I)."), fGwLock: L2("Laden und Tanken nur im Stand am Boden.", "Loading and fuelling only when stopped on the ground."), fGwTitle: L2("Gewicht", "Weight"), fCamC: L2("Verfolger", "Chase"), fCamK: L2("Cockpit", "Cockpit"), fN1: L2("N1", "N1"), fVs: L2("V/S", "V/S"), fGs: L2("GS", "GS"), fOvsp: L2("OVERSPEED", "OVERSPEED")
});

const PAX_START = 85;
const N1_VOLL = 1.05, RASTE = 0.94;   // v0.39.1: Hebel ganz vorn = N1 105 % (Startleistung), 99 % bleiben 99 %; Raste für die Steigleistung
const SB_ARM = 0.84, SB_HUB = 0.72, sbVon = (x) => (x > 0.92 ? 0 : x > 0.76 ? -1 : clamp(Math.round((1 - x / SB_HUB) * 4) / 4, 0.25, 1));   // v0.74: Störklappen-Hebel: oben eingefahren, darunter ARM (−1 = scharf), dann 25–100 %
const REV_Z = 0.2;   // Schubhebel: unterste 20 % der Schiene = Umkehrschub
const G = 9.81, FLAP_POS = [0, 0.25, 0.5, 0.75, 1], FLAP_TXT = ["0", "1", "2", "3", "F"], SUB = 8;
const v3 = () => new THREE.Vector3();

/* Grenzen des Autopiloten (v0.62): Steigen und Sinken in m/s, steilster Bahnwinkel in rad, halt = Vielfaches des Abrisstempos, unter dem er die Nase senkt, tempo = kleinstes Tempo, das er selbst hält */
const AP = { steig: 12, sink: 9, winkel: 0.09, halt: 1.27, tempo: 1.42 };
export class Flight {
  constructor(app, opts) {
    this.app = app; this.world = app.world; this.eng = app.engine; this.opts = opts || {}; this.inp = app.input;
    this.d = normPlane(this.opts.planeDef || aktuellesFlugzeug()); this.leer = !!this.opts.leer; this.motorAus = false;   /* v0.43: leer = kein Flugzeug da (Karriere ohne eigenes), motorAus = Triebwerke abgestellt, solange man ausgestiegen ist */
    if (!this.opts.planeDef && this.d.seats > 0) this.d.pax = Math.min(PAX_START, this.d.seats);   /* v0.39.1: jeder Flug beginnt mit 85 Passagieren (Testflug aus dem Creator: Zahl von dort), im Flug über ⚖ Gewicht änderbar */
    this.mdl0 = this.d.mdl; this.d.mdl = rumpfGanz(this.d.mdl);   /* v0.44: Rumpfteile gehören im Flug zum Rumpf (Schaden, Verformung, Wasser) */
    this.nEng = Math.max(1, anzahlTriebwerke(this.d.mdl)); this.lkI = []; (this.d.mdl.parts || []).forEach((q, i) => { if (istLuke(q)) this.lkI[i] = this.lkI.filter((x) => x != null).length; }); this.lk = new LukenLauf((this.d.mdl.parts || []).filter(istLuke));   /* Fahrwerksklappen (v0.45) */
    const P = flugzeugAusModell(this.d, this.eng.renderer); this.lack = new LiveryBild(P); this.lack.setze(this.livery()); this.P = P; this.M = P.M; this.eng.scene.add(P.group); this.rec = new Recorder(P.legs.length, this.lk.L.length); this.simT = 0;
    // Rest-Szene: weite Sicht für die 24-km-Fläche, Kamera-Nahbereich größer (Tiefenpuffer)
    this.envAlt = Object.assign({}, this.world.env); this.world.setEnv({ view: Math.max(this.world.env.view || 0, 16000), fog: Math.min(this.world.env.fog == null ? 30 : this.world.env.fog, 18) });
    this.nearAlt = this.eng.camera.near; this.eng.camera.near = 0.8; this.eng.camera.updateProjectionMatrix();
    this.world.veg.setDist && this.world.veg.setDist(Math.max(100, app.settings.grass || 100));
    const L = this.M.L, S = this.M.span, m0 = this.d.mass;
    this.Iref = [Math.pow(0.28 * L, 2), Math.pow(0.3 * (L + S) / 2, 2), Math.pow(0.22 * S, 2)];   // Trägheit je kg: Nicken (x), Gieren (y), Rollen (z)
    this.hull = this.huellPunkte();
    this.engX = alleTriebwerke(this.d.mdl).map((e) => e.p[0] - this.M.cg[0]);   /* Seitenlage je Triebwerk (x = links) für Namen 1L/1R/2L/2R und das Giermoment bei ungleicher Leistung */
    this.z = new Zustand(this.d.name, triebwerkNamen(this.engX), this.opts.zustand);
    this.ctLoc = istProp(this.d.mdl) ? [] : alleTriebwerke(this.d.mdl).map((e) => new THREE.Vector3(e.p[0] - this.M.cg[0], e.p[1] - this.M.cg[1], e.p[2] - this.M.cg[2] - (this.M.engR || 1) * 2.2));   /* Auslass je Triebwerk (hinter der Gondel) */
    this.ct = new Contrails(this.eng.scene, this.eng); this.ctPos = this.ctLoc.map(() => new THREE.Vector3());
    // Seit v0.12: Auftrieb aus der Flügelfläche (Grundriss); Bezugs-Geschwindigkeit = Tempo, bei dem voll beladen c = 1 (α 8°) trägt
    this.S = fluegelFlaeche(this.d.mdl); this.vrRef = Math.sqrt((this.d.mtow || this.d.mass + this.d.tank * KEROSIN) * G / auftriebK(this.d, this.S, RHO0));
    this.kD0 = widerstandK(this.d, this.nEng); this.atm = atmo(0); this.mach = 0; this.lps = 0; this.quiet = [];
    this.camRef = (app.settings.camRef === "welt") ? "welt" : "flug"; this.camPF = 0;   /* J (seit v0.11): Kamera dreht mit dem Flugzeug („flug“) oder bleibt an den Welt-Achsen („welt“) */
    this.camMode = 0; this.camDist = this.camDist0 = Math.max(17, L * 1.25 + S * 0.25); this.nahM = [S / 2 + 1, L * 0.3 + 2, L * 0.15 + 2, L * 0.6 + 2]; this.look = { yaw: 0, pitch: 0, drag: null }; this.pan = { x: 0, y: 0 }; this.camQ = new THREE.Quaternion();
    this.tmp = {}; this.paused = false;
    this.sndAn = app.settings.efSnd !== false; this.tonStart();
    this.wind = new Wind(app); this.windV = v3(); this.windS = v3(); this.windB = v3(); this.Vair = 0; this.aUp = 0;   /* Wind (v0.28): windV am Flugzeug, windB in Bodennähe (für Rauch) */
    this.wb = new Wirbel(this.eng.scene, this.eng); this.rauch = new ReifenRauch(this.eng.scene, this.eng); this.jet = !istProp(this.d.mdl); this.kond = new Kondens(this.eng.scene, this.eng, this.d.mdl, this.M.cg);
    this.Z = new Zerstoerung(this);   /* v0.35: zerlegt das Netz in Bauteile – vor dem Flugzeugschatten, der die Netze einsammelt */
    this.ul = new Ueberlast(this);
    this.fs = new FlugSchatten(this.eng, P.group, Math.max(L, S)); this.fs.scan();
    {   /* Flügelspitzen (Körper-Koordinaten, Hinterkante) für die Wirbelschleppen; Radstand für die Bodenlenkung (v0.28) */
      const wp = this.d.mdl.wing.p, xm = wp.reduce((q, a) => Math.max(q, a[0]), 0), tp = wp.filter((a) => a[0] >= xm - 0.15), cg = this.M.cg;
      const ty = tp.reduce((q, a) => q + a[1], 0) / Math.max(1, tp.length), tz = tp.reduce((q, a) => Math.min(q, a[2]), 1e9);
      this.tipX = xm; this.tipLoc = [new THREE.Vector3(xm - cg[0], ty - cg[1], tz - cg[2]), new THREE.Vector3(-xm - cg[0], ty - cg[1], tz - cg[2])]; this.tipW = [v3(), v3()];
      const nl = P.legs.filter((l) => l.nose), ml = P.legs.filter((l) => !l.nose); this.radstand = nl.length && ml.length ? Math.max(1, nl[0].A[2] - ml.reduce((q, l) => q + l.A[2], 0) / ml.length) : 10;
    }
    this.buildUI(); this.windUI = new WindUI(this); this.wetter = new WetterUI(this); this.regen = new Regen(this.eng, { ton: () => (this.sndAn && !this.paused ? 1 : 0), dumpf: () => (this.camMode === 1 ? 1 : 0) }); this.wind.lauf = this.lauf = new Wetterlauf(this); this.zeit = new ZeitUI(this); this.ms = new MausSteuer(this); this.handy = new HandyLenkrad(this); this.wache = new Landewache(this); this.mm = new Minimap(this); this.atc = new Atc(this); this.bl = new Bahnlichter(this); if (this.opts.karriere) this.karriere = new KarriereFlug(this, this.opts); this.abd = new Abdruecke(this); this.reset();
    this.fuss = new ZuFuss(this, { look: this.opts.karriere ? this.karriere.S.look : app.settings.efLook }); this.inn = new Innenraum(this); this.blk = new Blinklichter(this.P); this.tbl = new Tuerblick(this); this.inn.re.appendChild(this.fuss.bl); if (this.karriere) this.karriere.bereit(); if (this.opts.halle) inHalle(this, this.opts.halle);
    const c = this.eng.renderer.domElement;
    this.onDown = (e) => { if (this.rp && this.rp.down(e)) return; if (this.zs) { this.zs.down(e); return; } if (this.inn && !(this.fuss && this.fuss.an) && this.inn.down(e)) return; if (this.fuss && this.fuss.an) { if (document.pointerLockElement !== e.target) this.look.drag = { x: e.clientX, y: e.clientY, fuss: true }; return; } if (e.button === 2 || e.button === 1) { this.look.drag = { x: e.clientX, y: e.clientY, pan: e.button === 1 }; e.preventDefault(); try { e.target.setPointerCapture(e.pointerId); } catch (er) {} } };
    this.onMouseDown = (e) => { if (e.button === 1) e.preventDefault(); };   /* Mausrad-Klick: kein Autoscroll-Symbol des Browsers (v0.27.2) */
    this.onMove = (e) => { if (this.rp && this.rp.drag) { this.rp.move(e); return; } if (this.zs) { if (this.zs.drag) this.zs.move(e); return; } if (this.fuss && this.fuss.an && this.fuss.maus(e)) return; if (this.inn && !(this.fuss && this.fuss.an) && this.inn.move(e)) return; const d = this.look.drag; if (!d) return; if (d.fuss) { this.fuss.drehen(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; return; } if (d.pan) { const k = this.camMode === 1 ? 0.012 : this.camDist * 0.0014, P = this.pan, mx = this.camMode === 1 ? 4 : this.camDist * 2.5; P.x = clamp(P.x - (e.clientX - d.x) * k, -mx, mx); P.y = clamp(P.y + (e.clientY - d.y) * k, -mx, mx); d.x = e.clientX; d.y = e.clientY; return; } this.look.yaw -= (e.clientX - d.x) * 0.006; this.look.pitch = clamp(this.look.pitch + (e.clientY - d.y) * 0.004, this.camMode === 1 ? -1.2 : -1.3, this.camMode === 1 ? 1.2 : 1.3); d.x = e.clientX; d.y = e.clientY; this.look.t = 0; };
    this.onUp = () => { if (this.rp) this.rp.up(); if (this.zs) this.zs.up(); if (this.look.drag) this.look.drag = null; if (this.inn) this.inn.up(); };
    this.onWheel = (e) => { e.preventDefault(); if (this.rp) { this.rp.wheel(e); return; } if (this.zs) { this.zs.wheel(e); return; } if (this.fuss && this.fuss.an) { this.fuss.rad(e.deltaY); return; } if (this.inn && this.inn.rad(e.deltaY)) return; this.camDist = clamp(this.camDist * Math.exp(e.deltaY * 0.001), 8, 400); };
    this.onCtx = (e) => e.preventDefault();
    c.addEventListener("pointerdown", this.onDown); c.addEventListener("mousedown", this.onMouseDown); c.addEventListener("auxclick", this.onMouseDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); c.addEventListener("wheel", this.onWheel, { passive: false }); c.addEventListener("contextmenu", this.onCtx);
  }
  /* v0.64: Livery dieses Flugzeugs (als Co-Pilot die des Halters); livNeu nach dem Umlackieren am Laptop */
  livery() { if (this.leer) return null; if (this.opts.karriere && MP.mf.mit) { const A = MP.leute.get(MP.mf.von); return A && A.liv || null; } return liveryFuer(this.app, this.d, !!this.opts.karriere); }
  livNeu() { this.lack.setze(this.livery()); if (this.inn) this.inn.farbenNeu(); if (MP.an) MP.livSenden(); }
  // Punkte des Rumpfs, die den Boden nicht berühren dürfen (Körper-Koordinaten relativ zum Schwerpunkt)
  huellPunkte() {
    const M = this.M, cg = M.cg, b = M.body, w = M.wing, out = [];
    const add = (x, y, z) => out.push(new THREE.Vector3(x - cg[0], y - cg[1], z - cg[2]));
    const ym = (b.y0 + b.y1) / 2;
    add(0, ym, b.z1); add(0, ym, b.z0); add(0, b.y0, cg[2]); add(0, b.y0, b.z1 - (b.z1 - b.z0) * 0.2); add(0, b.y0, b.z0 + (b.z1 - b.z0) * 0.15);
    add(w.W / 2, w.y0, (w.z0 + w.z1) / 2); add(-w.W / 2, w.y0, (w.z0 + w.z1) / 2);
    const h = M.htail; if (h) { add(h.W / 2, h.y0, (h.z0 + h.z1) / 2); add(-h.W / 2, h.y0, (h.z0 + h.z1) / 2); add(0, Math.min(h.y0, b.y0 + 1), h.z0); }
    const md = this.d.mdl, prop = istProp(md), pr = propParams(md), po = propOffset(md);
    alleTriebwerke(md).forEach((e) => { if (!prop || pr.gondel) add(e.p[0], e.p[1] - M.engR, e.p[2]); if (prop) add(e.p[0], e.p[1] - pr.d / 2, e.p[2] + po[2]); });   /* Propeller-Spitze unten: Bodenberührung */
    return out;
  }
  // Startplatz: Anfang der breitesten Straße (Landebahn), sonst Mitte der Map
  startPlatz() {
    if (this.karriere) return this.karriere.platz(); if (this.platzH) return this.platzH;   /* Karriere: eigener Platz; platzH = im Hangar (freier Flug) */
    const G2 = gewaehlterStart(this.world, this.app.settings.efStart); if (G2) return G2;   /* gewählter Flughafen (v0.37) */
    let best = null; (this.world.roads || []).forEach((r) => { const ps = r.pts || []; if (ps.length < 2) return; const TYr = r.typ && TYPEN[r.typ], w = (TYr ? r.tyW() + (TYr.mark === "piste" ? 1000 : 0) : ps[0].w) || 0; if (!best || w > best.w) best = { w: w, a: ps[0], b: ps[1] }; });
    if (best && best.w >= 20) { const dx = best.b.x - best.a.x, dz = best.b.z - best.a.z, L = Math.hypot(dx, dz) || 1; return { x: best.a.x + dx / L * 60, z: best.a.z + dz / L * 60, hdg: Math.atan2(dx, dz) }; }
    return { x: 0, z: 0, hdg: 0 };
  }
  reset() {
    if ((this.crashed || (this.Z && this.Z.unfall)) && this.z && !this.karriere) this.z.wartung();   /* nach einem Absturz gibt es ein neues Flugzeug (v0.18) */
    if (this.ul) this.ul.reset(); if (this.Z) this.Z.reset(); if (this.abd) this.abd.einbauen();
    this.td = null; this.konds = []; this.sumpf = 0; this.sumpfAn = false; this.ruderY = 0; if (this.rille) this.rille.length = 0; if (this.legs) this.legs.forEach((S) => { S.tief = 0; S.ein = 0; S.rl = null; }); this.bodenK = 0; this.spur = null; if (this.windS) this.windS.set(0, 0, 0); if (this.kond) this.kond.clear();
    const s = this.startPlatz(), g = this.world.ground(s.x, s.z, {});
    this.p = new THREE.Vector3(s.x, g.h + this.M.cg[1] - 0.05, s.z); this.v = v3(); this.w = v3();
    this.q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.hdg); this.camQ.copy(this.q);
    {   /* v0.52: auf schrägen Parkplätzen so hoch beginnen, dass kein Rad im Boden steckt (sonst schleudern die Federn das Flugzeug hoch) */
      const w = v3(); this.P.legs.forEach((L) => { w.set(L.A[0], L.A[1] - L.Lr - L.R, L.A[2]).applyQuaternion(this.q); const h = this.world.ground(s.x + w.x, s.z + w.z, {}).h; this.p.y = Math.max(this.p.y, h - w.y - 0.05); });
    }
    this.thr = 0; this.revOk = false; this.revDep = 0; this.alleRaeder = true; this.n = 0; this.flapI = 0; this.flaps = 0; this.sbL = 0; this.sb = 0; this.sbA = false; this.sbFl = false; this.gearL = 1; this.gear = 1; this.lk.snap(1); this.brakes = 0; this.handbrake = false; this.doorZ = false; this.doorT = 0;
    this.fuel = this.karriere && this.karriere.f ? this.karriere.f.sprit : this.fuelSet != null ? this.fuelSet : this.d.tank * clamp(this.d.fuelStart, 1, 100) / 100; this.crashed = false; this.air = false; this.airT = 0; this.hold = null; if (!this.ap) this.ap = { m: 0, sm: 0, spd: 400, hdg: 0, alt: 1000, get on() { return this.m > 0; }, set on(v) { this.m = v ? 7 : 0; }, get set() { return this.sm === 7; }, set set(v) { this.sm = v ? 7 : 0; } };   /* v0.61.1: m = was der Autopilot hält (1 Tempo, 2 Kurs, 4 Höhe), sm = wo schon ein Wert gesetzt ist; on und set = alles */
    if (this.wache) this.wache.neu(); this.ap.on = false; this.yIn = 0; this.rIn = 0; this.pIn = 0;
    this.legs = this.P.legs.map(() => ({ c: 0, cd: 0, on: false, spin: 0, steer: 0 }));
    if (this.ct) this.ct.clear(); if (this.rec) this.rec.clear(); if (this.wb) this.wb.clear(); if (this.rauch) this.rauch.clear(); if (this.mm) this.mm.track.length = 0; this.root.querySelector(".ef-crash").hidden = true; this.P.group.visible = true; if (this.atc) this.atc.reset();
    for (let i = 0; i < 240; i++) this.schritt(1 / 240, { pitch: 0, roll: 0, yaw: 0, brake: 1 });   // einfedern lassen
    if (this.Z) { this.Z.ruhig = false; this.Z.unfall = false; this.Z.schutzT = 4; }   /* v0.47: vier Sekunden Schutz nach dem Erscheinen */
    this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.sinkMax = 0; this.hebel(); if (this.leer) this.P.group.visible = false;
  }
  get masse() { return this.d.mass + zuladung(this.d) + this.fuel * KEROSIN; }   /* Leergewicht + Zuladung + Kerosin (wird beim Verbrennen leichter) */
  // ---------- Physik ----------
  schritt(dt, ctl) {
    const d = this.d, Z = this.Z, m = this.masse - Z.mWeg, q = this.q, p = this.p, v = this.v, w = this.w, T = this.tmp;   /* v0.35: abgerissene Teile fehlen in der Masse */
    const f = (T.f || (T.f = v3())).set(0, 0, 1).applyQuaternion(q), u = (T.u || (T.u = v3())).set(0, 1, 0).applyQuaternion(q), l = (T.l || (T.l = v3())).set(1, 0, 0).applyQuaternion(q);
    const F = (T.F || (T.F = v3())).set(0, -m * G, 0), tq = (T.tq || (T.tq = v3())).set(0, 0, 0);   // Kraft (Welt), Drehmoment (Welt)
    if (Z.mWeg) tq.add((T.gz || (T.gz = v3())).copy(Z.mrWeg).applyQuaternion(q).cross((T.gG || (T.gG = v3())).set(0, G, 0)));   /* v0.35: Schwerpunkt wandert, wenn Teile fehlen */
    /* v0.28: Luft-Geschwindigkeit = Flugzeug minus Wind (Auftrieb, Widerstand, Anstellwinkel, Ruderwirkung); Boden und Räder rechnen mit v */
    const va = (T.va || (T.va = v3())).copy(v).sub(this.windV), Vg = v.length();
    const V = va.length(), vmax = d.vmax / 3.6, A = this.atm = atmo(p.y), M = this.mach = V / A.a, Veq = V * Math.sqrt(A.sigma), vr = this.vrRef;   /* Höhe über 0 m = Meereshöhe der Map */
    this.Vair = V;
    // Triebwerke
    const idle = d.idle / 100, thrMax = d.thrust * 1000 * this.nEng;
    // Umkehrschub (seit v0.11): Hebel unter Leerlauf = scharf („REV ARMED“); die Klappen fahren erst aus, wenn alle Räder Boden haben.
    // Danach bleibt die Umkehr draußen, bis der Hebel wieder auf Leerlauf oder darüber steht. Schub erst bei ganz ausgefahrener Umkehr.
    const revT = Math.max(0.2, d.revTime || 1.8);
    if (this.thr < 0 && (this.revDep > 0 || this.alleRaeder)) this.revDep = Math.min(1, this.revDep + dt / revT); else if (this.thr >= 0) this.revDep = Math.max(0, this.revDep - dt / revT);
    const want = this.fuel > 0 && !this.crashed && !this.nass && !this.motorAus ? (this.thr >= 0 ? (this.thr > 0.9999 ? (N1_VOLL - idle) / (1 - idle) : this.thr) * (this.revDep > 0.02 ? 0 : 1) : this.revDep > 0.97 ? -this.thr : 0) : 0;
    this.n += clamp(want - this.n, -dt / (d.spool * 0.7), dt / d.spool);
    const thrust = this.fuel > 0 && !this.crashed && !this.nass && !this.motorAus ? thrMax * (idle + (1 - idle) * this.n) * schubFaktor(A.sigma, M) : 0;   /* dünnere Luft = weniger Schub */
    this.lps = this.fuel > 0 && !this.crashed && !this.nass && !this.motorAus ? (d.burnIdle + (d.burn - d.burnIdle) * this.n) / 3600 * this.nEng * verbrauchFaktor(A.sigma, M) : 0;
    if (this.fuel > 0) { const l = this.lps * dt; this.fuel = Math.max(0, this.fuel - l - this.z.leck(d.tank) * dt); this.z.verbrauch(l, d.tank); }   /* v0.67: Tank und Pumpen verschleißen, ein schlechter Tank leckt */
    const Fb = thrust * (1 - this.revDep * (1 + (d.revThrust == null ? 40 : d.revThrust) / 100)), Zs = this.z, sm = Zs.schubMittel();   /* Triebwerkszustand (v0.18): ausgefallene/schwache Triebwerke schieben weniger */
    F.addScaledVector(f, Fb * sm);
    for (let i = 0; i < this.nEng; i++) { const dv = Zs.schub(i) - sm; if (dv !== 0 && this.engX[i]) tq.add((T.te || (T.te = v3())).crossVectors((T.tl || (T.tl = v3())).copy(l).multiplyScalar(this.engX[i]), (T.tf || (T.tf = v3())).copy(f).multiplyScalar(Fb / this.nEng * dv))); }   /* ungleicher Schub dreht das Flugzeug */
    // Klappen, Luftbremsen, Fahrwerk (bewegen sich mit ihrer Zeit)
    this.flaps += clamp(FLAP_POS[this.flapI] - this.flaps, -dt / d.flapTime, dt / d.flapTime);
    this.sbScharf(); this.sb += clamp(this.sbL - this.sb, -dt / 1.2, dt / 1.2);
    if (!this.lk.schritt(dt, this.gearL, this.gear)) this.gear += clamp(this.gearL - this.gear, -dt / d.gearTime, dt / d.gearTime);   /* v0.45: erst die Fahrwerksklappen, dann das Fahrwerk */
    if (this.P.tueren && this.P.tueren.length) { const Tm = this.doorMax || (this.doorMax = Math.max.apply(null, this.P.tueren.map((T) => tuerDauer(T.D)))); this.doorT = clamp((this.doorT || 0) + (this.doorZ ? dt : -dt), 0, Tm); }   /* Türen (v0.30) */
    /* v0.39.4: klemmen oder fehlen Teile, wirken Klappen, Luftbremsen und Fahrwerk nur anteilig (ueberlast.js) */
    const UL = this.ul, dfk = UL.def, kF = dfk ? UL.eff("flap") : this.flaps, kB = dfk ? UL.eff("brake") : this.sb, kG = dfk ? UL.eff("bein") : this.gear;
    // Luft
    /* v0.28.1: Stehen alle Räder am Boden, halten die Reifen seitlich fest: Seitenwind, Seitenböen und Turbulenz schieben das Flugzeug dann nicht seitlich
       und drehen es nicht in den Wind. Seitlich zählt dann nur die Bewegung über Grund (wie vor v0.28); Auftrieb und Widerstand rechnen weiter mit der Luft. */
    /* v0.37: Beim Abheben und Aufsetzen reicht ein Hauptrad am Boden, damit der Wind nicht schiebt; danach baut sich der Seitenwind in 3 s weich auf */
    const allOn = this.legs.some((S, i) => S.on && !this.P.legs[i].nose); this.bodenK = allOn ? 0 : Math.min(1, (this.bodenK == null ? 1 : this.bodenK) + dt / 3);
    const vf = va.dot(f), vu = va.dot(u), vl = v.dot(l) - this.windS.dot(l) * this.bodenK * this.reiseK(Veq / vr);   /* windS = träger Wind (1,5 s): ein großes Flugzeug zuckt nicht bei jeder Bö zur Seite */
    const alpha = V > 2 ? Math.atan2(-vu, Math.max(0.5, vf)) / DEG : 0, beta = V > 2 ? Math.atan2(vl, Math.max(0.5, Math.abs(vf))) : 0;
    const st = d.stall - kF * 1.5;
    let c = (alpha + 2) / 10;
    if (alpha > st) c = (st + 2) / 10 * Math.max(0.4, 1 - (alpha - st) / 14); else if (alpha < -st) c = (-st + 2) / 10 * Math.max(0.4, 1 - (-st - alpha) / 14);
    c *= (1 + kF * d.flapLift / 100) * (1 - kB * d.brakeLift / 100);
    this.vsE = Math.sqrt(m * G / Math.max(1, auftriebK(d, this.S, RHO0) * (st + 2) / 10 * (1 + kF * d.flapLift / 100) * (1 - kB * d.brakeLift / 100) * Math.max(0.3, 1 - Z.flWeg)));   /* Abrisstempo (m/s, angezeigt) mit jetzigem Gewicht und Klappen (v0.62) */
    this.alpha = alpha; this.cl = c;
    this.nA = 0;   /* Auftrieb in Vielfachen des Gewichts (für die Flügelbiegung, v0.21) */
    if (V > 1) {
      const K = auftriebK(d, this.S, A.rho), Lf = K * V * V * c, Lm = Lf * (1 - Z.flWeg) * (this.crashed ? 0.25 : 1); this.nA = Lm / (m * G);   /* v0.35: fehlende Flügelstücke tragen nicht */
      const vh = (T.vh || (T.vh = v3())).copy(va).multiplyScalar(1 / V), ld = (T.ld || (T.ld = v3())).crossVectors(vh, l); if (ld.lengthSq() > 1e-6) ld.normalize();
      F.addScaledVector(ld, Lm);
      if (Z.flWeg) tq.add((T.lz || (T.lz = v3())).copy(Z.alWeg).applyQuaternion(q).cross((T.lz2 || (T.lz2 = v3())).copy(ld).multiplyScalar(-Lf)));   /* auf der Seite mit dem fehlenden Stück fehlt Auftrieb → Rollen */
      const kD = this.kD0 * A.sigma * wellenWiderstand(M), Dp = kD * V * V * (1 + kF * d.flapDrag / 100 + kB * d.brakeDrag / 100 + kG * d.gearDrag / 100 + 0.0035 * alpha * alpha), Di = Math.abs(Lm * c) * 0.06;
      F.addScaledVector(vh, -(Dp + Di));
      F.addScaledVector(l, -vl * m * 0.28 * clamp(Veq / vr, 0, 1.4));   // seitliches Rutschen ausgleichen
    }
    // Lage
    const bank = Math.atan2(l.y, u.y), pitchA = Math.asin(clamp(f.y, -1, 1)), gamma = Vg > 5 ? Math.asin(clamp(v.y / Vg, -1, 1)) : pitchA;
    this.bank = bank; this.pitchA = pitchA; this.gamma = gamma;
    // Fahrwerk und Boden
    if (this.td) this.td.age += dt; this.legHit = false;
    let onG = 0; const kStop = d.kMain * 1000 * 30;
    this.P.legs.forEach((Lg, i) => {
      const S = this.legs[i], was = S.on; S.on = false; if (!was) S.airT = (S.airT || 0) + dt;
      const nose = Lg.nose, k = (nose ? d.kNose : d.kMain) * 1000, cD = (nose ? d.cNose : d.cMain) * 1000 * this.z.dampf(), trav = nose ? d.travelNose : d.travelMain;
      if (Z.gearLeg(i) < 0.98) { S.c = 0; S.cd = 0; S.tief = 0; S.ein = 0; return; }   /* v0.35: klemmendes oder abgerissenes Bein */
      const A = (T["A" + i] || (T["A" + i] = v3())).set(Lg.A[0], Lg.A[1], Lg.A[2]).applyQuaternion(q).add(p);
      const gr = this.world.ground(A.x, A.z, T.g || (T.g = {}), A.y), n = (T.n || (T.n = v3())).set(gr.n ? gr.n.x : 0, gr.n ? gr.n.y : 1, gr.n ? gr.n.z : 0);
      const dn = u.dot(n); if (dn < 0.25) { S.c = 0; S.cd = 0; return; }
      /* Kantenschutz (v0.39.2): rollt ein Rad schon, darf der Boden unter ihm nur so schnell steigen, wie es der Hang vorgibt, plus 1,2 m/s. Eine Stufe wird so ein Huppel statt eines Schlags, der das Bein abreißt */
      if (was && S.bh != null) { const soll = S.bh + Math.max(0, -(n.x * v.x + n.z * v.z) / Math.max(0.3, n.y)) * dt + 1.2 * dt; if (gr.h > soll && gr.h - soll < 0.7) gr.h = soll; } S.bh = gr.h;
      const erde = gr.kind === "terrain"; if (!erde && S.tief) { S.tief = Math.max(0, S.tief - dt * 1.5); S.ein = S.tief * S.rT; }   /* wieder fester Boden */
      const sG = (A.y - gr.h + (S.ein || 0)) * n.y / dn, Lt = sG - Lg.R / dn, cc = Lg.Lr - Lt;
      if (cc <= 0) { S.cd = 0; S.c = 0; if (S.tief) { S.tief = Math.max(0, S.tief - dt * 1.5); S.ein = S.tief * S.rT; } return; }
      const cd = (cc - S.c) / dt; S.c = cc; S.cd = cd; S.on = true; onG++; this.legHit = true;
      if (!was && !nose && S.airT > 0.2 && Vg > 20 && gr.kind && gr.kind !== "terrain") { S.smk = { t: 0.35, k: clamp(Vg / 70, 0.45, 1) * clamp(0.6 + Math.max(0, cd) / 2.5, 0.6, 1.25), n: 0, c: v3(), acc: 0 }; }   /* v0.28: Reifen auf Asphalt → Rauch beim Hochdrehen */
      if (S.smk) (S.cp || (S.cp = v3())).copy(A).addScaledVector(u, -(Lg.Lr - cc) - Lg.R);
      if (!was) { const nowS = performance.now(); if (S.airT > 0.2 && V > 12 && this.quiet && !(nowS - (S.sqT || 0) < 350)) { this.quiet.push({ i: i, v: V, sink: Math.max(0, cd) }); S.sqT = nowS; } S.airT = 0; }   /* v0.15.4: auch nach kurzem Abheben/Springen quietschen (vorher mind. 0,8 s Luft), je Rad höchstens alle 0,35 s */   /* Aufsetzen: Reifen quietschen (seit v0.12) */
      const cl2 = Math.min(cc, trav); let Fs = k * cl2 + (cd > 0 ? cD * cd : cD * d.rebound * cd);
      if (cc > trav) Fs += kStop * (cc - trav) + cD * 4 * Math.max(0, cd);   /* durchgeschlagen: harter Anschlag; Schaden an der Federung statt Absturz (v0.18) */
      Fs = Math.max(0, Fs);
      const Pc = (T["P" + i] || (T["P" + i] = v3())).copy(A).addScaledVector(u, -(Lg.Lr - cc)), r = (T.r || (T.r = v3())).copy(Pc).sub(p);
      const wW = (T.wW || (T.wW = v3())).copy(w).applyQuaternion(q), vp = (T.vp || (T.vp = v3())).crossVectors(wW, r).add(v);
      // Rad-Richtung (Bugrad gelenkt) in der Bodenebene
      const fw = (T.fw || (T.fw = v3())).copy(f); if (nose && S.steer) fw.applyAxisAngle(u, S.steer);
      fw.addScaledVector(n, -fw.dot(n)).normalize(); const lat = (T.lat || (T.lat = v3())).crossVectors(n, fw).normalize();
      const N = Fs, mu = (gr.mu || 1) * 0.62 * this.z.haftung(), vlong = vp.dot(fw), vlat = vp.dot(lat);
      if (Z.beinPruefen(i, !was, cd, vlat, Fs, m, cc > trav)) { S.on = false; onG--; return; }   /* v0.35: Bein bricht (6 m/s Sinkrate, Seitenschub, Überlast) */
      let Fl = -N * 0.012 * clamp(vlong / 0.3, -1, 1);
      if (gr.kind === "terrain") {   /* v0.37: weicher Boden – Rad sinkt ein, bremst stark und federt kaum zurück; bei Tempo reißt das Bein heraus */
        /* v0.38: Einsinken S.tief (0…0,55) nach Last je Reifen; rollend weniger als im Stand. Rollwiderstand wächst damit, im Stand kommt der Rand der eigenen Mulde dazu:
           ob man wieder loskommt, entscheiden Gewicht und Schub. S.ein = Einsinken in m (sichtbar). Mit viel Schub arbeitet es sich langsam auf die Tiefe hoch, die zum jetzigen Gewicht passt: leichter machen hilft */
        const nT = Lg.tyres ? Lg.tyres.length : 1, tk = clamp(Vg / 25, 0, 1); S.rT = Lg.tyres ? Math.min(Lg.tyres[0].R, Lg.R) : Lg.R; S.Nm = S.Nm == null || !was ? N : S.Nm + (N - S.Nm) * Math.min(1, dt / 0.4);
        const ziel = clamp(0.0245 * S.Nm / (G * 1000) / nT, 0.03, 0.55) * (0.5 + 0.5 * Math.exp(-Vg / 5)), t0 = S.tief || 0; S.tief = t0 + (ziel - t0) * Math.min(1, dt / (ziel > t0 ? 1.3 : Vg > 1 ? 0.7 : this.n > 0.5 ? 6 : 1e3)); S.ein = S.tief * S.rT;
        const muR = 0.05 + S.tief * (1 + 0.3 * Math.exp(-Vg / 0.8)); Fl = -N * (muR + 0.4 * tk * tk) * clamp(vlong / 0.05, -1, 1); if (cd < 0) Fs *= 1 - 0.75 * tk;
        if (Z.beinErde(i, dt, Vg, N, m)) { S.on = false; onG--; return; }
      } else S.erd = 0;
      if (!nose && ctl.brake > 0) Fl += -clamp(ctl.brake * d.brake * 1000 / 2 * this.z.bremse(), 0, N * mu) * clamp(vlong / 0.25, -1, 1);
      const Fq = -N * mu * clamp(vlat / 0.08, -1, 1);   /* v0.28.1: steifer Seitengrip (vorher 0,35 m/s Schlupf) – kein Wegrutschen im Stand oder beim Rollen */
      const Ft = (T.Ft || (T.Ft = v3())).copy(u).multiplyScalar(Fs).addScaledVector(fw, Fl).addScaledVector(lat, Fq);
      F.add(Ft); tq.add((T.cr || (T.cr = v3())).crossVectors(r, Ft)); Z.beinKraft(i, Ft, Pc);   /* v0.35: Last des Beins geht in Flügel/Rumpf */
      S.spin += vlong / Lg.R * dt;
    });
    // v0.35: Rumpf, Flügel, Leitwerk, Triebwerke an Boden, Häusern, Objekten, Bäumen – mit Grenzlast, Dellen und Bruch (zerstoerung.js)
    onG += Z.kontakt(dt, m, F, tq); onG += Z.wp.kraefte(dt, m, F, tq);   /* v0.39.9: Wasser */
    this.alleRaeder = this.gear > 0.98 && this.legs.every((S) => S.on);
    const wasAir = this.air; this.air = onG === 0; if (this.air) this.airT += dt; else { if (wasAir && this.airT > 0.8 && !this.crashed) this.td = { age: 0, sink: Math.max(0, -v.y), speed: Math.hypot(v.x, v.z), lat: v.dot(l), legs: this.legHit }; this.airT = 0; }   /* Aufsetzen merken; Auswertung nach 0,35 s (v0.18) */
    Z.gelenke(m, F, dt);   /* v0.35: Biegemomente an den Anschlüssen der Bauteile */
    // Lineare Bewegung
    v.addScaledVector(F, dt / m); p.addScaledVector(v, dt);
    // Drehung: Drehmoment aus dem Boden → Körper, dazu die Ruder (Drehraten-Regler)
    const qi = (T.qi || (T.qi = new THREE.Quaternion())).copy(q).invert(), tb = (T.tb || (T.tb = v3())).copy(tq).applyQuaternion(qi);
    w.x += tb.x / (m * this.Iref[0]) * dt; w.y += tb.y / (m * this.Iref[1]) * dt; w.z += tb.z / (m * this.Iref[2]) * dt;
    const e = Math.pow(clamp(Veq / (0.85 * vr), 0, 1), 2) * (this.crashed ? 0 : 1);   /* Ruderwirkung nach Staudruck (angezeigte Geschwindigkeit) */
    let pIn = ctl.pitch, rIn = ctl.roll; const yIn = ctl.yaw;
    // Fly-by-Wire: Knüppel los = Bahnwinkel und Querneigung halten (nur in der Luft, schnell genug)
    let tx, tz;
    if (this.air && this.airT > 1 && Veq > vr * 0.6) {
      if (Math.abs(pIn) < 0.04) { if (this.hold == null || this.hold.g == null) this.hold = Object.assign(this.hold || {}, { g: gamma }); let qd = (this.hold.g - gamma) * 0.9 + G / Math.max(30, V) * (1 / Math.max(0.3, Math.cos(bank)) - 1) * 0.9; if (alpha > st - 3) qd = Math.min(qd, -(alpha - st + 3) * 0.05); tx = -clamp(qd, -d.pitch * DEG, d.pitch * DEG); }
      else if (this.hold) this.hold.g = null;
      if (Math.abs(rIn) < 0.04) { if (this.hold == null || this.hold.b == null) this.hold = Object.assign(this.hold || {}, { b: Math.abs(bank) < 6 * DEG ? 0 : clamp(bank, -33 * DEG, 33 * DEG) });   /* v0.73.1: Ein kleiner Rest unter 6° geht auf 0, vorher flog man damit ewig leicht schief */
        tz = clamp((this.hold.b - bank) * 1.4, -d.roll * DEG, d.roll * DEG); }
      else if (this.hold) this.hold.b = null;
    } else this.hold = null;
    if (tx == null) tx = -pIn * d.pitch * DEG; if (tz == null) tz = rIn * d.roll * DEG;
    if (dfk && this.air) tz += UL.rollen(Veq / vr);   /* ungleiche Klappen oder Luftbremsen: das Flugzeug rollt */
    this.ruderR = clamp(tz / Math.max(1e-3, d.roll * DEG), -1, 1); this.ruderP = clamp(-tx / Math.max(1e-3, d.pitch * DEG), -1, 1);   /* v0.29: Steuerklappen zeigen die tatsächlich kommandierte Roll-/Nickrate (auch Fly-by-Wire und Autopilot) */
    let ty = -yIn * d.yaw * DEG + beta * 0.9 * Z.betaF; this.ruderY = yIn;   /* v0.38: Seitenruder zeigt Pedale und Kurshalten (+ = rechts) */
    if (this.air) ty -= G * Math.sin(bank) / Math.max(30, V) * Math.cos(pitchA);   // koordinierte Kurve: Nase folgt der Querneigung
    /* v0.37: Spur halten. Fliegt man geradeaus (Knüppel und Pedale los, Querneigung unter 3°), dreht die Steuerung die Nase sanft so weit in den Wind
       (Vorhaltewinkel), dass der Kurs über Grund gleich bleibt – wie es ein Pilot macht. Ohne das driftet das Flugzeug mit dem Wind weg */
    if (this.air && this.airT > 0.6 && Vg > 40 && Math.abs(rIn) < 0.04 && Math.abs(yIn) < 0.05 && Math.abs(bank) < 3 * DEG && !(this.ap && this.ap.m & 2) && Z.yawF > 0.5) {
      const tr = Math.atan2(v.x, v.z); if (this.spur == null) this.spur = this.airT < 3 && this.spurB != null ? this.spurB : tr; let dr = this.spur - tr; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); if (Math.abs(dr) > 6 * DEG) this.spur = tr; else { const z = clamp(dr * 0.55, -0.022, 0.022); ty += z; this.ruderY = clamp(yIn - z / Math.max(1e-3, d.yaw * DEG) * 0.6, -1, 1); }
    } else { this.spur = null; if (!this.air) this.spurB = Vg > 25 ? Math.atan2(v.x, v.z) : null; }
    const kr = clamp(dt / Math.max(0.05, d.resp) * 3, 0, 1) * e * (1 - 0.95 * clamp(Z.wp.nassA * 9 + (Z.wp.n ? Z.wp.gF * 9 : 0), 0, 1));   /* im Wasser kommen die Ruder nicht gegen das Wasser an */
    w.x += (tx - w.x) * kr * Z.pitchF; w.y += (ty - w.y) * kr * 0.8 * Z.yawF; w.z += (tz - w.z) * kr * Z.rollF;   /* v0.35: Ruder abgerissen = weniger Wirkung */
    if (Z.htF < 1 && this.air) w.x -= (1 - Z.htF) * clamp(alpha, -25, 25) * DEG * 1.6 * dt;   /* ohne Höhenleitwerk: Nicken wird instabil */
    {   /* v0.28: Bodenlenkung. Steht das Bugrad schräg, fährt das Flugzeug den Bogen, den der Lenkwinkel vorgibt (Radstand); unter 50 km/h volle Haftung, darüber weniger */
      const ni = this.P.legs.findIndex((Lg) => Lg.nose), Sn = ni >= 0 ? this.legs[ni] : null;
      if (Sn && Sn.on && !this.crashed) {
        const vfg = v.dot(f), kmh = Math.abs(vfg) * 3.6, grip = kmh < 50 ? 1 : Math.max(0.25, 1 - (kmh - 50) / 60), wyD = vfg * Math.tan(clamp(Sn.steer || 0, -1.3, 1.3)) / this.radstand;
        w.y += (wyD - w.y) * clamp(dt * 12 * grip, 0, 1);
      }
    }
    const ang = w.length() * dt; if (ang > 1e-9) { const dq = (T.dq || (T.dq = new THREE.Quaternion())).setFromAxisAngle((T.ax || (T.ax = v3())).copy(w).normalize(), ang); q.multiply(dq).normalize(); }
  }
  /* v0.73.1: Anteil des Seitenwinds, der das Flugzeug schräg zum Kurs stellt. Start, Anflug und Landung (unter 150 m oder langsam): voll. Im Reiseflug (über 600 m, ab 1,2-fachem Abhebetempo) nur 35 % */
  reiseK(k) { const s = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }; return 1 - 0.65 * s(150, 600, this.hoehe || 0) * s(1.0, 1.2, k); }
  /* v0.35: kein Standbild mehr – das Flugzeug bleibt in der Physik (rutscht, überschlägt sich, bricht weiter), Steuerung und Triebwerke sind aus.
     Wenn alles steht, zeigt zerstoerung.js den Unfallbericht. */
  absturz(why) { if (this.crashed) return; this.crashed = true; this.thr = 0; if (this.ap) this.ap.on = false; this.hebel(); }
  /* Landung auswerten (v0.18): Sinkrate = senkrechtes Tempo kurz vor dem Aufsetzen (wie im Flugbetrieb: Hang und Bodenwellen zählen nicht); daraus Schaden an Federung und Reifen */
  tdAuswerten() {
    const td = this.td; this.td = null; if (this.Z && this.Z.ruhig) return; if (this.crashed || !td || !td.legs) return; if (this.karriere) this.karriere.aufsetzen(td.sink);
    const sink = td.sink, R = this.z.landung(sink, td.speed, td.lat, this.vrRef); MP.mf.landung(sink, R); const nf = (v) => v.toFixed(1).replace(".", PR.lang === "en" ? "." : ",");
    this.toast(t("fLandRep").replace("{v}", nf(sink)).replace("{f}", nf(R.f)).replace("{r}", nf(R.r)));
    if (R.absturz) { this.Z.beinTeil.forEach((T) => { if (!T.nose) this.Z.q.push({ T: T, why: "bein" }); }); this.Z.nachSchritt(); }   /* Federung 0 %: Hauptfahrwerk bricht zusammen (v0.35 statt Absturz-Bild) */
  }
  toast(s) { this.app.toast(s, 2200); }
  // ---------- Eingaben ----------
  steuer(dt) {
    if (this.fuss && this.fuss.an) { this.pIn = this.rIn = this.yIn = 0; return { pitch: 0, roll: 0, yaw: 0, brake: 1 }; }
    const I = this.zs || (this.inn && this.inn.stumm()) ? STUMM : this.inp, pad = I.poll(), k = (...c) => I.k(...c), ease = (cur, tgt, r) => cur + clamp(tgt - cur, -r * dt, r * dt);
    let pT = (k("KeyS", "ArrowDown") ? 1 : 0) - (k("KeyW", "ArrowUp") ? 1 : 0), rT = (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0), yT = (k("KeyE") ? 1 : 0) - (k("KeyQ") ? 1 : 0);
    this.pIn = ease(this.pIn, pT, pT ? 2.2 : 4); this.rIn = ease(this.rIn, rT, rT ? 3 : 5); this.yIn = ease(this.yIn, yT, yT ? 2.5 : 4);
    let pi = this.pIn, ri = this.rIn, yi = this.yIn, br = (k("Space") || this.handbrake) ? 1 : 0;   /* Handbremse (Strg+Leertaste, v0.27.2) hält die Radbremsen an */
    if (!k("ShiftLeft", "ShiftRight", "NumpadAdd", "PageUp", "KeyC", "NumpadSubtract", "PageDown") && !(pad && ((pad.buttons[7] && pad.buttons[7].value > 0.05) || (pad.buttons[6] && pad.buttons[6].value > 0.05)))) this.idleHold = false;
    if (k("ShiftLeft", "ShiftRight", "NumpadAdd", "PageUp")) this.schub(dt * 0.45);
    if (k("KeyC", "NumpadSubtract", "PageDown")) this.schub(-dt * 0.45);
    if (pad) {
      const dz = (a) => (Math.abs(a) < 0.1 ? 0 : (a - Math.sign(a) * 0.1) / 0.9), b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed), was = this.padPrev || {};
      const ax = dz(pad.axes[0] || 0), ay = dz(pad.axes[1] || 0), rx = dz(pad.axes[2] || 0);
      if (ax) ri = ax; if (ay) pi = ay; if (rx) yi = rx;
      const rt = pad.buttons[7] ? pad.buttons[7].value : 0, lt = pad.buttons[6] ? pad.buttons[6].value : 0; if (lt > 0.15 && !(this.padLT > 0.15) && this.thr <= 0) this.revOk = true; this.padLT = lt; if (rt || lt) this.schub((rt - lt) * dt * 0.5, (lt - rt) * 0.8);
      if (b(0)) br = 1;
      const tap = (i, fn) => { if (b(i) && !was[i]) fn(); };
      tap(2, () => this.klappen(1)); tap(1, () => this.klappen(-1)); tap(3, () => this.fahrwerk()); tap(5, () => this.luftbremse()); tap(4, () => this.kamera()); tap(9, () => this.pause(!this.menuAuf));
      this.padPrev = {}; [1, 2, 3, 4, 5, 9].forEach((i) => { this.padPrev[i] = b(i); });
    }
    const AP = this.ap; let ctl = { pitch: pi, roll: ri, yaw: yi, brake: br };
    this.fahrt(dt); if (this.ms && I !== STUMM) this.ms.steuern(dt, ctl, { n: !pT && !(AP && AP.m & 4), r: !rT && !(AP && AP.m & 2), y: !yT });
    if (this.handy && I !== STUMM) this.handy.steuern(dt, ctl, { n: !pT && !(AP && AP.m & 4), r: !rT && !(AP && AP.m & 2), y: !yT && !(AP && AP.m & 2) });   /* v0.74: Handy-Lenkrad */
    if (AP && AP.on) {   /* v0.61.1: Eine Eingabe schaltet nur ab, was sie betrifft: Nase → Höhe, Rollen und Seitenruder → Kurs, Schub → Tempo */
      const px = pad ? Math.abs(pad.axes[0] || 0) > 0.3 : false, py = pad ? Math.abs(pad.axes[1] || 0) > 0.3 : false, ps = !!pad && [6, 7].some((i) => pad.buttons[i] && pad.buttons[i].value > 0.15);
      this.apAus((pT || py ? 4 : 0) | (rT || yT || px ? 2 : 0) | (ps || k("ShiftLeft", "ShiftRight", "NumpadAdd", "PageUp", "KeyC", "NumpadSubtract", "PageDown") ? 1 : 0)); if (AP.on) this.apRegeln(dt, ctl); else this.apAktiv = false;
    } else this.apAktiv = false;
    this.apT = (this.apT || 0) + dt; if (this.apT > 0.4) { this.apT = 0; this.apPanel(false); }
    return ctl;
  }
  // Ziehen mit der Maus: langsam von oben kommend hält der Hebel bei 94 %, bis man gut 5 % weiter zieht; bei schnellem Zug geht er durch (v0.39.1)
  raste(v) {
    const L = this.levDrag; if (!L) return v; const t = performance.now(), dt = Math.max(1, t - L.t) / 1000; L.tempo += ((L.z - v) / dt - L.tempo) * Math.min(1, dt / 0.05); L.z = v; L.t = t;
    if (L.fest) { if (v > RASTE || v < RASTE - 0.055) L.fest = false; else return RASTE; }
    else if (L.von > RASTE + 1e-6 && v <= RASTE && L.tempo < 0.7 && v > RASTE - 0.055) { L.fest = true; L.von = RASTE; return RASTE; }
    L.von = v; return v;
  }
  // Schubhebel bewegen: Leerlauf rastet ein. Unter Leerlauf (Umkehrschub) nur nach neuem Ziehen/Drücken an der Raste (revOk).
  // v (Hebelwege je Sekunde): langsam nach unten rastet kurz bei 94 % ein, schnell geht durch (v0.39.1)
  schub(dx, v) {
    if (MP.mf.befehl("sperr")) return;
    const a = this.thr, b = clamp(a + dx, -1, 1), jetzt = performance.now();
    if (dx > 0) this.rasteT = 0; else if (a === RASTE && this.rasteT > jetzt) return;
    if (a > RASTE + 1e-4 && b <= RASTE + 1e-4 && dx < 0 && !(v > 0.7)) { this.thr = RASTE; this.rasteT = jetzt + 450; this.hebel(); return; }
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { this.thr = 0; this.idleHold = true; }
    else if (a === 0 && this.idleHold) this.thr = 0;   /* an der Raste stehen bleiben, bis der Hebel neu bewegt wird */
    else if (a === 0 && b < 0 && !this.revOk) this.thr = 0;
    else this.thr = b;
    if (this.thr > 0) this.revOk = false;
    this.hebel();
  }
  klappen(dir) { if (MP.mf.befehl("klappen", clamp(this.flapI + dir, 0, FLAP_POS.length - 1))) return; this.flapI = clamp(this.flapI + dir, 0, FLAP_POS.length - 1); this.hebel(); }
  /* B schaltet weiter: eingefahren → scharf (nur in der Luft) → halb → ganz → eingefahren. v: 0–1 = Hebel, −1 = scharf (v0.74) */
  luftbremse(v) { const x = v != null ? v : this.sbA ? 0.5 : this.sbL < 0.25 ? (this.air ? -1 : 0.5) : this.sbL < 0.75 ? 1 : 0; if (MP.mf.befehl("sb", x)) return; this.sbSetze(x); if (v == null && x === -1) this.toast(t("fSbArmT")); }   /* v0.56: auch der Mitfliegende */
  sbSetze(x) { this.sbA = x < 0; this.sbL = Math.max(0, x); this.sbFl = false; this.hebel(); }
  /* eine Raste weiter (Mausrad, Hebel im Cockpit): 0 · ARM · 25 · 50 · 75 · 100 % */
  sbSchritt(s) { const R = [0, -1, 0.25, 0.5, 0.75, 1], i = this.sbA ? 1 : Math.max(0, R.indexOf(Math.round(this.sbL * 4) / 4)); this.luftbremse(R[clamp(i + s, 0, R.length - 1)]); }
  /* v0.74: Scharf gestellte Störklappen fahren ganz aus, sobald das Hauptfahrwerk nach dem Flug aufsetzt. Wer danach durchstartet (Schub über 60 %), bei dem fahren sie wieder ein, so wie in echt */
  sbScharf() {
    if (this.air) { if (this.airT > 0.8) this.sbLuft = true; return; }
    if (this.sbLuft && this.legs.some((S, i) => S.on && !this.P.legs[i].nose)) { this.sbLuft = false; if (this.sbA && !this.crashed && this.thr <= 0.6) { this.sbSetze(1); this.sbFl = true; } }
    if (this.sbFl && this.thr > 0.6) this.sbSetze(0);
  }
  fahrwerk(v) {
    if (this.d.mdl.fest) { this.toast(t("fGearFix")); return; }   /* v0.54 */
    const up = v != null ? !v : this.gearL > 0.5;
    if (up && this.legs.some((s) => s.on)) { this.toast(t("fGearWow")); return; } if (MP.mf.befehl("gear", up ? 0 : 1)) return;   // Sperre: nicht mit Gewicht auf den Rädern
    const runter = !up && this.gearL < 0.5; this.gearL = up ? 0 : 1; this.hebel(); if (runter && this.Z) this.Z.ausfahren();   /* v0.35: Fahrwerk-Störung beim Ausfahren */
  }
  /* v0.41: Vordere Grenze des Bildes. Ist nichts in der Nähe der Kamera (Außenansicht, über den Baumwipfeln), rückt sie von 0,8 auf bis zu 6,4 m vor. Dann unterscheidet die Grafikkarte
     Entfernungen achtmal feiner: in 5 km auf 25 cm statt auf 2 m, ferne Flächen dicht übereinander flackern nicht */
  /* v0.73: Abstand zum Quader um das Flugzeug (vorher Kugel: schon aus 25 m Entfernung galt die Kamera als „ganz nah dran“) */
  flugAbstand(p) {
    const v = (this._fa || (this._fa = new THREE.Vector3())).copy(p).sub(this.p).applyQuaternion((this._fq || (this._fq = new THREE.Quaternion())).copy(this.q).invert()), M = this.nahM;
    return Math.hypot(Math.max(Math.abs(v.x) - M[0], 0), Math.max(v.y - M[1], -M[2] - v.y, 0), Math.max(Math.abs(v.z) - M[3], 0));
  }
  nahbereich(c) {
    let n = 0.8; if ((this.rp ? this.rp.cam !== "cockpit" : this.camMode === 0 || (this.camMode === 2 && !(this.fuss && this.fuss.an))) && !this.crashed) {   /* v0.75: auch freie Kamera und Replay, dort flackerten ferne Flächen am stärksten */
       const p = c.position, w = Math.min(this.flugAbstand(p) * 0.5, (p.y - this.world.terrain.heightAt(p.x, p.z) - 30) * 0.25); while (n < 6 && w > n * (n * 2 > c.near ? 2.3 : 2)) n *= 2; }
    if (Math.abs(c.near - n) > 1e-3) { c.near = n; c.updateProjectionMatrix(); }
  }
  /* X: außen → im Flugzeug → freie Kamera (v0.64) */
  kamera() { this.camMode = (this.camMode + 1) % (this.leer ? 1 : 3); this.look.yaw = 0; this.look.pitch = 0; this.look.drag = null; this.pan.x = this.pan.y = 0; this.camPF = 0; if (this.inn) this.inn.wechsel(true); }
  // J: Verfolger-Kamera dreht mit dem Flugzeug oder bleibt starr an den Welt-Achsen; der Blick springt beim Umschalten nicht
  kameraBezug() {
    if (this.camMode) { this.toast(t("fCamCockpit")); return; }
    const base = new THREE.Euler().setFromQuaternion(this.camQ, "YXZ").y;
    if (this.camRef === "flug") { this.camRef = "welt"; this.look.yaw += base; } else { this.camRef = "flug"; this.look.yaw -= base; }
    const S = this.app.settings; S.camRef = this.camRef; store.set(KEYS.settings, S); this.toast(t(this.camRef === "welt" ? "fCamWorld" : "fCamPlane"));
  }
  tonStart() { const c = this.sndAn ? audioCtx() : null; if (c) Flight.ladeReifen(c); if (c && !this.js) { try { this.js = new JetSound(jetOf(this.d), c); } catch (e) { this.js = null; } } }
  tonStop() { if (this.js) { this.js.stop(); this.js = null; } }
  // Reifen-Quietschen beim Aufsetzen (seit v0.12): 0,2 s aus Raycrrs Bremsgeräusch, lauter bei mehr Tempo und härterem Aufsetzen, links/rechts nach Rad
  /* Der Sound wird schon beim Start geladen (seit v0.15.4): vorher ging das erste Aufsetzen verloren, weil er erst dann geholt wurde. */
  static ladeReifen(c) {
    if (Flight.reifen) return; Flight.reifen = "laedt";
    fetch("eurofly/sounds/reifen_aufsetzen.wav" + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((buf) => { Flight.reifen = buf; }, () => { Flight.reifen = null; });
  }
  quietschen() {
    const Q = this.quiet; if (!Q.length) return; this.quiet = [];
    if (!this.sndAn) return; const c = audioCtx(); if (!c) return;
    Flight.ladeReifen(c); if (!Flight.reifen || Flight.reifen === "laedt") return;
    const now = c.currentTime;
    Q.slice(0, 4).forEach((q, k) => {
      const L = this.P.legs[q.i], src = c.createBufferSource(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null, dur = 0.2;
      const vol = clamp(0.25 + q.v / 90 * 0.35 + q.sink / 3 * 0.4, 0.2, 1) * (L.nose ? 0.6 : 1) * (this.camMode === 1 ? 0.5 : Math.min(1.2, this.abstand().k)), t0 = now + k * 0.012;
      src.buffer = Flight.reifen; src.playbackRate.value = 0.92 + Math.random() * 0.16;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.015); g.gain.setValueAtTime(vol, t0 + dur - 0.06); g.gain.linearRampToValueAtTime(0, t0 + dur);
      src.connect(g); if (pan) { pan.pan.value = clamp(-L.x / 6, -0.8, 0.8); g.connect(pan); pan.connect(masterOut(c)); } else g.connect(masterOut(c));
      src.start(t0, Math.random() * 0.5, dur + 0.02);
    });
  }
  key(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range") return false;
    if (MP.tp.ein && this.karriere && MP.tp.key(e)) return true; if (this.rp) return this.rp.key(e); if (this.zs) return this.zs.key(e);
    const c = e.code; if (this.karriere && this.karriere.tb && (c === "Escape" || c === "KeyI") && !e.repeat) { this.karriere.tb.dispose(); return true; }
    if (this.sw && !this.sw.weg) return false; if (this.fuss.an) { const r = this.fuss.key(e); if (r || c !== "KeyM") return r; }
    if (this.inn) { const r = this.inn.key(e); if (r != null) return r; }   /* v0.64: Sitz verstellen, im Flugzeug laufen */
    if (c === "Escape") { this.pause(!this.menuAuf); return true; } if (c === "Tab" && MP.mf.an) { if (!e.repeat && !this.menuAuf) MP.mf.taste(); return true; }   /* v0.53: Steuer wechseln */
    if (this.menuAuf) return false;
    if ((c === "Enter" || c === "NumpadEnter") && !e.repeat && this.fuss.blT > 0 && !(e.target && /BUTTON|INPUT|SELECT/.test(e.target.tagName))) { this.fuss.rausWollen(); return true; }   /* v0.49.6: nur solange die Taste „Aussteigen“ da ist (Parkbremse an, Flugzeug steht); E lenkt immer */
    if (c === "KeyO" && !e.repeat) { this.fuss.fern(); return true; } if (c === "KeyI" && !e.repeat && this.karriere) { this.karriere.tablet(); return true; }   /* v0.43: Aussteigen, Hangartor, Aufträge */
    if (c === "KeyU" && !e.repeat && this.karriere) { this.karriere.gurt(); return true; }   /* v0.49.8: Anschnallzeichen */
    if (this.karriere && (c === "KeyR" || c === "KeyN")) return true;
    if (c === "KeyR") { this.neuStart(); return true; } if (c === "KeyN" && !e.repeat) { this.andererStart(); return true; }   /* N (v0.37): an anderem Flughafen neu starten */ if (c === "KeyH") { this.atc.zeige(); return true; }
    if (c === "KeyF") { this.klappen(1); return true; } if (c === "KeyV") { this.klappen(-1); return true; }
    if ((c === "KeyC" || c === "PageDown" || c === "NumpadSubtract") && !e.repeat && this.thr <= 0) this.revOk = true;   /* neu drücken an der Leerlauf-Raste = Umkehrschub */
    if (c === "KeyK" && !e.ctrlKey && !e.metaKey) { if (!e.repeat) this.pfdModus(this.pfdM % 3 + 1, true); return true; }
    if (c === "KeyJ") { this.kameraBezug(); return true; } if (c === "Home") { this.look.yaw = 0; this.look.pitch = 0; this.pan.x = this.pan.y = 0; return true; }
    if (c === "KeyM") { this.sndAn = !this.sndAn; const S = this.app.settings; S.efSnd = this.sndAn; store.set(KEYS.settings, S); if (this.sndAn) this.tonStart(); else this.tonStop(); this.toast(t(this.sndAn ? "fSndOn" : "fSndOff")); return true; }
    if ((c === "Space" && e.ctrlKey) || (c === "KeyP" && !e.ctrlKey && !e.metaKey)) { if (!e.repeat && !MP.mf.befehl("sperr")) { this.handbrake = !this.handbrake; this.toast(t(this.handbrake ? "fHandOn" : "fHandOff")); } return true; }   /* P (v0.29) oder Strg+Leertaste = Parkbremse an/aus */
    if ((e.key === "y" || e.key === "Y" || (c === "KeyY" && !/^[a-z]$/i.test(e.key || ""))) && !e.ctrlKey && !e.metaKey) { if (!e.repeat) this.apSchalten(); return true; }   /* v0.64: Autopilot = die Taste, auf der Y steht (Z gehört dem Sitz, siehe innenraum.js) */
    if (c === "KeyT") { if (!e.repeat) this.tueren(); return true; }   /* Türen (v0.30) */
    if (c === "KeyB") { this.luftbremse(); return true; } if (c === "KeyG") { this.fahrwerk(); return true; } if (c === "KeyX") { this.kamera(); return true; }
    return /^(Space|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|KeyW|KeyS|KeyA|KeyD|KeyQ|KeyE|KeyX|PageUp|PageDown|NumpadAdd|NumpadSubtract)$/.test(c);
  }
  /* Türen öffnen/schließen (v0.30): Zeit seit „öffnen“ läuft vor (öffnen) oder zurück (schließen), jede Tür rechnet daraus ihre beiden Schritte */
  tueren() {
    const L = this.P.tueren || []; if (!L.length) { this.toast(t("fDoorNone")); return; }
    if (!this.doorZ && (this.air || this.v.length() > 3)) { this.toast(t("fDoorMove")); return; }
    if (MP.mf.befehl("tueren")) return; this.doorZ = !this.doorZ; this.toast(t(this.doorZ ? "fDoorOpen" : "fDoorClose"));
  }
  /* R: neu starten, zurück auf die Startbahn und ins Flugzeug (v0.43: auch zu Fuß) */
  neuStart() { if (this.karriere) return; this.platzH = null; this.inn.zurueck(); if (this.fuss.an) this.fuss.rein(); this.motorAus = false; this.reset(); }
  /* Neustart an einem anderen Flughafen (v0.37): Flug anhalten, wählen, dort neu beginnen */
  andererStart() {
    if (this.sw && !this.sw.weg) return; const war = this.paused; this.pause(true); const pp = this.root.querySelector(".ef-fpause"); pp.hidden = true; if (this.look) this.look.drag = null;
    this.sw = new StartWahl(this.app, { fertig: () => { const s0 = gewaehlterStart(this.world, this.app.settings.efStart); laden(this.app, { titel: s0 ? s0.name : "", text: this.d.name, bild: flugzeugBild(this.d), max: 10000, kuer: 3500, machen: () => { this.platzH = null; if (this.fuss.an) this.fuss.rein(); this.pause(false); this.reset(); } }).then(() => { if (s0 && s0.name && this.app.mode === this) this.toast("✈ " + s0.name); }); }, abbruch: () => { this.pause(war); } });
  }
  get menuAuf() { return this.paused || !!this.mpMenu; }
  /* v0.52: Im Multiplayer geht nur das Menü auf, die Welt läuft weiter */
  pause(on) {
    if (MP.voll) { this.mpMenu = on; this.paused = false; const P = this.root.querySelector(".ef-fpause"); P.hidden = !on; if (!on) this.pauseTab(0); let h = P.querySelector(".ef-mphin"); if (!h) { h = document.createElement("p"); h.className = "ef-dim ef-mphin"; h.textContent = t("mpPause"); P.querySelector('[data-pt="0"]').prepend(h); } P.querySelector('[data-fp="replay"]').textContent = t("zuBtn"); return; } this.root.querySelector('[data-fp="replay"]').textContent = t("rpBtn");
    this.mpMenu = false; this.paused = on; if (on && this.Z) this.Z.stumm(); if (this.js) this.js.set(0, !on && this.sndAn, {}); this.root.querySelector(".ef-fpause").hidden = !on; if (!on) this.pauseTab(0); }
  /* Pausenmenü: 0 = Pause, 1 = Tastenbelegung (v0.47) */
  pauseTab(i) { const P = this.root.querySelector(".ef-fpause"); P.querySelectorAll("[data-pt]").forEach((q) => { q.hidden = q.getAttribute("data-pt") !== String(i); }); P.querySelectorAll("[data-ptab]").forEach((q) => q.setAttribute("aria-pressed", String(q.getAttribute("data-ptab") === String(i)))); P.classList.toggle("ef-ptast", i === 1); P.classList.toggle("ef-pgr", i === 2); if (i === 2) P.querySelector(".ef-pgraf").innerHTML = grafikHtml(this.app.settings); if (i === 3) this.handy.auf(); }
  // ---------- Oberfläche: Hebel und HUD ----------
  buildUI() {
    const r = this.root = el("div", "ef-flight");
    const lever = (id, lab, marks) => '<div class="ef-lev" data-lev="' + id + '"><b>' + lab + '</b><div class="ef-lslot">' + (marks || []).map((mk) => '<i style="bottom:' + mk[0] * 100 + '%">' + mk[1] + "</i>").join("") + '<span class="ef-lhandle"></span></div><em></em></div>';
    r.innerHTML = '<canvas class="ef-pfd"></canvas>' +
      '<div class="ef-levers">' + lever("thr", t("fThr"), [[REV_Z, "IDLE"], [REV_Z + (1 - REV_Z) / 2, "50"], [REV_Z + (1 - REV_Z) * RASTE, "\u2013"], [1, "MAX"], [0, "REV"]]) + lever("flaps", t("fFlaps"), FLAP_POS.map((v, i) => [1 - v, FLAP_TXT[i]])) + lever("sb", t("fSb"), [[1, "RET"], [SB_ARM, "ARM"], [SB_HUB / 2, "½"], [0, "FULL"]]) +
      '<div class="ef-lev ef-lgear" data-lev="gear"><b>' + t("fGear") + '</b><div class="ef-lslot"><i style="bottom:100%">' + t("fUp") + '</i><i style="bottom:0%">' + t("fDn") + '</i><span class="ef-lhandle ef-gwheel"></span></div><div class="ef-glights"><span></span><span></span><span></span></div></div></div>' +
      '<div class="ef-fwarn"></div>' +
      '<button class="ef-gwbtn" data-fp="gw">' + t("fGw") + '</button><div class="ef-gwpan" hidden></div>' +
      '<button class="ef-gwbtn ef-apbtn" data-fp="ap">' + t("apBtn") + '</button><div class="ef-appan" hidden></div>' +
      '<div class="ef-vol"><button data-fp="vol" title="' + t("volT") + '">🔊</button><div class="ef-volsl" hidden><input type="range" data-vol min="0" max="100" step="1"><em></em></div></div>' +
      '<button class="ef-gwbtn ef-zsbtn" data-fp="zs">' + t("zsBtn") + '</button><div class="ef-zspan" hidden><h4>' + t("zsTitle") + '</h4><div class="ef-zsbody"></div><div class="ef-zsfoot"><button data-fp="zswart">' + t("zsService") + '</button><p class="ef-dim">' + t("zsServiceHint") + '</p><details><summary>' + t("zsModell") + '</summary><div class="ef-zsein"></div></details></div></div>' +
      '<div class="ef-crash" hidden><h2>' + t("fCrash") + "</h2><p>" + t("fCrashT") + "</p></div>" +
      '<div class="ef-bericht" hidden></div>' +
      '<div class="ef-fpause" hidden><div><div class="ef-ptabs"><button data-ptab="0" aria-pressed="true">' + t("fPause") + '</button><button data-ptab="1" aria-pressed="false">' + t("taT") + '</button><button data-ptab="2" aria-pressed="false">' + t("sGraf") + '</button></div><div class="ef-ptafel ef-handy" data-pt="3" hidden></div><div class="ef-ptafel ef-pgraf" data-pt="2" hidden></div><div class="ef-ptafel" data-pt="1" hidden>' + tastenHtml(!!this.opts.karriere) + '</div><div class="ef-ptafel" data-pt="0"><button data-fp="go" class="ef-pri">' + t("fGo") + "</button>" + (this.opts.karriere ? '<button data-fp="handy"></button><button data-fp="replay">' + t("rpBtn") + '</button><button data-fp="menu">' + t("fSaveMenu") + "</button></div></div></div>" : '<button data-fp="handy"></button><button data-fp="replay">' + t("rpBtn") + '</button><button data-fp="restart">' + t("fRestart") + '</button><button data-fp="anders">' + t("fRestartAp") + "</button>" + (this.world.objs.hl.length ? '<button data-fp="halle">' + t("fHalle") + "</button>" : "") + (edKnoepfe() || this.opts.fromPlanes || this.opts.fromEditor ? '<button data-fp="planes">' + t("fPlanes") + '</button><button data-fp="editor">' + t("fEditor") + "</button>" : "") + '<button data-fp="menu">' + t("fMenu") + "</button></div></div></div>");
    this.app.ui.appendChild(r);
    this.cv = r.querySelector(".ef-pfd"); this.cx = this.cv.getContext("2d"); this.pfdModus(this.app.settings.efPfd);
    ["gw", "zs", "ap"].forEach((k) => verschiebbar(r.querySelector(".ef-" + k + "pan"), "h4", k, () => { if (this[k + "Auf"]) r.querySelector('[data-fp="' + k + '"]').click(); }));   /* geöffnete Fenster lassen sich an der Kopfzeile verschieben (v0.18) */
    r.addEventListener("click", (e) => {
      const pt = e.target.closest("[data-ptab]"); if (pt) { this.pauseTab(+pt.getAttribute("data-ptab")); return; } if (e.target.closest(".ef-pgraf") && grafikKlick(this.app, e)) return;
      const b = e.target.closest("[data-fp]"); if (!b) return; const a = b.getAttribute("data-fp");
      if (a === "gw") { this.gwAuf = !this.gwAuf; const P = r.querySelector(".ef-gwpan"); P.hidden = !this.gwAuf; b.classList.toggle("ef-auf", this.gwAuf); if (this.gwAuf) { platzieren(P, "gw"); this.gwPanel(true); } return; }   /* v0.28: Knopf blau, solange das Fenster offen ist */
      if (a === "zs") { this.zsAuf = !this.zsAuf; const P = r.querySelector(".ef-zspan"); P.hidden = !this.zsAuf; b.classList.toggle("ef-auf", this.zsAuf); if (this.zsAuf) { platzieren(P, "zs"); this.zsPanel(true); } return; }
      if (a === "ap") { this.apAuf = !this.apAuf; const P = r.querySelector(".ef-appan"); P.hidden = !this.apAuf; b.classList.toggle("ef-auf", this.apAuf); if (this.apAuf) { platzieren(P, "ap"); this.apPanel(true); } return; }
      if (a === "aptog") { this.apSchalten(); return; } if (a === "apx") { this.apSetze(this.ap.m ^ +b.getAttribute("data-x")); return; }
      if (a === "zsalle") { this.zsAlle = !this.zsAlle; this.zsPanel(true); return; }
      if (a === "vol") { const q = r.querySelector(".ef-volsl"); q.hidden = !q.hidden; return; }
      if (a === "zswart") { if (this.karriere) { this.karriere.tab = "flz"; this.karriere.tablet(); return; } if (!this.air && this.v.length() < 1 && !this.crashed) { this.z.wartung(); this.ul.heil(); this.zsPanel(true); } return; }
      if (a === "handy") { this.pauseTab(3); return; }
      if (a === "replay") { this.replayStart(); return; }
      if (a === "anders") { this.andererStart(); return; }
      if (a === "halle") { this.pause(false); inHalle(this, "nah"); return; } if (a === "kweiter") { if (this.karriere) this.karriere.abrechnen(); return; }
      if (a === "go") this.pause(false); else if (a === "restart") { this.pause(false); this.neuStart(); } else if (a === "planes") this.app.go("planes"); else if (a === "editor") this.app.go("editor"); else if (a === "menu") this.app.menue();
    });
    {   /* Lautstärke (v0.25.5) */
      const vs = r.querySelector("[data-vol]"), vb = r.querySelector('[data-fp="vol"]'), ve = r.querySelector(".ef-volsl em"), S0 = this.app.settings;
      const vol = (v, save) => { v = clamp(v, 0, 100); setVolume(v / 100); vs.value = v; ve.textContent = Math.round(v) + " %"; vb.textContent = v === 0 ? "🔇" : v < 40 ? "🔈" : v < 75 ? "🔉" : "🔊"; if (save) { S0.efVol = v / 100; store.set(KEYS.settings, S0); } };
      vol(S0.efVol != null ? S0.efVol * 100 : 100, false);
      vs.addEventListener("input", () => vol(+vs.value, true)); vs.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); vol(+vs.value + (e.deltaY < 0 ? 5 : -5), true); }, { passive: false });
    }
    // Hebel ziehen (Klick auf die Schiene setzt, Ziehen bewegt); Fahrwerk: Klick schaltet
    r.querySelectorAll(".ef-lev").forEach((L) => {
      const id = L.getAttribute("data-lev"), slot = L.querySelector(".ef-lslot");
      const val = (e) => { const b = slot.getBoundingClientRect(); return clamp(1 - (e.clientY - b.top) / b.height, 0, 1); };
      const setv = (x) => {
        if (MP.mf.folgt() && id !== "gear") { if (id === "flaps") { const i = Math.round((1 - x) * (FLAP_POS.length - 1)); if (i !== this.flapI) MP.mf.befehl("klappen", i); } else if (id === "sb") { const x2 = sbVon(x); if (x2 !== (this.sbA ? -1 : this.sbL) && x2 !== this.sbW) { this.sbW = x2; MP.mf.befehl("sb", x2); } } else MP.mf.befehl("sperr"); return; }
        if (id === "thr") { let v = x >= REV_Z ? (x - REV_Z) / (1 - REV_Z) : -(1 - x / REV_Z); const st = this.levDrag ? this.levDrag.start : 0; if (st > 0.001) v = Math.max(0, v); else if (st < -0.001) v = Math.min(0, v); v = this.raste(v); this.apAus(1); this.thr = v; if (v > 0) this.revOk = false; }   /* Ziehen von oben rastet bei Leerlauf ein; erst neu ansetzen an der Raste geht in den Umkehrschub */
        else if (id === "flaps") { this.flapI = Math.round((1 - x) * (FLAP_POS.length - 1)); } else if (id === "sb") this.sbSetze(sbVon(x)); else if (id === "gear") this.fahrwerk(x < 0.5);
        this.hebel();
      };
      L.addEventListener("pointerdown", (e) => { e.preventDefault(); if (id === "gear") { this.fahrwerk(); return; } L.setPointerCapture(e.pointerId); this.levDrag = { id: id, start: this.thr, von: this.thr, z: this.thr, t: performance.now(), tempo: 0, fest: false, f: (ev) => setv(val(ev)) }; setv(val(e)); });
      L.addEventListener("pointermove", (e) => { if (this.levDrag && this.levDrag.id === id) this.levDrag.f(e); });
      L.addEventListener("pointerup", () => { this.levDrag = null; this.sbW = null; });
      L.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); const s = e.deltaY < 0 ? 1 : -1; if (id === "thr") { const now = performance.now(); if (now - (this.wheelT || 0) > 350) { this.idleHold = false; if (this.thr <= 0 && s < 0) this.revOk = true; } const wv = 50 / Math.max(1, now - (this.wheelT || 0)); this.wheelT = now; this.apAus(1); this.schub(s * 0.05, wv); } else if (id === "flaps") this.klappen(-s); else if (id === "sb") this.sbSchritt(-s); else this.fahrwerk(s < 0); this.hebel(); }, { passive: false });
    });
    this.hebel();
  }
  hebel() {
    const R = this.root; if (!R) return;
    const set = (id, x, txt) => { const L = R.querySelector('[data-lev="' + id + '"]'); L.querySelector(".ef-lhandle").style.bottom = "calc(" + x * 100 + "% - 9px)"; if (txt != null) L.querySelector("em").textContent = txt; };
    set("thr", this.thr >= 0 ? REV_Z + (1 - REV_Z) * this.thr : REV_Z * (1 + this.thr), this.thr >= 0 ? Math.round(this.thr * 100) + " %" : "REV " + Math.round(-this.thr * 100) + " %"); set("flaps", 1 - FLAP_POS[this.flapI], FLAP_TXT[this.flapI]); set("sb", this.sbA ? SB_ARM : this.sbL ? SB_HUB * (1 - this.sbL) : 1, this.sbA ? "ARM" : this.sbL ? Math.round(this.sbL * 100) + " %" : "RET"); R.querySelector('[data-lev="sb"]').classList.toggle("ef-arm", !!this.sbA);
    set("gear", this.gearL > 0.5 ? 0 : 1);
  }
  // Gewichts-Übersicht (seit v0.14): Balken mit MTOW-Linie; im Stand am Boden lassen sich Kerosin, Passagiere und Fracht ändern (nur für diesen Testflug)
  gwPanel(neu) {
    const P = this.root.querySelector(".ef-gwpan"); if (!P || P.hidden) return;
    const d = this.d, frei = !this.air && this.v.length() < 1 && !this.crashed && !this.karriere, lang = this.app.lang, n = this.nEng, G = gewicht(d, this.fuel);
    const info = gewichtHtml(d, this.fuel, lang, { s: startStrecke(d, n, this.S, G.gross), m: startStrecke(d, n, this.S, G.mtow) });
    if (neu || this.gwFrei !== frei || !P.querySelector(".ef-gwinfo")) {
      this.gwFrei = frei;
      const sl = (k, lab, mx, st, v, u) => '<label class="ef-row"><span>' + t(lab) + ' <em data-gwv="' + k + '"></em></span><input type="range" data-gw="' + k + '" min="0" max="' + mx + '" step="' + st + '" value="' + v + '"' + (frei ? "" : " disabled") + "></label>";
      P.innerHTML = "<h4>" + t("fGwTitle") + '</h4><div class="ef-gwinfo"></div>' + sl("fuel", "fGwFuel", d.tank, 10, Math.round(this.fuel), " l") + (d.seats > 0 ? sl("pax", "fGwPax", d.seats, 1, d.pax || 0, "") : "") + sl("cargo", "fGwCargo", Math.max(d.maxPayload || 0, Math.ceil((G.mtow * 1.5 - G.oew) / 1000) * 1000), 50, d.cargo || 0, " kg") + (frei ? "" : '<p class="ef-dim">' + t(this.karriere ? "fGwKarr" : "fGwLock") + "</p>");
      P.oninput = (e) => this.gwSetzen(e.target.getAttribute("data-gw"), +e.target.value);
    }
    P.querySelector(".ef-gwinfo").innerHTML = info;
    const nf = (v) => Math.round(v).toLocaleString(lang === "en" ? "en" : "de"), put = (k, v) => { const em = P.querySelector('[data-gwv="' + k + '"]'); if (em) em.textContent = v; };
    put("fuel", nf(this.fuel) + " l"); put("pax", nf(d.pax || 0)); put("cargo", nf(d.cargo || 0) + " kg");
    if (!neu) P.querySelectorAll("[data-gw]").forEach((i) => { const k = i.getAttribute("data-gw"); if (document.activeElement !== i) i.value = k === "fuel" ? this.fuel : d[k] || 0; });
  }
  // Autopilot (v0.25.5): Y schaltet ein/aus; hält IAS (Schub), Kurs (Querneigung) und Höhe (Bahnwinkel); wirkt nur in der Luft
  apWerte() {
    const ff = this.fwdFlat || { x: 0, z: 1 }, ias = this.Vair * 3.6 * Math.sqrt(this.atm ? this.atm.sigma : 1), alt = Math.max(0, this.p.y - this.M.cg[1]);
    return { spd: Math.max(150, Math.round(ias / 10) * 10), hdg: Math.round(((Math.atan2(-ff.x, ff.z) / DEG) % 360 + 360) % 360), alt: Math.max(0, Math.round(alt / 100) * 100) };
  }
  apSchalten(an) {
    this.apSetze((an != null ? an : !this.ap.on) ? 7 : 0);
  }
  /* m = was der Autopilot halten soll (1 Tempo, 2 Kurs, 4 Höhe). Ohne gesetzten Wert gilt der aktuelle */
  apSetze(m) {
    const A = this.ap; if (this.crashed) return; m &= 7; if (MP.mf.befehl("ap", m)) return; const neu = m & ~A.m, W = this.apWerte(); [[1, "spd"], [2, "hdg"], [4, "alt"]].forEach((q) => { if (neu & q[0] && !(A.sm & q[0])) { A[q[1]] = W[q[1]]; A.sm |= q[0]; } });
    A.m = m; this.toast(!m ? t("apOffT") : m === 7 ? t("apOnT") : t("apTeilT") + ": " + this.apNamen(m)); this.apPanel(true);
  }
  apNamen(m) { return [[1, "apN1"], [2, "apN2"], [4, "apN4"]].filter((q) => m & q[0]).map((q) => t(q[1])).join(" + "); }
  /* von Hand übernommen: diese Teile abschalten */
  apAus(m, still) { const A = this.ap; m &= A ? A.m : 0; if (!m || MP.mf.folgt()) return; A.m &= ~m; if (!still) this.toast(A.m ? fmt(t("apAusT"), { n: this.apNamen(m) }) : t("apOffMan")); this.apPanel(true); }
  apPanel(neu) {
    const P = this.root.querySelector(".ef-appan"), B = this.root.querySelector(".ef-apbtn"), A = this.ap; if (!B) return;
    const st = !A.on ? 0 : this.apAktiv ? 2 : 1; B.classList.toggle("ef-apon", st > 0);
    if (!P || P.hidden) return;
    if (neu || !P.querySelector("[data-ap]")) {
      const W = this.apWerte(), bt = { spd: 1, hdg: 2, alt: 4 }; Object.keys(bt).forEach((k) => { if (!(A.sm & bt[k])) A[k] = W[k]; });
      const f = (k, lab, mn, mx, st, u) => '<div class="ef-apz"><button class="ef-apx" data-fp="apx" data-x="' + bt[k] + '"></button><label for="ef-ap' + k + '">' + t(lab) + " (" + u + ')</label><input id="ef-ap' + k + '" type="number" data-ap="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + Math.round(A[k]) + '"></div>';
      P.innerHTML = "<h4>" + t("apTitle") + "</h4>" + f("spd", "apSpd", 150, 1200, 10, "km/h") + f("hdg", "apHdg", 0, 359, 1, "°") + f("alt", "apAlt", 0, 20000, 100, "m") + '<button data-fp="aptog" class="ef-aptog"></button><p class="ef-apst"></p><p class="ef-dim">' + t("apHint") + "</p>";
      P.oninput = (e) => { const k = e.target.getAttribute("data-ap"); if (!k) return; let v = parseFloat(e.target.value); if (isNaN(v)) return; if (k === "hdg") v = ((v % 360) + 360) % 360; A[k] = clamp(v, k === "alt" ? 0 : k === "spd" ? 150 : 0, k === "alt" ? 20000 : k === "spd" ? 1200 : 359); A.sm |= { spd: 1, hdg: 2, alt: 4 }[k]; MP.mf.befehl("apw", [k, A[k]]); };
    }
    { const W = this.apWerte(); [[1, "spd"], [2, "hdg"], [4, "alt"]].forEach((q) => { const on = !!(A.m & q[0]), b = P.querySelector('[data-x="' + q[0] + '"]'), i = P.querySelector('[data-ap="' + q[1] + '"]'); b.setAttribute("aria-pressed", String(on)); const x = t(on ? "apAn" : "apAu"); if (b.textContent !== x) b.textContent = x; if (!(A.sm & q[0]) && document.activeElement !== i) { A[q[1]] = W[q[1]]; i.value = W[q[1]]; } }); }   /* noch nicht gesetzt: der aktuelle Wert läuft mit */
    P.querySelector(".ef-aptog").textContent = t("apTog") + " · " + t("apSt" + st); P.querySelector(".ef-aptog").className = "ef-aptog" + (A.on ? " ef-on" : "");
    P.querySelector(".ef-apst").textContent = (st && A.m !== 7 ? this.apNamen(A.m) + ": " : "") + t("apSt" + st) + (st === 2 && A.m & 1 && this.apKuehl ? " · " + t("apKuehl").replace("{s}", Math.ceil(this.z.hitze())) : "") + (st === 2 && A.m & 1 && this.apMin ? " · " + fmt(t("apMinT"), { v: this.apMin }) : "") + (st === 2 && A.m & 4 && this.apLahm ? " · " + t("apLahmK") : "");
  }
  /* Regelung: liefert Eingaben wie ein Pilot (Nicken, Rollen, Schub); der Fly-by-Wire-Teil hält danach Bahnwinkel und Querneigung */
  /* Kurz vor dem Strömungsabriss zieht niemand weiter: Autopilot und Maussteuerung geben ab 5° vor dem Abrisswinkel nach (v0.62) */
  alphaGrenze(p) { const r = this.d.stall - this.flaps * 1.5 - this.alpha; return r < 5 ? Math.min(p, clamp((r - 2.5) * 0.25, -0.6, 0.6)) : p; }
  /* Fahrtreserve je Bild (Autopilot und Maus): fVs = Abrisstempo in dieser Kurve (m/s), fRes = Tempo / Abrisstempo, apB = geglättete Beschleunigung. Verliert er Fahrt, zählt schon das Tempo in 4 s */
  fahrt(dt) {
    const V = this.Vair || 0, sig = Math.sqrt(this.atm ? this.atm.sigma : 1); if (!this.air) { this.apV = null; this.apB = 0; }
    else { const a = this.apV == null ? 0 : clamp((V - this.apV) / Math.max(1e-3, dt), -6, 6); this.apV = V; this.apB = (this.apB || 0) + (a - (this.apB || 0)) * Math.min(1, dt / 1.5); }
    this.fVs = Math.max(1, (this.vsE || 1) / Math.sqrt(Math.max(0.5, Math.cos(this.bank || 0)))); this.fRes = (V + Math.min(0, this.apB || 0) * 4) * sig / this.fVs;
  }
  /* Bahnwinkel g so begrenzen, dass die Fahrt reicht (Maussteuerung und Autopilot). Wird er gerade schneller (nach dem Abheben), steigt er flach weiter, statt die Nase zu senken */
  fahrtGrenze(g) { const r = this.fRes; if (r < 1.42 && this.apB > 0.4) return Math.min(g, 0.05 + 0.04 * clamp((r - 1.1) / 0.3, 0, 1)); if (g > 0) g *= clamp((r - AP.halt) / 0.13, 0, 1); return r < AP.halt ? Math.min(g, -clamp((AP.halt - r) * 1.4, 0, 0.24)) : g; }
  apRegeln(dt, ctl) {
    const A = this.ap, V = this.v.length(), sig = Math.sqrt(this.atm ? this.atm.sigma : 1), ias = this.Vair * 3.6 * sig, alt = this.p.y - this.M.cg[1];
    this.apAktiv = !!(this.air && this.airT > 1 && V > 20 && !this.crashed);
    if (!this.apAktiv) { this.apG = null; this.apMin = 0; return; }
    /* Kurs: Fehler → Soll-Querneigung (höchstens 25°), Querneigung → Rolleingabe */
    if (A.m & 2) { const trk = Math.atan2(-this.v.x, this.v.z) / DEG, err = ((A.hdg - trk + 540) % 360) - 180, bT = clamp(err * 0.9, -25, 25) * DEG; ctl.roll = clamp((bT - this.bank) * 3, -1, 1); }   /* positive Querneigung = Rechtskurve */
    /* Höhe (neu in v0.62): Fehler → Steig- oder Sinkrate, höchstens AP.steig / AP.sink (m/s) und AP.winkel. Das Tempo geht immer vor:
       · reserve = Tempo / Abrisstempo (mit Gewicht, Klappen und Kurve). Unter 1,4 wird das Steigen weniger, bei 1,27 fliegt er waagerecht, darunter senkt er die Nase und holt Fahrt. Verliert er Fahrt, zählt schon das Tempo in 4 s
       · hält er auch das Tempo und ist zu langsam, steigt er nur so steil, wie der Schub ohne weiteren Fahrtverlust hergibt (Bahnwinkel + Beschleunigung) */
    const vs = this.fVs, res = this.fRes, vMin = AP.tempo * vs * 3.6, soll = Math.max(A.spd, vMin), VV = Math.max(30, V);
    this.apLahm = false;
    if (A.m & 4) {
      let gT = clamp((A.alt - alt) * 0.16, -AP.sink, AP.steig) / VV; gT = clamp(gT, -AP.winkel, AP.winkel);
      if (gT > 0) { const g0 = gT; gT = this.fahrtGrenze(gT); if (A.m & 1 && ias < soll - 8) gT = Math.min(gT, Math.max(0, this.gamma + this.apB / G - 0.004)); this.apLahm = res < 1.42 && gT < g0 * 0.5; }
      else gT = this.fahrtGrenze(gT); if (res < AP.halt && !(this.apB > 0.4)) this.apLahm = true;
      const w = this.apG == null ? this.gamma : this.apG, st = 1.7 / VV * dt; this.apG = w + clamp(gT - w, -st * (res < AP.halt ? 2.5 : 1), st);   /* weich: höchstens 0,17 g */
      ctl.pitch = this.alphaGrenze(clamp((this.apG - this.gamma) * 6, -0.7, 0.7));
    } else this.apG = null;
    if (this.apLahm && !(A.m & 1) && !(this.apWarnT > 0)) { this.apWarnT = 12; this.toast(t("apLahm")); } this.apWarnT = Math.max(0, (this.apWarnT || 0) - dt);
    if (!(A.m & 1)) return;
    /* Schub: Geschwindigkeitsfehler → Hebel (langsam nachführen) */
    const e = soll - ias; this.apMin = A.spd < vMin - 1 ? Math.ceil(vMin / 5) * 5 : 0; let max = 0.99;
    /* v0.49.9: Der Autopilot schont die Triebwerke. Vor der Warnung nimmt er den Schub unter 95 % N1 und bleibt dort, bis der Volllast-Timer ganz auf 0 ist */
    const hz = this.z.hitze(), idl = this.d.idle / 100, n1 = idl + (1 - idl) * this.n; if (hz <= 0) this.apKuehl = false; else if (hz >= HEISS_W - 1 || n1 < HEISS_P) this.apKuehl = true;
    if (this.apKuehl) { max = (0.93 - idl) / (1 - idl); if (this.thr > max) max = Math.max(max, this.thr - dt * 0.25); }
    this.thr = clamp(this.thr + clamp(e * 0.0012, -0.12, 0.12) * dt * 3, 0, max); this.revOk = false; this.hebel();
  }
  // Replay (v0.26): aus dem Pausenmenü
  replayStart() {
    if (MP.an) { const w = Zuschauer.warumNicht(this); if (w) { this.toast(t(w)); return; } this.pause(false); this.zs = new Zuschauer(this); return; }   /* v0.56: im Multiplayer live zuschauen */
    if (!this.rec || this.rec.n < 10) { this.toast(t("rpNone")); return; }
    if (!this.app.styleEditor) this.app.styleEditor = new StyleEditor(this.app);
    this.rp = new Replay(this);
  }
  zuschauEnde(k, n) { const z = this.zs; if (!z) return; this.zs = null; z.ende(); this.kameraStellen(10); if (k) this.app.toast(t(k).replace("{n}", n || ""), 6000); }
  replayEnde() {
    if (!this.rp) return; if (this.app.styleEditor) this.app.styleEditor.toggle(false);
    this.Z.replayEnde(); this.rp.ende(); this.rp = null; this.pause(true);
  }
  // Zustands-Fenster (v0.18): Werte aller Teile; Wartung nur im Stand
  zsPanel(neu) {
    const P = this.root.querySelector(".ef-zspan"); if (!P || P.hidden) return;
    const E = P.querySelector(".ef-zsein"); if (!E.firstChild) { E.innerHTML = this.Z.einstellHtml(); E.onchange = (e) => { const k = e.target.getAttribute("data-sc"); if (k) this.Z.einstellen(k, e.target.value); }; }
    const abs = (k, a, h) => '<section class="ef-zsab ' + k + '"><header><b>' + t(a) + "</b><p>" + t(a + "X") + "</p></header>" + h + "</section>", h = abs("ef-zsver", "zsVer", zustandHtml(this.z, this.app.lang, !!this.karriere)) + (this.karriere ? "" : abs("ef-zssch", "zsSch", this.ul.html(this.app.lang === "en") + this.Z.schadenHtml(this.zsAlle)));   /* v0.67: in der Karriere keine Schadensliste mehr, die zeigt nur ein Check */   /* v0.56: ein Fenster, zwei getrennte Bereiche */
    if (h !== this.zsH || neu) { this.zsH = h; P.querySelector(".ef-zsbody").innerHTML = h; }
    const frei = !this.air && this.v.length() < 1 && !this.crashed, b = P.querySelector('[data-fp="zswart"]'); if (b.disabled === frei) b.disabled = !frei;
  }
  gwSetzen(k, v) {
    if (!k || this.air || this.v.length() >= 1 || this.karriere) return; const d = this.d, alt = k === "fuel" ? this.fuel : d[k] || 0;
    if (k === "fuel") this.fuel = this.fuelSet = v; else if (k === "pax") d.pax = Math.min(v, d.seats || 0); else d.cargo = v;
    /* v0.25.5: keine Obergrenze mehr (weder Höchstzuladung noch 115 % MTOW): die Regler gehen frei bis zum Anschlag, auch über das MTOW */
    this.gwPanel(false); const i = this.root.querySelector('[data-gw="' + k + '"]'); if (i) i.value = k === "fuel" ? this.fuel : d[k] || 0;
  }
  anzeigen() {
    if (this.abAn !== this.crashed) { this.abAn = this.crashed; this.root.classList.toggle("ef-absturz", !!this.crashed); }
    const R = this.root, gl = R.querySelectorAll(".ef-glights span"), moving = Math.abs(this.gear - this.gearL) > 0.01;
    const ulB = (i) => { const f = this.ul.bein(i); return f != null && Math.abs(f - this.gearL) > 0.01; }, kl = this.Z.klemm.map((x, i) => x || ulB(i)), Lg = this.P.legs, bad = [Lg.some((L, i) => L.nose && (kl[i] || this.Z.beinWeg[i])), Lg.some((L, i) => !L.nose && L.A[0] + this.M.cg[0] > 0.3 && (kl[i] || this.Z.beinWeg[i])), Lg.some((L, i) => !L.nose && L.A[0] + this.M.cg[0] < -0.3 && (kl[i] || this.Z.beinWeg[i]))];
    gl.forEach((s, k) => { s.className = bad[k] && (this.gearL > 0.5 || kl.some(Boolean)) && !moving ? "ef-gbad" : this.gear > 0.98 && !moving ? "ef-gok" : moving ? "ef-gmov" : ""; });   /* v0.35: rot = Bein klemmt oder fehlt */
    R.querySelector('[data-lev="thr"] em').textContent = (this.thr >= 0 ? Math.round(this.thr * 100) + " %" : "REV " + Math.round(-this.thr * 100) + " %") + "\nN1 " + Math.round((this.d.idle / 100 + (1 - this.d.idle / 100) * this.n) * 100) + " %";
    const W = [], low = this.air && this.alpha > this.d.stall - this.flaps * 1.5 - 1.5;
    if (low) W.push("<b class='ef-wred'>" + t("fStall") + "</b>");
    this.ovsp = this.overspeed(); if (this.ovsp) W.push("<b class='ef-wred'>" + t("fOvsp") + "</b>");
    if (this.fuel <= 0) W.push("<b class='ef-wred'>" + t("fEmpty") + "</b>");
    if (!this.air && this.d.mtow && this.masse > this.d.mtow + 1) W.push("<b class='ef-wamber'>" + t("fUeber") + "</b>");
    if (this.sumpf && !this.air) W.push(this.sumpf === 3 ? "<b class='ef-wred'>" + t("fFest") + "</b>" : "<b class='ef-wamber'>" + t(this.sumpf === 2 ? "fSink" : "fWeich") + "</b>");
    if (this.air && this.gearL < 0.5 && this.hoehe < 250 && this.v.y < -2 && this.thr < 0.3) W.push("<b class='ef-wred'>" + t("fGearUnsafe") + "</b>");
    if (this.thr < 0) W.push(this.revDep > 0.02 ? "<b class='ef-wgreen'>" + t("fRev") + "</b>" : "<b class='ef-wamber'>" + t("fRevArm") + "</b>");
    if (this.handbrake) W.push("<b class='ef-wamber'>" + t("fHand") + "</b>"); else if (this.brakes) W.push("<b>" + t("fBrk") + "</b>");
    if (this.crashed) W.length = 0; else { this.ul.warnungen(W); zustandWarnungen(this.z).forEach((x) => W.push(x)); if (this.karriere) this.karriere.warnungen(W); } this.Z.warnungen(W);   /* v0.35: nach dem Absturz nur noch Feuer-Warnungen */   /* v0.18: Teile in schlechtem Zustand, überhitzte Triebwerke */
    const w = R.querySelector(".ef-fwarn"), h = W.join(""); if (w.innerHTML !== h) w.innerHTML = h;
    this.pfd();
  }
  // PFD: künstlicher Horizont mit Nick-Leiter, Querneigungs-Skala, Flugbahn-Symbol; Bänder für Geschwindigkeit und Höhe, Kurs unten
  /* K (v0.48): Anzeige umschalten: 1 = Fenster, 2 = durchsichtig, 3 = aus, dann wieder 1. Bleibt gespeichert */
  pfdModus(m, neu) { this.pfdM = m === 2 || m === 3 ? m : 1; this.root.classList.toggle("ef-pfdfrei", this.pfdM === 2); this.root.classList.toggle("ef-pfdaus", this.pfdM === 3); if (!neu) return; const S = this.app.settings; S.efPfd = this.pfdM; store.set(KEYS.settings, S); this.toast(t("fPfd" + this.pfdM)); }
  pfd() {
    if (this.pfdM === 3) return;
    const cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1), W = 460, H = 334;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px"; }
    const c = this.cx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const frei = this.pfdM === 2, TX = frei ? "#FFFFFF" : "#C3CEDB", TX2 = frei ? "#FFFFFF" : "#A6B4C6";   /* K (v0.48): 1 = Fenster, 2 = nur Zahlen und Linien, 3 = aus (CSS) */
    if (!frei) { c.fillStyle = "rgba(22,30,43,.84)"; c.fillRect(0, 0, W, H); }
    /* v0.48: Himmel, Boden und Nick-Leiter wandern mit dem Nicken hoch und runter, neigen sich aber nie zur Seite. Das Flugzeug-Symbol bleibt in der Mitte und zeigt die Querlage.
       Skala 3,6 px/° → ±30° um die Nase sichtbar (v0.28 bis v0.47 stand der Horizont ganz still) */
    const cx = W / 2, cy = 164, AR = 108, ppd = 3.6, th = this.pitchA / DEG, ph = this.bank;
    c.save(); c.beginPath(); c.rect(cx - AR, cy - AR, AR * 2, AR * 2); c.clip(); c.translate(cx, cy);
    const hz = clamp(th * ppd, -AR, AR); if (!frei) { c.fillStyle = "#6E97B5"; c.fillRect(-AR, -AR, AR * 2, AR + hz); c.fillStyle = "#80694F"; c.fillRect(-AR, hz, AR * 2, AR - hz); }
    c.translate(0, th * ppd); c.strokeStyle = "#EDF2F8"; c.lineWidth = frei ? 2.5 : 2; c.beginPath(); c.moveTo(-AR, 0); c.lineTo(AR, 0); c.stroke();
    c.font = "600 10px system-ui,sans-serif"; c.fillStyle = "#EDF2F8"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 1.2;
    for (let a = Math.max(-90, Math.ceil((th - 31) / 5) * 5); a <= Math.min(90, th + 31); a += 5) { if (!a) continue; if (frei) c.setLineDash(a < 0 ? [5, 4] : []); const y = -a * ppd, big = a % 10 === 0, hw = big ? 26 : 12; c.globalAlpha = big ? 0.9 : 0.55; c.beginPath(); c.moveTo(-hw, y); c.lineTo(hw, y); c.stroke(); if (big) { c.fillText(Math.abs(a), -hw - 11, y); c.fillText(Math.abs(a), hw + 11, y); } }
    c.setLineDash([]); c.globalAlpha = 1; c.restore();
    // Querneigungs-Skala (fest), Zeiger dreht mit dem Flugzeug
    c.save(); c.translate(cx, cy); c.strokeStyle = "#EDF2F8"; c.lineWidth = 1.5;
    [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60].forEach((a) => { const r = -Math.PI / 2 + a * DEG, L = a % 30 === 0 ? 12 : 7; c.beginPath(); c.moveTo(Math.cos(r) * (AR - 4), Math.sin(r) * (AR - 4)); c.lineTo(Math.cos(r) * (AR - 4 - L), Math.sin(r) * (AR - 4 - L)); c.stroke(); });
    c.fillStyle = "#EDF2F8"; c.beginPath(); c.moveTo(0, -AR + 4); c.lineTo(-5, -AR - 4); c.lineTo(5, -AR - 4); c.closePath(); c.fill();
    c.rotate(ph); c.fillStyle = "#EFAE8B"; c.beginPath(); c.moveTo(0, -AR + 18); c.lineTo(-6, -AR + 28); c.lineTo(6, -AR + 28); c.closePath(); c.fill(); c.restore();
    // Flugzeug-Symbol: fest in der Mitte, dreht mit der Querlage
    c.save(); c.beginPath(); c.rect(cx - AR, cy - AR, AR * 2, AR * 2); c.clip();
    c.translate(cx, cy); c.rotate(ph);
    c.strokeStyle = "rgba(0,0,0,.45)"; c.lineWidth = 7; c.beginPath(); c.moveTo(-62, 0); c.lineTo(-24, 0); c.lineTo(-24, 9); c.moveTo(62, 0); c.lineTo(24, 0); c.lineTo(24, 9); c.stroke();
    c.strokeStyle = "#EFAE8B"; c.fillStyle = "#EFAE8B"; c.lineWidth = 4; c.beginPath(); c.moveTo(-62, 0); c.lineTo(-24, 0); c.lineTo(-24, 9); c.moveTo(62, 0); c.lineTo(24, 0); c.lineTo(24, 9); c.stroke(); c.fillRect(-3, -3, 6, 6);
    if (this.v.length() > 15) {   /* Flugbahn-Symbol (wohin das Flugzeug wirklich fliegt), im Flugzeug-System: oben/unten = Anstellwinkel, seitlich = Schieben */
      const q = this.q, V = this.v, f = V.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(q)), up = V.dot(new THREE.Vector3(0, 1, 0).applyQuaternion(q)), lf = V.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(q));
      const gx = clamp(-Math.atan2(lf, Math.max(1, f)) / DEG * ppd, -AR + 14, AR - 14), gy = clamp(-Math.atan2(up, Math.max(1, f)) / DEG * ppd, -AR + 14, AR - 14);
      c.strokeStyle = "#A5DDB8"; c.lineWidth = 2; c.beginPath(); c.arc(gx, gy, 6, 0, Math.PI * 2); c.moveTo(gx - 16, gy); c.lineTo(gx - 6, gy); c.moveTo(gx + 6, gy); c.lineTo(gx + 16, gy); c.moveTo(gx, gy - 6); c.lineTo(gx, gy - 12); c.stroke();
    }
    c.restore();
    // Wind (v0.28): Pfeil relativ zur Flugrichtung, Richtung/Stärke
    { const wv = this.windV, sp = Math.hypot(wv.x, wv.z) * 3.6;
      if (sp > 1) { const ff = this.fwdFlat, from = ((Math.atan2(wv.x, -wv.z) / DEG) % 360 + 360) % 360, rel = Math.atan2(-(-wv.x * ff.z + wv.z * ff.x), -(wv.x * ff.x + wv.z * ff.z));
        const wx = cx - AR + 18, wy = cy - AR + 20; c.save(); c.translate(wx, wy); c.rotate(rel); c.strokeStyle = "#EDF2F8"; c.fillStyle = "#EDF2F8"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(0, 9); c.stroke(); c.beginPath(); c.moveTo(0, 11); c.lineTo(-4, 4); c.lineTo(4, 4); c.closePath(); c.fill(); c.restore();
        c.fillStyle = "#EDF2F8"; c.font = "600 10px system-ui,sans-serif"; c.textAlign = "left"; c.fillText(Math.round(from) + "°/" + Math.round(sp), wx + 12, wy + 1); } }
    // Bänder
    const tape = (x, val, step, lab, unit, w, left) => {
      c.save(); c.beginPath(); c.rect(x, cy - AR, w, AR * 2); c.clip(); if (!frei) { c.fillStyle = "rgba(15,21,30,.78)"; c.fillRect(x, cy - AR, w, AR * 2); }
      const px = 2 * AR / (step * 8); c.strokeStyle = TX; c.fillStyle = TX; c.font = "600 11px system-ui,sans-serif"; c.textBaseline = "middle"; c.textAlign = left ? "right" : "left"; c.lineWidth = 1;
      const v0 = Math.floor((val - step * 5) / step) * step;
      for (let s = Math.max(0, v0); s <= val + step * 5; s += step) { const y = cy - (s - val) * px; if (frei && Math.abs(y - cy) < 17) continue; c.beginPath(); c.moveTo(left ? x + w : x, y); c.lineTo(left ? x + w - 8 : x + 8, y); c.stroke(); c.fillText(String(Math.round(s)), left ? x + w - 11 : x + 11, y); }
      c.restore();
      c.fillStyle = "#1A2331"; c.strokeStyle = "#EFAE8B"; c.lineWidth = 1.5; if (!frei) c.fillRect(x - 2, cy - 12, w + 4, 24); c.strokeRect(x - 2, cy - 12, w + 4, 24);
      c.fillStyle = "#fff"; c.font = "700 14px system-ui,sans-serif"; c.textAlign = "center"; c.fillText(lab, x + w / 2, cy + 1);
      c.fillStyle = TX2; c.font = "600 10px system-ui,sans-serif"; c.fillText(unit, x + w / 2, cy - AR - 8);
    };
    /* seit v0.12: Geschwindigkeits-Band = angezeigte Geschwindigkeit (IAS, wie im echten Cockpit: in der Höhe kleiner als das wahre Tempo), Höhe über Meer */
    const kmh = this.Vair * 3.6, ias = kmh * Math.sqrt(this.atm.sigma), alt = Math.max(0, this.p.y - this.M.cg[1]);
    tape(10, ias, 20, String(Math.round(ias)), "km/h IAS", 62, true); tape(W - 72, alt, alt > 1500 ? 100 : 20, String(Math.round(alt)), "m", 62, false);
    // Steigen/Sinken
    c.fillStyle = this.v.y < -4 ? "#EFAE8B" : TX; c.font = "600 11px system-ui,sans-serif"; c.textAlign = "center";
    c.fillText(t("fVs") + " " + (this.v.y >= 0 ? "+" : "") + this.v.y.toFixed(1) + " m/s", W - 41, cy + AR + 12);
    c.fillStyle = TX; c.fillText(Math.round(ias / 1.852) + " kt · " + Math.round(alt * 3.281) + " ft · TAS " + Math.round(kmh) + " km/h" + (this.hoehe < 750 && alt > 1 ? " · RA " + Math.round(this.hoehe) + " m" : ""), W / 2, H - 9);
    c.fillText(t("fGs") + " " + Math.round(Math.hypot(this.v.x, this.v.z) * 3.6), 41, cy + AR + 12);
    if (this.mach > 0.2) c.fillText("M " + this.mach.toFixed(2).replace(/^0/, ""), 41, cy + AR + 26);
    // Kurs
    const hdg = ((Math.atan2(-this.fwdFlat.x, this.fwdFlat.z) / DEG) % 360 + 360) % 360, hy = H - 34;
    c.save(); c.beginPath(); c.rect(cx - AR, hy - 12, AR * 2, 24); c.clip(); if (!frei) { c.fillStyle = "rgba(15,21,30,.78)"; c.fillRect(cx - AR, hy - 12, AR * 2, 24); }
    c.strokeStyle = TX; c.fillStyle = TX; c.font = "600 10px system-ui,sans-serif"; c.lineWidth = 1;
    for (let a = Math.floor((hdg - 40) / 5) * 5; a <= hdg + 40; a += 5) { const x = cx + (a - hdg) * 2.6, A = ((a % 360) + 360) % 360; c.beginPath(); c.moveTo(x, hy - 12); c.lineTo(x, hy - (A % 10 === 0 ? 4 : 8)); c.stroke(); if (A % 10 === 0) c.fillText(A === 0 ? "N" : A === 90 ? (PR.lang === "en" ? "E" : "O") : A === 180 ? "S" : A === 270 ? (PR.lang === "en" ? "W" : "W") : String(A / 10).padStart(2, "0"), x, hy + 5); }
    c.restore(); c.fillStyle = "#EFAE8B"; c.beginPath(); c.moveTo(cx, hy - 12); c.lineTo(cx - 5, hy - 19); c.lineTo(cx + 5, hy - 19); c.closePath(); c.fill();
    // Kerosin und Klappen
    c.fillStyle = TX; c.font = "600 11px system-ui,sans-serif"; c.textAlign = "left";
    c.fillText(t("fFuel") + " " + Math.round(this.fuel).toLocaleString(PR.lang === "en" ? "en" : "de") + " l (" + Math.round(this.fuel / this.d.tank * 100) + " %)", 12, 12);
    const gs = Math.hypot(this.v.x, this.v.z), rw = this.lps > 0 && gs > 20 ? this.fuel / this.lps * gs / 1000 : null, nf = (v, d) => v.toLocaleString(PR.lang === "en" ? "en" : "de", { maximumFractionDigits: d, minimumFractionDigits: d });
    c.fillText(nf(this.lps, 2) + " l/s" + (rw != null ? " · " + t("fRange") + " ≈ " + nf(Math.round(rw), 0) + " km" : ""), 12, 27);
    c.textAlign = "right"; c.fillText("GW " + nf(this.masse / 1000, 1) + " t", W - 12, 27);   /* Gesamtgewicht, sinkt mit dem Kerosin */
    c.fillText(t("fFlaps") + " " + FLAP_TXT[this.flapI] + (Math.abs(this.flaps - FLAP_POS[this.flapI]) > 0.01 ? " …" : "") + " · α " + this.alpha.toFixed(1) + "°", W - 12, 12);
  }
  // ---------- Schleife ----------
  /* Weicher Boden (v0.38): Radspuren und Erdbrocken, dazu die Meldung, ob das Flugzeug feststeckt (this.sumpf: 0 nein, 1 rollt, 2 eingesunken, 3 steckt fest) */
  weicherBoden(dt) {
    const Z = this.Z; let n = 0, need = 0; const Vg = Math.hypot(this.v.x, this.v.z);
    this.legs.forEach((S, i) => {
      const Lg = this.P.legs[i]; if (!S.on || !(S.tief > 0.01) || this.crashed || Z.sb.an) { S.rl = null; return; }
      n += Lg.nose ? 0 : 1; need += (S.Nm || 0) * (0.05 + S.tief * 1.3);
      const P = (this.tmp.rP || (this.tmp.rP = v3())).set(Lg.A[0], Lg.A[1] - Lg.Lr + S.c - Lg.R, Lg.A[2]).applyQuaternion(this.q).add(this.p), g = this.world.ground(P.x, P.z, this.tmp.rG || (this.tmp.rG = {}), P.y + 1); if (g.kind !== "terrain") { S.rl = null; return; } P.y = g.h;
      if (!S.rl) { S.rl = P.clone(); return; } const d = Math.hypot(P.x - S.rl.x, P.z - S.rl.z); if (d < 0.8) return;
      if (d < 12) { Z.fx.spur(S.rl, P, Lg.nose ? 0.35 : 0.9, "erde", this.simT); (this.rille || (this.rille = [])).push([P.x, P.z, Lg.nose ? 0.4 : 0.75]); if (Vg > 4 && Math.random() < 0.35) Z.fx.dreck(P, this.v, 1); } S.rl.copy(P);
    });
    this.rilleT = (this.rilleT || 0) + dt; if (this.rille && this.rille.length && this.rilleT > 0.6) { this.rilleT = 0; this.rille.forEach((r) => Z.grasQ.push(r)); this.rille.length = 0; Z.grasWeg(); }
    need += (this.masse - Z.mWeg) * G * Math.sin(this.pitchA || 0);   /* bergauf braucht mehr */
    const max = this.fuel > 0 ? N1_VOLL * this.d.thrust * 1000 * this.nEng * this.z.schubMittel() * (this.atm ? schubFaktor(this.atm.sigma, this.mach || 0) : 1) : 0, alt = this.sumpf || 0;
    this.sumpf = !n || this.air ? 0 : Vg > (alt > 1 ? 1.2 : 0.4) ? 1 : need > max * 0.97 ? 3 : 2; this.sumpfT = this.sumpf === alt ? (this.sumpfT || 0) + dt : 0;
    if (this.sumpf === 3 && this.sumpfT > 1.2 && !this.sumpfAn) { this.sumpfAn = true; this.app.toast(t("fFestT"), 6500); } if (!this.sumpf) this.sumpfAn = false;
  }
  update(dt) {
    this.dtAnz = Math.min(dt, 0.1);
    if (this.rp) { this.rp.update(Math.min(dt, 0.1)); this.inn.rauschen(dt); this.bl.update(); this.fs.update(); return; }
    if (this.leer) { const q = this.fuss.pl ? this.fuss.pl.p : this.p; this.p.set(q.x, q.y + 2, q.z); this.v.set(0, 0, 0); }
    if (!this.paused && !this.leer && MP.mf.folgt()) {   /* v0.53: der andere steuert, hier wird nur gezeigt */
      const gH = this.p.y - this.M.cg[1] - (this.hoehe || 0); this.gH = gH; this.wind.tick(dt); this.wind.at(this.tmp.wb || (this.tmp.wb = v3()).set(this.p.x, gH + 2, this.p.z), 2, this.windB); this.wind.at(this.p, this.hoehe || 0, this.windV); this.windS.lerp(this.windV, 1 - Math.exp(-dt / 1.5));
      MP.mf.folgen(this, dt); this.Z.vPrev = null; this.Z.update(dt); this.rauchAusstoss(dt); this.td = null;
    } else if (!this.paused && !this.leer) {
      const ctl = this.steuer(dt); this.brakes = ctl.brake;
      {   /* Wind (v0.28): einmal je Bild am Flugzeug und in Bodennähe (Rauch) */
        const gH = this.p.y - this.M.cg[1] - (this.hoehe || 0); this.gH = gH; this.wind.tick(dt);
        this.wind.at(this.tmp.wb || (this.tmp.wb = v3()).set(this.p.x, gH + 2, this.p.z), 2, this.windB);
        this.wind.at(this.p, this.hoehe || 0, this.windV); this.windS.lerp(this.windV, 1 - Math.exp(-dt / 1.5));
      }
      if (this.Z.sb.an) { this.Z.vorbereiten(dt); this.Z.sb.schritt(dt); this.air = false; }   /* v0.37: verformbarer Körper, bis wirklich jedes Stück liegt */
      else if (!(this.crashed && this.Z.halt) || this.Z.wp.n) { const h = dt / SUB; this.Z.vorbereiten(dt); for (let i = 0; i < SUB && !this.Z.sb.an; i++) { this.schritt(h, ctl); this.Z.nachSchritt(); } }   /* v0.35: auch nach dem Absturz weiter, bis alles steht */
      this.ul.tick(dt); this.Z.update(dt);
      this.simT += dt; this.rec.push(this.simT, this);   /* Aufnahme fürs Replay (v0.26) */
      this.rauchAusstoss(dt); this.weicherBoden(dt);
      if (this.td && this.td.age >= 0.35) this.tdAuswerten();
      {   /* Verschleiß (v0.18): Leistung N1, rollende Hauptfahrwerke bremsen */
        const run = this.fuel > 0 && !this.crashed && !this.motorAus, idl = this.d.idle / 100, rolling = this.legs.some((S, i) => S.on && !this.P.legs[i].nose) && this.v.length() > 0.5;
        this.z.tick(dt, run ? idl + (1 - idl) * this.n : 0, idl, run, !this.crashed && this.brakes > 0 && rolling);
      }
      // Lenkwinkel Bugrad (Tempo-abhängig: Lenkrad im Stand, Pedale bei Tempo)
      const kmh = this.v.length() * 3.6, sMax = lerp(this.d.steer, this.d.steerFast, clamp((kmh - 10) / 50, 0, 1)) * DEG;
      const sR = clamp(this.d.steerRate || 25, 1, 400) * DEG * dt;   /* v0.28.2: Lenkgeschwindigkeit des Bugrads (°/s, in den Flugzeug-Daten einstellbar) */
      this.legs.forEach((S, i) => { if (this.P.legs[i].nose) { const z = -ctl.yaw * sMax; S.steer = (S.steer || 0) + clamp(z - (S.steer || 0), -sR, sR); } });
    }
    this.darstellen(dt, this.paused ? 0 : (this.dtAnz || 0.016));
    this.fuss.update(dt); if (this.karriere) this.karriere.update(dt); this.inn.update(dt);
    this.kameraStellen(dt); if (MP.an) MP.namen(this); this.ton(); this.quietschen();
    if (!this.paused) { this.wache.tick(Math.min(dt, 0.1)); this.atc.update(dt); } this.bl.update(); this.handy.update();
    {   /* v0.28: Rauch, Karte, Wind-Fenster, Flugzeugschatten, Overspeed-Klacker */
      const wdt = this.paused ? 0 : Math.min(dt, 0.1), wB = this.windB; this.rauch.update(wdt, (q, o) => o.copy(wB));
      this.mm.update(dt); this.windUI.update(dt, this.windV, this.fwdFlat); this.lauf.tick(Math.min(dt, 0.1)); this.wetter.lage(); this.zeit.lage(Math.min(dt, 0.1)); this.regen.update(dt); if (this.wkE) this.wkE.update(dt); this.fs.update(); this.klacker(dt);
    }
    this.abd.update(dt, this.paused || !!this.rp); this.anzeigen(); this.Z.sb.bild();
    if (this.gwAuf && (this.gwT = (this.gwT || 0) + dt) > 0.5) { this.gwT = 0; this.gwPanel(false); }
    if (this.zsAuf && (this.zsT = (this.zsT || 0) + dt) > 0.25) { this.zsT = 0; this.zsPanel(false); }
  }
  /* v0.70: Wolken-Editor über dem Flug */
  wolkenEd(an) { an = an == null ? !this.wkE : an; if (an && !this.wkE) this.wkE = new WolkenEditor(this.app, { zu: () => this.wolkenEd(false) }); else if (!an && this.wkE) { this.wkE.dispose(); this.wkE = null; } }
  /* Darstellung des Flugzeugs (Lage, Fans, Klappen, Federung, Kondensstreifen); auch vom Replay benutzt (v0.26) */
  darstellen(dt, ctDt) {
    const P = this.P, q = this.q;
    P.group.position.copy(this.p); P.group.quaternion.copy(q);
    if (this.ct) { this.ctLoc.forEach((l, i) => this.ctPos[i].copy(l).applyQuaternion(q).add(this.p)); this.ct.update(ctDt, this.ctPos, ctStaerke(this.p.y), this.fuel > 0 && !this.crashed && this.n > 0.25); }
    if (P.fans && P.fans.length) {   /* Turbinen-Fans drehen (seit v0.15.4): Drehzahl folgt dem Triebwerk; bei hoher Drehzahl gedeckelt, sonst „rückwärts“ durch das Bildtempo */
      const wf = this.fuel > 0 && !this.crashed && !this.nass && !this.motorAus ? 1.5 + 13 * this.n : 0; this.fanW = (this.fanW || 0) + (wf - (this.fanW || 0)) * Math.min(1, dt * (wf > this.fanW ? 0.7 : 0.35));
      P.fans.forEach((F) => { F.a += F.dir * this.fanW * dt; F.node.rotation.z = F.a; });
    }
    if (P.props && P.props.length) {   /* Propeller drehen (seit v0.14): Drehzahl folgt dem Triebwerk, schnell = Scheibe statt einzelner Blätter */
      const wz = this.fuel > 0 && !this.crashed && !this.nass && !this.motorAus ? 5 + 60 * this.n : 0; this.propW = (this.propW || 0) + (wz - (this.propW || 0)) * Math.min(1, dt * 0.8);
      P.props.forEach((pp) => { pp.a += pp.dir * this.propW * dt; pp.rotor.rotation.z = pp.a; pp.disc.material.opacity = clamp((this.propW - 18) / 30, 0, 1) * 0.3; });
    }
    {   /* Klappen und Luftbremsen (v0.22), Querruder und Höhenruder (v0.29, Stellmotor: weich, ~0,15 s) */
      const kk = this.rp && !(dt > 0) ? 1 : 1 - Math.exp(-Math.max(0, dt) * 7);   /* Replay angehalten/gesprungen: Ruder sofort richtig stellen */
      this.ailS = (this.ailS || 0) + ((this.crashed ? 0 : this.ruderR || 0) - (this.ailS || 0)) * kk; this.elvS = (this.elvS || 0) + ((this.crashed ? 0 : this.ruderP || 0) - (this.elvS || 0)) * kk; this.rudS = (this.rudS || 0) + ((this.crashed ? 0 : this.ruderY || 0) - (this.rudS || 0)) * kk;
      if (P.teile) P.teile.forEach((q, qi) => { const ty = q.pt.t; if (ty === "tail") { q.setze(this.elvS, this.ailS); return; } if (ty === "flap" || ty === "brake" || ty === "track") { this.ul.stellen(q, qi); return; } if (ty === "luke") { q.setze(this.lk.s[this.lkI[qi]]); return; } q.setze(ty === "ail" ? this.ailS : ty === "rud" ? this.rudS : this.elvS); });
    }
    if (P.flex && !this.Z.flexSteht()) {   /* Flügelbiegung (v0.21): nur Optik. Auf den Rädern trägt der Rumpf, in der Luft folgt das Gewicht des Flügels dem Lastvielfachen */
      const gf = this.legs.reduce((q, S) => q + (S.on ? 1 : 0), 0) / Math.max(1, this.legs.length), nA = this.crashed ? 0 : clamp(this.nA || 0, -2, 6);
      /* v0.28: Trägheit beim Aufsetzen. Bremst das Fahrwerk den Rumpf nach unten ab (Beschleunigung nach oben), drücken die Flügel mit ihrem Gewicht
         nach – das Lastvielfache der Flügelmassen ist dann 1 + a/g. Danach schwingen sie über die Feder in wingflex.js nach. */
      const dtv = Math.max(1e-3, dt), ay = this.vyAlt == null ? 0 : (this.v.y - this.vyAlt) / dtv; this.vyAlt = this.v.y; this.aUp += (clamp(ay, -40, 60) - this.aUp) * Math.min(1, dt * 30);
      const nIn = 1 + clamp(this.aUp / G * 1.4, -1, 5);
      P.flex.step(Math.min(dt, 0.1), nA, nA * (1 - gf) + gf * nIn, this.masse, this.fuel * KEROSIN);
    }
    if (this.kond) {   /* Kondensation über den Flügeln (v0.37): bei jedem zweiten Start in den ersten ~20 s nach dem Abheben, in Schüben */
      const tt = this.rp ? this.rp.t : this.simT; if (!this.rp && this.air && !this.crashed && this.airT > 0.4 && !this.kLuft && this.hoehe != null && this.hoehe < 40 && this.v.y > 0.5) { this.kLuft = true; this.konds.push([this.simT, Math.random() < 0.5, Math.random() * 9]); } if (!this.rp && !this.air) this.kLuft = false;
      let k = 0; for (let i = this.konds.length - 1; i >= 0; i--) { const K = this.konds[i]; if (K[0] > tt) continue; if (K[1]) { const u = tt - K[0], sch = 0.5 + 0.5 * Math.sin(u * 2.2 + K[2]) + 0.35 * Math.sin(u * 5.4 + K[2] * 2); k = clamp(sch * 0.95, 0, 1) * clamp(u / 0.8, 0, 1) * clamp((21 - u) / 5, 0, 1); } break; }
      if (this.crashed || !this.air || (this.Z && this.Z.unfall && !this.rp)) k = 0; this.kond.update(ctDt, k, this.p, q, P.flex ? (x) => P.flex.defAt(x) : null);
    }
    if (P.tueren) P.tueren.forEach((T) => { const st = tuerStand(T.D, this.doorT || 0); tuerStellen(T.node, T.D, st[0], st[1], T.sx); });   /* Türen (v0.30) */
    if (this.blk) { this.blk.update(1 - (this.eng.tagK == null ? 1 : this.eng.tagK), !this.leer && !this.crashed && !(this.Z && this.Z.unfall) && this.P.group.visible, this.eng.camera, 0); this.tbl.update(); }
    let bc = 0, bn = 0, bs = 0; P.legs.forEach((L, i) => { const S = this.legs[i]; if (!S.on) S.c = Math.max(0, S.c - dt * 0.6); if (L.paar) { bc += S.c; bs += S.spin; bn++; } });   /* v0.67: Doppelrad am Bug federt und dreht gemeinsam */
    P.legs.forEach((L, i) => { const S = L.paar && bn > 1 ? { c: bc / bn, spin: bs / bn, steer: this.legs[i].steer } : this.legs[i]; if (this.Z.beinAb(i)) return; beinStellen(L, Math.min(S.c, L.nose ? this.d.travelNose : this.d.travelMain), 1 - this.Z.gearLeg(i), S.steer, S.spin); });
    this.drehgestelle(dt);
    if (this.wb) {   /* Wirbelschleppen (v0.28): Sinkflug, Schub unter 20 %, Klappen draußen, unter 750 m über Grund */
      const q2 = this.q, fx = P.flex, l = (this.tmp.lw || (this.tmp.lw = v3())).set(1, 0, 0).applyQuaternion(q2), rt = (this.tmp.rw || (this.tmp.rw = v3())).copy(l).negate();
      this.tipLoc.forEach((t0, k) => { this.tipW[k].copy(t0); if (fx) this.tipW[k].y += fx.defAt(this.tipX); this.tipW[k].applyQuaternion(q2).add(this.p); });
      const h = this.hoehe == null ? 1e9 : this.hoehe, an = this.air && !this.crashed && this.v.y < -0.5 && this.n < 0.2 && this.flaps > 0.05 && h < 750;
      const ziel = an ? (1 - clamp((h - 650) / 100, 0, 1)) * clamp(this.Vair / Math.max(30, this.vrRef), 0.55, 1.1) : 0;
      const gH = this.gH || 0, W = this.wind;
      this.wb.update(ctDt, this.tipW, ziel, (q, o) => W.at(q, q.y - gH, o), rt, this.eng.camera);
    }
    this.fwdFlat = (this.fwdFlat || v3()).set(0, 0, 1).applyQuaternion(q); this.fwdFlat.y = 0; if (this.fwdFlat.lengthSq() < 1e-6) this.fwdFlat.set(0, 0, 1); this.fwdFlat.normalize();
    this.hoehe = Math.max(0, this.p.y - this.M.cg[1] - Math.max(this.Z.wp.wy, this.world.ground(this.p.x, this.p.z, this.tmp.gh || (this.tmp.gh = {})).h));   /* v0.39.9: Höhe über dem Wasser, nicht über dem Meeresgrund */
  }

  /* Drehgestelle (v0.28, nur Optik): Feder um das Gelenk in der Mitte; in der Luft hängen die hinteren Räder tiefer (BOGIE_LUFT).
     Kein Rad darf unter den Boden: berührt das hintere zuerst, dreht der Boden das Gestell flach – so kommen die Räder nacheinander auf und wippen nach. */
  drehgestelle(dt) {
    const P = this.P; if (!P.legs.some((L) => L.bog)) return; dt = Math.min(dt, 0.05);
    P.group.updateMatrixWorld(true);
    const T = this.tmp, u = (T.bu || (T.bu = v3())).set(0, 1, 0).applyQuaternion(this.q), f = (T.bf || (T.bf = v3())).set(0, 0, 1).applyQuaternion(this.q), pw = T.bp || (T.bp = v3());
    P.legs.forEach((L, li) => {
      const B = L.bog; if (!B || this.Z.beinAb(li)) return;
      const unten = this.gear > 0.98, a0 = unten ? BOGIE_LUFT : 0, w = 2 * Math.PI * 1.6, z = 0.16;
      if (dt > 0) { B.v += (-w * w * (B.a - a0) - 2 * z * w * B.v) * dt; B.a += B.v * dt; }
      if (unten) {
        B.node.getWorldPosition(pw); const gh = this.world.ground(pw.x, pw.z, T.bg || (T.bg = {}), pw.y).h, H = pw.y - gh + (this.legs[li].ein || 0);
        const viol = (a) => { const c = Math.cos(a), s = Math.sin(a); let m = 1e9; B.pts.forEach((q) => { const y = q.y * c - q.z * s, zz = q.y * s + q.z * c; m = Math.min(m, H + (y - q.R) * u.y + zz * f.y); }); return m; };
        if (viol(B.a) < 0) {
          let best = B.a, bv = -1e9, ok = null;
          for (let a = B.a; a <= 0.6; a += 0.015) { const vv = viol(a); if (vv >= 0) { ok = a; break; } if (vv > bv) { bv = vv; best = a; } }
          B.a = ok != null ? ok : best; if (B.v < 0) B.v = 0;
        }
      }
      B.node.rotation.x = B.a;
    });
  }
  /* Reifenrauch (v0.28): 0,35 s lang an der Aufsetzstelle, bei Jets danach senkrechte Wirbel durch den Triebwerksstrahl. Läuft im Flug und im Replay. */
  rauchAusstoss(dt) {
    this.legs.forEach((S, i) => {
      const R = S.smk; if (!R) return; R.t -= dt;
      if (S.cp && R.t > 0) { R.acc += dt * 620 * R.k; const n = Math.floor(R.acc); R.acc -= n; if (n) { this.rauch.emit(S.cp, this.v, R.k, n); R.c.addScaledVector(S.cp, n); R.n += n; } R.ct = (R.ct || 0) + dt; }
      /* Jets: alle ~0,12 s Rauch-Strecke ein eigener Wirbel, alle setzen etwa 0,45 s nach dem Aufsetzen ein (Strahl der Triebwerke zieht durch) */
      if (this.jet && R.n && (R.ct >= 0.12 || R.t <= 0)) { this.rauch.wirbel(R.c.multiplyScalar(1 / R.n), this.P.legs[i].sx ? -1 : 1, R.k, Math.max(0.1, 0.45 - (0.35 - Math.max(0, R.t)))); R.c.set(0, 0, 0); R.n = 0; R.ct = 0; }
      if (R.t <= 0) S.smk = null;
    });
  }
  /* Replay (v0.28.2): Geschwindigkeit aus den Positionen, Aufsetzen der Hauptfahrwerke erkennen → Rauch; Wirbelschleppen laufen über darstellen() */
  replayEffekte(adv, sprung) {
    const T = this.tmp, pl = T.rpP || (T.rpP = v3().copy(this.p));
    if (sprung) { this.rauch.clear(); this.wb.clear(); this.legs.forEach((S) => { S.smk = null; }); this.rpOn = null; }
    if (adv > 0) { this.v.copy(this.p).sub(pl).multiplyScalar(1 / adv); if (this.v.length() > 400) this.v.set(0, 0, 0); }
    pl.copy(this.p); this.Vair = this.v.length();
    const on = this.legs.map((S) => S.on), q = this.q, u = (T.rpU || (T.rpU = v3())).set(0, 1, 0).applyQuaternion(q);
    if (this.rpOn && adv > 0) this.legs.forEach((S, i) => {
      const Lg = this.P.legs[i]; if (Lg.nose) return;
      if (on[i] && !this.rpOn[i] && Math.hypot(this.v.x, this.v.z) > 20) { const A = (T.rpA || (T.rpA = v3())).set(Lg.A[0], Lg.A[1], Lg.A[2]).applyQuaternion(q).add(this.p), gr = this.world.ground(A.x, A.z, T.rpG || (T.rpG = {}), A.y); if (gr.kind && gr.kind !== "terrain") S.smk = { t: 0.35, k: clamp(Math.hypot(this.v.x, this.v.z) / 70, 0.45, 1), n: 0, c: v3(), acc: 0 }; }
      if (S.smk) { const A = (T.rpA || (T.rpA = v3())).set(Lg.A[0], Lg.A[1], Lg.A[2]).applyQuaternion(q).add(this.p); (S.cp || (S.cp = v3())).copy(A).addScaledVector(u, -(Lg.Lr - S.c) - Lg.R); }
    });
    this.rpOn = on;
    if (this.rp) this.Z.replay(this.rp.t, adv, sprung);   /* v0.35: Bruch, Trümmer, Feuer und Spuren im Replay */
    this.rauchAusstoss(adv); const wB = this.windB; this.rauch.update(adv, (p, o) => o.copy(wB));
  }
  /* Overspeed (v0.28): unter 3000 m und ab 60 % der Höchstgeschwindigkeit (IAS) → Warnung und Klacker-Ton */
  overspeed() { const ias = this.Vair * 3.6 * Math.sqrt(this.atm ? this.atm.sigma : 1), alt = this.p.y - this.M.cg[1]; return !this.crashed && this.air && alt < 3000 && ias >= (this.d.vmo || 0.6 * this.d.vmax); }
  klacker(dt) {
    if (!this.ovsp || !this.sndAn || this.paused) { this.klT = 0; return; } this.klT = (this.klT || 0) - dt; if (this.klT > 0) return; this.klT = 0.12;
    const c = audioCtx(); if (!c) return; const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime;
    o.type = "square"; o.frequency.value = 2600; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.06, t0 + 0.003); g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.035);
    o.connect(g); g.connect(masterOut(c)); o.start(t0); o.stop(t0 + 0.04);
  }
  /* Cockpit-Blick ohne eigene Vorgabe (mdl.auge): vorne oben, aber nie unter der Dachlinie, sonst schaut man von innen gegen den Rumpf (v0.57) */
  augeAuto() {
    if (!this.augeV) { const b = this.M.body, cg = this.M.cg, m = this.d.mdl.body, z = b.z1 - Math.min(4, (b.z1 - b.z0) * 0.1); let y = b.y1 - 0.9; m.f.forEach((f) => f.v.forEach((i, k) => { const A = m.p[i], B = m.p[f.v[(k + 1) % f.v.length]]; if ((A[2] - z) * (B[2] - z) > 0 || A[2] === B[2]) return; const u = (z - A[2]) / (B[2] - A[2]); if (Math.abs(A[0] + (B[0] - A[0]) * u) < 0.4) y = Math.max(y, A[1] + (B[1] - A[1]) * u + 0.14); })); this.augeV = new THREE.Vector3(0, y - cg[1], z - cg[2]); }
    return this.augeV.clone();
  }
  kameraStellen(dt) {
    if (this.zs) { this.zs.kamera(dt); return; }
    if (this.fuss.an) { this.fuss.kamera(dt); return; }
    const cam = this.eng.camera, q = this.q, L = this.look;   /* seit v0.11: der eingestellte Blick bleibt, kein automatisches Zurückdrehen (Pos1 = zurück) */
    if (this.camMode === 1 && this.inn && this.inn.an) this.inn.kamera(dt, cam);   /* v0.64: aus den Augen der Figur */
    else if (this.camMode === 2 && this.inn && this.inn.an) this.inn.freiKamera(dt, cam);
    else if (this.camMode === 1) {   // Cockpit: vorne oben im Rumpf, Blick in Flugrichtung
      const b = this.M.body, cg = this.M.cg, au = this.d.mdl.auge, off = au ? new THREE.Vector3(au[0] - cg[0], au[1] - cg[1], au[2] - cg[2]) : this.augeAuto();
      cam.position.copy(off.applyQuaternion(q).add(this.p));
      const lq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-L.pitch, Math.PI + L.yaw, 0, "YXZ"));
      cam.quaternion.copy(q).multiply(lq);
      if (this.pan.x || this.pan.y) { const P = this.pan; cam.position.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), P.x); cam.position.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), P.y); }   /* v0.29.4: Mausrad gedrückt = Kamera seitlich versetzen */
      if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
    } else {   // Verfolger: „flug“ = folgt dem Kurs (in der Luft auch halb dem Nicken), „welt“ = starr an den Welt-Achsen (Blick 0 = Richtung +Z)
      this.camQ.slerp(q, Math.min(1, dt * 2.2));
      const e = new THREE.Euler().setFromQuaternion(this.camQ, "YXZ");
      this.camPF += ((this.air ? 0.5 : 0) - this.camPF) * Math.min(1, dt * 0.8);   /* am Boden nicht mitnicken: so sieht man das Einfedern und Nachschwingen */
      const yaw = this.camRef === "welt" ? L.yaw : e.y + L.yaw, pit = this.camRef === "welt" ? 0.16 + L.pitch : e.x * this.camPF + 0.16 + L.pitch + (this.camAb = (this.camAb || 0) + ((this.crashed ? 0.2 : 0) - (this.camAb || 0)) * Math.min(1, dt * 0.7));   /* v0.37: nach dem Absturz steigt die Kamera etwas, damit man das Wrack sieht */
      const cq = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(pit, -1.45, 1.45), yaw, 0, "YXZ"));
      const off = new THREE.Vector3(0, 0, -this.camDist).applyQuaternion(cq), tgt = this.p.clone().addScaledVector(new THREE.Vector3(0, 1, 0), this.M.H * 0.3);
      if (!this.air && !this.crashed) { const hl = this.world.objs.hl.find((o) => { const h = halleVon(o.e), q = lokal(o.e, this.p.x, this.p.z); if (Math.abs(q.x) > h.W / 2 || q.z > 60 || q.z < -h.D || this.p.y > o.e.y + h.H) return false; return q.z < 0 || Math.abs(lokal(o.e, tgt.x + off.x, tgt.z + off.z).x) < h.W / 2; }); if (hl) { const s = strahl(hl.e, tgt, tgt.clone().addScaledVector(off, 1.03)); if (s < 1) off.multiplyScalar(Math.max(0.12, s - 0.03)); } }   /* v0.54: steht das Flugzeug im Hangar, (oder rollt es gerade hinaus), bleibt die Kamera auch drin, statt von außen auf die Wand zu schauen */
      cam.position.copy(tgt).add(off);
      const gh = Math.max(this.Z.wp.wy, this.world.ground(cam.position.x, cam.position.z, this.tmp.gc || (this.tmp.gc = {})).h) + 1.5; if (cam.position.y < gh) cam.position.y = gh;
      cam.lookAt(tgt);
      if (this.pan.x || this.pan.y) { const P = this.pan; cam.position.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), P.x).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), P.y); if (cam.position.y < gh) cam.position.y = gh; }   /* v0.29.4: Kamera versetzen, Blickrichtung bleibt */
      if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    }
    this.eng.focus(this.p);
    this.nahbereich(cam);
    if (this.eng.style) this.eng.style.ctx.fokus = cam.position.distanceTo(this.p);
  }
  // Triebwerk-Sound: Fan-Drehzahl (n), Umkehrschub, Fahrtwind, Cockpit gedämpft
  /* Abstand Kamera ↔ Flugzeug (seit v0.15.2): Sound sitzt am Flugzeug. Beim Standard-Abstand wie bisher, weiter weg leiser (1/Abstand)
     und dumpfer (Höhen verschwinden mit der Entfernung), näher dran etwas lauter. Cockpit = 1. */
  abstand() {
    if (this.camMode === 1 || (this.inn && this.inn.sichtbar())) return { k: 1, lp: 20000 };
    const d = Math.max(1, this.eng.camera.position.distanceTo(this.p)), k = clamp(this.camDist0 / d, 0.04, 1.4);
    return { k: k, lp: clamp(20000 * Math.pow(Math.min(1, k), 0.8), 1800, 20000) };
  }
  ton() {
    if (!this.js) return; const A = this.abstand();
    this.js.set(this.fuel > 0 && !this.crashed ? this.n : 0, this.sndAn && !this.paused && !this.crashed && !(this.nass && this.n < 0.02) && !this.motorAus && !this.leer, { rev: this.revDep, wind: 0, kabine: this.camMode === 1, dumpf: this.inn ? this.inn.dumpf() : null, pegel: A.k, lp: A.lp });
  }
  dispose() {
    this.inn.dispose(); if (this.karriere) this.karriere.dispose(); this.fuss.dispose(); if (this.sw && !this.sw.weg) this.sw.zu(false);
    if (this.zs) { this.zs.ende(); this.zs = null; } if (this.rp) { if (this.rp.ui) this.rp.ui.remove(); this.rp = null; } if (this.app.styleEditor) this.app.styleEditor.toggle(false);
    if (this.ct) { this.ct.dispose(); this.ct = null; }
    this.tbl.dispose(); this.blk.dispose(); this.abd.dispose(); this.wb.dispose(); this.kond.dispose(); this.wetter.dispose(); this.regen.dispose(); this.wolkenEd(false); this.zeit.dispose(); if (this.sw && !this.sw.weg) this.sw.zu(false); this.rauch.dispose(); this.fs.dispose(); this.Z.dispose(); this.mm.dispose(); this.windUI.dispose();
    const c = this.eng.renderer.domElement; c.removeEventListener("pointerdown", this.onDown); c.removeEventListener("mousedown", this.onMouseDown); c.removeEventListener("auxclick", this.onMouseDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); c.removeEventListener("wheel", this.onWheel); c.removeEventListener("contextmenu", this.onCtx);
    this.z.speichern(true); this.lack.dispose(); this.bl.dispose(); this.ms.dispose(); this.handy.dispose(); this.atc.dispose(); this.tonStop(); this.eng.scene.remove(this.P.group); this.world.setEnv({ view: this.envAlt.view, fog: this.envAlt.fog });
    this.eng.camera.near = this.nearAlt; this.eng.camera.updateProjectionMatrix();
    this.root.remove();
  }
}
