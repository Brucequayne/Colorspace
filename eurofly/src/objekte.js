// ===== objekte.js · Objekte auf der Map (seit v0.19): Straßenlaternen und später weitere Assets =====
// Ein Asset in OBJEKTE: n = Name, col = Kollisionsradius (m, 0 = keine), build() = THREE.Group (vorne = +z).
// Später kommen auch FBX-Modelle von Noah dazu (three/addons/loaders/FBXLoader.js liegt in lib/three/addons/):
// dann build() durch ein geladenes, skaliertes und eingefärbtes Modell ersetzen.
// Map-Eintrag: { k: Asset, x, z, y (Bodenhöhe), a (Drehung in Grad) } – gespeichert in der Map (eurofly-scene-v1 → objs).
import * as THREE from "three";
import { L2, tl, PR } from "ef/core.js";
import { part, merge, M } from "ef/models.js";
import { fbxGeo } from "ef/fbxdaten.js";
import { SPIELAUTOS, lackiert, spielAuto } from "ef/spielautos.js";
import { carAusModell } from "ef/carmesh.js";
import { normCar, mountOf } from "ef/car.js";
import { glbFertig } from "ef/bauten.js";
import { GQ } from "ef/grafikwerte.js";
import { eintrag, HG_LISTE, istHalle, halleVon, boden, belegt as halleBelegt, schadenKaesten, tick as halleTick, welt as halleWelt } from "ef/hangar.js";   /* Spieler-Hangars (v0.43) */

const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const LIGHT = new THREE.MeshBasicMaterial({ color: 0xFFE6A8 });   // Leuchtfläche (unbeleuchtet hell)

// Noahs Blender-Modelle (seit v0.25, fbxdaten.js): vorne = +z, mit „zur Straße drehen“ zeigt die Vorderseite zur Straße.
// cols = Kollisionskreise [dx, dz, Radius] relativ zum Objekt (werden mitgedreht), für lange Objekte statt eines Kreises.
function fbxObj(k) { return () => { const g = new THREE.Group(), m = new THREE.Mesh(fbxGeo(k), MAT); m.geometry.computeVertexNormals(); m.castShadow = true; m.receiveShadow = true; g.add(m); return g; }; }
const reihe = (w, z, r) => { const n = Math.max(2, Math.ceil(w / (r * 1.6))), out = []; for (let i = 0; i < n; i++) out.push([-w / 2 + r + (w - 2 * r) * i / (n - 1), z, r]); return out; };

// ---------- Box (seit Raycrr v0.13): Boxengebäude mit 24 Garagen + Boxengasse als Straße ----------
// Lokal: Gebäude hinter z = 0 (Tiefe BX.D), vorne (+z) die Boxengasse: Straße Typ „strecke“, 14 m breit, Mitte bei z = 7, läuft in +x.
// Auf der Gebäudeseite liegen 24 Parkbuchten (6 m tief), davor die Fahrspur. Die Straße beginnt und endet je BX.ein m vor/hinter dem Gebäude
// und kann mit dem Straßen-Werkzeug an die Strecke angeschlossen werden. Verknüpfung über road.uid = e.rid.
export const BX = { n: 24, gw: 4.6, D: 14, H: 5.4, lane: 14, depth: 6, ein: 36 };
BX.L = BX.n * BX.gw;
let BOXTEX = null;
function boxNummern() {   // Garagennummern 1–24 als Band über den Toren
  if (BOXTEX) return BOXTEX;
  const c = document.createElement("canvas"); c.width = 2048; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#ED6A5E"; x.fillRect(0, 0, 2048, 64); x.fillStyle = "#F2F0EA"; x.font = "700 40px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  for (let i = 0; i < BX.n; i++) { x.fillText(String(i + 1), (i + 0.5) * 2048 / BX.n, 34); x.fillRect(Math.round((i + 1) * 2048 / BX.n) - 1, 8, 2, 48); }
  BOXTEX = new THREE.CanvasTexture(c); BOXTEX.colorSpace = THREE.SRGBColorSpace; BOXTEX.anisotropy = 8; return BOXTEX;
}
function boxBuild() {
  const g = new THREE.Group(), L = BX.L, D = BX.D, H = BX.H, P = [];
  const W = "#D9D6CE", G = "#8E8F8C", Dk = "#2E3134", Fl = "#5D5F62", Rf = "#44484C";
  P.push(part(new THREE.BoxGeometry(L + 1.2, 3.2, D + 1.2), "#7E7C76", M(0, -1.6 + 0.01, -D / 2, 1)));          // Sockel (verdeckt Hang)
  P.push(part(new THREE.BoxGeometry(L + 0.6, 0.06, D), Fl, M(0, -0.02, -D / 2, 1)));                             // Hallenboden
  P.push(part(new THREE.BoxGeometry(L + 0.6, H, 0.4), W, M(0, H / 2, -D, 1)));                                   // Rückwand
  P.push(part(new THREE.BoxGeometry(L, H - 1.4, 0.05), Dk, M(0, (H - 1.4) / 2, -D + 0.24, 1)));                  // Rückwand innen dunkel
  for (const sx of [-1, 1]) P.push(part(new THREE.BoxGeometry(0.4, H, D), W, M(sx * (L / 2 + 0.1), H / 2, -D / 2, 1)));   // Stirnwände
  for (let i = 1; i < BX.n; i++) P.push(part(new THREE.BoxGeometry(0.22, H - 1.3, D - 0.6), G, M(-L / 2 + i * BX.gw, (H - 1.3) / 2, -D / 2 - 0.2, 1)));   // Trennwände
  for (let i = 0; i <= BX.n; i++) P.push(part(new THREE.BoxGeometry(0.34, H, 0.34), W, M(-L / 2 + i * BX.gw, H / 2, -0.1, 1)));   // Pfeiler vorne
  P.push(part(new THREE.BoxGeometry(L + 0.6, 1.3, 0.5), W, M(0, H - 0.65, -0.05, 1)));                           // Sturz über den Toren
  P.push(part(new THREE.BoxGeometry(L + 1.4, 0.35, D + 3.2), Rf, M(0, H + 0.17, -D / 2 + 1.4, 1)));              // Dach mit Vordach (2,8 m über der Buchtreihe)
  P.push(part(new THREE.BoxGeometry(L + 1.4, 0.5, 0.25), W, M(0, H + 0.1, 3, 1)));                               // Dachkante vorne
  for (let i = 0; i < BX.n; i++) P.push(part(new THREE.BoxGeometry(2.6, 0.08, 1.2), "#FFF6DA", M(-L / 2 + (i + 0.5) * BX.gw, H - 1.4, -D / 2, 1)));   // Lampen innen
  const m = new THREE.Mesh(merge(P), MAT); m.castShadow = true; m.receiveShadow = true; g.add(m);
  const nb = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.9), new THREE.MeshLambertMaterial({ map: boxNummern() })); nb.position.set(0, H - 0.65, 0.21); g.add(nb);
  return g;
}
// Kollision: Rückwand, Stirnwände, Trennwände und Pfeiler als Kreise (lokal)
const BOXCOLS = (() => {
  const c = [], L = BX.L, D = BX.D;
  for (let x = -L / 2; x <= L / 2 + 0.01; x += 0.9) c.push([x, -D + 0.1, 0.45]);
  for (const sx of [-1, 1]) for (let z = -D; z <= -0.3; z += 0.9) c.push([sx * (L / 2 + 0.1), z, 0.45]);
  for (let i = 1; i < BX.n; i++) for (let z = -D + 0.8; z <= -1.2; z += 1.0) c.push([-L / 2 + i * BX.gw, z, 0.3]);
  for (let i = 0; i <= BX.n; i++) c.push([-L / 2 + i * BX.gw, -0.1, 0.3]);
  return c;
})();
// Punkte der Boxengasse in Weltkoordinaten
function boxRoadPts(e) {
  const a = (e.a || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), x0 = -BX.L / 2 - BX.ein, x1 = BX.L / 2 + BX.ein, n = Math.ceil((x1 - x0) / 11), out = [];
  for (let i = 0; i <= n; i++) { const lx = x0 + (x1 - x0) * i / n, lz = BX.lane / 2; out.push({ x: e.x + lx * ca + lz * sa, z: e.z - lx * sa + lz * ca, y: e.y, w: BX.lane, bank: 0, cl: false, cr: false, sl: false, sr: false, t: 1, a: 0 }); }
  return out;
}

