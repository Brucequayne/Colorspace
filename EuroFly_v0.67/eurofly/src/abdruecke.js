// ===== abdruecke.js · Bleibende Reifenspuren und Unfallspuren (seit Euro Flight Simulator v0.67) =====
// Gummi vom Aufsetzen auf Asphalt (rund 30 m je Rad), Furchen von Rädern im weichen Boden und Schleifspuren von Unfällen. In der Karriere gespeichert (KEYS.spuren: { id: Karriere, map, uhr, l }), im freien Flug nur bis zum Neustart.
// Ein Stück = [x, z (dm), y (cm), dx, dz (dm), dy (cm), Breite (cm), Art 0 Gummi / 1 Erde / 2 Kratzer, Stärke Anfang, Ende (%), Spielzeit (s)]. Gezeichnet wird je 512-m-Feld ein Netz, nur in der Nähe.
// Frische Furchen und Kratzer zeichnet crashfx.js (Replay), sie kommen erst nach dem Neustart des Flugs hierher (this.neu).
import * as THREE from "three";
import { store, KEYS, clamp } from "ef/core.js";
import * as K from "ef/karriere.js";

export const SPUR_ZEIT = { low: 1800, mid: 14400, high: Infinity };   /* Sekunden Spielzeit */
const MAX = 9000, FELD = 512, WEIT = 3500, FARBE = [[0.022, 0.022, 0.024], [0.13, 0.085, 0.05], [0.05, 0.05, 0.052]], GUMMI_T = 0.45;
export function spurenLoeschen(app) { store.remove(KEYS.spuren); const m = app.mode; if (m && m.abd) m.abd.leeren(); }

