// ===== replay.js · Replay-Editor (seit Raycrr v0.19) =====
// Jede Fahrt wird mitgeschrieben (Aufnahme, 30 Bilder/s). Aus Pause oder Ergebnis öffnet „Replay-Editor“ die letzte Fahrt:
// abspielen, spulen, Tempo, Kamera (3rd Person / frei / Motorhaube). Dabei stellt Noah die 3rd-Person-Kamera (kamera.js) und den Look (post.js) ein,
// sieht beides sofort in Bewegung und exportiert es als Raycrr_Kamera_Look.json. „Im Spiel verwenden“ nimmt beides auch beim Fahren (nur in diesem Browser).
import * as THREE from "three";
import { t, addTexts, L2, tl, el, esc, clamp, store, PR } from "rc/core.js";
import { normCar, mountOf } from "rc/car.js";
import { carAusModell } from "rc/carmesh.js";
import { carModel } from "rc/models.js";
import { Verfolger, kameraWerte, KAMERA_STD, KAMERA_INFO, KAMERA_GRUPPEN } from "rc/kamera.js";
import { LOOK_STD, lookWerte, lookNeutral } from "rc/post.js";
import { MotorSound, audioCtx, sndOf } from "rc/motorsound.js";
import { GateMarkers } from "rc/race.js";
export { lookWerte } from "rc/post.js";

export const LOOK_KEY = "raycrr-look-v1";
export function ladeLook() { const o = store.get(LOOK_KEY, null) || {}; return { kamera: kameraWerte(o.kamera), look: lookWerte(o.look), imSpiel: !!o.imSpiel }; }
export function speichereLook(L) { store.set(LOOK_KEY, { kamera: L.kamera, look: L.look, imSpiel: !!L.imSpiel }); }
export { lookNeutral };

// ---------- Aufnahme ----------
// je Bild: t, Position (3), Drehung (4), Geschwindigkeit (3), Lenkwinkel, Federweg (4), Raddrehzahl (4), Drehzahl, Last, Gang, km/h
const ST = 24, HZ = 30, MAXN = 20 * 60 * HZ;
export class Aufnahme {
  constructor(def, info) { this.def = JSON.parse(JSON.stringify(def)); this.info = info || {}; this.clear(); }
  clear() { this.f = []; this.n = 0; this.t = 0; this.acc = 1; }
  add(dt, c) {
    this.t += dt; this.acc += dt; if (this.acc < 1 / HZ || this.n >= MAXN) return; this.acc = 0;
    const w = c.wh, f = this.f;
    f.push(this.t, c.p.x, c.p.y, c.p.z, c.q.x, c.q.y, c.q.z, c.q.w, c.v.x, c.v.y, c.v.z, c.steerA || 0,
      w[0].comp, w[1].comp, w[2].comp, w[3].comp, w[0].om, w[1].om, w[2].om, w[3].om, c.rpm, c.load || 0, c.gear, c.fwdSpeed() * 3.6);
    this.n++;
  }
  // Übungsmodus (seit v0.21): alles nach Zeit t verwerfen – ab hier wird neu aufgenommen
  cut(t) { const f = this.f; let n = this.n; while (n > 1 && f[(n - 1) * ST] > t) n--; f.length = n * ST; this.n = n; this.t = n ? f[(n - 1) * ST] : 0; this.acc = 0; }
  get dauer() { return this.n ? this.f[(this.n - 1) * ST] : 0; }
  // Zustand zur Zeit tt (zwischen zwei Bildern weich überblendet)
  at(tt, o) {
    const f = this.f, n = this.n; o = o || { p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), comp: [0, 0, 0, 0], om: [0, 0, 0, 0], _q: new THREE.Quaternion() };
    let lo = 0, hi = n - 1; if (tt <= f[0]) hi = 0; else if (tt >= f[(n - 1) * ST]) lo = hi = n - 1; else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m * ST] <= tt) lo = m; else hi = m; } }
    const a = lo * ST, b = hi * ST, ta = f[a], tb = f[b], k = tb > ta ? clamp((tt - ta) / (tb - ta), 0, 1) : 0, L = (i) => f[a + i] + (f[b + i] - f[a + i]) * k;
    o.p.set(L(1), L(2), L(3)); o.q.set(f[a + 4], f[a + 5], f[a + 6], f[a + 7]); o._q.set(f[b + 4], f[b + 5], f[b + 6], f[b + 7]); o.q.slerp(o._q, k);
    o.v.set(L(8), L(9), L(10)); o.steer = L(11); for (let i = 0; i < 4; i++) { o.comp[i] = L(12 + i); o.om[i] = L(16 + i); }
    o.rpm = L(20); o.load = L(21); o.gear = f[a + 22]; o.kmh = L(23); return o;
  }
}

