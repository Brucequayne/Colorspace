// ===== grafik.js · Grafikstufen wählen und anwenden (seit v0.71 mit Presets, vorher einzelne Knöpfe) =====
// Spieler wählen nur Niedrig, Mittel oder Hoch (settings.grafik). Was eine Stufe bedeutet, steht in grafikwerte.js und wird im Grafik-Editor (grafikui.js) eingestellt.
// Eigene Werte aus dem Editor liegen in diesem Browser (KEYS.grafik), bis eine Version mit neuem Standard kommt (GF_VER).
// grafikHtml() baut die Knöpfe für Haupt- und Pausenmenü, grafikKlick() stellt um, grafikAnwenden() verteilt die Werte an Motor, Welt und Nachbearbeitung.
import { t, addTexts, L2, store, KEYS } from "ef/core.js";
import { spurenLoeschen } from "ef/abdruecke.js";
import { GF_STUFEN, GF_VER, GQ, gfNorm, gqSetzen } from "ef/grafikwerte.js";

addTexts({
  sGraf: L2("Grafik", "Graphics"), sGrafH: L2("Niedrig: für Laptops und ältere Rechner · Mittel: für die meisten Grafikkarten, mit volumetrischen Wolken · Hoch: für starke Grafikkarten, mit allen Spiegelungen im Wasser und mehr Weitsicht.", "Low: for laptops and older computers · Medium: for most graphics cards, with volumetric clouds · High: for powerful graphics cards, with full water reflections and more distant detail."),
  sOff: L2("Aus", "Off"), sLow: L2("Niedrig", "Low"), sMid: L2("Mittel", "Medium"), sHigh: L2("Hoch", "High"),
  sSpur: L2("Bleibende Reifenabdrücke", "Lasting tyre marks"), sSpurH: L2("Reifenspuren und Spuren von Unfällen in der Karriere. Niedrig: 30 min Spielzeit · Mittel: 4 h Spielzeit · Hoch: für immer.", "Tyre marks and crash marks in the career. Low: 30 min of play · Medium: 4 h of play · High: forever."), sSpurW: L2("Reifenspuren und Abdrücke zurücksetzen", "Clear tyre marks and imprints"), sSpurJ: L2("Wirklich alle Spuren löschen?", "Really clear all marks?"), sSpurOk: L2("Alle Spuren sind weg.", "All marks are gone.")
});
/* Startwert nach dem Namen der Grafikkarte: eingebaute Grafik und Handys Niedrig, starke Karten Hoch */
export function grafikStart(r) {
  let n = ""; try { const g = r.getContext(), x = g.getExtension("WEBGL_debug_renderer_info"); n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ""); } catch (e) {}
  if (/swiftshader|llvmpipe|basic render|software/i.test(n)) return "low"; if (/RTX\s?(20[78]0|30[6-9]0|40\d0|50\d0)|RX\s?(6[789]\d0|7[6-9]\d0|9\d{3})|M[1-9]\s(Pro|Max|Ultra)/i.test(n)) return "high"; if (/nvidia|geforce|radeon\s(rx|pro)|arc\sa|apple\sm/i.test(n)) return "mid"; return "low";
}
/* ---- Presets ---- */
let PS = null;
export function presets() { if (!PS) { const s = store.get(KEYS.grafik, null), o = s && s.ver === GF_VER && s.stufen ? s.stufen : {}; PS = {}; GF_STUFEN.forEach((k) => { PS[k] = gfNorm(o[k], k); }); } return PS; }
export function presetsSichern() { store.set(KEYS.grafik, { ver: GF_VER, stufen: presets() }); }
export function presetsSetzen(o) { const P = presets(); GF_STUFEN.forEach((k) => { P[k] = gfNorm(o && o[k], k); }); presetsSichern(); }
export function grafikStufe(app) { const S = app.settings; if (GF_STUFEN.indexOf(S.grafik) < 0) S.grafik = GF_STUFEN.indexOf(S.wolken) > 0 ? S.wolken : grafikStart(app.engine.renderer); return S.grafik; }   /* wolken: Einstellung aus v0.70 */
/* ---- Anwenden ---- P: Werte (leer = gewählte Stufe). Nur was sich geändert hat, wird angefasst; Pflanzen neu bauen und Schatten umschalten dauern kurz */
export function grafikAnwenden(app, P) {
  const alt = app.gqAlt || {}, E = app.engine, W = app.world; P = P || presets()[grafikStufe(app)]; const neu = (...k) => k.some((q) => alt[q] !== P[q]); gqSetzen(P); app.gqAlt = Object.assign({}, P);
  if (neu("sAn", "sMap", "sWeit", "sScharf", "scale")) E.quality();
  if (neu("sicht", "nebel")) E.setEnv({});
  if (W) {
    if (neu("baumQ", "grasQ")) W.veg.setQ(GQ.baumQ / 100, GQ.grasQ / 100); if (neu("baumD")) W.veg.setLod(GQ.baumD); if (neu("grasW", "grasN", "grasQ", "deckeW", "decke")) W.veg.culled = null;
    if (neu("gFein", "gMittel", "gGrob") && W.terrain.tiles) W.terrain.lodNeu = true; if (neu("hausN", "hausM", "hausX", "bueroN", "bueroW") && app.modeName !== "editor") W.bauten.stufe();
  }
  const p = E.style && E.style.post; if (p && p.w3 && neu("wZeil", "wSchr", "wKlein", "wWachs", "wLicht", "wSch")) { p.w3.n = Math.min(p.w3.n, 2); p.w3.neuS = true; }
}
export function grafikWaehlen(app, k) { if (GF_STUFEN.indexOf(k) < 0) return; app.settings.grafik = k; store.set(KEYS.settings, app.settings); grafikAnwenden(app); }

export function grafikHtml(s) {
  const seg = (k, opts) => '<div class="ef-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>", LMH = [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]], h = (k) => '<p class="ef-dim">' + t(k) + "</p>", l = (k) => "<label>" + t(k) + "</label>"; if (!s.leistung) s.leistung = "aus"; if (!s.spuren) s.spuren = "mid";
  return l("sGraf") + seg("grafik", LMH) + h("sGrafH") + l("sSpur") + seg("spuren", LMH) + h("sSpurH") + '<button class="ef-spweg" data-spweg>' + t("sSpurW") + "</button>" + l("sPerf") + seg("leistung", [["aus", "sOff"], ["klein", "sPKlein"], ["gross", "sPGross"]]) + h("sPerfH");
}
/* true = der Klick war für die Grafikeinstellungen */
export function grafikKlick(app, e) {
  const w = e.target.closest("[data-spweg]"); if (w) { if (!w.classList.contains("ef-ja")) { w.classList.add("ef-ja"); w.textContent = t("sSpurJ"); setTimeout(() => { if (w.isConnected) { w.classList.remove("ef-ja"); w.textContent = t("sSpurW"); } }, 3500); } else { w.classList.remove("ef-ja"); w.textContent = t("sSpurW"); spurenLoeschen(app); app.toast(t("sSpurOk"), 3000); } return true; }
  const sb = e.target.closest("[data-set]"); if (!sb) return false; const k = sb.getAttribute("data-set"), v = sb.getAttribute("data-v"), S = app.settings;
  if (k === "leistung") { S[k] = v; if (v !== "aus") S.leistungM = v; app.lf.zeige(v); } else if (k === "grafik") grafikWaehlen(app, v); else { S[k] = v; store.set(KEYS.settings, S); if (k === "spuren") { const m = app.mode; if (m && m.abd) m.abd.stufe(); } }
  sb.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === sb))); return true;
}
