// ===== service.js · Board-Service von Hand: Wagen schieben, Gäste ansprechen, Bestellung bringen (seit Euro Flight Simulator v0.65) =====
// Hängt am Innenraum (innenraum.js, I.sv). Geht allein (der Autopilot fliegt) und zu zweit (einer fliegt, der andere bedient).
// Ablauf: vorne oder hinten im Gang Wagen holen (Getränke, Snacks oder Hauptmahlzeit) → Gäste mit Wunsch haben ein Ausrufezeichen → danebenstehen, E: ansprechen → Sprechblase mit Bestellung →
//   Waren am Wagen anklicken (Fadenkreuz) → zurück zum Gast, E: übergeben → Geld. Anderer Wagen: am vorderen oder hinteren Ende des Gangs.
// Wer was will, steht fest: gerechnet aus der Nummer des Auftrags, dem Sitz und der Sorte (wunsch). So sehen beide Spieler dieselben Gäste, ohne dass etwas übertragen werden muss.
//   Übertragen wird nur, wer schon bedient ist (mitflug.js, „sv“). Gespeichert im Auftrag: bsS = bediente (Sitz × 3 + Sorte), bsH = Einnahmen von Hand (in bsE enthalten), bsG = Anzahl Gäste.
// Geld: Preis der Waren + Tempo-Bonus (karriere.js, HAND). Verkauft wird nur bei serviceStand = 3: gebucht, eingeschaltet, in der Luft, Anschnallzeichen aus.
import * as THREE from "three";
import { t, addTexts, L2, tl, fmt, clamp, lerp, el, esc, hash2 } from "ef/core.js";
import { Netz, wagenNetz, wegHoehe } from "ef/innenbau.js";
import { audioCtx, masterOut } from "ef/jetsound.js";
import * as K from "ef/karriere.js";

addTexts({
  svHol: L2("Servicewagen holen", "Get a service trolley"), svHolN: L2("Servicewagen (Board-Service ist nicht gebucht)", "Service trolley (cabin service not booked)"), svWe: L2("Wagen wechseln oder abstellen", "Change or put away the trolley"), svFrag: L2("Ansprechen", "Talk to guest"), svGib: L2("Übergeben", "Hand over"),
  svT: L2("Servicewagen", "Service trolley"), svTT: L2("Womit gehst du los?", "What do you want to serve?"), svNoch: L2("{n} Gäste warten", "{n} guests waiting"), svNoch1: L2("1 Gast wartet", "1 guest waiting"), svAlle: L2("alle bedient", "everyone served"), svWeg: L2("Wagen abstellen", "Put the trolley away"), svZu: L2("Schließen", "Close"),
  svFl0: L2("Der Service läuft, solange du fliegst und das Anschnallzeichen aus ist.", "Service runs while you are flying with the seat belt sign off."), svPause: L2("Pause: Anschnallzeichen an oder Service aus", "Paused: seat belt sign on or service off"), svQ: L2("zurücklegen", "put back"), svVoll: L2("Mehr als {n} Teile kannst du nicht tragen.", "You can't carry more than {n} items."), svDirekt: L2("Geh zum vorderen oder hinteren Ende des Gangs.", "Go to the front or rear end of the aisle."),
  svS0: L2("Ich hätte gern {x}, bitte.", "I'd like {x}, please."), svS1: L2("Für mich {x}, danke!", "{x} for me, thanks!"), svS2: L2("Haben Sie {x}?", "Do you have {x}?"), svS3: L2("Hallo! Ich nehme {x}.", "Hi! I'll have {x}."), svS4: L2("Einmal hier! {x}, bitte.", "Over here! {x}, please."),
  svUnd: L2(" und ", " and "), svFehlt: L2("Da fehlt noch etwas.", "Something is still missing."), svDank0: L2("Danke schön!", "Thank you!"), svDank1: L2("Perfekt, danke!", "Perfect, thanks!"), svDank2: L2("Das ging ja schnell!", "That was quick!"), svBon: L2("Tempo-Bonus", "Speed bonus"), svTempo: L2("Tempo +{p} %", "Speed +{p} %"), svFertig: L2("Mit diesem Wagen sind alle bedient. Hol am Ende des Gangs einen anderen.", "Everyone is served with this trolley. Get another one at the end of the aisle."), svHand: L2("Service von Hand ({n} Gäste)", "Service by hand ({n} guests)"), svHand1: L2("Service von Hand (1 Gast)", "Service by hand (1 guest)")
});

/* ---------- Waren: n = Name, e = Preis in €. Snacks und Getränke 15–35 €, Hauptmahlzeiten 30–90 € ---------- */
export const SORTEN = [
  { n: L2("Getränke", "Drinks"), f: "#3F72B8", w: [{ n: L2("Wasser", "water"), e: 15 }, { n: L2("Cola", "cola"), e: 22 }, { n: L2("Kaffee", "coffee"), e: 26 }, { n: L2("Rotwein", "red wine"), e: 35 }] },
  { n: L2("Snacks", "Snacks"), f: "#E08B3C", w: [{ n: L2("Salzstangen", "pretzel sticks"), e: 15 }, { n: L2("Winegums", "wine gums"), e: 21 }, { n: L2("Chips", "chips"), e: 28 }, { n: L2("Cookies", "cookies"), e: 35 }] },
  { n: L2("Hauptmahlzeit", "Main meals"), f: "#4E8F5B", w: [{ n: L2("Gemüsecurry", "vegetable curry"), e: 30 }, { n: L2("Pasta", "pasta"), e: 45 }, { n: L2("Lachs", "salmon"), e: 68 }, { n: L2("Steak", "steak"), e: 90 }] }
];
const HALT = 4, VOR = 0.78, REICH = 1.12, EYE = 1.5, V = () => new THREE.Vector3();   /* Teile in der Hand · Abstand Spieler–Wagen (m) · Reichweite längs zum Gast (m) */

