// ===== gross.js · Großaufträge und Wiedererkennung (seit Euro Flight Simulator v0.66) =====
// Großauftrag = Vertrag über mehrere Flüge: „Bring 1.000 Fluggäste in 4 h von A nach B“. Angebote in S.ga, laufende Verträge in S.gv (höchstens MAX):
//   { id, art, a, b, km, soll, da (schon geliefert), geld (bei Abschluss), bon (Signing-Bonus), ges, rest (Sekunden Spielzeit), rep, w, an, em, k (Flüge), typ, fl (geflogen), er, e30 (Erinnerungen) }
// Ein Flug bleibt ein ganz normaler Auftrag (S.auftrag). Beim Einladen kommt der Anteil dazu: v0/g0 = Menge und Geld des Einzelauftrags, vv = Anteil Großauftrag, vw = Gäste durch die Lackierung, gv = Vertrag.
//   m.n (m.t) ist danach alles an Bord. vt = Flug nur für den Großauftrag (Geld 0). Die Uhr läuft nur, solange man in der Karriere spielt.
import { t, addTexts, L2, PR, clamp, esc, fmt } from "ef/core.js";
import * as K from "ef/karriere.js";

export const GROSS = { max: 3, fluege: 10, plus: [1.25, 1.5], luft: [1.3, 2.3], bonus: [0.05, 0.15], ruf: 4, rufAb: -8, neu: [60, 150] };   /* plus = so viel mehr als ein Einzelauftrag, knappe Zeit zahlt am besten; luft = Zeit im Verhältnis zur geschätzten Flugzeit; neu = Minuten, die ein Angebot steht */
export const LACK = 0.15;   /* bis zu so viel mehr Fluggäste mit eigener Lackierung */

