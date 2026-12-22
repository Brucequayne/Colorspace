// ===== lod.js · LOD-Export (seit v0.21): Gebäude als wenige Planes mit gerenderten Ansichten =====
// Aus den fertigen Teilen des Editors wird ein Modell mit nur 5 Planes (vier Seiten und Oberseite, 10 Dreiecke, 1 Material, 1 Textur):
//   1. Das Modell wird mit orthografischen Kameras aus fünf Richtungen gerendert (Front, Rück, links, rechts, oben), mit gleichmäßigem Licht,
//      damit im Spiel das normale Licht nicht doppelt auf eingebackene Schatten trifft.
//   2. Die fünf Bilder liegen zusammen in EINEM Atlas (ein PNG mit Alpha, ein Zeichenaufruf).
//   3. Jede Plane sitzt an der Außenseite des Modell-Kastens, die Silhouette kommt aus dem Alpha (alphaMode MASK), so bleiben Giebel und Grundriss-Ecken sichtbar.
// Maße und Nullpunkt bleiben wie im Original, das LOD passt also genau auf das normale Modell.
import * as THREE from "three";
import { applyBrickShader } from "ac/procedural.js";
import { png } from "ac/terrain/engine.js";

const GLAS_DUNKEL = [34, 42, 52];   /* Innenraum hinter Glas, wenn nichts dahinter modelliert ist */
const PAD = 3;                      /* Rand um jede Ansicht im Atlas (Pixel), gegen Durchbluten beim Verkleinern */

/* Kasten um alle Teile */
export function kasten(parts) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  parts.forEach((p) => { const a = p.mesh.pos; for (let k = 0; k < a.length; k += 3) for (let j = 0; j < 3; j++) { const v = a[k + j]; if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; } });
  return { mn: mn, mx: mx };
}

/* Wo die Planes sitzen: nicht am äußersten Rand (Feuerleiter, Balkon, Gesims würden Lücken an den Ecken reißen), sondern dort, wo die große Fläche der Wand liegt.
   Je Richtung werden die nach außen zeigenden Dreiecke von außen nach innen aufsummiert, bis 8 % ihrer Fläche erreicht sind (Dach: bis 20 % des Grundrisses, sonst 3 %). */
function wandLagen(parts, B) {
  const D = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]], L = D.map(() => []), W = B.mx[0] - B.mn[0], Dp = B.mx[2] - B.mn[2];
  parts.forEach((p) => {
    const P = p.mesh.pos, I = p.mesh.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; const ar = l / 2; nx /= l; ny /= l; nz /= l;
      const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      D.forEach((d, k) => { const dt = nx * d[0] + ny * d[1] + nz * d[2]; if (dt > (k === 4 ? 0.9 : 0.8)) L[k].push([d[0] * cx + d[1] * cy + d[2] * cz, ar]); });
    }
  });
  const lage = (list, anteil, dflt) => { if (!list.length) return dflt; list.sort((x, y) => y[0] - x[0]); const tot = list.reduce((s, q) => s + q[1], 0); let acc = 0; for (const q of list) { acc += q[1]; if (acc >= anteil * tot) return q[0]; } return list[list.length - 1][0]; };
  const hor = (k, dflt) => lage(L[k], 0.08, dflt), flach = L[4].reduce((s, q) => s + q[1], 0);
  /* Flachdach, wenn von oben gezählt 20 % des Grundrisses als waagrechte Fläche im oberen Viertel der Höhe liegen (Böden und Bodenplatte unten zählen nicht) */
  const pyFlat = flach >= 0.2 * W * Dp ? lage(L[4], Math.min(1, 0.2 * W * Dp / flach), B.mx[1]) : null, flat = pyFlat != null && pyFlat >= B.mn[1] + 0.75 * (B.mx[1] - B.mn[1]);
  return { px: hor(0, B.mx[0]), nx: -hor(1, -B.mn[0]), pz: hor(2, B.mx[2]), nz: -hor(3, -B.mn[2]), py: flat ? pyFlat : B.mx[1], flat: flat };
}

