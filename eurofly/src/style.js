// ===== style.js · Style-System (seit v0.26): Daten, Pre-Effekte im 3D-Render, Kamera-Look =====
// Ein „Style“ ist ein JSON-Objekt (exportierbar). Aufbau:
//   pre    – wirkt beim Rendern der 3D-Szene (Licht, Material, Nebel, Himmel, Geometrie). Höhennebel und Luftperspektive
//            laufen als allererster Schritt der Nachbearbeitung (brauchen die Tiefe), gehören aber inhaltlich hierher.
//   L[0..3] – Layer: L[0] = Basis (überall), L[1..3] = Abstands- oder Höhen-Layer (von–bis, weicher Übergang).
//            Jeder Layer hat eigene Farbwerte (Grading), Dunst, Schärfe und eigene Stärken für jeden Art-Style.
//   grade  – globale Farb-Einstellungen (Tonemapping)
//   cam    – Kamera- und Linsen-Look (Schärfentiefe, Bloom, Korn …), global
//   retro  – Bildschirm- und Retro-Looks, global
//   art    – Reihenfolge und Einstellungen der Art-Styles (Stärke kommt aus dem Layer)
//   ab     – Vorher/Nachher-Vergleich (nur Editor)
// Pre-Effekte: alle beleuchteten Materialien der Szene bekommen einmal einen kleinen Shader-Zusatz (onBeforeCompile).
// Licht, Nebel, Himmel und Kamera werden nur für das Rendern verändert und danach zurückgesetzt.
import { schattenPatch } from "ef/flugschatten.js";
import * as THREE from "three";
import { STD_STYLE, STD_STYLE_VER } from "ef/stilstd.js"; import { GQ, SPQ, WKQ } from "ef/grafikwerte.js";
import { store, clamp, KEYS } from "ef/core.js";
import { Wolken3D, WK_VER, WK_U, WK_DECL, WK_LICHT, norm as wkNorm } from "ef/wolken.js";   /* volumetrische Wolken (v0.70) */
import { StylePost } from "ef/stylepost.js";

export const ART_IDS = ["pixel", "poster", "dither", "palette", "oil", "paint", "water", "comic", "outline", "hatch", "charcoal", "woodcut", "halftone", "point", "ascii", "mosaic", "paper", "neon", "blueprint"];