// ---------- Texte ----------
addTexts({
  rpTitle: L2("Replay-Editor", "Replay editor"), rpAgain: L2("Nochmal fahren", "Race again"), rpTracks: L2("Rennstrecken", "Race tracks"), rpMenu: L2("Hauptmenü", "Main menu"),
  rpCam: L2("Kamera", "Camera"), rpLook: L2("Look", "Look"), rpC3: L2("3rd Person", "3rd person"), rpCFree: L2("Frei", "Free"), rpCHood: L2("Motorhaube", "Hood"),
  rpExp: L2("Exportieren", "Export"), rpImp: L2("Importieren", "Import"), rpReset: L2("Alles auf Standard", "Reset to default"), rpResetTab: L2("Diesen Reiter zurücksetzen", "Reset this tab"),
  rpInGame: L2("Kamera und Look auch beim Fahren verwenden (nur in diesem Browser)", "Use camera and look while driving too (this browser only)"),
  rpSound: L2("Ton", "Sound"), rpHide: L2("UI ausblenden (H)", "Hide UI (H)"), rpCmp: L2("Vorher (B halten)", "Before (hold B)"),
  rpNone: L2("Noch keine Fahrt aufgenommen – fahr erst ein Rennen.", "No drive recorded yet – race first."),
  rpHint: L2("Leertaste = Abspielen/Pause · ← → = 1 s (Umschalt 5 s) · I / O = Bereich für MP4 · H = UI aus · B = Vorher/Nachher · Frei: Ziehen dreht, Mausrad zoomt", "Space = play/pause · ← → = 1 s (Shift 5 s) · I / O = range for MP4 · H = hide UI · B = before/after · Free: drag rotates, wheel zooms"),
  rpCamHint: L2("Die Werte gelten für die Außenansicht beim Fahren. Exportieren und mir schicken – dann wird das die neue Standard-Kamera.", "These values are the chase view while driving. Export and send them to me – they become the new default camera."),
  rpMp4: L2("MP4 exportieren", "Export MP4"), rpMp4Info: L2("Bereich {a} bis {b} ({d}) · Kamera und Look wie gerade eingestellt.", "Range {a} to {b} ({d}) · camera and look as currently set."),
  rpMp4Hint: L2("Das Video wird Bild für Bild im Browser gerechnet (ohne Ton). Ohne I/O-Bereich wird die ganze Fahrt exportiert.", "The video is rendered frame by frame in your browser (no sound). Without an I/O range the whole drive is exported."),
  rpRes: L2("Auflösung", "Resolution"), rpFps: L2("Bilder pro Sekunde", "Frames per second"), rpMp4Go: L2("Export starten", "Start export"), rpCancel: L2("Abbrechen", "Cancel"),
  rpNoEnc: L2("Dein Browser kann keine Videos kodieren (WebCodecs fehlt). Chrome oder Edge können es.", "Your browser cannot encode video (no WebCodecs). Chrome or Edge can."), rpNoCodec: L2("Kein passender H.264-Encoder für diese Auflösung.", "No suitable H.264 encoder for this resolution."),
  rpMp4Err: L2("Export abgebrochen:", "Export stopped:"), rpStopped: L2("abgebrochen", "cancelled"), rpIOClr: L2("Bereich löschen", "Clear range"),
  rpDone: L2("Gespeichert: {f}", "Saved: {f}"), rpBad: L2("Datei passt nicht (Raycrr_Kamera_Look.json erwartet)", "File does not match (expected Raycrr_Kamera_Look.json)"), rpLoaded: L2("Kamera und Look geladen", "Camera and look loaded"),
  lgMB: L2("Bewegungsunschärfe", "Motion blur"), lgMBArt: L2("Stil", "Style"), lgMBK: L2("Kamera", "Camera"), lgMBR: L2("Tempo (radial)", "Speed (radial)"), lgMBB: L2("Beides", "Both"), lgMBS: L2("Stärke", "Strength"), lgMBAuto: L2("Auto bleibt scharf", "Keep the car sharp"),
  lgLens: L2("Objektiv", "Lens"), lgCA: L2("Chromatische Aberration", "Chromatic aberration"), lgVig: L2("Vignette", "Vignette"), lgVigW: L2("Vignette Weichheit", "Vignette softness"),
  lgLight: L2("Belichtung", "Light"), lgExp: L2("Belichtung", "Exposure"), lgCon: L2("Kontrast", "Contrast"), lgHi: L2("Lichter", "Highlights"), lgSh: L2("Tiefen", "Shadows"), lgWh: L2("Weiß", "Whites"), lgBl: L2("Schwarz", "Blacks"),
  lgDet: L2("Details", "Detail"), lgCla: L2("Klarheit", "Clarity"), lgStr: L2("Struktur", "Texture"),
  lgCol: L2("Farbe", "Colour"), lgTmp: L2("Temperatur", "Temperature"), lgTint: L2("Tönung", "Tint"), lgHue: L2("Farbton (alle)", "Hue (all)"), lgSat: L2("Sättigung", "Saturation"), lgVib: L2("Dynamik", "Vibrance"),
  lgHsl: L2("HSL-Farbmixer", "HSL colour mixer"), lgH: L2("Farbton", "Hue"), lgS: L2("Sättigung", "Saturation"), lgL: L2("Luminanz", "Luminance"), lgHslReset: L2("Farbe zurücksetzen", "Reset colour"),
  lgStyle: L2("Stil-Effekte", "Style effects"), lgBloom: L2("Glow (Bloom)", "Glow (bloom)"), lgBloomS: L2("Glow ab Helligkeit", "Glow threshold"), lgKorn: L2("Filmkorn", "Film grain"), lgKornG: L2("Korngröße", "Grain size"),
  lgSplit: L2("Split-Toning", "Split toning"), lgSplitT: L2("Tiefen-Farbe", "Shadow colour"), lgSplitL: L2("Lichter-Farbe", "Highlight colour"), lgSplitB: L2("Balance", "Balance"), lgKino: L2("Kinobalken (2,39:1)", "Cinema bars (2.39:1)")
});
const HSLN = [L2("Rot", "Red"), L2("Orange", "Orange"), L2("Gelb", "Yellow"), L2("Grün", "Green"), L2("Türkis", "Aqua"), L2("Blau", "Blue"), L2("Lila", "Purple"), L2("Magenta", "Magenta")];
const HSLC = ["#E0483E", "#E8873A", "#E6C83C", "#4FB04A", "#3EC1C4", "#3E6FD8", "#8A4FD0", "#D04FA8"];
// Look-Regler: [Schlüssel, Text, min, max, Schritt, Einheit]
const LG = [
  ["lgLight", [["exp", "lgExp", -3, 3, 0.05, " EV"], ["con", "lgCon", -100, 100, 1, ""], ["hi", "lgHi", -100, 100, 1, ""], ["sh", "lgSh", -100, 100, 1, ""], ["wh", "lgWh", -100, 100, 1, ""], ["bl", "lgBl", -100, 100, 1, ""]]],
  ["lgDet", [["cla", "lgCla", -100, 100, 1, ""], ["str", "lgStr", -100, 100, 1, ""]]],
  ["lgCol", [["tmp", "lgTmp", -100, 100, 1, ""], ["tint", "lgTint", -100, 100, 1, ""], ["hue", "lgHue", -180, 180, 1, "°"], ["sat", "lgSat", -100, 100, 1, ""], ["vib", "lgVib", -100, 100, 1, ""]]],
  ["lgLens", [["ca", "lgCA", 0, 100, 1, ""], ["vig", "lgVig", 0, 100, 1, ""], ["vigW", "lgVigW", 0, 100, 1, ""]]],
  ["lgStyle", [["bloom", "lgBloom", 0, 100, 1, ""], ["bloomS", "lgBloomS", 0, 100, 1, " %"], ["korn", "lgKorn", 0, 100, 1, ""], ["kornG", "lgKornG", 0.5, 5, 0.1, " px"], ["split", "lgSplit", 0, 100, 1, ""], ["splitB", "lgSplitB", -100, 100, 1, ""], ["kino", "lgKino", 0, 100, 1, " %"]]]
];
// mp4-muxer.js (MIT, liegt im Hauptordner) bei Bedarf nachladen – wie EZ Crop
function ladeMuxer() { if (window.Mp4Muxer) return Promise.resolve(); return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "mp4-muxer.js"; s.onload = res; s.onerror = () => rej(new Error("mp4-muxer.js")); document.head.appendChild(s); }); }
async function waehleCodec(w, h, fps, br) {
  for (const codec of ["avc1.640034", "avc1.640033", "avc1.640032", "avc1.640028", "avc1.4d0034", "avc1.4d0028", "avc1.42e034", "avc1.42e028"])
    for (const hw of ["prefer-hardware", "prefer-software"]) {
      const c = { codec: codec, width: w, height: h, bitrate: br, framerate: fps, hardwareAcceleration: hw, avc: { format: "avc" } };
      try { const s = await VideoEncoder.isConfigSupported(c); if (s && s.supported) return c; } catch (e) {}
    }
  return null;
}
const fmtT = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); };
const n1 = (v, st) => { const d = st >= 1 ? 0 : st >= 0.1 ? 1 : 2; return (+v).toFixed(d).replace(".", PR.lang === "en" ? "." : ","); };

