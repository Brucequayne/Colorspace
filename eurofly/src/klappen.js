// ===== klappen.js · Klappen und Luftbremsen am Flügel (seit Euro Flight Simulator v0.22) =====
// Teile sitzen in m.parts: { n: Name, t: "flap" | "brake", p, f: Netz wie der Flügel (nur die linke Hälfte, rechts gespiegelt),
//   ax: { zi, zo, yi, yo }: Drehachse von innen (kleinster x) nach außen (größter x), z = vor/zurück, y = Höhe (Modellkoordinaten),
//   a: [Winkel in ° je Raststufe] }
// Klappe: Stufen 0, 1, 2, 3, F (wie der Klappenhebel), positiver Winkel = Hinterkante nach unten.
// Luftbremse: Stufen RET, ½, FULL (wie der Luftbremsen-Hebel), positiver Winkel = Hinterkante nach oben.
// Die Drehung läuft im Vertex-Shader (Uniforms je Teil), folgt außerdem der Flügelbiegung (wingflex.js), wenn der Flügel Biegepunkte hat.
import * as THREE from "three";
import { FLEX_N } from "ef/wingflex.js";

const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const STUFEN = { flap: [0, 0.25, 0.5, 0.75, 1], brake: [0, 0.5, 1] };
export const STUFEN_TXT = { flap: ["0", "1", "2", "3", "F"], brake: ["RET", "½", "FULL"] };
export const WINKEL_DEF = { flap: [0, 5, 15, 25, 35], brake: [0, 20, 45] };
export const WINKEL_MAX = { flap: [-20, 70], brake: [-10, 80] };

export const teile = (m) => (m && Array.isArray(m.parts) ? m.parts : []);
export function teilX(pt) { let a = 1e9, b = -1e9; pt.p.forEach((q) => { a = Math.min(a, q[0]); b = Math.max(b, q[0]); }); return [Math.max(0, a), Math.max(a + 0.05, b)]; }
/* Achse als zwei Punkte (links); inneres Ende bei kleinstem x des Teils, äußeres bei größtem x */
export function achse(pt) {
  const x = teilX(pt), A = pt.ax || achseAuto(pt);
  return { P: [x[0], A.yi, A.zi], Q: [x[1], A.yo, A.zo] };
}
/* Standard-Achse: vordere Kante des Teils (größtes z) an beiden Enden, Höhe = Mitte der Punkte dort */
export function achseAuto(pt) {
  const x = teilX(pt), tol = Math.max(0.2, (x[1] - x[0]) * 0.12), end = (x0, inner) => {
    const v = pt.p.filter((q) => inner ? q[0] <= x0 + tol : q[0] >= x0 - tol); let z = -1e9, y = 0;
    v.forEach((q) => { z = Math.max(z, q[2]); y += q[1] / v.length; }); return [z, y];
  }, i = end(x[0], true), o = end(x[1], false);
  return { zi: Math.round(i[0] * 100) / 100, zo: Math.round(o[0] * 100) / 100, yi: Math.round(i[1] * 100) / 100, yo: Math.round(o[1] * 100) / 100 };
}
/* Winkel (°) bei Hebelstellung s (0…1): Stufen werden linear verbunden */
export function winkel(pt, s) {
  const S = STUFEN[pt.t] || STUFEN.flap, A = pt.a || WINKEL_DEF[pt.t] || WINKEL_DEF.flap; s = clamp(s, 0, 1);
  for (let i = 1; i < S.length; i++) if (s <= S[i] + 1e-9) { const u = (s - S[i - 1]) / (S[i] - S[i - 1]); return (A[i - 1] || 0) + ((A[i] || 0) - (A[i - 1] || 0)) * u; }
  return A[S.length - 1] || 0;
}
/* Muss vor dem Speichern/Laden stimmen: Winkelliste der richtigen Länge, Achse vorhanden */
export function teilPruefen(pt) {
  if (pt.t !== "flap" && pt.t !== "brake") pt.t = "flap";
  const n = STUFEN[pt.t].length; if (!Array.isArray(pt.a)) pt.a = WINKEL_DEF[pt.t].slice(); while (pt.a.length < n) pt.a.push(pt.a[pt.a.length - 1] || 0); pt.a.length = n;
  if (!pt.ax) pt.ax = achseAuto(pt); if (!pt.n) pt.n = pt.t === "flap" ? "Klappe" : "Airbrake";
  return pt;
}

