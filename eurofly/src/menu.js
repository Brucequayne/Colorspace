// ===== menu.js · Hauptmenü (seit v0.1): Testflug, Flugzeug-Ersteller, Map-Editor, Einstellungen =====
// Im Hintergrund steht das aktuelle Flugzeug am Anfang der Landebahn, die Kamera kreist langsam (später: der Hangar als begehbares Menü).
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, PR } from "ef/core.js";
import { aktuellesFlugzeug } from "ef/flugzeug.js";
import { flugzeugAusModell, beinStellen } from "ef/planemesh.js";
import { autosave, neueHauptkarte, loadStandard, STD_NAME } from "ef/sceneio.js";
import { VEG_Q } from "ef/vegetation.js";
import { StartWahl } from "ef/startwahl.js";
import * as K from "ef/karriere.js";   /* Karriere (v0.43) */
import { karriereStart } from "ef/karriereflug.js";

addTexts({
  mSub: L2("Pre-Alpha · Flugzeug-Ersteller und Testflug", "Pre-alpha · aircraft creator and test flight"),
  mFly: L2("Freier Flug", "Free flight"), mPlanes: L2("Flugzeug-Ersteller", "Aircraft creator"), mEditor: L2("Map-Editor", "Map editor"), mSet: L2("Einstellungen", "Settings"),
  mKarr: L2("Karriere starten", "Start career"), mKarrW: L2("Karriere fortsetzen", "Continue career"), mKarrN: L2("Neu", "New"), mKarrF: L2("Eine neue Karriere löscht die bisherige ({n}). Weiter?", "A new career deletes the current one ({n}). Continue?"),
  sShadow: L2("Schatten", "Shadows"), sOff: L2("Aus", "Off"), sLow: L2("Niedrig", "Low"), sMid: L2("Mittel", "Medium"), sHigh: L2("Hoch", "High"), sScale: L2("Auflösung", "Resolution"), sObj: L2("Objekt-Detail", "Object detail"), sVeg: L2("Vegetationsdichte", "Vegetation density"), sVegH: L2("Hoch: so dicht wie in der Karte gebaut · Mittel: 60 % · Niedrig: 30 % der Pflanzen (Bäume, Büsche, Gras, Steine). Hoch zeigt Gras bis 1,6 km weit, Mittel bis 800 m.", "High: as dense as built in the map · Medium: 60 % · Low: 30 % of the plants (trees, bushes, grass, rocks). High shows grass up to 1.6 km away, medium up to 800 m."), sObjH: L2("Niedrig: Low Detail ab 400 m · Mittel: ab 1 km · Hoch: ab 2,5 km (Bäume und Steine)", "Low: low detail from 400 m · Medium: from 1 km · High: from 2.5 km (trees and rocks)"),
  mBack: L2("Zurück zu Color Space", "Back to Color Space"), mFoot: L2("Euro Flight Simulator v{v} · Hauptkarte", "Euro Flight Simulator v{v} · main map"),
  mNeuK: L2("Neue Hauptkarte laden ({n})", "Load new main map ({n})"), mNeuH: L2("Es gibt einen neueren Stand der Hauptkarte. Laden ersetzt die Map, die in diesem Browser gespeichert ist.", "There is a newer version of the main map. Loading replaces the map saved in this browser."), mNeuF: L2("Gespeicherte Map in diesem Browser durch {n} ersetzen? Eigene Änderungen gehen verloren (vorher im Map-Editor exportieren).", "Replace the map saved in this browser with {n}? Your own changes will be lost (export them in the map editor first)."), mNeuL: L2("Hauptkarte wird geladen …", "Loading main map …"),
  mPlane: L2("Aktuelles Flugzeug: {n}", "Current aircraft: {n}")
});

