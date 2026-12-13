// ===== wingflex.js · Flügelbiegung (seit Euro Flight Simulator v0.21) =====
// Der Flügel bleibt ein Netz, wird aber intern in Abschnitte zwischen Biegepunkten geteilt. Biegepunkte stehen in m.flex.h als
//   { x: Abstand von der Rumpfmitte (m), deg: größte Biegung dieses Punkts bei Auslegungslast (°), st: Material-Stärke (%), 100 = steif, 0 = sehr weich }
// Last je Biegepunkt (nur Optik, wirkt nicht auf den Flug): Biegemoment aus dem Auftrieb (elliptisch über die halbe Spannweite)
// minus dem Gewicht dessen, was weiter außen hängt (Flügel, Triebwerke, Kerosin im Flügel). Auslegungslast = 2,5 g mit Höchstgewicht.
// Je Biegepunkt eine Feder mit Dämpfung (Nachschwingen). Die Kurve zwischen den Punkten wird in einer Tabelle (FLEX_N + 1 Werte) gerechnet
// und im Vertex-Shader auf den Flügel angewendet (links und rechts gespiegelt, nur Auf und Ab, ohne Verdrehung).
import * as THREE from "three";

export const FLEX_N = 32, REF_G = 2.5, KEROSIN = 0.8, ENG_X = 0.05;   /* ENG_X wie in planemesh.js (Triebwerks-Stellen mit x darüber werden gespiegelt) */
const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const flexHinges = (m) => ((m && m.flex && Array.isArray(m.flex.h)) ? m.flex.h : []);
export function halbSpann(m) { let x = 0; m.wing.p.forEach((q) => { x = Math.max(x, q[0]); }); return Math.max(0.5, x); }
/* Nachgiebigkeit aus der Material-Stärke: 50 % = 1, je 25 % weniger Stärke doppelt so weich */
export const nachgiebig = (st) => Math.pow(2, (50 - clamp(st, 0, 100)) / 25);

/* Standard-Biegepunkte aus den Loop Cuts: jede Reihe von Punkten mit gleichem Abstand von der Mitte (nicht an der Wurzel, nicht an der Spitze) */
export function loopStellen(m) {
  /* Schnitte in gepfeilten Flügeln liegen nicht alle genau gleich weit außen: Reihen im Abstand unter 4 % der Halbspannweite (mindestens 0,5 m) zählen als ein Schnitt, Mittelwert als Stelle */
  const b2 = halbSpann(m), tol = Math.max(0.5, b2 * 0.04), xs = Array.from(new Set(m.wing.p.map((q) => Math.round(q[0] * 100) / 100))).filter((x) => x > 0.4 && x < b2 - 0.25).sort((a, b) => a - b), cl = [];
  xs.forEach((x) => { const c = cl[cl.length - 1]; if (c && x - c.last <= tol) { c.sum += x; c.n++; c.last = x; } else cl.push({ sum: x, n: 1, last: x }); });
  return cl.map((c) => Math.round(c.sum / c.n * 100) / 100);
}
/* Neue Werte für alle Biegepunkte: Wurzel steifer, Spitze weicher, die größte Biegung wird gleichmäßig verteilt */
export function flexAuto(m) {
  const H = flexHinges(m), n = H.length, b2 = halbSpann(m); H.sort((a, b) => a.x - b.x);
  H.forEach((h) => { const u = clamp(h.x / b2, 0, 1); h.deg = Math.round(clamp(40 / Math.max(1, n), 2, 12) * 10) / 10; h.st = Math.round(70 - 40 * u); });
}
export function flexHinzu(m, x) {
  if (!m.flex || !Array.isArray(m.flex.h)) m.flex = { h: [] };
  const b2 = halbSpann(m); x = Math.round(clamp(x, 0.2, b2 - 0.1) * 100) / 100; if (m.flex.h.some((h) => Math.abs(h.x - x) < 0.15)) return false;
  m.flex.h.push({ x: x, deg: 4, st: 50 }); m.flex.h.sort((a, b) => a.x - b.x); return true;
}

