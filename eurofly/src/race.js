// ===== race.js · Rennstrecken (seit Raycrr v0.12): Tore, Runden/One-Way, Zwischenzeiten, Bestzeiten, Ghost =====
// Eine Map wird zur Rennstrecke, wenn sie world.race hat (im Map-Editor Werkzeug „Rennen“):
//   { mode: "lap" | "one", laps, start: Tor, finish: Tor | null, cps: [Tor, …] }
//   Tor = { x, z, y, a (Fahrtrichtung in rad, vorwärts = (sin a, cos a)), w (Breite in m) }
// Runden-Modus: Start ist zugleich Ziel, eine Runde = alle Checkpoints in Reihenfolge, dann wieder durchs Start-Tor.
// One-Way: Start → Checkpoints → Ziel. Ein Tor zählt nur, wenn man es in Fahrtrichtung durchfährt und es das nächste ist.
// Bestzeiten je Strecke (seit v0.21.2 je Strecke UND Auto: Schlüssel + "#" + Auto) in eurofly-best-v2: { [Schlüssel]: { lap: Beste Runde, run: Bester Lauf (One-Way), race: { [Runden]: Gesamtzeit } } },
// lap/run = { t, splits: [Zeit je Checkpoint], car: Name, g: Ghost-Spur }. Ghost-Spur = flache Liste [ms, x, y, z (cm), qx, qy, qz, qw (×10000)] alle 50 ms.
import * as THREE from "three";
import { store, clamp, L2, tl } from "ef/core.js";
import { carAusModell } from "ef/carmesh.js";
import { carModel } from "ef/models.js";
import { normCar, mountOf } from "ef/car.js";
import { GW } from "ef/road.js";

export const BEST_KEY = "eurofly-best-v2";
const GH_DT = 0.05;

// ---------- Daten ----------
function gate(q) { return q && isFinite(q.x) && isFinite(q.z) ? { x: +q.x, z: +q.z, y: +q.y || 0, a: +q.a || 0, w: clamp(+q.w || 14, 4, 80) } : null; }
export function normRace(o) {
  if (!o) return null;
  return { mode: o.mode === "one" ? "one" : "lap", laps: clamp(Math.round(+o.laps || 3), 1, 99), start: gate(o.start), finish: gate(o.finish), cps: (o.cps || []).map(gate).filter(Boolean) };
}
const r2 = (v) => Math.round(v * 100) / 100;
function gateOut(g) { return g ? { x: r2(g.x), z: r2(g.z), y: r2(g.y), a: Math.round(g.a * 1000) / 1000, w: r2(g.w) } : null; }
export function raceOut(r) { return r && (r.start || r.finish || r.cps.length) ? { mode: r.mode, laps: r.laps, start: gateOut(r.start), finish: gateOut(r.finish), cps: r.cps.map(gateOut) } : undefined; }
export function raceOk(r) { return !!(r && r.start && (r.mode === "lap" || r.finish)); }
// Schlüssel für Bestzeiten: Herkunft + Form der Strecke (ändert man Tore, beginnen die Bestzeiten neu)
export function raceKey(r, prefix) {
  const g = (q) => q ? Math.round(q.x) + "," + Math.round(q.z) : "-";
  let h = 0; const s = r.mode + "|" + g(r.start) + "|" + r.cps.map(g).join(";") + "|" + (r.mode === "one" ? g(r.finish) : "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (prefix || "map") + "|" + r.mode + "|" + (h >>> 0).toString(36);
}
export function bestOf(key) { return store.get(BEST_KEY, {})[key] || {}; }
// Seit v0.21.2 gelten Bestzeiten je Auto: Schlüssel = Strecke + "#" + Auto. Alte Einträge ohne Auto werden beim ersten Fahren
// dem Auto zugeordnet, mit dem sie gefahren wurden (Feld car), damit keine Zeit verloren geht.
export function bestOfCar(key, carKey, carName) {
  const all = store.get(BEST_KEY, {}), k = key + "#" + carKey;
  if (all[k]) return all[k];
  const alt = all[key], e = {};
  if (alt) { if (alt.lap && alt.lap.car === carName) e.lap = alt.lap; if (alt.run && alt.run.car === carName) e.run = alt.run; }
  return e;
}
function saveBest(key, e) { const all = store.get(BEST_KEY, {}); all[key] = e; store.set(BEST_KEY, all); }

// Tor an der Straße unter (x, z): Mitte der Fahrbahn, Richtung der Straße, Breite = Fahrbahn + Gehwege + Rand. null = keine Straße in der Nähe
export function gateAt(world, x, z, maxD) {
  let best = null, bd = maxD == null ? 18 : maxD;
  for (const R of world.roads) {
    if (R.S.length < 2) continue; const q = R.nearest(x, z); if (!q || q.over > 0.5) continue;
    const d = Math.abs(q.d); if (d < bd) { bd = d; best = q; }
  }
  if (!best) return null;
  const q = best, w = q.w + (q.sl ? GW : 0) + (q.sr ? GW : 0) + 3;
  return { x: q.cx, z: q.cz, y: q.y, a: Math.atan2(q.t.x, q.t.z), w: w };
}
// Tor an Straßen-Lage d (Meter ab Straßenanfang)
export function gateOnRoad(R, d) {
  if (!R || R.S.length < 2) return null; const S = R.S; let i = 0; while (i < S.length - 1 && S[i + 1].d < d) i++;
  const s = S[i]; return { x: s.p.x, z: s.p.z, y: s.p.y, a: Math.atan2(s.t.x, s.t.z), w: s.w + (s.sl ? GW : 0) + (s.sr ? GW : 0) + 3 };
}
// Durchfahren: Strecke p0 → p1 schneidet die Torlinie in Fahrtrichtung
export function crosses(G, p0, p1) {
  const fx = Math.sin(G.a), fz = Math.cos(G.a), s0 = (p0.x - G.x) * fx + (p0.z - G.z) * fz, s1 = (p1.x - G.x) * fx + (p1.z - G.z) * fz;
  if (!(s0 < 0 && s1 >= 0)) return false;
  const k = s0 / (s0 - s1), ix = p0.x + (p1.x - p0.x) * k, iz = p0.z + (p1.z - p0.z) * k, iy = p0.y + (p1.y - p0.y) * k;
  return Math.abs((ix - G.x) * fz - (iz - G.z) * fx) <= G.w / 2 + 1.5 && Math.abs(iy - G.y) < 9;
}

// ---------- Tore in der Welt (zwei Pfosten + Banner + Linie am Boden) ----------
const POST = new THREE.BoxGeometry(0.35, 5.2, 0.35); POST.translate(0, 2.6, 0);
const COL = { start: "#ED6A5E", finish: "#F2F0EA", cp: "#62929E", next: "#FFD34A", done: "#475657", sel: "#FF5A2A" };
function label(txt, bg, fg, checker) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 96; const x = c.getContext("2d");
  if (checker) { for (let i = 0; i < 32; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? "#141518" : "#F2F0EA"; x.fillRect(i * 16, j * 16, 16, 16); } x.fillStyle = "rgba(20,21,24,.82)"; x.fillRect(80, 14, 352, 68); fg = "#F2F0EA"; }
  else { x.fillStyle = bg; x.fillRect(0, 0, 512, 96); }
  x.fillStyle = fg; x.font = "800 50px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 256, 50);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
}
export const GTXT = { start: L2("START", "START"), startziel: L2("START / ZIEL", "START / FINISH"), finish: L2("ZIEL", "FINISH"), cp: L2("CP {n}", "CP {n}") };

