// ===== stadtbau.js · Die fünf Stadt-Stile Boston, Hochhäuser, Plattenbau, Industrie 1 und 2 (seit Euro Flight Simulator v0.78) =====
// Aus 180 .glb (102 MB) gerechnet: je Stil eine gepackte Datei <stil>.bin mit allen 12 Gebäuden und ihren Fern-Modellen, ein Bild der Fassaden für die Ferne (<stil>.webp) und eine Fenster-Karte (<stil>_fenster.png).
// Volles Modell = EIN Netz und EIN Material für alle Stile: Ziegel, Beton, Putz und Blech liegen als Lagen in Lagen.webp (Textur-Array), aLay sagt je Punkt, welche Lage gilt (0 = nur Farbe).
// Nachts: Jede Scheibe hat eine Kennung 1…255. Im vollen Modell steckt sie im Attribut aFe (nachtfenster.js), in der Ferne in der Fenster-Karte (rot = Kennung, grün = hier ist Glas). So leuchten nah und fern dieselben Fenster.
import * as THREE from "three";
import { PR } from "ef/core.js";
import { nachtMat, fuellen } from "ef/nachtfenster.js";
import { SF_LAGEN } from "ef/stadtform.js";

const ORT = "eurofly/assets/haeuser/stadt/";
const hol = (f) => fetch(ORT + f + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r; });
const bild = (f) => hol(f).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }));

