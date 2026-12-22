// ===== textures.js · Oberflächen: Beton (Grundmaterial der Formen), gemalte Böden (Gras, Erde, Asphalt), Pfützen, Lightmaps =====
// Grundlage: PolyRunner (prozedurale Texturen im Shader, weltfeste Körnung, ausgefranste Übergänge).
// Neu in The Rivals:
//  - Schichten Gras, Erde, Asphalt (gemischt, Summe ≤ 1) und Pfützen (eigene Schicht obendrauf).
//    Gelände: je Rasterpunkt Attribut tw (vec4: Gras, Erde, Asphalt, Pfütze). Formen: Malkarte RGBA (gleiche Reihenfolge).
//  - Pfützen: nass = dunkler, glatt, spiegelt die gebackene Reflexions-Sonde (Würfelbild, kastenprojiziert). Ohne Sonde: Himmelsverlauf.
//  - Lightmap (gebackenes Licht, Kanal uv1): ersetzt das Himmelslicht der Halbkugel-Lampe (das steckt mit Verdeckung schon in der Lightmap).
import * as THREE from "three";

export const LAYERS = [
  { id: "grass", c: "#5E8C3A" },
  { id: "dirt", c: "#7A5A3C" },
  { id: "asphalt", c: "#3B3D40" },
  { id: "puddle", c: "#6F8FA8" }
];
// mittlere Farben der Schichten (linear) für das Backen (Lichtabprall färbt die Umgebung)
export const LAYER_ALBEDO = [[0.16, 0.30, 0.07], [0.12, 0.07, 0.04], [0.045, 0.046, 0.05], [0.05, 0.05, 0.05]];

// gemeinsame Werte aller Materialien (Sonne für Pfützen-Glanz, Himmel als Rückfall-Spiegelbild)
export const BAKE_U = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyZ: { value: new THREE.Color(0.25, 0.45, 0.8) }, uSkyH: { value: new THREE.Color(0.7, 0.8, 0.9) } };

const NOISE = "float rvH(vec3 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n" +
  "float rvN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);" +
  " return mix(mix(mix(rvH(i), rvH(i+vec3(1,0,0)), f.x), mix(rvH(i+vec3(0,1,0)), rvH(i+vec3(1,1,0)), f.x), f.y)," +
  " mix(mix(rvH(i+vec3(0,0,1)), rvH(i+vec3(1,0,1)), f.x), mix(rvH(i+vec3(0,1,1)), rvH(i+vec3(1,1,1)), f.x), f.y), f.z); }\n";

const TEX = "vec3 rvL(vec3 s){ return pow(s, vec3(2.2)); }\n" +
  "vec4 rvMask(vec4 w, vec3 P){ float e = (rvN(P * 1.7) - 0.5) + (rvN(P * 6.3) - 0.5) * 0.45; vec4 a = clamp((w - 0.5 + e * 0.6) * 3.2 + 0.5, 0.0, 1.0) * step(vec4(0.004), w);\n" +
  " a.w = clamp((w.w - 0.5 + ((rvN(P * 0.9) - 0.5) * 0.9 + (rvN(P * 4.1) - 0.5) * 0.25)) * 6.0 + 0.5, 0.0, 1.0) * step(0.004, w.w); return a; }\n" +
  "vec3 rvTex(vec3 base, vec4 a, vec3 P, vec3 N, float dist){\n" +
  " if (a.x + a.y + a.z < 0.004) return base;\n" +
  " float fd = clamp(1.0 - dist / 55.0, 0.0, 1.0);\n" +
  " float g1 = rvN(P * 0.7), g2 = rvN(P * 3.6), g3 = rvN(P * vec3(31.0, 11.0, 31.0)), g4 = rvN(P * 13.0);\n" +
  " vec3 gr = mix(rvL(vec3(0.30, 0.47, 0.18)), rvL(vec3(0.47, 0.62, 0.27)), g1);\n" +
  " gr = mix(gr, rvL(vec3(0.25, 0.40, 0.15)), smoothstep(0.5, 0.9, g2) * 0.35);\n" +
  " gr = mix(gr, rvL(vec3(0.58, 0.62, 0.30)), smoothstep(0.78, 0.92, g4) * 0.35);\n" +
  " gr *= 0.82 + g3 * 0.36 * fd + 0.18 * (1.0 - fd);\n" +
  " float d1 = rvN(P * 0.8), d2 = rvN(P * 5.1), d3 = rvN(P * 17.0), d4 = rvN(P * 41.0);\n" +
  " vec3 di = mix(rvL(vec3(0.36, 0.26, 0.17)), rvL(vec3(0.50, 0.38, 0.26)), d1);\n" +
  " di = mix(di, rvL(vec3(0.27, 0.19, 0.12)), smoothstep(0.6, 0.85, d2) * 0.55);\n" +
  " di = mix(di, rvL(vec3(0.62, 0.56, 0.48)), smoothstep(0.76, 0.82, d3) * fd);\n" +
  " di *= 0.88 + d4 * 0.24 * fd + 0.12 * (1.0 - fd);\n" +
  // Asphalt: dunkles Grau, feine helle Splitt-Körner, ausgebesserte Flecken, ganz feine Risse
  " float s1 = rvN(P * 0.45), s2 = rvN(P * 61.0), s3 = rvN(P * 9.0), s4 = rvN(P * vec3(2.2, 0.6, 2.2));\n" +
  " vec3 as = mix(rvL(vec3(0.22, 0.225, 0.235)), rvL(vec3(0.27, 0.275, 0.285)), s1);\n" +
  " as = mix(as, rvL(vec3(0.17, 0.175, 0.18)), smoothstep(0.62, 0.7, s4) * 0.7);\n" +
  " as *= 0.9 + smoothstep(0.72, 0.9, s2) * 0.5 * fd + (s3 - 0.5) * 0.1;\n" +
  " as *= 1.0 - smoothstep(0.495, 0.5, abs(rvN(P * 1.3 + vec3(s3 * 0.4)) - 0.5) + 0.5 - 0.004) * 0.35 * fd;\n" +
  " vec3 c = base;\n c = mix(c, di, a.y);\n c = mix(c, as, a.z);\n c = mix(c, gr, a.x);\n return c;\n}\n";

