// ===== terrain/app.js · Terrain Generator (seit v0.18): Oberfläche, Layer-Stapel, Pinsel, Kacheln, Speicher, Export =====
// Aufbau wie Gaea / World Creator: Geometrie-Layer (Generatoren und Filter, nicht zerstörend, Reihenfolge frei, je Layer eine Maske),
// Pinsel-Ebenen (zerstörend, Delta-Raster), Textur-Layer (Farben nach Hang und Höhe, Maske malbar). Projekt in localStorage,
// Raster (Pinsel, Masken) in IndexedDB. Nachbar-Kacheln: Ränder werden an schon berechnete Nachbarn angeglichen.
import { AC, L2, tl, clamp, rng, hash } from "ac/core.js";
import * as Store from "ac/store.js";
import { buildGLB } from "ac/glb.js";
import * as EN from "ac/terrain/engine.js";
import { make as makePool } from "ac/workers.js";
/* v0.27: Rechnen auf allen Kernen (Generatoren, Filter, Erosion, Färben). null = ohne Worker wie früher */
let POOL = null; const pool = () => { if (POOL === false) return null; if (!POOL) POOL = makePool("ac/terrain/engine.js") || false; return POOL || null; };
import * as BR from "ac/terrain/brushes.js";
import { createTerrainView } from "ac/terrain/view.js";

const T2 = (de, en) => (AC.lang === "en" ? en : de);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KEY = "colorspace-terrain-v1", ABORT = { abort: true };
const RES = [[0.125, "1/8 m"], [0.25, "1/4 m"], [0.5, "1/2 m"], [1, "1 m"], [2, "2 m"], [4, "4 m"], [8, "8 m"]];
const WORK = [257, 513, 1025, 2049], EXPMAX = 4097, MESHMAX = 2049;
const uid = () => Math.random().toString(36).slice(2, 9);
const fmtN = (v, d) => (+v).toLocaleString(AC.lang === "en" ? "en-US" : "de-DE", { maximumFractionDigits: d == null ? 2 : d, minimumFractionDigits: 0 });

/* ---------- IndexedDB für Raster ---------- */
const DB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => { const r = indexedDB.open("colorspace-terrain", 1); r.onupgradeneeded = () => r.result.createObjectStore("r"); r.onsuccess = () => { this.db = r.result; res(this.db); }; r.onerror = () => rej(r.error); });
  },
  async tx(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction("r", mode), st = t.objectStore("r"), out = fn(st); t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error); }); },
  put(k, v) { return this.tx("readwrite", (s) => { s.put(v, k); }); },
  get(k) { return this.tx("readonly", (s) => s.get(k)); },
  del(k) { return this.tx("readwrite", (s) => { s.delete(k); }); },
  async keys(prefix) { return this.tx("readonly", (s) => s.getAllKeys(prefix ? IDBKeyRange.bound(prefix, prefix + "￿") : undefined)); },
  async clear() { return this.tx("readwrite", (s) => { s.clear(); }); }
};

/* ---------- Projekt ---------- */
function newLayer(type, seed) {
  const T = EN.ltype(type), p = {}; T.params.forEach((q) => { p[q.k] = q.def; });
  return { id: uid(), type: type, name: tl(T.l), on: true, blend: "add", opacity: 1, seed: seed || 1 + Math.floor(Math.random() * 99999), p: p, inv: false };
}
const TMAT = (id) => EN.TMATS.find((m) => m[0] === id) || EN.TMATS[0];
function newTex(mat, o) {
  const m = TMAT(mat);
  return Object.assign({ id: uid(), name: AC.lang === "en" ? m[2] : m[1], on: true, mat: mat, c1: m[3], c2: m[4], scale: 6, opacity: 1, sMin: 0, sMax: 90, sSoft: 4, hMin: -9999, hMax: 9999, hSoft: 4, breakup: 0.3, src: "regel", inv: false, seed: 1 + Math.floor(Math.random() * 9999) }, o || {});
}
function defProject() {
  const a = newLayer("huegel", 1234), b = newLayer("detail", 777), c = newLayer("pinsel", 1);
  a.p.scale = 420; a.p.height = 45; b.p.height = 1.2; b.p.scale = 14; b.p.slope = 0.4;
  return {
    v: 1, name: "", sizeX: 512, sizeZ: 512, res: 0.5, work: 1025, base: "#6b5a46", water: { on: false, level: 5 }, ghosts: true, wire: false,
    layers: [a, b, c], tlayers: [newTex("erde", { breakup: 0 }), newTex("gras", { sMax: 24, sSoft: 5, breakup: 0.45 }), newTex("fels", { sMin: 30, sSoft: 6, breakup: 0.2 })],
    sel: { geo: c.id, tex: null }, tile: [0, 0], tiles: {}, tab: "geo",
    brush: { tool: null, r: 18, s: 0.5, hard: 0.35, detail: 0.6, depo: 0.4, scale: 6, track: 1.8, tire: 0.35, depth: 0.12, berm: 0.5, flat: 0.6, passes: 1, slMin: 0, slMax: 90, slSoft: 4, eraser: false },
    exp: { mesh: "1025", tex: 2048, offset: true, range: "projekt" }
  };
}
/* Seit v0.19: kein Zwischenspeichern – jedes Öffnen startet neu, speichern = Projektdatei */
function loadProject() { try { localStorage.removeItem(KEY); } catch (e) { /* leer */ } return defProject(); }

let S = null;
const tileKey = (t) => (t || S.P.tile).join(",");

/* ---------- Raster ---------- */
function gridFor(P, work) {
  const s = Math.max(P.res, Math.max(P.sizeX, P.sizeZ) / ((work || P.work) - 1)), nx = Math.max(3, Math.round(P.sizeX / s) + 1), nz = Math.max(3, Math.round(P.sizeZ / s) + 1);
  return EN.gridOf(P.sizeX, P.sizeZ, nx, nz, P.tile[0], P.tile[1]);
}
function expGrid(P) {
  const s = Math.max(P.res, Math.max(P.sizeX, P.sizeZ) / (EXPMAX - 1));
  return EN.gridOf(P.sizeX, P.sizeZ, Math.round(P.sizeX / s) + 1, Math.round(P.sizeZ / s) + 1, P.tile[0], P.tile[1]);
}
const rk = (kind, id) => kind + ":" + id;
function raster(kind, id) { const r = S.R.get(rk(kind, id)); return r ? r.data : null; }
/* Layer mit Maske (in irgendeiner Kachel) wirken in Kacheln ohne gemalte Maske gar nicht – „nur an gepinselten Stellen“ */
let ZERO = null;
function rasterOrEmpty(kind, id, g) {
  const r = raster(kind, id); if (r || kind !== "mask") return r;
  const L = S.P.layers.find((q) => q.id === id); if (!L || !L.masked) return null;
  if (!ZERO || ZERO.length !== g.nx * g.nz) ZERO = new Uint8Array(g.nx * g.nz); return ZERO;
}
function verOf(id) { return (S.V.get(rk("sculpt", id)) || 0) + "/" + (S.V.get(rk("mask", id)) || 0) + "/" + (S.R.has(rk("mask", id)) ? 1 : 0); }
function bump(key) { S.V.set(key, (S.V.get(key) || 0) + 1); S.dirty.add(key); saveRastersSoon(); }
function makeRaster(kind, id, fill) {
  const g = S.grid, n = g.nx * g.nz, data = kind === "sculpt" ? new Float32Array(n) : new Uint8Array(n);
  if (fill) data.fill(fill);
  S.R.set(rk(kind, id), { data: data, w: g.nx, h: g.nz }); return data;
}
function regridRasters() {
  const g = S.grid;
  S.R.forEach((r, k) => { if (r.w === g.nx && r.h === g.nz) return; r.data = EN.resample(r.data, r.w, r.h, g.nx, g.nz); r.w = g.nx; r.h = g.nz; S.dirty.add(k); });
}
let saveRT = 0;
function saveRastersSoon() { clearTimeout(saveRT); saveRT = setTimeout(saveRasters, 900); }
async function saveRasters() {
  if (!S) return; const tk = tileKey(), keys = Array.from(S.dirty); S.dirty.clear();
  for (const k of keys) {
    const r = S.R.get(k);
    try { if (r) await DB.put(tk + "|" + k, { w: r.w, h: r.h, kind: k.split(":")[0], data: r.data.buffer.slice(0) }); else await DB.del(tk + "|" + k); } catch (e) { toast(T2("Speichern im Browser fehlgeschlagen", "Saving in the browser failed"), true); }
  }
}
async function loadTileRasters() {
  S.R = new Map(); S.V = new Map();
  try {
    const tk = tileKey(), keys = await DB.keys(tk + "|");
    for (const key of keys) {
      const k = key.slice(tk.length + 1); if (k === "edges" || k === "thumb") continue;
      const o = await DB.get(key); if (!o) continue;
      const data = o.kind === "sculpt" ? new Float32Array(o.data) : new Uint8Array(o.data);
      S.R.set(k, { data: data, w: o.w, h: o.h });
    }
  } catch (e) { /* ohne IndexedDB: leer starten */ }
  regridRasters();
}
async function loadNeighbors() {
  const [tx, tz] = S.P.tile, g = S.grid, E = {}, ghosts = [];
  const get = async (dx, dz) => { try { return await DB.get((tx + dx) + "," + (tz + dz) + "|edges"); } catch (e) { return null; } };
  const n = await get(0, -1), s = await get(0, 1), w = await get(-1, 0), e = await get(1, 0);
  if (n) E.n = EN.resample1(new Float32Array(n.s), g.nx); if (s) E.s = EN.resample1(new Float32Array(s.n), g.nx);
  if (w) E.w = EN.resample1(new Float32Array(w.e), g.nz); if (e) E.e = EN.resample1(new Float32Array(e.w), g.nz);
  S.nEdges = E;
  if (S.P.ghosts) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dz) continue;
    try { const t = await DB.get((tx + dx) + "," + (tz + dz) + "|thumb"); if (t) ghosts.push({ dx: dx, dz: dz, h: new Float32Array(t.h), nx: t.nx, nz: t.nz }); } catch (er) { /* nichts */ }
  }
  S.view.setGhosts(ghosts);
}