export class GateMarkers {
  constructor(world) { this.world = world; this.group = new THREE.Group(); world.engine.scene.add(this.group); this.items = []; this.sig = ""; }
  clear() {
    this.group.children.slice().forEach((o) => { this.group.remove(o); o.traverse((m) => { if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } if (m.geometry && m.geometry !== POST) m.geometry.dispose(); }); });
    this.items = [];
  }
  // st: { next: Kennung des nächsten Tors, done: erledigte Checkpoints, sel: gewählte Kennung ("start" | "finish" | Zahl), arrows: Richtungspfeile, dim: andere Tore blasser }
  build(race, st) {
    st = st || {}; const sig = JSON.stringify([raceOut(race || { cps: [] }), st]); if (sig === this.sig) return; this.sig = sig;
    this.clear(); if (!race) return;
    const list = []; if (race.start) list.push({ g: race.start, kind: "start", id: "start", txt: tl(race.mode === "lap" ? GTXT.startziel : GTXT.start) });
    race.cps.forEach((g, i) => list.push({ g: g, kind: "cp", id: i, txt: tl(GTXT.cp).replace("{n}", i + 1) }));
    if (race.mode === "one" && race.finish) list.push({ g: race.finish, kind: "finish", id: "finish", txt: tl(GTXT.finish) });
    list.forEach((it) => {
      const g = it.g, grp = new THREE.Group(), fx = Math.sin(g.a), fz = Math.cos(g.a), rx = fz, rz = -fx, sel = st.sel === it.id;
      const state = st.next == null ? "" : st.next === it.id ? "next" : (typeof it.id === "number" && it.id < st.done) ? "done" : "";
      const col = sel ? COL.sel : state === "next" ? COL.next : state === "done" ? COL.done : COL[it.kind], op = st.dim && state !== "next" && !sel ? 0.35 : 0.85;
      const pm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false });
      const ys = [-1, 1].map((sd) => { const px = g.x + rx * sd * g.w / 2, pz = g.z + rz * sd * g.w / 2, gh = this.world.ground(px, pz, {}, g.y + 2).h, p = new THREE.Mesh(POST, pm); p.position.set(px, gh - 0.2, pz); grp.add(p); return gh; });
      const top = Math.max(ys[0], ys[1]) + 4.6, chk = it.kind === "finish" || (it.kind === "start" && race.mode === "lap");
      const tx = label(it.txt, col, state === "next" || it.kind === "finish" ? "#141518" : "#F2F0EA", chk);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(g.w, 1.1), new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: Math.min(1, op + 0.1), side: THREE.DoubleSide, depthWrite: false }));
      ban.position.set(g.x, top, g.z); ban.rotation.y = g.a + Math.PI; grp.add(ban);
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(g.w, 0.7), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op * 0.55, depthWrite: false }));
      ln.rotation.set(-Math.PI / 2, 0, g.a); ln.position.set(g.x, g.y + 0.06, g.z); ln.renderOrder = 3; grp.add(ln);
      if (st.arrows) {   // Richtungspfeil am Boden (Editor)
        const L = Math.min(8, g.w * 0.5), sh = new THREE.Shape(); sh.moveTo(-0.9, 0); sh.lineTo(0.9, 0); sh.lineTo(0.9, L * 0.6); sh.lineTo(2.2, L * 0.6); sh.lineTo(0, L); sh.lineTo(-2.2, L * 0.6); sh.lineTo(-0.9, L * 0.6); sh.closePath();
        const ar = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
        ar.rotation.set(Math.PI / 2, 0, 0); ar.renderOrder = 14; const hold = new THREE.Group(); hold.add(ar); hold.rotation.y = g.a; hold.position.set(g.x, g.y + 0.35, g.z); grp.add(hold);
      }
      this.group.add(grp); this.items.push({ id: it.id, g: g, grp: grp });
    });
  }
  dispose() { this.clear(); this.world.engine.scene.remove(this.group); }
}

