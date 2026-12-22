// ===== weapons.js · Waffen: Daten, Stats → Spielwerte, Low-Poly-Platzhaltermodelle, Platzhalter-Sounds =====
// Vier Haupt-Stats (0–100, im Waffen-Editor einstellbar):
//   Mobilität  – Lauftempo mit der Waffe (100 % = wie ohne Waffe, 1 % = sehr langsam)
//   Präzision  – Streuung beim Einzelschuss (aus der Hüfte und im Visier), Streuung in Bewegung
//   Kontrolle  – Rückstoß beim Dauerfeuer: Hochziehen, seitliches Verziehen, Aufblähen der Streuung, Rückkehr
//   Handhabung – Zeit ins Visier, Nachladen, Waffenwechsel, Schießen nach dem Sprint
// Dazu Grundwerte: Schaden, Kopf-Faktor, Feuerrate, Magazin, Reserve, Nachladezeit, Reichweite mit Abfall, Feuermodus, Einhand (= volles Klettern).
// Modelle und Sounds sind Platzhalter, bis Noahs Modelle und Sounds kommen (def.model / def.sounds sind dafür vorgesehen).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { store, KEYS, clamp, lerp } from "riv/core.js";
import { rigOf } from "riv/gunrig.js";
import { playShot, soundOf } from "riv/shotsynth.js";

export const WEAPON_FORMAT = "rivals-weapon";
export const BASE_WEAPONS = [
  { id: "pistol", name: "Pistole", cls: "pistol", slot: "secondary", oneHand: true, mode: "semi", dmg: 34, head: 2.0, rpm: 420, mag: 12, reserve: 72, reload: 1.35, near: 18, far: 42, minDmg: 60,
    mobility: 96, precision: 80, control: 72, handling: 88, zoom: 1.2, tracer: "#FFD27A", color: "#2B2D31", accent: "#8A8F98" },
  { id: "smg", name: "MP", cls: "smg", slot: "primary", oneHand: true, mode: "auto", dmg: 20, head: 1.6, rpm: 880, mag: 30, reserve: 150, reload: 1.9, near: 12, far: 30, minDmg: 55,
    mobility: 88, precision: 56, control: 60, handling: 76, zoom: 1.3, tracer: "#FFC75A", color: "#33363B", accent: "#C46A2E" }
];
export const STATS = [
  { k: "mobility", de: "Mobilität", en: "Mobility", hint: ["Lauftempo mit der Waffe: 100 % = wie ohne Waffe, 1 % = sehr langsam", "Movement speed with the weapon: 100% = like no weapon, 1% = very slow"] },
  { k: "precision", de: "Präzision", en: "Precision", hint: ["Wie zuverlässig der Einzelschuss trifft (Streuung aus der Hüfte, im Visier, in Bewegung)", "How reliably single shots land (spread from the hip, aiming, moving)"] },
  { k: "control", de: "Kontrolle", en: "Control", hint: ["Rückstoß beim Dauerfeuer: Hochziehen, Verziehen zur Seite, Spray-Kontrolle", "Recoil during sustained fire: climb, sideways drift, spray control"] },
  { k: "handling", de: "Handhabung", en: "Handling", hint: ["Zeit ins Visier, Nachladen, Waffenwechsel, Schießen nach dem Sprint", "Time to aim down sights, reload, weapon swap, firing after sprinting"] }
];

let _wRaw = null, _wSaved = null;   // Waffen mit GLB können groß sein: nur neu einlesen, wenn sich der Speicher geändert hat
export function weaponList() {
  const raw = store.raw(KEYS.weapons); if (raw !== _wRaw) { _wRaw = raw; try { _wSaved = raw ? JSON.parse(raw) : null; } catch (e) { _wSaved = null; } }
  const saved = _wSaved, out = BASE_WEAPONS.map((w) => Object.assign({}, w));
  if (saved && Array.isArray(saved.list)) saved.list.forEach((w) => { if (!w || !w.id) return; const i = out.findIndex((x) => x.id === w.id); const nw = Object.assign({}, i >= 0 ? out[i] : BASE_WEAPONS[0], w); if (i >= 0) out[i] = nw; else out.push(nw); });
  return out;
}
export function saveWeapons(list) { store.set(KEYS.weapons, { v: 1, list: list }); }
export function weaponById(id, list) { list = list || weaponList(); return list.find((w) => w.id === id) || list[0]; }

