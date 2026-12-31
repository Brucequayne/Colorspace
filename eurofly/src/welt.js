// ===== welt.js · Welt aus Kacheln (seit v0.20) =====
// Die Welt ist ein 8 × 8-Raster aus Kacheln von 24,576 km (≈ 196,6 km, bis v0.66 5 × 5). Die alten Kacheln behalten Nummer (0 bis 4) und Lage, neu sind −1 sowie 5 und 6: die Mitte des Rasters liegt deshalb eine halbe Kachel neben (0, 0) (ox, oz). Jede Kachel ist ein eigenes `Terrain` (Höhen, Bodenarten, 512 × 512 Zellen) mit Mittelpunkt (ox, oz).
// Leere Kachel = offenes Meer (−100 m, nichts wird gezeichnet). Alle Daten (Höhen, Bodenarten, hr) bleiben im Speicher (≈ 10 MB je Kachel, seit v0.68 im 24-m-Raster), damit heightAt() überall stimmt;
// nur die Netze (Dreiecke) gibt es für Kacheln nahe der Kamera: Kachel unter der Kamera mit 48 m, Nachbarn bis 14 km 4-fach gröber, weiter weg 8-fach; Blöcke mit feinen Formen in der Nähe mit 24 m (lod).
// Welt hat dieselbe Schnittstelle wie Terrain für alles außerhalb von terrain.js (heightAt, normalAt, layerAt, upAt, inside, raycast, sculpt, paintAt, erode, recalc, rebuild …).
import { GQ } from "ef/grafikwerte.js";
import * as THREE from "three";
import { clamp } from "ef/core.js";
import { Terrain } from "ef/terrain.js";
import { formen, erosion } from "ef/pinsel.js";

export const KACHEL = 24576, RASTER = 8, ERSTE = -1, SEE = -100;   /* ERSTE = kleinste Kachel-Nummer */
const strideFuer = (d, cur) => { const m = 500; if (d <= (cur === 1 ? m : 0)) return 1; const g = GQ.gGrob; if (d < (cur === 4 ? g + m : g - (cur === 8 ? m : 0))) return 4; return 8; };

