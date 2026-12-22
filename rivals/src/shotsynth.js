// ===== shotsynth.js · Schuss-Synthesizer (seit v0.21) =====
// Ein Schuss besteht aus Schichten, die zusammen durch Sättigung, Hoch-/Tiefpass und Lautstärke laufen:
//   Knall   – sehr kurzes, helles Rauschen (der „Crack“)
//   Körper  – gefiltertes Rauschen mit Filterfahrt (die Explosion)
//   Bass    – Oszillator mit Tonhöhen-Fall (der Druck/„Thump“)
//   Mechanik– kurze Resonanz-Klicks nach dem Schuss (Verschluss, Hülse)
//   Hall    – Rauschfahne mit Tiefpass (Raum)
//   Echo    – Verzögerung mit Rückkopplung (Reflexion)
// Ein Sound ist ein flaches Objekt (Format "rivals-sound"); gespeichert an der Waffe (w.sound) oder als eigene Datei.
import { clamp } from "riv/core.js";

export const SOUND_FORMAT = "rivals-sound";
// Regler: [Schlüssel, Gruppe, Name (de, en), min, max, Schritt, Einheit, log?]
export const SHOT_PARAMS = [
  ["vol", "all", ["Lautstärke", "Volume"], 0, 1.5, 0.01, ""],
  ["pitch", "all", ["Tonhöhe", "Pitch"], 0.5, 2, 0.01, "×"],
  ["vary", "all", ["Variation je Schuss", "Variation per shot"], 0, 20, 0.5, "%"],
  ["drive", "all", ["Sättigung", "Drive"], 0, 1, 0.01, ""],
  ["low", "all", ["Low Cut", "Low cut"], 20, 800, 1, "Hz", 1],
  ["high", "all", ["High Cut", "High cut"], 1000, 20000, 10, "Hz", 1],
  ["crLvl", "crack", ["Pegel", "Level"], 0, 1.5, 0.01, ""],
  ["crDec", "crack", ["Abklingen", "Decay"], 1, 60, 0.5, "ms"],
  ["crFreq", "crack", ["Frequenz", "Frequency"], 800, 14000, 10, "Hz", 1],
  ["crQ", "crack", ["Resonanz", "Resonance"], 0.3, 8, 0.1, ""],
  ["boLvl", "body", ["Pegel", "Level"], 0, 1.5, 0.01, ""],
  ["boAtt", "body", ["Anschlag", "Attack"], 0, 15, 0.1, "ms"],
  ["boDec", "body", ["Abklingen", "Decay"], 15, 600, 1, "ms"],
  ["boF0", "body", ["Filter Start", "Filter start"], 300, 16000, 10, "Hz", 1],
  ["boF1", "body", ["Filter Ende", "Filter end"], 80, 8000, 10, "Hz", 1],
  ["boQ", "body", ["Resonanz", "Resonance"], 0.2, 10, 0.1, ""],
  ["baLvl", "bass", ["Pegel", "Level"], 0, 1.5, 0.01, ""],
  ["baF0", "bass", ["Ton Start", "Pitch start"], 30, 500, 1, "Hz", 1],
  ["baF1", "bass", ["Ton Ende", "Pitch end"], 20, 250, 1, "Hz", 1],
  ["baDec", "bass", ["Abklingen", "Decay"], 15, 600, 1, "ms"],
  ["meLvl", "mech", ["Pegel", "Level"], 0, 1.5, 0.01, ""],
  ["meDel", "mech", ["Verzögerung", "Delay"], 0, 200, 1, "ms"],
  ["meDec", "mech", ["Abklingen", "Decay"], 2, 60, 0.5, "ms"],
  ["meFreq", "mech", ["Frequenz", "Frequency"], 400, 9000, 10, "Hz", 1],
  ["meQ", "mech", ["Resonanz", "Resonance"], 1, 30, 0.5, ""],
  ["meN", "mech", ["Klicks", "Clicks"], 1, 4, 1, ""],
  ["meGap", "mech", ["Abstand", "Gap"], 4, 80, 1, "ms"],
  ["taLvl", "tail", ["Pegel", "Level"], 0, 1.5, 0.01, ""],
  ["taPre", "tail", ["Vorverzögerung", "Pre-delay"], 0, 100, 1, "ms"],
  ["taDec", "tail", ["Länge", "Length"], 80, 3000, 10, "ms"],
  ["taLp", "tail", ["Tiefpass", "Low pass"], 200, 10000, 10, "Hz", 1],
  ["ecLvl", "echo", ["Pegel", "Level"], 0, 1, 0.01, ""],
  ["ecTime", "echo", ["Zeit", "Time"], 40, 700, 1, "ms"],
  ["ecFb", "echo", ["Rückkopplung", "Feedback"], 0, 0.75, 0.01, ""],
  ["ecLp", "echo", ["Tiefpass", "Low pass"], 300, 10000, 10, "Hz", 1]
];
export const SHOT_GROUPS = [["all", ["Gesamt", "Master"]], ["crack", ["Knall", "Crack"]], ["body", ["Körper", "Body"]], ["bass", ["Bass", "Bass"]], ["mech", ["Mechanik", "Mechanics"]], ["tail", ["Hall", "Tail"]], ["echo", ["Echo", "Echo"]]];

