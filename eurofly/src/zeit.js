// ===== zeit.js · Tageszeit im freien Flug (seit Euro Flight Simulator v0.40.1) =====
// Knopf oben rechts neben dem Wetter: Regler von 0 bis 24 Uhr (5-Minuten-Schritte) und Schnellwahl. Sonne geht um 6 auf und um 18 unter (engine.js: setEnv).
// Die Uhrzeit gilt nur im Flug und ändert die Karte nicht: Sie geht direkt an die Engine, beim Verlassen setzt flight.js die Umgebung der Karte wieder ein.
// v0.77: Ein Tag dauert 48 Minuten (2 min = 1 Spielstunde). In der Karriere läuft die Uhr nach der echten Zeit (bei Mitspielern dieselbe) und ist nicht verstellbar.
//   Im freien Flug läuft sie ab der eingestellten Uhrzeit mit; settings.efZeitFest = true hält sie an.
// Gespeichert in settings.efZeit (Stunden) oder null = Uhrzeit der Karte.
import { t, addTexts, L2, clamp, store, KEYS } from "ef/core.js";
import { verschiebbar, platzieren } from "ef/popup.js";

addTexts({
  zeTitle: L2("Tageszeit", "Time of day"), zeUhr: L2("Uhrzeit", "Time"), zeMap: L2("Uhrzeit der Karte", "Time set in the map"), zeLauf: L2("Tag und Nacht laufen von selbst (ein Tag = 48 min)", "Day and night pass on their own (one day = 48 min)"), zeKarr: L2("In der Karriere laufen Uhrzeit, Wetter und Wind von selbst. Ein Tag dauert 48 Minuten.", "In the career, time, weather and wind run on their own. A day lasts 48 minutes."),
  zeC0: L2("Sonnenaufgang", "Sunrise"), zeC1: L2("Vormittag", "Morning"), zeC2: L2("Mittag", "Noon"), zeC3: L2("Nachmittag", "Afternoon"), zeC4: L2("Sonnenuntergang", "Sunset"), zeC5: L2("Nacht", "Night")
});
const WAHL = [6.25, 9, 12, 15.5, 17.5, 23];
const uhr = (h) => { const m = Math.round(h * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const NAME = (h) => (h < 5.6 || h >= 18.4 ? "zeC5" : h < 7.25 ? "zeC0" : h < 11 ? "zeC1" : h < 14 ? "zeC2" : h < 16.75 ? "zeC3" : "zeC4");
const SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>';

/* Spielstunden je echter Sekunde */
export const TEMPO = 1 / 120;
export const weltUhr = () => (Date.now() / 1000 * TEMPO) % 24;

export class ZeitUI {
  constructor(fl) {
    this.fl = fl; const r = fl.root, z = fl.app.settings.efZeit; this.fest = !!fl.opts.karriere; this.lauf = !fl.app.settings.efZeitFest; this.h = typeof z === "number" && isFinite(z) ? clamp(z, 0, 24) : null;
    this.btn = document.createElement("button"); this.btn.className = "ef-wibtn ef-zebtn"; this.btn.title = t("zeTitle"); this.btn.innerHTML = SVG + "<em></em>";
    this.pan = document.createElement("div"); this.pan.className = "ef-wipan ef-zepan"; this.pan.hidden = true; r.appendChild(this.btn); r.appendChild(this.pan);
    this.pan.innerHTML = "<h4>" + t("zeTitle") + '</h4><label class="ef-row"><span>' + t("zeUhr") + ' <em></em></span><input type="range" data-ze min="0" max="24" step="0.0833333333"></label><div class="ef-wechips">' +
      WAHL.map((h, i) => '<button data-zew="' + h + '">' + t("zeC" + i) + "</button>").join("") + '</div><label class="ef-wion"><input type="checkbox" data-zem> ' + t("zeMap") + '</label><label class="ef-wion"><input type="checkbox" data-zel> ' + t("zeLauf") + "</label>";
    verschiebbar(this.pan, "h4", "zeit", () => this.toggle(false)); this.sl = this.pan.querySelector("[data-ze]"); this.ck = this.pan.querySelector("[data-zem]"); this.cl = this.pan.querySelector("[data-zel]"); this.offen = null; if (!this.fest && this.lauf) this.offen = this.h == null ? this.karte() : this.h;   /* offen = laufende Uhrzeit */
    this.btn.addEventListener("click", (e) => { e.stopPropagation(); if (this.fest) { fl.app.toast(t("zeKarr"), 5000); return; } this.toggle(); });
    this.pan.addEventListener("click", (e) => { e.stopPropagation(); const b = e.target.closest("[data-zew]"); if (b) this.setze(+b.getAttribute("data-zew")); });
    this.pan.addEventListener("input", (e) => { if (e.target === this.cl) { const S = fl.app.settings; this.lauf = this.cl.checked; S.efZeitFest = !this.lauf; if (this.lauf) this.offen = this.zeit0(); else this.h = this.offen; this.setze(this.lauf ? this.offen : this.h); } else if (e.target === this.sl) this.setze(+this.sl.value); else if (e.target === this.ck) this.setze(this.ck.checked ? null : this.karte()); });
    this.sl.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); this.setze(clamp(this.zeit() + (e.deltaY < 0 ? 0.25 : -0.25), 0, 24)); }, { passive: false });
    this.anwenden();
  }
  karte() { const z = +this.fl.world.env.time; return isFinite(z) ? z : 12; }
  zeit0() { return this.h == null ? this.karte() : this.h; }
  /* this.setze ist beim Gast im Multiplayer ersetzt (multiplayer.js): dann gilt die Uhr des Hosts */
  zeit() { return this.setze !== ZeitUI.prototype.setze ? this.zeit0() : this.fest ? weltUhr() : this.lauf && this.offen != null ? this.offen : this.zeit0(); }
  toggle(on) { const v = on != null ? on : this.pan.hidden; this.pan.hidden = !v; this.btn.classList.toggle("ef-auf", v); if (v) platzieren(this.pan, "zeit"); }
  setze(h) { if (this.fest) return; this.h = h; if (this.lauf) this.offen = h == null ? this.karte() : h; const S = this.fl.app.settings; S.efZeit = h; clearTimeout(this.sT); this.sT = setTimeout(() => store.set(KEYS.settings, S), 250); this.anwenden(); }
  anwenden() {
    const h = this.zeit(); this.stellen(); this.sl.value = h; this.ck.checked = this.h == null; this.cl.checked = this.lauf; const tx = uhr(h);
    this.pan.querySelector("em").textContent = tx + " · " + t(NAME(h)); this.btn.querySelector("em").textContent = tx;
    this.pan.querySelectorAll("[data-zew]").forEach((b) => b.setAttribute("aria-pressed", String(NAME(h) === "zeC" + WAHL.indexOf(+b.getAttribute("data-zew")))));
  }
  /* Uhrzeit an die Engine geben; den Nahbereich der Kamera (Flug: 0,8 m) lässt setEnv nicht in Ruhe, deshalb danach zurücksetzen */
  stellen() { const e = this.fl.eng, c = e.camera, n = c.near; e.setEnv({ time: this.zeit() }); c.near = n; c.updateProjectionMatrix(); }
  /* jedes Bild: links neben dem Wetter-Knopf bleiben; falls etwas die Umgebung neu gesetzt hat, die Uhrzeit wieder einsetzen */
  lage(dt) {
    if (this.offen != null && dt > 0) this.offen = (this.offen + dt * TEMPO) % 24;
    /* läuft die Uhr, reichen 5 Schritte je Sekunde; der Text folgt zweimal je Sekunde */
    const ab = Math.abs(this.fl.eng.env.time - this.zeit()); if (ab > (this.fest || this.offen != null ? 0.0016 : 1e-6)) this.stellen(); if ((this.tT = (this.tT || 0) - (dt || 0)) <= 0 && (this.fest || this.offen != null)) { this.tT = 0.5; const h = this.zeit(), x = uhr(h); if (x !== this.txA) { this.txA = x; this.btn.querySelector("em").textContent = x; if (!this.pan.hidden) { if (document.activeElement !== this.sl || !this.sl.matches(":active")) this.sl.value = h; this.pan.querySelector("em").textContent = x + " · " + t(NAME(h)); } } }
    const W = this.fl.windUI && this.fl.windUI.btn.offsetWidth, w = this.fl.wetter && this.fl.wetter.btn.offsetWidth; if (W && w && W + w !== this.wb) { this.wb = W + w; this.btn.style.right = 14 + W + 8 + w + 8 + "px"; }
  }
  dispose() { if (this.sT) { clearTimeout(this.sT); store.set(KEYS.settings, this.fl.app.settings); } this.btn.remove(); this.pan.remove(); }
}
