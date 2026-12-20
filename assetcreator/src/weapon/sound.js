// ===== weapon/sound.js · Schuss-Klang-Baukasten (seit v0.24) =====
// Synth-basiert (Web Audio, keine Samples). Ein Schuss wird in einer OfflineAudioContext gerechnet, die Wiedergabe spielt diese Schüsse
// in der eingestellten Feuerrate hintereinander ab (Nachhall überlappt dabei wie in echt). Export als WAV (einzelner Schuss oder Dauerfeuer).
import { L2 } from "ac/core.js";

export const SR = 44100;
const D = (de, en) => ({ de: de, en: en });

/* ---------- Regler (Schema) ---------- */
// fx: "fw" nur Schusswaffe, "en" nur Energiewaffe, sonst beide
export const SECTIONS = [
  { id: "type", fx: "all", t: D("Art der Waffe", "Weapon type"), c: [
    { k: "type", l: D("Art", "Type"), sel: [["fw", D("Schusswaffe (Pulver)", "Firearm (gunpowder)")], ["en", D("Energiewaffe (Laser, Plasma …)", "Energy weapon (laser, plasma …)")]], def: "fw" }] },
  { id: "crack", fx: "fw", t: D("Knall (Crack)", "Crack"), tip: D("Das helle, scharfe Anfangsgeräusch: Rauschen mit Hoch-/Tiefpass.", "The bright, sharp start: noise through a high/low-pass."), c: [
    { k: "cr_lv", l: D("Lautstärke", "Level"), min: 0, max: 1, step: 0.01, def: 0.8 },
    { k: "cr_hp", l: D("Hochpass", "High-pass"), min: 100, max: 8000, step: 1, def: 1200, u: "Hz", log: 1 },
    { k: "cr_lp", l: D("Tiefpass", "Low-pass"), min: 1000, max: 20000, step: 1, def: 9000, u: "Hz", log: 1 },
    { k: "cr_q", l: D("Resonanz", "Resonance"), min: 0.3, max: 10, step: 0.05, def: 0.7 },
    { k: "cr_atk", l: D("Anstieg", "Attack"), min: 0, max: 0.02, step: 0.0005, def: 0.0004, u: "s" },
    { k: "cr_dec", l: D("Abklingen", "Decay"), min: 0.005, max: 0.5, step: 0.005, def: 0.045, u: "s" },
    { k: "cr_col", l: D("Rauschfarbe (dunkler →)", "Noise colour (darker →)"), min: 0, max: 1, step: 0.01, def: 0.15 },
    { k: "cr_drv", l: D("Sättigung", "Drive"), min: 0, max: 1, step: 0.01, def: 0.35 }] },
  { id: "boom", fx: "fw", t: D("Wumme (Boom)", "Boom"), tip: D("Der tiefe Druck: ein Ton, der schnell nach unten rutscht.", "The low thump: a tone that drops quickly in pitch."), c: [
    { k: "bo_lv", l: D("Lautstärke", "Level"), min: 0, max: 1, step: 0.01, def: 0.7 },
    { k: "bo_f0", l: D("Start-Tonhöhe", "Start pitch"), min: 40, max: 500, step: 1, def: 160, u: "Hz", log: 1 },
    { k: "bo_f1", l: D("End-Tonhöhe", "End pitch"), min: 20, max: 250, step: 1, def: 55, u: "Hz", log: 1 },
    { k: "bo_drop", l: D("Absenkzeit", "Drop time"), min: 0.01, max: 0.5, step: 0.005, def: 0.08, u: "s" },
    { k: "bo_dec", l: D("Abklingen", "Decay"), min: 0.03, max: 1.5, step: 0.01, def: 0.22, u: "s" },
    { k: "bo_drv", l: D("Sättigung", "Drive"), min: 0, max: 1, step: 0.01, def: 0.3 },
    { k: "bo_wave", l: D("Wellenform", "Waveform"), sel: [["sine", D("Sinus", "Sine")], ["triangle", D("Dreieck", "Triangle")]], def: "sine" }] },
  { id: "body", fx: "fw", t: D("Körper (Mitten)", "Body (mids)"), tip: D("Fülle des Schusses: gefiltertes Rauschen im mittleren Bereich.", "Fullness of the shot: filtered noise in the mid range."), c: [
    { k: "bd_lv", l: D("Lautstärke", "Level"), min: 0, max: 1, step: 0.01, def: 0.4 },
    { k: "bd_f", l: D("Frequenz", "Frequency"), min: 150, max: 3000, step: 1, def: 700, u: "Hz", log: 1 },
    { k: "bd_q", l: D("Schärfe", "Q"), min: 0.3, max: 8, step: 0.05, def: 1.2 },
    { k: "bd_dec", l: D("Abklingen", "Decay"), min: 0.02, max: 0.8, step: 0.01, def: 0.12, u: "s" }] },
  { id: "supp", fx: "fw", t: D("Schalldämpfer", "Suppressor"), tip: D("Nimmt Knall und Wumme heraus und fügt das typische „Pfft“ mit metallischem Nachklang hinzu.", "Takes out crack and boom and adds the typical “pfft” with a metallic ping."), c: [
    { k: "sp_amt", l: D("Dämpfung", "Amount"), min: 0, max: 1, step: 0.01, def: 0 },
    { k: "sp_ping", l: D("Metall-Ping", "Metal ping"), min: 0, max: 1, step: 0.01, def: 0.3 },
    { k: "sp_pf", l: D("Ping-Frequenz", "Ping pitch"), min: 800, max: 5000, step: 1, def: 2200, u: "Hz", log: 1 }] },
  { id: "mech", fx: "fw", t: D("Mechanik", "Mechanics"), tip: D("Abzug, Verschluss und Hülsen – für Dauerfeuer wichtig.", "Trigger, bolt and casings – important for full-auto."), c: [
    { k: "mc_click", l: D("Abzug-Klick", "Trigger click"), min: 0, max: 1, step: 0.01, def: 0 },
    { k: "mc_cd", l: D("Klick davor", "Click before"), min: 0, max: 150, step: 1, def: 30, u: "ms" },
    { k: "mc_slide", l: D("Verschluss / Schlitten", "Bolt / slide"), min: 0, max: 1, step: 0.01, def: 0 },
    { k: "mc_sd", l: D("Verschluss nach", "Bolt after"), min: 20, max: 400, step: 1, def: 70, u: "ms" },
    { k: "mc_case", l: D("Hülse fällt", "Casing drop"), min: 0, max: 1, step: 0.01, def: 0 },
    { k: "mc_cdl", l: D("Hülse nach", "Casing after"), min: 50, max: 700, step: 1, def: 260, u: "ms" },
    { k: "mc_cp", l: D("Hülsen-Tonhöhe", "Casing pitch"), min: 2000, max: 9000, step: 10, def: 5200, u: "Hz", log: 1 }] },
  { id: "tail", fx: "all", t: D("Raum: Hall und Echo", "Room: reverb and echo"), c: [
    { k: "tl_mix", l: D("Hall-Anteil", "Reverb mix"), min: 0, max: 1, step: 0.01, def: 0.25 },
    { k: "tl_size", l: D("Raumgröße (Hallzeit)", "Room size (decay)"), min: 0.1, max: 5, step: 0.05, def: 1, u: "s" },
    { k: "tl_damp", l: D("Dämpfung (Höhen)", "Damping (highs)"), min: 800, max: 16000, step: 10, def: 5000, u: "Hz", log: 1 },
    { k: "tl_pre", l: D("Vorverzögerung", "Pre-delay"), min: 0, max: 0.15, step: 0.001, def: 0.012, u: "s" },
    { k: "ec_mix", l: D("Echo-Anteil", "Echo mix"), min: 0, max: 1, step: 0.01, def: 0 },
    { k: "ec_t", l: D("Echo-Zeit", "Echo time"), min: 0.02, max: 0.9, step: 0.005, def: 0.18, u: "s" },
    { k: "ec_fb", l: D("Echo-Wiederholungen", "Echo repeats"), min: 0, max: 0.85, step: 0.01, def: 0.25 }] },
  { id: "ene", fx: "en", t: D("Energie-Ton", "Energy tone"), tip: D("Das Grundgeräusch: eine Wellenform, deren Tonhöhe von „Start“ nach „Ende“ läuft.", "The basic sound: a waveform whose pitch runs from “start” to “end”."), c: [
    { k: "en_wave", l: D("Wellenform", "Waveform"), sel: [["sine", D("Sinus", "Sine")], ["square", D("Rechteck", "Square")], ["sawtooth", D("Sägezahn", "Saw")], ["triangle", D("Dreieck", "Triangle")]], def: "sawtooth" },
    { k: "en_lv", l: D("Lautstärke", "Level"), min: 0, max: 1, step: 0.01, def: 0.7 },
    { k: "en_f0", l: D("Start-Tonhöhe", "Start pitch"), min: 40, max: 9000, step: 1, def: 2600, u: "Hz", log: 1 },
    { k: "en_f1", l: D("End-Tonhöhe", "End pitch"), min: 20, max: 9000, step: 1, def: 320, u: "Hz", log: 1 },
    { k: "en_dur", l: D("Dauer der Tonfahrt", "Sweep time"), min: 0.02, max: 1.5, step: 0.005, def: 0.22, u: "s" },
    { k: "en_curve", l: D("Kurve (1 = linear, mehr = schnell zuerst)", "Curve (1 = linear, more = fast first)"), min: 0.3, max: 6, step: 0.05, def: 2 },
    { k: "en_atk", l: D("Anstieg", "Attack"), min: 0, max: 0.2, step: 0.001, def: 0.002, u: "s" },
    { k: "en_dec", l: D("Abklingen", "Decay"), min: 0.02, max: 2.5, step: 0.01, def: 0.26, u: "s" },
    { k: "en_drv", l: D("Sättigung", "Drive"), min: 0, max: 1, step: 0.01, def: 0.15 },
    { k: "en_sub", l: D("Tiefer Zusatzton (Oktave)", "Sub tone (octave)"), min: 0, max: 1, step: 0.01, def: 0.2 }] },
  { id: "enm", fx: "en", t: D("Modulation", "Modulation"), tip: D("Vibrato und FM machen den Ton wackelig, metallisch oder „elektrisch“.", "Vibrato and FM make the tone wobbly, metallic or “electric”."), c: [
    { k: "en_vr", l: D("Vibrato-Tempo", "Vibrato rate"), min: 0, max: 60, step: 0.1, def: 0, u: "Hz" },
    { k: "en_vd", l: D("Vibrato-Tiefe", "Vibrato depth"), min: 0, max: 1500, step: 1, def: 0, u: "ct" },
    { k: "en_fmr", l: D("FM-Verhältnis", "FM ratio"), min: 0.25, max: 8, step: 0.05, def: 1.5 },
    { k: "en_fmd", l: D("FM-Tiefe", "FM depth"), min: 0, max: 3000, step: 1, def: 0, u: "Hz" }] },
  { id: "enf", fx: "en", t: D("Filter und Knistern", "Filter and crackle"), c: [
    { k: "en_fc0", l: D("Filter Start", "Filter start"), min: 200, max: 18000, step: 1, def: 14000, u: "Hz", log: 1 },
    { k: "en_fc1", l: D("Filter Ende", "Filter end"), min: 200, max: 18000, step: 1, def: 2500, u: "Hz", log: 1 },
    { k: "en_q", l: D("Filter-Resonanz", "Filter resonance"), min: 0.2, max: 14, step: 0.05, def: 1.2 },
    { k: "en_nz", l: D("Knistern / Rauschen", "Crackle / noise"), min: 0, max: 1, step: 0.01, def: 0.1 },
    { k: "en_nzh", l: D("Knistern ab", "Crackle above"), min: 500, max: 12000, step: 1, def: 4000, u: "Hz", log: 1 },
    { k: "en_nzd", l: D("Knistern-Dauer", "Crackle length"), min: 0.01, max: 1, step: 0.01, def: 0.08, u: "s" }] },
  { id: "enp", fx: "en", t: D("Salve (mehrere Impulse pro Schuss)", "Burst (several pulses per shot)"), c: [
    { k: "en_n", l: D("Impulse", "Pulses"), min: 1, max: 12, step: 1, def: 1 },
    { k: "en_gap", l: D("Abstand", "Gap"), min: 0.02, max: 0.35, step: 0.005, def: 0.07, u: "s" },
    { k: "en_fall", l: D("Leiser pro Impuls", "Quieter per pulse"), min: 0, max: 0.8, step: 0.01, def: 0.1 },
    { k: "en_step", l: D("Tonhöhe pro Impuls", "Pitch per pulse"), min: -12, max: 12, step: 0.5, def: 0, u: "st" }] },
  { id: "var", fx: "all", t: D("Variation (jeder Schuss etwas anders)", "Variation (every shot a bit different)"), c: [
    { k: "vr_pitch", l: D("Tonhöhe ±", "Pitch ±"), min: 0, max: 30, step: 0.1, def: 4, u: "%" },
    { k: "vr_vol", l: D("Lautstärke ±", "Level ±"), min: 0, max: 50, step: 0.5, def: 8, u: "%" },
    { k: "vr_time", l: D("Zeit-Versatz der Teile ±", "Part timing ±"), min: 0, max: 40, step: 0.5, def: 4, u: "ms" }] },
  { id: "master", fx: "all", t: D("Master und Entfernung", "Master and distance"), c: [
    { k: "ms_vol", l: D("Lautstärke", "Volume"), min: 0.05, max: 1.5, step: 0.01, def: 0.9 },
    { k: "ms_len", l: D("Länge der Datei", "File length"), min: 0.2, max: 8, step: 0.05, def: 1.6, u: "s" },
    { k: "ms_dist", l: D("Entfernung (dumpfer, mehr Hall)", "Distance (duller, more reverb)"), min: 0, max: 1, step: 0.01, def: 0 },
    { k: "ms_hp", l: D("Tiefen abschneiden", "Cut lows"), min: 20, max: 600, step: 1, def: 30, u: "Hz", log: 1 },
    { k: "ms_lp", l: D("Höhen abschneiden", "Cut highs"), min: 1500, max: 20000, step: 10, def: 20000, u: "Hz", log: 1 },
    { k: "ms_norm", l: D("Beim Export auf volle Lautstärke anheben", "Normalise on export"), bool: 1, def: true }] }
];
export function defaults() { const P = {}; SECTIONS.forEach((s) => s.c.forEach((c) => { P[c.k] = c.def; })); return P; }
export function bereinigeP(src) {
  const P = defaults(); if (!src || typeof src !== "object") return P;
  SECTIONS.forEach((s) => s.c.forEach((c) => { const v = src[c.k]; if (v == null) return;
    if (c.bool) P[c.k] = !!v; else if (c.sel) { if (c.sel.some((o) => o[0] === v)) P[c.k] = v; } else if (isFinite(+v)) P[c.k] = Math.min(c.max, Math.max(c.min, +v)); }));
  return P;
}