export class ReplayEditor {
  constructor(app, opts) {
    this.app = app; this.world = app.world; this.opts = opts || {}; const R = this.rep = this.opts.rep || app.replay;
    if (!R || R.n < 2) { setTimeout(() => { app.toast(t("rpNone")); app.go("menu", { tracks: true }); }, 0); this.dead = true; return; }
    this.L = ladeLook(); this.tab = "kamera"; this.hslSel = 0; this.T = 0; this.play = true; this.rate = 1; this.camArt = "c3"; this.ton = true; this.hidden = false; this.cmp = false;
    const d = this.d = normCar(R.def), rn = app.engine.renderer, m = d.mdl && rn ? carAusModell(d, rn) : carModel(d.color);
    this.group = m.group; this.wheels = m.wheels; this.wheels.forEach((w) => w.mesh.scale.setScalar(d.R / 0.33)); this.spin = [0, 0, 0, 0];
    app.engine.scene.add(this.group);
    this.S = R.at(0); this.vf = new Verfolger(this.world, this.L.kamera); this.free = { yaw: 2.4, pitch: 0.25, dist: 9 };
    if (this.world.race) { this.gates = new GateMarkers(this.world); this.gates.build(this.world.race, { next: -1, done: 0, dim: true }); }
    const ac = audioCtx(); this.msnd = ac ? new MotorSound(sndOf(d), ac) : null; if (this.msnd) this.msnd.red = d.engine.red;
    this.preroll(0); this.buildUI();
    const cv = this.cv = app.engine.renderer.domElement;
    this.onDown = (e) => { if (this.camArt === "frei") { this.drag = { x: e.clientX, y: e.clientY }; } };
    this.onMove = (e) => { if (!this.drag) return; this.free.yaw -= (e.clientX - this.drag.x) * 0.006; this.free.pitch = clamp(this.free.pitch + (e.clientY - this.drag.y) * 0.004, -0.1, 1.4); this.drag = { x: e.clientX, y: e.clientY }; };
    this.onUp = () => { this.drag = null; };
    this.onWheel = (e) => { if (this.camArt !== "frei") return; e.preventDefault(); this.free.dist = clamp(this.free.dist * Math.exp(e.deltaY * 0.0012), 2.5, 60); };
    this.onKU = (e) => { if (e.code === "KeyB") this.setCmp(false); };
    cv.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); cv.addEventListener("wheel", this.onWheel, { passive: false }); window.addEventListener("keyup", this.onKU);
  }
  // Kamera-Trägheit wie in der Fahrt: 2 s vor dem Zeitpunkt beginnen und bis dahin nachrechnen (nach Spulen und bei geänderten Werten)
  preroll(T) {
    const R = this.rep, t0 = Math.max(0, T - 2.5), cam = this.app.engine.camera, S = R.at(t0, this.S); this.vf.K = this.L.kamera;
    this.vf.snap(S.p, S.q); const h = 1 / 60;
    for (let tt = t0; tt < T; tt += h) { R.at(tt, S); this.vf.update(h, S, null, cam); }
    R.at(T, S); this.vf.update(1e-3, S, null, cam);
  }
  key(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return false;
    if (e.code === "Space") { this.setPlay(!this.play); return true; }
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") { this.seek(this.T + (e.code === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 5 : 1)); return true; }
    if (e.code === "KeyI" || e.code === "KeyO") { this.setIO(e.code === "KeyI" ? "i" : "o"); return true; }
    if (e.code === "KeyH") { this.hidden = !this.hidden; this.root.classList.toggle("rc-rphide", this.hidden); return true; }
    if (e.code === "KeyB") { if (!e.repeat) this.setCmp(true); return true; }
    if (e.code === "Escape" && this.hidden) { this.hidden = false; this.root.classList.remove("rc-rphide"); return true; }
    return false;
  }
  setCmp(v) { this.cmp = v; const b = this.root && this.root.querySelector("[data-rp=cmp]"); if (b) b.setAttribute("aria-pressed", String(v)); }
  setPlay(v) { this.play = v; if (v && this.T >= (this.aus != null ? this.aus : this.rep.dauer) - 0.05) this.seek(this.ein || 0); const b = this.root.querySelector("[data-rp=play]"); if (b) b.textContent = this.play ? "❚❚" : "▶"; }
  seek(T) { this.T = clamp(T, 0, this.rep.dauer); this.preroll(this.T); this.zeit(); }
  zeit() { const r = this.root.querySelector("#rc-rpscrub"), x = this.root.querySelector("#rc-rptime"); if (r && document.activeElement !== r) r.value = this.T; if (x) x.textContent = fmtT(this.T) + " / " + fmtT(this.rep.dauer); }
  speichern() { clearTimeout(this.svT); this.svT = setTimeout(() => speichereLook(this.L), 300); }
  // ---------- Oberfläche ----------
  buildUI() {
    const R = this.rep, nm = R.info && R.info.name ? R.info.name : this.world.name;
    const r = this.root = el("div", "rc-rp",
      '<div class="rc-rptop"><b>' + t("rpTitle") + '</b><span>' + esc(nm || "") + " · " + esc(R.def.name || "") + '</span><i class="rc-sp"></i>' +
      (this.opts.back ? '<button data-rp="again" class="rc-pri">' + t("rpAgain") + "</button>" : "") + (this.opts.back && this.opts.back.fromTracks ? '<button data-rp="tracks">' + t("rpTracks") + "</button>" : "") + (this.opts.back && this.opts.back.fromEditor ? '<button data-rp="editor">Map-Editor</button>' : "") + '<button data-rp="menu">' + t("rpMenu") + "</button></div>" +
      '<div class="rc-rppanel"><div class="rc-rptabs"><button data-rptab="kamera">' + t("rpCam") + '</button><button data-rptab="look">' + t("rpLook") + '</button></div><div class="rc-rpbody" id="rc-rpbody"></div>' +
      '<div class="rc-rpfoot"><label class="rc-rpchk"><input type="checkbox" data-rpk="imSpiel"' + (this.L.imSpiel ? " checked" : "") + "> " + t("rpInGame") + '</label><div class="rc-rpbtns"><button data-rp="exp" class="rc-pri">' + t("rpExp") + '</button><button data-rp="imp">' + t("rpImp") + '</button><button data-rp="resettab">' + t("rpResetTab") + '</button></div></div></div>' +
      '<div class="rc-rpbar"><button data-rp="play" class="rc-rpplay">❚❚</button><span id="rc-rptime"></span><div class="rc-rpscrubw"><span id="rc-rpsel" hidden></span><input type="range" id="rc-rpscrub" min="0" max="' + R.dauer.toFixed(2) + '" step="0.01" value="0"></div>' +
      '<button data-rp="in" title="I">I</button><button data-rp="out" title="O">O</button><button data-rp="ioclr" title="' + t("rpIOClr") + '">×</button><span id="rc-rpio" class="rc-rpio"></span><button data-rp="mp4" class="rc-pri">' + t("rpMp4") + "</button>" +
      '<div class="rc-rpseg">' + [0.25, 0.5, 1, 2].map((v) => '<button data-rprate="' + v + '" aria-pressed="' + (v === 1) + '">' + String(v).replace(".", PR.lang === "en" ? "." : ",") + "×</button>").join("") + "</div>" +
      '<div class="rc-rpseg">' + [["c3", "rpC3"], ["frei", "rpCFree"], ["haube", "rpCHood"]].map((c) => '<button data-rpcam="' + c[0] + '" aria-pressed="' + (c[0] === this.camArt) + '">' + t(c[1]) + "</button>").join("") + "</div>" +
      '<button data-rp="ton" aria-pressed="true">' + t("rpSound") + '</button><button data-rp="cmp" aria-pressed="false" title="B">' + t("rpCmp") + '</button><button data-rp="hide">' + t("rpHide") + "</button></div>" +
      '<p class="rc-rphint">' + t("rpHint") + '</p><input type="file" id="rc-rpfile" accept=".json,application/json" hidden>');
    this.app.ui.appendChild(r);
    r.addEventListener("click", (e) => this.click(e)); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("change", (e) => this.change(e));
    r.addEventListener("pointerdown", (e) => { if (e.target.id === "rc-rpscrub") this.scrubbing = true; }); window.addEventListener("pointerup", this.onScrubUp = () => { this.scrubbing = false; });
    this.panel(); this.zeit(); this.ioZeigen();
  }
  panel() {
    this.root.querySelectorAll("[data-rptab]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-rptab") === this.tab)));
    const sl = (k, lab, min, max, st, v, u) => '<label class="rc-rprow"><span>' + lab + '<em id="rv-' + k + '">' + n1(v, st) + (u || "") + '</em></span><input type="range" data-rpk="' + k + '" data-u="' + (u || "") + '" data-st="' + st + '" min="' + min + '" max="' + max + '" step="' + st + '" value="' + v + '"></label>';
    let h = "";
    if (this.tab === "kamera") {
      const K = this.L.kamera; h += '<p class="rc-rpdim">' + t("rpCamHint") + "</p>";
      KAMERA_GRUPPEN.forEach((g, gi) => { h += "<h4>" + tl(g) + "</h4>" + KAMERA_INFO.filter((x) => x[6] === gi).map((x) => sl("k:" + x[0], tl(x[1]), x[2], x[3], x[4], K[x[0]], x[5])).join(""); });
    } else {
      const L = this.L.look;
      h += "<h4>" + t("lgMB") + '</h4><div class="rc-rpseg rc-rpseg2">' + [["kamera", "lgMBK"], ["radial", "lgMBR"], ["beides", "lgMBB"]].map((x) => '<button data-rpmb="' + x[0] + '" aria-pressed="' + (L.mbArt === x[0]) + '">' + t(x[1]) + "</button>").join("") + "</div>" +
        sl("l:mb", t("lgMBS"), 0, 100, 1, L.mb, "") + '<label class="rc-rpchk"><input type="checkbox" data-rpk="l:mbAuto"' + (L.mbAuto ? " checked" : "") + "> " + t("lgMBAuto") + "</label>";
      LG.forEach((g) => {
        h += "<h4>" + t(g[0]) + "</h4>" + g[1].map((x) => sl("l:" + x[0], t(x[1]), x[2], x[3], x[4], L[x[0]], x[5])).join("");
        if (g[0] === "lgStyle") h += '<div class="rc-rpcols"><label>' + t("lgSplitT") + '<input type="color" data-rpk="l:splitT" value="' + L.splitT + '"></label><label>' + t("lgSplitL") + '<input type="color" data-rpk="l:splitL" value="' + L.splitL + '"></label></div>';
        if (g[0] === "lgCol") {   // HSL-Farbmixer: Farbe wählen, dann Farbton / Sättigung / Luminanz
          const i = this.hslSel, H = L.hsl;
          h += "<h4>" + t("lgHsl") + '</h4><div class="rc-rphsl">' + HSLC.map((c, j) => '<button data-rphsl="' + j + '" aria-pressed="' + (j === i) + '" title="' + esc(tl(HSLN[j])) + '" style="--c:' + c + '"><i></i></button>').join("") + "</div>" +
            '<p class="rc-rpdim">' + esc(tl(HSLN[i])) + "</p>" + sl("h:0", t("lgH"), -100, 100, 1, H[i * 3], "") + sl("h:1", t("lgS"), -100, 100, 1, H[i * 3 + 1], "") + sl("h:2", t("lgL"), -100, 100, 1, H[i * 3 + 2], "") +
            '<div class="rc-rpbtns"><button data-rp="hslreset">' + t("lgHslReset") + "</button></div>";
        }
      });
    }
    this.root.querySelector("#rc-rpbody").innerHTML = h;
  }
  click(e) {
    const b = e.target.closest("[data-rp],[data-rptab],[data-rprate],[data-rpcam],[data-rpmb],[data-rphsl]"); if (!b) return;
    if (b.hasAttribute("data-rptab")) { this.tab = b.getAttribute("data-rptab"); this.panel(); return; }
    if (b.hasAttribute("data-rprate")) { this.rate = +b.getAttribute("data-rprate"); b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return; }
    if (b.hasAttribute("data-rpcam")) { this.camArt = b.getAttribute("data-rpcam"); b.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); if (this.camArt === "c3") this.preroll(this.T); return; }
    if (b.hasAttribute("data-rpmb")) { this.L.look.mbArt = b.getAttribute("data-rpmb"); this.panel(); this.speichern(); return; }
    if (b.hasAttribute("data-rphsl")) { this.hslSel = +b.getAttribute("data-rphsl"); this.panel(); return; }
    const a = b.getAttribute("data-rp"), app = this.app;
    if (a === "play") this.setPlay(!this.play);
    else if (a === "ton") { this.ton = !this.ton; b.setAttribute("aria-pressed", String(this.ton)); }
    else if (a === "cmp") this.setCmp(!this.cmp);
    else if (a === "hide") { this.hidden = true; this.root.classList.add("rc-rphide"); }
    else if (a === "again") app.go("drive", this.opts.back);
    else if (a === "tracks") app.go("menu", { tracks: true });
    else if (a === "editor") app.go("editor");
    else if (a === "menu") app.go("menu");
    else if (a === "exp") this.exportieren();
    else if (a === "in") this.setIO("i"); else if (a === "out") this.setIO("o"); else if (a === "ioclr") this.setIO(null); else if (a === "mp4") this.exportDialog();
    else if (a === "imp") this.root.querySelector("#rc-rpfile").click();
    else if (a === "resettab") { if (this.tab === "kamera") { this.L.kamera = kameraWerte(); this.preroll(this.T); } else this.L.look = lookWerte(); this.panel(); this.speichern(); }
    else if (a === "hslreset") { const i = this.hslSel; this.L.look.hsl[i * 3] = this.L.look.hsl[i * 3 + 1] = this.L.look.hsl[i * 3 + 2] = 0; this.panel(); this.speichern(); }
  }
  input(e) {
    const tg = e.target;
    if (tg.id === "rc-rpscrub") { this.T = +tg.value; this.preroll(this.T); this.zeit(); return; }
    const k = tg.getAttribute("data-rpk"); if (!k) return;
    const v = tg.type === "checkbox" ? tg.checked : tg.type === "color" ? tg.value : +tg.value;
    if (k === "imSpiel") { this.L.imSpiel = v; this.speichern(); return; }
    const [g, key] = k.split(":");
    if (g === "k") { this.L.kamera[key] = v; this.vf.K = this.L.kamera; if (!this.play && this.camArt === "c3") this.preroll(this.T); }
    else if (g === "l") this.L.look[key] = v;
    else if (g === "h") this.L.look.hsl[this.hslSel * 3 + +key] = v;
    const em = this.root.querySelector('[id="rv-' + k + '"]'); if (em) em.textContent = n1(v, +tg.getAttribute("data-st")) + (tg.getAttribute("data-u") || "");
    this.speichern();
  }
  change(e) {
    if (e.target.id !== "rc-rpfile" || !e.target.files[0]) return;
    const f = e.target.files[0]; e.target.value = "";
    f.text().then((x) => {
      let o = null; try { o = JSON.parse(x); } catch (er) {}
      if (!o || (!o.kamera && !o.look)) { this.app.toast(t("rpBad")); return; }
      this.L.kamera = kameraWerte(o.kamera); this.L.look = lookWerte(o.look); this.preroll(this.T); this.panel(); this.speichern(); this.app.toast(t("rpLoaded"));
    });
  }
  exportieren() {
    const o = { typ: "raycrr-kamera-look", v: 1, version: PR.VERSION, datum: new Date().toISOString(), kamera: this.L.kamera, look: this.L.look };
    const blob = new Blob([JSON.stringify(o, null, 2)], { type: "application/json" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "Raycrr_Kamera_Look.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000);
    this.app.toast(t("rpDone").replace("{f}", a.download));
  }
  // ---------- jedes Bild ----------
  update(dt) {
    if (this.dead) return;
    const R = this.rep, eng = this.app.engine, cam = eng.camera, d = this.d;
    const st = this.play && !this.scrubbing ? dt * this.rate : 0;
    if (this.exp) return;   // MP4-Export rechnet selbst Bild für Bild
    const ende = this.aus != null ? this.aus : R.dauer;
    if (st) { this.T += st; if (this.T >= ende) { this.T = ende; this.setPlay(false); } this.zeit(); }
    this.szene(st, this.rate);
    if (this.msnd) this.msnd.set(this.S.rpm, this.S.load, this.ton && st > 0 && Math.abs(this.rate - 1) < 1e-3);
  }
  // Auto, Kamera und Look für die Zeit this.T; st = vergangene Replay-Zeit seit dem letzten Bild
  szene(st, rate, frameDt) {
    const R = this.rep, eng = this.app.engine, cam = eng.camera, d = this.d;
    const S = R.at(this.T, this.S);
    // Auto
    this.group.position.copy(S.p); this.group.quaternion.copy(S.q);
    this.wheels.forEach((m, i) => {
      const w = d.wheels[i], dist = d.rest - clamp(S.comp[i], 0, d.rest);
      m.pivot.position.set(w[0], mountOf(d) - dist, w[1]); m.pivot.rotation.set(0, i < 2 ? S.steer : 0, 0);
      this.spin[i] = (this.spin[i] + S.om[i] * st) % (Math.PI * 2); m.mesh.rotation.set(this.spin[i], 0, 0);
    });
    // Kamera
    const sp = Math.hypot(S.v.x, S.v.z);
    if (this.camArt === "c3") { if (st) cam.fov = this.vf.update(st, S, null, cam); else { this.vf.update(1e-4, S, null, cam); cam.fov = clamp(this.L.kamera.fov + clamp(sp * this.L.kamera.fovTempo, 0, this.L.kamera.fovMax), 20, 130); } }
    else if (this.camArt === "frei") {
      const F = this.free, P = S.p.clone().add(new THREE.Vector3(0, 0.8, 0));
      cam.position.set(P.x + Math.sin(F.yaw) * Math.cos(F.pitch) * F.dist, P.y + Math.sin(F.pitch) * F.dist, P.z + Math.cos(F.yaw) * Math.cos(F.pitch) * F.dist);
      const g = this.world.ground(cam.position.x, cam.position.z, {}); if (cam.position.y < g.h + 0.3) cam.position.y = g.h + 0.3;
      cam.lookAt(P); cam.fov = 50;
    } else {
      const hc = Object.assign({ x: 0, y: 0.75, z: 0.6, pitch: 0, fov: 55 }, d.cam || {});
      cam.position.copy(S.p).add(new THREE.Vector3(hc.x, hc.y, hc.z).applyQuaternion(S.q));
      cam.quaternion.copy(S.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (hc.pitch || 0) * Math.PI / 180));
      cam.fov = clamp(hc.fov + clamp(sp * 0.35, 0, 14), 20, 130);
    }
    cam.updateProjectionMatrix(); eng.focus(S.p);
    eng.look = this.cmp ? null : this.L.look; eng.lookCtx = { carDist: cam.position.distanceTo(S.p), speed: sp * (st > 0 ? rate : 0), frameDt: frameDt };
  }
  // ---------- I/O-Bereich und MP4-Export (seit v0.20) ----------
  setIO(k) {
    if (k === "i") { this.ein = this.T; if (this.aus != null && this.aus <= this.ein + 0.05) this.aus = null; }
    else if (k === "o") { this.aus = this.T; if (this.ein != null && this.ein >= this.aus - 0.05) this.ein = null; }
    else { this.ein = this.aus = null; }
    this.ioZeigen();
  }
  ioZeigen() {
    const D = this.rep.dauer || 1, a = this.ein != null ? this.ein : 0, b = this.aus != null ? this.aus : D, sel = this.root.querySelector("#rc-rpsel"), x = this.root.querySelector("#rc-rpio");
    if (sel) { sel.style.left = (a / D * 100) + "%"; sel.style.width = Math.max(0, (b - a) / D * 100) + "%"; sel.hidden = this.ein == null && this.aus == null; }
    if (x) x.textContent = "I " + fmtT(a) + " · O " + fmtT(b) + " · " + fmtT(b - a);
  }
  exportDialog() {
    if (this.exp || this.root.querySelector(".rc-rpdlg")) return;
    if (typeof VideoEncoder === "undefined") { this.app.toast(t("rpNoEnc"), 4000); return; }
    this.setPlay(false);
    const a = this.ein != null ? this.ein : 0, b = this.aus != null ? this.aus : this.rep.dauer, E = this.expSet || (this.expSet = { h: 1080, fps: 60 });
    const seg = (k, opts) => '<div class="rc-rpseg">' + opts.map((o) => '<button data-rpx="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (E[k] === o[0]) + '">' + o[1] + "</button>").join("") + "</div>";
    const dl = el("div", "rc-rpdlg", '<div><h3>' + t("rpMp4") + '</h3><p class="rc-rpdim">' + t("rpMp4Info").replace("{a}", fmtT(a)).replace("{b}", fmtT(b)).replace("{d}", fmtT(b - a)) + "</p>" +
      "<h4>" + t("rpRes") + "</h4>" + seg("h", [[720, "720p"], [1080, "1080p"], [1440, "1440p"], [2160, "4K"]]) + "<h4>" + t("rpFps") + "</h4>" + seg("fps", [[30, "30"], [60, "60"]]) +
      '<p class="rc-rpdim">' + t("rpMp4Hint") + '</p><div class="rc-rpprog" hidden><i><b id="rc-rpbar"></b></i><span id="rc-rppct"></span></div>' +
      '<div class="rc-rpbtns"><button data-rpx="go" class="rc-pri">' + t("rpMp4Go") + '</button><button data-rpx="x">' + t("rpCancel") + "</button></div></div>");
    this.root.appendChild(dl);
    dl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-rpx]"); if (!btn) return; const k = btn.getAttribute("data-rpx");
      if (k === "h" || k === "fps") { E[k] = +btn.getAttribute("data-v"); btn.parentNode.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === btn))); return; }
      if (k === "x") { if (this.exp) this.exp.stop = true; else dl.remove(); return; }
      if (k === "go" && !this.exp) { btn.disabled = true; dl.querySelectorAll("[data-rpx=h],[data-rpx=fps]").forEach((x) => { x.disabled = true; }); this.mp4(a, b, E, dl).catch((er) => { this.app.toast(t("rpMp4Err") + " " + (er && er.message ? er.message : er), 6000); }).then(() => { this.exp = null; dl.remove(); this.app.engine.resize(); }); }
    });
  }
  async mp4(a, b, E, dl) {
    await ladeMuxer();
    const OH = E.h, OW = Math.round(OH * 16 / 9 / 2) * 2, FR = E.fps, n = Math.max(1, Math.round((b - a) * FR)), eng = this.app.engine, r = eng.renderer, cam = eng.camera;
    const br = Math.round(OW * OH * FR * 0.12), cfg = await waehleCodec(OW, OH, FR, br); if (!cfg) throw new Error(t("rpNoCodec"));
    const target = new Mp4Muxer.ArrayBufferTarget(), muxer = new Mp4Muxer.Muxer({ target: target, video: { codec: "avc", width: OW, height: OH, frameRate: FR }, fastStart: "in-memory", firstTimestampBehavior: "offset" });
    const sent = []; let err = null;
    const enc = new VideoEncoder({ output: (c, m) => { const ts = sent.length ? sent.shift() : c.timestamp; muxer.addVideoChunk(c, m, ts); }, error: (e) => { err = e; } });
    enc.configure(cfg);
    const X = this.exp = { stop: false }, render = eng.render.bind(eng), alt = eng.render; eng.render = () => {};   // die normale Bildschleife ruht während des Exports
    const bar = dl.querySelector("#rc-rpbar"), pct = dl.querySelector("#rc-rppct"); dl.querySelector(".rc-rpprog").hidden = false;
    try {
      r.setPixelRatio(1); r.setSize(OW, OH, false); cam.aspect = OW / OH; cam.updateProjectionMatrix();
      if (eng.lookPass) eng.lookPass.hasPrev = false;
      this.T = a; this.preroll(a); this.spin = [0, 0, 0, 0];
      const dt = 1 / FR;
      for (let i = 0; i < n; i++) {
        if (X.stop) throw new Error(t("rpStopped")); if (err) throw err;
        this.T = Math.min(b, a + i * dt);
        this.world.update(dt); this.szene(i ? dt : 0, 1, dt); render();
        const ts = Math.round(i * 1e6 / FR), fr = new VideoFrame(r.domElement, { timestamp: ts, duration: Math.round(1e6 / FR) });
        sent.push(ts); enc.encode(fr, { keyFrame: i % (FR * 2) === 0 }); fr.close();
        while (enc.encodeQueueSize > 4) await new Promise((res) => setTimeout(res, 2));
        if (i % 3 === 0) { const p = (i + 1) / n; bar.style.width = (p * 100).toFixed(1) + "%"; pct.textContent = Math.floor(p * 100) + " %"; await new Promise((res) => setTimeout(res, 0)); }
      }
      await enc.flush(); muxer.finalize();
      const blob = new Blob([target.buffer], { type: "video/mp4" }), url = URL.createObjectURL(blob), aa = document.createElement("a");
      aa.href = url; aa.download = "Raycrr_Replay_" + String(this.world.name || "Strecke").replace(/[^\wäöüÄÖÜß\- ]+/g, "").replace(/\s+/g, "_") + ".mp4"; document.body.appendChild(aa); aa.click(); aa.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
      this.app.toast(t("rpDone").replace("{f}", aa.download), 4000);
    } finally {
      eng.render = alt; try { if (enc.state !== "closed") enc.close(); } catch (e) {}
      eng.resize(); if (eng.lookPass) eng.lookPass.hasPrev = false; this.preroll(this.T);
    }
  }
  dispose() {
    if (this.dead) return;
    const cv = this.cv; cv.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); cv.removeEventListener("wheel", this.onWheel); window.removeEventListener("keyup", this.onKU); window.removeEventListener("pointerup", this.onScrubUp);
    clearTimeout(this.svT); speichereLook(this.L);
    if (this.msnd) this.msnd.stop(); if (this.gates) this.gates.dispose();
    this.app.engine.scene.remove(this.group); this.app.engine.look = null; this.app.engine.lookCtx = null;
    this.root.remove();
  }
}