const GLSL_COMMON = "uniform vec3 uAxP;\nuniform vec3 uAxD;\nuniform float uAng;\nvec3 rotAx(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }\n";
const GLSL_FLEX = "uniform float uDef[" + (FLEX_N + 1) + "];\nuniform float uB2;\nvec2 flexAt(float x) { float a = clamp(abs(x) / uB2 * " + FLEX_N + ".0, 0.0, " + FLEX_N + ".0 - 0.0001); int i = int(a); float f = a - float(i); return vec2(mix(uDef[i], uDef[i + 1], f), (uDef[i + 1] - uDef[i]) * " + FLEX_N + ".0 / uB2); }\n";

/* Ein bewegliches Teil: Uniforms und Material-Patch. flexUni = fx.uni (Flügelbiegung) oder null */
export class TeilAnim {
  constructor(pt, flexUni) {
    this.pt = pt; this.flex = flexUni || null; this.uni = { axP: { value: new THREE.Vector3() }, axD: { value: new THREE.Vector3(1, 0, 0) }, ang: { value: 0 } }; this.s = 0;
    this.init();
  }
  /* Achse oder Winkel wurden geändert */
  init() { const A = achse(this.pt), P = new THREE.Vector3().fromArray(A.P), Q = new THREE.Vector3().fromArray(A.Q); this.uni.axP.value.copy(P); this.uni.axD.value.copy(Q.sub(P).normalize()); this.setze(this.s); }
  /* Hebelstellung 0…1 */
  setze(s) { this.s = s; this.uni.ang.value = (this.pt.t === "flap" ? -1 : 1) * winkel(this.pt, s) * DEG; }
  macheMats(mats) { return mats.map((mm) => this.patch(mm.clone(), false)); }
  tiefe() { return this.patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true); }
  patch(mat, depth) {
    const u = this.uni, fl = this.flex;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uAxP = u.axP; sh.uniforms.uAxD = u.axD; sh.uniforms.uAng = u.ang;
      if (fl) { sh.uniforms.uDef = fl.def; sh.uniforms.uB2 = fl.b2; }
      let v = sh.vertexShader.replace("#include <common>", "#include <common>\n" + GLSL_COMMON + (fl ? GLSL_FLEX : ""));
      if (!depth) v = v.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n{ float sg = position.x < 0.0 ? -1.0 : 1.0; vec3 n = rotAx(vec3(objectNormal.x * sg, objectNormal.y, objectNormal.z), uAxD, uAng); objectNormal = vec3(n.x * sg, n.y, n.z);" +
        (fl ? " vec2 fx = flexAt(position.x); float ph = atan(fx.y); float cs = cos(ph), sn = sin(ph) * sg; objectNormal = vec3(objectNormal.x * cs - objectNormal.y * sn, objectNormal.x * sn + objectNormal.y * cs, objectNormal.z);" : "") + " }");
      v = v.replace("#include <begin_vertex>", "#include <begin_vertex>\n{ float sg = position.x < 0.0 ? -1.0 : 1.0; vec3 q = vec3(position.x * sg, position.y, position.z); q = uAxP + rotAx(q - uAxP, uAxD, uAng); transformed = vec3(q.x * sg, q.y, q.z);" + (fl ? " transformed.y += flexAt(position.x).x;" : "") + " }");
      sh.vertexShader = v;
    };
    mat.customProgramCacheKey = () => "eftl" + (depth ? "d" : "s") + (fl ? "f" : "n");
    mat.needsUpdate = true; return mat;
  }
}