addTexts({
  gxT: L2("Großaufträge", "Major contracts"), gxN: L2("Großauftrag", "Major contract"), gxLauf: L2("Laufende Verträge", "Active contracts"), gxAng: L2("Angebote", "Offers"),
  gxHin: L2("Ein Großauftrag geht über mehrere Flüge. Den Signing-Bonus gibt es sofort, den Betrag, wenn alles am Ziel ist. Freie Plätze kannst du auf jedem Flug mit einem Einzelauftrag füllen. Die Zeit läuft nur, während du spielst.", "A major contract spans several flights. The signing bonus is paid at once, the full amount when everything has arrived. On every flight you can fill free seats with a single contract. The clock only runs while you play."),
  gxPax: L2("{n} Fluggäste", "{n} passengers"), gxPaxD: L2("{n} Fluggästen", "{n} passengers"), gxFr: L2("{n} t Fracht", "{n} t of cargo"), gxZeit: L2("Zeit", "Time"), gxBon: L2("Signing-Bonus", "Signing bonus"), gxGeld: L2("Bei Abschluss", "On completion"), gxFl: L2("Mit {n}", "With {n}"), gxFlW: L2("{f} Flüge · ca. {z}", "{f} flights · about {z}"), gxFlW1: L2("1 Flug · ca. {z}", "1 flight · about {z}"), gxPro: L2("Pro Flug", "Per flight"), gxRest: L2("Angebot noch {z}", "Offer open for {z}"),
  gxUnt: L2("Unterschreiben", "Sign"), gxStart: L2("Flug dafür starten", "Start a flight for it"), gxStartT: L2("Fliegt nur für den Großauftrag. Freie Plätze kannst du danach noch mit einem Einzelauftrag auf derselben Strecke füllen.", "Flies for the major contract only. You can still fill free seats with a single contract on the same route."), gxKuen: L2("Vertrag kündigen", "Cancel contract"), gxKuenJ: L2("Sicher? {p} ★ und {e}", "Sure? {p} ★ and {e}"),
  gxStand: L2("{d} von {s} · {p} %", "{d} of {s} · {p} %"), gxNoch: L2("noch {z}", "{z} left"), gxLeer: L2("Gerade keine Angebote.", "No offers right now."),
  gxXrep: L2("Reputation ab ★ {r}", "Reputation from ★ {r}"), gxXflz: L2("Nur mit eigenem Flugzeug", "Own aircraft required"), gxXpax: L2("Du besitzt kein Passagierflugzeug", "You own no passenger aircraft"), gxXfracht: L2("Du besitzt keinen Frachter", "You own no freighter"), gxXbahn: L2("Piste zu kurz für dein Flugzeug", "Runway too short for your aircraft"), gxXgross: L2("Zu viel für dein Flugzeug: {f} Flüge", "Too much for your aircraft: {f} flights"), gxXvoll: L2("Höchstens {n} Verträge gleichzeitig", "No more than {n} contracts at once"), gxXdopp: L2("Diese Strecke hast du schon", "You already have this route"),
  gxYauf: L2("Erst den laufenden Auftrag beenden", "Finish the current contract first"), gxYflz: L2("Kein Flugzeug bereit", "No aircraft ready"), gxYart: L2("Dein aktuelles Flugzeug passt nicht zur Ladung", "Your current aircraft does not suit the load"), gxYbahn: L2("Piste zu kurz für dein aktuelles Flugzeug", "Runway too short for your current aircraft"), gxYpfl: L2("Erst die Pflicht-Reparaturen machen", "Do the mandatory repairs first"), gxYcheck: L2("Erst den fälligen Check machen", "Do the due check first"),
  gxOk: L2("Vertrag unterschrieben. Signing-Bonus: {e}", "Contract signed. Signing bonus: {e}"), gxFertig: L2("Großauftrag geschafft: {s} · {e} überwiesen, +{r} ★", "Major contract complete: {s} · {e} paid, +{r} ★"), gxAus: L2("Großauftrag nicht geschafft: {s}, {p} % geliefert. {e} vom Signing-Bonus zurückgezahlt, {r} ★", "Major contract failed: {s}, {p} % delivered. {e} of the signing bonus repaid, {r} ★"), gxAus0: L2("Großauftrag gekündigt: {s} · {e} vom Signing-Bonus zurückgezahlt, {r} ★", "Major contract cancelled: {s} · {e} of the signing bonus repaid, {r} ★"),
  gxVers: L2("Der Versicherungsschutz für dein Flugzeug ist abgelaufen.", "The insurance for your aircraft has ended."), gxEr: L2("Großauftrag {s}: {p} % geschafft ({d} von {g}), noch {z}", "Major contract {s}: {p} % done ({d} of {g}), {z} left"), gxEr30: L2("Nur noch 30 Minuten! Großauftrag {s}: {p} % geschafft ({d} von {g})", "Only 30 minutes left! Major contract {s}: {p} % done ({d} of {g})"),
  gxAnt: L2("Plätze für den Großauftrag", "Seats for the major contract"), gxAntF: L2("Tonnen für den Großauftrag", "Tonnes for the major contract"), gxAntV: L2("{v} von {m} · danach {p} % geschafft", "{v} of {m} · then {p} % done"), gxAntX: L2("Kein Platz mehr frei.", "No room left."), gxNull: L2("Wähle erst, wie viel vom Großauftrag mitfliegt.", "First choose how much of the major contract to take along."),
  gxLack: L2("+{n} Fluggäste dank deiner Lackierung ({e})", "+{n} passengers thanks to your livery ({e})"), gxLackK: L2("+{n} durch Lackierung", "+{n} from livery"), gxPasst: L2("passt zum Großauftrag", "fits your major contract"), gxDazu: L2("Dazunehmen", "Add"), gxDavon: L2("davon {n} Großauftrag", "{n} of them major contract"),
  gxAbrL: L2("Lackierung: {n} Fluggäste mehr", "Livery: {n} more passengers"), gxAbrF: L2("Großauftrag abgeschlossen", "Major contract complete"), gxAbrS: L2("Großauftrag: {n} geliefert, {d} von {s} ({p} %)", "Major contract: {n} delivered, {d} of {s} ({p} %)"),
  lvMiet: L2("Mietflugzeuge kannst du nicht lackieren. Das geht nur mit einem eigenen Flugzeug.", "Rented aircraft can't be painted. You need an aircraft of your own."), lvBonus: L2("Eigene Lackierung = Wiedererkennungswert: bis zu 15 % mehr Fluggäste auf Einzelaufträgen, solange Plätze frei sind.", "Your own livery makes you recognisable: up to 15 % more passengers on single contracts while seats are free."),
  bu_gross: L2("Großaufträge", "Major contracts"), bu_sign: L2("Signing-Bonus", "Signing bonus")
});

