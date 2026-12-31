// ===== spiegel.js · Spiegelung im Wasser (seit Euro Flight Simulator v0.71) =====
// Drei Teile, alle klein gehalten:
//  1. Landschaft: Vor dem eigentlichen Bild wird die Welt noch einmal klein gezeichnet, gesehen von der Kamera unter dem Wasserspiegel (gleiche Stelle, Höhe gespiegelt). Nur was sich lohnt:
//     Gelände, dazu je nach Einstellung Gebäude, Straßen, Flugzeuge und Bäume. Kein Himmel, keine Schatten neu. Der Himmel dahinter bleibt durchsichtig.
//  2. Wolken: wolken.js rechnet dieselben Wolken für die gespiegelte Kamera in sehr kleiner Auflösung (Wolken3D.spiegel).
//  3. Einsetzen: Das Wasser schreibt in den Alphakanal, wie stark es an der Stelle spiegelt (1 − Alpha). Der Durchgang SPIEGELN rechnet für diese Bildpunkte die Welle, die gespiegelte
//     Richtung und setzt Himmel, Wolken und Landschaft ein. Unschärfe wächst mit der Entfernung: weit weg sind die Wellen kleiner als ein Bildpunkt, das Spiegelbild wird dort senkrecht verwischt.
// Ob überhaupt Wasser zu sehen ist, meldet die Grafikkarte (Occlusion Query am Wassernetz). Über Land kostet die Spiegelung darum nichts.
import * as THREE from "three";
import { WELLEN } from "ef/wasser.js";

const RAND = 1.12;   /* das Spiegelbild ist etwas größer als das Bild: Wellen holen sich Punkte von außerhalb */

/* Braucht aus stylepost.js: HEAD (tex, uCam, uRay…), VOLUMEN (vFarbe) */
export const SPIEGELN = WELLEN + `
uniform sampler2D tRoh, tLand, tLandT, tWolk; uniform mat4 uLVP, uWVP; uniform vec4 uSpA, uSpB, uSpN; uniform vec3 uZen, uHor, uAerC; uniform vec2 uAerP; uniform float uSpPix;
/* uSpA = Wasserhöhe, Wellen, Unschärfe, Proben | uSpB = Landschaft an, Wolken an, Wolken-Mipstufe, Höhe des Landschaftsbilds | uSpN = nah·fern, fern, fern − nah, – */
vec2 stelle(mat4 M, vec4 p) { vec4 q = M * p; return q.w <= 0.0 ? vec2(-9.0) : q.xy / q.w * 0.5 + 0.5; }
void main() {
  vec3 c = tex(vUv); float k = 1.0 - texture2D(tRoh, vUv).a; if (k < 0.004) { gl_FragColor = vec4(c, 1.0); return; }
  vec2 n = vUv * 2.0 - 1.0; vec3 v = normalize(uRayX * n.x + uRayY * n.y + uRayZ); v.y = min(v.y, -0.00002);
  float t = min((uCam.y - uSpA.x) / -v.y, 2.0e5); vec3 W = uCam + v * t;
  float fuss = t * uSpPix / max(-v.y, 0.004), fk = 1.0 / (1.0 + pow(fuss / max(uWv.y * 0.3, 1.0), 2.0));   /* fuss = Länge eines Bildpunkts auf dem Wasser: ist er so lang wie eine Welle, wird aus Verzerrung Unschärfe */
  vec2 g = wellen(W.xz, t) * uSpA.y * fk; float rau = uSpA.z * (0.012 + 0.075 * uWv.x * (1.0 - fk));
  vec2 zu = normalize(-v.xz + 1e-6); vec3 L = vec3(0.0); float N = max(uSpA.w, 1.0);
  /* Entfernung der Landschaft hinter diesem Punkt: nah am Ufer wackelt das Spiegelbild kaum, ferne Berge stark */
  float T = t * 2.0 + 300.0; if (uSpB.x > 0.5) { vec2 u = stelle(uLVP, vec4(W + reflect(v, vec3(0.0, 1.0, 0.0)) * T, 1.0)); float f = smoothstep(0.02, 0.45, textureLod(tLand, clamp(u, 0.0, 1.0), 5.0).a); if (f > 0.0) {   /* nächster von fünf Punkten, weich eingeblendet: sonst bekäme das Spiegelbild am Rand von Flugzeugen einen Saum */
    float z = 1.0; for (int i = 0; i < 5; i++) { vec2 o = i == 0 ? vec2(0.0) : i == 1 ? vec2(0.018, 0.0) : i == 2 ? vec2(-0.018, 0.0) : i == 3 ? vec2(0.0, 0.026) : vec2(0.0, -0.026); z = min(z, textureLod(tLandT, clamp(u + o, 0.0, 1.0), 0.0).x); } T = exp(mix(log(T), log(clamp(uSpN.x / max(uSpN.y - z * uSpN.z, 1e-6) - t, 8.0, T)), f)); } }
  float dun = (1.0 - exp(-T / max(uAerP.y, 1.0))) * uAerP.x, lod = clamp(log2(max(rau / N * 3.0 * uSpB.w, 1.0)), 0.0, 5.0);
  for (int i = 0; i < 9; i++) {
    if (float(i) >= N) break; float o = N < 1.5 ? 0.0 : (float(i) + 0.5) / N * 2.0 - 1.0;
    vec3 R = reflect(v, normalize(vec3(-g.x + zu.x * rau * o, 1.0, -g.y + zu.y * rau * o))); R.y = abs(R.y) + 0.003; R = normalize(R);   /* was nach unten zeigt, träfe die nächste Welle und von dort den Himmel */
    vec3 s = mix(uHor, uZen, clamp(pow(R.y, 0.6), 0.0, 1.0));
    if (uSpB.y > 0.5) { vec2 u = clamp(stelle(uWVP, vec4(R, 0.0)), 0.002, 0.998); vec4 w = texture2D(tWolk, u); s = s * (1.0 - w.a) + vFarbe(w).rgb; }
    if (uSpB.x > 0.5) { vec2 u = stelle(uLVP, vec4(W + R * T, 1.0)); vec2 ra = smoothstep(vec2(0.0), vec2(0.02), u) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - u); vec4 l = textureLod(tLand, clamp(u, 0.001, 0.999), lod) * ra.x * ra.y; s = s * (1.0 - l.a) + mix(l.rgb, uAerC * l.a, dun); }
    L += s;
  }
  gl_FragColor = vec4(c + k * L / N, 1.0);
}`;

