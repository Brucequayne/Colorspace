// ===== sceneio.js · Szenen als .txt exportieren/importieren, automatisch speichern =====
// Format: eine Textdatei mit JSON (Gelände, Straße, Vegetation, Umgebung). Noah exportiert z. B. "EuroFly_Map_1.txt",
// die Datei kommt nach eurofly/maps/ und wird dort vom Spiel geladen.
import { KEYS, store } from "ef/core.js";

export function sceneText(world) { return JSON.stringify(world.toJSON()); }
export function loadText(world, txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { return false; }
  return world.fromJSON(o);
}
export function download(world, name) {
  const fn = (name || world.name || "Map").replace(/[^\wäöüÄÖÜß\- ]+/g, "").replace(/\s+/g, "_");
  const blob = new Blob([sceneText(world)], { type: "text/plain" }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "EuroFly_Map_" + fn + ".txt"; document.body.appendChild(a); a.click(); a.remove();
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
// Standardkarte (seit v0.20): eurofly/maps/hub.txt, von Noah im Map-Editor gebaut. Eine gespeicherte Szene mit einer anderen (älteren)
// Kennung wird beim nächsten Start einmal durch die neue Standardkarte ersetzt; wer danach im Editor weiterbaut, behält seine Änderungen.
export const STD_MAP = "efs-test-3", STD_FILE = "Testflaeche_24_km.txt";   /* v0.18: efs-test-3 = neue Testfläche (Wasser, Flughäfen, mehr Straßen/Vegetation); Standardkarte seit v0.16.2: eurofly/maps/Testflaeche_24_km.txt (Noahs Testfläche mit Flughafen); efs-test-1 = prozedurale Testfläche bis v0.16.1 */
export function savedIsCurrent() { const s = store.raw(KEYS.scene); if (!s) return null; try { const o = JSON.parse(s); return o && o.std === STD_MAP ? o : null; } catch (e) { return null; } }
export function loadStandard(world, stamp) {
  if (!STD_FILE) { world.testflaeche(); world.std = STD_MAP; return Promise.resolve(true); }
  return fetch("eurofly/maps/" + STD_FILE + (stamp ? "?v=" + stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((t) => {
    if (!loadText(world, t)) throw new Error("bad"); world.std = STD_MAP; return true;
  }).catch(() => { world.testflaeche(); world.std = STD_MAP; return true; });   /* Rückfall: eingebaute Testfläche */
}
// Map aus dem Repo laden (eurofly/maps/<datei>)
export function fetchTrack(world, file, stamp) {
  return fetch("eurofly/maps/" + file + (stamp ? "?v=" + stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((t) => loadText(world, t));
}
