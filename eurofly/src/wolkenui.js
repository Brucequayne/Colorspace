// ===== wolkenui.js · Wolken-Editor (seit Euro Flight Simulator v0.70) =====
// WolkenEditor: das Fenster mit allen Reglern aus wolken.js (FELDER). Wirkt sofort und wird im Browser gespeichert. Export/Import als JSON: Noah schickt die Datei, sie wird als Standard eingebaut (WK_STD).
// WolkenModus: eigener Modus im Hauptmenü mit freier Kamera, Uhrzeit, Wetter und sechs fertigen Blicken. Im Flug öffnet das Wetter-Fenster denselben Editor.
import * as THREE from "three";
import { PR, L2, t, addTexts, clamp, el, esc, store, KEYS } from "ef/core.js";
import { FELDER, GRUPPEN, WK_STD, WK_VER, norm } from "ef/wolken.js";
import { wolkenWerte } from "ef/wetter.js";
import { grafikWaehlen, grafikStufe } from "ef/grafik.js";
import { GQ } from "ef/grafikwerte.js";
import { Menu } from "ef/menu.js";
import { Regen } from "ef/regen.js";
import * as GB from "ef/gebiet.js";

addTexts({
  wkT: L2("Wolken-Editor", "Cloud editor"), wkBlick: L2("Vorschau: Blick und Wetter", "Preview: view and weather"), wkBlickH: L2("Nur zum Ansehen, ändert die Regler darunter nicht. Prüfe jede Einstellung in mehreren Blicken.", "Only for viewing, does not change the sliders below. Check every setting in several views."),
  wkZeit: L2("Uhrzeit", "Time of day"), wkMenge: L2("Menge (wie bedeckt)", "Amount (cloud cover)"), wkDichte: L2("Dichte", "Density"), wkDicke: L2("Dicke", "Thickness"), wkStr: L2("Struktur (sanft bis düster)", "Structure (soft to gloomy)"), wkGeb: L2("Wettergebiete (Wolken und klarer Himmel im Wechsel)", "Weather regions (clouds and clear sky alternating)"),
  wkExp: L2("⬇ Export", "⬇ Export"), wkImp: L2("⬆ Import", "⬆ Import"), wkNull: L2("↺ Standard", "↺ Default"), wkNullF: L2("Alle Regler auf den Standard zurücksetzen?", "Reset all sliders to the default?"), wkAB: L2("Halten: Standard zeigen", "Hold: show default"), wkMerk: L2("＋ Vorlage merken", "＋ Save preset"), wkName: L2("Name der Vorlage", "Name of the preset"), wkEig: L2("Eigene Vorlagen", "Your presets"),
  wkLow: L2("In dieser Grafikstufe laufen die einfachen Wolken. Die Regler wirken nur mit volumetrischen Wolken.", "This graphics preset uses the simple clouds. The sliders only affect volumetric clouds."), wkAn: L2("Auf Mittel stellen", "Set to medium"), wkDop: L2("Doppelklick auf den Namen: Standardwert", "Double-click the name: default value"),
  wkFlug: L2("WASD fliegen · Q/E runter/hoch · Maus ziehen: umsehen · Umschalt: schneller · Mausrad: Tempo · H: Fenster aus/an · Esc: Menü", "WASD fly · Q/E down/up · drag: look around · Shift: faster · wheel: speed · H: hide/show panel · Esc: menu"), wkOk: L2("Wolken geladen.", "Clouds loaded."), wkSchl: L2("Das ist keine Wolken-Datei.", "This is not a cloud file."), wkSchl2: L2("Menü", "Menu"),
  wkMs: L2("Wolken: {m} ms je Bild · {f} Bilder/s", "Clouds: {m} ms per frame · {f} fps"), wkFps: L2("{f} Bilder/s", "{f} fps")
});
const T = (de, en) => (PR.lang === "en" ? en : de);
/* Blicke: Startpunkt der Wolken (s), Name, Wetter, Uhrzeit, Höhe über dem Meer (g = über dem Boden), Neigung, Drehung gegen die Sonne, Sichtfeld */
const MITTE = { x: -23961.6, z: -23961.6 };   /* fester Ort auf der Hauptkarte, zusammen mit uhr (Startpunkt der Wolken) zeigt jeder Blick immer dieselben Wolken */
export const BLICKE = [
  { k: "schoen", uhr: 4800, n: L2("Schönwetter", "Fair weather"), w: { menge: 36, dichte: 60, dicke: 25, struktur: 35 }, zeit: 11.3, g: 120, neig: 13, dreh: 120, fov: 62 },
  { k: "meer", uhr: 1200, n: L2("Wolkenmeer", "Sea of clouds"), w: { menge: 96, dichte: 60, dicke: 45, struktur: 45 }, zeit: 15.9, h: 6200, neig: -8, dreh: 55, fov: 62 },
  { k: "turm", uhr: 900, n: L2("Abendturm", "Evening tower"), w: { menge: 42, dichte: 70, dicke: 80, struktur: 50 }, zeit: 17.2, h: 900, neig: 13, dreh: 125, fov: 50 },
  { k: "gegen", uhr: 0, n: L2("Gegenlicht", "Against the sun"), w: { menge: 50, dichte: 55, dicke: 60, struktur: 45 }, zeit: 16.9, h: 4200, neig: 0, dreh: 12, fov: 62 },
  { k: "regen", uhr: 3600, n: L2("Regen", "Rain"), w: { menge: 97, dichte: 80, dicke: 90, struktur: 80 }, zeit: 12, g: 260, neig: 4, dreh: 70, fov: 66 },
  { k: "drin", uhr: 900, n: L2("Zwischen den Wolken", "Among the clouds"), w: { menge: 50, dichte: 60, dicke: 60, struktur: 45 }, zeit: 14, h: 4200, neig: -2, dreh: 100, fov: 66 }
];
export const WK_CSS = `.ef-wk{bottom:0!important;width:min(380px,100vw)}.ef-wk .ef-sebody{padding-bottom:22px}.ef-wk details{border-top:1px solid #2E3035;margin:0 -12px;padding:0 12px}.ef-wk details[open]{padding-bottom:12px}.ef-wk summary{cursor:pointer;padding:10px 0;font-weight:700;color:#ECEAE4;list-style:none}.ef-wk summary::before{content:"▸ ";color:#8A8E96}.ef-wk details[open]>summary::before{content:"▾ "}.ef-wk .ef-row span{display:flex;justify-content:space-between;gap:8px}.ef-wk .ef-row em{font-style:normal;color:#A9ACB2;white-space:nowrap}.ef-wk .ef-row.neu span::before{content:"";flex:0 0 6px;height:6px;border-radius:50%;background:#EDAF8A;align-self:center;order:-1}.ef-wk .ef-row span b{font-weight:500;flex:1}.ef-wkbl{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin:8px 0}.ef-wkbl button,.ef-wkf button,.ef-wkv button{font-size:12px!important;padding:7px 6px!important}.ef-wkf{border-top:1px solid #2E3035;padding:10px 12px}.ef-wkf .ef-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:6px}.ef-wkms{font-size:12px;color:#A9ACB2;font-variant-numeric:tabular-nums}.ef-wkv{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.ef-wkhilfe{position:absolute;left:14px;bottom:12px;font-size:12px;color:#fff;background:rgba(18,19,22,.72);border-radius:8px;padding:7px 11px;max-width:calc(100vw - 420px);pointer-events:none}`;
const VKEY = "eurofly-wolken-vorlagen-v1", zahl = (v, s) => (s < 1 ? v.toFixed(1) : Math.round(v) >= 1000 ? Math.round(v).toLocaleString(PR.lang === "en" ? "en-US" : "de-DE") : String(Math.round(v)));