/* ---------- Vorlagen ---------- */
// Jede Vorlage setzt nur ihre Abweichungen von den Grundwerten; rpm = passende Feuerrate zum Probehören
export const PRESETS = [
  { id: "pistol", t: D("Pistole 9 mm", "Pistol 9 mm"), rpm: 360, p: { cr_lv: 0.85, cr_hp: 1400, cr_dec: 0.04, bo_lv: 0.55, bo_f0: 200, bo_f1: 70, bo_dec: 0.14, bd_lv: 0.45, bd_f: 900, tl_mix: 0.22, tl_size: 0.7, mc_slide: 0.35, mc_sd: 55, mc_case: 0.5, ms_len: 1.2 } },
  { id: "revolver", t: D("Revolver .357", ".357 revolver"), rpm: 90, p: { cr_lv: 0.95, cr_hp: 900, cr_dec: 0.07, bo_lv: 0.85, bo_f0: 170, bo_f1: 48, bo_dec: 0.3, bd_lv: 0.55, bd_f: 520, tl_mix: 0.3, tl_size: 1.3, mc_click: 0.4, mc_cd: 25, mc_case: 0.2, ms_len: 2 } },
  { id: "smg", t: D("Maschinenpistole", "Submachine gun"), rpm: 900, p: { cr_lv: 0.7, cr_hp: 1700, cr_dec: 0.03, bo_lv: 0.4, bo_f0: 210, bo_f1: 85, bo_dec: 0.09, bd_lv: 0.4, bd_f: 1100, tl_mix: 0.15, tl_size: 0.5, mc_slide: 0.2, mc_sd: 35, ms_len: 0.8 } },
  { id: "rifle", t: D("Sturmgewehr", "Assault rifle"), rpm: 650, p: { cr_lv: 0.95, cr_hp: 1000, cr_lp: 12000, cr_dec: 0.06, cr_drv: 0.5, bo_lv: 0.8, bo_f0: 150, bo_f1: 45, bo_dec: 0.26, bd_lv: 0.5, bd_f: 650, tl_mix: 0.3, tl_size: 1.4, ec_mix: 0.12, ec_t: 0.22, ec_fb: 0.3, mc_slide: 0.15, mc_sd: 40, ms_len: 2 } },
  { id: "sniper", t: D("Scharfschützengewehr", "Sniper rifle"), rpm: 40, p: { cr_lv: 1, cr_hp: 800, cr_lp: 14000, cr_dec: 0.09, cr_drv: 0.6, bo_lv: 1, bo_f0: 130, bo_f1: 36, bo_drop: 0.12, bo_dec: 0.5, bd_lv: 0.5, bd_f: 450, bd_dec: 0.2, tl_mix: 0.4, tl_size: 2.4, tl_damp: 3500, ec_mix: 0.25, ec_t: 0.4, ec_fb: 0.4, mc_slide: 0.6, mc_sd: 380, mc_case: 0.6, mc_cdl: 600, ms_len: 4 } },
  { id: "shotgun", t: D("Schrotflinte", "Shotgun"), rpm: 70, p: { cr_lv: 0.9, cr_hp: 500, cr_lp: 7000, cr_q: 0.5, cr_dec: 0.11, cr_col: 0.4, cr_drv: 0.55, bo_lv: 1, bo_f0: 120, bo_f1: 38, bo_dec: 0.4, bd_lv: 0.7, bd_f: 380, bd_dec: 0.2, tl_mix: 0.35, tl_size: 1.6, mc_slide: 0.7, mc_sd: 330, mc_case: 0.6, mc_cdl: 520, ms_len: 2.6 } },
  { id: "lmg", t: D("Leichtes MG", "Light machine gun"), rpm: 750, p: { cr_lv: 0.95, cr_hp: 900, cr_dec: 0.06, cr_drv: 0.55, bo_lv: 0.9, bo_f0: 140, bo_f1: 42, bo_dec: 0.3, bd_lv: 0.55, bd_f: 560, tl_mix: 0.34, tl_size: 1.6, ec_mix: 0.1, ec_t: 0.2, ec_fb: 0.3, ms_len: 2.2 } },
  { id: "pistol_s", t: D("Pistole mit Schalldämpfer", "Suppressed pistol"), rpm: 360, p: { cr_lv: 0.6, cr_hp: 1500, cr_dec: 0.03, bo_lv: 0.3, bo_f0: 180, bo_f1: 80, bo_dec: 0.08, bd_lv: 0.35, bd_f: 800, sp_amt: 0.92, sp_ping: 0.55, tl_mix: 0.12, tl_size: 0.5, mc_slide: 0.6, mc_sd: 50, mc_case: 0.6, mc_click: 0.2, ms_vol: 0.8, ms_len: 1 } },
  { id: "rifle_s", t: D("Gewehr mit Schalldämpfer", "Suppressed rifle"), rpm: 600, p: { cr_lv: 0.7, cr_hp: 1100, cr_dec: 0.045, bo_lv: 0.5, bo_f0: 140, bo_f1: 55, bo_dec: 0.14, bd_lv: 0.4, bd_f: 650, sp_amt: 0.85, sp_ping: 0.4, sp_pf: 1800, tl_mix: 0.2, tl_size: 0.9, mc_slide: 0.4, mc_sd: 40, mc_case: 0.4, ms_len: 1.4 } },
  { id: "laser", t: D("Laser-Blaster", "Laser blaster"), rpm: 300, p: { type: "en", en_wave: "sawtooth", en_lv: 0.7, en_f0: 3200, en_f1: 380, en_dur: 0.2, en_curve: 2.2, en_dec: 0.24, en_drv: 0.15, en_sub: 0.15, en_fc0: 14000, en_fc1: 3500, en_nz: 0.08, tl_mix: 0.15, tl_size: 0.6, ms_len: 1 } },
  { id: "plasma", t: D("Plasma-Gewehr", "Plasma rifle"), rpm: 200, p: { type: "en", en_wave: "square", en_lv: 0.7, en_f0: 900, en_f1: 120, en_dur: 0.35, en_curve: 1.6, en_dec: 0.45, en_drv: 0.4, en_sub: 0.5, en_vr: 18, en_vd: 120, en_fmd: 300, en_fmr: 2, en_fc0: 6000, en_fc1: 900, en_q: 4, en_nz: 0.25, en_nzh: 2500, en_nzd: 0.3, tl_mix: 0.3, tl_size: 1.2, ms_len: 1.8 } },
  { id: "rail", t: D("Railgun", "Railgun"), rpm: 30, p: { type: "en", en_wave: "sine", en_lv: 0.9, en_f0: 160, en_f1: 4200, en_dur: 0.28, en_curve: 3, en_atk: 0.12, en_dec: 0.5, en_drv: 0.2, en_sub: 0.7, en_fmd: 900, en_fmr: 3, en_fc0: 3000, en_fc1: 16000, en_q: 2, en_nz: 0.6, en_nzh: 1500, en_nzd: 0.12, tl_mix: 0.35, tl_size: 2.2, ec_mix: 0.2, ec_t: 0.3, ec_fb: 0.35, ms_len: 3.5 } },
  { id: "taser", t: D("Taser / Elektro", "Taser / electric"), rpm: 120, p: { type: "en", en_wave: "square", en_lv: 0.6, en_f0: 1500, en_f1: 1300, en_dur: 0.5, en_curve: 1, en_atk: 0.002, en_dec: 0.5, en_drv: 0.6, en_sub: 0, en_vr: 38, en_vd: 400, en_fmd: 700, en_fmr: 5, en_fc0: 9000, en_fc1: 6000, en_q: 2, en_nz: 0.7, en_nzh: 3500, en_nzd: 0.5, tl_mix: 0.1, ms_len: 1.2 } },
  { id: "pulse", t: D("Puls-Laser (Salve)", "Pulse laser (burst)"), rpm: 120, p: { type: "en", en_wave: "triangle", en_lv: 0.7, en_f0: 2400, en_f1: 700, en_dur: 0.07, en_curve: 1.5, en_dec: 0.09, en_drv: 0.1, en_sub: 0.1, en_n: 4, en_gap: 0.075, en_fall: 0.15, en_step: -1, en_fc0: 12000, en_fc1: 5000, en_nz: 0.05, tl_mix: 0.18, tl_size: 0.6, ms_len: 1.2 } },
  { id: "scifi", t: D("Sci-Fi-Pistole", "Sci-fi pistol"), rpm: 240, p: { type: "en", en_wave: "sine", en_lv: 0.75, en_f0: 1800, en_f1: 200, en_dur: 0.3, en_curve: 3.5, en_atk: 0.001, en_dec: 0.34, en_drv: 0.1, en_sub: 0.5, en_vr: 9, en_vd: 60, en_fmd: 500, en_fmr: 1, en_fc0: 12000, en_fc1: 4000, en_nz: 0.05, tl_mix: 0.25, tl_size: 1.1, ec_mix: 0.2, ec_t: 0.16, ec_fb: 0.3, ms_len: 1.6 } }
];
export function vorlage(id) { const v = PRESETS.find((p) => p.id === id); return v ? bereinigeP(Object.assign(defaults(), v.p)) : defaults(); }

