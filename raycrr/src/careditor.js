// ===== careditor.js · Auto-Ersteller: Autos anlegen, modellieren (Reiter „Modell“, seit v0.30) und alle Fahrwerte einstellen (Reiter „Specs“, seit v0.26) =====
// Reiter Modell: Auto-Baukasten (carbau.js / carmesh.js). Radstand, Spur, Reifenradius, Maße und Stirnfläche kommen dann aus dem Modell.
// Links die Liste der Autos, rechts alle Einstellungen in Gruppen, oben die berechneten Kennwerte (0–100, Vmax, Verbrauch).
// Die Kennwerte kommen aus einer kurzen Simulation mit derselben Physik wie beim Fahren (autos.js), nicht aus Schätzformeln.
// Das gewählte Auto fährt bei „Probefahrt“ und im „Auto-Test“ des Map-Editors. Export/Import als JSON-Datei zum Weitergeben.
import * as THREE from "three";
import { t, addTexts, L2, tl, el, esc, clamp, store, PR } from "rc/core.js";
import { CAR_DEF, normCar, genTorque, peakPS, peakNm, geoOf, wheelsOf } from "rc/car.js";
import { Bau } from "rc/carbau.js";
import { startModell, normModell, specAusModell } from "rc/carmesh.js";
import { loadCars, saveCars, kennwerte } from "rc/autos.js";
import { SoundTab } from "rc/carsound.js";
import { SPIELAUTOS, lackiert, imSpiel } from "rc/spielautos.js";

addTexts({
  ceKeys: L2("⌨ Tasten", "⌨ Keys"), ceKeysT: L2("Tastenbelegung Modell-Editor", "Model editor key map"), ceKeysClose: L2("Schließen", "Close"),
  ceKMain: L2("Wichtigste Tasten", "Main keys"), ceKMore: L2("Bearbeiten und Auswahl", "Editing and selection"), ceKViewH: L2("Ansicht und Maus", "View and mouse"),
  ceKLoop: L2("Neuer Loop (Loop Cut, Mausrad = Anzahl)", "New loop (loop cut, wheel = count)"), ceKMode: L2("Bearbeitungsmodus: Punkte · Kanten · Flächen", "Edit mode: vertices · edges · faces"),
  ceKExt: L2("Erweitern (Extrudieren)", "Extend (extrude)"), ceKScale: L2("Skalieren", "Scale"), ceKGrab: L2("Greifen (verschieben)", "Grab (move)"), ceKAxis: L2("Auf Achse greifen (auch bei S und E)", "Grab on axis (also with S and E)"),
  ceKLmb: L2("Bearbeitung bestätigen", "Confirm the edit"), ceKRmb: L2("Bearbeitung abbrechen", "Cancel the edit"), ceKEnter: L2("Bearbeitung bestätigen (wie Linksklick)", "Confirm the edit (like left click)"),
  ceKDel: L2("Auswahl löschen", "Delete selection"), ceKAll: L2("Alles auswählen", "Select all"), ceKNone: L2("Auswahl aufheben", "Deselect"), ceKProp: L2("Proportional Editing an/aus (Mausrad = Radius)", "Proportional editing on/off (wheel = radius)"),
  ceKUndo: L2("Rückgängig", "Undo"), ceKRedo: L2("Wiederholen", "Redo"), ceKView: L2("Ansicht Vorne · Seite · Oben (Ziffernblock)", "View front · side · top (numpad)"),
  ceKOrbit: L2("Ansicht drehen", "Orbit view"), ceKPan: L2("Ansicht verschieben", "Pan view"), ceKZoom: L2("Zoomen", "Zoom"), ceKSnap: L2("Beim Ziehen: in Schritten einrasten", "While dragging: snap to steps"), ceKMmb: L2("Beim Ziehen: Achse nach Mausrichtung", "While dragging: axis from mouse direction"),
  ceInGame: L2("im Spiel", "in game"), ceLokal: L2("lokal", "local"),
  ceLegend: L2("„im Spiel“ = ein Auto mit diesem Namen ist fest eingebaut (alle Spieler haben es). „lokal“ (rot) = nur hier in deinem Browser – zum Einbauen exportieren und schicken. Ein lokal geändertes Spiel-Auto bleibt „im Spiel“; im Rennen fährt dann die eingebaute Fassung.", "“in game” = a car with this name is built in (all players have it). “local” (red) = only here in your browser – export it and send it to get it built in. A locally changed game car stays “in game”; races use the built-in version."),
  ceUndo: L2("Rückgängig (Strg+Z)", "Undo (Ctrl+Z)"), ceRedo: L2("Wiederholen (Strg+Y)", "Redo (Ctrl+Y)"),
  ceSpiel: L2("Spiel-Autos", "Game cars"), ceSpielHint: L2("Fügt eine Kopie des Spiel-Autos zu deiner Liste hinzu. Änderungen gelten nur für deine Kopie.", "Adds a copy of the game car to your list. Changes only affect your copy."),
  ceTabSn: L2("Sound", "Sound"),
  ceTitle: L2("Auto-Ersteller", "Car creator"), ceTest: L2("▶ Probefahrt", "▶ Test drive"), ceMap: L2("Map-Editor", "Map editor"), ceMenu: L2("Hauptmenü", "Main menu"),
  ceCars: L2("Autos", "Cars"), ceNew: L2("+ Neues Auto", "+ New car"), ceDup: L2("Duplizieren", "Duplicate"), ceDel: L2("Löschen", "Delete"), ceExp: L2("Exportieren", "Export"), ceCopy: L2("Kopieren", "Copy"), ceImp: L2("Importieren", "Import"),
  ceReset: L2("Auf Testwagen zurücksetzen", "Reset to test car"), ceCopied: L2("Auto-Daten in die Zwischenablage kopiert.", "Car data copied to the clipboard."), ceImpOk: L2("{n} importiert.", "{n} imported."), ceImpBad: L2("Die Datei ist kein Auto aus dem Auto-Ersteller.", "That file isn't a car from the car creator."),
  ceDelQ: L2("{n} wirklich löschen?", "Really delete {n}?"), ceActive: L2("fährt im Auto-Test", "used in car test"),
  ceStats: L2("Kennwerte", "Figures"), ceCalc: L2("rechnet …", "calculating …"), cePow: L2("Leistung", "Power"), ceTq: L2("Drehmoment", "Torque"), ceW: L2("Leistungsgewicht", "Power-to-weight"), ce100: L2("0–100 km/h", "0–100 km/h"), ceVmax: L2("Höchstgeschw.", "Top speed"),
  ceL: L2("Verbrauch 50 / 100 / 130", "Consumption 50 / 100 / 130"), ceLB: L2("80 km/h bergauf (6 %)", "80 km/h uphill (6 %)"), ceNone: L2("nicht erreicht", "not reached"), ceHint: L2("Verbrauch mit Tempomat, echte Liter (beim E-Auto kWh). Im Spiel leert sich der Tank um den Spiel-Faktor schneller.", "Consumption with cruise control, real litres (kWh for electric cars). In the game the tank empties faster by the game factor."),
  ceTabM: L2("Modell", "Model"), ceTabS: L2("Specs", "Specs"), ceAuto: L2("aus dem Modell", "from the model"),
  ceModelHint: L2("Das Modell gehört zum Auto: Speichern, Exportieren und Kopieren nehmen es mit.", "The model belongs to the car: saving, export and copy include it."),
  ceStatus: L2("Maus ziehen: Auto drehen · Rad: Zoom · Werte werden automatisch gespeichert", "Drag: turn car · Wheel: zoom · Values are saved automatically"),
  ceNoModel: L2("Noch Platzhalter-Modell: Maße und Farbe ändern die Physik, das Aussehen kommt mit den echten Modellen.", "Placeholder model for now: size and colour change the physics, the look comes with the real models.")
});

