// ===== innenlicht.js · Sonne, Schatten und Himmelslicht im Flugzeug (seit Euro Flight Simulator v0.64.1) =====
// Gehört zu innenbild.js. Alles rechnet in Modell-Koordinaten (+z = Bug, +x = links, y hoch), die Sonne wird also mit dem Flugzeug gedreht: Fliegt man eine Kurve, wandern Licht und Schatten durchs Cockpit.
// Schattenkarte: eine Karte nur für den Innenraum, eng um das, was man gerade sieht (im Cockpit rund 3 m, also unter 1 mm je Schattenpunkt auf „Hoch“).
// Schatten werfen: Kabine, Cockpit, Sitze, Menschen, Hebel (alles in der Szene) und der Rumpf von außen mit Flügeln, Leitwerk und Triebwerken (huelleNetz). Scheiben lassen Licht durch.
// Weiche Kanten wie bei der echten Sonne (halber Sonnendurchmesser ≈ 0,27°): dicht am Gegenstand scharf, mit dem Abstand weicher. Der Versatz folgt genau der Fläche (Receiver Plane), darum keine Streifen.
// Stufen nach Einstellungen → Grafik → Schatten: aus = altes Grundlicht ohne Sonne, niedrig 1024, mittel 2048, hoch 4096 Punkte.
// Himmelslicht: kommt von den Fenstern und nimmt mit dem Abstand ab; unter dem Instrumentenbrett ist es dunkel. Im Cockpit wirft das Licht aus der Frontscheibe weiche Schatten (zweite Karte), auch wenn die Sonne gerade nicht hereinscheint.
import * as THREE from "three";
import { clamp } from "ef/core.js";
import { rumpfMitOeffnungen } from "ef/fenster.js";
import { flaechen } from "ef/flugbild.js";

export const STUFE = { low: { map: 1024, such: 0, n: 9, weit: 12, him: 512 }, mid: { map: 2048, such: 7, n: 12, weit: 18, him: 1024 }, high: { map: 4096, such: 12, n: 24, weit: 26, him: 2048 } };
const EB = 5, SONNE_R = 0.0064;   /* Ebene der Schattenwerfer · Weichheit je Meter Abstand (etwas mehr als echt, damit man sie sieht) */

