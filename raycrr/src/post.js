// ===== post.js · Look / Nachbearbeitung (seit Raycrr v0.19) =====
// Wird im Replay-Editor eingestellt (Noah) und gilt im Spiel, sobald es als Standard eingebaut ist (oder „Im Spiel verwenden“ an ist).
// Ablauf je Bild: Szene (+ Tiefe) in eine Textur → optional Schärfentiefe → verkleinerte Kopien (Klarheit/Struktur, Bloom) → ein Abschluss-Shader:
// Bewegungsunschärfe + chromatische Aberration → Bloom → Belichtung/Weißabgleich → Kontrast, Lichter/Tiefen, Weiß/Schwarz → Klarheit/Struktur
// → Farbton/HSL/Sättigung/Dynamik → Split-Toning → Vignette → Filmkorn → Kinobalken.
import * as THREE from "three";

export const LOOK_NEUTRAL = {
  mbArt: "kamera", mb: 0, mbAuto: true, ca: 0,
  exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, cla: 0, str: 0, tmp: 0, tint: 0, hue: 0, sat: 0, vib: 0,
  hsl: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bloom: 0, bloomS: 70, vig: 0, vigW: 50, korn: 0, kornG: 1.4, split: 0, splitT: "#29647F", splitL: "#C38D74", splitB: 0, kino: 0
};
// Standard-Look = Noahs Export aus dem Replay-Editor (v0.19.1, ersetzt in v0.20 durch seinen zweiten Export vom 06.12.2026, in v0.21.1 durch den dritten vom 07.12.2026). In den Einstellungen „Look-Stärke“ 0–100 % blendet zwischen LOOK_NEUTRAL (0 = Spiel ohne Look) und LOOK_STD (100) über.
// v0.22.2: Noahs Look-Export vom 11.12.2026. Davor (07.12.): ca 14, exp 0.95, con 7, tint -2, hsl[9] -70 / hsl[12] 0, bloom 0, vig 21, korn 32, kornG 0.7, split 45, splitB -35
export const LOOK_STD = {
  mbArt: "radial", mb: 5, mbAuto: true, ca: 21,
  exp: 0.6, con: 14, hi: 5, sh: -3, wh: 5, bl: 31, cla: 3, str: 9, tmp: -11, tint: -1, hue: 1, sat: 4, vib: 41,
  hsl: [0,  0,  0,  0,  0,  0,  -33,  10,  -31,  -87,  12,  23,  -63,  15,  -66,  -6,  28,  12,  0,  0,  0,  0,  0,  0],
  bloom: 2, bloomS: 0, vig: 24, vigW: 70, korn: 50, kornG: 0.5, split: 55, splitT: "#507c75", splitL: "#6685ff", splitB: -44, kino: 0
};
export function lookWerte(o) {
  const L = JSON.parse(JSON.stringify(LOOK_STD)); if (!o) return L;
  Object.keys(LOOK_STD).forEach((k) => { const v = o[k], d = LOOK_STD[k]; if (Array.isArray(d)) { if (Array.isArray(v) && v.length === d.length) L[k] = v.map((x) => +x || 0); } else if (typeof d === typeof v) L[k] = v; });
  return L;
}
// Look-Stärke (seit v0.19.1): Wirkungs-Werte linear zwischen neutral und L; Form-Werte (Glow-Schwelle, Vignetten-Weichheit, Korngröße, Farben, Balance, Stil) bleiben
const FORM = ["mbArt", "mbAuto", "bloomS", "vigW", "kornG", "splitT", "splitL", "splitB"];
export function lookMitStaerke(L, k) {
  k = Math.max(0, Math.min(1, k)); if (k >= 1) return L; const N = LOOK_NEUTRAL, o = {};
  Object.keys(LOOK_STD).forEach((key) => { const v = L[key]; o[key] = FORM.includes(key) ? v : Array.isArray(v) ? v.map((x, i) => N[key][i] + (x - N[key][i]) * k) : N[key] + (v - N[key]) * k; });
  return o;
}
// alles neutral? Dann rechnet die Engine wie bisher ohne Nachbearbeitung
export function lookNeutral(L) { return !L || Object.keys(LOOK_STD).every((k) => k === "mbArt" || k === "mbAuto" || k === "bloomS" || k === "vigW" || k === "kornG" || k === "splitT" || k === "splitL" || k === "splitB" || (Array.isArray(LOOK_STD[k]) ? L[k].every((x) => !x) : !L[k])); }

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const DOWN = "uniform sampler2D tSrc; uniform vec2 uTx; uniform float uTh; varying vec2 vUv;" +
  "void main(){ vec3 c = (texture2D(tSrc, vUv + uTx * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTx * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTx * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTx * vec2(1.0, 1.0)).rgb) * 0.25;" +
  " if (uTh > 0.0) { float l = max(c.r, max(c.g, c.b)); float k = clamp((l - uTh * 0.8) / max(uTh * 0.4, 1e-3), 0.0, 1.0); c *= k * k * max(l - uTh * 0.5, 0.0) / max(l, 1e-4); }" +
  " gl_FragColor = vec4(c, 1.0); }";
