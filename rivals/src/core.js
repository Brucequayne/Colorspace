// ===== core.js · The Rivals: Namensraum, Texte, Speicher, Mathe, DOM-Hilfen (Grundlage aus PolyRunner) =====
export const RIV = { lang: "de", VERSION: "0.24.1", stamp: "" };
export const PRU = RIV;   /* Module aus PolyRunner (Bewegung, Runner, Gelände) nutzen den alten Namen */
export const KEYS = { map: "rivals-map-v1", maps: "rivals-maps-v1", settings: "rivals-settings-v1", dev: "rivals-dev", ui: "rivals-ui-v1", loadout: "rivals-loadout-v1", weapons: "rivals-weapons-v1", tune: "rivals-tune-v1", replays: "rivals-replays-v1", gfx: "rivals-gfx-v1", name: "rivals-name-v1", bake: "rivals-bake-v1" };
export const DEV_CODE = "282828";

const TX = {};
export function L2(de, en) { return { de: de, en: en }; }
export function addTexts(o) { Object.assign(TX, o); }
export function t(k) { const v = TX[k]; return v ? (v[PRU.lang] || v.de) : k; }
export function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }

export const store = {
  get(k, def) { if (big(k)) { const v = MEM.get(k); if (v == null) return def; try { return JSON.parse(v); } catch (e) { return def; } } try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { if (big(k)) return bigPut(k, JSON.stringify(v)); try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  raw(k) { if (big(k)) { const v = MEM.get(k); return v == null ? null : v; } try { return localStorage.getItem(k); } catch (e) { return null; } },
  setRaw(k, v) { if (big(k)) return bigPut(k, String(v)); try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  remove(k) { MEM.delete(k); if (DB) idb("readwrite", (st) => { st.delete(k); }); try { localStorage.removeItem(k); } catch (e) {} }
};

// ---------- Großer Speicher (seit dem Speicher-Update vom 04.12.2026) ----------
// Alle Apps von Color Space teilen sich einen localStorage (≈ 5 Mio. Zeichen). Große Daten (Map, Häuser, Autos, Spielstand,
// Bestzeiten/Geister) liegen deshalb in IndexedDB (Datenbank "colorspace-big", Tabelle "kv", Schlüssel wie vorher).
// Beim Laden werden sie einmal in MEM gelesen, store.get/raw bleiben dadurch synchron. Alte Einträge im localStorage
// werden beim ersten Start übernommen und erst gelöscht, wenn die Kopie in IndexedDB nachweislich gleich zurückgelesen wurde.
// Geht IndexedDB nicht (z. B. gesperrt), bleibt alles wie früher im localStorage.
const BIG = new Set([KEYS.map, KEYS.maps, KEYS.replays, KEYS.bake, KEYS.weapons]);   // Waffen seit v0.2 mit GLB-Modellen → IndexedDB
const MEM = new Map(), KEEP = new Set();
let DB = null;
function big(k) { return !!DB && BIG.has(k) && !KEEP.has(k); }
function idbOpen() {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    try { const r = indexedDB.open("colorspace-big", 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("kv")) r.result.createObjectStore("kv"); }; r.onsuccess = () => fin(r.result); r.onerror = () => fin(null); r.onblocked = () => fin(null); } catch (e) { fin(null); }
    setTimeout(() => fin(null), 5000);
  });
}
function idb(mode, fn) {   // eine Transaktion; liefert das Ergebnis der Anfrage (lesen) bzw. true (schreiben), undefined bei Fehler
  return new Promise((res) => {
    try { const tx = DB.transaction("kv", mode), r = fn(tx.objectStore("kv")); tx.oncomplete = () => res(r ? r.result : true); tx.onerror = () => res(undefined); tx.onabort = () => res(undefined); } catch (e) { res(undefined); }
  });
}
function bigPut(k, str) {
  MEM.set(k, str);
  idb("readwrite", (st) => { st.put(str, k); }).then((ok) => { if (!ok) { try { window.dispatchEvent(new CustomEvent("riv-storefull", { detail: { key: k, idb: true } })); } catch (e) {} } });
  return true;
}
async function bigInit() {
  DB = await idbOpen(); if (!DB) return;
  for (const k of BIG) {
    let ls = null; try { ls = localStorage.getItem(k); } catch (e) {}
    if (ls != null) {   // Eintrag aus der Zeit vor dem Umzug (oder aus einem Rückfall): ist der neueste Stand
      const ok = await idb("readwrite", (st) => { st.put(ls, k); });
      const back = ok ? await idb("readonly", (st) => st.get(k)) : undefined;
      if (back === ls) { MEM.set(k, ls); try { localStorage.removeItem(k); } catch (e) {} }
      else KEEP.add(k);   // Umzug hat nicht geklappt: dieser Schlüssel bleibt im localStorage
    } else {
      const v = await idb("readonly", (st) => st.get(k));
      if (typeof v === "string") MEM.set(k, v);
    }
  }
}
await bigInit();

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => k * k * (3 - 2 * k);
export const DEG = Math.PI / 180;
// gedämpftes Annähern, unabhängig von der Bildrate (k = Geschwindigkeit pro Sekunde)
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export function dampAngle(a, b, k, dt) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * (1 - Math.exp(-k * dt)); }
export const r3 = (v) => Math.round(v * 1000) / 1000;
export function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }

// Zeit als 0:12.345
export function ftime(s) {
  if (s == null || !isFinite(s)) return "–:––.–––";
  const m = Math.floor(s / 60), r = s - m * 60;
  return m + ":" + (r < 10 ? "0" : "") + r.toFixed(3);
}

export function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
export function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
export function download(name, text) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
