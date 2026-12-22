// ===== gfx.js · Grafik-Tweaker (seit v0.22) =====
// Wie das Spiel gerendert wird: Licht (Sonne, Himmel, Lampen/Lightmap, Belichtung), Farben (Sättigung, Kontrast, Wärme, Gamma),
// Reflexionen (Pfützen, Sonden-Auflösung), Schatten (Auflösung, Filter, Weichheit, Reichweite, Bias), Qualität (Auflösung, Gras-Sichtweite).
// Gilt zusätzlich zum Style (Style-Editor): Der Style ist der Look der Map, die Grafik die Einstellung deines Rechners/Geschmacks.
// Gespeichert im Browser (KEYS.gfx), exportierbar als Datei (Format "rivals-gfx").
import * as THREE from "three";
import { store, KEYS, clamp, download, el, esc, RIV } from "riv/core.js";
import { WET_U } from "riv/textures.js";

export const GFX_FORMAT = "rivals-gfx";
// [Schlüssel, Gruppe, [de, en], min, max, Schritt, Einheit] oder Auswahl: [Schlüssel, Gruppe, [de, en], [[wert, de, en], …]]
export const GFX_PARAMS = [
  ["exp", "light", ["Belichtung", "Exposure"], 0.3, 2.5, 0.01, "×"],
  ["sun", "light", ["Sonne", "Sun"], 0, 2.5, 0.01, "×"],
  ["amb", "light", ["Himmelslicht (Umgebung)", "Sky light (ambient)"], 0, 2.5, 0.01, "×"],
  ["lm", "light", ["Gebackenes Licht (Lampen, Abprall)", "Baked light (lamps, bounce)"], 0, 3, 0.01, "×"],
  ["sat", "color", ["Sättigung", "Saturation"], 0, 2, 0.01, "×"],
  ["con", "color", ["Kontrast", "Contrast"], 0.5, 1.6, 0.01, "×"],
  ["warm", "color", ["Wärme", "Warmth"], -1, 1, 0.01, ""],
  ["tint", "color", ["Tönung (grün ↔ magenta)", "Tint (green ↔ magenta)"], -1, 1, 0.01, ""],
  ["gam", "color", ["Gamma (Mitteltöne)", "Gamma (midtones)"], 0.6, 1.6, 0.01, ""],
  ["wet", "refl", ["Pfützen-Spiegelung", "Puddle reflection"], 0, 2, 0.01, "×"],
  ["probe", "refl", ["Sonden-Auflösung", "Probe resolution"], [[128, "128 px", "128 px"], [256, "256 px", "256 px"], [512, "512 px", "512 px"]]],
  ["shadows", "shadow", ["Schatten", "Shadows"], [[1, "An", "On"], [0, "Aus", "Off"]]],
  ["smap", "shadow", ["Schatten-Auflösung", "Shadow resolution"], [[1024, "1024", "1024"], [2048, "2048", "2048"], [4096, "4096", "4096"]]],
  ["sfilter", "shadow", ["Schatten-Filter", "Shadow filter"], [["soft", "Weich (PCF)", "Soft (PCF)"], ["radius", "Mit Radius", "With radius"], ["vsm", "Sehr weich (VSM)", "Very soft (VSM)"], ["hard", "Hart", "Hard"]]],
  ["srad", "shadow", ["Weichheit (Radius, VSM)", "Softness (radius, VSM)"], 0, 12, 0.5, ""],
  ["sdist", "shadow", ["Reichweite Sonnen-Schatten", "Sun shadow range"], 15, 120, 1, " m"],
  ["sbias", "shadow", ["Bias (gegen Streifen)", "Bias (against stripes)"], -5, 5, 0.1, ""],
  ["scale", "quality", ["Auflösung", "Resolution"], [[0.5, "50 %", "50 %"], [0.75, "75 %", "75 %"], [1, "100 %", "100 %"], [1.5, "150 %", "150 %"]]],
  ["grass", "quality", ["Gras-Sichtweite", "Grass distance"], 15, 150, 1, " m"]
];
export const GFX_GROUPS = [["light", ["Licht", "Light"]], ["color", ["Farben", "Colours"]], ["refl", ["Reflexionen", "Reflections"]], ["shadow", ["Schatten", "Shadows"]], ["quality", ["Qualität", "Quality"]]];
export const GFX_DEF = { format: GFX_FORMAT, v: 1, exp: 1, sun: 1, amb: 1, lm: 1, sat: 1, con: 1, warm: 0, tint: 0, gam: 1, wet: 1, probe: 256, shadows: 1, smap: 2048, sfilter: "soft", srad: 3, sdist: 48, sbias: 0, scale: 1, grass: 70 };
export function loadGfx() { const o = Object.assign({}, GFX_DEF, store.get(KEYS.gfx, {}) || {}); return clean(o); }
export function clean(o) {
  const g = { format: GFX_FORMAT, v: 1 };
  GFX_PARAMS.forEach((p) => { const k = p[0], v = o[k];
    if (Array.isArray(p[3])) g[k] = p[3].some((x) => String(x[0]) === String(v)) ? p[3].find((x) => String(x[0]) === String(v))[0] : GFX_DEF[k];
    else g[k] = isFinite(+v) ? clamp(+v, p[3], p[4]) : GFX_DEF[k]; });
  return g;
}

