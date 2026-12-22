// ===== weaponed.js · Waffen-Editor: Stats und Grundwerte einstellen, Vorschau des Modells, Export/Import =====
// Die vier Haupt-Stats (Mobilität, Präzision, Kontrolle, Handhabung) und was sie im Spiel bedeuten (abgeleitete Werte live daneben).
// Gespeichert im Browser (rivals-weapons-v1). Export als Rivals_Waffe_<Name>.json → Claude baut sie als Standard ein.
// Seit v0.2: Modus „Modell & Lauf“ – GLB-Modell importieren und den Lauf als Säule einsetzen (Mündung, Ausrichtung, oben),
// dazu Griff (rechte Hand), Stütze (linke Hand) und Visier (Auge). Daraus rechnet das Spiel Haltung, Mündung und Schussrichtung.
// Gespeichert: w.glb (Base64) und w.rig { s, b0, b1, up, g, f, v } im Modell-Raum + w.rig.d (dieselben Punkte im Waffen-Raum).
import * as THREE from "three";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { t, addTexts, L2, el, esc, RIV, clamp, download, uid } from "riv/core.js";
import { BASE_WEAPONS, STATS, weaponList, saveWeapons, derive, buildModel, damageAt, WEAPON_FORMAT, parseGLB, bufToB64, rigMatrix } from "riv/weapons.js";
import { Avatar, packAnim, unpackAnim } from "riv/avatar.js";
import { rigOf, holdOf } from "riv/gunrig.js";
import { SHOT_PARAMS, SHOT_GROUPS, SHOT_PRESETS, SOUND_FORMAT, soundOf, cleanSound, playShot, renderShot, wavBlob } from "riv/shotsynth.js";

addTexts({
  wTitle: L2("Waffen-Editor", "Weapon editor"), wBack: L2("Menü", "Menu"), wNew: L2("Neue Waffe", "New weapon"), wDup: L2("Kopie", "Copy"), wDel: L2("Löschen", "Delete"), wReset: L2("Standard", "Default"),
  wExport: L2("Exportieren", "Export"), wImport: L2("Importieren …", "Import …"), wTry: L2("Im Training testen", "Test in training"), wName: L2("Name", "Name"),
  wMain: L2("Haupt-Stats", "Main stats"), wBase: L2("Grundwerte", "Base values"), wDerived: L2("Das bedeutet im Spiel", "In game this means"),
  wDmg: L2("Schaden (Körper)", "Damage (body)"), wHead: L2("Kopf-Faktor", "Head multiplier"), wRpm: L2("Feuerrate", "Fire rate"), wMag: L2("Magazin", "Magazine"), wRes: L2("Reserve", "Reserve"), wRel: L2("Nachladezeit (Basis)", "Reload time (base)"),
  wNear: L2("Voller Schaden bis", "Full damage up to"), wFar: L2("Mindestschaden ab", "Minimum damage from"), wMin: L2("Mindestschaden", "Minimum damage"), wZoom: L2("Zoom im Visier", "Aim zoom"),
  wMode: L2("Feuermodus", "Fire mode"), wAuto: L2("Automatisch", "Automatic"), wSemi: L2("Einzelschuss", "Semi-auto"), wHand: L2("Haltung", "Grip"), wOne: L2("Einhändig (volles Klettern)", "One-handed (full climbing)"), wTwo: L2("Zweihändig (kein Klettern)", "Two-handed (no climbing)"),
  wCls: L2("Modell (Platzhalter)", "Model (placeholder)"), wSlot: L2("Platz", "Slot"), wPrim: L2("Primär", "Primary"), wSec: L2("Sekundär", "Secondary"),
  dMove: L2("Lauftempo", "Move speed"), dAdsMove: L2("Tempo im Visier", "Speed aiming"), dHip: L2("Streuung Hüfte", "Hip spread"), dAds: L2("Streuung Visier", "ADS spread"), dMovePen: L2("+ in Bewegung", "+ moving"),
  dBloom: L2("Aufblähen je Schuss", "Bloom per shot"), dKick: L2("Hochziehen je Schuss", "Climb per shot"), dSide: L2("Verziehen zur Seite", "Sideways drift"), dRec: L2("Rückkehr", "Recovery"),
  dAdsT: L2("Zeit ins Visier", "Time to aim"), dRel: L2("Nachladen", "Reload"), dSwap: L2("Waffenwechsel", "Weapon swap"), dSpr: L2("Schuss nach Sprint", "Shot after sprint"), dTtk: L2("Zeit bis Abschuss (Körper, nah)", "Time to kill (body, close)"),
  wModel: L2("Modell & Lauf", "Model & barrel"), wStats: L2("Werte", "Stats"), wGlb: L2("GLB-Modell importieren …", "Import GLB model …"), wGlbDel: L2("Modell entfernen", "Remove model"),
  wNoGlb: L2("Noch kein eigenes Modell (Platzhalter aktiv). Importiere eine .glb-Datei, danach setzt du den Lauf ein.", "No custom model yet (placeholder active). Import a .glb file, then place the barrel."),
  wSize: L2("Größe", "Size"), wBarrel: L2("Lauf (Säule)", "Barrel (column)"), wGrip: L2("Griff (rechte Hand)", "Grip (right hand)"), wFore: L2("Stütze (linke Hand)", "Support (left hand)"), wSight: L2("Visier (Auge)", "Sight (eye)"),
  wMv: L2("Verschieben", "Move"), wRt: L2("Drehen", "Rotate"), wLn: L2("Länge", "Length"), wFlip: L2("Lauf umdrehen", "Flip barrel"), wAuto: L2("Automatisch setzen", "Auto place"),
  wRigHint: L2("Lege die Säule in den Lauf: Das helle Ende ist die Mündung (dort kommen die Schüsse raus), die rote Finne zeigt zur Oberseite der Waffe. Griff, Stütze und Visier sind die Punkte für rechte Hand, linke Hand und Auge beim Zielen. Maus ziehen = Ansicht drehen, Mausrad = Zoom.",
    "Put the column into the barrel: the bright end is the muzzle (shots come out there), the red fin points to the top of the weapon. Grip, support and sight are the points for right hand, left hand and the eye when aiming. Drag = rotate view, wheel = zoom."),
  wLens: L2("Lauf {a} cm · Waffe {b} cm", "Barrel {a} cm · weapon {b} cm"), wBig: L2("Die Datei ist groß ({n} MB). Exporte über 25 MB lassen sich nicht auf GitHub hochladen.", "The file is large ({n} MB). Exports over 25 MB can't be uploaded to GitHub."),
  wGlbBad: L2("Das GLB-Modell ließ sich nicht lesen.", "Could not read the GLB model."), wNoFore: L2("ohne Stütze (Pistole einhändig)", "no support (one-handed pistol)"),
  wmStats: L2("Werte", "Stats"), wmModel: L2("Modell & Lauf", "Model & barrel"), wmHold: L2("Haltung", "Hold"), wmSound: L2("Sound", "Sound"),
  hTitle: L2("Haltung", "Hold"), hX: L2("Seite", "Side"), hY: L2("Höhe", "Height"), hZ: L2("Abstand", "Distance"), hRoll: L2("Verkanten", "Cant"), hAds: L2("Visier-Abstand (Zielen)", "Sight distance (aiming)"),
  hSide: L2("Seite", "Side"), hEgo: L2("Ego", "First person"), hHip: L2("Hüfte", "Hip"), hAim: L2("Zielen", "Aiming"), hReset: L2("Zurücksetzen", "Reset"),
  hHint: L2("So hält deine Figur diese Waffe: Höhe, Seite und Abstand vor dem Körper in cm, Verkanten in Grad (nur aus der Hüfte). Visier-Abstand verschiebt die Waffe beim Zielen näher ans Auge oder weiter weg. Wird mit der Waffe gespeichert und exportiert.",
    "How your character holds this weapon: height, side and distance in front of the body in cm, cant in degrees (hip only). Sight distance moves the weapon closer to or further from the eye when aiming. Saved and exported with the weapon."),
  sTitle: L2("Schuss-Ersteller", "Shot creator"), sPlay: L2("▶ Abspielen", "▶ Play"), sAuto: L2("Beim Ändern abspielen", "Play on change"), sRand: L2("Zufall", "Random"), sExp: L2("Sound exportieren", "Export sound"),
  sImp: L2("Sound importieren …", "Import sound …"), sWav: L2("WAV exportieren", "Export WAV"), sLp: L2("Tiefpass", "Low pass"), sBp: L2("Bandpass", "Band pass"), sBad: L2("Keine Sound-Datei.", "Not a sound file."),
  sHint: L2("Jede Waffe hat ihren eigenen Schuss-Sound. Er wird mit der Waffe gespeichert und exportiert, online hören alle anderen deinen Sound. Als eigene Datei kannst du ihn auf andere Waffen übertragen.",
    "Every weapon has its own shot sound. It is saved and exported with the weapon, and online everyone hears your sound. As its own file you can move it to other weapons."),
  dShots: L2("Schuss-Ersteller", "Shot creator"),
  wSaved: L2("Gespeichert", "Saved"), wBad: L2("Das ist keine Rivals-Waffe.", "This is not a Rivals weapon."), wDelQ: L2("Diese Waffe löschen?", "Delete this weapon?"), wBaseNote: L2("Eingebaute Waffe: Änderungen gelten in deinem Browser. Mit „Standard“ zurück auf den Auslieferungszustand.", "Built-in weapon: changes apply in your browser. “Default” restores the shipped values.")
});

