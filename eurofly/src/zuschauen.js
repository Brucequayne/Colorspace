// ===== zuschauen.js · Den anderen Spielern live zuschauen (seit v0.56) =====
// Im Multiplayer öffnet der Knopf im Pausenmenü statt des Replays diese Kamera. Nur live, ohne Zeitleiste, und nur auf die Mitspieler, nie auf das eigene Flugzeug
// (sitzen beide in einem Flugzeug, ist es das gemeinsame). Das eigene Flugzeug fliegt derweil mit Autopilot weiter oder steht.
// Kameras: 1 Verfolger, 2 Vorbeiflug (steht am Weg des Flugzeugs und zoomt mit), 3 Free Cam (wie im Replay-Editor).
import * as THREE from "three";
import { t, addTexts, L2, clamp, el } from "ef/core.js";
import { MP } from "ef/multiplayer.js";
import { HEIGHT } from "ef/figur.js";
import { strahl } from "ef/hangar.js";

addTexts({
  zuBtn: L2("🎥 Mitspieler zuschauen", "🎥 Watch other players"), zuKein: L2("Gerade ist niemand da, dem du zuschauen kannst.", "There is nobody to watch right now."), zuTief: L2("Zuschauen geht am Boden im Stand oder in der Luft ab 150 m über Grund.", "Watching works on the ground when stopped, or in the air above 150 m."), zuAp: L2("Der Autopilot hält dein Flugzeug, solange du zuschaust.", "The autopilot holds your aircraft while you are watching."), zuAus: L2("Dein Flugzeug braucht dich.", "Your aircraft needs you."), zuWeg: L2("{n} ist nicht mehr da.", "{n} is no longer there."),
  zuLive: L2("LIVE", "LIVE"), zuV: L2("Verfolger", "Chase"), zuB: L2("Vorbeiflug", "Fly-by"), zuF: L2("Free Cam", "Free cam"), zuFolgt: L2("Blick folgt", "Look follows"), zuMit: L2("Mitfliegen", "Fly along"), zuHin: L2("Ans Flugzeug", "To the aircraft"), zuEnde: L2("✕ Beenden", "✕ Exit"), zuFuss: L2("zu Fuß", "on foot"), zuBod: L2("am Boden", "on the ground"),
  zuHV: L2("Mausrad: Abstand · Maus ziehen: umschauen · 1/2/3: Kamera · Esc: zurück", "Wheel: distance · drag mouse: look around · 1/2/3: camera · Esc: back"), zuHB: L2("Die Kamera steht am Weg des Flugzeugs und sucht sich nach dem Vorbeiflug den nächsten Platz · Mausrad: Zoom · 1/2/3: Kamera · Esc: zurück", "The camera stands along the aircraft's path and finds its next spot after the pass · wheel: zoom · 1/2/3: camera · Esc: back"), zuHF: L2("W/A/S/D fahren, Q/E runter/hoch, Umschalt schnell · Maus ziehen: drehen · Mausrad: Zoom · 1/2/3: Kamera · Esc: zurück", "W/A/S/D move, Q/E down/up, Shift fast · drag mouse: rotate · wheel: zoom · 1/2/3: camera · Esc: back")
});
export const STUMM = { k: () => false, poll: () => null };   /* Eingaben fürs eigene Flugzeug, solange man zuschaut */
const V = () => new THREE.Vector3(), O = new THREE.Vector3(0, 1, 0);

