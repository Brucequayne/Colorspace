// ===== flugzeug.js · Flugzeug-Daten: Werte (Specs), Standard-Flugzeug, Liste im Speicher (seit v0.1) =====
// Keine echte Strömungssimulation: Noah gibt die Werte vor (Gewicht, Schub, Abhebegeschwindigkeit, Höchstgeschwindigkeit …), daraus rechnet
// flight.js ein einfaches, aber stimmiges Flugverhalten (Auftrieb wächst mit dem Quadrat der Geschwindigkeit, Strömungsabriss ab ≈ 15°,
// Luftwiderstand so, dass bei vollem Schub genau die Höchstgeschwindigkeit erreicht wird).
// Fahrwerk: jedes Bein ist eine Feder mit hydraulischer Dämpfung (beim Ausfedern doppelt so stark wie beim Einfedern, wie ein Öl-Federbein).
import { altesPropPreset, wiePreset, jetPreset } from "ef/jetsound.js";
import { store, KEYS } from "ef/core.js";
import { startModell, normModell, koerperTrennen, istProp } from "ef/planemesh.js";
import { teile } from "ef/klappen.js";
import { bodyBox } from "ef/carmesh.js";
import { STD_PLANES, STD_BASIS, stdZu } from "ef/standardflugzeuge.js";

