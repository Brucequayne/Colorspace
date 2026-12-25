// ===== jetsoundtab.js · Reiter „Sound“ im Flugzeug-Ersteller: Triebwerk-Sound-Editor (seit v0.11, nach Raycrrs Reiter „Sound“) =====
// Presets, allgemeine Regler, bis zu 8 Schichten (Typ, Tonhöhe Leerlauf → 100 %, Lautstärke, am lautesten bei … % Schub, Breite, Filter, LFO).
// Vorhören: Abspielen mit Schub-Regler, „Hochlaufen“ (mit der Hochlaufzeit aus den Specs) oder W/Leertaste halten = Schub geben.
// Der Klang selbst kommt aus jetsound.js und läuft im Testflug live mit.
import { t, L2, tl, addTexts, esc, clamp } from "ef/core.js";
import { JetSound, audioCtx, JET_PRESETS, JET_IDS, istPropSound, jetPreset, jetOf, schichtPegel, renderJetWav, normJetOsc } from "ef/jetsound.js";

addTexts({
  jsPlay: L2("▶ Abspielen", "▶ Play"), jsStop: L2("■ Stopp", "■ Stop"), jsRev: L2("Hochlaufen", "Spool up"), jsWav: L2("Als WAV speichern", "Save as WAV"),
  jsHold: L2("W oder Leertaste halten = Schub geben (mit der Hochlaufzeit aus den Specs)", "Hold W or Space = add thrust (with the spool-up time from the specs)"),
  jsX: L2("Schub (0 = Leerlauf)", "Thrust (0 = idle)"), jsPre: L2("Presets", "Presets"), jsGen: L2("Allgemein", "General"),
  jsVol: L2("Lautstärke", "Volume"), jsCut: L2("Helligkeit im Leerlauf", "Brightness at idle"), jsCutMax: L2("Helligkeit bei 100 %", "Brightness at 100 %"), jsQ: L2("Resonanz", "Resonance"), jsVerz: L2("Rauheit (Sättigung)", "Grit (saturation)"),
  jsExtra: L2("Umkehrschub, Cockpit", "Reverse thrust, cockpit"), jsRevV: L2("Umkehrschub: zusätzliches Fauchen", "Reverse thrust: extra roar"), jsWind: L2("Fahrtwind (wächst mit dem Tempo)", "Airflow noise (grows with speed)"), jsKab: L2("Cockpit: Dämpfung", "Cockpit: muffling"),
  jsOscs: L2("Schichten", "Layers"), jsAdd: L2("+ Schicht", "+ Layer"), jsDel: L2("Entfernen", "Remove"),
  jsOVol: L2("Lautstärke", "Volume"), jsFI: L2("Tonhöhe im Leerlauf", "Pitch at idle"), jsFM: L2("Tonhöhe bei 100 %", "Pitch at 100 %"), jsKurve: L2("Tonhöhen-Verlauf (klein = steigt früh)", "Pitch curve (small = rises early)"),
  jsPeak: L2("Am lautesten bei", "Loudest at"), jsBreite: L2("Breite (±)", "Width (±)"), jsDet: L2("Verstimmung", "Detune"),
  jsCurve: L2("Lautstärke jeder Schicht über dem Schub (Leerlauf links, 100 % rechts). Strich = aktueller Schub.", "Volume of each layer over thrust (idle left, 100 % right). Line = current thrust."),
  jsWavOk: L2("WAV gespeichert", "WAV saved"), jsNoAudio: L2("Dein Browser kann hier keinen Ton abspielen.", "Your browser can't play audio here."),
  jsFil: L2("Filter", "Filter"), jsFOrd: L2("Grenze (× Tonhöhe)", "Cutoff (× pitch)"), jsFQ: L2("Resonanz", "Resonance"),
  jsLfo: L2("LFO", "LFO"), jsLHz: L2("Geschwindigkeit im Leerlauf", "Speed at idle"), jsLHzM: L2("Geschwindigkeit bei 100 %", "Speed at 100 %"), jsPropH: L2("Propeller: Blattfolge in Hz = Drehzahl × Blätter ÷ 60. Diese Zahl bei „Propellerblatt“ und beim LFO des Rauschens gleich einstellen. Verstimmung = Schweben mehrerer Propeller.", "Propeller: blade rate in Hz = rpm × blades ÷ 60. Use the same number for “Propeller blade” and for the noise LFO. Detune = beating of several propellers."), jsGrP: L2("Propeller", "Propeller"), jsGrJ: L2("Jet", "Jet"), jsLTiefe: L2("Stärke", "Depth"),
  jsNoise: L2("Bei Rauschen ist die Tonhöhe die Mitte des Rausch-Bandes.", "For noise, the pitch is the centre of the noise band."),
  jsBake: L2("Der Sound gehört zum Flugzeug (Speichern, Export) und läuft im Testflug live mit dem Fan der Triebwerke. Die WAV ist nur zum Anhören oder Weitergeben.", "The sound belongs to the aircraft (save, export) and runs live with the engine fan in the test flight. The WAV is just for listening or sharing.")
});
const TYPEN = [["sine", L2("Sinus", "Sine")], ["triangle", L2("Dreieck", "Triangle")], ["sawtooth", L2("Säge", "Saw")], ["square", L2("Rechteck", "Square")], ["noise", L2("Rauschen", "Noise")], ["blatt", L2("Propellerblatt", "Propeller blade")], ["kolben", L2("Kolben", "Piston")]];
const FTYP = [["aus", L2("Aus", "Off")], ["lowpass", L2("Tiefpass", "Low-pass")], ["highpass", L2("Hochpass", "High-pass")], ["bandpass", L2("Bandpass", "Band-pass")]];
const LTYP = [["aus", L2("Aus", "Off")], ["sine", L2("Sinus", "Sine")], ["triangle", L2("Dreieck", "Triangle")], ["square", L2("Rechteck", "Square")], ["blatt", L2("Propellerblatt", "Propeller blade")], ["zufall", L2("Zufall", "Random")], ["zufallw", L2("Zufall weich", "Smooth random")]];
const LZIEL = [["vol", L2("Lautstärke", "Volume")], ["ton", L2("Tonhöhe", "Pitch")], ["filter", L2("Filter", "Filter")]];
const FARB = ["#ED6A5E", "#62929E", "#C6C5B9", "#E8A04A", "#7FC8D4", "#B58BD6", "#8FC27A", "#E07BA8"];
const GEN = [["vol", "jsVol", 0, 1.5, 0.01, ""], ["cut", "jsCut", 200, 12000, 50, " Hz"], ["cutMax", "jsCutMax", 500, 18000, 50, " Hz"], ["q", "jsQ", 0.3, 8, 0.1, ""], ["verz", "jsVerz", 0, 1, 0.01, ""]];
const EXTRA = [["rev", "jsRevV", 0, 1.5, 0.01, ""], ["kabine", "jsKab", 0, 1, 0.01, ""]];
const BAU = { typ: 1, det: 1, verz: 1, fTyp: 1, lTyp: 1, lZiel: 1 };   // Änderungen, bei denen der Klang-Graph neu gebaut wird

