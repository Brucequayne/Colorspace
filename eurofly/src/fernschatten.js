// ===== fernschatten.js · Fern-Schatten der Landschaft (seit v0.27.2) =====
// Berge werfen ihre Schatten viel weiter als die normale Schattenkarte reicht (450–840 m Halbbreite). Hier rendert eine zweite, grobe Schattenkarte NUR das Gelände
// (Ebene 2), Reichweite und Auflösung stehen in grafikwerte.js. Das Gelände nutzt sie dort, wo die normale Schattenkarte nicht mehr hinreicht (weicher Übergang). Flugzeuge, Häuser und Bäume
// bleiben bei der normalen Schattenkarte. Neu gerendert wird nur, wenn man sich ein Stück bewegt hat, die Sonne wandert oder das Gelände neu gebaut wurde.
import * as THREE from "three";
import { GQ } from "ef/grafikwerte.js";

/* Gemeinsame Uniforms für alle Gelände-Materialien (Terrain/Welt-Kacheln) */
export const FS_U = { uFSM: { value: null }, uFSMat: { value: new THREE.Matrix4() }, uNSMat: { value: new THREE.Matrix4() }, uFSP: { value: new THREE.Vector4(1, 1, 0, 0) } };

export const FS_DECL = `uniform sampler2D uFSM; uniform mat4 uFSMat; uniform mat4 uNSMat; uniform vec4 uFSP;   /* Texel (m) | Tiefe (m) | an | Versatz */
float fsVis(vec3 wp, vec3 wn) {
  if (uFSP.z < 0.5) return 1.0;
  vec4 nc = uNSMat * vec4(wp, 1.0);
  float cover = 1.0 - smoothstep(0.78, 0.94, max(abs(nc.x - 0.5), abs(nc.y - 0.5)) * 2.0);
  if (cover > 0.999) return 1.0;
  vec3 s = (uFSMat * vec4(wp + wn * uFSP.x * 1.6, 1.0)).xyz * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return 1.0;
  float ref = s.z - uFSP.w, tx = 1.0 / float(textureSize(uFSM, 0).x), v = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) v += texture2D(uFSM, s.xy + vec2(float(i), float(j)) * tx).r < ref ? 0.0 : 1.0;
  v /= 9.0;
  float edge = smoothstep(0.88, 1.0, max(abs(s.x - 0.5), abs(s.y - 0.5)) * 2.0);
  return mix(mix(v, 1.0, cover), 1.0, edge);
}
`;
export const FS_FRAG = "vec3 fsW = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition; vec3 fsN = normalize(transpose(mat3(viewMatrix)) * normal);\nreflectedLight.directDiffuse *= fsVis(fsW, fsN);\n#include <aomap_fragment>";

export class FernSchatten {
  constructor(engine) {
    this.e = engine; this.res = 0; this.rt = null; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10); this.cam.layers.set(2);
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.last = new THREE.Vector3(1e9, 0, 0); this.lastSun = new THREE.Vector3(); this.half = 0; this.stale = true; this.t = 0; this.an = false;
  }
  dirty() { this.stale = true; }
  update(focus) {
    const e = this.e, r = e.renderer, S = e.sh, U = FS_U, st = e.q && e.q.shadows;
    const on = !!(S && st && e.sun.castShadow && GQ.sFern > S.half);
    U.uFSP.value.z = on ? 1 : 0; if (!on) { this.an = false; return; }
    const H = GQ.sFern, res = Math.min(GQ.sFernMap, r.capabilities.maxTextureSize), now = performance.now();
    if (res !== this.res) { this.res = res; if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); } const dt = new THREE.DepthTexture(res, res); dt.minFilter = dt.magFilter = THREE.NearestFilter; this.rt = new THREE.WebGLRenderTarget(res, res, { depthTexture: dt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); this.stale = true; U.uFSM.value = dt; }
    const moved = this.last.distanceTo(focus) > H * 0.07, sunMoved = this.lastSun.distanceToSquared(e.sunDir) > 4e-5;
    if (!(this.stale || moved || sunMoved || H !== this.half) || now - this.t < 400 && !this.stale) { return; }
    this.t = now; this.stale = false; this.half = H; this.last.copy(focus); this.lastSun.copy(e.sunDir);
    const D = H * 3 + 2000, z = e.sunDir, x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = new THREE.Vector3().copy(z).cross(x);
    const tex = 2 * H / res, p = focus.clone(), px = p.dot(x), py = p.dot(y);
    p.addScaledVector(x, Math.round(px / tex) * tex - px).addScaledVector(y, Math.round(py / tex) * tex - py);
    const c = this.cam; c.left = -H; c.right = H; c.top = H; c.bottom = -H; c.near = 1; c.far = D * 2 + 4000; c.position.copy(p).addScaledVector(z, D); c.up.set(0, 1, 0); c.lookAt(p); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    /* Gelände auf Ebene 2 legen (neue Kacheln kommen laufend dazu) */
    e.scene.traverse((o) => { if (o.userData && o.userData.terrain) o.layers.enable(2); });
    const sc = e.scene, bg = sc.background, fog = sc.fog, ov = sc.overrideMaterial, rt = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap.autoUpdate, xr = r.xr.enabled;
    sc.background = null; sc.fog = null; sc.overrideMaterial = this.mat; r.shadowMap.autoUpdate = false; r.xr.enabled = false;
    try { r.setRenderTarget(this.rt); r.autoClear = true; r.clearDepth(); r.render(sc, c); } catch (er) { console.warn("Fernschatten fehlgeschlagen", er); }
    r.setRenderTarget(rt); r.autoClear = ac; sc.background = bg; sc.fog = fog; sc.overrideMaterial = ov; r.shadowMap.autoUpdate = sm; r.xr.enabled = xr;
    U.uFSMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    U.uNSMat.value = e.sun.shadow.matrix;
    /* Tiefenbereich 2·D+4000 m über 2 NDC-Einheiten → Versatz in NDC-z; Texelbreite für den Normalversatz */
    U.uFSP.value.x = tex; U.uFSP.value.y = c.far - c.near; U.uFSP.value.w = Math.max(2.5, tex * 1.2) / (c.far - c.near) * 2.0 * 0.5 + 0.00005;
    this.an = true;
  }
  dispose() { if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); } this.mat.dispose(); }
}