/* ---------- Synthese ---------- */
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const curveCache = new Map();
function sat(drive) {   // Sättigungskurve (tanh)
  const k = Math.round(drive * 100); let c = curveCache.get(k); if (c) return c; const n = 1024, a = 1 + drive * 14; c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * a) / Math.tanh(a); } curveCache.set(k, c); return c;
}
function noiseBuf(ctx, dur, rnd, col) {
  const n = Math.max(8, Math.ceil(dur * ctx.sampleRate)), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let br = 0;
  for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; br = br * 0.985 + w * 0.17; d[i] = (1 - col) * w + col * Math.max(-1, Math.min(1, br * 3.2)); }
  return b;
}
function hallBuf(ctx, size, damp, rnd) {
  const sr = ctx.sampleRate, n = Math.max(64, Math.ceil(size * sr)), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), a = Math.exp(-2 * Math.PI * damp / sr); let lp = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-6.9 * t / Math.max(0.05, size)), w = (rnd() * 2 - 1) * e; lp = w * (1 - a) + lp * a; d[i] = lp * (i < 40 ? i / 40 : 1); }
  let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i])); if (mx > 0) for (let i = 0; i < n; i++) d[i] /= mx; return b;
}
function env(ctx, g, t0, atk, dec, lv) { g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(Math.max(0.0001, lv), t0 + Math.max(0.0002, atk)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.0002, atk) + Math.max(0.005, dec)); }
function noiseHit(ctx, bus, rnd, t0, dur, col, nodes, lv, atk, dec) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx, dur, rnd, col); const g = ctx.createGain(); env(ctx, g, t0, atk, dec, lv);
  let last = src; (nodes || []).forEach((n) => { last.connect(n); last = n; }); last.connect(g); g.connect(bus); src.start(t0); src.stop(t0 + dur); return src;
}
function filt(ctx, type, f, q) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = Math.max(20, Math.min(ctx.sampleRate * 0.45, f)); n.Q.value = q == null ? 0.7 : q; return n; }
function shaper(ctx, drive) { const s = ctx.createWaveShaper(); s.curve = sat(drive); s.oversample = "2x"; return s; }

