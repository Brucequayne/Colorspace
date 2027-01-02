// ===== karriere.js · Karriere: Regeln, Preise und Spielstand (seit v0.43) =====
// Keine Oberfläche: laptop.js zeigt an, karriereflug.js wendet die Regeln im Flug an, gruenden.js legt eine Karriere an.
// Alle Zahlen zum Ausbalancieren stehen oben (ECO). Neue Flugzeuge aus standardflugzeuge.js stehen von selbst im Markt; den Preis schätzt schaetzPreis() aus Größe, Plätzen, Zuladung, Tank und Leistung (seit v0.45; fester Preis: Feld preis am Eintrag).
// Auftrag seit v0.61: an = Ansprüche der Passagiere (0 bis 2), em = empfindliche Ware. Die Bewertung (rating) ist bei Fracht der Anteil, der heil ist und bezahlt wird.
// Spielstand KEYS.karriere: { v, name, firma, look, hub (Flughafen-id), stufe, geld, rep, seit, sb (Selbstbeteiligung %), flz: [Flugzeug], akt (id), auftrag, boerse, kero, bei, fin, sum, stat, schaden }
// Flugzeug: { id, typ, art: "pax" | "fracht", kauf, miete, h (Flugstunden), st, ld, ck: { A, B, C, D } (Stand bei letztem Check), sprit (l), z (Zustand), ort: { w: "halle" | "hub" | "platz" | "lage" | "lager", … }, vs (Versicherung: Stufe), vr (bezahlte Sekunden Spielzeit übrig), va (läuft weiter) }
import { store, KEYS, clamp, L2, tl, hash2, PR } from "ef/core.js";
import { STD_PLANES, STD_BASIS } from "ef/standardflugzeuge.js";
import { normPlane, PAX_KG, KEROSIN, startStrecke } from "ef/flugzeug.js";
import { masse, anzahlTriebwerke, fluegelFlaeche } from "ef/planemesh.js";
import { HG, HG_LISTE, HG_MAX, passt } from "ef/hangar.js";
import { airportAt } from "ef/airport.js";