const BLUR = "uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;" +
  "void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 0.2270;" +
  " c += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * 0.3162;" +
  " c += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }";
const FINAL = [
  "precision highp float;",
  "uniform sampler2D tCol, tDep, tMid, tBig, tB1, tB2; uniform mat4 uInvVP, uPrevVP; uniform vec3 uCamPos; uniform vec2 uRes;",
  "uniform float uMB, uMBArt, uSpeed, uCarDist, uMBAuto, uCA, uBloom, uHasMid, uHasBloom;",
  "uniform float uExp, uCon, uHi, uSh, uWh, uBl, uCla, uStr, uTmp, uTint, uHue, uSat, uVib; uniform float uHsl[24];",
  "uniform vec3 uSplitT, uSplitL; uniform float uSplit, uSplitB, uVig, uVigW, uGrain, uGrainS, uTime, uKino;",
  "varying vec2 vUv;",
  "float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }",
  "vec3 toGam(vec3 c){ return pow(max(c, 0.0), vec3(1.0 / 2.2)); } vec3 toLin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }",
  "vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x); }",
  "vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }",
  "vec3 setL(vec3 c, float l0, float l1){ return l0 > 1e-4 ? c * (l1 / l0) : vec3(l1); }",
  "vec3 softL(vec3 a, vec3 b){ return mix(2.0 * a * b + a * a * (1.0 - 2.0 * b), 2.0 * a * (1.0 - b) + sqrt(a) * (2.0 * b - 1.0), step(0.5, b)); }",
  "float hash(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }",
  "vec3 fetch(vec2 uv, vec2 ca){ return vec3(texture2D(tCol, uv + ca).r, texture2D(tCol, uv).g, texture2D(tCol, uv - ca).b); }",
  "void main(){",
  "  vec2 uv = vUv;",
  // Bewegungsunschärfe: Kamera (aus der Tiefe zurückgerechnet, wo der Bildpunkt im letzten Bild war) und/oder radial (Tempo)
  "  vec2 v = vec2(0.0);",
  "  if (uMB > 0.0) {",
  "    float d = texture2D(tDep, uv).x; vec4 wp = uInvVP * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); wp /= wp.w;",
  "    float k = uMBAuto > 0.5 ? smoothstep(uCarDist * 1.15, uCarDist * 1.9, length(wp.xyz - uCamPos)) : 1.0;",   // das Auto (nah an der Kamera) bleibt scharf
  "    if (uMBArt < 0.5 || uMBArt > 1.5) { vec4 pp = uPrevVP * vec4(wp.xyz, 1.0); vec2 puv = pp.xy / pp.w * 0.5 + 0.5; v += (uv - puv) * uMB * k; }",
  "    if (uMBArt > 0.5) v += (uv - 0.5) * uSpeed * uMB * 0.09 * k;",
  "    float vl = length(v); if (vl > 0.06) v *= 0.06 / vl;",
  "  }",
  "  vec2 ca = (uv - 0.5) * uCA * 0.012;",
  "  vec3 c = vec3(0.0);",
  "  if (length(v * uRes) > 0.6) { for (int i = 0; i < 12; i++) { float t = float(i) / 11.0 - 0.5; c += fetch(uv + v * t, ca); } c /= 12.0; } else c = fetch(uv, ca);",
  "  if (uHasBloom > 0.5) c += (texture2D(tB1, uv).rgb * 0.7 + texture2D(tB2, uv).rgb * 1.1) * uBloom;",
  // Weißabgleich und Belichtung im linearen Licht
  "  c *= vec3(1.0 + uTmp * 0.22, 1.0 - uTint * 0.14, 1.0 - uTmp * 0.22) * vec3(1.0 + uTint * 0.05, 1.0, 1.0 + uTint * 0.05);",
  "  c *= exp2(uExp);",
  "  c = toGam(c);",
  "  float L = lum(c), L0 = L;",
  "  float bl = L0, ml = L0; if (uHasMid > 0.5) { bl = lum(toGam(texture2D(tBig, uv).rgb * exp2(uExp))); ml = lum(toGam(texture2D(tMid, uv).rgb * exp2(uExp))); }",
  "  if (uCon > 0.0) { float s = clamp(L, 0.0, 1.0); L = mix(L, s * s * (3.0 - 2.0 * s), uCon); } else L = mix(L, 0.5 + (L - 0.5) * 0.45, -uCon);",
  "  float mh = smoothstep(0.45, 0.95, bl), ms = 1.0 - smoothstep(0.05, 0.55, bl);",
  "  L += uHi * mh * (uHi > 0.0 ? (1.0 - L) * 0.6 : L * 0.45);",
  "  L += uSh * ms * (uSh > 0.0 ? (1.0 - L) * 0.55 : L * 0.5);",
  "  float w = smoothstep(0.55, 1.0, L), kk = 1.0 - smoothstep(0.0, 0.45, L); L += uWh * 0.28 * w; L += uBl * 0.22 * kk;",
  "  float mm = 1.0 - pow(abs(2.0 * clamp(L, 0.0, 1.0) - 1.0), 2.0);",
  "  L += uCla * 1.1 * (L0 - bl) * mm; L += uStr * 1.8 * (L0 - ml);",
  "  L = clamp(L, 0.0, 1.2); c = setL(c, max(lum(c), 1e-4), L);",
  // Farbton, HSL je Farbe, Dynamik, Sättigung
  "  vec3 h = rgb2hsv(clamp(c, 0.0, 1.0)); h.x = fract(h.x + uHue / 360.0);",
  "  float hd = h.x * 360.0, dh = 0.0, ds = 0.0, dl = 0.0;",
  "  float C[8]; C[0] = 0.0; C[1] = 30.0; C[2] = 60.0; C[3] = 120.0; C[4] = 180.0; C[5] = 240.0; C[6] = 270.0; C[7] = 315.0;",
  "  for (int i = 0; i < 8; i++) {",
  "    float a = C[i], prv = C[int(mod(float(i) + 7.0, 8.0))], nxt = C[int(mod(float(i) + 1.0, 8.0))];",
  "    float dw = hd - a; dw = dw - 360.0 * floor((dw + 180.0) / 360.0);",
  "    float span = dw >= 0.0 ? mod(nxt - a + 360.0, 360.0) : mod(a - prv + 360.0, 360.0);",
  "    float wt = max(0.0, 1.0 - abs(dw) / max(span, 1.0));",
  "    dh += wt * uHsl[i * 3]; ds += wt * uHsl[i * 3 + 1]; dl += wt * uHsl[i * 3 + 2];",
  "  }",
  "  float sw = smoothstep(0.02, 0.25, h.y);",
  "  h.x = fract(h.x + dh * 0.3 / 360.0 * sw + 1.0); h.y = clamp(h.y * (1.0 + ds / 100.0 * sw), 0.0, 1.0);",
  "  vec3 c2 = hsv2rgb(h); c2 = setL(c2, max(lum(c2), 1e-4), lum(c2) * (1.0 + dl / 100.0 * sw * 0.5));",
  "  float gL = lum(c2); c2 = mix(vec3(gL), c2, max(0.0, 1.0 + uSat + uVib * (1.0 - h.y) * 1.2));",
  // Split-Toning: Tiefen und Lichter einfärben
  "  if (uSplit > 0.0) { vec3 tn = mix(uSplitT, uSplitL, smoothstep(0.15, 0.85, gL + uSplitB * 0.35)); c2 = mix(c2, softL(clamp(c2, 0.0, 1.0), tn), uSplit); }",
  // Vignette, Filmkorn, Kinobalken
  "  vec2 q = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0); float r = length(q) / length(vec2(uRes.x / uRes.y, 1.0) * 0.5);",
  "  c2 *= 1.0 - uVig * smoothstep(0.25 + (1.0 - uVigW) * 0.5, 1.1, r);",
  "  if (uGrain > 0.0) { vec2 px = floor(uv * uRes / max(uGrainS, 0.5)); float n = (hash(vec3(px, uTime)) + hash(vec3(px + 17.0, uTime + 3.0)) + hash(vec3(px - 9.0, uTime + 7.0))) / 3.0 - 0.5; float l2 = lum(c2); c2 += n * uGrain * 0.22 * mix(0.35, 1.0, 1.0 - pow(abs(2.0 * l2 - 1.0), 2.0)); }",
  "  if (uv.y < uKino || uv.y > 1.0 - uKino) c2 = vec3(0.0);",
  "  gl_FragColor = vec4(toLin(clamp(c2, 0.0, 1.0)), 1.0);",
  "  #include <colorspace_fragment>",
  "}"
].join("\n");

