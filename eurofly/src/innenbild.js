// ===== innenbild.js · Innenraum als eigene Szene: Kabine, Cockpit, Sitze, Passagiere, Ladung, Licht (seit v0.64) =====
// Die Szene steht in Modell-Koordinaten (+z = Bug, +x = links) und wird mit eigener Kamera über das fertige Bild der Welt gezeichnet (engine.js, eng.innen).
// Wo eine Scheibe ist, ist in der Szene ein Loch: dort bleibt das Bild der Welt stehen, die Fenster sind also wirklich durchsichtig. Benutzt vom Flug (innenraum.js) und vom Cockpit-Editor.
import * as THREE from "three";
import { clamp, hash2 } from "ef/core.js";
import { merge } from "ef/models.js";
import { figure, SCALE } from "ef/figur.js";
import { SKIN } from "ef/kleidung.js";
import { tuerStand, tuerStellen } from "ef/fenster.js";
import { anzahlTriebwerke } from "ef/planemesh.js";
import { aufteilung, kabineBauen, sitzNetz, ladungNetz, wagenNetz } from "ef/innenbau.js";
import { cockpitBauen } from "ef/cockpit.js";
import { InnenLicht } from "ef/innenlicht.js";

/* ---------- Menschen ---------- */
const HAUT = ["#E3B38E", "#F0C8A6", "#C98F66", "#9A6440", "#6E4429", "#D9A57C"], HAAR = ["#2B1D14", "#4A2F1D", "#7A4E2B", "#B98A4E", "#1C1A1A", "#8C8C8C", "#D8D3CA", "#5A2A1A"];
const OBEN = ["#62929E", "#A8483C", "#E1DFD7", "#2F3E57", "#6B7F4C", "#C99A3A", "#7A5C86", "#3B3F45", "#D07A56", "#4F87B0", "#8E9AA5", "#B5627A"], HOSE = ["#2F3B4A", "#4A5B73", "#6B6256", "#25282C", "#7D8389", "#594738"], SCHUH = ["#2B2E30", "#6A4A33", "#E6E4DE", "#3D4A5C"];
const KLEID = [{}, { ober: "kl_hemd_1" }, {}, { jacke: "kl_jacke_1" }, {}, {}];
const lies = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, HAUT0 = lies(SKIN);
export const CREW = { top: "#22344F", pants: "#1C2A40", shoes: "#1B1D20", hair: "#3A2417" }, PILOT = { top: "#E9EBEC", pants: "#1F2733", shoes: "#17191B", hair: "#2B1D14" };
/* Hautfarbe tauschen: das Modell kennt nur eine */
function haut(g, h) { if (h === SKIN) return; const c = g.attributes.color, z = lies(h), n = [0.85, 0.647, 0.471]; void n; for (let i = 0; i < c.count; i++) { const r = c.getX(i) / HAUT0[0]; if (Math.abs(c.getY(i) / HAUT0[1] - r) < 0.02 && Math.abs(c.getZ(i) / HAUT0[2] - r) < 0.02 && r > 0.85 && r < 1.12) c.setXYZ(i, z[0] * r, z[1] * r, z[2] * r); } }
const armZu = (g, x, y, z) => { const v = new THREE.Vector3(x, y, z).sub(g.position).normalize(); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v); };
export function backen(look, o) {
  o = o || {}; const m = figure(look), L = []; if (o.sitz) { m.legL.rotation.x = m.legR.rotation.x = -1.5; m.kneeL.rotation.x = m.kneeR.rotation.x = 1.5 + (o.bein || 0); m.legL.rotation.z = 0.04 + (o.breit || 0); m.legR.rotation.z = -0.04 - (o.breit || 0); m.armL.position.x = -0.24; m.armR.position.x = 0.24; const a = o.arm == null ? -0.62 : o.arm; m.armL.rotation.set(a + (o.dreh || 0), 0, 0.14); m.armR.rotation.set(a, 0, -0.14); m.body.rotation.x = -0.1; m.head.rotation.set(o.kopfX || 0, o.kopfY || 0, 0); }
  m.group.scale.set(SCALE * (o.schmal || 1), SCALE, SCALE); m.group.updateMatrixWorld(true); m.group.traverse((q) => { if (q.isMesh) { const g = q.geometry.clone(); g.applyMatrix4(q.matrixWorld); L.push(g); } }); const g = merge(L); L.forEach((q) => q.dispose()); m.group.traverse((q) => { if (q.geometry) { q.geometry.dispose(); q.material.dispose(); } }); if (o.haut) haut(g, o.haut); return g;
}
const VAR = 14; let PAXG = null;
function paxGeos() { if (!PAXG) PAXG = Array.from({ length: VAR }, (_, i) => { const r = (k) => hash2(i * 13 + 3, k, 77), w = (L, k) => L[Math.floor(r(k) * L.length * 0.9999)]; return backen({ top: OBEN[i % OBEN.length], pants: w(HOSE, 1), shoes: w(SCHUH, 2), hair: w(HAAR, 3), outfit: KLEID[i % KLEID.length] }, { sitz: true, haut: HAUT[(i * 5 + (r(4) * 3 | 0)) % HAUT.length], arm: -0.45 - r(5) * 0.6, dreh: r(6) > 0.7 ? -0.35 : 0, bein: (r(7) - 0.5) * 0.35, kopfX: r(8) > 0.55 ? 0.12 + r(8) * 0.22 : -0.06, kopfY: (r(9) - 0.5) * 0.9, schmal: 0.86 }); }); return PAXG; }