function schussPulver(ctx, bus, P, rnd, V, t0) {
  const sp = P.sp_amt, jt = () => (rnd() - 0.5) * 2 * P.vr_time / 1000, cut = 1 - 0.62 * sp, pf = V.pitch;
  // Knall
  if (P.cr_lv > 0) { const nodes = [filt(ctx, "highpass", P.cr_hp * (1 - 0.3 * sp), 0.7), filt(ctx, "lowpass", P.cr_lp * cut * (rnd() * 0.04 + 0.98), P.cr_q)]; if (P.cr_drv > 0) nodes.push(shaper(ctx, P.cr_drv));
    noiseHit(ctx, bus, rnd, t0, P.cr_dec * 6 + 0.1, P.cr_col, nodes, P.cr_lv * (1 - 0.7 * sp), P.cr_atk, P.cr_dec * (1 + 0.5 * sp)); }
  // Wumme
  if (P.bo_lv > 0) { const o = ctx.createOscillator(); o.type = P.bo_wave; const f0 = P.bo_f0 * pf, f1 = P.bo_f1 * pf; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(15, f1), t0 + Math.max(0.01, P.bo_drop));
    const g = ctx.createGain(); env(ctx, g, t0, 0.001, P.bo_dec * (1 - 0.35 * sp), P.bo_lv * (1 - 0.55 * sp)); let last = o; if (P.bo_drv > 0) { const s = shaper(ctx, P.bo_drv); o.connect(s); last = s; } last.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + P.bo_dec + 0.2); }
  // Körper
  if (P.bd_lv > 0) noiseHit(ctx, bus, rnd, t0, P.bd_dec * 5 + 0.1, 0.35, [filt(ctx, "bandpass", P.bd_f * pf, P.bd_q)], P.bd_lv * (1 - 0.35 * sp), 0.001, P.bd_dec);
  // Schalldämpfer: Pfft + metallischer Ping
  if (sp > 0) { noiseHit(ctx, bus, rnd, t0, 0.3, 0.1, [filt(ctx, "bandpass", 3200, 0.6)], 0.5 * sp * (P.sp_ping * 0.6 + 0.4), 0.004, 0.07);
    if (P.sp_ping > 0) { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = P.sp_pf * pf; o2.type = "sine"; o2.frequency.value = P.sp_pf * pf * 2.76; const g2 = ctx.createGain(); g2.gain.value = 0.35; env(ctx, g, t0 + 0.003, 0.002, 0.12, 0.35 * sp * P.sp_ping); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + 0.4); o2.start(t0); o2.stop(t0 + 0.4); } }
  // Mechanik
  if (P.mc_click > 0) { const t = Math.max(0, t0 - P.mc_cd / 1000 + jt()); noiseHit(ctx, bus, rnd, Math.max(0, t), 0.05, 0, [filt(ctx, "bandpass", 3400 * pf, 2.5)], P.mc_click * 0.5, 0.0005, 0.012); }
  if (P.mc_slide > 0) { const t = t0 + P.mc_sd / 1000 + jt(), a = P.mc_slide; noiseHit(ctx, bus, rnd, t, 0.1, 0.1, [filt(ctx, "bandpass", 2000 * pf, 1.5)], a * 0.5, 0.001, 0.025); noiseHit(ctx, bus, rnd, t + 0.045 + rnd() * 0.01, 0.1, 0.1, [filt(ctx, "bandpass", 1500 * pf, 1.5)], a * 0.42, 0.001, 0.03); }
  if (P.mc_case > 0) { const t = t0 + P.mc_cdl / 1000 + jt(); let lv = P.mc_case * 0.35, dt = 0, fr = P.mc_cp * (0.92 + rnd() * 0.16);
    for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = fr * (1 + i * 0.03); env(ctx, g, t + dt, 0.0005, 0.045, lv); o.connect(g); g.connect(bus); o.start(t + dt); o.stop(t + dt + 0.2); dt += 0.07 / (1 + i) + rnd() * 0.02; lv *= 0.55; fr *= 0.93; } }
}
function schussEnergie(ctx, bus, P, rnd, V, t0) {
  const n = Math.round(P.en_n), jt = () => (rnd() - 0.5) * 2 * P.vr_time / 1000;
  for (let i = 0; i < n; i++) {
    const ts = t0 + i * P.en_gap + (i ? jt() : 0), lv = P.en_lv * Math.pow(1 - P.en_fall, i), st = Math.pow(2, P.en_step * i / 12) * V.pitch;
    const f0 = Math.min(18000, P.en_f0 * st), f1 = Math.min(18000, P.en_f1 * st), steps = 96, dur = Math.max(0.02, P.en_dur), cv = new Float32Array(steps);
    for (let k = 0; k < steps; k++) { const x = k / (steps - 1); cv[k] = f1 + (f0 - f1) * Math.pow(1 - x, P.en_curve); }
    const o = ctx.createOscillator(); o.type = P.en_wave; o.frequency.setValueAtTime(f0, ts); o.frequency.setValueCurveAtTime(cv, ts, dur);
    // Vibrato und FM wirken auf die Tonhöhe (Frequenz-Eingang)
    if (P.en_vd > 0 && P.en_vr > 0) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = P.en_vr; lg.gain.value = P.en_vd; l.connect(lg); lg.connect(o.detune); l.start(ts); l.stop(ts + dur + P.en_dec + 0.3); }
    if (P.en_fmd > 0) { const m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.setValueAtTime(Math.max(20, f0 * P.en_fmr), ts); m.frequency.setValueCurveAtTime(cv.map((v) => Math.max(20, v * P.en_fmr)), ts, dur); mg.gain.value = P.en_fmd; m.connect(mg); mg.connect(o.frequency); m.start(ts); m.stop(ts + dur + P.en_dec + 0.3); }
    const fl = filt(ctx, "lowpass", P.en_fc0, P.en_q); fl.frequency.setValueAtTime(Math.max(20, P.en_fc0), ts); fl.frequency.exponentialRampToValueAtTime(Math.max(20, P.en_fc1), ts + dur + P.en_dec * 0.5);
    const g = ctx.createGain(); env(ctx, g, ts, P.en_atk, P.en_dec + dur * 0.3, lv); let last = o; if (P.en_drv > 0) { const s = shaper(ctx, P.en_drv); last.connect(s); last = s; } last.connect(fl); fl.connect(g); g.connect(bus); o.start(ts); o.stop(ts + dur + P.en_dec + 0.35);
    if (P.en_sub > 0) { const so = ctx.createOscillator(), sg = ctx.createGain(); so.type = "sine"; so.frequency.setValueAtTime(Math.max(20, f0 / 2), ts); so.frequency.setValueCurveAtTime(cv.map((v) => Math.max(20, v / 2)), ts, dur); env(ctx, sg, ts, P.en_atk, P.en_dec + dur * 0.3, lv * P.en_sub * 0.8); so.connect(sg); sg.connect(bus); so.start(ts); so.stop(ts + dur + P.en_dec + 0.35); }
    if (P.en_nz > 0) noiseHit(ctx, bus, rnd, ts, P.en_nzd * 5 + 0.1, 0.05, [filt(ctx, "highpass", P.en_nzh, 0.7)], P.en_nz * lv * 0.7, 0.002, P.en_nzd);
  }
}

