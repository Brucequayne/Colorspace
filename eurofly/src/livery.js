// ===== livery.js · Eigene Lackierungen: Daten, Zeichnen, aufs Flugzeug bringen (seit Euro Flight Simulator v0.64) =====
// Livery = { id, n: Name, typ: Flugzeug, auf dem sie gemalt wurde, f: { r, l, t, w } Grundfarben (Rumpf, Leitwerk, Triebwerke, Flügel), o: [Objekte], inn: { … } Farben innen }
// Objekte liegen in der Seitenansicht: x = 0 (Nase) … 1 (Heck), y = 0 (oben) … Höhe / Länge. s = 0 beide Seiten, 1 nur links, 2 nur rechts. a = Deckkraft.
//   { k: "s", p: [x, y, …], w, c, er } Pinselstrich (er = Radierer) · { k: "r" | "e" | "d" | "t" | "p" | "b", x, y, w, h, r, c } Rechteck, Ellipse, Dreieck, Stern, schräger Streifen, Bogen (Mitte, Größe, Drehung) · { k: "x", x, y, h, r, c, t, f } Text
// Aufs Flugzeug kommt das Bild als Projektion von der Seite. Die rechte Seite zeigt dasselbe gespiegelt, Text bleibt lesbar. Dunkle und blanke Flächen (Scheiben, Rahmen, Triebwerkslippe) bleiben, wie sie sind.
import * as THREE from "three";
import { L2, clamp } from "ef/core.js";
import { FARB_KEYS } from "ef/innenbau.js";

export const LIV_TEILE = [["r", L2("Rumpf", "Fuselage")], ["l", L2("Leitwerk", "Tail")], ["t", L2("Triebwerke", "Engines")], ["w", L2("Flügel", "Wings")]];
export const FORMEN_L = [["r", L2("Rechteck", "Rectangle")], ["p", L2("Schräger Streifen", "Slanted stripe")], ["e", L2("Ellipse", "Ellipse")], ["d", L2("Dreieck", "Triangle")], ["t", L2("Stern", "Star")], ["b", L2("Bogen", "Swoosh")]];
export const SCHRIFT = [["800", "system-ui,'Segoe UI',Roboto,sans-serif"], ["italic 800", "system-ui,'Segoe UI',Roboto,sans-serif"], ["700", "Georgia,'Times New Roman',serif"], ["400", "Impact,'Arial Narrow',sans-serif"]];
const HEX = /^#[0-9a-f]{6}$/i, z4 = (v) => Math.round(v * 1e4) / 1e4, KN = { r: 1, e: 1, d: 1, t: 1, p: 1, b: 1 };
export const MAX_O = 400;
export const neueLivery = (n, typ) => ({ id: "l" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), n: n, typ: typ || "", f: {}, o: [], inn: {} });
/* fremde oder alte Daten säubern (Spielstand, Mitspieler) */
export function pruefen(L) {
  if (!L || typeof L !== "object") return null; const num = (v, a, b, d) => (isFinite(+v) ? clamp(+v, a, b) : d), R = { id: String(L.id || "l0").slice(0, 24), n: String(L.n || "?").slice(0, 32), typ: String(L.typ || "").slice(0, 40), f: {}, o: [], inn: {} };
  LIV_TEILE.forEach((q) => { const c = L.f && L.f[q[0]]; if (HEX.test(c || "")) R.f[q[0]] = c; }); FARB_KEYS.forEach((k) => { const c = L.inn && L.inn[k]; if (HEX.test(c || "")) R.inn[k] = c; });
  (Array.isArray(L.o) ? L.o : []).slice(0, MAX_O).forEach((o) => { if (!o) return; const c = HEX.test(o.c || "") ? o.c : "#FFFFFF", s = o.s === 1 || o.s === 2 ? o.s : 0, a = num(o.a, 0.05, 1, 1), B = { k: o.k, c: c, s: s, a: a }; if (o.k === "s" && Array.isArray(o.p)) { B.p = o.p.slice(0, 4000).map((v) => z4(num(v, -0.5, 1.5, 0))); if (B.p.length % 2) B.p.pop(); B.w = num(o.w, 0.0005, 0.3, 0.01); if (o.er) B.er = 1; if (B.p.length > 1) R.o.push(B); } else if (KN[o.k]) { ["x", "y"].forEach((q) => { B[q] = z4(num(o[q], -1, 2, 0.5)); }); ["w", "h"].forEach((q) => { B[q] = z4(num(o[q], 0.001, 3, 0.1)); }); B.r = Math.round(num(o.r, -360, 360, 0) * 10) / 10; R.o.push(B); } else if (o.k === "x") { B.x = z4(num(o.x, -1, 2, 0.5)); B.y = z4(num(o.y, -1, 2, 0.1)); B.h = z4(num(o.h, 0.003, 1, 0.05)); B.r = Math.round(num(o.r, -360, 360, 0) * 10) / 10; B.t = String(o.t || "").slice(0, 40); B.f = clamp(o.f | 0, 0, SCHRIFT.length - 1); if (B.t) R.o.push(B); } });
  return R;
}
/* Ausschnitt der Seitenansicht (m): z1 = Nase, y1 = oben, len = Länge, hoch = Höhe */
export function kasten(M) { const B = [M.body, M.vtail, M.htail].filter((b) => b && isFinite(b.z0)), z1 = Math.max(...B.map((b) => b.z1)), z0 = Math.min(...B.map((b) => b.z0)), y1 = Math.max(M.body.y1, M.vtail.y1), y0 = Math.min(M.body.y0, M.engY0 == null ? 1e9 : M.engY0); return { z0: z0, z1: z1, y0: y0, y1: y1, len: z1 - z0, hoch: y1 - y0 }; }

