// ===== core.js · Namensraum, Texte, Speicher, Mathe, Zufall, Rauschen (aus Poly Racer übernommen) =====
export const PR = { lang: "de", VERSION: "0.73.1", stamp: "" };   /* Euro Flight Simulator (seit 08.12.2026, Grundgerüst aus Raycrr v0.21.2) */
export const KEYS = { scene: "eurofly-scene-v1", settings: "eurofly-settings-v1", dev: "eurofly-dev", ui: "eurofly-ui-v1", save: "eurofly-save-v1", houses: "eurofly-houses-v1", house: "eurofly-house-edit-v1", planes: "eurofly-planes-v1", zustand: "eurofly-zustand-v1", karriere: "eurofly-karriere-v1", prefabs: "eurofly-prefabs-v1", spuren: "eurofly-spuren-v1", wolken: "eurofly-wolken-v1", grafik: "eurofly-grafik-v1", knoepfe: "eurofly-editorknoepfe-v1" };
export const DEV_CODE = "282828";   /* Masterpasswort fürs Dev-kit (seit v0.30) */

const TX = {};
export function L2(de, en) { return { de: de, en: en }; }
export function addTexts(o) { Object.assign(TX, o); }
export function t(k) { const v = TX[k]; return v ? (v[PR.lang] || v.de) : k; }
export function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m)); }
export function tl(v) { return v && typeof v === "object" ? (v[PR.lang] || v.de) : v; }   // L2-Objekt oder Text

export const store = {
  get(k, def) { if (big(k)) { const v = MEM.get(k); if (v == null) return def; try { return JSON.parse(v); } catch (e) { return def; } } try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { if (big(k)) return bigPut(k, JSON.stringify(v)); try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { storeFull(k); return false; } },
  raw(k) { if (big(k)) { const v = MEM.get(k); return v == null ? null : v; } try { return localStorage.getItem(k); } catch (e) { return null; } },
  setRaw(k, v) { if (big(k)) return bigPut(k, String(v)); try { localStorage.setItem(k, v); return true; } catch (e) { storeFull(k); return false; } },
  /* Map in Teilen (v0.39): ein Eintrag je Block statt eines riesigen Textes. karte() = Map(Name → Teil) vom Programmstart oder null, wird danach freigegeben */
  karte() { const K = KARTE; KARTE = null; return K; },
  hatDB() { return !!DB; },
  /* neu = Map(Name → Teil), weg = Namen. sidAlt: Kennung des letzten eigenen Speicherns; hat inzwischen ein anderer Tab gespeichert, wird nichts geschrieben („fremd“). alles = vorher alle Teile löschen */
  karteSchreiben(neu, weg, sid, sidAlt, alles) {
    if (!DB) return Promise.resolve(false);
    return new Promise((res) => {
      let fremd = false; const aus = (v) => { if (v === false) { try { window.dispatchEvent(new CustomEvent("ef-storefull", { detail: { key: KEYS.scene, idb: true } })); } catch (e) {} } res(v); };
      try {
        const tx = DB.transaction("kv", "readwrite"), st = tx.objectStore("kv"); tx.oncomplete = () => aus(true); tx.onabort = () => aus(fremd ? "fremd" : false); tx.onerror = () => {};
        const r = st.get(KP + "sid"); r.onsuccess = () => {
          if (!alles && r.result !== sidAlt) { fremd = true; tx.abort(); return; }
          if (alles) st.delete(KBER()); else weg.forEach((k) => { st.delete(KP + k); }); neu.forEach((v, k) => { st.put(v, KP + k); }); st.put(sid, KP + "sid");
        };
      } catch (e) { console.warn("Speichern", e); aus(false); }
    });
  },
  /* Teile (erneut) aus dem Speicher holen, z. B. wenn das Spiel ohne Neuladen der Seite wieder geöffnet wird */
  async karteLesen() {
    if (!DB || KARTE) return; const ks = await idb("readonly", (st) => st.getAllKeys(KBER())), vs = ks && ks.length ? await idb("readonly", (st) => st.getAll(KBER())) : null;
    if (vs && vs.length === ks.length) { KARTE = new Map(); ks.forEach((k, i) => KARTE.set(String(k).slice(KP.length), vs[i])); }
  },
  remove(k) { MEM.delete(k); if (DB) idb("readwrite", (st) => { st.delete(k); }); try { localStorage.removeItem(k); } catch (e) {} }
};

// ---------- Großer Speicher (seit dem Speicher-Update vom 04.12.2026) ----------
// Alle Apps von Color Space teilen sich einen localStorage (≈ 5 Mio. Zeichen). Große Daten (Map, Häuser, Autos, Spielstand,
// Bestzeiten/Geister) liegen deshalb in IndexedDB (Datenbank "colorspace-big", Tabelle "kv", Schlüssel wie vorher).
// Beim Laden werden sie einmal in MEM gelesen, store.get/raw bleiben dadurch synchron. Alte Einträge im localStorage
// werden beim ersten Start übernommen und erst gelöscht, wenn die Kopie in IndexedDB nachweislich gleich zurückgelesen wurde.
// Geht IndexedDB nicht (z. B. gesperrt), bleibt alles wie früher im localStorage.
const BIG = new Set([KEYS.scene, KEYS.houses, KEYS.house, KEYS.save, "eurofly-cars-v1", "eurofly-best-v2", "eurofly-spielautos-v1", "eurofly-planes-v1", "eurofly-prefabs-v1", "eurofly-spuren-v1"]);
const MEM = new Map(), KEEP = new Set(), KP = "eurofly-map-v2:";
let DB = null, KARTE = null;
const KBER = () => IDBKeyRange.bound(KP, KP + "\uffff");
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
  idb("readwrite", (st) => { st.put(str, k); }).then((ok) => { if (!ok) { try { window.dispatchEvent(new CustomEvent("ef-storefull", { detail: { key: k, idb: true } })); } catch (e) {} } });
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
if (!MEM.has(KEYS.scene)) await store.karteLesen();   /* Map in Teilen. Liegt noch der alte Gesamttext da, gilt der (er wird nach dem ersten Speichern in Teilen gelöscht) */

// Browser-Speicher voll (seit Raycrr v0.13.1): Alle Apps von Color Space teilen sich denselben Speicher (etwa 5 MB).
// Ist er voll, schlägt Speichern fehl. Dann Ereignis "ef-storefull" (main.js zeigt eine Warnung), höchstens alle 8 s.
let fullT = -1e9;
function storeFull(k) { const n = Date.now(); if (n - fullT < 8000) return; fullT = n; try { window.dispatchEvent(new CustomEvent("ef-storefull", { detail: { key: k } })); } catch (e) {} }
// Belegung: Summe und die größten Einträge [Schlüssel, Zeichen]
export function storeUsage(n) {
  const L = []; let sum = 0;
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k) || ""; const z = k.length + v.length; sum += z; L.push([k, z]); } } catch (e) {}
  L.sort((a, b) => b[1] - a[1]); return { sum: sum, top: L.slice(0, n || 4) };
}
export function kb(z) { return z >= 1e6 ? (z / 1e6).toFixed(1).replace(".", PR.lang === "de" ? "," : ".") + " MB" : Math.round(z / 1e3) + " KB"; }   // Zeichen; Browser zählen das Limit (≈ 5 Mio.) in Zeichen