// Farbkorrektur als Zusatz-Schritt im Bild (eigenes Ziel, damit es mit dem Volumen-Schritt nicht kollidiert)
class Grade {
  constructor(engine) {
    this.engine = engine; this.G = null; this.rt = null;
    this.mat = new THREE.ShaderMaterial({ uniforms: { tIn: { value: null }, uExp: { value: 1 }, uSat: { value: 1 }, uCon: { value: 1 }, uWarm: { value: 0 }, uTint: { value: 0 }, uGam: { value: 1 } }, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform sampler2D tIn; uniform float uExp, uSat, uCon, uWarm, uTint, uGam; varying vec2 vUv;\n" +
        "void main(){ vec4 t = texture2D(tIn, vUv); vec3 c = max(t.rgb, 0.0) * uExp;\n" +
        " c *= vec3(1.0 + uWarm * 0.12, 1.0 - uTint * 0.08, 1.0 - uWarm * 0.12);\n" +
        " float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);\n" +
        " float ref = 0.18; c = max(ref * pow(max(c, 0.0) / ref, vec3(uCon)), 0.0);\n" +
        " c = pow(c, vec3(1.0 / uGam)); gl_FragColor = vec4(c, t.a); }" });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.pass = { active: () => this.on(), run: (r, col) => this.run(r, col) };
    engine.passes.push(this.pass);
  }
  on() { const G = this.G; return !!G && (G.exp !== 1 || G.sat !== 1 || G.con !== 1 || G.warm !== 0 || G.tint !== 0 || G.gam !== 1); }
  run(r, col) {
    const sz = r.getDrawingBufferSize(new THREE.Vector2());
    if (!this.rt || this.rt.width !== sz.x || this.rt.height !== sz.y) { if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType }); }
    const U = this.mat.uniforms, G = this.G; U.tIn.value = col; U.uExp.value = G.exp; U.uSat.value = G.sat; U.uCon.value = G.con; U.uWarm.value = G.warm; U.uTint.value = G.tint; U.uGam.value = G.gam;
    r.setRenderTarget(this.rt); r.render(this.s, this.c); return this.rt.texture;
  }
  dispose() { if (this.rt) this.rt.dispose(); this.mat.dispose(); this.engine.passes = this.engine.passes.filter((p) => p !== this.pass); }
}

// Einstellungen anwenden. full: auch teure Dinge (Schatten-Filter, Auflösung, Lightmap, Sonden)
export function applyGfx(app, G, full) {
  const E = app.engine, W = app.world, s = E.sun;
  if (!app.grade) app.grade = new Grade(E);
  app.grade.G = G; E.gfxMul = { sun: G.sun, amb: G.amb };
  WET_U.uWetK.value = G.wet;
  if (W && W.veg) { W.veg.dist.value = G.grass; W.veg.culled = null; }
  s.shadow.bias = -0.0004 + G.sbias * 0.0002; s.shadow.normalBias = 0.02; s.shadow.radius = G.srad; s.shadow.blurSamples = 8 + Math.round(G.srad * 2);
  const sc = s.shadow.camera, d = G.sdist; if (sc.right !== d) { sc.left = -d; sc.right = d; sc.top = d; sc.bottom = -d; sc.updateProjectionMatrix(); }
  if (s.shadow.mapSize.x !== G.smap) { s.shadow.mapSize.set(G.smap, G.smap); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } }
  if (!full) return;
  const type = { soft: THREE.PCFSoftShadowMap, radius: THREE.PCFShadowMap, vsm: THREE.VSMShadowMap, hard: THREE.BasicShadowMap }[G.sfilter] || THREE.PCFSoftShadowMap;
  const typeChanged = E.renderer.shadowMap.type !== type; E.renderer.shadowMap.type = type;
  if (typeChanged) { if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } W && W.rtLights && W.rtLights.forEach((l) => { if (l.shadow && l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }); }
  E.quality({ shadows: !!G.shadows, scale: G.scale });
  if (W) {
    const lmChanged = W.lmMul !== G.lm, prChanged = W.probeRes !== G.probe; W.lmMul = G.lm; W.probeRes = G.probe;
    if (lmChanged && W.map.bake) W.applyBake(); else if (prChanged) W.renderProbes();
  }
}