/* Ein Schuss in einen Audio-Kontext zeichnen (Offline) */
export async function renderShot(P, idx, sr) {
  sr = sr || SR; const len = Math.max(0.2, P.ms_len), rnd = mulberry(1234 + idx * 7919), ctx = new OfflineAudioContext(1, Math.ceil(len * sr), sr);
  const V = { pitch: 1 + (rnd() * 2 - 1) * P.vr_pitch / 100, vol: 1 + (rnd() * 2 - 1) * P.vr_vol / 100 };
  const dist = P.ms_dist, master = ctx.createGain(); master.gain.value = 0.62 * P.ms_vol * V.vol * (1 - 0.55 * dist);   /* 0.62: ohne „Anheben“ bleibt der Schuss meist unter 0 dBFS */
  const hp = filt(ctx, "highpass", P.ms_hp, 0.7), lp = filt(ctx, "lowpass", Math.min(P.ms_lp, 20000 * Math.pow(1 - dist, 2.2) + 900), 0.7); master.connect(hp); hp.connect(lp); lp.connect(ctx.destination);
  const dry = ctx.createGain(); dry.connect(master); const bus = ctx.createGain(); bus.connect(dry);
  const wet = Math.min(1, P.tl_mix + dist * 0.45);
  if (wet > 0.001) { const pre = ctx.createDelay(0.5); pre.delayTime.value = P.tl_pre; const cv = ctx.createConvolver(); cv.normalize = true; cv.buffer = hallBuf(ctx, Math.min(len, P.tl_size * (1 + dist * 0.6)), P.tl_damp * (1 - 0.5 * dist), rnd); const wg = ctx.createGain(); wg.gain.value = wet * 1.6; bus.connect(pre); pre.connect(cv); cv.connect(wg); wg.connect(master); dry.gain.value = 1 - wet * 0.35; }
  if (P.ec_mix > 0.001) { const d = ctx.createDelay(1.5), fb = ctx.createGain(), eg = ctx.createGain(), tone = filt(ctx, "lowpass", 4200, 0.5); d.delayTime.value = P.ec_t; fb.gain.value = P.ec_fb; eg.gain.value = P.ec_mix; bus.connect(d); d.connect(tone); tone.connect(fb); fb.connect(d); tone.connect(eg); eg.connect(master); }
  const t0 = 0.012; if (P.type === "en") schussEnergie(ctx, bus, P, rnd, V, t0); else schussPulver(ctx, bus, P, rnd, V, t0);
  const buf = await ctx.startRendering(), d = buf.getChannelData(0).slice(), fade = Math.min(d.length, Math.floor(0.06 * sr));
  for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  return d;
}
export const spitze = (d) => { let m = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; } return m; };
/* n Schüsse mit leicht verschiedener Zufallsfolge, gemeinsam normalisiert (Verhältnisse bleiben) */
export async function renderVarianten(P, n, norm) {
  const out = []; for (let i = 0; i < n; i++) out.push(await renderShot(P, i));
  const pk = spitze(out[0]) || 1, gain = norm ? 0.95 / pk : 1;
  out.forEach((d) => { for (let i = 0; i < d.length; i++) { const v = d[i] * gain; d[i] = Math.abs(v) > 0.9 ? Math.sign(v) * (0.9 + 0.1 * Math.tanh((Math.abs(v) - 0.9) * 10)) : v; } });
  return out;
}
/* Dauerfeuer als eine Datei: Schüsse im Abstand 60/rpm, Nachhall überlappt */
export function dauerfeuer(vars, rpm, sekunden, maxShots) {
  const step = 60 / rpm, n = Math.max(1, Math.min(maxShots || 600, Math.round(sekunden / step))), L = vars[0].length, total = Math.ceil(((n - 1) * step) * SR) + L, out = new Float32Array(total);
  for (let i = 0; i < n; i++) { const v = vars[i % vars.length], off = Math.round(i * step * SR); for (let k = 0; k < v.length; k++) out[off + k] += v[k]; }
  const pk = spitze(out); if (pk > 0.98) { const g = 0.98 / pk; for (let i = 0; i < out.length; i++) out[i] *= g; }
  return out;
}
export function wav(d, sr) {
  sr = sr || SR; const n = d.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, d[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
  return buf;
}

/* ---------- Live-Wiedergabe in Feuerrate ---------- */
export class Spieler {
  constructor() { this.ctx = null; this.bufs = []; this.rpm = 600; this.burst = 0; this.laeuft = false; this.next = 0; this.i = 0; this.gen = 0; this.onTick = null; this.gain = null; }
  sicher() { if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C({ sampleRate: SR }); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination); } if (this.ctx.state === "suspended") this.ctx.resume(); }
  setze(daten) { this.sicher(); this.bufs = daten.map((d) => { const b = this.ctx.createBuffer(1, d.length, SR); b.getChannelData(0).set(d); return b; }); }
  spiele(i) { if (!this.bufs.length) return; const s = this.ctx.createBufferSource(); s.buffer = this.bufs[i % this.bufs.length]; s.connect(this.gain); s.start(Math.max(this.ctx.currentTime, this.next)); }
  einzel() { this.sicher(); if (!this.bufs.length) return; const s = this.ctx.createBufferSource(); s.buffer = this.bufs[(this.i++) % this.bufs.length]; s.connect(this.gain); s.start(); }
  start(rpm, burst) {
    this.sicher(); this.stop(); this.rpm = rpm; this.burst = burst | 0; this.laeuft = true; this.i = 0; this.next = this.ctx.currentTime + 0.05; const g = ++this.gen; let cnt = 0;
    const tick = () => {
      if (!this.laeuft || g !== this.gen) return;
      while (this.next < this.ctx.currentTime + 0.14) {
        this.spiele(this.i++); cnt++; this.next += 60 / Math.max(1, this.rpm);
        if (this.burst && cnt >= this.burst) { this.laeuft = false; this.onTick && this.onTick(false); return; }
      }
      this.timer = setTimeout(tick, 25);
    };
    tick(); this.onTick && this.onTick(true);
  }
  stop() { this.laeuft = false; this.gen++; clearTimeout(this.timer); this.onTick && this.onTick(false); }
  close() { this.stop(); if (this.ctx) { try { this.ctx.close(); } catch (e) { /* leer */ } this.ctx = null; } }
}