const BASE = {
  format: SOUND_FORMAT, v: 1, name: "Sound", on: { crack: 1, body: 1, bass: 1, mech: 1, tail: 1, echo: 0 }, bodyType: "lowpass", bassWave: "triangle",
  vol: 0.9, pitch: 1, vary: 5, drive: 0.35, low: 45, high: 15000,
  crLvl: 0.7, crDec: 8, crFreq: 5200, crQ: 0.8,
  boLvl: 1, boAtt: 1, boDec: 140, boF0: 7000, boF1: 900, boQ: 0.9,
  baLvl: 0.8, baF0: 160, baF1: 48, baDec: 150,
  meLvl: 0.25, meDel: 45, meDec: 10, meFreq: 2600, meQ: 9, meN: 2, meGap: 22,
  taLvl: 0.35, taPre: 18, taDec: 700, taLp: 2200,
  ecLvl: 0.25, ecTime: 260, ecFb: 0.3, ecLp: 2500
};
export const SHOT_PRESETS = {
  pistol: Object.assign({}, BASE, { name: "Pistole" }),
  smg: Object.assign({}, BASE, { name: "MP", pitch: 1.12, crLvl: 0.6, crDec: 6, boDec: 95, boF0: 8500, boF1: 1300, baF0: 190, baF1: 60, baDec: 100, baLvl: 0.6, meDel: 30, meLvl: 0.2, taLvl: 0.28, taDec: 520 }),
  rifle: Object.assign({}, BASE, { name: "Sturmgewehr", pitch: 0.95, drive: 0.5, crLvl: 1, crDec: 5, crFreq: 6500, boDec: 190, boF0: 9500, boF1: 700, baLvl: 1, baF0: 140, baF1: 40, baDec: 200, taLvl: 0.5, taDec: 1100, on: Object.assign({}, BASE.on, { echo: 1 }) }),
  shotgun: Object.assign({}, BASE, { name: "Schrotflinte", pitch: 0.8, drive: 0.6, crLvl: 0.5, boLvl: 1.3, boDec: 320, boF0: 5000, boF1: 400, boQ: 0.7, baLvl: 1.2, baF0: 110, baF1: 32, baDec: 300, meDel: 160, meLvl: 0.5, meN: 2, meGap: 60, meFreq: 1500, taLvl: 0.6, taDec: 1500, on: Object.assign({}, BASE.on, { echo: 1 }) }),
  silenced: Object.assign({}, BASE, { name: "Schalldämpfer", vol: 0.7, drive: 0.1, crLvl: 0.15, crFreq: 2500, boLvl: 0.8, boDec: 70, boF0: 2400, boF1: 500, boQ: 1.6, baLvl: 0.35, baF0: 120, baDec: 80, meLvl: 0.6, meDel: 15, meFreq: 3500, taLvl: 0.12, taDec: 300, high: 9000 })
};
export function defaultSound(w) { return Object.assign({}, SHOT_PRESETS[w && w.cls === "smg" ? "smg" : "pistol"]); }
export function soundOf(w) { return w && w.sound && w.sound.format === SOUND_FORMAT ? Object.assign({}, BASE, w.sound, { on: Object.assign({}, BASE.on, w.sound.on || {}) }) : defaultSound(w); }
export function cleanSound(s) { const o = { format: SOUND_FORMAT, v: 1, name: String(s.name || "Sound").slice(0, 40), on: {}, bodyType: s.bodyType === "bandpass" ? "bandpass" : "lowpass", bassWave: ["sine", "triangle", "square", "sawtooth"].includes(s.bassWave) ? s.bassWave : "triangle" };
  SHOT_GROUPS.forEach(([g]) => { if (g !== "all") o.on[g] = s.on && s.on[g] ? 1 : 0; });
  SHOT_PARAMS.forEach(([k, , , a, b]) => { const v = +s[k]; o[k] = isFinite(v) ? clamp(v, a, b) : BASE[k]; }); return o; }
