/* WeFX: Video laden, kreative Effekte in einer Kette übereinanderlegen, als MP4 (H.264, Full HD oder 4K) exportieren.
   Alles läuft im Browser, das Video verlässt das Gerät nicht.

   Aufbau
   - Dieser Kern kümmert sich um Oberfläche, Video, Player, I/O-Bereich, Vollbild, die Effektkette und den Export.
   - Jeder Effekt liegt in einer eigenen Datei wefx/fx-<id>.js (seit v0.14.1 im Ordner wefx, vorher im Hauptverzeichnis) und meldet sich mit WeFX.register({...}) an.
     So kann ein Effekt beliebig tief werden, ohne den Kern anzufassen.
   - Die Reihenfolge der Kette zählt: Das Video läuft von oben nach unten durch alle eingeschalteten Effekte,
     jeder bekommt das Ergebnis des vorigen. Per Drag & Drop am Griff lässt sich die Reihenfolge ändern.

   Effekt-Schnittstelle (siehe wefx/fx-wave.js als Vorlage)
   WeFX.register({
     id: "wave", name: { de, en }, desc: { de, en }, icon: "<svg …>",
     params: [ { k, type: "range" | "select" | "color" | "check", label: { de, en }, def, min, max, step, unit, options: [[wert, { de, en }], …] } ],
     init(state, c)  // optional: einmal je Effekt-Instanz und Auflösung
     render(c)       // Pflicht: zeichnet von c.src nach c.dst
     dispose(state)  // optional: Zustand wird verworfen (z. B. Texturen auf der Grafikkarte freigeben)
   })
   c = { src, dst (Canvas gleicher Größe), w, h, scale (Breite / 1920, für Pixelangaben), t (Sekunden), frame, fps,
         p (Werte der Regler), state (bleibt je Instanz erhalten),
         cont (true, wenn dieser Frame bis zu 4 Frames nach dem vorigen kommt; gap = Abstand),
         same (true, wenn derselbe Frame noch einmal gerechnet wird, etwa nach einer Regleränderung im Stand),
         export (true beim Export), util }
   Parametertyp "pick": Farbe, die man mit der Pipette aus dem Video nimmt (Wert "#RRGGBB").
   Parametertyp "marks" (seit v0.13): Liste von Zeitpunkten in Sekunden, gesetzt mit Knopf oder Taste M am aktuellen Frame,
   als Striche in der Zeitleiste zu sehen, solange der Effekt aufgeklappt ist.
   Parametertyp "hsl" (seit v0.14): 8 Farbbereiche × [Farbton, Sättigung, Luminanz] (24 Zahlen, −100…100), Bedienung mit Farbknöpfen + 3 Reglern.
   Parametertyp "analyze" (seit v0.14): Knopf „Analysieren“, der Kern liest das Video und ruft def.analyze auf (siehe analyzeFx).
   util.shade (seit v0.14): Effekt als WebGL-Shader, util.small: weich verkleinerte Kopie (z. B. als Unschärfe).
   Den Regler „Mix“, das Ein-/Ausschalten und den Bereich (Cropper) übernimmt der Kern für jeden Effekt. */
