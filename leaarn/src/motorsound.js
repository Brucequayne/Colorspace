// ===== motorsound.js · Motorsound-Synthesizer (seit v0.31) =====
// Läuft live mit (Web Audio): Drehzahl und Gas steuern jeden Frame Tonhöhe, Lautstärken und Filter.
// Grundton = Zündfrequenz: Drehzahl / 60 × Zylinder / 2. Jeder Oszillator spielt ein Vielfaches davon („Ordnung“).
// Jeder Oszillator hat eine eigene Lautstärkekurve über der Drehzahl: am lautesten bei „peak“ (U/min), Breite „breite“ (U/min).
// Format im Auto: def.snd = { v:1, preset, vol, cyl, rauh, puls, verz, cut, cutGas, q, osc:[{typ, ord, vol, peak, breite, gas, det}] }
// typ: "sine" | "triangle" | "sawtooth" | "square" | "noise". gas: 0 = egal, 1 = nur bei Gas hörbar. det: Verstimmung in Cent.
// Fehlt def.snd, wird ein Preset passend zum Motor genommen (Elektro, viel Leistung, hohe Drehzahl …).

let CTX = null;
export function audioCtx() { if (!CTX) { try { CTX = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { CTX = null; } } if (CTX && CTX.state === "suspended") CTX.resume(); return CTX; }

const O = (typ, ord, vol, peak, breite, gas, det) => ({ typ: typ, ord: ord, vol: vol, peak: peak, breite: breite, gas: gas || 0, det: det || 0 });
// Presets: peak/breite als Anteil der Drehzahlgrenze, werden beim Anwenden in U/min umgerechnet
export const PRESETS = {
  r4: { n: ["Reihen-4", "Inline-4"], cyl: 4, rauh: 0.12, puls: 0.35, verz: 0.25, cut: 1400, cutGas: 2.2, q: 1.2,
    osc: [O("sawtooth", 1, 0.8, 0.45, 0.6, 0.3), O("square", 2, 0.35, 0.75, 0.35, 0.6), O("triangle", 0.5, 0.3, 0.15, 0.3, 0), O("noise", 6, 0.18, 0.8, 0.4, 0.8)] },
  v6: { n: ["V6", "V6"], cyl: 6, rauh: 0.18, puls: 0.4, verz: 0.3, cut: 1200, cutGas: 2.4, q: 1.4,
    osc: [O("sawtooth", 1, 0.8, 0.5, 0.6, 0.3), O("sawtooth", 0.5, 0.35, 0.25, 0.4, 0.2, 7), O("square", 1.5, 0.25, 0.7, 0.35, 0.6), O("noise", 4, 0.15, 0.7, 0.4, 0.8)] },
  v8: { n: ["V8 Muscle", "V8 muscle"], cyl: 8, rauh: 0.45, puls: 0.55, verz: 0.5, cut: 900, cutGas: 2.8, q: 1.6,
    osc: [O("sawtooth", 1, 0.85, 0.4, 0.6, 0.3), O("square", 0.5, 0.6, 0.2, 0.35, 0.1, -6), O("sawtooth", 0.25, 0.3, 0.1, 0.2, 0), O("triangle", 2, 0.3, 0.75, 0.35, 0.7), O("noise", 3, 0.2, 0.6, 0.5, 0.9)] },
  boxer: { n: ["Boxer-4", "Flat-4"], cyl: 4, rauh: 0.35, puls: 0.5, verz: 0.35, cut: 1100, cutGas: 2.4, q: 1.3,
    osc: [O("square", 0.5, 0.65, 0.3, 0.45, 0.2), O("sawtooth", 1, 0.7, 0.55, 0.55, 0.4), O("triangle", 0.25, 0.25, 0.12, 0.25, 0), O("noise", 5, 0.15, 0.7, 0.4, 0.8)] },
  v10: { n: ["Renn-V10", "Race V10"], cyl: 10, rauh: 0.08, puls: 0.25, verz: 0.6, cut: 2200, cutGas: 2.5, q: 2.2,
    osc: [O("sawtooth", 1, 0.8, 0.65, 0.6, 0.4), O("square", 2, 0.45, 0.85, 0.3, 0.7, 4), O("sawtooth", 3, 0.25, 0.95, 0.2, 0.8), O("triangle", 0.5, 0.25, 0.25, 0.3, 0), O("noise", 8, 0.12, 0.9, 0.3, 0.9)] },
  diesel: { n: ["Diesel", "Diesel"], cyl: 4, rauh: 0.3, puls: 0.7, verz: 0.2, cut: 700, cutGas: 1.6, q: 0.8,
    osc: [O("square", 1, 0.7, 0.3, 0.5, 0.3), O("sawtooth", 0.5, 0.4, 0.2, 0.4, 0.1), O("noise", 12, 0.35, 0.3, 0.6, 0.4), O("noise", 2, 0.25, 0.5, 0.5, 0.8)] },
  elektro: { n: ["Elektro", "Electric"], cyl: 2, rauh: 0, puls: 0, verz: 0, cut: 5000, cutGas: 0.6, q: 0.7,
    osc: [O("sine", 6, 0.6, 0.5, 0.7, 0.5), O("sine", 12.5, 0.3, 0.7, 0.5, 0.6), O("triangle", 3, 0.2, 0.2, 0.4, 0.2), O("noise", 40, 0.06, 0.8, 0.4, 0.2)] },
};
export const PRESET_IDS = Object.keys(PRESETS);

export function presetFuer(d) { if (d.elektro) return "elektro"; const ps = (d.engine && d.engine.ps) || 120, red = (d.engine && d.engine.red) || 6500; return red >= 8500 ? "v10" : ps >= 380 ? "v8" : ps >= 220 ? "v6" : red <= 5000 ? "diesel" : "r4"; }
export function ausPreset(id, d) {
  const p = PRESETS[id] || PRESETS.r4, red = (d.engine && d.engine.red) || 6500;
  return { v: 1, preset: id, vol: 0.8, cyl: p.cyl, rauh: p.rauh, puls: p.puls, verz: p.verz, cut: p.cut, cutGas: p.cutGas, q: p.q,
    osc: p.osc.map((o) => Object.assign({}, o, { peak: Math.round(o.peak * red / 50) * 50, breite: Math.round(o.breite * red / 50) * 50 })) };
}
export function sndOf(d) { return d.snd && Array.isArray(d.snd.osc) ? d.snd : ausPreset(presetFuer(d), d); }

/* Lautstärke eines Oszillators bei Drehzahl rpm und Gas load (0..1) */
export function oscPegel(o, rpm, load) {
  const x = (rpm - o.peak) / Math.max(50, o.breite);
  return o.vol * Math.exp(-x * x) * (1 - o.gas + o.gas * load);
}
const zuend = (s, rpm) => Math.max(1, rpm / 60 * s.cyl / 2);

function verzerrKurve(k) {
  const n = 1024, c = new Float32Array(n), a = 1 + k * 18;
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(a * x) / Math.tanh(a); }
  return c;
}
let NOISE = null;
function rauschen(ctx) {
  if (NOISE && NOISE.sampleRate === ctx.sampleRate) return NOISE;
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE = b; return b;
}

