// ===== sceneio.js · Szenen als .txt exportieren/importieren, automatisch speichern =====
// Format: eine Textdatei mit JSON (Gelände, Straße, Vegetation, Umgebung). Noah exportiert z. B. "Raycrr_Map_1.txt",
// die Datei kommt nach raycrr/maps/ und wird dort vom Spiel geladen.
import { KEYS, store } from "rc/core.js";

export function sceneText(world) { return JSON.stringify(world.toJSON()); }
export function loadText(world, txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { return false; }
  return world.fromJSON(o);
}
export function download(world, name) {
  const fn = (name || world.name || "Map").replace(/[^\wäöüÄÖÜß\- ]+/g, "").replace(/\s+/g, "_");
  const blob = new Blob([sceneText(world)], { type: "text/plain" }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "Raycrr_Map_" + fn + ".txt"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return a.download;
}
let tmr = 0;
export function autosave(world, now) {
  clearTimeout(tmr);
  const go = () => store.setRaw(KEYS.scene, sceneText(world));
  if (now) return go();
  tmr = setTimeout(go, 1200);
}
export function loadSaved(world) { const s = store.raw(KEYS.scene); return s ? loadText(world, s) : false; }
// Standardkarte (seit v0.20): raycrr/maps/hub.txt, von Noah im Map-Editor gebaut. Eine gespeicherte Szene mit einer anderen (älteren)
// Kennung wird beim nächsten Start einmal durch die neue Standardkarte ersetzt; wer danach im Editor weiterbaut, behält seine Änderungen.
export const STD_MAP = "hub-3", STD_FILE = "hub.txt";   /* hub-3 seit v0.32 (aktualisierte Karte von Noah), hub-2 seit v0.29 */
export function savedIsCurrent() { const s = store.raw(KEYS.scene); if (!s) return null; try { const o = JSON.parse(s); return o && o.std === STD_MAP ? o : null; } catch (e) { return null; } }
export function loadStandard(world, stamp) { return fetchTrack(world, STD_FILE, stamp).then((ok) => { if (ok) world.std = STD_MAP; return ok; }).catch(() => false); }
// Map aus dem Repo laden (raycrr/maps/<datei>)
export function fetchTrack(world, file, stamp) {
  return fetch("raycrr/maps/" + file + (stamp ? "?v=" + stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((t) => loadText(world, t));
}
