// ===== crashfx.js · Effekte des Schadensmodells (seit Euro Flight Simulator v0.35) =====
// Feuer und Rauch (Kerosin-Brände, Explosionen), Funken (Metall auf Asphalt), Erdbrocken und Staub, Kerosin-Nebel, Blätter,
// Bodenspuren (Gras wird zu Erde, Asphalt bekommt Kratzer) und die Geräusche (Schleifen, Aufschlag, Explosion, Knistern).
// Alles wird beim Start des Testflugs einmal angelegt (auch die zwei Feuer-Lichter): später kommen keine Lichter und Materialien
// mehr dazu, damit beim Absturz keine Shader neu übersetzt werden müssen (das gäbe ein Standbild).
import * as THREE from "three";
import { clamp } from "ef/core.js";
import { audioCtx, masterOut } from "ef/jetsound.js";

const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const licht = (engine) => (engine && engine.sun ? Math.min(1, 0.2 + 0.8 * Math.min(1, engine.sun.intensity / 2.2)) : 1);

/* ---------- Teilchen (v0.37 im Low-Poly-Look): jedes ist ein kleiner eckiger Körper mit flachen Flächen und harten Farbstufen (Comic).
   Undurchsichtig: statt auszublenden wachsen sie auf und schrumpfen am Ende weg ---------- */
const PVS = `
attribute vec3 aP; attribute vec4 aD; attribute vec4 aC;   /* aD: Größe, Deckkraft (→ Größe), Zufall, Alter 0–1 · aC: Farbe, Streckung */
varying vec3 vC; varying vec3 vL; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  if (aD.y < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float a = aD.z * 6.28 + aD.w * 2.2 * (aD.z - 0.5), b = aD.z * 41.0 + aD.w * 1.6, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b); vec3 p = position;
  #ifdef FLAMME
  p.xz *= 1.0 - 0.55 * smoothstep(-0.2, 1.0, p.y); p.y = p.y > 0.0 ? p.y * (1.15 + aC.a) : p.y * 0.75; p.xz = mat2(ca, -sa, sa, ca) * p.xz; p.x += p.y * 0.25 * sin(b + aD.w * 9.0);
  #else
  p.xz = mat2(ca, -sa, sa, ca) * p.xz; p.xy = mat2(cb, -sb, sb, cb) * p.xy; p *= vec3(1.0, 0.86, 1.0); p.y *= 1.0 + aC.a;
  #endif
  vL = p; vC = aC.rgb; vec3 w = aP + p * aD.x * 0.5 * min(1.0, aD.y) * smoothstep(2.0, 6.0 + aD.x * 2.2, distance(cameraPosition, aP));   /* direkt vor der Kamera klein, damit Rauch nie die Sicht zumauert */ vW = w;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FLAME_FS = `