/* Ein laufender Motorsound. ctx = AudioContext oder OfflineAudioContext */
export class MotorSound {
  constructor(snd, ctx, ziel) {
    this.s = snd; this.ctx = ctx; const c = ctx;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.out.connect(this.comp); this.comp.connect(ziel || c.destination);
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass";
    this.ws = c.createWaveShaper(); this.ws.curve = verzerrKurve(snd.verz); this.ws.oversample = "2x";
    this.am = c.createGain(); this.am.gain.value = 1;   /* Zündpulse: Lautstärke schwingt mit der Zündfrequenz */
    this.lfo = c.createOscillator(); this.lfo.type = "sine"; this.lfoG = c.createGain(); this.lfoG.gain.value = 0; this.lfo.connect(this.lfoG); this.lfoG.connect(this.am.gain);
    this.mix = c.createGain(); this.mix.gain.value = 1;
    this.mix.connect(this.ws); this.ws.connect(this.lp); this.lp.connect(this.am); this.am.connect(this.out);
    this.v = snd.osc.map((o) => {
      const g = c.createGain(); g.gain.value = 0; g.connect(this.mix);
      if (o.typ === "noise") { const src = c.createBufferSource(); src.buffer = rauschen(c); src.loop = true; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.6; src.connect(bp); bp.connect(g); src.start(); return { o: o, g: g, src: src, bp: bp }; }
      const os = c.createOscillator(); os.type = o.typ; os.detune.value = o.det || 0; os.connect(g); os.start(); return { o: o, g: g, src: os };
    });
    this.lfo.start(); this.rnd = 1; this.rndT = 0;
  }
  /* rpm, load (0..1), an = hörbar; t = Zeitpunkt (offline), sonst jetzt; rampe = Übergangszeit */
  set(rpm, load, an, t, rampe) {
    const s = this.s, c = this.ctx, T = t == null ? c.currentTime : t, tc = rampe || 0.02, f0 = zuend(s, rpm);
    const go = (p, v) => { if (t == null) p.setTargetAtTime(v, T, tc); else p.linearRampToValueAtTime(v, T); };
    // Unruhe: Lautstärke zittert zufällig (Zündaussetzer-Gefühl), stärker im Leerlauf
    if ((this.rndT -= 1) <= 0) { this.rndT = 2; this.rnd = 1 + s.rauh * (Math.random() - 0.5) * 0.9 * (1.2 - Math.min(1, rpm / 6000)); }
    let sum = 0;
    this.v.forEach((n) => {
      const o = n.o, f = Math.min(16000, f0 * o.ord), lv = oscPegel(o, rpm, load); sum += lv;
      if (n.bp) go(n.bp.frequency, f); else go(n.src.frequency, f);
      go(n.g.gain, lv * (o.typ === "square" ? 0.55 : o.typ === "sawtooth" ? 0.7 : o.typ === "noise" ? 1.4 : 1));
    });
    go(this.lfo.frequency, f0); go(this.lfoG.gain, s.puls * 0.5 * (1 - 0.5 * Math.min(1, rpm / 7000)));
    go(this.am.gain, 1 - s.puls * 0.5);
    go(this.lp.frequency, Math.min(16000, s.cut * (1 + rpm / 3000) * (1 + s.cutGas * load))); go(this.lp.Q, s.q);
    go(this.out.gain, an ? s.vol * 0.55 * this.rnd * (0.55 + 0.45 * load) / Math.max(1, Math.sqrt(sum)) : 0);
  }
  stop() {
    const c = this.ctx, T = c.currentTime; try { this.out.gain.setTargetAtTime(0, T, 0.04); } catch (e) { }
    setTimeout(() => { try { this.v.forEach((n) => n.src.stop()); this.lfo.stop(); this.comp.disconnect(); } catch (e) { } }, 250);
  }
}

/* Hochdrehen als WAV rendern: Leerlauf → Drehzahlgrenze unter Vollgas → Gas weg → Leerlauf */
export function renderWav(snd, d, sek) {
  const L = sek || 6, sr = 44100, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return Promise.reject();
  const c = new OC(1, sr * L, sr), m = new MotorSound(snd, c), idle = d.engine.idle, red = d.engine.red;
  for (let i = 0; i <= L * 60; i++) {
    const t = i / 60, u = t / L; let rpm, load;
    if (u < 0.1) { rpm = idle; load = 0.05; } else if (u < 0.6) { const k = (u - 0.1) / 0.5; rpm = idle + (red - idle) * Math.pow(k, 1.3); load = 1; }
    else if (u < 0.65) { rpm = red; load = 1; } else { const k = (u - 0.65) / 0.35; rpm = red - (red - idle) * (1 - Math.pow(1 - k, 2.2)); load = 0; }
    m.set(rpm, load, true, t, 0);
  }
  return c.startRendering().then((buf) => wav(buf));
}
function wav(buf) {
  const d = buf.getChannelData(0), n = d.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); const k = pk > 0.98 ? 0.98 / pk : 1;
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * k)) * 32767, true);
  return new Blob([b], { type: "audio/wav" });
}
