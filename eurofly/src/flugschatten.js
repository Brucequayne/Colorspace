// ===== flugschatten.js · Eigene, scharfe Schattenkarte nur für das Flugzeug (seit v0.28) =====
// Die normale Sonnen-Schattenkarte deckt 450–840 m ab (für Häuser, Bäume, Gelände) – für ein 40-m-Flugzeug sind das nur ~100 Schattenpunkte,
// daher war der Flugzeugschatten verwaschen. Hier rendert eine zweite Karte NUR das Flugzeug (Ebene 3) aus Sonnenrichtung, eng um das Flugzeug
// (Halbbreite ≈ 0,6 × größte Abmessung + 4 m). Alle beleuchteten Materialien der Szene bekommen einmal einen kleinen Shader-Zusatz,
// der diesen Schatten auf das direkte Sonnenlicht legt. Das Flugzeug wirft dafür nicht mehr in die normale Karte (sonst doppelt und unscharf).
// Stufen: niedrig 1024 (weich), mittel 2048, hoch 4096 (präzise, klare Kante). Auch der Eigenschatten am Flugzeug (Flügel auf Rumpf) wird so scharf.
import * as THREE from "three";
import { GQ } from "ef/grafikwerte.js";

export const PS_U = { uPSM: { value: null }, uPSMat: { value: new THREE.Matrix4() }, uPSP: { value: new THREE.Vector4(0, 0.05, 0.001, 1) } };   /* an | Texel (m) | Versatz (Tiefe 0–1) | PCF-Radius (Texel) */
const STUFE = { 1024: { map: 1024, r: 1.6 }, 2048: { map: 2048, r: 1.25 }, 4096: { map: 4096, r: 0.9 }, 8192: { map: 8192, r: 0.8 } };   /* seit v0.71 nach der Größe der Karte (grafikwerte.js: sFlug, 0 = aus) */
const DECL = `uniform sampler2D uPSM; uniform mat4 uPSMat; uniform vec4 uPSP;
float psVis(vec3 wp, vec3 wn) {
  if (uPSP.x < 0.5) return 1.0;
  vec3 s = (uPSMat * vec4(wp + wn * uPSP.y * 1.5, 1.0)).xyz * 0.5 + 0.5;
  if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0) return 1.0;
  float tx = 1.0 / float(textureSize(uPSM, 0).x), v = 0.0, ref = s.z - uPSP.z;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 o = vec2(float(i), float(j)) * tx * uPSP.w; float d = texture2D(uPSM, s.xy + o).r; v += (d < 0.99999 && ref > d) ? 0.0 : 1.0; }
  return v / 9.0;
}
`;
const FRAG = "{ vec3 psW = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition; vec3 psN = normalize(transpose(mat3(viewMatrix)) * normal); float psv = psVis(psW, psN); reflectedLight.directDiffuse *= psv; reflectedLight.directSpecular *= psv; }\n#include <aomap_fragment>";
const istLicht = (m) => m && (m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial || m.isMeshToonMaterial);
export function schattenPatch(o, m) { if ((o.receiveShadow || o.isInstancedMesh) && istLicht(m)) patch(m); }   /* v0.54: auch style.js ruft das auf, damit beide Zusätze immer in derselben Reihenfolge kommen (sonst zwei Shader für dasselbe Material) */
function patch(m) {
  if (m.userData.psPatch) return; m.userData.psPatch = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    if (sh.fragmentShader.indexOf("#include <aomap_fragment>") < 0) return;
    Object.keys(PS_U).forEach((k) => { sh.uniforms[k] = PS_U[k]; });
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + DECL).replace("#include <aomap_fragment>", FRAG);
  };
  m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|ps1"; };
  m.needsUpdate = true;
}

export class FlugSchatten {
  constructor(engine, group, maxDim) {
    this.e = engine; this.g = group; this.half = Math.max(12, maxDim * 0.62 + 4); this.res = 0; this.rt = null; this.scanT = -1e9;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10); this.cam.layers.set(3);
    this.dmat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.leer = new THREE.DataTexture(new Float32Array([1, 1, 1, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); this.leer.needsUpdate = true;
    this.meshes = []; group.traverse((o) => { if (o.isMesh) { o.layers.enable(3); o.userData.psCast = o.castShadow; this.meshes.push(o); } });
    this.an = false;
  }
  /* Neue Materialien erweitern (Gelände-Kacheln, Häuser und Pflanzen kommen laufend dazu) */
  scan() { this.e.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => schattenPatch(o, m)); }); }
  /* jedes Bild vor dem Rendern */
  update() {
    const e = this.e, r = e.renderer, st = e.q && e.q.shadows, S = st ? STUFE[GQ.sFlug] : null, U = PS_U;
    const on = !!(S && e.sun.castShadow && this.g.visible);
    if (on !== this.an) { this.an = on; this.meshes.forEach((o) => { o.castShadow = on ? false : o.userData.psCast; }); }   /* Flugzeug wirft nur in die eigene Karte */
    U.uPSP.value.x = on ? 1 : 0; if (!on) return;
    const now = performance.now(); if (now - this.scanT > 1500) { this.scanT = now; this.scan(); }
    if (S.map !== this.res) { this.res = S.map; if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); } const dt = new THREE.DepthTexture(S.map, S.map); dt.minFilter = dt.magFilter = THREE.NearestFilter; this.rt = new THREE.WebGLRenderTarget(S.map, S.map, { depthTexture: dt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); }
    const H = this.half, D = H + 60, c = this.cam, p = this.g.getWorldPosition(this._p || (this._p = new THREE.Vector3()));
    c.left = -H; c.right = H; c.top = H; c.bottom = -H; c.near = 1; c.far = D + H + 60; c.position.copy(p).addScaledVector(e.sunDir, D); c.up.set(0, 1, 0); if (Math.abs(e.sunDir.y) > 0.999) c.up.set(0, 0, 1); c.lookAt(p); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    /* nur das Flugzeug rendern: eigene Tiefen-Materialien (Flügelbiegung, Klappen) behalten, sonst ein einfaches */
    const sc = e.scene, bg = sc.background, fog = sc.fog, rt0 = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap.autoUpdate, xr = r.xr.enabled, mats = [];
    U.uPSM.value = this.leer;
    this.meshes.forEach((o) => { mats.push(o.material); o.material = o.customDepthMaterial || this.dmat; });
    sc.background = null; sc.fog = null; r.shadowMap.autoUpdate = false; r.xr.enabled = false;
    try { r.setRenderTarget(this.rt); r.autoClear = true; r.clear(true, true, false); r.render(this.meshes.every((o) => { let q = o; while (q && q !== this.g) q = q.parent; return !!q; }) ? this.g : sc, c); }   /* v0.40: nur das Flugzeug durchsuchen, nicht die ganze Welt (außer es liegen abgerissene Teile herum) */ catch (er) { console.warn("Flugzeugschatten fehlgeschlagen", er); }
    r.setRenderTarget(rt0); r.autoClear = ac; sc.background = bg; sc.fog = fog; r.shadowMap.autoUpdate = sm; r.xr.enabled = xr;
    this.meshes.forEach((o, i) => { o.material = mats[i]; });
    U.uPSM.value = this.rt.depthTexture; U.uPSMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const tex = 2 * H / S.map; U.uPSP.value.set(1, tex, (tex * 2.5 + 0.03) / (c.far - c.near), S.r);
  }
  dispose() {
    this.meshes.forEach((o) => { o.castShadow = o.userData.psCast; }); PS_U.uPSP.value.x = 0; PS_U.uPSM.value = null;
    if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); } this.dmat.dispose(); this.leer.dispose();
  }
}