/* Die fünf Ansichten: f = Blickrichtung, u = Bild-oben, Kasten-Maße (w, h) in Metern. r (Bild-rechts) = f × u, Normale nach außen = −f */
function ansichten(B, Q) {
  const W = B.mx[0] - B.mn[0], H = B.mx[1] - B.mn[1], D = B.mx[2] - B.mn[2], c = [(B.mx[0] + B.mn[0]) / 2, (B.mx[1] + B.mn[1]) / 2, (B.mx[2] + B.mn[2]) / 2];
  return [
    { id: "front", f: [0, 0, -1], u: [0, 1, 0], w: W, h: H, mitte: [c[0], c[1], Q.pz] },   /* von +z */
    { id: "back", f: [0, 0, 1], u: [0, 1, 0], w: W, h: H, mitte: [c[0], c[1], Q.nz] },    /* von −z */
    { id: "left", f: [1, 0, 0], u: [0, 1, 0], w: D, h: H, mitte: [Q.nx, c[1], c[2]] },    /* von −x */
    { id: "right", f: [-1, 0, 0], u: [0, 1, 0], w: D, h: H, mitte: [Q.px, c[1], c[2]] },  /* von +x */
    { id: "top", f: [0, -1, 0], u: [0, 0, -1], w: W, h: D, mitte: [c[0], Q.py, c[2]] }    /* von oben, Bild-oben = −z */
  ];
}
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/* Atlas-Aufteilung: Modus 0 = Reihe 1 Front + Rück, Reihe 2 links + rechts, Reihe 3 oben; Modus 1 = alle vier Seiten nebeneinander, darunter oben (für hohe, schmale Gebäude) */
function aufteilen(V, ppm, modus) {
  const px = (m) => Math.max(8, Math.round(m * ppm / 4) * 4);
  V.forEach((v) => { v.pw = px(v.w); v.ph = px(v.h); });
  const [a, b, c, d, e] = V, cell = (v) => [v.pw + 2 * PAD, v.ph + 2 * PAD];
  if (modus === 1) {
    let x = 0; [a, b, c, d].forEach((v) => { v.x = x + PAD; v.y = PAD; x += cell(v)[0]; });
    const r1 = Math.max(...[a, b, c, d].map((v) => cell(v)[1]));
    e.x = PAD; e.y = r1 + PAD; return { w: Math.max(x, cell(e)[0]), h: r1 + cell(e)[1] };
  }
  const r1 = Math.max(cell(a)[1], cell(b)[1]), r2 = Math.max(cell(c)[1], cell(d)[1]);
  a.x = PAD; a.y = PAD; b.x = a.x + cell(a)[0]; b.y = PAD;
  c.x = PAD; c.y = r1 + PAD; d.x = c.x + cell(c)[0]; d.y = r1 + PAD;
  e.x = PAD; e.y = r1 + r2 + PAD;
  return { w: Math.max(cell(a)[0] + cell(b)[0], cell(c)[0] + cell(d)[0], cell(e)[0]), h: r1 + r2 + cell(e)[1] };
}

function matVon(p, cache) {
  const alpha = p.alpha != null ? p.alpha : 1;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.rough != null ? Math.max(p.rough, 0.6) : 0.9, metalness: Math.min(p.metal || 0, 0.15), side: p.doubleSided ? THREE.DoubleSide : THREE.FrontSide, transparent: alpha < 1, opacity: alpha, depthWrite: alpha >= 1 });
  if (p.proc && p.mesh.uv) applyBrickShader(m, p.proc);
  else if (p.tex && p.mesh.uv) {
    const tex = (c, srgb) => { if (cache.has(c)) return cache.get(c); const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = p.tex.wrap === "clamp" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; cache.set(c, t); return t; };
    if (p.tex.map) m.map = tex(p.tex.map, true);
    if (p.tex.normal) { m.normalMap = tex(p.tex.normal, false); const ns = p.tex.nscale || 1; m.normalScale = new THREE.Vector2(ns, -ns); }
  }
  return m;
}