// Stats → Spielwerte (Winkel in Grad, Zeiten in Sekunden)
export function derive(w) {
  const m = clamp(w.mobility, 1, 100) / 100, p = clamp(w.precision, 1, 100) / 100, c = clamp(w.control, 1, 100) / 100, h = clamp(w.handling, 1, 100) / 100;
  return {
    moveK: 0.3 + 0.7 * m,                    // Tempo-Faktor (100 % → 1)
    adsMoveK: (0.3 + 0.7 * m) * 0.72,
    hip: lerp(5.2, 0.7, p), ads: lerp(1.6, 0.0, p), movePen: lerp(3.2, 0.7, p), airPen: lerp(4.5, 1.6, p),
    bloom: lerp(1.1, 0.12, c), bloomMax: lerp(6, 1.6, c), bloomDecay: lerp(5, 14, c),
    kick: lerp(1.7, 0.22, c), kickSide: lerp(1.0, 0.08, c), recover: lerp(4, 16, c), pattern: lerp(1.0, 0.15, c),
    adsTime: lerp(0.42, 0.11, h), reload: (w.reload || 1.6) * lerp(1.45, 0.72, h), swap: lerp(0.62, 0.22, h), sprintOut: lerp(0.32, 0.07, h),
    interval: 60 / Math.max(30, w.rpm || 600)
  };
}
// Schaden nach Entfernung: voll bis near, linear bis minDmg % bei far
export function damageAt(w, dist, head) {
  const k = dist <= w.near ? 1 : dist >= w.far ? w.minDmg / 100 : lerp(1, w.minDmg / 100, (dist - w.near) / Math.max(0.1, w.far - w.near));
  return Math.round(w.dmg * k * (head ? w.head : 1));
}
// Spray-Muster: gleich bei jedem Dauerfeuer (lernbar), Stärke nach Kontrolle
export function sprayAt(i) { return [Math.sin(i * 0.9) * 0.6 + Math.sin(i * 0.37 + 1.3) * 0.8 + (i > 8 ? Math.sin(i * 0.21) * 1.2 : 0), 1]; }

