// ===== leistung.js · Leistungsanzeige: Bilder pro Sekunde, Zeit je Bild, Prozessor und Grafikkarte (seit Euro Flight Simulator v0.40) =====
// Taste L (überall außer in Textfeldern) oder Hauptmenü → Grafik. Klein = nur Zahlen, groß = Zahlen und Verlauf der letzten 5 Sekunden. Am Kopf verschiebbar.
// Gemessen wird nur, solange das Fenster offen ist. Die Schleife in main.js ruft beginn() / teil(name) / ende() auf.
//  · Prozessor: Rechenzeit der Schleife (Welt + Pflanzen, Flug, Zeichenbefehle).   · Grafikkarte: echte Zeit je Bild über EXT_disjoint_timer_query_webgl2 (kann der Browser sperren).
//  · „1 % langsamste“: Bilder pro Sekunde in den schlechtesten Momenten der letzten 5 s; daran sieht man Ruckler, die der Durchschnitt versteckt.
import { el, store, KEYS, L2, addTexts, t, PR } from "ef/core.js";
import { GQ } from "ef/grafikwerte.js";

addTexts({
  lfT: L2("Leistung", "Performance"), lfCpu: L2("Prozessor", "CPU"), lfGpu: L2("Grafikkarte", "GPU"), lfLow: L2("1 % langsamste", "1 % low"), lfFrame: L2("Zeit je Bild", "Frame time"), lfCalls: L2("Zeichenbefehle", "Draw calls"), lfTri: L2("Dreiecke", "Triangles"), lfRes: L2("Auflösung", "Resolution"), lfMem: L2("Speicher", "Memory"),
  lfWelt: L2("Pflanzen + Welt", "Plants + world"), lfFlug: L2("Flug + Anzeigen", "Flight + HUD"), lfBild: L2("Bild aufbauen", "Render setup"), lfNo: L2("vom Browser gesperrt", "blocked by browser"),
  lfB1: L2("Bremse: Grafikkarte", "Limit: GPU"), lfB2: L2("Bremse: Prozessor", "Limit: CPU"), lfB3: L2("Läuft am Bildschirm-Limit", "Running at display limit"), lfB4: L2("Bremse: Browser oder anderes Programm", "Limit: browser or another program"),
  lfCopy: L2("Werte kopieren", "Copy values"), lfCopied: L2("Kopiert", "Copied"), lfBig: L2("Verlauf ein/aus", "Graph on/off"), lfClose: L2("Schließen (L)", "Close (L)"),
  sPerf: L2("Leistungsanzeige", "Performance display"), sPerfH: L2("Taste L schaltet sie jederzeit ein und aus.", "Press L to toggle it at any time."), sPKlein: L2("Klein", "Small"), sPGross: L2("Mit Verlauf", "With graph")
});
const N = 600, F = { bild: "#F2F0EA", cpu: "#7FB4D9", gpu: "#EFA14A" }, CSS = `
.ef-lf{position:absolute;z-index:60;width:268px;background:rgba(16,20,28,.9);color:#F2F0EA;border:1px solid rgba(255,255,255,.14);border-radius:10px;font:600 12px/1.45 inherit;font-family:inherit;pointer-events:auto;user-select:none;box-shadow:0 6px 24px rgba(0,0,0,.35)}
.ef-lf header{display:flex;align-items:center;gap:6px;padding:7px 8px 5px 11px;cursor:move;touch-action:none}.ef-lf header b{font-size:22px;line-height:1;font-variant-numeric:tabular-nums}.ef-lf header span{opacity:.7;flex:1}
.ef-lf header button{all:unset;cursor:pointer;width:24px;height:24px;border-radius:6px;display:grid;place-items:center;opacity:.75}.ef-lf header button:hover,.ef-lf header button:focus-visible{background:rgba(255,255,255,.14);opacity:1}
.ef-lf dl{display:grid;grid-template-columns:1fr auto;gap:1px 10px;margin:0;padding:2px 11px 8px}.ef-lf dt{opacity:.78;font-weight:500}.ef-lf dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}.ef-lf dt.ein{padding-left:14px;opacity:.6}.ef-lf dd.ein{opacity:.75;font-weight:500}
.ef-lf i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px;vertical-align:0}.ef-lf p{margin:0;padding:0 11px 8px;font-weight:700}.ef-lf canvas{display:block;width:246px;height:92px;margin:0 11px 8px}
.ef-lf .gross{display:none}.ef-lf.g .gross{display:block}.ef-lf.g dl .gross{display:block}.ef-lf footer{padding:0 11px 10px}.ef-lf footer button{all:unset;cursor:pointer;box-sizing:border-box;width:100%;text-align:center;padding:5px 8px;border-radius:6px;background:rgba(255,255,255,.1);font-weight:700}.ef-lf footer button:hover,.ef-lf footer button:focus-visible{background:rgba(255,255,255,.2)}
`;
const ms = (x) => (x < 10 ? x.toFixed(1).replace(".", PR.lang === "de" ? "," : ".") : Math.round(x)) + " ms", zahl = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(".", PR.lang === "de" ? "," : ".") + (PR.lang === "de" ? " Mio." : " M") : n >= 1e4 ? Math.round(n / 1e3) + (PR.lang === "de" ? " Tsd." : " k") : String(n));