export class Menu {
  constructor(app) {
    this.app = app; const s = app.settings; if (!s.leistung) s.leistung = "aus"; const d = aktuellesFlugzeug(), k = K.karriere();
    const seg = (k, opts) => '<div class="ef-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    this.root = el("div", "ef-menu",
      '<div class="ef-mbox"><h1>EURO FLIGHT<span>SIMULATOR</span></h1><p class="ef-msub">' + t("mSub") + "</p>" +
      '<p class="ef-mplane">' + esc(t("mPlane").replace("{n}", d.name || "?")) + "</p>" +
      (k ? '<div class="ef-mkarr"><button class="ef-mb ef-pri" data-m="karr">' + t("mKarrW") + "<small>" + esc(k.firma) + " · " + K.euro(k.geld) + " · ★ " + K.zahl(k.rep) + '</small></button><button class="ef-mb ef-mklein" data-m="karrweg">' + t("mKarrN") + "</button></div>" : '<button class="ef-mb ef-pri" data-m="karrneu">' + t("mKarr") + "</button>") +
      '<button class="ef-mb" data-m="flight">' + t("mFly") + "</button>" +
      '<button class="ef-mb" data-m="planes">' + t("mPlanes") + "</button>" +
      '<button class="ef-mb" data-m="editor">' + t("mEditor") + "</button>" +
      (neueHauptkarte(app.world) ? '<div class="ef-mneu"><button class="ef-mb" data-m="neuekarte">🗺 ' + esc(t("mNeuK").replace("{n}", STD_NAME)) + '</button><p class="ef-dim">' + t("mNeuH") + "</p></div>" : "") +
      '<details class="ef-set"><summary>' + t("mSet") + "</summary>" +
      "<label>" + t("sShadow") + "</label>" + seg("shadows", [[false, "sOff"], ["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) +
      "<label>" + t("sScale") + "</label>" + seg("scale", [[0.6, "60 %"], [0.8, "80 %"], [1, "100 %"]]) + "<label>" + t("sObj") + "</label>" + seg("objDetail", [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) + '<p class="ef-dim">' + t("sObjH") + "</p>" +
      "<label>" + t("sVeg") + "</label>" + seg("vegDens", [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) + '<p class="ef-dim">' + t("sVegH") + "</p><label>" + t("sPerf") + "</label>" + seg("leistung", [["aus", "sOff"], ["klein", "sPKlein"], ["gross", "sPGross"]]) + '<p class="ef-dim">' + t("sPerfH") + "</p></details>" +
      '<a class="ef-mlink" href="#">← ' + t("mBack") + "</a></div>" +
      '<div class="ef-mfoot"><span>' + t("mFoot").replace("{v}", PR.VERSION) + "</span></div>");
    app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    // Flugzeug am Bahnanfang als Kulisse
    this.P = flugzeugAusModell(d, app.engine.renderer); app.engine.scene.add(this.P.group);
    const w = app.world; let S = { x: 0, z: -1400, a: 0 }, bl = 0; (w.apInfo || []).forEach((f) => f.rwys.forEach((r) => { if (r.len > bl) { bl = r.len; const e = r.ends[0]; S = { x: e.T.x + e.u.x * 120, z: e.T.z + e.u.z * 120, a: Math.atan2(e.u.x, e.u.z) }; } }));   /* v0.43: auf der längsten Piste der Map */
    const g = w.ground(S.x, S.z, {}); this.pos = new THREE.Vector3(S.x, g.h + this.P.M.cg[1] - 0.15, S.z); this.P.group.rotation.y = S.a;
    this.P.group.position.copy(this.pos); this.P.legs.forEach((L) => beinStellen(L, 0.15, 0, 0, 0));
    this.a = 0.6; this.dist = Math.max(30, this.P.M.L * 1.3);
  }
  click(e) {
    const sb = e.target.closest("[data-set]");
    if (sb) { const k = sb.getAttribute("data-set"), raw = sb.getAttribute("data-v"), v = raw === "false" ? false : raw === "true" ? true : isNaN(+raw) ? raw : +raw; const S = this.app.settings; S[k] = v; if (k === "leistung") { if (v !== "aus") S.leistungM = v; this.app.lf.zeige(v); sb.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === sb))); return; } store.set(KEYS.settings, S); this.app.engine.quality({ shadows: S.shadows, scale: S.scale, shadowDist: S.shadowDist || "near" }); if (this.app.world) { this.app.world.veg.setLod(S.objDetail); this.app.world.veg.setQ(VEG_Q[S.vegDens] || 1); } sb.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === sb))); return; }
    if (e.target.closest(".ef-mlink")) { e.preventDefault(); location.hash = ""; return; }
    const b = e.target.closest("[data-m]"); if (!b) return; const m = b.getAttribute("data-m");
    if (m === "flight") { if (this.sw && !this.sw.weg) return; this.root.hidden = true; this.sw = new StartWahl(this.app, { fertig: () => this.app.go("flight"), abbruch: () => { this.root.hidden = false; } }); }   /* v0.37: erst Flughafen und Startbahn wählen */
    else if (m === "neuekarte") { if (!window.confirm(t("mNeuF").replace("{n}", STD_NAME))) return; b.disabled = true; b.textContent = t("mNeuL"); setTimeout(() => loadStandard(this.app.world, PR.stamp).then(() => { autosave(this.app.world, "start"); if (this.app.mode === this) this.app.go("menu"); }), 60); }
    else if (m === "karrweg") { const k = K.karriere(); if (!k || window.confirm(t("mKarrF").replace("{n}", k.firma))) { K.loeschen(); this.app.go("gruenden"); } }
    else if (m === "karrneu") this.app.go("gruenden");
    else if (m === "karr") { const k = K.karriere(); if (!k || !K.halleAn(this.app.world, k.hub)) this.app.go("gruenden"); else { b.disabled = true; setTimeout(() => karriereStart(this.app, {}), 30); } }
    else if (m === "planes") this.app.go("planes"); else if (m === "editor") this.app.go("editor");
  }
  key() { return false; }
  update(dt) {
    this.a += dt * 0.08; const cam = this.app.engine.camera, p = this.pos;
    cam.position.set(p.x + Math.sin(this.a) * this.dist, p.y + this.dist * 0.28, p.z + Math.cos(this.a) * this.dist); cam.lookAt(p.x, p.y + 1, p.z);
    if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); }
    this.app.engine.focus(p);
  }
  dispose() { if (this.sw && !this.sw.weg) this.sw.zu(false); this.app.engine.scene.remove(this.P.group); this.root.remove(); }
}
export { autosave };
