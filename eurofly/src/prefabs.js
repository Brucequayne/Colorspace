// ===== prefabs.js · Fertige Bauteile im Flugzeug-Ersteller (seit v0.44) =====
// Reiter „Prefabs“: Rümpfe samt Fahrwerk, Fenstern und Türen, Flügel samt Klappen, Rudern, Störklappen, Flaptracks, Biegung und Triebwerks-Stellen, Leitwerke samt Rudern,
// Triebwerke, Einzelteile. Mitgelieferte kommen aus dem Baukasten (flugbau.js) und von den Standard-Flugzeugen, eigene werden im Browser gespeichert (KEYS.prefabs).
//
// Ein Prefab: { id, n: Name, k: Art, d: Daten }. d je Art (alles wie im Modell, siehe planemesh.js):
//   rumpf   { body, parts (Rumpfteile), fen, tuer, tf, tr, wf, wr, gy, rf, rm, brk, ank }   ank = Anker: wo Flügel und Leitwerk an diesem Rumpf sitzen [y, z]
//   fluegel { wing, parts, flex, engs }     leit { htail, vtail, parts }     trieb { eng, art, pr }     teil { parts: [ein Teil] }
// Beim Einsetzen ersetzt es die gleiche Gruppe im Modell. „Passend ansetzen“: Flügel und Leitwerk rücken an die Stelle der alten; bei einem neuen Rumpf wandern Flügel und Leitwerk
// (mit allem, was an ihnen hängt) an dessen Anker.
import { t, addTexts, L2, tl, el, esc, store, KEYS, PR } from "ef/core.js";
import { teile, teilPruefen, eltern, engEltern, kinder } from "ef/klappen.js";
import { bodyBox } from "ef/carmesh.js";
import { schnittBox, rundeModell, fluegelFlaeche, istProp, propParams } from "ef/planemesh.js";
import * as B from "ef/flugbau.js";
import { STD_PLANES } from "ef/standardflugzeuge.js";

