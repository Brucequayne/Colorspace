// ===== menu.js · Hauptmenü (seit v0.1): Karriere, freier Flug, Einstellungen; Editoren versteckt oben rechts (v0.71) =====
// Seit v0.46 ist der Hintergrund eine Luftaufnahme der Map: 4 km über dem Boden, abends, die Kamera zieht langsam ihre Runde. Kein Flugzeug mehr.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, PR, edKnoepfe } from "ef/core.js";
import { autosave, neueHauptkarte, loadStandard, STD_NAME, status } from "ef/sceneio.js";
import { wolkenWerte } from "ef/wetter.js";
import { StartWahl } from "ef/startwahl.js";
import * as K from "ef/karriere.js"; import { grafikHtml, grafikKlick } from "ef/grafik.js";   /* Karriere (v0.43) */
import { karriereLaden } from "ef/karriereflug.js";
import * as SP from "ef/spielstand.js";   /* Spielstand als Datei (v0.60) */

addTexts({
  mSub: L2("Pre-Alpha · Karriere und freier Flug", "Pre-alpha · career and free flight"),
  mFly: L2("Freier Flug", "Free flight"), mPlanes: L2("Flugzeug-Ersteller", "Aircraft creator"), mEditor: L2("Map-Editor", "Map editor"), mWolken: L2("Wolken-Editor", "Cloud editor"), mGrafik: L2("Grafik-Editor", "Graphics editor"), mEdT: L2("Editoren", "Editors"), mEdK: L2("Editor-Knöpfe auch im Spiel zeigen (Wetter-Fenster, Replay, Pausenmenü). Gilt nur in diesem Browser.", "Also show editor buttons in the game (weather panel, replay, pause menu). Only applies in this browser."), mSet: L2("Einstellungen", "Settings"),
  mKarr: L2("Karriere starten", "Start career"), mKarrW: L2("Karriere fortsetzen", "Continue career"), mKarrN: L2("Neu", "New"), mKarrF: L2("Eine neue Karriere löscht die bisherige ({n}). Weiter?", "A new career deletes the current one ({n}). Continue?"),
  mBack: L2("Zurück zu Color Space", "Back to Color Space"), mFoot: L2("Euro Flight Simulator v{v} · Hauptkarte", "Euro Flight Simulator v{v} · main map"),
  mNeuK: L2("Neue Hauptkarte laden ({n})", "Load new main map ({n})"), mNeuH: L2("Es gibt einen neueren Stand der Hauptkarte. Laden ersetzt die Map, die in diesem Browser gespeichert ist.", "There is a newer version of the main map. Loading replaces the map saved in this browser."), mNeuF: L2("Gespeicherte Map in diesem Browser durch {n} ersetzen? Eigene Änderungen gehen verloren (vorher im Map-Editor exportieren).", "Replace the map saved in this browser with {n}? Your own changes will be lost (export them in the map editor first)."), mNeuL: L2("Hauptkarte wird geladen …", "Loading main map …")
});

