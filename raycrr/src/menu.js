// ===== menu.js · Hauptmenü: Spielen, Charakter, Einstellungen; Editoren nur über das unauffällige Dev-kit oben rechts (seit v0.30) =====
import * as THREE from "three";
import { t, addTexts, L2, tl, el, esc, store, KEYS, DEV_CODE, PR, isDev, unlockDev, storeUsage, kb } from "rc/core.js";
import { geld, euro, offen, charakter, reset } from "rc/save.js";
import { STRECKEN } from "rc/strecken.js";
import { BEST_KEY, raceOk, fmtTime, normRace } from "rc/race.js";
import { loadCars, kennwerte } from "rc/autos.js";
import { SPIELAUTOS, lackiert, farbName, imSpiel } from "rc/spielautos.js";
import { autoModell, kameraPose, kameraFokus, KAM_DEF } from "rc/objekte.js";
import { KEYS as _K } from "rc/core.js";
import { normCar, peakPS, peakNm } from "rc/car.js";
import { KAMERA_STD } from "rc/kamera.js";
import { normModell, startModell, specAusModell } from "rc/carmesh.js";

// Grafik-Voreinstellungen (seit v0.21): Low = alles aus/niedrig (Auflösung bleibt), Mid = niedrige Schatten, Gras 100 m, High = alles hoch, Gras 200 m
const GRAFIK = {
  low: { shadows: false, shadowDist: "near", grass: 50, look: 0, dof: false },
  mid: { shadows: "low", shadowDist: "near", grass: 100, look: 100, dof: true },
  high: { shadows: "high", shadowDist: "far", grass: 200, look: 100, dof: true }
};
const RUNDEN_KEY = "raycrr-runden-v1", WAHL_KEY = "raycrr-autowahl-v1";   // gewählte Rundenzahl je Strecke, zuletzt gewähltes Auto (seit v0.17)
const KENN = new Map();   // simulierte Kennwerte je Auto (0–100, Spitze, Verbrauch), einmal je Sitzung

