// ===== replay.js · Aufnahme und Replay-Editor =====
// Aufnahme: 30 Bilder/s, je Bild alle Spieler (Position, Blick, Waffe, Animationszustand), dazu Ereignisse (Schüsse, Treffer, Abschüsse).
// Es bleiben die letzten 4 Minuten (Speicher). Replay-Editor: Zeitleiste, Tempo, Kamera (Ego, Verfolger, frei), Style-Editor bei laufendem Bild.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, clamp, lerp, damp, DEG, download, RIV } from "riv/core.js";
import { Avatar, unpackAnim } from "riv/avatar.js";
import { weaponList, weaponById } from "riv/weapons.js";

addTexts({
  rTitle: L2("Replay-Editor", "Replay editor"), rEgo: L2("Ego", "First person"), rFollow: L2("Verfolger", "Follow"), rFree: L2("Frei", "Free"), rStyle: L2("Style-Editor", "Style editor"),
  rBack: L2("Zurück", "Back"), rExport: L2("Replay exportieren", "Export replay"), rImport: L2("Replay laden …", "Load replay …"), rNone: L2("Noch keine Aufnahme. Erst eine Runde spielen (Training oder online).", "No recording yet. Play a round first (training or online)."),
  rHelp: L2("Leertaste Pause · ←/→ 1 s · , / . Einzelbild · Frei: rechte Maus drehen, WASD fahren, Shift schneller, Q/E runter/hoch", "Space pause · ←/→ 1 s · , / . single frame · Free: right mouse look, WASD move, Shift faster, Q/E down/up"),
  rBad: L2("Das ist kein Rivals-Replay.", "This is not a Rivals replay.")
});
export const REPLAY_FORMAT = "rivals-replay";
const KEEP = 240;   // Sekunden

export class Recorder {
  constructor(map) { this.F = []; this.E = []; this.map = map ? { id: map.id, name: map.name } : null; }
  frame(tm, L) { this.F.push({ t: tm, L: L.map((x) => [x[0], x[1], x[2], JSON.parse(JSON.stringify(x[3]))]) }); while (this.F.length && this.F[0].t < tm - KEEP) this.F.shift(); }
  event(tm, e) { if (e.type === "dmg" || e.type === "spawn") return; this.E.push({ t: tm, e: e }); while (this.E.length && this.E[0].t < tm - KEEP) this.E.shift(); }
  data() { return { format: REPLAY_FORMAT, v: 1, map: this.map, F: this.F.slice(), E: this.E.slice() }; }
}