/* ---------- Zeichnen ---------- */
const MESS = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
export const schrift = (o, px) => SCHRIFT[o.f || 0][0] + " " + px + "px " + SCHRIFT[o.f || 0][1];
export function textBreite(o) { MESS.font = schrift(o, 100); return MESS.measureText(o.t).width / 100 * o.h * 1.38; }
/* Größe eines Objekts um seine Mitte (für Griffe im Editor) */
export const groesse = (o) => (o.k === "x" ? [textBreite(o), o.h * 1.1] : [o.w, o.h]);
export function strichKasten(o) { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < o.p.length; i += 2) { a = Math.min(a, o.p[i]); c = Math.max(c, o.p[i]); b = Math.min(b, o.p[i + 1]); d = Math.max(d, o.p[i + 1]); } const w = o.w / 2; return [a - w, b - w, c + w, d + w]; }
/* ein Objekt; g ist so skaliert, dass 1 = Flugzeuglänge. rechts = Text für die rechte Seite spiegeln */
export function zeichneObjekt(g, o, rechts) {
  g.save(); g.globalAlpha = o.a == null ? 1 : o.a; if (o.k === "s") {
    if (o.er) g.globalCompositeOperation = "destination-out"; g.strokeStyle = g.fillStyle = o.er ? "#000" : o.c; g.lineWidth = o.w; g.lineCap = g.lineJoin = "round"; const p = o.p; g.beginPath(); if (p.length < 5) { g.arc(p[0], p[1], o.w / 2, 0, 7); g.fill(); if (p.length > 3) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); } } else { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); g.lineTo(p[p.length - 2], p[p.length - 1]); g.stroke(); } g.restore(); return;
  }
  g.translate(o.x, o.y); g.rotate((o.r || 0) * Math.PI / 180); g.fillStyle = o.c; if (o.k === "x") { if (rechts) g.scale(-1, 1); g.scale(o.h / 72.5, o.h / 72.5); g.font = schrift(o, 100); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText(o.t, 0, 35); g.restore(); return; }
  const w = o.w / 2, h = o.h / 2; g.beginPath(); if (o.k === "r") g.rect(-w, -h, w * 2, h * 2); else if (o.k === "e") g.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); else if (o.k === "d") { g.moveTo(0, -h); g.lineTo(w, h); g.lineTo(-w, h); g.closePath(); } else if (o.k === "p") { const s = Math.min(w * 0.9, h * 0.9); g.moveTo(-w + s, -h); g.lineTo(w, -h); g.lineTo(w - s, h); g.lineTo(-w, h); g.closePath(); } else if (o.k === "t") for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 0.4 : 1; g[i ? "lineTo" : "moveTo"](Math.cos(a) * w * k, Math.sin(a) * h * k); } else if (o.k === "b") { g.moveTo(-w, h); g.quadraticCurveTo(-w * 0.1, h * 0.75, w, -h); g.quadraticCurveTo(w * 0.05, h * 0.05, -w, h * 0.35); } g.closePath(); g.fill(); g.restore();
}
export function zeichneAlle(g, L, rechts, ohne) { L.o.forEach((o) => { if (o === ohne || (o.s === 1 && rechts) || (o.s === 2 && !rechts)) return; zeichneObjekt(g, o, rechts); }); }

