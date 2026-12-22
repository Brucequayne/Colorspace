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
const R_N = 2600;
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
float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rh(i), rh(i + vec2(1.0, 0.0)), f.x), mix(rh(i + vec2(0.0, 1.0)), rh(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float r = length(vUv); if (r > 1.0) discard;
  /* v0.37: ausgefranste Schwaden (Rauschen frisst den Rand an), Helligkeit in weichen Stufen = leicht gezeichnet */
  vec2 q = vUv * 1.7 + vD.y * 37.0; float n = rn(q) * 0.62 + rn(q * 2.3 + 5.0) * 0.38, k = (1.0 - r) * 1.25 - n * 0.55 + 0.12, a = smoothstep(0.02, 0.5, k) * vD.x;
  if (a < 0.004) discard;
  float h = 0.86 + 0.14 * floor(clamp(k * 1.4 + 0.3 * n, 0.0, 1.0) * 3.0) / 3.0;
  vec3 col = vec3(0.86, 0.86, 0.85) * (0.35 + 0.65 * uLight) * h;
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
  clear() { this.pts = []; this.sw = []; this.geo.instanceCount = 0; this.muster = null; }
  /* v0.37: Jede Landung bekommt ein eigenes Muster: 0 = Triebwerks-Säulen (senkrechte Wirbel), 1 = Walzen (liegende Wirbelpaare entlang der Bahn),
     2 = freie Schwaden (nur Umgebungsluft: große, weiche Schleifen), 3 = Mischung */
  neuesMuster() { const r = Math.random(); this.muster = { art: r < 0.32 ? 0 : r < 0.58 ? 1 : r < 0.8 ? 2 : 3, a: Math.random() * 9, b: Math.random() * 9, c: Math.random() * 9, k: 0.8 + Math.random() * 0.6, l: 0.75 + Math.random() * 0.6 }; this.mT = 0; }
  /* Wirbelfeld der Luft (divergenzfrei, damit der Rauch sich dreht und faltet statt auseinanderzulaufen): drei Größen übereinander, langsam veränderlich */
  luft(p, tt, o) {
    const M = this.muster, s = M.l, x = p.x, y = p.y * 1.3, z = p.z, t1 = tt * 0.5; let u = 0, v = 0, w = 0;
    const F = (k, A, a, b, c) => { const X = x * k + a + t1 * 0.6, Y = y * k + b - t1 * 0.4, Z = z * k + c + t1 * 0.5; u += A * (Math.sin(Z) + 0.8 * Math.cos(Y)); v += A * 0.75 * (Math.sin(X) + Math.cos(Z)); w += A * (0.8 * Math.sin(Y) + Math.cos(X)); };
    F(0.3 * s, 1.9, M.a, M.b, M.c); F(0.75 * s, 1.5, M.c, M.a + 2, M.b); F(1.7 * s, 0.75, M.b + 1, M.c, M.a + 4); return o.set(u, v, w);
  }
  /* Rauch an der Aufsetzstelle p ausstoßen: vg = Geschwindigkeit des Flugzeugs (Welt), k = Stärke 0–1, n = Anzahl Puffs */
  emit(p, vg, k, n) {
    if (!this.muster || (this.mT > 6 && !this.pts.length)) this.neuesMuster(); this.vg = (this.vg || new THREE.Vector3()).copy(vg);
    for (let i = 0; i < n && this.pts.length < R_N; i++) {
      const life = 4.5 + Math.random() * 2.5, sp = 1.2 + Math.random() * 1.8, a = Math.random() * 6.283;
      this.pts.push({ p: new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.25 + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.8), v: new THREE.Vector3(vg.x * (0.06 + 0.26 * Math.random()) + Math.cos(a) * sp, 0.7 + Math.random() * 1.8, vg.z * (0.06 + 0.26 * Math.random()) + Math.sin(a) * sp), age: 0, y0: p.y + 0.2, life: life, s0: 0.4 + Math.random() * 0.5, g: 0.9 + Math.random() * 1.7, a0: (0.36 + Math.random() * 0.2) * k, sd: Math.random() });
    }
  }
  /* senkrechter Wirbel durch den Triebwerksstrahl (nur Jets): Mitte c, Drehsinn dir (±1), nach delay Sekunden */
  wirbel(c, dir, k, delay) {
    const M = this.muster || (this.neuesMuster(), this.muster); if (M.art === 2 || (M.art === 3 && Math.random() < 0.4)) return;
    if (M.art === 1 || (M.art === 3 && Math.random() < 0.5)) {   /* Walzenpaar: Achse entlang der Rollrichtung, gegenläufig */
      const v = this.vg || new THREE.Vector3(0, 0, 1), l = Math.hypot(v.x, v.z) || 1, ax = new THREE.Vector3(v.x / l, 0.12, v.z / l).normalize(), sd = new THREE.Vector3(-ax.z, 0, ax.x), R = 2.2 + Math.random() * 1.2;
      [-1, 1].forEach((s) => this.sw.push({ c: c.clone().addScaledVector(sd, s * R * 1.1).add(new THREE.Vector3(0, R * 0.9, 0)), t: -delay * (0.7 + Math.random() * 0.8), dir: s, k: k * 0.85, R: R, ax: ax })); return;
    }
    this.sw.push({ c: c.clone(), t: -delay, dir: dir * (Math.random() < 0.2 ? -1 : 1), k: k * (0.8 + Math.random() * 0.5), R: 2.6 + Math.random() * 2.4 });
  }
  update(dt, windAt) {
    this.mat.uniforms.uLight.value = licht(this.engine);
    const T = this.tmp, SW = this.sw, M = this.muster; this.mT = (this.mT || 0) + dt; const TL = this.tmp.l || (this.tmp.l = new THREE.Vector3()), frei = M ? M.k * (M.art === 2 ? 1.5 : M.art === 3 ? 1.1 : 0.85) : 0;
    for (let j = SW.length - 1; j >= 0; j--) { const s = SW[j]; s.t += dt; if (s.t > 5) { SW.splice(j, 1); continue; } windAt(s.c, T.w); s.c.addScaledVector(T.w, dt * 0.8); }
    const L = this.pts;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.age += dt; if (q.age > q.life) { L.splice(i, 1); continue; }
      windAt(q.p, T.w); const dr = Math.min(1, dt * 1.5); q.v.x += (T.w.x - q.v.x) * dr; q.v.z += (T.w.z - q.v.z) * dr; q.v.y += (0.22 - q.v.y * 0.6) * dt;   /* Luft zieht den Rauch mit, leichter Auftrieb */
      if (M) { const kw = 1.7 * frei * sst(0.08, 0.6, q.age) * (1 - 0.6 * sst(2, 5.5, q.age)), bl = Math.min(1, dt * 4); this.luft(q.p, this.mT, TL); q.v.x += (T.w.x + TL.x * kw - q.v.x) * bl; q.v.z += (T.w.z + TL.z * kw - q.v.z) * bl; q.v.y += (0.35 + TL.y * kw * 0.8 - q.v.y) * bl * 0.8; }
      SW.forEach((s) => {   /* Wirbel: Drehung um eine senkrechte Achse (stark in der Nähe von R), Sog nach innen, Aufwind */
        if (s.t <= 0) return;
        if (s.ax) {   /* liegende Walze */
          const D = T.d.copy(q.p).sub(s.c); D.addScaledVector(s.ax, -D.dot(s.ax)); const r = Math.max(0.3, D.length()); if (r > s.R * 3.5) return; const en = sst(0, 0.3, s.t) * Math.exp(-s.t / 2.6) * s.k, vt = 12 * en * (r / s.R) * Math.exp(1 - r / s.R), bl = Math.min(1, dt * 4 * en); TL.crossVectors(s.ax, D).multiplyScalar(vt * s.dir / r).addScaledVector(D, -vt * 0.25 / r); q.v.x += (TL.x - q.v.x) * bl; q.v.y += (TL.y - q.v.y) * bl; q.v.z += (TL.z - q.v.z) * bl; return;
        }
        const env = sst(0, 0.3, s.t) * Math.exp(-s.t / 2.2) * s.k, d = T.d.set(q.p.x - s.c.x, 0, q.p.z - s.c.z), r = Math.max(0.3, d.length()); if (r > s.R * 5) return;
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

/* ---------- Kondensation über den Tragflächen (v0.37) ----------
   Beim Abheben sinkt der Druck über dem Flügel; in feuchter Luft blitzen dort kurz kleine Wolken auf. Passiert bei etwa jedem zweiten Start (Flight.konds:
   Liste der Starts mit Zufall), pulsiert, reißt ab und kommt wieder. Bälle sitzen auf der Flügeloberseite und strömen nach hinten weg. */
const K_N = 420;
/* Kondens-Schleier (v0.38): wie RVS, aber quer zur Flugzeug-Hochachse auf die Hälfte flachgedrückt – die Schwaden liegen auf dem Flügel statt als Kugeln darüber */
const KVS = RVS.replace("void main() {", "uniform vec3 uUp;\nvoid main() {").replace("mv.xy += position.xy * aD.x;", "vec2 h = (viewMatrix * vec4(uUp, 0.0)).xy; float hl = length(h); vec2 hn = hl > 0.001 ? h / hl : vec2(0.0, 1.0); vec2 e = position.xy; e -= hn * dot(e, hn) * (0.5 * hl); mv.xy += e * aD.x;");
export class Kondens {
  constructor(scene, engine, mdl, cg) {
    this.scene = scene; this.engine = engine; this.t = 0; const W = new Map(); mdl.wing.p.forEach((q) => { const k = Math.round(Math.abs(q[0]) * 4) / 4; let e = W.get(k); if (!e) W.set(k, (e = { x: Math.abs(q[0]), z0: 1e9, z1: -1e9, y: -1e9 })); e.z0 = Math.min(e.z0, q[2]); e.z1 = Math.max(e.z1, q[2]); e.y = Math.max(e.y, q[1]); });
    this.L = Array.from(W.values()).filter((e) => e.z1 - e.z0 > 0.3).sort((a, b) => a.x - b.x); this.cg = cg; let r = 1; mdl.body.p.forEach((q) => { r = Math.max(r, Math.abs(q[0])); }); this.x0 = r + 0.2; this.x1 = this.L.length ? this.L[this.L.length - 1].x : r + 1;
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.P = new Float32Array(K_N * 3); this.D = new Float32Array(K_N * 4); this.aP = new THREE.InstancedBufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage); this.aD = new THREE.InstancedBufferAttribute(this.D, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("aP", this.aP); g.setAttribute("aD", this.aD); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: KVS, fragmentShader: RFS.replace("vec3(0.86, 0.86, 0.85)", "mix(vec3(0.70, 0.78, 0.88), vec3(1.0), smoothstep(0.1, 0.75, k))"), transparent: true, depthWrite: false, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: 1 }, uUp: { value: new THREE.Vector3(0, 1, 0) } }]) });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
    this.b = []; for (let i = 0; i < K_N; i++) this.b.push({ a: 1, l: 1, x: 0, f: 0, s: i % 2 ? 1 : -1, r: Math.random(), al: 0, h: 0 }); this.v = new THREE.Vector3();
  }
  /* Flügeloberseite an |x|, f = 0 Vorderkante … 1 Hinterkante */
  ort(x, f, o) { const L = this.L; let i = 0; while (i < L.length - 2 && x > L[i + 1].x) i++; const A = L[i], B = L[Math.min(i + 1, L.length - 1)], u = B.x > A.x ? clampK((x - A.x) / (B.x - A.x)) : 0, z0 = A.z0 + (B.z0 - A.z0) * u, z1 = A.z1 + (B.z1 - A.z1) * u, y = A.y + (B.y - A.y) * u; o.set(x, y - Math.max(0, f - 0.45) * (z1 - z0) * 0.05, z1 - (z1 - z0) * f); o.c = z1 - z0; return o; }
  /* k = Stärke 0…1, p/q = Lage des Flugzeugs, V = Tempo, defAt = Flügelbiegung */
  update(dt, k, p, q, defAt) {
    this.mat.uniforms.uLight.value = licht(this.engine); this.t += dt * 2; this.mat.uniforms.uUp.value.set(0, 1, 0).applyQuaternion(q); let n = 0, an = false; const t = this.t;
    this.b.forEach((b) => {
      b.a += dt * 2 / b.l; if (b.a >= 1) {
        const x = this.x0 + (this.x1 - this.x0) * (0.03 + 0.72 * Math.pow(Math.random(), 1.3)), fl = 0.5 + 0.5 * Math.sin(x * 0.9 + t * 1.7 + b.s) * Math.sin(t * 2.6 + x * 0.33), an2 = k > 0.02 && Math.random() < k * 1.25 && fl > 0.62 - 0.55 * k;
        b.a = 0; b.l = 0.22 + Math.random() * 0.38; b.x = x; b.f = 0.12 + Math.random() * 0.33; b.al = an2 ? (0.35 + 0.65 * fl) * Math.min(1, k * 1.3) : 0; b.h = Math.random(); b.d = 0.25 + Math.random() * 0.4;
      }
      if (b.al <= 0) return; an = true; const f = b.f + b.d * b.a, o = this.ort(b.x, Math.min(1.25, f), this.v), i = n * 3, j = n * 4, sz = o.c * (0.16 + 0.14 * b.h); o.y += (defAt ? defAt(b.x) : 0) + sz * (0.17 + 0.13 * b.a) + 0.04 + b.h * 0.08; o.x *= b.s; o.x -= this.cg[0]; o.y -= this.cg[1]; o.z -= this.cg[2]; o.applyQuaternion(q).add(p);
      this.P[i] = o.x; this.P[i + 1] = o.y; this.P[i + 2] = o.z; this.D[j] = sz * (1.1 + 1.0 * b.a); this.D[j + 1] = b.al * 0.62 * sst(0, 0.25, b.a) * (1 - sst(0.45, 1, b.a)); this.D[j + 2] = b.r; this.D[j + 3] = b.a; n++;
    });
    this.geo.instanceCount = n; this.mesh.visible = an; if (n) { this.aP.needsUpdate = true; this.aD.needsUpdate = true; }
  }
  clear() { this.b.forEach((b) => { b.al = 0; b.a = Math.random(); }); this.geo.instanceCount = 0; }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
const clampK = (x) => Math.max(0, Math.min(1, x));
