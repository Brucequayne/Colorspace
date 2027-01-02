// ===== procveg.js · Prozedurale Vegetation (seit v0.19) =====
// Pflanzen entstehen aus der Bodenart (Textur) des Geländes, nur in der Nähe der Kamera, und werden nicht gespeichert. Pro Kachel einmal erzeugt
// (gleicher Zufall je Kachel → immer dasselbe Bild), weit entfernte Kacheln werden wieder gelöscht. Ersetzt die Millionen von Hand gemalten Pflanzen
// bei großen Karten. Von Hand gemalte Pflanzen haben Vorrang: Wo in einem 64-m-Feld schon mehr als 3 gleich große Pflanzen stehen, erzeugt dieses Modul dort
// nichts; der Radierer sperrt Felder (32 m) dauerhaft. Bodenart-Nummern wie LAYERS in terrain.js (0 Gras, 1 trocken, 2 Wald, 3 Erde, 4 Kies, 5 Sand, 6 Fels, 7 Schnee, 8 Buschland).
import { GQ } from "ef/grafikwerte.js";
import * as THREE from "three";
import { Buendel, statisch } from "ef/buendel.js";
import { rng, fbm, clamp } from "ef/core.js";

const CS_B = 400, CS_S = 64, CS_F = 1008, SP_F = 36, FERN = 16, CS_M = 128, SP_M = 1.4 * Math.SQRT2, CS_X = 256, SP_X = 1.4 * Math.sqrt(12);   /* v0.39.5: äußerer Gras-Ring (2× bis 4× Gras-Sichtweite, nur Vegetation „Hoch“): 1/12 der Dichte (v0.39.9, vorher 1/7: dazwischen liegt jetzt die Bodendecke), dafür größere Büschel aus wenigen Halmen */   /* v0.25.3: Gras-Zwischenstufe (Ring von 1× bis 2× Gras-Sichtweite, Raster √2-fach = halbe Dichte) */   /* v0.24.1: Fernring für Low-Detail-Bäume (Sichtweite ×16, Raster 36 m, ¼ der Dichte) */   /* Kachelgröße Bäume/Steine, Kleinkram (m) */
const SP_B = 9, SP_S = 1.4, DENS_B = 100 / (SP_B * SP_B), DENS_S = 100 / (SP_S * SP_S);   /* Rasterabstand der Kandidaten und die Dichte (je 100 m²), die damit höchstens möglich ist */
const MIX = {
  wiese: [["grass", 40], ["grassshort", 25], ["grasslong", 15], ["grassdry", 8], ["flowers", 12]],
  trocken: [["grassdry", 55], ["grass", 20], ["grasslong", 10], ["grassshort", 15]],
  waldboden: [["grassdark", 45], ["grasslong", 30], ["grass", 25]],
  busch: [["grassdry", 40], ["grass", 40], ["flowers", 20]],
  erde: [["grassdry", 70], ["grassshort", 30]],
  kies: [["pebbles", 70], ["stones", 30]],
  fels: [["stones", 70], ["pebbles", 30]],
  laub: [["oak", 38], ["birch", 22], ["pine", 18], ["fir", 10], ["bush", 12]],
  berg: [["fir", 44], ["pine", 38], ["birch", 6], ["bush", 12]],
  hoch: [["pine", 65], ["bush", 35]],
  gruppe: [["oak", 55], ["birch", 35], ["bush", 10]],
  strauch: [["bush", 80], ["oak", 10], ["pine", 10]],
  nurbusch: [["bush", 100]],
  felsen: [["rock", 80], ["cliff", 20]]
};
/* Regeln je Bodenart: s = Kleinkram { d: Dichte je 100 m², m: Mischung }, b = Bäume/Büsche { d, clump: nur in Gruppen, wald: Lichtungen }, f = Felsbrocken je 100 m² */
const RULE = {
  0: { s: { d: 48, m: "wiese" }, b: { d: 0.1, m: "gruppe", clump: 1 } },
  1: { s: { d: 36, m: "trocken" }, b: { d: 0.08, m: "nurbusch", clump: 1 } },
  2: { s: { d: 18, m: "waldboden" }, b: { d: 1.0, wald: 1 } },
  3: { s: { d: 5, m: "erde" } },
  4: { s: { d: 4, m: "kies" } },
  6: { s: { d: 3, m: "fels" }, f: 0.03 },
  8: { s: { d: 30, m: "busch" }, b: { d: 0.7, m: "strauch" } }
};
Object.keys(MIX).forEach((k) => { let s = 0; MIX[k].forEach((e) => { s += e[1]; e[2] = s; }); MIX[k].sum = s; });
function pick(m, r) { const M = MIX[m], v = r * M.sum; for (let i = 0; i < M.length; i++) if (v <= M[i][2]) return M[i][0]; return M[M.length - 1][0]; }
const STEIL = 0.82;   /* v0.23: ab ca. 35° Hangneigung (Normalen-y unter 0,82) wächst nichts mehr – auch keine Steine und Felsbrocken. Von Hand gesetzte bleiben. */
const kk = (cx, cz) => (cx + 4096) * 8192 + cz + 4096, KART = 67108864, n2 = (a, b) => (a + 8192) * 16384 + b + 8192, ALT = 61440, nk = (x, z) => (Math.floor(x / 32) + 1024) * 2048 + Math.floor(z / 32) + 1024;

