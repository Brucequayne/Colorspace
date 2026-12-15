// ===== procedural.js · prozedurale Materialien (seit v0.15) =====
// Ziegel nach dem Vorbild von Blenders „Brick Texture“-Knoten (gleiche Formel wie in Cycles):
//   Reihen der Höhe h, Steine der Breite w, jede offF-te Reihe um offset·w versetzt, jede sqF-te Reihe mit Breite w·squash,
//   Fuge dort, wo der Abstand zum Steinrand kleiner als mortar ist (mit weichem Übergang smooth), Farbe = mix(c1, c2, Zufall + bias).
// Dieselbe Formel läuft 1. als Shader in der Ansicht, 2. in JavaScript für 3D-Ziegel und das eingebackene Bild im GLB,
// 3. als Blender-Skript, das im importierten Modell wieder einen echten Brick-Texture-Knoten anlegt.
// Koordinaten: x = entlang der Wand, y = Höhe, beides in Metern.

const imod = (a, b) => ((a % b) + b) % b;
function noise(n) {
  n = (n + 1013) & 0x7fffffff;
  n = ((n >> 13) ^ n) >>> 0;
  const nn = (Math.imul(n, (Math.imul(Math.imul(n, n), 60493) + 19990303) | 0) + 1376312589) & 0x7fffffff;
  return 0.5 * nn / 1073741824;
}
/* Reihe k: tatsächliche Steinbreite und Versatz */
export function brickRow(P, k) {
  let w = P.w, off = 0;
  if (P.offF > 0 && P.sqF > 0) { w *= imod(k, P.sqF) ? 1 : P.sq; off = imod(k, P.offF) ? 0 : w * P.off; }
  return { w: w, off: off };
}
/* → [Farbanteil 0..1, Fuge 0..1]; wrapN: Steinnummern periodisch machen (für das eingebackene Bild) */
export function brick(x, y, P, wrapN, wrapR) {
  const row = Math.floor(y / P.h), R = brickRow(P, row);
  const bn = Math.floor((x + R.off) / R.w), lx = (x + R.off) - R.w * bn, ly = y - P.h * row;
  const rn = wrapR ? imod(row, wrapR) : row, bnn = wrapN ? imod(bn, wrapN) : bn;
  const tint = Math.min(1, Math.max(0, noise(((rn << 16) + (bnn & 0xFFFF)) | 0) + P.bias));
  let md = Math.min(Math.min(lx, ly), Math.min(R.w - lx, P.h - ly)), mortar;
  if (md >= P.mortar) mortar = 0;
  else if (P.smooth === 0) mortar = 1;
  else { md = 1 - md / P.mortar; if (md < P.smooth) { const t = md / P.smooth; mortar = t * t * (3 - 2 * t); } else mortar = 1; }
  return [tint, mortar];
}
/* Kachelgröße fürs eingebackene Bild: ganze Steine in X, ganze Wiederholung der Reihen in Y */
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export function brickTile(P) {
  const per = P.offF > 0 && P.sqF > 0 ? (P.offF * P.sqF) / gcd(P.offF, P.sqF) : 1, rows = per * Math.max(1, Math.ceil(12 / per));
  return { tw: P.w * 10, th: P.h * rows, nx: 10, rows: rows };
}
const lin2s = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export function bakeBrick(P, px) {
  const T = brickTile(P), W = Math.max(64, px), H = Math.max(16, Math.round(px * T.th / T.tw));
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const b = brick((i + 0.5) / W * T.tw, (j + 0.5) / H * T.th, P, T.nx, T.rows), o = (j * W + i) * 4;
    for (let c = 0; c < 3; c++) { const v = (P.c1[c] + (P.c2[c] - P.c1[c]) * b[0]), m = v + (P.cm[c] - v) * b[1]; d[o + c] = Math.round(Math.min(1, lin2s(m)) * 255); }
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: cv, tw: T.tw, th: T.th };
}