// Länge in Sekunden (für Offline-Rendern und Aufräumen)
export function soundLen(P) { let L = 0.08; const on = P.on || {};
  if (on.crack) L = Math.max(L, P.crDec / 1000 * 6); if (on.body) L = Math.max(L, (P.boAtt + P.boDec * 5) / 1000); if (on.bass) L = Math.max(L, P.baDec / 1000 * 5);
  if (on.mech) L = Math.max(L, (P.meDel + P.meGap * P.meN + P.meDec * 6) / 1000); if (on.tail) L = Math.max(L, (P.taPre + P.taDec * 1.2) / 1000);
  if (on.echo) L = Math.max(L, P.ecTime / 1000 * Math.min(12, 1 + Math.log(0.01) / Math.log(Math.max(0.05, P.ecFb)))); return Math.min(6, L + 0.05); }

const NOISE = new WeakMap();
function noiseBuf(c) { let b = NOISE.get(c); if (b) return b; const n = c.sampleRate * 3; b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; NOISE.set(c, b); return b; }
function curve(k) { const n = 1024, a = new Float32Array(n), d = 1 + k * 30; for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; a[i] = Math.tanh(x * d) / Math.tanh(d); } return a; }
const EXP = (g, v0, t0, dur) => { g.setValueAtTime(Math.max(1e-4, v0), t0); g.exponentialRampToValueAtTime(1e-4, t0 + Math.max(0.002, dur)); };

