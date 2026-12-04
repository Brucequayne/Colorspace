// ===== textures.js · Gemalte Oberflächen (seit v0.28): Gras, Erde, Sand auf Gelände und Strukturen =====
// Ein Material wie concrete() (gleiche Körnung, gleicher Kontaktschatten), dazu drei prozedurale Texturen im Shader,
// gemischt nach Gewichten 0…1: beim Gelände je Rasterpunkt (Attribut tw), bei Strukturen aus einer Malkarte (Textur uPaint, Koordinate pu).
// Die Übergänge sind mit Rauschen ausgefranst, damit keine glatten Kreise vom Pinsel zu sehen sind. Feine Details blenden mit der Entfernung aus.
import * as THREE from "three";

export const LAYERS = [
  { id: "grass", c: "#5E8C3A" },
  { id: "dirt", c: "#7A5A3C" },
  { id: "sand", c: "#D6C08C" }
];

const NOISE = "float pruH(vec3 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n" +
  "float pruN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);" +
  " return mix(mix(mix(pruH(i), pruH(i+vec3(1,0,0)), f.x), mix(pruH(i+vec3(0,1,0)), pruH(i+vec3(1,1,0)), f.x), f.y)," +
  " mix(mix(pruH(i+vec3(0,0,1)), pruH(i+vec3(1,0,1)), f.x), mix(pruH(i+vec3(0,1,1)), pruH(i+vec3(1,1,1)), f.x), f.y), f.z); }\n";

// Texturen: Farben als sRGB angegeben, im Shader linear gerechnet
const TEX = "vec3 pruL(vec3 s){ return pow(s, vec3(2.2)); }\n" +
  "vec3 pruTex(vec3 base, vec3 w, vec3 P, vec3 N, float dist){\n" +
  " if (w.x + w.y + w.z < 0.004) return base;\n" +
  " float fd = clamp(1.0 - dist / 55.0, 0.0, 1.0);\n" +
  // ausgefranste Ränder: Gewicht + Rauschen, dann steil auf 0…1
  " float e = (pruN(P * 1.7) - 0.5) + (pruN(P * 6.3) - 0.5) * 0.45;\n" +
  " vec3 a = clamp((w - 0.5 + e * 0.6) * 3.2 + 0.5, 0.0, 1.0) * step(vec3(0.004), w);\n" +
  // Gras: großflächig grüne Flecken, dunklere Büschel, feine Halm-Körnung (in y gestaucht, wirkt an Wänden wie Moos)
  " float g1 = pruN(P * 0.7), g2 = pruN(P * 3.6), g3 = pruN(P * vec3(31.0, 11.0, 31.0)), g4 = pruN(P * 13.0);\n" +
  " vec3 gr = mix(pruL(vec3(0.30, 0.47, 0.18)), pruL(vec3(0.47, 0.62, 0.27)), g1);\n" +
  " gr = mix(gr, pruL(vec3(0.25, 0.40, 0.15)), smoothstep(0.5, 0.9, g2) * 0.35);\n" +
  " gr = mix(gr, pruL(vec3(0.58, 0.62, 0.30)), smoothstep(0.78, 0.92, g4) * 0.35);\n" +
  " gr *= 0.82 + g3 * 0.36 * fd + 0.18 * (1.0 - fd);\n" +
  // Erde: braun gefleckt, Krümel, kleine helle Steinchen
  " float d1 = pruN(P * 0.8), d2 = pruN(P * 5.1), d3 = pruN(P * 17.0), d4 = pruN(P * 41.0);\n" +
  " vec3 di = mix(pruL(vec3(0.36, 0.26, 0.17)), pruL(vec3(0.50, 0.38, 0.26)), d1);\n" +
  " di = mix(di, pruL(vec3(0.27, 0.19, 0.12)), smoothstep(0.6, 0.85, d2) * 0.55);\n" +
  " di = mix(di, pruL(vec3(0.62, 0.56, 0.48)), smoothstep(0.76, 0.82, d3) * fd);\n" +
  " di *= 0.88 + d4 * 0.24 * fd + 0.12 * (1.0 - fd);\n" +
  // Sand: hell, sehr feines Korn, flache Windrippel auf ebenen Flächen
  " float s1 = pruN(P * 0.55), s2 = pruN(P * 47.0), s3 = pruN(P * 0.25);\n" +
  " float rip = sin(P.x * 3.1 + P.z * 1.4 + pruN(P * 0.6) * 6.0) * 0.5 + 0.5;\n" +
  " vec3 sa = mix(pruL(vec3(0.80, 0.70, 0.50)), pruL(vec3(0.90, 0.82, 0.63)), s1);\n" +
  " sa = mix(sa, pruL(vec3(0.74, 0.62, 0.43)), smoothstep(0.6, 0.9, s3) * 0.4);\n" +
  " sa *= 0.94 + rip * 0.08 * abs(N.y) * fd + (s2 - 0.5) * 0.16 * fd;\n" +
  " vec3 c = base;\n c = mix(c, di, a.y);\n c = mix(c, sa, a.z);\n c = mix(c, gr, a.x);\n return c;\n}\n";