/* ---------- Bild ---------- */
export const LICHT = { aus: 0, an: 1, rot: 2 };
/* Lichtarten der Kabine (v0.74): d = Deckenleuchten, s = Lichtleisten über den Fenstern, k = Stärke. 1 hell, 2 rot, 3 warm, 4 Abend, 5 Nacht */
const MODI = [{ d: [0, 0, 0], s: [0, 0, 0], k: 0 }, { d: [1, 0.96, 0.89], s: [1, 0.97, 0.92], k: 1 }, { d: [0.95, 0.08, 0.05], s: [0.85, 0.06, 0.04], k: 0.55 }, { d: [1, 0.7, 0.4], s: [1, 0.6, 0.3], k: 0.8 }, { d: [1, 0.42, 0.24], s: [0.5, 0.26, 0.95], k: 0.66 }, { d: [0.14, 0.23, 0.8], s: [0.1, 0.2, 0.95], k: 0.42 }];
export class InnenBild {
  constructor(d, o) {
    o = o || {}; this.d = d; const A = this.A = aufteilung(d); A.nEng = anzahlTriebwerke(d.mdl); this.nurCockpit = !!o.nurCockpit; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, 0.03, 120); this.wdet = null;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xC9C5BE, Math.PI); this.dir = new THREE.DirectionalLight(0xffffff, Math.PI * 0.42); this.dir.position.set(0.3, 1, 0.4); this.scene.add(this.hemi, this.dir, this.dir.target); this.hemi.layers.enableAll(); this.dir.layers.enableAll();
    const L = this.L = new InnenLicht(A, this.scene); this.leute = [];   /* v0.64.1: Sonne und Schatten */
    const satz = () => { const L = () => new THREE.MeshLambertMaterial({ vertexColors: true }), B = () => new THREE.MeshBasicMaterial({ vertexColors: true }); return { m: L(), l: B(), l2: B(), gurt: B(), w: B(), bl: B(), g: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }) }; };
    this.K = satz(); this.C = satz(); L.patch(this.K.m, L.HK); L.patch(this.C.m, L.HC); L.patch(this.C.w, L.HC); this.K.m.side = this.C.m.side = THREE.FrontSide; this.kab = new THREE.Group(); this.scene.add(this.kab); this.weg = []; this.stand = { kab: 1, cock: 1, gurt: true };
    /* Kabine */
    this.T = kabineBauen(A); if (A.streif) { L.HK.uLaZ.value.x = A.streif[0]; L.HK.uLaZ.value.y = A.streif[1]; } ["m", "l", "l2", "gurt", "w", "bl"].forEach((k) => this.netz(this.T.netz, k, this.K[k], this.kab));
    this.tueren = this.T.tueren.map((T) => { const n = new THREE.Group(), g = T.netz.geo("m"), H = T.D.H, k = T.sx ? -1 : 1; g.translate(-k * H[0], -H[1], -H[2]); const m = new THREE.Mesh(g, this.K.m); m.frustumCulled = false; n.add(m); this.kab.add(n); this.weg.push(g); tuerStellen(n, T.D, 0, 0, T.sx); return { node: n, D: T.D, sx: T.sx }; });
    /* Sitze */
    const S = A.sitze, M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), eins = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(); this.mat = (x, y, z, ry, s, rx) => M4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx || 0, ry || 0, 0, "YXZ")), eins.setScalar(s || 1));
    if (S.length && !this.nurCockpit) { const g = sitzNetz(A).geo("m"), I = new THREE.InstancedMesh(g, this.K.m, S.length); S.forEach((s, i) => I.setMatrixAt(i, this.mat(s.x, s.y, s.z, s.ry))); I.frustumCulled = false; this.kab.add(I); this.weg.push(g); this.sitzM = I; }
    /* Passagiere: feste Sitzordnung aus dem Namen des Flugzeugs, die ersten n sind da */
    this.ord = S.map((_, i) => [hash2(i, 5, 19), i]).sort((a, b) => a[0] - b[0]).map((a) => a[1]); this.paxN = 0; this.paxM = null; this.frei = null; this.fr = null; this.frK = "";
    /* Cockpit */
    this.cock = null; this.cockpitNeu();
    this.licht({ tag: 1, sonne: [0.3, 1, 0.4] });
  }
  netz(N, k, mat, par) { const g = N.geo(k); if (!g) return null; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; par.add(m); this.weg.push(g); return m; }
  cockpitNeu() { if (this.cock) { this.scene.remove(this.cock.gruppe); this.cock.dispose(); } this.cock = cockpitBauen(this.A, this.C); this.L.patch(this.cock.schirme.mat, this.L.HC); this.L.wand = this.cock.teile.huelle; this.scene.add(this.cock.gruppe); }
  /* n Passagiere setzen (Sitznummern in „frei“ bleiben leer) */
  pax(n, frei) {
    const S = this.A.sitze; n = clamp(Math.round(n || 0), 0, S.length); const fk = frei == null ? -1 : frei; if (this.paxM && n === this.paxN && fk === this.frei) return; this.paxN = n; this.frei = fk; if (!S.length) return;
    const G = paxGeos(), k = this.A.klein, h = this.A.art === "truppe" ? 0.46 : k ? 0.36 : 0.485; if (!this.paxM) { const je = Array(VAR).fill(0); S.forEach((_, i) => je[this.typ(i)]++); this.paxM = G.map((g, i) => { const m = new THREE.InstancedMesh(g, this.K.m, Math.max(1, je[i])); m.frustumCulled = false; m.count = 0; this.kab.add(m); return m; }); }
    const z = Array(VAR).fill(0); let da = 0; for (const i of this.ord) { if (da >= n) break; if (i === fk) continue; da++; const s = S[i], y = this.typ(i), sc = 0.93 + hash2(i, 8, 4) * 0.1, f = 0.05; this.paxM[y].setMatrixAt(z[y]++, this.mat(s.x - Math.sin(s.ry) * f, s.y + h + (0.08 - 0.92) * SCALE * sc, s.z - Math.cos(s.ry) * f, s.ry, sc)); } this.paxM.forEach((m, i) => { m.count = z[i]; m.instanceMatrix.needsUpdate = true; m.visible = z[i] > 0; });
  }
  typ(i) { return Math.floor(hash2(i, 3, 61) * VAR * 0.9999); }
  besetzt(i) { return this.ord.filter((q) => q !== this.frei).indexOf(i) < this.paxN && i !== this.frei; }
  /* Laderaum füllen: k = Anteil 0–1 */
  ladung(k) {
    const L = this.A.fracht; if (!L) return; const n = k > 0.001 ? clamp(Math.ceil(L.length * k), 1, L.length) : 0, key = n + ""; if (key === this.frK) return; this.frK = key; if (this.fr) { this.fr.children.forEach((m) => m.geometry.dispose()); this.kab.remove(this.fr); } this.fr = new THREE.Group(); this.kab.add(this.fr);
    for (let i = 0; i < n; i++) { const c = L[Math.floor(i * L.length / n)], N = ladungNetz(c, this.A.klein ? "kiste" : c.h > 1.4 && c.w > 1.8 && i % 3 !== 1 ? "alu" : "netz", i), g = N.geo("m"), m = new THREE.Mesh(g, this.K.m); m.position.set(c.x, this.A.yF + (this.A.klein ? 0 : 0.06), c.z); this.fr.add(m); }
  }
  /* Servicewagen und Kabinenpersonal */
  wagen() { if (!this.wg) { const g = wagenNetz().geo("m"); this.wg = new THREE.Mesh(g, this.K.m); this.wg.visible = false; this.kab.add(this.wg); this.weg.push(g); } return this.wg; }
  person(look, bereich, h) { const m = figure(look), mat = (bereich === "cock" ? this.C : this.K).m; m.group.traverse((q) => { if (q.isMesh) { q.material.dispose(); q.material = mat; q.frustumCulled = false; if (h) haut(q.geometry, h); } }); this.scene.add(m.group); if (bereich !== "cock") this.leute.push(m.group); return m; }
  personWeg(m) { const i = this.leute.indexOf(m.group); if (i >= 0) this.leute.splice(i, 1); m.group.traverse((q) => { if (q.geometry) q.geometry.dispose(); }); m.group.removeFromParent(); }
  tuer(t) { this.tueren.forEach((T) => { const s = tuerStand(T.D, t || 0); tuerStellen(T.node, T.D, s[0], s[1], T.sx); }); }
  /* Licht: tag 0–1, sonne = Richtung im Flugzeug, kab/cock = 0 aus, 1 an, 2 rot gedimmt. Mit Schatten (v0.64.1) dazu: stufe low/mid/high, sf = Farbe × Stärke der Sonne, himmel = Farbe des Himmels, raum = 0–1 (Hangar dunkler) */
  licht(o) {
    const S = Object.assign(this.stand, o), tag = S.tag, far = (h, lamp, f) => (lamp === 1 ? [h + f[0], h + f[1], h + f[2]] : lamp === 2 ? [h + 0.42, h + 0.035, h + 0.02] : [h, h, h]), kl = (c) => c.map((v) => Math.min(1.12, v)), T = S.tint || [1, 1, 1], st = (m, c) => m.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
    this.L.setze(S.stufe && S.sonne && S.sf ? { stufe: S.stufe, dir: S.sonne, farbe: S.sf } : null); if (this.L.an) { this.sonnig(S, tag, far, kl, T, st); return; }
    const hk = 0.012 + tag * (this.A.art === "fracht" || this.A.mil ? 0.2 : 0.46), hc = 0.012 + tag * 0.72, nacht = 1 - tag, k = kl(far(hk, 0, [0, 0, 0])), c = kl(far(hc, S.cock, [0.32, 0.31, 0.29])); st(this.K.m, k.map((v, i) => v * T[i])); st(this.C.m, c.map((v, i) => v * T[i]));
    this.lampen(S, tag, st);
    if (S.sonne) { const s = S.sonne; this.dir.position.set(s[0], Math.max(0.25, s[1]), s[2]); this.dir.intensity = Math.PI * (0.2 + 0.24 * tag); this.hemi.intensity = Math.PI * (0.98 - 0.14 * tag); }
  }
  /* v0.74: Die Lampen leuchten wirklich in den Raum (innenlicht.js: laLicht): oben hell, zum Boden hin dunkler. lam = Anteil gegen das Tageslicht */
  lampen(S, tag, st, lam) {
    const Mo = MODI[S.kab] || MODI[1], dim = S.dim == null ? 1 : S.dim, e = Mo.k * dim, H = this.L.HK, p = 1.55 * this.L.laK * e * (lam == null ? 1 - 0.5 * tag : lam), nacht = clamp((0.5 - tag) / 0.3, 0, 1), bo = nacht * (1 - 0.62 * Math.min(1, e)), aus = 0.1 + 0.3 * tag, hell = S.kab ? 0.4 + 0.6 * Math.sqrt(dim) : 0;
    H.uLaD.value.fromArray(Mo.d).multiplyScalar(p); H.uLaS.value.fromArray(Mo.s).multiplyScalar(p * 0.62); H.uLaB.value.set(0.36, 0.95, 0.55).multiplyScalar(0.5 * bo); st(this.K.bl, [0.2 + 0.1 * tag + 0.5 * bo, 0.24 + 0.12 * tag + 0.9 * bo, 0.2 + 0.1 * tag + 0.62 * bo]);
    st(this.K.l, Mo.d.map((v) => Math.max(aus, v * hell))); st(this.K.l2, Mo.s.map((v) => Math.max(aus * 0.9, v * hell))); const cl = S.cock === 1 ? 1 : S.cock === 2 ? 0.5 : 0.35; st(this.C.l, [cl, cl, cl]); st(this.C.w, S.cock === 2 ? [0.9, 0.35, 0.25] : [1, 1, 1]); st(this.K.gurt, S.gurt ? [1, 0.78, 0.35] : [0.07, 0.07, 0.07]);
  }
  /* Tageslicht kommt durch die Fenster und von der Sonne, die Lampen zählen am Tag nur halb */
  sonnig(S, tag, far, kl, T, st) {
    const L = this.L, t = tag * (S.raum == null ? 1 : S.raum), lam = 1 - 0.5 * t, f = (q, v) => q.map((x) => x * lam * v), H = S.himmel || [1, 1, 1], R = S.sonne, sf = S.sf, b = 0.05 * Math.max(0, R[2]) + 0.07 * Math.abs(R[0]) + 0.02, mi = L.fen;
    st(this.K.m, kl(far(0.012 + t * (0.05 + 0.13 * mi), 0, [0, 0, 0])).map((v, i) => v * T[i])); st(this.C.m, kl(far(0.012 + t * 0.14, S.cock, f([0.32, 0.31, 0.29], 0.8))).map((v, i) => v * T[i]));
    L.HK.uHiF.value.fromArray(H).multiplyScalar(t * 1.0 * mi); L.HC.uHiF.value.fromArray(H).multiplyScalar(t * 0.95); L.HK.uHiB.value.fromArray(sf).multiplyScalar(b * mi); L.HC.uHiB.value.fromArray(sf).multiplyScalar(b * 1.3); this.lampen(S, tag, st, lam);
    this.dir.position.set(0.25, 1, -0.45); this.dir.intensity = Math.PI * 0.14; this.hemi.intensity = Math.PI * 0.95;
  }
  /* ungefähre Helligkeit in der Kabine (für selbst gemalte Flächen wie den Servicewagen) */
  helligkeit() { const S = this.stand, Mo = MODI[S.kab] || MODI[1], e = Mo.k * (S.dim == null ? 1 : S.dim), h = 0.08 + 0.55 * S.tag; return Mo.d.map((v) => Math.min(0.95, h * (1 - 0.5 * e) + v * e * 0.85)); }
  zeichnen(r, breite, hoehe) { const c = this.cam, a = breite / hoehe; if (Math.abs(c.aspect - a) > 1e-4) { c.aspect = a; } c.updateProjectionMatrix(); this.L.karte(r, c, [this.sitzM, this.fr, this.wg].concat(this.paxM || [], this.leute)); const alt = r.autoClear; r.autoClear = false; r.clearDepth(); r.render(this.scene, c); r.autoClear = alt; }
  dispose() { this.L.dispose(); this.cock.dispose(); this.weg.forEach((g) => g.dispose()); if (this.fr) this.fr.children.forEach((m) => m.geometry.dispose()); this.scene.traverse((o) => { if (o.geometry && !(PAXG && PAXG.indexOf(o.geometry) >= 0)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); [this.K, this.C].forEach((S) => Object.values(S).forEach((m) => m.dispose())); }
}
export { armZu };