export const ECO = {
  start: 250000, miete: 0.02475,    /* v0.45: Miete je echter Stunde als Anteil am Kaufpreis (v0.66: 1,5 statt 1,2 %, v0.67: nochmal 10 % mehr, v0.77: nochmal 50 % mehr) */
  ruf100: 0.1,   /* v0.77: Zuschlag auf abgeschlossene Aufträge, solange die Reputation auf 100 steht */
  mietStd: [1, 2, 4, 8, 12, 24], mietTank: 0.25,   /* v0.49.91: vorher 45 %. Bei der Rückgabe wird bis hierhin aufgefüllt */
  mietZyk: 25,   /* v0.54: Flight Cycles ohne Unfall für das teuerste Flugzeug, kleinere entsprechend weniger, das billigste keine */
  kaution: 150000, cash: 10000000, code: "282828",
  kerosin: 40,                    /* Grundpreis € je l: bewusst viel höher als echt, weil die Strecken kurz sind und der Preis sonst egal wäre */
  kMin: 0.25, kMax: 2,
  paxFix: 1900, paxKm: 78, tFix: 10000, tKm: 430, beiFix: 5400, beiKm: 250,
  frachter: 1.18,                 /* reine Frachter: bessere Aufträge */
  sitzKg: 24,                     /* Gewicht je Sitz: kostet Zuladung */
  anteil: { fed: 0.05, reif: 0.008, brem: 0.012, tw: 0.1, bein: 0.02, klappe: 0.008, tank: 0.03, pump: 0.012 },   /* Kosten bei 0 % Zustand als Anteil am Kaufpreis (Triebwerk je Stück) */
  checks: { A: [5, 0.005], B: [25, 0.0125], C: [75, 0.025], D: [150, 0.05] },   /* fällig nach Flugstunden, Gebühr als Anteil am Kaufpreis. v0.67: ein Viertel der alten Gebühr, dafür nur noch die Prüfung, Reparaturen kosten extra */
  pflicht: 50,   /* unter diesem Zustand muss ein Teil nach einem Check repariert werden */
  umzug: { field: 500000, reg: 1000000, intl: 2000000 },   /* v0.49.6: HUB verlegen, nach Art des Ziels */
  mietRep: [45, 90],   /* v0.54: Reputation zum Mieten vom billigsten bis zum teuersten Flugzeug im Markt. Man startet mit 50, also reicht das am Anfang nur für das billigste */
  repKm: 0.03, repPax: 2, repOk: 90, repTot: 25, repUnf: 8,   /* v0.49.6: Reputation je km, Zuschlag für Passagiere ohne Beschwerden (Bewertung ab repOk %), Abzug bei Absturz und bei kleinem Unfall */
  fremd: 0.25, tot: 175000, schw: 40000, leicht: 5000,   /* je Opfer (tot v0.49.9; Verletzte zahlt man seit v0.67 selbst, wenn die Versicherung sie nicht deckt; bei Mietflugzeugen nie) */
  holFix: 30000, holKm: 1500
};
export const MARKT = STD_PLANES.filter((p) => !p.nurFrei).map((p) => ({ id: p.id, preis: p.preis || null }));
/* Kaufpreis nach Größe (höchstes Startgewicht), Sitzen, Zuladung, Tank, Schub und Tempo; auf eine halbe Million gerundet. Geeicht am TESTFLUGZEUG (18 Mio) */
export function schaetzPreis(d, n) { const p = 0.92 * (0.06 * d.mtow / 1000 + 0.065 * (d.seats || 0) + 0.15 * d.maxPayload / 1000 + 0.07 * d.tank / 1000 + 0.006 * d.thrust * n) * clamp((d.vmax || 800) / 870, 0.4, 1.6); return Math.max(1, Math.round(p * 2)) * 500000; }
/* Versicherungen (v0.67), je Spielstunde mit diesem Flugzeug. p = Anteil am Kaufpreis, sb = Selbstbeteiligung, tot / verl = Zahlungen an Opfer gedeckt, tech = zahlt nur, wenn die Technik versagt hat */
export const VERS = { bronze: { p: 0.0015, sb: 0.02, tech: 1 }, silber: { p: 0.004, sb: 0.02 }, gold: { p: 0.0055, sb: 0.01, verl: 1 }, platin: { p: 0.008, sb: 0, verl: 1, tot: 1 } };
export const CHECKS = ["A", "B", "C", "D"];
export const WAREN = { pax: [L2("Geschäftsreisende", "Business travellers"), L2("Urlauber", "Holidaymakers"), L2("Sportteam und Fans", "Sports team and fans"), L2("Messegäste", "Trade fair guests"), L2("Reisegruppe", "Tour group"), L2("Pendler", "Commuters"), L2("Kreuzfahrtgäste", "Cruise guests")], fracht: [L2("Maschinenteile", "Machine parts"), L2("Medikamente", "Medicine"), L2("Post und Pakete", "Mail and parcels"), L2("Frische Ware", "Fresh produce"), L2("Elektronik", "Electronics"), L2("Autoteile", "Car parts"), L2("Bühnentechnik", "Stage equipment"), L2("Hilfsgüter", "Relief goods"), L2("Glas und Porzellan", "Glass and porcelain"), L2("Kunstwerke", "Works of art"), L2("Laborgeräte", "Laboratory equipment")] };
/* v0.61: Ansprüche der Passagiere (m.an: 0 entspannt, 1 normal, 2 anspruchsvoll) und empfindliche Ware (m.em). geld = Zuschlag, f = wie schnell die Bewertung sinkt, tol = wie viel Schräglage und Sinkflug sie hinnehmen, sink = Aufsetzen in m/s, ab dem es etwas kostet, hart = Faktor dafür */
export const ANSPRUCH = [{ geld: 0.92, f: 0.55, tol: 1.2, sink: 2.2, hart: 0.7 }, { geld: 1, f: 1, tol: 1, sink: 1.7, hart: 1 }, { geld: 1.15, f: 1.5, tol: 0.87, sink: 1.35, hart: 1.5 }];
export const WARE = { normal: { f: 0.5, tol: 1.1, sink: 2.2, hart: 0.8 }, em: { geld: 1.25, f: 1, tol: 0.95, sink: 1.2, hart: 2 }, anteil: 0.35, bonus: 0.05 };   /* bonus: Zuschlag, wenn 100 % heil ankommen */
const W_EM = [1, 4, 6, 8, 9, 10], W_OK = [0, 2, 3, 5, 7], TYP_AN = [0.15, 0, -0.18, 0.12, -0.08, 0, 0.1];
export const regeln = (m) => (m.art === "pax" ? ANSPRUCH[m.an == null ? 1 : m.an] || ANSPRUCH[1] : m.em ? WARE.em : WARE.normal);
/* Was für die Ladung heil angekommen ist: Fracht wird nach dem heilen Anteil bezahlt */
export const heil = (m) => Math.round(clamp(m.rating == null ? 100 : m.rating, 0, 100));
export const euro = (n) => { const v = Math.round(n); return (PR.lang === "en" ? (v < 0 ? "−€" : "€") : "") + (PR.lang === "en" ? Math.abs(v) : v).toLocaleString(PR.lang === "en" ? "en" : "de-DE") + (PR.lang === "en" ? "" : " €"); };
export const zahl = (n, d) => (+n).toLocaleString(PR.lang === "en" ? "en" : "de-DE", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const jetzt = () => Date.now(), kid = () => Math.random().toString(36).slice(2, 9);

// ---------- Spielstand ----------
let S = null;
export function karriere() { if (S) return S; const o = store.get(KEYS.karriere, null); if (o && o.v === 1 && Array.isArray(o.flz)) {
  S = o; S.flz.forEach((f) => { const s = STD_PLANES.find((p) => p.alt && p.alt.indexOf(f.typ) >= 0); if (s) f.typ = s.id; if (f.miete && !f.mBis) { f.mBis = jetzt() + 36e5; f.mStd = 1; f.mGeld = 0; } if (f.ver) { if (f.ver > jetzt()) { f.vs = "silber"; f.vr = Math.round(Math.min(4, (f.ver - jetzt()) / 6048e5) * 20) * 3600; f.va = 0; } delete f.ver; } if (f.zy == null) f.zy = Math.min(f.st || 0, f.ld || 0); });
  /* v0.49.91: Flight Cycles für laufende Karrieren schätzen: Landungen der vorhandenen Flugzeuge, mindestens die erledigten Aufträge; seit dem letzten Unfall zählen die Aufträge danach */
  if (S.stat.zy == null) { S.stat.zy = Math.max(S.stat.fluege || 0, S.flz.reduce((a, f) => a + f.zy, 0)); const u = S.schaden ? S.schaden.t : 0; S.serie = u ? S.fin.filter((q) => q.k === "auftrag" && q.t > u).length : S.stat.zy; }   /* v0.45: alte Kennungen, alte Mietflugzeuge laufen noch eine Stunde */
} if (S) statNeu(S); return S; }
/* v0.77: neue Zähler. Was schon bekannt ist, wird übernommen: Auftrags-Kilometer, Flugstunden der vorhandenen Flugzeuge, getankte Liter und angeflogene Flughäfen aus dem Kontobuch (letzte 400 Buchungen) */
function statNeu(S) {
  const s = S.stat; if (s.kmF == null) { s.kmF = s.km || 0; s.sek = Math.round(S.flz.reduce((a, f) => a + (f.h || 0), 0) * 3600); s.l = S.fin.reduce((a, q) => a + (q.k === "kerosin" && /^[\d.,]+ l$/.test(q.n) ? +q.n.replace(/\D/g, "") || 0 : 0), 0); s.ap = {}; S.fin.forEach((q) => { const m = q.k === "auftrag" && / → (.+)$/.exec(q.n || ""); if (m) { const n = m[1].replace(/ · Co-Pilot$/, "").trim(); s.ap[n] = (s.ap[n] || 0) + 1; } }); }
  if (!S.mf) { S.mf = {}; MIET_FREI.forEach((id) => { const n = (STD_PLANES.find((p) => p.id === id) || { def: {} }).def.name; if (S.serie >= mietZyk(id) || (n && S.fin.some((q) => q.k === "miete" && String(q.n).indexOf(n) === 0))) S.mf[id] = 1; }); }
}
/* Lieblingsflughafen: die meisten Landungen */
export const liebling = () => { const a = (S.stat && S.stat.ap) || {}, k = Object.keys(a).sort((x, y) => a[y] - a[x])[0]; return k ? [k, a[k]] : null; };
export function sichern() { if (S) store.set(KEYS.karriere, S); }
export function loeschen() { S = null; store.remove(KEYS.karriere); }
/* Spielstand aus einer Datei (v0.60, spielstand.js). Klappt das Speichern nicht, bleibt der bisherige */
export function einsetzen(s) { const alt = S; if (store.set(KEYS.karriere, s) === false) { S = alt; sichern(); return false; } S = null; return !!karriere(); }
export function gruenden(o) {
  S = { v: 1, name: o.name, firma: o.firma, look: o.look, hub: o.hub, stufe: 0, serie: 0, geld: ECO.start, rep: 50, seit: jetzt(), sb: 1, flz: [], akt: null, auftrag: null, boerse: null, kero: { last: [] }, bei: {}, fin: [], sum: {}, stat: { zy: 0, fluege: 0, pax: 0, t: 0, km: 0, abst: 0, kmF: 0, sek: 0, l: 0, ap: {} }, mf: {}, schaden: null };
  S.fin.push({ t: jetzt(), k: "start", e: ECO.start, n: "" }); sichern(); return S;
}
/* k = Art für die Übersicht: auftrag, kerosin, wartung, check, kauf, miete, vers, hangar, schaden, bonus … */
export function buchen(k, e, n) { e = Math.round(e); if (!e) return S.geld; S.geld += e; S.sum[k] = (S.sum[k] || 0) + e; S.fin.push({ t: jetzt(), k: k, e: e, n: n || "", s: S.geld }); if (S.fin.length > 400) S.fin.splice(0, S.fin.length - 400); sichern(); try { window.dispatchEvent(new CustomEvent("ef-geld", { detail: { e: e, k: k } })); } catch (x) {} return S.geld; }
export function ruf(d) { const a = S.rep; S.rep = clamp(Math.round((S.rep + d) * 100) / 100, 0, 100); sichern(); return S.rep - a; }
/* Reputation für einen abgelieferten Auftrag (v0.49.6): { km, plus, ab }. Unter 50 % Bewertung zählt er nicht als erfolgreich */
export const repKm = (m) => Math.round(m.km * ECO.repKm * 100) / 100;
export function lohn(m, r) { return r < 50 ? { km: 0, plus: 0, ab: m.art === "pax" && r < 30 ? -5 : -2 } : { km: repKm(m), plus: m.art === "pax" && r >= ECO.repOk ? ECO.repPax : 0, ab: 0 }; }

// ---------- Flugzeuge ----------
const DEF = {};
/* Grunddaten eines Flugzeugtyps: Definition, Maße, Triebwerke, Preis */
export function typ(id) {
  if (DEF[id]) return DEF[id]; const s = STD_PLANES.find((p) => p.id === id) || STD_BASIS, m = MARKT.find((q) => q.id === id) || MARKT[0], d = normPlane(s.def), M = masse(d.mdl), n = Math.max(1, anzahlTriebwerke(d.mdl));
  return (DEF[id] = { id: id, name: d.name, d: d, preis: m.preis || schaetzPreis(d, n), L: M.L, B: M.span, H: M.H, n: n, S: fluegelFlaeche(d.mdl), sitze: d.seats || 0 });
}
/* Definition für den Flug: Passagierversion hat Sitze (kosten Zuladung), Frachtversion keine */
export function flugDef(f) { const T = typ(f.typ), d = normPlane(JSON.parse(JSON.stringify(T.d))), pax = f.art === "pax"; d.seats = pax ? T.sitze : 0; const sg = pax ? T.sitze * ECO.sitzKg : 0; d.mass += sg; d.maxPayload = Math.max(0, d.maxPayload - sg); d.pax = 0; d.cargo = 0; return d; }
/* v0.49.91: Werte je Typ und Version nur einmal ausrechnen. Vorher wurde dafür jedes Mal das ganze 3D-Modell kopiert, beim Öffnen der Aufträge über 100-mal (rund 1 s Stillstand) */
const FIX = {};
function fest(f) { const k = f.typ + f.art; return FIX[k] || (FIX[k] = { d: Object.assign(flugDef(f), { mdl: null }), s: new Map() }); }
export function kapazitaet(f) { const d = fest(f).d; return { pax: d.seats, kg: d.maxPayload, mtow: d.mtow, oew: d.mass, tank: d.tank }; }
/* Startstrecke bei Startgewicht kg, auf 100 kg genau gemerkt */
function strecke(f, m) { const Q = fest(f), T = typ(f.typ), g = Math.ceil(m / 100) * 100; if (!Q.s.has(g)) Q.s.set(g, startStrecke(Q.d, T.n, T.S, g)); return Q.s.get(g); }
export const flugzeug = (id) => S.flz.find((f) => f.id === id) || null;
/* eigener Name eines Flugzeugs (v0.77), sonst der Typ */
export const flzName = (f) => f.nm || typ(f.typ).name;
export function taufen(f, n) { n = String(n || "").replace(/[<>]/g, "").trim().slice(0, 28); if (n && n !== typ(f.typ).name) f.nm = n; else delete f.nm; sichern(); }
export const aktiv = () => (S && S.akt ? flugzeug(S.akt) : null);
const zNeu = (n) => ({ fed: 100, reif: 100, brem: 100, tw: new Array(n).fill(100), tl: {}, tank: 100, pump: new Array(n).fill(100) });
export function neuesFlugzeug(id, art, miete) { const T = typ(id), f = { id: kid(), typ: id, art: art, kauf: T.preis, miete: !!miete, seit: jetzt(), h: 0, st: 0, ld: 0, zy: 0, ck: { A: 0, B: 0, C: 0, D: 0 }, sprit: Math.round(T.d.tank * (miete ? ECO.mietTank : 0.3)), z: zNeu(T.n), ort: { w: "hub" } }; return f; }
export const imHangar = (f) => { const T = typ(f.typ); return passt(HG[HG_LISTE[S.stufe]], T.B, T.L, T.H); };
export function kaufen(id, art, vs) { const T = typ(id), v = VERS[vs] ? Math.round(T.preis * VERS[vs].p / 100) * 100 : 0; if (S.geld < T.preis + v) return null; const f = neuesFlugzeug(id, art); S.flz.push(f); buchen("kauf", -T.preis, T.name); if (v) versichern(f, vs); const a = aktiv(); if (!a || (!a.miete && amHub(a))) stellen(f); else f.ort = { w: "lager" }; sichern(); return f; }
/* Restwert: sinkt mit Zustand und Stunden */
export function wert(f) { const z = f.z, m = (z.fed + z.reif + z.brem) / 300;   /* v0.67: nur was man sieht, sonst verriete der Preis den versteckten Zustand */ return Math.round(f.kauf * clamp(0.72 - Math.min(0.25, f.h * 0.0015), 0.4, 0.72) * (0.55 + 0.45 * m) / 1000) * 1000; }
export function verkaufen(f) { const w = wert(f); S.flz = S.flz.filter((q) => q !== f); if (S.akt === f.id) S.akt = null; buchen("verkauf", w, typ(f.typ).name); return w; }
export const amHub = (f) => f && f.ort && (f.ort.w === "halle" || f.ort.w === "hub" || f.ort.w === "lager" || f.ort.ap === S.hub);
/* aktives Flugzeug am HUB: in die Halle, wenn es passt, sonst auf den Parkplatz davor; das bisherige geht ins Lager */
export function stellen(f) { S.flz.forEach((q) => { if (q !== f && (q.ort.w === "halle" || q.ort.w === "hub" || (S.akt === q.id && amHub(q)))) q.ort = { w: "lager" }; }); f.ort = { w: imHangar(f) ? "halle" : "hub" }; S.akt = f.id; sichern(); }

// ---------- Zustand, Wartung, Checks ----------
export const ART_N = { fed: L2("Federung", "Suspension"), reif: L2("Reifen", "Tyres"), brem: L2("Bremsen", "Brakes"), tw: L2("Triebwerk", "Engine"), bein: L2("Fahrwerksbein", "Landing gear leg"), klappe: L2("Klappen / Luftbremsen", "Flaps / airbrakes"), tank: L2("Tank", "Fuel tank"), pump: L2("Kraftstoffpumpe", "Fuel pump") };
/* Mängelliste: { k, n, v (%), e (€) } */
export function maengel(f) {
  const z = f.z, P = f.kauf, A = ECO.anteil, o = [], add = (k, n, v, a, neu) => { if (v < 99.95) o.push({ k: k, n: n, v: v, e: Math.round(P * a * (neu ? 1 : 1 - v / 100)) }); };   /* neu (v0.61): Reifen und Bremsen werden ersetzt, das kostet immer gleich viel, egal wie abgefahren sie sind */
  add("fed", tl(ART_N.fed), z.fed, A.fed); add("reif", tl(ART_N.reif), z.reif, A.reif, true); add("brem", tl(ART_N.brem), z.brem, A.brem, true); const N = z.nam || []; z.tw.forEach((v, i) => add("tw" + i, tl(ART_N.tw) + " " + (N[i] || i + 1), v, A.tw));
  if (z.tank != null) add("tank", tl(ART_N.tank), z.tank, A.tank); (z.pump || []).forEach((v, i) => add("pump" + i, tl(ART_N.pump) + " " + (N[i] || i + 1), v, A.pump));
  const T = z.tl || {}; let b = 0, bn = 0, k = 0, kn = 0; Object.keys(T).forEach((x) => { const q = T[x], v = Array.isArray(q) ? q[0] : q.v, h = Array.isArray(q) ? q[1] != null : q.f != null, s = (100 - v) + (h ? 40 : 0); if (s < 0.05) return; if (/^g/.test(x)) { b += s; bn++; } else { k += s; kn++; } });
  if (bn) o.push({ k: "bein", n: tl(ART_N.bein) + (bn > 1 ? " ×" + bn : ""), v: Math.max(0, 100 - b / bn), e: Math.round(P * A.bein * b / 100) }); if (kn) o.push({ k: "klappe", n: tl(ART_N.klappe) + (kn > 1 ? " ×" + kn : ""), v: Math.max(0, 100 - k / kn), e: Math.round(P * A.klappe * k / 100) }); return o;
}
export function heilen(f, k) { const z = f.z, R = f.bef; if (R) { R.k = R.k.filter((q) => q !== k); R.p = R.p.filter((q) => q !== k); const q = R.L.find((x) => x.k === k); if (q) q.v = 100; } if (k === "alle") { const N = z.nam; f.z = zNeu(z.tw.length); f.z.nam = N; return; } if (k === "fed" || k === "reif" || k === "brem") z[k] = 100; else if (/^tw\d/.test(k)) z.tw[+k.slice(2)] = 100; else if (k === "tank") z.tank = 100; else if (/^pump\d/.test(k)) z.pump[+k.slice(4)] = 100; else Object.keys(z.tl || {}).forEach((x) => { if ((/^g/.test(x) ? "bein" : "klappe") === k) delete z.tl[x]; }); }
export const checkRest = (f, c) => ECO.checks[c][0] - (f.h - (f.ck[c] || 0));
export const faellig = (f) => (f.miete ? [] : CHECKS.filter((c) => checkRest(f, c) <= 0));
export const checkGebuehr = (f, c) => Math.round(f.kauf * ECO.checks[c][1]);
/* v0.67: Ein Check prüft nur. f.bef = Ergebnis: { c, h (Flugstunden), t, L: [{ k, n, v }] alle geprüften Teile, k: was sich reparieren lässt, p: Pflicht (unter 50 %) }. Der A-Check sieht die Triebwerke nicht an.
   Ohne Check sieht man nur SICHT. Nach dem nächsten Flug gilt das Ergebnis nur noch zum Nachlesen, Pflicht-Reparaturen bleiben offen */
export const SICHT = ["fed", "reif", "brem"];
export function pruefliste(f, c) { const z = f.z, N = z.nam || [], M = maengel(f), o = SICHT.map((k) => ({ k: k, n: tl(ART_N[k]), v: z[k] })), v = (k) => { const q = M.find((x) => x.k === k); return q ? q.v : 100; }; if (c !== "A") z.tw.forEach((x, i) => o.push({ k: "tw" + i, n: tl(ART_N.tw) + " " + (N[i] || i + 1), v: x })); o.push({ k: "tank", n: tl(ART_N.tank), v: z.tank == null ? 100 : z.tank }); (z.pump || []).forEach((x, i) => o.push({ k: "pump" + i, n: tl(ART_N.pump) + " " + (N[i] || i + 1), v: x })); o.push({ k: "bein", n: tl(ART_N.bein), v: v("bein") }, { k: "klappe", n: tl(ART_N.klappe), v: v("klappe") }); return o; }
export const frisch = (f) => !!(f.bef && Math.abs(f.h - f.bef.h) < 0.02);
/* was man jetzt reparieren kann, mit Preis */
export function reparierbar(f) { const R = f.bef, fr = frisch(f); return maengel(f).filter((q) => SICHT.includes(q.k) || (R && (R.p.includes(q.k) || (fr && R.k.includes(q.k))))); }
export const pflicht = (f) => (f && f.bef && !f.miete ? f.bef.p : []);
export function checkMachen(f, c) { const e = checkGebuehr(f, c); if (S.geld < e) return false; buchen("check", -e, c + "-Check · " + typ(f.typ).name); const L = pruefliste(f, c), alt = pflicht(f), hin = maengel(f).filter((q) => L.some((x) => x.k === q.k)); f.bef = { c: c, h: f.h, t: jetzt(), L: L, k: hin.map((q) => q.k), p: hin.filter((q) => q.v < ECO.pflicht || alt.includes(q.k)).map((q) => q.k) }; alt.forEach((k) => { if (!f.bef.p.includes(k)) f.bef.p.push(k); }); CHECKS.slice(0, CHECKS.indexOf(c) + 1).forEach((x) => { f.ck[x] = f.h; }); sichern(); return true; }
/* Schnellwartung auf jedem Parkplatz: Reifen, Bremsen, Tank voll */
export function schnell(f, tankVoll) { const M = maengel(f).filter((q) => q.k === "reif" || q.k === "brem"), l = tankVoll === false ? 0 : Math.max(0, typ(f.typ).d.tank - f.sprit); return { m: M, teile: M.reduce((a, q) => a + q.e, 0), l: l, sprit: l * kerosin() }; }
export function versichert(f) { return f.vr > 0 && !!VERS[f.vs]; }
/* f.vs = Stufe, f.vr = bezahlte Sekunden Spielzeit, f.va = nach jeder Stunde von selbst weiter. Die Uhr läuft nur, solange man mit diesem Flugzeug spielt. Alte Wochen (vor v0.67) wurden in 20 Spielstunden Silber je Woche umgerechnet. Wechsel: der Rest der Stunde wird angerechnet */
export const versStufe = (f) => (VERS[f.vs] ? f.vs : "silber");
export const versPreis = (f, vs) => Math.round(f.kauf * VERS[vs].p / 100) * 100;
export const versRest = (f) => (versichert(f) ? Math.round(versPreis(f, versStufe(f)) * f.vr / 3600) : 0);
export function versKosten(f, vs) { return versPreis(f, vs) - (versichert(f) && versStufe(f) !== vs ? versRest(f) : 0); }
export function versichern(f, vs) { const e = versKosten(f, vs); if (!VERS[vs] || S.geld < e) return false; f.vr = 3600; f.vs = vs; f.va = 1; buchen("vers", -e, typ(f.typ).name + " · 1 h"); sichern(); return true; }
export function versSchalten(f, an) { f.va = an ? 1 : 0; sichern(); }
/* s Sekunden gespielt. Gibt "aus" zurück, wenn der Schutz gerade endet */
export function versTick(f, s) { if (f && f.vg > 0) f.vg = Math.max(0, f.vg - s); if (!f || f.miete || !versichert(f)) return null; f.vr -= s; if (f.vr > 0) return null; const e = versPreis(f, f.vs); if (f.va && S.geld >= e) { f.vr += 3600; buchen("vers", -e, typ(f.typ).name + " · 1 h"); return null; } f.vr = 0; f.va = 0; sichern(); return "aus"; }
/* v0.73.1: Nur ein Schadensfall je Spielstunde, in jeder Stufe. f.vg = Sekunden Spielzeit, bis die Versicherung wieder zahlt (läuft in versTick, auch ohne Schutz; Kündigen, Wechseln oder ein Ersatzflugzeug ändern nichts daran) */
export const VERS_SPERRE = 3600;
export const versGesperrt = (f) => (f && f.vg > 0 ? f.vg : 0);
/* greift die Versicherung bei diesem Unfall? */
const deckung = (f, tech) => { const V = f && !f.miete && versichert(f) && !versGesperrt(f) ? VERS[versStufe(f)] : null; return V && (!V.tech || tech) ? V : null; };
export const totFrei = (f, tech) => { const V = deckung(f, tech); return !!(V && V.tot); };

// ---------- Kerosinpreis ----------
/* läuft mit der echten Zeit, auch wenn das Spiel zu ist. Drei Wellen (3 h, 50 min, 15 min); meist in der Mitte, Tief und Spitze sind selten */
const welle = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash2(i, 77, s) * (1 - u) + hash2(i + 1, 77, s) * u; };
export function kerosinFaktor(t) { const h = (t == null ? jetzt() : t) / 36e5 - 480000, n = (welle(h / 3, 3) * 0.5 + welle(h / 0.85, 7) * 0.33 + welle(h * 4, 11) * 0.17 - 0.5) * 2, a = Math.min(1, Math.pow(Math.abs(n) / 0.78, 1.35)); return n < 0 ? 1 - (1 - ECO.kMin) * a : 1 + (ECO.kMax - 1) * a; }
export const kerosin = (t) => Math.round(ECO.kerosin * kerosinFaktor(t) * 100) / 100;
export function tanken(f, l) { l = Math.max(0, Math.min(l, typ(f.typ).d.tank - f.sprit)); const p = kerosin(); if (l < 1) return 0; l = Math.min(l, Math.max(0, S.geld) / p); if (l < 1) return 0; f.sprit += l; buchen("kerosin", -l * p, zahl(l) + " l"); S.kero.last.push({ t: jetzt(), p: p, l: Math.round(l) }); if (S.kero.last.length > 30) S.kero.last.shift(); sichern(); return l; }

