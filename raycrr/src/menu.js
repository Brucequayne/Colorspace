// ===== menu.js · Hauptmenü: Spielen, Charakter, Einstellungen; Editoren nur über das unauffällige Dev-kit oben rechts (seit v0.30) =====
import * as THREE from "three";
import { t, addTexts, L2, tl, el, esc, store, KEYS, DEV_CODE, PR, isDev, unlockDev, storeUsage, kb } from "rc/core.js";
import { geld, euro, offen, charakter, reset } from "rc/save.js";
import { STRECKEN } from "rc/strecken.js";
import { BEST_KEY, raceOk, fmtTime } from "rc/race.js";
import { loadCars, saveCars } from "rc/autos.js";

addTexts({
  sGrass: L2("Gras-Sichtweite", "Grass view distance"), sFar: L2("Unbegrenzt", "Unlimited"), sGrassH: L2("Weniger Gras = schneller auf langsamen Rechnern", "Less grass = faster on slow computers"),
  mTracks: L2("Rennstrecken", "Race tracks"), trTitle: L2("Rennstrecken", "Race tracks"), trBack: L2("← Zurück", "← Back"), trGo: L2("Fahren", "Race"),
  trLap: L2("{n} Runden", "{n} laps"), trLap1: L2("1 Runde", "1 lap"), trOne: L2("One-Way", "One-way"), trBestLap: L2("Beste Runde {t}", "Best lap {t}"), trBestRun: L2("Bestzeit {t}", "Best time {t}"), trNone: L2("noch keine Zeit", "no time yet"),
  trEditor: L2("Deine Editor-Map", "Your editor map"), trEdInfo: L2("{n} · Tore aus dem Map-Editor (Werkzeug Rennen)", "{n} · gates from the map editor (race tool)"), trCar: L2("Auto", "Car"),
  trHint: L2("Bestzeiten und Ghost gelten je Strecke. Ändern sich die Tore einer Strecke, beginnen die Bestzeiten neu.", "Best times and ghost are per track. If a track's gates change, best times start over."),
  mPlay: L2("Spielen", "Play"), mMap: L2("Map-Editor", "Map editor"), mHouse: L2("Haus-Editor", "House editor"), mCars: L2("Auto-Ersteller", "Car creator"),
  mChar: L2("Charakter", "Character"), mReset: L2("Spielstand zurücksetzen", "Reset progress"),
  mSure: L2("Bist du dir sicher? Dein gesamter Spielfortschritt geht verloren.", "Are you sure? All your progress will be lost."),
  mSureSub: L2("Geld, Finanzen und Charakter werden gelöscht. Maps und Häuser aus den Editoren bleiben erhalten.", "Money, finances and character are deleted. Maps and houses from the editors are kept."),
  mYes: L2("Ja, zurücksetzen", "Yes, reset"), mNo: L2("Abbrechen", "Cancel"), mHi: L2("Hallo {n}!", "Hi {n}!"),
  mPend: L2("warten im Laptop aufs Einsammeln", "waiting in the laptop to be collected"), mSet: L2("Einstellungen", "Settings"), mBack: L2("Zurück zu Color Space", "Back to Color Space"), mAcc: L2("Kontostand", "Balance"),
  mCode: L2("Masterpasswort", "Master password"), mDev: L2("Dev-kit", "Dev kit"), mWrong: L2("Falscher Code", "Wrong code"), mFull: L2("Der Browser-Speicher dieser Seite ist voll ({n} belegt). Der Code gilt deshalb nur bis zum Schließen des Tabs. Größte Einträge: {top}.", "This site\u2019s browser storage is full ({n} used). The code therefore only lasts until you close the tab. Largest entries: {top}."), mOk: L2("Öffnen", "Open"),
  sFov: L2("Sichtfeld (FOV)", "Field of view (FOV)"), sFovH: L2("Außenansicht, Standard 55°. Die Motorhaube verschiebt sich um gleich viel. Auch im Pausenmenü (Esc) einstellbar.", "Chase view, default 55°. The hood view shifts by the same amount. Also adjustable in the pause menu (Esc)."),
  sGear: L2("Schaltung", "Gearbox"), sAuto: L2("Automatik", "Automatic"), sMan: L2("Manuell", "Manual"),
  sGearH: L2("Manuell: Umschalt hoch, F runter (über N bis R), Tanken dann mit G. Controller: B hoch, A runter, Handbremse X.", "Manual: Shift up, F down (via N to R), refuel with G then. Controller: B up, A down, handbrake X."),
  sSteer: L2("Lenkglättung", "Steering smoothing"), sSteerH: L2("Glättet die Tastatur-Lenkung ab 60 km/h, je schneller desto stärker. 0 % = aus, 100 % = Standard, 200 % = sehr weich.", "Smooths keyboard steering from 60 km/h, stronger the faster you go. 0 % = off, 100 % = default, 200 % = very soft."),
  sShadow: L2("Schatten", "Shadows"), sScale: L2("Auflösung", "Resolution"), sOn: L2("An", "On"), sOff: L2("Aus", "Off"),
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
      '<button class="rc-mb rc-pri" data-m="play">' + t("mPlay") + (charakter() ? " <small>" + esc(t("mHi").replace("{n}", charakter().name)) + "</small>" : "") + "</button>" +
      '<button class="rc-mb" data-m="tracks">' + t("mTracks") + "</button>" +
      '<button class="rc-mb" data-m="char">' + t("mChar") + "</button>" +
      '<details class="rc-set"><summary>' + t("mSet") + "</summary>" +
      '<label>' + t("sShadow") + "</label>" + seg("shadows", [[true, "sOn"], [false, "sOff"]]) +
      '<label>' + t("sScale") + "</label>" + seg("scale", [[0.6, "60 %"], [0.8, "80 %"], [1, "100 %"]]) +
      '<label>' + t("sGrass") + "</label>" + seg("grass", [[50, "50 m"], [100, "100 m"], [200, "200 m"], [0, "sFar"]]) + '<p class="rc-dim rc-shint2">' + t("sGrassH") + "</p>" +
      '<label>' + t("sGear") + "</label>" + seg("manual", [[false, "sAuto"], [true, "sMan"]]) + '<p class="rc-dim rc-shint2">' + t("sGearH") + "</p>" +
      '<label>' + t("sFov") + ' <b id="rc-sfv">' + (s.fov == null ? 55 : s.fov) + '°</b></label><input type="range" class="rc-srange" data-sset="fov" min="40" max="100" step="1" value="' + (s.fov == null ? 55 : s.fov) + '"><p class="rc-dim rc-shint2">' + t("sFovH") + "</p>" +
      '<label>' + t("sSteer") + ' <b id="rc-ssv">' + s.steerSmooth + ' %</b></label><input type="range" class="rc-srange" data-sset="steerSmooth" min="0" max="200" step="10" value="' + s.steerSmooth + '"><p class="rc-dim rc-shint2">' + t("sSteerH") + "</p>" +
      "</details>" +
      '<a class="rc-mlink" href="#">← ' + t("mBack") + "</a></div>" +
      '<button class="rc-reset" data-m="reset">' + t("mReset") + "</button>" +
      '<button class="rc-reset rc-devkit" data-m="devkit">' + t("mDev") + "</button>" +   /* Dev-kit (seit v0.30): Editoren nur noch hier, mit Masterpasswort */
      '<div class="rc-devbox" id="rc-devbox" hidden></div>' +
      '<div class="rc-mfoot"><span>' + t("mFoot").replace("{v}", PR.VERSION) + "</span></div>");
    app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    this.root.addEventListener("input", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-sset"); if (!k) return; const S = this.app.settings; S[k] = +e.target.value; store.set(KEYS.settings, S); const em = this.root.querySelector(k === "fov" ? "#rc-sfv" : "#rc-ssv"); if (em) em.textContent = S[k] + (k === "fov" ? "°" : " %"); });
    this.root.addEventListener("change", (e) => { if (e.target.id === "rc-trcar") { const C = loadCars(); C.cur = +e.target.value; saveCars(C); } });
    if (opts && opts.tracks) this.tracks();
  }
  // Rennstrecken (seit Raycrr v0.12): eingebaute Strecken + eigene Editor-Map, Bestzeit je Strecke, Auto-Wahl
  tracks() {
    const all = store.get(BEST_KEY, {}), best = (pre) => { let lap = null, run = null; Object.keys(all).forEach((k) => { if (k.indexOf(pre + "|") !== 0) return; const e = all[k]; if (e.lap && (lap == null || e.lap.t < lap)) lap = e.lap.t; if (e.run && (run == null || e.run.t < run)) run = e.run.t; }); return { lap: lap, run: run }; };
    const row = (id, name, info, mode, laps, pre) => {
      const b = best(pre), bt = mode === "one" ? (b.run != null ? t("trBestRun").replace("{t}", fmtTime(b.run)) : t("trNone")) : (b.lap != null ? t("trBestLap").replace("{t}", fmtTime(b.lap)) : t("trNone"));
      const m = mode === "one" ? t("trOne") : laps === 1 ? t("trLap1") : t("trLap").replace("{n}", laps);
      return '<div class="rc-trk"><div><b>' + esc(name) + '</b><small>' + esc(info) + '</small><span><i>' + m + "</i>" + bt + '</span></div><button class="rc-pri" data-tr="' + esc(id) + '">' + t("trGo") + "</button></div>";
    };
    let h = '<div class="rc-trbox"><div class="rc-trhead"><h2>' + t("trTitle") + '</h2><button data-m="trback">' + t("trBack") + "</button></div>";
    const C = loadCars(); h += '<label class="rc-trcar"><span>' + t("trCar") + '</span><select id="rc-trcar">' + C.list.map((d, i) => '<option value="' + i + '"' + (i === C.cur ? " selected" : "") + ">" + esc(d.name || "?") + "</option>").join("") + "</select></label>";
    h += STRECKEN.map((s) => row(s.id, tl(s.name), tl(s.info), s.auto ? s.auto.mode : s.mode || "lap", s.auto ? s.auto.laps || 1 : s.laps || 3, "b:" + s.id)).join("");
    const R = this.app.world.race; if (raceOk(R)) h += row("editor", t("trEditor"), t("trEdInfo").replace("{n}", this.app.world.name || "Map"), R.mode, R.laps, "e:" + (this.app.world.name || "map"));
    h += '<p class="rc-dim">' + t("trHint") + "</p></div>";
    let box = this.root.querySelector(".rc-trwrap"); if (!box) { box = el("div", "rc-trwrap", ""); this.root.appendChild(box); }
    box.innerHTML = h; this.root.querySelector(".rc-mbox").hidden = true;
  }
  click(e) {
    const tr = e.target.closest("[data-tr]"); if (tr) { const id = tr.getAttribute("data-tr"), S = id === "editor" ? { id: "editor" } : STRECKEN.find((x) => x.id === id); if (S) this.app.raceTrack(S); return; }
    const b = e.target.closest("[data-m],[data-set]"); if (!b) return;
    const s = this.app.settings;
    if (b.hasAttribute("data-set")) {
      const k = b.getAttribute("data-set"), raw = b.getAttribute("data-v"), v = raw === "true" ? true : raw === "false" ? false : isNaN(+raw) ? raw : +raw;
      s[k] = v; store.set(KEYS.settings, s); this.app.engine.quality({ shadows: s.shadows, scale: s.scale }); this.app.world.veg.setDist(s.grass);
      b.parentNode.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o === b))); return;
    }
    const m = b.getAttribute("data-m");
    if (m === "play") this.app.go(charakter() ? "play" : "char", { first: true });
    else if (m === "char") this.app.go("char");
    else if (m === "tracks") this.tracks();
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
    // Kamera kreist langsam um das Zuhause
    this.a += dt * 0.07;
    const h = this.app.world.home(), cx = h ? h.e.x : 0, cz = h ? h.e.z : 0, cy = h ? h.e.y : 0;
    const cam = this.app.engine.camera, x = cx + Math.cos(this.a) * 22, z = cz + Math.sin(this.a) * 22;
    cam.position.set(x, Math.max(this.app.world.terrain.heightAt(x, z) + 4, cy + 9), z); cam.lookAt(cx, cy + 1.5, cz);
    if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    this.app.engine.focus(new THREE.Vector3(cx, cy, cz));
  }
  dispose() { this.root.remove(); }
}