const S = () => K.karriere(), wuerfel = (a, b) => a + Math.random() * (b - a), kid = () => "g" + Math.random().toString(36).slice(2, 9), PAX1 = () => K.kg({ art: "pax", n: 1 });
export const pax = (v) => v.art === "pax";
const zahl = (v, n) => (pax(v) ? K.zahl(n) : K.zahl(n, n % 1 ? 1 : 0));
export const menge = (v, n) => fmt(t(pax(v) ? "gxPax" : "gxFr"), { n: zahl(v, n) });
export const mengeD = (v, n) => fmt(t(pax(v) ? "gxPaxD" : "gxFr"), { n: zahl(v, n) });   /* „400 von 1.000 Fluggästen“ */
export const zeit = (s) => { const m = Math.max(0, Math.ceil(s / 60)); return m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""); };
export const strecke = (W, v) => K.apName(W, v.a) + " → " + K.apName(W, v.b);
export const prozent = (v) => (v.da >= v.soll ? 100 : Math.min(99, Math.floor(v.da / v.soll * 100)));
export const rest = (v) => Math.max(0, Math.round((v.soll - v.da) * 10) / 10);
export const liste = () => { const s = S(); return s ? s.gv || (s.gv = []) : []; };
export const passend = (m) => (m ? liste().find((v) => v.art === m.art && v.a === m.a && v.b === m.b) || null : null);

// ---------- Flugzeug und Vertrag ----------
const PROBE = {}, probe = (typ, art) => PROBE[typ + art] || (PROBE[typ + art] = K.neuesFlugzeug(typ, art));
/* So viel vom Vertrag passt in ein leeres Flugzeug */
export function voll(f, art) { const C = K.kapazitaet(f); return art === "pax" ? Math.min(C.pax, Math.floor(C.kg / PAX1())) : Math.floor(C.kg / 100) / 10; }
const BA = new Map();
const bahnOk = (W, f, v) => { const k = [W.name, f.typ, f.art, v.a, v.b].join("|"); if (!BA.has(k)) { const c = voll(f, v.art); BA.set(k, K.hindernis(W, { art: v.art, a: v.a, b: v.b, rep: 0, n: c, t: c }, probe(f.typ, f.art)) !== "bahn"); } return BA.get(k); };
/* Dauer eines Flugs in Minuten: Laden, Rollen, Start und Landung plus Strecke bei halbem Höchsttempo (die Flüge sind kurz) */
const minuten = (km, d) => 9 + km / (Math.max(200, d.vmax || 800) * 0.5) * 60;
export const fluege = (v, f, n) => Math.max(1, Math.ceil((n == null ? rest(v) : n) / Math.max(0.1, voll(f, v.art)) - 1e-6));
export const dauer = (v, f) => (fluege(v, f) * 2 - 1) * minuten(v.km, K.typ(f.typ).d) * 60;   /* mit Rückflügen */
const eigene = () => S().flz.filter((f) => !f.miete);
/* größtes eigenes Flugzeug, das den Vertrag fliegen kann */
export function bestes(W, v) { return eigene().filter((f) => f.art === v.art && bahnOk(W, f, v)).sort((a, b) => voll(b, v.art) - voll(a, v.art))[0] || null; }
/* Warum darf man nicht unterschreiben? null = geht */
export function hindernis(W, v) {
  const E = eigene(); if (!E.length) return "flz"; if (!E.some((f) => f.art === v.art)) return v.art; if (v.rep > S().rep) return "rep"; const f = bestes(W, v); if (!f) return "bahn"; if (fluege(v, f) > GROSS.fluege) return "gross";
  if (liste().some((q) => q.art === v.art && q.a === v.a && q.b === v.b)) return "dopp"; return liste().length >= GROSS.max ? "voll" : null;
}
/* Warum kann gerade kein Flug dafür starten? */
export function startX(W, v, f) { if (S().auftrag) return "auf"; if (!f) return "flz"; if (f.art !== v.art) return "art"; if (K.faellig(f).length) return "check"; if (K.pflicht(f).length) return "pfl"; return bahnOk(W, f, v) ? null : "bahn"; }

