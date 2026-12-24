// ===== klappen.js · Klappen und Luftbremsen am Flügel (seit Euro Flight Simulator v0.22) =====
// Teile sitzen in m.parts: { n: Name, t: "flap" | "brake", p, f: Netz wie der Flügel (nur die linke Hälfte, rechts gespiegelt),
//   ax: { zi, zo, yi, yo }: Drehachse von innen (kleinster x) nach außen (größter x), z = vor/zurück, y = Höhe (Modellkoordinaten),
//   ar: wie ax, aber als Anteile (0…1) des Teil-Kastens (seit v0.22.1): gesetzt = Achse ist festgelegt und wandert mit, wenn das Teil bewegt oder skaliert wird,
//   a: [Winkel in ° je Raststufe], s: [Verschiebung nach hinten in m je Raststufe] (seit v0.22.1: Fowler-Klappen fahren beim Ausfahren nach hinten) }
// Klappe: Stufen 0, 1, 2, 3, F (wie der Klappenhebel), positiver Winkel = Hinterkante nach unten.
// Luftbremse: Stufen RET, ½, FULL (wie der Luftbremsen-Hebel), positiver Winkel = Hinterkante nach oben.
// Seit v0.29 Steuerklappen: "ail" Querruder (Flügel, Rollen: links und rechts gegenläufig) und "elev" Höhenruder (Höhenleitwerk, Nicken: beide gleich).
//   a = [Ausschlag nach oben in °, Ausschlag nach unten in °] (Hinterkante); Steuerwert −1 … +1 (+ = Hinterkante nach unten). Höhenruder biegen nicht mit dem Flügel.
// Seit v0.38 Seitenruder "rud" (Seitenleitwerk, Gieren): die Achse steht senkrecht, inneres Ende = unten, äußeres = oben (x: 0 = Mitte des Flugzeugs).
//   a = [Ausschlag nach links in °, nach rechts in °] (Hinterkante); Steuerwert + = nach rechts (Nase rechts). Beide Hälften drehen zur gleichen Seite.
// Seit v0.39.4 Taileron "tail" (Höhenleitwerk, Nicken UND Rollen): links und rechts drehen beim Nicken gleich, beim Rollen gegenläufig.
//   a wie beim Höhenruder, mx = Roll-Anteil in % (Ausschlag beim vollen Rollen), ganz = aus dem Höhenleitwerk herausgeschnitten (ganzes Leitwerk dreht, Achse bei 45 % der Tiefe).
// Seit v0.39.5 Flaptrack "track" (Verkleidung der Klappenschiene): hat keine eigene Achse. Seit v0.41 wie „Parent“ in Blender: kl = Kennung der Klappe (pt.id), an der es klebt; ohne kl fest am Flügel.
//   Verbunden bleibt es bei eingefahrener Klappe genau, wo es ist, und macht ab da jede Bewegung der Klappe starr mit (Winkel und Verschiebung). Es bricht auch mit ihr ab.
// Seit v0.44 Rumpfteil "body": fester Körper am Rumpf (Verkleidung, Fahrwerkswanne, Sonde …), einzeln wählbar, ohne Achse. Im Spiel gehört es zum Rumpf (planemesh.js rumpfGanz).
// Seit v0.44 Parents: pa = Elternteil ("body" | "wing" | "htail" | "vtail" | Kennung eines anderen Teils | "-" = keins), ohne pa gilt der Standard der Art (elternStd). Nur der Editor nutzt das.
// Seit v0.45 Fahrwerksklappe "luke": siehe luken.js. Der Steuerwert ist der Öffnungs-Stand 0…1.
// Die Drehung läuft im Vertex-Shader (Uniforms je Teil), folgt außerdem der Flügelbiegung (wingflex.js), wenn der Flügel Biegepunkte hat.
import * as THREE from "three";
import { FLEX_N } from "ef/wingflex.js";

