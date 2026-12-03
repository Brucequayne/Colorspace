// ===== carsound.js · Reiter „Sound“ im Auto-Ersteller (seit v0.31) =====
// Presets, allgemeine Klang-Regler, beliebig viele Oszillatoren (je Typ, Ordnung, Lautstärke, Peak-Drehzahl, Breite, Gas-Abhängigkeit, Verstimmung).
// Vorhören: Abspielen mit Drehzahl-/Gas-Regler, „Hochdrehen“ oder W/Leertaste halten = Gas geben. Export als WAV (Hochdrehen).
// Der Klang selbst kommt aus motorsound.js und läuft beim Fahren live mit.
import { t, L2, tl, addTexts, esc, clamp } from "rc/core.js";
import { MotorSound, audioCtx, PRESETS, PRESET_IDS, ausPreset, presetFuer, sndOf, oscPegel, renderWav, worklet, normOsc } from "rc/motorsound.js";

addTexts({
  snPlay: L2("▶ Abspielen", "▶ Play"), snStop: L2("■ Stopp", "■ Stop"), snRev: L2("Hochdrehen", "Rev up"), snWav: L2("Als WAV speichern", "Save as WAV"),
  snHold: L2("W oder Leertaste halten = Gas geben", "Hold W or Space = throttle"),
  snRpm: L2("Drehzahl", "RPM"), snGas: L2("Gas", "Throttle"), snPre: L2("Presets", "Presets"), snAuto: L2("Automatisch (passend zum Motor)", "Automatic (matches the engine)"),
  snAutoOn: L2("Aktuell automatisch: {p}. Sobald du etwas änderst, gehört der Sound fest zu diesem Auto.", "Currently automatic: {p}. As soon as you change something the sound belongs to this car."),
  snGen: L2("Allgemein", "General"), snVol: L2("Lautstärke", "Volume"), snCyl: L2("Zylinder (Grundton = Zündfrequenz)", "Cylinders (base tone = firing frequency)"),
  snRauh: L2("Unruhe (Blubbern im Leerlauf)", "Roughness (idle burble)"), snPuls: L2("Zündpulse", "Firing pulses"), snVerz: L2("Verzerrung", "Distortion"),
  snCut: L2("Filter (Helligkeit)", "Filter (brightness)"), snCutGas: L2("Filter öffnet mit Gas", "Filter opens with throttle"), snQ: L2("Resonanz", "Resonance"),
  snOscs: L2("Oszillatoren", "Oscillators"), snAdd: L2("+ Oszillator", "+ Oscillator"), snDel: L2("Entfernen", "Remove"),
  snOrd: L2("Ordnung (× Grundton)", "Order (× base tone)"), snOVol: L2("Lautstärke", "Volume"), snPeak: L2("Am lautesten bei", "Loudest at"), snBreite: L2("Breite (±)", "Width (±)"),
  snOGas: L2("Nur bei Gas (0 = immer)", "Throttle only (0 = always)"), snDet: L2("Verstimmung", "Detune"),
  snCurve: L2("Lautstärke jedes Oszillators über der Drehzahl (Vollgas). Strich = aktuelle Drehzahl.", "Volume of each oscillator over RPM (full throttle). Line = current RPM."),
  snWavOk: L2("WAV gespeichert", "WAV saved"), snNoAudio: L2("Dein Browser kann hier keinen Ton abspielen.", "Your browser can't play audio here."),
  snZuend: L2("Verbrennung", "Combustion"), snHaerte: L2("Härte (kurzer, harter Knall ↔ weicher Stoß)", "Hardness (short hard bang ↔ soft thump)"), snUnreg: L2("Unregelmäßigkeit (Zündungen ungleich)", "Irregularity (uneven firing)"),
  snFil: L2("Filter", "Filter"), snFTyp: L2("Filter-Art", "Filter type"), snFOrd: L2("Grenze (× Tonhöhe des Oszillators)", "Cutoff (× oscillator pitch)"), snFQ: L2("Resonanz", "Resonance"),
  snLfo: L2("LFO", "LFO"), snLTyp: L2("Form", "Shape"), snLZiel: L2("Wirkt auf", "Affects"), snLHz: L2("Geschwindigkeit", "Speed"), snLDz: L2("Geschwindigkeit folgt Drehzahl", "Speed follows RPM"),
  snLTiefe: L2("Stärke", "Depth"), snLGas: L2("Stärke durch Gas (− weniger · + mehr)", "Depth by throttle (− less · + more)"), snLRpm: L2("Stärke durch Drehzahl (− weniger · + mehr)", "Depth by RPM (− less · + more)"),
  snAus: L2("Auspuff und Schub", "Exhaust and overrun"), snAusL: L2("Auspuff-Länge (Klangfarbe des Rohrs)", "Exhaust length (pipe colour)"), snAusR: L2("Auspuff-Resonanz", "Exhaust resonance"), snAusMix: L2("Auspuff-Anteil", "Exhaust amount"),
  snKnall: L2("Schubknallen (Gas weg bei hoher Drehzahl)", "Overrun pops (lift off at high RPM)"),
  snBake: L2("Der Sound läuft beim Fahren live mit und wird mit dem Auto gespeichert und exportiert. Die WAV ist nur zum Anhören oder Weitergeben.", "The sound runs live while driving and is saved and exported with the car. The WAV is just for listening or sharing."),
});
const TYPEN = [["sine", L2("Sinus", "Sine")], ["triangle", L2("Dreieck", "Triangle")], ["sawtooth", L2("Säge", "Saw")], ["square", L2("Rechteck", "Square")], ["noise", L2("Rauschen", "Noise")], ["zuend", L2("Verbrennung", "Combustion")]];
const FTYP = [["aus", L2("Aus", "Off")], ["lowpass", L2("Tiefpass", "Low-pass")], ["highpass", L2("Hochpass", "High-pass")], ["bandpass", L2("Bandpass", "Band-pass")]];
const LTYP = [["aus", L2("Aus", "Off")], ["sine", L2("Sinus", "Sine")], ["triangle", L2("Dreieck", "Triangle")], ["square", L2("Rechteck", "Square")], ["zufall", L2("Zufall", "Random")], ["zufallw", L2("Zufall weich", "Smooth random")]];
const LZIEL = [["vol", L2("Lautstärke", "Volume")], ["ton", L2("Tonhöhe", "Pitch")], ["filter", L2("Filter", "Filter")]];
const AUS = [["ausL", "snAusL", 0.3, 4, 0.05, " m"], ["ausR", "snAusR", 0, 0.9, 0.01, ""], ["ausMix", "snAusMix", 0, 1, 0.01, ""], ["knall", "snKnall", 0, 1, 0.01, ""]];
const FARB = ["#ED6A5E", "#62929E", "#C6C5B9", "#E8A04A", "#7FC8D4", "#B58BD6", "#8FC27A", "#E07BA8"];
const GEN = [["vol", "snVol", 0, 1.5, 0.01, ""], ["cyl", "snCyl", 1, 12, 1, ""], ["rauh", "snRauh", 0, 1, 0.01, ""], ["puls", "snPuls", 0, 1, 0.01, ""], ["verz", "snVerz", 0, 1, 0.01, ""], ["cut", "snCut", 200, 6000, 50, " Hz"], ["cutGas", "snCutGas", 0, 4, 0.05, ""], ["q", "snQ", 0.3, 8, 0.1, ""]];
const BAU = { typ: 1, det: 1, verz: 1, fTyp: 1, lTyp: 1, lZiel: 1 };   // Änderungen, bei denen der Klang-Graph neu gebaut wird

