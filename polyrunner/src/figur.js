// ===== figur.js · Spielfigur: Modell (model/figur.bin) als SkinnedMesh auf dem Runner-Skelett, Haut, Augen, Brauen, enge Kleidung =====
// Das Modell selbst wird nie verändert. Alles Aussehen entsteht im Shader auf der Ruhe-Position der Punkte (position vor dem Skinning):
//  - Augen: die Augäpfel sind eigene Teile im Modell; Iris/Pupille/Glanz kommen aus einer Leinwand-Textur, projiziert in Blickrichtung.
//  - Brauen: zweite Leinwand, von vorne aufs Gesicht projiziert.
//  - Kleidung ist seit v0.17 kein Shader mehr, sondern echte Stoffnetze (kleidung.js, Kleidungs-Editor).
// Animation: Die Knochen haben dieselben Namen wie im Runner (runner.js). In Ruhe (alle Drehungen 0) hängen Arme und Beine gerade nach unten,
// das Modell steht in A-Pose → follow(runner) kopiert einfach die lokalen Drehungen, die Beckenhöhe wird mit der Körpergröße skaliert.
import * as THREE from "three";
import { PRU, store, KEYS } from "pru/core.js";
import { RIG_DEFAULT, cloneRig, sameRig, rigData } from "pru/rig.js";
import { BONES, HIP_H } from "pru/runner.js";
import { Hair, cloneHair } from "pru/haare.js";
import { Cloth, cloneDesign, BASE_BOTTOM } from "pru/kleidung.js";

export const LOOK_DEFAULT = {
  v: 1,
  skin: "#F2CBAE",
  eyes: { type: "glanz", iris: "#3F7CAC", size: 1, pupil: 1, shine: true },
  brows: { type: "bogen", color: "#3B2A22", size: 1, thick: 1, y: 0, gap: 0, tilt: 0 },
  wear: { top: null, bottom: null },   // getragene Kleidungsstücke (Entwürfe aus dem Kleidungs-Editor, als Kopie); ganz neuer Look (ohne wear) trägt seit v0.20 die Badehose
  hair: { groups: [{ id: 1, len: 0.14, type: "glatt", color: "#3B2A22", thick: 1 }], roots: [] }
};
export const SKINS = ["#FBE6D6", "#F2CBAE", "#E6B38E", "#CF9670", "#A86E4C", "#7A4D33", "#4E3122"];
export const IRIS = ["#3F7CAC", "#5FC2CF", "#4E8F5A", "#7A9E7E", "#8A5A35", "#3A2A22", "#8E6C8A", "#C24A3A", "#E8C547", "#9EA1A5"];
export const BROWC = ["#1E1A18", "#3B2A22", "#6B4630", "#A0703F", "#D9B36A", "#E9E5DC", "#C24A3A", "#3F7CAC"];
export const EYE_TYPES = ["glanz", "rund", "schlitz", "stern", "ring", "raute", "leer"];
export const BROW_TYPES = ["bogen", "gerade", "duenn", "kraeftig", "wuetend", "besorgt", "kurz"];
export function cloneLook(l) {
  const d = LOOK_DEFAULT, o = l || {};
  return { v: 1, skin: o.skin || d.skin, eyes: Object.assign({}, d.eyes, o.eyes || {}), brows: Object.assign({}, d.brows, o.brows || {}), wear: o.wear ? { top: o.wear.top ? cloneDesign(o.wear.top) : null, bottom: o.wear.bottom ? cloneDesign(o.wear.bottom) : null } : { top: null, bottom: cloneDesign(BASE_BOTTOM) }, hair: cloneHair(o.hair || d.hair) };
}

