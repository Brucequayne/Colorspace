// ===== sceneio.js · Szenen als .txt exportieren/importieren, automatisch speichern =====
// Format: eine Textdatei mit JSON (Gelände, Straße, Vegetation, Umgebung). Noah exportiert z. B. "EuroFly_Map_1.txt",
// die Datei kommt nach eurofly/maps/ und wird dort vom Spiel geladen.
import { KEYS, store } from "ef/core.js";

export function sceneText(world) { return world.toText ? world.toText() : JSON.stringify(world.toJSON()); }   /* v0.30.2: toText spart das Umwandeln unveränderter Pflanzen */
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
// Standardkarte (seit v0.20, v0.24: eurofly/maps/MainMap.txt), von Noah im Map-Editor gebaut. Eine gespeicherte Szene mit einer anderen (älteren)
// Kennung wird beim nächsten Start einmal durch die neue Standardkarte ersetzt; wer danach im Editor weiterbaut, behält seine Änderungen.
export const STD_MAP = "efs-main-1", STD_FILE = "MainMap.txt.gz";   /* v0.24: Standardkarte = Noahs Hauptkarte (eurofly/maps/MainMap.txt, MAINMAP 0.11, Kachel-Welt mit 2 Flughäfen). Vorher: efs-test-3 = Testfläche 24 km (Testflaeche_24_km.txt, entfällt) */
export function savedIsCurrent() { const s = store.raw(KEYS.scene); if (!s) return null; try { const o = JSON.parse(s); return o && o.std === STD_MAP ? o : null; } catch (e) { return null; } }
/* v0.30.3: Maps über 25 MB passen nicht in den GitHub-Upload, darum liegt die Hauptkarte als .gz im Repo. holeText entpackt im Browser (DecompressionStream) */
export function holeText(url) {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(r.status);
    if (!/\.gz(\?|$)/.test(url)) return r.text();
    if (typeof DecompressionStream === "undefined") throw new Error("gz");
    return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).text();
  });
}
export function loadStandard(world, stamp) {
  if (!STD_FILE) { world.testflaeche(); world.std = STD_MAP; return Promise.resolve(true); }
  return holeText("eurofly/maps/" + STD_FILE + (stamp ? "?v=" + stamp : "")).then((t) => {
    if (!loadText(world, t)) throw new Error("bad"); world.std = STD_MAP; return true;
  }).catch(() => { world.testflaeche(); world.std = STD_MAP; return true; });   /* Rückfall: eingebaute Testfläche */
}
// Map aus dem Repo laden (eurofly/maps/<datei>)
export function fetchTrack(world, file, stamp) {
  return holeText("eurofly/maps/" + file + (stamp ? "?v=" + stamp : "")).then((t) => loadText(world, t));
}