// ---------- Angebote ----------
function neu(W, Z, typ, art, eigen) {
  const T = K.typ(typ), f = probe(typ, art), c = voll(f, art); if (!(c > 0)) return null; const hub = K.info(W, S().hub); let A, B, i = 0;
  do { A = Math.random() < 0.55 && hub && Z.includes(hub) ? hub : Z[Math.floor(Math.random() * Z.length)]; B = Z[Math.floor(Math.random() * Z.length)]; i++; } while (i < 40 && (A === B || !bahnOk(W, f, { art: art, a: A.ap.id, b: B.ap.id }) || (i < 20 && K.distanz(W, A.ap.id, B.ap.id) < 15))); if (A === B || !bahnOk(W, f, { art: art, a: A.ap.id, b: B.ap.id })) return null;
  const km = Math.max(1, Math.round(K.distanz(W, A.ap.id, B.ap.id) * 10) / 10), k = 1 + Math.floor(Math.pow(Math.random(), 1.15) * GROSS.fluege), cr = Math.min(1, c / (art === "pax" ? 189 : 34)), rep = Math.round(clamp((eigen ? 34 : 60) * Math.pow(cr, 0.8) + k * 2.8 + wuerfel(-8, 8), 0, 92));   /* v0.67: große Verträge brauchen mehr Reputation */
  let soll = c * (k - 1 + wuerfel(0.55, 1)); soll = pax({ art: art }) ? Math.min(c * k, soll > 100 ? Math.round(soll / 10) * 10 : Math.max(1, Math.round(soll))) : Math.min(c * k, soll > 20 ? Math.round(soll) : Math.max(0.1, Math.round(soll * 10) / 10)); soll = Math.round(soll * 10) / 10;
  const luft = Math.random(), min = (k * 2 - 1) * minuten(km, T.d), ges = Math.max(45, Math.ceil(min * (GROSS.luft[0] + (GROSS.luft[1] - GROSS.luft[0]) * luft) / 15) * 15);
  const v = { id: kid(), art: art, a: A.ap.id, b: B.ap.id, km: km, soll: soll, da: 0, ges: ges * 60, rep: rep, k: k, typ: typ, w: Math.floor(Math.random() * K.WAREN[art].length), bis: Date.now() + wuerfel(GROSS.neu[0], GROSS.neu[1]) * 6e4, ei: eigen ? 1 : 0 }; if (art === "pax") v.an = Math.random() < 0.3 ? 0 : 1;
  const E = K.ECO, klein = art === "pax" ? c <= 12 : c <= 1.5, satz = art === "pax" ? E.paxFix + E.paxKm * km : (E.tFix + E.tKm * km) * E.frachter; v.geld = Math.round(soll * satz * (1 + Math.max(0, rep - 35) / 100 * 1.1) * (klein ? 1.3 : 1) * (GROSS.plus[1] - (GROSS.plus[1] - GROSS.plus[0]) * luft) / 1000) * 1000;
  const fix = (k * 2 - 1) * (T.preis * (E.anteil.reif + E.anteil.brem) / 5 + (T.d.burn || 2000) * 0.6 * (minuten(km, T.d) - 6) / 60 * E.kerosin); v.bon = Math.round(clamp(fix, v.geld * GROSS.bonus[0], v.geld * GROSS.bonus[1]) / 1000) * 1000; return v;   /* Reifen und Bremsen halten rund 5 Landungen */
}
export function angebote(W) {
  const s = S(), Z = K.ziele(W); if (Z.length < 2) return []; const ids = new Set(Z.map((f) => f.ap.id)), jetzt = Date.now(); let L = (s.ga || []).filter((v) => v.bis > jetzt && ids.has(v.a) && ids.has(v.b));
  const E = []; eigene().forEach((f) => { if (!E.some((q) => q.typ === f.typ && q.art === f.art)) E.push(f); }); const plus = (typ, art, ei, n) => { for (let i = L.filter((v) => (ei ? v.typ === typ && v.art === art : !v.ei)).length, x = 0; i < n && x < 12; x++) { const m = typ || K.MARKT[Math.floor(Math.random() * K.MARKT.length)].id, a = art || (Math.random() < 0.6 ? "pax" : "fracht"), v = neu(W, Z, m, a, ei); if (v && !L.some((q) => q.a === v.a && q.b === v.b && q.art === v.art && q.typ === v.typ)) { L.push(v); i++; } } };
  E.slice(0, 4).forEach((f) => plus(f.typ, f.art, true, E.length > 2 ? 3 : 4)); plus(null, null, false, 5); s.ga = L; return L;
}