const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const STUFEN = { flap: [0, 0.25, 0.5, 0.75, 1], brake: [0, 0.5, 1] };
export const STUFEN_TXT = { flap: ["0", "1", "2", "3", "F"], brake: ["RET", "½", "FULL"] };
export const WINKEL_DEF = { flap: [0, 5, 15, 25, 35], brake: [0, 20, 45], ail: [20, 15], elev: [25, 20], tail: [20, 15], rud: [25, 25], track: [], body: [], luke: [] };
export const WINKEL_MAX = { flap: [-20, 70], brake: [-10, 80], ail: [0, 45], elev: [0, 45], tail: [0, 45], rud: [0, 45], track: [0, 0], body: [0, 0], luke: [0, 0] };
export const TYPEN = ["flap", "brake", "ail", "elev", "tail", "rud", "track", "body", "luke"];
export const istSteuer = (pt) => pt && (pt.t === "ail" || pt.t === "elev" || pt.t === "tail" || pt.t === "rud");
/* Biegt sich das Teil mit dem Flügel? (Höhen- und Seitenruder sitzen am Leitwerk) */
export const amFluegel = (pt) => pt.t !== "elev" && pt.t !== "tail" && pt.t !== "rud" && pt.t !== "body" && (pt.t !== "luke" || pt.pa === "wing");
export const TEIL_NAME = { flap: "Klappe", brake: "Airbrake", ail: "Querruder", elev: "Höhenruder", tail: "Taileron", rud: "Seitenruder", track: "Flaptrack", body: "Rumpfteil", luke: "Fahrwerksklappe" };
export const MIX_DEF = 50;   /* Roll-Anteil der Tailerons in % */