/* ---------- Wünsche ---------- */
const saat = (m) => { const s = String(m.id) + m.a + m.b; let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 99991; return h; };
export const wunsch = (s, i, a) => hash2(i * 3 + a, s, 211) < K.HAND.will;
/* Bestellung: Liste der Waren-Nummern, höchstens 3 Teile */
export function bestellung(s, i, a) {
  const r = (k) => hash2(i * 3 + a, s, 300 + k), M = a === 2, L = [], x = Math.floor(r(1) * 3.999), n = (k) => (r(k) < (M ? 0.12 : 0.28) ? 2 : 1); for (let k = n(2); k > 0; k--) L.push(x);
  if (r(3) < (M ? 0.18 : 0.42)) { const y = (x + 1 + Math.floor(r(4) * 2.999)) % 4; for (let k = L.length > 1 ? 1 : n(5); k > 0; k--) L.push(y); } return L;
}
const preis = (a, L) => L.reduce((e, k) => e + SORTEN[a].w[k].e, 0), zaehl = (L) => { const o = [0, 0, 0, 0]; L.forEach((k) => o[k]++); return o; };

/* ---------- Modelle der Waren (Boden bei y = 0) ---------- */
const AUF = { rx: Math.PI / 2 };
const MACH = [[
  (N) => { N.zyl(0, 0.075, 0, 0.032, 0.15, 8, "#8FCBE8", AUF); N.zyl(0, 0.075, 0, 0.0335, 0.05, 8, "#F4F7F8", AUF); N.zyl(0, 0.165, 0, 0.018, 0.035, 8, "#2F6FB0", AUF); },
  (N) => { N.zyl(0, 0.06, 0, 0.033, 0.115, 10, "#C4302B", AUF); N.zyl(0, 0.062, 0, 0.0337, 0.02, 10, "#F6F2EC", AUF); N.zyl(0, 0.121, 0, 0.028, 0.008, 10, "#C9CED2", AUF); },
  (N) => { N.zyl(0, 0.045, 0, 0.037, 0.09, 10, "#F4F1EA", AUF); N.zyl(0, 0.045, 0, 0.0385, 0.035, 10, "#9A6A43", AUF); N.zyl(0, 0.093, 0, 0.039, 0.01, 10, "#3B2A20", AUF); },
  (N) => { N.zyl(0, 0.065, 0, 0.032, 0.13, 8, "#4B1524", AUF); N.zyl(0, 0.055, 0, 0.0335, 0.05, 8, "#E9DFC8", AUF); N.zyl(0, 0.165, 0, 0.013, 0.07, 8, "#4B1524", AUF); N.zyl(0, 0.2, 0, 0.0145, 0.02, 8, "#B08A3C", AUF); }
], [
  (N) => { N.box(0, 0.065, 0, 0.075, 0.13, 0.04, "#2F62A8"); N.box(0, 0.07, 0.0205, 0.05, 0.055, 0.002, "#F1E3BE"); [-0.024, -0.012, 0, 0.012, 0.024].forEach((x, i) => N.box(x, 0.145 + (i % 2) * 0.01, 0, 0.007, 0.05, 0.007, "#A8672F")); },
  (N) => { N.box(0, 0.055, 0, 0.1, 0.11, 0.035, "#E7C04A", { t: 0.92 }); [["#D8453E", -0.027, 0.07], ["#5BA354", 0, 0.045], ["#E07B2E", 0.026, 0.072], ["#7A3E8C", 0.012, 0.085]].forEach((q) => N.box(q[1], q[2], 0.019, 0.019, 0.019, 0.006, q[0])); },
  (N) => { N.box(0, 0.075, 0, 0.115, 0.15, 0.042, "#D8442F", { t: 0.9 }); N.box(0, 0.08, 0.0205, 0.075, 0.045, 0.004, "#F6D35A"); N.box(0, 0.143, 0, 0.108, 0.012, 0.044, "#B2321F"); },
  (N) => { [0, 1, 2].forEach((i) => N.zyl((i - 1) * 0.006, 0.014 + i * 0.026, (i % 2) * 0.006, 0.05, 0.022, 9, ["#B9783F", "#C98A4E", "#B9783F"][i], AUF)); [[0.02, 0.012], [-0.024, 0.016], [0.002, -0.022], [-0.012, -0.004], [0.028, -0.018]].forEach((q) => N.box(q[0], 0.08, q[1], 0.011, 0.006, 0.011, "#4A2A17")); }
], [0, 1, 2, 3].map((i) => (N) => {
  N.box(0, 0.011, 0, 0.142, 0.022, 0.2, "#D3D8DC"); N.box(0, 0.024, 0.012, 0.122, 0.006, 0.15, "#F6F6F2"); N.box(0.045, 0.034, -0.082, 0.04, 0.02, 0.026, "#E9B85A");
  if (i === 0) { N.box(-0.028, 0.038, 0.012, 0.05, 0.024, 0.11, "#D99A2B"); [["#5E9A48", 0.03], ["#C8452F", 0], ["#5E9A48", -0.02]].forEach((q) => N.box(-0.028, 0.053, q[1], 0.016, 0.01, 0.016, q[0])); N.box(0.03, 0.037, 0.012, 0.045, 0.022, 0.11, "#F3EEDC"); }
  else if (i === 1) { N.box(0, 0.038, 0.012, 0.1, 0.024, 0.12, "#EFD489", { t: 0.8, tz: 0.8 }); N.box(0, 0.056, 0.012, 0.055, 0.014, 0.065, "#C23B24", { t: 0.7, tz: 0.7 }); N.box(0.006, 0.066, 0.012, 0.014, 0.006, 0.014, "#4F8F3D"); }
  else if (i === 2) { N.box(-0.022, 0.039, 0.012, 0.055, 0.026, 0.125, "#EE8B68", { t: 0.8 }); N.box(-0.022, 0.053, 0.012, 0.03, 0.004, 0.1, "#F6B59A"); N.box(0.036, 0.037, -0.012, 0.035, 0.022, 0.06, "#6BA24C"); N.box(0.036, 0.036, 0.05, 0.03, 0.02, 0.03, "#F2DC5C"); }
  else { N.box(-0.018, 0.041, 0.014, 0.068, 0.03, 0.115, "#6B3A24", { t: 0.86, tz: 0.9 }); [-0.03, 0, 0.03].forEach((z) => N.box(-0.018, 0.0565, 0.014 + z, 0.055, 0.003, 0.007, "#3A1D12")); N.box(0.04, 0.037, 0.034, 0.03, 0.022, 0.06, "#E8C15A"); N.box(0.04, 0.037, -0.03, 0.03, 0.022, 0.05, "#5E9A48"); }
})];
const GEO = {}, ware = (a, k) => GEO[a * 4 + k] || (GEO[a * 4 + k] = (() => { const N = new Netz(); MACH[a][k](N); return N.geo("m"); })());
/* Plätze auf dem Wagen (Spieler steht bei +z): zwei vorne, zwei hinten auf einer Stufe */
const PLATZ = [[-0.077, 1.016, 0.2], [0.077, 1.016, 0.2], [-0.077, 1.17, -0.15], [0.077, 1.17, -0.15]];
let RUFG = null; const ruf = () => { if (!RUFG) { const N = new Netz(); N.box(0, 0.075, 0, 0.052, 0.125, 0.052, "#3A2A08", { t: 1.25, tz: 1 }); N.box(0, 0.077, 0.004, 0.036, 0.108, 0.052, "#FFC83A", { t: 1.25, tz: 1 }); N.box(0, -0.018, 0, 0.05, 0.05, 0.052, "#3A2A08"); N.box(0, -0.018, 0.004, 0.034, 0.034, 0.052, "#FFC83A"); RUFG = N.geo("m"); } return RUFG; };