const DECL = `
uniform highp sampler2D uSoT; uniform mat4 uSoM; uniform vec4 uSoP; uniform vec4 uSoK; uniform ivec2 uSoN; uniform vec3 uSoX, uSoY, uSoR, uSoF;   /* P: an | Tiefe (m) | Schattenpunkt (m) | frei · K: 1/Breite, 1/Höhe (1/m) */
uniform vec3 uHiF, uHiB; uniform vec4 uHiW, uHiV;   /* Himmel, Streulicht · W: halbe Breite, Höhe der Fenster, z der Frontscheibe (0 = keine), Wegfall je m² · V: Unterkante und z des Instrumentenbretts, halbe Breite der Frontscheibe */
uniform highp sampler2D uHiT; uniform mat4 uHiM; uniform vec4 uHiP;   /* zweite Karte, Blick von der Frontscheibe nach hinten. P: an | nah | fern | 1 ÷ halbe Bildbreite je Meter Tiefe */
uniform vec3 uLaD, uLaS, uLaB; uniform vec4 uLaY, uLaG, uLaZ;   /* v0.74 Kabinenlampen · D: Decke, S: Lichtleisten über den Fenstern, B: Leuchtstreifen am Boden · Y: Boden, Decke, ±x der Deckenleuchten, ±x der Leisten (0 = keine Kabine) · G: Mitte und halbe Breite der Gänge · Z: Streifen von, bis, Cockpitwand, Höhe der Leisten */
varying vec3 vSoV;
/* lange Leuchte längs der Kabine: Licht nimmt mit dem Abstand ab */
float laLin(vec2 p, vec2 n, vec2 l, float k) { vec2 L = l - p; float d = dot(L, L) + 0.015; return max(0.0, dot(n, L / sqrt(d)) * 0.72 + 0.28) / (1.0 + d * k); }
vec3 laLicht(vec3 p, vec3 n) {
  if (uLaY.w <= 0.0 || p.z > uLaZ.z) return vec3(0.0);
  float y = p.y - uLaY.x, H = uLaY.y - uLaY.x, h = clamp(y / H, 0.0, 1.0), oben = h * h * h, f = 5.8 / (H * H);   /* in niedrigen Kabinen fällt das Licht auf kürzerem Weg ab, sonst wären kleine Flugzeuge überstrahlt */
  float d = 0.5 * (laLin(p.xy, n.xy, vec2(uLaY.z, uLaY.y), 0.95 * f) + laLin(p.xy, n.xy, vec2(-uLaY.z, uLaY.y), 0.95 * f)) + 0.05 + 0.42 * oben * (0.45 + 0.55 * exp(-2.2 * abs(abs(p.x) - uLaY.z)));
  float s = laLin(p.xy, n.xy, vec2(uLaY.w, uLaZ.w), 3.2 * f) + laLin(p.xy, n.xy, vec2(-uLaY.w, uLaZ.w), 3.2 * f) + 0.03;
  vec2 g = abs(vec2(p.x - uLaG.x, p.x - uLaG.z)) - uLaG.yw; float reihe = smoothstep(uLaZ.x + 0.1, uLaZ.x - 0.4, p.z) * smoothstep(uLaZ.y - 0.1, uLaZ.y + 0.4, p.z);
  float zu = mix(1.0, mix(0.3, 1.0, smoothstep(0.0, 0.62, y)), smoothstep(-0.02, 0.2, min(g.x, g.y)) * reihe);   /* unter den Sitzen ist es dunkler */
  g = abs(g); float q = min(g.x, g.y); q = q * q + y * y; float b = (0.85 / (1.0 + q * 160.0) + 0.1 / (1.0 + q * 9.0)) * reihe;
  return (uLaD * d + uLaS * s) * zu + uLaB * b;
}
vec2 soV(int i, int n, float a) { float r = sqrt((float(i) + 0.5) / float(n)), t = float(i) * 2.39996323 + a; return vec2(cos(t), sin(t)) * r; }
float soVis(vec3 p, vec3 n) {
  float nz = dot(n, uSoR); if (nz <= 0.0) return 0.0;
  vec3 s = (uSoM * vec4(p + n * (uSoP.z * 1.6 + 0.0007), 1.0)).xyz * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return 0.0;
  float D = uSoP.y, ref = s.z - 0.0005 / D, a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), rad = uSoP.z * 1.25;
  vec2 g = vec2(dot(n, uSoX), dot(n, uSoY)) / max(nz, 0.1) / D;
  if (uSoN.x > 0) {
    float sum = 0.0, cnt = 0.0, rs = max(0.022, uSoP.z * 2.0);
    for (int i = 0; i < uSoN.x; i++) { vec2 o = soV(i, uSoN.x, a) * rs; float z = textureLod(uSoT, s.xy + o * uSoK.xy, 0.0).r; if (z < ref + dot(g, o)) { sum += z; cnt += 1.0; } }
    if (cnt < 0.5) return 1.0;
    rad = clamp((s.z - sum / cnt) * D * ${SONNE_R}, uSoP.z * 1.5, 0.05); if (cnt > float(uSoN.x) - 0.5 && rad <= rs) return 0.0;   /* rundum verdeckt: fertig */
  }
  float v = 0.0; for (int i = 0; i < uSoN.y; i++) { vec2 o = soV(i, uSoN.y, a) * rad; v += textureLod(uSoT, s.xy + o * uSoK.xy, 0.0).r < ref + dot(g, o) ? 0.0 : 1.0; }
  return v / float(uSoN.y) * smoothstep(0.0, 0.02, min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y)));
}
float hiVis(vec3 p, vec3 n) {
  if (uHiP.x < 0.5) return 1.0;
  vec3 P = (uHiM * vec4(p + n * 0.006, 1.0)).xyz, N = mat3(uHiM) * n; P.z = -P.z; N.z = -N.z; if (P.z < uHiP.y) return 1.0;
  vec3 D0 = vec3(P.xy / P.z, 1.0); vec2 q = D0.xy * uHiP.w; if (max(abs(q.x), abs(q.y)) > 0.98) return 1.0; float nd = dot(N, D0); if (nd > -0.02) return 1.0;
  float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, cnt = 0.0, v = 0.0, b = P.z * 0.996 - 0.002; int n1 = max(6, uSoN.x), n2 = uSoN.y + 4; float ab = uHiP.y * uHiP.z, fn = uHiP.z - uHiP.y, rs = 0.085;
  for (int i = 0; i < n1; i++) { vec2 o = soV(i, n1, a) * rs / P.z, u = (D0.xy + o) * uHiP.w; float z = ab / (uHiP.z - textureLod(uHiT, u * 0.5 + 0.5, 0.0).r * fn), r = b * nd / min(-0.02, dot(N, D0 + vec3(o, 0.0))); if (z < r) { sum += z; cnt += 1.0; } }
  if (cnt < 0.5) return 1.0; if (cnt > float(n1) - 0.5) return 0.0; float zb = sum / cnt, rad = clamp((P.z - zb) / zb * 0.2, 0.006, 0.1) / P.z;
  for (int i = 0; i < n2; i++) { vec2 o = soV(i, n2, a) * rad, u = (D0.xy + o) * uHiP.w; float z = ab / (uHiP.z - textureLod(uHiT, u * 0.5 + 0.5, 0.0).r * fn), r = b * nd / min(-0.02, dot(N, D0 + vec3(o, 0.0))); v += z < r ? 0.0 : 1.0; }
  return v / float(n2);
}
vec3 soHimmel(vec3 p, vec3 n) {
  float f = 0.0; for (int i = 0; i < 2; i++) { vec2 L = vec2((i == 0 ? 1.0 : -1.0) * uHiW.x - p.x, uHiW.y - p.y); float d = dot(L, L) + 0.02; f += max(0.0, dot(n.xy, L / sqrt(d)) * 0.72 + 0.28) / (1.0 + d * uHiW.w); }
  if (uHiW.z > 0.0) { f *= 0.55; vec3 L = vec3(clamp(p.x, -uHiV.z, uHiV.z) - p.x, uHiW.y - p.y, uHiW.z - p.z); float d = dot(L, L) + 0.02, zu = smoothstep(uHiV.y - 0.5, uHiV.y - 0.02, p.z) * (1.0 - smoothstep(uHiV.x - 0.16, uHiV.x + 0.01, p.y)), tief = smoothstep(uHiV.x - 1.05, uHiV.x + 0.1, p.y); f = f * (0.45 + 0.55 * tief) * (1.0 - 0.35 * zu) + 1.5 * max(0.0, dot(n, L / sqrt(d)) * 0.78 + 0.22) / (1.0 + d * 0.45) * (1.0 - 0.8 * zu) * (0.3 + 0.7 * tief) * (0.12 + 0.88 * hiVis(p, n)); }
  return uHiF * f + uHiB * (0.65 + 0.35 * f);
}
`;
const LAMBERT = `
mat3 soI = transpose(mat3(viewMatrix)); vec3 soP = cameraPosition + soI * vSoV, soN = normalize(soI * normal);
reflectedLight.directDiffuse += vColor.rgb * laLicht(soP, soN);
if (uSoP.x > 0.5) {
  float soS = max(0.0, dot(soN, uSoR)); if (soS > 0.0) soS *= soVis(soP, soN);   /* dunkle Flächen bekommen mehr ab als helle, sonst sähe man Sonnenflecken auf dem grauen Instrumentenbrett kaum */
  reflectedLight.directDiffuse += vColor.rgb * (soHimmel(soP, soN) + uSoF * soS * 1.5 / (0.38 + dot(vColor.rgb, vec3(0.3, 0.6, 0.1))));
}
`;
/* helle Stellen weich begrenzen statt hart abschneiden */
const KNIE = `if (uSoP.x > 0.5 || uLaY.w > 0.0) { vec3 soC = min(outgoingLight, 0.5) + 0.5 * (1.0 - exp(-max(outgoingLight - 0.5, 0.0) * 2.0)); float soH = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), soG = soH > 0.5 ? (0.5 + 0.5 * (1.0 - exp(-(soH - 0.5) * 2.0))) / soH : 1.0; outgoingLight = mix(soC, outgoingLight * soG, 0.65); }\n#include <opaque_fragment>`;
/* Bildschirme und Schilder leuchten selbst; pralle Sonne bleicht sie etwas aus */
const BASIC = `if (uSoP.x > 0.5) { mat3 soI = transpose(mat3(viewMatrix)); vec3 soP = cameraPosition + soI * vSoV, soN = normalize(soI * cross(dFdx(vSoV), dFdy(vSoV))); outgoingLight += uSoF * 0.075 * (max(0.0, dot(soN, uSoR)) * soVis(soP, soN)); }\n#include <opaque_fragment>`;

