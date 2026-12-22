// ===== bauten.js · Gebäude aus Noahs Blender-Assets (.glb) zum Pinseln (seit v0.15) =====
// Stile = Häuser-Pakete (bisher „Häuser Europäisch“). Neue Stile: Dateien nach eurofly/assets/haeuser/<stil>/ legen und unten in STILE eintragen.
// Jedes Haus wird beim Laden zu EINER Geometrie mit Farben je Punkt (aus den Material-Farben) zusammengefasst und dann mit Instancing
// gezeichnet: alle Kopien eines Haus-Typs = ein Zeichenaufruf. So gehen tausende Häuser.
// In der Map: world.bauten.l = [[typ, x, z, drehung°, maßstab], …] (Export als Feld „bauten“). Höhe = tiefste Ecke des Grundrisses im Gelände
// (Haus steckt am Hang etwas im Boden statt zu schweben). Kollision: Grundriss als gedrehtes Rechteck (+ Abstand), Raster-Suche je 50 m.
import * as THREE from "three";
import { L2, PR } from "ef/core.js";

const BASIS = "eurofly/assets/haeuser/";
export const STILE = [
  { id: "europa", n: L2("Häuser Europäisch", "European houses"), dir: "europa/", typen: [1, 2, 3, 4, 5, 6, 7, 8, 10].map((k) => ({ id: "eu" + k, n: L2("Haus " + k, "House " + k), file: "EuroFly_Haus_Europe_" + k + ".glb" })) },
  /* Büros (seit v0.25): Modelle mit Vertexfarben und Texturen, mehrere Materialien je Modell (teile: true → glbTeile statt glbLesen) */
  { id: "buero", n: L2("Büros", "Offices"), dir: "buero/", teile: true, typen: Array.from({ length: 20 }, (_, i) => i + 1).map((k) => ({ id: "bu" + k, n: L2("Büro " + k, "Office " + k), file: "Buero_" + (k < 10 ? "0" : "") + k + ".glb" })) }
];
/* Büro-LOD (seit v0.25.2): je Modell [x min, x max, Höhe, z min, z max] und häufigste Farbe, aus den .glb berechnet (Fern-Quader, ohne die Datei zu laden) */
export const LOD_NAH = 6000, LOD_AUS = 16000;   /* Objekte */
export const BUERO_NAH = 10000, BUERO_AUS = 24000;   /* Büros (seit v0.25.4) */
const BUERO_LOD = {"1":{"b":[-10.3,10.3,77.8,-8.6,10.3],"f":"#EBEBEB"},"2":{"b":[-10.3,13.7,52.2,-6.9,15.4],"f":"#ECECEC"},"3":{"b":[-10.3,13.7,39.4,-6.9,15.4],"f":"#ECECEC"},"4":{"b":[-10.3,13.7,26.6,-13.7,15.4],"f":"#ECECEC"},"5":{"b":[-10.3,10.3,29.8,-13.7,15.4],"f":"#ECECEC"},"6":{"b":[-10.3,10.3,61.8,-13.7,15.4],"f":"#EBEBEB"},"7":{"b":[-10.3,10.3,42.6,-8.6,10.3],"f":"#EAEAEA"},"8":{"b":[-10.3,10.3,36.2,-8.6,10.3],"f":"#EAEAEA"},"9":{"b":[-12.0,12.0,29.8,-8.6,10.3],"f":"#77736C"},"10":{"b":[-12.0,12.0,84.2,-8.6,10.3],"f":"#EAEAEA"},"11":{"b":[-12.1,12.1,45.24,-9.1,10.8],"f":"#6F8494"},"12":{"b":[-6.1,6.1,52.64,-9.1,10.8],"f":"#6C8495"},"13":{"b":[-7.6,7.6,52.04,-24.1,25.8],"f":"#6E8494"},"14":{"b":[-15.1,15.1,38.44,-15.1,16.8],"f":"#718391"},"15":{"b":[-15.1,15.1,29.48,-15.1,16.8],"f":"#708391"},"16":{"b":[-15.1,15.1,28.24,-13.6,15.3],"f":"#72838F"},"17":{"b":[-15.1,15.1,110.55,-13.6,15.3],"f":"#6D8494"},"18":{"b":[-10.6,13.56,72.44,-13.6,15.3],"f":"#6F8392"},"19":{"b":[-32.3,32.3,330.8,-27.7,29.4],"f":"#6B7176"},"20":{"b":[-36.9,36.9,303.5,-30.0,31.7],"f":"#6A7075"}};
export const TYPEN = {}; STILE.forEach((S) => S.typen.forEach((T) => { T.stil = S.id; T.teile = !!S.teile; T.url = BASIS + S.dir + T.file; TYPEN[T.id] = T; }));

