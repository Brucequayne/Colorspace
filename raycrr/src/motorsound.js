// ===== motorsound.js · Motorsound-Synthesizer (seit v0.31, erweitert v0.31.1) =====
// Läuft live mit (Web Audio): Drehzahl und Gas steuern jeden Frame Tonhöhe, Lautstärken und Filter.
// Grundton = Zündfrequenz: Drehzahl / 60 × Zylinder / 2. Jeder Oszillator spielt ein Vielfaches davon („Ordnung“).
// Jeder Oszillator hat eine eigene Lautstärkekurve über der Drehzahl: am lautesten bei „peak“ (U/min), Breite „breite“ (U/min).
//
// Kette je Oszillator: Quelle → eigener Filter → Lautstärke (+ LFO) → Mix
// Mix → Verzerrung → Haupt-Filter → Zündpulse → Auspuff-Resonanz (Kammfilter) → Kompressor; dazu Schubknallen.
//
// Format im Auto: def.snd = { v:2, preset, vol, cyl, rauh, puls, verz, cut, cutGas, q, ausL, ausR, ausMix, knall, osc:[…] }
// Oszillator: { typ, ord, vol, peak, breite, gas, det,
//   haerte, unreg                                (nur typ "zuend": Verbrennungs-Pulse)
//   fTyp, fOrd, fQ                               (eigener Filter: "aus"|"lowpass"|"highpass"|"bandpass", Grenze = fOrd × Tonhöhe)
//   lTyp, lZiel, lHz, lDz, lTiefe, lGas, lRpm }  (LFO: "aus"|"sine"|"square"|"triangle"|"zufall"|"zufallw", Ziel "vol"|"ton"|"filter",
//                                                 lHz Geschwindigkeit, lDz 0..1 = Geschwindigkeit wächst mit der Drehzahl,
//                                                 lTiefe Stärke, lGas/lRpm −1..1 = Stärke nimmt mit Gas/Drehzahl zu (+) oder ab (−))
// typ: "sine" | "triangle" | "sawtooth" | "square" | "noise" | "zuend". gas: 0 = egal, 1 = nur bei Gas hörbar. det: Verstimmung in Cent.
// Fehlt def.snd, wird ein Preset passend zum Motor genommen (Elektro, viel Leistung, hohe Drehzahl …).

let CTX = null;
const WREADY = new WeakMap();   // Kontext → Promise (Verbrennungs-Pulse als AudioWorklet)
export function audioCtx() { if (!CTX) { try { CTX = new (window.AudioContext || window.webkitAudioContext)(); worklet(CTX); } catch (e) { CTX = null; } } if (CTX && CTX.state === "suspended") CTX.resume(); return CTX; }

/* Verbrennungs-Pulse: jede Zündung ist ein kurzer, abklingender Stoß (Ton + Rauschen) mit leicht zufälliger Stärke und Zeit.
   Das klingt deutlich mechanischer als eine gleichmäßige Welle. */
const ZUEND_SRC = `class LeZuend extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: "freq", defaultValue: 50, automationRate: "k-rate" }, { name: "haerte", defaultValue: 0.5, automationRate: "k-rate" }, { name: "unreg", defaultValue: 0.2, automationRate: "k-rate" }]; }
  constructor() { super(); this.cnt = 0; this.t = 0; this.amp = 0; this.per = 800; this.x1 = 0; this.y1 = 0; this.ph = 0; }
  process(inp, out, par) {
    const o = out[0][0], f = Math.max(1, par.freq[0]), h = par.haerte[0], u = par.unreg[0], per = sampleRate / f;
    for (let i = 0; i < o.length; i++) {
      if (this.cnt <= 0) { this.per = per * (1 + u * 0.22 * (Math.random() * 2 - 1)); this.cnt += this.per; this.amp = 1 + u * 0.9 * (Math.random() * 2 - 1); this.t = 0; this.ph = 0; }
      this.cnt--; const tau = this.per * (0.06 + 0.5 * (1 - h)), e = Math.exp(-this.t / tau);
      this.ph += (f * (2.2 + 2 * h)) / sampleRate;
      const s = this.amp * e * (0.65 * Math.sin(this.ph * 6.2832) + (0.25 + 0.5 * h) * (Math.random() * 2 - 1));
      const y = s - this.x1 + 0.995 * this.y1; this.x1 = s; this.y1 = y; o[i] = y * 0.8; this.t++;
    }
    return true;
  }
}
registerProcessor("rc-zuend", LeZuend);`;
export function worklet(ctx) {
  if (WREADY.has(ctx)) return WREADY.get(ctx);
  let p;
  try { const url = URL.createObjectURL(new Blob([ZUEND_SRC], { type: "application/javascript" })); p = ctx.audioWorklet ? ctx.audioWorklet.addModule(url).then(() => { ctx._leZ = true; }) : Promise.reject(); }
  catch (e) { p = Promise.reject(e); }
  p = p.catch(() => { ctx._leZ = false; }); WREADY.set(ctx, p); return p;
}

