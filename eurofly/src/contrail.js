// ===== contrail.js · Kondensstreifen (seit v0.25.6) =====
// Jedes Triebwerk setzt hinter sich weiche, weiße Wolken-Punkte ab. Die Stärke wächst linear mit der Höhe über dem Meeresspiegel:
// bis CT_AB (1000 m) nichts, bei CT_VOLL (11000 m) volle Stärke. Stärker heißt: dichter, größer, langlebiger.
// Technik: ein Ring-Puffer aus Quads (InstancedBufferGeometry, Billboards), alles im Shader – ein einziger Zeichenaufruf.
import * as THREE from "three";

export const CT_AB = 1000, CT_VOLL = 11000;   /* m über dem Meeresspiegel */
const N = 7000;
export const ctStaerke = (hoehe) => Math.max(0, Math.min(1, (hoehe - CT_AB) / (CT_VOLL - CT_AB)));

const VS = `
attribute vec3 aP; attribute vec4 aD;   /* aD: Geburtszeit, Lebensdauer, Startgröße, Stärke */
uniform float uTime; varying vec2 vUv; varying float vA;
#include <fog_pars_vertex>
void main() {
  float age = uTime - aD.x;
  if (age < 0.0 || age > aD.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vA = 0.0; return; }
  float u = age / aD.y;
  float size = aD.z * (1.0 + 7.0 * sqrt(u) * (0.4 + aD.w));
  vUv = position.xy * 2.0;
  vA = aD.w * smoothstep(0.0, 0.06, u) * pow(1.0 - u, 1.6);
  vec4 mv = viewMatrix * vec4(aP, 1.0); mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv; vec4 mvPosition = mv;
  #include <fog_vertex>
}`;
const FS = `
uniform float uLight; varying vec2 vUv; varying float vA;
#include <fog_pars_fragment>
void main() {
  float r = length(vUv); if (r > 1.0) discard;
  float a = (1.0 - smoothstep(0.15, 1.0, r)) * vA * 0.55;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(0.96, 0.98, 1.0) * (0.35 + 0.65 * uLight), a);
  #include <fog_fragment>
}`;

export class Contrails {
  constructor(scene, engine) {
    this.scene = scene; this.engine = engine; this.i = 0; this.time = 0; this.last = null;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.P = new Float32Array(N * 3); this.D = new Float32Array(N * 4); for (let k = 0; k < N; k++) this.D[k * 4] = -1e6;
    this.aP = new THREE.InstancedBufferAttribute(this.P, 3); this.aD = new THREE.InstancedBufferAttribute(this.D, 4); this.aP.setUsage(THREE.DynamicDrawUsage); this.aD.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aP", this.aP); g.setAttribute("aD", this.aD); g.instanceCount = N;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uLight: { value: 1 } }]) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  /* pos: Weltpositionen der Triebwerks-Auslässe (Array von Vector3), stark: 0–1 aus der Höhe, an: Triebwerke laufen */
  update(dt, pos, stark, an) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time;
    const e = this.engine; if (e && e.sun) this.mat.uniforms.uLight.value = Math.min(1, 0.18 + 0.82 * Math.min(1, e.sun.intensity / 2.2));
    if (!this.last || this.last.length !== pos.length) this.last = pos.map((p) => p.clone());
    let dirty = false;
    pos.forEach((p, k) => {
      const L = this.last[k];
      if (an && stark > 0.002) {
        const d = p.distanceTo(L), sp = 14 - 8 * stark, n = Math.min(60, Math.floor(d / sp));
        if (d > 400) { L.copy(p); return; }   /* Sprung (Neustart): keine Linie quer durch die Welt */
        for (let j = 1; j <= n; j++) {
          const f = j / n, q = this.i++ % N, o = q * 3;
          this.P[o] = L.x + (p.x - L.x) * f + (Math.random() - 0.5) * 0.8; this.P[o + 1] = L.y + (p.y - L.y) * f + (Math.random() - 0.5) * 0.8; this.P[o + 2] = L.z + (p.z - L.z) * f + (Math.random() - 0.5) * 0.8;
          const life = 14 + 50 * stark;
          this.D[q * 4] = this.time - (1 - f) * dt; this.D[q * 4 + 1] = life; this.D[q * 4 + 2] = 1.4 + 1.8 * stark; this.D[q * 4 + 3] = 0.12 + 0.88 * stark; dirty = true;
        }
        if (n > 0) L.copy(p); else if (d > 400) L.copy(p);
      } else L.copy(p);
    });
    if (dirty) { this.aP.needsUpdate = true; this.aD.needsUpdate = true; }
  }
  clear() { for (let k = 0; k < N; k++) this.D[k * 4] = -1e6; this.aD.needsUpdate = true; this.last = null; }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
