// ===== stylepost.js · Style-Nachbearbeitung (seit v0.26) =====
// Ablauf je Bild (jeder Schritt nur, wenn er etwas tut):
//   Szene + Tiefe in eine Textur (linear, HDR)
//   → Bewegungsunschärfe → Schärfentiefe (Bokeh-Form)                                   [linear, früh]
//   → Atmosphäre + Farbe: Luftperspektive, Höhennebel, Layer-Dunst, Schärfe, Belichtung, Weißabgleich,
//     Tonemapping, dann im Bildraum Kontrast … Kurven, Farbräder, HSL, Split-Toning, S/W, Sepia, Duotone    [je Layer]
//   → Tilt-Shift → Art-Styles in der gewählten Reihenfolge (Stärke je Layer)               [Bildraum]
//   → Linse: Bloom, Halation, Streifen, Diffusion (aus verkleinerten Kopien)
//   → Abschluss: Bildwackeln, Verzerrung, Glitch, VHS, chromatische Aberration, Nachtsicht/Wärmebild/Infrarot,
//     Zeilensprung, CRT, Vignette, Flackern, Staub, Korn, Vorher/Nachher                     → Bildschirm
// Layer: jeder Bildpunkt kennt Abstand und Höhe (aus der Tiefe). Die Werte der Layer werden pro Bildpunkt gemischt.
import { GB_U, GB_GLSL } from "ef/gebiet.js";
import { Wolken3D, WK_STD } from "ef/wolken.js";   /* volumetrische Wolken (seit v0.70) */
import { Spiegel, SPIEGELN } from "ef/spiegel.js";   /* Spiegelung im Wasser (seit v0.71) */
import { GQ } from "ef/grafikwerte.js";
import * as THREE from "three";

const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const HEAD = `
varying vec2 vUv;
uniform sampler2D tIn; uniform sampler2D tDep; uniform vec2 uRes; uniform float uTime; uniform float uFar; uniform vec3 uRayX, uRayY, uRayZ, uNF; uniform vec3 uCam; uniform vec4 uLy[4];
float dRaw(vec2 uv) { return texture2D(tDep, uv).x; }
/* v0.39.1: Lage eines Bildpunkts = Kamera + Blickstrahl × Tiefe. Vorher lief das über die umgekehrte Gesamt-Matrix; weit weg vom Kartenmittelpunkt (30–80 km) verlor die
   Grafikkarte dabei so viele Nachkommastellen, dass Richtung und Abstand von Bild zu Bild zitterten. uNF = (nah · fern, fern, fern − nah) */
vec3 vRay(vec2 uv) { vec2 n = uv * 2.0 - 1.0; return uRayX * n.x + uRayY * n.y + uRayZ; }
vec3 wPos(vec2 uv) { return uCam + vRay(uv) * (uNF.x / max(uNF.y - dRaw(uv) * uNF.z, 1e-6)); }
bool isSky(vec2 uv) { return dRaw(uv) >= 0.9999999; }   /* nur wirklich leerer Himmel; bis v0.39 zählte alles ab etwa 28 km dazu, Berge kippten dort hin und her */
float dist(vec2 uv) { return isSky(uv) ? uFar : distance(wPos(uv), uCam); }
float lw1(vec4 L, float d, float h) { if (L.w < 0.5) return 0.0; float v = L.w < 1.5 ? d : h; float s = max(L.z, 0.01); return smoothstep(L.x - s, L.x + s, v) * (1.0 - smoothstep(L.y - s, L.y + s, v)); }
/* v0.27.1: Layer-Gewichte aus dem NÄCHSTEN Pixel der Umgebung (Radius ~4 px) statt aus dem eigenen. An Rändern von Vordergrund-Objekten (Flugzeug) liefert der Tiefenpuffer
   sonst Zwischenwerte aus Flugzeug und Hintergrund; dort griffen die hinteren Layer (Öl, Aquarell …) ins Flugzeug und gaben fransige Pixel. So bleibt der Rand sauber. */
vec2 nearUv(vec2 uv) {
  /* v0.27.2: nur noch ~1,2 Pixel (vorher 4): so bleibt der Saum ohne Fern-Effekt kaum sichtbar, die Fransen-Pixel (Mischwerte am Rand) sind trotzdem abgedeckt */
  vec2 tx = 1.2 / uRes, best = uv; float bd = dRaw(uv);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982; vec2 q = uv + vec2(cos(a), sin(a)) * tx; float d = dRaw(q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}
vec4 lwAt(vec2 uv0) {
  vec2 uv = nearUv(uv0);
  bool sk = isSky(uv); vec3 p = wPos(uv); float d = sk ? uFar : distance(p, uCam), h = sk ? 1e5 : p.y;
  float a = lw1(uLy[1], d, h), b = lw1(uLy[2], d, h), c = lw1(uLy[3], d, h);
  float w3 = c, w2 = b * (1.0 - c), w1 = a * (1.0 - b) * (1.0 - c); return vec4(1.0 - w1 - w2 - w3, w1, w2, w3);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return vnoise(p) * 0.5 + vnoise(p * 2.03 + 5.1) * 0.3 + vnoise(p * 4.07 + 9.7) * 0.2; }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 tex(vec2 uv) { return texture2D(tIn, uv).rgb; }
vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
/* v0.73: nur für die Kanten: Abstand über 1 − Tiefe (genauer) und Lage relativ zur Kamera. Mit der Kartenposition dazu (bis 100.000 m) gehen die Zentimeter verloren. v0.73.2: wPos und dist sind wieder genau wie in v0.72, damit alle anderen Shader unverändert bleiben */
vec3 vPos(vec2 uv) { return vRay(uv) * (uNF.x / max(uNF.x / uNF.y + (1.0 - dRaw(uv)) * uNF.z, 1e-6)); }
/* v0.73: Wie grob die Tiefe an dieser Stelle ist, als Neigungsfehler der Fläche bei 1 Pixel Abstand. Weit weg und bei naher vorderer Bildgrenze rauscht die Tiefe; auf dem Wasser wurden daraus dunkle Körnchen */
float dRau(vec2 uv) { return length(vPos(uv)) / (uNF.x / uNF.y) * 2.4e-7 * uRes.x / (2.0 * length(uRayX)); }
float nSt(float k) { return clamp(k / 0.09, 2.0, 7.0); }   /* Abstand der Proben: mindestens 2 Pixel, bei grober Tiefe mehr */
float nOk(float k) { return 1.0 - smoothstep(0.09, 0.16, k / nSt(k)); }   /* ab hier taugen die Normalen nicht mehr */
/* gSt wird in edgeDN einmal je Bildpunkt gesetzt. v0.73.2: keine Verzweigung, die von Bildpunkt zu Bildpunkt wechselt, um die Texturzugriffe herum. In v0.73 war das so, auf manchen Grafikkarten ließ sich der Shader dann nicht übersetzen und alles außer den Wolken wurde schwarz */
float gSt = 2.0;
vec3 nrmAt(vec2 uv) {
  vec2 tx = gSt / uRes; vec3 p = vPos(uv), r = vPos(uv + vec2(tx.x, 0.0)), l = vPos(uv - vec2(tx.x, 0.0)), u = vPos(uv + vec2(0.0, tx.y)), d = vPos(uv - vec2(0.0, tx.y));
  vec3 dx = length(r - p) < length(p - l) ? r - p : p - l, dy = length(u - p) < length(p - d) ? u - p : p - d;
  vec3 n = cross(dx, dy); float k = length(n); return k > 1e-12 ? n / k : vec3(0.0, 1.0, 0.0);
}
/* Kanten aus Tiefe (Knick im Abstand, ebene Flächen fallen heraus) und Normalen (Knick der Fläche) */
float dFein(vec2 uv) { return isSky(uv) ? uFar : length(vPos(uv)); }
float edgeDN(vec2 uv, float th, float ds, float ns) {
  vec2 tx = th / uRes; float d0 = dFein(uv); bool s0 = isSky(uv);
  float xr = dFein(uv + vec2(tx.x, 0.0)), xl = dFein(uv - vec2(tx.x, 0.0)), yu = dFein(uv + vec2(0.0, tx.y)), yd = dFein(uv - vec2(0.0, tx.y));
  float dm = max(abs(xr + xl - 2.0 * d0), abs(yu + yd - 2.0 * d0)) / max(d0, 0.5);
  float a = 0.06 * (1.0 - ds) + 0.006, b = 0.3 * (1.0 - ns) + 0.06;
  float e = ds > 0.0 ? smoothstep(a, a * 2.5, dm) : 0.0;
  float ra = dRau(uv), ok = nOk(ra); gSt = nSt(ra);
  if (ns > 0.0 && !s0) {
    vec3 n0 = nrmAt(uv); float nm = 0.0;
    for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0); vec2 q = uv + o * tx; if (!isSky(q)) nm = max(nm, 1.0 - dot(n0, nrmAt(q))); }
    e = max(e, smoothstep(b, b + 0.12, nm) * ok);
  }
  return e;
}
float edgeL(vec2 uv, float th) { vec2 tx = th / uRes; float l = lum(tex(uv)); return abs(lum(tex(uv + vec2(tx.x, 0.0))) - l) + abs(lum(tex(uv - vec2(tx.x, 0.0))) - l) + abs(lum(tex(uv + vec2(0.0, tx.y))) - l) + abs(lum(tex(uv - vec2(0.0, tx.y))) - l); }
float edgeD(vec2 uv, float th) { vec2 tx = th / uRes; float d0 = dist(uv); float m = max(abs(dist(uv + vec2(tx.x, 0.0)) + dist(uv - vec2(tx.x, 0.0)) - 2.0 * d0), abs(dist(uv + vec2(0.0, tx.y)) + dist(uv - vec2(0.0, tx.y)) - 2.0 * d0)); return smoothstep(0.02, 0.06, m / max(d0, 0.5)); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
`;
/* Art-Style: styl() liefert den Stil-Look, gemischt nach Layer-Stärke */
const ARTMAIN = `
uniform vec4 uAmt;
void main() { vec3 o = tex(vUv); float a = clamp(dot(lwAt(vUv), uAmt), 0.0, 1.0); if (a < 0.002) { gl_FragColor = vec4(o, 1.0); return; } gl_FragColor = vec4(mix(o, clamp(styl(vUv, o), 0.0, 1.0), a), 1.0); }`;