export const PLANE_DEF = {
  name: "Testflugzeug", color: "#E9EAEC",
  mass: 42000,        // Leergewicht (kg, betriebsbereit ohne Kerosin und Zuladung; bis v0.12 mit Zuladung)
  seats: 150,         // Sitzplätze (0 = reiner Frachter, seit v0.14)
  pax: 85,            // Passagiere beim Testflug (je 100 kg mit Gepäck)
  cargo: 2000,        // Fracht beim Testflug (kg) – Zuladung = Passagiere + Fracht (bis v0.13 ein Wert „payload“)
  maxPayload: 20000,  // Höchste Zuladung (kg)
  mtow: 78000,        // Höchstes Abfluggewicht (kg, MTOW): Leergewicht + Kerosin + Zuladung
  thrust: 120,        // Schub pro Triebwerk (kN)
  idle: 6,            // Leerlauf-Schub (% vom Höchstschub)
  spool: 4.5,         // Hochlaufzeit Triebwerk (s, Leerlauf → voll)
  burn: 2600,         // Verbrauch pro Triebwerk bei vollem Schub (l/h)
  burnIdle: 380,      // Verbrauch pro Triebwerk im Leerlauf (l/h)
  tank: 24000,        // Tankgröße (l Kerosin, 0,8 kg/l)
  fuelStart: 50,      // Tankfüllung beim Testflug (%)
  revThrust: 40,      // Umkehrschub (% vom Höchstschub, seit v0.11)
  revTime: 1.8,       // Schubumkehr ausfahren (s)
  vr: 255,            // (bis v0.11) Abhebegeschwindigkeit – seit v0.12 aus der Flügelfläche berechnet, nicht mehr benutzt
  liftK: 100,         // Auftrieb-Faktor (%, seit v0.12): Feinabstimmung zur Flügelfläche
  vmax: 870,          // Höchstgeschwindigkeit (km/h, Bodennähe, voller Schub)
  stall: 15,          // Strömungsabriss ab Anstellwinkel (°)
  flapLift: 60,       // Mehr Auftrieb mit vollen Klappen (%)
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
  steerRate: 25,      // Lenkgeschwindigkeit des Bugrads (°/s, seit v0.28.2)
  hull: 100,          // Rumpffestigkeit (%, seit v0.54): nur fürs Schadensmodell, ändert keine Flugwerte
  snd: null,         // Triebwerk-Sound (jetsound.js), null = Preset Turbofan
  mdl: null
};
export const KEROSIN = 0.8;   // kg pro Liter
// Gewicht (seit v0.13): Abfluggewicht = Leergewicht + Kerosin + Zuladung, höchstens MTOW. Je mehr Kerosin, desto weniger Zuladung passt rein.
export const PAX_KG = 100;   // Passagier mit Gepäck
export const zuladung = (d) => Math.max(0, (d.pax || 0) * PAX_KG + (d.cargo || 0));
export function gewicht(d, fuelL) {
  const oew = d.mass, pay = zuladung(d), fuel = Math.max(0, fuelL) * KEROSIN, gross = oew + pay + fuel, mtow = d.mtow || gross;
  return { oew: oew, pay: pay, fuel: fuel, gross: gross, mtow: mtow, ueber: Math.max(0, gross - mtow), frei: Math.max(0, Math.min(mtow - oew - fuel, d.maxPayload || 1e9)), tankMax: Math.max(0, Math.min(d.tank, (mtow - oew - pay) / KEROSIN)) };
}
export const startTank = (d) => d.tank * clampP(d.fuelStart) / 100;
const clampP = (v) => Math.max(0, Math.min(100, v == null ? 50 : v));
export function normPlane(d) {
  const alt = d && d.mass != null && d.payload == null && d.pax == null && d.cargo == null;   /* Flugzeuge bis v0.12: Leergewicht enthielt die Zuladung schon */
  const o = Object.assign({}, JSON.parse(JSON.stringify(PLANE_DEF)), JSON.parse(JSON.stringify(d || {})));
  if (d && d.mass != null && d.pax == null && d.cargo == null) { o.pax = 0; o.cargo = Math.max(0, alt ? 0 : d.payload == null ? 0 : d.payload); }   /* v0.13 „payload“ → Fracht */
  delete o.payload; if (d && d.hull == null && d.name === "Harkon S-300") o.hull = 150;   /* v0.54: Rumpf der S-300 ab Werk fester; eigener Wert (Regler) geht vor */
  if (alt) { o.mtow = Math.max(o.mtow, Math.ceil((o.mass + o.tank * KEROSIN) / 1000) * 1000); }
  o.mdl = normModell(o.mdl || startModell());
  return o;
}
/* v0.44: „TESTFLUGZEUG MILITÄR“ heißt jetzt Harkon-400, die losen Körper im Rumpf werden eigene Rumpfteile. Eigene Änderungen am Flugzeug bleiben */
export function harkon(d) {
  d.name = String(d.name).replace("TESTFLUGZEUG MILITÄR", "Harkon-400"); const vor = teile(d.mdl).length; if (!koerperTrennen(d.mdl)) return d;
  teile(d.mdl).slice(vor).forEach((q) => { const b = bodyBox(q), x0 = q.p.reduce((a, p) => Math.min(a, p[0]), 1e9); q.n = x0 > 1.5 && b.W > 6 ? "Fahrwerkswanne" : b.y1 > 7.2 && b.W > 3 ? "Flügelmitte" : b.W < 1 && b.z1 > 19 ? "Tanksonde" : b.y1 < 2 ? "Rampenfuge vorn" : b.z1 - b.z0 < 0.5 ? "Rampenfuge hinten" : b.z1 < -8 ? "Rampenfuge seitlich" : q.n; if (q.n === "Flügelmitte") q.pa = "wing"; }); return d;
}
// Liste: { list: [def …], cur }
export function loadPlanes() {
  const o = store.get(KEYS.planes, null);
  const C = o && Array.isArray(o.list) ? o : { list: [], cur: 0 };
  C.list = C.list.map(normPlane); C.cur = Math.max(0, Math.min(C.list.length - 1, C.cur | 0));
  /* Mitgelieferte Flugzeuge (seit v0.16.2): neue Kennung → einmal in die Liste, gleichnamige eigene Flugzeuge bleiben unverändert */
  const seen = Array.isArray(C.std) ? C.std : (C.std = []); let neu = false;
  STD_PLANES.forEach((sp) => {
    if (seen.indexOf(sp.id) >= 0) return; seen.push(sp.id); neu = true;
    if (sp.ersetzt) { const weg = sp.ersetzt.concat([sp.def.name]), innAlt = (C.list.find((d) => d.inn && weg.indexOf(d.name) >= 0) || {}).inn;   /* v0.64: Cockpit und Farben innen bleiben */ C.list = C.list.filter((d) => weg.indexOf(d.name) < 0); C.list.push(normPlane(innAlt ? Object.assign({}, sp.def, { inn: innAlt }) : sp.def)); C.cur = C.list.length - 1; return; }   /* v0.24: überschreibt gleichnamige und ersetzte Flugzeuge */
    if (!C.list.some((d) => d.name === sp.def.name)) { C.list.push(normPlane(sp.def)); C.cur = C.list.length - 1; }
  });
  if (seen.indexOf("v044-harkon") < 0) { seen.push("v044-harkon"); neu = true; C.list.forEach((d) => { if (/^TESTFLUGZEUG MILITÄR/.test(d.name || "")) harkon(d); }); }
  if (seen.indexOf("v047-prop") < 0) { seen.push("v047-prop"); neu = true; C.list.forEach((d) => { if (istProp(d.mdl) && (altesPropPreset(d.snd) || (/^Harkon-400/.test(d.name || "") && wiePreset(d.snd, "alt")))) d.snd = jetPreset("prop"); }); }   /* v0.47: neue Propeller-Sounds, nur wo der Sound nie verändert wurde */
  if (seen.indexOf("v056-test") < 0) { seen.push("v056-test"); neu = true; const d = C.list[C.cur]; C.list = C.list.filter((q) => q.name !== "TESTFLUGZEUG"); C.cur = Math.max(0, C.list.indexOf(d)); }   /* v0.56: Das TESTFLUGZEUG gibt es nicht mehr */
  if (!C.list.length) { C.list = [normPlane(STD_BASIS.def)]; C.cur = 0; }
  C.list.forEach((d) => { const s = d.std && stdZu(d.std), p = s || STD_PLANES.find((q) => q.def.name === d.name), id = p ? p.id : undefined; if (d.std !== id) { d.std = id; neu = true; } });   /* std (v0.56) = Kennung der mitgelieferten Fassung, für „Zurücksetzen“. Bleibt auch nach Umbenennen und Kopieren */
  if (neu) store.set(KEYS.planes, C);
  return C;
}
export function savePlanes(C) { return store.set(KEYS.planes, C); }
export function aktuellesFlugzeug() { const C = loadPlanes(); return C.list[C.cur]; }
// ---------- Atmosphäre (seit v0.12, Normatmosphäre ISA) ----------
// Dichte sinkt mit der Höhe: weniger Luftwiderstand und Auftrieb (man muss schneller fliegen), aber auch weniger Triebwerks-Schub.
// Schub ≈ σ^0,8 · (1 − 0,25 · Mach), Verbrauch ≈ σ^0,8 · (1 + 0,45 · Mach) bei gleicher Hebelstellung (σ = Dichte / Dichte am Boden).
// Ab Mach 0,78 steigt der Widerstand stark an (Wellenwiderstand). Werte grob nach echten Turbofans (A320: Reiseflug ≈ 30 % des Startschubs).
export const RHO0 = 1.225;
export function atmo(h) {
  h = Math.max(0, h); let T, rho;
  if (h < 11000) { T = 288.15 - 0.0065 * h; rho = RHO0 * Math.pow(T / 288.15, 4.2559); } else { T = 216.65; rho = 0.36391 * Math.exp(-(h - 11000) / 6341.6); }
  return { rho: rho, sigma: rho / RHO0, a: 20.05 * Math.sqrt(T) };
}
/* v0.28: Höhen-Anteil 0 (Meereshöhe) … 1 (ab 11 km, σ ≈ 0,297). Damit: in der Höhe +20 % Schub (Triebwerke verlieren weniger Leistung) und
   20 % weniger Verbrauch (mehr Ersparnis durch Höhe). Der Luftwiderstand bleibt auf die alte Schubkurve geeicht (schubFaktor0), damit vmax am Boden gleich bleibt. */