export const OBJEKTE = {
  box: {
    n: L2("Box (24 Garagen + Boxengasse)", "Pit box (24 garages + pit lane)"), col: 0, rad: BX.L / 2 + 8, cols: BOXCOLS, noAuto: true,
    build: boxBuild,
    // Boxengasse als Straße anlegen/nachführen (gibt true zurück, wenn sich etwas geändert hat)
    sync(o, world) {
      const e = o.e; let R = world.roads.find((r) => r.uid === e.rid);
      const key = [e.x, e.z, e.y, e.a || 0].map((v) => Math.round(v * 100)).join(",");
      if (R && R.boxKey === key) return false;
      if (!R) { R = world.addRoad(); e.rid = R.uid; }
      R.typ = "rollweg"; R.tw = BX.lane; R.closed = false; R.pts = boxRoadPts(e); R.boxKey = key;
      R.pit = { n: BX.n, a: BX.ein, b: BX.ein + BX.L, side: -1, depth: BX.depth };
      R.sample(); R.markBridges(); R.buildMesh(); return true;
    },
    unsync(o, world) { const R = world.roads.find((r) => r.uid === o.e.rid); if (R) world.removeRoad(R); return !!R; },
    hit(e, x, z) { const a = (e.a || 0) * Math.PI / 180, dx = x - e.x, dz = z - e.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a); return Math.abs(lx) < BX.L / 2 && lz > -BX.D && lz < 0; },
    // Gelände unter dem Gebäude eben auf Gebäudehöhe, 8 m weicher Rand
    carve(e, x, z) {
      const a = (e.a || 0) * Math.PI / 180, dx = x - e.x, dz = z - e.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
      const ox = Math.max(0, Math.abs(lx) - BX.L / 2 - 1), oz = Math.max(0, -BX.D - 1 - lz, lz - 1), d = Math.hypot(ox, oz);
      if (d >= 8) return null; return { h: e.y, w: d <= 0 ? 1 : 1 - d / 8 };
    }
  },
  autoplatz: { n: L2("Auto-Platzhalter", "Car placeholder"), col: 0, noAuto: true, helper: true, extra: ["nr", "car"], build: platzBuild },
  kamera: { n: L2("Szenen-Kamera", "Scene camera"), col: 0, noAuto: true, helper: true, extra: ["ch", "cp", "cr", "mm", "fs", "fd"], build: kameraBuild },
  laterne: {
    n: L2("Straßenlaterne", "Street lamp"), col: 0.16,
    // Mast 5,6 m mit Ausleger nach vorne (+z, zur Straße), Leuchte mit heller Unterseite
    build() {
      const C = "#3A3F44", C2 = "#4A5055", g = new THREE.Group();
      const body = merge([
        part(new THREE.CylinderGeometry(0.2, 0.24, 0.45, 8), C, M(0, 0.225, 0, 1)),
        part(new THREE.CylinderGeometry(0.06, 0.085, 5.4, 8), C2, M(0, 2.9, 0, 1)),
        part(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), C, M(0, 1.1, 0, 1)),
        part(new THREE.BoxGeometry(0.07, 0.07, 1.45), C2, M(0, 5.62, 0.68, 1)),
        part(new THREE.BoxGeometry(0.05, 0.05, 0.75), C2, new THREE.Matrix4().makeTranslation(0, 5.35, 0.3).multiply(new THREE.Matrix4().makeRotationX(-0.75))),
        part(new THREE.BoxGeometry(0.34, 0.12, 0.62), C, M(0, 5.6, 1.45, 1)),
        part(new THREE.BoxGeometry(0.3, 0.04, 0.56), C2, M(0, 5.67, 1.45, 1))
      ]);
      const m = new THREE.Mesh(body, MAT); m.castShadow = true; m.receiveShadow = true; g.add(m);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.5), LIGHT); l.position.set(0, 5.535, 1.45); g.add(l);
      return g;
    }
  }
};
Object.assign(OBJEKTE, {
  bushaltestelle: { n: L2("Bushaltestelle", "Bus stop"), cols: reihe(5.0, -0.6, 0.18).concat([[-2.45, 0.55, 0.12], [2.45, 0.55, 0.12]]), build: fbxObj("bushaltestelle") },
  hotdog: { n: L2("Hotdog-Stand", "Hot dog stand"), col: 0.75, build: fbxObj("hotdog") },
  atm: { n: L2("Geldautomat", "Cash machine"), col: 0.45, build: fbxObj("atm") },
  hydrant: { n: L2("Hydrant", "Hydrant"), col: 0.2, build: fbxObj("hydrant") },
  container: { n: L2("Müllcontainer", "Dumpster"), cols: reihe(2.0, 0, 0.52), build: fbxObj("container") },
  betonsperre: { n: L2("Betonsperre", "Concrete barrier"), cols: reihe(2.0, 0, 0.4), build: fbxObj("betonsperre") }
});
// ---------- Szenen-Helfer (seit Raycrr v0.17.1): Auto-Platzhalter und Szenen-Kamera ----------
// Sichtbar nur im Map-Editor (helper: true). Noah baut damit kleine Szenen (Fahrzeugwahl, Garage, Showcase) und schickt sie als Map;
// Claude setzt später an jeden Platzhalter das gewählte Auto und nimmt die Szenen-Kamera (Brennweite, Blende, Fokus) als Blick.
// Platzhalter: { k: "autoplatz", x, z, y, a, nr (Nummer), car (Vorschau-Auto: id aus spielautos.js oder ""), l (Lackfarbe) } – vorne = +z (Pfeil).
// Kamera:      { k: "kamera", x, z, y (Boden), a (Blickrichtung), ch (Höhe über Boden m), cp (Neigung nach unten °), cr (Rollen °), mm (Brennweite, Vollformat), fs (Blende f/…), fd (Fokus-Abstand m, 0 = automatisch auf den nächsten Platzhalter im Bild) }
export const PLATZ = { w: 2.3, l: 5.0 };
export const KAM_DEF = { ch: 1.4, cp: 6, cr: 0, mm: 50, fs: 2.8, fd: 0 };
const DEGR = Math.PI / 180;
export const vfovAus = (mm) => 2 * Math.atan(12 / Math.max(8, mm || 50)) / DEGR;   // senkrechter Bildwinkel bei 24 mm Sensorhöhe (Vollformat)
const helferMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const nurEd = (m) => { m.userData.nurEditor = true; return m; };
function zahlTex(n) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  x.fillStyle = "#F2F0EA"; x.font = "800 92px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function platzBuild(e, world) {
  const g = new THREE.Group(), W = PLATZ.w, L = PLATZ.l, y = 0.04;
  const f = nurEd(new THREE.Mesh(new THREE.PlaneGeometry(W, L), helferMat(0xED6A5E, 0.28))); f.rotation.x = -Math.PI / 2; f.position.y = y; g.add(f);
  const r = [[-W / 2, -L / 2], [W / 2, -L / 2], [W / 2, L / 2], [-W / 2, L / 2], [-W / 2, -L / 2]].map((q) => new THREE.Vector3(q[0], y + 0.01, q[1]));
  g.add(nurEd(new THREE.Line(new THREE.BufferGeometry().setFromPoints(r), new THREE.LineBasicMaterial({ color: 0xED6A5E }))));
  const ar = new THREE.Shape(); ar.moveTo(0, L / 2 + 0.9); ar.lineTo(0.55, L / 2 + 0.15); ar.lineTo(-0.55, L / 2 + 0.15); ar.closePath();   // Pfeil = vorne
  const am = nurEd(new THREE.Mesh(new THREE.ShapeGeometry(ar), helferMat(0xED6A5E, 0.9))); am.rotation.x = Math.PI / 2; am.position.y = y + 0.01; am.scale.y = -1; g.add(am);
  const nm = nurEd(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: zahlTex(e.nr || 1), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  nm.rotation.x = -Math.PI / 2; nm.position.set(0, y + 0.02, -L / 2 + 0.95); g.add(nm);
  const A = e.car ? spielAuto(e.car) : null; if (A) g.add(autoModell(A, e.l || 0, world));
  return g;
}
// Lage und Blick der Kamera in Weltkoordinaten (für Vorschau und später fürs Spiel)
export function kameraPose(e, out) {
  const k = Object.assign({}, KAM_DEF, e), o = out || {};
  o.pos = new THREE.Vector3(e.x, e.y + k.ch, e.z);
  o.quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-k.cp * DEGR, ((e.a || 0) + 180) * DEGR, -k.cr * DEGR, "YXZ"));   // Kamera schaut entlang -z → +180°
  o.fov = vfovAus(k.mm); o.dir = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quat); return o;
}
// Fokus-Abstand: fest eingestellt oder automatisch auf den nächsten Auto-Platzhalter im Bild (Mitte, 0,6 m hoch); sonst Boden in Blickrichtung
export function kameraFokus(e, world) {
  if (e.fd > 0) return e.fd;
  const P = kameraPose(e), half = Math.max(P.fov, 30) * DEGR * 0.75; let best = null;
  if (world && world.objs) world.objs.list.forEach((o) => { if (o.e.k !== "autoplatz") return; const v = new THREE.Vector3(o.e.x, o.e.y + 0.6, o.e.z).sub(P.pos), d = v.length(); if (d < 0.3) return; if (v.normalize().angleTo(P.dir) > half) return; if (best == null || d < best) best = d; });
  if (best != null) return best;
  if (P.dir.y < -0.02) return Math.min(200, (P.pos.y - e.y) / -P.dir.y);
  return 10;
}
function kameraBuild(e, world) {
  const k = Object.assign({}, KAM_DEF, e), g = new THREE.Group(), cam = new THREE.Group(), C = 0x2B2F33, Y = 0xFFD34A;
  cam.position.y = k.ch; cam.rotation.order = "YXZ"; cam.rotation.set(k.cp * DEGR, 0, -k.cr * DEGR); g.add(cam);   // im Objekt: vorne = +z
  const body = nurEd(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.2), new THREE.MeshLambertMaterial({ color: C }))); cam.add(body);
  const lens = nurEd(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.12 + k.mm / 1200, 16), new THREE.MeshLambertMaterial({ color: 0x15181A }))); lens.rotation.x = Math.PI / 2; lens.position.z = 0.1 + (0.12 + k.mm / 1200) / 2; cam.add(lens);
  const st = nurEd(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, k.ch, 6), new THREE.MeshLambertMaterial({ color: C }))); st.position.y = k.ch / 2; g.add(st);   // Stativ-Stange zum Boden
  // Bildausschnitt bis zur Schärfe-Ebene (16:9), Schärfe-Ebene als Rahmen
  const d = kameraFokus(e, world), hh = Math.tan(vfovAus(k.mm) * DEGR / 2) * d, hw = hh * 16 / 9;
  const cs = [[hw, hh], [-hw, hh], [-hw, -hh], [hw, -hh]].map((q) => new THREE.Vector3(q[0], q[1], d)), pts = [];
  cs.forEach((q, i) => { pts.push(new THREE.Vector3(0, 0, 0.1), q, q, cs[(i + 1) % 4]); });
  const lm = new THREE.LineBasicMaterial({ color: Y, transparent: true, opacity: 0.85, depthTest: false });
  const lines = nurEd(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lm)); lines.renderOrder = 11; cam.add(lines);
  const fp = nurEd(new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, hh * 2), helferMat(Y, 0.08))); fp.position.z = d; fp.rotation.y = Math.PI; cam.add(fp);
  return g;
}

