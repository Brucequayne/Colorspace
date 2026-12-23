// ===== deckmuster.js · Pflanzendecke in der Ferne als Muster im Gelände-Shader (seit v0.39.9, ruhiger seit v0.40) =====
// Jenseits der letzten Büschel-Stufe (bodendecke.js) bekommt der Boden ein Dreiecksmuster aufgemalt: jede Zelle hat eine eigene Neigung (Licht) und Helligkeit.
// v0.40: drei feste Zellgrößen übereinander. Wird eine Zelle kleiner als ein paar Bildpunkte, blendet genau diese Größe weich aus. Kein Bildpunkt wechselt mehr das Muster,
// nur weil sich die Kamera bewegt (vorher sprang die Zellgröße mit der Entfernung). Nur auf grünem Boden, nicht auf Flughafen-Flächen.
import * as THREE from "three";
export const DECK_U = { uDk: { value: new THREE.Vector4(0, 0, 0, 0) } };   /* an | blendet ein von | bis (m) | kleinste Zellgröße (m) */
export const DECK_DECL = `uniform vec4 uDk; float dkM = 0.0; vec3 dkT = vec3(0.0);
float dkH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
/* v0.41: d1, d2 = Schritt zum Nachbar-Bildpunkt (m). An den Kanten der Zelle läuft ihr Wert über rund anderthalb Bildpunkte auf 0 aus: keine Treppen, und zu kleine Zellen verschwinden von selbst */
vec3 dkZelle(vec2 p, vec2 d1, vec2 d2, float s) {
  mat2 M = mat2(1.0, 0.0, -0.57735, 1.1547); p = M * p; vec2 a = M * d1 / s, b = M * d2 / s, i = floor(p), f = p - i; float o = step(1.0, f.x + f.y), k3 = abs(f.x + f.y - 1.0);
  vec2 e = mix(f, 1.0 - f, o); vec3 fw = vec3(abs(a) + abs(b), abs(a.x + a.y) + abs(b.x + b.y)) * 1.5 + 1e-5, q = clamp(vec3(e, k3) / fw, 0.0, 1.0); q *= q * (3.0 - 2.0 * q);
  vec2 k = i * 2.0 + vec2(o, 0.0); return (vec3(dkH(k), dkH(k + 31.7), dkH(k + 73.1)) - 0.5) * q.x * q.y * q.z;
}
`;
export const DECK_FARBE = `#include <color_fragment>
{ vec3 dkW = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition; float dkD = length(vViewPosition), dkP; vec2 dk1 = dFdx(dkW.xz), dk2 = dFdy(dkW.xz); dkP = max(length(dk1), length(dk2)); vec3 dkC = diffuseColor.rgb;
  if (uDk.x > 0.5 && dkD > uDk.y && dkC.g > 0.88 * dkC.r && dkC.g > 1.6 * dkC.b) {
    float s = uDk.w; vec3 w = 1.0 - smoothstep(vec3(0.16), vec3(0.42), vec3(dkP) / vec3(s, s * 2.7, s * 7.1)), a = dkZelle(dkW.xz / s, dk1, dk2, s) * w.x * 0.62 + dkZelle(dkW.xz / (s * 2.7) + 5.3, dk1, dk2, s * 2.7) * w.y * 0.6 + dkZelle(dkW.xz / (s * 7.1) + 11.9, dk1, dk2, s * 7.1) * w.z * 0.5;
    dkM = smoothstep(uDk.y, uDk.z, dkD) * (1.0 - 0.5 * smoothstep(9000.0, 22000.0, dkD)); dkT = vec3(a.x, 0.0, a.y) * 0.75; diffuseColor.rgb *= mix(vec3(1.0), (1.0 + 0.28 * a.z) * vec3(1.0 + 0.1 * a.x, 1.0, 1.0 - 0.1 * a.x), dkM);
  } }`;
export const DECK_NORMAL = `#include <normal_fragment_maps>
if (dkM > 0.0) normal = normalize(normal + mat3(viewMatrix) * dkT * dkM);`;
