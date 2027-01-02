// ===== wetter.js · Wetter im Testflug (seit Euro Flight Simulator v0.37) =====
// Knopf oben rechts neben dem Wind: Wolken mit drei einfachen Reglern (Menge = wie bedeckt, Dichte, Dicke) und „Zufallswetter“ von klar bis stark bewölkt.
// Die Werte überschreiben beim Zeichnen die Wolkenschichten des Looks (style.js: engine.style.wetter), der Look selbst bleibt unverändert.
// „Vom Look“ = wie bisher. Gespeichert in settings.efWetter = { an, menge, dichte, dicke, struktur, samen }. Struktur seit v0.39.4: sanfte Watte bis zerrissene, dunkle Wolken (stylepost.js: clD).
import { t, addTexts, L2, clamp, store, KEYS, edKnoepfe } from "ef/core.js";
import { verschiebbar, platzieren } from "ef/popup.js";
import * as GB from "ef/gebiet.js";

addTexts({
  weTitle: L2("Wetter", "Weather"), weEd: L2("☁ Wolken-Editor öffnen", "☁ Open cloud editor"), weLook: L2("Wolken vom Look übernehmen", "Use the clouds of the look"), weMenge: L2("Menge (wie bedeckt)", "Amount (cloud cover)"), weDichte: L2("Dichte", "Density"), weDicke: L2("Dicke", "Thickness"), weStruktur: L2("Struktur (sanft bis düster)", "Structure (soft to gloomy)"), weS0: L2("sanft", "soft"), weS1: L2("normal", "normal"), weS2: L2("rau", "rugged"), weS3: L2("düster", "gloomy"), weRnd: L2("🎲 Zufallswetter", "🎲 Random weather"),
  weN0: L2("Klar", "Clear"), weN1: L2("Heiter", "Mostly sunny"), weN2: L2("Wolkig", "Partly cloudy"), weN3: L2("Stark bewölkt", "Mostly cloudy"), weN4: L2("Bedeckt", "Overcast"), weNL: L2("Look", "Look"), weLauf: L2("Wetter und Wind ändern sich von selbst (1- bis 2-mal je Stunde)", "Weather and wind change on their own (once or twice an hour)")
});
export const WETTER_DEF = { an: false, menge: 45, dichte: 55, dicke: 40, struktur: 45, samen: 11 };
/* v0.39.4: neue Struktur je Wetterwechsel – ein Drittel sanft, ein Drittel normal, ein Drittel rau bis düster */
const neueStruktur = () => { const r = Math.random(), a = r < 0.34 ? [0, 25] : r < 0.68 ? [32, 60] : [68, 100]; return Math.round(a[0] + Math.random() * (a[1] - a[0])); };
const SNAME = (s) => (s < 28 ? "weS0" : s < 64 ? "weS1" : s < 84 ? "weS2" : "weS3");
const NAMEN = (m) => (m < 6 ? "weN0" : m < 32 ? "weN1" : m < 58 ? "weN2" : m < 84 ? "weN3" : "weN4");
const SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3.2"/><path d="M8 1.8v1.4M1.8 8h1.4M3.6 3.6l1 1M12.4 3.6l-1 1"/><path d="M9.5 19.5h8a3.7 3.7 0 0 0 .4-7.4 5.2 5.2 0 0 0-9.9 1.3 3.1 3.1 0 0 0 1.5 6.1z"/></svg>';

