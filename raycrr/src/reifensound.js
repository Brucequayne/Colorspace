// ===== reifensound.js · Reifen-Quietschen beim Blockieren (seit Raycrr v0.21.2) =====
// Noahs Sounds: raycrr/sounds/reifenbremsen.wav (allgemein, läuft solange Räder blockieren) und reifenbremsen_2.wav
// (Vollbremsung geradeaus kurz vor dem Stillstand, einmal). Lautstärke der Dateien unverändert; leiser wird es nur bei wenig Tempo.
// Regeln (Noah):
//  · Bremse: erst nach 0,3 s gehaltener VOLLbremsung (über 90 %, Controller bis 90 % = kein Quietschen) und nur, wenn Räder wirklich blockieren
//  · Autos mit ABS quietschen beim Bremsen nie (ABS lässt die Räder nicht blockieren)
//  · Handbremse: blockiert die Hinterräder auch mit ABS → quietscht ebenfalls, auch erst nach 0,3 s
// Datei 1: Anlauf 0 … LOOP_A, danach wird LOOP_A … LOOP_B nahtlos wiederholt (Übergang vorberechnet), beim Lösen kurz ausgeblendet.
// Datei 2: startet, wenn das Auto in ≈ STOP_T Sekunden steht (aus der aktuellen Verzögerung), Datei 1 wird dabei ausgeblendet.

const LOOP_A = 0.6, LOOP_B = 2.8, XF = 0.3;   // Sekunden in reifenbremsen.wav
const STOP_T = 1.55;                           // hörbare Länge von reifenbremsen_2.wav (endet bei ≈ 1,6 s)
const VOLL = 0.9, WARTE = 0.3;                 // Vollbremsung ab 90 %, Quietschen erst nach 0,3 s
const RUTSCH = 0.2;                            // Schlupf ab dem ein Rad über den Haftpunkt hinaus ist (Reifenmodell: Haftgrenze bei ≈ 0,13) = „blockiert“
let BUF = null, LADEN = null;

function laden(ctx, stamp) {
  if (LADEN) return LADEN;
  const hol = (n) => fetch("raycrr/sounds/" + n + (stamp ? "?v=" + stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((a) => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no)));
  LADEN = Promise.all([hol("reifenbremsen.wav"), hol("reifenbremsen_2.wav")]).then((b) => { BUF = { r1: schleife(ctx, b[0]), r2: b[1] }; return BUF; }).catch(() => null);
  return LADEN;
}
// Datei 1 bis LOOP_B kopieren; die letzten XF Sekunden werden in das Stück vor LOOP_A übergeblendet → Sprung LOOP_B → LOOP_A ohne Knacken
function schleife(ctx, src) {
  const sr = src.sampleRate, A = Math.round(LOOP_A * sr), B = Math.min(src.length, Math.round(LOOP_B * sr)), X = Math.min(Math.round(XF * sr), A);
  const out = ctx.createBuffer(src.numberOfChannels, B, sr);
  for (let ch = 0; ch < src.numberOfChannels; ch++) {
    const s = src.getChannelData(ch), o = out.getChannelData(ch); o.set(s.subarray(0, B));
    for (let i = 0; i < X; i++) { const t = i / X; o[B - X + i] = s[B - X + i] * Math.cos(t * Math.PI / 2) + s[A - X + i] * Math.sin(t * Math.PI / 2); }
  }
  return { buf: out, a: A / sr, b: B / sr };
}

export class ReifenSound {
  constructor(ctx, stamp) {
    this.ctx = ctx; this.on = !!ctx; if (!ctx) return; laden(ctx, stamp);
    this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(ctx.destination);
    this.tB = 0; this.tH = 0; this.src = null; this.g = null; this.zwei = false; this.vAlt = null; this.dec = 0;
  }
  // inp = Fahrbefehle dieses Bilds (brake 0 … 1, hand), laut = darf klingen (nicht pausiert, nicht stumm)
  update(dt, car, inp, laut) {
    if (!this.on || !BUF) return;
    if (dt <= 0) { this.aus(0.05); return; }
    const d = car.def, v = Math.abs(car.fwdSpeed()), voll = (inp.brake || 0) > VOLL && !(car.gear === -1 && !car.manual);
    this.tB = voll ? this.tB + dt : 0; this.tH = inp.hand ? this.tH + dt : 0;
    // Verzögerung (m/s²), geglättet – daraus die Zeit bis zum Stillstand
    if (this.vAlt != null) { const a = (this.vAlt - v) / dt; this.dec += (a - this.dec) * (1 - Math.exp(-dt / 0.12)); } this.vAlt = v;
    let vorn = 0, hinten = 0;
    car.wh.forEach((w) => { if (w.contact && w.sr < -RUTSCH) { if (w.front) vorn++; else hinten++; } });
    const bremse = this.tB >= WARTE && !d.abs && vorn + hinten > 0, hand = this.tH >= WARTE && hinten > 0;
    const will = laut && v > 1.2 && (bremse || hand);
    if (!will) { this.aus(this.zwei ? 0.25 : 0.07); if (v > 6 || !voll) this.zwei = false; return; }
    const ctx = this.ctx, jetzt = ctx.currentTime, k = Math.min(1, Math.max(0.3, v / 22)), n = (vorn + hinten) / 4, pegel = k * (0.75 + 0.25 * n);
    const rate = 0.88 + 0.2 * Math.min(1, v / 30);
    // kurz vor dem Stillstand bei Vollbremsung geradeaus: einmal Datei 2
    const gerade = Math.abs(car.steerA || 0) < 0.07 && Math.abs(car.w ? car.w.y : 0) < 0.3;
    if (!this.zwei && bremse && gerade && this.dec > 2 && v / this.dec <= STOP_T) {
      this.zwei = true;
      const s2 = ctx.createBufferSource(), g2 = ctx.createGain(); s2.buffer = BUF.r2; g2.gain.value = Math.max(0.6, pegel); s2.connect(g2); g2.connect(this.out); s2.start(jetzt);
      s2.onended = () => { try { g2.disconnect(); } catch (e) {} };
      this.aus(0.25); return;
    }
    if (this.zwei) return;   // Datei 2 läuft, Datei 1 bleibt aus
    if (!this.src) {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = BUF.r1.buf; s.loop = true; s.loopStart = BUF.r1.a; s.loopEnd = BUF.r1.b;
      g.gain.setValueAtTime(0, jetzt); g.gain.linearRampToValueAtTime(pegel, jetzt + 0.04); s.connect(g); g.connect(this.out); s.playbackRate.value = rate; s.start(jetzt);
      this.src = s; this.g = g;
    } else { this.g.gain.setTargetAtTime(pegel, jetzt, 0.06); this.src.playbackRate.setTargetAtTime(rate, jetzt, 0.08); }
  }
  aus(fade) {
    if (!this.src) return; const s = this.src, g = this.g, t = this.ctx.currentTime; this.src = null; this.g = null;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade);
    try { s.stop(t + fade + 0.02); } catch (e) {} s.onended = () => { try { g.disconnect(); } catch (e) {} };
  }
  stop() { if (!this.on) return; this.aus(0.03); try { this.out.disconnect(); } catch (e) {} this.on = false; }
}