/* Wagen mit Waren und Preisschildern */
export function wagenBau(a, matK, matS) {
  const S = SORTEN[a], G = new THREE.Group(), N = wagenNetz({ leer: true, f: S.f }); N.box(0, 1.085, -0.15, 0.3, 0.16, 0.36, "#8C959C"); N.box(0, 1.0, 0.385, 0.31, 0.012, 0.05, "#7E868D"); const b = new THREE.Mesh(N.geo("m"), matK); b.frustumCulled = false; G.add(b);
  const W = S.w.map((q, k) => { const g = new THREE.Group(), P = PLATZ[k], st = a === 2 ? 2 : a === 0 ? 3 : 2; for (let i = 0; i < st; i++) { const m = new THREE.Mesh(ware(a, k), matK); m.frustumCulled = false; if (a === 2) m.position.set(0, i * 0.062, 0); else if (a === 0) m.position.set([-0.034, 0.034, 0][i], 0, [0.03, 0.03, -0.035][i]); else m.position.set(0, k === 3 ? i * 0.082 : 0, k === 3 ? 0 : 0.028 - i * 0.056); if (a !== 2) m.scale.setScalar(0.94); g.add(m); } g.position.set(P[0], P[1], P[2]); G.add(g); return g; });
  const c = document.createElement("canvas"), Z = 96; c.width = 512; c.height = Z * 4; const x = c.getContext("2d"); S.w.forEach((q, k) => { x.fillStyle = "#F7F5EF"; x.fillRect(0, k * Z, 512, Z); x.fillStyle = S.f; x.fillRect(0, k * Z, 14, Z); x.fillStyle = "#1A2230"; x.textBaseline = "middle"; let p = 50; const n = tl(q.n), n1 = n.charAt(0).toUpperCase() + n.slice(1); do { x.font = "800 " + p + "px system-ui,sans-serif"; p -= 2; } while (x.measureText(n1).width > 330 && p > 24); x.fillText(n1, 28, k * Z + Z / 2 + 2); x.textAlign = "right"; x.font = "700 46px system-ui,sans-serif"; x.fillText(K.euro(q.e), 498, k * Z + Z / 2 + 2); x.textAlign = "left"; });
  const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4; matS.map = T; matS.needsUpdate = true;
  S.w.forEach((q, k) => { const g = new THREE.PlaneGeometry(0.146, 0.0274), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setY(i, 1 - (k + (1 - u.getY(i))) / 4); const m = new THREE.Mesh(g, matS); m.frustumCulled = false; if (k < 2) { m.position.set(PLATZ[k][0], 1.0195, 0.381); m.rotation.x = -0.95; } else { m.position.set(PLATZ[k][0], 1.15, 0.034); m.rotation.x = -0.25; } G.add(m); });
  G.userData = { a: a, w: W, tex: T }; return G;
}