// ---------- Modelldatei laden (einmal, dann zwischengespeichert) ----------
let DATA = null, LOADING = null, BASE = null;
// Rig (seit v0.21): ohne eigenes Rig gelten die Gewichte aus figur.bin, sonst werden sie im Browser neu berechnet (rig.js)
function withRig(rig) { const r = cloneRig(rig); DATA = sameRig(r, RIG_DEFAULT) ? Object.assign({}, BASE, { rig: cloneRig(RIG_DEFAULT), base: BASE }) : rigData(BASE, r); return DATA; }
export function setRig(rig) { if (!BASE) return null; return withRig(rig); }
// Gewichte wurden im Rig-Reiter gemalt (seit v0.27): beim nächsten Laden (Testlauf, Animations-Editor) neu aus dem gespeicherten Rig rechnen
export function rigDirty() { DATA = null; }
export function loadFigur() {
  if (DATA) return Promise.resolve(DATA);
  if (BASE) return Promise.resolve(withRig(store.get(KEYS.rig, null)));
  if (LOADING) return LOADING;
  LOADING = fetch("./polyrunner/model/figur.bin" + (PRU.stamp ? "?v=" + PRU.stamp : "")).then((r) => { if (!r.ok) throw new Error("figur.bin " + r.status); return r.arrayBuffer(); }).then((buf) => {
    const dv = new DataView(buf), hl = dv.getUint32(4, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
    let o = 8 + hl; const n = head.n, T = head.tris;
    const q = new Uint16Array(buf, o, n * 3); o += n * 6;
    const idx = new Uint16Array(buf, o, T * 3); o += T * 6; o = (o + 3) & ~3;
    const si = new Uint8Array(buf, o, n * 4); o += n * 4;
    const sw = new Uint8Array(buf, o, n * 4); o += n * 4;
    const part = new Uint8Array(buf, o, n);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = head.min[k] + q[i * 3 + k] / 65535 * (head.max[k] - head.min[k]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
    g.computeVertexNormals();
    // Knochen-Reihenfolge der Datei → Reihenfolge von BONES (runner.js)
    const map = head.bones.map((b) => BONES.findIndex((x) => x[0] === b));
    const si2 = new Uint16Array(n * 4); for (let i = 0; i < n * 4; i++) si2[i] = map[si[i]];
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si2, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(new Float32Array(Array.from(sw, (v) => v / 255)), 4));
    g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(part), 1));
    g.computeBoundingSphere();
    BASE = { head: head, geo: g };
    return withRig(store.get(KEYS.rig, null));
  });
  LOADING.catch(() => { LOADING = null; });
  return LOADING;
}