// ---------- Vertrag ----------
export function unterschreiben(W, id) {
  const s = S(), v = (s.ga || []).find((q) => q.id === id); if (!v || hindernis(W, v)) return null; s.ga = s.ga.filter((q) => q !== v); const g = Object.assign({}, v, { da: 0, fl: 0, rest: v.ges, er: 1, seit: Date.now() }); delete g.bis; delete g.ei; liste().push(g); K.buchen("sign", g.bon, strecke(W, g)); K.sichern(); return g;
}
/* Zeit um oder gekündigt: kein Geld, der Signing-Bonus geht für den nicht gelieferten Teil zurück, Reputation sinkt */
export const rueck = (v) => Math.round(v.bon * (1 - v.da / v.soll) / 1000) * 1000;
function weg(W, v) { const s = S(), e = rueck(v), m = s.auftrag; s.gv = liste().filter((q) => q !== v); if (m && m.vt && m.gv === v.id && m.st < 2) s.auftrag = null; if (e) K.buchen("sign", -e, strecke(W, v)); const r = K.ruf(GROSS.rufAb); K.sichern(); return { e: e, r: r }; }
export function flugStart(W, v) { const s = S(), f = K.aktiv(); if (startX(W, v, f)) return false; const m = { id: kid(), art: v.art, a: v.a, b: v.b, km: v.km, rep: 0, w: v.w, an: v.an, geld: 0, st: 0, rating: 100, seit: Date.now(), vt: 1, gv: v.id }; if (pax(v)) m.n = 0; else m.t = 0; s.auftrag = m; K.sichern(); return true; }
/* Darf dieser Einzelauftrag zu einem schon angelegten Großauftrag-Flug dazu? */
export const dazu = (m) => { const A = S().auftrag; return !!(A && A.vt && !A.st && A.art === m.art && A.a === m.a && A.b === m.b); };

// ---------- Lackierung ----------
/* Trägt das Flugzeug eine eigene Lackierung? Mietflugzeuge nie, eine leere Livery zählt nicht */
export function bunt(f) { const s = S(), L = f && !f.miete && f.liv && (s.liv || []).find((q) => q.id === f.liv); return !!(L && ((L.o || []).length || Object.keys(L.f || {}).length)); }
/* Zusätzliche Fluggäste durch die Lackierung auf Einzelauftrag m (frei = noch freie Plätze) */
export function mehr(m, f, frei) { if (!f || m.art !== "pax" || m.vt || !(m.n > 0) || m.v0 != null || !bunt(f)) return 0; return clamp(Math.round(m.n * LACK), 0, Math.max(0, frei == null ? voll(f, "pax") - m.n : frei)); }

// ---------- Beim Einladen ----------
/* Was fliegt mit? { v: Vertrag, max, vv: Anteil Großauftrag, vw: Gäste durch Lackierung, ge: Geld dafür, q: Auftrag mit der ganzen Menge } */
export function plan(KF, m) {
  const f = KF.f, P = { v: null, max: 0, vv: 0, vw: 0, ge: 0, q: m }; if (!f || !m || m.st !== 0 || KF.mit) return P; const p = pax(m), b = p ? m.n : m.t, frei = Math.max(0, Math.round((voll(f, m.art) - b) * 10) / 10); if (KF.grId !== m.id) { KF.grId = m.id; KF.grN = null; }
  P.v = passend(m); if (P.v) { P.max = Math.min(rest(P.v), frei); P.vv = clamp(KF.grN == null ? Math.round((P.max - Math.max(0, mehr(m, f) - (frei - P.max))) * 10) / 10 : KF.grN, 0, P.max); } P.vw = mehr(m, f, frei - P.vv); P.ge = P.vw ? Math.round(m.geld * P.vw / b) : 0;
  P.q = Object.assign({}, m); if (p) P.q.n = b + P.vv + P.vw; else P.q.t = Math.round((b + P.vv) * 10) / 10; return P;
}
export function einladen(m, P) { m.v0 = pax(m) ? m.n : m.t; m.g0 = m.geld; m.vv = P.vv; m.vw = P.vw; m.geld += P.ge; if (P.vv) m.gv = P.v.id; if (pax(m)) m.n = P.q.n; else m.t = P.q.t; }
/* Einladen abgebrochen: alles wie vorher */
export function zurueck(m) { if (!m || m.v0 == null) return; if (pax(m)) m.n = m.v0; else m.t = m.v0; m.geld = m.g0; if (!m.vt) delete m.gv; delete m.v0; delete m.g0; delete m.vv; delete m.vw; }
/* Am Ziel: Anteil gutschreiben. Fracht zählt nur, soweit sie heil ist. Gibt { v, n, da, soll, p, fertig, geld, ant } oder null */
export function abliefern(W, m) {
  const s = S(), v = m.vv ? liste().find((q) => q.id === m.gv) : null; if (!v) return null; const n = pax(m) ? m.vv : Math.round(m.vv * K.heil(m) / 10) / 10; v.da = Math.round(Math.min(v.soll, v.da + n) * 10) / 10; v.fl++; const o = { v: v, n: n, da: v.da, soll: v.soll, p: prozent(v), art: v.art, ant: v.geld * Math.min(1, n / v.soll), geld: 0 };
  if (v.da >= v.soll) { o.fertig = 1; o.geld = v.geld; s.gv = s.gv.filter((q) => q !== v); K.buchen("gross", v.geld, strecke(W, v)); K.ruf(GROSS.ruf); s.stat.gross = (s.stat.gross || 0) + 1; } K.sichern(); return o;
}
export const fertigText = (W, o) => fmt(t("gxFertig"), { s: strecke(W, o.v), e: K.euro(o.geld), r: GROSS.ruf });

