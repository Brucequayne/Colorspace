// ===== figur.js · Spielfigur zu Fuß (seit v0.43, aus Leaarn player.js und schritt.js übernommen) =====
// figure(look) baut die Figur aus kleidung.js (koerper), Player bewegt sie: Laufen, Rennen, Springen, Sitzen. Boden = Welt (Straßen, Gelände, Hallenboden).
// Kollision: Spieler-Hangars (hangar.js), Baumstämme, Laternen, große Objekte und Stadthäuser, dazu Kreise, die der Aufrufer mitgibt (Räder des Flugzeugs).
import * as THREE from "three";
import { clamp, lerp, PR } from "ef/core.js";
import { merge } from "ef/models.js";
import { koerper, LOOK } from "ef/kleidung.js";
import { schieben } from "ef/hangar.js";
import { audioCtx, masterOut } from "ef/jetsound.js";

export { LOOK };
export const SCALE = 0.9, RADIUS = 0.26, HEIGHT = 1.78 * SCALE;
export function figure(look) {
  const S = koerper(look), mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mk = (parts) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = true; m.receiveShadow = true; return m; };
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.add(mk(S.torso));
  const head = new THREE.Group(); head.position.set(0, 1.55, 0); body.add(head); head.add(mk(S.head));
  const limb = (x, y, parts) => { const pv = new THREE.Group(); pv.position.set(x, y, 0); pv.add(mk(parts)); body.add(pv); return pv; };
  const armL = limb(-0.26, 1.42, S.armL), armR = limb(0.26, 1.42, S.armR);
  const leg = (x, th, sh) => { const pv = limb(x, 0.92, th), knee = new THREE.Group(); knee.position.set(0, -0.42, 0); knee.add(mk(sh)); pv.add(knee); pv.userData.knee = knee; return pv; };
  const legL = leg(-0.1, S.thighL, S.shinL), legR = leg(0.1, S.thighR, S.shinR); g.scale.setScalar(SCALE);
  return { group: g, body: body, head: head, armL: armL, armR: armR, legL: legL, legR: legR, kneeL: legL.userData.knee, kneeR: legR.userData.knee };
}
export function figurWeg(m) { m.group.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); m.group.removeFromParent(); }

