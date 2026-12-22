// ===== veg.js · Vegetation (seit v0.22): Gras-Pinsel mit dem Gras aus Raycrr =====
// Instanzen je Typ als flache Liste [x, z, drehung, größe, …] im Map-Format (map.veg). Gras wächst nur auf dem Gelände,
// nicht in Formen. Dargestellt als InstancedMesh in Kacheln (Sichtweite), mit Wind. Kein Einfluss auf Kollision, Schüsse und Backen.
import * as THREE from "three";
import { L2, clamp, DEG } from "riv/core.js";

// Halm-Büschel aus Raycrr (models.js blades): Halme mit Knick, Farbverlauf unten → oben
function hash2(a, b, s) { const v = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); }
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
  g.computeBoundingSphere(); return g;
}
export const VEG = {
  grass: { n: L2("Gras", "Grass"), sp: 0.38, sway: 2.2, g: () => blades({ n: 16, h0: 0.35, h1: 0.62, w: 0.06, spread: 0.32, c0: "#4E8A34", c1: "#8DC459", seed: 21 }) },
  grassshort: { n: L2("Kurzes Gras", "Short grass"), sp: 0.34, sway: 1.4, g: () => blades({ n: 20, h0: 0.14, h1: 0.3, w: 0.055, spread: 0.3, c0: "#569638", c1: "#A0D466", seed: 24 }) },
  grasslong: { n: L2("Hohes Gras", "Tall grass"), sp: 0.42, sway: 2.6, g: () => blades({ n: 18, h0: 0.6, h1: 1.1, w: 0.065, spread: 0.38, c0: "#4A8432", c1: "#97C660", seed: 22 }) },
  grassdry: { n: L2("Trockenes Gras", "Dry grass"), sp: 0.4, sway: 2.2, g: () => blades({ n: 14, h0: 0.4, h1: 0.78, w: 0.06, spread: 0.34, c0: "#5E8A36", c1: "#A9C463", seed: 23 }) },
  grassdark: { n: L2("Dunkles Gras", "Dark grass"), sp: 0.38, sway: 2.2, g: () => blades({ n: 16, h0: 0.4, h1: 0.72, w: 0.065, spread: 0.34, c0: "#2F6B2C", c1: "#5E9E47", seed: 25 }) }
};
const TILE = 24;