/* Farbfläche auffüllen: Pixel ohne Deckkraft bekommen die Farbe ihrer Nachbarn (kein dunkler Rand beim Verkleinern/Filtern) */
function farbRand(img, w, h) {
  const d = img.data, voll = new Uint8Array(w * h); let n = 0, sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 0) { voll[i] = 1; n++; sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; }
  const mr = n ? sr / n : 128, mg = n ? sg / n : 128, mb = n ? sb / n : 128;
  for (let it = 0; it < PAD + 2; it++) {
    const neu = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (voll[i]) continue; let r = 0, g = 0, b = 0, c = 0;
      [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach((q) => { if (q[0] < 0 || q[1] < 0 || q[0] >= w || q[1] >= h) return; const j = q[1] * w + q[0]; if (voll[j]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; c++; } });
      if (c) neu.push([i, r / c, g / c, b / c]);
    }
    neu.forEach((q) => { d[q[0] * 4] = q[1]; d[q[0] * 4 + 1] = q[2]; d[q[0] * 4 + 2] = q[3]; voll[q[0]] = 1; });
  }
  for (let i = 0; i < w * h; i++) if (!voll[i]) { d[i * 4] = mr; d[i * 4 + 1] = mg; d[i * 4 + 2] = mb; }
}


/* Dach-Höhenprofil (nur bei geneigten Dächern): Höhenkarte von oben, daraus ein grobes Netz mit wenigen Knicklinien (Sattel, Walm, Pult, Stufen) */
function dp(prof, tol) {   /* Douglas-Peucker auf einer Linie von Höhenwerten → Indizes der Knickpunkte */
  const keep = new Set([0, prof.length - 1]);
  (function rek(a, b) {
    let m = -1, md = tol;
    for (let i = a + 1; i < b; i++) { const t = (i - a) / (b - a), d = Math.abs(prof[i] - (prof[a] + (prof[b] - prof[a]) * t)); if (d > md) { md = d; m = i; } }
    if (m >= 0) { keep.add(m); rek(a, m); rek(m, b); }
  })(0, prof.length - 1);
  return [...keep].sort((x, y) => x - y);
}
function fuellen(a) { let last = NaN; for (let i = 0; i < a.length; i++) { if (!isNaN(a[i])) last = a[i]; else if (!isNaN(last)) a[i] = last; } last = NaN; for (let i = a.length - 1; i >= 0; i--) { if (!isNaN(a[i])) last = a[i]; else if (!isNaN(last)) a[i] = last; } return a; }
async function dachNetz(used, B, maxM) {
  const W = B.mx[0] - B.mn[0], D = B.mx[2] - B.mn[2], H = B.mx[1] - B.mn[1], gw = Math.max(16, Math.round(96 * (W >= D ? 1 : W / D))), gh = Math.max(16, Math.round(96 * (D >= W ? 1 : D / W)));
  const R = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false }); R.setPixelRatio(1); R.setSize(gw, gh, false); R.setClearColor(0x000000, 0);
  const sc = new THREE.Scene(), geos = [];
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { y0: { value: B.mn[1] }, hh: { value: Math.max(H, 1e-3) } },
    vertexShader: "varying float vy; void main(){ vy = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform float y0; uniform float hh; varying float vy; void main(){ float t = clamp((vy - y0) / hh, 0.0, 1.0) * 65535.0; float hi = floor(t / 256.0); float lo = floor(t - hi * 256.0); gl_FragColor = vec4(hi / 255.0, lo / 255.0, 0.0, 1.0); }" });
  used.forEach((p) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p.mesh.pos, 3)); g.setIndex(new THREE.BufferAttribute(p.mesh.idx, 1)); geos.push(g); sc.add(new THREE.Mesh(g, mat)); });
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, D / 2, -D / 2, 0.01, maxM * 4); cam.position.set((B.mx[0] + B.mn[0]) / 2, B.mx[1] + maxM, (B.mx[2] + B.mn[2]) / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld(); R.render(sc, cam);
  const cv = document.createElement("canvas"); cv.width = gw; cv.height = gh; const c2 = cv.getContext("2d", { willReadFrequently: true }); c2.drawImage(R.domElement, 0, 0); const px = c2.getImageData(0, 0, gw, gh).data;
  geos.forEach((g) => g.dispose()); mat.dispose(); R.dispose(); try { R.forceContextLoss(); } catch (e) { /* egal */ }
  const hm = new Float32Array(gw * gh).fill(NaN);
  for (let i = 0; i < gw * gh; i++) if (px[i * 4 + 3] > 250) hm[i] = B.mn[1] + ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * H;
  const gueltig = []; for (let i = 0; i < gw * gh; i++) if (!isNaN(hm[i])) gueltig.push(hm[i]);
  gueltig.sort((p, q) => p - q); const pyMedian = gueltig.length ? gueltig[Math.floor(gueltig.length / 2)] : null, flatAnteil = gueltig.length && pyMedian != null ? gueltig.filter((v) => Math.abs(v - pyMedian) < 0.4).length / gueltig.length : 1;
  /* Stufen (Rücksprünge, Hochhaus-Absätze): viele senkrechte Sprünge zwischen Nachbarpixeln → Stufen-Dach statt Rampen */
  const sprung = Math.max(1.5, H * 0.06); let sp = 0;
  for (let z = 0; z < gh; z++) for (let x = 0; x < gw; x++) { const v = hm[z * gw + x]; if (isNaN(v)) continue; const r = x + 1 < gw ? hm[z * gw + x + 1] : NaN, d = z + 1 < gh ? hm[(z + 1) * gw + x] : NaN; if ((!isNaN(r) && Math.abs(r - v) > sprung) || (!isNaN(d) && Math.abs(d - v) > sprung)) sp++; }
  const stufig = !(flatAnteil >= 0.85) && gueltig.length > 0 && sp / gueltig.length > 0.02;
  /* Profile: Mittel je Spalte (x) und je Reihe (z), nur über belegte Pixel */
  const cp = new Float32Array(gw).fill(NaN), rp = new Float32Array(gh).fill(NaN);
  for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let z = 0; z < gh; z++) { const v = hm[z * gw + x]; if (!isNaN(v)) { s += v; n++; } } if (n) cp[x] = s / n; }
  for (let z = 0; z < gh; z++) { let s = 0, n = 0; for (let x = 0; x < gw; x++) { const v = hm[z * gw + x]; if (!isNaN(v)) { s += v; n++; } } if (n) rp[z] = s / n; }
  fuellen(cp); fuellen(rp);
  const brechen = (prof) => { let tol = Math.max(0.45, H * 0.05), k = dp(prof, tol); for (let i = 0; i < 8 && k.length > 5; i++) { tol *= 1.5; k = dp(prof, tol); } return k; };   /* höchstens 5 Knicke je Richtung */
  const kx = brechen(cp), kz = brechen(rp);
  const xs = kx.map((i) => B.mn[0] + (i + (i === 0 ? 0 : i === gw - 1 ? 1 : 0.5)) / gw * W), zs = kz.map((j) => B.mn[2] + (j + (j === 0 ? 0 : j === gh - 1 ? 1 : 0.5)) / gh * D);
  const med = (cx, cz) => {   /* Mittelwert der belegten Pixel um einen Knoten, Radius wächst, bis etwas da ist; Mittelwert der unteren Hälfte unterdrückt Aufbauten */
    for (let r = 1; r <= 12; r += 2) { const a = []; for (let z = Math.max(0, cz - r); z <= Math.min(gh - 1, cz + r); z++) for (let x = Math.max(0, cx - r); x <= Math.min(gw - 1, cx + r); x++) { const v = hm[z * gw + x]; if (!isNaN(v)) a.push(v); } if (a.length >= 3) { a.sort((p, q) => p - q); return a[Math.floor(a.length * 0.4)]; } }
    return B.mx[1];
  };
  const hy = kz.map((j) => kx.map((i) => med(i, j)));
  /* Stufen-Dach: je Zelle eine waagrechte Platte auf der typischen Höhe der Zelle (NaN = nichts darüber) */
  const zellH = [];
  for (let j = 0; j + 1 < kz.length; j++) { const row = []; for (let i = 0; i + 1 < kx.length; i++) { const a = []; for (let z = kz[j]; z <= kz[j + 1]; z++) for (let x = kx[i]; x <= kx[i + 1]; x++) { const v = hm[z * gw + x]; if (!isNaN(v)) a.push(v); } if (a.length < 4) row.push(NaN); else { a.sort((p, q) => p - q); row.push(a[Math.floor(a.length * 0.6)]); } } zellH.push(row); }
  return { xs: xs, zs: zs, hy: hy, gw: gw, gh: gh, flatAnteil: flatAnteil, pyMedian: pyMedian, stufig: stufig, zellH: zellH };
}

