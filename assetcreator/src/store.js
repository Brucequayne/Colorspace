// ===== store.js · Autospeicher im Browser und Projektdateien (JSON) =====
const KEY = "colorspace-assetcreator-v1", FORMAT = "colorspace-asset-project";
export function load() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && o.v === 1 ? o : null; } catch (e) { return null; } }
export function save(o) { try { o.v = 1; localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
export function projectText(editor, name, params, version) { return JSON.stringify({ format: FORMAT, v: 1, app: "Asset Creator " + version, editor: editor, name: name, params: params, saved: new Date().toISOString() }, null, 1); }
export function parseProject(text) {
  let o; try { o = JSON.parse(text); } catch (e) { throw new Error("json"); }
  if (!o || o.format !== FORMAT || !o.editor || typeof o.params !== "object") throw new Error("format");
  return { editor: String(o.editor), name: String(o.name || ""), params: o.params };
}
export function safeName(s, fb) { s = String(s || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60); return s || fb; }
export function download(fileName, data, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime || "application/octet-stream" })), a = document.createElement("a");
  a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ZIP ohne Kompression (seit v0.14, für Paletten-Packs): files = [{ name, data: ArrayBuffer|Uint8Array|string }] */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  files.forEach((f) => {
    const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : new Uint8Array(f.data), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  });
  const cdSize = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: "application/zip" });
}
