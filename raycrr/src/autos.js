// ===== autos.js · Autos aus dem Auto-Ersteller: Liste speichern, Kennwerte berechnen (seit v0.26) =====
// Gespeichert lokal unter KEYS.cars: { list: [Fahrzeugdaten], cur: Index, fuelX: Spiel-Faktor Verbrauch }.
// Kennwerte (0–100, Höchstgeschwindigkeit, Verbrauch) werden nicht geschätzt, sondern mit derselben Physik wie beim Fahren
// auf einer flachen (bzw. 6 % steilen) Teststrecke simuliert – ohne Bild, in ein paar Millisekunden.
import * as THREE from "three";
import { store } from "rc/core.js";
import { Car, CAR_DEF, normCar } from "rc/car.js";

export const CARS_KEY = "raycrr-cars-v1";
export function loadCars() {
  const o = store.get(CARS_KEY, null), list = o && Array.isArray(o.list) && o.list.length ? o.list.map(normCar) : [normCar(CAR_DEF)];
  return { list: list, cur: Math.max(0, Math.min(list.length - 1, (o && o.cur) | 0)), fuelX: o && o.fuelX > 0 ? o.fuelX : 12 };
}
export function saveCars(c) { store.set(CARS_KEY, { list: c.list, cur: c.cur, fuelX: c.fuelX }); }
export function aktuellesAuto() { const c = loadCars(); return { def: c.list[c.cur], fuelX: c.fuelX }; }

// ---------- Simulation ohne Bild ----------
const N0 = new THREE.Vector3(0, 1, 0);
function testWelt(grade) {
  const n = new THREE.Vector3(0, 1, -grade).normalize();
  return {
    engine: { scene: { add() { }, remove() { } } }, veg: { near() { } }, roads: [],
    ground(x, z, o) { o = o || {}; o.h = z * grade; o.n = grade ? n : N0; o.mu = 1.35; o.rr = 0.013; o.kind = "road"; return o; }
  };
}
function neu(def, grade) { const c = new Car(testWelt(grade || 0), def); c.place(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)); return c; }
const CTL0 = { throttle: 0, brake: 0, steer: 0, hand: false };
// Vollgas: Zeit 0–100 km/h und erreichte Höchstgeschwindigkeit
function beschleunigen(def) {
  const c = neu(def), ctl = Object.assign({}, CTL0, { throttle: 1 }), dt = 1 / 60; let t = 0, t100 = null, vmax = 0, still = 0;
  for (let i = 0; i < 90 * 60; i++) {
    c.update(dt, ctl); t += dt; const v = c.fwdSpeed() * 3.6;
    if (t100 == null && v >= 100) t100 = t;
    if (v > vmax + 0.05) { vmax = v; still = 0; } else if ((still += dt) > 4) break;
  }
  return { t100: t100, vmax: vmax };
}
// Konstante Geschwindigkeit mit Tempomat: l/100 km (echte Liter, ohne Spiel-Faktor)
function verbrauch(def, kmh, grade) {
  const c = neu(def, grade), dt = 1 / 60; c.setCruise(kmh / 3.6);
  let ruhig = 0;   // einpendeln: bis das Tempo 4 s lang auf ±1,5 km/h stimmt (höchstens 70 s)
  for (let i = 0; i < 70 * 60 && ruhig < 4; i++) { c.update(dt, CTL0); if (!c.cruise) c.setCruise(kmh / 3.6); ruhig = Math.abs(c.fwdSpeed() * 3.6 - kmh) < 1.5 ? ruhig + dt : 0; }
  const u0 = c.used, d0 = c.dist; let vs = 0, n = 0;
  for (let i = 0; i < 20 * 60; i++) { c.update(dt, CTL0); vs += c.fwdSpeed() * 3.6; n++; }
  const dist = c.dist - d0; if (dist < 50 || vs / n < kmh - 8) return null;   // Tempo nicht erreicht
  return (c.used - u0) / dist * 100000;
}
export function kennwerte(def) {
  const d = normCar(def), a = beschleunigen(d);
  return { t100: a.t100, vmax: a.vmax, l50: verbrauch(d, 50, 0), l100: verbrauch(d, 100, 0), l130: verbrauch(d, 130, 0), lBerg: verbrauch(d, 80, 0.06) };
}