/* ---------- Auf dem 3D-Flugzeug ---------- */
const TW = 3072, TH = 1152;   /* je Seite, beide untereinander */
const VERT = "#include <begin_vertex>\nvLivP = position + uLivO;";
const FRAG = `#include <color_fragment>
if (uLivAn > 0.5) {
  if (uLivF.a > 0.5) diffuseColor.rgb = uLivF.rgb;
  if (uLivK > 0.5) {
    vec2 lu = vec2((uLivB.x - vLivP.z) * uLivB.z, (uLivB.y - vLivP.y) * uLivB.w), ldx = dFdx(lu), ldy = dFdy(lu);
    if (lu.x > 0.0 && lu.x < 1.0 && lu.y > 0.0 && lu.y < 0.998) { vec4 lt = textureGrad(uLivT, vec2(lu.x, 1.0 - (lu.y + (vLivP.x < 0.0 ? 1.0 : 0.0)) * 0.5), vec2(ldx.x, ldx.y * 0.5), vec2(ldy.x, ldy.y * 0.5)); diffuseColor.rgb = diffuseColor.rgb * (1.0 - lt.a) + lt.rgb; }
  }
}`;
const lack = (m) => m && m.isMeshStandardMaterial && !m.transparent && m.roughness < 0.65 && m.metalness < 0.4;
export class LiveryBild {
  /* P = flugzeugAusModell(…). Muss vor dem Zerlegen (Zerstoerung) und dem ersten Bild kommen: gemeinsam benutzte Materialien werden hier eigene Kopien */
  constructor(P) {
    this.P = P; const K = this.K = kasten(P.M), s = Math.min(TW / K.len, TH / K.hoch); this.s = s; this.cv = null; this.tex = null; this.leer = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.leer.needsUpdate = true;
    this.U = { T: { value: this.leer }, B: { value: new THREE.Vector4(K.z1, K.y1, s / TW, s / TH) }, an: { value: 0 }, F: {} }; LIV_TEILE.forEach((q) => { this.U.F[q[0]] = { value: new THREE.Vector4(0, 0, 0, 0) }; }); this.mats = [];
    const N = P.netz, mesh = (o, teil, bild, off, kopie) => { if (!o || !o.isMesh) return; const M = [].concat(o.material), n = M.map((m) => { if (!lack(m)) return m; const c = kopie ? m.clone() : m; if (kopie) { delete c.userData.stPatch; delete c.userData.psPatch; this.mats.push(c); } return this.patch(c, teil, bild, off); }); o.material = Array.isArray(o.material) ? n : n[0]; }, O = [0, 0, 0];
    mesh(N.body, "r", 1, O, true); mesh(N.vtail, "l", 1, O, true); mesh(N.htail, "w", 0, O, true); mesh(N.wing, "w", 0, O, !P.flex);
    (N.parts || []).forEach((Q) => { const y = Q.pt.t, r = y === "rud" ? "l" : /^(elev|tail|flap|ail|brake|track)$/.test(y) || Q.pt.pa === "wing" ? "w" : Q.pt.pa === "vtail" ? "l" : "r"; mesh(Q.mesh, r, r === "w" ? 0 : 1, O, false); });
    (P.engs || []).forEach((e) => { mesh(e, "t", 1, e.userData.p, true); }); (P.tueren || []).forEach((T) => { const H = T.D.H; T.node.children.forEach((c) => mesh(c, "r", 1, [T.sx ? -H[0] : H[0], H[1], H[2]], true)); });
  }
  patch(m, teil, bild, off) {
    const U = this.U, prev = m.onBeforeCompile, key = m.customProgramCacheKey, o = { value: new THREE.Vector3(off[0], off[1], off[2]) }, k = { value: bild }; m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); sh.uniforms.uLivT = U.T; sh.uniforms.uLivB = U.B; sh.uniforms.uLivAn = U.an; sh.uniforms.uLivF = U.F[teil]; sh.uniforms.uLivO = o; sh.uniforms.uLivK = k; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLivP; uniform vec3 uLivO;").replace("#include <begin_vertex>", VERT); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vLivP; uniform sampler2D uLivT; uniform vec4 uLivB, uLivF; uniform float uLivAn, uLivK;").replace("#include <color_fragment>", FRAG); };
    const eigen = Object.prototype.hasOwnProperty.call(m, "customProgramCacheKey"); m.customProgramCacheKey = function () { return (eigen ? key.call(this) : "") + "|lv1"; }; m.needsUpdate = true; return m;
  }
  /* Livery zeigen, null = ab Werk */
  setze(L) {
    const U = this.U; this.L = L; U.an.value = L ? 1 : 0; if (!L) return; const c = new THREE.Color(); LIV_TEILE.forEach((q) => { const f = L.f[q[0]], v = U.F[q[0]].value; if (f) { c.set(f); v.set(c.r, c.g, c.b, 1); } else v.set(0, 0, 0, 0); }); if (!L.o.length) { U.T.value = this.leer; return; }
    if (!this.cv) { this.cv = document.createElement("canvas"); this.cv.width = TW; this.cv.height = TH * 2; const t = this.tex = new THREE.CanvasTexture(this.cv); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
    const g = this.cv.getContext("2d"), f = this.s * this.K.len; [0, 1].forEach((re) => { const b = this.halb || (this.halb = document.createElement("canvas")); if (b.width !== TW) { b.width = TW; b.height = TH; } const h = b.getContext("2d"); h.setTransform(1, 0, 0, 1, 0, 0); h.clearRect(0, 0, TW, TH); h.scale(f, f); zeichneAlle(h, L, !!re); g.clearRect(0, TH * re, TW, TH); g.drawImage(b, 0, TH * re); }); this.tex.needsUpdate = true; U.T.value = this.tex;
  }
  dispose() { this.leer.dispose(); if (this.tex) this.tex.dispose(); this.mats.forEach((m) => m.dispose()); this.cv = this.halb = null; }
}
