// ===== glb.js · eigener GLB-Export (glTF 2.0 binär): Positionen, Normalen, Vertex-Farben, ein Material je Teil =====
export function buildGLB(parts, meta) {
  meta = meta || {};
  const used = parts.filter((p) => p.mesh && p.mesh.idx.length > 0);
  const chunks = [], views = [], accs = [], meshes = [], mats = [], nodes = [{ name: meta.name || "Asset", children: [] }];
  let off = 0;
  function addView(arr, target) {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: off, byteLength: bytes.length, target: target });
    chunks.push(bytes); if (pad) chunks.push(new Uint8Array(pad));
    off += bytes.length + pad; return views.length - 1;
  }
  used.forEach((p, i) => {
    const m = p.mesh, n = m.pos.length / 3;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < m.pos.length; k += 3) for (let j = 0; j < 3; j++) { const v = m.pos[k + j]; if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; }
    const a0 = accs.length;
    accs.push({ bufferView: addView(m.pos, 34962), componentType: 5126, count: n, type: "VEC3", min: mn, max: mx });
    accs.push({ bufferView: addView(m.nor, 34962), componentType: 5126, count: n, type: "VEC3" });
    accs.push({ bufferView: addView(m.col, 34962), componentType: 5126, count: n, type: "VEC3" });
    accs.push({ bufferView: addView(m.idx, 34963), componentType: 5125, count: m.idx.length, type: "SCALAR" });
    mats.push({ name: p.name, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: p.metal || 0, roughnessFactor: p.rough != null ? p.rough : 0.9 }, doubleSided: !!p.doubleSided });
    meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: a0, NORMAL: a0 + 1, COLOR_0: a0 + 2 }, indices: a0 + 3, material: i, mode: 4 }] });
    nodes.push({ name: p.name, mesh: i }); nodes[0].children.push(nodes.length - 1);
  });
  const json = { asset: { version: "2.0", generator: "Color Space Asset Creator " + (meta.version || "") }, scene: 0, scenes: [{ nodes: [0] }], nodes: nodes, meshes: meshes, materials: mats, accessors: accs, bufferViews: views, buffers: [{ byteLength: off }] };
  let js = new TextEncoder().encode(JSON.stringify(json));
  const jpad = (4 - (js.length % 4)) % 4;
  if (jpad) { const t = new Uint8Array(js.length + jpad); t.set(js); t.fill(0x20, js.length); js = t; }
  const total = 12 + 8 + js.length + 8 + off, out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4E4F534A, true); u8.set(js, 20);
  let p = 20 + js.length; dv.setUint32(p, off, true); dv.setUint32(p + 4, 0x004E4942, true); p += 8;
  chunks.forEach((c) => { u8.set(c, p); p += c.length; });
  return out;
}
