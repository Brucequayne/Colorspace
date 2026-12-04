// ===== world.js · Map-Daten, Strukturen (Prismen aus Formen), Kollision, Start/Ziel/Test-Start-Marker, Checkpoints (seit v0.27.5),
//       Gelände, gemalte Texturen und Vegetation (seit v0.28) =====
// Jede Struktur ist ein gerades Prisma: ein konvexes Vieleck auf einer Ebene (Boden, Dach oder Wand einer anderen Struktur),
// entlang der Ebenen-Normale um h Meter herausgezogen. Daten: { id, s, o:[x,y,z], n:[…], u:[…], pts:[[a,b],…], h, c }
//   o = Ursprung auf der Ebene, n = Zugrichtung, u = erste Achse in der Ebene, v = n × u, pts = Ecken in (u, v), gegen den Uhrzeiger.
import * as THREE from "three";
import { concrete } from "pru/engine.js";
import { uid, r3, clamp } from "pru/core.js";
import { Terrain, packRLE, unpackRLE, mixPaint } from "pru/terrain.js";
import { surface } from "pru/textures.js";
import { Vegetation } from "pru/vegetation.js";

export const DEFAULT_COLOR = "#9EA1A5";
export const MAP_FORMAT = "polyrunner-map";

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// Vieleck gegen den Uhrzeiger sortieren (positive Fläche)
export function ccw(pts) {
  let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }
  return A < 0 ? pts.slice().reverse() : pts;
}
export function area(pts) { let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; } return Math.abs(A) / 2; }