/* Autos aus spielautos.js (seit v0.31.2): Schlüssel "auto-<id>", Map-Eintrag e.l = Lackfarbe (Index). Stehen still, wie im Stand eingefedert. */
SPIELAUTOS.forEach((a) => {
  const d0 = a.def, L = (d0.size && d0.size[2]) || 4, B = (d0.size && d0.size[0]) || 1.8, r = B / 2 * 0.95, n = Math.max(2, Math.ceil(L / r / 1.3)), cols = [];
  for (let i = 0; i < n; i++) cols.push([0, -L / 2 + r + (L - 2 * r) * i / (n - 1), r]);
  OBJEKTE["auto-" + a.id] = { n: L2(d0.name, d0.name), auto: a.id, cols: cols, build(e, world) { return autoModell(a, e ? e.l : 0, world); } };
});
export function autoModell(a, lack, world) {
  const g = new THREE.Group(), d = normCar(lackiert(a, lack || 0)), rn = world && world.engine && world.engine.renderer;
  if (!d.mdl || !rn) { const m = new THREE.Mesh(new THREE.BoxGeometry(d.size[0], d.size[1], d.size[2]), new THREE.MeshLambertMaterial({ color: d.color })); m.position.y = d.size[1] / 2 + 0.3; g.add(m); return g; }
  const c = carAusModell(d, rn), h = d.R + d.rest * 0.25 - mountOf(d);   /* Fahrzeugmitte über dem Boden im Stand (Feder zu 75 % eingefedert) */
  c.group.position.y = h; c.wheels.forEach((w, i) => { const q = d.wheels[i]; w.pivot.position.set(q[0], mountOf(d) - d.rest * 0.25, q[1]); });
  c.group.traverse((m) => { if (m.isMesh && !m.userData.schattenProxy) m.receiveShadow = true; });   /* Schattenwurf regelt carAusModell (seit v0.17.2) */
  g.add(c.group); return g;
}
/* Auto auf den nächsten Anker eines Autohauses (Rampe/Stellplatz) einrasten, wenn näher als 3 m. Gibt true zurück, wenn eingerastet. */
export function einrasten(world, e) {
  if (!istAuto(e.k)) return false; let best = null, bd = 3;
  world.houses.forEach((h) => { if (!h.anker) return; h.anker(false).forEach((q) => { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; best = q; } }); });
  if (!best) { e.p = 0; return false; }
  e.x = best.x; e.z = best.z; e.y = best.y; e.a = Math.round(best.a * 10) / 10; e.p = best.p || 0; return true;
}
export const istAuto = (k) => !!(OBJEKTE[k] && OBJEKTE[k].auto);
export const objName = (k) => (OBJEKTE[k] ? tl(OBJEKTE[k].n) : k);

