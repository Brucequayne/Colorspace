// ===== volumes.js · Atmosphären-Volumen: frei skalier- und drehbare Quader mit Dunst =====
// Gezeichnet als Vollbild-Schritt nach dem Szenenbild (braucht die Tiefe, damit der Dunst an Wänden und Figuren endet).
// Ungebacken: gleichmäßiger Dunst (Umgebungslicht + Sonne mit Vorwärtsstreuung, ohne Schatten).
// Gebacken (bake.js): je Volumen ein 3D-Raster (RGB = Streulicht der Lampen mit Schatten, A = Sonne sichtbar) → Lichtkegel und God Rays.
import * as THREE from "three";
import { clamp, DEG } from "riv/core.js";
import { unb64 } from "riv/terrain.js";

export const VOL_MAX = 6;
const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
function fragment() {
  let s = "uniform sampler2D tIn; uniform sampler2D tDep; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uTime;\n" +
    "uniform mat4 uM[" + VOL_MAX + "]; uniform vec4 uC[" + VOL_MAX + "]; uniform vec4 uP[" + VOL_MAX + "]; uniform vec4 uQ[" + VOL_MAX + "];\n";
  for (let i = 0; i < VOL_MAX; i++) s += "uniform sampler3D tV" + i + ";\n";
  s += "varying vec2 vUv;\n" +
    "float hg(float c, float g){ return (1.0 - g*g) / (12.566 * pow(max(1.0 + g*g - 2.0*g*c, 1e-4), 1.5)); }\n" +
    "float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n" +
    "float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }\n" +
    "void vol(int i, sampler3D tv, vec3 ro, vec3 rd, float tMax, float jit, inout vec3 acc, inout float T){\n" +
    " mat4 M = uM[i]; vec3 o = (M * vec4(ro, 1.0)).xyz, d = (M * vec4(rd, 0.0)).xyz;\n" +
    " vec3 inv = 1.0 / d, t0s = (vec3(-0.5) - o) * inv, t1s = (vec3(0.5) - o) * inv, tsm = min(t0s, t1s), tbg = max(t0s, t1s);\n" +
    " float t0 = max(max(max(tsm.x, tsm.y), tsm.z), 0.0), t1 = min(min(min(tbg.x, tbg.y), tbg.z), tMax); if (t1 <= t0) return;\n" +
    " vec4 C = uC[i], P = uP[i], Q = uQ[i]; float sig = C.w, ph = hg(dot(rd, uSunDir), 0.55);\n" +
    " const int N = 28; float ds = (t1 - t0) / float(N);\n" +
    " for (int k = 0; k < N; k++) { float t = t0 + (float(k) + jit) * ds; vec3 lp = o + d * t, uvw = lp + 0.5;\n" +
    "  vec3 e = min(uvw, 1.0 - uvw); float edge = smoothstep(0.0, Q.x, min(min(e.x, e.y), e.z));\n" +
    "  float nz = Q.y > 0.0 ? mix(1.0, n3((ro + rd * t) * Q.z + vec3(0.0, 0.0, uTime * 0.15)) * 1.6, Q.y) : 1.0;\n" +
    "  float s = sig * edge * nz; if (s <= 0.0) continue;\n" +
    "  vec4 b = P.z > 0.5 ? texture(tv, uvw) : vec4(0.0, 0.0, 0.0, 1.0);\n" +
    "  vec3 Ls = b.rgb * P.w + uSunCol * ph * b.a * P.x + uAmb * P.y;\n" +
    "  acc += T * s * Ls * C.rgb * ds; T *= exp(-s * ds); }\n}\n" +
    "void main(){ vec4 src = texture2D(tIn, vUv); float z = texture2D(tDep, vUv).x;\n" +
    " vec4 ndc = vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec4 wp = uInvVP * ndc; wp /= wp.w;\n" +
    " vec3 rd = normalize(wp.xyz - uCam); float tMax = z >= 0.99999 ? 1e5 : length(wp.xyz - uCam);\n" +
    " float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));\n" +
    " vec3 acc = vec3(0.0); float T = 1.0;\n";
  for (let i = 0; i < VOL_MAX; i++) s += " if (uC[" + i + "].w > 0.0) vol(" + i + ", tV" + i + ", uCam, rd, tMax, jit, acc, T);\n";
  s += " gl_FragColor = vec4(src.rgb * T + acc, src.a); }\n";
  return s;
}

