// ===== wind.js · Wind im Testflug (seit v0.28) =====
// Ein Windfeld, das der Flug jede Bildrunde abfragt: wind(p, agl, t) → Windgeschwindigkeit (m/s, Welt) an der Stelle p.
// Bestandteile (alle im Wind-Fenster oben rechts einstellbar, gespeichert in den Einstellungen):
//  · Grundwind: Richtung (woher, 0° = Norden = +Z, 90° = Osten = −X, seit v0.61.1), Stärke in Bodennähe, Zunahme mit der Höhe (bis 1500 m über Grund)
//  · Böen: zusätzliche Stärke in unregelmäßigen Stößen, dazu Richtungsschwankung (Seitenböen)
//  · Turbulenz: unruhige Luft in alle Richtungen (auch auf und ab), räumlich verteilt – man fliegt hindurch
//  · Windscherung: unterhalb einer Höhe über Grund ändert sich der Wind (Stärke, Richtung) und es gibt Fallwind
// Der Flug rechnet Auftrieb, Widerstand und Anstellwinkel mit der Geschwindigkeit gegenüber der Luft (Flugzeug minus Wind);
// dadurch wirken Turbulenz und Böen auch auf die Flügelbiegung.
import * as THREE from "three";
import { t, addTexts, L2, clamp, store, KEYS } from "ef/core.js";
import { verschiebbar, platzieren } from "ef/popup.js";
import { feld } from "ef/gebiet.js";

addTexts({
  wiBtn: L2("Wind", "Wind"), wiTitle: L2("Wind", "Wind"), wiOn: L2("Wind an", "Wind on"), wiDir: L2("Richtung (woher)", "Direction (from)"), wiSpd: L2("Stärke", "Speed"),
  wiProf: L2("Zunahme mit der Höhe", "Increase with altitude"), wiGust: L2("Böen (zusätzlich)", "Gusts (extra)"), wiGustDir: L2("Seitenböen (Richtungsschwankung)", "Crosswind gusts (direction swing)"),
  wiTurb: L2("Turbulenz", "Turbulence"), wiShear: L2("Windscherung", "Wind shear"), wiShDv: L2("Stärke-Änderung", "Speed change"), wiShH: L2("unterhalb von (über Grund)", "below (above ground)"),
  wiShTurn: L2("Richtungs-Änderung", "Direction change"), wiShDown: L2("Fallwind", "Downdraft"), wiCalm: L2("Windstill", "Calm"), wiNow: L2("Am Flugzeug", "At the aircraft"),
  wiHead: L2("Gegenwind", "Headwind"), wiTail: L2("Rückenwind", "Tailwind"), wiCross: L2("Seitenwind", "Crosswind"), wiFromL: L2("von links", "from the left"), wiFromR: L2("von rechts", "from the right"),
  wiPre: L2("Vorlagen", "Presets"), wiP0: L2("Ruhig", "Calm"), wiP1: L2("Leichte Brise", "Light breeze"), wiP2: L2("Böiger Seitenwind", "Gusty crosswind"), wiP3: L2("Sturm", "Storm"), wiP4: L2("Scherung im Anflug", "Approach shear")
});

