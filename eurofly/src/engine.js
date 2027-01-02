// ===== engine.js · Renderer, Szene, Kamera, Himmel, Sonne/Mond nach Uhrzeit, Nebel, Schatten, Qualität =====
import * as THREE from "three";
import { clamp, lerp, DEG } from "ef/core.js";
import { LookPass } from "ef/post.js";
import { FernSchatten } from "ef/fernschatten.js";   /* Fern-Schatten des Geländes (seit v0.27.2) */
import { ShaderWache } from "ef/shaderwache.js";   /* neue Shader ohne Standbild (v0.72) */
import { GQ } from "ef/grafikwerte.js";   /* Grafik-Tabelle (v0.71) */
import { StyleSystem } from "ef/style.js";   /* Style-System (seit v0.26) */

const C = (h) => new THREE.Color(h);
const SCHATTEN0 = { map: 2048, half: 450, fwd: 0, sunD: 975 };   /* bis quality() lief */
// weicher Lichtschein und Ring für Sonne und Linsenreflex (Canvas-Texturen, seit v0.21.1)
function glowTexture() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128; const g = cv.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.18, "rgba(255,250,235,0.75)"); gr.addColorStop(0.5, "rgba(255,240,210,0.18)"); gr.addColorStop(1, "rgba(255,240,210,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ringTexture() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 128; const g = cv.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,0.08)"); gr.addColorStop(0.62, "rgba(255,255,255,0.12)"); gr.addColorStop(0.78, "rgba(255,255,255,0.6)"); gr.addColorStop(0.88, "rgba(255,255,255,0.1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Himmelsfarben je Sonnenhöhe: [Zenit, Horizont]
const SKY = { day: [C("#4F8FD0"), C("#C4DCEC")], low: [C("#3E5C8E"), C("#F2B27A")], dusk: [C("#1E2648"), C("#7A4E5E")], night: [C("#05070F"), C("#121A2C")] };

/* v0.54: eigene Shader (ShaderMaterial) bekommen von three.js eine Nummer, die mit dem letzten Material verschwindet; danach gilt derselbe Shader als neu. Das erste entsorgte
   Material je Quelltext behält deshalb seine Nummer (nur die Nummer, Speicher auf der Grafikkarte wird normal frei) */
{ const P = THREE.ShaderMaterial.prototype, alt = P.dispose, da = new Set(); P.dispose = function () { const k = this.vertexShader + "\u0000" + this.fragmentShader; if (!this.isShaderMaterial || da.has(k) || da.size > 200) return alt.call(this); da.add(k); this.isShaderMaterial = false; try { alt.call(this); } finally { this.isShaderMaterial = true; } }; }

export class Engine {
  constructor(host) {
    this.host = host;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", stencil: true });   // Stencil: Pool-Becken (seit v0.21.1)
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.wache = new ShaderWache(this);
    r.domElement.className = "ef-cv"; host.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.3, 4000);
    this.env = { time: 14, fog: 35, view: 1400 };
    this.q = { shadows: "an", scale: 1 };
    // Himmelskugel mit Farbverlauf (Eckfarben)
    const sg = new THREE.SphereGeometry(1, 24, 12);
    sg.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(sg.attributes.position.count * 3), 3));
    this.sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1; this.scene.add(this.sky);
    // Sonne (seit v0.21.1): Low-Poly-Kugel mit Strahlenkranz und weichem Schein; Linsenreflex siehe flare()
    this.sunDisc = new THREE.Group();
    const sunM = new THREE.MeshBasicMaterial({ color: 0xFFF4D6, fog: false });
    this.sunCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.016, 1), sunM); this.sunDisc.add(this.sunCore);
    const rays = new THREE.Group(); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.012, 3), sunM); const a = i / 12 * Math.PI * 2; m.position.set(Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0); m.rotation.z = a - Math.PI / 2; rays.add(m); }
    this.sunRays = rays; this.sunDisc.add(rays);
    this.glowTex = glowTexture(); this.ringTex = ringTexture();
    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xFFE7B0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.sunGlow.scale.setScalar(0.16); this.sunDisc.add(this.sunGlow);
    this.sunDisc.traverse((o) => { o.renderOrder = -0.5; });
    this.scene.add(this.sunDisc);
    // Linsenreflex: eigene Szene über dem Bild (Bildschirm-Koordinaten), additiv
    this.flareScene = new THREE.Scene(); this.flareCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1); this.flareVis = 0; this.occluder = null; this.occT = 0; this.occ = false;
    this.flares = [[0, 0.5, 0, "#FFF2CF", 0.55], [0.32, 0.05, 0, "#ED6A5E", 0.35], [0.5, 0.11, 1, "#62929E", 0.35], [0.72, 0.035, 0, "#F2E6A0", 0.45], [1.0, 0.16, 1, "#C6C5B9", 0.22], [1.25, 0.07, 0, "#62929E", 0.3], [1.55, 0.24, 1, "#ED6A5E", 0.16], [1.8, 0.05, 0, "#FFF2CF", 0.25]]
      .map((f) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: f[2] ? this.ringTex : this.glowTex, color: f[3], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false })); this.flareScene.add(m); return { m: m, t: f[0], s: f[1], o: f[4] }; });
    this.hemi = new THREE.HemisphereLight(0xBFD8F0, 0x4A4636, 1.0); this.scene.add(this.hemi);
    this.hemi.layers.enableAll();   /* v0.40: Lichter in allen Ebenen. Sonst sahen die Schatten-Durchgänge (nur Ebene 2 oder 3) „keine Lichter“, und three.js prüfte danach jedes Bild alle Materialien neu */
    const s = this.sun = new THREE.DirectionalLight(0xFFFFFF, 2.4); s.layers.enableAll();
    s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
    const sc = s.shadow.camera; sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 1; sc.far = 700;
    s.shadow.bias = -0.0003; s.shadow.normalBias = 0.5;
    this.scene.add(s); this.scene.add(s.target);
    this.scene.fog = new THREE.Fog(0xC4DCEC, 200, 1400);
    this.focusAt = new THREE.Vector3();
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.setEnv({});
    this.resize();
  }
  // Uhrzeit 0–24: Sonne geht um 6 im Osten auf, um 18 im Westen unter; nachts leuchtet der Mond schwach bläulich
  setEnv(o) {
    Object.assign(this.env, o);
    const h = this.env.time, day = (h - 6) / 12, el = Math.sin(day * Math.PI) * 62 * DEG, az = (day * 180 - 90) * DEG;
    const up = Math.sin(el), night = up < -0.12;   /* v0.77: Sonne und Mond wechseln erst, wenn beide Lichter auf 0 sind, sonst springt es beim Durchlaufen der Uhr */
    let dir;
    if (!night) dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.max(0.03, up), Math.sin(az) * Math.cos(el) * 0.5 + 0.35);
    else { const md = (((h + 12) % 24) - 6) / 12, mel = Math.sin(md * Math.PI) * 50 * DEG; dir = new THREE.Vector3(Math.cos((md * 180 - 90) * DEG), Math.max(0.2, Math.sin(mel)), 0.3); }
    this.sunDir.copy(dir.normalize());
    const k = clamp(up / 0.35, 0, 1), kd = clamp((up + 0.12) / 0.15, 0, 1);   // k: Tag (1) bis tief, kd: Dämmerung
    this.tagK = kd;   /* v0.40.1: 1 = Tag, 0 = Nacht; dunkelt Wolken, Himmel, Nebel und Dunst des Looks ab (style.js, stylepost.js) */
    const zen = this.skyZen || (this.skyZen = new THREE.Color()), hor = this.skyHor || (this.skyHor = new THREE.Color());   /* auch fürs Wasser (v0.17.6) */
    if (k > 0) { zen.lerpColors(SKY.low[0], SKY.day[0], k); hor.lerpColors(SKY.low[1], SKY.day[1], k); }
    else { zen.lerpColors(SKY.dusk[0], SKY.low[0], kd); hor.lerpColors(SKY.dusk[1], SKY.low[1], kd); if (kd <= 0) { zen.copy(SKY.night[0]); hor.copy(SKY.night[1]); } else if (up < 0) { zen.lerpColors(SKY.night[0], zen, kd); hor.lerpColors(SKY.night[1], hor, kd); } }
    const pos = this.sky.geometry.attributes.position, col = this.sky.geometry.attributes.color, c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); c.lerpColors(hor, zen, clamp(Math.pow(Math.max(0, y), 0.6), 0, 1)); if (y < 0) c.copy(hor).multiplyScalar(0.85); col.setXYZ(i, c.r, c.g, c.b); }
    col.needsUpdate = true;
    // Licht
    const warm = new THREE.Color(0xFFFFFF).lerp(new THREE.Color(0xFF9A50), 1 - k);
    if (night) { this.sun.color.set(0x8FA6D8); this.sun.intensity = 0.35 * clamp((-0.12 - up) / 0.07, 0, 1); this.hemi.intensity = 0.35; this.hemi.color.set(0x41507A); this.hemi.groundColor.set(0x14161C); }
    else { this.sun.color.copy(warm); const nk = clamp((-0.02 - up) / 0.1, 0, 1); this.sun.intensity = lerp(0.6, 2.9, kd * (0.3 + 0.7 * k)) * clamp((up + 0.12) / 0.07, 0, 1); this.hemi.intensity = lerp(lerp(0.42, 0.85, kd), 0.35, nk); /* seit v0.21.1: mehr Sonne, weniger Umgebungslicht → deutlichere Schatten */ this.hemi.color.copy(zen).lerp(new THREE.Color(0xFFFFFF), 0.45); this.hemi.groundColor.set(0x4A4636).lerp(new THREE.Color(0x1A1814), 1 - kd); if (nk > 0) { this.hemi.color.lerp(new THREE.Color(0x41507A), nk); this.hemi.groundColor.lerp(new THREE.Color(0x14161C), nk); } }
    this.sunDisc.visible = !night && up > -0.05; this.sunCore.material.color.copy(warm).lerp(new THREE.Color(0xFFFFFF), 0.4); this.sunGlow.material.color.copy(warm).lerp(new THREE.Color(0xFFE7B0), 0.5); this.night = night || up < -0.02;
    const dens = clamp(this.env.fog * GQ.nebel / 100, 0, 100) / 100, far = this.sicht(this.env.view);   /* v0.71: Sichtweite und Dunst aus der Grafikstufe */
    this.scene.fog.color.copy(hor); this.scene.fog.near = lerp(far * 0.9, 40, dens); this.scene.fog.far = lerp(far * 1.2, far * 0.35 + 150, dens);
    this.camera.far = Math.max(600, far * 1.3); this.camera.near = clamp(this.camera.far / 40000, 0.3, 1.2); this.camera.updateProjectionMatrix();   /* Sichtweite bis 40 km (seit v0.15.4) */
  }
  /* v0.71: geltende Sichtweite (m). Im Spiel bestimmt die Grafikstufe, in den Bau-Editoren die Map. Hat ein Modus eine eigene, kürzere Sicht (Hauptmenü), bleibt sie */
  sicht(map) { map = map || 16000; if (this.style && this.style.wkAus) return map; return this.sichtMenu ? Math.min(map, GQ.sicht) : GQ.sicht; }
  // Schatten folgen dem Blickpunkt (Kamera-Ziel bzw. Auto)
  focus(v) {
    this.focusAt.copy(v);
    const s = this.sun, S = this.sh || SCHATTEN0, p = this._fp || (this._fp = new THREE.Vector3());
    p.copy(v);
    if (S.fwd) { const d = this.camera.getWorldDirection(this._fd || (this._fd = new THREE.Vector3())); d.y = 0; if (d.lengthSq() > 1e-6) p.addScaledVector(d.normalize(), S.half * S.fwd); }   // mehr Schatten vor der Kamera
    // auf das Raster der Schattenkarte einrasten: Schattenkanten flimmern beim Fahren nicht
    const z = this.sunDir, x = this._sx || (this._sx = new THREE.Vector3()), y = this._sy || (this._sy = new THREE.Vector3());
    x.set(0, 1, 0).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); y.copy(z).cross(x);
    const tex = 2 * S.half / S.map, px = p.dot(x), py = p.dot(y);
    p.addScaledVector(x, Math.round(px / tex) * tex - px).addScaledVector(y, Math.round(py / tex) * tex - py);
    s.target.position.copy(p); s.position.copy(p).addScaledVector(this.sunDir, S.sunD || 300);
    this.place();
  }
  // Himmel und Sonnenscheibe immer knapp innerhalb der Sichtweite um die Kamera
  place() {
    const c = this.camera, r = c.far * 0.9;
    this.sky.position.copy(c.position); this.sky.scale.setScalar(r);
    this.sunDisc.position.copy(c.position).addScaledVector(this.sunDir, r * 0.95); this.sunDisc.scale.setScalar(r); this.sunDisc.lookAt(c.position);
    this.sunRays.rotation.z = performance.now() * 0.00004;
  }
  // Linsenreflex (seit v0.21.1): Sonne im Bild und nicht verdeckt → Lichtflecken entlang der Linie Sonne → Bildmitte
  flare() {
    const c = this.camera, v = this.sunDisc.position.clone().project(c), front = c.getWorldDirection(new THREE.Vector3()).dot(this.sunDir) > 0;
    let want = 0;
    if (front && !this.night && this.sunDisc.visible && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15) {
      const now = performance.now(); if (now - this.occT > 120) { this.occT = now; this.occ = this.occluder ? !!this.occluder(c.position, this.sunDir) : false; }
      const wi = this.style && this.style.wkInfo, ws = wi ? clamp(wi.sonne * 1.3 - 0.15, 0, 1) : 1;   /* v0.70: hinter Wolken kein Linsenreflex */
      if (!this.occ) want = ws * Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) / 1.15) * clamp(this.sunDir.y * 6, 0, 1);
    }
    this.flareVis = lerp(this.flareVis, want, want > this.flareVis ? 0.18 : 0.4);
    if (this.flareVis < 0.01) return false;
    const asp = c.aspect; this.flareCam.left = -asp; this.flareCam.right = asp; this.flareCam.updateProjectionMatrix();
    const sx = v.x * asp, sy = v.y;
    this.flares.forEach((f) => { const k = 1 - f.t; f.m.position.set(sx * k, sy * k, 0); f.m.scale.setScalar(f.s); f.m.material.opacity = f.o * this.flareVis * (this.flareK == null ? 1 : this.flareK); });
    return true;
  }
  /* Schatten und Auflösung aus der Grafik-Tabelle (v0.71, vorher drei feste Stufen). Alle Materialien werden nur dann neu übersetzt, wenn Schatten an/aus oder die Kantenart wechselt */
  quality() {
    const s = this.sun, r = this.renderer, an = !!GQ.sAn, pcf = !!GQ.sScharf, typ = pcf ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap, neu = !this.qDa || s.castShadow !== an || r.shadowMap.enabled !== an || r.shadowMap.type !== typ; this.qDa = true;
    this.q.shadows = an ? "an" : false; this.q.scale = GQ.scale / 100; r.shadowMap.enabled = an; s.castShadow = an;
    if (an) {
      const map = Math.min(GQ.sMap, r.capabilities.maxTextureSize), half = GQ.sWeit, tex = 2 * half / map, S = this.sh = { map: map, half: half, fwd: pcf ? 0.45 : half > 600 ? 0.35 : 0, nb: Math.max(0.045, tex * (pcf ? 0.49 : 1.12)), bias: pcf ? -0.00012 : -0.0003, pcf: pcf, sunD: 300 + half * 1.5 }, sc = s.shadow.camera;   /* nb = Versatz gegen Flimmern, wächst mit der Größe eines Schattenpunkts. fwd = Bereich um diesen Anteil in Blickrichtung verschieben */
      if (s.shadow.mapSize.x !== S.map) { s.shadow.mapSize.set(S.map, S.map); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } }
      sc.left = -S.half; sc.right = S.half; sc.top = S.half; sc.bottom = -S.half; sc.near = 1; sc.far = S.sunD + S.half * 1.5 + 400; sc.updateProjectionMatrix();
      s.shadow.bias = S.bias; s.shadow.normalBias = S.nb; s.shadow.radius = S.pcf ? 1.4 : 1; r.shadowMap.type = typ; r.shadowMap.needsUpdate = true;
    }
    if (neu) this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    this.resize();
  }
  resize() {
    const w = this.host.clientWidth || window.innerWidth, h = this.host.clientHeight || window.innerHeight;
    this.vw = w; this.vh = h;   /* v0.40: gemerkt, damit niemand je Bild das Layout abfragt */
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * this.q.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix();
  }
  // Schärfentiefe (seit v0.17.1): this.dof = { focus: m, fs: Blende, mm: Brennweite } → Bild + Tiefe in eine Textur, dann Bokeh-Unschärfe nach Zerstreuungskreis.
  // Zerstreuungskreis wie bei einer echten Vollformat-Kamera: c = f² / (N · (s − f)) · |d − s| / d, umgerechnet in Bildpunkte über 24 mm Sensorhöhe.
  renderDOF(target, ohneSzene) {
    const r = this.renderer, sz = r.getDrawingBufferSize(new THREE.Vector2()), w = sz.x, h = sz.y;
    if (!this.dofRT || this.dofRT.width !== w || this.dofRT.height !== h) {
      if (this.dofRT) { this.dofRT.dispose(); this.dofRT.depthTexture.dispose(); }
      this.dofRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
    }
    if (!this.dofQ) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { tCol: { value: null }, tDep: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.3 }, uFar: { value: 4000 }, uFocus: { value: 10 }, uK: { value: 0 }, uMax: { value: 20 }, uStep: { value: 1 } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: [
          "uniform sampler2D tCol; uniform sampler2D tDep; uniform vec2 uPx; uniform float uNear, uFar, uFocus, uK, uMax, uStep; varying vec2 vUv;",
          "float dist(vec2 uv){ float z = texture2D(tDep, uv).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }",
          "float coc(float d){ return min(uMax, uK * abs(d - uFocus) / max(d, 0.001)); }",   // Radius in Bildpunkten
          "void main(){",
          "  vec3 c0 = texture2D(tCol, vUv).rgb; float d0 = dist(vUv), s0 = coc(d0);",
          "  vec3 acc = c0; float tot = 1.0; float rad = 0.5; float ang = 0.0;",
          "  for (int i = 0; i < 160; i++) {",
          "    if (rad >= uMax) break;",
          "    vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uPx * rad;",
          "    vec3 sc = texture2D(tCol, tc).rgb; float sd = dist(tc), ss = coc(sd);",
          "    if (sd > d0) ss = clamp(ss, 0.0, s0 * 2.0);",   // Hintergrund blutet nicht über scharfe Kanten davor
          "    float m = smoothstep(rad - 0.5, rad + 0.5, ss);",
          "    acc += mix(acc / tot, sc, m); tot += 1.0;",
          "    ang += 2.39996323; rad += uStep / rad;",
          "  }",
          "  gl_FragColor = vec4(acc / tot, 1.0);",
          "  #include <colorspace_fragment>",
          "}"
        ].join("\n"), depthTest: false, depthWrite: false
      });
      this.dofQ = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); this.dofQ.frustumCulled = false;
      this.dofScene = new THREE.Scene(); this.dofScene.add(this.dofQ); this.dofCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    const D = this.dof, c = this.camera, f = (D.mm || 50) / 1000, s = Math.max(f * 1.5, D.focus || 10), N = Math.max(0.7, D.fs || 2.8);
    const U = this.dofQ.material.uniforms;
    U.tCol.value = this.dofRT.texture; U.tDep.value = this.dofRT.depthTexture; U.uPx.value.set(1 / w, 1 / h); U.uNear.value = c.near; U.uFar.value = c.far; U.uFocus.value = s;
    U.uK.value = (f * f / (N * (s - f))) / 0.024 * h / 2;   // Radius = halber Durchmesser
    U.uMax.value = Math.max(1, h * 0.03 * (D.max || 1)); U.uStep.value = Math.max(0.5, U.uMax.value * U.uMax.value / 260);   // ca. 130 Proben je Bildpunkt
    if (!ohneSzene) { r.setRenderTarget(this.dofRT); r.render(this.scene, c); }
    r.setRenderTarget(target || null); r.render(this.dofScene, this.dofCam); r.setRenderTarget(null);
  }
  // Look (seit v0.19): Szene + Tiefe in eine Textur, optional Schärfentiefe, dann LookPass (post.js) aufs Bild
  renderLook() {
    const r = this.renderer, sz = r.getDrawingBufferSize(new THREE.Vector2()), w = sz.x, h = sz.y, c = this.camera;
    if (!this.dofRT || this.dofRT.width !== w || this.dofRT.height !== h) {
      if (this.dofRT) { this.dofRT.dispose(); this.dofRT.depthTexture.dispose(); }
      this.dofRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
    }
    r.setRenderTarget(this.dofRT); r.render(this.scene, c); r.setRenderTarget(null);
    let col = this.dofRT.texture;
    if (this.dof) {
      if (!this.dofOut || this.dofOut.width !== w || this.dofOut.height !== h) { if (this.dofOut) this.dofOut.dispose(); this.dofOut = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); }
      this.renderDOF(this.dofOut, true); col = this.dofOut.texture;
    }
    if (!this.lookPass) this.lookPass = new LookPass();
    this.lookPass.render(r, c, this.look, col, this.dofRT.depthTexture, w, h, this.lookCtx);
  }
  /* v0.43: im Hangar kommt weniger Himmelslicht an (innenK, setzt hangar.js) */
  render() {
    const k = this.innenK, h = this.hemi, i = h.intensity, w = this.wache; if (k != null && Math.abs(k - 1) >= 0.001) h.intensity = i * k;
    try { this.renderBild(); if (w && w.spiel()) this.renderBild(); } finally { h.intensity = i; }
  }
  /* Shader behalten (v0.54): three.js wirft ein Shader-Programm weg, sobald das letzte Material damit entsorgt ist. Bei jedem Neuaufbau eines Flugs (einsteigen, mitfliegen,
     mieten) wurden darum dieselben 25 bis 80 Programme neu übersetzt, unter Windows ein Standbild von vielen Sekunden. Jetzt zählt jedes Programm einmal mehr als benutzt */
  behalten() { const L = this.renderer.info.programs; if (!L || L.length === this.prN) return; this.prN = L.length; if (L.length < 900) L.forEach((p) => { if (!p._fest) { p._fest = true; p.usedTimes++; } }); }
  /* v0.72: Was in Probebildern unvollständig gezeichnet wurde und sonst nicht neu entsteht: Rauschbilder der Wolken, Fernschatten, Schattenkarten */
  probeEnde() { const S = this.style, w = S && S.post && S.post.w3; if (w) w.neu(); if (this.fern) this.fern.dirty(); this.scene.traverse((l) => { if (l.isLight && l.castShadow) l.shadow.needsUpdate = true; }); }
  /* alle Shader der Szene vorab übersetzen (läuft im Hintergrund), mit demselben Ziel wie beim Zeichnen: sonst entstehen andere Varianten. Gibt die Materialien zurück */
  shader() { const r = this.renderer, S = this.style, P = S && S.post, alt = r.getRenderTarget(); if (S && S.aktiv && S.aktiv()) S.scan(true); if (S && S.aktiv && S.aktiv() && P && P.sRT) r.setRenderTarget(P.sRT); try { const L = Array.from(r.compile(this.scene, this.camera)); if (S && S.wkVorab) L.push(...S.wkVorab(r)); if (this.innen) this.innen.vorab(r, this.scene, this.camera); return L; } finally { r.setRenderTarget(alt); this.behalten(); } }
  renderBild() {
    if (this.innen) this.innen.vor(); this.bild(); this.behalten(); if (this.regen) { const S = this.style; this.regen.zeichnen(this.renderer, this.camera, S && S.aktiv() && S.post && S.post.sRT ? S.post.sRT.depthTexture : null); }   /* v0.70: Regentropfen */
    if (this.marker) { const S = this.style; this.marker.zeichnen(this.renderer, this.camera, S && S.aktiv() ? S.post && S.post.sRT && S.post.sRT.depthTexture : this.look || this.dof ? this.dofRT && this.dofRT.depthTexture : null); }   /* v0.39.4: Anflug-Marken über dem fertigen Bild */
    if (this.innen) this.innen.zeichnen(this.renderer, this.camera);   /* v0.64: Innenraum des Flugzeugs; wo dort ein Fenster ist, bleibt das Bild der Welt stehen */
  }
  bild() {
    this.place(); const r = this.renderer;
    if (!this.style) this.style = new StyleSystem(this);
    if (!this.fern) this.fern = new FernSchatten(this);
    this.fern.update(this.focusAt);
    if (this.style.aktiv()) { this.style.render(); if (this.flare()) { r.autoClear = false; r.clearDepth(); r.render(this.flareScene, this.flareCam); r.autoClear = true; } return; }
    this.flareK = 1;
    if (this.look) { this.renderLook(); if (this.flare()) { r.autoClear = false; r.clearDepth(); r.render(this.flareScene, this.flareCam); r.autoClear = true; } return; }
    if (this.lookPass) this.lookPass.hasPrev = false;
    if (this.dof) { this.renderDOF(); return; }
    r.render(this.scene, this.camera);
    if (this.flare()) { r.autoClear = false; r.clearDepth(); r.render(this.flareScene, this.flareCam); r.autoClear = true; }
  }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    if (this.dofRT) { this.dofRT.dispose(); this.dofRT.depthTexture.dispose(); } if (this.dofOut) this.dofOut.dispose(); if (this.lookPass) this.lookPass.dispose(); if (this.style) this.style.dispose(); if (this.fern) this.fern.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