export const hoehenAnteil = (sig) => Math.max(0, Math.min(1, (1 - sig) / (1 - 0.2971)));
export const schubFaktor0 = (sig, M) => Math.pow(sig, 0.8) * (1 - 0.25 * Math.min(1, M));
export const schubFaktor = (sig, M) => schubFaktor0(sig, M) * (1 + 0.2 * hoehenAnteil(sig));
export const verbrauchFaktor = (sig, M) => Math.pow(sig, 0.8) * (1 + 0.45 * Math.min(1, M)) * (1 - 0.2 * hoehenAnteil(sig));
export const wellenWiderstand = (M) => (M > 0.78 ? 1 + 30 * (M - 0.78) * (M - 0.78) : 1);
export const auftrieb = (alpha) => (alpha + 2) / 10;   // Auftriebsbeiwert c(α): 0 bei −2°, 1 bei 8° (wie echte Flügel, ≈ 0,1 pro Grad)
// Auftrieb L = ½ · ρ · v² · Flügelfläche · c(α) · Auftrieb-Faktor
export function auftriebK(d, S, rho) { return 0.5 * rho * Math.max(1, S) * (d.liftK == null ? 100 : d.liftK) / 100; }
// Luftwiderstand (seit v0.12): kD0 · σ · v² · Wellenwiderstand. kD0 so, dass das Flugzeug mit vollem Schub in 11 km Höhe genau vmax fliegt
// (vorher am Boden – damit war es in Reiseflughöhe viel zu bremsig). Am Boden ergibt sich mit vollem Schub ein ähnliches Tempo wie vorher.
export const H_REF = 11000;
export function widerstandK(d, nEng) { const A = atmo(H_REF), V = d.vmax / 3.6, M = V / A.a; return d.thrust * 1000 * nEng * schubFaktor0(A.sigma, M) / (A.sigma * V * V * wellenWiderstand(M)); }
export const lpH = (d, n, nEng) => (d.burnIdle + (d.burn - d.burnIdle) * n) * nEng;   // l/h am Boden bei Fan-Stellung n
// Reiseflug-Rechner: Waagrechtflug bei Schub thr (0…1) in Höhe h: Geschwindigkeit, Verbrauch, Flugzeit, Reichweite (Tank tankL Liter)
export function reise(d, nEng, S, thr, h, tankL) {
  const A = atmo(h), g = 9.81, T0 = d.thrust * 1000 * nEng, idle = d.idle / 100, kD0 = widerstandK(d, nEng), K = auftriebK(d, S, A.rho), cmax = auftrieb(d.stall);
  const zustand = (m) => {   // schnellste Geschwindigkeit, bei der Schub ≥ Widerstand
    let best = null;
    for (let V = 30; V < 420; V += 1) {
      const M = V / A.a, c = m * g / (K * V * V); if (c > cmax) continue;
      const al = c * 10 - 2, D = kD0 * A.sigma * V * V * (1 + 0.0035 * al * al) * wellenWiderstand(M) + m * g * c * 0.06, T = T0 * schubFaktor(A.sigma, M) * (idle + (1 - idle) * thr);
      if (T >= D) best = { V: V, M: M, alpha: al, T: T, D: D };
    }
    return best;
  };
  const m0 = d.mass + zuladung(d), mFull = m0 + tankL * KEROSIN; let fuel = tankL, t = 0, x = 0, first = null;
  for (let i = 0; i < 400 && fuel > 0; i++) {
    const z = zustand(m0 + fuel * KEROSIN); if (!z) break; if (!first) first = z;
    const lps = lpH(d, thr, nEng) / 3600 * verbrauchFaktor(A.sigma, z.M), dt = Math.max(60, tankL / 400 / Math.max(1e-4, lps));
    const use = Math.min(fuel, lps * dt), dtt = use / Math.max(1e-6, lps); fuel -= use; t += dtt; x += z.V * dtt;
  }
  if (!first) return { ok: false, mach: 0 };
  return { ok: true, kmh: first.V * 3.6, mach: first.M, alpha: first.alpha, lps: lpH(d, thr, nEng) / 3600 * verbrauchFaktor(A.sigma, first.M), hours: t / 3600, km: x / 1000, ias: first.V * Math.sqrt(A.sigma) * 3.6, mFull: mFull };
}
// Startstrecke (seit v0.14, grobe Schätzung mit den Formeln des Flugmodells): voller Schub, Klappen 1, Rollreibung, bis zur
// Abhebegeschwindigkeit bei diesem Gewicht, dazu 15 % fürs Abheben. Schwerer = schneller abheben müssen und langsamer beschleunigen.
export function startStrecke(d, nEng, S, m) {
  const g = 9.81, K = auftriebK(d, S, RHO0), cr = auftrieb(10) * (1 + 0.25 * d.flapLift / 100), vr = Math.sqrt(m * g / (K * cr)), kD0 = widerstandK(d, nEng), T0 = d.thrust * 1000 * nEng, c0 = auftrieb(1) * (1 + 0.25 * d.flapLift / 100);
  let V = 0, x = 0; const dt = 0.05;
  for (let i = 0; i < 6000 && V < vr; i++) { const M = V / 340, T = T0 * schubFaktor(1, M), L = K * V * V * c0, D = kD0 * V * V * (1 + 0.25 * d.flapDrag / 100 + d.gearDrag / 100), a = (T - D - 0.02 * Math.max(0, m * g - L)) / m; if (a <= 0.02) return Infinity; V += a * dt; x += V * dt; }
  return x * 1.15;
}
// Kennwerte zum Anzeigen (keine Simulation, einfache Rechnung mit denselben Formeln wie flight.js)
export function kennwerte(d, nEng, S) {
  const g = 9.81, G0 = gewicht(d, startTank(d)), mFull = d.mass + zuladung(d) + d.tank * KEROSIN, mStart = G0.gross, T = d.thrust * 1000 * nEng, K = auftriebK(d, S, RHO0);
  const vs = (m, fl) => Math.sqrt(m * g / (K * auftrieb(d.stall - fl * 1.5) * (1 + fl * d.flapLift / 100))) * 3.6;
  const vr = Math.sqrt(mStart * g / (K * auftrieb(10) * (1 + 0.25 * d.flapLift / 100))) * 3.6;   // Abheben: Klappen 1, Anstellwinkel 10°
  const sag = (k, m) => m / Math.max(1, k * 1000);
  return { G: G0, Gvoll: gewicht(d, d.tank), mFull: mFull, mStart: mStart, tw: T / (mStart * g), S: S, last: mStart / Math.max(1, S), vr: vr, vsClean: vs(mStart, 0), vsFull: vs(mStart, 1), lpsMax: lpH(d, 1, nEng) / 3600, lpsIdle: lpH(d, 0, nEng) / 3600, sagMain: sag(d.kMain, mStart * g * 0.46), sagNose: sag(d.kNose, mStart * g * 0.08 / 2) };
}
