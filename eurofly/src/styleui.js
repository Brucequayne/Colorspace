// ===== styleui.js · Style Editor (seit v0.26) =====
// Aufruf aus dem Replay-Editor. Alle Regler wirken sofort (Vorschau). Oben wählt man den Layer (Basis oder Layer 1–3):
// Farbe, Dunst, Schärfe und die Stärke jedes Art-Styles gelten für den gewählten Layer, alles andere global.
// Export/Import als JSON (Noah schickt die Datei, sie wird als Standard eingebaut), eigene Vorlagen im Browser.
import { PR, clamp, el, esc, store } from "ef/core.js";
import { styleNeu, styleNorm, zufall, vorlagen, FILME, ART_IDS, LAYER_DEF, LAYER_MAX, STYLE_PRESETS_KEY } from "ef/style.js";

const T = (x) => (PR.lang === "en" ? x[1] : x[0]);
const ART_N = {
  pixel: ["Pixelated", "Pixelated"], poster: ["Farbreduktion (Posterize)", "Posterize"], dither: ["Dithering", "Dithering"], palette: ["Eigene Farbpalette", "Custom palette"],
  oil: ["Ölgemälde", "Oil painting"], paint: ["Painted (Pinselstriche)", "Painted (brush strokes)"], water: ["Aquarell", "Watercolour"], comic: ["Comic", "Comic"],
  outline: ["Umrisse (Outlines)", "Outlines"], hatch: ["Kreuzschraffur (Tinte)", "Cross-hatching (ink)"], charcoal: ["Kohle & Kreide", "Charcoal & chalk"], woodcut: ["Holz- / Linolschnitt", "Woodcut / linocut"],
  halftone: ["Halbton-Druck CMYK", "Halftone print CMYK"], point: ["Pointillismus", "Pointillism"], ascii: ["ASCII-Art", "ASCII art"], mosaic: ["Mosaik / Glasfenster", "Mosaic / stained glass"],
  paper: ["Papier & Leinwand", "Paper & canvas"], neon: ["Neon / Tron", "Neon / Tron"], blueprint: ["Blaupause", "Blueprint"]
};
const ART_P = {
  pixel: [["r", "size", ["Pixelgröße", "Pixel size"], 1, 32, 1, " px"]],
  poster: [["r", "levels", ["Stufen", "Levels"], 2, 16, 1, ""], ["r", "gamma", ["Gamma", "Gamma"], 30, 250, 1, " %"]],
  dither: [["s", "mode", ["Raster", "Pattern"], [["bayer4", "Bayer 4×4"], ["bayer8", "Bayer 8×8"], ["1bit", "1-Bit"]]], ["r", "scale", ["Rastergröße", "Pattern scale"], 1, 8, 1, " px"], ["r", "levels", ["Farbstufen", "Colour levels"], 2, 8, 1, ""], ["b", "mono", ["Zweifarbig (Tinte/Papier)", "Two colours (ink/paper)"]], ["c", "ink", ["Tinte", "Ink"]], ["c", "paper", ["Papier", "Paper"]]],
  palette: [["pal"], ["r", "dither", ["Dithering", "Dithering"], 0, 100, 1, " %"]],
  oil: [["r", "radius", ["Pinselgröße", "Brush size"], 1, 12, 0.5, " px"], ["r", "sharp", ["Härte der Kanten", "Edge hardness"], 0, 100, 1, " %"]],
  paint: [["r", "size", ["Pinselbreite", "Brush width"], 2, 24, 1, " px"], ["r", "len", ["Strichlänge", "Stroke length"], 0, 100, 1, " %"], ["r", "flow", ["Striche folgen den Formen", "Strokes follow shapes"], 0, 100, 1, " %"], ["r", "angle", ["Grundrichtung", "Base direction"], 0, 180, 1, "°"], ["r", "tex", ["Borsten-Textur", "Bristle texture"], 0, 100, 1, " %"]],
  water: [["r", "bleed", ["Ausbluten", "Bleed"], 0, 100, 1, " %"], ["r", "edge", ["Dunkle Ränder", "Dark edges"], 0, 100, 1, " %"], ["r", "pigment", ["Pigment-Körnung", "Pigment granulation"], 0, 100, 1, " %"], ["r", "paper", ["Papier", "Paper"], 0, 100, 1, " %"], ["r", "wash", ["Verwaschen", "Wash"], 0, 100, 1, " %"]],
  comic: [["r", "levels", ["Farbstufen", "Colour steps"], 2, 8, 1, ""], ["r", "dots", ["Raster-Punkte in Schatten", "Halftone dots in shadows"], 0, 100, 1, " %"], ["r", "dotSize", ["Punktgröße", "Dot size"], 3, 16, 0.5, " px"], ["r", "line", ["Konturen", "Ink lines"], 0, 100, 1, " %"], ["r", "thick", ["Linienstärke", "Line width"], 0.5, 4, 0.1, " px"], ["c", "ink", ["Tinte", "Ink"]]],
  outline: [["r", "thick", ["Dicke", "Thickness"], 0.5, 5, 0.1, " px"], ["c", "col", ["Farbe", "Colour"]], ["r", "depth", ["Empfindlichkeit Tiefe", "Depth sensitivity"], 0, 100, 1, " %"], ["r", "normal", ["Empfindlichkeit Kanten/Knicke", "Crease sensitivity"], 0, 100, 1, " %"], ["r", "lum", ["Helligkeits-Kanten", "Brightness edges"], 0, 100, 1, " %"], ["r", "fadeA", ["Ausblenden ab", "Fade from"], 0, 30000, 50, " m"], ["r", "fadeB", ["Weg bei", "Gone at"], 0, 40000, 50, " m"]],
  hatch: [["r", "spacing", ["Linienabstand", "Line spacing"], 2, 16, 0.5, " px"], ["r", "angle", ["Winkel", "Angle"], 0, 180, 1, "°"], ["r", "color", ["Farbe behalten", "Keep colour"], 0, 100, 1, " %"], ["c", "ink", ["Tinte", "Ink"]], ["c", "paper", ["Papier", "Paper"]]],
  charcoal: [["s", "mode", ["Art", "Kind"], [["kohle", ["Kohle auf hellem Papier", "Charcoal on light paper"]], ["kreide", ["Kreide auf dunkler Tafel", "Chalk on dark board"]]]], ["r", "grain", ["Papierkorn", "Paper grain"], 0, 100, 1, " %"], ["r", "smudge", ["Verwischen", "Smudge"], 0, 100, 1, " %"], ["c", "paper", ["Papier / Tafel", "Paper / board"]]],
  woodcut: [["r", "lines", ["Linienabstand", "Line spacing"], 3, 16, 0.5, " px"], ["r", "thresh", ["Schwelle", "Threshold"], 0, 100, 1, " %"], ["r", "grain", ["Holzmaserung", "Wood grain"], 0, 100, 1, " %"], ["c", "ink", ["Farbe", "Ink"]], ["c", "paper", ["Papier", "Paper"]]],
  halftone: [["r", "size", ["Rasterweite", "Screen size"], 3, 20, 0.5, " px"], ["r", "angle", ["Rasterwinkel", "Screen angle"], 0, 90, 1, "°"], ["c", "paper", ["Papier", "Paper"]]],
  point: [["r", "size", ["Punktgröße", "Dot size"], 3, 20, 0.5, " px"], ["r", "jitter", ["Unordnung", "Jitter"], 0, 100, 1, " %"], ["r", "sat", ["Farbkraft", "Saturation boost"], 0, 100, 1, " %"], ["c", "paper", ["Leinwand", "Canvas"]]],
  ascii: [["r", "size", ["Zeichengröße", "Character size"], 5, 24, 1, " px"], ["r", "color", ["Bildfarben", "Image colours"], 0, 100, 1, " %"], ["c", "fg", ["Zeichen", "Characters"]], ["c", "bg", ["Hintergrund", "Background"]]],
  mosaic: [["r", "size", ["Steingröße", "Tile size"], 6, 80, 1, " px"], ["r", "lead", ["Fugen", "Grout"], 0, 100, 1, " %"], ["r", "glow", ["Glas-Leuchten", "Glass glow"], 0, 100, 1, " %"], ["c", "leadCol", ["Fugenfarbe", "Grout colour"]]],
  paper: [["s", "type", ["Struktur", "Texture"], [["papier", ["Papier", "Paper"]], ["leinwand", ["Leinwand", "Canvas"]]]], ["r", "str", ["Stärke", "Strength"], 0, 100, 1, " %"], ["r", "scale", ["Größe", "Scale"], 30, 300, 1, " %"]],
  neon: [["c", "col", ["Leuchtfarbe", "Glow colour"]], ["r", "glow", ["Glühen", "Glow"], 0, 100, 1, " %"], ["r", "dark", ["Bild abdunkeln", "Darken image"], 0, 100, 1, " %"], ["r", "hue", ["Farbe aus dem Bild", "Colour from image"], 0, 100, 1, " %"]],
  blueprint: [["r", "grid", ["Raster", "Grid"], 10, 120, 1, " px"], ["r", "edge", ["Linien", "Lines"], 0, 100, 1, " %"], ["c", "bg", ["Papier", "Paper"]], ["c", "line", ["Linien", "Lines"]]]
};
const PALS = { gameboy: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"], pico8: ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8", "#ff004d", "#ffa300", "#ffec27", "#00e436", "#29adff", "#83769c", "#ff77a8", "#ffccaa"], cga: ["#000000", "#55ffff", "#ff55ff", "#ffffff"], sepia: ["#2b1d0e", "#6b4a2b", "#b08a5a", "#efe0c0"], pastell: ["#2e2a4f", "#5d6ab8", "#9fc6e8", "#f6d6e8", "#f9e7b0", "#b8e0c2"] };
const HSLN = [["Rot", "Red"], ["Orange", "Orange"], ["Gelb", "Yellow"], ["Grün", "Green"], ["Cyan", "Cyan"], ["Blau", "Blue"], ["Lila", "Purple"], ["Magenta", "Magenta"]];
const p100 = (k, l, a, b) => ["r", k, l, a == null ? -100 : a, b == null ? 100 : b, 1, " %"];