const O = (typ, ord, vol, peak, breite, gas, det, x) => Object.assign({ typ: typ, ord: ord, vol: vol, peak: peak, breite: breite, gas: gas || 0, det: det || 0 }, x || {});
const LFO = (lTyp, lZiel, lHz, lTiefe, lDz, lGas, lRpm) => ({ lTyp: lTyp, lZiel: lZiel, lHz: lHz, lTiefe: lTiefe, lDz: lDz || 0, lGas: lGas || 0, lRpm: lRpm || 0 });
const FIL = (fTyp, fOrd, fQ) => ({ fTyp: fTyp, fOrd: fOrd, fQ: fQ });
// Presets: peak/breite als Anteil der Drehzahlgrenze, werden beim Anwenden in U/min umgerechnet
export const PRESETS = {
  r4: { n: ["Reihen-4", "Inline-4"], cyl: 4, rauh: 0.12, puls: 0.3, verz: 0.3, cut: 1400, cutGas: 2.2, q: 1.2, ausL: 1.4, ausR: 0.45, ausMix: 0.35, knall: 0.15,
    osc: [O("zuend", 1, 0.9, 0.45, 0.7, 0.2, 0, { haerte: 0.55, unreg: 0.2 }), O("sawtooth", 1, 0.45, 0.5, 0.6, 0.3, 0, Object.assign(FIL("lowpass", 4, 1.5), LFO("zufallw", "ton", 9, 0.12, 0.6, 0, -0.5))),
      O("square", 2, 0.25, 0.75, 0.35, 0.7, 0, FIL("bandpass", 1.5, 2)), O("noise", 6, 0.15, 0.8, 0.4, 0.8, 0, LFO("zufall", "vol", 30, 0.5, 0.8, 0.5, 0))] },
  v6: { n: ["V6", "V6"], cyl: 6, rauh: 0.18, puls: 0.35, verz: 0.35, cut: 1200, cutGas: 2.4, q: 1.4, ausL: 1.7, ausR: 0.5, ausMix: 0.4, knall: 0.25,
    osc: [O("zuend", 1, 0.9, 0.5, 0.7, 0.2, 0, { haerte: 0.6, unreg: 0.25 }), O("sawtooth", 0.5, 0.35, 0.25, 0.4, 0.2, 7, Object.assign(FIL("lowpass", 3, 1.2), LFO("zufallw", "vol", 6, 0.3, 0.5, -0.4, -0.6))),
      O("square", 1.5, 0.25, 0.7, 0.35, 0.6, 0, FIL("bandpass", 1, 2.5)), O("noise", 4, 0.15, 0.7, 0.4, 0.8)] },
  v8: { n: ["V8 Muscle", "V8 muscle"], cyl: 8, rauh: 0.45, puls: 0.45, verz: 0.55, cut: 900, cutGas: 2.8, q: 1.6, ausL: 2.2, ausR: 0.55, ausMix: 0.45, knall: 0.5,
    osc: [O("zuend", 1, 1, 0.4, 0.7, 0.2, 0, { haerte: 0.7, unreg: 0.45 }), O("square", 0.5, 0.55, 0.2, 0.35, 0.1, -6, Object.assign(FIL("lowpass", 2.5, 2), LFO("zufall", "vol", 3.5, 0.6, 1, -0.6, -0.8))),
      O("sawtooth", 0.25, 0.3, 0.1, 0.2, 0, 0, LFO("zufallw", "ton", 2, 0.25, 1, 0, -0.7)), O("triangle", 2, 0.25, 0.75, 0.35, 0.7, 0, FIL("bandpass", 1.2, 3)), O("noise", 3, 0.2, 0.6, 0.5, 0.9)] },
  boxer: { n: ["Boxer-4", "Flat-4"], cyl: 4, rauh: 0.35, puls: 0.45, verz: 0.4, cut: 1100, cutGas: 2.4, q: 1.3, ausL: 1.9, ausR: 0.5, ausMix: 0.4, knall: 0.3,
    osc: [O("zuend", 1, 0.9, 0.4, 0.7, 0.2, 0, { haerte: 0.6, unreg: 0.35 }), O("square", 0.5, 0.55, 0.3, 0.45, 0.2, 0, Object.assign(FIL("lowpass", 3, 1.6), LFO("zufall", "vol", 2, 0.5, 1, -0.5, -0.6))),
      O("sawtooth", 1, 0.4, 0.55, 0.55, 0.4, 0, FIL("lowpass", 4, 1)), O("noise", 5, 0.15, 0.7, 0.4, 0.8)] },
  v10: { n: ["Renn-V10", "Race V10"], cyl: 10, rauh: 0.08, puls: 0.2, verz: 0.65, cut: 2200, cutGas: 2.5, q: 2.2, ausL: 0.9, ausR: 0.6, ausMix: 0.35, knall: 0.35,
    osc: [O("zuend", 1, 0.8, 0.65, 0.7, 0.3, 0, { haerte: 0.85, unreg: 0.1 }), O("sawtooth", 1, 0.55, 0.65, 0.6, 0.4, 0, FIL("lowpass", 5, 2)), O("square", 2, 0.4, 0.85, 0.3, 0.7, 4, FIL("bandpass", 1, 3)),
      O("sawtooth", 3, 0.2, 0.95, 0.2, 0.8, 0, LFO("sine", "ton", 7, 0.05, 0, 0.5, 0.3)), O("noise", 8, 0.12, 0.9, 0.3, 0.9)] },
  diesel: { n: ["Diesel", "Diesel"], cyl: 4, rauh: 0.3, puls: 0.55, verz: 0.25, cut: 700, cutGas: 1.6, q: 0.8, ausL: 1.2, ausR: 0.3, ausMix: 0.25, knall: 0,
    osc: [O("zuend", 1, 1, 0.3, 0.6, 0.2, 0, { haerte: 0.95, unreg: 0.3 }), O("square", 1, 0.45, 0.3, 0.5, 0.3, 0, FIL("lowpass", 3, 1)), O("noise", 12, 0.3, 0.3, 0.6, 0.4, 0, Object.assign(FIL("highpass", 6, 1), LFO("square", "vol", 1, 0.7, 1, 0, -0.5))), O("noise", 2, 0.2, 0.5, 0.5, 0.8)] },
  elektro: { n: ["Elektro", "Electric"], cyl: 2, rauh: 0, puls: 0, verz: 0, cut: 5000, cutGas: 0.6, q: 0.7, ausL: 1, ausR: 0, ausMix: 0, knall: 0,
    osc: [O("sine", 6, 0.6, 0.5, 0.7, 0.5, 0, LFO("sine", "ton", 5, 0.03, 0.3, 0.3, 0)), O("sine", 12.5, 0.3, 0.7, 0.5, 0.6), O("triangle", 3, 0.2, 0.2, 0.4, 0.2), O("noise", 40, 0.06, 0.8, 0.4, 0.2, 0, FIL("bandpass", 1, 4))] },
};
export const PRESET_IDS = Object.keys(PRESETS);
const OSC_STD = { haerte: 0.6, unreg: 0.2, fTyp: "aus", fOrd: 3, fQ: 1, lTyp: "aus", lZiel: "vol", lHz: 6, lDz: 0, lTiefe: 0.3, lGas: 0, lRpm: 0 };
const SND_STD = { ausL: 1.5, ausR: 0, ausMix: 0, knall: 0 };
export function normOsc(o) { return Object.assign({}, OSC_STD, o); }

