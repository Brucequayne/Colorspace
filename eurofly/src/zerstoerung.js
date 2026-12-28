// ===== zerstoerung.js · Schadensmodell: Bauteile, Bruch, Trümmer, Dellen, Feuer, Opfer (seit Euro Flight Simulator v0.35) =====
// Das Flugzeug besteht aus Bauteilen, die einzeln brechen können. Die Netze aus dem Flugzeug-Ersteller werden dafür an Bruchstellen zerlegt
// (geoschnitt.js); liegt ein Loop Cut nahe an einer Bruchstelle, reißt das Netz genau dort:
//  · Rumpf: Bug | Mitte | Heck. Bruchstellen vor der Flügel-Vorderkante und hinter der Hinterkante (im Flugzeug-Ersteller verschiebbar).
//  · Flügel: je Seite bis zu 4 Stücke (innen → Spitze), an den Loop Cuts des Flügels. Klappen, Querruder und Triebwerke gehören zum Stück, an dem sie sitzen.
//  · Höhenleitwerk (links/rechts), Seitenleitwerk, jedes Triebwerk (Pylon), jedes Fahrwerksbein.
// Kontakt: Kontaktpunkte an jedem Bauteil (Unterseite, Oberseite, Seiten, Kanten). Boden, Häuser, Objekte, Baumstämme und Felsen drücken mit
// einer Feder zurück. Jedes Bauteil trägt nur bis zu seiner Grenzlast (in Vielfachen des Gewichts); darüber gibt die Struktur nach: der Punkt wird
// eingedrückt (Delle im Netz) und das Bauteil verliert Festigkeit (hp). Bei hp 0 oder wenn das Biegemoment am Anschluss zu groß wird (Kräfte und
// Trägheit des Bauteils samt allem, was daran hängt), reißt es ab und wird ein Trümmerteil mit eigener Physik.
// Fahrwerk: bricht ab 6 m/s Aufsetz-Sinkrate am Bein (etwas gnädiger als echt), bei starkem Seitenschub oder zu hoher Last.
// Folgen: Masse, Schwerpunkt (Drehmoment), Auftrieb (asymmetrisch), Ruderwirkung, Triebwerke, Kerosin (läuft aus, kann sich entzünden).
// Opfer: Insassen sitzen in den Rumpfstücken. Verletzungen aus Belastung (g), Aufprall-Tempo, eingedrücktem Rumpf, Abriss und Explosion; danach
// Evakuierung (90 s) – wer bei Feuer im Rumpf noch drin ist, ist in Gefahr.
import { inHangar } from "ef/hangar.js";   /* v0.47 */
import * as THREE from "three";
import { t, addTexts, L2, tl, clamp, PR, store, KEYS, fmt } from "ef/core.js";
import { zerlegen, einrasten } from "ef/geoschnitt.js";
import { KEROSIN } from "ef/flugzeug.js";
import { CrashFx } from "ef/crashfx.js";
import { bodyBox } from "ef/carmesh.js";
import { engEltern } from "ef/klappen.js";   /* Hecktriebwerke hängen am Rumpf, nicht am Flügel (v0.55) */
import { alleTriebwerke } from "ef/planemesh.js";
import { WasserPhysik } from "ef/wasserphysik.js";   /* Notwasserung (v0.39.9) */
import { SoftBody, SBW } from "ef/softbody.js";   /* verformbarer Körper beim Aufprall (v0.37) */

/* Bruchstellen aus dem Modell (auch für die Vorschau im Flugzeug-Ersteller): Rumpf [hinten, vorne] (z), Flügel: Reißstellen je Seite (|x|, innen → außen).
   Ohne eigene Einstellung (m.brk) rasten die Rumpf-Stellen an Loop Cuts ein; der Flügel reißt immer an Loop Cuts nahe 38 %, 66 % und 86 % der Spannweite. */
export function bruchStellen(md) {
  const bb = bodyBox(md.body), wb = bodyBox(md.wing), L = Math.max(1, bb.z1 - bb.z0), brk = md.brk || {}, auto = brk.v == null && brk.h == null;
  let zF = brk.v != null ? +brk.v : wb.z1 + 0.6, zR = brk.h != null ? +brk.h : wb.z0 - 0.15 * (wb.z0 - bb.z0);
  zF = clamp(zF, bb.z0 + 0.3 * L, bb.z1 - 0.1 * L); zR = clamp(zR, bb.z0 + 0.1 * L, zF - 0.15 * L);
  if (auto) { const zs = Array.from(new Set(md.body.p.map((q) => q[2]))); [zR, zF] = einrasten([zR, zF], zs, 0.05 * L); }
  let r0 = 0.3, b2 = 1; md.body.p.forEach((q) => { if (q[2] > wb.z0 && q[2] < wb.z1) r0 = Math.max(r0, Math.abs(q[0])); }); md.wing.p.forEach((q) => { b2 = Math.max(b2, Math.abs(q[0])); });
  r0 = Math.min(r0, b2 * 0.45); const sp = b2 - r0, xs = Array.from(new Set(md.wing.p.map((q) => Math.abs(q[0])))).filter((x) => x > 0);
  const cs = sp > 3 ? einrasten([0.38, 0.66, 0.86].map((f) => r0 + sp * f), xs, sp * 0.08) : [], st = [r0];
  cs.forEach((c) => { if (c > st[st.length - 1] + Math.max(0.4, sp * 0.1) && c < b2 - Math.max(0.3, sp * 0.06)) st.push(c); });
  return { z: [zR, zF], st: st, r0: r0, b2: b2, auto: auto, lim: { v: [bb.z0 + 0.3 * L, bb.z1 - 0.1 * L], h: [bb.z0 + 0.1 * L, bb.z1 - 0.25 * L] } };
}

addTexts({
  scBtn: L2("💥 Schaden", "💥 Damage"), scTitle: L2("Schaden", "Damage"), scModel: L2("Schadensmodell", "Damage model"), scOn: L2("An", "On"), scOff: L2("Aus (nichts bricht)", "Off (nothing breaks)"),
  scJam: L2("Fahrwerk-Störung", "Landing gear failure"), scJam0: L2("Keine", "None"), scJam1: L2("Ein Hauptfahrwerk klemmt", "One main gear jams"), scJam2: L2("Ganzes Fahrwerk klemmt", "Whole gear jams"), scJam3: L2("Zufall (10 % je Ausfahren)", "Random (10 % per extension)"),
  scJamHint: L2("Gilt beim nächsten Ausfahren in der Luft (G).", "Applies the next time you lower the gear in the air (G)."), scPax: L2("Insassen", "Occupants"),
  scOk: L2("intakt", "intact"), scGone: L2("abgerissen", "torn off"), scStruct: L2("Struktur", "Structure"),
  scDead: L2("Tote", "Fatalities"), scSevere: L2("Schwer verletzt", "Seriously injured"), scLight: L2("Leicht verletzt", "Slightly injured"), scUnhurt: L2("Unverletzt", "Unhurt"), scOut: L2("Evakuiert", "Evacuated"),
  scEvac: L2("Evakuierung läuft …", "Evacuation in progress …"), scEvacDone: L2("Evakuierung abgeschlossen", "Evacuation complete"),
  scRep0: L2("Katastrophe", "Catastrophe"), scRep1: L2("Schwerer Unfall", "Serious accident"), scRep2: L2("Notlandung geglückt", "Emergency landing survived"), scRep3: L2("Unfall ohne Opfer", "Accident without fatalities"),
  scRepSub2: L2("Alle Insassen haben überlebt.", "All occupants survived."), scMaxG: L2("Höchste Belastung", "Peak load"), scImpact: L2("Aufprall", "Impact"), scHull: L2("Rumpf", "Fuselage"),
  scHull0: L2("intakt", "intact"), scHull1: L2("beschädigt", "damaged"), scHull2: L2("gebrochen ({n} Teile)", "broken ({n} pieces)"), scHull3: L2("zerstört", "destroyed"),
  scFire: L2("Feuer", "Fire"), scFireNo: L2("nein", "no"), scFireYes: L2("ja", "yes"), scFireCab: L2("ja, im Rumpf", "yes, in the cabin"), scLost: L2("Verlorene Teile", "Parts lost"), scNone: L2("keine", "none"),
  scAnders: L2("Anderer Flughafen", "Other airport"),
  scKeys: L2("R = neu starten · N = anderer Flughafen · Esc = Menü", "R = restart · N = other airport · Esc = menu"),
  scBroke: L2("{n} abgerissen", "{n} torn off"), scGearBroke: L2("{n} gebrochen", "{n} collapsed"), scFireMsg: L2("FEUER: {n}", "FIRE: {n}"), scBoom: L2("Explosion!", "Explosion!"), scJamMsg: L2("Fahrwerk klemmt: {n}", "Gear jammed: {n}"),
  scWJam: L2("FAHRWERK KLEMMT", "GEAR JAMMED"), scWFire: L2("FEUER", "FIRE"), scWStruct: L2("STRUKTURSCHADEN", "STRUCTURAL DAMAGE"), scHullGone: L2("Rumpf zerstört", "Fuselage destroyed"),
  tRv: L2("Bug", "Front fuselage"), tRm: L2("Rumpf Mitte", "Centre fuselage"), tRh: L2("Heck", "Rear fuselage"), tW: L2("Flügel {s} {k}", "{s} wing {k}"), tWl: L2("links", "left"), tWr: L2("rechts", "right"),
  tHl: L2("Höhenleitwerk {s}", "{s} stabiliser"), tSl: L2("Seitenleitwerk", "Fin"), tTw: L2("Triebwerk {n}", "Engine {n}"), tBn: L2("Bugfahrwerk", "Nose gear"), tBm: L2("Hauptfahrwerk {s}", "{s} main gear"), tMid: L2("Mitte", "centre")
});
const WK = { de: [["innen", "Mitte", "außen", "Spitze"], ["innen", "außen", "Spitze"], ["innen", "Spitze"], [""]], en: [["inner", "middle", "outer", "tip"], ["inner", "outer", "tip"], ["inner", "tip"], [""]] };

const G = 9.81, KC = 40, CC = 4, KD = 260, CD = 12;   /* Kontakt-Feder je Punkt (× Masse): Flugzeug / Trümmer */
export const SINK_BRUCH = 6;   /* m/s: Sinkrate am Bein, bei der ein Fahrwerk bricht (Noahs Wunsch: etwas gnädiger als echt) */
/* je Bauteilart: cap = Grenzlast der Kontakte (× Gewicht des ganzen Flugzeugs), dmax = Eindrücktiefe bis hp 0 (m), g = Biegefestigkeit am Anschluss (Lastvielfaches), r = Dellen-Radius (m) */
/* je Bauteilart: n = Bruchlast am Anschluss (Lastvielfaches der tragenden Masse), luft = Anteil am Gewicht, den das Teil im Flug trägt (Flügel: nach Fläche),
   dmax = Eindrücktiefe bis hp 0 (m), r = Dellen-Radius (m), bw = Breite der Bodenspur (m). Die Grenzlast der Kontakte (Zerknautschen) ist halb so groß
   wie die Last, die den Anschluss bricht: ein Teil wird erst eingedrückt und schleift, bevor es abreißt – außer bei harten Schlägen und großer Trägheit. */
const ART = {
  rumpf: { n: 12, dmax: 1.5, r: 1.7, bw: 1.9 },
  fluegel: { n: 3.75, dmax: 0.55, r: 0.9, bw: 0.7 },
  hlw: { n: 4, luft: 0.045, dmax: 0.35, r: 0.6, bw: 0.4 },
  slw: { n: 4, luft: 0.035, dmax: 0.35, r: 0.6, bw: 0.4 },
  tw: { n: 9, dmax: 0.65, r: 0.8, bw: 1.2 },
  bein: { n: 99, dmax: 1, r: 0.3, bw: 0.4 },
  klappe: { n: 9, dmax: 0.2, r: 0.4, bw: 0.3 }   /* v0.39.4: abgebrochene Klappe oder Luftbremse (nur als Trümmerteil, ueberlast.js) */
};
const v3 = () => new THREE.Vector3();
const sst = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const zf = (v) => Math.round(v).toLocaleString(PR.lang === "en" ? "en" : "de");