// ---------- Einstellungen ----------
// [Schlüssel, Beschriftung, min, max, Schritt, Einheit, Anzeige-Faktor] – get/set für abgeleitete Werte unten
const GR = [
  [L2("Allgemein", "General"), [["name", L2("Name", "Name"), "text"], ["color", L2("Farbe", "Colour"), "color"], ["mass", L2("Gewicht", "Weight"), 500, 3500, 10, " kg"], ["cgY", L2("Schwerpunkt-Höhe (tiefer = stabiler)", "Centre of gravity (lower = more stable)"), -0.45, 0.15, 0.01, " m"]]],
  [L2("Maße und Räder", "Size and wheels"), [["wb", L2("Radstand", "Wheelbase"), 2.0, 3.4, 0.01, " m"], ["wf", L2("Gewicht vorne", "Weight on front"), 0.35, 0.65, 0.01, " %", 100], ["track", L2("Spurweite", "Track width"), 1.3, 1.95, 0.01, " m"], ["R", L2("Reifenradius", "Tyre radius"), 0.25, 0.45, 0.01, " m"]]],
  [L2("Motor", "Engine"), [["ps", L2("Leistung", "Power"), 40, 1000, 5, " PS"], ["red", L2("Drehzahlgrenze", "Rev limit"), 4000, 10000, 100, " U/min"], ["char", L2("Charakter: Drehmoment unten ↔ dreht hoch", "Character: low-end torque ↔ revs high"), 0, 1, 0.05, ""], ["engine.idle", L2("Leerlauf", "Idle"), 600, 1500, 50, " U/min"], ["engine.brakeTq", L2("Motorbremse", "Engine braking"), 10, 150, 5, " Nm"]]],
  [L2("Getriebe", "Gearbox"), [["nG", L2("Gänge", "Gears"), 3, 9, 1, ""], ["g1", L2("Übersetzung 1. Gang", "1st gear ratio"), 2, 5, 0.05, ""], ["gN", L2("Übersetzung letzter Gang", "Top gear ratio"), 0.5, 1.4, 0.01, ""], ["final", L2("Achsübersetzung", "Final drive"), 2, 6, 0.05, ""], ["shiftTime", L2("Schaltzeit", "Shift time"), 0.05, 0.6, 0.01, " s"], ["eff", L2("Wirkungsgrad Antrieb", "Drivetrain efficiency"), 0.7, 0.98, 0.01, " %", 100], ["vmax", L2("Begrenzer (0 = aus)", "Speed limiter (0 = off)"), 0, 400, 5, " km/h"]]],
  [L2("Antrieb", "Drive"), [["drive", L2("Antrieb", "Drive"), "sel", [["rwd", L2("Heck", "RWD")], ["fwd", L2("Front", "FWD")], ["awd", L2("Allrad", "AWD")]]], ["awdFront", L2("Allrad: Kraft vorne", "AWD: torque to front"), 0.1, 0.9, 0.05, " %", 100]]],
  [L2("Bremsen und Assistenten", "Brakes and assists"), [["brake", L2("Bremskraft", "Brake force"), 1000, 8000, 50, ""], ["bias", L2("Bremsbalance vorne", "Brake bias front"), 0.4, 0.8, 0.01, " %", 100], ["hand", L2("Handbremse", "Handbrake"), 500, 6000, 100, ""], ["abs", L2("ABS", "ABS"), "chk"], ["tcs", L2("Traktionskontrolle", "Traction control"), "chk"]]],
  [L2("Reifen und Grip", "Tyres and grip"), [["tire.mu", L2("Grip", "Grip"), 0.6, 1.8, 0.01, ""], ["tire.B", L2("Seitenführung (Steifigkeit quer)", "Cornering stiffness"), 5, 20, 0.1, ""], ["tire.C", L2("Grip-Abriss (höher = abrupter)", "Grip breakaway (higher = sharper)"), 1.1, 2.2, 0.05, ""], ["tire.Bx", L2("Traktion (Steifigkeit längs)", "Traction stiffness"), 5, 20, 0.1, ""]]],
  [L2("Motorhaubenkamera (Taste C im Fahren)", "Bonnet camera (key C while driving)"), [["cam.y", L2("Höhe über Fahrzeugmitte", "Height above car centre"), 0.2, 1.8, 0.01, " m"], ["cam.z", L2("Vor/zurück", "Forward / back"), -2, 2.5, 0.01, " m"], ["cam.x", L2("Seitlich", "Sideways"), -0.8, 0.8, 0.01, " m"], ["cam.pitch", L2("Neigung (− = nach unten)", "Tilt (− = down)"), -20, 20, 0.5, "°"], ["cam.fov", L2("Sichtfeld", "Field of view"), 40, 95, 1, "°"]]],
  [L2("Lenkung", "Steering"), [["steer", L2("Lenkeinschlag", "Steering lock"), 15, 50, 1, "°"], ["steerRate", L2("Lenkgeschwindigkeit", "Steering speed"), 1, 8, 0.1, ""], ["steerSens", L2("Weniger Einschlag bei Tempo", "Less lock at speed"), 0, 2, 0.05, ""]]],
  [L2("Fahrwerk", "Ride height"), [["ride", L2("Fahrwerkshöhe (0 = wie modelliert, − = tiefer)", "Ride height (0 = as modelled, − = lower)"), -0.25, 0.25, 0.005, " m"], ["niveau", L2("Höhe unabhängig von Gewicht und Federhärte", "Height independent of weight and spring rate"), "chk"]]],
  [L2("Federung", "Suspension"), [["k", L2("Federhärte", "Spring rate"), 15000, 150000, 1000, " N/m"], ["c", L2("Dämpfung", "Damping"), 1000, 12000, 100, ""], ["rest", L2("Federweg", "Suspension travel"), 0.1, 0.5, 0.01, " m"], ["arb.0", L2("Stabilisator vorne", "Anti-roll bar front"), 0, 60000, 1000, ""], ["arb.1", L2("Stabilisator hinten", "Anti-roll bar rear"), 0, 60000, 1000, ""], ["rollC", L2("Rollzentrum (gegen Kippen)", "Roll centre (anti-tip)"), 0, 1, 0.02, ""]]],
  [L2("Aerodynamik und Spoiler", "Aero and spoilers"), [["cd", L2("Luftwiderstand (cw)", "Drag coefficient"), 0.18, 0.6, 0.01, ""], ["area", L2("Stirnfläche", "Frontal area"), 1.4, 3.2, 0.05, " m²"], ["down", L2("Abtrieb Unterboden", "Underbody downforce"), 0, 1, 0.01, ""], ["downF", L2("Frontspoiler", "Front spoiler"), 0, 1.5, 0.01, ""], ["downR", L2("Heckspoiler", "Rear spoiler"), 0, 1.5, 0.01, ""]]],
  [L2("Tank und Verbrauch", "Fuel"), [["tank", L2("Tankgröße", "Tank size"), 10, 120, 1, " l"], ["eta", L2("Motor-Wirkungsgrad (höher = sparsamer)", "Engine efficiency (higher = thriftier)"), 0.15, 0.42, 0.01, " %", 100], ["idleL", L2("Leerlauf-Verbrauch", "Idle consumption"), 0.3, 3, 0.05, " l/h"], ["cut", L2("Schubabschaltung (kein Sprit beim Rollen im Gang)", "Fuel cut on overrun"), "chk"], ["fuelX", L2("Spiel-Faktor Verbrauch (alle Autos)", "Game fuel factor (all cars)"), 1, 50, 1, "×"]]],
  [L2("Elektro (Akku statt Tank)", "Electric (battery instead of tank)"), [["elektro", L2("Elektroauto (stellt Motor und Getriebe passend ein)", "Electric car (sets up motor and gearbox)"), "chk"], ["akku", L2("Akku", "Battery"), 10, 150, 1, " kWh"], ["etaE", L2("Wirkungsgrad Motor", "Motor efficiency"), 0.75, 0.97, 0.01, " %", 100], ["reku", L2("Rekuperation (Bremsenergie zurück)", "Regeneration (braking energy back)"), 0, 0.9, 0.05, " %", 100], ["ladeKW", L2("Ladeleistung an der Ladeplatte", "Charging power at the pad"), 3.7, 150, 0.1, " kW"]]]
];
const PFAD = (d, k) => k.split(".").reduce((o, p) => (o == null ? o : o[p]), d);
function setPfad(d, k, v) { const ps = k.split("."), last = ps.pop(), o = ps.reduce((a, p) => a[p], d); o[last] = v; }