export class Leistung {
  constructor(app) {
    this.app = app; this.an = false; this.r = app.engine.renderer; this.D = new Float32Array(N); this.C = new Float32Array(N); this.G = new Float32Array(N); this.k = 0; this.n = 0; this.T = {}; this.q = []; this.gNeu = 0; this.zT = 0;
    const m = app.settings.leistung || "aus"; if (m !== "aus") this.zeige(m);
  }
  /* m: "aus" | "klein" | "gross" */
  zeige(m) {
    const S = this.app.settings; S.leistung = m; store.set(KEYS.settings, S); if (m === "aus") { this.weg(); return; }
    if (!this.dom) this.bauen(); this.dom.classList.toggle("g", m === "gross"); this.klemmen(); this.zT = 0;
  }
  schalten() { this.zeige(this.an ? "aus" : this.app.settings.leistungM || "gross"); }
  weg() { this.an = false; if (this.dom) { this.dom.remove(); this.dom = null; } if (this.qa) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.qa = null; } this.q.forEach((q) => this.gl.deleteQuery(q.q)); this.q = []; this.r.info.autoReset = true; }
  bauen() {
    this.an = true; this.k = this.n = 0; this.last = 0; this.r.info.autoReset = false; const gl = this.gl = this.r.getContext(); this.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"); this.gpuDa = false; this.G.fill(0); this.g0 = 0;
    const d = this.dom = el("div", "ef-lf"), S = this.app.settings, zeile = (id, txt, c, kl) => "<dt class='" + (kl || "") + "'>" + (c ? "<i style='background:" + c + "'></i>" : "") + txt + "</dt><dd class='" + (kl || "") + "' data-w='" + id + "'></dd>";
    d.innerHTML = "<style>" + CSS + "</style><header><b data-w='fps'>–</b><span>FPS</span><button data-b='gross' title='" + t("lfBig") + "' aria-label='" + t("lfBig") + "'><svg width='14' height='14' viewBox='0 0 14 14' fill='none' stroke='currentColor' stroke-width='1.6'><path d='M1 11l3.5-5 3 3L13 2'/></svg></button><button data-b='zu' title='" + t("lfClose") + "' aria-label='" + t("lfClose") + "'><svg width='12' height='12' viewBox='0 0 12 12' stroke='currentColor' stroke-width='1.8'><path d='M1 1l10 10M11 1L1 11'/></svg></button></header>" +
      "<canvas class='gross' width='492' height='184'></canvas><dl>" + zeile("bild", t("lfFrame"), F.bild) + zeile("low", t("lfLow")) + zeile("cpu", t("lfCpu"), F.cpu) + zeile("c1", t("lfWelt"), "", "ein gross") + zeile("c2", t("lfFlug"), "", "ein gross") + zeile("c3", t("lfBild"), "", "ein gross") + zeile("gpu", t("lfGpu"), F.gpu) + zeile("calls", t("lfCalls"), "", "gross") + zeile("tri", t("lfTri"), "", "gross") + zeile("res", t("lfRes"), "", "gross") + zeile("mem", t("lfMem"), "", "gross") + "</dl><p data-w='br'></p><footer class='gross'><button data-b='kopie'>" + t("lfCopy") + "</button></footer>";
    this.W = {}; d.querySelectorAll("[data-w]").forEach((q) => { this.W[q.getAttribute("data-w")] = q; }); this.cv = d.querySelector("canvas"); this.app.root.appendChild(d);
    const P = S.leistungPos || [12, 12]; d.style.left = (P[0]) + "px"; d.style.top = P[1] + "px";
    d.addEventListener("click", (e) => { const b = e.target.closest("[data-b]"); if (!b) return; const a = b.getAttribute("data-b"); b.blur(); if (a === "zu") this.zeige("aus"); else if (a === "gross") { const m = S.leistung === "gross" ? "klein" : "gross"; S.leistungM = m; this.zeige(m); } else this.kopieren(b); });
    const h = d.querySelector("header"); h.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; h.setPointerCapture(e.pointerId); this.zug = [e.clientX - d.offsetLeft, e.clientY - d.offsetTop]; }); h.addEventListener("pointermove", (e) => { if (!this.zug) return; d.style.left = e.clientX - this.zug[0] + "px"; d.style.top = e.clientY - this.zug[1] + "px"; this.klemmen(); });
    ["pointerup", "pointercancel"].forEach((n) => h.addEventListener(n, () => { if (!this.zug) return; this.zug = null; S.leistungPos = [d.offsetLeft, d.offsetTop]; store.set(KEYS.settings, S); })); ["mousedown", "wheel", "pointerdown"].forEach((n) => d.addEventListener(n, (e) => e.stopPropagation()));
  }
  /* im Bild halten */
  klemmen() { const d = this.dom, R = this.app.root; if (!d) return; d.style.left = Math.max(0, Math.min(R.clientWidth - d.offsetWidth, d.offsetLeft)) + "px"; d.style.top = Math.max(0, Math.min(R.clientHeight - d.offsetHeight, d.offsetTop)) + "px"; }
  // ---------- Messung ----------
  beginn(now) { this.t0 = this.t1 = performance.now(); this.X = this.X || { welt: 0, flug: 0, bild: 0 }; if (this.last) { this.D[this.k] = now - this.last; this.da = true; } else this.da = false; this.last = now; this.r.info.reset(); }
  teil(n) { const j = performance.now(); this.T[n] = j - this.t1; this.t1 = j; if (n === "flug" && this.ext && this.q.length < 6) { const q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.qa = q; } }
  ende() {
    if (this.qa) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.q.push({ q: this.qa }); this.qa = null; }
    while (this.q.length) { const q = this.q[0].q; if (!this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) break; if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) { const v = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6; if (v > 0) { this.g0 = v; this.gpuDa = true; } } this.gl.deleteQuery(q); this.q.shift(); }
    this.T.bild = performance.now() - this.t1; if (!this.da) return; this.C[this.k] = this.T.welt + this.T.flug + this.T.bild; this.G[this.k] = this.g0; ["welt", "flug", "bild"].forEach((n) => { this.X[n] += (this.T[n] - this.X[n]) * 0.05; });
    this.k = (this.k + 1) % N; this.n = Math.min(N, this.n + 1); const j = performance.now(); if (j - this.zT > 250) { this.zT = j; this.schreiben(); }
  }
  /* die letzten sek Sekunden auswerten */
  werte(sek) {
    let s = 0, m = 0, c = 0, g = 0; const L = []; for (let i = 1; i <= this.n && s < sek * 1000; i++) { const k = (this.k - i + N) % N; s += this.D[k]; c += this.C[k]; g += this.G[k]; L.push(this.D[k]); m++; } if (!m) return null; L.sort((a, b) => b - a); const w = Math.max(1, Math.round(m * 0.01)); let l = 0; for (let i = 0; i < w; i++) l += L[i]; const med = L[Math.floor(m / 2)];
    return { fps: 1000 * m / s, bild: s / m, low: 1000 * w / l, cpu: c / m, gpu: this.gpuDa ? g / m : null, med: med, m: m };
  }
  bremse(A) { const hz = [60, 75, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 360], b = Math.max(A.cpu, A.gpu || 0); if (hz.some((h) => Math.abs(A.med - 1000 / h) < 0.35) && b < A.med * 0.9) return "lfB3"; if (A.gpu != null && A.gpu > A.bild * 0.75 && A.gpu >= A.cpu) return "lfB1"; if (A.cpu > A.bild * 0.75) return "lfB2"; return A.gpu == null ? (A.cpu < A.bild * 0.5 ? "lfB1" : "lfB2") : "lfB4"; }
  schreiben() {
    const A = this.werte(1), B = this.werte(5), W = this.W, I = this.r.info, set = (k, v) => { if (W[k].textContent !== v) W[k].textContent = v; }; if (!A) return;
    set("fps", String(Math.round(A.fps))); W.fps.style.color = A.fps >= 55 ? "#8FD694" : A.fps >= 30 ? "#F2CF66" : "#FF8A7A"; set("bild", ms(A.bild)); set("low", Math.round(B.low) + " FPS"); set("cpu", ms(A.cpu)); set("gpu", A.gpu == null ? (this.ext ? "…" : t("lfNo")) : ms(A.gpu)); set("br", this.n > 30 ? t(this.bremse(A)) : "");
    if (this.app.settings.leistung !== "gross") return; set("c1", ms(this.X.welt)); set("c2", ms(this.X.flug)); set("c3", ms(this.X.bild)); set("calls", String(I.render.calls)); set("tri", zahl(I.render.triangles)); const c = this.r.domElement; set("res", c.width + " × " + c.height); const M = performance.memory; set("mem", M ? Math.round(M.usedJSHeapSize / 1048576) + " MB" : "–"); this.malen();
  }
  /* Verlauf: 5 s, gemeinsame Skala in ms, Hilfslinien bei 60 und 30 Bildern pro Sekunde */
  malen() {
    const c = this.cv.getContext("2d"), w = 492, h = 184, SEK = 5000; c.clearRect(0, 0, w, h); let mx = 20, s = 0, m = 0; for (let i = 1; i <= this.n && s < SEK; i++) { const k = (this.k - i + N) % N; s += this.D[k]; mx = Math.max(mx, this.D[k]); m++; } mx = mx > 60 ? Math.min(120, mx) : mx > 34 ? 60 : mx > 20 ? 36 : 20; const y = (v) => h - 2 - Math.min(1, v / mx) * (h - 8);
    c.font = "600 18px system-ui, sans-serif"; [[1000 / 60, "60 FPS"], [1000 / 30, "30 FPS"]].forEach((q) => { if (q[0] > mx) return; c.fillStyle = "rgba(255,255,255,.16)"; c.fillRect(0, y(q[0]), w, 2); c.fillStyle = "rgba(255,255,255,.6)"; c.fillText(q[1], 4, y(q[0]) - 5); });
    const lin = (A, col, br) => { c.strokeStyle = col; c.lineWidth = br; c.lineJoin = "round"; c.beginPath(); let x = 0; for (let i = 1; i <= m; i++) { const k = (this.k - i + N) % N, X = w - x / SEK * w; if (i === 1) c.moveTo(X, y(A[k])); else c.lineTo(X, y(A[k])); x += this.D[k]; } c.stroke(); };
    lin(this.C, F.cpu, 2.5); if (this.gpuDa) lin(this.G, F.gpu, 2.5); lin(this.D, F.bild, 3);
  }
  kopieren(b) {
    const A = this.werte(5), I = this.r.info, S = this.app.settings, g = this.gl, e = g.getExtension("WEBGL_debug_renderer_info"), c = this.r.domElement; if (!A) return; const cam = this.app.engine.camera.position, r = (x) => x.toFixed(1), st = this.app.engine.style;
    const tx = ["EuroFly v" + PR.VERSION + " · " + this.app.modeName, "FPS " + r(A.fps) + " · 1 % " + r(A.low) + " · Bild " + r(A.bild) + " ms · CPU " + r(A.cpu) + " ms (Pflanzen " + r(this.X.welt) + ", Flug " + r(this.X.flug) + ", Bild " + r(this.X.bild) + ") · GPU " + (A.gpu == null ? "?" : r(A.gpu) + " ms"), "Befehle " + I.render.calls + " · Dreiecke " + I.render.triangles + " · Netze " + I.memory.geometries + " · Texturen " + I.memory.textures, "Auflösung " + c.width + "x" + c.height + " · DPR " + devicePixelRatio + " · Skala " + GQ.scale + " %", "Stufe " + S.grafik + " · Schatten " + (GQ.sAn ? GQ.sMap + "/" + GQ.sWeit + " m" : "aus") + " · Sicht " + GQ.sicht + " m · Spiegelung " + (GQ.spAn ? GQ.spWas : "aus") + " · Look " + (st && st.aktiv() ? "an" : "aus"), "Ort " + [cam.x, cam.y, cam.z].map(Math.round).join(", "), e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ""].join("\n");
    this.text = tx; const ok = () => { b.textContent = t("lfCopied"); setTimeout(() => { b.textContent = t("lfCopy"); }, 1500); }; const alt = () => { const a = document.createElement("textarea"); a.value = tx; document.body.appendChild(a); a.select(); try { document.execCommand("copy"); ok(); } catch (er) { /* nichts zu machen */ } a.remove(); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tx).then(ok, alt); else alt();
  }
}