export class Handservice {
  constructor(I) {
    this.I = I; this.F = I.F; this.a = -1; this.hand = []; this.best = new Map(); this.akt = null; this.s = -1; this.wz = 0; this.T = null; this.zeit = 0; this.danke = null; this.mk = null; this.menuAn = false; this.zeig = -1; this.li = []; this.tmp = { v: V(), d: V(), e: V(), ray: new THREE.Ray(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), b: new THREE.Box3() };
    const r = this.F.root; this.eK = el("div", "ef-svk"); this.eH = el("div", "ef-svh"); this.eB = el("div", "ef-svb"); this.eM = el("div", "ef-svm"); this.eG = el("div", "ef-svda"); [this.eK, this.eH, this.eB, this.eM, this.eG].forEach((x) => { x.hidden = true; r.appendChild(x); });
    this.eM.addEventListener("click", (e) => { const b = e.target.closest("[data-sv]"); if (!b) return; const v = b.getAttribute("data-sv"); if (v === "zu") this.menu(false); else if (v === "weg") { this.weg(); this.menu(false); } else this.holen(+v); });
  }
  get an() { return this.a >= 0; }
  auftrag() { const k = this.F.karriere, m = k && k.auftrag; return m && m.art === "pax" && m.st === 2 ? m : null; }
  /* 0 nicht gebucht, 1 aus, 2 wartet, 3 läuft */
  stand() { const m = this.auftrag(); return m ? this.F.karriere.serviceStand(m) : 0; }
  gaeste() { const B = this.I.bild; return B.ord.slice(0, clamp(Math.round(this.F.d.pax || 0), 0, B.ord.length)); }
  offen(a) { const m = this.auftrag(); if (!m) return []; const s = saat(m), da = new Set(m.bsS || []); return this.gaeste().filter((i) => wunsch(s, i, a) && !da.has(i * 3 + a)); }

