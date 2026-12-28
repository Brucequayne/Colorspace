// ===== menu.js · Hauptmenü (seit v0.1): Testflug, Flugzeug-Ersteller, Map-Editor, Einstellungen =====
// Seit v0.46 ist der Hintergrund eine Luftaufnahme der Map: 4 km über dem Boden, abends, die Kamera zieht langsam ihre Runde. Kein Flugzeug mehr.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, PR } from "ef/core.js";
import { autosave, neueHauptkarte, loadStandard, STD_NAME, status } from "ef/sceneio.js";
import { VEG_Q } from "ef/vegetation.js";
import { wolkenWerte } from "ef/wetter.js";
import { StartWahl } from "ef/startwahl.js";
import * as K from "ef/karriere.js";   /* Karriere (v0.43) */
import { karriereLaden } from "ef/karriereflug.js";
import * as SP from "ef/spielstand.js";   /* Spielstand als Datei (v0.60) */

addTexts({
  mSub: L2("Pre-Alpha · Flugzeug-Ersteller und Testflug", "Pre-alpha · aircraft creator and test flight"),
  mFly: L2("Freier Flug", "Free flight"), mPlanes: L2("Flugzeug-Ersteller", "Aircraft creator"), mEditor: L2("Map-Editor", "Map editor"), mSet: L2("Einstellungen", "Settings"),
  mKarr: L2("Karriere starten", "Start career"), mKarrW: L2("Karriere fortsetzen", "Continue career"), mKarrN: L2("Neu", "New"), mKarrF: L2("Eine neue Karriere löscht die bisherige ({n}). Weiter?", "A new career deletes the current one ({n}). Continue?"),
  sTerr: L2("Gelände", "Terrain"), sTerrH: L2("Niedrig: ohne Dreiecke am Boden · Mittel: mit Dreiecken · Hoch: mit Dreiecken, und genaues Gelände lädt schon 16 km voraus.", "Low: no triangles on the ground · Medium: with triangles · High: with triangles, and detailed terrain loads 16 km ahead."),
  sShadow: L2("Schatten", "Shadows"), sOff: L2("Aus", "Off"), sLow: L2("Niedrig", "Low"), sMid: L2("Mittel", "Medium"), sHigh: L2("Hoch", "High"), sScale: L2("Auflösung", "Resolution"), sObj: L2("Objekt-Detail", "Object detail"), sVeg: L2("Vegetationsdichte", "Vegetation density"), sVegH: L2("Hoch: so dicht wie in der Karte gebaut · Mittel: 60 % · Niedrig: 30 % der Pflanzen (Bäume, Büsche, Gras, Steine). Hoch zeigt Gras bis 1,6 km weit, Mittel bis 800 m.", "High: as dense as built in the map · Medium: 60 % · Low: 30 % of the plants (trees, bushes, grass, rocks). High shows grass up to 1.6 km away, medium up to 800 m."), sObjH: L2("Niedrig: Low Detail ab 400 m · Mittel: ab 1 km · Hoch: ab 2,5 km (Bäume und Steine)", "Low: low detail from 400 m · Medium: from 1 km · High: from 2.5 km (trees and rocks)"),
  mBack: L2("Zurück zu Color Space", "Back to Color Space"), mFoot: L2("Euro Flight Simulator v{v} · Hauptkarte", "Euro Flight Simulator v{v} · main map"),
  mNeuK: L2("Neue Hauptkarte laden ({n})", "Load new main map ({n})"), mNeuH: L2("Es gibt einen neueren Stand der Hauptkarte. Laden ersetzt die Map, die in diesem Browser gespeichert ist.", "There is a newer version of the main map. Loading replaces the map saved in this browser."), mNeuF: L2("Gespeicherte Map in diesem Browser durch {n} ersetzen? Eigene Änderungen gehen verloren (vorher im Map-Editor exportieren).", "Replace the map saved in this browser with {n}? Your own changes will be lost (export them in the map editor first)."), mNeuL: L2("Hauptkarte wird geladen …", "Loading main map …")
});