// ---------- Platzhaltermodelle (Low-Poly aus Quadern, Blick −Z, Griff im Ursprung) ----------
const MATS = {};
function mat(hex, rough, metal) { const k = hex + rough + metal; return MATS[k] || (MATS[k] = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: rough, metalness: metal, flatShading: true })); }
function box(g, w, h, d, x, y, z, m, rx) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); if (rx) me.rotation.x = rx; g.add(me); return me; }
// ---------- GLB-Modelle (seit v0.2, aus dem Waffen-Editor): einmal einlesen, danach Kopien ----------
const GLB = new Map();
export function b64ToBuf(b64) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
export function bufToB64(buf) { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
export function parseGLB(b64) {
  const key = b64.length + ":" + b64.slice(0, 64) + b64.slice(-64);
  if (!GLB.has(key)) GLB.set(key, new Promise((res) => { try { new GLTFLoader().parse(b64ToBuf(b64), "", (g) => res(g.scene), () => res(null)); } catch (e) { res(null); } }));
  return GLB.get(key);
}
// Modell-Raum → Waffen-Raum: Lauf (b0 → b1) wird −Z, "oben" wird +Y, Griff g wird Ursprung, Maßstab s
export function rigMatrix(r) {
  const b0 = new THREE.Vector3().fromArray(r.b0), b1 = new THREE.Vector3().fromArray(r.b1), up = new THREE.Vector3().fromArray(r.up || [0, 1, 0]), g = new THREE.Vector3().fromArray(r.g || r.b0);
  const f = b1.clone().sub(b0); if (f.lengthSq() < 1e-10) f.set(0, 0, -1); f.normalize();
  const Z = f.clone().negate(), Yv = up.clone().addScaledVector(f, -up.dot(f)); if (Yv.lengthSq() < 1e-8) Yv.set(0, 1, 0).addScaledVector(f, -f.y); Yv.normalize();
  const Xv = new THREE.Vector3().crossVectors(Yv, Z).normalize();
  const R = new THREE.Matrix4().makeBasis(Xv, Yv, Z).transpose();
  return new THREE.Matrix4().makeScale(r.s || 1, r.s || 1, r.s || 1).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-g.x, -g.y, -g.z));
}
function glbModel(w, g) {
  const M = rigMatrix(w.rig);
  parseGLB(w.glb).then((scene) => {
    if (!scene) return;
    const m = scene.clone(true), wrap = new THREE.Group(); wrap.matrixAutoUpdate = false; wrap.matrix.copy(M); wrap.add(m);
    m.traverse((o) => { o.userData.shared = true; if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.userData.noProbe = true; } });
    if (g.userData.fp) wrap.traverse((o) => { o.layers.mask = g.userData.fp; });
    g.add(wrap); g.userData.glb = wrap;
  });
}
export function buildModel(w) {
  const g = new THREE.Group(), body = mat(w.color || "#2B2D31", 0.55, 0.35), acc = mat(w.accent || "#8A8F98", 0.45, 0.5), grip = mat("#1B1C1F", 0.8, 0);
  const muzzle = new THREE.Object3D();
  if (w.glb && w.rig && w.rig.d) { glbModel(w, g); muzzle.position.copy(rigOf(w).muzzle); }
  else if (w.cls === "smg") {
    box(g, 0.055, 0.075, 0.34, 0, 0.055, -0.13, body);          // Gehäuse
    box(g, 0.035, 0.035, 0.12, 0, 0.06, -0.36, acc);            // Lauf
    box(g, 0.04, 0.12, 0.045, 0, -0.035, 0.0, grip, 0.25);      // Griff
    box(g, 0.036, 0.15, 0.05, 0, -0.04, -0.12, acc, 0.12);      // Magazin
    box(g, 0.045, 0.05, 0.16, 0, 0.04, 0.12, body);             // Schulterstütze
    box(g, 0.012, 0.025, 0.03, 0, 0.105, -0.25, acc);           // Korn
    box(g, 0.03, 0.02, 0.05, 0, 0.1, -0.02, acc);               // Kimme
    muzzle.position.set(0, 0.06, -0.43);
  } else {
    box(g, 0.035, 0.05, 0.2, 0, 0.06, -0.06, body);             // Schlitten
    box(g, 0.03, 0.03, 0.16, 0, 0.03, -0.06, acc);              // Rahmen
    box(g, 0.034, 0.11, 0.05, 0, -0.025, 0.02, grip, 0.22);     // Griff
    box(g, 0.01, 0.015, 0.012, 0, 0.092, -0.15, acc);           // Korn
    box(g, 0.026, 0.014, 0.015, 0, 0.092, 0.03, acc);           // Kimme
    muzzle.position.set(0, 0.06, -0.17);
  }
  g.add(muzzle); g.userData.muzzle = muzzle;
  // Mündungsfeuer (nur kurz sichtbar)
  const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xFFD27A, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
  fl.scale.set(0.8, 0.8, 1.8); fl.visible = false; muzzle.add(fl); g.userData.flash = fl;
  // v0.23: kein eigenes Licht je Waffe mehr. Jede Waffe hatte ein PointLight – wurde eine Waffe ein-/ausgeblendet (Tod, Respawn,
  // Klettern, Waffenwechsel), änderte sich die Zahl der Lichter und three.js musste ALLE Shader neu übersetzen (Standbild bis 1 s).
  // Das Mündungsfeuer-Licht ist jetzt ein einziges, immer vorhandenes Licht im Spiel (play.js).
  g.userData.flashLight = null;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  fl.castShadow = false;
  return g;
}

