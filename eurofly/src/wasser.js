// ===== wasser.js · Wasserspiegel (seit v0.17.6): eine ebene Fläche auf einstellbarer Höhe, glatt, spiegelnd, Farbe einstellbar =====
// Keine Wellen, keine Animation. „Spiegelung“ = Himmel (Horizont/Zenit) und Sonnenglanz nach Fresnel – ohne zweiten Render-Durchgang
// (eine echte Spiegelung der ganzen Landschaft würde die Bildrate bei 24 km Sichtweite halbieren). Rein optisch: keine Kollision, kein Auftrieb.
import * as THREE from "three";

export const WATER_DEF = { wOn: false, wY: 0, wCol: "#2E6F8E", wRef: 60 };

const VS = `
varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FS = `
uniform vec3 uCol; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSun; uniform float uRef; uniform float uLight; uniform float uGlint;
varying vec3 vW;
#include <fog_pars_fragment>
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float c = clamp(abs(V.y), 0.0, 1.0);
  float F = 0.03 + 0.97 * pow(1.0 - c, 5.0);
  vec3 sky = mix(uHor, uZen, smoothstep(0.0, 0.7, c));   /* gespiegelter Himmel: flach = Horizont, steil = Zenit */
  vec3 base = uCol * uLight;
  float k = clamp(F * 0.9 + uRef * 0.35, 0.0, 1.0) * uRef;
  vec3 col = mix(base, sky, clamp(k * 1.6, 0.0, 0.95));
  vec3 R = vec3(-V.x, V.y, -V.z);
  float g = pow(max(dot(R, uSun), 0.0), 260.0) * 3.0 + pow(max(dot(R, uSun), 0.0), 28.0) * 0.25;
  col += vec3(1.0, 0.93, 0.78) * g * uRef * uGlint;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Wasser {
  constructor(engine, parent) {
    this.engine = engine;
    const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 3,   /* Wasser etwas nach hinten schieben: wo Gelände und Wasser fast gleich hoch liegen, gewinnt das Gelände stabil, kein Flackern (v0.17.7) */
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCol: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uRef: { value: 0.6 }, uLight: { value: 1 }, uGlint: { value: 1 } }])
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -2.5;   /* nach Gelände (−3), vor Stadtflächen und Objekten */
    this.mesh.onBeforeRender = (r, s, cam) => {
      const m = this.mesh, e = this.engine, u = this.mat.uniforms;
      m.position.x = cam.position.x; m.position.z = cam.position.z; m.scale.setScalar(Math.max(2000, cam.far * 1.5)); m.updateMatrixWorld();
      if (e.skyZen) { u.uZen.value.copy(e.skyZen); u.uHor.value.copy(e.skyHor); }
      u.uSun.value.copy(e.sunDir); u.uLight.value = Math.min(1, 0.18 + 0.82 * Math.min(1, e.sun.intensity / 2.2)); u.uGlint.value = e.night ? 0.25 : 1;
    };
    parent.add(this.mesh);
  }
  set(env) {
    const d = Object.assign({}, WATER_DEF, env), m = this.mesh;
    m.visible = !!d.wOn; m.position.y = +d.wY || 0; this.mat.uniforms.uCol.value.set(d.wCol || WATER_DEF.wCol); this.mat.uniforms.uRef.value = Math.max(0, Math.min(1, (+d.wRef) / 100));
  }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