// ---------- Ein Rennen ----------
export class RaceRun {
  constructor(race, key, carName, carKey) { this.r = race; this.car = carName || ""; this.key = carKey ? key + "#" + carKey : key; this.best = carKey ? bestOfCar(key, carKey, this.car) : bestOf(key); this.reset(); }
  get lapMode() { return this.r.mode === "lap"; }
  gateAt(i) { return i < this.r.cps.length ? this.r.cps[i] : this.lapMode ? this.r.start : this.r.finish; }
  nextId() { if (this.state === "ready") return "start"; if (this.state !== "run") return null; return this.next < this.r.cps.length ? this.next : this.lapMode ? "start" : "finish"; }
  nextGate() { return this.state === "ready" ? this.r.start : this.state === "run" ? this.gateAt(this.next) : null; }
  reset() { this.state = "ready"; this.t = 0; this.lapT = 0; this.lap = 0; this.next = 0; this.splits = []; this.laps = []; this.msg = null; this.rec = []; this.recT = 0; this.newBest = {}; this.result = null; }
  // Vergleich: Runden-Modus mit der besten Runde, One-Way mit dem besten Lauf
  ref() { return this.lapMode ? this.best.lap : this.best.run; }
  update(dt, p0, p1, pose) {
    if (this.msg) { this.msg.age += dt; if (this.msg.age > 3) this.msg = null; }
    if (this.state === "ready") { if (this.r.start && crosses(this.r.start, p0, p1)) this.begin(pose); return; }
    if (this.state !== "run") return;
    this.t += dt; this.lapT += dt; this.recT += dt;
    if (this.recT >= GH_DT && pose) { this.recT -= GH_DT; this.sample(pose); }
    const G = this.gateAt(this.next); if (!G || !crosses(G, p0, p1)) return;
    const tt = this.lapMode ? this.lapT : this.t;
    if (this.next < this.r.cps.length) {   // Checkpoint
      this.splits.push(tt); const R = this.ref(); this.msg = { k: this.next, t: tt, delta: R && R.splits[this.next] != null ? tt - R.splits[this.next] : null, age: 0 }; this.next++; return;
    }
    if (pose) this.sample(pose);
    if (this.lapMode) this.lapDone(pose); else this.runDone();
  }
  begin(pose) { this.state = "run"; this.t = 0; this.lapT = 0; this.lap = 1; this.next = 0; this.splits = []; this.rec = []; this.recT = 0; if (pose) this.sample(pose); }
  sample(P) { const tt = this.lapMode ? this.lapT : this.t; this.rec.push(Math.round(tt * 1000), Math.round(P.p.x * 100), Math.round(P.p.y * 100), Math.round(P.p.z * 100), Math.round(P.q.x * 1e4), Math.round(P.q.y * 1e4), Math.round(P.q.z * 1e4), Math.round(P.q.w * 1e4)); }
  lapDone(pose) {
    const lt = this.lapT, b = this.best.lap, better = !b || lt < b.t;
    this.msg = { lap: true, n: this.lap, t: lt, delta: b ? lt - b.t : null, best: better, age: 0 }; this.laps.push(lt);
    if (better) { this.best.lap = { t: lt, splits: this.splits.slice(), car: this.car, g: this.rec.slice() }; this.newBest.lap = true; saveBest(this.key, this.best); this.ghostNew = true; }
    if (this.lap >= this.r.laps) {
      this.state = "done"; const R = this.best.race || (this.best.race = {}), old = R[this.r.laps];
      this.result = { total: this.t, laps: this.laps.slice(), bestLap: Math.min(...this.laps), old: old == null ? null : old, better: old == null || this.t < old };
      if (this.result.better) { R[this.r.laps] = this.t; saveBest(this.key, this.best); }
      return;
    }
    this.lap++; this.lapT = 0; this.next = 0; this.splits = []; this.rec = []; this.recT = 0; if (pose) this.sample(pose);
  }
  runDone() {
    const tt = this.t, b = this.best.run, better = !b || tt < b.t;
    this.state = "done"; this.msg = { lap: true, t: tt, delta: b ? tt - b.t : null, best: better, age: 0 };
    this.result = { total: tt, old: b ? b.t : null, better: better, splits: this.splits.slice() };
    if (better) { this.best.run = { t: tt, splits: this.splits.slice(), car: this.car, g: this.rec.slice() }; this.newBest.run = true; saveBest(this.key, this.best); this.ghostNew = true; }
  }
  // Zeit, mit der der Ghost läuft (Runden-Modus: Rundenzeit, One-Way: Laufzeit); null = Ghost aus
  ghostTime() { return this.state === "run" ? (this.lapMode ? this.lapT : this.t) : null; }
}