/* ---------- Auswertung ---------- */
function status(html) { const el = S && S.root.querySelector("#tg-stat"); if (el) el.innerHTML = html; }
function statLine(ms) {
  const g = S.grid, eg = expGrid(S.P), r = S.P.tiles[tileKey()] || {};
  status(T2("Arbeitsraster", "Working grid") + " <b>" + g.nx + " × " + g.nz + "</b> (" + fmtN(g.dx, 3) + " m) · " + T2("Export", "Export") + " <b>" + eg.nx + " × " + eg.nz + "</b> · " +
    T2("Höhe", "Height") + " <b>" + fmtN(r.min || 0, 1) + " … " + fmtN(r.max || 0, 1) + " m</b>" + (ms != null ? " · " + Math.round(ms) + " ms" : ""));
}
let evalT = 0;
function evalSoon(ms) { clearTimeout(evalT); evalT = setTimeout(evaluate, ms == null ? 120 : ms); }
async function evaluate() {
  if (!S) return;
  const my = ++S.gen; if (S.busy) return;
  S.busy = true; const t0 = performance.now();
  let lab = "";
  try {
    const tick = async (f) => { if (!S || my !== S.gen) throw ABORT; status("⏳ " + T2("Berechne", "Computing") + " " + esc(lab) + " … " + Math.round(f * 100) + " %"); await new Promise((r) => setTimeout(r, 0)); if (!S || my !== S.gen) throw ABORT; };
    const res = await EN.evalStack(S.P.layers, { grid: S.grid, cache: S.cache, rasters: (id, kind) => rasterOrEmpty(kind, id, S.grid), version: verOf, tick: tick, label: (L) => { lab = L.name; }, pool: pool() });
    if (my !== S.gen) throw ABORT;
    await finish(res, performance.now() - t0, my);
  } catch (e) { if (e !== ABORT) { console.error(e); toast(String(e.message || e), true); } }
  finally { if (S) { S.busy = false; if (S.gen !== my) evaluate(); } }
}
async function finish(res, ms, my) {
  const g = S.grid, h = new Float32Array(res.h);
  const band = Math.max(4, Math.round(Math.min(g.nx, g.nz) * 0.04));
  if (S.nEdges && Object.keys(S.nEdges).length) EN.pinEdges(h, g.nx, g.nz, S.nEdges, band);
  S.final = h; S.steps = res.steps;
  S.slope = EN.slopeMap(h, g); if (!S.col || S.col.length !== g.nx * g.nz * 3) S.col = new Uint8Array(g.nx * g.nz * 3);
  const col = new Uint8Array(g.nx * g.nz * 3); await EN.colorizePar(h, g, S.P.tlayers, (id) => raster("tex", id), S.P.base, col, S.slope, pool());
  if (!S || (my != null && my !== S.gen)) throw ABORT; S.col = col;
  S.view.setTerrain(h, S.col, g, S.hasView); S.hasView = true;
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < h.length; k++) { if (h[k] < lo) lo = h[k]; if (h[k] > hi) hi = h[k]; }
  S.P.tiles[tileKey()] = { min: lo, max: hi, t: Date.now() };
  if (S.P.tab === "tex" && S.hrShown !== heightRange().join(",")) render();   /* Höhen-Regler an neuen Bereich anpassen */
  statLine(ms); saveProjectSoon(); saveEdgesSoon();
}
let recN = 0;
async function recolor(noUpdate) {
  const g = S.grid; if (!S.final) return; const my = ++recN, h = S.final;
  S.slope = EN.slopeMap(h, g);
  const col = new Uint8Array(g.nx * g.nz * 3); await EN.colorizePar(h, g, S.P.tlayers, (id) => raster("tex", id), S.P.base, col, S.slope, pool());
  if (!S || my !== recN || S.final !== h) return; S.col = col;
  if (!noUpdate) S.view.setColors(S.col);
}
let recT = 0;
function recolorSoon() { clearTimeout(recT); recT = setTimeout(() => { S.P.tlayers.forEach(EN.texClearCache); recolor(); }, 60); }
let edgeT = 0;
function saveEdgesSoon() {
  clearTimeout(edgeT);
  edgeT = setTimeout(async () => {
    if (!S || !S.final) return; const g = S.grid, e = EN.edgesOf(S.final, g.nx, g.nz), tk = tileKey(), tn = 65;
    try {
      await DB.put(tk + "|edges", { nx: g.nx, nz: g.nz, n: e.n.buffer, s: e.s.buffer, w: e.w.buffer, e: e.e.buffer });
      await DB.put(tk + "|thumb", { nx: tn, nz: tn, h: EN.resample(S.final, g.nx, g.nz, tn, tn).buffer });
    } catch (er) { /* leer */ }
  }, 700);
}
let projT = 0;
function saveProjectSoon() { clearTimeout(projT); projT = setTimeout(saveProject, 300); }
function saveProject() { /* kein Zwischenspeichern mehr (seit v0.19); IndexedDB dient nur noch während der Sitzung für Nachbar-Kacheln */ }

/* ---------- Rückgängig ---------- */
const snapJ = () => JSON.stringify({ layers: S.P.layers, tlayers: S.P.tlayers, base: S.P.base, sizeX: S.P.sizeX, sizeZ: S.P.sizeZ, res: S.P.res, work: S.P.work, sel: S.P.sel });
function commitJ() {
  const s = snapJ(); if (s === S.lastJ) return;
  S.undo.push({ t: "json", a: S.lastJ, b: s }); S.redo = []; S.lastJ = s; S.changed = true; trimUndo(); updUndo(); saveProjectSoon();
}
function trimUndo() { let bytes = 0; for (let i = S.undo.length - 1; i >= 0; i--) { const u = S.undo[i]; bytes += u.t === "raster" ? u.old.byteLength + u.neu.byteLength : u.t === "all" ? (u.before ? u.before.byteLength : 0) + (u.after ? u.after.byteLength : 0) : 2000; if (bytes > 300e6 || S.undo.length - i > 80) { S.undo = S.undo.slice(i + 1); break; } } }
function updUndo() { const r = S.root; r.querySelector("#tg-undo").disabled = !S.undo.length; r.querySelector("#tg-redo").disabled = !S.redo.length; }
function applyJ(s) {
  const o = JSON.parse(s), regrid = o.sizeX !== S.P.sizeX || o.sizeZ !== S.P.sizeZ || o.res !== S.P.res || o.work !== S.P.work;
  Object.assign(S.P, o); S.lastJ = s;
  if (regrid) setGrid(); else { S.P.tlayers.forEach(EN.texClearCache); evalSoon(0); }
  render();
}
function subRect(data, w, R) {
  const rw = R[2] - R[0] + 1, rh = R[3] - R[1] + 1, out = new data.constructor(rw * rh);
  for (let j = 0; j < rh; j++) out.set(data.subarray((R[1] + j) * w + R[0], (R[1] + j) * w + R[0] + rw), j * rw);
  return out;
}
function putRect(data, w, R, sub) { const rw = R[2] - R[0] + 1, rh = R[3] - R[1] + 1; for (let j = 0; j < rh; j++) data.set(sub.subarray(j * rw, j * rw + rw), (R[1] + j) * w + R[0]); }
function history(d) {
  const from = d < 0 ? S.undo : S.redo, to = d < 0 ? S.redo : S.undo, u = from.pop(); if (!u) return;
  if (S.busy) { from.push(u); toast(T2("Moment, es wird noch gerechnet", "One moment, still computing"), true); return; }
  to.push(u);
  if (u.t === "json") applyJ(d < 0 ? u.a : u.b);
  else if (u.t === "all") {
    if (u.w !== S.grid.nx || u.tile !== tileKey()) toast(T2("Raster hat sich geändert – Schritt übersprungen", "Grid changed – step skipped"), true);
    else { const v = d < 0 ? u.before : u.after; if (v) S.R.set(u.key, { data: new v.constructor(v), w: S.grid.nx, h: S.grid.nz }); else S.R.delete(u.key); bump(u.key); if (u.key.indexOf("tex:") === 0) recolor(); else evalSoon(0); }
  } else {
    const g = S.grid;
    if (u.w !== g.nx || u.tile !== tileKey()) { toast(T2("Raster hat sich geändert – Schritt übersprungen", "Grid changed – step skipped"), true); }
    else {
      let r = S.R.get(u.key);
      if (d < 0 && u.created) S.R.delete(u.key);
      else { if (!r) { makeRaster(u.key.split(":")[0], u.key.split(":")[1], 0); r = S.R.get(u.key); } putRect(r.data, g.nx, u.R, d < 0 ? u.old : u.neu); }
      bump(u.key); if (u.key.indexOf("tex:") === 0) recolor(); else evalSoon(0);
    }
  }
  updUndo(); render();
}

/* ---------- Pinsel ---------- */
const GEO_T = [["heben", "⬆", "Anheben", "Raise"], ["senken", "⬇", "Absenken", "Lower"], ["erosion", "≋", "Erosion", "Erosion"], ["sediment", "◌", "Sediment", "Sediment"], ["noise", "∿", "Uneben", "Noise"], ["glaetten", "~", "Glätten", "Smooth"],
  ["hoehe", "▬", "Auf Höhe", "To height"], ["rampe", "⟋", "Rampe", "Ramp"], ["wasser", "💧", "Wasserfluss", "Water flow"], ["spur", "⫴", "Reifenspur", "Wheel path"], ["maske", "◐", "Maske (Layer)", "Mask (layer)"]];