// Zusatzfelder eines Objekts für den Export (Platzhalter, Kamera – seit v0.17.1)
function extraOut(e) { const A = OBJEKTE[e.k], o = {}; if (A && A.extra) A.extra.forEach((k) => { if (e[k] != null && e[k] !== "") o[k] = typeof e[k] === "number" ? Math.round(e[k] * 1000) / 1000 : e[k]; }); return o; }
export class Objekte {
  constructor(world) { this.world = world; this.group = new THREE.Group(); this.list = []; this.hl = [];   /* hl = Spieler-Hangars (v0.43) */ this.helfer = false; this.edOnly = true; }
  // Szenen-Helfer (seit v0.17.1): nur im Map-Editor sichtbar; in der Kamera-Vorschau nur das Vorschau-Auto (ohne Fläche, Pfeil, Kamera)
  zeigeHelfer(v, edOnly) { this.helfer = !!v; if (edOnly != null) this.edOnly = !!edOnly; this.list.forEach((o) => this.helferSicht(o)); }
  helferSicht(o) { const A = OBJEKTE[o.e.k]; if (!A || !A.helper) return; o.root.visible = this.helfer; o.root.traverse((m) => { if (m.userData.nurEditor) m.visible = this.edOnly; }); }
  // Objekt in die Welt setzen (e = Map-Eintrag), gibt { e, root } zurück
  add(e) {
    const A = OBJEKTE[e.k]; if (!A) return null;
    const o = { e: e, root: A.build(e, this.world) }; this.place(o); this.group.add(o.root); this.list.push(o); if (A.sh) this.hl.push(o); this.helferSicht(o); return o;
  }
  // Box (v0.13): verknüpfte Boxengasse nachführen; dirty → die Welt muss Straßen und Gelände neu rechnen
  sync(o) { const A = OBJEKTE[o.e.k]; if (A && A.sync && A.sync(o, this.world)) this.world.boxDirty = true; }
  carve(x, z) { let best = null; for (const o of this.list) { const A = OBJEKTE[o.e.k]; if (!A || !A.carve) continue; const c = A.carve(o.e, x, z); if (c && (!best || c.w > best.w)) best = c; } return best; }
  place(o) { this.sync(o); const e = o.e; o.root.position.set(e.x, e.y, e.z); o.root.rotation.order = "YXZ"; o.root.rotation.set(-(e.p || 0) * Math.PI / 180, (e.a || 0) * Math.PI / 180, 0); o.root.updateMatrixWorld(true); }   /* p = Neigung nach vorne oben (Rampe im Autohaus) */
  // ---------- Spieler-Hangars (v0.43) ----------
  boden(x, z) { for (const o of this.hl) { const h = boden(o.e, x, z); if (h != null) return h; } return null; }
  tick(dt, cam) { let b = false; for (const o of this.hl) { if (halleTick(o, dt, cam)) b = true; } return b; }
  /* andere Größe am selben Tor (Karriere-Ausbau): nur zur Laufzeit, die Map bleibt wie gebaut */
  halleGroesse(o, k) {
    const alt = halleVon(o.e).k; if (alt === k) return false; o.e._gr = k; o.e._ks = null; const P = []; [alt, k].forEach((g) => { o.e._gr = g; const h = halleVon(o.e); [[-h.W / 2 - 14, 12], [h.W / 2 + 22, 12], [-h.W / 2 - 14, -h.D - 14], [h.W / 2 + 22, -h.D - 14]].forEach((q) => P.push(halleWelt(o.e, q[0], q[1]))); }); o.e._gr = k; this.neu(o);
    const b = [Math.min(...P.map((p) => p.x)), Math.min(...P.map((p) => p.z)), Math.max(...P.map((p) => p.x)), Math.max(...P.map((p) => p.z))], W = this.world; if (W.terrain.recalcWorld) W.terrain.recalcWorld(b); W.veg.eraseWhere(o.e.x, o.e.z, 130, (x, z) => halleBelegt(o.e, x, z, 1)); W.veg.proc.reset(); return true;
  }
  neu(o) { const i = this.list.indexOf(o); if (i < 0) return; this.group.remove(o.root); o.root = OBJEKTE[o.e.k].build(o.e, this.world); this.place(o); this.group.add(o.root); this.helferSicht(o); }   /* nach Änderung (z. B. Lackfarbe) neu bauen */
  remove(o) { const i = this.list.indexOf(o); if (i < 0) return; const A0 = OBJEKTE[o.e.k]; if (A0 && A0.unsync && this.world && !this.clearing && A0.unsync(o, this.world)) this.world.boxDirty = true; this.list.splice(i, 1); { const h = this.hl.indexOf(o); if (h >= 0) this.hl.splice(h, 1); } this.group.remove(o.root); if (!istAuto(o.e.k) && !o.root.userData.kat && !o.root.userData.sh) o.root.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }   /* Auto-Geometrien liegen im Zwischenspeicher von carmesh.js */
  clear() { this.clearing = true; this.list.slice().forEach((o) => this.remove(o)); this.clearing = false; }
  at(x, z, r) { let best = null, bd = r || 1; for (const o of this.list) { const A = OBJEKTE[o.e.k]; if (A && A.hit && A.hit(o.e, x, z) && bd > 0.5) { bd = 0.5; best = o; continue; } const d = Math.hypot(o.e.x - x, o.e.z - z); if (d < bd) { bd = d; best = o; } } return best; }
  // Kollision: Kreise (x, z, Radius) in der Nähe
  near(x, z, R, cb) {
    for (const o of this.list) {
      const A = OBJEKTE[o.e.k] || {};
      if (A.cols) {   // mehrere Kreise (seit v0.25), mit dem Objekt gedreht (rotation.y = a)
        const rr = (A.rad || 0) + R + 3; if (Math.abs(o.e.x - x) > rr || Math.abs(o.e.z - z) > rr) continue;
        const a = (o.e.a || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        A.cols.forEach((q) => cb(o.e.x + q[0] * ca + q[1] * sa, o.e.z - q[0] * sa + q[1] * ca, q[2]));
        continue;
      }
      const c = A.col; if (!c) continue; if (Math.abs(o.e.x - x) < R && Math.abs(o.e.z - z) < R) cb(o.e.x, o.e.z, c);
    }
  }
  // Bodenhöhe eines Objekts: Straße/Gehweg, sonst Gelände
  groundY(x, z) { return this.world.ground(x, z, {}).h; }
  // Drehung, damit der Ausleger zur nächsten Straße zeigt (null = keine Straße in der Nähe)
  faceRoad(x, z, R) {
    let best = null, bd = R || 9;
    for (const r of this.world.roads) { if (r.S.length < 2) continue; const q = r.nearest(x, z); if (!q) continue; const d = Math.abs(q.d); if (d < bd) { bd = d; best = q; } }
    return best ? Math.atan2(best.cx - x, best.cz - z) * 180 / Math.PI : null;
  }
  // ---------- Katalog-Objekte (seit v0.25.1): LOD, Auswahl-Leuchten, Kollision ----------
  // LOD: bis LOD_NAH das echte Modell (wird erst dann geladen), bis LOD_AUS ein einfarbiger Quader in Größe und Hauptfarbe, darüber nichts.
  lod(cam) {
    const LOD_NAH = GQ.objN, LOD_AUS = Math.max(GQ.objW, GQ.objN); GLOW.uniforms.uTime.value = HOLO.uniforms.uTime.value = performance.now() / 1000;
    for (const o of this.hl) o.root.visible = Math.hypot(cam.x - o.e.x, cam.z - o.e.z) < 9000;
    for (const o of this.list) {
      const K = o.root.userData.kat; if (!K) continue;
      const d = Math.hypot(cam.x - o.e.x, cam.y - o.e.y, cam.z - o.e.z), prev = K.st == null ? 1 : K.st; let st = prev;
      if (prev === 0 && d > LOD_NAH * 1.02) st = 1; else if (prev >= 1 && d < LOD_NAH * 0.98) st = 0;
      if (st === 1 && d > LOD_AUS * 1.02) st = 2; else if (st === 2 && d < LOD_AUS * 0.98) st = 1;
      K.st = st;
      if (st === 0 && !K.detail) { if (K.A._m) this.detailDran(o); else K.A.laden().then(() => { this.list.forEach((q) => { const k2 = q.root.userData.kat; if (k2 && k2.A === K.A && !k2.detail && k2.st === 0) this.detailDran(q); }); }); }
      o.root.visible = st < 2; K.cube.visible = st === 1 || (st === 0 && !K.detail); if (K.detail) K.detail.visible = st === 0;
    }
  }
  detailDran(o) {
    const K = o.root.userData.kat; if (!K || K.detail || !K.A._m) return;
    const g = new THREE.Group(); K.A._m.teile.forEach((q) => { const m = new THREE.Mesh(q.geo, q.mat); m.castShadow = true; m.receiveShadow = true; g.add(m); });
    K.detail = g; o.root.add(g); if (K.glow) this.glow(o, true);
  }
  // Auswahl: Ränder leuchten leicht (Fresnel-Überzug über dem Modell und über dem Fern-Quader)
  glow(o, an) {
    if (o.root.userData.sh) { const S = o.root.userData.sh; if (S.gl) { o.root.remove(S.gl); S.gl = null; } if (an) { S.gl = new THREE.Mesh(OBJEKTE[o.e.k]._m.teile[0].geo, GLOW); S.gl.renderOrder = 5; o.root.add(S.gl); } return; }
    const K = o.root.userData.kat; if (!K) return;
    K.glow = !!an;
    [K.gd, K.gc].forEach((q) => { if (q && q.parent) q.parent.remove(q); }); K.gd = K.gc = null;
    if (!an) return;
    const gc = new THREE.Mesh(KUB, GLOW); gc.renderOrder = 5; K.cube.add(gc); K.gc = gc;
    if (K.detail) { const g = new THREE.Group(); K.A._m.teile.forEach((q) => { const m = new THREE.Mesh(q.geo, GLOW); m.renderOrder = 5; g.add(m); }); K.detail.add(g); K.gd = g; }
  }
  // Steht (x, z) in einem Katalog-Objekt? (Flugzeug, Pflanzen) y = null → nur Grundriss
  /* Objekte im Umkreis r (v0.40): Vorauswahl für viele belegt()-Abfragen an einer Stelle */
  nahe(x, z, r) { return this.list.filter((o) => { const A = OBJEKTE[o.e.k]; return A && (A.kat || A.sh) && Math.abs(o.e.x - x) < (A.sh ? 95 : A.rad) + r && Math.abs(o.e.z - z) < (A.sh ? 95 : A.rad) + r; }); }
  belegt(x, z, rand, y, liste) {
    for (const o of liste || this.list) {
      const A = OBJEKTE[o.e.k]; if (A && A.sh) { if (halleBelegt(o.e, x, z, rand || 0, y)) return true; continue; }
      if (!A || !A.kat) continue; const e = o.e, g = (rand || 0);
      if (Math.abs(e.x - x) > A.rad + g || Math.abs(e.z - z) > A.rad + g) continue;
      const a = (e.a || 0) * DEGR, dx = x - e.x, dz = z - e.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a), b = A.box;
      if (lx < b[0] - g || lx > b[1] + g || lz < b[3] - g || lz > b[4] + g) continue;
      if (y == null) return true;
      /* v0.28.1: Kollision mit der echten Form (Höhenraster aus dem Modell) statt mit dem umschließenden Quader. Der Quader einer Halle schließt
         z. B. Vorplatz und Einbuchtungen mit ein – ein Flugzeug auf einer Parkposition daneben „steckte“ darin und stürzte im Stand ab. */
      if (A._m) { const hr = A._hr || (A._hr = hoehenRaster(A)); if (y < e.y + hr.at(lx, lz, g)) return true; continue; }
      if (A.laden) A.laden();   /* Modell noch nicht da: nachladen; bis dahin keine Kollision für bewegte Körper */
    }
    return false;
  }
  /* Kästen im Umkreis R für das Schadensmodell (v0.35); hr = Höhenraster des Modells (echte Form statt Quader) */
  kaesten(x, z, R, cb) {
    this.list.forEach((o, k) => {
      const A = OBJEKTE[o.e.k]; if (A && A.sh) { schadenKaesten(o.e, k, x, z, R, cb); return; }
      if (!A || !A.kat) return; const e = o.e; if (Math.abs(e.x - x) > A.rad + R || Math.abs(e.z - z) > A.rad + R) return;
      if (!A._m) { if (A.laden) A.laden(); return; }
      const a = (e.a || 0) * DEGR, b = A.box, hr = A._hr || (A._hr = hoehenRaster(A));
      cb({ id: "o" + k, x: e.x, z: e.z, c: Math.cos(a), s: Math.sin(a), u0: b[0], u1: b[1], v0: b[3], v1: b[4], y0: e.y - 2, y1: e.y + b[2], hr: hr, yb: e.y });
    });
  }
  toJSON() { return this.list.filter((o) => !o.e.temp).map((o) => Object.assign({ k: o.e.k, x: Math.round(o.e.x * 100) / 100, z: Math.round(o.e.z * 100) / 100, y: Math.round(o.e.y * 100) / 100, a: Math.round((o.e.a || 0) * 10) / 10, l: o.e.l || undefined, p: o.e.p || undefined, rid: o.e.rid || undefined }, extraOut(o.e)));   /* temp = geparktes eigenes Auto im Spiel, nicht in der Map */ }
  fromJSON(a) { this.clear(); (Array.isArray(a) ? a : []).forEach((e) => { if (OBJEKTE[e.k]) this.add(Object.assign({}, e)); }); }
}

