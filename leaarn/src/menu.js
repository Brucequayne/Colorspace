// ===== menu.js · Hauptmenü: Spielen, Charakter, Einstellungen; Editoren nur über das unauffällige Dev-kit oben rechts (seit v0.30) =====
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, DEV_CODE, PR, isDev, unlockDev, storeUsage, kb } from "le/core.js";
import { geld, euro, offen, charakter, reset } from "le/save.js";

addTexts({
  sGrass: L2("Gras-Sichtweite", "Grass view distance"), sFar: L2("Unbegrenzt", "Unlimited"), sGrassH: L2("Weniger Gras = schneller auf langsamen Rechnern", "Less grass = faster on slow computers"),
  mPlay: L2("Spielen", "Play"), mMap: L2("Map-Editor", "Map editor"), mHouse: L2("Haus-Editor", "House editor"), mCars: L2("Auto-Ersteller", "Car creator"),
  mChar: L2("Charakter", "Character"), mReset: L2("Spielstand zurücksetzen", "Reset progress"),
  mSure: L2("Bist du dir sicher? Dein gesamter Spielfortschritt geht verloren.", "Are you sure? All your progress will be lost."),
  mSureSub: L2("Geld, Lernstatistik und Charakter werden gelöscht. Maps und Häuser aus den Editoren bleiben erhalten.", "Money, learning stats and character are deleted. Maps and houses from the editors are kept."),
  mYes: L2("Ja, zurücksetzen", "Yes, reset"), mNo: L2("Abbrechen", "Cancel"), mHi: L2("Hallo {n}!", "Hi {n}!"),
  mPend: L2("warten im Laptop aufs Einsammeln", "waiting in the laptop to be collected"), mSet: L2("Einstellungen", "Settings"), mBack: L2("Zurück zu Color Space", "Back to Color Space"), mAcc: L2("Kontostand", "Balance"),
  mCode: L2("Masterpasswort", "Master password"), mDev: L2("Dev-kit", "Dev kit"), mWrong: L2("Falscher Code", "Wrong code"), mFull: L2("Der Browser-Speicher dieser Seite ist voll ({n} belegt). Der Code gilt deshalb nur bis zum Schließen des Tabs, und Änderungen in den Editoren können nicht gespeichert werden. Größte Einträge: {top}.", "This site\u2019s browser storage is full ({n} used). The code therefore only lasts until you close the tab, and changes in the editors cannot be saved. Largest entries: {top}."), mOk: L2("Öffnen", "Open"),
  sShadow: L2("Schatten", "Shadows"), sScale: L2("Auflösung", "Resolution"), sOn: L2("An", "On"), sOff: L2("Aus", "Off"),
  mSub: L2("Lernen. Geld verdienen. Dein Zuhause ausbauen.", "Learn. Earn money. Build up your home."),
  mFoot: L2("Version {v} · Hub mit Zuhause, Lernmodus am Schreibtisch, Läden und Möbelhaus", "Version {v} · hub with home, learning mode at the desk, shops and furniture store")
});

export class Menu {
  constructor(app) {
    this.app = app; this.a = 0;
    const s = app.settings;
    const seg = (k, opts) => '<div class="le-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    this.root = el("div", "le-menu",
      '<div class="le-mbox"><h1>LEA<span>ARN</span></h1><p class="le-msub">' + t("mSub") + '</p>' +
      '<div class="le-macc"><span>' + t("mAcc") + "</span><b>" + euro(geld()) + "</b></div>" +
      '<button class="le-mb le-pri" data-m="play">' + t("mPlay") + (charakter() ? " <small>" + esc(t("mHi").replace("{n}", charakter().name)) + "</small>" : "") + "</button>" +
      '<button class="le-mb" data-m="char">' + t("mChar") + "</button>" +
      '<details class="le-set"><summary>' + t("mSet") + "</summary>" +
      '<label>' + t("sShadow") + "</label>" + seg("shadows", [[true, "sOn"], [false, "sOff"]]) +
      '<label>' + t("sScale") + "</label>" + seg("scale", [[0.6, "60 %"], [0.8, "80 %"], [1, "100 %"]]) +
      '<label>' + t("sGrass") + "</label>" + seg("grass", [[50, "50 m"], [100, "100 m"], [200, "200 m"], [0, "sFar"]]) + '<p class="le-dim le-shint2">' + t("sGrassH") + "</p>" +
      "</details>" +
      '<a class="le-mlink" href="#">← ' + t("mBack") + "</a></div>" +
      '<button class="le-reset" data-m="reset">' + t("mReset") + "</button>" +
      '<button class="le-reset le-devkit" data-m="devkit">' + t("mDev") + "</button>" +   /* Dev-kit (seit v0.30): Editoren nur noch hier, mit Masterpasswort */
      '<div class="le-devbox" id="le-devbox" hidden></div>' +
      '<div class="le-mfoot"><span>' + t("mFoot").replace("{v}", PR.VERSION) + "</span></div>");
    app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
  }
  click(e) {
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
    else if (m === "reset") this.askReset();
    else if (m === "resetyes") { reset(); this.app.go("char", { first: true }); }
    else if (m === "resetno") { const d = this.root.querySelector(".le-dlg"); if (d) d.remove(); }
    else if (m === "devkit") this.devkit();
    else if (m === "map" || m === "house" || m === "cars") { if (isDev()) this.app.go(m === "map" ? "editor" : m); }
    else if (m === "code") this.tryCode();
  }
  // Spielstand löschen: eigene Nachfrage (kein Browser-Dialog)
  askReset() {
    if (this.root.querySelector(".le-dlg")) return;
    this.root.appendChild(el("div", "le-dlg", '<div><h3>' + t("mSure") + "</h3><p>" + t("mSureSub") + '</p><div class="le-btns"><button class="le-danger" data-m="resetyes">' + t("mYes") + '</button><button data-m="resetno">' + t("mNo") + "</button></div></div>"));
  }
  // Dev-kit: erst Masterpasswort, dann Map-Editor / Haus-Editor / Auto-Ersteller (Passwort bleibt im Browser gemerkt)
  devkit() {
    const b = this.root.querySelector("#le-devbox"); if (!b.hidden) { b.hidden = true; return; }
    b.hidden = false;
    if (isDev()) { b.innerHTML = '<button data-m="map">' + t("mMap") + '</button><button data-m="house">' + t("mHouse") + '</button><button data-m="cars">' + t("mCars") + "</button>" + (this.fullMsg ? '<span class="le-fullmsg">' + esc(this.fullMsg) + "</span>" : ""); }
    else { b.innerHTML = '<label>' + t("mCode") + '</label><div><input type="password" inputmode="numeric" id="le-codein" autocomplete="off"><button data-m="code">' + t("mOk") + '</button></div><span id="le-codemsg"></span>'; const i = b.querySelector("input"); i.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") this.tryCode(); }); i.focus(); }
  }
  tryCode() {
    const v = this.root.querySelector("#le-codein").value.trim();
    if (v === DEV_CODE) {
      if (!unlockDev()) { const u = storeUsage(4); this.fullMsg = t("mFull").replace("{n}", kb(u.sum)).replace("{top}", u.top.map((q) => q[0] + " " + kb(q[1])).join(", ")); }
      const b = this.root.querySelector("#le-devbox"); b.hidden = true; this.devkit();
    }
    else this.root.querySelector("#le-codemsg").textContent = t("mWrong");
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