/* ---------- Material des vollen Modells ---------- */
let VMAT = null;
function vollMat() {
  return VMAT || (VMAT = bild("Lagen.webp").then((bm) => {
    const W = bm.width, c = document.createElement("canvas"); c.width = W; c.height = bm.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bm, 0, 0);
    const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, W, bm.height).data.buffer), W, W, SF_LAGEN); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    const m = nachtMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })), alt = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      alt(sh); sh.uniforms.uLagen = { value: t };
      sh.vertexShader = "attribute vec2 aUv; attribute vec2 aLay; varying vec2 vSu; varying vec2 vSl;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vSu = aUv; vSl = aLay;");
      sh.fragmentShader = "precision highp sampler2DArray; uniform sampler2DArray uLagen; varying vec2 vSu; varying vec2 vSl;\n" + sh.fragmentShader
        .replace("#include <map_fragment>", "{ float la = floor(vSl.x + 0.5); vec3 tx = texture(uLagen, vec3(vSu, max(la - 1.0, 0.0))).rgb; if (la > 0.5) diffuseColor.rgb *= tx; }")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSl.y;");
    };
    m.customProgramCacheKey = () => "efst1"; return m;
  }));
}
/* ---------- Material der Fern-Modelle ---------- */
function fernMat(bm, fe) {
  const t = new THREE.Texture(bm); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  const f = new THREE.Texture(fe); f.flipY = false; f.colorSpace = THREE.NoColorSpace; f.generateMipmaps = true; f.minFilter = THREE.LinearMipmapLinearFilter; f.anisotropy = 4; f.needsUpdate = true;
  const m = nachtMat(new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: 0.7, metalness: 0 })), alt = m.onBeforeCompile, mass = new THREE.Vector2(fe.width, fe.height);
  m.onBeforeCompile = (sh) => {
    alt(sh); sh.uniforms.uFen = { value: f }; sh.uniforms.uFm = { value: mass };
    sh.fragmentShader = "uniform sampler2D uFen; uniform vec2 uFm;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      vec2 stP = vMapUv * uFm; float stW = 0.5 * (length(dFdx(stP)) + length(dFdy(stP))), stG = texture2D(uFen, vMapUv).g;
      if (uNacht > 0.001 && stG > 0.01) {
        float id = floor(texelFetch(uFen, ivec2(stP), 0).r * 255.0 + 0.5), fern = smoothstep(3.0, 7.0, stW), z = nfZ(vec2(id * 3.0, 3.0)), q = nfZ(vec2(id * 3.0, 71.0));
        float an = id > 0.5 && z < uAnteil ? 0.35 + 0.75 * fract(q * 9.7) : 0.0; vec3 fa = mix(vec3(1.0, 0.63, 0.28), q > 0.8 ? vec3(0.62, 0.78, 1.0) : vec3(1.0, 0.82, 0.55), smoothstep(0.35, 0.9, q));
        float gr = mix(nfZ(floor(stP / 12.0)) < 0.45 ? 2.0 : 0.18, 1.0, smoothstep(9.0, 26.0, stW));   /* weit weg: Gruppen von Fenstern statt eines gleichmäßigen Schimmers */
        totalEmissiveRadiance += uNacht * mix(an * fa, stG * uAnteil * 0.72 * gr * vec3(1.0, 0.74, 0.44), fern);
      }`);
  };
  m.customProgramCacheKey = () => "efst2"; return m;
}
/* ---------- Dateien ---------- */
const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
/* Werte liegen nach Achsen getrennt (packt besser): x x x … y y y … */
const dreh = (src, n, k, fn, Z) => { const o = new Z(n * k); for (let j = 0; j < k; j++) for (let i = 0, a = j * n; i < n; i++) o[i * k + j] = fn(src[a + i]); return o; };
const att = (g, n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, k, !!norm));
const farbe = (b, o, n) => dreh(new Uint8Array(b, o, n * 3), n, 3, (v) => lin[v] * 65535, Uint16Array);
const norm = (b, o, n) => { const q = new Int8Array(b, o, n * 3), a = new Int8Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = q[i]; a[i * 4 + 1] = q[n + i]; a[i * 4 + 2] = q[2 * n + i]; } return new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), 3, 0, true); };
function vollGeo(P, i) {
  const e = P.H[i], b = P.b, d = P.d, n = e.v, g = new THREE.BufferGeometry(); att(g, "position", dreh(new Int16Array(b, d + e.op, n * 3), n, 3, (v) => v * e.m, Float32Array), 3); g.setAttribute("normal", norm(b, d + e.on, n)); att(g, "color", farbe(b, d + e.oc, n), 3, true);
  att(g, "aUv", dreh(new Uint16Array(b, d + e.ou, n * 2), n, 2, (v) => v / 1024, Float32Array), 2); const l = new Uint8Array(b, d + e.ol, n), r = new Uint8Array(b, d + e.or, n), f = new Uint8Array(b, d + e.of, n), L = new Float32Array(n * 2), F = new Float32Array(n);
  for (let k = 0; k < n; k++) { L[k * 2] = l[k]; L[k * 2 + 1] = r[k] / 255; F[k] = f[k] ? (f[k] * 3 + 0.5) / 997 : 0; } att(g, "aLay", L, 2); att(g, "aFe", F, 1);
  g.setIndex(new THREE.BufferAttribute(e.g ? new Uint32Array(b, d + e.oi, e.n).slice() : new Uint16Array(b, d + e.oi, e.n).slice(), 1)); return g;
}
function fernGeo(P, i, k) {
  const e = P.H[i], q = e.l[k], b = P.b, d = P.d, n = q.v, g = new THREE.BufferGeometry(); att(g, "position", dreh(new Int16Array(b, d + q.p, n * 3), n, 3, (v) => v * e.m, Float32Array), 3); g.setAttribute("normal", norm(b, d + q.q, n)); att(g, "color", farbe(b, d + q.c, n), 3, true);
  att(g, "uv", dreh(new Uint16Array(b, d + q.u, n * 2), n, 2, (v) => v, Uint16Array), 2, true); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, d + q.i, q.n).slice(), 1)); return fuellen(g, 0);
}
const PAK = {};
/* Stil laden (einmal): Promise { vm, fm, voll(i), fern(i, stufe) } oder null. Die Geometrien entstehen erst beim ersten Gebrauch */
export function stadtLaden(stil) {
  return PAK[stil] || (PAK[stil] = Promise.all([hol(stil + ".bin").then((r) => new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), bild(stil + ".webp"), bild(stil + "_fenster.png"), vollMat()]).then(([b, bm, fe, vm]) => {
    const n = new DataView(b).getUint32(0, true), P = { b: b, d: 4 + n, H: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) }, V = [], F = [];
    return (PAK[stil].da = { vm: vm, fm: fernMat(bm, fe), hat: (i) => !!V[i], voll: (i) => V[i] || (V[i] = vollGeo(P, i)), stufen: (i) => P.H[i].l.length, fern: (i, k) => { const j = i * 2 + k; return F[j] || (F[j] = fernGeo(P, i, k)); } });
  }).catch((e) => { console.warn("Gebäude-Stil " + stil + " nicht geladen", e); return null; }));
}
export const stadtDa = (stil) => (PAK[stil] && PAK[stil].da) || null;
