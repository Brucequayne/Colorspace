// ===== weapon/edit.js · Modellieren im neuen Weapon Creator (seit v0.24) =====
// Bedienung wie im Flugzeug-Ersteller (EuroFly) und im Auto-Ersteller (Raycrr):
// Tasten: 1 Punkte, 2 Kanten, 3 Flächen · Klick wählt (Umschalt: dazu), Ziehen im Leeren: Rahmen, Alt+Klick: Kantenschleife, Strg+Klick: Bereich
// G verschieben, S skalieren, R drehen, E extrudieren, Strg+R Loop Cut (Mausrad: Anzahl, danach schieben), X/Entf löschen, A alles, Alt+A nichts, F Loch füllen
// Während G/S/R/E: X, Y, Z sperrt die Achse (nochmal = frei), Strg rastet ein, Zahlen tippen = genauer Wert (cm, Grad, Faktor), Klick/Enter bestätigt, Rechtsklick/Esc bricht ab
// Neu gegenüber EuroFly: Objekt-Modus (Tab oder 0) – G/S/R wirken auf das ganze Objekt, Umschalt+D dupliziert; mehrere Objekte in einer Szene.
// Kamera: rechte oder mittlere Maustaste ziehen = drehen, mit Umschalt = verschieben, Alt + linke Maus = drehen, Mausrad = Zoom
// Ziffernblock 1/3/7: Ansicht vorne/Seite/oben. Strg+Z rückgängig, Strg+Umschalt+Z / Strg+Y wiederholen. O Proportional, K Gleiten.
import * as THREE from "three";
import { AC } from "ac/core.js";
import { EPS_X, ekey, cloneMesh, kantenMap, flNormal, flMitte, dreiecke, kantenRing, loopCut, extrude, loescheFlaechen, lochFuellen, aufklappen, kantenSchleife, drehePunkt, r4, boundingBox, runde } from "ac/weapon/model.js";
import { gruppe, objektMitId, neuesObjekt, kopie, bereinige, KINDS } from "ac/weapon/doc.js";
import { glaette, baueExport } from "ac/weapon/csg.js";

const T = (de, en) => (AC.lang === "en" ? en : de);
const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)], AXC = [0xE8503A, 0x7FB04A, 0x4A86D8], AXN = ["X", "Y", "Z"];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Nächster Punkt auf einem Dreieck (Ericson, Real-Time Collision Detection)
function naechsterPunkt(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], at = (u, v, w, s0, t0) => [u[0] + v[0] * s0 + w[0] * t0, u[1] + v[1] * s0 + w[1] * t0, u[2] + v[2] * s0 + w[2] * t0];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a.slice();
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b.slice();
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(a, ab, ac, d1 / (d1 - d3), 0);
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c.slice();
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(a, ab, ac, 0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const dn = 1 / (va + vb + vc); return at(a, ab, ac, vb * dn, vc * dn);
}
/* Umgebungslicht für Metall: kleine Szene (Himmel, Boden, zwei Softboxen) als Reflexionsbild */
function umgebung(renderer) {
  try {
    const sc = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
    const pos = sky.geometry.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10, k = y > 0 ? 0.55 + 0.45 * y : 0.35 + 0.25 * y; col[i * 3] = k * 0.92; col[i * 3 + 1] = k * 0.95; col[i * 3 + 2] = k * 1.0; }
    sky.geometry.setAttribute("color", new THREE.BufferAttribute(col, 3)); sc.add(sky);
    [[6, 6, 2, 5, 0.1, 4], [-7, 4, -3, 0.1, 4, 6]].forEach((b) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 4.6) })); m.position.set(b[0], b[1], b[2]); sc.add(m); });
    const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(sc, 0.03); pm.dispose(); sky.geometry.dispose(); return rt;
  } catch (e) { console.warn("env", e); return null; }
}

