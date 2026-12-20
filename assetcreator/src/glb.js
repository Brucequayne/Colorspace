// ===== glb.js · eigener GLB-Export (glTF 2.0 binär): Positionen, Normalen, Vertex-Farben, UVs, Texturen, ein Material je Teil =====
// Seit v0.14: Texturen (Farbe, Normal-Map) als eingebettete Bilder (Farbe JPEG, Normal-Map PNG), Transparenz (alphaMode BLEND), Wiederholung oder Rand-Klemmung je Textur.
// Teil: { name, mesh:{pos,nor,col,idx,uv?}, doubleSided, rough, metal, alpha, alphaCut, tex:{ map: canvas, png: Uint8Array (fertiges PNG), normal: canvas, wrap: "repeat"|"clamp", nscale } }
/* Farbtexturen als JPEG (klein), Normal-Maps als PNG (verlustfrei) */
function imgOf(canvas, mime) {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? b.arrayBuffer().then(res, rej) : rej(new Error("img"))), mime, mime === "image/jpeg" ? 0.92 : undefined));
}
export async function buildGLB(parts, meta) {
  meta = meta || {};
  const used = parts.filter((p) => (p.subs ? p.subs.some((q) => q.mesh.idx.length > 0) : p.mesh && p.mesh.idx.length > 0));   /* subs (seit v0.24, Weapon Creator): ein Mesh mit mehreren Materialien (Primitiven), pos = Ursprung des Meshes */
  const chunks = [], views = [], accs = [], meshes = [], mats = [], nodes = [{ name: meta.name || "Asset", children: [] }];
  const images = [], textures = [], samplers = [], canvIx = new Map();
  let off = 0, usesEms = false, usesUnlit = false;
  function addBytes(bytes, target) {
    const pad = (4 - (bytes.length % 4)) % 4, v = { buffer: 0, byteOffset: off, byteLength: bytes.length };
    if (target) v.target = target;
    views.push(v); chunks.push(bytes); if (pad) chunks.push(new Uint8Array(pad));
    off += bytes.length + pad; return views.length - 1;
  }
  const addView = (arr, target) => addBytes(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), target);
  function sampler(wrap) { const w = wrap === "clamp" ? 33071 : 10497, k = samplers.findIndex((s) => s.wrapS === w); if (k >= 0) return k; samplers.push({ magFilter: 9729, minFilter: 9987, wrapS: w, wrapT: w }); return samplers.length - 1; }
  async function texOf(canvas, wrap, mime) {
    const key = canvas; if (canvIx.has(key)) return canvIx.get(key);
    const bytes = new Uint8Array(await imgOf(canvas, mime));
    images.push({ bufferView: addBytes(bytes), mimeType: mime });
    textures.push({ sampler: sampler(wrap), source: images.length - 1 });
    canvIx.set(key, textures.length - 1); return textures.length - 1;
  }
  const pngIx = new Map();
  async function texPng(bytes, wrap) {   /* Bytes eines fertigen PNG (z. B. LOD-Atlas), ohne Umweg über ein Canvas */
    if (pngIx.has(bytes)) return pngIx.get(bytes);
    images.push({ bufferView: addBytes(bytes), mimeType: "image/png" });
    textures.push({ sampler: sampler(wrap), source: images.length - 1 });
    pngIx.set(bytes, textures.length - 1); return textures.length - 1;
  }
  for (let i = 0; i < used.length; i++) {
    const part = used[i], prims = [];
    for (const p of (part.subs ? part.subs.filter((q) => q.mesh.idx.length > 0) : [part])) {
    const m = p.mesh, n = m.pos.length / 3;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < m.pos.length; k += 3) for (let j = 0; j < 3; j++) { const v = m.pos[k + j]; if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; }
    const a0 = accs.length, attr = { POSITION: a0, NORMAL: a0 + 1, COLOR_0: a0 + 2 };
    accs.push({ bufferView: addView(m.pos, 34962), componentType: 5126, count: n, type: "VEC3", min: mn, max: mx });
    accs.push({ bufferView: addView(m.nor, 34962), componentType: 5126, count: n, type: "VEC3" });
    if (m.col) accs.push({ bufferView: addView(m.col, 34962), componentType: 5126, count: n, type: m.colA ? "VEC4" : "VEC3" }); else delete attr.COLOR_0;   /* colA: Farbe mit Deckkraft je Punkt (seit v0.23) */   /* Farben optional (seit v0.18, Gelände) */
    if (m.uv) { attr.TEXCOORD_0 = accs.length; accs.push({ bufferView: addView(m.uv, 34962), componentType: 5126, count: n, type: "VEC2" }); }
    const ia = accs.length; accs.push({ bufferView: addView(m.idx, 34963), componentType: 5125, count: m.idx.length, type: "SCALAR" });
    const alpha = p.alpha != null ? p.alpha : 1;
    const mat = { name: p.name, pbrMetallicRoughness: { baseColorFactor: p.base ? [p.base[0], p.base[1], p.base[2], alpha] : [1, 1, 1, alpha], metallicFactor: p.metal || 0, roughnessFactor: p.rough != null ? p.rough : 0.9 }, doubleSided: !!p.doubleSided };
    if (p.emissive) {   /* Leuchten (seit v0.22): über 1 geht nur mit der Erweiterung KHR_materials_emissive_strength */
      const mxe = Math.max(p.emissive[0], p.emissive[1], p.emissive[2], 0);
      if (mxe > 0.001) {
        const k = mxe > 1 ? 1 / mxe : 1; mat.emissiveFactor = [p.emissive[0] * k, p.emissive[1] * k, p.emissive[2] * k];
        if (mxe > 1) { mat.extensions = { KHR_materials_emissive_strength: { emissiveStrength: mxe } }; usesEms = true; }
      }
    }
    if (alpha < 1 || p.vtxAlpha) mat.alphaMode = "BLEND";
    if (p.unlit) { mat.extensions = Object.assign(mat.extensions || {}, { KHR_materials_unlit: {} }); usesUnlit = true; delete mat.pbrMetallicRoughness.metallicFactor; delete mat.pbrMetallicRoughness.roughnessFactor; }   /* selbstleuchtend (seit v0.23, Sterne) */
    if (p.alphaCut != null) { mat.alphaMode = "MASK"; mat.alphaCutoff = p.alphaCut; }   /* Ausschnitt statt Blend: Silhouette aus dem PNG-Alpha (seit v0.21, LOD) */
    if (p.tex && m.uv) {
      if (p.tex.map) mat.pbrMetallicRoughness.baseColorTexture = { index: await texOf(p.tex.map, p.tex.wrap, "image/jpeg") };
      else if (p.tex.png) mat.pbrMetallicRoughness.baseColorTexture = { index: await texPng(p.tex.png, p.tex.wrap) };   /* fertiges PNG mit Alpha (seit v0.21, LOD) */
      if (p.tex.normal) mat.normalTexture = { index: await texOf(p.tex.normal, p.tex.wrap, "image/png"), scale: p.tex.nscale || 1 };
    }
    mats.push(mat); prims.push({ attributes: attr, indices: ia, material: mats.length - 1, mode: 4 });
    }
    meshes.push({ name: part.name, primitives: prims });
    const nd = { name: part.name, mesh: meshes.length - 1 }; if (part.pos) nd.translation = part.pos.map((v) => Math.round(v * 1e6) / 1e6);
    nodes.push(nd); nodes[0].children.push(nodes.length - 1);
  }
  const json = { asset: { version: "2.0", generator: "Color Space Asset Creator " + (meta.version || "") }, scene: 0, scenes: [{ nodes: [0] }], nodes: nodes, meshes: meshes, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }] };
  { const ext = []; if (usesEms) ext.push("KHR_materials_emissive_strength"); if (usesUnlit) ext.push("KHR_materials_unlit"); if (ext.length) json.extensionsUsed = ext; }
  if (images.length) { json.images = images; json.textures = textures; json.samplers = samplers; }
  let js = new TextEncoder().encode(JSON.stringify(json));
  const jpad = (4 - (js.length % 4)) % 4;
  if (jpad) { const t = new Uint8Array(js.length + jpad); t.set(js); t.fill(0x20, js.length); js = t; }
  const total = 12 + 8 + js.length + 8 + off, out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4E4F534A, true); u8.set(js, 20);
  let q = 20 + js.length; dv.setUint32(q, off, true); dv.setUint32(q + 4, 0x004E4942, true); q += 8;
  chunks.forEach((c) => { u8.set(c, q); q += c.length; });
  return out;
}