  // ---------- Wagen ----------
  /* Gang, in dem man steht, mit den Grenzen für den Wagen */
  gang() {
    const I = this.I, A = I.A; let T = null; const L = this.T2 || (this.T2 = I.team.concat(A.mitteReihe ? I.team.map((q) => ({ x: -q.x, z0: q.z0, z1: q.z1, P: [] })) : [])); L.forEach((q) => { if (!T || Math.abs(q.x - I.lp.x) < Math.abs(T.x - I.lp.x)) T = q; }); if (!T) return null; if (!T.hv) { const geht = (z) => { const h = wegHoehe(A, T.x, z, A.yF); return h != null && Math.abs(h - A.yF) < 0.02; }; let v = (T.z0 + T.z1) / 2, h = v; while (v < A.zs - 0.02 && geht(v + 0.05)) v += 0.05; while (h > A.zA && geht(h - 0.05)) h -= 0.05; T.hv = v; T.hh = h; } return T;
  }
  grenzen(s) { const T = this.T; return s < 0 ? [T.hh + 0.4, T.hv - VOR] : [T.hh + VOR, T.hv - 0.4]; }
  /* steht man an einem Ende? 1 = vorne, −1 = hinten, 0 = nein */
  ende() { const I = this.I, T = this.an ? this.T : this.gang(); if (!T || I.ort !== "lauf") return 0; if (this.an) { const g = this.grenzen(this.s); return this.wz > g[1] - 0.7 ? 1 : this.wz < g[0] + 0.7 ? -1 : 0; } if (Math.abs(I.lp.y - I.A.yF) > 0.05) return 0; const z = I.lp.z; return z > T.z0 - 0.35 ? 1 : z < T.z1 + 0.45 ? -1 : 0; }
  menu(an) {
    this.menuAn = an; this.eM.hidden = !an; if (!an) return; this.I.schloss(false); const st = this.stand(); this.eM.innerHTML = "<h4>" + t("svT") + "</h4><p>" + t(st === 3 ? "svTT" : "svFl0") + '</p><div class="ef-svl">' + SORTEN.map((S, a) => { const n = this.offen(a).length, p = S.w.map((q) => q.e); return '<button type="button" data-sv="' + a + '" aria-pressed="' + (a === this.a) + '" style="--sf:' + S.f + '"><kbd>' + (a + 1) + "</kbd><b>" + tl(S.n) + "</b><span>" + S.w.map((q) => esc(tl(q.n))).join(", ") + "</span><em>" + K.euro(Math.min(...p)) + " – " + K.euro(Math.max(...p)) + "</em><i>" + (n ? (n === 1 ? t("svNoch1") : fmt(t("svNoch"), { n: n })) : t("svAlle")) + "</i></button>"; }).join("") + '</div><div class="ef-inbtns">' + (this.an ? '<button type="button" data-sv="weg">' + t("svWeg") + "</button>" : "") + '<button type="button" data-sv="zu">' + t("svZu") + " <kbd>Esc</kbd></button></div>";
  }
  holen(a) {
    const I = this.I, T = this.an ? this.T : this.gang(), e = this.ende() || 1; if (!T || !this.auftrag()) { this.menu(false); return; } this.wagenWeg(); this.a = a; this.T = T; this.s = e > 0 ? -1 : 1; T.hand = true; T.an = false; T.z = T.z0; if (T.wg) T.wg.visible = false; T.P.forEach((p) => { p.x = p.hx; p.z = p.hz; p.ry = p.dir; p.sp = 0; });
    const B = I.bild, g = this.grenzen(this.s); this.matS = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); this.wg = wagenBau(a, B.K.m, this.matS); this.wg.rotation.y = this.s < 0 ? 0 : Math.PI; this.wg.position.y = I.A.yF; B.kab.add(this.wg); this.wz = this.s < 0 ? Math.min(g[1], I.lp.z - VOR) : Math.max(g[0], I.lp.z + VOR); I.lp.set(T.x, I.A.yF, this.wz - this.s * VOR); I.yaw = this.s < 0 ? 0 : Math.PI; I.pit = -0.12; this.best.clear(); this.akt = null; this.hand = []; this.haende(); this.zeit = 0; this.menu(false); this.klang([[520, 0], [390, 0.07]], 0.05, "triangle"); this.liT = 0; I.gehtS = 1;
  }
  wagenWeg() { if (this.wg) { this.wg.removeFromParent(); this.wg.traverse((o) => { if (o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); }); this.wg.userData.tex.dispose(); this.matS.dispose(); this.wg = null; } if (this.T) { this.T.hand = false; this.T = null; } }
  /* Wagen abstellen (auch beim Hinsetzen, Landen, Aussteigen) */
  weg() { this.menuAn = false; [this.eK, this.eH, this.eB, this.eM].forEach((x) => { x.hidden = true; }); if (!this.an) return; this.wagenWeg(); this.a = -1; this.hand = []; this.haende(); this.best.clear(); this.akt = null; this.li = []; if (this.mk) this.mk.visible = false; this.hS = null; this.bS = null; }
  /* bevor das Bild des Innenraums neu gebaut wird */
  raeumen() { this.weg(); this.T2 = null; if (this.mk) { this.mk.removeFromParent(); this.mk.material.dispose(); this.mk.dispose(); this.mk = null; } }
  dispose() { this.raeumen(); [this.eK, this.eH, this.eB, this.eM, this.eG].forEach((x) => x.remove()); }
  /* nach dem Gehen: Wagen vor sich herschieben bzw. hinter sich herziehen, im Gang bleiben */
  halten() { const I = this.I, T = this.T, g = this.grenzen(this.s), p = I.lp; p.x = T.x; p.y = I.A.yF; this.wz = clamp(p.z + this.s * VOR, g[0], Math.max(g[0], g[1])); p.z = this.wz - this.s * VOR; }

  // ---------- Gäste ----------
  kopf(i, o) { const A = this.I.A, s = A.sitze[i]; return o.set(s.x - Math.sin(s.ry) * 0.05, s.y + (A.art === "truppe" ? 1.24 : 1.27), s.z - Math.cos(s.ry) * 0.05); }
  /* der Gast, den man ansieht und erreicht */
  gast() {
    const I = this.I, p = I.lp, T = this.tmp, d = T.d.set(-Math.sin(I.yaw) * Math.cos(I.pit), Math.sin(I.pit), -Math.cos(I.yaw) * Math.cos(I.pit)), e = T.e.set(p.x, p.y + EYE, p.z); let b = -1, bw = 0.8; for (const i of this.li) { const s = I.A.sitze[i]; if (Math.abs(s.z - p.z) > REICH || Math.abs(s.x - p.x) > 1.95) continue; const v = this.kopf(i, T.v).sub(e); v.y -= 0.08; const w = v.dot(d) / v.length() - v.length() * 0.03; if (w > bw) { bw = w; b = i; } } return b;
  }
  /* Aktion für die Taste E, oder null */
  suche() {
    if (this.menuAn) return { t: "sv", txt: "", f: () => this.menu(false) }; if (this.an) { if (this.stand() === 3 && this.zeig < 0) { const i = this.gast(); if (i >= 0) { this.akt = this.best.has(i) ? i : this.akt; return { t: "sv", i: i, txt: t(this.best.has(i) ? "svGib" : "svFrag"), f: () => this.reden(i) }; } } if (this.ende()) return { t: "sv", txt: t("svWe"), f: () => this.menu(true) }; return { t: "sv", txt: "", f: () => {} }; }
    const m = this.auftrag(); if (!m || !this.ende()) return null; return m.bs ? { t: "sv", txt: t("svHol"), f: () => this.menu(true) } : { t: "sv", txt: t("svHolN"), f: () => this.F.toast(t("bsNein")) };
  }
  reden(i) {
    const m = this.auftrag(); if (!m) return; const b = this.best.get(i); if (!b) { const L = bestellung(saat(m), i, this.a); this.best.set(i, { L: L, s: "svS" + Math.floor(hash2(i, this.a, 17) * 4.999) }); this.akt = i; this.bS = null; this.klang([[660, 0], [880, 0.08]], 0.035, "sine"); return; }
    const h = this.hand.slice(), fehlt = b.L.some((k) => { const j = h.indexOf(k); if (j < 0) return true; h.splice(j, 1); return false; }); this.akt = i; if (fehlt) { this.fehl = 1.6; this.bS = null; this.klang([[230, 0], [190, 0.09]], 0.05, "triangle"); return; }
    this.hand = h; this.haende(); const e = preis(this.a, b.L), T = K.handBonus(m, this.zeit, b.L.length), g = e + T.b; this.zeit = 0; this.best.delete(i); this.akt = null; this.danke = { i: i, t: 2.4, x: t(T.f > 1.3 ? "svDank2" : "svDank" + (i % 2)), e: e, b: T.b, f: T.f }; this.dS = null; this.F.karriere.handVerkauf({ i: i, a: this.a, e: g }); this.liT = 0; this.tempo = T.f; this.klang([[988, 0], [1319, 0.07], [1976, 0.15]], 0.05, "sine");
  }

  // ---------- Waren nehmen ----------
  /* Strahl aus der Bildmitte (Maus gefangen) oder vom Mauszeiger */
  strahl(e) { const cv = this.F.eng.renderer.domElement, c = this.I.bild.cam, R = this.rc || (this.rc = new THREE.Raycaster()), m = this.m2 || (this.m2 = new THREE.Vector2()); if (e && document.pointerLockElement !== cv) { const b = cv.getBoundingClientRect(); m.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); } else m.set(0, 0); c.updateMatrixWorld(); R.setFromCamera(m, c); return R.ray; }
  /* welche Ware liegt unter dem Fadenkreuz? −1 = keine */
  ziel(ray) { if (!this.wg) return -1; const T = this.tmp, r = T.ray.copy(ray); this.wg.updateMatrixWorld(true); r.applyMatrix4(T.m.copy(this.wg.matrixWorld).invert()); let b = -1, bd = 2.2; PLATZ.forEach((P, k) => { const B = T.b; B.min.set(P[0] - 0.077, P[1] - 0.04, P[2] - (k < 2 ? 0.14 : 0.18)); B.max.set(P[0] + 0.077, P[1] + 0.21, P[2] + (k < 2 ? 0.21 : 0.19)); const h = r.intersectBox(B, T.v); if (h) { const d = h.distanceTo(r.origin); if (d < bd) { bd = d; b = k; } } }); return b; }
  /* Mausklick: Ware nehmen oder Gast bedienen. true = erledigt */
  klick(e) { if (!this.an || this.menuAn) return false; const k = this.ziel(this.strahl(e)); if (k >= 0) { this.nehmen(k); return true; } const a = this.I.akt; if (a && a.t === "sv" && a.i != null && document.pointerLockElement === this.F.eng.renderer.domElement) { a.f(); return true; } return false; }
  nehmen(k) { if (this.hand.length >= HALT) { this.F.toast(fmt(t("svVoll"), { n: HALT }), 2500); return; } this.fehl = 0; this.hand.push(k); this.haende(); this.bS = this.hS = null; this.klang([[430 + k * 60, 0]], 0.05, "triangle"); }
  zurueck() { if (!this.hand.length) return; this.hand = []; this.haende(); this.bS = this.hS = null; this.klang([[330, 0]], 0.05, "triangle"); }
  /* Hände mit den Waren: eine Ware in der rechten Hand, mehrere auf einem Tablett */
  haende() {
    const B = this.I.bild; if (this.hg) { this.hg.removeFromParent(); this.hg.children.forEach((m) => { if (m.userData.neu) m.geometry.dispose(); }); this.hg = null; } const n = this.hand.length; if (!n || !B) return; const L = (this.F.fuss && this.F.fuss.look) || {}, ae = L.top || "#22344F", H = "#E3B38E", G = this.hg = new THREE.Group(), N = new Netz(), w = this.a === 2 ? 0.15 : 0.1, tb = n > 1 ? Math.max(0.26, n * w + 0.05) : 0;
    const arm = (s, hx, hy, hz) => { const a = V().set(s * 0.33, -0.5, -0.16), b = V().set(hx, hy, hz), m = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V().set(0, 0, -1), d.normalize()), M = new THREE.Matrix4().compose(m, q, V().set(1, 1, 1)); N.mit(M, () => { N.box(0, 0, 0.05, 0.085, 0.085, l * 0.72, ae); N.box(0, 0, -l * 0.42, 0.062, 0.058, l * 0.22, H); }); N.box(hx, hy + 0.005, hz - 0.035, 0.075, 0.045, 0.09, H); };
    if (n > 1) { arm(1, tb / 2 - 0.03, -0.339, -0.44); arm(-1, -tb / 2 + 0.03, -0.339, -0.44); N.box(0, -0.31, -0.5, tb, 0.012, this.a === 2 ? 0.23 : 0.17, "#4A535C"); N.box(0, -0.302, -0.5, tb - 0.02, 0.006, this.a === 2 ? 0.21 : 0.15, "#6B757E"); } else arm(1, 0.18, -0.285, -0.46);
    const m = new THREE.Mesh(N.geo("m"), B.K.m); m.userData.neu = true; G.add(m); this.hand.forEach((k, i) => { const q = new THREE.Mesh(ware(this.a, k), B.K.m); q.position.set(n > 1 ? (i - (n - 1) / 2) * w : 0.18, n > 1 ? -0.298 : -0.262, n > 1 ? -0.5 : -0.49); q.rotation.y = n > 1 ? 0 : -0.25; G.add(q); }); G.children.forEach((x) => { x.frustumCulled = false; }); B.scene.add(G);
  }
  klang(L, g, form) { const c = this.F.sndAn ? audioCtx() : null; if (!c) return; L.forEach((q) => { const o = c.createOscillator(), a = c.createGain(), T = c.currentTime + q[1]; o.type = form; o.frequency.value = q[0]; a.gain.setValueAtTime(0.0001, T); a.gain.exponentialRampToValueAtTime(g, T + 0.008); a.gain.exponentialRampToValueAtTime(0.0002, T + 0.22); o.connect(a); a.connect(masterOut(c)); o.start(T); o.stop(T + 0.25); }); }

  // ---------- Tasten ----------
  /* true = verbraucht */
  key(c, neu) { if (this.menuAn) { const n = /^(?:Digit|Numpad)([123])$/.exec(c); if (n) { if (neu) this.holen(+n[1] - 1); return true; } if (c === "Escape" || c === "KeyE") { if (neu) this.menu(false); return true; } return false; } if (this.an && c === "KeyQ") { if (neu) this.zurueck(); return true; } return false; }

  // ---------- jedes Bild ----------
  update(dt) {
    const I = this.I; if (this.danke && (this.danke.t -= dt) <= 0) this.danke = null; if (this.fehl > 0 && (this.fehl -= dt) <= 0) this.bS = null; if (this.menuAn && (I.ort !== "lauf" || !this.ende() || this.F.menuAuf)) this.menu(false); if (!this.an) return;
    if (I.ort !== "lauf" || !this.auftrag()) { this.weg(); return; } const st = this.stand(); if (st === 3) this.zeit += dt; if ((this.liT = (this.liT || 0) - dt) <= 0) { this.liT = 0.4; this.li = st === 3 ? this.offen(this.a) : []; if (st === 3 && !this.li.length && this.fe !== this.a) { this.fe = this.a; this.F.toast(t("svFertig"), 6000); } for (const i of this.best.keys()) if (!this.li.includes(i) && st === 3) { this.best.delete(i); if (this.akt === i) this.akt = null; } }   /* der Mitspieler war schneller */
    this.wg.position.set(this.T.x, I.A.yF, this.wz); const m = this.auftrag(), q = '<i style="background:' + SORTEN[this.a].f + '"></i><b>' + tl(SORTEN[this.a].n) + "</b><span>" + (st !== 3 ? t("svPause") : this.li.length ? (this.li.length === 1 ? t("svNoch1") : fmt(t("svNoch"), { n: this.li.length })) : t("svAlle")) + "</span><em>+" + K.euro(m.bsH || 0) + "</em>" + (this.tempo ? "<span>" + fmt(t("svTempo"), { p: Math.round(this.tempo * 100) }) + "</span>" : "") + (this.hand.length ? "<span><kbd>Q</kbd> " + t("svQ") + "</span>" : ""); if (q !== this.hS) { this.hS = q; this.eH.innerHTML = q; }
  }
  /* aus innenraum.js, vor dem Zeichnen: Marken, Hände, Sprechblase. B.cam steht schon richtig */
  zeichnen(dt) {
    if (!this.an && !this.danke) { this.eG.hidden = true; return; } const I = this.I, F = this.F, B = I.bild, c = B.cam, sicht = I.steht && F.camMode === 1 && !F.rp && !F.menuAuf, an = this.an && sicht; c.updateMatrixWorld(); this.eH.hidden = !an; this.eK.hidden = !an || this.menuAn; if (this.hg) { this.hg.visible = an; this.hg.position.copy(c.position); this.hg.quaternion.copy(c.quaternion); const s = Math.sin(I.phase || 0) * 0.006 * Math.min(1, I.geht || 0); this.hg.translateY(s); }
    if (this.wg) { const L = B.stand, h = L.kab === 1 ? 0.92 : L.kab === 2 ? 0.35 : 0.1 + 0.6 * L.tag; this.matS.color.setRGB(h, L.kab === 2 ? 0.08 : h, L.kab === 2 ? 0.06 : h); const k = an && !this.menuAn ? this.ziel(this.strahl(null)) : -1; if (document.pointerLockElement === F.eng.renderer.domElement || k >= 0) this.zeig = k; else this.zeig = -1; this.wg.userData.w.forEach((g, i) => { const z = lerp(g.scale.x, i === this.zeig ? 1.16 : 1, 1 - Math.exp(-dt * 16)); g.scale.setScalar(z); }); this.eK.classList.toggle("ef-svz", this.zeig >= 0 || !!(I.akt && I.akt.i != null)); }
    /* Ausrufezeichen */
    const n = this.an ? this.li.length : 0; if (n && !this.mk) { this.mk = new THREE.InstancedMesh(ruf(), new THREE.MeshBasicMaterial({ vertexColors: true }), Math.max(1, I.A.sitze.length)); this.mk.frustumCulled = false; this.mk.userData.soE = true; B.scene.add(this.mk); }
    if (this.mk) { let j = 0; const T = this.tmp, e = T.eu || (T.eu = new THREE.Euler()), t0 = performance.now() / 1000, A = I.A, zi = I.akt && I.akt.t === "sv" ? I.akt.i : -1; if (n) for (const i of this.li) { if (this.best.has(i)) continue; const v = this.kopf(i, T.v), k = clamp(0.28 + 0.15 * c.position.distanceTo(v), 0.42, 1.15) * (i === zi ? 1.3 : 1); v.y += 0.075 + 0.05 * k + Math.sin(t0 * 3 + i) * 0.012; if (A.art === "pax" && Math.abs(v.x - this.T.x) > 0.8) v.x += Math.sign(this.T.x - v.x) * 0.06; T.q.setFromEuler(e.set(0, Math.atan2(c.position.x - v.x, c.position.z - v.z), 0)); this.mk.setMatrixAt(j++, T.m.compose(v, T.q, T.e.setScalar(k))); } this.mk.count = j; this.mk.visible = j > 0; this.mk.instanceMatrix.needsUpdate = true; }
    /* Sprechblase */
    const b = an && this.akt != null ? this.best.get(this.akt) : null; if (!b || this.menuAn) this.eB.hidden = true; else { if (!this.bS) { this.bS = 1; const a = zaehl(b.L), h = zaehl(this.hand), W = SORTEN[this.a].w, wort = [0, 1, 2, 3].filter((k) => a[k]).map((k) => a[k] + "× " + tl(W[k].n)).join(t("svUnd")); this.eB.innerHTML = "<p>" + (this.fehl > 0 ? t("svFehlt") : esc(fmt(t(b.s), { x: wort }))) + "</p><div>" + [0, 1, 2, 3].filter((k) => a[k]).map((k) => '<span class="' + (h[k] >= a[k] ? "ef-ja1" : "") + '">' + (h[k] >= a[k] ? "✓ " : "") + esc(tl(W[k].n)) + " <b>" + Math.min(h[k], a[k]) + "/" + a[k] + "</b></span>").join("") + "<em>" + K.euro(preis(this.a, b.L)) + "</em></div>"; this.eB.classList.toggle("ef-svno", this.fehl > 0); } this.eB.hidden = false; this.anKopf(this.eB, this.akt, true); }
    const D = this.danke; if (!D || !sicht) this.eG.hidden = true; else { if (!this.dS) { this.dS = 1; this.eG.innerHTML = "<p>" + D.x + "</p><b>+" + K.euro(D.e) + "</b><span>" + t("svBon") + " +" + K.euro(D.b) + " · " + fmt(t("svTempo"), { p: Math.round(D.f * 100) }) + "</span>"; } this.eG.hidden = false; this.anKopf(this.eG, D.i, false); this.eG.style.opacity = clamp(D.t / 0.5, 0, 1); }
  }
  /* Element über den Kopf eines Gasts setzen; ist er nicht im Bild, unten in die Mitte (fest) */
  anKopf(E, i, fest) { const F = this.F, bw = F.eng.vw || innerWidth, bh = F.eng.vh || innerHeight, v = this.kopf(i, this.tmp.v); v.y += 0.12; v.project(this.I.bild.cam); const da = v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 1.15, br = E.offsetWidth / 2 + 10, ho = E.offsetHeight + 14; E.classList.toggle("ef-svu", !da); const x = da ? clamp((v.x * 0.5 + 0.5) * bw, br, bw - br) : bw / 2, y = da ? clamp((0.5 - v.y * 0.5) * bh, ho, bh - 90) : fest ? bh - 14 : bh * 0.4; E.style.left = Math.round(x) + "px"; E.style.top = Math.round(y) + "px"; }
}