export class SoundTab {
  constructor(ed) {
    this.ed = ed; this.play = false; this.rpm = 0; this.load = 0; this.gasKey = false; this.sweep = -1; this.ms = null; this.offen = {};
    this.onKU = (e) => { if (e.code === "KeyW" || e.code === "Space" || e.code === "ArrowUp") this.gasKey = false; };
    window.addEventListener("keyup", this.onKU);
  }
  get d() { return this.ed.d; }
  um() { return this.ed.app.lang === "en" ? " rpm" : " U/min"; }
  get s() { return sndOf(this.d); }
  eigen() { const d = this.d; if (!d.snd) d.snd = JSON.parse(JSON.stringify(sndOf(d))); return d.snd; }   /* ab der ersten Änderung gehört der Sound fest zum Auto */
  fmt(v, st) { return this.ed.fmt(v, st); }
  html() {
    const d = this.d, s = this.s, red = d.engine.red, idle = d.engine.idle; if (this.rpm < idle) this.rpm = idle;
    const sl = (k, lab, mn, mx, st, v, u, oi) => '<label class="rc-row"><span>' + t(lab) + ' <em data-snv="' + (oi == null ? "" : oi + ".") + k + '">' + this.fmt(v, st) + u + '</em></span><input type="range" data-u="' + esc(u) + '" data-sn="' + k + '"' + (oi == null ? "" : ' data-oi="' + oi + '"') + ' min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '"></label>';
    let h = '<div class="rc-snplay"><div class="rc-btns"><button data-sna="play" class="rc-pri">' + t(this.play ? "snStop" : "snPlay") + '</button><button data-sna="rev">' + t("snRev") + '</button><button data-sna="wav">' + t("snWav") + "</button></div>" +
      '<p class="rc-dim">' + t("snHold") + "</p>" +
      sl("rpm", "snRpm", idle, red, 10, Math.round(this.rpm), this.um()) + sl("load", "snGas", 0, 1, 0.01, this.load, "") +
      '<canvas class="rc-sncv" width="620" height="260"></canvas><p class="rc-dim">' + t("snCurve") + "</p></div>";
    h += "<h4>" + t("snPre") + '</h4><div class="rc-sngrid">' + PRESET_IDS.map((id) => '<button data-snp="' + id + '" aria-pressed="' + (!!d.snd && s.preset === id) + '">' + esc(PRESETS[id].n[this.ed.app.lang === "en" ? 1 : 0]) + "</button>").join("") +
      '<button class="rc-cbwide" data-snp="auto" aria-pressed="' + !d.snd + '">' + t("snAuto") + "</button></div>" +
      (d.snd ? "" : '<p class="rc-dim">' + t("snAutoOn").replace("{p}", esc(PRESETS[presetFuer(d)].n[this.ed.app.lang === "en" ? 1 : 0])) + "</p>");
    h += "<h4>" + t("snGen") + "</h4>" + GEN.map((q) => sl(q[0], q[1], q[2], q[3], q[4], s[q[0]], q[5])).join("");
    h += "<h4>" + t("snAus") + "</h4>" + AUS.map((q) => sl(q[0], q[1], q[2], q[3], q[4], s[q[0]], q[5])).join("");
    const seg = (key, opts, cur, i) => '<div class="rc-seg">' + opts.map((ty) => '<button data-sns="' + key + '" data-v="' + ty[0] + '" data-oi="' + i + '" aria-pressed="' + (cur === ty[0]) + '">' + esc(tl(ty[1])) + "</button>").join("") + "</div>";
    const det = (id, lab, inner) => '<details class="rc-sndet" data-snd="' + id + '"' + (this.offen[id] ? " open" : "") + "><summary>" + lab + "</summary>" + inner + "</details>";
    h += "<h4>" + t("snOscs") + "</h4>" + s.osc.map((o, i) => '<div class="rc-snosc" style="border-left-color:' + FARB[i % FARB.length] + '">' + seg("typ", TYPEN, o.typ, i) +
      sl("ord", "snOrd", 0.25, 16, 0.25, o.ord, "×", i) + sl("vol", "snOVol", 0, 1, 0.01, o.vol, "", i) + sl("peak", "snPeak", 0, Math.round(red * 1.1 / 50) * 50, 50, o.peak, this.um(), i) +
      sl("breite", "snBreite", 100, red, 50, o.breite, this.um(), i) + sl("gas", "snOGas", 0, 1, 0.01, o.gas, "", i) + sl("det", "snDet", -50, 50, 1, o.det || 0, " ct", i) +
      (o.typ === "zuend" ? sl("haerte", "snHaerte", 0, 1, 0.01, o.haerte, "", i) + sl("unreg", "snUnreg", 0, 1, 0.01, o.unreg, "", i) : "") +
      det(i + "f", t("snFil") + (o.fTyp !== "aus" ? " · " + esc(tl(FTYP.find((x) => x[0] === o.fTyp)[1])) : ""), seg("fTyp", FTYP, o.fTyp, i) + (o.fTyp === "aus" ? "" : sl("fOrd", "snFOrd", 0.5, 16, 0.1, o.fOrd, "×", i) + sl("fQ", "snFQ", 0.3, 12, 0.1, o.fQ, "", i))) +
      det(i + "l", t("snLfo") + (o.lTyp !== "aus" ? " · " + esc(tl(LTYP.find((x) => x[0] === o.lTyp)[1])) + " → " + esc(tl(LZIEL.find((x) => x[0] === o.lZiel)[1])) : ""), seg("lTyp", LTYP, o.lTyp, i) + (o.lTyp === "aus" ? "" : seg("lZiel", LZIEL, o.lZiel, i) +
        sl("lHz", "snLHz", 0.1, 60, 0.1, o.lHz, " Hz", i) + sl("lDz", "snLDz", 0, 1, 0.01, o.lDz, "", i) + sl("lTiefe", "snLTiefe", 0, 1, 0.01, o.lTiefe, "", i) + sl("lGas", "snLGas", -1, 1, 0.01, o.lGas, "", i) + sl("lRpm", "snLRpm", -1, 1, 0.01, o.lRpm, "", i))) +
      '<button class="rc-dangerl" data-sna="del" data-oi="' + i + '">' + t("snDel") + "</button></div>").join("") +
      (s.osc.length < 8 ? '<button class="rc-cbwide" data-sna="add">' + t("snAdd") + "</button>" : "") + '<p class="rc-dim">' + t("snBake") + "</p>";
    return h;
  }
  nachPanel() { this.zeichne(); }
  neu() { if (this.ms) { this.ms.stop(); this.ms = null; } if (this.play) { const c = audioCtx(); if (!c) { this.play = false; this.ed.app.toast(t("snNoAudio")); return; } this.ms = new MotorSound(this.s, c); this.ms.red = this.d.engine.red; } }
  gespeichert(bau) { this.ed.speichern(); if (bau || (this.ms && this.ms.s !== this.s)) this.neu(); this.zeichne(); }
  click(e) {
    const p = e.target.closest("[data-snp]"); if (p) { const id = p.getAttribute("data-snp"); if (id === "auto") delete this.d.snd; else this.d.snd = ausPreset(id, this.d); this.gespeichert(true); this.ed.panel(); return true; }
    const ty = e.target.closest("[data-sns]"); if (ty) { const k = ty.getAttribute("data-sns"), i = +ty.getAttribute("data-oi"); this.eigen().osc[i][k] = ty.getAttribute("data-v"); if (k === "fTyp") this.offen[i + "f"] = true; if (k === "lTyp") this.offen[i + "l"] = true; this.gespeichert(true); this.ed.panel(); return true; }
    const sm = e.target.closest(".rc-sndet > summary"); if (sm) { const dd = sm.parentNode, id = dd.getAttribute("data-snd"); setTimeout(() => { this.offen[id] = dd.open; }, 0); return true; }
    const b = e.target.closest("[data-sna]"); if (!b) return false; const a = b.getAttribute("data-sna");
    if (a === "play") { this.play = !this.play; this.sweep = -1; this.neu(); this.ed.panel(); }
    else if (a === "rev") { if (!this.play) { this.play = true; this.neu(); this.ed.panel(); } this.sweep = 0; }
    else if (a === "wav") { renderWav(this.s, this.d).then((blob) => { const u = URL.createObjectURL(blob), ln = document.createElement("a"); ln.href = u; ln.download = "motor-" + (this.d.name || "auto").replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".wav"; ln.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); this.ed.app.toast(t("snWavOk")); }, () => this.ed.app.toast(t("snNoAudio"))); }
    else if (a === "add") { const s = this.eigen(), red = this.d.engine.red; s.osc.push(normOsc({ typ: "sawtooth", ord: 2, vol: 0.4, peak: Math.round(red * 0.6 / 50) * 50, breite: Math.round(red * 0.3 / 50) * 50, gas: 0.5, det: 0 })); this.gespeichert(true); this.ed.panel(); }
    else if (a === "del") { this.eigen().osc.splice(+b.getAttribute("data-oi"), 1); this.gespeichert(true); this.ed.panel(); }
    return true;
  }
  input(e) {
    const k = e.target.getAttribute("data-sn"); if (!k) return false; const v = +e.target.value, oi = e.target.getAttribute("data-oi");
    const em = this.ed.root.querySelector('[data-snv="' + (oi == null ? "" : oi + ".") + k + '"]'), q = GEN.find((x) => x[0] === k);
    if (k === "rpm") { this.rpm = v; this.sweep = -1; } else if (k === "load") { this.load = v; this.sweep = -1; }
    else if (oi != null) { this.eigen().osc[+oi][k] = v; this.gespeichert(!!BAU[k]); }
    else { this.eigen()[k] = v; this.gespeichert(!!BAU[k]); }
    if (em) em.textContent = this.fmt(v, +e.target.step) + (e.target.getAttribute("data-u") || "");
    return true;
  }
  key(e) { if (e.code === "KeyW" || e.code === "Space" || e.code === "ArrowUp") { if (!this.play) { this.play = true; this.neu(); this.ed.panel(); } this.gasKey = true; this.sweep = -1; return true; } return false; }
  update(dt) {
    const d = this.d, idle = d.engine.idle, red = d.engine.red; let anim = false;
    if (this.sweep >= 0) {   /* Hochdrehen: 0,5 s Leerlauf, 2,5 s hoch, kurz halten, 2 s runter */
      const u = (this.sweep += dt); anim = true;
      if (u < 0.5) { this.rpm = idle; this.load = 0.05; } else if (u < 3) { this.rpm = idle + (red - idle) * Math.pow((u - 0.5) / 2.5, 1.3); this.load = 1; }
      else if (u < 3.3) { this.rpm = red; this.load = 1; } else if (u < 5.3) { this.rpm = red - (red - idle) * (1 - Math.pow(1 - (u - 3.3) / 2, 2.2)); this.load = 0; } else { this.sweep = -1; this.rpm = idle; this.load = 0; }
    } else if (this.gasKey || this.wasGas) {   /* Gas geben per Taste: Drehzahl steigt mit Trägheit, fällt ohne Gas zurück */
      this.wasGas = this.gasKey; anim = true; this.load = this.gasKey ? 1 : 0;
      this.rpm = clamp(this.rpm + (this.gasKey ? (red - this.rpm) * 2.2 + 600 : -(this.rpm - idle) * 1.6 - 300) * dt, idle, red);
      if (!this.gasKey && this.rpm > idle + 30) this.wasGas = true;
    }
    if (this.ms) this.ms.set(this.rpm, this.load, true);
    if (anim) { this.zeichne(); const r = this.ed.root.querySelector('[data-sn="rpm"]'), l = this.ed.root.querySelector('[data-sn="load"]'); if (r) r.value = this.rpm; if (l) l.value = this.load; const em = this.ed.root.querySelector('[data-snv="rpm"]'); if (em) em.textContent = Math.round(this.rpm) + this.um(); const eg = this.ed.root.querySelector('[data-snv="load"]'); if (eg) eg.textContent = this.fmt(this.load, 0.01); }
  }
  zeichne() {
    const cv = this.ed.root.querySelector(".rc-sncv"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height, d = this.d, s = this.s, red = d.engine.red, mx = red * 1.1;
    g.fillStyle = "#1B1C1F"; g.fillRect(0, 0, W, H); g.strokeStyle = "#33363B"; g.lineWidth = 1; g.font = "18px system-ui"; g.fillStyle = "#7A7E85";
    for (let r = 1000; r < mx; r += 1000) { const x = r / mx * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H - 22); g.stroke(); if (r % 2000 === 0) g.fillText(r / 1000 + "k", x - 10, H - 4); }
    const top = Math.max(0.3, ...s.osc.map((o) => o.vol)) * 1.1, yy = (v) => H - 24 - v / top * (H - 34);
    g.fillStyle = "rgba(237,106,94,.12)"; g.fillRect(red / mx * W, 0, W - red / mx * W, H - 22);
    s.osc.forEach((o, i) => { g.strokeStyle = FARB[i % FARB.length]; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= W; x += 4) { const v = oscPegel(o, x / W * mx, 1); x ? g.lineTo(x, yy(v)) : g.moveTo(x, yy(v)); } g.stroke(); });
    const xr = this.rpm / mx * W; g.strokeStyle = "#F2F0EA"; g.lineWidth = 2; g.beginPath(); g.moveTo(xr, 0); g.lineTo(xr, H - 22); g.stroke();
  }
  stop() { this.play = false; this.sweep = -1; if (this.ms) { this.ms.stop(); this.ms = null; } }
  dispose() { this.stop(); window.removeEventListener("keyup", this.onKU); }
}
