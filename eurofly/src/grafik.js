// ===== grafik.js · Grafikeinstellungen (seit Euro Flight Simulator v0.67 eine Datei für Hauptmenü und Pausenmenü) =====
// grafikHtml() baut die Knöpfe (data-set = Schlüssel in settings, data-v = Wert), grafikKlick() stellt um und wendet sofort an.
import { t, addTexts, L2, store, KEYS } from "ef/core.js";
import { VEG_Q } from "ef/vegetation.js";
import { STUFEN } from "ef/wolken.js";
import { spurenLoeschen } from "ef/abdruecke.js";

addTexts({
  sGraf: L2("Grafik", "Graphics"), sTerr: L2("Gelände", "Terrain"), sTerrH: L2("Niedrig: ohne Dreiecke am Boden · Mittel: mit Dreiecken · Hoch: mit Dreiecken, und genaues Gelände lädt schon 16 km voraus.", "Low: no triangles on the ground · Medium: with triangles · High: with triangles, and detailed terrain loads 16 km ahead."),
  sShadow: L2("Schatten", "Shadows"), sOff: L2("Aus", "Off"), sLow: L2("Niedrig", "Low"), sMid: L2("Mittel", "Medium"), sHigh: L2("Hoch", "High"), sScale: L2("Auflösung", "Resolution"), sObj: L2("Objekt-Detail", "Object detail"), sVeg: L2("Vegetationsdichte", "Vegetation density"), sVegH: L2("Hoch: so dicht wie in der Karte gebaut · Mittel: 60 % · Niedrig: 30 % der Pflanzen (Bäume, Büsche, Gras, Steine). Hoch zeigt Gras bis 1,6 km weit, Mittel bis 800 m.", "High: as dense as built in the map · Medium: 60 % · Low: 30 % of the plants (trees, bushes, grass, rocks). High shows grass up to 1.6 km away, medium up to 800 m."), sObjH: L2("Niedrig: Low Detail ab 400 m · Mittel: ab 1 km · Hoch: ab 2,5 km (Bäume und Steine)", "Low: low detail from 400 m · Medium: from 1 km · High: from 2.5 km (trees and rocks)"),
  sWolk: L2("Wolken", "Clouds"), sWolkH: L2("Niedrig: einfache Wolken wie bisher · Mittel und Hoch: volumetrische Wolken mit echtem Licht, Schatten und Regen. Braucht eine richtige Grafikkarte. Ruckelt es, nimm Mittel oder Niedrig.", "Low: simple clouds as before · Medium and High: volumetric clouds with real light, shadows and rain. Needs a proper graphics card. If it stutters, choose Medium or Low."),
  sSpur: L2("Bleibende Reifenabdrücke", "Lasting tyre marks"), sSpurH: L2("Reifenspuren und Spuren von Unfällen in der Karriere. Niedrig: 30 min Spielzeit · Mittel: 4 h Spielzeit · Hoch: für immer.", "Tyre marks and crash marks in the career. Low: 30 min of play · Medium: 4 h of play · High: forever."), sSpurW: L2("Reifenspuren und Abdrücke zurücksetzen", "Clear tyre marks and imprints"), sSpurJ: L2("Wirklich alle Spuren löschen?", "Really clear all marks?"), sSpurOk: L2("Alle Spuren sind weg.", "All marks are gone.")
});
/* Startwert für die Wolken nach dem Namen der Grafikkarte: eingebaute Grafik und Handys bekommen das alte System, starke Karten „Hoch“ */
export function wolkenStart(r) {
  let n = ""; try { const g = r.getContext(), x = g.getExtension("WEBGL_debug_renderer_info"); n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ""); } catch (e) {}
  if (/swiftshader|llvmpipe|basic render|software/i.test(n)) return "low"; if (/RTX\s?(20[78]0|30[6-9]0|40\d0|50\d0)|RX\s?(6[789]\d0|7[6-9]\d0|9\d{3})|M[1-9]\s(Pro|Max|Ultra)/i.test(n)) return "high"; if (/nvidia|geforce|radeon\s(rx|pro)|arc\sa|apple\sm/i.test(n)) return "mid"; return "low";
}
export function wolkenStufe(app) { const S = app.settings, E = app.engine; if (!S.wolken) S.wolken = wolkenStart(E.renderer); if (E.style) E.style.wkStufe = STUFEN[S.wolken] ? S.wolken : "low"; }
export function grafikHtml(s) {
  const seg = (k, opts) => '<div class="ef-seg">' + opts.map((o) => '<button data-set="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(s[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>", LMH = [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]], h = (k) => '<p class="ef-dim">' + t(k) + "</p>", l = (k) => "<label>" + t(k) + "</label>"; if (!s.leistung) s.leistung = "aus"; if (!s.spuren) s.spuren = "mid";
  return l("sShadow") + seg("shadows", [[false, "sOff"], ...LMH]) + l("sScale") + seg("scale", [[0.6, "60 %"], [0.8, "80 %"], [1, "100 %"]]) + l("sWolk") + seg("wolken", LMH) + h("sWolkH") + l("sObj") + seg("objDetail", LMH) + h("sObjH") + l("sVeg") + seg("vegDens", LMH) + h("sVegH") + l("sTerr") + seg("terr", LMH) + h("sTerrH") +
    l("sSpur") + seg("spuren", LMH) + h("sSpurH") + '<button class="ef-spweg" data-spweg>' + t("sSpurW") + "</button>" + l("sPerf") + seg("leistung", [["aus", "sOff"], ["klein", "sPKlein"], ["gross", "sPGross"]]) + h("sPerfH");
}
/* true = der Klick war für die Grafikeinstellungen */
export function grafikKlick(app, e) {
  const w = e.target.closest("[data-spweg]"); if (w) { if (!w.classList.contains("ef-ja")) { w.classList.add("ef-ja"); w.textContent = t("sSpurJ"); setTimeout(() => { if (w.isConnected) { w.classList.remove("ef-ja"); w.textContent = t("sSpurW"); } }, 3500); } else { w.classList.remove("ef-ja"); w.textContent = t("sSpurW"); spurenLoeschen(app); app.toast(t("sSpurOk"), 3000); } return true; }
  const sb = e.target.closest("[data-set]"); if (!sb) return false; const k = sb.getAttribute("data-set"), raw = sb.getAttribute("data-v"), v = raw === "false" ? false : isNaN(+raw) ? raw : +raw, S = app.settings, W = app.world; S[k] = v;
  if (k === "leistung") { if (v !== "aus") S.leistungM = v; app.lf.zeige(v); } else { store.set(KEYS.settings, S); if (k === "wolken") wolkenStufe(app); else if (k === "spuren") { const m = app.mode; if (m && m.abd) m.abd.stufe(); } else if (k === "shadows" || k === "scale") app.engine.quality({ shadows: S.shadows, scale: S.scale, shadowDist: S.shadowDist || "near" }); else if (W) { if (k === "objDetail") W.veg.setLod(v); if (k === "vegDens") W.veg.setQ(VEG_Q[v] || 1); if (k === "terr") W.veg.gelaende(v); } }
  sb.parentNode.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === sb))); return true;
}