const TABS = [["pre", ["Licht & Szene", "Light & scene"]], ["farbe", ["Farbe", "Colour"]], ["kamera", ["Kamera", "Camera"]], ["retro", ["Retro", "Retro"]], ["art", ["Art-Styles", "Art styles"]], ["layer", ["Layer", "Layers"]], ["vorlagen", ["Vorlagen", "Presets"]]];
const SCHEMA = {
  pre: [
    ["note", ["PRE = wirkt beim Rendern der 3D-Szene (Licht, Material, Nebel). Höhennebel und Luftperspektive sind der erste Schritt danach.", "PRE = applied while rendering the 3D scene (light, materials, fog). Height fog and aerial perspective are the first step after it."]],
    ["h", ["Toon-Licht", "Toon lighting"]], ["r", "pre.toon", ["Lichtstufen (0 = aus)", "Light steps (0 = off)"], 0, 8, 1, ""], ["r", "pre.toonSoft", ["Weichheit der Stufen", "Step softness"], 0, 100, 1, " %"],
    ["h", ["Sonne & Umgebung", "Sun & ambient"]], ["r", "pre.sunI", ["Sonnenlicht", "Sunlight"], 0, 300, 1, " %"], ["r", "pre.sunColMix", ["Sonnenfarbe mischen", "Mix sun colour"], 0, 100, 1, " %"], ["c", "pre.sunCol", ["Sonnenfarbe", "Sun colour"]],
    ["r", "pre.ambI", ["Umgebungslicht", "Ambient light"], 0, 300, 1, " %"], ["r", "pre.ambMix", ["Umgebungsfarben mischen", "Mix ambient colours"], 0, 100, 1, " %"], ["c", "pre.ambSky", ["Himmelslicht", "Sky light"]], ["c", "pre.ambGround", ["Bodenlicht", "Ground light"]],
    ["h", ["Schatten", "Shadows"]], ["r", "pre.shadowI", ["Schattenstärke", "Shadow strength"], 0, 100, 1, " %"], ["r", "pre.shadowTint", ["Schatten einfärben", "Tint shadows"], 0, 100, 1, " %"], ["c", "pre.shadowCol", ["Schattenfarbe", "Shadow colour"]],
    ["h", ["Randlicht (Rimlight)", "Rim light"]], ["r", "pre.rim", ["Stärke", "Strength"], 0, 100, 1, " %"], ["r", "pre.rimW", ["Schmalheit", "Tightness"], 1, 8, 0.1, ""], ["c", "pre.rimCol", ["Farbe", "Colour"]],
    ["h", ["Material & Geometrie", "Material & geometry"]], ["r", "pre.matSat", ["Material-Sättigung", "Material saturation"], 0, 250, 1, " %"], ["r", "pre.gloss", ["Glanz (− matt, + glänzend)", "Gloss (− matte, + shiny)"], -100, 100, 1, " %"],
    ["b", "pre.flat", ["Flat-Shading erzwingen", "Force flat shading"]], ["r", "pre.wob", ["Geometrie-Wackeln (handgezeichnet)", "Geometry wobble (hand-drawn)"], 0, 100, 1, " %"], ["r", "pre.wobFps", ["Wackel-Tempo", "Wobble rate"], 1, 30, 1, " /s"],
    ["h", ["Gras", "Grass"]], ["r", "pre.grasW", ["Gras-Distanz: so weit wachsen Halme um die Kamera", "Grass distance: blades grow this far around the camera"], 50, 4000, 50, " m"], ["r", "pre.bueW", ["Büschel-Distanz: einfache Grasbüschel dahinter, danach nur gemaltes Muster", "Tuft distance: simple tufts behind them, then only a painted pattern"], 100, 2800, 50, " m"],
    ["note", ["Gilt im Flug (nicht im Map-Editor) und bei Vegetationsdichte „Hoch“; „Mittel“ zeigt die halbe, „Niedrig“ ein Viertel der Gras-Distanz. Große Werte kosten Leistung. Mit steigender Flughöhe rückt das Gras zusammen, bei größerer Distanz erst weiter oben.", "Applies in flight (not in the map editor) and with vegetation density “High”; “Medium” shows half, “Low” a quarter of the grass distance. Large values cost performance. As you climb, the grass draws in; with a larger distance this happens higher up."]],
    ["h", ["Nebel", "Fog"]], ["r", "pre.fogDens", ["Dichte", "Density"], 5, 400, 1, " %"], ["r", "pre.fogStart", ["Beginn", "Start"], 0, 300, 1, " %"], ["r", "pre.fogColMix", ["Nebelfarbe mischen", "Mix fog colour"], 0, 100, 1, " %"], ["c", "pre.fogCol", ["Nebelfarbe", "Fog colour"]],
    ["h", ["Höhennebel", "Height fog"]], ["r", "pre.hfog", ["Dichte", "Density"], 0, 100, 1, " %"], ["r", "pre.hfogH", ["Nebelobergrenze", "Fog top"], -200, 3000, 10, " m"], ["r", "pre.hfogFall", ["Abfall nach oben", "Falloff"], 5, 1000, 5, " m"], ["c", "pre.hfogCol", ["Farbe", "Colour"]],
    ["h", ["Höhennebel · Noise-Muster", "Height fog · noise pattern"]],
    ["r", "pre.hfogN", ["Dichte-Variation (0 = überall gleich)", "Density variation (0 = uniform)"], 0, 100, 1, " %"], ["r", "pre.hfogCov", ["Abdeckung (wie viel Fläche Nebel hat)", "Coverage (how much area has fog)"], 0, 100, 1, " %"], ["r", "pre.hfogSoft", ["Weiche Ränder", "Soft edges"], 0, 100, 1, " %"],
    ["r", "pre.hfogWave", ["Wellen der Nebeloberfläche (± Höhe)", "Waves of the fog surface (± height)"], 0, 1500, 10, " m"],
    ["r", "pre.hfogSize", ["Muster-Größe", "Pattern size"], 100, 40000, 100, " m"], ["r", "pre.hfogStr", ["Streckung in Zugrichtung", "Stretch along the drift"], 25, 600, 5, " %"], ["r", "pre.hfogDir", ["Zugrichtung (0 = wie Wind 0°)", "Drift direction (0 = like wind 0°)"], 0, 360, 1, " °"],
    ["r", "pre.hfogOct", ["Detail (Schichten)", "Detail (octaves)"], 1, 4, 1, ""], ["r", "pre.hfogSpd", ["Zug-Geschwindigkeit", "Drift speed"], 0, 300, 1, " m/s"], ["r", "pre.hfogEvo", ["Wandel (Muster verändert sich)", "Evolution (pattern changes)"], 0, 100, 1, " %"], ["r", "pre.hfogSeed", ["Startwert (anderes Muster)", "Seed (different pattern)"], 0, 999, 1, ""],
    ["h", ["Wolken", "Clouds"]], ["r", "pre.cQual", ["Wolkenlicht-Qualität (0 = aus, 1 = mittel, 2 = hoch)", "Cloud light quality (0 = off, 1 = medium, 2 = high)"], 0, 2, 1, ""], ["cloud", 1], ["cloud", 2],
    ["h", ["Luftperspektive", "Aerial perspective"]], ["r", "pre.aerial", ["Stärke", "Strength"], 0, 100, 1, " %"], ["r", "pre.aerialDist", ["Halbe Wirkung bei", "Half effect at"], 300, 40000, 100, " m"], ["c", "pre.aerialCol", ["Farbe der Ferne", "Distance colour"]],
    ["h", ["Himmel & Sonne", "Sky & sun"]], ["b", "pre.skyOn", ["Himmelsfarben überschreiben", "Override sky colours"]], ["c", "pre.skyZen", ["Zenit", "Zenith"]], ["c", "pre.skyHor", ["Horizont", "Horizon"]],
    ["r", "pre.sunSize", ["Sonnengröße", "Sun size"], 0, 400, 1, " %"], ["r", "pre.sunGlow", ["Sonnen-Glow", "Sun glow"], 0, 300, 1, " %"]
  ],
  farbe: [
    ["layernote"],
    ["h", ["Tonemapping (global)", "Tone mapping (global)"]], ["s", "grade.tm", ["Kurve", "Curve"], [["keine", ["Keine (wie bisher)", "None (as before)"]], ["aces", "ACES"], ["filmic", "Filmic"], ["agx", "AgX"], ["reinhard", "Reinhard"]]],
    ["films"],
    ["h", ["Grundlagen", "Basics"]], ["r", "L.exp", ["Belichtung", "Exposure"], -3, 3, 0.05, " EV"], p100("L.con", ["Kontrast", "Contrast"]), p100("L.hi", ["Lichter", "Highlights"]), p100("L.sh", ["Tiefen", "Shadows"]), p100("L.wh", ["Weiß", "Whites"]), p100("L.bl", ["Schwarz", "Blacks"]),
    p100("L.tmp", ["Temperatur", "Temperature"]), p100("L.tint", ["Tönung", "Tint"]), ["r", "L.hue", ["Farbton", "Hue"], -180, 180, 1, "°"], p100("L.sat", ["Sättigung", "Saturation"]), p100("L.vib", ["Dynamik", "Vibrance"]),
    ["h", ["Schärfe & Dunst", "Sharpness & haze"]], p100("L.sharp", ["Schärfe (− weich)", "Sharpness (− soft)"]), ["r", "L.haze", ["Dunst", "Haze"], 0, 100, 1, " %"], ["c", "L.hazeCol", ["Dunstfarbe", "Haze colour"]],
    ["h", ["HSL je Farbe", "HSL per colour"]], ["hsl"],
    ["h", ["Split-Toning", "Split toning"]], ["r", "L.split", ["Stärke", "Strength"], 0, 100, 1, " %"], p100("L.splitB", ["Balance", "Balance"]), ["c", "L.splitT", ["Schatten", "Shadows"]], ["c", "L.splitL", ["Lichter", "Highlights"]],
    ["h", ["Farbräder (Lift / Gamma / Gain)", "Colour wheels (lift / gamma / gain)"]], ["c", "L.liftCol", ["Lift-Farbe", "Lift colour"]], p100("L.lift", ["Lift (Tiefen)", "Lift (shadows)"]), ["c", "L.gamCol", ["Gamma-Farbe", "Gamma colour"]], p100("L.gam", ["Gamma (Mitten)", "Gamma (mids)"]), ["c", "L.gainCol", ["Gain-Farbe", "Gain colour"]], p100("L.gain", ["Gain (Lichter)", "Gain (highlights)"]),
    ["h", ["Gradationskurven", "Curves"]], ["curves"],
    ["h", ["Schwarz-Weiß, Sepia, Duotone", "B&W, sepia, duotone"]], ["r", "L.bw", ["Schwarz-Weiß", "Black & white"], 0, 100, 1, " %"], ["s", "L.bwF", ["Farbfilter", "Colour filter"], [["neutral", ["Ohne", "None"]], ["rot", ["Rot", "Red"]], ["orange", ["Orange", "Orange"]], ["gelb", ["Gelb", "Yellow"]], ["gruen", ["Grün", "Green"]], ["blau", ["Blau", "Blue"]]]],
    ["r", "L.sepia", ["Sepia", "Sepia"], 0, 100, 1, " %"], ["r", "L.duo", ["Duotone / Tritone", "Duotone / tritone"], 0, 100, 1, " %"], ["s", "L.duoMode", ["Farben", "Colours"], [[2, ["2 Farben", "2 colours"]], [3, ["3 Farben", "3 colours"]]]], ["c", "L.duoA", ["Dunkel", "Dark"]], ["c", "L.duoC", ["Mitte (nur Tritone)", "Mid (tritone only)"]], ["c", "L.duoB", ["Hell", "Light"]]
  ],
  kamera: [
    ["h", ["Schärfentiefe", "Depth of field"]], ["b", "cam.dof", ["An", "On"]], ["b", "cam.dofAuto", ["Fokus auf das Flugzeug", "Focus on the aircraft"]], ["r", "cam.dofFocus", ["Fokus-Abstand (ohne Auto)", "Focus distance (manual)"], 1, 5000, 1, " m"], ["r", "cam.dofF", ["Blende f/", "Aperture f/"], 0.7, 22, 0.1, ""], ["r", "cam.dofMM", ["Brennweite (Unschärfe)", "Focal length (blur)"], 10, 600, 1, " mm"],
    ["s", "cam.bokeh", ["Bokeh-Form", "Bokeh shape"], [["rund", ["Rund", "Round"]], ["sechseck", ["Sechseckig", "Hexagonal"]], ["anamorph", ["Anamorph (oval)", "Anamorphic (oval)"]]]],
    ["h", ["Tilt-Shift (Miniatur)", "Tilt-shift (miniature)"]], ["r", "cam.tilt", ["Stärke", "Strength"], 0, 100, 1, " %"], ["r", "cam.tiltPos", ["Lage des scharfen Bands", "Sharp band position"], 0, 100, 1, " %"], ["r", "cam.tiltW", ["Breite", "Width"], 0, 100, 1, " %"], ["r", "cam.tiltAng", ["Winkel", "Angle"], -90, 90, 1, "°"], ["r", "cam.tiltSat", ["Farben verstärken", "Boost colours"], 0, 100, 1, " %"],
    ["h", ["Bewegung & Linse", "Motion & lens"]], ["r", "cam.mb", ["Bewegungsunschärfe", "Motion blur"], 0, 100, 1, " %"], ["r", "cam.ca", ["Chromatische Aberration", "Chromatic aberration"], 0, 100, 1, " %"], ["r", "cam.dist", ["Verzerrung (− Kissen, + Tonne)", "Distortion (− pincushion, + barrel)"], -100, 100, 1, " %"], ["r", "cam.fish", ["Fisheye", "Fisheye"], 0, 100, 1, " %"],
    ["r", "cam.fov", ["Sichtfeld (0 = Spiel)", "Field of view (0 = game)"], 0, 120, 1, "°"], ["r", "cam.dutch", ["Kamera-Neigung (Dutch Angle)", "Camera roll (Dutch angle)"], -45, 45, 0.5, "°"], ["r", "cam.shake", ["Handkamera-Wackeln", "Handheld shake"], 0, 100, 1, " %"], ["r", "cam.shakeF", ["Wackel-Tempo", "Shake rate"], 0, 100, 1, " %"],
    ["h", ["Licht in der Linse", "Light in the lens"]], ["r", "cam.bloom", ["Bloom", "Bloom"], 0, 100, 1, " %"], ["r", "cam.bloomTh", ["Bloom-Schwelle", "Bloom threshold"], 0, 100, 1, " %"], ["r", "cam.bloomR", ["Bloom-Größe", "Bloom size"], 0, 100, 1, " %"],
    ["r", "cam.hal", ["Halation (Film-Glow)", "Halation (film glow)"], 0, 100, 1, " %"], ["r", "cam.halTh", ["Halation-Schwelle", "Halation threshold"], 0, 100, 1, " %"], ["c", "cam.halCol", ["Halation-Farbe", "Halation colour"]],
    ["r", "cam.flare", ["Lens Flares", "Lens flares"], 0, 300, 1, " %"], ["r", "cam.streak", ["Anamorphe Streifen", "Anamorphic streaks"], 0, 100, 1, " %"], ["r", "cam.streakLen", ["Streifen-Länge", "Streak length"], 0, 100, 1, " %"], ["c", "cam.streakCol", ["Streifen-Farbe", "Streak colour"]],
    ["r", "cam.diff", ["Diffusion / Pro-Mist", "Diffusion / Pro-Mist"], 0, 100, 1, " %"], ["r", "cam.diffR", ["Diffusions-Größe", "Diffusion size"], 0, 100, 1, " %"],
    ["r", "cam.vig", ["Vignette", "Vignette"], 0, 100, 1, " %"], ["r", "cam.vigW", ["Vignette weich", "Vignette softness"], 0, 100, 1, " %"], ["c", "cam.vigCol", ["Vignetten-Farbe", "Vignette colour"]],
    ["h", ["Film", "Film"]], ["r", "cam.grain", ["Filmkorn", "Film grain"], 0, 100, 1, " %"], ["r", "cam.grainSize", ["Korngröße", "Grain size"], 0.5, 4, 0.1, ""], ["r", "cam.grainCol", ["Farbiges Korn", "Colour grain"], 0, 100, 1, " %"],
    ["r", "cam.dust", ["Staub & Kratzer", "Dust & scratches"], 0, 100, 1, " %"], ["r", "cam.weave", ["Gate Weave (Bildwackeln)", "Gate weave"], 0, 100, 1, " %"], ["r", "cam.flicker", ["Helligkeits-Flackern", "Flicker"], 0, 100, 1, " %"]
  ],
  retro: [
    ["h", ["VHS", "VHS"]], ["r", "retro.vhs", ["Stärke", "Strength"], 0, 100, 1, " %"], ["r", "retro.vhsShift", ["Farbverschiebung", "Colour shift"], 0, 100, 1, " %"], ["r", "retro.vhsNoise", ["Rauschen", "Noise"], 0, 100, 1, " %"], ["r", "retro.vhsTrack", ["Bandfehler", "Tracking errors"], 0, 100, 1, " %"],
    ["h", ["CRT-Monitor", "CRT monitor"]], ["r", "retro.crt", ["Stärke", "Strength"], 0, 100, 1, " %"], ["r", "retro.crtCurve", ["Wölbung", "Curvature"], 0, 100, 1, " %"], ["r", "retro.crtScan", ["Scanlines", "Scanlines"], 0, 100, 1, " %"], ["r", "retro.crtMask", ["Leuchtphosphor-Maske", "Phosphor mask"], 0, 100, 1, " %"],
    ["h", ["Störungen", "Interference"]], ["r", "retro.inter", ["Zeilensprung (Interlacing)", "Interlacing"], 0, 100, 1, " %"], ["r", "retro.glitch", ["Glitch", "Glitch"], 0, 100, 1, " %"], ["r", "retro.glitchBlock", ["Glitch-Blöcke", "Glitch blocks"], 0, 100, 1, " %"], ["r", "retro.glitchRate", ["Glitch-Tempo", "Glitch rate"], 0, 100, 1, " %"],
    ["h", ["Sicht-Modi", "Vision modes"]], ["r", "retro.night", ["Nachtsicht", "Night vision"], 0, 100, 1, " %"], ["r", "retro.thermal", ["Wärmebild", "Thermal"], 0, 100, 1, " %"], ["r", "retro.ir", ["Infrarot-Film", "Infrared film"], 0, 100, 1, " %"]
  ]
};