/* h = Höhe über dem Boden (m), r = Radius der Runde (m), tempo (m/s), blick = Drehung zur Mitte, neig = Blick nach unten, zeit = Uhrzeit */
export const MENU = { h: 4000, r: 9000, tempo: 45, a: 2.4, blick: 0.35, neig: 0.36, zeit: 17.4, sicht: 26000, dunst: 14, wolken: { menge: 14, dichte: 40, dicke: 22, struktur: 30, samen: 11 } };
export class Menu {
  constructor(app) {
    this.app = app; const s = app.settings; if (!s.leistung) s.leistung = "aus"; const k = K.karriere();
    const seg = (k, opts) => '<div class="ef-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    this.root = el("div", "ef-menu",
      '<div class="ef-mbox"><h1>EURO FLIGHT<span>SIMULATOR</span></h1><p class="ef-msub">' + t("mSub") + "</p>" +
      (k ? '<div class="ef-mkarr"><button class="ef-mb ef-pri" data-m="karr">' + t("mKarrW") + "<small>" + esc(k.firma) + " · " + K.euro(k.geld) + " · ★ " + K.zahl(k.rep) + '</small></button><button class="ef-mb ef-mklein" data-m="karrweg">' + t("mKarrN") + "</button></div>" : '<button class="ef-mb ef-pri" data-m="karrneu">' + t("mKarr") + "</button>") +
      '<div class="ef-ssreihe">' + (k ? '<button class="ef-mb" data-m="ssex" title="' + esc(t("ssH")) + '">' + t("ssEx") + "</button>" : "") + '<button class="ef-mb" data-m="ssim">' + t("ssIm") + "</button></div>" +
      '<button class="ef-mb" data-m="flight">' + t("mFly") + "</button>" +
      '<button class="ef-mb" data-m="planes">' + t("mPlanes") + "</button>" +
      '<button class="ef-mb" data-m="editor">' + t("mEditor") + "</button>" +
      (neueHauptkarte(app.world) ? '<div class="ef-mneu"><button class="ef-mb" data-m="neuekarte">🗺 ' + esc(t("mNeuK").replace("{n}", STD_NAME)) + '</button><p class="ef-dim">' + t("mNeuH") + "</p></div>" : "") +
      '<details class="ef-set"><summary>' + t("mSet") + "</summary>" +
      "<label>" + t("sShadow") + "</label>" + seg("shadows", [[false, "sOff"], ["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) +
      "<label>" + t("sScale") + "</label>" + seg("scale", [[0.6, "60 %"], [0.8, "80 %"], [1, "100 %"]]) + "<label>" + t("sObj") + "</label>" + seg("objDetail", [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) + '<p class="ef-dim">' + t("sObjH") + "</p>" +
      "<label>" + t("sVeg") + "</label>" + seg("vegDens", [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) + '<p class="ef-dim">' + t("sVegH") + "</p><label>" + t("sTerr") + "</label>" + seg("terr", [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]]) + '<p class="ef-dim">' + t("sTerrH") + "</p><label>" + t("sPerf") + "</label>" + seg("leistung", [["aus", "sOff"], ["klein", "sPKlein"], ["gross", "sPGross"]]) + '<p class="ef-dim">' + t("sPerfH") + "</p></details>" +
      '<a class="ef-mlink" href="#">← ' + t("mBack") + "</a></div>" +
      '<div class="ef-mfoot"><span>' + t("mFoot").replace("{v}", PR.VERSION) + "</span></div>");
    app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    this.luft();
  }
  /* Luftaufnahme (v0.46). Die Map-Einstellungen (world.env) bleiben unverändert, nur Uhrzeit, Sicht und Dunst des Bildes ändern sich */
  luft() {
    const E = this.app.engine, w = this.app.world, T = w.terrain, L = w.apInfo || []; this.env0 = Object.assign({}, E.env); this.near0 = E.camera.near;
    this.mitte = Menu.schoen(w) || { x: L.length ? L[0].cx : T.ox || 0, z: L.length ? L[0].cz : T.oz || 0 }; this.a = MENU.a; this.y = null; w.sichtMin = MENU.sicht;
    E.setEnv({ time: MENU.zeit, view: MENU.sicht, fog: MENU.dunst }); E.camera.near = 5; E.camera.fov = 50; E.camera.updateProjectionMatrix(); this.update(0);
  }
  click(e) {
    const sb = e.target.closest("[data-set]");
    if (sb) { const k = sb.getAttribute("data-set"), raw = sb.getAttribute("data-v"), v = raw === "false" ? false : raw === "true" ? true : isNaN(+raw) ? raw : +raw; const S = this.app.settings; S[k] = v; if (k === "leistung") { if (v !== "aus") S.leistungM = v; this.app.lf.zeige(v); sb.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === sb))); return; } store.set(KEYS.settings, S); this.app.engine.quality({ shadows: S.shadows, scale: S.scale, shadowDist: S.shadowDist || "near" }); if (this.app.world) { this.app.world.veg.setLod(S.objDetail); this.app.world.veg.setQ(VEG_Q[S.vegDens] || 1); this.app.world.veg.gelaende(S.terr); } sb.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === sb))); return; }
    if (e.target.closest(".ef-mlink")) { e.preventDefault(); location.hash = ""; return; }
    const b = e.target.closest("[data-m]"); if (!b) return; const m = b.getAttribute("data-m");
    if (m === "flight") { if (this.sw && !this.sw.weg) return; this.root.hidden = true; this.sw = new StartWahl(this.app, { flugzeuge: true, fertig: () => this.app.flug(), abbruch: () => { this.root.hidden = false; } }); }   /* v0.37: erst Flughafen und Startbahn wählen */
    else if (m === "neuekarte") { if (!window.confirm(t("mNeuF").replace("{n}", STD_NAME))) return; b.disabled = true; b.textContent = t("mNeuL"); setTimeout(() => loadStandard(this.app.world, PR.stamp).then((ok) => { if (!ok) { b.disabled = false; b.textContent = "🗺 " + t("mNeuK").replace("{n}", STD_NAME); this.app.toast(t("laFehlT") + ". " + t(status.grund === "gz" ? "laAlt" : "laFehl"), 8000); return; } autosave(this.app.world, "start"); if (this.app.mode === this) this.app.menue(); }), 60); }
    else if (m === "karrweg") { const k = K.karriere(); if (!k || window.confirm(t("mKarrF").replace("{n}", k.firma))) { K.loeschen(); this.app.go("gruenden"); } }
    else if (m === "ssex") SP.exportieren(this.app); else if (m === "ssim") SP.laden(this.app, this.app.ui, () => this.app.go("menu"));
    else if (m === "karrneu") this.app.go("gruenden");
    else if (m === "karr") { const k = K.karriere(); if (!k || !K.halleAn(this.app.world, k.hub)) this.app.go("gruenden"); else { b.disabled = true; karriereLaden(this.app, {}); } }
    else if (m === "planes") this.app.go("planes"); else if (m === "editor") this.app.go("editor");
  }
  key() { return false; }
  /* sehenswerte Stelle suchen: viel Land und Berge im Umkreis, dazu etwas Wasser. Grobes Raster (1 km) über die ganze Map, dauert wenige Millisekunden und passt auch für eigene Maps */
  static schoen(w) {
    const T = w.terrain, s = T.size || 0; if (!(s > 20000)) return null; const n = Math.min(160, Math.round(s / 1000)), st = s / n, H = new Float32Array(n * n), wy = w.env.wOn ? +w.env.wY || 0 : -1e9, P = (i) => (i + 0.5) * st - s / 2, R = Math.round(12000 / st); let best = null;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = P(i), z = P(j); H[j * n + i] = !T.inside || T.inside(x, z) ? Math.max(0, T.heightAt(x, z) - wy) : 0; }
    for (let j = R; j < n - R; j += 2) for (let i = R; i < n - R; i += 2) { let l = 0, m = 0, q = 0, k = 0; for (let b = -R; b <= R; b += 2) for (let a = -R; a <= R; a += 2) { if (a * a + b * b > R * R) continue; const h = H[(j + b) * n + i + a]; k++; if (h > 1) l++; m += h; q += h * h; } const v = Math.sqrt(Math.max(0, q / k - m * m / k / k)), p = Math.min(0.85, l / k) + Math.min(0.5, v / 1200); if (!best || p > best.p) best = { p: p, x: P(i), z: P(j) }; }
    return best && best.p > 0.05 ? best : null;
  }
  update(dt) {
    const c = this.app.engine.camera, M = this.mitte, r = MENU.r; this.a += dt * MENU.tempo / r;
    const x = M.x + Math.sin(this.a) * r, z = M.z + Math.cos(this.a) * r, T = this.app.world.terrain, g = !T.inside || T.inside(x, z) ? T.heightAt(x, z) : 0; this.y = this.y == null ? g : this.y + (g - this.y) * Math.min(1, dt * 0.15);   /* 4 km über dem Boden, sanft dem Gelände nach */
    c.position.set(x, this.y + MENU.h, z); const b = this.a + Math.PI + MENU.blick, k = Math.cos(MENU.neig); this.f = (this.f || new THREE.Vector3()).set(x + Math.sin(b) * k * 1000, this.y + MENU.h - Math.sin(MENU.neig) * 1000, z + Math.cos(b) * k * 1000); c.up.set(0, 1, 0); c.lookAt(this.f);
    const S = this.app.engine.style; if (S) S.wetter = this.wk || (this.wk = wolkenWerte(MENU.wolken));   /* wenige flache Wolken unter der Kamera, damit das Land frei bleibt */
    this.app.engine.focus(c.position);
  }
  dispose() { if (this.sw && !this.sw.weg) this.sw.zu(false); const E = this.app.engine; this.app.world.sichtMin = 0; if (E.style) E.style.wetter = null; E.setEnv({ time: this.app.world.env.time, view: this.env0.view, fog: this.env0.fog }); this.root.remove(); }
}
export { autosave };
