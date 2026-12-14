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