addTexts({
  sGrass: L2("Gras-Sichtweite", "Grass view distance"), sFar: L2("Unbegrenzt", "Unlimited"), sGrassH: L2("Weniger Gras = schneller auf langsamen Rechnern", "Less grass = faster on slow computers"),
  mTracks: L2("Rennstrecken", "Race tracks"), trTitle: L2("Rennstrecken", "Race tracks"), trBack: L2("← Zurück", "← Back"), trGo: L2("Fahren", "Race"),
  trLap: L2("{n} Runden", "{n} laps"), trLap1: L2("1 Runde", "1 lap"), trOne: L2("One-Way", "One-way"), trBestLap: L2("Beste Runde {t}", "Best lap {t}"), trBestRun: L2("Bestzeit {t}", "Best time {t}"), trNone: L2("noch keine Zeit", "no time yet"),
  trEditor: L2("Deine Editor-Map", "Your editor map"), trEdInfo: L2("{n} · Tore aus dem Map-Editor (Werkzeug Rennen)", "{n} · gates from the map editor (race tool)"), trCar: L2("Auto", "Car"),
  trHint: L2("Bestzeiten und Ghost gelten je Strecke. Ändern sich die Tore einer Strecke, beginnen die Bestzeiten neu.", "Best times and ghost are per track. If a track's gates change, best times start over."),
  mPlay: L2("Spielen", "Play"), mPlaySoon: L2("kommt mit dem neuen Racing-Hub", "coming with the new racing hub"),
  trLaps: L2("Runden", "Laps"), pkTitle: L2("Auto wählen", "Choose your car"), pkBack: L2("← Strecken", "← Tracks"), pkGo: L2("Los", "Go"), pkLocal: L2("Nur lokal (noch nicht im Spiel)", "Local only (not in the game yet)"),
  pkLack: L2("Lackfarbe", "Paint"), pkOwn: L2("eigene Farbe", "own colour"), pkCalc: L2("wird gemessen …", "measuring …"), pkDrag: L2("Ziehen = Auto drehen", "Drag = rotate car"),
  stPS: L2("Leistung", "Power"), stNm: L2("Drehmoment", "Torque"), stKg: L2("Gewicht", "Weight"), stKgPS: L2("Leistungsgewicht", "Power-to-weight"), st100: L2("0–100 km/h", "0–100 km/h"), stVmax: L2("Höchstgeschwindigkeit", "Top speed"),
  stDrv: L2("Antrieb", "Drive"), stGear: L2("Getriebe", "Gearbox"), stGears: L2("{n} Gänge", "{n} gears"), stGear1: L2("1 Gang", "1 gear"), stRed: L2("Drehzahl max.", "Max. rpm"), stGrip: L2("Reifenhaftung", "Tyre grip"), stBrake: L2("Bremsen", "Brakes"),
  stCw: L2("Luftwiderstand (cw)", "Drag (cd)"), stHelp: L2("Fahrhilfen", "Driver aids"), stNone: L2("keine", "none"), stTank: L2("Tank", "Fuel tank"), stAkku: L2("Akku", "Battery"), stL100: L2("Verbrauch bei 100 km/h", "Consumption at 100 km/h"), stLen: L2("Länge × Breite", "Length × width"), mMap: L2("Map-Editor", "Map editor"), mHouse: L2("Haus-Editor", "House editor"), mCars: L2("Auto-Ersteller", "Car creator"),
  mChar: L2("Charakter", "Character"), mReset: L2("Spielstand zurücksetzen", "Reset progress"),
  mSure: L2("Bist du dir sicher? Dein gesamter Spielfortschritt geht verloren.", "Are you sure? All your progress will be lost."),
  mSureSub: L2("Geld, Finanzen und Charakter werden gelöscht. Maps und Häuser aus den Editoren bleiben erhalten.", "Money, finances and character are deleted. Maps and houses from the editors are kept."),
  mYes: L2("Ja, zurücksetzen", "Yes, reset"), mNo: L2("Abbrechen", "Cancel"), mHi: L2("Hallo {n}!", "Hi {n}!"),
  mPend: L2("warten im Laptop aufs Einsammeln", "waiting in the laptop to be collected"), mSet: L2("Einstellungen", "Settings"), mBack: L2("Zurück zu Color Space", "Back to Color Space"), mAcc: L2("Kontostand", "Balance"),
  mCode: L2("Masterpasswort", "Master password"), mDev: L2("Dev-kit", "Dev kit"), mWrong: L2("Falscher Code", "Wrong code"), mFull: L2("Der Browser-Speicher dieser Seite ist voll ({n} belegt). Der Code gilt deshalb nur bis zum Schließen des Tabs. Größte Einträge: {top}.", "This site\u2019s browser storage is full ({n} used). The code therefore only lasts until you close the tab. Largest entries: {top}."), mOk: L2("Öffnen", "Open"),
  sFov: L2("Sichtfeld (FOV)", "Field of view (FOV)"), sFovH: L2("Außenansicht, Standard 53,5°. Die Motorhaube verschiebt sich um gleich viel. Auch im Pausenmenü (Esc) einstellbar.", "Chase view, default 53.5°. The hood view shifts by the same amount. Also adjustable in the pause menu (Esc)."),
  sDof: L2("Unschärfe im Menü (Schärfentiefe)", "Menu blur (depth of field)"), trPrac: L2("Üben", "Practice"), trPracH: L2("Übungsmodus: keine Zeitmessung, R halten = zurückspulen", "Practice: no timing, hold R = rewind"),
  gpTitle: L2("Grafik einstellen", "Graphics setup"), gpInfo: L2("Wähl, auf welchem Gerät du spielst. Alles lässt sich später in den Einstellungen ändern.", "Choose the device you play on. You can change everything later in the settings."),
  gpLow: L2("Low (Mobile)", "Low (mobile)"), gpLowH: L2("Keine Schatten, Gras 50 m, kein Look, keine Unschärfe", "No shadows, grass 50 m, no look, no blur"),
  gpMid: L2("Mid (Laptop)", "Mid (laptop)"), gpMidH: L2("Niedrige Schatten, Gras 100 m, Look an", "Low shadows, grass 100 m, look on"),
  gpHigh: L2("High (Gaming-PC)", "High (gaming PC)"), gpHighH: L2("Hohe Schatten mit weiter Distanz, Gras 200 m, alles an", "High shadows with far distance, grass 200 m, everything on"),
  gpDone: L2("Grafik: {p}", "Graphics: {p}"),
  sLook: L2("Look-Stärke", "Look strength"), sLookH: L2("Farben und Effekte im Rennen (nicht die Kamera): 0 % = Spiel ohne Look, 100 % = voller Raycrr-Look. Auch im Pausenmenü (Esc) einstellbar.", "Colours and effects in races (not the camera): 0 % = game without look, 100 % = full Raycrr look. Also adjustable in the pause menu (Esc)."),
  sShDist: L2("Schattendistanz", "Shadow distance"), sShNear: L2("Niedrig", "Low"), sShMid: L2("Mittel", "Medium"), sShFar: L2("Weit", "Far"),
  sShDistH: L2("Wie weit Schatten zu sehen sind. Weiter = Schatten auch weit vorne, dafür etwas gröber und mehr Grafikleistung.", "How far shadows are visible. Farther = shadows far ahead too, but a bit coarser and more graphics load."),
  sGear: L2("Schaltung", "Gearbox"), sAuto: L2("Automatik", "Automatic"), sMan: L2("Manuell", "Manual"),
  sGearH: L2("Manuell: Umschalt hoch, F runter (über N bis R), Tanken dann mit G. Controller: B hoch, A runter, Handbremse X.", "Manual: Shift up, F down (via N to R), refuel with G then. Controller: B up, A down, handbrake X."),
  sDamp: L2("Lenkdämpfung", "Steering damping"), sDampH: L2("Begrenzt den größten Lenkeinschlag bei hohem Tempo (lenkt nicht langsamer). Wirkt ab 30 km/h, bei 180 km/h voll – auch mit dem Controller. 0 % = aus.", "Limits the maximum steering angle at high speed (does not steer slower). Starts at 30 km/h, full at 180 km/h – also with a controller. 0 % = off."),
  pkBest: L2("Deine Bestzeit mit diesem Auto", "Your best time with this car"), trBestCar: L2("{t} mit {c}", "{t} with {c}"),
  sSteer: L2("Lenkglättung", "Steering smoothing"), sSteerH: L2("Glättet die Tastatur-Lenkung ab 60 km/h, je schneller desto stärker. 0 % = aus, 100 % = Standard, 200 % = sehr weich.", "Smooths keyboard steering from 60 km/h, stronger the faster you go. 0 % = off, 100 % = default, 200 % = very soft."),
  sShadow: L2("Schatten", "Shadows"), sScale: L2("Auflösung", "Resolution"), sOn: L2("An", "On"), sOff: L2("Aus", "Off"), sLow: L2("Niedrig", "Low"), sMid: L2("Mittel", "Medium"), sHigh: L2("Hoch", "High"),
  sShadowH: L2("Niedrig = wie bisher (weich, großer Bereich). Mittel und Hoch: schärfere, genauere Schatten nahe am Auto, kosten mehr Grafikleistung.", "Low = as before (soft, large area). Medium and High: sharper, more precise shadows near the car, cost more graphics performance."),
  mSub: L2("Straßen bauen. Autos fahren. Rennen.", "Build roads. Drive cars. Race."),
  mFoot: L2("Version {v} · Grundlage aus Leaarn: Hub, Map-Editor mit neigbaren Straßen, Autos", "Version {v} · foundation from Leaarn: hub, map editor with banked roads, cars")
});

