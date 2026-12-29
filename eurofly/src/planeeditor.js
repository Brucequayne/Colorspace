// ===== planeeditor.js · Flugzeug-Ersteller: Flugzeuge anlegen, modellieren (Reiter „Modell“) und alle Werte einstellen (Reiter „Specs“) (seit v0.1) =====
// Grundgerüst: Auto-Ersteller aus Raycrr (careditor.js). Modell = planebau.js / planemesh.js, Werte = flugzeug.js.
// Links die Liste der Flugzeuge, rechts Modell-Werkzeuge bzw. die Werte in Gruppen mit berechneten Kennwerten oben.
import * as THREE from "three";
import { t, addTexts, L2, tl, el, esc, clamp, store, KEYS } from "ef/core.js";
import { Bau } from "ef/planebau.js";
import { PLANE_DEF, normPlane, loadPlanes, savePlanes, kennwerte, reise, gewicht, startTank, startStrecke, zuladung } from "ef/flugzeug.js";
import { STD_PLANES, stdZu } from "ef/standardflugzeuge.js";
import { gewichtHtml, UEBER_MAX } from "ef/gewichtui.js";
import { anzahlTriebwerke, masse, fluegelFlaeche } from "ef/planemesh.js";
import { PrefabTab } from "ef/prefabs.js";   /* fertige Bauteile (v0.44) */
import { CockpitTab } from "ef/cockpiteditor.js";   /* Cockpit und Farben innen (v0.64) */
import { JetSoundTab } from "ef/jetsoundtab.js";   // Triebwerk-Sound-Editor (seit v0.11)

addTexts({
  peNur: L2("Nur Flugzeuge im Spiel", "Only aircraft in the game"), peLegS: L2("im Spiel", "in the game"), peLegL: L2("nur bei dir gespeichert", "saved only on your side"), peLegN: L2("hier geändert", "changed here"), peWeg: L2("{n} lokale ausgeblendet", "{n} local ones hidden"),
  peHStd: L2("Fest im Spiel", "Part of the game"), peHNeu: L2("Fest im Spiel, aber hier geändert. Deine Änderung liegt nur in diesem Browser.", "Part of the game, but changed here. Your change is only in this browser."), peHLok: L2("Nur in diesem Browser gespeichert, nicht im Spiel", "Saved only in this browser, not in the game")
});
addTexts({
  peTitle: L2("Flugzeug-Ersteller", "Aircraft creator"), peTest: L2("▶ Testflug", "▶ Test flight"), peMap: L2("Map-Editor", "Map editor"), peMenu: L2("Hauptmenü", "Main menu"),
  peTabM: L2("Modell", "Model"), peTabS: L2("Specs", "Specs"), peTabSn: L2("Sound", "Sound"), pePlanes: L2("Flugzeuge", "Aircraft"),
  peNew: L2("+ Neues Flugzeug", "+ New aircraft"), peDup: L2("Duplizieren", "Duplicate"), peDel: L2("Löschen", "Delete"), peExp: L2("Exportieren", "Export"), peCopy: L2("Kopieren", "Copy"), peImp: L2("Importieren", "Import"),
  peReset: L2("Auf Werkzustand zurücksetzen", "Reset to factory state"), peResetO: L2("Änderungen seit dem Öffnen verwerfen", "Discard changes since opening"), peResetQ: L2("„{n}“ auf den Werkzustand zurücksetzen? Modell, Werte und Sound sind dann wieder so, wie das Flugzeug im Spiel ist. Der Name bleibt.", "Reset “{n}” to its factory state? Model, values and sound will be as the aircraft is in the game. The name stays."), peResetQO: L2("„{n}“ gehört nicht fest zum Spiel. Alle Änderungen verwerfen, seit du den Flugzeug-Ersteller geöffnet hast?", "“{n}” is not part of the game. Discard all changes since you opened the aircraft creator?"), peResetD: L2("{n} ist wieder im Werkzustand.", "{n} is back in its factory state."), peCopied: L2("Flugzeug-Daten in die Zwischenablage kopiert.", "Aircraft data copied to the clipboard."), peImpOk: L2("{n} importiert.", "{n} imported."), peImpBad: L2("Die Datei ist kein Flugzeug aus dem Flugzeug-Ersteller.", "That file isn't an aircraft from the aircraft creator."),
  peDelQ: L2("{n} wirklich löschen?", "Really delete {n}?"), peActive: L2("fliegt im Testflug", "used in test flight"),
  peModelHint: L2("Das Modell gehört zum Flugzeug: Speichern, Exportieren und Kopieren nehmen es mit.", "The model belongs to the aircraft: saving, export and copy include it."),
  peStatus: L2("Maus ziehen: Flugzeug drehen · Rad: Zoom · Werte werden automatisch gespeichert", "Drag: turn aircraft · Wheel: zoom · Values are saved automatically"),
  peStats: L2("Kennwerte", "Figures"), peMass: L2("Gewicht leer / Start / voll", "Weight empty / take-off / full"),
  peGw: L2("Abfluggewicht (Testflug)", "Take-off weight (test flight)"), peGwT: L2("Leer {a} + Kerosin {b} + Zuladung {c}", "Empty {a} + fuel {b} + payload {c}"), peFrei: L2("Mögliche Zuladung bei dieser Tankfüllung", "Possible payload at this fuel load"),
  peFreiV: L2("Mögliche Zuladung mit vollem Tank", "Possible payload with full tank"), peTankMax: L2("Kerosin, das mit dieser Zuladung passt", "Fuel that fits with this payload"),
  peUeber: L2("{x} über dem MTOW – weniger Kerosin oder Zuladung (im Testflug erscheint ÜBER MTOW).", "{x} over MTOW – less fuel or payload (the test flight shows OVER MTOW)."), pePayMax: L2("Zuladung über der höchsten Zuladung.", "Payload above the max. payload."), peSeats: L2("Mehr Passagiere als Sitzplätze.", "More passengers than seats."), peTW: L2("Schub-Gewicht beim Start", "Thrust-to-weight at take-off"), peThr: L2("Schub gesamt", "Total thrust"),
  peVs: L2("Abriss-Geschw. (Start) clean / Klappen", "Stall speed (take-off) clean / flaps"), peArea: L2("Flügelfläche / Flächenbelastung", "Wing area / wing loading"), peVr: L2("Abhebegeschwindigkeit (berechnet, Klappen 1)", "Rotation speed (calculated, flaps 1)"),
  peLps: L2("Verbrauch gesamt Leerlauf / voll (am Boden)", "Total burn idle / full (sea level)"),
  peRc: L2("Reichweiten-Rechner", "Range calculator"), peRcThr: L2("Schub im Reiseflug", "Cruise thrust"), peRcH: L2("Flughöhe", "Altitude"), peRcTank: L2("Mit der Zuladung aus „Allgemein“ und so viel Kerosin, wie bis zum MTOW passt ({l} l). Waagrechtflug, ohne Steigen und Reserve.", "With the payload from “General” and as much fuel as fits up to MTOW ({l} l). Level flight, no climb, no reserve."),
  peRcV: L2("Reisegeschwindigkeit", "Cruise speed"), peRcL: L2("Verbrauch", "Fuel burn"), peRcT: L2("Flugzeit", "Endurance"), peRcR: L2("Reichweite", "Range"),
  peRcNo: L2("Mit diesem Schub kann das Flugzeug in dieser Höhe nicht waagrecht fliegen.", "At this thrust the aircraft can't hold level flight at this altitude."), peRcTab: L2("Gleicher Schub in anderen Höhen", "Same thrust at other altitudes"),
  peRange: L2("Flugzeit / Reichweite (70 % Schub)", "Endurance / range (70 % thrust)"), peSag: L2("Einfedern im Stand Haupt / Bug", "Static sag main / nose"),
  peDims: L2("Länge / Spannweite", "Length / span"), peHint: L2("Keine echte Simulation: Die Werte bestimmen direkt, wie sich das Flugzeug anfühlt. Kerosin wiegt 0,8 kg/l.", "No real simulation: the values directly set how the aircraft feels. Kerosene weighs 0.8 kg/l.")
});

