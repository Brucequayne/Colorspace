// ===== world.js · Welt = Gelände + Straßen + Vegetation + Häuser + Umgebung (aus Poly Racer, Häuser seit Leaarn v0.1) =====
// Seit v0.13 mehrere Straßen (roads). Die Hauptstrecke (road) ist der erste Rundkurs, sonst die längste Straße.
import * as THREE from "three";
import { GQ } from "ef/grafikwerte.js";
import { fbm, rng, clamp, lerp, smooth } from "ef/core.js";
import { Terrain, MAP_STD, rasterFuer, ASPHALT } from "ef/terrain.js";
import { Welt } from "ef/welt.js";   /* Welt aus Kacheln (v0.20) */
import { Road, ledTick, TYPEN, GRID } from "ef/road.js";
import { Vegetation, TYPES } from "ef/vegetation.js";
import { HouseInst } from "ef/houses.js";
import { houseDef } from "ef/haeuser.js";
import { Objekte } from "ef/objekte.js";
import { normRace, raceOut } from "ef/race.js";   // Rennstrecke (seit Raycrr v0.12)
import { Bauten } from "ef/bauten.js";   // Gebäude-Pinsel (seit v0.15)
import { analyse, normAirport, airportOut, inPoly } from "ef/airport.js";   // Flughäfen (seit v0.16)
import { Stadt } from "ef/stadt.js"; import { Stadtnetz } from "ef/strassennetz.js"; import { nachtTick } from "ef/nachtfenster.js";   /* Städte mit Straßennetz (v0.77) */
import { Wasser } from "ef/wasser.js";   // Wasserspiegel (seit v0.17.6)   // kosmetische Städte (seit v0.17)
import { istRollfeld } from "ef/rollfeld.js";
import { buildJunctions, junctionMeshes, jQuery, jCarve, jDist, jRand } from "ef/junction.js";

// Haftung (mu) und Rollwiderstand je Untergrund. Reihenfolge wie LAYERS in terrain.js
const SURF = [[0.62, 0.05], [0.58, 0.05], [0.55, 0.06], [0.58, 0.06], [0.6, 0.04], [0.45, 0.09], [0.85, 0.02], [0.35, 0.05], [0.6, 0.06], [1.35, 0.013]];   /* 9 = gemalter Asphalt (v0.67) */

