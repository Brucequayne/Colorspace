// ===== wasser.js · Wasserspiegel (seit v0.17.6; v0.25.6: gebackene Spiegelung, Küstenschaum, Fake-Wellen) =====
// Eine ebene Fläche auf einstellbarer Höhe. Hier nur die Optik; Kollision, Auftrieb und Sinken rechnet wasserphysik.js (v0.39.9).
// v0.25.6:
//  · Spiegelung: eine Würfelkarte (Cubemap) wird einmal „gebacken“ (Himmel + Landschaft von einem Punkt aus) statt jedes Bild neu zu rendern. Kostet im Flug fast nichts.
//  · Küstenschaum: eine Uferkarte (Höhe des Geländes über dem Wasser, Fenster um die Kamera) sagt dem Wasser-Shader, wie tief es an jeder Stelle ist.
//    Daraus entstehen laufende Schaumlinien und ein Streifen am Ufer, dazu hellere Flachwasser-Farbe.
//  · Fake-Wellen: die Fläche bleibt eben, aber die Normale wird animiert (Summe aus Sinus-Wellen und Rauschen). Das verzerrt die Spiegelung und den Sonnenglanz.
import * as THREE from "three";
import { WK_U, WK_DECL } from "ef/wolken.js";

export const WATER_DEF = {
  wOn: false, wY: 0, wCol: "#2E6F8E", wRef: 34,
  wBake: true, wBakeRes: 2048, wBX: null, wBZ: null,
  wvAmp: 65, wvLen: 78, wvSpd: 100, wvDir: 278, wvChop: 98, wvDet: 42, wvFade: 9800, wvTint: 44,
  fmOn: true, fmW: 70, fmStr: 27, fmLen: 39, fmSpd: 100, fmNoise: 19.5, fmEdge: 10, fmCol: "#FFFFFF", fmFade: 11700, fmShallow: 100
};
/* Welche Felder zum Export gehören (Wasser-Einstellungen für die Standardkarte) */
export const WATER_KEYS = Object.keys(WATER_DEF);
const SHORE_N = 1024, SHORE_SIZE = 6144;   /* Uferkarte: 1024² Punkte über 6,1 km (6 m je Punkt), folgt der Kamera */