export class Welt {
  constructor(carve, onRebuild) {
    this.S = KACHEL; this.N = RASTER; this.cells = new Array(RASTER * RASTER).fill(null); this.size = KACHEL * RASTER; this.ox = this.oz = (ERSTE + (RASTER - 1) / 2 - 2) * KACHEL; this.tiles = new Map(); this.group = new THREE.Group(); this.last = null;
    this._carve = carve || null; this.onRebuild = onRebuild || null; this._wy = -1e9; this.cell = 48; this.res = 512; this.org = -this.size / 2; this.patches = []; this.skip = null;
    const me = this; this.waterU = { get value() { return me._wy; }, set value(v) { me._wy = v; me.tiles.forEach((t) => { t.waterU.value = v; }); } };
  }
  get carveVor() { return this._vor; } set carveVor(f) { this._vor = f; this.tiles.forEach((t) => { t.carveVor = f; }); }
  get carve() { return this._carve; } set carve(f) { this._carve = f; this.tiles.forEach((t) => { t.carve = f; }); }
  key(i, j) { return i + "," + j; }
  centre(i, j) { return [(i - 2) * this.S, (j - 2) * this.S]; }
  nr(i, j) { i -= ERSTE; j -= ERSTE; return i < 0 || j < 0 || i >= this.N || j >= this.N ? -1 : j * this.N + i; }
  tileAt(x, z) { const i = Math.floor((x - this.ox + this.size / 2) / this.S), j = Math.floor((z - this.oz + this.size / 2) / this.S); return i < 0 || j < 0 || i >= this.N || j >= this.N ? null : this.cells[j * this.N + i]; }   /* schnell: wird tausendfach je Bild gefragt */
  tile(i, j) { const n = this.nr(i, j); return n < 0 ? null : this.cells[n]; }
  tilesFor(x0, z0, x1, z1) { const o = []; this.tiles.forEach((t) => { if (x1 >= t.ox - t.size / 2 && x0 <= t.ox + t.size / 2 && z1 >= t.oz - t.size / 2 && z0 <= t.oz + t.size / 2) o.push(t); }); return o; }
  /* Kachel (i, j) mit Daten anlegen oder ersetzen. size/res wie Terrain; Netze erst durch update(). */
  setze(i, j, size, res) {
    if (res === 512 && Math.abs(size - KACHEL) < 1) res = 1024;   /* v0.68: volle Kacheln immer mit 24-m-Raster */
    const old = this.tile(i, j); if (old) this.entferne(i, j);
    const c = this.centre(i, j), T = new Terrain(size, res, c[0], c[1], true); T.carve = this._carve; T.carveVor = this._vor; T.welt = this; this.lodNeu = true; T.onRebuild = this.onRebuild; T.waterU.value = this._wy; T.wi = i; T.wj = j;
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
  /* ---- Pinsel (v0.68): ein Ausschnitt über alle berührten Kacheln, gerechnet in pinsel.js. Rückgabe: geändertes Rechteck in Weltmetern ---- */
  nurAlt(x, z) { const T = this.tileAt(x, z); return T && T.res !== 1024 ? T : null; }   /* Kacheln in Sondergrößen (alte Importe): wie früher nur für sich */
  fenster(x, z, R) {
    const c = KACHEL / 1024, X = this.ox - this.size / 2, Z = this.oz - this.size / 2, m = this.N * 1024, i0 = clamp(Math.floor((x - R - X) / c), 0, m), i1 = clamp(Math.ceil((x + R - X) / c), 0, m), j0 = clamp(Math.floor((z - R - Z) / c), 0, m), j1 = clamp(Math.ceil((z + R - Z) / c), 0, m); if (i1 <= i0 || j1 <= j0) return null;
    const w = i1 - i0 + 1, d = j1 - j0 + 1, F = { x0: X + i0 * c, z0: Z + j0 * c, c: c, w: w, d: d, H: new Float32Array(w * d).fill(SEE), V: new Uint8Array(w * d), i0: i0, j0: j0 };
    this.stuecke(F, (T, a0, a1, b, tk, fk) => { F.H.set(T.h.subarray(tk, tk + a1 - a0 + 1), fk); F.V.fill(1, fk, fk + a1 - a0 + 1); }); return F;
  }
  /* jede Zeile jeder Kachel, die im Ausschnitt liegt: f(Kachel, von, bis, Zeile, Index in der Kachel, Index im Ausschnitt). Gemeinsame Kanten kommen in beiden Kacheln vor und bleiben so gleich */
  stuecke(F, f) { this.tiles.forEach((T) => { if (T.res !== 1024) return; const I = (T.wi - ERSTE) * 1024, J = (T.wj - ERSTE) * 1024, a0 = Math.max(0, F.i0 - I), a1 = Math.min(1024, F.i0 + F.w - 1 - I), b0 = Math.max(0, F.j0 - J), b1 = Math.min(1024, F.j0 + F.d - 1 - J); if (a0 > a1 || b0 > b1) return; for (let b = b0; b <= b1; b++) f(T, a0, a1, b, b * T.n + a0, (J + b - F.j0) * F.w + I + a0 - F.i0); }); }
  einsetzen(F) { this.stuecke(F, (T, a0, a1, b, tk, fk) => { T.h.set(F.H.subarray(fk, fk + a1 - a0 + 1), tk); }); return [F.x0 - F.c, F.z0 - F.c, F.x0 + F.w * F.c, F.z0 + F.d * F.c]; }
  /* leere Kacheln (offenes Meer) im Pinsel anlegen: Meeresboden auf −100 m, Sand, am Rand an die Nachbarn angeglichen */
  anlegen(x, z, r) {
    let neu = false; const S = this.S, a = (q, o) => Math.floor((q - o + this.size / 2) / S) + ERSTE;
    for (let j = a(z - r, this.oz); j <= a(z + r, this.oz); j++) for (let i = a(x - r, this.ox); i <= a(x + r, this.ox); i++) {
      if (this.nr(i, j) < 0 || this.tile(i, j)) continue; const T = this.setze(i, j, S, 1024), n = T.n, R = T.res, W = 24; T.h.fill(SEE); T.paint.fill(5); neu = true;
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach((e) => { const N = this.tile(i + e[0], j + e[1]); if (!N || N.res !== R) return; for (let q = 0; q <= R; q++) { const t0 = e[0] ? q * n + (e[0] > 0 ? R : 0) : (e[1] > 0 ? R : 0) * n + q, n0 = e[0] ? q * n + (e[0] > 0 ? 0 : R) : (e[1] > 0 ? 0 : R) * n + q, s = e[0] ? -e[0] : -e[1] * n, h = N.h[n0]; for (let w = 0; w <= W; w++) { const f = 1 - w / W, k = t0 + s * w; T.h[k] = Math.max(T.h[k], SEE + (h - SEE) * f * f * (3 - 2 * f)); } T.h[t0] = h; } });
      T.recalc();
    }
    return neu;
  }
  sculpt(mode, x, z, r, str, dt, target) {
    const A = this.nurAlt(x, z); if (A) return A.boxToWorld(A.sculpt(mode, x, z, r, str, dt, target));
    if (mode === "raise" || (mode === "flatten" && target > SEE + 1)) this.anlegen(x, z, r * 0.9);
    const F = this.fenster(x, z, r + 9 * KACHEL / 1024); if (!F || !F.V.some((v) => v)) return null; formen(F, mode, x, z, r, str, dt, target); return this.einsetzen(F);
  }
  erode(x, z, r, o) { const A = this.nurAlt(x, z); if (A) { const b = A.erode(x, z, r, o); return b && A.boxToWorld(b); } const F = this.fenster(x, z, r * 1.15 + 144); return F && F.V.some((v) => v) && erosion(F, x, z, r, o) ? this.einsetzen(F) : null; }
  paintAt(layer, x, z, r, smin, smax) { this.tilesFor(x - r, z - r, x + r, z + r).forEach((T) => T.paintAt(layer, x, z, r, smin, smax)); return [x - r - 48, z - r - 48, x + r + 48, z + r + 48]; }
  boxToWorld(b) { return b; }   /* Rechtecke der Welt sind schon in Metern (v0.68) */
  recalc() { this.tiles.forEach((t) => t.recalc()); }
  recalcWorld(b, live) { this.tilesFor(b[0], b[1], b[2], b[3]).forEach((t) => t.recalcWorld(b, live)); }
  rebuildWorld(b, live) { this.tilesFor(b[0], b[1], b[2], b[3]).forEach((t) => t.rebuildWorld(b, live)); }   /* v0.30.2: Straße geändert → nur dieses Rechteck */
  rebuild() { this.tiles.forEach((t) => t.rebuild()); }
  /* Flughafen-Detailflächen: jede Kachel bekommt die Rechtecke, die sie berühren (Flughäfen über eine Kachelgrenze werden dort geteilt) */
  setPatches(rects) { this.tiles.forEach((t) => { const h = t.size / 2; t.setPatches((rects || []).map((r) => [Math.max(r[0], t.ox - h), Math.max(r[1], t.oz - h), Math.min(r[2], t.ox + h), Math.min(r[3], t.oz + h)]).filter((r) => r[2] > r[0] && r[3] > r[1])); }); }
  toJSON() { const L = []; this.tiles.forEach((t) => L.push({ i: t.wi, j: t.wj, t: t.toJSON() })); return { S: this.S, n: this.N, tiles: L }; }
  fromJSON(o) { this.leeren(); (o && o.tiles || []).forEach((e) => { if (this.nr(e.i, e.j) < 0) return; const T = this.setze(e.i, e.j, e.t.size, e.t.res); T.fromJSON(e.t); }); return this.tiles.size > 0; }
  /* ---- Netze nach Kamera/Fokus (jedes Bild). all = alle Kacheln zeigen (Editor); view = Sichtweite (m) ---- */
  update(fx, fz, view, all, ms) {
    const todo = [], R = all ? 0 : this.feinR || 0, RN = this.feinN || 6000; let neu = !!this.lodNeu || R !== this._R || Math.abs(RN - (this._RN || 0)) > 800;
    if (this.fx == null || Math.hypot(fx - this.fx, fz - this.fz) > 1500) { this.fx = fx; this.fz = fz; this.tiles.forEach((t) => { t.sortiert = false; }); }
    this.tiles.forEach((t) => {
      const h = t.size / 2, dx = Math.max(0, Math.abs(fx - t.ox) - h), dz = Math.max(0, Math.abs(fz - t.oz) - h), d = Math.hypot(dx, dz), fk = t.fk;
      const want = all || d < view + 3000 ? strideFuer(d, t.meshed ? t.stride / fk : 0) * fk : 0;
      if (!want) { if (t.meshed && d > view + 5000) { t.dropMeshes(); neu = true; } }
      else if (!t.meshed) { t.makeMeshes(want, false); neu = true; }
      else if (t.stride !== want) { t.setStride(want, false); neu = true; }
      t.dist = d;
    });
    /* v0.68: Detailgrad je Block und Nähte, wenn sich etwas geändert hat oder man 150 m weiter ist */
    if (neu || this.lx == null || Math.hypot(fx - this.lx, fz - this.lz) > 150) { this.lodNeu = false; this.lx = fx; this.lz = fz; this._R = R; this._RN = RN; this.tiles.forEach((t) => t.lod(fx, fz, R, RN)); this.tiles.forEach((t) => t.naehtePruefen()); }
    { const jetzt = performance.now(); if (!this.malt || jetzt - (this._pT || 0) > 300) { this._pT = jetzt; this.tiles.forEach((t) => { if (t.pOff) t.pfNach(); }); } }
    this.tiles.forEach((t) => { if (!t.meshed) return; if (t.queue.length || t.eil.length) todo.push(t); else if (all) { if (t.bund) t.entbuendeln(); } else t.buendeln(); });   /* v0.40 */
    todo.sort((a, b) => (b.eil.length ? 1 : 0) - (a.eil.length ? 1 : 0) || a.dist - b.dist); const t0 = performance.now(), M = Math.max(ms || 6, todo.length && todo[0].eil.length ? 12 : 0);
    for (const t of todo) { const left = M - (performance.now() - t0); if (left <= 0) break; t.pump(left, fx, fz); }
  }
  /* ---- Nähte: gemeinsame Kante zweier Nachbarkacheln angleichen (Mittel), 3 Zellen nach innen auslaufen ---- */
  naht(A, B) {
    if (!A || !B || A.res !== B.res) return;
    const R = A.res, n = A.n, di = B.wi - A.wi, dj = B.wj - A.wj; if (Math.abs(di) + Math.abs(dj) !== 1) return;
    for (let q = 0; q <= R; q++) {
      let ia, ib, sa, sb;   /* ia/ib = Randpunkt in A/B, sa/sb = Schritt nach innen */
      if (di) { ia = q * n + (di > 0 ? R : 0); ib = q * n + (di > 0 ? 0 : R); sa = di > 0 ? -1 : 1; sb = -sa; }
      else { ia = (dj > 0 ? R : 0) * n + q; ib = (dj > 0 ? 0 : R) * n + q; sa = dj > 0 ? -n : n; sb = -sa; }
      const da = (A.h[ia] + B.h[ib]) / 2 - A.h[ia], db = (A.h[ia] + B.h[ib]) / 2 - B.h[ib];   /* Kante = Mittel, nach innen rund 150 m auslaufend */
      const nw = A.fk > 1 ? 7 : 3; for (let w = 0; w <= nw; w++) { const f = 1 - w / (nw + 1); A.h[ia + sa * w] += da * f; B.h[ib + sb * w] += db * f; }
    }
    [A, B].forEach((T) => { T.recalc(); if (T.meshed) T.setStride(T.stride, false); });
  }
  naehte(T) { [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((d) => { const B = this.tile(T.wi + d[0], T.wj + d[1]); if (B) this.naht(T, B); }); }
}