export const teile = (m) => (m && Array.isArray(m.parts) ? m.parts : []);
/* Klappe, an der ein Flaptrack hängt (v0.39.5), oder null = fest am Flügel */
export const klappeVon = (m, pt) => (pt && pt.t === "track" && pt.kl && teile(m).find((q) => q.t === "flap" && q.id === pt.kl)) || null;
/* Flaptrack an eine Klappe binden (null = fest); die Klappe bekommt dabei ihre Kennung */
export function binden(m, pt, q) { if (!q) { delete pt.kl; return; } if (!q.id) kennung(m, q); pt.kl = q.id; }
/* Kennung eines Teils (für Flaptracks und Parents), wird bei Bedarf vergeben */
export function kennung(m, q) { if (!q.id) { const v = new Set(); teile(m).forEach((x) => { v.add(x.id); v.add(x.kl); v.add(x.pa); }); (m.engPa || []).forEach((x) => v.add(x)); let n = 1; while (v.has("k" + n)) n++; q.id = "k" + n; } return q.id; }
// ---------- Parents (v0.44) ----------
export const HAUPT = ["body", "wing", "htail", "vtail"];
export const elternStd = (pt) => (pt.t === "elev" || pt.t === "tail" ? "htail" : pt.t === "rud" ? "vtail" : pt.t === "body" || pt.t === "luke" ? "body" : "wing");
/* Elternteil eines beweglichen Teils: "body" … "vtail", ein anderes Teil (Objekt) oder null */
export function eltern(m, pt) {
  if (pt.t === "track" && pt.kl) { const k = klappeVon(m, pt); if (k) return k; }
  const p = pt.pa; if (p === "-") return null; if (!p) return elternStd(pt); if (HAUPT.indexOf(p) >= 0) return p; const q = teile(m).find((x) => x.id === p && x !== pt); return q || elternStd(pt);
}
/* Elternteil eines Triebwerks: ohne Angabe der Flügel, wenn es unter/vor ihm sitzt, sonst der Rumpf (Hecktriebwerke) */
export function engEltern(m, i) { const p = (m.engPa || [])[i]; if (p === "-") return null; if (p) return HAUPT.indexOf(p) >= 0 ? p : teile(m).find((x) => x.id === p) || "wing"; const e = (m.engs || [])[i]; if (!e) return null; const b = teilBox(m.wing), c = b.z1 - b.z0; return e[0] > 0.05 && e[2] > b.z0 - 0.25 * c && e[2] < b.z1 + 0.6 * c + 2 ? "wing" : "body"; }
/* Alles, was sich mit einem Teil mitbewegt (auch über mehrere Stufen): { parts: [Teil …], engs: [Nummer …] }. x = "wing" … oder ein Teil */
export function kinder(m, x) {
  const P = [], E = [], sicher = new Set([x]), gehe = (v) => { teile(m).forEach((q) => { if (!sicher.has(q) && eltern(m, q) === v) { sicher.add(q); P.push(q); gehe(q); } }); (m.engs || []).forEach((_, i) => { if (E.indexOf(i) < 0 && engEltern(m, i) === v) E.push(i); }); }; gehe(x); return { parts: P, engs: E };
}
/* Würde v als Elternteil von pt einen Kreis ergeben? */
export const kreis = (m, pt, v) => v === pt || kinder(m, pt).parts.indexOf(v) >= 0;
export function teilX(pt) { let a = 1e9, b = -1e9; pt.p.forEach((q) => { a = Math.min(a, q[0]); b = Math.max(b, q[0]); }); return [Math.max(0, a), Math.max(a + 0.05, b)]; }
/* Achse als zwei Punkte (links); inneres Ende bei kleinstem x des Teils, äußeres bei größtem x */
export function teilBox(pt) { let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; pt.p.forEach((q) => { z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); return { z0: z0, z1: z1, y0: y0, y1: y1 }; }
/* Achse festlegen: absolute Werte in Anteile des Kastens umrechnen, damit sie beim Verschieben des Teils mitgeht */
export function achseFest(pt) {
  const A = pt.ax || achseAuto(pt), b = teilBox(pt), dz = Math.max(1e-3, b.z1 - b.z0), dy = Math.max(1e-3, b.y1 - b.y0);
  pt.ar = { zi: (A.zi - b.z0) / dz, zo: (A.zo - b.z0) / dz, yi: (A.yi - b.y0) / dy, yo: (A.yo - b.y0) / dy };
  if (A.xi != null || A.xo != null) { const x = teilX(pt), dx = Math.max(1e-3, x[1] - x[0]); pt.ar.xi = ((A.xi != null ? A.xi : x[0]) - x[0]) / dx; pt.ar.xo = ((A.xo != null ? A.xo : x[1]) - x[0]) / dx; }   /* v0.29.2: dritte Achse (x) */
}
/* Achse in absoluten Werten (festgelegt: aus den Anteilen und dem aktuellen Kasten) */
export function achseAbs(pt) {
  if (!pt.ar) return pt.ax || achseAuto(pt);
  const b = teilBox(pt), r = pt.ar, dz = b.z1 - b.z0, dy = b.y1 - b.y0, o = { zi: b.z0 + r.zi * dz, zo: b.z0 + r.zo * dz, yi: b.y0 + r.yi * dy, yo: b.y0 + r.yo * dy };
  if (r.xi != null) { const x = teilX(pt), dx = x[1] - x[0]; o.xi = x[0] + r.xi * dx; o.xo = x[0] + r.xo * dx; }
  return o;
}
export function achse(pt) {
  const x = teilX(pt), A = achseAbs(pt);
  return { P: [A.xi != null ? A.xi : x[0], A.yi, A.zi], Q: [A.xo != null ? A.xo : x[1], A.yo, A.zo] };   /* x der Achsenenden seit v0.29.2 einstellbar (Standard: Teilbreite) */
}
/* Standard-Achse: vordere Kante des Teils (größtes z) an beiden Enden, Höhe = Mitte der Punkte dort */
export function achseAuto(pt) {
  if (pt.t === "rud") {   /* v0.38: senkrechte Achse an der Vorderkante, unten und oben; mittiges Ruder: x = 0 */
    const b = teilBox(pt), tol = Math.max(0.15, (b.y1 - b.y0) * 0.12), r = (v) => Math.round(v * 100) / 100, xs = pt.p.map((q) => q[0]), x = Math.min.apply(null, xs) < 0.05 ? 0 : xs.reduce((s, v) => s + v, 0) / xs.length;
    const vz = (unten) => pt.p.reduce((z, q) => ((unten ? q[1] <= b.y0 + tol : q[1] >= b.y1 - tol) ? Math.max(z, q[2]) : z), -1e9);
    return { zi: r(vz(true)), zo: r(vz(false)), yi: r(b.y0), yo: r(b.y1), xi: r(x), xo: r(x) };
  }
  if (pt.ganz) {   /* v0.39.4: ganzes Leitwerk dreht um eine waagerechte Querachse bei 45 % seiner mittleren Tiefe */
    const x = teilX(pt), m = (x[0] + x[1]) / 2, r = (v) => Math.round(v * 100) / 100, c = pt.f && schnittX(pt, m); const b = c || teilBox(pt), z = r(b.z1 - 0.45 * (b.z1 - b.z0)), e = (q) => { const s = schnittX(pt, q); return s ? r((s.y0 + s.y1) / 2) : r((b.y0 + b.y1) / 2); };
    return { zi: z, zo: z, yi: e(x[0] + 0.05), yo: e(x[1] - 0.05) };
  }
  const x = teilX(pt), tol = Math.max(0.2, (x[1] - x[0]) * 0.12), end = (x0, inner) => {
    const v = pt.p.filter((q) => inner ? q[0] <= x0 + tol : q[0] >= x0 - tol); let z = -1e9, y = 0;
    v.forEach((q) => { z = Math.max(z, q[2]); y += q[1] / v.length; }); return [z, y];
  }, i = end(x[0], true), o = end(x[1], false);
  return { zi: Math.round(i[0] * 100) / 100, zo: Math.round(o[0] * 100) / 100, yi: Math.round(i[1] * 100) / 100, yo: Math.round(o[1] * 100) / 100 };
}
/* Umriss des Netzes an der Stelle x (z- und y-Grenzen) */
function schnittX(pt, x) {
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; pt.f.forEach((f) => { for (let i = 0; i < f.v.length; i++) { const A = pt.p[f.v[i]], B = pt.p[f.v[(i + 1) % f.v.length]], d = B[0] - A[0]; if ((A[0] - x) * (B[0] - x) > 0 || Math.abs(d) < 1e-6) continue; const u = (x - A[0]) / d, y = A[1] + (B[1] - A[1]) * u, z = A[2] + (B[2] - A[2]) * u; z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  return z1 > z0 ? { z0: z0, z1: z1, y0: y0, y1: y1 } : null;
}
/* Winkel (°) bei Hebelstellung s (0…1): Stufen werden linear verbunden */
export function winkel(pt, s) {
  if (istSteuer(pt)) { const A = pt.a || WINKEL_DEF[pt.t]; s = clamp(s, -1, 1); return s >= 0 ? s * (A[1] || 0) : s * (A[0] || 0); }   /* Steuerklappe: + = Hinterkante runter */
  return stufenWert(pt, pt.a || WINKEL_DEF[pt.t] || WINKEL_DEF.flap, s);
}
/* Verschiebung nach hinten (m) bei Hebelstellung s */
export function schub(pt, s) { return istSteuer(pt) ? 0 : stufenWert(pt, pt.s || [], s); }
function stufenWert(pt, A, s) {
  const S = STUFEN[pt.t] || STUFEN.flap; s = clamp(s, 0, 1);
  for (let i = 1; i < S.length; i++) if (s <= S[i] + 1e-9) { const u = (s - S[i - 1]) / (S[i] - S[i - 1]); return (A[i - 1] || 0) + ((A[i] || 0) - (A[i - 1] || 0)) * u; }
  return A[S.length - 1] || 0;
}
/* Muss vor dem Speichern/Laden stimmen: Winkelliste der richtigen Länge, Achse vorhanden */
export function teilPruefen(pt) {
  if (TYPEN.indexOf(pt.t) < 0) pt.t = "flap";
  if (pt.pa != null && typeof pt.pa !== "string") delete pt.pa;
  if (pt.t === "body") { pt.a = []; pt.s = []; ["ax", "ar", "mx", "kl", "kn", "ganz"].forEach((k) => delete pt[k]); if (!pt.n) pt.n = TEIL_NAME.body; return pt; }
  if (pt.t === "luke") { const z = (v, a, b, d) => (isFinite(v) && v !== null ? clamp(+v, a, b) : d); pt.a = []; pt.s = []; ["mx", "kl", "kn", "ganz"].forEach((k) => delete pt[k]); pt.w = z(pt.w, 0, 180, 95); pt.zt = z(pt.zt, 0.1, 20, 1.5); pt.sch = z(pt.sch, 0, 4, 0); pt.zu = pt.zu ? 1 : 0; if (pt.um) pt.um = 1; else delete pt.um; if (!pt.ax && !pt.ar) pt.ax = achseAuto(pt); if (!pt.n) pt.n = TEIL_NAME.luke; return pt; }
  if (pt.t === "track") { pt.a = []; pt.s = []; delete pt.ax; delete pt.ar; delete pt.id; delete pt.mx; delete pt.kn; if (!pt.n) pt.n = TEIL_NAME.track; return pt; }
  delete pt.kl; delete pt.kn;
  if (istSteuer(pt)) { if (!Array.isArray(pt.a) || pt.a.length !== 2) pt.a = WINKEL_DEF[pt.t].slice(); pt.s = []; if (pt.t === "tail") pt.mx = isFinite(pt.mx) ? clamp(+pt.mx, 0, 100) : MIX_DEF; else delete pt.mx; if (!pt.ax) pt.ax = achseAuto(pt); if (!pt.n) pt.n = TEIL_NAME[pt.t]; return pt; }
  const n = STUFEN[pt.t].length; if (!Array.isArray(pt.a)) pt.a = WINKEL_DEF[pt.t].slice(); delete pt.mx; while (pt.a.length < n) pt.a.push(pt.a[pt.a.length - 1] || 0); pt.a.length = n;
  if (!Array.isArray(pt.s)) pt.s = []; while (pt.s.length < n) pt.s.push(0); pt.s.length = n;
  if (!pt.ax) pt.ax = achseAuto(pt); if (!pt.n) pt.n = pt.t === "flap" ? "Klappe" : "Airbrake";
  return pt;
}

const GLSL_COMMON = "uniform vec3 uAxP;\nuniform vec3 uAxD;\nuniform float uAng;\nuniform float uAngR;\nuniform float uSl;\nuniform float uSlR;\nvec3 rotAx(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }\n";
const GLSL_FLEX = "uniform float uDef[" + (FLEX_N + 1) + "];\nuniform float uB2;\nvec2 flexAt(float x) { float a = clamp(abs(x) / uB2 * " + FLEX_N + ".0, 0.0, " + FLEX_N + ".0 - 0.0001); int i = int(a); float f = a - float(i); return vec2(mix(uDef[i], uDef[i + 1], f), (uDef[i + 1] - uDef[i]) * " + FLEX_N + ".0 / uB2); }\n";


/* Ein bewegliches Teil: Uniforms und Material-Patch. flexUni = fx.uni (Flügelbiegung) oder null, kl = Klappe eines Flaptracks (v0.39.5) */
export class TeilAnim {
  constructor(pt, flexUni, kl) {
    this.pt = pt; this.kl = pt.t === "track" ? kl || null : null; this.flex = flexUni || null; this.uni = { axP: { value: new THREE.Vector3() }, axD: { value: new THREE.Vector3(1, 0, 0) }, ang: { value: 0 }, angR: { value: 0 }, sl: { value: 0 }, slR: { value: 0 } }; this.s = 0; this.r = null;
    this.init();
  }
  /* Achse oder Winkel wurden geändert */
  init() { const A = achse(this.kl || this.pt), P = new THREE.Vector3().fromArray(A.P), Q = new THREE.Vector3().fromArray(A.Q); this.uni.axP.value.copy(P); this.uni.axD.value.copy(Q.sub(P).normalize()); this.setze(this.s, this.r); }
  /* Hebelstellung 0…1 */
  /* Klappe/Luftbremse: Hebel 0…1. Querruder: Rollen −1…+1 (+ = nach rechts: linkes Ruder runter, rechtes hoch). Höhenruder: Nicken −1…+1 (+ = Nase hoch: Hinterkante hoch). */
  /* r (v0.39.4): Taileron = Rollen −1…+1; Klappe/Luftbremse = Stellung der rechten Seite, wenn sie von der linken abweicht (klemmt) */
  setze(s, r) {
    this.s = s; this.r = r; const t = this.pt.t;
    if (t === "track") { const K = this.kl, u = this.uni; if (r == null) r = s; const w0 = K ? winkel(K, 0) : 0, s0 = K ? schub(K, 0) : 0; u.ang.value = K ? -(winkel(K, s) - w0) * DEG : 0; u.angR.value = K ? -(winkel(K, r) - w0) * DEG : 0; u.sl.value = K ? schub(K, s) - s0 : 0; u.slR.value = K ? schub(K, r) - s0 : 0; return; }
    if (t === "body") return;
    if (t === "luke") { const k = clamp(s || 0, 0, 1); this.uni.ang.value = this.uni.angR.value = (this.pt.um ? -1 : 1) * this.pt.w * DEG * k * k * (3 - 2 * k); this.uni.sl.value = this.uni.slR.value = 0; return; }
    if (t === "tail") { const m = (this.pt.mx == null ? MIX_DEF : this.pt.mx) / 100 * (r || 0); this.uni.ang.value = -winkel(this.pt, clamp(m - s, -1, 1)) * DEG; this.uni.angR.value = -winkel(this.pt, clamp(-m - s, -1, 1)) * DEG; this.uni.sl.value = this.uni.slR.value = 0; return; }
    if (t === "ail") { this.uni.ang.value = -winkel(this.pt, s) * DEG; this.uni.angR.value = -winkel(this.pt, -s) * DEG; this.uni.sl.value = this.uni.slR.value = 0; return; }
    if (t === "rud") { const w = winkel(this.pt, s) * DEG * (this.uni.axD.value.y < 0 ? -1 : 1); this.uni.ang.value = w; this.uni.angR.value = -w; this.uni.sl.value = this.uni.slR.value = 0; return; }   /* v0.38: rechte Hälfte wird gespiegelt gerechnet → Gegenwinkel = gleiche Richtung */
    if (t === "elev") { this.uni.ang.value = this.uni.angR.value = -winkel(this.pt, -s) * DEG; this.uni.sl.value = this.uni.slR.value = 0; return; }
    const v = (t === "flap" ? -1 : 1) * DEG; if (r == null) r = s;
    this.uni.ang.value = v * winkel(this.pt, s); this.uni.angR.value = v * winkel(this.pt, r); this.uni.sl.value = schub(this.pt, s); this.uni.slR.value = schub(this.pt, r);
  }
  macheMats(mats) { return mats.map((mm) => this.patch(mm.clone(), false)); }
  tiefe() { return this.patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true); }
  patch(mat, depth) {
    const u = this.uni, fl = this.flex;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uAxP = u.axP; sh.uniforms.uAxD = u.axD; sh.uniforms.uAng = u.ang; sh.uniforms.uAngR = u.angR; sh.uniforms.uSl = u.sl; sh.uniforms.uSlR = u.slR;
      if (fl) { sh.uniforms.uDef = fl.def; sh.uniforms.uB2 = fl.b2; }
      let v = sh.vertexShader.replace("#include <common>", "#include <common>\n" + GLSL_COMMON + (fl ? GLSL_FLEX : ""));
      if (!depth) v = v.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n{ float sg = position.x < 0.0 ? -1.0 : 1.0; vec3 n = rotAx(vec3(objectNormal.x * sg, objectNormal.y, objectNormal.z), uAxD, (sg > 0.0 ? uAng : uAngR)); objectNormal = vec3(n.x * sg, n.y, n.z);" +
        (fl ? " vec2 fx = flexAt(position.x); float ph = atan(fx.y); float cs = cos(ph), sn = sin(ph) * sg; objectNormal = vec3(objectNormal.x * cs - objectNormal.y * sn, objectNormal.x * sn + objectNormal.y * cs, objectNormal.z);" : "") + " }");
      v = v.replace("#include <begin_vertex>", "#include <begin_vertex>\n{ float sg = position.x < 0.0 ? -1.0 : 1.0; vec3 q = vec3(position.x * sg, position.y, position.z); q = uAxP + rotAx(q - uAxP, uAxD, (sg > 0.0 ? uAng : uAngR)) + vec3(0.0, 0.0, -1.0) * (sg > 0.0 ? uSl : uSlR); transformed = vec3(q.x * sg, q.y, q.z);" + (fl ? " transformed.y += flexAt(position.x).x;" : "") + " }");
      sh.vertexShader = v;
    };
    mat.customProgramCacheKey = () => "eftl" + (depth ? "d" : "s") + (fl ? "f" : "n");
    mat.needsUpdate = true; return mat;
  }
}