addTexts({
  pfTab: L2("Prefabs", "Prefabs"), pfT: L2("Fertige Bauteile", "Ready-made parts"), pfH: L2("Einsetzen tauscht das gleiche Bauteil am Flugzeug „{n}“ aus. Mit ↶ kommt das alte zurück.", "Insert replaces the same component on the aircraft “{n}”. ↶ brings the old one back."),
  pfk_rumpf: L2("Rümpfe", "Fuselages"), pfk_fluegel: L2("Flügel", "Wings"), pfk_leit: L2("Leitwerke", "Tails"), pfk_trieb: L2("Triebwerke", "Engines"), pfk_teil: L2("Einzelteile", "Single parts"),
  pfs_rumpf: L2("Rumpf mit Rumpfteilen, Fahrwerk, Fenstern und Türen", "Fuselage with its parts, landing gear, windows and doors"), pfs_fluegel: L2("Flügel mit Klappen, Querrudern, Störklappen, Flaptracks, Biegung und Triebwerks-Stellen", "Wing with flaps, ailerons, spoilers, flap tracks, flex and engine positions"), pfs_leit: L2("Höhen- und Seitenleitwerk mit Rudern", "Horizontal and vertical tail with control surfaces"), pfs_trieb: L2("Triebwerk oder Propeller-Gondel (die Stellen am Flügel bleiben)", "Engine or propeller nacelle (positions on the wing stay)"), pfs_teil: L2("Das im Reiter Modell gewählte Teil: {n}", "The part selected in the Model tab: {n}"), pfs_teil0: L2("Wähle zuerst im Reiter Modell ein bewegliches Teil oder ein Rumpfteil.", "First select a moving part or a fuselage part in the Model tab."),
  pfSp: L2("Von diesem Flugzeug speichern", "Save from this aircraft"), pfName: L2("Name", "Name"), pfSpB: L2("Als Prefab speichern", "Save as prefab"), pfSpOk: L2("„{n}“ gespeichert.", "“{n}” saved."), pfVoll: L2("Speichern hat nicht geklappt, der Browser-Speicher ist voll.", "Saving failed, the browser storage is full."),
  pfFertig: L2("Mitgeliefert", "Included"), pfEigen: L2("Eigene", "Your own"), pfKein: L2("Noch keine eigenen Prefabs in dieser Gruppe.", "No prefabs of your own in this group yet."), pfEin: L2("Einsetzen", "Insert"), pfDazu: L2("Hinzufügen", "Add"), pfDel: L2("Löschen", "Delete"), pfDelS: L2("Wirklich löschen?", "Really delete?"), pfExp: L2("Exportieren", "Export"), pfImp: L2("Prefab importieren", "Import prefab"), pfImpBad: L2("Diese Datei ist kein EuroFly-Prefab.", "This file is not a EuroFly prefab."),
  pfPass: L2("Passend ansetzen", "Fit in place"), pfWie: L2("Wie gespeichert", "As saved"), pfPassH: L2("Passend: sitzt dort, wo das alte Bauteil saß. Bei einem neuen Rumpf rücken Flügel und Leitwerk an die richtige Stelle.", "Fit: sits where the old component was. With a new fuselage, wing and tail move to the right place."),
  pfOk: L2("„{n}“ ist eingesetzt. Gewichte, Schub und Tempo stellst du im Reiter Specs ein.", "“{n}” is in place. Set weights, thrust and speeds in the Specs tab."), pfOkT: L2("„{n}“ ist dazugekommen.", "“{n}” was added."),
  pfiW: L2("{b} m Spannweite · {s} m² · {n} Klappen/Ruder", "{b} m span · {s} m² · {n} flaps/surfaces"), pfiR: L2("{l} m lang · {b} m breit · {r} Räder", "{l} m long · {b} m wide · {r} wheels"), pfiL: L2("{b} m breit · {h} m hoch", "{b} m wide · {h} m high"), pfiT: L2("Ø {d} m · {l} m lang", "Ø {d} m · {l} m long"), pfiP: L2("Propeller Ø {d} m · {n} Blätter", "Propeller Ø {d} m · {n} blades"), pfiE: L2("{f} Flächen", "{f} faces"),
  pfw_turboprop: L2("Turboprop, gerade · 27 m", "Turboprop, straight · 27 m"), pfw_regional: L2("Regionaljet · 29 m", "Regional jet · 29 m"), pfw_b250: L2("Bolder B-250 · 36 m", "Bolder B-250 · 36 m"), pfw_mittel: L2("Langstrecke mittel · 49 m", "Medium widebody · 49 m"), pfw_gross: L2("Langstrecke groß · 61 m", "Large widebody · 61 m"), pfw_jumbo: L2("Jumbo, 4 Triebwerke · 65 m", "Jumbo, 4 engines · 65 m"),
  pfr_regional: L2("Regional · 28 m, Ø 2,9 m", "Regional · 28 m, Ø 2.9 m"), pfr_b250: L2("Bolder B-250 · 38 m, Ø 3,8 m", "Bolder B-250 · 38 m, Ø 3.8 m"), pfr_mittel: L2("Großraum · 54 m, Ø 5,0 m", "Widebody · 54 m, Ø 5.0 m"), pfr_gross: L2("Großraum lang · 68 m, Ø 5,9 m", "Long widebody · 68 m, Ø 5.9 m"),
  pfl_t: L2("T-Leitwerk, klein", "T-tail, small"), pfl_b250: L2("Bolder B-250", "Bolder B-250"), pfl_gross: L2("Großraum", "Widebody"), pft_klein: L2("Fan klein (Regionaljet)", "Small fan (regional jet)"), pft_b250: L2("Fan der B-250, unten flach", "B-250 fan, flat bottom"), pft_gross: L2("Fan groß (Großraum)", "Large fan (widebody)"), pft_prop: L2("Turboprop, 6 Blätter", "Turboprop, 6 blades")
});
export const ARTEN = ["rumpf", "fluegel", "leit", "trieb", "teil"];
const kopie = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