export class Abdruecke {
  constructor(fl) {
    this.fl = fl; this.karr = !!fl.karriere; const S = this.karr ? K.karriere() : null; this.id = S ? S.seit : 0; this.map = fl.world.name; this.l = []; this.neu = []; this.uhr = 0; this.F = new Map(); this.g = new THREE.Group(); this.g.name = "abdruecke"; fl.eng.scene.add(this.g); this.t = 0; this.altT = 0; this.dirty = false;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    if (this.karr) { const o = store.get(KEYS.spuren, null); if (o && o.id === this.id && o.map === this.map && Array.isArray(o.l)) { this.uhr = +o.uhr || 0; const z = this.zeit(); this.l = o.l.filter((q) => Array.isArray(q) && q.length === 11 && q.every(isFinite) && this.uhr - q[10] < z); } }
    this.l.forEach((q) => this.feld(q).L.push(q)); fl.Z.fx.merkSpur = (a, b, w, art) => this.merken(a, b, w, art === "kratzer" ? 2 : 1);
  }
  zeit() { return SPUR_ZEIT[this.fl.app.settings.spuren || "mid"] || SPUR_ZEIT.mid; }
  feld(q) { const a = Math.floor(q[0] / 10 / FELD), b = Math.floor(q[1] / 10 / FELD), k = a + "," + b; let F = this.F.get(k); if (!F) this.F.set(k, (F = { x: a * FELD, z: b * FELD, L: [], m: null, neu: true })); F.neu = true; return F; }
  stueck(a, b, w, art, s0, s1) { const r = Math.round; return [r(a.x * 10), r(a.z * 10), r(a.y * 100), r((b.x - a.x) * 10), r((b.z - a.z) * 10), r((b.y - a.y) * 100), r(w * 100), art, r(s0 * 100), r(s1 * 100), r(this.uhr)]; }
  rein(q) { this.l.push(q); this.feld(q).L.push(q); this.dirty = true; if (this.l.length > MAX) { this.l.splice(0, this.l.length - MAX + 300); this.alle(); } }
  /* Furche oder Kratzer: kurze Stücke in gleicher Richtung zu einem bis 6 m langen zusammenlegen */
  merken(a, b, w, art) {
    const N = this.neu; for (let i = N.length - 1; i >= 0 && i > N.length - 26; i--) { const q = N[i]; if (q.art !== art || Math.hypot(q.b.x - a.x, q.b.z - a.z) > 0.05) continue; const x = b.x - q.a.x, z = b.z - q.a.z, L = Math.hypot(x, z), u = q.b.x - q.a.x, v = q.b.z - q.a.z; if (L < 6 && (x * u + z * v) / Math.max(1e-6, L * Math.hypot(u, v)) > 0.985) { q.b.copy(b); return; } break; }
    if (N.length < 3000) N.push({ a: a.clone(), b: b.clone(), w: w, art: art });
  }
  /* nach Neustart des Flugs: die frischen Spuren von crashfx.js übernehmen */
  einbauen() { this.neu.forEach((q) => this.rein(this.stueck(q.a, q.b, q.w, q.art, 0.9, 0.9))); this.neu.length = 0; }
  /* Aufsetzen auf hartem Boden: Gummi, solange das Rad hochdreht. gr = weicher Boden dazwischen beendet die Spur */
  gummi(dt) {
    const fl = this.fl; if (fl.crashed) return; const T = this.T || (this.T = { u: new THREE.Vector3(), l: new THREE.Vector3(), p: new THREE.Vector3() }); let u = null;
    fl.legs.forEach((S, i) => {
      if (S.smk && S.smk !== S.gmAlt) { S.gmAlt = S.smk; S.gm = { t: GUMMI_T, k: S.smk.k, v: null, s: 1 }; } const G = S.gm; if (!G) return; if (!S.on || fl.Z.beinAb(i)) { S.gm = null; return; }
      const Lg = fl.P.legs[i]; if (!u) { u = T.u.set(0, 1, 0).applyQuaternion(fl.q); T.l.set(1, 0, 0).applyQuaternion(fl.q); } const p = T.p.set(Lg.A[0], Lg.A[1], Lg.A[2]).applyQuaternion(fl.q).add(fl.p).addScaledVector(u, -(Lg.Lr - S.c) - Lg.R); if (S.bh != null) p.y = S.bh; G.t -= dt;
      if (!G.v) { G.v = p.clone(); return; } const d = Math.hypot(p.x - G.v.x, p.z - G.v.z); if (d < 3 && G.t > 0) return;
      const s = 0.12 + 0.88 * clamp(G.t / GUMMI_T, 0, 1); if (d > 0.3 && d < 15) this.reifen(Lg).forEach((r) => { const v = (q) => ({ x: q.x + T.l.x * r.x, y: q.y, z: q.z + T.l.z * r.x }); this.rein(this.stueck(v(G.v), v(p), r.w, 0, G.s * G.k * 0.8, s * G.k * 0.8)); }); G.v.copy(p); G.s = s; if (G.t <= 0) S.gm = null;
    });
  }
  /* Spuren eines Beins: je Reifen nebeneinander Abstand und Breite */
  reifen(Lg) { if (Lg.sp) return Lg.sp; const o = []; Lg.tyres.forEach((q) => { const g = q.m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, x = q.m.position.x + (b.min.x + b.max.x) / 2, w = clamp((b.max.x - b.min.x) * 0.8, 0.12, 0.7); if (!o.some((p) => Math.abs(p.x - x) < 0.15)) o.push({ x: x, w: w }); }); return (Lg.sp = o); }
  alle() { this.F.forEach((F) => { F.L = []; F.neu = true; }); this.l.forEach((q) => this.feld(q).L.push(q)); }
  stufe() { this.F.forEach((F) => { F.neu = true; }); }
  bauen(F) {
    F.neu = false; if (F.m) { this.g.remove(F.m); F.m.geometry.dispose(); F.m = null; } const z = this.zeit(), L = F.L.filter((q) => this.uhr - q[10] < z), n = L.length; if (!n) return;
    const P = new Float32Array(n * 12), C = new Float32Array(n * 16), N = new Float32Array(n * 12), I = new Uint32Array(n * 6);
    L.forEach((q, i) => {
      const ax = q[0] / 10 - F.x, az = q[1] / 10 - F.z, ay = q[2] / 100 + 0.03, dx = q[3] / 10, dz = q[4] / 10, l = Math.hypot(dx, dz) || 1, h = q[6] / 200, nx = -dz / l * h, nz = dx / l * h, by = ay + q[5] / 100, c = FARBE[q[7]] || FARBE[0];
      P.set([ax + nx, ay, az + nz, ax - nx, ay, az - nz, ax + dx + nx, by, az + dz + nz, ax + dx - nx, by, az + dz - nz], i * 12); for (let k = 0; k < 4; k++) { C.set([c[0], c[1], c[2], (k < 2 ? q[8] : q[9]) / 100], i * 16 + k * 4); N[i * 12 + k * 3 + 1] = 1; } const v = i * 4; I.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
    F.m = new THREE.Mesh(g, this.mat); F.m.position.set(F.x, 0, F.z); F.m.receiveShadow = true; F.m.renderOrder = 1; this.g.add(F.m);
  }
  update(dt, pause) {
    if (!pause) { this.uhr += dt; this.gummi(dt); if (this.karr) this.dirty = true; } if ((this.t -= dt) > 0) return; this.t = 0.25; const c = this.fl.eng.camera.position; let n = 0;
    if ((this.altT += 0.25) > 60) { this.altT = 0; if (this.zeit() < Infinity) this.stufe(); }   /* einmal je Minute: abgelaufene Spuren verschwinden */
    this.F.forEach((F) => { const nah = Math.hypot(F.x + FELD / 2 - c.x, F.z + FELD / 2 - c.z) < WEIT; if (nah && F.neu && n < 4) { n++; this.bauen(F); } if (F.m) F.m.visible = nah; }); if ((this.sT = (this.sT || 0) + 0.25) > 20) { this.sT = 0; this.sichern(); }
  }
  sichern() { if (!this.karr || !this.dirty || this.weg || !this.id) return; const S = K.karriere(); if (!S || S.seit !== this.id) return; this.dirty = false; store.set(KEYS.spuren, { id: this.id, map: this.map, uhr: Math.round(this.uhr), l: this.l }); }
  leeren() { this.l = []; this.neu.length = 0; this.F.forEach((F) => { if (F.m) { this.g.remove(F.m); F.m.geometry.dispose(); } }); this.F.clear(); this.dirty = true; this.sichern(); if (this.fl.Z) this.fl.Z.fx.spuren.clear(); }
  dispose() { this.einbauen(); this.sichern(); this.weg = true; this.F.forEach((F) => { if (F.m) F.m.geometry.dispose(); }); this.F.clear(); this.fl.eng.scene.remove(this.g); this.mat.dispose(); }
}
