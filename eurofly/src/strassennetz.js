// ===== strassennetz.js · Städte mit Straßennetz (seit Euro Flight Simulator v0.77) =====
// Eine Stadt = gemaltes Gebiet (Maske aus 24-m-Feldern) + Netz aus Knoten und Kanten. Werkzeug im Map-Editor: staedteui.js (Reiter STÄDTE), Häuser an der Straße: bauten.js (bautenAnStrasse).
//  · Erzeugen: Ein Gitter mit fester Kennung (i, j) je Knoten. Amerikanisch = gerades Raster. Europäisch = verbogen, unregelmäßig, mit fehlenden Stücken und schrägen Gassen. Der Zufall hängt nur an
//    Kennung und Startzahl der Stadt: Wird das Gebiet erweitert, liegen die alten Knoten an derselben Stelle, neue Straßen schließen genau an. Vorhandene Kanten bleiben, wie sie sind.
//  · Bänder und Kreuzungen werden an den Dreiecken des Geländes zerschnitten und liegen damit genau auf dem Hang. Keine Kollision, kein Eingriff ins Gelände.
//  · Fahrbahn, Gehweg, Linien, Zebrastreifen und der Lichtschein der Laternen malt der Shader (aS, aT), das kostet keine Dreiecke. Autos und Laternen sind Instanzen.
//  · Gezeichnet in Blöcken von 768 m, gebaut wird nur, was in Reichweite ist.
// Gespeichert in der Map als „netz“: [{ id, name, stil, cell, ang, seed, m: [Reihe, Anfang, Länge, …], n: [x, z, i, j, …], e: [a, b, Typ, Mitte x, Mitte z, …] }]
import * as THREE from "three";
import { clamp, hash2, fbm } from "ef/core.js";
import { inPoly } from "ef/airport.js";
import { NF_U } from "ef/nachtfenster.js";
import { FS_U, FS_DECL, FS_FRAG } from "ef/fernschatten.js";

export const MZ = 24;                                    /* Feld der Gebietsmaske (m) */
export const TYP = [{ r: 4.8, g: 2.5 }, { r: 8.2, g: 3.6 }];   /* Seitenstraße, Hauptstraße: halbe Fahrbahn, Gehweg (m) */
const BL = 768, SG = 64, LIFT = 0.08, SICHT = 9000, NAH = 1500, LSICHT = 15000;
const mk = (i, j) => (i + 32768) * 65536 + j + 32768, mi = (k) => Math.floor(k / 65536) - 32768, mj = (k) => (k % 65536) - 32768;
const bk = (x, z) => (Math.floor(x / BL) + 512) * 1024 + Math.floor(z / BL) + 512, sk = (i, j) => (i + 8192) * 16384 + j + 8192;
const r1 = (v) => Math.round(v * 10) / 10;
const breite = (t) => TYP[t].r + TYP[t].g;

