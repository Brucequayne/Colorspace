/* WeFX-Effekt „Filmkorn“ (seit WeFX v0.14): Korn als WebGL-Shader, jedes Bild neu (oder stehend).
   Typen: 35 mm (fein, zwei Kornebenen), 16 mm (gröber, leicht klumpig), Super 8 (grob, klumpig, farbig), Digital (Sensorrauschen je Pixel, vor allem in den Tiefen).
   Korngröße in Pixeln bezogen auf 1080 px kurze Bildseite, damit Vorschau, Full HD und 4K gleich aussehen. */
(function () {
  "use strict";
  if (!window.WeFX) return;
  var FRAG = [
    "#version 300 es",
    "precision highp float;",
    "uniform sampler2D u_src; uniform vec2 u_res;",
    "uniform float u_amt, u_size, u_soft, u_col, u_seed, u_oct2, u_clump, u_dist, u_digi;",
    "in vec2 uv; out vec4 o;",
    "float hash(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }",
    // Wertrauschen: an Zellecken Zufallswerte, dazwischen weich (soft = 1) oder hart (soft = 0) überblenden
    "float vnoise(vec2 x, float seed, float soft){",
    "  vec2 i = floor(x), f = fract(x); vec2 u = mix(step(0.5, f), f * f * (3.0 - 2.0 * f), soft);",
    "  float a = hash(vec3(i, seed)), b = hash(vec3(i + vec2(1.0, 0.0), seed)), c = hash(vec3(i + vec2(0.0, 1.0), seed)), d = hash(vec3(i + vec2(1.0, 1.0), seed));",
    "  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);",
    "}",
    // annähernd normalverteilt: Summe aus drei Werten
    "float grain(vec2 px, float seed){",
    "  vec2 x = px / u_size;",
    "  float g = (vnoise(x, seed, u_soft) + vnoise(x + 17.3, seed + 3.1, u_soft) + vnoise(x - 9.7, seed + 7.7, u_soft)) / 3.0 - 0.5;",
    "  if (u_oct2 > 0.0) g = g * (1.0 - u_oct2 * 0.5) + u_oct2 * ((vnoise(x * 2.1, seed + 11.0, u_soft) + vnoise(x * 2.1 + 5.0, seed + 13.0, u_soft)) * 0.5 - 0.5);",
    "  if (u_clump > 0.0) g *= 1.0 + u_clump * (vnoise(x * 0.23, seed + 21.0, 1.0) - 0.5) * 2.0;",
    "  return g * 3.4;",
    "}",
    "void main(){",
    "  vec3 c = texture(u_src, uv).rgb;",
    "  vec2 px = uv * u_res;",
    "  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));",
    // Verteilung: Film = Mitteltöne am stärksten, Lichter fast ohne Korn · Digital = Tiefen am stärksten · Gleichmäßig
    "  float wf = mix(0.25, 1.0, 1.0 - pow(abs(2.0 * l - 1.0), 2.0)) * (1.0 - smoothstep(0.85, 1.0, l) * 0.7);",
    "  float wd = mix(1.0, 0.35, smoothstep(0.0, 0.8, l));",
    "  float wt = u_dist < 0.5 ? wf : u_dist < 1.5 ? wd : 1.0;",
    "  float m = grain(px, u_seed);",
    "  vec3 g = vec3(m);",
    "  if (u_col > 0.0) { vec3 gc = vec3(grain(px + 101.0, u_seed + 31.0), grain(px + 203.0, u_seed + 57.0), grain(px + 307.0, u_seed + 83.0)); g = mix(g, gc, u_col); }",
    "  vec3 r = c + g * u_amt * wt * mix(1.0, 0.8, u_digi);",
    "  o = vec4(clamp(r, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");
  //            Größe ×, 2. Ebene, Klumpen, Grundfarbe, Weichheit +, digital
  var TYP = { f35: [1, 0.55, 0, 0, 0, 0], f16: [1.5, 0.3, 0.35, 0.08, 0.1, 0], s8: [2.3, 0.15, 0.6, 0.2, 0.15, 0], digi: [0.75, 0, 0, 0.35, -0.4, 1] };
  WeFX.register({
    id: "grain",
    name: { de: "Filmkorn", en: "Film grain" },
    desc: { de: "Echtes Filmkorn: 35 mm fein, 16 mm gröber, Super 8 grob und klumpig oder digitales Sensorrauschen. Das Korn sitzt vor allem in den Mitteltönen und läuft mit jedem Bild neu.", en: "Real film grain: fine 35 mm, coarser 16 mm, coarse and clumpy Super 8 or digital sensor noise. The grain sits mostly in the midtones and changes with every frame." },
    short: { de: "Korn wie 35 mm, 16 mm, Super 8", en: "Grain like 35 mm, 16 mm, Super 8" },
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="5" cy="6" r="1.4"/><circle cx="11" cy="4" r="1"/><circle cx="17" cy="7" r="1.6"/><circle cx="8" cy="11" r="1.2"/><circle cx="14" cy="12" r="1"/><circle cx="20" cy="13" r="1.2"/><circle cx="4" cy="16" r="1"/><circle cx="10" cy="18" r="1.6"/><circle cx="16" cy="19" r="1.1"/><circle cx="21" cy="20" r="0.9"/></g></svg>',
    params: [
      { k: "typ", type: "select", label: { de: "Typ", en: "Type" }, def: "f35", options: [["f35", { de: "35 mm", en: "35 mm" }], ["f16", { de: "16 mm", en: "16 mm" }], ["s8", { de: "Super 8", en: "Super 8" }], ["digi", { de: "Digital", en: "Digital" }]] },
      { k: "amt", type: "range", label: { de: "Menge", en: "Amount" }, def: 35, min: 0, max: 100, unit: " %" },
      { k: "size", type: "range", label: { de: "Korngröße", en: "Grain size" }, def: 1.4, min: 0.5, max: 6, step: 0.1, unit: " px", hint: { de: "bezogen auf Full HD", en: "relative to Full HD" } },
      { k: "soft", type: "range", label: { de: "Weichheit", en: "Softness" }, def: 60, min: 0, max: 100, unit: " %" },
      { k: "col", type: "range", label: { de: "Farbkorn", en: "Colour grain" }, def: 10, min: 0, max: 100, unit: " %" },
      { k: "dist", type: "select", label: { de: "Verteilung", en: "Distribution" }, def: "film", options: [["film", { de: "Mitteltöne (Film)", en: "Midtones (film)" }], ["dark", { de: "Tiefen (digital)", en: "Shadows (digital)" }], ["even", { de: "Gleichmäßig", en: "Even" }]] },
      { k: "anim", type: "check", label: { de: "Korn bewegt sich (jedes Bild neu)", en: "Grain moves (new every frame)" }, def: true }
    ],
    render: function (c) {
      var p = c.p, T = TYP[p.typ] || TYP.f35, u = Math.min(c.w, c.h) / 1080;
      if (!p.amt) { c.util.copy(c.src, c.dst); return; }
      var ok = c.util.shade(c, "grain", FRAG, {
        u_amt: p.amt / 100 * 0.16, u_size: Math.max(0.35, p.size * T[0] * u), u_soft: Math.max(0, Math.min(1, p.soft / 100 + T[4])),
        u_col: Math.min(1, p.col / 100 + T[3]), u_seed: p.anim ? (c.frame % 997) + 1 : 1, u_oct2: T[1], u_clump: T[2],
        u_dist: p.dist === "dark" ? 1 : p.dist === "even" ? 2 : 0, u_digi: T[5]
      });
      if (!ok) c.util.copy(c.src, c.dst);
    }
  });
})();
