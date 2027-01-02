// ===== bauten.js · Gebäude aus Noahs Blender-Assets (.glb) zum Pinseln (seit v0.15) =====
// Stile = Häuser-Pakete („Häuser Europäisch“ seit v0.39.2 mit Haupt- und Fern-Modell, siehe euhaus.js). Neue Stile: Dateien nach eurofly/assets/haeuser/<stil>/ legen und unten in STILE eintragen.
// Jedes Haus wird beim Laden zu EINER Geometrie mit Farben je Punkt (aus den Material-Farben) zusammengefasst und dann mit Instancing
// gezeichnet: alle Kopien eines Haus-Typs = ein Zeichenaufruf. So gehen tausende Häuser.
// In der Map: world.bauten.l = [[typ, x, z, drehung°, maßstab], …] (Export als Feld „bauten“). Höhe = tiefste Ecke des Grundrisses im Gelände
// (Haus steckt am Hang etwas im Boden statt zu schweben). Kollision: Grundriss als gedrehtes Rechteck (+ Abstand), Raster-Suche je 50 m.
import { GQ } from "ef/grafikwerte.js";
import * as THREE from "three";
import { nachtMat, scheiben, fuellen } from "ef/nachtfenster.js";   /* nachts leuchtende Fenster (v0.77) */
import { L2, PR } from "ef/core.js";
import { BF, BF_BILD } from "ef/bueroform.js";   /* Hüllen der Büros für die Ferne (v0.72) */
import { SF } from "ef/stadtform.js";   /* die fünf Stadt-Stile (v0.78) */
import { stadtLaden, stadtDa } from "ef/stadtbau.js";
import { EU, EU_ALT, EU_DATEI, EU_MASS, euLod, euPasst } from "ef/euhaus.js";

const BASIS = "eurofly/assets/haeuser/";
export const STILE = [
  { id: "europa", n: L2("Häuser Europäisch", "European houses"), dir: "europa/", haus: true, typen: EU.map((_, i) => ({ id: "en" + (i + 1), n: L2("Haus " + (i + 1), "House " + (i + 1)), file: "Haeuser_Europa.glb" })) },   /* seit v0.39.2: 13 Häuser mit Fern-Modell, siehe euhaus.js */
  /* Büros (seit v0.25): Modelle mit Vertexfarben und Texturen, mehrere Materialien je Modell (teile: true → glbTeile statt glbLesen) */
  { id: "buero", n: L2("Büros", "Offices"), dir: "buero/", teile: true, typen: Array.from({ length: 20 }, (_, i) => i + 1).map((k) => ({ id: "bu" + k, n: L2("Büro " + k, "Office " + k), file: "Buero_" + (k < 10 ? "0" : "") + k + ".glb" })) },
  /* Stadt-Stile (seit v0.78): gepackt je Stil, siehe stadtbau.js. weit = welcher Regler der Grafik-Tabelle die Reichweite des vollen Modells bestimmt */
  { id: "boston", kurz: "bo", weit: "haus", n: L2("Boston Style", "Boston style"), e: "Boston" },
  { id: "hoch", kurz: "ho", weit: "buero", n: L2("Hochhäuser", "High-rises"), e: L2("Hochhaus", "High-rise") },
  { id: "platte", kurz: "pl", weit: "buero", n: L2("Plattenbau", "Prefab blocks"), e: L2("Plattenbau", "Prefab block") },
  { id: "indu1", kurz: "ia", weit: "buero", n: L2("Industrie 1", "Industry 1"), e: L2("Halle", "Hall") },
  { id: "indu2", kurz: "ib", weit: "buero", n: L2("Industrie 2", "Industry 2"), e: L2("Fabrik", "Factory") }
].map((S) => (S.kurz ? Object.assign(S, { stadt: true, typen: SF[S.id].map((D, i) => ({ id: S.kurz + (i + 1), n: { de: (S.e.de || S.e) + " " + (i + 1), en: (S.e.en || S.e) + " " + (i + 1) }, sf: D, nr: i, weit: S.weit })) }) : S));
/* v0.39.2: bis hausNah das Hauptmodell (höchstens etwa hausMax Häuser, in dichten Städten wird der Umkreis kleiner), bis hausMitte das Fern-Modell mit Fenstern, darüber das schlichte Fern-Modell */
export const TYPEN = {}; STILE.forEach((S) => S.typen.forEach((T) => { T.stil = S.id; T.teile = !!S.teile; T.stadt = !!S.stadt; T.url = S.stadt ? null : BASIS + S.dir + T.file; T.haus = !!S.haus; TYPEN[T.id] = T; }));
/* alte Haus-Typen aus gespeicherten Maps: bleiben gültig, werden mit den neuen Häusern gezeichnet */
Object.keys(EU_ALT).forEach((id) => { TYPEN[id] = { id: id, stil: "europa", haus: true, alt: true }; });