/* gemeinsam für alle Straßen: Nacht 0…1, Laternen an 0…1 */
export const NETZ_U = { uNacht: NF_U.uNacht };
function strassenMat() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.keys(FS_U).forEach((k) => { sh.uniforms[k] = FS_U[k]; }); sh.uniforms.uNacht = NETZ_U.uNacht;
    /* aS: Meter längs ab Kreuzung | quer (links +) | Länge zwischen den Kreuzungen | Art (0 Band, 1 Kreuzung, 2 Gehweg). aT: halbe Fahrbahn | Laternen-Abstand | Zebra (1 Anfang, 2 Ende) | Hauptstraße */
    sh.vertexShader = "attribute vec4 aS; attribute vec4 aT; varying vec4 vS; varying vec4 vT; varying vec3 vW;\n" + sh.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vS = aS; vT = aT; vW = (modelMatrix * vec4(transformed, 1.0)).xyz; gl_Position.z += projectionMatrix[3][2] * (0.0012 + 0.006 * smoothstep(150.0, 3000.0, -mvPosition.z));`);
    sh.fragmentShader = "varying vec4 vS; varying vec4 vT; varying vec3 vW; uniform float uNacht; float snL = 0.0;\n" + FS_DECL + `
      float snK(float a, float w) { return clamp(a / max(w, 1e-4) + 0.5, 0.0, 1.0); }                                   /* weiche Kante bei a = 0 */
      float snB(float x, float h, float w) { return snK(h - abs(x), w) * min(1.0, 2.0 * h / max(w, 1e-4)); }               /* Linie der halben Breite h, wird in der Ferne blasser statt zu flimmern */
      float snP(float x, float p, float h, float w) { float q = abs(fract(x / p + 0.5) - 0.5) * p; return mix(snK(h - q, w), 2.0 * h / p, smoothstep(p * 0.35, p * 0.9, w)); }   /* Streifen mit Abstand p */
      float snH(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.1); }
    ` + sh.fragmentShader.replace("#include <color_fragment>", `
      float u = vS.x, v = vS.y, L = vS.z, a = abs(v), r = vT.x, wv = fwidth(v), wu = fwidth(u), wp = max(fwidth(vW.x), fwidth(vW.z));
      vec3 asp = vec3(0.052, 0.054, 0.058) * (0.94 + 0.12 * mix(snH(floor(vW.xz * 0.55)), 0.5, smoothstep(0.5, 2.0, wp))), geh = vec3(0.27, 0.262, 0.245) * mix(1.0 - 0.13 * max(snP(vW.x, 1.5, 0.05, wp), snP(vW.z, 1.5, 0.05, wp)), 0.98, smoothstep(0.1, 0.5, wp));
      vec3 c = asp;
      if (vS.w < 0.5) {
        float weiss = 0.0, zf = floor(vT.z + 0.5), za = (abs(zf - 2.0) > 0.5 && zf > 0.5) ? 1.0 : 0.0, ze = zf > 1.5 ? 1.0 : 0.0, frei = smoothstep(5.2, 5.5, mix(99.0, u, za)) * smoothstep(5.2, 5.5, mix(99.0, L - u, ze));
        if (vT.w > 0.5) { weiss = max(snB(v - 0.16, 0.07, wv), snB(v + 0.16, 0.07, wv)) * frei; weiss = max(weiss, snB(a - 3.05, 0.06, wv) * snP(u, 9.0, 1.5, wu) * frei); }
        else weiss = snB(v, 0.06, wv) * snP(u, 6.0, 1.2, wu) * frei * 0.8;
        float zb = max(za * snB(u - 3.0, 1.5, wu), ze * snB(L - u - 3.0, 1.5, wu)); weiss = max(weiss, zb * snP(v + 0.5, 1.1, 0.28, wv) * snK(r - 0.5 - a, wv));
        c = mix(asp, vec3(0.66), weiss * 0.85); c = mix(c, geh, snK(a - r, wv)); c = mix(c, vec3(0.40, 0.39, 0.37), snB(a - r - 0.1, 0.12, wv));
      } else if (vS.w > 1.5) c = geh;
      diffuseColor.rgb = c;
      if (uNacht > 0.001) {
        if (vS.w < 0.5) {
          float sp = vT.y, n = floor(L / sp + 0.5), g = L / max(n, 1.0), k0 = u / g - 0.5, k1 = floor(k0);
          for (int q = 0; q < 2; q++) { float k = clamp(k1 + float(q), 0.0, max(n, 1.0) - 1.0), du = (k + 0.5) * g - u, sd = mod(k, 2.0) < 0.5 ? 1.0 : -1.0, lo = r - 1.2; if (q == 1 && k == k1) break;
            float d = du * du + (v - sd * lo) * (v - sd * lo); snL += exp(-d / 95.0); if (vT.w > 0.5) { d = du * du + (v + sd * lo) * (v + sd * lo); snL += exp(-d / 95.0); } }
        } else snL = 0.5;
        snL = min(snL, 1.1) * mix(1.0, 0.55, vS.w < 0.5 ? snK(a - r, wv) : vS.w > 1.5 ? 1.0 : 0.0);
      }`).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.33) * snL * uNacht * 1.5;").replace("#include <aomap_fragment>", FS_FRAG);
  };
  m.customProgramCacheKey = () => "efnetz1"; return m;
}
/* Autos: ein Block mit Aufsatz. Farbe je Auto, Scheiben dunkel */
function autoGeo() {
  const P = [], N = [], C = [], box = (x, y0, y1, z0, z1, c, x2, z2a, z2b) => { const f = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]], X = x2 == null ? x : x2, A = z2a == null ? z0 : z2a, B = z2b == null ? z1 : z2b, e = (sx, oben, v) => [sx * (oben ? X : x), oben ? y1 : y0, v ? (oben ? B : z1) : (oben ? A : z0)];
    f.forEach((n) => { let q; if (n[0]) { const s = n[0]; q = s > 0 ? [e(1, 0, 1), e(1, 0, 0), e(1, 1, 0), e(1, 1, 1)] : [e(-1, 0, 0), e(-1, 0, 1), e(-1, 1, 1), e(-1, 1, 0)]; } else if (n[1]) q = [e(-1, 1, 1), e(1, 1, 1), e(1, 1, 0), e(-1, 1, 0)]; else q = n[2] > 0 ? [e(-1, 0, 1), e(1, 0, 1), e(1, 1, 1), e(-1, 1, 1)] : [e(1, 0, 0), e(-1, 0, 0), e(-1, 1, 0), e(1, 1, 0)];
      const k = n[1] ? c[1] : c[0]; [0, 1, 2, 0, 2, 3].forEach((i) => { P.push(...q[i]); N.push(...n); C.push(k, k, k); }); }); };
  box(0.9, 0.22, 0.82, -2.15, 2.15, [1, 1]); box(0.82, 0.82, 1.42, -1.5, 0.95, [0.12, 0.95], 0.68, -1.15, 0.4);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g;
}
/* Laterne: Mast und Ausleger zur Fahrbahn (+z), Leuchte als eigene Farbe (leuchtet nachts) */
function laternenGeo() {
  const P = [], N = [], C = [], box = (x0, x1, y0, y1, z0, z1, c) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed(); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]); C.push(c[0], c[1], c[2]); } };
  const G = [0.05, 0.055, 0.06]; box(-0.08, 0.08, -0.6, 7.2, -0.08, 0.08, G); box(-0.05, 0.05, 7.1, 7.22, 0, 1.9, G); box(-0.17, 0.17, 7.02, 7.14, 1.3, 2.1, [1, 0, 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g;
}
function laternenMat() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = (sh) => { sh.uniforms.uNacht = NETZ_U.uNacht; sh.fragmentShader = "uniform float uNacht;\n" + sh.fragmentShader.replace("#include <color_fragment>", "float lp = step(0.5, vColor.r); diffuseColor.rgb = mix(vColor.rgb, vec3(0.55, 0.53, 0.48), lp);").replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += lp * uNacht * vec3(3.0, 2.1, 1.15);"); };
  m.customProgramCacheKey = () => "eflat1"; return m;
}
/* Lichtpunkte für die Ferne: eine Stadt bei Nacht ist von weit oben zu sehen */
function punktMat() {
  return new THREE.ShaderMaterial({ uniforms: { uNacht: NETZ_U.uNacht, uH: { value: 1080 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "uniform float uH; varying float vA; void main() { vec4 a = modelViewMatrix * vec4(position, 1.0); float d = length(a.xyz); gl_Position = projectionMatrix * a; gl_Position.z += projectionMatrix[3][2] * 0.006; float s = 1.5 * projectionMatrix[1][1] * uH * 0.5 / d, m = 2.2 * uH / 1080.0; gl_PointSize = clamp(s, m, 14.0 * uH / 1080.0); vA = smoothstep(40.0, 260.0, d) * mix(0.35, 1.0, clamp(s / m, 0.0, 1.0)) * (1.0 - smoothstep(" + (LSICHT * 0.6).toFixed(1) + ", " + LSICHT.toFixed(1) + ", d)); }",
    fragmentShader: "uniform float uNacht; varying float vA; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.7, 0.36) * 1.3, vA * uNacht * (1.0 - r)); }" });
}
const LACK = ["#d9dbdc", "#d9dbdc", "#1d1f22", "#1d1f22", "#6c7074", "#9ba0a4", "#9ba0a4", "#274a78", "#8e1f1f", "#2f5b46", "#c7b28a", "#b8441f", "#3d6f9e", "#e0c24a"].map((c) => new THREE.Color(c));
let MAT = null;
const mats = () => MAT || (MAT = { str: strassenMat(), auto: new THREE.MeshLambertMaterial({ vertexColors: true }), lat: laternenMat(), pkt: punktMat(), gA: autoGeo(), gL: laternenGeo() });

export class Stadtnetz {
  constructor(world) { this.w = world; this.L = []; this.group = new THREE.Group(); this.group.name = "stadtnetz"; this.bl = new Map(); this.grid = new Map(); this.bb = null; this.ver = 0; this.t = 0; this.pruef = 0; }
  isEmpty() { return !this.L.length; }
  /* ---------- Städte ---------- */
  neu(name, stil) { const C = { g: "", id: "st" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name: name, stil: stil || "eu", cell: 90, ang: 0, seed: 1 + Math.floor(Math.random() * 999999), M: new Set(), N: [], E: [] }; this.L.push(C); return C; }
  weg(C) { this.L = this.L.filter((q) => q !== C); this.netzNeu(); }
  /* Gebietspinsel: Felder im Kreis dazu oder weg. Felder einer anderen Stadt bleiben dort */
  malen(C, x, z, r, weg) {
    let n = 0; const i0 = Math.floor((x - r) / MZ), i1 = Math.floor((x + r) / MZ), j0 = Math.floor((z - r) / MZ), j1 = Math.floor((z + r) / MZ), andere = this.L.filter((q) => q !== C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const dx = (i + 0.5) * MZ - x, dz = (j + 0.5) * MZ - z; if (dx * dx + dz * dz > r * r && !(i === Math.floor(x / MZ) && j === Math.floor(z / MZ))) continue; const k = mk(i, j); if (weg) { if (C.M.delete(k)) n++; } else if (!C.M.has(k) && !andere.some((q) => q.M.has(k))) { C.M.add(k); n++; } }
    return n;
  }
  hat(C, x, z) { return C.M.has(mk(Math.floor(x / MZ), Math.floor(z / MZ))); }
  an(x, z) { const k = mk(Math.floor(x / MZ), Math.floor(z / MZ)); return this.L.find((C) => C.M.has(k)) || null; }
  flaeche(C) { return C.M.size * MZ * MZ / 1e6; }
  laenge(C) { return C.E.reduce((s, e) => s + this.linie(C, e).reduce((a, p, i, L) => a + (i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0), 0); }
  mitte(C) { let x = 0, z = 0, n = 0; C.M.forEach((k) => { x += mi(k) + 0.5; z += mj(k) + 0.5; n++; }); return n ? [x / n * MZ, z / n * MZ] : null; }
  linie(C, e) { const a = C.N[e[0]], b = C.N[e[1]]; return e[3] == null ? [[a[0], a[1]], [b[0], b[1]]] : [[a[0], a[1]], [e[3], e[4]], [b[0], b[1]]]; }
  /* ---------- Erzeugen ---------- */
  /* ganz = alles neu würfeln, sonst kommen nur Straßen im noch leeren Teil des Gebiets dazu. Rückgabe: Zahl neuer Kanten */
  erzeugen(C, ganz) {
    const W = this.w, T = W.terrain, us = C.stil === "us", c = C.cell, sd = C.seed % 65521, an = C.ang * Math.PI / 180, ca = Math.cos(an), sa = Math.sin(an), bu = c, bv = us ? c * 1.7 : c * 1.12, see = W.env.wOn ? (+W.env.wY || 0) + 0.8 : -1e9;
    if (!C.M.size) { const d = C.E.length; C.N = []; C.E = []; this.netzNeu(); return -d; }
    const H = (i, j, k) => hash2(i * 3 + k * 101, j * 7 + k * 57, sd + k), zone = (W.airports || []).filter((a) => a.poly.length > 2).map((a) => { const xs = a.poly.map((p) => p[0]), zs = a.poly.map((p) => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), a.poly]; });
    const rand = (P, x, z, r) => { for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], ex = P[i][0] - ax, ez = P[i][1] - az, u = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); if (Math.hypot(x - ax - ex * u, z - az - ez * u) < r) return true; } return false; };
    const gut = (x, z, r) => { if (!this.hat(C, x, z) || !T.inside(x, z) || T.heightAt(x, z) < see) return false; for (const a of zone) if (x > a[0] - 40 && x < a[1] + 40 && z > a[2] - 40 && z < a[3] + 40 && (inPoly(a[4], x, z) || rand(a[4], x, z, 40))) return false; return W.roadDist0(x, z) > r + 3; };
    /* Gitterplatz → Welt. Europa: das Gitter ist großräumig verbogen, dazu sitzt jeder Knoten etwas neben seinem Platz */
    const ort = (u, v) => { if (!us) { const a = (fbm(u / 6.3 + 17, v / 6.3, sd, 2) - 0.5) * 3.6, b = (fbm(u / 6.3, v / 6.3 + 41, sd + 9, 2) - 0.5) * 3.6; u += a; v += b; } const x = u * bu, z = v * bv; return [x * ca + z * sa, -x * sa + z * ca]; };
    const haupt = us ? (k, ax) => ((k % (ax ? 3 : 5)) + (ax ? 3 : 5)) % (ax ? 3 : 5) === 0 : (k, ax) => { const b = Math.floor(k / 4); return k - b * 4 === Math.floor(H(b, ax, 5) * 2.99); };
    const jit = (i, j) => { if (us) return [0, 0]; const k = haupt(i, 0) || haupt(j, 1) ? 0.2 * c : 0.48 * c; return [(H(i, j, 1) - 0.5) * k, (H(i, j, 2) - 0.5) * k]; }, knoten = (i, j) => { const p = ort(i, j), q = jit(i, j); return [p[0] + q[0], p[1] + q[1]]; };   /* Hauptstraßen laufen ruhiger */
    /* Bereich des Gitters, der das Gebiet sicher überdeckt */
    let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; C.M.forEach((k) => { const x = (mi(k) + 0.5) * MZ, z = (mj(k) + 0.5) * MZ, u = (x * ca - z * sa) / bu, v = (x * sa + z * ca) / bv; i0 = Math.min(i0, u); i1 = Math.max(i1, u); j0 = Math.min(j0, v); j1 = Math.max(j1, v); }); const pd = us ? 1 : 3; i0 = Math.floor(i0) - pd; i1 = Math.ceil(i1) + pd; j0 = Math.floor(j0) - pd; j1 = Math.ceil(j1) + pd;
    const K = new Map(), id = (i, j) => i + "," + j, hole = (i, j) => { const k = id(i, j); if (K.has(k)) return K.get(k); const p = knoten(i, j), q = gut(p[0], p[1], 8) ? { k: k, i: i, j: j, x: p[0], z: p[1], A: [] } : null; K.set(k, q); return q; };
    const E = new Map(), kante = (a, b, t, mid, alt) => { const k = a.k < b.k ? a.k + "|" + b.k : b.k + "|" + a.k; if (E.has(k)) return; const e = { k: k, a: a, b: b, t: t, m: mid, alt: alt }; E.set(k, e); a.A.push(e); b.A.push(e); }, loesen = (e) => { E.delete(e.k); e.a.A = e.a.A.filter((q) => q !== e); e.b.A = e.b.A.filter((q) => q !== e); };
    const wi = (n, e) => { const q = e.m || (e.a === n ? [e.b.x, e.b.z] : [e.a.x, e.a.z]); return Math.atan2(q[1] - n.z, q[0] - n.x); }, eng = (n, w, g) => n.A.some((e) => { let d = Math.abs(wi(n, e) - w) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d < g; });
    /* vorhandenes Netz übernehmen, soweit es noch im Gebiet liegt */
    const alt0 = C.E.length; if (!ganz) { const A = C.N.map((n) => { const q = { k: id(n[2], n[3]), i: n[2], j: n[3], x: n[0], z: n[1], A: [] }; if (!this.hat(C, n[0], n[1])) return null; K.set(q.k, q); return q; }); C.E.forEach((e) => { if (A[e[0]] && A[e[1]]) kante(A[e[0]], A[e[1]], e[2], e[3] == null ? null : [e[3], e[4]], true); }); }
    const frei = (P, t) => { const r = breite(t); let y = null; for (let s = 0; s + 1 < P.length; s++) { const a = P[s], b = P[s + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 16)); for (let q = s ? 1 : 0; q <= n; q++) { const x = a[0] + (b[0] - a[0]) * q / n, z = a[1] + (b[1] - a[1]) * q / n; if (!gut(x, z, r)) return false; const h = T.heightAt(x, z); if (y != null && Math.abs(h - y) > 0.34 * 16) return false; y = h; } } return true; };
    const altK = new Set(Array.from(K.values()).filter((n) => n && n.A.length).map((n) => n.k));
    const zieh = (a, b, t, mid) => { if (!a || !b) return; const k = a.k < b.k ? a.k + "|" + b.k : b.k + "|" + a.k; if (E.has(k)) return; if (!ganz && altK.has(a.k) && altK.has(b.k)) return; const P = mid ? [[a.x, a.z], mid, [b.x, b.z]] : [[a.x, a.z], [b.x, b.z]]; if (!frei(P, t)) return; const g = us ? 0.9 : 0.62, q = mid || [b.x, b.z], q2 = mid || [a.x, a.z]; if (eng(a, Math.atan2(q[1] - a.z, q[0] - a.x), g) || eng(b, Math.atan2(q2[1] - b.z, q2[0] - b.x), g)) return; kante(a, b, t, mid); };
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const ax of [0, 1]) {
      const a = hole(i, j), b = ax ? hole(i + 1, j) : hole(i, j + 1); if (!a || !b) continue; const t = haupt(ax ? j : i, ax) ? 1 : 0; if (!us && !t && H(i, j, 11 + ax) < 0.2) continue;
      let mid = null; if (!us) { const p = ort(i + (ax ? 0.5 : 0), j + (ax ? 0 : 0.5)), q = jit(i, j), r = jit(i + (ax ? 1 : 0), j + (ax ? 0 : 1)), s = (H(i, j, 15 + ax) - 0.5) * 0.1 * c, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; mid = [p[0] + (q[0] + r[0]) / 2 - dz / l * s, p[1] + (q[1] + r[1]) / 2 + dx / l * s]; }
      zieh(a, b, t, mid);
    }
    if (!us) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const h = H(i, j, 21); if (h < 0.13) zieh(hole(i, j), hole(i + 1, j + 1), 0, null); else if (h < 0.26) zieh(hole(i + 1, j), hole(i, j + 1), 0, null); }
    /* Sackgassen: im Raster keine, in Europa bleiben wenige. Danach lose Reste weg */
    for (let hit = true, g = 0; hit && g < 40; g++) { hit = false; E.forEach((e) => { if (e.alt) return; for (const n of [e.a, e.b]) if (n.A.length === 1 && (us || H(n.i, n.j, 31) > 0.18)) { loesen(e); hit = true; return; } }); }
    { const seen = new Set(); K.forEach((n) => { if (!n || seen.has(n) || !n.A.length) return; const S = [n], L = new Set(); seen.add(n); while (S.length) { const q = S.pop(); q.A.forEach((e) => { L.add(e); const o = e.a === q ? e.b : e.a; if (!seen.has(o)) { seen.add(o); S.push(o); } }); } if (L.size < 3) L.forEach((e) => { if (!e.alt) loesen(e); }); }); }
    const N = [], nr = new Map(); C.N = N; C.E = []; const num = (n) => { if (!nr.has(n)) { nr.set(n, N.length); N.push([r1(n.x), r1(n.z), n.i, n.j]); } return nr.get(n); }; E.forEach((e) => { const q = [num(e.a), num(e.b), e.t]; if (e.m) q.push(r1(e.m[0]), r1(e.m[1])); C.E.push(q); });
    this.netzNeu(); return C.E.length - (ganz ? 0 : alt0);
  }
  /* ---------- Suche ---------- */
  netzNeu() {
    this.ver++; this.grid = new Map(); this.bb = null; const B = new Map(); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    const block = (x, z) => { const k = bk(x, z); let b = B.get(k); if (!b) B.set(k, (b = { k: k, x: (Math.floor(x / BL) + 0.5) * BL, z: (Math.floor(z / BL) + 0.5) * BL, K: [], E: [], sig: "" })); return b; };
    this.L.forEach((C) => {
      const Kn = C.N.map((n) => ({ x: n[0], z: n[1], A: [] })); C.E.forEach((e) => { const P = this.linie(C, e), q = { C: C, e: e, t: e[2], P: P, a: Kn[e[0]], b: Kn[e[1]], r: TYP[e[2]].r, h: breite(e[2]), ca: 0, cb: 0 }; q.a.A.push({ q: q, v: 0 }); q.b.A.push({ q: q, v: 1 });
        for (let s = 0; s + 1 < P.length; s++) { const a = P[s], b = P[s + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, S = { q: q, s: s, ax: a[0], az: a[1], dx: dx / l, dz: dz / l, l: l, h: q.h }, m = q.h + 42; x0 = Math.min(x0, a[0], b[0]); x1 = Math.max(x1, a[0], b[0]); z0 = Math.min(z0, a[1], b[1]); z1 = Math.max(z1, a[1], b[1]);
          for (let i = Math.floor((Math.min(a[0], b[0]) - m) / SG); i <= Math.floor((Math.max(a[0], b[0]) + m) / SG); i++) for (let j = Math.floor((Math.min(a[1], b[1]) - m) / SG); j <= Math.floor((Math.max(a[1], b[1]) + m) / SG); j++) { const k = sk(i, j); let g = this.grid.get(k); if (!g) this.grid.set(k, (g = [])); g.push(S); } }
        block((q.a.x + q.b.x) / 2, (q.a.z + q.b.z) / 2).E.push(q); });
      Kn.forEach((n) => { if (n.A.length) { this.kreuzung(n); block(n.x, n.z).K.push(n); } });
    });
    if (x1 >= x0) this.bb = [x0 - 20, z0 - 20, x1 + 20, z1 + 20];
    /* Blöcke mit gleichem Inhalt behalten ihr Netz */
    B.forEach((b) => { b.sig = b.K.map((n) => n.x + "," + n.z + ":" + n.A.map((a) => a.q.t + "" + a.q.P[a.v ? 0 : a.q.P.length - 1]).join(";")).join("|") + "#" + b.E.map((q) => q.t + ":" + q.P.join(";") + ":" + q.a.A.length + ":" + q.b.A.length).join("|"); });
    this.bl.forEach((o, k) => { const b = B.get(k); if (b && b.sig === o.sig && o.fertig) { ["fertig", "m", "hs"].forEach((q) => { b[q] = o[q]; }); } else this.leeren(o); }); this.bl = B; this.t = 0;
  }
  /* Abstand zum Rand der nächsten Stadtstraße samt Gehweg (negativ = darauf). Weiter als 40 m: nur eine untere Grenze */
  dist(x, z) {
    const b = this.bb; if (!b) return Infinity; const ox = Math.max(b[0] - x, x - b[2], 0), oz = Math.max(b[1] - z, z - b[3], 0); if (ox || oz) return Math.hypot(ox, oz); const g = this.grid.get(sk(Math.floor(x / SG), Math.floor(z / SG))); let d = 40;
    if (g) for (let i = 0; i < g.length; i++) { const S = g[i], px = x - S.ax, pz = z - S.az, u = clamp(px * S.dx + pz * S.dz, 0, S.l), a = px - S.dx * u, c = pz - S.dz * u, q = Math.sqrt(a * a + c * c) - S.h; if (q < d) d = q; } return d;
  }
  /* alle Straßenstücke im Umkreis r (für den Gebäude-Pinsel) */
  stuecke(x, z, r) { const o = new Set(); for (let i = Math.floor((x - r) / SG); i <= Math.floor((x + r) / SG); i++) for (let j = Math.floor((z - r) / SG); j <= Math.floor((z + r) / SG); j++) (this.grid.get(sk(i, j)) || []).forEach((S) => { const px = x - S.ax, pz = z - S.az, u = clamp(px * S.dx + pz * S.dz, 0, S.l); if (Math.hypot(px - S.dx * u, pz - S.dz * u) < r + 20) o.add(S); }); return Array.from(o); }
  /* ---------- Kreuzung: Arme nach Winkel, Ecken zwischen je zwei Armen (innen = Fahrbahnkante, außen = Gehwegkante), daraus wo jeder Arm beginnt ---------- */
  kreuzung(n) {
    const A = n.A; A.forEach((a) => { const P = a.q.P, p = a.v ? P[P.length - 2] : P[1], l = Math.hypot(p[0] - n.x, p[1] - n.z) || 1; a.l = l; a.d = [(p[0] - n.x) / l, (p[1] - n.z) / l]; a.n = [-a.d[1], a.d[0]]; a.w = Math.atan2(a.d[1], a.d[0]); a.c = 0.4; }); A.sort((p, q) => p.w - q.w);
    const ecke = (a, b, ra, rb) => { const k = a.d[0] * b.d[1] - a.d[1] * b.d[0], px = a.n[0] * ra, pz = a.n[1] * ra, qx = -b.n[0] * rb, qz = -b.n[1] * rb; if (Math.abs(k) > 0.2) { const s = ((qx - px) * b.d[1] - (qz - pz) * b.d[0]) / k, t = ((qx - px) * a.d[1] - (qz - pz) * a.d[0]) / k, x = px + a.d[0] * s, z = pz + a.d[1] * s; if (Math.hypot(x, z) < 3.2 * Math.max(ra, rb)) return [x, z, s, t]; } return [(px + qx) / 2, (pz + qz) / 2, 0, 0]; };
    n.ecken = []; if (A.length > 1) A.forEach((a, i) => { const b = A[(i + 1) % A.length], ei = ecke(a, b, a.q.r, b.q.r), ea = ecke(a, b, a.q.h, b.q.h); n.ecken.push({ a: a, b: b, i: ei, o: ea }); a.c = Math.max(a.c, ei[2] + 0.3, ea[2] + 0.3); b.c = Math.max(b.c, ei[3] + 0.3, ea[3] + 0.3); });
    A.forEach((a) => { a.c = Math.min(a.c, a.l * (a.q.P.length > 2 ? 0.85 : 0.45)); if (a.v) a.q.cb = a.c; else a.q.ca = a.c; });
  }
  /* ---------- Bauen ---------- */
  leeren(b) { if (b.m) b.m.forEach((m) => { this.group.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); }); b.m = null; b.fertig = false; }
  hoehen(b) { const T = this.w.terrain, L = []; b.K.forEach((n) => L.push(T.heightAt(n.x, n.z))); b.E.forEach((q) => q.P.forEach((p, i) => { if (i) { const a = q.P[i - 1]; L.push(T.heightAt((a[0] + p[0]) / 2, (a[1] + p[1]) / 2)); } })); return L; }
  /* Gelände geändert: nach kurzer Ruhe nur die Blöcke neu, deren Höhen sich bewegt haben */
  dirty() { this.pruef = performance.now() + 350; }
  bauen(b) {
    this.leeren(b); const T = this.w.terrain, M = mats(), P = [], N = [], S = [], U = [], I = [], X = b.x, Z = b.z, tl = T.tileAt ? T.tileAt(X, Z) : null, c0 = tl ? tl.cell : T.cell, c = c0 * Math.max(1, Math.ceil(8 / c0)), gx = tl ? tl.ox + tl.org : T.org, gz = tl ? tl.oz + tl.org : T.org, Y = (x, z) => T.heightAt(x, z) + LIFT;
    /* konvexes Vieleck [[x, z, u, v], …] aufs Gelände legen: an Gitterlinien und Diagonalen schneiden, außer es liegt ohnehin in einer Ebene */
    const teil = (Q, f) => { const a = [], d = []; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], s = f(p), t = f(q); if (s >= 0) a.push(p); if (s <= 0) d.push(p); if ((s > 0 && t < 0) || (s < 0 && t > 0)) { const k = s / (s - t), m = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, p[3] + (q[3] - p[3]) * k]; a.push(m); d.push(m); } } return [a, d]; };
    const raus = (Q, L, art, t4) => { const o = P.length / 3, y = Q.map((p) => Y(p[0], p[1])); let nx = 0, ny = 0, nz = 0; for (let i = 1; i + 1 < Q.length; i++) { const ax = Q[i][0] - Q[0][0], ay = y[i] - y[0], az = Q[i][1] - Q[0][1], bx = Q[i + 1][0] - Q[0][0], by = y[i + 1] - y[0], bz = Q[i + 1][1] - Q[0][1]; nx += ay * bz - az * by; ny += az * bx - ax * bz; nz += ax * by - ay * bx; } const um = ny < 0; if (um) { nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz) || 1; if (l < 1e-5) return; Q.forEach((p, i) => { P.push(p[0] - X, y[i], p[1] - Z); N.push(nx / l, ny / l, nz / l); S.push(p[2], p[3], L, art); U.push(t4[0], t4[1], t4[2], t4[3]); }); for (let i = 1; i + 1 < Q.length; i++) um ? I.push(o, o + i + 1, o + i) : I.push(o, o + i, o + i + 1); };
    const legen = (Q, L, art, t4) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; Q.forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }); let L1 = [Q], n = 0; const e = 1e-4, zer = (f) => { const o = []; L1.forEach((q) => { teil(q, f).forEach((s) => { if (s.length > 2) o.push(s); }); }); L1 = o; n++; };
      for (let i = Math.floor((x0 - gx) / c + e) + 1; gx + i * c < x1 - 0.01; i++) zer((p) => p[0] - gx - i * c); for (let j = Math.floor((z0 - gz) / c + e) + 1; gz + j * c < z1 - 0.01; j++) zer((p) => p[1] - gz - j * c);
      const o = []; L1.forEach((q) => { let mx = 0, mz = 0; q.forEach((p) => { mx += p[0]; mz += p[1]; }); mx /= q.length; mz /= q.length; const i = Math.floor((mx - gx) / c), j = Math.floor((mz - gz) / c), ux = gx + i * c, uz = gz + j * c, f = c === c0 && ((i + j) & 1) ? (p) => p[0] - ux + p[1] - uz - c : (p) => p[0] - ux - (p[1] - uz); teil(q, f).forEach((s) => { if (s.length > 2) o.push(s); }); });
      /* eben genug (5 cm)? Dann ein Stück statt vieler */
      if (o.length > 1) { const a = Q[0], h0 = Y(a[0], a[1]); let b1 = Q[1], b2 = Q[2], k = (b1[0] - a[0]) * (b2[1] - a[1]) - (b1[1] - a[1]) * (b2[0] - a[0]); if (Math.abs(k) > 0.5) { const h1 = Y(b1[0], b1[1]) - h0, h2 = Y(b2[0], b2[1]) - h0; if (o.every((q) => q.every((p) => { const px = p[0] - a[0], pz = p[1] - a[1], s = (px * (b2[1] - a[1]) - pz * (b2[0] - a[0])) / k, t = (pz * (b1[0] - a[0]) - px * (b1[1] - a[1])) / k; return Math.abs(h0 + s * h1 + t * h2 - Y(p[0], p[1])) < 0.05; }))) { raus(Q, L, art, t4); return; } } }
      o.forEach((q) => raus(q, L, art, t4));
    };
    const autos = [], lat = [], pkt = [], V = new THREE.Vector3(), nn = new THREE.Vector3(), q0 = new THREE.Quaternion(), mm = new THREE.Matrix4(), ex = new THREE.Vector3(), ez = new THREE.Vector3();
    b.K.forEach((n) => {
      const A = n.A, w = (p) => [n.x + p[0], n.z + p[1], 0, 0], am = (a, s, v) => w([a.d[0] * s + a.n[0] * v, a.d[1] * s + a.n[1] * v]), nul = [4, 30, 0, 0];
      if (A.length === 1) { const a = A[0]; legen([am(a, a.c, a.q.h), am(a, a.c, -a.q.h), am(a, -a.q.h + a.q.r, -a.q.h), am(a, -a.q.h + a.q.r, a.q.h)], 0, 2, nul); return; }
      n.ecken.forEach((e) => { const a = e.a, d = e.b, m = [n.x, n.z, 0, 0], ci = w(e.i), co = w(e.o); legen([m, am(a, a.c, -a.q.r), am(a, a.c, a.q.r)], 0, 1, nul); legen([m, am(a, a.c, a.q.r), ci], 0, 1, nul); legen([m, ci, am(d, d.c, -d.q.r)], 0, 1, nul); legen([am(a, a.c, a.q.r), am(a, a.c, a.q.h), co, ci], 0, 2, nul); legen([ci, co, am(d, d.c, -d.q.h), am(d, d.c, -d.q.r)], 0, 2, nul); });
    });
    b.E.forEach((q) => {
      /* Mittellinie zwischen den Kreuzungen, am Knick auf Gehrung */
      const R = q.P.map((p) => [p[0], p[1]]), m = R.length, d = []; for (let i = 0; i + 1 < m; i++) { const l = Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]) || 1; d.push([(R[i + 1][0] - R[i][0]) / l, (R[i + 1][1] - R[i][1]) / l]); }
      R[0] = [R[0][0] + d[0][0] * q.ca, R[0][1] + d[0][1] * q.ca]; R[m - 1] = [R[m - 1][0] - d[m - 2][0] * q.cb, R[m - 1][1] - d[m - 2][1] * q.cb]; const U0 = [0]; for (let i = 1; i < m; i++) U0.push(U0[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1])); const L = U0[m - 1]; if (L < 1) return;
      const quer = R.map((p, i) => { const a = d[Math.max(0, i - 1)], e = d[Math.min(m - 2, i)], ux = a[0] + e[0], uz = a[1] + e[1], l = Math.hypot(ux, uz) || 1, k = 1 / Math.max(0.6, (ux * a[0] + uz * a[1]) / l); return [-uz / l * k, ux / l * k]; }), sp = q.t ? 30 : 27, zeb = (q.a.A.length > 2 && L > 14 ? 1 : 0) + (q.b.A.length > 2 && L > 14 ? 2 : 0), t4 = [q.r, sp, zeb, q.t], h = q.h;
      for (let i = 0; i + 1 < m; i++) { const l = U0[i + 1] - U0[i], st = Math.max(1, Math.ceil(l / 48)); for (let k = 0; k < st; k++) { const pt = (f, v) => { const x = R[i][0] + (R[i + 1][0] - R[i][0]) * f, z = R[i][1] + (R[i + 1][1] - R[i][1]) * f, nx = quer[i][0] + (quer[i + 1][0] - quer[i][0]) * f, nz = quer[i][1] + (quer[i + 1][1] - quer[i][1]) * f; return [x + nx * v, z + nz * v, U0[i] + l * f, v]; }; legen([pt(k / st, h), pt(k / st, -h), pt((k + 1) / st, -h), pt((k + 1) / st, h)], L, 0, t4); } }
      /* Autos und Laternen entlang der Strecke */
      const bei = (u, v) => { let i = 0; while (i < m - 2 && u > U0[i + 1]) i++; const f = (u - U0[i]) / (U0[i + 1] - U0[i] || 1); return { x: R[i][0] + (R[i + 1][0] - R[i][0]) * f - d[i][1] * v, z: R[i][1] + (R[i + 1][1] - R[i][1]) * f + d[i][0] * v, d: d[i] }; }, zu = (x) => hash2(Math.round(R[0][0] * 3) + x * 13, Math.round(R[0][1] * 3) + x * 5, 77);
      let z = 0; [1, -1].forEach((sd) => { for (let u = zeb & 1 ? 9.5 : 4; u < L - (zeb & 2 ? 9.5 : 4); u += 5.9) { const r = zu(++z); if (r > 0.8) continue; const p = bei(u + (r - 0.4) * 0.9, sd * (q.r - 1.12)); T.normalAt(p.x, p.z, nn); ez.set(-p.d[0] * sd, 0, -p.d[1] * sd); if (zu(z + 500) < 0.12) ez.negate(); ez.addScaledVector(nn, -ez.dot(nn)).normalize(); ex.crossVectors(nn, ez).normalize(); const g = 0.94 + 0.14 * zu(z + 900); mm.makeBasis(ex, nn, ez); mm.scale(V.set(g, g + (r < 0.1 ? 0.28 : 0), g)); mm.setPosition(p.x - X, T.heightAt(p.x, p.z) + 0.05, p.z - Z); autos.push([mm.toArray(), LACK[Math.floor(zu(z + 1300) * LACK.length)]]); } });
      const n = Math.max(1, Math.floor(L / sp + 0.5)), g = L / n; if (L > 12) for (let k = 0; k < n; k++) (q.t ? [1, -1] : [k % 2 ? -1 : 1]).forEach((sd) => { const p = bei((k + 0.5) * g, sd * (q.r + 0.7)), y = T.heightAt(p.x, p.z); q0.setFromAxisAngle(V.set(0, 1, 0), Math.atan2(p.d[1] * sd, -p.d[0] * sd)); mm.compose(V.set(p.x - X, y, p.z - Z), q0, ex.set(1, 1, 1)); lat.push(mm.toArray()); pkt.push(p.x - X + p.d[1] * sd * 1.7, y + 7.05, p.z - Z - p.d[0] * sd * 1.7); });
    });
    b.m = []; const dazu = (m, art) => { m.position.set(X, 0, Z); m.updateMatrix(); m.matrixAutoUpdate = false; m.userData.art = art; m.userData.stadt = true; this.group.add(m); b.m.push(m); return m; };
    if (I.length) { const g = new THREE.BufferGeometry(), a = (n, v, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(v), k)); a("position", P, 3); a("normal", N, 3); a("aS", S, 4); a("aT", U, 4); g.setIndex(P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1)); g.computeBoundingSphere(); const m = dazu(new THREE.Mesh(g, M.str), 0); m.renderOrder = -1.8; m.receiveShadow = true; }
    const inst = (L, g, mat, art) => { if (!L.length) return null; const m = new THREE.InstancedMesh(g, mat, L.length); L.forEach((q, i) => { m.instanceMatrix.array.set(art === 1 ? q[0] : q, i * 16); if (art === 1) m.setColorAt(i, q[1]); }); m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; return dazu(m, art); };
    inst(autos, M.gA, M.auto, 1); inst(lat, M.gL, M.lat, 2); if (pkt.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pkt, 3)); g.computeBoundingSphere(); const m = dazu(new THREE.Points(g, M.pkt), 3); m.renderOrder = 3; }
    b.fertig = true; b.hs = this.hoehen(b); b.zahl = { dreiecke: I.length / 3, autos: autos.length, laternen: lat.length };
  }
  /* jedes Bild */
  update() {
    if (!this.bl.size) return; const t = performance.now(), E = this.w.engine, cam = E.camera.position; if (MAT) MAT.pkt.uniforms.uH.value = (E.vh || 1080) * E.renderer.getPixelRatio();
    if (this.pruef && t > this.pruef) { this.pruef = 0; this.bl.forEach((b) => { if (b.fertig && this.hoehen(b).some((h, i) => Math.abs(h - b.hs[i]) > 0.02)) b.alt = true; }); this.t = 0; }
    const far = Math.max(SICHT, this.w.sichtEd ? Math.min(this.w.sichtEd, 30000) : 0), nacht = NETZ_U.uNacht.value > 0.01;
    if (t - this.t > 200 || this.offen) {
      this.t = t; const L = []; this.bl.forEach((b) => { const d = Math.hypot(Math.max(0, Math.abs(cam.x - b.x) - BL / 2), Math.max(0, Math.abs(cam.z - b.z) - BL / 2), Math.max(0, cam.y - ((b.hs && b.hs[0]) || 0) - 50)); b.d = d; if ((!b.fertig || b.alt) && d < Math.max(far, LSICHT)) L.push(b); else if (b.fertig && d > LSICHT + 4000 && d > far * 1.3) this.leeren(b);
        if (b.m) b.m.forEach((m) => { const a = m.userData.art; m.visible = a === 0 ? d < far : a === 3 ? nacht && d < LSICHT : d < (a === 1 ? NAH : NAH * 1.2); }); });
      L.sort((a, b) => a.d - b.d); this.offen = L.length > 0; const t0 = performance.now(); for (const b of L) { b.alt = false; this.bauen(b); this.t = 0; if (performance.now() - t0 > 6) break; }
    }
  }
  /* ---------- Speichern ---------- */
  /* Maske als Streifen: f(Stadt, Reihe, Anfang, Länge) */
  toMaske(f, nur) { (nur ? [nur] : this.L).forEach((C) => { const R = new Map(); C.M.forEach((k) => { const j = mj(k); let a = R.get(j); if (!a) R.set(j, (a = [])); a.push(mi(k)); }); Array.from(R.keys()).sort((a, b) => a - b).forEach((j) => { const a = R.get(j).sort((p, q) => p - q); for (let i = 0; i < a.length;) { let l = 1; while (i + l < a.length && a[i + l] === a[i] + l) l++; f(C, j, a[i], l); i += l; } }); }); }
  clear() { this.L = []; this.netzNeu(); }
  toJSON() {
    return this.L.map((C) => { const m = []; this.toMaske((c, j, a, l) => m.push(j, a, l), C);
      return { g: C.g, id: C.id, name: C.name, stil: C.stil, cell: C.cell, ang: C.ang, seed: C.seed, m: m, n: [].concat(...C.N), e: [].concat(...C.E.map((e) => [e[0], e[1], e[2], e[3] == null ? null : e[3], e[4] == null ? null : e[4]])) }; });
  }
  fromJSON(o) {
    this.L = (Array.isArray(o) ? o : []).map((c, q) => { const C = { g: c.g || "", id: String(c.id || "st" + q), name: String(c.name || "Stadt"), stil: c.stil === "us" ? "us" : "eu", cell: clamp(+c.cell || 90, 50, 300), ang: +c.ang || 0, seed: c.seed | 0, M: new Set(), N: [], E: [] }, m = c.m || [], n = c.n || [], e = c.e || []; for (let i = 0; i + 2 < m.length; i += 3) for (let k = 0; k < m[i + 2]; k++) C.M.add(mk(m[i + 1] + k, m[i])); for (let i = 0; i + 3 < n.length; i += 4) C.N.push([+n[i], +n[i + 1], n[i + 2], n[i + 3]]); for (let i = 0; i + 4 < e.length; i += 5) if (C.N[e[i]] && C.N[e[i + 1]]) C.E.push(e[i + 3] == null ? [e[i], e[i + 1], e[i + 2] ? 1 : 0] : [e[i], e[i + 1], e[i + 2] ? 1 : 0, +e[i + 3], +e[i + 4]]); return C; });
    this.netzNeu();
  }
}