// ---------- Flughäfen und Hangars ----------
export const halleAn = (world, ap) => world.objs.hl.find((o) => { const f = airportAt(world, o.e.x, o.e.z); return f && f.ap.id === ap; }) || null;
/* Flughäfen, die als HUB taugen: Hangar gesetzt, Piste und Parkplatz vorhanden */
export const hubs = (world) => (world.apInfo || []).filter((f) => f.rwys.length && halleAn(world, f.ap.id));
export const ziele = (world) => (world.apInfo || []).filter((f) => f.rwys.length && (f.park.length || halleAn(world, f.ap.id)));   /* ohne Parkplatz zählt der Vorplatz eines Hangars */
export const info = (world, id) => (world.apInfo || []).find((f) => f.ap.id === id) || null;
export const distanz = (world, a, b) => { const A = info(world, a), B = info(world, b); return A && B ? Math.hypot(A.cx - B.cx, A.cz - B.cz) / 1000 : 0; };
export const apName = (world, id) => { const f = info(world, id); return f ? f.ap.name.trim() : "?"; };
export const bahn = (f) => f.rwys.reduce((m, r) => Math.max(m, r.len), 0);

// ---------- Aufträge ----------
const wuerfel = (a, b) => a + Math.random() * (b - a), pick = (L) => L[Math.floor(Math.random() * L.length)];
/* gr (v0.54): "mini" = passt in das kleinste Flugzeug (ohne Mindest-Ruf, je Kopf etwas besser bezahlt), "schwer" = nur für die ganz großen, von und zu langen Pisten */
const MINI = { pax: [4, 12], t: [0.3, 1.2], bon: 1.3 }, SCHWER = { pax: [150, 200], t: [35, 75], bahn: 1800 }, VOLL = { pax: [220, 345] };   /* "voll" (v0.55) = Großraumflug für die HL-8, gleiche Pisten wie "schwer" */
/* v0.67: Reputation und Größe hängen zusammen. q = Größe 0…1 (189 Plätze oder 34 t = 1). Kleine Aufträge bekommt jeder, für volle Maschinen braucht man 60 bis 85 ★; mit der Reputation steigt auch der Preis je Kopf (bon).
   Je besser der eigene Ruf, desto mehr große Aufträge stehen in der Liste (groesse) */