// ---------- Prisma: Geometrie, Flächen fürs Anklicken, Kollision ----------
export class Prism {
  constructor(d) {
    this.d = d;
    this.o = V(d.o); this.n = V(d.n).normalize(); this.u = V(d.u).normalize();
    this.v = new THREE.Vector3().crossVectors(this.n, this.u).normalize();
    this.pts = ccw(d.pts); this.h = d.h;
    // Kanten: nach außen zeigende 2D-Normale und Abstand
    this.edges = this.pts.map((p, i) => {
      const q = this.pts[(i + 1) % this.pts.length], ea = q[0] - p[0], eb = q[1] - p[1], L = Math.hypot(ea, eb) || 1;
      const nx = eb / L, ny = -ea / L; return { p: p, q: q, nx: nx, ny: ny, d: nx * p[0] + ny * p[1], L: L };
    });
    let cx = 0, cy = 0; this.pts.forEach((p) => { cx += p[0]; cy += p[1]; }); this.c2 = [cx / this.pts.length, cy / this.pts.length];
    this.box = new THREE.Box3();
    this.pts.forEach((p) => { this.box.expandByPoint(this.at(p[0], p[1], 0)); this.box.expandByPoint(this.at(p[0], p[1], this.h)); });
    this.layout();
  }
  // Malkarte (seit v0.28): oben der Deckel (Rechteck um die Form, gilt für oben und unten), darunter die Seitenwände als ein Streifen
  // rundherum (Umfang × Höhe). D = Pixel pro Meter (4, bei sehr großen Strukturen weniger, höchstens 1024 Pixel je Richtung).
  layout(D) {
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity; this.pts.forEach((p) => { a0 = Math.min(a0, p[0]); b0 = Math.min(b0, p[1]); a1 = Math.max(a1, p[0]); b1 = Math.max(b1, p[1]); });
    let per = 0; this.cum = this.edges.map((e) => { const c = per; per += e.L; return c; }); this.per = per;
    const big = Math.max(a1 - a0, b1 - b0 + this.h, per, 0.5);
    D = D || Math.min(4, 1000 / big);
    const cw = Math.ceil((a1 - a0) * D) + 1, chh = Math.ceil((b1 - b0) * D) + 1, sw = Math.ceil(per * D) + 1, shh = Math.ceil(this.h * D) + 1;
    this.L = { D: D, a0: a0, b0: b0, cw: cw, ch: chh, sw: sw, sh: shh, W: Math.max(cw, sw), H: chh + shh };
    return this.L;
  }
  // Malkarten-Koordinate (0…1) eines Punkts auf dem Deckel (a, b) bzw. auf der Seite (Umfang s, Höhe z)
  capUV(a, b) { const L = this.L; return [((a - L.a0) * L.D + 0.5) / L.W, ((b - L.b0) * L.D + 0.5) / L.H]; }
  sideUV(s, z) { const L = this.L; return [(s * L.D + 0.5) / L.W, (L.ch + z * L.D + 0.5) / L.H]; }
  at(a, b, s, out) { return (out || new THREE.Vector3()).copy(this.o).addScaledVector(this.u, a).addScaledVector(this.v, b).addScaledVector(this.n, s); }
  // Netz: flach schattiert, Kreise mit runden Seiten. faceOf[Dreieck] = Fläche (0 oben, 1 unten, 2+i Seite i)
  geometry(h) {
    h = h == null ? this.h : h;
    const P = this.pts, N = P.length, pos = [], nor = [], uv = [], faceOf = [], round = this.d.s === "circle";
    const push = (p, n, t) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t[0], t[1]); };
    const top = P.map((p) => this.at(p[0], p[1], h)), bot = P.map((p) => this.at(p[0], p[1], 0)), cu = P.map((p) => this.capUV(p[0], p[1]));
    const nn = this.n.clone().negate();
    for (let i = 1; i < N - 1; i++) { push(top[0], this.n, cu[0]); push(top[i], this.n, cu[i]); push(top[i + 1], this.n, cu[i + 1]); faceOf.push(0); }
    for (let i = 1; i < N - 1; i++) { push(bot[0], nn, cu[0]); push(bot[i + 1], nn, cu[i + 1]); push(bot[i], nn, cu[i]); faceOf.push(1); }
    const rad = (p) => this.u.clone().multiplyScalar(p[0] - this.c2[0]).addScaledVector(this.v, p[1] - this.c2[1]).normalize();
    this.edges.forEach((e, i) => {
      const j = (i + 1) % N, fn = this.u.clone().multiplyScalar(e.nx).addScaledVector(this.v, e.ny);
      const ni = round ? rad(P[i]) : fn, nj = round ? rad(P[j]) : fn, s0 = this.cum[i], s1 = s0 + e.L;
      const b0 = this.sideUV(s0, 0), b1 = this.sideUV(s1, 0), t0 = this.sideUV(s0, h), t1 = this.sideUV(s1, h);
      push(bot[i], ni, b0); push(bot[j], nj, b1); push(top[j], nj, t1); push(bot[i], ni, b0); push(top[j], nj, t1); push(top[i], ni, t0);
      faceOf.push(2 + i, 2 + i);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("pu", new THREE.Float32BufferAttribute(uv, 2));
    g.userData.faceOf = faceOf; g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  // Kanten als feine Linien (oben, unten, senkrecht – bei Kreisen keine senkrechten)
  lines(h) {
    h = h == null ? this.h : h;
    const P = this.pts, N = P.length, a = [];
    for (let i = 0; i < N; i++) {
      const p = P[i], q = P[(i + 1) % N];
      [0, h].forEach((s) => { const A = this.at(p[0], p[1], s), B = this.at(q[0], q[1], s); a.push(A.x, A.y, A.z, B.x, B.y, B.z); });
      if (this.d.s !== "circle") { const A = this.at(p[0], p[1], 0), B = this.at(p[0], p[1], h); a.push(A.x, A.y, A.z, B.x, B.y, B.z); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); return g;
  }
  // Ebene einer Fläche zum Weiterbauen: Ursprung, Normale, Achse u, Umriss in 3D
  face(fi) {
    const P = this.pts, N = P.length;
    if (fi === 0 || fi === 1) {
      const s = fi === 0 ? this.h : 0, n = fi === 0 ? this.n.clone() : this.n.clone().negate();
      return { o: this.at(0, 0, s), n: n, u: this.u.clone(), outline: P.map((p) => this.at(p[0], p[1], s)), cap: true };
    }
    const i = fi - 2, e = this.edges[i], A = this.at(e.p[0], e.p[1], 0), B = this.at(e.q[0], e.q[1], 0);
    const n = this.u.clone().multiplyScalar(e.nx).addScaledVector(this.v, e.ny).normalize();
    const u = B.clone().sub(A).normalize();
    return { o: A, n: n, u: u, outline: [A, B, this.at(e.q[0], e.q[1], this.h), this.at(e.p[0], e.p[1], this.h)], cap: false };
  }
  // Kugel gegen Prisma: liefert Schubvektor (Normale * Tiefe) oder null
  sphere(p, r, out) {
    if (p.x < this.box.min.x - r || p.x > this.box.max.x + r || p.y < this.box.min.y - r || p.y > this.box.max.y + r || p.z < this.box.min.z - r || p.z > this.box.max.z + r) return null;
    const rx = p.x - this.o.x, ry = p.y - this.o.y, rz = p.z - this.o.z;
    const a = rx * this.u.x + ry * this.u.y + rz * this.u.z, b = rx * this.v.x + ry * this.v.y + rz * this.v.z, s = rx * this.n.x + ry * this.n.y + rz * this.n.z;
    let inside2 = true, worst = -Infinity, wi = -1;
    for (let i = 0; i < this.edges.length; i++) { const e = this.edges[i], dd = e.nx * a + e.ny * b - e.d; if (dd > 0) inside2 = false; if (dd > worst) { worst = dd; wi = i; } }
    const inS = s > 0 && s < this.h;
    if (inside2 && inS) {
      // drinnen: auf kürzestem Weg hinaus
      let best = s, nrm = this.n.clone().negate();
      if (this.h - s < best) { best = this.h - s; nrm = this.n.clone(); }
      for (let i = 0; i < this.edges.length; i++) { const e = this.edges[i], dd = e.d - (e.nx * a + e.ny * b); if (dd < best) { best = dd; nrm = this.u.clone().multiplyScalar(e.nx).addScaledVector(this.v, e.ny); } }
      return (out || new THREE.Vector3()).copy(nrm).multiplyScalar(best + r);
    }
    // nächster Punkt auf dem Prisma
    let ca = a, cb = b;
    if (!inside2) {
      let bd = Infinity;
      for (let i = 0; i < this.edges.length; i++) {
        const e = this.edges[i], ex = e.q[0] - e.p[0], ey = e.q[1] - e.p[1];
        let k = ((a - e.p[0]) * ex + (b - e.p[1]) * ey) / (e.L * e.L); k = k < 0 ? 0 : k > 1 ? 1 : k;
        const qa = e.p[0] + ex * k, qb = e.p[1] + ey * k, dd = (a - qa) * (a - qa) + (b - qb) * (b - qb);
        if (dd < bd) { bd = dd; ca = qa; cb = qb; }
      }
    }
    const cs = s < 0 ? 0 : s > this.h ? this.h : s;
    const da = a - ca, db = b - cb, ds = s - cs, d2 = da * da + db * db + ds * ds;
    if (d2 >= r * r) return null;
    const d = Math.sqrt(d2);
    if (d < 1e-6) return (out || new THREE.Vector3()).copy(this.n).multiplyScalar(r);
    const k = (r - d) / d;
    return (out || new THREE.Vector3()).set(0, 0, 0).addScaledVector(this.u, da * k).addScaledVector(this.v, db * k).addScaledVector(this.n, ds * k);
  }
}

// ---------- Marker ----------
function ringMesh(r0, r1, color, op) {
  const g = new THREE.RingGeometry(r0, r1, 48); g.rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: op == null ? 0.95 : op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
function arrowMesh(color) {
  const s = new THREE.Shape(); s.moveTo(0, 1.25); s.lineTo(0.32, 0.88); s.lineTo(0.13, 0.88); s.lineTo(0.13, 0.5); s.lineTo(-0.13, 0.5); s.lineTo(-0.13, 0.88); s.lineTo(-0.32, 0.88); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
function beam(color, r, hgt, op) {
  const g = new THREE.CylinderGeometry(r, r, hgt, 40, 1, true); g.translate(0, hgt / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uO: { value: op } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: "varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 uC; uniform float uO; varying float vY; void main(){ gl_FragColor = vec4(uC, uO * pow(1.0 - vY, 1.6));\n#include <colorspace_fragment>\n}"
  });
  const b = new THREE.Mesh(g, m); b.renderOrder = 5; return b;
}
export const MARK = { start: "#5FC2CF", finish: "#E2621B", test: "#E8C547", cp: "#62929E", cpNext: "#E8C547", cpDone: "#C6C5B9" };
export const FINISH_R = 1.4;
// Checkpoints (seit v0.27.5): flache Vierecke auf ebenen Flächen, map.cps = [{ id, o, n, u, pts }] (Reihenfolge = Nummer).
// Ausgelöst, wenn die Füße über der Fläche stehen und höchstens CP_H Meter darüber sind (bzw. CP_LOW darunter).
export const CP_H = 4, CP_LOW = 0.6;
// Checkpoint als Geometrie-Helfer (Ebene + Viereck): Mitte, Enthalten-Test
export class CpArea {
  constructor(d) {
    this.d = d; this.o = V(d.o); this.n = V(d.n).normalize(); this.u = V(d.u).normalize(); this.v = new THREE.Vector3().crossVectors(this.n, this.u).normalize();
    this.pts = ccw(d.pts);
    this.edges = this.pts.map((p, i) => { const q = this.pts[(i + 1) % this.pts.length], ea = q[0] - p[0], eb = q[1] - p[1], L = Math.hypot(ea, eb) || 1, nx = eb / L, ny = -ea / L; return { nx: nx, ny: ny, d: nx * p[0] + ny * p[1] }; });
    let cx = 0, cy = 0; this.pts.forEach((p) => { cx += p[0]; cy += p[1]; }); this.c2 = [cx / this.pts.length, cy / this.pts.length];
    this.center = this.at(this.c2[0], this.c2[1], 0);
  }
  at(a, b, s, out) { return (out || new THREE.Vector3()).copy(this.o).addScaledVector(this.u, a).addScaledVector(this.v, b).addScaledVector(this.n, s || 0); }
  contains(p, margin) {
    const rx = p.x - this.o.x, ry = p.y - this.o.y, rz = p.z - this.o.z;
    const s = rx * this.n.x + ry * this.n.y + rz * this.n.z; if (s < -CP_LOW || s > CP_H) return false;
    const a = rx * this.u.x + ry * this.u.y + rz * this.u.z, b = rx * this.v.x + ry * this.v.y + rz * this.v.z, m = margin || 0;
    for (let i = 0; i < this.edges.length; i++) { const e = this.edges[i]; if (e.nx * a + e.ny * b - e.d > m) return false; }
    return true;
  }
}
function numberSprite(n, col) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.fillStyle = col; g.fillRect(14, 14, 100, 100); g.fillStyle = "#1A1B1E"; g.font = "800 72px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 64, 68);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.renderOrder = 21; sp.scale.setScalar(0.9); return sp;
}

function makeMarker(kind) {
  const g = new THREE.Group(), col = MARK[kind];
  if (kind === "finish") { g.add(ringMesh(FINISH_R - 0.12, FINISH_R, col)); g.add(ringMesh(0, FINISH_R - 0.12, col, 0.16)); g.add(beam(col, FINISH_R, 5, 0.42)); }
  else {
    g.add(ringMesh(0.62, 0.74, col)); g.add(ringMesh(0, 0.62, col, kind === "test" ? 0.12 : 0.18)); g.add(arrowMesh(col));
    g.add(beam(col, 0.74, 2.2, kind === "test" ? 0.22 : 0.3));
  }
  g.traverse((o) => { o.userData.marker = kind; });
  g.name = "marker-" + kind;
  return g;
}

// ---------- Welt ----------
export class World {
  constructor(engine) {
    this.engine = engine;
    this.group = new THREE.Group(); engine.scene.add(this.group);
    this.lineMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14 });
    this.items = [];          // { d, prism, mesh, lines }
    this.markers = { start: makeMarker("start"), finish: makeMarker("finish"), test: makeMarker("test") };
    Object.values(this.markers).forEach((m) => { m.visible = false; engine.scene.add(m); });
    // Checkpoints hängen in group: werden mit den Strukturen aus-/eingeblendet (Charakter-/Animations-Editor)
    this.cpGroup = new THREE.Group(); this.group.add(this.cpGroup); this.cpItems = []; this.cpState = null; this.cpLabels = true;
    // Gelände und Vegetation (seit v0.28): hängen in group, werden also mit den Strukturen ein- und ausgeblendet
    this.terrain = new Terrain(); this.group.add(this.terrain.group);
    this.veg = new Vegetation(this); this.group.add(this.veg.group);
    this._tick = (dt) => this.veg.update(dt, engine.camera.position); if (engine.ticks) engine.ticks.push(this._tick);
    this.map = World.empty();
    this.onChange = null;
  }
  static empty() { return { format: MAP_FORMAT, v: 1, id: uid(), name: "Neue Map", sky: { time: 15, cycle: true, speed: 1 }, start: null, finish: null, test: null, structs: [], cps: [], mission: false }; }
  meshes() { return this.items.map((it) => it.mesh); }
  load(map) {
    this.items.forEach((it) => this.dropItem(it)); this.items = [];
    const m = Object.assign(World.empty(), map || {});
    if (!m.id) m.id = uid();
    m.structs = (m.structs || []).filter((d) => d && d.pts && d.pts.length >= 3 && d.h > 0);
    this.map = m;
    m.structs.forEach((d) => this.items.push(this.makeItem(d)));
    m.cps = (m.cps || []).filter((d) => d && d.pts && d.pts.length >= 3 && d.o && d.n && d.u); m.mission = !!m.mission;
    this.terrain.fromJSON(m.terrain || null); this.groundSync();
    this.veg.fromJSON(m.veg || null);
    this.syncMarkers(); this.syncCps();
    this.engine.setEnv({ time: m.sky.time, cycle: m.sky.cycle, speed: m.sky.speed });
  }
  makeItem(d) {
    if (!d.id) d.id = uid();
    if (!d.c) d.c = DEFAULT_COLOR;
    const prism = new Prism(d), it = { d: d, prism: prism, mesh: null, lines: null, tex: null };
    // gespeicherte Malkarte (seit v0.28): Layout mit der gespeicherten Pixeldichte, damit die Pixel an derselben Stelle bleiben
    if (d.tx && d.tx.p) { const L = prism.layout(d.tx.D); if (d.tx.w === L.W && d.tx.h === L.H) this.texOf(it, unpackRLE(d.tx.p, L.W * L.H * 3)); else prism.layout(); }
    const mesh = new THREE.Mesh(prism.geometry(), it.tex ? surface(d.c, { map: it.tex.t }) : concrete(d.c));
    mesh.castShadow = mesh.receiveShadow = true; mesh.userData.item = d.id;
    const lines = new THREE.LineSegments(prism.lines(), this.lineMat); lines.raycast = () => {};
    this.group.add(mesh); this.group.add(lines);
    it.mesh = mesh; it.lines = lines;
    return it;
  }
  dropItem(it) { this.group.remove(it.mesh); this.group.remove(it.lines); it.mesh.geometry.dispose(); it.lines.geometry.dispose(); if (it.tex) { it.tex.t.dispose(); it.mesh.material.dispose(); } }
  // Malkarte einer Struktur anlegen (rgb = gespeicherte Gewichte oder null = leer)
  texOf(it, rgb) {
    const L = it.prism.L, n = L.W * L.H, px = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { if (rgb) { px[i * 4] = rgb[i * 3]; px[i * 4 + 1] = rgb[i * 3 + 1]; px[i * 4 + 2] = rgb[i * 3 + 2]; } px[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(px, L.W, L.H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    it.tex = { px: px, t: t, dirty: false };
    return it.tex;
  }
  byId(id) { return this.items.find((it) => it.d.id === id); }
  itemOf(mesh) { return mesh && mesh.userData.item ? this.byId(mesh.userData.item) : null; }
  add(d) {
    d.o = d.o.map(r3); d.n = d.n.map(r3); d.u = d.u.map(r3); d.pts = ccw(d.pts).map((p) => [r3(p[0]), r3(p[1])]); d.h = r3(d.h);
    this.map.structs.push(d); const it = this.makeItem(d); this.items.push(it); this.changed(); return it;
  }
  remove(id) {
    const i = this.items.findIndex((it) => it.d.id === id); if (i < 0) return;
    const box = this.items[i].prism.box.clone();
    this.dropItem(this.items[i]); this.items.splice(i, 1); this.map.structs = this.map.structs.filter((d) => d.id !== id);
    this.veg.revalidate(box);   // Pflanzen, die auf der Struktur standen, verschwinden mit ihr
    this.changed();
  }
  paint(id, hex) {
    const it = this.byId(id); if (!it) return; it.d.c = hex;
    if (it.tex) { it.mesh.material.dispose(); it.mesh.material = surface(hex, { map: it.tex.t }); } else it.mesh.material = concrete(hex);
    this.changed();
  }
  setMarker(kind, v) { this.map[kind] = v; this.syncMarkers(); this.changed(); }
  syncMarkers() {
    ["start", "finish", "test"].forEach((k) => {
      const mk = this.markers[k], v = this.map[k];
      mk.visible = !!v && (k !== "test" || this.showTest !== false);
      if (v) { mk.position.set(v.p[0], v.p[1] + 0.02, v.p[2]); mk.rotation.y = v.yaw || 0; }
    });
  }
  setShowTest(b) { this.showTest = b; this.syncMarkers(); }
  // ---------- Checkpoints ----------
  addCp(d) { d.id = d.id || uid(); d.o = d.o.map(r3); d.n = d.n.map(r3); d.u = d.u.map(r3); d.pts = ccw(d.pts).map((p) => [r3(p[0]), r3(p[1])]); this.map.cps.push(d); this.syncCps(); this.changed(); return d; }
  removeCp(id) { this.map.cps = this.map.cps.filter((d) => d.id !== id); this.syncCps(); this.changed(); }
  // Reihenfolge ändern: Checkpoint um dir (−1 früher, +1 später) verschieben
  moveCp(id, dir) { const L = this.map.cps, i = L.findIndex((d) => d.id === id), j = i + dir; if (i < 0 || j < 0 || j >= L.length) return false; const x = L[i]; L[i] = L[j]; L[j] = x; this.syncCps(); this.changed(); return true; }
  cpAreas() { return this.cpItems.map((it) => it.area); }
  // Anzeige: state = null (Editor: alle gleich, mit Nummern) oder { done: Anzahl erreicht, t: Zeit fürs Pulsieren }
  setCpState(st) { this.cpState = st; this.paintCps(); }
  clearCps() { this.cpItems.forEach((it) => { it.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.cpGroup.remove(it.group); }); this.cpItems = []; }
  syncCps() {
    this.clearCps();
    this.cpItems = (this.map.cps || []).map((d, i) => {
      const A = new CpArea(d), g = new THREE.Group(), P = A.pts.map((p) => A.at(p[0], p[1], 0.012)), a = [];
      for (let k = 1; k < P.length - 1; k++) a.push(P[0].x, P[0].y, P[0].z, P[k].x, P[k].y, P[k].z, P[k + 1].x, P[k + 1].y, P[k + 1].z);
      const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
      const fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: MARK.cp, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
      const lp = []; P.concat([P[0]]).forEach((q) => lp.push(q.x, q.y, q.z)); const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: MARK.cp, transparent: true, opacity: 0.95 }));
      const lab = numberSprite(i + 1, MARK.cp); lab.position.copy(A.center).addScaledVector(A.n, 0.9);
      fill.userData.cp = d.id; line.raycast = () => {}; lab.raycast = () => {};
      g.add(fill); g.add(line); g.add(lab); this.cpGroup.add(g);
      return { d: d, area: A, group: g, fill: fill, line: line, lab: lab, i: i };
    });
    this.paintCps();
  }
  paintCps() {
    const st = this.cpState;
    this.cpItems.forEach((it) => {
      let col = MARK.cp, op = 0.28;
      if (st) { if (it.i < st.done) { col = MARK.cpDone; op = 0.12; } else if (it.i === st.done) { col = MARK.cpNext; op = 0.22 + 0.14 * (0.5 + 0.5 * Math.sin((st.t || 0) * 4)); } }
      it.fill.material.color.set(col); it.fill.material.opacity = op; it.line.material.color.set(col);
      it.lab.visible = !st && this.cpLabels;
    });
  }
  changed() { if (this.onChange) this.onChange(); }
  // Gelände, Malkarten und Vegetation in die Map-Daten schreiben (die Arbeit passiert in Typed Arrays, gespeichert wird nur hier)
  sync() {
    const T = this.terrain;
    if (T.active && T.used()) this.map.terrain = T.toJSON(); else delete this.map.terrain;
    this.items.forEach((it) => { if (it.tex && it.tex.dirty) { const L = it.prism.L, n = L.W * L.H, rgb = new Uint8Array(n * 3); let any = false; for (let i = 0; i < n; i++) { rgb[i * 3] = it.tex.px[i * 4]; rgb[i * 3 + 1] = it.tex.px[i * 4 + 1]; rgb[i * 3 + 2] = it.tex.px[i * 4 + 2]; if (rgb[i * 3] | rgb[i * 3 + 1] | rgb[i * 3 + 2]) any = true; } if (any) it.d.tx = { D: r3(L.D), w: L.W, h: L.H, p: packRLE(rgb) }; else delete it.d.tx; it.tex.dirty = false; } });
    const v = this.veg.toJSON(); if (v) this.map.veg = v; else delete this.map.veg;
  }
  snapshot() { this.sync(); return JSON.stringify(this.map); }
  restore(s) { this.load(JSON.parse(s)); }
  toJSON() { this.sync(); return Object.assign({}, this.map, { format: MAP_FORMAT, v: 1 }); }

  // ---------- Gelände und Texturen (seit v0.28) ----------
  // Bodenplatte: liegt das Gelände an, wird die Platte nur noch außerhalb gebraucht und tritt optisch hinter das Gelände zurück
  groundSync() { if (this.engine.groundHole) this.engine.groundHole(this.terrain.active ? this.terrain.size : 0); }
  terrainOn() { if (!this.terrain.active) { this.terrain.setActive(true); this.terrain.rebuildAll(); this.groundSync(); } }
  terrainChanged(box) { this.terrain.rebuild(box[0], box[1], box[2], box[3]); this.dirtyVeg = true; }
  // Texturen auf Strukturen malen: alle Malkarten-Pixel im Umkreis r um P (3D). layer 0 Gras, 1 Erde, 2 Sand, -1 wegmalen.
  paintStructs(layer, P, r, str, dt, hard, smin, smax) {
    const amt = clamp(str * dt * 6, 0, 1) * 255, cmin = Math.cos(smax * Math.PI / 180) - 1e-6, cmax = Math.cos(smin * Math.PI / 180) + 1e-6, Q = new THREE.Vector3();
    let any = false;
    for (const it of this.items) {
      const pr = it.prism, bx = pr.box;
      if (P.x < bx.min.x - r || P.x > bx.max.x + r || P.y < bx.min.y - r || P.y > bx.max.y + r || P.z < bx.min.z - r || P.z > bx.max.z + r) continue;
      if (!it.tex) { if (layer < 0) continue; this.texOf(it, null); it.mesh.material = surface(it.d.c, { map: it.tex.t }); }
      const L = pr.L, px = it.tex.px, D = L.D, rel = P.clone().sub(pr.o), ca = rel.dot(pr.u), cb = rel.dot(pr.v), cs = rel.dot(pr.n);
      let hit = false;
      const dab = (x, y, dist) => { const d = dist / r; if (d >= 1) return; const f = d <= hard ? 1 : 1 - (d - hard) / Math.max(1e-3, 1 - hard), a = amt * f * f * (3 - 2 * f); mixPaint(px, (y * L.W + x) * 4, layer, a); hit = true; };
      // Deckel (oben, gilt auch für unten): Neigung nach der Flächennormale
      const ny = Math.abs(pr.n.y);
      if (ny >= cmin && ny <= cmax) {
        const top = Math.abs(cs - pr.h) < Math.abs(cs) ? pr.h : 0, ds = cs - top;
        if (Math.abs(ds) < r) {
          const x0 = Math.max(0, Math.floor((ca - r - L.a0) * D)), x1 = Math.min(L.cw - 1, Math.ceil((ca + r - L.a0) * D)), y0 = Math.max(0, Math.floor((cb - r - L.b0) * D)), y1 = Math.min(L.ch - 1, Math.ceil((cb + r - L.b0) * D));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const a = L.a0 + x / D, b = L.b0 + y / D; dab(x, y, Math.sqrt((a - ca) * (a - ca) + (b - cb) * (b - cb) + ds * ds)); }
        }
      }
      // Seiten: je Kante Umfang × Höhe
      pr.edges.forEach((e, i) => {
        const fn = pr.u.clone().multiplyScalar(e.nx).addScaledVector(pr.v, e.ny), fy = Math.abs(fn.y); if (fy < cmin || fy > cmax) return;
        const ex = (e.q[0] - e.p[0]) / e.L, ey = (e.q[1] - e.p[1]) / e.L, tt = (ca - e.p[0]) * ex + (cb - e.p[1]) * ey, off = (ca - e.p[0]) * e.nx + (cb - e.p[1]) * e.ny;
        if (Math.abs(off) > r) return;
        const s0 = Math.max(0, tt - r), s1 = Math.min(e.L, tt + r), z0 = Math.max(0, cs - r), z1 = Math.min(pr.h, cs + r); if (s0 > s1 || z0 > z1) return;
        const xa = Math.max(0, Math.floor((pr.cum[i] + s0) * D)), xb = Math.min(L.sw - 1, Math.ceil((pr.cum[i] + s1) * D)), ya = Math.floor(z0 * D), yb = Math.min(L.sh - 1, Math.ceil(z1 * D));
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const s = x / D - pr.cum[i], z = y / D; if (s < -0.3 || s > e.L + 0.3) continue; dab(x, L.ch + y, Math.sqrt((s - tt) * (s - tt) + off * off + (z - cs) * (z - cs))); }
      });
      if (hit) { it.tex.t.needsUpdate = true; it.tex.dirty = true; any = true; }
    }
    return any;
  }
  // Oberfläche unter (x, z) von oben ab Höhe y0 (Strukturen und Gelände): { y, n, terrain } oder null
  surfaceAt(x, z, y0, far) {
    const h = this.ray(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0), far, false); if (!h) return null;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    return { y: h.point.y, n: n, terrain: !!h.terrain };
  }

  // Mitte und Ausdehnung der Map (für die Menü-Kamera)
  bounds() {
    const b = new THREE.Box3(); this.items.forEach((it) => b.union(it.prism.box));
    ["start", "finish", "test"].forEach((k) => { const m = this.map[k]; if (m) b.expandByPoint(new THREE.Vector3(m.p[0], m.p[1], m.p[2])); });
    this.cpItems.forEach((it) => b.expandByPoint(it.area.center));
    if (b.isEmpty()) return { c: new THREE.Vector3(0, 2, 0), r: 12 };
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    return { c: c, r: Math.max(12, Math.hypot(sz.x, sz.z) * 0.55) };
  }
  // Kugel gegen alles (Boden + Strukturen). Schiebt p hinaus, sammelt Kontakte
  collideSphere(p, r, contacts) {
    const tmp = new THREE.Vector3(); let hit = false;
    const T = this.terrain;
    if (T.active && T.inside(p.x, p.z)) {
      // Kugel gegen Gelände: Abstand zur Ebene des Dreiecks darunter (bei Hängen bis gut 60° genau genug)
      const n = T.normalAt(p.x, p.z, this._tn || (this._tn = new THREE.Vector3())), g = T.heightAt(p.x, p.z), dist = (p.y - g) * n.y;
      if (dist < r) { const d = r - dist; p.addScaledVector(n, d); contacts && contacts.push({ x: n.x, y: n.y, z: n.z, d: d, id: null }); hit = true; }
    } else if (p.y < r) { const d = r - p.y; p.y = r; contacts && contacts.push({ x: 0, y: 1, z: 0, d: d, id: null }); hit = true; }
    for (let i = 0; i < this.items.length; i++) {
      const push = this.items[i].prism.sphere(p, r, tmp);
      if (push) { const L = push.length(); if (L > 1e-7) { p.add(push); contacts && contacts.push({ x: push.x / L, y: push.y / L, z: push.z / L, d: L, id: this.items[i].d.id }); hit = true; } }
    }
    return hit;
  }
  // Strahl gegen Boden + Strukturen. Senkrechte Strahlen (Füße, seit v0.22 sehr viele) prüfen nur Strukturen, deren Box darunter liegt.
  ray(origin, dir, far, ignoreGround) {
    if (!this._rc) this._rc = new THREE.Raycaster();
    const rc = this._rc; far = far || 100; rc.set(origin, dir); rc.far = far;
    let objs;
    if (Math.abs(dir.y) > 0.999) {
      objs = this._ro || (this._ro = []); objs.length = 0; const x = origin.x, z = origin.z, e = 0.01;
      for (let i = 0; i < this.items.length; i++) { const b = this.items[i].prism.box; if (x >= b.min.x - e && x <= b.max.x + e && z >= b.min.z - e && z <= b.max.z + e) objs.push(this.items[i].mesh); }
    } else objs = this.meshes();
    const hs = rc.intersectObjects(objs, false); let h = hs.length ? hs[0] : null;
    if (!ignoreGround) { const g = this.groundRay(origin, dir, h ? h.distance : far); if (g && (!h || g.distance < h.distance)) h = g; }
    return h;
  }
  // Boden (Gelände bzw. Platte auf Höhe 0) rechnerisch statt mit Dreiecken: Treffer im Format des Raycasters
  groundRay(o, d, far) {
    const T = this.terrain; let dist;
    if (T.active) dist = d.y < -0.999 ? T.downHit(o.x, o.y, o.z, far) : T.raycast(o, d, far);
    else { if (d.y > -1e-6) return null; dist = -o.y / d.y; if (dist < 0 || dist > far) return null; }
    if (dist < 0) return null;
    const p = o.clone().addScaledVector(d, dist), n = T.active ? T.normalAt(p.x, p.z) : new THREE.Vector3(0, 1, 0);
    return { point: p, distance: dist, face: { normal: n }, object: T.group, terrain: T.active };
  }
  dispose() {
    this.items.forEach((it) => this.dropItem(it)); this.items = [];
    this.terrain.dispose(); this.veg.dispose(); if (this.engine.groundHole) this.engine.groundHole(0);
    if (this.engine.ticks) this.engine.ticks = this.engine.ticks.filter((f) => f !== this._tick);
    this.engine.scene.remove(this.group);
    this.clearCps();
    Object.values(this.markers).forEach((m) => this.engine.scene.remove(m));
  }
}
