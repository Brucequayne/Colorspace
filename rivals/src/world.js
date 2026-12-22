// ===== world.js · The Rivals: Map-Daten, Formen (Prismen aus PolyRunner), Kollision, Gelände, Spawns, Lichter, Volumen, Reflexions-Sonden, gebackenes Licht =====
// Jede Form ist ein gerades Prisma: ein konvexes Vieleck auf einer Ebene, entlang der Ebenen-Normale um h Meter herausgezogen.
// Daten: { id, s, o:[x,y,z], n:[…], u:[…], pts:[[a,b],…], h, c, tx? }  (o Ursprung, n Zugrichtung, u erste Achse, v = n × u, pts gegen den Uhrzeiger)
// Seit The Rivals lassen sich Formen frei drehen, verschieben und skalieren (Gizmo im Editor): das ändert nur o, n, u, pts und h.
// Weitere Map-Teile: spawns [{ id, p, yaw }], lights [{ id, type: bulb|area|spot, p, r (Grad), c, i, range, size, w, hgt, angle, pen, dyn }],
// vols [{ id, p, r, s, c, d, sun, amb }], probes [{ id, p, s }], bake { … } (gebackenes Licht, siehe bake.js).
import * as THREE from "three";
import { uid, r3, clamp, DEG } from "riv/core.js";
import { Terrain, packRLE, unpackRLE, mixPaint } from "riv/terrain.js";
import { surface, concrete, LAYER_ALBEDO } from "riv/textures.js";
import { Vegetation } from "riv/veg.js";
import { Volumes } from "riv/volumes.js";

export const DEFAULT_COLOR = "#9EA1A5";
export const MAP_FORMAT = "rivals-map";
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export function ccw(pts) {
  let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }
  return A < 0 ? pts.slice().reverse() : pts;
}
export function area(pts) { let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; } return Math.abs(A) / 2; }