(function () {
  "use strict";

  var VERSION = "0.15", RATES = [24, 25, 30, 60], PQ = [854, 1280, 1920];
  // Je Effekt eine Datei: wefx/fx-<id>.js. Neue Effekte hier eintragen.
  var FX_FILES = ["grade", "grain", "stabil", "colorblur", "datamosh", "wave", "rgbsplit", "pixelate"];
  var STAMP = (function () { var s = document.currentScript && document.currentScript.src, m = s && /[?&]v=([^&]+)/.exec(s); return m ? m[1] : VERSION; })();
  var lang = "de";
  function L2(de, en) { return { de: de, en: en }; }

  var TX = {
    title: L2("WeFX", "WeFX"),
    intro: L2("Zieh ein Video auf die Fläche und leg kreative Effekte darüber. Die Effekte wirken nacheinander, ihre Reihenfolge änderst du per Drag & Drop. Am Ende exportierst du als MP4. Das Video verlässt dein Gerät nicht.",
              "Drop a video onto the area and layer creative effects over it. The effects work one after another, you change their order by drag and drop. Finally export as MP4. The video never leaves your device."),
    drop: L2("Video hierher ziehen", "Drop a video here"), or: L2("oder", "or"), pick: L2("Video wählen", "Choose video"),
    dropNote: L2("MP4, MOV oder WebM · bleibt auf deinem Gerät", "MP4, MOV or WebM · stays on your device"),
    other: L2("Andere Datei", "Other file"), loading: L2("Frame wird geladen …", "Loading frame …"),
    prev: L2("Frame zurück", "Previous frame"), next: L2("Frame vor", "Next frame"), play: L2("Abspielen", "Play"), pause: L2("Pause", "Pause"),
    frame: L2("Frame {i} / {n}", "Frame {i} / {n}"),
    ioIn: L2("In-Punkt hier setzen (I)", "Set in point here (I)"), ioOut: L2("Out-Punkt hier setzen (O)", "Set out point here (O)"), ioClear: L2("Bereich zurücksetzen", "Clear range"),
    ioAll: L2("Bereich: ganzes Video · mit I und O eingrenzen", "Range: whole video · narrow it with I and O"), ioInfo: L2("Bereich: Frame {a} bis {b} ({n} Frames)", "Range: frame {a} to {b} ({n} frames)"),
    fs: L2("Vollbild", "Fullscreen"), fsOff: L2("Vollbild beenden", "Exit fullscreen"), sideTog: L2("Einstellungen ein- oder ausklappen", "Show or hide settings"),
    orig: L2("Original zeigen", "Show original"), allOff: L2("Alle Effekte aus", "All effects off"),
    tabFx: L2("Effekte", "Effects"), tabExport: L2("Export", "Export"),
    chainH: L2("Effektkette", "Effect chain"), chainIn: L2("Video", "Video"), chainOut: L2("Ausgabe", "Output"),
    chainEmpty: L2("Noch keine Effekte. Füg unten einen hinzu.", "No effects yet. Add one below."),
    chainNote: L2("Von oben nach unten: Jeder Effekt bekommt das Ergebnis des vorigen. Am Griff ziehen ändert die Reihenfolge.", "Top to bottom: each effect gets the result of the one before. Drag the handle to change the order."),
    addH: L2("Effekt hinzufügen", "Add effect"), fxLoading: L2("Effekte werden geladen …", "Loading effects …"), fxFail: L2("{n} konnte nicht geladen werden.", "{n} could not be loaded."),
    mix: L2("Mix", "Mix"), on: L2("Ein- oder ausschalten", "Turn on or off"), openFx: L2("Einstellungen öffnen oder schließen", "Open or close settings"),
    del: L2("Entfernen", "Remove"), dup: L2("Duplizieren", "Duplicate"), reset: L2("Zurücksetzen", "Reset"), grip: L2("Ziehen zum Sortieren (oder Pfeiltasten)", "Drag to reorder (or arrow keys)"),
    pickBtn: L2("Pipette", "Picker"), pickMan: L2("Farbe von Hand wählen", "Choose colour by hand"),
    kfH: L2("An/Aus-Keyframes", "On/off keyframes"), kfOn: L2("Ab hier an", "On from here"), kfOff: L2("Ab hier aus", "Off from here"), kfDel: L2("Keyframe hier löschen", "Delete keyframe here"), kfClear: L2("Alle löschen", "Clear all"),
    kfNone: L2("Keine Keyframes: Der Effekt ist im ganzen Video an (Auge oben schaltet ihn ganz aus). Ein Keyframe gilt ab seinem Zeitpunkt bis zum nächsten.", "No keyframes: the effect is on for the whole video (the eye above turns it off completely). A keyframe applies from its time until the next one."),
    kfList: L2("Grün = an, Rot = aus (auch als Striche in der Zeitleiste)", "Green = on, red = off (also shown as ticks on the timeline)"),
    saveFx: L2("Einstellungen als Textdatei speichern", "Save settings as text file"), loadFx: L2("Einstellungen aus Textdatei laden", "Load settings from text file"),
    setupSaved: L2("Gespeichert: {f}", "Saved: {f}"), setupBad: L2("Diese Datei passt nicht zu diesem Effekt.", "This file does not fit this effect."), setupLoaded: L2("Einstellungen geladen", "Settings loaded"),
    afterNote: L2("Afterglow: {n} Frames Standbild am Ende", "Afterglow: {n} still frames at the end"), pickOn: L2("Klick ins Bild nimmt die Farbe (Esc bricht ab)", "Click the image to take the colour (Esc cancels)"),
    cropH: L2("Bereich", "Area"), cropOn: L2("Nur in einem Bereich wirken", "Only work inside an area"), cropEdit: L2("Bereich bearbeiten", "Edit area"), cropDone: L2("Fertig", "Done"),
    cropClear: L2("Keyframes löschen", "Clear keyframes"), cropInv: L2("Umkehren: außerhalb wirken", "Invert: work outside"), cropFeather: L2("Weiche Kante", "Soft edge"), cropSmooth: L2("Glättung der Bewegung", "Motion smoothing"),
    cropKeys: L2("{n} Keyframes", "{n} keyframes"), cropNoKeys: L2("Noch keine Keyframes: der Bereich steht still.", "No keyframes yet: the area stays still."),
    cropHelp: L2("Im Bild: innen ziehen verschiebt, an Kante oder Ecke ziehen ändert die Größe. Beim Abspielen mit gedrückter Maus wird die Bewegung aufgenommen, im Stand setzt Ziehen einen Keyframe.", "In the image: drag inside to move, drag an edge or corner to resize. Hold the mouse during playback to record the move, when paused dragging sets one keyframe."),
    masterH: L2("Master-Bereich", "Master area"), masterOn: L2("Alle Effekte auf einen Bereich begrenzen", "Limit all effects to one area"), masterNote: L2("Außerhalb bleibt das Original, innen wirkt die ganze Kette.", "Outside stays original, inside the whole chain works."),
    rec: L2("Aufnahme", "Recording"),
    exportH: L2("Export", "Export"), fps: L2("Bildrate", "Frame rate"), bitrate: L2("Bitrate", "Bitrate"), audio: L2("Ton des Videos mitnehmen", "Keep the video's sound"),
    exportInfo: L2("MP4 · H.264 · {w} × {h} ({q}) · {f} Bilder/s · konstante Bitrate {br} Mbit/s", "MP4 · H.264 · {w} × {h} ({q}) · {f} fps · constant bitrate {br} Mbit/s"),
    res: L2("Auflösung", "Resolution"), resF: L2("Full HD", "Full HD"), res4: L2("4K UHD", "4K UHD"),
    fmtL: L2("Format", "Format"), fmtA: L2("Wie das Video", "Like the video"), fmtH: L2("Quer 16:9", "Landscape 16:9"), fmtV: L2("Hoch 9:16", "Portrait 9:16"),
    brRec: L2("Empfohlen für {q} bei {f} Bilder/s: {a}–{b} Mbit/s.", "Recommended for {q} at {f} fps: {a}–{b} Mbit/s."),
    brLow: L2("Zu niedrig für {q}: Unter {a} Mbit/s wird das Bild matschig und blockig. Wir raten davon ab, so in {q} zu exportieren – lieber die Bitrate erhöhen oder in Full HD exportieren.", "Too low for {q}: below {a} Mbit/s the image gets mushy and blocky. We advise against exporting {q} like this – raise the bitrate or export in Full HD."),
    no4k: L2("Dieser Browser kann auf diesem Gerät kein 4K-H.264 kodieren. Bitte Full HD wählen oder einen aktuellen Chrome/Edge mit Grafikkarte nutzen.", "This browser cannot encode 4K H.264 on this device. Please choose Full HD or use a current Chrome/Edge with a graphics card."),
    avgBr: L2("Im Schnitt {m} Mbit/s (eingestellt {z}).", "Average {m} Mbit/s (set {z})."),
    swRate: L2("Der Hardware-Encoder hat die eingestellte Bitrate nicht erreicht, deshalb wurde mit dem Software-Encoder exportiert (langsamer, aber in voller Qualität).", "The hardware encoder did not reach the set bitrate, so it was exported with the software encoder (slower, but in full quality)."),
    swRateNow: L2("Hardware-Encoder bleibt unter der Bitrate – starte neu mit dem Software-Encoder …", "Hardware encoder stays below the bitrate – restarting with the software encoder …"),
    speed: L2(" · {f} Bilder/s", " · {f} fps"), took: L2("Dauer {s} s ({x}× Echtzeit).", "Took {s} s ({x}× real time)."),
    swRoute: L2("Der Hardware-Encoder hat Bilder verloren, deshalb wurde mit dem Software-Encoder exportiert (langsamer, aber vollständig).", "The hardware encoder lost frames, so it was exported with the software encoder (slower, but complete)."),
    silentAudio: L2("Die Tonspur ließ sich nicht lesen, der Ton ist deshalb still.", "The audio track could not be read, so the audio is silent."),
    anBtn: L2("Analysieren", "Analyse"), anRe: L2("Neu analysieren", "Analyse again"), anStop: L2("Analyse abbrechen", "Cancel analysis"),
    anNone: L2("Noch nicht analysiert: erst „Analysieren“ drücken.", "Not analysed yet: press “Analyse” first."), anHas: L2("Analysiert: {n} Frames.", "Analysed: {n} frames."),
    anWork: L2("Analyse: Frame {i} von {n} · {p} %", "Analysis: frame {i} of {n} · {p}%"), anDone: L2("Analyse fertig: {n} Frames in {s} s.", "Analysis done: {n} frames in {s} s."), anCancel: L2("Analyse abgebrochen.", "Analysis cancelled."),
    hslH: L2("Farbton", "Hue"), hslS: L2("Sättigung", "Saturation"), hslL: L2("Luminanz", "Luminance"),
    save: L2("Als MP4 exportieren", "Export as MP4"), cancel: L2("Abbrechen", "Cancel"),
    frameH: L2("Einzelbild", "Single frame"), frameSave: L2("Aktuellen Frame als PNG", "Current frame as PNG"), frameInfo: L2("PNG · {w} × {h} mit allen Effekten", "PNG · {w} × {h} with all effects"),
    frameDone: L2("Frame {i} gespeichert ({w} × {h}).", "Frame {i} saved ({w} × {h})."),
    working: L2("Frame {i} von {n} · {p} %", "Frame {i} of {n} · {p}%"), audioW: L2("Ton wird kodiert …", "Encoding sound …"),
    done: L2("Fertig: {mb} MB gespeichert.", "Done: {mb} MB saved."), cancelled: L2("Export abgebrochen.", "Export cancelled."),
    noAudio: L2("Ohne Ton, das Video hat keinen lesbaren Ton oder der Browser kann ihn nicht kodieren.", "Without sound: the video has no readable sound or the browser cannot encode it."),
    noSupport: L2("Dieser Browser kann kein H.264 kodieren. Bitte einen aktuellen Chrome, Edge oder Safari nutzen.", "This browser cannot encode H.264. Please use a current Chrome, Edge or Safari."),
    failed: L2("Export fehlgeschlagen: {e}", "Export failed: {e}"), bad: L2("Diese Datei konnte nicht als Video geöffnet werden.", "This file could not be opened as a video."),
    keys: L2("Tasten: Leertaste Abspielen · ← → Frame · I O Bereich · B Baken · M Marker · F Vollbild · D halten: Original", "Keys: Space play · ← → frame · I O range · B bake · M marker · F fullscreen · hold D: original"),
    howH: L2("So funktioniert’s", "How it works"),
    how1: L2("Ein Effekt ist ein Baustein in einer Kette. Das Video läuft von oben nach unten durch alle eingeschalteten Effekte, jeder arbeitet mit dem Ergebnis des vorigen. Darum zählt die Reihenfolge: Erst Pixel und dann Welle verbiegt die Pixelblöcke, erst Welle und dann Pixel macht aus der Welle grobe Treppen.",
              "An effect is a building block in a chain. The video runs from top to bottom through every effect that is switched on, each works on the result of the one before. That is why the order matters: pixel first and then wave bends the pixel blocks, wave first and then pixel turns the wave into coarse steps."),
    how2: L2("Jeder Effekt hat einen Regler „Mix“, der seine Wirkung mit dem Bild davor mischt, und lässt sich einzeln ausschalten. Am Griff links ziehst du ihn an eine andere Stelle, mit dem Griff im Fokus gehen auch die Pfeiltasten. D gedrückt halten zeigt das Original.",
              "Each effect has a “Mix” slider that blends its result with the image before it, and can be switched off on its own. Drag it by the handle on the left to another place, with the handle focused the arrow keys work too. Hold D to see the original."),
    how4: L2("Jeder Effekt kann auf einen Bereich begrenzt werden, dazu gibt es einen Master-Bereich für die ganze Kette. Das Rechteck ziehst du im Bild frei auf, innen verschieben, an Kanten und Ecken die Größe ändern. Hältst du die Maus beim Abspielen gedrückt, wird die Bewegung als Keyframes aufgenommen, wie bei EZ Crop. „Umkehren“ lässt den Effekt außerhalb wirken.",
              "Every effect can be limited to an area, and there is a master area for the whole chain. Drag the rectangle freely in the image, move it from inside, resize at edges and corners. Hold the mouse during playback and the move is recorded as keyframes, like in EZ Crop. “Invert” makes the effect work outside."),
    how3: L2("Die Live-Vorschau rechnet in geringerer Auflösung, damit sie flüssig bleibt (unter „Vorschau“ einstellbar). Baken rechnet den I/O-Bereich einmal in Full HD und bester Qualität, danach spielt die Vorschau genau dieses Ergebnis flüssig ab. Änderst du etwas, zeigt die Vorschau wieder live, bis du neu bäckst. Der Export speichert einen aktuellen Bake sofort, sonst rechnet er jeden Frame in Full HD neu.",
              "The live preview works at a lower resolution so it stays smooth (set it under “Preview”). Baking renders the I/O range once in Full HD at top quality, then the preview plays exactly that result smoothly. If you change something, the preview goes back to live until you bake again. The export saves an up-to-date bake right away, otherwise it renders every frame again in Full HD."),
    pq: L2("Vorschau", "Preview"), pq0: L2("Schnell", "Fast"), pq1: L2("Standard", "Standard"), pq2: L2("Voll", "Full"),
    pqTip: L2("Auflösung der Live-Vorschau: Schnell 854 px, Standard 1280 px, Voll bis Full HD", "Live preview resolution: fast 854 px, standard 1280 px, full up to Full HD"),
    bake: L2("Baken", "Bake"), bakeNew: L2("Neu baken", "Bake again"), bakeCancel: L2("Baken abbrechen", "Cancel baking"), bakeDrop: L2("Bake verwerfen", "Discard bake"),
    bakeTip: L2("Rechnet den I/O-Bereich in Full HD mit allen Effekten, danach spielt die Vorschau das Ergebnis flüssig ab (B)", "Renders the I/O range in Full HD with all effects, then the preview plays the result smoothly (B)"),
    bakeOk: L2("Gebacken · Full HD · Frame {a}–{b}", "Baked · Full HD · frames {a}–{b}"), bakeOld: L2("Bake veraltet · Vorschau live", "Bake out of date · preview live"),
    baking: L2("Baken: Frame {i} von {n} · {p} %", "Baking: frame {i} of {n} · {p}%"), bakeDone: L2("Gebacken: {n} Frames in Full HD. Die Vorschau spielt jetzt das gebackene Video.", "Baked: {n} frames in Full HD. The preview now plays the baked video."),
    bakeCancelled: L2("Baken abgebrochen.", "Baking cancelled."), exportBake: L2("Aktueller Bake vorhanden: Der Export speichert ihn sofort.", "Up-to-date bake available: the export saves it right away."),
    markAdd: L2("Marker hier setzen (M)", "Set marker here (M)"), markDel: L2("Marker hier entfernen (M)", "Remove marker here (M)"), markClear: L2("Alle Marker löschen", "Clear all markers"),
    doneBake: L2("Fertig: Bake gespeichert ({mb} MB).", "Done: bake saved ({mb} MB)."),
  };
  function t(k) { return TX[k][lang]; }
  function tl(o) { return o ? o[lang] || o.de || "" : ""; }
  function fmt(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function dec(v, n) { var s = v.toFixed(n); return lang === "de" ? s.replace(".", ",") : s; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ---------- Effekt-Register ----------
  var REG = {}, LOADING = {}, FAILED = {};
  var util = {
    canvas: canvas, clamp: clamp,
    lerp: function (a, b, k) { return a + (b - a) * k; },
    // Pixel lesen und schreiben, für Effekte, die direkt mit Bilddaten arbeiten
    read: function (cv) { return cv.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height); },
    write: function (cv, img) { cv.getContext("2d").putImageData(img, 0, 0); },
    copy: function (src, dst) { var x = dst.getContext("2d"); x.globalAlpha = 1; x.globalCompositeOperation = "copy"; x.drawImage(src, 0, 0); x.globalCompositeOperation = "source-over"; }
  };
  // ---------- WebGL-Hilfe für Effekte (seit v0.14) ----------
  // util.shade(c, key, frag, uniforms, textures): rechnet c.src mit einem Fragment-Shader nach c.dst. Ein gemeinsamer WebGL2-Kontext für alle Effekte.
  // Im Shader: uniform sampler2D u_src (+ eigene Texturen), uniform vec2 u_res, in vec2 uv (0…1, unten links), out vec4 o.
  // uniforms: { name: zahl | [2–4 Zahlen] | Float32Array/Array (länger: als float-Feld) }. Gibt false zurück, wenn WebGL fehlt (dann bleibt c.dst leer).
  var GLX = null;
  var GL_VS = "#version 300 es\nlayout(location=0) in vec2 p; out vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";
  function glGet(w, h) {
    if (GLX && GLX.lost) GLX = null;
    if (!GLX) {
      var cv = canvas(w, h), gl = null;
      try { gl = cv.getContext("webgl2", { alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false }); } catch (e) { gl = null; }
      if (!gl) { GLX = { fail: true }; return null; }
      var g = { cv: cv, gl: gl, progs: {}, tex: [] };
      cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); g.lost = true; });
      var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      g.vao = gl.createVertexArray(); gl.bindVertexArray(g.vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      GLX = g;
    }
    if (GLX.fail) return null;
    if (GLX.cv.width !== w || GLX.cv.height !== h) { GLX.cv.width = w; GLX.cv.height = h; }
    return GLX;
  }
  function glProg(g, key, frag) {
    var pr = g.progs[key]; if (pr) return pr.p ? pr : null;
    var gl = g.gl, mk = function (ty, src) { var s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error("WeFX " + key, gl.getShaderInfoLog(s)); return null; } return s; };
    var vs = mk(gl.VERTEX_SHADER, GL_VS), fs = mk(gl.FRAGMENT_SHADER, frag), p = null;
    if (vs && fs) { p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error("WeFX " + key, gl.getProgramInfoLog(p)); p = null; } }
    pr = g.progs[key] = { p: p, loc: {} }; return p ? pr : null;
  }
  util.shade = function (c, key, frag, uni, tex) {
    var g = glGet(c.w, c.h); if (!g) return false;
    var gl = g.gl, pr = glProg(g, key, frag); if (!pr) return false;
    var loc = function (n) { if (!(n in pr.loc)) pr.loc[n] = gl.getUniformLocation(pr.p, n); return pr.loc[n]; };
    gl.useProgram(pr.p); gl.viewport(0, 0, c.w, c.h); gl.bindVertexArray(g.vao);
    var units = [["u_src", c.src]]; Object.keys(tex || {}).forEach(function (k) { units.push([k, tex[k]]); });
    units.forEach(function (u, i) {
      gl.activeTexture(gl.TEXTURE0 + i); var tx = g.tex[i]; if (!tx) { tx = g.tex[i] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, u[1]); gl.uniform1i(loc(u[0]), i);
    });
    gl.uniform2f(loc("u_res"), c.w, c.h);
    Object.keys(uni || {}).forEach(function (k) {
      var v = uni[k], l = loc(k); if (l == null) return;
      if (typeof v === "number" || typeof v === "boolean") gl.uniform1f(l, +v);
      else if (v.length === 2) gl.uniform2f(l, v[0], v[1]); else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]); else if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3]);
      else gl.uniform1fv(l, v);
    });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    var o = c.dst.getContext("2d"); o.globalCompositeOperation = "copy"; o.drawImage(g.cv, 0, 0); o.globalCompositeOperation = "source-over";
    return true;
  };
  // Verkleinerte Kopie (weich gerechnet), z. B. als Unschärfe für Klarheit/Struktur: Stufen von höchstens Faktor 2 für saubere Mittelung
  util.small = function (state, key, src, w, h) {
    var cv = state[key] && state[key].width === w && state[key].height === h ? state[key] : (state[key] = canvas(w, h)), cur = src, cw = src.width, ch = src.height;
    var tmp = state[key + "T"] || (state[key + "T"] = [canvas(1, 1), canvas(1, 1)]), k = 0;
    while (cw / 2 > w * 1.01 || ch / 2 > h * 1.01) {
      cw = Math.max(w, Math.ceil(cw / 2)); ch = Math.max(h, Math.ceil(ch / 2));
      var tc = tmp[k & 1]; if (tc.width !== cw || tc.height !== ch) { tc.width = cw; tc.height = ch; }
      var tx = tc.getContext("2d"); tx.imageSmoothingQuality = "high"; tx.globalCompositeOperation = "copy"; tx.drawImage(cur, 0, 0, cw, ch); cur = tc; k++;
    }
    var x = cv.getContext("2d"); x.imageSmoothingQuality = "high"; x.globalCompositeOperation = "copy"; x.drawImage(cur, 0, 0, w, h); x.globalCompositeOperation = "source-over";
    return cv;
  };
  function register(def) {
    if (!def || !def.id || typeof def.render !== "function") return;
    def.params = def.params || [];
    REG[def.id] = def; delete LOADING[def.id];
    if (V) updateSide();
  }
  function loadEffects() { FX_FILES.forEach(loadOne); }
  function loadOne(id) {
    {
      if (REG[id] || LOADING[id]) return;
      LOADING[id] = true; delete FAILED[id];
      var s = document.createElement("script"); s.src = "wefx/fx-" + id + ".js?v=" + STAMP; s.async = true;
      s.onerror = function () { delete LOADING[id]; FAILED[id] = true; if (V) updateSide(); };
      document.head.appendChild(s);
    }
  }
  // Für andere Apps (seit WeFX v0.13.1, z. B. SkapeForm): angemeldeten Effekt holen; lädt seine Datei beim ersten Aufruf nach (bis dahin null)
  function effect(id) { if (REG[id]) return REG[id]; if (FX_FILES.indexOf(id) >= 0 && !FAILED[id]) loadOne(id); return null; }
  function defaults(def) { var p = {}; def.params.forEach(function (q) { p[q.k] = Array.isArray(q.def) ? q.def.slice() : q.def; }); return p; }

  // Marker (Parametertyp "marks"): Index des Markers am aktuellen Frame oder -1
  function markAt(ms) { var tm = tFrame(F.idx), tol = 0.5 / fps(); for (var i = 0; i < ms.length; i++) if (Math.abs(ms[i] - tm) < tol) return i; return -1; }
  function markEdit(it, k, op) {
    if (!it || !F || !V.ready) return;
    var ms = Array.isArray(it.p[k]) ? it.p[k].slice() : [], i = markAt(ms);
    if (op === "clear") ms = [];
    else if (op === "del" || op === "toggle" && i >= 0) { if (i >= 0) ms.splice(i, 1); }
    else if (i < 0) { ms.push(tFrame(F.idx)); ms.sort(function (a, b) { return a - b; }); }
    it.p[k] = ms; updateSide(); drawStrip(); need();
  }
  // Beschriftung der Marker-Knöpfe nach einem Framewechsel anpassen (ohne die Seitenleiste neu zu bauen)
  function markBtns() {
    if (!V || !F) return;
    Array.prototype.forEach.call(V.root.querySelectorAll('[data-mark][data-op="add"],[data-mark][data-op="del"]'), function (b) {
      var it = findIt(+b.dataset.mark), ms = it && Array.isArray(it.p[b.dataset.k]) ? it.p[b.dataset.k] : [], h = markAt(ms) >= 0;
      b.dataset.op = h ? "del" : "add"; b.textContent = t(h ? "markDel" : "markAdd");
    });
  }
  // Effekt, dessen Marker die Taste M bearbeitet: der erste aufgeklappte mit Markern, sonst der erste mit Markern
  function markTarget() {
    var pick = null;
    S.chain.forEach(function (it) { var d = REG[it.id], q = d && d.params.filter(function (x) { return x.type === "marks"; })[0]; if (q && (!pick || it.open && !pick.it.open)) pick = { it: it, k: q.k }; });
    return pick;
  }

  // ---------- Zustand ----------
  // F: Projekt { file, url, name, dur, vw, vh, ow, oh, n, idx, inF, outF }
  // S.chain: [{ uid, id, on, open, mix, p }] in Verarbeitungsreihenfolge (oben zuerst)
  var F = null, V = null, uidN = 0;
  var S = { chain: [], tab: "fx", sideOpen: true, mbit: 16, audio: true, fpsI: 2, pq: 1, res: "fhd", fmt: "auto", master: newCrop() };
  function fps() { return RATES[S.fpsI]; }

  // ---------- Laden ----------
  function loadFile(file) {
    if (!file || !/^video\//.test(file.type || "") && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name || "")) { note(t("bad")); return; }
    stopPlay();
    if (F && F.url) URL.revokeObjectURL(F.url);
    F = { file: file, url: URL.createObjectURL(file), name: (file.name || "video").replace(/\.[^.]+$/, ""), dur: 0, vw: 0, vh: 0, ow: 1920, oh: 1080, n: 1, idx: 0, inF: null, outF: null };
    buildUI();
  }
  function onMeta() {
    var v = V.vid;
    F.dur = v.duration || 0; F.vw = v.videoWidth; F.vh = v.videoHeight;
    if (!F.vw || !isFinite(F.dur)) { note(t("bad")); return; }
    applyFmt();
    F.n = Math.max(1, Math.floor(F.dur * fps()));
    V.ready = true; layout(); updateSide(); goFrame(F.idx || 0);
  }
  // Format (seit v0.14): wie das Video, quer oder hoch. F.ow × F.oh ist immer die Full-HD-Größe, 4K rechnet das Doppelte.
  function applyFmt() { var tall = S.fmt === "v" || (S.fmt === "auto" && F.vh > F.vw); F.ow = tall ? 1080 : 1920; F.oh = tall ? 1920 : 1080; }
  function tFrame(i) { return Math.min((i + 0.5) / fps(), Math.max(0, F.dur - 0.001)); }
  function seek(v, tm) {
    return new Promise(function (res) {
      if (Math.abs(v.currentTime - tm) < 1e-4 && v.readyState >= 2) { res(); return; }
      var done = function () { v.removeEventListener("seeked", done); res(); };
      v.addEventListener("seeked", done); v.currentTime = tm;
    });
  }
  // Videobild "contain" auf Schwarz in die Fläche W × H
  function drawVideo(ctx, vid, W, H) {
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    var s = Math.min(W / vid.videoWidth, H / vid.videoHeight), w = vid.videoWidth * s, h = vid.videoHeight * s;
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(vid, (W - w) / 2, (H - h) / 2, w, h);
  }
  var loadTok = 0;
  async function goFrame(i) {
    if (!F || !V || !V.ready) return;
    i = clamp(i, 0, F.n - 1);
    var tok = ++loadTok; F.idx = i; V.loading = true; updateBar();
    var w8 = [seek(V.vid, tFrame(i))];
    if (V.bake && V.bake.ready && i >= V.bake.a && i <= V.bake.b && bakeFresh()) { V.bake.want = i; w8.push(seek(V.bake.el, bakeTime(i))); }
    await Promise.all(w8);
    if (V && V.bake && V.bake.want === i) V.bake.want = null;
    if (tok !== loadTok || !V) return;
    V.loading = false; updateBar(); markBtns(); need();
  }

  // ---------- I/O-Bereich ----------
  function ioRange() { if (!F) return { a: 0, b: 0 }; var a = F.inF == null ? 0 : F.inF, b = F.outF == null ? F.n - 1 : F.outF; a = clamp(a, 0, F.n - 1); b = clamp(b, a, F.n - 1); return { a: a, b: b }; }
  function ioSet(which) {
    if (!F || !V.ready) return;
    if (which === "in") { F.inF = F.idx; if (F.outF != null && F.outF < F.idx) F.outF = null; }
    else if (which === "out") { F.outF = F.idx; if (F.inF != null && F.inF > F.idx) F.inF = null; }
    else { F.inF = null; F.outF = null; }
    if (F.inF === 0) F.inF = null; if (F.outF === F.n - 1) F.outF = null;
    updateBar(); if (S.tab === "export") updateSide();
  }

  // ---------- Cropper (seit v0.11) ----------
  // Jeder Effekt hat einen eigenen Bereich (it.crop), dazu gibt es einen Master-Bereich (S.master) für die ganze Kette.
  // Ein Bereich ist ein freies Rechteck, Mitte und Größe als Anteil der Bildbreite und -höhe, mit Keyframes über die Zeit:
  // { on, inv, feather, smooth, cur: { x, y, w, h }, keys: [{ t, x, y, w, h }] }
  function newCrop() { return { on: false, inv: false, feather: 0, smooth: 35, cur: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, keys: [] }; }
  function cropFix(r) { var w = clamp(r.w, 0.02, 1), h = clamp(r.h, 0.02, 1); return { x: clamp(r.x, w / 2, 1 - w / 2), y: clamp(r.y, h / 2, 1 - h / 2), w: w, h: h }; }
  function cropInterp(cr, tm) {
    var k = cr.keys;
    if (!k.length) return cr.cur;
    if (tm <= k[0].t) return k[0];
    if (tm >= k[k.length - 1].t) return k[k.length - 1];
    var lo = 0, hi = k.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (k[mid].t <= tm) lo = mid; else hi = mid; }
    var a = k[lo], b = k[hi], f = (tm - a.t) / ((b.t - a.t) || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f };
  }
  function cropAt(cr, tm) {
    if (V && V.cdrag && V.cdrag.cr === cr) return V.cdrag.r;   // beim Ziehen gilt, was die Maus gerade zeigt
    var wd = cr.smooth / 100 * 0.4;
    if (!cr.keys.length || wd <= 0) return cropFix(cropInterp(cr, tm));
    var o = { x: 0, y: 0, w: 0, h: 0 }, n = 0;
    for (var i = -4; i <= 4; i++) { var q = cropInterp(cr, tm + wd * i / 4), wt = 5 - Math.abs(i); o.x += q.x * wt; o.y += q.y * wt; o.w += q.w * wt; o.h += q.h * wt; n += wt; }
    return cropFix({ x: o.x / n, y: o.y / n, w: o.w / n, h: o.h / n });
  }
  function cropSetKey(cr, tm, r) {
    var k = cr.keys, i = k.findIndex(function (q) { return Math.abs(q.t - tm) < 1 / 120; }), nk = { t: tm, x: r.x, y: r.y, w: r.w, h: r.h };
    if (i >= 0) k[i] = nk; else { k.push(nk); k.sort(function (a, b) { return a.t - b.t; }); }
  }
  function cropRecord(cr, tm, r) {   // Aufnahme wie bei EZ Crop: ersetzt nur die Keyframes seit dem letzten aufgenommenen Zeitpunkt
    var prev = V.recPrev; if (prev == null || tm < prev) prev = tm - 1e-3;
    cr.keys = cr.keys.filter(function (q) { return !(q.t > prev && q.t <= tm + 1e-4); });
    cr.keys.push({ t: tm, x: r.x, y: r.y, w: r.w, h: r.h }); cr.keys.sort(function (a, b) { return a.t - b.t; });
    V.recPrev = tm;
  }
  function cropOf(key) { if (key === "m") return S.master; var it = findIt(+key); return it ? it.crop : null; }
  // Maske des Bereichs zeichnen und anwenden: innen das Ergebnis (res), außen das Bild davor (base)
  function cropApply(base, res, cr, B, info) {
    var w = base.width, h = base.height, r = cropAt(cr, info.t);
    if (!B.m || B.m.width !== w || B.m.height !== h) { B.m = canvas(w, h); B.e = canvas(w, h); B.f = canvas(w, h); }
    var mx = B.m.getContext("2d"), fe = cr.feather * w / 1920;
    mx.setTransform(1, 0, 0, 1, 0, 0); mx.globalCompositeOperation = "source-over"; mx.clearRect(0, 0, w, h);
    mx.filter = fe > 0.3 ? "blur(" + fe.toFixed(1) + "px)" : "none"; mx.fillStyle = "#fff";
    var rx = (r.x - r.w / 2) * w, ry = (r.y - r.h / 2) * h, rw = r.w * w, rh = r.h * h;
    if (cr.inv) { mx.fillRect(-fe * 3, -fe * 3, w + fe * 6, h + fe * 6); mx.filter = "none"; mx.globalCompositeOperation = "destination-out"; mx.filter = fe > 0.3 ? "blur(" + fe.toFixed(1) + "px)" : "none"; mx.fillRect(rx, ry, rw, rh); }
    else mx.fillRect(rx, ry, rw, rh);
    mx.filter = "none"; mx.globalCompositeOperation = "source-over";
    var o = base === B.e || res === B.e ? (base === B.f || res === B.f ? null : B.f) : B.e, ox = o.getContext("2d");
    ox.globalAlpha = 1; ox.globalCompositeOperation = "copy"; ox.drawImage(res, 0, 0);
    ox.globalCompositeOperation = "destination-in"; ox.drawImage(B.m, 0, 0);
    ox.globalCompositeOperation = "destination-over"; ox.drawImage(base, 0, 0);
    ox.globalCompositeOperation = "source-over";
    return o;
  }

  // ---------- Effektkette ----------
  // Läuft in der Reihenfolge der Liste. Drei Puffer: A (Eingang), B (Ausgang des Effekts), C (für den Mix).
  var GENC = 0;
  function chainBuffers(store, w, h) {
    if (!store.a || store.a.width !== w || store.a.height !== h) { store.a = canvas(w, h); store.b = canvas(w, h); store.c = canvas(w, h); store.gen = ++GENC; }
    return store;
  }
  // Zustand eines Effekts verwerfen (Vorschau "st", Export "stx"), Effekte mit dispose() geben dabei Speicher frei
  function dropState(it, key) {
    var d = REG[it.id], keys = key ? [key] : ["st", "stx"];
    keys.forEach(function (k) { if (it[k] && d && d.dispose) { try { d.dispose(it[k]); } catch (e) { console.error(e); } } it[k] = null; it[k + "G"] = null; });
  }
  // inp: Canvas mit dem Videobild (Größe w × h). Gibt das Canvas mit dem Ergebnis zurück.
  // An/Aus-Keyframes (seit v0.15): it.keys = [{ t, on }], sortiert. Ein Keyframe gilt ab seiner Zeit; vor dem ersten gilt das Gegenteil des ersten.
  function keyOn(it, tm) {
    var k = it.keys; if (!k || !k.length) return true;
    var on = !k[0].on; for (var i = 0; i < k.length; i++) { if (k[i].t <= tm + 1e-6) on = k[i].on; else break; } return on;
  }
  function keyAt(it, tm) { var tol = 0.5 / fps(); return (it.keys || []).findIndex(function (q) { return Math.abs(q.t - tm) < tol; }); }
  function keySet(it, on) {
    var tm = tFrame(F.idx), i = keyAt(it, tm); it.keys = it.keys || [];
    if (on === null) { if (i >= 0) it.keys.splice(i, 1); }
    else if (i >= 0) it.keys[i].on = on; else { it.keys.push({ t: tm, on: on }); it.keys.sort(function (a, b) { return a.t - b.t; }); }
    updateSide(); drawStrip(); need();
  }
  function runChain(inp, store, info) {
    var w = inp.width, h = inp.height, B = chainBuffers(store, w, h), cur = inp, outs = [B.a, B.b, B.c], k = 0;
    var gap = store.lastFrame == null ? 0 : info.frame - store.lastFrame, same = gap === 0 && store.lastFrame != null, cont = gap >= 1 && gap <= 4;
    store.lastFrame = info.frame;
    S.chain.forEach(function (it) {
      var def = REG[it.id]; if (!def || !it.on || it.mix <= 0) return;
      var key = info.export ? "stx" : "st";
      if (!keyOn(it, info.t)) { it[key + "P"] = true; return; }   // per Keyframe aus: Bild läuft unverändert durch
      var pause = it[key + "P"]; it[key + "P"] = false;   // nach einer Pause neu ansetzen (kein Schweif von früher)
      if (!it[key] || it[key + "G"] !== B.gen) { dropState(it, key); it[key] = {}; it[key + "G"] = B.gen; if (def.init) try { def.init(it[key], { w: w, h: h, scale: w / 1920, util: util }); } catch (e) { console.error(e); } }
      var dst = outs[k % 3] === cur ? outs[(k + 1) % 3] : outs[k % 3];
      var dx = dst.getContext("2d"); dx.setTransform(1, 0, 0, 1, 0, 0); dx.globalAlpha = 1; dx.globalCompositeOperation = "source-over"; dx.filter = "none"; dx.clearRect(0, 0, w, h);
      try {
        def.render({ src: cur, dst: dst, w: w, h: h, scale: w / 1920, t: info.t, frame: info.frame, fps: fps(), p: it.p, state: it[key], cont: cont && !pause, gap: gap, same: same && !pause, export: !!info.export, after: !!info.after, util: util });
      } catch (e) { console.error("WeFX " + it.id, e); return; }
      if (it.mix < 100) {   // Mix: Ergebnis mit dem Bild davor mischen
        var mixc = [B.a, B.b, B.c].filter(function (c) { return c !== cur && c !== dst; })[0], mx = mixc.getContext("2d");
        mx.globalAlpha = 1; mx.globalCompositeOperation = "copy"; mx.drawImage(cur, 0, 0); mx.globalCompositeOperation = "source-over";
        mx.globalAlpha = it.mix / 100; mx.drawImage(dst, 0, 0); mx.globalAlpha = 1; dst = mixc;
      }
      if (it.crop && it.crop.on) dst = cropApply(cur, dst, it.crop, B, info);   // Bereich: nur dort wirkt der Effekt
      cur = dst; k++;
    });
    if (S.master.on && cur !== inp) cur = cropApply(inp, cur, S.master, B, info);   // Master-Bereich: außerhalb bleibt das Original
    return cur;
  }
  function addFx(id) {
    var def = REG[id]; if (!def) return;
    S.chain.forEach(function (it) { it.open = false; });
    S.chain.push({ uid: ++uidN, id: id, on: true, open: true, mix: 100, p: defaults(def), crop: newCrop(), keys: [] });
    updateSide(); need();
  }
  function findIt(uid) { for (var i = 0; i < S.chain.length; i++) if (S.chain[i].uid === uid) return S.chain[i]; return null; }
  function moveIt(uid, to) {
    var i = S.chain.findIndex(function (it) { return it.uid === uid; }); if (i < 0) return;
    to = clamp(to, 0, S.chain.length - 1); if (to === i) return;
    var it = S.chain.splice(i, 1)[0]; S.chain.splice(to, 0, it); need();
  }

  // ---------- Darstellung ----------
  var raf = 0;
  function need() { if (V) V.need = true; }
  function layout() {
    if (!V || !F || !F.vw || !V.cv) return;
    var desk = V.root.querySelector("#wx-desk"), aw = desk.clientWidth - 20, ah = desk.clientHeight - 20, sc = Math.min(aw / F.ow, ah / F.oh);
    var cw = Math.max(50, Math.floor(F.ow * sc)), ch = Math.max(50, Math.floor(F.oh * sc)), dpr = window.devicePixelRatio || 1;
    V.cv.style.width = cw + "px"; V.cv.style.height = ch + "px";
    V.cv.width = Math.round(cw * dpr); V.cv.height = Math.round(ch * dpr);
    // Live-Vorschau rechnet höchstens mit 854, 1280 oder 1920 px Breite (Hochkant: Höhe), je nach Einstellung „Vorschau“
    var cap = PQ[S.pq], pw = Math.min(S.pq === 2 ? F.ow : V.cv.width, F.ow, F.ow >= F.oh ? cap : Math.round(cap * F.ow / F.oh));
    V.pw = Math.max(2, pw); V.ph = Math.max(2, Math.round(pw * F.oh / F.ow));
    var side = V.root.querySelector("#wx-side");
    if (side) side.style.maxHeight = window.innerWidth >= 1100 ? Math.max(360, V.root.querySelector(".wx-deskbox").offsetHeight) + "px" : "";
    drawStrip(); need();
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!V || !F || !V.ready) return;
    if (V.playing) {
      var tm = playTime(), k = Math.min(F.n - 1, Math.floor(tm * fps())), bk = V.psrc !== V.vid;
      if (bk && !bakeShows(k)) { toLive(tm); bk = false; }   // Bake wurde durch eine Änderung ungültig: live weiterspielen
      if (V.psrc.ended || F.outF != null && k > F.outF || bk && k > V.bake.b) { stopPlay(); return; }
      if (k !== F.idx) { F.idx = k; updateBar(true); }
      if (V.cdrag && tm - (V.lastRec || -1) >= 1 / 30) { cropRecord(V.cdrag.cr, tm, V.cdrag.r); V.lastRec = tm; V.cdrag.rec = true; }
      if (k !== V.shown || V.need || V.cdrag) { V.shown = k; V.need = false; render(tm, k); }   // Effekte mit Gedächtnis brauchen jeden Frame genau einmal
      return;
    }
    if (V.need && !V.loading) { V.need = false; V.shown = F.idx; render(tFrame(F.idx), F.idx); }
  }
  function render(tm, frame) {
    bakeUI();
    if (bakeShows(frame) && (V.playing || bakeAt(frame))) {   // gebackenes Video zeigen
      var bx = V.cv.getContext("2d"); bx.imageSmoothingQuality = "high"; bx.drawImage(V.bake.el, 0, 0, V.cv.width, V.cv.height);
      if (V.editCrop) drawCropUI(bx, tm);
      return;
    }
    var pv = V.pv || (V.pv = canvas(V.pw, V.ph));
    if (pv.width !== V.pw || pv.height !== V.ph) { pv.width = V.pw; pv.height = V.ph; }
    drawVideo(pv.getContext("2d"), V.vid, V.pw, V.ph);
    var out = V.peek || V.allOff ? pv : runChain(pv, V.store || (V.store = {}), { t: tm, frame: frame });
    var x = V.cv.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(out, 0, 0, V.cv.width, V.cv.height);
    if (V.editCrop) drawCropUI(x, tm);
  }
  // ---------- Baken (seit v0.12) ----------
  // Der I/O-Bereich wird einmal in Full HD gerechnet (wie der Export) und als Video im Speicher gehalten.
  // Solange sich an Effekten, Bereichen, Bildrate und I/O nichts ändert, zeigt und spielt die Vorschau dieses Video.
  function bakeSig() {
    var io = ioRange();
    return JSON.stringify([S.chain.map(function (it) { return [it.id, it.on, it.mix, it.p, it.crop, it.keys || []]; }), S.master, S.fpsI, io.a, io.b, S.fmt], function (k, v) { return v && typeof v === "object" && v.wxId ? v.wxId : v; });   // Analyse-Daten nur über ihre Kennung
  }
  function bakeFresh() { return !!(V && V.bake && V.bake.sig === bakeSig()); }
  function bakeShows(frame) { var b = V.bake; return !!(b && b.ready && !V.peek && !V.allOff && frame >= b.a && frame <= b.b && bakeFresh()); }
  function bakeTime(frame) { return (frame - V.bake.a + 0.5) / fps(); }
  // Steht das gebackene Video auf diesem Frame? Wenn nicht, dorthin springen und danach neu zeichnen.
  function bakeAt(frame) {
    var el = V.bake.el, tm = bakeTime(frame);
    if (Math.abs(el.currentTime - tm) < 0.45 / fps() && !el.seeking) return true;
    if (V.bake.want !== frame) { V.bake.want = frame; seek(el, tm).then(function () { if (V && V.bake && V.bake.el === el) { V.bake.want = null; need(); } }); }
    return false;
  }
  function dropBake() {
    if (!V || !V.bake) return;
    var b = V.bake; V.bake = null;
    if (V.playing && V.psrc === b.el) toLive(playTime());
    b.el.pause(); b.el.removeAttribute("src"); b.el.load(); URL.revokeObjectURL(b.url);
    bakeUI(true); drawStrip(); need();
  }
  function setBake(r) {
    dropBake();
    var el = document.createElement("video"), url = URL.createObjectURL(r.blob);
    el.muted = true; el.playsInline = true; el.preload = "auto"; el.src = url;
    V.bake = { sig: r.sig, a: r.a, b: r.b, mbit: r.mbit, audio: r.audio, blob: r.blob, url: url, el: el, ready: false, want: null };
    el.addEventListener("loadeddata", function () { if (V && V.bake && V.bake.el === el) { V.bake.ready = true; bakeUI(true); drawStrip(); need(); } }, { once: true });
    bakeUI(true); drawStrip();
  }
  // Knopf und Status unter dem Player, nur neu zeichnen, wenn sich etwas geändert hat
  function bakeUI(force) {
    if (!V || !F) return;
    var box = V.root.querySelector("#wx-bake"); if (!box) return;
    var st = V.baking ? "run" : !V.bake ? "none" : bakeFresh() ? (V.bake.ready ? "ok" : "load") : "old";
    var key = st + (st === "ok" ? V.bake.a + "-" + V.bake.b : "") + (busy ? "b" : "");
    if (!force && box.dataset.k === key) return;
    var was = box.dataset.k ? box.dataset.k.slice(0, 2) : ""; box.dataset.k = key;
    var h;
    if (st === "run") h = '<button type="button" class="navbtn wx-bk on" data-wx="cancel">' + t("bakeCancel") + "</button>";
    else h = '<button type="button" class="navbtn wx-bk' + (st === "ok" ? " ok" : "") + '" data-wx="bake" title="' + t("bakeTip") + '"' + (busy || !V.ready ? " disabled" : "") + ">" + t(st === "none" ? "bake" : "bakeNew") + "</button>" +
      (st !== "none" ? '<button type="button" class="wx-ib wx-bkx" data-wx="unbake" title="' + t("bakeDrop") + '" aria-label="' + t("bakeDrop") + '">' + ICO.x + "</button>" : "") +
      (st === "ok" ? '<span class="wx-bks ok">' + fmt(t("bakeOk"), { a: V.bake.a + 1, b: V.bake.b + 1 }) + "</span>" : st === "old" ? '<span class="wx-bks">' + t("bakeOld") + "</span>" : "");
    box.innerHTML = h;
    if (was.slice(0, 2) !== key.slice(0, 2)) drawStrip();
  }
  async function doBake() {
    if (busy || !F || !V.ready) return;
    var r = await renderVideo("bake");
    if (r && V) { setBake(r); note(fmt(t("bakeDone"), { n: r.b - r.a + 1 })); goFrame(clamp(F.idx, r.a, r.b)); }
  }
  // Abspielen: Quelle ist das Originalvideo (live) oder das gebackene Video
  function playTime() { return V.playing && V.psrc && V.psrc !== V.vid ? V.poff + V.psrc.currentTime : V.vid.currentTime; }
  function toLive(tm) {
    var b = V.psrc; if (!b || b === V.vid) return;
    b.pause(); b.muted = true; V.psrc = V.vid; V.poff = 0; if (V.store) V.store.lastFrame = null;
    V.vid.currentTime = tm; V.vid.muted = false;
    var p = V.vid.play(); if (p && p.catch) p.catch(function () { V.vid.muted = true; V.vid.play().catch(function () {}); });
  }

  // Rahmen des Bereichs, der gerade bearbeitet wird: außen abgedunkelt, Griffe an Ecken und Kanten
  function drawCropUI(x, tm) {
    var cr = cropOf(V.editCrop); if (!cr || !cr.on) return;
    var W = V.cv.width, H = V.cv.height, r = cropAt(cr, tm), dpr = window.devicePixelRatio || 1;
    var rx = (r.x - r.w / 2) * W, ry = (r.y - r.h / 2) * H, rw = r.w * W, rh = r.h * H;
    x.save(); x.fillStyle = "rgba(10,9,8,.5)";
    if (cr.inv) x.fillRect(rx, ry, rw, rh);
    else { x.fillRect(0, 0, W, ry); x.fillRect(0, ry + rh, W, H - ry - rh); x.fillRect(0, ry, rx, rh); x.fillRect(rx + rw, ry, W - rx - rw, rh); }
    var recording = V.cdrag && V.playing;
    x.strokeStyle = recording ? "#F87666" : "#D7D0C8"; x.lineWidth = 2 * dpr; x.setLineDash(cr.inv ? [8 * dpr, 6 * dpr] : []); x.strokeRect(rx, ry, rw, rh); x.setLineDash([]);
    var hs = 9 * dpr; x.fillStyle = recording ? "#F87666" : "#D7D0C8";
    [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]].forEach(function (q) { x.fillRect(rx + rw * q[0] - hs / 2, ry + rh * q[1] - hs / 2, hs, hs); });
    var lab = V.editCrop === "m" ? t("masterH") : (function () { var it = findIt(+V.editCrop), d = it && REG[it.id]; return t("cropH") + " · " + (d ? tl(d.name) : ""); })();
    if (recording) lab = "● " + t("rec") + " · " + lab;
    x.font = "600 " + Math.round(12 * dpr) + "px " + getComputedStyle(document.body).fontFamily; var tw = x.measureText(lab).width + 14 * dpr;
    x.fillStyle = recording ? "#F87666" : "#0A0908"; x.fillRect(rx, Math.max(0, ry - 24 * dpr), tw, 22 * dpr);
    x.fillStyle = recording ? "#0A0908" : "#D7D0C8"; x.textBaseline = "middle"; x.fillText(lab, rx + 7 * dpr, Math.max(0, ry - 24 * dpr) + 11 * dpr);
    x.restore();
  }
  function drawStrip() {
    if (!V || !F) return;
    var c = V.root.querySelector("#wx-strip"); if (!c) return;
    var w = c.clientWidth, dpr = window.devicePixelRatio || 1;
    c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.round(10 * dpr);
    var x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height);
    var ec = V.editCrop && cropOf(V.editCrop);
    if (ec && ec.keys.length && F.dur) { x.fillStyle = "#95A78D"; ec.keys.forEach(function (q) { x.fillRect(Math.floor(q.t / F.dur * c.width), 0, Math.max(1, Math.round(dpr)), c.height); }); }
    S.chain.forEach(function (it) {   // Marker aufgeklappter Effekte als Sand-Striche, An/Aus-Keyframes grün/rot (seit v0.15)
      var d = REG[it.id]; if (!it.open || !d || !F.dur) return;
      (it.keys || []).forEach(function (q) { x.fillStyle = q.on ? "#95C98D" : "#F87666"; x.fillRect(Math.floor(q.t / F.dur * c.width) - Math.round(dpr), 0, Math.max(3, Math.round(3 * dpr)), c.height); });
      d.params.forEach(function (q) { if (q.type !== "marks" || !Array.isArray(it.p[q.k])) return; x.fillStyle = "#C8C6AF"; it.p[q.k].forEach(function (m) { x.fillRect(Math.floor(m / F.dur * c.width) - Math.round(dpr), 0, Math.max(2, Math.round(2 * dpr)), c.height); }); });
    });
    if (F.inF != null || F.outF != null) {
      var fw = c.width / F.n, io = ioRange(), lw = Math.max(2, Math.round(2 * dpr));
      x.fillStyle = "rgba(248,118,102,.6)"; x.fillRect(Math.floor(io.a * fw), 0, Math.ceil((io.b - io.a + 1) * fw), c.height);
      x.fillStyle = "#F87666"; x.fillRect(Math.floor(io.a * fw), 0, lw, c.height); x.fillRect(Math.ceil((io.b + 1) * fw) - lw, 0, lw, c.height);
    }
    if (V.bake && F.n) {   // gebackener Bereich: Salbei = aktuell, gestrichelt = veraltet
      var bfw = c.width / F.n, bh = Math.max(2, Math.round(c.height * 0.5)), fr0 = bakeFresh();
      x.fillStyle = fr0 ? "#95A78D" : "rgba(215,208,200,.35)";
      if (fr0) x.fillRect(Math.floor(V.bake.a * bfw), c.height - bh, Math.ceil((V.bake.b - V.bake.a + 1) * bfw), bh);
      else for (var q0 = Math.floor(V.bake.a * bfw), q1 = Math.ceil((V.bake.b + 1) * bfw); q0 < q1; q0 += 6 * dpr) x.fillRect(q0, c.height - bh, Math.min(3 * dpr, q1 - q0), bh);
    }
  }

  // ---------- Abspielen ----------
  function startPlay() {
    if (!F || !V.ready || V.playing) return;
    var io = ioRange(); if (F.idx < io.a || F.idx >= io.b) F.idx = io.a;
    if (V.store) V.store.lastFrame = null;
    var bk = bakeShows(F.idx) && F.idx < V.bake.b, src = bk ? V.bake.el : V.vid;
    V.psrc = src; V.poff = bk ? V.bake.a / fps() : 0; V.playing = true;
    src.currentTime = bk ? (F.idx - V.bake.a) / fps() : F.idx / fps(); src.muted = false;
    var p = src.play(); if (p && p.catch) p.catch(function () { src.muted = true; src.play().catch(function () {}); });
    updateBar();
  }
  function stopPlay() {
    if (!V || !V.playing) return;
    var tm = playTime(), src = V.psrc || V.vid;
    V.playing = false; src.pause(); src.muted = true; V.psrc = null; V.vid.pause();
    goFrame(Math.min(F.n - 1, Math.floor(tm * fps())));
  }

  // ---------- Export ----------
  var busy = false, cancelReq = false;
  function exportCtx() { return { store: {} }; }
  async function exportFrame() {
    if (!F || !V.ready || busy) return;
    if (V.playing) stopPlay();
    var D = outDims(false), W = D.w, H = D.h, i = F.idx, base = canvas(W, H);
    try {
      var ev = await openVideo(); await seek(ev, tFrame(i)); drawVideo(base.getContext("2d"), ev, W, H); closeVideo(ev);
      var out = runChain(base, exportCtx().store, { t: tFrame(i), frame: i, export: true });
      var blob = await new Promise(function (res) { out.toBlob(res, "image/png"); }); if (!blob) throw new Error("PNG");
      var num = String(i + 1); while (num.length < String(F.n).length) num = "0" + num;
      download(blob, F.name + "-wefx-frame-" + num + ".png", 4000);
      note(fmt(t("frameDone"), { i: i + 1, w: W, h: H }));
    } catch (e) { note(fmt(t("failed"), { e: e && e.message || e })); }
  }
  function openVideo() {
    var ev = document.createElement("video"); ev.muted = true; ev.playsInline = true; ev.preload = "auto"; ev.src = F.url;
    return new Promise(function (res, rej) { ev.onloadeddata = function () { res(ev); }; ev.onerror = function () { rej(new Error("video")); }; });
  }
  function closeVideo(ev) { ev.removeAttribute("src"); ev.load(); }
  function download(blob, name, ms) {
    var url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, ms);
  }
  function loadMuxer() {
    if (window.Mp4Muxer) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "mp4-muxer.js"; s.onload = res; s.onerror = function () { rej(new Error("mp4-muxer.js")); }; document.head.appendChild(s); });
  }
  // Ausgabegröße: Full HD oder 4K (seit v0.14), Lage nach Format (wie das Video, quer oder hoch). Baken rechnet immer in Full HD.
  function outDims(bake) { var k = !bake && S.res === "4k" ? 2 : 1; return { w: F.ow * k, h: F.oh * k }; }
  function recBr(res, f) { return res === "4k" ? (f > 30 ? [53, 68] : [35, 45]) : (f > 30 ? [12, 20] : [8, 16]); }   // empfohlene Bitrate (Mbit/s) wie YouTube
  // Seit v0.14 wie EZ Crop: je Profil zuerst der Hardware-Encoder, dann Software. 4K braucht H.264-Level 5.1/5.2.
  // Seit v0.14.2: zuerst konstante Bitrate (CBR) – Hardware-Encoder (z. B. NVIDIA) blieben im variablen Modus bei 4K/60 weit unter der Vorgabe.
  async function pickVideoCodec(w, h, br, f, swOnly) {
    var big = w * h > 2304 * 1296, list = big ? [["avc1.640034", 240e6], ["avc1.640033", 240e6], ["avc1.4d0033", 240e6], ["avc1.42e033", 240e6]]
      : [["avc1.64002a", 62.5e6], ["avc1.4d002a", 50e6], ["avc1.42e02a", 50e6], ["avc1.640028", 25e6], ["avc1.4d0028", 20e6], ["avc1.42e028", 20e6]];
    for (var i = 0; i < list.length; i++) {
      for (var hw = swOnly ? 1 : 0; hw < 2; hw++) for (var md = 0; md < 2; md++) {
        var cfg = { codec: list[i][0], width: w, height: h, bitrate: Math.min(br, list[i][1]), bitrateMode: md ? "variable" : "constant", framerate: f, latencyMode: "quality", avc: { format: "avc" } };
        cfg.hardwareAcceleration = hw === 0 ? "prefer-hardware" : swOnly ? "prefer-software" : "no-preference";
        try { var r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) {}
      }
    }
    return null;
  }
  async function readAudio() {
    try { var ab = await F.file.arrayBuffer(), ctx = new OfflineAudioContext(2, 48000, 48000); return await ctx.decodeAudioData(ab).catch(function () { return null; }); }
    catch (e) { return null; }
  }
  async function pickAudio(ch) {
    var opts = [["mp4a.40.2", "aac", 192000], ["opus", "opus", 160000]];
    for (var i = 0; i < opts.length; i++) {
      var cfg = { codec: opts[i][0], sampleRate: 48000, numberOfChannels: ch, bitrate: opts[i][2] };
      try { if (typeof AudioEncoder !== "undefined" && (await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg: cfg, mux: opts[i][1] }; } catch (e) {}
    }
    return null;
  }
  function roomIn(c, limit) {
    if (c.encodeQueueSize <= limit && !(c.decodeQueueSize > limit)) return null;
    return new Promise(function (res) { var done = function () { c.removeEventListener("dequeue", done); clearTimeout(to); res(); }, to = setTimeout(done, 30); c.addEventListener("dequeue", done); });
  }

  // ---------- Schnelles Lesen (seit v0.14, aus EZ Crop v0.41 übernommen) ----------
  // MP4/MOV: Probentabelle der Videospur lesen und die Bilder am Stück mit dem VideoDecoder entschlüsseln, statt für jedes Bild im <video> zu springen.
  function fourcc(dv, a) { return String.fromCharCode(dv.getUint8(a), dv.getUint8(a + 1), dv.getUint8(a + 2), dv.getUint8(a + 3)); }
  function walkBoxes(dv, a, b, cb) {
    while (a + 8 <= b) {
      var sz = dv.getUint32(a), ty = fourcc(dv, a + 4), hl = 8;
      if (sz === 1) { sz = dv.getUint32(a + 8) * 4294967296 + dv.getUint32(a + 12); hl = 16; } else if (sz === 0) sz = b - a;
      if (sz < hl || a + sz > b) break;
      cb(ty, a + hl, a + sz); a += sz;
    }
  }
  function hex2(n) { return (n < 16 ? "0" : "") + n.toString(16); }
  function codecString(fmt, cfgBox, dv) {
    if (!cfgBox) return null;
    var a = cfgBox[0];
    if (fmt === "avc1" || fmt === "avc3") return fmt + "." + hex2(dv.getUint8(a + 1)) + hex2(dv.getUint8(a + 2)) + hex2(dv.getUint8(a + 3));
    if (fmt === "hvc1" || fmt === "hev1") {
      var p = dv.getUint8(a + 1), space = p >> 6, tier = (p >> 5) & 1, prof = p & 31, compat = dv.getUint32(a + 2), rev = 0;
      for (var i = 0; i < 32; i++) if (compat & (1 << i)) rev |= 1 << (31 - i);
      var cons = []; for (var k = 0; k < 6; k++) cons.push(dv.getUint8(a + 6 + k));
      while (cons.length && cons[cons.length - 1] === 0) cons.pop();
      return fmt + "." + ["", "A", "B", "C"][space] + prof + "." + (rev >>> 0).toString(16) + "." + (tier ? "H" : "L") + dv.getUint8(a + 12) + cons.map(function (c) { return "." + c.toString(16); }).join("");
    }
    if (fmt === "vp09") return "vp09." + hex2(dv.getUint8(a + 4)).replace(/^0?/, "0").slice(-2) + "." + hex2(dv.getUint8(a + 5)) + "." + hex2(dv.getUint8(a + 6) >> 4);
    if (fmt === "av01") { var x = dv.getUint8(a + 1), y = dv.getUint8(a + 2); return "av01." + (x >> 5) + "." + hex2(x & 31) + ((y & 128) ? "H" : "M") + "." + ((y & 64) ? ((y & 32) ? "12" : "10") : "08"); }
    return null;
  }
  async function mp4Index(file) {
    var size = file.size, off = 0, moov = null;
    while (off + 8 <= size) {
      var h = new DataView(await file.slice(off, Math.min(size, off + 16)).arrayBuffer());
      var sz = h.getUint32(0), ty = fourcc(h, 4), hl = 8;
      if (sz === 1 && h.byteLength >= 16) { sz = h.getUint32(8) * 4294967296 + h.getUint32(12); hl = 16; } else if (sz === 0) sz = size - off;
      if (sz < hl) return null;
      if (ty === "moov") { if (sz > 300e6) return null; moov = new DataView(await file.slice(off + hl, off + sz).arrayBuffer()); break; }
      off += sz;
    }
    if (!moov) return null;
    var dv = moov, movieTs = 1000, vt = null, at = null;
    walkBoxes(dv, 0, dv.byteLength, function (ty, a) { if (ty === "mvhd") movieTs = dv.getUint8(a) === 1 ? dv.getUint32(a + 20) : dv.getUint32(a + 12); });
    walkBoxes(dv, 0, dv.byteLength, function (ty, a, b) {
      if (ty !== "trak") return;
      var T = { kind: "", ts: 0, rot: 0, elst: null, stsd: null, stts: null, ctts: null, stsc: null, stsz: null, stco: null, co64: false, stss: null };
      function deep(t2, a2, b2) {
        if (t2 === "mdia" || t2 === "minf" || t2 === "stbl" || t2 === "edts") walkBoxes(dv, a2, b2, deep);
        else if (t2 === "tkhd") {
          var m = a2 + (dv.getUint8(a2) === 1 ? 52 : 40), ma = dv.getInt32(m) / 65536, mb = dv.getInt32(m + 4) / 65536;
          T.rot = ((Math.round(Math.atan2(mb, ma) * 180 / Math.PI / 90) * 90) % 360 + 360) % 360;
        }
        else if (t2 === "hdlr") { var hk = fourcc(dv, a2 + 8); if (!T.kind && (hk === "vide" || hk === "soun")) T.kind = hk; }
        else if (t2 === "mdhd") T.ts = dv.getUint8(a2) === 1 ? dv.getUint32(a2 + 20) : dv.getUint32(a2 + 12);
        else if (t2 === "elst") T.elst = [a2, b2];
        else if (t2 === "stsd") T.stsd = [a2, b2];
        else if (t2 === "stts") T.stts = a2; else if (t2 === "ctts") T.ctts = a2; else if (t2 === "stsc") T.stsc = a2; else if (t2 === "stsz") T.stsz = a2;
        else if (t2 === "stco") T.stco = a2; else if (t2 === "co64") { T.stco = a2; T.co64 = true; } else if (t2 === "stss") T.stss = a2;
      }
      walkBoxes(dv, a, b, deep);
      if (T.kind === "vide" && !vt) vt = T; else if (T.kind === "soun" && !at) at = T;
    });
    if (!vt || !vt.stsd || !vt.stts || !vt.stsc || !vt.stsz || !vt.stco || !vt.ts) return null;
    var e0 = vt.stsd[0] + 8, fmt = fourcc(dv, e0 + 4), eEnd = e0 + dv.getUint32(e0), cw = dv.getUint16(e0 + 32), chh = dv.getUint16(e0 + 34), cfgBox = null;
    walkBoxes(dv, e0 + 86, eEnd, function (ty, a2, b2) { if (/^(avcC|hvcC|vpcC|av1C)$/.test(ty) && !cfgBox) cfgBox = [a2, b2, ty]; });
    var codec = codecString(fmt, cfgBox, dv); if (!codec) return null;
    var desc = cfgBox[2] === "avcC" || cfgBox[2] === "hvcC" ? new Uint8Array(dv.buffer, dv.byteOffset + cfgBox[0], cfgBox[1] - cfgBox[0]).slice() : undefined;
    var n = dv.getUint32(vt.stsz + 8), fix = dv.getUint32(vt.stsz + 4), sizes = new Array(n);
    for (var i = 0; i < n; i++) sizes[i] = fix || dv.getUint32(vt.stsz + 12 + i * 4);
    var nCh = dv.getUint32(vt.stco + 4), chunkOff = new Array(nCh);
    for (var c = 0; c < nCh; c++) chunkOff[c] = vt.co64 ? dv.getUint32(vt.stco + 8 + c * 8) * 4294967296 + dv.getUint32(vt.stco + 12 + c * 8) : dv.getUint32(vt.stco + 8 + c * 4);
    var offs = new Array(n), nSc = dv.getUint32(vt.stsc + 4), si = 0;
    for (var e = 0; e < nSc; e++) {
      var first = dv.getUint32(vt.stsc + 8 + e * 12) - 1, per = dv.getUint32(vt.stsc + 12 + e * 12), last = e + 1 < nSc ? dv.getUint32(vt.stsc + 20 + e * 12) - 1 : nCh;
      for (var ck = first; ck < last && ck < nCh; ck++) { var o = chunkOff[ck]; for (var q = 0; q < per && si < n; q++) { offs[si] = o; o += sizes[si]; si++; } }
    }
    if (si < n) return null;
    var dts = new Array(n), tt = 0, k2 = 0, nSt = dv.getUint32(vt.stts + 4);
    for (var e2 = 0; e2 < nSt; e2++) { var cnt = dv.getUint32(vt.stts + 8 + e2 * 8), dl = dv.getUint32(vt.stts + 12 + e2 * 8); for (var q2 = 0; q2 < cnt && k2 < n; q2++) { dts[k2++] = tt; tt += dl; } }
    for (; k2 < n; k2++) dts[k2] = tt;
    var cto = null;
    if (vt.ctts) {
      cto = new Array(n).fill(0); var nCt = dv.getUint32(vt.ctts + 4), k3 = 0;
      for (var e3 = 0; e3 < nCt; e3++) { var cc = dv.getUint32(vt.ctts + 8 + e3 * 8), ov = dv.getInt32(vt.ctts + 12 + e3 * 8); for (var q3 = 0; q3 < cc && k3 < n; q3++) cto[k3++] = ov; }
    }
    var key = null;
    if (vt.stss) { key = new Uint8Array(n); var nSs = dv.getUint32(vt.stss + 4); for (var e4 = 0; e4 < nSs; e4++) { var ki = dv.getUint32(vt.stss + 8 + e4 * 4) - 1; if (ki >= 0 && ki < n) key[ki] = 1; } }
    var shiftS = 0;
    if (vt.elst) {
      var ea = vt.elst[0], ev1 = dv.getUint8(ea) === 1, ne = dv.getUint32(ea + 4), p0 = ea + 8, empty = 0, mt = 0;
      for (var e5 = 0; e5 < ne; e5++) {
        var segD = ev1 ? dv.getUint32(p0) * 4294967296 + dv.getUint32(p0 + 4) : dv.getUint32(p0), mtime = ev1 ? dv.getInt32(p0 + 8) * 4294967296 + dv.getUint32(p0 + 12) : dv.getInt32(p0 + 4);
        p0 += ev1 ? 20 : 12;
        if (mtime === -1) { empty += segD / movieTs; continue; }
        mt = mtime / vt.ts; break;
      }
      shiftS = empty - mt;
    }
    var samples = new Array(n);
    for (var i2 = 0; i2 < n; i2++) samples[i2] = { o: offs[i2], n: sizes[i2], pts: Math.round(((dts[i2] + (cto ? cto[i2] : 0)) / vt.ts + shiftS) * 1e6), key: key ? key[i2] === 1 : true };
    var aud = null;
    if (at && at.stsd) { var ae = at.stsd[0] + 8, ach = dv.getUint16(ae + 24); aud = { ch: ach >= 1 && ach <= 16 ? ach : 2 }; }
    return { v: { codec: codec, desc: desc, cw: cw, ch: chh, rot: vt.rot, samples: samples }, a: aud };
  }
  function chunkReader(file) {
    var buf = null, b0 = 0, b1 = 0, WIN = 16 * 1048576;
    return async function (o, n) {
      if (!buf || o < b0 || o + n > b1) { b0 = o; b1 = Math.min(file.size, o + Math.max(WIN, n)); buf = new Uint8Array(await file.slice(b0, b1).arrayBuffer()); }
      return buf.subarray(o - b0, o - b0 + n);
    };
  }
  async function decoderConfig(ix) {
    var base = { codec: ix.v.codec, codedWidth: ix.v.cw, codedHeight: ix.v.ch };
    if (ix.v.desc) base.description = ix.v.desc;
    var hws = ["prefer-hardware", "no-preference"];
    for (var i = 0; i < hws.length; i++) {
      var cfg = Object.assign({}, base, { hardwareAcceleration: hws[i] });
      try { if ((await VideoDecoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) {}
    }
    return null;
  }
  // Index der geladenen Datei (einmal je Datei), null = schneller Weg geht nicht
  async function fastIndex() {
    if (F.noFast || typeof VideoDecoder === "undefined" || typeof EncodedVideoChunk === "undefined") return null;
    if (F.ix === undefined) { try { F.ix = await mp4Index(F.file); } catch (e) { F.ix = null; } }
    var ix = F.ix; if (!ix) return null;
    var rw = ix.v.rot % 180 ? ix.v.ch : ix.v.cw, rh = ix.v.rot % 180 ? ix.v.cw : ix.v.ch;   // Drehung muss zur Bildgröße des Players passen
    if (!rw || !rh || Math.abs(rw / rh - F.vw / F.vh) > 0.03 * (F.vw / F.vh)) return null;
    return ix;
  }
  // Quellbild (VideoFrame mit Drehung oder <video>) "contain" auf Schwarz in die Fläche W × H
  function drawSrc(x, src, W, H, rot) {
    if (!src.displayWidth) { drawVideo(x, src, W, H); return; }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    var fw = src.displayWidth, fh = src.displayHeight, dw = rot % 180 ? fh : fw, dh = rot % 180 ? fw : fh, s = Math.min(W / dw, H / dh);
    x.imageSmoothingQuality = "high"; x.translate(W / 2, H / 2); if (rot) x.rotate(rot * Math.PI / 180);
    x.drawImage(src, -fw * s / 2, -fh * s / 2, fw * s, fh * s); x.setTransform(1, 0, 0, 1, 0, 0);
  }
  function retryErr(kind) { var e = new Error("retry-" + kind); e.wxRetry = kind; return e; }
  // Alle Bilder i = 0 … n−1 ab Frame i0 der Reihe nach liefern: ctx.frame(i, quelle, drehung). Schneller Weg, sonst Springen im <video>.
  // Gibt true zurück, wenn der schnelle Weg lief. Wirft bei Fehlern mitten im schnellen Weg (Aufrufer startet dann über den alten Weg neu).
  async function eachFrame(ctx) {
    var ix = await fastIndex();
    if (ix && await framesDecoded(ix, ctx)) return true;
    await framesSeek(ctx); return false;
  }
  async function framesDecoded(ix, ctx) {
    var cfg = await decoderConfig(ix); if (!cfg) return false;
    var S2 = ix.v.samples, rot = ix.v.rot, n = ctx.n, EPS = 120;
    var tOut = function (i) { return Math.round(tFrame(ctx.i0 + i) * 1e6); };
    var t0 = tOut(0), tl = tOut(n - 1), firstI = -1, lastI = 0;
    for (var i = 0; i < S2.length; i++) { if (S2[i].pts <= t0 + EPS && (firstI < 0 || S2[i].pts > S2[firstI].pts)) firstI = i; if (S2[i].pts <= tl + EPS) lastI = i; }
    if (firstI < 0) firstI = 0;
    var start = firstI; while (start > 0 && !S2[start].key) start--;
    lastI = Math.min(S2.length - 1, Math.max(lastI, firstI) + 4);
    var outQ = [], wake = null, decErr = null, flushed = false, flushDone = false;
    var ping = function () { if (wake) { var w = wake; wake = null; w(); } };
    // Zeitstempel der entschlüsselten Bilder selbst vergeben (Hardware-Decoder liefern sie nicht immer zuverlässig): jedes bekommt das kleinste offene pts
    var pend = [];
    var stampOf = function (f) {
      var ts = f.timestamp, j = -1;
      for (var q = 0; q < pend.length && q < 16; q++) if (Math.abs(pend[q] - ts) <= 1000) { j = q; break; }
      if (j >= 0) return pend.splice(0, j + 1)[j];
      return pend.length ? pend.shift() : ts;
    };
    var dec = new VideoDecoder({ output: function (f) { outQ.push({ f: f, t: stampOf(f) }); ping(); }, error: function (e) { decErr = e; ping(); } });
    dec.addEventListener("dequeue", ping);
    dec.configure(cfg);
    var read = chunkReader(F.file), held = null, oi = 0, si = start;
    var emit = async function (f) { await ctx.frame(oi, f, rot); oi++; };
    try {
      while (oi < n) {
        if (ctx.stop()) break;
        if (decErr) throw decErr;
        if (outQ.length) {
          var f = outQ.shift();
          if (!held && f.t > tOut(oi) + EPS) { while (oi < n && f.t > tOut(oi) + EPS) await emit(f.f); }
          while (held && oi < n && f.t > tOut(oi) + EPS) await emit(held.f);
          if (held) held.f.close(); held = f;
          continue;
        }
        if (si <= lastI) {
          if (dec.decodeQueueSize < 6 && outQ.length < 3) {
            var smp = S2[si], data = await read(smp.o, smp.n);
            dec.decode(new EncodedVideoChunk({ type: smp.key ? "key" : "delta", timestamp: smp.pts, data: data }));
            var pi = pend.length; while (pi > 0 && pend[pi - 1] > smp.pts) pi--; pend.splice(pi, 0, smp.pts);
            si++; continue;
          }
        } else if (!flushed) { flushed = true; dec.flush().then(function () { flushDone = true; ping(); }, function (e) { decErr = decErr || e; ping(); }); }
        else if (flushDone && !outQ.length) break;
        await new Promise(function (res) { wake = res; setTimeout(ping, 50); });
      }
      while (!ctx.stop() && held && oi < n) await emit(held.f);
      if (!ctx.stop() && oi < n) throw new Error("decode");
    } finally {
      if (held) held.f.close(); outQ.forEach(function (f2) { f2.f.close(); });
      try { dec.close(); } catch (e) {}
    }
    return true;
  }
  async function framesSeek(ctx) {
    var ev = await openVideo();
    try {
      for (var i = 0; i < ctx.n; i++) { if (ctx.stop()) break; await seek(ev, tFrame(ctx.i0 + i)); await ctx.frame(i, ev, 0); }
    } finally { closeVideo(ev); }
  }

  // Rendert den I/O-Bereich mit allen Effekten als MP4, für Export (Full HD oder 4K) und Baken (Full HD). Gibt { blob, a, b, sig, … } zurück oder null.
  // Seit v0.14: Bilder per VideoDecoder am Stück (statt Springen), Hardware-Encoder, Ton parallel; bei Problemen automatisch der alte Weg bzw. Software-Encoder.
  async function renderVideo(kind) {
    if (busy || !F || !V.ready) return null;
    var bake = kind === "bake", sig = bakeSig();
    if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") { note(t("noSupport")); return null; }
    stopPlay(); busy = true; cancelReq = false; V.baking = bake; updateSide(); bakeUI();
    var notes = [], venc = null, encErr = null, fastTry = false, retry = null, res = null;
    try {
      await loadMuxer();
      var D = outDims(bake), OW = D.w, OH = D.h, FPS = fps(), br = S.mbit * 1e6, io = ioRange(), i0 = io.a, n = io.b - io.a + 1, us = 1e6 / FPS;
      var vcfg = await pickVideoCodec(OW, OH, br, FPS, !!F.swEnc);
      if (!vcfg) { note(t(OW > 2000 || OH > 2000 ? "no4k" : "noSupport")); return null; }
      var audioP = S.audio ? readAudio() : null, acfg = null, ach = 0, audioKnown = false, audio = null;
      if (S.audio) {
        var ix0 = await fastIndex();
        if (ix0) { if (ix0.a) { ach = Math.min(2, ix0.a.ch); acfg = await pickAudio(ach); } }
        else { audio = await audioP; audioKnown = true; ach = audio ? Math.min(2, audio.numberOfChannels) : 0; acfg = audio ? await pickAudio(ach) : null; }
        if (!acfg) notes.push(t("noAudio"));
      }
      var target = new Mp4Muxer.ArrayBufferTarget();
      var muxer = new Mp4Muxer.Muxer({ target: target, video: { codec: "avc", width: OW, height: OH, frameRate: FPS },
        audio: acfg ? { codec: acfg.mux, sampleRate: 48000, numberOfChannels: ach } : undefined, fastStart: "in-memory", firstTimestampBehavior: "offset" });
      // Zeitstempel der kodierten Bilder selbst vergeben (Liste der geschickten Zeiten); fehlen Bilder, war der Hardware-Encoder schuld → Software
      var sent = [], drop = 0, vBytes = 0, tgt = vcfg.bitrate, hwTry = !F.swEnc;
      // Seit v0.14.2: tatsächliche Bitrate prüfen. Bleibt der (Hardware-)Encoder weit unter der Vorgabe, wird automatisch mit dem Software-Encoder neu exportiert.
      var rateLow = function (frames, lim) { var sec = frames / FPS; return hwTry && sec >= 2 && vBytes * 8 / sec < tgt * lim; };
      venc = new VideoEncoder({ output: function (c, m) { vBytes += c.byteLength;
        var ts = c.timestamp, j = -1;
        for (var q = 0; q < sent.length && q < 64; q++) if (Math.abs(sent[q] - ts) <= 1000) { j = q; break; }
        var use; if (j >= 0) { drop += j; use = sent.splice(0, j + 1)[j]; } else use = sent.length ? sent.shift() : ts;
        muxer.addVideoChunk(c, m, use);
      }, error: function (e) { encErr = e; } });
      venc.configure(vcfg);
      // Ton: kodieren, sobald er gelesen ist – parallel zum Video
      var audioTask = null;
      if (acfg) audioTask = (audioKnown ? Promise.resolve(audio) : audioP).then(async function (buf) {
        if (!buf && !audioKnown) notes.push(t("silentAudio"));
        var aenc = new AudioEncoder({ output: function (c, m) { muxer.addAudioChunk(c, m); }, error: function (e) { encErr = e; } });
        aenc.configure(acfg.cfg);
        var s0 = Math.round(i0 / FPS * 48000), want = Math.round(n / FPS * 48000), total = buf ? Math.min(buf.length, s0 + want) : s0 + want, step = 1024, chans = [];
        if (buf) for (var c2 = 0; c2 < ach; c2++) chans.push(buf.getChannelData(Math.min(c2, buf.numberOfChannels - 1)));
        for (var s = s0; s < total; s += step) {
          if (cancelReq || encErr) break;
          var len = Math.min(step, total - s), ab = new Float32Array(len * ach);
          if (buf) for (var c3 = 0; c3 < ach; c3++) ab.set(chans[c3].subarray(s, s + len), c3 * len);
          var ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: len, numberOfChannels: ach, timestamp: Math.round((s - s0) / 48000 * 1e6), data: ab });
          aenc.encode(ad); ad.close();
          var w = roomIn(aenc, 50); if (w) await w;
        }
        if (!cancelReq && !encErr) await aenc.flush();
        aenc.close();
      });
      var base = canvas(OW, OH), bx = base.getContext("2d", { alpha: false }), store = exportCtx().store, tStart = performance.now();
      S.chain.forEach(function (it) { dropState(it, "stx"); });   // Effekte mit Gedächtnis starten beim Export frisch
      var ctx = {
        i0: i0, n: n, stop: function () { return cancelReq || !!encErr; },
        frame: async function (i, src, rot) {
          var fi = i0 + i; drawSrc(bx, src, OW, OH, rot);
          var out = runChain(base, store, { t: tFrame(fi), frame: fi, export: true });
          var vf = new VideoFrame(out, { timestamp: Math.round(i * us), duration: Math.round(us) });
          sent.push(Math.round(i * us)); venc.encode(vf, { keyFrame: i % FPS === 0 }); vf.close();
          var w = roomIn(venc, 8); if (w) await w;
          if (i === FPS * 3 && rateLow(i + 1 - sent.length, 0.5)) throw retryErr("rate");   // nach 3 s: weniger als die Hälfte → gleich neu
          if (i % 3 === 0) {
            var el = (performance.now() - tStart) / 1000, sp = el > 0.5 ? Math.round((i + 1) / el) : 0;
            note(fmt(t(bake ? "baking" : "working"), { i: i + 1, n: n, p: Math.round(i / n * 100) }) + (sp ? fmt(t("speed"), { f: sp }) : ""));
          }
        }
      };
      var fast = false, ix = await fastIndex();
      if (ix) { fastTry = true; fast = await framesDecoded(ix, ctx); fastTry = false; }
      if (!fast) await framesSeek(ctx);
      if (encErr) throw encErr;
      // Afterglow (seit v0.15): letztes Bild einfrieren, solange ein Effekt noch nachwirkt (z. B. Color Blur: so viele Frames wie seine Länge)
      var extra = 0, tEnd = tFrame(i0 + n - 1);
      if (!bake && !cancelReq) S.chain.forEach(function (it) { var d = REG[it.id]; if (d && d.nachlauf && it.on && it.mix > 0 && keyOn(it, tEnd)) extra = Math.max(extra, d.nachlauf(it.p, FPS) | 0); });
      for (var xa = 0; xa < extra && !cancelReq && !encErr; xa++) {
        var ii = n + xa, fx = i0 + ii, outA = runChain(base, store, { t: tEnd + (xa + 1) / FPS, frame: fx, export: true, after: true });
        var vfa = new VideoFrame(outA, { timestamp: Math.round(ii * us), duration: Math.round(us) });
        sent.push(Math.round(ii * us)); venc.encode(vfa, { keyFrame: ii % FPS === 0 }); vfa.close();
        var wa = roomIn(venc, 8); if (wa) await wa;
      }
      if (extra) { notes.push(fmt(t("afterNote"), { n: extra })); n += extra; }
      if (encErr) throw encErr;
      if (cancelReq) { venc.close(); if (audioTask) await audioTask.catch(function () {}); note(t(bake ? "bakeCancelled" : "cancelled")); return null; }
      await venc.flush(); venc.close();
      drop += sent.length; sent.length = 0;
      if (drop > 0 && !F.swEnc) throw retryErr("sw");
      if (rateLow(n, 0.7)) throw retryErr("rate");   // am Ende: unter 70 % der Vorgabe
      if (audioTask) { note(t("audioW")); await audioTask; }
      if (encErr) throw encErr;
      muxer.finalize();
      var blob = new Blob([target.buffer], { type: "video/mp4" }), secs = (performance.now() - tStart) / 1000;
      if (F.swEnc === "auto") notes.push(t("swRoute")); else if (F.swEnc === "rate") notes.push(t("swRate"));
      var real = vBytes * 8 / (n / FPS) / 1e6; notes.unshift(fmt(t("avgBr"), { m: dec(real, 1), z: S.mbit }));
      V.lastExport = { fast: fast, secs: secs, n: n, w: OW, h: OH, hw: vcfg.hardwareAcceleration || "", codec: vcfg.codec };
      var rt = n / FPS / Math.max(0.01, secs); notes.unshift(fmt(t("took"), { s: dec(secs, 1), x: dec(rt, rt < 1 ? 2 : 1) }));
      res = { blob: blob, a: io.a, b: io.b, sig: sig, mbit: S.mbit, audio: S.audio, res: bake ? "fhd" : S.res, notes: notes };
      return res;
    } catch (e) {
      if (e && e.wxRetry && !cancelReq) { retry = kind; F.swEnc = e.wxRetry === "rate" ? "rate" : "auto"; try { venc.close(); } catch (e2) {} if (e.wxRetry === "rate") note(t("swRateNow")); }
      else if (fastTry && !cancelReq) { retry = kind; F.noFast = "auto"; try { venc.close(); } catch (e2) {} }
      else note(fmt(t("failed"), { e: (e && e.message) || e }));
      return null;
    } finally {
      busy = false; S.chain.forEach(function (it) { dropState(it, "stx"); });   // Speicher der Export-Zustände freigeben
      if (V) { V.baking = false; updateSide(); bakeUI(true); }
      if (retry) { await new Promise(function (r) { setTimeout(r, 0); }); return renderVideo(retry); }   // noch einmal über den sicheren Weg
    }
  }
  async function doExport() {
    if (busy || !F || !V.ready) return;
    if (S.res === "fhd" && bakeFresh() && V.bake.mbit === S.mbit && V.bake.audio === S.audio) {   // aktueller Bake mit gleichen Einstellungen: direkt speichern
      download(V.bake.blob, F.name + "-wefx.mp4", 10000); note(fmt(t("doneBake"), { mb: dec(V.bake.blob.size / 1048576, 1) })); return;
    }
    var r = await renderVideo("export"); if (!r) return;
    download(r.blob, F.name + "-wefx" + (r.res === "4k" ? "-4k" : "") + ".mp4", 10000);
    note([fmt(t("done"), { mb: dec(r.blob.size / 1048576, 1) })].concat(r.notes).join(" "));
  }

  // ---------- Analyse (seit v0.14, z. B. Stabilisierung) ----------
  // Parametertyp "analyze": Knopf „Analysieren“. Der Kern liest das ganze Video Bild für Bild (Bildrate wie eingestellt, Originalbild ohne Effekte)
  // in kleiner Größe und ruft def.analyze = { size, start(p), frame(acc, imageData, i, t), end(acc) → Ergebnis } auf. Das Ergebnis landet in it.p[k].
  var AN = null;   // laufende Analyse { it, k, i, n }
  async function analyzeFx(it, k) {
    var def = REG[it.id]; if (busy || !F || !V.ready || !def || !def.analyze) return;
    stopPlay(); busy = true; cancelReq = false; AN = { uid: it.uid, k: k, i: 0, n: F.n }; updateSide();
    var A = def.analyze, sz = A.size || 320, aw = F.ow >= F.oh ? sz : Math.round(sz * F.ow / F.oh), ah = F.ow >= F.oh ? Math.round(sz * F.oh / F.ow) : sz;
    var cv = canvas(aw, ah), x = cv.getContext("2d", { willReadFrequently: true }), acc = A.start(it.p, { w: aw, h: ah, fps: fps(), n: F.n }), t0 = performance.now(), ok = false;
    try {
      var ctx = { i0: 0, n: F.n, stop: function () { return cancelReq; }, frame: async function (i, src, rot) {
        drawSrc(x, src, aw, ah, rot); A.frame(acc, x.getImageData(0, 0, aw, ah), i, tFrame(i));
        AN.i = i + 1; if (i % 10 === 0) { note(fmt(t("anWork"), { i: i + 1, n: F.n, p: Math.round(i / F.n * 100) })); var pe = V.root.querySelector("#wx-an-" + it.uid); if (pe) pe.textContent = Math.round(i / F.n * 100) + " %"; await new Promise(function (r) { setTimeout(r, 0); }); }
      } };
      try { await eachFrame(ctx); } catch (e) { if (cancelReq) throw e; F.noFast = "auto"; acc = A.start(it.p, { w: aw, h: ah, fps: fps(), n: F.n }); await framesSeek(ctx); }
      if (!cancelReq) { it.p[k] = A.end(acc); if (it.p[k] && typeof it.p[k] === "object") it.p[k].wxId = "an" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); ok = true; }
    } catch (e) { note(fmt(t("failed"), { e: (e && e.message) || e })); }
    finally {
      busy = false; AN = null;
      if (ok) { note(fmt(t("anDone"), { n: F.n, s: dec((performance.now() - t0) / 1000, 1) })); dropState(it); } else if (cancelReq) note(t("anCancel"));
      updateSide(); need();
    }
  }


  // ---------- Oberfläche ----------
  // Gleiches Farbschema wie Frame Painter: Stein #D7D0C8 · Sand #C8C6AF · Schwarz #0A0908, Akzente Salbei #95A78D und Koralle #F87666
  var CSS = [
    ".wx-hint.wx-warn{color:#B3261E;font-weight:600}.wx-hslc{display:flex;gap:6px;flex-wrap:wrap}.wx-hslc button{width:28px;height:28px;border:2px solid transparent;background:var(--c);color:#fff;font:700 14px/1 var(--f-body);cursor:pointer;padding:0}.wx-hslc button[aria-pressed=true]{border-color:var(--ink);outline:2px solid var(--bg);outline-offset:-4px}",
    "body.wx-theme{--bg:#D7D0C8;--head:#D7D0C8;--edge:#D7D0C8;--card:#C8C6AF;--ink:#0A0908;--soft:rgba(10,9,8,.62);--line:rgba(10,9,8,.16);--accent:#F87666;--sage:#95A78D;--shadow:rgba(10,9,8,.25);color-scheme:light}",
    "body.wx-theme .rate,body.wx-theme .back{color:var(--soft)}html.wx-noscroll,html.wx-noscroll body{overflow:hidden}",
    ".wx-ver{display:inline-block;margin-left:10px;padding:2px 8px;border-radius:999px;background:var(--ink);font:600 .75rem var(--f-body);color:var(--bg);vertical-align:middle}",
    ".wx-wrap{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:22px}.wx-deskbox{position:relative;min-width:0}",
    ".wx-desk{position:relative;width:100%;aspect-ratio:16/9;min-height:300px;display:grid;place-items:center;padding:10px;overflow:hidden;background:var(--ink);border-radius:14px}",
    ".wx-desk.tall{aspect-ratio:4/5}.wx-desk.over{outline:3px dashed var(--accent);outline-offset:-10px}.wx-desk canvas{display:block}",
    ".wx-drop{text-align:center;color:var(--bg);display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px}.wx-drop b{font:600 1.4rem/1.2 var(--f-display)}.wx-drop span{color:rgba(215,208,200,.65)}",
    ".wx-pick{font:600 1rem var(--f-body);padding:12px 22px;border:0;border-radius:999px;background:var(--bg);color:var(--ink);cursor:pointer}",
    ".wx-load,.wx-peek{position:absolute;left:14px;top:14px;padding:4px 10px;border-radius:999px;background:rgba(10,9,8,.7);color:var(--bg);font:600 .8rem var(--f-body)}.wx-peek{background:var(--accent);color:var(--ink)}",
    ".wx-bar{display:flex;align-items:center;gap:8px;margin-top:10px;padding:8px 10px;background:var(--ink);border-radius:12px;color:var(--bg)}",
    ".wx-bar .wx-nav{display:grid;place-items:center;min-width:38px;height:36px;font:600 .9rem var(--f-body);padding:0 12px;border:0;border-radius:8px;background:rgba(215,208,200,.1);color:var(--bg);cursor:pointer}",
    ".wx-bar .wx-nav:hover{background:rgba(215,208,200,.2)}.wx-bar .wx-nav[disabled]{opacity:.3;cursor:default}",
    ".wx-bar .wx-play{background:var(--accent);color:var(--ink);min-width:104px}.wx-bar .wx-play:hover{background:#FA8C7E}.wx-bar .wx-play.on{background:var(--sage)}",
    ".wx-bar .wx-fsb svg{width:18px;height:18px}.wx-bar .wx-fsb[aria-pressed=true]{background:var(--sage);color:var(--ink)}",
    ".wx-fr{font:600 .88rem var(--f-body);font-variant-numeric:tabular-nums;min-width:118px;text-align:center}",
    ".wx-tl{flex:1;min-width:160px;display:flex;flex-direction:column;gap:4px}.wx-tl input{width:100%;accent-color:var(--accent);margin:0}.wx-tl canvas{display:block;width:100%;height:8px;border-radius:3px;background:rgba(215,208,200,.14)}",
    ".wx-time{font:600 .84rem var(--f-body);font-variant-numeric:tabular-nums;color:rgba(215,208,200,.7);min-width:92px;text-align:right}",
    ".wx-io{display:flex;gap:4px}.wx-bar .wx-io .wx-nav{min-width:32px;padding:0 8px;font-weight:700}.wx-bar .wx-ioc{color:var(--accent)}.wx-ioc[hidden]{display:none!important}",
    ".wx-bar2{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:10px}.wx-bar2 .navbtn{border-radius:999px;border-color:var(--line)}.wx-bar2 .navbtn:hover{border-color:var(--ink)}",
    ".wx-bar2 .navbtn[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}.wx-other{margin-left:auto}",
    ".wx-bake{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}.wx-bar2 .wx-bk{background:var(--ink);color:var(--bg);border-color:var(--ink);font-weight:600}",
    ".wx-bar2 .wx-bk:hover:not(:disabled):not(.ok):not(.on){background:#2A2826;border-color:#2A2826}.wx-bar2 .wx-bk.ok:hover,.wx-bar2 .wx-bk.on:hover{filter:brightness(1.07)}.wx-bar2 .wx-bk.ok{background:var(--sage);border-color:var(--sage);color:var(--ink)}.wx-bar2 .wx-bk.on{background:var(--accent);border-color:var(--accent);color:var(--ink)}",
    ".wx-bkx{width:28px;height:28px}.wx-bks{font-size:.8rem;color:var(--soft);font-variant-numeric:tabular-nums}.wx-bks.ok{color:var(--ink);font-weight:600}.wx-bkn{color:var(--ink)!important;font-weight:600}",
    ".wx-pq{display:inline-flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--line);border-radius:999px}.wx-pq b{font:600 .72rem var(--f-body);letter-spacing:.08em;text-transform:uppercase;color:var(--soft);padding:0 8px 0 9px}",
    ".wx-pq button{border:0;background:none;color:var(--ink);font:500 .8rem var(--f-body);padding:5px 10px;border-radius:999px;cursor:pointer}.wx-pq button:hover{background:rgba(10,9,8,.08)}.wx-pq button[aria-pressed=true]{background:var(--ink);color:var(--bg)}",
    ".wx-bar3{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;margin-top:8px}",
    ".wx-note{margin:0;color:var(--ink);font-size:.86rem;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.wx-note:empty{display:none}.wx-keys{margin:0;color:var(--soft);font-size:.78rem}",
    ".wx-side{display:flex;flex-direction:column;gap:12px;min-width:0}",
    ".wx-tabs{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;padding:4px;background:var(--card);border-radius:12px;position:sticky;top:0;z-index:2}",
    ".wx-tabs button{font:600 .9rem var(--f-body);padding:9px 6px;border:0;border-radius:9px;background:transparent;color:var(--ink);cursor:pointer}.wx-tabs button:hover{background:rgba(10,9,8,.07)}.wx-tabs button[aria-selected=true]{background:var(--ink);color:var(--bg)}",
    ".wx-sc{display:flex;flex-direction:column;gap:12px}",
    ".wx-box{background:var(--card);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px}",
    ".wx-box h3{font:600 .72rem/1 var(--f-body);letter-spacing:.12em;text-transform:uppercase;color:var(--soft);margin:0}",
    ".wx-row{display:flex;flex-direction:column;gap:6px}.wx-row label{display:flex;justify-content:space-between;font-weight:600;font-size:.86rem}.wx-row label span{color:var(--soft);font-weight:500;font-variant-numeric:tabular-nums}",
    ".wx-row input[type=range]{width:100%;accent-color:var(--ink)}.wx-row input:disabled{opacity:.4}.wx-ticks{display:flex;justify-content:space-between;font-size:.76rem;color:var(--soft)}",
    ".wx-desc{margin:0;color:var(--soft);font-size:.82rem;line-height:1.45}",
    ".wx-seg{display:flex;flex-wrap:wrap;border:1px solid var(--ink);border-radius:10px;overflow:hidden}.wx-seg button{flex:1 1 auto;font:600 .82rem var(--f-body);padding:7px 8px;border:0;background:transparent;color:var(--ink);cursor:pointer}",
    ".wx-seg button+button{border-left:1px solid var(--ink)}.wx-seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}",
    ".wx-save{font:600 .95rem var(--f-body);padding:11px 18px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);cursor:pointer}.wx-save[disabled]{opacity:.35;cursor:default}",
    ".wx-qpbtn{font:600 .9rem var(--f-body);padding:10px 14px;border:1.5px solid var(--ink);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.wx-qpbtn:hover{background:var(--ink);color:var(--bg)}.wx-qpbtn[disabled]{opacity:.35;cursor:default;background:transparent;color:var(--ink)}",
    ".wx-chk{display:inline-flex;align-items:center;gap:7px;font-weight:500;font-size:.88rem;cursor:pointer}.wx-chk input{width:16px;height:16px;accent-color:var(--ink)}",
    ".wx-iot{margin:0;padding:8px 10px;border-radius:8px;background:var(--bg);font-size:.82rem;font-weight:600}",
    /* Effektkette */
    ".wx-chain{display:flex;flex-direction:column;gap:6px}",
    ".wx-end{align-self:flex-start;font:600 .72rem var(--f-body);letter-spacing:.08em;text-transform:uppercase;padding:4px 10px;border-radius:999px;background:var(--ink);color:var(--bg)}",
    ".wx-flow{width:2px;height:10px;margin-left:18px;background:var(--ink);opacity:.35}",
    ".wx-item{background:var(--bg);border-radius:10px;transition:box-shadow .15s}.wx-item.off .wx-ih b,.wx-item.off .wx-fico{opacity:.4}",
    ".wx-item.drag{box-shadow:0 10px 24px rgba(10,9,8,.28),inset 0 0 0 2px var(--ink);position:relative;z-index:3}",
    ".wx-ih{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 4px;min-height:44px}",
    ".wx-grip{flex:none;width:22px;height:32px;display:grid;place-items:center;border:0;border-radius:6px;background:transparent;color:var(--soft);cursor:grab;touch-action:none;padding:0}.wx-grip:hover{background:rgba(10,9,8,.08);color:var(--ink)}.wx-grip svg{width:12px;height:18px}",
    ".wx-item.drag .wx-grip{cursor:grabbing}",
    ".wx-fico{flex:none;width:30px;height:30px;display:grid;place-items:center;border-radius:8px;background:var(--ink);color:var(--bg)}.wx-fico svg{width:20px;height:20px}",
    ".wx-ih b{flex:1;min-width:0;font:600 .92rem var(--f-display);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wx-num{font:600 .72rem var(--f-body);color:var(--soft);font-variant-numeric:tabular-nums}",
    ".wx-ib{flex:none;width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;color:var(--ink);cursor:pointer;padding:0}.wx-ib:hover{background:rgba(10,9,8,.08)}.wx-ib svg{width:18px;height:18px}",
    ".wx-ib.wx-onb[aria-pressed=true]{color:var(--ink)}.wx-ib.wx-onb[aria-pressed=false]{color:var(--soft)}.wx-ib.wx-caret[aria-expanded=true] svg{transform:rotate(180deg)}",
    ".wx-body{display:flex;flex-direction:column;gap:12px;padding:4px 12px 12px;border-top:1px solid var(--line);padding-top:12px}",
    ".wx-body input[type=color]{width:100%;height:32px;border:0;border-radius:8px;padding:0;background:transparent;cursor:pointer}",
    ".wx-acts{display:flex;flex-wrap:wrap;gap:6px}.wx-acts .navbtn{border-radius:999px;border-color:var(--line);font-size:.8rem;padding:5px 12px}",
    ".wx-cat{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}",
    ".wx-add{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:left;padding:10px 12px;border:0;border-radius:10px;background:var(--bg);color:var(--ink);cursor:pointer;font:inherit}",
    ".wx-add:hover{background:#E1DBD4}.wx-add b{display:flex;align-items:center;gap:8px;font:600 .9rem var(--f-display)}.wx-add span{font-size:.76rem;line-height:1.35;color:var(--soft)}",
    ".wx-add .wx-fico{width:26px;height:26px}.wx-add .wx-fico svg{width:17px;height:17px}.wx-add[disabled]{opacity:.45;cursor:default}",
    ".wx-pickr{display:flex;align-items:center;gap:10px}.wx-sw{width:34px;height:34px;flex:none;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(10,9,8,.25)}.wx-pickr code{font:600 .86rem ui-monospace,SFMono-Regular,Menlo,monospace;flex:1}",
    ".wx-pkc{width:34px;height:34px;flex:none;padding:0;border:1px solid var(--line, rgba(10,9,8,.25));border-radius:8px;background:none;cursor:pointer}.wx-pkc::-webkit-color-swatch-wrapper{padding:3px}.wx-pkc::-webkit-color-swatch{border:0;border-radius:5px}" +
    ".wx-kfl{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 2px}.wx-kfc{font:600 .78rem var(--f-body);padding:4px 9px;border-radius:999px;border:1.5px solid #F87666;background:transparent;color:inherit;cursor:pointer}.wx-kfc.on{border-color:#5E9E55}" +
    ".wx-pk{font:600 .82rem var(--f-body);padding:7px 12px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);cursor:pointer}.wx-pk[aria-pressed=true]{background:var(--accent);color:var(--ink)}",
    ".wx-hint{margin:-4px 0 0;color:var(--soft);font-size:.76rem;line-height:1.35}",
    ".wx-crop{display:flex;flex-direction:column;gap:10px;padding:10px;border-radius:10px;background:var(--card)}.wx-crop h4{margin:0;font:600 .7rem/1 var(--f-body);letter-spacing:.12em;text-transform:uppercase;color:var(--soft)}",
    ".wx-ce{font:600 .82rem var(--f-body);padding:7px 14px;border:1.5px solid var(--ink);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.wx-ce[aria-pressed=true]{background:var(--accent);border-color:var(--accent)}",
    ".wx-cbadge{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:5px;background:var(--accent);color:var(--ink);flex:none}.wx-cbadge svg{width:12px;height:12px}",
    ".wx-desk canvas.pick{cursor:crosshair}",
    ".wx-stog{display:none}",
    "@media (min-width:1100px){",
    "  .wx-wrap{width:calc(100vw - 40px);margin-left:calc((100% - (100vw - 40px)) / 2);grid-template-columns:minmax(0,1fr) 340px;align-items:start;transition:grid-template-columns .25s ease}",
    "  .wx-wrap.wx-closed{grid-template-columns:minmax(0,1fr) 0px;column-gap:0}.wx-wrap.wx-closed .wx-side{visibility:hidden;overflow:hidden}",
    "  .wx-desk{aspect-ratio:auto;height:calc(100vh - 150px);min-height:420px}.wx-desk.tall{aspect-ratio:auto}",
    "  .wx-deskbox{position:sticky;top:12px}.wx-side{position:sticky;top:12px;overflow-y:auto;padding-right:2px;scrollbar-width:thin}",
    "  .wx-stog{display:grid;place-items:center;position:absolute;top:calc((100vh - 150px) / 2 - 32px);right:-15px;width:14px;height:64px;padding:0;border:0;border-radius:7px;background:var(--ink);color:var(--bg);cursor:pointer;z-index:3}",
    "  .wx-wrap.wx-closed .wx-stog{right:-17px}",
    "}",
    ".wx-stog span{width:6px;height:6px;border-top:2px solid currentColor;border-right:2px solid currentColor;transform:translateX(-1px) rotate(45deg)}.wx-wrap.wx-closed .wx-stog span{transform:translateX(1px) rotate(-135deg)}.wx-stog:hover{background:var(--accent);color:var(--ink)}",
    ".wx-wrap.wx-fs{position:fixed;inset:0;z-index:1000;width:100vw;height:100vh;margin:0;padding:12px 22px 12px 12px;background:var(--bg);overflow:hidden;grid-template-columns:minmax(0,1fr) 340px;align-items:start}",
    ".wx-wrap.wx-fs.wx-closed{grid-template-columns:minmax(0,1fr) 0px}.wx-wrap.wx-fs .wx-desk{height:calc(100vh - 118px);aspect-ratio:auto}",
    ".wx-wrap.wx-fs .wx-deskbox,.wx-wrap.wx-fs .wx-side{position:relative;top:0}.wx-wrap.wx-fs .wx-side{max-height:calc(100vh - 24px)!important}.wx-wrap.wx-fs .wx-keys{display:none}",
    ".wx-wrap.wx-fs .wx-stog{display:grid;place-items:center;position:absolute;top:calc((100vh - 118px) / 2 - 32px);right:-15px;width:14px;height:64px;padding:0;border:0;border-radius:7px;background:var(--ink);color:var(--bg);cursor:pointer;z-index:3}",
    ".wx-wrap.wx-fs.wx-closed .wx-side{visibility:hidden;overflow:hidden}.wx-wrap:fullscreen{background:var(--bg)}"
  ].join("");

  var ICO = {
    disk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h13l3 3v15H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 3v6h8V3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="8" y="14" width="8" height="5" fill="currentColor"/></svg>',
    open: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h7l2 2h9v11H3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    grip: '<svg viewBox="0 0 12 18" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></g></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20L20 4" stroke="currentColor" stroke-width="2"/></svg>',
    caret: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2"/></svg>',
    crop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v15h15M2 7h15v15" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
    fx: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c3-6 6-6 9 0s6 6 9 0" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
  };

  function html() {
    return '<h1 class="ptitle">' + t("title") + '<span class="wx-ver">v' + VERSION + '</span></h1><p class="pintro">' + t("intro") + "</p>" +
      '<div class="wx-wrap' + (S.sideOpen ? "" : " wx-closed") + '"><div class="wx-deskbox"><div class="wx-desk" id="wx-desk"></div><div id="wx-bar"></div><input type="file" id="wx-file" accept="video/*,.mp4,.mov,.m4v,.webm" hidden><input type="file" id="wx-setupf" accept=".txt,.json,text/plain" hidden>' +
      '<button type="button" class="wx-stog" data-wx="side" aria-label="' + t("sideTog") + '" title="' + t("sideTog") + '" aria-expanded="' + S.sideOpen + '"><span aria-hidden="true"></span></button></div>' +
      '<aside class="wx-side" id="wx-side"><div class="wx-tabs" id="wx-tabs" role="tablist"></div><div class="wx-sc" id="wx-sc"></div></aside></div>' +
      '<section class="phow"><h2>' + t("howH") + "</h2><p>" + t("how1") + "</p><p>" + t("how2") + "</p><p>" + t("how4") + "</p><p>" + t("how3") + "</p></section>";
  }
  function buildUI() {
    var desk = V.root.querySelector("#wx-desk"), bar = V.root.querySelector("#wx-bar");
    dropBake();
    if (V.vid) { V.vid.pause(); V.vid.removeAttribute("src"); V.vid.load(); V.vid = null; }
    V.ready = false; V.cv = null; V.store = null; V.editCrop = null; V.picking = null; V.cdrag = null;
    if (!F) {
      desk.classList.remove("tall");
      desk.innerHTML = '<div class="wx-drop"><b>' + t("drop") + "</b><span>" + t("or") + '</span><button type="button" class="wx-pick" data-wx="file">' + t("pick") + '</button><span id="wx-dn">' + t("dropNote") + "</span></div>";
      bar.innerHTML = ""; updateSide(); return;
    }
    desk.innerHTML = '<canvas id="wx-cv" aria-label="' + esc(F.name) + '"></canvas><span class="wx-load" id="wx-load" hidden>' + t("loading") + '</span><span class="wx-peek" id="wx-peek" hidden>' + t("orig") + "</span>";
    V.cv = desk.querySelector("#wx-cv");
    bar.innerHTML = '<div class="wx-bar"><button type="button" class="wx-nav" data-wx="prev" aria-label="' + t("prev") + '" title="' + t("prev") + ' (←)">◀</button>' +
      '<button type="button" class="wx-nav wx-play" data-wx="play" id="wx-play"></button>' +
      '<button type="button" class="wx-nav" data-wx="next" aria-label="' + t("next") + '" title="' + t("next") + ' (→)">▶</button>' +
      '<span class="wx-fr" id="wx-fr"></span>' +
      '<div class="wx-tl"><input type="range" id="wx-pos" min="0" max="0" step="1" value="0" aria-label="Frame"><canvas id="wx-strip"></canvas></div>' +
      '<span class="wx-time" id="wx-time"></span>' +
      '<span class="wx-io"><button type="button" class="wx-nav" data-wx="ioIn" title="' + t("ioIn") + '" aria-label="' + t("ioIn") + '">I</button><button type="button" class="wx-nav" data-wx="ioOut" title="' + t("ioOut") + '" aria-label="' + t("ioOut") + '">O</button><button type="button" class="wx-nav wx-ioc" data-wx="ioClear" id="wx-ioc" title="' + t("ioClear") + '" aria-label="' + t("ioClear") + '" hidden>×</button></span>' +
      '<button type="button" class="wx-nav wx-fsb" data-wx="fs" id="wx-fsb" title="' + t("fs") + ' (F)" aria-label="' + t("fs") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></button></div>' +
      '<div class="wx-bar2"><span class="wx-bake" id="wx-bake"></span>' +
      '<span class="wx-pq" title="' + t("pqTip") + '"><b>' + t("pq") + "</b>" + [0, 1, 2].map(function (i) { return '<button type="button" data-pq="' + i + '" aria-pressed="' + (S.pq === i) + '">' + t("pq" + i) + "</button>"; }).join("") + "</span>" +
      '<button type="button" class="navbtn" data-wx="allOff" id="wx-alloff" aria-pressed="false">' + t("allOff") + '</button>' +
      '<button type="button" class="navbtn wx-other" data-wx="file">' + t("other") + "</button></div>" +
      '<div class="wx-bar3"><p class="wx-note" id="wx-note" aria-live="polite">' + esc(V.lastNote || "") + '</p><p class="wx-keys">' + t("keys") + "</p></div>";
    var v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = F.url;
    v.addEventListener("loadedmetadata", function () { if (V && V.vid === v) desk.classList.toggle("tall", v.videoHeight > v.videoWidth); });
    v.addEventListener("loadeddata", function () { if (V && V.vid === v && !V.ready) onMeta(); }, { once: true });
    v.addEventListener("error", function () { note(t("bad")); });
    V.vid = v;
    updateSide();
  }
  var HSL_COLS = [["#E5443A", L2("Rot", "Red")], ["#F08A2C", L2("Orange", "Orange")], ["#EBCB30", L2("Gelb", "Yellow")], ["#4DB24B", L2("Grün", "Green")],
    ["#36BDB6", L2("Aqua", "Aqua")], ["#3B6FE0", L2("Blau", "Blue")], ["#8A4FD8", L2("Lila", "Purple")], ["#D84BB0", L2("Magenta", "Magenta")]];
  function paramHTML(it, def, q) {
    var id = "wx-p-" + it.uid + "-" + q.k, v = it.p[q.k], lab = tl(q.label);
    if (q.type === "range") return '<div class="wx-row"><label for="' + id + '">' + lab + '<span id="' + id + '-v">' + v + (q.unit || "") + '</span></label><input type="range" id="' + id + '" data-uid="' + it.uid + '" data-k="' + q.k + '" min="' + q.min + '" max="' + q.max + '" step="' + (q.step || 1) + '" value="' + v + '">' + (q.hint ? '<p class="wx-hint">' + tl(q.hint) + "</p>" : "") + "</div>";
    if (q.type === "select") return '<div class="wx-row"><label>' + lab + '</label><div class="wx-seg">' + q.options.map(function (o) {
      return '<button type="button" data-uid="' + it.uid + '" data-k="' + q.k + '" data-v="' + esc(o[0]) + '" aria-pressed="' + (v === o[0]) + '">' + tl(o[1]) + "</button>"; }).join("") + "</div></div>";
    if (q.type === "color") return '<div class="wx-row"><label for="' + id + '">' + lab + '<span>' + v + '</span></label><input type="color" id="' + id + '" data-uid="' + it.uid + '" data-k="' + q.k + '" value="' + v + '"></div>';
    if (q.type === "pick") return '<div class="wx-row"><label>' + lab + '</label><div class="wx-pickr"><span class="wx-sw" style="background:' + v + '"></span><code>' + v + '</code><input type="color" class="wx-pkc" title="' + t("pickMan") + '" aria-label="' + t("pickMan") + '" data-uid="' + it.uid + '" data-k="' + q.k + '" value="' + v + '"><button type="button" class="wx-pk" data-pick="' + it.uid + '" data-k="' + q.k + '" aria-pressed="' + !!(V.picking && V.picking.uid === it.uid && V.picking.k === q.k) + '">' + t("pickBtn") + "</button></div>" + (V.picking && V.picking.uid === it.uid && V.picking.k === q.k ? '<p class="wx-hint">' + t("pickOn") + "</p>" : "") + "</div>";
    if (q.type === "marks") {
      var ms = Array.isArray(v) ? v : [], here = F && V.ready ? markAt(ms) : -1;
      return '<div class="wx-row"><label>' + lab + "<span>" + ms.length + '</span></label><div class="wx-acts">' +
        '<button type="button" class="navbtn" data-mark="' + it.uid + '" data-k="' + q.k + '" data-op="' + (here >= 0 ? "del" : "add") + '"' + (F && V.ready ? "" : " disabled") + ">" + t(here >= 0 ? "markDel" : "markAdd") + "</button>" +
        (ms.length ? '<button type="button" class="navbtn" data-mark="' + it.uid + '" data-k="' + q.k + '" data-op="clear">' + t("markClear") + "</button>" : "") + "</div>" +
        (q.hint ? '<p class="wx-hint">' + tl(q.hint) + "</p>" : "") + "</div>";
    }
    if (q.type === "hsl") {   // seit v0.14: Farbbereich wählen, dann Farbton/Sättigung/Luminanz
      var sel = V.hsl && V.hsl[it.uid] || 0, arr = Array.isArray(v) ? v : [];
      return '<div class="wx-row"><label>' + lab + '</label><div class="wx-hslc">' + HSL_COLS.map(function (c, i) { var ch = arr[i * 3] || arr[i * 3 + 1] || arr[i * 3 + 2];
        return '<button type="button" data-hslc="' + it.uid + '" data-i="' + i + '" aria-pressed="' + (i === sel) + '" title="' + tl(c[1]) + '" style="--c:' + c[0] + '">' + (ch ? "•" : "") + "</button>"; }).join("") + "</div>" +
        '<p class="wx-hint">' + tl(HSL_COLS[sel][1]) + "</p>" +
        ["hslH", "hslS", "hslL"].map(function (tk, j) { var hv = arr[sel * 3 + j] || 0, hid = id + "-" + j;
          return '<label for="' + hid + '">' + t(tk) + '<span id="' + hid + '-v">' + hv + '</span></label><input type="range" id="' + hid + '" data-uid="' + it.uid + '" data-k="' + q.k + '" data-hj="' + j + '" min="-100" max="100" step="1" value="' + hv + '">'; }).join("") + "</div>";
    }
    if (q.type === "analyze") {   // seit v0.14
      var run = AN && AN.uid === it.uid, has = v && v.n;
      return '<div class="wx-row"><label>' + lab + '<span id="wx-an-' + it.uid + '">' + (run ? Math.round(AN.i / Math.max(1, AN.n) * 100) + " %" : "") + '</span></label><div class="wx-acts"><button type="button" class="navbtn" data-anl="' + it.uid + '" data-k="' + q.k + '"' + (F && V.ready && (!busy || run) ? "" : " disabled") + ">" + t(run ? "anStop" : has ? "anRe" : "anBtn") + "</button></div>" +
        '<p class="wx-hint">' + (has ? fmt(t("anHas"), { n: v.n }) : t("anNone")) + (q.hint ? " " + tl(q.hint) : "") + "</p></div>";
    }
    if (q.type === "check") return '<label class="wx-chk"><input type="checkbox" data-uid="' + it.uid + '" data-k="' + q.k + '"' + (v ? " checked" : "") + "> " + lab + "</label>" + (q.hint ? '<p class="wx-hint">' + tl(q.hint) + "</p>" : "");
    return "";
  }
  function keysHTML(it) {
    var k = it.keys || [], ok = F && V.ready, here = ok ? keyAt(it, tFrame(F.idx)) : -1;
    return '<div class="wx-crop wx-keys"><h4>' + t("kfH") + '</h4><div class="wx-acts">' +
      '<button type="button" class="navbtn" data-kf="' + it.uid + '" data-op="on"' + (ok ? "" : " disabled") + ">" + t("kfOn") + "</button>" +
      '<button type="button" class="navbtn" data-kf="' + it.uid + '" data-op="off"' + (ok ? "" : " disabled") + ">" + t("kfOff") + "</button>" +
      (here >= 0 ? '<button type="button" class="navbtn" data-kf="' + it.uid + '" data-op="del">' + t("kfDel") + "</button>" : "") +
      (k.length ? '<button type="button" class="navbtn" data-kf="' + it.uid + '" data-op="clear">' + t("kfClear") + "</button>" : "") + "</div>" +
      (k.length ? '<div class="wx-kfl">' + k.map(function (q, i) { return '<button type="button" class="wx-kfc' + (q.on ? " on" : "") + '" data-kfgo="' + q.t + '" title="' + t(q.on ? "kfOn" : "kfOff") + '">' + tc(q.t) + "</button>"; }).join("") + '</div><p class="wx-desc">' + t("kfList") + "</p>" : '<p class="wx-desc">' + t("kfNone") + "</p>") + "</div>";
  }
  // Effekt-Einstellungen als Textdatei (seit v0.15): Setup_<Effektname>.txt
  function setupName(def) { return "Setup_" + tl(def.name).replace(/[^A-Za-z0-9ÄÖÜäöüß]+/g, "_").replace(/^_+|_+$/g, "") + ".txt"; }
  function setupSave(it) {
    var def = REG[it.id]; if (!def) return;
    var o = { typ: "wefx-setup", wefx: VERSION, effekt: it.id, name: tl(def.name), an: it.on, mix: it.mix, werte: it.p, keyframes: it.keys || [], bereich: it.crop };
    var blob = new Blob([JSON.stringify(o, null, 2)], { type: "text/plain" }), name = setupName(def);
    download(blob, name, 4000); note(fmt(t("setupSaved"), { f: name }));
  }
  function setupLoad(it, file) {
    file.text().then(function (txt) {
      var o = null; try { o = JSON.parse(txt); } catch (e) {}
      var def = REG[it.id]; if (!o || o.typ !== "wefx-setup" || o.effekt !== it.id || !def) { note(t("setupBad")); return; }
      var p = defaults(def); Object.keys(p).forEach(function (k) { if (o.werte && o.werte[k] !== undefined) p[k] = o.werte[k]; }); it.p = p;
      if (typeof o.mix === "number") it.mix = clamp(o.mix, 0, 100); if (typeof o.an === "boolean") it.on = o.an;
      it.keys = Array.isArray(o.keyframes) ? o.keyframes.filter(function (q) { return q && typeof q.t === "number"; }).map(function (q) { return { t: q.t, on: !!q.on }; }) : [];
      if (o.bereich && o.bereich.keys) it.crop = o.bereich;
      dropState(it); updateSide(); drawStrip(); need(); note(t("setupLoaded"));
    });
  }
  function cropHTML(cr, key, master) {
    var ed = V.editCrop === key, h = '<div class="wx-crop"><h4>' + t(master ? "masterH" : "cropH") + "</h4>" +
      '<label class="wx-chk"><input type="checkbox" data-crop="' + key + '" data-ck="on"' + (cr.on ? " checked" : "") + "> " + t(master ? "masterOn" : "cropOn") + "</label>";
    if (cr.on) {
      h += '<div class="wx-acts"><button type="button" class="wx-ce" data-cropedit="' + key + '" aria-pressed="' + ed + '"' + (F && V.ready ? "" : " disabled") + ">" + t(ed ? "cropDone" : "cropEdit") + "</button>" +
        (cr.keys.length ? '<button type="button" class="navbtn" data-cropclear="' + key + '">' + t("cropClear") + "</button>" : "") + "</div>" +
        '<p class="wx-desc">' + (cr.keys.length ? fmt(t("cropKeys"), { n: cr.keys.length.toLocaleString(lang === "de" ? "de-DE" : "en-GB") }) : t("cropNoKeys")) + (ed ? " · " + t("cropHelp") : "") + "</p>" +
        '<div class="wx-row"><label for="wx-cf-' + key + '">' + t("cropFeather") + '<span id="wx-cf-' + key + '-v">' + cr.feather + ' px</span></label><input type="range" id="wx-cf-' + key + '" data-crop="' + key + '" data-ck="feather" min="0" max="200" step="1" value="' + cr.feather + '"></div>' +
        '<div class="wx-row"><label for="wx-cs-' + key + '">' + t("cropSmooth") + '<span id="wx-cs-' + key + '-v">' + cr.smooth + ' %</span></label><input type="range" id="wx-cs-' + key + '" data-crop="' + key + '" data-ck="smooth" min="0" max="100" step="1" value="' + cr.smooth + '"></div>' +
        '<label class="wx-chk"><input type="checkbox" data-crop="' + key + '" data-ck="inv"' + (cr.inv ? " checked" : "") + "> " + t("cropInv") + "</label>" + (master ? '<p class="wx-desc">' + t("masterNote") + "</p>" : "");
    }
    return h + "</div>";
  }
  function chainHTML() {
    var h = '<span class="wx-end">' + t("chainIn") + '</span><div class="wx-flow"></div>';
    if (!S.chain.length) h += '<p class="wx-desc">' + t("chainEmpty") + '</p><div class="wx-flow"></div>';
    h += '<div class="wx-list" id="wx-list">' + S.chain.map(function (it, i) {
      var def = REG[it.id], name = def ? tl(def.name) : it.id;
      var body = it.open && def ? '<div class="wx-body">' + (def.desc ? '<p class="wx-desc">' + tl(def.desc) + "</p>" : "") + def.params.map(function (q) { return paramHTML(it, def, q); }).join("") +
        '<div class="wx-row"><label for="wx-mix-' + it.uid + '">' + t("mix") + '<span id="wx-mix-' + it.uid + '-v">' + it.mix + ' %</span></label><input type="range" id="wx-mix-' + it.uid + '" data-uid="' + it.uid + '" data-k="__mix" min="0" max="100" step="1" value="' + it.mix + '"></div>' +
        keysHTML(it) + cropHTML(it.crop, String(it.uid), false) +
        '<div class="wx-acts"><button type="button" class="navbtn" data-wx="dup" data-uid="' + it.uid + '">' + t("dup") + '</button><button type="button" class="navbtn" data-wx="reset" data-uid="' + it.uid + '">' + t("reset") + "</button></div></div>" : "";
      return '<div class="wx-item' + (it.on ? "" : " off") + '" data-item="' + it.uid + '"><div class="wx-ih">' +
        '<button type="button" class="wx-grip" data-grip="' + it.uid + '" title="' + t("grip") + '" aria-label="' + t("grip") + ": " + esc(name) + '">' + ICO.grip + "</button>" +
        '<span class="wx-fico">' + (def && def.icon || ICO.fx) + "</span><b>" + esc(name) + "</b>" + (it.crop.on ? '<span class="wx-cbadge" title="' + t("cropH") + '">' + ICO.crop + "</span>" : "") + '<span class="wx-num">' + (i + 1) + "</span>" +
        '<button type="button" class="wx-ib" data-wx="save" data-uid="' + it.uid + '" title="' + t("saveFx") + '" aria-label="' + t("saveFx") + '">' + ICO.disk + "</button>" +
        '<button type="button" class="wx-ib" data-wx="load" data-uid="' + it.uid + '" title="' + t("loadFx") + '" aria-label="' + t("loadFx") + '">' + ICO.open + "</button>" +
        '<button type="button" class="wx-ib wx-onb" data-wx="on" data-uid="' + it.uid + '" aria-pressed="' + it.on + '" title="' + t("on") + '" aria-label="' + t("on") + '">' + (it.on ? ICO.eye : ICO.eyeOff) + "</button>" +
        '<button type="button" class="wx-ib wx-caret" data-wx="open" data-uid="' + it.uid + '" aria-expanded="' + !!it.open + '" title="' + t("openFx") + '" aria-label="' + t("openFx") + '">' + ICO.caret + "</button>" +
        '<button type="button" class="wx-ib" data-wx="del" data-uid="' + it.uid + '" title="' + t("del") + '" aria-label="' + t("del") + '">' + ICO.x + "</button></div>" + body + '</div>' + '<div class="wx-flow"></div>';
    }).join("") + "</div>";
    return h + '<span class="wx-end">' + t("chainOut") + "</span>";
  }
  function updateSide() {
    if (!V) return;
    var side = V.root.querySelector("#wx-side"), sc = V.root.querySelector("#wx-sc"), ready = F && V.ready;
    if (!side || !sc) return;
    V.root.querySelector("#wx-tabs").innerHTML = [["fx", "tabFx"], ["export", "tabExport"]].map(function (q) {
      return '<button type="button" role="tab" data-tab="' + q[0] + '" aria-selected="' + (S.tab === q[0]) + '">' + t(q[1]) + "</button>"; }).join("");
    var h = "";
    if (S.tab === "fx") {
      var pend = Object.keys(LOADING).length, fail = Object.keys(FAILED);
      h = '<div class="wx-box"><h3>' + t("chainH") + '</h3><div class="wx-chain">' + chainHTML() + '</div><p class="wx-desc">' + t("chainNote") + "</p>" + cropHTML(S.master, "m", true) + "</div>" +
        '<div class="wx-box"><h3>' + t("addH") + '</h3><div class="wx-cat">' + FX_FILES.filter(function (id) { return REG[id]; }).map(function (id) {
          var d = REG[id]; return '<button type="button" class="wx-add" data-add="' + id + '"><b><span class="wx-fico">' + (d.icon || ICO.fx) + "</span>" + esc(tl(d.name)) + "</b>" + (d.desc ? "<span>" + esc(tl(d.short || d.desc)) + "</span>" : "") + "</button>";
        }).join("") + "</div>" + (pend ? '<p class="wx-desc">' + t("fxLoading") + "</p>" : "") + (fail.length ? '<p class="wx-desc">' + fmt(t("fxFail"), { n: fail.join(", ") }) + "</p>" : "") + "</div>";
    } else {
      var io0 = ioRange(), ioTxt = F && (F.inF != null || F.outF != null) ? fmt(t("ioInfo"), { a: io0.a + 1, b: io0.b + 1, n: io0.b - io0.a + 1 }) : t("ioAll"), od = F && F.vw ? outDims(false) : { w: S.res === "4k" ? 3840 : 1920, h: S.res === "4k" ? 2160 : 1080 }, ow = od.w, oh = od.h;
      var seg = function (attr, cur, list) { return '<div class="wx-seg">' + list.map(function (o) { return '<button type="button" data-' + attr + '="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '"' + (busy ? " disabled" : "") + ">" + t(o[1]) + "</button>"; }).join("") + "</div>"; };
      h = '<div class="wx-box"><h3>' + t("exportH") + '</h3>' +
        '<div class="wx-row"><label>' + t("fps") + '</label><div class="wx-seg">' + RATES.map(function (r, i) { return '<button type="button" data-fps="' + i + '" aria-pressed="' + (S.fpsI === i) + '"' + (busy ? " disabled" : "") + ">" + r + "</button>"; }).join("") + "</div></div>" +
        '<div class="wx-row"><label>' + t("res") + "</label>" + seg("res", S.res, [["fhd", "resF"], ["4k", "res4"]]) + "</div>" +
        '<div class="wx-row"><label>' + t("fmtL") + "</label>" + seg("fmt", S.fmt, [["auto", "fmtA"], ["h", "fmtH"], ["v", "fmtV"]]) + "</div>" +
        '<div class="wx-row"><label for="wx-br">' + t("bitrate") + '<span id="wx-br-v">' + S.mbit + ' Mbit/s</span></label><input type="range" id="wx-br" min="2" max="' + (S.res === "4k" ? 150 : 60) + '" step="1" value="' + S.mbit + '"><p class="wx-hint" id="wx-brw"></p></div>' +
        '<label class="wx-chk"><input type="checkbox" data-opt="audio"' + (S.audio ? " checked" : "") + "> " + t("audio") + "</label>" +
        '<p class="wx-desc" id="wx-info">' + expInfo() + "</p>" + (F ? '<p class="wx-iot">' + ioTxt + "</p>" : "") +
        (F && S.res === "fhd" && bakeFresh() && V.bake.mbit === S.mbit && V.bake.audio === S.audio ? '<p class="wx-desc wx-bkn">' + t("exportBake") + "</p>" : "") +
        (busy ? '<button type="button" class="wx-save" data-wx="cancel">' + t("cancel") + "</button>" : '<button type="button" class="wx-save" data-wx="export"' + (ready ? "" : " disabled") + ">" + t("save") + "</button>") + "</div>" +
        '<div class="wx-box"><h3>' + t("frameH") + '</h3><p class="wx-desc">' + fmt(t("frameInfo"), { w: ow, h: oh }) + '</p><button type="button" class="wx-qpbtn" data-wx="frame"' + (ready && !busy ? "" : " disabled") + ">" + t("frameSave") + "</button></div>";
    }
    sc.innerHTML = h;
    brWarn();
  }
  function expInfo() { var d = F && F.vw ? outDims(false) : { w: S.res === "4k" ? 3840 : 1920, h: S.res === "4k" ? 2160 : 1080 }; return fmt(t("exportInfo"), { w: d.w, h: d.h, q: t(S.res === "4k" ? "res4" : "resF"), f: fps(), br: S.mbit }); }
  // Bitrate-Empfehlung (seit v0.14): Bereich anzeigen, in 4K unter der Untergrenze deutlich abraten
  function brWarn() {
    var el = V && V.root.querySelector("#wx-brw"); if (!el) return;
    var r = recBr(S.res, fps()), q = t(S.res === "4k" ? "res4" : "resF"), low = S.res === "4k" && S.mbit < r[0];
    el.textContent = low ? fmt(t("brLow"), { q: q, a: r[0] }) : fmt(t("brRec"), { q: q, f: fps(), a: r[0], b: r[1] }); el.classList.toggle("wx-warn", low);
  }
  function updateBar(light) {
    if (!V || !F) return;
    var fr = V.root.querySelector("#wx-fr"); if (!fr) return;
    fr.textContent = fmt(t("frame"), { i: F.idx + 1, n: F.n });
    var pos = V.root.querySelector("#wx-pos"); pos.max = F.n - 1; pos.value = F.idx;
    V.root.querySelector("#wx-time").textContent = tc(F.idx / fps()) + " / " + tc(F.dur);
    if (light) return;
    var pb = V.root.querySelector("#wx-play"); pb.textContent = V.playing ? "❚❚ " + t("pause") : "▶ " + t("play"); pb.classList.toggle("on", !!V.playing);
    V.root.querySelector('[data-wx="prev"]').disabled = F.idx === 0 || V.playing;
    V.root.querySelector('[data-wx="next"]').disabled = F.idx >= F.n - 1 || V.playing;
    var ioc = V.root.querySelector("#wx-ioc"); if (ioc) ioc.hidden = F.inF == null && F.outF == null;
    var ld = V.root.querySelector("#wx-load"); if (ld) ld.hidden = !V.loading;
    drawStrip();
  }
  function tc(s) { s = Math.max(0, s || 0); var m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1).replace(".", lang === "de" ? "," : "."); }
  function note(s) { if (!V) return; V.lastNote = s; var n = V.root.querySelector("#wx-note") || V.root.querySelector("#wx-dn"); if (n) n.textContent = s; }
  function sideState() {
    var w = V.root.querySelector(".wx-wrap"); if (!w) return;
    w.classList.toggle("wx-closed", !S.sideOpen);
    var b = V.root.querySelector(".wx-stog"); if (b) b.setAttribute("aria-expanded", String(S.sideOpen));
    layout(); setTimeout(layout, 280);
  }
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function toggleFS() {
    var w = V.root.querySelector(".wx-wrap"); if (!w) return;
    if (w.classList.contains("wx-fs")) { if (fsEl()) { var ex = document.exitFullscreen || document.webkitExitFullscreen; try { var p0 = ex.call(document); if (p0 && p0.catch) p0.catch(function () {}); } catch (e) {} } w.classList.remove("wx-fs"); fsDone(); return; }
    w.classList.add("wx-fs");
    var rq = w.requestFullscreen || w.webkitRequestFullscreen;
    if (rq) { try { var p = rq.call(w); if (p && p.catch) p.catch(function () {}); } catch (e2) {} }
    fsDone();
  }
  function fsDone() {
    var w = V.root.querySelector(".wx-wrap"), on = w && w.classList.contains("wx-fs"), b = V.root.querySelector("#wx-fsb");
    if (b) { b.title = t(on ? "fsOff" : "fs") + " (F)"; b.setAttribute("aria-label", t(on ? "fsOff" : "fs")); b.setAttribute("aria-pressed", String(!!on)); }
    document.documentElement.classList.toggle("wx-noscroll", !!on);
    layout(); setTimeout(layout, 120); setTimeout(layout, 400);
  }
  function onFsChange() { if (!V) return; var w = V.root.querySelector(".wx-wrap"); if (w) w.classList.toggle("wx-fs", !!fsEl()); fsDone(); }

  // ---------- Drag & Drop der Effektkette ----------
  // Am Griff ziehen: das Element wandert live an die Stelle, über deren Mitte der Zeiger gerade ist.
  var drag = null;
  function onGripDown(e) {
    var g = e.target.closest && e.target.closest("[data-grip]"); if (!g || busy) return;
    var item = g.closest(".wx-item"), list = item && item.parentNode; if (!item) return;
    e.preventDefault();
    drag = { id: e.pointerId, uid: +g.dataset.grip, item: item, list: list, y0: e.clientY, on: false };
    try { g.setPointerCapture(e.pointerId); } catch (er) {}
  }
  function onGripMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) { if (Math.abs(e.clientY - drag.y0) < 4) return; drag.on = true; drag.item.classList.add("drag"); }
    var items = Array.prototype.filter.call(drag.list.querySelectorAll(".wx-item"), function (n) { return n !== drag.item; });
    var before = null;
    for (var i = 0; i < items.length; i++) { var r = items[i].getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { before = items[i]; break; } }
    var ref = before ? before : null, flowOf = function (n) { return n.nextElementSibling && n.nextElementSibling.classList.contains("wx-flow") ? n.nextElementSibling : null; };
    var myFlow = flowOf(drag.item);
    if (ref) { if (ref === drag.item.nextElementSibling || ref === (myFlow && myFlow.nextElementSibling)) return; drag.list.insertBefore(drag.item, ref); }
    else { if (!flowOf(drag.item) || !flowOf(drag.item).nextElementSibling) return; drag.list.appendChild(drag.item); }
    if (myFlow) drag.item.parentNode.insertBefore(myFlow, drag.item.nextSibling);
    // Reihenfolge sofort übernehmen, damit die Vorschau beim Ziehen mitgeht
    var order = Array.prototype.map.call(drag.list.querySelectorAll(".wx-item"), function (n) { return +n.dataset.item; });
    S.chain.sort(function (a, b) { return order.indexOf(a.uid) - order.indexOf(b.uid); });
    Array.prototype.forEach.call(drag.list.querySelectorAll(".wx-num"), function (n, k) { n.textContent = k + 1; });
    need();
  }
  function onGripUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var was = drag.on; drag.item.classList.remove("drag"); drag = null;
    if (was) { updateSide(); need(); }
  }

  // ---------- Maus im Bild: Pipette und Bereich bearbeiten ----------
  function cvPos(e) { var r = V.cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, pw: r.width, ph: r.height }; }
  function cropHit(cr, p) {   // was liegt unter dem Zeiger: Kanten (l, r, t, b) oder innen (move)
    var r = cropAt(cr, V.playing ? playTime() : tFrame(F.idx)), tx = 10 / p.pw, ty = 10 / p.ph;
    var l = r.x - r.w / 2, rr = r.x + r.w / 2, tp = r.y - r.h / 2, bt = r.y + r.h / 2;
    if (p.x < l - tx || p.x > rr + tx || p.y < tp - ty || p.y > bt + ty) return null;
    var e = { l: Math.abs(p.x - l) <= tx, r: Math.abs(p.x - rr) <= tx, t: Math.abs(p.y - tp) <= ty, b: Math.abs(p.y - bt) <= ty };
    if (e.l || e.r || e.t || e.b) return { edges: e, r: r };
    return { move: true, r: r };
  }
  function hitCursor(h) {
    if (!h) return "default"; if (h.move) return "move";
    var e = h.edges; if ((e.l && e.t) || (e.r && e.b)) return "nwse-resize"; if ((e.r && e.t) || (e.l && e.b)) return "nesw-resize";
    return e.l || e.r ? "ew-resize" : "ns-resize";
  }
  function cursorState() { if (V && V.cv) { V.cv.classList.toggle("pick", !!V.picking); if (!V.picking && !V.editCrop) V.cv.style.cursor = ""; } }
  function onCvDown(e) {
    if (!V || !V.cv || e.target !== V.cv || !F || !V.ready || busy) return;
    if (e.button !== undefined && e.button > 0) return;
    var p = cvPos(e);
    if (V.picking) {   // Pipette: Farbe aus dem Video (vor allen Effekten) nehmen
      e.preventDefault();
      var pv = V.pv || (V.pv = canvas(V.pw, V.ph)); drawVideo(pv.getContext("2d"), V.vid, pv.width, pv.height);
      var x = clamp(Math.floor(p.x * pv.width), 0, pv.width - 1), y = clamp(Math.floor(p.y * pv.height), 0, pv.height - 1);
      var dd = pv.getContext("2d", { willReadFrequently: true }).getImageData(x, y, 1, 1).data, hx = "#" + [dd[0], dd[1], dd[2]].map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase();
      var it = findIt(V.picking.uid); if (it) it.p[V.picking.k] = hx;
      V.picking = null; cursorState(); updateSide(); need(); return;
    }
    var cr = V.editCrop && cropOf(V.editCrop); if (!cr || !cr.on) return;
    var h = cropHit(cr, p); if (!h) return;
    e.preventDefault(); try { V.cv.setPointerCapture(e.pointerId); } catch (er) {}
    V.cdrag = { id: e.pointerId, cr: cr, hit: h, p0: p, r0: Object.assign({}, h.r), r: Object.assign({}, h.r), rec: false };
    V.recPrev = null; V.lastRec = -1; need();
  }
  function onCvMove(e) {
    if (!V || !V.cv) return;
    if (V.cdrag && e.pointerId === V.cdrag.id) {
      var d = V.cdrag, p = cvPos(e), dx = p.x - d.p0.x, dy = p.y - d.p0.y, r0 = d.r0, r;
      if (d.hit.move) r = { x: r0.x + dx, y: r0.y + dy, w: r0.w, h: r0.h };
      else {
        var l = r0.x - r0.w / 2, rr = r0.x + r0.w / 2, tp = r0.y - r0.h / 2, bt = r0.y + r0.h / 2, ed = d.hit.edges;
        if (ed.l) l = Math.min(clamp(l + dx, 0, 1), rr - 0.02); if (ed.r) rr = Math.max(clamp(rr + dx, 0, 1), l + 0.02);
        if (ed.t) tp = Math.min(clamp(tp + dy, 0, 1), bt - 0.02); if (ed.b) bt = Math.max(clamp(bt + dy, 0, 1), tp + 0.02);
        r = { x: (l + rr) / 2, y: (tp + bt) / 2, w: rr - l, h: bt - tp };
      }
      d.r = cropFix(r);
      if (!V.playing) { if (d.cr.keys.length) cropSetKey(d.cr, tFrame(F.idx), d.r); else d.cr.cur = d.r; }   // im Stand: ein Keyframe oder (ohne Keyframes) feste Lage
      need(); return;
    }
    if (e.target === V.cv && V.editCrop && !V.picking) { var cr = cropOf(V.editCrop); V.cv.style.cursor = cr && cr.on ? hitCursor(cropHit(cr, cvPos(e))) : ""; }
  }
  function onCvUp(e) {
    if (!V || !V.cdrag || e.pointerId !== V.cdrag.id) return;
    var d = V.cdrag; V.cdrag = null;
    if (V.playing) cropRecord(d.cr, playTime(), d.r);
    updateSide(); drawStrip(); need();
  }

  // ---------- Eingaben ----------
  function onClick(e) {
    var b = e.target.closest("[data-wx],[data-tab],[data-add],[data-v],[data-fps],[data-pq],[data-mark],[data-pick],[data-cropedit],[data-cropclear],[data-anl],[data-hslc],[data-res],[data-fmt],[data-kf],[data-kfgo]"); if (!b) return;
    if (b.dataset.kf) { var ik = findIt(+b.dataset.kf); if (!ik || !F || !V.ready) return; var op = b.dataset.op; if (op === "clear") { ik.keys = []; updateSide(); drawStrip(); need(); } else keySet(ik, op === "on" ? true : op === "off" ? false : null); return; }
    if (b.dataset.kfgo !== undefined) { if (F && V.ready) goFrame(Math.round(+b.dataset.kfgo * fps() - 0.5)); return; }
    if (b.dataset.hslc) { V.hsl = V.hsl || {}; V.hsl[b.dataset.hslc] = +b.dataset.i; updateSide(); return; }
    if (b.dataset.anl) { if (AN && AN.uid === +b.dataset.anl) cancelReq = true; else { var ia = findIt(+b.dataset.anl); if (ia) analyzeFx(ia, b.dataset.k); } return; }
    if (b.dataset.res) { if (busy) return; S.res = b.dataset.res; var rb = recBr(S.res, fps()); if (S.res === "4k" && S.mbit < rb[0]) S.mbit = rb[1]; if (S.res === "fhd" && S.mbit > 60) S.mbit = 16; updateSide(); return; }
    if (b.dataset.fmt) { if (busy) return; S.fmt = b.dataset.fmt; if (F && F.vw) { applyFmt(); if (V.store) V.store.lastFrame = null; layout(); } updateSide(); need(); return; }
    if (b.dataset.mark) { markEdit(findIt(+b.dataset.mark), b.dataset.k, b.dataset.op); return; }
    if (b.dataset.pq !== undefined) { S.pq = +b.dataset.pq; Array.prototype.forEach.call(b.parentNode.querySelectorAll("[data-pq]"), function (q) { q.setAttribute("aria-pressed", String(q === b)); }); if (V.store) V.store.lastFrame = null; layout(); return; }
    if (b.dataset.pick) { var pk = { uid: +b.dataset.pick, k: b.dataset.k }; V.picking = V.picking && V.picking.uid === pk.uid && V.picking.k === pk.k ? null : pk; if (V.picking) V.editCrop = null; cursorState(); updateSide(); need(); return; }
    if (b.dataset.cropedit) { V.editCrop = V.editCrop === b.dataset.cropedit ? null : b.dataset.cropedit; V.picking = null; cursorState(); updateSide(); drawStrip(); need(); return; }
    if (b.dataset.cropclear) { var cc = cropOf(b.dataset.cropclear); if (cc) { cc.cur = cropAt(cc, F && V.ready ? tFrame(F.idx) : 0); cc.keys = []; } updateSide(); drawStrip(); need(); return; }
    if (b.dataset.tab) { S.tab = b.dataset.tab; if (!S.sideOpen) { S.sideOpen = true; sideState(); } updateSide(); return; }
    if (b.dataset.add) { addFx(b.dataset.add); return; }
    if (b.dataset.fps !== undefined) { if (busy) return; var tm = F && V.ready ? F.idx / fps() : 0; S.fpsI = +b.dataset.fps; if (F && V.ready) { F.n = Math.max(1, Math.floor(F.dur * fps())); F.inF = null; F.outF = null; goFrame(Math.floor(tm * fps())); } updateSide(); return; }
    if (b.dataset.v !== undefined && b.dataset.uid) { var it0 = findIt(+b.dataset.uid); if (it0) { it0.p[b.dataset.k] = b.dataset.v; Array.prototype.forEach.call(b.parentNode.children, function (s) { s.setAttribute("aria-pressed", String(s === b)); }); need(); } return; }
    var a = b.dataset.wx, it = b.dataset.uid ? findIt(+b.dataset.uid) : null;
    if (a === "side") { S.sideOpen = !S.sideOpen; sideState(); return; }
    if (a === "fs") { if (F && V.ready) toggleFS(); return; }
    if (a === "file") { if (!busy) V.root.querySelector("#wx-file").click(); return; }
    if (a === "on" && it) { it.on = !it.on; updateSide(); need(); return; }
    if (a === "save" && it) { setupSave(it); return; }
    if (a === "load" && it) { var fi2 = V.root.querySelector("#wx-setupf"); fi2.dataset.uid = it.uid; fi2.click(); return; }
    if (a === "open" && it) { it.open = !it.open; updateSide(); drawStrip(); return; }
    if (a === "del" && it) { dropState(it); S.chain = S.chain.filter(function (q) { return q !== it; }); if (V.editCrop === String(it.uid)) V.editCrop = null; if (V.picking && V.picking.uid === it.uid) V.picking = null; cursorState(); updateSide(); need(); return; }
    if (a === "dup" && it) { var i = S.chain.indexOf(it), cp = { uid: ++uidN, id: it.id, on: it.on, open: true, mix: it.mix, p: JSON.parse(JSON.stringify(it.p)), crop: JSON.parse(JSON.stringify(it.crop)), keys: JSON.parse(JSON.stringify(it.keys || [])) }; it.open = false; S.chain.splice(i + 1, 0, cp); updateSide(); need(); return; }
    if (a === "reset" && it && REG[it.id]) { it.p = defaults(REG[it.id]); it.mix = 100; updateSide(); need(); return; }
    if (a === "allOff") { V.allOff = !V.allOff; b.setAttribute("aria-pressed", String(V.allOff)); need(); return; }
    if (!F || !V.ready) return;
    if (a === "prev") goFrame(F.idx - 1);
    else if (a === "next") goFrame(F.idx + 1);
    else if (a === "play") { if (V.playing) stopPlay(); else startPlay(); }
    else if (a === "ioIn") ioSet("in");
    else if (a === "ioOut") ioSet("out");
    else if (a === "ioClear") ioSet("clear");
    else if (a === "export") doExport();
    else if (a === "frame") exportFrame();
    else if (a === "cancel") cancelReq = true;
    else if (a === "bake") doBake();
    else if (a === "unbake") dropBake();
  }
  function onInput(e) {
    var el = e.target;
    if (el.dataset.uid && el.dataset.k) {
      var it = findIt(+el.dataset.uid); if (!it) return;
      if (el.dataset.k === "__mix") { it.mix = +el.value; V.root.querySelector("#wx-mix-" + it.uid + "-v").textContent = it.mix + " %"; need(); return; }
      var def = REG[it.id], q = def && def.params.filter(function (x) { return x.k === el.dataset.k; })[0]; if (!q) return;
      if (q.type === "hsl") { var hs = V.hsl && V.hsl[it.uid] || 0, hj = +el.dataset.hj; if (!Array.isArray(it.p[q.k])) it.p[q.k] = new Array(24).fill(0); it.p[q.k][hs * 3 + hj] = +el.value; var lh = V.root.querySelector("#wx-p-" + it.uid + "-" + q.k + "-" + hj + "-v"); if (lh) lh.textContent = el.value; }
      else if (q.type === "range") { it.p[q.k] = +el.value; var lb = V.root.querySelector("#wx-p-" + it.uid + "-" + q.k + "-v"); if (lb) lb.textContent = el.value + (q.unit || ""); }
      else if (q.type === "color") { it.p[q.k] = el.value; var sp = el.parentNode.querySelector("label span"); if (sp) sp.textContent = el.value; }
      else if (q.type === "check") it.p[q.k] = el.checked;
      else if (q.type === "pick") { it.p[q.k] = el.value; var pr = el.parentNode, sw = pr.querySelector(".wx-sw"), cd = pr.querySelector("code"); if (sw) sw.style.background = el.value; if (cd) cd.textContent = el.value; }   // seit v0.15: Farbe von Hand
      need(); return;
    }
    if (el.dataset.crop && el.dataset.ck) {
      var cr = cropOf(el.dataset.crop); if (!cr) return; var ck = el.dataset.ck;
      if (ck === "on") { cr.on = el.checked; if (cr.on && F && V.ready) V.editCrop = el.dataset.crop; else if (!cr.on && V.editCrop === el.dataset.crop) V.editCrop = null; cursorState(); updateSide(); drawStrip(); need(); return; }
      if (ck === "inv") { cr.inv = el.checked; need(); return; }
      cr[ck] = +el.value; var lb2 = V.root.querySelector((ck === "feather" ? "#wx-cf-" : "#wx-cs-") + el.dataset.crop + "-v"); if (lb2) lb2.textContent = el.value + (ck === "feather" ? " px" : " %"); need(); return;
    }
    if (el.id === "wx-br") { S.mbit = +el.value; V.root.querySelector("#wx-br-v").textContent = S.mbit + " Mbit/s"; var inf = V.root.querySelector("#wx-info"); if (inf) inf.textContent = expInfo(); brWarn(); return; }
    if (el.id === "wx-pos" && F && V.ready && !V.playing) goFrame(+el.value);
  }
  function onChange(e) {
    var el = e.target;
    if (el.id === "wx-file" && el.files[0]) { loadFile(el.files[0]); el.value = ""; return; }
    if (el.id === "wx-setupf" && el.files[0]) { var iu = findIt(+el.dataset.uid); if (iu) setupLoad(iu, el.files[0]); el.value = ""; return; }
    if (el.dataset.opt) { S[el.dataset.opt] = el.checked; el.blur(); }
  }
  function onKey(e) {
    if (!V) return;
    var tg = e.target, tag = tg && tg.tagName;
    if (tag === "INPUT" && tg.type !== "range" && tg.type !== "checkbox" || tag === "TEXTAREA" || tag === "SELECT") return;
    // Griff im Fokus: Pfeiltasten verschieben den Effekt
    if (tg && tg.dataset && tg.dataset.grip && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault(); var uid = +tg.dataset.grip, i = S.chain.findIndex(function (q) { return q.uid === uid; });
      moveIt(uid, i + (e.key === "ArrowUp" ? -1 : 1)); updateSide();
      var ng = V.root.querySelector('[data-grip="' + uid + '"]'); if (ng) ng.focus(); return;
    }
    if (!F || !V.ready || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === "d") { e.preventDefault(); if (!V.peek) { V.peek = true; var pk = V.root.querySelector("#wx-peek"); if (pk) pk.hidden = false; need(); } return; }
    if (k === "f") { e.preventDefault(); toggleFS(); return; }
    if (k === "b" && !busy) { e.preventDefault(); doBake(); return; }
    if (k === "m" && !V.playing) { var mt = markTarget(); if (mt) { e.preventDefault(); markEdit(mt.it, mt.k, "toggle"); } return; }
    if (k === "escape" && (V.picking || V.editCrop)) { V.picking = null; V.editCrop = null; cursorState(); updateSide(); drawStrip(); need(); return; }
    if (k === "escape") { var w = V.root.querySelector(".wx-wrap"); if (w && w.classList.contains("wx-fs") && !fsEl()) { toggleFS(); return; } }
    if ((k === "i" || k === "o") && !V.playing) { e.preventDefault(); ioSet(k === "i" ? "in" : "out"); return; }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (tag === "INPUT" && tg.type === "range") return; e.preventDefault(); if (!V.playing) goFrame(F.idx + (e.key === "ArrowLeft" ? -1 : 1)); return; }
    if (e.key === " ") { if (tag === "BUTTON") return; e.preventDefault(); if (V.playing) stopPlay(); else startPlay(); }
  }
  function onKeyUp(e) { if (V && (e.key === "d" || e.key === "D") && V.peek) { V.peek = false; var pk = V.root.querySelector("#wx-peek"); if (pk) pk.hidden = true; need(); } }
  function onBlurWin() { if (V && V.peek) { V.peek = false; need(); } }
  function onDragOver(e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") < 0) return; e.preventDefault(); V.root.querySelector("#wx-desk").classList.add("over"); }
  function onDragLeave(e) { if (e.target.id === "wx-desk") V.root.querySelector("#wx-desk").classList.remove("over"); }
  function onDrop(e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); V.root.querySelector("#wx-desk").classList.remove("over"); if (!busy) loadFile(e.dataTransfer.files[0]); }
  var rsT = 0;
  function onResize() { clearTimeout(rsT); rsT = setTimeout(layout, 120); }

  function injectCSS() { var o = document.getElementById("wx-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "wx-css"; s.textContent = CSS; document.head.appendChild(s); }
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    injectCSS(); document.body.classList.add("wx-theme");
    el.innerHTML = html();
    V = { root: el, need: true };
    el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onChange);
    el.addEventListener("pointerdown", onGripDown); window.addEventListener("pointermove", onGripMove); window.addEventListener("pointerup", onGripUp); window.addEventListener("pointercancel", onGripUp);
    el.addEventListener("pointerdown", onCvDown); window.addEventListener("pointermove", onCvMove); window.addEventListener("pointerup", onCvUp); window.addEventListener("pointercancel", onCvUp);
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKeyUp); window.addEventListener("blur", onBlurWin); window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onFsChange); document.addEventListener("webkitfullscreenchange", onFsChange);
    var desk = el.querySelector("#wx-desk");
    desk.addEventListener("dragover", onDragOver); desk.addEventListener("dragleave", onDragLeave); desk.addEventListener("drop", onDrop);
    loadEffects();
    buildUI();
    raf = requestAnimationFrame(loop);
  }
  function unmount() {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    document.body.classList.remove("wx-theme"); document.documentElement.classList.remove("wx-noscroll");
    document.removeEventListener("fullscreenchange", onFsChange); document.removeEventListener("webkitfullscreenchange", onFsChange);
    if (fsEl()) { try { var ex = document.exitFullscreen || document.webkitExitFullscreen; var p = ex.call(document); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    if (!V) return;
    cancelReq = true;
    dropBake(); S.chain.forEach(function (it) { dropState(it); });
    if (V.vid) V.vid.pause();
    window.removeEventListener("pointermove", onGripMove); window.removeEventListener("pointerup", onGripUp); window.removeEventListener("pointercancel", onGripUp);
    window.removeEventListener("pointermove", onCvMove); window.removeEventListener("pointerup", onCvUp); window.removeEventListener("pointercancel", onCvUp); V.root.removeEventListener("pointerdown", onCvDown);
    window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlurWin); window.removeEventListener("resize", onResize);
    V.root.removeEventListener("click", onClick); V.root.removeEventListener("input", onInput); V.root.removeEventListener("change", onChange); V.root.removeEventListener("pointerdown", onGripDown);
    V = null;
  }

  window.WeFX = { register: register, util: util, effect: effect, mount: mount, unmount: unmount, _debug: function () { return { F: F, V: V, S: S, REG: REG }; } };
})();