// [Schlüssel, Beschriftung, min, max, Schritt, Einheit, Anzeige-Faktor]
const GR = [
  [L2("Allgemein", "General"), [["name", L2("Name", "Name"), "text"], ["color", L2("Farbe (Rumpf)", "Colour (fuselage)"), "color"], ["mass", L2("Leergewicht (ohne Kerosin und Zuladung)", "Empty weight (no fuel, no payload)"), 1000, 400000, 50, " kg"],
    ["mtow", L2("Höchstes Abfluggewicht (MTOW)", "Max. take-off weight (MTOW)"), 2000, 600000, 50, " kg"], ["maxPayload", L2("Höchste Zuladung", "Max. payload"), 0, 150000, 100, " kg"],
    ["seats", L2("Sitzplätze (0 = reiner Frachter)", "Seats (0 = pure freighter)"), 0, 800, 1, ""], ["pax", L2("Passagiere beim Testflug (je 100 kg mit Gepäck)", "Passengers for test flight (100 kg each incl. bags)"), 0, 800, 1, ""],
    ["cargo", L2("Fracht beim Testflug", "Cargo for test flight"), 0, 150000, 100, " kg"]]],
  [L2("Triebwerke und Kerosin", "Engines and fuel"), [["thrust", L2("Schub pro Triebwerk", "Thrust per engine"), 5, 500, 1, " kN"], ["idle", L2("Leerlauf-Schub", "Idle thrust"), 0, 20, 1, " %"], ["spool", L2("Hochlaufzeit (Leerlauf → voll)", "Spool-up time (idle → full)"), 0.5, 15, 0.1, " s"],
    ["burn", L2("Verbrauch pro Triebwerk (voller Schub, am Boden)", "Burn per engine (full thrust, sea level)"), 36, 18000, 3.6, " l/s", 1 / 3600], ["burnIdle", L2("Verbrauch pro Triebwerk (Leerlauf, am Boden)", "Burn per engine (idle, sea level)"), 3.6, 3600, 0.36, " l/s", 1 / 3600],
    ["tank", L2("Tankgröße", "Tank size"), 200, 250000, 100, " l"], ["fuelStart", L2("Tankfüllung beim Testflug", "Fuel load for test flight"), 1, 100, 1, " %"],
    ["revThrust", L2("Umkehrschub (vom Höchstschub)", "Reverse thrust (of max. thrust)"), 0, 80, 1, " %"], ["revTime", L2("Schubumkehr ausfahren", "Thrust reverser deploy time"), 0.3, 6, 0.1, " s"]]],
  [L2("Flugleistung", "Performance"), [["liftK", L2("Auftrieb-Faktor (zur Flügelfläche)", "Lift factor (on top of wing area)"), 50, 200, 1, " %"], ["vmax", L2("Höchstgeschwindigkeit (in 11 km Höhe, voller Schub)", "Top speed (at 11 km, full thrust)"), 200, 1200, 5, " km/h"], ["stall", L2("Strömungsabriss ab Anstellwinkel", "Stall angle of attack"), 8, 25, 0.5, "°"]]],
  [L2("Steuerung", "Handling"), [["roll", L2("Rollrate", "Roll rate"), 5, 180, 1, "°/s"], ["pitch", L2("Nickrate", "Pitch rate"), 2, 40, 0.5, "°/s"], ["yaw", L2("Gierrate (Seitenruder)", "Yaw rate (rudder)"), 1, 30, 0.5, "°/s"], ["resp", L2("Ruder-Trägheit (größer = schwerer)", "Control inertia (higher = heavier)"), 0.1, 3, 0.05, " s"]]],
  [L2("Klappen und Luftbremsen", "Flaps and airbrakes"), [["flapLift", L2("Klappen: mehr Auftrieb", "Flaps: more lift"), 0, 80, 1, " %"], ["flapDrag", L2("Klappen: mehr Luftwiderstand", "Flaps: more drag"), 0, 400, 5, " %"], ["flapTime", L2("Klappen ganz ausfahren", "Flaps full travel"), 2, 40, 0.5, " s"],
    ["brakeDrag", L2("Luftbremsen: mehr Luftwiderstand", "Airbrakes: more drag"), 0, 500, 5, " %"], ["brakeLift", L2("Luftbremsen: weniger Auftrieb", "Airbrakes: less lift"), 0, 90, 1, " %"]]],
  [L2("Fahrwerk und Federung", "Landing gear and suspension"), [["gearTime", L2("Ein-/Ausfahren", "Retract/extend time"), 2, 30, 0.5, " s"], ["gearDrag", L2("Ausgefahren: mehr Luftwiderstand", "Extended: more drag"), 0, 150, 1, " %"],
    ["kMain", L2("Federhärte Hauptfahrwerk (pro Bein)", "Spring rate main gear (per leg)"), 20, 6000, 10, " kN/m"], ["cMain", L2("Dämpfung Hauptfahrwerk (pro Bein)", "Damping main gear (per leg)"), 2, 1500, 1, " kN·s/m"], ["travelMain", L2("Federweg Hauptfahrwerk", "Travel main gear"), 0.1, 1.2, 0.01, " m"],
    ["kNose", L2("Federhärte Bugfahrwerk (pro Bein)", "Spring rate nose gear (per leg)"), 5, 2000, 5, " kN/m"], ["cNose", L2("Dämpfung Bugfahrwerk (pro Bein)", "Damping nose gear (per leg)"), 0.5, 400, 0.5, " kN·s/m"], ["travelNose", L2("Federweg Bugfahrwerk", "Travel nose gear"), 0.1, 1, 0.01, " m"],
    ["rebound", L2("Hydraulik: Ausfedern gedämpfter als Einfedern (×)", "Hydraulics: rebound damping (×)"), 1, 4, 0.1, ""]]],
  [L2("Bremsen und Bugradlenkung", "Brakes and nose-wheel steering"), [["brake", L2("Radbremsen gesamt", "Wheel brakes total"), 10, 2000, 5, " kN"], ["steer", L2("Bugradlenkung im Stand", "Nose-wheel steering when slow"), 10, 80, 1, "°"], ["steerFast", L2("Bugradlenkung bei Tempo (Pedale)", "Nose-wheel steering at speed (pedals)"), 0, 20, 0.5, "°"], ["steerRate", L2("Lenkgeschwindigkeit Bugrad", "Nose-wheel steering speed"), 2, 120, 1, "°/s"]]],
  [L2("Crash", "Crash"), [["hull", L2("Rumpffestigkeit (kleiner = zerbricht leichter, ändert keine Flugwerte)", "Hull strength (lower = breaks more easily, doesn't change flight values)"), 25, 400, 5, " %"]]]
];