// ---------- Augen-Textur: Lederhaut, Iris, Pupille, Glanz (Koordinaten: -1…1 in Augapfel-Radien, Mitte = Blickachse) ----------
function eyeCanvas(E) {
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d"), P = (u) => (u * 0.5 + 0.5) * S;   // -1…1 → Pixel
  x.fillStyle = "#F6F4EF"; x.fillRect(0, 0, S, S);
  // Schatten des Oberlids (Anime: oben grau-bläulich)
  let g = x.createLinearGradient(0, P(-0.62), 0, P(-0.1)); g.addColorStop(0, "rgba(120,128,150,0.85)"); g.addColorStop(1, "rgba(120,128,150,0)"); x.fillStyle = g; x.fillRect(0, 0, S, S);
  const sz = E.size || 1, rx = 0.36 * sz, ry = 0.5 * sz, col = new THREE.Color(E.iris || "#3F7CAC");
  const dk = col.clone().multiplyScalar(0.55), lt = col.clone().lerp(new THREE.Color("#FFFFFF"), 0.35), mid = col.clone();
  const cs = (c3, a) => "rgba(" + Math.round(c3.r * 255) + "," + Math.round(c3.g * 255) + "," + Math.round(c3.b * 255) + "," + (a == null ? 1 : a) + ")";
  x.save(); x.translate(P(0), P(0)); x.scale(rx * S / 2, ry * S / 2);   // Einheitskreis = Iris
  if (E.type !== "leer" || true) {
    g = x.createLinearGradient(0, -1, 0, 1); g.addColorStop(0, cs(dk)); g.addColorStop(0.45, cs(mid)); g.addColorStop(1, cs(lt));
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill();
    // feiner Rand und leichte Strahlen
    x.lineWidth = 0.09; x.strokeStyle = cs(dk.clone().multiplyScalar(0.7)); x.stroke();
    x.globalAlpha = 0.18; x.strokeStyle = cs(lt); x.lineWidth = 0.035;
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38); x.lineTo(Math.cos(a) * 0.86, Math.sin(a) * 0.86); x.stroke(); }
    x.globalAlpha = 1;
  }
  // Pupille
  const ps = (E.pupil || 1) * 0.42; x.fillStyle = cs(dk.clone().multiplyScalar(0.25)); x.strokeStyle = x.fillStyle;
  x.beginPath();
  if (E.type === "rund" || E.type === "glanz") x.ellipse(0, 0.04, ps, ps * 1.05, 0, 0, Math.PI * 2);
  else if (E.type === "schlitz") x.ellipse(0, 0, ps * 0.26, ps * 1.7, 0, 0, Math.PI * 2);
  else if (E.type === "stern") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 0.45 : 1.15) * ps; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); }
  else if (E.type === "raute") { x.moveTo(0, -ps * 1.25); x.lineTo(ps * 0.75, 0); x.lineTo(0, ps * 1.25); x.lineTo(-ps * 0.75, 0); x.closePath(); }
  else if (E.type === "ring") { x.ellipse(0, 0, ps * 1.05, ps * 1.1, 0, 0, Math.PI * 2); x.ellipse(0, 0, ps * 0.6, ps * 0.66, 0, 0, Math.PI * 2, true); }
  if (E.type !== "leer") x.fill("evenodd");
  // Glanzpunkte (oben links groß, unten rechts klein)
  if (E.shine !== false) {
    x.fillStyle = "rgba(255,255,255,0.95)";
    x.beginPath(); x.ellipse(-0.36, -0.42, 0.26, 0.21, -0.4, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(0.38, 0.4, 0.11, 0.09, 0, 0, Math.PI * 2); x.fill();
    if (E.type === "glanz") { x.fillStyle = "rgba(255,255,255,0.35)"; x.beginPath(); x.ellipse(0, 0.62, 0.55, 0.16, 0, 0, Math.PI * 2); x.fill(); }
  }
  x.restore();
  return c;
}