const ART = {
  pixel: [`uniform float uSize;
vec3 styl(vec2 uv, vec3 o) { vec2 px = uSize / uRes; return tex((floor(uv / px) + 0.5) * px); }`, { uSize: 6 }],
  poster: [`uniform float uLevels, uGamma;
vec3 styl(vec2 uv, vec3 o) { vec3 c = pow(o, vec3(uGamma)); c = floor(c * uLevels + 0.5) / uLevels; return pow(c, vec3(1.0 / uGamma)); }`, { uLevels: 6, uGamma: 1 }],
  dither: [`uniform float uMode, uScale, uLevels, uMono; uniform vec3 uInk, uPaper;
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy / max(uScale, 1.0); float t = (uMode > 0.5 ? bayer8(p) : bayer4(p)) - 0.5;
  if (uMono > 0.5 || uMode > 1.5) { float b = step(0.5, lum(o) + t * 0.9); return mix(uInk, uPaper, b); }
  float L = max(uLevels - 1.0, 1.0); return floor(o * L + 0.5 + t) / L;
}`, { uMode: 0, uScale: 2, uLevels: 4, uMono: 0, uInk: "v3", uPaper: "v3" }],
  palette: [`uniform vec3 uPal[16]; uniform float uN, uDith;
vec3 styl(vec2 uv, vec3 o) {
  vec3 c = o + (bayer4(gl_FragCoord.xy) - 0.5) * uDith * 0.3; float best = 1e9; vec3 r = o;
  for (int i = 0; i < 16; i++) { if (float(i) >= uN) break; vec3 d = c - uPal[i]; float e = dot(d * d, vec3(0.3, 0.59, 0.11)); if (e < best) { best = e; r = uPal[i]; } }
  return r;
}`, { uPal: "pal", uN: 4, uDith: 0.3 }],
  oil: [`uniform float uR, uSharp;
vec3 styl(vec2 uv, vec3 o) {
  vec2 tx = uR / 6.0 / uRes; vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0), s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  for (int j = 0; j <= 6; j++) for (int i = 0; i <= 6; i++) {
    vec2 f = vec2(float(i), float(j)) * tx; vec3 a;
    a = tex(uv + vec2(-f.x, -f.y)); m0 += a; s0 += a * a; a = tex(uv + vec2(f.x, -f.y)); m1 += a; s1 += a * a;
    a = tex(uv + vec2(-f.x, f.y)); m2 += a; s2 += a * a; a = tex(uv + vec2(f.x, f.y)); m3 += a; s3 += a * a;
  }
  float n = 49.0; m0 /= n; m1 /= n; m2 /= n; m3 /= n;
  float v0 = dot(abs(s0 / n - m0 * m0), vec3(1.0)), v1 = dot(abs(s1 / n - m1 * m1), vec3(1.0)), v2 = dot(abs(s2 / n - m2 * m2), vec3(1.0)), v3 = dot(abs(s3 / n - m3 * m3), vec3(1.0));
  float q = 1.0 + uSharp * 7.0; float w0 = 1.0 / (1.0 + pow(v0 * 255.0, q)), w1 = 1.0 / (1.0 + pow(v1 * 255.0, q)), w2 = 1.0 / (1.0 + pow(v2 * 255.0, q)), w3 = 1.0 / (1.0 + pow(v3 * 255.0, q));
  return (m0 * w0 + m1 * w1 + m2 * w2 + m3 * w3) / max(w0 + w1 + w2 + w3, 1e-6);
}`, { uR: 4, uSharp: 0.5 }],
  paint: [`uniform float uSize, uLen, uFlow, uAng, uTexS;
vec3 styl(vec2 uv, vec3 o) {
  vec2 tx = 1.0 / uRes, p = gl_FragCoord.xy; float e = max(uSize * 0.5, 1.0);
  vec2 g = vec2(lum(tex(uv + vec2(e, 0.0) * tx)) - lum(tex(uv - vec2(e, 0.0) * tx)), lum(tex(uv + vec2(0.0, e) * tx)) - lum(tex(uv - vec2(0.0, e) * tx)));
  float a = uAng + (vnoise(p / (uSize * 6.0)) - 0.5) * 1.4; vec2 d0 = vec2(cos(a), sin(a));
  vec2 dir = length(g) > 0.004 ? normalize(mix(d0, normalize(vec2(-g.y, g.x)), uFlow)) : d0;
  float L = uSize * (0.6 + uLen * 3.0), j = hash(floor(p / uSize)) - 0.5; vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) { float t = (float(i) / 11.0 - 0.5 + j * 0.35) * L; acc += tex(uv + dir * t * tx); }
  vec3 c = acc / 12.0; vec2 pr = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x)));
  c *= 1.0 + (vnoise(vec2(pr.x / (L * 0.8), pr.y / 1.6)) - 0.5) * uTexS * 0.4;
  return c;
}`, { uSize: 8, uLen: 0.6, uFlow: 0.6, uAng: 0.5, uTexS: 0.4 }],
  water: [`uniform float uBleed, uEdge, uPig, uPap, uWash;
vec3 styl(vec2 uv, vec3 o) {
  vec2 tx = 1.0 / uRes, p = gl_FragCoord.xy; vec2 u2 = uv + (vec2(vnoise(p / 40.0), vnoise(p / 40.0 + 17.0)) - 0.5) * uBleed * 14.0 * tx;
  float r = 2.0 + uBleed * 4.0; vec3 b = vec3(0.0), b2 = vec3(0.0);
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; vec2 d = vec2(cos(a), sin(a)); b += tex(u2 + d * r * tx); b2 += tex(u2 + d * r * 3.0 * tx); }
  b /= 8.0; b2 /= 8.0; vec3 c = mix(tex(u2), b, 0.6);
  c *= 1.0 - uEdge * clamp(abs(lum(c) - lum(b2)) * 3.5, 0.0, 0.6);
  c *= 1.0 - uPig * (fbm(p / 3.0) - 0.5) * 0.5 * (1.0 - lum(c));
  c = mix(c, vec3(1.0), uWash * 0.35);
  float pp = fbm(p / 2.0) * 0.6 + fbm(p / 18.0) * 0.4; c *= 1.0 - uPap * (pp - 0.5) * 0.28;
  return c;
}`, { uBleed: 0.4, uEdge: 0.5, uPig: 0.4, uPap: 0.5, uWash: 0.3 }],
  comic: [`uniform float uLevels, uDots, uDotSize, uLine, uThick; uniform vec3 uInk;
vec3 styl(vec2 uv, vec3 o) {
  float l = lum(o), lq = floor(l * uLevels + 0.5) / uLevels; vec3 c = clamp(o * (lq / max(l, 0.02)) * 1.08, 0.0, 1.0);
  vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / uDotSize; vec2 f = fract(q) - 0.5;
  float dr = sqrt(clamp(1.0 - l * 1.7, 0.0, 1.0)) * 0.55; c = mix(c, c * 0.3, (1.0 - smoothstep(dr - 0.06, dr + 0.06, length(f))) * uDots);
  float e = max(edgeDN(uv, uThick, 0.6, 0.45), smoothstep(0.25, 0.5, edgeL(uv, uThick)));
  return mix(c, uInk, clamp(e * uLine * 1.4, 0.0, 1.0));
}`, { uLevels: 4, uDots: 0.4, uDotSize: 6, uLine: 0.6, uThick: 1.5, uInk: "v3" }],
  outline: [`uniform float uThick, uDepth, uNorm, uLumE, uFadeA, uFadeB; uniform vec3 uCol;
vec3 styl(vec2 uv, vec3 o) {
  float e = edgeDN(uv, uThick, uDepth, uNorm); if (uLumE > 0.0) e = max(e, smoothstep(0.15, 0.4, edgeL(uv, uThick)) * uLumE);
  float fd = 1.0 - smoothstep(uFadeA, max(uFadeB, uFadeA + 1.0), dist(uv));
  return mix(o, uCol, clamp(e * fd, 0.0, 1.0));
}`, { uThick: 1.5, uDepth: 0.5, uNorm: 0.5, uLumE: 0, uFadeA: 2000, uFadeB: 8000, uCol: "v3" }],
  hatch: [`uniform float uSp, uAng, uColor; uniform vec3 uInk, uPaper;
vec3 styl(vec2 uv, vec3 o) {
  float l = lum(o); vec2 p = gl_FragCoord.xy; float ink = 0.0;
  for (int i = 0; i < 4; i++) {
    float a = uAng + float(i) * 0.785398; vec2 d = vec2(cos(a), sin(a));
    float s = dot(p, d) / uSp + vnoise(p * 0.04 + float(i) * 3.0) * 0.35;
    float line = 1.0 - smoothstep(0.08, 0.2, abs(fract(s) - 0.5));
    ink = max(ink, line * (1.0 - smoothstep(0.72 - float(i) * 0.18 - 0.04, 0.72 - float(i) * 0.18 + 0.04, l)));
  }
  ink = max(ink, smoothstep(0.3, 0.6, edgeL(uv, 1.0)));
  vec3 paper = mix(uPaper, clamp(o * 1.1 + 0.08, 0.0, 1.0), uColor);
  return mix(paper, uInk, ink);
}`, { uSp: 6, uAng: 0.785, uColor: 0.3, uInk: "v3", uPaper: "v3" }],
  charcoal: [`uniform float uMode, uGrain, uSmudge; uniform vec3 uPaper;
vec3 styl(vec2 uv, vec3 o) {
  vec2 tx = 1.0 / uRes, p = gl_FragCoord.xy; vec3 s = vec3(0.0);
  for (int i = -3; i <= 3; i++) s += tex(uv + vec2(float(i), float(i) * 0.6) * tx * (1.0 + uSmudge * 3.0));
  float l = mix(lum(o), lum(s / 7.0), uSmudge);
  float strokes = vnoise(vec2(dot(p, vec2(0.7, 0.7)) / 2.0, dot(p, vec2(-0.7, 0.7)) / 30.0));
  float dark = (1.0 - l) * (0.7 + 0.6 * strokes);
  dark *= mix(1.0, smoothstep(0.25, 0.75, fbm(p / 1.4) + dark * 0.45), uGrain);
  dark = clamp(dark + smoothstep(0.2, 0.5, edgeL(uv, 1.0)) * 0.6, 0.0, 1.0);
  return uMode < 0.5 ? mix(uPaper, vec3(0.07, 0.07, 0.08), dark) : mix(uPaper, vec3(0.94, 0.94, 0.9), clamp(1.0 - dark, 0.0, 1.0));
}`, { uMode: 0, uGrain: 0.5, uSmudge: 0.5, uPaper: "v3" }],
  woodcut: [`uniform float uLines, uThresh, uGrain; uniform vec3 uInk, uPaper;
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy; float l = lum(o);
  float s = (p.y + sin(p.x / 37.0) * 5.0 + vnoise(p / 90.0) * 26.0 + l * 10.0) / uLines;
  float w = abs(fract(s) - 0.5) * 2.0;
  float ink = step(w, (1.0 - l) * 1.25 - (uThresh - 0.5) * 0.8);
  ink = max(ink, step(l, 0.12 + (0.5 - uThresh) * 0.2)); ink = max(ink, smoothstep(0.3, 0.55, edgeL(uv, 1.0)));
  ink *= step(uGrain * 0.35, vnoise(p * 0.45 + 3.0) * 0.9 + 0.1);
  return mix(uPaper, uInk, ink);
}`, { uLines: 6, uThresh: 0.5, uGrain: 0.5, uInk: "v3", uPaper: "v3" }],
  halftone: [`uniform float uSize, uAngle; uniform vec3 uPaper;
float hdot(vec2 p, float a, float v) { vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p / uSize; vec2 f = fract(q) - 0.5; return 1.0 - smoothstep(-0.06, 0.06, length(f) - sqrt(clamp(v, 0.0, 1.0)) * 0.56); }
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy; float k = 1.0 - max(o.r, max(o.g, o.b)); vec3 cmy = (1.0 - o - k) / max(1.0 - k, 0.001);
  float C = hdot(p, uAngle + 0.2618, cmy.x), M = hdot(p, uAngle + 1.309, cmy.y), Y = hdot(p, uAngle, cmy.z), K = hdot(p, uAngle + 0.7854, k);
  vec3 r = uPaper * vec3(1.0 - C * 0.9, 1.0 - M * 0.9, 1.0 - Y * 0.9); return r * (1.0 - K * 0.92);
}`, { uSize: 6, uAngle: 0.26, uPaper: "v3" }],
  point: [`uniform float uSize, uJit, uSat; uniform vec3 uPaper;
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy / uSize, i0 = floor(p), bp = p; float best = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i0 + vec2(float(x), float(y)); vec2 pt = c + 0.5 + (vec2(hash(c), hash(c + 7.7)) - 0.5) * uJit; float d = length(p - pt); if (d < best) { best = d; bp = pt; } }
  vec3 col = tex(bp * uSize / uRes); col = mix(vec3(lum(col)), col, 1.0 + uSat);
  float rad = 0.45 + hash(bp) * 0.15; return mix(uPaper, col, 1.0 - smoothstep(rad - 0.07, rad, best));
}`, { uSize: 6, uJit: 0.6, uSat: 0.2, uPaper: "v3" }],
  ascii: [`uniform float uSize, uColor; uniform vec3 uFg, uBg;
float glyph(int n, vec2 p) { p = floor(p * vec2(-4.0, 4.0) + 2.5); if (clamp(p.x, 0.0, 4.0) == p.x && clamp(p.y, 0.0, 4.0) == p.y) { int a = int(round(p.x) + 5.0 * round(p.y)); if (((n >> a) & 1) == 1) return 1.0; } return 0.0; }
vec3 styl(vec2 uv, vec3 o) {
  vec2 cell = floor(gl_FragCoord.xy / uSize), f = fract(gl_FragCoord.xy / uSize);
  vec3 cc = tex((cell + 0.5) * uSize / uRes); float g = lum(cc); int n = 0;
  if (g > 0.08) n = 4096; if (g > 0.2) n = 65600; if (g > 0.3) n = 332772; if (g > 0.4) n = 15255086; if (g > 0.5) n = 23385164; if (g > 0.6) n = 15252014; if (g > 0.7) n = 13199452; if (g > 0.8) n = 11512810;
  float ch = glyph(n, f * 2.0 - 1.0);
  return mix(uBg, mix(uFg, clamp(cc * 1.3, 0.0, 1.0), uColor), ch);
}`, { uSize: 10, uColor: 0.5, uFg: "v3", uBg: "v3" }],
  mosaic: [`uniform float uSize, uLead, uGlow; uniform vec3 uLeadCol;
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy / uSize, i0 = floor(p), bp = p; float f1 = 9.0, f2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i0 + vec2(float(x), float(y)); vec2 pt = c + 0.5 + (vec2(hash(c), hash(c + 3.3)) - 0.5) * 0.85; float d = length(p - pt); if (d < f1) { f2 = f1; f1 = d; bp = pt; } else if (d < f2) f2 = d; }
  vec3 col = tex(bp * uSize / uRes); col = mix(vec3(lum(col)), col, 1.3);
  col *= 1.0 + (hash(bp) - 0.5) * uGlow * 0.5 + (0.5 - f1) * uGlow * 0.5;
  return mix(col, uLeadCol, 1.0 - smoothstep(uLead * 0.12, uLead * 0.12 + 0.03, f2 - f1));
}`, { uSize: 24, uLead: 0.3, uGlow: 0.3, uLeadCol: "v3" }],
  paper: [`uniform float uType, uStr, uScale;
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy / max(uScale, 0.1); float t;
  if (uType < 0.5) t = fbm(p / 1.2) * 0.5 + fbm(vec2(p.x / 8.0, p.y / 0.9)) * 0.2 + fbm(p / 20.0) * 0.3;
  else { float wx = sin(p.x * 1.6) * 0.5 + 0.5, wy = sin(p.y * 1.6) * 0.5 + 0.5; float ch = step(0.5, fract((floor(p.x / 1.96) + floor(p.y / 1.96)) * 0.5)); t = mix(wx, wy, ch) * 0.7 + fbm(p / 3.0) * 0.3; }
  vec3 c = o * (1.0 + (t - 0.5) * uStr * 0.6);
  return mix(c, c * vec3(1.0, 0.975, 0.92), uStr * 0.6);
}`, { uType: 0, uStr: 0.4, uScale: 1 }],
  neon: [`uniform float uGlow, uDark, uHueI; uniform vec3 uCol;
vec3 styl(vec2 uv, vec3 o) {
  vec2 tx = 1.0 / uRes; float e = max(edgeDN(uv, 1.0, 0.65, 0.55), smoothstep(0.2, 0.45, edgeL(uv, 1.0)));
  float g = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398; vec2 d = vec2(cos(a), sin(a)); g += edgeD(uv + d * tx * (3.0 + uGlow * 6.0), 1.0) + edgeD(uv + d * tx * (8.0 + uGlow * 14.0), 1.0) * 0.5; }
  g /= 12.0; vec3 ec = mix(uCol, clamp(o / max(max(o.r, max(o.g, o.b)), 0.05), 0.0, 1.0), uHueI);
  return o * (1.0 - uDark) + ec * (e * 1.2 + g * uGlow * 1.6);
}`, { uGlow: 0.6, uDark: 0.7, uHueI: 0, uCol: "v3" }],
  blueprint: [`uniform float uGrid, uEdgeS; uniform vec3 uBg, uLine;
vec3 styl(vec2 uv, vec3 o) {
  vec2 p = gl_FragCoord.xy; float e = clamp(max(edgeDN(uv, 1.0, 0.7, 0.6), smoothstep(0.2, 0.45, edgeL(uv, 1.0)) * 0.6) * uEdgeS * 1.6, 0.0, 1.0);
  vec2 gq = abs(fract(p / uGrid + 0.5) - 0.5) * uGrid, gm = abs(fract(p / (uGrid * 5.0) + 0.5) - 0.5) * uGrid * 5.0;
  float g = max(1.0 - smoothstep(0.0, 0.8, min(gq.x, gq.y)), (1.0 - smoothstep(0.0, 1.2, min(gm.x, gm.y))) * 1.6);
  vec3 c = uBg * (0.9 + 0.1 * vnoise(p / 200.0)); c = mix(c, uLine, g * 0.22); c = mix(c, uLine, (1.0 - lum(o)) * 0.08);
  return mix(c, uLine, e);
}`, { uGrid: 40, uEdgeS: 0.6, uBg: "v3", uLine: "v3" }]
};