export function presetFuer(d) { if (d.elektro) return "elektro"; const ps = (d.engine && d.engine.ps) || 120, red = (d.engine && d.engine.red) || 6500; return red >= 8500 ? "v10" : ps >= 380 ? "v8" : ps >= 220 ? "v6" : red <= 5000 ? "diesel" : "r4"; }
export function ausPreset(id, d) {
  const p = PRESETS[id] || PRESETS.r4, red = (d.engine && d.engine.red) || 6500;
  return { v: 2, preset: id, vol: 0.8, cyl: p.cyl, rauh: p.rauh, puls: p.puls, verz: p.verz, cut: p.cut, cutGas: p.cutGas, q: p.q, ausL: p.ausL, ausR: p.ausR, ausMix: p.ausMix, knall: p.knall,
    osc: p.osc.map((o) => normOsc(Object.assign({}, o, { peak: Math.round(o.peak * red / 50) * 50, breite: Math.round(o.breite * red / 50) * 50 }))) };
}
/* ältere Sounds (v0.31) bekommen die neuen Felder mit neutralen Werten */
export function normSnd(s) { if (!s || !Array.isArray(s.osc)) return s; Object.keys(SND_STD).forEach((k) => { if (s[k] == null) s[k] = SND_STD[k]; }); s.osc.forEach((o) => { Object.keys(OSC_STD).forEach((k) => { if (o[k] == null) o[k] = OSC_STD[k]; }); }); s.v = 2; return s; }   /* an Ort und Stelle, damit laufende Stimmen ihre Objekte behalten */
export function sndOf(d) { return d.snd && Array.isArray(d.snd.osc) ? normSnd(d.snd) : ausPreset(presetFuer(d), d); }

