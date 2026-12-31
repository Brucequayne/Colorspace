// ===== welt.js · Welt aus Kacheln (seit v0.20) =====
// Die Welt ist ein 8 × 8-Raster aus Kacheln von 24,576 km (≈ 196,6 km, bis v0.66 5 × 5). Die alten Kacheln behalten Nummer (0 bis 4) und Lage, neu sind −1 sowie 5 und 6: die Mitte des Rasters liegt deshalb eine halbe Kachel neben (0, 0) (ox, oz). Jede Kachel ist ein eigenes `Terrain` (Höhen, Bodenarten, 512 × 512 Zellen) mit Mittelpunkt (ox, oz).
// Leere Kachel = offenes Meer (−100 m, nichts wird gezeichnet). Alle Daten (Höhen, Bodenarten, hr) bleiben im Speicher (≈ 2,5 MB je Kachel), damit heightAt() überall stimmt;
// nur die Netze (Dreiecke) gibt es für Kacheln nahe der Kamera: Kachel unter der Kamera voll (stride 1), Nachbarn bis 14 km grob (stride 4), weiter weg sehr grob (stride 8).
// Welt hat dieselbe Schnittstelle wie Terrain für alles außerhalb von terrain.js (heightAt, normalAt, layerAt, upAt, inside, raycast, sculpt, paintAt, erode, recalc, rebuild …).
import * as THREE from "three";
import { clamp } from "ef/core.js";
import { Terrain } from "ef/terrain.js";

export const KACHEL = 24576, RASTER = 8, ERSTE = -1, SEE = -100;   /* ERSTE = kleinste Kachel-Nummer */
const strideFuer = (d, cur) => { const m = 500; if (d <= (cur === 1 ? m : 0)) return 1; if (d < (cur === 4 ? 14000 + m : 14000 - (cur === 8 ? m : 0))) return 4; return 8; };

