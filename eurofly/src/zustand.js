// ===== zustand.js · Zustand und Verschleiß des Flugzeugs (seit v0.18) =====
// Jedes Teil hat einen Wert von 0 bis 100 %: 100 = Top-Zustand, 0 = fatal.
//  · Federung (Fahrwerksdämpfer): jede Landung kostet nach der Sinkrate beim Aufsetzen 1 % (butterweich) bis 50 % (brutal), normal ≈ 5 %.
//    Bei 0 % bricht das Fahrwerk zusammen (Absturz). Je schlechter die Federung, desto schwächer dämpft sie (springt mehr, schlägt eher durch).
//  · Reifen (Gummi): jede Landung kostet Profil, je schneller man aufsetzt, desto mehr. Gedacht: alle 3 bis 8 Landungen neue Reifen.
//    Abgefahrene Reifen haften schlechter (Bremsen und Seitenführung), bei 0 % sind sie geplatzt.
//  · Bremsen (Scheiben, Leertaste): konstant 1,85 % pro Sekunde, solange sie bremsen. Bei 0 % bremsen sie nicht mehr. Umkehrschub schont sie.
//  · Triebwerke: jedes einzeln (1L, 1R, bei vier Triebwerken auch 2L, 2R). Normaler Verschleiß 0,0001 %/s im Leerlauf bis 0,0003 %/s bei 95 % N1 (v0.27: 1/5 von vorher, v0.29.4: nochmal 1/20).
//    Über 95 % N1 läuft ein Timer: nach 30 s Volllast kommt die orange Warnung, nach 40 s überhitzt es und verliert 0,2 % pro Sekunde (v0.49.9). Unter 95 % kühlt der Timer wieder ab.
//    Bei 0 % fällt das Triebwerk aus; ab 30 % lässt die Leistung langsam nach.
//  · Tank (v0.67): ein Zyklus = so viel verbrannt, wie in den Tank passt, kostet 0,75 %. Unter 50 % leckt er, je schlechter desto mehr.
//  · Kraftstoffpumpen (v0.67): je Triebwerk eine, 0,0003 % je durchgeflossenem Liter. Unter 50 % bekommt das Triebwerk weniger Kerosin und hat weniger Schub.
//  In der Karriere sind nur Federung, Reifen und Bremsen immer zu sehen, der Rest erst nach einem Check (karriere.js).
//  · Fahrwerksbeine, Klappen, Luftbremsen (v0.39.4): z.tl = { Schlüssel: { v: Prozent, f: feste Stellung oder null } }, Regeln in ueberlast.js.
// Werte pro Flugzeug (Name) im Browser gespeichert; Wartung (kostenlos, später mit Economy) setzt alles auf 100 %.
import { t, addTexts, L2, clamp, lerp, store, KEYS } from "ef/core.js";