/* Ausdünnen (v0.79): fester Rang 0…1 je Gitterplatz (sp Meter). Benachbarte Plätze haben weit auseinanderliegende Ränge (R2-Folge), darum bleiben beim Ausdünnen keine Löcher.
   Der Rang hängt nur am Ort: Eine Pflanze, die einmal weg ist, kommt bei weniger Dichte nicht wieder, und alle Entfernungs-Ringe rechnen gleich */
function rang(x, z, sp) { const i = Math.floor(x / sp), j = Math.floor(z / sp), h = Math.imul(i, 0x9E3779B1) ^ Math.imul(j, 0x85EBCA77), v = i * 0.7548776662466927 + j * 0.5698402909980532 + ((h ^ (h >>> 15)) & 255) / 255 * 0.18; return v - Math.floor(v); }
const DB = 64, DC = 16;   /* Dichte-Karte: Felder von 16 m, in Blöcken zu 64 × 64 (1024 m). 1 = volle Dichte */
const b64 = (f) => { let s = ""; for (let i = 0; i < f.length; i++) s += String.fromCharCode(Math.round(f[i] * 255)); return btoa(s); };
export class ProcVeg {
  constructor(veg, TYPES) {
    this.veg = veg; this.TYPES = TYPES; this.on = false; this.d = 1; this.wd = 1; this.no = new Set(); this.noN = new Set(); this.dn = new Map(); this.cells = new Map(); this.group = new THREE.Group(); this.group.name = "procveg"; statisch(this.group); veg.group.add(this.group); this.buF = new Buendel(this.group, 2048); this.buX = new Buendel(this.group, 512);   /* v0.40: ferne Bäume und fernes Gras zusammengefasst */
    this.last = ""; this.aps = null; this.R = { b: 0, s: 0, f: 0, m: 0, x: 0 };
  }
  setOn(v) { v = !!v; if (v !== this.on) { this.on = v; this.reset(); } }
  setD(d) { d = clamp(+d || 1, 0.1, 2); if (d !== this.d) { this.d = d; this.reset(); } }
  setWD(d) { d = clamp(+d || 1, 0.1, 3); if (d !== this.wd) { this.wd = d; this.reset(); } }   /* Walddichte (v0.23): nur Bäume auf Waldboden, in der Karte gespeichert */
  /* alles verwerfen, wird in der Nähe der Kamera neu erzeugt (nach Import, Malen, Flughafen-Änderung) */
  reset() { this.cells.forEach((c) => this.drop(c)); this.cells.clear(); this.last = ""; this.aps = null; if (this.veg.decke) this.veg.decke.reset(); }
  /* nur die Kacheln verwerfen, die ein Rechteck berühren (v0.39: Pinseln setzt nicht mehr alles zurück) */
  resetBox(x0, z0, x1, z1) { let da = false; if (this.veg.decke) this.veg.decke.resetBox(x0, z0, x1, z1); this.cells.forEach((c, k) => { if (c.x + c.h < x0 || c.x - c.h > x1 || c.z + c.h < z0 || c.z - c.h > z1) return; this.drop(c); this.cells.delete(k); da = true; }); if (da) this.last = ""; }
  drop(c) { const B = this.bu(c); c.meshes.forEach((m) => { if (B) B.raus(m); this.group.remove(m); m.dispose(); }); }
  bu(c) { return c.kind === 2 ? this.buF : c.kind === 4 ? this.buX : null; }
  /* Radierer: Felder dauerhaft sperren und die betroffenen Kacheln neu erzeugen */
  /* Bäume/Felsen mit Stamm in der Nähe (Schadensmodell, v0.35): nur die nahen Kacheln (Art 0) */
  baeume(x, z, R, cb) {
    this.cells.forEach((c) => {
      if (c.kind !== 0 || !c.trees || Math.abs(c.x - x) > c.h + R || Math.abs(c.z - z) > c.h + R) return;
      const T = c.trees; for (let i = 0; i < T.length; i += 6) { const dx = T[i + 1] - x, dz = T[i + 3] - z; if (dx * dx + dz * dz < R * R) cb(T[i], T[i + 1], T[i + 3], T[i + 4], T[i + 2], c.tm[T[i]], T[i + 5]); }
    });
  }
  noPaint(x, z, r) {
    if (!this.on) return;
    for (let a = Math.floor((x - r) / 32); a <= Math.floor((x + r) / 32); a++) for (let b = Math.floor((z - r) / 32); b <= Math.floor((z + r) / 32); b++) this.noN.add(n2(a, b));
    this.cells.forEach((c, key) => { if (Math.abs(c.x - x) < c.h + r && Math.abs(c.z - z) < c.h + r) { this.drop(c); this.cells.delete(key); } });
  }
  /* gesperrtes Feld? no = Sperren bis v0.66 (nur im alten 5 × 5-Bereich eindeutig), noN = seit dem 8 × 8-Raster (v0.67) */
  zu(x, z) { return this.noN.has(n2(Math.floor(x / 32), Math.floor(z / 32))) || (this.no.size > 0 && Math.abs(x) < ALT && Math.abs(z) < ALT && this.no.has(nk(x, z))); }
  // ---------- Ausdünnen (v0.79) ----------
  /* Restdichte 0…1 an einer Stelle, weich zwischen den 16-m-Feldern */
  rest(x, z) {
    if (!this.dn.size) return 1; const u = x / DC - 0.5, v = z / DC - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = (p, q) => { const B = this.dn.get(n2(Math.floor(p / DB), Math.floor(q / DB))); return B ? B[((p % DB + DB) % DB) * DB + (q % DB + DB) % DB] : 1; };
    return (w(i, j) * (1 - a) + w(i + 1, j) * a) * (1 - b) + (w(i, j + 1) * (1 - a) + w(i + 1, j + 1) * a) * b;
  }
  /* Karte im Kreis senken: g(x, z) = Anteil, der jetzt weggeht (0…1). min = weniger bleibt nie stehen */
  senke(x, z, r, g, min) {
    for (let i = Math.floor((x - r) / DC); i <= Math.floor((x + r) / DC); i++) for (let j = Math.floor((z - r) / DC); j <= Math.floor((z + r) / DC); j++) {
      const k = g((i + 0.5) * DC, (j + 0.5) * DC); if (k <= 0) continue; const key = n2(Math.floor(i / DB), Math.floor(j / DB)); let B = this.dn.get(key); if (!B) this.dn.set(key, (B = new Float32Array(DB * DB).fill(1)));
      const o = ((i % DB + DB) % DB) * DB + (j % DB + DB) % DB; if (B[o] > min) B[o] = Math.max(min, B[o] * (1 - k));
    }
  }
  bleibt(x, z, kind) { const f = this.rest(x, z); return f >= 0.999 || rang(x, z, kind === 0 || kind === 2 ? SP_B : SP_S) < f; }
  /* schon gezeichnete Kacheln im Kreis an die Karte anpassen: nicht neu erzeugen (das würde kurz ein Loch reißen), sondern nur die weggefallenen Pflanzen herausnehmen. fern = auch die zusammengefassten Fern-Kacheln. cb(typ, anzahl) */
  lichte(x, z, r, fern, cb) {
    this.cells.forEach((c) => {
      if (Math.abs(c.x - x) > c.h + r || Math.abs(c.z - z) > c.h + r || (this.bu(c) && !fern)) return; let weg = 0;
      Object.keys(c.tm).forEach((t) => {
        const m = c.tm[t], A = m.instanceMatrix.array, n = m.count, neu = c.trees && this.TYPES[t].col ? new Map() : null; let o = 0;
        for (let i = 0; i < n; i++) { const k = i * 16; if (!this.bleibt(A[k + 12], A[k + 14], c.kind)) continue; if (neu) neu.set(i, o); if (o !== i) A.copyWithin(o * 16, k, k + 16); o++; }
        if (o === n) return; c.meshes.forEach((q) => { if (q.instanceMatrix === m.instanceMatrix) q.count = o; }); m.instanceMatrix.needsUpdate = true; weg += n - o; if (cb && c.kind < 2) cb(t, n - o);
        if (neu) { const T = c.trees, L = []; for (let i = 0; i < T.length; i += 6) { if (T[i] === t) { const q = neu.get(T[i + 5]); if (q == null) continue; L.push(t, T[i + 1], T[i + 2], T[i + 3], T[i + 4], q); } else L.push(T[i], T[i + 1], T[i + 2], T[i + 3], T[i + 4], T[i + 5]); } c.trees = L.length ? L : null; }
      });
      if (!weg) return; c.n -= weg; const B = this.bu(c); if (B && c.an) c.meshes.forEach((m) => { B.raus(m); B.rein(m, c.x, c.z, true); });
    });
  }
  count() { let n = 0; this.cells.forEach((c) => { n += c.n; }); return n; }
  toJSON() { const dn = {}; this.dn.forEach((B, k) => { if (B.some((v) => v < 0.998)) dn[k] = b64(B); }); const da = Object.keys(dn).length > 0;
    return this.on || this.no.size || this.noN.size || da ? { dn: da ? dn : undefined, on: this.on ? 1 : 0, d: this.d, wd: this.wd, no: Array.from(this.no), nn: this.noN.size ? Array.from(this.noN) : undefined } : undefined; }
  fromJSON(o) { this.on = !!(o && o.on); this.d = clamp(o && o.d || 1, 0.1, 2); this.wd = clamp(o && o.wd || 1, 0.1, 3); this.no = new Set(o && o.no || []); this.noN = new Set(o && o.nn || []); this.dn = new Map();
    if (o && o.dn) Object.keys(o.dn).forEach((k) => { const s = atob(o.dn[k]), B = new Float32Array(DB * DB).fill(1); for (let i = 0; i < B.length && i < s.length; i++) B[i] = s.charCodeAt(i) / 255; this.dn.set(+k, B); }); this.reset(); }
  airports() {
    if (this.aps) return this.aps;
    return (this.aps = (this.veg.world.airports || []).filter((a) => a.poly && a.poly.length >= 3).map((a) => {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; a.poly.forEach((p) => { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); });
      return { x0: x0 - 30, z0: z0 - 30, x1: x1 + 30, z1: z1 + 30, p: a.poly };
    }));
  }
  inAirport(x, z) {
    for (const A of this.airports()) {
      if (x < A.x0 || x > A.x1 || z < A.z0 || z > A.z1) continue;
      let c = false; const p = A.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { if (((p[i][1] > z) !== (p[j][1] > z)) && (x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])) c = !c; }
      if (c) return true;
      /* knapp außerhalb des Umrisses (30 m Rand) zählt auch */
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L, 0, 1); if (Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z) < 30) return true; }
    }
    return false;
  }
  /* jedes Bild aufrufen; cam = Kameraposition */
  update(cam, ms) {
    const V = this.veg, W = V.world, T = W.terrain;
    if (!this.on) { if (this.cells.size) this.reset(); return; }
    const gy = T.heightAt(clamp(cam.x, T.ox - T.size / 2, T.ox + T.size / 2), clamp(cam.z, T.oz - T.size / 2, T.oz + T.size / 2)), alt = cam.y - gy;
    const Rb = alt > 4500 ? 0 : 1600, aG = V.limit ? alt / (V.grasH || 1) : alt, fh = V.limit ? Math.round(clamp(1 - (aG - 120) / 230, 0, 1) * 8) / 8 : 1, Rs = aG > 700 ? 0 : V.limit ? Math.max(V.gs || 0, 12) : 220;   /* v0.23.1: bis 900 m (doppelte Gras-Sichtweite) */
    const Rf = Rb ? Math.min(Rb * 40, Math.max(Rb, Math.min(V.sichtB, V.limit ? GQ.baumW * 0.74 : 25600))) : 0, Rm = !Rs ? 0 : V.limit ? Math.max(V.gm || 0, Rs) : Rs * 2, Rx = V.limit && Rm && (V.gx || 0) > Rm ? V.gx : 0;   /* Rx (v0.39.5): sichtbares Gras bei „Hoch“ doppelt so weit */
    V.distN.value = Rs; V.distM.value = Rm || 1e6; V.distX.value = Rx > Rm ? Rx : 1e6;
    /* v0.40: Mit der Höhe rücken die Gras-Ringe zusammen (ab 350 m weg): von oben wären die Halme nur noch flimmernde Punkte, die Bodendecke übernimmt */
    { const g = V.limit ? clamp(1 - (aG - 120) / 230, 0, 1) : 1; if (g < 1) { V.distM.value = Rs + (Rm - Rs) * g; V.distX.value = Rx > Rm ? V.distM.value + (Rx - Rm) * g : 1e6; } }
    V.fernD.value = Rb ? this.fernAb(Rb) : 0;
    const key = Math.round(cam.x / 24) + "," + Math.round(cam.z / 24) + "," + Rb + "," + Rs + "," + Rm + "," + Rf + "," + Rx + "," + this.on + this.d + "," + fh + "," + Math.round(V.hoeheF * 8) + "," + this.wd + "," + (V.q || 1) + "," + V.qg;
    if (key !== this.last) {
      this.last = key; this.fh = fh; this.R.b = Rb; this.R.s = Rs; this.R.f = Rf; this.R.m = Rm; this.R.x = Rx; this.todo = [];
      const want = (CS, R, kind) => {
        if (!R) return;
        const c0x = Math.floor((cam.x - R) / CS), c1x = Math.floor((cam.x + R) / CS), c0z = Math.floor((cam.z - R) / CS), c1z = Math.floor((cam.z + R) / CS);
        for (let a = c0x; a <= c1x; a++) for (let b = c0z; b <= c1z; b++) {
          const x = (a + 0.5) * CS, z = (b + 0.5) * CS, d = Math.hypot(x - cam.x, z - cam.z); if (d > R + CS * 0.5) continue;
          if (kind === 3 && d + CS * 0.71 < Rs * 0.8) continue;   /* Ring: Kacheln ganz im Nahbereich überspringen (dort wachsen die Pflanzen noch nicht ein) */
          if (kind === 4 && d + CS * 0.71 < Rm * 0.8) continue;
          if (Math.abs(x - T.ox) > T.size / 2 + CS || Math.abs(z - T.oz) > T.size / 2 + CS) continue;
          const k = kind * KART + kk(a, b); if (!this.cells.has(k)) this.todo.push({ k: k, a: a, b: b, kind: kind, CS: CS, d: d });
        }
      };
      want(CS_B, Rb, 0); want(CS_S, Rs, 1); want(CS_F, Rf, 2); if (fh > 0) want(CS_M, Rs + (Rm - Rs) * fh, 3); if (Rx > Rm && fh > 0) want(CS_X, Rs + (Rm - Rs) * fh + (Rx - Rm) * fh, 4); this.todo.sort((p, q) => p.d - q.d);
      /* zu weit entfernte Kacheln löschen (mit Reserve, damit am Rand nichts flackert) */
      this.cells.forEach((c, k) => { const R = c.kind === 4 ? Rx : c.kind === 3 ? Rm : c.kind === 2 ? Rf : c.kind ? Rs : Rb; if (Math.hypot(c.x - cam.x, c.z - cam.z) > R + c.h * 2.2 + 40) { this.drop(c); this.cells.delete(k); } });
      this.fernSicht(cam);
    }
    const t0 = performance.now();
    let neu = false; while (this.todo && this.todo.length && performance.now() - t0 < (ms || 7)) { const q = this.todo.shift(); if (!this.cells.has(q.k)) { this.gen(q, cam); neu = true; } }
    if (neu) this.fernSicht(cam); this.buF.pflege(1.5); this.buX.pflege(1.5);
  }
  /* Ab welcher Entfernung stehen die groben Fernring-Bäume (v0.40.1)? Hinter den dichten Bäumen. Fehlen nahe Kacheln noch (gerade geladen, schneller Flug), rücken sie so lange heran */
  fernAb(Rb) { let d = Rb - 90; const T = this.todo; if (T) for (let i = 0; i < T.length; i++) if (T[i].kind === 0) { d = Math.min(d, T[i].d - CS_B * 0.71); break; } return Math.max(500, d); }
  /* Fernring (v0.24.1): Kacheln, die ganz im Nahbereich liegen, werden nicht gezeichnet (dort stehen die dichten Bäume) */
  fernSicht(cam) {
    const V = this.veg;
    const lm = this.R.m * 0.8; this.cells.forEach((c) => { if (c.kind !== 4) return; const v = Math.hypot(c.x - cam.x, c.z - cam.z) + c.h * 1.42 > lm && Math.hypot(c.x - cam.x, c.z - cam.z) - c.h * 1.42 < V.distX.value && this.fh > 0; this.zeige(c, v); });
    const ls = this.R.s * 0.8; this.cells.forEach((c) => { if (c.kind !== 3) return; const v = Math.hypot(c.x - cam.x, c.z - cam.z) + c.h * 1.42 > ls && Math.hypot(c.x - cam.x, c.z - cam.z) - c.h * 1.42 < V.distM.value && this.fh > 0; c.meshes.forEach((m) => { m.visible = v; }); });   /* Ring: ganz im Nahbereich nicht zeichnen (v0.25.3) */
    const thr = V.lodD.value; this.cells.forEach((c) => { if (c.kind !== 0) return; const d = Math.hypot(c.x - cam.x, c.z - cam.z), r = c.h * 1.42; c.meshes.forEach((m) => { const l = m.userData.lodP; if (l) m.visible = l === 1 ? d - r < thr : d + r > thr * 0.85; if (l !== 2) m.castShadow = !!m.userData.sch && d < 800; }); });   /* v0.40.1: nah das normale Modell, fern das LOD; Schatten nach heutiger Entfernung */
    const lim = this.R.b; this.cells.forEach((c) => { if (c.kind !== 2) return; const v = Math.hypot(c.x - cam.x, c.z - cam.z) > lim - c.h * 1.42; this.zeige(c, v); });
    this.cells.forEach((c) => { if (c.kind !== 1) return; const d = Math.hypot(c.x - cam.x, c.z - cam.z), v = V.hoeheF > 0 && d - c.h * 1.42 < V.distV.value + 30; c.meshes.forEach((m) => { m.visible = v; if (m.userData.gt) this.veg.grasLod(m, m.userData.gt, d); }); }); }
  /* Kachel (im Paket) zeigen oder verstecken. Neue Kacheln erscheinen erst mit dem Paket (0,2 s später), schon gezeigte bleiben durchgehend sichtbar */
  zeige(c, v) { const B = this.bu(c); if (!!c.an === v) return; c.an = v; c.meshes.forEach((m) => { if (v) B.rein(m, c.x, c.z, !!c.alt); else B.raus(m); }); c.alt = true; }
  /* Baumdichte je 9-m-Feld an einer Stelle, Mischung nach Höhe, und ob dort ein Baum stehen darf (Höhe oder null) */
  baumP(B, x, z, d, wd) { let p = B.d * d / DENS_B; if (B.clump) { const c = fbm(x * 0.004, z * 0.004, 5, 3); if (c < 0.52) return 0; p *= Math.min(1, (c - 0.52) * 6) * 3; } if (B.wald) p *= clamp((fbm(x * 0.007, z * 0.007, 11, 3) - 0.3) / 0.18, 0, 1) * wd; return p; }
  baumM(B, h, r) { return h > 2300 || (h > 1800 && r > 0.55) ? null : B.m || (h < 900 ? "laub" : h < 1800 ? "berg" : "hoch"); }
  baumOk(x, z, wy, nearRoad, bt, ob, hasPl) { const W = this.veg.world, T = W.terrain; if (!T.inside(x, z)) return null; const y = T.heightAt(x, z); return y < wy + 0.3 || T.upAt(x, z) < STEIL || (nearRoad && W.roadDist(x, z) < 5.5) || (bt && bt.belegt(x, z, 2)) || (ob.length && W.objs.belegt(x, z, 3, null, ob)) || (hasPl && W.onPlot(x, z, 2)) || this.inAirport(x, z) ? null : y; }
  gen(q, cam) {
    const V = this.veg, W = V.world, T0 = W.terrain, R = rng(((q.a * 73856093) ^ (q.b * 19349663) ^ (q.kind * 83492791)) >>> 0), CS = q.CS, x0 = q.a * CS, z0 = q.b * CS;
    const by = {}, push = (t, x, y, z, rot, s) => { if (!this.bleibt(x, z, q.kind)) return; (by[t] || (by[t] = [])).push(x, y, z, rot, s); };
    const wy = T0.waterU.value, d = this.d * (q.kind === 0 || q.kind === 2 ? V.q || 1 : V.qg), wd = this.wd, bigCls = q.kind === 0 ? 0 : 1;
    /* Straße in der Nähe der Kachel? Nur dann wird je Pflanze gemessen */
    const cx = x0 + CS / 2, cz = z0 + CS / 2, rd0 = W.roadDist(cx, cz), nearRoad = rd0 < CS * 0.71 + 12, hasPl = W.houses && W.houses.length > 0, bt = W.bauten, ob = W.objs ? W.objs.nahe(cx, cz, CS * 0.71 + 24) : [];
    let T = T0; if (T0.tileAt) { const Q = T0.tileAt(cx, cz), r = CS / 2 + 40; if (Q && Math.abs(cx - Q.ox) + r < Q.size / 2 && Math.abs(cz - Q.oz) + r < Q.size / 2) T = Q; }   /* v0.40: Gelände-Stück direkt fragen */
    const sp = q.kind === 0 ? SP_B : q.kind === 3 ? SP_M : q.kind === 4 ? SP_X : SP_S, n = q.kind === 2 ? 0 : Math.floor(CS / sp);
    /* v0.67: Kern-Bäume. Jede 36-m-Zelle der Map hat ihre festen Bäume, unabhängig von der Kachel. Der Fernring besteht nur aus ihnen, der Nahbereich enthält sie auch (gleiche Stelle, Art und Größe) und füllt dazwischen auf */
    if (q.kind === 0 || q.kind === 2) {
      const c0 = Math.floor((x0 - SP_F * 0.5) / SP_F), c1 = Math.floor((x0 + CS + SP_F * 0.5) / SP_F), e0 = Math.floor((z0 - SP_F * 0.5) / SP_F), e1 = Math.floor((z0 + CS + SP_F * 0.5) / SP_F);
      for (let a = c0; a <= c1; a++) for (let b = e0; b <= e1; b++) {
        const Q = rng(((a * 73856093) ^ (b * 19349663) ^ 0x5bd1e995) >>> 0), x = (a + Q()) * SP_F, z = (b + Q()) * SP_F, r1 = Q(); if (!T0.inside(x, z)) continue;
        const rule = RULE[T0.layerAt(x, z)], B = rule && rule.b; if (!B) continue; const hc = V.feld(x, z); if ((hc && hc.n0 > 3) || this.zu(x, z)) continue;
        const p = this.baumP(B, x, z, d, wd) * 4, nT = Math.floor(p) + (r1 < p - Math.floor(p) ? 1 : 0); if (!nT) continue; const m = this.baumM(B, T0.heightAt(x, z), Q()); if (!m) continue;
        for (let e = 0; e < nT; e++) { const rx = Q(), rz = Q(), rr = Q(), ro = Q(), rs = Q(), px = e ? x + (rx - 0.5) * SP_F : x, pz = e ? z + (rz - 0.5) * SP_F : z; if (px < x0 || pz < z0 || px >= x0 + CS || pz >= z0 + CS) continue; const y = this.baumOk(px, pz, wy, nearRoad, bt, ob, hasPl); if (y != null) push(pick(m, rr), px, y, pz, ro * 6.28, 0.85 + rs * 0.45); }
      }
      Object.keys(by).forEach((t) => { by[t].kern = by[t].length / 5; });
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = x0 + (i + R()) * sp, z = z0 + (j + R()) * sp; if (!T0.inside(x, z)) continue;
      const L = T.layerAt(x, z), rule = RULE[L]; if (!rule) continue;
      let r1 = R(), r2 = R(), r3 = R();
      if (q.kind === 1 || q.kind === 3 || q.kind === 4) {   /* ---- Kleinkram (kind 3 = Ring mit halber Dichte: gleiche Wahrscheinlichkeit, aber Raster √2-fach weit) ---- */
        const S = rule.s; if (!S || r1 > S.d * d / DENS_S) continue;
        const hc = V.feld(x, z); if (hc && hc.n1 > 3 && (q.kind === 1 || !V.limit)) continue;   /* v0.39.5: die Ringe füllen auch gemalte Wiesen, denn gemaltes Gras endet bei der einfachen Sichtweite */
        if (this.zu(x, z)) continue;
        if (this.inAirport(x, z)) continue;   /* v0.29.4: im Flughafen-Gebiet auch kein prozedurales Gras und Kleinzeug */
        const y = T.heightAt(x, z); if (y < wy + 0.15) continue;
        if (T.upAt(x, z) < STEIL) continue;
        if (nearRoad && W.roadDist(x, z) < 1.8) continue;
        const art = pick(S.m, r2); if (q.kind === 4 && !this.TYPES[art].blades) continue;   /* so weit draußen nur Gras und Blumen, keine Kiesel */
        push(art, x, y, z, r3 * 6.28, 0.8 + R() * 0.5);
      } else {   /* ---- Bäume, Büsche, Felsbrocken ---- */
        const hc = V.feld(x, z); if (hc && hc.n0 > 3) continue;
        if (this.zu(x, z)) continue;
        let m = null, p = 0, s0 = 0.85, s1 = 1.3, nT = 1;
        const B = rule.b;
        if (B) {
          p = this.baumP(B, x, z, d, wd) * (B.wald ? 1 : 0.75);   /* der Rest neben den Kern-Bäumen (Wald: 1,25 − 0,25) */
          if (p > 1) { nT = Math.floor(p) + (r1 < p - Math.floor(p) ? 1 : 0); r1 = 0; }   /* dichter als das 9-m-Raster: mehrere Bäume je Rasterpunkt (Walddichte über 100 %) */
          if (r1 < p) m = this.baumM(B, T.heightAt(x, z), r2);
        }
        if (!m && rule.f && r1 > 0.5) {   /* Felsbrocken: eigener, grober Takt */
          if (((i * 7 + j * 13) % 4) === 0 && R() < rule.f * d / DENS_B * 8) m = "felsen";
        }
        if (!m) continue;
        for (let e = 0; e < nT; e++) {
          const px = e ? x + (R() - 0.5) * sp : x, pz = e ? z + (R() - 0.5) * sp : z, rr = e ? R() : r2;
          const y = this.baumOk(px, pz, wy, nearRoad, bt, ob, hasPl); if (y == null) continue;
          push(pick(m, rr), px, y, pz, (e ? R() : r3) * 6.28, m === "felsen" ? 0.8 + R() * 1.3 : s0 + R() * (s1 - s0));
        }
      }
    }
    const trees = [], tm = {};   /* v0.35: Stämme für die Flugzeug-Kollision (Typ, x, y, z, Größe, Instanz) */
    if (q.kind === 0) Object.keys(by).forEach((t) => { if (!this.TYPES[t].col) return; const a = by[t]; for (let i = 0; i < a.length; i += 5) trees.push(t, a[i], a[i + 1], a[i + 2], a[i + 4], i / 5); });
    const meshes = [], mx = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), p = new THREE.Vector3(); let total = 0;
    const near = Math.hypot(cx - cam.x, cz - cam.z) < 800;
    Object.keys(by).forEach((t) => {
      const a = by[t], cnt = a.length / 5, TY = this.TYPES[t], lg = q.kind === 0 || q.kind === 2 ? V.lodGeo(t) : null; let geo, mat;
      if (lg && q.kind === 2) { geo = lg; mat = V.matOf(t, "fern"); } else if (lg) { geo = V.geoOf(t); mat = V.matOf(t, "fullP"); } else { geo = q.kind === 4 ? V.ringGeo(t, true) : q.kind === 3 ? V.ringGeo(t) : V.geoOf(t); mat = V.matOf(t, q.kind === 4 ? "ring2" : q.kind === 3 ? "ring" : undefined); }
      const m = new THREE.InstancedMesh(geo, mat, cnt);
      for (let i = 0; i < cnt; i++) { const k = i * 5; qq.setFromAxisAngle(up, a[k + 3]); sc.setScalar(a[k + 4] * (q.kind === 2 ? 1.5 : 1)); p.set(a[k], a[k + 1] - 0.08 * a[k + 4], a[k + 2]); mx.compose(p, qq, sc); if (q.kind === 0 && i < a.kern) mx.elements[4] = 1e-4;   /* Marke für den Shader (vegetation.js): Kern-Baum. Fernring-Bäume wachsen mit der Entfernung auf 1,5× */ m.setMatrixAt(i, mx); }
      m.castShadow = !!TY.shadow && near && q.kind === 0; m.receiveShadow = true; m.computeBoundingSphere(); if (q.kind === 1 && TY.blades) m.userData.gt = t; if (q.kind === 0) m.userData.sch = !!TY.shadow; if (q.kind === 2 || q.kind === 4) m.visible = false; this.group.add(m); meshes.push(m); total += cnt; tm[t] = m;
      if (lg && q.kind === 0) {   /* v0.40.1: zweites Netz mit dem Low-Detail-Modell für die Ferne, gleiche Matrizen (ein umgefallener Baum fällt in beiden) */
        const l = new THREE.InstancedMesh(lg, V.matOf(t, "lodP"), 0); l.instanceMatrix = m.instanceMatrix; l.count = cnt; l.receiveShadow = true; l.computeBoundingSphere(); m.userData.lodP = 1; l.userData.lodP = 2; this.group.add(l); meshes.push(l);
      }
    });
    this.cells.set(q.k, { meshes: meshes, x: cx, z: cz, h: CS / 2, kind: q.kind, n: total, trees: trees.length ? trees : null, tm: tm });
    if (V.onCell) V.onCell(this.cells.get(q.k));   /* v0.36: umgefallene Bäume und fehlendes Gras auf neu erzeugten Kacheln wiederherstellen */
  }
}
