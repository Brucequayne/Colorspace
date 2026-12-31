// ===== terrain.js · Gelände: Höhenraster, Low-Poly-Netz in Kacheln, Formen, Malen, Abfragen =====
// Raster RES × RES Zellen über SIZE Meter (seit v0.11: 360 × 360 Zellen à 4 m = 1440 m, doppelte Fläche), Mitte bei (0, 0). Jede Zelle = 2 Dreiecke mit abwechselnder Diagonale (Low-Poly-Look).
// h = Grundhöhe (was du formst), hr = gezeichnete Höhe = Grundhöhe mit eingebetteter Straße (die Straße drückt das Gelände weg).
// Gezeichnet wird in 10 × 10 Kacheln, damit beim Pinseln nur die betroffenen Kacheln neu gebaut werden.
import * as THREE from "three";
import { FS_U, FS_DECL, FS_FRAG } from "ef/fernschatten.js";
import { statisch } from "ef/buendel.js";
import { DECK_U, DECK_DECL, DECK_FARBE, DECK_NORMAL } from "ef/deckmuster.js";
import { clamp, lerp, hash2, b64, unb64, L2, tl } from "ef/core.js";
import { formen, erosion } from "ef/pinsel.js";

export const LAYERS = [
  { id: "grass", n: L2("Gras", "Grass"), c: "#6E9A45" },
  { id: "dry", n: L2("Trockenes Gras", "Dry grass"), c: "#A7A353" },
  { id: "forest", n: L2("Waldboden", "Forest floor"), c: "#4F6B34" },
  { id: "dirt", n: L2("Erde", "Dirt"), c: "#8A6A44" },
  { id: "gravel", n: L2("Kies", "Gravel"), c: "#9A948A" },
  { id: "sand", n: L2("Sand", "Sand"), c: "#D2BD88" },
  { id: "rock", n: L2("Fels", "Rock"), c: "#7D7A73" },
  { id: "snow", n: L2("Schnee", "Snow"), c: "#ECEFF2" },
  { id: "scrub", n: L2("Buschland", "Scrubland"), c: "#7E8B4C" },   /* seit v0.19: Biome-Import (Heide, Weinberg, Obstwiese) */
  { id: "asphalt", n: L2("Asphalt", "Asphalt"), c: "#3D3E41" }   /* v0.67: Farbe wie Pisten und Vorfeld (road.js) */
];
export const ASPHALT = 9;
export const LAYER_COL = LAYERS.map((l) => new THREE.Color(l.c));
const ROCK = new THREE.Color("#7D7A73");

// Map-Größe (seit Raycrr v0.17.1): Seitenlänge in Metern → Rastergröße. Kleine Maps bekommen ein feineres Raster.
export const MAP_STD = 1440, MAP_MAX = 24576;   // Euro Flight Simulator: bis 24 × 24 km (Testgelände)
export const HMAX = 3000;   /* höchste/tiefste Geländehöhe in m (seit v0.15.1) */
export function rasterFuer(size, fein) {
  size = Math.max(10, Math.min(MAP_MAX, +size || MAP_STD));
  /* seit v0.19: Tiles aus dem Import (fein = true) und Karten über 24 km bekommen bis zu 512 × 512 Zellen (24,576 km → 48-m-Zellen); seit v0.68 volle Kacheln aus dem Import 1024 × 1024 (24 m) */
  if (fein && Math.abs(size - MAP_MAX) < 1) return { size: MAP_MAX, res: 1024, cell: 24 };
  if (size > 24000 || (fein && size > MAP_STD)) { const cell = Math.ceil(size / 512), res = Math.round(size / cell); return { size: res * cell, res: res, cell: cell }; }
  // über 1440 m wächst die Zelle mit, damit das Raster höchstens 300 × 300 Zellen hat (24 km → 80-m-Zellen; Flugplatz-Flächen sind eben)
  const cell = size <= 40 ? 0.5 : size <= 160 ? 1 : size <= 640 ? 2 : size <= MAP_STD ? 4 : Math.ceil(size / 300 / 10) * 10, res = Math.max(4, Math.round(size / cell));
  return { size: res * cell, res: res, cell: cell };
}
/* v0.68: 48-m-Raster (m × m Punkte) auf das 24-m-Raster (n = 2m − 1). Die Zwischenpunkte liegen genau auf den alten Dreiecken (Diagonale wie im Netz), die Fläche ändert sich also nicht.
   Bodenart der Zwischenpunkte: eine der beiden Nachbarn, fest ausgewürfelt (sonst verschöben sich alle Grenzen in eine Richtung) */