const MB = `uniform mat4 uPrevVP; uniform float uMB;
void main() { vec3 p = wPos(vUv); vec4 pc = uPrevVP * vec4(p, 1.0); vec2 puv = pc.xy / pc.w * 0.5 + 0.5; vec2 v = (vUv - puv) * uMB; float l = length(v); if (l > 0.06) v *= 0.06 / l;
  vec3 acc = vec3(0.0); for (int i = 0; i < 10; i++) acc += tex(vUv + v * (float(i) / 9.0 - 0.5)); gl_FragColor = vec4(acc / 10.0, 1.0); }`;
const DOF = `uniform float uFocus, uK, uMax, uStep, uShape;
float coc(float d) { return min(uMax, uK * abs(d - uFocus) / max(d, 0.001)); }
void main() {
  vec3 c0 = tex(vUv); float d0 = dist(vUv), s0 = coc(d0); vec3 acc = c0; float tot = 1.0, rad = 0.5, ang = 0.0; vec2 px = 1.0 / uRes;
  for (int i = 0; i < 160; i++) {
    if (rad >= uMax) break; vec2 o = vec2(cos(ang), sin(ang)); float rr = rad;
    if (uShape > 0.5 && uShape < 1.5) { float a = mod(ang, 1.0471976) - 0.5235988; rr = rad * 0.8660254 / cos(a); }
    if (uShape > 1.5) o.x *= 0.5;
    vec2 tc = vUv + o * px * rr; vec3 sc = tex(tc); float sd = dist(tc), ss = coc(sd); if (sd > d0) ss = clamp(ss, 0.0, s0 * 2.0);
    acc += mix(acc / tot, sc, smoothstep(rad - 0.5, rad + 0.5, ss)); tot += 1.0; ang += 2.39996323; rad += uStep / rad;
  }
  gl_FragColor = vec4(acc / tot, 1.0);
}`;
const NV = 24;
/* Rauschen und Wolkendichte (Höhennebel und Wolken) */
const NOISE = GB_GLSL + `float hfH(vec3 p) { vec3 q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
float hfV(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hfH(i), hfH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hfH(i + vec3(0.0, 1.0, 0.0)), hfH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hfH(i + vec3(0.0, 0.0, 1.0)), hfH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hfH(i + vec3(0.0, 1.0, 1.0)), hfH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float hfF(vec3 p, float oct) { float a = 0.5, s = 0.0, n = 0.0; for (int i = 0; i < 4; i++) { if (float(i) >= oct) break; s += a * hfV(p); n += a; p = p * 2.03 + vec3(11.7, 5.3, 2.1); a *= 0.5; } return s / max(n, 0.0001); }
float clN(vec3 q, vec4 Pp, vec4 O) {
  vec2 pp = vec2(q.x * Pp.x + q.z * Pp.y, -q.x * Pp.y + q.z * Pp.x); pp = vec2(pp.x / Pp.w, pp.y) * Pp.z + O.xy;
  return clamp((hfF(vec3(pp, O.z), O.w) - 0.5) * 2.4 + 0.5, 0.0, 1.0);
}
/* v0.33: Dichte der Wolke an einem Punkt (gleiche Formel wie bei der Sicht, wird für Licht- und Schattenstrahlen mitbenutzt) */
/* v0.39.4: K = Struktur 0…1. Eine sehr große, weiche Maske teilt den Himmel in ruhige und raue Gegenden (clR = wie rau hier). Raue Gegenden: gefaltete Kanten in zwei Größen, die auch
   mit der Höhe wechseln (Türme, Fetzen, zerrissene Unterseite) und scharfe Ränder; ruhige Gegenden: weichere Ränder als bisher. K = 0 ergibt genau das Bild bis v0.39.3 */
float clR = 0.0, clB = 1.0;   /* clB = Helligkeit der Falten im Inneren (dunkle Täler, helle Kuppen) */
float clD(vec3 q, vec4 A, vec4 B, vec4 Pp, vec4 O, float K) {
  float e = 0.05 + A.w * 0.45, thr = 1.0 - B.x, wd = B.y * 0.5 + 0.02, n = clN(q, Pp, O), fy = clamp((q.y - A.x) / A.y, 0.0, 1.0), un = 0.0; clR = 0.0; clB = 1.0;
  if (K > 0.001) {
    if (n < thr - wd * 1.6 - 0.5 * K) return 0.0;
    vec2 pp = vec2(q.x * Pp.x + q.z * Pp.y, -q.x * Pp.y + q.z * Pp.x); pp = vec2(pp.x / Pp.w, pp.y) * Pp.z + O.xy;
    float m = smoothstep(0.34, 0.66, hfV(vec3(pp * 0.17 + 5.3, O.z * 0.3 + 2.7))); clR = K * mix(0.18 + 0.4 * K * K, 1.0, m);
    vec3 pd = vec3(pp * 3.9, O.z * 1.7 + fy * 0.7); float b = 1.0 - abs(2.0 * hfV(pd) - 1.0);
    if (O.w > 2.5) b = b * 0.62 + 0.38 * (1.0 - abs(2.0 * hfV(pd * 2.7 + 9.4) - 1.0));
    b = clamp((b - 0.42) / 0.5, 0.0, 1.0); b = b * b * (3.0 - 2.0 * b);
    n += (b - 0.55) * 0.6 * clR; un = clR * 0.6 * (1.0 - b); clB = mix(1.0, 0.36 + 0.86 * b, clR); wd *= mix(1.0 + 0.6 * K, 1.0 - 0.5 * K, m);
  }
  float s = smoothstep(thr - wd, thr + wd, n), top = mix(1.0, 0.25 + 0.75 * s, B.z);
  return s * smoothstep(un, un + e, fy) * (1.0 - smoothstep(max(top - e, 0.0), top, fy));
}
/* v0.67: Gebiet (gebiet.js): Bedeckung, Dichte und Dicke je nach Stelle auf der Map */
float clG(vec3 q, vec4 A, vec4 B, vec4 Pp, vec4 O, float K) {
  if (uReg.z < 0.01) return clD(q, A, B, Pp, O, K); if (gbG < -0.8) return 0.0;
  B.x = gbG > 0.0 ? mix(B.x, max(B.x, 0.95), gbG * 0.95 * uReg.z) : B.x * (1.0 + gbG); A.y *= mix(0.5, 1.0, smoothstep(-0.2, 0.9, gbG * uReg.z)); if (q.y > A.x + A.y) return 0.0;
  return clD(q, A, B, Pp, O, K) * smoothstep(-0.8, -0.35, gbG);
}
float clHG(float c, float g) { return (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * c, 0.0001), 1.5); }
`;
/* Wolken (v0.32/v0.33, neu geordnet v0.39.1): Der Sichtstrahl wird mit der Schicht geschnitten und darin abgetastet. Bis v0.39 waren es 10 Proben mit Zufallsversatz je Bildpunkt direkt im Bild;
   der Versatz klebte am Bildschirm, beim Drehen und Steigen liefen die Wolken darunter durch – das sah man als Flimmern. Jetzt: halbe Auflösung, dafür mehr Proben, ein festes 4×4-Versatzmuster
   und danach ein 4×4-Mittel (WBLUR), das dieses Muster genau aufhebt: 16-mal so viele Proben, kein Rauschen mehr, und trotzdem weniger Arbeit für die Grafikkarte. */
const WKOPF = `uniform vec4 uCl[10], uClS, uCx[4], uClQ; uniform vec3 uClC[4], uClSC;
${NOISE}
float bayer() { ivec2 p = ivec2(gl_FragCoord.xy) & 3; int i = p.y * 4 + p.x; float m[16]; m[0] = 0.0; m[1] = 8.0; m[2] = 2.0; m[3] = 10.0; m[4] = 12.0; m[5] = 4.0; m[6] = 14.0; m[7] = 6.0; m[8] = 3.0; m[9] = 11.0; m[10] = 1.0; m[11] = 9.0; m[12] = 15.0; m[13] = 7.0; m[14] = 13.0; m[15] = 5.0; return (m[i] + 0.5) / 16.0; }`;
const WOLKEN = WKOPF + `
void main() {
  bool sk = isSky(vUv); vec3 ray = vRay(vUv), vdir = normalize(ray), Ls = uClS.xyz; float dd = sk ? 150000.0 : distance(wPos(vUv), uCam), cj = bayer(), lmN = uClQ.y, nS = uClQ.w; vec4 aus = vec4(0.0);
  for (int li = 0; li < 2; li++) {
    vec4 F = uCl[li * 5 + 4]; if (F.z < 0.5) continue;
    vec4 A = uCl[li * 5], B = uCl[li * 5 + 1], Pp = uCl[li * 5 + 2], O = uCl[li * 5 + 3], X = uCx[li * 2], Y = uCx[li * 2 + 1], O2 = O; O2.w = min(O.w, 2.0);
    float t0, t1;
    if (abs(vdir.y) < 0.00001) { if (uCam.y < A.x || uCam.y > A.x + A.y) continue; t0 = 0.0; t1 = dd; }
    else { float ta = (A.x - uCam.y) / vdir.y, tb = (A.x + A.y - uCam.y) / vdir.y; t0 = max(min(ta, tb), 0.0); t1 = min(max(ta, tb), dd); }
    if (t1 <= t0) continue;
    t1 = min(t1, t0 + 30000.0);
    float seg = t1 - t0, Tr = 1.0, top = A.x + A.y, self = uClQ.x > 0.5 ? X.y : 0.0, cv = dot(vdir, Ls), kr = 0.75 * seg / (t0 + seg + 1.0);   /* kr: nahe Proben dichter, wenn der Strahl in der Schicht beginnt */
    float ph = min(mix(clHG(cv, -0.25), clHG(cv, Y.y), 0.4), 4.5) * 0.9, pwk = X.z * (1.0 - 0.7 * max(cv, 0.0));
    vec3 col = vec3(0.0), tA = mix(vec3(1.0), uClSC, X.w), cA = uClC[li * 2] * tA, cB = uClC[li * 2 + 1] * mix(vec3(1.0), tA, 0.4) * mix(1.0, mix(0.35, 1.0, Y.x), self);
    for (int i = 0; i < 28; i++) {
      if (float(i) >= nS || Tr < 0.01) break; float u = (float(i) + cj) / nS, ts = t0 + seg * mix(u, u * u, kr), st = seg / nS * (1.0 - kr + 2.0 * kr * u);
      vec3 q = uCam + vdir * ts; if (i == 0 || (i & 1) == 1) gebiet(q.xz); float dn = clG(q, A, B, Pp, O, Y.z), rau = clR, fal = clB;
      if (dn < 0.002) continue;
      float fy = clamp((q.y - A.x) / A.y, 0.0, 1.0), lit = mix(1.0, smoothstep(0.0, 0.85, fy), B.w);
      if (self > 0.001) {
        float lm = clamp((top - q.y) / max(Ls.y, 0.05), 0.0, 1800.0), ods = 0.0;
        for (int k = 0; k < 5; k++) { if (float(k) >= lmN) break; ods += clG(q + Ls * (lm * (float(k) + 0.5) / lmN), A, B, Pp, O2, Y.z); }
        ods *= lm / lmN * A.z;
        float en = clamp(exp(-ods) * (1.0 - pwk * exp(-ods * 4.0)) * ph, 0.0, 2.2);
        lit = mix(lit, en, self);
      }
      lit *= (1.0 - 0.35 * rau * (1.0 - fy)) * fal;   /* raue Wolken: dunkler Bauch */
      vec3 cs = mix(cB * (1.0 - 0.4 * rau * rau) * mix(1.0, fal, 0.8), cA, min(lit, 1.0)) * (1.0 + max(lit - 1.0, 0.0) * 0.6);
      float a = 1.0 - exp(-dn * A.z * st); col += Tr * a * cs; Tr *= 1.0 - a;
    }
    float al = (1.0 - Tr) * exp(-(t0 + t1) * 0.5 / max(F.x, 1000.0));
    if (al > 0.0005) { vec3 cc = col / max(1.0 - Tr, 0.0001); cc *= (1.0 + (1.0 - self) * F.y * pow(max(cv, 0.0), 6.0) * 0.8) * uClS.w; aus = vec4(aus.rgb * (1.0 - al) + cc * al, aus.a * (1.0 - al) + al); }
  }
  gl_FragColor = aus;
}`;
/* x = Wolkenschatten auf dem Boden, y = Abstand des Bildpunkts (für das Einsetzen an Kanten), z = Höhennebel mit Muster (v0.31, mittlere Dichte entlang des Strahls) */
const WSCHATT = WKOPF + `
uniform float uHf, uHfH, uHfFall; uniform vec4 uHfN, uHfP, uHfO;
void main() {
  bool sk = isSky(vUv); vec3 wp = wPos(vUv), Ls = uClS.xyz; float d = sk ? 1e6 : distance(wp, uCam), cj = bayer(), shN = uClQ.z, sunUp = smoothstep(0.03, 0.2, Ls.y), hell = 1.0;
  if (!sk && shN > 0.5 && sunUp > 0.001) for (int li = 0; li < 2; li++) {
    vec4 F = uCl[li * 5 + 4], X = uCx[li * 2]; if (F.z < 0.5 || X.x < 0.001) continue; float Kst = uCx[li * 2 + 1].z;
    vec4 A = uCl[li * 5], B = uCl[li * 5 + 1], Pp = uCl[li * 5 + 2], O = uCl[li * 5 + 3]; O.w = min(O.w, 2.0);
    float top = A.x + A.y; if (wp.y >= top) continue;
    float t0 = max((A.x - wp.y) / Ls.y, 0.0), t1 = min((top - wp.y) / Ls.y, t0 + 20000.0); if (t1 <= t0) continue;
    float seg = t1 - t0, od = 0.0;
    for (int i = 0; i < 4; i++) { if (float(i) >= shN) break; vec3 wq = wp + Ls * (t0 + seg * ((float(i) + cj) / shN)); if (i == 0) gebiet(wq.xz); od += clG(wq, A, B, Pp, O, Kst); }
    hell *= 1.0 - (1.0 - exp(-od / shN * seg * A.z)) * X.x * sunUp * exp(-d / max(F.x, 1000.0) * 0.6);
  }
  float nb = 0.0;
  if (uHf > 0.0 && (uHfN.x > 0.001 || uHfN.w > 0.5)) {
    vec3 dir = normalize(vRay(vUv)); float dd = sk ? uFar : d, wd = uHfN.z * 0.5 + 0.02, thr = 1.0 - uHfN.y;
    for (int i = 0; i < 8; i++) {
      vec3 q = uCam + dir * dd * ((float(i) + cj) / 8.0);
      vec2 pp = vec2(q.x * uHfP.x + q.z * uHfP.y, -q.x * uHfP.y + q.z * uHfP.x); pp = vec2(pp.x / uHfP.w, pp.y) * uHfP.z + uHfO.xy;
      float n = clamp((hfF(vec3(pp, uHfO.z), uHfO.w) - 0.5) * 2.4 + 0.5, 0.0, 1.0), top = uHfH + (n - 0.5) * 2.0 * uHfN.w, md = mix(1.0, smoothstep(thr - wd, thr + wd, n), uHfN.x);
      nb += clamp(exp(-(q.y - top) / max(uHfFall, 1.0)), 0.0, 1.0) * md / 8.0;
    }
  }
  gl_FragColor = vec4(1.0 - hell, min(d, 60000.0), nb, 1.0);
}`;
/* 4×4-Mittel (Ränder halb), hebt das Versatzmuster auf; nur Punkte mit ähnlichem Abstand. uTeil 0 = Wolken, 1 = Schatten */
const WBLUR = `uniform sampler2D tCl, tClS; uniform vec2 uClR; uniform float uTeil;
void main() {
  vec4 m = vec4(0.0); float ws = 0.0, d0 = texture2D(tClS, vUv).y;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 q = clamp(vUv + vec2(float(x), float(y)) / uClR, 0.5 / uClR, 1.0 - 0.5 / uClR); vec4 t2 = texture2D(tClS, q); float w = (x == -2 || x == 2 ? 0.5 : 1.0) * (y == -2 || y == 2 ? 0.5 : 1.0) * (abs(log(max(d0, 1.0) / max(t2.y, 1.0))) < 0.35 ? 1.0 : 0.0);
    m += (uTeil < 0.5 ? texture2D(tCl, q) : t2) * w; ws += w;
  }
  m /= max(ws, 0.0001); if (uTeil > 0.5) m.y = d0; gl_FragColor = m;
}`;
/* v0.70: Einsetzen der volumetrischen Wolken (wolken.js). Für Bildpunkte näher als uVNah (Flugzeug, Häuser vor der Nase) zählt nur der Nebel zwischen Kamera und Ding,
   so hat das Flugzeug vor Wolken immer eine saubere Kante. uVolF = Helligkeit, Kontrast, Farbigkeit, Anteil des Looks */