// ---------- Panel (rechts, wie der Style-Editor) ----------
export class GfxPanel {
  constructor(app) {
    this.app = app; this.G = loadGfx(); this.offen = false;
    this.root = el("div", "rv-se rv-gfx", ""); this.root.hidden = true; app.ui.appendChild(this.root);
    this.root.addEventListener("input", (e) => this.input(e, false)); this.root.addEventListener("change", (e) => this.input(e, true));
    this.root.addEventListener("click", (e) => this.click(e));
    this.render();
  }
  L() { return RIV.lang === "en" ? 1 : 0; }
  render() {
    const L = this.L(), G = this.G, f = (v, st) => (st >= 1 ? Math.round(v) : st >= 0.1 ? (+v).toFixed(1) : (+v).toFixed(2));
    let h = '<div class="rv-sehead"><b>' + ["Grafik-Tweaker", "Graphics tweaker"][L] + '</b><i class="rv-sp"></i><button data-g="close">✕</button></div><div class="rv-sebody">' +
      '<p class="rv-dim">' + ["Wie das Spiel bei dir gerendert wird. Gilt in jedem Spiel und im Editor, zusätzlich zum Style der Map.", "How the game is rendered for you. Applies in every match and in the editor, on top of the map's style."][L] + "</p>";
    GFX_GROUPS.forEach(([g, nm]) => {
      h += "<h4>" + nm[L] + "</h4>";
      GFX_PARAMS.filter((p) => p[1] === g).forEach((p) => {
        const k = p[0];
        if (Array.isArray(p[3])) h += '<div class="rv-row"><span>' + p[2][L] + '</span></div><div class="rv-seg">' + p[3].map((o) => '<button data-gs="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(G[k]) === String(o[0])) + '">' + o[1 + L] + "</button>").join("") + "</div>";
        else h += '<label class="rv-row"><span>' + p[2][L] + ' <em id="rv-gv-' + k + '">' + f(G[k], p[5]) + (p[6] || "") + '</em></span><input type="range" data-gk="' + k + '" min="' + p[3] + '" max="' + p[4] + '" step="' + p[5] + '" value="' + G[k] + '"></label>';
      });
    });
    h += '<div class="rv-btns"><button data-g="reset">' + ["Zurücksetzen", "Reset"][L] + '</button><button data-g="exp">' + ["Exportieren", "Export"][L] + '</button><button data-g="imp">' + ["Importieren …", "Import …"][L] + "</button></div>" +
      '<input type="file" accept=".json" hidden id="rv-gfile"></div>';
    this.root.innerHTML = h;
    this.root.querySelector("#rv-gfile").addEventListener("change", (e) => this.importFile(e.target));
  }
  set(G, full) { this.G = clean(G); store.set(KEYS.gfx, this.G); applyGfx(this.app, this.G, full); }
  input(e, done) {
    const r = e.target, k = r.dataset && r.dataset.gk; if (!k) return; const p = GFX_PARAMS.find((x) => x[0] === k), v = +r.value;
    const o = this.root.querySelector("#rv-gv-" + k); if (o) o.textContent = (p[5] >= 1 ? Math.round(v) : p[5] >= 0.1 ? v.toFixed(1) : v.toFixed(2)) + (p[6] || "");
    const G = Object.assign({}, this.G); G[k] = v; this.set(G, done && k === "lm");
  }
  click(e) {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.gs) { const G = Object.assign({}, this.G), p = GFX_PARAMS.find((x) => x[0] === b.dataset.gs), o = p[3].find((x) => String(x[0]) === b.dataset.v); G[p[0]] = o[0]; this.set(G, true); this.render(); return; }
    const a = b.dataset.g;
    if (a === "close") this.toggle(false);
    else if (a === "reset") { this.set(Object.assign({}, GFX_DEF), true); this.render(); }
    else if (a === "exp") download("Rivals_Grafik.json", JSON.stringify(this.G, null, 1));
    else if (a === "imp") this.root.querySelector("#rv-gfile").click();
  }
  importFile(inp) {
    const f = inp.files && inp.files[0]; inp.value = ""; if (!f) return; const r = new FileReader();
    r.onload = () => { try { const o = JSON.parse(r.result); if (o.format !== GFX_FORMAT) throw 0; this.set(o, true); this.render(); } catch (x) { this.app.toast(["Keine Grafik-Datei.", "Not a graphics file."][this.L()]); } };
    r.readAsText(f);
  }
  toggle(on) { this.offen = on == null ? !this.offen : !!on; this.root.hidden = !this.offen; if (this.offen) { if (this.app.styleOpen && this.app.styleOpen()) this.app.openStyle(false); if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock(); } }
  dispose() { this.root.remove(); }
}