// ---------- .glb lesen (ohne Zusatz-Bibliothek): Knoten mit Drehung/Verschiebung/Maßstab, Dreiecke, Normalen, Material-Grundfarbe ----------
function glbDaten(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546C67) throw new Error("keine glb-Datei");
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) { const len = dv.getUint32(off, true), typ = dv.getUint32(off + 4, true); if (typ === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len))); else if (typ === 0x004E4942) bin = buf.slice(off + 8, off + 8 + len); off += 8 + len; }
  const J = json, acc = (i) => {
    const a = J.accessors[i], bv = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], C = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const stride = bv.byteStride ? bv.byteStride / C.BYTES_PER_ELEMENT : n, src = new C(bin, (bv.byteOffset || 0) + (a.byteOffset || 0), (a.count - 1) * stride + n), out = new Float32Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) out[k * n + j] = src[k * stride + j];
    return out;
  };
  return { J, bin, acc };
}
export function glbLesen(buf) {
  const { J, acc } = glbDaten(buf);
  const pos = [], nor = [], col = [], P = new THREE.Vector3(), N = new THREE.Vector3(), nm = new THREE.Matrix3();
  const knoten = (ni, parent) => {
    const nd = J.nodes[ni], M = new THREE.Matrix4();
    if (nd.matrix) M.fromArray(nd.matrix); else M.compose(new THREE.Vector3().fromArray(nd.translation || [0, 0, 0]), new THREE.Quaternion().fromArray(nd.rotation || [0, 0, 0, 1]), new THREE.Vector3().fromArray(nd.scale || [1, 1, 1]));
    M.premultiply(parent); nm.getNormalMatrix(M);
    if (nd.mesh != null) J.meshes[nd.mesh].primitives.forEach((pr) => {
      if (pr.mode != null && pr.mode !== 4) return;
      const p = acc(pr.attributes.POSITION), n = pr.attributes.NORMAL != null ? acc(pr.attributes.NORMAL) : null, idx = pr.indices != null ? acc(pr.indices) : null;
      const mat = J.materials && pr.material != null ? J.materials[pr.material] : null, bc = (mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor) || [0.8, 0.8, 0.8, 1];
      const cnt = idx ? idx.length : p.length / 3;
      for (let k = 0; k < cnt; k++) {
        const v = idx ? idx[k] : k; P.set(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]).applyMatrix4(M); pos.push(P.x, P.y, P.z);
        if (n) { N.set(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]).applyMatrix3(nm).normalize(); nor.push(N.x, N.y, N.z); }
        col.push(bc[0], bc[1], bc[2]);   /* glTF-Farben sind linear, wie three.js sie für Punkt-Farben erwartet */
      }
    });
    (nd.children || []).forEach((c) => knoten(c, M));
  };
  const sc = J.scenes ? J.scenes[J.scene || 0] : { nodes: J.nodes.map((_, i) => i) };
  sc.nodes.forEach((ni) => knoten(ni, new THREE.Matrix4()));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  if (nor.length === pos.length) g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  g.computeBoundingBox(); return g;
}
/* Deckungs-Putz (seit v0.30.1): Liegen im Modell zwei Flächen in derselben Ebene übereinander (gleiche Richtung, Abstand unter 6 cm), streiten sie in der Ferne um die Tiefe und flackern.
   Beim Laden bleibt von der hinteren Fläche nur das, was nicht von der vorderen bedeckt wird. Bei gleicher Ebene gewinnt die Fläche, die im Modell später kommt. Die .glb-Dateien bleiben unverändert. */