const VOLUMEN = `uniform float uVol, uVNah, uVWy, uVSi, uVWf; uniform sampler2D tVol, tSch, tInfo; uniform vec2 uVolR; uniform vec4 uSchM, uSchP, uVolF; uniform vec3 uSchF, uVLs;
float vAb(vec2 uv) { float d = isSky(uv) ? 6e4 : distance(wPos(uv), uCam); if (d < uVNah) { vec3 v = normalize(vRay(uv)); d = v.y < -0.0001 ? max(uCam.y - uVWy, 1.0) / -v.y : 6e4; } return clamp(d, 1.0, 6e4); }
vec4 vFarbe(vec4 k) {
  if (k.a < 0.0005) return vec4(0.0); vec3 c = k.rgb / k.a * uVolF.x; float l = lum(c); c = max(mix(vec3(l), c, uVolF.z), 0.0); c = pow(c / 0.45, vec3(uVolF.y)) * 0.45;
  vec3 h = max(c - 0.78, 0.0); c = min(c, vec3(0.78)) + 0.24 * (1.0 - exp(-h / 0.24)); return vec4(c * k.a, k.a);
}
vec4 volumen(vec2 uv) {
  float dn = isSky(uv) ? 1e6 : distance(wPos(uv), uCam); if (dn < uVNah) { float a = 1.0 - exp(-min(texture2D(tInfo, vec2(0.25, 0.5)).x, uVSi) * dn); return vFarbe(vec4(texture2D(tInfo, vec2(0.75, 0.5)).rgb * a, a)); }
  dn = clamp(dn, 1.0, 6e4); vec2 g = uv * uVolR - 0.5, b0 = floor(g), f = g - b0; vec4 s = vec4(0.0); float ws = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 1 || i == 3 ? 1.0 : 0.0, i > 1 ? 1.0 : 0.0), q = (clamp(b0 + o, vec2(0.0), uVolR - 1.0) + 0.5) / uVolR; float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.001; w *= exp(-abs(log(dn / vAb(q))) * 10.0) + 1e-5; s += texture2D(tVol, q) * w; ws += w; }
  return vFarbe(s / ws);
}
/* Wolkenschatten: Sonnenanteil 0…1 an einer Stelle der Welt */
float vSonne(vec3 p) { vec2 b = (p.xz - uVLs.xz / uVLs.y * p.y - uSchM.xy) / uSchM.z; float s = texture2D(tSch, b + 0.5).r; s = mix(s, 1.0, smoothstep(0.43, 0.5, max(abs(b.x), abs(b.y)))); return mix(s, 1.0, smoothstep(uSchP.y + 0.05 * uSchP.z, uSchP.y + 0.6 * uSchP.z, p.y)); }
`;
/* Nach den Pinsel-Effekten: Wolken wieder so klar einsetzen, wie sie gerechnet wurden (Anteil 1 − uVolF.w) */
/* v0.71: Vor Land und Wasser steckt in c auch der Umriss von dem, was hinter der Wolke liegt. Dort zählt darum das Bild vor den Pinsel-Effekten (tGr): gleiche Farben, keine Umrisse, und kein Farbsprung am Horizont */
const WMIX = VOLUMEN + `uniform sampler2D tGr; uniform float uGr; void main() { vec3 c = tex(vUv); vec4 k = volumen(vUv); if (k.a > 0.001) { bool sk = isSky(vUv); if (!sk && uGr > 0.5) c = mix(c, texture2D(tGr, vUv).rgb, smoothstep(0.4, 0.95, k.a)); c = mix(c, srgb(clamp(k.rgb / k.a, 0.0, 1.0)), k.a * (1.0 - uVolF.w)); } gl_FragColor = vec4(c, 1.0); }`;
const GRADE = VOLUMEN + `uniform vec4 uG[${NV * 4}]; uniform float uHf, uHfH, uHfFall, uAer, uAerD, uTm; uniform vec3 uHfCol, uAerCol;
uniform vec4 uHfN, uHfP, uHfO;
uniform sampler2D tCl, tClS; uniform vec2 uClR; uniform float uClAn;
vec3 tmap(vec3 c) {
  c = max(c, 0.0);
  if (uTm < 0.5) return clamp(c, 0.0, 1.0);
  if (uTm < 1.5) { c *= 0.6; return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); }
  if (uTm < 2.5) { vec3 x = c * 2.0; vec3 f = ((x * (0.15 * x + 0.05) + 0.004) / (x * (0.15 * x + 0.5) + 0.06)) - 0.0667; float W = 11.2; float fw = ((W * (0.15 * W + 0.05) + 0.004) / (W * (0.15 * W + 0.5) + 0.06)) - 0.0667; return clamp(f / fw, 0.0, 1.0); }
  if (uTm < 3.5) { vec3 x = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = x * x, x4 = x2 * x2;
    vec3 r = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; return pow(clamp(r, 0.0, 1.0), vec3(2.2)); }
  return clamp(c / (1.0 + c) * 1.6, 0.0, 1.0);
}
float bump(float x, float c) { float t = clamp(1.0 - abs(x - c) * 4.0, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float crv(float x, vec3 k) { return clamp(x + k.x * bump(x, 0.25) * 0.5 + k.y * bump(x, 0.5) * 0.5 + k.z * bump(x, 0.75) * 0.5, 0.0, 1.0); }
vec3 hueRot(vec3 c, float a) { const vec3 k = vec3(0.57735); float ca = cos(a); return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca); }
vec3 rgb2hsv(vec3 c) { vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x); }
vec3 hsv2rgb(vec3 c) { vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
vec3 softl(vec3 b, vec3 t) { return mix(2.0 * b * t + b * b * (1.0 - 2.0 * t), sqrt(max(b, 0.0)) * (2.0 * t - 1.0) + 2.0 * b * (1.0 - t), step(0.5, t)); }
void main() {
  vec4 w = lwAt(vUv); vec4 P[${NV}];
  for (int k = 0; k < ${NV}; k++) P[k] = uG[k] * w.x + uG[${NV} + k] * w.y + uG[${NV * 2} + k] * w.z + uG[${NV * 3} + k] * w.w;
  vec2 tx = 1.0 / uRes; vec3 c = tex(vUv); float sharp = P[2].w;
  if (abs(sharp) > 0.002) {
    vec3 nb = (tex(vUv + vec2(tx.x, 0.0)) + tex(vUv - vec2(tx.x, 0.0)) + tex(vUv + vec2(0.0, tx.y)) + tex(vUv - vec2(0.0, tx.y))) * 0.25;
    if (sharp > 0.0) c = max(c + (c - nb) * sharp * 2.5, 0.0);
    else { vec3 nb2 = (tex(vUv + tx * 1.7) + tex(vUv - tx * 1.7) + tex(vUv + tx * vec2(1.7, -1.7)) + tex(vUv + tx * vec2(-1.7, 1.7))) * 0.25; c = mix(c, (nb + nb2) * 0.5, -sharp); }
  }
  vec2 nu = nearUv(vUv); bool sk = isSky(nu); vec3 wp = wPos(nu); float d = sk ? uFar : distance(wp, uCam);   /* Nächster Pixel der Umgebung: sauberer Rand um Vordergrund (v0.27.1) */
  if (uVol > 0.5 && !isSky(vUv)) { vec3 wq = wPos(vUv); c *= mix(vec3(1.0), uSchF * (abs(wq.y - uVWy) < 2.0 ? uVWf : 0.92), (1.0 - vSonne(wq)) * uSchP.x); }   /* das Sonnenlicht nimmt schon das Material weg (style.js), hier kommt nur die Farbe des Schattens dazu; das Wasser hat eigene Shader und wird hier dunkler (uVWf = 0,55; mit Spiegelung macht es das selbst, v0.71) */
  if (uAer > 0.0) c = mix(c, uAerCol, (1.0 - exp(-d / max(uAerD, 1.0))) * uAer);
  /* Wolken, Wolkenschatten und gemusterter Höhennebel kommen fertig geglättet aus eigenen Durchgängen in halber Auflösung (v0.39.1, siehe WOLKEN). Einsetzen: die vier Nachbarpunkte nach
     Abstand gewichtet, damit an Bergen und am Flugzeug nichts überläuft. hb = (Schatten, Abstand, Nebel) */
  vec4 cl = vec4(0.0); vec3 hb = vec3(0.0); bool nm = uHfN.x > 0.001 || uHfN.w > 0.5;
  if (uClAn > 0.5) {
    vec2 g = vUv * uClR - 0.5, b0 = floor(g), f = g - b0; float ws = 0.0; bool sk1 = isSky(vUv); float dn = sk1 ? 1e6 : distance(wPos(vUv), uCam);   /* eigener Abstand, nicht der des nächsten Nachbarn: sonst heller Saum an Bergkanten */
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i == 1 || i == 3 ? 1.0 : 0.0, i > 1 ? 1.0 : 0.0), q = (clamp(b0 + o, vec2(0.0), uClR - 1.0) + 0.5) / uClR; vec4 t = texture2D(tCl, q), t2 = texture2D(tClS, q);
      float wg = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.001; wg *= exp(-abs(log(max(min(dn, 60000.0), 1.0) / max(t2.y, 1.0))) * 14.0) + 1e-5; cl += t * wg; hb += t2.xyz * wg; ws += wg;
    }
    cl /= ws; hb /= ws;
  }
  if (uHf > 0.0) {
    float acc = 0.0; if (nm) acc = hb.z; else { vec3 dir = normalize(vRay(nu)); for (int i = 0; i < 6; i++) { float y = uCam.y + dir.y * d * (float(i) + 0.5) / 6.0; acc += clamp(exp(-(y - uHfH) / max(uHfFall, 1.0)), 0.0, 1.0) / 6.0; } }
    c = mix(c, uHfCol, (1.0 - exp(-d * acc * uHf * 0.003)));
  }
  if (uClAn > 0.5) { if (!sk) c *= mix(vec3(1.0), vec3(0.40, 0.47, 0.62), hb.x); c = c * (1.0 - cl.a) + cl.rgb; }
  if (uVol > 0.5) { vec4 k = volumen(vUv); c = c * (1.0 - k.a) + k.rgb; }
  c = mix(c, P[12].rgb, P[9].z);
  c *= exp2(P[0].x);
  float tmp = P[1].z, tnt = P[1].w; c *= vec3(1.0 + tmp * 0.25 + tnt * 0.05, 1.0 - tnt * 0.2, 1.0 - tmp * 0.25 + tnt * 0.05);
  c = srgb(tmap(c));
  c = clamp((c - 0.5) * (1.0 + P[0].y) + 0.5, 0.0, 1.0);
  float L = lum(c);
  c += P[0].z * 0.25 * smoothstep(0.45, 1.0, L) + P[0].w * 0.25 * (1.0 - smoothstep(0.0, 0.55, L)) + P[1].x * 0.15 * smoothstep(0.7, 1.0, L) + P[1].y * 0.15 * (1.0 - smoothstep(0.0, 0.3, L));
  c = clamp(c, 0.0, 1.0);
  c = vec3(crv(crv(c.r, P[16].xyz), P[17].xyz), crv(crv(c.g, P[16].xyz), P[18].xyz), crv(crv(c.b, P[16].xyz), P[19].xyz));
  c = c + (vec3(P[13].w * 0.3) + P[13].rgb * 0.5) * (1.0 - c);
  c = pow(max(c, 0.0), 1.0 / max(vec3(1.0 + P[14].w * 0.5) + P[14].rgb * 0.5, vec3(0.1)));
  c = c * (vec3(1.0 + P[15].w * 0.5) + P[15].rgb * 0.5);
  c = clamp(c, 0.0, 1.0);
  if (abs(P[2].x) > 0.0001) c = clamp(hueRot(c, P[2].x), 0.0, 1.0);
  L = lum(c); c = mix(vec3(L), c, 1.0 + P[2].y);
  float smx = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = mix(vec3(L), c, 1.0 + P[2].z * (1.0 - smx));
  c = clamp(c, 0.0, 1.0);
  {
    vec3 h = rgb2hsv(c); float dh = 0.0, ds = 0.0, dl = 0.0;
    float cen[8]; cen[0] = 0.0; cen[1] = 30.0; cen[2] = 60.0; cen[3] = 120.0; cen[4] = 180.0; cen[5] = 240.0; cen[6] = 275.0; cen[7] = 310.0;
    for (int i = 0; i < 8; i++) {
      float dd = abs(h.x * 360.0 - cen[i]); dd = min(dd, 360.0 - dd); float wgt = clamp(1.0 - dd / 40.0, 0.0, 1.0); wgt = wgt * wgt * (3.0 - 2.0 * wgt);
      int b = i * 3; vec4 q0 = P[3 + b / 4], q1 = P[3 + (b + 1) / 4], q2 = P[3 + (b + 2) / 4]; int r0 = b - (b / 4) * 4, r1 = (b + 1) - ((b + 1) / 4) * 4, r2 = (b + 2) - ((b + 2) / 4) * 4;
      float vh = r0 == 0 ? q0.x : r0 == 1 ? q0.y : r0 == 2 ? q0.z : q0.w, vs = r1 == 0 ? q1.x : r1 == 1 ? q1.y : r1 == 2 ? q1.z : q1.w, vl = r2 == 0 ? q2.x : r2 == 1 ? q2.y : r2 == 2 ? q2.z : q2.w;
      dh += vh * wgt; ds += vs * wgt; dl += vl * wgt;
    }
    float sw = smoothstep(0.03, 0.25, h.y);
    h.x = fract(h.x + dh * 30.0 / 360.0 * sw); h.y = clamp(h.y * (1.0 + ds), 0.0, 1.0); h.z = clamp(h.z * (1.0 + dl * 0.5 * sw), 0.0, 1.0);
    c = hsv2rgb(h);
  }
  if (P[9].x > 0.001) { float ms = 1.0 - smoothstep(0.0, 1.0, clamp(lum(c) - P[9].y * 0.5, 0.0, 1.0)); vec3 tn = mix(P[11].rgb, P[10].rgb, ms); c = mix(c, clamp(softl(c, tn), 0.0, 1.0), P[9].x); }
  if (P[10].w > 0.001) { vec3 wf = P[20].rgb / max(dot(P[20].rgb, vec3(1.0)), 0.001); c = mix(c, vec3(dot(c, wf)), P[10].w); }
  if (P[9].w > 0.001) { vec3 s = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131))); c = mix(c, clamp(s, 0.0, 1.0), P[9].w); }
  if (P[11].w > 0.001) { float l = lum(c); vec3 g = P[12].w > 2.5 ? (l < 0.5 ? mix(P[21].rgb, P[23].rgb, l * 2.0) : mix(P[23].rgb, P[22].rgb, (l - 0.5) * 2.0)) : mix(P[21].rgb, P[22].rgb, l); c = mix(c, g, P[11].w); }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
const TILT = `uniform float uTilt, uTPos, uTW, uTAng, uTSat;
void main() {
  vec2 dir = vec2(-sin(uTAng), cos(uTAng)); float y = dot(vUv - vec2(0.5, uTPos), dir), b = smoothstep(uTW * 0.5, uTW * 0.5 + 0.3, abs(y)) * uTilt * 14.0;
  vec3 c = tex(vUv);
  if (b > 0.3) { vec3 acc = c; for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 20.0) * b; acc += tex(vUv + vec2(cos(a), sin(a)) * r / uRes); } c = acc / 21.0; }
  gl_FragColor = vec4(clamp(mix(vec3(lum(c)), c, 1.0 + uTSat), 0.0, 1.0), 1.0);
}`;
const DOWN = `uniform sampler2D tSrc; uniform vec2 uTx; uniform float uTh;
void main() { vec3 c = (texture2D(tSrc, vUv + uTx * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTx * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTx * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTx * vec2(1.0, 1.0)).rgb) * 0.25;
  if (uTh >= 0.0) c *= smoothstep(uTh, uTh + 0.15, lum(c)); gl_FragColor = vec4(c, 1.0); }`;
const BLUR = `uniform sampler2D tSrc; uniform vec2 uDir;
void main() { vec3 c = texture2D(tSrc, vUv).rgb * 0.2270; c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.3162; c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`;
const FINAL = `uniform sampler2D tOrig, tBloom, tHal, tStreak, tDiff;
uniform float uBloom, uHal, uStreak, uDiff, uCA, uDist, uFish, uVig, uVigW, uGrain, uGrainS, uGrainC, uDust, uWeave, uFlick;
uniform float uVhs, uVhsShift, uVhsNoise, uVhsTrack, uCrt, uCrtCurve, uCrtScan, uCrtMask, uInter, uGlitch, uGlBlock, uGlRate, uNight, uThermal, uIR, uAB, uABpos;
uniform vec3 uVigCol, uHalCol, uStreakCol;
vec3 thermal(float l) { vec3 a = vec3(0.0, 0.0, 0.1), b = vec3(0.3, 0.0, 0.6), c = vec3(0.95, 0.1, 0.25), d = vec3(1.0, 0.75, 0.0), e = vec3(1.0, 1.0, 0.95);
  return l < 0.25 ? mix(a, b, l * 4.0) : l < 0.5 ? mix(b, c, (l - 0.25) * 4.0) : l < 0.75 ? mix(c, d, (l - 0.5) * 4.0) : mix(d, e, (l - 0.75) * 4.0); }
void main() {
  vec2 uv = vUv; float t = uTime, asp = uRes.x / uRes.y;
  if (uWeave > 0.0) uv += vec2(vnoise(vec2(t * 1.3, 1.0)) - 0.5, vnoise(vec2(t * 1.1, 7.0)) - 0.5) * uWeave * 0.006;
  if (uCrt > 0.0) { vec2 cc = uv - 0.5; cc *= 1.0 + uCrt * uCrtCurve * 0.5 * dot(cc, cc); uv = cc + 0.5; }
  if (uDist != 0.0 || uFish > 0.0) { vec2 cc = (uv - 0.5) * vec2(asp, 1.0); float r2 = dot(cc, cc); float k = uDist * 0.35, f = uFish * 1.4; cc *= (1.0 + k * r2 + f * r2 + f * 0.6 * r2 * r2) / (1.0 + max(k, 0.0) * 0.15 + f * 0.3); uv = cc / vec2(asp, 1.0) + 0.5; }
  if (uGlitch > 0.0) { float tb = floor(t * (2.0 + uGlRate * 20.0)), by = floor(uv.y * (4.0 + uGlBlock * 40.0)); if (hash(vec2(by, tb)) < uGlitch * 0.35) uv.x += (hash(vec2(tb, by + 3.0)) - 0.5) * 0.12 * uGlitch; }
  if (uVhs > 0.0) { uv.x += (vnoise(vec2(uv.y * 80.0, t * 6.0)) - 0.5) * 0.004 * uVhs; float tr = 1.0 - fract(t * 0.07), band = smoothstep(0.0, 0.035, abs(uv.y - tr)); uv.x += (1.0 - band) * (hash(vec2(floor(uv.y * 200.0), floor(t * 30.0))) - 0.5) * 0.03 * uVhsTrack * uVhs; }
  bool outside = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
  vec2 cdir = (uv - 0.5) * uCA * 0.012, vs = vec2(uVhs * uVhsShift * 0.004, 0.0);
  vec3 c = vec3(tex(uv + cdir + vs).r, tex(uv).g, tex(uv - cdir - vs).b);
  if (uGlitch > 0.0 && hash(vec2(floor(t * 12.0), 9.0)) < uGlitch * 0.4) c.r = tex(uv + vec2(0.01 * uGlitch, 0.0)).r;
  if (uBloom > 0.0) c += texture2D(tBloom, uv).rgb * uBloom;
  if (uHal > 0.0) c += uHalCol * lum(texture2D(tHal, uv).rgb) * uHal * 1.3;
  if (uStreak > 0.0) c += uStreakCol * lum(texture2D(tStreak, uv).rgb) * uStreak * 2.0;
  if (uDiff > 0.0) c = 1.0 - (1.0 - c) * (1.0 - texture2D(tDiff, uv).rgb * uDiff * 0.65);
  if (uNight > 0.0) { float l = lum(c) * 2.6 + (hash(gl_FragCoord.xy + fract(t) * 91.0) - 0.5) * 0.3; c = mix(c, vec3(0.12, 1.0, 0.3) * l * smoothstep(0.78, 0.3, length((vUv - 0.5) * vec2(asp, 1.0))), uNight); }
  if (uThermal > 0.0) c = mix(c, thermal(clamp(lum(c) * 1.1, 0.0, 1.0)), uThermal);
  if (uIR > 0.0) { vec3 ir = vec3(clamp(c.g * 1.35 + c.r * 0.2, 0.0, 1.0), c.r * 0.5 + c.g * 0.55, c.b * 0.55 + c.g * 0.25); c = mix(c, clamp(mix(vec3(lum(ir)), ir, 1.3), 0.0, 1.0), uIR); }
  if (uVhs > 0.0) {
    vec3 bl = (tex(uv + vec2(0.005, 0.0)) + tex(uv - vec2(0.005, 0.0)) + tex(uv + vec2(0.01, 0.0))) / 3.0; float y = lum(c);
    c = mix(c, vec3(y) + (bl - lum(bl)) * 0.85, uVhs * 0.8);
    c += (hash(vec2(gl_FragCoord.y, floor(t * 30.0))) - 0.5) * uVhsNoise * uVhs * 0.12;
    if (hash(vec2(floor(gl_FragCoord.y / 2.0), floor(t * 24.0))) > 1.0 - uVhsNoise * uVhs * 0.015) c += 0.35 * hash(vec2(gl_FragCoord.x * 0.01, t));
  }
  if (uInter > 0.0) { float odd = mod(floor(gl_FragCoord.y), 2.0), fr = mod(floor(t * 30.0), 2.0); if (odd == fr) c = mix(c, tex(uv + vec2(0.003, 0.0)) * 0.8, uInter); }
  if (uCrt > 0.0) {
    float sl = 0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159 * 0.5); c *= mix(1.0, 0.55 + 0.45 * sl, uCrtScan * uCrt);
    float m = mod(floor(gl_FragCoord.x), 3.0); vec3 mk = m < 0.5 ? vec3(1.0, 0.65, 0.65) : m < 1.5 ? vec3(0.65, 1.0, 0.65) : vec3(0.65, 0.65, 1.0);
    c *= mix(vec3(1.0), mk * 1.2, uCrtMask * uCrt); c *= 1.0 + uCrt * 0.18;
    vec2 e = smoothstep(vec2(0.0), vec2(0.02), uv) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - uv); c *= mix(1.0, e.x * e.y, uCrt);
  }
  if (outside) c = vec3(0.0);
  if (uVig > 0.0) { float r = length((vUv - 0.5) * vec2(asp, 1.0)), a = mix(0.75, 0.2, uVigW), b = a + 0.25 + uVigW * 0.6; c = mix(c, uVigCol, smoothstep(a, b, r) * uVig); }
  if (uFlick > 0.0) c *= 1.0 + (vnoise(vec2(t * 14.0, 3.0)) - 0.5) * uFlick * 0.35;
  if (uDust > 0.0) {
    float fr = floor(t * 12.0); vec2 p = gl_FragCoord.xy;
    if (hash(floor(p / 3.0) + fr * 17.13) > 1.0 - uDust * 0.0016) c *= 0.2;
    if (hash(floor(p / 9.0) + fr * 3.71) > 1.0 - uDust * 0.0004) c = mix(c, vec3(0.9), 0.6);
    float sx = hash(vec2(fr, 1.0)); if (hash(vec2(fr, 2.0)) < uDust * 0.7 && abs(vUv.x - sx + sin(vUv.y * 9.0 + fr) * 0.002) < 0.0007) c = mix(c, vec3(0.85), 0.55);
  }
  if (uGrain > 0.0) { vec2 gp = floor(gl_FragCoord.xy / max(uGrainS, 0.5)); float fr = floor(t * 24.0); vec3 n = vec3(hash(gp + fr), hash(gp + fr + 3.1), hash(gp + fr + 7.7)) - 0.5; n = mix(vec3(n.x), n, uGrainC); float l = lum(c); c += n * uGrain * 0.35 * (0.35 + 4.0 * l * (1.0 - l)); }
  if (uAB > 0.5) { if (vUv.x < uABpos) c = srgb(texture2D(tOrig, vUv).rgb); if (abs(vUv.x - uABpos) < 1.0 / uRes.x) c = vec3(1.0); }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/* Farben: Bildraum-Farben (Tinte, Papier, Paletten …) roh aus dem Hex-Wert, Farben vor dem Tonemapping linear */
