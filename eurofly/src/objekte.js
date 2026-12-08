// ===== objekte.js · Objekte auf der Map (seit v0.19): Straßenlaternen und später weitere Assets =====
// Ein Asset in OBJEKTE: n = Name, col = Kollisionsradius (m, 0 = keine), build() = THREE.Group (vorne = +z).
// Später kommen auch FBX-Modelle von Noah dazu (three/addons/loaders/FBXLoader.js liegt in lib/three/addons/):
// dann build() durch ein geladenes, skaliertes und eingefärbtes Modell ersetzen.
// Map-Eintrag: { k: Asset, x, z, y (Bodenhöhe), a (Drehung in Grad) } – gespeichert in der Map (eurofly-scene-v1 → objs).
import * as THREE from "three";
import { L2, tl } from "ef/core.js";
import { part, merge, M } from "ef/models.js";
import { fbxGeo } from "ef/fbxdaten.js";
import { SPIELAUTOS, lackiert, spielAuto } from "ef/spielautos.js";
import { carAusModell } from "ef/carmesh.js";
import { normCar, mountOf } from "ef/car.js";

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
      R.typ = "strecke"; R.tw = BX.lane; R.kmode = "aus"; R.closed = false; R.pts = boxRoadPts(e); R.boxKey = key;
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
  constructor(world) { this.world = world; this.group = new THREE.Group(); this.list = []; this.helfer = false; this.edOnly = true; }
  // Szenen-Helfer (seit v0.17.1): nur im Map-Editor sichtbar; in der Kamera-Vorschau nur das Vorschau-Auto (ohne Fläche, Pfeil, Kamera)
  zeigeHelfer(v, edOnly) { this.helfer = !!v; if (edOnly != null) this.edOnly = !!edOnly; this.list.forEach((o) => this.helferSicht(o)); }
  helferSicht(o) { const A = OBJEKTE[o.e.k]; if (!A || !A.helper) return; o.root.visible = this.helfer; o.root.traverse((m) => { if (m.userData.nurEditor) m.visible = this.edOnly; }); }
  // Objekt in die Welt setzen (e = Map-Eintrag), gibt { e, root } zurück
  add(e) {
    const A = OBJEKTE[e.k]; if (!A) return null;
    const o = { e: e, root: A.build(e, this.world) }; this.place(o); this.group.add(o.root); this.list.push(o); this.helferSicht(o); return o;
  }
  // Box (v0.13): verknüpfte Boxengasse nachführen; dirty → die Welt muss Straßen und Gelände neu rechnen
  sync(o) { const A = OBJEKTE[o.e.k]; if (A && A.sync && A.sync(o, this.world)) this.world.boxDirty = true; }
  carve(x, z) { let best = null; for (const o of this.list) { const A = OBJEKTE[o.e.k]; if (!A || !A.carve) continue; const c = A.carve(o.e, x, z); if (c && (!best || c.w > best.w)) best = c; } return best; }
  place(o) { this.sync(o); const e = o.e; o.root.position.set(e.x, e.y, e.z); o.root.rotation.order = "YXZ"; o.root.rotation.set(-(e.p || 0) * Math.PI / 180, (e.a || 0) * Math.PI / 180, 0); o.root.updateMatrixWorld(true); }   /* p = Neigung nach vorne oben (Rampe im Autohaus) */
  neu(o) { const i = this.list.indexOf(o); if (i < 0) return; this.group.remove(o.root); o.root = OBJEKTE[o.e.k].build(o.e, this.world); this.place(o); this.group.add(o.root); this.helferSicht(o); }   /* nach Änderung (z. B. Lackfarbe) neu bauen */
  remove(o) { const i = this.list.indexOf(o); if (i < 0) return; const A0 = OBJEKTE[o.e.k]; if (A0 && A0.unsync && this.world && !this.clearing && A0.unsync(o, this.world)) this.world.boxDirty = true; this.list.splice(i, 1); this.group.remove(o.root); if (!istAuto(o.e.k)) o.root.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }   /* Auto-Geometrien liegen im Zwischenspeicher von carmesh.js */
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
  toJSON() { return this.list.filter((o) => !o.e.temp).map((o) => Object.assign({ k: o.e.k, x: Math.round(o.e.x * 100) / 100, z: Math.round(o.e.z * 100) / 100, y: Math.round(o.e.y * 100) / 100, a: Math.round((o.e.a || 0) * 10) / 10, l: o.e.l || undefined, p: o.e.p || undefined, rid: o.e.rid || undefined }, extraOut(o.e)));   /* temp = geparktes eigenes Auto im Spiel, nicht in der Map */ }
  fromJSON(a) { this.clear(); (Array.isArray(a) ? a : []).forEach((e) => { if (OBJEKTE[e.k]) this.add(Object.assign({}, e)); }); }
}