export class Zuschauer {
  /* Darf man gerade? null = ja, sonst Textschlüssel */
  static warumNicht(F) { if (!MP.voll) return "zuKein"; if (F.leer || F.fuss.an || F.crashed || MP.mf.folgt()) return null; if (F.air ? F.hoehe < 150 : F.v.length() > 0.5) return "zuTief"; return null; }
  constructor(F) {
    this.F = F; this.id = MP.leute.keys().next().value; this.name = MP.leute.get(this.id).name; this.cam = "v"; this.yaw = 0.5; this.pit = 0.14; this.dist = 1; this.zoom = this.zoomT = 1; this.p = V(); this.v = V(); this.q = new THREE.Quaternion(); this.kurs = null; this.fc = { pos: V(), yaw: 0, pitch: 0, folgt: true, mit: false }; this.sp = V(); this.sq = new THREE.Quaternion(); this.neu = true; this.da = false;
    const c = F.eng.camera; this.snap = { mode: F.camMode, fov: c.fov, near: c.near, block: F.blockiert }; F.camMode = 0; F.blockiert = true; F.look.drag = null;
    if (!F.leer && !F.fuss.an && !F.crashed && !MP.mf.folgt()) { if (F.air) { if (F.ap.m !== 7) { Object.assign(F.ap, F.apWerte(), { set: true, on: true }); F.apPanel(true); } F.app.toast(t("zuAp"), 5000); } else { F.thr = 0; F.handbrake = true; F.hebel(); } }
    F.root.classList.add("ef-rpmode", "ef-zumode"); this.bauen(); this.zeigen();
  }
  bauen() {
    const u = this.ui = el("div", "ef-rx ef-zu", '<div class="ef-rxrow"><span class="ef-zulive">' + t("zuLive") + '</span><b class="ef-zun"></b><span class="ef-zuw"></span><span class="ef-rxgap"></span><button data-z="aus">' + t("zuEnde") + '</button></div><div class="ef-rxrow"><div class="ef-rxseg">' + [["v", "zuV"], ["b", "zuB"], ["f", "zuF"]].map((c, i) => '<button data-zc="' + c[0] + '"><kbd>' + (i + 1) + "</kbd> " + t(c[1]) + "</button>").join("") + '</div><label class="ef-rxchk ef-rxfree"><input type="checkbox" data-zi="folgt" checked> ' + t("zuFolgt") + '</label><label class="ef-rxchk ef-rxfree"><input type="checkbox" data-zi="mit"> ' + t("zuMit") + '</label><button data-z="hin" class="ef-rxfree">' + t("zuHin") + '</button><span class="ef-rxzoom"></span></div><p class="ef-rxhint"></p>');
    this.F.app.ui.appendChild(u); u.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; b.blur(); const c = b.getAttribute("data-zc"), a = b.getAttribute("data-z"); if (c) this.setCam(c); else if (a === "aus") this.F.zuschauEnde(); else if (a === "hin") this.ansFlugzeug(); }); u.addEventListener("change", (e) => { const k = e.target.getAttribute("data-zi"); if (k) { this.fc[k] = e.target.checked; e.target.blur(); } });
  }
  setCam(c) { const k = this.F.eng.camera; if (c === "f" && this.cam !== "f") { this.fc.pos.copy(k.position); const e = new THREE.Euler().setFromQuaternion(k.quaternion, "YXZ"); this.fc.yaw = e.y; this.fc.pitch = e.x; this.sp.copy(k.position); this.sq.copy(k.quaternion); } this.cam = c; this.platz = null; this.zoom = this.zoomT = 1; this.neu = c !== "f"; this.zeigen(); }
  ansFlugzeug() { const d = this.R * 3.2, f = V().set(0, 0, 1).applyQuaternion(this.q); f.y = 0; f.normalize(); this.fc.pos.copy(this.p).addScaledVector(f, d).add(V().set(f.z, 0, -f.x).multiplyScalar(d * 0.5)); this.fc.pos.y += d * 0.15; this.fc.pos.y = Math.max(this.fc.pos.y, this.boden(this.fc.pos) + 2); this.fc.folgt = true; this.ui.querySelector('[data-zi="folgt"]').checked = true; this.neu = true; }
  zeigen() { const u = this.ui; u.querySelectorAll("[data-zc]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-zc") === this.cam))); u.querySelectorAll(".ef-rxfree").forEach((x) => { x.hidden = this.cam !== "f"; }); u.querySelector(".ef-rxhint").textContent = t({ v: "zuHV", b: "zuHB", f: "zuHF" }[this.cam]); }
  boden(p) { return Math.max(this.F.Z.wp.wy, this.F.world.ground(p.x, p.z, this.tg || (this.tg = {})).h); }
  /* Wo ist der andere gerade? */
  ziel() {
    const F = this.F, A = MP.leute.get(this.id); if (!A) return false; const gem = MP.mf.an && MP.mf.da && MP.mf.von === this.id && !A.fuss && !F.leer; this.fuss = false;
    if (gem) { this.p.copy(F.p); this.q.copy(F.q); this.v.copy(F.v); this.R = F.M.span ? Math.max(F.M.span, F.M.L) / 2 : 20; this.H = F.M.H; this.air = F.air; this.typ = F.d.name; }
    else if (A.fuss && A.pl) { this.fuss = true; this.p.copy(A.pl.p); this.q.setFromAxisAngle(O, A.pl.face); this.v.set(0, 0, 0); this.R = 2.2; this.H = HEIGHT * 1.7; this.air = false; this.typ = t("zuFuss"); }
    else if (A.P && A.typ && A.buf.length) { this.p.copy(A.p); this.q.copy(A.q); this.v.copy(A.v); this.R = A.R; this.H = A.M.H; this.air = A.air; this.typ = A.T.name; } else return false; return true;
  }
  // ---------- Eingaben (aus flight.js) ----------
  wheel(e) { const k = Math.exp(e.deltaY * 0.0012); if (this.cam === "v") this.dist = clamp(this.dist * k, 0.45, 12); else this.zoomT = clamp(this.zoomT / k, 0.5, 14); }
  down(e) { this.drag = { x: e.clientX, y: e.clientY }; e.preventDefault(); return true; }
  move(e) {
    const d = this.drag, dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; if (this.cam === "v") { this.yaw -= dx * 0.006; this.pit = clamp(this.pit + dy * 0.004, -1.3, 1.45); return; } if (this.cam !== "f") return;
    if (this.fc.folgt && Math.abs(dx) + Math.abs(dy) > 0) { const q = new THREE.Euler().setFromQuaternion(this.F.eng.camera.quaternion, "YXZ"); this.fc.yaw = q.y; this.fc.pitch = q.x; this.fc.folgt = false; this.ui.querySelector('[data-zi="folgt"]').checked = false; } const z = 1 / this.zoomT; this.fc.yaw -= dx * 0.005 * z; this.fc.pitch = clamp(this.fc.pitch - dy * 0.004 * z, -1.5, 1.5);
  }
  up() { this.drag = null; }
  key(e) { const c = e.code; if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "checkbox") return false; if (c === "Escape") { this.F.zuschauEnde(); return true; } if (c === "Digit1") this.setCam("v"); else if (c === "Digit2") this.setCam("b"); else if (c === "Digit3") this.setCam("f"); return c !== "F5" && c !== "F11" && c !== "F12" && !e.ctrlKey && !e.metaKey; }
  // ---------- jedes Bild, statt der Kamera des Flugs ----------
  kamera(dt) {
    const F = this.F, cam = F.eng.camera; if (!MP.voll || !MP.leute.has(this.id)) { F.zuschauEnde("zuWeg", this.name); return; }
    if (!F.leer && !F.fuss.an && !MP.mf.folgt() && (F.crashed || (F.air && (F.ap.m !== 7 || F.hoehe < 90)))) { F.zuschauEnde("zuAus"); return; }
    const war = this.p.clone(), da = this.ziel(); if (da && (!this.da || war.distanceTo(this.p) > 600)) { this.neu = true; this.platz = null; } this.da = da || this.da; if (!this.da) return;
    this.zoom += (this.zoomT - this.zoom) * (this.neu ? 1 : 1 - Math.exp(-dt * 8)); let fov = 55; const T = this.T || (this.T = V()); T.copy(this.p); T.y += this.H * 0.3;
    const f = V().set(0, 0, 1).applyQuaternion(this.q), k = Math.atan2(f.x, f.z); if (this.kurs == null || this.neu) this.kurs = k; else { let d = k - this.kurs; d = Math.atan2(Math.sin(d), Math.cos(d)); this.kurs += d * Math.min(1, dt * 1.8); }
    if (this.cam === "v") { const y = this.kurs + this.yaw, d = this.R * 2.7 * this.dist, c = Math.cos(this.pit); cam.position.set(T.x - Math.sin(y) * c * d, T.y + Math.sin(this.pit) * d, T.z - Math.cos(y) * c * d); { let u = 1; if (!this.air) F.world.objs.hl.forEach((o) => { if (Math.hypot(o.e.x - T.x, o.e.z - T.z) < 200) u = Math.min(u, strahl(o.e, T, cam.position)); }); if (u < 1) cam.position.lerpVectors(T, cam.position, Math.max(0.12, u - 0.04)); }   /* im Hangar drin bleiben */ cam.position.y = Math.max(cam.position.y, this.boden(cam.position) + (this.fuss ? 0.4 : 1.5)); cam.lookAt(T); }
    else if (this.cam === "b") {
      const s = this.v.length(), P = this.platz, weg = P ? P.distanceTo(T) : 1e9, ab = P ? V().copy(T).sub(P).dot(this.v) > 0 : false; if (!P || (ab && weg > Math.max(this.R * 9, s * 6)) || weg > Math.max(this.R * 14, s * 14)) this.stelle(s, f);
      cam.position.copy(this.platz); cam.lookAt(T); const d = Math.max(1, this.platz.distanceTo(T)); fov = clamp(2 * Math.atan(this.R * 2.1 / d) * 180 / Math.PI, 6, 60); if (this.fv == null || this.neu) this.fv = fov; this.fv += (fov - this.fv) * Math.min(1, dt * 2.5); fov = this.fv;
    } else {
      const C = this.fc, I = F.inp, v = (this.fuss ? 6 : 45) * (I.k("ShiftLeft", "ShiftRight") ? 8 : 1) * dt, fw = V().set(-Math.sin(C.yaw), 0, -Math.cos(C.yaw)); if (C.folgt) { fw.copy(T).sub(C.pos); fw.y = 0; if (fw.lengthSq() < 1) fw.set(0, 0, 1); fw.normalize(); } const rt = V().set(-fw.z, 0, fw.x);
      if (C.mit && !this.neu) { const dd = V().copy(this.p).sub(war); C.pos.add(dd); this.sp.add(dd); } if (I.k("KeyW")) C.pos.addScaledVector(fw, v); if (I.k("KeyS")) C.pos.addScaledVector(fw, -v); if (I.k("KeyD")) C.pos.addScaledVector(rt, v); if (I.k("KeyA")) C.pos.addScaledVector(rt, -v); if (I.k("KeyE")) C.pos.y += v; if (I.k("KeyQ")) C.pos.y -= v; C.pos.y = Math.max(C.pos.y, this.boden(C.pos) + 1);
      const a = this.neu ? 1 : 1 - Math.exp(-dt * 12), q = this.tq || (this.tq = new THREE.Quaternion()); this.sp.lerp(C.pos, a); if (C.folgt) q.setFromRotationMatrix((this.mm || (this.mm = new THREE.Matrix4())).lookAt(this.sp, T, O)); else q.setFromEuler(new THREE.Euler(C.pitch, C.yaw, 0, "YXZ")); this.sq.slerp(q, a); cam.position.copy(this.sp); cam.quaternion.copy(this.sq);
    }
    fov = clamp(fov / this.zoom, 2, 75); if (Math.abs(cam.fov - fov) > 1e-3 || Math.abs(cam.near - 0.8) > 1e-3) { cam.fov = fov; cam.near = 0.8; cam.updateProjectionMatrix(); } cam.userData.zoom = 55 / fov; this.neu = false; F.eng.focus(this.p); if (F.eng.style) F.eng.style.ctx.fokus = cam.position.distanceTo(this.p);
    if ((this.uT = (this.uT || 0) - dt) <= 0) { this.uT = 0.25; const u = this.ui, h = Math.max(0, this.p.y - F.world.ground(this.p.x, this.p.z, {}).h - this.H * 0.4), A = MP.leute.get(this.id); u.querySelector(".ef-zun").textContent = A.name; u.querySelector(".ef-zuw").textContent = this.typ + (this.fuss ? "" : " · " + Math.round(this.v.length() * 3.6) + " km/h · " + (this.air ? Math.round(h) + " m" : t("zuBod"))); u.querySelector(".ef-rxzoom").textContent = this.cam === "v" ? "" : this.zoomT.toFixed(1) + "×"; }
  }
  /* Platz für den Vorbeiflug: 5 s voraus, etwas neben dem Weg. Über Land im Endanflug steht die Kamera dadurch am Boden neben der Bahn */
  stelle(s, f) {
    const r = V().copy(s > 3 ? this.v : f); r.y = 0; if (r.lengthSq() < 1e-6) r.set(0, 0, 1); r.normalize(); this.seite = -(this.seite || -1); const w = Math.max(this.R * 2.2, s * 5), P = this.platz = V().copy(this.p); if (s > 3) P.addScaledVector(this.v, w / s); else P.addScaledVector(r, w); P.addScaledVector(V().set(r.z, 0, -r.x), this.seite * (this.R * 1.5 + 12)); const b = this.boden(P); P.y = clamp(P.y - this.R * 0.3, b + (this.fuss ? 1.7 : 3), Math.max(b + 3, P.y + 5)); this.neu = true;
  }
  ende() { const F = this.F, c = F.eng.camera, s = this.snap; F.camMode = s.mode; F.blockiert = s.block; c.fov = s.fov; c.near = s.near; c.userData.zoom = 1; c.updateProjectionMatrix(); F.root.classList.remove("ef-rpmode", "ef-zumode"); this.ui.remove(); if (F.fuss.an) F.fuss.cam.snap = true; F.camQ.copy(F.q); }
}
export const ZU_CSS = `
.ef-zulive{background:#ED6A5E;color:#fff;font:800 11px system-ui,sans-serif;letter-spacing:.08em;padding:4px 8px;border-radius:7px}.ef-zun{color:#fff;font-size:15px}.ef-zuw{color:#C6C9CF;font-size:13px;font-variant-numeric:tabular-nums}.ef-rx.ef-zu{padding-right:14px}.ef-root .ef-zumode>.ef-tpf{display:flex!important}
`;