const repFuer = (q) => { const r = 78 * Math.pow(q, 0.85) - 6 + wuerfel(-9, 9); return r < 8 ? 0 : Math.round(clamp(r, 0, 90)); };
const groesse = () => Math.pow(Math.random(), 1.7 - clamp(S.rep, 0, 100) / 100 * 1.15);
/* reg = Regionalauftrag (v0.49): klein genug für ein Flugzeug mit 48 Plätzen, Ziel möglichst mit Piste ab 1.000 m, öfter ohne Mindest-Ruf */
function neuerAuftrag(world, A, Z, reg, ziel, art, gr) {   /* ziel, art (v0.52): fester Zielflughafen und "pax" | "fracht" für Linien */
  const Z0 = Z.filter((q) => q !== A), ZL = gr && gr !== "mini" ? Z0.filter((q) => bahn(q) >= SCHWER.bahn) : Z0, B = ziel || pick(ZL.length ? ZL : Z0), km = Math.max(1, distanz(world, A.ap.id, B.ap.id)), kurz = Math.min(bahn(A), bahn(B)) < 1000, pax = art ? art === "pax" : Math.random() < 0.52, g = groesse(), klein = reg || kurz || A.ap.kind === "field" || B.ap.kind === "field";
  const G0 = gr === "mini" ? MINI : gr === "voll" ? VOLL : gr ? SCHWER : null, menge = pax ? Math.round(G0 ? wuerfel(G0.pax[0], G0.pax[1]) : klein ? wuerfel(kurz ? 6 : 8, kurz ? 24 : 45) : 8 + 181 * g) : Math.round((G0 ? wuerfel(G0.t[0], G0.t[1]) : klein ? wuerfel(kurz ? 0.6 : 1, kurz ? 2.8 : reg ? 5 : 6) : 1 + 33 * g) * 10) / 10;
  const rep = gr === "mini" ? 0 : gr ? Math.round(clamp(66 + (pax ? (menge - 150) / 195 : (menge - 35) / 40) * 22 + wuerfel(-4, 5), 62, 92)) : repFuer(clamp(pax ? menge / 189 : menge / 34, 0, 1)), bon = (1 + Math.max(0, rep - 35) / 100 * 1.1) * wuerfel(0.88, 1.14) * (gr === "mini" ? MINI.bon : 1);
  const m = { id: kid(), art: pax ? "pax" : "fracht", a: A.ap.id, b: B.ap.id, km: Math.round(km * 10) / 10, rep: rep, bis: jetzt() + wuerfel(14, 48) * 6e4, w: 0 };
  if (pax) { m.w = Math.floor(Math.random() * WAREN.pax.length); const q = rep / 100 * 0.9 + Math.random() * 0.7 + TYP_AN[m.w]; m.an = q < 0.38 ? 0 : q < 0.85 ? 1 : 2; } else { if (Math.random() < WARE.anteil) m.em = 1; m.w = pick(m.em ? W_EM : W_OK); }   /* v0.61: bessere Aufträge haben eher anspruchsvolle Gäste */
  if (reg) m.reg = 1; if (gr) m.gr = gr; if (pax) { m.n = menge; m.geld = m.n * (ECO.paxFix + ECO.paxKm * km) * bon; } else { m.t = menge; m.geld = m.t * (ECO.tFix + ECO.tKm * km) * ECO.frachter * bon; }
  m.geld = Math.round(m.geld * (regeln(m).geld || 1) / 500) * 500; return m;
}
/* v0.52: Im Multiplayer kommt die Liste beim Gast vom Host (multiplayer.js): NETZ.gast = { liste() } */
export const NETZ = { gast: null };
/* Auftrag aus der eigenen Liste nehmen (ein Mitspieler hat ihn angenommen) */
export function boerseWeg(id) { if (S.boerse) { S.boerse.l = S.boerse.l.filter((q) => q.id !== id); sichern(); } }
/* Linien (v0.52): Jeder Flughafen hat zwei Ziele, zu denen gleich mehrere Aufträge gehen, damit man zu zweit dieselbe Strecke fliegen kann. Die Ziele wechseln nach 40 bis 70 min */
const LINIE = [["pax", true], ["pax", true], ["fracht", true], ["pax", false], ["pax", true, "mini"], ["fracht", true, "mini"]];   /* [Art, klein, Größe] je Linie; die beiden letzten (v0.54) für das kleinste Flugzeug */
function linien(world, Z) {
  const t = jetzt(), G = S.lin || (S.lin = {}); Z.forEach((A) => { const q = G[A.ap.id]; if (q && q.bis > t && q.z.every((i) => Z.some((f) => f.ap.id === i))) return; const L0 = Z.filter((f) => f !== A), L1 = L0.filter((f) => distanz(world, A.ap.id, f.ap.id) >= 20), L = L1.length > 1 ? L1 : L0, M = (L.length > 1 ? L : Z.filter((f) => f !== A)).slice(), z = []; while (z.length < 2 && M.length) z.push(M.splice(Math.floor(Math.random() * M.length), 1)[0].ap.id); G[A.ap.id] = { bis: t + wuerfel(40, 70) * 6e4, z: z }; }); return G;
}
/* v0.61: Ziele gleichmäßig verteilen: eins von denen, zu denen aus dieser Gruppe L gerade am wenigsten geht */
const seltenstes = (Z, L) => { const n = Z.map((f) => L.filter((m) => m.b === f.ap.id).length), k = Math.min(...n); return pick(Z.filter((f, i) => n[i] === k)); };
/* Auftragsbörse: je Flughafen 9 gemischte Aufträge, dazu zu JEDEM anderen Flughafen ein kleiner Regionalauftrag und je ein ganz kleiner für Passagiere und Fracht (seit v0.61, vorher Zufall und nie zu Pisten unter 1.000 m), an langen Pisten 5 ganz große (v0.54, v0.55). Abgelaufene werden ersetzt */
export function boerse(world) {
  if (NETZ.gast) return NETZ.gast.liste(); if (!world) return S.boerse ? S.boerse.l : [];
  const Z = ziele(world); if (Z.length < 2) return []; const ids = new Set(Z.map((f) => f.ap.id)), t = jetzt(); if (S.boerse && S.boerse.v !== 67) S.boerse = null;   /* v0.67: Liste nach den neuen Regeln neu würfeln */
  let L = (S.boerse && S.boerse.l || []).filter((m) => m.bis > t && ids.has(m.a) && ids.has(m.b));
  Z.forEach((A) => {
    const da = L.filter((m) => m.a === A.ap.id && m.ln == null), Z0 = Z.filter((f) => f !== A), zahl = (f) => da.filter(f).length, neu = (...q) => { const m = neuerAuftrag(world, A, Z, ...q); L.push(m); da.push(m); }; let i;
    for (i = zahl((m) => !m.reg && !m.gr); i < 9; i++) neu(false, seltenstes(Z0, da.filter((m) => !m.reg && !m.gr)));
    Z0.forEach((B) => { const zu = da.filter((m) => m.b === B.ap.id && m.reg); for (const art of ["pax", "fracht"]) if (!zu.some((m) => m.gr === "mini" && m.art === art)) neu(true, B, art, "mini"); if (!zu.some((m) => !m.gr)) { const R = da.filter((m) => m.reg && !m.gr), p = R.filter((m) => m.art === "pax").length; neu(true, B, p * 2 <= R.length ? "pax" : "fracht"); } });
    if (bahn(A) >= SCHWER.bahn && Z.some((q) => q !== A && bahn(q) >= SCHWER.bahn)) for (const [art, n, gr] of [["pax", 1, "schwer"], ["pax", 2, "voll"], ["fracht", 2, "schwer"]]) for (i = zahl((m) => m.gr === gr && m.art === art); i < n; i++) L.push(neuerAuftrag(world, A, Z, false, null, art, gr));
  });
  { const G = linien(world, Z); Z.forEach((A) => G[A.ap.id].z.forEach((b) => { const B = Z.find((f) => f.ap.id === b); LINIE.forEach((q, i) => { if (L.some((m) => m.a === A.ap.id && m.b === b && m.ln === i)) return; const m = neuerAuftrag(world, A, Z, q[1], B, q[0], q[2]); m.ln = i; L.push(m); }); })); }
  S.boerse = { l: L, v: 67 }; return L;
}
export const kg = (m) => (m.art === "pax" ? m.n * PAX_KG : m.t * 1000);
/* Warum geht dieser Auftrag mit dem Flugzeug f nicht? null = geht */
export function hindernis(world, m, f) {
  if (m.rep > S.rep) return "rep"; if (!f) return null; const K = kapazitaet(f); if (m.art !== f.art) return m.art === "pax" ? "sitze" : "frachter"; if (m.art === "pax" && m.n > K.pax) return "gross"; if (kg(m) > K.kg) return "gross"; if (faellig(f).length) return "check"; if (pflicht(f).length) return "pfl";
  const d = fest(f).d, s = strecke(f, Math.min(d.mtow, d.mass + kg(m) + d.tank * KEROSIN * 0.35)), A = info(world, m.a), B = info(world, m.b); if (A && B && isFinite(s) && Math.min(bahn(A), bahn(B)) < s) return "bahn"; return null;
}
export function annehmen(world, m) {
  const G = S.auftrag; if ((G && !(G.vt && !G.st && G.art === m.art && G.a === m.a && G.b === m.b)) || m.rep > S.rep || !aktiv()) return false;   /* v0.66: ein leerer Flug für einen Großauftrag nimmt noch einen Einzelauftrag auf derselben Strecke dazu */
  S.auftrag = Object.assign({}, m, { st: 0, rating: 100, seit: jetzt() }); if (S.boerse) S.boerse.l = S.boerse.l.filter((q) => q.id !== m.id); sichern(); return true;
}
/* v0.61.1: Landegebühr nach Art des Flughafens und längster Piste, 1.000 bis 6.000 €, für jedes Flugzeug gleich. Ein Go-around kostet dasselbe noch einmal */
export const landeGeb = (f) => { const g = { field: [1000, 0.4, 1500], reg: [2000, 0.6, 3500], intl: [4000, 0.6, 6000] }[f.ap.kind] || [2000, 0.6, 3500]; return Math.round(Math.min(g[2], g[0] + bahn(f) * g[1]) / 100) * 100; };
/* Während eines Auftrags wird gesammelt (m.geb: { a: Flughafen, e: €, k: "l" Landung | "g" Go-around }) und am Ende abgerechnet, sonst gleich gebucht */
export function gebuehr(world, f, k) { const e = landeGeb(f), m = S.auftrag; if (m) { (m.geb || (m.geb = [])).push({ a: f.ap.id, e: e, k: k }); sichern(); } else buchen("gebuehr", -e, apName(world, f.ap.id) + (k === "g" ? " · Go-around" : "")); return e; }
export function gebAbrechnen(m, world) { (m && m.geb || []).forEach((q) => buchen("gebuehr", -q.e, (world ? apName(world, q.a) : "") + (q.k === "g" ? " · Go-around" : ""))); if (m) m.geb = []; }
/* Board-Service (v0.61.1): Personal kostet vorab, verkauft wird nur in der Luft ohne Anschnallzeichen. Lohnt sich ab rund 5 min Verkaufszeit, danach wird langsam weniger gekauft */
export const SERVICE = { fix: 600, kopf: 300, min: 70, satt: 25, art: [0.9, 1, 1.2] };
export const serviceKosten = (m) => Math.round((SERVICE.fix + SERVICE.kopf * m.n) / 100) * 100;
export const serviceRate = (m, min) => m.n * SERVICE.min * (SERVICE.art[m.an == null ? 1 : m.an] || 1) / (1 + (min || 0) / SERVICE.satt);   /* € je Minute nach min Minuten Verkauf */
export const serviceLohnt = (m) => { let g = 0, i = 0; const k = serviceKosten(m); while (g < k && i < 600) { g += serviceRate(m, i / 10) / 10; i++; } return i / 10; };
/* Service von Hand (v0.65, service.js): will = so wahrscheinlich will ein Gast eine Sorte. Zum Preis der Waren kommt ein Tempo-Bonus: 80 bis 150 % von dem, was das Personal in der gleichen Zeit verkauft (das verkauft nebenher weiter).
   Zeit = Sekunden seit dem letzten Gast; schnell bis soll, langsam ab lahm (je [fest, pro Teil]). Länger als lahm zählt nicht, Herumstehen bringt also nichts */