/* h = Höhe über dem Boden (m), r = Radius der Runde (m), tempo (m/s), blick = Drehung zur Mitte, neig = Blick nach unten, zeit = Uhrzeit */
export const MENU = { h: 4000, r: 9000, tempo: 45, a: 2.4, blick: 0.35, neig: 0.36, zeit: 17.4, sicht: 26000, dunst: 14, wolken: { menge: 14, dichte: 40, dicke: 22, struktur: 30, samen: 11 } };
export class Menu {
  constructor(app) {
    this.app = app; const s = app.settings; if (!s.leistung) s.leistung = "aus"; const k = K.karriere();
    this.root = el("div", "ef-menu",
      '<div class="ef-mbox"><h1>EURO FLIGHT<span>SIMULATOR</span></h1><p class="ef-msub">' + t("mSub") + "</p>" +
      (k ? '<div class="ef-mkarr"><button class="ef-mb ef-pri" data-m="karr">' + t("mKarrW") + "<small>" + esc(k.firma) + " · " + K.euro(k.geld) + " · ★ " + K.zahl(k.rep) + '</small></button><button class="ef-mb ef-mklein" data-m="karrweg">' + t("mKarrN") + "</button></div>" : '<button class="ef-mb ef-pri" data-m="karrneu">' + t("mKarr") + "</button>") +
      '<div class="ef-ssreihe">' + (k ? '<button class="ef-mb" data-m="ssex" title="' + esc(t("ssH")) + '">' + t("ssEx") + "</button>" : "") + '<button class="ef-mb" data-m="ssim">' + t("ssIm") + "</button></div>" +
      '<button class="ef-mb" data-m="flight">' + t("mFly") + "</button>" +
      (neueHauptkarte(app.world) ? '<div class="ef-mneu"><button class="ef-mb" data-m="neuekarte">🗺 ' + esc(t("mNeuK").replace("{n}", STD_NAME)) + '</button><p class="ef-dim">' + t("mNeuH") + "</p></div>" : "") +
      '<details class="ef-set"><summary>' + t("mSet") + "</summary>" +
      grafikHtml(s) + "</details>" +
      '<a class="ef-mlink" href="#">← ' + t("mBack") + "</a></div>" +
      '<div class="ef-mfoot"><span>' + t("mFoot").replace("{v}", PR.VERSION) + "</span></div>" +
      /* v0.71: die Editoren stehen nicht mehr im Menü, nur noch hinter diesem unauffälligen Knopf oben rechts */
      '<button class="ef-edk" data-m="ed" aria-expanded="false" title="' + t("mEdT") + '" aria-label="' + t("mEdT") + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg></button><div class="ef-edp" hidden><b>' + t("mEdT") + "</b>" +
      [["editor", "mEditor"], ["planes", "mPlanes"], ["wolken", "mWolken"], ["grafik", "mGrafik"]].map((q) => '<button class="ef-mb" data-m="' + q[0] + '">' + t(q[1]) + "</button>").join("") + '<label><input type="checkbox" data-edk' + (edKnoepfe() ? " checked" : "") + "> <span>" + t("mEdK") + "</span></label></div>");
    this.root.addEventListener("change", (e) => { if (e.target.hasAttribute("data-edk")) edKnoepfe(e.target.checked); });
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
    if (grafikKlick(this.app, e)) return;
    if (e.target.closest(".ef-mlink")) { e.preventDefault(); location.hash = ""; return; }
    const b = e.target.closest("[data-m]"); if (!b) return; const m = b.getAttribute("data-m");
    if (m === "flight") { if (this.sw && !this.sw.weg) return; this.root.hidden = true; this.sw = new StartWahl(this.app, { flugzeuge: true, fertig: () => this.app.flug(), abbruch: () => { this.root.hidden = false; } }); }   /* v0.37: erst Flughafen und Startbahn wählen */
    else if (m === "neuekarte") { if (!window.confirm(t("mNeuF").replace("{n}", STD_NAME))) return; b.disabled = true; b.textContent = t("mNeuL"); setTimeout(() => loadStandard(this.app.world, PR.stamp).then((ok) => { if (!ok) { b.disabled = false; b.textContent = "🗺 " + t("mNeuK").replace("{n}", STD_NAME); this.app.toast(t("laFehlT") + ". " + t(status.grund === "gz" ? "laAlt" : "laFehl"), 8000); return; } autosave(this.app.world, "start"); if (this.app.mode === this) this.app.menue(); }), 60); }
    else if (m === "karrweg") { const k = K.karriere(); if (!k || window.confirm(t("mKarrF").replace("{n}", k.firma))) { K.loeschen(); this.app.go("gruenden"); } }
    else if (m === "ssex") SP.exportieren(this.app); else if (m === "ssim") SP.laden(this.app, this.app.ui, () => this.app.go("menu"));
    else if (m === "karrneu") this.app.go("gruenden");
    else if (m === "karr") { const k = K.karriere(); if (!k || !K.halleAn(this.app.world, k.hub)) this.app.go("gruenden"); else { b.disabled = true; karriereLaden(this.app, {}); } }
    else if (m === "planes") this.app.go("planes"); else if (m === "editor") this.app.go("editor"); else if (m === "wolken" || m === "grafik") this.app.go(m); else if (m === "ed") { const p = this.root.querySelector(".ef-edp"); p.hidden = !p.hidden; b.setAttribute("aria-expanded", String(!p.hidden)); }
  }
  key() { return false; }
  /* sehenswerte Stelle suchen: viel Land und Berge im Umkreis, dazu etwas Wasser. Grobes Raster (1 km) über die ganze Map, dauert wenige Millisekunden und passt auch für eigene Maps */
  static schoen(w) {
    const T = w.terrain, s = T.size || 0; if (!(s > 20000)) return null; const n = Math.min(160, Math.round(s / 1000)), st = s / n, H = new Float32Array(n * n), wy = w.env.wOn ? +w.env.wY || 0 : -1e9, P = (i) => (i + 0.5) * st - s / 2 + (T.ox || 0), R = Math.round(12000 / st); let best = null;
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
