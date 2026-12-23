// ===== marker.js · Anflug-Marken im Raum, unabhängig vom Look (seit Euro Flight Simulator v0.39.4) =====
// Eigene kleine Szene, die nach allen Bildeffekten (Art-Style-Ebenen, Wolken, Farbkorrektur, Korn …) direkt aufs fertige Bild kommt.
// Verdeckung: Der Shader vergleicht mit der Tiefe der Spielwelt. Hinter Bergen, Häusern oder dem eigenen Flugzeug bleiben die Marken schwach sichtbar (HINTEN).
// band(): Streifen von A nach B mit Mindestbreite in Bildpunkten (bleibt aus der Ferne sichtbar), helle Mitte und dunkler Rand.
import * as THREE from "three";

const HINTEN = 0.22;
const VS = `attribute vec3 seite; attribute float qu; uniform float uBr, uMin; varying float vQ; varying float vF;
void main() {
  vec4 a = viewMatrix * vec4(position, 1.0); float d = max(0.1, -a.z), w = max(uBr, d * uMin); vec3 s = seite;
  if (dot(s, s) < 0.01) { vec3 r = normalize(cross(normalize(position - cameraPosition), vec3(0.0, 1.0, 0.0)) + vec3(0.0001)); s = r; }
  vF = d; vQ = qu; gl_Position = projectionMatrix * viewMatrix * vec4(position + s * qu * w * 0.5, 1.0);
}`;
const FS = `uniform vec3 uCol, uRand; uniform float uA, uTief, uKern; uniform sampler2D tTief; uniform vec2 uRes; varying float vQ; varying float vF;
void main() {
  float q = abs(vQ), k = 1.0 - smoothstep(uKern - 0.12, uKern + 0.12, q), a = uA * mix(0.75, 1.0, k) * (1.0 - smoothstep(0.9, 1.0, q)) * smoothstep(12.0, 80.0, vF);   /* dicht vor der Kamera ausblenden */
  if (uTief > 0.5) { float z = texture2D(tTief, gl_FragCoord.xy / uRes).x; if (z < gl_FragCoord.z - 0.0000004) a *= ${HINTEN}; }
  if (a < 0.004) discard; gl_FragColor = vec4(mix(uRand, uCol, k), a);
}`;
export class MarkerEbene {
  constructor(engine) { this.e = engine; this.scene = new THREE.Scene(); this.U = { tTief: { value: null }, uTief: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } }; engine.marker = this; }
  add(o) { this.scene.add(o); }
  remove(o) { this.scene.remove(o); }
  /* br = Breite in m, px = Mindestbreite (Anteil des Abstands, 0,002 ≈ 2 Bildpunkte bei Full HD) */
  mat(col, o) {
    o = o || {}; const c = new THREE.Color(col), r = new THREE.Color(o.rand || "#062A33"), roh = (k) => new THREE.Vector3(...k.getHexString(THREE.SRGBColorSpace).match(/../g).map((h) => parseInt(h, 16) / 255));
    return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: Object.assign({ uCol: { value: roh(c) }, uRand: { value: roh(r) }, uA: { value: o.a == null ? 1 : o.a }, uBr: { value: o.br || 2 }, uMin: { value: o.px || 0.002 }, uKern: { value: o.kern == null ? 0.62 : o.kern } }, this.U), transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide });
  }
  /* Streifen: L = [[A, B, Seitenrichtung oder null (immer zur Kamera)], …] mit A, B, S als [x, y, z] */
  band(L, mat) {
    const P = [], S = [], Q = []; L.forEach((l) => { const s = l[2] || [0, 0, 0]; [[0, -1], [0, 1], [1, 1], [0, -1], [1, 1], [1, -1]].forEach((k) => { P.push(...l[k[0]]); S.push(...s); Q.push(k[1]); }); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("seite", new THREE.Float32BufferAttribute(S, 3)); g.setAttribute("qu", new THREE.Float32BufferAttribute(Q, 1)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  }
  /* tief: Tiefenbild der Spielwelt, wenn sie zuerst in eine Textur gezeichnet wurde; sonst steht die Tiefe noch im Bildspeicher */
  zeichnen(r, cam, tief) {
    if (!this.scene.children.length) return; const U = this.U; r.getDrawingBufferSize(U.uRes.value); U.tTief.value = tief || null; U.uTief.value = tief ? 1 : 0;
    const ac = r.autoClear, sm = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(null); if (tief) r.clearDepth(); r.render(this.scene, cam); r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
  dispose() { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.scene.clear(); if (this.e.marker === this) this.e.marker = null; }
}