// ---------- Brauen-Textur: Gesicht von vorne, Ausschnitt FACE (x links→rechts in Figur-Koordinaten, y oben) ----------
const FACE = { x0: -0.1, x1: 0.1, y0: 1.2, y1: 1.34 };
// Mittellinie (u von innen 0 nach außen 1, v hoch, in Metern) und Dicke je Brauen-Art
const BROWS = {
  bogen: { pts: [[0, 0], [0.4, 0.006], [0.75, 0.0055], [1, 0.0005]], th: [0.0042, 0.0036, 0.0022, 0.0009] },
  gerade: { pts: [[0, 0], [0.5, 0.001], [1, 0.0005]], th: [0.0036, 0.0034, 0.002] },
  duenn: { pts: [[0, 0], [0.45, 0.0065], [1, 0.001]], th: [0.0018, 0.0016, 0.0007] },
  kraeftig: { pts: [[0, 0], [0.45, 0.004], [1, 0.001]], th: [0.0066, 0.0058, 0.0032] },
  wuetend: { pts: [[0, -0.003], [0.5, 0.002], [1, 0.0045]], th: [0.0048, 0.004, 0.0018] },
  besorgt: { pts: [[0, 0.0055], [0.45, 0.003], [1, -0.002]], th: [0.0036, 0.003, 0.0014] },
  kurz: { pts: [[0.12, 0], [0.42, 0.0012]], th: [0.0062, 0.0062], round: true }
};
function browCanvas(B) {
  const W = 512, H = Math.round(W * (FACE.y1 - FACE.y0) / (FACE.x1 - FACE.x0)), c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), sx = W / (FACE.x1 - FACE.x0), px = (X) => (X - FACE.x0) * sx, py = (Y) => (FACE.y1 - Y) * sx;
  const D = BROWS[B.type] || BROWS.bogen, len = 0.046 * (B.size || 1), th = B.thick || 1, tilt = (B.tilt || 0) * Math.PI / 180;
  x.fillStyle = B.color || "#3B2A22";
  [1, -1].forEach((side) => {
    // Brauenansatz innen, Höhe über dem Auge
    const x0 = side * (0.019 + (B.gap || 0) * 0.001), y0 = 1.2905 + (B.y || 0) * 0.001;
    const pts = D.pts.map(([u, v]) => { const a = tilt; const lx = u * len, ly = v * (B.size || 1); return [x0 + side * (lx * Math.cos(a) - ly * Math.sin(a)), y0 + lx * Math.sin(a) + ly * Math.cos(a)]; });
    // fein abtasten: Catmull-Rom über die Stützpunkte
    const N = 40, cl = [];
    for (let i = 0; i <= N; i++) {
      const tt = i / N * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(tt)), f = tt - k;
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
      const cr = (a, b, c2, d) => 0.5 * (2 * b + (-a + c2) * f + (2 * a - 5 * b + 4 * c2 - d) * f * f + (-a + 3 * b - 3 * c2 + d) * f * f * f);
      const tk = tt / (pts.length - 1) * (D.th.length - 1), j = Math.min(D.th.length - 2, Math.floor(tk)), h = D.th[j] + (D.th[j + 1] - D.th[j]) * (tk - j);
      cl.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), h * th]);
    }
    const up = [], dn = [];
    cl.forEach((p, i) => { const q = cl[Math.min(cl.length - 1, i + 1)], r = cl[Math.max(0, i - 1)]; let tx = q[0] - r[0], ty = q[1] - r[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const nx = -ty * side, ny = tx * side; up.push([p[0] + nx * p[2] * 0.55, p[1] + Math.abs(ny) * p[2] * 0.55]); dn.push([p[0] - nx * p[2] * 0.45, p[1] - Math.abs(ny) * p[2] * 0.45]); });
    x.beginPath(); up.forEach((p, i) => (i ? x.lineTo(px(p[0]), py(p[1])) : x.moveTo(px(p[0]), py(p[1])))); dn.reverse().forEach((p) => x.lineTo(px(p[0]), py(p[1]))); x.closePath();
    if (D.round) { x.lineJoin = "round"; x.lineWidth = cl[0][2] * sx * 0.9; x.strokeStyle = x.fillStyle; x.stroke(); }
    x.fill();
  });
  return c;
}

