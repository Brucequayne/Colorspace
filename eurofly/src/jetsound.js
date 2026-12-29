// ===== jetsound.js · Triebwerk-Synthesizer (seit v0.11, Aufbau wie Raycrrs Motorsound) =====
// Läuft live mit (Web Audio). Gesteuert wird alles über den Schub x = 0 (Leerlauf) … 1 (100 %), genauer über die Drehzahl des Fans
// (folgt dem Hebel mit der Hochlaufzeit aus den Specs). Typische Triebwerks-Anteile, jeder als eigene „Schicht“:
//  · Kompressor-Pfeifen (hoher Sinus, im Leerlauf am deutlichsten) · Fan-Ton und Kreissäge (Schaufelfrequenz, steigt mit dem Schub)
//  · Strahl-Fauchen (Rauschen, das mit dem Schub breiter und lauter wird) · tiefes Grollen · Leerlauf-Brummen
// Jede Schicht: Tonhöhe von fIdle (Leerlauf) bis fMax (100 %), eigene Lautstärkekurve über dem Schub (am lautesten bei „peak“ %,
// Breite „breite“ %), eigener Filter und LFO wie beim Motorsound. Rauschen: die Tonhöhe ist die Mitte des Rausch-Bandes.
// Dazu: Haupt-Filter (öffnet mit dem Schub), Umkehrschub (mehr Fauchen und Grollen), Fahrtwind, Cockpit (gedämpft).
//
// Format im Flugzeug: def.snd = { v: 1, preset, vol, cut, cutMax, q, verz, rev, wind, kabine, osc: [ { typ, vol, fIdle, fMax, kurve, peak, breite, det,
//   fTyp, fOrd, fQ, lTyp, lZiel, lHz, lHzM (LFO bei 100 % Schub, v0.47), lTiefe } ] }   (peak/breite in % Schub, kurve = Tonhöhen-Verlauf: 1 = gerade, < 1 = schnell hoch)
let CTX = null;
/* Gesamtlautstärke (seit v0.25.5): alles im Flug läuft über einen Master-Regler; Wert 0–1 steht in den Einstellungen (efVol) */
let MASTER = null, VOL = 1;
export function masterOut(c) { if (c !== CTX) return c.destination; if (!MASTER || MASTER.context !== c) { MASTER = c.createGain(); MASTER.gain.value = VOL; MASTER.connect(c.destination); } return MASTER; }
export function setVolume(v) { VOL = Math.max(0, Math.min(1, v)); if (MASTER) { try { MASTER.gain.setTargetAtTime(VOL, MASTER.context.currentTime, 0.02); } catch (e) { MASTER.gain.value = VOL; } } }
export function audioCtx() { if (!CTX) { try { CTX = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { CTX = null; } } if (CTX && CTX.state === "suspended") CTX.resume(); return CTX; }

/* Eigene Wellenformen (v0.47), Obertöne statt Rechteck oder Säge. „kolben“ läuft im Browser mit einem Viertel der eingestellten Tonhöhe: jeder vierte Oberton ist die Zündfolge, die schwächeren dazwischen machen den Motor unrund */
const WELLE = new WeakMap();
function welle(c, typ) {
  let W = WELLE.get(c); if (!W) WELLE.set(c, W = {}); if (W[typ]) return W[typ]; const k = typ === "kolben" ? 4 : 1, N = 32 * k, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
  for (let n = 1; n <= N; n++) { const h = n / k, a = Math.pow(Math.max(h, 0.5), typ === "blatt" ? -0.55 : -0.45) * Math.exp(-h / (typ === "blatt" ? 9 : 14)) * (k === 1 || n % 4 === 0 ? 1 : n % 2 === 0 ? 0.42 : 0.24), p = typ === "blatt" ? 0.9 : 0.6 + (n % 4 === 0 ? 0 : (n * n * 1.7) % 6.283); re[n] = a * Math.cos(p); im[n] = a * Math.sin(p); }
  return (W[typ] = c.createPeriodicWave(re, im));
}
const EIGEN = { blatt: 1, kolben: 1 }, TEILER = { kolben: 0.25 }, form = (os, typ, c) => { if (EIGEN[typ]) os.setPeriodicWave(welle(c, typ)); else os.type = typ; };
const S = (typ, vol, fIdle, fMax, peak, breite, x) => Object.assign({ typ: typ, vol: vol, fIdle: fIdle, fMax: fMax, kurve: 1, peak: peak, breite: breite, det: 0, fTyp: "aus", fOrd: 2, fQ: 1, lTyp: "aus", lZiel: "vol", lHz: 6, lHzM: null, lTiefe: 0.2 }, x || {});
export const JET_PRESETS = {
  fan: { n: ["Turbofan (Mittelstrecke)", "Turbofan (medium)"], vol: 0.85, cut: 2600, cutMax: 11000, q: 0.8, verz: 0.15, rev: 0.7, wind: 0.5, kabine: 0.65,
    osc: [S("sine", 0.32, 2900, 6400, 0, 75, { lTyp: "zufallw", lZiel: "ton", lHz: 4, lTiefe: 0.08 }), S("sawtooth", 0.4, 190, 640, 65, 55, { fTyp: "bandpass", fOrd: 1.2, fQ: 2.2, lTyp: "zufallw", lZiel: "ton", lHz: 3, lTiefe: 0.05 }),
      S("square", 0.22, 300, 1150, 100, 32, { fTyp: "lowpass", fOrd: 3, fQ: 1.2 }), S("noise", 0.95, 420, 1600, 100, 65, { fTyp: "lowpass", fOrd: 2.2, fQ: 0.8 }),
      S("noise", 0.75, 70, 170, 100, 75, { lTyp: "zufall", lZiel: "vol", lHz: 9, lTiefe: 0.3 }), S("triangle", 0.28, 95, 260, 10, 40)] },
  gross: { n: ["Großer Turbofan (Langstrecke)", "Large turbofan (long haul)"], vol: 0.9, cut: 1800, cutMax: 8500, q: 0.7, verz: 0.12, rev: 0.8, wind: 0.5, kabine: 0.7,
    osc: [S("sine", 0.26, 2300, 4800, 0, 70, { lTyp: "zufallw", lZiel: "ton", lHz: 3, lTiefe: 0.06 }), S("sawtooth", 0.45, 110, 420, 70, 55, { fTyp: "bandpass", fOrd: 1.2, fQ: 2.5, lTyp: "zufallw", lZiel: "ton", lHz: 2, lTiefe: 0.05 }),
      S("square", 0.3, 170, 700, 100, 30, { fTyp: "lowpass", fOrd: 3, fQ: 1.5 }), S("noise", 1, 260, 1000, 100, 70, { fTyp: "lowpass", fOrd: 2, fQ: 0.8 }),
      S("noise", 0.9, 45, 120, 100, 80, { lTyp: "zufall", lZiel: "vol", lHz: 6, lTiefe: 0.35 }), S("triangle", 0.3, 70, 190, 10, 40)] },
  alt: { n: ["Alter Jet (wenig Nebenstrom)", "Old jet (low bypass)"], vol: 0.85, cut: 3500, cutMax: 14000, q: 1, verz: 0.35, rev: 0.6, wind: 0.5, kabine: 0.6,
    osc: [S("sine", 0.4, 3600, 7800, 15, 80, { lTyp: "zufallw", lZiel: "ton", lHz: 5, lTiefe: 0.1 }), S("sawtooth", 0.3, 320, 900, 60, 50, { fTyp: "bandpass", fOrd: 1.5, fQ: 2 }),
      S("noise", 1.1, 700, 2600, 100, 60, { fTyp: "lowpass", fOrd: 2.5, fQ: 1, lTyp: "zufall", lZiel: "vol", lHz: 22, lTiefe: 0.25 }), S("noise", 0.8, 90, 220, 100, 70, { lTyp: "zufall", lZiel: "vol", lHz: 12, lTiefe: 0.4 }),
      S("square", 0.15, 1400, 3200, 60, 60, { fTyp: "lowpass", fOrd: 2, fQ: 2 })] },
  /* Propeller (v0.47): Grundlage ist die Blattfolge = Drehzahl × Blätter / 60. „blatt“ ist die Druckwelle, die jedes Blatt vorbeischiebt; mehrere leicht verstimmte
     Schichten ergeben das Schweben mehrerer Propeller. Rauschen mit LFO „blatt“ im selben Takt = das zerhackte Schlagen der Luft. „kolben“ = unrunder Kolbenmotor.
     Bei Turboprops ändert sich die Drehzahl kaum (Verstellpropeller), mit dem Schub wird es vor allem lauter und schärfer */
  prop: { n: ["Turboprop groß (8 Blatt)", "Large turboprop (8 blades)"], prop: true, vol: 1, cut: 1500, cutMax: 6200, q: 0.6, verz: 0.12, rev: 0.7, wind: 0.5, kabine: 0.6,
    osc: [S("blatt", 0.85, 66, 98, 80, 110, { kurve: 0.4, fTyp: "lowpass", fOrd: 11, fQ: 0.6, lTyp: "zufallw", lZiel: "vol", lHz: 1.6, lTiefe: 0.18 }), S("blatt", 0.78, 66, 98, 80, 110, { kurve: 0.4, det: 13, fTyp: "lowpass", fOrd: 8, fQ: 0.6 }), S("blatt", 0.5, 66, 98, 80, 110, { kurve: 0.4, det: -9, fTyp: "lowpass", fOrd: 14, fQ: 0.6, lTyp: "zufallw", lZiel: "ton", lHz: 0.9, lTiefe: 0.02 }),
      S("noise", 0.75, 420, 780, 90, 90, { kurve: 0.5, lTyp: "blatt", lZiel: "vol", lHz: 66, lHzM: 98, lTiefe: 0.95 }), S("noise", 0.3, 1100, 2400, 100, 60, { fTyp: "lowpass", fOrd: 2, fQ: 0.7 }), S("noise", 0.5, 75, 120, 100, 80, { lTyp: "zufall", lZiel: "vol", lHz: 7, lTiefe: 0.3 }),
      S("sine", 0.1, 5200, 7600, 0, 65, { kurve: 0.6, lTyp: "zufallw", lZiel: "ton", lHz: 3, lTiefe: 0.03 }), S("triangle", 0.07, 1450, 2150, 25, 70, { kurve: 0.4 })] },
  prop6: { n: ["Turboprop Regional (6 Blatt)", "Regional turboprop (6 blades)"], prop: true, vol: 1, cut: 1800, cutMax: 7000, q: 0.6, verz: 0.1, rev: 0.6, wind: 0.5, kabine: 0.6,
    osc: [S("blatt", 0.85, 86, 120, 80, 110, { kurve: 0.35, fTyp: "lowpass", fOrd: 10, fQ: 0.6, lTyp: "zufallw", lZiel: "vol", lHz: 1.8, lTiefe: 0.14 }), S("blatt", 0.78, 86, 120, 80, 110, { kurve: 0.35, det: 9, fTyp: "lowpass", fOrd: 7, fQ: 0.6 }),
      S("noise", 0.6, 520, 950, 90, 90, { kurve: 0.5, lTyp: "blatt", lZiel: "vol", lHz: 86, lHzM: 120, lTiefe: 0.9 }), S("noise", 0.3, 1500, 3000, 100, 60, { fTyp: "lowpass", fOrd: 2, fQ: 0.7 }), S("noise", 0.35, 90, 140, 100, 80, { lTyp: "zufall", lZiel: "vol", lHz: 8, lTiefe: 0.3 }),
      S("sine", 0.17, 6400, 8900, 0, 70, { kurve: 0.6, lTyp: "zufallw", lZiel: "ton", lHz: 3, lTiefe: 0.03 }), S("triangle", 0.09, 1900, 2650, 20, 70, { kurve: 0.4 })] },
  kolben: { n: ["Kolbenmotor klein (1 Propeller)", "Small piston engine (1 propeller)"], prop: true, vol: 0.95, cut: 1500, cutMax: 5200, q: 0.7, verz: 0.3, rev: 0, wind: 0.5, kabine: 0.55,
    osc: [S("kolben", 0.9, 24, 88, 60, 130, { kurve: 0.8, fTyp: "lowpass", fOrd: 30, fQ: 0.8, lTyp: "zufallw", lZiel: "ton", lHz: 5, lTiefe: 0.035 }), S("blatt", 0.75, 24, 88, 100, 70, { kurve: 0.8, det: 4, fTyp: "lowpass", fOrd: 26, fQ: 0.6 }),
      S("noise", 0.55, 260, 620, 100, 80, { lTyp: "blatt", lZiel: "vol", lHz: 24, lHzM: 88, lTiefe: 0.95 }), S("noise", 0.22, 1900, 3200, 40, 90, { lTyp: "square", lZiel: "vol", lHz: 12, lHzM: 44, lTiefe: 0.7 }), S("noise", 0.35, 70, 150, 100, 80, { lTyp: "zufall", lZiel: "vol", lHz: 9, lTiefe: 0.35 })] },
  stern: { n: ["Sternmotoren (2 Propeller, Oldtimer)", "Radial engines (2 propellers, vintage)"], prop: true, vol: 0.95, cut: 1300, cutMax: 4600, q: 0.7, verz: 0.35, rev: 0.3, wind: 0.5, kabine: 0.55,
    osc: [S("kolben", 0.9, 58, 150, 55, 130, { kurve: 0.75, fTyp: "lowpass", fOrd: 18, fQ: 0.9, lTyp: "zufallw", lZiel: "ton", lHz: 4, lTiefe: 0.03 }), S("kolben", 0.65, 58, 150, 55, 130, { kurve: 0.75, det: 16, fTyp: "lowpass", fOrd: 14, fQ: 0.9, lTyp: "zufallw", lZiel: "ton", lHz: 3, lTiefe: 0.04 }),
      S("blatt", 0.75, 25, 64, 100, 80, { kurve: 0.75, fTyp: "lowpass", fOrd: 16, fQ: 0.6 }), S("blatt", 0.55, 25, 64, 100, 80, { kurve: 0.75, det: 16, fTyp: "lowpass", fOrd: 12, fQ: 0.6 }),
      S("noise", 0.55, 240, 560, 100, 80, { lTyp: "blatt", lZiel: "vol", lHz: 25, lHzM: 64, lTiefe: 0.9 }), S("noise", 0.45, 60, 120, 100, 90, { lTyp: "zufall", lZiel: "vol", lHz: 8, lTiefe: 0.4 })] }
};
export const JET_IDS = Object.keys(JET_PRESETS);
export const istPropSound = (id) => !!(JET_PRESETS[id] && JET_PRESETS[id].prop);
/* unverändertes altes Preset? (v0.47: Umstellung auf die neuen Propeller-Sounds, flugzeug.js) */
export function altesPropPreset(s) { const o = s && s.osc, O = s && s.preset === "prop" && o && o.length === 5 && [["sawtooth", 0.6, 62, 85], ["square", 0.3, 124, 170], ["sine", 0.3, 3100, 4200], ["noise", 0.7, 300, 900], ["noise", 0.5, 60, 120]]; return !!O && O.every((q, i) => o[i].typ === q[0] && o[i].vol === q[1] && o[i].fIdle === q[2] && o[i].fMax === q[3]); }
export function wiePreset(s, id) { const P = JET_PRESETS[id]; return !!(s && P && s.preset === id && s.osc && s.osc.length === P.osc.length && s.osc.every((o, i) => ["typ", "vol", "fIdle", "fMax", "peak", "breite", "fTyp", "lTyp"].every((k) => o[k] === P.osc[i][k]))); }
const OSC_STD = S("sine", 0.3, 200, 800, 50, 50);
export function normJetOsc(o) { return Object.assign({}, OSC_STD, o); }
export function jetPreset(id) { const p = JET_PRESETS[id] || JET_PRESETS.fan; return { v: 1, preset: id, vol: p.vol, cut: p.cut, cutMax: p.cutMax, q: p.q, verz: p.verz, rev: p.rev, wind: p.wind, kabine: p.kabine, osc: p.osc.map((o) => normJetOsc(o)) }; }
export function normJet(s) { if (!s || !Array.isArray(s.osc)) return jetPreset("fan"); const P = jetPreset("fan"); Object.keys(P).forEach((k) => { if (k !== "osc" && s[k] == null) s[k] = P[k]; }); s.osc = s.osc.map((o) => Object.assign(o, normJetOsc(o))); return s; }
export function jetOf(d) { return d.snd && Array.isArray(d.snd.osc) ? normJet(d.snd) : jetPreset("fan"); }

/* Lautstärke einer Schicht bei Schub x (0…1) */
export function schichtPegel(o, x) { const u = (x * 100 - o.peak) / Math.max(3, o.breite); return o.vol * Math.exp(-u * u); }
export function schichtTon(o, x) { return o.fIdle + (o.fMax - o.fIdle) * Math.pow(Math.max(0, Math.min(1, x)), Math.max(0.2, o.kurve)); }

function kurveVerz(k) { const n = 1024, c = new Float32Array(n), a = 1 + k * 14; for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(a * x) / Math.tanh(a); } return c; }
let NOISE = null, ZUF = null, ZUFW = null;
function rauschen(ctx) {
  if (NOISE && NOISE.sampleRate === ctx.sampleRate) return NOISE;
  const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  NOISE = b; return b;
}
function zufallPuffer(ctx, weich) {
  const alt = weich ? ZUFW : ZUF; if (alt && alt.sampleRate === ctx.sampleRate) return alt;
  const N = 64, L = ctx.sampleRate, b = ctx.createBuffer(1, L, ctx.sampleRate), d = b.getChannelData(0), v = Array.from({ length: N }, () => Math.random() * 2 - 1), seg = L / N;
  for (let i = 0; i < L; i++) { const k = Math.floor(i / seg), u = i / seg - k; d[i] = weich ? v[k] + (v[(k + 1) % N] - v[k]) * (0.5 - 0.5 * Math.cos(u * Math.PI)) : v[k]; }
  if (weich) ZUFW = b; else ZUF = b; return b;
}