const HINT = {
  heben: ["Gelände unter dem Pinsel anheben.", "Raise the terrain under the brush."], senken: ["Gelände absenken.", "Lower the terrain."],
  erosion: ["Wasser-Erosion im Pinsel: Rinnen, Grate und Schutthalten. Mehrmals überstreichen, „Detail“ für feine Rinnen.", "Water erosion inside the brush: gullies, ridges and scree. Stroke several times, \"Detail\" for fine rills."],
  sediment: ["Füllt Mulden und Täler mit Ablagerung, Kuppen bleiben.", "Fills hollows and valleys with sediment, crests stay."],
  noise: ["Macht das Gelände uneben (Rauschen).", "Makes the terrain uneven (noise)."], glaetten: ["Glättet das Gelände.", "Smooths the terrain."],
  hoehe: ["Bringt das Gelände auf die Höhe der Stelle, an der du ansetzt.", "Brings the terrain to the height where you start the stroke."],
  rampe: ["Ziehen von A nach B: gerade Rampe zwischen beiden Höhen, Breite = Pinselgröße.", "Drag from A to B: straight ramp between both heights, width = brush size."],
  wasser: ["Wasser startet im Pinsel und fließt bergab über das ganze Gelände, gräbt Rinnen und lagert unten ab.", "Water starts in the brush and flows downhill across the whole terrain, carves channels and deposits below."],
  spur: ["Route zeichnen (Kurven werden geglättet). Beim Loslassen entstehen Reifenspuren mit Wülsten, der Weg wird leicht geebnet.", "Draw a route (curves are smoothed). On release wheel ruts with berms appear and the path is slightly levelled."],
  maske: ["Malt die Maske des gewählten Layers: der Layer wirkt dann nur dort. Radierer nimmt sie weg.", "Paints the mask of the selected layer: the layer then only acts there. The eraser removes it."],
  textur: ["Malt den gewählten Textur-Layer auf, nur im eingestellten Hang-Bereich. Radierer nimmt ihn weg.", "Paints the selected texture layer, only within the set slope range. The eraser removes it."]
};
function targetSculpt() {
  const P = S.P, sel = P.layers.find((L) => L.id === P.sel.geo);
  if (sel && sel.type === "pinsel") return sel.on ? sel : null;
  for (let i = P.layers.length - 1; i >= 0; i--) if (P.layers[i].type === "pinsel" && P.layers[i].on) return P.layers[i];
  const L = newLayer("pinsel", 1); P.layers.push(L); P.sel.geo = L.id; commitJ(); render();
  const last = S.steps[S.steps.length - 1], inp = last ? last.out : new Float32Array(S.grid.nx * S.grid.nz);
  S.steps.push({ L: L, inp: inp, raw: makeRaster("sculpt", L.id), out: new Float32Array(inp) });
  toast(T2("Neue Pinsel-Ebene angelegt", "New brush layer created"));
  return L;
}
function heightAt(B, D, x, z) { const g = S.grid; return EN.sampleBil(B, g.nx, g.nz, (x - g.ox) / g.dx, (z - g.oz) / g.dz) + (D ? EN.sampleBil(D, g.nx, g.nz, (x - g.ox) / g.dx, (z - g.oz) / g.dz) : 0); }
function unionR(a, b) { return !a ? b.slice() : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; }
function grow(R, m) { const g = S.grid; return [Math.max(0, R[0] - m), Math.max(0, R[1] - m), Math.min(g.nx - 1, R[2] + m), Math.min(g.nz - 1, R[3] + m)]; }
function strokeStart(hit, ev) {
  const P = S.P, B = P.brush, tool = B.tool; if (!tool || !S.final) return;
  if (S.busy) { toast(T2("Moment, es wird noch gerechnet", "One moment, still computing"), true); return; }
  const er = B.eraser || ev.altKey, st = { tool: tool, er: er, last: hit, R: null, pts: [hit] };
  if (tool === "textur") {
    const T = P.tlayers.find((q) => q.id === P.sel.tex); if (!T) { toast(T2("Erst einen Textur-Layer wählen", "Select a texture layer first"), true); return; }
    st.key = rk("tex", T.id); st.created = !S.R.has(st.key); if (st.created) makeRaster("tex", T.id, T.src === "pinsel" ? 0 : 255);
  } else if (tool === "maske") {
    const L = P.layers.find((q) => q.id === P.sel.geo); if (!L) { toast(T2("Erst einen Layer wählen", "Select a layer first"), true); return; }
    st.L = L; st.step = S.steps.find((s) => s.L.id === L.id); if (!st.step) { toast(T2("Layer ist ausgeschaltet", "Layer is switched off"), true); return; }
    st.key = rk("mask", L.id); st.created = !S.R.has(st.key); if (st.created) { makeRaster("mask", L.id, er && !L.masked ? 255 : 0); if (!L.masked) { L.masked = true; commitJ(); } }
  } else {
    const L = targetSculpt(); if (!L) { toast(T2("Die gewählte Pinsel-Ebene ist ausgeschaltet", "The selected brush layer is switched off"), true); return; }
    st.L = L; st.step = S.steps.find((s) => s.L.id === L.id);
    st.key = rk("sculpt", L.id); st.created = !S.R.has(st.key); if (st.created) makeRaster("sculpt", L.id, 0);
    st.step.raw = raster("sculpt", L.id);
    if (tool === "hoehe" || tool === "rampe") st.h0 = heightAt(st.step.inp, st.step.raw, hit.x, hit.z);
  }
  st.old = new (raster(st.key.split(":")[0], st.key.split(":")[1]).constructor)(raster(st.key.split(":")[0], st.key.split(":")[1]));
  if (st.step) { st.top0 = new Float32Array(S.final); st.out0 = new Float32Array(st.step.out); }
  S.stroke = st; dab(hit);
}
function dab(hit) {
  const st = S.stroke, P = S.P, B = P.brush, g = S.grid; if (!st) return;
  const o = { r: B.r, s: B.s, hard: B.hard, seed: hash(P.layers.length, 99), detail: B.detail, depo: B.depo, scale: B.scale, target: st.h0 };
  let R = null;
  if (st.tool === "textur") {
    R = BR.paintDab(raster("tex", st.key.slice(4)), g, hit.x, hit.z, o, st.er ? -1 : 1, { min: B.slMin, max: B.slMax, soft: B.slSoft, map: S.slope });
    if (R) { st.R = unionR(st.R, R); const R2 = grow(R, 1); EN.colorize(S.final, g, P.tlayers, (id) => raster("tex", id), P.base, S.col, R2, S.slope); S.view.update(S.final, S.col, R2); }
    return;
  }
  const L = st.L, step = st.step;
  if (st.tool === "maske") R = BR.paintDab(raster("mask", L.id), g, hit.x, hit.z, o, st.er ? -1 : 1, null);
  else if (st.er) R = BR.geoDab("radierer", step.inp, step.raw, g, hit.x, hit.z, o);
  else if (st.tool === "rampe" || st.tool === "spur") { S.view.setPath(st.tool === "rampe" ? [st.pts[0], hit] : st.pts); return; }
  else R = BR.geoDab(st.tool, step.inp, step.raw, g, hit.x, hit.z, o);
  if (R) refresh(R);
}
/* Rechteck neu: Layer-Ergebnis neu mischen, darüber den alten Unterschied weiterreichen, Farben und Netz aktualisieren */
function refresh(R) {
  const st = S.stroke, g = S.grid, step = st.step, nx = g.nx;
  st.R = unionR(st.R, R);
  EN.combine(step.L, step.inp, step.raw, raster("mask", step.L.id), step.out, R, nx);
  for (let j = R[1]; j <= R[3]; j++) for (let i = R[0]; i <= R[2]; i++) { const k = j * nx + i; S.final[k] = step.out[k] + st.top0[k] - st.out0[k]; }
  const R2 = grow(R, 1);
  S.slope = S.slope || EN.slopeMap(S.final, g);
  const sl = EN.slopeMap(S.final, g, R2); for (let j = R2[1]; j <= R2[3]; j++) for (let i = R2[0]; i <= R2[2]; i++) S.slope[j * nx + i] = sl[j * nx + i];
  EN.colorize(S.final, g, S.P.tlayers, (id) => raster("tex", id), S.P.base, S.col, R2, S.slope);
  S.view.update(S.final, S.col, R2);
}
function strokeMove(hit) {
  const st = S.stroke; if (!st) return;
  const B = S.P.brush, d = Math.hypot(hit.x - st.last.x, hit.z - st.last.z), sp = st.tool === "wasser" ? B.r * 0.6 : st.tool === "spur" ? Math.max(S.grid.dx, B.r * 0.08) : Math.max(S.grid.dx * 0.7, B.r * 0.18);
  if (st.tool === "rampe" && !st.er) { st.cur = hit; dab(hit); return; }
  if (d < sp) return;
  st.last = hit; st.pts.push(hit); dab(hit);
}
function strokeEnd() {
  const st = S.stroke; if (!st) return; S.stroke = null;
  const B = S.P.brush, g = S.grid;
  if (!st.er && (st.tool === "rampe" || st.tool === "spur")) {
    S.view.setPath(null); const step = st.step; let R = null;
    if (st.tool === "rampe" && st.cur) R = BR.rampApply(step.inp, step.raw, g, { x: st.pts[0].x, z: st.pts[0].z, h: st.h0 }, { x: st.cur.x, z: st.cur.z, h: heightAt(step.inp, step.raw, st.cur.x, st.cur.z) }, { r: B.r, s: Math.max(0.2, B.s * 1.6) > 1 ? 1 : Math.max(0.2, B.s * 1.6), hard: B.hard });
    if (st.tool === "spur") R = BR.wheelApply(step.inp, step.raw, g, st.pts, { track: B.track, tire: B.tire, depth: B.depth, berm: B.berm, flat: B.flat, flatW: B.track + B.tire * 2 + 0.8, passes: B.passes, seed: 3 });
    if (R) { S.stroke = st; refresh(R); S.stroke = null; }
  }
  if (!st.R) { if (st.created) S.R.delete(st.key); return; }
  const data = raster(st.key.split(":")[0], st.key.split(":")[1]);
  if (st.created) S.undo.push({ t: "all", key: st.key, tile: tileKey(), w: g.nx, before: null, after: new data.constructor(data) });
  else S.undo.push({ t: "raster", key: st.key, tile: tileKey(), w: g.nx, R: st.R, old: st.created ? new data.constructor((st.R[2] - st.R[0] + 1) * (st.R[3] - st.R[1] + 1)) : subRect(st.old, g.nx, st.R), neu: subRect(data, g.nx, st.R), created: st.created });
  S.redo = []; trimUndo(); updUndo(); S.changed = true;
  bump(st.key);
  if (st.tool !== "textur") evalSoon(350); else saveProjectSoon();
  if (st.created) render();
}

/* ---------- Oberfläche ---------- */
const CSS = `
.tg-tabs{display:flex;gap:4px;background:var(--c-card);border:1px solid var(--c-line);border-radius:999px;padding:3px;margin:6px 0 8px}
.tg-tabs button{flex:1;border:0;background:transparent;border-radius:999px;padding:7px 6px;font-weight:600;font-size:13px;color:var(--c-soft);cursor:pointer}
.tg-tabs button[aria-selected=true]{background:var(--c-acc);color:var(--c-accink)}
.tg-list{display:flex;flex-direction:column;gap:4px;margin:6px 0}
.tg-row{display:flex;align-items:center;gap:8px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:10px;padding:5px 8px;cursor:pointer;font-size:13px}
.tg-row.sel{border-color:var(--c-acc);background:#e3ece9;box-shadow:inset 3px 0 0 var(--c-acc)}
.tg-row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.tg-row .ty{font-size:11px;color:var(--c-soft);white-space:nowrap}
.tg-row .sw{width:16px;height:16px;border-radius:5px;border:1px solid var(--c-line);flex:none}
.tg-eye{border:0;background:transparent;cursor:pointer;font-size:14px;width:22px;padding:0;color:var(--c-ink)}
.tg-eye.off{opacity:.35}
.tg-acts{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.tg-acts .acb{padding:4px 9px;border-radius:8px}
.tg-add{display:flex;gap:6px;margin:4px 0 6px}.tg-add select{flex:1;min-width:0}
.tg-tools{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:6px 0}
.tg-tools .acb{justify-content:center;flex-direction:column;gap:1px;padding:6px 2px;font-size:11.5px;border-radius:10px;line-height:1.15;text-align:center}
.tg-tools .acb b{font-size:15px;font-weight:600}
.tg-tools .acb[aria-pressed=true]{background:var(--c-acc);color:var(--c-accink);border-color:var(--c-acc2)}
.tg-er{display:flex;align-items:center;gap:8px;margin:4px 0 2px;font-size:13px}
.tg-er input{width:18px;height:18px;accent-color:var(--c-hot)}
.tg-nav{display:grid;grid-template-columns:repeat(3,58px);grid-template-rows:repeat(3,44px);gap:4px;margin:8px 0}
.tg-nav button{border:1px dashed var(--c-line);background:var(--c-panel);border-radius:9px;font-size:11px;color:var(--c-soft);cursor:pointer}
.tg-nav button.has{border-style:solid;background:var(--c-card);color:var(--c-ink)}
.tg-nav button.cur{background:var(--c-acc);color:var(--c-accink);border-style:solid;cursor:default}
.tg-busy{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(211,202,183,.55);font-weight:600;font-size:15px;z-index:5}
.tg-note{font-size:12px;color:var(--c-soft);background:var(--c-panel);border-radius:10px;padding:8px 10px;margin:6px 0}
.ac-side .acr select,.ac-side .acr input[type=text]{width:100%}
`;
function rowR(path, l, min, max, step, v, u, log) {
  const id = "tg-" + path.replace(/\W/g, "_");
  const sv = log ? Math.round(Math.log(v / min) / Math.log(max / min) * 1000) : v;
  return '<div class="acr"><label for="' + id + '">' + esc(l) + '</label><div class="acv"><input type="range" id="' + id + '" data-f="' + path + '"' + (log ? ' data-log="' + min + "," + max + '" min="0" max="1000" step="1"' : ' min="' + min + '" max="' + max + '" step="' + step + '"') + ' value="' + sv + '">' +
    '<input type="number" class="acn" data-fn="' + path + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (+v.toFixed(4)) + '"><span class="acu">' + esc(u || "") + '</span></div></div>';
}
function rowS(path, l, v, opts) { return '<div class="acr"><label>' + esc(l) + '</label><select data-f="' + path + '">' + opts.map((o) => '<option value="' + o[0] + '"' + (String(o[0]) === String(v) ? " selected" : "") + '>' + esc(o[1]) + '</option>').join("") + '</select></div>'; }
function rowC(path, l, v) { return '<div class="acr acrow"><label>' + esc(l) + '</label><input type="color" data-f="' + path + '" value="' + v + '"></div>'; }
function rowB(path, l, v) { return '<div class="acr acrow"><label>' + esc(l) + '</label><input type="checkbox" data-f="' + path + '"' + (v ? " checked" : "") + '></div>'; }
const selL = () => S.P.layers.find((L) => L.id === S.P.sel.geo);
const selT = () => S.P.tlayers.find((L) => L.id === S.P.sel.tex);