export const flugText = (o) => fmt(t("gxAbrS"), { n: zahl(o.v, o.n), d: zahl(o.v, o.da), s: mengeD(o.v, o.soll), p: o.p });

// ---------- Uhr und Erinnerungen ----------
/* jedes Bild: zählt echte Sekunden, solange nicht pausiert ist. Stündlich der Stand, 30 min vor Schluss eine Warnung */
export function tick(KF, pause) {
  const jetzt = performance.now(), dt = clamp((jetzt - (KF.grUhr || jetzt)) / 1000, 0, 2); KF.grUhr = jetzt; if (pause || KF.ende || !dt) return; if (!KF.mit && K.versTick(KF.f, dt) === "aus") KF.fl.app.toast(t("gxVers"), 9000); const W = KF.W, sag = [], m = S().auftrag;
  for (const v of liste().slice()) {
    if (!K.info(W, v.a) || !K.info(W, v.b)) { S().gv = liste().filter((q) => q !== v); continue; }   /* Flughafen gibt es auf der Map nicht mehr */
    v.rest -= dt; const T = (k) => fmt(t(k), { s: strecke(W, v), p: prozent(v), d: zahl(v, v.da), g: mengeD(v, v.soll), z: zeit(v.rest) });
    if (v.rest <= 0) { if (m && m.gv === v.id && m.st >= 1 && !m.umw) { v.rest = 0; continue; } const p = prozent(v), q = weg(W, v); sag.push(fmt(t("gxAus"), { s: strecke(W, v), p: p, e: K.euro(q.e), r: K.zahl(q.r, q.r % 1 ? 1 : 0) })); continue; }   /* ein Flug, der schon beladen ist, zählt noch */
    const h = Math.floor((v.ges - v.rest) / 3600); if (h >= v.er) { v.er = h + 1; if (v.rest > 1860) sag.push(T("gxEr")); } if (!v.e30 && v.rest <= 1800) { v.e30 = 1; sag.push(T("gxEr30")); }
  }
  if (sag.length) { KF.fl.app.toast(sag.join(" · "), 11000 + 4000 * (sag.length - 1)); KF.uiT = 0; }
}