export class WeaponEd {
  constructor(app, o) {
    this.app = app; this.engine = app.engine; this.list = weaponList(); this.sel = this.list[0].id;
    const E = this.engine; app.world.helpers.visible = false;
    this.stage = new THREE.Group(); E.scene.add(this.stage);
    this.ang = 0.6; this.build(); this.setMode((o && o.mode) || "stats");
  }
  get W() { return this.list.find((w) => w.id === this.sel) || this.list[0]; }
  $(s) { return this.root.querySelector(s); }
  build() {
    this.root = el("div", "rv-we", '<div class="rv-wehead"><b>' + t("wTitle") + '</b><div id="rv-welist" class="rv-wsel"></div><div class="rv-seg rv-wemodes" id="rv-wemodes">' + ["stats", "model", "hold", "sound"].map((m) => '<button data-wm="' + m + '">' + t("wm" + m[0].toUpperCase() + m.slice(1)) + "</button>").join("") + '</div><i class="rv-sp"></i><button data-w="new">+ ' + t("wNew") + '</button><button data-w="dup">' + t("wDup") + '</button><button data-w="export">⬇ ' + t("wExport") + '</button><button data-w="import">⬆ ' + t("wImport") + '</button><button data-w="try" class="rv-pri">' + t("wTry") + '</button><button data-w="back">' + t("wBack") + '</button></div>' +
      '<div class="rv-webody" id="rv-webody"></div><input type="file" id="rv-wefile" accept=".json" hidden><input type="file" id="rv-weglb" accept=".glb" hidden><input type="file" id="rv-wesnd" accept=".json" hidden><div class="rv-wemod" id="rv-wemod" hidden></div>');
    this.app.ui.appendChild(this.root);
    this.root.addEventListener("click", (e) => this.click(e));
    this.root.addEventListener("input", (e) => this.input(e));
    this.root.addEventListener("change", (e) => this.input(e, true));
    this.$("#rv-wefile").addEventListener("change", (e) => this.importFile(e.target));
    this.$("#rv-weglb").addEventListener("change", (e) => this.importGLB(e.target));
    this.$("#rv-wesnd").addEventListener("change", (e) => this.importSound(e.target));
    const cv = this.engine.renderer.domElement;
    this.h = {
      down: (e) => { if ((this.mode !== "model" && this.mode !== "hold") || !this.orbit || (this.tc && this.tc.axis)) return; this.drag = { x: e.clientX, y: e.clientY }; },
      move: (e) => { if (!this.drag || (this.tc && this.tc.dragging)) return; const O = this.orbit; O.yaw -= (e.clientX - this.drag.x) * 0.008; O.pitch = clamp(O.pitch + (e.clientY - this.drag.y) * 0.006, -1.4, 1.4); this.drag = { x: e.clientX, y: e.clientY }; },
      up: () => { this.drag = null; },
      wheel: (e) => { if ((this.mode !== "model" && this.mode !== "hold") || !this.orbit) return; e.preventDefault(); this.orbit.dist = clamp(this.orbit.dist * (e.deltaY > 0 ? 1.12 : 0.89), this.msize * 0.3, this.msize * 8); }
    };
    cv.addEventListener("pointerdown", this.h.down); window.addEventListener("pointermove", this.h.move); window.addEventListener("pointerup", this.h.up); cv.addEventListener("wheel", this.h.wheel, { passive: false });
  }
  pick(id) {
    this.sel = id; this.render(); this.clearRig();
    this.stage.clear(); this.stage.position.set(-0.9, 1.4, 0);
    if (this.mode === "model") { this.rigView(); return; }
    if (this.mode === "hold") { this.holdView(); return; }
    if (this.mode === "sound") { this.soundView(); return; }
    this.model = buildModel(this.W); this.model.scale.setScalar(4); this.stage.add(this.model);
  }
  // ---------- Modell & Lauf ----------
  setMode(m) {
    this.mode = m; this.root.classList.toggle("rv-wemodel", m !== "stats"); this.root.classList.toggle("rv-wesound", m === "sound"); this.$("#rv-wemod").hidden = m === "stats";
    this.root.querySelectorAll("[data-wm]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.wm === (m || "stats")));
    this.pick(this.sel);
  }
  // ---------- Haltung: Dummy hält die Waffe (ohne Kollision), Ansicht Seite oder Ego ----------
  holdView() {
    const W = this.W; this.renderHoldPanel();
    this.hpos = new THREE.Vector3(0, 300, 0); this.hs = unpackAnim(packAnim({ mode: "idle" }));
    const av = this.hav = new Avatar(this.engine.scene, null, { id: "pv", name: "", color: "#E8622C", weapon: W, label: false }); av.rig.world = null; av.runner.world = null;
    this.msize = 1; this.orbit = { c: this.hpos.clone().add(new THREE.Vector3(0.2, 1.35, 0)), yaw: 0.35, pitch: 0.12, dist: 1.6 };
    if (!this.hcam) this.hcam = "side";
  }
  renderHoldPanel() {
    const P = this.$("#rv-wemod"), W = this.W, H = holdOf(W); if (!P) return;
    const sl = (k, lab, a, b, st, u) => '<label class="rv-l">' + t(lab) + ' <em id="rv-hv-' + k + '">' + H[k] + u + '</em></label><input type="range" data-hk="' + k + '" data-u="' + u + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + H[k] + '">';
    const sg = (k, opts) => '<div class="rv-seg">' + opts.map((o) => '<button data-hv="' + k + ":" + o[0] + '" aria-pressed="' + (String(this[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    P.innerHTML = "<h3>" + t("hTitle") + "</h3>" + sg("hcam", [["side", "hSide"], ["ego", "hEgo"]]) + sg("hads", [[false, "hHip"], [true, "hAim"]]) +
      sl("y", "hY", -25, 25, 0.5, " cm") + sl("x", "hX", -15, 15, 0.5, " cm") + sl("z", "hZ", -20, 25, 0.5, " cm") + sl("roll", "hRoll", -60, 60, 1, "°") + sl("ads", "hAds", -10, 15, 0.5, " cm") +
      '<button data-w="hreset">' + t("hReset") + '</button><p class="rv-dim">' + t("hHint") + "</p>";
  }
  holdChanged() { const W = this.W; delete W._rig; if (this.hav) { this.hav.rigD = rigOf(W); } }
  // ---------- Sound: Schuss-Ersteller ----------
  soundView() { const W = this.W; if (!W.sound) W.sound = cleanSound(soundOf(W)); if (this.sAuto == null) this.sAuto = true; this.renderSoundPanel(); this.drawWave(); }
  renderSoundPanel() {
    const P = this.$("#rv-wemod"), S = this.W.sound; if (!P || !S) return; const L = RIV.lang === "en" ? 1 : 0;
    const fv = (v, st) => (st >= 1 ? Math.round(v) : st >= 0.1 ? (+v).toFixed(1) : (+v).toFixed(2));
    let h = "<h3>" + t("sTitle") + '</h3><div class="rv-row"><button class="rv-pri" data-w="splay">' + t("sPlay") + '</button><label class="rv-chk"><input type="checkbox" data-sx="auto"' + (this.sAuto ? " checked" : "") + "> " + t("sAuto") + "</label></div>" +
      '<canvas id="rv-swave" width="600" height="110"></canvas><div class="rv-wpre">' + Object.keys(SHOT_PRESETS).map((k) => '<button data-spre="' + k + '">' + esc(SHOT_PRESETS[k].name) + "</button>").join("") + '<button data-spre="rand">' + t("sRand") + "</button></div>";
    SHOT_GROUPS.forEach(([g, nm]) => {
      h += '<div class="rv-sgrp"><div class="rv-sgh">' + (g === "all" ? "<b>" + nm[L] + "</b>" : '<label class="rv-chk"><input type="checkbox" data-son="' + g + '"' + (S.on[g] ? " checked" : "") + "> <b>" + nm[L] + "</b></label>") + "</div>";
      if (g === "body") h += '<div class="rv-seg">' + [["lowpass", "sLp"], ["bandpass", "sBp"]].map((o) => '<button data-sv="bodyType:' + o[0] + '" aria-pressed="' + (S.bodyType === o[0]) + '">' + t(o[1]) + "</button>").join("") + "</div>";
      if (g === "bass") h += '<div class="rv-seg">' + ["sine", "triangle", "square", "sawtooth"].map((o) => '<button data-sv="bassWave:' + o + '" aria-pressed="' + (S.bassWave === o) + '">' + { sine: ["∿ Sinus", "∿ Sine"], triangle: ["△ Dreieck", "△ Triangle"], square: ["▢ Rechteck", "▢ Square"], sawtooth: ["◿ Säge", "◿ Saw"] }[o][L] + "</button>").join("") + "</div>";
      SHOT_PARAMS.filter((q) => q[1] === g).forEach(([k, , n, a, b, st, u, lg]) => {
        const v = S[k], val = lg ? Math.log10(v) : v;
        h += '<label class="rv-l">' + n[L] + ' <em id="rv-sv-' + k + '">' + fv(v, st) + (u ? " " + u : "") + '</em></label><input type="range" data-sk="' + k + '" min="' + (lg ? Math.log10(a) : a) + '" max="' + (lg ? Math.log10(b) : b) + '" step="' + (lg ? 0.005 : st) + '" value="' + val + '">';
      });
      h += "</div>";
    });
    h += '<div class="rv-row"><button data-w="sexp">' + t("sExp") + '</button><button data-w="simp">' + t("sImp") + '</button></div><button data-w="swav">' + t("sWav") + '</button><p class="rv-dim">' + t("sHint") + "</p>";
    P.innerHTML = h;
  }
  sfx() { const s = this.app.sfx; return s && s.ensure() ? s : null; }
  playSound() { const s = this.sfx(); if (s) playShot(s.ctx, s.out, this.W.sound, { v: 0.8 }); }
  async drawWave() {
    const cv = this.$("#rv-swave"); if (!cv || typeof OfflineAudioContext === "undefined") return; const id = (this.wid = (this.wid || 0) + 1);
    let buf; try { buf = await renderShot(this.W.sound, 24000); } catch (e) { return; } if (id !== this.wid) return;
    const g = cv.getContext("2d"), w = cv.width, h = cv.height, d = buf.getChannelData(0), n = d.length;
    g.fillStyle = "#121315"; g.fillRect(0, 0, w, h); g.fillStyle = "#3A3D42"; g.fillRect(0, h / 2, w, 1);
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); const k = pk > 0 ? (h * 0.46) / pk : 0;
    g.fillStyle = "#E2621B"; for (let x = 0; x < w; x++) { let mn = 0, mx = 0; const a = Math.floor(x / w * n), b = Math.floor((x + 1) / w * n); for (let i = a; i < b; i++) { if (d[i] < mn) mn = d[i]; if (d[i] > mx) mx = d[i]; } g.fillRect(x, h / 2 - mx * k, 1, Math.max(1, (mx - mn) * k)); }
    g.fillStyle = "#9A9EA6"; g.font = "11px sans-serif"; g.fillText(Math.round(buf.duration * 1000) + " ms", 6, 14);
  }
  soundChanged(play) { this.save(); this.drawWave(); if (play && this.sAuto) this.playSound(); }
  importSound(inp) {
    const f = inp.files && inp.files[0]; inp.value = ""; if (!f) return; const r = new FileReader();
    r.onload = () => { try { const o = JSON.parse(r.result), s = o.format === SOUND_FORMAT ? o : o.sound && o.sound.format === SOUND_FORMAT ? o.sound : null; if (!s) throw 0; this.W.sound = cleanSound(s); this.renderSoundPanel(); this.soundChanged(true); } catch (e) { this.app.toast(t("sBad")); } };
    r.readAsText(f);
  }
  clearRig() {
    if (this.hav) { this.hav.dispose(); this.hav = null; }
    if (this.tc) { this.tc.detach(); this.engine.scene.remove(this.tcHelper); this.tc.dispose(); this.tc = null; }
    this.markers = null; this.mroot = null; this.orbit = null; this.mbox = null;
  }
  async rigView() {
    const W = this.W; this.renderModelPanel();
    if (!W.glb) return;
    const scene = await parseGLB(W.glb); if (this.mode !== "model" || this.W !== W) return;
    if (!scene) { this.app.toast(t("wGlbBad")); return; }
    this.stage.clear(); this.stage.position.set(0, 1.4, 0); this.stage.updateMatrixWorld(true);
    const root = this.mroot = scene.clone(true); this.stage.add(root); root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root); box.translate(this.stage.position.clone().negate());
    const size = box.getSize(new THREE.Vector3()); this.mbox = box; this.msize = Math.max(size.x, size.y, size.z) || 1;
    if (!W.rig) { W.rig = this.autoRig(); this.deriveRig(); this.save(); }
    this.orbit = { c: box.getCenter(new THREE.Vector3()).add(this.stage.position), yaw: 0.9, pitch: 0.25, dist: this.msize * 1.5 };
    const tc = this.tc = new TransformControls(this.engine.camera, this.engine.renderer.domElement); tc.setSize(0.75);
    this.tcHelper = tc.getHelper(); this.tcHelper.traverse((o) => { o.userData.noProbe = true; }); this.engine.scene.add(this.tcHelper);
    tc.addEventListener("objectChange", () => this.markerMoved());
    tc.addEventListener("dragging-changed", (e) => { if (!e.value) { this.deriveRig(); this.save(); this.renderModelPanel(); } });
    this.makeMarkers(); this.selMarker(this.mk || "barrel"); this.renderModelPanel();
  }
  // erster Vorschlag: längste Achse = Lauf, Mündung am Ende, Griff unten hinten, Visier oben
  autoRig() {
    const B = this.mbox, c = B.getCenter(new THREE.Vector3()), sz = B.getSize(new THREE.Vector3()), ax = sz.x >= sz.y && sz.x >= sz.z ? "x" : sz.z >= sz.y ? "z" : "y";
    const A = new THREE.Vector3(); A[ax] = 1; const U = ax === "y" ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), L = sz[ax], H = ax === "y" ? sz.z : sz.y;
    const P = (a, u) => c.clone().addScaledVector(A, a * L).addScaledVector(U, u * H).toArray().map((v) => +v.toFixed(5));
    return { s: L >= 0.15 && L <= 2.2 ? 1 : +(0.7 / Math.max(1e-6, L)).toFixed(6), b0: P(-0.05, 0.22), b1: P(0.5, 0.22), up: U.toArray(), g: P(-0.22, -0.25), f: P(0.18, -0.05), v: P(-0.12, 0.5) };
  }
  // Lauf-Punkte im Waffen-Raum (für Spiel und Schuss) + Länge hinter dem Griff (Schaft)
  deriveRig() {
    const W = this.W, r = W.rig; if (!r) return; const M = rigMatrix(r), tf = (a) => new THREE.Vector3().fromArray(a).applyMatrix4(M).toArray().map((v) => +v.toFixed(4));
    let back = r.d ? r.d.back : 0.1;
    if (this.mbox) { back = 0; const b = this.mbox; for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(M); back = Math.max(back, p.z); } }
    r.d = { mz: tf(r.b1), sv: tf(r.v), fz: r.noFore ? null : tf(r.f), back: +back.toFixed(4) };
    delete W._rig;
  }
  makeMarkers() {
    const r = this.W.rig, S = this.msize, R = S * 0.011, mk = this.markers = {};
    const ball = (key, col, p) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(S * 0.022, 1), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.9 })); m.renderOrder = 20; m.position.fromArray(p); m.userData.key = key; this.stage.add(m); mk[key] = m; };
    const bar = mk.barrel = new THREE.Group(); bar.userData.key = "barrel"; this.stage.add(bar); this.barR = R;
    this.placeBarrel(); this.buildBarrel();
    ball("g", 0xE8622C, r.g); ball("f", 0x5E9BED, r.f); ball("v", 0x6CC287, r.v);
    mk.f.visible = !r.noFore;
  }
  placeBarrel() {
    const r = this.W.rig, b0 = new THREE.Vector3().fromArray(r.b0), b1 = new THREE.Vector3().fromArray(r.b1), Yd = b1.clone().sub(b0); this.barLen = Math.max(1e-4, Yd.length()); Yd.normalize();
    const up = new THREE.Vector3().fromArray(r.up || [0, 1, 0]), Zd = up.addScaledVector(Yd, -up.dot(Yd)); if (Zd.lengthSq() < 1e-8) Zd.set(1, 0, 0); Zd.normalize();
    const Xd = new THREE.Vector3().crossVectors(Yd, Zd), m = new THREE.Matrix4().makeBasis(Xd, Yd, Zd), B = this.markers.barrel;
    B.position.copy(b0); B.quaternion.setFromRotationMatrix(m); B.scale.set(1, 1, 1);
  }
  buildBarrel() {
    const B = this.markers.barrel, R = this.barR, L = this.barLen; B.children.slice().forEach((c) => { B.remove(c); c.geometry.dispose(); });
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o || 0.85 });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 10).translate(0, L / 2, 0), mat(0xBFC3CA, 0.7)), tip = new THREE.Mesh(new THREE.SphereGeometry(R * 2, 12, 8), mat(0xFFE08A, 0.95)); tip.position.y = L;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(R * 0.6, L * 0.3, R * 5).translate(0, L * 0.55, R * 3), mat(0xED6A5E, 0.9));
    [col, tip, fin].forEach((m) => { m.renderOrder = 19; B.add(m); });
  }
  selMarker(k) {
    this.mk = k; if (!this.tc || !this.markers) return; const m = this.markers[k]; if (!m || !m.visible) { this.tc.detach(); return; }
    this.tc.attach(m); const isB = k === "barrel"; if (!isB && this.tc.mode !== "translate") this.tc.setMode("translate"); this.tc.setSpace(isB ? "local" : "world");
    if (this.tc.mode === "scale") { this.tc.showX = false; this.tc.showZ = false; this.tc.showY = true; } else { this.tc.showX = this.tc.showY = this.tc.showZ = true; }
    this.renderModelPanel();
  }
  setTool(mode) { if (!this.tc) return; this.tc.setMode(mode); this.selMarker(this.mk); }
  markerMoved() {
    const r = this.W.rig, m = this.tc && this.tc.object; if (!m || !r) return; const k = m.userData.key, a = (v) => v.toArray().map((x) => +x.toFixed(5));
    if (k === "barrel") {
      if (this.tc.mode === "scale") { this.barLen = Math.max(this.msize * 0.01, this.barLen * m.scale.y); m.scale.set(1, 1, 1); this.buildBarrel(); }
      const Yd = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion), Zd = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
      r.b0 = a(m.position); r.b1 = a(m.position.clone().addScaledVector(Yd, this.barLen)); r.up = a(Zd);
    } else r[k] = a(m.position);
    this.deriveRig(); this.lensText();
  }
  lensText() { const e = this.$("#rv-welens"), r = this.W.rig; if (!e || !r) return; const s = r.s || 1; e.textContent = t("wLens").replace("{a}", Math.round(this.barLen * s * 100)).replace("{b}", Math.round(this.msize * s * 100)); }
  renderModelPanel() {
    const P = this.$("#rv-wemod"), W = this.W; if (!P || this.mode !== "model") return;
    if (!W.glb) { P.innerHTML = "<h3>" + t("wModel") + '</h3><p class="rv-dim">' + t("wNoGlb") + '</p><button data-w="glb" class="rv-pri">' + t("wGlb") + "</button>"; return; }
    const r = W.rig || {}, lg = Math.log10(r.s || 1), mk = this.mk || "barrel", tm = this.tc ? this.tc.mode : "translate";
    const mb = (k, l, c) => '<button data-mk="' + k + '" aria-pressed="' + (mk === k) + '"><i class="rv-wedot" style="background:' + c + '"></i>' + t(l) + "</button>";
    P.innerHTML = "<h3>" + t("wModel") + '</h3><div class="rv-wemk">' + mb("barrel", "wBarrel", "#FFE08A") + mb("g", "wGrip", "#E8622C") + mb("f", "wFore", "#5E9BED") + mb("v", "wSight", "#6CC287") + "</div>" +
      '<div class="rv-seg"><button data-tool="translate" aria-pressed="' + (tm === "translate") + '">' + t("wMv") + '</button><button data-tool="rotate" aria-pressed="' + (tm === "rotate") + '"' + (mk === "barrel" ? "" : " disabled") + ">" + t("wRt") + '</button><button data-tool="scale" aria-pressed="' + (tm === "scale") + '"' + (mk === "barrel" ? "" : " disabled") + ">" + t("wLn") + "</button></div>" +
      '<div class="rv-row"><button data-w="flip">' + t("wFlip") + '</button><button data-w="auto">' + t("wAuto") + "</button></div>" +
      '<label class="rv-chk"><input type="checkbox" data-wr="noFore"' + (r.noFore ? " checked" : "") + "> " + t("wNoFore") + "</label>" +
      '<label class="rv-l">' + t("wSize") + ' <em id="rv-wesz">× ' + (+(r.s || 1).toPrecision(3)) + '</em></label><input type="range" data-wr="s" min="-3" max="3" step="0.01" value="' + lg.toFixed(2) + '">' +
      '<p class="rv-dim" id="rv-welens"></p><p class="rv-dim">' + t("wRigHint") + '</p><div class="rv-row"><button data-w="glb">' + t("wGlb") + '</button><button data-w="glbdel">' + t("wGlbDel") + "</button></div>";
    this.lensText();
  }
  importGLB(inp) {
    const f = inp.files && inp.files[0]; inp.value = ""; if (!f) return; const W = this.W, r = new FileReader();
    r.onload = async () => {
      const b64 = bufToB64(r.result), sc = await parseGLB(b64); if (!sc) { this.app.toast(t("wGlbBad")); return; }
      if (f.size > 12e6) this.app.toast(t("wBig").replace("{n}", (f.size / 1e6).toFixed(1)));
      W.glb = b64; W.glbName = f.name; delete W.rig; delete W._rig; this.mbox = null; this.save(); this.pick(W.id);
    };
    r.readAsArrayBuffer(f);
  }
  render() {
    const W = this.W, D = derive(W), isBase = BASE_WEAPONS.some((b) => b.id === W.id);
    this.$("#rv-welist").innerHTML = this.list.map((w) => '<button data-pick="' + esc(w.id) + '" aria-pressed="' + (w.id === this.sel) + '">' + esc(w.name) + "</button>").join("");
    const sl = (k, lab, a, b, st, u, v) => '<label class="rv-l">' + t(lab) + ' <em id="rv-wv-' + k + '">' + fmt(v == null ? W[k] : v, st) + (u || "") + '</em></label><input type="range" data-wk="' + k + '" data-u="' + (u || "") + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + (v == null ? W[k] : v) + '">';
    const seg = (k, opts) => '<div class="rv-seg">' + opts.map((o) => '<button data-wseg="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(W[k]) === String(o[0])) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    const ttk = Math.max(1, Math.ceil(100 / Math.max(1, W.dmg))), ttkS = (ttk - 1) * D.interval;
    const dv = [["dMove", Math.round(D.moveK * 100) + " %"], ["dAdsMove", Math.round(D.adsMoveK * 100) + " %"], ["dHip", D.hip.toFixed(2) + "°"], ["dAds", D.ads.toFixed(2) + "°"], ["dMovePen", D.movePen.toFixed(2) + "°"],
      ["dBloom", D.bloom.toFixed(2) + "° (max " + D.bloomMax.toFixed(1) + "°)"], ["dKick", D.kick.toFixed(2) + "°"], ["dSide", D.kickSide.toFixed(2) + "°"], ["dRec", D.recover.toFixed(1) + " °/s"],
      ["dAdsT", D.adsTime.toFixed(2) + " s"], ["dRel", D.reload.toFixed(2) + " s"], ["dSwap", D.swap.toFixed(2) + " s"], ["dSpr", D.sprintOut.toFixed(2) + " s"], ["dTtk", ttk + " × · " + ttkS.toFixed(2) + " s"]];
    this.$("#rv-webody").innerHTML = '<div class="rv-wecol"><label class="rv-l">' + t("wName") + '</label><input type="text" maxlength="24" data-wk="name" value="' + esc(W.name) + '">' +
      "<h3>" + t("wMain") + "</h3>" + STATS.map((s) => '<div class="rv-westat">' + sl(s.k, RIV.lang === "en" ? s.en : s.de, 1, 100, 1, " %") + '<p class="rv-dim">' + esc(RIV.lang === "en" ? s.hint[1] : s.hint[0]) + "</p></div>").join("") +
      (isBase ? '<p class="rv-dim">' + t("wBaseNote") + '</p><button data-w="reset">' + t("wReset") + "</button>" : '<button data-w="del">' + t("wDel") + "</button>") + "</div>" +
      '<div class="rv-wecol"><h3>' + t("wBase") + "</h3>" + sl("dmg", "wDmg", 1, 150, 1, "") + sl("head", "wHead", 1, 4, 0.05, "×") + sl("rpm", "wRpm", 30, 1400, 10, " /min") + sl("mag", "wMag", 1, 100, 1, "") + sl("reserve", "wRes", 0, 400, 1, "") + sl("reload", "wRel", 0.4, 5, 0.05, " s") +
      sl("near", "wNear", 1, 150, 1, " m") + sl("far", "wFar", 2, 250, 1, " m") + sl("minDmg", "wMin", 5, 100, 1, " %") + sl("zoom", "wZoom", 1, 4, 0.05, "×") +
      '<label class="rv-l">' + t("wMode") + "</label>" + seg("mode", [["auto", "wAuto"], ["semi", "wSemi"]]) + '<label class="rv-l">' + t("wHand") + "</label>" + seg("oneHand", [[true, "wOne"], [false, "wTwo"]]) +
      '<label class="rv-l">' + t("wSlot") + "</label>" + seg("slot", [["primary", "wPrim"], ["secondary", "wSec"]]) + '<label class="rv-l">' + t("wCls") + '</label><div class="rv-seg"><button data-wseg="cls" data-v="pistol" aria-pressed="' + (W.cls === "pistol") + '">Pistole</button><button data-wseg="cls" data-v="smg" aria-pressed="' + (W.cls === "smg") + '">MP</button></div></div>' +
      '<div class="rv-wecol rv-wedv"><h3>' + t("wDerived") + "</h3>" + dv.map((d) => '<div class="rv-dv"><span>' + t(d[0]) + "</span><b>" + d[1] + "</b></div>").join("") +
      '<div class="rv-fall"><canvas id="rv-wefall" width="300" height="90"></canvas></div></div>';
    this.drawFall();
  }
  drawFall() {
    const c = this.$("#rv-wefall"); if (!c) return; const g = c.getContext("2d"), W = this.W, mx = Math.max(60, W.far * 1.25);
    g.fillStyle = "#0E0F11"; g.fillRect(0, 0, 300, 90); g.strokeStyle = "#E2621B"; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= 300; x++) { const d = x / 300 * mx, y = 80 - damageAt(W, d, false) / Math.max(1, W.dmg) * 66; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke(); g.fillStyle = "#8A8E96"; g.font = "11px system-ui"; g.fillText("0 m", 2, 88); g.fillText(Math.round(mx) + " m", 262, 88); g.fillText(W.dmg + " → " + Math.round(W.dmg * W.minDmg / 100), 6, 12);
  }
  save() { saveWeapons(this.list.map((w) => Object.assign({}, w))); }
  input(e, done) {
    const r = e.target, W = this.W;
    if (r.dataset.hk) { const H = Object.assign(holdOf(W), W.hold || {}); H[r.dataset.hk] = +r.value; W.hold = H; const o = this.$("#rv-hv-" + r.dataset.hk); if (o) o.textContent = r.value + r.dataset.u; this.holdChanged(); if (done) this.save(); return; }
    if (r.dataset.sx === "auto") { this.sAuto = r.checked; return; }
    if (r.dataset.son) { if (!done) return; W.sound.on[r.dataset.son] = r.checked ? 1 : 0; this.soundChanged(true); return; }
    if (r.dataset.sk) { const q = SHOT_PARAMS.find((x) => x[0] === r.dataset.sk); let v = q[7] ? Math.pow(10, +r.value) : +r.value; if (q[5] >= 1) v = Math.round(v); W.sound[q[0]] = v;
      const o = this.$("#rv-sv-" + q[0]); if (o) o.textContent = (q[5] >= 1 ? Math.round(v) : q[5] >= 0.1 ? v.toFixed(1) : v.toFixed(2)) + (q[6] ? " " + q[6] : ""); if (done) this.soundChanged(true); return; }
    if (r.dataset.wr && W.rig) {
      if (r.dataset.wr === "s") { W.rig.s = +Math.pow(10, +r.value).toPrecision(4); const o = this.$("#rv-wesz"); if (o) o.textContent = "× " + W.rig.s; this.lensText(); }
      else if (r.dataset.wr === "noFore") { W.rig.noFore = r.checked; if (this.markers) { this.markers.f.visible = !r.checked; if (this.mk === "f") this.selMarker("barrel"); } }
      this.deriveRig(); this.save(); return;
    }
    const k = r.dataset.wk; if (!k) return;
    if (k === "name") { W.name = r.value.slice(0, 24) || "Waffe"; if (done) { this.save(); this.render(); } return; }
    W[k] = +r.value; const out = this.$("#rv-wv-" + k); if (out) out.textContent = fmt(+r.value, +r.step) + (r.dataset.u || "");
    if (k === "near" && W.far < W.near + 1) W.far = W.near + 1;
    this.save(); if (done) this.render(); else { clearTimeout(this.rt); this.rt = setTimeout(() => this.renderDerived(), 60); }
  }
  renderDerived() { const st = this.$("#rv-webody").scrollTop; const a = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.wk : null; if (a) return; this.render(); this.$("#rv-webody").scrollTop = st; }
  click(e) {
    const b = e.target.closest("button"); if (!b) return; const W = this.W;
    if (b.dataset.pick) { this.pick(b.dataset.pick); return; }
    if (b.dataset.mk) { this.selMarker(b.dataset.mk); return; }
    if (b.dataset.wm) { this.setMode(b.dataset.wm); return; }
    if (b.dataset.hv) { const [k, v] = b.dataset.hv.split(":"); this[k] = v === "true" ? true : v === "false" ? false : v; this.renderHoldPanel(); return; }
    if (b.dataset.spre) { const S = this.W.sound, nm = S ? S.name : "Sound";
      if (b.dataset.spre === "rand") { const o = cleanSound(S); SHOT_PARAMS.forEach(([k, g, , a, bb, st, u, lg]) => { if (k === "vol" || k === "high" || k === "low") return; const r = Math.random(); o[k] = lg ? Math.pow(10, Math.log10(a) + r * (Math.log10(bb) - Math.log10(a))) : a + r * (bb - a); if (st >= 1) o[k] = Math.round(o[k]); }); o.ecLvl = Math.min(o.ecLvl, 0.35); o.vary = Math.min(o.vary, 8); this.W.sound = cleanSound(o); }
      else this.W.sound = cleanSound(Object.assign({}, SHOT_PRESETS[b.dataset.spre]));
      this.renderSoundPanel(); this.soundChanged(true); return; }
    if (b.dataset.sv) { const [k, v] = b.dataset.sv.split(":"); this.W.sound[k] = v; this.renderSoundPanel(); this.soundChanged(true); return; }
    if (b.dataset.tool) { this.setTool(b.dataset.tool); this.renderModelPanel(); return; }
    if (b.dataset.wseg) { const raw = b.dataset.v; W[b.dataset.wseg] = raw === "true" ? true : raw === "false" ? false : raw; this.save(); this.render(); if (b.dataset.wseg === "cls") this.pick(W.id); return; }
    const a = b.dataset.w;
    if (a === "back") this.app.go("menu", { tab: "loadout" });
    else if (a === "hreset") { delete W.hold; this.holdChanged(); this.save(); this.renderHoldPanel(); }
    else if (a === "splay") this.playSound();
    else if (a === "simp") this.$("#rv-wesnd").click();
    else if (a === "sexp") download("Rivals_Sound_" + (W.name || "Waffe").replace(/[^\w\-]+/g, "_") + ".json", JSON.stringify(Object.assign(cleanSound(W.sound), { name: W.name }), null, 1));
    else if (a === "swav") renderShot(W.sound, 48000).then((buf) => { const u = URL.createObjectURL(wavBlob(buf)), l = document.createElement("a"); l.href = u; l.download = "Rivals_Sound_" + (W.name || "Waffe").replace(/[^\w\-]+/g, "_") + ".wav"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); });
    else if (a === "glb") this.$("#rv-weglb").click();
    else if (a === "glbdel") { delete W.glb; delete W.glbName; delete W.rig; delete W._rig; this.save(); this.pick(W.id); }
    else if (a === "flip" && W.rig) { const r = W.rig, t0 = r.b0; r.b0 = r.b1; r.b1 = t0; this.deriveRig(); this.save(); this.placeBarrel(); this.buildBarrel(); this.lensText(); }
    else if (a === "auto" && this.mbox) { W.rig = Object.assign(this.autoRig(), { s: W.rig ? W.rig.s : undefined }); if (W.rig.s == null) delete W.rig.s; this.deriveRig(); this.save(); this.pick(W.id); }
    else if (a === "new" || a === "dup") { const src = a === "new" ? BASE_WEAPONS[0] : W, n = Object.assign({}, src, { id: "w" + uid(), name: (a === "new" ? t("wNew") : W.name + " 2") }); this.list.push(n); this.save(); this.pick(n.id); }
    else if (a === "del") { if (confirm(t("wDelQ"))) { this.list = this.list.filter((x) => x.id !== W.id); this.save(); this.pick(this.list[0].id); } }
    else if (a === "reset") { const B = BASE_WEAPONS.find((x) => x.id === W.id); if (B) { Object.assign(W, B); this.save(); this.pick(W.id); } }
    else if (a === "export") { const o = Object.assign({ format: WEAPON_FORMAT, v: 1, exportiert: new Date().toISOString(), version: RIV.VERSION }, W); download("Rivals_Waffe_" + (W.name || "Waffe").replace(/[^\wäöüÄÖÜß-]+/g, "_") + ".json", JSON.stringify(o, null, 1)); }
    else if (a === "import") this.$("#rv-wefile").click();
    else if (a === "try") { this.save(); this.app.startGame({ kind: "training", map: "testarena", bots: 4 }); }
  }
  importFile(inp) {
    const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { let o = null; try { o = JSON.parse(String(r.result)); } catch (x) {} if (!o || o.format !== WEAPON_FORMAT || !o.id) { this.app.toast(t("wBad")); return; } delete o.format; delete o.exportiert; delete o.version; const i = this.list.findIndex((w) => w.id === o.id); if (i >= 0) this.list[i] = Object.assign({}, this.list[i], o); else this.list.push(o); this.save(); this.pick(o.id); };
    r.readAsText(f); inp.value = "";
  }
  key(e) { if (e.code === "Escape") { this.app.go("menu", { tab: "loadout" }); return true; } return false; }
  update(dt) {
    const cam = this.engine.camera;
    if (this.mode === "hold" && this.hav) {
      const av = this.hav, yaw = Math.PI / 2; av.updateBody(dt, this.hpos, yaw, this.hs);
      const eye = av.eyePos(yaw); av.updateGun(dt, eye, yaw, 0, this.hads ? 1 : 0, { stiff: 1 }, true);
      if (this.hcam === "ego") { cam.position.copy(eye); cam.rotation.set(0, yaw + Math.PI, 0, "YXZ"); const hf = (this.app.settings && this.app.settings.fov) || 100, vf = 2 * Math.atan(Math.tan(hf * Math.PI / 360) / cam.aspect) * 180 / Math.PI; if (Math.abs(cam.fov - vf) > 0.1) { cam.fov = vf; cam.updateProjectionMatrix(); } }
      else { const O = this.orbit; cam.position.set(O.c.x + Math.sin(O.yaw) * Math.cos(O.pitch) * O.dist, O.c.y + Math.sin(O.pitch) * O.dist, O.c.z + Math.cos(O.yaw) * Math.cos(O.pitch) * O.dist); cam.lookAt(O.c); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); } }
      this.engine.focus(this.hpos); return;
    }
    if (this.mode === "model" && this.orbit) {
      const O = this.orbit; cam.position.set(O.c.x + Math.sin(O.yaw) * Math.cos(O.pitch) * O.dist, O.c.y + Math.sin(O.pitch) * O.dist, O.c.z + Math.cos(O.yaw) * Math.cos(O.pitch) * O.dist);
      cam.lookAt(O.c); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); } this.engine.focus(O.c); return;
    }
    this.ang += dt * 0.5;
    cam.position.set(Math.sin(this.ang) * 2.4 + 0.0, 1.9, Math.cos(this.ang) * 2.4); cam.lookAt(0, 1.4, 0); if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
    this.engine.focus(new THREE.Vector3(0, 0, 0));
  }
  dispose() {
    this.clearRig(); const cv = this.engine.renderer.domElement; cv.removeEventListener("pointerdown", this.h.down); window.removeEventListener("pointermove", this.h.move); window.removeEventListener("pointerup", this.h.up); cv.removeEventListener("wheel", this.h.wheel);
    this.engine.scene.remove(this.stage); this.stage.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.root.remove(); }
}
function fmt(v, st) { const d = st >= 1 ? 0 : st >= 0.1 ? 1 : 2; return (+v).toFixed(d).replace(".", RIV.lang === "de" ? "," : "."); }
window.RV_EDCSS = (window.RV_EDCSS || "") + `
.rv-we{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none!important}.rv-we>*{pointer-events:auto}
.rv-wehead{display:flex;align-items:center;gap:6px;padding:10px 14px;background:rgba(14,15,17,.9);border-bottom:1px solid #2E3035;flex-wrap:wrap}.rv-wehead b{font-size:15px;margin-right:8px}.rv-wehead .rv-wsel{margin:0}
.rv-webody{display:flex;gap:12px;padding:12px 14px;overflow-y:auto;max-height:calc(100% - 60px);align-self:flex-end;width:min(1060px,100%);pointer-events:auto}
.rv-wecol{flex:1 1 300px;background:rgba(14,15,17,.92);border:1px solid #26282C;padding:12px 14px;display:flex;flex-direction:column}.rv-wecol h3{margin:4px 0 4px;font-size:14px;color:#fff}
.rv-we.rv-wemodel .rv-webody{display:none}.rv-we.rv-wesound .rv-wemod{width:360px}
.rv-wemodes button{padding:5px 10px}.rv-wpre{display:flex;flex-wrap:wrap;gap:4px}.rv-wpre button{padding:4px 8px;font-size:11px}
#rv-swave{width:100%;height:64px;display:block;background:#121315;border:1px solid #26282C}.rv-sgrp{border-top:1px solid #26282C;padding-top:6px;margin-top:4px;display:flex;flex-direction:column;gap:3px}.rv-sgh b{color:#fff;font-size:12px}
.rv-wemod{position:absolute;left:14px;top:66px;width:300px;max-height:calc(100% - 90px);overflow-y:auto;background:rgba(14,15,17,.92);border:1px solid #26282C;padding:12px 14px;display:flex;flex-direction:column;gap:6px}
.rv-wemod h3{margin:2px 0;font-size:14px;color:#fff}.rv-wemod p{margin:2px 0;font-size:11px}.rv-wemk{display:flex;flex-direction:column;gap:4px}.rv-wemk button{text-align:left}.rv-wemk button[aria-pressed="true"]{border-color:#E2621B;color:#fff}
.rv-wedot{display:inline-block;width:9px;height:9px;margin-right:8px;vertical-align:middle}.rv-wemod .rv-row{display:flex;gap:6px}.rv-wemod .rv-row button{flex:1}
.rv-westat p{margin:0 0 6px;font-size:11px}.rv-dv{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #1F2124}.rv-dv span{color:#A9ACB2}.rv-fall{margin-top:10px}.rv-fall canvas{width:100%;border:1px solid #26282C}
`;