addTexts({
  zsTitle: L2("Zustand", "Condition"), zsBtn: L2("🔧 Zustand", "🔧 Condition"), zsVer: L2("Verschleiß", "Wear"), zsVerX: L2("Normal: nutzt sich mit jedem Flug etwas ab. Die Wartung erneuert es.", "Normal: wears down a little with every flight. Service renews it."), zsSch: L2("Schäden", "Damage"), zsSchX: L2("Vermeidbar: entstehen nur durch zu hohes Tempo, harte Landungen oder Berührungen.", "Avoidable: only caused by excessive speed, hard landings or collisions."), zsStr: L2("Rumpf, Flügel und Leitwerk", "Fuselage, wings and tail"), zsHeil: L2("✓ Alles unbeschädigt", "✓ Nothing damaged"), zsAlle: L2("Alle {n} Teile zeigen", "Show all {n} parts"), zsWen: L2("Nur Beschädigtes zeigen", "Show damaged only"), zsModell: L2("Einstellungen zum Schadensmodell", "Damage model settings"), zsSpring: L2("Federung", "Suspension"), zsTire: L2("Reifen", "Tyres"), zsBrake: L2("Bremsen", "Brakes"), zsEng: L2("Triebwerk", "Engine"),
  zsService: L2("Wartung · alles auf 100 %", "Service · everything to 100 %"), zsServiceHint: L2("Die Wartung geht nur im Stand am Boden und behebt beides.", "Service only works when stopped on the ground and fixes both."),
  zsTank: L2("Tank", "Fuel tank"), zsPump: L2("Kraftstoffpumpe", "Fuel pump"), zsVerd: L2("Triebwerke, Tank, Pumpen, Fahrwerk und Klappen zeigt erst ein Check.", "Engines, tank, pumps, gear and flaps are only revealed by a check."), zwPump: L2("KRAFTSTOFFDRUCK {n} NIEDRIG", "FUEL PRESSURE {n} LOW"),
  zsHot: L2("ÜBERHITZT", "OVERHEATED"), zsHeat: L2("Volllast {s} s", "Full power {s} s"), zsOut: L2("AUSGEFALLEN", "FAILED"), zsLast: L2("Letzte Landung", "Last landing"),
  zsNone: L2("noch keine Landung", "no landing yet"), zsLegend: L2("100 % = Top · 0 % = fatal", "100 % = top · 0 % = fatal"),
  zwTire: L2("REIFEN {v} %", "TYRES {v} %"), zwSpring: L2("FEDERUNG {v} %", "SUSPENSION {v} %"), zwBrake: L2("BREMSEN {v} %", "BRAKES {v} %"), zwEngWarm: L2("SCHUB REDUZIEREN – ÜBERHITZT IN {s} s", "REDUCE THRUST – OVERHEATS IN {s} s"), zwEngHot: L2("TRIEBWERK {n} ÜBERHITZT – SCHUB REDUZIEREN", "ENGINE {n} OVERHEATING – REDUCE THRUST"),
  zwEngLow: L2("TRIEBWERK {n} {v} %", "ENGINE {n} {v} %"), zwEngOut: L2("TRIEBWERK {n} AUS", "ENGINE {n} OUT"), fCrashGear: L2("Fahrwerk zusammengebrochen (Federung 0 %)", "Landing gear collapsed (suspension 0 %)"),
  fLandRep: L2("Aufgesetzt mit {v} m/s · Federung −{f} % · Reifen −{r} %", "Touchdown at {v} m/s · suspension −{f} % · tyres −{r} %")
});