const raw = (hex, v) => { const n = parseInt(String(hex || "#000000").replace("#", ""), 16) || 0; return (v || new THREE.Vector3()).set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const linC = new THREE.Color();
const linV = (hex, v) => { linC.set(hex || "#000000"); return (v || new THREE.Vector3()).set(linC.r, linC.g, linC.b); };
const BWF = { neutral: [0.2126, 0.7152, 0.0722], rot: [0.75, 0.25, 0.0], orange: [0.55, 0.4, 0.05], gelb: [0.45, 0.5, 0.05], gruen: [0.2, 0.7, 0.1], blau: [0.1, 0.25, 0.65] };
/* v0.75: Lebt das Bild? 4 × 4 Punkte mit je 4 Proben: r = hellste Stelle vor dem Look, g = hellste Stelle der gezeichneten Welt, b = Anteil kaputter Werte (NaN) */
const LEBT = `uniform sampler2D tRoh; void main() { vec3 o = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 u = vUv + (vec2(i == 1 || i == 3 ? 1.0 : -1.0, i > 1 ? 1.0 : -1.0)) * 0.06; vec3 a = texture2D(tIn, u).rgb, b = texture2D(tRoh, u).rgb; float x = a.r + a.g + a.b, y = b.r + b.g + b.b; if (!(x < 1e6)) { o.b += 0.25; x = 0.0; } if (!(y < 1e6)) { o.b += 0.25; y = 0.0; } o.r = max(o.r, x); o.g = max(o.g, y); } gl_FragColor = vec4(o, 1.0); }`;
const rt = (w, h, o) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), Object.assign({ type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, o || {}));