// Pfütze: Spiegelbild aus der Sonde (kastenprojiziert) oder dem Himmel, Fresnel, leichte Kräuselung
export const WET_U = { uWetK: { value: 1 } };   // Pfützen-Spiegelung (Grafik-Tweaker)
const WET = "uniform float uWetK; uniform samplerCube uProbe; uniform float uProbeOn; uniform vec3 uProbeP; uniform vec3 uProbeMin; uniform vec3 uProbeMax; uniform vec3 uSkyZ; uniform vec3 uSkyH; uniform vec3 uSunDir; uniform vec3 uSunCol;\n" +
  "vec3 rvRefl(vec3 P, vec3 N, vec3 V){ vec3 R = reflect(V, N);\n" +
  " if (uProbeOn > 0.5) { vec3 f = (uProbeMax - P) / R, b = (uProbeMin - P) / R, m = max(f, b); float d = min(min(m.x, m.y), m.z); vec3 hp = P + R * max(d, 0.0); return textureCube(uProbe, hp - uProbeP).rgb; }\n" +
  " return mix(uSkyH, uSkyZ, pow(clamp(R.y, 0.0, 1.0), 0.5)); }\n";

function lmPatch(sh, on) {
  if (!on) return;
  sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace("irradiance += getHemisphereLightIrradiance(", "irradiance += 0.0 * getHemisphereLightIrradiance("));
}

const SHARED = new Map();
let PROBE_NONE = null;
function probeNone() { if (!PROBE_NONE) { PROBE_NONE = new THREE.CubeTexture(); } return PROBE_NONE; }

// Beton: Grundmaterial der Formen (weltfeste Körnung, nichts wird gestreckt). opts: grain, ao, lm { tex, k }
export function concrete(hex, opts) {
  opts = opts || {};
  const lm = opts.lm || null;
  const key = "c/" + hex + "/" + (opts.grain != null ? opts.grain : 1) + "/" + (opts.ao != null ? opts.ao : 1) + (lm ? "/lm" + lm.tex.uuid + "/" + lm.k : "");
  if (SHARED.has(key)) return SHARED.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.92, metalness: 0 });
  m.shadowSide = THREE.FrontSide;
  if (lm) { m.lightMap = lm.tex; m.lightMapIntensity = lm.k; }
  const grain = opts.grain != null ? opts.grain : 1, ao = lm ? 0 : (opts.ao != null ? opts.ao : 1);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: grain }; sh.uniforms.uAO = { value: ao };
    sh.vertexShader = "varying vec3 vRVw;\nvarying vec3 vRVn;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vRVw = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vRVn = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = "varying vec3 vRVw;\nvarying vec3 vRVn;\nuniform float uGrain;\nuniform float uAO;\n" + NOISE +
      sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" +
        " float rvD = length(vRVw - cameraPosition);\n" +
        " float rvG = ((rvN(vRVw * 0.45) - 0.5) * 0.07 + (rvN(vRVw * 3.1) - 0.5) * 0.05 * clamp(1.0 - rvD / 40.0, 0.0, 1.0)) * clamp(1.0 - rvD / 160.0, 0.0, 1.0);\n" +
        " diffuseColor.rgb *= 1.0 + rvG * uGrain;\n" +
        " diffuseColor.rgb *= 1.0 - uAO * (1.0 - smoothstep(0.0, 0.6, vRVw.y)) * (1.0 - abs(vRVn.y)) * 0.3;");
    lmPatch(sh, !!lm);
  };
  m.customProgramCacheKey = () => "rv-concrete" + (lm ? "-lm" : "");
  m.userData.shared = true; m.userData.rvBase = hex;
  SHARED.set(key, m);
  return m;
}