/* Rumpf, Flügel, Leitwerk und Triebwerke als Schattenwerfer. Cockpitscheiben, Fenster und Türlöcher bleiben offen (die Türblätter sind Teil der Kabine) */
export function huelleNetz(d) {
  const P = [], tri = (a, b, c) => P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]), sp = (p) => [-p[0], p[1], p[2]];
  try { rumpfMitOeffnungen(d.mdl).tris.forEach((t) => { if (t.f.t === "win" || t.f.c === "#17191C") return; tri(t.q[0], t.q[1], t.q[2]); }); } catch (e) {}
  try { flaechen(d).F.forEach((f) => { if (!/^[wlt]$/.test(f.t) || f.flach || f.rand) return; for (let i = 1; i < f.v.length - 1; i++) { tri(f.v[0], f.v[i], f.v[i + 1]); tri(sp(f.v[0]), sp(f.v[i]), sp(f.v[i + 1])); } }); } catch (e) {}
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); return g;
}

export class InnenLicht {
  constructor(A, scene) {
    this.A = A; this.scene = scene; this.res = 0; this.rt = null; this.an = false; this.zeig = []; this.wand = null; const M4 = new THREE.Matrix4(), v3 = () => new THREE.Vector3();
    this.leer = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.leer.needsUpdate = true;
    this.U = { uSoT: { value: this.leer }, uSoM: { value: M4 }, uSoP: { value: new THREE.Vector4(0, 100, 0.002, 0) }, uSoK: { value: new THREE.Vector4(1, 1, 0, 0) }, uSoN: { value: new Int32Array([0, 9]) }, uSoX: { value: v3() }, uSoY: { value: v3() }, uSoR: { value: new THREE.Vector3(0, 1, 0) }, uSoF: { value: v3() }, uHiT: { value: this.leer }, uHiM: { value: new THREE.Matrix4() }, uHiP: { value: new THREE.Vector4(0, 0.1, 5, 1) } };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100); this.cam.layers.set(EB); this.camH = new THREE.PerspectiveCamera(128, 1, 0.1, 4); this.camH.layers.set(EB); this.camH.position.set(0, A.auge.y + 0.12, A.zf + 0.02); this.camH.lookAt(0, A.auge.y - 0.75, A.auge.z - 0.25); this.camH.updateMatrixWorld(true); this.rtH = null; this.resH = 0; this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    /* Himmelslicht: Kabine von den Fenstern links und rechts, Cockpit zusätzlich von vorn */
    const zm = (A.zs + A.zA) / 2, fy = A.fenster.length ? A.fenster[0].yc : A.auge.y, yb = Math.min(A.yg - 0.012, A.auge.y - (A.klein ? 0.13 : 0.17)), zb = A.auge.z + (A.klein ? 0.6 : 0.8), wc = A.R.hx(A.auge.y, A.auge.z);
    const L = Math.max(1, A.zs - A.zA), anteil = clamp(A.fenster.length * 0.3 / (L * 0.42), A.klein ? 0.8 : 0.12, 1); this.fen = anteil;
    this.HK = { uHiF: { value: v3() }, uHiB: { value: v3() }, uHiW: { value: new THREE.Vector4(Math.max(0.5, A.wand(fy, zm)), fy, 0, 0.42) }, uHiV: { value: new THREE.Vector4(yb, zb, 0.5, 0) } };
    this.HC = { uHiF: { value: v3() }, uHiB: { value: v3() }, uHiW: { value: new THREE.Vector4(wc, A.auge.y + 0.05, A.zf + 0.15, 0.7) }, uHiV: { value: new THREE.Vector4(yb, zb, Math.max(0.2, wc * 0.6), 0) } };
    /* Kabinenlampen (v0.74): Die Lichtleisten sitzen unter den Gepäckfächern über den Fenstern, die Deckenleuchten über den Gängen */
    const la = (an) => { const yD = A.decke(zm) - 0.02, G = A.gaenge || [], g0 = G[0], g1 = G[1] || g0, r = A.streif || [zm, zm], yS = Math.max(A.yF + 1.46, yD - 0.64); return { uLaD: { value: v3() }, uLaS: { value: v3() }, uLaB: { value: v3() }, uLaY: { value: new THREE.Vector4(A.yF, yD, G.length > 1 ? Math.abs(g0.x) : A.mil ? A.wand(A.yF + 1.4, zm) * 0.42 : 0, an ? Math.max(0.3, A.wand(yS, zm) - 0.06) : 0) }, uLaG: { value: g0 ? new THREE.Vector4(g0.x, g0.w / 2 - 0.04, g1.x, g1.w / 2 - 0.04) : new THREE.Vector4(0, 50, 0, 50) }, uLaZ: { value: new THREE.Vector4(r[0], r[1], A.zc + 0.025, yS) } }; };
    this.laK = A.mil ? 1.25 : A.klein ? 0.5 : A.gaenge && A.gaenge.length > 1 ? 1 : 0.76; Object.assign(this.HK, la(true)); Object.assign(this.HC, la(false)); this.netz = null;
  }
  /* Material erweitern; H = HK (Kabine) oder HC (Cockpit) */
  patch(m, H) {
    const U = Object.assign({}, this.U, H), basic = m.isMeshBasicMaterial; m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSoV;").replace("#include <project_vertex>", "#include <project_vertex>\nvSoV = mvPosition.xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + DECL); if (basic) s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", BASIC); else s.fragmentShader = s.fragmentShader.replace("#include <aomap_fragment>", LAMBERT + "#include <aomap_fragment>").replace("#include <opaque_fragment>", KNIE);
    }; m.customProgramCacheKey = () => (basic ? "efso2b" : "efso2"); m.needsUpdate = true; return m;
  }
  /* o: { stufe, dir: [x, y, z], farbe: [r, g, b] } oder null = keine Sonne, altes Grundlicht */
  setze(o) { const S = o && STUFE[o.stufe]; this.S = S || null; this.an = !!S; this.U.uSoP.value.x = S ? 1 : 0; if (!S) return; this.U.uSoR.value.set(o.dir[0], o.dir[1], o.dir[2]).normalize(); this.U.uSoF.value.set(o.farbe[0], o.farbe[1], o.farbe[2]); this.U.uSoN.value[0] = S.such; this.U.uSoN.value[1] = S.n; }
  /* Ausschnitt, der Schatten braucht: im Cockpit mit Blick nach vorn nur das Cockpit, sonst ein Stück Kabine in Blickrichtung */
  bereich(cam) {
    const A = this.A, z = cam.position.z, dz = cam.getWorldDirection(this._d || (this._d = new THREE.Vector3())).z, zn = Math.min(A.zK, A.auge.z + (A.klein ? 1.6 : 2.4)); let z0, z1, y0, y1, nur = false;
    if (A.klein) { z0 = zn; z1 = z > A.zc && dz > -0.25 ? A.zc - 0.1 : A.zA - 0.1; y0 = A.yF - 0.05; y1 = A.R.oben(A.auge.z) + 0.05; } else if (z > A.zc && dz > -0.25) { z0 = zn; z1 = A.zc - 0.1; y0 = A.yK - 0.05; y1 = A.R.oben(A.auge.z) + 0.05; nur = true; }
    else { const L = this.S.weit; z0 = Math.min(zn, Math.ceil((z + 1.5 + L * (0.5 + 0.5 * dz)) / 2) * 2); z1 = Math.max(A.zA - 0.1, Math.floor((z - 1.5 - L * (0.5 - 0.5 * dz)) / 2) * 2); y0 = A.yF - 0.05; y1 = Math.max(A.decke(clamp(z, A.zA, A.zs)), z0 > A.zc ? A.R.oben(A.auge.z) : 0) + 0.1; }
    const zq = clamp((z0 + z1) / 2, A.zA, A.auge.z), w = nur || A.klein ? A.R.hx((A.auge.y + y0) / 2, A.auge.z - 0.3) : A.wand(A.yF + 1, zq); return { x: Math.max(0.4, w) + 0.05, y0: y0, y1: y1, z0: z0, z1: z1, nur: nur };
  }
  /* vor dem Zeichnen: Schattenkarte neu rechnen. kab = Dinge, die man im Cockpit nicht braucht (Sitze, Passagiere, Ladung) */
  karte(r, cam, kab) {
    if (!this.netz && this.an) { this.netz = new THREE.Mesh(huelleNetz(this.A.d), this.mat); this.netz.frustumCulled = false; this.netz.layers.set(EB); this.scene.add(this.netz); } this.himmel(r, cam, kab, this.HC.uHiF.value.y); if (!this.an) return; const S = this.S, U = this.U, F = U.uSoF.value; if (F.x + F.y + F.z < 0.004) { U.uSoT.value = this.leer; U.uSoP.value.y = 1; U.uSoF.value.set(0, 0, 0); return; }
    if (S.map !== this.res) { this.weg(); this.res = S.map; const dt = new THREE.DepthTexture(S.map, S.map); dt.minFilter = dt.magFilter = THREE.NearestFilter; this.rt = new THREE.WebGLRenderTarget(S.map, S.map, { depthTexture: dt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); }
    const B = this.bereich(cam), R = U.uSoR.value, Y = U.uSoY.value, X = U.uSoX.value, c = this.cam, WEG = 60; if (Math.abs(R.z) < 0.96) Y.set(0, 0, 1); else Y.set(0, 1, 0); Y.addScaledVector(R, -Y.dot(R)).normalize(); X.crossVectors(Y, R).normalize();
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, c0 = 1e9, c1 = -1e9; const v = this._v || (this._v = new THREE.Vector3()); for (let i = 0; i < 8; i++) { v.set(i & 1 ? B.x : -B.x, i & 2 ? B.y1 : B.y0, i & 4 ? B.z1 : B.z0); const a = v.dot(X), b = v.dot(Y), t = v.dot(R); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); c0 = Math.min(c0, t); c1 = Math.max(c1, t); }
    c.left = a0; c.right = a1; c.bottom = b0; c.top = b1; c.near = 0; c.far = c1 - c0 + WEG + 0.2; c.position.copy(R).multiplyScalar(c1 + WEG); c.matrixAutoUpdate = false; c.matrix.makeBasis(X, Y, R).setPosition(c.position); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.updateProjectionMatrix();
    U.uSoP.value.y = c.far - c.near; U.uSoP.value.z = Math.max(a1 - a0, b1 - b0) / S.map; U.uSoK.value.set(1 / (a1 - a0), 1 / (b1 - b0), 0, 0); U.uSoM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.tiefe(r, this.rt, c, B.nur ? kab : [], U.uSoT);
  }
  /* weiche Schatten des Himmelslichts im Cockpit: Bild der Tiefe von der Frontscheibe aus. Nur, wenn man im Cockpit ist und es hell genug ist */
  himmel(r, cam, kab, hell) {
    const U = this.U, A = this.A, S = this.S, an = this.an && hell > 0.02 && cam.position.z > A.zc - 0.4; U.uHiP.value.x = an ? 1 : 0; if (!an) return;
    if (S.him !== this.resH) { if (this.rtH) { this.rtH.depthTexture.dispose(); this.rtH.dispose(); } this.resH = S.him; const dt = new THREE.DepthTexture(S.him, S.him); dt.minFilter = dt.magFilter = THREE.NearestFilter; this.rtH = new THREE.WebGLRenderTarget(S.him, S.him, { depthTexture: dt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); }
    const c = this.camH; U.uHiM.value.copy(c.matrixWorldInverse); U.uHiP.value.set(1, c.near, c.far, 1 / Math.tan(c.fov * Math.PI / 360)); this.tiefe(r, this.rtH, c, kab, U.uHiT, [this.netz, this.wand]);   /* wand = Cockpithülle: sonst wirft der Mittelpfosten direkt vor der Lampe einen Riesenschatten */
  }
  /* Tiefenbild der Szene; ohne = Dinge, die dabei fehlen, huelle = Außenhaut weglassen */
  tiefe(r, rt, c, ohne, ziel, huelle) {
    const aus = [], sc = this.scene; sc.traverse((o) => { if (o.isMesh && !o.userData.soE) { o.userData.soE = true; if (!(o.material && o.material.transparent)) o.layers.enable(EB); } }); ohne.concat(huelle || []).forEach((o) => { if (o && o.visible) { o.visible = false; aus.push(o); } }); const da = this.zeig.filter((o) => !o.visible); da.forEach((o) => { o.visible = true; });
    const rt0 = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap.autoUpdate; ziel.value = this.leer; sc.overrideMaterial = this.mat; r.shadowMap.autoUpdate = false; c.matrixWorldAutoUpdate = false;
    try { r.setRenderTarget(rt); r.autoClear = true; r.render(sc, c); } catch (e) { console.warn("Innenschatten fehlgeschlagen", e); }
    sc.overrideMaterial = null; r.setRenderTarget(rt0); r.autoClear = ac; r.shadowMap.autoUpdate = sm; aus.forEach((o) => { o.visible = true; }); da.forEach((o) => { o.visible = false; }); ziel.value = rt.depthTexture;
  }
  weg() { if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); this.rt = null; } this.res = 0; this.U.uSoT.value = this.leer; }
  dispose() { this.weg(); if (this.rtH) { this.rtH.depthTexture.dispose(); this.rtH.dispose(); this.rtH = null; } this.leer.dispose(); this.mat.dispose(); if (this.netz) { this.netz.geometry.dispose(); this.netz.removeFromParent(); this.netz = null; } }
}