export function hochrechnen(h, p, m, H, P, n) {
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const k = j * m + i, f = 2 * j * n + 2 * i, r = i < m - 1, d = j < m - 1; H[f] = h[k]; P[f] = p[k];
    if (r) { H[f + 1] = (h[k] + h[k + 1]) / 2; P[f + 1] = p[k] === p[k + 1] || hash2(i, j, 61) < 0.5 ? p[k] : p[k + 1]; }
    if (d) { H[f + n] = (h[k] + h[k + m]) / 2; P[f + n] = p[k] === p[k + m] || hash2(i, j, 62) < 0.5 ? p[k] : p[k + m]; }
    if (r && d) { const a = (i + j) & 1 ? k + 1 : k, b = (i + j) & 1 ? k + m : k + m + 1; H[f + n + 1] = (h[a] + h[b]) / 2; P[f + n + 1] = p[a] === p[b] || hash2(i, j, 63) < 0.5 ? p[a] : p[b]; }
  }
}
export class Terrain {
  constructor(size = 1440, res = 360, ox = 0, oz = 0, lazy = false) {
    /* ox/oz (seit v0.20): Mittelpunkt dieser Kachel in der Welt. Alle Abfragen nehmen Weltkoordinaten; die Netze liegen in lokalen Koordinaten, die Gruppe sitzt bei (ox, 0, oz).
       lazy = true: nur Daten, Netze erst mit makeMeshes() (Welt-Kacheln weit weg brauchen kein Netz). */
    this.ox = ox; this.oz = oz; this.stride = 1; this.meshed = false; this.queue = [];
    this.size = size; this.res = res; this.cell = size / res; this.n = res + 1; this.org = -size / 2;
    this.h = new Float32Array(this.n * this.n); this.hr = new Float32Array(this.n * this.n); this.paint = new Uint8Array(this.n * this.n);
    this.fk = res === 1024 && size > 20000 ? 2 : 1;   /* v0.68: feine Kachel (24 m). fk = Schrittweite des alten 48-m-Rasters */
    this.CH = this.fk === 2 ? 64 : res % 36 === 0 ? 36 : [40, 32, 30, 24, 20, 16, 12, 10, 8, 5, 4].find((c) => res % c === 0) || res; this.nch = res / this.CH;   // Kachelgröße muss im Raster aufgehen (kleine Maps seit v0.17.1)
    this.det = new Uint8Array(this.nch * this.nch); this.eil = [];   /* det: Block hat Formen, die nur das feine Raster zeigt */
    this.group = new THREE.Group(); this.group.position.set(ox, 0, oz); statisch(this.group); this.chunks = []; this.bund = null;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    /* Wasserspiegel (v0.17.8): Gelände unter dem Wasserstand wird gar nicht gezeichnet (Fragment für Fragment, exakt), das Wasser liegt dahinter.
       So gibt es zwischen Gelände und Wasser keinen Tiefenstreit mehr (das war das Flackern). -1e9 = aus. */
    this.waterU = { value: -1e9 };
    this.matP = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });   /* v0.39.9: Flughafen-Flächen – ohne Pflanzendecke */
    const bau = (deck) => (sh) => {
      if (deck) { sh.uniforms.uDk = DECK_U.uDk; sh.fragmentShader = DECK_DECL + sh.fragmentShader.replace("#include <color_fragment>", DECK_FARBE).replace("#include <normal_fragment_maps>", DECK_NORMAL); }
      sh.uniforms.uWaterY = this.waterU;
      /* v0.23: Der Wasser-Test steht jetzt am Ende des Shaders und rechnet die Welthöhe aus vViewPosition. Stand er vorne (vor Licht/Schatten), fielen
         mit Nebel + Schatten auf manchen Grafiktreibern ganze Geländeblöcke weg – aus großer Höhe fehlte z. B. fast die ganze Nordinsel von Noahs Hauptkarte. */
      Object.keys(FS_U).forEach((k) => { sh.uniforms[k] = FS_U[k]; });   /* Fern-Schatten (v0.27.2) */
      sh.fragmentShader = "uniform float uWaterY;\n" + FS_DECL + sh.fragmentShader.replace("#include <aomap_fragment>", FS_FRAG).replace("#include <dithering_fragment>", "#include <dithering_fragment>\n{ float wyF = cameraPosition.y - (transpose(mat3(viewMatrix)) * vViewPosition).y; if (wyF < uWaterY - (0.03 + length(vViewPosition) * 4.0e-6)) discard; }   /* v0.29.4: Spielraum, damit Land genau auf Wasserhöhe nicht pro Pixel zwischen Land und Wasser springt */");
    };
    this.mat.onBeforeCompile = bau(true); this.matP.onBeforeCompile = bau(false); this.mat.customProgramCacheKey = () => "efgelD"; this.matP.customProgramCacheKey = () => "efgel";
    this.carve = null;   // (x, z, grundhöhe, zellgröße) => gezeichnete Höhe (von der Welt, alle Straßen)
    this.patches = [];   // Detail-Flächen (seit v0.16.1): feineres Raster in Flughafen-Zonen
    if (!lazy) this.makeMeshes(1, true);
  }
  /* Netze anlegen (Gelände-Kacheln). stride k: nur jede k-te Gitterlinie (k = 1 voll, 4 = 4-fach gröber). now = sofort bauen, sonst über pump() verteilt. */
  makeMeshes(k, now) {
    if (this.meshed) { this.setStride(k, now); return; }
    this.meshed = true; this.stride = this.CH % k === 0 ? k : 1;
    for (let cz = 0; cz < this.nch; cz++) for (let cx = 0; cx < this.nch; cx++) {
      const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, this.mat); m.visible = false; m.renderOrder = -3;   /* unsichtbar, bis buildChunk sie füllt (v0.23) */ m.receiveShadow = true; m.castShadow = true; m.userData.terrain = true;   /* renderOrder: Stadtflächen (v0.17) zeichnen sich danach */ // seit v0.21.1: Hügel werfen Schatten
      this.group.add(m); this.chunks.push({ m: m, cx: cx, cz: cz, st: 0 });
    }
    if (now) this.chunks.forEach((c) => this.buildChunk(c)); else { this.queue = this.chunks.slice(); this.queue.forEach((c) => { c.iq = true; }); this.sortiert = false; }
    this.patches.forEach((P) => P.tiles.forEach((T) => { this.group.add(T.m); this.pBuild(P, T); }));   /* v0.24: Detail-Flächen (Flughäfen) auch bauen – in der Kachel-Welt wurden sie vorher nie gebaut, rund um die Pisten fehlte der Boden */
  }
  /* v0.40: ferne Gelände-Kacheln (gröberes Raster) in 16 große Netze statt 256 kleine legen. Gleiche Dreiecke, viel weniger Zeichenbefehle.
     v0.49.91: je Gruppe (4 × 4 Blöcke, 6 km) einzeln, damit nahe Gruppen schon fein sein können (feinUm) und die fernen gebündelt bleiben */
  gruppe(c) { return Math.floor(c.cz / 4) * (this.nch / 4) + Math.floor(c.cx / 4); }
  /* Detailgrad je Block (v0.68, vorher feinUm). R: ferne Kacheln (Schritt 4 und 8) bekommen in diesem Umkreis das 48-m-Raster (Grafik „Gelände: Hoch“).
     RN: Blöcke mit feinen Formen (det) zeigen in diesem Umkreis das volle 24-m-Raster. Blöcke ohne feine Formen bleiben bei 48 m, das sähe genauso aus. */
  lod(x, z, R, RN) {
    if (!this.meshed) return; const fk = this.fk, st = this.stride, weit = st > fk && this.nch % 4 === 0, s = this.CH * this.cell, x0 = this.ox + this.org, z0 = this.oz + this.org, ab = (a, b, w) => Math.hypot(Math.max(0, x0 + a * s - x, x - x0 - a * s - w), Math.max(0, z0 + b * s - z, z - z0 - b * s - w));
    if (st <= fk && fk === 1) return; let F = null;
    if (weit) {
      const n = this.nch / 4; F = this.fein || (this.fein = new Array(n * n).fill(false)); const hat = new Uint8Array(n * n); this.chunks.forEach((c) => { if (this.det[c.cz * this.nch + c.cx]) hat[this.gruppe(c)] = 1; });
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const g = b * n + a, d = ab(a * 4, b * 4, s * 4); F[g] = (R > 0 && d < (F[g] ? R + 2500 : R)) || (hat[g] === 1 && d < (F[g] ? RN + 1200 : RN)); }
    }
    this.chunks.forEach((c) => {
      let k = weit && !F[this.gruppe(c)] ? st : Math.min(st, fk); if (fk > 1 && this.det[c.cz * this.nch + c.cx] && ab(c.cx, c.cz, s) < (c.k === 1 ? RN + 600 : RN)) k = 1;
      k = k === st ? 0 : k; if (k !== (c.k || 0)) { c.k = k; this.reihe(c); }
    });
  }
  /* Schrittweite des Blocks (cx, cz), auch über den Kachelrand hinaus (welt). 0 = dort ist kein Netz */
  schritt(cx, cz) {
    const n = this.nch; if (cx >= 0 && cz >= 0 && cx < n && cz < n) { const c = this.chunks[cz * n + cx]; return c ? c.k || this.stride : 0; }
    const W = this.welt; if (!W) return 0; const T = W.tile(this.wi + (cx < 0 ? -1 : cx >= n ? 1 : 0), this.wj + (cz < 0 ? -1 : cz >= n ? 1 : 0)); return T && T.meshed && T.res === this.res ? T.schritt((cx + n) % n, (cz + n) % n) : 0;
  }
  /* Kennung der gröberen Nachbarn: West, Ost, Nord, Süd (0 = nicht gröber). An diesen Kanten folgt der Block der gröberen Linie, damit keine Spalten entstehen */
  naht4(c) { const K = c.k || this.stride, g = (a, b) => { const k = this.schritt(c.cx + a, c.cz + b); return k > K ? k : 0; }; return g(-1, 0) + g(1, 0) * 32 + g(0, -1) * 1024 + g(0, 1) * 32768; }
  naehtePruefen() { if (this.meshed) this.chunks.forEach((c) => { if (c.st && c.st === (c.k || this.stride) && c.sg !== this.naht4(c)) this.reihe(c); }); }
  reihe(c) { if (!c.iq) { c.iq = true; this.queue.push(c); } this.sortiert = false; }
  buendeln() {
    if (this.fertig || !this.meshed || this.queue.length || this.eil.length || this.stride <= this.fk || this.nch % 4) return; const n = this.nch / 4, L = Array.from({ length: n * n }, () => []); if (!this.bund) this.bund = new Array(n * n).fill(null); this.fertig = true; this.chunks.forEach((c) => { L[this.gruppe(c)].push(c); });
    L.forEach((l, gi) => {
      if (this.bund[gi] || (this.fein && this.fein[gi]) || l.some((c) => c.k || c.st !== this.stride)) return;
      const g = new THREE.BufferGeometry(); ["position", "normal", "color"].forEach((k) => { let s = 0; l.forEach((c) => { s += c.m.geometry.attributes[k].array.length; }); const A = new Float32Array(s); let o = 0; l.forEach((c) => { const q = c.m.geometry.attributes[k].array; A.set(q, o); o += q.length; }); g.setAttribute(k, new THREE.BufferAttribute(A, 3)); });
      g.computeBoundingSphere(); g.computeBoundingBox(); const m = new THREE.Mesh(g, this.mat); m.renderOrder = -3; m.receiveShadow = true; m.castShadow = true; m.userData.terrain = true; this.group.add(m); this.bund[gi] = m; l.forEach((c) => { c.m.visible = false; });
    });
  }
  entbuendeln(gi) {
    this.fertig = false; if (!this.bund) return; const weg = (m) => { this.group.remove(m); m.geometry.dispose(); };
    if (gi != null) { if (this.bund[gi]) { weg(this.bund[gi]); this.bund[gi] = null; this.chunks.forEach((c) => { if (this.gruppe(c) === gi) c.m.visible = !!c.st; }); } return; }
    this.bund.forEach((m) => { if (m) weg(m); }); this.bund = null; this.chunks.forEach((c) => { c.m.visible = !!c.st; });
  }
  dropMeshes() {
    this.entbuendeln(); this.meshed = false; this.queue = []; this.eil = []; this.fein = null;
    this.chunks.forEach((c) => { this.group.remove(c.m); c.m.geometry.dispose(); }); this.chunks = [];
    this.patches.forEach((P) => P.tiles.forEach((T) => this.group.remove(T.m)));
  }
  setStride(k, now) {
    k = this.CH % k === 0 ? k : 1; if (!this.meshed) { this.makeMeshes(k, now); return; } if (k === this.stride) return;
    this.entbuendeln(); this.stride = k; this.fein = null; this.sortiert = false; this.chunks.forEach((c) => { c.k = 0; c.iq = false; }); if (now) { this.queue = []; this.chunks.forEach((c) => this.buildChunk(c)); } else { this.queue = this.chunks.filter((c) => c.st !== k); this.queue.forEach((c) => { c.iq = true; }); }   /* v0.49.91: schon passende Blöcke nicht noch einmal */
  }
  /* Warteschlange abarbeiten (Welt-Kacheln): höchstens ms Millisekunden; gibt zurück, ob noch etwas offen ist */
  pump(ms, x, z) {
    if (x != null && !this.sortiert && this.queue.length > 1) { const s = this.CH * this.cell, D = (c) => Math.hypot(this.ox + this.org + (c.cx + 0.5) * s - x, this.oz + this.org + (c.cz + 0.5) * s - z); this.queue.sort((a, b) => D(a) - D(b)); this.sortiert = true; }   /* v0.49.91: das Nächste zuerst */
    const t0 = performance.now(); while (this.eil.length && performance.now() - t0 < ms) { const c = this.eil.shift(); c.ie = false; if (c.m.parent) this.buildChunk(c); }   /* v0.68: beim Pinseln geänderte Blöcke zuerst, reihum */
    while (this.queue.length && performance.now() - t0 < ms) { const c = this.queue.shift(); c.iq = false; if (c.m.parent && (c.neu || c.st !== (c.k || this.stride) || c.sg !== this.naht4(c))) this.buildChunk(c); } return this.queue.length + this.eil.length > 0;
  }
  /* Rechteck aus Rasterpunkten (i0, j0, i1, j1) in Weltmeter */
  boxToWorld(b) { return [this.ox + this.org + b[0] * this.cell, this.oz + this.org + b[1] * this.cell, this.ox + this.org + b[2] * this.cell, this.oz + this.org + b[3] * this.cell]; }
  idx(i, j) { return j * this.n + i; }
  // Gezeichnete Höhe aus Grundhöhe + Straße neu rechnen (Bereich in Rasterpunkten)
  recalc(i0 = 0, j0 = 0, i1 = this.res, j1 = this.res, live) {
    i0 = clamp(i0, 0, this.res); j0 = clamp(j0, 0, this.res); i1 = clamp(i1, 0, this.res); j1 = clamp(j1, 0, this.res);
    const cz = this.cell * this.fk; if (this.carveVor) this.carveVor((i1 - i0) * (j1 - j0) > 1500 || (!live && this.patches.length > 0));   /* v0.68: Straßen nur dort fragen, wo welche sind */
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = this.idx(i, j), b = this.h[k];
      this.hr[k] = this.carve ? this.carve(this.ox + this.org + i * this.cell, this.oz + this.org + j * this.cell, b, cz) : b;   // seit v0.13 rechnet die Welt alle Straßen zusammen
    }
    if (!live) this.patches.forEach((P) => this.pRecalc(P, i0, j0, i1, j1)); if (this.carveVor) this.carveVor(false); this.detNeu(i0, j0, i1, j1);
  }
  /* Welche Blöcke zeigen Formen, die im 48-m-Raster verloren gingen? (v0.68) */
  detNeu(i0, j0, i1, j1) {
    if (this.fk < 2) return; const CH = this.CH, n = this.n, H = this.hr, N = this.nch, sk = this.skip, res = this.res, a0 = clamp(Math.floor((i0 - 1) / CH), 0, N - 1), a1 = clamp(Math.floor((i1 + 1) / CH), 0, N - 1), b0 = clamp(Math.floor((j0 - 1) / CH), 0, N - 1), b1 = clamp(Math.floor((j1 + 1) / CH), 0, N - 1), E = 0.06;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      let d = 0; for (let j = b * CH; j < (b + 1) * CH && !d; j += 2) for (let i = a * CH; i < (a + 1) * CH; i += 2) {
        if (sk && sk[j * res + i]) continue; const k = j * n + i, p = H[k], q = H[k + 2], r = H[k + 2 * n], s = H[k + 2 * n + 2];
        if (Math.abs(H[k + 1] - (p + q) / 2) > E || Math.abs(H[k + n] - (p + r) / 2) > E || Math.abs(H[k + n + 1] - (((i + j) >> 1) & 1 ? (q + r) / 2 : (p + s) / 2)) > E) { d = 1; break; }
      }
      if (this.det[b * N + a] !== d) { this.det[b * N + a] = d; if (this.welt) this.welt.lodNeu = true; }
    }
  }
  // Kacheln neu bauen (alle oder Bereich in Zellen)
  rebuild(i0 = 0, j0 = 0, i1 = this.res, j1 = this.res, live) {   /* live (v0.68): Blöcke nur vormerken, pump() baut sie in den nächsten Bildern */
    const CH = this.CH; if (!this.meshed) return;
    this.chunks.forEach((ch) => {
      const a0 = ch.cx * CH, b0 = ch.cz * CH;
      if (a0 > i1 || a0 + CH < i0 || b0 > j1 || b0 + CH < j0) return;
      if (live && this.welt) { ch.neu = true; if (!ch.ie) { ch.ie = true; this.eil.push(ch); } } else this.buildChunk(ch);
    });
    if (live && this.welt) { if (this.patches.some((P) => P.i0 <= i1 + 1 && P.i1 >= i0 - 1 && P.j0 <= j1 + 1 && P.j1 >= j0 - 1)) { const q = this.pOff; this.pOff = q ? [Math.min(q[0], i0), Math.min(q[1], j0), Math.max(q[2], i1), Math.max(q[3], j1)] : [i0, j0, i1, j1]; } } else this.pfBauen(i0, j0, i1, j1);
    if (this.onRebuild) this.onRebuild();   /* Stadtflächen/-straßen folgen dem Gelände (v0.17) */
  }
  /* v0.68: Flughafen-Flächen (6-m-Raster) sind teuer. Beim Pinseln folgen sie nur alle 0,3 s und am Ende des Strichs */
  pfNach() { const q = this.pOff; if (!q) return; this.pOff = null; if (this.carveVor) this.carveVor(true); this.patches.forEach((P) => this.pRecalc(P, q[0], q[1], q[2], q[3])); if (this.carveVor) this.carveVor(false); this.pfBauen(q[0], q[1], q[2], q[3]); }
  pfBauen(i0, j0, i1, j1) {
    this.patches.forEach((P) => P.tiles.forEach((T) => { const ci0 = P.i0 + T.a0 / P.k, cj0 = P.j0 + T.b0 / P.k, ci1 = P.i0 + (T.a0 + T.w) / P.k, cj1 = P.j0 + (T.b0 + T.h) / P.k; if (ci0 > i1 + 1 || ci1 < i0 - 1 || cj0 > j1 + 1 || cj1 < j0 - 1) return; this.pBuild(P, T); }));
  }
  // ---------- Detail-Flächen (seit v0.16.1) ----------
  // Rechtecke (Welt-Koordinaten) werden aufs grobe Raster erweitert, Überlappungen zusammengelegt. Darin wird das grobe Netz ausgelassen und
  // ein k-mal feineres Netz gezeichnet: Grundhöhe = grobe Fläche (gleiche Dreiecke), darauf die Straßen-Einbettung im feinen Raster.
  // Der Rand liegt genau auf den groben Kanten, deshalb keine Spalten. heightAt liefert dort die feine Höhe (Physik, Pflanzen, Editor).
  setPatches(rects) {
    /* Feine Bodenfarbe (v0.30.2): bemalte Detail-Flächen merken und in die neuen Flächen übernehmen (gleiche Stelle → gleiche Farbe) */
    const quellen = this.patches.filter((P) => P.edited && !this.pfNeu).map((P) => ({ x0: P.x0, z0: P.z0, c: P.c, nx: P.nx, nz: P.nz, pt: P.pt })).concat(this.pfAlt || []);
    this.patches.forEach((P) => P.tiles.forEach((T) => { this.group.remove(T.m); T.m.geometry.dispose(); })); this.patches = []; this.pfNeu = false;
    let R = (rects || []).map((r) => [clamp(Math.floor((r[0] - this.ox - this.org) / this.cell), 0, this.res), clamp(Math.floor((r[1] - this.oz - this.org) / this.cell), 0, this.res), clamp(Math.ceil((r[2] - this.ox - this.org) / this.cell), 0, this.res), clamp(Math.ceil((r[3] - this.oz - this.org) / this.cell), 0, this.res)]).filter((r) => r[2] > r[0] && r[3] > r[1]);
    if (this.fk > 1) R = R.map((r) => [r[0] - r[0] % 2, r[1] - r[1] % 2, r[2] + r[2] % 2, r[3] + r[3] % 2]);   /* v0.68: auf dem 48-m-Raster, damit auch der 48-m-Detailgrad genau anschließt */
    for (let it = 0; it < 20; it++) { let hit = false; for (let a = 0; a < R.length && !hit; a++) for (let b = a + 1; b < R.length && !hit; b++) { const A = R[a], B = R[b]; if (A[0] <= B[2] && B[0] <= A[2] && A[1] <= B[3] && B[1] <= A[3]) { R[a] = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])]; R.splice(b, 1); hit = true; } } if (!hit) break; }
    this.skip = R.length ? new Uint8Array(this.res * this.res) : null;
    R.forEach((r) => {
      const cw = r[2] - r[0], chh = r[3] - r[1]; let k = this.cell >= 40 ? 8 : this.cell >= 8 ? 4 : this.cell >= 2 ? 4 : 2;   // Noahs Wunsch: 4–8 × feiner
      while (k > 2 && cw * k * chh * k > 700000) k--;   // Obergrenze ~1,4 Mio. Dreiecke je Fläche
      const nx = cw * k, nz = chh * k, P = { i0: r[0], j0: r[1], i1: r[2], j1: r[3], k: k, c: this.cell / k, nx: nx, nz: nz, n1: nx + 1, x0: this.org + r[0] * this.cell, z0: this.org + r[1] * this.cell, hr: new Float32Array((nx + 1) * (nz + 1)), tiles: [] };
      const TS = 48; for (let b = 0; b < nz; b += TS) for (let a = 0; a < nx; a += TS) {
        const w = Math.min(TS, nx - a), h = Math.min(TS, nz - b), g = new THREE.BufferGeometry(), nv = w * h * 6;
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
        const m = new THREE.Mesh(g, this.matP); m.renderOrder = -3; m.receiveShadow = true; m.castShadow = true; m.userData.terrain = true; if (this.meshed) this.group.add(m); P.tiles.push({ m: m, a0: a, b0: b, w: w, h: h });
      }
      for (let j = r[1]; j < r[3]; j++) for (let i = r[0]; i < r[2]; i++) this.skip[j * this.res + i] = 1;
      this.pFarben(P, quellen);
      this.patches.push(P);
    });
    /* Quellen ohne neue Fläche (Zone gelöscht/verkleinert) bleiben für diese Sitzung gemerkt, falls die Zone wiederkommt */
    this.pfAlt = quellen.filter((q) => !this.patches.some((P) => q.x0 < P.x0 + P.nx * P.c && P.x0 < q.x0 + q.nx * q.c && q.z0 < P.z0 + P.nz * P.c && P.z0 < q.z0 + q.nz * q.c)).slice(0, 8);
  }
  /* Feine Bodenarten einer Detail-Fläche: Grundlage = grobe Bodenart (wie bisher), darüber, was in Quellen (alte Flächen, gespeicherte Daten) fein gemalt war */
  pFarben(P, quellen) {
    const k = P.k, n1 = P.n1, pt = P.pt = new Uint8Array(n1 * (P.nz + 1));
    for (let b = 0; b <= P.nz; b++) { const row = (P.j0 + Math.round(b / k)) * this.n + P.i0; for (let a = 0; a <= P.nx; a++) pt[b * n1 + a] = this.paint[row + Math.round(a / k)]; }
    (quellen || []).forEach((Q) => {
      const ax0 = Math.max(0, Math.ceil((Q.x0 - P.x0) / P.c - 1e-6)), ax1 = Math.min(P.nx, Math.floor((Q.x0 + Q.nx * Q.c - P.x0) / P.c + 1e-6)), bz0 = Math.max(0, Math.ceil((Q.z0 - P.z0) / P.c - 1e-6)), bz1 = Math.min(P.nz, Math.floor((Q.z0 + Q.nz * Q.c - P.z0) / P.c + 1e-6));
      if (ax0 > ax1 || bz0 > bz1) return;
      for (let b = bz0; b <= bz1; b++) { const qb = clamp(Math.round((P.z0 + b * P.c - Q.z0) / Q.c), 0, Q.nz); for (let a = ax0; a <= ax1; a++) { const qa = clamp(Math.round((P.x0 + a * P.c - Q.x0) / Q.c), 0, Q.nx); pt[b * n1 + a] = Q.pt[qb * (Q.nx + 1) + qa]; } }
      P.edited = true;
    });
  }
  // Höhe auf dem groben Netz (H = h oder hr), wie heightAt ohne Detail-Flächen
  coarseAt(H, x, z) {
    const gx = clamp((x - this.org) / this.cell, 0, this.res - 1e-4), gz = clamp((z - this.org) / this.cell, 0, this.res - 1e-4);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, n = this.n;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    if ((i + j) & 1) return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    return fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (c - a) * fz + (d - c) * fx;
  }
  pRecalc(P, i0, j0, i1, j1) {
    const k = P.k, a0 = clamp((i0 - P.i0) * k - k, 0, P.nx), a1 = clamp((i1 - P.i0) * k + k, 0, P.nx), b0 = clamp((j0 - P.j0) * k - k, 0, P.nz), b1 = clamp((j1 - P.j0) * k + k, 0, P.nz);
    if (a0 > a1 || b0 > b1) return;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const x = P.x0 + a * P.c, z = P.z0 + b * P.c, edge = a === 0 || b === 0 || a === P.nx || b === P.nz;
      if (edge) { P.hr[b * P.n1 + a] = this.coarseAt(this.hr, x, z); continue; }   // Rand = grobe Kante (keine Spalten)
      const base = this.coarseAt(this.h, x, z); P.hr[b * P.n1 + a] = this.carve ? this.carve(x + this.ox, z + this.oz, base, P.c) : base;
    }
  }
  pBuild(P, T) {
    const g = T.m.geometry, Pa = g.attributes.position.array, N = g.attributes.normal.array, Co = g.attributes.color.array, hr = P.hr, n1 = P.n1, c = P.c, k = P.k;
    let v = 0; const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), col = new THREE.Color();
    const pt = P.pt, lay = (a, b) => pt[b * n1 + a];   /* feine Bodenart je Punkt (v0.30.2, vorher die grobe Zelle) */
    const tri = (i, j, A, B, C, ti) => {
      const pts = [A, B, C];
      for (let q = 0; q < 3; q++) { const pi = pts[q][0], pj = pts[q][1]; Pa[v * 3 + q * 3] = P.x0 + pi * c; Pa[v * 3 + q * 3 + 1] = hr[pj * n1 + pi]; Pa[v * 3 + q * 3 + 2] = P.z0 + pj * c; }
      va.fromArray(Pa, v * 3); vb.fromArray(Pa, v * 3 + 3); vc.fromArray(Pa, v * 3 + 6); nn.crossVectors(e1.subVectors(vb, va), e2.subVectors(vc, va)).normalize();
      const L0 = lay(A[0], A[1]), L1 = lay(B[0], B[1]), L2_ = lay(C[0], C[1]), L = L1 === L2_ ? L1 : L0;
      col.copy(LAYER_COL[L]); if (L !== 7 && L !== ASPHALT && nn.y < 0.82) col.lerp(ROCK, clamp((0.82 - nn.y) / 0.22, 0, 1));
      col.multiplyScalar(L === ASPHALT ? 0.97 + hash2(i * 2 + ti, j, 9) * 0.05 : 0.9 + hash2(i * 2 + ti, j, 9) * 0.14);
      for (let q = 0; q < 3; q++) { N[v * 3 + q * 3] = nn.x; N[v * 3 + q * 3 + 1] = nn.y; N[v * 3 + q * 3 + 2] = nn.z; Co[v * 3 + q * 3] = col.r; Co[v * 3 + q * 3 + 1] = col.g; Co[v * 3 + q * 3 + 2] = col.b; }
      v += 3;
    };
    for (let jj = 0; jj < T.h; jj++) for (let ii = 0; ii < T.w; ii++) {
      const i = T.a0 + ii, j = T.b0 + jj, A = [i, j], B = [i + 1, j], Cc = [i, j + 1], D = [i + 1, j + 1];
      if ((i + j) & 1) { tri(i, j, A, Cc, B, 0); tri(i, j, B, Cc, D, 1); } else { tri(i, j, A, Cc, D, 0); tri(i, j, A, D, B, 1); }
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.color.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox();
  }
  patchAt(x, z) { for (const P of this.patches) if (x >= P.x0 && z >= P.z0 && x <= P.x0 + P.nx * P.c && z <= P.z0 + P.nz * P.c) return P; return null; }
  buildChunk(ch) {
    if (this.nch % 4) this.entbuendeln(); else this.entbuendeln(this.gruppe(ch));
    const CH = this.CH, K = ch.k || this.stride, NQ = CH / K, nv = NQ * NQ * 6, sg = this.naht4(ch); let g = ch.m.geometry; ch.neu = false; ch.sg = sg;
    if (ch.st !== K || !g.attributes.position) {   /* Größe passt nicht (anderer stride): Puffer neu */
      /* v0.23: immer eine ganz neue Geometrie statt neuer Attribute an der alten – manche Grafiktreiber zeichneten sonst mit veralteten Puffern weiter (fehlende Geländeblöcke) */
      const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g2.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); g2.setAttribute("color", new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      g.dispose(); ch.m.geometry = g = g2; ch.st = K;
    }
    const P = g.attributes.position.array, N = g.attributes.normal.array, Co = g.attributes.color.array;
    const hr = this.hr, cell = this.cell, org = this.org, n = this.n, pt = this.paint, sk = this.skip, res = this.res, fk = K >= this.fk ? this.fk : 1;
    /* Höhen dieses Blocks; an Kanten zu gröberen Nachbarn liegt der Punkt auf deren Linie (v0.68) */
    const m1 = NQ + 1, Y = new Float32Array(m1 * m1), i0 = ch.cx * CH, j0 = ch.cz * CH;
    for (let b = 0; b <= NQ; b++) for (let a = 0; a <= NQ; a++) Y[b * m1 + a] = hr[(j0 + b * K) * n + i0 + a * K];
    if (sg) [[sg & 31, 0, 0, 0, 1], [(sg >> 5) & 31, NQ, 0, 0, 1], [(sg >> 10) & 31, 0, 0, 1, 0], [(sg >> 15) & 31, 0, NQ, 1, 0]].forEach((e) => { const q = e[0] / K; if (q > 1) for (let u = 0; u <= NQ; u++) { const o = u % q; if (!o) continue; const v = u - o, A = Y[(e[2] + e[4] * v) * m1 + e[1] + e[3] * v], B = Y[(e[2] + e[4] * (v + q)) * m1 + e[1] + e[3] * (v + q)]; Y[(e[2] + e[4] * u) * m1 + e[1] + e[3] * u] = A + (B - A) * o / q; } });
    let v = 0;
    const tri = (i, j, a1, b1, a2, b2, a3, b3, ti) => {   /* v0.68: ohne Zwischenobjekte, etwa 3-mal so schnell */
      const y1 = Y[b1 * m1 + a1], y2 = Y[b2 * m1 + a2], y3 = Y[b3 * m1 + a3], q = v * 3;
      P[q] = org + (i0 + a1 * K) * cell; P[q + 1] = y1; P[q + 2] = org + (j0 + b1 * K) * cell; P[q + 3] = org + (i0 + a2 * K) * cell; P[q + 4] = y2; P[q + 5] = org + (j0 + b2 * K) * cell; P[q + 6] = org + (i0 + a3 * K) * cell; P[q + 7] = y3; P[q + 8] = org + (j0 + b3 * K) * cell;
      const ax = P[q + 3] - P[q], ay = y2 - y1, az = P[q + 5] - P[q + 2], bx = P[q + 6] - P[q], by = y3 - y1, bz = P[q + 8] - P[q + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      // Farbe: häufigste Bodenart der drei Ecken, steile Hänge werden zu Fels, leichte Helligkeitsvariation je Dreieck
      const L0 = pt[(j0 + b1 * K) * n + i0 + a1 * K], L1 = pt[(j0 + b2 * K) * n + i0 + a2 * K], L2_ = pt[(j0 + b3 * K) * n + i0 + a3 * K], L = L1 === L2_ ? L1 : L0, C = LAYER_COL[L];
      const f = L !== 7 && L !== ASPHALT && ny < 0.82 ? clamp((0.82 - ny) / 0.22, 0, 1) : 0, br = L === ASPHALT ? 0.97 + hash2(i / fk * 2 + ti, j / fk, 7) * 0.05 : 0.9 + hash2(i / fk * 2 + ti, j / fk, 7) * 0.14, cr = (C.r + (ROCK.r - C.r) * f) * br, cg = (C.g + (ROCK.g - C.g) * f) * br, cb = (C.b + (ROCK.b - C.b) * f) * br;
      for (let u = q; u < q + 9; u += 3) { N[u] = nx; N[u + 1] = ny; N[u + 2] = nz; Co[u] = cr; Co[u + 1] = cg; Co[u + 2] = cb; }
      v += 3;
    };
    for (let b = 0; b < NQ; b++) for (let a = 0; a < NQ; a++) {
      const i = i0 + a * K, j = j0 + b * K;
      if (sk && sk[j * res + i]) { tri(i, j, a, b, a, b, a, b, 0); tri(i, j, a, b, a, b, a, b, 1); continue; }   // Detail-Fläche zeichnet hier (leere Dreiecke)
      if (((i + j) / K) & 1) { tri(i, j, a, b, a, b + 1, a + 1, b, 0); tri(i, j, a + 1, b, a, b + 1, a + 1, b + 1, 1); } else { tri(i, j, a, b, a, b + 1, a + 1, b + 1, 0); tri(i, j, a, b, a + 1, b + 1, a + 1, b, 1); }
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.computeBoundingSphere(); g.computeBoundingBox(); ch.m.visible = true;
  }
  // Höhe genau auf dem Dreiecksnetz (wie gezeichnet). base = true: Grundhöhe ohne Straße
  heightAt(x, z, base) {
    x -= this.ox; z -= this.oz;
    if (!base && this.patches.length) { const P = this.patchAt(x, z); if (P) {
      const gx = clamp((x - P.x0) / P.c, 0, P.nx - 1e-4), gz = clamp((z - P.z0) / P.c, 0, P.nz - 1e-4), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, n = P.n1, H = P.hr;
      const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
      if ((i + j) & 1) return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
      return fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (c - a) * fz + (d - c) * fx;
    } }
    const H = base ? this.h : this.hr, gx = clamp((x - this.org) / this.cell, 0, this.res - 1e-4), gz = clamp((z - this.org) / this.cell, 0, this.res - 1e-4);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, n = this.n;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    if ((i + j) & 1) return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    return fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (c - a) * fz + (d - c) * fx;
  }
  /* Neigung schnell (Normale.y aus der Gitterzelle, für die prozedurale Vegetation) */
  upAt(x, z) {
    x -= this.ox; z -= this.oz; const H = this.hr, gx = clamp((x - this.org) / this.cell, 0, this.res - 1e-4), gz = clamp((z - this.org) / this.cell, 0, this.res - 1e-4), i = Math.floor(gx), j = Math.floor(gz), n = this.n;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1], sx = (b - a + d - c) / (2 * this.cell), sz = (c - a + d - b) / (2 * this.cell);
    return 1 / Math.sqrt(1 + sx * sx + sz * sz);
  }
  normalAt(x, z, out) {
    const e = 0.6, hl = this.heightAt(x - e, z), hR = this.heightAt(x + e, z), hd = this.heightAt(x, z - e), hu = this.heightAt(x, z + e);
    return (out || new THREE.Vector3()).set(hl - hR, 2 * e, hd - hu).normalize();
  }
  layerAt(x, z) { x -= this.ox; z -= this.oz; if (this.patches.length) { const P = this.patchAt(x, z); if (P) return P.pt[clamp(Math.round((z - P.z0) / P.c), 0, P.nz) * P.n1 + clamp(Math.round((x - P.x0) / P.c), 0, P.nx)]; } const i = clamp(Math.round((x - this.org) / this.cell), 0, this.res), j = clamp(Math.round((z - this.org) / this.cell), 0, this.res); return this.paint[j * this.n + i]; }
  inside(x, z) { return Math.abs(x - this.ox) < this.size / 2 && Math.abs(z - this.oz) < this.size / 2; }
  // Strahl gegen Gelände (Editor-Maus): in Schritten vorwärts, dann fein eingrenzen
  raycast(o, d, maxD = 3000) {
    let prev = 0, step = 2;
    for (let s = step; s < maxD; s += step) {
      const x = o.x + d.x * s, z = o.z + d.z * s, y = o.y + d.y * s;
      if (!this.inside(x, z)) { if (d.y >= 0) continue; }
      if (y <= this.heightAt(x, z)) {
        let lo = prev, hi = s;
        for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m <= this.heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
        return new THREE.Vector3(o.x + d.x * hi, o.y + d.y * hi, o.z + d.z * hi);
      }
      prev = s; if (s > 200) step = Math.max(4, s * 0.004);   /* weit weg gröber, sonst zu viele Schritte (v0.17.5) */
    }
    return null;
  }
  /* ---------- Pinsel (v0.68: gerechnet in pinsel.js auf einem Ausschnitt; Kachel-Welten schneiden den Ausschnitt in welt.js über alle Kacheln) ----------
     mode raise | lower | smooth | flatten | noise. Rückgabe: betroffener Bereich in Rasterpunkten */
  ausschnitt(x, z, R) {
    const c = this.cell, X = this.ox + this.org, Z = this.oz + this.org, i0 = clamp(Math.floor((x - R - X) / c), 0, this.res), i1 = clamp(Math.ceil((x + R - X) / c), 0, this.res), j0 = clamp(Math.floor((z - R - Z) / c), 0, this.res), j1 = clamp(Math.ceil((z + R - Z) / c), 0, this.res);
    if (i1 <= i0 || j1 <= j0) return null; const w = i1 - i0 + 1, d = j1 - j0 + 1, H = new Float32Array(w * d); for (let j = 0; j < d; j++) H.set(this.h.subarray((j0 + j) * this.n + i0, (j0 + j) * this.n + i0 + w), j * w);
    return { x0: X + i0 * c, z0: Z + j0 * c, c: c, w: w, d: d, H: H, V: new Uint8Array(w * d).fill(1), i0: i0, j0: j0 };
  }
  einsetzen(F) { for (let j = 0; j < F.d; j++) this.h.set(F.H.subarray(j * F.w, (j + 1) * F.w), (F.j0 + j) * this.n + F.i0); return [F.i0 - 1, F.j0 - 1, F.i0 + F.w, F.j0 + F.d]; }
  sculpt(mode, x, z, r, str, dt, target) { const F = this.ausschnitt(x, z, r + this.cell * 9); if (!F) return null; formen(F, mode, x, z, r, str, dt, target); return this.einsetzen(F); }
  erode(x, z, r, o) { const F = this.ausschnitt(x, z, r * 1.15 + this.cell * 6); return F && erosion(F, x, z, r, o) ? this.einsetzen(F) : null; }
  // Bodenart malen; smin/smax: nur wo die Hangneigung (Grad) dazwischen liegt
  paintAt(layer, x, z, r, smin = 0, smax = 90) {
    x -= this.ox; z -= this.oz;
    const c = this.cell, cmin = Math.cos(smax * Math.PI / 180) - 1e-6, cmax = Math.cos(smin * Math.PI / 180) + 1e-6, nv = new THREE.Vector3(), filt = smin > 0 || smax < 90, i0 = Math.floor((x - r - this.org) / c), i1 = Math.ceil((x + r - this.org) / c), j0 = Math.floor((z - r - this.org) / c), j1 = Math.ceil((z + r - this.org) / c);
    for (let j = Math.max(0, j0); j <= Math.min(this.res, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.res, i1); i++) {
      const dx = this.org + i * c - x, dz = this.org + j * c - z, d = Math.sqrt(dx * dx + dz * dz) / r;
      if (d >= 0.75 + hash2(i, j, 3) * 0.25) continue;
      if (filt) { this.normalAt(this.ox + this.org + i * c, this.oz + this.org + j * c, nv); if (nv.y < cmin || nv.y > cmax) continue; }
      this.paint[j * this.n + i] = layer;
    }
    /* Detail-Flächen (Flughäfen, v0.30.2): dort im feinen Raster malen – so fein, wie das Gelände dort gezeichnet wird */
    this.patches.forEach((P) => {
      const pc = P.c, a0 = Math.max(0, Math.floor((x - r - P.x0) / pc)), a1 = Math.min(P.nx, Math.ceil((x + r - P.x0) / pc)), b0 = Math.max(0, Math.floor((z - r - P.z0) / pc)), b1 = Math.min(P.nz, Math.ceil((z + r - P.z0) / pc));
      if (a0 > a1 || b0 > b1) return;
      let n = 0;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const px = P.x0 + a * pc, pz = P.z0 + b * pc, dx = px - x, dz = pz - z, d = Math.sqrt(dx * dx + dz * dz) / r;
        if (d >= 0.75 + hash2(P.i0 * P.k + a, P.j0 * P.k + b, 3) * 0.25) continue;
        if (filt) { this.normalAt(this.ox + px, this.oz + pz, nv); if (nv.y < cmin || nv.y > cmax) continue; }
        P.pt[b * P.n1 + a] = layer; P.edited = true; n++;
      }
      /* Pinsel kleiner als das Raster: wenigstens den nächsten Punkt malen, sonst passiert bei kleinen Pinseln nichts */
      if (!n && x >= P.x0 && z >= P.z0 && x <= P.x0 + P.nx * pc && z <= P.z0 + P.nz * pc) { const a = Math.round((x - P.x0) / pc), b = Math.round((z - P.z0) / pc); if (!filt || (this.normalAt(this.ox + P.x0 + a * pc, this.oz + P.z0 + b * pc, nv), nv.y >= cmin && nv.y <= cmax)) { P.pt[b * P.n1 + a] = layer; P.edited = true; } }
    });
    return [i0 - 1, j0 - 1, i1 + 1, j1 + 1];
  }
  /* Welt-Rechteck (Meter) → Rasterpunkte dieser Kachel, mit einer Zelle Rand; null, wenn es die Kachel nicht berührt (v0.30.2) */
  rasterBox(x0, z0, x1, z1) {
    const c = this.cell, o = this.org, i0 = Math.floor((x0 - this.ox - o) / c) - 1, j0 = Math.floor((z0 - this.oz - o) / c) - 1, i1 = Math.ceil((x1 - this.ox - o) / c) + 1, j1 = Math.ceil((z1 - this.oz - o) / c) + 1;
    if (i1 < 0 || j1 < 0 || i0 > this.res || j0 > this.res) return null;
    return [clamp(i0, 0, this.res), clamp(j0, 0, this.res), clamp(i1, 0, this.res), clamp(j1, 0, this.res)];
  }
  /* Gelände-Einbettung nur in einem Welt-Rechteck neu rechnen und zeichnen (Straße geändert) */
  recalcWorld(b, live) { const r = this.rasterBox(b[0], b[1], b[2], b[3]); if (!r) return; this.recalc(r[0], r[1], r[2], r[3], live && this.welt && this.meshed); this.rebuild(r[0], r[1], r[2], r[3], live); }
  rebuildWorld(b, live) { const r = this.rasterBox(b[0], b[1], b[2], b[3]); if (r) this.rebuild(r[0], r[1], r[2], r[3], live); }
  // Speichern: Höhen in Zentimetern als Int16, Bodenarten als Bytes
  toJSON() {
    if (this.fk > 1) return this.feinJSON();
    /* Höhen als 16-Bit-Zahlen: bis ±327 m in cm wie bisher, höheres Gelände (seit v0.15.1) in dm (hq = 0,1 m, bis ±3276 m) */
    let mx = 0; for (let i = 0; i < this.h.length; i++) mx = Math.max(mx, Math.abs(this.h[i]));
    const hq = mx > 327 ? 0.1 : 0.01, q = new Int16Array(this.h.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(clamp(this.h[i], -3270, 3270) / hq);
    /* pf (v0.30.2): fein bemalte Detail-Flächen (lokale Meter, Zellgröße, Bodenarten je Punkt) */
    const pf = this.patches.filter((P) => P.edited).map((P) => ({ x0: P.x0, z0: P.z0, c: P.c, nx: P.nx, nz: P.nz, d: b64(P.pt) }));
    return { size: this.size, res: this.res, h: b64(new Uint8Array(q.buffer)), p: b64(this.paint), hq: hq === 0.01 ? undefined : hq, pf: pf.length ? pf : undefined };
  }
  pfJSON() { const pf = this.patches.filter((P) => P.edited).map((P) => ({ x0: P.x0, z0: P.z0, c: P.c, nx: P.nx, nz: P.nz, d: b64(P.pt) })); return pf.length ? pf : undefined; }
  /* v0.68: feine Kachel speichern. h und p sind das 48-m-Raster wie bisher (ältere Versionen und kleine Dateien), fh und fp nur der Unterschied dazu im 24-m-Raster.
     Wo nichts fein geformt ist, stehen dort Nullen, die gepackt fast keinen Platz brauchen. Ganz ohne feine Formen fehlen die Felder. */
  feinJSON() {
    const n = this.n, m = this.res / 2 + 1, H = this.h, P = this.paint; let mx = 0; for (let i = 0; i < H.length; i++) mx = Math.max(mx, Math.abs(H[i]));
    const hq = mx > 327 ? 0.1 : 0.01, q = new Int16Array(m * m), p = new Uint8Array(m * m), g = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = j * m + i, f = 2 * j * n + 2 * i; q[k] = Math.round(clamp(H[f], -3270, 3270) / hq); p[k] = P[f]; g[k] = q[k] * hq; }
    const hb = new Float32Array(n * n), pb = new Uint8Array(n * n); hochrechnen(g, p, m, hb, pb, n);
    const fh = new Int16Array(n * n), fp = new Uint8Array(n * n); let a = false, b = false; for (let k = 0; k < fh.length; k++) { const e = (H[k] - hb[k]) / hq; if (Math.abs(e) > 0.51) { fh[k] = clamp(Math.round(e), -32767, 32767); a = true; } if (P[k] !== pb[k]) { fp[k] = P[k] ^ pb[k]; b = true; } }
    return { size: this.size, res: m - 1, h: b64(new Uint8Array(q.buffer)), p: b64(p), hq: hq === 0.01 ? undefined : hq, fh: a ? b64(new Uint8Array(fh.buffer)) : undefined, fp: b ? b64(fp) : undefined, pf: this.pfJSON() };
  }
  /* Stand für Rückgängig und Speichern (v0.39): Kopie der Höhen und Bodenarten. Hat sich seit dem letzten Stand nichts geändert, kommt derselbe Stand zurück (kein neuer Speicher) */
  stand() {
    const A = this._st, gl = (a, b) => { if (a.length !== b.length) return false; const n = a.byteLength >> 2, x = new Uint32Array(a.buffer, a.byteOffset, n), y = new Uint32Array(b.buffer, b.byteOffset, n); for (let i = 0; i < n; i++) if (x[i] !== y[i]) return false; for (let i = n * 4 / a.BYTES_PER_ELEMENT; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
    const pf = this.patches.filter((P) => P.edited), alt = this.pfAlt || [];
    if (A && gl(A.h, this.h) && gl(A.p, this.paint) && A.pf.length === pf.length + alt.length && pf.concat(alt).every((P, i) => { const q = A.pf[i]; return q.x0 === P.x0 && q.z0 === P.z0 && q.nx === P.nx && gl(q.pt, P.pt); })) return A;
    return (this._st = { size: this.size, res: this.res, h: this.h.slice(), p: this.paint.slice(), pf: pf.concat(alt).map((P) => ({ x0: P.x0, z0: P.z0, c: P.c, nx: P.nx, nz: P.nz, pt: P.pt.slice() })) });
  }
  setzeStand(S) { this.h.set(S.h); this.paint.set(S.p); this.pfAlt = S.pf.map((f) => Object.assign({}, f, { pt: f.pt.slice() })); this.pfNeu = true; this._st = S; }
  fromJSON(o) {
    if (!o || !o.res || !o.size) return false;
    if (o.h instanceof Float32Array && this.fk > 1 && o.res * 2 === this.res && o.size === this.size) { hochrechnen(o.h, o.p, o.res + 1, this.h, this.paint, this.n); this.pfAlt = (o.pf || []).map((f) => Object.assign({}, f, { pt: f.pt.slice() })); this.pfNeu = true; return true; }   /* Browser-Speicher von vor v0.68 */
    if (o.h instanceof Float32Array) { if (o.res !== this.res || o.size !== this.size) return false; this.setzeStand(o); return true; }   /* aus dem Browser-Speicher (v0.39) */
    const u = unb64(o.h), q = new Int16Array(u.buffer, u.byteOffset, u.byteLength >> 1), pp = unb64(o.p), hq = o.hq || 0.01;
    /* feine Bodenarten: werden beim nächsten setPatches in die Detail-Flächen übernommen */
    this.pfAlt = Array.isArray(o.pf) ? o.pf.map((f) => { const d = unb64(f.d); return d.length === (f.nx + 1) * (f.nz + 1) ? { x0: f.x0, z0: f.z0, c: f.c, nx: f.nx, nz: f.nz, pt: d } : null; }).filter(Boolean) : [];
    this.pfNeu = true;   /* geladener Stand gilt, nicht die feinen Farben der Flächen von vorher (Rückgängig) */
    if (this.fk > 1 && o.res * 2 === this.res && o.size === this.size) {   /* v0.68: 48-m-Raster (alle alten Maps) auf 24 m hochrechnen, Form bleibt genau gleich; dazu der feine Anteil */
      const m = o.res + 1, g = new Float32Array(m * m); for (let i = 0; i < g.length; i++) g[i] = (q[i] || 0) * hq; hochrechnen(g, pp, m, this.h, this.paint, this.n);
      if (o.fh) { const f = unb64(o.fh), d = new Int16Array(f.buffer, f.byteOffset, f.byteLength >> 1); for (let i = 0; i < this.h.length; i++) if (d[i]) this.h[i] += d[i] * hq; }
      if (o.fp) { const f = unb64(o.fp); for (let i = 0; i < this.paint.length; i++) if (f[i]) this.paint[i] ^= f[i]; } return true;
    }
    if (o.res === this.res && o.size === this.size) {
      for (let i = 0; i < this.h.length; i++) this.h[i] = (q[i] || 0) * hq;
      this.paint.set(pp.subarray(0, this.paint.length)); return true;
    }
    // Ältere, kleinere Szene (z. B. 1024 m aus v0.1): gleiche Zellgröße → mittig einsetzen, Rand nach außen fortsetzen
    const off = (this.res - o.res) / 2, sn = o.res + 1;
    if (Math.abs(o.size / o.res - this.cell) > 1e-6 || off < 0 || off !== Math.floor(off)) return false;
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      const si = clamp(i - off, 0, o.res), sj = clamp(j - off, 0, o.res), k = sj * sn + si;
      this.h[j * this.n + i] = (q[k] || 0) * hq; this.paint[j * this.n + i] = pp[k] || 0;
    }
    return true;
  }
  layerName(i) { return tl(LAYERS[i].n); }
}