export class Flex {
  constructor(d) {
    this.uni = { def: { value: new Float32Array(FLEX_N + 1) }, b2: { value: 1 } };
    this.parts = [];   /* mitbewegte Teile: { o: Objekt, x: Abstand von der Mitte, y0: Ausgangshöhe } */
    this.init(d);
  }
  /* Werte aus dem Modell lesen (auch nach Änderungen im Editor; die Uniform-Objekte bleiben, damit schon eingerichtete Materialien weiter gelten) */
  init(d) {
    const m = d.mdl; this.d = d; this.m = m; this.H = flexHinges(m).slice().sort((a, b) => a.x - b.x).map((h) => ({ x: +h.x, deg: +h.deg || 0, st: h.st == null ? 50 : +h.st }));
    this.n = this.H.length; this.b2 = halbSpann(m); this.uni.b2.value = this.b2;
    this.th = new Float32Array(this.n); this.vel = new Float32Array(this.n); this.tgt = new Float32Array(this.n);
    this.last = { nA: 0, nI: 1 };
    /* feste Teile der Momente: Auftrieb (je Einheit), Flügelgewicht, Triebwerke */
    const b2 = this.b2, thrust = d.thrust || 100;
    this.mL = this.H.map((h) => { let s = 0; const N = 64; for (let i = 0; i < N; i++) { const x = h.x + (b2 - h.x) * (i + 0.5) / N, q = 4 / (Math.PI * b2) * Math.sqrt(Math.max(0, 1 - (x / b2) * (x / b2))); s += q * (x - h.x) * (b2 - h.x) / N; } return s; });
    const mw = 0.05 * (d.mass || 40000);
    this.mWing = this.H.map((h) => { let s = 0, tot = 0; const N = 48; for (let i = 0; i < N; i++) { const x = b2 * (i + 0.5) / N, w = 1 - 0.55 * x / b2; tot += w; if (x > h.x) s += w * (x - h.x); } return mw * s / tot; });
    this.engX = []; (m.engs || []).forEach((e) => { if (e[0] > ENG_X) this.engX.push(e[0]); });
    this.mEng = this.H.map((h) => { const me = thrust * 1000 / 9.81 / 5.5; let s = 0; this.engX.forEach((x) => { if (x > h.x) s += me * (x - h.x); }); return s; });
    this.setTable(); this.stellen();
  }
  aus() { this.th.fill(0); this.vel.fill(0); this.setTable(); this.stellen(); }
  /* Biegemoment-Verhältnis je Biegepunkt (1 = Auslegungslast) für Auftriebs-Lastvielfaches nA, Massen-Lastvielfaches nI, aktuelle Gesamtmasse W und Kerosin fuelKg */
  last_r(i, nA, nI, W, fuelKg) {
    const h = this.H[i], b2 = this.b2, Wref = this.d.mtow || W, ref = REF_G * Wref / 2 * this.mL[i];
    if (ref < 1e-4) return 0;
    let mf = 0; { const a = 0.1 * b2, bq = 0.7 * b2, kg = 0.6 * fuelKg / 2, N = 24; for (let k = 0; k < N; k++) { const x = a + (bq - a) * (k + 0.5) / N; if (x > h.x) mf += kg / N * (x - h.x); } }
    return clamp((nA * W / 2 * this.mL[i] - nI * (this.mWing[i] + this.mEng[i] + mf)) / ref, -1.5, 3);
  }
  /* Masse und Kerosin beim Start (Testflug / Menü) */
  startMasse() { const d = this.d, f = (d.tank || 0) * clamp(d.fuelStart == null ? 50 : d.fuelStart, 0, 100) / 100 * KEROSIN; return { W: (d.mass || 40000) + Math.max(0, (d.pax || 0) * 100 + (d.cargo || 0)) + f, fuelKg: f }; }
  boden() { const q = this.startMasse(); this.snap(0, 1, q.W, q.fuelKg); }
  /* Zielwinkel (rad) je Biegepunkt */
  ziel(nA, nI, W, fuelKg) { for (let i = 0; i < this.n; i++) { const h = this.H[i]; this.tgt[i] = clamp(h.deg * nachgiebig(h.st) * this.last_r(i, nA, nI, W, fuelKg), -45, 45) * DEG; } this.last.nA = nA; this.last.nI = nI; }
  snap(nA, nI, W, fuelKg) { this.ziel(nA, nI, W, fuelKg); for (let i = 0; i < this.n; i++) { this.th[i] = this.tgt[i]; this.vel[i] = 0; } this.setTable(); this.stellen(); }
  /* Feder-Dämpfer je Biegepunkt: weiche Flügel schwingen langsamer */
  step(dt, nA, nI, W, fuelKg) {
    if (!this.n) return; this.ziel(nA, nI, W, fuelKg);
    const sub = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.1) / sub;
    for (let s = 0; s < sub; s++) for (let i = 0; i < this.n; i++) {
      const u = this.H[i].st / 100, w = 2 * Math.PI * (0.9 + 2.2 * u), z = 0.2 + 0.1 * (1 - u), a = w * w * (this.tgt[i] - this.th[i]) - 2 * z * w * this.vel[i];
      this.vel[i] += a * h; this.th[i] += this.vel[i] * h;
    }
    this.setTable(); this.stellen();
  }
  /* Kurve: Steigung = Summe der weich zugeschalteten Biegewinkel, Höhe = Summe (Integral) der Steigung */
  setTable() {
    const D = this.uni.def.value, b2 = this.b2, n = this.n; D[0] = 0; if (!n) { D.fill(0); return; }
    const w = this.H.map((h, i) => { const l = i ? h.x - this.H[i - 1].x : h.x, r = i < n - 1 ? this.H[i + 1].x - h.x : b2 - h.x; return clamp(0.5 * Math.min(l, r), 0.4, 3); });
    let y = 0, prev = 0; const ds = b2 / FLEX_N;
    for (let k = 1; k <= FLEX_N; k++) {
      const x = (k - 0.5) * ds; let ph = 0;
      for (let i = 0; i < n; i++) { const t = clamp((x - (this.H[i].x - w[i])) / (2 * w[i]), 0, 1); ph += this.th[i] * t * t * (3 - 2 * t); }
      y += Math.tan(clamp(ph, -1.2, 1.2)) * ds; D[k] = y;
    }
  }
  /* Höhenverschiebung an der Stelle x (m von der Mitte), wie im Shader */
  defAt(x) { const D = this.uni.def.value, a = clamp(Math.abs(x) / this.b2 * FLEX_N, 0, FLEX_N - 0.0001), i = Math.floor(a), f = a - i; return D[i] + (D[i + 1] - D[i]) * f; }
  slopeAt(x) { const D = this.uni.def.value, a = clamp(Math.abs(x) / this.b2 * FLEX_N, 0, FLEX_N - 0.0001), i = Math.floor(a); return (D[i + 1] - D[i]) * FLEX_N / this.b2; }
  stellen() { this.parts.forEach((p) => { p.o.position.y = p.y0 + this.defAt(p.x); }); }
  /* Teil am Flügel anhängen (Triebwerk, Propeller): folgt der Biegung */
  anhaengen(o, x) { this.parts.push({ o: o, x: Math.abs(x), y0: o.position.y }); }
  /* Netz-Materialien mit Biegung ausstatten (je Flugzeug eigene Kopie, damit gleiche Modelle nicht zusammen biegen) */
  macheMats(mats) { return mats.map((mm) => this.patch(mm.clone(), false)); }
  tiefe() { return this.patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), true); }
  patch(mat, depth) {
    const uni = this.uni;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDef = uni.def; sh.uniforms.uB2 = uni.b2;
      let v = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uDef[" + (FLEX_N + 1) + "];\nuniform float uB2;\nvec2 flexAt(float x) { float a = clamp(abs(x) / uB2 * " + FLEX_N + ".0, 0.0, " + FLEX_N + ".0 - 0.0001); int i = int(a); float f = a - float(i); return vec2(mix(uDef[i], uDef[i + 1], f), (uDef[i + 1] - uDef[i]) * " + FLEX_N + ".0 / uB2); }");
      if (!depth) v = v.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n{ vec2 fx = flexAt(position.x); float ph = atan(fx.y); float cs = cos(ph), sn = sin(ph) * (position.x < 0.0 ? -1.0 : 1.0); objectNormal = vec3(objectNormal.x * cs - objectNormal.y * sn, objectNormal.x * sn + objectNormal.y * cs, objectNormal.z); }");
      v = v.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y += flexAt(position.x).x;");
      sh.vertexShader = v;
    };
    mat.customProgramCacheKey = () => "efflex" + (depth ? "d" : "s");
    mat.needsUpdate = true; return mat;
  }
}