// ---------- Aus dem Modell herauslösen ----------
/* Bezugspunkte [y, z]: Flügel an der Rumpfwand (Viertel der Tiefe), Leitwerk am Fuß des Seitenleitwerks */
const flRef = (W, hw) => { const b = bodyBox(W), s = schnittBox(W, 0, Math.min(b.W / 2 * 0.6, Math.max(0.3, hw)) + 0.0013) || b; return [(s.y0 + s.y1) / 2, s.z1 - 0.25 * (s.z1 - s.z0)]; };
const leRef = (V) => { const b = bodyBox(V), s = schnittBox(V, 1, b.y0 + 0.3 * (b.y1 - b.y0) + 0.0013) || b; return [b.y0, s.z1 - 0.25 * (s.z1 - s.z0)]; };
const istRuder = (q, m) => { const e = eltern(m, q); return e === "htail" || e === "vtail" ? q.t !== "body" : q.t === "elev" || q.t === "tail" || q.t === "rud"; };
const gruppeVon = (m, q) => (q.t === "body" || (q.t === "luke" && q.pa !== "wing") ? "rumpf" : istRuder(q, m) ? "leit" : "fluegel");
const teileDer = (m, k) => teile(m).filter((q) => gruppeVon(m, q) === k);
export function herausloesen(m, k, teil) {
  if (k === "rumpf") { const hw = bodyBox(m.body).W / 2, o = { body: m.body, parts: teileDer(m, k), ank: { wing: flRef(m.wing, hw), leit: leRef(m.vtail) } }; ["fen", "tuer", "tf", "tr", "wf", "wr", "gy", "rf", "rm", "brk"].forEach((x) => { if (m[x] != null) o[x] = m[x]; }); return kopie(o); }
  if (k === "fluegel") return kopie({ wing: m.wing, parts: teileDer(m, k), flex: m.flex || null, engs: (m.engs || []).filter((_, i) => engEltern(m, i) === "wing") });
  if (k === "leit") return kopie({ htail: m.htail, vtail: m.vtail, parts: teileDer(m, k) });
  if (k === "trieb") return kopie({ eng: m.eng, art: istProp(m) ? "prop" : "turbine", pr: istProp(m) ? propParams(m) : null });
  if (k === "teil" && teil) { const q = kopie(teil); delete q.kl; delete q.pa; delete q.id; return { parts: [q] }; } return null;
}