const SHARED = new Map();
// hex: Grundfarbe (wie bei concrete), opts: grain, ao, vertex (Gewichte aus Attribut tw) oder map (DataTexture, Koordinate pu)
export function surface(hex, opts) {
  opts = opts || {};
  const key = opts.vertex ? hex + "/v/" + opts.grain + "/" + opts.ao : null;
  if (key && SHARED.has(key)) return SHARED.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.94, metalness: 0 });
  m.shadowSide = THREE.FrontSide;
  const grain = opts.grain != null ? opts.grain : 1, ao = opts.ao != null ? opts.ao : 1, map = opts.map || null;
  m.userData.paintMap = map;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: grain }; sh.uniforms.uAO = { value: ao };
    if (map) sh.uniforms.uPaint = { value: map };
    const attr = opts.vertex ? "attribute vec3 tw;\nvarying vec3 vPRUt;\n" : "attribute vec2 pu;\nvarying vec2 vPRUu;\n";
    const pass = opts.vertex ? "\n vPRUt = tw;" : "\n vPRUu = pu;";
    sh.vertexShader = "varying vec3 vPRUw;\nvarying vec3 vPRUn;\n" + attr + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vPRUw = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vPRUn = normalize(mat3(modelMatrix) * objectNormal);" + pass);
    const wsrc = opts.vertex ? " vec3 pruW = vPRUt;\n" : " vec3 pruW = texture2D(uPaint, vPRUu).rgb;\n";
    sh.fragmentShader = "varying vec3 vPRUw;\nvarying vec3 vPRUn;\nuniform float uGrain;\nuniform float uAO;\n" + (opts.vertex ? "varying vec3 vPRUt;\n" : "varying vec2 vPRUu;\nuniform sampler2D uPaint;\n") + NOISE + TEX +
      sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" +
        " float pruD = length(vPRUw - cameraPosition);\n" +
        " float pruG = ((pruN(vPRUw * 0.45) - 0.5) * 0.07 + (pruN(vPRUw * 3.1) - 0.5) * 0.05 * clamp(1.0 - pruD / 40.0, 0.0, 1.0)) * clamp(1.0 - pruD / 160.0, 0.0, 1.0);\n" +
        " diffuseColor.rgb *= 1.0 + pruG * uGrain;\n" + wsrc +
        " diffuseColor.rgb = pruTex(diffuseColor.rgb, pruW, vPRUw, vPRUn, pruD);\n" +
        " diffuseColor.rgb *= 1.0 - uAO * (1.0 - smoothstep(0.0, 0.6, vPRUw.y)) * (1.0 - abs(vPRUn.y)) * 0.3;");
  };
  m.customProgramCacheKey = () => (opts.vertex ? "pru-surf-v" : "pru-surf-m");
  if (key) { m.userData.shared = true; SHARED.set(key, m); }
  return m;
}