const TK = { Strg: "Ctrl", Entf: "Del", Rad: "Wheel" };   /* Tastenkappen in der Sprache des Spiels */
const KC = (...k) => k.map((x) => '<kbd class="rc-kc">' + esc(PR.lang === "en" && TK[x] ? TK[x] : x) + "</kbd>").join('<i class="rc-kp">+</i>');
const KROW = (caps, txt) => '<div class="rc-krow"><span class="rc-kcs">' + caps + "</span><span>" + t(txt) + "</span></div>";
function tastenHtml() {   /* Tastenbelegung des Modell-Editors (v0.22.2); Quelle der Belegung: Bau.key() in carbau.js */
  const MAIN = [[KC("Strg", "R"), "ceKLoop"], [KC("1") + " " + KC("2") + " " + KC("3"), "ceKMode"], [KC("E"), "ceKExt"], [KC("S"), "ceKScale"], [KC("G"), "ceKGrab"], [KC("G") + " + " + KC("X") + " " + KC("Y") + " " + KC("Z"), "ceKAxis"], [KC("LMB"), "ceKLmb"]];
  const EDIT = [[KC("RMB") + " " + KC("Esc"), "ceKRmb"], [KC("Enter"), "ceKEnter"], [KC("X") + " " + KC("Entf"), "ceKDel"], [KC("A"), "ceKAll"], [KC("Alt", "A"), "ceKNone"], [KC("O"), "ceKProp"], [KC("Strg", "Z"), "ceKUndo"], [KC("Strg", "Y"), "ceKRedo"]];
  const VIEW = [[KC("RMB"), "ceKOrbit"], [KC("Shift", "RMB"), "ceKPan"], [KC("Rad"), "ceKZoom"], [KC("Num 1") + " " + KC("Num 3") + " " + KC("Num 7"), "ceKView"], [KC("Strg"), "ceKSnap"], [KC("MMB"), "ceKMmb"]];
  const col = (h, rows) => "<div><h5>" + t(h) + "</h5>" + rows.map((r) => KROW(r[0], r[1])).join("") + "</div>";
  return '<div class="rc-kh"><b>' + t("ceKeysT") + '</b><button data-c="keys" aria-label="' + t("ceKeysClose") + '">✕</button></div><div class="rc-kcols">' + col("ceKMain", MAIN) + col("ceKMore", EDIT) + col("ceKViewH", VIEW) + "</div>";
}