// ---------- .glb lesen (ohne Zusatz-Bibliothek): Knoten mit Drehung/Verschiebung/Maßstab, Dreiecke, Normalen, Material-Grundfarbe ----------
function glbDaten(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546C67) throw new Error("keine glb-Datei");
  let off = 12, json = null, bin = null;
  while (off < buf.byteLength) { const len = dv.getUint32(off, true), typ = dv.getUint32(off + 4, true); if (typ === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len))); else if (typ === 0x004E4942) bin = buf.slice(off + 8, off + 8 + len); off += 8 + len; }
  const J = json, acc = (i) => {
    const a = J.accessors[i], bv = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], C = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5122: Int16Array, 5121: Uint8Array, 5120: Int8Array }[a.componentType], teiler = a.normalized ? { 5123: 65535, 5122: 32767, 5121: 255, 5120: 127 }[a.componentType] || 1 : 1;
    const stride = bv.byteStride ? bv.byteStride / C.BYTES_PER_ELEMENT : n, src = new C(bin, (bv.byteOffset || 0) + (a.byteOffset || 0), (a.count - 1) * stride + n), out = new Float32Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) out[k * n + j] = src[k * stride + j] / teiler;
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
/* nur (v0.39.2): bei einer Datei mit mehreren Modellen nur dieser Wurzelknoten; buf darf dann auch das Ergebnis von glbDaten sein */
export function glbTeile(buf, nur) {
  const { J, bin, acc } = buf.J ? buf : glbDaten(buf), per = new Map(), P = new THREE.Vector3(), N = new THREE.Vector3(), nm = new THREE.Matrix3();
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
  (nur == null ? sc.nodes : [sc.nodes[nur]]).forEach((ni) => knoten(ni, new THREE.Matrix4()));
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
  const M = MATC[k] = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex || null, roughness: T.glas ? Math.max(T.rau, 0.28) : Math.max(T.rau, 0.45), metalness: T.glas ? 0 : Math.min(T.met, 0.15), side: T.zwei ? THREE.DoubleSide : THREE.FrontSide }); return T.glas ? nachtMat(M) : M;
}
// Fertiges mehrteiliges Modell (seit v0.25.1 auch für Objekte): glbTeile + Texturen entschlüsseln + geteilte Materialien → Promise { teile: [{ geo, mat }], bb }
export function glbFertig(buf, nur) {
  const R = glbTeile(buf, nur), bb = new THREE.Box3(); R.teile.forEach((q) => { bb.union(q.geo.boundingBox); if (q.glas) scheiben(q.geo); });
  return Promise.all(R.teile.map((q) => (q.bild ? texFuer(q.bild) : Promise.resolve(null)).then((tex) => ({ geo: q.geo, mat: matFuer(q, tex), glas: q.glas })))).then((teile) => ({ teile: teile, bb: bb }));
}
const GEO = {}, LADEN = {};
/* Büros (teile: true) sind sofort mit Maßen da (Stellen, Kollision, Pinsel); das volle Modell lädt erst, wenn ein Gebäude näher als this.nah kommt. v0.72: Maße des Baukörpers ohne Antenne */
STILE.forEach((S) => { if (S.teile) S.typen.forEach((T, i) => { const D = BF[i + 1]; if (!D) return; const b = D.b; T.farbe = D.f; T.huelle = D; GEO[T.id] = { teile: null, hx: (b[1] - b[0]) / 2, hz: (b[4] - b[3]) / 2, cx: (b[1] + b[0]) / 2, cz: (b[4] + b[3]) / 2, h: b[2] }; }); });
/* Stadt-Stile: Maße sofort bekannt. Schornsteine zählen zum Grundriss (Abstand zu Nachbarn), haben aber ihre eigene Höhe (G.z) */
STILE.forEach((S) => { if (S.stadt) S.typen.forEach((T) => { const b = T.sf.b.slice(); T.farbe = T.sf.f; (T.sf.z || []).forEach((q) => { b[0] = Math.min(b[0], q[0]); b[1] = Math.max(b[1], q[1]); b[3] = Math.min(b[3], q[3]); b[4] = Math.max(b[4], q[4]); }); GEO[T.id] = { teile: null, hx: (b[1] - b[0]) / 2, hz: (b[4] - b[3]) / 2, cx: (b[1] + b[0]) / 2, cz: (b[4] + b[3]) / 2, h: b[2], k: T.sf.b, z: T.sf.z || null, hm: Math.max(b[2], ...(T.sf.z || []).map((q) => q[2])) }; }); });
/* Hülle eines Büros (v0.72): 26 bis 132 Dreiecke mit fotografierter Fassade statt 2.600 bis 38.000. Alle Hüllen teilen sich ein Bild und ein Material */
const HUELLE = {}; let HMAT = null, HMATW = null;
function huelleMat() {
  return HMATW || (HMATW = fetch(BASIS + "buero/" + BF_BILD[0] + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b)).then((bm) => {
    const t = new THREE.Texture(bm); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return (HMAT = nachtMat(new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: 0.6, metalness: 0 })));
  }).catch((e) => { console.warn("Fassaden der Büros nicht geladen", e); return null; }));
}
function huelleGeo(T) {
  if (HUELLE[T.id]) return HUELLE[T.id]; const R = [[1, 0, 0, 0, 0, -1, 0, 1, 0], [-1, 0, 0, 0, 0, 1, 0, 1, 0], [0, 0, 1, 1, 0, 0, 0, 1, 0], [0, 0, -1, -1, 0, 0, 0, 1, 0], [0, 1, 0, 1, 0, 0, 0, 0, -1], [0, -1, 0, 1, 0, 0, 0, 0, 1]], P = [], N = [], C = [], U = [], I = [], E = 0.03;   /* je Richtung: Normale, Achse rechts, Achse oben. E: Flächen überlappen 3 cm, damit keine Ritzen bleiben */
  T.huelle.q.forEach((q) => { const r = R[q[0]], w = q[4] / 2 + E, h = q[5] / 2 + E, o = P.length / 3; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((e) => { for (let k = 0; k < 3; k++) { P.push(q[1 + k] + r[3 + k] * e[0] * w + r[6 + k] * e[1] * h); } N.push(r[0], r[1], r[2]); C.push(1, 1, 1); U.push((q[6] + (e[0] > 0 ? q[8] : 0)) / BF_BILD[1], (q[7] + (e[1] > 0 ? 0 : q[9])) / BF_BILD[2]); }); I.push(o, o + 1, o + 2, o, o + 2, o + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return (HUELLE[T.id] = fuellen(g, 4));
}
/* Häuser: Maße sofort bekannt, Fern-Modell wird gerechnet; die Hauptmodelle lädt hausLaden() einmal, sobald ein Haus in die Nähe kommt */
EU.forEach((H, i) => { const m = EU_MASS; GEO["en" + (i + 1)] = { teile: null, hx: (H.b[1] - H.b[0]) / 2 * m, hz: (H.b[4] - H.b[3]) / 2 * m, cx: 0, cz: 0, h: H.b[2] * m }; });
let HAUS = null, HAUSW = null; const HLOD = [];
/* Zwischenstufe: Fern-Modell + die Glasscheiben des Hauptmodells, 24 cm nach außen auf die Wand gesetzt (rund 270 Dreiecke) */
const HMIT = [];
function hausMitte(i) {
  if (HMIT[i]) return HMIT[i]; const L = hausLod(i), P = Array.from(L.attributes.position.array), N = Array.from(L.attributes.normal.array), C = Array.from(L.attributes.color.array), F = new Array(P.length / 3).fill(0);
  HAUS[i].teile.filter((q) => q.glas).forEach((q) => { const g = q.geo, p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array; for (let k = 0; k < p.length; k += 3) { P.push(p[k] + n[k] * 0.24, p[k + 1], p[k + 2] + n[k + 2] * 0.24); N.push(n[k], n[k + 1], n[k + 2]); C.push(c[k], c[k + 1], c[k + 2]); F.push(g.attributes.aFe ? g.attributes.aFe.array[k / 3] : 0); } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("aFe", new THREE.Float32BufferAttribute(F, 1)); return (HMIT[i] = [{ geo: g, mat: MAT }]);
}
const hausLod = (i) => HLOD[i] || (HLOD[i] = fuellen(euLod(i), 3));
export function hausLaden() {
  return HAUSW || (HAUSW = fetch(BASIS + EU_DATEI + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => { const D = glbDaten(b); return Promise.all(EU.map((_, i) => glbFertig(D, i))); }).then((L) => (HAUS = L)).catch((e) => { console.warn("Häuser nicht geladen", e); return null; }));
}
export function typLaden(id) {
  if (TYPEN[id] && TYPEN[id].haus) return Promise.resolve(GEO[id] || null);
  if (TYPEN[id] && TYPEN[id].stadt) return stadtLaden(TYPEN[id].stil).then(() => GEO[id]);
  if (LADEN[id]) return LADEN[id]; const T = TYPEN[id]; if (!T) return Promise.resolve(null);
  return (LADEN[id] = fetch(T.url + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => {
    const info = (bb, teile) => (GEO[id] = { teile: teile, hx: (bb.max.x - bb.min.x) / 2, hz: (bb.max.z - bb.min.z) / 2, cx: (bb.max.x + bb.min.x) / 2, cz: (bb.max.z + bb.min.z) / 2, h: bb.max.y });
    if (!T.teile) { const g = geoPutzen(glbLesen(b)); return info(g.boundingBox, [{ geo: g, mat: MAT }]); }
    return glbFertig(b).then((R) => { const G = GEO[id]; if (!G) return info(R.bb, R.teile); G.teile = R.teile; return G; });   /* Maße bleiben die des Baukörpers (v0.72), vorher zählte die Antenne mit */
  }).catch((e) => { console.warn("Haus " + id + " nicht geladen", e); return null; }));
}
export const typInfo = (id) => GEO[id] || null;

const MAT = nachtMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }));
const KUB = new THREE.BoxGeometry(1, 1, 1), CUBM = {};
const cubeMat = (id, c) => CUBM[id] || (CUBM[id] = new THREE.MeshLambertMaterial({ color: c || "#999999" }));
const ZELLE = 50, DEG = Math.PI / 180, BLOCK = 3072;   /* Suchraster (m) · Zeichen- und Speicher-Block (m, seit v0.39) */
const zk = (i, j) => (i + 4096) * 8192 + j + 4096, blk = (x, z) => (Math.floor(x / BLOCK) + 64) * 128 + Math.floor(z / BLOCK) + 64;
let ENR = 0; const LEER = [];
/* Seit v0.39 in Blöcken: Jeder Haus-Typ hat je Block (3 × 3 km) ein eigenes Mesh (Gruppe). Neue Häuser hängen sich nur an ihre Gruppe an, beim Löschen wird nur diese Gruppe neu
   gestellt, und Blöcke außerhalb des Bildes zeichnet die Grafikkarte gar nicht. Büros (wenige, aber große Modelle mit LOD) bleiben eine Gruppe je Typ.
   Das Suchraster hält die Einträge selbst statt ihrer Nummern. Eintrag e = [typ, x, z, drehung, maßstab], e.y = gemerkte Bodenhöhe, e.nr = Kennung. */
export class Bauten {
  constructor(world) { this.world = world; this.l = []; this.group = new THREE.Group(); world.engine.scene.add(this.group); this.gr = new Map(); this.schmutz = new Set(); this.lodN = 0; this.grid = new Map(); this.ver = 0; this.vm = 0; this.sv = new Set(); this.stufe(); this.sicht = 1e9; this.warten = new Set(); this.det = [[], []]; this.detNeu = new Set(); this.dekod = new Map(); this.stF = 1; }
  /* Haus auf seinem Platz (gemerkt am Eintrag), null bei Büros */
  haus(e) { const T = TYPEN[e[0]]; return T && T.haus ? e.f || (e.f = euPasst(e)) : null; }
  hoch(e) { const F = this.haus(e), G = GEO[e[0]]; return F ? F.h : (G && G.h ? G.h : 8) * (e[4] || 1); }
  // Grundriss eines Eintrags: Mitte, halbe Seiten (mit Maßstab), Richtung
  box(e, gap) {
    const F = this.haus(e); if (F) { const a = F.a * DEG, g = (gap || 0) / 2; return { x: e[1], z: e[2], hx: F.hx + g, hz: F.hz + g, c: Math.cos(a), s: Math.sin(a) }; }
    const G = GEO[e[0]] || { hx: 5, hz: 5, cx: 0, cz: 0 }, s = e[4] || 1, a = (e[3] || 0) * DEG, c = Math.cos(a), si = Math.sin(a), g = (gap || 0) / 2;
    return { x: e[1] + (G.cx * c + G.cz * si) * s, z: e[2] + (-G.cx * si + G.cz * c) * s, hx: G.hx * s + g, hz: G.hz * s + g, c: c, s: si };
  }
  zellen(b, fn) { const r = Math.hypot(b.hx, b.hz), x0 = Math.floor((b.x - r) / ZELLE), x1 = Math.floor((b.x + r) / ZELLE), z0 = Math.floor((b.z - r) / ZELLE), z1 = Math.floor((b.z + r) / ZELLE); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) fn(zk(i, j)); }
  rasterDazu(e) { e.zk = []; this.zellen(this.box(e), (k) => { let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(e); e.zk.push(k); }); }
  rasterWeg(e) { (e.zk || []).forEach((k) => { const a = this.grid.get(k), i = a ? a.indexOf(e) : -1; if (i >= 0) { a.splice(i, 1); if (!a.length) this.grid.delete(k); } }); e.zk = null; }
  rasterNeu() { this.grid = new Map(); this.l.forEach((e) => this.rasterDazu(e)); }
  // Zwei gedrehte Rechtecke überlappen? (Trennachsen-Test)
  static ueber(A, B) {
    const ax = [[A.c, -A.s], [A.s, A.c], [B.c, -B.s], [B.s, B.c]], dx = B.x - A.x, dz = B.z - A.z;
    const proj = (R, u) => R.hx * Math.abs(u[0] * R.c - u[1] * R.s) + R.hz * Math.abs(u[0] * R.s + u[1] * R.c);
    for (const u of ax) if (Math.abs(dx * u[0] + dz * u[1]) > proj(A, u) + proj(B, u)) return false;
    return true;
  }
  /* amNetz (v0.77): Haus wird gerade an eine Stadtstraße gestellt, der Abstand dorthin ist schon geprüft */
  frei(e, gap, amNetz) {
    const b = this.box(e, gap); let ok = true;
    this.zellen(b, (k) => { if (!ok) return; const a = this.grid.get(k); if (a) for (const q of a) { if (Bauten.ueber(b, this.box(q, gap))) { ok = false; return; } } });
    if (!ok) return false;
    const W = this.world, ec = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]];   /* nicht auf Straßen/Landebahn */
    for (const q of ec) { const x = b.x + q[0] * b.hx * b.c + q[1] * b.hz * b.s, z = b.z - q[0] * b.hx * b.s + q[1] * b.hz * b.c; if ((amNetz ? W.roadDist0(x, z) : W.roadDist(x, z)) < gap * 0.5 + 1) return false; }
    return amNetz || !W.netz.bb || this.netzAb(b) > 0.5;
  }
  /* kleinster Abstand eines Grundrisses zum Rand der Stadtstraßen (v0.77): Umfang in 4-m-Schritten */
  netzAb(b) { const N = this.world.netz, n = Math.max(1, Math.ceil(b.hx / 2)), m = Math.max(1, Math.ceil(b.hz / 2)); let d = 1e9; const p = (u, v) => { d = Math.min(d, N.dist(b.x + u * b.c + v * b.s, b.z - u * b.s + v * b.c)); }; for (let i = -n; i <= n; i++) { p(b.hx * i / n, b.hz); p(b.hx * i / n, -b.hz); } for (let i = -m; i <= m; i++) { p(b.hx, b.hz * i / m); p(-b.hx, b.hz * i / m); } p(0, 0); return d; }
  // Steht (x, z) in einem Haus? (Vegetation, Flugzeug)
  belegt(x, z, rand, y) {
    const a = this.grid.get(zk(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!a) return false;
    for (const e of a) { const b = this.box(e, (rand || 0) * 2), dx = x - b.x, dz = z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c; if (Math.abs(u) <= b.hx && Math.abs(v) <= b.hz) { if (y == null) return true; if (y < this.hoehe(e) + this.hoch(e)) return true; if (this.schlote(e).some((q) => u >= q[0] - (rand || 0) && u <= q[1] + (rand || 0) && v >= q[3] - (rand || 0) && v <= q[4] + (rand || 0) && y < this.hoehe(e) + q[2])) return true; } }
    return false;
  }
  /* Schornsteine (v0.78) in den Achsen des Grundriss-Kastens, mit Maßstab */
  schlote(e) { const G = GEO[e[0]]; if (!G || !G.z) return LEER; const s = e[4] || 1; return G.z.map((q) => [(q[0] - G.cx) * s, (q[1] - G.cx) * s, q[2] * s, (q[3] - G.cz) * s, (q[4] - G.cz) * s]); }
  /* Kästen im Umkreis R für das Schadensmodell (v0.35): gedrehte Rechtecke mit Boden- und Dachhöhe. Achse u = (c, −s), v = (s, c) wie in belegt() */
  kaesten(x, z, R, cb) {
    const x0 = Math.floor((x - R) / ZELLE), x1 = Math.floor((x + R) / ZELLE), z0 = Math.floor((z - R) / ZELLE), z1 = Math.floor((z + R) / ZELLE), seen = new Set();
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.grid.get(zk(i, j)); if (!a) continue; for (const e of a) { if (seen.has(e)) continue; seen.add(e); const b = this.box(e), y0 = this.hoehe(e), G = GEO[e[0]], s = e[4] || 1, K = G && G.z ? [(G.k[0] - G.cx) * s, (G.k[1] - G.cx) * s, (G.k[3] - G.cz) * s, (G.k[4] - G.cz) * s] : [-b.hx, b.hx, -b.hz, b.hz]; cb({ id: "b" + (e.nr || (e.nr = ++ENR)), x: b.x, z: b.z, c: b.c, s: b.s, u0: K[0], u1: K[1], v0: K[2], v1: K[3], y0: y0 - 2, y1: y0 + this.hoch(e) }); this.schlote(e).forEach((q, i) => cb({ id: "b" + e.nr + "s" + i, x: b.x, z: b.z, c: b.c, s: b.s, u0: q[0], u1: q[1], v0: q[3], v1: q[4], y0: y0 - 2, y1: y0 + q[2] })); } }
  }
  hoehe(e) { if (e.y != null) return e.y; const b = this.box(e), T = this.world.terrain; let h = Infinity; [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((q) => { const x = b.x + q[0] * b.hx * b.c + q[1] * b.hz * b.s, z = b.z - q[0] * b.hx * b.s + q[1] * b.hz * b.c; h = Math.min(h, T.heightAt(x, z)); }); return (e.y = h); }
  // ---------- Gruppen ----------
  gruppe(e, neu) {
    const T = TYPEN[e[0]], F = this.haus(e), id = F ? "h" + F.i : e[0], b = T && (T.teile || T.stadt) ? -1 : blk(e[1], e[2]), k = id + "|" + b; let g = this.gr.get(k);
    if (!g && neu) this.gr.set(k, (g = { k: k, id: id, h: F ? F.i : -1, b: b, L: [], ab: 0, ms: null, cube: null, cx: (Math.floor(e[1] / BLOCK) + 0.5) * BLOCK, cz: (Math.floor(e[2] / BLOCK) + 0.5) * BLOCK })); return g;
  }
  rein(e) { const g = this.gruppe(e, true); g.ab = Math.min(g.ab, g.L.length); g.L.push(e); this.schmutz.add(g); this.rasterDazu(e); this.sv.add(blk(e[1], e[2])); }
  raus(E) { const gs = new Map(); E.forEach((e) => { this.rasterWeg(e); this.sv.add(blk(e[1], e[2])); const g = this.gruppe(e); if (g) { let S = gs.get(g); if (!S) gs.set(g, (S = new Set())); S.add(e); } }); gs.forEach((S, g) => { g.L = g.L.filter((e) => !S.has(e)); g.ab = 0; this.schmutz.add(g); }); }
  dazu(e) { this.l.push(e); this.rein(e); this.ver = ++this.vm; }
  weg(x, z, r, nurStil) {
    const E = new Set(); for (let i = Math.floor((x - r) / ZELLE); i <= Math.floor((x + r) / ZELLE); i++) for (let j = Math.floor((z - r) / ZELLE); j <= Math.floor((z + r) / ZELLE); j++) { const a = this.grid.get(zk(i, j)); if (a) a.forEach((e) => { if (Math.hypot(e[1] - x, e[2] - z) <= r && !(nurStil && TYPEN[e[0]] && TYPEN[e[0]].stil !== nurStil)) E.add(e); }); }
    if (!E.size) return 0; this.raus(E); this.l = this.l.filter((e) => !E.has(e)); this.ver = ++this.vm; return E.size;
  }
  count() { return this.l.length; }
  /* Rückgängig (v0.39): Stand = Liste der Einträge (Einträge selbst ändern sich nie) */
  stand() { if (!this._st || this._st.ver !== this.ver) this._st = { ver: this.ver, l: this.l.slice() }; return this._st; }
  holen(S) { if (S.ver === this.ver) return; const A = new Set(this.l), B = new Set(S.l), w = this.l.filter((e) => !B.has(e)); if (w.length) this.raus(new Set(w)); S.l.forEach((e) => { if (!A.has(e)) { e.y = null; this.rein(e); } }); this.l = S.l.slice(); this.ver = S.ver; this._st = S; }
  /* Gelände geändert: Höhen im Rechteck (Meter) bzw. überall neu */
  boxNeu(x0, z0, x1, z1) { this.gr.forEach((g) => { if (g.b >= 0 && (g.cx + BLOCK / 2 < x0 || g.cx - BLOCK / 2 > x1 || g.cz + BLOCK / 2 < z0 || g.cz - BLOCK / 2 > z1)) return; let da = false; g.L.forEach((e) => { if (e[1] > x0 - 60 && e[1] < x1 + 60 && e[2] > z0 - 60 && e[2] < z1 + 60) { e.y = null; da = true; } }); if (da) { g.ab = 0; this.schmutz.add(g); } }); }
  alleNeu() { this.l.forEach((e) => { e.y = null; }); this.gr.forEach((g) => { g.ab = 0; this.schmutz.add(g); }); }
  set dirty(v) { if (v) this.alleNeu(); }
  get dirty() { return this.schmutz.size > 0; }
  // ---------- Häuser (v0.39.2) ----------
  /* Gruppe = ein Haus-Modell in einem Block. Fern-Modell: ein Netz je Gruppe. Nahe Häuser (Zwischenstufe und Hauptmodell): je Modell ein Satz Netze für alle zusammen */
  hausNeu(g) {
    const L = g.L, n = L.length; if (g.nahN) this.detNeu.add(g.h);
    if (!n) { if (g.lod) { this.group.remove(g.lod); g.lod.dispose(); g.lod = null; } g.D = null; this.gr.delete(g.k); return; }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), B = new THREE.Box3(), D = { n: n, m: new Float32Array(n * 16), p: new Float32Array(n * 3), st: new Uint8Array(n) };
    L.forEach((e, i) => { const F = this.haus(e), a = F.a * DEG, c = Math.cos(a), s = Math.sin(a), y = this.hoehe(e) - 0.05; Q.setFromAxisAngle(Y, a); V.set(e[1] - (F.cx * c + F.cz * s), y, e[2] - (-F.cx * s + F.cz * c)); S.set(F.sx, F.sy, F.sz); M.compose(V, Q, S).toArray(D.m, i * 16); D.p[i * 3] = e[1]; D.p[i * 3 + 1] = y; D.p[i * 3 + 2] = e[2]; B.expandByPoint(V); });
    g.D = D; g.kasten = B;
    if (g.lod && g.lod.instanceMatrix.count < n) { this.group.remove(g.lod); g.lod.dispose(); g.lod = null; }
    if (!g.lod) { const m = g.lod = new THREE.InstancedMesh(hausLod(g.h), MAT, Math.ceil(n * 1.3) + 8); m.castShadow = true; m.receiveShadow = true; this.group.add(m); }
    const sp = g.lod.boundingSphere || (g.lod.boundingSphere = new THREE.Sphere()); B.getBoundingSphere(sp); sp.radius += 40; this.hausTeilen(g, true);
  }
  /* Häuser dieser Gruppe verteilen: st 0 = fern, 1 = Zwischenstufe, 2 = Hauptmodell (4 % Hysterese, damit nichts hin und her springt) */
  hausTeilen(g, force) {
    const D = g.D; if (!D) return; const cam = this.world.engine.camera.position, R2 = Math.min(this.nahR, this.hausNah), R1 = this.hausMitte, B = g.kasten, dx = Math.max(0, B.min.x - cam.x, cam.x - B.max.x), dz = Math.max(0, B.min.z - cam.z, cam.z - B.max.z), fern = dx * dx + dz * dz > R1 * R1 * 1.1;
    if (fern && !g.nahN && !force) return; let chg = !!force, nah = 0;
    if (!fern && !HAUS) hausLaden();
    for (let i = 0; i < D.n; i++) {
      let k = 0; if (!fern && HAUS) { const x = cam.x - D.p[i * 3], y = cam.y - D.p[i * 3 + 1], z = cam.z - D.p[i * 3 + 2], d = Math.sqrt(x * x + y * y + z * z), a = D.st[i]; k = d < R2 * (a === 2 ? 1.04 : 1) ? 2 : d < R1 * (a ? 1.04 : 1) ? 1 : 0; }
      if (k !== D.st[i]) { D.st[i] = k; chg = true; } if (k) nah++;
    }
    if (!chg) return; if (nah || g.nahN) this.detNeu.add(g.h); g.nahN = nah;
    const A = g.lod.instanceMatrix; let o = 0; for (let i = 0; i < D.n; i++) if (!D.st[i]) A.array.set(D.m.subarray(i * 16, i * 16 + 16), o++ * 16); g.lod.count = o; A.needsUpdate = true;
  }
  /* nahe Häuser neu stellen, wo sich etwas geändert hat; danach den Umkreis der Hauptmodelle an die Dichte anpassen */
  hausNahe() {
    if (!HAUS) return; if (this.detNeu.size) { const nr = this.detNeu; this.detNeu = new Set(); const V = new THREE.Vector3();
      nr.forEach((h) => { const G = []; this.gr.forEach((g) => { if (g.h === h && g.nahN) G.push(g); });
        [1, 2].forEach((st) => {
          const T = this.det[st - 1]; let n = 0; G.forEach((g) => { for (let i = 0; i < g.D.n; i++) if (g.D.st[i] === st) n++; }); let d = T[h];
          if (d && d.cap < n) { d.ms.forEach((m) => { this.group.remove(m); m.dispose(); }); d = T[h] = null; }
          if (!d) { if (!n) return; const cap = Math.ceil(n * 1.5) + 16, A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); A.setUsage(THREE.DynamicDrawUsage); d = T[h] = { cap: cap, A: A, ms: (st === 2 ? HAUS[h].teile : hausMitte(h)).map((q) => { const m = new THREE.InstancedMesh(q.geo, q.mat, 0); m.instanceMatrix = A; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); this.group.add(m); return m; }) }; }
          let o = 0; const B = new THREE.Box3(); G.forEach((g) => { const D = g.D; for (let i = 0; i < D.n; i++) if (D.st[i] === st) { d.A.array.set(D.m.subarray(i * 16, i * 16 + 16), o++ * 16); B.expandByPoint(V.set(D.p[i * 3], D.p[i * 3 + 1], D.p[i * 3 + 2])); } });
          d.n = o; d.A.needsUpdate = true; d.ms.forEach((m) => { m.count = o; m.visible = o > 0; if (o) { B.getBoundingSphere(m.boundingSphere); m.boundingSphere.radius += 40; } });
        }); }); }
    const N = this.det[1].reduce((a, d) => a + (d ? d.n || 0 : 0), 0); if (N > this.hausMax) this.nahR = Math.max(120, this.nahR * Math.max(0.6, Math.sqrt(this.hausMax * 0.9 / N))); else if (N < this.hausMax * 0.7 && this.nahR < this.hausNah) this.nahR = Math.min(this.hausNah, this.nahR * 1.06);
  }
  /* Reichweiten aus der Grafik-Tabelle (v0.71). nah/hausNah setzt der Map-Editor kleiner */
  stufe() { this.nah = GQ.bueroV; this.bueroAus = GQ.bueroW; this.hausNah = this.nahR = GQ.hausN; this.hausMitte = Math.max(GQ.hausM, GQ.hausN); this.hausMax = GQ.hausX; }
  mWeg(g) { if (g.st) { g.st.forEach((m) => { if (m) { this.group.remove(m); m.dispose(); } }); g.st = null; } if (g.lod) { this.group.remove(g.lod); g.lod.dispose(); g.lod = null; if (g.nahN) this.detNeu.add(g.h); g.nahN = 0; } if (g.ms) { g.ms.forEach((m) => { this.group.remove(m); m.dispose(); }); g.ms = null; } if (g.cube) { this.group.remove(g.cube); g.cube.dispose(); g.cube = null; } g.D = null; }
  /* geänderte Gruppen neu stellen */
  neu() {
    const M = new THREE.Matrix4(), C = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), I = new THREE.Quaternion();
    this.schmutz.forEach((g) => {
      const T = TYPEN[g.id], G = GEO[g.id], L = g.L, n = L.length;
      if (g.h >= 0) { this.hausNeu(g); return; }
      if (!n) { this.mWeg(g); this.gr.delete(g.k); return; } if (!T) return;
      if (!G) { if (!this.warten.has(g.id)) { this.warten.add(g.id); typLaden(g.id).then(() => { this.warten.delete(g.id); if (!GEO[g.id]) return; this.gr.forEach((q) => { if (q.id !== g.id) return; q.L.forEach((e) => { e.y = null; this.rasterWeg(e); this.rasterDazu(e); }); q.ab = 0; this.schmutz.add(q); }); }); } return; }
      const mat = (e) => { const s = e[4] || 1; Q.setFromAxisAngle(Y, (e[3] || 0) * DEG); V.set(e[1], this.hoehe(e) - 0.05, e[2]); S.set(s, s, s); return M.compose(V, Q, S); };
      if (T.stadt) {
        const D = { n: n, m: new Float32Array(n * 16), cm: new Float32Array(n * 16), p: new Float32Array(n * 3), s: new Float32Array(n), st: new Uint8Array(n).fill(255) };
        L.forEach((e, i) => { D.s[i] = e[4] || 1; mat(e).toArray(D.m, i * 16); D.p[i * 3] = V.x; D.p[i * 3 + 1] = V.y; D.p[i * 3 + 2] = V.z; C.compose(new THREE.Vector3(G.cx, G.h / 2, G.cz), I, new THREE.Vector3(G.hx * 2, G.h, G.hz * 2)).premultiply(M).toArray(D.cm, i * 16); });
        g.D = D; this.lodStadt(g, true); return;
      }
      if (T.teile) {   /* Büros: Matrizen für Modell und Hülle (m) und Quader (cm) */
        const D = { n: n, m: new Float32Array(n * 16), cm: new Float32Array(n * 16), p: new Float32Array(n * 3), s: new Float32Array(n), st: new Uint8Array(n).fill(255) };
        L.forEach((e, i) => { D.s[i] = e[4] || 1; mat(e).toArray(D.m, i * 16); D.p[i * 3] = V.x; D.p[i * 3 + 1] = V.y; D.p[i * 3 + 2] = V.z; C.compose(new THREE.Vector3(G.cx, G.h / 2, G.cz), I, new THREE.Vector3(G.hx * 2, G.h, G.hz * 2)).premultiply(M).toArray(D.cm, i * 16); });
        if ((g.cube && g.cube.instanceMatrix.count < n) || (g.ms && g.ms[0].instanceMatrix.count < n)) this.mWeg(g);
        g.D = D; this.lodAn(g, true); return;
      }
      let ab = Math.min(g.ab, n); if (g.ms && g.ms[0].instanceMatrix.count < n) this.mWeg(g);
      if (!g.ms) { ab = 0; const A = new THREE.InstancedBufferAttribute(new Float32Array((Math.ceil(n * 1.3) + 12) * 16), 16); g.ms = G.teile.map((q) => { const m = new THREE.InstancedMesh(q.geo, q.mat, 0); m.instanceMatrix = A; m.castShadow = true; m.receiveShadow = true; this.group.add(m); return m; }); g.neu = true; }
      const A = g.ms[0].instanceMatrix, B = g.kugel && ab ? g.kugel : (g.kugel = new THREE.Box3());
      if (!ab) B.makeEmpty(); for (let i = ab; i < n; i++) { mat(L[i]).toArray(A.array, i * 16); B.expandByPoint(V); }
      A.clearUpdateRanges && A.clearUpdateRanges(); if (ab && A.addUpdateRange && !g.neu) A.addUpdateRange(ab * 16, (n - ab) * 16); g.neu = false; A.needsUpdate = true; g.ab = n;
      g.ms.forEach((m) => { m.count = n; const s = m.boundingSphere || (m.boundingSphere = new THREE.Sphere()); B.getBoundingSphere(s); s.radius += 60; });
    });
    this.schmutz.clear();
  }
  // LOD der Büros: bis this.nah das volle Modell, bis this.bueroAus die Hülle mit Fassade (v0.72, vorher ein einfarbiger Quader), darüber nichts. 3 % Hysterese. Solange das Fassaden-Bild noch lädt, steht der Quader.
  lodAn(g, force) {
    const D = g.D, G = GEO[g.id], T = TYPEN[g.id]; if (!D || !G) return; const NAH = this.nah, AUS = Math.min(this.bueroAus, this.sicht);
    const cam = this.world.engine.camera.position; let chg = !!force, need = false; const st = D.st, n = D.n, p = D.p;
    for (let i = 0; i < n; i++) {
      const y0 = p[i * 3 + 1], y1 = y0 + G.h * D.s[i], dy = cam.y < y0 ? y0 - cam.y : cam.y > y1 ? cam.y - y1 : 0, dx = cam.x - p[i * 3], dz = cam.z - p[i * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), prev = st[i], k = d < NAH * (prev === 0 ? 1.03 : 1) ? 0 : d < AUS * (prev === 1 ? 1.03 : 1) ? 1 : 2;
      if (k !== prev) { st[i] = k; chg = true; } if (k === 0) need = true;
    }
    if (need && !G.teile) typLaden(g.id).then((R) => { if (R && g.D) this.lodAn(g, true); });   /* Modell erst laden, wenn eins nahe ist; bis dahin die Hülle */
    if (!HMAT && T.huelle && !HMATW) huelleMat().then(() => { this.gr.forEach((q) => { if (q.b < 0 && q.D && TYPEN[q.id].teile) { if (q.cube) { this.group.remove(q.cube); q.cube.dispose(); q.cube = null; } this.lodAn(q, true); } }); });
    if (!chg) return;
    const det = !!G.teile, cap = Math.ceil(n * 1.5) + 8, hu = !!(HMAT && T.huelle), V = new THREE.Vector3(); let nd = 0, nc = 0;
    if (det && !g.ms) { const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); A.setUsage(THREE.DynamicDrawUsage); g.ms = G.teile.map((q) => { const m = new THREE.InstancedMesh(q.geo, q.mat, 0); m.instanceMatrix = A; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); this.group.add(m); return m; }); }
    if (!g.cube) { const c = g.cube = new THREE.InstancedMesh(hu ? huelleGeo(T) : KUB, hu ? HMAT : cubeMat(g.id, T.farbe), cap); c.castShadow = hu; c.receiveShadow = true; c.boundingSphere = new THREE.Sphere(); this.group.add(c); }
    const dms = g.ms || [], cm = g.cube, A = det ? dms[0].instanceMatrix : null, W = hu ? D.m : D.cm, Bd = new THREE.Box3(), Bc = new THREE.Box3();
    for (let i = 0; i < n; i++) {
      const k = st[i]; if (k > 1) continue; V.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      if (k === 0 && det) { A.array.set(D.m.subarray(i * 16, i * 16 + 16), nd++ * 16); Bd.expandByPoint(V); } else { cm.instanceMatrix.array.set(W.subarray(i * 16, i * 16 + 16), nc++ * 16); Bc.expandByPoint(V); }
    }
    const rand = 1.6 * (G.h + Math.hypot(G.hx, G.hz) + 90);   /* Größe des Hauses (mit Maßstab und Antenne) um die Standpunkte herum */
    if (A) A.needsUpdate = true; dms.forEach((m) => { m.count = nd; m.visible = nd > 0; if (nd) { Bd.getBoundingSphere(m.boundingSphere); m.boundingSphere.radius += rand; } });
    cm.count = nc; cm.visible = nc > 0; cm.instanceMatrix.needsUpdate = true; if (nc) { Bc.getBoundingSphere(cm.boundingSphere); cm.boundingSphere.radius += rand; } g.nd = nd;
  }
  /* LOD der Stadt-Stile (v0.78): volles Modell → Fern-Modell 1 (14 bis 712 Dreiecke) → Fern-Modell 2 (20 bis 50) → nichts. Alle Häuser eines Typs und einer Stufe = ein Zeichenaufruf.
     In dichten Städten wird der Umkreis der vollen Modelle kleiner (this.stF), damit höchstens etwa hausX × 5.000 Dreiecke zusammenkommen. */
  lodStadt(g, force) {
    const D = g.D, G = GEO[g.id], T = TYPEN[g.id]; if (!D) return; const S = stadtDa(T.stil);
    if (!S) { const k = "stil:" + T.stil; if (!this.warten.has(k)) { this.warten.add(k); stadtLaden(T.stil).then((R) => { if (R) this.warten.delete(k); else setTimeout(() => this.warten.delete(k), 0); if (R) this.gr.forEach((q) => { const Q = TYPEN[q.id]; if (Q && Q.stadt && Q.stil === T.stil && q.D) this.lodStadt(q, true); }); }); } }
    const R0 = T.weit === "haus" ? this.hausNah : this.nah, R1 = R0 * this.stF, R2 = Math.max(R0 * 4, 900), AUS = Math.min(this.bueroAus, this.sicht), zwei = S ? S.stufen(T.nr) > 1 : false, cam = this.world.engine.camera.position, st = D.st, n = D.n, p = D.p; let chg = !!force, need = false;
    for (let i = 0; i < n; i++) {
      const y0 = p[i * 3 + 1], y1 = y0 + G.h * D.s[i], dy = cam.y < y0 ? y0 - cam.y : cam.y > y1 ? cam.y - y1 : 0, dx = cam.x - p[i * 3], dz = cam.z - p[i * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), a = st[i];
      const k = d < R1 * (a === 0 ? 1.04 : 1) ? 0 : !zwei || d < R2 * (a === 1 ? 1.04 : 1) ? (d < AUS * (a === 1 ? 1.03 : 1) ? 1 : 3) : d < AUS * (a === 2 ? 1.03 : 1) ? 2 : 3; if (k !== a) { st[i] = k; chg = true; } if (k === 0) need = true;
    }
    if (need && S && !S.hat(T.nr)) this.dekod.set(g.id, g);   /* Entpacken kostet ein paar ms: höchstens eins je Bild (update), bis dahin das Fern-Modell */
    if (!chg) return; const voll = S && S.hat(T.nr), N = [0, 0, 0], B = [new THREE.Box3(), new THREE.Box3(), new THREE.Box3()], V = new THREE.Vector3(), lv = (k) => (!S ? 1 : k === 0 && !voll ? 1 : k);
    if (!S === !g.kub) { if (g.st) g.st.forEach((m) => { if (m) { this.group.remove(m); m.dispose(); } }); g.st = null; g.kub = !S; } if (!g.st) g.st = [null, null, null];
    for (let i = 0; i < n; i++) if (st[i] < 3) N[lv(st[i])]++;
    for (let k = 0; k < 3; k++) {
      let m = g.st[k]; if (m && m.instanceMatrix.count < N[k]) { this.group.remove(m); m.dispose(); m = g.st[k] = null; }
      if (!m && N[k]) { m = g.st[k] = new THREE.InstancedMesh(!S ? KUB : k ? S.fern(T.nr, k - 1) : S.voll(T.nr), !S ? cubeMat(g.id, T.farbe) : k ? S.fm : S.vm, Math.ceil(N[k] * 1.5) + 8); m.castShadow = !!S && k < 2; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); this.group.add(m); }
    }
    const o = [0, 0, 0], W = S ? D.m : D.cm; for (let i = 0; i < n; i++) { if (st[i] > 2) continue; const k = lv(st[i]); g.st[k].instanceMatrix.array.set(W.subarray(i * 16, i * 16 + 16), o[k]++ * 16); B[k].expandByPoint(V.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); }
    const rand = 1.6 * (G.hm + Math.hypot(G.hx, G.hz) + 60 + Math.abs(G.cx)); g.st.forEach((m, k) => { if (!m) return; m.count = o[k]; m.visible = o[k] > 0; if (!o[k]) return; m.instanceMatrix.needsUpdate = true; B[k].getBoundingSphere(m.boundingSphere); m.boundingSphere.radius += rand; }); g.stN = o[0];
  }
  static kurz(e) { return [e[0], Math.round(e[1] * 10) / 10, Math.round(e[2] * 10) / 10, Math.round(e[3] * 10) / 10, Math.round((e[4] || 1) * 1000) / 1000]; }
  toJSON() { return { v: 1, l: this.l.map(Bauten.kurz) }; }
  /* Speichern im Browser: Einträge der geänderten Blöcke → Map(block → Liste) */
  blockDaten(ks) { const o = new Map(); ks.forEach((k) => o.set(k, [])); this.l.forEach((e) => { const a = o.get(blk(e[1], e[2])); if (a) a.push(Bauten.kurz(e)); }); return o; }
  bloecke() { const s = new Set(); this.l.forEach((e) => s.add(blk(e[1], e[2]))); return s; }
  fromJSON(o) { this.gr.forEach((g) => { this.mWeg(g); if (g.L.length) g.L.forEach((e) => this.sv.add(blk(e[1], e[2]))); }); this.gr.clear(); this.schmutz.clear(); this.grid = new Map(); this.ver = ++this.vm; this.l = o && Array.isArray(o.l) ? o.l.filter((e) => Array.isArray(e) && e.length >= 4).map((e) => e.slice()) : []; this.l.forEach((e) => this.rein(e)); this.neu(); }
  update() {
    const t = performance.now(), cam = this.world.engine.camera.position;
    if (this.schmutz.size && t - (this.neuT || 0) > 60) { this.neuT = t; this.neu(); }
    if (t - this.lodN > 250) { this.lodN = t; this.gr.forEach((g) => { if (g.h >= 0) { if (g.lod) g.lod.visible = g.lod.count > 0 && Math.hypot(g.cx - cam.x, g.cz - cam.z) - BLOCK * 0.71 < this.sicht; this.hausTeilen(g); } else if (g.b < 0) { if (TYPEN[g.id].stadt) this.lodStadt(g); else this.lodAn(g); } else if (g.ms) { const v = Math.hypot(g.cx - cam.x, g.cz - cam.z) - BLOCK * 0.71 < this.sicht; g.ms.forEach((m) => { m.visible = v; }); } }); this.hausNahe();
      let dr = 0; this.gr.forEach((g) => { if (g.stN && g.st) dr += g.stN * TYPEN[g.id].sf.t; }); const mx = this.hausMax * 5000; if (dr > mx) this.stF = Math.max(0.25, this.stF * Math.max(0.6, Math.sqrt(mx * 0.9 / dr))); else if (dr < mx * 0.7 && this.stF < 1) this.stF = Math.min(1, this.stF * 1.06); }
    if (this.dekod.size) { const [id, g] = this.dekod.entries().next().value, T = TYPEN[id], S = stadtDa(T.stil); this.dekod.delete(id); if (S) { S.voll(T.nr); if (g.D) this.lodStadt(g, true); } }
  }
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
/* v0.77: Häuser an die Straßen stellen. Jede Straßenseite im Pinsel wird der Länge nach abgegangen: passt ein Haus, kommt es mit der Vorderseite (+z) an den Gehweg, sonst 2 m weiter.
   Rückgabe: −1 = hier gibt es keine Stadtstraße (dann pinselt der Editor frei wie bisher), sonst Zahl der gesetzten Häuser */