// ---------- Einsetzen ----------
const schieben = (M, dy, dz) => M.p.forEach((q) => { q[1] += dy; q[2] += dz; });
const teilSchieben = (q, dy, dz) => { schieben(q, dy, dz); if (q.ax) { q.ax.yi += dy; q.ax.yo += dy; q.ax.zi += dz; q.ax.zo += dz; } };
/* neue Kennungen, damit sich eingesetzte und vorhandene Teile nicht verwechseln */
function kennungenNeu(m, L) { const v = new Set(); teile(m).forEach((q) => { [q.id, q.kl, q.pa].forEach((x) => { if (x) v.add(x); }); }); const neu = {}; let n = 1; L.forEach((q) => { if (!q.id) return; while (v.has("k" + n)) n++; neu[q.id] = "k" + n; v.add("k" + n); }); L.forEach((q) => { if (q.id) q.id = neu[q.id]; if (q.kl) { if (neu[q.kl]) q.kl = neu[q.kl]; else delete q.kl; } if (q.pa && !/^(body|wing|htail|vtail|-)$/.test(q.pa)) { if (neu[q.pa]) q.pa = neu[q.pa]; else delete q.pa; } }); }
function ersetzen(m, k, L) { const alt = teileDer(m, k), weg = new Set(alt.map((q) => q.id).filter(Boolean)), P = teile(m).filter((q) => alt.indexOf(q) < 0); m.parts = P; kennungenNeu(m, L); m.parts = P.concat(L.map(teilPruefen)); m.parts.forEach((q) => { if (q.pa && weg.has(q.pa) && !L.includes(q)) delete q.pa; }); if (!m.parts.length) delete m.parts; }
/* setzt d (Daten eines Prefabs der Art k) ins Modell m ein. passend = an die Stelle des alten Bauteils */
export function einsetzen(m, k, d0, passend) {
  const d = kopie(d0), P = d.parts || [];
  if (k === "rumpf") {
    const A = d.ank; ersetzen(m, k, P); m.body = d.body; ["fen", "tuer", "rf", "rm", "brk"].forEach((x) => { if (d[x]) m[x] = d[x]; else delete m[x]; }); ["tf", "tr", "wf", "wr", "gy"].forEach((x) => { if (d[x] != null) m[x] = d[x]; });
    if (passend && A) {
      const ruecken = (wo, dy, dz) => { const K = new Set(), E = []; wo.forEach((x) => { schieben(m[x], dy, dz); const c = kinder(m, x); c.parts.forEach((q) => { if (gruppeVon(m, q) !== "rumpf") K.add(q); }); c.engs.forEach((i) => { if (E.indexOf(i) < 0) E.push(i); }); }); K.forEach((q) => teilSchieben(q, dy, dz)); E.forEach((i) => { m.engs[i][1] += dy; m.engs[i][2] += dz; }); };
      const hw = bodyBox(m.body).W / 2, a = flRef(m.wing, hw), b = leRef(m.vtail); ruecken(["wing"], A.wing[0] - a[0], A.wing[1] - a[1]); ruecken(["vtail", "htail"], A.leit[0] - b[0], A.leit[1] - b[1]);
    }
  } else if (k === "fluegel") {
    const hw = bodyBox(m.body).W / 2, a = flRef(m.wing, hw), n = flRef(d.wing, hw), dy = passend ? a[0] - n[0] : 0, dz = passend ? a[1] - n[1] : 0, fest = (m.engs || []).filter((_, i) => engEltern(m, i) !== "wing");
    ersetzen(m, k, P); schieben(d.wing, dy, dz); P.forEach((q) => teilSchieben(q, dy, dz)); m.wing = d.wing; if (d.flex) m.flex = d.flex; else delete m.flex; if (d.engs && d.engs.length && fest.length < Math.max(1, (m.engs || []).length)) { m.engs = d.engs.map((e) => [e[0], e[1] + dy, e[2] + dz]).concat(fest); delete m.engPa; }
  } else if (k === "leit") {
    const a = leRef(m.vtail), n = leRef(d.vtail), dy = passend ? a[0] - n[0] : 0, dz = passend ? a[1] - n[1] : 0; ersetzen(m, k, P); schieben(d.htail, dy, dz); schieben(d.vtail, dy, dz); P.forEach((q) => teilSchieben(q, dy, dz)); m.htail = d.htail; m.vtail = d.vtail;
  } else if (k === "trieb") { m.eng = d.eng; m.art = d.art || "turbine"; if (d.pr) m.pr = d.pr; }
  else if (k === "teil") { if (!Array.isArray(m.parts)) m.parts = []; const v = new Set(m.parts.map((q) => q.n)); P.forEach((q) => { let n = q.n, i = 2; while (v.has(n)) n = q.n + " " + i++; q.n = n; m.parts.push(teilPruefen(q)); }); }
  return rundeModell(m);
}

