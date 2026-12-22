// ===== engine.js · The Rivals: Renderer, Szene, Kamera, Himmel (Verlauf + Sonne im Shader), Licht, Nebel, Schatten, Boden =====
// Grundlage: PolyRunner-Engine. Neu: feste Tageszeit je Map (kein Zyklus im Spiel), lineare Sichtweite für den Style-Editor,
// Bild-Pipeline mit Tiefe für Volumen (volumes.js) und Style-Nachbearbeitung (style.js).
import * as THREE from "three";
import { clamp, lerp, DEG } from "riv/core.js";
import { BAKE_U } from "riv/textures.js";

const C = (h) => new THREE.Color(h);
const SKY = { day: [C("#3C83D4"), C("#BBD7EE")], low: [C("#4A5F96"), C("#F2A970")], dusk: [C("#1A2246"), C("#6B4660")], night: [C("#060A18"), C("#141D33")] };

export { concrete } from "riv/textures.js";

export class Engine {
  constructor(host) {
    this.host = host;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = "riv-cv"; r.domElement.tabIndex = 0; host.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.04, 1200);
    this.camera.layers.enable(1);   // Ebene 1: Hilfsobjekte des Editors (Lichter, Volumen-Rahmen), werden beim Backen ausgeblendet
    this.env = { time: 15, cycle: false, speed: 1 };
    this.q = { shadows: true, scale: 1 };
    this.skyU = { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSunA: { value: 1 }, uMoon: { value: 0 }, uSunS: { value: 1 }, uGlow: { value: 1 } };
    const sm = new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }",
      fragmentShader: "uniform vec3 uZen, uHor, uSun, uSunC; uniform float uSunA, uMoon, uSunS, uGlow; varying vec3 vD;\n" +
        "void main(){ vec3 d = normalize(vD); float y = d.y;\n" +
        " vec3 c = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.5));\n" +
        " if (y < 0.0) c = uHor * 0.96;\n" +
        " float s = max(dot(d, uSun), 0.0);\n" +
        " c += uSunC * (pow(s, 6.0) * 0.12 + pow(s, 60.0) * 0.25) * uSunA * uGlow;\n" +
        " float k = 1.0 - (1.0 - 0.99965) * uSunS; c = mix(c, vec3(1.0, 0.98, 0.92), smoothstep(k - 0.0002 * uSunS, k, s) * uSunA * step(0.01, uSunS));\n" +
        " float m = max(dot(d, -uSun), 0.0); c = mix(c, vec3(0.86, 0.9, 1.0), smoothstep(0.99965, 0.9998, m) * uMoon);\n" +
        " gl_FragColor = vec4(c, 1.0);\n #include <colorspace_fragment>\n }"
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), sm);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.skyZen = this.skyU.uZen.value; this.skyHor = this.skyU.uHor.value;
    this.hemi = new THREE.HemisphereLight(0xC8DDF2, 0x8A8478, 1.0); this.scene.add(this.hemi);
    const s = this.sun = new THREE.DirectionalLight(0xFFFFFF, 2.4);
    s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
    const sc = s.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 1; sc.far = 500;
    s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03;
    this.scene.add(s); this.scene.add(s.target);
    this.scene.fog = new THREE.Fog(0xBBD7EE, 90, 700);
    this.fogBase = { near: 90, far: 700 };
    const g = new THREE.PlaneGeometry(4000, 4000); g.rotateX(-Math.PI / 2);
    this.groundMat = null; this.ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xD6D1C6, roughness: 0.95 }));
    this.ground.receiveShadow = true; this.ground.name = "ground"; this.scene.add(this.ground);
    this.focusAt = new THREE.Vector3();
    this.ticks = []; this.passes = [];   // passes: Zusatz-Schritte nach dem Szenenbild (Volumen), je (renderer, farbe, tiefe) → farbe
    this.sunDir = new THREE.Vector3(0, 1, 0); this.lightDir = new THREE.Vector3(0, 1, 0);
    this.style = null;   // StyleSystem (style.js), setzt main.js
    this.setEnv({});
    this.resize();
  }
  // Uhrzeit 0–24 (wie PolyRunner), dazu Sonnenrichtung (Azimut) je Map
  setEnv(o) {
    Object.assign(this.env, o);
    const h = ((this.env.time % 24) + 24) % 24, day = (h - 6) / 12, el = Math.sin(day * Math.PI) * 58 * DEG, az = day * Math.PI + (this.env.az || 0) * DEG;
    const up = Math.sin(el);
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), up, -Math.sin(az) * Math.cos(el) * 0.6 - 0.25 * Math.cos(el)).normalize();
    this.sunDir.copy(dir);
    const night = dir.y < -0.06;
    const k = clamp(up / 0.35, 0, 1), kd = clamp((up + 0.14) / 0.17, 0, 1);
    const zen = new THREE.Color(), hor = new THREE.Color();
    if (k > 0) { zen.lerpColors(SKY.low[0], SKY.day[0], k); hor.lerpColors(SKY.low[1], SKY.day[1], k); }
    else { zen.lerpColors(SKY.dusk[0], SKY.low[0], kd); hor.lerpColors(SKY.dusk[1], SKY.low[1], kd); if (up < 0) { const kn = clamp(-up / 0.2, 0, 1); zen.lerp(SKY.night[0], kn); hor.lerp(SKY.night[1], kn); } }
    const warm = new THREE.Color(0xFFFFFF).lerp(new THREE.Color(0xFF9A55), 1 - k);
    this.skyU.uZen.value.copy(zen); this.skyU.uHor.value.copy(hor); this.skyU.uSun.value.copy(dir);
    this.skyU.uSunC.value.copy(warm); this.skyU.uSunA.value = clamp((up + 0.05) / 0.08, 0, 1); this.skyU.uMoon.value = clamp((-up - 0.05) / 0.1, 0, 1);
    if (night) {
      this.lightDir = dir.clone().negate(); if (this.lightDir.y < 0.25) { this.lightDir.y = 0.25; this.lightDir.normalize(); }
      this.sun.color.set(0x9FB4E0); this.sun.intensity = 0.55; this.hemi.intensity = 0.55; this.hemi.color.set(0x4C5C88); this.hemi.groundColor.set(0x2A2C34);
    } else {
      this.lightDir = dir.clone(); if (this.lightDir.y < 0.04) { this.lightDir.y = 0.04; this.lightDir.normalize(); }
      this.sun.color.copy(warm); this.sun.intensity = lerp(0.5, 2.6, kd * (0.3 + 0.7 * k));
      this.hemi.intensity = lerp(0.6, 1.55, kd); this.hemi.color.copy(zen).lerp(new THREE.Color(0xFFFFFF), 0.62); this.hemi.groundColor.set(0xB3AC9F).lerp(new THREE.Color(0x2A2830), 1 - kd);
    }
    if (this.env.sunI != null) this.sun.intensity *= this.env.sunI;
    if (this.env.ambI != null) this.hemi.intensity *= this.env.ambI;
    this.scene.fog.color.copy(hor);
    BAKE_U.uSunDir.value.copy(this.lightDir); BAKE_U.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
  }
  tick(dt) { if (this.env.cycle) this.setEnv({ time: (this.env.time + dt * this.env.speed / 60) % 24 }); }
  groundHole(sz) {
    if ((this.ground.userData.hole || 0) === sz) return;
    let g;
    if (sz > 0) {
      const S = 2000, h = sz / 2, sh = new THREE.Shape([new THREE.Vector2(-S, -S), new THREE.Vector2(S, -S), new THREE.Vector2(S, S), new THREE.Vector2(-S, S)]);
      sh.holes.push(new THREE.Path([new THREE.Vector2(-h, -h), new THREE.Vector2(-h, h), new THREE.Vector2(h, h), new THREE.Vector2(h, -h)]));
      g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2);
    } else { g = new THREE.PlaneGeometry(4000, 4000); g.rotateX(-Math.PI / 2); }
    this.ground.geometry.dispose(); this.ground.geometry = g; this.ground.userData.hole = sz; this.ground.userData.fixed = sz > 0;
    if (sz > 0) this.ground.position.set(0, 0, 0);
  }
  focus(v) {
    this.focusAt.copy(v);
    const s = this.sun; s.target.position.copy(v); s.position.copy(v).addScaledVector(this.lightDir, 220);
  }
  quality(q) {
    Object.assign(this.q, q);
    this.renderer.shadowMap.enabled = !!this.q.shadows; this.sun.castShadow = !!this.q.shadows;
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    this.resize();
  }
  resize() {
    const w = this.host.clientWidth || window.innerWidth, h = this.host.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * this.q.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix();
  }
  // Szene zeichnen: mit Style (Style-Editor/Spiel-Look) über die Style-Nachbearbeitung, mit Volumen über eine eigene kleine Kette, sonst direkt
  // Grafik-Tweaker: Sonne/Himmel nur fürs Zeichnen verstärken (wer sie sonst setzt – Uhrzeit, Style – bleibt unberührt)
  render() {
    const g = this.gfxMul; if (!g || (g.sun === 1 && g.amb === 1)) { this.draw(); return; }
    const a = this.sun.intensity, b = this.hemi.intensity; this.sun.intensity = a * g.sun; this.hemi.intensity = b * g.amb;
    try { this.draw(); } finally { this.sun.intensity = a; this.hemi.intensity = b; }
  }
  draw() {
    const c = this.camera; this.sky.position.copy(c.position); this.sky.scale.setScalar(c.far * 0.5);
    const now = performance.now(), dt = Math.min(0.1, (now - (this._lt || now)) / 1000); this._lt = now;
    for (let i = 0; i < this.ticks.length; i++) this.ticks[i](dt);
    if (!this.ground.userData.fixed) this.ground.position.set(Math.round(c.position.x / 100) * 100, 0, Math.round(c.position.z / 100) * 100);
    if (this.style && this.style.aktiv()) { this.style.render(); return; }
    const vp = this.passes.length ? this.passes.filter((p) => p.active()) : null;
    if (vp && vp.length) { this.chain(vp); return; }
    this.renderer.setRenderTarget(null); this.renderer.render(this.scene, c);
  }
  // Kleine Kette ohne Style: Szene mit Tiefe in ein Ziel, Zusatz-Schritte, dann auf den Bildschirm
  chain(list) {
    const r = this.renderer, sz = r.getDrawingBufferSize(new THREE.Vector2());
    if (!this.crt || this.crt.width !== sz.x || this.crt.height !== sz.y) {
      if (this.crt) { this.crt.dispose(); this.crt.depthTexture.dispose(); this.crt2.dispose(); }
      this.crt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(sz.x, sz.y, THREE.FloatType) });
      this.crt2 = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType });
      this.copyQ = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tIn: { value: null } }, depthTest: false, depthWrite: false,
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: "uniform sampler2D tIn; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tIn, vUv);\n#include <colorspace_fragment>\n}" }));
      this.copyQ.frustumCulled = false; this.copyS = new THREE.Scene(); this.copyS.add(this.copyQ); this.copyC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    r.setRenderTarget(this.crt); r.render(this.scene, this.camera);
    let cur = this.crt.texture;
    for (const p of list) cur = p.run(r, cur, this.crt.depthTexture, this.camera, this.crt2);
    this.copyQ.material.uniforms.tIn.value = cur; r.setRenderTarget(null); r.render(this.copyS, this.copyC);
  }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (!m.userData.shared) m.dispose(); }); });
    if (this.crt) { this.crt.dispose(); this.crt.depthTexture.dispose(); this.crt2.dispose(); }
    if (this.style) this.style.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