// Gemalte Oberfläche. opts: grain, ao, vertex (Gewichte aus Attribut tw, Gelände) oder map (DataTexture RGBA, Koordinate pu), lm, probe { tex, p, min, max }
export function surface(hex, opts) {
  opts = opts || {};
  const lm = opts.lm || null, pr = opts.probe || null;
  const key = opts.vertex ? "s/" + hex + "/" + opts.grain + "/" + opts.ao + (lm ? "/lm" + lm.tex.uuid + "/" + lm.k : "") + (pr ? "/pr" + pr.id : "") : null;
  if (key && SHARED.has(key)) return SHARED.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.92, metalness: 0 });
  m.shadowSide = THREE.FrontSide;
  if (lm) { m.lightMap = lm.tex; m.lightMapIntensity = lm.k; }
  const grain = opts.grain != null ? opts.grain : 1, ao = lm ? 0 : (opts.ao != null ? opts.ao : 1), map = opts.map || null;
  m.userData.paintMap = map;
  const PU = { uWetK: WET_U.uWetK, uProbe: { value: pr ? pr.tex : probeNone() }, uProbeOn: { value: pr ? 1 : 0 }, uProbeP: { value: pr ? pr.p.clone() : new THREE.Vector3() }, uProbeMin: { value: pr ? pr.min.clone() : new THREE.Vector3(-1, -1, -1) }, uProbeMax: { value: pr ? pr.max.clone() : new THREE.Vector3(1, 1, 1) } };
  m.userData.probeU = PU;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: grain }; sh.uniforms.uAO = { value: ao };
    Object.assign(sh.uniforms, PU, { uSkyZ: BAKE_U.uSkyZ, uSkyH: BAKE_U.uSkyH, uSunDir: BAKE_U.uSunDir, uSunCol: BAKE_U.uSunCol });
    if (map) sh.uniforms.uPaint = { value: map };
    const attr = opts.vertex ? "attribute vec4 tw;\nvarying vec4 vRVt;\n" : "attribute vec2 pu;\nvarying vec2 vRVu;\n";
    const pass = opts.vertex ? "\n vRVt = tw;" : "\n vRVu = pu;";
    sh.vertexShader = "varying vec3 vRVw;\nvarying vec3 vRVn;\n" + attr + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vRVw = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vRVn = normalize(mat3(modelMatrix) * objectNormal);" + pass);
    const wsrc = opts.vertex ? " vec4 rvW = vRVt;\n" : " vec4 rvW = texture2D(uPaint, vRVu);\n";
    sh.fragmentShader = "varying vec3 vRVw;\nvarying vec3 vRVn;\nuniform float uGrain;\nuniform float uAO;\nfloat rvWet;\n" + (opts.vertex ? "varying vec4 vRVt;\n" : "varying vec2 vRVu;\nuniform sampler2D uPaint;\n") + NOISE + TEX + WET +
      sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" +
        " float rvD = length(vRVw - cameraPosition);\n" +
        " float rvG = ((rvN(vRVw * 0.45) - 0.5) * 0.07 + (rvN(vRVw * 3.1) - 0.5) * 0.05 * clamp(1.0 - rvD / 40.0, 0.0, 1.0)) * clamp(1.0 - rvD / 160.0, 0.0, 1.0);\n" +
        " diffuseColor.rgb *= 1.0 + rvG * uGrain;\n" + wsrc +
        " vec4 rvA = rvMask(rvW, vRVw);\n" +
        " diffuseColor.rgb = rvTex(diffuseColor.rgb, rvA, vRVw, vRVn, rvD);\n" +
        " rvWet = rvA.w * smoothstep(0.55, 0.85, abs(vRVn.y));\n" +
        " diffuseColor.rgb *= mix(1.0, 0.42, rvWet);\n" +
        " diffuseColor.rgb *= 1.0 - uAO * (1.0 - smoothstep(0.0, 0.6, vRVw.y)) * (1.0 - abs(vRVn.y)) * 0.3;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.05, rvWet);")
      .replace("#include <opaque_fragment>", " if (rvWet > 0.001) { vec3 rvV = normalize(vRVw - cameraPosition); vec3 rvNn = normalize(vRVn + vec3(rvN(vRVw * 7.0 + vec3(0.0, 0.0, 0.0)) - 0.5, 0.0, rvN(vRVw * 7.0 + vec3(9.1)) - 0.5) * 0.025);\n" +
        "  float rvF = 0.03 + 0.97 * pow(1.0 - max(dot(-rvV, rvNn), 0.0), 5.0);\n" +
        "  vec3 rvR = rvRefl(vRVw, rvNn, rvV); outgoingLight = mix(outgoingLight, outgoingLight * 0.6 + rvR * uWetK, rvF * rvWet * 0.92 * min(1.0, uWetK * 2.0)); }\n#include <opaque_fragment>");
    lmPatch(sh, !!lm);
  };
  m.customProgramCacheKey = () => (opts.vertex ? "rv-surf-v" : "rv-surf-m") + (lm ? "-lm" : "");
  m.userData.rvBase = hex;
  if (key) { m.userData.shared = true; SHARED.set(key, m); }
  return m;
}
export function clearShared() { SHARED.forEach((m) => m.dispose()); SHARED.clear(); }
