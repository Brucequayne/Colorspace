// ===== importui.js · Editor: Gelände-Import aus Höhenkarte + Biome-Maske (seit v0.19) =====
// Wird in editor.js an Editor.prototype gehängt (Reiter „Datei“). Ablauf: Höhenkarte wählen (16-Bit-PNG), optional Biome-Maske, Regler, Vorschau, „Auf Map anwenden“.
// Rechnen und Zeichnen der Vorschau passieren in terrainimport.js.
import { PR, clamp, fmt, esc } from "ef/core.js";
import { LAYERS, rasterFuer, MAP_MAX } from "ef/terrain.js";
import { pngLesen, meerFinden, vorbereiten, rechnen, vorschau } from "ef/terrainimport.js";
import { autosave } from "ef/sceneio.js";
import { RASTER, ERSTE, KACHEL } from "ef/welt.js";

const tt = (de, en) => (PR.lang === "en" ? en : de);
const COLS = LAYERS.map((l) => [parseInt(l.c.slice(1, 3), 16), parseInt(l.c.slice(3, 5), 16), parseInt(l.c.slice(5, 7), 16)]);
const num = (v, d) => String(+(+v).toFixed(d == null ? 1 : d)).replace(".", ",");
const EDGES = [["N", "N"], ["O", "E"], ["S", "S"], ["W", "W"]];