export class Modeller {
  constructor(host, hooks) {
    this.host = host; this.h = hooks || {}; this.doc = null; this.act = null; this.modus = 0; this.sel = new Set(); this.op = null; this.hist = []; this.hi = 0;
    this.xray = false; this.vorschau = false; this.prev = null; this.gleiten = false; this.prop = false; this.propR = 0.05; this.propH = 0.2; this.anker = null;
    const u = hooks && hooks.ui ? hooks.ui() : {}; if (u.prop) { this.prop = !!u.prop.on; this.propR = clamp(+u.prop.r || 0.05, 0.003, 0.6); this.propH = clamp(u.prop.h == null ? 0.2 : +u.prop.h, 0, 1); } this.gleiten = !!u.gleiten;
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement); const cv = this.cv = renderer.domElement; cv.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none"; cv.tabIndex = 0;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0xcfc6b2);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.004, 200); this.cam = { yaw: 2.35, pitch: 0.32, dist: 0.62, t: new THREE.Vector3(0, 0.03, 0) };
    this.scene.add(new THREE.HemisphereLight(0xf3efe6, 0x8a7d66, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.9); sun.position.set(1.2, 2.2, 1.6); this.scene.add(sun); const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(-1.5, 0.6, -1.2); this.scene.add(fill);
    this.env = umgebung(renderer); if (this.env) this.scene.environment = this.env.texture;
    this.ray = new THREE.Raycaster(); this.mouse = { x: 0, y: 0 };
    this.solid = new THREE.Group(); this.cage = new THREE.Group(); this.helpG = new THREE.Group(); this.prevG = new THREE.Group(); this.floor = new THREE.Group(); this.scene.add(this.floor, this.solid, this.prevG, this.cage, this.helpG);
    this.objM = new Map(); this.mats = new Map(); this.gids = [];
    { const P = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; P.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0)); }
      this.propRing = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.8, depthTest: false })); this.propRing.renderOrder = 20; this.propRing.visible = false; this.scene.add(this.propRing); }
    this.boden(); this.dirty = true; this.disposed = false;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.resize();
    this.onDown = (e) => this.down(e); this.onMove = (e) => this.move(e); this.onUp = (e) => this.up(e); this.onWheel = (e) => { e.preventDefault(); this.wheel(e); };
    cv.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); cv.addEventListener("wheel", this.onWheel, { passive: false }); cv.addEventListener("contextmenu", (e) => e.preventDefault());
    const loop = () => { if (this.disposed) return; this.raf = requestAnimationFrame(loop); if (this.dirty) { this.dirty = false; this.kamera(); renderer.render(this.scene, this.camera); } }; loop();
  }
  /* ---------- Szene ---------- */
  boden() {
    const g = this.floor, lm = (c, o) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o });
    const grid = new THREE.GridHelper(2, 20, 0x8f846c, 0xa89d86); grid.position.y = -0.0005; grid.material.transparent = true; grid.material.opacity = 0.55; g.add(grid); this.grid = grid;
    const pts = (a) => new THREE.BufferGeometry().setFromPoints(a.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
    g.add(new THREE.LineSegments(pts([[-1, 0, 0], [1, 0, 0]]), lm(0xE8503A, 0.7)), new THREE.LineSegments(pts([[0, 0, -1], [0, 0, 1]]), lm(0x4A86D8, 0.7)));
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 12), new THREE.MeshBasicMaterial({ color: 0x4A86D8 })); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0, 1.03); g.add(arrow);
    this.gridOn = true; this.markierungen();
  }
  /* Vorne/Hinten-Markierung (immer sichtbar), Lineal 30 cm und Mensch 1,80 m als Größenvergleich (seit v0.25) */
  schild(text, farbe, breite) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 128; const x = c.getContext("2d");
    x.fillStyle = farbe; x.beginPath(); x.roundRect(4, 8, 504, 112, 30); x.fill(); x.fillStyle = "#fff"; x.font = "700 62px system-ui,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 256, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(breite, breite / 4, 1); sp.renderOrder = 30; sp.userData.keep = true; return sp;
  }
  markierungen() {
    const m = this.marks = new THREE.Group(), flat = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false });
    const pf = (c, sh) => { const g = new THREE.Mesh(new THREE.ShapeGeometry(sh), flat(c)); g.rotation.x = -Math.PI / 2; g.position.y = 0.0008; return g; };
    // Pfeil nach vorne (+Z): Schaft und Spitze, flach auf dem Boden (Shape-Y wird nach -Z gedreht, deshalb Spiegelung über scale)
    const a = new THREE.Shape(); a.moveTo(-0.012, 0.06); a.lineTo(0.012, 0.06); a.lineTo(0.012, 0.3); a.lineTo(0.04, 0.3); a.lineTo(0, 0.37); a.lineTo(-0.04, 0.3); a.lineTo(-0.012, 0.3); a.closePath();
    const front = pf(0x3FA05A, a); front.scale.y = -1; m.add(front);
    const bk = new THREE.Shape(); bk.moveTo(-0.05, 0.06); bk.lineTo(0.05, 0.06); bk.lineTo(0.05, 0.085); bk.lineTo(-0.05, 0.085); bk.closePath(); const back = pf(0xC0503F, bk); back.scale.y = 1; m.add(back);
    const sf = this.schild(AC.lang === "en" ? "FRONT · muzzle" : "VORNE · Mündung", "#2f8a4a", 0.2); sf.position.set(0, 0.02, 0.42); m.add(sf);
    const sb = this.schild(AC.lang === "en" ? "BACK" : "HINTEN", "#b5483a", 0.12); sb.position.set(0, 0.02, -0.12); m.add(sb);
    this.scene.add(m);
    // Lineal 30 cm mit Teilung, entlang Z
    const r = this.ruler = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.002, 0.3), new THREE.MeshBasicMaterial({ color: 0xF2D23C })); body.position.set(0, 0.001, 0.15); r.add(body);
    const pts = []; for (let i = 0; i <= 30; i++) { const l = i % 10 === 0 ? 0.03 : i % 5 === 0 ? 0.02 : 0.012; pts.push(new THREE.Vector3(-0.015, 0.0022, i / 100), new THREE.Vector3(-0.015 + l * 0.5, 0.0022, i / 100)); }
    r.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
    [10, 20, 30].forEach((cmv) => { const t = this.schild(cmv + " cm", "#555", 0.06); t.position.set(0.04, 0.01, cmv / 100); r.add(t); });
    r.position.set(-0.16, 0, -0.1); r.visible = true; this.scene.add(r);
    // Mensch 1,80 m (einfache Figur), steht neben der Waffe und schaut nach +Z
    const h = this.human = new THREE.Group(), hm = new THREE.MeshStandardMaterial({ color: 0x8c96a0, transparent: true, opacity: 0.55, roughness: 0.9 }); hm.userData.keep = true;
    const add = (geo, x, y, z) => { const q = new THREE.Mesh(geo, hm); q.position.set(x, y, z); h.add(q); return q; };
    add(new THREE.CylinderGeometry(0.075, 0.06, 0.84, 12), -0.1, 0.42, 0); add(new THREE.CylinderGeometry(0.075, 0.06, 0.84, 12), 0.1, 0.42, 0);
    add(new THREE.BoxGeometry(0.36, 0.6, 0.2), 0, 1.14, 0); add(new THREE.SphereGeometry(0.11, 14, 10), 0, 1.68, 0); add(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), 0, 1.5, 0);
    const arm = (sx) => { const q = add(new THREE.CylinderGeometry(0.045, 0.04, 0.6, 10), sx * 0.22, 1.1, 0.22); q.rotation.x = -1.2; q.position.z = 0.2; };
    arm(-1); arm(1); const hand = add(new THREE.SphereGeometry(0.05, 8, 8), 0, 1.3, 0.55); hand.scale.set(1.2, 1, 1.5);
    h.position.set(-0.55, 0, -0.5); h.visible = false; this.scene.add(h);
  }
  setRef(human, ruler) { this.human.visible = !!human; this.ruler.visible = !!ruler; this.dirty = true; }
  resize() { const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty = true; }
  rect() { return this.cv.getBoundingClientRect(); }
  get o() { return this.doc && this.act != null ? objektMitId(this.doc, this.act) : null; }
  get mesh() { const o = this.o; return o ? o.mesh : null; }
  get mir() { const o = this.o; return !!(o && o.mirror); }
  get editModus() { return this.modus > 0; }
  status() { this.h.status && this.h.status(this.statusText()); }
  panel() { this.h.panel && this.h.panel(); }
  changed() { this.h.change && this.h.change(); }
  toast(m, err) { this.h.toast && this.h.toast(m, err); }
  /* ---------- Dokument ---------- */
  setDoc(doc) {
    this.cancel(); this.doc = doc; this.sel = new Set(); this.act = doc.objs.length ? doc.objs[doc.objs.length - 1].id : null; this.modus = 0; this.vorschau = false; this.clear(this.prevG);
    this.hist = [this.snapText()]; this.hi = 0; this.rebuildAll(); this.fit(); this.panel();
  }
  snapText() { const d = this.doc; return JSON.stringify({ name: d.name, fwd: d.fwd, groups: d.groups, objs: d.objs, nextId: d.nextId, nextG: d.nextG }); }
  /* Änderung abschließen: Punkte runden, Schritt für Rückgängig merken */
  commit() {
    if (!this.doc) return; this.doc.objs.forEach((o) => runde(o.mesh));
    const s = this.snapText(); if (this.hist[this.hi] === s) return;
    this.hist = this.hist.slice(0, this.hi + 1); this.hist.push(s); if (this.hist.length > 80) this.hist.shift(); this.hi = this.hist.length - 1; this.changed(); this.vorschauNeu();
  }
  holen(i) {
    const o = JSON.parse(this.hist[i]), d = this.doc; d.name = o.name; d.fwd = o.fwd; d.groups = o.groups; d.objs = o.objs; d.nextId = o.nextId; d.nextG = o.nextG;
    this.sel = new Set(); if (!objektMitId(d, this.act)) { this.act = d.objs.length ? d.objs[d.objs.length - 1].id : null; if (this.modus) this.modus = 0; }
    this.rebuildAll(); this.panel(); this.changed(); this.vorschauNeu();
  }
  undo() { if (this.op) return; if (this.hi > 0) { this.hi--; this.holen(this.hi); } }
  redo() { if (this.op) return; if (this.hi < this.hist.length - 1) { this.hi++; this.holen(this.hi); } }
  get canUndo() { return this.hi > 0; } get canRedo() { return this.hi < this.hist.length - 1; }
  /* ---------- Neu aufbauen ---------- */
  clear(gr) { while (gr.children.length) { const o = gr.children.pop(); o.traverse((x) => { if (x.geometry) x.geometry.dispose(); const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : []; ms.forEach((mm) => { if (!mm.userData.keep) mm.dispose(); }); }); } this.dirty = true; }
  matSync() {
    const d = this.doc, seen = new Set(); this.gids = d.groups.map((g) => g.id);
    d.groups.forEach((g) => {
      let m = this.mats.get(g.id); if (!m) { m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }); m.userData.keep = true; this.mats.set(g.id, m); }
      m.color.set(g.c); m.roughness = g.r; m.metalness = g.m; m.envMapIntensity = 1; m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
      if (g.ei > 0) { m.emissive.set(g.e || "#ffffff"); m.emissiveIntensity = g.ei; } else { m.emissive.set(0x000000); m.emissiveIntensity = 1; }
      m.transparent = this.xray; m.opacity = this.xray ? 0.38 : 1; m.depthWrite = !this.xray; m.needsUpdate = true; seen.add(g.id);
    });
    Array.from(this.mats.keys()).forEach((k) => { if (!seen.has(k)) { this.mats.get(k).dispose(); this.mats.delete(k); } });
    this.matList = this.gids.map((id) => this.mats.get(id)); this.dirty = true;
  }
  geoVon(o) {
    const M = o.mirror ? aufklappen(o.mesh) : o.mesh, tr = []; M.f.forEach((f) => dreiecke(M, f).forEach((t) => tr.push({ q: [M.p[t[0]], M.p[t[1]], M.p[t[2]]], g: f.g | 0 })));
    const NR = glaette(tr, 35), n = tr.length, pos = new Float32Array(n * 9), nor = new Float32Array(n * 9), geo = new THREE.BufferGeometry(); let w = 0;
    this.gids.forEach((gid, mi) => {
      const start = w; for (let i = 0; i < n; i++) if (tr[i].g === gid || (mi === 0 && !this.gids.includes(tr[i].g))) { for (let k = 0; k < 3; k++) { const q = tr[i].q[k], nn = NR[i][k]; pos.set(q, w * 3); nor.set(nn, w * 3); w++; } }
      if (w > start) geo.addGroup(start, w - start, mi);
    });
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.computeBoundingSphere(); return geo;
  }
  rebuildAll() {
    this.matSync(); this.clear(this.solid); this.objM.clear();
    this.doc.objs.forEach((o) => { if (o.vis === false) return; const m = new THREE.Mesh(this.geoVon(o), this.matList); m.userData.id = o.id; m.visible = !this.vorschau; this.solid.add(m); this.objM.set(o.id, m); });
    this.kaefig(); this.dirty = true;
  }
  rebuildObj(id) {
    const o = objektMitId(this.doc, id); if (!o) return; const old = this.objM.get(id);
    if (old) { old.geometry.dispose(); old.geometry = this.geoVon(o); old.visible = !this.vorschau; }
    else if (o.vis !== false) { const m = new THREE.Mesh(this.geoVon(o), this.matList); m.userData.id = o.id; m.visible = !this.vorschau; this.solid.add(m); this.objM.set(o.id, m); }
    this.dirty = true;
  }
  setXray(on) { this.xray = on; this.matSync(); this.kaefig(); }
  setGrid(on) { this.gridOn = on; this.floor.visible = on; this.dirty = true; }
  kaefig() {
    this.clear(this.cage); this.pick = null; const o = this.o; if (!o || this.vorschau || o.vis === false) { this.propKreis(); return; }
    const M = o.mesh, E = kantenMap(M), sel = this.selVerts(), selE = this.modus === 2 ? this.sel : null, edit = this.modus > 0;
    const pos = [], col = [], c0 = new THREE.Color(edit ? 0x111214 : 0xE98A2B), c1 = new THREE.Color(0xFFA03A), cm = new THREE.Color(0x6E7478);
    E.forEach((e, k) => {
      const on = selE ? selE.has(k) : this.modus === 1 ? sel.has(e.a) && sel.has(e.b) : false, c = on ? c1 : c0, a = M.p[e.a], b = M.p[e.b];
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2]); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (o.mirror && !(Math.abs(a[0]) < EPS_X && Math.abs(b[0]) < EPS_X)) { pos.push(-a[0], a[1], a[2], -b[0], b[1], b[2]); col.push(cm.r, cm.g, cm.b, cm.r, cm.g, cm.b); }
    });
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.cage.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: !this.xray && edit, transparent: true, opacity: edit ? 0.9 : 0.75 })));
    if (o.indiv) {   /* Ursprung (Pivot) des losgelösten Meshes: Kreuz */
      const pv = o.pivot || boundingBox(o.mirror ? aufklappen(M) : M).c, s = 0.012, pp = [pv[0] - s, pv[1], pv[2], pv[0] + s, pv[1], pv[2], pv[0], pv[1] - s, pv[2], pv[0], pv[1] + s, pv[2], pv[0], pv[1], pv[2] - s, pv[0], pv[1], pv[2] + s];
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3)); const pl = new THREE.LineSegments(pg, new THREE.LineBasicMaterial({ color: 0xFF4FD8, depthTest: false })); pl.renderOrder = 16; this.cage.add(pl);
    }
    if (this.modus === 1) {
      const pw = {}; if (this.prop && !this.op) this.propWeights(sel).forEach((q) => { pw[q.i] = q.w; }); else if (this.op && this.op.pv) this.op.pv.forEach((q) => { pw[q.i] = q.w; });
      const pp = [], pc = []; M.p.forEach((p, i) => { const c = sel.has(i) ? c1 : pw[i] ? c0.clone().lerp(c1, 0.25 + 0.75 * pw[i]) : c0; pp.push(p[0], p[1], p[2]); pc.push(c.r, c.g, c.b); });
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute("color", new THREE.Float32BufferAttribute(pc, 3));
      this.cage.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, depthTest: !this.xray })));
    }
    if (this.modus === 3 && this.sel.size) {
      const tp = []; this.sel.forEach((fi) => { const f = M.f[fi]; if (!f) return; dreiecke(M, f).forEach((tr) => tr.forEach((i) => { tp.push(M.p[i][0], M.p[i][1], M.p[i][2]); })); });
      const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3));
      this.cage.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xFFA03A, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthTest: !this.xray, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    }
    if (this.editModus) {   /* unsichtbares Netz zum Anklicken (Dreieck → Fläche) */
      const pp = [], map = []; M.f.forEach((f, fi) => dreiecke(M, f).forEach((tr) => { tr.forEach((i) => pp.push(M.p[i][0], M.p[i][1], M.p[i][2])); map.push(fi); }));
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
      this.pick = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); this.pick.userData.map = map; this.cage.add(this.pick);
    }
    this.propKreis(); this.dirty = true;
  }
  /* ---------- Auswahl ---------- */
  selVerts() {
    const M = this.mesh, s = new Set(); if (!M) return s;
    if (this.modus === 1) this.sel.forEach((i) => s.add(i));
    else if (this.modus === 2) this.sel.forEach((k) => k.split("_").forEach((x) => s.add(+x)));
    else if (this.modus === 3) this.sel.forEach((fi) => M.f[fi] && M.f[fi].v.forEach((i) => s.add(i)));
    return s;
  }
  setModus(n) {
    if (n === this.modus) return; this.cancel(); const M = this.mesh;
    if (n > 0 && !M) { this.toast(T("Erst ein Objekt wählen oder hinzufügen.", "Select or add an object first."), true); return; }
    const vs = this.selVerts(), ns = new Set();
    if (n === 1) vs.forEach((i) => ns.add(i));
    else if (n === 2) { if (vs.size) kantenMap(M).forEach((e, k) => { if (vs.has(e.a) && vs.has(e.b)) ns.add(k); }); }
    else if (n === 3) { if (vs.size) M.f.forEach((f, fi) => { if (f.v.every((i) => vs.has(i))) ns.add(fi); }); }
    this.modus = n; this.sel = ns; this.kaefig(); this.panel(); this.status();
  }
  setActive(id) {
    if (id === this.act) return; this.cancel(); this.act = id; this.sel = new Set(); this.anker = null; this.kaefig(); this.panel(); this.status();
  }
  scr(v) { const r = this.rect(), p = v.clone().project(this.camera); return { x: (p.x + 1) / 2 * r.width + r.left, y: (1 - p.y) / 2 * r.height + r.top, z: p.z }; }
  rayAt(x, y) { const r = this.rect(); this.ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), this.camera); return this.ray; }
  vec(i) { const p = this.mesh.p[i]; return new THREE.Vector3(p[0], p[1], p[2]); }
  /* nächster Treffer auf anderen Objekten (verdeckt das aktive) */
  andere(ray) { const l = []; this.objM.forEach((m, id) => { if (id !== this.act && m.visible) l.push(m); }); return l.length ? ray.intersectObjects(l, false)[0] : null; }
  hitFace(x, y) {
    if (!this.pick) return null; const ray = this.rayAt(x, y), h = ray.intersectObject(this.pick, false)[0]; if (!h) return null;
    if (!this.xray) { const a = this.andere(ray); if (a && a.distance < h.distance - 1e-6) return null; }
    return { fi: this.pick.userData.map[h.faceIndex], d: h.distance, p: h.point };
  }
  hitObj(x, y) { const ray = this.rayAt(x, y), l = []; this.objM.forEach((m) => { if (m.visible) l.push(m); }); const h = ray.intersectObjects(l, false)[0]; return h ? h.object.userData.id : null; }
  sichtbar(v) {   // Punkt nicht von einem Körper verdeckt (im Röntgen-Modus immer sichtbar)
    if (this.xray) return true; const cp = this.camera.position, dir = v.clone().sub(cp), L = dir.length(); this.ray.set(cp, dir.normalize());
    const l = []; this.objM.forEach((m) => { if (m.visible) l.push(m); }); const h = this.ray.intersectObjects(l, false)[0]; return !h || h.distance >= L - 0.0006 - 0.004 * L;
  }
  nearVert(x, y, rad) { let best = null, bd = rad || 14; this.mesh.p.forEach((_, i) => { const w = this.vec(i), s = this.scr(w), dd = Math.hypot(s.x - x, s.y - y); if (s.z < 1 && dd < bd && this.sichtbar(w)) { bd = dd; best = i; } }); return best; }
  nearEdge(x, y, rad, anyVis) {
    let best = null, bd = rad || 12;
    kantenMap(this.mesh).forEach((e, k) => {
      const a = this.vec(e.a), b = this.vec(e.b), sa = this.scr(a), sb = this.scr(b); if (sa.z > 1 || sb.z > 1) return;
      const vx = sb.x - sa.x, vy = sb.y - sa.y, l2 = vx * vx + vy * vy || 1, tt = clamp(((x - sa.x) * vx + (y - sa.y) * vy) / l2, 0, 1), dd = Math.hypot(sa.x + vx * tt - x, sa.y + vy * tt - y);
      if (dd < bd && (anyVis || this.sichtbar(a.clone().lerp(b, tt)))) { bd = dd; best = { k: k, a: e.a, b: e.b, t: tt }; }
    });
    return best;
  }
  klick(x, y, add, loop) {
    if (this.modus === 0) { const id = this.hitObj(x, y); if (id != null) this.setActive(id); return; }
    let hit = null;
    if (this.modus === 1) hit = this.nearVert(x, y);
    else if (this.modus === 2) { const e = this.nearEdge(x, y); hit = e ? e.k : null; }
    else { const f = this.hitFace(x, y); hit = f ? f.fi : null; }
    if (loop && this.modus !== 3) { const e = this.nearEdge(x, y); if (e) { const L = kantenSchleife(this.mesh, e.a, e.b); if (!add) this.sel = new Set(); L.forEach((k) => { if (this.modus === 2) this.sel.add(k); else k.split("_").forEach((v) => this.sel.add(+v)); }); this.kaefig(); this.panel(); return; } }
    if (!add) this.sel = new Set();
    if (hit != null) { if (add && this.sel.has(hit)) this.sel.delete(hit); else { this.sel.add(hit); this.anker = { m: this.modus, z: this.act, h: hit }; } }
    this.kaefig(); this.panel();
  }
  // Strg+Klick: alles zwischen dem zuletzt geklickten Element (A) und dem neuen (B) dazu wählen (kürzeste Wege über das Netz)
  bereich(x, y) {
    let hit = null; const M = this.mesh;
    if (this.modus === 1) hit = this.nearVert(x, y); else if (this.modus === 2) { const e = this.nearEdge(x, y); hit = e ? e.k : null; } else { const f = this.hitFace(x, y); hit = f ? f.fi : null; }
    const A = this.anker; if (hit == null) return;
    if (!A || A.m !== this.modus || A.z !== this.act || A.h === hit) { this.klick(x, y, true, false); return; }
    let nb, start, ziel;
    if (this.modus === 3) {
      const E = kantenMap(M); nb = M.f.map(() => []);
      E.forEach((e) => { const f = e.f; for (let i = 0; i < f.length; i++) for (let j = 0; j < f.length; j++) if (i !== j) nb[f[i]].push(f[j]); });
      const gross = (fi) => M.f[fi].v.length > 4 && fi !== A.h && fi !== hit; nb = nb.map((l, fi) => (gross(fi) ? [] : l.filter((g) => !gross(g))));
      start = [A.h]; ziel = [hit];
    } else {
      nb = M.p.map(() => []); kantenMap(M).forEach((e) => { if (e.f.length && e.f.every((fi) => M.f[fi].v.length > 4)) return; nb[e.a].push(e.b); nb[e.b].push(e.a); });
      if (this.modus === 1) { start = [A.h]; ziel = [hit]; } else { start = A.h.split("_").map(Number); ziel = hit.split("_").map(Number); }
    }
    const bfs = (src) => { const d = new Map(); let q = src.slice(); src.forEach((s0) => d.set(s0, 0)); while (q.length) { const nq = []; q.forEach((a) => nb[a].forEach((b) => { if (!d.has(b)) { d.set(b, d.get(a) + 1); nq.push(b); } })); q = nq; } return d; };
    const dA = bfs(start), dB = bfs(ziel); let best = Infinity; ziel.forEach((z) => { if (dA.has(z)) best = Math.min(best, dA.get(z)); });
    if (best === Infinity) { this.klick(x, y, true, false); return; }
    const drin = new Set(); dA.forEach((a, k) => { if (dB.has(k) && a + dB.get(k) <= best) drin.add(k); });
    if (this.modus === 2) { kantenMap(M).forEach((e, k) => { if (drin.has(e.a) && drin.has(e.b)) this.sel.add(k); }); this.sel.add(A.h); this.sel.add(hit); } else drin.forEach((k) => this.sel.add(k));
    this.anker = { m: this.modus, z: this.act, h: hit }; this.kaefig(); this.panel();
  }
  rahmen(x0, y0, x1, y1, add) {
    if (this.modus === 0) return;
    const l = Math.min(x0, x1), r = Math.max(x0, x1), tp = Math.min(y0, y1), bt = Math.max(y0, y1), inR = (s) => s.z < 1 && s.x >= l && s.x <= r && s.y >= tp && s.y <= bt, M = this.mesh;
    if (!add) this.sel = new Set();
    const vin = M.p.map((_, i) => { const w = this.vec(i); return inR(this.scr(w)) && this.sichtbar(w); });
    if (this.modus === 1) vin.forEach((b, i) => { if (b) this.sel.add(i); });
    else if (this.modus === 2) kantenMap(M).forEach((e, k) => { if (vin[e.a] && vin[e.b]) this.sel.add(k); });
    else M.f.forEach((f, fi) => { if (f.v.every((i) => vin[i])) this.sel.add(fi); });
    this.kaefig(); this.panel();
  }
  alles() {
    const M = this.mesh; if (!M || !this.modus) return; const n = this.modus === 1 ? M.p.length : this.modus === 2 ? kantenMap(M).size : M.f.length;
    if (this.sel.size >= n) this.sel = new Set(); else { this.sel = new Set(); if (this.modus === 1) M.p.forEach((_, i) => this.sel.add(i)); else if (this.modus === 2) kantenMap(M).forEach((e, k) => this.sel.add(k)); else M.f.forEach((_, i) => this.sel.add(i)); }
    this.kaefig(); this.panel();
  }
  keine() { this.sel = new Set(); this.kaefig(); this.panel(); }
  /* Flächen einer Gruppe wählen (Flächen-Modus) */
  waehleGruppe(gid, add) {
    const M = this.mesh; if (!M) return; if (this.modus !== 3) { this.cancel(); const o = this.modus; this.modus = 3; if (!o) this.sel = new Set(); else this.sel = new Set(); }
    if (!add) this.sel = new Set(); M.f.forEach((f, fi) => { if ((f.g | 0) === gid) this.sel.add(fi); }); this.kaefig(); this.panel(); this.status();
  }
  zuweisen(gid) {
    const M = this.mesh; if (!M || this.modus !== 3 || !this.sel.size) { this.toast(T("Erst im Flächen-Modus (3) Flächen wählen.", "Select faces in face mode (3) first."), true); return false; }
    this.sel.forEach((fi) => { if (M.f[fi]) M.f[fi].g = gid; }); this.rebuildObj(this.act); this.kaefig(); this.commit(); this.panel(); return true;
  }
  /* ---------- Proportional Editing und Gleiten ---------- */
  propSave() { this.h.saveUi && this.h.saveUi({ prop: { on: this.prop, r: this.propR, h: this.propH }, gleiten: this.gleiten }); }
  propToggle() { this.prop = !this.prop; this.propSave(); this.kaefig(); this.panel(); this.status(); }
  gleitenSetzen(on) { this.gleiten = on; this.propSave(); if (this.op && this.op.type === "G") this.bewegen(this.mouse.x, this.mouse.y, false); this.panel(); this.status(); }
  propFall(d) { const R = this.propR, r0 = this.propH * 0.95 * R; if (d <= r0) return 1; if (d >= R) return 0; const x = 1 - (d - r0) / (R - r0); return x * x * (3 - 2 * x); }
  propWeights(vs, pos) {
    const P = pos || this.mesh.p, out = []; if (!vs.size) return out; const sel = Array.from(vs).map((i) => P[i]), R = this.propR;
    P.forEach((p, i) => { if (vs.has(i)) return; let best = 1e9; for (const q of sel) { const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; } best = Math.sqrt(best); if (best < R) { const w = this.propFall(best); if (w > 0.001) out.push({ i: i, w: w }); } });
    return out;
  }
  propNeu() {
    const op = this.op; if (!op || !op.pv) return; const M = this.mesh;
    op.pv.forEach((q) => { M.p[q.i] = q.orig; });
    const base = M.p.map((p) => p.slice()); op.vs.forEach((i, j) => { base[i] = op.orig[j]; });
    op.pv = this.propWeights(new Set(op.vs), base).map((q) => ({ i: q.i, w: q.w, orig: M.p[q.i].slice() })); this.bewegen(this.mouse.x, this.mouse.y, false);
  }
  propKreis() {
    const r = this.propRing; if (!r) return; const on = this.prop && this.modus === 1 && (this.op ? (this.op.type === "G" || this.op.type === "S") : this.sel.size > 0) && !this.vorschau; r.visible = !!on; if (!on) { this.dirty = true; return; }
    let c; if (this.op && this.op.piv) { c = this.op.piv.clone(); if (this.op.type === "G" && this.op.dlt) c.add(this.op.dlt); } else { const vs = this.selVerts(); c = new THREE.Vector3(); vs.forEach((i) => c.add(this.vec(i))); c.multiplyScalar(1 / (vs.size || 1)); }
    r.position.copy(c); r.quaternion.copy(this.camera.quaternion); r.scale.setScalar(this.propR); this.dirty = true;
  }
  flaechenTris(M0, mir) { const Tr = []; M0.f.forEach((f) => dreiecke(M0, f).forEach((tr) => Tr.push(tr.map((i) => M0.p[i])))); if (mir) Tr.slice().forEach((tr) => Tr.push(tr.map((q) => [-q[0], q[1], q[2]]))); return Tr; }
  aufFlaeche(p, Tr) { let best = null, bd = Infinity; for (const tr of Tr) { const c = naechsterPunkt(p, tr[0], tr[1], tr[2]), d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2; if (d < bd) { bd = d; best = c; } } return best || p; }
  /* ---------- Verschieben / Skalieren / Drehen / Extrudieren ---------- */
  start(type, axis) {
    const M = this.mesh; if (!M) { this.toast(T("Erst ein Objekt wählen.", "Select an object first."), true); return false; }
    const ganz = this.modus === 0, vs = ganz ? new Set(M.p.map((_, i) => i)) : this.selVerts();
    if (!vs.size) { this.toast(T("Erst etwas auswählen.", "Select something first."), true); return false; }
    const piv = new THREE.Vector3(); vs.forEach((i) => piv.add(this.vec(i))); piv.multiplyScalar(1 / vs.size); if (ganz && this.mir) piv.x = 0;
    this.op = { type: type, axis: axis == null ? null : axis, vs: Array.from(vs), orig: Array.from(vs).map((i) => M.p[i].slice()), piv: piv, m0: { x: this.mouse.x, y: this.mouse.y }, ps: this.scr(piv), undo: this.hist[this.hi], val: 0, ganz: ganz || vs.size >= M.p.length, num: "" };
    if (this.prop && !ganz && (type === "G" || type === "S")) this.op.pv = this.propWeights(vs).map((q) => ({ i: q.i, w: q.w, orig: M.p[q.i].slice() }));
    this.zeigeAchse(); this.status(); return true;
  }
  zeigeAchse() {
    this.clear(this.helpG); const op = this.op; if (!op || op.axis == null) return;
    const a = op.axis instanceof THREE.Vector3 ? op.axis : AX[op.axis], c = op.axis instanceof THREE.Vector3 ? 0xFFA03A : AXC[op.axis];
    this.helpG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([op.piv.clone().addScaledVector(a, -3), op.piv.clone().addScaledVector(a, 3)]), new THREE.LineBasicMaterial({ color: c, depthTest: false })));
  }
  fixX(p, q) { return Math.abs(q[0]) < EPS_X ? 0 : Math.max(0, p[0]); }
  bewegen(x, y, ctrl) {
    const op = this.op, M = this.mesh, mir = this.mir, cam = this.camera, num = op.num !== "" && isFinite(parseFloat(op.num)) ? parseFloat(op.num) : null;
    if (op.type === "G" || op.type === "E") {
      let dlt = new THREE.Vector3();
      if (op.axis == null) {   // frei in der Bildebene auf Höhe des Mittelpunkts
        const r = this.rect(), ndc = (px, py) => new THREE.Vector3((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1, op.ps.z).unproject(cam);
        dlt = ndc(x, y).sub(ndc(op.m0.x, op.m0.y)); if (ctrl) dlt.set(Math.round(dlt.x * 200) / 200, Math.round(dlt.y * 200) / 200, Math.round(dlt.z * 200) / 200);
      } else {
        const a = op.axis instanceof THREE.Vector3 ? op.axis : AX[op.axis], s0 = op.ps, s1 = this.scr(op.piv.clone().add(a)), vx = s1.x - s0.x, vy = s1.y - s0.y, l2 = vx * vx + vy * vy || 1;
        let k = ((x - op.m0.x) * vx + (y - op.m0.y) * vy) / l2; if (ctrl) k = Math.round(k * 200) / 200; if (num != null) k = num / 100; op.val = k; dlt = a.clone().multiplyScalar(k);
      }
      if (op.ganz && mir && op.type === "G") dlt.x = 0;   /* gespiegelte Objekte bleiben auf der Spiegelebene */
      op.dlt = dlt;
      op.vs.forEach((i, j) => { const q = op.orig[j], p = [q[0] + dlt.x, q[1] + dlt.y, q[2] + dlt.z]; if (mir) p[0] = this.fixX(p, q); M.p[i] = p; });
      if (op.pv) op.pv.forEach((v) => { const q = v.orig, p = [q[0] + dlt.x * v.w, q[1] + dlt.y * v.w, q[2] + dlt.z * v.w]; if (mir) p[0] = this.fixX(p, q); M.p[v.i] = p; });
      if (op.type === "G" && this.gleiten && !op.ganz) {   /* auf der Oberfläche gleiten: die Form bleibt gleich */
        if (!op.tris) { const o0 = JSON.parse(op.undo).objs.find((q) => q.id === this.act); op.tris = this.flaechenTris(o0.mesh, mir); }
        const glei = (i, q) => { const p = this.aufFlaeche(M.p[i], op.tris); if (mir) p[0] = this.fixX(p, q); M.p[i] = p; };
        op.vs.forEach((i, j) => glei(i, op.orig[j])); if (op.pv) op.pv.forEach((v) => glei(v.i, v.orig));
      }
    } else if (op.type === "S") {
      const d0 = Math.hypot(op.m0.x - op.ps.x, op.m0.y - op.ps.y) || 1; let f = Math.hypot(x - op.ps.x, y - op.ps.y) / d0; if (ctrl) f = Math.round(f * 10) / 10; if (num != null) f = num; op.val = f;
      const c = [op.piv.x, op.piv.y, op.piv.z];
      op.vs.forEach((i, j) => { const q = op.orig[j], p = q.slice(); for (let k = 0; k < 3; k++) if (op.axis == null || op.axis === k) p[k] = c[k] + (q[k] - c[k]) * f; if (mir) p[0] = this.fixX(p, q); M.p[i] = p; });
      if (op.pv) op.pv.forEach((v) => { const q = v.orig, p = q.slice(), fw = 1 + (f - 1) * v.w; for (let k = 0; k < 3; k++) if (op.axis == null || op.axis === k) p[k] = c[k] + (q[k] - c[k]) * fw; if (mir) p[0] = this.fixX(p, q); M.p[v.i] = p; });
    } else if (op.type === "R") {
      const toCam = this.camera.position.clone().sub(op.piv).normalize(), a = op.axis == null ? toCam : AX[op.axis];
      const sa0 = Math.atan2(-(op.m0.y - op.ps.y), op.m0.x - op.ps.x), sa1 = Math.atan2(-(y - op.ps.y), x - op.ps.x); let dl = sa1 - sa0; while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
      let ang = dl * (a.dot(toCam) >= 0 ? 1 : -1); if (ctrl) ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12); if (num != null) ang = num * Math.PI / 180; op.val = ang;
      if (mir && op.ganz && !(op.axis === 0)) { op.val = 0; this.status(); this.rebuildObj(this.act); this.kaefig(); return; }   /* gespiegelte Objekte nur um X drehen */
      const c = [op.piv.x, op.piv.y, op.piv.z], av = [a.x, a.y, a.z];
      op.vs.forEach((i, j) => { const q = op.orig[j], p = drehePunkt(q, c, av, ang); if (mir) p[0] = this.fixX(p, q); M.p[i] = p; });
    }
    this.rebuildObj(this.act); this.kaefig(); this.status();
  }
  bestaetigen() {
    const op = this.op; if (!op) return; this.op = null; this.clear(this.helpG);
    if (op.type === "slide" || op.type === "loopdone") { this.commit(); this.rebuildObj(this.act); this.kaefig(); this.status(); this.panel(); return; }
    this.rebuildObj(this.act); this.kaefig(); this.commit(); this.status(); this.panel();
  }
  cancel() {
    const op = this.op; if (!op) return; this.op = null; this.clear(this.helpG);
    if (op.type === "loop") { this.status(); this.kaefig(); return; }
    if (op.type === "slide") { op.cuts.forEach((c) => this.setSlide(c, 0.5)); this.commit(); this.rebuildObj(this.act); this.kaefig(); this.status(); return; }
    this.restoreSnap(op.undo); if (op.type === "E") this.sel = new Set(op.sel0 || []);
    this.rebuildAll(); this.status(); this.panel();
  }
  restoreSnap(s) { const o = JSON.parse(s), d = this.doc; d.name = o.name; d.fwd = o.fwd; d.groups = o.groups; d.objs = o.objs; d.nextId = o.nextId; d.nextG = o.nextG; }
  achseAusRichtung(x, y, ctrl) {
    const op = this.op, m = op.mmb, dx = x - m.x, dy = y - m.y, l = Math.hypot(dx, dy);
    if (l < 14) { if (op.axis != null && !(op.axis instanceof THREE.Vector3)) this.bewegen(x, y, ctrl); return; }
    const sc = [0, 1, 2].map((k) => { const s1 = this.scr(op.piv.clone().add(AX[k])), vx = s1.x - op.ps.x, vy = s1.y - op.ps.y; return { k: k, vx: vx, vy: vy, len: Math.hypot(vx, vy) }; });
    const mx = Math.max.apply(null, sc.map((q) => q.len)) || 1; let best = null, bv = -1;
    sc.forEach((q) => { const v = q.len > 0 ? Math.abs((q.vx * dx + q.vy * dy) / (q.len * l)) * (0.35 + 0.65 * q.len / mx) : 0; if (v > bv) { bv = v; best = q.k; } });
    if (op.axis !== best) { op.axis = best; this.zeigeAchse(); } this.bewegen(x, y, ctrl);
  }
  achse(k) { const op = this.op; if (!op || op.type === "slide" || op.type === "loop") return; op.axis = op.axis === k ? null : k; op.num = ""; this.zeigeAchse(); this.bewegen(this.mouse.x, this.mouse.y, false); }
  extrudieren() {
    const M = this.mesh; if (!M || this.modus !== 3 || !this.sel.size) { this.toast(T("Erst im Flächen-Modus (3) Flächen auswählen.", "Select faces in face mode (3) first."), true); return; }
    const faces = Array.from(this.sel), n = new THREE.Vector3(); faces.forEach((fi) => { const v = flNormal(M, M.f[fi]); n.x += v[0]; n.y += v[1]; n.z += v[2]; });
    if (n.lengthSq() < 1e-9) n.set(0, 1, 0); n.normalize();
    const undo = this.hist[this.hi]; extrude(M, faces, this.mir);
    if (this.start("E", n)) { this.op.undo = undo; this.op.sel0 = faces; }
  }
  loeschen() {
    if (this.modus === 0) { if (this.act != null) this.objektLoeschen(this.act); return; }
    const M = this.mesh; if (!M || this.modus !== 3 || !this.sel.size) { this.toast(T("Erst im Flächen-Modus (3) Flächen auswählen.", "Select faces in face mode (3) first."), true); return; }
    loescheFlaechen(M, Array.from(this.sel)); this.sel = new Set(); this.rebuildObj(this.act); this.kaefig(); this.commit(); this.panel();
  }
  fuellen() {
    const M = this.mesh; if (!M || !this.modus) return; const sel = Array.from(this.selVerts());
    if (!sel.length) { this.toast(T("Erst einen Punkt oder eine Kante am Rand des Lochs wählen (Modus 1 oder 2), dann F.", "First select a vertex or edge on the rim of the hole (mode 1 or 2), then F."), true); return; }
    const neu = lochFuellen(M, sel, this.mir);
    if (!neu.length) { this.toast(T("Kein geschlossener Rand gefunden. Der Rand muss einen Ring ergeben (bei gespiegelten Objekten darf er an der Mitte offen sein).", "No closed rim found. The rim must form a ring (on mirrored objects it may be open at the centre)."), true); return; }
    this.modus = 3; this.sel = new Set(neu); this.rebuildObj(this.act); this.kaefig(); this.commit(); this.panel(); this.status(); this.toast(T("Loch gefüllt", "Hole filled"));
  }
  umdrehen() { const M = this.mesh; if (!M || this.modus !== 3 || !this.sel.size) { this.toast(T("Erst im Flächen-Modus (3) Flächen auswählen.", "Select faces in face mode (3) first."), true); return; } this.sel.forEach((fi) => M.f[fi].v.reverse()); this.rebuildObj(this.act); this.kaefig(); this.commit(); }
  // ---------- Loop Cut ----------
  loopStart() { if (!this.mesh || !this.editModus) { if (this.mesh) this.setModus(3); else return; } this.cancel(); this.op = { type: "loop", n: 1, ring: null }; this.status(); }
  loopVorschau(x, y) {
    const op = this.op, e = this.nearEdge(x, y, 40, this.xray); this.clear(this.helpG); op.ring = null; if (!e) return;
    const ring = kantenRing(this.mesh, e.a, e.b); if (!ring || !ring.e.length) return; op.ring = ring; op.edge = e;
    const pts = [];
    for (let k = 1; k <= op.n; k++) {
      const tt = k / (op.n + 1), P = ring.e.map(([u, v]) => this.vec(u).lerp(this.vec(v), tt));
      for (let i = 0; i < P.length - 1; i++) pts.push(P[i], P[i + 1]); if (ring.closed && P.length > 2) pts.push(P[P.length - 1], P[0]);
      if (P.length === 1) { const w = this.vec(ring.e[0][1]).sub(this.vec(ring.e[0][0])).multiplyScalar(0.02); pts.push(P[0].clone().sub(w), P[0].clone().add(w)); }
    }
    this.helpG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xF2D23C, depthTest: false })));
    if (this.mir) this.helpG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(-p.x, p.y, p.z))), new THREE.LineBasicMaterial({ color: 0xB89A2A, depthTest: false })));
    this.dirty = true;
  }
  loopSchneiden() {
    const op = this.op; if (!op.ring) return; const n = op.n, ring = op.ring, e = op.edge, M = this.mesh;
    const undo = this.hist[this.hi], ts = Array.from({ length: n }, (_, k) => (k + 1) / (n + 1)), cuts = loopCut(M, ring, ts);
    this.modus = 2; this.sel = new Set(); const E = kantenMap(M);
    for (let k = 0; k < n; k++) for (let i = 0; i < cuts.length; i++) { const j = (i + 1) % cuts.length; if (j === 0 && !ring.closed) break; const kk = ekey(cuts[i].ids[k], cuts[j].ids[k]); if (E.has(kk)) this.sel.add(kk); }
    this.clear(this.helpG);
    if (n === 1) { const st = cuts.find((c) => (c.u === e.a && c.v === e.b) || (c.u === e.b && c.v === e.a)) || cuts[0]; this.op = { type: "slide", cuts: cuts, ref: st, undo: undo }; this.rebuildObj(this.act); this.kaefig(); }
    else { this.op = null; this.rebuildObj(this.act); this.kaefig(); this.commit(); }
    this.status(); this.panel();
  }
  setSlide(c, tt) { const a = this.mesh.p[c.u], b = this.mesh.p[c.v]; this.mesh.p[c.ids[0]] = [a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, a[2] + (b[2] - a[2]) * tt]; }
  slide(x, y) {
    const op = this.op, sa = this.scr(this.vec(op.ref.u)), sb = this.scr(this.vec(op.ref.v)), vx = sb.x - sa.x, vy = sb.y - sa.y, l2 = vx * vx + vy * vy || 1;
    const tt = clamp(((x - sa.x) * vx + (y - sa.y) * vy) / l2, 0.03, 0.97); op.cuts.forEach((c) => this.setSlide(c, tt)); this.rebuildObj(this.act); this.kaefig();
  }
  // ---------- Objekte ----------
  objektHinzu(kind, opt) {
    this.cancel(); opt = Object.assign({}, opt); if (!opt.at) { const t = this.cam.t; opt.at = [Math.round(t.x * 1000) / 1000, Math.max(0, Math.round(t.y * 1000) / 1000), Math.round(t.z * 1000) / 1000]; }
    if (opt.g == null && this.h.aktiveGruppe) opt.g = this.h.aktiveGruppe();
    if (!opt.name) opt.name = KINDS[kind][AC.lang === "en" ? 1 : 0];
    const o = neuesObjekt(this.doc, kind, opt); this.act = o.id; this.modus = 0; this.sel = new Set(); this.rebuildObj(o.id); this.kaefig(); this.commit(); this.panel(); this.status(); return o;
  }
  objektLoeschen(id) {
    this.cancel(); const d = this.doc, i = d.objs.findIndex((o) => o.id === id); if (i < 0) return;
    d.objs.splice(i, 1); const m = this.objM.get(id); if (m) { this.solid.remove(m); m.geometry.dispose(); this.objM.delete(id); }
    this.act = d.objs.length ? d.objs[Math.min(i, d.objs.length - 1)].id : null; this.modus = 0; this.sel = new Set(); this.kaefig(); this.commit(); this.panel(); this.status();
  }
  objektKopie(id) {
    this.cancel(); const o = objektMitId(this.doc, id); if (!o) return null; const n = kopie(this.doc, o); this.act = n.id; this.modus = 0; this.sel = new Set(); this.rebuildObj(n.id); this.kaefig(); this.panel(); return n;
  }
  /* Eigenschaft des aktiven Objekts geändert (Name, Haken, Sichtbarkeit): neu zeichnen und merken */
  objektGeaendert(id) { const o = objektMitId(this.doc, id); if (!o) return; const m = this.objM.get(id); if (o.vis === false) { if (m) { this.solid.remove(m); m.geometry.dispose(); this.objM.delete(id); } } else this.rebuildObj(id); if (id === this.act) this.kaefig(); this.commit(); this.panel(); }
  geometrieGeaendert(id) { this.rebuildObj(id); if (id === this.act) { this.sel = new Set(); this.kaefig(); } this.commit(); this.panel(); }
  gruppenGeaendert() { this.rebuildAll(); this.commit(); this.panel(); }
  materialGeaendert() { this.matSync(); this.vorschauNeu(); }
  // ---------- Clipping-Vorschau ----------
  vorschauSetzen(on) {
    if (on === this.vorschau) return; this.cancel(); this.vorschau = on; this.clear(this.prevG);
    this.solid.children.forEach((m) => { m.visible = !on; });
    if (on) this.vorschauBauen(); this.kaefig(); this.panel(); this.status(); this.dirty = true;
  }
  vorschauNeu() { if (!this.vorschau) return; clearTimeout(this.vt); this.vt = setTimeout(() => { if (this.vorschau && !this.disposed) { this.vorschauBauen(); this.panel(); } }, 250); }
  vorschauBauen() {
    this.clear(this.prevG); let res; try { res = baueExport(this.doc, { fwd: "z" }); } catch (e) { console.error(e); this.toast(String(e.message || e), true); return; }
    this.prev = res;
    res.parts.forEach((p) => {
      const g = new THREE.Group(); if (p.pos) g.position.set(p.pos[0], p.pos[1], p.pos[2]);
      p.subs.forEach((s) => {
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(s.mesh.pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(s.mesh.nor, 3)); geo.setIndex(new THREE.BufferAttribute(s.mesh.idx, 1));
        const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(s.base[0], s.base[1], s.base[2], THREE.LinearSRGBColorSpace), roughness: s.rough, metalness: s.metal, side: THREE.FrontSide });
        if (s.emissive) { mat.emissive = new THREE.Color().setRGB(s.emissive[0], s.emissive[1], s.emissive[2], THREE.LinearSRGBColorSpace); }
        g.add(new THREE.Mesh(geo, mat));
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: 0x1b1d20, transparent: true, opacity: 0.35 })));
      });
      this.prevG.add(g);
    });
    this.dirty = true;
  }
  // ---------- Ansicht ----------
  ansicht(v) {
    const c = this.cam; if (v === "front") { c.yaw = Math.PI; c.pitch = 0.02; } else if (v === "back") { c.yaw = 0; c.pitch = 0.02; } else if (v === "side") { c.yaw = -Math.PI / 2; c.pitch = 0.02; } else if (v === "top") { c.yaw = Math.PI; c.pitch = 1.55; } else if (v === "free") { c.yaw = 2.35; c.pitch = 0.32; }
    this.dirty = true;
  }
  fit() {
    const box = new THREE.Box3(); this.doc.objs.forEach((o) => { if (o.vis === false) return; (o.mirror ? aufklappen(o.mesh) : o.mesh).p.forEach((q) => box.expandByPoint(new THREE.Vector3(q[0], q[1], q[2]))); });
    if (box.isEmpty()) { this.cam.t.set(0, 0.03, 0); this.cam.dist = 0.62; } else { const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), r = Math.max(0.05, s.length() / 2); this.cam.t.copy(c); this.cam.dist = Math.min(30, r / Math.sin(this.camera.fov * Math.PI / 360) * 1.15); }
    this.dirty = true;
  }
  kamera() {
    const c = this.cam, cam = this.camera, cp = Math.cos(c.pitch);
    cam.position.set(c.t.x + Math.sin(c.yaw) * cp * c.dist, c.t.y + Math.sin(c.pitch) * c.dist, c.t.z + Math.cos(c.yaw) * cp * c.dist); cam.lookAt(c.t);
    cam.near = Math.max(0.002, c.dist * 0.01); cam.far = Math.max(50, c.dist * 80); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (this.propRing && this.propRing.visible) { this.propRing.quaternion.copy(cam.quaternion); }
  }
  // ---------- Maus und Tasten ----------
  down(e) {
    this.mouse = { x: e.clientX, y: e.clientY }; const op = this.op; this.cv.focus();
    try { this.cv.setPointerCapture(e.pointerId); } catch (er) { /* kein Capture */ }
    if (op) {
      if (e.button === 2) { this.cancel(); return; }
      if (e.button === 1 && (op.type === "G" || op.type === "S" || op.type === "E" || op.type === "R")) { op.mmb = { x: e.clientX, y: e.clientY }; return; }
      if (e.button !== 0) { this.orbit = { x: e.clientX, y: e.clientY, pan: e.shiftKey }; return; }
      if (op.type === "loop") { this.loopSchneiden(); return; }
      this.bestaetigen(); return;
    }
    if (e.button === 1 || e.button === 2) { this.orbit = { x: e.clientX, y: e.clientY, pan: e.shiftKey }; return; }
    if (e.button === 0) this.lmb = { x: e.clientX, y: e.clientY, add: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, moved: false };
  }
  move(e) {
    if (!this.cv || this.disposed) return; this.mouse = { x: e.clientX, y: e.clientY };
    if (this.orbit) {
      const dx = e.clientX - this.orbit.x, dy = e.clientY - this.orbit.y; this.orbit.x = e.clientX; this.orbit.y = e.clientY;
      if (this.orbit.pan) { const cam = this.camera, k = this.cam.dist * 0.0016, rgt = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1); this.cam.t.addScaledVector(rgt, -dx * k).addScaledVector(up, dy * k); }
      else { this.cam.yaw -= dx * 0.008; this.cam.pitch = clamp(this.cam.pitch + dy * 0.006, -1.4, 1.56); }
      this.dirty = true; return;
    }
    const op = this.op;
    if (op && op.mmb && (op.type === "G" || op.type === "S" || op.type === "E" || op.type === "R")) { this.achseAusRichtung(e.clientX, e.clientY, e.ctrlKey); return; }
    if (op) { if (op.type === "loop") this.loopVorschau(e.clientX, e.clientY); else if (op.type === "slide") this.slide(e.clientX, e.clientY); else if (op.type === "G" || op.type === "S" || op.type === "E" || op.type === "R") this.bewegen(e.clientX, e.clientY, e.ctrlKey); return; }
    if (this.lmb) {
      const L = this.lmb; if (Math.hypot(e.clientX - L.x, e.clientY - L.y) > 5) L.moved = true;
      if (L.moved && L.alt) { const dx = e.clientX - L.x, dy = e.clientY - L.y; L.x = e.clientX; L.y = e.clientY; this.cam.yaw -= dx * 0.008; this.cam.pitch = clamp(this.cam.pitch + dy * 0.006, -1.4, 1.56); this.dirty = true; return; }
      if (L.moved && this.modus > 0) this.box(L.x, L.y, e.clientX, e.clientY);
    }
  }
  up(e) {
    if (this.op && this.op.mmb) { this.op.mmb = null; return; }
    if (this.orbit) { this.orbit = null; return; }
    const L = this.lmb; this.lmb = null; if (!L) return; this.box(null);
    if (L.moved && L.alt) return;
    if (L.moved && this.modus > 0) this.rahmen(L.x, L.y, e.clientX, e.clientY, L.add); else if (L.ctrl && this.modus > 0) this.bereich(e.clientX, e.clientY); else if (!L.moved) this.klick(e.clientX, e.clientY, L.add, L.alt);
  }
  box(x0, y0, x1, y1) {
    let b = this.host.querySelector(".wc-box"); if (x0 == null) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.className = "wc-box"; this.host.appendChild(b); }
    const r = this.host.getBoundingClientRect(); b.style.left = Math.min(x0, x1) - r.left + "px"; b.style.top = Math.min(y0, y1) - r.top + "px"; b.style.width = Math.abs(x1 - x0) + "px"; b.style.height = Math.abs(y1 - y0) + "px";
  }
  wheel(e) {
    if (this.op && this.op.type === "loop") { this.op.n = clamp(this.op.n + (e.deltaY < 0 ? 1 : -1), 1, 12); this.loopVorschau(this.mouse.x, this.mouse.y); this.status(); return; }
    if (this.op && this.op.pv) { this.propR = clamp(this.propR * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.003, 0.6); this.propSave(); this.propNeu(); this.status(); return; }
    this.cam.dist = clamp(this.cam.dist * Math.exp(e.deltaY * 0.0012), 0.03, 40); this.dirty = true;
  }
  key(e) {
    const c = e.code, ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && c === "KeyZ") { e.shiftKey ? this.redo() : this.undo(); return true; }
    if (ctrl && c === "KeyY") { this.redo(); return true; }
    if (ctrl && c === "KeyR") { if (this.vorschau) return true; this.loopStart(); return true; }
    if (c === "Escape") { if (this.op) this.cancel(); else this.keine(); return true; }
    if (c === "Enter" || c === "NumpadEnter") { if (this.op && this.op.type !== "loop") this.bestaetigen(); return true; }
    if (c === "Numpad1") { this.ansicht("front"); return true; } if (c === "Numpad3") { this.ansicht("side"); return true; } if (c === "Numpad7") { this.ansicht("top"); return true; } if (c === "Home") { this.fit(); return true; }
    if (this.vorschau) return false;
    if (this.op && this.op.pv && (c === "PageUp" || c === "PageDown")) { this.propR = clamp(this.propR * (c === "PageUp" ? 1.12 : 1 / 1.12), 0.003, 0.6); this.propSave(); this.propNeu(); this.status(); return true; }
    if (c === "KeyK" && !ctrl) { this.gleitenSetzen(!this.gleiten); return true; }
    if (c === "KeyO" && !ctrl && (!this.op || this.op.type === "G" || this.op.type === "S")) {
      this.propToggle();
      if (this.op && (this.op.type === "G" || this.op.type === "S")) { if (this.prop) { this.op.pv = []; this.propNeu(); } else { const M = this.mesh; (this.op.pv || []).forEach((q) => { M.p[q.i] = q.orig; }); this.op.pv = null; this.bewegen(this.mouse.x, this.mouse.y, false); } }
      return true;
    }
    if (this.op && (this.op.type === "G" || this.op.type === "S" || this.op.type === "E" || this.op.type === "R")) {
      const k = { KeyX: 0, KeyY: 1, KeyZ: 2 }[c]; if (k != null) { this.achse(k); return true; } if (c === "KeyG" || c === "KeyS" || c === "KeyR") return true;
      const ch = e.key; if (/^[0-9.\-]$/.test(ch) || ch === ",") { this.op.num += ch === "," ? "." : ch; this.bewegen(this.mouse.x, this.mouse.y, false); return true; }
      if (c === "Backspace") { this.op.num = this.op.num.slice(0, -1); this.bewegen(this.mouse.x, this.mouse.y, false); return true; }
    }
    if (this.op) return c === "Space";
    if (ctrl) return false;
    if (c === "Tab") { if (this.modus) this.setModus(0); else this.setModus(this.lastModus || 3); return true; }
    if (c === "Digit0") { this.setModus(0); return true; }
    if (c === "Digit1" || c === "Digit2" || c === "Digit3") { this.lastModus = +c.slice(5); this.setModus(+c.slice(5)); return true; }
    if (c === "KeyG") { this.start("G"); return true; } if (c === "KeyS") { this.start("S"); return true; } if (c === "KeyR") { this.start("R"); return true; } if (c === "KeyE") { this.extrudieren(); return true; }
    if (c === "KeyD" && e.shiftKey) { if (this.act != null) { const n = this.objektKopie(this.act); if (n) this.start("G"); } return true; }
    if (c === "KeyF") { this.fuellen(); return true; }
    if (c === "KeyX" || c === "Delete") { this.loeschen(); return true; }
    if (c === "KeyA") { if (e.altKey) this.keine(); else this.alles(); return true; }
    return false;
  }
  statusText() {
    const op = this.op;
    if (!this.doc) return ""; if (this.vorschau) return T("Clipping-Vorschau: so wird exportiert. Zum Bearbeiten die Vorschau ausschalten.", "Clipping preview: this is what gets exported. Switch the preview off to edit.");
    const gl = this.gleiten ? T("Gleiten AN (K) · ", "Glide ON (K) · ") : "";
    if (!op) return gl + (this.modus === 0 ? T("Objekt-Modus: Klick wählt ein Objekt · G verschieben · S skalieren · R drehen · Umschalt+D duplizieren · Entf löschen · 1/2/3 Punkte/Kanten/Flächen · Tab", "Object mode: click selects an object · G move · S scale · R rotate · Shift+D duplicate · Del delete · 1/2/3 vertices/edges/faces · Tab")
      : T("1/2/3 Auswahlmodus · G verschieben · S skalieren · R drehen · E extrudieren · Strg+R Loop Cut · X löschen · F Loch füllen · Tab Objekt-Modus · Rechte Maus: drehen · Umschalt+rechte Maus: verschieben · Rad: Zoom", "1/2/3 select mode · G move · S scale · R rotate · E extrude · Ctrl+R loop cut · X delete · F fill hole · Tab object mode · Right mouse: orbit · Shift+right mouse: pan · Wheel: zoom"));
    if (op.type === "loop") return T("Loop Cut: auf eine Kante zeigen · Mausrad: Anzahl ", "Loop cut: point at an edge · Wheel: count ") + op.n + T(" · Klick: schneiden · Esc: abbrechen", " · Click: cut · Esc: cancel");
    if (op.type === "slide") return T("Schnitt verschieben · Klick: fertig · Esc: Mitte", "Slide the cut · Click: done · Esc: centre");
    const ax = op.axis == null ? T("frei", "free") : op.axis instanceof THREE.Vector3 ? T("Normale", "normal") : AXN[op.axis];
    const v = op.type === "S" ? "×" + (op.val || 1).toFixed(2) : op.type === "R" ? (op.val * 180 / Math.PI).toFixed(1) + "°" : op.dlt ? "Δ " + ((op.axis == null ? op.dlt.length() : op.val) * 100).toFixed(2) + " cm" : "";
    return gl + T({ G: "Verschieben", S: "Skalieren", R: "Drehen", E: "Extrudieren" }[op.type], { G: "Move", S: "Scale", R: "Rotate", E: "Extrude" }[op.type]) + " · " + ax + " · " + v + (op.num ? " [" + op.num + "]" : "") + (op.pv ? " · " + T("Proportional ", "Proportional ") + (this.propR * 100).toFixed(1) + " cm" : "") + " · " + T("Klick/Enter: fertig · Rechtsklick/Esc: abbrechen · X/Y/Z: Achse · Zahl tippen", "Click/Enter: done · Right-click/Esc: cancel · X/Y/Z: axis · type a number");
  }
  stats() { let tr = 0, v = 0; this.doc.objs.forEach((o) => { if (o.vis === false) return; v += o.mesh.p.length; o.mesh.f.forEach((f) => { tr += Math.max(1, f.v.length - 2); }); }); return { tris: tr, verts: v }; }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf); clearTimeout(this.vt); this.ro.disconnect();
    this.cv.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); this.cv.removeEventListener("wheel", this.onWheel);
    [this.solid, this.cage, this.helpG, this.prevG, this.floor, this.marks, this.ruler, this.human].forEach((g) => this.clear(g)); this.mats.forEach((m) => m.dispose()); if (this.env) this.env.dispose();
    this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* leer */ } if (this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
  }
}