export class World {
  constructor(engine) {
    this.engine = engine;
    this.terrain = new Terrain();
    this.roads = []; this.roadGroup = new THREE.Group();
    this.airports = []; this.apInfo = []; this.apGroup = new THREE.Group(); this.roadGroup.add(this.apGroup);   // Flughafen-Zonen, Auswertung, aufgemalte Nummern (v0.16)
    this.water = new Wasser(engine, this.roadGroup); this.water.hAt = (x, z) => this.terrain.heightAt(x, z); this.stadt = new Stadt(this); this.roadGroup.add(this.stadt.group); this.netz = new Stadtnetz(this); this.roadGroup.add(this.netz.group); this.terrain.onRebuild = () => { this.stadt.dirty(); this.netz.dirty(); this.water.dirty(); this.engine.fern && this.engine.fern.dirty(); };   /* kosmetische Städte (v0.17) */
    this.junctions = []; [this.jmesh, this.jwmesh] = junctionMeshes(); this.roadGroup.add(this.jmesh); this.roadGroup.add(this.jwmesh);   // Kreuzungen (seit v0.19.8)
    this.veg = new Vegetation(this);
    this.bauten = new Bauten(this);
    this.env = { time: 14, fog: 20, view: 16000, wind: 35, windDir: 40, wOn: false, wY: 0, wCol: "#2E6F8E", wRef: 60 };   /* Sichtweite für den Flugzeug-Maßstab (seit v0.15.4, vorher 1400 m) */
    this.name = "Hub";
    this.houses = []; this.houseGroup = new THREE.Group();
    this.objs = new Objekte(this);   // Objekte (seit v0.19): Straßenlaternen …
    this.terrain.carve = (x, z, b, c) => this.carve(x, z, b, c); this.terrain.carveVor = (an) => this.carveVor(an);
    this.addRoad();
    engine.scene.add(this.terrain.group); engine.scene.add(this.roadGroup); engine.scene.add(this.veg.group); engine.scene.add(this.houseGroup); engine.scene.add(this.objs.group);
    this.n = new THREE.Vector3();
    engine.spWelt = this.spiegelWelt();   /* was sich im Wasser spiegelt (v0.71) */
    engine.occluder = (o, d) => this.sunBlocked(o, d);   // Linsenreflex nur bei freier Sicht zur Sonne (seit v0.21.1)
  }
  /* Teile der Welt für spiegel.js. was: 1 = nur Gelände, 2 = dazu Straßen, Gebäude, Objekte und Flugzeuge, 3 = dazu Bäume und Felsen (ohne Gras und Kleinkram). um = Umkreis für alles außer dem
     Gelände (m): was weiter weg steht, sieht man im Spiegelbild nicht. Die Liste wird alle 0,4 s neu gemacht */
  spiegelWelt() {
    const me = this, S = new THREE.Sphere();
    const nahe = (G, R, c, L) => { const l = Array.isArray(G) ? G : G.children; for (let i = 0; i < l.length; i++) { const m = l[i]; if (!m.visible) continue; if (m.isMesh) { if (m === me.water.mesh || !m.geometry) continue; if (m.isInstancedMesh) { if (!m.count) continue; if (!m.boundingSphere) m.computeBoundingSphere(); S.copy(m.boundingSphere); } else { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); S.copy(m.geometry.boundingSphere); } S.applyMatrix4(m.matrixWorld); if (S.center.distanceTo(c) - S.radius < R) L.push(m); } else if (m.position.x || m.position.z ? Math.hypot(m.position.x - c.x, m.position.z - c.z) < R + 150 : true) L.push(m); } };
    return {
      wasser: this.water, kinder(was, um, alle) {
        const L = [me.terrain.group]; if (was < 2) return L; const c = me.engine.camera.position, t = performance.now(), k = was + "," + um;
        if (!this.L || t - this.lT > 400 || k !== this.lK) { this.lT = t; this.lK = k; const l = this.L = []; [me.roadGroup, me.houseGroup, me.objs.group, me.bauten.group].forEach((G) => nahe(G, um, c, l)); if (was > 2) nahe(me.veg.grosse(), um, c, l); }
        this.L.forEach((m) => { if (m.parent) L.push(m); }); const G = [me.terrain.group, me.roadGroup, me.veg.group, me.houseGroup, me.objs.group, me.bauten.group]; alle.forEach((o) => { if (o.isGroup && o.visible && G.indexOf(o) < 0 && o !== me.engine.sunDisc) L.push(o); }); return L;   /* Rest: Flugzeuge, Figuren. Den Glanz der Sonne rechnet das Wasser selbst */
      },
      vor() { this.wv = me.water.mesh.visible; me.water.mesh.visible = false; }, nach() { me.water.mesh.visible = this.wv; }
    };
  }
  // Ist die Sonne von hier aus verdeckt? Strahl über das Gelände und die Häuser (Bäume zählen nicht)
  sunBlocked(o, d) {
    if (!this.terrain.group.visible) return false;
    for (let t = 1.5, st = 1; t < 500; t += st, st = t < 60 ? 1 : 4) {
      const x = o.x + d.x * t, z = o.z + d.z * t, y = o.y + d.y * t;
      if (this.terrain.heightAt(x, z) > y) return true;
      if (t < 80) for (const h of this.houses) if (y < h.e.y + h.b.top && h.contains(x, z, 0)) return true;
      if (y > 400) break;
    }
    return false;
  }
  // ---------- Häuser (Leaarn) ----------
  // Eintrag: { k: "starter" | "lokal", d: Hausdaten (nur lokal), x, z, y (Bodenhöhe), a (Drehung in Grad), home (Spielstart) }
  addHouse(e) { const h = new HouseInst(e, houseDef(e)); this.houses.push(h); this.houseGroup.add(h.root); return h; }
  removeHouse(h) { const i = this.houses.indexOf(h); if (i < 0) return; this.houses.splice(i, 1); h.dispose(); }
  setHouses(list) { this.houses.slice().forEach((h) => this.removeHouse(h)); (list || []).forEach((e) => this.addHouse(Object.assign({}, e))); }
  houseAt(x, z, m) { for (const h of this.houses) if (h.contains(x, z, m || 0)) return h; return null; }
  inHouse(x, z, m) { return !!this.houseAt(x, z, m); }
  onPlot(x, z, m) { for (const h of this.houses) if (h.onPlot(x, z, m || 0)) return true; return false; }
  home() { return this.houses.find((h) => h.e.home) || this.houses[0] || null; }
  // nach Verschieben/Setzen: Gelände darunter ebnen, Pflanzen im Haus entfernen
  housesChanged() { this.terrain.recalc(); this.terrain.rebuild(); this.veg.clearRoad(); this.veg.refresh(true); }
  // ---------- Straßen ----------
  addRoad(o) {
    const r = new Road(); r.world = this; r.base = (x, z) => this.terrain.heightAt(x, z, true);
    if (o) r.fromJSON(o); else { r.closed = false; }
    this.roads.push(r); this.roadGroup.add(r.mesh); this.roadGroup.add(r.bmesh); this.roadGroup.add(r.wmesh); this.roadGroup.add(r.ledGroup); return r;
  }
  removeRoad(r) {
    const i = this.roads.indexOf(r); if (i < 0) return;
    this.roads.splice(i, 1); this.roadGroup.remove(r.mesh); this.roadGroup.remove(r.bmesh); this.roadGroup.remove(r.wmesh); this.roadGroup.remove(r.ledGroup); r.mesh.geometry.dispose(); r.bmesh.geometry.dispose(); r.wmesh.geometry.dispose();
  }
  setRoads(list) { this.roads.slice().forEach((r) => this.removeRoad(r)); (list && list.length ? list : [{ pts: [], closed: false }]).forEach((o) => this.addRoad(o)); }
  // Hauptstrecke (Start der Testfahrt): erster Rundkurs, sonst die längste Straße
  get road() {
    let best = null; for (const r of this.roads) if (r.pts.length > 1 && r.closed) return r;
    for (const r of this.roads) if (!best || r.len > best.len) best = r;
    return best || this.roads[0];
  }
  // Abzweigungen: Enden mit j bekommen die Höhe der Straße, in die sie münden
  snapJoins() {
    let ch = false;
    for (const r of this.roads) {
      const n = r.pts.length; if (n < 2 || r.closed) continue;
      [0, n - 1].forEach((k) => {
        const p = r.pts[k]; if (!p.j) return;
        for (const o of this.roads) { if (o === r || o.S.length < 2) continue; const q = o.query(p.x, p.z); if (q && Math.abs(q.h - p.y) < 3) { if (Math.abs(q.h - p.y) > 0.01) { p.y = q.h; ch = true; } break; } }
      });
    }
    return ch;
  }
  buildRoads() {
    this.roads.forEach((r) => { r.jz = []; r.jEnd = [false, false]; r.sample(); });
    if (this.snapJoins()) this.roads.forEach((r) => r.sample());
    const main = this.road; this.roads.forEach((r) => { r.main = r === main; r.markBridges(); });
    this.junctions = buildJunctions(this.roads, this.jmesh, this.jwmesh);   // Kreuzungen zuerst: sie legen fest, wo die Straßen ausgespart werden
    this.roads.forEach((r) => r.buildMesh());
    analyse(this);   /* Flughäfen: Pisten und Parkplätze erkennen und benennen (v0.16) */
  }
  airportsChanged() { analyse(this); }
  onJunction(x, z, y) { for (const J of this.junctions) { const q = jQuery(J, x, z); if (q && Math.abs(q.h - y) < 0.8) return true; } return false; }
  // Gelände unter allen Straßen: Aufschütten/Abtragen der Straße mit dem größten Einfluss, danach alles Abtragen (Brücken, ohne Anpassung)
  /* v0.68: Vor einer großen Rechnung merken, in welchen 256-m-Feldern überhaupt Straßen, Kreuzungen, Häuser oder Gebäude liegen. Überall sonst bleibt die Grundhöhe, ohne alles abzufragen */
  carveVor(an) {
    if (!an) { this.cbl = null; return; } const G = 256; let M; const feld = (x0, z0, x1, z1) => { for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) M.add((i + 4096) * 8192 + j + 4096); };
    this.roads.forEach((r) => { if (r.S.length < 2 || (r._cb && r._cb.S === r.S && r._cb.f === r.fall && r._cb.g === r.grid)) return; M = new Set(); for (const k of r.grid.keys()) { const x = (Math.floor(k / 16384) - 8192) * GRID, z = (k % 16384 - 8192) * GRID; M.add((Math.floor(x / G) + 4096) * 8192 + Math.floor(z / G) + 4096); } r._cb = { S: r.S, f: r.fall, g: r.grid, M: M }; });   /* je Straße gemerkt; Felder von 16 m liegen immer ganz in einem 256-m-Feld */
    M = this.cbl = new Set(); this.roads.forEach((r) => { if (r.S.length > 1) r._cb.M.forEach((k) => M.add(k)); });
    this.junctions.forEach((J) => { const m = 4 + (J.fall || 0); feld(J.box[0] - m, J.box[1] - m, J.box[2] + m, J.box[3] + m); });
    this.houses.forEach((h) => feld(h.e.x - 160, h.e.z - 160, h.e.x + 160, h.e.z + 160)); if (this.objs) this.objs.list.forEach((o) => feld(o.e.x - 160, o.e.z - 160, o.e.x + 160, o.e.z + 160));
  }
  carve(x, z, b, cell) {
    if (this.cbl && !this.cbl.has((Math.floor(x / 256) + 4096) * 8192 + Math.floor(z / 256) + 4096)) return b;
    let best = null, lo = Infinity;
    for (const r of this.roads) {
      if (r.S.length < 2) continue; const c = r.carve(x, z, cell || this.terrain.cell); if (!c) continue;
      if (c.lo) { if (c.h < lo) lo = c.h; } else if (!best || (c.under && !best.under) || (c.under && best.under ? c.h < best.h : !best.under && (c.w > best.w || (c.w === best.w && c.h > best.h)))) best = c;   // unter einer Fahrbahn wird immer abgesenkt (seit v0.19.8), sonst stärkster Einfluss
    }
    let h = b; if (best) h = best.w >= 1 ? best.h : lerp(b, best.h, best.w);
    // Kreuzungen (seit v0.19.8): drinnen versteckt, am Rand bündig; stärkster Einfluss gewinnt
    let J = null; for (const k of this.junctions) { const c = jCarve(k, x, z); if (c && (!J || c.inside || (!J.inside && c.w > J.w))) J = c; if (J && J.inside) break; }
    if (J) { if (J.inside) h = J.h; else if (best && best.under && !this.junctions.some((k) => k.arms.some((a) => a.r === best.road))) h = Math.min(h, J.h); else h = lerp(h, J.h, J.w); }
    h = Math.min(h, lo);
    // Häuser: Grundfläche eben auf Haushöhe, weicher Übergang (stärkster Einfluss gewinnt)
    let hb = null; for (const hs of this.houses) { const c = hs.carve(x, z); if (c && (!hb || c.w > hb.w)) hb = c; }
    if (hb) h = lerp(h, hb.h, hb.w);
    const ob = this.objs ? this.objs.carve(x, z) : null; if (ob) h = lerp(h, ob.h, ob.w);   // Box-Gebäude (seit Raycrr v0.13)
    return h;
  }
  // Abstand zur nächsten Fahrbahnkante (negativ = auf der Fahrbahn), Infinity wenn keine Straße in der Nähe
  // seit v0.19.8: hinter dem Straßenende zählt der Abstand zum Ende, in Kreuzungen der Abstand zur Kreuzungsfläche
  /* nur Flughafen-Flächen (Piste, Rollweg, Parkplatz): dort steht nie Gras, auch kein frei gemaltes (v0.39.2) */
  feldDist(x, z) { let d = Infinity; for (const J of this.junctions) if (J.feld) d = Math.min(d, jDist(J, x, z)); for (const r of this.roads) { if (!istRollfeld(r)) continue; const q = r.nearest(x, z); if (!q || q.over > 0 || q.br || (r.jz.length && r.inZone(q.dist))) continue; d = Math.min(d, Math.abs(q.d) - q.w / 2); } return d; }
  /* v0.77: dazu die Straßen der Städte (strassennetz.js), damit dort weder Gras noch Bäume noch Häuser stehen */
  roadDist(x, z) { const a = this.roadDist0(x, z); return this.netz.bb ? Math.min(a, this.netz.dist(x, z)) : a; }
  roadDist0(x, z) {
    let d = Infinity;
    for (const r of this.roads) { if (r.S.length < 2) continue; const q = r.nearest(x, z); if (!q || (r.jz.length && r.inZone(q.dist))) continue; const lat = Math.abs(q.d) - q.w / 2 - q.walk; d = Math.min(d, q.over > 0 ? Math.hypot(Math.max(0, lat), q.over) : lat); }
    for (const J of this.junctions) d = Math.min(d, jDist(J, x, z));
    return d;
  }   // Gehweg zählt zur Straße (seit v0.16)
  // Boden unter (x, z) für die Physik: Fahrbahn hat Vorrang, sonst Gelände mit seiner Bodenart
  // y (seit v0.12): Höhe des abfragenden Punkts – wer unter einer Brücke fährt, bekommt das Gelände, nicht die Brücke
  // Mehrere Straßen übereinander: die höchste Fahrbahn, die nicht über dem abfragenden Punkt liegt
  ground(x, z, out, y) {
    const o = out || {};
    if (this.objs && this.objs.hl.length) { const b = this.objs.boden(x, z); if (b != null && (y == null || y > b - 1.6)) { o.h = b; o.n = (this.nH || (this.nH = new THREE.Vector3())).set(0, 1, 0); o.mu = 1.35; o.rr = 0.013; o.kind = "halle"; return o; } }   /* Boden im Spieler-Hangar (v0.43) */
    const th = this.terrain.heightAt(x, z); let r = null;
    for (const rd of this.roads) {
      if (rd.S.length < 2) continue; const q = rd.query(x, z); if (!q || q.h <= th - 0.6) continue;
      if (y != null && y < q.h - 1.6) continue;   // Fahrbahn liegt deutlich über dem Punkt (Brücke darüber)
      if (!r || q.h > r.h) r = Object.assign({}, q);
    }
    for (const J of this.junctions) { const q = jQuery(J, x, z); if (!q || q.h <= th - 0.6 || (y != null && y < q.h - 1.6)) continue; if (!r || q.h > r.h) r = q; }   // Kreuzungen (seit v0.19.8)
    if (r) { o.h = r.h; o.n = r.n; o.mu = r.kind === "curb" ? 1.22 : 1.35; o.rr = 0.013; o.kind = r.kind; return o; }   // Asphalt seit v0.11 35 % griffiger
    o.h = th; o.n = this.terrain.normalAt(x, z, this.n);
    { let R = null; for (const rd of this.roads) { if (rd.S.length < 2) continue; const k = rd.saum(); if (k && (!R || k.s < R.s)) R = k; } for (const J of this.junctions) { const k = jRand(J, x, z); if (k && (!R || k.s < R.s)) R = k; } if (R && Math.abs(R.h - th) < 0.8 && (y == null || y > R.h - 1.6)) o.h = lerp(R.h, th, smooth(R.s / 1.5)); }   /* weicher Rand (v0.39.2) */
    const L = this.terrain.layerAt(x, z); o.mu = SURF[L][0]; o.rr = SURF[L][1]; o.kind = L === ASPHALT ? "asphalt" : "terrain"; return o;   /* gemalter Asphalt trägt wie eine Piste: kein Einsinken (v0.67) */
  }
  setEnv(o) { Object.assign(this.env, o || {}); this.engine.setEnv({ time: this.env.time, fog: this.env.fog, view: this.env.view }); this.water.set(this.env); this.terrain.waterU.value = this.env.wOn ? +this.env.wY || 0 : -1e9; }
  // Nach Änderungen an der Straße: Netz, Gelände-Einbettung, Pflanzen auf der Straße entfernen
  roadChanged() {
    /* v0.30.2: nur dort neu rechnen, wo sich eine Straße geändert hat (alter und neuer Kasten jeder geänderten Straße).
       Vorher wurde bei jedem gesetzten Punkt das ganze Gelände aller Kacheln neu eingebettet und jede Pflanze geprüft (Hauptkarte: ~5 s je Klick). */
    const alt = this._rs; this.buildRoads(); const neu = this.roadSig();
    if (!alt) { this.terrain.recalc(); this.terrain.rebuild(); this.veg.clearRoad(); this.veg.refresh(false); return; }
    const boxes = [], R = 20;
    neu.forEach((v, r) => { const o = alt.get(r); if (o && o.s === v.s) return; if (v.bb) boxes.push(v.bb); if (o && o.bb) boxes.push(o.bb); });
    alt.forEach((o, r) => { if (!neu.has(r) && o.bb) boxes.push(o.bb); });
    /* überlappende Kästen zusammenlegen */
    const B = boxes.map((b) => [b[0] - R, b[1] - R, b[2] + R, b[3] + R]);
    for (let hit = true; hit;) { hit = false; for (let a = 0; a < B.length && !hit; a++) for (let c = a + 1; c < B.length && !hit; c++) { const P = B[a], Q = B[c]; if (P[0] <= Q[2] && Q[0] <= P[2] && P[1] <= Q[3] && Q[1] <= P[3]) { B[a] = [Math.min(P[0], Q[0]), Math.min(P[1], Q[1]), Math.max(P[2], Q[2]), Math.max(P[3], Q[3])]; B.splice(c, 1); hit = true; } } }
    B.forEach((b) => { this.terrain.recalcWorld(b); this.veg.clearRoad(b); this.veg.markHeights(b[0], b[1], b[2], b[3]); });
    this.veg.refresh(false);
  }
  /* Kennung und Kasten jeder Straße (für roadChanged) */
  roadSig() { const m = new Map(); this.roads.forEach((r) => m.set(r, { s: JSON.stringify(r.toJSON()), bb: r.S.length > 1 && isFinite(r.bb[0]) ? r.bb.slice() : null })); this._rs = m; return m; }
  /* Ganze Map als Text (v0.30.2): die Pflanzen (bei großen Maps 20+ MB) werden nur neu in Text gewandelt, wenn sie sich geändert haben */
  toText() { return JSON.stringify(this.toJSON()); }
  // ---------- Rückgängig und Speichern in Blöcken (v0.39) ----------
  /* alles Kleine (Straßen, Umgebung, Häuser, Flughäfen, Stadt, Rennen) ohne Gelände, Pflanzen, Gebäude und Objekte */
  kleinJSON(ohneNetz) { const rs = this.roads.filter((r) => r.pts.length > 1); return { v: 1, std: this.std || undefined, name: this.name, env: this.env, road: this.road.toJSON(), roads: rs.map((r) => r.toJSON()), houses: this.houses.map((h) => houseOut(h.e)), airports: this.airports.length ? this.airports.map(airportOut) : undefined, stadt: this.stadt.isEmpty() ? undefined : this.stadt.toJSON(), netz: ohneNetz || this.netz.isEmpty() ? undefined : this.netz.toJSON(), race: raceOut(this.race) }; }
  gelaendeStand() { const T = this.terrain; return this.tiled ? Array.from(T.tiles.values()).map((t) => ({ i: t.wi, j: t.wj, t: t.stand() })) : [{ i: -99, j: -99, t: T.stand() }]; }
  /* Stand der ganzen Map: geteilt mit dem laufenden Zustand, kostet nur die geänderten Teile */
  /* v0.77: Städte getrennt vom Rest, ihr Rückgängig baut nicht die ganze Map neu */
  netzText() { return this.netz.isEmpty() ? "" : JSON.stringify(this.netz.toJSON()); }
  netzFrei(C) { const b = C && C.M ? null : C, N = this.netz; if (!b && !N.bb) { this.veg.proc.reset(); return; } const q = b || N.bb, x = (q[0] + q[2]) / 2, z = (q[1] + q[3]) / 2, r = Math.hypot(q[2] - q[0], q[3] - q[1]) / 2 + 30; this.veg.eraseWhere(x, z, r, (a, c) => N.dist(a, c) < 1.3); this.veg.proc.resetBox(q[0] - 40, q[1] - 40, q[2] + 40, q[3] + 40); }
  stand() { return { n: this.netzText(), k: JSON.stringify(this.kleinJSON(true)), o: JSON.stringify(this.objs.toJSON()), p: JSON.stringify(this.veg.klein()), T: this.gelaendeStand(), B: this.bauten.stand(), V: this.veg.stand() }; }
  /* Zurück zu Stand S (C = jetziger Stand). Gebäude, Pflanzen und Objekte: nur die Unterschiede. Straßen oder Gelände geändert: Netze der Map neu */
  standHolen(S, C) {
    const gT = S.T.length === C.T.length && S.T.every((a, i) => { const b = C.T[i]; return a.i === b.i && a.j === b.j && a.t === b.t; });
    /* nur Höhen oder Bodenarten anders (gleiche Kacheln, gleiche Straßen, keine feinen Flughafen-Farben): nur das geänderte Rechteck neu */
    const lokal = !gT && S.k === C.k && S.T.length === C.T.length && S.T.every((a, i) => { const b = C.T[i]; return a.i === b.i && a.j === b.j && a.t.res === b.t.res && a.t.size === b.t.size && (a.t.pf === b.t.pf || JSON.stringify(a.t.pf.map((q) => [q.x0, q.z0, q.nx, Array.from(q.pt)])) === JSON.stringify(b.t.pf.map((q) => [q.x0, q.z0, q.nx, Array.from(q.pt)]))); }), voll = (!gT && !lokal) || S.k !== C.k;
    if (lokal) S.T.forEach((a, i) => {
      const A = a.t, B = C.T[i].t; if (A === B) return; const t = a.i < -50 ? this.terrain : this.terrain.tile(a.i, a.j), n = t.n; let i0 = n, j0 = n, i1 = -1, j1 = -1;
      for (let j = 0, k = 0; j < n; j++) for (let q = 0; q < n; q++, k++) if (A.h[k] !== B.h[k] || A.p[k] !== B.p[k]) { if (q < i0) i0 = q; if (q > i1) i1 = q; if (j < j0) j0 = j; if (j > j1) j1 = j; }
      t.h.set(A.h); t.paint.set(A.p); t._st = A; if (i1 < 0) return; i0--; j0--; i1++; j1++; t.recalc(i0, j0, i1, j1); t.rebuild(i0, j0, i1, j1);
      const w = t.boxToWorld([i0, j0, i1, j1]); this.veg.heightsChanged(w[0], w[1], w[2], w[3]); this.bauten.boxNeu(w[0], w[1], w[2], w[3]);
    }); else if (!gT) {
      if (S.T[0] && S.T[0].i < -50) {   /* -99 = einzelnes Gelände; -1 ist seit v0.67 eine echte Kachel */ if (this.tiled) this.toSingle(S.T[0].t.size, S.T[0].t.res); this.setTerrain(S.T[0].t.size, S.T[0].t.res); this.terrain.setzeStand(S.T[0].t); }
      else { const W = this.toTiled(); Array.from(W.tiles.values()).forEach((t) => { if (!S.T.some((q) => q.i === t.wi && q.j === t.wj)) W.entferne(t.wi, t.wj); }); S.T.forEach((q) => { let t = W.tile(q.i, q.j); if (!t || t.size !== q.t.size || t.res !== q.t.res) t = W.setze(q.i, q.j, q.t.size, q.t.res); if (t.stand() !== q.t) t.setzeStand(q.t); }); }
    }
    if (S.k !== C.k) { const o = JSON.parse(S.k); this.name = o.name || "Map"; this.std = o.std || null; Object.assign(this.env, o.env || {}); this.setHouses(o.houses || []); this.setRoads(o.roads && o.roads.length ? o.roads : [o.road || { pts: [] }]); this.race = normRace(o.race); this.airports = (o.airports || []).map(normAirport); this.stadt.fromJSON(o.stadt); }
    if (S.n !== C.n) { const a = this.netz.bb; this.netz.fromJSON(S.n ? JSON.parse(S.n) : []); [a, this.netz.bb].forEach((b) => b && this.veg.proc.resetBox(b[0] - 40, b[1] - 40, b[2] + 40, b[3] + 40)); }
    this.bauten.holen(S.B); this.veg.holen(S.V); if (S.p !== C.p) this.veg.fromJSON(JSON.parse(S.p), { keepInst: true, noRefresh: true }); if (S.o !== C.o) this.objs.fromJSON(JSON.parse(S.o));
    if (voll) this.rebuildAll();
  }
  terrainChanged(box) {
    if (box) { this.terrain.recalc(box[0], box[1], box[2], box[3]); this.terrain.rebuild(box[0], box[1], box[2], box[3]); }
    else { this.terrain.recalc(); this.terrain.rebuild(); }
    if (box && this.terrain.boxToWorld) { const q = this.terrain.boxToWorld(box); this.bauten.boxNeu(q[0], q[1], q[2], q[3]); } else this.bauten.dirty = true;   /* Häuser auf die neue Geländehöhe (v0.39: nur im geänderten Rechteck) */
  }
  /* v0.68: Pinsel hat das Rechteck q (Weltmeter) geändert; das Netz folgt in den nächsten Bildern. nurFarbe: nur Bodenart */
  gelaendeRect(q, nurFarbe) { if (nurFarbe) { this.terrain.rebuildWorld(q, true); return; } this.terrain.recalcWorld(q, true); this.bauten.boxNeu(q[0], q[1], q[2], q[3]); }
  // Detail-Flächen für die Flughafen-Zonen (seit v0.16.1): Umriss + 150 m (mindestens 2 grobe Zellen) Rand
  zonePatches() { const T = this.terrain, pad = Math.max(150, T.cell * 2); T.setPatches((this.airports || []).filter((a) => a.poly.length >= 3).map((a) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; a.poly.forEach((p) => { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }); return [x0 - pad, z0 - pad, x1 + pad, z1 + pad]; })); }
  // Zonen geändert (Editor): Detail-Flächen neu, Gelände und Pflanzen neu
  zonesChanged() { this.veg.proc.reset(); this.zonePatches(); analyse(this); this.terrain.recalc(); this.terrain.rebuild(); this.veg.refresh(true); this.bauten.dirty = true; }
  // Zone einebnen (seit v0.16.1): Gelände in der Zone auf Höhe H (weicher Übergang über M Meter nach außen),
  // alle Pisten/Rollwege/Parkspots mit Punkten in der Zone (oder bis 40 m davor) auf H + 0,15 m
  zoneHeight(a) {
    let s = 0, n = 0; this.roads.forEach((r) => { const TY = r.typ && TYPEN[r.typ]; if (!TY || TY.mark !== "piste") return; r.pts.forEach((p) => { if (inPoly(a.poly, p.x, p.z)) { s += p.y - 0.15; n++; } }); });
    if (n) return s / n; a.poly.forEach((p) => { s += this.terrain.heightAt(p[0], p[1], true); n++; }); return n ? s / n : 0;
  }
  levelZone(a, H, M) {
    const T = this.terrain, P = a.poly; M = M || 150; if (P.length < 3) return;
    const dist = (x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], ex = P[i][0] - ax, ez = P[i][1] - az, L2 = ex * ex + ez * ez || 1, u = clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1); d = Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u)); } return inPoly(P, x, z) ? -d : d; };
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; P.forEach((p) => { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); });
    (T.tilesFor ? T.tilesFor(x0 - M, z0 - M, x1 + M, z1 + M) : [T]).forEach((Q) => {   /* je Kachel (v0.20) */
      const c = Q.cell, ox = Q.ox + Q.org, oz = Q.oz + Q.org, i0 = Math.max(0, Math.floor((x0 - M - ox) / c)), i1 = Math.min(Q.res, Math.ceil((x1 + M - ox) / c)), j0 = Math.max(0, Math.floor((z0 - M - oz) / c)), j1 = Math.min(Q.res, Math.ceil((z1 + M - oz) / c));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = dist(ox + i * c, oz + j * c), w = d <= 0 ? 1 : d >= M ? 0 : 1 - smooth(d / M); if (w > 0) Q.h[j * Q.n + i] = lerp(Q.h[j * Q.n + i], H, w); }
    });
    this.roads.forEach((r) => { const TY = r.typ && TYPEN[r.typ]; if (!TY || !TY.mark) return; r.pts.forEach((p) => { if (dist(p.x, p.z) < 40) p.y = H + 0.15; }); });
    this.objs.hl.forEach((o) => { if (inPoly(P, o.e.x, o.e.z)) { o.e.y = H + 0.15; this.objs.place(o); } });
    this.roadChanged(); this.bauten.dirty = true;
  }
  rebuildAll() { this.veg.proc.reset(); this.zonePatches(); this.buildRoads(); this.roadSig(); this.terrain.recalc(); this.terrain.rebuild(); this.veg.refresh(true); this.setEnv(); this.bauten.dirty = true; }   /* v0.30.2: Pflanzen-Suchgitter hängt nicht am Gelände, kein Neuaufbau mehr (veg.fromJSON baut es) */
  /* geltende Sichtweite (v0.71): Grafikstufe im Spiel, Map in den Editoren; sichtMin = Hauptmenü */
  sicht() { return this.engine.sicht(Math.max(this.env.view || 16000, this.sichtMin || 0)); }
  update(dt) { this.ledT = (this.ledT || 0) + dt; ledTick(this.ledT); this.water.tick(dt, this.engine.camera.position); if (this.terrain.update) { const f = this.focus || this.engine.camera.position; this.terrain.feinR = this.allTiles ? 0 : GQ.gMittel; this.terrain.malt = !!this.malt; this.terrain.feinN = this.allTiles ? clamp((f.dist || 0) * 1.4, 7000, 14000) : GQ.gFein; this.terrain.update(f.x, f.z, this.sicht(), !!this.allTiles, 6); }   /* Kachel-Netze nach Kamera (v0.20) */
    this.veg.update(dt, this.env.wind / 100, this.env.windDir); { const v = this.sichtEd || this.sicht() + 2500; this.veg.sichtB = this.sichtEd || !this.veg.limit ? v : Math.min(v, GQ.baumW); this.bauten.sicht = v; } this.veg.cull(this.engine.camera.position); this.houses.forEach((h) => h.update(dt, this.sensor)); nachtTick(this.engine); this.bauten.update(); this.objs.bewegt = this.objs.hl.length ? this.objs.tick(dt, this.engine.camera.position) : false; this.objs.lod(this.engine.camera.position); this.netz.update(); }
  // road = Hauptstrecke (für ältere Versionen), roads = alle Straßen
  toJSON() { const rs = this.roads.filter((r) => r.pts.length > 1); return { v: 1, std: this.std || undefined, name: this.name, env: this.env, terrain: this.tiled ? undefined : this.terrain.toJSON(), welt: this.tiled ? this.terrain.toJSON() : undefined, road: this.road.toJSON(), roads: rs.map((r) => r.toJSON()), veg: this.veg.toJSON(), objs: this.objs.toJSON(), houses: this.houses.map((h) => houseOut(h.e)), bauten: this.bauten.count() ? this.bauten.toJSON() : undefined, airports: this.airports.length ? this.airports.map(airportOut) : undefined, stadt: this.stadt.isEmpty() ? undefined : this.stadt.toJSON(), netz: this.netz.isEmpty() ? undefined : this.netz.toJSON(), race: raceOut(this.race) }; }
  /* opt.keepVeg (v0.30.2, Rückgängig): von Hand gesetzte Pflanzen sind dieselben wie jetzt – nicht neu laden */
  fromJSON(o, opt) {
    if (!o || (!o.terrain && !o.welt)) return false;
    // Map-Größe aus der Datei (seit v0.17.1). Alte Maps mit 4-m-Raster (auch kleinere aus v0.1) kommen wie bisher in die 1440-m-Fläche.
    if (o.welt) { this.toTiled(); if (!this.terrain.fromJSON(o.welt)) return false; }
    else {
      { const g = o.terrain, cell = g.size / g.res; if (g.size > 0 && g.res > 0) { const alt = Math.abs(cell - 4) < 1e-6; this.setTerrain(alt ? MAP_STD : g.size, alt ? MAP_STD / 4 : g.res); } }
      if (!this.terrain.fromJSON(o.terrain)) return false;
    }
    this.name = o.name || "Map"; this.std = o.std || null; this.stdN = o.stdN || null; this.ed = !!o.ed; Object.assign(this.env, o.env || {}); if (!(this.env.view >= 4000)) this.env.view = 16000;   /* alte Karten (Regler bis 3000 m, Auto-Maßstab) auf den Flugzeug-Maßstab (v0.15.4) */   // std (seit v0.20): Kennung der Standardkarte
    this.setHouses(o.houses || []);
    this.setRoads(o.roads && o.roads.length ? o.roads : [o.road || { pts: [] }]);
    this.race = normRace(o.race); this.airports = (o.airports || []).map(normAirport); this.stadt.fromJSON(o.stadt); this.netz.fromJSON(o.netz);
    this.bauten.fromJSON(o.bauten); this.veg.fromJSON(o.veg, { keepInst: !!(opt && opt.keepVeg), noRefresh: true }); this.objs.fromJSON(o.objs); this.rebuildAll(); this.veg.clearRoad(null, true); return true;
  }
  // Gelände neu anlegen, wenn sich die Map-Größe ändert (seit v0.17.1). Alles andere greift immer über world.terrain zu.
  get tiled() { return this.terrain instanceof Welt; }
  /* Kachel-Welt (v0.20): ersetzt das einzelne Gelände durch ein leeres 8 × 8-Raster (leer = Meer). Straßen, Häuser usw. bleiben. */
  toTiled() {
    if (this.tiled) return this.terrain;
    const T0 = this.terrain, vis = T0.group.visible; this.engine.scene.remove(T0.group); T0.chunks.forEach((c) => c.m.geometry.dispose()); T0.mat.dispose();
    const W = this.terrain = new Welt((x, z, b, c) => this.carve(x, z, b, c), () => { this.stadt.dirty(); this.netz.dirty(); this.water.dirty(); this.engine.fern && this.engine.fern.dirty(); }); W.carveVor = (an) => this.carveVor(an); W.waterU.value = this.env.wOn ? +this.env.wY || 0 : -1e9; W.group.visible = vis; this.engine.scene.add(W.group); return W;
  }
  toSingle(size, res) {
    if (!this.tiled) return;
    const W = this.terrain, vis = W.group.visible; this.engine.scene.remove(W.group); W.leeren();
    const T = this.terrain = new Terrain(size || MAP_STD, res || MAP_STD / 4); T.carve = (x, z, b, c) => this.carve(x, z, b, c); T.carveVor = (an) => this.carveVor(an); T.onRebuild = () => { this.stadt.dirty(); this.netz.dirty(); this.water.dirty(); this.engine.fern && this.engine.fern.dirty(); }; T.waterU.value = this.env.wOn ? +this.env.wY || 0 : -1e9; T.group.visible = vis; this.engine.scene.add(T.group);
  }
  setTerrain(size, res) {
    if (this.tiled) this.toSingle(size, res);
    const T0 = this.terrain; if (T0.size === size && T0.res === res) return false;
    const vis = T0.group.visible; this.engine.scene.remove(T0.group); T0.chunks.forEach((c) => c.m.geometry.dispose()); T0.mat.dispose();
    const T = this.terrain = new Terrain(size, res); T.carve = (x, z, b, c) => this.carve(x, z, b, c); T.carveVor = (an) => this.carveVor(an); T.onRebuild = () => { this.stadt.dirty(); this.netz.dirty(); this.water.dirty(); this.engine.fern && this.engine.fern.dirty(); }; T.waterU.value = this.env.wOn ? +this.env.wY || 0 : -1e9; T.group.visible = vis; this.engine.scene.add(T.group);
    return true;
  }
  // Leere Fläche (size in Metern, seit v0.17.1; ohne Angabe die bisherige Größe)
  blank(size, fein) {
    if (this.tiled) this.toSingle(size, 4);
    if (size) { const R = rasterFuer(size, fein); this.setTerrain(R.size, R.res); }
    this.terrain.h.fill(0); this.terrain.paint.fill(0); this.setRoads([]); this.setHouses([]); this.bauten.fromJSON(null); this.objs.clear(); this.veg.fromJSON({}); this.name = "Neue Map"; this.race = null; this.airports = []; this.stadt.clear(); this.netz.clear(); this.rebuildAll();
  }
  // Testfläche (Euro Flight Simulator v0.1): 24 × 24 km, in der Mitte eben, Landebahn 3 km × 45 m (Nord–Süd), außen Hügel und Berge,
  // Wälder und Wiesen als Orientierung. Alles prozedural, keine Datei nötig.
  testflaeche() {
    this.blank(24000);
    const T = this.terrain, n = T.n, R = rng(2412);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = T.org + i * T.cell, z = T.org + j * T.cell, d = Math.hypot(x * 0.8, z), k = clamp((d - 2600) / 5000, 0, 1), kk = k * k * (3 - 2 * k);
      const hill = (fbm(x / 2600, z / 2600, 7, 4) - 0.35) * 900 + (fbm(x / 700, z / 700, 13, 3) - 0.5) * 160, edge = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 9500) * 0.35;
      T.h[j * n + i] = Math.max(0, hill) * kk + edge + (fbm(x / 400, z / 400, 5, 2) - 0.5) * 6 * clamp((d - 900) / 600, 0, 1);
      const f = fbm(x / 1500, z / 1500, 31, 3), h = T.h[j * n + i];
      T.paint[j * n + i] = h > 520 ? 6 : f > 0.62 ? 2 : f < 0.34 ? 1 : 0;
    }
    const L = 1500, rw = [{ x: 0, z: -L, y: 0.12, w: 45, bank: 0, cl: false, cr: false }, { x: 0, z: L, y: 0.12, w: 45, bank: 0, cl: false, cr: false }];
    this.setRoads([{ pts: rw, closed: false, fall: 30, typ: "strecke", tw: 45 }]);   /* Piste (v0.16) */
    this.airports = [normAirport({ id: "ap1", name: "Testflughafen", kind: "reg", poly: [[-160, -1680], [160, -1680], [160, 1680], [-160, 1680]] }, 0)];
    this.name = "Testfläche 24 km"; this.env = { time: 13, fog: 18, view: 16000, wind: 20, windDir: 40 };
    this.buildRoads(); this.terrain.recalc(); this.veg.fromJSON({});
    const V = this.veg, G = V.groups, gw = G.find((g) => g.id === "g1"), gl = G.find((g) => g.id === "g2");
    for (let k = 0; k < 26000; k++) {   // Wälder in Flecken, nicht nah an der Bahn
      const x = (R() - 0.5) * 22000, z = (R() - 0.5) * 22000, f = fbm(x / 900, z / 900, 41, 3);
      if (f < 0.56 || (Math.abs(x) < 400 && Math.abs(z) < 2300)) continue;
      const g = T.heightAt(x, z) > 120 ? gw : gl, tp = V.pick(g, R); if (tp && V.free(x, z, 3)) V.add(tp, x, z, R() * 6.28, (g.smin + R() * (g.smax - g.smin)) * 1.6);
    }
    this.rebuildAll();
  }
  // Standardkarte = Testfläche (Euro Flight Simulator; der Raycrr-Hub entfällt)
  standard() { this.testflaeche(); }
}
// Map-Eintrag eines Hauses für den Export (lokale Häuser tragen ihre Daten mit)
function houseOut(e) {
  const o = { k: e.k, x: Math.round(e.x * 100) / 100, z: Math.round(e.z * 100) / 100, y: Math.round(e.y * 100) / 100, a: Math.round((e.a || 0) * 10) / 10 };
  if (e.home) o.home = true; if (e.d) o.d = e.d; return o;
}