export class Zerstoerung {
  constructor(F) {
    if (F.world.veg) F.world.veg.onCell = (c) => this.neueKachel(c);
    this.F = F; this.fx = new CrashFx(F.eng); this.tmp = {}; this.hind = []; this.truemmer = []; this.faelle = []; this.gras = []; this.grasQ = [];
    const S = F.app.settings.efSchaden || {}; this.set = { an: S.an !== false, klemm: S.klemm || "aus" };
    this.aufbauen(); this.wp = new WasserPhysik(this); this.sb = new SoftBody(this); this.sbw = SBW; this.fx.sb = this.sb;
    /* Shader mit den Feuer-Lichtern vorab übersetzen: macht flight.js, sobald der Flug fertig aufgebaut ist */
  }
  // ================= Aufbau =================
  aufbauen() {
    const F = this.F, P = F.P, M = F.M, cg = M.cg, d = F.d, md = d.mdl, grp = P.group, N = P.netz, T0 = [];
    const C = (x, y, z) => new THREE.Vector3(x - cg[0], y - cg[1], z - cg[2]);
    this.teile = T0; this.punkte = []; this.beinTeil = [];
    grp.traverse((o) => { if (o.isMesh && o.material) [].concat(o.material).forEach((m) => { if (m.side !== THREE.DoubleSide && !m.transparent) { m.side = THREE.DoubleSide; m.needsUpdate = true; } }); });   /* aufgerissene Stellen: Innenseite sichtbar */
    const neu = (o) => { const T = Object.assign({ kids: [], pts: [], geos: [], mass: 0, pay: 0, fuel: 0, area: 0, hp: 1, weg: false, over: 0, heat: 0, gPeak: 0, vnMax: 0, fc: v3(), mc: v3(), achse: new THREE.Vector3(1, 0, 0), cgB: v3(), ail: 0, elev: 0 }, o); T.A = ART[T.art]; T.tr = new THREE.Group(); grp.add(T.tr); if (T.parent) T.parent.kids.push(T); T.i = T0.length; T0.push(T); return T; };
    const mesh = (src, geo, T) => { const m = new THREE.Mesh(geo, src.material); m.position.copy(src.position); m.castShadow = true; m.receiveShadow = true; if (src.customDepthMaterial) m.customDepthMaterial = src.customDepthMaterial; T.tr.add(m); T.geos.push({ g: geo, o: Float32Array.from(geo.attributes.position.array), n: Float32Array.from(geo.attributes.normal.array) }); return m; };
    const posOf = (geo) => geo ? geo.attributes.position.array : new Float32Array(0);
    // ---- Rumpf ----
    const b = M.body, w = M.wing, L = b.z1 - b.z0, ym = (b.y0 + b.y1) / 2, bg = N.body.geometry, brk = md.brk || {};
    const BS = bruchStellen(md), [zR, zF] = BS.z; this.bruchZ = BS.z; void brk; void L;
    const bp = zerlegen(bg, 2, [zR, zF]); grp.remove(N.body);
    const mitte = neu({ id: "rm", art: "rumpf", name: "tRm", z0: zR, z1: zF, joint: C(0, ym, (zR + zF) / 2), achse: new THREE.Vector3(0, 0, 1) });
    const heck = neu({ id: "rh", art: "rumpf", name: "tRh", parent: mitte, z0: b.z0, z1: zR, joint: C(0, ym, zR), achse: new THREE.Vector3(0, 0, 1) });
    const bug = neu({ id: "rv", art: "rumpf", name: "tRv", parent: mitte, z0: zF, z1: b.z1, joint: C(0, ym, zF), achse: new THREE.Vector3(0, 0, 1) });
    this.root = mitte; this.rumpf = [bug, mitte, heck];
    [heck, mitte, bug].forEach((T, k) => { if (bp[k]) mesh(N.body, bp[k], T); });
    // ---- Flügel ----
    const wg = N.wing.geometry, r0 = BS.r0, b2 = BS.b2, st = BS.st;
    const ns = st.length, wcuts = st.map((x) => -x).reverse().concat(st), wp = zerlegen(wg, 0, wcuts); grp.remove(N.wing);
    this.wst = st; this.b2 = b2; this.r0 = r0;
    if (wp[ns]) mesh(N.wing, wp[ns], mitte);
    const seg = { 1: [], "-1": [] }, wy = (w.y0 + w.y1) / 2;
    [1, -1].forEach((s) => {
      let par = mitte;
      for (let k = 0; k < ns; k++) {
        const bi = s > 0 ? ns + 1 + k : ns - 1 - k, x0 = st[k], x1 = k + 1 < ns ? st[k + 1] : b2;
        const T = neu({ id: "w" + (s > 0 ? "L" : "R") + k, art: "fluegel", seite: s, k: k, ns: ns, parent: par, x0: x0, x1: x1, achse: new THREE.Vector3(1, 0, 0) });
        const gp = wp[bi]; if (gp) mesh(N.wing, gp, T);
        const ce = this.ende(posOf(gp), s * x0, 0, 0.35); T.joint = C(s * x0, ce ? ce.ym : wy, ce ? ce.zm : (w.z0 + w.z1) / 2);
        seg[s].push(T); par = T;
      }
    });
    this.wseg = seg;
    const wingOf = (x) => { const s = x >= 0 ? 1 : -1, a = Math.abs(x); if (a < r0) return mitte; const L2s = seg[s]; for (let k = L2s.length - 1; k >= 0; k--) if (a >= L2s[k].x0) return L2s[k]; return mitte; };
    const rumpfOf = (z) => (z >= zF ? bug : z <= zR ? heck : mitte);
    // ---- Leitwerk ----
    const vt = M.vtail, tLw = M.htail.y0 > (vt.y0 + vt.y1) / 2, vPar = rumpfOf((vt.z0 + vt.z1) / 2), slwNeu = () => neu({ id: "sl", art: "slw", parent: vPar, joint: C(0, Math.max(vt.y0, b.y1 - 0.5), (vt.z0 + vt.z1) / 2), achse: new THREE.Vector3(0, 1, 0) });   /* v0.42: T-Leitwerk: Höhenleitwerk sitzt oben auf dem Seitenleitwerk und bricht mit ihm ab */
    let slw = tLw ? slwNeu() : null;
    const ht = M.htail, hpcs = zerlegen(N.htail.geometry, 0, [0]); grp.remove(N.htail);
    const hPar = slw || rumpfOf((ht.z0 + ht.z1) / 2), hy = (ht.y0 + ht.y1) / 2;
    const hlR = neu({ id: "hR", art: "hlw", seite: -1, parent: hPar, joint: C(0, hy, (ht.z0 + ht.z1) / 2) }), hlL = neu({ id: "hL", art: "hlw", seite: 1, parent: hPar, joint: C(0, hy, (ht.z0 + ht.z1) / 2) });
    if (hpcs[0]) mesh(N.htail, hpcs[0], hlR); if (hpcs[1]) mesh(N.htail, hpcs[1], hlL);
    if (!slw) slw = slwNeu();
    { const g2 = N.vtail.geometry.clone(); grp.remove(N.vtail); mesh(N.vtail, g2, slw); }
    // ---- Klappen und Ruder: an den gleichen Stellen zerlegt ----
    this.klMesh = [];   /* v0.39.4: Netz-Stücke der Klappen und Luftbremsen je Seite */
    (N.parts || []).forEach((Q, qi) => {
      grp.remove(Q.mesh); const ta = Q.pt.t === "tail", el = Q.pt.t === "elev" || ta, ru = Q.pt.t === "rud", lk = Q.pt.t === "luke" && Q.pt.pa !== "wing", pcs = zerlegen(Q.mesh.geometry, 0, ru || lk ? [] : el ? [0] : wcuts);
      pcs.forEach((g2, i) => {
        if (!g2) return; let T;
        if (ru) T = slw; else if (lk) T = rumpfOf(Q.pt.p.reduce((a, q) => a + q[2], 0) / Math.max(1, Q.pt.p.length)); else if (el) T = i ? hlL : hlR; else { const s = i > ns ? 1 : i < ns ? -1 : 0; T = s === 0 ? mitte : seg[s][s > 0 ? i - ns - 1 : ns - 1 - i]; }
        const an = P.teile[qi], kq = an.kl ? P.teile.findIndex((q) => q.pt === an.kl) : -1, kl = Q.pt.t === "flap" || Q.pt.t === "brake" || kq >= 0, sl = kl && T === mitte ? zerlegen(g2, 0, [0]) : [g2];
        sl.forEach((g3, k3) => { if (!g3) return; const o3 = mesh(Q.mesh, g3, T); o3.userData.an = P.teile[qi]; if (kl) this.klMesh.push({ qi: kq >= 0 ? kq : qi, an: an, s: sl.length > 1 ? (k3 ? 1 : -1) : T.seite, T: T, m: o3 }); });
        if (Q.pt.t === "ail") T.ail = 1; if (el) T.elev = 1; if (ta) T.tail = 1; if (ru) T.rud = 1;
      });
    });
    // ---- Triebwerke (Pylon) ----
    this.tw = [];
    const twObj = {}; (P.engs || []).forEach((o) => { (twObj[o.userData.k] || (twObj[o.userData.k] = { p: o.userData.p, o: [] })).o.push(o); }); (P.props || []).forEach((pn) => { (twObj[pn.k] || (twObj[pn.k] = { p: pn.p, o: [] })).o.push(pn.node); });
    Object.keys(twObj).forEach((k) => {
      const E = twObj[k], p = E.p, ei = (alleTriebwerke(F.d.mdl)[+k] || {}).i, amR = p[2] < (w.z0 + w.z1) / 2 && engEltern(F.d.mdl, ei) === "body", onW = !amR && Math.abs(p[0]) > r0 + 0.2 && Math.abs(p[1] - wy) < 4.5 && p[2] > w.z0 - 6 && p[2] < w.z1 + 6, par = onW ? wingOf(p[0]) : rumpfOf(p[2]);
      const T = neu({ id: "t" + k, art: "tw", k: +k, parent: par, joint: amR && Math.abs(p[0]) > 0.1 ? C(p[0] - Math.sign(p[0]) * (M.engR || 1), p[1], p[2]) : C(p[0], p[1] + (M.engR || 1), p[2]), achse: new THREE.Vector3(0, 0, 0) });
      E.o.forEach((o) => { T.tr.add(o); if (o.isMesh) { o.geometry = o.geometry.clone(); T.geos.push({ g: o.geometry, o: Float32Array.from(o.geometry.attributes.position.array), n: Float32Array.from(o.geometry.attributes.normal.array), m: o }); } });
      this.tw[+k] = T;
    });
    // ---- Fahrwerk ----
    P.legs.forEach((Lg, i) => {
      const mx = Lg.A[0] + cg[0], mz = Lg.A[2] + cg[2], par = Math.abs(mx) > r0 ? wingOf(mx) : rumpfOf(mz);
      const T = neu({ id: "b" + i, art: "bein", leg: i, parent: par, joint: new THREE.Vector3(Lg.A[0], Lg.A[1], Lg.A[2]), seite: Lg.nose ? 0 : mx > 0.3 ? 1 : mx < -0.3 ? -1 : 0, nose: Lg.nose });
      T.tr.add(Lg.node); this.beinTeil[i] = T;
    });
    // ---- Türen: zum Rumpfstück, in dem sie sitzen ----
    (P.tueren || []).forEach((D) => {
      const tg = D.node.parent; if (!tg) return; const bb = new THREE.Box3().setFromObject(D.node), z = (bb.min.z + bb.max.z) / 2 + cg[2], T = rumpfOf(z);
      if (!T.tg) { T.tg = new THREE.Group(); T.tg.position.copy(tg.position); T.tr.add(T.tg); } T.tg.add(D.node);
    });
    // ---- Namen, Masse, Fläche, Kerosin, Kontaktpunkte ----
    T0.forEach((T) => {
      T.cgB = this.schwerpunkt(T, C);
    });
    const E = d.mass || 50000, nE = Math.max(1, this.tw.filter(Boolean).length), legs = T0.filter((T) => T.art === "bein"), nM = Math.max(1, legs.filter((T) => !T.nose).length);
    let wA = 0; T0.forEach((T) => { if (T.art === "fluegel") { T.area = this.flaeche(T); wA += T.area; } }); mitte.area = wp[ns] ? this.flaecheGeo(wp[ns]) : 0; wA += mitte.area; this.wA = Math.max(1, wA);
    let fw = mitte.area * 0.6; T0.forEach((T) => { if (T.art === "fluegel") { const xm = (T.x0 + T.x1) / 2; T.fuelW = xm < b2 * 0.82 ? T.area * (1.15 - xm / b2) : 0; fw += T.fuelW; } });
    mitte.fuelW = mitte.area * 0.6;
    T0.forEach((T) => {
      const A = T.art;
      if (A === "rumpf") T.mass = E * 0.42 * (T.z1 - T.z0) / L + (T === mitte ? E * 0.05 : 0);
      else if (A === "fluegel") T.mass = E * 0.25 * T.area / this.wA;
      else if (A === "hlw") T.mass = E * 0.018; else if (A === "slw") T.mass = E * 0.014;
      else if (A === "tw") T.mass = E * 0.17 / nE; else if (A === "bein") T.mass = E * 0.06 * (T.nose ? 0.15 : 0.85 / nM);
      T.fuelS = (T.fuelW || 0) / Math.max(1e-6, fw);
    });
    mitte.mass += E * 0.25 * mitte.area / this.wA;
    this.insassen();
    T0.forEach((T) => this.punkteVon(T, C, posOf));
    this.festigkeit(); this.dellenVorbereiten();
    this.R = this.punkte.reduce((q, pt) => Math.max(q, pt.p0.length()), 5) + 1;
  }
  /* Festigkeit je Bauteil (beim Aufbau, mit halbvollem Tank): Bruch-Moment am Anschluss und Grenzlast der Kontakte */
  festigkeit() {
    this.huelle = clamp((this.F.d.hull || 100) / 100, 0.25, 4);   /* v0.54: Regler „Rumpffestigkeit“ im Flugzeug-Ersteller */
    const F = this.F, d = F.d, m0 = (d.mass || 50000) + (d.pax || 0) * 100 + (d.cargo || 0) + (d.tank || 0) * KEROSIN * 0.5, L = this.teile, fuel = (d.tank || 0) * 0.5;
    for (let i = L.length - 1; i >= 0; i--) {
      const X = L[i]; let mS = X.mass + X.pay + X.fuelS * fuel * KEROSIN, A = X.area || 0; const c = X.cgB.clone().multiplyScalar(mS), far = [];
      X.pts.forEach((pt) => far.push(pt.p0.distanceTo(X.joint)));
      X.kids.forEach((K) => { mS += K.m0S; A += K.aS; c.addScaledVector(K.c0S, K.m0S); far.push(K.far + K.joint.distanceTo(X.joint)); });
      X.m0S = mS; X.aS = A; X.c0S = c.multiplyScalar(1 / Math.max(1, mS)); X.far = far.length ? Math.max.apply(null, far) : 1;
      const mEff = X.art === "fluegel" ? Math.max(mS, m0 * A / this.wA) : X.A.luft ? Math.max(mS, m0 * X.A.luft) : mS;
      X.arm = Math.max(0.6, X.c0S.distanceTo(X.joint)); X.Mlim = X.A.n * mEff * G * X.arm * (X.art === "rumpf" ? this.huelle : 1); X.cap = 0.5 * X.Mlim / Math.max(X.arm, X.far);
    }
    this.root.cap = 2.4 * m0 * G * this.huelle; this.m0 = m0;
  }
  /* Insassen und Zuladung nach Kabinenlänge (Cockpit-Besatzung im Bug); neu bei jedem Start, weil die Zuladung im Stand änderbar ist */
  insassen() {
    const d = this.F.d, pax = Math.max(0, d.pax || 0), crew = d.seats > 0 ? 2 + Math.ceil(pax / 50) : 2, kab = (T) => Math.max(0.1, T.z1 - T.z0), [bug, mitte] = this.rumpf;
    this.nPax = pax; this.nCrew = crew; const kl = this.rumpf.reduce((q, T) => q + kab(T), 0);
    this.rumpf.forEach((T) => { T.pay = (pax * 100 + (d.cargo || 0)) * kab(T) / kl; T.occ = { n: Math.round(pax * kab(T) / kl) + (T === bug ? 2 : 0) + (T === mitte ? crew - 2 : 0), tot: 0, schw: 0, leicht: 0, raus: 0, ft: 0, fa: 0 }; });
    const s = this.rumpf.reduce((q, T) => q + T.occ.n, 0) - (pax + crew); mitte.occ.n -= s;   /* Rundung ausgleichen */
  }
  /* Mitte/Grenzen einer Netz-Scheibe an der Stelle x (Flügel: Vorderkante, Hinterkante, Unter-/Oberseite) */
  ende(pos, x, ax, tol) {
    let n = 0, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, best = 1e9;
    for (let i = 0; i < pos.length; i += 3) best = Math.min(best, Math.abs(pos[i + ax] - x));
    if (best > 1e8) return null; const lim = best + tol;
    for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + ax] - x) <= lim) { n++; z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); }
    return n ? { z0: z0, z1: z1, y0: y0, y1: y1, zm: (z0 + z1) / 2, ym: (y0 + y1) / 2 } : null;
  }
  flaecheGeo(g) { const P = g.attributes.position.array; let A = 0; for (let i = 0; i < P.length; i += 9) A += Math.abs((P[i + 3] - P[i]) * (P[i + 8] - P[i + 2]) - (P[i + 6] - P[i]) * (P[i + 5] - P[i + 2])) / 2; return A / 2; }
  flaeche(T) { return T.geos.reduce((q, G2) => q + this.flaecheGeo(G2.g), 0); }
  schwerpunkt(T, C) {
    const c = v3(); let n = 0;
    if (T.art === "tw" || T.art === "bein") return T.joint.clone();
    T.geos.forEach((G2) => { const P = G2.g.attributes.position.array; for (let i = 0; i < P.length; i += 27) { c.x += P[i]; c.y += P[i + 1]; c.z += P[i + 2]; n++; } });
    if (!n) return T.joint.clone(); c.multiplyScalar(1 / n); const cg = this.F.M.cg; return c.set(c.x - cg[0], c.y - cg[1], c.z - cg[2]);
  }
  /* Kontaktpunkte je Bauteil (Körper-Koordinaten relativ zum Schwerpunkt) mit Außen-Richtung n0 */
  punkteVon(T, C, posOf) {
    const add = (x, y, z, nx, ny, nz, rel) => { const pt = { T: T, p0: rel ? new THREE.Vector3(x, y, z) : C(x, y, z), n0: new THREE.Vector3(nx, ny, nz), D: v3(), gh: -1e9, gn: new THREE.Vector3(0, 1, 0), gk: "terrain", mu: 0.5, nah: false, kand: [], Fn: 0, FnF: 0, vt: 0, wp: v3(), vp: v3(), r: v3(), hist: [], hd: v3(), letzt: null }; T.pts.push(pt); this.punkte.push(pt); };
    const A = T.art, cg = this.F.M.cg;
    const all = () => { const out = []; T.geos.forEach((G2) => { const P = G2.g.attributes.position.array; for (let i = 0; i < P.length; i += 3) out.push(P[i], P[i + 1], P[i + 2]); }); return out; };
    if (A === "rumpf") {
      const P = all(); if (!P.length) return; const len = T.z1 - T.z0, n = Math.max(1, Math.round(len / Math.max(1.6, this.F.M.L / 16)));
      for (let s = 0; s < n; s++) {
        const za = T.z0 + len * s / n, zb = T.z0 + len * (s + 1) / n; let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
        for (let i = 0; i < P.length; i += 3) if (P[i + 2] >= za - 0.05 && P[i + 2] <= zb + 0.05) { y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); }
        if (y0 > 1e8) continue; const zc = (za + zb) / 2, yc = (y0 + y1) / 2;
        add(0, y0, zc, 0, -1, 0); add(0, y1, zc, 0, 1, 0); add(x1, yc, zc, 1, 0, 0); add(x0, yc, zc, -1, 0, 0);
        if (y1 - y0 > 2.5) { add(x1 * 0.7, y0 + (y1 - y0) * 0.15, zc, 0.7, -0.7, 0); add(x0 * 0.7, y0 + (y1 - y0) * 0.15, zc, -0.7, -0.7, 0); }
      }
      let zi = T.id === "rv" ? -1e9 : 1e9, pi = -1; for (let i = 0; i < P.length; i += 3) if (T.id === "rv" ? P[i + 2] > zi : P[i + 2] < zi) { zi = P[i + 2]; pi = i; }
      if (T.id !== "rm" && pi >= 0) add(P[pi], P[pi + 1], P[pi + 2], 0, 0, T.id === "rv" ? 1 : -1);
    } else if (A === "fluegel") {
      const P = all(); const s = T.seite, ends = [T.x1]; if (T.k === 0) ends.push(T.x0); if (T.x1 - T.x0 > 4) ends.push((T.x0 + T.x1) / 2);
      ends.forEach((xe) => {
        const e = this.ende(P, s * xe, 0, 0.3); if (!e) return; const X = s * Math.min(xe, this.b2);
        add(X, e.ym, e.z1, 0, 0, 1); add(X, e.ym, e.z0, 0, 0, -1); add(X, e.y0, e.zm, 0, -1, 0); add(X, e.y1, e.zm, 0, 1, 0);
        if (xe === T.x1 && T.k === T.ns - 1) add(X, e.ym, e.zm, s, 0, 0);
      });
    } else if (A === "hlw" || A === "slw") {
      const P = all(); if (!P.length) return;
      if (A === "hlw") { let xe = 0; for (let i = 0; i < P.length; i += 3) xe = T.seite > 0 ? Math.max(xe, P[i]) : Math.min(xe, P[i]); const e = this.ende(P, xe, 0, 0.3); if (e) { add(xe, e.ym, e.z1, 0, 0, 1); add(xe, e.ym, e.z0, 0, 0, -1); add(xe, e.y0, e.zm, 0, -1, 0); add(xe, e.y1, e.zm, 0, 1, 0); add(xe, e.ym, e.zm, T.seite, 0, 0); } }
      else { let ye = -1e9; for (let i = 0; i < P.length; i += 3) ye = Math.max(ye, P[i + 1]); const e = this.ende(P, ye, 1, 0.3); if (e) { let x0 = 1e9, x1 = -1e9; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - ye) < 0.6) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); } add(0, ye, e.z1, 0, 0, 1); add(0, ye, e.z0, 0, 0, -1); add(x1, ye, e.zm, 1, 0, 0); add(x0, ye, e.zm, -1, 0, 0); add(0, ye, e.zm, 0, 1, 0); } }
    } else if (A === "tw") {
      T.tr.children.forEach((o) => {
        if (o.isMesh) { const g = o.geometry; g.computeBoundingBox(); const bb = g.boundingBox, p = o.position, yc = (bb.min.y + bb.max.y) / 2 + p.y, zc = (bb.min.z + bb.max.z) / 2 + p.z, xc = p.x + (bb.min.x + bb.max.x) / 2;
          add(xc, bb.min.y + p.y, zc + (bb.max.z - bb.min.z) * 0.3, 0, -1, 0, true); add(xc, bb.min.y + p.y, zc - (bb.max.z - bb.min.z) * 0.3, 0, -1, 0, true); add(bb.max.x + p.x, yc, zc, 1, 0, 0, true); add(bb.min.x + p.x, yc, zc, -1, 0, 0, true); add(xc, yc, bb.max.z + p.z, 0, 0, 1, true); }
        else { const r = (this.F.d.mdl.pr && this.F.d.mdl.pr.d || 3) / 2, p = o.position; add(p.x, p.y - r, p.z, 0, -1, 0, true); add(p.x + r, p.y, p.z, 1, 0, 0, true); add(p.x - r, p.y, p.z, -1, 0, 0, true); }
      });
      void cg;
    }
  }
  nameVon(T) {
    if (T.art === "rumpf") return t(T.name); if (T.art === "slw") return t("tSl");
    const sd = (s) => t(s > 0 ? "tWl" : "tWr");
    if (T.art === "fluegel") { const ks = (WK[PR.lang] || WK.de)[Math.max(0, 4 - T.ns)] || [""]; return fmt(t("tW"), { s: sd(T.seite), k: ks[T.k] || "" }).replace(/\s+$/, ""); }
    if (T.art === "hlw") return fmt(t("tHl"), { s: sd(T.seite) });
    if (T.art === "tw") return fmt(t("tTw"), { n: (this.F.z && this.F.z.namen && this.F.z.namen[T.k]) || (T.k + 1) });
    if (T.art === "bein") return T.nose ? t("tBn") : fmt(t("tBm"), { s: T.seite ? sd(T.seite) : t("tMid") });
    return T.id;
  }
  // ================= Zurücksetzen =================
  reset() {
    const F = this.F, grp = F.P.group;
    this.teile.forEach((T) => { T.sbA = null; T.weg = false; T.hp = 1; T.over = 0; T.heat = 0; T.gPeak = 0; T.vnMax = 0; T.tBruch = null; T.getrennt = false; T.rpWeg = false; T.expl = 0; if (T.tr.parent !== grp) grp.add(T.tr); T.tr.position.set(0, 0, 0); T.tr.quaternion.identity(); T.feuer = null;
      if (T.occ) Object.assign(T.occ, { tot: 0, schw: 0, leicht: 0, raus: 0, ft: 0, fa: 0, fw: 0, ev: 0, fx: 0, tI: 0, sI: 0, lI: 0 }); });
    this.punkte.forEach((pt) => { pt.D.set(0, 0, 0); pt.hist.length = 0; pt.hd.set(0, 0, 0); pt.letzt = null; pt.Fn = 0; pt.FnF = 0; pt.nah = false; pt.kand.length = 0; });
    this.teile.forEach((T) => { if (T.dellt) { T.geos.forEach((G2) => { G2.g.attributes.position.array.set(G2.o); G2.g.attributes.normal.array.set(G2.n); G2.g.attributes.position.needsUpdate = true; G2.g.attributes.normal.needsUpdate = true; }); T.dellt = false; } T.dDirty = false; });
    this.truemmer.forEach((D) => { if (D.root.parent) D.root.parent.remove(D.root); }); this.truemmer.length = 0;
    this.faelle.forEach((A) => A.inst.forEach((I) => { I.mesh.setMatrixAt(I.i, I.M0); I.mesh.instanceMatrix.needsUpdate = true; })); this.faelle.length = 0; this.gefaellt = new Set();
    this.gras.forEach((g) => { g.mesh.setMatrixAt(g.i, g.M0); g.mesh.instanceMatrix.needsUpdate = true; }); this.gras.length = 0; this.grasQ.length = 0; if (F.world.veg && F.world.veg.decke) F.world.veg.decke.spurenWeg();
    this.fx.clear(); this.hind.length = 0; this.sb.reset(); this.wp.reset(); this.weich = null; this.bumm = null; this.rissCd = 0; this.standB = -1; this.nRumpf = 1; this.dGetrennt = null;
    this.mWeg = 0; this.mrWeg = v3(); this.flWeg = 0; this.alWeg = v3(); this.rollF = 1; this.pitchF = 1; this.yawF = 1; this.betaF = 1; this.htF = 1; this.flexAus = false; this.fuelRest = 1;
    this.beinWeg = F.P.legs.map(() => false); this.klemm = F.P.legs.map(() => false); this.klemmFest = false;
    this.q = []; this.ev = []; this.lecks = []; this.akt = []; this.insassen(); this.ruhig = true;   /* ruhig: Einfedern nach dem Start, nichts kann brechen */ this.unfall = false; this.zerstoert = false; this.halt = false; this.haltT = 0; this.evT = 0; this.gS = 1; this.gPeak = 0; this.vPrev = null; this.berichtAn = false; this.explN = 0; this.kab = false; this.feuerJe = false;
    this.rec = { t: [], d: [], k: [], g: [] }; this.rpT = null; this.flexT = null; this.flexSnap = null; this.klemmT = null; this.fx.zeit = 0; this.grasP = []; this.recT = -1;
    const B = F.root && F.root.querySelector(".ef-bericht"); if (B) B.hidden = true;
  }
  // ================= Fahrwerk =================
  /* Fahrwerk ausgefahren (Hebel G auf DOWN, in der Luft): Störung nach Einstellung */
  ausfahren() {
    const F = this.F, L = F.P.legs; if (!F.air || this.klemmFest) return; const mains = L.map((l, i) => i).filter((i) => !L[i].nose), m = this.set.klemm;
    let hit = [];
    if (m === "eins") { const s = Math.random() < 0.5 ? 1 : -1; hit = mains.filter((i) => Math.sign(L[i].A[0] + F.M.cg[0] || 1) === s); if (!hit.length && mains.length) hit = [mains[0]]; }
    else if (m === "alle") hit = L.map((l, i) => i);
    else if (m === "zufall" && Math.random() < 0.1 && mains.length) { const i = mains[(Math.random() * mains.length) | 0]; hit = [i]; }
    if (!hit.length) return; hit.forEach((i) => { this.klemm[i] = true; }); this.klemmFest = true; this.klemmT = F.simT;
    setTimeout(() => { if (this.F.root) this.F.toast(fmt(t("scJamMsg"), { n: hit.map((i) => this.nameVon(this.beinTeil[i])).join(", ") })); }, Math.max(400, (F.d.gearTime || 6) * 1000));
  }
  /* im Replay (rpT = gezeigte Zeit) gilt der Zustand von damals: das Bein klemmt oder fehlt erst ab dem Zeitpunkt, an dem es passiert ist */
  gearLeg(i) {
    const f = this.F.ul ? this.F.ul.bein(i) : null;   /* v0.39.4: nach Überlast in dieser Stellung festgeklemmt */
    if (this.rpT != null) return this.klemm[i] && this.klemmT != null && this.klemmT <= this.rpT ? 0 : f != null ? f : this.F.gear;
    return this.klemm[i] || this.beinWeg[i] ? 0 : f != null ? f : this.F.gear;
  }
  /* Bein i abgerissen (im Replay: schon zu dieser Zeit)? Dann liegt es als Trümmerteil da und wird nicht mehr gestellt */
  beinAb(i) { const T = this.beinTeil[i]; return !!(T && T.tBruch != null && (this.rpT == null || T.tBruch <= this.rpT)); }
  /* Rad auf Gelände bei Tempo (v0.37, sanfter seit v0.38): unter ~100 km/h passiert nichts, darüber wächst die Gefahr mit Tempo und Last. 110 km/h halten einige Sekunden, bei Landetempo reißt das Bein sofort heraus */
  beinErde(i, dt, Vg, N, m) { const S = this.F.legs[i]; if (!this.set.an || this.ruhig || Vg < 27) { S.erd = Math.max(0, (S.erd || 0) - dt * 0.5); return false; } const x = (Vg - 27) / 10; S.erd = (S.erd || 0) + dt * (0.12 + 0.9 * x * x) * clamp(N / (m * G * 0.15), 0.4, 2); if (S.erd < 1) return false; this.q.push({ T: this.beinTeil[i], why: "bein" }); return true; }
  /* Flügelbiegung steht still, sobald ein Flügelstück fehlt (im Replay erst ab dem Bruch) */
  flexSteht() { return this.rpT != null ? this.flexT != null && this.flexT <= this.rpT : this.flexAus; }
  /* Knall (Aufschlag/Bruch/Explosion): Lautstärke nach Abstand der Kamera; im Flug fürs Replay gemerkt */
  knall(st, boom, mul) { const F = this.F, A = F.abstand ? F.abstand() : { k: 1 }; if (this.rpT == null) this.rec.k.push([F.simT, st, boom, mul]); this.fx.ton.knall(st, boom, F.sndAn ? (boom ? Math.max(0.35, A.k) : A.k * mul) : 0); }
  /* Bein-Prüfung beim Kontakt: vn = Sinkrate am Bein (m/s), lat = Quertempo, Fs = Federkraft (N), m = Masse */
  beinPruefen(i, erst, vn, lat, Fs, m, unten) {
    if (!this.set.an || this.beinWeg[i] || this.ruhig) return false; const T = this.beinTeil[i], nose = T.nose;
    const sink = Math.max(0, -this.F.v.y), cap = m * G * (nose ? 2.5 : 6);   /* Überlast: nur brutal (Durchschlagen allein bricht nichts – das kostet Federung) */
    let br = false;
    if (erst && !nose && sink > SINK_BRUCH) br = true;   /* Hauptfahrwerk: Sinkrate des Flugzeugs beim Aufsetzen (wie in der Landemeldung) über 6 m/s */
    else if (erst && nose && vn > SINK_BRUCH * 1.4) br = true;   /* Bugrad: knallt es nach dem Aufsetzen mit mehr als 8,4 m/s herunter, bricht es */
    else if (erst && Math.abs(lat) > 5 && Fs > m * G * 0.2) br = true;   /* stark schräg aufgesetzt */
    void cap; void unten;
    if (br) { this.vnBein = Math.max(this.vnBein || 0, vn); this.q.push({ T: T, why: "bein" }); this.beinGrund = [i, erst, +sink.toFixed(1), +lat.toFixed(1)]; }
    return br;
  }
  // ================= pro Bild vor der Physik =================
  /* v0.47: kein Schaden im Hangar (bis 54 km/h) und in den ersten Sekunden nach dem Erscheinen. Wände halten das Flugzeug weiter auf */
  sicher() {
    const F = this.F, H = F.world.objs && F.world.objs.hl; if (this.schutzT > 0) return true; if (!H || !H.length || F.v.lengthSq() > 225 || this.unfall || F.crashed) return false; const b = F.M.body, c = F.M.cg[2], L = this.tmp.sz || (this.tmp.sz = [v3(), v3(), v3()]);
    [0, b.z1 - c, b.z0 - c].forEach((z, i) => L[i].set(0, 0, z).applyQuaternion(F.q).add(F.p)); return inHangar(H, L);
  }
  vorbereiten(dt) {
    if (this.schutzT > 0) this.schutzT -= dt; this.ruhig = this.sicher();
    const F = this.F, p = F.p, q = F.q, W = F.world, T = this.tmp, spd = F.v.length() + F.w.length() * this.R;
    this.wp.vorbereiten(dt); this.fx.wasserStand(this.wp.wy, F.simT);
    for (const D of this.truemmer) if (!D.schlaf) this.truemmerVorbereiten(D, dt);
    const gc = W.ground(p.x, p.z, T.g0 || (T.g0 = {}), p.y).h, clr = p.y - gc - this.R, nah = clr < spd * dt * 2 + 8;
    this.nah = nah; this.akt = this.sb.an ? [] : this.punkte.filter((pt) => !pt.T.weg);
    // Hindernisse sammeln (Bäume/Felsen bis 60 m über Grund, Häuser/Objekte bis 400 m)
    const hb = this.hind; hb.length = 0;
    const Rq = this.R + spd * dt * 2 + 4 + (this.sb.an ? 30 : 0);
    if (clr < 400 || this.sb.an) {
      const B = (o) => { o.typ = "box"; o.cap = Infinity; hb.push(o); };
      if (W.bauten && W.bauten.kaesten) W.bauten.kaesten(p.x, p.z, Rq, B);
      if (W.objs && W.objs.kaesten) W.objs.kaesten(p.x, p.z, Rq, B);
      (W.houses || []).forEach((H, k) => {
        const e = H.e; if (Math.abs(e.x - p.x) > Rq + 40 || Math.abs(e.z - p.z) > Rq + 40) return; if (H._hh == null) { const bb = new THREE.Box3().setFromObject(H.root); H._hh = Math.max(2, bb.max.y - e.y); }
        const b = H.b, ca = H.ca, sa = H.sa; B({ id: "h" + k, x: e.x, z: e.z, c: ca, s: -sa, u0: b.min[0] - H.ox, u1: b.max[0] - H.ox, v0: b.min[1] - H.oz, v1: b.max[1] - H.oz, y0: e.y - 2, y1: e.y + H._hh });
      });
    }
    if ((clr < 60 || this.sb.an) && W.veg && W.veg.baeume) {
      W.veg.baeume(p.x, p.z, Rq, (ty, x, z, s, y, mesh, i) => {
        const key = ty + ":" + x.toFixed(1) + ":" + z.toFixed(1); if (this.gefaellt.has(key)) return;
        const Mm = W.veg.typMass(ty), y0 = y != null ? y : W.terrain.heightAt(x, z);
        hb.push({ typ: "baum", key: key, t: ty, x: x, z: z, y0: y0 - 0.1, h: Mm.h * s, rs: Math.max(0.12, Mm.rs * s), rk: Mm.rk * s, fels: Mm.fels, cap: Mm.fels ? Infinity : 3.2e6 * Math.pow(Math.max(0.12, Mm.rs * s), 2) * (this.set.an ? 1 : 1e6), mesh: mesh, i: i });
      });
    }
    const marg = spd * dt * 1.6 + 1.2;
    for (const pt of this.akt) {
      const Pw = pt.wp.copy(pt.p0).add(pt.D).applyQuaternion(q).add(p); pt.FnF = 0; pt.kand.length = 0;
      if (nah) { const g = W.ground(Pw.x, Pw.z, T.gp || (T.gp = {}), Pw.y + 2); pt.gh = g.h; pt.gn.copy(g.n || T.up || (T.up = new THREE.Vector3(0, 1, 0))); pt.gk = g.kind || "terrain"; pt.nah = Pw.y - g.h < marg + 0.5; pt.mu = pt.gk === "terrain" ? 0.8 : 0.5; }
      else pt.nah = false;
      for (let k = 0; k < hb.length; k++) {
        const o = hb[k];
        if (o.typ === "baum") { const dx = Pw.x - o.x, dz = Pw.z - o.z, r = Math.max(o.rk, o.rs) + marg; if (dx * dx + dz * dz < r * r && Pw.y < o.y0 + o.h + marg && Pw.y > o.y0 - marg) pt.kand.push(k); }
        else { const dx = Pw.x - o.x, dz = Pw.z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c; if (u > o.u0 - marg && u < o.u1 + marg && v > o.v0 - marg && v < o.v1 + marg && Pw.y < o.y1 + marg && Pw.y > o.y0 - marg) pt.kand.push(k); }
      }
      if (!pt.nah) pt.letzt = null;
    }
    this.teile.forEach((T2) => { T2.fc.set(0, 0, 0); T2.mc.set(0, 0, 0); T2.overF = 0; });
  }
  /* Staub – über Wasser Sprühnebel (v0.39.9) */
  staub(P, v, n) { if (this.wp.da && this.grund(P.x, P.z, this.tmp.sg || (this.tmp.sg = {}), P.y).kind === "wasser") this.fx.gischt(P, v, Math.ceil(n * 0.7)); else this.fx.staub(P, v, n); }
  /* Boden oder Wasseroberfläche (was höher liegt) unter (x, z) – für Feuer, Splitter und Rauch (v0.39.9) */
  grund(x, z, g, y) { const r = this.F.world.ground(x, z, g, y), wy = this.wp.wy; if (r.h < wy - 0.02) { r.h = wy; r.kind = "wasser"; } return r; }
  get W2() { return this._W2 || (this._W2 = { ground: (x, z, g, y) => this.grund(x, z, g, y) }); }
  /* Kontakt mit einem Hindernis: liefert Eindringtiefe und Richtung (Welt) */
  hindKontakt(o, P, out) {
    if (o.typ === "baum") {
      const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz);
      if (P.y < o.y0 || P.y > o.y0 + o.h) return null;
      if (d < o.rs && P.y < o.y0 + o.h * (o.fels ? 1 : 0.85)) { out.krone = false; out.pen = Math.min(1.5, o.rs - d + 0.02); if (d > 1e-4) out.n.set(dx / d, 0, dz / d); else out.n.set(1, 0, 0); return out; }
      if (!o.fels && d < o.rk * 0.8 && P.y > o.y0 + o.h * 0.3) { out.krone = true; out.pen = 0; return out; }
      return null;
    }
    const dx = P.x - o.x, dz = P.z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
    if (u <= o.u0 || u >= o.u1 || v <= o.v0 || v >= o.v1 || P.y <= o.y0) return null;
    const top = o.hr ? o.yb + o.hr.at(u, v, 0) : o.y1; if (P.y >= top || top < o.y0 + 2.3) return null;
    const c = [top - P.y, u - o.u0, o.u1 - u, v - o.v0, o.v1 - v]; let k = 0; for (let i = 1; i < 5; i++) if (c[i] < c[k]) k = i;
    out.krone = false; out.pen = Math.min(2, c[k]);
    if (k === 0) out.n.set(0, 1, 0); else if (k === 1) out.n.set(-o.c, 0, o.s); else if (k === 2) out.n.set(o.c, 0, -o.s); else if (k === 3) out.n.set(-o.s, 0, -o.c); else out.n.set(o.s, 0, o.c);
    return out;
  }
  // ================= Kontakt je Teilschritt (Flugzeug) =================
  /* F, tq: Summen der Kräfte/Drehmomente (Welt), m = Masse; gibt die Zahl der berührenden Punkte zurück */
  kontakt(dt, m, Fsum, tq) {
    const F = this.F, q = F.q, p = F.p, v = F.v, T = this.tmp, wW = (T.wW || (T.wW = v3())).copy(F.w).applyQuaternion(q), qi = (T.qi || (T.qi = new THREE.Quaternion())).copy(q).invert();
    const KL = this.kl || (this.kl = []); let nk = 0; const hit = T.hit || (T.hit = { n: v3(), pen: 0, krone: false });
    const sT = this.sT || (this.sT = new Float32Array(this.teile.length)); sT.fill(0); const sO = this.sO || (this.sO = new Map()); sO.clear();
    const push = (pt, pen, n, ob) => {
      const vn = -pt.vp.dot(n), Fd = Math.max(0, m * (KC * Math.min(pen, 0.3) * (vn < 0 ? 0.3 : 1) + CC * Math.max(0, vn))); if (Fd <= 0) return;   /* Feder begrenzt und beim Lösen schwach: tief eingedrungen = zerknautscht, kein Katapult */
      let c = KL[nk]; if (!c) c = KL[nk] = { n: v3(), vt: v3() }; nk++;
      c.pt = pt; c.pen = pen; c.n.copy(n); c.vn = vn; c.Fd = Fd; c.ob = ob; c.mu = ob ? 0.5 : pt.mu; c.vt.copy(pt.vp).addScaledVector(n, -pt.vp.dot(n));
      c.fest = pt.D.lengthSq() >= Math.pow(pt.T.A.dmax * 1.15, 2);   /* ganz eingedrückt: dort ist nichts mehr, was nachgibt (sonst versinkt das Wrack im Boden) */
      c.arm = pt.T === this.root ? 1 : Math.max(0.6, pt.p0.distanceTo(pt.T.joint));   /* Hebel zum Anschluss: nahe am Anschluss trägt ein Teil viel mehr als an der Spitze */
      if (!c.fest) sT[pt.T.i] += Fd * c.arm; if (ob) sO.set(ob, (sO.get(ob) || 0) + Fd);
    };
    for (const pt of this.akt) {
      if (!pt.nah && !pt.kand.length) continue;
      const Pw = pt.wp.copy(pt.p0).add(pt.D).applyQuaternion(q).add(p); pt.r.copy(Pw).sub(p); pt.vp.crossVectors(wW, pt.r).add(v);
      if (pt.nah) { const pen = (pt.gh - Pw.y) * pt.gn.y; if (pen > 0) push(pt, pen, pt.gn, null); }
      for (const k of pt.kand) {
        const ob = this.hind[k]; if (ob.weg) continue; const h = this.hindKontakt(ob, Pw, hit); if (!h) continue;
        if (h.krone) { const sp = pt.vp.length(); if (sp > 3) { Fsum.addScaledVector(pt.vp, -m * 0.0009 * sp); this.kroneT = (this.kroneT || 0) + dt; this.kroneP = Pw; pt.T.hp -= dt * 0.002 * sp / 40; } continue; }
        push(pt, h.pen, h.n, ob);
      }
    }
    const an = this.set.an && !this.ruhig && !this.wp.weg, robust = 1;   /* v0.39.9: ein gesunkenes Flugzeug setzt sanft auf dem Grund auf */
    for (let k = 0; k < nk; k++) {
      const c = KL[k], pt = c.pt, Tt = pt.T, cap = (Tt === this.root ? 6 * m * G * this.huelle : 0.5 * Tt.Mlim) * robust * (an ? 1 : 1e6);   /* Mitte: Kraft, sonst Moment am Anschluss */
      const s1 = c.fest ? 1 : Math.min(1, cap / Math.max(1, sT[Tt.i])), s2 = c.ob ? Math.min(1, c.ob.cap / Math.max(1, sO.get(c.ob))) : 1, s = Math.min(s1, s2), Fn = c.Fd * s;
      if (s1 < 1 && s1 <= s2) {   /* Struktur gibt nach: Punkt wird eingedrückt */
        const dd = Math.min(0.25, (1 - s1) * (Math.max(0, c.vn) * dt + c.pen * 0.02));
        if (dd > 0) { const nb = (T.nb || (T.nb = v3())).copy(c.n).applyQuaternion(qi); pt.D.addScaledVector(nb, dd); const lim = Tt.A.dmax * 1.2, dl = pt.D.length(); if (dl > lim) pt.D.setLength(lim); Tt.hp = Math.min(Tt.hp, 1 - dl / Tt.A.dmax); Tt.dDirty = true; }   /* Festigkeit = tiefste Delle */
      }
      if (c.ob && s2 < 1 && s2 <= s1 && !c.ob.weg && c.ob.typ === "baum") this.baumFaellt(c.ob, pt.vp);
      const vt = c.vt.length(), Ft = (T.Ft || (T.Ft = v3())).copy(c.vt); if (vt > 1e-4) Ft.multiplyScalar(-c.mu * Fn * Math.min(1, vt / 0.3) / vt); else Ft.set(0, 0, 0);
      const Fc = (T.Fc || (T.Fc = v3())).copy(c.n).multiplyScalar(Fn).add(Ft);
      Fsum.add(Fc); tq.add((T.cr || (T.cr = v3())).crossVectors(pt.r, Fc));
      Tt.fc.add(Fc); const J = (T.J || (T.J = v3())).copy(Tt.joint).applyQuaternion(q).add(p), rr = (T.rr || (T.rr = v3())).copy(pt.wp).sub(J); Tt.mc.add((T.cr2 || (T.cr2 = v3())).crossVectors(rr, Fc));
      pt.FnF = Math.max(pt.FnF, Fn); pt.vt = vt; pt.ob = c.ob; if (Tt.art === "rumpf" && !this.wp.weg && Fn > m * G * 0.05) Tt.vnMax = Math.max(Tt.vnMax, c.ob ? (c.ob.typ === "baum" && !c.ob.fels ? Math.min(8, c.vn * 0.1) : c.vn) : Math.min(c.vn, -pt.vp.y));   /* Aufprall-Tempo für die Insassen (am Boden: senkrecht) */
      if (Fn > m * G * 0.04 && Tt.art !== "bein" && !(((!c.ob && c.vn < 1.6) || (c.ob && c.ob.typ === "baum" && !c.ob.fels)) && pt.gk === "terrain" && Tt.hp > 0.9 && v.lengthSq() < 484 && !this.beinWeg.some((x) => x) && F.gear > 0.98) && !this.ruhig) this.unfall = true;   /* v0.38: Boden oder Baum beim langsamen Rollen nur gestreift = kein Unfall */
      if (an && !this.weich) {   /* v0.37: echter Aufprall → ab hier rechnet der verformbare Körper (softbody.js) */
        const ru = Tt.art === "rumpf" && Fn > m * G * 0.05, box = c.ob && (c.ob.typ === "box" || c.ob.fels), tempo = v.length(), hf = Math.sqrt(this.huelle);
        if (c.ob && c.ob.typ === "baum" && !c.ob.fels) ; else if ((ru && !c.ob && pt.gk === "terrain" && tempo > 14 * this.huelle) || (ru && c.vn > (c.ob || pt.gk !== "terrain" ? 7 : 5) * hf) || (!c.ob && c.vn > 9 * hf) || (box && c.vn > 14 * hf)) this.weich = { vn: c.vn, ob: !!c.ob, tempo: tempo };
      }
      if (c.vn > 4 && Fn > m * G * 0.3) this.knallW = Math.max(this.knallW || 0, clamp(c.vn / 25, 0.15, 1));
    }
    return nk;
  }
  /* Biegemomente an den Anschlüssen (nach dem Teilschritt): F = Summe aller Kräfte inkl. Schwerkraft (Welt) */
  /* Kraft eines Fahrwerksbeins (Welt) am Rad P: geht über das Bein in das Bauteil, an dem es hängt (für die Biegemomente) */
  beinKraft(i, Fv, P) {
    const X = this.beinTeil[i]; if (!X || X.weg) return; const F = this.F, J = (this.tmp.bJ || (this.tmp.bJ = v3())).copy(X.joint).applyQuaternion(F.q).add(F.p);
    const lim = (F.masse - this.mWeg) * G * (X.nose ? 1.2 : 2.6), f = Fv.length(), Fc = (this.tmp.bF || (this.tmp.bF = v3())).copy(Fv); if (f > lim) { Fc.multiplyScalar(lim / f); (this.bExc || (this.bExc = v3())).add(Fv).sub(Fc); }   /* Durchschlagen des Federbeins (harter Anschlag im Modell) nicht in die Struktur */
    X.fc.add(Fc); X.mc.add((this.tmp.bm2 || (this.tmp.bm2 = v3())).copy(P).sub(J).cross(Fc));
  }
  gelenke(m, Ftot, dt) {
    if (!this.set.an || this.ruhig || this.wp.weg) { this.teile.forEach((T) => { T.fc.set(0, 0, 0); T.mc.set(0, 0, 0); }); if (this.bExc) this.bExc.set(0, 0, 0); return; }
    const F = this.F, q = F.q, p = F.p, T = this.tmp, aRel = (T.aR || (T.aR = v3())).copy(Ftot); if (this.bExc) { aRel.sub(this.bExc); this.bExc.set(0, 0, 0); } aRel.multiplyScalar(-1 / m); aRel.y -= G;   /* g − a (ohne die Spitze des durchschlagenden Federbeins) */
    const L = this.teile;
    for (let i = L.length - 1; i >= 0; i--) {
      const X = L[i]; if (X.weg) continue;
      if (!X.FS) { X.FS = v3(); X.MS = v3(); X.Jw = v3(); }
      X.Jw.copy(X.joint).applyQuaternion(q).add(p); X.FS.copy(X.fc); X.MS.copy(X.mc);
      let mS = X.mass + X.pay + X.fuelS * F.fuel * KEROSIN, cgw = (T.cgw || (T.cgw = v3())).copy(X.cgB).multiplyScalar(mS);
      for (const K of X.kids) { if (K.weg) continue; X.FS.add(K.FS); X.MS.add(K.MS).add((T.c3 || (T.c3 = v3())).copy(K.Jw).sub(X.Jw).cross(K.FS)); mS += K.mS; cgw.addScaledVector(K.cgS, K.mS); }
      X.mS = mS; (X.cgS || (X.cgS = v3())).copy(cgw).multiplyScalar(1 / Math.max(1, mS));
      X.fc.set(0, 0, 0); X.mc.set(0, 0, 0);
      if (!X.parent || X.art === "bein") continue;
      const cw = (T.cw || (T.cw = v3())).copy(X.cgS).applyQuaternion(q).add(p).sub(X.Jw), Mj = (T.Mj || (T.Mj = v3())).copy(X.MS).add((T.c4 || (T.c4 = v3())).crossVectors(cw, (T.c5 || (T.c5 = v3())).copy(aRel).multiplyScalar(mS)));
      const ax = (T.axw || (T.axw = v3())).copy(X.achse); let Mp = Mj.length(); if (ax.lengthSq() > 0.5) { ax.applyQuaternion(q); Mp = Mj.addScaledVector(ax, -Mj.dot(ax)).length(); }
      const lim = X.Mlim;
      X.Mf = (X.Mf || 0) + (Mp - (X.Mf || 0)) * Math.min(1, (dt || 0.002) / 0.025);   /* über ~25 ms geglättet: Feder-Spitzen (Fahrwerk schlägt durch) brechen nichts */
      X.last = X.Mf / lim;
      if (X.Mf > lim) { if (++X.over >= 2) this.q.push({ T: X, why: "last" }); } else X.over = 0;
      if (X.hp <= 0) this.q.push({ T: X, why: "crush" });
    }
    if (this.root.hp <= 0 && !this.zerstoert) this.q.push({ T: this.root, why: "crush" });
  }
  /* nach jedem Teilschritt: Brüche ausführen */
  nachSchritt() {
    if (this.weich && !this.sb.an) { this.uebergang(); return; }
    if (!this.q.length) return; const Q = this.q; this.q = [];
    for (const e of Q) { if (e.T.weg) continue; if (e.T.art === "rumpf") { this.weich = { vn: 8, ob: false, tempo: this.F.v.length() }; this.uebergang(); return; } this.abtrennen(e.T, e.why); }
  }
  /* v0.37: starres Flugzeug → verformbarer Körper. Fahrwerke reißen dabei heraus (bleiben als Trümmer liegen), alles andere bleibt ein zusammenhängender
     Körper, der sich biegt, staucht und dort bricht, wo die Kräfte zu groß werden */
  uebergang() {
    const F = this.F, a = this.weich, n0 = F.n, na = a.wasser || this.wp.n > 0; this.q.length = 0; if (this.sb.an) return;
    if (F.gear > 0.3) this.beinTeil.forEach((T, i) => { if (T && !T.weg && !this.klemm[i]) this.abtrennen(T, "bein"); });
    F.absturz("rumpf"); this.unfall = true; this.sb.start();
    this.fx.quellen.forEach((Q) => { const X = this.teile.find((T) => T.tr === Q.an && !T.weg); if (X && Q.lp) Q.sb = this.sb.anker(X, Q.lp); });
    const st = clamp(a.vn / 22, 0.25, 1); this.knall(st, false, 1); this.schlagT = 0;
    const P = v3().copy(F.p); P.y -= 2; if (na) { P.y = this.wp.wy; this.wp.einschlag(P, F.v, clamp(a.vn / 18, 0.5, 1.3), 3, F.simT); } else { if (F.world.ground(P.x, P.z, {}, P.y).kind === "terrain") this.fx.dreck(P, F.v, 25); this.fx.staub(P, F.v, 14); }
    /* Explosion nur bei wirklich hartem Aufschlag mit Kerosin; kurz nach dem ersten Kontakt */
    const voll = clamp(F.fuel / Math.max(1, F.d.tank), 0, 1); if (F.fuel > 400 && (na ? a.vn > 30 && Math.random() < 0.5 : a.vn > 20 || (a.ob && a.tempo > 45))) this.bumm = { t: 0.12 + Math.random() * 0.25, k: clamp(0.45 + voll * 0.6, 0.4, 1) };
    if (n0 > 0.15) this.tw.forEach((X) => { if (X && !X.weg && !na && Math.random() < 0.5) { this.leck(X, X.joint, 0.6, 40, true); } });
  }
  /* Kerosin-Leck am Bauteil X (Körper-Punkt pb) */
  leck(X, pb, k, life, brennt) { const A = this.sb.an && !X.weg ? this.sb.anker(X, pb) : null; const Q = this.fx.quelle({ an: X.tr, lp: pb, sb: A, art: "leck", k: k, r: 0.8 + k, life: life, t0: this.F.simT, X: X }); this.lecks.push(Q); if (brennt) this.zuenden(Q, this.F.simT); return Q; }
  /* Riss zwischen zwei Elementen des verformbaren Körpers: Splitter, Staub, Knall, auslaufendes Kerosin */
  riss(P, v, art, ea, eb) {
    const F = this.F, sb = this.sb; this.fx.splitter(P, v, art === "seite" ? 1 : 2, this.W2, F.simT); if (Math.random() < 0.5) this.staub(P, v, 2); { const kd = this.grund(P.x, P.z, this.tmp.rg || (this.tmp.rg = {}), P.y).kind; if (kd !== "terrain" && kd !== "wasser") this.fx.funken(P, v, 6); }
    if ((this.rissCd || 0) <= 0) { this.knall(art === "seite" ? 0.3 : 0.55, false, 1); this.rissCd = 0.12; } else this.rissZ = (this.rissZ || 0) + 1;
    const T = sb.E[ea].T, W = T.art === "fluegel" ? T : sb.E[eb].T.art === "fluegel" ? sb.E[eb].T : null;
    if ((W || sb.E[ea].wc) && F.fuel > 60 && this.lecks.length < 7) { const L = F.fuel * 0.22; F.fuel -= L; const X = W || T, c = sb.mitteVon(sb.E[ea]); this.leck(X, c, clamp(L / 1500, 0.3, 1), clamp(L / 40, 20, 80), false); }
  }
  // ================= Abtrennen → Trümmerteil =================
  abtrennen(X, why) {
    const F = this.F, q = F.q, p = F.p, S = [], sub = (Y) => { if (Y.weg) return; S.push(Y); Y.kids.forEach(sub); }; sub(X);
    if (!S.length) return;
    const root = new THREE.Group(); root.position.copy(p); root.quaternion.copy(q); F.eng.scene.add(root);
    let m = 0, mP = 0; const c = v3(), fuelL = F.fuel * S.reduce((s, Y) => s + Y.fuelS, 0);
    S.forEach((Y) => { Y.weg = true; Y.tBruch = F.simT; root.add(Y.tr); const my = Y.mass + Y.pay + Y.fuelS * F.fuel * KEROSIN; m += my; mP += Y.mass + Y.pay; c.addScaledVector(Y.cgB, my); });
    c.multiplyScalar(1 / Math.max(1, m));
    const pts = []; S.forEach((Y) => Y.pts.forEach((pt) => pts.push(pt)));
    let ex = 0.5, ey = 0.5, ez = 0.5; pts.forEach((pt) => { ex = Math.max(ex, Math.abs(pt.p0.x - c.x)); ey = Math.max(ey, Math.abs(pt.p0.y - c.y)); ez = Math.max(ez, Math.abs(pt.p0.z - c.z)); });
    if (!pts.length) { const r = X.art === "bein" ? 0.8 : 1; [[r, 0, 0], [-r, 0, 0], [0, -r * 1.5, 0], [0, r, 0], [0, 0, r], [0, 0, -r]].forEach((o) => pts.push({ T: X, p0: c.clone().add(new THREE.Vector3(o[0], o[1], o[2])), n0: new THREE.Vector3(o[0], o[1], o[2]).normalize(), D: v3(), hist: [], hd: v3(), wp: v3(), vp: v3(), r: v3(), gh: -1e9, gn: new THREE.Vector3(0, 1, 0), gk: "terrain", letzt: null, kand: [] })); ex = ez = r; ey = r * 1.5; }
    const wW = v3().copy(F.w).applyQuaternion(q), rw = c.clone().applyQuaternion(q), vel = F.v.clone().add(v3().crossVectors(wW, rw));
    const kick = clamp(F.v.length() / 60, 0.2, 1.5), w0 = F.w.clone().add(new THREE.Vector3((Math.random() - 0.5) * kick, (Math.random() - 0.5) * kick, (Math.random() - 0.5) * kick));
    const D = { root: root, S: S, m: m, c: c, pos: p.clone().add(rw), q: q.clone(), v: vel, w: w0, I: [m * (ey * ey + ez * ez) / 3, m * (ex * ex + ez * ez) / 3, m * (ex * ex + ey * ey) / 3], pts: pts, ruhe: 0, schlaf: false, gS: 1, vPrev: vel.clone(), t0: F.simT, r0: [p.x, p.y, p.z, q.x, q.y, q.z, q.w], fuelL: fuelL, A: X.art === "fluegel" ? S.reduce((s2, Y) => s2 + Y.area, 0) : 0 };
    this.truemmer.push(D);
    // Folgen für das Flugzeug
    this.mWeg += mP; S.forEach((Y) => { this.mrWeg.addScaledVector(Y.cgB, Y.mass + Y.pay + Y.fuelS * F.fuel * KEROSIN); if (Y.art === "fluegel") { this.flWeg += Y.area / this.wA; this.alWeg.addScaledVector(Y.cgB, Y.area / this.wA); this.flexAus = true; if (this.flexT == null) this.flexT = F.simT; } });
    if (fuelL > 0) { F.fuel = Math.max(0, F.fuel - fuelL); S.forEach((Y) => { Y.fuelS0 = Y.fuelS; Y.fuelS = 0; }); const rest = this.teile.reduce((s2, Y) => s2 + (Y.weg ? 0 : Y.fuelS), 0); if (rest > 0) this.teile.forEach((Y) => { if (!Y.weg) Y.fuelS /= rest; }); }
    S.forEach((Y) => {
      if (Y.ail) this.rollF = Math.max(0.25, this.rollF - 0.35); if (Y.tail) this.rollF = Math.max(0.25, this.rollF - 0.2); if (Y.elev || Y.art === "hlw") { this.pitchF = Math.max(0.15, this.pitchF - 0.42); this.htF = Math.max(0, this.htF - 0.5); }
      if (Y.art === "slw") { this.yawF = 0.15; this.betaF = 0.1; }
      if (Y.art === "tw" && F.z && F.z.tw[Y.k] != null) { F.z.tw[Y.k] = 0; F.z.dirty = true; }
      if (Y.art === "bein") this.beinWeg[Y.leg] = true;
      if (Y.art === "rumpf") Y.getrennt = true;
    });
    if (X.art === "rumpf") { X.getrennt = true; if (X.parent) X.parent.getrennt = true; F.absturz("rumpf"); }
    this.unfall = true; this.ev.push({ t: F.simT, typ: "bruch", i: X.i });
    // Meldung, Geräusch, Funken/Staub am Bruch
    F.toast(fmt(t(X.art === "bein" ? "scGearBroke" : "scBroke"), { n: this.nameVon(X) }));
    const Jw = X.joint.clone().applyQuaternion(q).add(p);
    this.knall(clamp(m / (F.masse || 1) * 4 + 0.3, 0.2, 1), false, 1);
    if (!this.wp.n) this.fx.funken(Jw, F.v, 30); this.staub(Jw, F.v.clone().multiplyScalar(0.3), X.art === "bein" ? 4 : 10);
    // Kerosin: läuft an der Bruchstelle aus (am Flugzeug und am Trümmerteil)
    if (fuelL > 15) {
      const an = X.parent && !X.parent.weg ? X.parent.tr : this.root.tr, k = clamp(fuelL / 2500, 0.25, 1);
      const L1 = this.fx.quelle({ an: an, lp: X.joint, art: "leck", k: k, r: 0.8 + k, life: clamp(fuelL / 60, 15, 90), t0: F.simT, liter: fuelL * 0.5, main: true, X: X });
      const L2q = this.fx.quelle({ an: X.tr, lp: X.joint, art: "leck", k: k, r: 0.8 + k, life: clamp(fuelL / 60, 15, 90), t0: F.simT, liter: fuelL * 0.5, D: D });
      D.lecks = [L2q]; (this.lecks || (this.lecks = [])).push(L1, L2q);
      const v = F.v.length(); if (v > 45 && fuelL > 1500 && (why === "crush" || (X.vnMax || 0) > 8 || F.crashed)) this.explosion(X, clamp(fuelL / 8000, 0.4, 1));
    }
    if (X.art === "tw" && F.n > 0.15) this.zuenden(this.fx.quelle({ an: X.tr, lp: X.joint, art: "leck", k: 0.6, r: 1.1, life: 40, t0: F.simT, D: D }), F.simT);
  }
  /* v0.39.4: abgebrochene Klappe/Luftbremse als kleines Trümmerteil (kein Unfall, das Flugzeug fliegt weiter) */
  klappeAb(X, M) {
    const F = this.F, q = F.q, p = F.p, cg = F.M.cg, b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; X.A = ART.klappe; X.weg = true; X.tBruch = F.simT; X.gPeak = 0;
    M.forEach((k) => { const P = k.m.geometry.attributes.position.array; for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { b[a * 2] = Math.min(b[a * 2], P[i + a]); b[a * 2 + 1] = Math.max(b[a * 2 + 1], P[i + a]); } });
    const c = new THREE.Vector3((b[0] + b[1]) / 2 - cg[0], (b[2] + b[3]) / 2 - cg[1], (b[4] + b[5]) / 2 - cg[2]), ex = Math.max(0.3, (b[1] - b[0]) / 2), ey = Math.max(0.15, (b[3] - b[2]) / 2), ez = Math.max(0.3, (b[5] - b[4]) / 2), m = 25 + 30 * ex * ez; X.cgB = c.clone(); X.joint = c.clone(); X.mass = m;
    const root = new THREE.Group(); root.position.copy(p); root.quaternion.copy(q); F.eng.scene.add(root); root.add(X.tr);
    const pts = [[ex, 0, 0], [-ex, 0, 0], [0, ey, 0], [0, -ey, 0], [0, 0, ez], [0, 0, -ez]].map((o) => ({ T: X, p0: c.clone().add(new THREE.Vector3(o[0], o[1], o[2])), n0: new THREE.Vector3(o[0], o[1], o[2]).normalize(), D: v3(), hist: [], hd: v3(), wp: v3(), vp: v3(), r: v3(), gh: -1e9, gn: new THREE.Vector3(0, 1, 0), gk: "terrain", letzt: null, kand: [] }));
    const wW = v3().copy(F.w).applyQuaternion(q), rw = c.clone().applyQuaternion(q), vel = F.v.clone().multiplyScalar(0.94).add(v3().crossVectors(wW, rw)); vel.y += 2;
    const z = () => (Math.random() - 0.5) * 9, D = { root: root, S: [X], m: m, c: c, pos: p.clone().add(rw), q: q.clone(), v: vel, w: new THREE.Vector3(z() + 5, z(), z()), I: [m * (ey * ey + ez * ez) / 3, m * (ex * ex + ez * ez) / 3, m * (ex * ex + ey * ey) / 3], pts: pts, ruhe: 0, schlaf: false, gS: 1, vPrev: vel.clone(), t0: F.simT, r0: [p.x, p.y, p.z, q.x, q.y, q.z, q.w], fuelL: 0, A: 0 };
    this.truemmer.push(D); this.ev.push({ t: F.simT, typ: "klappe", i: -1 }); this.knall(0.45, false, 1.3); this.fx.funken(D.pos, F.v, 8);
  }
  // ================= Feuer =================
  zuenden(Q, tt) { if (Q.tZ != null) return; Q.tZ = tt; this.feuerJe = true; if (!Q.D) this.F.toast(fmt(t("scFireMsg"), { n: Q.X ? this.nameVon(Q.X) : "" })); }
  explosion(X, k) {
    const F = this.F, Jw = this.weltVon(X, X.joint);
    this.explN++; this.fx.explosion(Jw, k, F.v);
    this.knall(1, true, 1); F.toast(t("scBoom"));
    this.fx.quelle({ an: X.tr, lp: X.joint, sb: this.sb.an && !X.weg ? this.sb.anker(X, X.joint) : null, art: "feuer", k: k, r: 1.8 + 1.6 * k, life: 120, t0: F.simT, tZ: F.simT });
    if (this.sb.an) { this.sb.druck(Jw, k); this.fx.splitter(Jw, F.v, 26, this.W2, F.simT, 1.6); }
    const g = this.grund(Jw.x, Jw.z, {}, Jw.y); this.fx.quelle({ wp: new THREE.Vector3(Jw.x, g.h + 0.2, Jw.z), art: "pool", k: k, r: 5 + 10 * k, life: 150, t0: F.simT, tZ: F.simT });
    this.rumpf.forEach((T) => { const c = this.weltVon(T, T.cgB), d = c.distanceTo(Jw); const pr = clamp(1 - d / 30, 0, 1) * k; T.expl = Math.max(T.expl || 0, pr); T.heat += 0.7 * pr; });
    F.fuel *= 0.4; this.feuerJe = true; this.unfall = true;
  }
  dOf(X) { return this.truemmer.find((D) => D.S.indexOf(X) >= 0) || null; }
  /* Körper-Koordinaten eines Bauteils → Welt (am Flugzeug oder am Trümmerteil) */
  weltVon(X, b, out) { const o = out || v3(); const D = X.weg ? this.dOf(X) : null; if (D) return o.copy(b).applyQuaternion(D.root.quaternion).add(D.root.position);
    if (this.sb.an && !X.weg) { const c = X.sbA || (X.sbA = new Map()); let A = c.get(b); if (A === undefined) c.set(b, (A = this.sb.anker(X, b))); if (A) return this.sb.ort(A, o); }
    return o.copy(b).applyQuaternion(this.F.q).add(this.F.p); }
  brand(dt) {
    const F = this.F, tt = F.simT; if (!this.lecks) return;
    if (this.wp.da) { const wy = this.wp.wy; this.fx.quellen.forEach((Q) => { if (Q.art === "pool" || Q.t > Q.life) return; const P = this.fx.ort(Q, this.tmp.lw || (this.tmp.lw = v3())); if (P.y < wy - 0.25 && this.wp.hatWasser(P.x, P.z)) { if (Q.tZ != null && Q.t < Q.life - 1) { P.y = wy; this.fx.gischt(P, F.v, 10); } Q.life = Math.min(Q.life, Q.t + 0.3); } }); }   /* v0.39.9: unter Wasser geht das Feuer aus (Dampf) */
    this.lecks.forEach((Q) => {
      if (Q.tZ != null || Q.t > Q.life) return;
      const P = this.fx.ort(Q, this.tmp.lk || (this.tmp.lk = v3())); let p = 0;
      const g = this.grund(P.x, P.z, this.tmp.lg || (this.tmp.lg = {}), P.y), tief = P.y - g.h < 4;
      if (tief && (this.funkenT || 0) > 0) p += 0.9; if (tief && (this.dreckT || 0) > 0) p += 0.3; if (F.n > 0.1 && !F.crashed) p += 0.25; if (this.fx.quellen.some((o) => o !== Q && o.tZ != null && this.fx.ort(o, this.tmp.lo || (this.tmp.lo = v3())).distanceTo(P) < 12)) p += 3; if (F.crashed) p += 0.3;
      if (Math.random() < p * dt) this.zuenden(Q, tt);
    });
    /* brennendes Kerosin tropft auf den Boden: Brand-Lachen entlang der Spur */
    this.lecks.forEach((Q) => {
      if (Q.tZ == null || Q.t > Q.life) return; Q.pt = (Q.pt || 0) + dt; if (Q.pt < 1.2) return; Q.pt = 0;
      const P = this.fx.ort(Q, this.tmp.lk || (this.tmp.lk = v3())); const g = this.grund(P.x, P.z, this.tmp.lg, P.y); if (P.y - g.h > 6) return;
      const nah = this.fx.quellen.find((o) => o.art === "pool" && o.wp.distanceToSquared(P) < Math.pow(o.r + 4, 2) && Math.abs(o.wp.y - g.h) < 3);   /* in der Nähe brennt schon eine Lache: die brennt länger statt einer neuen */
      if (nah) { nah.life = Math.max(nah.life, tt - nah.t0 + 40); nah.k = Math.max(nah.k, clamp(Q.k, 0.3, 1)); return; }
      if (this.fx.quellen.length > 60) return;
      this.fx.quelle({ wp: new THREE.Vector3(P.x, g.h + 0.15, P.z), art: "pool", k: clamp(Q.k, 0.3, 1), r: 1.5 + 3 * Q.k, life: 45 + Math.random() * 40, t0: tt, tZ: tt });
    });
    /* Hitze an den Rumpfstücken → Kabinenbrand */
    const P = this.tmp.hp || (this.tmp.hp = v3()), O = this.tmp.ho || (this.tmp.ho = v3());
    this.rumpf.forEach((T) => {
      this.weltVon(T, T.cgB, P); let h = 0; const len = Math.max(3, T.z1 - T.z0) / 2;
      this.fx.quellen.forEach((Q) => { if (Q.tZ == null || Q.t > Q.life) return; const d = this.fx.ort(Q, O).distanceTo(P); h += Q.k * clamp(1 - Math.max(0, d - len) / (Q.r + 7), 0, 1); });
      T.heat = Math.max(0, T.heat + (h / 80 - 0.004) * dt); if (T.heat > 1) this.kab = true;   /* Hitze 1 = das Feuer hat sich durch den Rumpf gebrannt (bei starkem Feuer direkt daneben nach ~1 Minute) */
    });
  }
  // ================= Bäume =================
  baumFaellt(o, vp) {
    o.weg = true; this.gefaellt.add(o.key); const W = this.F.world, inst = [];
    if (o.mesh) { const M0 = new THREE.Matrix4(); o.mesh.getMatrixAt(o.i, M0); inst.push({ mesh: o.mesh, i: o.i, M0: M0 }); }
    else { const M0 = new THREE.Matrix4(), pp = v3(); W.veg.group.traverse((m) => { if (!m.isInstancedMesh || m.material.side === THREE.DoubleSide) return; if (!m.boundingSphere) m.computeBoundingSphere(); const bs = m.boundingSphere; if (Math.hypot(bs.center.x - o.x, bs.center.z - o.z) > bs.radius + 2) return; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M0); pp.setFromMatrixPosition(M0); if (Math.abs(pp.x - o.x) < 0.15 && Math.abs(pp.z - o.z) < 0.15) inst.push({ mesh: m, i: i, M0: M0.clone() }); } }); }
    const dir = new THREE.Vector3(vp.x, 0, vp.z); if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0); dir.normalize();
    this.faelle.push({ inst: inst, base: new THREE.Vector3(o.x, o.y0, o.z), axis: new THREE.Vector3(dir.z, 0, -dir.x), t0: this.F.simT, a: 0 });
    this.fx.blaetter(new THREE.Vector3(o.x, o.y0 + o.h * 0.6, o.z), vp.clone().multiplyScalar(0.3), 40); this.fx.staub(new THREE.Vector3(o.x, o.y0 + 1, o.z), vp.clone().multiplyScalar(0.1), 3);
    this.knall(0.35, false, 0.7);
  }
  baeumeStellen(tt) {
    const M = this.tmp.bm || (this.tmp.bm = new THREE.Matrix4()), R = this.tmp.br || (this.tmp.br = new THREE.Matrix4()), Tm = this.tmp.bt || (this.tmp.bt = new THREE.Matrix4());
    this.faelle.forEach((A) => {
      const u = Math.max(0, tt - A.t0), a = tt < A.t0 ? 0 : Math.min(1.42, 0.9 * u * u + 0.15 * u); if (Math.abs(a - A.a) < 1e-4) return; A.a = a;
      R.makeRotationAxis(A.axis, a); Tm.makeTranslation(A.base.x, A.base.y, A.base.z); M.multiplyMatrices(Tm, R); Tm.makeTranslation(-A.base.x, -A.base.y, -A.base.z); M.multiply(Tm);
      A.inst.forEach((I) => { const N2 = this.tmp.bn || (this.tmp.bn = new THREE.Matrix4()); N2.multiplyMatrices(M, I.M0); I.mesh.setMatrixAt(I.i, N2); I.mesh.instanceMatrix.needsUpdate = true; });
    });
  }
  /* Gras entlang der Bodenspuren entfernen (Gras wird zu Erde) */
  grasWeg() {
    const Q = this.grasQ; if (!Q.length) return; const pts = Q.splice(0, Q.length), W = this.F.world; pts.forEach((q) => { q[3] = this.F.simT; this.grasP.push(q); }); if (W.veg && W.veg.decke) W.veg.decke.spuren(pts);
    const scan = (grp) => grp.traverse((m) => this.grasScan(m, pts));
    if (W.veg) { scan(W.veg.group); if (W.veg.proc && W.veg.proc.group && W.veg.proc.group.parent !== W.veg.group) scan(W.veg.proc.group); }
    this.grasStellen(this.F.simT);
  }
  /* Halme eines Gras-Netzes, die auf einer Spur stehen, mit der Zeit der Spur merken */
  grasScan(m, pts) {
      const M0 = this.tmp.gm || (this.tmp.gm = new THREE.Matrix4()), pp = this.tmp.gpp || (this.tmp.gpp = v3());
      if (!m.isInstancedMesh || m.material.side !== THREE.DoubleSide || m.userData.bund || m.userData.bu) return; if (!m.boundingSphere) m.computeBoundingSphere(); const bs = m.boundingSphere;
      const near = pts.filter((q) => Math.hypot(bs.center.x - q[0], bs.center.z - q[1]) < bs.radius + q[2]); if (!near.length) return; let ch = false;
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M0); if (M0.elements[0] === 0 && M0.elements[5] === 0) continue; pp.setFromMatrixPosition(M0); for (const q of near) { if ((pp.x - q[0]) ** 2 + (pp.z - q[1]) ** 2 < q[2] * q[2]) { this.gras.push({ mesh: m, i: i, M0: M0.clone(), t: q[3], w: false }); break; } } }
  }
  /* Gras zur Zeit tt: weg, wo die Spur schon da ist, sonst wieder da (Replay) */
  grasStellen(tt) {
    const V = this.F.world.veg; if (V && V.decke) V.decke.stellen(tt);
    const Z = this.tmp.gz0 || (this.tmp.gz0 = new THREE.Matrix4().makeScale(0, 0, 0));
    for (const g of this.gras) { const w = g.t <= tt; if (w === g.w) continue; g.w = w; g.mesh.setMatrixAt(g.i, w ? Z : g.M0); g.mesh.instanceMatrix.needsUpdate = true; }
  }
  /* Neu erzeugte Pflanzen-Kachel (z. B. wenn das Replay weit weg beginnt und zur Unfallstelle zurückkommt): Bäume wieder umlegen, Gras auf den Spuren weg */
  neueKachel(c) {
    const tt = this.rpT != null ? this.rpT : this.F.simT;
    if (c.trees && this.faelle.length) this.faelle.forEach((A) => {
      if (Math.abs(A.base.x - c.x) > c.h + 1 || Math.abs(A.base.z - c.z) > c.h + 1) return; const Tr = c.trees;
      for (let i = 0; i < Tr.length; i += 6) if (Math.abs(Tr[i + 1] - A.base.x) < 0.05 && Math.abs(Tr[i + 3] - A.base.z) < 0.05 && c.tm[Tr[i]]) { const M0 = new THREE.Matrix4(); c.tm[Tr[i]].getMatrixAt(Tr[i + 5], M0); A.inst = A.inst.filter((I) => I.mesh.parent); A.inst.push({ mesh: c.tm[Tr[i]], i: Tr[i + 5], M0: M0 }); A.a = -1; }
    });
    if ((c.kind === 1 || c.kind === 3) && this.grasP.length) {
      const pts = this.grasP.filter((q) => Math.abs(q[0] - c.x) < c.h + 4 && Math.abs(q[1] - c.z) < c.h + 4); if (!pts.length) return;
      this.gras = this.gras.filter((g) => g.mesh.parent); c.meshes.forEach((m) => this.grasScan(m, pts)); this.grasStellen(tt);
    }
  }
  // ================= Trümmer =================
  truemmerVorbereiten(D, dt) {
    const W = this.F.world, T = this.tmp, g = W.ground(D.pos.x, D.pos.z, T.dg || (T.dg = {}), D.pos.y), R = D.pts.reduce((q, pt) => Math.max(q, pt.p0.distanceTo(D.c)), 1);
    D.nah = D.pos.y - g.h < R + D.v.length() * dt * 2 + 3;
    if (D.rW == null) D.rW = R; D.nassOk = this.wp.da || this.wp.wy > -1e8 ? this.wp.hatWasser(D.pos.x, D.pos.z) : false; if (D.nassOk) this.wp.y0 = this.wp.wy;
    if (!D.nah) return;
    D.pts.forEach((pt) => { const Pw = pt.wp.copy(pt.p0).add(pt.D).sub(D.c).applyQuaternion(D.q).add(D.pos), gg = W.ground(Pw.x, Pw.z, T.dp || (T.dp = {}), Pw.y + 2); pt.gh = gg.h; pt.gn.copy(gg.n || T.up || (T.up = new THREE.Vector3(0, 1, 0))); pt.gk = gg.kind || "terrain"; pt.FnF = 0; }); D.erde = D.pts[0].gk === "terrain";
  }
  truemmerSchritt(D, h) {
    const T = this.tmp, Fv = (T.dF || (T.dF = v3())).set(0, -D.m * G, 0), tq = (T.dT || (T.dT = v3())).set(0, 0, 0), wW = (T.dw || (T.dw = v3())).copy(D.w).applyQuaternion(D.q);
    const sp = D.v.length(), Aref = Math.max(1, (D.I[0] + D.I[1] + D.I[2]) / D.m * 0.8); Fv.addScaledVector(D.v, -0.6 * Aref * sp);
    let n = 0;
    if (D.nah) for (const pt of D.pts) {
      const Pw = pt.wp.copy(pt.p0).add(pt.D).sub(D.c).applyQuaternion(D.q).add(D.pos), pen = (pt.gh - Pw.y) * pt.gn.y; if (pen <= 0) continue;
      const r = pt.r.copy(Pw).sub(D.pos), vp = pt.vp.crossVectors(wW, r).add(D.v), vn = -vp.dot(pt.gn), Fn = Math.max(0, D.m * (KD * Math.min(pen, 0.4) * (vn < 0 ? 0.3 : 1) + CD * Math.max(0, vn)) / Math.max(1, D.pts.length / 6));
      if (vn > 9 && this.set.an) { const nb = (T.dnb || (T.dnb = v3())).copy(pt.gn).applyQuaternion((T.dqi || (T.dqi = new THREE.Quaternion())).copy(D.q).invert()); pt.D.addScaledVector(nb, Math.min(0.1, (vn - 9) * 0.004)); if (pt.D.length() > pt.T.A.dmax) pt.D.setLength(pt.T.A.dmax); pt.T.dDirty = true; }
      const vt = (T.dvt || (T.dvt = v3())).copy(vp).addScaledVector(pt.gn, -vp.dot(pt.gn)), vl = vt.length(), mu = pt.gk === "terrain" ? 1.15 : 0.7;   /* v0.37: Trümmer kommen schnell zum Stehen */
      const Fc = (T.dFc || (T.dFc = v3())).copy(pt.gn).multiplyScalar(Fn); if (vl > 1e-4) Fc.addScaledVector(vt, -mu * Fn * Math.min(1, vl / 0.3) / vl);
      Fv.add(Fc); tq.add((T.dcr || (T.dcr = v3())).crossVectors(r, Fc)); pt.FnF = Math.max(pt.FnF, Fn); pt.vt = vl; pt.ob = null; n++;
    }
    if (D.nassOk) this.wp.truemmer(D, Fv, tq, wW, h);
    D.v.addScaledVector(Fv, h / D.m); D.pos.addScaledVector(D.v, h);
    const qi = (T.dqi2 || (T.dqi2 = new THREE.Quaternion())).copy(D.q).invert(), tb = tq.applyQuaternion(qi);
    D.w.x += tb.x / D.I[0] * h; D.w.y += tb.y / D.I[1] * h; D.w.z += tb.z / D.I[2] * h; D.w.multiplyScalar(Math.exp(-h * (n ? 2.2 : 0.15))); if (n && D.erde) { const e = Math.exp(-h * 0.7); D.v.x *= e; D.v.z *= e; }
    const ang = D.w.length() * h; if (ang > 1e-9) { const dq = (T.ddq || (T.ddq = new THREE.Quaternion())).setFromAxisAngle((T.dax || (T.dax = v3())).copy(D.w).normalize(), ang); D.q.multiply(dq).normalize(); }
    D.kontakt = n;
  }
  truemmerUpdate(dt) {
    const T = this.tmp, F = this.F;
    for (const D of this.truemmer) {
      if (D.schlaf) continue; const nS = 4, h = Math.min(dt, 0.05) / nS;
      for (let i = 0; i < nS; i++) this.truemmerSchritt(D, h);
      D.root.quaternion.copy(D.q); D.root.position.copy(D.c).applyQuaternion(D.q).multiplyScalar(-1).add(D.pos);
      /* Belastung (g) im Trümmerteil, Ruhe erkennen */
      const a = (T.da || (T.da = v3())).copy(D.v).sub(D.vPrev).multiplyScalar(1 / Math.max(1e-3, dt)); a.y += G; D.vPrev.copy(D.v); D.gS += (a.length() / G - D.gS) * Math.min(1, dt / 0.15);
      D.S.forEach((Y) => { if (Y.art === "rumpf") Y.gPeak = Math.max(Y.gPeak, D.gS); });
      if (D.v.length() < 0.3 && D.w.length() < 0.35 && (D.kontakt || (D.nass && F.simT - D.t0 > 90))) { D.ruhe += dt; if (D.ruhe > 1.2) { D.schlaf = true; D.v.set(0, 0, 0); D.w.set(0, 0, 0); } } else D.ruhe = 0;
      this.kontaktFx(D.pts, D.v, dt, D.m);
    }
  }
  // ================= Effekte der Kontakte (Funken, Dreck, Spuren, Geräusch) =================
  kontaktFx(pts, vBody, dt, mRef) {
    const F = this.F, T = this.tmp, tt = F.simT;
    for (const pt of pts) {
      if (!pt.FnF || pt.FnF <= 0 || (!pt.ob && pt.gh < this.wp.wy - 0.3)) { pt.letzt = null; continue; }   /* unter Wasser: kein Staub, keine Funken */
      const P = pt.wp, k = clamp(pt.FnF / (Math.max(1, mRef) * G) * 4, 0, 1), sp = pt.vt || 0, gk = pt.ob ? "ob" : pt.gk;
      if (sp > 3 && !pt.ob) {
        const gy = pt.gh, Pg = (T.kg || (T.kg = v3())).set(P.x, gy + 0.05, P.z);
        if (gk === "terrain") { if (Math.random() < dt * 25 * (0.3 + k)) this.fx.dreck(Pg, vBody, 2 + Math.round(4 * k)); this.dreckT = 0.3; this.rumpel = (this.rumpel || 0) + k * Math.min(1, sp / 15); }
        else { this.fx.funken(Pg, vBody, Math.round(dt * 400 * (0.2 + k) * Math.min(1, sp / 20))); this.funkenT = 0.3; this.kratz = (this.kratz || 0) + k * Math.min(1, sp / 20); }
        if (pt.letzt) { const d = Math.hypot(Pg.x - pt.letzt.x, Pg.z - pt.letzt.z); if (d > 0.7) { this.fx.spur(pt.letzt, Pg, pt.T.A.bw, gk === "terrain" ? "erde" : "kratzer", tt); if (gk === "terrain") this.grasQ.push([Pg.x, Pg.z, pt.T.A.bw * 0.6 + 0.4]); pt.letzt.copy(Pg); } }
        else pt.letzt = Pg.clone();
      } else if (pt.ob && sp > 5 && pt.ob.typ === "box" && Math.random() < dt * 8) this.fx.staub(P, vBody, 2);
      if (!(sp > 3)) pt.letzt = null;
    }
  }
  // ================= pro Bild nach der Physik =================
  update(dt) {
    const F = this.F, T = this.tmp, tt = F.simT; if (dt <= 0) return; this.fx.zeit = tt;
    this.truemmerUpdate(dt);
    this.kontaktFx(this.akt || [], F.v, dt, F.masse); this.wp.tick(dt);
    if (this.kroneT > 0 && this.kroneP) { this.fx.blaetter(this.kroneP, F.v.clone().multiplyScalar(0.25), Math.ceil(this.kroneT * 200)); this.kroneT = 0; }
    this.funkenT = Math.max(0, (this.funkenT || 0) - dt); this.dreckT = Math.max(0, (this.dreckT || 0) - dt);
    // Belastung (g) am Flugzeug
    if (this.rissCd > 0) this.rissCd -= dt; if (this.bumm && (this.bumm.t -= dt) <= 0) { const k = this.bumm.k; this.bumm = null; const FT = this.wseg[1].concat(this.wseg[-1]).filter((X) => !X.weg && X.k === 0); this.explosion(FT.length ? FT[(Math.random() * FT.length) | 0] : this.root, k); }
    if (this.sb.an) this.vPrev = null; else if (this.vPrev) { const a = (T.ga || (T.ga = v3())).copy(F.v).sub(this.vPrev).multiplyScalar(1 / dt); a.y += G; this.gS += (a.length() / G - this.gS) * Math.min(1, dt / 0.15); }   /* über ~0,15 s gemittelt (kurze Stöße der Kontakt-Federn zählen kaum, wie beim Menschen) */ (this.vPrev || (this.vPrev = v3())).copy(F.v);
    if (!this.sb.an && !this.wp.weg && (this.unfall || F.crashed)) { this.gPeak = Math.max(this.gPeak, this.gS); this.rumpf.forEach((X) => { if (!X.weg) X.gPeak = Math.max(X.gPeak, this.gS); }); }
    this.knallCd = Math.max(0, (this.knallCd || 0) - dt); if (this.knallW && !this.knallCd) { this.knall(this.knallW, false, 1); this.knallCd = 0.3; } this.knallW = 0;
    // Triebwerk schleift → Brand
    this.tw.forEach((X) => { if (X && !X.weg && X.hp < 0.45 && !X.feuer && F.z && F.z.tw[X.k] > 0) { X.feuer = this.fx.quelle({ an: X.tr, lp: X.joint, art: "feuer", k: 0.5, r: 1, life: 50, t0: tt, tZ: tt }); this.feuerJe = true; F.z.tw[X.k] = 0; F.toast(fmt(t("scFireMsg"), { n: this.nameVon(X) })); } });
    if (this.unfall && !this.sb.an && !this.zerstoert && this.gS > 24 && F.fuel > F.d.tank * 0.1 && !this.explN) this.explosion(this.root, clamp(F.fuel / F.d.tank, 0.4, 1));
    this.brand(dt);
    this.fx.update(dt, (q, o) => F.wind.at(q, 2, o), F.eng.camera);
    this.baeumeStellen(tt); this.fx.schrott(tt);
    this.grasT = (this.grasT || 0) + dt; if (this.grasT > 0.3) { this.grasT = 0; this.grasWeg(); }
    this.dellen(false);
    // Geräusch
    const A = F.abstand(); this.fx.ton.set(this.kratz || 0, 1, this.rumpel || 0, (this.fx.feuerSumme || 0) * 0.6, A.k, F.sndAn && !F.paused); this.fx.ton.wasser(this.wasserL || 0, A.k, F.sndAn && !F.paused); if (this.kratz || this.rumpel || this.wasserL) this.rec.g.push([tt, this.kratz || 0, this.rumpel || 0, this.wasserL || 0]); this.kratz = 0; this.rumpel = 0;
    // Stillstand, Evakuierung, Opfer
    const still = this.sb.an ? !this.sb.wach || this.rumpf.every((X) => X.weg || X.sruhe) : F.v.length() < (this.wp.n ? 0.9 : 0.6) && F.w.length() < 0.15 && (!F.air || F.crashed);
    if (still) this.haltT += dt; else this.haltT = 0;
    if (!this.halt && this.haltT > 1.5 && (this.unfall || F.crashed)) {
      if (F.crashed || this.ernst()) { this.halt = true; this.evT = 0; } else { this.unfall = false; this.gPeak = 0; this.rumpf.forEach((X) => { X.gPeak = 0; X.vnMax = 0; }); }   /* v0.61: nur gestreift */
    }
    if (this.sb.an) this.stand();
    this.opfer(dt);
    if ((this.uiT = (this.uiT || 0) + dt) > 0.25) { this.uiT = 0; this.bericht(); }
    // Aufnahme fürs Replay (30 Hz, nur wenn es Trümmer gibt)
    if (this.truemmer.length && tt - this.recT >= 1 / 30 - 1e-4) {
      this.recT = tt; const a = new Float32Array(this.truemmer.length * 7); this.truemmer.forEach((D, i) => { const o = i * 7, r = D.root; a[o] = r.position.x; a[o + 1] = r.position.y; a[o + 2] = r.position.z; a[o + 3] = r.quaternion.x; a[o + 4] = r.quaternion.y; a[o + 5] = r.quaternion.z; a[o + 6] = r.quaternion.w; });
      this.rec.t.push(tt); this.rec.d.push(a); if (this.rec.t.length > 9030) { this.rec.t.shift(); this.rec.d.shift(); }
    }
  }
  /* Einflussbereich der Kontaktpunkte im Netz (einmal beim Aufbau): je Punkt die Netz-Punkte im Dellen-Radius mit Gewicht */
  dellenVorbereiten() {
    const cg = this.F.M.cg;
    this.teile.forEach((X) => {
      const R = X.A.r, R2 = R * R; X.dU = [];
      X.geos.forEach((G2, gi) => {
        const O = G2.o, mo = G2.m ? [G2.m.position.x + cg[0], G2.m.position.y + cg[1], G2.m.position.z + cg[2]] : [0, 0, 0], all = new Set();
        X.pts.forEach((pt) => {
          const cx = pt.p0.x + cg[0], cy = pt.p0.y + cg[1], cz = pt.p0.z + cg[2], idx = [], w = [];
          for (let i = 0, v = 0; i < O.length; i += 3, v++) { const d2 = (O[i] + mo[0] - cx) ** 2 + (O[i + 1] + mo[1] - cy) ** 2 + (O[i + 2] + mo[2] - cz) ** 2; if (d2 < R2) { const f = 1 - d2 / R2; idx.push(v); w.push(f * f); all.add(v); } }
          (pt.inf || (pt.inf = []))[gi] = idx.length ? { i: Uint32Array.from(idx), w: Float32Array.from(w) } : null;
        });
        const tri = new Set(); all.forEach((v) => tri.add((v / 3) | 0));
        X.dU[gi] = { v: Uint32Array.from(all), t: Uint32Array.from(tri) };
      });
    });
  }
  /* Dellen ins Netz drücken (gedrosselt): Netz-Punkte im Umkreis des Kontaktpunkts wandern mit, die Dreiecke dort bekommen eckige Normalen (verbeultes Blech) */
  dellen(alle, tt) {
    const now = performance.now();
    this.teile.forEach((X) => {
      if (!X.dDirty || (!alle && now - (X.dT || 0) < 150) || !X.dU) return; X.dDirty = false; X.dT = now; X.dellt = true;
      if (tt == null) X.pts.forEach((pt) => { if (pt.D.distanceToSquared(pt.hd) > 4e-4) { pt.hist.push([this.F.simT, pt.D.x, pt.D.y, pt.D.z]); pt.hd.copy(pt.D); } });
      X.geos.forEach((G2, gi) => {
        const U = X.dU[gi]; if (!U || !U.v.length) return; const P = G2.g.attributes.position.array, O = G2.o, N = G2.g.attributes.normal.array, N0 = G2.n;
        for (let k = 0; k < U.v.length; k++) { const i = U.v[k] * 3; P[i] = O[i]; P[i + 1] = O[i + 1]; P[i + 2] = O[i + 2]; }
        for (let k = 0; k < U.t.length; k++) { const o = U.t[k] * 9; for (let j = 0; j < 9; j++) N[o + j] = N0[o + j]; }
        let any = false;
        X.pts.forEach((pt) => {
          const I = pt.inf && pt.inf[gi]; if (!I) return; const D = tt != null ? this.histBei(pt, tt) : pt.D; if (D.lengthSq() < 1e-5) return; any = true;
          for (let k = 0; k < I.i.length; k++) { const i = I.i[k] * 3, w = I.w[k]; P[i] += D.x * w; P[i + 1] += D.y * w; P[i + 2] += D.z * w; }
        });
        if (any) for (let k = 0; k < U.t.length; k++) {
          const t3 = U.t[k] * 9, ux = P[t3 + 3] - P[t3], uy = P[t3 + 4] - P[t3 + 1], uz = P[t3 + 5] - P[t3 + 2], wx = P[t3 + 6] - P[t3], wy = P[t3 + 7] - P[t3 + 1], wz = P[t3 + 8] - P[t3 + 2];
          if (Math.abs(P[t3] - O[t3]) + Math.abs(P[t3 + 4] - O[t3 + 4]) + Math.abs(P[t3 + 8] - O[t3 + 8]) + Math.abs(P[t3 + 1] - O[t3 + 1]) + Math.abs(P[t3 + 5] - O[t3 + 5]) + Math.abs(P[t3 + 6] - O[t3 + 6]) < 2e-3) continue;
          let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
          for (let j = 0; j < 3; j++) { N[t3 + j * 3] = nx; N[t3 + j * 3 + 1] = ny; N[t3 + j * 3 + 2] = nz; }
        }
        G2.g.attributes.position.needsUpdate = true; G2.g.attributes.normal.needsUpdate = true;
      });
    });
  }
  histBei(pt, tt) { const H = pt.hist, o = this.tmp.hb || (this.tmp.hb = v3()); o.set(0, 0, 0); for (let i = 0; i < H.length && H[i][0] <= tt; i++) o.set(H[i][1], H[i][2], H[i][3]); return o; }
  // ================= Insassen =================
  /* Welche Bauteile hängen noch am größten Stück? (verformbarer Körper) */
  stand() {
    const sb = this.sb; if (sb.bruch === this.standB && this.dGetrennt) return; this.standB = sb.bruch; const H = sb.G[0], S = new Set(); let nR = 0; if (!H) return;
    sb.G.forEach((g) => { if (g.e.filter((e) => sb.E[e].art === "r").length >= 6) nR++; });
    this.teile.forEach((X) => { if (X.weg) return; let n = 0, m = 0; sb.E.forEach((e) => { if (e.T !== X || !e.akt) return; n++; if (e.g === H.id) m++; }); if (n && m < n * 0.5) S.add(X); if (X.art === "rumpf") X.getrennt = X.getrennt || (n > 0 && m < n * 0.5); });
    this.dGetrennt = S; this.nRumpf = nR; if (nR >= 3 && !this.zerstoert) this.zerstoert = this.rumpf.some((X) => X.hp < 0.3);
  }
  /* v0.61: War das wirklich ein Unfall? Ein Flügel oder Triebwerk, das beim Rollen den Asphalt streift, ist keiner. Ernst ist es, wenn ein Teil ab ist, der Rumpf oder ein Teil stark beschädigt ist, jemand schwer verletzt wurde, es brannte, Wasser im Spiel war oder das Fahrwerk nicht draußen ist */
  ernst() {
    const F = this.F, s = this.summe(); return !!(this.zerstoert || this.sb.an || this.feuerJe || this.explN || this.wp.beruehrt || F.gear < 0.98 || s.tot + s.schw > 0 || this.beinWeg.some(Boolean) || this.klemm.some(Boolean) || this.teile.some((X) => X.weg || X.getrennt || X.hp < (X.art === "rumpf" ? 0.85 : 0.5)));
  }
  opfer(dt) {
    if (!this.unfall && !this.F.crashed) return;
    this.rumpf.forEach((X) => {
      const O = X.occ; if (!O || !O.n) return;
      const g = X.gPeak, vn = X.vnMax, hp = clamp(X.hp, 0, 1), sep = X.getrennt ? 1 : 0, ex = X.expl || 0;
      const fT = 1 - (1 - sst(18, 50, g)) * (1 - sst(11, 26, vn)) * (1 - sst(0.5, 0, hp)) * (1 - 0.1 * sep) * (1 - 0.45 * ex);
      const fS = 1 - (1 - sst(7, 22, g)) * (1 - sst(6, 15, vn)) * (1 - sst(0.75, 0.3, hp)) * (1 - 0.25 * sep) * (1 - 0.5 * ex);
      const fL = 1 - (1 - sst(3, 9, g)) * (1 - sst(3, 8, vn)) * (1 - sst(0.93, 0.6, hp)) * (1 - 0.35 * sep);
      const zu = O.raus > 0, tI = zu ? O.tI : Math.max(O.tI || 0, Math.round(O.n * fT)), sI = zu ? O.sI : Math.max(O.sI || 0, Math.round((O.n - tI) * fS)), lI = zu ? O.lI : Math.max(O.lI || 0, Math.round((O.n - tI - sI) * fL));   /* wer schon draußen ist, wird nicht mehr verletzt */
      O.tI = tI; O.sI = sI; O.lI = lI;
      // Evakuierung: wenn das Stück steht (Flugzeug oder ruhendes Trümmerteil)
      const D = X.weg ? this.dOf(X) : null, steht = D ? D.schlaf || D.ruhe > 0.5 : this.halt;
      const lebend = O.n - tI - O.ft, drin = Math.max(0, lebend - O.raus);
      if (steht && drin > 0) { O.ev = (O.ev || 0) + dt; if (O.ev > 4) { const rate = O.n / 90 * (0.35 + 0.65 * hp) * (sep ? 1.25 : 1) * (sI > lebend * 0.5 ? 0.6 : 1); O.fa += rate * dt; const k = Math.floor(O.fa); if (k > 0) { O.fa -= k; O.raus = Math.min(lebend, O.raus + k); } } }
      // Feuer im Rumpf: wer noch drin ist, ist in Gefahr
      if (X.heat > 1 && drin > 0) { O.fx = (O.fx || 0) + drin * 0.02 * Math.min(1.5, X.heat - 0.7) * dt; const k = Math.floor(O.fx); if (k > 0) { O.fx -= k; O.ft += Math.min(k, drin); } }
      { const e = this.wp.ertrinken(X, drin, dt); if (e > 0) { O.fw = (O.fw || 0) + e; const k = Math.floor(O.fw); if (k > 0) { O.fw -= k; O.ft += Math.min(k, drin); } } }   /* v0.39.9: wer im vollgelaufenen Rumpf nicht rechtzeitig herauskommt */
      O.tot = tI + O.ft; O.schw = Math.min(sI, Math.max(0, O.n - O.tot)); O.leicht = Math.min(lI, Math.max(0, O.n - O.tot - O.schw));
    });
  }
  summe() {
    const s = { n: 0, tot: 0, schw: 0, leicht: 0, raus: 0, drin: 0 };
    this.rumpf.forEach((X) => { const O = X.occ; if (!O) return; s.n += O.n; s.tot += O.tot; s.schw += O.schw; s.leicht += O.leicht; s.raus += O.raus; s.drin += Math.max(0, O.n - O.tot - O.raus); });
    s.ok = Math.max(0, s.n - s.tot - s.schw - s.leicht); return s;
  }
  // ================= Unfallbericht =================
  bericht() {
    const F = this.F, B = F.root && F.root.querySelector(".ef-bericht"); if (!B) return;
    if (!this.halt || F.rp) { if (!B.hidden) B.hidden = true; return; }
    const s = this.summe(), fertig = s.drin === 0, fort = (X) => X.weg || !!(this.dGetrennt && this.dGetrennt.has(X)), weg = this.teile.filter((X) => fort(X) && !(X.parent && fort(X.parent))), nR = this.sb.an ? Math.max(0, (this.nRumpf || 1) - 1) : this.rumpf.filter((X) => X.getrennt).length;
    const hull = this.zerstoert ? t("scHull3") : nR ? fmt(t("scHull2"), { n: nR + 1 }) : this.rumpf.some((X) => X.hp < 0.97) ? t("scHull1") : t("scHull0");
    const tit = s.tot >= Math.max(1, s.n * 0.5) ? t("scRep0") : s.tot > 0 ? t("scRep1") : F.crashed || this.zerstoert ? t("scRep3") : this.wp.beruehrt ? t("wsRep") : t("scRep2");
    const row = (a, b, c) => "<div><span>" + a + "</span><b" + (c ? ' class="' + c + '"' : "") + ">" + b + "</b></div>";
    const h = "<h2>" + tit + "</h2><p>" + (fertig ? t("scEvacDone") : t("scEvac")) + (s.tot === 0 && fertig ? " · " + t("scRepSub2") : "") + '</p><div class="ef-bgrid">' +
      row(t("scPax"), zf(s.n) + " <small>(" + zf(this.nPax) + " + " + zf(this.nCrew) + ")</small>") + row(t("scDead"), zf(s.tot), s.tot ? "ef-bred" : "") + row(t("scSevere"), zf(s.schw), s.schw ? "ef-bamb" : "") + row(t("scLight"), zf(s.leicht)) + row(t("scUnhurt"), zf(s.ok)) + row(t("scOut"), zf(s.raus) + " / " + zf(s.n - s.tot)) +
      row(t("scMaxG"), this.gPeak.toFixed(1).replace(".", PR.lang === "en" ? "." : ",") + " g") + row(t("scHull"), hull) + row(t("scFire"), this.kab ? t("scFireCab") : this.feuerJe ? t("scFireYes") : t("scFireNo"), this.kab ? "ef-bred" : "") + (this.wp.beruehrt ? row(t("wsRow"), this.wp.text(), this.wp.sinkt ? "ef-bred" : "") : "") +
      "</div><p>" + t("scLost") + ": " + (weg.length ? weg.map((X) => this.nameVon(X)).join(", ") : t("scNone")) + '</p><div class="ef-bbtn">' + (F.karriere ? '<button data-fp="kweiter" class="ef-pri">' + t("kfEnd") + '</button><span data-kend class="ef-dim"></span></div>' : '<button data-fp="restart" class="ef-pri">' + t("fRestart") + ' (R)</button><button data-fp="anders">' + t("scAnders") + ' (N)</button></div>');
    if (this._bh !== h) { this._bh = h; B.innerHTML = h; } if (B.hidden) B.hidden = false;
  }
  // ================= Teil „Schäden“ im Fenster „Zustand“ (seit v0.56, vorher ein eigenes Fenster) =================
  /* Einstellungen des Schadensmodells (steht einmal im Fuß des Fensters, wird nicht laufend neu geschrieben) */
  einstellHtml() {
    const opt = (v, k, cur) => '<option value="' + v + '"' + (cur === v ? " selected" : "") + ">" + t(k) + "</option>";
    return '<label class="ef-row"><span>' + t("scModel") + '</span><select data-sc="an">' + opt("1", "scOn", this.set.an ? "1" : "0") + opt("0", "scOff", this.set.an ? "1" : "0") + '</select></label><label class="ef-row"><span>' + t("scJam") + '</span><select data-sc="klemm">' + opt("aus", "scJam0", this.set.klemm) + opt("eins", "scJam1", this.set.klemm) + opt("alle", "scJam2", this.set.klemm) + opt("zufall", "scJam3", this.set.klemm) + '</select></label><p class="ef-dim">' + t("scJamHint") + "</p>";
  }
  einstellen(k, v) { const F = this.F; if (k === "an") this.set.an = v === "1"; else { this.set.klemm = v; if (v === "aus" && !F.air) { this.klemm.fill(false); this.klemmFest = false; } } const S = F.app.settings; S.efSchaden = { an: this.set.an, klemm: this.set.klemm }; store.set(KEYS.settings, S); }
  fort(X) { return X.weg || !!(this.dGetrennt && this.dGetrennt.has(X)); }
  kaputt() { return this.teile.filter((X) => this.fort(X) || X.hp < 0.995 || this.klemm[X.leg]); }
  schadenHtml(alle) {
    const bar = (X) => { const weg = this.fort(X), w = weg ? 0 : clamp(X.hp, 0, 1); return '<div class="ef-scl"><span>' + this.nameVon(X) + "</span><i><u style=\"width:" + Math.round(w * 100) + "%;background:" + (weg ? "#E5806F" : w > 0.7 ? "#8DC3A2" : w > 0.35 ? "#E5BF7A" : "#E5806F") + '"></u></i><em>' + (weg ? t("scGone") : this.klemm[X.leg] ? t("scWJam") : Math.round(w * 100) + " %") + "</em></div>"; };
    const K = this.kaputt(), L = alle ? K.concat(this.teile.filter((X) => K.indexOf(X) < 0)) : K, s = this.summe();
    return '<h5 class="ef-zsu">' + t("zsStr") + "</h5>" + (K.length ? "" : '<p class="ef-zsok">' + t("zsHeil") + "</p>") + (L.length ? '<div class="ef-scstat">' + L.map(bar).join("") + "</div>" : "") + '<button class="ef-zsalle" data-fp="zsalle">' + (alle ? t("zsWen") : t("zsAlle").replace("{n}", this.teile.length)) + "</button>" + (s.tot + s.schw ? '<div class="ef-scl ef-scpax"><span>' + t("scPax") + "</span><em>" + zf(s.n) + " · " + t("scDead") + " " + zf(s.tot) + " · " + t("scSevere") + " " + zf(s.schw) + "</em></div>" : "");
  }
  warnungen(W) {
    const F = this.F; if (this.klemm.some(Boolean) && F.gearL > 0.5) W.push("<b class='ef-wred'>" + t("scWJam") + "</b>");
    if (this.fx.quellen.some((Q) => Q.tZ != null && Q.t < Q.life && Q.an && this.teile.some((X) => !X.weg && X.tr === Q.an))) W.push("<b class='ef-wred'>" + t("scWFire") + "</b>");
    this.wp.warnungen(W);
    if (this.teile.some((X) => X.weg && X.art !== "bein") && !F.crashed) W.push("<b class='ef-wamber'>" + t("scWStruct") + "</b>");
  }
  // ================= Replay =================
  /* Zustand zur Replay-Zeit tt zeigen (v0.36): vor dem Bruch hängt jedes Teil am Flugzeug, danach am Trümmerteil aus der Aufnahme.
     Dazu Dellen, Fahrwerk, Feuer, Funken, Staub, Spuren, Gras, Bäume und Geräusche von damals. */
  replay(tt, adv, sprung) {
    const F = this.F, grp = F.P.group, R = this.rec, fx = this.fx, fl = F.P.flex; this.rpT = tt; fx.zeit = null;
    if (fl && this.flexAus && !this.flexSnap) this.flexSnap = Array.from(fl.uni.def.value);   /* Biegung im Moment des Bruchs */
    this.anbauen(tt); this.sb.replay(tt); fx.schrott(tt);
    let k = -1; if (R.t.length && tt >= R.t[0]) { let lo = 0, hi = R.t.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.t[m] <= tt) lo = m; else hi = m; } k = lo; }
    const qa = this.tmp.rqa || (this.tmp.rqa = new THREE.Quaternion()), qb = this.tmp.rqb || (this.tmp.rqb = new THREE.Quaternion());
    this.truemmer.forEach((D, i) => {
      D.root.visible = tt >= D.t0; if (!D.root.visible) return; const o = i * 7, hat = (n) => n >= 0 && n < R.d.length && R.d[n].length >= o + 7;
      let A = D.r0, oa = 0, ta = D.t0; if (hat(k)) { A = R.d[k]; oa = o; ta = R.t[k]; }
      const B = hat(k + 1) ? R.d[k + 1] : null, f = B ? clamp((tt - ta) / Math.max(1e-4, R.t[k + 1] - ta), 0, 1) : 0, P = D.root.position;
      P.set(A[oa], A[oa + 1], A[oa + 2]); qa.set(A[oa + 3], A[oa + 4], A[oa + 5], A[oa + 6]);
      if (B) { P.x += (B[o] - P.x) * f; P.y += (B[o + 1] - P.y) * f; P.z += (B[o + 2] - P.z) * f; qa.slerp(qb.set(B[o + 3], B[o + 4], B[o + 5], B[o + 6]), f); }
      D.root.quaternion.copy(qa);
    });
    this.teile.forEach((X) => { let hk = 0; X.pts.forEach((pt) => { for (let i = 0; i < pt.hist.length && pt.hist[i][0] <= tt; i++) hk++; }); if (hk !== X.rpHk) { X.rpHk = hk; X.dDirty = true; } });
    this.dellen(true, tt);
    if (this.flexSteht() && this.flexSnap) this.flexSetzen();
    fx.spuren.bis(tt); fx.wasserStand(this.wp.wy, tt); this.baeumeStellen(tt); this.grasStellen(tt);
    const wind = (q, o) => F.wind.at(q, 2, o), cam = F.eng.camera;
    if (sprung) {   /* nach einem Sprung: Feuer und Rauch der letzten 3 s vorrechnen, damit es auch im Standbild brennt */
      fx.flamme.clear(); fx.rauch.clear(); fx.tropfen.clear(); fx.nebel.clear(); fx.blitz = 0; if (fx.log.length && adv >= 0) fx.vorspulen(tt, wind(F.p, this.tmp.vsw || (this.tmp.vsw = v3())));
      F.P.group.position.copy(F.p); F.P.group.quaternion.copy(F.q);
      if (fx.quellen.some((Q) => tt >= Q.t0 && tt < Q.t0 + Q.life)) for (let i = 25; i > 0; i--) fx.update(0.12, wind, cam, tt - i * 0.12);
    } else if (adv > 0) {
      fx.abspielen(tt - adv, tt); R.k.forEach((e) => { if (e[0] > tt - adv && e[0] <= tt) this.knall(e[1], e[2], e[3]); });
    }
    fx.update(adv, wind, cam, tt);
    let g = null; if (adv > 0 && R.g.length && tt >= R.g[0][0]) { let lo = 0, hi = R.g.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.g[m][0] <= tt) lo = m; else hi = m; } if (tt - R.g[lo][0] < 0.1) g = R.g[lo]; }
    fx.ton.set(g ? g[1] : 0, 1, g ? g[2] : 0, adv > 0 ? (fx.feuerSumme || 0) * 0.6 : 0, F.abstand().k, F.sndAn); fx.ton.wasser(g ? g[3] || 0 : 0, F.abstand().k, F.sndAn);
    const B = F.root && F.root.querySelector(".ef-bericht"); if (B) B.hidden = true;
  }
  /* Jedes Teil dorthin hängen, wo es zur Zeit tt war. Geprüft wird, wo es wirklich hängt (v0.35 verließ sich auf einen Merker und ließ das Flugzeug zerstört) */
  anbauen(tt) { const grp = this.F.P.group; this.teile.forEach((X) => { const D = X.tBruch != null && X.tBruch <= tt ? this.dOf(X) : null, z = D ? D.root : grp; if (X.tr.parent !== z) z.add(X.tr); }); if (this.F.ul) this.F.ul.anbauen(tt); }
  flexSetzen() { const fl = this.F.P.flex, V = fl.uni.def.value; for (let i = 0; i < V.length; i++) V[i] = this.flexSnap[i]; fl.stellen(); }
  replayEnde() {
    this.rpT = null; this.fx.zeit = this.F.simT; this.anbauen(Infinity); this.sb.replayEnde();
    this.truemmer.forEach((D) => { D.root.visible = true; D.root.quaternion.copy(D.q); D.root.position.copy(D.c).applyQuaternion(D.q).multiplyScalar(-1).add(D.pos); });
    this.teile.forEach((X) => { X.rpHk = -1; if (X.dellt) X.dDirty = true; }); this.dellen(true); if (this.flexSnap) this.flexSetzen();
    this.fx.spuren.bis(Infinity); this.baeumeStellen(this.F.simT); this.grasStellen(Infinity); this.fx.flamme.clear(); this.fx.rauch.clear(); this.fx.tropfen.clear(); this.fx.nebel.clear(); this.stumm();
  }
  stumm() { this.fx.ton.set(0, 0, 0, 0, 0, false); this.fx.ton.wasser(0, 0, false); }
  dispose() { if (this.F.world.veg) { this.F.world.veg.onCell = null; if (this.F.world.veg.decke) this.F.world.veg.decke.spurenWeg(); } this.sb.dispose(); this.fx.dispose(); this.truemmer.forEach((D) => { if (D.root.parent) D.root.parent.remove(D.root); }); this.faelle.forEach((A) => A.inst.forEach((I) => { I.mesh.setMatrixAt(I.i, I.M0); I.mesh.instanceMatrix.needsUpdate = true; })); this.gras.forEach((g) => { g.mesh.setMatrixAt(g.i, g.M0); g.mesh.instanceMatrix.needsUpdate = true; }); }
}
