// ===== regen.js · Regen an der Kamera (seit Euro Flight Simulator v0.70) =====
// Wie stark es regnet, sagt wolken.js (Wert an der Kamera). Tropfen: Striche in einem Würfel um die Kamera, die in der Welt fallen; je schneller man fliegt, desto flacher und länger werden sie.
// Gezeichnet wird erst über dem fertigen Bild (sonst lägen die Wolken darüber), verdeckt nach der Tiefe der Spielwelt. Der Innenraum des Flugzeugs kommt danach und deckt sie ab.
import * as THREE from "three";
import { clamp } from "ef/core.js";
import { GQ } from "ef/grafikwerte.js";
import { audioCtx, masterOut } from "ef/jetsound.js";

const N = 6400, BOX = 46;   /* 100 % in der Grafik-Tabelle = 3200 Tropfen */
const VS = `attribute vec4 at; uniform vec3 uOff, uZug; varying float vA;
void main() { vec3 p = (fract(at.xyz + uOff) - 0.5) * ${BOX.toFixed(1)}; float d = length(p); vec4 v = viewMatrix * vec4(cameraPosition + p + uZug * at.w, 1.0); vA = (1.0 - smoothstep(${(BOX * 0.3).toFixed(1)}, ${(BOX * 0.5).toFixed(1)}, d)) * smoothstep(0.6, 2.5, -v.z) * (0.45 + 0.55 * at.w); gl_Position = projectionMatrix * v; }`;
const FS = `uniform float uA, uTief; uniform vec3 uCol; uniform sampler2D tTief; uniform vec2 uRes; varying float vA;
void main() { if (uTief > 0.5 && texture2D(tTief, gl_FragCoord.xy / uRes).x < gl_FragCoord.z) discard; gl_FragColor = vec4(uCol, uA * vA); }`;
export class Regen {
  /* o.ton(): 0…1 wie laut der Regen zu hören sein darf (0 = Ton aus), o.dumpf(): 0…1 wie gedämpft (im Cockpit) */
  constructor(engine, o) {
    this.e = engine; this.o = o || {}; this.k = 0; this.off = [0, 0, 0]; this.scene = new THREE.Scene(); const P = new Float32Array(N * 2 * 4), z = new Float32Array(N * 2 * 3); for (let i = 0; i < N; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); P.set([a, b, c, 0, a, b, c, 1], i * 8); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(z, 3)); g.setAttribute("at", new THREE.BufferAttribute(P, 4)); this.U = { uOff: { value: new THREE.Vector3() }, uZug: { value: new THREE.Vector3() }, uA: { value: 0 }, uCol: { value: new THREE.Vector3(0.8, 0.85, 0.92) }, tTief: { value: null }, uTief: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
    this.m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.U, transparent: true, depthTest: false, depthWrite: false })); this.m.frustumCulled = false; this.scene.add(this.m); engine.regen = this;
  }
  update(dt) {
    const e = this.e, c = e.camera.position, I = e.style && e.style.wkInfo, ziel = I ? clamp(I.regen * 1.15, 0, 1) : 0; this.k += (ziel - this.k) * (1 - Math.exp(-dt * 1.2)); if (this.k < 0.004) this.k = ziel < 0.004 ? 0 : this.k;
    if (!this.c) this.c = c.clone(); const v = [0, 1, 2].map((i) => { const q = dt > 0 ? (c.getComponent(i) - this.c.getComponent(i)) / dt : 0; return Math.abs(q) > 700 ? 0 : q; }); this.c.copy(c); this.v = (this.v || [0, 0, 0]).map((a, i) => a + (v[i] - a) * Math.min(1, dt * 8));
    const w = e.windRegen || [3, 2], f = [w[0], -9.5, w[1]]; this.off = this.off.map((a, i) => (((a + (f[i] * dt) / BOX) % 1) + 1) % 1); const O = this.U.uOff.value, m = (a) => ((a % 1) + 1) % 1; O.set(m(this.off[0] - c.x / BOX), m(this.off[1] - c.y / BOX), m(this.off[2] - c.z / BOX));
    const r = f.map((a, i) => a - this.v[i]), l = Math.hypot(r[0], r[1], r[2]) || 1, L = clamp(l * 0.034, 0.3, 5.5); this.U.uZug.value.set(r[0] / l * L, r[1] / l * L, r[2] / l * L); const tg = e.tagK == null ? 1 : e.tagK; this.U.uCol.value.set(0.8, 0.85, 0.92).multiplyScalar(0.25 + 0.75 * tg); this.m.geometry.setDrawRange(0, Math.round(Math.min(N, N * GQ.regen / 200 * (0.25 + 0.75 * this.k))) * 2); this.dach = e.innenK == null ? 0 : 1 - clamp((e.innenK - 0.85) / 0.13, 0, 1); this.U.uA.value = this.k * 0.34 * (1 - this.dach);   /* unter einem Hallendach fallen keine Tropfen, man hört sie nur */ this.klang(dt);
  }
  zeichnen(r, cam, tief) {
    if ((this.k < 0.01 || this.dach > 0.98) && !r._trocken) return; const U = this.U; r.getDrawingBufferSize(U.uRes.value); U.tTief.value = tief || null; U.uTief.value = tief ? 1 : 0; const ac = r.autoClear, sm = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(null); r.render(this.scene, cam); r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
  klang() {
    const laut = this.k > 0.01 && this.o.ton ? clamp(this.o.ton(), 0, 1) * this.k : 0; if (!laut && !this.g) return; const c = audioCtx(); if (!c) return;
    if (!this.g) {   /* Rauschen, 3 s als Schleife: tiefes Prasseln und helles Zischen */
      const n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let a = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = a * 0.86 + w * 0.14; d[i] = a * 1.6 + w * 0.22 + (Math.random() < 0.0016 ? (Math.random() - 0.5) * 1.3 : 0); } for (let i = 0; i < 2000; i++) d[i] = d[i] * (i / 2000) + d[n - 2000 + i] * (1 - i / 2000);
      const s = this.s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = 3 - 2000 / c.sampleRate; const f = this.f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 7000; const g = this.g = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(masterOut(c)); s.start();
    }
    const D = Math.max(this.o.dumpf ? clamp(this.o.dumpf(), 0, 1) : 0, (this.dach || 0) * 0.8); this.g.gain.setTargetAtTime(laut * (0.26 - 0.1 * D), c.currentTime, 0.3); this.f.frequency.setTargetAtTime(7000 - 5400 * D, c.currentTime, 0.2);
  }
  dispose() { if (this.s) { try { this.s.stop(); this.g.disconnect(); } catch (e) {} } this.m.geometry.dispose(); this.m.material.dispose(); if (this.e.regen === this) this.e.regen = null; }
}
