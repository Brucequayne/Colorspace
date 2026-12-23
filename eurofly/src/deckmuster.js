// ===== deckmuster.js · Pflanzendecke in der Ferne als Muster im Gelände-Shader (seit Euro Flight Simulator v0.39.9) =====
// Jenseits der letzten Büschel-Stufe (bodendecke.js) bekommt der Boden dasselbe Dreiecksmuster aufgemalt: jede Dreieckszelle hat eine eigene Neigung (Licht) und
// Helligkeit. Die Zellen wachsen mit der Entfernung. Nur auf grünem Boden (Gras, trockenes Gras, Waldboden, Buschland), nicht auf Flughafen-Flächen.
import * as THREE from "three";
export const DECK_U = { uDk: { value: new THREE.Vector4(0, 0, 0, 0) } };   /* an | blendet ein von | bis (m) | Zellgröße an dieser Stelle (m) */
export const DECK_DECL = `uniform vec4 uDk; float dkM = 0.0; vec3 dkT = vec3(0.0);
float dkH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
vec3 dkZelle(vec2 p) { p = mat2(1.0, 0.0, -0.57735, 1.1547) * p; vec2 i = floor(p), f = p - i; float o = step(1.0, f.x + f.y); vec2 k = i * 2.0 + vec2(o, 0.0); return vec3(dkH(k), dkH(k + 31.7), dkH(k + 73.1)); }
`;
export const DECK_FARBE = `#include <color_fragment>
{ vec3 dkW = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition; float dkD = length(vViewPosition); vec3 dkC = diffuseColor.rgb;
  if (uDk.x > 0.5 && dkD > uDk.y && dkC.g > 0.88 * dkC.r && dkC.g > 1.6 * dkC.b) {
    float o = clamp(log2(dkD / uDk.z) + 1.0, 0.0, 3.0), o0 = floor(o), m = smoothstep(0.6, 1.0, o - o0), s = uDk.w * exp2(o0); vec3 a = dkZelle(dkW.xz / s), b = dkZelle(dkW.xz / (s * 2.0)); a = mix(a, b, m);
    dkM = smoothstep(uDk.y, uDk.z, dkD) * (1.0 - 0.5 * smoothstep(9000.0, 22000.0, dkD)); dkT = vec3(a.x - 0.5, 0.0, a.y - 0.5) * 0.75; diffuseColor.rgb *= mix(vec3(1.0), (0.86 + 0.28 * a.z) * vec3(1.0 + 0.1 * (a.x - 0.5), 1.0, 1.0 - 0.1 * (a.x - 0.5)), dkM);
  } }`;
export const DECK_NORMAL = `#include <normal_fragment_maps>
if (dkM > 0.0) normal = normalize(normal + mat3(viewMatrix) * dkT * dkM);`;