const clamp1 = (x) => Math.max(0.25, Math.min(3, x));
const hex3 = (h) => { const c = new THREE.Color(h || "#808080"); return new THREE.Vector3(c.r, c.g, c.b); };   // Farbe im Gamma-Raum (wie im Farbwähler)
function rt(w, h) { return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); }
const mat = (frag, uni) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false });

export class LookPass {
  constructor() {
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mDown = mat(DOWN, { tSrc: { value: null }, uTx: { value: new THREE.Vector2() }, uTh: { value: 0 } });
    this.mBlur = mat(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    const U = { tCol: {}, tDep: {}, tMid: {}, tBig: {}, tB1: {}, tB2: {}, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2() },
      uHsl: { value: new Array(24).fill(0) }, uSplitT: { value: new THREE.Vector3() }, uSplitL: { value: new THREE.Vector3() } };
    ["uMB", "uMBArt", "uSpeed", "uCarDist", "uMBAuto", "uCA", "uBloom", "uHasMid", "uHasBloom", "uExp", "uCon", "uHi", "uSh", "uWh", "uBl", "uCla", "uStr", "uTmp", "uTint", "uHue", "uSat", "uVib", "uSplit", "uSplitB", "uVig", "uVigW", "uGrain", "uGrainS", "uTime", "uKino"].forEach((k) => { U[k] = { value: 0 }; });
    ["tCol", "tDep", "tMid", "tBig", "tB1", "tB2"].forEach((k) => { U[k].value = null; });
    this.mFinal = mat(FINAL, U); this.prev = new THREE.Matrix4(); this.hasPrev = false; this.size = [0, 0];
  }
  pass(r, m, target) { this.quad.material = m; r.setRenderTarget(target); r.render(this.scene, this.cam); }
  down(r, src, sw, sh, dst, th) { const U = this.mDown.uniforms; U.tSrc.value = src; U.uTx.value.set(1 / sw, 1 / sh); U.uTh.value = th || 0; this.pass(r, this.mDown, dst); }
  blur(r, src, dst, dx, dy) { const U = this.mBlur.uniforms; U.tSrc.value = src; U.uDir.value.set(dx, dy); this.pass(r, this.mBlur, dst); }
  resize(w, h) {
    if (this.size[0] === w && this.size[1] === h) return; this.size = [w, h];
    [this.m4, this.m16, this.b4, this.b4b, this.b16, this.b16b].forEach((x) => x && x.dispose());
    const w4 = Math.ceil(w / 4), h4 = Math.ceil(h / 4), w16 = Math.ceil(w / 16), h16 = Math.ceil(h / 16);
    this.m4 = rt(w4, h4); this.m16 = rt(w16, h16); this.b4 = rt(w4, h4); this.b4b = rt(w4, h4); this.b16 = rt(w16, h16); this.b16b = rt(w16, h16);
  }
  // colorTex/depthTex: Szene (ggf. mit Schärfentiefe), w/h: Bildgröße; ctx: { carDist, speed }
  render(r, camera, L, colorTex, depthTex, w, h, ctx) {
    this.resize(w, h); const U = this.mFinal.uniforms, c = ctx || {};
    const mid = !!(L.cla || L.str || L.hi || L.sh), bloom = L.bloom > 0;
    if (mid) { this.down(r, colorTex, w, h, this.m4); this.down(r, this.m4.texture, this.m4.width, this.m4.height, this.m16); }
    if (bloom) {
      const th = Math.max(0.05, L.bloomS / 100 * 1.2);
      this.down(r, colorTex, w, h, this.b4, th);
      this.blur(r, this.b4.texture, this.b4b, 1.6 / this.b4.width, 0); this.blur(r, this.b4b.texture, this.b4, 0, 1.6 / this.b4.height);
      this.down(r, this.b4.texture, this.b4.width, this.b4.height, this.b16);
      this.blur(r, this.b16.texture, this.b16b, 1.6 / this.b16.width, 0); this.blur(r, this.b16b.texture, this.b16, 0, 1.6 / this.b16.height);
    }
    camera.updateMatrixWorld(); const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.hasPrev) { this.prev.copy(vp); this.hasPrev = true; }
    U.tCol.value = colorTex; U.tDep.value = depthTex; U.tMid.value = this.m4 ? this.m4.texture : null; U.tBig.value = this.m16 ? this.m16.texture : null; U.tB1.value = this.b4.texture; U.tB2.value = this.b16.texture;
    U.uInvVP.value.copy(vp).invert(); U.uPrevVP.value.copy(this.prev); U.uCamPos.value.copy(camera.position); U.uRes.value.set(w, h);
    const now = performance.now(), fk = c.frameDt ? clamp1((1 / 60) / c.frameDt) : this.last ? clamp1((1000 / 60) / Math.max(1, now - this.last)) : 1; this.last = now;   // MP4-Export: feste Bildzeit   // Unschärfe unabhängig von der Bildrate (Bezug 60 Bilder/s)
    /* Stärke 100 = Verschluss offen für 2 Bilder bei 60 Bildern/s */ U.uMB.value = L.mb / 100 * 2 * fk; U.uMBArt.value = L.mbArt === "radial" ? 1 : L.mbArt === "beides" ? 2 : 0; U.uSpeed.value = Math.min(1.5, (c.speed || 0) / 80); U.uCarDist.value = c.carDist || 8; U.uMBAuto.value = L.mbAuto ? 1 : 0;
    U.uCA.value = L.ca / 100; U.uBloom.value = L.bloom / 100 * 1.5; U.uHasMid.value = mid ? 1 : 0; U.uHasBloom.value = bloom ? 1 : 0;
    U.uExp.value = L.exp; U.uCon.value = L.con / 100; U.uHi.value = L.hi / 100; U.uSh.value = L.sh / 100; U.uWh.value = L.wh / 100; U.uBl.value = L.bl / 100; U.uCla.value = L.cla / 100; U.uStr.value = L.str / 100;
    U.uTmp.value = L.tmp / 100; U.uTint.value = L.tint / 100; U.uHue.value = L.hue; U.uSat.value = L.sat / 100; U.uVib.value = L.vib / 100; U.uHsl.value = L.hsl;
    U.uSplit.value = L.split / 100; U.uSplitB.value = L.splitB / 100; U.uSplitT.value.copy(hex3(L.splitT)); U.uSplitL.value.copy(hex3(L.splitL));
    U.uVig.value = L.vig / 100; U.uVigW.value = L.vigW / 100; U.uGrain.value = L.korn / 100; U.uGrainS.value = L.kornG * h / 1080; U.uTime.value = (performance.now() / 41.7 | 0) % 997;
    U.uKino.value = Math.max(0, (1 - (w / h) / 2.39) / 2) * (L.kino / 100);
    this.pass(r, this.mFinal, null);
    this.prev.copy(vp);
  }
  dispose() { [this.m4, this.m16, this.b4, this.b4b, this.b16, this.b16b].forEach((x) => x && x.dispose()); [this.mDown, this.mBlur, this.mFinal].forEach((m) => m.dispose()); }
}