/* ---------- Shader für die Ansicht (three.js MeshStandardMaterial, WebGL2) ---------- */
const GLSL = `
uniform vec2 bTile; uniform vec3 bC1; uniform vec3 bC2; uniform vec3 bCM;
uniform float bW; uniform float bH; uniform float bMS; uniform float bSm; uniform float bBias; uniform float bOff; uniform float bOffF; uniform float bSq; uniform float bSqF; uniform float bBump;
float bNoise(uint n) { n = (n + 1013u) & 0x7fffffffu; n = (n >> 13u) ^ n; uint nn = (n * (n * n * 60493u + 19990303u) + 1376312589u) & 0x7fffffffu; return 0.5 * float(nn) / 1073741824.0; }
int bMod(int a, int b) { int m = a - b * (a / b); return m < 0 ? m + b : m; }
vec2 brickFn(vec2 p) {
  float w = bW; int row = int(floor(p.y / bH)); float off = 0.0; int of = int(bOffF + 0.5), sf = int(bSqF + 0.5);
  if (of > 0 && sf > 0) { w *= (bMod(row, sf) != 0) ? 1.0 : bSq; off = (bMod(row, of) != 0) ? 0.0 : w * bOff; }
  int bn = int(floor((p.x + off) / w)); float x = (p.x + off) - w * float(bn); float y = p.y - bH * float(row);
  float tint = clamp(bNoise(uint((row << 16) + (bn & 0xFFFF))) + bBias, 0.0, 1.0);
  float md = min(min(x, y), min(w - x, bH - y)); float mortar;
  if (md >= bMS) mortar = 0.0; else if (bSm == 0.0) mortar = 1.0; else { md = 1.0 - md / bMS; mortar = (md < bSm) ? smoothstep(0.0, bSm, md) : 1.0; }
  return vec2(tint, mortar);
}
`;
export function applyBrickShader(mat, P) {
  mat.defines = Object.assign(mat.defines || {}, { USE_UV: "" });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { bTile: { value: P.tile }, bC1: { value: P.c1 }, bC2: { value: P.c2 }, bCM: { value: P.cm }, bW: { value: P.w }, bH: { value: P.h }, bMS: { value: P.mortar }, bSm: { value: P.smooth },
      bBias: { value: P.bias }, bOff: { value: P.off }, bOffF: { value: P.offF }, bSq: { value: P.sq }, bSqF: { value: P.sqF }, bBump: { value: P.bump } });
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", GLSL + "\nvoid main() {")
      .replace("#include <map_fragment>", "#include <map_fragment>\n  vec2 bR = brickFn(vUv * bTile); vec3 bCol = mix(mix(bC1, bC2, bR.x), bCM, bR.y); diffuseColor.rgb *= bCol; float bHeight = 1.0 - bR.y;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n  if (bBump > 0.0) { vec2 dH = vec2(dFdx(bHeight), dFdy(bHeight)) * bBump * 0.02; vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition); vec3 r1 = cross(sY, normal), r2 = cross(normal, sX); float det = dot(sX, r1) * faceDirection; vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2); normal = normalize(abs(det) * normal - grad); }");
  };
  mat.customProgramCacheKey = () => "brick";
}

/* ---------- Blender-Skript: legt für jedes Ziegel-Material einen echten Brick-Texture-Knoten an ---------- */
const f = (v) => (Math.round(v * 1e5) / 1e5).toString();
export function blenderScript(list, title) {
  const mats = list.map((m) => `    {"name": ${JSON.stringify(m.name)}, "tw": ${f(m.P.tile[0])}, "th": ${f(m.P.tile[1])}, "c1": (${m.P.c1.map(f).join(", ")}, 1.0), "c2": (${m.P.c2.map(f).join(", ")}, 1.0), "cm": (${m.P.cm.map(f).join(", ")}, 1.0),
     "w": ${f(m.P.w)}, "h": ${f(m.P.h)}, "mortar": ${f(m.P.mortar)}, "smooth": ${f(m.P.smooth)}, "bias": ${f(m.P.bias)}, "off": ${f(m.P.off)}, "offF": ${Math.round(m.P.offF)}, "sq": ${f(m.P.sq)}, "sqF": ${Math.round(m.P.sqF)}, "bump": ${f(m.P.bump)}}`).join(",\n");
  return `# Color Space Asset Creator – prozedurales Ziegel-Material für Blender (${title})
# So geht's: 1. In Blender die GLB-Datei importieren (Datei > Importieren > glTF 2.0).
#            2. Arbeitsbereich „Scripting“ öffnen, diese Datei laden (Text > Öffnen) und auf „Skript ausführen“ klicken.
# Das Skript ersetzt in den Ziegel-Materialien das eingebackene Bild durch einen echten „Brick Texture“-Knoten mit deinen Werten.
# Danach kannst du Größe, Farben, Versatz usw. direkt im Shader-Editor weiter ändern.
import bpy

MATS = [
${mats}
]

def match(mat, name):
    return mat.name == name or mat.name.startswith(name + ".")

done = 0
for cfg in MATS:
    for mat in bpy.data.materials:
        if not match(mat, cfg["name"]):
            continue
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        x, y = bsdf.location.x - 900, bsdf.location.y
        tc = nt.nodes.new("ShaderNodeTexCoord"); tc.location = (x, y)
        mp = nt.nodes.new("ShaderNodeMapping"); mp.location = (x + 200, y)
        # glTF-UV (Kachel 0..1, V gespiegelt) wieder in Meter umrechnen
        mp.inputs["Scale"].default_value = (cfg["tw"], -cfg["th"], 1.0)
        mp.inputs["Location"].default_value = (0.0, cfg["th"], 0.0)
        br = nt.nodes.new("ShaderNodeTexBrick"); br.location = (x + 420, y)
        br.offset = cfg["off"]; br.offset_frequency = cfg["offF"]; br.squash = cfg["sq"]; br.squash_frequency = cfg["sqF"]
        br.inputs["Color1"].default_value = cfg["c1"]; br.inputs["Color2"].default_value = cfg["c2"]; br.inputs["Mortar"].default_value = cfg["cm"]
        br.inputs["Scale"].default_value = 1.0; br.inputs["Mortar Size"].default_value = cfg["mortar"]; br.inputs["Mortar Smooth"].default_value = cfg["smooth"]
        br.inputs["Bias"].default_value = cfg["bias"]; br.inputs["Brick Width"].default_value = cfg["w"]; br.inputs["Row Height"].default_value = cfg["h"]
        bump = nt.nodes.new("ShaderNodeBump"); bump.location = (x + 650, y - 250); bump.invert = True
        bump.inputs["Strength"].default_value = min(1.0, 0.25 * cfg["bump"]); bump.inputs["Distance"].default_value = 0.01
        nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], br.inputs["Vector"])
        nt.links.new(br.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(br.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        done += 1

print("Color Space: %d Ziegel-Material(e) umgestellt" % done)
`;
}