varying vec3 vC; varying vec3 vL; varying vec3 vW;
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); float f = 0.5 + 0.5 * n.y; f = floor((f * 0.55 + (0.45 - 0.45 * clamp(vL.y, -0.6, 1.0))) * 3.0) / 3.0;   /* unten hell, Spitze dunkler, drei Stufen */
  gl_FragColor = vec4(vC * (0.78 + 0.5 * f), 1.0);
  #include <fog_fragment>
}`;
const SMOKE_FS = `
uniform float uLight; uniform vec3 uSonne; varying vec3 vC; varying vec3 vL; varying vec3 vW;
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, cameraPosition - vW) < 0.0) n = -n;
  float l = floor((0.5 + 0.5 * dot(n, uSonne)) * 3.99) / 3.0;
  gl_FragColor = vec4(vC * (0.55 + 0.65 * l) * (0.3 + 0.7 * uLight), 1.0);
  #include <fog_fragment>
}`;
/* Spritzwasser (v0.39.9): längliche Tropfen und Fetzen, die in Flugrichtung gestreckt sind */
const TROPF_VS = `
attribute vec3 aP; attribute vec4 aD; attribute vec4 aC; attribute vec3 aV; varying vec3 vC; varying vec3 vL; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  if (aD.y < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float a = aD.z * 6.28 + aD.w * 3.0, ca = cos(a), sa = sin(a), sp = length(aV); vec3 p = position; p.xz = mat2(ca, -sa, sa, ca) * p.xz;
  vec3 d = sp > 0.3 ? aV / sp : vec3(0.0, 1.0, 0.0), e = normalize(cross(d, abs(d.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), g = cross(e, d); float lg = 0.8 + min(1.5, sp * 0.08) * (0.4 + aC.a);
  p = d * p.y * lg + e * p.x * (0.4 + 0.4 * aD.z) + g * p.z * 0.4; vL = p; vC = aC.rgb;
  vec3 w = aP + p * aD.x * 0.5 * min(1.0, aD.y) * smoothstep(1.0, 4.0 + aD.x * 2.0, distance(cameraPosition, aP)); vW = w;
  vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const TROPF_FS = `
uniform float uLight; uniform vec3 uSonne; varying vec3 vC; varying vec3 vL; varying vec3 vW;
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), V = normalize(cameraPosition - vW); if (dot(n, V) < 0.0) n = -n;
  float l = floor((0.5 + 0.5 * dot(n, uSonne)) * 3.99) / 3.0, gl = max(0.0, dot(uSonne, -V)); vec3 c = mix(vec3(0.62, 0.82, 0.90), vec3(1.0), 0.5 + 0.5 * l) * vC;
  gl_FragColor = vec4(c * (1.25 + 0.25 * gl) * (0.28 + 0.77 * uLight), 1.0);
  #include <fog_fragment>
}`;
/* Sprühnebel: weiche, durchscheinende Wolken aus feinen Tropfen */
const NEBEL_VS = `
attribute vec3 aP; attribute vec4 aD; varying vec2 vQ; varying vec2 vK; varying float vD;
#include <fog_pars_vertex>
void main() {
  if (aD.y < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vQ = position.xy; vK = vec2(aD.z, aD.w); vD = aD.y * smoothstep(2.0, 12.0, distance(cameraPosition, aP)); vec4 mvPosition = viewMatrix * vec4(aP, 1.0); mvPosition.xy += position.xy * aD.x; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const NEBEL_FS = `
uniform float uLight; uniform vec3 uSonne; varying vec2 vQ; varying vec2 vK; varying float vD;
#include <fog_pars_fragment>
float hs(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float d = length(vQ), n = vn(vQ * 2.6 + vK.x * 40.0 + vK.y * 0.8) * 0.65 + vn(vQ * 6.5 + vK.x * 70.0 - vK.y) * 0.35, a = (1.0 - smoothstep(0.15, 1.0, d + (n - 0.5) * 0.9)) * vD * 0.5 * (1.0 - 0.5 * vK.y); if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.80, 0.89, 0.93), vec3(1.0), n) * (0.28 + 0.75 * uLight), a);
  #include <fog_fragment>
}`;
const FLAMM = { gelb: [1.0, 0.83, 0.29], orange: [0.98, 0.55, 0.16], rot: [0.89, 0.27, 0.11], glut: [0.55, 0.13, 0.08] };
class Teilchen {
  constructor(scene, N, fs, additiv, engine, art) {   /* art (v0.39.9): "tropfen" oder "nebel" */
    this.N = N; this.n = 0; this.engine = engine; this.wasser = art === "tropfen";
    const g = this.geo = new THREE.InstancedBufferGeometry(), ik = art === "tropfen" ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0); g.setAttribute("position", art === "nebel" ? new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3) : ik.attributes.position);
    /* alles in festen Feldern (keine Objekte je Teilchen): Ort, Tempo, Alter, Lebensdauer, Größe, Deckkraft, Farben, Physik */
    const A = (k) => new Float32Array(N * k);
    this.P = A(3); this.D = A(4); this.C = A(4); this.V = A(3); this.T = A(2); this.S = A(3); this.K = A(6); this.Q = A(5);   /* T: Alter, Leben · S: s0, s1, Deckkraft · K: Farbe Anfang/Ende · Q: g, up, dr, Streckung, Boden */
    this.aP = new THREE.InstancedBufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage); this.aD = new THREE.InstancedBufferAttribute(this.D, 4).setUsage(THREE.DynamicDrawUsage); this.aC = new THREE.InstancedBufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aP", this.aP); g.setAttribute("aD", this.aD); g.setAttribute("aC", this.aC); g.instanceCount = 0; if (this.wasser) g.setAttribute("aV", (this.aV = new THREE.InstancedBufferAttribute(this.V, 3).setUsage(THREE.DynamicDrawUsage)));
    this.mat = new THREE.ShaderMaterial({ transparent: art === "nebel", depthWrite: art !== "nebel", vertexShader: art === "tropfen" ? TROPF_VS : art === "nebel" ? NEBEL_VS : PVS, fragmentShader: fs, fog: true, defines: additiv ? { FLAMME: 1 } : {}, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: 1 }, uSonne: { value: new THREE.Vector3(0.4, 0.8, 0.3) } }]) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  /* p Ort, v Tempo, o: { life, s0, s1 (Größe Anfang/Ende), a (Deckkraft), c (Farbe [r,g,b]), c1 (Endfarbe), g (Schwerkraft-Anteil), up (Auftrieb), dr (Luftbremse), st (Streckung), boden } */
  add(p, v, o) {
    let i = this.n; if (i >= this.N) { i = (Math.random() * this.N) | 0; if (this.T[i * 2] < this.T[i * 2 + 1] * 0.5) return; } else this.n++;
    const c = o.c, c1 = o.c1 || c;
    this.P[i * 3] = p.x; this.P[i * 3 + 1] = p.y; this.P[i * 3 + 2] = p.z; this.V[i * 3] = v.x; this.V[i * 3 + 1] = v.y; this.V[i * 3 + 2] = v.z;
    this.T[i * 2] = 0; this.T[i * 2 + 1] = o.life; this.S[i * 3] = o.s0; this.S[i * 3 + 1] = o.s1; this.S[i * 3 + 2] = o.a;
    this.K[i * 6] = c[0]; this.K[i * 6 + 1] = c[1]; this.K[i * 6 + 2] = c[2]; this.K[i * 6 + 3] = c1[0]; this.K[i * 6 + 4] = c1[1]; this.K[i * 6 + 5] = c1[2];
    this.Q[i * 5] = o.g || 0; this.Q[i * 5 + 1] = o.up || 0; this.Q[i * 5 + 2] = o.dr == null ? 1 : o.dr; this.Q[i * 5 + 3] = o.st || 0; this.Q[i * 5 + 4] = o.boden == null ? -1e9 : o.boden;
    this.D[i * 4 + 2] = Math.random();
  }
  clear() { this.n = 0; this.geo.instanceCount = 0; }
  kopie(a, b) { const f = (A, k) => { for (let j = 0; j < k; j++) A[b * k + j] = A[a * k + j]; }; f(this.P, 3); f(this.V, 3); f(this.T, 2); f(this.S, 3); f(this.K, 6); f(this.Q, 5); f(this.D, 4); }
  /* wind = Windvektor (Welt) für dieses Bild. wy gesetzt (Tropfen): Teilchen enden an der Wasseroberfläche */
  update(dt, wind) {
    this.mat.uniforms.uLight.value = licht(this.engine); if (this.engine.sunDir) this.mat.uniforms.uSonne.value.copy(this.engine.sunDir);
    const P = this.P, V = this.V, T = this.T, S = this.S, K = this.K, Q = this.Q, D = this.D, C = this.C, wx = wind ? wind.x : 0, wz = wind ? wind.z : 0;
    for (let i = this.n - 1; i >= 0; i--) {
      T[i * 2] += dt; if (T[i * 2] > T[i * 2 + 1] || (P[i * 3 + 1] < Q[i * 5 + 4] - 0.4 && this.wasser)) { this.n--; if (i !== this.n) this.kopie(this.n, i); continue; }
      const dr = Q[i * 5 + 2], o = i * 3;
      if (dr > 0) { const k = Math.min(1, dt * dr); V[o] += (wx - V[o]) * k; V[o + 2] += (wz - V[o + 2]) * k; }
      V[o + 1] += (Q[i * 5 + 1] - Q[i * 5] * 9.81) * dt; if (dr > 0) V[o + 1] -= V[o + 1] * Math.min(1, dt * dr * 0.5);
      P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      if (P[o + 1] < Q[i * 5 + 4] && !this.wasser) { P[o + 1] = Q[i * 5 + 4]; V[o + 1] = Math.abs(V[o + 1]) * 0.25; V[o] *= 0.6; V[o + 2] *= 0.6; }
    }
    for (let i = 0; i < this.n; i++) {
      const u = T[i * 2] / T[i * 2 + 1], o4 = i * 4, k6 = i * 6;
      D[o4] = S[i * 3] + (S[i * 3 + 1] - S[i * 3]) * Math.sqrt(u); D[o4 + 1] = sst(-0.02, 0.1, u) * (1 - sst(0.55, 1, u)); D[o4 + 3] = u;
      const uf = Math.floor(u * 4.99) / 4;   /* harte Farbstufen */
      C[o4] = K[k6] + (K[k6 + 3] - K[k6]) * uf; C[o4 + 1] = K[k6 + 1] + (K[k6 + 4] - K[k6 + 1]) * uf; C[o4 + 2] = K[k6 + 2] + (K[k6 + 5] - K[k6 + 2]) * uf; C[o4 + 3] = Q[i * 5 + 3];
    }
    this.geo.instanceCount = this.n; if (this.n) { this.aP.needsUpdate = true; this.aD.needsUpdate = true; this.aC.needsUpdate = true; if (this.aV) this.aV.needsUpdate = true; }
  }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

/* ---------- Bodenspuren: Streifen auf dem Boden (Ring-Puffer) ---------- */
const S_N = 12000;   /* v0.36: 3× so viele (vorher endete die Spur nach wenigen Sekunden Rutschen) */
class Spuren {
  constructor(scene) {
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(S_N * 4 * 3); this.col = new Float32Array(S_N * 4 * 3); const nor = new Float32Array(S_N * 4 * 3), idx = new Uint32Array(S_N * 6);
    for (let i = 0; i < S_N * 4; i++) nor[i * 3 + 1] = 1;
    for (let i = 0; i < S_N; i++) { const v = i * 4, o = i * 6; idx[o] = v; idx[o + 1] = v + 2; idx[o + 2] = v + 1; idx[o + 3] = v + 1; idx[o + 4] = v + 2; idx[o + 5] = v + 3; }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; scene.add(this.mesh);
    this.n = 0; this.t = new Float32Array(S_N); this.zeig = 0;
  }
  clear() { this.n = 0; this.zeig = 0; this.geo.setDrawRange(0, 0); }
  /* Streifen von a nach b (Bodenhöhen ya, yb), Breite w, Farbe c; time = Zeit der Aufnahme (Replay) */
  add(ax, ay, az, bx, by, bz, w, c, time) {
    if (this.n >= S_N) return; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 0.05) return;
    const nx = -dz / L * w / 2, nz = dx / L * w / 2, i = this.n, P = this.pos, C = this.col, o = i * 12;
    const put = (k, x, y, z) => { P[o + k * 3] = x; P[o + k * 3 + 1] = y + 0.035; P[o + k * 3 + 2] = z; const j = (Math.random() - 0.5) * 0.08; C[o + k * 3] = c[0] + j; C[o + k * 3 + 1] = c[1] + j; C[o + k * 3 + 2] = c[2] + j; };
    put(0, ax + nx, ay, az + nz); put(1, ax - nx, ay, az - nz); put(2, bx + nx, by, bz + nz); put(3, bx - nx, by, bz - nz);
    this.t[i] = time; this.n++; this.zeig = this.n; this.geo.setDrawRange(0, this.n * 6);
    const a = this.geo.attributes; [a.position, a.color].forEach((q) => { q.addUpdateRange(o, 12); q.needsUpdate = true; });   /* nur das neue Stück zur Grafikkarte */
  }
  /* Replay: nur Streifen bis zur Zeit tt zeigen */
  bis(tt) { let k = this.n; while (k > 0 && this.t[k - 1] > tt) k--; if (k !== this.zeig) { this.zeig = k; this.geo.setDrawRange(0, k * 6); } }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

/* ---------- Schaum auf dem Wasser (v0.39.9) ----------
   Jeder Fleck ist ein liegendes Viereck; der Shader malt daraus löchrigen Schaum, der mit dem Alter wächst, aufreißt und verschwindet. Das Alter kommt nur
   aus der Zeit (uT): nach dem Anlegen kostet ein Fleck den Prozessor nichts mehr, und das Replay stimmt von selbst. Stärke < 0 = laufender Ring. */
const SCH_N = 3600;
const SCHAUM_VS = `
attribute vec4 aA; attribute vec4 aB; uniform float uT; varying vec2 vP; varying vec2 vQ; varying vec4 vI;
#include <fog_pars_vertex>
void main() {
  float a = (uT - aB.x) / aB.y; if (a < 0.0 || a > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float r = aA.z + aA.w * (1.0 - exp(-(uT - aB.x) / (aB.w < 0.0 ? 1.3 : 3.5))); vec2 q = position.xz * r * 1.15; vP = q + aA.xy; vQ = position.xz * 1.15; vI = vec4(a, abs(aB.w), aB.w < 0.0 ? 1.0 : 0.0, aB.z);
  vec4 mvPosition = modelViewMatrix * vec4(vP.x, 0.0, vP.y, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SCHAUM_FS = `
uniform float uLight; varying vec2 vP; varying vec2 vQ; varying vec4 vI;
#include <fog_pars_fragment>
float hs(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
vec2 h2(vec2 p) { return vec2(hs(p), hs(p + 17.7)); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
float blasen(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), d = g + h2(i + g) - f; float l = dot(d, d); if (l < a) { b = a; a = l; } else if (l < b) b = l; } return sqrt(b) - sqrt(a); }   /* Abstand zur Zellwand: Netz aus Schaumstegen */
void main() {
  float d = length(vQ), alt = vI.x; if (d > 1.15) discard; float rand = vn(vP * 0.55 + vI.w * 9.0) * 0.6 + vn(vP * 1.7) * 0.4;
  float da = 1.0 - smoothstep(0.55, 1.0, d + (rand - 0.5) * 0.7);
  if (vI.z > 0.5) da = smoothstep(0.6, 0.86, d + (rand - 0.5) * 0.25) * (1.0 - smoothstep(0.9, 1.08, d + (rand - 0.5) * 0.25));
  if (da < 0.02) discard;
  float steg = 1.0 - smoothstep(0.02, mix(0.72, 0.08, smoothstep(0.0, 0.6, alt)), blasen(vP * 0.62 + rand));   /* jung: geschlossen weiß, alt: nur noch dünne Stege */
  float hell = da * vI.y * (1.0 - smoothstep(0.3, 1.0, alt)) * smoothstep(0.0, 0.03, alt) * 0.42;   /* aufgewirbeltes Wasser voller Luftblasen: helles Türkis unter dem Schaum */
  float a = da * steg * vI.y * (1.0 - smoothstep(0.55, 1.0, alt)) * smoothstep(0.0, 0.03, alt); a = smoothstep(0.1, 0.55, a) * 0.92; float al = max(a, hell); if (al < 0.015) discard; vec3 weiss = mix(vec3(0.76, 0.89, 0.93), vec3(0.97, 0.99, 1.0), steg * (1.0 - alt * 0.6)) * (0.25 + 0.75 * uLight), blau = vec3(0.30, 0.62, 0.72) * (0.2 + 0.8 * uLight);
  gl_FragColor = vec4(mix(blau, weiss, clamp(a / al, 0.0, 1.0)), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
class Schaum {
  constructor(scene, engine) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1], 3)); this.engine = engine;
    this.A = new Float32Array(SCH_N * 4); this.B = new Float32Array(SCH_N * 4); this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.aB = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("aA", this.aA); g.setAttribute("aB", this.aB); g.instanceCount = 0; [this.aA, this.aB].forEach((q) => { q.onUpload(() => { q.voll = false; }); });   /* lange nicht gezeichnet: einmal alles statt vieler kleiner Stücke */
    this.mat = new THREE.ShaderMaterial({ vertexShader: SCHAUM_VS, fragmentShader: SCHAUM_FS, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uLight: { value: 1 } }]) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1.5; this.mesh.position.y = -4000; scene.add(this.mesh); this.clear();
  }
  clear() { this.n = 0; this.k = 0; this.O = null; this.geo.instanceCount = 0; }
  /* Ort, Anfangsradius r, Wachstum g (m), Lebensdauer (s), Stärke 0…1 (negativ = Ring), Zeit */
  add(x, z, r, g, life, st, tt) {
    if (!this.O) { this.O = [Math.round(x), Math.round(z)]; this.mesh.position.x = this.O[0]; this.mesh.position.z = this.O[1]; } const i = this.k, o = i * 4; this.k = (i + 1) % SCH_N; this.n = Math.min(SCH_N, this.n + 1);
    this.A[o] = x - this.O[0]; this.A[o + 1] = z - this.O[1]; this.A[o + 2] = r; this.A[o + 3] = g; this.B[o] = tt; this.B[o + 1] = life; this.B[o + 2] = Math.random(); this.B[o + 3] = st;
    [this.aA, this.aB].forEach((q) => { if (q.updateRanges.length > 300) { q.clearUpdateRanges(); q.voll = true; } if (!q.voll) q.addUpdateRange(o, 4); q.needsUpdate = true; }); this.geo.instanceCount = this.n;
  }
  bis(tt, wy) { const u = this.mat.uniforms; u.uT.value = tt; u.uLight.value = licht(this.engine); this.mesh.position.y = this.n && wy > -1e8 ? wy + 0.05 : -4000; }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

/* ---------- Geräusche ---------- */
class Ton {
  constructor() { this.c = null; this.ok = false; }
  start() {
    if (this.ok) return; const c = this.c = audioCtx(); if (!c) return; this.ok = true;
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2.2; }
    this.buf = buf; const out = masterOut(c);
    const loop = (f, q, typ) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = typ || "bandpass"; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out); s.start(); return { s: s, f: fl, g: g }; };
    this.kratz = loop(1800, 0.9); this.rumpel = loop(140, 0.7, "lowpass"); this.feuer = loop(600, 0.5); this.was = loop(850, 0.45); this.out = out;
  }
  /* pro Bild: kratz (Metall schleift, 0…1), hell (Asphalt 1, Erde 0), rumpel (Erde/Gras), feuer (0…1), k = Lautstärke nach Abstand */
  set(kratz, hell, rumpel, feuer, k, an) {
    if (!this.ok) { if (!an || (kratz + rumpel + feuer) < 0.01) return; this.start(); if (!this.ok) return; }
    const t = this.c.currentTime, m = an ? k : 0, flack = 0.7 + 0.3 * Math.random();
    this.kratz.g.gain.setTargetAtTime(clamp(kratz, 0, 1) * 0.55 * m, t, 0.05); this.kratz.f.frequency.setTargetAtTime(900 + 1600 * hell + 600 * kratz, t, 0.1);
    this.rumpel.g.gain.setTargetAtTime(clamp(rumpel, 0, 1) * 0.9 * m, t, 0.06);
    this.feuer.g.gain.setTargetAtTime(clamp(feuer, 0, 1) * 0.35 * m * flack, t, 0.03);
  }
  /* Wasserrauschen (v0.39.9): x = Stärke 0…1 */
  wasser(x, k, an) { if (!this.ok) { if (!an || x < 0.01) return; this.start(); if (!this.ok) return; } const t = this.c.currentTime; this.was.g.gain.setTargetAtTime(an ? clamp(x, 0, 1) * 0.85 * k : 0, t, 0.08); this.was.f.frequency.setTargetAtTime(450 + 1500 * clamp(x, 0, 1), t, 0.12); }
  /* Platschen: heller Schlag, dann langes Zischen herabfallender Tropfen */
  platsch(st, k) {
    const c = this.c, t = c.currentTime, v = clamp(st, 0.05, 1) * k, teil = (typ, f0, f1, dur, g0, t0) => { const s = c.createBufferSource(); s.buffer = this.buf; const fl = c.createBiquadFilter(), g = c.createGain(); fl.type = typ; fl.Q.value = 0.5; fl.frequency.setValueAtTime(f0, t + t0); fl.frequency.exponentialRampToValueAtTime(f1, t + t0 + dur); g.gain.setValueAtTime(0.0001, t + t0); g.gain.linearRampToValueAtTime(Math.max(0.0002, g0 * v), t + t0 + 0.02 + t0 * 0.3); g.gain.exponentialRampToValueAtTime(0.0008, t + t0 + dur); s.connect(fl); fl.connect(g); g.connect(this.out); s.start(t + t0, Math.random()); s.stop(t + t0 + dur + 0.05); };
    teil("lowpass", 900 + 900 * st, 130, 0.5 + 0.6 * st, 1.1, 0); teil("bandpass", 2600, 1100, 0.9 + 1.5 * st, 0.55, 0.05); if (st > 0.35) teil("bandpass", 4200, 2300, 1.2 + 1.3 * st, 0.3, 0.45);
  }
  /* Aufschlag (st 0…1), Explosion (boom = true), Wasser (boom = "w") */
  knall(st, boom, k) {
    if (boom === "w") { if (!this.ok) this.start(); if (this.ok && k > 0) this.platsch(st, k); return; }
    if (!this.ok) this.start(); if (!this.ok) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.buf;
    const fl = c.createBiquadFilter(); fl.type = "lowpass"; const g = c.createGain(), dur = boom ? 3.2 : 0.35 + st * 0.5, v = clamp(st, 0.05, 1) * (boom ? 1.4 : 0.8) * k;
    fl.frequency.setValueAtTime(boom ? 2400 : 1400 + st * 2500, t); fl.frequency.exponentialRampToValueAtTime(boom ? 90 : 220, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    const o = c.createOscillator(), og = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(boom ? 70 : 95, t); o.frequency.exponentialRampToValueAtTime(boom ? 28 : 40, t + dur * 0.8);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(v * (boom ? 1.2 : 0.7), t + 0.01); og.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.8); o.connect(og); og.connect(this.out); o.start(t); o.stop(t + dur);
  }
  stop() { if (!this.ok) return; [this.kratz, this.rumpel, this.feuer, this.was].forEach((L) => { try { L.s.stop(); L.g.disconnect(); } catch (e) {} }); this.ok = false; }
}

/* ---------- Alles zusammen ---------- */
const FARBE = { erde: [0.24, 0.17, 0.11], kratzer: [0.13, 0.13, 0.14], gras: [0.2, 0.16, 0.1] };
export class CrashFx {
  constructor(engine) {
    const sc = engine.scene; this.engine = engine; this.scene = sc;
    this.flamme = new Teilchen(sc, 2200, FLAME_FS, true, engine); this.rauch = new Teilchen(sc, 2200, SMOKE_FS, false, engine);
    this.tropfen = new Teilchen(sc, 5200, TROPF_FS, false, engine, "tropfen"); this.nebel = new Teilchen(sc, 420, NEBEL_FS, false, engine, "nebel"); this.schaum = new Schaum(sc, engine);   /* v0.39.9 */
    this.spuren = new Spuren(sc); this.ton = new Ton(); this.quellen = []; this.wt = new THREE.Vector3(); this.tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3() };
    /* Blechsplitter (v0.37): kleine Trümmer, deren Weg beim Entstehen ganz ausgerechnet wird – sie bleiben liegen und stimmen auch im Replay */
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.55, 0.06, -0.2, 0.05, 0.16, 0.12, 0.55, 0.06, -0.2, 0.3, -0.02, 0.5, 0.05, 0.16, 0.12, -0.5, 0, -0.35, 0.05, 0.16, 0.12, -0.35, 0.02, 0.4, -0.35, 0.02, 0.4, 0.05, 0.16, 0.12, 0.3, -0.02, 0.5], 3)); sg.computeVertexNormals();
    this.schM = new THREE.InstancedMesh(sg, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), 260); this.schM.setColorAt(0, new THREE.Color(1, 1, 1)); this.schM.count = 0; this.schM.frustumCulled = false; this.schM.castShadow = true; this.schM.receiveShadow = true; sc.add(this.schM); this.sch = [];
    /* zwei feste Feuer-Lichter (Helligkeit 0 = aus): die Zahl der Lichter in der Szene ändert sich nie */
    this.lichter = [0, 1].map(() => { const L = new THREE.PointLight(0xFF8A3A, 0, 90, 2); L.layers.enableAll(); sc.add(L); return L; });
  }
  /* v0.36: Effekt-Protokoll fürs Replay. Im Flug (zeit gesetzt) wird jeder Ausstoß mit Zeit gemerkt, im Replay spielt abspielen() ihn wieder ab */
  merk(f, p, v, k, c) { if (this.zeit == null || !(k > 0)) return; if (this.log.length > 40000) this.log.splice(0, 10000); this.log.push({ t: this.zeit, f: f, x: p.x, y: p.y, z: p.z, vx: v ? v.x : 0, vy: v ? v.y : 0, vz: v ? v.z : 0, k: k, c: c }); }
  abspielen(t0, t1) {
    const L = this.log; let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].t <= t0) lo = m + 1; else hi = m; }
    const p = this.lp || (this.lp = new THREE.Vector3()), v = this.lv || (this.lv = new THREE.Vector3());
    for (; lo < L.length && L[lo].t <= t1; lo++) { const e = L[lo]; if (this.nurWasser && e.f !== "spritzer" && e.f !== "gischt" && e.f !== "saeule") continue; p.set(e.x, e.y, e.z); v.set(e.vx, e.vy, e.vz); if (e.f === "explosion") this.explosion(p, e.k, v); else this[e.f](p, v, e.k, e.c); }
  }
  clear() { this.log = []; this.zeit = null; this.sch.length = 0; this.schM.count = 0; this.flamme.clear(); this.rauch.clear(); this.tropfen.clear(); this.nebel.clear(); this.schaum.clear(); this.spuren.clear(); this.quellen.length = 0; this.lichter.forEach((L) => { L.intensity = 0; }); this.blitz = 0; }
  /* Feuerquelle: an = Object3D (Ort lp in dessen Koordinaten) oder null (Welt-Ort wp); k = Stärke 0…1, r = Radius (m), life (s), art: "feuer" | "pool" | "leck" (Kerosin-Nebel, brennt nicht) */
  quelle(o) { const q = Object.assign({ t: 0, t0: 0, k: 1, r: 2, life: 60, art: "feuer", wp: new THREE.Vector3(), acc: 0, accR: 0 }, o); if (q.art !== "leck" && q.tZ == null) q.tZ = q.t0; if (o.wp) q.wp = o.wp.clone(); if (o.lp) q.lp = o.lp.clone(); this.quellen.push(q); return q; }
  splitter(p, v, n, W, tt, kraft) {
    const F = [0xE9EAEC, 0xCBD0D6, 0x9AA1A9, 0x3A3E44, 0xC94C3C], T = this.tmp, g = {};
    for (let i = 0; i < n && this.sch.length < 260; i++) {
      const k = kraft || 1, q = { t0: tt, p: p.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 13 * k + v.x * 0.55, 2 + Math.random() * 8 * k + Math.max(0, v.y) * 0.4, (Math.random() - 0.5) * 13 * k + v.z * 0.55), s: 0.35 + Math.random() * Math.random() * 1.7, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 4 + Math.random() * 9, a0: Math.random() * 6 };
      let tL = 0, x = 0, y = 0, z = 0, gy = 0; do { tL += 0.08; x = p.x + q.v.x * tL; z = p.z + q.v.z * tL; y = p.y + q.v.y * tL - 4.905 * tL * tL; gy = W.ground(x, z, g, y + 1).h; } while (y > gy && tL < 9);
      q.tL = tL; const vh = Math.hypot(q.v.x, q.v.z); q.tS = Math.min(1.3, vh / 14); q.L = new THREE.Vector3(x, gy + 0.05, z); q.E = new THREE.Vector3(x + q.v.x * q.tS * 0.5, 0, z + q.v.z * q.tS * 0.5); q.E.y = W.ground(q.E.x, q.E.z, g, gy + 3).h + 0.06; this.sch.push(q); this.schM.setColorAt(this.sch.length - 1, T.col ? T.col.setHex(F[(Math.random() * F.length) | 0]) : (T.col = new THREE.Color(F[0])));
    }
    this.schM.instanceColor.needsUpdate = true; this.schT = null;
  }
  /* Splitter zur Zeit tt stellen (Flug und Replay) */
  schrott(tt) {
    const M = this.schM, L = this.sch; if (!L.length) { M.count = 0; return; } if (this.schT === tt) return; this.schT = tt;
    const m = this.tmp.sm || (this.tmp.sm = new THREE.Matrix4()), q = this.tmp.sq || (this.tmp.sq = new THREE.Quaternion()), P = this.tmp.sp || (this.tmp.sp = new THREE.Vector3()), s = this.tmp.ss || (this.tmp.ss = new THREE.Vector3());
    L.forEach((X, i) => { const u = tt - X.t0; if (u < 0) { m.makeScale(0, 0, 0); M.setMatrixAt(i, m); return; } if (u < X.tL) { P.copy(X.p).addScaledVector(X.v, u); P.y -= 4.905 * u * u; } else { const f = X.tS > 0 ? Math.min(1, (u - X.tL) / X.tS) : 1; P.copy(X.L).lerp(X.E, 1 - (1 - f) * (1 - f)); } q.setFromAxisAngle(X.ax, X.a0 + X.w * Math.min(u, X.tL + X.tS * 0.5)); m.compose(P, q, s.setScalar(X.s)); M.setMatrixAt(i, m); });
    M.count = L.length; M.instanceMatrix.needsUpdate = true;
  }
  explosion(p, k, v) {
    const T = this.tmp; v = v || T.c.set(0, 0, 0); this.merk("explosion", p, v, k);
    for (let i = 0; i < 70 * k; i++) { const d = T.a.set(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).normalize().multiplyScalar(6 + Math.random() * 20 * k); d.addScaledVector(v, 0.35); const r = Math.random(); this.flamme.add(p, d, { life: 0.7 + Math.random() * 1.1, s0: 2.5 * k, s1: 4 + 7 * k * Math.random(), a: 1, c: r < 0.3 ? FLAMM.gelb : FLAMM.orange, c1: r < 0.6 ? FLAMM.rot : FLAMM.glut, dr: 2.4, up: 3 }); }
    for (let i = 0; i < 46 * k; i++) { const d = T.a.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 13 * k); d.addScaledVector(v, 0.2); const g = 0.13 + Math.random() * 0.1; this.rauch.add(p, d, { life: 4 + Math.random() * 5, s0: 3 * k, s1: 5 + 7 * k * Math.random(), a: 1, c: [g, g * 0.96, g * 0.93], c1: [g + 0.14, g + 0.135, g + 0.13], dr: 1.3, up: 2.2 }); }
    this.blitz = Math.max(this.blitz || 0, k); this.blitzP = p.clone();
  }
  /* Funken (Metall schleift auf Asphalt) */
  funken(p, v, k) { const T = this.tmp; this.merk("funken", p, v, k); for (let i = 0; i < k; i++) { const d = T.a.set((Math.random() - 0.5) * 6, 1 + Math.random() * 4, (Math.random() - 0.5) * 6).addScaledVector(v, 0.7 + Math.random() * 0.3); this.flamme.add(p, d, { life: 0.25 + Math.random() * 0.45, s0: 0.22, s1: 0.08, a: 1, c: [1, 0.9, 0.55], c1: [1, 0.45, 0.1], g: 1, dr: 0.2, st: 2.5, boden: p.y - 0.05 }); } }
  /* Erdbrocken und Staub (Erde/Gras), Farbe c */
  dreck(p, v, k, c) {
    const T = this.tmp, cc = c || FARBE.erde; this.merk("dreck", p, v, k, c);
    for (let i = 0; i < k; i++) { const d = T.a.set((Math.random() - 0.5) * 5, 2 + Math.random() * 5, (Math.random() - 0.5) * 5).addScaledVector(v, 0.5); this.rauch.add(p, d, { life: 0.8 + Math.random() * 0.8, s0: 0.55, s1: 0.4, a: 0.95, c: [cc[0] * 0.8, cc[1] * 0.7, cc[2] * 0.7], g: 1, dr: 0.3, boden: p.y - 0.1 }); }
    for (let i = 0; i < k * 0.6; i++) { const d = T.a.set((Math.random() - 0.5) * 3, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 3).addScaledVector(v, 0.25); this.rauch.add(p, d, { life: 1.4 + Math.random() * 1.8, s0: 0.8, s1: 2 + Math.random() * 2, a: 1, c: [cc[0] * 1.5 + 0.12, cc[1] * 1.5 + 0.1, cc[2] * 1.5 + 0.08], c1: [cc[0] * 1.8 + 0.18, cc[1] * 1.8 + 0.16, cc[2] * 1.8 + 0.13], dr: 1.2, up: 0.4 }); }
  }
  staub(p, v, k) { const T = this.tmp; this.merk("staub", p, v, k); for (let i = 0; i < k; i++) { const d = T.a.set((Math.random() - 0.5) * 6, Math.random() * 3, (Math.random() - 0.5) * 6).addScaledVector(v, 0.3); this.rauch.add(p, d, { life: 1.6 + Math.random() * 2, s0: 1, s1: 2 + Math.random() * 2.4, a: 1, c: [0.55, 0.53, 0.5], c1: [0.68, 0.66, 0.63], dr: 1.2, up: 0.5 }); } }
  blaetter(p, v, k) { const T = this.tmp; this.merk("blaetter", p, v, k); for (let i = 0; i < k; i++) { const d = T.a.set((Math.random() - 0.5) * 7, Math.random() * 4, (Math.random() - 0.5) * 7).addScaledVector(v, 0.3); this.rauch.add(p, d, { life: 1.5 + Math.random() * 2, s0: 0.25, s1: 0.2, a: 0.95, c: [0.16, 0.28, 0.1], c1: [0.2, 0.26, 0.1], g: 0.25, dr: 1.5, boden: p.y - 30 }); } }
  // ---------- Wasser (v0.39.9) ----------
  wasserStand(wy, tt) { this.wy = wy; this.schaum.bis(tt, wy); }
  /* Spritzwasser: k Tropfen an p; c = [Querrichtung x, z, halbe Breite, Tempo nach oben, Tropfengröße, Seite (−1/0/1)] */
  spritzer(p, v, k, c) {
    this.merk("spritzer", p, v, k, c); const T = this.tmp, wy = p.y;
    for (let i = 0; i < k * 2; i++) {
      const sd = c[5] || (Math.random() < 0.5 ? 1 : -1), w = Math.random(), up = c[3] * (0.35 + 0.9 * Math.random()), aus = c[3] * (0.25 + 0.75 * Math.random()) * sd, o = T.b.set(p.x + c[0] * c[2] * sd * (0.5 + 0.5 * w), wy, p.z + c[1] * c[2] * sd * (0.5 + 0.5 * w)), mit = 0.35 + 0.45 * Math.random();
      const d = T.a.set(v.x * mit + c[0] * aus + (Math.random() - 0.5) * 2, up, v.z * mit + c[1] * aus + (Math.random() - 0.5) * 2), g = Math.random(), s = c[4] * (0.3 + 1.0 * Math.pow(Math.random(), 3));
      this.tropfen.add(o, d, { life: 0.7 + up * 0.2, s0: s, s1: s * (0.7 + 0.3 * g), a: 1, c: [0.86 + 0.1 * g, 0.94 + 0.04 * g, 0.98], c1: [0.72 + 0.16 * g, 0.86 + 0.08 * g, 0.93], g: 1, dr: 0.55, st: 0.7 * g, boden: wy });
    }
  }
  /* Sprühnebel: große helle Fetzen, die kurz in der Luft stehen und mit dem Wind ziehen */
  gischt(p, v, k) { this.merk("gischt", p, v, k); const T = this.tmp; for (let i = 0; i < k; i++) { const d = T.a.set((Math.random() - 0.5) * 5 + v.x * 0.35, 1.5 + Math.random() * 3.5, (Math.random() - 0.5) * 5 + v.z * 0.35); this.nebel.add(p, d, { life: 1.3 + Math.random() * 1.8, s0: 1.4, s1: 3.5 + Math.random() * 4.5, a: 1, c: [0.9, 0.95, 0.98], c1: [0.95, 0.98, 1], g: 0.18, dr: 1.3, boden: p.y - 0.5 }); } }
  /* Einschlag: Wasserkrone nach außen, Säule in der Mitte, Nebel. k 0…1,3, br = halbe Breite des Teils */
  saeule(p, v, k, br) {
    this.merk("saeule", p, v, k, br); const T = this.tmp, wy = p.y, n = Math.round(20 + 130 * k), H = 4 + 13 * k;
    for (let i = 0; i < n; i++) { const w = Math.random() * 6.283, mi = Math.random() < 0.4, r = br * (mi ? 0.5 * Math.random() : 0.8 + 0.4 * Math.random()), up = H * (mi ? 0.7 + 0.6 * Math.random() : 0.4 + 0.5 * Math.random()), aus = (mi ? 0.12 : 0.55) * H * (0.5 + 0.7 * Math.random()), o = T.b.set(p.x + Math.cos(w) * r, wy, p.z + Math.sin(w) * r), d = T.a.set(Math.cos(w) * aus + v.x * 0.4, up, Math.sin(w) * aus + v.z * 0.4), g = Math.random(), s = (0.3 + 0.5 * k) * (0.35 + 1.1 * Math.pow(Math.random(), 2.5));
      this.tropfen.add(o, d, { life: 0.8 + up * 0.21, s0: s, s1: s * (0.7 + 0.3 * g), a: 1, c: [0.88 + 0.1 * g, 0.95, 0.99], c1: [0.74 + 0.18 * g, 0.88 + 0.07 * g, 0.94], g: 1, dr: 0.3, st: 0.8 * g, boden: wy }); }
    const L = this.zeit; this.zeit = null; this.gischt(p, v, Math.round(12 * k)); this.zeit = L;
  }
  /* Replay-Sprung: die letzten Sekunden Spritzwasser vorrechnen */
  vorspulen(tt, wind) { let a = tt - 2.4; const z = this.zeit; this.zeit = null; for (let i = 0; i < 24; i++, a += 0.1) { this.nurWasser = true; this.abspielen(a, a + 0.1); this.nurWasser = false; this.tropfen.update(0.1, wind); this.nebel.update(0.1, wind); } this.zeit = z; }
  /* Bodenspur von a nach b; art: "erde" (Gelände) oder "kratzer" (Asphalt) */
  spur(a, b, w, art, time) { if (this.merkSpur) this.merkSpur(a, b, w, art); this.spuren.add(a.x, a.y, a.z, b.x, b.y, b.z, w, FARBE[art] || FARBE.erde, time); }
  ort(q, out) { if (q.sb && this.sb && this.sb.zeigt) return this.sb.ort(q.sb, out); if (q.an) { q.an.updateWorldMatrix(true, false); return out.copy(q.lp).applyMatrix4(q.an.matrixWorld); } return out.copy(q.wp); }
  /* pro Bild: Quellen ausstoßen lassen, Teilchen bewegen, Lichter auf die stärksten Feuer; zeit = Replay-Zeit (nur Quellen, die da brennen) */
  update(dt, windAt, cam, zeit) {
    const T = this.tmp, P = T.b, best = [];
    this.quellen.forEach((q) => {
      const aktiv = zeit == null ? q.t < q.life : (zeit >= q.t0 && zeit < q.t0 + q.life); if (zeit == null) q.t += dt; if (!aktiv) return;
      const age = zeit == null ? q.t : zeit - q.t0, env = sst(0, q.art === "pool" ? 3 : 0.4, age) * (1 - sst(q.life * 0.7, q.life, age)), k = q.k * env; if (k < 0.01) return;
      this.ort(q, P); const r = q.art === "pool" ? q.r * (0.4 + 0.6 * sst(0, 8, age)) : q.r;
      const brennt = q.art !== "leck" || (q.tZ != null && (zeit == null || zeit >= q.tZ));
      if (!brennt) {   /* Kerosin-Nebel: weißer Schleier, brennt (noch) nicht */
        q.acc += dt * 40 * k; while (q.acc >= 1) { q.acc--; this.rauch.add(T.a.copy(P).add(T.c.set((Math.random() - 0.5) * r, (Math.random() - 0.5) * r * 0.5, (Math.random() - 0.5) * r)), T.c.set((Math.random() - 0.5) * 2, -0.5, (Math.random() - 0.5) * 2), { life: 1.2 + Math.random(), s0: 0.6, s1: 3, a: 0.28 * k, c: [0.86, 0.88, 0.9], dr: 2.5 }); }
        return;
      }
      q.acc += dt * (12 + 13 * r) * k; q.accR += dt * (2.2 + 2.2 * r) * k;
      while (q.acc >= 1) {   /* Flammen: außen orange/rot, innen kleinere gelbe – klare Farben, eckige Tropfen */
        q.acc--; const inn = Math.random() < 0.4, w = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * (q.art === "pool" ? 1 : 0.6) * (inn ? 0.55 : 1), o = T.a.set(Math.cos(w) * d, Math.random() * 0.25 * r, Math.sin(w) * d).add(P), hoch = 1 - 0.6 * d / Math.max(0.5, r);
        this.flamme.add(o, T.c.set((Math.random() - 0.5) * 0.8, (2.2 + Math.random() * 2.2 * Math.sqrt(Math.min(r, 6))) * (0.5 + 0.7 * hoch), (Math.random() - 0.5) * 0.8), { life: 0.45 + Math.random() * 0.55, s0: (inn ? 0.7 : 1.15) * (0.7 + 0.42 * Math.min(r, 5) + 0.12 * Math.max(0, r - 5)), s1: 0.35 + 0.18 * r, a: 1, c: inn ? FLAMM.gelb : FLAMM.orange, c1: inn ? FLAMM.orange : FLAMM.rot, dr: 1.1, up: 3 + Math.min(r, 5), st: 0.5 + Math.random() * 0.8 });
      }
      while (q.accR >= 1) { q.accR--; const g = 0.12 + Math.random() * 0.09, o = T.a.set((Math.random() - 0.5) * r, r * 0.9 + Math.random() * r, (Math.random() - 0.5) * r).add(P); this.rauch.add(o, T.c.set((Math.random() - 0.5) * 1.2, 3 + Math.random() * 2.5, (Math.random() - 0.5) * 1.2), { life: 5 + Math.random() * 4.5, s0: 0.8 + r * 0.45, s1: 2.6 + r * 1.5 * (0.6 + Math.random() * 0.7), a: 1, c: [g, g * 0.97, g * 0.95], c1: [g + 0.16, g + 0.155, g + 0.15], dr: 0.6, up: 1.5 }); }
      best.push({ p: P.clone(), k: k * (0.5 + r / 3), d: cam ? cam.position.distanceTo(P) : 0 });
    });
    best.sort((a, b) => b.k / (20 + b.d) - a.k / (20 + a.d));
    this.lichter.forEach((L, i) => { const q = best[i]; if (!q) { L.intensity = 0; return; } L.position.copy(q.p); L.position.y += 2; L.intensity = clamp(q.k, 0, 3) * 450 * (0.8 + 0.4 * Math.random()); L.distance = 60 + 40 * q.k; });
    if (this.blitz > 0.01) { const L = this.lichter[1]; L.position.copy(this.blitzP); L.intensity = Math.max(L.intensity, this.blitz * 9000); L.distance = 220; this.blitz *= Math.exp(-dt * 3.5); }
    this.feuerSumme = best.reduce((s, q) => s + q.k / (1 + q.d / 60), 0);
    if (windAt && cam) windAt(cam.position, this.wt); else this.wt.set(0, 0, 0);
    this.flamme.update(dt, this.wt); this.rauch.update(dt, this.wt); this.tropfen.update(dt, this.wt); this.nebel.update(dt, this.wt);
  }
  dispose() { this.flamme.dispose(); this.rauch.dispose(); this.tropfen.dispose(); this.nebel.dispose(); this.schaum.dispose(); this.spuren.dispose(); this.ton.stop(); this.schM.parent && this.schM.parent.remove(this.schM); this.schM.geometry.dispose(); this.schM.material.dispose(); this.lichter.forEach((L) => L.parent && L.parent.remove(L)); }
}