function brushBox(geo) {
  const B = S.P.brush, tools = geo ? GEO_T : [["textur", "🖌", "Textur malen", "Paint texture"]];
  const maxR = Math.max(8, Math.max(S.P.sizeX, S.P.sizeZ) / 2);
  let h = '<div class="acbox"><div class="acl">' + T2("Pinsel", "Brush") + '</div><div class="tg-tools"><button type="button" class="acb" data-tool="" aria-pressed="' + !B.tool + '"><b>↻</b>' + T2("Drehen", "Orbit") + '</button>' +
    tools.map((q) => '<button type="button" class="acb" data-tool="' + q[0] + '" aria-pressed="' + (B.tool === q[0]) + '"><b>' + q[1] + '</b>' + esc(T2(q[2], q[3])) + '</button>').join("") + '</div>' +
    '<label class="tg-er"><input type="checkbox" data-f="B.eraser"' + (B.eraser ? " checked" : "") + '>' + T2("Radierer (oder Alt gedrückt halten)", "Eraser (or hold Alt)") + '</label>';
  if (B.tool && HINT[B.tool]) h += '<p class="acsm" style="margin-top:6px">' + esc(T2(HINT[B.tool][0], HINT[B.tool][1])) + (B.eraser ? " " + esc(T2(geo && B.tool !== "maske" ? "Radierer: nimmt die Pinsel-Änderungen zurück." : "Radierer aktiv.", geo && B.tool !== "maske" ? "Eraser: removes brush changes." : "Eraser active.")) : "") + '</p>';
  h += rowR("B.r", T2("Größe (Radius)", "Size (radius)"), 0.25, maxR, 0.05, Math.min(B.r, maxR), " m", true) + rowR("B.s", T2("Stärke", "Strength"), 0.02, 1, 0.01, B.s) + rowR("B.hard", T2("Härte", "Hardness"), 0, 0.95, 0.01, B.hard);
  if (B.tool === "erosion") h += rowR("B.detail", T2("Detail (feine Rinnen)", "Detail (fine rills)"), 0, 1, 0.01, B.detail) + rowR("B.depo", T2("Ablagerung", "Deposition"), 0, 1, 0.01, B.depo);
  if (B.tool === "noise") h += rowR("B.scale", T2("Größe der Unebenheit", "Noise size"), 0.2, 200, 0.1, B.scale, " m", true);
  if (B.tool === "spur") h += rowR("B.track", T2("Spurbreite (Achse)", "Track width (axle)"), 0.6, 4, 0.05, B.track, " m") + rowR("B.tire", T2("Reifenbreite", "Tyre width"), 0.1, 1.2, 0.01, B.tire, " m") + rowR("B.depth", T2("Tiefe der Rillen", "Rut depth"), 0.01, 0.8, 0.01, B.depth, " m") +
    rowR("B.berm", T2("Wülste am Rand", "Berms"), 0, 1.5, 0.01, B.berm) + rowR("B.flat", T2("Weg ebnen", "Level the path"), 0, 1, 0.01, B.flat) + rowR("B.passes", T2("Durchfahrten", "Passes"), 1, 4, 1, B.passes) +
    '<p class="acsm">' + T2("Tipp: Reifenspuren brauchen ein feines Raster (≤ 0,25 m Punktabstand), sonst verschwimmen die Rillen.", "Tip: wheel ruts need a fine grid (≤ 0.25 m spacing), otherwise the ruts blur.") + '</p>';
  if (B.tool === "textur") h += rowR("B.slMin", T2("Nur Hang ab", "Only slope from"), 0, 90, 1, B.slMin, "°") + rowR("B.slMax", T2("Nur Hang bis", "Only slope up to"), 0, 90, 1, B.slMax, "°") + rowR("B.slSoft", T2("Übergang", "Transition"), 0, 20, 0.5, B.slSoft, "°");
  return h + '</div>';
}
function geoPanel() {
  const P = S.P, L = selL();
  let h = brushBox(true) + '<div class="acl">' + T2("Geometrie-Layer (oben wirkt zuletzt)", "Geometry layers (top acts last)") + '</div><div class="tg-list">';
  for (let i = P.layers.length - 1; i >= 0; i--) {
    const q = P.layers[i], T = EN.ltype(q.type), m = S.R.has(rk("mask", q.id)) || q.masked;
    h += '<div class="tg-row' + (q.id === P.sel.geo ? " sel" : "") + '" data-lsel="' + q.id + '"><button type="button" class="tg-eye' + (q.on ? "" : " off") + '" data-leye="' + q.id + '" title="' + T2("Ein/Aus", "On/off") + '">' + (q.on ? "●" : "○") + '</button><span class="nm">' + esc(q.name) + '</span>' + (m ? '<span class="ty" title="' + T2("hat Maske", "has mask") + '">◐</span>' : "") + '<span class="ty">' + esc(T.kind === "gen" ? T2("Generator", "Generator") : T.kind === "filter" ? T2("Filter", "Filter") : T2("Pinsel", "Brush")) + '</span></div>';
  }
  h += '</div><div class="tg-acts"><button type="button" class="acb" data-lact="up" title="' + T2("nach oben", "move up") + '">↑</button><button type="button" class="acb" data-lact="down" title="' + T2("nach unten", "move down") + '">↓</button><button type="button" class="acb" data-lact="dup">⧉ ' + T2("Kopie", "Copy") + '</button><button type="button" class="acb" data-lact="del">🗑 ' + T2("Löschen", "Delete") + '</button></div>' +
    '<div class="tg-add"><select id="tg-newtype">' + EN.LTYPES.map((T) => '<option value="' + T.id + '">' + esc(tl(T.l)) + '</option>').join("") + '</select><button type="button" class="acb pri" data-lact="add">＋ ' + T2("Layer", "Layer") + '</button></div>';
  if (L) {
    const T = EN.ltype(L.type), m = S.R.has(rk("mask", L.id)) || L.masked;
    h += '<details class="acg" open><summary>' + esc(L.name) + ' <small style="font-weight:400;color:var(--c-soft)">· ' + esc(tl(T.l)) + '</small></summary>' +
      '<div class="acr"><label>' + T2("Name", "Name") + '</label><input type="text" data-f="L.name" value="' + esc(L.name) + '" maxlength="40"></div>' +
      (T.kind === "gen" ? rowS("L.blend", T2("Verrechnen", "Blend"), L.blend, EN.BLENDS.map((b) => [b[0], T2(b[1], b[2])])) : "") +
      rowR("L.opacity", T2("Stärke (Deckkraft)", "Strength (opacity)"), 0, 1, 0.01, L.opacity) +
      (T.kind !== "sculpt" ? '<div class="acr"><label>Seed</label><div class="acv"><input type="number" class="acn acseed" data-f="L.seed" value="' + L.seed + '" min="1" max="999999" step="1"><button type="button" class="acb" data-lact="roll">🎲</button></div></div>' : "") +
      T.params.map((q) => (q.type === "select" ? rowS("LP." + q.k, tl(q.l), L.p[q.k], q.opts.map((o) => [o.v, tl(o.l)])) : rowR("LP." + q.k, tl(q.l), q.min, q.max, q.step, L.p[q.k], q.u))).join("") +
      (T.kind === "sculpt" ? '<p class="acsm">' + T2("Hier landen alle Geometrie-Pinsel. Du kannst mehrere Pinsel-Ebenen anlegen und zwischen Layer schieben, z. B. unter einen Erosions-Filter.", "All geometry brushes land here. You can add several brush layers and move them between layers, e.g. below an erosion filter.") + '</p><div class="tg-acts"><button type="button" class="acb" data-lact="clrSculpt">' + T2("Pinsel-Änderungen löschen", "Clear brush changes") + '</button></div>' : "") +
      '<div class="acl">' + T2("Maske", "Mask") + '</div><p class="acsm">' + (m ? T2("Der Layer wirkt nur, wo die Maske gemalt ist (Werkzeug „Maske“).", "The layer only acts where the mask is painted (\"Mask\" tool).") : T2("Keine Maske: wirkt überall. Mit dem Werkzeug „Maske“ malen, dann wirkt er nur dort.", "No mask: acts everywhere. Paint with the \"Mask\" tool to limit it.")) + '</p>' +
      (m ? rowB("L.inv", T2("Maske umkehren", "Invert mask"), L.inv) + '<div class="tg-acts"><button type="button" class="acb" data-lact="mFill">' + T2("Füllen", "Fill") + '</button><button type="button" class="acb" data-lact="mClear">' + T2("Leeren", "Clear") + '</button><button type="button" class="acb" data-lact="mDel">' + T2("Maske entfernen", "Remove mask") + '</button></div>' : "") +
      '</details>';
  }
  return h;
}
/* Regler-Bereich für Höhen: tatsächlicher Bereich des Geländes, feine Schritte (seit v0.18.5) */
function heightRange() {
  let lo = Infinity, hi = -Infinity; const h = S.final;
  if (h) for (let k = 0; k < h.length; k += 3) { if (h[k] < lo) lo = h[k]; if (h[k] > hi) hi = h[k]; }
  if (!isFinite(lo)) { lo = 0; hi = 100; }
  const span = Math.max(1, hi - lo), step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((q) => span / q <= 1500) || 10;
  return [+(Math.floor(lo / step) * step).toFixed(2), +(Math.ceil(hi / step) * step).toFixed(2), step];
}
function texPanel() {
  const P = S.P, X = selT(), HR = heightRange();
  S.hrShown = HR.join(",");
  let h = brushBox(false) + rowC("P.base", T2("Grundfarbe (unter allen Texturen)", "Base colour (below all textures)"), P.base) + '<div class="acl">' + T2("Textur-Layer (oben liegt oben)", "Texture layers (top is on top)") + '</div><div class="tg-list">';
  for (let i = P.tlayers.length - 1; i >= 0; i--) {
    const q = P.tlayers[i];
    h += '<div class="tg-row' + (q.id === P.sel.tex ? " sel" : "") + '" data-tsel="' + q.id + '"><button type="button" class="tg-eye' + (q.on ? "" : " off") + '" data-teye="' + q.id + '">' + (q.on ? "●" : "○") + '</button><span class="sw" style="background:' + q.c1 + '"></span><span class="nm">' + esc(q.name) + '</span><span class="ty">' + (q.src === "pinsel" ? "🖌" : (q.sMin > 0 || q.sMax < 90 ? fmtN(q.sMin, 0) + "–" + fmtN(q.sMax, 0) + "°" : "")) + (S.R.has(rk("tex", q.id)) ? " ◐" : "") + '</span></div>';
  }
  h += '</div><div class="tg-acts"><button type="button" class="acb" data-tact="up">↑</button><button type="button" class="acb" data-tact="down">↓</button><button type="button" class="acb" data-tact="dup">⧉ ' + T2("Kopie", "Copy") + '</button><button type="button" class="acb" data-tact="del">🗑 ' + T2("Löschen", "Delete") + '</button></div>' +
    '<div class="tg-add"><select id="tg-newmat">' + EN.TMATS.map((m) => '<option value="' + m[0] + '">' + esc(T2(m[1], m[2])) + '</option>').join("") + '</select><button type="button" class="acb pri" data-tact="add">＋ ' + T2("Textur", "Texture") + '</button></div>';
  if (X) {
    h += '<details class="acg" open><summary>' + esc(X.name) + '</summary><div class="acr"><label>' + T2("Name", "Name") + '</label><input type="text" data-f="X.name" value="' + esc(X.name) + '" maxlength="40"></div>' +
      rowS("X.mat", T2("Material (Struktur)", "Material (structure)"), X.mat, EN.TMATS.map((m) => [m[0], T2(m[1], m[2])])) + rowC("X.c1", T2("Farbe 1", "Colour 1"), X.c1) + rowC("X.c2", T2("Farbe 2", "Colour 2"), X.c2) +
      rowR("X.scale", T2("Strukturgröße", "Structure size"), 0.2, 200, 0.1, X.scale, " m", true) + rowR("X.opacity", T2("Deckkraft", "Opacity"), 0, 1, 0.01, X.opacity) +
      rowS("X.src", T2("Wo erscheint die Textur?", "Where does the texture appear?"), X.src, [["regel", T2("Überall nach Regeln (Pinsel/Radierer ändern)", "Everywhere by rules (brush/eraser adjust)")], ["pinsel", T2("Nur wo gemalt (plus Regeln)", "Only where painted (plus rules)")]]) +
      '<div class="acl">' + T2("Hang (Gefälle)", "Slope") + '</div>' + rowR("X.sMin", T2("ab", "from"), 0, 90, 0.5, X.sMin, "°") + rowR("X.sMax", T2("bis", "up to"), 0, 90, 0.5, X.sMax, "°") + rowR("X.sSoft", T2("Übergang", "Transition"), 0, 25, 0.5, X.sSoft, "°") +
      '<div class="acl">' + T2("Höhe (Bereich dieses Geländes)", "Height (range of this terrain)") + '</div><p class="acsm">' + T2("Ganz links bei „ab“ bzw. ganz rechts bei „bis“ = keine Grenze.", "Far left for \"from\" or far right for \"up to\" = no limit.") + '</p>' +
      rowR("X.hMin", T2("ab", "from"), HR[0], HR[1], HR[2], clamp(X.hMin, HR[0], HR[1]), " m") + rowR("X.hMax", T2("bis", "up to"), HR[0], HR[1], HR[2], clamp(X.hMax, HR[0], HR[1]), " m") + rowR("X.hSoft", T2("Übergang", "Transition"), 0, Math.max(1, (HR[1] - HR[0]) / 2), HR[2], Math.min(X.hSoft, Math.max(1, (HR[1] - HR[0]) / 2)), " m") +
      rowR("X.breakup", T2("Aufbrechen (Flecken)", "Break-up (patches)"), 0, 1, 0.01, X.breakup) +
      (S.R.has(rk("tex", X.id)) ? rowB("X.inv", T2("Gemaltes umkehren", "Invert painting"), X.inv) + '<div class="tg-acts"><button type="button" class="acb" data-tact="mDel">' + T2("Gemaltes entfernen", "Remove painting") + '</button></div>' : "") + '</details>';
  }
  return h;
}
function tilePanel() {
  const P = S.P, g = S.grid, eg = expGrid(P), [tx, tz] = P.tile;
  let h = '<details class="acg" open><summary>' + T2("Größe und Auflösung", "Size and resolution") + '</summary>' +
    '<div class="acr"><label>' + T2("Größe X × Z (64 bis 8192 m)", "Size X × Z (64 to 8192 m)") + '</label><div class="acv"><input type="number" class="acn" style="width:100px" data-f="P.sizeX" min="64" max="8192" step="1" value="' + P.sizeX + '"><span class="acu">×</span><input type="number" class="acn" style="width:100px" data-f="P.sizeZ" min="64" max="8192" step="1" value="' + P.sizeZ + '"><span class="acu">m</span></div></div>' +
    rowS("P.res", T2("Detailgrad (Punktabstand)", "Detail (point spacing)"), P.res, RES.map((r) => [r[0], r[1] + " · " + fmtN(1 / r[0], 3) + " " + T2("Punkte/m", "points/m")])) +
    rowS("P.work", T2("Arbeitsraster (Ansicht, Pinsel)", "Working grid (view, brushes)"), P.work, WORK.map((w) => [w, w + " × " + w + (w === 1025 ? " · " + T2("empfohlen", "recommended") : w === 2049 ? " · " + T2("braucht starken PC", "needs a strong PC") : "")])) +
    '<div class="tg-note">' + T2("Arbeitsraster", "Working grid") + ': <b>' + g.nx + ' × ' + g.nz + '</b> (' + fmtN(g.dx, 3) + ' m)<br>' + T2("Export in voller Auflösung", "Export at full resolution") + ': <b>' + eg.nx + ' × ' + eg.nz + '</b> (' + fmtN(eg.dx, 3) + ' m)' +
    (eg.dx > P.res + 1e-9 ? '<br>⚠ ' + T2("Begrenzt auf " + EXPMAX + " Punkte je Seite – für feineren Detailgrad die Fläche verkleinern oder mehrere Kacheln nutzen.", "Limited to " + EXPMAX + " points per side – for finer detail make the area smaller or use several tiles.") : "") + '</div></details>' +
    '<details class="acg" open><summary>' + T2("Kacheln (nahtlose Nachbarn)", "Tiles (seamless neighbours)") + '</summary><p class="acsm">' + T2("Klick auf ein Nachbarfeld öffnet die angrenzende Kachel. Ihre Ränder werden an bereits berechnete Nachbarn angeglichen, Layer laufen in Weltkoordinaten weiter. Export mit Kachel-Versatz: in Blender passen die Teile direkt aneinander.", "Click a neighbouring cell to open the adjoining tile. Its edges are matched to neighbours already computed, layers continue in world coordinates. Export with tile offset: in Blender the pieces fit together directly.") + '</p><div class="tg-nav">';
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const k = (tx + dx) + "," + (tz + dz), has = !!P.tiles[k], cur = !dx && !dz;
    h += '<button type="button" class="' + (cur ? "cur" : has ? "has" : "") + '"' + (cur ? " disabled" : ' data-tile="' + (tx + dx) + "," + (tz + dz) + '"') + '>' + (tx + dx) + ' / ' + (tz + dz) + (cur ? "" : has ? "" : "<br>＋") + '</button>';
  }
  h += '</div>' + rowB("P.ghosts", T2("Nachbarn in der Ansicht zeigen", "Show neighbours in the view"), P.ghosts) + '<p class="acsm">' + T2("Kachel", "Tile") + " " + tx + " / " + tz + " · " + Object.keys(P.tiles).length + " " + T2("Kachel(n) im Projekt", "tile(s) in the project") + '</p></details>' +
    '<details class="acg"><summary>' + T2("Ansicht", "View") + '</summary>' + rowB("W.on", T2("Wasserspiegel zeigen", "Show water level"), P.water.on) + rowR("W.level", T2("Wasserhöhe", "Water height"), -500, 3000, 0.5, P.water.level, " m") + rowB("P.wire", T2("Drahtgitter", "Wireframe"), P.wire) + '</details>' +
    '<details class="acg"><summary>' + T2("Projekt", "Project") + '</summary><div class="tg-acts"><button type="button" class="acb" data-pact="save">💾 ' + T2("Projekt speichern (.zip)", "Save project (.zip)") + '</button><button type="button" class="acb" data-pact="load">📂 ' + T2("Laden", "Load") + '</button></div>' +
    '<div class="tg-acts"><button type="button" class="acb" data-pact="new">' + T2("Neues Projekt", "New project") + '</button></div></details>';
  return h;
}
function expPanel() {
  const E = S.P.exp, eg = expGrid(S.P);
  return '<details class="acg" open><summary>' + T2("3D-Modell (GLB)", "3D model (GLB)") + '</summary>' +
    rowS("E.mesh", T2("Netz-Auflösung", "Mesh resolution"), E.mesh, [["work", T2("wie Arbeitsraster", "like working grid")], ["513", "513 × 513"], ["1025", "1025 × 1025 (2 Mio. " + T2("Dreiecke", "triangles") + ")"], ["2049", "2049 × 2049 (8 Mio. " + T2("Dreiecke", "triangles") + ")"]]) +
    rowS("E.tex", T2("Textur-Größe", "Texture size"), E.tex, [[1024, "1024 px"], [2048, "2048 px"], [4096, "4096 px"]]) + rowB("E.offset", T2("Kachel-Versatz einrechnen (für Blender)", "Include tile offset (for Blender)"), E.offset) +
    '<button type="button" class="acb pri" data-xact="glb">⬇ GLB</button></details>' +
    '<details class="acg" open><summary>' + T2("Höhenkarte und Texturen", "Height map and textures") + '</summary>' +
    '<p class="acsm">' + T2("Volle Auflösung", "Full resolution") + ': ' + eg.nx + ' × ' + eg.nz + ' (' + fmtN(eg.dx, 3) + ' m)</p>' +
    rowS("E.range", T2("Höhenbereich der Höhenkarte", "Height-map range"), E.range, [["projekt", T2("Projektweit (Kacheln passen zusammen)", "Project-wide (tiles match)")], ["kachel", T2("Nur diese Kachel (beste Genauigkeit)", "This tile only (best precision)")]]) +
    '<div class="tg-acts"><button type="button" class="acb" data-xact="png16">⬇ ' + T2("Höhenkarte PNG 16 bit", "Height map PNG 16-bit") + '</button><button type="button" class="acb" data-xact="r16">⬇ RAW 16 bit (.r16)</button></div>' +
    '<div class="tg-acts"><button type="button" class="acb" data-xact="albedo">⬇ ' + T2("Farb-Textur PNG", "Colour texture PNG") + '</button><button type="button" class="acb" data-xact="normal">⬇ Normal Map PNG</button></div>' +
    '<button type="button" class="acb pri" data-xact="zip">⬇ ' + T2("Alles als ZIP (GLB, Höhenkarte, Texturen, Info)", "Everything as ZIP (GLB, height map, textures, info)") + '</button>' +
    '<div class="tg-note">' + T2("Blender: Plane mit gleicher Größe, Displace-Modifier mit der 16-bit-Höhenkarte; Stärke und Mittelwert stehen in der Info-Datei (.json). Oder einfach das GLB importieren.", "Blender: a plane of the same size with a Displace modifier using the 16-bit height map; strength and midlevel are in the info file (.json). Or simply import the GLB.") + '</div></details>';
}
function render() {
  if (!S) return; const r = S.root, P = S.P, tab = P.tab;
  r.querySelectorAll(".tg-tabs [data-ttab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.ttab === tab));
  const side = r.querySelector("#tg-panel"), st = side.parentNode.scrollTop;
  side.innerHTML = tab === "geo" ? geoPanel() : tab === "tex" ? texPanel() : tab === "tile" ? tilePanel() : expPanel();
  side.parentNode.scrollTop = st;
  S.view.toolActive = !!P.brush.tool && (tab === "geo" || tab === "tex");
  r.querySelector("#tg-hint").textContent = S.view.toolActive ? T2("Links malen · rechts ziehen dreht · Mitte/Shift verschiebt · Rad zoomt · [ ] Größe · Alt = Radierer", "Left paints · right-drag orbits · middle/Shift pans · wheel zooms · [ ] size · Alt = eraser") : T2("Ziehen dreht · Mitte/Shift verschiebt · Rad zoomt · F = Ansicht", "Drag orbits · middle/Shift pans · wheel zooms · F = view");
}
function objOf(pre) { const P = S.P; return pre === "P" ? P : pre === "B" ? P.brush : pre === "L" ? selL() : pre === "LP" ? (selL() || {}).p : pre === "X" ? selT() : pre === "E" ? P.exp : pre === "W" ? P.water : null; }
function readEl(el) {
  if (el.type === "checkbox") return el.checked;
  if (el.type === "color" || el.type === "text" || el.tagName === "SELECT") { const v = el.value; return el.tagName === "SELECT" && v !== "" && !isNaN(+v) && !/^[a-z]/i.test(v) ? +v : v; }
  if (el.dataset.log) { const [a, b] = el.dataset.log.split(",").map(Number); return +(a * Math.pow(b / a, +el.value / 1000)).toFixed(3); }
  return +el.value;
}
function onField(el, final) {
  const path = el.dataset.f || el.dataset.fn; if (!path) return;
  const [pre, k] = path.split("."), o = objOf(pre); if (!o) return;
  let v = readEl(el);
  if (el.type === "number" || el.type === "range") { const mn = +el.min, mx = +el.max; if (!el.dataset.log && !isNaN(mn)) v = clamp(v, mn, mx); if (isNaN(v)) return; }
  if (pre === "P" && (k === "sizeX" || k === "sizeZ")) { if (!final) return; v = clamp(Math.round(v), 64, 8192); }
  o[k] = v;
  /* Zwilling (Regler ↔ Zahl) mitziehen */
  const tw = el.dataset.f ? S.root.querySelector('[data-fn="' + path + '"]') : S.root.querySelector('[data-f="' + path + '"]');
  if (tw && tw !== el) { if (tw.dataset.log) { const [a, b] = tw.dataset.log.split(",").map(Number); tw.value = Math.round(Math.log(v / a) / Math.log(b / a) * 1000); } else tw.value = typeof v === "number" ? +v.toFixed(4) : v; }
  if (pre === "B") { if (k === "r" && S.hover) S.view.setRing(S.hover, v); if (k === "eraser" && final) render(); return; }
  if (pre === "W") { S.view.setWater(P_().water.on, P_().water.level); saveProjectSoon(); return; }
  if (pre === "E") { saveProjectSoon(); return; }
  if (pre === "L" || pre === "LP") { if (k === "name") { if (final) { commitJ(); render(); } return; } evalSoon(final ? 30 : 160); if (final) { commitJ(); if (k === "inv" || k === "blend") render(); } return; }
  if (pre === "X" && (k === "hMin" || k === "hMax") && el.type === "range") { const st = +el.step || 0.1; if (k === "hMin" && v <= +el.min + st * 0.5) o[k] = -9999; if (k === "hMax" && v >= +el.max - st * 0.5) o[k] = 9999; }
  if (pre === "X") { if (k === "mat" && final) { const m = TMAT(v); o.c1 = m[3]; o.c2 = m[4]; } recolorSoon(); if (final) { commitJ(); if (k !== "opacity" && k !== "scale" && k !== "breakup") render(); } return; }
  if (pre === "P") {
    if (k === "base") { recolorSoon(); if (final) commitJ(); return; }
    if (k === "ghosts") { loadNeighbors(); saveProjectSoon(); return; }
    if (k === "wire") { S.view.setWire(v); saveProjectSoon(); return; }
    if (final && (k === "sizeX" || k === "sizeZ" || k === "res" || k === "work")) { setGrid(); commitJ(); render(); }
  }
}
const P_ = () => S.P;
function setGrid() {
  S.grid = gridFor(S.P); S.cache = new Map(); S.hasView = false; regridRasters(); saveRastersSoon(); S.final = null; S.steps = [];
  loadNeighbors().then(() => evalSoon(0));
}

/* ---------- Layer-Aktionen ---------- */
function layerAct(a) {
  const P = S.P, i = P.layers.findIndex((L) => L.id === P.sel.geo), L = P.layers[i];
  if (a === "add") {
    const type = S.root.querySelector("#tg-newtype").value, N = newLayer(type);
    const at = i >= 0 ? i + 1 : P.layers.length; P.layers.splice(at, 0, N); P.sel.geo = N.id;
  } else if (!L) return;
  else if (a === "up" && i < P.layers.length - 1) { P.layers.splice(i, 1); P.layers.splice(i + 1, 0, L); }
  else if (a === "down" && i > 0) { P.layers.splice(i, 1); P.layers.splice(i - 1, 0, L); }
  else if (a === "dup") {
    const C = JSON.parse(JSON.stringify(L)); C.id = uid(); C.name = L.name + " 2"; P.layers.splice(i + 1, 0, C); P.sel.geo = C.id;
    ["sculpt", "mask"].forEach((k) => { const r = S.R.get(rk(k, L.id)); if (r) { S.R.set(rk(k, C.id), { data: new r.data.constructor(r.data), w: r.w, h: r.h }); bump(rk(k, C.id)); } });
  } else if (a === "del") { P.layers.splice(i, 1); P.sel.geo = (P.layers[Math.max(0, i - 1)] || {}).id || null; }
  else if (a === "roll") L.seed = 1 + Math.floor(Math.random() * 99999);
  else if (a === "mFill" || a === "mClear") { pushRasterUndo(rk("mask", L.id), () => { const m = raster("mask", L.id) || makeRaster("mask", L.id, 0); m.fill(a === "mFill" ? 255 : 0); }); }
  else if (a === "mDel") { L.masked = false; pushRasterUndo(rk("mask", L.id), () => S.R.delete(rk("mask", L.id))); }
  else if (a === "clrSculpt") { const d = raster("sculpt", L.id); if (d) pushRasterUndo(rk("sculpt", L.id), () => d.fill(0)); }
  commitJ(); render(); evalSoon(0);
}
/* ganzes Raster vorher/nachher (Füllen, Leeren, Entfernen, neu angelegt) – rückgängig machbar */
function pushRasterUndo(key, fn) {
  const g = S.grid, r = S.R.get(key), before = r ? new r.data.constructor(r.data) : null;
  fn();
  const now = S.R.get(key);
  S.undo.push({ t: "all", key: key, tile: tileKey(), w: g.nx, before: before, after: now ? new now.data.constructor(now.data) : null });
  S.redo = []; trimUndo(); bump(key); updUndo();
}
function texAct(a) {
  const P = S.P, i = P.tlayers.findIndex((T) => T.id === P.sel.tex), X = P.tlayers[i];
  if (a === "add") { const N = newTex(S.root.querySelector("#tg-newmat").value); P.tlayers.splice(i >= 0 ? i + 1 : P.tlayers.length, 0, N); P.sel.tex = N.id; }
  else if (!X) return;
  else if (a === "up" && i < P.tlayers.length - 1) { P.tlayers.splice(i, 1); P.tlayers.splice(i + 1, 0, X); }
  else if (a === "down" && i > 0) { P.tlayers.splice(i, 1); P.tlayers.splice(i - 1, 0, X); }
  else if (a === "dup") { const C = JSON.parse(JSON.stringify(X)); C.id = uid(); C.name = X.name + " 2"; P.tlayers.splice(i + 1, 0, C); P.sel.tex = C.id; const r = S.R.get(rk("tex", X.id)); if (r) { S.R.set(rk("tex", C.id), { data: new Uint8Array(r.data), w: r.w, h: r.h }); bump(rk("tex", C.id)); } }
  else if (a === "del") { P.tlayers.splice(i, 1); P.sel.tex = (P.tlayers[Math.max(0, i - 1)] || {}).id || null; }
  else if (a === "mDel") { pushRasterUndo(rk("tex", X.id), () => S.R.delete(rk("tex", X.id))); }
  P.tlayers.forEach(EN.texClearCache); commitJ(); render(); recolor();
}

/* ---------- Kacheln ---------- */
async function openTile(t) {
  if (S.busy) { toast(T2("Moment, es wird noch gerechnet", "One moment, still computing"), true); return; }
  await saveRasters(); saveProject();
  S.P.tile = t; S.grid = gridFor(S.P); S.cache = new Map(); S.hasView = false; S.undo = []; S.redo = []; S.final = null; S.steps = []; updUndo();
  await loadTileRasters(); await loadNeighbors();
  render(); evaluate();
  toast(T2("Kachel", "Tile") + " " + t.join(" / "));
}

/* ---------- Export ---------- */
function busyOverlay(txt) {
  let el = S.root.querySelector(".tg-busy");
  if (txt == null) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "tg-busy"; S.root.querySelector(".ac-view").appendChild(el); }
  el.textContent = txt;
}
/* Höhen in voller Export-Auflösung: Stapel neu, Raster hochgerechnet, alle Ränder auf die (angeglichenen) Ränder des Arbeitsrasters */
async function exportHeights() {
  const g = S.grid, eg = expGrid(S.P);
  if (eg.nx === g.nx && eg.nz === g.nz) return { g: g, h: S.final };
  const cache = new Map(), res = {};
  const ras = (id, kind) => { const k = rk(kind, id); if (res[k] !== undefined) return res[k]; const r = S.R.get(k); res[k] = r ? EN.resample(r.data, r.w, r.h, eg.nx, eg.nz, kind === "sculpt" ? Float32Array : Uint8Array) : rasterOrEmpty(kind, id, eg); return res[k]; };
  let lab = "";
  const out = await EN.evalStack(S.P.layers, { grid: eg, cache: cache, rasters: ras, version: () => "", pool: pool(), label: (L) => { lab = L.name; }, tick: async (f) => { busyOverlay("⏳ " + T2("Volle Auflösung", "Full resolution") + " " + eg.nx + " × " + eg.nz + " · " + lab + " " + Math.round(f * 100) + " %"); await new Promise((r) => setTimeout(r, 0)); } });
  const h = new Float32Array(out.h), e = EN.edgesOf(S.final, g.nx, g.nz);
  EN.pinEdges(h, eg.nx, eg.nz, { n: EN.resample1(e.n, eg.nx), s: EN.resample1(e.s, eg.nx), w: EN.resample1(e.w, eg.nz), e: EN.resample1(e.e, eg.nz) }, Math.max(4, Math.round(Math.min(eg.nx, eg.nz) * 0.03)));
  return { g: eg, h: h };
}
function rangeOf(h) {
  const tk = tileKey(); let lo = Infinity, hi = -Infinity;
  if (S.P.exp.range === "projekt") Object.keys(S.P.tiles).forEach((k) => { const r = S.P.tiles[k]; if (r && isFinite(r.min)) { lo = Math.min(lo, r.min); hi = Math.max(hi, r.max); } });
  for (let k = 0; k < h.length; k++) { if (h[k] < lo) lo = h[k]; if (h[k] > hi) hi = h[k]; }
  if (S.P.exp.range === "projekt") { lo = Math.floor(lo - 1); hi = Math.ceil(hi + 1); }
  if (hi - lo < 0.01) hi = lo + 1;
  return [lo, hi, tk];
}
function heights16(h, lo, hi) { const o = new Uint16Array(h.length), k = 65535 / (hi - lo); for (let i = 0; i < h.length; i++) o[i] = clamp(Math.round((h[i] - lo) * k), 0, 65535); return o; }
async function texturePack(E, T) {
  const tg = EN.gridOf(S.P.sizeX, S.P.sizeZ, T, T, S.P.tile[0], S.P.tile[1]), ht = EN.resample(E.h, E.g.nx, E.g.nz, T, T, Float32Array);
  const ms = {}; const mask = (id) => { const k = rk("tex", id); if (ms[k] !== undefined) return ms[k]; const r = S.R.get(k); ms[k] = r ? EN.resample(r.data, r.w, r.h, T, T, Uint8Array) : null; return ms[k]; };
  const col = new Uint8Array(T * T * 3), sl = EN.slopeMap(ht, tg), step = Math.max(1, Math.floor(T / 32));
  if (pool()) await EN.colorizePar(ht, tg, S.P.tlayers, mask, S.P.base, col, sl, pool(), (f) => busyOverlay("⏳ " + T2("Textur", "Texture") + " " + T + " px · " + Math.round(f * 100) + " %"));
  else for (let j = 0; j < T; j += step) { EN.colorize(ht, tg, S.P.tlayers, mask, S.P.base, col, [0, j, T - 1, Math.min(T - 1, j + step - 1)], sl); busyOverlay("⏳ " + T2("Textur", "Texture") + " " + T + " px · " + Math.round(j / T * 100) + " %"); await new Promise((r) => setTimeout(r, 0)); }
  const nor = new Uint8Array(T * T * 3);
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const a = i > 0 ? i - 1 : i, b = i < T - 1 ? i + 1 : i, c = j > 0 ? j - 1 : j, d = j < T - 1 ? j + 1 : j;
    const gx = (ht[j * T + b] - ht[j * T + a]) / ((b - a) * tg.dx), gz = (ht[d * T + i] - ht[c * T + i]) / ((d - c) * tg.dz), L = Math.hypot(gx, 1, gz), k = (j * T + i) * 3;
    nor[k] = Math.round((-gx / L * 0.5 + 0.5) * 255); nor[k + 1] = Math.round((gz / L * 0.5 + 0.5) * 255); nor[k + 2] = Math.round((1 / L * 0.5 + 0.5) * 255);   /* OpenGL: Grün = nach oben im Bild (−z) */
  }
  return { T: T, col: col, nor: nor };
}
function canvasOf(rgb, T) {
  const c = document.createElement("canvas"); c.width = T; c.height = T; const x = c.getContext("2d"), im = x.createImageData(T, T);
  for (let k = 0, q = 0; k < T * T; k++, q += 3) { im.data[k * 4] = rgb[q]; im.data[k * 4 + 1] = rgb[q + 1]; im.data[k * 4 + 2] = rgb[q + 2]; im.data[k * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return c;
}
function meshOf(E, n) {
  const P = S.P, g = E.g; let h = E.h, nx = g.nx, nz = g.nz;
  if (n && (nx > n || nz > n)) { const s = n / Math.max(nx, nz); const mx = Math.max(3, Math.round((nx - 1) * s) + 1), mz = Math.max(3, Math.round((nz - 1) * s) + 1); h = EN.resample(h, nx, nz, mx, mz, Float32Array); nx = mx; nz = mz; }
  const N = nx * nz, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  const dx = P.sizeX / (nx - 1), dz = P.sizeZ / (nz - 1), ox = P.exp.offset ? P.tile[0] * P.sizeX : -P.sizeX / 2, oz = P.exp.offset ? P.tile[1] * P.sizeZ : -P.sizeZ / 2, T = +P.exp.tex;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; pos[k * 3] = ox + i * dx; pos[k * 3 + 1] = h[k]; pos[k * 3 + 2] = oz + j * dz;
    uv[k * 2] = (i / (nx - 1) * (T - 1) + 0.5) / T; uv[k * 2 + 1] = (j / (nz - 1) * (T - 1) + 0.5) / T;
    const a = i > 0 ? i - 1 : i, b = i < nx - 1 ? i + 1 : i, c = j > 0 ? j - 1 : j, d = j < nz - 1 ? j + 1 : j;
    const gx = (h[j * nx + b] - h[j * nx + a]) / ((b - a) * dx), gz = (h[d * nx + i] - h[c * nx + i]) / ((d - c) * dz), L = Math.hypot(gx, 1, gz);
    nor[k * 3] = -gx / L; nor[k * 3 + 1] = 1 / L; nor[k * 3 + 2] = -gz / L;
  }
  let q = 0; for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  return { pos: pos, nor: nor, uv: uv, idx: idx, nx: nx, nz: nz };
}
const baseName = () => Store.safeName(S.P.name, "Terrain") + "_" + S.P.tile[0] + "_" + S.P.tile[1];
function infoOf(E, rg, extra) {
  return JSON.stringify(Object.assign({
    app: "Color Space Asset Creator " + AC.VERSION + " · Terrain Generator", tile: S.P.tile, sizeX_m: S.P.sizeX, sizeZ_m: S.P.sizeZ, grid: [E.g.nx, E.g.nz], spacing_m: [E.g.dx, E.g.dz],
    tile_origin_m: [S.P.tile[0] * S.P.sizeX, S.P.tile[1] * S.P.sizeZ], heightmap: { min_m: rg[0], max_m: rg[1], range_m: rg[1] - rg[0], format: "16 bit, 0 = min, 65535 = max, Zeile 0 = Norden (−Z)" },
    blender: { displace_strength: rg[1] - rg[0], displace_midlevel: -rg[0] / (rg[1] - rg[0]), plane_size_m: [S.P.sizeX, S.P.sizeZ], note: "Plane (Größe wie oben) unterteilen, Displace-Modifier: Textur = Höhenkarte (Non-Color, Extend), Koordinaten UV, Stärke und Mittelwert wie hier." },
    unity: { heightmap_resolution: E.g.nx, terrain_height_m: rg[1] - rg[0], raw: "16 bit, Windows (little endian), Flip Vertically aus" }
  }, extra || {}), null, 1);
}
async function doExport(kind) {
  if (!S.final || S.busy) { toast(T2("Moment, es wird noch gerechnet", "One moment, still computing"), true); return; }
  const P = S.P, nm = baseName();
  try {
    busyOverlay("⏳ " + T2("Export wird vorbereitet …", "Preparing export …"));
    const E = await exportHeights(), rg = rangeOf(E.h), files = [];
    const add = (name, data) => files.push({ name: name, data: data });
    if (kind === "png16" || kind === "zip") add(nm + "_height16.png", await (await EN.png(E.g.nx, E.g.nz, heights16(E.h, rg[0], rg[1]), 1, 16)).arrayBuffer());
    if (kind === "r16" || kind === "zip") add(nm + "_height.r16", heights16(E.h, rg[0], rg[1]).buffer);
    let TX = null;
    if (kind === "albedo" || kind === "normal" || kind === "glb" || kind === "zip") TX = await texturePack(E, +P.exp.tex);
    if (kind === "albedo" || kind === "zip") add(nm + "_albedo.png", await (await EN.png(TX.T, TX.T, TX.col, 3, 8)).arrayBuffer());
    if (kind === "normal" || kind === "zip") add(nm + "_normal.png", await (await EN.png(TX.T, TX.T, TX.nor, 3, 8)).arrayBuffer());
    if (kind === "glb" || kind === "zip") {
      busyOverlay("⏳ GLB …"); await new Promise((r) => setTimeout(r, 0));
      const n = P.exp.mesh === "work" ? Math.max(S.grid.nx, S.grid.nz) : Math.min(MESHMAX, +P.exp.mesh);
      const m = meshOf(P.exp.mesh === "work" ? { g: S.grid, h: S.final } : E, n);
      const buf = await buildGLB([{ name: "Terrain", mesh: { pos: m.pos, nor: m.nor, idx: m.idx, uv: m.uv }, rough: 0.95, tex: { map: canvasOf(TX.col, TX.T), wrap: "clamp" } }], { name: nm, version: AC.VERSION });
      add(nm + ".glb", buf);
    }
    if (kind === "zip") add(nm + "_info.json", infoOf(E, rg));
    busyOverlay(null);
    if (kind === "zip") { const z = Store.zip(files); Store.download(nm + ".zip", z, "application/zip"); toast(T2("Exportiert", "Exported") + " · " + nm + ".zip · " + (z.size / 1048576).toFixed(1) + " MB"); }
    else { const f = files[0]; Store.download(f.name, f.data, kind === "glb" ? "model/gltf-binary" : "application/octet-stream"); toast(T2("Exportiert", "Exported") + " · " + f.name); }
    S.lastExport = files.map((f) => f.name);
  } catch (e) { busyOverlay(null); console.error(e); toast(String(e.message || e), true); }
}

/* ---------- Projekt-Datei (ZIP: project.json + Raster) ---------- */
async function saveProjectFile() {
  await saveRasters(); saveProject();
  const files = [{ name: "project.json", data: JSON.stringify({ format: "colorspace-terrain-project", v: 1, app: "Asset Creator " + AC.VERSION, project: S.P }, null, 1) }];
  try { const keys = await DB.keys(""); for (const k of keys) { const o = await DB.get(k); const meta = Object.assign({}, o); delete meta.data; delete meta.h; delete meta.n; delete meta.s; delete meta.w; delete meta.e; files.push({ name: "r/" + encodeURIComponent(k) + ".json", data: JSON.stringify(Object.assign(meta, { w: o.w, h: typeof o.h === "number" ? o.h : undefined })) }); ["data", "h", "n", "s", "w", "e"].forEach((f) => { if (o[f] instanceof ArrayBuffer) files.push({ name: "r/" + encodeURIComponent(k) + "." + f + ".bin", data: o[f] }); }); } } catch (e) { /* leer */ }
  Store.download(Store.safeName(S.P.name, "Terrain") + ".acterrain.zip", Store.zip(files), "application/zip");
  if (S) { S.changed = false; toast(T2("Projekt gespeichert", "Project saved")); }
}
function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), out = {}; let p = 0;
  while (p + 30 <= u8.length && dv.getUint32(p, true) === 0x04034b50) {
    const n = dv.getUint16(p + 26, true), x = dv.getUint16(p + 28, true), size = dv.getUint32(p + 18, true), method = dv.getUint16(p + 8, true), name = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + n)), s = p + 30 + n + x;
    if (method !== 0) throw new Error("zip");
    out[name] = buf.slice(s, s + size); p = s + size;
  }
  return out;
}
async function loadProjectFile(f) {
  try {
    const files = unzip(await f.arrayBuffer()), pj = JSON.parse(new TextDecoder().decode(files["project.json"]));
    if (!pj || pj.format !== "colorspace-terrain-project") throw new Error("format");
    await DB.clear();
    for (const name in files) {
      const m = /^r\/(.+)\.json$/.exec(name); if (!m) continue;
      const k = decodeURIComponent(m[1]), meta = JSON.parse(new TextDecoder().decode(files[name])), o = Object.assign({}, meta);
      ["data", "h", "n", "s", "w", "e"].forEach((fd) => { const b = files["r/" + m[1] + "." + fd + ".bin"]; if (b) o[fd] = b; });
      if (o.w && typeof o.w !== "number" && meta.w) o.w = o.w; await DB.put(k, o);
    }
    S.P = Object.assign(defProject(), pj.project);
    await restart();
    toast(T2("Projekt geladen", "Project loaded"));
  } catch (e) { console.error(e); toast(T2("Datei konnte nicht gelesen werden", "File could not be read"), true); }
}
async function restart() {
  S.changed = false;
  S.grid = gridFor(S.P); S.cache = new Map(); S.hasView = false; S.undo = []; S.redo = []; S.final = null; S.steps = []; S.lastJ = snapJ();
  S.root.querySelector("#tg-name").value = S.P.name || "";
  S.view.setWater(S.P.water.on, S.P.water.level); S.view.setWire(S.P.wire);
  await loadTileRasters(); await loadNeighbors(); updUndo(); render(); evaluate();
}