export class CarEditor {
  constructor(app) {
    this.app = app; this.eng = app.engine; this.world = app.world;
    this.C = loadCars(); this.C.list.forEach((d) => this.sicher(d)); this.spielAutosEinmal(); this.tab = "modell"; this.open = { 0: true, 2: true }; this.stats = null; this.calcT = 0; this.yaw = 0.7; this.dist = 7.5; this.pitch = 0.32;
    this.hid = [this.world.terrain.group, this.world.roadGroup, this.world.veg.group, this.world.houseGroup, this.world.objs && this.world.objs.group].filter(Boolean).map((g) => [g, g.visible]); this.hid.forEach((h) => { h[0].visible = false; });
    this.stage = new THREE.Group(); this.eng.scene.add(this.stage);
    const gp = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshLambertMaterial({ color: 0x4A5254 })); gp.rotation.x = -Math.PI / 2; gp.receiveShadow = true; this.stage.add(gp);
    const ring = this.ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.55, 64), new THREE.MeshBasicMaterial({ color: 0xED6A5E })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; ring.visible = false; this.stage.add(ring);
    this.bau = new Bau(this); this.snd = new SoundTab(this); this.buildUI(); { const fi = this.root.querySelector("#rc-cefov"); this.bau.fovSet(this.bau.fov); fi.addEventListener("input", () => this.bau.fovSet(+fi.value)); fi.addEventListener("change", () => fi.blur()); } this.kennwerte();
    const c = this.eng.renderer.domElement; this.drag = null;
    this.onDown = (e) => { if (this.tab === "modell") { if (e.button === 1) e.preventDefault(); this.bau.down(e); return; } this.drag = { x: e.clientX, y: e.clientY }; }; this.onUp = (e) => { if (this.tab === "modell") { this.bau.up(e); return; } this.drag = null; };
    this.onCtx = (e) => e.preventDefault();
    this.onMove = (e) => { if (this.tab === "modell") { this.bau.move(e); return; } if (!this.drag) return; this.yaw -= (e.clientX - this.drag.x) * 0.008; this.pitch = clamp(this.pitch + (e.clientY - this.drag.y) * 0.005, 0.05, 1.3); this.drag = { x: e.clientX, y: e.clientY }; this.auto = 4; };
    this.onWheel = (e) => { e.preventDefault(); if (this.tab === "modell") { this.bau.wheel(e); return; } this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0012), 4, 20); };
    c.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); c.addEventListener("wheel", this.onWheel, { passive: false }); c.addEventListener("contextmenu", this.onCtx);
  }
  /* Spiel-Autos (seit v0.31.2) kommen einmalig in die eigene Liste; später über „Spiel-Autos“ jederzeit erneut */
  spielAutosEinmal() { const k = "raycrr-spielautos-v1", da = store.get(k, []); let neu = false; SPIELAUTOS.forEach((a) => { if (da.indexOf(a.id) >= 0) return; da.push(a.id); this.C.list.push(this.sicher(normCar(lackiert(a, 0)))); neu = true; }); if (neu) { store.set(k, da); saveCars(this.C); } }
  // Auto ohne Modell bekommt eins aus seinen bisherigen Maßen (Quader-Karosserie, Zylinder-Reifen)
  sicher(d) { d.mdl = normModell(d.mdl) || startModell(d); specAusModell(d); return d; }
  // nach jeder Änderung am Modell: speichern (kurz gesammelt) und Kennwerte neu rechnen
  modellGeaendert(leise) { clearTimeout(this.saveT); this.saveT = setTimeout(() => saveCars(this.C), 400); this.kennwerte(); if (!leise) this.liste(); }
  status() { const s = this.root && this.root.querySelector("#rc-cestat"); if (s) s.textContent = this.tab === "modell" ? this.bau.statusText() : t("ceStatus"); }
  bauInfo() { }
  key(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return false;
    if (this.tab === "modell") return this.bau.key(e);
    if (this.tab === "sound") return this.snd.key(e);
    return false;
  }
  get d() { return this.C.list[this.C.cur]; }
  speichern() { clearTimeout(this.saveT); this.saveT = setTimeout(() => saveCars(this.C), 300); }
  dispose() {
    const c = this.eng.renderer.domElement; c.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); c.removeEventListener("wheel", this.onWheel); c.removeEventListener("contextmenu", this.onCtx);
    clearTimeout(this.saveT); saveCars(this.C); this.snd.dispose(); this.bau.dispose();
    this.stage.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.eng.scene.remove(this.stage); this.hid.forEach((h) => { h[0].visible = h[1]; });
    this.root.remove(); saveCars(this.C);
  }
  // ---------- Werte lesen/schreiben (auch abgeleitete) ----------
  get(k) {
    const d = this.d;
    if (k === "wf" && d.mdl) return d.mdl.wfv;
    if (k === "wb" || k === "wf" || k === "track") return geoOf(d)[k];
    if (k === "ps") return d.engine.ps || Math.round(peakPS(d)); if (k === "red") return d.engine.red; if (k === "char") return d.engine.char == null ? 0.5 : d.engine.char;
    if (k === "nG") return d.gears.length; if (k === "g1") return d.gears[0]; if (k === "gN") return d.gears[d.gears.length - 1];
    if (k === "fuelX") return this.C.fuelX;
    if (k.indexOf("cam.") === 0) { const v = d.cam && d.cam[k.slice(4)]; return v == null ? CAR_DEF.cam[k.slice(4)] : v; }
    return PFAD(d, k);
  }
  set(k, v) {
    const d = this.d;
    if (k === "wf" && d.mdl) { d.mdl.wfv = v; specAusModell(d); this.bau.rebuild(); }
    else if (k === "wb" || k === "wf" || k === "track") { const g = geoOf(d); g[k] = v; d.wheels = wheelsOf(g); }
    else if (k === "ps" || k === "red" || k === "char") { const e = d.engine, ps = k === "ps" ? v : this.get("ps"), red = k === "red" ? v : e.red, ch = k === "char" ? v : this.get("char"); e.ps = ps; e.red = red; e.char = ch; e.torque = genTorque(ps, red, ch, d.elektro); }
    else if (k === "elektro") {   // Umschalten Verbrenner ↔ Elektro (seit v0.27): Motor-Kennlinie und Getriebe passend einstellen
      const ps = this.get("ps"); d.elektro = !!v;
      if (v) { d.engine.red = 14000; d.gears = [1]; d.final = 9.5; d.shiftTime = 0.05; d.engine.brakeTq = 90; }
      else { d.engine.red = CAR_DEF.engine.red; d.gears = CAR_DEF.gears.slice(); d.final = CAR_DEF.final; d.shiftTime = CAR_DEF.shiftTime; d.engine.brakeTq = CAR_DEF.engine.brakeTq; }
      d.engine.ps = ps; d.engine.torque = genTorque(ps, d.engine.red, this.get("char"), d.elektro);
    }
    else if (k === "nG" || k === "g1" || k === "gN") { const n = k === "nG" ? v : d.gears.length, a = k === "g1" ? v : d.gears[0], b = k === "gN" ? v : d.gears[d.gears.length - 1]; d.gears = Array.from({ length: n }, (_, i) => +(a * Math.pow(b / a, n > 1 ? i / (n - 1) : 0)).toFixed(3)); }
    else if (k === "fuelX") this.C.fuelX = v;
    else { if (k.indexOf("cam.") === 0) { d.cam = Object.assign({}, CAR_DEF.cam, d.cam); if (this.bau.camMark) this.bau.camMark(); } setPfad(d, k, v); if (k.indexOf("cam.") === 0 && this.bau.camMark) this.bau.camMark(); }
    saveCars(this.C);
  }
  // ---------- Oberfläche ----------
  buildUI() {
    const r = this.root = el("div", "rc-ed rc-ce");
    r.innerHTML = '<div class="rc-top"><b>' + t("ceTitle") + '</b><span class="rc-name" id="rc-cename"></span><div class="rc-seg rc-cetabs"><button data-tab="modell">' + t("ceTabM") + '</button><button data-tab="specs">' + t("ceTabS") + '</button><button data-tab="sound">' + t("ceTabSn") + '</button></div><span class="rc-sp"></span>' +
      '<button data-c="keys" id="rc-cekeysb" class="rc-cekeysb" title="' + t("ceKeysT") + '">' + t("ceKeys") + '</button><span class="rc-ceundo" id="rc-ceundo"><button data-c="undo" id="rc-ceun" title="' + t("ceUndo") + '" aria-label="' + t("ceUndo") + '">↶</button><button data-c="redo" id="rc-cere" title="' + t("ceRedo") + '" aria-label="' + t("ceRedo") + '">↷</button></span>' +
      '<button data-c="test" class="rc-pri">' + t("ceTest") + '</button><button data-c="map">' + t("ceMap") + '</button><button data-c="menu">' + t("ceMenu") + "</button></div>" +
      '<div class="rc-hparts rc-celist" id="rc-celist"></div><div class="rc-panel rc-cepanel" id="rc-cepanel"></div>' +
      '<div class="rc-status"><span id="rc-cestat">' + t("ceStatus") + '</span></div><div class="rc-fov" id="rc-cefovb" title="' + t("cbFovT") + '" hidden><span>' + t("cbFov") + '</span><input type="range" id="rc-cefov" min="20" max="110" step="1"><b id="rc-cefovv"></b></div><div class="rc-cekeys" id="rc-cekeys" hidden>' + tastenHtml() + '</div><input type="file" id="rc-cefile" accept=".json,.txt,application/json" hidden>';
    this.app.ui.appendChild(r);
    r.addEventListener("click", (e) => this.click(e)); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("change", (e) => this.change(e));
    this.liste(); this.panel(); this.status();
  }
  liste() {
    const L = this.root.querySelector("#rc-celist");
    L.innerHTML = "<h4>" + t("ceCars") + '</h4><div class="rc-cecars">' + this.C.list.map((d, i) => { const sp = imSpiel(d); return '<button data-car="' + i + '" aria-pressed="' + (i === this.C.cur) + '"' + (sp ? "" : ' class="rc-celoc"') + '><i style="background:' + esc(d.color) + '"></i><span>' + esc(d.name || "?") + "</span><em" + (sp ? "" : ' class="rc-celoc"') + ">" + t(sp ? "ceInGame" : "ceLokal") + "</em></button>"; }).join("") + "</div>" +
      '<p class="rc-dim rc-celeg">' + t("ceLegend") + "</p>" +   /* seit v0.17: im Spiel (spielautos.js, gleicher Name) oder nur lokal in diesem Browser */
      '<p class="rc-dim">' + esc(this.d.name) + " " + t("ceActive") + "</p>" +
      '<div class="rc-btns rc-col"><button data-c="new">' + t("ceNew") + '</button><button data-c="dup">' + t("ceDup") + '</button><button data-c="del"' + (this.C.list.length < 2 ? " disabled" : "") + ">" + t("ceDel") + "</button>" +
      '<button data-c="exp">' + t("ceExp") + '</button><button data-c="copy">' + t("ceCopy") + '</button><button data-c="imp">' + t("ceImp") + '</button><button data-c="reset">' + t("ceReset") + "</button></div>" +
      '<p class="rc-dim">' + t("ceModelHint") + "</p>" +
      "<h4>" + t("ceSpiel") + '</h4><div class="rc-btns rc-col">' + SPIELAUTOS.map((a) => '<button data-c="spiel" data-id="' + a.id + '">+ ' + esc(a.def.name) + "</button>").join("") + '</div><p class="rc-dim">' + t("ceSpielHint") + "</p>";
    const n = this.root.querySelector("#rc-cename"); if (n) n.textContent = this.d.name || "";
  }
  fmt(v, st, f) { const x = v * (f || 1), dec = st * (f || 1) >= 1 ? 0 : st * (f || 1) >= 0.1 ? 1 : 2; return (+x).toFixed(dec).replace(".", this.app.lang === "en" ? "." : ","); }
  panel() {
    const P = this.root.querySelector("#rc-cepanel"), sc = P.scrollTop;
    this.root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-tab") === this.tab)));
    P.classList.toggle("rc-cbpanel", this.tab === "modell");
    if (this.tab === "modell") { P.innerHTML = this.bau.panelHtml((v, st) => this.fmt(v, st)); P.scrollTop = sc; return; }
    if (this.tab === "sound") { P.innerHTML = this.snd.html(); P.scrollTop = sc; this.snd.nachPanel(); return; }
    const row = (q) => {
      const k = q[0], lab = esc(tl(q[1])), v = this.get(k);
      if (this.d.mdl && (k === "wb" || k === "track" || k === "R" || k === "area")) return '<div class="rc-row rc-ceauto"><span>' + lab + " <em>" + this.fmt(v, q[4], q[6]) + q[5] + " · " + t("ceAuto") + "</em></span></div>";
      if (q[2] === "text") return '<label class="rc-row"><span>' + lab + '</span><input type="text" data-k="' + k + '" value="' + esc(v || "") + '" maxlength="32"></label>';
      if (q[2] === "color") return '<label class="rc-row rc-cecol"><span>' + lab + '</span><input type="color" data-k="' + k + '" value="' + esc(v) + '"></label>';
      if (q[2] === "chk") return '<label class="rc-row rc-cechk"><input type="checkbox" data-k="' + k + '"' + (v ? " checked" : "") + "> <span>" + lab + "</span></label>";
      if (q[2] === "sel") return '<div class="rc-row"><span>' + lab + '</span><div class="rc-seg">' + q[3].map((o) => '<button data-sel="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (v === o[0]) + '">' + esc(tl(o[1])) + "</button>").join("") + "</div></div>";
      return '<label class="rc-row"><span>' + lab + ' <em id="cv-' + k.replace(/\./g, "_") + '">' + this.fmt(v, q[4], q[6]) + q[5] + '</em></span><input type="range" data-k="' + k + '" min="' + q[2] + '" max="' + q[3] + '" step="' + q[4] + '" value="' + v + '"></label>';
    };
    P.innerHTML = '<div class="rc-cestats" id="rc-cestats"></div>' + GR.map((g, i) => '<details class="rc-cegr"' + (this.open[i] ? " open" : "") + ' data-gr="' + i + '"><summary>' + esc(tl(g[0])) + "</summary>" + g[1].map(row).join("") + "</details>").join("");
    P.scrollTop = sc; this.statsHtml();
  }
  statsHtml() {
    const d = this.d, s = this.stats, box = this.root.querySelector("#rc-cestats"); if (!box) return;
    const ps = peakPS(d), lx = (v) => (v == null ? "–" : this.fmt(v, 0.1)), de = this.app.lang !== "en";
    const line = (a, b) => "<div><span>" + a + "</span><b>" + b + "</b></div>";
    box.innerHTML = "<h4>" + t("ceStats") + (this.calcT > 0 || !s ? ' <small class="rc-dim">' + t("ceCalc") + "</small>" : "") + "</h4>" +
      line(t("cePow"), Math.round(ps) + " PS · " + Math.round(ps * 0.7355) + " kW") + line(t("ceTq"), Math.round(peakNm(d)) + " Nm") + line(t("ceW"), this.fmt(d.mass / ps, 0.1) + " kg/PS") +
      (s ? line(t("ce100"), s.t100 == null ? t("ceNone") : this.fmt(s.t100, 0.1) + " s") + line(t("ceVmax"), Math.round(s.vmax) + " km/h") + line(t("ceL"), lx(s.l50) + " / " + lx(s.l100) + " / " + lx(s.l130) + (d.elektro ? " kWh" : " l")) + line(t("ceLB"), lx(s.lBerg) + (d.elektro ? " kWh/100 km" : " l/100 km")) : "") +
      '<p class="rc-dim">' + t("ceHint") + "</p>";
  }
  kennwerte() { this.calcT = 0.45; this.statsHtml(); }   // nach kurzer Pause neu rechnen (beim Ziehen am Regler nicht dauernd)
  click(e) {
    const tb = e.target.closest("[data-tab]"); if (tb) { this.bau.cancel(); this.snd.stop(); this.tab = tb.getAttribute("data-tab"); this.panel(); this.status(); return; }
    if (this.tab === "modell" && e.target.closest("#rc-cepanel") && this.bau.click(e)) return;
    if (this.tab === "sound" && e.target.closest("#rc-cepanel") && this.snd.click(e)) return;
    const g = e.target.closest("summary"); if (g) { const dd = g.parentNode, i = +dd.getAttribute("data-gr"); setTimeout(() => { this.open[i] = dd.open; }, 0); return; }
    const sb = e.target.closest("[data-sel]"); if (sb) { this.set(sb.getAttribute("data-sel"), sb.getAttribute("data-v")); this.panel(); this.kennwerte(); return; }
    const cb = e.target.closest("[data-car]"); if (cb) { this.snd.stop(); this.C.cur = +cb.getAttribute("data-car"); saveCars(this.C); this.bau.reset(); this.liste(); this.panel(); this.stats = null; this.kennwerte(); return; }
    const b = e.target.closest("[data-c]"); if (!b) return; const a = b.getAttribute("data-c"), C = this.C; this.snd.stop();
    if (a === "test") { saveCars(C); this.app.go("drive", { carDef: JSON.parse(JSON.stringify(this.d)), fromCars: true }); return; }
    if (a === "undo") { if (this.tab === "modell") this.bau.undo(); return; } if (a === "redo") { if (this.tab === "modell") this.bau.redo(); return; }   // Pfeile oben rechts (v0.11)
    if (a === "keys") { const P = this.root.querySelector("#rc-cekeys"); P.hidden = !P.hidden; return; }   /* Tastenbelegung ein/aus (v0.22.2) */
    if (a === "map") { this.app.go("editor"); return; } if (a === "menu") { this.app.go("menu"); return; }
    if (a === "new") { const d = this.sicher(normCar(CAR_DEF)); d.name = (this.app.lang === "en" ? "New car " : "Neues Auto ") + (C.list.length + 1); C.list.push(d); C.cur = C.list.length - 1; }
    else if (a === "dup") { const d = JSON.parse(JSON.stringify(this.d)); d.name = (d.name || "Auto") + " 2"; C.list.splice(C.cur + 1, 0, d); C.cur++; }
    else if (a === "del") { if (C.list.length < 2 || !window.confirm(t("ceDelQ").replace("{n}", this.d.name))) return; C.list.splice(C.cur, 1); C.cur = Math.max(0, C.cur - 1); }
    else if (a === "reset") { const n = this.d.name; C.list[C.cur] = this.sicher(normCar(CAR_DEF)); C.list[C.cur].name = n; }
    else if (a === "exp") { const blob = new Blob([JSON.stringify(this.d, null, 1)], { type: "application/json" }), u = URL.createObjectURL(blob), ln = document.createElement("a"); ln.href = u; ln.download = "auto-" + (this.d.name || "auto").replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".json"; ln.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); return; }
    else if (a === "copy") { const txt = JSON.stringify(this.d); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => this.app.toast(t("ceCopied")), () => window.prompt("JSON", txt)); return; }
    else if (a === "spiel") { const A = SPIELAUTOS.find((x) => x.id === b.getAttribute("data-id")); if (!A) return; C.list.push(this.sicher(normCar(lackiert(A, 0)))); C.cur = C.list.length - 1; }
    else if (a === "imp") { this.root.querySelector("#rc-cefile").click(); return; }
    saveCars(C); this.bau.reset(); this.liste(); this.panel(); this.stats = null; this.kennwerte();
  }
  change(e) {
    const f = e.target.id === "rc-cefile" && e.target.files[0]; if (!f) return;
    f.text().then((txt) => {
      let o = null; try { o = JSON.parse(txt); } catch (err) { }
      if (!o || !o.engine || !Array.isArray(o.wheels) || !Array.isArray(o.gears)) { this.app.toast(t("ceImpBad")); return; }
      const d = this.sicher(normCar(o)); this.C.list.push(d); this.C.cur = this.C.list.length - 1; saveCars(this.C); this.app.toast(t("ceImpOk").replace("{n}", d.name || "?"));
      this.bau.reset(); this.liste(); this.panel(); this.stats = null; this.kennwerte();
    });
    e.target.value = "";
  }
  input(e) {
    if (this.tab === "modell" && this.bau.input(e, (v, st) => this.fmt(v, st))) return;
    if (this.tab === "sound" && this.snd.input(e)) return;
    const k = e.target.getAttribute("data-k"); if (!k) return;
    let v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value;
    this.set(k, v);
    if (e.target.type === "range") { const q = GR.flatMap((g) => g[1]).find((x) => x[0] === k), em = this.root.querySelector("#cv-" + k.replace(/\./g, "_")); if (em && q) em.textContent = this.fmt(v, q[4], q[6]) + q[5]; }
    if (k === "elektro") { this.panel(); this.kennwerte(); return; }
    if (k === "name") this.liste(); if (k === "color") { this.liste(); this.faerben(v); }
    if (k === "wb" || k === "wf" || k === "track" || k === "R" || k === "rest") this.bau.rebuild();
    if (k !== "name" && k !== "color") this.kennwerte(); else this.statsHtml();
  }
  // Farbe aus den Specs: alle Lack-Flächen der Karosserie bekommen sie
  faerben(c) { const m = this.d.mdl; if (!m) return; m.body.f.forEach((f) => { if (!f.t) f.c = c; }); saveCars(this.C); this.bau.rebuild(); }
  update(dt) {
    this.snd.update(dt);
    if (this.calcT > 0 && (this.calcT -= dt) <= 0) { this.stats = kennwerte(this.d); this.statsHtml(); }
    { const fb = this.root.querySelector("#rc-cefovb"), on = this.tab === "modell"; if (fb) { if (fb.hidden === on) fb.hidden = !on; if (!on && this.bau.fly) this.bau.flyEnd(false); } }
    { const kb = this.root.querySelector("#rc-cekeysb"), kp = this.root.querySelector("#rc-cekeys"), on = this.tab === "modell"; if (kb && kb.hidden === on) kb.hidden = !on; if (kp && !on && !kp.hidden) kp.hidden = true; }   // Tasten-Knopf nur im Reiter Modell
    { const u = this.root.querySelector("#rc-ceundo"), on = this.tab === "modell"; if (u) { u.hidden = !on; if (on) { const a = this.root.querySelector("#rc-ceun"), b = this.root.querySelector("#rc-cere"), ua = !this.bau.undoS.length || !!this.bau.op, rb = !this.bau.redoS.length || !!this.bau.op; if (a.disabled !== ua) a.disabled = ua; if (b.disabled !== rb) b.disabled = rb; } } }   // Rückgängig-Pfeile
    if (this.tab === "modell") { this.bau.kamera(); this.eng.focus(new THREE.Vector3(0, 0, 0)); return; }
    if (this.auto > 0) this.auto -= dt; else if (!this.drag) this.yaw += dt * 0.25;
    const cam = this.eng.camera, cp = Math.cos(this.pitch), y = 0.7;
    cam.position.set(Math.sin(this.yaw) * cp * this.dist, y + Math.sin(this.pitch) * this.dist, Math.cos(this.yaw) * cp * this.dist); cam.lookAt(0, y, 0);
    if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); }
    this.eng.focus(new THREE.Vector3(0, 0, 0));
  }
}
