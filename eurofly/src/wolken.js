// ===== wolken.js · Volumetrische Wolken (seit Euro Flight Simulator v0.70) =====
// Ablauf je Bild (stylepost.js ruft Wolken3D.zeichne auf, bevor Farbe und Look gerechnet werden):
//   1. WETTER   Karte von oben (512², 164 km um die Kamera): Bedeckung, Turmhöhe, Regen. Passt zu den Wettergebieten (gebiet.js).
//   2. SCHATTEN Karte der Wolkenschatten entlang der Sonne (jedes 3. Bild).
//   3. INFO     4 Punkte: Dichte an der Kamera, Sonne an der Kamera, Regen an der Kamera (fürs Spiel zurückgelesen: Ton, Tropfen, Linsenreflex).
//   4. MARSCH   Sichtstrahl durch die Wolken in kleinerer Auflösung: Form aus zwei 3D-Texturen (Blumenkohl-Rauschen), Licht mit Mehrfachstreuung, Schleierwolken, Regen, Lichtstrahlen.
//   5. SAMMELN  Jedes Bild tastet andere Stellen ab; die letzten Bilder werden an die richtige Stelle geschoben und gemittelt (sonst Rauschen).
// Alle Regler stehen in FELDER (Wolken-Editor wolkenui.js), der Standard in WK_STD. Das alte System (stylepost.js: WOLKEN) bleibt für die Grafikstufe „Niedrig“.
import * as THREE from "three";
import { GB_U, GB_GLSL } from "ef/gebiet.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, f) => a + (b - a) * f, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* Gruppe | Schlüssel | Deutsch | Englisch | von | bis | Schritt | Einheit | Standard */
export const FELDER = [
  ["form", "basis", "Höhe der Unterseite", "Cloud base", 200, 5000, 50, " m", 1950],
  ["form", "dicke", "Höhe der Türme", "Tower height", 300, 9000, 50, " m", 4650],
  ["form", "groesse", "Größe der Wolken", "Cloud size", 3000, 30000, 250, " m", 18000],
  ["form", "turm", "Unterschied niedrig / hoch", "Low / tall variation", 0, 100, 1, " %", 53],
  ["form", "quell", "Quellform (Blumenkohl)", "Billow shape", 0, 100, 1, " %", 48],
  ["form", "rund", "Runde Kuppen", "Rounded tops", 0, 100, 1, " %", 72],
  ["form", "flach", "Flache Unterseite", "Flat base", 0, 100, 1, " %", 70],
  ["form", "schaerfe", "Schärfe der Ränder", "Edge sharpness", 0, 100, 1, " %", 62],
  ["form", "detail", "Fransen und Details", "Fringes and detail", 0, 100, 1, " %", 52],
  ["form", "detailG", "Größe der Details", "Detail size", 200, 3000, 20, " m", 780],
  ["form", "fetzen", "Zerrissen durch Wind", "Torn by wind", 0, 100, 1, " %", 67],
  ["form", "neigung", "Wind neigt die Türme", "Wind tilts towers", 0, 3000, 50, " m", 500],
  ["form", "haufen", "Haufen und Lücken", "Clusters and gaps", 0, 100, 1, " %", 60],
  ["form", "haufenG", "Größe der Haufen", "Cluster size", 3000, 40000, 500, " m", 13000],
  ["form", "samen", "Zufall", "Seed", 0, 99, 1, "", 56],
  ["licht", "dichte", "Dichte", "Density", 1, 100, 1, " %", 66],
  ["licht", "sonne", "Sonnenlicht", "Sunlight", 0, 300, 1, " %", 127],
  ["licht", "sonneF", "Sonnenfarbe übernehmen", "Use sun colour", 0, 100, 1, " %", 60],
  ["licht", "schatten", "Eigenschatten", "Self shadow", 0, 200, 1, " %", 79],
  ["licht", "streu", "Licht im Inneren", "Light inside", 0, 100, 1, " %", 35],
  ["licht", "rand", "Leuchtende Ränder im Gegenlicht", "Glowing edges against the sun", 0, 200, 1, " %", 119],
  ["licht", "randB", "Breite des Leuchtens", "Width of the glow", 0, 100, 1, " %", 40],
  ["licht", "puder", "Dunkle Falten zur Sonne", "Dark creases towards the sun", 0, 100, 1, " %", 30],
  ["licht", "himmel", "Himmelslicht", "Sky light", 0, 300, 1, " %", 100],
  ["licht", "bauch", "Dunkler Bauch", "Dark belly", 0, 100, 1, " %", 55],
  ["licht", "durch", "Licht durch dünne Stellen (von unten)", "Light through thin parts (from below)", 0, 200, 1, " %", 100],
  ["licht", "falten", "Tiefe Falten", "Deep creases", 0, 100, 1, " %", 63],
  ["licht", "farbeO", "Farbe des Himmelslichts oben", "Sky light colour, top", "farbe", 0, 0, "", "#b7cbe6"],
  ["licht", "farbeU", "Farbe des Lichts von unten", "Light colour from below", "farbe", 0, 0, "", "#a7adba"],
  ["licht", "abend", "Abendrot", "Evening glow", 0, 200, 1, " %", 143],
  ["zug", "tempo", "Zugtempo", "Drift speed", 0, 80, 1, " m/s", 45],
  ["zug", "richtung", "Zugrichtung", "Drift direction", 0, 359, 1, "°", 88],
  ["zug", "wandel", "Veränderung der Form", "Shape change", 0, 100, 1, " %", 42],
  ["zug", "wirbel", "Bewegung der Details", "Detail motion", 0, 100, 1, " %", 42],
  ["ferne", "dunst", "Dunst verschluckt Wolken ab", "Haze hides clouds from", 10000, 150000, 1000, " m", 105000],
  ["ferne", "sicht", "Sicht mitten in der Wolke", "Visibility inside a cloud", 20, 600, 10, " m", 230],
  ["ferne", "weit", "Sichtweite der Wolken", "Cloud view distance", 20000, 80000, 1000, " m", 75000],
  ["boden", "bschatten", "Wolkenschatten am Boden", "Cloud shadows on the ground", 0, 100, 1, " %", 53],
  ["boden", "bfarbe", "Farbe im Schatten", "Colour in shadow", "farbe", 0, 0, "", "#b4c0d6"],
  ["boden", "strahlen", "Lichtstrahlen durch Lücken", "Light shafts through gaps", 0, 100, 1, " %", 28],
  ["schleier", "sMenge", "Menge", "Amount", 0, 100, 1, " %", 65],
  ["schleier", "sHoehe", "Höhe", "Height", 5000, 14000, 100, " m", 12400],
  ["schleier", "sDichte", "Dichte", "Density", 0, 100, 1, " %", 64],
  ["schleier", "sGroesse", "Größe", "Size", 5000, 80000, 1000, " m", 78000],
  ["schleier", "sStreck", "Langgezogen", "Stretched", 0, 100, 1, " %", 22],
  ["regen", "rAb", "Regen ab Wolkenstärke", "Rain from cloud strength", 30, 100, 1, " %", 50],
  ["regen", "rStark", "Stärke", "Strength", 0, 100, 1, " %", 64],
  ["regen", "rSicht", "Regenschleier in der Ferne", "Rain curtains in the distance", 0, 100, 1, " %", 55],
  ["regen", "rFarbe", "Farbe der Schleier", "Curtain colour", "farbe", 0, 0, "", "#7d8797"],
  ["bild", "look", "Farben und Pinsel des Looks auf Wolken", "Look colours and brush on clouds", 0, 100, 1, " %", 53],
  ["bild", "hell", "Helligkeit", "Brightness", 30, 200, 1, " %", 161],
  ["bild", "kontrast", "Kontrast", "Contrast", 50, 200, 1, " %", 105],
  ["bild", "satt", "Farbigkeit", "Saturation", 0, 200, 1, " %", 112],
  ["bild", "schritte", "Genauigkeit", "Precision", 30, 200, 5, " %", 85],
  ["bild", "ruhe", "Glättung über mehrere Bilder", "Smoothing over frames", 0, 100, 1, " %", 66]
];
export const GRUPPEN = [["form", "Form", "Shape"], ["licht", "Licht", "Light"], ["zug", "Bewegung", "Motion"], ["boden", "Schatten und Strahlen", "Shadows and shafts"], ["schleier", "Schleierwolken (hoch)", "Veil clouds (high)"], ["regen", "Regen", "Rain"], ["ferne", "Ferne", "Distance"], ["bild", "Bild und Leistung", "Image and performance"]];
export const WK_VER = "0.71";   /* neue Nummer = der Standard unten gilt einmal für alle neu */
export const WK_STD = Object.fromEntries(FELDER.map((f) => [f[1], f[8]]));
export function norm(o) { const r = Object.assign({}, WK_STD); if (o && typeof o === "object") FELDER.forEach((f) => { const v = o[f[1]]; if (f[4] === "farbe") { if (/^#[0-9a-f]{6}$/i.test(v || "")) r[f[1]] = v; } else if (v != null && isFinite(+v)) r[f[1]] = clamp(+v, f[4], f[5]); }); return r; }

/* Wolkenschatten im Licht der Welt (style.js, patchMat): nimmt jedem beleuchteten Material das direkte Sonnenlicht weg. So verschwinden unter einer Wolke auch die scharfen Schlagschatten.
   Benutzt die Schattenkarte vom letzten Bild. uWkP = Stärke, Unterseite, Dicke der Wolken */
export const WK_U = { uWkP: { value: new THREE.Vector4(0, 0, 1, 0) }, uWkM: { value: new THREE.Vector4(0, 0, 1, 0) }, uWkL: { value: new THREE.Vector3(0, 1, 0) }, tWk: { value: null } };
export const WK_DECL = `uniform vec4 uWkP, uWkM; uniform vec3 uWkL; uniform sampler2D tWk;
float wkWelt(vec3 p) { if (uWkP.x < 0.001) return 1.0; vec2 b = (p.xz - uWkL.xz / uWkL.y * p.y - uWkM.xy) / uWkM.z; float s = textureLod(tWk, b + 0.5, 0.0).r; s = mix(s, 1.0, max(smoothstep(0.43, 0.5, max(abs(b.x), abs(b.y))), smoothstep(uWkP.y + 0.05 * uWkP.z, uWkP.y + 0.6 * uWkP.z, p.y))); return mix(1.0, s, uWkP.x); }
float wkSonne(vec3 vp) { return uWkP.x < 0.001 ? 1.0 : wkWelt(cameraPosition - transpose(mat3(viewMatrix)) * vp); }
`;
export const WK_LICHT = "#include <lights_fragment_begin>\n{ float wkS = wkSonne(vViewPosition); reflectedLight.directDiffuse *= wkS; reflectedLight.directSpecular *= wkS; }";

// ---------- 1. Form-Texturen (einmal auf der Grafikkarte gerechnet, nahtlos kachelbar) ----------
const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const RAUSCH = `varying vec2 vUv; uniform float uZ, uArt;
vec3 h33(vec3 p) { uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = q.x ^ q.y ^ q.z; n ^= n >> 15; q = n * uvec3(1597334673u, 3812015801u, 2798796415u); q ^= q >> 13; return vec3(q) * (2.0 / 4294967295.0) - 1.0; }
float perlin(vec3 x, float f) {
  vec3 p = floor(x), w = fract(x), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  #define G(o) dot(h33(mod(p + o, f)), w - o)
  return mix(mix(mix(G(vec3(0,0,0)), G(vec3(1,0,0)), u.x), mix(G(vec3(0,1,0)), G(vec3(1,1,0)), u.x), u.y), mix(mix(G(vec3(0,0,1)), G(vec3(1,0,1)), u.x), mix(G(vec3(0,1,1)), G(vec3(1,1,1)), u.x), u.y), u.z);
}
/* Schleifen mit Abbruch über Uniforms: sonst rollt der Shader-Übersetzer unter Windows alles aus und braucht viele Sekunden */
uniform int uN27, uNw; uniform float uWf[9]; uniform vec4 uWg[9];
float worley(vec3 x, float f) { vec3 id = floor(x), p = fract(x); float d = 1e4; for (int i = 0; i < 27; i++) { if (i >= uN27) break; vec3 o = vec3(float(i % 3), float((i / 3) % 3), float(i / 9)) - 1.0, h = h33(mod(id + o, f)) * 0.5 + 0.5 + o - p; d = min(d, dot(h, h)); } return 1.0 - min(d, 1.0); }
float pfbm(vec3 p, float f, int n) { float a = 1.0, s = 0.0, m = 0.0; for (int i = 0; i < 6; i++) { if (i >= n) break; s += a * perlin(p * f, f); m += a; f *= 2.0; a *= 0.56; } return s / m; }
void main() {
  vec3 p = vec3(vUv, uZ); vec4 w = vec4(0.0); for (int k = 0; k < 9; k++) { if (k >= uNw) break; w += worley(p * uWf[k], uWf[k]) * uWg[k]; }
  if (uArt < 0.5) {   /* Form: r = Perlin-Worley (große Ballen), g/b = Worley mittel und fein, a = Perlin */
    float pf = abs(mix(1.0, pfbm(p, 4.0, 6) * 1.6, 0.5) * 2.0 - 1.0), r = w.x + clamp(pf, 0.0, 1.0) * (1.0 - w.x);
    gl_FragColor = vec4(clamp((r - 0.42) / 0.56, 0.0, 1.0), w.y, w.z, clamp(pfbm(p + 0.37, 3.0, 5) * 1.3 + 0.5, 0.0, 1.0));
  } else gl_FragColor = vec4(w.xyz, clamp(pfbm(p, 4.0, 4) * 1.4 + 0.5, 0.0, 1.0));
}`;
function rausch3D(r, n, art) {
  /* je Kanal drei Größen (0,625 · 0,25 · 0,125) */
  const W3 = (c, f) => [[c, f, 0.625], [c, f * 2, 0.25], [c, f * 4, 0.125]], WF = art ? [...W3(0, 3), ...W3(1, 6), [2, 14, 1], [2, 14, 0], [2, 14, 0]] : [...W3(0, 4), ...W3(1, 6), ...W3(2, 12)];
  const T = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType }), x = T.texture; x.wrapS = x.wrapT = x.wrapR = THREE.RepeatWrapping; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = false; x.colorSpace = THREE.NoColorSpace;
  const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: RAUSCH, uniforms: { uZ: { value: 0 }, uArt: { value: art }, uN27: { value: 27 }, uNw: { value: art ? 7 : 9 }, uWf: { value: WF.map((q) => q[1]) }, uWg: { value: WF.map((q) => new THREE.Vector4(q[0] === 0 ? q[2] : 0, q[0] === 1 ? q[2] : 0, q[0] === 2 ? q[2] : 0, 0)) } }, depthTest: false, depthWrite: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), S = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false; S.add(q);
  for (let i = 0; i < n; i++) { m.uniforms.uZ.value = (i + 0.5) / n; x.generateMipmaps = i === n - 1; r.setRenderTarget(T, i); r.render(S, c); } r.setRenderTarget(null); x.generateMipmaps = false; m.dispose(); q.geometry.dispose(); return T;
}

// ---------- 2. Gemeinsamer Shader-Teil ----------
const KOPF = `varying vec2 vUv;
uniform sampler3D tForm, tFein; uniform sampler2D tWet; uniform vec4 uWM, uFo, uFp, uFq, uDr, uDd; uniform vec3 uLs; uniform float uExt, uDg;
/* uWM = Mitte x, z der Wetterkarte, Kante, Punkte | uFo = Unterseite, Dicke, 1/Größe, 1/Details | uFp = Quell, Rund, Flach, 1/Weichheit | uFq = Fransen, Fetzen, Neigung x, z | uDr = Versatz der Form xyz | uDd = Versatz der Details xyz */
vec4 wetter(vec2 p) { return textureLod(tWet, (p - uWM.xy) / uWM.z + 0.5, 0.0); }
float hFr = 0.0, maN = 0.0, faN = 0.5, buN = 0.5;   /* Höhe 0…1 in der Wolke, Falte (0 = Tal, 1 = Kuppe) */
/* Dichte 0…1. w = Wetter an der Stelle, lod = Mipstufe, fein = 0…1 Anteil der Details */
float dichte(vec3 p, vec4 w, float lod, float fein) {
  float top = max(w.g, 0.04), h = (p.y - uFo.x) / (uFo.y * top); hFr = h; if (h <= 0.0 || h >= 1.0 || w.r < 0.004) return 0.0;
  vec3 q = p; q.xz -= uFq.zw * h * h * top; vec3 q0 = q * uFo.z; q0.y *= uDd.w; vec4 n = textureLod(tForm, q0 + uDr.xyz, lod);   /* uDd.w: flache Wolken aus einem Guss, hohe Türme mit Stockwerken */
  float s = n.r * mix(1.0, n.g * 1.28, uFp.x) - (1.0 - n.b) * 0.22 * uFp.x; s = (s - 0.42) * mix(1.0, 1.75, uFp.x) + 0.42;
  float thr = mix(0.92, -0.12, w.r) + mix(0.3, 1.0, uFp.y) * pow(h, 1.6) * mix(0.6, 1.0, w.r) + smoothstep(0.65, 1.0, h) * 0.55;
  faN = n.g; buN = clamp((n.g * 0.6 + n.b * 0.4 - 0.71) * 1.7 + 0.5, 0.0, 1.0);
  if (fein > 0.01 && h < 0.3) { vec4 b = textureLod(tFein, q * uFo.w * 0.42 + uDd.xyz * 0.42 + 0.17, max(lod + uDg - 1.25, 0.0)); buN = clamp(buN + (b.r * 0.6 + b.g * 0.4 - 0.69) * 2.4 * fein, 0.0, 1.0); }   /* v0.73: kleinere Beulen in der Unterseite, sonst ist sie aus der Nähe eine glatte Platte */
  float boden = smoothstep(0.0, mix(0.35, 0.05, uFp.z), h - (1.0 - buN) * 0.13 * (1.0 - 0.5 * uFp.z)), d = (s - thr) * boden - (1.0 - boden) * 0.05 * uFp.z;
  maN = s - thr; if (d <= 0.0) return 0.0;
  if (fein > 0.01) {
    vec3 u = q * uFo.w + uDd.xyz; u.xz += (n.gb - 0.5) * 0.35 * uFq.y; vec4 k = textureLod(tFein, u, max(lod + uDg, 0.0)); float f = k.r * 0.6 + k.g * 0.3 + k.b * 0.1;
    if (lod < -1.2) { vec4 k2 = textureLod(tFein, u * 3.7 + 0.31, max(lod + uDg + 1.9, 0.0)); f = mix(f, f * 0.72 + (k2.r * 0.7 + k2.g * 0.3) * 0.28, smoothstep(-1.2, -2.4, lod)); }   /* ganz nah: noch eine Größe feiner */
    float r = mix(mix(f, k.a, uFq.y), 1.0 - f, smoothstep(0.02, 0.2, h) * (1.0 - 0.6 * uFq.y));   /* oben Knollen, unten und bei Wind Fetzen */
    d -= (r - 0.12) * uFq.x * fein * 1.15 * (1.0 - smoothstep(0.1, 0.9, d));
  }
  return clamp(d * uFp.w / (1.0 + exp2(lod) * 0.35), 0.0, 1.0) * mix(0.55, 1.0, smoothstep(0.0, 0.5, h));
}
float hg(float c, float g) { return (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * c, 0.0001), 1.5); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
/* Zufall fürs Wetter: wiederholt sich erst nach 64 Zellen (mehrere hundert Kilometer) */
const WETTER = `varying vec2 vUv; uniform vec4 uWM, uWa, uWb, uWc; ${GB_GLSL}
/* uWa = Menge, Haufen, 1/Haufengröße, Turm | uWb = Versatz x, z, Zeit, Samen | uWc = Regen ab, Regen Stärke, Dicke 0…1, – */
float h13(vec3 p) { uvec3 q = uvec3(ivec3(mod(p, 64.0))) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; n ^= n >> 15; n *= 2798796415u; return float(n ^ (n >> 13)) / 4294967295.0; }
float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y), mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  vec2 p = uWM.xy + (vUv - 0.5) * uWM.z; gebiet(p); float m = uWa.x; if (uReg.z > 0.01) m = gbG > 0.0 ? m + (max(m, 0.97) - m) * gbG * 0.95 * uReg.z : m * (1.0 + gbG);
  vec2 q = p * uWa.z + uWb.xy; float t = uWb.z;
  float n = vn(vec3(q, t)) * 0.52 + vn(vec3(q * 2.0 + 17.0, t * 1.7 + 5.0)) * 0.3 + vn(vec3(q * 4.0 + 31.0, t * 2.3 + 9.0)) * 0.18, n2 = vn(vec3(q * 1.5 + 41.0, t + 21.0)) * 0.6 + vn(vec3(q * 3.0 + 7.0, t * 1.3 + 3.0)) * 0.4;
  float c = clamp(m + (n - 0.5) * 2.6 * uWa.y * min(1.0, 4.0 * m * (1.0 - m) + 0.12), 0.0, 1.0) * smoothstep(0.0, 0.05, m);
  float tu = smoothstep(0.35, 0.72, n2 + (n - 0.5) * 0.35), hoch = mix(1.0, mix(0.36, 1.0, tu), uWa.w); hoch *= mix(0.55, 1.0, smoothstep(0.05, 0.6, c));   /* kleine Wolken bleiben flach */
  if (uReg.z > 0.01) hoch *= mix(0.6, 1.0, smoothstep(-0.3, 0.7, gbG * uReg.z));
  float stark = c * mix(0.45, 1.0, hoch) * mix(0.5, 1.05, uWc.z), r = smoothstep(uWc.x, min(uWc.x + 0.2, 1.05), stark) * uWc.y;
  gl_FragColor = vec4(c, hoch, r, stark);
}`;
/* Wolkenschatten: Punkt der Karte = Stelle auf Meereshöhe, von dort entlang der Sonne durch die Schicht */
const SCHATTEN = KOPF + `uniform vec4 uSM;
void main() {
  vec2 b = uSM.xy + (vUv - 0.5) * uSM.z; vec2 k = uLs.xz / uLs.y; float od = 0.0, dy = uFo.y / 10.0;
  for (int i = 0; i < 10; i++) { float y = uFo.x + (float(i) + 0.5) * dy; vec3 p = vec3(b.x + k.x * y, y, b.y + k.y * y); od += dichte(p, wetter(p.xz), 2.0, 0.0); }
  gl_FragColor = vec4(exp(-od * dy / uLs.y * uExt * 0.4), 0.0, 0.0, 1.0);
}`;
/* Licht an einer Stelle: Weg zur Sonne in wachsenden Schritten */
const LICHT = `uniform vec3 uSo, uAo, uAu; uniform vec4 uLi, uLj; uniform float uLn;
/* uLi = Eigenschatten, Licht im Inneren, Rand, Breite | uLj = Puder, Bauch, Falten, Himmel | uSo = Sonne, uAo/uAu = Himmelslicht oben/unten */
float jL = 0.5;   /* Versatz je Bildpunkt und Bild: sonst Streifen im Schatten */
float weg(vec3 p, float lod) { float s = 0.0, l = 45.0, t = 0.0; for (int i = 0; i < 7; i++) { if (float(i) >= uLn) break; vec3 q = p + uLs * (t + l * jL); s += dichte(q, wetter(q.xz), lod + float(i) * 0.45, i < 2 ? 0.6 : 0.0) * l; t += l; l *= 1.85; } return s; }
float phase(float c) { return mix(1.0, mix(hg(c, -0.18), hg(c, mix(0.88, 0.45, uLi.w)), 0.55), clamp(uLi.z, 0.0, 1.0)) * (1.0 + max(uLi.z - 1.0, 0.0) * pow(max(c, 0.0), 4.0)); }
vec3 beleuchten(vec3 p, vec4 w, float d, float ph, float ph2, float lod) {
  float h = hFr, fa = faN, ma = maN, bu = buN, od = weg(p, lod) * uExt * uLi.x * 0.38, st = uLi.y;
  float e = exp(-od) * ph + st * 0.8 * exp(-od * 0.3) * ph2 + st * st * 0.6 * exp(-od * 0.08); e /= 1.0 + 0.5 * st;
  e *= mix(1.0, 1.0 - 0.8 * exp(-od * 2.5 - d), uLj.x);
  float ao = 1.0, unt = uLj.w * (1.0 - smoothstep(0.1, 0.5, h)); if (uLj.z > 0.01) { vec3 q = p + vec3(0.0, 60.0 + 140.0 * jL, 0.0); float o = dichte(q, wetter(q.xz), lod + 0.6, 0.35); q.y += 180.0 + 300.0 * jL; o += 1.6 * dichte(q, wetter(q.xz), lod + 1.4, 0.0); ao = mix(1.0, exp(-o * 1.15), uLj.z); }
  float kl = 1.0 - smoothstep(0.12, 0.6, w.a), ba = uLj.y * (1.0 - 0.65 * kl);   /* kleine Wolken lassen Licht durch, ihr Bauch bleibt hell */
  vec3 a = (1.0 + 1.2 * kl) * mix(uAu * mix(1.0, 0.45, ba), uAo, smoothstep(0.0, 0.9, h)) * mix(1.0, 0.4 + 0.6 * smoothstep(0.0, 0.75, h), ba) * mix(0.35, 1.0, ao) * mix(1.0, 0.35 + 1.05 * smoothstep(0.35, 0.95, fa), uLj.z * (1.0 - 0.7 * min(unt, 1.0)));
  /* v0.73: Von unten sah die Wolke wie eine graue Platte aus, dünne Ränder waren so dunkel wie die dicke Mitte. Jetzt kommt das Tageslicht von oben durch: je weniger Wolke darüber, desto heller */
  if (unt > 0.01) {
    float q = clamp(ma / 0.6, 0.0, 1.0), tau = uFo.y * w.g * (1.0 - h) * 0.5 * q * sqrt(q) * uExt * mix(0.2, 2.4, bu * bu * (3.0 - 2.0 * bu));   /* Beulen nach unten sind dicker und dunkler, Mulden heller */
    a += (uAo * 0.7 + uSo * 0.38 * clamp(uLs.y * 1.4 + 0.15, 0.0, 1.0)) * unt / (1.0 + 0.09 * tau);
  }
  return uSo * e * mix(0.72, 1.0, ao) * mix(1.0, 0.7 + 0.4 * smoothstep(0.3, 0.9, fa), uLj.z) + a;
}
`;
/* INFO: x = 0: Schwächung je Meter an der Kamera, Sonne an der Kamera (0…1), Regen, Bedeckung · x = 1: Farbe mitten in der Wolke, Wolkenstärke */
const INFO = KOPF + LICHT + `uniform vec3 uCam; uniform sampler2D tSch; uniform vec4 uSM;
void main() {
  vec4 w = wetter(uCam.xz); float d = dichte(uCam, w, 0.0, 1.0);
  if (vUv.x < 0.5) { vec2 b = (uCam.xz - uLs.xz / uLs.y * uCam.y - uSM.xy) / uSM.z + 0.5; float s0 = textureLod(tSch, b, 0.0).r, s = mix(s0, exp(-weg(uCam, 1.0) * uExt * 0.35), smoothstep(uFo.x - 200.0, uFo.x + 100.0, uCam.y)); gl_FragColor = vec4(d * uExt, s, w.b * (1.0 - smoothstep(uFo.x, uFo.x + 0.3 * uFo.y, uCam.y)), w.r); }
  else gl_FragColor = vec4(beleuchten(uCam, w, max(d, 0.2), 1.0, 1.0, 0.5), w.a);
}`;
const MARSCH = `layout(location = 1) out highp vec4 aus2;
` + KOPF + LICHT + `uniform sampler2D tDep, tSch; uniform vec3 uRayX, uRayY, uRayZ, uNF, uCam, uHor, uRf; uniform vec4 uSM, uMa, uMb, uSl, uSm; uniform float uBild, uNah, uPix, uFern, uRs;
/* uMa = Schritte, kleinster Schritt, Wachstum, Sichtweite | uMb = Dunst, Regenschleier, Strahlen, Wasserhöhe | uSl = Schleier: Menge, Höhe, Dichte, 1/Größe | uSm = Streckung, sin, cos, Versatz */
void main() {
  vec2 n = vUv * 2.0 - 1.0; vec3 ray = uRayX * n.x + uRayY * n.y + uRayZ, v = normalize(ray);
#ifdef SPIEGEL   /* v0.71: Blick der gespiegelten Kamera, nur nach oben und ohne Hindernisse */
  float dS = 1e6; if (v.y < -0.03) { gl_FragColor = vec4(0.0); aus2 = vec4(900.0, 0.0, 0.0, 1.0); return; } v.y = max(v.y, 0.0004);
#else
  float z = texture2D(tDep, vUv).x, dS = z >= 0.9999999 ? 1e6 : length(ray) * (uNF.x / max(uNF.y - z * uNF.z, 1e-6));
#endif
  if (dS < uNah) dS = v.y < -0.0001 ? max(uCam.y - uMb.w, 1.0) / -v.y : 1e6;   /* Flugzeug und andere nahe Dinge: dahinter weiterrechnen, den Rest macht das Einsetzen (stylepost.js) */
  float ce = min(dS, uMa.w), jit = ign(gl_FragCoord.xy + 5.588238 * mod(uBild, 64.0)), mu = dot(v, uLs), ph = phase(mu), ph2 = phase(mu * 0.5);
  vec3 col = vec3(0.0); float Tr = 1.0, tS = 0.0, tW = 0.0;
  float yB = uFo.x, yT = uFo.x + uFo.y, a0 = 0.0, a1 = -1.0;
  if (abs(v.y) < 0.00001) { if (uCam.y > yB && uCam.y < yT) a1 = ce; } else { float ta = (yB - uCam.y) / v.y, tb = (yT - uCam.y) / v.y; a0 = max(min(ta, tb), 0.0); a1 = min(max(ta, tb), ce); }
  if (a1 > a0) {
    jL = ign(gl_FragCoord.xy + vec2(113.7, 47.3) + 5.588238 * mod(uBild * 7.0 + 31.0, 64.0)); float t = a0, ds = uMa.y + t * uMa.z, st = 0.0, tv = a0; t += ds * jit * 2.6; bool in_ = false; int leer = 0;
    /* v0.75: Die Schritte reichen immer bis ans Ende. Vorher verbrauchte ein Strahl, der am Rand einer nahen Wolke entlangstrich, dort alle Schritte, und die Wolken dahinter fehlten: Löcher und durchsichtige Streifen an jedem Wolkenrand.
       Jetzt darf so ein Strahl die Hälfte mehr rechnen, und wird es trotzdem knapp, werden seine Schritte größer (wa = ln der Entfernung am Ende) */
    float sm = uMa.x * 1.5, wa = log(uMa.y + a1 * uMa.z);
    for (int i = 0; i < 360; i++) {
      if (float(i) >= sm || t > a1 || Tr < 0.012) break;
      ds = uMa.y + t * uMa.z; ds *= max(1.0, (wa - log(ds)) / (2.6 * uMa.z) / max((sm - float(i)) * 0.8, 1.0)); vec3 p = uCam + v * t; vec4 w = wetter(p.xz); float px = t * uPix, lod = log2(max(px, 2.0) * uFo.z * 128.0), fein = 1.0 - smoothstep(18000.0, 45000.0, t);
      if (!in_) {   /* Suche: große Schritte mit der groben Form. Treffer: Eintrittspunkt durch Halbieren genau suchen, dann mit kleinen Schritten hinein */
        if (w.r > 0.01 && dichte(p, w, max(lod, 0.0), 0.0) > 0.0) {
          if (fein > 0.01 && dichte(p, w, lod, fein) <= 0.0) { tv = t; t += ds * 0.6; continue; }   /* nur im Saum, den die Details wegfressen: weitergehen statt mit kleinen Schritten hinein */
          float lo = tv, hi = t; for (int b = 0; b < 5; b++) { float mi = 0.5 * (lo + hi); vec3 q = uCam + v * mi; if (dichte(q, wetter(q.xz), lod, fein) > 0.0) hi = mi; else lo = mi; }
          st = max(uMa.y * 0.3, px * 1.4); t = min(hi, a1) + st * jit * 0.6; in_ = true; leer = 0;
        } else { tv = t; t += ds * 2.6; }
        continue;
      }
      float d = dichte(p, w, lod, fein);
      if (d > 0.002) {
        leer = 0; vec3 L = beleuchten(p, w, d, ph, ph2, lod); float ab = 1.0 - exp(-t / uMb.x); L = mix(L, uHor, ab * ab);
        float T = exp(-d * uExt * st), g = Tr * (1.0 - T); col += g * L; tS += g * t; tW += g; Tr *= T; t += st; st = min(st * 1.4, ds * 1.5);
      } else { leer++; tv = t; t += max(st, ds * 0.35 * float(leer)); if (leer > 2) in_ = false; }
    }
  }
  float vor = tW > 0.0 ? tS / tW : 1e6, vW = vor, TW = Tr; vec3 cW = col;   /* v0.73.1: Abstand, Durchlässigkeit und Farbe der Wolken allein, für den Regen dahinter */
  /* hinter der Sichtweite: eine gedachte Wolkendecke, damit am Horizont kein heller Streifen bleibt */
  if (dS > 5e5 && Tr > 0.02) { float te = v.y * (yB + 0.3 * uFo.y - uCam.y) > 0.0 ? (yB + 0.3 * uFo.y - uCam.y) / v.y : 1e7, a = smoothstep(uMa.w * 0.55, uMa.w * 1.2, te) * uFern * (uCam.y < yT ? 1.0 : 0.0); col += Tr * a * mix(uHor, uAo * 0.9 + uSo * 0.3, 0.55); Tr *= 1.0 - a; }
  /* Schleierwolken: eine dünne, hohe Schicht */
  if (uSl.x > 0.001 && abs(v.y) > 0.004) {
    float t = (uSl.y - uCam.y) / v.y; if (t > 0.0 && t < dS && t < 160000.0) {
      vec2 p = uCam.xz + v.xz * t, q = vec2(p.x * uSm.y + p.y * uSm.z, (-p.x * uSm.z + p.y * uSm.y)); q.y *= mix(1.0, 5.0, uSm.x); q = q * uSl.w + vec2(uSm.w, 0.0); float lo = max(log2(t * uPix / max(abs(v.y), 0.05) * uSl.w * 128.0 * mix(1.0, 4.0, uSm.x)), 0.0); vec4 k = textureLod(tForm, vec3(q, 0.31), lo); q += (k.ag - 0.5) * 0.22; vec4 k2 = textureLod(tForm, vec3(q * 2.7, 0.73), lo + 1.0), k3 = textureLod(tForm, vec3(q.x * 1.3 + k.g * 0.12, q.y * 6.0, 0.17), lo + 2.0);
      float c = smoothstep(1.0 - uSl.x * 0.85, 1.45 - uSl.x * 0.7, k.a * 0.65 + k2.a * 0.35 + (k3.a - 0.5) * 0.5), od = c * uSl.z / max(abs(v.y), 0.06), al = (1.0 - exp(-od)) * exp(-t / (uMb.x * 1.6));
      vec3 L = uSo * mix(0.62, 1.25, pow(max(mu, 0.0), 6.0)) + uAo * 0.55;
      if (uCam.y < uSl.y) { col += Tr * al * L; } else { col = col * (1.0 - al) + al * L; } if (tW <= 0.0 && al > 0.01) vor = t; Tr *= 1.0 - al;
    }
  }
  /* Unter den Wolken: Regenschleier und Lichtstrahlen (nutzt die Schattenkarte) */
  if (uMb.y + uMb.z > 0.001 && uRs > 0.5) {
    float yo = uFo.x + uFo.y * 0.12, r0 = 0.0, r1 = min(ce, 45000.0); if (uCam.y > yo) { if (v.y >= -0.0001) r1 = -1.0; else r0 = (yo - uCam.y) / v.y; } else if (v.y > 0.0001) r1 = min(r1, (yo - uCam.y) / v.y);
    if (r1 > r0) {
      vec3 cR = vec3(0.0); float TR = 1.0, TV = 1.0, seg = r1 - r0, vph = mix(0.25, hg(mu, 0.72), 0.75), add = 0.0;
      for (int i = 0; i < 24; i++) {
        if (float(i) >= uRs) break; float u = (float(i) + jit) / uRs, tt = r0 + seg * u * u, st = seg * 2.0 * u / uRs; vec3 p = uCam + v * tt; vec4 w = wetter(p.xz); vec2 sp = p.xz - uLs.xz / uLs.y * p.y; float vis = textureLod(tSch, (sp - uSM.xy) / uSM.z + 0.5, 0.0).r, hin = uCam.y <= yo ? smoothstep(vW * 0.85, vW * 1.1, tt) : 0.0, sb = mix(1.0, TW, hin);   /* v0.73.1: Was hinter der Wolke liegt, verdeckt sie auch. Vorher lag der Regen bis 45 km immer davor, und am Horizont schien ein heller Streifen durch */
        if (w.b > 0.004 && uMb.y > 0.001) { vec4 s = textureLod(tForm, vec3(p.x * 0.00021, p.y * 0.000028, p.z * 0.00021) + vec3(0.0, uDr.w, 0.0), 0.0); float dn = w.b * uMb.y * (1.0 - smoothstep(16000.0, 40000.0, tt)) * smoothstep(0.25, 0.75, s.a + s.r * 0.25) * smoothstep(yo, yo - 500.0, p.y) * 0.00055, T = exp(-dn * st); vec3 L = mix(uRf * (uAo + uAu) * 0.62 + uSo * vis * 0.12 * (0.6 + hg(mu, 0.6) * 0.4), uHor, 1.0 - exp(-tt / uMb.x)); cR += TR * (1.0 - T) * L * sb; TR *= T; TV *= mix(T, 1.0, hin); }
        add += sb * TR * vis * st * exp(-p.y / 1400.0) * exp(-tt / 26000.0);
      }
      cR += uSo * add * vph * uMb.z * 0.0000085;
      if (uCam.y <= yo) { col = cR + cW * TV + (col - cW) * TR; } else { col += Tr * cR; } if (tW <= 0.0 && TR < 0.98) vor = min(vor, r0 + seg * 0.3); Tr *= TR;
    }
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0 - Tr); aus2 = vec4(min(vor, 90000.0) * 0.01, 0.0, 0.0, 1.0);
}`;
const SAMMELN = `varying vec2 vUv; uniform sampler2D tCur, tCur2, tAlt; uniform mat4 uPM; uniform vec2 uR; uniform float uA; uniform vec3 uRayX, uRayY, uRayZ;
vec4 weich(vec2 uv) {   /* Catmull-Rom mit 5 Proben: hält die Ränder scharf, wenn das alte Bild verschoben wird */
  vec2 p = uv * uR, c = floor(p - 0.5) + 0.5, f = p - c, f2 = f * f, f3 = f2 * f, w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1.0, w2 = -1.5 * f3 + 2.0 * f2 + 0.5 * f, w3 = 0.5 * f3 - 0.5 * f2, w12 = w1 + w2, t0 = (c - 1.0) / uR, t3 = (c + 2.0) / uR, t12 = (c + w2 / w12) / uR;
  vec4 s = texture2D(tAlt, vec2(t12.x, t0.y)) * (w12.x * w0.y) + texture2D(tAlt, vec2(t0.x, t12.y)) * (w0.x * w12.y) + texture2D(tAlt, t12) * (w12.x * w12.y) + texture2D(tAlt, vec2(t3.x, t12.y)) * (w3.x * w12.y) + texture2D(tAlt, vec2(t12.x, t3.y)) * (w12.x * w3.y);
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
}
void main() {
  vec4 c = texture2D(tCur, vUv), m = vec4(0.0), q = vec4(0.0); float d = 1e6; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vUv + vec2(float(x), float(y)) / uR; vec4 s = texture2D(tCur, o); m += s; q += s * s; d = min(d, texture2D(tCur2, o).x); }
  m /= 9.0; q = sqrt(max(q / 9.0 - m * m, 0.0)); d *= 100.0; vec2 n = vUv * 2.0 - 1.0; vec4 a = uPM * vec4(normalize(uRayX * n.x + uRayY * n.y + uRayZ) * d, 1.0); vec2 u = a.xy / a.w * 0.5 + 0.5;
  if (uA >= 1.0 || a.w <= 0.0 || u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) { gl_FragColor = mix(c, m, 0.8); return; }
  c = mix(c, m, 0.3); vec4 h = weich(u), g = q * 1.35 + 0.012; h = clamp(h, m - g, m + g); gl_FragColor = mix(h, c, uA);
}`;

const lin = new THREE.Color(), hex = (h, v) => { lin.set(h); return v.set(lin.r, lin.g, lin.b); };
/* Qualität: seit v0.71 aus der Grafik-Tabelle (grafikwerte.js, WKQ). Diese zwei bleiben für die Testseite */
export const STUFEN = { mid: { hoehe: 540, schritte: 72, klein: 60, wachs: 0.021, licht: 4, schatten: 512 }, high: { hoehe: 760, schritte: 120, klein: 38, wachs: 0.0135, licht: 6, schatten: 768 } };
const EPOCHE = 1767222000;   /* 1.1.2026: gemeinsame Uhr, damit im Multiplayer alle dieselben Wolken sehen */
const WK = 164000, SK = 84000;

export class Wolken3D {
  constructor() {
    const v4 = () => ({ value: new THREE.Vector4() }), v3 = () => ({ value: new THREE.Vector3() }), f = (x) => ({ value: x || 0 });
    this.U = { tForm: f(null), tFein: f(null), tWet: f(null), tSch: f(null), tDep: f(null), uWM: v4(), uFo: v4(), uFp: v4(), uFq: v4(), uDr: v4(), uDd: v4(), uLs: v3(), uExt: f(), uDg: f(), uPix: f(), uFern: f(), uWa: v4(), uWb: v4(), uWc: v4(), uReg: GB_U, uSM: v4(), uSo: v3(), uAo: v3(), uAu: v3(), uLi: v4(), uLj: v4(), uLn: f(4), uCam: v3(), uHor: v3(), uRf: v3(), uMa: v4(), uMb: v4(), uSl: v4(), uSm: v4(), uBild: f(), uRs: f(14), uNah: f(400), uRayX: v3(), uRayY: v3(), uRayZ: v3(), uNF: v3(), tCur: f(null), tCur2: f(null), tAlt: f(null), uPM: { value: new THREE.Matrix4() }, uR: { value: new THREE.Vector2() }, uA: f(1) };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sz = new THREE.Scene(); this.sz.add(this.quad); this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.M = {}; this.T = {}; this.n = 0; this.bild = 0;
    this.info = { nebel: 0, sonne: 1, regen: 0, menge: 0, stark: 0 }; this.buf = new Float32Array(8);
  }
  mat(k, fs) { return this.M[k] || (this.M[k] = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: this.U, depthTest: false, depthWrite: false })); }
  rt(k, w, h, o) { let T = this.T[k]; if (T && T.width === w && T.height === h) return T; if (T) T.dispose(); T = this.T[k] = new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o || {})); T.neu = true; return T; }
  pass(r, m, T) { this.quad.material = m; r.setRenderTarget(T); r.render(this.sz, this.oc); }
  /* W = Wetter { menge, dichte, dicke, struktur, samen } (0…100), P = Regler, L = { sonne: Color, sunDir, tagK, hor, zen }, cam = Kamera, CU = gemeinsame Werte aus stylepost.js */
  zeichne(r, CU, cam, size, W, P, L, stufe) {
    this.uhr(r, true); const U = this.U, Q = typeof stufe === "object" && stufe ? stufe : STUFEN[stufe] || STUFEN.mid, jetzt = performance.now(), dt = this.tL == null ? 0 : clamp((jetzt - this.tL) / 1000, 0, 0.5), uhr = L.uhr ? L.uhr[1] + Date.now() / 1000 - L.uhr[0] : Date.now() / 1000 - EPOCHE; this.tL = jetzt;
    if (!U.tForm.value) { this.F1 = rausch3D(r, 128, 0); this.F2 = rausch3D(r, 64, 1); U.tForm.value = this.F1.texture; U.tFein.value = this.F2.texture; this.halb = !!r._trocken; }
    const m = clamp(W.menge / 100, 0, 1), k = clamp(W.dicke / 100, 0, 1), di = clamp(W.dichte / 100, 0, 1), u = clamp((W.struktur == null ? 45 : W.struktur) / 100, 0, 1), dg = sst(0.6, 1, u), voll = sst(0.55, 1, m), sd = P.samen * 13 + (W.samen || 0) * 7;
    // Form
    const basis = P.basis * (1.12 - 0.34 * k - 0.16 * voll), dicke = P.dicke * (0.42 + 1.2 * k), ri = P.richtung * Math.PI / 180, wx = Math.sin(ri) * P.tempo, wz = -Math.cos(ri) * P.tempo, mod = (a, b) => ((a % b) + b) % b;
    U.uFo.value.set(basis, dicke, 1 / P.groesse, 1 / P.detailG); U.uFp.value.set(P.quell / 100, P.rund / 100, P.flach / 100, mix(2, 45, Math.pow(P.schaerfe / 100, 2)));
    U.uFq.value.set(P.detail / 100 * (0.6 + 0.8 * u), clamp(P.fetzen / 100 * (0.5 + u), 0, 1), Math.sin(ri) * P.neigung, -Math.cos(ri) * P.neigung);
    U.uDr.value.set(mod(-wx * uhr / P.groesse + sd * 0.137, 1), mod(uhr * P.wandel / 100 * 1.6 / P.groesse + sd * 0.071, 1), mod(-wz * uhr / P.groesse + sd * 0.219, 1), mod(uhr * 0.0009, 1));
    U.uDd.value.set(mod(-wx * uhr / P.detailG, 1), mod(-uhr * P.wirbel / 100 * 5 / P.detailG, 1), mod(-wz * uhr / P.detailG, 1), mix(0.22, 0.95, sst(0.05, 0.8, k))); U.uDg.value = Math.log2(P.groesse / 128 / (P.detailG / 64));
    U.uExt.value = 0.0035 + 0.085 * Math.pow(P.dichte / 100, 1.7) * (0.45 + 1.1 * di);
    // Wetterkarte
    const c = cam.position, tx = WK / 512, HG = P.haufenG; U.uWM.value.set(Math.round(c.x / tx) * tx, Math.round(c.z / tx) * tx, WK, 512);
    U.uWa.value.set(m, P.haufen / 100, 1 / HG, P.turm / 100); U.uWb.value.set(mod(-wx * uhr / HG + sd * 1.7, 64), mod(-wz * uhr / HG + sd * 3.1, 64), mod(uhr * P.wandel / 100 / 1500 + sd * 0.4, 64), sd); U.uWc.value.set(P.rAb / 100, P.rStark / 100 * 1.4, k, 0);
    U.tWet.value = this.rt("wet", 512, 512).texture; this.pass(r, this.mat("wetter", WETTER), this.T.wet);
    // Licht
    const s = L.sunDir, tg = L.tagK, tief = 1 - sst(0.05, 0.55, s.y), so = U.uSo.value, ab = P.abend / 100; U.uLs.value.set(s.x, Math.max(s.y, 0.12), s.z).normalize();
    const fa = [1, mix(1, mix(0.98, 0.75, tief), ab), mix(1, mix(0.95, 0.42, tief), ab)], sk = P.sonne / 100 * (0.17 + 0.83 * tg) * mix(0.92, 1.35, tief), lm = Math.max(L.sonne.r, L.sonne.g, L.sonne.b, 0.01), sf = P.sonneF / 100 * mix(0.4, 1, tief);
    so.set(mix(1, L.sonne.r / lm * fa[0], sf), mix(1, L.sonne.g / lm * fa[1], sf), mix(1, L.sonne.b / lm * fa[2], sf)).multiplyScalar(sk); if (tg < 1) { so.x = mix(0.62 * sk, so.x, tg); so.y = mix(0.76 * sk, so.y, tg); so.z = mix(sk, so.z, tg); }
    const hi = P.himmel / 100 * (0.2 + 0.8 * tg) * (1 - 0.3 * dg) * mix(0.34, 0.17, tief); hex(P.farbeO, U.uAo.value); hex(P.farbeU, U.uAu.value); { const A = U.uAo.value, B = U.uAu.value, q = 0.45 * tief * ab; A.set(A.x * (1 + 0.25 * q), A.y * (1 - 0.18 * q), A.z * (1 - 0.1 * q)); A.lerp(new THREE.Vector3(L.zen.r, L.zen.g, L.zen.b), 0.25); A.multiplyScalar(hi); B.multiplyScalar(hi * 0.9); }
    U.uLi.value.set(P.schatten / 100, P.streu / 100, P.rand / 100, P.randB / 100); U.uLj.value.set(P.puder / 100, clamp(P.bauch / 100 * (0.7 + 0.6 * dg), 0, 1), P.falten / 100, P.durch / 100); U.uLn.value = Q.licht; U.uRs.value = Q.regen == null ? 14 : Q.regen; U.uFern.value = sst(0.2, 0.95, m) * 0.85;
    U.uHor.value.set(L.hor.r, L.hor.g, L.hor.b); hex(P.rFarbe, U.uRf.value).multiplyScalar(2);
    // Blick
    U.uCam.value.copy(c); U.uRayX.value.copy(CU.uRayX.value); U.uRayY.value.copy(CU.uRayY.value); U.uRayZ.value.copy(CU.uRayZ.value); U.uNF.value.copy(CU.uNF.value); U.tDep.value = CU.tDep.value;
    const ge = P.schritte / 100; U.uMa.value.set(Math.min(220, Q.schritte * Math.sqrt(ge) * (ge > 1 ? ge : 1)), Q.klein / ge, Q.wachs / ge, P.weit); U.uMb.value.set(P.dunst, P.rSicht / 100 * 1.4, P.strahlen / 100, L.wasser || 0);
    const cir = clamp(P.sMenge / 100 * (0.55 + 0.9 * m), 0, 1); U.uSl.value.set(cir, P.sHoehe, P.sDichte / 100 * 0.55, 1 / P.sGroesse); U.uSm.value.set(P.sStreck / 100, Math.sin(ri), Math.cos(ri), mod(uhr * P.tempo * 1.6 / P.sGroesse + sd * 0.31, 1));
    // Schattenkarte
    const sn = Q.schatten, st = SK / sn; if (this.bild % (Q.takt || 3) === 0 || !this.T.sch || this.T.sch.width !== sn || this.neuS) { const T = this.rt("sch", sn, sn); U.tSch.value = null; U.uSM.value.set(Math.round(c.x / st) * st, Math.round(c.z / st) * st, SK, 0); this.pass(r, this.mat("sch", SCHATTEN), T); this.neuS = false; } U.tSch.value = this.T.sch.texture;
    // Info
    this.rt("info", 2, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.pass(r, this.mat("info", INFO), this.T.info); this.lies(r);
    // Marsch und Sammeln
    const q = Math.min(1, Q.hoehe / size[1]), w = Math.max(8, Math.round(size[0] * q)), h = Math.max(8, Math.round(size[1] * q)), O = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    if (!this.T.cur || this.T.cur.width !== w || this.T.cur.height !== h) { this.n = 0; } this.rt("cur", w, h, { count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.rt("a", w, h, O); this.rt("b", w, h, O);
    const sprung = !this.cA || c.distanceTo(this.cA) > 60 + 900 * dt || dt >= 0.5; if (sprung) this.n = 0;
    U.uBild.value = this.bild % 1024; U.uPix.value = 2 * CU.uRayY.value.length() / h; this.pass(r, this.mat("marsch", MARSCH), this.T.cur);
    const V = new THREE.Matrix4().makeRotationFromQuaternion(cam.quaternion).invert(); if (this.cA) U.uPM.value.copy(this.pA).multiply(this.vA).multiply(new THREE.Matrix4().makeTranslation(c.x - this.cA.x - wx * dt, c.y - this.cA.y, c.z - this.cA.z - wz * dt));
    const ziel = mix(0.3, 0.045, P.ruhe / 100); this.n = Math.min(this.n + 1, 400); U.uA.value = Math.max(1 / this.n, ziel); U.uR.value.set(w, h); const alt = this.bild & 1 ? this.T.a : this.T.b, neu = this.bild & 1 ? this.T.b : this.T.a; U.tCur.value = this.T.cur.textures[0]; U.tCur2.value = this.T.cur.textures[1]; U.tAlt.value = alt.texture; this.pass(r, this.mat("sammeln", SAMMELN), neu); r.setRenderTarget(null);
    (this.cA || (this.cA = new THREE.Vector3())).copy(c); (this.pA || (this.pA = new THREE.Matrix4())).copy(cam.projectionMatrix); (this.vA || (this.vA = new THREE.Matrix4())).copy(V); this.bild++; this.zug = [wx, wz]; this.basis = basis; this.dicke = dicke; WK_U.uWkM.value.copy(U.uSM.value); WK_U.uWkL.value.copy(U.uLs.value); WK_U.tWk.value = this.T.sch.texture; this.sst = P.bschatten / 100 * (0.25 + 0.75 * tg);
    this.uhr(r, false); return { tex: neu.texture, w: w, h: h, sch: this.T.sch.texture, sm: U.uSM.value, info: this.T.info.texture };
  }
  /* v0.71: dieselben Wolken fürs Wasser. Nach zeichne() aufrufen (nutzt deren Wetter- und Schattenkarte). Rechnet für die Kamera unter dem Wasserspiegel in kleiner Auflösung, das Bild steht
     aufrecht wie das Hauptbild (Bildpunkt des Wassers → Wolke, die sich dort spiegelt). Q = { wolken: Zeilen, schritte }, VP bekommt die Matrix Richtung → Stelle im Bild */
  spiegel(r, cam, size, Q, wy, P, VP) {
    const U = this.U, c = cam.position, R = 1.12, X = U.uRayX.value, Y = U.uRayY.value, Z = U.uRayZ.value, alt = { c: U.uCam.value.clone(), x: X.clone(), y: Y.clone(), z: Z.clone(), a: U.uMa.value.clone(), b: U.uMb.value.clone(), l: U.uLn.value, p: U.uPix.value };
    const h = Math.max(16, Math.min(Math.round(Q.wolken), size[1])), w = Math.max(16, Math.round(h * size[0] / size[1])), O = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, jetzt = performance.now(), dt = this.tS == null ? 9 : (jetzt - this.tS) / 1000; this.tS = jetzt;
    U.uCam.value.y = 2 * wy - c.y; [X, Y, Z].forEach((v) => { v.y = -v.y; }); X.multiplyScalar(R); Y.multiplyScalar(R);
    const n = Math.max(16, Q.schritte); U.uMa.value.set(n, 4600 / n, 1.6 / n, P.weit); U.uMb.value.z = 0; U.uLn.value = 3; U.uPix.value = 2 * Y.length() / h;
    if (!this.T.scur || this.T.scur.width !== w || this.T.scur.height !== h) this.nS = 0; this.rt("scur", w, h, { count: 2, ...O }); this.rt("sa", w, h, O); this.rt("sb", w, h, O); if (!this.cS || c.distanceTo(this.cS) > 60 + 900 * dt || dt >= 0.5) this.nS = 0;
    this.pass(r, this.M.marschS || this.mat("marschS", "#define SPIEGEL\n" + MARSCH), this.T.scur);
    const V = new THREE.Matrix4().makeRotationFromQuaternion(cam.quaternion).invert(), M = new THREE.Matrix4().makeScale(1, -1, 1), S = new THREE.Matrix4().makeScale(1 / R, 1 / R, 1); VP.copy(S).multiply(cam.projectionMatrix).multiply(V).multiply(M);
    if (this.cS) U.uPM.value.copy(this.vpS).multiply(new THREE.Matrix4().makeTranslation(c.x - this.cS.x - this.zug[0] * dt, this.cS.y - c.y, c.z - this.cS.z - this.zug[1] * dt));
    this.nS = Math.min((this.nS || 0) + 1, 400); U.uA.value = Math.max(1 / this.nS, 0.12); U.uR.value.set(w, h); const a = this.nS & 1 ? this.T.sa : this.T.sb, b = this.nS & 1 ? this.T.sb : this.T.sa; U.tCur.value = this.T.scur.textures[0]; U.tCur2.value = this.T.scur.textures[1]; U.tAlt.value = a.texture; this.pass(r, this.mat("sammeln", SAMMELN), b); r.setRenderTarget(null);
    (this.cS || (this.cS = new THREE.Vector3())).copy(c); (this.vpS || (this.vpS = new THREE.Matrix4())).copy(VP);
    U.uCam.value.copy(alt.c); X.copy(alt.x); Y.copy(alt.y); Z.copy(alt.z); U.uMa.value.copy(alt.a); U.uMb.value.copy(alt.b); U.uLn.value = alt.l; U.uPix.value = alt.p; return b.texture;
  }
  /* Rechenzeit auf der Grafikkarte (nur solange der Wolken-Editor offen ist) */
  uhr(r, an) {
    const gl = r.getContext(); if (an && !this.messen) { this.ms = 0; this.qA = null; return; } if (!this.messen) return; const X = this.qX === undefined ? (this.qX = gl.getExtension("EXT_disjoint_timer_query_webgl2")) : this.qX; if (!X) return;
    if (an) { if (this.qW) { if (gl.getQueryParameter(this.qW, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(X.GPU_DISJOINT_EXT)) { const m = gl.getQueryParameter(this.qW, gl.QUERY_RESULT) / 1e6; this.ms = this.ms ? this.ms + (m - this.ms) * 0.15 : m; } gl.deleteQuery(this.qW); this.qW = null; } return; } this.qA = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, this.qA); }
    else if (this.qA) { gl.endQuery(X.TIME_ELAPSED_EXT); this.qW = this.qA; this.qA = null; }
  }
  /* Werte an der Kamera zurückholen, ohne auf die Grafikkarte zu warten */
  lies(r) {
    if (this.wart || this.bild % 6 || !r.readRenderTargetPixelsAsync) return; this.wart = true; const b = this.buf;
    const gl = r.getContext(), V = r.readRenderTargetPixelsAsync(this.T.info, 0, 0, 2, 1, b); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); V.then(() => { const I = this.info; I.nebel = b[0]; I.sonne = b[1]; I.regen = b[2]; I.menge = b[3]; I.stark = b[7]; this.wart = false; }, () => { this.wart = false; });
  }
  /* Shader schon beim Laden übersetzen lassen (ladebild.js wartet darauf) */
  vorab(r) {
    const alt = r.getRenderTarget(), L = [["wetter", WETTER], ["sch", SCHATTEN], ["info", INFO], ["marsch", MARSCH], ["marschS", "#define SPIEGEL\n" + MARSCH], ["sammeln", SAMMELN]].map((q) => this.mat(q[0], q[1])), T = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
    try { r.setRenderTarget(T); L.forEach((m) => { this.quad.material = m; r.compile(this.sz, this.oc); }); } finally { r.setRenderTarget(alt); T.dispose(); } return L;
  }
  /* nach den Probebildern im Ladebild (v0.72) */
  neu() { if (this.halb && this.F1) { this.F1.dispose(); this.F2.dispose(); this.F1 = this.F2 = null; this.U.tForm.value = null; this.halb = false; } this.vergessen(); this.nS = 0; }
  vergessen() { this.n = 0; this.neuS = true; }
  /* v0.75: alle Bilder neu anlegen (stylepost.js: frisch). Die Schattenkarte bleibt, bis sie ersetzt ist, sonst wäre die Welt ein Bild lang ohne Sonne */
  frisch() { Object.keys(this.T).forEach((k) => { if (k !== "sch") { this.T[k].dispose(); delete this.T[k]; } }); this.cA = this.cS = null; this.nS = 0; this.vergessen(); }
  dispose() { Object.keys(this.T).forEach((k) => this.T[k].dispose()); Object.keys(this.M).forEach((k) => this.M[k].dispose()); if (this.F1) { this.F1.dispose(); this.F2.dispose(); } this.quad.geometry.dispose(); this.U.tForm.value = null; this.T = {}; this.M = {}; }
}