// ---------- Prisma: Geometrie, Flächen fürs Anklicken, Kollision, Malkarte, Lightmap ----------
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
    const LM = this.lm, u1 = [];
    const push = (p, n, t, l) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t[0], t[1]); if (LM) u1.push(l[0], l[1]); };
    const lmc = (ch, x, y) => LM ? [(LM.px + ch.x + ch.pad + 0.5 + x) / LM.aw, (LM.py + ch.y + ch.pad + 0.5 + y) / LM.ah] : null;
    const LY = LM ? LM.L : null, D = LY ? LY.D : 1;
    const capL = (ch, p) => lmc(ch, (p[0] - LY.a0) * D, (p[1] - LY.b0) * D);
    const top = P.map((p) => this.at(p[0], p[1], h)), bot = P.map((p) => this.at(p[0], p[1], 0)), cu = P.map((p) => this.capUV(p[0], p[1]));
    const nn = this.n.clone().negate();
    const cT = LY ? LY.charts[0] : null, cB = LY ? LY.charts[1] : null;
    for (let i = 1; i < N - 1; i++) { push(top[0], this.n, cu[0], LY && capL(cT, P[0])); push(top[i], this.n, cu[i], LY && capL(cT, P[i])); push(top[i + 1], this.n, cu[i + 1], LY && capL(cT, P[i + 1])); faceOf.push(0); }
    for (let i = 1; i < N - 1; i++) { push(bot[0], nn, cu[0], LY && capL(cB, P[0])); push(bot[i + 1], nn, cu[i + 1], LY && capL(cB, P[i + 1])); push(bot[i], nn, cu[i], LY && capL(cB, P[i])); faceOf.push(1); }
    const rad = (p) => this.u.clone().multiplyScalar(p[0] - this.c2[0]).addScaledVector(this.v, p[1] - this.c2[1]).normalize();
    this.edges.forEach((e, i) => {
      const j = (i + 1) % N, fn = this.u.clone().multiplyScalar(e.nx).addScaledVector(this.v, e.ny);
      const ni = round ? rad(P[i]) : fn, nj = round ? rad(P[j]) : fn, s0 = this.cum[i], s1 = s0 + e.L;
      const b0 = this.sideUV(s0, 0), b1 = this.sideUV(s1, 0), t0 = this.sideUV(s0, h), t1 = this.sideUV(s1, h);
      let l0 = null, l1 = null, l2 = null, l3 = null;
      if (LY) { const ch = round ? LY.charts[2] : LY.charts[2 + i], sa = round ? s0 : 0, sb = round ? s1 : e.L; l0 = lmc(ch, sa * D, 0); l1 = lmc(ch, sb * D, 0); l2 = lmc(ch, sb * D, h * D); l3 = lmc(ch, sa * D, h * D); }
      push(bot[i], ni, b0, l0); push(bot[j], nj, b1, l1); push(top[j], nj, t1, l2); push(bot[i], ni, b0, l0); push(top[j], nj, t1, l2); push(top[i], ni, t0, l3);
      faceOf.push(2 + i, 2 + i);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("pu", new THREE.Float32BufferAttribute(uv, 2));
    if (LM) g.setAttribute("uv1", new THREE.Float32BufferAttribute(u1, 2));
    g.userData.faceOf = faceOf; g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  // ---------- Lightmap (gebackenes Licht) ----------
  // Je Fläche eine eigene Karte (Deckel oben, Deckel unten, jede Seite; runde Formen: eine durchgehende Seitenbahn), mit 2 Texel Rand.
  // Texel-Mitte 0 liegt genau auf der Kante der Fläche. Gepackt in ein Rechteck W × H (Regal-Packen), das dann in den Atlas kommt.
  lmLayout(D) {
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity; this.pts.forEach((p) => { a0 = Math.min(a0, p[0]); b0 = Math.min(b0, p[1]); a1 = Math.max(a1, p[0]); b1 = Math.max(b1, p[1]); });
    const big = Math.max(a1 - a0, b1 - b0, this.h, this.per || 1); D = Math.min(D, 500 / big);
    const pad = 2, cap = { w: Math.ceil((a1 - a0) * D) + 1 + pad * 2, h: Math.ceil((b1 - b0) * D) + 1 + pad * 2, pad: pad }, sh = Math.ceil(this.h * D) + 1 + pad * 2;
    const charts = [Object.assign({ k: "top" }, cap), Object.assign({ k: "bot" }, cap)];
    if (this.d.s === "circle") charts.push({ k: "side", i: -1, w: Math.ceil(this.per * D) + 1 + pad * 2, h: sh, pad: pad });
    else this.edges.forEach((e, i) => charts.push({ k: "side", i: i, w: Math.ceil(e.L * D) + 1 + pad * 2, h: sh, pad: pad }));
    // Regal-Packen innerhalb der Form
    const order = charts.map((c, i) => i).sort((x, y) => charts[y].h - charts[x].h), maxW = Math.max(...charts.map((c) => c.w), Math.ceil(Math.sqrt(charts.reduce((s, c) => s + c.w * c.h, 0)) * 1.15));
    let x = 0, y = 0, rowH = 0, W = 0;
    order.forEach((i) => { const c = charts[i]; if (x + c.w > maxW && x > 0) { x = 0; y += rowH; rowH = 0; } c.x = x; c.y = y; x += c.w; rowH = Math.max(rowH, c.h); W = Math.max(W, x); });
    return { D: D, a0: a0, b0: b0, a1: a1, b1: b1, W: W, H: y + rowH, charts: charts };
  }
  setLm(L, px, py, aw, ah) { this.lm = L ? { L: L, px: px, py: py, aw: aw, ah: ah } : null; }
  // Alle Texel einer Lightmap-Karte: Weltpunkt, Normale, ob der Texel auf der Fläche liegt (sonst wird er später aus Nachbarn gefüllt)
  lmTexels(L, cb) {
    const D = L.D, P = new THREE.Vector3(), N = new THREE.Vector3();
    L.charts.forEach((ch) => {
      for (let ty = 0; ty < ch.h; ty++) for (let tx = 0; tx < ch.w; tx++) {
        const fx = (tx - ch.pad) / D, fy = (ty - ch.pad) / D; let inside = true;
        if (ch.k === "top" || ch.k === "bot") {
          const a = L.a0 + fx, b = L.b0 + fy;
          for (let i = 0; i < this.edges.length; i++) { const e = this.edges[i]; if (e.nx * a + e.ny * b - e.d > 0.5 / D) { inside = false; break; } }
          const ca = clamp(a, L.a0, L.a1), cb2 = clamp(b, L.b0, L.b1);
          this.at(ca, cb2, ch.k === "top" ? this.h : 0, P); if (ch.k === "top") N.copy(this.n); else N.copy(this.n).negate();
        } else {
          const z = clamp(fy, 0, this.h); if (fy < -0.5 / D || fy > this.h + 0.5 / D) inside = false;
          if (ch.i < 0) {
            let s = clamp(fx, 0, this.per); if (fx < -0.5 / D || fx > this.per + 0.5 / D) inside = false;
            let i = 0; while (i < this.edges.length - 1 && this.cum[i + 1] <= s) i++;
            const e = this.edges[i], k = clamp((s - this.cum[i]) / e.L, 0, 1), a = e.p[0] + (e.q[0] - e.p[0]) * k, b = e.p[1] + (e.q[1] - e.p[1]) * k;
            this.at(a, b, z, P); N.copy(this.u).multiplyScalar(a - this.c2[0]).addScaledVector(this.v, b - this.c2[1]).normalize();
          } else {
            const e = this.edges[ch.i], s = clamp(fx, 0, e.L); if (fx < -0.5 / D || fx > e.L + 0.5 / D) inside = false;
            const a = e.p[0] + (e.q[0] - e.p[0]) * s / e.L, b = e.p[1] + (e.q[1] - e.p[1]) * s / e.L;
            this.at(a, b, z, P); N.copy(this.u).multiplyScalar(e.nx).addScaledVector(this.v, e.ny).normalize();
          }
        }
        cb(ch.x + tx, ch.y + ty, P, N, inside);
      }
    });
  }
  // Fingerabdruck der Geometrie (veraltetes Backen erkennen)
  sig() { return [this.d.s, this.d.o.join(","), this.d.n.join(","), this.d.u.join(","), this.d.pts.map((p) => p.join(",")).join(";"), this.d.h].join("|"); }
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


// ---------- Hilfsobjekte im Editor (nur sichtbar, wenn world.helpers sichtbar ist) ----------
export const HCOL = { spawn: "#5FC2CF", bulb: "#FFD27A", area: "#FFE9B0", spot: "#FFB36B", vol: "#9FB8FF", probe: "#7FE0C8" };
function helperMat(col, op) { return new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op, depthWrite: op >= 1, fog: false }); }
function spawnMarker() {
  const g = new THREE.Group(), col = HCOL.spawn;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 40).rotateX(-Math.PI / 2), helperMat(col, 0.9)); ring.position.y = 0.03; g.add(ring);
  const s = new THREE.Shape(); s.moveTo(0, 1.15); s.lineTo(0.3, 0.75); s.lineTo(0.11, 0.75); s.lineTo(0.11, 0.45); s.lineTo(-0.11, 0.45); s.lineTo(-0.11, 0.75); s.lineTo(-0.3, 0.75); s.closePath();
  const ar = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI), helperMat(col, 0.95)); ar.position.y = 0.04; g.add(ar);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.8, 16, 1, true).translate(0, 0.9, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  g.add(body); return g;
}
function lightHelper(L) {
  const g = new THREE.Group(), col = new THREE.Color(L.c || "#ffffff"), base = HCOL[L.type] || "#fff";
  if (L.type === "area") {
    const w = L.w || 2, h = L.hgt || 1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })); g.add(m);
    const a = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 0.8, base); g.add(a);
  } else if (L.type === "spot") {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: col, fog: false })); g.add(m);
    const len = Math.min(L.range || 12, 3), rr = Math.tan(clamp(L.angle || 30, 1, 85) * DEG) * len;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rr, len, 24, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: base, wireframe: true, transparent: true, opacity: 0.35, fog: false }));
    g.add(cone);
  } else {
    const r = Math.max(0.06, L.size || 0.1);
    const m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.12, r), 14, 10), new THREE.MeshBasicMaterial({ color: col, fog: false })); g.add(m);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.12, r) * 1.8, 14, 10), new THREE.MeshBasicMaterial({ color: base, wireframe: true, transparent: true, opacity: 0.3, fog: false })); g.add(halo);
  }
  return g;
}
function boxHelper(col, filled) {
  const g = new THREE.Group();
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.9, fog: false })));
  if (filled) g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide, fog: false })));
  return g;
}
const euler = (r) => new THREE.Euler((r && r[0] || 0) * DEG, (r && r[1] || 0) * DEG, (r && r[2] || 0) * DEG, "YXZ");

