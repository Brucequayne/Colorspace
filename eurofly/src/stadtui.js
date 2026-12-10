// ===== stadtui.js · Editor-Werkzeuge INFRASTRUKTUR (kosmetische Straßen) und STADTFLÄCHE (graue Fläche) (seit v0.17) =====
// Wird in editor.js an Editor.prototype gehängt. Bedienung wie beim Flughafen-Werkzeug: Punkte setzen, Klick auf den ersten Punkt /
// Enter / Rechtsklick schließt, Punkte der Auswahl lassen sich ziehen. Alles hier ist rein optisch (siehe stadt.js).
import * as THREE from "three";
import { t, addTexts, L2, esc, fmt } from "ef/core.js";
import { autosave } from "ef/sceneio.js";
import { inPoly } from "ef/airport.js";
import { SHADES } from "ef/stadt.js";

addTexts({
  tInfra: L2("INFRASTRUKTUR", "INFRASTRUCTURE"), tCity: L2("STADTFLÄCHE", "CITY AREA"),
  inHelp: L2("Kosmetische Straßen für Städte – keine Kollision, keine Verbindung zu Pisten oder Lotsen. „Neu zeichnen“ wählen und Punkte setzen. Einzelne Straße: Enter, Rechtsklick oder Klick auf den letzten Punkt beendet, danach geht es mit der nächsten weiter (Esc hört auf). Raster und Voronoi füllen das gezeichnete Gebiet (Klick auf den ersten Punkt, Enter oder Rechtsklick schließt es). Die Regler ändern die Auswahl sofort; Punkte der Auswahl lassen sich ziehen.", "Cosmetic streets for cities – no collision, no link to runways or ATC. Choose “Draw new” and place points. Single street: Enter, right click or a click on the last point finishes it, then the next one starts (Esc stops). Grid and Voronoi fill the drawn area (click the first point, Enter or right click closes it). The sliders change the selection at once; points of the selection can be dragged."),
  inMode_line: L2("Einzelne Straße", "Single street"), inMode_grid: L2("Raster", "Grid"), inMode_vor: L2("Voronoi", "Voronoi"),
  inNew: L2("+ Neu zeichnen", "+ Draw new"), inNewOn: L2("Zeichnen … (Esc beendet)", "Drawing … (Esc stops)"),
  inHintLine: L2("{n} Punkte. Enter, Rechtsklick oder Klick auf den letzten Punkt beendet die Straße, Rücktaste löscht den letzten Punkt.", "{n} points. Enter, right click or a click on the last point ends the street, Backspace removes the last point."),
  inHintPoly: L2("{n} Punkte. Klick auf den ersten Punkt, Enter oder Rechtsklick schließt das Gebiet, Rücktaste löscht den letzten Punkt.", "{n} points. Click the first point, Enter or right click closes the area, Backspace removes the last point."),
  inW: L2("Straßenbreite", "Street width"), inRound: L2("Kurven abrunden", "Round the corners"), inCellG: L2("Blockgröße", "Block size"), inCellV: L2("Zellgröße", "Cell size"),
  inAng: L2("Drehung", "Rotation"), inJit: L2("Unregelmäßigkeit", "Irregularity"), inEdge: L2("Rand ebenfalls als Straße", "Border as a street too"), inSeed: L2("Neu würfeln", "Re-roll"),
  inList: L2("Straßen und Muster", "Streets and patterns"), inNone: L2("Noch nichts gezeichnet.", "Nothing drawn yet."), inSel: L2("Auswahl", "Selection"), inDel: L2("Auswahl löschen (Entf)", "Delete selection (Del)"),
  stk_line: L2("Straße", "Street"), stk_grid: L2("Raster", "Grid"), stk_vor: L2("Voronoi", "Voronoi"),
  ciHelp: L2("Legt eine graue Fläche über das Gelände – für Stadtgebiete, ohne das Gelände feiner zu machen. Rein optisch: keine Kollision, keine Wirkung auf Lotsen oder Straßen. Echte Straßen, Pisten und Objekte zeichnen sich immer darüber. „Neue Fläche“ wählen und Punkte setzen (Klick auf den ersten Punkt, Enter oder Rechtsklick schließt). Klick in eine Fläche wählt sie, ihre Punkte lassen sich ziehen.", "Lays a grey surface over the terrain – for urban areas, without making the terrain finer. Purely visual: no collision, no effect on ATC or roads. Real roads, runways and objects always draw on top. Choose “New area” and place points (click the first point, Enter or right click closes). A click inside an area selects it, its points can be dragged."),
  ciNew: L2("+ Neue Fläche", "+ New area"), ciNewOn: L2("Fläche zeichnen … (Esc bricht ab)", "Drawing area … (Esc cancels)"),
  ciList: L2("Flächen", "Areas"), ciArea: L2("Fläche", "Area"), ciShade: L2("Farbton", "Shade"), ciDel: L2("Fläche löschen (Entf)", "Delete area (Del)"), ciNone: L2("Noch keine Fläche. „Neue Fläche“ wählen.", "No area yet. Choose “New area”."),
  sh_0: L2("Asphalt", "Asphalt"), sh_1: L2("Hell", "Light"), sh_2: L2("Dunkel", "Dark")
});

