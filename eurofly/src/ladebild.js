// ===== ladebild.js · Ladebildschirm (seit Euro Flight Simulator v0.46) =====
// Liegt über dem Spiel, bis rund um den Startpunkt alles Grobe da ist. Früher entstanden Gelände, Wald, Häuser und Shader erst während man schon spielte (Ruckler).
// Ablauf: 1. Bild zeigen · 2. machen() baut den Modus auf (Flug, Menü …) · 3. Warteschlangen der Welt an der neuen Kameraposition abarbeiten ·
// 4. Shader übersetzen · 5. einmal in alle vier Richtungen zeichnen (Daten auf die Grafikkarte) · 6. ein paar Bilder verdeckt einlaufen, ausblenden.
// Solange app.lade gesetzt ist, steht das Spiel still (main.js): keine Physik, keine Tasten.
import * as THREE from "three";
import { addTexts, t, L2, el, esc, fmt, clamp, PR } from "ef/core.js";
import { hausLaden } from "ef/bauten.js";
import { lodLaden } from "ef/veglod.js";

addTexts({
  laHol: L2("Map wird heruntergeladen: {n} von {g} MB", "Downloading map: {n} of {g} MB"), laHolO: L2("Map wird heruntergeladen: {n} MB", "Downloading map: {n} MB"), laFehlT: L2("Die Map konnte nicht geladen werden", "The map could not be loaded"), laFehl: L2("Prüfe die Internetverbindung und versuch es nochmal. Die Map ist etwa 28 MB groß und wird nur beim ersten Start auf einem Gerät heruntergeladen.", "Check your internet connection and try again. The map is about 28 MB and is only downloaded the first time you start on a device."), laAlt: L2("Dieser Browser ist zu alt für die Map. Bitte aktualisiere ihn oder nimm eine aktuelle Version von Chrome, Edge oder Firefox.", "This browser is too old for the map. Please update it or use a current version of Chrome, Edge or Firefox."), laNoch: L2("Nochmal versuchen", "Try again"),
  laStart: L2("Map und Welt werden geladen", "Loading map and world"), laMenu: L2("Hauptmenü", "Main menu"), laFlug: L2("Freier Flug", "Free flight"),
  laWelt: L2("Gelände", "Terrain"), laHaus: L2("Gebäude und Objekte", "Buildings and objects"), laWald: L2("Wald und Wiesen", "Forests and meadows"), laShad: L2("Grafik vorbereiten", "Preparing graphics"), laShN: L2("Grafik vorbereiten: noch {n} Shader. Beim ersten Start nach einem Update dauert das länger.", "Preparing graphics: {n} shaders left. This takes longer on the first start after an update."), laBau: L2("Aufbau", "Setting up"), laKarte: L2("Hauptkarte", "Main map"),
  laT5: L2("Die Tastenbelegung steht im Pausenmenü (Esc).", "You'll find the controls in the pause menu (Esc)."), laT0: L2("N startet den freien Flug an einem anderen Flughafen neu.", "N restarts the free flight at another airport."), laT1: L2("L blendet die Leistungsanzeige ein.", "L shows the performance display."), laT2: L2("Uhrzeit und Wetter stellst du im Flug oben rechts ein.", "Set time of day and weather at the top right during the flight."), laT3: L2("Gegenwind verkürzt die Startstrecke. Die Flughafen-Auswahl zeigt die beste Bahn an.", "Headwind shortens the take-off run. The airport selection shows the best runway."), laT4: L2("Ruckelt es? Unter Einstellungen im Hauptmenü helfen Vegetationsdichte und Auflösung am meisten.", "Stuttering? In the main menu settings, vegetation density and resolution help the most.")
});
let tip = Math.floor(Math.random() * 6);
export const LADE_CSS = `
.ef-lade{position:absolute;inset:0;z-index:60;display:flex;flex-direction:column;justify-content:flex-end;padding:0 7vw 9vh;background:linear-gradient(180deg,#141C29 0%,#263850 46%,#6E7F95 74%,#D9A48A 100%);color:#EAF0F6;opacity:1;transition:opacity .45s;cursor:progress;user-select:none}
.ef-lade.ef-laweg{opacity:0;pointer-events:none}.ef-lade:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,20,30,0) 40%,rgba(14,20,30,.72) 100%)}.ef-lade>*{position:relative}
.ef-lade h1{margin:0 0 6px;font:800 clamp(30px,5vw,58px)/1 var(--f-display,system-ui,sans-serif);letter-spacing:-.02em}.ef-lade p{margin:0 0 22px;font-size:16px;color:#D3DEEA;min-height:1.3em}
.ef-labar{height:5px;border-radius:3px;background:rgba(234,240,246,.22);overflow:hidden;max-width:620px}.ef-labar i{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:#F2B391;border-radius:3px;transition:transform .2s linear}
.ef-lade small{display:flex;justify-content:space-between;max-width:620px;margin-top:9px;font-size:13px;color:#D3DEEA;font-variant-numeric:tabular-nums}.ef-lade em{margin-top:26px;font-style:normal;font-size:14px;color:rgba(234,240,246,.82);max-width:620px;line-height:1.45}
.ef-lafehl{margin-top:22px;max-width:620px;background:rgba(14,20,30,.86);border:1px solid rgba(229,128,111,.6);border-radius:16px;padding:16px 18px}.ef-lafehl b{font-size:18px}.ef-lade .ef-lafehl p{margin:6px 0 14px;font-size:15px;line-height:1.45}.ef-lafehl button{padding:10px 18px;border:0;border-radius:12px;background:#F2B391;color:#231610;font:700 15px system-ui,sans-serif;cursor:pointer}.ef-lafehl small{margin-top:10px;font-size:12px;opacity:.7}
.ef-lade img{align-self:flex-start;width:min(420px,70vw);margin:0 0 18px;filter:drop-shadow(0 8px 14px rgba(8,12,20,.35))}`;
const malen = () => new Promise((r) => { let f = 0; const ok = () => { if (!f) { f = 1; r(); } }; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 0))); setTimeout(ok, 400); });   /* erst wenn das Bild wirklich zu sehen ist (im Hintergrund-Tab ohne Bilder nach 0,4 s) */