// ---------- Oberfläche ----------
const balken = (v) => '<i class="ef-lbar"><u style="width:' + (v.da / v.soll * 100).toFixed(1) + '%;background:var(--ef-gut)"></u></i>', knapp = (v) => v.rest < 1800;
/* kleine Anzeige in der Auftragskarte */
export function karteHtml(KF) { const L = liste(); return KF.mit || !L.length ? "" : '<div class="ef-grk">' + L.map((v) => '<div data-grv="' + v.id + '"><span>' + esc(strecke(KF.W, v)) + "</span><b" + (knapp(v) ? ' class="ef-schl"' : "") + "></b>" + balken(v) + "</div>").join("") + "</div>"; }
export function karteText(KF) { KF.k.querySelectorAll("[data-grv]").forEach((d) => { const v = liste().find((q) => q.id === d.getAttribute("data-grv")); if (!v) return; const x = prozent(v) + " % · " + zeit(v.rest), b = d.querySelector("b"); if (b.textContent !== x) { b.textContent = x; b.classList.toggle("ef-schl", knapp(v)); } }); }
export const karteKey = () => liste().map((v) => v.id + v.da).join();
/* Regler beim Einladen */
export function ladeHtml(P, m) {
  let h = ""; if (P.v) h += '<div class="ef-bei ef-gra"><span>' + t(pax(m) ? "gxAnt" : "gxAntF") + "</span>" + (P.max > 0 ? '<input type="range" data-gra min="0" max="' + P.max + '" step="' + (pax(m) ? 1 : 0.1) + '" value="' + P.vv + '" aria-label="' + t(pax(m) ? "gxAnt" : "gxAntF") + '">' : "") + '<em class="ef-grav"></em></div>'; if (pax(m) && !m.vt) h += '<p class="ef-grl"></p>'; return h;
}
export function ladeText(KF, m) { const P = plan(KF, m), a = KF.k.querySelector(".ef-grav"), l = KF.k.querySelector(".ef-grl"); if (a) a.textContent = P.max > 0 ? fmt(t("gxAntV"), { v: zahl(m, P.vv), m: zahl(m, P.max), p: Math.floor((P.v.da + P.vv) / P.v.soll * 100 + 1e-6) }) : t("gxAntX"); if (l) { l.textContent = P.vw ? fmt(t("gxLack"), { n: P.vw, e: "+" + K.euro(P.ge) }) : ""; l.hidden = !P.vw; } return P; }
export const teile = (m) => (m.vv && !m.vt ? " · " + fmt(t("gxDavon"), { n: zahl(m, m.vv) }) : "") + (m.vw ? " · " + fmt(t("gxLackK"), { n: m.vw }) : "");

