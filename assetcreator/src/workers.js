// ===== workers.js · Rechen-Helfer auf allen Prozessorkernen (seit v0.27) =====
// Ein Pool aus Web Workern, die ein Modul des Asset Creators laden (z. B. "ac/terrain/engine.js") und dessen exportierte
// Funktionen ausführen: pool.run("name", [args], [transfer]) → Promise. Die Import-Map der Seite gilt in Workern nicht,
// deshalb werden die Modul-Texte geladen und ihre "ac/…"- und "three"-Importe auf feste Adressen umgeschrieben.
// Ohne Worker-Unterstützung gibt make() null zurück – die Editoren rechnen dann wie früher im Hauptthread.

const BLOB = new Map();
function resolve(spec) {
  try { if (import.meta.resolve) return import.meta.resolve(spec); } catch (e) { /* weiter */ }
  const m = window.CSImport && window.CSImport.map && (window.CSImport.map.imports || window.CSImport.map);
  if (m && m[spec]) return new URL(m[spec], location.href).href;
  throw new Error("resolve " + spec);
}
function blobOf(spec) {
  if (BLOB.has(spec)) return BLOB.get(spec);
  const p = (async () => {
    let src = await (await fetch(resolve(spec))).text();
    const deps = [...new Set([...src.matchAll(/(?:from|import)\s*["'](ac\/[^"']+)["']/g)].map((m) => m[1]))];
    for (const d of deps) { const u = await blobOf(d); src = src.split('"' + d + '"').join('"' + u + '"').split("'" + d + "'").join("'" + u + "'"); }
    src = src.replace(/(from\s*|import\s*)["'](three(?:\/[^"']*)?)["']/g, (m, a, s) => a + '"' + resolve(s) + '"');
    return URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  })();
  BLOB.set(spec, p); return p;
}
// Ergebnisse ohne Kopie zurückgeben: alle ArrayBuffer in Ergebnis-Objekten übertragen
const HOST = "const transfer = (v, out) => { if (!v || typeof v !== 'object') return out; if (ArrayBuffer.isView(v)) { if (!out.includes(v.buffer)) out.push(v.buffer); return out; } if (v instanceof ArrayBuffer) { if (!out.includes(v)) out.push(v); return out; } if (Array.isArray(v)) v.forEach((x) => transfer(x, out)); else for (const k in v) transfer(v[k], out); return out; };\n" +
  "self.onmessage = async (e) => { const { id, fn, args } = e.data; try { const r = await M[fn].apply(null, args); self.postMessage({ id, r }, transfer(r, [])); } catch (err) { self.postMessage({ id, err: String(err && err.stack || err) }); } };\n";

export const CORES = Math.max(1, Math.min(16, (navigator.hardwareConcurrency || 4) - 1));
const POOLS = new Map();
export function make(spec) {
  if (typeof Worker === "undefined" || typeof Blob === "undefined" || (typeof window !== "undefined" && window.AC_NOWORKERS)) return null;   // AC_NOWORKERS: zum Vergleichen
  if (POOLS.has(spec)) return POOLS.get(spec);
  const P = new Pool(spec); POOLS.set(spec, P); return P;
}
export function freeAll() { POOLS.forEach((p) => p.dispose()); POOLS.clear(); }

class Pool {
  constructor(spec) { this.spec = spec; this.size = CORES; this.ws = null; this.idle = []; this.queue = []; this.jobs = new Map(); this.nid = 1; this.broken = false; }
  async start() {
    if (this.ws) return this.ready; if (this.broken) throw new Error("workers");
    this.ws = [];
    this.ready = (async () => {
      const url = await blobOf(this.spec), src = 'import * as M from "' + url + '";\n' + HOST, wurl = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
      for (let i = 0; i < this.size; i++) {
        const w = new Worker(wurl, { type: "module" });
        w.onmessage = (e) => { const J = this.jobs.get(e.data.id); if (!J) return; this.jobs.delete(e.data.id); if (e.data.err) J.rej(new Error(e.data.err)); else J.res(e.data.r); this.idle.push(w); this.pump(); };
        w.onerror = (e) => { this.broken = true; this.jobs.forEach((J) => J.rej(new Error(e.message || "Worker"))); this.jobs.clear(); };
        this.ws.push(w); this.idle.push(w);
      }
    })();
    return this.ready;
  }
  run(fn, args, transfer) {
    return this.start().then(() => new Promise((res, rej) => { this.queue.push({ fn: fn, args: args, transfer: transfer || [], res: res, rej: rej }); this.pump(); }));
  }
  pump() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop(), J = this.queue.shift(), id = this.nid++;
      this.jobs.set(id, J);
      try { w.postMessage({ id: id, fn: J.fn, args: J.args }, J.transfer); } catch (e) { this.jobs.delete(id); this.idle.push(w); J.rej(e); }
    }
  }
  // Teilt [0, n) in Stücke und rechnet sie parallel; done(i0, i1, result) je fertigem Stück
  async rows(n, fn, argsOf, done, chunks) {
    const k = Math.max(1, Math.min(n, chunks || this.size * 3)), list = [];
    for (let c = 0; c < k; c++) { const a = Math.floor(c * n / k), b = Math.floor((c + 1) * n / k); if (b > a) list.push([a, b]); }
    await Promise.all(list.map(([a, b]) => this.run(fn, argsOf(a, b)).then((r) => done(a, b, r))));
  }
  dispose() { (this.ws || []).forEach((w) => w.terminate()); this.ws = null; this.idle = []; this.queue.forEach((J) => J.rej(new Error("abgebrochen"))); this.queue = []; this.jobs.clear(); }
}