// ---------- Welt ----------
export class World {
  constructor(engine) {
    this.engine = engine;
    this.group = new THREE.Group(); engine.scene.add(this.group);
    this.helpers = new THREE.Group(); this.helpers.visible = false; engine.scene.add(this.helpers);
    this.lightGroup = new THREE.Group(); engine.scene.add(this.lightGroup);
    this.lineMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.14 });
    this.items = [];
    this.terrain = new Terrain(); this.group.add(this.terrain.group);
    this.vols = new Volumes(engine, this);
    this.veg = new Vegetation(this); engine.scene.add(this.veg.group);   // Gras (seit v0.22), eigene Gruppe: nicht in Kollision und Strahlen
    this.hItems = [];          // Hilfsobjekte { kind, id, obj }
    this.rtLights = [];        // echte Lichter (Vorschau im Editor, „dynamisch“ im Spiel)
    this.lightMode = "editor"; this.baked = null; this.probes = [];
    this.map = World.empty();
    this.onChange = null;
  }
  static empty() { return { format: MAP_FORMAT, v: 1, id: uid(), name: "Neue Map", sky: { time: 15, az: 0, sunI: 1, ambI: 1 }, structs: [], spawns: [], lights: [], vols: [], probes: [] }; }
  meshes() { return this.items.map((it) => it.mesh); }
  load(map) {
    this.items.forEach((it) => this.dropItem(it)); this.items = [];
    const m = Object.assign(World.empty(), map || {});
    if (!m.id) m.id = uid();
    m.structs = (m.structs || []).filter((d) => d && d.pts && d.pts.length >= 3 && d.h > 0);
    ["spawns", "lights", "vols", "probes"].forEach((k) => { m[k] = Array.isArray(m[k]) ? m[k].filter((x) => x && x.p) : []; m[k].forEach((x) => { if (!x.id) x.id = uid(); }); });
    m.sky = Object.assign({ time: 15, az: 0, sunI: 1, ambI: 1 }, m.sky || {});
    this.map = m;
    m.structs.forEach((d) => this.items.push(this.makeItem(d)));
    this.terrain.fromJSON(m.terrain || null); this.groundSync();
    this.veg.fromJSON(m.veg || null); m.veg = this.veg.inst;
    this.engine.setEnv({ time: m.sky.time, cycle: false, az: m.sky.az, sunI: m.sky.sunI, ambI: m.sky.ambI });
    this.syncHelpers(); this.syncLights();
    this.baked = null; this.probes.forEach((p) => p.rt.dispose()); this.probes = [];
    this.vols.sync();
    this.bakeReady = this.applyBake();
  }
  makeItem(d) {
    if (!d.id) d.id = uid();
    if (!d.c) d.c = DEFAULT_COLOR;
    const prism = new Prism(d), it = { d: d, prism: prism, mesh: null, lines: null, tex: null };
    if (d.tx && d.tx.p) { const L = prism.layout(d.tx.D); if (d.tx.w === L.W && d.tx.h === L.H) this.texOf(it, unpackRLE(d.tx.p, L.W * L.H * (d.tx.ch || 3)), d.tx.ch || 3); else prism.layout(); }
    const mesh = new THREE.Mesh(prism.geometry(), this.matOf(it));
    mesh.castShadow = mesh.receiveShadow = true; mesh.userData.item = d.id;
    const lines = new THREE.LineSegments(prism.lines(), this.lineMat); lines.raycast = () => {};
    this.group.add(mesh); this.group.add(lines);
    it.mesh = mesh; it.lines = lines;
    return it;
  }
  matOf(it) {
    const lm = it.prism.lm && this.baked ? this.baked.lmA : null, pr = it.tex ? this.probeOf(it.prism.box.getCenter(new THREE.Vector3())) : null;
    if (it.tex) { if (it.mat) it.mat.dispose(); it.mat = surface(it.d.c, { map: it.tex.t, lm: lm, probe: pr }); return it.mat; }
    return concrete(it.d.c, { lm: lm });
  }
  dropItem(it) { this.group.remove(it.mesh); this.group.remove(it.lines); it.mesh.geometry.dispose(); it.lines.geometry.dispose(); if (it.tex) { it.tex.t.dispose(); if (it.mat) it.mat.dispose(); } }
  texOf(it, src, ch) {
    const L = it.prism.L, n = L.W * L.H, px = new Uint8Array(n * 4); ch = ch || 4;
    if (src) for (let i = 0; i < n; i++) for (let q = 0; q < ch; q++) px[i * 4 + q] = src[i * ch + q];
    const t = new THREE.DataTexture(px, L.W, L.H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    it.tex = { px: px, t: t, dirty: false };
    return it.tex;
  }
  byId(id) { return this.items.find((it) => it.d.id === id); }
  itemOf(mesh) { return mesh && mesh.userData.item ? this.byId(mesh.userData.item) : null; }
  norm(d) { d.o = d.o.map(r3); d.n = d.n.map(r3); d.u = d.u.map(r3); d.pts = ccw(d.pts).map((p) => [r3(p[0]), r3(p[1])]); d.h = r3(d.h); return d; }
  add(d) { this.norm(d); this.map.structs.push(d); const it = this.makeItem(d); this.items.push(it); this.changed(); return it; }
  // Form neu aufbauen (nach Drehen/Verschieben/Skalieren). Malerei bleibt nur bei gleicher Größe der Malkarte erhalten.
  rebuildItem(id) {
    const i = this.items.findIndex((it) => it.d.id === id); if (i < 0) return null;
    const old = this.items[i]; this.norm(old.d);
    if (old.tex && old.tex.dirty) this.syncTex(old);
    this.dropItem(old); const it = this.makeItem(old.d); this.items[i] = it;
    if (this.baked) this.bakeItem(it);
    this.changed(); return it;
  }
  remove(id) {
    const i = this.items.findIndex((it) => it.d.id === id); if (i < 0) return;
    this.dropItem(this.items[i]); this.items.splice(i, 1); this.map.structs = this.map.structs.filter((d) => d.id !== id);
    this.changed();
  }
  paint(id, hex) {
    const it = this.byId(id); if (!it) return; it.d.c = hex;
    it.mesh.material = this.matOf(it);
    this.changed();
  }
  changed() { if (this.onChange) this.onChange(); }
  syncTex(it) {
    const L = it.prism.L, n = L.W * L.H, rgba = new Uint8Array(n * 4); let any = false;
    for (let i = 0; i < n * 4; i++) { rgba[i] = it.tex.px[i]; if (rgba[i]) any = true; }
    if (any) it.d.tx = { D: r3(L.D), w: L.W, h: L.H, ch: 4, p: packRLE(rgba) }; else delete it.d.tx;
    it.tex.dirty = false;
  }
  sync() {
    const T = this.terrain;
    if (T.active && T.used()) this.map.terrain = T.toJSON(); else delete this.map.terrain;
    if (this.veg.count()) this.map.veg = this.veg.inst; else delete this.map.veg;
    this.items.forEach((it) => { if (it.tex && it.tex.dirty) this.syncTex(it); });
  }
  // Verlauf (Rückgängig): ohne gebackene Daten (die sind groß und ändern sich nur beim Backen)
  snapshot() { this.sync(); return JSON.stringify(this.map, (k, v) => (k === "bake" ? undefined : v)); }
  restore(s) { const o = JSON.parse(s); if (this.map.bake) o.bake = this.map.bake; this.load(o); }
  toJSON() { this.sync(); return Object.assign({}, this.map, { format: MAP_FORMAT, v: 1 }); }

  // ---------- Gelände und Malen ----------
  groundSync() { if (this.engine.groundHole) this.engine.groundHole(this.terrain.active ? this.terrain.size : 0); }
  terrainOn() { if (!this.terrain.active) { this.terrain.setActive(true); this.terrain.rebuildAll(); this.groundSync(); } }
  terrainChanged(box) { this.terrain.rebuild(box[0], box[1], box[2], box[3]); this.veg.reheight(); }
  // Böden auf Formen malen: layer 0 Gras, 1 Erde, 2 Asphalt, 3 Pfütze (nur auf flachen Oberseiten), -1 alles weg, -4 Pfütze weg
  paintStructs(layer, P, r, str, dt, hard, smin, smax) {
    const amt = clamp(str * dt * 6, 0, 1) * 255, cmin = Math.cos(smax * Math.PI / 180) - 1e-6, cmax = Math.cos(smin * Math.PI / 180) + 1e-6;
    let any = false;
    for (const it of this.items) {
      const pr = it.prism, bx = pr.box;
      if (P.x < bx.min.x - r || P.x > bx.max.x + r || P.y < bx.min.y - r || P.y > bx.max.y + r || P.z < bx.min.z - r || P.z > bx.max.z + r) continue;
      if (!it.tex) { if (layer < 0) continue; this.texOf(it, null); it.mesh.material = this.matOf(it); }
      const L = pr.L, px = it.tex.px, D = L.D, rel = P.clone().sub(pr.o), ca = rel.dot(pr.u), cb = rel.dot(pr.v), cs = rel.dot(pr.n);
      let hit = false;
      const dab = (x, y, dist) => { const d = dist / r; if (d >= 1) return; const f = d <= hard ? 1 : 1 - (d - hard) / Math.max(1e-3, 1 - hard), a = amt * f * f * (3 - 2 * f); mixPaint(px, (y * L.W + x) * 4, layer, a); hit = true; };
      const ny = Math.abs(pr.n.y);
      if (ny >= cmin && ny <= cmax && (layer !== 3 || ny > 0.6)) {
        const top = Math.abs(cs - pr.h) < Math.abs(cs) ? pr.h : 0, ds = cs - top;
        if (Math.abs(ds) < r) {
          const x0 = Math.max(0, Math.floor((ca - r - L.a0) * D)), x1 = Math.min(L.cw - 1, Math.ceil((ca + r - L.a0) * D)), y0 = Math.max(0, Math.floor((cb - r - L.b0) * D)), y1 = Math.min(L.ch - 1, Math.ceil((cb + r - L.b0) * D));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const a = L.a0 + x / D, b = L.b0 + y / D; dab(x, y, Math.sqrt((a - ca) * (a - ca) + (b - cb) * (b - cb) + ds * ds)); }
        }
      }
      if (layer !== 3) pr.edges.forEach((e, i) => {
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
  surfaceAt(x, z, y0, far) {
    const h = this.ray(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0), far, false); if (!h) return null;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    return { y: h.point.y, n: n, terrain: !!h.terrain };
  }
  bounds() {
    const b = new THREE.Box3(); this.items.forEach((it) => b.union(it.prism.box));
    (this.map.spawns || []).forEach((s) => b.expandByPoint(V(s.p)));
    if (b.isEmpty()) return { c: new THREE.Vector3(0, 2, 0), r: 16 };
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    return { c: c, r: Math.max(16, Math.hypot(sz.x, sz.z) * 0.55), box: b };
  }
  // ---------- Kollision (aus PolyRunner) ----------
  collideSphere(p, r, contacts) {
    const tmp = this._tmp || (this._tmp = new THREE.Vector3()); let hit = false;
    const T = this.terrain;
    if (T.active && T.inside(p.x, p.z)) {
      const n = T.normalAt(p.x, p.z, this._tn || (this._tn = new THREE.Vector3())), g = T.heightAt(p.x, p.z), dist = (p.y - g) * n.y;
      if (dist < r) { const d = r - dist; p.addScaledVector(n, d); contacts && contacts.push({ x: n.x, y: n.y, z: n.z, d: d, id: null }); hit = true; }
    } else if (p.y < r) { const d = r - p.y; p.y = r; contacts && contacts.push({ x: 0, y: 1, z: 0, d: d, id: null }); hit = true; }
    for (let i = 0; i < this.items.length; i++) {
      const push = this.items[i].prism.sphere(p, r, tmp);
      if (push) { const L = push.length(); if (L > 1e-7) { p.add(push); contacts && contacts.push({ x: push.x / L, y: push.y / L, z: push.z / L, d: L, id: this.items[i].d.id }); hit = true; } }
    }
    return hit;
  }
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
  groundRay(o, d, far) {
    const T = this.terrain; let dist;
    if (T.active) dist = d.y < -0.999 ? T.downHit(o.x, o.y, o.z, far) : T.raycast(o, d, far);
    else { if (d.y > -1e-6) return null; dist = -o.y / d.y; if (dist < 0 || dist > far) return null; }
    if (dist < 0) return null;
    const p = o.clone().addScaledVector(d, dist), n = T.active ? T.normalAt(p.x, p.z) : new THREE.Vector3(0, 1, 0);
    return { point: p, distance: dist, face: { normal: n }, object: T.group, terrain: T.active };
  }

  // ---------- Spawns, Lichter, Volumen, Sonden (Listen in der Map) ----------
  list(kind) { return this.map[kind === "spawn" ? "spawns" : kind === "light" ? "lights" : kind === "vol" ? "vols" : "probes"]; }
  obj(kind, id) { return (this.list(kind) || []).find((x) => x.id === id) || null; }
  addObj(kind, o) { o.id = o.id || uid(); this.list(kind).push(o); this.objChanged(kind); return o; }
  removeObj(kind, id) { const L = this.list(kind), i = L.findIndex((x) => x.id === id); if (i >= 0) L.splice(i, 1); this.objChanged(kind); }
  objChanged(kind) { this.syncHelpers(); if (kind === "light") this.syncLights(); if (kind === "vol") this.vols.sync(); this.changed(); }
  syncHelpers() {
    this.hItems.forEach((h) => { this.helpers.remove(h.obj); h.obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
    this.hItems = [];
    const add = (kind, d, obj) => { obj.traverse((o) => { o.userData.helper = { kind: kind, id: d.id }; }); this.helpers.add(obj); this.hItems.push({ kind: kind, id: d.id, obj: obj }); this.placeHelper(kind, d, obj); };
    this.map.spawns.forEach((d) => add("spawn", d, spawnMarker()));
    this.map.lights.forEach((d) => add("light", d, lightHelper(d)));
    this.map.vols.forEach((d) => add("vol", d, boxHelper(HCOL.vol, true)));
    this.map.probes.forEach((d) => { const g = boxHelper(HCOL.probe, false); const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshBasicMaterial({ color: HCOL.probe, fog: false })); b.userData.probeBall = true; g.add(b); add("probe", d, g); });
  }
  placeHelper(kind, d, obj) {
    obj = obj || (this.hItems.find((h) => h.kind === kind && h.id === d.id) || {}).obj; if (!obj) return;
    obj.position.set(d.p[0], d.p[1], d.p[2]);
    if (kind === "spawn") obj.rotation.set(0, d.yaw || 0, 0);
    else obj.rotation.copy(euler(d.r));
    if (kind === "vol" || kind === "probe") { const s = d.s || [4, 3, 4]; obj.children.forEach((c) => { if (!c.userData.probeBall) c.scale.set(s[0], s[1], s[2]); }); }
  }
  helperOf(kind, id) { const h = this.hItems.find((x) => x.kind === kind && x.id === id); return h ? h.obj : null; }
  // Echte Lichter: im Editor alle als Vorschau (bis gebacken ist), im Spiel nur die als „dynamisch“ markierten
  setLightMode(mode) { this.lightMode = mode; this.syncLights(); }
  syncLights() {
    this.rtLights.forEach((l) => { this.lightGroup.remove(l); if (l.target) this.lightGroup.remove(l.target); l.dispose && l.dispose(); }); this.rtLights = [];
    const showAll = this.lightMode === "editor" && !this.baked;
    this.map.lights.forEach((L) => {
      if (!showAll && !L.dyn) return;
      const col = new THREE.Color(L.c || "#ffffff"), I = L.i == null ? 20 : L.i, R = L.range || 12;
      let l;
      if (L.type === "spot" || L.type === "area") {
        l = new THREE.SpotLight(col, I, R, (L.type === "area" ? 80 : clamp(L.angle || 30, 1, 85)) * DEG, L.type === "area" ? 1 : clamp((L.pen == null ? 30 : L.pen) / 100, 0, 1), 2);
        const dir = new THREE.Vector3(0, 0, L.type === "area" ? 1 : -1).applyEuler(euler(L.r));
        if (L.type === "spot") dir.set(0, 0, -1).applyEuler(euler(L.r));
        l.position.set(L.p[0], L.p[1], L.p[2]); l.target.position.copy(l.position).add(dir); this.lightGroup.add(l.target);
      } else { l = new THREE.PointLight(col, I, R, 2); l.position.set(L.p[0], L.p[1], L.p[2]); }
      // v0.22: Vorschau im Editor wirft echte Schatten (bis 8 Lichter); im Spiel nur „dynamische“ Lichter mit Schatten-Haken
      const prev = showAll && this.rtLights.filter((x) => x.castShadow).length < 8;
      l.castShadow = prev || (!!L.dyn && !!L.shadow);
      if (l.castShadow) { const ps = l.isPointLight ? 512 : 1024; l.shadow.mapSize.set(ps, ps); l.shadow.bias = -0.0015; l.shadow.normalBias = 0.02; l.shadow.radius = 2 + (L.size || 0.1) * 8; l.shadow.camera.near = 0.1; }
      this.lightGroup.add(l); this.rtLights.push(l);
    });
  }
  // ---------- Gebackenes Licht ----------
  // map.bake = { v, D, aw, ah, k, png, items: { id: [px, py, sig] }, t: { k, png, res }, vols: { id: {…} } }
  async applyBake() {
    const B = this.map.bake; this.baked = null;
    if (!B || !B.png) { this.items.forEach((it) => { it.prism.setLm(null); }); this.refreshMats(); this.terrain.setBake(null, null); this.syncLights(); this.vols.sync(); this.renderProbes(); return false; }
    const load = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    const im = await load(B.png), ti = B.t && B.t.png ? await load(B.t.png) : null;
    if (this.map.bake !== B) return false;   // inzwischen eine andere Map geladen
    const tex = (img) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.channel = 1; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    const lk = this.lmMul == null ? 1 : this.lmMul; this.baked = { B: B, lmA: im ? { tex: tex(im), k: B.k * lk } : null, lmT: ti ? { tex: tex(ti), k: B.t.k * lk } : null };
    this.items.forEach((it) => this.bakeItem(it, true));
    this.refreshMats();
    this.syncLights(); this.vols.sync();
    this.renderProbes();
    return true;
  }
  bakeItem(it, noMat) {
    const B = this.baked && this.baked.B, e = B && B.items ? B.items[it.d.id] : null;
    if (!e || e[2] !== it.prism.sig() || !this.baked.lmA) { it.prism.setLm(null); }
    else it.prism.setLm(it.prism.lmLayout(B.D), e[0], e[1], B.aw, B.ah);
    it.mesh.geometry.dispose(); it.mesh.geometry = it.prism.geometry();
    if (!noMat) it.mesh.material = this.matOf(it);
  }
  refreshMats() {
    this.items.forEach((it) => { it.mesh.material = this.matOf(it); });
    this.terrain.setBake(this.baked && this.baked.lmT ? this.baked.lmT : null, (x, z) => this.probeOf(new THREE.Vector3(x, this.terrain.heightAt(x, z), z)));
  }
  bakeStale() {
    const B = this.map.bake; if (!B) return false;
    return this.items.some((it) => !B.items || !B.items[it.d.id] || B.items[it.d.id][2] !== it.prism.sig());
  }
  // Reflexions-Sonden: einmal nach dem Laden/Backen je Sonde ein Würfelbild der Map (ohne Spieler und Hilfsobjekte)
  probeOf(P) {
    let best = null, bd = Infinity;
    this.probes.forEach((pr) => { const d = pr.p.distanceToSquared(P); if (d < bd) { bd = d; best = pr; } });
    return best;
  }
  autoProbes() {
    const out = [], bb = this.bounds().box; let cx = 0, cz = 0, sx = 60, sz = 60;
    if (bb) { cx = (bb.min.x + bb.max.x) / 2; cz = (bb.min.z + bb.max.z) / 2; sx = Math.max(20, bb.max.x - bb.min.x + 10); sz = Math.max(20, bb.max.z - bb.min.z + 10); }
    out.push({ id: "auto0", p: [cx, 1.7, cz], s: [sx, 12, sz] });
    const T = this.terrain; if (!T.active) return out;
    const n = T.n, c = T.cell, G = 6, cells = new Map();
    for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) { const w = T.w[(j * n + i) * 4 + 3]; if (w < 40) continue; const x = T.org + i * c, z = T.org + j * c, k = Math.floor(x / G) + "," + Math.floor(z / G); const e = cells.get(k) || { x: 0, z: 0, y: 0, n: 0 }; e.x += x; e.z += z; e.y += T.h[j * n + i]; e.n++; cells.set(k, e); }
    const L = [...cells.values()].sort((a, b2) => b2.n - a.n);
    for (const e of L) { if (out.length >= 7) break; const x = e.x / e.n, z = e.z / e.n, y = e.y / e.n; if (out.some((o, i) => i && Math.hypot(o.p[0] - x, o.p[2] - z) < 12)) continue; out.push({ id: "auto" + out.length, p: [x, y + 1.6, z], s: [22, 9, 22] }); }
    return out;
  }
  renderProbes() {
    this.probes.forEach((p) => p.rt.dispose()); this.probes = [];
    // v0.22: Sonden setzt das Spiel selbst (eine über der ganzen Map + je eine über Pfützen-Gruppen); von Hand gesetzte (alte Maps) gelten weiter
    const L = this.map.probes.length ? this.map.probes : this.autoProbes(); if (!L.length || !this.engine.renderer) { this.refreshMats(); return; }
    const r = this.engine.renderer, sc = this.engine.scene, hv = this.helpers.visible; this.helpers.visible = false;
    const hide = []; sc.children.forEach((o) => { if (o.userData.noProbe && o.visible) { hide.push(o); o.visible = false; } });
    L.forEach((d) => {
      const rt = new THREE.WebGLCubeRenderTarget(this.probeRes || 256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.05, 400, rt);
      cam.position.set(d.p[0], d.p[1], d.p[2]); sc.add(cam); cam.update(r, sc); sc.remove(cam);
      const s = d.s || [12, 6, 12], p = new THREE.Vector3(d.p[0], d.p[1], d.p[2]);
      this.probes.push({ id: d.id, rt: rt, tex: rt.texture, p: p, min: p.clone().sub(new THREE.Vector3(s[0] / 2, s[1] / 2, s[2] / 2)), max: p.clone().add(new THREE.Vector3(s[0] / 2, s[1] / 2, s[2] / 2)) });
    });
    hide.forEach((o) => { o.visible = true; }); this.helpers.visible = hv;
    this.refreshMats();
  }
  // mittlere Farbe einer Form (linear), fürs Backen
  albedoOf(it) { const c = new THREE.Color(it.d.c || DEFAULT_COLOR); return [c.r * 0.92, c.g * 0.92, c.b * 0.92]; }
  dispose() {
    this.items.forEach((it) => this.dropItem(it)); this.items = [];
    this.terrain.dispose(); if (this.engine.groundHole) this.engine.groundHole(0);
    this.vols.dispose(); this.probes.forEach((p) => p.rt.dispose()); this.veg.dispose(); this.engine.scene.remove(this.veg.group);
    this.engine.scene.remove(this.group); this.engine.scene.remove(this.helpers); this.engine.scene.remove(this.lightGroup);
  }
}