// ================= Katalog (seit v0.25.1): Noahs erste Objekte, Modelle als .glb in eurofly/assets/objekte/ =================
// Die alten Assets (Laterne, Bushaltestelle, Box, Autos, Szenen-Helfer …) bleiben im Code, damit alte Maps laden, stehen aber nicht mehr im Editor (alt: true).
/* Höhenraster eines Katalog-Modells (Zellen 1,5 m): je Zelle die größte Höhe der Dreiecke, die darüber liegen. Flache Teile (unter 0,4 m, z. B. Vorplatz,
   Markierungen) zählen nicht. Senkrechte Wände (in der Draufsicht fast keine Fläche) markieren die Zellen entlang ihrer Grundlinie. */
function hoehenRaster(A) {
  const b = A.box, C = 1.5, x0 = b[0] - C, z0 = b[3] - C, nx = Math.ceil((b[1] - b[0]) / C) + 3, nz = Math.ceil((b[4] - b[3]) / C) + 3, H = new Float32Array(nx * nz);
  const setz = (i, j, h) => { if (i < 0 || j < 0 || i >= nx || j >= nz) return; const k = j * nx + i; if (h > H[k]) H[k] = h; };
  A._m.teile.forEach((q) => {
    const P = q.geo.attributes.position, I = q.geo.index, n = I ? I.count : P.count, gv = (k) => (I ? I.getX(k) : k);
    for (let t = 0; t + 2 < n; t += 3) {
      const a = gv(t), bb = gv(t + 1), c = gv(t + 2), ax = P.getX(a), ay = P.getY(a), az = P.getZ(a), bx = P.getX(bb), by = P.getY(bb), bz = P.getZ(bb), cx = P.getX(c), cy = P.getY(c), cz = P.getZ(c);
      const hmax = Math.max(ay, by, cy); if (hmax < 0.4) continue;
      const i0 = Math.floor((Math.min(ax, bx, cx) - x0) / C), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / C), j0 = Math.floor((Math.min(az, bz, cz) - z0) / C), j1 = Math.floor((Math.max(az, bz, cz) - z0) / C);
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < C * C * 0.3 || (i1 - i0 <= 1 && j1 - j0 <= 1)) {   /* Wand oder kleines Dreieck: entlang der Kanten markieren */
        [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]].forEach((s) => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]), N = Math.max(1, Math.ceil(L / (C * 0.5))); for (let k = 0; k <= N; k++) { const u = k / N; setz(Math.floor((s[0] + (s[2] - s[0]) * u - x0) / C), Math.floor((s[1] + (s[3] - s[1]) * u - z0) / C), hmax); } });
        continue;
      }
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {   /* Zellmitte im Dreieck (Draufsicht)? */
        const px = x0 + (i + 0.5) * C, pz = z0 + (j + 0.5) * C;
        const w0 = ((bx - px) * (cz - pz) - (cx - px) * (bz - pz)) / area, w1 = ((cx - px) * (az - pz) - (ax - px) * (cz - pz)) / area, w2 = 1 - w0 - w1;
        if (w0 >= -0.15 && w1 >= -0.15 && w2 >= -0.15) setz(i, j, hmax);
      }
    }
  });
  return { at(lx, lz, g) { const r = Math.ceil((g || 0) / C), ci = Math.floor((lx - x0) / C), cj = Math.floor((lz - z0) / C); let h = 0; for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) if (i >= 0 && j >= 0 && i < nx && j < nz) h = Math.max(h, H[j * nx + i]); return h; } };
}
// Je Objekt: box = [x min, x max, Höhe, z min, z max] (m, Boden bei y = 0, vorne = +z), farbe = häufigste Farbe (Fern-Quader). Beides aus der .glb berechnet.
Object.keys(OBJEKTE).forEach((k) => { OBJEKTE[k].alt = true; });
HG_LISTE.forEach((k) => { OBJEKTE["sh_" + k] = eintrag(k); });   /* Spieler-Hangars: eigener Reiter „Spieler“ im Map-Editor (v0.43) */
export { istHalle };
const KUB = new THREE.BoxGeometry(1, 1, 1);
const SHADER_V = "varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mv; }";
/* Auswahl-Leuchten: Fresnel, additiv, leicht pulsierend */
export const GLOW = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xFF9A6B) } }, vertexShader: SHADER_V,
  fragmentShader: "uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 3.0) * 0.85 + 0.03; a *= 0.88 + 0.12 * sin(uTime * 3.0); gl_FragColor = vec4(uColor, a); }",
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
});
/* Hologramm der Platzier-Vorschau: Cyan, Fresnel-Rand, laufende Linien */
export const HOLO = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x4FD8FF) } }, vertexShader: SHADER_V,
  fragmentShader: "uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float sc = 0.5 + 0.5 * sin(vW.y * 1.7 - uTime * 2.4); float a = 0.12 + 0.5 * pow(f, 1.5) + 0.1 * sc; gl_FragColor = vec4(uColor * (0.7 + 0.5 * f), a); }",
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
});
const KAT = [
  ["hangar1", L2("Hangar 1", "Hangar 1"), "Hangar_01"], ["hangar2", L2("Hangar 2", "Hangar 2"), "Hangar_02"], ["hangar3", L2("Hangar 3", "Hangar 3"), "Hangar_03"],
  ["logistik1", L2("Logistikzentrum 1", "Logistics centre 1"), "Logistik_01"], ["logistik2", L2("Logistikzentrum 2", "Logistics centre 2"), "Logistik_02"]
];
const KATDATA = {"Hangar_01": {"box": [-24.86, 25.5, 21.19, -29.0, 29.0], "farbe": "#858D90"}, "Hangar_02": {"box": [-14.36, 15.0, 15.99, -22.0, 21.35], "farbe": "#858D90"}, "Hangar_03": {"box": [-10.86, 11.5, 12.26, -18.5, 17.85], "farbe": "#858D90"}, "Logistik_01": {"box": [-54.36, 55.0, 10.04, -31.0, 50.0], "farbe": "#7B7E80"}, "Logistik_02": {"box": [-27.36, 28.0, 9.38, -19.0, 38.0], "farbe": "#7B7E80"}};
const cubeMats = {};
KAT.forEach((q) => {
  const D = KATDATA[q[2]], b = D.box, w = b[1] - b[0], dd = b[4] - b[3], h = b[2];
  const A = OBJEKTE[q[0]] = {
    n: q[1], kat: true, noAuto: true, col: 0, box: b, farbe: D.farbe, url: "eurofly/assets/objekte/" + q[2] + ".glb", rad: Math.hypot(w, dd) / 2 + Math.hypot((b[0] + b[1]) / 2, (b[3] + b[4]) / 2), dim: [w, dd, h],
    laden() { return A._p || (A._p = fetch(A.url + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(glbFertig).then((R) => (A._m = R)).catch((e) => { console.warn("Objekt " + q[0] + " nicht geladen", e); A._p = null; return null; })); },
    hit(e, x, z) { const a = (e.a || 0) * DEGR, dx = x - e.x, dz = z - e.z, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a); return lx > b[0] && lx < b[1] && lz > b[3] && lz < b[4]; },
    build() {
      const g = new THREE.Group(), mat = cubeMats[q[0]] || (cubeMats[q[0]] = new THREE.MeshLambertMaterial({ color: D.farbe })), c = new THREE.Mesh(KUB, mat);
      c.scale.set(w, h, dd); c.position.set((b[0] + b[1]) / 2, h / 2, (b[3] + b[4]) / 2); g.add(c); g.userData.kat = { A: A, cube: c, detail: null, st: null }; return g;
    }
  };
});
// Höhe, auf der ein Katalog-Objekt steht: tiefster Punkt unter dem Grundriss (Mitte und Ecken), so steckt es am Hang im Boden statt zu schweben
export function objHoehe(A, e, world) {
  const b = A.box, a = (e.a || 0) * DEGR, c = Math.cos(a), s = Math.sin(a); let h = Infinity;
  [[(b[0] + b[1]) / 2, (b[3] + b[4]) / 2], [b[0], b[3]], [b[1], b[3]], [b[0], b[4]], [b[1], b[4]]].forEach((q) => { h = Math.min(h, world.objs.groundY(e.x + q[0] * c + q[1] * s, e.z - q[0] * s + q[1] * c)); });
  return h - 0.05;
}
// Hologramm-Vorschau (Editor): Modell, solange es noch lädt der Quader, dazu der Grundriss als Linie
export function hologramm(A) {
  const g = new THREE.Group(), b = A.box;
  if (A._m) A._m.teile.forEach((q) => { const m = new THREE.Mesh(q.geo, HOLO); m.renderOrder = 6; g.add(m); });
  else { const c = new THREE.Mesh(KUB, HOLO); c.scale.set(b[1] - b[0], b[2], b[4] - b[3]); c.position.set((b[0] + b[1]) / 2, b[2] / 2, (b[3] + b[4]) / 2); c.renderOrder = 6; g.add(c); }
  const r = [[b[0], b[3]], [b[1], b[3]], [b[1], b[4]], [b[0], b[4]], [b[0], b[3]]].map((q) => new THREE.Vector3(q[0], 0.3, q[1]));
  const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(r), new THREE.LineBasicMaterial({ color: 0x4FD8FF, transparent: true, opacity: 0.9, depthTest: false })); ln.renderOrder = 7; g.add(ln);
  return g;
}