/* Lautstärke eines Oszillators bei Drehzahl rpm und Gas load (0..1) */
export function oscPegel(o, rpm, load) {
  const x = (rpm - o.peak) / Math.max(50, o.breite);
  return o.vol * Math.exp(-x * x) * (1 - o.gas + o.gas * load);
}
const zuend = (s, rpm) => Math.max(1, rpm / 60 * s.cyl / 2);
/* LFO-Stärke: Grundstärke, verändert durch Gas und Drehzahl (+ = mehr, − = weniger) */
export function lfoTiefe(o, rpm, load, red) { const r = Math.min(1, rpm / Math.max(1000, red)), f = (k, x) => (k >= 0 ? 1 - k + k * x : 1 + k * x); return Math.max(0, o.lTiefe * f(o.lGas, load) * f(o.lRpm, r)); }

function verzerrKurve(k) {
  const n = 1024, c = new Float32Array(n), a = 1 + k * 18;
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(a * x) / Math.tanh(a); }
  return c;
}
let NOISE = null, ZUF = null, ZUFW = null;
function rauschen(ctx) {
  if (NOISE && NOISE.sampleRate === ctx.sampleRate) return NOISE;
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE = b; return b;
}
/* Zufalls-LFO: 64 Stufen pro Durchlauf (hart = Stufen, weich = gleitend); Abspielgeschwindigkeit = Stufen pro Sekunde / 64 */
function zufallPuffer(ctx, weich) {
  const alt = weich ? ZUFW : ZUF; if (alt && alt.sampleRate === ctx.sampleRate) return alt;
  const N = 64, L = ctx.sampleRate, b = ctx.createBuffer(1, L, ctx.sampleRate), d = b.getChannelData(0), v = Array.from({ length: N }, () => Math.random() * 2 - 1), seg = L / N;
  for (let i = 0; i < L; i++) { const k = Math.floor(i / seg), u = i / seg - k; d[i] = weich ? v[k] + (v[(k + 1) % N] - v[k]) * (0.5 - 0.5 * Math.cos(u * Math.PI)) : v[k]; }
  if (weich) ZUFW = b; else ZUF = b; return b;
}