export class Player {
  constructor(world, look) {
    this.world = world; this.m = figure(look); world.engine.scene.add(this.m.group); this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.face = 0; this.vy = 0; this.onGround = true;
    this.phase = 0; this.speed = 0; this.frozen = false; this.g = {}; this.sit = null; this.kreise = null; laden(); this.onStep = (v) => schritt(untergrund(world, this.p, this.g), v);
  }
  /* hinsetzen: Figur auf den Sitzplatz (x, z, Boden y), Blick face, Sitzhöhe h über dem Boden */
  sitDown(x, z, y, face, h, pose) { this.p.set(x, y, z); this.face = face; this.v.set(0, 0, 0); this.vy = 0; this.speed = 0; this.onGround = true; this.sit = { dy: h + (0.08 - 0.92) * SCALE, pose: pose || "rest", t: 0 }; this.frozen = true; this.sync(0); }
  standUp(x, z, y) { this.sit = null; this.frozen = false; this.p.set(x, y, z); this.v.set(0, 0, 0); this.vy = 0; this.onGround = true; this.sync(0); }
  dispose() { figurWeg(this.m); }
  place(x, z, face) { this.p.set(x, 0, z); this.p.y = this.groundAt(x, z); this.face = face || 0; this.v.set(0, 0, 0); this.vy = 0; this.sync(0); }
  groundAt(x, z, y) { return this.world.ground(x, z, this.g, y == null ? undefined : y + 0.5).h; }
  /* inp: { x, z } Richtung (Welt, Länge ≤ 1), run, jump */
  update(dt, inp) {
    if (this.sit) { this.speed = 0; this.sync(dt); return; }
    const want = new THREE.Vector3(inp.x, 0, inp.z), sp = this.frozen ? 0 : inp.run ? 8 : 3.8; if (want.lengthSq() > 1) want.normalize(); const acc = this.onGround ? 18 : 4;
    this.v.x += clamp(want.x * sp - this.v.x, -acc * dt, acc * dt); this.v.z += clamp(want.z * sp - this.v.z, -acc * dt, acc * dt); if (this.frozen) { this.v.x = 0; this.v.z = 0; }
    const np = this.p.clone(), n = Math.max(1, Math.ceil(Math.hypot(this.v.x, this.v.z) * dt / 0.2)); for (let i = 0; i < n; i++) { np.x += this.v.x * dt / n; np.z += this.v.z * dt / n; this.collide(np); }
    const gh = this.groundAt(np.x, np.z, this.p.y); if (gh > this.p.y + 0.6) { np.x = this.p.x; np.z = this.p.z; }   /* zu hohe Stufe */
    const g2 = this.groundAt(np.x, np.z, this.p.y); if (inp.jump && this.onGround && !this.frozen) { this.vy = 4.6; this.onGround = false; }
    this.vy -= 13 * dt; np.y = this.p.y + this.vy * dt;
    if (np.y <= g2 || (this.onGround && np.y - g2 < 0.45 && this.vy <= 0)) { np.y = this.onGround ? lerp(this.p.y, g2, 1 - Math.exp(-dt * 22)) : g2; if (Math.abs(np.y - g2) < 0.02) np.y = g2; this.vy = 0; this.onGround = true; } else this.onGround = false;
    const real = Math.hypot(np.x - this.p.x, np.z - this.p.z) / Math.max(dt, 1e-4); this.p.copy(np);
    if (want.lengthSq() > 0.01 && !this.frozen) { let d = Math.atan2(want.x, want.z) - this.face; d = Math.atan2(Math.sin(d), Math.cos(d)); this.face += d * (1 - Math.exp(-dt * 12)); }
    this.speed = lerp(this.speed, Math.min(real, 8), 1 - Math.exp(-dt * 10)); this.sync(dt);
  }
  collide(p) {
    const W = this.world, r = RADIUS, kreis = (x, z, cr) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), R = cr + r; if (d < R && d > 1e-5) { p.x = x + dx / d * R; p.z = z + dz / d * R; } };
    for (let it = 0; it < 2; it++) { W.objs.hl.forEach((o) => { if (Math.abs(o.e.x - p.x) < 100 && Math.abs(o.e.z - p.z) < 100) schieben(o.e, p, r, HEIGHT); }); }
    if (this.kreise) this.kreise.forEach((k) => { if (Math.abs(k[2] - p.y) < 3) kreis(k[0], k[1], k[3]); });
    W.objs.near(p.x, p.z, 2, kreis); if (W.veg.baeume) W.veg.baeume(p.x, p.z, 3, (ty, x, z, s) => { const m = W.veg.typMass ? W.veg.typMass(ty) : null; kreis(x, z, Math.min(1.5, Math.max(0.15, (m ? m.rs : 0.25) * s))); });
    const zu = (x, z) => (W.bauten && W.bauten.belegt(x, z, r, p.y + 1)) || W.objs.list.some((o) => o.root.userData.kat && Math.abs(o.e.x - x) < 90 && Math.abs(o.e.z - z) < 90) && W.objs.belegt(x, z, 0.2, p.y + 1, W.objs.list.filter((o) => o.root.userData.kat));
    if (zu(p.x, p.z)) { if (!zu(p.x, this.p.z)) p.z = this.p.z; else if (!zu(this.p.x, p.z)) p.x = this.p.x; else if (!zu(this.p.x, this.p.z)) { p.x = this.p.x; p.z = this.p.z; } }
  }
  sync(dt) {
    const m = this.m, k = clamp(this.speed / 3.8, 0, 1.7); m.group.position.copy(this.p); m.group.rotation.y = this.face;
    if (this.sit) {
      const S = this.sit; S.t = Math.min(1, S.t + (dt || 0) * 5); const e = S.t * S.t * (3 - 2 * S.t); m.group.position.y = this.p.y + S.dy * e; m.legL.rotation.x = m.legR.rotation.x = -1.5 * e; m.kneeL.rotation.x = m.kneeR.rotation.x = 1.5 * e; m.legL.rotation.z = 0.04; m.legR.rotation.z = -0.04;
      const ax = S.pose === "lap" ? -1.05 : -0.55; m.armL.rotation.x = m.armR.rotation.x = ax * e; m.armL.rotation.z = -0.12; m.armR.rotation.z = 0.12; m.body.position.y = 0; m.body.rotation.x = S.pose === "lap" ? 0.08 : -0.04; return;
    }
    m.legL.rotation.z = 0; m.legR.rotation.z = 0; this.phase += dt * (2.2 + this.speed * 1.45);
    { const n = Math.floor((this.phase + 1.5708) / Math.PI); if (n !== this._sn) { this._sn = n; if (this.onStep && this.onGround && k > 0.25 && !this.frozen) this.onStep(this.speed); } }
    const s = Math.sin(this.phase) * 0.62 * Math.min(1.15, k), air = this.onGround ? 0 : 1; m.legL.rotation.x = air ? -0.5 : s; m.legR.rotation.x = air ? 0.3 : -s; m.kneeL.rotation.x = air ? 0.7 : Math.max(0, s) * 0.9; m.kneeR.rotation.x = air ? 0.35 : Math.max(0, -s) * 0.9;
    m.armL.rotation.x = air ? -0.9 : -s * 0.85; m.armR.rotation.x = air ? -0.9 : s * 0.85; m.armL.rotation.z = -0.06; m.armR.rotation.z = 0.06; m.body.position.y = this.onGround ? Math.abs(Math.cos(this.phase)) * 0.045 * Math.min(1, k) : 0; m.body.rotation.x = Math.min(0.14, this.speed * 0.018);
  }
}
// ---------- Schrittgeräusche (Dateien aus leaarn/sounds, wie in Leaarn) ----------
const N = 7; let buf = null, last = -1;
function laden() { if (buf) return; const c = audioCtx(); if (!c) return; buf = { hart: [], gras: [] }; ["hart", "gras"].forEach((k) => { for (let i = 1; i <= N; i++) fetch("leaarn/sounds/step_" + k + "_" + i + ".mp3" + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).then((b) => { buf[k].push(b); }).catch(() => {}); }); }
function schritt(art, lauf) {
  const c = audioCtx(); if (!c || !buf) return; const erde = art === "erde", set = erde ? (Math.random() < 0.5 ? buf.hart : buf.gras) : buf[art]; if (!set || !set.length) return; let i = Math.floor(Math.random() * set.length); if (set.length > 1 && i === last) i = (i + 1) % set.length; last = i;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = set[i]; s.playbackRate.value = (erde ? 0.8 : 1) * (0.94 + Math.random() * 0.12); g.gain.value = Math.min(0.9, (erde ? 0.75 : 0.5) * (0.65 + 0.35 * Math.min(1.6, lauf / 3.8)));
  let n = s; if (erde) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 750; s.connect(f); n = f; } n.connect(g); g.connect(masterOut(c)); s.start();
}
/* Schritte im Flugzeug (v0.64): Teppich über festem Boden, leiser */
export function schrittInnen(v) { laden(); schritt("erde", v * 0.5); }
function untergrund(world, p, g) { if (g.kind !== "terrain" || p.y > g.h + 0.08) return "hart"; const L = world.terrain.layerAt(p.x, p.z); return L === 3 ? "erde" : L === 4 || L === 6 ? "hart" : "gras"; }