export class PlaneEditor {
  constructor(app) {
    this.app = app; this.eng = app.engine; this.world = app.world;
    this.C = loadPlanes(); this.stand0 = new WeakMap(); this.C.list.forEach((d) => this.merken0(d)); this.tab = "modell"; this.open = { 0: true, 1: true, 7: true }; this.yaw = 0.7; this.dist = 60; this.pitch = 0.3;
    this.hid = [this.world.terrain.group, this.world.roadGroup, this.world.veg.group, this.world.houseGroup, this.world.objs && this.world.objs.group, this.world.bauten && this.world.bauten.group].filter(Boolean).map((g) => [g, g.visible]); this.hid.forEach((h) => { h[0].visible = false; });
    this.near0 = this.eng.camera.near; this.stage = new THREE.Group(); this.eng.scene.add(this.stage);
    const gp = new THREE.Mesh(new THREE.CircleGeometry(160, 64), new THREE.MeshLambertMaterial({ color: 0x4A5254 })); gp.rotation.x = -Math.PI / 2; gp.receiveShadow = true; this.stage.add(gp);
    this.envAlt = Object.assign({}, this.eng.env); this.eng.setEnv({ view: 2500, fog: 10 });
    this.bau = new Bau(this); this.snd = new JetSoundTab(this); this.pf = new PrefabTab(this); this.ck = new CockpitTab(this); this.nurSpiel = (store.get(KEYS.ui, {}) || {}).peNur === true; this.buildUI();
    const c = this.eng.renderer.domElement; this.drag = null;
    this.onDown = (e) => { if (this.tab === "modell") { if (e.button === 1) e.preventDefault(); this.bau.down(e); return; } if (this.tab === "cock") { if (e.button === 1) e.preventDefault(); this.ck.down(e); return; } this.drag = { x: e.clientX, y: e.clientY }; };
    this.onUp = (e) => { if (this.tab === "modell") { this.bau.up(e); return; } if (this.tab === "cock") { this.ck.up(e); return; } this.drag = null; };
    this.onCtx = (e) => e.preventDefault();
    this.onMove = (e) => { if (this.tab === "modell") { this.bau.move(e); return; } if (this.tab === "cock") { this.ck.move(e); return; } if (!this.drag) return; this.yaw -= (e.clientX - this.drag.x) * 0.008; this.pitch = clamp(this.pitch + (e.clientY - this.drag.y) * 0.005, 0.05, 1.3); this.drag = { x: e.clientX, y: e.clientY }; this.auto = 4; };
    this.onWheel = (e) => { e.preventDefault(); if (this.tab === "modell") { this.bau.wheel(e); return; } if (this.tab === "cock") { this.ck.wheel(e); return; } this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0012), 8, 250); };
    c.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); c.addEventListener("wheel", this.onWheel, { passive: false }); c.addEventListener("contextmenu", this.onCtx);
  }
  get d() { return this.C.list[this.C.cur]; }
  /* Stand beim Öffnen, Anlegen oder Importieren: dahin geht „Zurücksetzen“ bei Flugzeugen, die nicht zum Spiel gehören (v0.56) */
  merken0(d) { if (!stdZu(d.std)) this.stand0.set(d, JSON.stringify(d)); }
  speichern() { clearTimeout(this.saveT); this.saveT = setTimeout(() => savePlanes(this.C), 300); }
  modellGeaendert(leise) { clearTimeout(this.saveT); this.saveT = setTimeout(() => savePlanes(this.C), 400); this.statsHtml(); if (!leise) this.liste(); }
  status() { const s = this.root && this.root.querySelector("#ef-cestat"); if (s) s.textContent = this.tab === "modell" ? this.bau.statusText()  : this.tab === "cock" ? t("ckSt") : t("peStatus"); }
  bauInfo() { }
  key(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return false;
    if (e.code === "KeyH" && !e.ctrlKey && !e.metaKey && !e.altKey && !this.bau.op) { this.nurUmschalten(); return true; }   /* v0.45 */
    if (this.tab === "modell") return this.bau.key(e);
    if (this.tab === "sound") return this.snd.key(e);
    if (this.tab === "cock") return this.ck.key(e);
    if (this.tab === "prefabs" && (e.ctrlKey || e.metaKey) && (e.code === "KeyZ" || e.code === "KeyY")) return this.bau.key(e);
    return false;
  }
  nurUmschalten() { this.nurSpiel = !this.nurSpiel; const u = store.get(KEYS.ui, {}) || {}; u.peNur = this.nurSpiel; store.set(KEYS.ui, u); this.liste(); }
  dispose() {
    const c = this.eng.renderer.domElement; c.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); c.removeEventListener("wheel", this.onWheel); c.removeEventListener("contextmenu", this.onCtx);
    clearTimeout(this.saveT); savePlanes(this.C); this.bau.popupWeg(); this.bau.dispose(); this.snd.dispose(); this.ck.aus(); this.eng.camera.near = this.near0; this.eng.camera.updateProjectionMatrix();
    this.stage.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.eng.scene.remove(this.stage); this.hid.forEach((h) => { h[0].visible = h[1]; });
    this.eng.setEnv({ view: this.envAlt.view, fog: this.envAlt.fog });
    this.root.remove();
  }
  get(k) { return this.d[k]; }
  set(k, v) { this.d[k] = v; savePlanes(this.C); }
  buildUI() {
    const r = this.root = el("div", "ef-ed ef-ce");
    r.innerHTML = '<div class="ef-top"><b>' + t("peTitle") + '</b><span class="ef-name" id="ef-cename"></span><div class="ef-seg ef-cetabs"><button data-tab="modell">' + t("peTabM") + '</button><button data-tab="prefabs">' + t("pfTab") + '</button><button data-tab="cock">' + t("ckTab") + '</button><button data-tab="specs">' + t("peTabS") + '</button><button data-tab="sound">' + t("peTabSn") + '</button></div><span class="ef-sp"></span>' +
      '<span class="ef-ceundo" id="ef-ceundo"><button data-c="undo" id="ef-ceun" title="Strg+Z" aria-label="Undo">↶</button><button data-c="redo" id="ef-cere" title="Strg+Y" aria-label="Redo">↷</button></span>' +
      '<button data-c="test" class="ef-pri">' + t("peTest") + '</button><button data-c="map">' + t("peMap") + '</button><button data-c="menu">' + t("peMenu") + "</button></div>" +
      '<div class="ef-hparts ef-celist" id="ef-celist"></div><div class="ef-panel ef-cepanel" id="ef-cepanel"></div>' +
      '<div class="ef-status"><span id="ef-cestat"></span></div><input type="file" id="ef-cefile" accept=".json,.txt,application/json" hidden>';
    this.app.ui.appendChild(r);
    r.addEventListener("click", (e) => this.click(e)); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("change", (e) => this.change(e));
    this.liste(); this.panel(); this.status();
  }
  /* v0.45: gehört das Flugzeug fest zum Spiel (Name eines mitgelieferten)? "" = nur lokal, "std" = im Spiel, "neu" = im Spiel, aber hier geändert */
  herkunft(d) {
    const sp = STD_PLANES.find((p) => p.def.name === d.name); if (!sp) return ""; const S = this.stdTxt || (this.stdTxt = {}); if (!S[sp.id]) S[sp.id] = JSON.stringify(normPlane(sp.def)); const W = this.herkW || (this.herkW = new WeakMap()); if (d !== this.d && W.has(d)) return W.get(d); const iv = d.inn && (Object.keys(d.inn.cp || {}).length || Object.keys(d.inn.farben || {}).length), r = JSON.stringify(Object.assign({}, d, { std: undefined, inn: iv ? d.inn : undefined })) === S[sp.id] ? "std" : "neu"; W.set(d, r); return r;
  }
  liste() {
    const L = this.root.querySelector("#ef-celist"), H = this.C.list.map((d) => this.herkunft(d)), nL = H.filter((h) => !h).length;
    L.innerHTML = "<h4>" + t("pePlanes") + '</h4><button class="ef-cbwide ef-pnur" data-c="nurspiel" aria-pressed="' + this.nurSpiel + '">' + t("peNur") + " <kbd>H</kbd></button>" + '<div class="ef-cecars">' + this.C.list.map((d, i) => (this.nurSpiel && !H[i] ? "" : '<button data-car="' + i + '" class="' + (H[i] ? "ef-pspiel" : "ef-plokal") + '" title="' + t(H[i] === "neu" ? "peHNeu" : H[i] ? "peHStd" : "peHLok") + '" aria-pressed="' + (i === this.C.cur) + '"><i style="background:' + esc(d.color) + '"></i><span>' + esc(d.name || "?") + (H[i] === "neu" ? " *" : "") + "</span></button>")).join("") + "</div>" + '<p class="ef-dim ef-pleg"><b class="ef-pspiel"></b>' + t("peLegS") + ' <b class="ef-plokal"></b>' + t("peLegL") + (H.indexOf("neu") >= 0 ? " · * " + t("peLegN") : "") + "</p>" + (this.nurSpiel && nL ? '<p class="ef-dim">' + t("peWeg").replace("{n}", nL) + "</p>" : "") +
      '<p class="ef-dim">' + esc(this.d.name) + " " + t("peActive") + "</p>" +
      '<div class="ef-btns ef-col"><button data-c="new">' + t("peNew") + '</button><button data-c="dup">' + t("peDup") + '</button><button data-c="del"' + (this.C.list.length < 2 ? " disabled" : "") + ">" + t("peDel") + "</button>" +
      '<button data-c="exp">' + t("peExp") + '</button><button data-c="copy">' + t("peCopy") + '</button><button data-c="imp">' + t("peImp") + '</button><button data-c="reset">' + t(this.d.std ? "peReset" : "peResetO") + "</button></div>" +
      '<p class="ef-dim">' + t("peModelHint") + "</p>";
    const n = this.root.querySelector("#ef-cename"); if (n) n.textContent = this.d.name || "";
  }
  fmt(v, st, f) { const x = v * (f || 1), sf = st * (f || 1), dec = sf >= 1 ? 0 : sf >= 0.1 ? 1 : sf >= 0.01 ? 2 : 3; return (+x).toFixed(dec).replace(".", this.app.lang === "en" ? "." : ","); }
  panel() {
    const P = this.root.querySelector("#ef-cepanel"), sc = P.scrollTop;
    this.root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-tab") === this.tab)));
    P.classList.toggle("ef-cbpanel", this.tab === "modell"); this.bau.cage.visible = this.tab === "modell";   /* v0.44: Gitternetz nur beim Modellieren */
    if (this.tab === "modell") { this.cockWeg(); P.innerHTML = this.bau.panelHtml((v, st) => this.fmt(v, st)); P.scrollTop = sc; this.bau.popup(this.root); this.bau.ansichtUI(this.root); return; }
    this.bau.popup(null, true); this.bau.ansichtUI(null, true); if (this.tab === "cock") { this.ck.an(); P.classList.add("ef-cbpanel"); P.innerHTML = this.ck.html(); P.scrollTop = sc; return; } this.cockWeg();
    if (this.tab === "prefabs") { P.innerHTML = this.pf.html(); P.scrollTop = sc; return; }
    if (this.tab === "sound") { P.innerHTML = this.snd.html(); P.scrollTop = sc; this.snd.nachPanel(); return; }
    const row = (q) => {
      const k = q[0], lab = esc(tl(q[1])), v = this.get(k);
      if (q[2] === "text") return '<label class="ef-row"><span>' + lab + '</span><input type="text" data-k="' + k + '" value="' + esc(v || "") + '" maxlength="32"></label>';
      if (q[2] === "color") return '<label class="ef-row ef-cecol"><span>' + lab + '</span><input type="color" data-k="' + k + '" value="' + esc(v) + '"></label>';
      return '<label class="ef-row"><span>' + lab + ' <em id="cv-' + k + '">' + this.fmt(v, q[4], q[6]) + q[5] + '</em></span><input type="range" data-k="' + k + '" min="' + q[2] + '" max="' + q[3] + '" step="' + q[4] + '" value="' + v + '"></label>';
    };
    P.innerHTML = '<div class="ef-cestats" id="ef-cestats"></div><div class="ef-cestats ef-cerc" id="ef-cerc"></div>' + GR.map((g, i) => '<details class="ef-cegr"' + (this.open[i] ? " open" : "") + ' data-gr="' + i + '"><summary>' + esc(tl(g[0])) + "</summary>" + g[1].map(row).join("") + "</details>").join("");
    P.scrollTop = sc; this.statsHtml();
  }
  /* Reiter Cockpit verlassen: Kamera und Bild wieder wie vorher */
  cockWeg() { if (!this.ck.B) return; this.ck.aus(); this.eng.camera.near = this.near0; this.eng.camera.updateProjectionMatrix(); }
  statsHtml() {
    const box = this.root && this.root.querySelector("#ef-cestats"); if (!box) return;
    const d = this.d, n = anzahlTriebwerke(d.mdl), k = kennwerte(d, n, fluegelFlaeche(d.mdl)), ms = masse(d.mdl), f = (v, st) => this.fmt(v, st), tn = (v) => f(v / 1000, 0.1) + " t";
    const line = (a, b) => "<div><span>" + a + "</span><b>" + b + "</b></div>";
    box.innerHTML = "<h4>" + t("peStats") + "</h4>" + line(t("peDims"), f(ms.L, 0.1) + " m / " + f(ms.span, 0.1) + " m") + line(t("peArea"), f(k.S, 0.1) + " m² / " + Math.round(k.last) + " kg/m²") + line(t("peThr"), n + " × " + f(d.thrust, 1) + " kN = " + f(d.thrust * n, 1) + " kN") +
      "<h4>" + t("peGw") + "</h4>" + gewichtHtml(d, startTank(d), this.app.lang, { s: startStrecke(d, n, k.S, k.G.gross), m: startStrecke(d, n, k.S, k.G.mtow) }) +   /* v0.14: Balken mit MTOW-Linie */
      (k.G.gross > k.G.mtow * UEBER_MAX ? '<p class="ef-cewarn">' + t("gwMax") + "</p>" : "") + (zuladung(d) > (d.maxPayload || 1e9) ? '<p class="ef-cewarn">' + t("pePayMax") + "</p>" : "") + ((d.pax || 0) > (d.seats || 0) ? '<p class="ef-cewarn">' + t("peSeats") + "</p>" : "") +
      line(t("peFrei"), tn(k.G.frei)) + line(t("peFreiV"), tn(k.Gvoll.frei)) + line(t("peTankMax"), Math.round(k.G.tankMax).toLocaleString(this.app.lang === "en" ? "en" : "de") + " l") + line(t("peTW"), f(k.tw, 0.01)) + line(t("peVr"), Math.round(k.vr) + " km/h") + line(t("peVs"), Math.round(k.vsClean) + " / " + Math.round(k.vsFull) + " km/h") +
      line(t("peLps"), f(k.lpsIdle, 0.01) + " / " + f(k.lpsMax, 0.01) + " l/s") + line(t("peSag"), f(k.sagMain * 100, 1) + " cm / " + f(k.sagNose * 100, 1) + " cm") + '<p class="ef-dim">' + t("peHint") + "</p>";
    const rb = this.root.querySelector("#ef-cerc"); if (rb) rb.innerHTML = this.rechnerHtml();
  }
  // Reichweiten-Rechner (seit v0.12): gleiche Formeln wie im Testflug (Flügelfläche, Luftdichte, Schub und Verbrauch je Höhe)
  rechnerHtml() {
    const d = this.d, n = anzahlTriebwerke(d.mdl), S = fluegelFlaeche(d.mdl), tankR = gewicht(d, 0).tankMax, rc = this.rc || (this.rc = { thr: 90, h: 9000 }), f = (v, st) => this.fmt(v, st), nf = (v) => Math.round(v).toLocaleString(this.app.lang === "en" ? "en" : "de");
    const r = reise(d, n, S, rc.thr / 100, rc.h, tankR), line = (a, b) => "<div><span>" + a + "</span><b>" + b + "</b></div>";
    const sl = (k, lab, mn, mx, st, v, u) => '<label class="ef-row"><span>' + t(lab) + ' <em id="rc-' + k + '">' + nf(v) + u + '</em></span><input type="range" data-rc="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '"></label>';
    let h = "<h4>" + t("peRc") + "</h4>" + sl("thr", "peRcThr", 5, 100, 1, rc.thr, " %") + sl("h", "peRcH", 0, 14000, 100, rc.h, " m");
    if (!r.ok) h += '<p class="ef-cewarn">' + t("peRcNo") + "</p>";
    else h += line(t("peRcV"), nf(r.kmh) + " km/h · Mach " + f(r.mach, 0.01)) + line(t("peRcL"), f(r.lps, 0.01) + " l/s (" + f(r.lps / n, 0.01) + " l/s " + (this.app.lang === "en" ? "per engine" : "je Triebwerk") + ")") + line(t("peRcT"), f(r.hours, 0.1) + " h") + line(t("peRcR"), nf(r.km) + " km");
    h += '<p class="ef-dim">' + t("peRcTank").replace("{l}", nf(tankR)) + '</p><h4>' + t("peRcTab") + '</h4><table class="ef-cetab"><tr><th>m</th><th>km/h</th><th>l/s</th><th>km</th></tr>' +
      [0, 3000, 6000, 9000, 11000, 13000].map((hh) => { const q = reise(d, n, S, rc.thr / 100, hh, tankR); return "<tr" + (hh === rc.h ? ' class="on"' : "") + "><td>" + nf(hh) + "</td>" + (q.ok ? "<td>" + nf(q.kmh) + "</td><td>" + f(q.lps, 0.01) + "</td><td>" + nf(q.km) + "</td>" : '<td colspan="3">–</td>') + "</tr>"; }).join("") + "</table>";
    return h;
  }
  click(e) {
    const tb = e.target.closest("[data-tab]"); if (tb) { this.bau.cancel(); this.snd.stop(); this.tab = tb.getAttribute("data-tab"); this.panel(); this.status(); return; }
    if (this.tab === "modell" && e.target.closest("#ef-cepanel, .ef-ptpop, .ef-ceans") && this.bau.click(e)) return;   /* v0.29: auch im Teil-Fenster */
    if (this.tab === "sound" && e.target.closest("#ef-cepanel") && this.snd.click(e)) return;
    if (this.tab === "prefabs" && e.target.closest("#ef-cepanel") && this.pf.click(e)) return;
    if (this.tab === "cock" && e.target.closest("#ef-cepanel") && this.ck.click(e)) return;
    const g = e.target.closest("summary"); if (g) { const dd = g.parentNode, i = +dd.getAttribute("data-gr"); setTimeout(() => { this.open[i] = dd.open; }, 0); return; }
    const cb = e.target.closest("[data-car]"); if (cb) { this.snd.stop(); this.C.cur = +cb.getAttribute("data-car"); savePlanes(this.C); this.ck.id = null; this.bau.reset(); this.liste(); this.panel(); return; }
    const b = e.target.closest("[data-c]"); if (!b) return; const a = b.getAttribute("data-c"), C = this.C; if (a !== "undo" && a !== "redo") this.snd.stop();
    if (a === "test") { savePlanes(C); this.app.flug({ planeDef: JSON.parse(JSON.stringify(this.d)), fromPlanes: true }); return; }
    if (a === "undo" || a === "redo") { if (this.tab === "cock") { this.ck[a](); return; } if (this.tab === "modell" || this.tab === "prefabs") { this.bau[a](); if (this.tab === "prefabs") this.panel(); } return; }
    if (a === "nurspiel") { this.nurUmschalten(); return; }
    if (a === "map") { this.app.go("editor"); return; } if (a === "menu") { this.app.menue(); return; }
    if (a === "new") { const d = normPlane(PLANE_DEF); d.name = (this.app.lang === "en" ? "New aircraft " : "Neues Flugzeug ") + (C.list.length + 1); C.list.push(d); C.cur = C.list.length - 1; this.merken0(d); }
    else if (a === "dup") { const d = JSON.parse(JSON.stringify(this.d)); d.name = (d.name || "Flugzeug") + " 2"; C.list.splice(C.cur + 1, 0, d); C.cur++; this.merken0(d); }
    else if (a === "del") { if (C.list.length < 2 || !window.confirm(t("peDelQ").replace("{n}", this.d.name))) return; C.list.splice(C.cur, 1); C.cur = Math.max(0, C.cur - 1); }
    else if (a === "reset") {   /* v0.56: jedes Flugzeug auf seine eigene Fassung im Spiel (vorher immer auf das TESTFLUGZEUG) */
      const n = this.d.name, sp = stdZu(this.d.std), alt = this.stand0.get(this.d); if (!sp && !alt) return; if (!window.confirm(t(sp ? "peResetQ" : "peResetQO").replace("{n}", n))) return; const d = normPlane(sp ? sp.def : JSON.parse(alt)); if (sp) { d.name = n; d.std = sp.id; } C.list[C.cur] = d; this.merken0(d); if (sp) this.app.toast(t("peResetD").replace("{n}", n));
    }
    else if (a === "exp") { const blob = new Blob([JSON.stringify(this.d, null, 1)], { type: "application/json" }), u = URL.createObjectURL(blob), ln = document.createElement("a"); ln.href = u; ln.download = "EuroFly_Flugzeug_" + (this.d.name || "Flugzeug").replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".json"; ln.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); return; }
    else if (a === "copy") { const txt = JSON.stringify(this.d); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => this.app.toast(t("peCopied")), () => window.prompt("JSON", txt)); return; }
    else if (a === "imp") { this.root.querySelector("#ef-cefile").click(); return; }
    savePlanes(C); this.bau.reset(); this.liste(); this.panel();
  }
  change(e) {
    if (this.pf.change(e)) return; if (this.tab === "cock" && this.ck.change(e)) return;
    const f = e.target.id === "ef-cefile" && e.target.files[0]; if (!f) return;
    f.text().then((txt) => {
      let o = null; try { o = JSON.parse(txt); } catch (err) { }
      if (!o || !o.mdl || !o.mdl.body || o.thrust == null) { this.app.toast(t("peImpBad")); return; }
      const d = normPlane(o); if (!stdZu(d.std)) { const sp = STD_PLANES.find((q) => q.def.name === d.name); d.std = sp ? sp.id : undefined; } this.C.list.push(d); this.C.cur = this.C.list.length - 1; this.merken0(d); savePlanes(this.C); this.app.toast(t("peImpOk").replace("{n}", d.name || "?"));
      this.bau.reset(); this.liste(); this.panel();
    });
    e.target.value = "";
  }
  input(e) {
    if (this.tab === "modell" && this.bau.input(e, (v, st) => this.fmt(v, st))) return;
    if (this.tab === "sound" && this.snd.input(e)) return;
    if (this.tab === "prefabs" && this.pf.input(e)) return;
    if (this.tab === "cock" && this.ck.input(e)) return;
    const rk = e.target.getAttribute("data-rc"); if (rk) { this.rc[rk] = +e.target.value; clearTimeout(this.rcT); this.rcT = setTimeout(() => { const y = this.root.querySelector("#ef-cepanel").scrollTop; this.statsHtml(); this.root.querySelector("#ef-cepanel").scrollTop = y; }, 60); const em = this.root.querySelector("#rc-" + rk); if (em) em.textContent = Math.round(+e.target.value).toLocaleString("de") + (rk === "thr" ? " %" : " m"); return; }
    const k = e.target.getAttribute("data-k"); if (!k) return;
    const v = e.target.type === "range" ? +e.target.value : e.target.value;
    this.set(k, v);
    if (e.target.type === "range") { const q = GR.flatMap((g) => g[1]).find((x) => x[0] === k), em = this.root.querySelector("#cv-" + k); if (em && q) em.textContent = this.fmt(v, q[4], q[6]) + q[5]; }
    if (k === "name") this.liste(); if (k === "color") { this.liste(); this.faerben(v); }
    this.statsHtml();
  }
  // Farbe aus den Specs: alle Lack-Flächen des Rumpfs bekommen sie
  faerben(c) { const m = this.d.mdl; m.body.f.forEach((f) => { if (!f.t) f.c = c; }); savePlanes(this.C); this.bau.rebuild(); }
  update(dt) {
    this.snd.update(dt);
    { const u = this.root.querySelector("#ef-ceundo"), ck = this.tab === "cock", on = ck || this.tab === "modell" || this.tab === "prefabs"; if (u) { u.hidden = !on; if (on) { const a = this.root.querySelector("#ef-ceun"), b = this.root.querySelector("#ef-cere"), ua = ck ? !this.ck.un.length : !this.bau.undoS.length || !!this.bau.op, rb = ck ? !this.ck.re.length : !this.bau.redoS.length || !!this.bau.op; if (a.disabled !== ua) a.disabled = ua; if (b.disabled !== rb) b.disabled = rb; } } }
    this.bau.tick(dt);
    if (this.tab === "modell") { this.bau.kamera(); this.eng.focus(new THREE.Vector3(0, 0, 0)); return; }
    if (this.tab === "cock") { this.ck.update(dt); return; }
    if (this.auto > 0) this.auto -= dt; else if (!this.drag) this.yaw += dt * 0.2;
    const cam = this.eng.camera, cp = Math.cos(this.pitch), y = 3;
    cam.position.set(Math.sin(this.yaw) * cp * this.dist, y + Math.sin(this.pitch) * this.dist, Math.cos(this.yaw) * cp * this.dist); cam.lookAt(0, y, 0);
    if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); }
    this.eng.focus(new THREE.Vector3(0, 0, 0));
  }
}