// ---------- Mitgelieferte ----------
const std = (id, k) => () => herausloesen(STD_PLANES.find((p) => p.id === id).def.mdl, k);
const HK = "ef-std-mil-3", TF = "ef-std-9", BB = "ef-std-b250-3", S5 = "ef-std-s500-2";
export const FERTIG = [
  { id: "r1", k: "rumpf", n: "pfr_regional", f: () => B.rumpfSatz({ L: 28, W: 2.9, H: 3.05, achsen: 1, tueren: 2 }) }, { id: "r2", k: "rumpf", n: "pfr_b250", f: std(BB, "rumpf") }, { id: "r3", k: "rumpf", n: "pfr_mittel", f: () => B.rumpfSatz({ L: 54, W: 5.03, H: 5.2, achsen: 2, tueren: 3 }) }, { id: "r4", k: "rumpf", n: "pfr_gross", f: () => B.rumpfSatz({ L: 68, W: 5.9, H: 6.05, achsen: 2, tueren: 4 }) }, { id: "r5", k: "rumpf", n: "Harkon-400", f: std(HK, "rumpf") }, { id: "r6", k: "rumpf", n: "TESTFLUGZEUG", f: std(TF, "rumpf") }, { id: "r7", k: "rumpf", n: "Harkon S-300", f: std(S5, "rumpf") },
  { id: "w1", k: "fluegel", n: "pfw_turboprop", f: B.FLUEGEL.turboprop }, { id: "w2", k: "fluegel", n: "pfw_regional", f: B.FLUEGEL.regional }, { id: "w3", k: "fluegel", n: "pfw_b250", f: std(BB, "fluegel") }, { id: "w4", k: "fluegel", n: "pfw_mittel", f: B.FLUEGEL.mittel }, { id: "w5", k: "fluegel", n: "pfw_gross", f: B.FLUEGEL.gross }, { id: "w6", k: "fluegel", n: "pfw_jumbo", f: B.FLUEGEL.jumbo }, { id: "w7", k: "fluegel", n: "Harkon-400", f: std(HK, "fluegel") }, { id: "w8", k: "fluegel", n: "TESTFLUGZEUG", f: std(TF, "fluegel") }, { id: "w9", k: "fluegel", n: "Harkon S-300", f: std(S5, "fluegel") },
  { id: "l1", k: "leit", n: "pfl_t", f: B.LEITWERKE.tleitwerk }, { id: "l2", k: "leit", n: "pfl_b250", f: std(BB, "leit") }, { id: "l3", k: "leit", n: "pfl_gross", f: B.LEITWERKE.gross }, { id: "l4", k: "leit", n: "Harkon-400", f: std(HK, "leit") }, { id: "l5", k: "leit", n: "TESTFLUGZEUG", f: std(TF, "leit") }, { id: "l6", k: "leit", n: "Harkon S-300", f: std(S5, "leit") },
  { id: "t1", k: "trieb", n: "pft_klein", f: B.TRIEBWERKE.klein }, { id: "t2", k: "trieb", n: "pft_b250", f: std(BB, "trieb") }, { id: "t3", k: "trieb", n: "pft_gross", f: B.TRIEBWERKE.gross }, { id: "t4", k: "trieb", n: "pft_prop", f: B.TRIEBWERKE.prop }, { id: "t5", k: "trieb", n: "Harkon-400", f: std(HK, "trieb") }, { id: "t6", k: "trieb", n: "TESTFLUGZEUG", f: std(TF, "trieb") }, { id: "t7", k: "trieb", n: "Harkon S-300", f: std(S5, "trieb") }
];
const DAT = {}, daten = (p) => (p.f ? DAT[p.id] || (DAT[p.id] = p.f()) : p.d);
const nameVon = (p) => (p.f && /^pf/.test(p.n) ? t(p.n) : p.n);

// ---------- Eigene ----------
export function eigene() { const L = store.get(KEYS.prefabs, []); return Array.isArray(L) ? L.filter((p) => p && p.d && ARTEN.indexOf(p.k) >= 0) : []; }
const sichern = (L) => store.set(KEYS.prefabs, L);
const pruefen = (p) => { const D = p && p.d; if (!D || ARTEN.indexOf(p.k) < 0) return false; const nz = (x) => x && Array.isArray(x.p) && Array.isArray(x.f) && x.p.length && x.f.every((f) => Array.isArray(f.v) && f.v.every((i) => i >= 0 && i < x.p.length)) && x.p.every((q) => Array.isArray(q) && q.length === 3 && q.every(isFinite)); const need = { rumpf: ["body", "tf", "tr"], fluegel: ["wing"], leit: ["htail", "vtail"], trieb: ["eng"], teil: [] }[p.k]; return need.every((x) => nz(D[x])) && (D.parts || []).every(nz) && (p.k !== "teil" || (D.parts || []).length > 0); };

