// ===== sceneio.js · Szenen als .txt exportieren/importieren, automatisch speichern =====
// Format: eine Textdatei mit JSON (Gelände, Straße, Vegetation, Umgebung). Noah exportiert z. B. "EuroFly_Map_1.txt",
// die Datei kommt nach eurofly/maps/ und wird dort vom Spiel geladen.
import { KEYS, store, unb64 } from "ef/core.js";

export function sceneText(world) { return world.toText ? world.toText() : JSON.stringify(world.toJSON()); }
export function loadText(world, txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { return false; }
  return world.fromJSON(o);
}
/* Gepackter Export (v0.39): große Maps werden mit gzip verkleinert und als Text (Base64) mit dieser Kennung gespeichert – etwa 40 % der Größe, bleibt eine .txt-Datei */
const PACK = "EFMAPGZ1:";
async function packen(txt) {
  if (typeof CompressionStream === "undefined" || txt.length < 4e6) return txt;
  const b = await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(PACK + String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(b); });
}
const entzip = (b) => new Response(b.stream().pipeThrough(new DecompressionStream("gzip"))).text();
/* Map-Datei lesen: normaler Text, gepackter Text oder .gz */
export async function dateiText(f) {
  const k = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  if (k[0] === 0x1f && k[1] === 0x8b) return entzip(f);
  if (String.fromCharCode(...k).indexOf(PACK) === 0) return entzip(new Blob([unb64((await f.slice(PACK.length).text()).trim())]));
  return f.text();
}
export async function download(world, name) {
  const fn = (name || world.name || "Map").replace(/[^\wäöüÄÖÜß\- ]+/g, "").replace(/\s+/g, "_");
  const blob = new Blob([await packen(sceneText(world))], { type: "text/plain" }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "EuroFly_Map_" + fn + ".txt"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return a.download + " (" + (blob.size / 1e6).toFixed(1) + " MB)";
}
// ---------- Automatisch speichern (seit v0.39 in Teilen) ----------
/* Im Browser-Speicher liegt die Map als viele kleine Einträge: „basis“ (alles Kleine), „t:i,j“ Gelände-Kacheln, „v:block“ Pflanzen, „b:block“ Gebäude.
   Geschrieben werden nur Teile, die sich seit dem letzten Speichern geändert haben, alle in einer Transaktion (ganz oder gar nicht). */
let tmr = 0, laeuft = null, nochmal = false;
async function teileSpeichern(world) {
  const V = world.veg, B = world.bauten, S = world._gesp || (world._gesp = { alles: true, sid: null, t: new Map(), v: new Set(), b: new Set() }), neu = new Map(), weg = [];
  const T = world.gelaendeStand(), tk = T.map((q) => q.i + "," + q.j), tNeu = new Map(); T.forEach((q, i) => { tNeu.set(tk[i], q.t); if (S.alles || S.t.get(tk[i]) !== q.t) neu.set("t:" + tk[i], { i: q.i, j: q.j, t: q.t }); }); S.t.forEach((x, k) => { if (!tNeu.has(k)) weg.push("t:" + k); });
  const vAlt = V.sv, bAlt = B.sv, vk = new Set(V.bl.keys()), bk = B.bloecke(); V.sv = new Set(); B.sv = new Set();
  (S.alles ? vk : vAlt).forEach((k) => { const d = V.blockDaten(k); if (d) neu.set("v:" + k, d); else { vk.delete(k); weg.push("v:" + k); } }); S.v.forEach((k) => { if (!vk.has(k)) weg.push("v:" + k); });
  B.blockDaten(S.alles ? bk : bAlt).forEach((l, k) => { if (l.length) neu.set("b:" + k, l); else weg.push("b:" + k); }); S.b.forEach((k) => { if (!bk.has(k)) weg.push("b:" + k); });
  const o = world.kleinJSON(); o.stdN = world.stdN || undefined; o.ed = world.ed ? 1 : undefined; o.objs = world.objs.toJSON(); o.veg = V.klein(); o.tiled = world.tiled; o.teile = { t: tk, v: Array.from(vk), b: Array.from(bk) }; neu.set("basis", JSON.stringify(o));
  const sid = Date.now().toString(36) + Math.random().toString(36).slice(2), ok = await store.karteSchreiben(neu, weg, sid, S.sid, S.alles);
  if (ok === "fremd") { vAlt.forEach((k) => V.sv.add(k)); bAlt.forEach((k) => B.sv.add(k)); world._gesp = null; return teileSpeichern(world); }   /* anderer Tab hat dazwischen gespeichert: alles neu schreiben, nichts mischen */
  if (ok) { world._gesp = { alles: false, sid: sid, t: tNeu, v: vk, b: bk }; if (store.raw(KEYS.scene) != null) store.remove(KEYS.scene); }
  else { vAlt.forEach((k) => V.sv.add(k)); bAlt.forEach((k) => B.sv.add(k)); }
  world._gespN = { teile: neu.size, weg: weg.length }; return ok;
}
export function autosave(world, now) {
  clearTimeout(tmr); if (!now) world.ed = true;
  const go = () => {
    if (world.malt && !now) { tmr = setTimeout(go, 700); return; }   /* nicht mitten im Pinselstrich */
    if (!store.hatDB()) return store.setRaw(KEYS.scene, sceneText(world));
    if (laeuft) { nochmal = true; return; }
    laeuft = teileSpeichern(world).catch((e) => { console.warn("Speichern", e); world._gesp = null; }).then(() => { laeuft = null; if (nochmal) { nochmal = false; autosave(world, now || true); } }); return laeuft;
  };
  if (now) return go();
  tmr = setTimeout(go, 1500);
}
/* gespeicherte Teile → Objekt für world.fromJSON; null, wenn etwas fehlt */
function ausTeilen(K) {
  const b = K && K.get("basis"); if (!b) return null; const o = JSON.parse(b), L = (p, a) => a.map((k) => K.get(p + k)), t = L("t:", o.teile.t), v = L("v:", o.teile.v), h = L("b:", o.teile.b);
  if (t.concat(v, h).some((x) => !x)) console.warn("Map: gespeicherte Teile fehlen"); if (!t.some(Boolean)) return null;
  o.sid = K.get("sid"); if (o.tiled) o.welt = { tiles: t.filter(Boolean) }; else o.terrain = t[0].t;
  o.veg = Object.assign({}, o.veg, { teile: v.filter(Boolean) }); o.bauten = { v: 1, l: [].concat.apply([], h.filter(Boolean)) }; return o;
}
/* nach dem Laden aus dem Speicher: alles gilt als gespeichert */
export function istGespeichert(world, o) { if (!o || !o.teile) return; world.veg.sv.clear(); world.bauten.sv.clear(); const t = new Map(); world.gelaendeStand().forEach((q) => t.set(q.i + "," + q.j, q.t)); world._gesp = { alles: false, sid: o.sid, t: t, v: new Set(o.teile.v), b: new Set(o.teile.b) }; }
// Standardkarte (seit v0.20, v0.24: eurofly/maps/MainMap.txt.gz), von Noah im Map-Editor gebaut. Eine gespeicherte Szene mit einer anderen (älteren)
// Kennung wird beim nächsten Start einmal durch die neue Standardkarte ersetzt; wer im Editor weiterbaut, behält seine Änderungen.
// STD_NAME (v0.39): Stand der Hauptkarte. Wer die Hauptkarte nie bearbeitet hat, bekommt einen neuen Stand automatisch; sonst zeigt das Hauptmenü einen Knopf.
// STD_FILE darf mehrere Dateien enthalten (mit Komma getrennt), sie werden aneinandergehängt – falls die Map einmal größer als 25 MB gepackt ist.
// v0.71: sechs kleine Teile mit dem Stand im Namen. GitHub nahm 46 MB in einem Upload nicht an; mit neuen Namen lässt sich in zwei Schritten hochladen, ohne dass das laufende Spiel zwischendurch halbe Maps lädt.
export const STD_MAP = "efs-main-1", STD_FILE = [1, 2, 3, 4, 5, 6, 7].map((n) => "MAINMAP_052_" + n + ".txt.gz").join(","), STD_NAME = "MAINMAP 0.52";
const nr = (n) => { const m = /^MAINMAP\s+(\d+)[.,](\d+)/i.exec(n || ""); return m ? parseFloat(m[1] + "." + m[2]) : null; };   /* 0.4 ist neuer als 0.33 */
/* kaputt = es liegt eine Map im Speicher, sie lässt sich aber nicht lesen (dann wird sie beim Start nicht überschrieben) */
export const status = { kaputt: false, grund: "" };
/* laufendes Speichern abwarten, dann die Teile neu lesen */
export async function nachlesen() { while (laeuft) await laeuft; if (store.raw(KEYS.scene) == null) await store.karteLesen(); }
export function savedIsCurrent() {
  const s = store.raw(KEYS.scene), K = s ? null : store.karte(); let o = null; status.kaputt = false; try { o = s ? JSON.parse(s) : ausTeilen(K); } catch (e) { console.warn("Map lesen", e); }
  if (!o) { status.kaputt = !!(s || (K && K.get("basis"))); return null; } if (o.std !== STD_MAP) return null; if (o.name === "Testfläche 24 km" && !o.ed) return null;   /* v0.59: Rückfall aus einem abgebrochenen Download, siehe loadStandard */
  if (o.stdN && o.stdN !== STD_NAME && !o.ed) return null; return o;
}
/* Gibt es einen neueren Stand der Hauptkarte als den gespeicherten? */
export function neueHauptkarte(world) { if (world.std !== STD_MAP || world.stdN === STD_NAME) return false; const a = nr(world.name), b = nr(STD_NAME); return a == null ? !!world.stdN : a < b; }
/* v0.30.3: Maps über 25 MB passen nicht in den GitHub-Upload, darum liegt die Hauptkarte als .gz im Repo. holeText entpackt im Browser (DecompressionStream).
   v0.59: Bricht der Download ab (die Hauptkarte hat rund 38 MB), wird jede Datei bis zu viermal geholt. fort(geladen, gesamt) meldet Bytes */
const STILL = 30000, PAUSE = [1000, 3000, 8000];
async function holeDatei(url, fort, neu) {
  const ab = new AbortController(); let uhr = 0; const wach = () => { clearTimeout(uhr); uhr = setTimeout(() => ab.abort(), STILL); }; wach();   /* 30 s ohne neue Daten = hängt */
  try {
    const r = await fetch(url, { signal: ab.signal, cache: neu ? "reload" : "default" }); if (!r.ok) throw new Error("HTTP " + r.status); const L = +r.headers.get("content-length") || 0; let B;
    if (r.body && r.body.getReader) { const R = r.body.getReader(), T = []; let n = 0; for (;;) { const q = await R.read(); if (q.done) break; T.push(q.value); n += q.value.length; wach(); if (fort) fort(n, L); } B = new Blob(T); } else B = await r.blob();
    clearTimeout(uhr); return await dateiText(B);   /* erkennt gzip am Inhalt: Manche Server und Firmennetze entpacken .gz schon unterwegs */
  } finally { clearTimeout(uhr); }
}
export function holeText(url, fort) {
  const [pfad, q] = url.split("?"), i = pfad.lastIndexOf("/") + 1, L = pfad.slice(i).split(","), S = L.map(() => [0, 0]), alt = typeof DecompressionStream === "undefined";
  return Promise.all(L.map(async (f, k) => {
    const u = pfad.slice(0, i) + f.trim() + (q ? "?" + q : ""); if (alt && /\.gz$/.test(f.trim())) throw new Error("gz");
    for (let v = 0; ; v++) { try { return await holeDatei(u, (n, g) => { S[k] = [n, g]; if (fort) fort(S.reduce((a, x) => a + x[0], 0), S.every((x) => x[1]) ? S.reduce((a, x) => a + x[1], 0) : 0); }, v > 0); } catch (e) { console.warn("Map-Datei", f, "Versuch " + (v + 1), e); if (v >= PAUSE.length) throw e; await new Promise((r) => setTimeout(r, PAUSE[v])); } }
  })).then((a) => a.join(""));
}
/* true = Hauptkarte ist da. false = nicht geladen, die Welt bleibt, wie sie war, Grund in status.grund.
   Bis v0.58 sprang hier still die eingebaute Testfläche ein und wurde als Hauptkarte gespeichert: Ein einziger abgebrochener Download, und das Gerät hatte die Map nie wieder */
export function loadStandard(world, stamp, fort) {
  return holeText("eurofly/maps/" + STD_FILE + "?v=" + STD_NAME.replace(/\W+/g, "_"), fort).then((t) => {   /* nach dem Stand der Map, nicht nach dem Spiel-Update: So bleibt sie im Browser-Cache */
    if (!loadText(world, t)) throw new Error("Map unlesbar"); world.std = STD_MAP; world.stdN = STD_NAME; world.ed = false; status.grund = ""; return true;
  }).catch((e) => { console.warn("Hauptkarte nicht geladen", e); status.grund = String((e && e.message) || e); return false; });
}
// Map aus dem Repo laden (eurofly/maps/<datei>)
export function fetchTrack(world, file, stamp) {
  return holeText("eurofly/maps/" + file + (stamp ? "?v=" + stamp : "")).then((t) => loadText(world, t));
}
