// ===== curbsound.js · Curb-Rattern (seit Raycrr v0.16) =====
// Ein kurzer, einfacher Schlag (Rauschen durch Tiefpass + tiefer Puls, ca. 30 ms) wird für jede Fuge/Rippe im Curb einmal abgespielt.
// Die Fugen liegen alle RIPPE Meter; je schneller das Auto, desto dichter folgen die Schläge → das typische Rattern.
// Lautstärke je Rad linear mit dem Anteil der Reifenbreite auf dem Curb (0 … 100 %). Linke Räder etwas links, rechte etwas rechts im Stereobild.
import * as THREE from "three";
import { mountOf } from "rc/car.js";

export const RIPPE = 0.32;      // Abstand der Fugen in Metern (bei 100 km/h ≈ 87 Schläge pro Sekunde)
const REIFEN = 0.26;            // Reifenbreite in Metern (für den Anteil auf dem Curb)
const PROBEN = 5;               // Messpunkte quer über die Reifenbreite
const LAUT = 0.35;              // Grundlautstärke

let PUFFER = null;
function schlag(ctx) {
  if (PUFFER && PUFFER.sampleRate === ctx.sampleRate) return PUFFER;
  const sr = ctx.sampleRate, n = Math.floor(sr * 0.032), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  let lp = 0, s = 12345;
  for (let i = 0; i < n; i++) {
    const t = i / sr, env = Math.exp(-t * 140);
    s = (s * 1103515245 + 12345) & 0x7fffffff; const r = s / 0x3fffffff - 1;
    lp += (r - lp) * 0.22;                                                    // gedämpftes Rauschen (Gummi auf Beton)
    const puls = Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t * 90);          // tiefer Puls (Stoß in der Federung)
    d[i] = (lp * 1.6 * env + puls * 0.8) * Math.min(1, i / (sr * 0.0015));    // kurzer Einschwinger gegen Knacken
  }
  return (PUFFER = b);
}

export class CurbSound {
  constructor(ctx) {
    this.ctx = ctx; this.on = !!ctx; if (!ctx) return;
    this.out = ctx.createGain(); this.out.gain.value = LAUT; this.out.connect(ctx.destination);
    this.pan = [-0.45, 0.45].map((v) => { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = v; p.connect(this.out); return p; });
    this.buf = schlag(ctx); this.rad = []; this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._r = new THREE.Vector3(); this.g = {}; this.anteil = [0, 0, 0, 0];
  }
  // Anteil der Reifenbreite auf einem Curb (0 … 1) für jedes Rad
  messen(car, world) {
    const d = car.def, my = mountOf(d), r = this._r.set(1, 0, 0).applyQuaternion(car.q).setY(0).normalize();
    return car.wh.map((w, i) => {
      if (!w.contact) return 0;
      const m = this._a.set(w.x, my, w.z).applyQuaternion(car.q).add(car.p); let k = 0;
      for (let j = 0; j < PROBEN; j++) { const o = (j / (PROBEN - 1) - 0.5) * REIFEN; world.ground(m.x + r.x * o, m.z + r.z * o, this.g, m.y); if (this.g.kind === "curb") k++; }
      return k / PROBEN;
    });
  }
  // je Bild: zurückgelegten Weg je Rad aufsummieren, für jede überfahrene Fuge einen Schlag genau zur richtigen Zeit einplanen
  update(dt, car, world, laut) {
    if (!this.on || dt <= 0) return;
    const ctx = this.ctx, an = this.anteil = laut ? this.messen(car, world) : [0, 0, 0, 0], v = car.v.length(), t0 = ctx.currentTime + 0.03;
    car.wh.forEach((w, i) => {
      const R = this.rad[i] || (this.rad[i] = { s: 0 }), a = an[i];
      if (a <= 0 || v < 0.5) { R.s = 0; return; }
      const s0 = R.s, s1 = s0 + v * dt; R.s = s1 % RIPPE;
      let n = Math.floor(s1 / RIPPE); if (n > 12) n = 12;   // Sicherheit bei Rucklern
      const gain = a * Math.min(1, 0.55 + v / 50);           // linear mit dem Reifen-Anteil, sehr langsam etwas leiser
      for (let k = 1; k <= n; k++) {
        const at = t0 + ((k * RIPPE - s0) / (v * dt)) * dt - dt;   // Zeitpunkt der Fuge innerhalb des letzten Bildes
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = this.buf; src.playbackRate.value = 0.92 + ((i * 7 + k * 13) % 10) * 0.016; g.gain.value = gain;
        src.connect(g); g.connect(this.pan[w.x > 0 ? 0 : 1]); src.start(Math.max(ctx.currentTime, at));
      }
    });
  }
  stop() { if (this.out) { try { this.out.disconnect(); } catch (e) {} } this.on = false; }
}