export const ImportUI = {
  impState() { return this.imp || (this.imp = { hm: null, bm: null, hn: "", bn: "", sea: null, P: null, R: null, busy: "", err: "", o: { mpp: 4, peak: 3000, tree: 1900, snow: 2600, band: 2000, seaV: null, edge: [1, 1, 1, 1] }, slot: [2, 2] }); },
  impUI() {
    const I = this.impState(), o = I.o, n = (k, lab, v, unit) => '<label class="ef-row"><span>' + lab + '</span><input type="text" inputmode="decimal" data-impn="' + k + '" value="' + String(v).replace(".", ",") + '"' + (I.hm ? "" : " disabled") + '></label>';
    let info = "";
    if (I.busy) info = I.busy;
    else if (I.err) info = I.err;
    else if (I.hm) {
      const s = I.sea, R = I.R;
      info = esc(I.hn) + " · " + I.hm.w + " × " + I.hm.h + " px" + (I.bm ? " · " + esc(I.bn) + " (" + I.bm.w + " px)" : " · " + tt("ohne Biome-Maske", "no biome mask")) + "<br>" +
        (s.found ? tt("Meer erkannt: Wert ", "Sea found: value ") + s.sea + " (" + num(s.share * 100) + " % " + tt("der Fläche", "of the area") + ")" : tt("Kein flaches Meer gefunden, kleinster Wert wird Meeresspiegel: ", "No flat sea found, lowest value is sea level: ") + s.sea) +
        (R ? "<br>" + tt("Gelände: ", "Terrain: ") + num(R.size / 1000, 3) + " km · " + tt("Raster ", "grid ") + num(R.cell, 0) + " m (" + R.res + " × " + R.res + ")" : "");
    }
    return "<h4>" + tt("Gelände-Import (Tile)", "Terrain import (tile)") + '</h4><p class="ef-dim">' + tt(
      "Höhenkarte (16-Bit-PNG) und Biome-Maske laden. Das Meer wird als größte flache Fläche erkannt und auf 0 m gesetzt, der höchste Punkt wird auf die eingestellte Höhe gestreckt. Das Anwenden ersetzt die ganze Map.",
      "Load a height map (16-bit PNG) and a biome mask. The sea is found as the largest flat area and set to 0 m; the highest point is stretched to the chosen height. Applying replaces the whole map.") + "</p>" +
      '<div class="ef-btns ef-col"><button data-imp="hm">' + tt("Höhenkarte wählen …", "Choose height map …") + '</button><button data-imp="bm"' + (I.hm ? "" : " disabled") + ">" + tt("Biome-Maske wählen …", "Choose biome mask …") + "</button></div>" +
      '<p class="ef-dim" id="ef-imp-info">' + info + "</p>" +
      n("mpp", tt("Meter pro Pixel (Höhenkarte)", "Metres per pixel (height map)"), o.mpp) + n("seaV", tt("Meeres-Wert (automatisch)", "Sea value (automatic)"), o.seaV == null ? (I.sea ? I.sea.sea : "") : o.seaV) +
      n("peak", tt("Höchster Punkt (m, max. 3000)", "Highest point (m, max 3000)"), o.peak) + n("tree", tt("Baumgrenze (m)", "Tree line (m)"), o.tree) + n("snow", tt("Schneegrenze (m)", "Snow line (m)"), o.snow) + n("band", tt("Küstenrand an Meer-Kanten (m)", "Coast band at sea edges (m)"), o.band) +
      '<p class="ef-dim">' + tt("Kanten: Meer = Land läuft dort mit unregelmäßigem Rand ins Meer aus, Land = bleibt abgeschnitten.", "Edges: Sea = land fades out into the sea with an irregular coast, Land = stays cut off.") + '</p><div class="ef-groups">' +
      EDGES.map((e, i) => '<button data-imp="edge" data-v="' + i + '" aria-pressed="' + !!o.edge[i] + '">' + tt(e[0], e[1]) + ": " + (o.edge[i] ? tt("Meer", "Sea") : tt("Land", "Land")) + "</button>").join("") + "</div>" +
      '<p class="ef-dim">' + tt("Ziel-Kachel in der Welt (8 × 8, je 24,576 km, ● = belegt, · = Meer):", "Target tile in the world (8 x 8, 24.576 km each, ● = used, · = sea):") + '</p><div style="display:grid;grid-template-columns:repeat(' + RASTER + ',1fr);gap:3px;max-width:240px">' + this.impSlots() + "</div>" +
      '<div class="ef-btns"><button data-imp="jump">' + tt("📷 Kamera zur gewählten Kachel", "📷 Camera to selected tile") + "</button></div>" +
      '<canvas id="ef-imp-cv" width="240" height="240" style="width:100%;max-width:240px;margin-top:10px;border:1px solid #3A3D42;image-rendering:pixelated' + (I.R ? "" : ";display:none") + '"></canvas>' +
      '<div class="ef-btns ef-col"><button data-imp="go" class="ef-pri"' + (I.R ? "" : " disabled") + ">" + (this.world.tiled ? tt("In Kachel einsetzen", "Put into tile") : tt("Als Kachel-Welt anlegen (ersetzt alles)", "Create tile world (replaces everything)")) + "</button>" + (this.world.tiled && this.world.terrain.tile(I.slot[0], I.slot[1]) ? '<button data-imp="clear">' + tt("Gewählte Kachel leeren (Meer)", "Empty selected tile (sea)") + "</button>" : "") + "</div>";
  },
  impSlots() {
    const I = this.impState(), W = this.world.tiled ? this.world.terrain : null; let h = "";
    for (let j = ERSTE; j < ERSTE + RASTER; j++) for (let i = ERSTE; i < ERSTE + RASTER; i++) h += '<button data-imp="slot" data-v="' + i + "," + j + '" aria-pressed="' + (I.slot[0] === i && I.slot[1] === j) + '" title="' + (i - ERSTE + 1) + "/" + (j - ERSTE + 1) + '" style="padding:6px 0">' + (W && W.tile(i, j) ? "●" : "·") + "</button>";
    return h;
  },
  /* v0.23.1: Editor-Kamera über die gewählte Kachel (Mitte, ganze Kachel im Bild) */
  impJump() {
    const I = this.impState(), i = I.slot[0], j = I.slot[1], c = this.cam, h = 2;
    c.x = (i - h) * KACHEL; c.z = (j - h) * KACHEL; c.dist = 26000; c.pitch = Math.max(c.pitch || 0, 1.05);
  },
  impShow() { const I = this.imp; if (!I || !I.R) return; const cv = this.root.querySelector("#ef-imp-cv"); if (cv) vorschau(cv, I.P, I.R, I.ro, COLS); },
  impClick(b) {
    const I = this.impState(), a = b.getAttribute("data-imp");
    if (a === "hm") this.root.querySelector("#ef-imp-h").click();
    else if (a === "bm") this.root.querySelector("#ef-imp-b").click();
    else if (a === "edge") { const i = +b.getAttribute("data-v"); I.o.edge[i] = I.o.edge[i] ? 0 : 1; this.impCalc(); this.panel(); }
    else if (a === "slot") { I.slot = b.getAttribute("data-v").split(",").map(Number); this.panel(); }
    else if (a === "jump") this.impJump();
    else if (a === "clear") this.impClear();
    else if (a === "go") this.impApply();
  },
  /* Datei gewählt (change am versteckten Feld) */
  impFile(inp, which) {
    const f = inp.files[0]; inp.value = ""; if (!f) return; const I = this.impState(); I.err = ""; I.busy = tt("Lese ", "Reading ") + f.name + " …"; this.panel();
    f.arrayBuffer().then((buf) => pngLesen(buf)).then((img) => {
      if (which === "h") { I.hm = img; I.hn = f.name; I.sea = meerFinden(img); I.o.seaV = null; I.o.mpp = I.o.mpp || 4; }
      else { I.bm = img; I.bn = f.name; }
      return this.impPrep();
    }).catch((e) => { I.busy = ""; I.err = tt("Datei nicht lesbar (Graustufen-PNG nötig): ", "Cannot read file (grayscale PNG needed): ") + (e && e.message || e); this.panel(); });
  },
  /* Stufe 2: auf das Spielraster herunterrechnen (dauert bei 6145 × 6145 etwa eine Sekunde) */
  impPrep() {
    const I = this.impState(); if (!I.hm) { I.busy = ""; this.panel(); return Promise.resolve(); }
    const size = (I.hm.w - 1) * I.o.mpp;
    if (size > MAP_MAX + 1) { I.busy = ""; I.R = null; I.err = tt("Zu groß: ", "Too large: ") + num(size / 1000, 3) + " km (" + tt("höchstens ", "at most ") + num(MAP_MAX / 1000, 3) + " km). " + tt("Meter pro Pixel prüfen.", "Check metres per pixel."); this.panel(); return Promise.resolve(); }
    const R = rasterFuer(size, true), sea = I.o.seaV == null ? I.sea.sea : I.o.seaV; I.busy = tt("Rechne Gelände ", "Computing terrain ") + R.res + " × " + R.res + " …"; this.panel();
    return new Promise((res) => setTimeout(() => { try { I.P = vorbereiten(I.hm, I.bm, R.res, sea); I.g = R; I.sea2 = sea; I.err = ""; } catch (e) { I.err = String(e && e.message || e); } I.busy = ""; this.impCalc(); this.panel(); res(); }, 30));
  },
  /* Stufe 3: Meter, Küstenrand, Bodenarten (schnell) */
  impCalc() {
    const I = this.impState(); if (!I.P) return; const o = I.o, g = I.g;
    const ro = { sea: I.sea2, max: I.P.mx, peak: clamp(+o.peak || 3000, 50, 3000), cell: g.cell, size: g.size, tree: +o.tree, snow: +o.snow, band: +o.band, edge: o.edge };
    I.ro = ro; I.R = Object.assign({ size: g.size, res: g.res, cell: g.cell }, rechnen(I.P, ro));
  },
  impNum(k, txt) {
    const I = this.impState(), v = parseFloat(String(txt).replace(",", ".")); if (!(v === v)) { this.panel(); return; }
    const o = I.o;
    if (k === "mpp") { o.mpp = clamp(v, 0.5, 64); this.impPrep(); return; }
    if (k === "seaV") { o.seaV = clamp(Math.round(v), 0, 65535); this.impPrep(); return; }
    if (k === "peak") o.peak = clamp(v, 50, 3000); else if (k === "tree") o.tree = clamp(v, 0, 3000); else if (k === "snow") o.snow = clamp(v, 0, 3000); else if (k === "band") o.band = clamp(v, 100, 8000);
    this.impCalc(); this.panel();
  },
  impClear() {
    const I = this.impState(), w = this.world; if (!w.tiled) return; const T = w.terrain.tile(I.slot[0], I.slot[1]); if (!T) return;
    if (!confirm(tt("Diese Kachel zu Meer machen?", "Turn this tile into sea?"))) return;
    this.push(); w.terrain.entferne(I.slot[0], I.slot[1]); w.rebuildAll(); this.panel(); autosave(w);
  },
  impApply() {
    const I = this.impState(), R = I.R; if (!R) return; const w = this.world, sl = I.slot;
    if (w.tiled) { if (w.terrain.tile(sl[0], sl[1]) && !confirm(tt("Diese Kachel wird ersetzt. Fortfahren?", "This tile will be replaced. Continue?"))) return; }
    else if (!confirm(tt("Das legt eine neue Kachel-Welt an und ersetzt die ganze Map (Gelände, Straßen, Häuser, Flughäfen, Pflanzen). Fortfahren?", "This creates a new tile world and replaces the whole map (terrain, roads, houses, airports, plants). Continue?"))) return;
    this.push();
    if (!w.tiled) { w.blank(1440); w.toTiled(); w.name = I.hn ? I.hn.replace(/\.png$/i, "") : "Import"; w.env.wOn = true; w.env.wY = 0; }
    const W = w.terrain, T = W.setze(sl[0], sl[1], R.size, R.res); T.h.set(R.h); T.paint.set(R.paint);
    W.naehte(T); w.setEnv(); w.rebuildAll(); w.veg.proc.setOn(true); this.selNone(); this.rebuildHandles();
    const c = W.centre(sl[0], sl[1]); this.cam.x = c[0]; this.cam.z = c[1]; this.cam.dist = clamp(R.size * 0.6, 200, 30000); this.panel(); autosave(w);
    this.app.toast(fmt(tt("Kachel {i}/{j} gesetzt: {s} km, Raster {c} m.", "Tile {i}/{j} set: {s} km, grid {c} m."), { i: sl[0] + 1, j: sl[1] + 1, s: num(R.size / 1000, 2), c: num(R.cell, 0) }));
  }
};