const PUTZ_ABST = 0.06, PUTZ_MIN = 1e-4;
function putzSchnitt(P, a, b) {   /* Vieleck P an der Linie a→b teilen: [links (innen), rechts (außen)] */
  const L = [], R = [], sd = (q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], dp = sd(p), dq = sd(q);
    if (dp >= 0) L.push(p); if (dp <= 0) R.push(p);
    if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const t = dp / (dp - dq), x = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; L.push(x); R.push(x); }
  }
  return [L, R];
}
const putzFlaeche = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
export function geoPutzen(g) {
  const pos = g.attributes.position.array, nor = g.attributes.normal ? g.attributes.normal.array : null, col = g.attributes.color ? g.attributes.color.array : null, n = Math.floor(pos.length / 9);
  const T = [];
  for (let i = 0; i < n; i++) {
    const A = new THREE.Vector3().fromArray(pos, i * 9), B = new THREE.Vector3().fromArray(pos, i * 9 + 3), C = new THREE.Vector3().fromArray(pos, i * 9 + 6), N = new THREE.Vector3().crossVectors(B.clone().sub(A), C.clone().sub(A)), ar = N.length() / 2;
    if (ar < 1e-9) { T.push(null); continue; }
    N.normalize(); const u = B.clone().sub(A).normalize(), v = new THREE.Vector3().crossVectors(N, u);
    T.push({ i: i, V: [A, B, C], N: N, d: N.dot(A), u: u, v: v, A: A });
  }
  const proj = (t, q) => { const w = q.clone().sub(t.A); return [w.dot(t.u), w.dot(t.v)]; };
  const out = [];   /* je Stück: 3 Punkte als 2D in Ebene von Dreieck i */
  let geaendert = 0;
  for (let i = 0; i < n; i++) {
    const t = T[i]; if (!t) continue;
    const dec = [];
    for (let j = 0; j < n; j++) {
      const o = T[j]; if (j === i || !o || t.N.dot(o.N) < 0.999) continue;
      const ab = o.V.map((q) => t.N.dot(q) - t.d); if (Math.max(Math.abs(ab[0]), Math.abs(ab[1]), Math.abs(ab[2])) > PUTZ_ABST) continue;
      const off = (ab[0] + ab[1] + ab[2]) / 3, gewinnt = off > 1e-5 || (Math.abs(off) <= 1e-5 && j > i); if (!gewinnt) continue;
      let Q = o.V.map((q) => proj(t, q)); if (putzFlaeche(Q) < 0) Q = Q.reverse(); dec.push(Q);
    }
    let teile = [o2d(t)];
    function o2d(tt) { const q = tt.V.map((x) => proj(tt, x)); return putzFlaeche(q) < 0 ? q.reverse() : q; }
    dec.forEach((Q) => {
      const neu = [];
      teile.forEach((P) => { let rest = P; for (let k = 0; k < Q.length && rest.length >= 3; k++) { const sp = putzSchnitt(rest, Q[k], Q[(k + 1) % Q.length]); if (sp[1].length >= 3 && Math.abs(putzFlaeche(sp[1])) > PUTZ_MIN) neu.push(sp[1]); rest = sp[0]; } });
      teile = neu;
    });
    if (!dec.length) { out.push({ t: t, W: null }); continue; }
    geaendert++; teile.forEach((P) => { for (let k = 1; k + 1 < P.length; k++) out.push({ t: t, W: [P[0], P[k], P[k + 1]] }); });
  }
  if (!geaendert) return g;
  const p2 = [], n2 = [], c2 = [];
  out.forEach((o) => {
    const t = o.t, i = t.i;
    if (!o.W) { for (let k = 0; k < 9; k++) { p2.push(pos[i * 9 + k]); if (nor) n2.push(nor[i * 9 + k]); if (col) c2.push(col[i * 9 + k]); } return; }
    const a = proj(t, t.V[0]), b = proj(t, t.V[1]), c = proj(t, t.V[2]), den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    o.W.forEach((q) => {
      const l1 = ((b[1] - c[1]) * (q[0] - c[0]) + (c[0] - b[0]) * (q[1] - c[1])) / den, l2 = ((c[1] - a[1]) * (q[0] - c[0]) + (a[0] - c[0]) * (q[1] - c[1])) / den, l3 = 1 - l1 - l2;
      p2.push(t.A.x + t.u.x * q[0] + t.v.x * q[1], t.A.y + t.u.y * q[0] + t.v.y * q[1], t.A.z + t.u.z * q[0] + t.v.z * q[1]);
      if (nor) for (let k = 0; k < 3; k++) n2.push(nor[i * 9 + k] * l1 + nor[i * 9 + 3 + k] * l2 + nor[i * 9 + 6 + k] * l3);
      if (col) for (let k = 0; k < 3; k++) c2.push(col[i * 9 + k] * l1 + col[i * 9 + 3 + k] * l2 + col[i * 9 + 6 + k] * l3);
    });
  });
  const h = new THREE.BufferGeometry(); h.setAttribute("position", new THREE.Float32BufferAttribute(p2, 3)); if (col) h.setAttribute("color", new THREE.Float32BufferAttribute(c2, 3));
  if (nor) h.setAttribute("normal", new THREE.Float32BufferAttribute(n2, 3)); else h.computeVertexNormals();
  h.computeBoundingBox(); g.dispose(); return h;
}
// Mehrteilige Modelle (Büros, seit v0.25): ein Teil je Material, Farbe = Vertexfarbe (COLOR_0) × Materialfarbe, UVs und eingebettete Textur (jpg/png) bleiben erhalten.
// Rückgabe: { teile: [{ geo, rau, met, glas, zwei, bild: { bytes, mime } | null }] } (Bilder werden in typLaden entschlüsselt)
export function glbTeile(buf) {
  const { J, bin, acc } = glbDaten(buf), per = new Map(), P = new THREE.Vector3(), N = new THREE.Vector3(), nm = new THREE.Matrix3();
  const bild = (ti) => {
    if (ti == null || !J.textures || !J.textures[ti]) return null; const im = J.images && J.images[J.textures[ti].source]; if (!im || im.bufferView == null) return null;
    const bv = J.bufferViews[im.bufferView]; return { bytes: new Uint8Array(bin, bv.byteOffset || 0, bv.byteLength), mime: im.mimeType || "image/jpeg" };
  };
  const knoten = (ni, parent) => {
    const nd = J.nodes[ni], M = new THREE.Matrix4();
    if (nd.matrix) M.fromArray(nd.matrix); else M.compose(new THREE.Vector3().fromArray(nd.translation || [0, 0, 0]), new THREE.Quaternion().fromArray(nd.rotation || [0, 0, 0, 1]), new THREE.Vector3().fromArray(nd.scale || [1, 1, 1]));
    M.premultiply(parent); nm.getNormalMatrix(M);
    if (nd.mesh != null) J.meshes[nd.mesh].primitives.forEach((pr) => {
      if (pr.mode != null && pr.mode !== 4) return;
      const mi = pr.material != null ? pr.material : -1, mat = (J.materials && J.materials[mi]) || {}, pb = mat.pbrMetallicRoughness || {}, bc = pb.baseColorFactor || [1, 1, 1, 1];
      let T = per.get(mi); if (!T) per.set(mi, (T = { pos: [], nor: [], col: [], uv: [], rau: pb.roughnessFactor == null ? 1 : pb.roughnessFactor, met: pb.metallicFactor == null ? 1 : pb.metallicFactor, glas: /glas|glass/i.test(mat.name || ""), zwei: !!mat.doubleSided, bild: bild(pb.baseColorTexture && pb.baseColorTexture.index) }));
      const p = acc(pr.attributes.POSITION), n = pr.attributes.NORMAL != null ? acc(pr.attributes.NORMAL) : null, c = pr.attributes.COLOR_0 != null ? acc(pr.attributes.COLOR_0) : null, cn = c ? c.length / p.length * 3 : 3;
      const uv = pr.attributes.TEXCOORD_0 != null ? acc(pr.attributes.TEXCOORD_0) : null, idx = pr.indices != null ? acc(pr.indices) : null, cnt = idx ? idx.length : p.length / 3;
      for (let k = 0; k < cnt; k++) {
        const v = idx ? idx[k] : k; P.set(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]).applyMatrix4(M); T.pos.push(P.x, P.y, P.z);
        if (n) { N.set(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]).applyMatrix3(nm).normalize(); T.nor.push(N.x, N.y, N.z); }
        if (c) T.col.push(c[v * cn] * bc[0], c[v * cn + 1] * bc[1], c[v * cn + 2] * bc[2]); else T.col.push(bc[0], bc[1], bc[2]);
        T.uv.push(uv ? uv[v * 2] : 0, uv ? uv[v * 2 + 1] : 0);
      }
    });
    (nd.children || []).forEach((c) => knoten(c, M));
  };
  const sc = J.scenes ? J.scenes[J.scene || 0] : { nodes: J.nodes.map((_, i) => i) };
  sc.nodes.forEach((ni) => knoten(ni, new THREE.Matrix4()));
  const teile = [];
  per.forEach((T) => {
    if (!T.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(T.pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(T.col, 3));
    if (T.bild) g.setAttribute("uv", new THREE.Float32BufferAttribute(T.uv, 2));
    if (T.nor.length === T.pos.length) g.setAttribute("normal", new THREE.Float32BufferAttribute(T.nor, 3)); else g.computeVertexNormals();
    g.computeBoundingBox(); teile.push({ geo: g, rau: T.rau, met: T.met, glas: T.glas, zwei: T.zwei, bild: T.bild });
  });
  return { teile };
}
// Texturen und Materialien werden zwischen allen Modellen geteilt (gleiches Bild = gleiche Textur, gleiche Werte = gleiches Material)
const TEXC = {}, MATC = {};
function bildHash(b) { let h = b.bytes.length; for (let i = 0; i < b.bytes.length; i += 97) h = (h * 31 + b.bytes[i]) | 0; return b.bytes.length + ":" + h; }
function texFuer(b) {
  const k = bildHash(b); if (TEXC[k]) return TEXC[k];
  return (TEXC[k] = createImageBitmap(new Blob([b.bytes], { type: b.mime })).then((bm) => {
    const t = new THREE.Texture(bm); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
  }));
}
function matFuer(T, tex) {
  const k = [T.bild ? bildHash(T.bild) : "-", T.rau, T.met, T.glas ? 1 : 0, T.zwei ? 1 : 0].join("|"); if (MATC[k]) return MATC[k];
  /* Glas ohne Umgebungsbild wird sonst fast schwarz: etwas rauer, kaum metallisch (Himmel-/Sonnenlicht trifft dann sichtbar) */
  return (MATC[k] = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex || null, roughness: T.glas ? Math.max(T.rau, 0.28) : Math.max(T.rau, 0.45), metalness: T.glas ? 0 : Math.min(T.met, 0.15), side: T.zwei ? THREE.DoubleSide : THREE.FrontSide }));
}
// Fertiges mehrteiliges Modell (seit v0.25.1 auch für Objekte): glbTeile + Texturen entschlüsseln + geteilte Materialien → Promise { teile: [{ geo, mat }], bb }
export function glbFertig(buf) {
  const R = glbTeile(buf), bb = new THREE.Box3(); R.teile.forEach((q) => bb.union(q.geo.boundingBox));
  return Promise.all(R.teile.map((q) => (q.bild ? texFuer(q.bild) : Promise.resolve(null)).then((tex) => ({ geo: q.geo, mat: matFuer(q, tex) })))).then((teile) => ({ teile: teile, bb: bb }));
}
const GEO = {}, LADEN = {};
/* Typen mit Fern-Quader (teile: true) sind sofort mit Maßen da (Stellen, Kollision, Pinsel); das Modell lädt erst, wenn ein Gebäude näher als LOD_NAH kommt */
STILE.forEach((S) => { if (S.teile) S.typen.forEach((T, i) => { const D = BUERO_LOD[i + 1]; if (!D) return; const b = D.b; T.farbe = D.f; GEO[T.id] = { teile: null, hx: (b[1] - b[0]) / 2, hz: (b[4] - b[3]) / 2, cx: (b[1] + b[0]) / 2, cz: (b[4] + b[3]) / 2, h: b[2] }; }); });
export function typLaden(id) {
  if (LADEN[id]) return LADEN[id]; const T = TYPEN[id]; if (!T) return Promise.resolve(null);
  return (LADEN[id] = fetch(T.url + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => {
    const info = (bb, teile) => (GEO[id] = { teile: teile, hx: (bb.max.x - bb.min.x) / 2, hz: (bb.max.z - bb.min.z) / 2, cx: (bb.max.x + bb.min.x) / 2, cz: (bb.max.z + bb.min.z) / 2, h: bb.max.y });
    if (!T.teile) { const g = geoPutzen(glbLesen(b)); return info(g.boundingBox, [{ geo: g, mat: MAT }]); }
    return glbFertig(b).then((R) => info(R.bb, R.teile));
  }).catch((e) => { console.warn("Haus " + id + " nicht geladen", e); return null; }));
}
export const typInfo = (id) => GEO[id] || null;

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 });
const KUB = new THREE.BoxGeometry(1, 1, 1), CUBM = {};
const cubeMat = (id, c) => CUBM[id] || (CUBM[id] = new THREE.MeshLambertMaterial({ color: c || "#999999" }));
const ZELLE = 50, DEG = Math.PI / 180;
export class Bauten {
  constructor(world) { this.world = world; this.l = []; this.group = new THREE.Group(); world.engine.scene.add(this.group); this.meshes = {}; this.cubes = {}; this.lodD = {}; this.lodN = 0; this.grid = new Map(); }
  // Grundriss eines Eintrags: Mitte, halbe Seiten (mit Maßstab), Richtung
  box(e, gap) {
    const G = GEO[e[0]] || { hx: 5, hz: 5, cx: 0, cz: 0 }, s = e[4] || 1, a = (e[3] || 0) * DEG, c = Math.cos(a), si = Math.sin(a), g = (gap || 0) / 2;
    return { x: e[1] + (G.cx * c + G.cz * si) * s, z: e[2] + (-G.cx * si + G.cz * c) * s, hx: G.hx * s + g, hz: G.hz * s + g, c: c, s: si };
  }
  zellen(b, fn) { const r = Math.hypot(b.hx, b.hz), x0 = Math.floor((b.x - r) / ZELLE), x1 = Math.floor((b.x + r) / ZELLE), z0 = Math.floor((b.z - r) / ZELLE), z1 = Math.floor((b.z + r) / ZELLE); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) fn(i + "," + j); }
  rasterNeu() { this.grid = new Map(); this.l.forEach((e, i) => this.zellen(this.box(e), (k) => { let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(i); })); }
  // Zwei gedrehte Rechtecke überlappen? (Trennachsen-Test)
  static ueber(A, B) {
    const ax = [[A.c, -A.s], [A.s, A.c], [B.c, -B.s], [B.s, B.c]], dx = B.x - A.x, dz = B.z - A.z;
    const proj = (R, u) => R.hx * Math.abs(u[0] * R.c - u[1] * R.s) + R.hz * Math.abs(u[0] * R.s + u[1] * R.c);
    for (const u of ax) if (Math.abs(dx * u[0] + dz * u[1]) > proj(A, u) + proj(B, u)) return false;
    return true;
  }
  frei(e, gap) {
    const b = this.box(e, gap); let ok = true;
    this.zellen(b, (k) => { if (!ok) return; const a = this.grid.get(k); if (a) for (const i of a) { if (Bauten.ueber(b, this.box(this.l[i], gap))) { ok = false; return; } } });
    if (!ok) return false;
    const W = this.world, ec = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]];   /* nicht auf Straßen/Landebahn */
    for (const q of ec) { const x = b.x + q[0] * b.hx * b.c + q[1] * b.hz * b.s, z = b.z - q[0] * b.hx * b.s + q[1] * b.hz * b.c; if (W.roadDist(x, z) < gap * 0.5 + 1) return false; }
    return true;
  }
  // Steht (x, z) in einem Haus? (Vegetation, Flugzeug)
  belegt(x, z, rand, y) {
    const a = this.grid.get(Math.floor(x / ZELLE) + "," + Math.floor(z / ZELLE)); if (!a) return false;
    for (const i of a) { const e = this.l[i], b = this.box(e, (rand || 0) * 2), dx = x - b.x, dz = z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c; if (Math.abs(u) <= b.hx && Math.abs(v) <= b.hz) { if (y == null) return true; const G = GEO[e[0]]; if (G && y < this.hoehe(e) + G.h * (e[4] || 1)) return true; } }
    return false;
  }
  /* Kästen im Umkreis R für das Schadensmodell (v0.35): gedrehte Rechtecke mit Boden- und Dachhöhe. Achse u = (c, −s), v = (s, c) wie in belegt() */
  kaesten(x, z, R, cb) {
    const x0 = Math.floor((x - R) / ZELLE), x1 = Math.floor((x + R) / ZELLE), z0 = Math.floor((z - R) / ZELLE), z1 = Math.floor((z + R) / ZELLE), seen = new Set();
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.grid.get(i + "," + j); if (!a) continue; for (const k of a) { if (seen.has(k)) continue; seen.add(k); const e = this.l[k], b = this.box(e), G = GEO[e[0]], y0 = this.hoehe(e); cb({ id: "b" + k, x: b.x, z: b.z, c: b.c, s: b.s, u0: -b.hx, u1: b.hx, v0: -b.hz, v1: b.hz, y0: y0 - 2, y1: y0 + (G && G.h ? G.h : 8) * (e[4] || 1) }); } }
  }
  hoehe(e) { const b = this.box(e), T = this.world.terrain; let h = Infinity; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((q) => { const x = b.x + q[0] * b.hx * b.c + q[1] * b.hz * b.s, z = b.z - q[0] * b.hx * b.s + q[1] * b.hz * b.c; h = Math.min(h, T.heightAt(x, z)); }); return h; }
  dazu(e) { this.l.push(e); const i = this.l.length - 1; this.zellen(this.box(e), (k) => { let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(i); }); this.dirty = true; }
  weg(x, z, r, nurStil) { const n0 = this.l.length; this.l = this.l.filter((e) => Math.hypot(e[1] - x, e[2] - z) > r || (nurStil && TYPEN[e[0]] && TYPEN[e[0]].stil !== nurStil)); if (this.l.length !== n0) { this.rasterNeu(); this.dirty = true; } return n0 - this.l.length; }
  count() { return this.l.length; }
  // Zeichnen: je Typ ein InstancedMesh (Typen laden bei Bedarf nach)
  neu() {
    this.dirty = false; const per = {}; this.l.forEach((e) => { (per[e[0]] || (per[e[0]] = [])).push(e); });
    const fehlt = Object.keys(per).filter((id) => !GEO[id] && TYPEN[id]);
    if (fehlt.length) Promise.all(fehlt.map((id) => typLaden(id))).then(() => { this.rasterNeu(); this.neu(); });
    const weg = (id) => { (this.meshes[id] || []).forEach((m) => { this.group.remove(m); m.dispose(); }); delete this.meshes[id]; if (this.cubes[id]) { this.group.remove(this.cubes[id]); this.cubes[id].dispose(); delete this.cubes[id]; } };
    Object.keys(this.lodD).forEach((id) => { if (!per[id]) { weg(id); delete this.lodD[id]; } });
    const M = new THREE.Matrix4(), C = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), I = new THREE.Quaternion();
    Object.keys(per).forEach((id) => {
      const G = GEO[id], T = TYPEN[id]; if (!G) return; const L = per[id], n = L.length;
      /* Matrizen je Eintrag einmal rechnen (Gelände-Pinsel ruft neu() jedes Bild auf): m = Modell, cm = Fern-Quader in Maßstab des Gebäudes */
      const D = { L: L, n: n, m: new Float32Array(n * 16), cm: T.teile ? new Float32Array(n * 16) : null, p: new Float32Array(n * 3), st: new Uint8Array(n).fill(255) };
      L.forEach((e, i) => {
        const s = e[4] || 1; Q.setFromAxisAngle(Y, (e[3] || 0) * DEG); V.set(e[1], this.hoehe(e) - 0.05, e[2]); S.set(s, s, s); M.compose(V, Q, S); M.toArray(D.m, i * 16); D.p[i * 3] = V.x; D.p[i * 3 + 1] = V.y; D.p[i * 3 + 2] = V.z;
        if (D.cm) { C.compose(new THREE.Vector3(G.cx, G.h / 2, G.cz), I, new THREE.Vector3(G.hx * 2, G.h, G.hz * 2)); C.premultiply(M); C.toArray(D.cm, i * 16); }
      });
      this.lodD[id] = D;
      if (T.teile) {
        if (this.cubes[id] && this.cubes[id].instanceMatrix.count < n) { this.group.remove(this.cubes[id]); this.cubes[id].dispose(); delete this.cubes[id]; }
        if (this.meshes[id] && this.meshes[id][0].instanceMatrix.count < n) { this.meshes[id].forEach((m) => { this.group.remove(m); m.dispose(); }); delete this.meshes[id]; }
        this.lodAn(id, true); return;
      }
      /* Europa: ohne LOD, ein Zeichenaufruf je Teil */
      if (this.meshes[id] && this.meshes[id][0].instanceMatrix.count < n) { this.meshes[id].forEach((m) => { this.group.remove(m); m.dispose(); }); delete this.meshes[id]; }
      const frisch = !this.meshes[id], ms = this.meshes[id] || G.teile.map((q) => new THREE.InstancedMesh(q.geo, q.mat, Math.ceil(n * 1.5) + 8));
      ms.forEach((m) => { m.count = n; m.instanceMatrix.array.set(D.m); m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); if (frisch) this.group.add(m); });
      if (frisch) this.meshes[id] = ms;
    });
  }
  // LOD der Büros (seit v0.25.2): bis BUERO_NAH (10000 m) das Modell, bis BUERO_AUS (24000 m) ein einfarbiger Quader (Maße × Maßstab des Gebäudes), darüber nichts. 2 % Hysterese.
  lodAn(id, force) {
    const D = this.lodD[id], G = GEO[id], T = TYPEN[id]; if (!D || !G || !T || !T.teile) return;
    const cam = this.world.engine.camera.position; let chg = !!force, need = false; const st = D.st, n = D.n;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(cam.x - D.p[i * 3], cam.y - D.p[i * 3 + 1], cam.z - D.p[i * 3 + 2]), prev = st[i]; let k;
      if (prev === 255) k = d > BUERO_AUS ? 2 : d > BUERO_NAH ? 1 : 0;
      else { k = prev; if (k === 0 && d > BUERO_NAH * 1.02) k = 1; else if (k >= 1 && d < BUERO_NAH * 0.98) k = 0; if (k === 1 && d > BUERO_AUS * 1.02) k = 2; else if (k === 2 && d < BUERO_AUS * 0.98) k = 1; }
      if (k !== prev) { st[i] = k; chg = true; } if (k === 0) need = true;
    }
    if (need && !G.teile) typLaden(id).then((R) => { if (R) this.lodAn(id, true); });   /* Modell erst laden, wenn eins näher als 10000 m ist; bis dahin Quader */
    if (!chg) return;
    const det = !!G.teile; let nd = 0, nc = 0;
    if (det && !this.meshes[id]) { this.meshes[id] = G.teile.map((q) => { const m = new THREE.InstancedMesh(q.geo, q.mat, Math.ceil(n * 1.5) + 8); m.castShadow = true; m.receiveShadow = true; this.group.add(m); return m; }); }
    if (!this.cubes[id]) { const c = new THREE.InstancedMesh(KUB, cubeMat(id, T.farbe), Math.ceil(n * 1.5) + 8); c.receiveShadow = true; this.group.add(c); this.cubes[id] = c; }
    const dms = this.meshes[id] || [], cm = this.cubes[id];
    for (let i = 0; i < n; i++) {
      const k = st[i];
      if (k === 0 && det) { const a = D.m.subarray(i * 16, i * 16 + 16); dms.forEach((m) => m.instanceMatrix.array.set(a, nd * 16)); nd++; }
      else if (k <= 1) { cm.instanceMatrix.array.set(D.cm.subarray(i * 16, i * 16 + 16), nc * 16); nc++; }
    }
    if (this.meshes[id]) this.meshes[id].forEach((m) => { m.count = nd; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
    cm.count = nc; cm.instanceMatrix.needsUpdate = true; cm.computeBoundingSphere();
  }
  toJSON() { return { v: 1, l: this.l.map((e) => [e[0], Math.round(e[1] * 10) / 10, Math.round(e[2] * 10) / 10, Math.round(e[3] * 10) / 10, Math.round((e[4] || 1) * 1000) / 1000]) }; }
  fromJSON(o) { this.l = o && Array.isArray(o.l) ? o.l.filter((e) => Array.isArray(e) && e.length >= 4) : []; this.rasterNeu(); this.neu(); }
  update() { if (this.dirty) { const t = performance.now(); if (t - (this.neuT || 0) > 120) { this.neuT = t; this.neu(); } return; }   /* v0.30.2: beim Gelände-Pinseln höchstens ~8× je Sekunde neu stellen (vorher jedes Bild, 14 000 Häuser) */ const t = performance.now(); if (t - this.lodN > 250) { this.lodN = t; Object.keys(this.lodD).forEach((id) => this.lodAn(id)); } }
}
// Pinsel: pro Aufruf „versuche“ Plätze im Kreis. Drehung = Grundwinkel + zufällig 0/90/180/270°, Typ nach Gewichten, Größe zufällig min…max.
export function bautenPinseln(B, s, x, z, versuche, rnd) {
  const S = STILE.find((q) => q.id === s.bstil) || STILE[0], gew = S.typen.map((T) => Math.max(0, (s.bw || {})[T.id] == null ? 50 : s.bw[T.id])), sum = gew.reduce((a, b) => a + b, 0);
  if (sum <= 0) return 0; let n = 0;
  for (let k = 0; k < versuche; k++) {
    const r = s.br * Math.sqrt(rnd()), a = rnd() * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    let w = rnd() * sum, ti = 0; while (ti < gew.length - 1 && w > gew[ti]) { w -= gew[ti]; ti++; }
    const T = S.typen[ti]; if (!GEO[T.id]) { typLaden(T.id); continue; }
    const smin = Math.min(s.bsmin, s.bsmax) / 100, smax = Math.max(s.bsmin, s.bsmax) / 100, e = [T.id, px, pz, ((s.brot || 0) + 90 * Math.floor(rnd() * 4)) % 360, smin + (smax - smin) * rnd()];
    if (B.frei(e, s.bgap)) { B.dazu(e); n++; }
  }
  if (n) B.world.veg.eraseWhere(x, z, s.br + 40, (vx, vz) => B.belegt(vx, vz, 0.8));   /* Bäume im Grundriss weg */
  return n;
}
export function stilLaden(stil) { const S = STILE.find((q) => q.id === stil); return Promise.all(S ? S.typen.map((T) => typLaden(T.id)) : []); }