export const HAND = { will: 0.4, min: 0.8, max: 1.5, soll: [7, 3], lahm: [26, 6] };
export function handBonus(m, sek, n) { const a = HAND.soll[0] + HAND.soll[1] * n, b = HAND.lahm[0] + HAND.lahm[1] * n, f = HAND.max - (HAND.max - HAND.min) * Math.min(1, Math.max(0, (sek - a) / (b - a))); return { f: f, b: Math.round(serviceRate(m, m.bsT) / 60 * Math.min(sek, b) * f) }; }
export const SNACKS = [L2("Kaffee und Kuchen", "Coffee and cake"), L2("Sandwiches", "Sandwiches"), L2("Wasser und Saft", "Water and juice"), L2("Snacks", "Snacks"), L2("Tee und Kekse", "Tea and biscuits"), L2("Wein und Käse", "Wine and cheese"), L2("Limonade", "Lemonade"), L2("Warme Mahlzeiten", "Hot meals")];
/* v0.64: mit Ladung an Bord abbrechen. Neues Ziel ist der nächste Flughafen mit Parkplatz, dessen Piste für dieses Flugzeug reicht. Dort steigen alle aus (karriereflug.js, umgeleitet). Bezahlt wird nichts, die Reputation sinkt um UMWEG */
export const UMWEG = 5;
export function ausweichen(world, x, z) {
  const m = S.auftrag, f = aktiv(); if (!m || m.st < 2 || m.umw) return null; let s = 0; if (f) { const d = fest(f).d; s = strecke(f, Math.min(d.mtow, d.mass + kg(m) + d.tank * KEROSIN * 0.35)); if (!isFinite(s)) s = 0; }
  const L = (world.apInfo || []).filter((q) => q.park && q.park.length).map((q) => ({ q: q, d: Math.hypot(q.cx - x, q.cz - z) })).sort((a, b) => a.d - b.d), n = L.find((e) => bahn(e.q) >= s) || L[0]; m.umw = 1; m.bz = m.b; if (n) m.b = n.q.ap.id; sichern(); return n ? n.q : info(world, m.b);
}
export function abbrechen(world) { const m = S.auftrag; if (!m) return; gebAbrechnen(m, world); const voll = m.st >= 2; if (voll || !m.vt) ruf(voll ? -8 : -3); if (voll) buchen("strafe", -m.geld * 0.15, tl(WAREN[m.art][m.w])); S.auftrag = null; sichern(); }
/* Beiladung (engl. belly cargo): Kleinfracht im freien Frachtraum eines Passagierflugs. Menge je Flughafen, wächst alle 40 min nach */
export function beiladung(world, ap) { const f = info(world, ap); if (!f) return 0; const T = Math.floor(jetzt() / 24e5), b = S.bei[ap]; if (!b || b.t !== T) S.bei[ap] = { t: T, v: Math.round(({ intl: 14000, reg: 6500, field: 1800 }[f.ap.kind] || 3000) * (0.35 + 0.65 * hash2(T, f.i, 41)) / 100) * 100 }; return S.bei[ap].v; }
export const beiPreis = (km) => ECO.beiFix + ECO.beiKm * km;   /* € je t */
// ---------- Mieten (v0.45) ----------
/* Miete läuft in echter Zeit, auch wenn das Spiel zu ist: f.mBis = Ende (ms), f.mStd = gebuchte Stunden, f.mGeld = bezahlt, f.mUe = überzogene Sekunden (nur Spielzeit) */
export const mietPreis = (id, std) => Math.round(typ(id).preis * ECO.miete * std / 1000) * 1000;
/* Restzeit als h:mm */
export const stdText = (ms) => { const m = Math.max(0, Math.ceil(ms / 6e4)); return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") + " h"; };
export const mietFlz = () => S.flz.find((f) => f.miete) || null;
export const mietRest = (f) => Math.max(0, (f.mBis || 0) - jetzt());
/* Abrechnung bei der Rückgabe (v0.49.91): Restzeit gegen Reifen, Bremsen und Kerosin bis zum Stand bei der Übergabe. Mehr Kerosin als dort wird nicht vergütet */
export function mietAbrechnung(f) {
  const v = (k) => Math.round(f.kauf * ECO.anteil[k] * (1 - f.z[k] / 100)), l = Math.max(0, Math.round(typ(f.typ).d.tank * ECO.mietTank - f.sprit)), o = { zeit: mietErstattung(f), reif: v("reif"), brem: v("brem"), l: l, sprit: Math.round(l * kerosin()) }; o.sum = o.zeit - o.reif - o.brem - o.sprit; return o;
}
export const mietErstattung = (f) => (f.mStd ? Math.round((f.mGeld || 0) * Math.min(1, mietRest(f) / (f.mStd * 36e5))) : 0);
/* Ohne eigenes Flugzeug geht eine Stunde auch ins Minus, sonst käme man nach einem Unfall nie wieder in die Luft */
/* v0.54: Platz im Markt zwischen billigstem (0) und teuerstem Flugzeug (1), gemessen am Kaufpreis. Danach richten sich Reputation und Flight Cycles zum Mieten; ein neues Flugzeug ordnet sich von selbst ein */
let RANG = null;
const rang = (id) => { if (!RANG) { const P = MARKT.map((m) => typ(m.id)).sort((a, b) => a.preis - b.preis); RANG = { id: P[0].id, a: P[0].preis, b: P[P.length - 1].preis }; } return clamp((typ(id).preis - RANG.a) / Math.max(1, RANG.b - RANG.a), 0, 1); };
export const mietRep = (id) => Math.round(ECO.mietRep[0] + (ECO.mietRep[1] - ECO.mietRep[0]) * Math.sqrt(rang(id)));
const kleinstes = () => { rang(MARKT[0].id); return RANG.id; };
/* Notfall: ohne ein einziges Flugzeug geht das kleinste immer, sonst käme man nach einem Absturz nicht mehr in die Luft */
export const mietNot = (id) => !S.flz.length && (S.rep < mietRep(id) || S.serie < mietZyk(id)) && id === kleinstes();
/* Flight Cycle (v0.49.91) = ein Start und eine Landung. serie = Cycles seit dem letzten Unfall, stat.zy = alle der Karriere, f.zy = je Flugzeug */
export const mietZyk = (id) => { const x = rang(id); const n = ECO.mietZyk * Math.pow(x, 0.7); return x ? Math.max(5, n < 13 ? Math.round(n) : Math.round(n / 5) * 5) : 0; };   /* unten genau, oben auf 5 gerundet */
/* v0.77: Wer hier die Flight Cycles einmal geschafft hat, darf das Flugzeug für immer mieten, auch nach einem Unfall (S.mf) */
const MIET_FREI = ["ef-std-s500-2"];   /* Harkon S-300 */
export const mietDarf = (id) => !!(S.mf && S.mf[id]) || (S.rep >= mietRep(id) && S.serie >= mietZyk(id)) || mietNot(id);
export function zyklus(f) { f.zy = (f.zy || 0) + 1; S.stat.zy++; S.serie++; MIET_FREI.forEach((id) => { if (S.serie >= mietZyk(id)) (S.mf || (S.mf = {}))[id] = 1; }); }
export const mietGeht = (id, std) => S.geld >= mietPreis(id, std) || (std === 1 && !S.flz.length);
export function mieten(id, art, std) { if (S.auftrag || mietFlz() || !mietDarf(id) || !mietGeht(id, std)) return null; const f = neuesFlugzeug(id, art, true), p = mietPreis(id, std); f.mBis = jetzt() + std * 36e5; f.mStd = std; f.mGeld = p; S.flz.push(f); buchen("miete", -p, typ(id).name + " · " + std + " h"); stellen(f); return f; }
export function verlaengern(f, std) { const p = mietPreis(f.typ, std); if (!f.miete || S.geld < p) return false; ueberzogen(f); f.mGeld = mietErstattung(f) + p; f.mStd = mietRest(f) / 36e5 + std; f.mBis = Math.max(jetzt(), f.mBis) + std * 36e5; buchen("miete", -p, typ(f.typ).name + " · +" + std + " h"); return true; }
/* überzogene Zeit zum gleichen Stundenpreis abrechnen */
export function ueberzogen(f) { if (!(f.mUe > 0)) return; const p = typ(f.typ).preis * ECO.miete * f.mUe / 3600; f.mUe = 0; buchen("miete", -p, typ(f.typ).name); }
/* Flugzeug zurückgeben: Restzeit kommt als Geld zurück. Gibt die Erstattung zurück oder null, wenn es gerade nicht geht */
export function mietEnde(q) { const f = q || mietFlz(); if (!f || !f.miete || (S.auftrag && S.akt === f.id)) return null; const q2 = mietAbrechnung(f), e = q2.sum; ueberzogen(f); S.flz = S.flz.filter((x) => x !== f); if (S.akt === f.id) { S.akt = null; const n = S.flz.find((x) => amHub(x)); if (n) stellen(n); } { const n = typ(f.typ).name; if (q2.zeit) buchen("miete", q2.zeit, n); if (q2.reif + q2.brem) buchen("wartung", -q2.reif - q2.brem, n); if (q2.sprit) buchen("kerosin", -q2.sprit, n + " · " + zahl(q2.l) + " l"); } sichern(); return e; }
export const holKosten = (world, f) => (f.ort.gast ? 0 : 1) * Math.round((ECO.holFix + ECO.holKm * distanz(world, f.ort.ap || S.hub, S.hub)) / 100) * 100;

// ---------- Ausbau ----------
/* v0.44: Flugplatz nur klein, Regional bis mittel, International bis groß */
export const maxStufe = (world) => { const f = world && info(world, S.hub); return f ? (HG_MAX[f.ap.kind] == null ? 2 : HG_MAX[f.ap.kind]) : 2; };
const stufeVon = (f) => (HG_MAX[f.ap.kind] == null ? 2 : HG_MAX[f.ap.kind]);
/* v0.49.6: Eine Karriere beginnt an einem Flugplatz (kleiner Hangar). Hat die Map keinen, geht keine */
export const starts = (world) => hubs(world).filter((f) => f.ap.kind === "field");
export const umzugPreis = (f) => ECO.umzug[f.ap.kind] || ECO.umzug.intl;
/* Ziele für einen Umzug: { f, e (Preis), x }. x = "gross": der eigene Hangar ist größer als dort erlaubt, "geld", "auf" (Auftrag läuft) oder null */
export const umzuege = (world) => hubs(world).filter((f) => f.ap.id !== S.hub).map((f) => ({ f: f, e: umzugPreis(f), x: S.stufe > stufeVon(f) ? "gross" : S.auftrag ? "auf" : S.geld < umzugPreis(f) ? "geld" : null })).sort((a, b) => a.e - b.e || (a.f.ap.name < b.f.ap.name ? -1 : 1));
/* Der Hangar behält seine Größe, alle Flugzeuge am alten HUB ziehen mit. Wer woanders steht, bleibt dort */
export function umziehen(world, id) {
  const z = umzuege(world).find((q) => q.f.ap.id === id); if (!z || z.x) return false; const L = S.flz.filter((f) => amHub(f)), a = aktiv(); S.hub = id; L.forEach((f) => { f.ort = { w: "lager" }; }); buchen("umzug", -z.e, z.f.ap.name.trim()); if (L.length && (!a || L.includes(a))) stellen(a || L[0]); sichern(); return true;
}
/* v0.49.6: Flugzeuge, die es nur noch im freien Flug gibt, gehen aus der Karriere: voller Kaufpreis zurück, bei Miete die Restzeit. Gibt { n, e } oder null zurück */
export function aussortieren() {
  const weg = S.flz.filter((f) => f.typ === "ef-std-9"); if (!weg.length) return null; let e = 0; const n = "TESTFLUGZEUG"; weg.forEach((f) => { e += f.miete ? mietErstattung(f) : f.kauf; if (S.akt === f.id) { S.akt = null; S.auftrag = null; } }); S.flz = S.flz.filter((f) => !weg.includes(f)); buchen("verkauf", e, n); sichern(); return { n: n, e: Math.round(e) };
}
/* Hangar größer als erlaubt (Karriere von vor v0.44 oder HUB verlegt): auf die erlaubte Stufe, der Kaufpreis der gestrichenen Stufen kommt zurück. Gibt die Erstattung zurück */
export function stufePruefen(world) { const m = maxStufe(world); if (S.stufe <= m) return 0; let g = 0; for (let i = m + 1; i <= S.stufe; i++) g += HG[HG_LISTE[i]].preis; S.stufe = m; const a = aktiv(); if (a && a.ort.w === "halle" && !imHangar(a)) a.ort = { w: "hub" }; buchen("hangar", g, tl(HG[HG_LISTE[m]].n)); return g; }
export function ausbauen(world) { const n = S.stufe + 1; if (n > maxStufe(world)) return false; const p = HG[HG_LISTE[n]].preis; if (S.geld < p) return false; S.stufe = n; buchen("hangar", -p, tl(HG[HG_LISTE[n]].n)); const a = aktiv(); if (a && (a.ort.w === "hub" || a.ort.w === "halle")) a.ort = { w: imHangar(a) ? "halle" : "hub" }; sichern(); return true; }

// ---------- Absturz ----------
/* s = { n, tot, schw, leicht } an Bord, total = Totalschaden, teil = Anteil Strukturschaden 0…1. Gibt den Bericht zurück und bucht alles */
/* Unfall als Co-Pilot (v0.53): halbe Kosten für Tote, Reputation sinkt wie beim Halter. Flugzeug, Ladung und der eigene Auftrag sind nicht betroffen */
export function unfallCo(u) {
  const s = u.s, R = { t: jetzt(), frei: u.frei ? 1 : 0, wo: u.wo || "", flz: u.flz || "", total: false, n: s.n, tot: s.tot, schw: s.schw, leicht: s.leicht, pos: [], rep: S.rep, pax: false, mit: u.co, co: 1 }, e = u.frei ? 0 : -Math.round(s.tot * ECO.tot * 0.5) || 0;   /* frei (v0.67): die Platin-Versicherung des anderen zahlt */
  if (e) { R.pos.push(["tot", e]); S.sum.schaden = (S.sum.schaden || 0) + e; S.geld += e; S.fin.push({ t: R.t, k: "schaden", e: e, n: R.flz, s: S.geld }); } R.sum = e; S.rep = clamp(S.rep - (u.total || s.tot ? ECO.repTot : ECO.repUnf), 0, 100); R.rep2 = S.rep; S.stat.abst++; S.serie = 0; S.schaden = R; sichern(); return R;
}
/* mit = Name des Co-Piloten (v0.53): Kosten für Tote werden geteilt */
export function unfall(world, s, total, teil, wo, mit, tech) {
  const f = aktiv(), m = S.auftrag, pax = !!(m && m.art === "pax" && m.st >= 2), R = { t: jetzt(), wo: wo || "", flz: f ? typ(f.typ).name : "", total: total, n: s.n, tot: s.tot, schw: s.schw, leicht: s.leicht, pos: [], rep: S.rep, pax: pax, mit: mit || "" }, P = (k, e) => { e = Math.round(e); if (e) R.pos.push([k, e]); };
  const V = deckung(f, tech), hb = mit ? 0.5 : 1; R.tech = !!tech; if (f && !f.miete && versichert(f)) { R.vs = versStufe(f); if (versGesperrt(f)) R.sperr = f.vg; } R.greift = !!V; R.tf = !!(V && V.tot);
  if (!R.tf) P("tot", -s.tot * ECO.tot * hb); if (f && !f.miete && !(V && V.verl)) { P("schw", -s.schw * ECO.schw); P("leicht", -s.leicht * ECO.leicht); }
  if (f) {
    if (f.miete) P("kaution", -ECO.kaution); else { const st = f.kauf * clamp(0.02 + teil * 0.3, 0.02, 0.35); R.vers = !!V; if (V) { R.sb = V.sb * 100; P("sb", -(total ? f.kauf * V.sb : Math.min(st, f.kauf * V.sb))); } else if (!total) P("struktur", -st); }
  }
  if (V) f.vg = VERS_SPERRE;   /* dieser Fall ist bezahlt */
  if (m && m.st >= 2) P("ladung", -m.geld * 0.25);
  gebAbrechnen(m, world); R.sum = R.pos.reduce((a, q) => a + q[1], 0); R.pos.forEach((q) => { S.sum.schaden = (S.sum.schaden || 0) + q[1]; }); S.geld += R.sum; if (R.sum) S.fin.push({ t: R.t, k: "schaden", e: R.sum, n: R.flz, s: S.geld });
  S.rep = clamp(S.rep - (total || s.tot ? ECO.repTot : ECO.repUnf), 0, 100); R.rep2 = S.rep; S.stat.abst++; S.serie = 0;   /* v0.49.91: die Zählung für größere Mietflugzeuge beginnt neu */
  if (f) { if (f.miete) { S.flz = S.flz.filter((q) => q !== f); S.akt = null; const n = S.flz.find((q) => amHub(q)); if (n) stellen(n); } else if (total) { if (R.vers) { const n = neuesFlugzeug(f.typ, f.art); n.id = f.id; n.vr = f.vr; n.va = f.va; n.vs = f.vs; n.vg = f.vg; if (f.liv) n.liv = f.liv; if (f.nm) n.nm = f.nm; S.flz[S.flz.indexOf(f)] = n; stellen(n); R.neu = true; } else { S.flz = S.flz.filter((q) => q !== f); S.akt = null; const n = S.flz.find((q) => amHub(q)); if (n) stellen(n); } } else { const z = f.z; z.fed = Math.max(z.fed, 5); z.reif = Math.max(z.reif, 5); delete f.lage; stellen(f); } }
  if (f) delete f.ab; S.auftrag = null; S.schaden = R; sichern(); return R;
}