export class Replay {
  constructor(app, o) {
    this.app = app; this.engine = app.engine; this.world = app.world; this.cv = this.engine.renderer.domElement; this.o = o || {};
    this.back = this.o.back || "menu";
    this.world.helpers.visible = false; this.world.setLightMode("game");
    this.wl = weaponList(); this.av = new Map(); this.fx = []; this.keys = {};
    this.R = this.o.rec || app.lastRec || null;
    this.tm = 0; this.play = true; this.speed = 1; this.cam = "follow"; this.sel = null; this.free = { p: new THREE.Vector3(0, 6, 10), yaw: 0, pitch: -0.3 }; this.ei = 0;
    this.build(); this.bind();
    this.load(this.R);
  }
  load(R) {
    this.av.forEach((a) => a.dispose()); this.av.clear(); this.R = R;
    if (!R || !R.F || R.F.length < 2) { this.$("#rv-rpinfo").textContent = t("rNone"); this.t0 = 0; this.t1 = 0; return; }
    this.t0 = R.F[0].t; this.t1 = R.F[R.F.length - 1].t; this.tm = this.t0;
    const ids = new Map(); R.F.forEach((f) => f.L.forEach((x) => { if (!ids.has(x[0])) ids.set(x[0], x); }));
    ids.forEach((x, id) => this.av.set(id, new Avatar(this.engine.scene, this.world, { id: id, name: x[1], color: x[2], weapon: weaponById(x[3][9], this.wl) })));
    this.sel = ids.keys().next().value; this.ei = 0;
    this.renderPlayers(); this.$("#rv-rpinfo").textContent = (R.map && R.map.name ? R.map.name + " · " : "") + ((this.t1 - this.t0).toFixed(1)) + " s";
    const f0 = R.F[0].L.find((x) => x[0] === this.sel); if (f0) { this.free.p.set(f0[3][0] - 4, f0[3][1] + 4, f0[3][2] - 4); }
  }
  $(s) { return this.root.querySelector(s); }
  build() {
    this.root = el("div", "rv-rx",
      '<div class="rv-rxrow"><b>' + t("rTitle") + '</b><button data-r="play" id="rv-rpp">❚❚</button>' + [0.25, 0.5, 1, 2].map((s) => '<button data-rs="' + s + '">' + s + "×</button>").join("") +
      '<i class="rv-sp"></i>' + ["ego", "follow", "free"].map((c) => '<button data-rc="' + c + '">' + t(c === "ego" ? "rEgo" : c === "follow" ? "rFollow" : "rFree") + "</button>").join("") +
      '<select id="rv-rpsel"></select><i class="rv-sp"></i><button data-r="style">🎨 ' + t("rStyle") + '</button><button data-r="exp">⬇</button><button data-r="imp" title="' + t("rImport") + '">⬆</button><button data-r="back">' + t("rBack") + "</button></div>" +
      '<div class="rv-rxrow"><span id="rv-rptm">0.0</span><input type="range" id="rv-rpbar" min="0" max="1000" value="0" step="1"><span id="rv-rpinfo"></span></div>' +
      '<div class="rv-rxhelp">' + esc(t("rHelp")) + '</div><input type="file" id="rv-rpfile" accept=".json" hidden>');
    this.app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.rs) { this.speed = +b.dataset.rs; this.mark(); return; }
      if (b.dataset.rc) { this.cam = b.dataset.rc; this.mark(); return; }
      const a = b.dataset.r;
      if (a === "play") { this.play = !this.play; this.mark(); }
      else if (a === "style") this.app.openStyle(!(this.app.styleOpen && this.app.styleOpen()));
      else if (a === "exp" && this.R) download("Rivals_Replay_" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".json", JSON.stringify(this.R));
      else if (a === "imp") this.$("#rv-rpfile").click();
      else if (a === "back") { this.app.openStyle(false); this.app.go(this.back); }
    });
    this.$("#rv-rpbar").addEventListener("input", (e) => { this.tm = lerp(this.t0, this.t1, +e.target.value / 1000); this.ei = 0; this.fxClear(); });
    this.$("#rv-rpsel").addEventListener("change", (e) => { this.sel = e.target.value; });
    this.$("#rv-rpfile").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return; const r = new FileReader();
      r.onload = () => { let o = null; try { o = JSON.parse(String(r.result)); } catch (x) {} if (!o || o.format !== REPLAY_FORMAT) { this.app.toast(t("rBad")); return; } this.load(o); };
      r.readAsText(f); e.target.value = "";
    });
    this.mark();
  }
  renderPlayers() { const s = this.$("#rv-rpsel"); s.innerHTML = ""; this.av.forEach((a, id) => { const o = document.createElement("option"); o.value = id; o.textContent = a.name; if (id === this.sel) o.selected = true; s.appendChild(o); }); }
  mark() {
    this.$("#rv-rpp").textContent = this.play ? "❚❚" : "▶";
    this.root.querySelectorAll("[data-rs]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.rs === this.speed)));
    this.root.querySelectorAll("[data-rc]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rc === this.cam)));
  }
  bind() {
    this.h = {
      down: (e) => { if (e.button === 2) { this.look = { x: e.clientX, y: e.clientY }; if (this.cam !== "free") { this.cam = "free"; this.mark(); } } },
      move: (e) => { if (!this.look) return; const dx = e.clientX - this.look.x, dy = e.clientY - this.look.y; this.look = { x: e.clientX, y: e.clientY }; this.free.yaw -= dx * 0.004; this.free.pitch = clamp(this.free.pitch - dy * 0.004, -1.5, 1.5); },
      up: (e) => { if (e.button === 2) this.look = null; }, ctx: (e) => e.preventDefault(), kup: (e) => { this.keys[e.code] = false; }
    };
    this.cv.addEventListener("mousedown", this.h.down); window.addEventListener("mousemove", this.h.move); window.addEventListener("mouseup", this.h.up); this.cv.addEventListener("contextmenu", this.h.ctx); window.addEventListener("keyup", this.h.kup);
  }
  key(e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range") return false;
    const c = e.code; this.keys[c] = true;
    if (c === "Space") { this.play = !this.play; this.mark(); return true; }
    if (c === "ArrowLeft" || c === "ArrowRight") { this.tm = clamp(this.tm + (c === "ArrowLeft" ? -1 : 1), this.t0, this.t1); this.ei = 0; this.fxClear(); return true; }
    if (c === "Comma" || c === "Period") { this.play = false; this.mark(); this.tm = clamp(this.tm + (c === "Comma" ? -1 : 1) / 30, this.t0, this.t1); return true; }
    if (c === "Escape") { if (this.app.styleOpen && this.app.styleOpen()) { this.app.openStyle(false); return true; } this.app.go(this.back); return true; }
    return /^Key[WASDQE]$|^Shift/.test(c);
  }
  // Stand zur Zeit tm: zwei Bilder suchen und dazwischen mischen
  sample(tm) {
    const F = this.R.F; let lo = 0, hi = F.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (F[m].t <= tm) lo = m; else hi = m; }
    const a = F[lo], b = F[hi], k = b.t > a.t ? clamp((tm - a.t) / (b.t - a.t), 0, 1) : 0;
    return { a: a, b: b, k: k };
  }
  update(dt) {
    if (!this.R || !this.R.F || this.R.F.length < 2) { this.engine.camera.position.set(0, 8, 14); this.engine.camera.lookAt(0, 1, 0); return; }
    const prev = this.tm;
    if (this.play) { this.tm += dt * this.speed; if (this.tm >= this.t1) { this.tm = this.t1; this.play = false; this.mark(); } }
    const bar = this.$("#rv-rpbar"); if (document.activeElement !== bar) bar.value = Math.round((this.tm - this.t0) / Math.max(0.001, this.t1 - this.t0) * 1000);
    this.$("#rv-rptm").textContent = (this.tm - this.t0).toFixed(1) + " s";
    const S = this.sample(this.tm), la = (x, y, k) => x + (((y - x + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * k;
    const seen = new Set();
    S.b.L.forEach((xb) => {
      const id = xb[0], A = this.av.get(id); if (!A) return; seen.add(id);
      const xa = S.a.L.find((x) => x[0] === id) || xb, d0 = xa[3], d1 = xb[3], k = S.k;
      if (!d1[11]) { A.setVisible(false); A.alive = false; return; }
      A.alive = true; A.setVisible(!(this.cam === "ego" && id === this.sel));
      if (A.wdef && A.wdef.id !== d1[9]) A.setWeapon(weaponById(d1[9], this.wl));
      const p = new THREE.Vector3(lerp(d0[0], d1[0], k), lerp(d0[1], d1[1], k), lerp(d0[2], d1[2], k));
      A.update(this.play ? dt * this.speed : 0.0001, p, la(d0[6], d1[6], k), la(d0[7], d1[7], k), lerp(d0[8], d1[8], k), unpackAnim(d1[12]), !!d1[10]);
      A._st = { p: p, yaw: la(d0[7], d1[7], k), pitch: lerp(d0[8], d1[8], k), low: d1[12] && (d1[12][0] === 2 || d1[12][0] === 4) };
    });
    this.av.forEach((A, id) => { if (!seen.has(id)) A.setVisible(false); });
    // Ereignisse (Schüsse) im Zeitraum
    if (this.play && this.tm >= prev) {
      const E = this.R.E; while (this.ei < E.length && E[this.ei].t < prev) this.ei++;
      while (this.ei < E.length && E[this.ei].t <= this.tm) { const e = E[this.ei].e; if (e.t === "f") this.shot(e); this.ei++; }
    }
    this.fxUpdate(dt);
    this.camera(dt);
  }
  shot(m) {
    const o = new THREE.Vector3(m.o[0], m.o[1], m.o[2]), e = new THREE.Vector3(m.e[0], m.e[1], m.e[2]), W = this.wl.find((x) => x.id === m.w) || this.wl[0];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([o, e]), new THREE.LineBasicMaterial({ color: W.tracer || "#FFD27A", transparent: true, opacity: 0.85, fog: false }));
    this.engine.scene.add(line); this.fx.push({ o: line, t: 0, d: 0.08 });
  }
  fxUpdate(dt) { for (let i = this.fx.length - 1; i >= 0; i--) { const F = this.fx[i]; F.t += dt * this.speed; F.o.material.opacity = 0.85 * (1 - F.t / F.d); if (F.t >= F.d) { this.engine.scene.remove(F.o); F.o.geometry.dispose(); F.o.material.dispose(); this.fx.splice(i, 1); } } }
  fxClear() { this.fx.forEach((F) => { this.engine.scene.remove(F.o); F.o.geometry.dispose(); F.o.material.dispose(); }); this.fx = []; }
  camera(dt) {
    const cam = this.engine.camera, A = this.av.get(this.sel), st = A && A._st, k = this.keys;
    this.av.forEach((a) => { const fp = a === A && this.cam === "ego"; if (a.fp !== fp) a.setFP(fp); });   // Ego-Kamera: Kopf der Figur ausblenden
    if (this.cam === "free" || !st) {
      const F = this.free, f = new THREE.Vector3(Math.sin(F.yaw) * Math.cos(F.pitch), Math.sin(F.pitch), Math.cos(F.yaw) * Math.cos(F.pitch)), r = new THREE.Vector3(-Math.cos(F.yaw), 0, Math.sin(F.yaw)), sp = (k.ShiftLeft || k.ShiftRight ? 18 : 6) * dt;
      if (k.KeyW) F.p.addScaledVector(f, sp); if (k.KeyS) F.p.addScaledVector(f, -sp); if (k.KeyD) F.p.addScaledVector(r, sp); if (k.KeyA) F.p.addScaledVector(r, -sp); if (k.KeyE) F.p.y += sp; if (k.KeyQ) F.p.y -= sp;
      cam.position.copy(F.p); cam.rotation.set(F.pitch, F.yaw + Math.PI, 0, "YXZ");
    } else if (this.cam === "ego") {
      A.eyePos(st.yaw, cam.position); cam.rotation.set(st.pitch, st.yaw + Math.PI, 0, "YXZ");
    } else {
      const back = new THREE.Vector3(-Math.sin(st.yaw), 0, -Math.cos(st.yaw)), tgt = st.p.clone(); tgt.y += 1.5;
      const want = tgt.clone().addScaledVector(back, 3.4); want.y += 0.6;
      const h = this.world.ray(tgt, want.clone().sub(tgt).normalize(), 3.6, false); if (h) want.copy(tgt).addScaledVector(want.clone().sub(tgt).normalize(), Math.max(0.4, h.distance - 0.25));
      cam.position.lerp(want, 1 - Math.exp(-10 * dt)); cam.lookAt(tgt);
      this.free.p.copy(cam.position); this.free.yaw = Math.atan2(tgt.x - cam.position.x, tgt.z - cam.position.z); this.free.pitch = -0.25;
    }
    if (cam.fov !== 70) { cam.fov = 70; cam.updateProjectionMatrix(); }
    this.engine.focus(st ? st.p : cam.position);
  }
  dispose() {
    this.cv.removeEventListener("mousedown", this.h.down); window.removeEventListener("mousemove", this.h.move); window.removeEventListener("mouseup", this.h.up); this.cv.removeEventListener("contextmenu", this.h.ctx); window.removeEventListener("keyup", this.h.kup);
    this.av.forEach((a) => a.dispose()); this.av.clear(); this.fxClear(); this.root.remove();
  }
}