export class StylePost {
  constructor() {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.CU = { tDep: { value: null }, uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uFar: { value: 1e4 }, uRayX: { value: new THREE.Vector3() }, uRayY: { value: new THREE.Vector3() }, uRayZ: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uLy: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } };
    /* Wolken: gemeinsame Werte der Durchgänge (v0.39.1) */
    this.WU = { uReg: GB_U, uCl: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uClS: { value: new THREE.Vector4(0, 1, 0, 1) }, uClC: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, uCx: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uClQ: { value: new THREE.Vector4() }, uClSC: { value: new THREE.Vector3(1, 1, 1) }, tCl: { value: null }, tClS: { value: null }, uClR: { value: new THREE.Vector2(1, 1) }, uClAn: { value: 0 }, uHf: { value: 0 }, uHfH: { value: 0 }, uHfFall: { value: 1 }, uHfN: { value: new THREE.Vector4() }, uHfP: { value: new THREE.Vector4() }, uHfO: { value: new THREE.Vector4() } };
    this.VU = { uVWf: { value: 0.55 }, uVol: { value: 0 }, uVNah: { value: 400 }, uVSi: { value: 0.015 }, uVWy: { value: 0 }, tVol: { value: null }, tSch: { value: null }, tInfo: { value: null }, uVolR: { value: new THREE.Vector2(1, 1) }, uSchM: { value: new THREE.Vector4(0, 0, 1, 0) }, uSchP: { value: new THREE.Vector4() }, uVolF: { value: new THREE.Vector4(1, 1, 1, 1) }, uSchF: { value: new THREE.Vector3(1, 1, 1) }, uVLs: { value: new THREE.Vector3(0, 1, 0) } };
    this.mats = {}; this.fehler = []; this.size = [0, 0]; this.prevVP = new THREE.Matrix4(); this.hasPrev = false; this.gArr = new Array(NV * 4).fill(0).map(() => new THREE.Vector4());
  }
  mat(id, fs, own) {
    if (this.mats[id]) return this.mats[id];
    const U = Object.assign({ tIn: { value: null } }, this.CU, own || {});
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: HEAD + fs, uniforms: U, depthTest: false, depthWrite: false });
    return (this.mats[id] = m);
  }
  artMat(id) {
    const A = ART[id], own = { uAmt: { value: new THREE.Vector4() } };
    Object.keys(A[1]).forEach((k) => { const d = A[1][k]; own[k] = { value: d === "v3" ? new THREE.Vector3() : d === "pal" ? new Array(16).fill(0).map(() => new THREE.Vector3()) : d }; });
    return this.mat("art_" + id, A[0] + ARTMAIN, own);
  }
  resize(w, h) {
    if (this.size[0] === w && this.size[1] === h && this.msaa === this.ms()) return; this.size = [w, h]; this.msaa = this.ms();
    [this.sRT, this.A, this.B].forEach((x) => { if (x) { x.dispose(); if (x.depthTexture) x.depthTexture.dispose(); } });
    Object.keys(this.q || {}).forEach((k) => this.q[k].dispose()); this.q = {}; this.wAlt = null;
    this.sRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
    this.A = rt(w, h); this.B = rt(w, h); if (this.C) { this.C.dispose(); this.C = null; }
  }
  ms() { return this.msNot == null ? GQ.msaa : Math.min(GQ.msaa, this.msNot); }   /* msNot: kleinere Kantenglättung als Notlösung (style.js: heilen) */
  /* Wolken und Wolkenschatten in halber Auflösung zeichnen und glätten → WU.tCl, WU.tClS */
  wolken(r, mit) {
    const W = this.WU, w = Math.ceil(this.size[0] / 2), h = Math.ceil(this.size[1] / 2), z = (k) => { if (!this.q[k]) this.q[k] = rt(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: k[2] === "s" ? THREE.FloatType : THREE.HalfFloatType }); return this.q[k]; };
    W.uClR.value.set(w, h); this.pass(r, this.mat("wschatt", WSCHATT, W), z("wos1")); if (mit || this.wAlt !== mit) this.pass(r, this.mat("wolken", WOLKEN, W), z("wow1"));
    const m = this.mat("wblur", WBLUR, { tCl: { value: null }, tClS: { value: null }, uClR: W.uClR, uTeil: { value: 0 } }), U = m.uniforms; U.tCl.value = z("wow1").texture; U.tClS.value = z("wos1").texture;
    if (mit || this.wAlt !== mit) { U.uTeil.value = 0; this.pass(r, m, z("wow2")); } this.wAlt = mit; U.uTeil.value = 1; this.pass(r, m, z("wos2")); W.tCl.value = z("wow2").texture; W.tClS.value = z("wos2").texture; r.setRenderTarget(null);
  }
  quart(k) { if (!this.q[k]) this.q[k] = rt(Math.ceil(this.size[0] / 4), Math.ceil(this.size[1] / 4)); return this.q[k]; }
  pass(r, m, target) { this.quad.material = m; r.setRenderTarget(target); r.render(this.scene, this.cam); }
  /* Ein Schritt mit Ein- und Ausgabe; wechselt zwischen A und B */
  step(r, m, src) { const dst = src === this.A.texture ? this.B : this.A; m.uniforms.tIn.value = src; this.pass(r, m, dst); return this.pruefen(r, m, src, dst) ? dst.texture : src; }
  /* v0.73.2: Wächter. Läuft ein Shader auf dieser Grafikkarte nicht (nicht übersetzbar) oder liefert er nur Schwarz, obwohl das Bild davor hell ist, bleibt der Effekt weg, statt alles schwarz zu machen.
     Geprüft wird die Übersetzung einmal, das Bild an fünf Punkten nur beim 3., 40. und 400. Mal (Zurücklesen kostet Zeit). „fehler“ sammelt, was ausgelassen wurde */
  pruefen(r, m, src, dst) {
    const W = m.userData; if (W.aus) return false; if (r._trocken) return true; W.n = (W.n || 0) + 1; let warum = "";
    if (!W.ok) { const p = r.properties.get(m).currentProgram; if (p) { p.getUniforms(); W.ok = true; const d = p.diagnostics; if (d && d.runnable === false) warum = "nicht übersetzbar: " + ((d.fragmentShader && d.fragmentShader.log) || d.programLog || ""); } }
    if (!warum && (W.n === 3 || W.n === 40 || W.n === 400)) { const q = [this.sRT, this.A, this.B].find((t) => t && t.texture === src); if (q && this.hell(r, q) > 0.6 && this.hell(r, dst) === 0) warum = "liefert nur Schwarz"; }
    if (!warum) return true; W.aus = true; const n = Object.keys(this.mats).find((k) => this.mats[k] === m) || "?"; this.fehler.push(n + " " + warum); console.warn("Grafik-Effekt ausgelassen: " + n + " " + warum); if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ef-grafik", { detail: n + " (" + warum.slice(0, 60) + ")" })); return false;
  }
  /* v0.75: Bei manchen Grafikkarten war das Bild nach dem Laden schwarz (nur Wolken und Dunst zu sehen), bis man die Grafikstufe einmal umstellte. Dieser Wächter sieht nach, ob die Welt am Tag überhaupt
     Farbe hat, und meldet sonst in „kaputt“, was fehlt: S = die Welt selbst, P = die Spiegelung danach, N = ungültige Werte. Das Zurücklesen läuft nebenher und kostet fast nichts. Heilen: style.js */
  lebt(r, cur, jetzt) {
    if (r._trocken) return; const t = performance.now(), W = this.wa || (this.wa = { t: 0, n: 0, b: new Float32Array(64), schlecht: 0 }); if (!jetzt && (W.wart || t < W.t)) return;
    if (!W.rt) W.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const m = this.mat("lebt", LEBT, { tRoh: { value: null } }); m.uniforms.tIn.value = cur; m.uniforms.tRoh.value = this.sRT.texture; this.pass(r, m, W.rt);
    const tag = this.tagK == null || this.tagK > 0.6, b = jetzt ? new Float32Array(64) : W.b, urteil = () => { let x = 0, y = 0, n = 0; for (let i = 0; i < 16; i++) { x = Math.max(x, b[i * 4]); y = Math.max(y, b[i * 4 + 1]); n += b[i * 4 + 2]; } const k = n > 6 ? "N" : !tag ? "" : y < 0.006 ? "S" : x < 0.006 ? "P" : ""; W.werte = [+x.toFixed(4), +y.toFixed(4), +n.toFixed(2)]; W.schlecht = k ? W.schlecht + 1 : 0; if (k && (jetzt || W.schlecht > 1)) this.kaputt = k; W.n++; if (!k && W.n > 60) this.heilN = 0; };
    if (jetzt) { r.readRenderTargetPixels(W.rt, 0, 0, 4, 4, b); urteil(); return; } W.t = t + (W.n < 60 || W.schlecht ? 400 : 3000); if (!r.readRenderTargetPixelsAsync) return; W.wart = true;
    const gl = r.getContext(), V = r.readRenderTargetPixelsAsync(W.rt, 0, 0, 4, 4, b); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); V.then(() => { W.wart = false; urteil(); }, () => { W.wart = false; });
  }
  /* alle Bildspeicher wegwerfen und neu anlegen (dasselbe, was beim Umstellen der Grafikstufe passiert) */
  frisch() {
    [this.sRT, this.A, this.B].forEach((x) => { if (x) { if (x.depthTexture) x.depthTexture.dispose(); x.dispose(); } }); this.sRT = this.A = this.B = null; if (this.C) { this.C.dispose(); this.C = null; }
    Object.keys(this.q || {}).forEach((k) => this.q[k].dispose()); this.q = {}; this.wAlt = null; this.size = [0, 0]; this.hasPrev = false; if (this.sp) this.sp.weg(); if (this.w3) this.w3.frisch(); if (this.wa) { this.wa.schlecht = 0; this.wa.n = 0; this.wa.t = 0; } this.kaputt = "";
  }
  hell(r, t) { const b = this.pxb || (this.pxb = new Uint16Array(4)); let s = 0; [[0.5, 0.9], [0.15, 0.7], [0.85, 0.7], [0.3, 0.3], [0.7, 0.15]].forEach((p) => { b.fill(0); r.readRenderTargetPixels(t, Math.floor(p[0] * t.width), Math.floor(p[1] * t.height), 1, 1, b); for (let i = 0; i < 3; i++) s += THREE.DataUtils.fromHalfFloat(b[i]); }); return isFinite(s) ? s : 1; }
  down(r, src, sw, sh, dst, th) { const m = this.mat("down", DOWN, { tSrc: { value: null }, uTx: { value: new THREE.Vector2() }, uTh: { value: -1 } }); m.uniforms.tSrc.value = src; m.uniforms.uTx.value.set(1 / sw, 1 / sh); m.uniforms.uTh.value = th; this.pass(r, m, dst); }
  bpass(r, src, dst, dx, dy) { const m = this.mat("blur", BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }); m.uniforms.tSrc.value = src.texture; m.uniforms.uDir.value.set(dx / src.width, dy / src.height); this.pass(r, m, dst); }
  /* Leuchten aus einer verkleinerten Kopie: th = Schwelle (−1 = ohne), s = Schrittweite, horiz = nur waagerecht (Streifen) */
  glow(r, src, key, th, s, horiz, iters) {
    const a = this.quart(key), b = this.quart(key + "b"); this.down(r, src, this.size[0], this.size[1], a, th);
    for (let i = 0; i < iters; i++) { const k = s * Math.pow(2.2, i); this.bpass(r, a, b, k, 0); if (horiz) this.bpass(r, b, a, k * 1.6, 0); else this.bpass(r, b, a, 0, k); }
    return a.texture;
  }
  render(r, scene, camera, S, ctx, time) {
    const sz = r.getDrawingBufferSize(new THREE.Vector2()), w = sz.x, h = sz.y; this.resize(w, h);
    const CU = this.CU, C = S.cam, RE = S.retro, P = S.pre;
    camera.updateMatrixWorld(); const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.hasPrev) { this.prevVP.copy(vp); this.hasPrev = true; }
    const sp = this.spiegelVor(r, scene, camera); this.VU.uVWf.value = sp ? 0.92 : 0.55;
    r.setRenderTarget(this.sRT); r.render(scene, camera); r.setRenderTarget(null); if (sp) sp.W.uSp.value = 0;
    CU.tDep.value = this.sRT.depthTexture; CU.uRes.value.set(w, h); CU.uTime.value = time; CU.uFar.value = camera.far * 0.98; { const M = camera.matrixWorld.elements, P = camera.projectionMatrix.elements, tx = 1 / P[0], ty = 1 / P[5], ox = P[8] * tx, oy = P[9] * ty, a = camera.near, b = camera.far; CU.uRayX.value.set(M[0], M[1], M[2]).multiplyScalar(tx); CU.uRayY.value.set(M[4], M[5], M[6]).multiplyScalar(ty); CU.uRayZ.value.set(-M[8] + M[0] * ox + M[4] * oy, -M[9] + M[1] * ox + M[5] * oy, -M[10] + M[2] * ox + M[6] * oy); CU.uNF.value.set(a * b, b, b - a); } CU.uCam.value.copy(camera.position);
    S.L.forEach((L, i) => { CU.uLy.value[i].set(+L.from || 0, L.mode !== "hoehe" && +L.to >= 127999 ? 1e9 : +L.to || 0, Math.max(0.01, +L.soft || 0), i > 0 && L.on ? (L.mode === "hoehe" ? 2 : 1) : 0); });
    let cur = this.sRT.texture;
    // Bewegungsunschärfe
    if (C.mb > 0) { const m = this.mat("mb", MB, { uPrevVP: { value: new THREE.Matrix4() }, uMB: { value: 0 } }); m.uniforms.uPrevVP.value.copy(this.prevVP); m.uniforms.uMB.value = C.mb / 100 * 1.5; cur = this.step(r, m, cur); }
    // Schärfentiefe
    if (C.dof) {
      const m = this.mat("dof", DOF, { uFocus: { value: 10 }, uK: { value: 0 }, uMax: { value: 10 }, uStep: { value: 1 }, uShape: { value: 0 } }), U = m.uniforms;
      const f = (C.dofMM || 50) / 1000, s = Math.max(f * 1.5, C.dofAuto && ctx && ctx.fokus ? ctx.fokus : C.dofFocus || 10), N = Math.max(0.7, C.dofF || 2.8);
      U.uFocus.value = s; U.uK.value = (f * f / (N * (s - f))) / 0.024 * h / 2; U.uMax.value = Math.max(1, h * 0.03); U.uStep.value = Math.max(0.5, U.uMax.value * U.uMax.value / 260);
      U.uShape.value = C.bokeh === "sechseck" ? 1 : C.bokeh === "anamorph" ? 2 : 0; cur = this.step(r, m, cur);
    }
    // Atmosphäre + Farbe (je Layer)
    {
      const m = this.mat("grade", GRADE, { ...this.VU, uG: { value: this.gArr }, uHf: this.WU.uHf, uHfH: this.WU.uHfH, uHfFall: this.WU.uHfFall, uHfN: this.WU.uHfN, uHfP: this.WU.uHfP, uHfO: this.WU.uHfO, tCl: this.WU.tCl, tClS: this.WU.tClS, uClR: this.WU.uClR, uClAn: this.WU.uClAn, uAer: { value: 0 }, uAerD: { value: 1 }, uTm: { value: 0 }, uHfCol: { value: new THREE.Vector3() }, uAerCol: { value: new THREE.Vector3() } }), U = m.uniforms;
      S.L.forEach((L, i) => this.packLayer(L, i));
      let wolkenAn = false; U.uHf.value = P.hfog / 100; U.uHfH.value = P.hfogH; U.uHfFall.value = P.hfogFall; linV(P.hfogCol, U.uHfCol.value); const tg = this.tagK == null ? 1 : this.tagK, nl = 0.07 + 0.93 * tg; U.uHfCol.value.multiplyScalar(nl);   /* v0.40.1: Nacht */
      {
        /* v0.32: Wolkenschichten 1 und 2. Zug und Wandel laufen wie beim Höhennebel über die echte Zeit */
        const Z = this._cw || (this._cw = { t: null, dr: [0, 0], ev: [0, 0] }), dt = Z.t == null ? 0 : Math.min(0.25, Math.max(0, time - Z.t)); Z.t = time;
        const W = this.WU, sun = this.sunDir || new THREE.Vector3(0, 1, 0), nz = (v, lo, hi) => Math.max(lo, Math.min(hi, +v || 0));
        let an = false; for (let li = 0; li < 2; li++) {
          const k = "c" + (li + 1), on = !!P[k + "On"], b = li * 5, V = W.uCl.value; an = an || on;
          if (on) { Z.dr[li] += nz(P[k + "Spd"], 0, 1000) * dt; Z.ev[li] += nz(P[k + "Evo"], 0, 100) / 100 * 0.05 * dt; }
          const sz = Math.max(100, +P[k + "Size"] || 5000), str = Math.max(0.25, (+P[k + "Str"] || 100) / 100), a = (+P[k + "Dir"] || 0) * Math.PI / 180, sd = +P[k + "Seed"] || 0;
          V[b].set(+P[k + "H"] || 0, Math.max(10, +P[k + "T"] || 500), nz(P[k + "Dens"], 0, 100) / 100 * 0.012, nz(P[k + "Edge"], 0, 100) / 100);
          V[b + 1].set(nz(P[k + "Cov"], 0, 100) / 100, nz(P[k + "Soft"], 0, 100) / 100, nz(P[k + "Bulge"], 0, 100) / 100, nz(P[k + "Shade"], 0, 100) / 100);
          V[b + 2].set(Math.sin(a), Math.cos(a), 1 / sz, str);
          V[b + 3].set(-Z.dr[li] / (sz * str) + sd * 17.13, sd * 7.31, Z.ev[li] + sd * 3.7, Math.max(1, Math.min(4, Math.round(+P[k + "Oct"] || 3))));
          V[b + 4].set(Math.max(1000, +P[k + "Fade"] || 60000), nz(P[k + "Silver"], 0, 100) / 100, on ? 1 : 0, 0);
          linV(P[k + "Col"], W.uClC.value[li * 2]); linV(P[k + "ColB"], W.uClC.value[li * 2 + 1]);
          W.uCx.value[li * 2].set(nz(P[k + "Shd"], 0, 100) / 100, nz(P[k + "Self"], 0, 100) / 100, nz(P[k + "Pow"], 0, 100) / 100, nz(P[k + "SunC"], 0, 100) / 100);
          W.uCx.value[li * 2 + 1].set(nz(P[k + "Amb"], 0, 100) / 100, 0.15 + 0.55 * nz(P[k + "Silver"], 0, 100) / 100, nz(P[k + "Struct"], 0, 100) / 100, 0);
        }
        W.uClS.value.set(sun.x, sun.y, sun.z, 0.07 + (Math.max(0.12, Math.min(1, sun.y * 3 + 0.25)) - 0.07) * tg);   /* v0.40.1: nachts nur Mondlicht (vorher zählte der Mond wie die Sonne) */
        {   /* v0.33: Qualität des Wolkenlichts (0 aus = Aussehen wie v0.32) und Sonnenfarbe nach Sonnenhöhe (rötlich bei tiefer Sonne) */
          const q = Math.max(0, Math.min(2, Math.round(Math.min(+P.cQual || 0, GQ.wAlt)))), t = Math.max(0, Math.min(1, (sun.y - 0.04) / 0.41)), w = t * t * (3 - 2 * t);
          W.uClQ.value.set(q, [0, 3, 5][q], [0, 2, 4][q], [12, 18, 28][q]);   /* Lichtproben, Schattenproben, Proben je Sichtstrahl (mal 16 durch das Mittel) */
          W.uClSC.value.set(1, 0.36 + (0.93 - 0.36) * w, 0.14 + (0.85 - 0.14) * w); if (tg < 1) { const v = W.uClSC.value, n = 1 - tg; v.set(v.x + (0.62 - v.x) * n, v.y + (0.76 - v.y) * n, v.z + (1 - v.z) * n); }
        }
        wolkenAn = an;
      }
      {
        /* v0.31: Muster des Höhennebels. Versatz in Rauschkoordinaten, Zug und Wandel laufen über die echte Zeit weiter (nicht über die Bildrate) */
        const H = this._hf || (this._hf = { t: null, drift: 0, evo: 0 }), dt = H.t == null ? 0 : Math.min(0.25, Math.max(0, time - H.t)); H.t = time;
        const aktiv = P.hfog > 0 && (P.hfogN > 0 || P.hfogWave > 0);
        if (aktiv) { H.drift += (+P.hfogSpd || 0) * dt; H.evo += (+P.hfogEvo || 0) / 100 * 0.05 * dt; }
        const sz = Math.max(50, +P.hfogSize || 4000), str = Math.max(0.25, (+P.hfogStr || 100) / 100), a = (+P.hfogDir || 0) * Math.PI / 180, sd = +P.hfogSeed || 0;
        U.uHfN.value.set(Math.max(0, Math.min(1, P.hfogN / 100)), Math.max(0, Math.min(1, P.hfogCov / 100)), Math.max(0, Math.min(1, P.hfogSoft / 100)), Math.max(0, +P.hfogWave || 0));
        U.uHfP.value.set(Math.sin(a), Math.cos(a), 1 / sz, str);
        U.uHfO.value.set(-H.drift / (sz * str) + sd * 17.13, sd * 7.31, H.evo + sd * 3.7, Math.max(1, Math.min(4, Math.round(+P.hfogOct || 3))));
      }
      /* v0.70: volumetrische Wolken statt der alten Schichten (Grafikstufe mittel und hoch) */
      const V3 = this.vol3; this.VU.uVol.value = 0; if (V3) { const roh = V3.roh;
        wolkenAn = false; this.WU.uCl.value[4].z = this.WU.uCl.value[9].z = 0; if (roh.menge >= 3 || +V3.P.sMenge > 0) {
          if (!this.w3) this.w3 = new Wolken3D(); const p = V3.P || WK_STD, A = this.w3.zeichne(r, CU, camera, this.size, roh, p, V3.licht, V3.stufe), X = this.VU; X.uVol.value = 1; X.tVol.value = A.tex; X.tSch.value = A.sch; X.tInfo.value = A.info; X.uVolR.value.set(A.w, A.h); X.uSchM.value.copy(A.sm); X.uVWy.value = V3.licht.wasser || 0; X.uVSi.value = 3 / p.sicht;
          X.uSchP.value.set(p.bschatten / 100 * (0.25 + 0.75 * tg), this.w3.basis, this.w3.dicke, 0); raw(p.bfarbe, X.uSchF.value); X.uVLs.value.copy(this.w3.U.uLs.value); X.uVolF.value.set(p.hell / 100, p.kontrast / 100, p.satt / 100, p.look / 100);
        }
      } else if (this.w3) this.w3.vergessen();
      { const nb = P.hfog > 0 && (P.hfogN > 0 || P.hfogWave > 0.5), an = wolkenAn || nb; this.WU.uClAn.value = an ? 1 : 0; if (an) this.wolken(r, wolkenAn); }
      U.uAer.value = P.aerial / 100; U.uAerD.value = P.aerialDist; linV(P.aerialCol, U.uAerCol.value); U.uAerCol.value.multiplyScalar(nl);
      U.uTm.value = { keine: 0, aces: 1, filmic: 2, agx: 3, reinhard: 4 }[S.grade.tm] || 0;
      if (sp) cur = this.spiegeln(r, camera, sp, cur, U);
      this.lebt(r, cur, this.pruefJetzt);
      cur = this.step(r, m, cur);
      if (this.VU.uVol.value > 0.5 && this.VU.uVolF.value.w > 0.005 && GQ.look) { if (!this.C) this.C = rt(w, h); const k = cur === this.A.texture ? "A" : "B", T = this[k]; this[k] = this.C; this.C = T; }   /* dieses Bild aufheben: in C bleibt es für WMIX stehen, A oder B bekommt dafür den dritten Speicher */
      else if (this.C) { this.C.dispose(); this.C = null; }
    }
    if (C.tilt > 0) { const m = this.mat("tilt", TILT, { uTilt: { value: 0 }, uTPos: { value: 0.5 }, uTW: { value: 0.25 }, uTAng: { value: 0 }, uTSat: { value: 0 } }), U = m.uniforms; U.uTilt.value = C.tilt / 100; U.uTPos.value = C.tiltPos / 100; U.uTW.value = C.tiltW / 100; U.uTAng.value = C.tiltAng * Math.PI / 180; U.uTSat.value = C.tiltSat / 100; cur = this.step(r, m, cur); }
    // Art-Styles in der gewählten Reihenfolge
    if (GQ.look) S.art.order.forEach((id) => {
      if (!ART[id]) return;
      const amt = S.L.map((L, i) => (i === 0 || L.on ? (+(L.amt && L.amt[id]) || 0) / 100 : 0));
      if (!amt.some((a) => a > 0)) return;
      const m = this.artMat(id); m.uniforms.uAmt.value.set(amt[0], amt[1], amt[2], amt[3]);
      this.artUniforms(id, m.uniforms, S.art.p[id] || {}); cur = this.step(r, m, cur);
    });
    if (this.VU.uVol.value > 0.5 && this.VU.uVolF.value.w < 0.995) { const m = this.mat("wmix", WMIX, { ...this.VU, tGr: { value: null }, uGr: { value: 0 } }); m.uniforms.uGr.value = this.C ? 1 : 0; m.uniforms.tGr.value = this.C ? this.C.texture : null; cur = this.step(r, m, cur); }   /* v0.70 */
    // Linse
    const F = this.mat("final", FINAL, {
      tOrig: { value: null }, tBloom: { value: null }, tHal: { value: null }, tStreak: { value: null }, tDiff: { value: null }, uVigCol: { value: new THREE.Vector3() }, uHalCol: { value: new THREE.Vector3() }, uStreakCol: { value: new THREE.Vector3() },
      ...Object.fromEntries(["uBloom", "uHal", "uStreak", "uDiff", "uCA", "uDist", "uFish", "uVig", "uVigW", "uGrain", "uGrainS", "uGrainC", "uDust", "uWeave", "uFlick", "uVhs", "uVhsShift", "uVhsNoise", "uVhsTrack", "uCrt", "uCrtCurve", "uCrtScan", "uCrtMask", "uInter", "uGlitch", "uGlBlock", "uGlRate", "uNight", "uThermal", "uIR", "uAB", "uABpos"].map((k) => [k, { value: 0 }]))
    }), U = F.uniforms, blk = this.quart("leer");
    U.tBloom.value = C.bloom > 0 ? this.glow(r, cur, "bl", C.bloomTh / 100, 0.6 + C.bloomR / 30, false, 3) : blk.texture;
    U.tHal.value = C.hal > 0 ? this.glow(r, cur, "ha", C.halTh / 100, 0.8, false, 2) : blk.texture;
    U.tStreak.value = C.streak > 0 ? this.glow(r, cur, "st", C.bloomTh / 100 * 0.9, 1 + C.streakLen / 20, true, 3) : blk.texture;
    U.tDiff.value = C.diff > 0 ? this.glow(r, cur, "df", -1, 0.8 + C.diffR / 25, false, 2) : blk.texture;
    U.uBloom.value = C.bloom / 100 * 1.4; U.uHal.value = C.hal / 100; U.uStreak.value = C.streak / 100; U.uDiff.value = C.diff / 100;
    raw(C.halCol, U.uHalCol.value); raw(C.streakCol, U.uStreakCol.value); raw(C.vigCol, U.uVigCol.value);
    U.uCA.value = C.ca / 100; U.uDist.value = C.dist / 100; U.uFish.value = C.fish / 100; U.uVig.value = C.vig / 100; U.uVigW.value = C.vigW / 100;
    U.uGrain.value = C.grain / 100; U.uGrainS.value = C.grainSize * h / 1080; U.uGrainC.value = C.grainCol / 100; U.uDust.value = C.dust / 100; U.uWeave.value = C.weave / 100; U.uFlick.value = C.flicker / 100;
    U.uVhs.value = RE.vhs / 100; U.uVhsShift.value = RE.vhsShift / 100; U.uVhsNoise.value = RE.vhsNoise / 100; U.uVhsTrack.value = RE.vhsTrack / 100;
    U.uCrt.value = RE.crt / 100; U.uCrtCurve.value = RE.crtCurve / 100; U.uCrtScan.value = RE.crtScan / 100; U.uCrtMask.value = RE.crtMask / 100; U.uInter.value = RE.inter / 100;
    U.uGlitch.value = RE.glitch / 100; U.uGlBlock.value = RE.glitchBlock / 100; U.uGlRate.value = RE.glitchRate / 100; U.uNight.value = RE.night / 100; U.uThermal.value = RE.thermal / 100; U.uIR.value = RE.ir / 100;
    U.uAB.value = S.ab && S.ab.on ? 1 : 0; U.uABpos.value = (S.ab && S.ab.pos || 50) / 100; U.tOrig.value = this.sRT.texture;
    U.tIn.value = cur; this.pass(r, F, null); r.setRenderTarget(null);
    this.prevVP.copy(vp);
  }
  /* Spiegelung im Wasser (v0.71). this.spE = { Q: Einstellungen (SP_STD), wasser: Wasser-Objekt, welt } oder null, gesetzt von style.js */
  spiegelVor(r, scene, camera) { if (this.mats.spiegeln && this.mats.spiegeln.userData.aus) return null;   /* läuft auf dieser Grafikkarte nicht: Wasser wie ohne Spiegelung (v0.73.2) */
    const E = this.spE, w = E && E.wasser; if (w) w.spiegel = null; if (!E || !E.Q.an || !w.mesh.visible) { if (this.sp && !(E && E.Q.an)) this.sp.weg(); return null; }
    const wy = w.mesh.position.y; if (camera.position.y <= wy + 0.05) return null; const S = this.sp || (this.sp = new Spiegel()); w.spiegel = S; if (!S.wasserDa(r)) { S.gut = false; return null; }
    if (E.Q.was >= 1) S.landschaft(r, scene, camera, E.Q, wy, this.size, E.welt); else S.weg();
    const W = w.mat.uniforms; W.uSp.value = Math.max(0.01, E.Q.staerke / 100); return { S: S, Q: E.Q, W: W, wy: wy };
  }
  spiegeln(r, camera, sp, cur, G) {
    const S = sp.S, Q = sp.Q, W = sp.W, V3 = this.vol3, wo = this.VU.uVol.value > 0.5 && Q.wolken > 0, m = this.mat("spiegeln", VOLUMEN + SPIEGELN, { ...this.VU, uWv: W.uWv, uWv2: W.uWv2, uT: W.uT, uZen: W.uZen, uHor: W.uHor, tRoh: { value: null }, tLand: { value: null }, tLandT: { value: null }, tWolk: { value: null }, uLVP: { value: S.VP }, uWVP: { value: S.WVP }, uSpA: { value: new THREE.Vector4() }, uSpB: { value: new THREE.Vector4() }, uSpN: { value: new THREE.Vector4() }, uAerC: G.uAerCol, uAerP: { value: new THREE.Vector2() }, uSpPix: { value: 0 } }), U = m.uniforms;
    U.tWolk.value = wo ? this.w3.spiegel(r, camera, this.size, Q, sp.wy, V3.P || WK_STD, S.WVP) : null; U.tRoh.value = this.sRT.texture; const la = S.gut && S.rt; U.tLand.value = la ? S.rt.texture : null; U.tLandT.value = la ? S.rt.depthTexture : null;
    U.uSpA.value.set(sp.wy, Q.welle / 100, Q.weich / 35, Math.round(Q.proben)); U.uSpB.value.set(la ? 1 : 0, wo ? 1 : 0, 0, la ? S.rt.height : 1); if (la) U.uSpN.value.set(S.N[0], S.N[1], S.N[2], 0); U.uAerP.value.set(G.uAer.value, G.uAerD.value); U.uSpPix.value = 2 * this.CU.uRayY.value.length() / this.size[1];
    return this.step(r, m, cur);
  }
  packLayer(L, i) {
    const G = this.gArr, o = i * NV, v = (k) => G[o + k], p = (x) => (+x || 0) / 100, T = new THREE.Vector3();
    const tint = (hex) => { raw(hex, T); const l = 0.2126 * T.x + 0.7152 * T.y + 0.0722 * T.z; return [T.x - l, T.y - l, T.z - l]; };
    v(0).set(+L.exp || 0, p(L.con), p(L.hi), p(L.sh)); v(1).set(p(L.wh), p(L.bl), p(L.tmp), p(L.tint)); v(2).set((+L.hue || 0) * Math.PI / 180, p(L.sat), p(L.vib), p(L.sharp));
    for (let k = 0; k < 6; k++) v(3 + k).set(p(L.hsl[k * 4]), p(L.hsl[k * 4 + 1]), p(L.hsl[k * 4 + 2]), p(L.hsl[k * 4 + 3]));
    v(9).set(p(L.split), p(L.splitB), p(L.haze), p(L.sepia));
    raw(L.splitT, T); v(10).set(T.x, T.y, T.z, p(L.bw)); raw(L.splitL, T); v(11).set(T.x, T.y, T.z, p(L.duo)); linV(L.hazeCol, T); v(12).set(T.x, T.y, T.z, +L.duoMode || 2);
    let q = tint(L.liftCol); v(13).set(q[0], q[1], q[2], p(L.lift)); q = tint(L.gamCol); v(14).set(q[0], q[1], q[2], p(L.gam)); q = tint(L.gainCol); v(15).set(q[0], q[1], q[2], p(L.gain));
    [L.cM, L.cR, L.cG, L.cB].forEach((c, k) => v(16 + k).set(p(c[0]), p(c[1]), p(c[2]), 0));
    const bw = BWF[L.bwF] || BWF.neutral; v(20).set(bw[0], bw[1], bw[2], 0);
    raw(L.duoA, T); v(21).set(T.x, T.y, T.z, 0); raw(L.duoB, T); v(22).set(T.x, T.y, T.z, 0); raw(L.duoC, T); v(23).set(T.x, T.y, T.z, 0);
  }
  artUniforms(id, U, a) {
    const n = (x, d) => (isFinite(+x) ? +x : d);
    switch (id) {
      case "pixel": U.uSize.value = Math.max(1, n(a.size, 6)); break;
      case "poster": U.uLevels.value = Math.max(2, n(a.levels, 6)); U.uGamma.value = Math.max(0.2, n(a.gamma, 100) / 100); break;
      case "dither": U.uMode.value = a.mode === "bayer8" ? 1 : a.mode === "1bit" ? 2 : 0; U.uScale.value = n(a.scale, 2); U.uLevels.value = n(a.levels, 4); U.uMono.value = a.mono ? 1 : 0; raw(a.ink, U.uInk.value); raw(a.paper, U.uPaper.value); break;
      case "palette": { const cols = (a.cols || []).slice(0, 16); cols.forEach((c, i) => raw(c, U.uPal.value[i])); U.uN.value = Math.max(1, cols.length); U.uDith.value = n(a.dither, 30) / 100; break; }
      case "oil": U.uR.value = n(a.radius, 4); U.uSharp.value = n(a.sharp, 50) / 100; break;
      case "paint": U.uSize.value = n(a.size, 8); U.uLen.value = n(a.len, 60) / 100; U.uFlow.value = n(a.flow, 60) / 100; U.uAng.value = n(a.angle, 30) * Math.PI / 180; U.uTexS.value = n(a.tex, 40) / 100; break;
      case "water": U.uBleed.value = n(a.bleed, 40) / 100; U.uEdge.value = n(a.edge, 50) / 100; U.uPig.value = n(a.pigment, 40) / 100; U.uPap.value = n(a.paper, 50) / 100; U.uWash.value = n(a.wash, 30) / 100; break;
      case "comic": U.uLevels.value = Math.max(2, n(a.levels, 4)); U.uDots.value = n(a.dots, 40) / 100; U.uDotSize.value = n(a.dotSize, 6); U.uLine.value = n(a.line, 60) / 100; U.uThick.value = n(a.thick, 1.5); raw(a.ink, U.uInk.value); break;
      case "outline": U.uThick.value = n(a.thick, 1.5); U.uDepth.value = n(a.depth, 50) / 100; U.uNorm.value = n(a.normal, 50) / 100; U.uLumE.value = n(a.lum, 0) / 100; U.uFadeA.value = n(a.fadeA, 2000); U.uFadeB.value = n(a.fadeB, 8000); raw(a.col, U.uCol.value); break;
      case "hatch": U.uSp.value = Math.max(2, n(a.spacing, 6)); U.uAng.value = n(a.angle, 45) * Math.PI / 180; U.uColor.value = n(a.color, 30) / 100; raw(a.ink, U.uInk.value); raw(a.paper, U.uPaper.value); break;
      case "charcoal": U.uMode.value = a.mode === "kreide" ? 1 : 0; U.uGrain.value = n(a.grain, 50) / 100; U.uSmudge.value = n(a.smudge, 50) / 100; raw(a.paper, U.uPaper.value); break;
      case "woodcut": U.uLines.value = Math.max(2, n(a.lines, 6)); U.uThresh.value = n(a.thresh, 50) / 100; U.uGrain.value = n(a.grain, 50) / 100; raw(a.ink, U.uInk.value); raw(a.paper, U.uPaper.value); break;
      case "halftone": U.uSize.value = Math.max(2, n(a.size, 6)); U.uAngle.value = n(a.angle, 15) * Math.PI / 180; raw(a.paper, U.uPaper.value); break;
      case "point": U.uSize.value = Math.max(2, n(a.size, 6)); U.uJit.value = n(a.jitter, 60) / 100; U.uSat.value = n(a.sat, 20) / 100; raw(a.paper, U.uPaper.value); break;
      case "ascii": U.uSize.value = Math.max(4, n(a.size, 10)); U.uColor.value = n(a.color, 50) / 100; raw(a.fg, U.uFg.value); raw(a.bg, U.uBg.value); break;
      case "mosaic": U.uSize.value = Math.max(4, n(a.size, 24)); U.uLead.value = n(a.lead, 30) / 100; U.uGlow.value = n(a.glow, 30) / 100; raw(a.leadCol, U.uLeadCol.value); break;
      case "paper": U.uType.value = a.type === "leinwand" ? 1 : 0; U.uStr.value = n(a.str, 40) / 100; U.uScale.value = n(a.scale, 100) / 100; break;
      case "neon": U.uGlow.value = n(a.glow, 60) / 100; U.uDark.value = n(a.dark, 70) / 100; U.uHueI.value = n(a.hue, 0) / 100; raw(a.col, U.uCol.value); break;
      case "blueprint": U.uGrid.value = Math.max(6, n(a.grid, 40)); U.uEdgeS.value = n(a.edge, 60) / 100; raw(a.bg, U.uBg.value); raw(a.line, U.uLine.value); break;
    }
  }
  dispose() {
    [this.sRT, this.A, this.B].forEach((x) => { if (x) { x.dispose(); if (x.depthTexture) x.depthTexture.dispose(); } });
    if (this.C) this.C.dispose(); if (this.sp) this.sp.dispose(); if (this.w3) this.w3.dispose(); if (this.wa && this.wa.rt) this.wa.rt.dispose(); Object.keys(this.q || {}).forEach((k) => this.q[k].dispose()); Object.keys(this.mats).forEach((k) => this.mats[k].dispose());
  }
}
