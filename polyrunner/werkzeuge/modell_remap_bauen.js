// ===== modell_remap_bauen.js · Übersetzungstabelle für Kleidungsnetze nach einem Modellwechsel (seit v0.24.1) =====
// Ein Kleidungsnetz (mesh) hängt mit Punktnummern (src) an der Haut des Modells. Wird figur.bin neu gebaut (anderes FBX), ändern sich die
// Nummern. Dieses Werkzeug rechnet für jeden Punkt des ALTEN Modells den passenden Punkt des NEUEN Modells (nächster Punkt mit gleicher
// Körperseite und ähnlicher Normale) und die Verschiebung der Haut dabei – so wandert der Stoff mit dem Körper mit, Abstand bleibt gleich.
// Ausgabe: polyrunner/src/model_remap.js (Daten als Base64). Aufruf:  node polyrunner/werkzeuge/modell_remap_bauen.js <alte figur.bin> <neue figur.bin>
const fs = require("fs"), path = require("path");
const [A_BIN, B_BIN] = process.argv.slice(2);
if (!A_BIN || !B_BIN) { console.log("Aufruf: node modell_remap_bauen.js <alte figur.bin> <neue figur.bin>"); process.exit(1); }
function rd(f) {
  const b = fs.readFileSync(f), hl = b.readUInt32LE(4), h = JSON.parse(b.slice(8, 8 + hl).toString()); let o = 8 + hl; const n = h.n, T = h.tris;
  const q = new Uint16Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 6)); o += n * 6;
  const ix = new Uint16Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + T * 6)); o += T * 6; o = (o + 3) & ~3; o += n * 8;
  const part = b.slice(o, o + n), P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = h.min[k] + q[i * 3 + k] / 65535 * (h.max[k] - h.min[k]);
  for (let t = 0; t < T; t++) {
    const a = ix[t * 3], b2 = ix[t * 3 + 1], c = ix[t * 3 + 2], u = [0, 1, 2].map((k) => P[b2 * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    [a, b2, c].forEach((i) => { N[i * 3] += nx; N[i * 3 + 1] += ny; N[i * 3 + 2] += nz; });
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
  return { n, T, ix, P, N, part };
}
const A = rd(A_BIN), B = rd(B_BIN), C = 0.012, grid = new Map(), gk = (x, y, z) => Math.floor(x / C) + "," + Math.floor(y / C) + "," + Math.floor(z / C);
for (let j = 0; j < B.n; j++) if (B.part[j] <= 1) { const k = gk(B.P[j * 3], B.P[j * 3 + 1], B.P[j * 3 + 2]); (grid.get(k) || grid.set(k, []).get(k)).push(j); }
const idx = new Uint16Array(A.n), del = new Int8Array(A.n * 3), UNIT = 0.00025, R = 3;   // Suchradius R Zellen = 3,6 cm
const FD = new Float32Array(A.n * 3);
let none = 0, far = 0, maxd = 0, sat = 0; const ds = [];
for (let i = 0; i < A.n; i++) {
  const p = [A.P[i * 3], A.P[i * 3 + 1], A.P[i * 3 + 2]], nm = [A.N[i * 3], A.N[i * 3 + 1], A.N[i * 3 + 2]], cx = Math.floor(p[0] / C), cy = Math.floor(p[1] / C), cz = Math.floor(p[2] / C);
  let best = -1, bd = 1e9;
  for (const dmin of [0.6, 0.2, -2]) {   // erst strenge Normalen, dann lockerer
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
      const l = grid.get((cx + dx) + "," + (cy + dy) + "," + (cz + dz)); if (!l) continue;
      for (const j of l) {
        const q = [B.P[j * 3], B.P[j * 3 + 1], B.P[j * 3 + 2]];
        if (Math.abs(p[0]) > 0.004 && p[0] * q[0] < 0) continue;   // gleiche Körperseite
        const dt = nm[0] * B.N[j * 3] + nm[1] * B.N[j * 3 + 1] + nm[2] * B.N[j * 3 + 2]; if (dt < dmin) continue;
        const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < bd) { bd = d; best = j; }
      }
    }
    if (best >= 0) break;
  }
  if (best < 0) { none++; best = 0; bd = 0; }
  idx[i] = best; ds.push(bd); if (bd > maxd) maxd = bd;
  for (let k = 0; k < 3; k++) FD[i * 3 + k] = B.P[best * 3 + k] - p[k];
}
// Verschiebung glätten: der nächste Punkt springt um den Punktabstand hin und her, die Haut selbst verschiebt sich weich.
// Mittelung über die Nachbarn im alten Netz (nur Haut, gleiche Körperseite), 6 Runden – der Stoff bekommt so keine Zacken.
const NB = Array.from({ length: A.n }, () => new Set());
for (let t = 0; t < A.T; t++) for (let k = 0; k < 3; k++) { const a = A.ix[t * 3 + k], b = A.ix[t * 3 + (k + 1) % 3]; NB[a].add(b); NB[b].add(a); }
for (let it = 0; it < 6; it++) {
  const G = new Float32Array(FD);
  for (let i = 0; i < A.n; i++) {
    if (A.part[i] > 1) continue;
    let c = 1, sx = FD[i * 3], sy = FD[i * 3 + 1], sz = FD[i * 3 + 2];
    NB[i].forEach((j) => { if (A.part[j] > 1 || (Math.abs(A.P[i * 3]) > 0.004 && A.P[i * 3] * A.P[j * 3] < 0)) return; c++; sx += FD[j * 3]; sy += FD[j * 3 + 1]; sz += FD[j * 3 + 2]; });
    G[i * 3] = sx / c; G[i * 3 + 1] = sy / c; G[i * 3 + 2] = sz / c;
  }
  FD.set(G);
}
for (let i = 0; i < A.n; i++) for (let k = 0; k < 3; k++) { let v = Math.round(FD[i * 3 + k] / UNIT); if (Math.abs(v) > 127) { sat++; v = Math.sign(v) * 127; } del[i * 3 + k] = v; }
ds.sort((a, b) => a - b);
console.log("Punkte alt", A.n, "neu", B.n, "· ohne Treffer", none, "· Abstand Median", (ds[ds.length >> 1] * 1000).toFixed(2), "mm, p95", (ds[Math.floor(ds.length * 0.95)] * 1000).toFixed(1), "mm, max", (maxd * 1000).toFixed(1), "mm · gekappt", sat);
const b64 = (u8) => Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString("base64");
const out = "// ===== model_remap.js · Übersetzung alter Kleidungsnetze auf das neue Modell (seit v0.24.1, erzeugt von werkzeuge/modell_remap_bauen.js) =====\n" +
  "// Für jeden Punkt des alten Modells (Stand bis 28.11.2026, " + A.n + " Punkte): Nummer des passenden Punkts im neuen Modell + Verschiebung der Haut (Einheit 0,25 mm).\n" +
  "export const MODEL_REV = 2;   // 1 = altes Modell, 2 = Modell vom 29.11.2026\n" +
  "const b64 = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };\n" +
  "export const REMAP = { n: " + A.n + ", unit: " + UNIT + ", idx: new Uint16Array(b64(\"" + b64(idx) + "\").buffer), del: new Int8Array(b64(\"" + b64(del) + "\").buffer) };\n";
const fn = `
// Ein Kleidungsnetz auf das neue Modell übersetzen (mesh.model fehlt oder < MODEL_REV): src → neuer Hautpunkt, pos wandert mit der Haut mit.
export function migrateMesh(M) {
  if (!M || (M.model || 1) >= MODEL_REV || !M.src || !M.pos) return M;
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  for (let j = 0; j < M.src.length; j++) {
    const s = M.src[j]; if (!(s >= 0 && s < REMAP.n)) continue;
    for (let k = 0; k < 3; k++) M.pos[j * 3 + k] = r5(M.pos[j * 3 + k] + REMAP.del[s * 3 + k] * REMAP.unit);
    M.src[j] = REMAP.idx[s];
  }
  M.model = MODEL_REV;
  return M;
}
`;
fs.writeFileSync(path.join(__dirname, "../src/model_remap.js"), out + fn);
console.log("geschrieben: polyrunner/src/model_remap.js", (out.length / 1024).toFixed(0), "KB");