/* Ein laufender Motorsound. ctx = AudioContext oder OfflineAudioContext */
export class MotorSound {
  constructor(snd, ctx, ziel) {
    this.s = normSnd(snd); snd = this.s; this.ctx = ctx; const c = ctx;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.out.connect(this.comp); this.comp.connect(ziel || c.destination);
    this.lp = c.createBiquadFilter(); this.lp.type = "lowpass";
    this.ws = c.createWaveShaper(); this.ws.curve = verzerrKurve(snd.verz); this.ws.oversample = "2x";
    this.am = c.createGain(); this.am.gain.value = 1;   /* Zündpulse: Lautstärke schwingt mit der Zündfrequenz */
    this.lfo = c.createOscillator(); this.lfo.type = "sine"; this.lfoG = c.createGain(); this.lfoG.gain.value = 0; this.lfo.connect(this.lfoG); this.lfoG.connect(this.am.gain);
    this.mix = c.createGain(); this.mix.gain.value = 1;
    // Auspuff-Resonanz: Kammfilter (Verzögerung = Hin- und Rückweg im Rohr, Rückkopplung = Resonanz)
    this.dry = c.createGain(); this.wet = c.createGain(); this.dl = c.createDelay(0.05); this.fb = c.createGain(); this.fbLp = c.createBiquadFilter(); this.fbLp.type = "lowpass"; this.fbLp.frequency.value = 3500;
    this.mix.connect(this.ws); this.ws.connect(this.lp); this.lp.connect(this.am);
    this.am.connect(this.dry); this.dry.connect(this.out); this.am.connect(this.dl); this.dl.connect(this.fbLp); this.fbLp.connect(this.fb); this.fb.connect(this.dl); this.dl.connect(this.wet); this.wet.connect(this.out);
    // Schubknallen: gefiltertes Rauschen, das in set() kurz aufgerissen wird
    this.kn = c.createBufferSource(); this.kn.buffer = rauschen(c); this.kn.loop = true; this.knBp = c.createBiquadFilter(); this.knBp.type = "bandpass"; this.knBp.frequency.value = 900; this.knBp.Q.value = 0.9;
    this.knG = c.createGain(); this.knG.gain.value = 0; this.kn.connect(this.knBp); this.knBp.connect(this.knG); this.knG.connect(this.comp); this.kn.start(); this.knT = 0;
    this.v = snd.osc.map((o) => this.stimme(o));
    this.lfo.start(); this.rnd = 1; this.rndT = 0;
  }
  stimme(o) {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.mix);
    const fl = c.createBiquadFilter(); fl.type = o.fTyp === "aus" ? "lowpass" : o.fTyp; fl.frequency.value = 20000; fl.connect(g);
    const n = { o: o, g: g, fl: fl };
    if (o.typ === "noise") { const src = c.createBufferSource(); src.buffer = rauschen(c); src.loop = true; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.6; src.connect(bp); bp.connect(fl); src.start(); n.src = src; n.bp = bp; }
    else if (o.typ === "zuend") { const hang = () => { if (n.dead || !c._leZ) return; const w = new AudioWorkletNode(c, "rc-zuend"); w.connect(fl); n.w = w; }; if (c._leZ) hang(); else worklet(c).then(hang); }
    else { const os = c.createOscillator(); os.type = o.typ; os.detune.value = o.det || 0; os.connect(fl); os.start(); n.src = os; }
    if (o.lTyp !== "aus") {   /* LFO je Oszillator */
      let l; if (o.lTyp === "zufall" || o.lTyp === "zufallw") { l = c.createBufferSource(); l.buffer = zufallPuffer(c, o.lTyp === "zufallw"); l.loop = true; n.lBuf = true; }
      else { l = c.createOscillator(); l.type = o.lTyp; }
      const lg = c.createGain(); lg.gain.value = 0; l.connect(lg); l.start(); n.l = l; n.lg = lg;
      if (o.lZiel === "ton") { if (n.src && n.src.detune) lg.connect(n.src.detune); else if (n.bp) lg.connect(n.bp.detune); }
      else if (o.lZiel === "filter") lg.connect(fl.detune);
      else lg.connect(g.gain);
    }
    return n;
  }
  /* rpm, load (0..1), an = hörbar; t = Zeitpunkt (offline), sonst jetzt; rampe = Übergangszeit */
  set(rpm, load, an, t, rampe) {
    const s = this.s, c = this.ctx, T = t == null ? c.currentTime : t, tc = rampe || 0.02, f0 = zuend(s, rpm), red = Math.max(rpm, this.red || 7000);
    const go = (p, v) => { if (t == null) p.setTargetAtTime(v, T, tc); else p.linearRampToValueAtTime(v, T); };
    // Unruhe: Lautstärke zittert zufällig, stärker im Leerlauf
    if ((this.rndT -= 1) <= 0) { this.rndT = 2; this.rnd = 1 + s.rauh * (Math.random() - 0.5) * 0.9 * (1.2 - Math.min(1, rpm / 6000)); }
    let sum = 0;
    this.v.forEach((n) => {
      const o = n.o, f = Math.min(16000, f0 * o.ord), lv = oscPegel(o, rpm, load), base = lv * (o.typ === "square" ? 0.55 : o.typ === "sawtooth" ? 0.7 : o.typ === "noise" ? 1.4 : o.typ === "zuend" ? 1.6 : 1); sum += lv;
      if (n.bp) go(n.bp.frequency, f); else if (n.src) go(n.src.frequency, f);
      if (n.w) { go(n.w.parameters.get("freq"), f); go(n.w.parameters.get("haerte"), o.haerte); go(n.w.parameters.get("unreg"), o.unreg); }
      if (o.fTyp === "aus") go(n.fl.frequency, 20000); else { go(n.fl.frequency, Math.min(18000, Math.max(30, f * o.fOrd))); go(n.fl.Q, o.fQ); }
      go(n.g.gain, base);
      if (n.l) {
        const hz = Math.max(0.05, o.lHz * (1 - o.lDz + o.lDz * rpm / 1500)), dep = lfoTiefe(o, rpm, load, red);
        if (n.lBuf) go(n.l.playbackRate, hz / 64); else go(n.l.frequency, hz);
        go(n.lg.gain, o.lZiel === "vol" ? base * Math.min(1, dep) : dep * (o.lZiel === "ton" ? 600 : 2400));
      }
    });
    go(this.lfo.frequency, f0); go(this.lfoG.gain, s.puls * 0.5 * (1 - 0.5 * Math.min(1, rpm / 7000)));
    go(this.am.gain, 1 - s.puls * 0.5);
    go(this.lp.frequency, Math.min(16000, s.cut * (1 + rpm / 3000) * (1 + s.cutGas * load))); go(this.lp.Q, s.q);
    go(this.dl.delayTime, Math.min(0.045, Math.max(0.0005, 2 * s.ausL / 343))); go(this.fb.gain, Math.min(0.92, s.ausR)); go(this.wet.gain, s.ausMix); go(this.dry.gain, 1 - s.ausMix * 0.5);
    const lvl = an ? s.vol * 0.55 * this.rnd * (0.55 + 0.45 * load) / Math.max(1, Math.sqrt(sum)) : 0;
    go(this.out.gain, lvl);
    // Schubknallen: Gas weg bei höherer Drehzahl → ab und zu ein kurzer Knall
    const hoch = Math.min(1, Math.max(0, (rpm - 2200) / 3000));
    if (an && s.knall > 0 && load < 0.05 && hoch > 0 && Math.random() < s.knall * hoch * 0.18) {
      const a = s.vol * (0.4 + Math.random() * 0.8) * s.knall, d = 0.03 + Math.random() * 0.07, p = this.knG.gain;
      try { if (t == null) p.cancelScheduledValues(T); p.setValueAtTime(a, T + 0.001); p.exponentialRampToValueAtTime(0.0005, T + d); p.setValueAtTime(0, T + d + 0.001); } catch (e) { }
      this.knBp.frequency.setValueAtTime(500 + Math.random() * 1400, T);
    }
  }
  stop() {
    const c = this.ctx, T = c.currentTime; try { this.out.gain.setTargetAtTime(0, T, 0.04); this.knG.gain.cancelScheduledValues(T); this.knG.gain.setTargetAtTime(0, T, 0.02); } catch (e) { }
    this.v.forEach((n) => { n.dead = true; });
    setTimeout(() => { try { this.v.forEach((n) => { if (n.src) n.src.stop(); if (n.l) n.l.stop(); if (n.w) n.w.disconnect(); }); this.lfo.stop(); this.kn.stop(); this.comp.disconnect(); } catch (e) { } }, 250);
  }
}

