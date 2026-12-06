/* WeFX-Effekt „Grading“ (seit WeFX v0.14): Farbkorrektur wie in Lightroom/Resolve in einem Effekt.
   Reihenfolge im Shader: Weißabgleich → Belichtung → Kontrast → Lichter/Tiefen → Weiß/Schwarz → Klarheit/Struktur → Farbton → HSL je Farbe → Dynamik/Sättigung.
   Lichter/Tiefen und Klarheit arbeiten mit einer stark verkleinerten (weichen) Kopie des Bildes, Struktur mit einer leicht verkleinerten – so bleibt es schnell, auch in 4K. */
(function () {
  "use strict";
  if (!window.WeFX) return;
  var FRAG = [
    "#version 300 es",
    "precision highp float;",
    "uniform sampler2D u_src; uniform sampler2D u_big; uniform sampler2D u_mid;",
    "uniform float u_exp, u_con, u_hi, u_sh, u_wh, u_bl, u_cla, u_str, u_tmp, u_tint, u_hue, u_sat, u_vib;",
    "uniform float u_hsl[24];",
    "in vec2 uv; out vec4 o;",
    "float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }",
    "vec3 toLin(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }",
    "vec3 toGam(vec3 c){ return pow(max(c, 0.0), vec3(1.0 / 2.2)); }",
    "vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x); }",
    "vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }",
    // Helligkeit ändern, Farbe (Verhältnis der Kanäle) behalten
    "vec3 setL(vec3 c, float l0, float l1){ return l0 > 1e-4 ? c * (l1 / l0) : vec3(l1); }",
    "void main(){",
    "  vec3 c = texture(u_src, uv).rgb;",
    "  vec3 big = texture(u_big, uv).rgb, mid = texture(u_mid, uv).rgb;",
    // Weißabgleich und Belichtung im linearen Licht
    "  vec3 lc = toLin(c);",
    "  lc *= vec3(1.0 + u_tmp * 0.22, 1.0 - u_tint * 0.14, 1.0 - u_tmp * 0.22) * vec3(1.0 + u_tint * 0.05, 1.0, 1.0 + u_tint * 0.05);",
    "  lc *= exp2(u_exp);",
    "  c = toGam(lc);",
    "  float bl = lum(toGam(toLin(big) * exp2(u_exp))), ml = lum(toGam(toLin(mid) * exp2(u_exp)));",
    // Kontrast: S-Kurve um die Mitte
    "  float L = lum(c), L0 = L;",
    "  if (u_con > 0.0) { float s = clamp(L, 0.0, 1.0); L = mix(L, s * s * (3.0 - 2.0 * s), u_con); } else L = mix(L, 0.5 + (L - 0.5) * 0.45, -u_con);",
    // Lichter / Tiefen: Maske aus der weichen Kopie (lokal), hellt Tiefen auf bzw. holt Lichter zurück
    "  float mh = smoothstep(0.45, 0.95, bl), ms = 1.0 - smoothstep(0.05, 0.55, bl);",
    "  L += u_hi * mh * (u_hi > 0.0 ? (1.0 - L) * 0.6 : L * 0.45);",
    "  L += u_sh * ms * (u_sh > 0.0 ? (1.0 - L) * 0.55 : L * 0.5);",
    // Weiß / Schwarz: Endpunkte
    "  float w = smoothstep(0.55, 1.0, L), k = 1.0 - smoothstep(0.0, 0.45, L);",
    "  L += u_wh * 0.28 * w; L += u_bl * 0.22 * k;",
    // Klarheit (große Details, Mitteltöne) und Struktur (feine Details)
    "  float mm = 1.0 - pow(abs(2.0 * clamp(L, 0.0, 1.0) - 1.0), 2.0);",
    "  L += u_cla * 1.1 * (L0 - bl) * mm;",
    "  L += u_str * 1.8 * (L0 - ml);",
    "  L = clamp(L, 0.0, 1.2);",
    "  c = setL(c, max(lum(c), 1e-4), L);",
    // Farbton, HSL je Farbe, Dynamik, Sättigung
    "  vec3 h = rgb2hsv(clamp(c, 0.0, 1.0));",
    "  h.x = fract(h.x + u_hue / 360.0);",
    "  float hd = h.x * 360.0, dh = 0.0, ds = 0.0, dl = 0.0;",
    "  float C[8] = float[8](0.0, 30.0, 60.0, 120.0, 180.0, 240.0, 270.0, 315.0);",
    "  for (int i = 0; i < 8; i++) {",
    "    float a = C[i], prv = C[(i + 7) % 8], nxt = C[(i + 1) % 8];",
    "    float dw = hd - a; dw = dw - 360.0 * floor((dw + 180.0) / 360.0);",
    "    float span = dw >= 0.0 ? mod(nxt - a + 360.0, 360.0) : mod(a - prv + 360.0, 360.0);",
    "    float wt = max(0.0, 1.0 - abs(dw) / max(span, 1.0));",
    "    dh += wt * u_hsl[i * 3]; ds += wt * u_hsl[i * 3 + 1]; dl += wt * u_hsl[i * 3 + 2];",
    "  }",
    "  float sw = smoothstep(0.02, 0.25, h.y);",
    "  h.x = fract(h.x + dh * 0.3 / 360.0 * sw + 1.0);",
    "  h.y = clamp(h.y * (1.0 + ds / 100.0 * sw), 0.0, 1.0);",
    "  vec3 c2 = hsv2rgb(h);",
    "  float lw = dl / 100.0 * sw * 0.5;",
    "  c2 = setL(c2, max(lum(c2), 1e-4), lum(c2) * (1.0 + lw));",
    "  float gL = lum(c2);",
    "  float sat0 = h.y, vb = u_vib * (1.0 - sat0) * 1.2;",
    "  c2 = mix(vec3(gL), c2, max(0.0, 1.0 + u_sat + vb));",
    "  o = vec4(clamp(c2, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");
  var rng = function (k, de, en, def, min, max, step, unit) { return { k: k, type: "range", label: { de: de, en: en }, def: def, min: min, max: max, step: step || 1, unit: unit || "" }; };
  WeFX.register({
    id: "grade",
    name: { de: "Grading", en: "Grading" },
    desc: { de: "Farbkorrektur in einem Effekt: Belichtung, Kontrast, Lichter, Tiefen, Weiß, Schwarz, Klarheit, Struktur, Weißabgleich, Farbton, Sättigung, Dynamik und HSL für 8 Farbbereiche.", en: "Colour correction in one effect: exposure, contrast, highlights, shadows, whites, blacks, clarity, texture, white balance, hue, saturation, vibrance and HSL for 8 colour ranges." },
    short: { de: "Belichtung, Kontrast, Farben, HSL", en: "Exposure, contrast, colours, HSL" },
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/></svg>',
    params: [
      rng("exp", "Belichtung", "Exposure", 0, -3, 3, 0.05, " EV"),
      rng("con", "Kontrast", "Contrast", 0, -100, 100),
      rng("hi", "Lichter", "Highlights", 0, -100, 100),
      rng("sh", "Tiefen", "Shadows", 0, -100, 100),
      rng("wh", "Weiß", "Whites", 0, -100, 100),
      rng("bl", "Schwarz", "Blacks", 0, -100, 100),
      rng("cla", "Klarheit", "Clarity", 0, -100, 100),
      rng("str", "Struktur", "Texture", 0, -100, 100),
      rng("tmp", "Temperatur", "Temperature", 0, -100, 100),
      rng("tint", "Tönung", "Tint", 0, -100, 100),
      rng("hue", "Farbton (alle Farben)", "Hue (all colours)", 0, -180, 180, 1, "°"),
      rng("sat", "Sättigung", "Saturation", 0, -100, 100),
      rng("vib", "Dynamik", "Vibrance", 0, -100, 100),
      { k: "hsl", type: "hsl", label: { de: "HSL je Farbe", en: "HSL per colour" }, def: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
    ],
    render: function (c) {
      var p = c.p, s = c.state;
      var bw = Math.max(8, Math.round(c.w / 24)), bh = Math.max(8, Math.round(c.h / 24)), mw = Math.max(16, Math.round(c.w / 4)), mh = Math.max(16, Math.round(c.h / 4));
      var mid = c.util.small(s, "mid", c.src, mw, mh), big = c.util.small(s, "big", mid, bw, bh);
      var ok = c.util.shade(c, "grade", FRAG, {
        u_exp: p.exp, u_con: p.con / 100, u_hi: p.hi / 100, u_sh: p.sh / 100, u_wh: p.wh / 100, u_bl: p.bl / 100,
        u_cla: p.cla / 100, u_str: p.str / 100, u_tmp: p.tmp / 100, u_tint: p.tint / 100, u_hue: p.hue, u_sat: p.sat / 100, u_vib: p.vib / 100,
        "u_hsl[0]": Array.isArray(p.hsl) && p.hsl.length === 24 ? p.hsl : new Array(24).fill(0)
      }, { u_big: big, u_mid: mid });
      if (!ok) c.util.copy(c.src, c.dst);
    }
  });
})();
