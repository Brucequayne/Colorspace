// ===== effekte.js · Wirbelschleppen an den Flügelspitzen und Reifenrauch beim Aufsetzen (seit v0.28) =====
// Wirbel: im Landeanflug (Sinkflug, Schub unter 20 %, Klappen draußen, unter 750 m über Grund) zieht jede Flügelspitze einen weißen,
//   durchsichtigen Streifen hinter sich her. Die ersten ~200 ms liegt er gerade, danach verwirbelt er leicht (Noise + Drehung um die eigene Achse)
//   und treibt mit dem Wind und der Turbulenz (gleiches Windfeld wie der Flug), dazu sinkt er langsam ab wie echte Wirbelschleppen.
// Rauch: Reifen auf Asphalt beim Aufsetzen → Gummi verbrennt beim Hochdrehen der Räder (≈ 0,35 s) → Rauchwolke an jedem Hauptfahrwerk.
//   Bei Strahltriebwerken (keine Propeller) verwirbelt kurz darauf der Triebwerksstrahl den Rauch zu einem senkrechten Wirbel (kleiner Tornado).
// Beides wird auf der CPU bewegt (wenige hundert Punkte) und mit je einem Zeichenaufruf gezeichnet.
import * as THREE from "three";

const sst = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const n1 = (x, a) => 0.55 * Math.sin(x + a) + 0.3 * Math.sin(x * 2.17 + a * 1.7) + 0.15 * Math.sin(x * 4.31 + a * 2.9);
const licht = (engine) => (engine && engine.sun ? Math.min(1, 0.2 + 0.8 * Math.min(1, engine.sun.intensity / 2.2)) : 1);