// ---------- Kleines Bild: Umriss von oben (Flügel), von der Seite (Rumpf, Leitwerk, Teile) oder von vorne (Triebwerk) ----------
const BILD = new Map();
function bild(p) {
  const key = p.id + (p.n || ""); if (BILD.has(key)) return BILD.get(key); const D = daten(p), F = [], dazu = (M, sp, off) => { if (M) (sp ? [1, -1] : [1]).forEach((s) => M.f.forEach((f) => F.push({ v: f.v.map((i) => { const q = M.p[i]; return [q[0] * s + (off ? off[0] : 0), q[1] + (off ? off[1] : 0), q[2] + (off ? off[2] : 0)]; }), c: f.t === "win" ? "#22303A" : f.c || "#888888" }))); }; let A = [2, 1], tief = 0;
  if (p.k === "rumpf") { dazu(D.body); (D.parts || []).forEach((q) => dazu(q)); dazu(D.tr, false, [D.wr[0], 0.6, D.wr[1]]); dazu(D.tf, false, [0, 0.4, D.wf[1]]); } else if (p.k === "fluegel") { dazu(D.wing, true); (D.parts || []).forEach((q) => dazu(q, true)); A = [0, 2]; tief = 1; } else if (p.k === "leit") { dazu(D.vtail); dazu(D.htail); (D.parts || []).forEach((q) => dazu(q)); } else if (p.k === "trieb") { dazu(D.eng); A = [2, 1]; } else (D.parts || []).forEach((q) => dazu(q));
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; F.forEach((f) => { f.t = f.v.reduce((s, q) => s + q[tief], 0) / f.v.length; f.v.forEach((q) => { a0 = Math.min(a0, q[A[0]]); a1 = Math.max(a1, q[A[0]]); b0 = Math.min(b0, q[A[1]]); b1 = Math.max(b1, q[A[1]]); }); }); F.sort((x, y) => x.t - y.t);
  const c = document.createElement("canvas"), W = c.width = 400, H = c.height = 130, x = c.getContext("2d"), s = Math.min((W - 24) / (a1 - a0 || 1), (H - 18) / (b1 - b0 || 1)), dreh = A[0] === 2 ? -1 : 1, X = (v) => W / 2 + dreh * (v - (a0 + a1) / 2) * s, Y = (v) => H / 2 - (v - (b0 + b1) / 2) * s; x.lineJoin = "round"; x.lineWidth = 0.6;
  F.forEach((f) => { const u = f.v, n = [0, 0, 0]; for (let i = 0; i < u.length; i++) { const p0 = u[i], q0 = u[(i + 1) % u.length]; n[0] += (p0[1] - q0[1]) * (p0[2] + q0[2]); n[1] += (p0[2] - q0[2]) * (p0[0] + q0[0]); n[2] += (p0[0] - q0[0]) * (p0[1] + q0[1]); } const l = Math.hypot(...n) || 1, h = 0.62 + 0.38 * Math.max(0, Math.abs(n[tief]) / l * 0.55 + Math.abs(n[1] / l) * 0.45), k = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(f.c), g = k ? [1, 2, 3].map((i) => Math.round(parseInt(k[i], 16) * h)) : [140, 140, 140]; x.fillStyle = x.strokeStyle = "rgb(" + g.join(",") + ")"; x.beginPath(); u.forEach((q, i) => { const px = X(q[A[0]]), py = Y(q[A[1]]); if (i) x.lineTo(px, py); else x.moveTo(px, py); }); x.closePath(); x.fill(); x.stroke(); });
  const u = c.toDataURL("image/png"); BILD.set(key, u); return u;
}
const zahl = (v, d) => (+v).toFixed(d == null ? 1 : d).replace(".", PR.lang === "en" ? "." : ",");
function info(p) {
  const D = daten(p); if (p.k === "fluegel") return t("pfiW").replace("{b}", zahl(bodyBox(D.wing).W)).replace("{s}", zahl(fluegelFlaeche(D), 0)).replace("{n}", D.parts.filter((q) => q.t !== "track").length); if (p.k === "rumpf") { const b = bodyBox(D.body), r = (M) => M.f.filter((f) => f.rim).length / 2, n = Math.round(r(D.tr) * 2 + r(D.tf) * (D.wf[0] > 0.05 ? 2 : 1)); return t("pfiR").replace("{l}", zahl(b.L)).replace("{b}", zahl(b.W)).replace("{r}", n || "?"); }
  if (p.k === "leit") { const b = bodyBox(D.htail), v = bodyBox(D.vtail); return t("pfiL").replace("{b}", zahl(b.W)).replace("{h}", zahl(v.H)); } if (p.k === "trieb") { if (D.art === "prop" && D.pr) return t("pfiP").replace("{d}", zahl(D.pr.d)).replace("{n}", D.pr.n); const b = bodyBox(D.eng); return t("pfiT").replace("{d}", zahl(b.W)).replace("{l}", zahl(b.L)); } return t("pfiE").replace("{f}", D.parts[0].f.length);
}

