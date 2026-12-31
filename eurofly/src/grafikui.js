// ===== grafikui.js · Grafik-Editor (seit Euro Flight Simulator v0.71) =====
// GrafikEditor: das Fenster mit den drei Stufen Niedrig, Mittel und Hoch und allen Reglern aus grafikwerte.js (GF_FELDER). Wirkt sofort und wird im Browser gespeichert.
// Export/Import als JSON mit allen drei Stufen: Noah schickt die Datei, sie wird als Standard für alle Spieler eingebaut (GF_STD).
// GrafikModus: eigener Modus mit freier Kamera und sechs Blicken (Küste, Stadt, Flughafen, Wald, Wiese, von oben). „Im Flug testen“ öffnet dasselbe Fenster über einem freien Flug (app.ged).
import { PR, L2, t, addTexts, el, esc, store, KEYS } from "ef/core.js";
import { GF_FELDER, GF_GRUPPEN, GF_STD, GF_STUFEN, GF_VER } from "ef/grafikwerte.js";
import { presets, presetsSichern, presetsSetzen, grafikAnwenden, grafikStufe, grafikWaehlen } from "ef/grafik.js";
import { WolkenModus } from "ef/wolkenui.js";
import { TYPEN } from "ef/road.js";

addTexts({
  gfT: L2("Grafik-Editor", "Graphics editor"), gfSt: L2("Diese Stufe bearbeiten (gilt sofort im Bild)", "Edit this preset (applies to the image at once)"), gfKop: L2("Stufe kopieren", "Copy preset"), gfKopH: L2("Überschreibt die Stufe, die du gerade bearbeitest, mit allen Werten von:", "Overwrites the preset you are editing with all values from:"), gfKopF: L2("„{a}“ mit allen Werten von „{b}“ überschreiben?", "Overwrite “{a}” with all values from “{b}”?"),
  gfBl: L2("Vorschau: Blick, Zeit und Wetter", "Preview: view, time and weather"), gfBlH: L2("Nur zum Ansehen, gehört nicht zu den Stufen.", "Only for viewing, not part of the presets."), gfAuto: L2("Kamera fliegt von selbst geradeaus", "Camera flies straight ahead by itself"),
  gfNull: L2("↺ Standard", "↺ Default"), gfNullF: L2("Alle Werte der Stufe „{a}“ auf den Standard zurücksetzen?", "Reset all values of the preset “{a}” to the default?"), gfAB: L2("Halten: Standard dieser Stufe zeigen", "Hold: show this preset's default"), gfFlug: L2("✈ Im Flug testen", "✈ Test in flight"), gfOk: L2("Alle drei Stufen geladen.", "All three presets loaded."), gfSchl: L2("Das ist keine Grafik-Datei.", "This is not a graphics file."), gfKlein: L2("Fenster ein- und ausklappen", "Collapse or expand the panel")
});
const T = (de, en) => (PR.lang === "en" ? en : de), EINH = { " Zeilen": " rows", " Schritte": " steps", " Bilder": " frames" }, einh = (u) => (PR.lang === "en" && EINH[u]) || u, zahl = (v, s) => (s < 1 ? v.toFixed(2).replace(/0$/, "").replace(".", PR.lang === "en" ? "." : ",") : Math.round(v) >= 1000 ? Math.round(v).toLocaleString(PR.lang === "en" ? "en-US" : "de-DE") : String(Math.round(v)));
const F = Object.fromEntries(GF_FELDER.map((f) => [f[1], f])), NAME = { low: "sLow", mid: "sMid", high: "sHigh" }, LANGSAM = { baumQ: 700, grasQ: 700, msaa: 250, sMap: 250, sFernMap: 250, scale: 250 };
const wert = (f, v) => (f[4] === "an" ? T(v ? "An" : "Aus", v ? "On" : "Off") : Array.isArray(f[4][0]) ? ((q) => (q ? T(q[1], q[2]) : v))(f[4].find((q) => q[0] === v)) : zahl(v, f[4][2]) + einh(f[5]));
export const GF_CSS = `.ef-root .ef-seg button[data-set][aria-pressed="true"]{background:#7FA8D0;border-color:#7FA8D0;color:#14181F}.ef-gfst{padding:8px 12px 10px;border-bottom:1px solid #2E3035}.ef-gfst p{margin:0 0 6px!important}.ef-gfst .ef-seg button{font-weight:700;padding:9px 6px}.ef-gf .ef-row small,.ef-gfz small{display:block;color:#7F848C;font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;margin-top:1px}.ef-gfz{margin:9px 0}.ef-gfz>span{font-size:12.5px;display:flex;gap:8px;align-items:center;margin-bottom:4px}.ef-gfz>span b{font-weight:500;flex:1}.ef-gfz.neu>span::before{content:"";flex:0 0 6px;height:6px;border-radius:50%;background:#EDAF8A}.ef-gfz .ef-seg button{font-size:12px!important;padding:6px 5px!important}.ef-gf .ef-gfh{margin:-2px 0 8px;font-size:11.5px;line-height:1.4;color:#9A9EA6}.ef-gf.zu{height:auto!important;bottom:auto!important}.ef-gf.zu .ef-sebody,.ef-gf.zu .ef-wkf,.ef-gf.zu .ef-gfst{display:none!important}
.ef-root .ef-edk{position:absolute;right:12px;top:10px;width:34px;height:34px;min-width:0;padding:0!important;display:grid;place-items:center;cursor:pointer;opacity:.3;color:#fff;background:none;border:0;border-radius:8px;pointer-events:auto;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}.ef-root .ef-edk:hover,.ef-root .ef-edk:focus-visible,.ef-root .ef-edk[aria-expanded="true"]{opacity:1;background:rgba(20,22,26,.75)}
.ef-edp{position:absolute;right:14px;top:52px;width:250px;display:flex;flex-direction:column;gap:6px;background:rgba(20,22,26,.94);border:1px solid #34373D;border-radius:10px;padding:12px;pointer-events:auto}.ef-edp[hidden]{display:none}.ef-edp b{font-size:13px;color:#C6C5B9}.ef-edp .ef-mb{width:100%;padding:9px 12px!important;font-size:15px!important}.ef-edp label{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:#B9BCC2;margin-top:4px;cursor:pointer}`;