/* Ein laufender Triebwerks-Sound. ctx = AudioContext oder OfflineAudioContext */
export class JetSound {
  constructor(snd, ctx, ziel) {
    this.s = normJet(snd); const c = this.ctx = ctx, s = this.s;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -12; this.comp.ratio.value = 3.5;
    this.kab = c.createBiquadFilter(); this.kab.type = "lowpass"; this.kab.frequency.value = 20000;   // Cockpit-Dämpfung
    this.out.connect(this.kab); this.kab.connect(this.comp); this.comp.connect(ziel || masterOut(c));
    this.mix = c.createGain(); this.ws = c.createWaveShaper(); this.ws.curve = kurveVerz(s.verz); this.lp = c.createBiquadFilter(); this.lp.type = "lowpass";
    this.mix.connect(this.ws); this.ws.connect(this.lp); this.lp.connect(this.out);
    // Fahrtwind: Rauschen im Bandpass, wird mit der Geschwindigkeit lauter und heller
    this.wn = c.createBufferSource(); this.wn.buffer = rauschen(c); this.wn.loop = true; this.wbp = c.createBiquadFilter(); this.wbp.type = "bandpass"; this.wbp.Q.value = 0.6;
    this.wg = c.createGain(); this.wg.gain.value = 0; this.wn.connect(this.wbp); this.wbp.connect(this.wg); this.wg.connect(this.kab); this.wn.start(this.ctx.currentTime + Math.random() * 0.01);
    // Umkehrschub: zusätzliches, raues Rauschen
    this.rn = c.createBufferSource(); this.rn.buffer = rauschen(c); this.rn.loop = true; this.rlp = c.createBiquadFilter(); this.rlp.type = "lowpass"; this.rlp.frequency.value = 900; this.rlp.Q.value = 0.7;
    this.rg = c.createGain(); this.rg.gain.value = 0; this.rn.connect(this.rlp); this.rlp.connect(this.rg); this.rg.connect(this.out); this.rn.start(this.ctx.currentTime + 0.37);
    this.v = s.osc.map((o) => this.stimme(o));
  }
  stimme(o) {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.mix);
    const fl = c.createBiquadFilter(); fl.type = o.fTyp === "aus" ? "lowpass" : o.fTyp; fl.frequency.value = 20000; fl.connect(g);
    const n = { o: o, g: g, fl: fl };
    if (o.typ === "noise") { const src = c.createBufferSource(); src.buffer = rauschen(c); src.loop = true; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.9; src.connect(bp); bp.connect(fl); src.start(c.currentTime + Math.random() * 0.5); n.src = src; n.bp = bp; }
    else { const os = c.createOscillator(); form(os, o.typ, c); os.detune.value = o.det || 0; os.connect(fl); os.start(); n.src = os; }
    if (o.lTyp !== "aus") {
      let l; if (o.lTyp === "zufall" || o.lTyp === "zufallw") { l = c.createBufferSource(); l.buffer = zufallPuffer(c, o.lTyp === "zufallw"); l.loop = true; n.lBuf = true; }
      else { l = c.createOscillator(); form(l, o.lTyp, c); }
      const lg = c.createGain(); lg.gain.value = 0; l.connect(lg); l.start(); n.l = l; n.lg = lg;
      if (o.lZiel === "ton") { if (n.bp) lg.connect(n.bp.detune); else lg.connect(n.src.detune); } else if (o.lZiel === "filter") lg.connect(fl.detune); else lg.connect(g.gain);
    }
    return n;
  }
  /* x = Schub 0…1 (Fan-Drehzahl über Leerlauf), an = hörbar, o = { rev: Umkehrschub 0…1, wind: Fahrt 0…1, kabine: true = Cockpit, pegel: Gesamt-Lautstärke }
     t = Zeitpunkt (offline), sonst jetzt; rampe = Übergangszeit */
  set(x, an, o, t, rampe) {
    o = o || {}; const s = this.s, c = this.ctx, T = t == null ? c.currentTime : t, tc = rampe || 0.03;
    const go = (p, v) => { if (t == null) p.setTargetAtTime(v, T, tc); else p.linearRampToValueAtTime(v, T); };
    x = Math.max(0, Math.min(1, x)); let sum = 0;
    this.v.forEach((n) => {
      const q = n.o, f = Math.min(16000, schichtTon(q, x)), lv = schichtPegel(q, x), base = lv * (q.typ === "square" ? 0.5 : q.typ === "sawtooth" ? 0.65 : q.typ === "noise" ? 1.5 : EIGEN[q.typ] ? 1.5 : 1); sum += lv;
      if (n.bp) go(n.bp.frequency, f); else go(n.src.frequency, f * (TEILER[q.typ] || 1));
      if (q.fTyp === "aus") go(n.fl.frequency, 20000); else { go(n.fl.frequency, Math.min(18000, Math.max(30, f * q.fOrd))); go(n.fl.Q, q.fQ); }
      go(n.g.gain, base);
      if (n.l) { const lh = Math.max(0.05, q.lHzM == null ? q.lHz : q.lHz + (q.lHzM - q.lHz) * Math.pow(x, Math.max(0.2, q.kurve)));   /* v0.47: der LFO darf mit dem Schub schneller werden (Blattfolge) */
        if (n.lBuf) go(n.l.playbackRate, lh / 64); else go(n.l.frequency, lh); go(n.lg.gain, q.lZiel === "vol" ? base * Math.min(1, q.lTiefe) : q.lTiefe * (q.lZiel === "ton" ? 600 : 2400)); }
    });
    go(this.lp.frequency, Math.min(18000, s.cut + (s.cutMax - s.cut) * x)); go(this.lp.Q, s.q);
    const rev = Math.max(0, Math.min(1, o.rev || 0)), wind = Math.max(0, Math.min(1.2, o.wind || 0));
    go(this.rg.gain, an ? s.rev * rev * (0.4 + 0.9 * x) : 0); go(this.rlp.frequency, 500 + 1400 * x);
    go(this.wg.gain, 0);   /* Fahrtwind seit v0.14 aus (war viel zu laut bei Tempo), kommt später überarbeitet wieder */
    go(this.kab.frequency, o.dumpf ? o.dumpf.f : o.kabine ? 900 + 3000 * (1 - s.kabine) : o.lp || 20000);   /* lp = Entfernung (seit v0.15.2) */
    const lvl = an ? s.vol * (o.pegel == null ? 1 : o.pegel) * 0.6 * (0.45 + 0.55 * x) * (o.dumpf ? o.dumpf.k : o.kabine ? 1 - s.kabine * 0.5 : 1) / Math.max(1, Math.sqrt(sum)) : 0;
    go(this.out.gain, lvl);
  }
  stop() {
    const c = this.ctx, T = c.currentTime; try { this.out.gain.setTargetAtTime(0, T, 0.05); this.wg.gain.setTargetAtTime(0, T, 0.05); } catch (e) { }
    setTimeout(() => { try { this.v.forEach((n) => { n.src.stop(); if (n.l) n.l.stop(); }); this.wn.stop(); this.rn.stop(); this.comp.disconnect(); } catch (e) { } }, 300);
  }
}

/* Hochlaufen als WAV: Leerlauf → 100 % (mit der Hochlaufzeit) → halten → zurück in den Leerlauf */
export function renderJetWav(snd, spool, sek) {
  const L = sek || 10, sr = 44100, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return Promise.reject();
  const c = new OC(1, sr * L, sr), j = new JetSound(snd, c), sp = Math.max(0.5, spool || 4);
  let x = 0; for (let i = 0; i <= L * 60; i++) { const tt = i / 60, want = tt < 1 ? 0 : tt < L * 0.6 ? 1 : 0; x += Math.max(-1 / 60 / (sp * 0.7), Math.min(1 / 60 / sp, want - x)); j.set(x, true, {}, tt, 0); }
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