// Einen Schuss auf einem AudioContext (live oder offline) abspielen. o: { v: Lautstärke, pan: −1..1, dist: Entfernung in m, t: Startzeit }
export function playShot(c, dest, P, o) {
  o = o || {}; P = P.format ? P : soundOf({ sound: P });
  const t = o.t != null ? o.t : c.currentTime + 0.005, on = P.on || {}, pk = P.pitch * (1 + (Math.random() * 2 - 1) * P.vary / 100), nb = noiseBuf(c), nodes = [];
  const N = (x) => { nodes.push(x); return x; };
  const bus = N(c.createGain());
  const noise = (dur) => { const s = N(c.createBufferSource()); s.buffer = nb; s.start(t, Math.random() * 2, dur + 0.05); return s; };
  const filt = (type, f, q) => { const b = N(c.createBiquadFilter()); b.type = type; b.frequency.value = clamp(f, 20, c.sampleRate * 0.45); b.Q.value = q == null ? 0.707 : q; return b; };
  if (on.crack && P.crLvl > 0) { const d = P.crDec / 1000, s = noise(d * 6), f = filt("bandpass", P.crFreq * pk, P.crQ), g = N(c.createGain()); EXP(g.gain, P.crLvl * 1.4, t, d * 5); s.connect(f); f.connect(g); g.connect(bus); }
  if (on.body && P.boLvl > 0) {
    const a = P.boAtt / 1000, d = P.boDec / 1000, s = noise(a + d * 5), f = filt(P.bodyType, P.boF0 * pk, P.boQ), g = N(c.createGain());
    f.frequency.setValueAtTime(clamp(P.boF0 * pk, 20, 20000), t); f.frequency.exponentialRampToValueAtTime(clamp(P.boF1 * pk, 20, 20000), t + a + d * 2);
    g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(P.boLvl, t + a + 0.0005); g.gain.exponentialRampToValueAtTime(1e-4, t + a + d * 5); s.connect(f); f.connect(g); g.connect(bus);
  }
  if (on.bass && P.baLvl > 0) {
    const d = P.baDec / 1000, os = N(c.createOscillator()), g = N(c.createGain()); os.type = P.bassWave || "triangle";
    os.frequency.setValueAtTime(P.baF0 * pk, t); os.frequency.exponentialRampToValueAtTime(Math.max(10, P.baF1 * pk), t + d * 1.5);
    EXP(g.gain, P.baLvl, t, d * 5); os.connect(g); g.connect(bus); os.start(t); os.stop(t + d * 5 + 0.05);
  }
  if (on.mech && P.meLvl > 0) for (let i = 0; i < P.meN; i++) {
    const t0 = t + (P.meDel + i * P.meGap) / 1000, d = P.meDec / 1000, s = N(c.createBufferSource()); s.buffer = nb; s.start(t0, Math.random() * 2, d * 6 + 0.02);
    const f = filt("bandpass", P.meFreq * pk * (1 + i * 0.13), P.meQ), g = N(c.createGain()); EXP(g.gain, P.meLvl * 3 * (i ? 0.7 : 1), t0, d * 5); s.connect(f); f.connect(g); g.connect(bus);
  }
  if (on.tail && P.taLvl > 0) {
    const t0 = t + P.taPre / 1000, d = P.taDec / 1000, s = N(c.createBufferSource()); s.buffer = nb; s.start(t0, Math.random() * 2, d * 1.3 + 0.05);
    const f = filt("lowpass", P.taLp, 0.5), g = N(c.createGain()); g.gain.setValueAtTime(1e-4, t0); g.gain.linearRampToValueAtTime(P.taLvl * 0.5, t0 + 0.01); g.gain.exponentialRampToValueAtTime(1e-4, t0 + d * 1.2);
    s.connect(f); f.connect(g); g.connect(bus);
  }
  // Sättigung → Low/High Cut → Entfernung → Lautstärke → Panorama
  const ws = N(c.createWaveShaper()); ws.curve = curve(P.drive); ws.oversample = "2x";
  const pre = N(c.createGain()); pre.gain.value = 0.9 / (1 + P.drive * 1.5);
  const lc = filt("highpass", P.low), hc = filt("lowpass", P.high), dl = filt("lowpass", 20000 / (1 + (o.dist || 0) / 18)), out = N(c.createGain());
  out.gain.value = P.vol * (o.v == null ? 1 : o.v);
  bus.connect(pre); pre.connect(ws); ws.connect(lc); lc.connect(hc); hc.connect(dl); dl.connect(out);
  let last = out;
  if (o.pan != null && c.createStereoPanner) { const p = N(c.createStereoPanner()); p.pan.value = clamp(o.pan, -1, 1); out.connect(p); last = p; }
  last.connect(dest);
  if (on.echo && P.ecLvl > 0) {
    const de = N(c.createDelay(1)), fb = N(c.createGain()), lp = filt("lowpass", P.ecLp, 0.5), eg = N(c.createGain());
    de.delayTime.value = P.ecTime / 1000; fb.gain.value = P.ecFb; eg.gain.value = P.ecLvl;
    last.connect(de); de.connect(lp); lp.connect(fb); fb.connect(de); lp.connect(eg); eg.connect(dest);
  }
  // Live: Knoten nach dem Ausklingen trennen (die Echo-Schleife hält sie sonst am Leben)
  if (c instanceof AudioContext) setTimeout(() => nodes.forEach((n) => { try { n.disconnect(); } catch (e) {} }), soundLen(P) * 1000 + 400);
  return soundLen(P);
}

// Offline rendern (für Wellenform und WAV-Export)
export async function renderShot(P, rate) {
  rate = rate || 48000; P = Object.assign({}, P, { vary: 0 });
  const len = soundLen(P), c = new OfflineAudioContext(2, Math.ceil(len * rate), rate);
  playShot(c, c.destination, P, { t: 0 }); return c.startRendering();
}
export function wavBlob(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, dv = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const W = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  W(0, "RIFF"); dv.setUint32(4, 36 + n * ch * 2, true); W(8, "WAVE"); W(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); W(36, "data"); dv.setUint32(40, n * ch * 2, true);
  const d = []; for (let c = 0; c < ch; c++) d.push(buf.getChannelData(c));
  let peak = 0; d.forEach((a) => { for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(a[i])); }); const k = peak > 0.98 ? 0.98 / peak : 1;
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { dv.setInt16(o, clamp(d[c][i] * k, -1, 1) * 32767, true); o += 2; }
  return new Blob([dv], { type: "audio/wav" });
}