export class GrafikEditor {
  /* o.modus = GrafikModus (mit Blicken) oder leer (im Flug), o.zu = beim Schließen */
  constructor(app, o) {
    this.app = app; this.o = o || {}; this.offen = new Set(["blick", "bild", "spiegel"]); this.fps = 60; const r = this.root = el("div", "ef-se ef-wk ef-gf"); app.ui.appendChild(r); ["pointerdown", "wheel", "dblclick"].forEach((k) => r.addEventListener(k, (e) => e.stopPropagation()));
    r.addEventListener("keydown", (e) => { if (e.code !== "Escape") e.stopPropagation(); }); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("click", (e) => this.click(e)); r.addEventListener("change", (e) => { if (e.target.type === "range") e.target.blur(); });   /* sonst bewegen die Pfeiltasten den Regler statt das Flugzeug */
    r.addEventListener("dblclick", (e) => { const b = e.target.closest("[data-gfn]"); if (b) { const k = b.getAttribute("data-gfn"); this.setze(k, GF_STD[this.st][k]); this.bauen(); } }); r.addEventListener("toggle", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-g"); if (k) this.offen[e.target.open ? "add" : "delete"](k); }, true);
    r.addEventListener("pointerdown", (e) => { if (e.target.closest("[data-gf=ab]")) { this.halt = true; const P = this.P; grafikAnwenden(app, Object.assign({}, GF_STD[this.st], { baumQ: P.baumQ, grasQ: P.grasQ })); } }, true); this.los = () => { if (this.halt) { this.halt = false; grafikAnwenden(app); } }; window.addEventListener("pointerup", this.los);
    this.lf0 = app.settings.leistung || "aus"; if (!app.lf.an) app.lf.zeige("gross"); this.bauen();
  }
  get st() { return grafikStufe(this.app); }
  get P() { return presets()[this.st]; }
  drei(f) { return GF_STUFEN.map((s) => T({ low: "N", mid: "M", high: "H" }[s], { low: "L", mid: "M", high: "H" }[s]) + " " + wert(f, presets()[s][f[1]])).join(" · "); }
  reihe(f) {
    const [, k, de, en, a, u] = f, v = this.P[k], neu = v !== GF_STD[this.st][k] ? " neu" : "", n = '<b data-gfn="' + k + '" title="' + esc(t("wkDop")) + '">' + T(de, en) + "</b>", h = f[9] ? '<p class="ef-gfh">' + T(f[9], f[10]) + "</p>" : "", d = "<small>" + this.drei(f) + "</small>";
    if (a === "an" || Array.isArray(a[0])) return '<div class="ef-gfz' + neu + '" data-r="' + k + '"><span>' + n + '</span><div class="ef-seg">' + (a === "an" ? [[0, "Aus", "Off"], [1, "An", "On"]] : a).map((q) => '<button data-gfw="' + k + '" data-v="' + q[0] + '" aria-pressed="' + (q[0] === v) + '">' + T(q[1], q[2]) + "</button>").join("") + "</div>" + d + "</div>" + h;
    return '<label class="ef-row' + neu + '" data-r="' + k + '"><span>' + n + "<em>" + zahl(v, a[2]) + einh(u) + '</em></span><input type="range" data-gfp="' + k + '" min="' + a[0] + '" max="' + a[1] + '" step="' + a[2] + '" value="' + v + '">' + d + "</label>" + h;
  }
  bauen() {
    const M = this.o.modus, alt = this.root.querySelector(".ef-sebody"), y = alt ? alt.scrollTop : 0, st = this.st, D = (k, n, inn) => '<details data-g="' + k + '"' + (this.offen.has(k) ? " open" : "") + "><summary>" + n + "</summary>" + inn + "</details>", seg = (att) => '<div class="ef-seg">' + GF_STUFEN.map((s) => "<button " + att + '="' + s + '"' + (att === "data-gfs" ? ' aria-pressed="' + (s === st) + '"' : s === st ? " disabled" : "") + ">" + t(NAME[s]) + "</button>").join("") + "</div>";
    let h = '<div class="ef-sehead"><b>🖥 ' + t("gfT") + '</b><span style="flex:1"></span>' + (M ? "" : '<button data-gf="klein" title="' + esc(t("gfKlein")) + '">–</button>') + '<button data-gf="zu" title="Esc">' + (M ? t("wkSchl2") : "✕") + '</button></div><div class="ef-gfst"><p class="ef-dim">' + t("gfSt") + "</p>" + seg("data-gfs") + '</div><div class="ef-sebody">';
    if (M) h += D("blick", t("gfBl"), '<p class="ef-dim">' + t("gfBlH") + '</p><div class="ef-wkbl">' + M.blicke.map((b) => '<button data-gfb="' + b.k + '" aria-pressed="' + (M.blick === b.k) + '">' + (b.n[PR.lang] || b.n.de) + "</button>").join("") + '</div><label class="ef-row"><span><b>' + t("wkZeit") + "</b><em>" + this.uhr(M.zeit) + '</em></span><input type="range" data-gfz min="0" max="24" step="0.05" value="' + M.zeit + '"></label><label class="ef-row"><span><b>' + T("Wolkenmenge", "Cloud amount") + "</b><em>" + Math.round(M.W.menge) + ' %</em></span><input type="range" data-gfm min="0" max="100" step="1" value="' + M.W.menge + '"></label><label class="ef-chk"><input type="checkbox" data-gfa' + (M.auto ? " checked" : "") + "> " + t("gfAuto") + "</label>");
    GF_GRUPPEN.forEach((g) => { h += D(g[0], T(g[1], g[2]), GF_FELDER.filter((f) => f[0] === g[0]).map((f) => this.reihe(f)).join("")); });
    h += D("kopie", t("gfKop"), '<p class="ef-dim">' + t("gfKopH") + "</p>" + seg("data-gfk")) + '</div><div class="ef-wkf"><div class="ef-wkms"></div><div class="ef-btns"><button data-gf="exp" class="ef-pri">' + t("wkExp") + '</button><button data-gf="imp">' + t("wkImp") + '</button><button data-gf="null">' + t("gfNull") + '</button><button data-gf="ab" style="grid-column:1/-1;margin-right:48px">' + t("gfAB") + "</button>" + (M ? '<button data-gf="flug" style="grid-column:1/-1;margin-right:48px">' + t("gfFlug") + "</button>" : "") + '</div><input type="file" accept=".json,application/json" hidden></div>';
    this.root.innerHTML = h; this.root.querySelector(".ef-sebody").scrollTop = y; this.root.querySelector("input[type=file]").addEventListener("change", (e) => this.lesen(e.target));
  }
  uhr(z) { const m = Math.round(z * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  setze(k, v) {
    const f = F[k]; if (!f) return; this.P[k] = +v; clearTimeout(this.tS); this.tS = setTimeout(presetsSichern, 400); clearTimeout(this.tA); const w = LANGSAM[k] || 40; this.warte = Math.max(this.warte || 0, w); this.tA = setTimeout(() => { this.warte = 0; grafikAnwenden(this.app); }, this.warte);
    const r = this.root.querySelector('[data-r="' + k + '"]'); if (!r) return; r.classList.toggle("neu", this.P[k] !== GF_STD[this.st][k]); const e = r.querySelector("em"), s = r.querySelector("small"); if (e) e.textContent = zahl(this.P[k], f[4][2]) + einh(f[5]); if (s) s.textContent = this.drei(f);
  }
  input(e) {
    const q = e.target, k = q.getAttribute("data-gfp"), M = this.o.modus; if (k) { this.setze(k, q.value); return; } if (!M) return; const em = q.parentNode.querySelector("em");
    if (q.hasAttribute("data-gfz")) { M.setZeit(+q.value); em.textContent = this.uhr(M.zeit); } else if (q.hasAttribute("data-gfm")) { M.W.menge = +q.value; em.textContent = q.value + " %"; M.wetter(); } else if (q.hasAttribute("data-gfa")) M.auto = q.checked;
  }
  click(e) {
    const b = e.target.closest("button"); if (!b) return; const A = (k) => b.getAttribute(k), a = A("data-gf"), M = this.o.modus, app = this.app, n = t(NAME[this.st]);
    if (A("data-gfs")) { grafikWaehlen(app, A("data-gfs")); this.bauen(); } else if (A("data-gfw")) { this.setze(A("data-gfw"), A("data-v")); b.parentNode.querySelectorAll("button").forEach((q) => q.setAttribute("aria-pressed", String(q === b))); }
    else if (A("data-gfb") && M) { M.geh(A("data-gfb")); this.bauen(); } else if (A("data-gfk")) { const s = A("data-gfk"); if (window.confirm(t("gfKopF").replace("{a}", n).replace("{b}", t(NAME[s])))) { Object.assign(this.P, presets()[s]); this.fertig(); } }
    else if (a === "zu") this.zu(true); else if (a === "klein") this.root.classList.toggle("zu"); else if (a === "imp") this.root.querySelector("input[type=file]").click(); else if (a === "exp") this.export();
    else if (a === "null") { if (window.confirm(t("gfNullF").replace("{a}", n))) { Object.assign(this.P, GF_STD[this.st]); this.fertig(); } } else if (a === "flug") app.flug({}).then(() => { if (app.modeName === "flight" && !app.ged) app.ged = new GrafikEditor(app, {}); });
  }
  fertig() { presetsSichern(); grafikAnwenden(this.app); this.bauen(); }
  export() {
    const S = presets(), g = {}, r = this.app.engine.renderer, L = this.app.lf; GF_STUFEN.forEach((s) => { g[s] = Object.fromEntries(GF_FELDER.filter((f) => S[s][f[1]] !== GF_STD[s][f[1]]).map((f) => [f[1], [GF_STD[s][f[1]], S[s][f[1]]]])); });
    let gpu = ""; try { const c = r.getContext(), x = c.getExtension("WEBGL_debug_renderer_info"); gpu = String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER) || ""); } catch (er) {}
    const o = { typ: "eurofly-grafik", v: 1, ver: GF_VER, spiel: PR.VERSION, stufen: S, geaendert: g, gewaehlt: this.st, rechner: { grafikkarte: gpu, bild: [r.domElement.width, r.domElement.height], fps: Math.round(this.fps), grafik_ms: L.an && L.gpuDa ? Math.round(L.g0 * 10) / 10 : null } };
    const u = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = "EuroFly_Grafik.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 15000);
  }
  lesen(inp) { const f = inp.files[0]; inp.value = ""; if (!f) return; f.text().then((x) => { const o = JSON.parse(x); if (!o || o.typ !== "eurofly-grafik" || !o.stufen) throw 0; presetsSetzen(o.stufen); grafikAnwenden(this.app); this.bauen(); this.app.toast(t("gfOk")); }).catch(() => this.app.toast(t("gfSchl"), 4000)); }
  update(dt) { if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05; if ((this.uT = (this.uT || 0) - dt) > 0) return; this.uT = 0.5; const L = this.app.lf, e = this.root.querySelector(".ef-wkms"); if (e) e.textContent = t("wkFps").replace("{f}", Math.round(this.fps)) + (L.an && L.gpuDa ? " · " + T("Grafikkarte ", "GPU ") + L.g0.toFixed(1).replace(".", PR.lang === "en" ? "." : ",") + " ms" : ""); }
  zu(menue) { if (this.weg) return; this.weg = true; window.removeEventListener("pointerup", this.los); clearTimeout(this.tS); clearTimeout(this.tA); presetsSichern(); grafikAnwenden(this.app); if (this.app.lf.an && this.lf0 !== this.app.settings.leistung) this.app.lf.zeige(this.lf0); this.root.remove(); if (this.app.ged === this) this.app.ged = null; if (menue && this.o.zu) this.o.zu(); }
  dispose() { this.zu(false); }
}

/* Blicke: wo = Stelle suchen (siehe stelle), h = Höhe über Boden oder Meer, d = Abstand zur Mitte, neig = Neigung in Grad */
const BL = [
  { k: "kueste", n: L2("Küste", "Coast"), h: 45, d: 2400, neig: 2, zeit: 10, menge: 40 }, { k: "stadt", n: L2("Stadt", "City"), h: 150, d: 950, neig: -6, zeit: 15, menge: 30 }, { k: "flughafen", n: L2("Flughafen", "Airport"), h: 45, d: 420, neig: -4, zeit: 9, menge: 35 },
  { k: "wald", n: L2("Wald", "Forest"), h: 45, d: 0, neig: -7, zeit: 16, menge: 25 }, { k: "wiese", n: L2("Wiese", "Meadow"), h: 2.5, d: 0, neig: -1, zeit: 11, menge: 30 }, { k: "hoch", n: L2("Von oben", "From above"), h: 3000, d: 7000, neig: -14, zeit: 14, menge: 25 }
];
export class GrafikModus extends WolkenModus {
  get blicke() { return BL; }
  get erster() { return "kueste"; }
  editor(app) { return new GrafikEditor(app, { modus: this, zu: () => app.menue() }); }
  /* passende Stelle auf der Map suchen: [x, z] der Mitte und Blickrichtung. Ergebnis wird je Map gemerkt */
  stelle(k) {
    const w = this.app.world, T = w.terrain, H = (x, z) => (T.inside(x, z) ? T.heightAt(x, z) : -100), wy = w.env.wOn ? +w.env.wY || 0 : -1e9, C = GrafikModus.C && GrafikModus.C.map === w.name + w.stdN ? GrafikModus.C : (GrafikModus.C = { map: w.name + w.stdN }); if (C[k]) return C[k]; const M = this.M, L = w.apInfo || []; let r = null;
    if (k === "stadt" && w.bauten.l.length) { const G = new Map(); let b = null; w.bauten.l.forEach((e) => { const q = Math.round(e[1] / 700) + "," + Math.round(e[2] / 700), g = G.get(q) || [0, 0, 0]; g[0]++; g[1] += e[1]; g[2] += e[2]; G.set(q, g); if (!b || g[0] > b[0]) b = g; }); r = [b[1] / b[0], b[2] / b[0]]; }
    else if (k === "flughafen") { let b = null; w.roads.forEach((q) => { if ((TYPEN[q.typ] || {}).mark === "piste" && q.S.length > 1 && (!b || q.len > b.len)) b = q; }); if (b) { const p = b.S[0].p, q = b.S[b.S.length - 1].p; r = [p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z)]; } }   /* über der Schwelle der längsten Bahn, Blick die Bahn entlang */
    else if (k === "wald" || k === "wiese") { const la = k === "wald" ? 2 : 0; let b = -1; for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const x = M.x + i * 1100, z = M.z + j * 1100; if (H(x, z) < wy + 8) continue; let n = 0; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) if (T.inside(x + a * 180, z + c * 180) && T.layerAt(x + a * 180, z + c * 180) === la) n++; n -= Math.hypot(i, j) * 0.3; if (n > b) { b = n; r = [x, z]; } } }
    else if (k === "kueste" || k === "hoch") {   /* Wasser vorn, dahinter der steilste Berg */
      let b = 0; for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const x = M.x + i * 900, z = M.z + j * 900; if (H(x, z) > wy - 2) continue; for (let q = 0; q < 12; q++) { const a = q * Math.PI / 6, s = Math.sin(a), c = Math.cos(a); let ok = true; for (let d = 300; d <= 1500; d += 400) if (H(x + s * d, z + c * d) > wy - 1) { ok = false; break; } if (!ok) continue; let m = 0; for (let d = 1800; d < 6000; d += 700) m = Math.max(m, (H(x + s * d, z + c * d) - wy) / d); m *= 1 - Math.hypot(i, j) * 0.004; if (m > b) { b = m; r = [x + s * 2400, z + c * 2400, a]; } } }
    }
    if (!r) r = [M.x, M.z]; if (r[2] == null) { let b = 1e9; for (let q = 0; q < 16; q++) { const a = q * Math.PI / 8, d = 1500; let m = 0; for (let s = 300; s <= d; s += 300) m = Math.max(m, H(r[0] - Math.sin(a) * s, r[1] - Math.cos(a) * s)); if (m < b) { b = m; r[2] = a; } } } return (C[k] = r);
  }
  geh(k) {
    const B = BL.find((b) => b.k === k), E = this.app.engine, w = this.app.world, c = E.camera; if (!B) return; this.blick = k; Object.assign(this.W, { menge: B.menge, dichte: 60, dicke: 40, struktur: 40 }); this.setZeit(B.zeit); const s = this.stelle(k), x = s[0] - Math.sin(s[2]) * B.d, z = s[1] - Math.cos(s[2]) * B.d, wy = w.env.wOn ? +w.env.wY || 0 : -1e9;
    c.position.set(x, Math.max(w.terrain.heightAt(x, z), wy, 0) + B.h, z); this.yaw = s[2] + Math.PI; this.pit = B.neig * Math.PI / 180; c.fov = 60; c.updateProjectionMatrix(); const p = E.style.post; if (p && p.w3) p.w3.vergessen(); this.wetter(); this.stellen();
  }
}