/* Hochdrehen als WAV rendern: Leerlauf → Drehzahlgrenze unter Vollgas → Gas weg → Leerlauf */
export function renderWav(snd, d, sek) {
  const L = sek || 6, sr = 44100, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return Promise.reject();
  const c = new OC(1, sr * L, sr), idle = d.engine.idle, red = d.engine.red;
  return worklet(c).then(() => {
    const m = new MotorSound(snd, c); m.red = red;
    for (let i = 0; i <= L * 60; i++) {
      const t = i / 60, u = t / L; let rpm, load;
      if (u < 0.1) { rpm = idle; load = 0.05; } else if (u < 0.6) { const k = (u - 0.1) / 0.5; rpm = idle + (red - idle) * Math.pow(k, 1.3); load = 1; }
      else if (u < 0.65) { rpm = red; load = 1; } else { const k = (u - 0.65) / 0.35; rpm = red - (red - idle) * (1 - Math.pow(1 - k, 2.2)); load = 0; }
      m.set(rpm, load, true, t, 0);
    }
    return c.startRendering();
  }).then((buf) => wav(buf));
}
function wav(buf) {
  const d = buf.getChannelData(0), n = d.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); const k = pk > 0.98 ? 0.98 / pk : 1;
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * k)) * 32767, true);
  return new Blob([b], { type: "audio/wav" });
}
