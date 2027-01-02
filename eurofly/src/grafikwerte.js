// ===== grafikwerte.js · Alle Grafikeinstellungen in einer Tabelle (seit Euro Flight Simulator v0.71) =====
// GF_FELDER ist die einzige Liste: daraus entstehen die drei Stufen für die Spieler (GF_STD: Niedrig, Mittel, Hoch) und die Regler im Grafik-Editor (grafikui.js).
// GQ hält die Werte, die gerade gelten. Alle anderen Dateien lesen nur GQ. Setzen und anwenden: grafik.js.
// Eintrag: [Gruppe, Schlüssel, Name de, Name en, Art, Einheit, Niedrig, Mittel, Hoch, Hinweis de, Hinweis en]
//   Art: [von, bis, Schritt] = Regler · "an" = Schalter (0/1) · [[Wert, de, en], …] = Auswahl
export const GF_GRUPPEN = [["bild", "Bild", "Image"], ["sicht", "Sichtweite und Nebel", "View distance and fog"], ["spiegel", "Spiegelung im Wasser", "Water reflections"], ["schatten", "Schatten", "Shadows"], ["wolken", "Wolken (Volumetrik)", "Clouds (volumetrics)"], ["gelaende", "Gelände", "Terrain"], ["pflanzen", "Bäume und Gras", "Trees and grass"], ["haus", "Gebäude und Objekte", "Buildings and objects"], ["effekt", "Effekte", "Effects"]];
const KARTE = [[1024, "1024", "1024"], [2048, "2048", "2048"], [4096, "4096", "4096"], [8192, "8192", "8192"]], AUSK = [[0, "Aus", "Off"]].concat(KARTE);
export const GF_FELDER = [
  ["bild", "scale", "Auflösung", "Resolution", [40, 150, 5], " %", 100, 100, 100, "Stärkster Hebel für die Grafikkarte. Über 100 % wird größer gerechnet und verkleinert: sehr sauber, sehr teuer.", "Strongest lever for the GPU. Above 100 % renders larger and scales down: very clean, very expensive."],
  ["bild", "msaa", "Kantenglättung", "Anti-aliasing", [[0, "Aus", "Off"], [2, "2×", "2×"], [4, "4×", "4×"], [8, "8×", "8×"]], "", 2, 4, 8],
  ["bild", "look", "Umrisse, Pinsel und Papier des Looks", "Outlines, brush and paper of the look", "an", "", 1, 1, 1, "Aus: nur Farben und Licht des Looks, spart mehrere Durchgänge über das ganze Bild.", "Off: only colours and light of the look, saves several full-screen passes."],
  ["bild", "fps", "Bilder pro Sekunde begrenzen", "Limit frames per second", [[0, "Nein", "No"], [30, "30", "30"], [60, "60", "60"], [120, "120", "120"]], "", 60, 0, 0],

  ["sicht", "sicht", "Sichtweite", "View distance", [8000, 60000, 500], " m", 22000, 28000, 36000, "Gelände, Berge und Horizont. Darüber hinaus ist nur noch Himmel. Bisher galt immer der Wert der Map (32.500 m).", "Terrain, mountains and horizon. Beyond that only sky. Until now the map's value (32,500 m) always applied."],
  ["sicht", "nebel", "Dunst in der Ferne", "Haze in the distance", [0, 300, 5], " %", 100, 100, 100, "100 % = wie in der Map eingestellt. Mehr Dunst versteckt grobe Ferne.", "100 % = as set in the map. More haze hides coarse distance."],

  ["spiegel", "spAn", "Spiegelung", "Reflections", "an", "", 0, 1, 1, "Aus: das Wasser zeigt nur eine Himmelsfarbe. Über Land kostet die Spiegelung nichts.", "Off: the water only shows a sky colour. Over land the reflection costs nothing."],
  ["spiegel", "spWas", "Was sich spiegelt", "What is reflected", [[0, "Himmel", "Sky"], [1, "+ Land", "+ Land"], [2, "+ Häuser", "+ Houses"], [3, "+ Bäume", "+ Trees"]], "", 0, 1, 1, "Wolken gehören zum Himmel, Flugzeuge zu den Häusern. Alles außer dem Himmel wird dafür noch einmal klein gezeichnet, Bäume kosten am meisten (Prozessor).", "Clouds count as sky, aircraft as houses. Everything except the sky is drawn a second time at small size, trees cost the most (CPU)."],
  ["spiegel", "spLand", "Schärfe der Landschaft", "Sharpness of the scenery", [120, 1440, 20], " Zeilen", 240, 320, 640],
  ["spiegel", "spWeit", "Landschaft spiegelt sich bis", "Scenery reflects up to", [2000, 60000, 500], " m", 12000, 18000, 24000],
  ["spiegel", "spUm", "Häuser und Bäume spiegeln sich bis", "Houses and trees reflect up to", [500, 20000, 250], " m", 1500, 2500, 3500],
  ["spiegel", "spTakt", "Landschaft neu zeichnen", "Redraw scenery", [[1, "jedes Bild", "every frame"], [2, "jedes 2.", "every 2nd"], [3, "jedes 3.", "every 3rd"], [4, "jedes 4.", "every 4th"]], "", 3, 2, 1, "Dazwischen wird das letzte Spiegelbild richtig verschoben. Spart viel, am Flugzeug sieht man es am ehesten.", "In between the last reflection is shifted correctly. Saves a lot, most visible on the aircraft."],
  ["spiegel", "spWolk", "Schärfe der Wolken", "Sharpness of the clouds", [0, 720, 10], " Zeilen", 0, 180, 480, "0 = Wolken spiegeln sich nicht. Nur mit volumetrischen Wolken.", "0 = clouds are not reflected. Only with volumetric clouds."],
  ["spiegel", "spSchr", "Genauigkeit der Wolken", "Precision of the clouds", [16, 140, 2], " Schritte", 30, 44, 60],
  ["spiegel", "spProb", "Weichheit: Proben je Bildpunkt", "Softness: samples per pixel", [1, 9, 1], "", 3, 3, 5, "Mehr Proben = glattere, senkrecht verwischte Spiegelung in der Ferne.", "More samples = smoother, vertically blurred reflection in the distance."],
  ["spiegel", "spStark", "Stärke", "Strength", [0, 200, 5], " %", 100, 100, 100],
  ["spiegel", "spWelle", "Wellen verzerren", "Waves distort", [0, 200, 5], " %", 100, 100, 100],
  ["spiegel", "spWeich", "Unschärfe", "Blur", [0, 100, 1], " %", 35, 35, 35],

  ["schatten", "sAn", "Schatten", "Shadows", "an", "", 1, 1, 1],
  ["schatten", "sMap", "Schattenkarte", "Shadow map", KARTE, "", 2048, 4096, 4096, "Größere Karte = feinere Schatten. Die Schärfe hängt auch von der Reichweite ab: doppelte Reichweite = halb so fein.", "Larger map = finer shadows. Sharpness also depends on the range: twice the range = half as fine."],
  ["schatten", "sWeit", "Reichweite um die Kamera", "Range around the camera", [100, 3000, 10], " m", 450, 700, 2200],
  ["schatten", "sScharf", "Scharfe Kanten", "Crisp edges", "an", "", 0, 0, 1],
  ["schatten", "sFern", "Bergschatten bis", "Mountain shadows up to", [0, 20000, 100], " m", 3600, 5000, 12800, "Eigene Karte nur für die Landschaft. 0 = aus.", "Separate map for terrain only. 0 = off."],
  ["schatten", "sFernMap", "Karte der Bergschatten", "Mountain shadow map", KARTE, "", 1024, 2048, 2048],
  ["schatten", "sFlug", "Schatten am eigenen Flugzeug", "Shadows on your aircraft", AUSK, "", 1024, 2048, 4096],
  ["schatten", "innen", "Sonnenlicht im Innenraum", "Sunlight inside the cabin", [[0, "Aus", "Off"], [1, "Niedrig", "Low"], [2, "Mittel", "Medium"], [3, "Hoch", "High"]], "", 1, 2, 3],

  ["wolken", "wArt", "Art", "Type", [[0, "Einfach", "Simple"], [1, "Volumetrisch", "Volumetric"]], "", 0, 1, 1, "Einfach = das alte System ohne echtes Licht, Schatten und Regen.", "Simple = the old system without real light, shadows and rain."],
  ["wolken", "wAlt", "Licht der einfachen Wolken", "Light of simple clouds", [[0, "Aus", "Off"], [1, "Mittel", "Medium"], [2, "Hoch", "High"]], "", 2, 1, 2],
  ["wolken", "wZeil", "Auflösung", "Resolution", [200, 1440, 20], " Zeilen", 360, 420, 480, "Höhe des Wolkenbilds. Kostet im Quadrat: doppelt so viele Zeilen = viermal so viel Rechenzeit.", "Height of the cloud image. Cost grows squared: twice the rows = four times the time."],
  ["wolken", "wSchr", "Schritte je Sichtstrahl (höchstens)", "Steps per view ray (at most)", [24, 220, 2], "", 48, 72, 120],
  ["wolken", "wKlein", "Schrittweite nah", "Step size near", [10, 160, 1], " m", 90, 60, 38, "Kleiner = feinere Ränder und weniger Rauschen.", "Smaller = finer edges and less noise."],
  ["wolken", "wWachs", "Schrittweite wächst mit der Entfernung", "Step size grows with distance", [0.4, 6, 0.05], " %", 3, 2.1, 1.35],
  ["wolken", "wLicht", "Lichtproben", "Light samples", [2, 7, 1], "", 3, 4, 7, "Wie weit das Sonnenlicht in der Wolke verfolgt wird: Tiefe und Schattenseiten.", "How far sunlight is traced inside the cloud: depth and shaded sides."],
  ["wolken", "wSch", "Karte der Wolkenschatten", "Cloud shadow map", [[256, "256", "256"], [512, "512", "512"], [768, "768", "768"], [1024, "1024", "1024"], [2048, "2048", "2048"]], "", 256, 512, 512],
  ["wolken", "wTakt", "Wolkenschatten neu rechnen alle", "Recompute cloud shadows every", [1, 10, 1], " Bilder", 6, 5, 4],

  ["gelaende", "gFein", "Volles Raster (24 m) bis", "Full grid (24 m) up to", [1000, 16000, 250], " m", 3500, 6000, 14000, "Nur wo du feine Formen gebaut hast.", "Only where you built fine shapes."],
  ["gelaende", "gMittel", "Mittleres Raster (48 m) bis", "Medium grid (48 m) up to", [0, 30000, 500], " m", 0, 0, 20000, "0 = nur die Kachel, über der man fliegt.", "0 = only the tile you are flying over."],
  ["gelaende", "gGrob", "Gröbstes Raster erst ab", "Coarsest grid only from", [4000, 40000, 500], " m", 9000, 14000, 30000],
  ["gelaende", "decke", "Dreiecke am Boden", "Triangles on the ground", [[0, "Aus", "Off"], [1, "Wenig", "Few"], [2, "Mittel", "Medium"], [3, "Dicht", "Dense"]], "", 0, 2, 3, "Die Büschel, die Wiesen und Waldboden bedecken.", "The tufts covering meadows and forest floor."],
  ["gelaende", "deckeW", "Dreiecke am Boden bis", "Triangles on the ground up to", [200, 2800, 50], " m", 900, 2200, 2800, "Dahinter malt der Boden das Muster selbst.", "Behind that the ground paints the pattern itself."],

  ["pflanzen", "baumQ", "Dichte: Bäume, Büsche, Felsen", "Density: trees, bushes, rocks", [10, 100, 5], " %", 30, 60, 100, "100 % = wie in der Map gebaut. Ändern baut alle Pflanzen neu, das dauert ein paar Sekunden.", "100 % = as built in the map. Changing it rebuilds all plants, takes a few seconds."],
  ["pflanzen", "baumD", "Volle Baum-Modelle bis", "Full tree models up to", [100, 5000, 50], " m", 400, 1000, 1400],
  ["pflanzen", "baumW", "Bäume sichtbar bis", "Trees visible up to", [2000, 60000, 500], " m", 15000, 35000, 60000],
  ["pflanzen", "grasQ", "Dichte: Gras und Kleinkram", "Density: grass and small plants", [0, 100, 5], " %", 30, 60, 100],
  ["pflanzen", "grasN", "Dichtes Gras bis", "Dense grass up to", [20, 600, 10], " m", 280, 500, 600],
  ["pflanzen", "grasW", "Gras sichtbar bis", "Grass visible up to", [0, 4000, 50], " m", 550, 1100, 1200, "Mit steigender Flughöhe rückt das Gras von selbst zusammen.", "As you climb, the grass draws in by itself."],

  ["haus", "hausN", "Häuser: volles Modell bis", "Houses: full model up to", [100, 3000, 25], " m", 100, 300, 600],
  ["haus", "hausM", "Häuser: Modell mit Fenstern bis", "Houses: model with windows up to", [200, 8000, 50], " m", 400, 800, 1200, "Dahinter steht das schlichte Fern-Modell.", "Behind that the plain distant model is used."],
  ["haus", "hausX", "Häuser: höchstens so viele volle Modelle", "Houses: at most this many full models", [50, 2500, 10], "", 50, 420, 800, "In dichten Städten wird der Umkreis dafür kleiner.", "In dense cities the radius shrinks to fit."],
  ["haus", "bueroV", "Büros und Hochhäuser: volles Modell bis", "Offices and towers: full model up to", [100, 3000, 25], " m", 250, 400, 400, "Dahinter steht eine schlichte Hülle mit fotografierter Fassade (rund 40 statt 7.000 Dreiecke). In dichten Städten der stärkste Hebel.", "Beyond that a plain shell with a photographed facade is used (about 40 instead of 7,000 triangles). The strongest lever in dense cities."],
  ["haus", "bueroW", "Büros und Hochhäuser sichtbar bis", "Offices and towers visible up to", [4000, 60000, 500], " m", 16000, 24000, 30000],
  ["haus", "objN", "Hallen und Objekte: Modell bis", "Hangars and objects: model up to", [500, 20000, 250], " m", 3000, 6000, 6000],
  ["haus", "objW", "Hallen und Objekte sichtbar bis", "Hangars and objects visible up to", [2000, 40000, 500], " m", 7000, 12000, 16000],

  ["effekt", "regen", "Regentropfen", "Raindrops", [0, 200, 5], " %", 50, 80, 100],
  ["effekt", "regenF", "Regenschleier und Lichtstrahlen: Proben", "Rain curtains and light shafts: samples", [0, 24, 1], "", 8, 12, 14, "0 = keine Schleier und keine Strahlen unter den Wolken.", "0 = no curtains and no shafts under the clouds."]
];
export const GF_VER = "0.76";   /* neue Nummer = die Stufen unten gelten einmal für alle neu, eigene Werte aus dem Editor werden verworfen */
export const GF_STUFEN = ["low", "mid", "high"];
export const GF_STD = Object.fromEntries(GF_STUFEN.map((s, i) => [s, Object.fromEntries(GF_FELDER.map((f) => [f[1], f[6 + i]]))]));
/* Werte prüfen: fehlende und unsinnige bekommen den Standard der Stufe */
export function gfNorm(o, stufe) {
  const r = Object.assign({}, GF_STD[stufe] || GF_STD.mid); if (o && typeof o === "object") GF_FELDER.forEach((f) => {
    const v = +o[f[1]], a = f[4]; if (o[f[1]] == null || !isFinite(v)) return;
    if (a === "an") r[f[1]] = v ? 1 : 0; else if (Array.isArray(a[0])) { if (a.some((q) => q[0] === v)) r[f[1]] = v; } else r[f[1]] = Math.max(a[0], Math.min(a[1], v));
  }); return r;
}
export const GQ = Object.assign({}, GF_STD.mid);
/* Werte für spiegel.js und wolken.js (dieselben Objekte bleiben bestehen) */
export const SPQ = {}, WKQ = {};
export function gqSetzen(P) {
  Object.assign(GQ, P); const Q = GQ;
  Object.assign(SPQ, { an: !!Q.spAn, was: Q.spWas, land: Q.spLand, weit: Q.spWeit, um: Q.spUm, takt: Q.spTakt, wolken: Q.spWolk, schritte: Q.spSchr, proben: Q.spProb, staerke: Q.spStark, welle: Q.spWelle, weich: Q.spWeich });
  Object.assign(WKQ, { hoehe: Q.wZeil, schritte: Q.wSchr, klein: Q.wKlein, wachs: Q.wWachs / 100, licht: Q.wLicht, schatten: Q.wSch, takt: Q.wTakt, regen: Q.regenF });
}
gqSetzen(GQ);