/* ---------- Wirbelschleppen ---------- */
const W_N = 110, W_LIFE = 3.2, W_EMIT = 0.03;
const WVS = `
attribute vec2 aV; varying vec2 vV;
#include <fog_pars_vertex>
void main() { vV = aV; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const WFS = `
uniform float uLight; varying vec2 vV;
#include <fog_pars_fragment>
void main() { float a = vV.y * (1.0 - vV.x * vV.x); if (a < 0.003) discard; gl_FragColor = vec4(vec3(0.97, 0.98, 1.0) * (0.4 + 0.6 * uLight), a);
#include <fog_fragment>
}`;
export class Wirbel {
  constructor(scene, engine) {
    this.scene = scene; this.engine = engine; this.tr = [[], []]; this.emitT = [0, 0]; this.k = 0; this.tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), w: new THREE.Vector3() };
    const g = this.geo = new THREE.BufferGeometry(), nv = 2 * W_N * 2;
    this.pos = new Float32Array(nv * 3); this.av = new Float32Array(nv * 2);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aV", new THREE.BufferAttribute(this.av, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let s = 0; s < 2; s++) for (let i = 0; i < W_N - 1; i++) { const o = (s * W_N + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ vertexShader: WVS, fragmentShader: WFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: 1 } }]) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  clear() { this.tr = [[], []]; this.k = 0; this.zeichnen(null); }
  /* tips: [links, rechts] Weltpositionen; ziel: 0–1 (Bedingungen erfüllt × Stärke); windAt(p, out): Windfeld; right: rechte Seite des Flugzeugs (Welt) */
  update(dt, tips, ziel, windAt, right, cam) {
    this.k += (ziel - this.k) * Math.min(1, dt * (ziel > this.k ? 2.5 : 1.6));
    this.mat.uniforms.uLight.value = licht(this.engine);
    const T = this.tmp;
    for (let s = 0; s < 2; s++) {
      const L = this.tr[s], tip = tips[s];
      /* altern lassen und bewegen */
      for (let i = L.length - 1; i >= 0; i--) {
        const q = L[i]; q.age += dt; if (q.age > W_LIFE) { L.splice(i, 1); continue; }
        windAt(q.b, T.w); q.b.addScaledVector(T.w, dt * 0.9); q.b.y -= (0.6 + 0.9 * sst(0, 1.5, q.age)) * dt;   /* Wirbelschleppen sinken ab */
      }
      if (tip && this.k > 0.01) {
        const last = L[L.length - 1]; if (last && last.b.distanceTo(tip) > 250) L.length = 0;
        this.emitT[s] += dt;
        if (this.emitT[s] >= W_EMIT || !L.length) { this.emitT[s] = 0; L.push({ b: tip.clone(), age: 0, k: this.k, r: right.clone().multiplyScalar(s ? -1 : 1), s1: Math.random() * 6.3, s2: Math.random() * 6.3, s3: Math.random() * 6.3 }); if (L.length > W_N) L.shift(); }
      }
      /* Anzeige-Lage: gerade bis 0,2 s, dann Noise und Drehung */
      L.forEach((q) => {
        const a = q.age, A = 1.5 * sst(0.2, 1.8, a), r = 0.45 * sst(0.2, 0.9, a), ang = a * 8.5 * (s ? -1 : 1) + q.s1;
        q.p = q.p || new THREE.Vector3();
        q.p.copy(q.b).add(T.a.set(n1(a * 1.9, q.s1) * A, n1(a * 1.5, q.s2) * A * 0.8, n1(a * 2.3, q.s3) * A));
        q.p.addScaledVector(q.r, Math.cos(ang) * r); q.p.y += Math.sin(ang) * r;
      });
    }
    this.zeichnen(cam);
  }
  zeichnen(cam) {
    const P = this.pos, V = this.av; let any = false;
    for (let s = 0; s < 2; s++) {
      const L = this.tr[s], n = L.length;
      for (let i = 0; i < W_N; i++) {
        const o = (s * W_N + i) * 2;
        if (!cam || i >= n || n < 2) { V[o * 2 + 1] = 0; V[o * 2 + 3] = 0; if (n >= 2 && i >= n) { const q = L[n - 1].p; for (let k = 0; k < 2; k++) { P[(o + k) * 3] = q.x; P[(o + k) * 3 + 1] = q.y; P[(o + k) * 3 + 2] = q.z; } } continue; }
        const q = L[i], pa = L[Math.max(0, i - 1)].p, pb = L[Math.min(n - 1, i + 1)].p;
        const tg = this.tmp.a.copy(pb).sub(pa), toC = this.tmp.b.copy(cam.position).sub(q.p), sd = this.tmp.c.crossVectors(tg, toC); const l = sd.length(); if (l > 1e-6) sd.multiplyScalar(1 / l); else sd.set(0, 1, 0);
        const w = 0.18 + 1.1 * sst(0, W_LIFE, q.age), al = q.k * 0.4 * sst(0, 0.06, q.age) * Math.pow(1 - q.age / W_LIFE, 1.3) * sst(0, 3, i);   /* an der Spitze weich einblenden */
        P[o * 3] = q.p.x + sd.x * w; P[o * 3 + 1] = q.p.y + sd.y * w; P[o * 3 + 2] = q.p.z + sd.z * w;
        P[o * 3 + 3] = q.p.x - sd.x * w; P[o * 3 + 4] = q.p.y - sd.y * w; P[o * 3 + 5] = q.p.z - sd.z * w;
        V[o * 2] = -1; V[o * 2 + 1] = al; V[o * 2 + 2] = 1; V[o * 2 + 3] = al; if (al > 0.003) any = true;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aV.needsUpdate = true; this.mesh.visible = any;
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

/* ---------- Reifenrauch ---------- */
const R_N = 900;
const RVS = `
attribute vec3 aP; attribute vec4 aD;   /* aD: Größe, Deckkraft, Zufall, Alter 0–1 */
varying vec2 vUv; varying vec2 vD;
#include <fog_pars_vertex>
void main() {
  if (aD.y < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vD = vec2(0.0); return; }
  float c = cos(aD.z * 6.28 + aD.w * 1.3), s = sin(aD.z * 6.28 + aD.w * 1.3);
  vUv = mat2(c, -s, s, c) * position.xy * 2.0; vD = aD.yz;
  vec4 mv = viewMatrix * vec4(aP, 1.0); mv.xy += position.xy * aD.x;
  gl_Position = projectionMatrix * mv; vec4 mvPosition = mv;
  #include <fog_vertex>
}`;
const RFS = `
uniform float uLight; varying vec2 vUv; varying vec2 vD;
#include <fog_pars_fragment>
void main() {
  float r = length(vUv); if (r > 1.0) discard;
  float an = atan(vUv.y, vUv.x), lump = 0.78 + 0.22 * sin(an * 3.0 + vD.y * 20.0 + r * 5.0) * sin(an * 5.0 - vD.y * 11.0);
  float a = (1.0 - smoothstep(0.2 * lump, 1.0 * lump, r)) * vD.x;
  if (a < 0.004) discard;
  vec3 col = vec3(0.86, 0.86, 0.85) * (0.35 + 0.65 * uLight) * (0.9 + 0.1 * (1.0 - r));
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;
export class ReifenRauch {
  constructor(scene, engine) {
    this.scene = scene; this.engine = engine; this.pts = []; this.sw = []; this.tmp = { w: new THREE.Vector3(), d: new THREE.Vector3() };
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.P = new Float32Array(R_N * 3); this.D = new Float32Array(R_N * 4);
    this.aP = new THREE.InstancedBufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage); this.aD = new THREE.InstancedBufferAttribute(this.D, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aP", this.aP); g.setAttribute("aD", this.aD); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: RVS, fragmentShader: RFS, transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: 1 } }]) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  clear() { this.pts = []; this.sw = []; this.geo.instanceCount = 0; }
  /* Rauch an der Aufsetzstelle p ausstoßen: vg = Geschwindigkeit des Flugzeugs (Welt), k = Stärke 0–1, n = Anzahl Puffs */
  emit(p, vg, k, n) {
    for (let i = 0; i < n && this.pts.length < R_N; i++) {
      const life = 4.5 + Math.random() * 2.5, sp = 1.2 + Math.random() * 1.8, a = Math.random() * 6.283;
      this.pts.push({ p: new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.25 + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.8), v: new THREE.Vector3(vg.x * 0.28 + Math.cos(a) * sp, 0.7 + Math.random() * 1.4, vg.z * 0.28 + Math.sin(a) * sp), age: 0, y0: p.y + 0.2, life: life, s0: 0.9 + Math.random() * 0.9, g: 6 + Math.random() * 5, a0: (0.42 + Math.random() * 0.2) * k, sd: Math.random() });
    }
  }
  /* senkrechter Wirbel durch den Triebwerksstrahl (nur Jets): Mitte c, Drehsinn dir (±1), nach delay Sekunden */
  wirbel(c, dir, k, delay) { this.sw.push({ c: c.clone(), t: -delay, dir: dir, k: k, R: 3.5 + Math.random() * 1.5 }); }
  update(dt, windAt) {
    this.mat.uniforms.uLight.value = licht(this.engine);
    const T = this.tmp, SW = this.sw;
    for (let j = SW.length - 1; j >= 0; j--) { const s = SW[j]; s.t += dt; if (s.t > 5) { SW.splice(j, 1); continue; } windAt(s.c, T.w); s.c.addScaledVector(T.w, dt * 0.8); }
    const L = this.pts;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.age += dt; if (q.age > q.life) { L.splice(i, 1); continue; }
      windAt(q.p, T.w); const dr = Math.min(1, dt * 1.5); q.v.x += (T.w.x - q.v.x) * dr; q.v.z += (T.w.z - q.v.z) * dr; q.v.y += (0.22 - q.v.y * 0.6) * dt;   /* Luft zieht den Rauch mit, leichter Auftrieb */
      SW.forEach((s) => {   /* Wirbel: Drehung um eine senkrechte Achse (stark in der Nähe von R), Sog nach innen, Aufwind */
        if (s.t <= 0) return; const env = sst(0, 0.3, s.t) * Math.exp(-s.t / 2.2) * s.k, d = T.d.set(q.p.x - s.c.x, 0, q.p.z - s.c.z), r = Math.max(0.3, d.length()); if (r > s.R * 5) return;
        const prof = (r / s.R) * Math.exp(1 - r / s.R), vt = 12 * env * prof, bl = Math.min(1, dt * 4 * env), pull = vt * 0.35;
        q.v.x += ((-d.z / r) * vt * s.dir - d.x / r * pull - q.v.x) * bl; q.v.z += ((d.x / r) * vt * s.dir - d.z / r * pull - q.v.z) * bl;   /* Drehung + Sog zur Achse */
        q.v.y += (5.5 * env * Math.exp(-r / (s.R * 1.4)) - q.v.y * 0.4) * dt * 3;   /* Aufwind im Kern: der Rauch steigt als Säule */
      });
      q.p.addScaledVector(q.v, dt); if (q.p.y < q.y0) q.p.y = q.y0;
    }
    const n = Math.min(L.length, R_N);
    for (let i = 0; i < n; i++) {
      const q = L[i], u = q.age / q.life, o = i * 3, o4 = i * 4;
      this.P[o] = q.p.x; this.P[o + 1] = q.p.y; this.P[o + 2] = q.p.z;
      this.D[o4] = q.s0 + q.g * Math.sqrt(u); this.D[o4 + 1] = q.a0 * sst(0, 0.05, u) * Math.pow(1 - u, 1.5); this.D[o4 + 2] = q.sd; this.D[o4 + 3] = u;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { this.aP.needsUpdate = true; this.aD.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