export const PRE_DEF = {
  toon: 0, toonSoft: 30, sunI: 100, sunColMix: 0, sunCol: "#ffd9a8", ambI: 100, ambMix: 0, ambSky: "#9cc4ff", ambGround: "#5a4a3a",
  shadowI: 100, shadowTint: 0, shadowCol: "#3d5a9e", rim: 0, rimCol: "#ffe2b8", rimW: 3, matSat: 100, gloss: 0, flat: false, wob: 0, wobFps: 8,
  fogDens: 100, fogStart: 100, fogColMix: 0, fogCol: "#c9d6e3", hfog: 0, hfogH: 150, hfogFall: 80, hfogCol: "#d6dee8", hfogN: 0, hfogCov: 50, hfogSoft: 50, hfogWave: 0, hfogSize: 4000, hfogStr: 100, hfogDir: 0, hfogOct: 3, hfogSpd: 10, hfogEvo: 20, hfogSeed: 1,
  c1Struct: 40, c2Struct: 25, c1On: false, c1H: 2200, c1T: 500, c1Dens: 60, c1Cov: 50, c1Soft: 50, c1Edge: 40, c1Bulge: 60, c1Shade: 60, c1Silver: 50, c1Fade: 60000, c1Size: 5000, c1Str: 120, c1Dir: 0, c1Oct: 3, c1Spd: 8, c1Evo: 10, c1Seed: 11, c1Shd: 60, c1Self: 80, c1Pow: 35, c1SunC: 80, c1Amb: 50, c1Col: "#ffffff", c1ColB: "#8e9bb0",
  c2On: false, c2H: 5000, c2T: 350, c2Dens: 40, c2Cov: 45, c2Soft: 60, c2Edge: 60, c2Bulge: 0, c2Shade: 30, c2Silver: 30, c2Fade: 90000, c2Size: 9000, c2Str: 300, c2Dir: 0, c2Oct: 3, c2Spd: 14, c2Evo: 6, c2Seed: 23, c2Shd: 60, c2Self: 80, c2Pow: 35, c2SunC: 80, c2Amb: 50, c2Col: "#ffffff", c2ColB: "#b9c4d4", aerial: 0, aerialCol: "#8fb2dc", aerialDist: 6000,
  cQual: 1, grasW: 1600, bueW: 1700, skyOn: false, skyZen: "#2f6db0", skyHor: "#d3e4f2", sunSize: 100, sunGlow: 100
};
export const LAYER_MAX = 128000;   /* v0.30: größter Abstand eines Layers (128 km). „Bis“ ganz rechts = ohne Ende, auch hinter der Sichtweite und im Himmel */
export const LAYER_DEF = {
  on: false, mode: "dist", from: 0, to: 2000, soft: 300,
  exp: 0, con: 0, hi: 0, sh: 0, wh: 0, bl: 0, tmp: 0, tint: 0, hue: 0, sat: 0, vib: 0, sharp: 0,
  hsl: new Array(24).fill(0), split: 0, splitB: 0, splitT: "#2d6a8a", splitL: "#d39a6a",
  liftCol: "#ffffff", lift: 0, gamCol: "#ffffff", gam: 0, gainCol: "#ffffff", gain: 0,
  cM: [0, 0, 0], cR: [0, 0, 0], cG: [0, 0, 0], cB: [0, 0, 0],
  bw: 0, bwF: "neutral", sepia: 0, duo: 0, duoMode: 2, duoA: "#1d1f3d", duoB: "#f1c27b", duoC: "#9a3f5f",
  haze: 0, hazeCol: "#cdd8e4", amt: {}
};
export const CAM_DEF = {
  dof: false, dofAuto: true, dofFocus: 60, dofF: 2.8, dofMM: 50, bokeh: "rund",
  tilt: 0, tiltPos: 50, tiltW: 25, tiltAng: 0, tiltSat: 20,
  mb: 0, ca: 0, dist: 0, fish: 0, vig: 0, vigW: 50, vigCol: "#000000",
  bloom: 0, bloomTh: 70, bloomR: 50, hal: 0, halTh: 60, halCol: "#ff5a28", flare: 100, streak: 0, streakLen: 50, streakCol: "#86b4ff",
  diff: 0, diffR: 50, grain: 0, grainSize: 1.2, grainCol: 0, dust: 0, weave: 0, flicker: 0, shake: 0, shakeF: 50, fov: 0, dutch: 0
};
export const RETRO_DEF = { vhs: 0, vhsShift: 40, vhsNoise: 40, vhsTrack: 30, crt: 0, crtCurve: 40, crtScan: 50, crtMask: 40, inter: 0, glitch: 0, glitchBlock: 30, glitchRate: 30, night: 0, thermal: 0, ir: 0 };
export const ART_DEF = {
  pixel: { size: 6 },
  poster: { levels: 6, gamma: 100 },
  dither: { mode: "bayer4", scale: 2, levels: 4, mono: false, ink: "#1b1b2a", paper: "#e8e2cf" },
  palette: { cols: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"], dither: 30 },
  oil: { radius: 4, sharp: 50 },
  paint: { size: 8, len: 60, flow: 60, angle: 30, tex: 40 },
  water: { bleed: 40, edge: 50, pigment: 40, paper: 50, wash: 30 },
  comic: { levels: 4, dots: 40, dotSize: 6, line: 60, thick: 1.5, ink: "#141414" },
  outline: { thick: 1.5, col: "#111111", depth: 50, normal: 50, lum: 0, fadeA: 2000, fadeB: 8000 },
  hatch: { spacing: 6, angle: 45, color: 30, ink: "#1c1a26", paper: "#f2ead8" },
  charcoal: { mode: "kohle", grain: 50, smudge: 50, paper: "#e9e4d6" },
  woodcut: { lines: 6, thresh: 50, grain: 50, ink: "#141010", paper: "#efe6d2" },
  halftone: { size: 6, angle: 15, paper: "#f4f0e6" },
  point: { size: 6, jitter: 60, sat: 20, paper: "#f3eee2" },
  ascii: { size: 10, color: 50, fg: "#33ff66", bg: "#000000" },
  mosaic: { size: 24, lead: 30, glow: 30, leadCol: "#1a1a1a" },
  paper: { type: "papier", str: 40, scale: 100 },
  neon: { col: "#00e5ff", glow: 60, dark: 70, hue: 0 },
  blueprint: { grid: 40, edge: 60, bg: "#1d4f91", line: "#e8f1ff" }
};
export const GRADE_DEF = { tm: "keine" };

const clone = (o) => JSON.parse(JSON.stringify(o));
function mergeDef(def, o) {
  const r = clone(def); if (!o || typeof o !== "object") return r;
  Object.keys(def).forEach((k) => {
    const d = def[k], v = o[k];
    if (v === undefined || v === null) return;
    if (Array.isArray(d)) { if (Array.isArray(v) && (k === "cols" || v.length === d.length)) r[k] = v.slice(); }
    else if (d && typeof d === "object") r[k] = Object.assign({}, d, v);
    else if (typeof d === typeof v) r[k] = v;
  });
  return r;
}
export function styleNeu() {
  const L = [0, 1, 2, 3].map((i) => { const l = clone(LAYER_DEF); l.on = i === 0; l.from = [0, 0, 1500, 6000][i]; l.to = [1e6, 1500, 6000, LAYER_MAX][i]; return l; });
  return { v: 1, name: "Mein Style", pre: clone(PRE_DEF), L: L, grade: clone(GRADE_DEF), cam: clone(CAM_DEF), retro: clone(RETRO_DEF), art: { order: ART_IDS.slice(), p: clone(ART_DEF) }, ab: { on: false, pos: 50 } };
}
/* Fremdes/altes JSON auf den aktuellen Aufbau bringen (fehlende Felder = Standard) */
export function styleNorm(o) {
  const S = styleNeu(); if (!o || typeof o !== "object") return S;
  if (typeof o.name === "string") S.name = o.name.slice(0, 60);
  S.pre = mergeDef(PRE_DEF, o.pre); S.grade = mergeDef(GRADE_DEF, o.grade); S.cam = mergeDef(CAM_DEF, o.cam); S.retro = mergeDef(RETRO_DEF, o.retro);
  if (Array.isArray(o.L)) S.L = S.L.map((l, i) => { const n = mergeDef(LAYER_DEF, o.L[i]); n.amt = Object.assign({}, (o.L[i] && o.L[i].amt) || {}); if (i === 0) n.on = true; if (i > 0 && n.mode !== "hoehe" && n.to >= 40000 && n.to < LAYER_MAX) n.to = LAYER_MAX; return n; });   /* v0.30: alte Höchststellung 40 km = „bis ganz hinten“ */
  if (o.art) {
    const ord = Array.isArray(o.art.order) ? o.art.order.filter((id) => ART_IDS.includes(id)) : [];
    S.art.order = ord.concat(ART_IDS.filter((id) => !ord.includes(id)));
    ART_IDS.forEach((id) => { S.art.p[id] = mergeDef(ART_DEF[id], o.art.p && o.art.p[id]); });
  }
  if (o.ab) S.ab = { on: !!o.ab.on, pos: +o.ab.pos || 50 };
  return S;
}
export const STYLE_KEY = "eurofly-style-v1", STYLE_PRESETS_KEY = "eurofly-style-presets-v1";

// ---------- Vorlagen ----------
/* Film-Emulationen: setzen nur Farbwerte des gewählten Layers */
export const FILME = {
  portra: { n: "Kodak Portra 400", g: { con: -8, hi: -15, sh: 10, bl: 8, tmp: 8, tint: 2, sat: -8, vib: 10, split: 20, splitT: "#4d7a8c", splitL: "#e2b48a", splitB: 10, cM: [4, 2, -3] } },
  velvia: { n: "Fuji Velvia 50", g: { con: 22, sat: 28, vib: 20, bl: -10, tmp: -4, hsl: [0, 15, 0, 0, 10, 0, 0, 15, 0, 0, 20, -5, 0, 10, 0, 0, 25, -5, 0, 10, 0, 0, 10, 0] } },
  ektachrome: { n: "Kodak Ektachrome", g: { con: 15, sat: 12, tmp: -10, tint: -3, split: 15, splitT: "#1f5f9a", splitL: "#f0d7a0", cM: [-3, 0, 3] } },
  cinestill: { n: "Cinestill 800T", g: { con: 6, tmp: -22, tint: 4, sat: -5, bl: 12, split: 30, splitT: "#1d6b7a", splitL: "#ff9a6a", splitB: 15 } },
  bleach: { n: "Bleach Bypass", g: { con: 35, sat: -55, hi: -10, bl: -8, cM: [-6, 0, 6] } },
  kodachrome: { n: "Kodachrome 64", g: { con: 18, sat: 15, tmp: 6, wh: -6, bl: -6, hsl: [0, 12, -4, 4, 8, 0, 0, 10, 0, 0, -5, 0, 0, 12, -6, 0, 0, 0, 0, 0, 0, 0, 0, 0] } },
  hp5: { n: "Ilford HP5 (S/W)", g: { con: 20, bw: 100, bwF: "gelb", bl: 6, cM: [-4, 0, 4] } }
};
/* Fertige Looks (alles zusammen) als Inspiration */
export function vorlagen() {
  const V = [];
  const mk = (id, n, f) => { const S = styleNeu(); S.name = n; f(S); V.push({ id: id, n: n, s: S }); };
  V.push({ id: "std", n: "Standard-Look", s: styleNorm(STD_STYLE) });
  mk("wschoen", "Wolken: Schönwetter", (S) => { Object.assign(S.pre, { c1Struct: 30, cQual: 1, c1On: true, c1H: 1500, c1T: 600, c1Dens: 55, c1Cov: 42, c1Soft: 45, c1Bulge: 85, c1Self: 85, c1Pow: 30, c1Shd: 65, c1Silver: 55, c1Size: 3500, c1Spd: 8, c2On: true, c2H: 6000, c2T: 250, c2Dens: 25, c2Cov: 40, c2Shd: 20 }); });
  mk("wgewitter", "Wolken: Gewitter", (S) => { Object.assign(S.pre, { c1Struct: 90, c2Struct: 50, cQual: 2, c1On: true, c1H: 900, c1T: 1800, c1Dens: 100, c1Cov: 80, c1Soft: 40, c1Bulge: 100, c1Self: 100, c1Pow: 50, c1Amb: 25, c1Shd: 90, c1Silver: 30, c1Col: "#c9d0da", c1ColB: "#4f5766", c1Size: 4500, c1Spd: 14, c2On: true, c2H: 3500, c2T: 800, c2Dens: 70, c2Cov: 70, c2Col: "#c4ccd8", c2ColB: "#59626f", c2Shd: 60 }); });
  mk("wabend", "Wolken: Abendrot", (S) => { Object.assign(S.pre, { cQual: 2, c1On: true, c1H: 1800, c1T: 700, c1Dens: 65, c1Cov: 50, c1Self: 100, c1Pow: 20, c1SunC: 100, c1Silver: 80, c1Shd: 80, c1Col: "#ffe2c4", c1ColB: "#6c6a86", c2On: true, c2H: 6500, c2T: 300, c2Dens: 35, c2Cov: 50, c2SunC: 100, c2Col: "#ffd0b0", c2ColB: "#7a7595" }); });
  mk("kino", "Kino warm", (S) => { Object.assign(S.L[0], { con: 12, tmp: 10, sat: -6, split: 30, splitT: "#2c6e86", splitL: "#e8a76f", splitB: -10 }); Object.assign(S.cam, { vig: 30, grain: 20, hal: 20, bloom: 20 }); S.grade.tm = "aces"; });
  mk("comic", "Comic", (S) => { S.pre.toon = 4; S.pre.rim = 30; S.L[0].amt.comic = 100; S.L[0].sat = 20; });
  mk("oel", "Ölgemälde", (S) => { S.L[0].amt.oil = 100; S.L[0].amt.paper = 60; S.art.p.paper.type = "leinwand"; S.L[0].sat = 15; S.L[0].con = 8; });
  mk("aquarell", "Aquarell-Ferne", (S) => { S.L[1].on = true; S.L[1].from = 0; S.L[1].to = 800; S.L[0].amt.water = 100; S.L[0].amt.paper = 70; S.L[1].amt.outline = 80; });
  mk("gameboy", "Gameboy", (S) => { S.L[0].amt.pixel = 100; S.art.p.pixel.size = 4; S.L[0].amt.palette = 100; S.art.order = ["pixel", "palette"].concat(ART_IDS.filter((x) => x !== "pixel" && x !== "palette")); });
  mk("vhs", "VHS 1989", (S) => { Object.assign(S.retro, { vhs: 80, crt: 40, inter: 30 }); Object.assign(S.cam, { grain: 30, vig: 25, ca: 30 }); S.L[0].sat = -10; });
  mk("tron", "Neon-Nacht", (S) => { S.L[0].amt.neon = 100; S.cam.bloom = 60; S.cam.bloomTh = 40; });
  mk("plan", "Blaupause", (S) => { S.L[0].amt.blueprint = 100; });
  mk("druck", "Zeitungsdruck", (S) => { S.L[0].amt.halftone = 100; S.L[0].amt.paper = 50; });
  mk("miniatur", "Miniatur-Welt", (S) => { Object.assign(S.cam, { tilt: 100, tiltSat: 40 }); S.L[0].sat = 20; S.L[0].con = 10; });
  return V;
}
/* Zufall: maßvolle Farbwerte + ein oder zwei Art-Styles */
export function zufall(S) {
  const R = (a, b) => Math.round(a + Math.random() * (b - a)), L = S.L[0], hex = () => "#" + [0, 1, 2].map(() => R(40, 230).toString(16).padStart(2, "0")).join("");
  Object.assign(L, { exp: +(Math.random() * 0.8 - 0.3).toFixed(2), con: R(-10, 30), hi: R(-20, 10), sh: R(-10, 20), tmp: R(-25, 25), tint: R(-10, 10), sat: R(-30, 30), vib: R(0, 40), split: R(0, 50), splitT: hex(), splitL: hex(), splitB: R(-30, 30) });
  L.amt = {}; const n = R(0, 2), pool = ART_IDS.filter((x) => x !== "ascii");
  for (let i = 0; i < n; i++) L.amt[pool[R(0, pool.length - 1)]] = R(50, 100);
  Object.assign(S.cam, { vig: R(0, 45), grain: R(0, 35), bloom: R(0, 40), hal: R(0, 30), ca: R(0, 20) });
  S.pre.toon = Math.random() < 0.3 ? R(2, 5) : 0; S.pre.rim = R(0, 40); S.pre.aerial = R(0, 50);
  S.grade.tm = ["keine", "aces", "filmic", "agx"][R(0, 3)];
  return S;
}

// ---------- Pre: Material-Zusatz ----------
const SU = {
  uStToon: { value: 0 }, uStToonSoft: { value: 0.3 }, uStShCol: { value: new THREE.Vector3(1, 1, 1) }, uStShTint: { value: 0 },
  uStRim: { value: 0 }, uStRimCol: { value: new THREE.Vector3(1, 1, 1) }, uStRimW: { value: 3 }, uStSat: { value: 1 }, uStGloss: { value: 0 },
  uStWob: { value: 0 }, uStWobFps: { value: 8 }, uStTime: { value: 0 }
};
const DECL_F = "uniform float uStToon, uStToonSoft, uStShTint, uStRim, uStRimW, uStSat, uStGloss; uniform vec3 uStShCol, uStRimCol;\n";
const DECL_V = "uniform float uStWob, uStWobFps, uStTime;\n";
const TOON = `
{
  vec3 stD = max(diffuseColor.rgb, vec3(0.03));
  float stLb = dot(stD, vec3(0.2126, 0.7152, 0.0722)), stLo = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), stR = stLo / stLb;
  vec3 stV = normalize(vViewPosition);
  #if NUM_DIR_LIGHTS > 0
  if (uStGloss > 0.0) { vec3 stH = normalize(directionalLights[0].direction + stV); outgoingLight += directionalLights[0].color * pow(max(dot(normal, stH), 0.0), 60.0) * uStGloss * 0.6; }
  #endif
  if (uStToon > 0.5) {
    float stQ = stR * uStToon, stF = floor(stQ), stW = max(uStToonSoft, 0.002) * 0.5;
    float stR2 = (stF + smoothstep(0.5 - stW, 0.5 + stW, stQ - stF)) / uStToon;
    outgoingLight *= stR2 / max(stR, 0.001); stR = stR2;
  }
  outgoingLight *= mix(vec3(1.0), uStShCol, (1.0 - smoothstep(0.1, 0.8, stR)) * uStShTint);
  outgoingLight += uStRimCol * pow(1.0 - clamp(dot(normal, stV), 0.0, 1.0), uStRimW) * uStRim;
}
#include <opaque_fragment>`;
const WOB = `#include <project_vertex>
if (uStWob > 0.0) {
  float stT = floor(uStTime * uStWobFps);
  vec3 stP = transformed * 0.73 + vec3(stT * 1.37, stT * 2.11, stT * 0.61);
  vec2 stO = vec2(fract(sin(dot(stP, vec3(12.9898, 78.233, 37.719))) * 43758.5453), fract(sin(dot(stP, vec3(39.346, 11.135, 83.155))) * 24634.6345)) - 0.5;
  gl_Position.xy += stO * uStWob * 0.006 * gl_Position.w;
}`;
const istLicht = (m) => m && (m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial || m.isMeshToonMaterial);
function patchMat(m) {
  if (m.userData.stPatch) return; m.userData.stPatch = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.keys(SU).forEach((k) => { sh.uniforms[k] = SU[k]; }); Object.assign(sh.uniforms, WK_U);
    sh.fragmentShader = DECL_F + WK_DECL + sh.fragmentShader
      .replace("#include <lights_fragment_begin>", WK_LICHT)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, uStSat);")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (1.0 - uStGloss * 0.8), 0.03, 1.0);")
      .replace("#include <opaque_fragment>", TOON);
    sh.vertexShader = DECL_V + sh.vertexShader.replace("#include <project_vertex>", WOB);
  };
  m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|st2"; };
  m.needsUpdate = true;
}
const lin = (hex, out) => (out || new THREE.Color()).set(hex);
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export class StyleSystem {
  constructor(engine) {
    this.engine = engine; this.post = null; this.vorschau = false; this.t0 = performance.now(); this.scanT = 0; this.flatAn = false;
    this.S = styleNorm(store.get(STYLE_KEY, null)); this.imSpiel = !!store.get(STYLE_KEY + "-on", false); this.ctx = {};
    if (store.get(STYLE_KEY + "-std", null) !== STD_STYLE_VER) { this.S = styleNorm(STD_STYLE); this.imSpiel = true; this.speichern(); store.set(STYLE_KEY + "-on", true); store.set(STYLE_KEY + "-std", STD_STYLE_VER); }   /* v0.27: Standard-Look einmal pro Version laden und einschalten */
    this.tmp = { c: new THREE.Color(), c2: new THREE.Color() };
    /* v0.70: Einstellungen der volumetrischen Wolken. Eigene Werte aus dem Wolken-Editor bleiben, bis eine Version mit neuem Standard kommt (WK_VER) */
    const wk = store.get(KEYS.wolken, null); this.wkP = wk && wk.ver === WK_VER ? wkNorm(wk.P) : wkNorm(null); 
  }
  wkVorab(r) { if (!this.volumen) return []; if (!this.post) this.post = new StylePost(); const p = this.post; if (!p.w3) p.w3 = new Wolken3D(); return p.w3.vorab(r); }
  wkSpeichern() { store.set(KEYS.wolken, { ver: WK_VER, P: this.wkP }); }
  get volumen() { return !this.wkAus && !!GQ.wArt; }   /* wkAus: Map-Editor und Flugzeug-Ersteller behalten die einfachen Wolken, freie Sicht und volle Leistung */
  /* Werte an der Kamera (Sonne 0…1, Regen, Nebel) oder null, wenn das alte System läuft */
  get wkInfo() { const p = this.post; return this.volumen && p && p.w3 && p.VU.uVol.value > 0.5 ? p.w3.info : null; }
  aktiv() { return this.vorschau || this.imSpiel || !!this.wetter; }
  speichern() { store.set(STYLE_KEY, this.S); }
  setImSpiel(on) { this.imSpiel = !!on; store.set(STYLE_KEY + "-on", this.imSpiel); }
  setStyle(S) { this.S = styleNorm(S); this.speichern(); }
  /* Neue Materialien in der Szene einmal erweitern (Kacheln, Pflanzen und Häuser kommen laufend dazu) */
  scan(force) {
    const now = performance.now(); if (!force && now - this.scanT < 1000) return; this.scanT = now;
    const flat = !!this.S.pre.flat, flatWechsel = flat !== this.flatAn; this.flatAn = flat;
    this.engine.scene.traverse((o) => {
      if (!o.material) return;
      if (Array.isArray(o.material)) o.material.forEach((m) => this.einer(o, m, flatWechsel)); else this.einer(o, o.material, flatWechsel);
    });
  }
  /* ein Material erweitern. v0.72: auch die Shaderwache ruft das auf, bevor ein neues Material zum ersten Mal übersetzt wird (vorher: erst ohne, eine Sekunde später noch einmal mit) */
  einer(o, m, flatWechsel) {
    if (!istLicht(m)) return; schattenPatch(o, m); patchMat(m); const flat = !!this.S.pre.flat;
    if (flatWechsel || (flat && !m.userData.stFlat)) {
      if (m.userData.stFlat0 === undefined) m.userData.stFlat0 = !!m.flatShading;
      const want = flat ? true : m.userData.stFlat0; if (m.flatShading !== want) { m.flatShading = want; m.needsUpdate = true; } m.userData.stFlat = flat;
    }
  }
  /* Vor dem Rendern: Pre-Werte setzen (Licht, Nebel, Himmel, Kamera). Gibt eine Funktion zurück, die alles zurücksetzt. */
  vorher() {
    const e = this.engine, P = this.S.pre, C = this.S.cam, cam = e.camera, T = this.tmp, undo = [];
    this.scan(false);
    const t = (performance.now() - this.t0) / 1000;
    SU.uStToon.value = P.toon >= 2 ? P.toon : 0; SU.uStToonSoft.value = P.toonSoft / 100;
    lin(P.shadowCol, T.c); const l = Math.max(0.05, lum(T.c)); SU.uStShCol.value.set(T.c.r / l, T.c.g / l, T.c.b / l); SU.uStShTint.value = P.shadowTint / 100;
    SU.uStRim.value = P.rim / 100 * 1.5; lin(P.rimCol, T.c); SU.uStRimCol.value.set(T.c.r, T.c.g, T.c.b); SU.uStRimW.value = P.rimW;
    SU.uStSat.value = P.matSat / 100; SU.uStGloss.value = P.gloss / 100; SU.uStWob.value = P.wob / 100; SU.uStWobFps.value = P.wobFps; SU.uStTime.value = t;
    // Licht
    const s = e.sun, h = e.hemi;
    const s0 = { i: s.intensity, c: s.color.clone(), si: s.shadow.intensity }, h0 = { i: h.intensity, c: h.color.clone(), g: h.groundColor.clone() };
    s.intensity *= P.sunI / 100; s.color.lerp(lin(P.sunCol, T.c), P.sunColMix / 100); s.shadow.intensity = clamp(P.shadowI / 100, 0, 1);
    h.intensity *= P.ambI / 100; h.color.lerp(lin(P.ambSky, T.c), P.ambMix / 100); h.groundColor.lerp(lin(P.ambGround, T.c), P.ambMix / 100);
    undo.push(() => { s.intensity = s0.i; s.color.copy(s0.c); s.shadow.intensity = s0.si; h.intensity = h0.i; h.color.copy(h0.c); h.groundColor.copy(h0.g); });
    // Nebel
    const tg = e.tagK == null ? 1 : e.tagK, nl = 0.07 + 0.93 * tg;   /* v0.40.1: nachts gelten die festen Farben des Looks nur abgedunkelt */
    const f = e.scene.fog; if (f && f.isFog) {
      const f0 = { n: f.near, f: f.far, c: f.color.clone() }, d = Math.max(0.05, P.fogDens / 100);
      f.near = f0.n * P.fogStart / 100 / d; f.far = f.near + Math.max(1, f0.f - f0.n) / d; f.color.lerp(lin(P.fogCol, T.c).multiplyScalar(nl), P.fogColMix / 100);
      undo.push(() => { f.near = f0.n; f.far = f0.f; f.color.copy(f0.c); });
    }
    // Himmel
    if (P.skyOn && e.sky) {
      const z0 = e.skyZen ? e.skyZen.clone() : null, hz0 = e.skyHor ? e.skyHor.clone() : null, col = e.sky.geometry.attributes.color, back = col.array.slice(), pos = e.sky.geometry.attributes.position;
      const Z = lin(P.skyZen, new THREE.Color()), H = lin(P.skyHor, new THREE.Color()), c = T.c2; if (tg < 1 && z0) { Z.lerp(z0, 1 - tg); H.lerp(hz0, 1 - tg); }
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); c.lerpColors(H, Z, clamp(Math.pow(Math.max(0, y), 0.6), 0, 1)); if (y < 0) c.copy(H).multiplyScalar(0.85); col.setXYZ(i, c.r, c.g, c.b); }
      col.needsUpdate = true; if (e.skyZen) { e.skyZen.copy(Z); e.skyHor.copy(H); }
      undo.push(() => { col.array.set(back); col.needsUpdate = true; if (z0) { e.skyZen.copy(z0); e.skyHor.copy(hz0); } });
    }
    // Sonne
    if (e.sunCore) {
      const a = e.sunCore.scale.x, b = e.sunGlow.scale.x, rs = e.sunRays ? e.sunRays.scale.x : 1, go = e.sunGlow.material.opacity;
      e.sunCore.scale.setScalar(a * P.sunSize / 100); if (e.sunRays) e.sunRays.scale.setScalar(rs * P.sunSize / 100);
      e.sunGlow.scale.setScalar(b * Math.max(0.05, P.sunGlow / 100)); e.sunGlow.material.opacity = Math.min(1, go * Math.min(2, P.sunGlow / 100));
      undo.push(() => { e.sunCore.scale.setScalar(a); e.sunGlow.scale.setScalar(b); if (e.sunRays) e.sunRays.scale.setScalar(rs); e.sunGlow.material.opacity = go; });
    }
    e.flareK = C.flare / 100;
    // Kamera: Sichtfeld, Neigung, Handkamera
    const q0 = cam.quaternion.clone(), fov0 = cam.fov, zoom = cam.userData.zoom || 1;
    let fov = (C.fov > 0 ? C.fov : fov0);
    if (C.fov > 0) fov = C.fov / zoom;
    if (fov !== fov0) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (C.dutch || C.shake) {
      const sf = 0.3 + C.shakeF / 100 * 3, n = (k) => Math.sin(t * sf * 1.7 + k) * 0.6 + Math.sin(t * sf * 3.1 + k * 2.3) * 0.3 + Math.sin(t * sf * 7.3 + k * 4.1) * 0.1, a = C.shake / 100 * 0.025;
      const e2 = new THREE.Euler(n(1) * a, n(5) * a, C.dutch * Math.PI / 180 + n(9) * a * 0.6, "YXZ");
      cam.quaternion.multiply(new THREE.Quaternion().setFromEuler(e2));
    }
    { const w = this.volumen && this.post && this.post.w3 && this.post.VU.uVol.value > 0.5 ? this.post.w3 : null; WK_U.uWkP.value.set(w ? w.sst : 0, w ? w.basis : 0, w ? w.dicke : 1, 0); undo.push(() => { WK_U.uWkP.value.x = 0; }); }   /* v0.70 */
    cam.updateMatrixWorld();
    undo.push(() => { cam.quaternion.copy(q0); if (cam.fov !== fov0) { cam.fov = fov0; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); });
    return () => { for (let i = undo.length - 1; i >= 0; i--) undo[i](); };
  }
  /* v0.37: Wetter im Flug (wetter.js) überschreibt nur beim Zeichnen die Wolken des Looks. Ist der Look aus, wird nur das Wetter auf neutralem Look gezeichnet */
  render() {
    const W = this.wetterAus ? null : this.wetter, S0 = this.S; if (!W) { this.zeichne(); return; }
    const B = this.vorschau || this.imSpiel ? S0 : this.neutral || (this.neutral = styleNeu()), P = Object.assign({}, B.pre, W); if (this.volumen) { const q = W.roh || {}; P.ambI = B.pre.ambI * (1 - 0.25 * (q.vl || 0)) * (1 - 0.12 * (q.dg || 0)); } else { P.sunI = B.pre.sunI * (W.sunK || 1); P.ambI = B.pre.ambI * (W.ambK || 1); }   /* mit Volumen-Wolken macht der echte Wolkenschatten das Sonnenlicht dunkler */
    this.S = Object.assign({}, B, { pre: P }); try { this.zeichne(); } finally { this.S = S0; }
  }
  zeichne() {
    const e = this.engine, back = this.vorher();
    if (!this.post) this.post = new StylePost();
    if (this.volumen) {
      const P = this.S.pre, roh = P.roh || { menge: P.c1On ? P.c1Cov : 0, dichte: P.c1Dens, dicke: clamp((P.c1T - 140) / 18, 0, 100), struktur: P.c1Struct, samen: P.c1Seed };   /* „Wolken vom Look“ */
      const L = this.wkL || (this.wkL = { sonne: new THREE.Color(), hor: new THREE.Color(), zen: new THREE.Color() }); L.sonne.copy(e.sun.color); L.hor.copy(e.scene.fog ? e.scene.fog.color : e.skyHor); L.zen.copy(e.skyZen); L.sunDir = e.sunDir; L.tagK = e.tagK == null ? 1 : e.tagK; L.uhr = this.wkUhr || null; /* fester Startpunkt der Wolken im Wolken-Editor */ L.wasser = this.wasser ? this.wasser() : 0; this.post.vol3 = { P: this.wkP, stufe: WKQ, licht: L, roh: roh };
    } else this.post.vol3 = null;
    this.post.spE = SPQ.an && this.spWelt && !this.wkAus ? { Q: SPQ, wasser: this.spWelt.wasser, welt: this.spWelt } : null;   /* Spiegelung im Wasser (v0.71), nicht in den Bau-Editoren */
    this.post.sunDir = e.sunDir; this.post.tagK = e.tagK == null ? 1 : e.tagK;
    if (this.post.kaputt) this.heilen();
    try { this.post.render(e.renderer, e.scene, e.camera, this.S, this.ctx, (performance.now() - this.t0) / 1000); }
    finally { back(); }
  }
  /* v0.75: Bild schwarz? Stufe 1: alle Bildspeicher, Materialien und die Schattenkarte neu aufbauen (das machte vorher nur „Niedrig → Hoch“ von Hand). Stufe 2: dazu ohne Kantenglättung. Stufe 3: dazu ohne Spiegelung.
     Danach ist Schluss. Der Code in der Meldung (z. B. S1) sagt, was fehlte und was geholfen hat */
  heilen() {
    const p = this.post, k = p.kaputt, n = (p.heilN = (p.heilN || 0) + 1); p.kaputt = ""; if (n > 3) return; if (n >= 2) p.msNot = 0; if (n >= 3 && p.mats.spiegeln) p.mats.spiegeln.userData.aus = true;
    this.frisch(); console.warn("Bild neu aufgebaut: " + k + n, p.wa && p.wa.werte); if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ef-heil", { detail: k + n }));
  }
  frisch() { const e = this.engine, s = e.sun; if (this.post) this.post.frisch(); e.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } e.renderer.shadowMap.needsUpdate = true; if (e.fern) e.fern.dirty(); }
  /* beim Laden, noch hinter dem Ladebild: ein Bild zeichnen und gleich nachsehen, notfalls heilen */
  sichern() { const e = this.engine; for (let i = 0; i < 4; i++) { if (!this.post) { e.render(); if (!this.post) return true; } this.post.pruefJetzt = true; try { e.render(); } finally { this.post.pruefJetzt = false; } if (!this.post.kaputt) return true; this.heilen(); } return false; }
  dispose() { if (this.post) this.post.dispose(); }
}