/* Dünne Reste entfernen (Öffnen = erst schrumpfen, dann wachsen): Dachkanten-Bretter und Firstkappen bleiben bei der Wand-Maske sonst als schwebende Linien stehen */
function oeffnen(a, w, h, r) {
  const mm = (src, dir) => {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = dir ? 0 : 1; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx < 0 || xx >= w) { if (!dir) v = 0; continue; } const q = src[y * w + xx]; if (dir ? q > v : q < v) v = q; } out[y * w + x] = v; }
    const o2 = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = dir ? 0 : 1; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy < 0 || yy >= h) { if (!dir) v = 0; continue; } const q = out[yy * w + x]; if (dir ? q > v : q < v) v = q; } o2[y * w + x] = v; }
    return o2;
  };
  return mm(mm(a, 0), 1);
}

/* Rendert die Ansichten und gibt { parts: [LOD-Teil], info } zurück. parts = fertige Teile des Editors (ohne Hilfsteile). */
export async function baueLOD(parts, o) {
  o = o || {};
  const used = parts.filter((p) => p.mesh && p.mesh.idx.length > 0); if (!used.length) return null;
  const B = kasten(used), maxM = Math.max(B.mx[0] - B.mn[0], B.mx[1] - B.mn[1], B.mx[2] - B.mn[2]), Q = wandLagen(used, B);
  /* Höhenkarte von oben: ist das Dach (fast) überall auf einer Höhe, genügt eine flache Platte, sonst bekommt es ein grobes Netz */
  const dach = await dachNetz(used, B, maxM);
  Q.flat = dach.flatAnteil >= 0.85; if (Q.flat && dach.pyMedian != null) Q.py = dach.pyMedian;
  Q.schraeg = !Q.flat && !dach.stufig;   /* geneigte Dachflächen: Wand-Maske und Rampen-Netz */
  const V = ansichten(B, Q);
  /* Auflösung: bis 20 Pixel je Meter, der Atlas wird nie breiter/höher als 2048 */
  let ppm = o.ppm || 20; const lim = o.max || 2048, wahl = (pp) => [0, 1].map((m) => ({ m: m, l: aufteilen(V, pp, m) })).sort((x, y) => Math.max(x.l.w, x.l.h) - Math.max(y.l.w, y.l.h))[0];
  let w0 = wahl(ppm), lay = w0.l;
  for (let k = 0; k < 8 && (lay.w > lim || lay.h > lim); k++) { ppm *= Math.min(lim / lay.w, lim / lay.h) * 0.98; w0 = wahl(ppm); lay = w0.l; }
  lay = aufteilen(V, ppm, w0.m);
  const maxTile = Math.max(...V.map((v) => Math.max(v.pw, v.ph)));
  const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
  R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; R.setClearColor(0x000000, 0);
  const atlas = document.createElement("canvas"); atlas.width = lay.w; atlas.height = lay.h; const ctx = atlas.getContext("2d", { willReadFrequently: true });
  const cache = new Map(), mats = [], geos = [], maskMeshes = [];
  /* Geneigtes Dach: an den Seiten zählen nur Flächen, die der Kamera zugewandt sind (Wände). Dachschrägen fallen weg, sie kommen als Dach-Netz aus der Draufsicht. */
  const wandMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uF: { value: new THREE.Vector3() }, uThr: { value: 0.8 } },
    vertexShader: "varying vec3 vN; void main(){ vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 uF; uniform float uThr; varying vec3 vN; void main(){ float f = abs(dot(normalize(vN), uF)) >= uThr ? 1.0 : 0.0; gl_FragColor = vec4(vec3(f), f); }" });
  const stdMask = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  /* Licht: gleichmäßig, damit die Bilder Farbe zeigen und kein Sonnenlicht einbacken (im Spiel kommt das echte Licht dazu) */
  const lichtSzene = (mask) => {
    const sc = new THREE.Scene(), g = new THREE.Group(); sc.add(g);
    used.forEach((p) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(p.mesh.pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(p.mesh.nor, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(p.mesh.col || new Float32Array(p.mesh.pos.length).fill(1), 3)); geo.setIndex(new THREE.BufferAttribute(p.mesh.idx, 1)); if (p.mesh.uv) geo.setAttribute("uv", new THREE.BufferAttribute(p.mesh.uv, 2));
      let mat;
      if (mask) mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); else { mat = matVon(p, cache); mats.push(mat); }
      geos.push(geo); const me = new THREE.Mesh(geo, mat); g.add(me); if (mask) maskMeshes.push(me);
    });
    sc.add(new THREE.AmbientLight(0xffffff, 2.3));
    const L = new THREE.DirectionalLight(0xffffff, 1.0); sc.add(L, L.target);
    return { sc: sc, L: L };
  };
  const S = lichtSzene(false), M = lichtSzene(true);
  const kam = (v, dist) => {
    const f = new THREE.Vector3(...v.f), u = new THREE.Vector3(...v.u), c = new THREE.Vector3(...v.mitte), cam = new THREE.OrthographicCamera(-v.w / 2, v.w / 2, v.h / 2, -v.h / 2, 0.01, dist * 2 + maxM * 2);
    cam.position.copy(c).addScaledVector(f, -(dist + maxM)); cam.up.copy(u); cam.lookAt(c.clone().add(f)); cam.updateMatrixWorld(); return { cam: cam, f: f, u: u, c: c };
  };
  const bild = async (v) => {
    R.setSize(v.pw, v.ph, false);
    const k = kam(v, maxM);
    /* Licht aus Blickrichtung leicht von oben links, ohne Schlagschatten */
    S.L.position.copy(k.c).addScaledVector(k.f, -10).addScaledVector(k.u, 6).addScaledVector(new THREE.Vector3().crossVectors(k.f, k.u), -4); S.L.target.position.copy(k.c);
    R.render(S.sc, k.cam); const a = document.createElement("canvas"); a.width = v.pw; a.height = v.ph; const c2 = a.getContext("2d", { willReadFrequently: true }); c2.drawImage(R.domElement, 0, 0);
    if (Q.schraeg && v.id !== "top") { wandMat.uniforms.uF.value.copy(k.f); maskMeshes.forEach((m) => { m.material = wandMat; }); } else maskMeshes.forEach((m) => { m.material = stdMask; });
    R.render(M.sc, k.cam); const b = document.createElement("canvas"); b.width = v.pw; b.height = v.ph; const c3 = b.getContext("2d", { willReadFrequently: true }); c3.drawImage(R.domElement, 0, 0);
    /* Alpha aus der Vollmaske; wo Farbe fehlt (Glas ohne Innenraum), dunkler Innenraum */
    const A = c2.getImageData(0, 0, v.pw, v.ph), Mk = c3.getImageData(0, 0, v.pw, v.ph), da = A.data, dm = Mk.data;
    let weg = null;
    if (Q.schraeg && v.id !== "top") { const bin = new Uint8Array(v.pw * v.ph); for (let i = 0; i < bin.length; i++) bin[i] = dm[i * 4 + 3] > 127 ? 1 : 0; const op = oeffnen(bin, v.pw, v.ph, 2); weg = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) weg[i] = bin[i] && !op[i] ? 1 : 0; }
    for (let i = 0; i < v.pw * v.ph; i++) {
      if (weg && weg[i]) { da[i * 4 + 3] = 0; continue; }
      const am = dm[i * 4 + 3] / 255, ac = da[i * 4 + 3] / 255;
      if (am > 0.98 && ac < 0.98) { const g = GLAS_DUNKEL; da[i * 4] = da[i * 4] * ac + g[0] * (1 - ac); da[i * 4 + 1] = da[i * 4 + 1] * ac + g[1] * (1 - ac); da[i * 4 + 2] = da[i * 4 + 2] * ac + g[2] * (1 - ac); da[i * 4 + 3] = 255; }
      else if (am < 0.02) da[i * 4 + 3] = 0;
      else da[i * 4 + 3] = Math.round(am * 255);   /* Rand der Silhouette: weiche Kante aus der Maske */
    }
    return A;
  };
  /* Atlas zusammensetzen: Bild plus Rand (Kante wird nach außen wiederholt) */
  const full = ctx.createImageData(lay.w, lay.h);
  for (const v of V) {
    const A = await bild(v), w = v.pw, h = v.ph;
    for (let y = -PAD; y < h + PAD; y++) for (let x = -PAD; x < w + PAD; x++) {
      const sx = Math.min(w - 1, Math.max(0, x)), sy = Math.min(h - 1, Math.max(0, y)), s = (sy * w + sx) * 4, t = ((v.y + y) * lay.w + v.x + x) * 4;
      full.data[t] = A.data[s]; full.data[t + 1] = A.data[s + 1]; full.data[t + 2] = A.data[s + 2];
      full.data[t + 3] = (x < 0 || y < 0 || x >= w || y >= h) ? 0 : A.data[s + 3];   /* Rand: Farbe von der Kante, Alpha 0 */
    }
  }
  farbRand(full, lay.w, lay.h);
  ctx.putImageData(full, 0, 0);
  const pngBlob = await png(lay.w, lay.h, full.data, 4, 8), bytes = new Uint8Array(await pngBlob.arrayBuffer());
  wandMat.dispose(); stdMask.dispose(); geos.forEach((g) => g.dispose()); mats.forEach((m) => { ["map", "normalMap"].forEach((k) => { if (m[k]) m[k].dispose(); }); m.dispose(); }); R.dispose(); try { R.forceContextLoss(); } catch (e) { /* egal */ }

  /* Planes: je Ansicht ein Viereck an der Kastenaußenseite, UV in den Atlas */
  const pos = [], nor = [], uv = [], idx = [];
  V.forEach((v, i) => {
    const f = v.f, up = v.u, r = kreuz(f, up), n = [-f[0], -f[1], -f[2]], c = v.mitte, hw = v.w / 2, hh = v.h / 2;
    const q = (sx, sy) => [c[0] + r[0] * hw * sx + up[0] * hh * sy, c[1] + r[1] * hw * sx + up[1] * hh * sy, c[2] + r[2] * hw * sx + up[2] * hh * sy];
    const ecken = [[-1, -1], [1, -1], [1, 1], [-1, 1]], x0 = v.x / lay.w, x1 = (v.x + v.pw) / lay.w, y0 = v.y / lay.h, y1 = (v.y + v.ph) / lay.h;
    const uvs = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]];   /* unten links … oben links (glTF: v = 0 oben) */
    ecken.forEach((e, k) => { const p = q(e[0], e[1]); pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(uvs[k][0], uvs[k][1]); });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  /* Geneigtes Dach: statt der flachen Platte ein grobes Netz aus der Höhenkarte (UV = Draufsicht, daher ohne Verzerrung) */
  if (!Q.flat) {
    const T = V[4], Wd = B.mx[0] - B.mn[0], Dd = B.mx[2] - B.mn[2], x0 = T.x / lay.w, x1 = (T.x + T.pw) / lay.w, y0 = T.y / lay.h, y1 = (T.y + T.ph) / lay.h;
    pos.length -= 12; nor.length -= 12; uv.length -= 8; idx.length -= 6;   /* flache Platte (letzte Plane) entfernen */
    const pt = (i, j) => [dach.xs[i], dach.hy[j][i], dach.zs[j]], uvOf = (p) => [x0 + (p[0] - B.mn[0]) / Wd * (x1 - x0), y0 + (p[2] - B.mn[2]) / Dd * (y1 - y0)];
    for (let j = 0; j + 1 < dach.zs.length; j++) for (let i = 0; i + 1 < dach.xs.length; i++) {
      let q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
      if (dach.stufig) { const h = dach.zellH[j][i]; if (isNaN(h)) continue; q = q.map((p) => [p[0], h, p[2]]); }
      [[0, 3, 2], [0, 2, 1]].forEach((t) => {
        let a = q[t[0]], b = q[t[1]], c = q[t[2]]; const n = kreuz([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); if (n[1] < 0) { const tmp = b; b = c; c = tmp; n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
        const l = Math.hypot(n[0], n[1], n[2]) || 1, base = pos.length / 3;
        [a, b, c].forEach((p) => { pos.push(p[0], p[1], p[2]); nor.push(n[0] / l, n[1] / l, n[2] / l); const u = uvOf(p); uv.push(u[0], u[1]); });
        idx.push(base, base + 1, base + 2);
      });
    }
  }
  const teil = { name: (o.name || "Gebaeude") + "_LOD", mesh: { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) }, rough: 1, metal: 0, doubleSided: false, alphaCut: 0.5, tex: { png: bytes, wrap: "clamp" } };
  return { parts: [teil], info: { dach: Q.flat ? null : [dach.xs.length - 1, dach.zs.length - 1, dach.stufig ? "stufen" : "schraeg"], lagen: Q, atlas: [lay.w, lay.h], tris: idx.length / 3, kb: Math.round(bytes.length / 1024), ppm: Math.round(ppm * 10) / 10, kasten: [B.mx[0] - B.mn[0], B.mx[1] - B.mn[1], B.mx[2] - B.mn[2]] }, png: bytes, canvas: atlas };
}