export class StyleEditor {
  constructor(app) { this.app = app; this.offen = false; this.tab = "farbe"; this.ly = 0; this.offenArt = {}; }
  get st() { return this.app.engine.style; }
  get S() { return this.st.S; }
  toggle(on) {
    on = on == null ? !this.offen : !!on; if (on === this.offen) return; this.offen = on; this.st.wetterAus = on;   /* v0.37: im Style-Editor zählen die Wolken des Looks, nicht das Wetter-Fenster */
    if (on) { this.st.vorschau = true; this.build(); } else { this.st.vorschau = false; this.st.speichern(); if (this.root) { this.root.remove(); this.root = null; } }
  }
  build() {
    const r = this.root = el("div", "ef-se");
    r.innerHTML = '<div class="ef-sehead"><b>🎨 ' + T(["Style Editor", "Style editor"]) + '</b><input class="ef-sename" maxlength="60" value="' + esc(this.S.name) + '"><button data-se="close" title="Esc">✕</button></div>' +
      '<div class="ef-selayers"></div><div class="ef-setabs">' + TABS.map((x) => '<button data-setab="' + x[0] + '">' + T(x[1]) + "</button>").join("") + '</div><div class="ef-sebody"></div>' +
      '<div class="ef-sefoot"><label class="ef-chk"><input type="checkbox" data-sef="spiel"' + (this.st.imSpiel ? " checked" : "") + "> " + T(["Im Spiel verwenden", "Use in game"]) + '</label>' +
      '<label class="ef-chk"><input type="checkbox" data-sef="ab"' + (this.S.ab.on ? " checked" : "") + "> " + T(["Vorher/Nachher", "Before/after"]) + '</label><input type="range" data-sef="abpos" min="5" max="95" value="' + this.S.ab.pos + '">' +
      '<div class="ef-btns"><button data-se="export">⬇ ' + T(["Export", "Export"]) + '</button><button data-se="import">⬆ ' + T(["Import", "Import"]) + '</button><button data-se="zufall">🎲 ' + T(["Zufall", "Random"]) + '</button><button data-se="reset">↺ ' + T(["Alles zurücksetzen", "Reset all"]) + '</button></div>' +
      '<input type="file" accept=".json,application/json" class="ef-sefile" hidden></div>';
    this.app.ui.appendChild(r);
    { const bar = document.querySelector(".ef-rx"); r.style.bottom = (bar ? bar.offsetHeight : 0) + "px"; }   /* über der Replay-Leiste */
    r.addEventListener("input", (e) => this.input(e));
    r.addEventListener("click", (e) => this.click(e));
    r.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.code === "Escape") { e.preventDefault(); this.toggle(false); } });
    r.querySelector(".ef-sefile").addEventListener("change", (e) => this.importDatei(e.target));
    this.render();
  }
  render() {
    const r = this.root; if (!r) return; const S = this.S;
    r.querySelector(".ef-selayers").innerHTML = '<span>' + T(["Layer bearbeiten:", "Edit layer:"]) + "</span>" + [0, 1, 2, 3].map((i) => '<button data-sely="' + i + '" aria-pressed="' + (this.ly === i) + '"' + (i > 0 && !S.L[i].on ? ' class="ef-seoff"' : "") + ">" + (i ? "L" + i : T(["Basis", "Base"])) + "</button>").join("");
    r.querySelectorAll("[data-setab]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-setab") === this.tab)));
    const body = r.querySelector(".ef-sebody"), st = body.scrollTop;
    body.innerHTML = this.tab === "art" ? this.artHtml() : this.tab === "layer" ? this.layerHtml() : this.tab === "vorlagen" ? this.vorlagenHtml() : SCHEMA[this.tab].map((it) => this.item(it)).join("");
    body.scrollTop = st;
  }
  // ---------- Werte über Pfade ("pre.toon", "L.exp" = gewählter Layer, "Lk.2.from", "art.p.pixel.size", "L.amt.pixel") ----------
  ref(path) {
    const p = path.split("."); let o = this.S, i = 0;
    if (p[0] === "L") { o = this.S.L[this.ly]; i = 1; } else if (p[0] === "Lk") { o = this.S.L[+p[1]]; i = 2; }
    for (; i < p.length - 1; i++) { if (o[p[i]] == null) o[p[i]] = {}; o = o[p[i]]; }
    return { o: o, k: p[p.length - 1] };
  }
  get(path, def) { const R = this.ref(path), v = R.o[R.k]; return v == null ? def : v; }
  set(path, v) { const R = this.ref(path); R.o[R.k] = v; }
  item(it) {
    const ty = it[0];
    if (ty === "h") return "<h4>" + T(it[1]) + "</h4>";
    if (ty === "cloud") return this.cloudHtml(it[1]);
    if (ty === "note") return '<p class="ef-dim">' + T(it[1]) + "</p>";
    if (ty === "layernote") return '<p class="ef-senote">' + (this.ly ? T(["Diese Werte gelten für Layer ", "These values apply to layer "]) + this.ly + (this.S.L[this.ly].on ? "" : T([" (noch aus – im Reiter Layer einschalten)", " (still off – switch on in the Layers tab)"])) : T(["Diese Werte gelten überall (Basis). Oben einen Layer wählen, um eine Entfernung oder Höhe anders zu gestalten.", "These values apply everywhere (base). Pick a layer above to style a distance or height differently."])) + "</p>";
    if (ty === "films") return "<h4>" + T(["Film-Emulationen (für diesen Layer)", "Film emulations (for this layer)"]) + '</h4><div class="ef-btns ef-sewrap">' + Object.keys(FILME).map((k) => '<button data-sefilm="' + k + '">' + FILME[k].n + "</button>").join("") + "</div>";
    if (ty === "hsl") return '<div class="ef-sehsl"><span></span><b>' + T(["Farbton", "Hue"]) + "</b><b>" + T(["Sättigung", "Sat."]) + "</b><b>" + T(["Helligkeit", "Light."]) + "</b>" + HSLN.map((n, i) => "<span>" + T(n) + "</span>" + [0, 1, 2].map((j) => '<input type="range" min="-100" max="100" step="1" data-sep="L.hsl.' + (i * 3 + j) + '" value="' + this.get("L.hsl." + (i * 3 + j), 0) + '" title="' + this.get("L.hsl." + (i * 3 + j), 0) + '">').join("")).join("") + "</div>";
    if (ty === "curves") return '<div class="ef-sehsl"><span></span><b>' + T(["Tiefen", "Shadows"]) + "</b><b>" + T(["Mitten", "Mids"]) + "</b><b>" + T(["Lichter", "Highlights"]) + "</b>" + [["cM", ["Alle", "All"]], ["cR", ["Rot", "Red"]], ["cG", ["Grün", "Green"]], ["cB", ["Blau", "Blue"]]].map((c) => "<span>" + T(c[1]) + "</span>" + [0, 1, 2].map((j) => '<input type="range" min="-50" max="50" step="1" data-sep="L.' + c[0] + "." + j + '" value="' + this.get("L." + c[0] + "." + j, 0) + '">').join("")).join("") + "</div>";
    if (ty === "r") { const v = this.get(it[1], 0); return '<label class="ef-row"><span>' + T(it[2]) + ' <em>' + this.fmt(v, it[5]) + (it[6] || "") + '</em></span><input type="range" data-sep="' + it[1] + '" min="' + it[3] + '" max="' + it[4] + '" step="' + it[5] + '" value="' + v + '" data-u="' + (it[6] || "") + '"></label>'; }
    if (ty === "c") return '<label class="ef-row ef-secol"><span>' + T(it[2]) + '</span><input type="color" data-sep="' + it[1] + '" value="' + esc(this.get(it[1], "#000000")) + '"></label>';
    if (ty === "b") return '<label class="ef-chk"><input type="checkbox" data-sep="' + it[1] + '"' + (this.get(it[1], false) ? " checked" : "") + "> " + T(it[2]) + "</label>";
    if (ty === "s") { const v = String(this.get(it[1], "")); return '<label class="ef-row"><span>' + T(it[2]) + '</span><select data-sep="' + it[1] + '">' + it[3].map((o) => '<option value="' + o[0] + '"' + (String(o[0]) === v ? " selected" : "") + ">" + (Array.isArray(o[1]) ? T(o[1]) : o[1]) + "</option>").join("") + "</select></label>"; }
    return "";
  }
  /* v0.32: ausklappbare Wolkenschicht (gleiches Muster wie der Höhennebel, aber als Schicht in der Höhe) */
  cloudHtml(k) {
    const p = "pre.c" + k, on = !!this.get(p + "On", false), open = !!this.offenArt["cl" + k], r = (n, de, en, lo, hi, st, u) => this.item(["r", p + n, [de, en], lo, hi, st, u]);
    let h = '<div class="ef-seart' + (on ? " ef-seon" : "") + '"><div class="ef-searthead"><button data-seopen="cl' + k + '" class="ef-seopen">' + (open ? "▾" : "▸") + " " + T(["Wolkenschicht ", "Cloud layer "]) + k + (on ? T([" · an", " · on"]) : "") + "</button></div>";
    if (open) h += '<div class="ef-seartp">' + this.item(["b", p + "On", ["Wolkenschicht an", "Cloud layer on"]]) +
      r("H", "Untergrenze (Höhe über dem Meer)", "Base (height above sea level)", 100, 12000, 50, " m") + r("T", "Dicke der Schicht", "Layer thickness", 50, 3000, 10, " m") +
      r("Dens", "Dichte (wie undurchsichtig)", "Density (how opaque)", 0, 100, 1, " %") + r("Cov", "Abdeckung (wie viel Himmel Wolken hat)", "Coverage (how much sky has clouds)", 0, 100, 1, " %") +
      r("Soft", "Weiche Ränder", "Soft edges", 0, 100, 1, " %") + r("Edge", "Weiche Ober- und Unterseite", "Soft top and bottom", 0, 100, 1, " %") + r("Struct", "Struktur (zerrissene, raue Gegenden)", "Structure (torn, rugged regions)", 0, 100, 1, " %") + r("Bulge", "Wölbung (Mitte dicker als der Rand)", "Bulge (thicker in the middle)", 0, 100, 1, " %") +
      '<h4>' + T(["Aussehen", "Look"]) + "</h4>" + this.item(["c", p + "Col", ["Farbe oben (Sonnenseite)", "Colour on top (sunny side)"]]) + this.item(["c", p + "ColB", ["Farbe unten (Schattenseite)", "Colour at the bottom (shaded side)"]]) +
      r("Shade", "Schattierung (unten dunkler)", "Shading (darker below)", 0, 100, 1, " %") + r("Silver", "Streuung zur Sonne hin (Silberrand)", "Scattering towards the sun (silver lining)", 0, 100, 1, " %") + r("Fade", "In der Ferne verblassen ab", "Fade into the distance from", 2000, 150000, 1000, " m") +
      '<h4>' + T(["Licht und Schatten (v0.33)", "Light and shadow (v0.33)"]) + "</h4>" + r("Self", "Selbstschatten (Tiefe in der Wolke)", "Self-shadowing (depth inside the cloud)", 0, 100, 1, " %") + r("Pow", "Dunkle Ränder (Powder-Effekt)", "Dark edges (powder effect)", 0, 100, 1, " %") +
      r("Amb", "Umgebungslicht (Unterseite heller)", "Ambient light (brighter underside)", 0, 100, 1, " %") + r("SunC", "Sonnenfarbe färbt die Wolke", "Sun colour tints the cloud", 0, 100, 1, " %") + r("Shd", "Wolkenschatten auf dem Boden", "Cloud shadow on the ground", 0, 100, 1, " %") +
      '<h4>' + T(["Muster", "Pattern"]) + "</h4>" + r("Size", "Muster-Größe", "Pattern size", 200, 60000, 100, " m") + r("Str", "Streckung in Zugrichtung", "Stretch along the drift", 25, 600, 5, " %") + r("Dir", "Zugrichtung", "Drift direction", 0, 360, 1, " °") +
      r("Oct", "Detail (Schichten)", "Detail (octaves)", 1, 4, 1, "") + r("Seed", "Startwert (anderes Muster)", "Seed (different pattern)", 0, 999, 1, "") +
      '<h4>' + T(["Bewegung", "Movement"]) + "</h4>" + r("Spd", "Zug-Geschwindigkeit", "Drift speed", 0, 300, 1, " m/s") + r("Evo", "Wandel (Wolken verformen sich)", "Evolution (clouds change shape)", 0, 100, 1, " %") + "</div>";
    return h + "</div>";
  }
  fmt(v, st) { v = +v; return (st < 1 ? v.toFixed(st < 0.1 ? 2 : 1) : String(Math.round(v))).replace(".", PR.lang === "en" ? "." : ","); }
  artHtml() {
    const S = this.S, ord = S.art.order;
    let h = '<p class="ef-senote">' + (this.ly ? T(["Stärken für Layer ", "Strengths for layer "]) + this.ly : T(["Stärken für die Basis (überall)", "Strengths for the base (everywhere)"])) + T([". Die Einstellungen der Styles gelten für alle Layer. Reihenfolge mit ↑ ↓: oben wirkt zuerst.", ". Style settings apply to all layers. Order with ↑ ↓: the top one applies first."]) + "</p>";
    ord.forEach((id, i) => {
      const a = +(S.L[this.ly].amt[id] || 0), open = !!this.offenArt[id];
      h += '<div class="ef-seart' + (a > 0 ? " ef-seon" : "") + '"><div class="ef-searthead"><button data-seopen="' + id + '" class="ef-seopen">' + (open ? "▾" : "▸") + " " + T(ART_N[id]) + '</button><button data-semv="' + i + '" data-d="-1"' + (i === 0 ? " disabled" : "") + '>↑</button><button data-semv="' + i + '" data-d="1"' + (i === ord.length - 1 ? " disabled" : "") + ">↓</button></div>" +
        '<label class="ef-row"><span>' + T(["Stärke", "Strength"]) + " <em>" + a + ' %</em></span><input type="range" data-sep="L.amt.' + id + '" min="0" max="100" step="1" value="' + a + '" data-u=" %"></label>';
      if (open) h += '<div class="ef-seartp">' + ART_P[id].map((it) => (it[0] === "pal" ? this.palHtml() : this.item([it[0], "art.p." + id + "." + it[1], it[2], it[3], it[4], it[5], it[6]]))).join("") + "</div>";
      h += "</div>";
    });
    return h;
  }
  palHtml() {
    const cols = this.S.art.p.palette.cols;
    return '<div class="ef-sepal">' + cols.map((c, i) => '<input type="color" data-sep="art.p.palette.cols.' + i + '" value="' + esc(c) + '">').join("") + '</div><div class="ef-btns ef-sewrap"><button data-sepal="+"' + (cols.length >= 16 ? " disabled" : "") + ">+ " + T(["Farbe", "Colour"]) + '</button><button data-sepal="-"' + (cols.length <= 2 ? " disabled" : "") + ">− " + T(["Farbe", "Colour"]) + "</button>" +
      Object.keys(PALS).map((k) => '<button data-sepalset="' + k + '">' + ({ gameboy: "Gameboy", pico8: "PICO-8", cga: "CGA", sepia: "Sepia", pastell: T(["Pastell", "Pastel"]) })[k] + "</button>").join("") + "</div>";
  }
  layerHtml() {
    let h = '<p class="ef-dim">' + T(["Jeder Layer gilt in einem Bereich (Abstand zur Kamera oder Höhe über dem Meer, von–bis) mit weichem Übergang. Spätere Layer liegen über früheren. Farbe, Dunst, Schärfe und Art-Style-Stärken stellst du ein, indem du oben den Layer wählst.", "Each layer applies in a range (distance from the camera or height above sea level, from–to) with a soft transition. Later layers sit on top of earlier ones. Pick the layer above to set its colour, haze, sharpness and art-style strengths."]) + "</p>";
    for (let i = 1; i <= 3; i++) {
      const L = this.S.L[i], hm = L.mode === "hoehe";
      h += '<div class="ef-seart' + (L.on ? " ef-seon" : "") + '"><h4>Layer ' + i + "</h4>" + this.item(["b", "Lk." + i + ".on", ["An", "On"]]) + this.item(["s", "Lk." + i + ".mode", ["Bereich nach", "Range by"], [["dist", ["Abstand zur Kamera", "Distance from camera"]], ["hoehe", ["Höhe über dem Meer", "Height above sea level"]]]]) +
        this.item(["r", "Lk." + i + ".from", ["Von", "From"], hm ? -500 : 0, hm ? 9000 : LAYER_MAX, hm ? 5 : 10, " m"]) + this.item(["r", "Lk." + i + ".to", ["Bis", "To"], hm ? -500 : 0, hm ? 9000 : LAYER_MAX, hm ? 5 : 10, " m"]) + this.item(["r", "Lk." + i + ".soft", ["Weicher Übergang", "Soft transition"], 1, hm ? 1000 : 5000, 1, " m"]) +
        '<div class="ef-btns"><button data-sely="' + i + '">' + T(["Diesen Layer bearbeiten", "Edit this layer"]) + '</button><button data-secopy="' + i + '">' + T(["Farben von Basis übernehmen", "Copy colours from base"]) + "</button></div></div>";
    }
    return h;
  }
  vorlagenHtml() {
    const user = store.get(STYLE_PRESETS_KEY, []) || [];
    return "<h4>" + T(["Fertige Looks", "Ready-made looks"]) + '</h4><p class="ef-dim">' + T(["Ersetzt den ganzen Style (vorher exportieren, wenn du ihn behalten willst).", "Replaces the whole style (export first if you want to keep it)."]) + '</p><div class="ef-btns ef-sewrap">' + vorlagen().map((v) => '<button data-sevor="' + v.id + '">' + esc(v.n) + "</button>").join("") + "</div>" +
      "<h4>" + T(["Eigene Vorlagen (in diesem Browser)", "Own presets (in this browser)"]) + '</h4><div class="ef-btns"><button data-se="psave">💾 ' + T(["Aktuellen Style speichern", "Save current style"]) + "</button></div>" +
      (user.length ? user.map((u, i) => '<div class="ef-sepre"><span>' + esc(u.name || "Style") + '</span><button data-seload="' + i + '">' + T(["Laden", "Load"]) + '</button><button data-sedel="' + i + '">✕</button></div>').join("") : '<p class="ef-dim">' + T(["Noch keine.", "None yet."]) + "</p>");
  }
  // ---------- Eingaben ----------
  input(e) {
    const x = e.target, sf = x.getAttribute("data-sef");
    if (x.classList.contains("ef-sename")) { this.S.name = x.value.slice(0, 60); this.merken(); return; }
    if (sf === "spiel") { this.st.setImSpiel(x.checked); return; }
    if (sf === "ab") { this.S.ab.on = x.checked; return; } if (sf === "abpos") { this.S.ab.pos = +x.value; return; }
    const p = x.getAttribute("data-sep"); if (!p) return;
    let v = x.type === "checkbox" ? x.checked : x.type === "range" ? +x.value : x.value;
    if (x.tagName === "SELECT" && /duoMode$/.test(p)) v = +v;
    this.set(p, v);
    if (x.type === "range") { const em = x.parentElement.querySelector("em"); if (em) em.textContent = this.fmt(v, +x.step) + (x.getAttribute("data-u") || ""); else x.title = v; }
    if (/^L\.amt\./.test(p)) { const box = x.closest(".ef-seart"); if (box) box.classList.toggle("ef-seon", v > 0); }
    if (/^Lk\.\d\.(on|mode)$/.test(p)) this.render();
    this.merken();
  }
  merken() { clearTimeout(this.mT); this.mT = setTimeout(() => this.st.speichern(), 400); }
  click(e) {
    const b = e.target.closest("button"); if (!b) return; const S = this.S, A = (k) => b.getAttribute(k);
    if (A("data-setab")) { this.tab = A("data-setab"); this.render(); return; }
    if (A("data-sely") != null) { this.ly = +A("data-sely"); if (this.tab === "layer") this.tab = "farbe"; this.render(); return; }
    if (A("data-sefilm")) { const f = FILME[A("data-sefilm")]; Object.assign(S.L[this.ly], JSON.parse(JSON.stringify(f.g))); this.merken(); this.render(); return; }
    if (A("data-seopen")) { const id = A("data-seopen"); this.offenArt[id] = !this.offenArt[id]; this.render(); return; }
    if (A("data-semv") != null) { const i = +A("data-semv"), d = +A("data-d"), o = S.art.order, j = i + d; if (j < 0 || j >= o.length) return; const tmp = o[i]; o[i] = o[j]; o[j] = tmp; this.merken(); this.render(); return; }
    if (A("data-sepal")) { const c = S.art.p.palette.cols; if (A("data-sepal") === "+" && c.length < 16) c.push("#ffffff"); else if (A("data-sepal") === "-" && c.length > 2) c.pop(); this.merken(); this.render(); return; }
    if (A("data-sepalset")) { S.art.p.palette.cols = PALS[A("data-sepalset")].slice(); this.merken(); this.render(); return; }
    if (A("data-secopy")) { const i = +A("data-secopy"), L = S.L[i], keep = { on: L.on, mode: L.mode, from: L.from, to: L.to, soft: L.soft, amt: L.amt }; const c = JSON.parse(JSON.stringify(S.L[0])); Object.keys(LAYER_DEF).forEach((k) => { L[k] = c[k]; }); Object.assign(L, keep); this.merken(); this.app.toast(T(["Farben übernommen", "Colours copied"]), 1500); return; }
    if (A("data-sevor")) { const v = vorlagen().find((x) => x.id === A("data-sevor")); if (v) { this.st.setStyle(v.s); this.ly = 0; this.neuAufbauen(); } return; }
    if (A("data-seload") != null) { const u = store.get(STYLE_PRESETS_KEY, []) || [], x = u[+A("data-seload")]; if (x) { this.st.setStyle(x); this.neuAufbauen(); } return; }
    if (A("data-sedel") != null) { const u = store.get(STYLE_PRESETS_KEY, []) || []; u.splice(+A("data-sedel"), 1); store.set(STYLE_PRESETS_KEY, u); this.render(); return; }
    const a = A("data-se");
    if (a === "close") this.toggle(false);
    else if (a === "export") this.exportDatei();
    else if (a === "import") this.root.querySelector(".ef-sefile").click();
    else if (a === "zufall") { const S2 = zufall(JSON.parse(JSON.stringify(S))); this.st.setStyle(S2); this.neuAufbauen(); }
    else if (a === "reset") { const n = styleNeu(); n.name = S.name; this.st.setStyle(n); this.ly = 0; this.neuAufbauen(); }
    else if (a === "psave") { const u = store.get(STYLE_PRESETS_KEY, []) || []; u.push(JSON.parse(JSON.stringify(S))); if (u.length > 30) u.shift(); store.set(STYLE_PRESETS_KEY, u); this.render(); this.app.toast(T(["Vorlage gespeichert", "Preset saved"]), 1500); }
  }
  neuAufbauen() { if (this.root) { this.root.remove(); this.root = null; } this.build(); }
  exportDatei() {
    const S = this.S, name = (S.name || "Style").replace(/[^\wäöüÄÖÜß\- ]+/g, "").replace(/\s+/g, "_") || "Style", f = "EuroFly_Style_" + name + ".json";
    const out = JSON.parse(JSON.stringify(S)); out.ab = { on: false, pos: 50 }; out.exportiert = new Date().toISOString(); out.version = PR.VERSION;
    const bl = new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }), url = URL.createObjectURL(bl), an = document.createElement("a");
    an.href = url; an.download = f; document.body.appendChild(an); an.click(); an.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000);
    this.app.toast(T(["Exportiert: ", "Exported: "]) + f, 2500);
  }
  importDatei(inp) {
    const f = inp.files && inp.files[0]; if (!f) return; const rd = new FileReader();
    rd.onload = () => { try { this.st.setStyle(JSON.parse(String(rd.result))); this.neuAufbauen(); this.app.toast(T(["Style geladen", "Style loaded"]), 1500); } catch (e) { this.app.toast(T(["Datei ist kein Style", "File is not a style"]), 2000); } inp.value = ""; };
    rd.readAsText(f);
  }
}
