// ===== save.js · Spielstand: Geld, Zwischenkonto im Laptop, Lernstatistik (Browser-Speicher leaarn-save-v1) =====
// Seit v0.12: Belohnungen aus den Lernspielen landen erst auf dem Zwischenkonto (offen) und kommen beim
// Einsammeln (Knopf im Laptop oder Aufstehen) aufs Spielerkonto (geld).
import { KEYS, store } from "le/core.js";

const DEF = { geld: 0, offen: 0, lern: {}, runden: 0 };
let S = null;
export function save() { if (!S) S = Object.assign({}, DEF, store.get(KEYS.save, {})); return S; }
export function persist() { store.set(KEYS.save, save()); }
export function geld() { return save().geld; }
export function addGeld(n) { const s = save(); s.geld = Math.max(0, Math.round(s.geld + n)); persist(); return s.geld; }
// Finanzbuch (seit v0.28): save.fin = [{ t: Zeitpunkt, k: Kategorie, e: Euro (minus = Ausgabe), n: Name }]
// Kategorien: miete, haus (Kauf), verkauf (Erstattung), essen, kleidung, moebel, sonst. Lernlohn steht weiter in save.log.
export function buchen(k, e, n) { if (!e) return; const s = save(); s.fin = s.fin || []; s.fin.push({ t: Date.now(), k: k, e: Math.round(e), n: n || "" }); if (s.fin.length > 2000) s.fin.splice(0, s.fin.length - 2000); persist(); }
export function zahlen(k, betrag, n) { addGeld(-betrag); buchen(k, -betrag, n); }
export function offen() { return save().offen || 0; }
export function addOffen(n) { const s = save(); s.offen = Math.max(0, Math.round((s.offen || 0) + n)); persist(); return s.offen; }
// Zwischenkonto aufs Spielerkonto, gibt den Betrag zurück
export function einsammeln() { const s = save(), n = s.offen || 0; if (!n) return 0; s.offen = 0; s.geld = Math.round(s.geld + n); persist(); return n; }
// Ergebnis einer Lernrunde speichern: je Fach/Thema Anzahl Runden, beste Punktzahl, Summe richtig/gesamt
export function addRunde(fach, thema, richtig, gesamt, lohn) {
  const s = save(), k = fach + "/" + thema, o = s.lern[k] || (s.lern[k] = { n: 0, best: 0, ok: 0, all: 0, geld: 0 });
  o.n++; o.best = Math.max(o.best, richtig); o.ok += richtig; o.all += gesamt; o.geld += lohn; s.runden++; persist(); return o;
}
// Charakter (seit v0.13): { name, alter, top, pants, shoes, hair } – fehlt er, startet der Charakter-Editor
export function charakter() { return save().char || null; }
export function setCharakter(c) { save().char = c; persist(); }
// Ganzen Spielstand löschen (Geld, Zwischenkonto, Lernstatistik, Charakter). Maps und Häuser aus den Editoren bleiben.
export function reset() { try { localStorage.removeItem(KEYS.save); } catch (e) {} S = null; }
export function stat(fach, thema) { return save().lern[fach + "/" + thema] || null; }
// Fokus (seit v0.17): 0…1. Lädt beim aktiven Lernen (leer → voll in 5 Min.), sinkt in der offenen Welt (voll → leer in 10 Min.).
// Voller Fokus: +15 % auf die Belohnung jedes abgeschlossenen Lernspiels.
export const FOKUS = { laden: 300, entladen: 600, bonus: 0.15 };
export function fokus() { const v = save().fokus; return typeof v === "number" ? Math.max(0, Math.min(1, v)) : 0; }
export function setFokus(v, keep) { save().fokus = Math.max(0, Math.min(1, v)); if (!keep) persist(); }
export const fokusVoll = () => fokus() >= 0.999;
// Hunger (seit v0.20): 1 = satt, 0 = verhungert. Sinkt beim Spielen (nicht in der Pause) von voll auf leer in 60 Minuten.
// Bei 0 wird man ohnmächtig und wacht mit 25 % im eigenen Bett auf. Ab 20 % kommt eine Warnung.
export const HUNGER = { leer: 3600, wach: 0.25, warn: 0.2 };
export function hunger() { const v = save().hunger; return typeof v === "number" ? Math.max(0, Math.min(1, v)) : 1; }
export function setHunger(v, keep) { save().hunger = Math.max(0, Math.min(1, v)); if (!keep) persist(); }
export const euro = (n) => Math.round(n).toLocaleString("de-DE") + " €";