export class Volumes {
  constructor(engine, world) {
    this.engine = engine; this.world = world; this.n = 0; this.tex = [];
    const U = this.U = { tIn: { value: null }, tDep: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uTime: { value: 0 },
      uM: { value: Array.from({ length: VOL_MAX }, () => new THREE.Matrix4()) }, uC: { value: Array.from({ length: VOL_MAX }, () => new THREE.Vector4()) }, uP: { value: Array.from({ length: VOL_MAX }, () => new THREE.Vector4()) }, uQ: { value: Array.from({ length: VOL_MAX }, () => new THREE.Vector4()) } };
    this.empty = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); this.empty.needsUpdate = true;
    for (let i = 0; i < VOL_MAX; i++) U["tV" + i] = { value: this.empty };
    this.mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: fragment(), depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.t0 = performance.now();
    this.pass = { active: () => this.n > 0 && this.on !== false, run: (r, col, dep, cam, out) => this.run(r, col, dep, cam, out) };
    engine.passes.push(this.pass);
  }
  // Daten aus der Map übernehmen (nach Laden, Ändern, Backen)
  sync() {
    const L = (this.world.map.vols || []).slice(0, VOL_MAX), U = this.U, B = this.world.baked && this.world.baked.B && this.world.baked.B.vols ? this.world.baked.B.vols : {};
    this.tex.forEach((t) => t.dispose()); this.tex = [];
    for (let i = 0; i < VOL_MAX; i++) { U.uC.value[i].set(0, 0, 0, 0); U["tV" + i].value = this.empty; }
    L.forEach((v, i) => {
      const s = v.s || [6, 4, 6], m = new THREE.Matrix4().compose(new THREE.Vector3(v.p[0], v.p[1], v.p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler((v.r && v.r[0] || 0) * DEG, (v.r && v.r[1] || 0) * DEG, (v.r && v.r[2] || 0) * DEG, "YXZ")), new THREE.Vector3(Math.max(0.1, s[0]), Math.max(0.1, s[1]), Math.max(0.1, s[2])));
      U.uM.value[i].copy(m).invert();
      const c = new THREE.Color(v.c || "#ffffff"), d = clamp(v.d == null ? 30 : v.d, 0, 100) / 100;
      U.uC.value[i].set(c.r, c.g, c.b, Math.max(1e-4, d * d * 0.3));
      const b = B[v.id], ok = b && b.sig === volSig(v) && b.data;
      let tex = null;
      if (ok) {
        try { const u8 = unb64(b.data); if (u8.length === b.nx * b.ny * b.nz * 4) { tex = new THREE.Data3DTexture(u8, b.nx, b.ny, b.nz); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; this.tex.push(tex); U["tV" + i].value = tex; } } catch (e) { tex = null; }
      }
      // x: Sonne, y: Umgebung, z: gebacken?, w: Faktor fürs gespeicherte Lampenlicht (Werte sind mit k skaliert, Gamma 2)
      U.uP.value[i].set((v.sun == null ? 60 : v.sun) / 100, (v.amb == null ? 30 : v.amb) / 100, tex ? 1 : 0, tex ? b.k * ((v.lamp == null ? 100 : v.lamp) / 100) : 0);
      U.uQ.value[i].set(clamp((v.edge == null ? 15 : v.edge) / 100, 0.001, 0.5), clamp((v.noise == null ? 0 : v.noise) / 100, 0, 1), 0.35, 0);
    });
    this.n = L.length;
    // gespeicherte Werte sind sqrt(x / k) (Gamma 2), im Shader quadrieren: über eigene Definition
    this.mat.fragmentShader = fragment().replace("vec4 b = P.z > 0.5 ? texture(tv, uvw) : vec4(0.0, 0.0, 0.0, 1.0);", "vec4 b = P.z > 0.5 ? texture(tv, uvw) : vec4(0.0, 0.0, 0.0, 1.0); b.rgb *= b.rgb;");
    this.mat.needsUpdate = true;
  }
  run(r, col, dep, cam, out) {
    const U = this.U, e = this.engine;
    cam.updateMatrixWorld(); U.uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); U.uCam.value.copy(cam.position);
    U.uSunDir.value.copy(e.lightDir); U.uSunCol.value.copy(e.sun.color).multiplyScalar(e.sun.intensity);
    U.uAmb.value.copy(e.hemi.color).multiplyScalar(e.hemi.intensity * 0.35);
    U.uTime.value = (performance.now() - this.t0) / 1000;
    U.tIn.value = col; U.tDep.value = dep;
    r.setRenderTarget(out); r.render(this.qs, this.qc);
    return out.texture;
  }
  dispose() { this.tex.forEach((t) => t.dispose()); this.mat.dispose(); this.empty.dispose(); this.engine.passes = this.engine.passes.filter((p) => p !== this.pass); }
}
export function volSig(v) { return [v.p.join(","), (v.r || [0, 0, 0]).join(","), (v.s || [6, 4, 6]).join(",")].join("|"); }