export const TANK_ZYK = 0.75, PUMPE_L = 0.0003, SCHLECHT = 50;   /* % je Tankzyklus, % je Liter, ab hier Folgen */
export const BREMS_RATE = 1.85;           /* % pro Sekunde, solange gebremst wird */
export const TW_LEER = 0.000025, TW_95 = 0.000075;   /* v0.67: nur noch ein Viertel */   /* % pro Sekunde: Leerlauf, 95 % N1 (v0.27: 1/5 der früheren 0,01 und 0,03; v0.29.4: nochmal 1/20 davon) */
export const TW_HEISS = 0.05, HEISS_T = 40, HEISS_W = 30, HEISS_P = 0.95;   /* v0.49.9: orange Warnung ab 30 s, Schaden ab 40 s (vorher ab 30 s). Rate beim Überhitzen: 0,05 % pro Sekunde (v0.67, vorher 0,2 %) */
/* Federung: Sinkrate beim Aufsetzen (m/s) → Schaden (%). Schmiegt sich linear zwischen den Punkten an; über 7 m/s bleibt es bei 50 %. */
export const SINK_CRASH = 10;   /* m/s: ab dieser Sinkrate hält kein Fahrwerk mehr (Absturz) */
export const FEDER_K = 0.25;   /* v0.43: die Federn verlieren beim Aufsetzen nur noch ein Viertel von früher */
export const SINK_TAB = [[0, 1], [0.8, 1], [2, 5], [3.5, 15], [5, 30], [7, 50]].map((q) => [q[0], q[1] * FEDER_K]);
export function federSchaden(sink) {
  const T = SINK_TAB; if (sink <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (sink <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (sink - T[i - 1][0]) / (T[i][0] - T[i - 1][0]));
  return T[T.length - 1][1];
}
/* Reifen: Verhältnis Aufsetz-Tempo zum Referenztempo (vrRef): 11 % bei langsamem Aufsetzen bis 31 % bei sehr schnellem; dazu etwas für harte Landung und Schieben quer.
   Saubere Landung ≈ 13–16 % (6 bis 8 Landungen pro Satz), schlampig und schnell ≈ 30 % (3 Landungen). */
export function reifenSchaden(ratio, sink, lat) {
  return 11 + 20 * clamp((ratio - 0.75) / 0.55, 0, 1) + Math.min(6, Math.max(0, sink) * 1.5) + Math.min(6, Math.abs(lat) * 1.5);
}
export function triebwerkRate(p, idle) {   /* normaler Verschleiß in %/s bei Leistung p (0…1) */
  return TW_LEER + (TW_95 - TW_LEER) * clamp((p - idle) / Math.max(0.01, HEISS_P - idle), 0, 1);
}
/* Namen der Triebwerke: Paar 1 = innen, Paar 2 = außen; L/R nach Seite (Körper-x positiv = links); mittlere Triebwerke M (einziges Triebwerk: „1“). Reihenfolge wie die Triebwerksliste. */
export function triebwerkNamen(xs) {
  const n = xs.length, out = new Array(n).fill("");
  if (n === 1) return ["1"];
  const L = [], R = [];
  xs.forEach((x, i) => { if (Math.abs(x) < 0.5) out[i] = "M"; else (x > 0 ? L : R).push(i); });
  L.sort((a, b) => Math.abs(xs[a]) - Math.abs(xs[b])).forEach((i, k) => { out[i] = (k + 1) + "L"; });
  R.sort((a, b) => Math.abs(xs[a]) - Math.abs(xs[b])).forEach((i, k) => { out[i] = (k + 1) + "R"; });
  return out;
}
const r2 = (v) => Math.round(v * 100) / 100;

export class Zustand {
  /* quelle (v0.43): { get(), set(o) } – in der Karriere gehört der Zustand zum einzelnen Flugzeug im Spielstand, nicht zum Namen */
  constructor(name, namen, quelle) {
    this.quelle = quelle || null; this.name = name || "?"; this.namen = namen; const n = namen.length;
    this.fed = 100; this.reif = 100; this.brem = 100; this.tw = new Array(n).fill(100); this.heiss = new Array(n).fill(0); this.tank = 100; this.pump = new Array(n).fill(100);
    this.letzte = null; this.dirty = false; this.saveT = 0; this.tl = {};
    let s = null; try { s = this.quelle ? this.quelle.get() : (store.get(KEYS.zustand, {}) || {})[this.name]; } catch (e) { s = null; }
    if (s && Array.isArray(s.tw) && s.tw.length === n) { this.fed = clamp(+s.fed, 0, 100); this.reif = clamp(+s.reif, 0, 100); this.brem = clamp(+s.brem, 0, 100); this.tw = s.tw.map((v) => clamp(+v, 0, 100)); if (isFinite(s.tank)) this.tank = clamp(+s.tank, 0, 100); if (Array.isArray(s.pump) && s.pump.length === n) this.pump = s.pump.map((v) => (isFinite(v) ? clamp(+v, 0, 100) : 100)); }
    if (s && s.tl && typeof s.tl === "object") Object.keys(s.tl).slice(0, 200).forEach((k) => { const q = s.tl[k]; if (Array.isArray(q) && isFinite(q[0])) this.tl[k] = { v: clamp(+q[0], 0, 100), f: q[1] == null || !isFinite(q[1]) ? null : clamp(+q[1], 0, 1) }; });
    if (![this.fed, this.reif, this.brem].every(isFinite)) { this.fed = this.reif = this.brem = 100; this.tw.fill(100); }
  }
  wartung() { this.fed = this.reif = this.brem = this.tank = 100; this.pump.fill(100); this.tw.fill(100); this.heiss.fill(0); Object.keys(this.tl).forEach((k) => { this.tl[k].v = 100; this.tl[k].f = null; }); this.dirty = true; this.speichern(true); }
  speichern(jetzt) {
    if (!jetzt) { if (!this.dirty) return; }
    this.dirty = false;
    try { const Q = this.quelle, all = Q ? {} : store.get(KEYS.zustand, {}) || {}, tl = {}; Object.keys(this.tl).forEach((k) => { const q = this.tl[k]; if (q.v < 100 || q.f != null) tl[k] = q.f != null ? [r2(q.v), q.f] : [r2(q.v)]; }); all[this.name] = { tl: tl, fed: r2(this.fed), reif: r2(this.reif), brem: r2(this.brem), tw: this.tw.map((v) => Math.round(v * 10000) / 10000), tank: Math.round(this.tank * 10000) / 10000, pump: this.pump.map((v) => Math.round(v * 10000) / 10000) }; if (Q) Q.set(all[this.name]); else store.set(KEYS.zustand, all); } catch (e) {}
  }
  // Landung: Sinkrate (m/s), Bodentempo (m/s), Quergeschwindigkeit (m/s), Referenztempo (m/s). Gibt { f, r, absturz } zurück.
  landung(sink, speed, lat, vref) {
    const df = Math.min(50, federSchaden(sink)), dr = Math.min(60, reifenSchaden(speed / Math.max(10, vref), sink, lat));
    this.fed = Math.max(0, this.fed - df); this.reif = Math.max(0, this.reif - dr);
    this.letzte = { sink: sink, speed: speed, f: df, r: dr }; this.dirty = true; this.speichern(true);
    return { f: df, r: dr, absturz: this.fed <= 0 };
  }
  // Pro Bild: p = Leistung N1 (0…1), laeuft = Triebwerke laufen, bremst = Radbremsen greifen gerade
  tick(dt, p, idle, laeuft, bremst) {
    if (bremst && this.brem > 0) { this.brem = Math.max(0, this.brem - BREMS_RATE * dt); this.dirty = true; }
    let voll = false;
    for (let i = 0; i < this.tw.length; i++) {
      if (!laeuft || this.tw[i] <= 0) { this.heiss[i] = Math.max(0, this.heiss[i] - dt); continue; }
      let rate;
      if (p >= HEISS_P) { voll = true; this.heiss[i] += dt; rate = this.heiss[i] > HEISS_T ? TW_HEISS : TW_95; }
      else { this.heiss[i] = Math.max(0, this.heiss[i] - dt); rate = triebwerkRate(p, idle); }
      this.tw[i] = Math.max(0, this.tw[i] - rate * dt); this.dirty = true;
    }
    this.voll = voll;
    if (this.dirty && (this.saveT += dt) > 3) { this.saveT = 0; this.speichern(); }
  }
  /* l Liter verbrannt, T = Tankgröße (v0.67) */
  verbrauch(l, T) { if (!(l > 0)) return; this.tank = Math.max(0, this.tank - l / Math.max(1, T) * TANK_ZYK); const k = l / this.pump.length * PUMPE_L; for (let i = 0; i < this.pump.length; i++) this.pump[i] = Math.max(0, this.pump[i] - k); this.dirty = true; }
  /* Leck in l/s: ab 50 % langsam mehr, bei 40 % rund 2 % vom Tank je Stunde, bei 0 % ein Viertel */
  leck(T) { return this.tank >= SCHLECHT ? 0 : T * 0.25 / 3600 * Math.pow((SCHLECHT - this.tank) / SCHLECHT, 1.6); }
  pumpF(i) { const c = this.pump[i]; return c == null || c >= SCHLECHT ? 1 : 0.3 + 0.7 * c / SCHLECHT; }
  /* Hat die Technik versagt (für die Bronze-Versicherung)? leer = Tank leer */
  technik(leer) { return this.fed <= 0 || this.reif <= 0 || this.brem <= 0 || this.tw.some((v) => v <= 0) || this.pump.some((v) => v < 15) || (this.tank < SCHLECHT && leer); }
  /* Sekunden Volllast des heißesten laufenden Triebwerks */
  hitze() { let h = 0; for (let i = 0; i < this.tw.length; i++) if (this.tw[i] > 0) h = Math.max(h, this.heiss[i]); return h; }
  ueberhitzt(i) { return this.heiss[i] > HEISS_T && this.tw[i] > 0; }
  // Auswirkungen (bei 100 % überall genau 1: das Flugverhalten bleibt dann unverändert)
  dampf() { return lerp(0.45, 1, clamp(this.fed / 70, 0, 1)); }
  haftung() { return lerp(0.35, 1, clamp(this.reif / 40, 0, 1)); }
  bremse() { return clamp(this.brem / 40, 0, 1); }
  schub(i) { const c = this.tw[i]; return c <= 0 ? 0 : (c >= 30 ? 1 : 0.5 + 0.5 * c / 30) * this.pumpF(i); }
  schubMittel() { let s = 0; for (let i = 0; i < this.tw.length; i++) s += this.schub(i); return s / this.tw.length; }
}

const farbe = (v) => (v > 60 ? "#5FCB6E" : v > 30 ? "#E8A04A" : "#E5806F");
/* karr = in der Karriere: nur Federung, Reifen, Bremsen */
export function zustandHtml(z, lang, karr) {
  const en = lang === "en", nf = (v) => v.toFixed(1).replace(".", en ? "." : ",");
  const row = (lab, v, extra) => '<div class="ef-zsrow"><span>' + lab + '</span><div class="ef-zsbar"><i style="width:' + clamp(v, 0, 100).toFixed(2) + "%;background:" + farbe(v) + '"></i></div><b style="color:' + farbe(v) + '">' + nf(v) + " %</b>" + (extra ? '<em class="ef-zsx">' + extra + "</em>" : "") + "</div>";
  let h = row(t("zsSpring"), z.fed) + row(t("zsTire"), z.reif) + row(t("zsBrake"), z.brem);
  if (karr) h += '<p class="ef-dim">' + t("zsVerd") + "</p>"; else { h += row(t("zsTank"), z.tank) + z.pump.map((v, i) => row(t("zsPump") + " " + z.namen[i], v)).join(""); }
  if (!karr) z.tw.forEach((v, i) => { const ex = v <= 0 ? '<u class="ef-zsr">' + t("zsOut") + "</u>" : z.ueberhitzt(i) ? '<u class="ef-zsr">' + t("zsHot") + "</u>" : z.heiss[i] > 0.5 ? t("zsHeat").replace("{s}", Math.floor(z.heiss[i])) : ""; h += row(t("zsEng") + " " + z.namen[i], v, ex); });
  h += '<p class="ef-dim">' + t("zsLegend") + "</p>";
  const L = z.letzte;
  h += '<p class="ef-zslast"><b>' + t("zsLast") + ":</b> " + (L ? nf(L.sink).replace(/,0$|\.0$/, "") + " m/s · " + t("zsSpring") + " −" + nf(L.f) + " % · " + t("zsTire") + " −" + nf(L.r) + " %" : t("zsNone")) + "</p>";
  return h;
}
export function zustandWarnungen(z) {   /* HUD-Zeilen (HTML) für Teile in schlechtem Zustand und überhitzte Triebwerke */
  const W = [], b = (cls, txt) => "<b class='" + cls + "'>" + txt + "</b>", v = (x) => Math.round(x);
  z.tw.forEach((c, i) => { if (c <= 0) W.push(b("ef-wred", t("zwEngOut").replace("{n}", z.namen[i]))); else if (z.ueberhitzt(i)) W.push(b("ef-wred", t("zwEngHot").replace("{n}", z.namen[i]))); else if (c < 25 && !z.quelle) W.push(b("ef-wamber", t("zwEngLow").replace("{n}", z.namen[i]).replace("{v}", v(c)))); });
  z.pump.forEach((c, i) => { if (c < 35 && z.tw[i] > 0) W.push(b("ef-wamber", t("zwPump").replace("{n}", z.namen[i]))); });
  { const h = z.hitze(); if (z.voll && h >= HEISS_W && h <= HEISS_T) W.push(b("ef-wamber", t("zwEngWarm").replace("{s}", Math.max(1, Math.ceil(HEISS_T - h))))); }
  if (z.fed < 25) W.push(b(z.fed < 10 ? "ef-wred" : "ef-wamber", t("zwSpring").replace("{v}", v(z.fed))));
  if (z.reif < 25) W.push(b(z.reif < 10 ? "ef-wred" : "ef-wamber", t("zwTire").replace("{v}", v(z.reif))));
  if (z.brem < 25) W.push(b(z.brem < 10 ? "ef-wred" : "ef-wamber", t("zwBrake").replace("{v}", v(z.brem))));
  return W;
}