// ---------- Reiter ----------
export class PrefabTab {
  constructor(ed) { this.ed = ed; const u = store.get(KEYS.ui, {}) || {}; this.k = ARTEN.indexOf(u.pfK) >= 0 ? u.pfK : "fluegel"; this.pass = u.pfPass !== false; this.sicher = null; this.name = ""; }
  merken() { const u = store.get(KEYS.ui, {}) || {}; u.pfK = this.k; u.pfPass = this.pass; store.set(KEYS.ui, u); }
  karte(p, own) { let b = "", i = ""; try { b = bild(p); i = info(p); } catch (e) { i = "?"; } return '<div class="ef-pfk"><img src="' + b + '" alt="" loading="lazy"><b>' + esc(nameVon(p)) + "</b><small>" + esc(i) + '</small><div><button class="ef-pri" data-pf="ein" data-id="' + p.id + '">' + t(p.k === "teil" ? "pfDazu" : "pfEin") + "</button>" + (own ? '<button data-pf="exp" data-id="' + p.id + '">' + t("pfExp") + '</button><button data-pf="del" data-id="' + p.id + '" class="ef-dangerl">' + t(this.sicher === p.id ? "pfDelS" : "pfDel") + "</button>" : "") + "</div></div>"; }
  html() {
    const k = this.k, E = eigene().filter((p) => p.k === k), F = FERTIG.filter((p) => p.k === k), q = this.ed.bau.teil, seg = (at, L, cur) => '<div class="ef-seg ef-pfseg">' + L.map((o) => '<button data-pf="' + at + '" data-v="' + o[0] + '" aria-pressed="' + (o[0] === cur) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    let h = "<h4>" + t("pfT") + '</h4><p class="ef-dim ef-cbp">' + esc(t("pfH").replace("{n}", this.ed.d.name || "?")) + "</p>" + seg("art", ARTEN.map((a) => [a, "pfk_" + a]), k); if (k !== "teil" && k !== "trieb") h += seg("pass", [["1", "pfPass"], ["0", "pfWie"]], this.pass ? "1" : "0") + '<p class="ef-dim ef-cbp">' + t("pfPassH") + "</p>";
    h += "<h4>" + t("pfEigen") + "</h4>" + (E.length ? '<div class="ef-pfl">' + E.map((p) => this.karte(p, true)).join("") + "</div>" : '<p class="ef-dim ef-cbp">' + t("pfKein") + "</p>"); const kann = k !== "teil" || !!q;
    h += '<div class="ef-pfsp"><button class="ef-cbwide" data-pf="spauf" aria-expanded="' + !!this.spAuf + '">' + (this.spAuf ? "▾ " : "＋ ") + t("pfSp") + "</button>" + (this.spAuf ? '<p class="ef-dim ef-cbp">' + esc(k === "teil" ? (q ? t("pfs_teil").replace("{n}", q.n) : t("pfs_teil0")) : t("pfs_" + k)) + "</p>" + (kann ? '<label class="ef-row"><span>' + t("pfName") + '</span><input type="text" data-pfn maxlength="40" value="' + esc(this.name || (k === "teil" ? q.n : this.ed.d.name) || "") + '"></label><button class="ef-cbwide" data-pf="sp">' + t("pfSpB") + "</button>" : "") : "") + '<button class="ef-cbwide" data-pf="imp">' + t("pfImp") + '</button><input type="file" id="ef-pffile" accept=".json,application/json" hidden></div>';
    if (F.length) h += "<h4>" + t("pfFertig") + '</h4><div class="ef-pfl">' + F.map((p) => this.karte(p, false)).join("") + "</div>"; return h;
  }
  click(e) {
    const b = e.target.closest("[data-pf]"); if (!b) return false; const a = b.getAttribute("data-pf"), id = b.getAttribute("data-id"), ed = this.ed, m = ed.d.mdl, p = id ? FERTIG.concat(eigene()).find((q) => q.id === id) : null; if (a !== "del") this.sicher = null;
    if (a === "art") { this.k = b.getAttribute("data-v"); this.name = ""; this.merken(); ed.panel(); ed.root.querySelector("#ef-cepanel").scrollTop = 0; }
    else if (a === "spauf") { this.spAuf = !this.spAuf; ed.panel(); }
    else if (a === "pass") { this.pass = b.getAttribute("data-v") === "1"; this.merken(); ed.panel(); }
    else if (a === "ein" && p) { const B2 = ed.bau; B2.cancel(); B2.snap(); einsetzen(m, p.k, daten(p), this.pass); B2.ziel = p.k === "fluegel" ? "wing" : p.k === "leit" ? "htail" : p.k === "trieb" ? "eng" : p.k === "teil" ? "pt" + (m.parts.length - 1) : "body"; B2.engI = 0; B2.sel = new Set(); B2.fertig(); ed.panel(); ed.app.toast(t(p.k === "teil" ? "pfOkT" : "pfOk").replace("{n}", nameVon(p)), 6000); }
    else if (a === "sp") { const n = String((ed.root.querySelector("[data-pfn]") || {}).value || "").trim() || ed.d.name || "Prefab", d = herausloesen(m, this.k, ed.bau.teil); if (!d) return true; const L = eigene(); L.push({ id: "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: n, k: this.k, d: d }); const ok = sichern(L); this.name = ""; ed.panel(); ed.app.toast(ok === false ? t("pfVoll") : t("pfSpOk").replace("{n}", n)); }
    else if (a === "del" && p) { if (this.sicher !== id) { this.sicher = id; ed.panel(); return true; } this.sicher = null; sichern(eigene().filter((q) => q.id !== id)); ed.panel(); }
    else if (a === "exp" && p) { const u = URL.createObjectURL(new Blob([JSON.stringify({ eurofly: "prefab", n: p.n, k: p.k, d: p.d })], { type: "application/json" })), ln = document.createElement("a"); ln.href = u; ln.download = "EuroFly_Prefab_" + String(p.n).replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".json"; ln.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
    else if (a === "imp") ed.root.querySelector("#ef-pffile").click(); return true;
  }
  change(e) {
    if (e.target.id !== "ef-pffile" || !e.target.files[0]) return false; const f = e.target.files[0]; e.target.value = "";
    f.text().then((s) => { let o = null; try { o = JSON.parse(s); } catch (x) { } if (!o || o.eurofly !== "prefab" || !pruefen(o)) { this.ed.app.toast(t("pfImpBad")); return; } const L = eigene(); L.push({ id: "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: String(o.n || "Prefab").slice(0, 40), k: o.k, d: o.d }); sichern(L); this.k = o.k; this.merken(); this.ed.panel(); this.ed.app.toast(t("pfSpOk").replace("{n}", o.n || "Prefab")); }); return true;
  }
  input(e) { if (e.target.hasAttribute && e.target.hasAttribute("data-pfn")) { this.name = e.target.value; return true; } return false; }
}
void tl; void el;
export const PF_CSS = `
.ef-root .ef-cecars button.ef-pspiel{border-left:5px solid #3F87D9}.ef-root .ef-cecars button.ef-plokal{border-left:5px solid #E0564A}.ef-pnur{margin-bottom:8px}.ef-pnur[aria-pressed="true"]{background:#7FA9CC!important;color:#121924!important}.ef-pleg b{display:inline-block;width:10px;height:10px;border-radius:3px;margin:0 5px 0 0;vertical-align:-1px}.ef-pleg b+b,.ef-pleg b.ef-plokal{margin-left:8px}.ef-pleg b.ef-pspiel{background:#3F87D9}.ef-pleg b.ef-plokal{background:#E0564A}
.ef-pfseg{flex-wrap:wrap}.ef-pfl{display:grid;gap:10px;margin:6px 0 12px}.ef-pfk{background:rgba(0,0,0,.22);border-radius:10px;padding:8px 10px 10px}.ef-pfk img{display:block;width:100%;height:auto;aspect-ratio:400/130;object-fit:contain;margin-bottom:4px}.ef-pfk b{display:block;font-size:14px}.ef-pfk small{display:block;color:#A6B4C6;font-size:12px;margin:1px 0 7px}.ef-pfk>div{display:flex;gap:6px}.ef-pfk>div button{flex:1;padding:7px 6px;font-size:13px}.ef-pfsp{display:grid;gap:6px;margin:4px 0 12px}
`;