// ---------- Material: Haut + Kleidung + Brauen, Augen, Zähne/Zunge in einem Shader ----------
function makeMaterial(head) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 });
  const eL = head.eyes.L, eR = head.eyes.R;
  const axes = (e) => {   // Blickachse durch die Mitte der Lidöffnung
    const c = new THREE.Vector3().fromArray(e.c), dx = e.open[0] - e.c[0], dy = e.open[1] - e.c[1];
    const g = new THREE.Vector3(dx, dy, Math.sqrt(Math.max(1e-6, e.r * e.r - dx * dx - dy * dy))).normalize();
    const r = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), g).normalize(), u = new THREE.Vector3().crossVectors(g, r);
    return { c: c, g: g, r: r, u: u, rad: e.r };
  };
  const A = axes(eL), B = axes(eR);
  const U = m.userData.U = {
    uSkin: { value: new THREE.Color() }, uEye: { value: null }, uBrow: { value: null },
    uEcL: { value: A.c }, uErL: { value: A.r }, uEuL: { value: A.u }, uEgL: { value: A.g },
    uEcR: { value: B.c }, uErR: { value: B.r }, uEuR: { value: B.u }, uEgR: { value: B.g }, uErad: { value: A.rad },
    uFace: { value: new THREE.Vector4(FACE.x0, FACE.y0, FACE.x1 - FACE.x0, FACE.y1 - FACE.y0) },
    uWB: { value: -1 }, uWB2: { value: -1 },   // Rig-Editor: Gewichte dieses Knochens zeigen (Index in BONES), -1 = aus
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = "attribute float aPart;\nattribute vec4 aHair;\nvarying vec3 vRP;\nvarying vec3 vRN;\nvarying float vPart;\nvarying vec4 vHair;\nuniform float uWB;\nuniform float uWB2;\nvarying float vW;\n" +
      sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRP = position; vRN = normal; vPart = aPart; vHair = aHair;\n vW = 0.0;\n#ifdef USE_SKINNING\n if (uWB >= 0.0) { vec4 m = vec4(lessThan(abs(skinIndex - uWB), vec4(0.5))) + vec4(lessThan(abs(skinIndex - uWB2), vec4(0.5))); vW = dot(min(m, vec4(1.0)), skinWeight); }\n#endif");
    sh.fragmentShader = "varying vec3 vRP;\nvarying vec3 vRN;\nvarying float vPart;\nvarying vec4 vHair;\nuniform vec3 uSkin;\nuniform sampler2D uEye;\nuniform sampler2D uBrow;\n" +
      "uniform vec3 uEcL, uErL, uEuL, uEgL, uEcR, uErR, uEuR, uEgR;\nuniform float uErad;\nuniform vec4 uFace;\nuniform float uWB;\nvarying float vW;\n" +
      "float pruRough = -1.0;\n" +
      sh.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n" +
          " if (vPart > 1.5 && vPart < 3.5) {\n" +
          "   bool L = vPart < 2.5; vec3 c = L ? uEcL : uEcR; vec3 dd = normalize(vRP - c);\n" +
          "   vec2 e = vec2(dot(dd, L ? uErL : uErR), dot(dd, L ? uEuL : uEuR));\n" +
          "   vec3 ec = texture2D(uEye, vec2(e.x * 0.5 + 0.5, e.y * 0.5 + 0.5)).rgb;\n" +
          "   diffuseColor.rgb = dot(dd, L ? uEgL : uEgR) > 0.0 ? ec : vec3(0.9); pruRough = 0.18;\n" +
          " } else if (vPart > 3.5) { diffuseColor.rgb = vPart < 4.5 ? vec3(0.86, 0.84, 0.8) : vec3(0.45, 0.14, 0.16); pruRough = 0.4; }\n" +
          " else {\n" +
          "   vec3 sk = uSkin;\n" +
          "   vec2 fu = (vRP.xy - uFace.xy) / uFace.zw;\n" +
          "   if (fu.x > 0.0 && fu.x < 1.0 && fu.y > 0.0 && fu.y < 1.0 && vRN.z > 0.2 && vRP.z > 0.0) { vec4 br = texture2D(uBrow, fu); sk = mix(sk, br.rgb, br.a * smoothstep(0.2, 0.45, vRN.z)); }\n" +
          "   diffuseColor.rgb = mix(sk, vHair.rgb, vHair.a);\n" +
          " }\n" +
          " if (uWB >= 0.0) { vec3 hc = vW < 0.5 ? mix(vec3(0.15, 0.3, 0.85), vec3(0.2, 0.85, 0.35), vW * 2.0) : mix(vec3(0.2, 0.85, 0.35), vec3(0.95, 0.25, 0.12), vW * 2.0 - 2.0 * 0.5); diffuseColor.rgb = vW > 0.003 ? hc : vec3(0.42); pruRough = 0.9; }")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n if (pruRough >= 0.0) roughnessFactor = pruRough;");
  };
  m.customProgramCacheKey = () => "pru-figur";
  return m;
}

