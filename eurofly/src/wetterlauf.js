// ===== wetterlauf.js · Wetter und Wind ändern sich von selbst (seit v0.61) =====
// Alle 32 bis 55 min (echte Zeit, also 1- bis 2-mal je Stunde) beginnt ein Wechsel, der 4 bis 7 min dauert: Wolken etwas mehr oder weniger, dazu Windrichtung, Stärke, Böen und Turbulenz.
// Gespeichert in settings.efLauf = { an, von, zu, t0, t1, bis }: von → zu läuft zwischen t0 und t1, ab bis kommt der nächste Wechsel. War das Spiel länger zu, ist das neue Wetter beim Laden schon da.
// v0.77: In der Karriere ist das Wetter immer an, nicht einstellbar und steht im Spielstand (S.wx = { L, w, i }), getrennt vom freien Flug. Dort wechselt es alle 40 bis 50 min.
// Von Hand gestelltes Wetter oder Wind gilt sofort, der nächste Wechsel geht von dort aus. Gebietsweise anderer Wind: wind.js, region(). Im Multiplayer rechnet nur der Host, der Gast bekommt die Werte.
import { clamp, store, KEYS } from "ef/core.js";
import { MP } from "ef/multiplayer.js";
import { WETTER_DEF } from "ef/wetter.js"; import { WIND_DEF } from "ef/wind.js"; import * as K from "ef/karriere.js";

const WE = ["menge", "dichte", "dicke", "struktur"], WI = ["dir", "spd", "gust", "gustDir", "turb"], MIN = 6e4;
const zw = (a, b) => a + Math.random() * (b - a), weich = (x) => { const u = clamp(x, 0, 1); return u * u * (3 - 2 * u); };
/* a um lo bis hi verändern und in [x, y] bleiben */
const schritt = (a, lo, hi, x, y) => { const d = zw(lo, hi), s = a + d > y ? -1 : a - d < x ? 1 : Math.random() < 0.5 ? -1 : 1; return clamp(a + s * d, x, y); };

export class Wetterlauf {
  constructor(fl) {
    this.fl = fl; this.uT = 0; const S = fl.app.settings, KS = fl.opts.karriere ? K.karriere() : null, L = KS ? (KS.wx || {}).L : S.efLauf; this.fest = !!KS; if (KS) {
      const x = KS.wx || {}, m = Math.round(zw(15, 75)), W = fl.wetter.W, I = fl.wind.W; Object.assign(W, WETTER_DEF, { menge: m, dichte: zw(35, 70), dicke: zw(20, 60), struktur: zw(15, 70), samen: 1 + Math.floor(Math.random() * 90) }, x.w, { an: true, gm: null }); Object.assign(I, WIND_DEF, { dir: Math.floor(Math.random() * 360), spd: 6 + m * 0.12 + zw(0, 8) }, x.i, { on: true, reg: true }); if (fl.windUI) { fl.windUI.bauen(); fl.windUI.knopf(); } fl.wetter.anwenden();
    } this.L = Object.assign({ an: true }, L && typeof L === "object" ? L : {}); if (KS) this.L.an = true; this.tick(0);
  }
  get an() { return this.L.an; }
  pause() { return (this.fest ? zw(40, 50) : zw(32, 55)) * MIN; }
  stand() { const o = {}, w = this.fl.wetter.W, i = this.fl.wind.W; WE.forEach((k) => { o[k] = +w[k]; }); WI.forEach((k) => { o[k] = +i[k]; }); return o; }
  merken() { if (this.fest) { const S = K.karriere(); if (S) { S.wx = { L: Object.assign({}, this.L), w: Object.assign({}, this.fl.wetter.W), i: Object.assign({}, this.fl.wind.W) }; K.sichern(); } return; } const S = this.fl.app.settings; S.efLauf = Object.assign({}, this.L); store.set(KEYS.settings, S); }
  /* von Hand gestellt, eingeschaltet oder Lobby verlassen: hier weitermachen */
  hand() { const L = this.L, s = this.stand(), n = Date.now(); if (!L.an) return; Object.assign(L, { von: s, zu: s, t0: n, t1: n, bis: n + this.pause() }); this.fl.wind.W.reg = true; this.merken(); }
  schalten(an) { if (this.fest) return; this.L.an = !!an; const W = this.fl.wetter; if (an) { if (!W.W.an) { W.W.an = true; W.sichern(); W.anwenden(); } this.hand(); } else { this.fl.wind.W.reg = false; this.merken(); } this.fl.wind.speichern(); }
  ziel(a) {
    const m = schritt(a.menge, 18, 42, 3, 95), spd = 6 + m * 0.12 + zw(0, 9);
    return { menge: m, dichte: schritt(a.dichte, 5, 20, 25, 85), dicke: schritt(a.dicke, 5, 20, 8, 80), struktur: schritt(a.struktur, 5, 25, 5, 85), dir: a.dir + zw(20, 75) * (Math.random() < 0.5 ? -1 : 1), spd: spd, gust: spd * zw(0.3, 0.6), gustDir: zw(5, 14), turb: 5 + m * 0.12 + zw(0, 10) };
  }
  tick(dt) {
    const L = this.L, fl = this.fl; if (MP.gast) { this.gast = true; return; } if (this.gast) { this.gast = false; this.hand(); } if (!L.an) return; if ((this.uT -= dt) > 0) return; this.uT = MP.an ? 5 : 0.5;
    const n = Date.now(), W = fl.wetter, I = fl.wind.W; if (!W.W.an) { W.W.an = true; this.neu = true; } if (!L.zu || !L.von || !(L.bis > 0) || L.bis - n > 60 * MIN) this.hand(); I.reg = true;
    if (n >= L.bis) { const lang = n - L.bis > 10 * MIN; L.von = Object.assign({}, L.zu); L.zu = this.ziel(L.zu); L.t0 = n; L.t1 = lang ? n : n + zw(4, 7) * MIN; L.bis = n + this.pause(); if (lang) { W.W.gm = null; W.W.samen = 1 + Math.floor(Math.random() * 90); } this.neu = true; this.merken(); }   /* lange weg gewesen: das Wetter ist einfach anders */
    const f = L.t1 > L.t0 ? weich((n - L.t0) / (L.t1 - L.t0)) : 1; if (f === this.f && !this.neu) return; this.f = f; this.neu = false;
    const v = (k) => L.von[k] + (L.zu[k] - L.von[k]) * f; if (W.W.gm == null) W.W.gm = v("menge"); WE.forEach((k) => { W.W[k] = v(k); }); WI.forEach((k) => { I[k] = v(k); }); I.dir = ((I.dir % 360) + 360) % 360; W.anwenden(); if (fl.windUI && !fl.windUI.pan.hidden) fl.windUI.regler();
  }
}