// Dev-kit freischalten (seit Raycrr v0.13.1): gilt sofort im Speicher der Seite, unabhängig davon, ob der Browser es sich merken kann
let devOk = false;
export function isDev() { if (devOk) return true; if (store.raw(KEYS.dev) === DEV_CODE) return true; try { return sessionStorage.getItem(KEYS.dev) === DEV_CODE; } catch (e) { return false; } }
export function unlockDev() { devOk = true; if (store.raw(KEYS.dev) === DEV_CODE) return true; let ok = false; try { localStorage.setItem(KEYS.dev, DEV_CODE); ok = true; } catch (e) {} if (!ok) { try { sessionStorage.setItem(KEYS.dev, DEV_CODE); } catch (e) {} } return ok; }

/* v0.71: Editoren sind für Spieler unsichtbar. Der kleine Knopf oben rechts im Hauptmenü öffnet sie; dort lässt sich auch dieser Schalter setzen, der die Editor-Knöpfe im Spiel zeigt
   (Wolken-Editor im Wetter-Fenster, Style-Editor im Replay, Flugzeug-Ersteller und Map-Editor im Pausenmenü) */
export function edKnoepfe(v) { if (v != null) store.set(KEYS.knoepfe, v ? 1 : 0); return !!store.get(KEYS.knoepfe, 0); }

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => k * k * (3 - 2 * k);
export const DEG = Math.PI / 180;

// Zufall mit Startwert (für alles, was wiederholbar sein soll)
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
export function hash2(x, y, s) {
  let h = Math.imul((x | 0) * 374761393 + (y | 0) * 668265263 + (s | 0) * 2147483647, 1274126177) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Wertrauschen mit Oktaven (Gelände-Hügel, Farbvariation)
export function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}
export function fbm(x, y, s, oct) {
  let t2 = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { t2 += a * vnoise(x, y, s + i * 31); n += a; x *= 2; y *= 2; a *= 0.5; }
  return t2 / n;
}

// Base64 für Zahlenfelder (Szenen-Export)
export function b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }

// kleine DOM-Hilfe
export function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
export function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