const KIND = ["line", "grid", "vor"];
const rid = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const sl = (k, lab, min, max, step, v, unit) => '<label class="ef-row"><span>' + lab + ' <em id="pv-' + k + '">' + v + (unit || "") + '</em></span><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" data-u="' + (unit || "") + '"></label>';
const chk = (k, lab, v) => '<label class="ef-chk"><input type="checkbox" data-k="' + k + '"' + (v ? " checked" : "") + "> " + lab + "</label>";

export const StadtUI = {
  stInit() {
    this.stNew = null; this.stDraw = null; this.stDrag = null; this.isel = -1; this.csel = -1;
    this.stD = { mode: "line", w: 8, round: true, cg: 120, cv: 200, ang: 0, jit: 0.35, seed: 1, edge: false, shade: 0 };
    this.stG = new THREE.Group(); this.eng.scene.add(this.stG);
    this.stPv = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xFFD34A, depthTest: false, transparent: true }));
    this.stPv.renderOrder = 15; this.stPv.frustumCulled = false; this.stPv.visible = false; this.eng.scene.add(this.stPv);
  },
  stDispose() { this.stClear(); this.eng.scene.remove(this.stG); this.eng.scene.remove(this.stPv); this.stPv.geometry.dispose(); },
  stOn() { return this.s.tool === "infra" || this.s.tool === "city"; },
  stSets() { return this.world.stadt.sets; },
  stCurSet() { const S = this.world.stadt.sets; return this.s.tool === "infra" && S[this.isel] ? S[this.isel] : null; },
  stCurArea() { const A = this.world.stadt.areas; return this.s.tool === "city" && A[this.csel] ? A[this.csel] : null; },
  stPts() { const s = this.stCurSet(), a = this.stCurArea(); return a ? a.poly : s ? (s.kind === "line" ? s.pts : s.poly) : null; },
  stReset() { this.stNew = null; this.stDraw = null; this.stDrag = null; if (this.stPv) this.stPv.visible = false; },
  stAfter() { this.stReset(); const S = this.world.stadt; this.isel = Math.min(this.isel, S.sets.length - 1); this.csel = Math.min(this.csel, S.areas.length - 1); },

  // ---------- Oberfläche ----------
  stPanel() {
    const S = this.world.stadt, D = this.stD;
    if (this.s.tool === "city") {
      const a = this.stCurArea(); let h = "<h3>" + t("tCity") + '</h3><p class="ef-dim">' + t("ciHelp") + '</p><div class="ef-btns"><button data-st="new"' + (this.stNew ? ' class="ef-pri"' : "") + ">" + t(this.stNew ? "ciNewOn" : "ciNew") + "</button></div>";
      if (this.stNew) h += '<p class="ef-dim">' + fmt(t("inHintPoly"), { n: (this.stDraw || []).length }) + "</p>";
      h += '<div class="ef-row"><span>' + t("ciShade") + '</span></div><div class="ef-seg">' + SHADES.map((c, i) => '<button data-st="shade" data-v="' + i + '" aria-pressed="' + ((a ? a.c : D.shade) === i) + '">' + t("sh_" + i) + "</button>").join("") + "</div>";
      if (!S.areas.length && !this.stNew) h += '<p class="ef-dim">' + t("ciNone") + "</p>";
      if (S.areas.length) h += '<div class="ef-row"><span>' + t("ciList") + '</span></div><div class="ef-groups">' + S.areas.map((x, k) => '<button data-st="sel" data-i="' + k + '" aria-pressed="' + (k === this.csel) + '">' + t("ciArea") + " " + (k + 1) + "</button>").join("") + "</div>";
      if (a) h += '<div class="ef-btns"><button data-st="del">' + t("ciDel") + "</button></div>";
      return h;
    }
    const cur = this.stCurSet(), kind = cur ? cur.kind : D.mode;
    let h = "<h3>" + t("tInfra") + '</h3><p class="ef-dim">' + t("inHelp") + '</p><div class="ef-seg">' + KIND.map((k) => '<button data-st="mode" data-v="' + k + '" aria-pressed="' + (kind === k) + '">' + t("inMode_" + k) + "</button>").join("") + "</div>" +
      '<div class="ef-btns"><button data-st="new"' + (this.stNew ? ' class="ef-pri"' : "") + ">" + t(this.stNew ? "inNewOn" : "inNew") + "</button></div>";
    if (this.stNew) h += '<p class="ef-dim">' + fmt(t(this.stNew === "line" ? "inHintLine" : "inHintPoly"), { n: (this.stDraw || []).length }) + "</p>";
    const P = cur || { w: D.w, round: D.round, cell: kind === "grid" ? D.cg : D.cv, ang: D.ang, jit: D.jit, edge: D.edge };
    h += '<div class="ef-box">' + (cur ? "<b>" + t("inSel") + ": " + t("stk_" + cur.kind) + " " + (this.isel + 1) + "</b>" : "") + sl("st_w", t("inW"), 3, 30, 1, P.w, " m");
    if (kind === "line") h += chk("st_round", t("inRound"), P.round);
    else {
      h += sl("st_cell", t(kind === "grid" ? "inCellG" : "inCellV"), kind === "grid" ? 30 : 40, kind === "grid" ? 500 : 800, 5, Math.round(P.cell), " m");
      if (kind === "grid") h += sl("st_ang", t("inAng"), 0, 90, 1, Math.round(P.ang || 0), "°");
      h += sl("st_jit", t("inJit"), 0, 100, 1, Math.round((P.jit || 0) * 100), " %") + chk("st_edge", t("inEdge"), P.edge) + '<div class="ef-btns"><button data-st="seed">' + t("inSeed") + "</button></div>";
    }
    h += "</div>";
    if (!S.sets.length && !this.stNew) h += '<p class="ef-dim">' + t("inNone") + "</p>";
    if (S.sets.length) h += '<div class="ef-row"><span>' + t("inList") + '</span></div><div class="ef-groups">' + S.sets.map((x, k) => '<button data-st="sel" data-i="' + k + '" aria-pressed="' + (k === this.isel) + '">' + t("stk_" + x.kind) + " " + (k + 1) + "</button>").join("") + "</div>";
    if (cur) h += '<div class="ef-btns"><button data-st="del">' + t("inDel") + "</button></div>";
    return h;
  },
  stClick(a, b) {
    const w = this.world, S = w.stadt, city = this.s.tool === "city";
    if (a === "new") { if (this.stNew) { this.stReset(); } else { this.stNew = city ? "area" : this.stD.mode; this.stDraw = []; if (city) this.csel = -1; else this.isel = -1; } this.panel(); return; }
    if (a === "mode") { this.stD.mode = b.getAttribute("data-v"); this.isel = -1; if (this.stNew) { this.stNew = this.stD.mode; this.stDraw = []; this.stPv.visible = false; } this.panel(); return; }
    if (a === "sel") { const i = +b.getAttribute("data-i"), o = city ? S.areas[i] : S.sets[i]; if (!o) return; this.stReset(); if (city) this.csel = i; else { this.isel = i; this.stD.mode = o.kind; } const p = o.poly || o.pts; if (p && p.length) { let x = 0, z = 0; p.forEach((q) => { x += q[0]; z += q[1]; }); this.cam.x = x / p.length; this.cam.z = z / p.length; } this.panel(); return; }
    if (a === "shade") { const v = +b.getAttribute("data-v"); this.stD.shade = v; const ar = this.stCurArea(); if (ar) { this.push(); ar.c = v; S.rebuildArea(ar); autosave(w); } this.panel(); return; }
    if (a === "seed") { const s = this.stCurSet(), v = Math.floor(Math.random() * 1000000); this.stD.seed = v; if (s && s.kind !== "line") { this.push(); s.seed = v; s._L = null; S.rebuildSet(s); autosave(w); } this.panel(); return; }
    if (a === "del") this.stDelete();
  },
  stDelete() {
    const S = this.world.stadt, w = this.world;
    if (this.s.tool === "city") { const a = this.stCurArea(); if (!a) return; this.push(); S.drop(a); S.areas.splice(this.csel, 1); this.csel = Math.min(this.csel, S.areas.length - 1); }
    else { const s = this.stCurSet(); if (!s) return; this.push(); S.drop(s); S.sets.splice(this.isel, 1); this.isel = Math.min(this.isel, S.sets.length - 1); }
    autosave(w); this.panel();
  },
  stRb(o, force) {   // beim Ziehen/Regeln höchstens alle 70 ms neu bauen, am Ende genau einmal
    const S = this.world.stadt, now = performance.now(), go = () => { this._rbT = performance.now(); if (o.poly && o.c !== undefined) S.rebuildArea(o); else S.rebuildSet(o); };
    clearTimeout(this._rbX);
    if (force || now - (this._rbT || 0) > 70) go(); else this._rbX = setTimeout(go, 80);
  },
  stInput(k, v) {
    const D = this.stD, s = this.stCurSet(), key = k.slice(3);
    if (s && !this.sliding) { this.push(); this.sliding = true; }
    if (key === "w") { D.w = +v; if (s) s.w = +v; }
    else if (key === "round") { D.round = !!v; if (s) { s.round = !!v; s._L = null; } }
    else if (key === "edge") { D.edge = !!v; if (s) { s.edge = !!v; s._L = null; } }
    else if (key === "ang") { D.ang = +v; if (s) { s.ang = +v; s._L = null; } }
    else if (key === "jit") { D.jit = +v / 100; if (s) { s.jit = +v / 100; s._L = null; } }
    else if (key === "cell") { const kind = s ? s.kind : D.mode; D[kind === "grid" ? "cg" : "cv"] = +v; if (s) { s.cell = +v; s._L = null; } }
    if (s) this.stRb(s);
  },
  stChange() { this.sliding = false; clearTimeout(this._rbX); const s = this.stCurSet(); if (s) this.stRb(s, true); autosave(this.world); this.stShow(); },

  // ---------- Zeichnen und Auswählen ----------
  stDown(e) {
    const g = this.groundHit(e.clientX, e.clientY); if (!g) return; const w = this.world, S = w.stadt, tol = Math.max(6, this.cam.dist * 0.025), near = (p) => Math.hypot(g.x - p[0], g.z - p[1]) < tol;
    if (this.stNew) {
      const D = this.stDraw || (this.stDraw = []), poly = this.stNew !== "line";
      if (poly && D.length >= 3 && near(D[0])) { this.stClose(); return; }
      if (!poly && D.length >= 2 && near(D[D.length - 1])) { this.stClose(); return; }
      D.push([g.x, g.z]); this.stHover(e); this.stShow(); this.panel(); return;
    }
    const arr = this.stPts();
    if (arr) { let bi = -1, bd = tol; arr.forEach((p, i) => { const d = Math.hypot(p[0] - g.x, p[1] - g.z); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) { this.push(); this.stDrag = { i: bi, moved: false }; return; } }
    if (this.s.tool === "city") { let hit = -1; for (let i = S.areas.length - 1; i >= 0; i--) if (inPoly(S.areas[i].poly, g.x, g.z)) { hit = i; break; } this.csel = hit; }
    else {
      let hit = -1;
      for (let i = S.sets.length - 1; i >= 0 && hit < 0; i--) {   /* Einzelstraßen: Abstand zur Linie, Muster: Klick ins Gebiet */
        const o = S.sets[i]; if (o.kind !== "line") continue; const lim = Math.max(o.w * 0.7, this.cam.dist * 0.02);
        for (let k = 0; k + 1 < o.pts.length; k++) { const a = o.pts[k], b = o.pts[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2_ = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((g.x - a[0]) * dx + (g.z - a[1]) * dz) / L2_)); if (Math.hypot(a[0] + dx * u - g.x, a[1] + dz * u - g.z) < lim) { hit = i; break; } }
      }
      for (let i = S.sets.length - 1; i >= 0 && hit < 0; i--) if (S.sets[i].kind !== "line" && inPoly(S.sets[i].poly, g.x, g.z)) hit = i;
      this.isel = hit; if (hit >= 0) this.stD.mode = S.sets[hit].kind;
    }
    this.stShow(); this.panel();
  },
  stDragMove(e) {
    const g = this.groundHit(e.clientX, e.clientY), arr = this.stPts(); if (!g || !arr || !this.stDrag) return;
    arr[this.stDrag.i] = [g.x, g.z]; this.stDrag.moved = true; const o = this.stCurSet() || this.stCurArea(); if (o) { o._L = null; this.stRb(o); } this.stShow();
  },
  stUp() {
    const d = this.stDrag; this.stDrag = null; if (!d) return;
    if (d.moved) { const o = this.stCurSet() || this.stCurArea(); clearTimeout(this._rbX); if (o) { o._L = null; this.stRb(o, true); } autosave(this.world); this.panel(); } else this.undo.pop();
  },
  stClose() {
    const D = this.stDraw, kind = this.stNew, w = this.world, S = w.stadt, d = this.stD; if (!kind || !D) return;
    const copy = D.map((p) => [p[0], p[1]]);
    if (kind === "area") { if (D.length < 3) return; this.push(); const a = { id: rid("ca"), c: d.shade, poly: copy }; S.areas.push(a); this.csel = S.areas.length - 1; S.rebuildArea(a); this.stReset(); }
    else if (kind === "line") { if (D.length < 2) return; this.push(); const s = { id: rid("cs"), kind: "line", w: d.w, pts: copy, round: d.round }; S.sets.push(s); this.isel = S.sets.length - 1; S.rebuildSet(s); this.stDraw = []; this.stPv.visible = false; }
    else { if (D.length < 3) return; this.push(); const s = { id: rid("cs"), kind: kind, w: d.w, poly: copy, cell: kind === "grid" ? d.cg : d.cv, jit: d.jit, seed: d.seed, edge: d.edge }; if (kind === "grid") s.ang = d.ang; S.sets.push(s); this.isel = S.sets.length - 1; S.rebuildSet(s); this.stReset(); }
    autosave(w); this.stShow(); this.panel();
  },
  stHover(e) {
    const g = this.groundHit(e.clientX, e.clientY), D = this.stDraw; if (!g || !D || !D.length) { this.stPv.visible = false; return; }
    const T = this.world.terrain, P = D.concat([[g.x, g.z]]), pos = []; P.forEach((p) => pos.push(p[0], T.heightAt(p[0], p[1]) + 3, p[1]));
    this.stPv.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); this.stPv.geometry.computeBoundingSphere(); this.stPv.visible = true;
  },
  stKey(e) {
    if (this.stNew) {
      if (e.code === "Enter" || e.code === "NumpadEnter") { this.stClose(); return true; }
      if (e.code === "Escape") { this.stReset(); this.stShow(); this.panel(); return true; }
      if (e.code === "Backspace") { if (this.stDraw && this.stDraw.length) { this.stDraw.pop(); this.stPv.visible = false; this.stShow(); this.panel(); } return true; }
      return false;
    }
    if ((e.code === "Delete" || e.code === "Backspace") && (this.stCurSet() || this.stCurArea())) { this.stDelete(); return true; }
    if (e.code === "Escape" && (this.isel >= 0 || this.csel >= 0)) { this.isel = -1; this.csel = -1; this.stShow(); this.panel(); return true; }
    return false;
  },

  // ---------- Anzeige im Editor ----------
  stClear() { const G = this.stG; while (G.children.length) { const o = G.children.pop(); if (o.userData.shared) continue; if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } },
  stShow() {
    const G = this.stG, w = this.world, T = w.terrain, S = w.stadt; this.stClear(); G.visible = this.stOn(); this.stPv.visible = G.visible && this.stPv.visible; if (!G.visible) return;
    const ring = (P, color, closed) => {
      const pos = [], n = P.length, last = closed ? n : n - 1;
      for (let i = 0; i < last; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / 25)); for (let j = 0; j < k; j++) { const f = j / k, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; pos.push(x, T.heightAt(x, z) + 3, z); } }
      if (closed) pos.push(P[0][0], T.heightAt(P[0][0], P[0][1]) + 3, P[0][1]); else if (n) pos.push(P[n - 1][0], T.heightAt(P[n - 1][0], P[n - 1][1]) + 3, P[n - 1][1]);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: color, depthTest: false, transparent: true, opacity: 0.95 })); m.renderOrder = 14; m.frustumCulled = false; G.add(m);
    };
    const vh = (x, z, mat) => { const m = new THREE.Mesh(this.hGeo, mat); m.position.set(x, T.heightAt(x, z) + 3, z); m.renderOrder = 16; m.userData.vh = true; m.userData.shared = true; G.add(m); };
    const city = this.s.tool === "city";
    S.areas.forEach((a, i) => { const sel = city && i === this.csel; ring(a.poly, sel ? 0xED6A5E : city ? 0x62929E : 0xC6C5B9, true); if (sel) a.poly.forEach((p) => vh(p[0], p[1], this.hSel)); });
    const s = this.stCurSet();
    if (s) { const P = s.kind === "line" ? s.pts : s.poly; ring(P, 0xED6A5E, s.kind !== "line"); P.forEach((p) => vh(p[0], p[1], this.hSel)); }
    if (this.stDraw && this.stDraw.length) this.stDraw.forEach((p) => vh(p[0], p[1], this.hMat));
  }
};