export class JetSoundTab {
  constructor(ed) {
    this.ed = ed; this.play = false; this.x = 0; this.want = 0; this.gasKey = false; this.sweep = -1; this.js = null; this.offen = {};
    this.onKU = (e) => { if (e.code === "KeyW" || e.code === "Space" || e.code === "ArrowUp") this.gasKey = false; };
    window.addEventListener("keyup", this.onKU);
  }
  get d() { return this.ed.d; }
  get s() { return jetOf(this.d); }
  eigen() { const d = this.d; if (!d.snd || !Array.isArray(d.snd.osc)) d.snd = JSON.parse(JSON.stringify(jetOf(d))); return d.snd; }
  fmt(v, st) { return this.ed.fmt(v, st); }
  html() {
    const d = this.d, s = this.s, en = this.ed.app.lang === "en";
    const sl = (k, lab, mn, mx, st, v, u, oi) => '<label class="ef-row"><span>' + t(lab) + ' <em data-snv="' + (oi == null ? "" : oi + ".") + k + '">' + this.fmt(v, st) + u + '</em></span><input type="range" data-u="' + esc(u) + '" data-sn="' + k + '"' + (oi == null ? "" : ' data-oi="' + oi + '"') + ' min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '"></label>';
    let h = '<div class="ef-snplay"><div class="ef-btns"><button data-sna="play" class="ef-pri">' + t(this.play ? "jsStop" : "jsPlay") + '</button><button data-sna="rev">' + t("jsRev") + '</button><button data-sna="wav">' + t("jsWav") + "</button></div>" +
      '<p class="ef-dim">' + t("jsHold") + "</p>" + sl("x", "jsX", 0, 100, 1, Math.round(this.x * 100), " %") +
      '<canvas class="ef-sncv" width="620" height="260"></canvas><p class="ef-dim">' + t("jsCurve") + "</p></div>";
    const gruppe = (p) => JET_IDS.filter((id) => istPropSound(id) === p).map((id) => '<button data-snp="' + id + '" aria-pressed="' + (s.preset === id) + '">' + esc(JET_PRESETS[id].n[en ? 1 : 0]) + "</button>").join("");
    h += "<h4>" + t("jsPre") + '</h4><p class="ef-dim">' + t("jsGrJ") + '</p><div class="ef-sngrid">' + gruppe(false) + '</div><p class="ef-dim">' + t("jsGrP") + '</p><div class="ef-sngrid">' + gruppe(true) + "</div>";
    h += "<h4>" + t("jsGen") + "</h4>" + GEN.map((q) => sl(q[0], q[1], q[2], q[3], q[4], s[q[0]], q[5])).join("");
    h += "<h4>" + t("jsExtra") + "</h4>" + EXTRA.map((q) => sl(q[0], q[1], q[2], q[3], q[4], s[q[0]], q[5])).join("");
    const seg = (key, opts, cur, i) => '<div class="ef-seg">' + opts.map((ty) => '<button data-sns="' + key + '" data-v="' + ty[0] + '" data-oi="' + i + '" aria-pressed="' + (cur === ty[0]) + '">' + esc(tl(ty[1])) + "</button>").join("") + "</div>";
    const det = (id, lab, inner) => '<details class="ef-sndet" data-snd="' + id + '"' + (this.offen[id] ? " open" : "") + "><summary>" + lab + "</summary>" + inner + "</details>";
    h += "<h4>" + t("jsOscs") + '</h4><p class="ef-dim">' + t("jsNoise") + "</p>" + (s.osc.some((o) => o.typ === "blatt") ? '<p class="ef-dim">' + t("jsPropH") + "</p>" : "") + s.osc.map((o, i) => '<div class="ef-snosc" style="border-left-color:' + FARB[i % FARB.length] + '">' + seg("typ", TYPEN, o.typ, i) +
      sl("vol", "jsOVol", 0, 1.5, 0.01, o.vol, "", i) + sl("fIdle", "jsFI", 20, 12000, 5, o.fIdle, " Hz", i) + sl("fMax", "jsFM", 20, 16000, 5, o.fMax, " Hz", i) + sl("kurve", "jsKurve", 0.2, 3, 0.05, o.kurve, "", i) +
      sl("peak", "jsPeak", 0, 100, 1, o.peak, " %", i) + sl("breite", "jsBreite", 5, 150, 1, o.breite, " %", i) + (o.typ === "noise" ? "" : sl("det", "jsDet", -50, 50, 1, o.det || 0, " ct", i)) +
      det(i + "f", t("jsFil") + (o.fTyp !== "aus" ? " · " + esc(tl(FTYP.find((x) => x[0] === o.fTyp)[1])) : ""), seg("fTyp", FTYP, o.fTyp, i) + (o.fTyp === "aus" ? "" : sl("fOrd", "jsFOrd", 0.3, 40, 0.1, o.fOrd, "×", i) + sl("fQ", "jsFQ", 0.3, 12, 0.1, o.fQ, "", i))) +
      det(i + "l", t("jsLfo") + (o.lTyp !== "aus" ? " · " + esc(tl(LTYP.find((x) => x[0] === o.lTyp)[1])) + " → " + esc(tl(LZIEL.find((x) => x[0] === o.lZiel)[1])) : ""), seg("lTyp", LTYP, o.lTyp, i) + (o.lTyp === "aus" ? "" : seg("lZiel", LZIEL, o.lZiel, i) +
        sl("lHz", "jsLHz", 0.1, 200, 0.1, o.lHz, " Hz", i) + sl("lHzM", "jsLHzM", 0.1, 200, 0.1, o.lHzM == null ? o.lHz : o.lHzM, " Hz", i) + sl("lTiefe", "jsLTiefe", 0, 1, 0.01, o.lTiefe, "", i))) +
      '<button class="ef-dangerl" data-sna="del" data-oi="' + i + '">' + t("jsDel") + "</button></div>").join("") +
      (s.osc.length < 8 ? '<button class="ef-cbwide" data-sna="add">' + t("jsAdd") + "</button>" : "") + '<p class="ef-dim">' + t("jsBake") + "</p>";
    return h;
  }
  nachPanel() { this.zeichne(); }
  neu() { if (this.js) { this.js.stop(); this.js = null; } if (this.play) { const c = audioCtx(); if (!c) { this.play = false; this.ed.app.toast(t("jsNoAudio")); return; } this.js = new JetSound(this.s, c); } }
  gespeichert(bau) { this.ed.speichern(); if (bau || (this.js && this.js.s !== this.s)) this.neu(); this.zeichne(); }
  click(e) {
    const p = e.target.closest("[data-snp]"); if (p) { this.d.snd = jetPreset(p.getAttribute("data-snp")); this.gespeichert(true); this.ed.panel(); return true; }
    const ty = e.target.closest("[data-sns]"); if (ty) { const k = ty.getAttribute("data-sns"), i = +ty.getAttribute("data-oi"); this.eigen().osc[i][k] = ty.getAttribute("data-v"); if (k === "fTyp") this.offen[i + "f"] = true; if (k === "lTyp") this.offen[i + "l"] = true; this.gespeichert(true); this.ed.panel(); return true; }
    const sm = e.target.closest(".ef-sndet > summary"); if (sm) { const dd = sm.parentNode, id = dd.getAttribute("data-snd"); setTimeout(() => { this.offen[id] = dd.open; }, 0); return true; }
    const b = e.target.closest("[data-sna]"); if (!b) return false; const a = b.getAttribute("data-sna");
    if (a === "play") { this.play = !this.play; this.sweep = -1; this.neu(); this.ed.panel(); }
    else if (a === "rev") { if (!this.play) { this.play = true; this.neu(); this.ed.panel(); } this.sweep = 0; }
    else if (a === "wav") { renderJetWav(this.s, this.d.spool).then((blob) => { const u = URL.createObjectURL(blob), ln = document.createElement("a"); ln.href = u; ln.download = "EuroFly_Triebwerk_" + (this.d.name || "Flugzeug").replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".wav"; ln.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); this.ed.app.toast(t("jsWavOk")); }, () => this.ed.app.toast(t("jsNoAudio"))); }
    else if (a === "add") { this.eigen().osc.push(normJetOsc({ typ: "sawtooth", vol: 0.3, fIdle: 300, fMax: 900, peak: 60, breite: 40 })); this.gespeichert(true); this.ed.panel(); }
    else if (a === "del") { this.eigen().osc.splice(+b.getAttribute("data-oi"), 1); this.gespeichert(true); this.ed.panel(); }
    return true;
  }
  input(e) {
    const k = e.target.getAttribute("data-sn"); if (!k) return false; const v = +e.target.value, oi = e.target.getAttribute("data-oi");
    const em = this.ed.root.querySelector('[data-snv="' + (oi == null ? "" : oi + ".") + k + '"]');
    if (k === "x") { this.x = this.want = v / 100; this.sweep = -1; }
    else if (oi != null) { this.eigen().osc[+oi][k] = v; this.gespeichert(!!BAU[k]); }
    else { this.eigen()[k] = v; this.gespeichert(!!BAU[k]); }
    if (em) em.textContent = this.fmt(v, +e.target.step) + (e.target.getAttribute("data-u") || "");
    return true;
  }
  key(e) { if (e.code === "KeyW" || e.code === "Space" || e.code === "ArrowUp") { if (!this.play) { this.play = true; this.neu(); this.ed.panel(); } this.gasKey = true; this.sweep = -1; return true; } return false; }
  update(dt) {
    const sp = Math.max(0.5, this.d.spool || 4); let anim = false;
    if (this.sweep >= 0) { const u = (this.sweep += dt); anim = true; this.want = u < 0.8 ? 0 : u < 0.8 + sp * 1.6 ? 1 : 0; if (u > 0.8 + sp * 1.6 + sp * 1.2) { this.sweep = -1; this.want = 0; } }
    else if (this.gasKey) { this.want = 1; anim = true; this.zurueck = true; }
    else if (this.zurueck) { this.want = 0; anim = true; if (this.x <= 0.001) this.zurueck = false; }
    if (anim) this.x = clamp(this.x + clamp(this.want - this.x, -dt / (sp * 0.7), dt / sp), 0, 1);
    if (this.js) this.js.set(this.x, true, {});
    if (anim) { this.zeichne(); const r = this.ed.root.querySelector('[data-sn="x"]'), em = this.ed.root.querySelector('[data-snv="x"]'); if (r) r.value = Math.round(this.x * 100); if (em) em.textContent = Math.round(this.x * 100) + " %"; }
  }
  zeichne() {
    const cv = this.ed.root.querySelector(".ef-sncv"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height, s = this.s;
    g.fillStyle = "#1B1C1F"; g.fillRect(0, 0, W, H); g.strokeStyle = "#33363B"; g.lineWidth = 1; g.font = "18px system-ui"; g.fillStyle = "#7A7E85";
    for (let p = 0; p <= 100; p += 10) { const x = p / 100 * (W - 20) + 10; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H - 22); g.stroke(); if (p % 20 === 0) g.fillText(p ? p + "%" : "Idle", x - 14, H - 4); }
    const top = Math.max(0.3, ...s.osc.map((o) => o.vol)) * 1.1, yy = (v) => H - 24 - v / top * (H - 34);
    s.osc.forEach((o, i) => { g.strokeStyle = FARB[i % FARB.length]; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= W - 20; x += 4) { const v = schichtPegel(o, x / (W - 20)); x ? g.lineTo(x + 10, yy(v)) : g.moveTo(10, yy(v)); } g.stroke(); });
    const xr = this.x * (W - 20) + 10; g.strokeStyle = "#F2F0EA"; g.lineWidth = 2; g.beginPath(); g.moveTo(xr, 0); g.lineTo(xr, H - 22); g.stroke();
  }
  stop() { this.play = false; this.sweep = -1; if (this.js) { this.js.stop(); this.js = null; } }
  dispose() { this.stop(); window.removeEventListener("keyup", this.onKU); }
}