class Ladebild {
  constructor(app, o) {
    this.app = app; this.o = o; this.p = 0; this.phase = "warten"; tip = (tip + 1) % 6;
    this.root = el("div", "ef-lade", (o.bild ? '<img alt="" src="' + o.bild + '">' : "") + "<h1>" + esc(o.titel || "Euro Flight Simulator") + "</h1><p>" + esc(o.text || "") + '</p><div class="ef-labar"><i></i></div><small><span></span><b></b></small><em>' + esc(t("laT" + tip)) + "</em>");
    ["pointerdown", "mousedown", "click", "wheel", "contextmenu"].forEach((n) => this.root.addEventListener(n, (e) => { e.stopPropagation(); if (n === "contextmenu") e.preventDefault(); }));
    app.root.appendChild(this.root); this.zeig(0, t("laBau"));
  }
  zeig(p, was) { this.p = Math.max(this.p, clamp(p, 0, 1)); this.root.querySelector(".ef-labar i").style.transform = "scaleX(" + this.p.toFixed(3) + ")"; this.root.querySelector("small b").textContent = Math.round(this.p * 100) + " %"; if (was) this.root.querySelector("small span").textContent = was; }
  /* Fortschritt des Downloads (v0.59) */
  holt(n, g) { const mb = (x) => (x / 1048576).toFixed(1).replace(".", PR.lang === "en" ? "." : ","); if (g) { this.root.querySelector(".ef-labar i").style.transform = "scaleX(" + Math.min(1, n / g).toFixed(3) + ")"; this.root.querySelector("small b").textContent = Math.round(Math.min(1, n / g) * 100) + " %"; } this.root.querySelector("small span").textContent = fmt(t(g ? "laHol" : "laHolO"), { n: mb(n), g: mb(g) }); }
  /* Download gescheitert: sagen, was los ist, und auf „Nochmal versuchen“ warten */
  fehler(grund) {
    return new Promise((res) => {
      const d = el("div", "ef-lafehl", "<b>" + esc(t("laFehlT")) + "</b><p>" + esc(t(grund === "gz" ? "laAlt" : "laFehl")) + "</p><button type=\"button\">" + esc(t("laNoch")) + "</button><small>" + esc(grund || "") + "</small>");
      d.querySelector("button").addEventListener("click", () => { d.remove(); this.root.style.cursor = ""; res(); }); this.root.appendChild(d); this.root.style.cursor = "default";
    });
  }
  /* Kamera an den neuen Ort stellen: ein Bild des Modus rechnen, dann anhalten */
  beginn() {
    const A = this.app, M = A.mode; if (M && M.update) M.update(0.016); if (M && M.js) M.js.set(0, false, {});   /* Triebwerke stumm, solange geladen wird */
    this.modelle = false; Promise.all([hausLaden(), lodLaden()]).then(() => { this.modelle = true; }, () => { this.modelle = true; });
    this.t0 = performance.now(); this.max0 = 0; this.phase = "welt";
    return new Promise((r) => { this.fertig = r; });
  }
  /* was fehlt noch? pflicht = ohne das geht es nicht los, kuer = schön, aber nur bis zur Zeitgrenze */
  rest() {
    const W = this.app.world, V = W.veg, T = W.terrain; let g = 0; if (T.tiles) T.tiles.forEach((k) => { g += k.queue.length; }); else g = (T.queue || []).length;
    let o = this.modelle ? 0 : 3; if (W.bauten) o += W.bauten.warten.size + W.bauten.schmutz.size + W.bauten.dekod.size; W.objs.list.forEach((q) => { const K = q.root && q.root.userData.kat; if (K && K.A && K.A._p && !K.A._m) o++; });
    let nah = 0, fern = 0; (V.proc.todo || []).forEach((q) => { if (q.kind === 2 || q.d > 1100) fern++; else nah++; }); (V.decke.todo || []).forEach((q) => { if (q.p < 0.5) nah++; else fern++; });
    return { g: g, o: o, nah: nah, fern: fern };
  }
  /* jedes Bild statt des Spiels (main.js) */
  tick() {
    if (this.phase !== "welt") return; const A = this.app, W = A.world, V = W.veg, c = A.engine.camera, f = W.focus || c.position, T = W.terrain, zeit = performance.now() - this.t0;
    W.update(0.016); if (T.update) T.update(f.x, f.z, W.sicht(), !!W.allTiles, 26); V.proc.update(c.position, 22); V.decke.update(c.position, 14);
    const R = this.rest(), G = R.g * 3 + R.o * 6 + R.nah + R.fern * 0.6; this.max0 = Math.max(this.max0, G, 1);
    const pflicht = R.g + R.o + R.nah, max = this.o.max || 12000; this.zeig(Math.max(0.08 + 0.72 * (1 - G / this.max0), 0.08), t(R.g ? "laWelt" : R.o ? "laHaus" : "laWald"));
    if ((!pflicht && (!R.fern || zeit > (this.o.kuer || 5000))) || zeit > max) { this.phase = "grafik"; this.offen = R; this.zeig(0.82, t("laShad")); this.grafik().then(this.fertig, (e) => { console.warn("Laden: Grafik", e); this.fertig(); }); }
  }
  /* Shader übersetzen lassen und warten, bis alle fertig sind (eigene Schleife statt compileAsync: die bricht ab, wenn ein Material kein Programm hat). ab, bis = Bereich im Balken */
  async shader(max, ab, bis) {
    const E = this.app.engine, r = E.renderer, M = E.shader(), t0 = performance.now(); if (!r.extensions.has("KHR_parallel_shader_compile")) return;
    await this.warte(Array.from(new Set(M.map((m) => r.properties.get(m).currentProgram).filter((p) => p && p.isReady))), t0 + max, ab, bis);
    /* v0.72: Probebilder in alle Richtungen, bis kein neuer Shader mehr auftaucht (Schatten, Wolken, Spiegelung, Regen, Nachbearbeitung). Vorher kamen diese erst im Spiel dran, jeder ein Standbild */
    const w = E.wache, c = E.camera, q = c.quaternion.clone(), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Quaternion(); if (!w || !w.kann) return;
    for (let i = 0; i < 8 && !this.weg && performance.now() - t0 < max; i++) {
      let L = []; try { for (let k = 0; k < 4; k++) { c.quaternion.copy(q).premultiply(D.setFromAxisAngle(Y, k * Math.PI / 2)); c.updateMatrixWorld(); L = L.concat(w.probe(() => E.render())); } } finally { c.quaternion.copy(q); c.updateMatrixWorld(); }
      E.behalten(); if (!L.length && i) break; await this.warte(L, t0 + max, bis, bis); await malen();
    }
    E.probeEnde(); if (E.style && E.style.aktiv()) E.style.frisch();   /* v0.75: Was in den Probebildern halb gezeichnet wurde, entsteht ganz neu */
  }
  async warte(L, ende, ab, bis) { const g = Math.max(1, L.length); for (;;) { L = L.filter((p) => !p.isReady()); this.zeig(ab + (bis - ab) * (1 - L.length / g), L.length ? fmt(t("laShN"), { n: L.length }) : t("laShad")); if (!L.length || this.weg || performance.now() > ende) return; await new Promise((f) => setTimeout(f, 30)); } }
  /* kurzer Weg (v0.54): gleicher Ort, anderes Flugzeug. Die Welt steht schon, es fehlen nur die Shader und das erste Bild */
  async nah() {
    const A = this.app, E = A.engine; this.phase = "grafik"; this.zeig(0.35, t("laShad")); await malen(); try { await this.shader(30000, 0.35, 0.85); } catch (e) { console.warn("Shader vorbereiten", e); }
    if (this.weg) return; E.render(); this.zeig(0.95); await malen(); for (let i = 0; i < 4 && !this.weg; i++) { if (A.mode && A.mode.update) A.mode.update(0.016); E.render(); await malen(); } if (!this.weg && E.style && E.style.aktiv()) E.style.sichern(); this.zeig(1);
  }
  async grafik() {
    const E = this.app.engine, r = E.renderer, c = E.camera, S = E.style, P = S && S.post, q = c.quaternion.clone(); await malen();
    /* Shader auf allen Kernen gleichzeitig übersetzen */
    try { await this.shader(60000, 0.82, 0.9); } catch (e) { console.warn("Shader vorbereiten", e); }
    this.zeig(0.9); const Y = new THREE.Vector3(0, 1, 0), D = new THREE.Quaternion();
    for (let i = 3; i >= 0; i--) { if (this.weg) return; c.quaternion.copy(q).premultiply(D.setFromAxisAngle(Y, i * Math.PI / 2)); c.updateMatrixWorld(); E.render(); this.zeig(0.92 + (3 - i) * 0.025); await malen(); }
    /* Einlaufen: noch verdeckt ein paar Bilder normal rechnen. Kamera und Anzeigen setzen sich, frisch gebaute Kacheln werden gebündelt */
    const A = this.app; for (let i = 0; i < 30 && !this.weg; i++) { A.world.update(0.016); if (A.mode && A.mode.update) A.mode.update(0.016); if (i % 6 === 5) await new Promise((f) => setTimeout(f, 30)); }
    if (!this.weg) { if (E.style && E.style.aktiv()) E.style.sichern(); else E.render(); } this.zeig(1);
  }
  zu() { this.weg = true; if (this.app.engine.wache) this.app.engine.wache.an = true; this.phase = "aus"; this.root.classList.add("ef-laweg"); setTimeout(() => this.root.remove(), 480); }
}