/* ---------- Toast, Tasten ---------- */
let toastT = 0;
function toast(msg, err) { if (!S) return; const el = S.root.querySelector("#tg-toast"); el.textContent = msg; el.className = "ac-toast on" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => { el.className = "ac-toast"; }, 2400); }
function onKey(e) {
  if (!S) return; const tg = e.target, tag = tg && tg.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && /^(text|number)$/.test(tg.type))) return;
  const k = e.key.toLowerCase(), B = S.P.brush;
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); history(e.shiftKey ? 1 : -1); }
  else if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); history(1); }
  else if (k === "f" && !e.ctrlKey && !e.metaKey) S.view.fit();
  else if (k === "escape" && B.tool) { B.tool = null; render(); S.view.setRing(null); }
  else if (k === "[" || k === "]") { B.r = clamp(B.r * (k === "]" ? 1.15 : 1 / 1.15), 0.25, Math.max(8, Math.max(S.P.sizeX, S.P.sizeZ) / 2)); if (S.hover) S.view.setRing(S.hover, B.r); render(); }
}
function onClick(e) {
  const P = S.P, q = (sel) => e.target.closest(sel);
  let b;
  if ((b = q("[data-tgact]"))) { const a = b.dataset.tgact; if (a === "back") S.api.back(); else if (a === "undo") history(-1); else if (a === "redo") history(1); else if (a === "fit") S.view.fit(); else if (a === "export") { P.tab = "exp"; render(); } return; }
  if ((b = q("[data-ttab]"))) { P.tab = b.dataset.ttab; if ((P.tab === "geo" && P.brush.tool === "textur") || (P.tab === "tex" && P.brush.tool && P.brush.tool !== "textur")) P.brush.tool = null; render(); saveProjectSoon(); return; }
  if ((b = q("[data-tool]"))) { P.brush.tool = b.dataset.tool || null; if (P.brush.tool === "textur" && !P.sel.tex && P.tlayers.length) P.sel.tex = P.tlayers[P.tlayers.length - 1].id; render(); if (!P.brush.tool) S.view.setRing(null); return; }
  if ((b = q("[data-leye]"))) { const L = P.layers.find((x) => x.id === b.dataset.leye); L.on = !L.on; commitJ(); render(); evalSoon(0); return; }
  if ((b = q("[data-lsel]"))) { P.sel.geo = b.dataset.lsel; render(); return; }
  if ((b = q("[data-lact]"))) { layerAct(b.dataset.lact); return; }
  if ((b = q("[data-teye]"))) { const T = P.tlayers.find((x) => x.id === b.dataset.teye); T.on = !T.on; commitJ(); render(); recolor(); return; }
  if ((b = q("[data-tsel]"))) { P.sel.tex = b.dataset.tsel; render(); return; }
  if ((b = q("[data-tact]"))) { texAct(b.dataset.tact); return; }
  if ((b = q("[data-tile]"))) { openTile(b.dataset.tile.split(",").map(Number)); return; }
  if ((b = q("[data-xact]"))) { doExport(b.dataset.xact); return; }
  if ((b = q("[data-pact]"))) {
    const a = b.dataset.pact;
    if (a === "save") saveProjectFile(); else if (a === "load") S.root.querySelector("#tg-file").click();
    else if (a === "new") { if (!window.confirm || true) { DB.clear().catch(() => {}).then(() => { S.P = defProject(); saveProject(); restart(); toast(T2("Neues Projekt", "New project")); }); } }
  }
}