// ---------- Figur ----------
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), DN = new THREE.Vector3(0, -1, 0);
export class Figur {
  constructor(scene, data, look) {
    const H = data.head, J = H.joints;
    this.scene = scene; this.data = data;
    this.root = new THREE.Group(); this.root.name = "figur";
    this.pivot = new THREE.Group(); this.pivot.position.y = J.Hips[1]; this.root.add(this.pivot);
    this.k = J.Hips[1] / HIP_H;   // Größenverhältnis zum Runner (Beckenhöhe)
    // Knochen: Weltposition = Gelenk, Weltdrehung so, dass die Ruherichtung (-Y) aufs nächste Gelenk zeigt (Arme/Beine), sonst 0
    const next = { LeftUpperArm: "LeftLowerArm", LeftLowerArm: "LeftHand", RightUpperArm: "RightLowerArm", RightLowerArm: "RightHand",
      LeftUpperLeg: "LeftLowerLeg", LeftLowerLeg: "LeftFoot", RightUpperLeg: "RightLowerLeg", RightLowerLeg: "RightFoot" };
    this.b = {}; const wq = {}, wp = {};
    BONES.forEach(([n, p]) => {
      const bone = new THREE.Bone(); bone.name = n; this.b[n] = bone;
      const P = new THREE.Vector3().fromArray(J[n]); wp[n] = P;
      const Q = new THREE.Quaternion();
      if (next[n]) Q.setFromUnitVectors(DN, new THREE.Vector3().fromArray(J[next[n]]).sub(P).normalize());
      else if (/Hand/.test(n)) Q.copy(wq[p]);
      wq[n] = Q;
      const pq = p ? wq[p] : new THREE.Quaternion(), pp = p ? wp[p] : new THREE.Vector3(0, J.Hips[1], 0), iq = pq.clone().invert();
      bone.position.copy(P.clone().sub(pp).applyQuaternion(iq));
      bone.quaternion.copy(iq.multiply(Q));
      (p ? this.b[p] : this.pivot).add(bone);
    });
    this.mat = makeMaterial(H);
    const geo = data.geo.clone(); geo.setAttribute("aHair", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4));   // Kopfhaut-Tönung unter den Haaren
    this.mesh = new THREE.SkinnedMesh(geo, this.mat);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(BONES.map(([n]) => this.b[n]));
    this.mesh.bind(this.skeleton);
    this.bindQ = {}; for (const n in this.b) this.bindQ[n] = this.b[n].quaternion.clone(); this.hipY = J.Hips[1];
    this.rest();
    scene.add(this.root);
    this.hair = new Hair(this); this.cloth = { top: null, bottom: null };
    this.look = null; this.setLook(look);
  }
  // Ruhe wie der Runner: alle Drehungen 0 → Arme und Beine gerade nach unten
  rest() { for (const n in this.b) this.b[n].quaternion.identity(); this.pivot.position.set(0, HIP_H * this.k, 0); this.pivot.rotation.set(0, 0, 0); }
  // Bind-Pose (A-Pose, wie das Modell gebaut ist) – für den Punkt-Editor
  bindPose() { this.root.position.set(0, 0, 0); this.root.quaternion.identity(); this.pivot.position.set(0, this.hipY, 0); this.pivot.quaternion.identity(); for (const n in this.b) this.b[n].quaternion.copy(this.bindQ[n]); }
  setLook(look) {
    const L = this.look = cloneLook(look), U = this.mat.userData.U;
    U.uSkin.value.set(L.skin);
    const tx = (cv, old) => { if (old) old.dispose(); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
    const ke = JSON.stringify(L.eyes), kb = JSON.stringify(L.brows);   // Leinwände nur neu zeichnen, wenn sich etwas geändert hat
    if (ke !== this.ke) { this.ke = ke; U.uEye.value = tx(eyeCanvas(L.eyes), U.uEye.value); }
    if (kb !== this.kb) { this.kb = kb; U.uBrow.value = tx(browCanvas(L.brows), U.uBrow.value); }
    this.hair.setData(L.hair);
    // Kleidung: echte Stoffnetze aus dem Kleidungs-Editor (kleidung.js)
    ["top", "bottom"].forEach((slot) => {
      const d = L.wear[slot], cur = this.cloth[slot];
      if (!d) { if (cur) { cur.dispose(); this.cloth[slot] = null; } return; }
      if (cur) cur.setDesign(d); else this.cloth[slot] = new Cloth(this, d);
    });
    // Lagen: Oberteil über der Hose
    if (this.cloth.top) { const b = L.wear.bottom; this.cloth.top.setLayer(b ? (b.thick + L.wear.top.thick) / 1000 + 0.006 + (b.waist ? b.waist.ease : 0) : 0, b && b.waist ? b.waist.y + 0.05 : 0.84); }
  }
  // Haare und Stoff simulieren (nach follow), wind = Luftstrom in m/s
  simulate(dt, wind) {
    this.hair.update(dt, wind);
    if (this.cloth.bottom) this.cloth.bottom.update(dt, wind);
    if (this.cloth.top) this.cloth.top.update(dt, wind);
  }
  // Pose vom (unsichtbaren) Runner übernehmen: lokale Drehungen 1:1, Becken skaliert
  follow(r, ws) {
    if (r.setBody && r.body !== this.runnerBody()) r.setBody(this.runnerBody());   // Runner rechnet mit den Maßen dieser Figur (ab dem nächsten Bild)
    for (const n in this.b) this.b[n].quaternion.copy(r.b[n].quaternion);
    // Arme etwas weiter vom Körper (breitere Hüfte als beim Runner), sonst streifen die Hände die Oberschenkel
    const sp = (this.data.rig ? this.data.rig.spread : 0.12) * (1 - clamp01(r.ikW || 0));   // nicht, solange die Hände per IK greifen (sonst rutschen sie vom Griff)
    this.b.LeftUpperArm.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 0, 1), sp));
    this.b.RightUpperArm.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 0, 1), -sp));
    this.pivot.position.copy(r.pivot.position).multiplyScalar(this.k);
    this.pivot.quaternion.copy(r.pivot.quaternion);
    this.root.position.copy(r.root.position).multiplyScalar(ws || 1); this.root.quaternion.copy(r.root.quaternion);
  }
  // Maße für den Runner (seit v0.27): Knochen-Abstände dieser Figur in Runner-Einheiten (÷ k), dazu die IK-Längen.
  // Der Runner rechnet damit Haltung und IK, die Figur übernimmt die Drehungen 1:1 – Hände und Füße landen so dort, wo sie sollen.
  runnerBody() {
    if (this._rb) return this._rb;
    const pos = {}, k = this.k, len = (n) => this.b[n].position.length() / k;
    for (const n in this.b) pos[n] = this.b[n].position.toArray().map((v) => v / k);
    const palm = 0.04;      // Griffpunkt etwas in der Handfläche (wie beim Dummy: 0,30 Unterarm-IK bei 0,26 Knochen)
    return (this._rb = { pos: pos, L: { thigh: len("LeftLowerLeg"), shin: len("LeftFoot"), uarm: len("LeftLowerArm"), larm: len("LeftHand") + palm, ankle: this.data.head.joints.LeftFoot[1] / k } });
  }
  setVisible(v) { this.root.visible = v; }
  // Rig-Editor: Gewichte eines Knochens einfärben (blau wenig → rot voll), Röntgen = halb durchsichtig, damit man die Gelenke sieht
  showWeights(bone) { const U = this.mat.userData.U, ix = (n) => BONES.findIndex((b) => b[0] === n); U.uWB.value = bone ? ix(bone) : -1; U.uWB2.value = bone && /Left/.test(bone) ? ix(bone.replace("Left", "Right")) : -1; }
  xray(on) { this.mat.transparent = !!on; this.mat.opacity = on ? 0.42 : 1; this.mat.depthWrite = !on; this.mat.needsUpdate = true; }
  dispose() {
    this.hair.dispose(); if (this.cloth.top) this.cloth.top.dispose(); if (this.cloth.bottom) this.cloth.bottom.dispose(); this.scene.remove(this.root); this.mesh.geometry.dispose();
    const U = this.mat.userData.U; if (U.uEye.value) U.uEye.value.dispose(); if (U.uBrow.value) U.uBrow.value.dispose(); this.mat.dispose();
  }
}
