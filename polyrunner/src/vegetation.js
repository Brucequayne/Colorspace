// ===== vegetation.js · Vegetation (seit v0.28): der Gras-Pinsel aus Leaarn – Halm-Gras, Blumen, Wind, Pinsel-Gruppen mit Wahrscheinlichkeiten =====
// Übernommen aus Leaarn (vegetation.js + Halm-Modelle aus models.js), angepasst an PolyRunner:
//  · Pflanzen wachsen auf dem Gelände und auf Strukturen (Dächer, Plattformen, Rampen). Je Pflanze [x, z, Drehung, Größe, y];
//    y = TER heißt „folgt dem Gelände“ (beim Formen wandert sie mit), sonst feste Höhe auf einer Struktur.
//  · Nur Gras und Blumen (keine Kollision, die Figur läuft hindurch). Bäume und Steine bräuchten Kollision – später.
//  · Wind läuft mit fester Stärke (PolyRunner hat keine Wind-Einstellung), Sichtweite in Kacheln wie in Leaarn.
import * as THREE from "three";
import { L2, PRU, clamp, DEG } from "pru/core.js";
import { hash2 } from "pru/terrain.js";

export const TER = -9999;
const tl = (o) => (o ? o[PRU.lang] || o.de : "");
export const TYPES = {
  grass: { n: L2("Gras", "Grass"), sp: 0.38, sway: 2.2 },
  grasslong: { n: L2("Hohes Gras", "Tall grass"), sp: 0.42, sway: 2.6 },
  grassdry: { n: L2("Trockenes Gras", "Dry grass"), sp: 0.4, sway: 2.2 },
  grassshort: { n: L2("Kurzes Gras", "Short grass"), sp: 0.34, sway: 1.4 },
  grassdark: { n: L2("Dunkles Gras", "Dark grass"), sp: 0.38, sway: 2.2 },
  flowers: { n: L2("Blumen", "Flowers"), sp: 0.45, sway: 2 }
};
export const DEFAULT_GROUPS = [
  { id: "g3", n: "Wiese", items: [{ t: "grass", p: 40 }, { t: "grassshort", p: 25 }, { t: "grasslong", p: 15 }, { t: "grassdry", p: 8 }, { t: "flowers", p: 12 }], dens: 55, smin: 0.8, smax: 1.3, slopeMin: 0, slope: 35 },
  { id: "g5", n: "Wildes Gras", items: [{ t: "grasslong", p: 45 }, { t: "grass", p: 25 }, { t: "grassdark", p: 15 }, { t: "grassdry", p: 15 }], dens: 75, smin: 0.85, smax: 1.4, slopeMin: 0, slope: 40 },
  { id: "g7", n: "Kurzer Rasen", items: [{ t: "grassshort", p: 70 }, { t: "grass", p: 30 }], dens: 90, smin: 0.8, smax: 1.15, slopeMin: 0, slope: 40 }
];
const TILE = 32;   // Kachelgröße (m) für die Sichtweite