export class Spiegel {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false; this.rt = null; this.n = 0; this.gut = false; this.seit = -1e9; this.q = null; this.VP = new THREE.Matrix4(); this.WVP = new THREE.Matrix4(); this.C = new THREE.Vector3(); this.sicht = true;
  }
  /* Ist Wasser im Bild? Abfrage am Wassernetz, das Ergebnis kommt ein bis zwei Bilder später. Bis 1 s nach dem letzten Treffer gilt „ja“ */
  frage(r, an) {
    const gl = r.getContext(); if (an) { if (this.lauf || this.wart) return; if (!this.q) this.q = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, this.q); this.lauf = true; } else if (this.lauf) { gl.endQuery(gl.ANY_SAMPLES_PASSED); this.lauf = false; this.wart = true; }
  }
  wasserDa(r) { if (r._trocken) return true; const gl = r.getContext(), t = performance.now(); if (this.wart && gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) { this.wart = false; if (gl.getQueryParameter(this.q, gl.QUERY_RESULT)) this.seit = t; this.frueher = true; } return !this.frueher || t - this.seit < 1000; }
  /* Landschaft für die gespiegelte Kamera zeichnen. welt = { kinder(was, um, alle) → Liste, vor(), nach() }, size = Bildgröße, wy = Wasserhöhe */
  landschaft(r, scene, cam, Q, wy, size, welt) {
    const c = cam.position, hoch = c.y - wy; if (!welt || hoch <= 0.05 || Q.was < 1) { this.gut = false; return; }
    const h = Math.max(32, Math.min(Math.round(Q.land), size[1])), w = Math.max(32, Math.round(h * size[0] / size[1])); let neu = false;
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.weg(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }); neu = true; }
    if (!neu && this.gut && this.n++ % Math.max(1, Math.round(Q.takt)) !== 0) return;
    /* Kamera spiegeln: Achsen spiegeln und die Quer-Achse umdrehen, so bleibt es eine gewöhnliche Kamera (das Bild ist seitenverkehrt, die Matrix fürs Nachschlagen kennt das) */
    const V = this.cam, e = cam.matrixWorld.elements, p = V.projectionMatrix.copy(cam.projectionMatrix).elements, na = Math.max(cam.near, hoch * 0.7), fe = Math.max(na * 4, Math.min(cam.far, Q.weit));
    V.matrixWorld.set(-e[0], e[4], e[8], c.x, e[1], -e[5], -e[9], 2 * wy - c.y, -e[2], e[6], e[10], c.z, 0, 0, 0, 1); V.position.set(c.x, 2 * wy - c.y, c.z); V.matrix.copy(V.matrixWorld); V.matrixWorldInverse.copy(V.matrixWorld).invert(); V.near = na; V.far = fe; V.layers.mask = cam.layers.mask;
    p[0] /= RAND; p[5] /= RAND; p[8] = -p[8] / RAND; p[9] /= RAND; p[10] = -(fe + na) / (fe - na); p[14] = -2 * fe * na / (fe - na); V.projectionMatrixInverse.copy(V.projectionMatrix).invert(); V.fov = cam.fov; V.aspect = cam.aspect;
    /* nur die gewünschten Teile der Szene, aber dieselbe Szene: so bleiben alle Shader gültig */
    const kinder = scene.children, bg = scene.background, S = r.shadowMap, au = S.autoUpdate, ne = S.needsUpdate, rt = r.getRenderTarget(), al = r.getClearAlpha(), fc = r.getClearColor(this.fc || (this.fc = new THREE.Color()));
    scene.children = kinder.filter((o) => o.isLight).concat(welt.kinder(Q.was, Q.um, kinder)); scene.background = null; S.autoUpdate = false; S.needsUpdate = false; welt.vor(Q.was);
    try { r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.render(scene, V); this.gut = true; this.zahl = [r.info.render.calls, r.info.render.triangles]; } catch (er) { if (!this.er) console.warn("Spiegelung fehlgeschlagen", er); this.er = true; this.gut = false; }
    finally { welt.nach(); scene.children = kinder; scene.background = bg; S.autoUpdate = au; S.needsUpdate = ne; r.setRenderTarget(rt); r.setClearColor(fc, al); }
    this.VP.multiplyMatrices(V.projectionMatrix, V.matrixWorldInverse); this.C.copy(V.position); this.N = [na * fe, fe, fe - na];
  }
  weg() { if (this.rt) { if (this.rt.depthTexture) this.rt.depthTexture.dispose(); this.rt.dispose(); this.rt = null; } this.gut = false; }
  dispose() { this.weg(); }
}
