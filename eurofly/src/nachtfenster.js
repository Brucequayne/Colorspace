// ===== nachtfenster.js · Fenster, die nachts leuchten (seit Euro Flight Simulator v0.77) =====
// Ohne Lichter und ohne Texturen: Das Attribut aFe sagt dem Shader, was ein Punkt ist, der Zufall kommt aus Scheibe und Standort des Hauses. So sieht jede Kopie eines Hauses nachts anders aus.
//  aFe = 0 nichts · 0…1 eine Scheibe (fester Zufallswert) · 2 großes Glasband, der Shader teilt es in Räume · 3 glatte Wand eines Fern-Modells, der Shader malt Fenster · 4 Hülle der Büros (Foto): nur, wo das Bild Glas zeigt
// Je später es wird, desto weniger Fenster sind an (ANTEIL). Neue Modelle: jedes .glb-Material mit „Glas“ im Namen bekommt das von selbst (bauten.js: glbFertig).
import * as THREE from "three";
import { clamp, hash2 } from "ef/core.js";

export const NF_U = { uNacht: { value: 0 }, uAnteil: { value: 0.4 } };
const ANTEIL = [[0, 0.27], [1.5, 0.16], [4, 0.12], [5.5, 0.28], [7, 0.4], [16, 0.35], [18.5, 0.52], [21, 0.5], [23, 0.34], [24, 0.27]];
/* jedes Bild (world.js) */
export function nachtTick(e) {
  const tg = e.tagK == null ? 1 : e.tagK; NF_U.uNacht.value = clamp((0.62 - tg) / 0.4, 0, 1); const h = ((+e.env.time || 0) % 24 + 24) % 24;
  for (let i = 0; i + 1 < ANTEIL.length; i++) { const a = ANTEIL[i], b = ANTEIL[i + 1]; if (h <= b[0]) { NF_U.uAnteil.value = a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); break; } }
}
/* Scheiben einer Glas-Geometrie (Dreiecke ohne Index): zusammenhängende Flächen bekommen einen gemeinsamen Zufallswert, lange Bänder die 2 */
export function scheiben(g) {
  const p = g.attributes.position.array, n = p.length / 3, E = new Map(), P = new Int32Array(n), wurzel = (i) => { while (P[i] !== i) { P[i] = P[P[i]]; i = P[i]; } return i; }; for (let i = 0; i < n; i++) P[i] = i;
  for (let i = 0; i < n; i++) { const k = Math.round(p[i * 3] * 50) + "," + Math.round(p[i * 3 + 1] * 50) + "," + Math.round(p[i * 3 + 2] * 50), a = E.get(k); if (a == null) E.set(k, i); else P[wurzel(i)] = wurzel(a); }
  for (let i = 0; i + 2 < n; i += 3) { P[wurzel(i + 1)] = wurzel(i); P[wurzel(i + 2)] = wurzel(i); }
  const B = new Map(); for (let i = 0; i < n; i++) { const w = wurzel(i); let b = B.get(w); if (!b) B.set(w, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let k = 0; k < 3; k++) { const v = p[i * 3 + k]; if (v < b[k]) b[k] = v; if (v > b[3 + k]) b[3 + k] = v; } }
  B.forEach((b) => { const l = Math.max(b[3] - b[0], b[5] - b[2]); b.v = l > 5 || b[4] - b[1] > 6 ? 2 : 0.02 + 0.96 * hash2(Math.floor((b[0] + b[3]) / 2 / 1.8) * 7 + Math.floor((b[2] + b[5]) / 2 / 1.8) * 131, Math.floor((b[1] + b[4]) / 2 / 2.6), 5); });
  const A = new Float32Array(n); for (let i = 0; i < n; i++) A[i] = B.get(wurzel(i)).v; g.setAttribute("aFe", new THREE.BufferAttribute(A, 1)); return g;
}
/* überall derselbe Wert, oder f(Normale y) */
export function fuellen(g, v) { const n = g.attributes.position.count, N = g.attributes.normal.array, A = new Float32Array(n); for (let i = 0; i < n; i++) A[i] = Math.abs(N[i * 3 + 1]) < 0.3 ? v : 0; g.setAttribute("aFe", new THREE.BufferAttribute(A, 1)); return g; }
export function nachtMat(m) {
  if (m.userData.nacht) return m; m.userData.nacht = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNacht = NF_U.uNacht; sh.uniforms.uAnteil = NF_U.uAnteil;
    sh.vertexShader = "attribute float aFe; flat varying float vFe; flat varying float vFh; varying vec3 vFp; varying vec3 vFn;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vFe = aFe; vFp = position; vFn = normal; vec2 nfO = modelMatrix[3].xz;
      #ifdef USE_INSTANCING
        nfO += instanceMatrix[3].xz;
      #endif
      vFh = fract(sin(dot(floor(nfO * 4.0), vec2(0.127, 0.311))) * 437.53);`);
    sh.fragmentShader = `uniform float uNacht; uniform float uAnteil; flat varying float vFe; flat varying float vFh; varying vec3 vFp; varying vec3 vFn;
      float nfZ(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + vFh); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }\n` + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      if (uNacht > 0.001 && vFe > 0.01) {
        float z = 1.0, q = 0.0, d = 1.0;
        if (vFe < 1.5) { z = nfZ(vec2(floor(vFe * 997.0), 3.0)); q = nfZ(vec2(floor(vFe * 997.0), 71.0)); }
        else {
          bool qx = abs(vFn.x) > abs(vFn.z); vec2 p = qx ? vFp.zy : vFp.xy, c = vFe < 2.5 ? vec2(3.2, 3.5) : vFe < 3.5 ? vec2(3.3, 3.5) : vec2(3.0, 3.5); if (vFe > 2.5 && vFe < 3.5) p.y -= 4.4;
          vec2 w = fwidth(p) / c, r = p / c, i = floor(r) + (qx ? 40.0 : 0.0) + (vFn.x + vFn.z > 0.0 ? 0.0 : 400.0), f = fract(r); z = nfZ(i); q = nfZ(i + 17.0);
          if (vFe > 2.5 && vFe < 3.5) { vec2 k = smoothstep(vec2(0.32, 0.25) - w, vec2(0.32, 0.25) + w, f) * (1.0 - smoothstep(vec2(0.68, 0.72) - w, vec2(0.68, 0.72) + w, f)); d = p.y < 0.0 ? 0.0 : k.x * k.y; }
          else if (vFe > 3.5) d = smoothstep(0.03, 0.12, diffuseColor.b - diffuseColor.r);
          float fern = smoothstep(0.35, 1.1, max(w.x, w.y)); if (fern > 0.0) { float an = z < uAnteil ? 1.0 : 0.0; d = mix(d * an, (vFe > 2.5 && vFe < 3.5 ? 0.13 : d * 0.5) * uAnteil, fern); z = -1.0; }
        }
        totalEmissiveRadiance += (z < uAnteil ? d : 0.0) * uNacht * (0.35 + 0.75 * fract(q * 9.7)) * mix(vec3(1.0, 0.63, 0.28), q > 0.8 ? vec3(0.62, 0.78, 1.0) : vec3(1.0, 0.82, 0.55), smoothstep(0.35, 0.9, q));
      }`);
  };
  m.customProgramCacheKey = () => "efnf2"; return m;
}