// ---------- Ghost: durchsichtiges Auto, spielt die Spur der Bestzeit ab ----------
export class Ghost {
  constructor(world, def) {
    this.world = world; const d = this.d = normCar(def), rn = world.engine.renderer;
    const m = d.mdl && rn ? carAusModell(d, rn) : carModel(d.color); this.group = m.group; this.wheels = m.wheels;
    this.group.traverse((o) => {
      if (!o.isMesh) return; if (o.userData.schattenProxy) { o.visible = false; return; } const ms = Array.isArray(o.material) ? o.material : [o.material];
      const nm = ms.map((x) => { const c = x.clone(); c.transparent = true; c.opacity = 0.32; c.depthWrite = false; if (c.emissive) c.emissive.set(0x000000); return c; });
      o.material = Array.isArray(o.material) ? nm : nm[0]; o.castShadow = false; o.receiveShadow = false;
    });
    this.wheels.forEach((w, i) => { w.mesh.scale.setScalar(d.R / 0.33); const xz = d.wheels[i]; w.pivot.position.set(xz[0], mountOf(d) - d.rest * 0.25, xz[1]); });
    this.group.visible = false; world.engine.scene.add(this.group); this.g = null; this.i = 0; this._q0 = new THREE.Quaternion(); this._q1 = new THREE.Quaternion();
  }
  setTrack(g) { this.g = g && g.length >= 16 ? g : null; this.i = 0; if (!this.g) this.group.visible = false; }
  update(t) {
    const g = this.g; if (!g || t == null) { this.group.visible = false; return; }
    const ms = t * 1000, n = g.length / 8; if (ms > g[(n - 1) * 8] + 400) { this.group.visible = false; return; }   // Ghost ist schon im Ziel
    let i = Math.min(this.i, n - 2); if (g[i * 8] > ms) i = 0; while (i < n - 2 && g[(i + 1) * 8] <= ms) i++; this.i = i;
    const a = i * 8, b = (i + 1) * 8, k = clamp((ms - g[a]) / Math.max(1, g[b] - g[a]), 0, 1);
    this.group.position.set((g[a + 1] + (g[b + 1] - g[a + 1]) * k) / 100, (g[a + 2] + (g[b + 2] - g[a + 2]) * k) / 100, (g[a + 3] + (g[b + 3] - g[a + 3]) * k) / 100);
    this._q0.set(g[a + 4], g[a + 5], g[a + 6], g[a + 7]).normalize(); this._q1.set(g[b + 4], g[b + 5], g[b + 6], g[b + 7]).normalize();
    this.group.quaternion.copy(this._q0).slerp(this._q1, k); this.group.visible = true;
  }
  dispose() { this.world.engine.scene.remove(this.group); this.group.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); }); }
}

export function fmtTime(t) { if (t == null) return "–"; const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2); }
export function fmtDelta(d) { return (d < 0 ? "−" : "+") + Math.abs(d).toFixed(2); }