// ---------- Platzhalter-Sounds (WebAudio, kurz synthetisiert) ----------
export class Sfx {
  constructor(vol) { this.vol = vol == null ? 0.7 : vol; this.ctx = null; this.bufs = {}; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return this.ctx; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    this.out = this.ctx.createGain(); this.out.gain.value = this.vol; this.out.connect(this.ctx.destination);
    return this.ctx;
  }
  setVol(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  noise(len, shape) {
    const c = this.ctx, n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * shape(t); }
    return b;
  }
  buf(k) {
    if (this.bufs[k]) return this.bufs[k];
    const sh = {
      pistol: (t) => Math.exp(-t * 18) * (t < 0.02 ? t / 0.02 : 1), smg: (t) => Math.exp(-t * 26) * (t < 0.01 ? t / 0.01 : 1),
      click: (t) => Math.exp(-t * 90), mag: (t) => Math.exp(-t * 30) * (0.5 + 0.5 * Math.sin(t * 60)), land: (t) => Math.exp(-t * 14), slide: (t) => Math.sin(Math.PI * t) * 0.6, step: (t) => Math.exp(-t * 40)
    }[k] || ((t) => Math.exp(-t * 20));
    const len = { pistol: 0.32, smg: 0.22, click: 0.05, mag: 0.18, land: 0.25, slide: 0.55, step: 0.08 }[k] || 0.2;
    return (this.bufs[k] = this.noise(len, sh));
  }
  play(k, o) {
    const c = this.ensure(); if (!c) return;
    o = o || {}; const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.buf(k); src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - 0.5) * 0.08);
    f.type = o.hp ? "highpass" : "lowpass"; f.frequency.value = o.f || { pistol: 3800, smg: 5200, click: 6000, mag: 2500, land: 600, slide: 1800, step: 900 }[k] || 3000;
    g.gain.value = (o.v == null ? 1 : o.v);
    src.connect(f); f.connect(g);
    if (o.pan != null && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); p.connect(this.out); } else g.connect(this.out);
    if (k === "pistol" || k === "smg") {   // Knall: tiefer Anteil
      const os = c.createOscillator(), og = c.createGain(); os.type = "triangle"; os.frequency.setValueAtTime(k === "pistol" ? 150 : 190, c.currentTime); os.frequency.exponentialRampToValueAtTime(48, c.currentTime + 0.12);
      og.gain.setValueAtTime(0.6 * (o.v == null ? 1 : o.v), c.currentTime); og.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.16); os.connect(og); og.connect(this.out); os.start(); os.stop(c.currentTime + 0.18);
    }
    src.start();
  }
  tone(freq, dur, v, type) {
    const c = this.ensure(); if (!c) return;
    const os = c.createOscillator(), g = c.createGain(); os.type = type || "sine"; os.frequency.value = freq;
    g.gain.setValueAtTime(v || 0.2, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur); os.connect(g); g.connect(this.out); os.start(); os.stop(c.currentTime + dur + 0.02);
  }
  // Schuss-Sound der Waffe (Schuss-Ersteller, shotsynth.js); o: { v, pan, dist }
  shot(w, o) { const c = this.ensure(); if (!c) return; playShot(c, this.out, soundOf(w), o); }
  hit(head) { this.tone(head ? 1650 : 1150, 0.07, head ? 0.18 : 0.12, "square"); }
  kill() { this.tone(880, 0.12, 0.16, "triangle"); setTimeout(() => this.tone(1320, 0.18, 0.16, "triangle"), 70); }
  dispose() { if (this.ctx) this.ctx.close(); this.ctx = null; }
}