export const SV_CSS = `
.ef-svk{position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 0 1.5px rgba(10,14,20,.55);pointer-events:none!important;z-index:5;transition:scale .12s}.ef-svk.ef-svz{scale:1.7;background:#FFC83A}
.ef-svk[hidden],.ef-svh[hidden],.ef-svb[hidden],.ef-svm[hidden],.ef-svda[hidden]{display:none!important}
.ef-svh{position:absolute;left:50%;top:14px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:9px 16px;border-radius:12px;background:rgba(14,20,30,.88);border:1px solid rgba(166,180,198,.2);color:#C3CEDB;font-size:13.5px;white-space:nowrap;pointer-events:none!important;z-index:5}.ef-svh i{width:11px;height:11px;border-radius:3px}.ef-svh b{color:#fff;font-size:14.5px}.ef-svh em{font-style:normal;font-weight:800;color:#8FD9A0;font-variant-numeric:tabular-nums}.ef-svh kbd,.ef-svm kbd{padding:1px 6px;border-radius:5px;background:rgba(255,255,255,.16);color:#fff;font:700 11px system-ui,sans-serif}
.ef-svb{position:absolute;transform:translate(-50%,-100%);margin-top:-12px;max-width:min(330px,calc(100vw - 24px));padding:11px 15px 12px;border-radius:16px;background:#FBF9F4;color:#1A2230;box-shadow:0 8px 24px rgba(6,10,18,.4);pointer-events:none!important;z-index:6}.ef-svb:after{content:"";position:absolute;left:50%;bottom:-9px;margin-left:-9px;border:9px solid transparent;border-top-color:#FBF9F4;border-bottom:0}.ef-svb.ef-svu:after{display:none}
.ef-svb p{margin:0 0 9px;font-size:15.5px;font-weight:650;line-height:1.35;color:#1A2230}.ef-svb div{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.ef-svb span{padding:3px 9px;border-radius:7px;background:#E6E3DB;font-size:13px;white-space:nowrap}.ef-svb .ef-ja1{background:#CFEBD3;color:#17502A}.ef-svb em{margin-left:auto;font-style:normal;font-weight:800;font-size:14px;padding-left:8px}.ef-svb.ef-svno{animation:efsvno .32s}
@keyframes efsvno{0%,100%{translate:0}25%{translate:-7px}75%{translate:7px}}
.ef-svda{position:absolute;transform:translate(-50%,-100%);padding:9px 15px 10px;border-radius:16px;background:#FBF9F4;color:#1A2230;text-align:center;box-shadow:0 8px 24px rgba(6,10,18,.4);pointer-events:none!important;z-index:6;white-space:nowrap}.ef-svda p{margin:0;font-size:14.5px;font-weight:650;color:#1A2230}.ef-svda b{display:block;font-size:20px;color:#1E7A3C;line-height:1.25}.ef-svda span{font-size:12.5px;color:#4A5565}
.ef-svm{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(660px,calc(100vw - 24px));box-sizing:border-box;padding:18px 20px 20px;border-radius:18px;background:rgba(22,30,43,.95);border:1px solid rgba(166,180,198,.2);box-shadow:0 16px 44px rgba(6,10,18,.5);color:#C3CEDB;font-size:13.5px;z-index:10}.ef-svm h4{margin:0 0 3px;color:#fff;font-size:18px}.ef-svm p{margin:0 0 14px}
.ef-svl{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.ef-root .ef-svl button{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:5px;padding:14px 14px 13px!important;text-align:left;border-radius:13px;border:1px solid rgba(166,180,198,.2)!important;background:rgba(255,255,255,.05)!important;color:#C3CEDB!important;cursor:pointer;font-size:13px!important;white-space:normal;min-height:0}.ef-root .ef-svl button:before{content:"";width:34px;height:6px;border-radius:3px;background:var(--sf)}.ef-root .ef-svl button:hover,.ef-root .ef-svl button:focus-visible{background:rgba(255,255,255,.11)!important;border-color:var(--sf)!important}.ef-root .ef-svl button[aria-pressed=true]{border-color:#F2B391!important}
.ef-svl kbd{position:absolute;right:11px;top:11px}.ef-svl b{color:#fff;font-size:16px}.ef-svl span{line-height:1.35}.ef-svl em{font-style:normal;font-weight:700;color:#DCE5EE}.ef-svl i{font-style:normal;color:#FFC83A;font-weight:700}@media (max-width:560px){.ef-svl{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.ef-svb.ef-svno{animation:none}}
`;