/* Reiter im Laptop und auf dem Tablet */
export function html(LP) {
  const W = LP.W, L = liste(), nm = (id) => esc(K.apName(W, id)) + (id === LP.kf.hub ? ' <sup class="ef-hub">HUB</sup>' : ""), D = (a, b, c) => "<div><small>" + a + "</small><b" + (c ? ' class="' + c + '"' : "") + ">" + b + "</b></div>", kopf = (v) => "<b>" + nm(v.a) + " → " + nm(v.b) + "</b><small>" + menge(v, v.soll) + " · " + K.zahl(v.km, 1) + " km · " + esc(K.WAREN[v.art][v.w][PR.lang === "en" ? "en" : "de"]) + "</small>";
  const rechne = (v, f) => { const n = fluege(v, f); return D(fmt(t("gxFl"), { n: esc(K.typ(f.typ).name) }), fmt(t(n === 1 ? "gxFlW1" : "gxFlW"), { f: n, z: zeit(Math.ceil(dauer(v, f) / 300) * 300) }), dauer(v, f) > (v.rest == null ? v.ges : v.rest) ? "ef-schl" : ""); }; let h = '<p class="ef-dim">' + t("gxHin") + "</p>";
  if (L.length) h += "<h2>" + t("gxLauf") + "</h2>" + L.map((v) => { const f = LP.f && LP.f.art === v.art ? LP.f : bestes(W, v), x = startX(W, v, LP.f), A = S().auftrag, da = A && A.st >= 1 && A.gv === v.id; return '<section class="ef-lkarte ef-lakt"><div class="ef-lz"><div>' + kopf(v) + '</div><b class="ef-lgeld">' + K.euro(v.geld) + "</b></div>" + balken(v) + '<div class="ef-lwerte">' + D(menge(v, v.soll), fmt(t("gxStand"), { d: zahl(v, v.da), s: zahl(v, v.soll), p: prozent(v) })) + D(t("gxZeit"), fmt(t("gxNoch"), { z: zeit(v.rest) }), knapp(v) ? "ef-schl" : "") + (f ? rechne(v, f) : "") + '</div><div class="ef-lbtn"><button class="ef-pri" data-gs="' + v.id + '" title="' + t("gxStartT") + '"' + (x ? " disabled" : "") + ">" + t("gxStart") + "</button>" + (da ? "" : '<button data-gk="' + v.id + '" data-ja="' + esc(fmt(t("gxKuenJ"), { p: K.zahl(GROSS.rufAb), e: K.euro(-rueck(v)) })) + '">' + t("gxKuen") + "</button>") + (x ? '<span class="ef-dim">' + t("gxY" + x) + "</span>" : "") + "</div></section>"; }).join("");
  const G = angebote(W).map((v) => ({ v: v, x: hindernis(W, v) })).sort((a, b) => (a.x ? 1 : 0) - (b.x ? 1 : 0) || b.v.geld - a.v.geld);
  h += "<h2>" + t("gxAng") + "</h2>" + (G.length ? '<div class="ef-grl2">' + G.map(({ v, x }) => { const f = bestes(W, v) || { typ: v.typ, art: v.art }, n = fluege(v, f); return '<article class="ef-gro' + (x ? " ef-zu" : "") + '"><header><div>' + kopf(v) + '</div></header><div class="ef-lwerte">' + D(t("gxGeld"), K.euro(v.geld), "ef-gut") + D(t("gxBon"), "+" + K.euro(v.bon)) + D(t("gxZeit"), zeit(v.ges)) + rechne(v, f) + D(t("gxPro"), K.euro(Math.round(v.geld / n / 1000) * 1000)) + (v.rep ? D(t("lpRep"), "★ " + v.rep, v.rep > S().rep ? "ef-schl" : "") : "") + '</div><footer><small class="ef-dim">' + fmt(t("gxRest"), { z: zeit((v.bis - Date.now()) / 1000) }) + "</small>" + (x ? "<small>" + fmt(t("gxX" + x), { r: v.rep, f: n, n: GROSS.max }) + "</small>" : '<button class="ef-pri" data-gu="' + v.id + '">' + t("gxUnt") + "</button>") + "</footer></article>"; }).join("") + "</div>" : '<p class="ef-lleer">' + t("gxLeer") + "</p>"); K.sichern(); return h;
}
export function klick(b, LP) {
  const A = (k) => b.getAttribute(k), W = LP.W, KF = LP.kf, app = KF.fl.app; let v;
  if (A("data-gu")) { v = unterschreiben(W, A("data-gu")); if (v) app.toast(fmt(t("gxOk"), { e: K.euro(v.bon) }), 6000); LP.zeichnen(); return true; }
  v = liste().find((q) => q.id === (A("data-gs") || A("data-gk"))); if (!A("data-gs") && !A("data-gk")) return false; if (!v) { LP.zeichnen(); return true; }
  if (A("data-gs")) { KF.merken(); if (flugStart(W, v)) { KF.bei = 0; KF.grN = null; LP.tab = "auf"; LP.wahl = null; } } else { const q = weg(W, v); app.toast(fmt(t("gxAus0"), { s: strecke(W, v), e: K.euro(q.e), r: K.zahl(q.r, q.r % 1 ? 1 : 0) }), 8000); } LP.zeichnen(); return true;
}
export const GR_CSS = `
.ef-grl2{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,390px),1fr));gap:10px}.ef-gro{display:flex;flex-direction:column;gap:12px;background:#1C2636;border-radius:12px;padding:14px 16px}.ef-gro.ef-zu{opacity:.62}.ef-root .ef-gro header{display:block;padding:0;background:none;border:0}.ef-root .ef-gro footer{padding:0;background:none;border:0}.ef-gro header b{font-size:16px}.ef-gro header small,.ef-lakt .ef-lz small{display:block;color:#A6B4C6;font-size:13px}.ef-gro .ef-lwerte{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.ef-gro footer{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:auto;min-height:36px}
.ef-lapk main p.ef-dim+h2{margin-top:14px}.ef-lakt+h2{margin-top:20px}.ef-grk{margin-top:9px;padding-top:7px;border-top:1px solid rgba(166,180,198,.2)}.ef-grk>div{display:grid;grid-template-columns:1fr auto;gap:0 8px;font-size:12px;margin-top:3px}.ef-grk .ef-lbar{grid-column:1/3;height:5px;margin:3px 0 4px}.ef-grk b{font-variant-numeric:tabular-nums}.ef-grl{margin:7px 0 0;font-size:12px;font-weight:650;color:#8FD3A6}.ef-abgr{margin:8px 0 0;font-size:13px}
`;