export class WolkenEditor {
  /* o.modus = WolkenModus (mit Blicken und Wetter) oder leer (im Flug), o.zu = beim Schließen */
  constructor(app, o) {
    this.app = app; this.o = o || {}; this.auf = new Set(["blick", "form", "licht"]); this.fps = 60; const r = this.root = el("div", "ef-se ef-wk"); app.ui.appendChild(r); ["pointerdown", "wheel", "dblclick"].forEach((k) => r.addEventListener(k, (e) => e.stopPropagation()));
    r.addEventListener("keydown", (e) => { if (e.code !== "Escape") e.stopPropagation(); }); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("click", (e) => this.click(e)); r.addEventListener("dblclick", (e) => { const b = e.target.closest("[data-wkn]"); if (b) this.setze(b.getAttribute("data-wkn"), WK_STD[b.getAttribute("data-wkn")], true); });
    r.addEventListener("toggle", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-g"); if (k) this.auf[e.target.open ? "add" : "delete"](k); }, true); const ab = (an) => (e) => { if (an && !e.target.closest("[data-wk=ab]")) return; if (an) { this.halt = this.P; this.st.wkP = norm(null); } else if (this.halt) { this.st.wkP = this.halt; this.halt = null; } this.frisch(); }; r.addEventListener("pointerdown", ab(true), true); this.los = ab(false); window.addEventListener("pointerup", this.los); this.bauen();
  }
  get st() { return this.app.engine.style; }
  get P() { return this.st.wkP; }
  frisch() { const p = this.st.post; if (p && p.w3) { p.w3.n = Math.min(p.w3.n, 2); p.w3.neuS = true; } }
  sichern() { clearTimeout(this.tmr); this.tmr = setTimeout(() => this.st.wkSpeichern(), 400); }
  reihe(f) {
    const [, k, de, en, a, b, s, u] = f, v = this.P[k], neu = v !== WK_STD[k] ? " neu" : ""; if (a === "farbe") return '<label class="ef-row ef-secol' + neu + '" data-r="' + k + '"><span><b data-wkn="' + k + '">' + T(de, en) + '</b></span><input type="color" data-wkp="' + k + '" value="' + esc(v) + '"></label>';
    return '<label class="ef-row' + neu + '" data-r="' + k + '"><span><b data-wkn="' + k + '" title="' + esc(t("wkDop")) + '">' + T(de, en) + "</b><em>" + zahl(v, s) + u + '</em></span><input type="range" data-wkp="' + k + '" min="' + a + '" max="' + b + '" step="' + s + '" value="' + v + '"></label>';
  }
  bauen() {
    const M = this.o.modus, st = this.root.querySelector(".ef-sebody"), y = st ? st.scrollTop : 0, low = !GQ.wArt, V = store.get(VKEY, []); let h = '<div class="ef-sehead"><b>☁ ' + t("wkT") + '</b><span style="flex:1"></span><button data-wk="zu" title="Esc">' + (M ? t("wkSchl2") : "✕") + '</button></div><div class="ef-sebody">';
    if (low) h += '<p class="ef-senote">' + t("wkLow") + '</p><button class="ef-pri" data-wk="an" style="margin-top:8px">' + t("wkAn") + "</button>";
    const d = (k, n, inn) => '<details data-g="' + k + '"' + (this.auf.has(k) ? " open" : "") + "><summary>" + n + "</summary>" + inn + "</details>";
    if (M) { const W = M.W, w = (k, n) => '<label class="ef-row"><span><b>' + t(n) + "</b><em>" + Math.round(W[k]) + ' %</em></span><input type="range" data-wkw="' + k + '" min="0" max="100" step="1" value="' + W[k] + '"></label>'; h += d("blick", t("wkBlick"), '<p class="ef-dim">' + t("wkBlickH") + '</p><div class="ef-wkbl">' + BLICKE.map((b) => '<button data-wkb="' + b.k + '" aria-pressed="' + (M.blick === b.k) + '">' + (b.n[PR.lang] || b.n.de) + "</button>").join("") + '</div><label class="ef-row"><span><b>' + t("wkZeit") + "</b><em>" + this.uhr(M.zeit) + '</em></span><input type="range" data-wkz min="0" max="24" step="0.05" value="' + M.zeit + '"></label>' + w("menge", "wkMenge") + w("dichte", "wkDichte") + w("dicke", "wkDicke") + w("struktur", "wkStr") + '<label class="ef-chk"><input type="checkbox" data-wkg' + (M.reg ? " checked" : "") + "> " + t("wkGeb") + "</label>"); }
    GRUPPEN.forEach((g) => { h += d(g[0], T(g[1], g[2]), FELDER.filter((f) => f[0] === g[0]).map((f) => this.reihe(f)).join("")); });
    h += d("vorl", t("wkEig"), '<div class="ef-wkv">' + (Array.isArray(V) ? V : []).map((v, i) => '<button data-wkv="' + i + '">' + esc(v.n) + '</button><button data-wkx="' + i + '" title="×">×</button>').join("") + '<button data-wk="merk">' + t("wkMerk") + "</button></div>") + "</div>";
    h += '<div class="ef-wkf"><div class="ef-wkms"></div><div class="ef-seg">' + [["low", "sLow"], ["mid", "sMid"], ["high", "sHigh"]].map((q) => '<button data-wkq="' + q[0] + '" aria-pressed="' + (grafikStufe(this.app) === q[0]) + '">' + t(q[1]) + "</button>").join("") + '</div><div class="ef-btns"><button data-wk="exp" class="ef-pri">' + t("wkExp") + '</button><button data-wk="imp">' + t("wkImp") + '</button><button data-wk="null">' + t("wkNull") + '</button><button data-wk="ab" style="grid-column:1/-1;margin-right:48px">' + t("wkAB") + '</button></div><input type="file" accept=".json,application/json" hidden></div>';
    this.root.innerHTML = h; const b = this.root.querySelector(".ef-sebody"); b.scrollTop = y; this.root.querySelector("input[type=file]").addEventListener("change", (e) => this.lesen(e.target));
  }
  uhr(z) { const m = Math.round(z * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  setze(k, v, zeigen) { const f = FELDER.find((q) => q[1] === k); if (!f) return; this.P[k] = f[4] === "farbe" ? v : clamp(+v, f[4], f[5]); this.frisch(); this.sichern(); const r = this.root.querySelector('[data-r="' + k + '"]'); if (!r) return; r.classList.toggle("neu", this.P[k] !== WK_STD[k]); const e = r.querySelector("em"); if (e) e.textContent = zahl(this.P[k], f[6]) + f[7]; if (zeigen) r.querySelector("input").value = this.P[k]; }
  input(e) {
    const q = e.target, k = q.getAttribute("data-wkp"), M = this.o.modus; if (k) { this.setze(k, q.value); return; } const em = q.parentNode.querySelector("em");
    if (M && q.hasAttribute("data-wkz")) { M.setZeit(+q.value); em.textContent = this.uhr(M.zeit); } else if (M && q.hasAttribute("data-wkw")) { const w = q.getAttribute("data-wkw"); M.W[w] = +q.value; em.textContent = q.value + " %"; M.wetter(); this.frisch(); } else if (M && q.hasAttribute("data-wkg")) { M.reg = q.checked; M.wetter(); this.frisch(); }
  }
  click(e) {
    const b = e.target.closest("button"); if (!b) return; const A = (k) => b.getAttribute(k), a = A("data-wk"), M = this.o.modus;
    if (A("data-wkb") && M) { M.geh(A("data-wkb")); this.bauen(); return; } if (A("data-wkq") || a === "an") { grafikWaehlen(this.app, A("data-wkq") || "mid"); this.bauen(); return; }
    if (A("data-wkv") != null) { const v = store.get(VKEY, [])[+A("data-wkv")]; if (v) this.lade(v.P); return; } if (A("data-wkx") != null) { const V = store.get(VKEY, []); V.splice(+A("data-wkx"), 1); store.set(VKEY, V); this.bauen(); return; }
    if (a === "zu") { if (this.o.zu) this.o.zu(); } else if (a === "imp") this.root.querySelector("input[type=file]").click(); else if (a === "null") { if (window.confirm(t("wkNullF"))) this.lade(null); } else if (a === "exp") this.export();
    else if (a === "merk") { const n = window.prompt(t("wkName"), ""); if (n) { const V = store.get(VKEY, []); (Array.isArray(V) ? V : []).push({ n: n.slice(0, 40), P: Object.assign({}, this.P) }); store.set(VKEY, V); this.auf.add("vorl"); this.bauen(); } }
  }
  lade(P) { this.st.wkP = norm(P); this.frisch(); this.sichern(); this.bauen(); }
  export() {
    const M = this.o.modus, o = { typ: "eurofly-wolken", v: 1, ver: WK_VER, spiel: PR.VERSION, P: this.P, geaendert: Object.fromEntries(FELDER.filter((f) => this.P[f[1]] !== WK_STD[f[1]]).map((f) => [f[1], [WK_STD[f[1]], this.P[f[1]]]])), stufe: grafikStufe(this.app), ansicht: M ? { blick: M.blick, zeit: M.zeit, wetter: M.W, gebiete: !!M.reg } : undefined };
    const u = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = "EuroFly_Wolken.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 15000);
  }
  lesen(inp) { const f = inp.files[0]; inp.value = ""; if (!f) return; f.text().then((x) => { const o = JSON.parse(x); if (!o || o.typ !== "eurofly-wolken" || !o.P) throw 0; this.lade(o.P); this.app.toast(t("wkOk")); }).catch(() => this.app.toast(t("wkSchl"), 4000)); }
  update(dt) { if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05; if ((this.uT = (this.uT || 0) - dt) > 0) return; this.uT = 0.4; const p = this.st.post, w = p && p.w3; if (w) w.messen = !(this.app.lf && this.app.lf.an);   /* die Leistungsanzeige misst selbst, beides zugleich geht nicht */  const m = w && w.ms, e = this.root.querySelector(".ef-wkms"); if (e) e.textContent = (m ? t("wkMs").replace("{m}", m.toFixed(1)) : t("wkFps")).replace("{f}", Math.round(this.fps)); }
  dispose() { window.removeEventListener("pointerup", this.los); if (this.halt) this.st.wkP = this.halt; clearTimeout(this.tmr); this.st.wkSpeichern(); const p = this.st.post; if (p && p.w3) p.w3.messen = false; this.root.remove(); }
}

/* Eigener Modus: frei über der Map fliegen und Wolken einstellen */
export class WolkenModus {
  constructor(app) {
    this.app = app; const E = app.engine, w = app.world; this.env0 = Object.assign({}, E.env); this.W = { menge: 50, dichte: 60, dicke: 50, struktur: 45, samen: 11 }; this.reg = false; this.zeit = 13; this.v = 180; this.yaw = 0; this.pit = 0; const L = w.apInfo || []; this.M = w.tiled && w.terrain.heightAt(MITTE.x, MITTE.z) > 0 ? MITTE : Menu.schoen(w) || { x: L.length ? L[0].cx : 0, z: L.length ? L[0].cz : 0 }; w.focus = null; w.sichtMin = 0;
    this.hilfe = el("div", "ef-wkhilfe"); this.hilfe.textContent = t("wkFlug"); app.ui.appendChild(this.hilfe); this.regen = new Regen(E, { ton: () => (app.settings.efSnd !== false ? 1 : 0) }); this.geh(this.erster); this.ed = this.editor(app);
    const c = E.renderer.domElement; this.dn = (e) => { this.zieh = [e.clientX, e.clientY]; c.setPointerCapture && c.setPointerCapture(e.pointerId); if (document.activeElement) document.activeElement.blur(); }; this.mv = (e) => { if (!this.zieh) return; const f = E.camera.fov / 60 * 0.0032; this.yaw += (e.clientX - this.zieh[0]) * f; this.pit = clamp(this.pit + (e.clientY - this.zieh[1]) * f, -1.5, 1.5); this.zieh = [e.clientX, e.clientY]; }; this.up = () => { this.zieh = null; }; this.wh = (e) => { e.preventDefault(); this.v = clamp(this.v * Math.pow(1.0014, -e.deltaY), 10, 4000); };
    c.addEventListener("pointerdown", this.dn); c.addEventListener("pointermove", this.mv); c.addEventListener("pointerup", this.up); c.addEventListener("wheel", this.wh, { passive: false }); this.cv = c;
  }
  /* GrafikModus (grafikui.js) ersetzt diese drei und geh() */
  get blicke() { return BLICKE; }
  get erster() { return "turm"; }
  editor(app) { return new WolkenEditor(app, { modus: this, zu: () => app.menue() }); }
  setZeit(z) { this.zeit = z; this.app.engine.setEnv({ time: z }); }
  wetter() { this.lok = null; }
  geh(k) {
    const B = BLICKE.find((b) => b.k === k), E = this.app.engine, w = this.app.world, c = E.camera; if (!B) return; this.blick = k; Object.assign(this.W, B.w); this.setZeit(B.zeit); const s = E.sunDir, a = Math.atan2(-s.x, -s.z) + B.dreh * Math.PI / 180, x = this.M.x + Math.sin(a) * 6000, z = this.M.z + Math.cos(a) * 6000, g = w.terrain.heightAt(x, z);
    c.position.set(x, B.h != null ? Math.max(B.h, g + 60) : Math.max(g, w.env.wOn ? +w.env.wY || 0 : -1e9) + B.g, z); this.yaw = a; this.pit = B.neig * Math.PI / 180; c.fov = B.fov; c.updateProjectionMatrix(); E.style.wkUhr = [Date.now() / 1000, B.uhr || 0]; const p = E.style.post; if (p && p.w3) p.w3.vergessen(); this.wetter(); this.stellen();
  }
  stellen() { const c = this.app.engine.camera; c.up.set(0, 1, 0); c.rotation.order = "YXZ"; c.rotation.set(this.pit, this.yaw, 0); c.updateMatrixWorld(); this.app.engine.focus(c.position); }
  key(e) { if (e.type !== "keydown" || e.repeat) return false; if (e.code === "Escape") { this.app.menue(); return true; } if (e.code === "KeyH" && !(e.target && e.target.tagName === "INPUT" && e.target.type === "text")) { this.ed.root.hidden = !this.ed.root.hidden; this.ed.root.style.display = this.ed.root.hidden ? "none" : ""; this.hilfe.hidden = this.ed.root.hidden; return true; } return false; }
  update(dt) {
    const E = this.app.engine, c = E.camera, I = this.app.input, S = E.style, f = (a, b) => (I.k(...a) ? 1 : 0) - (I.k(...b) ? 1 : 0), v = this.v * (I.k("ShiftLeft", "ShiftRight") ? 6 : 1) * dt, vor = f(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]) || (this.auto ? 1 : 0), re = f(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]), ho = f(["KeyE", "Space"], ["KeyQ"]);
    if (vor || re || ho) { const d = this.d || (this.d = new THREE.Vector3()); d.set(re, 0, -vor).applyQuaternion(c.quaternion); d.y += ho; c.position.addScaledVector(d, v); const T = this.app.world.terrain, g = T.heightAt(c.position.x, c.position.z) + 2; c.position.y = clamp(c.position.y, Math.max(g, 2), 16000); } this.stellen();
    const W = this.W, k = this.reg ? GB.staerke(W.menge) : 0; GB.setzen(k); const l = this.reg ? GB.menge(W.menge / 100, GB.feld(c.position.x, c.position.z), k) * 100 : W.menge; if (this.lok == null || Math.abs(l - this.lok) > 0.7) { this.lok = l; S.wetter = wolkenWerte(W, this.reg, this.reg ? l : null); } this.regen.update(dt); this.ed.update(dt);
  }
  dispose() { const c = this.cv, E = this.app.engine; c.removeEventListener("pointerdown", this.dn); c.removeEventListener("pointermove", this.mv); c.removeEventListener("pointerup", this.up); c.removeEventListener("wheel", this.wh); this.ed.dispose(); this.regen.dispose(); this.hilfe.remove(); GB.setzen(0); if (E.style) { E.style.wetter = null; E.style.wkUhr = null; } E.setEnv({ time: this.app.world.env.time, view: this.env0.view, fog: this.env0.fog }); }
}