export class Vegetation {
  constructor(world) {
    this.world = world; this.group = new THREE.Group(); this.group.userData.noProbe = true;
    this.inst = {}; Object.keys(VEG).forEach((t) => { this.inst[t] = []; });
    this.meshes = {}; this.dirty = {}; this.geo = {}; this.mat = {}; this.grid = new Map();
    this.time = { value: 0 }; this.wind = { value: 0.45 }; this.windDir = { value: new THREE.Vector2(0.6, 0.8) }; this.dist = { value: 70 };
  }
  geoOf(t) { return this.geo[t] || (this.geo[t] = VEG[t].g()); }
  matOf(t) {
    if (this.mat[t]) return this.mat[t];
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), U = this, sway = VEG[t].sway;
    m.emissive = new THREE.Color(0x10180A);
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - 1\.0/, "1.0"));
      sh.uniforms.uTime = U.time; sh.uniforms.uWind = U.wind; sh.uniforms.uWindDir = U.windDir; sh.uniforms.uDist = U.dist;
      sh.vertexShader = "uniform float uTime;uniform float uWind;uniform vec2 uWindDir;uniform float uDist;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float gd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); transformed *= 1.0 - smoothstep(uDist * 0.75, uDist, gd); }\n" +
        "float wph = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;\nfloat wk = max(0.0, position.y) * uWind * " + sway.toFixed(2) + ";\n" +
        "float gust = 0.6 + 0.4 * sin(uTime * 0.7 + dot(instanceMatrix[3].xz, uWindDir) * 0.05);\n" +
        "vec2 wo = uWindDir * (0.035 + sin(uTime * 1.9 + wph) * 0.03) * gust + vec2(-uWindDir.y, uWindDir.x) * sin(uTime * 3.1 + wph * 1.7) * 0.012;\n" +
        "transformed += (inverse(mat3(instanceMatrix)) * vec3(wo.x, 0.0, wo.y)) * wk;\n#endif");
    };
    m.customProgramCacheKey = () => "rvveg-" + t;
    return (this.mat[t] = m);
  }
  key(x, z) { return Math.floor(x / 2) + "," + Math.floor(z / 2); }
  rebuildGrid() { this.grid.clear(); Object.keys(this.inst).forEach((t) => { const a = this.inst[t]; for (let k = 0; k < a.length; k += 4) this.addGrid(a[k], a[k + 1], VEG[t].sp); }); }
  addGrid(x, z, sp) { const gk = this.key(x, z); let l = this.grid.get(gk); if (!l) this.grid.set(gk, (l = [])); l.push(x, z, sp); }
  free(x, z, sp, k) {
    const gx = Math.floor(x / 2), gz = Math.floor(z / 2);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const l = this.grid.get((gx + a) + "," + (gz + b)); if (!l) continue;
      for (let i = 0; i < l.length; i += 3) { const s = Math.max(sp, l[i + 2]) * k, dx = l[i] - x, dz = l[i + 1] - z; if (dx * dx + dz * dz < s * s) return false; } }
    return true;
  }
  // Platz gültig? Gelände an, Hang zwischen min und max, keine Form an dieser Stelle (Gras nicht in Wänden und Böden)
  ok(o, x, z) {
    const w = this.world, T = w.terrain; if (!T.active || !T.inside(x, z)) return false;
    const ny = T.normalAt(x, z).y; if (ny < Math.cos(o.slMax * DEG) - 1e-6 || ny > Math.cos(o.slMin * DEG) + 1e-6) return false;
    const y = T.heightAt(x, z); return !w.ray(new THREE.Vector3(x, y + 0.05, z), new THREE.Vector3(0, 1, 0), 0.5, true);
  }
  // Pinseln: o = { types: [t…], dens (je m²), smin, smax, slMin, slMax, gap (Abstandsfaktor) }
  paint(o, x, z, r, dt) {
    const types = o.types.filter((t) => VEG[t]); if (!types.length) return 0;
    this.acc = (this.acc || 0) + o.dens * Math.PI * r * r * dt * 0.8; let n = Math.min(Math.floor(this.acc), 400); this.acc -= n; let added = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, t = types[Math.floor(Math.random() * types.length)];
      if (!this.ok(o, px, pz) || !this.free(px, pz, VEG[t].sp, o.gap || 1)) continue;
      const s = Math.min(o.smin, o.smax) + Math.random() * Math.abs(o.smax - o.smin);
      this.inst[t].push(Math.round(px * 100) / 100, Math.round(pz * 100) / 100, Math.round(Math.random() * 628) / 100, Math.round(s * 100) / 100); this.addGrid(px, pz, VEG[t].sp); this.dirty[t] = true; added++;
    }
    return added;
  }
  erase(x, z, r, only) {
    let hit = false;
    Object.keys(this.inst).forEach((t) => { if (only && only.indexOf(t) < 0) return; const a = this.inst[t], o = [];
      for (let k = 0; k < a.length; k += 4) { const dx = a[k] - x, dz = a[k + 1] - z; if (dx * dx + dz * dz > r * r) o.push(a[k], a[k + 1], a[k + 2], a[k + 3]); }
      if (o.length !== a.length) { this.inst[t] = o; this.dirty[t] = true; hit = true; } });
    if (hit) this.rebuildGrid(); return hit;
  }
  count() { let n = 0; Object.keys(this.inst).forEach((t) => { n += this.inst[t].length / 4; }); return n; }
  refresh(all) { Object.keys(this.inst).forEach((t) => { if (all || this.dirty[t]) this.build(t); }); }
  build(t) {
    this.dirty[t] = false; (this.meshes[t] || []).forEach((m) => { this.group.remove(m); m.dispose(); }); this.meshes[t] = [];
    const a = this.inst[t]; if (!a.length) return; const T = this.world.terrain, B = new Map();
    for (let k = 0; k < a.length; k += 4) { const key = Math.floor(a[k] / TILE) + "," + Math.floor(a[k + 1] / TILE); let l = B.get(key); if (!l) B.set(key, (l = [])); l.push(k); }
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), p = new THREE.Vector3();
    B.forEach((l, key) => {
      const m = new THREE.InstancedMesh(this.geoOf(t), this.matOf(t), l.length), kk = key.split(",").map(Number);
      l.forEach((k, i) => { q.setFromAxisAngle(up, a[k + 2]); sc.setScalar(a[k + 3]); p.set(a[k], T.heightAt(a[k], a[k + 1]) - 0.04 * a[k + 3], a[k + 1]); mx.compose(p, q, sc); m.setMatrixAt(i, mx); });
      m.castShadow = false; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.noProbe = true; m.userData.cx = (kk[0] + 0.5) * TILE; m.userData.cz = (kk[1] + 0.5) * TILE;
      this.group.add(m); this.meshes[t].push(m);
    });
    this.culled = null;
  }
  // Gelände geändert: Halme neu auf die Höhe setzen
  reheight() { Object.keys(this.inst).forEach((t) => { if (this.inst[t].length) this.dirty[t] = true; }); }
  cull(cam) {
    const key = Math.round(cam.x / 6) + "," + Math.round(cam.z / 6) + "," + this.dist.value; if (key === this.culled) return; this.culled = key;
    const r = this.dist.value + TILE * 0.75;
    Object.keys(this.meshes).forEach((t) => (this.meshes[t] || []).forEach((m) => { m.visible = Math.hypot(m.userData.cx - cam.x, m.userData.cz - cam.z) < r; }));
  }
  update(dt, cam) { this.time.value += dt; this.refresh(false); if (cam) this.cull(cam); }
  toJSON() { const o = {}; Object.keys(this.inst).forEach((t) => { if (this.inst[t].length) o[t] = this.inst[t].slice(); }); return o; }
  fromJSON(o) { Object.keys(this.inst).forEach((t) => { this.inst[t] = o && Array.isArray(o[t]) ? o[t].slice() : []; }); this.rebuildGrid(); this.refresh(true); }
  dispose() { Object.keys(this.meshes).forEach((t) => (this.meshes[t] || []).forEach((m) => { this.group.remove(m); m.dispose(); })); Object.values(this.geo).forEach((g) => g.dispose()); Object.values(this.mat).forEach((m) => m.dispose()); }
}