export function bautenAnStrasse(B, s, x, z, versuche, rnd) {
  const N = B.world.netz, L = N.bb ? N.stuecke(x, z, s.br) : []; if (!L.length) return -1;
  const S = STILE.find((q) => q.id === s.bstil) || STILE[0], gew = S.typen.map((T) => Math.max(0, (s.bw || {})[T.id] == null ? 50 : s.bw[T.id])), sum = gew.reduce((a, b) => a + b, 0); if (sum <= 0) return 0;
  const smin = Math.min(s.bsmin, s.bsmax) / 100, smax = Math.max(s.bsmin, s.bsmax) / 100, seiten = []; L.forEach((q) => seiten.push([q, 1], [q, -1])); for (let i = seiten.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = seiten[i]; seiten[i] = seiten[j]; seiten[j] = t; }
  const wahl = () => { let w = rnd() * sum, ti = 0; while (ti < gew.length - 1 && w > gew[ti]) { w -= gew[ti]; ti++; } return S.typen[ti]; }; let n = 0, pr = 0;
  for (const [q, sd] of seiten) {
    const nx = -q.dz * sd, nz = q.dx * sd, rot = Math.atan2(-nx, -nz) / DEG;
    for (let u = 1; u < q.l && n < versuche && pr < 900;) {
      const px = q.ax + q.dx * u, pz = q.az + q.dz * u; if (Math.hypot(px + nx * (q.h + 8) - x, pz + nz * (q.h + 8) - z) > s.br) { u += 4; continue; }
      let ok = 0; for (let k = 0; k < 2 && !ok; k++) {
        const T = wahl(), G = GEO[T.id]; if (!G) { typLaden(T.id); continue; } const m = smin + (smax - smin) * rnd(), e = [T.id, 0, 0, (rot + 360) % 360, m], F = T.haus ? euPasst(e) : null, hx = F ? F.hx : G.hx * m, hz = F ? F.hz : G.hz * m, ox = F ? 0 : G.cx * m, oz = F ? 0 : G.cz * m, a = rot * DEG, ca = Math.cos(a), sa = Math.sin(a); if (u + hx * 2 > q.l + hx) break;
        for (let ab = 0.3; ab < 6 && !ok; ) {
          const mx = q.ax + q.dx * (u + hx) + nx * (q.h + ab + hz), mz = q.az + q.dz * (u + hx) + nz * (q.h + ab + hz); e[1] = mx - (ox * ca + oz * sa); e[2] = mz - (-ox * sa + oz * ca); const d = B.netzAb(B.box(e)); delete e.f; pr++;
          if (d < 0.2) { const r = 0.3 - d; if (r > 5) break; ab += Math.max(0.3, r); continue; }
          if (!B.frei(e, s.bgap, true)) break; B.dazu(e); ok = hx * 2 + s.bgap; n++;
        }
      }
      u += ok ? ok + 0.05 : 2;
    }
    if (n >= versuche || pr >= 900) break;
  }
  if (n) B.world.veg.eraseWhere(x, z, s.br + 60, (vx, vz) => B.belegt(vx, vz, 0.8)); return n;
}
/* Häuser, die auf einer neuen Stadtstraße stehen, abreißen (beim Generieren) */
export function bautenStrasseFrei(B) { const N = B.world.netz, b = N.bb; if (!b) return 0; const E = new Set(); B.l.forEach((e) => { if (e[1] < b[0] - 60 || e[1] > b[2] + 60 || e[2] < b[1] - 60 || e[2] > b[3] + 60) return; if (B.netzAb(B.box(e)) < 0.2) E.add(e); }); if (E.size) { B.raus(E); B.l = B.l.filter((e) => !E.has(e)); B.ver = ++B.vm; } return E.size; }
export function stilLaden(stil) { const S = STILE.find((q) => q.id === stil); return Promise.all(S ? S.typen.map((T) => typLaden(T.id)) : []); }