export class Menu {
  constructor(app, opts) {
    this.app = app; this.a = 0;
    const s = app.settings;
    const seg = (k, opts) => '<div class="rc-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    this.root = el("div", "rc-menu",
      '<div class="rc-mbox"><h1>RAY<span>CRR</span></h1><p class="rc-msub">' + t("mSub") + '</p>' +
      '<div class="rc-macc"><span>' + t("mAcc") + "</span><b>" + euro(geld()) + "</b></div>" +
      '<button class="rc-mb" data-m="play" disabled title="' + esc(t("mPlaySoon")) + '">' + t("mPlay") + " <small>" + esc(t("mPlaySoon")) + "</small></button>" +   /* v0.17: ausgegraut, bis Noah den Racing-Hub neu gebaut hat */
      '<button class="rc-mb rc-pri" data-m="tracks">' + t("mTracks") + (charakter() ? " <small>" + esc(t("mHi").replace("{n}", charakter().name)) + "</small>" : "") + "</button>" +
      '<button class="rc-mb" data-m="char">' + t("mChar") + "</button>" +
      '<details class="rc-set"><summary>' + t("mSet") + "</summary>" +
      '<label>' + t("sShadow") + "</label>" + seg("shadows", [[false, "sOff"], ["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) + '<p class="rc-dim rc-shint2">' + t("sShadowH") + "</p>" +
      '<label>' + t("sShDist") + "</label>" + seg("shadowDist", [["near", "sShNear"], ["mid", "sShMid"], ["far", "sShFar"]]) + '<p class="rc-dim rc-shint2">' + t("sShDistH") + "</p>" +
      '<label>' + t("sScale") + "</label>" + seg("scale", [[0.6, "60 %"], [0.8, "80 %"], [1, "100 %"]]) +
      '<label>' + t("sGrass") + "</label>" + seg("grass", [[50, "50 m"], [100, "100 m"], [200, "200 m"], [0, "sFar"]]) + '<p class="rc-dim rc-shint2">' + t("sGrassH") + "</p>" +
      '<label>' + t("sDof") + "</label>" + seg("dof", [[true, "sOn"], [false, "sOff"]]) +
      '<label>' + t("sGear") + "</label>" + seg("manual", [[false, "sAuto"], [true, "sMan"]]) + '<p class="rc-dim rc-shint2">' + t("sGearH") + "</p>" +
      '<label>' + t("sFov") + ' <b id="rc-sfv">' + String(s.fov == null ? KAMERA_STD.fov : s.fov).replace(".", PR.lang === "en" ? "." : ",") + '°</b></label><input type="range" class="rc-srange" data-sset="fov" min="40" max="100" step="0.5" value="' + (s.fov == null ? KAMERA_STD.fov : s.fov) + '"><p class="rc-dim rc-shint2">' + t("sFovH") + "</p>" +
      '<label>' + t("sLook") + ' <b id="rc-slk">' + (s.look == null ? 100 : s.look) + ' %</b></label><input type="range" class="rc-srange" data-sset="look" min="0" max="100" step="1" value="' + (s.look == null ? 100 : s.look) + '"><p class="rc-dim rc-shint2">' + t("sLookH") + "</p>" +
      '<label>' + t("sSteer") + ' <b id="rc-ssv">' + s.steerSmooth + ' %</b></label><input type="range" class="rc-srange" data-sset="steerSmooth" min="0" max="30" step="1" value="' + s.steerSmooth + '"><p class="rc-dim rc-shint2">' + t("sSteerH") + "</p>" +
      '<label>' + t("sDamp") + ' <b id="rc-sdv">' + (s.steerDamp == null ? 30 : s.steerDamp) + ' %</b></label><input type="range" class="rc-srange" data-sset="steerDamp" min="0" max="100" step="5" value="' + (s.steerDamp == null ? 30 : s.steerDamp) + '"><p class="rc-dim rc-shint2">' + t("sDampH") + "</p>" +
      "</details>" +
      '<a class="rc-mlink" href="#">← ' + t("mBack") + "</a></div>" +
      '<button class="rc-reset" data-m="reset">' + t("mReset") + "</button>" +
      '<button class="rc-reset rc-devkit" data-m="devkit">' + t("mDev") + "</button>" +   /* Dev-kit (seit v0.30): Editoren nur noch hier, mit Masterpasswort */
      '<div class="rc-devbox" id="rc-devbox" hidden></div>' +
      '<div class="rc-mfoot"><span>' + t("mFoot").replace("{v}", PR.VERSION) + "</span></div>");
    app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    this.root.addEventListener("input", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-sset"); if (!k) return; const S = this.app.settings; S[k] = +e.target.value; store.set(KEYS.settings, S); const em = this.root.querySelector(k === "fov" ? "#rc-sfv" : k === "look" ? "#rc-slk" : k === "steerDamp" ? "#rc-sdv" : "#rc-ssv"); if (em) em.textContent = String(S[k]).replace(".", PR.lang === "en" ? "." : ",") + (k === "fov" ? "°" : " %"); });
    this.root.addEventListener("change", (e) => { const id = e.target.getAttribute && e.target.getAttribute("data-laps"); if (id) { const R = store.get(RUNDEN_KEY, {}); R[id] = +e.target.value; store.set(RUNDEN_KEY, R); } });
    // Auto-Vorschau drehen: Ziehen auf freier Fläche (nicht in den Feldern)
    this.onPD = (e) => { if (!this.pk || e.target.closest(".rc-pkl,.rc-pkr,.rc-pkhead,.rc-pkgo")) return; this.pk.drag = e.clientX; this.pk.spin = 0; };
    this.onPM = (e) => { if (!this.pk || this.pk.drag == null) return; this.pk.a -= (e.clientX - this.pk.drag) * 0.01; this.pk.drag = e.clientX; };
    this.onPU = () => { if (this.pk && this.pk.drag != null) { this.pk.drag = null; this.pk.spin = 1.5; } };
    this.root.addEventListener("pointerdown", this.onPD); window.addEventListener("pointermove", this.onPM); window.addEventListener("pointerup", this.onPU);
    if (opts && opts.tracks) this.tracks();
    if (!s.preset) this.presetFrage();   // seit v0.21: einmal nach der Grafik-Voreinstellung fragen
    this.app.szene("menu");   // Noahs Hauptmenü-Szene (seit v0.18)
  }
  // ---------- Grafik-Voreinstellung (seit v0.21) ----------
  presetFrage() {
    const P = [["low", "gpLow", "gpLowH"], ["mid", "gpMid", "gpMidH"], ["high", "gpHigh", "gpHighH"]];
    this.gpDlg = el("div", "rc-dlg rc-gpdlg", "<div><h3>" + t("gpTitle") + '</h3><p>' + t("gpInfo") + '</p><div class="rc-gpopts">' + P.map((x) => '<button data-gp="' + x[0] + '"' + (x[0] === "mid" ? ' class="rc-pri"' : "") + "><b>" + t(x[1]) + "</b><small>" + t(x[2]) + "</small></button>").join("") + "</div></div>");
    this.root.appendChild(this.gpDlg);
  }
  presetSetzen(k) {
    const s = this.app.settings; Object.assign(s, GRAFIK[k] || GRAFIK.mid, { preset: k }); store.set(KEYS.settings, s);
    this.app.engine.quality({ shadows: s.shadows, scale: s.scale, shadowDist: s.shadowDist || "near" }); this.app.world.veg.setDist(s.grass);
    if (this.gpDlg) { this.gpDlg.remove(); this.gpDlg = null; }
    const set = this.root.querySelector(".rc-set"); if (set) set.querySelectorAll("[data-set]").forEach((b) => b.setAttribute("aria-pressed", String(String(s[b.getAttribute("data-set")]) === b.getAttribute("data-v"))));
    const lk = this.root.querySelector('[data-sset="look"]'); if (lk) { lk.value = s.look; const em = this.root.querySelector("#rc-slk"); if (em) em.textContent = s.look + " %"; }
    this.app.toast(t("gpDone").replace("{p}", t(k === "low" ? "gpLow" : k === "high" ? "gpHigh" : "gpMid")));
  }
  // Blick aus der Szenen-Kamera der geladenen Szene (Brennweite, Blende, Fokus) – seit v0.18
  szenenBlick(ziel) {
    const W = this.app.world, o = W.objs.list.find((x) => x.e.k === "kamera"); if (!o) return false;
    const P = kameraPose(o.e), k = Object.assign({}, KAM_DEF, o.e), d = ziel ? P.pos.distanceTo(ziel) : kameraFokus(o.e, W), cam = this.app.engine.camera;
    cam.position.copy(P.pos); cam.quaternion.copy(P.quat); if (Math.abs(cam.fov - P.fov) > 1e-3) { cam.fov = P.fov; cam.updateProjectionMatrix(); }
    this.app.engine.dof = this.app.settings.dof === false ? null : { focus: d, fs: k.fs, mm: k.mm }; this.app.engine.focus(P.pos.clone().addScaledVector(P.dir, Math.min(d, 40)));
    return true;
  }
  // Rennstrecken (seit Raycrr v0.12): eingebaute Strecken + eigene Editor-Map, Bestzeit je Strecke, Auto-Wahl
  tracks() {
    // Liste: schnellste Zeit über alle Autos (seit v0.21.2 mit Automodell); die Zeit des gewählten Autos steht in der Auto-Wahl
    const all = store.get(BEST_KEY, {}), best = (pre) => { let lap = null, run = null; Object.keys(all).forEach((k) => { if (k.indexOf(pre + "|") !== 0) return; const e = all[k]; if (e.lap && (lap == null || e.lap.t < lap.t)) lap = e.lap; if (e.run && (run == null || e.run.t < run.t)) run = e.run; }); return { lap: lap, run: run }; };
    const mitAuto = (x) => x.car ? t("trBestCar").replace("{t}", fmtTime(x.t)).replace("{c}", x.car) : fmtTime(x.t);
    const RN = store.get(RUNDEN_KEY, {});
    const row = (id, name, info, mode, laps, pre) => {
      const b = best(pre), bt = mode === "one" ? (b.run != null ? t("trBestRun").replace("{t}", mitAuto(b.run)) : t("trNone")) : (b.lap != null ? t("trBestLap").replace("{t}", mitAuto(b.lap)) : t("trNone"));
      // Rundkurs (seit v0.17): Rundenzahl 1–20 selbst wählen, gemerkt je Strecke
      const n = Math.max(1, Math.min(20, RN[id] || laps || 1));
      const m = mode === "one" ? "<i>" + t("trOne") + "</i>" : '<label class="rc-trlaps"><select data-laps="' + esc(id) + '">' + Array.from({ length: 20 }, (_, k) => '<option value="' + (k + 1) + '"' + (k + 1 === n ? " selected" : "") + ">" + (k + 1) + "</option>").join("") + "</select>" + t("trLaps") + "</label>";
      return '<div class="rc-trk"><div><b>' + esc(name) + '</b><small>' + esc(info) + '</small><span>' + m + bt + '</span></div><div class="rc-trbtns"><button data-tr="' + esc(id) + '" data-ue="1" title="' + esc(t("trPracH")) + '">' + t("trPrac") + '</button><button class="rc-pri" data-tr="' + esc(id) + '">' + t("trGo") + "</button></div></div>";
    };
    let h = '<div class="rc-trbox"><div class="rc-trhead"><h2>' + t("trTitle") + '</h2><button data-m="trback">' + t("trBack") + "</button></div>";
    h += STRECKEN.map((s) => row(s.id, tl(s.name), tl(s.info), s.auto ? s.auto.mode : s.mode || "lap", s.auto ? s.auto.laps || 1 : s.laps || 3, "b:" + s.id)).join("");
    const own = this.eigeneMap(), R = own && own.race; if (raceOk(R)) h += row("editor", t("trEditor"), t("trEdInfo").replace("{n}", own.name || "Map"), R.mode, R.laps, "e:" + (own.name || "map"));
    h += '<p class="rc-dim">' + t("trHint") + "</p></div>";
    let box = this.root.querySelector(".rc-trwrap"); if (!box) { box = el("div", "rc-trwrap", ""); this.root.appendChild(box); }
    box.innerHTML = h; box.hidden = false; this.root.querySelector(".rc-mbox").hidden = true;
  }
  // ---------- Auto-Wahl (seit v0.17): eigener Schritt nach der Strecke, drehendes Modell, Lackfarbe, Fahrzeugwerte ----------
  autoListe() {
    const L = SPIELAUTOS.map((a) => ({ k: "s:" + a.id, a: a, name: a.def.name, spiel: true }));
    // lokale Autos aus dem Auto-Ersteller, die (noch) nicht im Spiel sind: nur mit Dev-kit-Code, rot markiert
    if (isDev()) loadCars().list.forEach((d, i) => { if (imSpiel(d)) return; const c = JSON.parse(JSON.stringify(d)); c.mdl = normModell(c.mdl) || startModell(c); specAusModell(c); L.push({ k: "l:" + i, a: { id: "lokal", farben: [[L2("eigene Farbe", "own colour"), c.color]], def: c }, name: d.name || "?", spiel: false }); });
    return L;
  }
  pick(S) {
    const w = this.root.querySelector(".rc-trwrap"); if (w) w.hidden = true;
    const W = store.get(WAHL_KEY, {}), L = this.autoListe(), cur = L.find((c) => c.k === W.k) || L[0];
    this.pk = { S: S, L: L, c: cur, l: cur.spiel ? Math.max(0, Math.min(cur.a.farben.length - 1, W.l | 0)) : 0, a: 0, spin: 2.5, drag: null }; this.platz = null;
    this.root.classList.add("rc-picking"); this.pickUI();
    // Noahs Szene für die Auto-Wahl (seit v0.18): Auto auf dem Platzhalter, Blick aus der Szenen-Kamera; ohne Szene die schlichte Bühne von v0.17
    this.app.szene("autowahl").then((ok) => {
      if (!this.pk) return; const pl = ok ? this.app.world.objs.list.find((o) => o.e.k === "autoplatz") : null;
      if (pl) this.platz = pl.e; else this.buehne(); this.zeigeAuto();
    });
  }
  buehne() {
    this.pk.a = 0.6; this.pk.spin = 0;
    if (!this.stage) {
      this.hid = [this.app.world.terrain.group, this.app.world.roadGroup, this.app.world.veg.group, this.app.world.houseGroup, this.app.world.objs && this.app.world.objs.group].filter(Boolean).map((g) => [g, g.visible]); this.hid.forEach((h) => { h[0].visible = false; });
      this.stage = new THREE.Group(); this.app.engine.scene.add(this.stage);
      const gp = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshLambertMaterial({ color: 0x475657 })); gp.rotation.x = -Math.PI / 2; gp.receiveShadow = true; this.stage.add(gp);
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.42, 96), new THREE.MeshBasicMaterial({ color: 0xED6A5E })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; this.stage.add(ring);
    }
  }
  pickClose() {
    if (this.car) { if (this.car.parent) this.car.parent.remove(this.car); this.car = null; } this.platz = null;
    if (this.stage) { this.app.engine.scene.remove(this.stage); this.stage.traverse((o) => { if (o.geometry && o.parent === this.stage) o.geometry.dispose(); }); this.stage = null; }
    if (this.hid) { this.hid.forEach((h) => { h[0].visible = h[1]; }); this.hid = null; }
    const p = this.root.querySelector(".rc-pick"); if (p) p.remove(); this.root.classList.remove("rc-picking"); this.pk = null;
  }
  // eigene Map (Editor) für „Deine Editor-Map“: nur mit Dev-kit-Code, aus dem Browser-Speicher (die Welt zeigt gerade eine Szene)
  eigeneMap() {
    if (!isDev()) return null; if (this._own !== undefined) return this._own;
    let o = null; try { const raw = store.raw(_K.scene); if (raw) { const j = JSON.parse(raw); o = { name: j.name, race: j.race ? normRace(j.race) : null }; } } catch (e) {}
    return (this._own = o);
  }
  laps(S) { const id = S.id, R = store.get(RUNDEN_KEY, {}); return Math.max(1, Math.min(20, R[id] || S.laps || (S.auto && S.auto.laps) || 1)); }
  lapMode(S) { return S.id === "editor" ? ((this.eigeneMap() || {}).race || {}).mode || "lap" : S.auto ? S.auto.mode : S.mode || "lap"; }
  pickUI() {
    const P = this.pk, S = P.S, c = P.c, A = c.a;
    const nm = S.id === "editor" ? t("trEditor") : tl(S.name), lm = this.uebung ? t("trPrac") : this.lapMode(S) === "one" ? t("trOne") : (this.laps(S) === 1 ? t("trLap1") : t("trLap").replace("{n}", this.laps(S)));
    const item = (x) => '<button data-pk="' + esc(x.k) + '" aria-pressed="' + (x === c) + '"' + (x.spiel ? "" : ' class="rc-pkloc"') + '><i style="background:' + esc(x.spiel ? x.a.farben[x === c ? P.l : 0][1] : x.a.def.color) + '"></i>' + esc(x.name) + "</button>";
    const sp = P.L.filter((x) => x.spiel), lo = P.L.filter((x) => !x.spiel);
    let h = '<div class="rc-pkhead"><button data-m="pkback">' + t("pkBack") + "</button><div><h2>" + t("pkTitle") + "</h2><small>" + esc(nm) + " · " + lm + "</small></div></div>";
    h += '<div class="rc-pkl"><div class="rc-pkcars">' + sp.map(item).join("") + "</div>" + (lo.length ? "<h4>" + t("pkLocal") + '</h4><div class="rc-pkcars">' + lo.map(item).join("") + "</div>" : "") + "</div>";
    h += '<div class="rc-pkr"><h3' + (c.spiel ? "" : ' class="rc-pkloc"') + ">" + esc(c.name) + "</h3>" +
      "<h4>" + t("pkLack") + ": " + esc(c.spiel ? farbName(A, P.l) : t("pkOwn")) + '</h4><div class="rc-lack">' + A.farben.map((f, i) => '<button data-pkl="' + i + '" title="' + esc(tl(f[0])) + '" aria-pressed="' + (i === P.l) + '" style="background:' + f[1] + '"></button>').join("") + "</div>" +
      this.bestHTML(S, c) + '<div class="rc-pkstats" id="rc-pkstats">' + this.statsHTML(A.def, c.k) + "</div></div>";
    h += '<button class="rc-pri rc-pkgo" data-m="pkgo">' + t("pkGo") + ' →</button><p class="rc-pkdrag">' + t("pkDrag") + "</p>";
    let box = this.root.querySelector(".rc-pick"); if (!box) { box = el("div", "rc-pick", ""); this.root.appendChild(box); }
    box.innerHTML = h;
    if (!KENN.has(c.k)) { clearTimeout(this.kT); this.kT = setTimeout(() => { let k = null; try { k = kennwerte(A.def); } catch (e) { k = {}; } KENN.set(c.k, k); if (this.pk && this.pk.c === c) { const s = this.root.querySelector("#rc-pkstats"); if (s) s.innerHTML = this.statsHTML(A.def, c.k); } }, 60); }
  }
  // Bestzeit des gewählten Autos auf dieser Strecke (seit v0.21.2 gelten Bestzeiten je Auto)
  carKey(c) { return c.spiel ? c.k : "l:" + (c.a.def.name || c.name); }
  bestHTML(S, c) {
    if (this.uebung) return "";
    const pre = S.id === "editor" ? "e:" + ((this.eigeneMap() || {}).name || "map") : "b:" + S.id, ck = "#" + this.carKey(c), one = this.lapMode(S) === "one", all = store.get(BEST_KEY, {}), nm = c.a.def.name || c.name;
    let b = null;
    Object.keys(all).forEach((k) => {
      if (k.indexOf(pre + "|") !== 0) return; const e = all[k], own = k.slice(-ck.length) === ck, alt = k.indexOf("#") < 0;
      [one ? e.run : e.lap].forEach((x) => { if (x && (own || (alt && x.car === nm)) && (!b || x.t < b.t)) b = x; });
    });
    return '<p class="rc-pkbest">' + t("pkBest") + ": <b>" + (b ? fmtTime(b.t) : t("trNone")) + "</b></p>";
  }
  // die wichtigsten Fahrzeugwerte; Balken mit festen Skalen (vergleichbar zwischen allen Autos)
  statsHTML(d0, key) {
    const d = normCar(d0), K = KENN.get(key), ps = peakPS(d), nm = peakNm(d), de = PR.lang !== "en", num = (x, n) => x.toLocaleString(de ? "de-DE" : "en-GB", { minimumFractionDigits: n || 0, maximumFractionDigits: n || 0 });
    const bar = (f) => '<i class="rc-pkbar"><b style="width:' + Math.round(Math.max(0.03, Math.min(1, f)) * 100) + '%"></b></i>';
    const row = (k, v, f) => '<div><span>' + t(k) + "</span><b>" + v + "</b>" + (f == null ? "" : bar(f)) + "</div>";
    const wait = '<em class="rc-dim">' + t("pkCalc") + "</em>", DRV = { rwd: L2("Heck", "RWD"), fwd: L2("Front", "FWD"), awd: L2("Allrad", "AWD") };
    const hilf = [d.abs ? "ABS" : "", d.tcs ? (de ? "ASR" : "TCS") : ""].filter(Boolean).join(" · ") || t("stNone");
    return row("stPS", num(ps) + " PS", ps / 650) + row("stNm", num(nm) + " Nm", nm / 750) +
      row("st100", K ? (K.t100 ? num(K.t100, 1) + " s" : "–") : wait, K && K.t100 ? (12 - K.t100) / 9.5 : null) +
      row("stVmax", K ? num(K.vmax) + " km/h" : wait, K ? (K.vmax - 100) / 240 : null) +
      row("stKg", num(d.mass) + " kg") + row("stKgPS", num(d.mass / ps, 1) + " kg/PS", (14 - d.mass / ps) / 12) +
      row("stGrip", num(d.tire.mu, 2) + " µ", (d.tire.mu - 0.8) / 0.75) + row("stBrake", num(d.brake) + " Nm", d.brake / 5200) +
      row("stDrv", tl(DRV[d.drive] || DRV.rwd)) + row("stGear", d.elektro || d.gears.length === 1 ? t("stGear1") : t("stGears").replace("{n}", d.gears.length)) +
      row("stRed", num(d.engine.red) + (de ? " U/min" : " rpm")) + row("stCw", num(d.cd, 2)) + row("stHelp", hilf) +
      row(d.elektro ? "stAkku" : "stTank", d.elektro ? num(d.akku) + " kWh" : num(d.tank) + " l") +
      (d.elektro ? "" : row("stL100", K ? (K.l100 ? num(K.l100, 1) + " l/100 km" : "–") : wait));
  }
  zeigeAuto() {
    const P = this.pk; if (!P) return;
    if (this.car) { if (this.car.parent) this.car.parent.remove(this.car); this.car = null; }
    if (!this.platz && !this.stage) return;   // Szene lädt noch
    this.car = autoModell(P.c.a, P.l, this.app.world);
    if (this.platz) { const e = this.platz; this.car.position.set(e.x, e.y, e.z); this.app.engine.scene.add(this.car); } else this.stage.add(this.car);
  }
  pickGo() {
    const P = this.pk; if (!P) return; const c = P.c, S = P.S;
    store.set(WAHL_KEY, { k: c.k, l: P.l });
    const def = c.spiel ? lackiert(c.a, P.l) : JSON.parse(JSON.stringify(loadCars().list[+c.k.slice(2)]));
    const ex = { carDef: def, carKey: this.carKey(c) }; if (this.uebung) { ex.race = false; ex.practice = true; } else if (this.lapMode(S) === "lap") ex.laps = this.laps(S);
    this.app.raceTrack(S, ex);
  }
  click(e) {
    const tr = e.target.closest("[data-tr]"); if (tr) { const id = tr.getAttribute("data-tr"), S = id === "editor" ? { id: "editor" } : STRECKEN.find((x) => x.id === id); this.uebung = tr.hasAttribute("data-ue"); if (S) this.pick(S); return; }
    const gp = e.target.closest("[data-gp]"); if (gp) { this.presetSetzen(gp.getAttribute("data-gp")); return; }
    const pc = e.target.closest("[data-pk]"); if (pc && this.pk) { const c = this.pk.L.find((x) => x.k === pc.getAttribute("data-pk")); if (c && c !== this.pk.c) { this.pk.c = c; this.pk.l = 0; this.pickUI(); this.zeigeAuto(); } return; }
    const pl = e.target.closest("[data-pkl]"); if (pl && this.pk) { this.pk.l = +pl.getAttribute("data-pkl"); this.pickUI(); this.zeigeAuto(); return; }
    const b = e.target.closest("[data-m],[data-set]"); if (!b) return;
    const s = this.app.settings;
    if (b.hasAttribute("data-set")) {
      const k = b.getAttribute("data-set"), raw = b.getAttribute("data-v"), v = raw === "true" ? true : raw === "false" ? false : isNaN(+raw) ? raw : +raw;
      s[k] = v; store.set(KEYS.settings, s); this.app.engine.quality({ shadows: s.shadows, scale: s.scale, shadowDist: s.shadowDist || "near" }); this.app.world.veg.setDist(s.grass);
      b.parentNode.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o === b))); return;
    }
    const m = b.getAttribute("data-m");
    if (m === "play") this.app.go(charakter() ? "play" : "char", { first: true });
    else if (m === "char") this.app.go("char");
    else if (m === "tracks") this.tracks();
    else if (m === "pkback") { this.pickClose(); this.tracks(); this.app.szene("menu"); }
    else if (m === "pkgo") this.pickGo();
    else if (m === "trback") { const w = this.root.querySelector(".rc-trwrap"); if (w) w.remove(); this.root.querySelector(".rc-mbox").hidden = false; }
    else if (m === "reset") this.askReset();
    else if (m === "resetyes") { reset(); this.app.go("char", { first: true }); }
    else if (m === "resetno") { const d = this.root.querySelector(".rc-dlg"); if (d) d.remove(); }
    else if (m === "devkit") this.devkit();
    else if (m === "map" || m === "house" || m === "cars") { if (isDev()) this.app.go(m === "map" ? "editor" : m); }
    else if (m === "code") this.tryCode();
  }
  // Spielstand löschen: eigene Nachfrage (kein Browser-Dialog)
  askReset() {
    if (this.root.querySelector(".rc-dlg")) return;
    this.root.appendChild(el("div", "rc-dlg", '<div><h3>' + t("mSure") + "</h3><p>" + t("mSureSub") + '</p><div class="rc-btns"><button class="rc-danger" data-m="resetyes">' + t("mYes") + '</button><button data-m="resetno">' + t("mNo") + "</button></div></div>"));
  }
  // Dev-kit: erst Masterpasswort, dann Map-Editor / Haus-Editor / Auto-Ersteller (Passwort bleibt im Browser gemerkt)
  devkit() {
    const b = this.root.querySelector("#rc-devbox"); if (!b.hidden) { b.hidden = true; return; }
    b.hidden = false;
    if (isDev()) b.innerHTML = '<button data-m="map">' + t("mMap") + '</button><button data-m="house">' + t("mHouse") + '</button><button data-m="cars">' + t("mCars") + "</button>" + (this.fullMsg ? '<span class="rc-fullmsg">' + esc(this.fullMsg) + "</span>" : "");
    else { b.innerHTML = '<label>' + t("mCode") + '</label><div><input type="password" inputmode="numeric" id="rc-codein" autocomplete="off"><button data-m="code">' + t("mOk") + '</button></div><span id="rc-codemsg"></span>'; const i = b.querySelector("input"); i.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") this.tryCode(); }); i.focus(); }
  }
  tryCode() {
    const v = this.root.querySelector("#rc-codein").value.trim();
    if (v === DEV_CODE) {
      if (!unlockDev()) { const u = storeUsage(4); this.fullMsg = t("mFull").replace("{n}", kb(u.sum)).replace("{top}", u.top.map((q) => q[0] + " " + kb(q[1])).join(", ")); }
      const b = this.root.querySelector("#rc-devbox"); b.hidden = true; this.devkit();
    }
    else this.root.querySelector("#rc-codemsg").textContent = t("mWrong");
  }
  key() { return false; }
  update(dt) {
    if (this.pk) {   // Auto-Wahl: Kamera steht, das Auto dreht sich langsam (Ziehen dreht von Hand)
      const P = this.pk; if (P.drag == null) { if (P.spin > 0) P.spin -= dt; else P.a += dt * 0.35; }
      if (this.car) this.car.rotation.y = (this.platz ? (this.platz.a || 0) * Math.PI / 180 : 0) + P.a;
      if (this.platz && this.szenenBlick(this.car ? new THREE.Vector3(this.platz.x, this.platz.y + 0.6, this.platz.z) : null)) return;   // Fokus immer auf dem Auto
      this.app.engine.dof = null;
      const cam = this.app.engine.camera, w = innerWidth / Math.max(1, innerHeight), dist = w < 1.2 ? 14 : 11;
      cam.position.set(0, 2.3, dist); cam.lookAt(0, 0.55, 0); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
      this.app.engine.focus(new THREE.Vector3(0, 0, 0)); return;
    }
    if (this.app.szeneAn === "menu" && this.szenenBlick()) return;
    this.app.engine.dof = null;
    // Kamera kreist langsam um das Zuhause (ohne Szene)
    this.a += dt * 0.07;
    const h = this.app.world.home(), cx = h ? h.e.x : 0, cz = h ? h.e.z : 0, cy = h ? h.e.y : 0;
    const cam = this.app.engine.camera, x = cx + Math.cos(this.a) * 22, z = cz + Math.sin(this.a) * 22;
    cam.position.set(x, Math.max(this.app.world.terrain.heightAt(x, z) + 4, cy + 9), z); cam.lookAt(cx, cy + 1.5, cz);
    if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    this.app.engine.focus(new THREE.Vector3(cx, cy, cz));
  }
  dispose() { this.app.engine.dof = null; this.pickClose(); window.removeEventListener("pointermove", this.onPM); window.removeEventListener("pointerup", this.onPU); this.root.remove(); }
}