// ---------- Modelle: Gras aus Halmen (aus Leaarn models.js) ----------
function blades(o) {
  const P = [], C = [], N = [], c0 = new THREE.Color(o.c0), c1 = new THREE.Color(o.c1), seed = o.seed;
  let k = 0; const R = () => hash2(k++, 5, seed);
  for (let b = 0; b < o.n; b++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * o.spread, bx = Math.cos(a) * rr, bz = Math.sin(a) * rr;
    const h = o.h0 + R() * (o.h1 - o.h0), w = o.w * (0.7 + R() * 0.6), ang = R() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang);
    const la = a + (R() - 0.5) * 1.2, lean = (0.15 + R() * 0.35) * h, lx = Math.cos(la) * lean, lz = Math.sin(la) * lean;
    const v = (f, y, s2) => [bx + ca * f * w * s2 + lx * y * y, y * h, bz + sa * f * w * s2 + lz * y * y];
    const b1 = v(-0.5, 0, 1), b2 = v(0.5, 0, 1), m1 = v(-0.5, 0.55, 0.62), m2 = v(0.5, 0.55, 0.62), tp = v(0, 1, 0);
    const shade = 0.85 + R() * 0.3, col = (y) => { const c = c0.clone().lerp(c1, y).multiplyScalar(shade); return [c.r, c.g, c.b]; };
    const tri = (A, ya, B, yb, Cc, yc) => { P.push(...A, ...B, ...Cc); C.push(...col(ya), ...col(yb), ...col(yc)); for (let q = 0; q < 3; q++) N.push(0, 1, 0); };
    tri(b1, 0, b2, 0, m2, 0.55); tri(b1, 0, m2, 0.55, m1, 0.55); tri(m1, 0.55, m2, 0.55, tp, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
function part(geo, color, m, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
  const p = g.attributes.position, c = new THREE.Color(color), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) { const v = 0.9 + hash2(i, 9, seed || 0) * 0.16; for (let q = 0; q < 3; q++) { col[(i + q) * 3] = c.r * v; col[(i + q) * 3 + 1] = c.g * v; col[(i + q) * 3 + 2] = c.b * v; } }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.deleteAttribute("uv"); g.computeVertexNormals(); return g;
}
const M = (x, y, z, s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
function joinGeo(list) {
  let n = 0; list.forEach((g) => { n += g.attributes.position.count; });
  const out = new THREE.BufferGeometry();
  ["position", "color", "normal"].forEach((k) => { const c = new Float32Array(n * 3); let o = 0; list.forEach((g) => { c.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }); out.setAttribute(k, new THREE.BufferAttribute(c, 3)); });
  out.computeBoundingSphere(); out.computeBoundingBox(); return out;
}
const MODELS = {
  grass: () => blades({ n: 16, h0: 0.35, h1: 0.62, w: 0.06, spread: 0.32, c0: "#4E8A34", c1: "#8DC459", seed: 21 }),
  grasslong: () => blades({ n: 18, h0: 0.6, h1: 1.1, w: 0.065, spread: 0.38, c0: "#4A8432", c1: "#97C660", seed: 22 }),
  grassdry: () => blades({ n: 14, h0: 0.4, h1: 0.78, w: 0.06, spread: 0.34, c0: "#5E8A36", c1: "#A9C463", seed: 23 }),
  grassshort: () => blades({ n: 20, h0: 0.14, h1: 0.3, w: 0.055, spread: 0.3, c0: "#569638", c1: "#A0D466", seed: 24 }),
  grassdark: () => blades({ n: 16, h0: 0.4, h1: 0.72, w: 0.065, spread: 0.34, c0: "#2F6B2C", c1: "#5E9E47", seed: 25 }),
  flowers: () => {
    const g = blades({ n: 10, h0: 0.3, h1: 0.5, w: 0.05, spread: 0.3, c0: "#447E2C", c1: "#86BC55", seed: 26 }), L = [g], cols = ["#E8D24A", "#E07AA0", "#F1F0EA", "#8A7CE0"];
    for (let i = 0; i < 5; i++) { const a = i * 1.3, r = 0.08 + (i % 3) * 0.08; L.push(part(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 3), "#5E8A3A", M(Math.cos(a) * r, 0.25, Math.sin(a) * r, 1), 30 + i)); L.push(part(new THREE.OctahedronGeometry(0.06, 0), cols[i % 4], M(Math.cos(a) * r, 0.52, Math.sin(a) * r, 1), 40 + i)); }
    return joinGeo(L);
  }
};

export class Vegetation {
  constructor(world) {
    this.world = world; this.group = new THREE.Group();
    this.inst = {}; this.meshes = {}; this.dirty = {}; this.grid = new Map();
    this.groups = JSON.parse(JSON.stringify(DEFAULT_GROUPS));
    this.time = { value: 0 }; this.wind = { value: 0.4 }; this.windDir = { value: new THREE.Vector2(0.6, 0.8) };
    this.dist = { value: 110 }; this.limit = true; this.geo = {}; this.mat = {};
    Object.keys(TYPES).forEach((k) => { this.inst[k] = []; });
  }
  name(k) { return tl(TYPES[k].n); }
  geoOf(k) { if (!this.geo[k]) this.geo[k] = MODELS[k](); return this.geo[k]; }
  // Material wie in Leaarn: Halme beidseitig, Rückseiten nicht abdunkeln, Wind im Shader, Kleinkram schrumpft am Rand der Sichtweite weg
  matOf(k) {
    if (this.mat[k]) return this.mat[k];
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), sway = TYPES[k].sway, U = this;
    m.emissive = new THREE.Color(0x10180A);
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - 1\.0/, "1.0"));
      sh.uniforms.uTime = U.time; sh.uniforms.uWind = U.wind; sh.uniforms.uWindDir = U.windDir; sh.uniforms.uDist = U.dist;
      sh.vertexShader = "uniform float uTime;uniform float uWind;uniform vec2 uWindDir;uniform float uDist;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float gd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); transformed *= 1.0 - smoothstep(uDist * 0.8, uDist, gd); }\n" +
        "float wph = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;\nfloat wy = max(0.0, position.y);\nfloat wk = wy * uWind * " + sway.toFixed(2) + ";\n" +
        "float gust = 0.6 + 0.4 * sin(uTime * 0.7 + dot(instanceMatrix[3].xz, uWindDir) * 0.05);\n" +
        "vec2 wo = uWindDir * (0.035 + sin(uTime * 1.9 + wph) * 0.03) * gust + vec2(-uWindDir.y, uWindDir.x) * sin(uTime * 3.1 + wph * 1.7) * 0.012;\n" +
        "vec3 wl = (inverse(mat3(instanceMatrix)) * vec3(wo.x, 0.0, wo.y)) * wk;\ntransformed += wl;\n#endif");
    };
    m.customProgramCacheKey = () => "pru-veg-" + k;
    return (this.mat[k] = m);
  }
  // Raster für Abstände: 2-m-Felder, Einträge [Typ, x, z, Größe, y]
  key(x, z) { return Math.floor(x / 2) + "," + Math.floor(z / 2); }
  yOf(y, x, z) { return y === TER ? this.world.terrain.heightAt(x, z) : y; }
  addGrid(k, i) { const a = this.inst[k], gk = this.key(a[i], a[i + 1]); let l = this.grid.get(gk); if (!l) this.grid.set(gk, (l = [])); l.push(k, a[i], a[i + 1], a[i + 3], this.yOf(a[i + 4], a[i], a[i + 1])); }
  rebuildGrid() { this.grid.clear(); Object.keys(this.inst).forEach((k) => { const a = this.inst[k]; for (let i = 0; i < a.length; i += 5) this.addGrid(k, i); }); }
  free(x, y, z, sp, f) {
    f = f == null ? 1 : f;
    const r = Math.ceil((sp * Math.max(1, f) + 3) / 2), gx = Math.floor(x / 2), gz = Math.floor(z / 2);
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const l = this.grid.get((gx + a) + "," + (gz + b)); if (!l) continue;
      for (let i = 0; i < l.length; i += 5) {
        if (Math.abs(l[i + 4] - y) > 0.5) continue;   // andere Ebene (Dach über dem Boden)
        const s = Math.max(sp, TYPES[l[i]].sp) * f, dx = l[i + 1] - x, dz = l[i + 2] - z; if (dx * dx + dz * dz < s * s) return false;
      }
    }
    return true;
  }
  pick(g, R) {
    let sum = 0; g.items.forEach((it) => { if (TYPES[it.t]) sum += Math.max(0, it.p); });
    if (sum <= 0) return null; let v = R() * sum;
    for (const it of g.items) { if (!TYPES[it.t]) continue; v -= Math.max(0, it.p); if (v <= 0) return it.t; }
    return null;
  }
  // Pinseln (wie Leaarn): Anzahl aus Dichte (je 100 m²) × Fläche × Zeit. Jede Pflanze sucht die Oberfläche unter sich
  // (Gelände oder Struktur) in der Nähe der Pinselhöhe; Hangneigung muss zwischen slopeMin und slope liegen.
  paint(g, hit, r, dt, R) {
    this.acc = (this.acc || 0) + g.dens / 100 * Math.PI * r * r * dt * 1.4;
    let n = Math.floor(this.acc); this.acc -= n; n = Math.min(n, 600);
    const cmin = Math.cos(g.slope * DEG), cmax = Math.cos((g.slopeMin || 0) * DEG) + 1e-6;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r, px = hit.x + Math.cos(a) * d, pz = hit.z + Math.sin(a) * d, k = this.pick(g, R);
      if (!k) continue;
      const S = this.world.surfaceAt(px, pz, hit.y + Math.max(1, r * 0.6), Math.max(2, r * 1.2)); if (!S) continue;
      if (Math.abs(S.y - hit.y) > Math.max(1, r * 0.6) || S.n.y < cmin || S.n.y > cmax) continue;
      if (!this.free(px, S.y, pz, TYPES[k].sp, g.sp == null ? 1 : g.sp)) continue;
      this.add(k, px, pz, R() * 6.2, g.smin + R() * (g.smax - g.smin), S.terrain ? TER : Math.round(S.y * 1000) / 1000);
    }
  }
  add(k, x, z, rot, s, y) { const a = this.inst[k]; a.push(x, z, rot, s, y); this.addGrid(k, a.length - 5); this.dirty[k] = true; }
  erase(x, y, z, r, only) {
    let hit = false;
    Object.keys(this.inst).forEach((k) => {
      if (only && only.indexOf(k) < 0) return;
      const a = this.inst[k], o = [];
      for (let i = 0; i < a.length; i += 5) { const dx = a[i] - x, dz = a[i + 1] - z, dy = this.yOf(a[i + 4], a[i], a[i + 1]) - y; if (dx * dx + dz * dz > r * r || Math.abs(dy) > Math.max(1, r * 0.6)) o.push(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]); }
      if (o.length !== a.length) { this.inst[k] = o; this.dirty[k] = true; hit = true; }
    });
    if (hit) this.rebuildGrid();
    return hit;
  }
  // Nach dem Löschen einer Struktur: Pflanzen in ihrem Bereich, die keine Oberfläche mehr unter sich haben, entfernen
  revalidate(box) {
    let hit = false;
    Object.keys(this.inst).forEach((k) => {
      const a = this.inst[k], o = [];
      for (let i = 0; i < a.length; i += 5) {
        const x = a[i], z = a[i + 1], y = a[i + 4];
        if (y !== TER && x >= box.min.x - 0.1 && x <= box.max.x + 0.1 && z >= box.min.z - 0.1 && z <= box.max.z + 0.1) { const S = this.world.surfaceAt(x, z, y + 0.25, 0.5); if (!S || Math.abs(S.y - y) > 0.06) { hit = true; continue; } }
        o.push(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]);
      }
      if (o.length !== a.length) { this.inst[k] = o; this.dirty[k] = true; }
    });
    if (hit) this.rebuildGrid();
  }
  count() { let n = 0; Object.keys(this.inst).forEach((k) => { n += this.inst[k].length / 5; }); return n; }
  refresh(all) { if (all) this.rebuildGrid(); Object.keys(this.inst).forEach((k) => { if (all || this.dirty[k]) this.build(k); }); }
  // Bauen: Instanzen je Typ in Kacheln (TILE m), damit entfernte Kacheln ausgeblendet werden können
  build(k) {
    this.dirty[k] = false;
    const old = this.meshes[k]; if (old) old.forEach((m) => { this.group.remove(m); m.dispose(); });
    const a = this.inst[k]; this.meshes[k] = [];
    if (!a.length) return;
    const B = new Map();
    for (let i = 0; i < a.length; i += 5) { const key = Math.floor(a[i] / TILE) + "," + Math.floor(a[i + 1] / TILE); let l = B.get(key); if (!l) B.set(key, (l = [])); l.push(i); }
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), p = new THREE.Vector3();
    B.forEach((l, key) => {
      const m = new THREE.InstancedMesh(this.geoOf(k), this.matOf(k), l.length), kk = key.split(",").map(Number);
      l.forEach((i, j) => { q.setFromAxisAngle(up, a[i + 2]); sc.setScalar(a[i + 3]); p.set(a[i], this.yOf(a[i + 4], a[i], a[i + 1]) - 0.04 * a[i + 3], a[i + 1]); mx.compose(p, q, sc); m.setMatrixAt(j, mx); });
      m.castShadow = false; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.cx = (kk[0] + 0.5) * TILE; m.userData.cz = (kk[1] + 0.5) * TILE; m.raycast = () => {};
      this.group.add(m); this.meshes[k].push(m);
    });
    this.culled = null;
  }
  setLimit(b) { this.limit = b; this.culled = null; }
  cull(cam) {
    const lim = this.limit ? this.dist.value : 1e6, key = Math.round(cam.x / 6) + "," + Math.round(cam.z / 6) + "," + lim;
    if (key === this.culled) return; this.culled = key;
    const r = lim + TILE * 0.75;
    Object.keys(this.meshes).forEach((k) => (this.meshes[k] || []).forEach((m) => { m.visible = Math.hypot(m.userData.cx - cam.x, m.userData.cz - cam.z) < r; }));
  }
  update(dt, cam) { this.time.value += dt; this.refresh(false); if (cam) this.cull(cam); }
  toJSON() {
    const o = {}; let any = false;
    Object.keys(this.inst).forEach((k) => { if (this.inst[k].length) { any = true; o[k] = this.inst[k].map((v, i) => (i % 5 === 4 ? v : i % 5 < 2 ? Math.round(v * 100) / 100 : Math.round(v * 100) / 100)); } });
    const custom = JSON.stringify(this.groups) !== JSON.stringify(DEFAULT_GROUPS);
    return any || custom ? { inst: o, groups: this.groups } : null;
  }
  fromJSON(o) {
    Object.keys(this.inst).forEach((k) => { this.inst[k] = []; });
    if (o && o.inst) Object.keys(o.inst).forEach((k) => { if (this.inst[k] && Array.isArray(o.inst[k])) this.inst[k] = o.inst[k].slice(0, Math.floor(o.inst[k].length / 5) * 5); });
    this.groups = o && o.groups && o.groups.length ? o.groups : JSON.parse(JSON.stringify(DEFAULT_GROUPS));
    this.refresh(true);
  }
  dispose() { Object.keys(this.meshes).forEach((k) => (this.meshes[k] || []).forEach((m) => { this.group.remove(m); m.dispose(); })); Object.values(this.geo).forEach((g) => g.dispose()); Object.values(this.mat).forEach((m) => m.dispose()); }
}
