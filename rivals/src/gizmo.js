// ===== gizmo.js · Verschieben, Drehen, Skalieren im Map-Editor (TransformControls aus Three.js) =====
// Ein unsichtbarer Stellvertreter (proxy) trägt Lage, Drehung und Größe. Beim Ziehen werden daraus die Map-Daten neu berechnet
// (immer vom Stand beim Anfassen aus, damit sich nichts aufschaukelt).
// Formen (Prismen): Mitte, Achsen X = u, Y = n (Zugrichtung), Z = −v; Größe X/Z skaliert den Grundriss, Y die Höhe.
// Lichter, Volumen, Sonden, Spawns: Lage p, Drehung r (Grad, Reihenfolge YXZ), Größe s (Volumen/Sonde) bzw. w/hgt (Flächenlicht).
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { DEG, r3 } from "riv/core.js";

export class Gizmo {
  constructor(engine, world, onChange, onDone) {
    this.engine = engine; this.world = world; this.onChange = onChange; this.onDone = onDone;
    this.proxy = new THREE.Object3D(); engine.scene.add(this.proxy);
    const tc = this.tc = new TransformControls(engine.camera, engine.renderer.domElement);
    tc.setSize(0.9); this.helper = tc.getHelper(); this.helper.traverse((o) => { o.userData.noProbe = true; }); engine.scene.add(this.helper);
    tc.addEventListener("objectChange", () => this.changed());
    tc.addEventListener("dragging-changed", (e) => { if (e.value) this.begin(); else this.end(); });
    this.sel = null; this.mode = "translate"; this.snap = false;
  }
  setMode(m) { this.mode = m; this.tc.setMode(m); this.refreshSnap(); }
  setSnap(on) { this.snap = on; this.refreshSnap(); }
  refreshSnap() { this.tc.setTranslationSnap(this.snap ? 0.25 : null); this.tc.setRotationSnap(this.snap ? 15 * DEG : null); this.tc.setScaleSnap(this.snap ? 0.1 : null); }
  setSpace(s) { this.tc.setSpace(s); }
  get active() { return !!this.sel; }
  get hot() { return !!this.tc.axis || this.tc.dragging; }
  // sel = { kind: "struct"|"light"|"vol"|"probe"|"spawn", id }
  attach(sel) {
    this.sel = sel; if (!sel) { this.tc.detach(); return; }
    this.place(); this.tc.attach(this.proxy);
    const k = sel.kind; this.tc.showX = this.tc.showY = this.tc.showZ = true;
    if (k === "spawn" && this.mode === "rotate") { this.tc.showX = false; this.tc.showZ = false; }
    if ((k === "spawn" || (k === "light" && this.data() && this.data().type === "bulb")) && this.mode === "scale") { this.tc.showX = this.tc.showY = this.tc.showZ = false; }
  }
  data() { const s = this.sel; if (!s) return null; if (s.kind === "struct") { const it = this.world.byId(s.id); return it ? it.d : null; } return this.world.obj(s.kind, s.id); }
  // Stellvertreter auf den aktuellen Stand setzen
  place() {
    const s = this.sel, P = this.proxy, d = this.data(); if (!d) return;
    if (s.kind === "struct") {
      const it = this.world.byId(s.id), pr = it.prism, c = pr.at(pr.c2[0], pr.c2[1], pr.h / 2), m = new THREE.Matrix4().makeBasis(pr.u, pr.n, pr.v.clone().negate());
      P.position.copy(c); P.quaternion.setFromRotationMatrix(m); P.scale.set(1, 1, 1);
    } else {
      P.position.set(d.p[0], d.p[1], d.p[2]);
      if (s.kind === "spawn") P.rotation.set(0, d.yaw || 0, 0, "YXZ"); else P.rotation.set((d.r && d.r[0] || 0) * DEG, (d.r && d.r[1] || 0) * DEG, (d.r && d.r[2] || 0) * DEG, "YXZ");
      P.scale.set(1, 1, 1);
    }
    P.updateMatrixWorld(true);
  }
  begin() { const d = this.data(); this.d0 = d ? JSON.parse(JSON.stringify(d)) : null; this.before = this.world.snapshot(); this.place(); }
  end() { if (!this.d0) return; this.d0 = null; this.place(); if (this.onDone) this.onDone(this.before); this.before = null; }
  changed() {
    const s = this.sel, d = this.data(), d0 = this.d0, P = this.proxy; if (!s || !d || !d0) return;
    if (s.kind === "struct") {
      const sx = Math.max(0.02, P.scale.x), sy = Math.max(0.02, P.scale.y), sz = Math.max(0.02, P.scale.z);
      const u = new THREE.Vector3(1, 0, 0).applyQuaternion(P.quaternion), n = new THREE.Vector3(0, 1, 0).applyQuaternion(P.quaternion), v = new THREE.Vector3().crossVectors(n, u);
      let cx = 0, cy = 0; d0.pts.forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= d0.pts.length; cy /= d0.pts.length;
      d.pts = d0.pts.map((p) => [r3((p[0] - cx) * sx), r3((p[1] - cy) * sz)]); d.h = r3(Math.max(0.02, d0.h * sy));
      const o = P.position.clone().addScaledVector(n, -d.h / 2);
      d.o = o.toArray().map(r3); d.n = n.toArray().map(r3); d.u = u.toArray().map(r3);
      if (d.tx && (sx !== 1 || sz !== 1 || sy !== 1)) delete d.tx;
      this.world.rebuildItem(d.id);
    } else {
      d.p = P.position.toArray().map(r3);
      const e = new THREE.Euler().setFromQuaternion(P.quaternion, "YXZ");
      if (s.kind === "spawn") d.yaw = r3(e.y);
      else d.r = [r3(e.x / DEG), r3(e.y / DEG), r3(e.z / DEG)];
      if (s.kind === "vol" || s.kind === "probe") { const b = d0.s || [6, 4, 6]; d.s = [r3(Math.max(0.2, b[0] * P.scale.x)), r3(Math.max(0.2, b[1] * P.scale.y)), r3(Math.max(0.2, b[2] * P.scale.z))]; }
      if (s.kind === "light" && d.type === "area") { d.w = r3(Math.max(0.1, (d0.w || 2) * P.scale.x)); d.hgt = r3(Math.max(0.1, (d0.hgt || 1) * P.scale.y)); }
      if (s.kind === "light" && d.type === "bulb") d.size = r3(Math.max(0.02, (d0.size || 0.1) * Math.max(P.scale.x, P.scale.y, P.scale.z)));
      this.world.objChanged(s.kind);
    }
    if (this.onChange) this.onChange();
  }
  dispose() { this.tc.detach(); this.tc.dispose(); this.engine.scene.remove(this.helper); this.engine.scene.remove(this.proxy); }
}