/* o = { titel, text, bild, machen() → Promise oder nichts, max (ms), kuer (ms), nurWeit (m): steht die Kamera nach machen() fast am selben Ort, wird nur die Grafik vorbereitet } */
export async function laden(app, o) {
  if (app.ohneLade) { await o.machen(); return true; }   /* nur für die automatischen Tests */
  if (app.lade) { if (o.nurWeit) app.ladeNach = o; return false; } const c = app.engine.camera.position, alt = c.clone();
  /* v0.54: Das Ladebild kommt immer zuerst. Vorher baute der kurze Weg (nurWeit) ohne Ladebild um, und man sah so lange ein Standbild */
  const B = app.lade = new Ladebild(app, o);
  try {
    await malen(); if (B.tot) return false; await o.machen(); if (B.tot) return false; if (app.mode && app.mode.update) app.mode.update(0.016);
    if (o.nurWeit && c.distanceTo(alt) < o.nurWeit) await B.nah(); else await B.beginn();
    if (B.tot) return false; app.last = performance.now();
  } finally { if (app.lade === B) app.lade = null; B.zu(); }
  /* v0.54: Kam während des Ladens ein weiterer Umbau dazu (z. B. Mitspieler geht), läuft er jetzt; sonst ginge er verloren */
  const N = app.ladeNach; app.ladeNach = null; if (N && !B.tot && app.modeName === "flight") return laden(app, N);
  return true;
}
/* Spiel verlassen, während geladen wird */
export function ladenAbbrechen(app) { const B = app.lade; if (!B) return; B.tot = true; if (B.fertig) B.fertig(); app.lade = null; B.zu(); }