/* ---------- Einhängen ---------- */
export function mount(host, api) {
  unmount();
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  host.innerHTML = '<div class="ace" style="height:100%"><header class="ac-top"><button type="button" class="acb gh" data-tgact="back">← <span>' + T2("Menü", "Menu") + '</span></button>' +
    '<div class="ac-title"><div class="acm-ico">' + (api.icon || "") + '</div><span>Terrain Generator <small>Asset Creator v' + AC.VERSION + '</small></span></div><div style="display:flex;gap:8px"><button type="button" class="acb" data-pact="save" title="' + T2("Projekt als Datei speichern (.acterrain.zip)", "Save the project as a file (.acterrain.zip)") + '">💾 ' + T2("Speichern", "Save") + '</button><button type="button" class="acb" data-pact="load" title="' + T2("Projektdatei laden", "Load a project file") + '">📂 ' + T2("Laden", "Load") + '</button><button type="button" class="acb pri" data-tgact="export">⬇ ' + T2("Exportieren", "Export") + '</button></div></header>' +
    '<div class="ac-main"><aside class="ac-side"><div class="acp"><input type="text" id="tg-name" maxlength="60" placeholder="' + T2("Name des Geländes", "Terrain name") + '"><button type="button" class="acb" data-tgact="undo" id="tg-undo" title="Ctrl+Z">↶ ' + T2("Zurück", "Undo") + '</button><button type="button" class="acb" data-tgact="redo" id="tg-redo" title="Ctrl+Y">↷ ' + T2("Vor", "Redo") + '</button></div>' +
    '<div class="tg-tabs" role="tablist"><button type="button" data-ttab="geo">⛰ ' + T2("Gelände", "Terrain") + '</button><button type="button" data-ttab="tex">🎨 ' + T2("Texturen", "Textures") + '</button><button type="button" data-ttab="tile">▦ ' + T2("Kachel", "Tile") + '</button><button type="button" data-ttab="exp">⬇ ' + T2("Export", "Export") + '</button></div>' +
    '<div id="tg-panel"></div><input type="file" id="tg-file" accept=".zip,application/zip" hidden></aside><section class="ac-view"><div class="ac-cv" id="tg-cv"></div><div class="ac-tools"><button type="button" class="acb" data-tgact="fit">⌖ ' + T2("Ansicht", "View") + ' (F)</button></div>' +
    '<div class="ac-stat" id="tg-stat"></div><div class="ac-hint" id="tg-hint"></div><div class="ac-toast" id="tg-toast"></div></section></div></div>';
  const view = createTerrainView(host.querySelector("#tg-cv"));
  S = { host: host, root: host, api: api, style: st, view: view, P: loadProject(), R: new Map(), V: new Map(), cache: new Map(), dirty: new Set(), undo: [], redo: [], gen: 0, busy: false, steps: [], nEdges: {} };
  view.onStroke = (ph, hit, ev) => { if (ph === "start") strokeStart(hit, ev); else if (ph === "move") strokeMove(hit); else strokeEnd(); };
  view.onHover = (hit) => { S.hover = hit; if (S.P.brush.tool && (S.P.tab === "geo" || S.P.tab === "tex")) S.view.setRing(hit, S.P.brush.r); else S.view.setRing(null); };
  host.addEventListener("click", onClick);
  host.addEventListener("input", (e) => { if (e.target.id === "tg-name") { S.P.name = e.target.value; S.changed = true; return; } onField(e.target, false); });
  host.addEventListener("change", (e) => { if (e.target.id === "tg-file") { if (e.target.files[0]) loadProjectFile(e.target.files[0]); e.target.value = ""; return; } onField(e.target, true); });
  window.addEventListener("keydown", onKey);
  DB.clear().catch(() => {}).then(() => { if (S) restart(); });   /* Reste einer alten Sitzung weg */
}
/* Verlassen (seit v0.19): Rechnungen abbrechen, Ansicht samt Grafikspeicher freigeben, Sitzungsdaten löschen */
export function unmount() {
  if (!S) return;
  clearTimeout(saveRT); clearTimeout(projT); clearTimeout(evalT); clearTimeout(edgeT); clearTimeout(recT); clearTimeout(toastT);
  S.gen++;
  window.removeEventListener("keydown", onKey);
  S.view.dispose(); if (S.style.parentNode) S.style.parentNode.removeChild(S.style);
  S.host.innerHTML = ""; S.R.clear(); S.cache.clear(); S.undo = []; S.redo = []; S = null; ZERO = null;
  EN.freeCaches();
  DB.clear().catch(() => {}).then(() => { if (!S && DB.db) { DB.db.close(); DB.db = null; } });
  try { localStorage.removeItem(KEY); } catch (e) { /* leer */ }
}
export function isDirty() { return !!(S && S.changed); }
export function saveFile() { return S ? saveProjectFile() : Promise.resolve(); }
export function _debug() { return S; }
export const _api = { setLayers: (arr) => { S.P.layers = arr.map((q) => { const L = newLayer(q.type, q.seed); Object.assign(L.p, q.p || {}); if (q.blend) L.blend = q.blend; return L; }); S.P.sel.geo = S.P.layers[S.P.layers.length - 1].id; commitJ(); render(); return evaluate(); }, busy: () => S.busy, evaluate: () => evaluate(), exportHeights: () => exportHeights(), doExport: (k) => doExport(k), openTile: (t) => openTile(t), dab: (hit) => dab(hit), strokeStart: (h, e) => strokeStart(h, e || {}), strokeMove: (h) => strokeMove(h), strokeEnd: () => strokeEnd(), render: () => render(), history: (d) => history(d) };