export class Welt {
  constructor(carve, onRebuild) {
    this.S = KACHEL; this.N = RASTER; this.cells = new Array(RASTER * RASTER).fill(null); this.size = KACHEL * RASTER; this.ox = this.oz = (ERSTE + (RASTER - 1) / 2 - 2) * KACHEL; this.tiles = new Map(); this.group = new THREE.Group(); this.last = null;
    this._carve = carve || null; this.onRebuild = onRebuild || null; this._wy = -1e9; this.cell = 48; this.res = 512; this.org = -this.size / 2; this.patches = []; this.skip = null;
    const me = this; this.waterU = { get value() { return me._wy; }, set value(v) { me._wy = v; me.tiles.forEach((t) => { t.waterU.value = v; }); } };
  }
  get carve() { return this._carve; } set carve(f) { this._carve = f; this.tiles.forEach((t) => { t.carve = f; }); }
  key(i, j) { return i + "," + j; }
  centre(i, j) { return [(i - 2) * this.S, (j - 2) * this.S]; }
  nr(i, j) { i -= ERSTE; j -= ERSTE; return i < 0 || j < 0 || i >= this.N || j >= this.N ? -1 : j * this.N + i; }
  tileAt(x, z) { const i = Math.floor((x - this.ox + this.size / 2) / this.S), j = Math.floor((z - this.oz + this.size / 2) / this.S); return i < 0 || j < 0 || i >= this.N || j >= this.N ? null : this.cells[j * this.N + i]; }   /* schnell: wird tausendfach je Bild gefragt */
  tile(i, j) { const n = this.nr(i, j); return n < 0 ? null : this.cells[n]; }
  tilesFor(x0, z0, x1, z1) { const o = []; this.tiles.forEach((t) => { if (x1 >= t.ox - t.size / 2 && x0 <= t.ox + t.size / 2 && z1 >= t.oz - t.size / 2 && z0 <= t.oz + t.size / 2) o.push(t); }); return o; }
  /* Kachel (i, j) mit Daten anlegen oder ersetzen. size/res wie Terrain; Netze erst durch update(). */
  setze(i, j, size, res) {
    const old = this.tile(i, j); if (old) this.entferne(i, j);
    const c = this.centre(i, j), T = new Terrain(size, res, c[0], c[1], true); T.carve = this._carve; T.onRebuild = this.onRebuild; T.waterU.value = this._wy; T.wi = i; T.wj = j;
    this.tiles.set(this.key(i, j), T); this.cells[this.nr(i, j)] = T; this.group.add(T.group); return T;
  }
  entferne(i, j) { const T = this.tile(i, j); if (!T) return; if (T.meshed) T.dropMeshes(); this.group.remove(T.group); T.mat.dispose(); this.tiles.delete(this.key(i, j)); this.cells[this.nr(i, j)] = null; if (this.last === T) this.last = null; }
  leeren() { Array.from(this.tiles.keys()).forEach((k) => { const [i, j] = k.split(",").map(Number); this.entferne(i, j); }); }
  /* ---- Abfragen (Weltkoordinaten) ---- */
  heightAt(x, z, base) { const T = this.tileAt(x, z); return T ? T.heightAt(x, z, base) : SEE; }
  upAt(x, z) { const T = this.tileAt(x, z); return T ? T.upAt(x, z) : 1; }
  layerAt(x, z) { const T = this.tileAt(x, z); return T ? T.layerAt(x, z) : 5; }
  inside(x, z) { return Math.abs(x - this.ox) < this.size / 2 && Math.abs(z - this.oz) < this.size / 2; }
  normalAt(x, z, out) { return Terrain.prototype.normalAt.call(this, x, z, out); }
  raycast(o, d, maxD) { return Terrain.prototype.raycast.call(this, o, d, maxD); }
  coarseAt() { return SEE; }
  /* ---- Pinsel: wirken auf die Kachel unter dem Pinselmittelpunkt (am Rand wird abgeschnitten) ---- */
  sculpt(mode, x, z, r, str, dt, target) { const T = this.tileAt(x, z); if (!T) return null; this.last = T; return T.sculpt(mode, x, z, r, str, dt, target); }
  erode(x, z, r, str, dt, R) { const T = this.tileAt(x, z); if (!T) return null; this.last = T; return T.erode(x, z, r, str, dt, R); }
  paintAt(layer, x, z, r, smin, smax) { const T = this.tileAt(x, z); this.last = T; return T ? T.paintAt(layer, x, z, r, smin, smax) : [0, 0, 0, 0]; }
  boxToWorld(b) { return this.last ? this.last.boxToWorld(b) : [0, 0, 0, 0]; }
  recalc(a, b, c, d) { if (a === undefined) { this.tiles.forEach((t) => t.recalc()); return; } if (this.last) this.last.recalc(a, b, c, d); }
  recalcWorld(b) { this.tilesFor(b[0], b[1], b[2], b[3]).forEach((t) => t.recalcWorld(b)); }   /* v0.30.2: Straße geändert → nur dieses Rechteck */
  rebuild(a, b, c, d) { if (a === undefined) { this.tiles.forEach((t) => t.rebuild()); return; } if (this.last) this.last.rebuild(a, b, c, d); }
  /* Flughafen-Detailflächen: jede Kachel bekommt die Rechtecke, die sie berühren (Flughäfen über eine Kachelgrenze werden dort geteilt) */
  setPatches(rects) { this.tiles.forEach((t) => { const h = t.size / 2; t.setPatches((rects || []).map((r) => [Math.max(r[0], t.ox - h), Math.max(r[1], t.oz - h), Math.min(r[2], t.ox + h), Math.min(r[3], t.oz + h)]).filter((r) => r[2] > r[0] && r[3] > r[1])); }); }
  toJSON() { const L = []; this.tiles.forEach((t) => L.push({ i: t.wi, j: t.wj, t: t.toJSON() })); return { S: this.S, n: this.N, tiles: L }; }
  fromJSON(o) { this.leeren(); (o && o.tiles || []).forEach((e) => { if (this.nr(e.i, e.j) < 0) return; const T = this.setze(e.i, e.j, e.t.size, e.t.res); T.fromJSON(e.t); }); return this.tiles.size > 0; }
  /* ---- Netze nach Kamera/Fokus (jedes Bild). all = alle Kacheln zeigen (Editor); view = Sichtweite (m) ---- */
  update(fx, fz, view, all, ms) {
    const todo = [], R = all ? 0 : this.feinR || 0; if (this.fx == null || Math.hypot(fx - this.fx, fz - this.fz) > 1500) { this.fx = fx; this.fz = fz; this.tiles.forEach((t) => { t.sortiert = false; }); }
    this.tiles.forEach((t) => {
      const h = t.size / 2, dx = Math.max(0, Math.abs(fx - t.ox) - h), dz = Math.max(0, Math.abs(fz - t.oz) - h), d = Math.hypot(dx, dz);
      const want = all || d < view + 3000 ? strideFuer(d, t.meshed ? t.stride : 0) : 0;
      if (!want) { if (t.meshed && d > view + 5000) t.dropMeshes(); }
      else if (!t.meshed) { t.makeMeshes(want, false); t.dist = d; }
      else if (t.stride !== want) { t.setStride(want, false); t.dist = d; }
      if (t.meshed && (t.fein || (R && d < R + 3000))) t.feinUm(fx, fz, R);   /* v0.49.91: Grafik „Gelände: Hoch“ */
      t.dist = d; if (t.queue.length) todo.push(t); else if (all) { if (t.bund) t.entbuendeln(); } else t.buendeln();   /* v0.40 */
    });
    todo.sort((a, b) => a.dist - b.dist); const t0 = performance.now();
    for (const t of todo) { const left = (ms || 6) - (performance.now() - t0); if (left <= 0) break; t.pump(left, fx, fz); }
  }
  /* ---- Nähte: gemeinsame Kante zweier Nachbarkacheln angleichen (Mittel), 3 Zellen nach innen auslaufen ---- */
  naht(A, B) {
    if (!A || !B || A.res !== B.res) return;
    const R = A.res, n = A.n, di = B.wi - A.wi, dj = B.wj - A.wj; if (Math.abs(di) + Math.abs(dj) !== 1) return;
    for (let q = 0; q <= R; q++) {
      let ia, ib, sa, sb;   /* ia/ib = Randpunkt in A/B, sa/sb = Schritt nach innen */
      if (di) { ia = q * n + (di > 0 ? R : 0); ib = q * n + (di > 0 ? 0 : R); sa = di > 0 ? -1 : 1; sb = -sa; }
      else { ia = (dj > 0 ? R : 0) * n + q; ib = (dj > 0 ? 0 : R) * n + q; sa = dj > 0 ? -n : n; sb = -sa; }
      const da = (A.h[ia] + B.h[ib]) / 2 - A.h[ia], db = (A.h[ia] + B.h[ib]) / 2 - B.h[ib];   /* Kante = Mittel, nach innen 3 Zellen auslaufend */
      for (let w = 0; w <= 3; w++) { const f = 1 - w / 4; A.h[ia + sa * w] += da * f; B.h[ib + sb * w] += db * f; }
    }
    [A, B].forEach((T) => { T.recalc(); if (T.meshed) T.setStride(T.stride, false); });
  }
  naehte(T) { [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((d) => { const B = this.tile(T.wi + d[0], T.wj + d[1]); if (B) this.naht(T, B); }); }
}