/* Wellen (seit v0.71 eigener Baustein, auch für die Spiegelung in spiegel.js): Steigung der Wasserfläche an der Stelle p, dc = Abstand zur Kamera */
export const WELLEN = `uniform vec4 uWv; uniform vec4 uWv2; uniform float uT;   /* Amp, Länge, Tempo, Richtung(rad) | Chaos, Detail, Fade, Farbvariation */
float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
vec2 ngrad(vec2 p) { float e = 0.35; float c = vn(p); return vec2(vn(p + vec2(e, 0.0)) - c, vn(p + vec2(0.0, e)) - c) / e; }
vec2 wellen(vec2 p, float dc) {
  vec2 gr = vec2(0.0);
  float amp = uWv.x, L = max(uWv.y, 0.5), spd = uWv.z, dir = uWv.w, chop = uWv2.x, det = uWv2.y;
  float fadeW = 1.0 - smoothstep(uWv2.z * 0.25, uWv2.z, dc);
  if (amp > 0.001 && fadeW > 0.001) {
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float a = dir + (fi - 2.0) * 0.45 * (0.3 + chop);
      vec2 d = vec2(cos(a), sin(a));
      float k = 6.2831853 / (L * (1.0 + fi * 0.37));
      float ph = dot(d, p) * k + uT * spd * sqrt(k) * 3.0 + fi * 1.7;
      gr += d * (cos(ph) * k * 0.9 / (1.0 + fi * 0.6));
    }
    gr *= L * 0.045;
    vec2 q = p / (L * 0.5);
    vec2 sh1 = vec2(uT * spd * 0.35, uT * spd * 0.2);
    gr += chop * 1.2 * ngrad(q + sh1) + chop * 0.8 * ngrad(q * 2.3 - sh1 * 1.3 + 9.0);
    float fd = 1.0 - smoothstep(uWv2.z * 0.05, uWv2.z * 0.4, dc);   /* feines Rauschen früher ausblenden (Flimmern) */
    gr += det * 1.4 * fd * ngrad(p / max(L * 0.12, 0.3) + vec2(uT * spd * 0.9, -uT * spd * 0.6));
    gr *= amp * 0.06 * fadeW;
  }
  return gr;
}
`;
const VS = `
varying vec3 vW, vRel;   /* vRel: Lage zur Kamera, ohne den Umweg über große Kartenwerte */
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vRel = mat3(modelMatrix) * position + (modelMatrix[3].xyz - cameraPosition);
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = WELLEN + WK_DECL + `
uniform vec3 uCol; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSun; uniform float uRef; uniform float uLight; uniform float uGlint; uniform float uSp;   /* uSp > 0: Spiegelung kommt aus spiegel.js, hier nur die Stärke in den Alphakanal */
uniform samplerCube uEnv; uniform float uEnvOn;
uniform sampler2D uShore; uniform vec4 uWin; uniform float uShoreOn;
uniform float uDB; uniform mat4 uVP; uniform vec2 uNF;   /* Tiefen-Zuschlag */
uniform vec4 uFm; uniform vec4 uFm2; uniform vec3 uFmCol;   /* Breite, Stärke, Linienabstand, Tempo | Körnung, Kante, Sichtweite, Flachwasser-Tönung */
varying vec3 vW, vRel;
#include <fog_pars_fragment>
float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.1 + 3.7) * 0.15; }
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float dc = length(cameraPosition - vW);
  /* --- Fake-Wellen: Normale aus animierten Sinus-Wellen + Rauschen --- */
  vec2 p = vW.xz; float L = max(uWv.y, 0.5); vec2 gr = wellen(p, dc);
  vec3 N = normalize(vec3(-gr.x, 1.0, -gr.y));
  float c = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.03 + 0.97 * pow(1.0 - c, 5.0);
  vec3 R = reflect(-V, N); R.y = max(R.y, 0.02);
  vec3 sky = mix(uHor, uZen, smoothstep(0.0, 0.7, R.y));   /* Ersatz ohne gebackene Karte: Horizont/Zenit */
  vec3 env = uEnvOn > 0.5 ? textureCube(uEnv, R).rgb : sky;
  vec3 base = uCol * uLight * (1.0 + uWv2.w * (gr.x * 0.8 + gr.y * 0.4 + dot(N.xz, uSun.xz) * 0.8));
  /* --- Ufer: Wassertiefe aus der Uferkarte --- */
  float foam = 0.0, shallow = 0.0;
  if (uShoreOn > 0.5) {
    vec2 uv = (vW.xz - uWin.xy) / uWin.z;
    float inw = smoothstep(0.0, 0.05, uv.x) * smoothstep(0.0, 0.05, 1.0 - uv.x) * smoothstep(0.0, 0.05, uv.y) * smoothstep(0.0, 0.05, 1.0 - uv.y);
    if (inw > 0.0) {
      float e = uWin.z / ${SHORE_N}.0 * 1.5, d0 = texture2D(uShore, uv).r, depth = max(-d0, 0.0);
      if (inw > 0.99 && d0 > 0.5) discard;   /* v0.29.4: über Land (laut Uferkarte klar über dem Wasserstand) wird kein Wasser gezeichnet: kein Tiefenstreit, kein Schaum auf dem Land */
      float gx = (texture2D(uShore, uv + vec2(e / uWin.z, 0.0)).r - texture2D(uShore, uv - vec2(e / uWin.z, 0.0)).r) / (2.0 * e);
      float gz = (texture2D(uShore, uv + vec2(0.0, e / uWin.z)).r - texture2D(uShore, uv - vec2(0.0, e / uWin.z)).r) / (2.0 * e);
      float dist = min(depth / max(length(vec2(gx, gz)), 0.012), 500.0);   /* Abstand zum Ufer in m (aus Tiefe und Neigung) */
      float vis = inw * (1.0 - smoothstep(uFm2.z * 0.5, uFm2.z, dc));
      shallow = (1.0 - smoothstep(0.0, 6.0, depth)) * uFm2.w * inw;
      if (uFm.y > 0.001 && uFm.x > 0.01) {
        float n = fbm(p / max(uFm2.x, 0.5) + vec2(uT * 0.03, -uT * 0.02));
        float env0 = 1.0 - smoothstep(0.0, uFm.x, dist);
        float ph = dist / max(uFm.z, 0.5) + uT * uFm.w * 0.12;
        float fr = fract(ph);
        float stripe = smoothstep(0.0, 0.08, fr) * (1.0 - smoothstep(0.08, 0.7, fr));
        stripe *= smoothstep(0.30, 0.65, n + 0.45 * env0) * env0;
        float sw = uFm2.y * (0.65 + 0.35 * sin(uT * uFm.w * 0.12 * 6.2831 + n * 6.0));
        float edge = (1.0 - smoothstep(0.0, max(sw, 0.01), dist)) * (0.6 + 0.4 * n);
        foam = clamp(stripe + edge, 0.0, 1.0) * uFm.y * vis * (1.0 - smoothstep(-0.02, 0.12, d0));   /* v0.29.4: Schaum nur auf Wasser */
      }
    }
  }
  base = mix(base, uCol * uLight * 1.7 + vec3(0.02, 0.06, 0.05) * uLight, shallow);
  float k = clamp(F * 0.9 + uRef * 0.35, 0.0, 1.0) * uRef;
  float kk = clamp(k * 1.6, 0.0, 0.95), wk = 1.0; if (uSp > 0.0) { kk = min(kk * uSp, 0.97); wk = wkWelt(vW); base *= mix(0.5, 1.0, wk); }   /* unter Wolken wird das Wasser dunkler, sein Spiegelbild nicht */
  vec3 col = uSp > 0.0 ? base * (1.0 - kk) : mix(base, env, kk);
  vec3 Rg = R;
  float g = pow(max(dot(Rg, uSun), 0.0), 260.0) * 3.0 + pow(max(dot(Rg, uSun), 0.0), 28.0) * 0.25;
  col += vec3(1.0, 0.93, 0.78) * g * uRef * uGlint * wk;
  col = mix(col, uFmCol * (0.25 + 0.75 * uLight), foam);
  gl_FragColor = vec4(col, uSp > 0.0 ? 1.0 - kk * (1.0 - foam) : 1.0);
  /* v0.27: Wasser-Tiefe entlang des Sehstrahls nach hinten schieben, wachsend mit dem Quadrat der Entfernung (so grob ist der Tiefenpuffer dort).
     Sonst streiten sich Wasser und flaches Land knapp über dem Wasserstand und flackern. */
  /* v0.75: Die Tiefe wird direkt aus dem Abstand gerechnet (uNF = nahe und ferne Bildgrenze). Vorher lief sie über die Gesamt-Matrix mit Kartenwerten bis 100.000 m; dabei gingen so viele Nachkommastellen
     verloren, dass die Wassertiefe in einigen Kilometern von Bildpunkt zu Bildpunkt um viele Meter rauschte: genau das waren die gesprenkelten, flackernden Küsten */
  if (uNF.x > 0.0) { float zv = -dot(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), vRel); zv *= 1.0 + (1.0 + dc * dc * uDB) / max(dc, 0.001); gl_FragDepth = clamp(1.0 - uNF.x * (uNF.y / max(zv, uNF.x) - 1.0) / (uNF.y - uNF.x), 0.0, 1.0); }
  else { vec4 cp = uVP * vec4(vW + (vW - cameraPosition) / max(dc, 0.001) * (1.0 + dc * dc * uDB), 1.0); gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0); }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  #ifdef USE_FOG
    if (uSp > 0.0) gl_FragColor.a = 1.0 - (1.0 - gl_FragColor.a) * (1.0 - fogFactor);
  #endif
}`;

const hf = THREE.DataUtils.toHalfFloat;
export class Wasser {
  constructor(engine, parent) {
    this.engine = engine; this.env = Object.assign({}, WATER_DEF); this.hAt = null; this.t0 = null; this.baked = 0; this.bakeReq = null; this.job = null; this.win = null; this.dirtyT = 0;
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    this.shore = new THREE.DataTexture(new Uint16Array(SHORE_N * SHORE_N), SHORE_N, SHORE_N, THREE.RedFormat, THREE.HalfFloatType);
    this.shore.minFilter = this.shore.magFilter = THREE.LinearFilter; this.shore.wrapS = this.shore.wrapT = THREE.ClampToEdgeWrapping; this.shore.generateMipmaps = false;
    this.cubeDummy = null;
    const V4 = () => ({ value: new THREE.Vector4() });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8,   /* Wasser nach hinten schieben: am Ufer gewinnt das Gelände (das unter Wasser wird im Gelände-Shader weggelassen, siehe terrain.js) */
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uCol: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uRef: { value: 0.6 }, uLight: { value: 1 }, uGlint: { value: 1 }, uT: { value: 0 },
        uEnv: { value: null }, uEnvOn: { value: 0 }, uShore: { value: this.shore }, uWin: V4(), uShoreOn: { value: 0 }, uDB: { value: 0 }, uVP: { value: new THREE.Matrix4() }, uNF: { value: new THREE.Vector2() }, uWv: V4(), uWv2: V4(), uFm: V4(), uFm2: V4(), uFmCol: { value: new THREE.Color("#ffffff") }, uSp: { value: 0 }
      }])
    });
    Object.assign(this.mat.uniforms, WK_U);   /* Wolkenschatten auf dem Wasser (v0.71) */
    this.mat.uniforms.uShore.value = this.shore;   /* UniformsUtils.merge klont Texturen: die echte einsetzen */
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -2.5;   /* nach Gelände (−3), vor Stadtflächen und Objekten */
    this.mesh.onBeforeRender = (r, s, cam) => {
      const m = this.mesh, e = this.engine, u = this.mat.uniforms;
      m.position.x = cam.position.x; m.position.z = cam.position.z; m.scale.setScalar(Math.max(2000, cam.far * 1.5)); m.updateMatrixWorld();
      if (e.skyZen) { u.uZen.value.copy(e.skyZen); u.uHor.value.copy(e.skyHor); }
      u.uSun.value.copy(e.sunDir); u.uLight.value = Math.min(1, 0.18 + 0.82 * Math.min(1, e.sun.intensity / 2.2)); u.uGlint.value = e.night ? 0.25 : 1;
      if (this.spiegel) this.spiegel.frage(r, true);
      u.uT.value = performance.now() / 1000 % 3600; u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.uDB.value = 4 / (Math.max(0.2, cam.near) * 16777216); u.uNF.value.set(cam.isPerspectiveCamera ? cam.near : 0, cam.far);
    };
    this.mesh.onAfterRender = (r) => { if (this.spiegel) this.spiegel.frage(r, false); };   /* ist überhaupt Wasser zu sehen? (spiegel.js) */
    parent.add(this.mesh);
  }
  set(env) {
    const d = this.env = Object.assign({}, WATER_DEF, env), m = this.mesh, u = this.mat.uniforms, n = (v, a) => (isFinite(+v) ? +v : a);
    const wasOn = m.visible, oldY = m.position.y;
    m.visible = !!d.wOn; m.position.y = +d.wY || 0; u.uCol.value.set(d.wCol || WATER_DEF.wCol); u.uRef.value = Math.max(0, Math.min(1, (+d.wRef) / 100));
    u.uWv.value.set(n(d.wvAmp, 50) / 100, n(d.wvLen, 30), n(d.wvSpd, 100) / 100, n(d.wvDir, 40) * Math.PI / 180);
    u.uWv2.value.set(n(d.wvChop, 50) / 100, n(d.wvDet, 40) / 100, n(d.wvFade, 3000), n(d.wvTint, 40) / 100);
    u.uFm.value.set(d.fmOn ? n(d.fmW, 20) : 0, n(d.fmStr, 80) / 100, n(d.fmLen, 10), n(d.fmSpd, 100) / 100);
    u.uFm2.value.set(n(d.fmNoise, 6), d.fmOn ? n(d.fmEdge, 2) : 0, n(d.fmFade, 4000), n(d.fmShallow, 40) / 100); u.uFmCol.value.set(d.fmCol || "#FFFFFF");
    if (m.visible && (!wasOn || oldY !== m.position.y)) this.dirty();
    if (!m.visible) { u.uShoreOn.value = 0; }
  }
  /* Uferkarte neu rechnen (Gelände geändert, Wasserstand geändert) */
  dirty() { this.dirtyT = performance.now() + 400; this.stale = true; }
  /* Spiegelung neu backen: an Position (x, z) oder an der im Env gespeicherten; beim ersten Sichtbarwerden automatisch (nach etwas Wartezeit, bis Pflanzen und Gelände stehen) */
  requestBake(x, z) { this.bakeReq = { x: x, z: z, t: performance.now() }; }
  bake(x, z) {
    const e = this.engine, r = e.renderer, d = this.env, res = [128, 256, 512, 1024, 2048].indexOf(+d.wBakeRes) >= 0 ? +d.wBakeRes : 512, wy = +d.wY || 0, cam = e.camera;
    let y = wy + 3; if (this.hAt) { const h = this.hAt(x, z); if (isFinite(h)) y = Math.max(y, h + 3); }
    if (!this.rt || this.rt.width !== res) { if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLCubeRenderTarget(res, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.cc = new THREE.CubeCamera(1, 10, this.rt); }
    this.cc.near = Math.max(0.5, cam.near); this.cc.far = Math.max(2000, cam.far); this.cc.position.set(x, y, z); this.cc.updateMatrixWorld(true);
    this.cc.children.forEach((c) => { c.near = this.cc.near; c.far = this.cc.far; c.updateProjectionMatrix(); });
    const sky = e.sky, sd = e.sunDisc, ps = sky.position.clone(), ss = sky.scale.x, pd = sd.position.clone(), sds = sd.scale.x, rq = sd.quaternion.clone(), rad = this.cc.far * 0.9, vis = this.mesh.visible;
    const shOld = r.shadowMap.autoUpdate, sdv = sd.visible; sd.visible = false;   /* Sonne nicht mitbacken: ihren Glanz rechnet der Shader selbst (sonst überstrahlt der Glow das ganze Wasser) */
    this.mesh.visible = false; sky.position.set(x, y, z); sky.scale.setScalar(rad); sd.position.set(x, y, z).addScaledVector(e.sunDir, rad * 0.95); sd.scale.setScalar(rad); sd.lookAt(x, y, z);
    try { this.cc.update(r, e.scene); } catch (er) { console.warn("Spiegelung backen fehlgeschlagen", er); }
    sky.position.copy(ps); sky.scale.setScalar(ss); sd.position.copy(pd); sd.scale.setScalar(sds); sd.quaternion.copy(rq); this.mesh.visible = vis; sd.visible = sdv; r.shadowMap.autoUpdate = shOld;
    this.mat.uniforms.uEnv.value = this.rt.texture; this.mat.uniforms.uEnvOn.value = d.wBake ? 1 : 0; this.baked++; this.bakePos = [x, z];
    return this.bakePos;
  }
  /* jedes Bild (aus World.update): Backen auslösen, Uferkarte füllen */
  tick(dt, cam) {
    const m = this.mesh, d = this.env, now = performance.now(), u = this.mat.uniforms;
    if (!m.visible) { this.t0 = null; return; }
    if (this.t0 == null) this.t0 = now;
    u.uEnvOn.value = d.wBake && this.rt ? 1 : 0;
    if (d.wBake) {
      if (this.bakeReq && now - this.bakeReq.t > 150) { const q = this.bakeReq; this.bakeReq = null; this.bake(q.x, q.z); }
      else if (!this.baked && now - this.t0 > 3500) { const x = isFinite(+d.wBX) && d.wBX != null ? +d.wBX : cam.x, z = isFinite(+d.wBZ) && d.wBZ != null ? +d.wBZ : cam.z; this.bake(x, z); }
    }
    /* Uferkarte */
    if (!this.hAt) return;
    if (this.stale && now >= this.dirtyT && !this.job) { this.stale = false; this.job = null; this.win = null; this.startJob(cam); }
    if (!this.job && (!this.win || Math.abs(cam.x - this.win.cx) > 1500 || Math.abs(cam.z - this.win.cz) > 1500)) this.startJob(cam);
    if (this.job) this.stepJob(96);
  }
  startJob(cam) {
    const cx = Math.round(cam.x / 512) * 512, cz = Math.round(cam.z / 512) * 512, wy = +this.env.wY || 0;
    this.job = { cx: cx, cz: cz, row: 0, wy: wy, a: new Uint16Array(SHORE_N * SHORE_N) };
  }
  stepJob(rows) {
    const J = this.job, h = SHORE_SIZE / SHORE_N, x0 = J.cx - SHORE_SIZE / 2, z0 = J.cz - SHORE_SIZE / 2, a = J.a;
    for (let k = 0; k < rows && J.row < SHORE_N; k++, J.row++) {
      const z = z0 + (J.row + 0.5) * h;
      for (let i = 0; i < SHORE_N; i++) { let v = this.hAt(x0 + (i + 0.5) * h, z) - J.wy; if (!isFinite(v)) v = -16; a[J.row * SHORE_N + i] = hf(v < -16 ? -16 : v > 48 ? 48 : v); }
    }
    if (J.row >= SHORE_N) {
      this.shore.image.data = a; this.shore.needsUpdate = true; this.win = { cx: J.cx, cz: J.cz }; this.job = null;
      const u = this.mat.uniforms; u.uWin.value.set(J.cx - SHORE_SIZE / 2, J.cz - SHORE_SIZE / 2, SHORE_SIZE, 0); u.uShoreOn.value = 1;
    }
  }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); this.shore.dispose(); if (this.rt) this.rt.dispose(); }
}