/* Regler → Werte der Wolkenschichten */
/* reg (v0.67): Wetter nach Gebiet. lok = Bewölkung (%) dort, wo man gerade ist: danach richtet sich die Helligkeit */
export function wolkenWerte(W0, reg, lok) {
  const W = reg ? Object.assign({}, W0, { menge: Math.max(W0.menge, 10), dicke: Math.min(100, W0.dicke * 1.15 + 12) }) : W0, ml = lok == null ? W.menge / 100 : lok / 100, vl = clamp((ml - 0.55) / 0.45, 0, 1);
  const m = W.menge / 100, d = W.dichte / 100, u = (W.struktur == null ? 45 : W.struktur) / 100, dg = clamp((u - 0.55) / 0.45, 0, 1), k = clamp(W.dicke / 100 + 0.18 * dg, 0, 1); if (m < 0.03) return { c1On: false, c2On: false, roh: W0 };
  const voll = clamp((m - 0.55) / 0.45, 0, 1), mix = (a, b, f) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * f).toString(16).padStart(2, "0")).join(""); }, dunkel = clamp(d * 0.55 + k * 0.45, 0, 1) * (0.35 + 0.65 * voll) * (1 - dg) + dg * (0.55 + 0.45 * voll);
  /* v0.61: Werte ungerundet und kleine Mengen weich eingeblendet, damit ein Wetterwechsel nicht springt. gm = Menge, nach der sich die Größe der Wolken richtet: bleibt im Flug fest, sonst wandert das Muster */
  const ein1 = clamp((m - 0.03) / 0.05, 0, 1), ein2 = clamp((m - 0.12) / 0.08, 0, 1), gm = (W.gm == null ? W.menge : W.gm) / 100;
  return {
    roh: Object.assign({}, W0, { vl: vl, dg: dg }),   /* v0.70: Regler im Original für die volumetrischen Wolken; das Gebiet rechnet dort der Shader */
    c1Struct: 100 * u, c2Struct: 55 * u, c1On: true, c1H: 2300 - 900 * k - 350 * voll, c1T: 140 + 2100 * k * k + 380 * k, c1Dens: (18 + 82 * d) * ein1, c1Cov: 5 + 93 * m, c1Soft: Math.round(62 - 26 * d), c1Bulge: Math.round(35 + 60 * k), c1Size: Math.round(3300 + 3600 * gm), c1Seed: W.samen, c1Col: mix(mix("#ffffff", "#c4ccd8", dunkel), "#aab2bf", dg * 0.6), c1ColB: mix(mix("#a3afc2", "#5b6577", dunkel), "#3b4350", dg * 0.75), c1Amb: Math.round(55 - 20 * dunkel), c1Shd: Math.round(35 + 45 * d),
    c2On: m > 0.12, c2Cov: 12 + 60 * m, c2Dens: (16 + 34 * d) * ein2, c2Seed: W.samen + 7, sunK: (1 - 0.42 * vl * (0.4 + 0.6 * d)) * (1 - 0.18 * dg * ml), ambK: 1 - 0.1 * vl
  };
}
export class WetterUI {
  constructor(fl) {
    this.fl = fl; const r = fl.root, S = fl.app.settings; this.W = Object.assign({}, WETTER_DEF, S.efWetter || {}); this.style = fl.eng.style; this.fest = fl.wind.fest = !!fl.opts.karriere;   /* v0.77: in der Karriere nicht einstellbar */
    this.btn = document.createElement("button"); this.btn.className = "ef-wibtn ef-webtn"; this.btn.title = t("weTitle"); this.btn.innerHTML = SVG + "<em></em>";
    this.pan = document.createElement("div"); this.pan.className = "ef-wipan ef-wepan"; this.pan.hidden = true; r.appendChild(this.btn); r.appendChild(this.pan); verschiebbar(this.pan, "h4", "wetter", () => this.toggle(false));
    this.btn.addEventListener("click", (e) => { e.stopPropagation(); if (this.fest) { fl.app.toast(t("zeKarr"), 5000); return; } this.toggle(); }); this.pan.addEventListener("click", (e) => { e.stopPropagation(); const b = e.target.closest("[data-we]"); if (!b) return; const a = b.getAttribute("data-we"); if (a === "ed") { this.toggle(false); fl.wolkenEd(); return; } if (a === "rnd") this.zufall(); else if (/^\d+$/.test(a)) this.waehle(+a); });
    this.pan.innerHTML = "<h4>" + t("weTitle") + '</h4><button data-we="rnd" class="ef-pri ef-wernd">' + t("weRnd") + '</button><div class="ef-wechips">' + [0, 1, 2, 3, 4].map((i) => '<button data-we="' + i + '">' + t("weN" + i) + "</button>").join("") + "</div>" +
      [["menge", "weMenge"], ["dichte", "weDichte"], ["dicke", "weDicke"], ["struktur", "weStruktur"]].map((s) => '<label class="ef-row"><span>' + t(s[1]) + ' <em data-wev="' + s[0] + '"></em></span><input type="range" data-wes="' + s[0] + '" min="0" max="100" step="1"></label>').join("") + '<label class="ef-wion"><input type="checkbox" data-wel> ' + t("weLook") + '</label><label class="ef-wion"><input type="checkbox" data-wea> ' + t("weLauf") + '</label>' + (edKnoepfe() ? '<button data-we="ed" class="ef-wernd" style="margin-top:8px">' + t("weEd") + "</button>" : "");
    this.pan.addEventListener("input", (e) => { const k = e.target.getAttribute("data-wes"); if (e.target.hasAttribute("data-wea")) { if (this.setze !== WetterUI.prototype.setze) this.setze({}); else fl.lauf.schalten(e.target.checked); this.anwenden(); return; } if (k) this.setze({ an: true, [k]: +e.target.value }); else if (e.target.hasAttribute("data-wel")) this.setze({ an: !e.target.checked }); });
    this.anwenden();
  }
  /* v0.74: auch vom Handy aus (handy.js). stufe = 0 klar … 4 bedeckt, −1 = Wolken vom Look */
  waehle(i) { this.setze({ an: true, menge: [0, 22, 46, 72, 96][i], struktur: neueStruktur(), samen: 1 + Math.floor(Math.random() * 90) }); }
  stufe() { return this.W.an ? +NAMEN(this.reg ? this.lok : this.W.menge).slice(3) : -1; }
  toggle(on) { const v = on != null ? on : this.pan.hidden; this.pan.hidden = !v; this.btn.classList.toggle("ef-auf", v); if (v) { platzieren(this.pan, "wetter"); this.anwenden(); } }
  sichern() { if (this.fest) return; const S = this.fl.app.settings; S.efWetter = Object.assign({}, this.W); store.set(KEYS.settings, S); }
  setze(o) { if (this.fest) return; Object.assign(this.W, o); this.W.gm = null; this.sichern(); const L = this.fl.lauf; if (L && L.an) { if (o.an === false) L.schalten(false); else L.hand(); } this.anwenden(); }   /* „Vom Look“ schaltet den Wechsel ab (v0.61) */
  /* von klar bis bedeckt gleich oft; Dichte und Dicke hängen etwas von der Menge ab */
  zufall() { let k = this.letzt; while (k === this.letzt) k = Math.floor(Math.random() * 5); this.letzt = k; const R = Math.random, m = [0, 8 + R() * 22, 34 + R() * 22, 60 + R() * 22, 86 + R() * 14][k]; this.setze({ an: true, menge: Math.round(m), dichte: Math.round(clamp(25 + R() * 55 + k * 5, 0, 100)), dicke: Math.round(clamp(8 + R() * 60 + k * 6, 0, 100)), struktur: neueStruktur(), samen: 1 + Math.floor(R() * 90) }); }
  anwenden() {
    const W = this.W, P = this.pan; if (this.style) this.style.wetter = W.an ? wolkenWerte(W, this.reg, this.reg ? this.lok : null) : null; this.btn.querySelector("em").textContent = t(W.an ? NAMEN(this.reg ? this.lok : W.menge) : "weTitle"); if (P.hidden) return;
    ["menge", "dichte", "dicke", "struktur"].forEach((k) => { P.querySelector('[data-wes="' + k + '"]').value = W[k]; P.querySelector('[data-wev="' + k + '"]').textContent = Math.round(W[k]) + " %" + (k === "menge" ? " · " + t(NAMEN(W.menge)) : k === "struktur" ? " · " + t(SNAME(W.struktur)) : ""); });
    P.querySelector("[data-wel]").checked = !W.an; P.querySelector("[data-wea]").checked = !!(this.fl.lauf && this.fl.lauf.an); P.classList.toggle("ef-wioff", !W.an); P.querySelectorAll(".ef-wechips button").forEach((b, i) => b.setAttribute("aria-pressed", String(W.an && NAMEN(W.menge) === "weN" + i)));
  }
  /* links neben dem Wind-Knopf bleiben (dessen Breite wechselt mit dem Text) */
  lage() { this.gebiet(); const w = this.fl.windUI && this.fl.windUI.btn.offsetWidth; if (w && w !== this.wb) { this.wb = w; this.btn.style.right = 14 + w + 8 + "px"; } }
  /* v0.67: Wetter dort, wo das Flugzeug (oder die Figur) gerade ist */
  gebiet() {
    const fl = this.fl, W = this.W, reg = !!(W.an && fl.wind.W.reg && !(this.style && this.style.wetterAus)), k = reg ? GB.staerke(W.menge) : 0; GB.setzen(k); const p = fl.eng.camera.position, l = reg ? GB.menge(W.menge / 100, GB.feld(p.x, p.z), k) * 100 : W.menge;
    if (reg !== this.reg || this.lok == null || Math.abs(l - this.lok) > 0.7) { this.reg = reg; this.lok = l; this.anwenden(); }
  }
  dispose() { GB.setzen(0); if (this.style) this.style.wetter = null; this.btn.remove(); this.pan.remove(); }
}