export const WIND_DEF = { on: true, dir: 270, spd: 12, prof: 50, gust: 6, gustDir: 8, turb: 12, shear: 0, shearH: 150, shearTurn: 0, shearDown: 0 };
const VORLAGEN = [
  { n: "wiP0", w: { on: true, spd: 0, gust: 0, gustDir: 0, turb: 0, shear: 0, shearDown: 0, shearTurn: 0 } },
  { n: "wiP1", w: { on: true, spd: 14, prof: 60, gust: 6, gustDir: 10, turb: 12, shear: 0, shearDown: 0, shearTurn: 0 } },
  { n: "wiP2", w: { on: true, spd: 35, prof: 50, gust: 25, gustDir: 30, turb: 40, shear: 0, shearDown: 0, shearTurn: 0 } },
  { n: "wiP3", w: { on: true, spd: 70, prof: 40, gust: 45, gustDir: 35, turb: 80, shear: 0, shearDown: 0, shearTurn: 0 } },
  { n: "wiP4", w: { on: true, spd: 30, prof: 60, gust: 12, gustDir: 15, turb: 35, shear: -35, shearH: 200, shearTurn: 40, shearDown: 4 } }
];
const SLIDER = [   /* [Schlüssel, Text, min, max, Schritt, Einheit] */
  ["dir", "wiDir", 0, 359, 1, "°"], ["spd", "wiSpd", 0, 150, 1, "km/h"], ["prof", "wiProf", 0, 150, 5, "%"], ["gust", "wiGust", 0, 90, 1, "km/h"], ["gustDir", "wiGustDir", 0, 60, 1, "°"], ["turb", "wiTurb", 0, 100, 1, "%"],
  null, ["shear", "wiShDv", -90, 90, 1, "km/h"], ["shearH", "wiShH", 20, 800, 10, "m"], ["shearTurn", "wiShTurn", -180, 180, 5, "°"], ["shearDown", "wiShDown", 0, 15, 0.5, "m/s"]
];
const DEG = Math.PI / 180, sst = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/* glatte Pseudo-Zufallswerte −1…1 aus Summen von Sinus (schnell, ohne Tabellen) */
const n1 = (x, a) => 0.55 * Math.sin(x * 1.0 + a) + 0.3 * Math.sin(x * 2.17 + a * 1.7) + 0.15 * Math.sin(x * 4.31 + a * 2.9);
const n3 = (x, y, z, a) => (Math.sin(x * 0.9 + y * 0.31 + a) * Math.cos(z * 0.77 - y * 0.23 + a * 1.3) + 0.6 * Math.sin(x * 1.93 - z * 1.41 + a * 2.1) * Math.cos(y * 1.6 + z * 0.4 - a) + 0.4 * Math.sin(z * 3.1 + x * 0.7 + a * 3.3)) / 1.4;
export const compass = (deg, lang) => { const de = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"], en = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]; return (lang === "en" ? en : de)[Math.round(((deg % 360) + 360) % 360 / 45) % 8]; };

export class Wind {
  constructor(app) {
    this.app = app; const S = app.settings || {};
    this.W = Object.assign({}, WIND_DEF, S.efWind || {});
    this.t = 0; this.v = new THREE.Vector3(); this.turbV = new THREE.Vector3(); this.boe = 0;
  }
  /* v0.77: fest = Karriere. Dort bestimmt nur wetterlauf.js, gespeichert wird im Spielstand */
  speichern() { const S = this.app.settings; if (!S || this.fest) return; S.efWind = Object.assign({}, this.W); store.set(KEYS.settings, S); }
  setze(o) { if (this.fest) return; Object.assign(this.W, o); this.speichern(); if (this.lauf) this.lauf.hand(); }
  /* v0.61: gebietsweise anderer Wind (bis ±30° und ±35 %), Gebiete einige 10 km groß, sie wandern langsam mit der echten Zeit (für alle Mitspieler gleich). Nur mit W.reg (wetterlauf.js). Gibt { d: Grad, k: Faktor } */
  /* v0.64: dazu o.t = Turbulenz-Faktor des Gebiets (0,25 bis 3), auch als Wetterfilter auf der Karte zu sehen (minimap.js) */
  region(p) { const a = Date.now() / 24e5, o = this.rg || (this.rg = { d: 0, k: 1, t: 1 }); if (!this.W.reg) { o.d = 0; o.k = 1; o.t = 1; } else { o.d = 30 * clamp(n3(p.x / 8000, 0, p.z / 8000, a), -1, 1); const w = clamp(n3(p.z / 9500 + 11, 0, p.x / 9500, a * 0.8 + 3), -1, 1), u = clamp(0.35 * w + 0.85 * n3(p.x / 5200 + 5, 0, p.z / 5200 - 7, a * 1.3 + 1), -1, 1); o.k = 1 + 0.5 * w; o.t = u > 0 ? 1 + 2 * u * u + 0.4 * u : 1 + 0.75 * u; const g = feld(p.x, p.z); o.d += 32 * g; o.k *= g > 0 ? 1 + 0.75 * g : 1 + 0.5 * g; o.t *= g > 0 ? 1 + 1.1 * g : 1 + 0.65 * g; }   /* v0.67: unter dicken Wolken mehr Wind und Turbulenz, bei klarem Himmel weniger (gebiet.js) */ return o; }
  /* Wetter an der Stelle x, z in der Höhe agl für die Karte: v = Wind (km/h, ohne Böen), d = woher (Grad), t = Turbulenz (m/s) */
  karte(x, z, agl, o) { const W = this.W, R = this.region({ x: x, z: z }), h = Math.max(0, agl); o.d = W.dir + R.d; o.v = W.on ? W.spd * (0.55 + 0.45 * sst(0, 45, h)) * (1 + W.prof / 100 * sst(0, 1500, h)) * R.k : 0; o.t = W.on ? Math.min(7.5, W.turb / 100 * (1.4 + 0.045 * W.spd + 0.03 * W.gust) * (1 + 0.6 * (1 - sst(0, 400, h))) * R.t) : 0; return o; }
  tick(dt) { this.t += dt; }
  /* Wind an der Stelle p (Welt), agl = Höhe über Grund. out = Vector3 (m/s). Getrennt: Turbulenz-Anteil in this.turbV (für Optik/Biegung). */
  at(p, agl, out) {
    const W = this.W, o = out || new THREE.Vector3(); this.turbV.set(0, 0, 0);
    if (!W.on) { this.boe = 0; return o.set(0, 0, 0); }
    const tt = this.t, h = Math.max(0, agl), R = this.region(p);
    /* Grundwind mit Höhenprofil: am Boden (unter 10 m) etwas schwächer, bis 1500 m über Grund + prof % */
    let s = W.spd / 3.6 * (0.55 + 0.45 * sst(0, 45, h)) * (1 + W.prof / 100 * sst(0, 1500, h)) * R.k;
    /* Böen: unregelmäßige Stöße (nur positiv), mit Richtungsschwankung */
    const g = Math.max(0, n1(tt * 0.45, 1.3) * 1.25 + 0.15) * sst(0, 25, W.spd + W.gust * 0.5);   /* v0.37: bei schwachem Wind kaum Böen */ this.boe = Math.min(1, g);
    s += W.gust / 3.6 * Math.pow(this.boe, 1.4);
    let dir = (W.dir + R.d) * DEG + W.gustDir * DEG * sst(0, 30, W.spd) * n1(tt * 0.3, 4.1) * (0.5 + 0.7 * this.boe);
    /* Windscherung unterhalb shearH (weicher Übergang über ±15 % der Höhe, mindestens 25 m) */
    let down = 0;
    if (W.shear || W.shearTurn || W.shearDown) {
      const band = Math.max(25, W.shearH * 0.15), k = 1 - sst(W.shearH - band, W.shearH + band, h);
      s = Math.max(0, s + W.shear / 3.6 * k); dir += W.shearTurn * DEG * k; down = W.shearDown * k * sst(0, 30, h);
    }
    /* Wind weht IN Richtung dir + 180° */
    o.set(Math.sin(dir) * s, -down, -Math.cos(dir) * s);
    /* Turbulenz: räumliches Feld (Maßstab ~ 90 m und ~ 30 m), langsam veränderlich; Stärke wächst mit dem Wind, in Bodennähe mechanisch stärker */
    if (W.turb > 0) {
      const I = Math.min(7.5, W.turb / 100 * (1.4 + 0.045 * W.spd + 0.03 * W.gust) * (1 + 0.6 * (1 - sst(0, 400, h))) * R.t), sc = 1 / 90, sc2 = 1 / 28, x = p.x, y = p.y, z = p.z, a = tt * 0.35;
      const tx = n3(x * sc, y * sc, z * sc, a) + 0.45 * n3(x * sc2, y * sc2, z * sc2, a * 2.3 + 5);
      const ty = n3(z * sc + 7, x * sc, y * sc, a + 2) + 0.45 * n3(z * sc2 + 3, x * sc2, y * sc2, a * 2.1 + 9);
      const tz = n3(y * sc + 3, z * sc, x * sc, a + 4) + 0.45 * n3(y * sc2 + 1, z * sc2, x * sc2, a * 2.7 + 2);
      this.turbV.set(tx * I, ty * I * 0.75 * sst(0, 20, h), tz * I); o.add(this.turbV);
    }
    return o;
  }
}

/* Fenster: kleiner Luft-Knopf oben rechts, aufklappbar und verschiebbar */
export class WindUI {
  constructor(fl) {
    this.fl = fl; this.wind = fl.wind; const r = fl.root;
    this.btn = document.createElement("button"); this.btn.className = "ef-wibtn"; this.btn.title = t("wiTitle"); this.btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h8"/></svg><em></em>';
    this.pan = document.createElement("div"); this.pan.className = "ef-wipan"; this.pan.hidden = true;
    r.appendChild(this.btn); r.appendChild(this.pan); verschiebbar(this.pan, "h4", "wind", () => this.toggle(false));
    this.btn.addEventListener("click", (e) => { e.stopPropagation(); if (this.wind.fest) { fl.app.toast(t("zeKarr"), 5000); return; } this.toggle(); });
    this.pan.addEventListener("click", (e) => e.stopPropagation());
    this.anzT = 0; this.bauen(); this.knopf();
  }
  toggle(on) { const v = on != null ? on : this.pan.hidden; this.pan.hidden = !v; this.btn.classList.toggle("ef-auf", v); if (v) { platzieren(this.pan, "wind"); this.werte(); } }
  bauen() {
    const W = this.wind.W, P = this.pan;
    let h = "<h4>" + t("wiTitle") + '</h4><label class="ef-wion"><input type="checkbox" data-wi="on"' + (W.on ? " checked" : "") + "> " + t("wiOn") + "</label>";
    SLIDER.forEach((s) => { if (!s) { h += '<div class="ef-wish">' + t("wiShear") + "</div>"; return; } h += '<label class="ef-row"><span>' + t(s[1]) + ' <em data-wiv="' + s[0] + '"></em></span><input type="range" data-wi="' + s[0] + '" min="' + s[2] + '" max="' + s[3] + '" step="' + s[4] + '" value="' + W[s[0]] + '"></label>'; });
    h += '<div class="ef-wipre"><span>' + t("wiPre") + "</span>" + VORLAGEN.map((v, i) => '<button data-wip="' + i + '">' + t(v.n) + "</button>").join("") + '</div><div class="ef-winow"></div>';
    P.innerHTML = h;
    P.oninput = (e) => { const k = e.target.getAttribute("data-wi"); if (!k) return; this.wind.setze({ [k]: k === "on" ? e.target.checked : +e.target.value }); this.werte(); this.knopf(); };
    P.querySelectorAll("[data-wip]").forEach((b) => b.addEventListener("click", () => { const v = VORLAGEN[+b.getAttribute("data-wip")]; this.wind.setze(v.w); this.bauen(); this.werte(); this.knopf(); }));
    P.querySelectorAll('input[type="range"]').forEach((i) => i.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); i.value = +i.value + (e.deltaY < 0 ? 1 : -1) * +i.step * (i.getAttribute("data-wi") === "dir" ? 5 : 1); i.dispatchEvent(new Event("input", { bubbles: true })); }, { passive: false }));
    this.werte();
  }
  werte() {
    const W = this.wind.W, P = this.pan, lang = this.fl.app.lang, nf = (v) => String(+(+v).toFixed(v > 5 ? 0 : 1)).replace(".", lang === "en" ? "." : ",");
    SLIDER.forEach((s) => { if (!s) return; const em = P.querySelector('[data-wiv="' + s[0] + '"]'); if (em) em.textContent = nf(W[s[0]]) + " " + s[5] + (s[0] === "dir" ? " (" + compass(W.dir, lang) + ")" : ""); });
    P.classList.toggle("ef-wioff", !W.on);
  }
  /* kleiner Text am Knopf: Richtung/Stärke */
  knopf() { const W = this.wind.W, em = this.btn.querySelector("em"), R = this.wind.region(this.fl.p || { x: 0, z: 0 }), s = Math.round(W.spd * R.k), x = W.on && s > 0 ? Math.round(W.dir + R.d + 360) % 360 + "°/" + s : W.on ? t("wiCalm") : "–"; if (x !== this.kTxt) { this.kTxt = x; em.textContent = x; } }   /* seit v0.61 der Wind im Gebiet des Flugzeugs */
  /* Regler nachziehen, ohne das Fenster neu zu bauen */
  regler() { const W = this.wind.W; this.pan.querySelectorAll('input[type="range"]').forEach((i) => { i.value = W[i.getAttribute("data-wi")]; }); this.werte(); }
  /* jede Bildrunde: Anzeige „am Flugzeug“ (Gegen-/Rückenwind, Seitenwind) */
  update(dt, wv, fwd) {
    if ((this.kT = (this.kT || 0) - dt) <= 0) { this.kT = 1; this.knopf(); } if (this.pan.hidden) return; this.anzT -= dt; if (this.anzT > 0) return; this.anzT = 0.25;
    const lang = this.fl.app.lang, sp = Math.hypot(wv.x, wv.z) * 3.6, from = ((Math.atan2(wv.x, -wv.z) / DEG) % 360 + 360) % 360;
    const head = -(wv.x * fwd.x + wv.z * fwd.z) * 3.6, cross = (-wv.x * fwd.z + wv.z * fwd.x) * 3.6;   /* rechts vom Flugzeug = (−fz, fx) in three.js (y oben); cross > 0: Wind weht nach rechts → kommt von links */
    const r = Math.round;
    this.pan.querySelector(".ef-winow").innerHTML = "<b>" + t("wiNow") + "</b> " + r(from) + "° " + compass(from, lang) + " · " + r(sp) + " km/h" + (wv.y < -0.3 ? " · ↓ " + (-wv.y).toFixed(1) + " m/s" : "") + "<br>" + t(head >= 0 ? "wiHead" : "wiTail") + " " + r(Math.abs(head)) + " km/h · " + t("wiCross") + " " + r(Math.abs(cross)) + " km/h " + (Math.abs(cross) >= 1 ? t(cross > 0 ? "wiFromL" : "wiFromR") : "");
  }
  dispose() { this.btn.remove(); this.pan.remove(); }
}
