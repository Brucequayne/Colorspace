// ===== flugzeug.js · Flugzeug-Daten: Werte (Specs), Standard-Flugzeug, Liste im Speicher (seit v0.1) =====
// Keine echte Strömungssimulation: Noah gibt die Werte vor (Gewicht, Schub, Abhebegeschwindigkeit, Höchstgeschwindigkeit …), daraus rechnet
// flight.js ein einfaches, aber stimmiges Flugverhalten (Auftrieb wächst mit dem Quadrat der Geschwindigkeit, Strömungsabriss ab ≈ 15°,
// Luftwiderstand so, dass bei vollem Schub genau die Höchstgeschwindigkeit erreicht wird).
// Fahrwerk: jedes Bein ist eine Feder mit hydraulischer Dämpfung (beim Ausfedern doppelt so stark wie beim Einfedern, wie ein Öl-Federbein).
import { store, KEYS } from "ef/core.js";
import { startModell, normModell } from "ef/planemesh.js";

export const PLANE_DEF = {
  name: "Testflugzeug", color: "#E9EAEC",
  mass: 55000,        // Leergewicht (kg, vorerst mit Zuladung)
  thrust: 120,        // Schub pro Triebwerk (kN)
  idle: 6,            // Leerlauf-Schub (% vom Höchstschub)
  spool: 4.5,         // Hochlaufzeit Triebwerk (s, Leerlauf → voll)
  burn: 2600,         // Verbrauch pro Triebwerk bei vollem Schub (l/h)
  burnIdle: 380,      // Verbrauch pro Triebwerk im Leerlauf (l/h)
  tank: 24000,        // Tankgröße (l Kerosin, 0,8 kg/l)
  fuelStart: 50,      // Tankfüllung beim Testflug (%)
  revThrust: 40,      // Umkehrschub (% vom Höchstschub, seit v0.11)
  revTime: 1.8,       // Schubumkehr ausfahren (s)
  vr: 255,            // Abhebegeschwindigkeit (km/h) – bei voller Beladung, Klappen eingefahren
  vmax: 870,          // Höchstgeschwindigkeit (km/h, Bodennähe, voller Schub)
  stall: 15,          // Strömungsabriss ab Anstellwinkel (°)
  flapLift: 30,       // Mehr Auftrieb mit vollen Klappen (%)
  flapDrag: 120,      // Mehr Luftwiderstand mit vollen Klappen (%)
  brakeDrag: 160,     // Luftbremsen: mehr Luftwiderstand (%)
  brakeLift: 35,      // Luftbremsen: weniger Auftrieb (%)
  gearDrag: 35,       // Ausgefahrenes Fahrwerk: mehr Luftwiderstand (%)
  roll: 40,           // Rollrate (°/s bei vollem Ausschlag)
  pitch: 9,           // Nickrate (°/s)
  yaw: 5,             // Gierrate Seitenruder (°/s)
  resp: 0.9,          // Ruder-Trägheit (s bis zur vollen Drehrate, größer = schwerer)
  gearTime: 9,        // Fahrwerk ein-/ausfahren (s)
  flapTime: 14,       // Klappen ganz aus (s)
  kMain: 1150,        // Federhärte Hauptfahrwerk (kN/m pro Bein)
  cMain: 110,         // Dämpfung Hauptfahrwerk (kN·s/m pro Bein)
  travelMain: 0.45,   // Federweg Hauptfahrwerk (m)
  kNose: 200,         // Federhärte Bugfahrwerk (kN/m pro Bein)
  cNose: 11,          // Dämpfung Bugfahrwerk (kN·s/m pro Bein)
  travelNose: 0.55,   // Federweg Bugfahrwerk (m)
  rebound: 1.6,         // Hydraulik: Dämpfung beim Ausfedern × (1 = wie Einfedern)
  brake: 240,         // Radbremsen gesamt (kN)
  steer: 65,          // Bugradlenkung (° im Stand)
  steerFast: 7,       // Bugradlenkung bei Tempo (° ab 60 km/h, Pedale)
  snd: null,         // Triebwerk-Sound (jetsound.js), null = Preset Turbofan
  mdl: null
};
export const KEROSIN = 0.8;   // kg pro Liter
export function normPlane(d) {
  const o = Object.assign({}, JSON.parse(JSON.stringify(PLANE_DEF)), JSON.parse(JSON.stringify(d || {})));
  o.mdl = normModell(o.mdl || startModell());
  return o;
}
// Liste: { list: [def …], cur }
export function loadPlanes() {
  const o = store.get(KEYS.planes, null);
  const C = o && Array.isArray(o.list) && o.list.length ? o : { list: [normPlane(PLANE_DEF)], cur: 0 };
  C.list = C.list.map(normPlane); C.cur = Math.max(0, Math.min(C.list.length - 1, C.cur | 0));
  return C;
}
export function savePlanes(C) { return store.set(KEYS.planes, C); }
export function aktuellesFlugzeug() { const C = loadPlanes(); return C.list[C.cur]; }
// Kennwerte zum Anzeigen (keine Simulation, einfache Rechnung mit denselben Formeln wie flight.js)
export function kennwerte(d, nEng) {
  const g = 9.81, mFull = d.mass + d.tank * KEROSIN, mStart = d.mass + d.tank * KEROSIN * d.fuelStart / 100, T = d.thrust * 1000 * nEng;
  const vr = d.vr / 3.6, vs = (m, fl) => vr * Math.sqrt(m / mFull / ((d.stall + 2) / 10) / (1 + fl * d.flapLift / 100)) * 3.6;   // Auftrieb ∝ v² · (α + 2°) / 10°
  const burnCruise = (0.15 + 0.85 * 0.7) * d.burn * nEng, rangeH = d.tank / Math.max(1, burnCruise);
  const sag = (k, m) => m / Math.max(1, k * 1000);
  return { mFull: mFull, mStart: mStart, tw: T / (mStart * g), vsClean: vs(mStart, 0), vsFull: vs(mStart, 1), hours: rangeH, rangeKm: rangeH * d.vmax * 0.85, sagMain: sag(d.kMain, mStart * g * 0.46), sagNose: sag(d.kNose, mStart * g * 0.08 / 2) };
}
