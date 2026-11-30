/* Frame Painter: Video laden, Bild für Bild darübermalen, als MP4 (H.264, Full HD) exportieren.
   Alles läuft im Browser, das Video verlässt das Gerät nicht. */
(function () {
  "use strict";

  var VERSION = "0.73", RATES = [5, 15, 30];
  var lang = "de";
  // Seit v0.73 läuft dieselbe Datei auch als Hintergrund-Thread (Web Worker), der Striche parallel rechnet
  var WK = typeof window === "undefined" && typeof importScripts === "function";
  var SELF_URL = !WK && document.currentScript && document.currentScript.src ? document.currentScript.src : "framepaint.js";
  function L2(de, en) { return { de: de, en: en }; }

  var TX = {
    title: L2("Frame Painter", "Frame Painter"),
    intro: L2("Zieh ein Video auf die Fläche und mal Bild für Bild darüber. Farben nimmst du mit der Pipette direkt aus dem Video. Am Ende exportierst du deine Animation als MP4, auf Wunsch über dem Video. Das Video verlässt dein Gerät nicht.",
              "Drop a video onto the area and paint over it frame by frame. You take colours straight from the video with the picker. Finally export your animation as MP4, over the video if you like. The video never leaves your device."),
    drop: L2("Video oder Foto hierher ziehen", "Drop a video or photo here"), or: L2("oder", "or"), pick: L2("Video oder Foto wählen", "Choose video or photo"),
    dropNote: L2("MP4, MOV, WebM, JPEG oder PNG · bleibt auf deinem Gerät", "MP4, MOV, WebM, JPEG or PNG · stays on your device"),
    photo: L2("Foto", "Photo"), photoH: L2("Bild exportieren", "Export image"), photoSave: L2("Als PNG speichern", "Save as PNG"),
    photoInfo: L2("PNG · {w} × {h} · Originalgröße, kleine Fotos in Malauflösung", "PNG · {w} × {h} · original size, small photos at painting resolution"), photoDone: L2("Bild gespeichert: {w} × {h}.", "Image saved: {w} × {h}."),
    ioIn: L2("In-Punkt hier setzen (I)", "Set in point here (I)"), ioOut: L2("Out-Punkt hier setzen (O)", "Set out point here (O)"), ioClear: L2("Bereich zurücksetzen", "Clear range"),
    ioAll: L2("Bereich: ganzes Video · mit I und O eingrenzen", "Range: whole video · narrow it with I and O"), ioInfo: L2("Bereich: Frame {a} bis {b} ({n} Frames)", "Range: frame {a} to {b} ({n} frames)"),
    laysH: L2("Layer", "Layers"), layN: L2("Layer {n}", "Layer {n}"), layDraft: L2("neuer Layer", "new layer"),
    laySave: L2("Als Layer speichern", "Save as layer"), layNew: L2("Neuer Layer", "New layer"), layDel: L2("Layer löschen", "Delete layer"),
    layClear: L2("Alle Layer entfernen", "Remove all layers"), laySure: L2("Wirklich alle entfernen? Nochmal klicken", "Really remove all? Click again"),
    layNote: L2("Gespeicherte Layer siehst du alle zusammen in der Vorschau. Klick auf eine Kugel rechts im Bild öffnet ihre Einstellung.", "You see all saved layers together in the preview. Click a ball on the right of the image to open its settings."),
    rendH: L2("Rendern", "Render"), rendCount: L2("{n} Layer zusammen", "{n} layers together"), rendFrame: L2("Auf diesen Frame (Enter)", "On this frame (Enter)"),
    rendNext: L2("Ab hier bis zum Ende des Bereichs", "From here to the end of the range"), rendAll: L2("Ganzen Bereich rendern", "Render the whole range"),
    other: L2("Andere Datei", "Other file"),
    hwRetry: L2("Der Hardware-Encoder ist ausgefallen, beim nächsten Export nimmt Frame Painter den Standardweg. Bitte noch einmal exportieren.", "The hardware encoder failed, the next export uses the standard path. Please export again."),
    pfH: L2("Leistung", "Performance"),
    pfTurbo: L2("Turbo: parallel rechnen, Video am Stück dekodieren", "Turbo: compute in parallel, decode video in one go"),
    pfGpu: L2("Grafik: {g}", "Graphics: {g}"), pfSoft: L2("läuft ohne Grafikkarte, im Browser ist die Hardwarebeschleunigung aus", "running without a graphics card, hardware acceleration is off in the browser"),
    pfThreads: L2("{n} Hintergrund-Threads für Striche", "{n} background threads for strokes"), pfNoThreads: L2("Striche im Hauptthread", "Strokes on the main thread"),
    pfDecHw: L2("Video: am Stück über den Decoder ({c})", "Video: decoded in one go ({c})"), pfDecTry: L2("Video: wird beim ersten Stapel oder Export geprüft", "Video: checked at the first batch or export"),
    pfDecNo: L2("Video: Standardweg, Bild für Bild angesprungen ({w})", "Video: standard path, seeking frame by frame ({w})"),
    pfWhy: { container: L2("Format oder Drehung nicht unterstützt", "format or rotation not supported"), codec: L2("Codec nicht unterstützt", "codec not supported"), mismatch: L2("Bilder weichen ab", "frames differ"), webcodecs: L2("Browser ohne WebCodecs", "browser without WebCodecs"), other: L2("nicht möglich", "not possible") },
    pfEnc: L2("Encoder: {e}", "Encoder: {e}"), pfEncHw: L2("Grafikkarte", "graphics card"), pfEncSw: L2("Standard des Browsers", "browser default"),
    pfLast: L2("Letzter Lauf: {k}, {n} Frames in {t} s, {s} s pro Frame", "Last run: {k}, {n} frames in {t} s, {s} s per frame"),
    pfKind: { mp: L2("Magic Paint", "Magic Paint"), qp: L2("Quickpaint und Layer", "Quickpaint and layers"), export: L2("Export", "Export") },
    pfPh: { video: L2("Video", "Video"), analyse: L2("Analyse", "Analysis"), strokes: L2("Striche", "Strokes"), store: L2("Speichern", "Storing"), paint: L2("Bemalung laden", "Loading paint"), encode: L2("Encodieren", "Encoding") },
    pfNote2: L2("Mit Turbo aus und an jeweils einmal laufen lassen, dann siehst du den Unterschied auf deinem Gerät.", "Run it once with Turbo off and once on to see the difference on your device."),
    pfPar: L2("Im Schnitt {x} Threads gleichzeitig am Malen", "On average {x} threads painting at once"),
    pfPer: L2("Dauer {t} s, {s} s pro Frame.", "Took {t} s, {s} s per frame."),
    sure: L2("Neues Video verwirft die ganze Bemalung.", "A new video discards all painting."), sureYes: L2("Trotzdem laden", "Load anyway"), sureNo: L2("Abbrechen", "Cancel"),
    prev: L2("Frame zurück", "Previous frame"), next: L2("Frame vor", "Next frame"),
    frame: L2("Frame {i} / {n}", "Frame {i} / {n}"),
    play: L2("Abspielen", "Play"), pause: L2("Pause", "Pause"),
    copyPrev: L2("Vom letzten Frame übernehmen", "Copy previous frame"),
    clearF: L2("Frame leeren", "Clear frame"), undo: L2("Rückgängig", "Undo"), redo: L2("Wiederholen", "Redo"),
    onion: L2("Zwiebelhaut", "Onion skin"), hideVid: L2("Video ausblenden", "Hide video"),
    color: L2("Farbe", "Colour"), picker: L2("Pipette (C)", "Picker (C)"), pickOn: L2("Klick ins Bild nimmt die Farbe", "Click the image to take the colour"),
    colorNote: L2("C drücken, dann ins Bild klicken. Die Farbe kommt immer aus dem Video.", "Press C, then click the image. The colour always comes from the video."),
    tabPaint: L2("Malen", "Paint"), tabAuto: L2("Auto", "Auto"), tabExport: L2("Export", "Export"),
    cmPick: L2("Pipette", "Picker"), cmMix: L2("Mischen", "Mix"), cmSpecial: L2("Spezial", "Special"),
    hue: L2("Farbton", "Hue"), light: L2("Helligkeit", "Lightness"), sat: L2("Sättigung", "Saturation"),
    mixNote: L2("Drei Regler mischen deine Farbe, du malst sofort damit.", "Three sliders mix your colour, you paint with it right away."),
    neonH: L2("Neon", "Neon"), metalH: L2("Metallic", "Metallic"), soon: L2("kommt bald", "coming soon"), glow: L2("Leuchten", "Glow"),
    neonNote: L2("Heller Kern mit farbigem Schein. Gilt für alle Werkzeuge außer dem Radierer.", "Bright core with a coloured glow. Works with every tool except the eraser."),
    NPink: L2("Pink", "Pink"), NRed: L2("Rot", "Red"), NOrange: L2("Orange", "Orange"), NYellow: L2("Gelb", "Yellow"), NGreen: L2("Grün", "Green"), NCyan: L2("Cyan", "Cyan"), NBlue: L2("Blau", "Blue"), NViolet: L2("Violett", "Violet"),
    autoH: L2("Automatisch malen", "Paint automatically"), slotsH: L2("Gespeicherte Paletten", "Saved palettes"),
    fs: L2("Vollbild", "Fullscreen"), fsOff: L2("Vollbild beenden", "Exit fullscreen"), sideTog: L2("Einstellungen ein- oder ausklappen", "Show or hide settings"),
    recent: L2("Zuletzt genommen", "Recently picked"),
    tool: L2("Werkzeug", "Tool"),
    pen: L2("Stift", "Pen"), brush: L2("Pinsel", "Brush"), hair: L2("Haarpinsel", "Hair brush"), hairS: L2("Haar", "Hair"), pressure: L2("Druck", "Pressure"),
    hairNote: L2("Buschig, mit Streifen und Schlieren. Mehr Druck fächert die Haare auf.", "Bushy, with streaks and smears. More pressure fans the hairs out."),
    frameH: L2("Einzelbild", "Single frame"), frameSave: L2("Aktuellen Frame als PNG", "Current frame as PNG"),
    frameInfo: L2("PNG · {w} × {h} · native Auflösung, wie oben eingestellt", "PNG · {w} × {h} · native resolution, as set above"),
    frameDone: L2("Frame {i} als PNG gespeichert ({w} × {h}).", "Frame {i} saved as PNG ({w} × {h})."), spray: L2("Spraydose", "Spray can"), eraser: L2("Radierer", "Eraser"),
    size: L2("Größe", "Size"), opacity: L2("Deckkraft", "Opacity"), smooth: L2("Glättung", "Smoothing"), hard: L2("Härte", "Hardness"),
    crayon: L2("Wachsmalkreide", "Wax crayon"), crayonS: L2("Kreide", "Crayon"), grain: L2("Körnung", "Grain"),
    flowL: L2("Frame-Modus", "Frame mode"), fActive: L2("Active Frames", "Active Frames"), fCalm: L2("Calm Frames", "Calm Frames"), calmL: L2("Ruhe", "Calm"),
    flowNote: L2("Striche bleiben stehen und wandern bei Schwenks mit.", "Strokes stay put and follow camera pans."),
    ptype: L2("Pinseltyp", "Brush type"), tStroke: L2("Pinsel", "Brush"), tSpray: L2("Spray", "Spray"), tCrayon: L2("Wachsmalkreide", "Wax crayon"), tHair: L2("Haarpinsel", "Hair brush"),
    guideL: L2("Strichführung", "Stroke guidance"), gClassic: L2("Klassisch", "Classic"), gOrganic: L2("Organisch", "Organic"),
    guideNote: L2("Lange Linien folgen den Formen wie nachgezeichnet. Humanize macht daraus lockere Bündel.", "Long lines follow the shapes as if traced. Humanize turns them into loose bundles."),
    mpBatchDone: L2("Magic Paint in {n} Frames übernommen.", "Magic Paint applied to {n} frames."),
    mpNext: L2("Für alle folgenden Frames übernehmen", "Apply to all following frames"), mpAll: L2("Auf alle Frames anwenden", "Apply to all frames"),
    mpBatchNote: L2("Ohne Bestätigen, etwa 1 bis 2 s pro Frame. Schon bemalte Frames werden übersprungen.", "No confirming, about 1 to 2 s per frame. Frames already painted are skipped."),
    density: L2("Dichte", "Density"), drop2: L2("Tropfengröße", "Droplet size"),
    smoothNote: L2("Glättung zieht den Strich weich hinter der Maus her.", "Smoothing lets the stroke trail softly behind the mouse."),
    fps: L2("Bildrate", "Frame rate"), fpsLock: L2("Die Bildrate lässt sich nur ändern, solange noch nichts gemalt ist.", "The frame rate can only be changed while nothing is painted yet."),
    fpsInfo: L2("{n} Frames bei {f} Bildern/s", "{n} frames at {f} fps"),
    exportH: L2("Export", "Export"), withVid: L2("Video + Painting", "Video + painting"), onlyPaint: L2("Nur Painting", "Painting only"),
    onlyNote: L2("Nur die Bemalung auf weißem Hintergrund.", "Only the painting on a white background."),
    withNote: L2("Die Bemalung liegt als Overlay über dem Video.", "The painting sits as an overlay on the video."),
    bitrate: L2("Bitrate (variabel)", "Bitrate (variable)"), audio: L2("Ton des Videos mitnehmen", "Keep the video's sound"),
    exportInfo: L2("MP4 · H.264 · {w} × {h} (Full HD) · {f} Bilder/s · variable Bitrate um {br} Mbit/s", "MP4 · H.264 · {w} × {h} (Full HD) · {f} fps · variable bitrate around {br} Mbps"),
    save: L2("Als MP4 exportieren", "Export as MP4"), cancel: L2("Abbrechen", "Cancel"),
    working: L2("Frame {i} von {n} · {p} %", "Frame {i} of {n} · {p}%"), audioW: L2("Ton wird kodiert …", "Encoding sound …"),
    done: L2("Fertig: {mb} MB gespeichert.", "Done: {mb} MB saved."), cancelled: L2("Export abgebrochen.", "Export cancelled."),
    noAudio: L2("Ohne Ton, das Video hat keinen lesbaren Ton oder der Browser kann ihn nicht kodieren.", "Without sound: the video has no readable sound or the browser cannot encode it."),
    noSupport: L2("Dieser Browser kann kein H.264 kodieren. Bitte einen aktuellen Chrome, Edge oder Safari nutzen.", "This browser cannot encode H.264. Please use a current Chrome, Edge or Safari."),
    failed: L2("Export fehlgeschlagen: {e}", "Export failed: {e}"),
    bad: L2("Diese Datei konnte nicht als Video geöffnet werden.", "This file could not be opened as a video."),
    loading: L2("Frame wird geladen …", "Loading frame …"),
    qpApplied: L2("Übernommen. Im nächsten Frame wird dieselbe Fläche vorbereitet.", "Applied. The next frame prepares the same area."),
    qpRepick: L2("Neue Farbe", "New colour"),
    qpNext: L2("Für alle folgenden Frames übernehmen", "Apply to all following frames"), qpAll: L2("Auf alle Frames anwenden", "Apply to all frames"),
    qpBatchNote: L2("Malt jeden Frame automatisch. Schon bemalte werden übersprungen, Bestehendes bleibt.", "Paints every frame automatically. Painted ones are skipped, existing paint stays."),
    qpBatchRun: L2("Frame {i} von {n} wird gemalt …", "Painting frame {i} of {n} …"), qpStop: L2("Stopp", "Stop"),
    qpBatchDone: L2("Quickpaint in {n} Frames übernommen.", "Quickpaint applied to {n} frames."), qpBatchStop: L2("Gestoppt nach {n} Frames.", "Stopped after {n} frames."),
    qpAllDone: L2("Alle Frames haben diese Einstellung schon.", "All frames already have this setting."),
    qpH: L2("Quickpaint", "Quickpaint"), qpStart: L2("Quickpaint starten (Q)", "Start Quickpaint (Q)"),
    qpNote: L2("Wähl eine Farbe im Bild, Quickpaint malt diese Fläche automatisch aus.", "Pick a colour in the image and Quickpaint paints that area for you."),
    qpPick: L2("Farbe im Video wählen · Linksklick legt sie fest", "Pick a colour in the video · left click fixes it"),
    qpTune: L2("Härte einstellen · Linksklick ins Bild übernimmt", "Set the hardness · left click on the image applies"),
    qpHard: L2("Härte", "Hardness"), qpHardNote: L2("Niedrig nimmt ähnliche Farben mit, hoch nur fast genau diese.", "Low takes similar colours too, high only almost exactly this one."),
    qpHuman: L2("Humanize", "Humanize"), qpAngle: L2("Winkel", "Angle"), qpWidth: L2("Strichstärke", "Stroke width"),
    qpOk: L2("Übernehmen", "Apply"), qpNo: L2("Abbrechen", "Cancel"), qpSeed: L2("Andere Variante", "Other variant"),
    qpKey: L2("Farbe", "Colour"),
    mpH: L2("Magic Paint", "Magic Paint"), mpStart: L2("Magic Paint starten (M)", "Start Magic Paint (M)"),
    mpNote: L2("Mehrere Malschichten mit eigener Farbpalette, automatisch über das ganze Bild.", "Several paint layers with their own colour palette, over the whole image."),
    mpLayers: L2("Qualität (Schichten)", "Quality (layers)"), mpWork: L2("Schicht {i} von {n} wird gemalt …", "Painting layer {i} of {n} …"),
    mpDone: L2("{n} Schichten fertig · Linksklick ins Bild oder Enter übernimmt", "{n} layers done · left click on the image or Enter applies"),
    close: L2("Schließen", "Close"), mpApplied: L2("Übernommen. Im nächsten Frame geht es mit derselben Palette weiter.", "Applied. The next frame continues with the same palette."),
    mpLocked: L2("Palette und Strichmuster bleiben auf allen Frames gleich.", "Palette and stroke pattern stay the same on every frame."),
    mpNew: L2("Die Palette wird aus diesem Frame berechnet.", "The palette is computed from this frame."),
    mpNewPal: L2("Neue Palette", "New palette"), mpCover: L2("Deckung", "Coverage"),
    mpSlot: L2("Slot {n}", "Slot {n}"), mpEmpty: L2("leer", "empty"), mpLoad: L2("Laden", "Load"), mpSave: L2("Speichern", "Save"),
    mpSaved: L2("Magic-Paint-Palette in Slot {n} gespeichert.", "Magic Paint palette saved to slot {n}."),
    mpSlotsNote: L2("Merkt sich Palette, Strichmuster und Regler für diese Sitzung.", "Keeps palette, stroke pattern and sliders for this session."),
    mpWidth: L2("Strichstärke (Basis)", "Stroke width (base)"), mpAngle: L2("Winkel (Basis)", "Angle (base)"),
    keys: L2("Tasten: C Pipette · Q Quickpaint · M Magic Paint · F Vollbild · I O Bereich · D halten: Bemalung aus · P B H S W E Werkzeuge · ← → Frame · Leertaste Abspielen · [ ] Größe · Strg+Z Rückgängig", "Keys: C picker · Q Quickpaint · M Magic Paint · F fullscreen · I O range · hold D: hide paint · P B H S W E tools · ← → frame · Space play · [ ] size · Ctrl+Z undo"),
    howH: L2("So funktioniert’s", "How it works"),
    how1: L2("Das Video wird in Frames zerlegt, je nach Bildrate 5, 15 oder 30 pro Sekunde. Jeder Frame hat seine eigene Malebene. Mit den Pfeilen springst du von Frame zu Frame, und in jedem Frame siehst du genau das, was du dort gemalt hast. Mit „Vom letzten Frame übernehmen“ holst du die Zeichnung des vorherigen Frames, um sie für die Animation nur leicht anzupassen. Die Zwiebelhaut zeigt den letzten Frame blass darunter.",
              "The video is split into frames, 5, 15 or 30 per second depending on the frame rate. Each frame has its own paint layer. The arrows jump from frame to frame, and each frame shows exactly what you painted there. “Copy previous frame” brings over the drawing of the frame before, so you only adjust it slightly for the animation. Onion skin shows the previous frame faintly underneath."),
    how2: L2("Farben nimmst du mit der Pipette aus dem Video (C drücken und ins Bild klicken), mischst sie unter „Mischen“ mit Farbton, Helligkeit und Sättigung oder wählst unter „Spezial“ eine Neonfarbe, die leuchtet. Stift malt harte Linien, Pinsel weiche, die Spraydose sprüht Punkte und sprüht weiter, solange du die Maustaste hältst. Deckkraft gilt für den ganzen Strich, er wird also nicht fleckig, wo er sich überlappt. Glättung zieht den Strich etwas hinter der Maus her, so werden Linien ruhig. Mit Grafiktablett reagieren Stift und Pinsel auf Druck.",
              "You take colours from the video with the picker (press C and click the image), mix them under “Mix” with hue, lightness and saturation, or choose a glowing neon colour under “Special”. The pen paints hard lines, the brush soft ones, the spray can sprays dots and keeps spraying while you hold the button. Opacity applies to the whole stroke, so it does not get blotchy where it overlaps. Smoothing lets the stroke trail a little behind the mouse, which calms lines. With a graphics tablet, pen and brush respond to pressure."),
    how4: L2("Quickpaint malt eine Farbfläche automatisch aus, wie ein Chroma Key. Die Härte bestimmt, wie streng die Maske auf die gewählte Farbe reagiert. Gefüllt wird mit Schraffur-Strichen im eingestellten Winkel. Humanize macht daraus eine Handskizze: Striche werden ungleich lang, leicht gebogen, verschieden kräftig, es kommen Kreuzschraffur und skizzierte Umrisse dazu, und die Striche dürfen ein kleines Stück über den Rand laufen, aber nie weit. Als Pinseltyp gibt es Pinsel, Spray, Wachsmalkreide und Haarpinsel. Bei der Strichführung „Organisch“ laufen lange Linien in gleichmäßigem Abstand an den Formen im Bild entlang, Humanize teilt sie in Bündel. „Klassisch“ ist die Schraffur im festen Winkel. Solange du D gedrückt hältst, ist die ganze Bemalung ausgeblendet und du siehst das Original.",
               "Quickpaint fills a colour area automatically, like a chroma key. Hardness sets how strictly the mask reacts to the chosen colour. It fills with hatching strokes at the set angle. Humanize turns that into a hand sketch: strokes get uneven lengths, slight curves and varying weight, cross-hatching and sketched outlines are added, and strokes may run slightly past the edge, but never far. Brush types are brush, spray, wax crayon and hair brush. With the stroke guidance “Organic” long, evenly spaced lines run along the shapes in the image, humanize splits them into bundles. “Classic” is the hatching at a fixed angle. While you hold D, all painting is hidden and you see the original."),
    how5: L2("Magic Paint nimmt dir die Schichtarbeit ab: Es sucht die wichtigsten Farben im Frame (4 bis 16, je nach Qualität), sortiert sie nach Fläche und malt jede als Quickpaint-Schicht in genau dieser Farbe. Frühe Schichten sind großzügig und dick und überlappen, spätere werden feiner und genauer. So ist am Ende fast das ganze Bild gezeichnet. Weil jeder Frame neu gezeichnet wird, wirken die Striche im Video lebendig, wie bei echter Handanimation. Im Modus Calm Frames bleiben die Striche dagegen von Frame zu Frame an ihrem Platz, das Video wirkt ruhiger.",
               "Magic Paint takes the layer work off your hands: it finds the main colours in the frame (4 to 16 depending on quality), sorts them by area and paints each as a Quickpaint layer in exactly that colour. Early layers are generous, thick and overlapping, later ones get finer and more precise. In the end almost the whole image is drawn. Because each frame is drawn anew, the strokes look alive in the video, like real hand animation. In Calm Frames mode the strokes stay in place from frame to frame instead, so the video looks calmer."),
    how3: L2("Der Export rechnet jeden Frame neu und kodiert ihn als H.264 in Full HD, 1920 × 1080, bei Hochkant-Videos 1080 × 1920. Die Bitrate ist variabel, der Regler gibt den Mittelwert vor. Du kannst die Bemalung über dem Video exportieren oder nur die Bemalung auf Weiß.",
              "The export renders every frame again and encodes it as H.264 in Full HD, 1920 × 1080, or 1080 × 1920 for portrait videos. The bitrate is variable, the slider sets the average. You can export the painting over the video, or only the painting on white.")
  };
  function t(k) { return TX[k][lang]; }
  function fmt(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function canvas(w, h) { if (WK) return new OffscreenCanvas(w, h); var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function dec(v, n) { var s = v.toFixed(n); return lang === "de" ? s.replace(".", ",") : s; }

  // ---------- Werkzeuge ----------
  var TOOLS = {
    pen:    { key: "p", set: { size: 4, opacity: 100, smooth: 40 } },
    brush:  { key: "b", set: { size: 26, opacity: 80, smooth: 40, hard: 35 } },
    hair:   { key: "h", set: { size: 34, opacity: 100, smooth: 35, pressure: 50 } },   // Haarpinsel aus Draw Space (v0.55)
    spray:  { key: "s", set: { size: 50, opacity: 100, smooth: 20, density: 45, drop: 2 } },
    crayon: { key: "w", set: { size: 22, opacity: 100, smooth: 30, grain: 55 } },
    eraser: { key: "e", set: { size: 30, opacity: 100, smooth: 30, hard: 70 } }
  };
  var RANGES = { size: [1, 200, "px"], opacity: [1, 100, " %"], smooth: [0, 95, " %"], hard: [0, 100, " %"], density: [1, 100, " %"], drop: [1, 8, "px"], grain: [0, 100, " %"], pressure: [0, 100, " %"] };
  var ICONS = {
    hair: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 2 L20 7 L15.5 11.5 L10.5 6.5 Z" fill="currentColor"/><path d="M10.5 9 C8 11 6 13 3 21 M12 10.5 C9.5 13 7.5 16 5 21.5 M9.5 7.5 C7 9.5 4.5 13 2 19 M13.5 12 C11 14.5 9.5 17.5 7.5 22" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 L6 14 L16 4 L20 8 L10 18 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20 L6 14 L10 18 Z" fill="currentColor"/></svg>',
    brush: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3 L21 10 L13 14 L10 11 Z" fill="currentColor"/><path d="M10 12 C6 12 6 17 3 21 C8 21 12 19 12 15" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    spray: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="8" height="12" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="5" width="4" height="4" fill="currentColor"/><rect x="3" y="4" width="2" height="2" fill="currentColor"/><rect x="5" y="8" width="2" height="2" fill="currentColor"/><rect x="2" y="10" width="2" height="2" fill="currentColor"/><rect x="6" y="3" width="2" height="2" fill="currentColor"/></svg>',
    crayon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 L4 15 L14 5 L19 10 L9 20 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 19 L4 15 L7 12 L12 17 L9 20 Z" fill="currentColor"/><path d="M14 5 L16 3 L21 8 L19 10" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    eraser: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15 L12 6 L19 13 L12 20 L8 20 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 15 L7.5 10.5 L14.5 17.5 L12 20 L8 20 Z" fill="currentColor"/><path d="M12 20 H21" stroke="currentColor" stroke-width="2"/></svg>',
    pick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4 L20 10 L17 13 L11 7 Z" fill="currentColor"/><path d="M12.5 8.5 L5 16 L4 20 L8 19 L15.5 11.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
  };

  // ---------- Zustand ----------
  // F: Projekt { file, url, name, dur, vw, vh, fps, n, ow, oh, idx, paints: { i: {cv}|{blob} } }
  var F = null, V = null;
  var S = { qp: { hard: 55, human: 55, angle: 35, width: 9, seed: 7, type: "stroke", flow: "active", calm: 60, guide: "classic" }, mp: { layers: 10, human: 55, angle: 35, width: 10, seed: 3, type: "stroke", flow: "active", calm: 60, guide: "classic" }, tool: "brush", sets: {}, color: "#1A1A1A", recent: [], onion: false, hideVid: false, mode: "video", mbit: 12, audio: true, fpsI: 1, cmode: "pick", neon: null, glow: 60, tab: "paint", sideOpen: true };
  Object.keys(TOOLS).forEach(function (k) { S.sets[k] = Object.assign({}, TOOLS[k].set); });
  function set() { return S.sets[S.tool]; }
  function painted() { return Object.keys(F ? F.paints : {}).length + (V && V.dirty ? 1 : 0); }
  // I/O-Bereich (seit v0.72): Export und „auf alle Frames“ laufen nur von In bis Out
  function ioRange() { if (!F) return { a: 0, b: 0 }; var a = F.inF == null ? 0 : F.inF, b = F.outF == null ? F.n - 1 : F.outF; a = clamp(a, 0, F.n - 1); b = clamp(b, a, F.n - 1); return { a: a, b: b }; }
  function ioSet(which) {
    if (!F || F.photo) return;
    if (which === "in") { F.inF = F.idx; if (F.outF != null && F.outF < F.idx) F.outF = null; }
    else if (which === "out") { F.outF = F.idx; if (F.inF != null && F.inF > F.idx) F.inF = null; }
    else { F.inF = null; F.outF = null; }
    if (F.inF === 0) F.inF = null; if (F.outF === F.n - 1) F.outF = null;
    updateBar(); if (S.tab === "export") updateSide();
  }
  function tFrame(i) { return Math.min((i + 0.5) / F.fps, Math.max(0, F.dur - 0.001)); }

  // ---------- Laden ----------
  function askLoad(file) {
    storeCurrent();
    if (F && painted()) { V.pendingFile = file; noteSure(); return; }
    loadFile(file);
  }
  function loadFile(file) {
    var isImg = !!file && (/^image\/(jpeg|png|webp)$/.test(file.type || "") || /\.(jpe?g|png|webp)$/i.test(file.name || ""));
    if (!file || !isImg && !/^video\//.test(file.type || "") && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name || "")) { note(t("bad")); return; }
    stopPlay(); dropReader();
    if (F && F.url) URL.revokeObjectURL(F.url);
    F = { file: file, url: URL.createObjectURL(file), name: (file.name || "video").replace(/\.[^.]+$/, ""), dur: 0, vw: 0, vh: 0, fps: RATES[S.fpsI], n: 1, ow: 1920, oh: 1080, idx: 0, paints: {}, photo: isImg, inF: null, outF: null };
    buildUI();
  }
  function onMeta() {
    if (F.photo) {   // Foto (seit v0.72): ein einziger Frame, die Malfläche hat das Seitenverhältnis des Fotos, lange Seite 1920
      var im = V.img; F.vw = im.naturalWidth; F.vh = im.naturalHeight; F.dur = 0; F.n = 1;
      if (!F.vw || !F.vh) { note(t("bad")); return; }
      var ps = 1920 / Math.max(F.vw, F.vh); F.ow = Math.max(2, Math.round(F.vw * ps / 2) * 2); F.oh = Math.max(2, Math.round(F.vh * ps / 2) * 2);
    } else {
      var v = V.vid;
      F.dur = v.duration || 0; F.vw = v.videoWidth; F.vh = v.videoHeight;
      if (!F.vw || !isFinite(F.dur)) { note(t("bad")); return; }
      if (F.vh > F.vw) { F.ow = 1080; F.oh = 1920; } else { F.ow = 1920; F.oh = 1080; }
      F.n = Math.max(1, Math.floor(F.dur * F.fps));
    }
    V.layer = canvas(F.ow, F.oh); V.stroke = canvas(F.ow, F.oh); V.tmp = canvas(F.ow, F.oh); V.frameCv = canvas(F.ow, F.oh);
    V.lx = V.layer.getContext("2d"); V.sx = V.stroke.getContext("2d");
    layout(); updateSide(); goFrame(F.idx || 0);
  }

  // Videobild "contain" auf Schwarz in die Full-HD-Fläche
  function drawVideo(ctx, vid, W, H) {
    var vw = vid.videoWidth || vid.naturalWidth || vid.displayWidth, vh = vid.videoHeight || vid.naturalHeight || vid.displayHeight;
    ctx.fillStyle = F && F.photo ? "#fff" : "#000"; ctx.fillRect(0, 0, W, H);
    var s = Math.min(W / vw, H / vh), w = vw * s, h = vh * s;
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(vid, (W - w) / 2, (H - h) / 2, w, h);
  }
  function seek(v, tm) {
    return new Promise(function (res) {
      if (Math.abs(v.currentTime - tm) < 1e-4 && v.readyState >= 2) { res(); return; }
      var done = function () { v.removeEventListener("seeked", done); res(); };
      v.addEventListener("seeked", done); v.currentTime = tm;
    });
  }

  // ---------- Frames speichern und laden ----------
  function hasInk(cv) {
    var d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    for (var i = 3; i < d.length; i += 16) if (d[i]) return true;
    return false;
  }
  function storeCurrent() {
    if (!F || !V || !V.layer || !V.dirty) return;
    V.dirty = false;
    var i = F.idx, ts0 = performance.now();
    // Seit v0.73 wird die Kopie geprüft, nicht die Malebene selbst: häufiges Zurücklesen würde die Malebene im Browser
    // von der Grafikkarte in den Hauptspeicher verschieben, danach wäre jedes Zeichnen langsamer
    var copy = canvas(F.ow, F.oh); copy.getContext("2d").drawImage(V.layer, 0, 0);
    storeCanvas(i, copy); pfAdd("store", performance.now() - ts0);
  }
  function storeCanvas(i, copy) {   // fertige Bemalung eines Frames ablegen (Leinwand wird übernommen)
    if (!hasInk(copy)) { delete F.paints[i]; drawStrip(); return; }
    var rec = { cv: copy }, ff = F; F.paints[i] = rec;
    copy.toBlob(function (b) { if (ff.paints[i] === rec && b) { delete rec.cv; rec.blob = b; } }, "image/png");
    drawStrip();
  }
  function paintSource(i) {
    var r = F && F.paints[i];
    if (!r) return Promise.resolve(null);
    if (r.cv) return Promise.resolve(r.cv);
    return createImageBitmap(r.blob);
  }
  var loadTok = 0;
  async function goFrame(i) {
    if (!F || !V || !V.layer) return;
    i = clamp(i, 0, F.n - 1);
    if (V.qp) { V.qp.gen = 0; V.qp.mask = null; V.qp.applied = true; }
    if (V.mp) { mpTok++; V.mp.result = null; V.mp.preview = null; }
    storeCurrent();
    var tok = ++loadTok;
    F.idx = i; V.loading = true; V.undo = []; V.redo = [];
    updateBar();
    var tv0 = performance.now(), rd = V.batch && !F.photo ? await getReader() : null;   // im Stapel: Decoder statt Springen
    var res = await Promise.all([paintSource(i), S.onion && i > 0 ? paintSource(i - 1) : null, F.photo || rd ? null : seek(V.vid, tFrame(i)), rd ? rd.at(tFrame(i)).catch(function () { return null; }) : null]);
    if (rd && !res[3] && V && F) { F.rd = false; await seek(V.vid, tFrame(i)); }
    pfAdd("video", performance.now() - tv0);
    if (tok !== loadTok || !V) { [res[0], res[1]].forEach(function (b) { if (b && b.close) b.close(); }); return; }
    V.lx.globalCompositeOperation = "source-over"; V.lx.globalAlpha = 1;
    V.lx.clearRect(0, 0, F.ow, F.oh);
    if (res[0]) { V.lx.drawImage(res[0], 0, 0); if (res[0].close) res[0].close(); }
    if (V.onionBmp && V.onionBmp.close) V.onionBmp.close();
    V.onionBmp = res[1] || null;
    drawVideo(V.frameCv.getContext("2d"), F.photo ? V.img : res[3] || V.vid, F.ow, F.oh);
    V.loading = false; V.dirty = false;
    updateBar(); need();
    if (V.mp) mpRefresh();
    if (V.qp) qpRefresh();
  }
  async function reloadOnion() {
    if (!F || !V) return;
    if (V.onionBmp && V.onionBmp.close) V.onionBmp.close();
    V.onionBmp = S.onion && F.idx > 0 ? await paintSource(F.idx - 1) : null;
    need();
  }

  // ---------- Rückgängig ----------
  function snap() { var c = canvas(F.ow, F.oh); c.getContext("2d").drawImage(V.layer, 0, 0); return c; }
  function pushUndo() { V.undo.push(snap()); if (V.undo.length > 12) V.undo.shift(); V.redo = []; updateBar(); }
  function restore(c) { V.lx.globalCompositeOperation = "source-over"; V.lx.globalAlpha = 1; V.lx.clearRect(0, 0, F.ow, F.oh); V.lx.drawImage(c, 0, 0); V.dirty = true; need(); updateBar(); }
  function undo() { if (!V.undo.length || V.loading) return; V.redo.push(snap()); restore(V.undo.pop()); }
  function redo() { if (!V.redo.length || V.loading) return; V.undo.push(snap()); restore(V.redo.pop()); }
  async function copyPrev() {
    if (!F || F.idx === 0 || V.loading) return;
    var src = await paintSource(F.idx - 1);
    pushUndo();
    V.lx.globalCompositeOperation = "source-over"; V.lx.globalAlpha = 1; V.lx.clearRect(0, 0, F.ow, F.oh);
    if (src) { V.lx.drawImage(src, 0, 0); if (src.close) src.close(); }
    V.dirty = true; need();
  }
  function clearFrame() { if (V.loading) return; pushUndo(); V.lx.clearRect(0, 0, F.ow, F.oh); V.dirty = true; need(); }

  // ---------- Malen ----------
  var dabCache = { key: "", c: null };
  function dab(size, hard, color) {
    var key = size + "|" + hard + "|" + color;
    if (dabCache.key === key) return dabCache.c;
    var r = Math.max(1, size / 2), d = Math.ceil(r * 2) + 2, c = canvas(d, d), x = c.getContext("2d");
    var g = x.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, r), h = clamp(hard / 100, 0, 0.98);
    g.addColorStop(0, color); g.addColorStop(h, color); g.addColorStop(1, color.length === 7 ? color + "00" : "rgba(0,0,0,0)");
    x.fillStyle = g; x.beginPath(); x.arc(d / 2, d / 2, r, 0, Math.PI * 2); x.fill();
    dabCache = { key: key, c: c };
    return c;
  }
  // Papierkörnung für Wachsmalkreide: kachelbares Rauschen, die Schwelle steuert, wie viel Papier durchscheint
  var GRAIN = null, grainCache = {};
  function grainTile() {
    if (GRAIN) return GRAIN;
    var N = 256, out = new Float32Array(N * N), R = rng(4242);
    [[32, 0.22], [64, 0.3], [128, 0.28], [256, 0.2]].forEach(function (o) {
      var g = o[0], v = new Float32Array(g * g); for (var i = 0; i < v.length; i++) v[i] = R();
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        var fx = x / N * g, fy = y / N * g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, x1 = (x0 + 1) % g, y1 = (y0 + 1) % g;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        var a = v[y0 * g + x0] * (1 - tx) + v[y0 * g + x1] * tx, b = v[y1 * g + x0] * (1 - tx) + v[y1 * g + x1] * tx;
        out[y * N + x] += (a * (1 - ty) + b * ty) * o[1];
      }
    });
    GRAIN = out; return out;
  }
  function grainCanvas(amount) {   // amount 0..100
    var key = Math.round(amount); if (grainCache[key]) return grainCache[key];
    var g = grainTile(), N = 256, c = canvas(N, N), x = c.getContext("2d"), id = x.createImageData(N, N), th = 0.3 + key / 100 * 0.28;
    for (var i = 0; i < N * N; i++) { var a = clamp((g[i] - th) / 0.07, 0, 1); id.data[i * 4 + 3] = Math.round(a * 255); }
    x.putImageData(id, 0, 0); grainCache[key] = c; return c;
  }
  function applyGrain(ctx, W, H, amount, ox, oy) {
    var pat = ctx.createPattern(grainCanvas(amount), "repeat");
    ctx.save(); ctx.globalCompositeOperation = "destination-in"; ctx.globalAlpha = 1;
    ctx.translate(ox || 0, oy || 0); ctx.fillStyle = pat; ctx.fillRect(-(ox || 0), -(oy || 0), W, H); ctx.restore();
  }
  function grainedStroke() {   // Strichebene mit Körnung in V.tmp
    var tx = V.tmp.getContext("2d"); tx.globalCompositeOperation = "source-over"; tx.globalAlpha = 1; tx.clearRect(0, 0, F.ow, F.oh); tx.drawImage(V.stroke, 0, 0);
    applyGrain(tx, F.ow, F.oh, set().grain, 0, 0); return V.tmp;
  }
  function inkColor() { return S.tool === "eraser" ? "#000000" : S.neon || S.color; }
  // ---------- Farbmischung (seit v0.71): Farbton, Sättigung, Helligkeit ----------
  function hexHsl(h) {
    var c = hexRgb(h), r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, hu = 0, sa = 0;
    if (d > 1e-6) {
      sa = d / (1 - Math.abs(2 * l - 1));
      hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hu = (hu * 60 + 360) % 360;
    }
    return [Math.round(hu), Math.round(sa * 100), Math.round(l * 100)];
  }
  function hslHex(hu, sa, l) {
    sa /= 100; l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * sa, x = c * (1 - Math.abs((hu / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0, k = Math.floor(hu / 60) % 6;
    if (k === 0) { r = c; g = x; } else if (k === 1) { r = x; g = c; } else if (k === 2) { g = c; b = x; } else if (k === 3) { g = x; b = c; } else if (k === 4) { r = x; b = c; } else { r = c; b = x; }
    return hex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  function hslTracks() {   // Verläufe hinter den Reglern zeigen, was der Regler bewirkt
    var h = S.hsl || hexHsl(S.color), q = function (id) { return V && V.root.querySelector("#fp-hsl-" + id); };
    var a = q("h"), b = q("s"), c = q("l");
    if (a) a.style.background = "linear-gradient(90deg," + [0, 60, 120, 180, 240, 300, 360].map(function (d) { return hslHex(d % 360, Math.max(h[1], 60), 50); }).join(",") + ")";
    if (b) b.style.background = "linear-gradient(90deg," + hslHex(h[0], 0, h[2]) + "," + hslHex(h[0], 100, h[2]) + ")";
    if (c) c.style.background = "linear-gradient(90deg,#000," + hslHex(h[0], h[1], 50) + ",#fff)";
  }
  // ---------- Spezialfarben (seit v0.71): Neon ----------
  // Der Strich wird in der Neonfarbe gezeichnet und beim Anzeigen und Übernehmen umgebaut: farbiger Schein außen
  // (weicher Schatten), kräftiger Körper und ein fast weißer Kern, der zum Rand hin ausläuft. Gerechnet wird nur im
  // Rechteck um den Strich, damit es beim Malen flüssig bleibt.
  var NEON = [["#FF2079", "NPink"], ["#FF3131", "NRed"], ["#FF8A00", "NOrange"], ["#FFF01F", "NYellow"], ["#39FF14", "NGreen"], ["#00F0FF", "NCyan"], ["#1F51FF", "NBlue"], ["#BC13FE", "NViolet"]];
  function neonName(h) { for (var i = 0; i < NEON.length; i++) if (NEON[i][0] === h) return t(NEON[i][1]); return h; }
  // Alles Weiche (Schein, Kernmaske) wird auf halber Auflösung gerechnet, und während des Malens nur das neue Stück
  // samt Umgebung (V.nbb): Unschärfe braucht keine feinen Pixel, und der Rest des Strichs bleibt, wie er war.
  function neonOf(src) {
    var K = 0.5;
    if (!V.neo || V.neo.width !== F.ow || V.neo.height !== F.oh) { V.neo = canvas(F.ow, F.oh); V.neo2 = canvas(F.ow, F.oh); V.neoS = canvas(Math.ceil(F.ow * K), Math.ceil(F.oh * K)); V.neoM = canvas(Math.ceil(F.ow * K), Math.ceil(F.oh * K)); V.neoNew = true; }
    var nx = V.neo.getContext("2d"), sx = V.neoS.getContext("2d"), mx = V.neoM.getContext("2d"), cx = V.neo2.getContext("2d");
    if (V.neoNew) { [nx, sx, mx, cx].forEach(function (c) { c.clearRect(0, 0, c.canvas.width, c.canvas.height); }); V.neoNew = false; }
    var bb = V.nbb; if (!bb) return V.neo; V.nbb = null;
    var st = set(), sz = Math.max(3, st.size), g = S.glow / 100, R1 = sz * (0.5 + 2.3 * g), pad = R1 * 2 + 4;
    var x0 = Math.max(0, Math.floor((bb.x0 - pad) / 2) * 2), y0 = Math.max(0, Math.floor((bb.y0 - pad) / 2) * 2), x1 = Math.min(F.ow, Math.ceil((bb.x1 + pad) / 2) * 2), y1 = Math.min(F.oh, Math.ceil((bb.y1 + pad) / 2) * 2), w = x1 - x0, h = y1 - y0;
    if (w <= 0 || h <= 0) return V.neo;
    var ix0 = Math.max(0, x0 - Math.ceil(pad / 2) * 2), iy0 = Math.max(0, y0 - Math.ceil(pad / 2) * 2), ix1 = Math.min(F.ow, x1 + Math.ceil(pad / 2) * 2), iy1 = Math.min(F.oh, y1 + Math.ceil(pad / 2) * 2), iw = ix1 - ix0, ih = iy1 - iy0;
    var X = x0 * K, Y = y0 * K, Wk = w * K, Hk = h * K, off = V.neoS.width + 4 * R1 + 50;
    function clip(c, a, b2, c2, d) { c.save(); c.beginPath(); c.rect(a, b2, c2, d); c.clip(); c.clearRect(a, b2, c2, d); }
    // Schein: äußerer weiter und innerer enger Schatten, nur der Schatten wird gezeichnet
    clip(sx, X, Y, Wk, Hk); sx.shadowColor = S.neon; sx.shadowOffsetX = off;
    sx.shadowBlur = R1 * K; sx.globalAlpha = 0.5 + 0.5 * g; sx.drawImage(src, ix0, iy0, iw, ih, ix0 * K - off, iy0 * K, iw * K, ih * K);
    if (g > 0.05) { sx.shadowBlur = R1 * 0.55 * K; sx.globalAlpha = 0.85 * g; sx.drawImage(src, ix0, iy0, iw, ih, ix0 * K - off, iy0 * K, iw * K, ih * K); }   // dichterer Schein nah am Strich
    sx.shadowBlur = sz * 0.45 * K; sx.globalAlpha = 1; sx.drawImage(src, ix0, iy0, iw, ih, ix0 * K - off, iy0 * K, iw * K, ih * K); sx.restore();
    // Kernmaske: die eigene unscharfe Form, zweimal übereinander, damit der Kern zur Mitte hin dichter wird
    clip(mx, X, Y, Wk, Hk); mx.shadowColor = "#000"; mx.shadowOffsetX = off;
    mx.shadowBlur = sz * 0.32 * K; mx.drawImage(src, ix0, iy0, iw, ih, ix0 * K - off, iy0 * K, iw * K, ih * K);
    mx.shadowBlur = sz * 0.18 * K; mx.drawImage(src, ix0, iy0, iw, ih, ix0 * K - off, iy0 * K, iw * K, ih * K); mx.restore();
    // Kern: Strich fast weiß getönt und mit der Maske zum Rand hin ausgeblendet
    clip(cx, x0, y0, w, h); cx.drawImage(src, x0, y0, w, h, x0, y0, w, h);
    cx.globalCompositeOperation = "source-in"; cx.fillStyle = shade(hexRgb(S.neon), 0.78); cx.fillRect(x0, y0, w, h);
    cx.globalCompositeOperation = "destination-in"; cx.drawImage(V.neoM, X, Y, Wk, Hk, x0, y0, w, h); cx.drawImage(V.neoM, X, Y, Wk, Hk, x0, y0, w, h); cx.restore();
    clip(nx, x0, y0, w, h); nx.imageSmoothingQuality = "high";
    nx.drawImage(V.neoS, X, Y, Wk, Hk, x0, y0, w, h);   // Schein
    nx.drawImage(src, x0, y0, w, h, x0, y0, w, h);      // Körper scharf in der Neonfarbe
    nx.drawImage(V.neo2, x0, y0, w, h, x0, y0, w, h);   // heller Kern
    nx.restore();
    return V.neo;
  }
  function strokeImg() { var im = S.tool === "crayon" ? grainedStroke() : V.stroke; return S.neon && S.tool !== "eraser" ? neonOf(im) : im; }
  function growBB(a, b) {
    var pd = set().size * 0.75 + 6;
    [V.bb || (V.bb = { x0: a.x, y0: a.y, x1: a.x, y1: a.y }), V.nbb || (V.nbb = { x0: a.x, y0: a.y, x1: a.x, y1: a.y })].forEach(function (bb) {
      bb.x0 = Math.min(bb.x0, a.x - pd, b.x - pd); bb.y0 = Math.min(bb.y0, a.y - pd, b.y - pd); bb.x1 = Math.max(bb.x1, a.x + pd, b.x + pd); bb.y1 = Math.max(bb.y1, a.y + pd, b.y + pd);
    });
  }
  function pressureSize(st, p) { return Math.max(1, st.size * (V.pen ? 0.25 + 0.75 * p : 1)); }
  // ---------- Haarpinsel (übernommen aus Draw Space) ----------
  // Viele feine Haare, jedes folgt der Spitze leicht verzögert (träge), mit eigener Farbnuance und Farbmenge.
  // Die Farbe geht im Strich langsam aus, trockene Haare setzen aus: so entstehen Streifen und Schlieren.
  function hexRgb(h) { var n = parseInt(String(h).slice(1, 7), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function shade(rgb, f) { return "rgb(" + rgb.map(function (v) { return clamp(Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)), 0, 255); }).join(",") + ")"; }
  var HAIR = {
    begin: function (E, p) {
      var o = E.o, n = clamp(Math.round(o.size * 0.8), 10, 70), R = E.R; E.h = [];
      for (var i = 0; i < n; i++) { var r = Math.sqrt(R()) * 0.5, a = R() * Math.PI * 2, sh = (R() - 0.5) * 0.32; E.h.push({ ox: Math.cos(a) * r, oy: Math.sin(a) * r, w: 0.035 + 0.065 * R(), al: 0.35 + 0.5 * R(), c: shade(E.rgb, sh), k: 0.22 + 0.45 * R(), load: 0.8 + 0.2 * R(), dry: 0.6 + 0.8 * R(), x: null, y: null }); }
      E.last = p; this.at(E, p, 0);
    },
    step: function (E, p) {   // Wegstück in gleich lange Schritte teilen
      var a = E.last, dx = p.x - a.x, dy = p.y - a.y, L = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(L / Math.max(1, E.o.size * 0.1)));
      for (var i = 1; i <= n; i++) this.at(E, { x: a.x + dx * i / n, y: a.y + dy * i / n, p: a.p + (p.p - a.p) * i / n }, L / n);
      E.last = p;
    },
    at: function (E, q, d) {
      var o = E.o, pr = o.pressure / 100, splay = o.size * (0.5 + 0.75 * pr) * (E.pen ? 0.4 + 0.6 * q.p : 1), wm = o.size * (0.6 + 0.9 * pr), segs = [], R = E.R;
      E.h.forEach(function (h) {
        var tx = q.x + h.ox * splay, ty = q.y + h.oy * splay;
        if (h.x === null) { h.x = tx; h.y = ty; }
        var nx = h.x + (tx - h.x) * h.k, ny = h.y + (ty - h.y) * h.k;
        h.load = Math.max(0.18, h.load - d / (o.size * 55) * h.dry * (1 - 0.4 * pr));
        if (R() > 0.08 + (1 - h.load) * 0.5 || d === 0) segs.push([h.x, h.y, nx, ny, Math.max(0.4, h.w * wm), h.al * (0.35 + 0.65 * h.load), h.c]);
        h.x = nx; h.y = ny;
      });
      if (!segs.length) return;
      var x = V.sx; x.lineCap = "round";
      segs.forEach(function (sg) { x.globalAlpha = sg[5]; x.strokeStyle = sg[6]; x.lineWidth = sg[4]; x.beginPath(); x.moveTo(sg[0], sg[1]); x.lineTo(sg[2] === sg[0] && sg[3] === sg[1] ? sg[2] + 0.01 : sg[2], sg[3]); x.stroke(); });
      x.globalAlpha = 1;
    }
  };
  // Ein Wegstück von a nach b auf die Strichebene
  function segment(a, b) {
    var st = set(), x = V.sx, col = inkColor();
    growBB(a, b);
    if (S.tool === "hair") {
      if (V.first) { V.hb = { o: st, pen: V.pen, R: rng((Math.random() * 2147483647) | 0), rgb: hexRgb(inkColor()) }; HAIR.begin(V.hb, a); V.first = false; }
      if (b.x !== a.x || b.y !== a.y || b.p !== a.p) HAIR.step(V.hb, b);
      return;
    }
    if (S.tool === "pen") {
      x.strokeStyle = col; x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = pressureSize(st, b.p);
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
      return;
    }
    if (S.tool === "spray") { sprayAt(b, Math.hypot(b.x - a.x, b.y - a.y)); return; }
    if (S.tool === "crayon") {   // Grundform: harte Linie mit leicht ausgefransten Rändern, die Körnung kommt beim Zeichnen dazu
      var cw = pressureSize(st, b.p), cl = Math.hypot(b.x - a.x, b.y - a.y);
      x.strokeStyle = col; x.fillStyle = col; x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = cw * 0.86;
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
      var nn = Math.max(1, Math.round(cl / Math.max(2, cw * 0.15)));
      for (var ci = 0; ci < nn; ci++) {
        var tt2 = Math.random(), an2 = Math.random() * Math.PI * 2, rr = cw * (0.36 + Math.random() * 0.16);
        x.beginPath(); x.arc(a.x + (b.x - a.x) * tt2 + Math.cos(an2) * rr, a.y + (b.y - a.y) * tt2 + Math.sin(an2) * rr, cw * (0.04 + Math.random() * 0.07), 0, Math.PI * 2); x.fill();
      }
      return;
    }
    var sz = pressureSize(st, b.p), img = dab(Math.round(sz), st.hard, col), gap = Math.max(1, sz * 0.12);
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), acc = V.rest || 0;
    if (len === 0 && !V.first) return;
    if (V.first) { x.drawImage(img, a.x - img.width / 2, a.y - img.height / 2); V.first = false; }
    var d = gap - acc;
    while (d <= len) { var px = a.x + dx * d / len, py = a.y + dy * d / len; x.drawImage(img, px - img.width / 2, py - img.height / 2); d += gap; }
    V.rest = len - (d - gap);
  }
  function sprayAt(p, moved) {
    var st = set(), x = V.sx, r = st.size / 2, n = Math.max(1, Math.round(st.density / 100 * (r * r) / 40 * (0.6 + Math.min(1, moved / Math.max(4, r)) * 0.8)));
    x.fillStyle = inkColor();
    for (var k = 0; k < n; k++) {
      var a = Math.random() * Math.PI * 2, d = r * Math.sqrt(Math.random()), s = st.drop * (0.6 + Math.random() * 0.8);
      x.beginPath(); x.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, s / 2, 0, Math.PI * 2); x.fill();
    }
  }
  function toFrame(e) {
    var r = V.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * F.ow, y: (e.clientY - r.top) / r.height * F.oh, p: e.pressure || 0.5 };
  }
  function smoothStep(raw) {
    var k = 1 - set().smooth / 100 * 0.94, s = V.sm;
    var nx = { x: s.x + (raw.x - s.x) * k, y: s.y + (raw.y - s.y) * k, p: s.p + (raw.p - s.p) * k };
    segment(s, nx); V.sm = nx;
  }
  function commitStroke() {
    var st = set();
    V.lx.globalAlpha = st.opacity / 100;
    V.lx.globalCompositeOperation = S.tool === "eraser" ? "destination-out" : "source-over";
    V.lx.drawImage(strokeImg(), 0, 0);
    V.lx.globalAlpha = 1; V.lx.globalCompositeOperation = "source-over";
    V.sx.clearRect(0, 0, F.ow, F.oh);
    V.dirty = true;
  }

  // ---------- Pipette ----------
  // Pipette nimmt immer die Farbe aus dem Video-Frame, nie aus der Bemalung darüber
  function sample(p) { return sampleVideo(p); }
  function setPick(on) { V.picking = on; V.cv && V.cv.classList.toggle("pick", on); var b = V.root.querySelector('[data-fp="pick"]'); if (b) b.setAttribute("aria-pressed", String(on)); need(); }
  function takeColor(c) {
    S.color = c; S.neon = null; S.hsl = hexHsl(c);
    if (V.qp && V.qp.stage === "tune") { qpSync(); qpGenSoon(); layUI(); }
    S.recent = [c].concat(S.recent.filter(function (q) { return q !== c; })).slice(0, 10);
    if (S.tool === "eraser") S.tool = V.lastPaintTool || "brush";
    updateSide();
  }

  // ---------- Quickpaint (Chroma Key + Skizze) ----------
  // V.qp = { stage: "pick" | "tune", key: [L,a,b], hover: [L,a,b] }
  var LIN = (function () { var a = new Float32Array(256); for (var i = 0; i < 256; i++) { var c = i / 255; a[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); } return a; })();
  function labOf(r, g, b, out, o) {
    var R = LIN[r], G = LIN[g], B = LIN[b];
    var X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
    var fx = X > 0.008856 ? Math.cbrt(X) : 7.787 * X + 0.138, fy = Y > 0.008856 ? Math.cbrt(Y) : 7.787 * Y + 0.138, fz = Z > 0.008856 ? Math.cbrt(Z) : 7.787 * Z + 0.138;
    out[o] = 116 * fy - 16; out[o + 1] = 500 * (fx - fy); out[o + 2] = 200 * (fy - fz);
  }
  function labGrid(w) {
    var h = Math.max(1, Math.round(w * F.oh / F.ow)), c = canvas(w, h), x = c.getContext("2d");
    x.imageSmoothingQuality = "high"; x.drawImage(V.frameCv, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, L = new Float32Array(w * h * 3);
    for (var i = 0, j = 0; i < d.length; i += 4, j += 3) labOf(d[i], d[i + 1], d[i + 2], L, j);
    return { w: w, h: h, L: L, rgb: d };
  }
  function qpGrids() {
    if (!V.qg || V.qg.idx !== F.idx || V.qg.F !== F || V.qg.fps !== F.fps) V.qg = { idx: F.idx, F: F, fps: F.fps, s: labGrid(480), m: labGrid(960) };   // an Datei und Bildrate gebunden, nicht nur an die Frame-Nummer
    return V.qg;
  }
  // Maske 0..1: weich um den Schwellwert, Härte 100 = nur fast exakt die Farbe
  function maskOf(G, key, hard) {
    var n = G.w * G.h, m = new Float32Array(n), T = 3 + (100 - hard) / 100 * 45, e = Math.max(1.5, T * 0.3), L = G.L;
    for (var i = 0, j = 0; i < n; i++, j += 3) {
      var dl = (L[j] - key[0]) * 0.6, da = L[j + 1] - key[1], db = L[j + 2] - key[2], d = Math.sqrt(dl * dl + da * da + db * db);
      m[i] = d <= T - e ? 1 : d >= T + e ? 0 : (T + e - d) / (2 * e);
    }
    return m;
  }
  function labAt(G, p) { var x = clamp(Math.floor(p.x / F.ow * G.w), 0, G.w - 1), y = clamp(Math.floor(p.y / F.oh * G.h), 0, G.h - 1), j = (y * G.w + x) * 3; return [G.L[j], G.L[j + 1], G.L[j + 2]]; }
  // Sichtbare Maske: diagonale Schwarz-Weiß-Streifen, auf jeder Farbe gut zu erkennen
  function maskView(m, G, alpha) {
    var c = V.qView && V.qView.width === G.w ? V.qView : (V.qView = canvas(G.w, G.h)), x = c.getContext("2d"), id = x.createImageData(G.w, G.h), d = id.data;
    for (var y = 0, i = 0; y < G.h; y++) for (var xx = 0; xx < G.w; xx++, i++) {
      var v = ((xx + y) >> 2) & 1 ? 255 : 20, a = m[i] * alpha * 255, o = i * 4;
      d[o] = v; d[o + 1] = v; d[o + 2] = v; d[o + 3] = a;
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t2 = Math.imul(seed ^ seed >>> 15, 1 | seed); t2 = t2 + Math.imul(t2 ^ t2 >>> 7, 61 | t2) ^ t2; return ((t2 ^ t2 >>> 14) >>> 0) / 4294967296; }; }
  function startQP() {
    if (!F || !V.layer || V.loading || V.playing || V.down) return;
    if (V.mp) endMP();
    setPick(false); qpGrids();
    qpNewPick();
    qpPanel(); layUI(); need();
  }
  // ---------- Quickpaint-Layer (seit v0.72) ----------
  // V.qpl: gespeicherte Layer { id, key, keyHex, color, set }. Der Layer, der gerade offen ist (V.qp.edit), wird live
  // bearbeitet; ein neuer Layer ist ein Entwurf, bis er gespeichert wird. Vorschau und Rendern malen alle Layer in ihrer
  // Reihenfolge übereinander, der Entwurf kommt obenauf.
  function layFind(id) { for (var i = 0; i < V.qpl.length; i++) if (V.qpl[i].id === id) return V.qpl[i]; return null; }
  function laySig(L) { return L.key.join(",") + "|" + L.color + "|" + JSON.stringify(L.set); }
  function layOpts(set, color, key) { return { color: color, width: set.width, human: set.human, angle: set.angle, seed: set.seed * 7919, type: set.type, guide: set.guide, calm: set.flow === "calm" ? set.calm : null, key: key }; }
  function layBuild(L) {   // Skizze eines gespeicherten Layers für den aktuellen Frame
    var G = qpGrids().m; L.sk = L.sk && L.sk.width === F.ow && L.sk.height === F.oh ? L.sk : canvas(F.ow, F.oh);
    sketch(maskOf(G, L.key, L.set.hard), layOpts(L.set, L.color, "ql" + L.id), L.sk);
    L.skIdx = F.idx; L.skSig = laySig(L); L.skF = F;
  }
  function layFresh(L) { return L.sk && L.skIdx === F.idx && L.skF === F && L.skSig === laySig(L); }
  function qpStack() {   // Reihenfolge fürs Malen: null steht für die Einstellung, die gerade offen ist
    var q = V.qp, out = V.qpl.map(function (L) { return q && q.edit === L.id ? null : L; });
    if (q && q.stage === "tune" && !q.edit) out.push(null);
    return out;
  }
  function qpNewPick() { V.qp = { stage: "pick", key: null, hover: null, mask: null, sketch: null, gen: 0, done: {}, edit: null }; calmReset(); }
  function laySaveDraft() {
    var q = V.qp; if (!q || q.stage !== "tune" || q.edit) return null;
    var L = { id: ++V.qplN, key: q.key, keyHex: q.keyHex, color: S.color, set: Object.assign({}, S.qp) };
    V.qpl.push(L); return L;
  }
  function qpSync() {   // offene Layer-Einstellung live in den Layer schreiben
    if (!V.qp) return; V.qp.done = {};
    var L = V.qp.edit && layFind(V.qp.edit); if (!L) return;
    L.set = Object.assign({}, S.qp); L.color = S.color; if (V.qp.key) { L.key = V.qp.key; L.keyHex = V.qp.keyHex; }
    layUI();
  }
  function laySave() { if (!laySaveDraft()) return; qpNewPick(); qpPanel(); layUI(); need(); }
  function layNew() {
    if (!F || !V.layer || V.batch) return;
    if (!V.qp) { startQP(); return; }
    laySaveDraft(); qpNewPick(); qpPanel(); layUI(); need();
  }
  function layEdit(id) {
    if (!F || !V.layer || V.batch) return;
    var L = layFind(id); if (!L) return;
    if (V.mp) endMP();
    if (V.qp) laySaveDraft();
    setPick(false); qpGrids();
    Object.assign(S.qp, L.set); S.color = L.color; S.neon = null; S.hsl = hexHsl(L.color);
    V.qp = { stage: "tune", key: L.key, keyHex: L.keyHex, hover: null, mask: null, sketch: null, gen: 0, done: {}, edit: L.id };
    qpMask(); qpGenSoon(0); qpPanel(); layUI(); updateSide(); need();
  }
  function layDel() {
    if (!V.qp || !V.qp.edit || V.batch) return;
    V.qpl = V.qpl.filter(function (L) { return L.id !== V.qp.edit; });
    qpNewPick(); qpPanel(); layUI(); need();
  }
  function layClear() {
    if (V.batch) return;
    var now = performance.now();
    if (!V.layArm || now - V.layArm > 3000) { V.layArm = now; layUI(); setTimeout(function () { if (V && V.layArm === now) { V.layArm = 0; layUI(); } }, 3000); return; }
    V.layArm = 0; V.qpl = [];
    if (V.qp && V.qp.edit) qpNewPick();
    if (V.qp) { V.qp.done = {}; qpPanel(); }
    layUI(); need();
  }
  // Farbkugeln am rechten Rand der Zeichenfläche
  function layUI() {
    var el = V && V.root.querySelector("#fp-lay"); if (!el) return;
    var q = V.qp, show = !!(F && V.layer) && (V.qpl.length || q);
    el.hidden = !show; if (!show) { el.innerHTML = ""; return; }
    var TN = { stroke: "tStroke", spray: "tSpray", crayon: "tCrayon", hair: "tHair" };
    function tip(n, set) { return fmt(t("layN"), { n: n }) + " · " + t(TN[set.type] || "tStroke") + " · " + t(set.guide === "organic" ? "gOrganic" : "gClassic"); }
    var h = V.qpl.map(function (L, i) {
      return '<button type="button" class="fp-ball" data-lay="' + L.id + '" style="--c:' + L.color + '" aria-pressed="' + !!(q && q.edit === L.id) + '" title="' + tip(i + 1, L.set) + '" aria-label="' + tip(i + 1, L.set) + '"></button>';
    }).join("");
    if (q && q.stage === "tune" && !q.edit) h += '<span class="fp-ball fp-draft" style="--c:' + S.color + '" title="' + t("layDraft") + '"></span>';
    h += '<button type="button" class="fp-ball fp-add" data-fp="layNew" title="' + t("layNew") + '" aria-label="' + t("layNew") + '">+</button>';
    if (V.qpl.length) h += '<button type="button" class="fp-ball fp-del' + (V.layArm ? " arm" : "") + '" data-fp="layClear" title="' + t(V.layArm ? "laySure" : "layClear") + '" aria-label="' + t(V.layArm ? "laySure" : "layClear") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>';
    el.innerHTML = h;
  }
  function endQP() { V.qp = null; V.qView = null; var pn = V.root.querySelector("#fp-qp"); if (pn) { pn.hidden = true; pn.dataset.kind = ""; } layUI(); need(); updateSide(); }
  function qpFix(p) {
    var G = qpGrids(); V.qp.key = labAt(G.m, p); V.qp.keyHex = sampleVideo(p); V.qp.stage = "tune"; calmReset();
    qpSync(); qpMask(); qpGenSoon(0); qpPanel(); layUI();
  }
  function qpMask() { var G = qpGrids(), k = V.qp.stage === "tune" ? V.qp.key : V.qp.hover; V.qp.mask = k ? maskView(maskOf(G.s, k, S.qp.hard), G.s, V.qp.stage === "tune" ? 0.16 : 0.85) : null; need(); }
  function qpGenSoon(ms) { if (V.qp.applied) { V.qp.applied = false; qpPanel(); } V.qp.gen = performance.now() + (ms === undefined ? 90 : ms); }
  function qpCanRender() { var q = V.qp; return !!q && !q.applied && (q.stage === "tune" || V.qpl.length > 0); }
  function qpPaintFrame() {   // alle Layer in ihrer Reihenfolge auf den aktuellen Frame malen
    V.lx.globalAlpha = 1; V.lx.globalCompositeOperation = "source-over";
    qpStack().forEach(function (L) {
      if (!L) { if (V.qp.stage !== "tune") return; if (V.qp.gen || !V.qp.sketch || V.qp.skIdx !== F.idx) { buildSketch(); V.qp.gen = 0; } V.lx.drawImage(V.qp.sketch, 0, 0); }
      else { if (!layFresh(L)) layBuild(L); V.lx.drawImage(L.sk, 0, 0); }
    });
  }
  function qpJobs() {   // Turbo: gespeicherte Layer an die Threads, die offene Einstellung rechnet der Hauptthread
    var G = qpGrids().m, st = qpStack(), jobs = st.map(function (L) {
      if (!L) return null;
      var o = layOpts(L.set, L.color, "ql" + L.id), raw = maskOf(G, L.key, L.set.hard); if (o.calm != null) o.pan = calmPan();
      var keep = raw.slice(); return { raw: keep, o: o, qg: qpGrids(), p: poolSketch(raw, o) };
    });
    st.forEach(function (L, i) {
      if (L || V.qp.stage !== "tune") return;
      if (V.qp.gen || !V.qp.sketch || V.qp.skIdx !== F.idx) { buildSketch(); V.qp.gen = 0; }
      var c = canvas(F.ow, F.oh); c.getContext("2d").drawImage(V.qp.sketch, 0, 0); jobs[i] = { cv: c };
    });
    return jobs;
  }
  function qpApply() {
    if (!qpCanRender()) return;
    pushUndo(); qpPaintFrame();
    V.dirty = true; V.qp.applied = true; V.qp.done[F.idx] = true;   // Fenster bleibt offen, Einstellung gilt im nächsten Frame weiter
    qpPanel(); need(); updateBar();
  }
  // Stapel: dieselbe Quickpaint-Einstellung Frame für Frame anwenden, ohne jedes Mal zu bestätigen.
  // Frames, die in dieser Sitzung schon damit bemalt wurden, werden übersprungen.
  async function qpBatch(all) {
    if (!V.qp || !(V.qp.stage === "tune" || V.qpl.length) || V.batch) return;
    var io = ioRange(), q = V.qp, from = all ? io.a : Math.max(F.idx, io.a), to = io.b, start = F.idx, list = [];
    for (var i = from; i <= to; i++) if (!q.done[i]) list.push(i);
    if (!list.length) { note(t("qpAllDone")); return; }
    V.batch = { stop: false, i: 0, n: list.length }; qpPanel(); pfStart("qp", list.length);
    var pend = null, ff = F, turbo = poolOn() && V.qpl.length > 0;
    async function land(pd) {
      var tl = performance.now(), cv = canvas(ff.ow, ff.oh), x = cv.getContext("2d");
      x.drawImage(pd.base, 0, 0); await composeJobs(pd.jobs, cv);
      if (V && F === ff) { storeCanvas(pd.idx, cv); q.done[pd.idx] = true; if (PF.run) PF.run.done = (PF.run.done || 0) + 1; }
      pfAdd("strokes", performance.now() - tl);
    }
    try {
      for (var k = 0; k < list.length; k++) {
        if (V.batch.stop || !V || V.qp !== q) break;
        V.batch.i = k + 1; qpBatchNote();
        if (F.idx !== list[k]) await goFrame(list[k]);
        if (!V || V.qp !== q || F.idx !== list[k]) break;
        if (turbo) {
          var ta = performance.now(), pd = { idx: F.idx, jobs: qpJobs(), base: snap() }; pfAdd("analyse", performance.now() - ta);
          if (pend) { var p0 = pend; pend = null; await land(p0); }
          pend = pd; q.applied = true; need();
          await new Promise(function (r) { setTimeout(r, 0); });
          continue;
        }
        var ts0 = performance.now();
        if (q.stage === "tune") { q.gen = 0; buildSketch(); }
        qpPaintFrame(); pfAdd("strokes", performance.now() - ts0);
        V.dirty = true; q.done[F.idx] = true; q.applied = true; need(); if (PF.run) PF.run.done = k + 1;
        await new Promise(function (r) { setTimeout(r, 0); });
      }
    } finally {
      if (pend) { try { if (V && V.qp === q) await land(pend); else dropJobs(pend.jobs); } catch (er) {} pend = null; }
      var stopped = V && V.batch && V.batch.stop, cnt = V && V.batch ? V.batch.i : 0;
      if (V) {
        V.batch = null; storeCurrent(); var pr = pfEnd(cnt);
        if (V.qp === q) { await goFrame(start); q.applied = !!q.done[F.idx]; q.mask = q.applied ? null : q.mask; qpPanel(); need(); }
        note(fmt(t(stopped ? "qpBatchStop" : "qpBatchDone"), { n: cnt }) + pfNote(pr));
        updateSide();
      }
    }
  }
  function qpBatchNote() { var el = V.root.querySelector("#fp-qbat"); if (el && V.batch) el.textContent = fmt(t("qpBatchRun"), { i: V.batch.i, n: V.batch.n }); }
  function qpRefresh() {   // nach Frame-Wechsel: gleiche Farbe und Einstellungen auf das neue Bild
    if (!V.qp) return;
    V.qp.hover = null; V.qp.mask = null;
    if (V.batch) { V.qp.applied = true; return; }   // Stapel malt selbst
    V.qp.applied = !!V.qp.done[F.idx] && (V.qp.stage === "tune" || V.qpl.length > 0);
    if (V.qp.stage === "tune" && !V.qp.applied) { qpMask(); V.qp.gen = performance.now() + 60; }
    qpPanel();
  }
  function sampleVideo(p) {
    var c = V.pick1 || (V.pick1 = canvas(1, 1)), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(V.frameCv, clamp(Math.floor(p.x), 0, F.ow - 1), clamp(Math.floor(p.y), 0, F.oh - 1), 1, 1, 0, 0, 1, 1);
    var d = x.getImageData(0, 0, 1, 1).data;
    return "#" + [d[0], d[1], d[2]].map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase();
  }
  // ---------- Calm Frames: Ruhe zwischen den Frames ----------
  // Fester Zufall je Rasterplatz (hsh), Kameraschwenk je Frame (calmPan) und Kanten mit Hysterese (calmMask).
  function hsh(a, b, c, d) {
    var x = Math.imul(a | 0, 0x9E3779B1) ^ Math.imul((b | 0) + 0x632BE5AB, 0x85EBCA77) ^ Math.imul((c | 0) + 0x1B873593, 0xC2B2AE3D) ^ Math.imul((d | 0) + 0x7FEB352D, 0x27D4EB2F);
    x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = Math.imul(x, 0x297A2D39); x ^= x >>> 15; return x | 0;
  }
  function calmStore() {
    if (!V.cs || V.cs.F !== F || V.cs.fps !== F.fps) V.cs = { F: F, fps: F.fps, pans: {}, lums: {}, masks: {} };
    return V.cs;
  }
  function calmReset() { if (V.cs) V.cs.masks = {}; poolPost({ t: "reset" }); }
  function lumSmall() {
    var w = 320, h = Math.max(1, Math.round(w * F.oh / F.ow)), c = V.lumCv && V.lumCv.width === w && V.lumCv.height === h ? V.lumCv : (V.lumCv = canvas(w, h)), x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.drawImage(V.frameCv, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, Y = new Float32Array(w * h);
    for (var i = 0; i < Y.length; i++) Y[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    return { w: w, h: h, Y: Y };
  }
  // Verschiebung des Bildinhalts von A nach B (in Pixeln des kleinen Rasters), nur im Videobereich
  function shiftEst(A, B) {
    var w = A.w, h = A.h, Rr = 12, vb = vidBox(), x0 = Math.ceil(vb.x * w) + Rr + 1, x1 = Math.floor((1 - vb.x) * w) - Rr - 1, y0 = Math.ceil(vb.y * h) + Rr + 1, y1 = Math.floor((1 - vb.y) * h) - Rr - 1;
    if (x1 - x0 < 20 || y1 - y0 < 12) return { x: 0, y: 0 };
    var E = new Float64Array((2 * Rr + 1) * (2 * Rr + 1)), best = 1e18, bx = 0, by = 0;
    for (var dy = -Rr; dy <= Rr; dy++) for (var dx = -Rr; dx <= Rr; dx++) {
      var s0 = 0;
      for (var y = y0; y < y1; y += 2) { var rb = y * w, ra = (y - dy) * w - dx; for (var x = x0; x < x1; x += 2) s0 += Math.abs(B.Y[rb + x] - A.Y[ra + x]); }
      E[(dy + Rr) * (2 * Rr + 1) + dx + Rr] = s0; if (s0 < best) { best = s0; bx = dx; by = dy; }
    }
    var e0 = E[Rr * (2 * Rr + 1) + Rr];
    if (best > e0 * 0.97) return { x: 0, y: 0 };   // kein klarer Schwenk: Raster bleibt stehen
    function sub(m, c, p) { var dn = m - 2 * c + p; return dn > 0 ? clamp(0.5 * (m - p) / dn, -0.5, 0.5) : 0; }
    var W2 = 2 * Rr + 1, ci = (by + Rr) * W2 + bx + Rr, fx = 0, fy = 0;
    if (Math.abs(bx) < Rr) fx = sub(E[ci - 1], E[ci], E[ci + 1]);
    if (Math.abs(by) < Rr) fy = sub(E[ci - W2], E[ci], E[ci + W2]);
    return { x: bx + fx, y: by + fy };
  }
  // Lage des Strich-Rasters für den aktuellen Frame: folgt dem Kameraschwenk ab dem Nachbarframe
  function calmPan() {
    var cs = calmStore(), i = F.idx;
    if (cs.pans[i]) return cs.pans[i];
    var Y = cs.lums[i] || (cs.lums[i] = lumSmall()), nb = cs.pans[i - 1] ? i - 1 : cs.pans[i + 1] ? i + 1 : -1, p = { x: 0, y: 0 };
    if (nb >= 0 && cs.lums[nb]) { var d = shiftEst(cs.lums[nb], Y), k = F.ow / Y.w; p = { x: cs.pans[nb].x + d.x * k, y: cs.pans[nb].y + d.y * k }; }
    cs.pans[i] = p; return p;
  }
  // Kanten mit Gedächtnis: war ein Punkt im Nachbarframe drin, braucht er weniger Deckung, um drin zu bleiben, und umgekehrt
  function calmMask(M, bl, mw, mh, key, k, pan) {
    var cs = calmStore(), ent = cs.masks[key] || (cs.masks[key] = {}), i = F.idx, prev = ent[i - 1] || ent[i + 1];
    if (prev && prev.w === mw && prev.h === mh) {
      var band = 0.04 + 0.32 * k, a = 0.55 * k, f = mw / F.ow, ddx = Math.round((pan.x - prev.px) * f), ddy = Math.round((pan.y - prev.py) * f), PM = prev.M, PB = prev.B;
      for (var y = 0; y < mh; y++) for (var x = 0; x < mw; x++) {
        var j = y * mw + x, sx = x - ddx, sy = y - ddy;
        if (sx < 0 || sy < 0 || sx >= mw || sy >= mh) continue;
        var sj = sy * mw + sx, b = bl[j] = bl[j] * (1 - a) + PB[sj] * a;   // Deckung mit dem Nachbarframe mischen gegen Rauschen
        M[j] = b >= (PM[sj] ? 0.5 - band : 0.5 + band) ? 1 : 0;
      }
    }
    ent[i] = { M: M, B: bl.slice(), w: mw, h: mh, px: pan.x, py: pan.y };
    for (var q in ent) if (Math.abs(+q - i) > 1) delete ent[q];
  }
  // Skizze bauen. Die Lage der Striche ist ein fester, gerüttelter Raster über der Maske, unabhängig vom Winkel.
  // Der Winkel dreht nur jeden einzelnen Strich um seine eigene Mitte. Jeder Strich wird entlang seiner Richtung
  // auf die Farbfläche gekürzt und darf nur ein kleines Stück überstehen, am Ende beschneidet die leicht erweiterte Maske alles.
  function buildSketch() {
    var G = qpGrids().m;
    V.qp.sketch = V.qp.sketch && V.qp.sketch.width === F.ow && V.qp.sketch.height === F.oh ? V.qp.sketch : canvas(F.ow, F.oh); V.qp.skIdx = F.idx;
    sketch(maskOf(G, V.qp.key, S.qp.hard), { color: S.color, width: S.qp.width, human: S.qp.human, angle: S.qp.angle, seed: S.qp.seed * 7919, type: S.qp.type, guide: S.qp.guide, calm: S.qp.flow === "calm" ? S.qp.calm : null, key: V.qp.edit ? "ql" + V.qp.edit : "q" }, V.qp.sketch);
    need();
  }
  // ---------- Strukturfeld für die organische Strichführung (seit v0.65) ----------
  // Strukturtensor aus Helligkeit und Farbe (Lab) des Frames: zeigt je Stelle, in welche Richtung Kanten und Konturen laufen
  // und wie eindeutig das ist. Fein geglättet für Details plus grob geglättet, damit die Richtung auch in Flächen hineinreicht.
  function boxBlur(a, w, h, r, passes) {
    var b = new Float32Array(a.length), c = Float32Array.from(a), x, y, s0, i;
    for (var p = 0; p < passes; p++) {
      for (y = 0; y < h; y++) { var o = y * w; s0 = 0; for (x = -r; x <= r; x++) s0 += c[o + clamp(x, 0, w - 1)];
        for (x = 0; x < w; x++) { b[o + x] = s0 / (2 * r + 1); s0 += c[o + Math.min(w - 1, x + r + 1)] - c[o + Math.max(0, x - r)]; } }
      for (x = 0; x < w; x++) { s0 = 0; for (y = -r; y <= r; y++) s0 += b[clamp(y, 0, h - 1) * w + x];
        for (y = 0; y < h; y++) { c[y * w + x] = s0 / (2 * r + 1); s0 += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
    }
    return c;
  }
  // v0.7: Richtungsfeld nach dem Prinzip "Edge Tangent Flow". Die Richtung der Kanten (Bild und Rand der Farbfläche)
  // wird per normierter Faltung in mehreren Maßstäben in die Fläche hineingetragen: nah an Kanten zählt die feine Richtung,
  // weiter innen die immer gröbere. So folgen auch Striche mitten in einer ruhigen Fläche noch der Form ihres Umrisses.
  function imgTensor() {
    var G = qpGrids(); if (G.tens) return G.tens;
    var g = G.s, w = g.w, h = g.h, n = w * h, L = g.L, XX = new Float32Array(n), XY = new Float32Array(n), YY = new Float32Array(n), WC = [1, 0.6, 0.6], i, x, y;
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; var a = 0, b = 0, c = 0;
      for (var ch = 0; ch < 3; ch++) { var gx = (L[(i + 1) * 3 + ch] - L[(i - 1) * 3 + ch]) * WC[ch], gy = (L[(i + w) * 3 + ch] - L[(i - w) * 3 + ch]) * WC[ch]; a += gx * gx; b += gx * gy; c += gy * gy; }
      XX[i] = a; XY[i] = b; YY[i] = c;
    }
    var r1 = Math.max(1, Math.round(w / 240));
    var sXX = boxBlur(XX, w, h, r1, 2), sXY = boxBlur(XY, w, h, r1, 2), sYY = boxBlur(YY, w, h, r1, 2);
    var X = new Float32Array(n), Y = new Float32Array(n), W = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var A = sXX[i], B = sXY[i], C = sYY[i], tr = A + C;
      if (tr < 1e-6) continue;
      var dl = Math.sqrt((A - C) * (A - C) + 4 * B * B), l1 = (tr + dl) / 2, l2 = (tr - dl) / 2, coh = (l1 - l2) / (l1 + l2 + 1e-6);
      var wgt = Math.sqrt(coh) * l1 / (l1 + 5);
      // Gradient-Winkel φ, Kantenrichtung = φ + 90°, im doppelten Winkel gespeichert (Richtung ohne Vorzeichen)
      dl = dl || 1; X[i] = -(A - C) / dl * wgt; Y[i] = -(2 * B) / dl * wgt; W[i] = wgt;
    }
    // Für das Feld reicht das halbe Raster: Richtungen ändern sich weich, das spart drei Viertel der Rechenzeit
    var w2 = w >> 1, h2 = h >> 1, X2 = new Float32Array(w2 * h2), Y2 = new Float32Array(w2 * h2), W2 = new Float32Array(w2 * h2);
    for (y = 0; y < h2; y++) for (x = 0; x < w2; x++) {
      var a0 = 2 * y * w + 2 * x, b0 = a0 + w, o2 = y * w2 + x;
      X2[o2] = (X[a0] + X[a0 + 1] + X[b0] + X[b0 + 1]) / 4; Y2[o2] = (Y[a0] + Y[a0 + 1] + Y[b0] + Y[b0 + 1]) / 4; W2[o2] = (W[a0] + W[a0 + 1] + W[b0] + W[b0 + 1]) / 4;
    }
    G.tens = { w: w2, h: h2, X: X2, Y: Y2, W: W2 };
    return G.tens;
  }
  // bl = weiche Maske der Farbfläche (Raster mw × mh): ihr Rand zählt stark mit, Bildstruktur außerhalb der Fläche schwach
  function flowField(bl, mw, mh) {
    var T = imgTensor(), w = T.w, h = T.h, n = w * h, X = new Float32Array(n), Y = new Float32Array(n), W = new Float32Array(n), i, x, y;
    var md = new Float32Array(n), sx = mw / w, sy = mh / h;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx)), y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy)), s0 = 0, c0 = 0;
      for (var yy = y0; yy < y1 && yy < mh; yy++) for (var xx = x0; xx < x1 && xx < mw; xx++) { s0 += bl[yy * mw + xx]; c0++; }
      md[y * w + x] = c0 ? s0 / c0 : 0;
    }
    var near = boxBlur(md, w, h, Math.max(2, Math.round(w / 120)), 1), KM = 3;
    for (i = 0; i < n; i++) { var fac = 0.2 + 0.8 * Math.min(1, near[i] * 3); X[i] = T.X[i] * fac; Y[i] = T.Y[i] * fac; W[i] = T.W[i] * fac; }
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x; var gx = (md[i + 1] - md[i - 1]) / 2, gy = (md[i + w] - md[i - w]) / 2, g2 = gx * gx + gy * gy;
      if (g2 < 1e-5) continue;
      var sg = KM * Math.sqrt(g2); X[i] -= (gx * gx - gy * gy) / g2 * sg; Y[i] -= 2 * gx * gy / g2 * sg; W[i] += sg;
    }
    var fx = new Float32Array(n), fy = new Float32Array(n), rem = new Float32Array(n).fill(1), u = w / 480;
    [[2, 0.06], [6, 0.02], [18, 0.006], [54, 0.002]].forEach(function (sc) {
      var r = Math.max(1, Math.round(sc[0] * u)), BX = boxBlur(X, w, h, r, 2), BY = boxBlur(Y, w, h, r, 2), BW = boxBlur(W, w, h, r, 2);
      for (var k = 0; k < n; k++) {
        if (rem[k] < 0.01 || BW[k] < 1e-7) continue;
        var m = Math.hypot(BX[k], BY[k]); if (m < 1e-7) continue;
        var take = rem[k] * BW[k] / (BW[k] + sc[1]);
        fx[k] += take * BX[k] / m; fy[k] += take * BY[k] / m; rem[k] -= take;
      }
    });
    return { w: w, h: h, fx: fx, fy: fy };
  }
  // Calm Frames: das Richtungsfeld hält (je nach „Ruhe“) am Feld des Nachbarframes fest, verschoben um den Kameraschwenk
  function calmFlow(FF, o, pan) {
    if (!pan) return FF;
    var cs = calmStore(), ent = cs.masks[o.key] || (cs.masks[o.key] = {}), i = F.idx, pv = (ent[i - 1] || {}).ff || (ent[i + 1] || {}).ff;
    if (pv && pv.w === FF.w && pv.h === FF.h) {
      var a = 0.7 * o.calm / 100, w = FF.w, h = FF.h, ddx = Math.round((pan.x - pv.px) * w / F.ow), ddy = Math.round((pan.y - pv.py) * h / F.oh);
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var sx = x - ddx, sy = y - ddy; if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        var j = y * w + x, sj = sy * w + sx; FF.fx[j] = FF.fx[j] * (1 - a) + pv.fx[sj] * a; FF.fy[j] = FF.fy[j] * (1 - a) + pv.fy[sj] * a;
      }
    }
    if (ent[i]) ent[i].ff = { w: FF.w, h: FF.h, fx: FF.fx, fy: FF.fy, px: pan.x, py: pan.y };
    return FF;
  }
  // Strichrichtung an einer Stelle: Struktur, wo es eine gibt, sonst der eingestellte Winkel th
  function flowDir(FF, px, py, th) {
    var gx = clamp(px / F.ow * FF.w - 0.5, 0, FF.w - 1.001), gy = clamp(py / F.oh * FF.h - 0.5, 0, FF.h - 1.001), x0 = Math.floor(gx), y0 = Math.floor(gy), u = gx - x0, v = gy - y0, i = y0 * FF.w + x0;
    var x1 = Math.min(FF.w - 1, x0 + 1) - x0, y1 = Math.min(FF.h - 1, y0 + 1) > y0 ? FF.w : 0;
    var vx = (FF.fx[i] * (1 - u) + FF.fx[i + x1] * u) * (1 - v) + (FF.fx[i + y1] * (1 - u) + FF.fx[i + y1 + x1] * u) * v;
    var vy = (FF.fy[i] * (1 - u) + FF.fy[i + x1] * u) * (1 - v) + (FF.fy[i + y1] * (1 - u) + FF.fy[i + y1 + x1] * u) * v;
    var m = Math.min(1, Math.hypot(vx, vy)), k = (1 - m) * 0.6;
    vx += Math.cos(2 * th) * k; vy += Math.sin(2 * th) * k;
    return 0.5 * Math.atan2(vy, vx);
  }
  function sketch(raw, o, out) {
    var G = qpGrids().m, mw = G.w, mh = G.h, n = mw * mh, i;
    var bl = new Float32Array(n);
    for (var y = 0; y < mh; y++) for (var x = 0; x < mw; x++) {
      var sum = 0, cnt = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var yy = y + dy, xx = x + dx; if (yy >= 0 && yy < mh && xx >= 0 && xx < mw) { sum += raw[yy * mw + xx]; cnt++; } }
      bl[y * mw + x] = sum / cnt;
    }
    var M = new Uint8Array(n); for (i = 0; i < n; i++) M[i] = bl[i] >= 0.5 ? 1 : 0;
    var calm = o.calm != null, pan = calm ? (o.pan || calmPan()) : null;
    if (calm) calmMask(M, bl, mw, mh, o.key, o.calm / 100, pan);
    var f = mw / F.ow, h = o.human / 100, sc = F.oh / 1080, w = o.width * sc, R = rng(o.seed), keep = o.keep == null ? 1 : o.keep, am = 1, type = o.type || "stroke";
    var organic = o.guide === "organic", FF = organic ? calmFlow(flowField(bl, mw, mh), o, calm ? pan : null) : null, hrgb = hexRgb(o.color);
    function inside(px, py) { var mx = Math.floor(px * f), my = Math.floor(py * f); return mx >= 0 && my >= 0 && mx < mw && my < mh && M[my * mw + mx] === 1; }
    var g2 = out.getContext("2d");
    g2.globalCompositeOperation = "source-over"; g2.globalAlpha = 1; g2.clearRect(0, 0, F.ow, F.oh);
    g2.fillStyle = o.color;
    // Spray: einige Sprühstempel in der Farbe, entlang des Strichs gesetzt
    var sprays = null;
    if (type === "spray") {
      sprays = [];
      for (var sv = 0; sv < 4; sv++) {
        var S0 = Math.max(16, Math.round(w * 2.4)), sc0 = canvas(S0, S0), sx0 = sc0.getContext("2d"); sx0.fillStyle = o.color;
        for (var d0 = 0, dn = Math.round(S0 * S0 * 0.07); d0 < dn; d0++) { var ra = Math.sqrt(-2 * Math.log(Math.max(1e-6, R()))) * 0.36, aa = R() * Math.PI * 2; if (ra > 1) continue; var ds = (1 + R() * 2.2 * (1 - ra * 0.6)) * Math.max(1, sc); sx0.fillRect(S0 / 2 + Math.cos(aa) * ra * S0 / 2 - ds / 2, S0 / 2 + Math.sin(aa) * ra * S0 / 2 - ds / 2, ds, ds); }
        sprays.push(sc0);
      }
    }
    // Strich als gefülltes Band mit schräg abgeschnittenen Enden, wie ein leicht schräg gehaltener flacher Pinsel.
    // Beide Enden haben meist denselben Schnittwinkel (parallel), manchmal einen eigenen; nie abgerundet.
    var nib = (R() - 0.5) * 1.2;   // Grundneigung des "Pinsels" für diese Schicht
    function ribbon(x0, y0, qx, qy, x1, y1, lw, al) {
      var L = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(qx - (x0 + x1) / 2, qy - (y0 + y1) / 2);
      var seg = Math.max(2, Math.min(14, Math.ceil(L / Math.max(4, lw * 1.2)))), hw = lw / 2, lft = [], rgt = [], k;
      var sk0 = clamp(nib + (R() - 0.5) * (0.5 + 1.2 * h), -1.15, 1.15), sk1 = R() < 0.7 ? sk0 : clamp(nib + (R() - 0.5) * (0.6 + 1.2 * h), -1.15, 1.15);
      var t0 = Math.tan(sk0), t1 = Math.tan(sk1), sw = 1 + (R() - 0.5) * 0.25 * h;
      for (k = 0; k <= seg; k++) {
        var tt = k / seg, it = 1 - tt;
        var px = it * it * x0 + 2 * it * tt * qx + tt * tt * x1, py = it * it * y0 + 2 * it * tt * qy + tt * tt * y1;
        var dx = 2 * it * (qx - x0) + 2 * tt * (x1 - qx), dy = 2 * it * (qy - y0) + 2 * tt * (y1 - qy), dl = Math.hypot(dx, dy) || 1;
        var ux = dx / dl, uy = dy / dl, nx = -uy, ny = ux, ww = hw * (1 + (sw - 1) * tt);
        var sh = k === 0 ? t0 * ww : k === seg ? t1 * ww : 0;   // Schrägschnitt an den Enden
        lft.push(px + nx * ww + ux * sh, py + ny * ww + uy * sh); rgt.push(px - nx * ww - ux * sh, py - ny * ww - uy * sh);
      }
      if (type === "hair") { var cl = []; for (k = 0; k <= seg; k++) { var t4 = k / seg, i4 = 1 - t4; cl.push(i4 * i4 * x0 + 2 * i4 * t4 * qx + t4 * t4 * x1, i4 * i4 * y0 + 2 * i4 * t4 * qy + t4 * t4 * y1); } hairPath(cl, lw, al); return; }
      if (type === "spray") {   // statt Fläche: Sprühstempel entlang der Mittellinie
        var stp = Math.max(2, lw * 0.55), sz0 = lw * 1.7;
        g2.globalAlpha = 1;
        for (var dd = 0; dd <= L; dd += stp) {
          var tt3 = L ? dd / L : 0, it3 = 1 - tt3;
          var sxp = it3 * it3 * x0 + 2 * it3 * tt3 * qx + tt3 * tt3 * x1, syp = it3 * it3 * y0 + 2 * it3 * tt3 * qy + tt3 * tt3 * y1;
          g2.drawImage(sprays[Math.floor(R() * 4)], sxp - sz0 / 2, syp - sz0 / 2, sz0, sz0);
        }
        return;
      }
      if (type === "crayon") {   // ausgefranste Ränder
        for (k = 0; k < lft.length; k += 2) { var jj = (R() - 0.5) * hw * 0.35; lft[k] += (rgt[k] - lft[k]) * jj / lw; lft[k + 1] += (rgt[k + 1] - lft[k + 1]) * jj / lw; }
      }
      g2.globalAlpha = 1; g2.beginPath(); g2.moveTo(lft[0], lft[1]);
      for (k = 2; k < lft.length; k += 2) g2.lineTo(lft[k], lft[k + 1]);
      for (k = rgt.length - 2; k >= 0; k -= 2) g2.lineTo(rgt[k], rgt[k + 1]);
      g2.closePath(); g2.fill();
    }
    // Haarpinsel: viele feine Haare entlang der Mittellinie, jedes mit eigener Farbnuance, Farbmenge und Lage im Pinsel.
    // Gegen Ende des Strichs geht die Farbe aus: trockene Haare setzen aus, so entstehen Streifen und Schlieren.
    function hairPath(pts, lw, al) {
      var np = pts.length / 2; if (np < 2) return;
      var nh = clamp(Math.round(lw * 0.55), 5, 16), nx = [], ny = [], k, j;
      for (k = 0; k < np; k++) { var a = Math.max(0, k - 1), b = Math.min(np - 1, k + 1), dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1], dl = Math.hypot(dx, dy) || 1; nx.push(-dy / dl); ny.push(dx / dl); }
      g2.lineCap = "round"; g2.lineJoin = "round";
      for (j = 0; j < nh; j++) {
        var off = (R() - 0.5) * lw * (0.85 + 0.3 * R()), hw2 = Math.max(0.6, lw * (0.05 + 0.1 * R())), ha = al * (0.35 + 0.5 * R()), dry = 0.45 + 0.55 * R(), drift = (R() - 0.5) * lw * 0.25;
        g2.strokeStyle = shade(hrgb, (R() - 0.5) * 0.34); g2.lineWidth = hw2; g2.globalAlpha = ha;
        var on = false; g2.beginPath();
        for (k = 0; k < np; k++) {
          var tt = k / (np - 1), o2 = off * (0.75 + 0.25 * Math.sin(Math.PI * tt)) + drift * tt, px = pts[k * 2] + nx[k] * o2, py = pts[k * 2 + 1] + ny[k] * o2;
          var wet = tt < dry || R() < 0.55 - (tt - dry) * 1.2;
          if (wet) { if (on) g2.lineTo(px, py); else { g2.moveTo(px, py); g2.lineTo(px + 0.01, py); on = true; } } else on = false;
        }
        g2.stroke();
      }
      g2.globalAlpha = 1;
    }
    // Strich entlang einer beliebigen Mittellinie (organische Führung): Band mit schrägen Enden, Spray oder Haare
    function pathDraw(pts, lw, al) {
      var np = pts.length / 2, k; if (np < 2) return;
      if (type === "hair") { hairPath(pts, lw, al); return; }
      if (type === "spray") {
        var stp = Math.max(2, lw * 0.55), sz0 = lw * 1.7, acc = 0; g2.globalAlpha = 1;
        for (k = 1; k < np; k++) {
          var ax = pts[k * 2 - 2], ay = pts[k * 2 - 1], sl = Math.hypot(pts[k * 2] - ax, pts[k * 2 + 1] - ay);
          for (; acc <= sl; acc += stp) { var u3 = sl ? acc / sl : 0; g2.drawImage(sprays[Math.floor(R() * 4)], ax + (pts[k * 2] - ax) * u3 - sz0 / 2, ay + (pts[k * 2 + 1] - ay) * u3 - sz0 / 2, sz0, sz0); }
          acc -= sl;
        }
        return;
      }
      var hw = lw / 2, lft = [], rgt = [];
      var sk0 = clamp(nib + (R() - 0.5) * (0.5 + 1.2 * h), -1.15, 1.15), sk1 = R() < 0.7 ? sk0 : clamp(nib + (R() - 0.5) * (0.6 + 1.2 * h), -1.15, 1.15);
      var t0 = Math.tan(sk0), t1 = Math.tan(sk1), sw = 1 + (R() - 0.5) * 0.25 * h;
      for (k = 0; k < np; k++) {
        var a = Math.max(0, k - 1), b = Math.min(np - 1, k + 1), dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1], dl = Math.hypot(dx, dy) || 1;
        var ux = dx / dl, uy = dy / dl, tt = k / (np - 1), ww = hw * (1 + (sw - 1) * tt) * (0.7 + 0.3 * Math.sqrt(Math.sin(Math.PI * tt)));   // leicht angespitzt wie ein geführter Pinsel
        var sh = k === 0 ? t0 * ww : k === np - 1 ? t1 * ww : 0, px = pts[k * 2], py = pts[k * 2 + 1];
        lft.push(px - uy * ww + ux * sh, py + ux * ww + uy * sh); rgt.push(px + uy * ww - ux * sh, py - ux * ww - uy * sh);
      }
      if (type === "crayon") { for (k = 0; k < lft.length; k += 2) { var jj = (R() - 0.5) * hw * 0.35; lft[k] += (rgt[k] - lft[k]) * jj / lw; lft[k + 1] += (rgt[k + 1] - lft[k + 1]) * jj / lw; } }
      g2.globalAlpha = 1; g2.beginPath(); g2.moveTo(lft[0], lft[1]);
      for (k = 2; k < lft.length; k += 2) g2.lineTo(lft[k], lft[k + 1]);
      for (k = rgt.length - 2; k >= 0; k -= 2) g2.lineTo(rgt[k], rgt[k + 1]);
      g2.closePath(); g2.fill();
    }
    // Strich von der Mitte aus in beide Richtungen bis zur Kante der Fläche, plus kleiner Überstand
    function reach(cx, cy, ux, uy, max) { var st = Math.max(1, 1 / f), d = 0; while (d + st <= max && inside(cx + ux * (d + st), cy + uy * (d + st))) d += st; return d; }
    function mark(cx, cy, ang, len, lw, al) {
      if (keep < 1 && R() > keep) return;   // obere Schichten lassen mehr von darunter durch
      var ux = Math.cos(ang), uy = Math.sin(ang), over = w * (0.2 + 0.8 * h) * R();
      var a = reach(cx, cy, -ux, -uy, len / 2), b = reach(cx, cy, ux, uy, len / 2);
      if (a + b < w * 0.8) return;
      a = Math.min(len / 2, a + over * (a < len / 2 - 1 ? 1 : 0.4)); b = Math.min(len / 2, b + over * (b < len / 2 - 1 ? 1 : 0.4));
      var x0 = cx - ux * a, y0 = cy - uy * a, x1 = cx + ux * b, y1 = cy + uy * b, L = a + b, bend = (R() - 0.5) * L * 0.22 * h;
      ribbon(x0, y0, (x0 + x1) / 2 - uy * bend, (y0 + y1) / 2 + ux * bend, x1, y1, lw, al * am);
    }
    // Rasterpunkte innerhalb der Fläche sammeln, gemischt, damit sich die Striche natürlich überlagern
    // Active: Raster mit fortlaufendem Zufall (jeder Frame neu). Calm: jeder Rasterplatz hat seinen eigenen festen Zufall,
    // das Raster hängt an der Welt (wandert bei Kameraschwenks mit), die Reihenfolge ist fest. Je Punkt: x, y, Schlüssel.
    function points(cell, pass) {
      if (type === "spray") cell *= 1.6;   // Spray: weniger Stempel, damit die Sprühpunkte sichtbar bleiben
      var pts = [], k;
      if (calm) {
        var ix0 = Math.floor(-pan.x / cell) - 1, ix1 = Math.ceil((F.ow - pan.x) / cell) + 1, iy0 = Math.floor(-pan.y / cell) - 1, iy1 = Math.ceil((F.oh - pan.y) / cell) + 1, tri = [];
        for (var iy = iy0; iy <= iy1; iy++) for (var ix = ix0; ix <= ix1; ix++) {
          var hk = hsh(o.seed, pass, ix, iy), r0 = rng(hk);
          var qx = pan.x + (ix + 0.5) * cell + (r0() - 0.5) * cell * (0.4 + 0.9 * h), qy = pan.y + (iy + 0.5) * cell + (r0() - 0.5) * cell * (0.4 + 0.9 * h);
          if (inside(qx, qy)) tri.push([qx, qy, hk]);
        }
        tri.sort(function (a, b) { return a[2] - b[2]; });
        for (k = 0; k < tri.length; k++) pts.push(tri[k][0], tri[k][1], tri[k][2] ^ 0x5bd1e995);
        return pts;
      }
      for (var gy = cell / 2; gy < F.oh; gy += cell) for (var gx = cell / 2; gx < F.ow; gx += cell) {
        var px = gx + (R() - 0.5) * cell * (0.4 + 0.9 * h), py = gy + (R() - 0.5) * cell * (0.4 + 0.9 * h);
        if (inside(px, py)) pts.push(px, py, 0);
      }
      for (k = pts.length / 3 - 1; k > 0; k--) { var r = Math.floor(R() * (k + 1)), ax = pts[3 * k], ay = pts[3 * k + 1]; pts[3 * k] = pts[3 * r]; pts[3 * k + 1] = pts[3 * r + 1]; pts[3 * r] = ax; pts[3 * r + 1] = ay; }
      return pts;
    }
    // ---------- Organisch (seit v0.7): gleichmäßig verteilte Stromlinien nach Jobard & Lefer ----------
    // Jeder Strich läuft so lange am Richtungsfeld entlang, wie er darf: bis zum Rand der Fläche oder bis er einer
    // Nachbarlinie zu nahe kommt. Neue Linien beginnen im festen Abstand neben bestehenden, so entstehen parallel
    // geschichtete Linien wie bei einer Kupferstich-Schraffur. Dunkle Stellen im Video werden dichter schraffiert.
    // Danach werden die Linien in Bündel zerlegt (Humanize): Nachbarstücke einer Zelle sind eine Handbewegung mit eigener
    // Neigung, Stärke und Lücke zur nächsten Gruppe.
    var LG = G.L;
    function toneAt(x, y) { var gx = clamp(Math.floor(x * f), 0, mw - 1), gy = clamp(Math.floor(y * f), 0, mh - 1); return LG[(gy * mw + gx) * 3] / 100; }
    function streams(P) {
      var sepMin = P.sep * (1 - P.tone * 0.5), cs = Math.max(1, sepMin * 0.5), gw = Math.ceil(F.ow / cs) + 2, gh = Math.ceil(F.oh / cs) + 2;
      var head = new Int32Array(gw * gh).fill(-1), nxt = [], PX = [], PY = [], st = Math.max(1.5, Math.min(w * 0.5, P.sep * 0.45));
      var maxTurn = 0.16 + 0.12 * h, over = w * (0.25 + 0.6 * h), cap = 600000;
      function cellOf(x, y) { return clamp(Math.floor(x / cs) + 1, 0, gw - 1) + clamp(Math.floor(y / cs) + 1, 0, gh - 1) * gw; }
      function sepAt(x, y) { return P.sep * (1 + P.tone * (toneAt(x, y) - 0.5)); }
      function near(x, y, d) {
        var r = Math.ceil(d / cs), cx = clamp(Math.floor(x / cs) + 1, 0, gw - 1), cy = clamp(Math.floor(y / cs) + 1, 0, gh - 1), d2 = d * d;
        for (var yy = Math.max(0, cy - r); yy <= Math.min(gh - 1, cy + r); yy++) for (var xx = Math.max(0, cx - r); xx <= Math.min(gw - 1, cx + r); xx++)
          for (var k = head[yy * gw + xx]; k >= 0; k = nxt[k]) { var ex = PX[k] - x, ey = PY[k] - y; if (ex * ex + ey * ey < d2) return true; }
        return false;
      }
      function dirAt(x, y, ux, uy) { var a = flowDir(FF, x, y, th) + P.off, vx = Math.cos(a), vy = Math.sin(a); if (vx * ux + vy * uy < 0) { vx = -vx; vy = -vy; } return [vx, vy]; }
      function tline(sx, sy, off2, free) {
        var halves = [[], []], tot = 0, lim = free ? w * (1.6 + 1.2 * h) : P.maxLen;
        for (var sgn = 0; sgn < 2; sgn++) {
          var a0 = flowDir(FF, sx, sy, th) + P.off + off2, ux = Math.cos(a0), uy = Math.sin(a0), x = sx, y = sy, ext = 0, turn = 0, run2 = 0, arr = halves[sgn];
          if (sgn) { ux = -ux; uy = -uy; }
          while (tot < lim) {
            var d1 = dirAt(x, y, ux, uy), d2 = dirAt(x + d1[0] * st * 0.5, y + d1[1] * st * 0.5, d1[0], d1[1]);
            var cr = ux * d2[1] - uy * d2[0], tn = clamp(Math.atan2(cr, ux * d2[0] + uy * d2[1]), -maxTurn, maxTurn), ca = Math.cos(tn), sa = Math.sin(tn);
            var nx2 = ux * ca - uy * sa, ny2 = ux * sa + uy * ca; ux = nx2; uy = ny2;
            var qx = x + ux * st, qy = y + uy * st;
            if (qx < -over || qy < -over || qx > F.ow + over || qy > F.oh + over) break;
            if (!inside(qx, qy)) { ext += st; if (ext > over) break; }
            if (!free && near(qx, qy, sepAt(qx, qy) * P.test)) { run2 += st; if (run2 > P.sep * 0.7) break; }   // kurz weiterlaufen, damit an Stoßstellen keine Keile frei bleiben
            turn += Math.abs(tn);
            if (turn > 2.6) {   // Schleife: kommt die Linie sich selbst wieder nahe?
              var ds = sepAt(qx, qy) * P.test, lp = false;
              for (var k = 0; k < arr.length - 2 * Math.ceil(ds * 3 / st); k += 2) { var ex = arr[k] - qx, ey = arr[k + 1] - qy; if (ex * ex + ey * ey < ds * ds) { lp = true; break; } }
              if (lp) break;
            }
            x = qx; y = qy; tot += st; arr.push(x, y);
          }
        }
        var pts = [], k2; for (k2 = halves[1].length - 2; k2 >= 0; k2 -= 2) pts.push(halves[1][k2], halves[1][k2 + 1]);
        pts.push(sx, sy); for (k2 = 0; k2 < halves[0].length; k2++) pts.push(halves[0][k2]);
        return { pts: pts, len: tot };
      }
      var lines = [];
      function tryLine(x, y, key) {
        if (PX.length > cap || !inside(x, y) || near(x, y, sepAt(x, y) * 0.9)) return null;
        var rl = rng(key), ln = tline(x, y, (rl() - 0.5) * 0.06 * h);
        if (ln.len < P.minLen) return null;
        for (var k = 0; k < ln.pts.length; k += 2) { var c = cellOf(ln.pts[k], ln.pts[k + 1]); PX.push(ln.pts[k]); PY.push(ln.pts[k + 1]); nxt.push(head[c]); head[c] = PX.length - 1; }
        ln.key = key; lines.push(ln); return ln;
      }
      // Startpunkte: Calm hängt am Welt-Raster (wandert mit dem Schwenk, feste Reihenfolge), Active ist neu gemischt
      var seeds = [], cell = P.sep * (calm ? 1.15 : 2.2), k3;
      if (calm) {
        var ix0 = Math.floor(-pan.x / cell) - 1, ix1 = Math.ceil((F.ow - pan.x) / cell) + 1, iy0 = Math.floor(-pan.y / cell) - 1, iy1 = Math.ceil((F.oh - pan.y) / cell) + 1;
        for (var iy = iy0; iy <= iy1; iy++) for (var ix = ix0; ix <= ix1; ix++) {
          var hk = hsh(o.seed, 20 + P.pass, ix, iy), r0 = rng(hk);
          seeds.push([pan.x + (ix + 0.2 + 0.6 * r0()) * cell, pan.y + (iy + 0.2 + 0.6 * r0()) * cell, hk]);
        }
        seeds.sort(function (a, b) { return a[2] - b[2]; });
      } else {
        for (var gy = cell / 2; gy < F.oh; gy += cell) for (var gx = cell / 2; gx < F.ow; gx += cell) seeds.push([gx + (R() - 0.5) * cell * 0.7, gy + (R() - 0.5) * cell * 0.7, Math.floor(R() * 4294967296) | 0]);
        for (k3 = seeds.length - 1; k3 > 0; k3--) { var rr = Math.floor(R() * (k3 + 1)), tmp = seeds[k3]; seeds[k3] = seeds[rr]; seeds[rr] = tmp; }
      }
      var queue = [], qi = 0, si = 0;
      while (true) {
        if (qi >= queue.length) {
          var got = null;
          while (si < seeds.length && !got) { var sd = seeds[si++]; got = tryLine(sd[0], sd[1], sd[2]); }
          if (!got) break; queue.push(got);
        }
        var ln = queue[qi++], pp = ln.pts, np = pp.length / 2, every = Math.max(1, Math.round(P.sep * 0.8 / st));
        if (calm) continue;   // Calm: keine Ketten aus Nachbarlinien, sonst verschiebt eine kleine Änderung alle folgenden Linien
        for (var j = Math.floor(every / 2); j < np; j += every) {
          var a = Math.max(0, j - 1), b = Math.min(np - 1, j + 1), dx = pp[b * 2] - pp[a * 2], dy = pp[b * 2 + 1] - pp[a * 2 + 1], dl = Math.hypot(dx, dy) || 1;
          for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
            var dsx = sepAt(pp[j * 2], pp[j * 2 + 1]), cx2 = pp[j * 2] - dy / dl * dsx * sd2, cy2 = pp[j * 2 + 1] + dx / dl * dsx * sd2;
            var nl = tryLine(cx2, cy2, hsh(ln.key, j, sd2, P.pass)); if (nl) queue.push(nl);
          }
        }
      }
      // Lücken füllen: wo keine Linie hinkam (schmale Ecken, kurze Zipfel), ein kurzer Strich in Feldrichtung
      if (P.fill) {
        var fc = P.sep * 0.9, fx0 = calm ? ((pan.x % fc) + fc) % fc : 0, fy0 = calm ? ((pan.y % fc) + fc) % fc : 0;
        for (var yy = fy0 + fc / 2; yy < F.oh; yy += fc) for (var xx = fx0 + fc / 2; xx < F.ow; xx += fc) {
          if (!inside(xx, yy) || near(xx, yy, sepAt(xx, yy) * 0.75)) continue;
          var fk = calm ? hsh(o.seed, 30 + P.pass, Math.round((xx - pan.x) / fc), Math.round((yy - pan.y) / fc)) : Math.floor(R() * 4294967296) | 0, fl = tline(xx, yy, 0, true);
          if (fl.pts.length < 4) continue; fl.key = fk; lines.push(fl);
          for (var k4 = 0; k4 < fl.pts.length; k4 += 2) { var c4 = cellOf(fl.pts[k4], fl.pts[k4 + 1]); PX.push(fl.pts[k4]); PY.push(fl.pts[k4 + 1]); nxt.push(head[c4]); head[c4] = PX.length - 1; }
        }
      }
      // Bündel: Voronoi-Zellen über der Fläche, jede Zelle eine Handbewegung
      var Lb = w * (34 - 24 * h) * P.bund, segs = [], px0 = calm ? pan.x : 0, py0 = calm ? pan.y : 0;
      function bundleOf(x, y) {
        var bx = (x - px0) / Lb, by = (y - py0) / Lb, ix = Math.floor(bx), iy = Math.floor(by), best = 1e9, bk = 0;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var hk = hsh(o.seed, 40 + P.pass, ix + dx, iy + dy), r0 = rng(hk), ex = ix + dx + 0.15 + 0.7 * r0() - bx, ey = iy + dy + 0.15 + 0.7 * r0() - by, d = ex * ex + ey * ey;
          if (d < best) { best = d; bk = hk; }
        }
        return bk;
      }
      var split = h > 0.04, minSeg = w * 2.2;
      lines.forEach(function (ln) {
        var p = ln.pts, np = p.length / 2, start = 0, cur = split ? bundleOf(p[0], p[1]) : 0, run = 0;
        for (var k = 1; k <= np; k++) {
          var bk = k < np && split ? bundleOf(p[k * 2], p[k * 2 + 1]) : cur;
          if (k < np) run += Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]);
          if (k === np || (bk !== cur && run >= minSeg && (np - k) * st >= minSeg)) {
            segs.push({ pts: p.slice(start * 2, k * 2), bk: cur, lk: ln.key, cut0: start > 0, cut1: k < np });
            start = k; cur = bk; run = 0;
          }
        }
      });
      if (calm) segs.sort(function (a, b) { return (a.lk ^ a.bk) - (b.lk ^ b.bk); });
      else for (k3 = segs.length - 1; k3 > 0; k3--) { var r2 = Math.floor(R() * (k3 + 1)), t3 = segs[k3]; segs[k3] = segs[r2]; segs[r2] = t3; }
      segs.forEach(function (sg) {
        var rb = rng(sg.bk ^ P.pass * 0x1F123BB5), rot = (rb() - 0.5) * 0.55 * h, wf = 1 + (rb() - 0.5) * 0.45 * h, af = 1 - 0.3 * h * rb(), bp = rb();
        if (keep < 1 && bp > keep) return;   // obere Schichten lassen bündelweise mehr von darunter durch
        var q = sg.pts, nq = q.length / 2; if (nq < 2) return;
        if (P.prob != null && rb() > P.prob * (1.35 - toneAt(q[(nq >> 1) * 2], q[(nq >> 1) * 2 + 1]))) return;
        var rl = calm ? rng(sg.lk ^ sg.bk) : R;
        // Lücken zwischen den Bündeln: geschnittene Enden ein Stück zurücknehmen
        var t0 = sg.cut0 ? Math.min(nq - 2, Math.floor(rl() * (0.3 + 0.9 * h) * w / st)) : 0, t1 = sg.cut1 ? Math.min(nq - 2 - t0, Math.floor(rl() * (0.3 + 0.9 * h) * w / st)) : 0;
        if (nq - t0 - t1 < 2) return;
        q = q.slice(t0 * 2, (nq - t1) * 2); nq = q.length / 2;
        if (rot) {   // ganze Gruppe leicht gedreht, um die Mitte des Stücks
          var mx = 0, my = 0, k; for (k = 0; k < nq; k++) { mx += q[k * 2]; my += q[k * 2 + 1]; } mx /= nq; my /= nq;
          var cr2 = Math.cos(rot), sr2 = Math.sin(rot); q = q.slice();
          for (k = 0; k < nq; k++) { var ex = q[k * 2] - mx, ey = q[k * 2 + 1] - my; q[k * 2] = mx + ex * cr2 - ey * sr2; q[k * 2 + 1] = my + ex * sr2 + ey * cr2; }
        }
        pathDraw(q, w * (P.lw0 + P.lw1 * rl()) * wf, (P.al0 + P.al1 * rl()) * af * am);
      });
    }
    var th = o.angle * Math.PI / 180, jit = (0.04 + 0.32 * h), P;
    if (organic) {
      var sp = type === "spray" ? 1.5 : 1;
      // 1. breite, blasse Grundlinien, 2. Hauptlinien dicht und parallel, 3. Kreuzlage quer zur Form in dunklen Stellen (Humanize)
      if (o.base !== false) streams({ pass: 1, sep: w * 2.6 * sp, off: 0, tone: 0.3, test: 0.6, minLen: w * 2, maxLen: w * (22 + 30 * (1 - h)), bund: 1.6, lw0: 1.6, lw1: 0.8, al0: 0.32, al1: 0.26 });
      streams({ pass: 2, sep: w * (1.0 - 0.06 * h) * sp, off: 0, tone: 0.5, test: 0.62, minLen: w * 1.6, maxLen: w * (16 + 44 * (1 - h)), bund: 1, fill: true, lw0: o.base !== false ? 0.84 : 0.74, lw1: 0.22 + 0.3 * h, al0: 0.6, al1: 0.4 });
      if (h > 0.25) { if (calm) R = rng(hsh(o.seed, 9, 1, 1)); streams({ pass: 3, sep: w * 1.5 * sp, off: (55 + (R() - 0.5) * 30) * Math.PI / 180, tone: 0.5, test: 0.62, minLen: w * 1.6, maxLen: w * 14, bund: 0.55, prob: (h - 0.25) * 1.1, lw0: 0.6, lw1: 0.45, al0: 0.55, al1: 0.3 }); }
    } else {
      // 1. breite, blasse Grundstriche: geben Deckung und das schmutzige Kreide-Gefühl
      P = points(w * 3.6, 1);
      if (o.base !== false) for (i = 0; i < P.length; i += 3) if (!calm || (R = rng(P[i + 2]))) mark(P[i], P[i + 1], th + (R() - 0.5) * jit, w * (5 + 7 * R()), w * (1.4 + 0.8 * R()), 0.14 + 0.18 * R());
      // 2. Hauptstriche: dicht, deutlich, ungleich lang und kräftig, überlappend
      P = points(w * (1.75 + 0.35 * h), 2);
      for (i = 0; i < P.length; i += 3) {
        if (calm) R = rng(P[i + 2]);
        var big = R() < 0.15 + 0.25 * h;
        mark(P[i], P[i + 1], th + (R() - 0.5) * jit, w * (big ? 9 + 9 * R() : 4 + 5 * R() * (0.5 + h)), w * (0.75 + R() * (0.3 + 0.7 * h)), (0.6 + 0.4 * R()) * (1 - 0.3 * h * R()));
      }
      // 3. Kreuzschraffur in Teilen der Fläche (Humanize)
      if (h > 0.25) {
        P = points(w * 3.2, 3); if (calm) R = rng(hsh(o.seed, 9, 1, 1)); var th2 = th + (55 + (R() - 0.5) * 30) * Math.PI / 180;
        for (i = 0; i < P.length; i += 3) if ((!calm || (R = rng(P[i + 2]))) && R() < (h - 0.25) * 0.9) mark(P[i], P[i + 1], th2 + (R() - 0.5) * jit, w * (4 + 6 * R()), w * (0.6 + 0.5 * R()), 0.55 + 0.3 * R());
      }
    }
    // 4. skizzierte Umrisse entlang der Kante, Richtung folgt der Kante
    var gstep = Math.max(2, Math.round(w * 1.2 * f)), psx = calm ? Math.round(pan.x * f) : 0, psy = calm ? Math.round(pan.y * f) : 0;
    var ox2 = calm ? ((psx % gstep) + gstep) % gstep : 0, oy2 = calm ? ((psy % gstep) + gstep) % gstep : 0;
    for (var yy2 = 1 + oy2; yy2 < mh - 1; yy2 += gstep) for (var xx2 = 1 + ox2; xx2 < mw - 1; xx2 += gstep) {
      if (calm) R = rng(hsh(o.seed, 4, Math.round((xx2 - psx) / gstep), Math.round((yy2 - psy) / gstep)));
      var k2 = yy2 * mw + xx2, gx2 = bl[k2 + 1] - bl[k2 - 1], gy2 = bl[k2 + mw] - bl[k2 - mw], gm = Math.hypot(gx2, gy2);
      if (gm < 0.2 || bl[k2] < 0.15 || bl[k2] > 0.85) continue;
      if (R() > (0.55 + 0.45 * h) * Math.min(1, keep + 0.2)) continue;
      var tx = -gy2 / gm, ty = gx2 / gm, len = w * (3 + R() * 5 * (0.4 + h)), rot = (R() - 0.5) * 0.45 * h, cr = Math.cos(rot), sr = Math.sin(rot);
      var ex = (tx * cr - ty * sr) * len / 2, ey = (tx * sr + ty * cr) * len / 2, px2 = xx2 / f - gx2 / gm * w * 0.4, py2 = yy2 / f - gy2 / gm * w * 0.4;
      var ca = (0.75 + 0.25 * R()) * am, cw = w * (0.6 + 0.5 * R());
      ribbon(px2 - ex, py2 - ey, px2, py2, px2 + ex, py2 + ey, cw, ca);
    }
    if (type === "crayon") { if (calm) R = rng(hsh(o.seed, 5, 0, 0)); applyGrain(g2, F.ow, F.oh, o.grain == null ? 45 : o.grain, Math.floor(R() * 256) + (calm ? Math.round(pan.x) : 0), Math.floor(R() * 256) + (calm ? Math.round(pan.y) : 0)); }
    // auf die leicht erweiterte Maske beschneiden
    var mc = canvas(mw, mh), mx2 = mc.getContext("2d"), id = mx2.createImageData(mw, mh);
    for (i = 0; i < n; i++) id.data[i * 4 + 3] = Math.round(Math.min(1, bl[i] * 1.6) * 255);
    mx2.putImageData(id, 0, 0);
    var big2 = V.tmp, bx2 = big2.getContext("2d"), grow = (1.5 + h * 5) * sc;
    bx2.globalCompositeOperation = "source-over"; bx2.globalAlpha = 1; bx2.clearRect(0, 0, F.ow, F.oh); bx2.imageSmoothingEnabled = true;
    for (var q = 0; q < 9; q++) { var an = q * Math.PI / 4; bx2.drawImage(mc, q === 8 ? 0 : Math.cos(an) * grow, q === 8 ? 0 : Math.sin(an) * grow, F.ow, F.oh); }
    g2.globalAlpha = 1; g2.globalCompositeOperation = "destination-in"; g2.drawImage(big2, 0, 0);
    g2.globalCompositeOperation = "source-over";
  }
  // ---------- Leistungsmessung (seit v0.73) ----------
  // Ein Lauf (Magic Paint auf mehrere Frames, Layer rendern, Export) sammelt Zeiten je Abschnitt
  var PF = { run: null, last: null };
  function pfStart(kind, n) { PF.run = { kind: kind, n: n, t0: performance.now(), ph: {} }; }
  function pfAdd(ph, ms) { if (PF.run) PF.run.ph[ph] = (PF.run.ph[ph] || 0) + ms; }
  function pfNote(r) { return r && r.done ? " " + fmt(t("pfPer"), { s: dec(r.ms / 1000 / r.done, 2), t: dec(r.ms / 1000, 1) }) : ""; }
  function pfEnd(done) { var r = PF.run; if (!r) return null; r.ms = performance.now() - r.t0; r.done = done; PF.last = r; PF.run = null; if (V && S.tab === "export") updateSide(); return r; }
  // ---------- Video am Stück dekodieren (seit v0.73) ----------
  // Für Export und „alle Frames“ wird das Video nicht mehr für jeden Frame neu angesprungen. Ein eigener kleiner MP4-Leser
  // holt die komprimierten Bilder aus der Datei, der Hardware-Decoder der Grafikkarte (WebCodecs) entpackt sie der Reihe nach.
  // Geht etwas nicht (WebM, fragmentiertes MP4, gedrehtes Handyvideo, unbekannter Codec, Abweichung zum Video), bleibt
  // es beim alten Weg über das Video-Element.
  function hex2(v) { return (v < 16 ? "0" : "") + v.toString(16); }
  function boxes(dv, a, b) {
    var out = [], o = a;
    while (o + 8 <= b) {
      var sz = dv.getUint32(o), ty = String.fromCharCode(dv.getUint8(o + 4), dv.getUint8(o + 5), dv.getUint8(o + 6), dv.getUint8(o + 7)), hd = 8;
      if (sz === 1) { sz = dv.getUint32(o + 8) * 4294967296 + dv.getUint32(o + 12); hd = 16; } else if (sz === 0) sz = b - o;
      if (sz < hd || o + sz > b) break;
      out.push({ t: ty, s: o + hd, e: o + sz }); o += sz;
    }
    return out;
  }
  function box(dv, list, path) {   // Pfad wie "mdia/minf/stbl"
    var parts = path.split("/"), cur = list, hit = null;
    for (var i = 0; i < parts.length; i++) {
      hit = null; for (var j = 0; j < cur.length; j++) if (cur[j].t === parts[i]) { hit = cur[j]; break; }
      if (!hit) return null;
      if (i < parts.length - 1) cur = boxes(dv, hit.s, hit.e);
    }
    return hit;
  }
  function fileRead(file, off, len) { return file.slice(off, off + len).arrayBuffer(); }
  async function mp4Index(file) {
    var off = 0, moov = null, size = file.size;
    while (off + 8 <= size) {
      var h = new DataView(await fileRead(file, off, 16)), sz = h.getUint32(0), ty = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
      if (sz === 1) sz = h.getUint32(8) * 4294967296 + h.getUint32(12); else if (sz === 0) sz = size - off;
      if (sz < 8) return null;
      if (ty === "moov") { if (sz > 256e6) return null; moov = new DataView(await fileRead(file, off, sz)); break; }
      off += sz;
    }
    if (!moov) return null;
    var top = boxes(moov, 8, moov.byteLength);
    if (box(moov, top, "mvex")) return null;   // fragmentiert: alter Weg
    var traks = top.filter(function (b) { return b.t === "trak"; });
    for (var ti = 0; ti < traks.length; ti++) {
      var tk = boxes(moov, traks[ti].s, traks[ti].e), hdlr = box(moov, tk, "mdia/hdlr");
      if (!hdlr || String.fromCharCode(moov.getUint8(hdlr.s + 8), moov.getUint8(hdlr.s + 9), moov.getUint8(hdlr.s + 10), moov.getUint8(hdlr.s + 11)) !== "vide") continue;
      return trakIndex(moov, tk);
    }
    return null;
  }
  function trakIndex(dv, tk) {
    var tkhd = box(dv, tk, "tkhd"), mdhd = box(dv, tk, "mdia/mdhd"), st = box(dv, tk, "mdia/minf/stbl");
    if (!tkhd || !mdhd || !st) return null;
    var mo = tkhd.s + (dv.getUint8(tkhd.s) === 1 ? 52 : 40), ma = dv.getInt32(mo), mb = dv.getInt32(mo + 4);
    if (Math.abs(Math.atan2(mb, ma)) > 0.01) return null;   // gedrehtes Video (Handy hochkant): alter Weg
    var ts = dv.getUint32(mdhd.s + (dv.getUint8(mdhd.s) === 1 ? 20 : 12));
    var sb = boxes(dv, st.s, st.e);
    function g(n) { for (var i = 0; i < sb.length; i++) if (sb[i].t === n) return sb[i]; return null; }
    var stsd = g("stsd"), stts = g("stts"), ctts = g("ctts"), stsc = g("stsc"), stsz = g("stsz"), stco = g("stco"), co64 = g("co64"), stss = g("stss");
    if (!stsd || !stts || !stsc || !stsz || !(stco || co64) || !ts) return null;
    // Codec und Beschreibung aus dem ersten Eintrag
    var en = stsd.s + 8, ety = String.fromCharCode(dv.getUint8(en + 4), dv.getUint8(en + 5), dv.getUint8(en + 6), dv.getUint8(en + 7)), eend = en + dv.getUint32(en);
    var cw = dv.getUint16(en + 32), ch = dv.getUint16(en + 34), kids = boxes(dv, en + 86, eend), codec = null, desc = null, i, k;
    function kid(n) { for (var q = 0; q < kids.length; q++) if (kids[q].t === n) return kids[q]; return null; }
    function bytes(b) { return new Uint8Array(dv.buffer.slice(dv.byteOffset + b.s, dv.byteOffset + b.e)); }
    if (ety === "avc1" || ety === "avc3") { var ac = kid("avcC"); if (!ac) return null; desc = bytes(ac); codec = ety + "." + hex2(desc[1]) + hex2(desc[2]) + hex2(desc[3]); }
    else if (ety === "hvc1" || ety === "hev1") {
      var hc = kid("hvcC"); if (!hc) return null; desc = bytes(hc);
      var b1 = desc[1], comp = (desc[2] << 24 | desc[3] << 16 | desc[4] << 8 | desc[5]) >>> 0, rev = 0;
      for (i = 0; i < 32; i++) { rev = (rev << 1 | comp & 1) >>> 0; comp >>>= 1; }
      var cons = Array.prototype.slice.call(desc, 6, 12); while (cons.length && !cons[cons.length - 1]) cons.pop();
      codec = ety + "." + ["", "A", "B", "C"][b1 >> 6] + (b1 & 31) + "." + rev.toString(16) + "." + (b1 & 32 ? "H" : "L") + desc[12] + cons.map(function (c) { return "." + c.toString(16); }).join("");
    }
    else if (ety === "vp09") { var vc = kid("vpcC"); if (!vc) return null; var vb = bytes(vc); codec = "vp09." + (vb[4] < 10 ? "0" : "") + vb[4] + "." + (vb[5] < 10 ? "0" : "") + vb[5] + "." + ((vb[6] >> 4) < 10 ? "0" : "") + (vb[6] >> 4); }
    else if (ety === "av01") { var a1 = kid("av1C"); if (!a1) return null; desc = bytes(a1); var bd = desc[2] & 64 ? (desc[2] & 32 ? 12 : 10) : 8; codec = "av01." + (desc[1] >> 5) + "." + ((desc[1] & 31) < 10 ? "0" : "") + (desc[1] & 31) + (desc[2] & 128 ? "H" : "M") + "." + (bd < 10 ? "0" : "") + bd; }
    else return null;
    // Probentabellen
    var nS = dv.getUint32(stsz.s + 8), fix = dv.getUint32(stsz.s + 4), size = new Uint32Array(nS);
    for (i = 0; i < nS; i++) size[i] = fix || dv.getUint32(stsz.s + 12 + i * 4);
    var dts = new Float64Array(nS), cts = new Float64Array(nS), t0 = 0, si = 0, ne = dv.getUint32(stts.s + 4);
    for (k = 0; k < ne; k++) { var cnt = dv.getUint32(stts.s + 8 + k * 8), dl = dv.getUint32(stts.s + 12 + k * 8); for (i = 0; i < cnt && si < nS; i++) { dts[si++] = t0; t0 += dl; } }
    if (si < nS) return null;
    for (i = 0; i < nS; i++) cts[i] = dts[i];
    if (ctts) { var nc = dv.getUint32(ctts.s + 4); si = 0; for (k = 0; k < nc; k++) { var c2 = dv.getUint32(ctts.s + 8 + k * 8), co = dv.getInt32(ctts.s + 12 + k * 8); for (i = 0; i < c2 && si < nS; i++) cts[si++] += co; } }
    var nco = dv.getUint32((stco || co64).s + 4), coff = new Float64Array(nco);
    for (k = 0; k < nco; k++) coff[k] = stco ? dv.getUint32(stco.s + 8 + k * 4) : dv.getUint32(co64.s + 8 + k * 8) * 4294967296 + dv.getUint32(co64.s + 12 + k * 8);
    var nsc = dv.getUint32(stsc.s + 4), offs = new Float64Array(nS); si = 0;
    for (k = 0; k < nsc; k++) {
      var fc = dv.getUint32(stsc.s + 8 + k * 12) - 1, spc = dv.getUint32(stsc.s + 12 + k * 12), lc = k + 1 < nsc ? dv.getUint32(stsc.s + 8 + (k + 1) * 12) - 1 : nco;
      for (var c3 = fc; c3 < lc && si < nS; c3++) { var o2 = coff[c3]; for (i = 0; i < spc && si < nS; i++) { offs[si] = o2; o2 += size[si]; si++; } }
    }
    if (si < nS) return null;
    var key = new Uint8Array(nS);
    if (stss) { var nk = dv.getUint32(stss.s + 4); for (k = 0; k < nk; k++) { var kn = dv.getUint32(stss.s + 8 + k * 4) - 1; if (kn < nS) key[kn] = 1; } } else key.fill(1);
    key[0] = 1;
    var mn = Infinity; for (i = 0; i < nS; i++) mn = Math.min(mn, cts[i]);
    var pts = new Float64Array(nS); for (i = 0; i < nS; i++) pts[i] = Math.round((cts[i] - mn) / ts * 1e6);   // Mikrosekunden ab dem ersten Bild
    var ord = Array.from({ length: nS }, function (_, q) { return q; }).sort(function (a, b) { return pts[a] - pts[b]; });
    return { codec: codec, desc: desc, w: cw, h: ch, n: nS, size: size, off: offs, key: key, pts: pts, ord: ord };
  }
  function makeReader(file, ix, cfg) {
    var R = { ix: ix, dec: null, feed: 0, out: [], cur: null, err: null, wake: null, buf: null, bo: 0, ended: false, last: -1 };
    function onOut(fr) { R.out.push(fr); if (R.wake) { var w = R.wake; R.wake = null; w(); } }
    function onErr(e) { R.err = e || new Error("decoder"); if (R.wake) { var w = R.wake; R.wake = null; w(); } }
    function open() {
      if (R.dec && R.dec.state !== "closed") try { R.dec.close(); } catch (e) {}
      R.out.forEach(function (f) { f.close(); }); R.out = []; R.ended = false;
      R.dec = new VideoDecoder({ output: onOut, error: onErr }); R.dec.configure(cfg);
    }
    async function bytesOf(i) {
      var o = ix.off[i], n = ix.size[i];
      if (!R.buf || o < R.bo || o + n > R.bo + R.buf.byteLength) { R.bo = o; R.buf = await fileRead(file, o, Math.max(n, 8 << 20)); }
      return new Uint8Array(R.buf, o - R.bo, n);
    }
    function target(us) {   // letztes Bild, das zur Zeit us schon zu sehen ist (wie der Browser: Zeit auf Mikrosekunden abgeschnitten)
      var a = 0, b = ix.n - 1, best = ix.ord[0];
      while (a <= b) { var m = (a + b) >> 1, s = ix.ord[m]; if (ix.pts[s] <= us) { best = s; a = m + 1; } else b = m - 1; }
      return best;
    }
    function keyBefore(i) { while (i > 0 && !ix.key[i]) i--; return i; }
    function wait() { return new Promise(function (r) { R.wake = r; setTimeout(function () { if (R.wake === r) { R.wake = null; r(); } }, 50); }); }
    R.at = async function (sec) {
      if (R.err) throw R.err;
      var s = target(Math.floor(sec * 1e6 + 1e-6)), tp = ix.pts[s];
      if (R.cur && R.cur.timestamp === tp) return R.cur;
      var kb = keyBefore(s);
      // neu ansetzen: rückwärts, nach dem Ende, oder wenn der Zielframe hinter dem nächsten Schlüsselbild liegt
      if (!R.dec || R.ended || tp < R.last || kb > R.feed) { open(); R.feed = kb; }
      for (var guard = 0; guard < 100000; guard++) {
        if (R.err) throw R.err;
        while (R.out.length && R.out[0].timestamp < tp) R.out.shift().close();
        if (R.out.length) {
          if (R.cur) R.cur.close();
          R.cur = R.out.shift(); R.last = R.cur.timestamp; return R.cur;
        }
        if (R.feed < ix.n) {
          while (R.feed < ix.n && R.dec.decodeQueueSize < 6) {
            var i = R.feed++, data = await bytesOf(i);
            R.dec.decode(new EncodedVideoChunk({ type: ix.key[i] ? "key" : "delta", timestamp: ix.pts[i], data: data }));
          }
          await wait();
        } else if (!R.ended) { R.ended = true; await R.dec.flush(); }
        else { if (R.cur) return R.cur; throw new Error("frame"); }
      }
      throw new Error("frame");
    };
    R.close = function () { if (R.dec && R.dec.state !== "closed") try { R.dec.close(); } catch (e) {} R.out.forEach(function (f) { f.close(); }); R.out = []; if (R.cur) R.cur.close(); R.cur = null; R.buf = null; };
    return R;
  }
  // Kleines Vergleichsbild, um den neuen Weg gegen das Video-Element zu prüfen
  function thumbOf(src) { var c = canvas(64, 36), x = c.getContext("2d", { willReadFrequently: true }); drawVideo(x, src, 64, 36); return x.getImageData(0, 0, 64, 36).data; }
  function thumbDiff(a, b) { var s = 0; for (var i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); }
  // F.rd: undefined = noch nicht versucht, false = nicht möglich, sonst der Leser
  async function getReader() {
    if (!F || F.photo || S.turbo === false) return null;
    if (F.rd !== undefined) return F.rd ? (F.rd.err ? null : F.rd) : null;
    var ff = F; ff.rd = false; ff.rdWhy = "";
    try {
      if (typeof VideoDecoder === "undefined" || typeof EncodedVideoChunk === "undefined") throw new Error("webcodecs");
      var ix = await mp4Index(ff.file); if (!ix) throw new Error("container");
      var cfg = { codec: ix.codec, codedWidth: ix.w, codedHeight: ix.h, hardwareAcceleration: "prefer-hardware" };
      if (ix.desc) cfg.description = ix.desc;
      var sup = await VideoDecoder.isConfigSupported(cfg).catch(function () { return { supported: false }; });
      if (!sup.supported) { delete cfg.hardwareAcceleration; sup = await VideoDecoder.isConfigSupported(cfg).catch(function () { return { supported: false }; }); }
      if (!sup.supported) throw new Error("codec " + ix.codec);
      var rd = makeReader(ff.file, ix, cfg);
      // Prüfen: zwei Frames müssen wie beim Video-Element aussehen (Zeitversatz, Größe, Farbe)
      var ev = document.createElement("video"); ev.muted = true; ev.playsInline = true; ev.preload = "auto"; ev.src = ff.url;
      await new Promise(function (res, rej) { ev.onloadeddata = res; ev.onerror = function () { rej(new Error("video")); }; });
      var io = ioRange(), probe = [io.a, Math.min(io.b, io.a + Math.max(3, Math.round(ff.fps / 2)))], worst = 0;
      for (var q = 0; q < probe.length; q++) {
        var fr = await rd.at(tFrame(probe[q]));
        if (Math.abs(fr.displayWidth / fr.displayHeight - ff.vw / ff.vh) > 0.02) throw new Error("size");
        await seek(ev, tFrame(probe[q])); worst = Math.max(worst, thumbDiff(thumbOf(fr), thumbOf(ev)));
      }
      ev.removeAttribute("src"); ev.load();
      if (worst > 6) { rd.close(); throw new Error("mismatch " + dec(worst, 1)); }
      if (F !== ff) { rd.close(); return null; }
      ff.rd = rd; ff.rdDiff = worst; ff.rdHw = !!cfg.hardwareAcceleration; ff.rdCodec = ix.codec.split(".")[0];
      return rd;
    } catch (e) { ff.rdWhy = String(e && e.message || e); return null; }
  }
  function dropReader() { if (F && F.rd) { F.rd.close(); } if (F) F.rd = undefined; }
  var GPU = null;
  function gpuName() {   // Name der Grafikkarte, die der Browser zum Zeichnen nutzt
    if (GPU !== null) return GPU;
    GPU = "";
    try {
      var gl = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl");
      if (gl) {
        var ex = gl.getExtension("WEBGL_debug_renderer_info"), r = String(ex ? gl.getParameter(ex.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "");
        var m = /ANGLE \([^,]*,\s*(.+?)\s*(\(0x[0-9a-f]+\)\s*)?(Direct3D|OpenGL|Vulkan|Metal|,|\))/i.exec(r);
        var soft = /swiftshader|llvmpipe|software|basic render/i.test(r);
        GPU = { name: soft ? "Software" : (m ? m[1] : r).replace(/\s+/g, " ").trim(), soft: soft };
        var lc = gl.getExtension("WEBGL_lose_context"); if (lc) lc.loseContext();
      }
    } catch (e) { GPU = ""; }
    return GPU;
  }
  function tx2(o, k) { return (o[k] || o.other)[lang]; }
  function perfHTML() {
    var g = gpuName(), P = S.turbo !== false ? poolGet() : null, rows = [];
    if (g) rows.push(fmt(t("pfGpu"), { g: g.name }) + (g.soft ? " (" + t("pfSoft") + ")" : ""));
    rows.push(P ? fmt(t("pfThreads"), { n: P.n }) : t("pfNoThreads"));
    if (F && !F.photo) {
      if (F.rd) rows.push(fmt(t("pfDecHw"), { c: { avc1: "H.264", avc3: "H.264", hvc1: "HEVC", hev1: "HEVC", vp09: "VP9", av01: "AV1" }[F.rdCodec] || F.rdCodec }));
      else if (F.rd === false && S.turbo !== false) rows.push(fmt(t("pfDecNo"), { w: tx2(TX.pfWhy, String(F.rdWhy || "").split(" ")[0]) }));
      else if (S.turbo !== false) rows.push(t("pfDecTry"));
    }
    if (encHw !== null) rows.push(fmt(t("pfEnc"), { e: t(encHw ? "pfEncHw" : "pfEncSw") }));
    var last = "", r = PF.last;
    if (r && r.done) {
      var tot = 0, ks = ["video", "analyse", "strokes", "store", "paint", "encode"], cols = { video: "#62929E", analyse: "#C6C5B9", strokes: "#0A0908", store: "#A39E93", paint: "#A39E93", encode: "#546A7B" };
      ks.forEach(function (k) { tot += r.ph[k] || 0; });
      last = '<p class="fp-desc">' + fmt(t("pfLast"), { k: tx2(TX.pfKind, r.kind), n: r.done, t: dec(r.ms / 1000, 1), s: dec(r.ms / 1000 / r.done, 2) }) + (r.ph.thr ? ". " + fmt(t("pfPar"), { x: dec(r.ph.thr / r.ms, 1) }) : "") + "</p>";
      if (tot > 0) {
        last += '<div class="fp-pfbar">' + ks.map(function (k) { var v = (r.ph[k] || 0) / tot * 100; return v >= 0.5 ? '<span style="width:' + v.toFixed(1) + "%;background:" + cols[k] + '"></span>' : ""; }).join("") + "</div>" +
          '<p class="fp-desc fp-pfleg">' + ks.map(function (k) { var v = (r.ph[k] || 0) / tot * 100; return v >= 0.5 ? '<span><i style="background:' + cols[k] + '"></i>' + tx2(TX.pfPh, k) + " " + Math.round(v) + " %</span>" : ""; }).join("") + "</p>";
      }
    }
    return '<div class="fp-box"><h3>' + t("pfH") + '</h3><label class="fp-chk"><input type="checkbox" data-opt="turbo"' + (S.turbo !== false ? " checked" : "") + (busy || (V && V.batch) ? " disabled" : "") + "> " + t("pfTurbo") + "</label>" +
      '<p class="fp-desc">' + rows.join("<br>") + "</p>" + last + '<p class="fp-desc">' + t("pfNote2") + "</p></div>";
  }
  // ---------- Turbo (seit v0.73): Striche parallel in Hintergrund-Threads ----------
  // Jeder Thread lädt diese Datei noch einmal und rechnet sketch() auf einer eigenen OffscreenCanvas. Ein Layer (Schlüssel)
  // bleibt immer im selben Thread, damit das Gedächtnis von „Ruhig“ (Masken der Nachbarframes) dort erhalten bleibt.
  // Ergebnis kommt als ImageBitmap zurück und wird im Hauptthread in fester Reihenfolge übereinandergelegt.
  var POOL = null, gridTok = 0, fileTok = 0;
  function poolGet() {
    if (WK) return null;
    if (POOL !== null) return POOL && !POOL.broken ? POOL : null;
    try {
      if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") throw new Error("no worker");
      var t0 = new OffscreenCanvas(2, 2); if (!t0.getContext("2d") || !t0.transferToImageBitmap) throw new Error("no offscreen 2d");
      var hc = navigator.hardwareConcurrency || 2, n = clamp(hc - 1, 1, 8);
      if (window.FP_WORKERS) n = window.FP_WORKERS;   // nur zum Testen
      else if (hc < 4) throw new Error("few cores");   // mit nur einem Thread lohnt sich der Umweg nicht
      else if (window.matchMedia && matchMedia("(pointer: coarse)").matches) n = Math.min(n, 3);   // Handy/Tablet: weniger Speicher
      POOL = { n: n, ws: [], jobs: {}, id: 0, broken: false };
      for (var i = 0; i < n; i++) {
        var w = new Worker(SELF_URL);
        w.onmessage = poolMsg; w.onerror = poolFail;
        POOL.ws.push({ w: w, grid: 0, file: 0 });
      }
    } catch (e) { POOL = false; }
    return POOL || null;
  }
  function poolKill() { if (POOL) { POOL.ws.forEach(function (w) { w.w.terminate(); }); poolFail(); } POOL = null; }
  function poolOn() { return S.turbo !== false && !!poolGet(); }
  function poolFail(e) {
    if (!POOL) return; POOL.broken = true;
    Object.keys(POOL.jobs).forEach(function (k) { POOL.jobs[k].rej(new Error("worker")); }); POOL.jobs = {};
    if (e && e.preventDefault) e.preventDefault();
  }
  function poolMsg(e) {
    var d = e.data, j = POOL && POOL.jobs[d.id]; if (!j) { if (d.bmp) d.bmp.close(); return; }
    delete POOL.jobs[d.id]; if (d.ms) pfAdd("thr", d.ms);
    if (d.err) j.rej(new Error(d.err)); else j.res(d.empty ? null : d.bmp);
  }
  function poolPost(m) { if (POOL && !POOL.broken) POOL.ws.forEach(function (w) { w.w.postMessage(m); }); }
  function poolCancel() { if (POOL && !POOL.broken) poolPost({ t: "cancel", upTo: POOL.id }); }
  function keyHash(k) { var h = 0; k = String(k); for (var i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619) >>> 0; return h; }
  // raw wird übertragen (danach im Hauptthread leer), o.pan muss schon gesetzt sein, wenn „Ruhig“ an ist
  // mpi (Magic Paint): statt raw rechnet der Thread die Maske selbst aus Palette und Schicht
  function poolSketch(raw, o, mpi) {
    var P = poolGet(); if (!P) return Promise.reject(new Error("pool"));
    // Magic Paint: die Grundschicht (die meiste Arbeit) bekommt einen Thread für sich, die übrigen Schichten werden reihum verteilt;
    // die Zuordnung bleibt von Frame zu Frame gleich, damit das Gedächtnis von „Ruhig“ im selben Thread bleibt
    var slot = mpi ? (mpi.li === 0 || P.n < 2 ? 0 : 1 + (mpi.li - 1) % (P.n - 1)) : keyHash(o.key) % P.n;
    var G = qpGrids(), wk = P.ws[slot], id = ++P.id;
    if (!G.tok) G.tok = ++gridTok;
    if (!F.tok) F.tok = ++fileTok;
    var m = { t: "sk", id: id, file: F.tok, fps: F.fps, idx: F.idx, ow: F.ow, oh: F.oh, vw: F.vw, vh: F.vh, gtok: G.tok, raw: raw, o: o, mp: mpi || null };
    if (wk.grid !== G.tok) { m.grid = { w: G.m.w, h: G.m.h, L: G.m.L }; wk.grid = G.tok; }
    if (mpi && wk.ptok !== mpi.ptok) wk.ptok = mpi.ptok; else if (mpi) m.mp = { li: mpi.li, ptok: mpi.ptok, vb: mpi.vb, set: mpi.set };   // Palette nur einmal je Thread schicken
    return new Promise(function (res, rej) { P.jobs[id] = { res: res, rej: rej }; wk.w.postMessage(m, raw ? [raw.buffer] : []); });
  }
  // Fallback, falls ein Thread ausfällt: dieselbe Skizze im Hauptthread, mit dem Raster des Frames, für den der Auftrag war
  function jobFallback(jb) {
    var cv = V.mpFb && V.mpFb.width === F.ow && V.mpFb.height === F.oh ? V.mpFb : (V.mpFb = canvas(F.ow, F.oh)), sq = V.qg, si = F.idx;
    if (jb.qg) { V.qg = jb.qg; F.idx = jb.qg.idx; }
    try {
      if (jb.mp) {
        var A = mpArrays(V.qg.m, jb.mp.pal, jb.mp.vb), ls = mpLayerSet(jb.mp.pal, jb.mp.li, jb.mp.set), area = mpLayerRaw(A, V.qg.m, jb.mp.pal, jb.mp.li, ls);
        if (mpUse(area, A.n, jb.mp.li)) sketch(A.raw, jb.o, cv); else cv.getContext("2d").clearRect(0, 0, F.ow, F.oh);
      } else sketch(jb.raw, jb.o, cv);
    } finally { V.qg = sq; F.idx = si; }
    return cv;
  }
  function workerMain() {
    var out = null, file = 0, A = null, grids = {}, pals = {};
    V = { tmp: null };
    // Eigene Warteschlange: so kann ein überholter Auftrag (Regler wurde weiterbewegt) übersprungen werden
    var Q = [], busyW = false;
    function kick() { if (!busyW && Q.length) { busyW = true; setTimeout(function () { var m = Q.shift(); try { run(m); } finally { busyW = false; kick(); } }, 0); } }
    self.onmessage = function (e) {
      var m = e.data;
      if (m.t === "reset") { if (V.cs) V.cs.masks = {}; return; }
      if (m.t === "cancel") { Q = Q.filter(function (q) { if (q.id <= m.upTo) { self.postMessage({ id: q.id, empty: true }); return false; } return true; }); return; }
      if (m.t !== "sk") return;
      // Raster und Palette gleich beim Empfang ablegen (nach Nummer), auch wenn der Auftrag selbst später übersprungen wird
      if (m.grid) { grids[m.gtok] = m.grid; m.grid = null; Object.keys(grids).forEach(function (k) { if (+k < m.gtok - 8) delete grids[k]; }); }
      if (m.mp && m.mp.pal) { pals[m.mp.ptok] = m.mp.pal; m.mp.pal = null; Object.keys(pals).forEach(function (k) { if (+k < m.mp.ptok - 40) delete pals[k]; }); }
      Q.push(m); kick();
    };
    function run(m) {
      var t0 = performance.now();
      try {
        if (m.file !== file || !F || F.fps !== m.fps) { file = m.file; F = { ow: m.ow, oh: m.oh, fps: m.fps, idx: 0 }; V.cs = null; }
        F.idx = m.idx;
        var grid = grids[m.gtok], gtok = m.gtok; if (!grid) throw new Error("grid");
        if (!V.tmp || V.tmp.width !== F.ow || V.tmp.height !== F.oh) V.tmp = new OffscreenCanvas(F.ow, F.oh);
        if (!out || out.width !== F.ow || out.height !== F.oh) out = new OffscreenCanvas(F.ow, F.oh);
        V.qg = { idx: F.idx, F: F, fps: F.fps, m: grid, s: grid };
        var raw = m.raw;
        if (m.mp) {   // Magic Paint: Zuordnung je Frame einmal pro Thread, dann die Maske dieser Schicht
          var ptok = m.mp.ptok, pal = pals[ptok]; if (!pal) throw new Error("pal");
          if (!A || A.gtok !== gtok || A.ptok !== ptok) { A = mpArrays(grid, pal, m.mp.vb); A.gtok = gtok; A.ptok = ptok; }
          var ls = mpLayerSet(pal, m.mp.li, m.mp.set), area = mpLayerRaw(A, grid, pal, m.mp.li, ls);
          if (!mpUse(area, A.n, m.mp.li)) { self.postMessage({ id: m.id, empty: true, ms: performance.now() - t0 }); return; }
          raw = A.raw;
        }
        sketch(raw, m.o, out);
        var bmp = out.transferToImageBitmap();
        self.postMessage({ id: m.id, bmp: bmp, ms: performance.now() - t0 }, [bmp]);
      } catch (er) { self.postMessage({ id: m.id, err: String(er && er.message || er) }); }
    }
  }
  // ---------- Magic Paint: viele Quickpaint-Schichten automatisch ----------
  // V.mp = { pal, result, preview, gen, busy, layers, applied }
  // pal = feste Palette { N, C (Lab-Zentren), list: [{ k, col, wf, mf, ao, seed }] }: bleibt über Frames gleich,
  // damit Farben und Strichmuster konstant sind. Neue Palette nur bei neuer Schichtzahl, neuer Variante oder neuem Öffnen.
  var mpTok = 0, MPSLOTS = [null, null];
  function startMP(fromSlot) {
    if (!F || !V.layer || V.loading || V.playing || V.down) return;
    setPick(false); if (V.qp) endQP(); qpGrids();
    if (fromSlot) { S.mp = Object.assign({}, fromSlot.set); }
    V.mp = { pal: fromSlot ? fromSlot.pal : null, result: null, preview: null, gen: performance.now(), prog: 0, n: 0, layers: [], applied: false, busy: true, done: {} };
    mpPanel(true); need();
  }
  function endMP() { mpTok++; V.mp = null; var pn = V.root.querySelector("#fp-qp"); if (pn) { pn.hidden = true; pn.dataset.kind = ""; } need(); updateSide(); }
  function mpApply() {
    if (!V.mp || !V.mp.result || V.mp.gen || V.mp.busy) return;
    pushUndo();
    V.lx.globalAlpha = 1; V.lx.globalCompositeOperation = "source-over"; V.lx.drawImage(V.mp.result, 0, 0);
    V.dirty = true; V.mp.result = null; V.mp.preview = null; V.mp.applied = true; V.mp.done[F.idx] = true;   // Fenster bleibt offen
    mpPanel(); need(); updateBar(); updateSide();
  }
  function mpRefresh() {   // nach Frame-Wechsel: gleiche Palette, neues Bild
    if (!V.mp || V.batch) return;
    if (V.mp.done[F.idx]) { mpTok++; V.mp.applied = true; V.mp.busy = false; V.mp.gen = 0; V.mp.result = null; V.mp.preview = null; mpPanel(); return; }
    mpTok++; V.mp.result = null; V.mp.preview = null; V.mp.applied = false; V.mp.busy = true; V.mp.gen = performance.now() + 60; mpPanel();
  }
  async function composeJobs(jobs, cv) {   // Turbo-Ergebnisse in fester Reihenfolge übereinanderlegen
    var x = cv.getContext("2d"); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    for (var li = 0; li < jobs.length; li++) {
      var jb = jobs[li]; if (!jb) continue;
      if (jb.cv) { x.drawImage(jb.cv, 0, 0); continue; }
      var bmp = null, fb = false; try { bmp = await jb.p; } catch (er) { fb = true; }
      if (bmp) { x.drawImage(bmp, 0, 0); bmp.close(); }
      else if (fb) x.drawImage(jobFallback(jb), 0, 0);
    }
  }
  function dropJobs(jobs) { (jobs || []).forEach(function (jb) { if (jb && jb.p) jb.p.then(function (b) { b.close(); }, function () {}); }); }
  async function mpBatch(all) {
    if (!V.mp || !V.mp.pal || V.batch) return;
    var mp = V.mp, start = F.idx, list = [];
    var io = ioRange();
    for (var i = all ? io.a : Math.max(F.idx, io.a); i <= io.b; i++) if (!mp.done[i]) list.push(i);
    if (!list.length) { note(t("qpAllDone")); return; }
    mpTok++; mp.gen = 0;
    V.batch = { stop: false, i: 0, n: list.length }; mpPanel(true); pfStart("mp", list.length);
    var pend = null, ff = F;
    // Turbo: während die Threads die Layer von Frame k malen, lädt und analysiert der Hauptthread schon Frame k + 1
    async function land(pd) {
      var tl = performance.now(), cv = canvas(ff.ow, ff.oh), x = cv.getContext("2d");
      x.drawImage(pd.base, 0, 0); await composeJobs(pd.jobs, cv);
      if (V && F === ff) { storeCanvas(pd.idx, cv); mp.done[pd.idx] = true; if (PF.run) PF.run.done = (PF.run.done || 0) + 1; }
      pfAdd("strokes", performance.now() - tl);
    }
    try {
      for (var k = 0; k < list.length; k++) {
        if (V.batch.stop || V.mp !== mp) break;
        V.batch.i = k + 1; qpBatchNote();
        if (F.idx !== list[k]) await goFrame(list[k]);
        if (!V || V.mp !== mp || F.idx !== list[k]) break;
        if (poolOn()) {
          mp.gen = 0; var J = await buildMagic(true);
          if (!V || V.mp !== mp || !J) break;
          var pd = { idx: F.idx, jobs: J.jobs, base: snap() };
          if (pend) { var p0 = pend; pend = null; await land(p0); }
          pend = pd; mp.result = null; mp.preview = null; mp.applied = true; need();
          continue;
        }
        mp.gen = 0; await buildMagic();
        if (!V || V.mp !== mp || !mp.result) break;
        V.lx.globalAlpha = 1; V.lx.globalCompositeOperation = "source-over"; V.lx.drawImage(mp.result, 0, 0);
        V.dirty = true; mp.done[F.idx] = true; mp.result = null; mp.preview = null; mp.applied = true; need();
        if (PF.run) PF.run.done = k + 1;
        await new Promise(function (r) { setTimeout(r, 0); });
      }
    } finally {
      if (pend) { try { if (V && V.mp === mp) await land(pend); else dropJobs(pend.jobs); } catch (er) {} pend = null; }
      var stopped = V && V.batch && V.batch.stop, cnt = V && V.batch ? V.batch.i : 0;
      if (V) {
        V.batch = null; storeCurrent(); var pr = pfEnd(cnt);
        if (V.mp === mp) { await goFrame(start); mpPanel(true); }
        note(fmt(t(stopped ? "qpBatchStop" : "mpBatchDone"), { n: cnt }) + pfNote(pr));
        updateSide();
      }
    }
  }
  function hex(r, g, b) { return "#" + [r, g, b].map(function (v) { v = clamp(Math.round(v), 0, 255); return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase(); }
  function vidBox() { var vs = Math.min(F.ow / F.vw, F.oh / F.vh); return { x: (F.ow - F.vw * vs) / 2 / F.ow, y: (F.oh - F.vh * vs) / 2 / F.oh }; }
  function inVid(gx, gy, G2, vb) { var u = (gx + 0.5) / G2.w, v = (gy + 0.5) / G2.h; return u >= vb.x && u <= 1 - vb.x && v >= vb.y && v <= 1 - vb.y; }
  // Palette: Hauptfarben per k-means (Lab), sortiert nach Fläche, mit festen Eigenschaften je Schicht
  function makePalette() {
    var G = qpGrids(), Gs = G.s, N = S.mp.layers, R = rng(S.mp.seed * 31 + 1), vb = vidBox(), k, i;
    var ns = Gs.w * Gs.h, sm = Math.min(6000, ns), smp = new Float32Array(sm * 3);
    for (i = 0; i < sm; i++) { var q0, guard = 0; do { q0 = Math.floor(R() * ns); } while (!inVid(q0 % Gs.w, Math.floor(q0 / Gs.w), Gs, vb) && ++guard < 50); smp[i * 3] = Gs.L[q0 * 3]; smp[i * 3 + 1] = Gs.L[q0 * 3 + 1]; smp[i * 3 + 2] = Gs.L[q0 * 3 + 2]; }
    var C = new Float32Array(N * 3), dd = new Float32Array(sm).fill(1e9), first = Math.floor(R() * sm);
    C[0] = smp[first * 3]; C[1] = smp[first * 3 + 1]; C[2] = smp[first * 3 + 2];
    for (k = 1; k < N; k++) {
      var tot = 0;
      for (i = 0; i < sm; i++) { var a0 = smp[i * 3] - C[(k - 1) * 3], a1 = smp[i * 3 + 1] - C[(k - 1) * 3 + 1], a2 = smp[i * 3 + 2] - C[(k - 1) * 3 + 2], dv = a0 * a0 + a1 * a1 + a2 * a2; if (dv < dd[i]) dd[i] = dv; tot += dd[i]; }
      var r = R() * tot, pick = 0; for (i = 0; i < sm; i++) { r -= dd[i]; if (r <= 0) { pick = i; break; } }
      C[k * 3] = smp[pick * 3]; C[k * 3 + 1] = smp[pick * 3 + 1]; C[k * 3 + 2] = smp[pick * 3 + 2];
    }
    var cnt = new Float64Array(N);
    for (var it = 0; it < 12; it++) {
      var acc = new Float64Array(N * 3); cnt = new Float64Array(N);
      for (i = 0; i < sm; i++) {
        var best = 0, bd = 1e18;
        for (k = 0; k < N; k++) { var b0 = smp[i * 3] - C[k * 3], b1 = smp[i * 3 + 1] - C[k * 3 + 1], b2 = smp[i * 3 + 2] - C[k * 3 + 2], dv2 = b0 * b0 + b1 * b1 + b2 * b2; if (dv2 < bd) { bd = dv2; best = k; } }
        acc[best * 3] += smp[i * 3]; acc[best * 3 + 1] += smp[i * 3 + 1]; acc[best * 3 + 2] += smp[i * 3 + 2]; cnt[best]++;
      }
      for (k = 0; k < N; k++) if (cnt[k]) { C[k * 3] = acc[k * 3] / cnt[k]; C[k * 3 + 1] = acc[k * 3 + 1] / cnt[k]; C[k * 3 + 2] = acc[k * 3 + 2] / cnt[k]; }
    }
    // Durchschnittsfarbe je Bereich aus dem mittleren Raster
    var Gm = G.m, n = Gm.w * Gm.h, sum = new Float64Array(N * 4), j;
    for (i = 0, j = 0; i < n; i++, j += 3) {
      if (!inVid(i % Gm.w, Math.floor(i / Gm.w), Gm, vb)) continue;
      var bk = 0, bdd = 1e18;
      for (k = 0; k < N; k++) { var c0 = Gm.L[j] - C[k * 3], c1 = Gm.L[j + 1] - C[k * 3 + 1], c2 = Gm.L[j + 2] - C[k * 3 + 2], dv3 = c0 * c0 + c1 * c1 + c2 * c2; if (dv3 < bdd) { bdd = dv3; bk = k; } }
      sum[bk * 4] += Gm.rgb[i * 4]; sum[bk * 4 + 1] += Gm.rgb[i * 4 + 1]; sum[bk * 4 + 2] += Gm.rgb[i * 4 + 2]; sum[bk * 4 + 3]++;
    }
    var list = [];
    for (k = 0; k < N; k++) if (sum[k * 4 + 3] > n * 0.0015) list.push({ k: k, area: sum[k * 4 + 3], col: hex(sum[k * 4] / sum[k * 4 + 3], sum[k * 4 + 1] / sum[k * 4 + 3], sum[k * 4 + 2] / sum[k * 4 + 3]) });
    list.sort(function (a, b) { return b.area - a.area; });
    list.forEach(function (l, li) { l.wf = 0.85 + 0.3 * R(); l.mf = 0.7 + 0.6 * R(); l.ao = (R() - 0.5) * 50; l.seed = S.mp.seed * 101 + li * 13; delete l.area; });
    return { N: N, C: C, list: list };
  }
  // Magic Paint, Teil 1: Pixel den festen Palettenfarben zuordnen (läuft im Hauptthread oder, mit Turbo, in jedem Thread selbst)
  function mpArrays(Gm, pal, vb) {
    var C = pal.C, N = pal.N, n = Gm.w * Gm.h, dmin = new Float32Array(n), own = new Uint8Array(n), vin = new Uint8Array(n), i, j, k;
    for (i = 0, j = 0; i < n; i++, j += 3) {
      vin[i] = inVid(i % Gm.w, Math.floor(i / Gm.w), Gm, vb) ? 1 : 0;
      if (!vin[i]) { own[i] = 255; continue; }
      var bk = 0, bdd = 1e18;
      for (k = 0; k < N; k++) { var c0 = Gm.L[j] - C[k * 3], c1 = Gm.L[j + 1] - C[k * 3 + 1], c2 = Gm.L[j + 2] - C[k * 3 + 2], dv = c0 * c0 + c1 * c1 + c2 * c2; if (dv < bdd) { bdd = dv; bk = k; } }
      dmin[i] = Math.sqrt(bdd); own[i] = bk;
    }
    // Eigene Fläche schützen: Rang jeder Farbe in der Malreihenfolge. Eine Schicht darf nur dort über ihren Bereich hinaus,
    // wo später noch eine andere Schicht malt. Auf schon gemalte Schichten nur in einem schmalen Randstreifen (Toleranz),
    // damit Übergänge natürlich bleiben und keine Lücken entstehen.
    var rank = new Int16Array(256).fill(9999); pal.list.forEach(function (P0, r0) { rank[P0.k] = r0; }); rank[255] = -1;
    return { dmin: dmin, own: own, vin: vin, rank: rank, n: n, raw: new Float32Array(n), Om: new Uint8Array(n), Dm: new Uint8Array(n), Tm: new Uint8Array(n) };
  }
  function dilate(src, dst, tmp, W2, H2, r) {
    var x2, y2, last;
    for (y2 = 0; y2 < H2; y2++) { last = -1e9; for (x2 = 0; x2 < W2; x2++) { if (src[y2 * W2 + x2]) last = x2; tmp[y2 * W2 + x2] = x2 - last <= r ? 1 : 0; }
      last = 1e9; for (x2 = W2 - 1; x2 >= 0; x2--) { if (src[y2 * W2 + x2]) last = x2; if (last - x2 <= r) tmp[y2 * W2 + x2] = 1; } }
    for (x2 = 0; x2 < W2; x2++) { last = -1e9; for (y2 = 0; y2 < H2; y2++) { if (tmp[y2 * W2 + x2]) last = y2; dst[y2 * W2 + x2] = y2 - last <= r ? 1 : 0; }
      last = 1e9; for (y2 = H2 - 1; y2 >= 0; y2--) { if (tmp[y2 * W2 + x2]) last = y2; if (last - y2 <= r) dst[y2 * W2 + x2] = 1; } }
  }
  // Teil 2: Einstellungen einer Schicht (ohne Pixel)
  function mpLayerSet(pal, li, set) {
    var L = pal.list.length, P = pal.list[li], t2 = L > 1 ? li / (L - 1) : 0;
    // Untere Schichten: großzügige Maske, dicke Striche, volle Deckung. Obere: enger, feiner und lichter, damit darunter durchscheint.
    var width = Math.max(2, set.width * (1.9 - 1.35 * t2) * P.wf);
    // Härte: nur die Grundschicht ist großzügig (gegen Lücken), alle weiteren Schichten bleiben eng an ihrem Farbton (Härte etwa 75 bis 95 %),
    // damit Abstufungen als eigene Schichten sichtbar werden statt von einer weichen Maske verschluckt zu werden
    var margin = li === 0 ? 30 * P.mf : (2 + 6 * Math.pow(1 - t2, 1.3)) * (0.85 + 0.3 * (P.mf - 0.7) / 0.6);
    var keep = 1 - 0.5 * Math.pow(t2, 0.8);
    return { P: P, t2: t2, width: width, margin: margin, keep: keep, info: { col: P.col, w: Math.round(width), hard: Math.round(clamp(100 - margin * 3, 5, 95)), keep: Math.round(keep * 100) },
      so: { color: P.col, width: width, human: set.human, angle: set.angle + P.ao, seed: P.seed, keep: keep, base: t2 < 0.5, type: set.type, guide: set.guide, calm: set.flow === "calm" ? set.calm : null, key: "m" + P.k } };
  }
  // Teil 3: Maske einer Schicht; liefert die Fläche, raw liegt in A.raw
  function mpLayerRaw(A, Gm, pal, li, ls) {
    var n = A.n, raw = A.raw, own = A.own, vin = A.vin, dmin = A.dmin, rank = A.rank, kk = ls.P.k, C = pal.C, margin = ls.margin, area = 0, i, j;
    var TOL = Math.max(1, Math.round(3 * Gm.w / 960)), cx0 = C[kk * 3], cx1 = C[kk * 3 + 1], cx2 = C[kk * 3 + 2];
    if (li > 0) { for (i = 0; i < n; i++) A.Om[i] = own[i] === kk ? 1 : 0; dilate(A.Om, A.Dm, A.Tm, Gm.w, Gm.h, TOL); }
    for (i = 0, j = 0; i < n; i++, j += 3) {
      if (!vin[i]) { raw[i] = 0; continue; }
      if (own[i] === kk) { raw[i] = 1; area++; continue; }
      if (li > 0 && rank[own[i]] < li && !A.Dm[i]) { raw[i] = 0; continue; }   // Fläche einer früheren Schicht: nur im Randstreifen
      var e0 = Gm.L[j] - cx0, e1 = Gm.L[j + 1] - cx1, e2 = Gm.L[j + 2] - cx2, dk = Math.sqrt(e0 * e0 + e1 * e1 + e2 * e2) - dmin[i];
      raw[i] = dk <= margin ? 1 : dk >= margin * 1.6 ? 0 : 1 - (dk - margin) / (margin * 0.6);
    }
    return area;
  }
  function mpUse(area, n, li) { return area > n * 0.0008 || li === 0; }
  async function buildMagic(defer) {   // defer (Turbo im Stapel): nur verteilen, die Layer legt der Stapel selbst zusammen
    var mp = V.mp, tok = ++mpTok;
    mp.busy = true; mp.result = null; mp.prog = 0; mp.layers = [];
    if (!mp.pal || mp.pal.N !== S.mp.layers) { mp.pal = makePalette(); calmReset(); }
    var ta0 = performance.now(), par = poolOn(), jobs = [], skMs = 0, li;
    var pal = mp.pal, G = qpGrids(), Gm = G.m, vb = vidBox(), L = pal.list.length, set = S.mp;
    mp.n = L; mpPanel(); need();
    if (par && !defer && !V.batch) poolCancel();   // ältere, überholte Vorschau-Aufträge verwerfen
    if (par) {   // Turbo: jeder Thread ordnet die Pixel selbst zu und rechnet die Maske seiner Schichten, der Hauptthread ist sofort frei
      if (!pal.tok) pal.tok = ++gridTok;
      var pan = set.flow === "calm" ? calmPan() : null, mset = { width: set.width, human: set.human, angle: set.angle, type: set.type, guide: set.guide, flow: set.flow, calm: set.calm };
      for (li = 0; li < L; li++) {
        var ls0 = mpLayerSet(pal, li, set); mp.layers.push(ls0.info);
        if (pan) ls0.so.pan = pan;
        jobs.push({ mp: { li: li, pal: pal, vb: vb, set: mset }, o: ls0.so, qg: G, p: poolSketch(null, ls0.so, { li: li, pal: pal, ptok: pal.tok, vb: vb, set: mset }) });
      }
      pfAdd("analyse", performance.now() - ta0);
      if (defer) { mp.prog = L; mp.busy = false; return { jobs: jobs }; }
      var res0 = mp.canvas && mp.canvas.width === F.ow ? mp.canvas : (mp.canvas = canvas(F.ow, F.oh)), rx0 = res0.getContext("2d"), tw0 = performance.now();
      rx0.globalCompositeOperation = "source-over"; rx0.globalAlpha = 1; rx0.clearRect(0, 0, F.ow, F.oh);
      for (li = 0; li < jobs.length; li++) {
        var bmp = null, fb = false; try { bmp = await jobs[li].p; } catch (er) { fb = true; }
        if (tok !== mpTok || !V || V.mp !== mp) { if (bmp) bmp.close(); dropJobs(jobs.slice(li + 1)); return; }
        if (bmp) { rx0.drawImage(bmp, 0, 0); bmp.close(); }
        else if (fb) rx0.drawImage(jobFallback(jobs[li]), 0, 0);
        mp.prog = li + 1; mp.preview = res0; mpPanel(); need();
      }
      pfAdd("strokes", performance.now() - tw0);
      mp.result = res0; mp.busy = false; mpPanel(); need(); updateSide();
      return;
    }
    var A = mpArrays(Gm, pal, vb);
    await new Promise(function (r2) { setTimeout(r2, 0); });
    if (tok !== mpTok || !V || V.mp !== mp) return;
    var res = mp.canvas && mp.canvas.width === F.ow ? mp.canvas : (mp.canvas = canvas(F.ow, F.oh)), rx = res.getContext("2d");
    var lay = mp.lay && mp.lay.width === F.ow ? mp.lay : (mp.lay = canvas(F.ow, F.oh));
    rx.globalCompositeOperation = "source-over"; rx.globalAlpha = 1; rx.clearRect(0, 0, F.ow, F.oh);
    for (li = 0; li < L; li++) {
      var ls = mpLayerSet(pal, li, set), area = mpLayerRaw(A, Gm, pal, li, ls);
      mp.layers.push(ls.info);
      var ts0 = performance.now();
      if (mpUse(area, A.n, li)) { sketch(A.raw, ls.so, lay); rx.drawImage(lay, 0, 0); }
      skMs += performance.now() - ts0; pfAdd("strokes", performance.now() - ts0);
      mp.prog = li + 1; mp.preview = res; mpPanel(); need();
      await new Promise(function (r3) { setTimeout(r3, 0); });
      if (tok !== mpTok || !V || V.mp !== mp) return;
    }
    pfAdd("analyse", performance.now() - ta0 - skMs);
    mp.result = res; mp.busy = false; mpPanel(); need(); updateSide();
  }

  function slotSave(i) { if (!V.mp || !V.mp.pal) return; MPSLOTS[i] = { pal: V.mp.pal, set: Object.assign({}, S.mp) }; updateSide(); note(fmt(t("mpSaved"), { n: i + 1 })); }
  function slotLoad(i) { var sl = MPSLOTS[i]; if (!sl) return; if (V.mp) endMP(); startMP(sl); updateSide(); }
  function slotsHTML() {
    return '<div class="fp-slots">' + MPSLOTS.map(function (sl, i) {
      return '<div class="fp-slot"><b>' + fmt(t("mpSlot"), { n: i + 1 }) + '</b><span class="fp-mpl">' + (sl ? sl.pal.list.map(function (l) { return '<span style="background:' + l.col + '"></span>'; }).join("") : '<em class="fp-desc">' + t("mpEmpty") + "</em>") + "</span>" +
        '<span class="fp-slb"><button type="button" class="navbtn" data-slot-load="' + i + '"' + (sl ? "" : " disabled") + ">" + t("mpLoad") + '</button><button type="button" class="navbtn" data-slot-save="' + i + '"' + (V && V.mp && V.mp.pal ? "" : " disabled") + ">" + t("mpSave") + "</button></span></div>";
    }).join("") + "</div>";
  }
  function mpPanel(fresh) {
    var pn = V.root.querySelector("#fp-qp"); if (!pn || !V.mp) return;
    var mp = V.mp;
    function sl(k, lab, min, max, u) { return '<div class="fp-row"><label for="fp-m-' + k + '">' + lab + '<span id="fp-m-' + k + '-v">' + S.mp[k] + u + '</span></label><input type="range" id="fp-m-' + k + '" data-mp="' + k + '" min="' + min + '" max="' + max + '" step="1" value="' + S.mp[k] + '"></div>'; }
    var st = mp.applied ? t("mpApplied") : mp.busy || mp.gen ? fmt(t("mpWork"), { i: Math.min(mp.prog + 1, mp.n || S.mp.layers), n: mp.n || S.mp.layers }) : fmt(t("mpDone"), { n: mp.layers.length });
    var html2 = '<div class="fp-qph"><b>' + t("mpH") + '</b><span class="fp-qs" id="fp-mp-st">' + st + '</span><button type="button" class="fp-x" data-fp="mpNo" aria-label="' + t("close") + '" title="' + t("close") + ' (Esc)">×</button></div>' +
      sl("layers", t("mpLayers"), 4, 16, "") + flowSeg("data-mflow", S.mp, "m") + typeSeg("data-mtype", S.mp.type) + guideSeg("data-mguide", S.mp.guide) + sl("human", t("qpHuman"), 0, 100, " %") + sl("angle", t("mpAngle"), 0, 180, "°") + sl("width", t("mpWidth"), 3, 30, "px") +
      '<div class="fp-mpl">' + mp.layers.map(function (l, i) { return '<span title="' + (i + 1) + " · " + l.col + " · " + l.w + "px · " + t("qpHard") + " " + l.hard + " % · " + t("mpCover") + " " + l.keep + ' %" style="background:' + l.col + '"></span>'; }).join("") + "</div>" +
      '<p class="fp-desc fp-mpdesc">' + t(mp.pal ? "mpLocked" : "mpNew") + "</p>" +
      '<div class="fp-qb"><button type="button" class="fp-save" data-fp="mpOk"' + (mp.result && !mp.gen ? "" : " disabled") + ">" + t("qpOk") + '</button><button type="button" class="navbtn" data-fp="mpSeed">' + t("mpNewPal") + "</button></div>" +
      '<div class="fp-qbatch fp-mbatch">' + (V.batch ? '<p class="fp-note2" id="fp-qbat">' + fmt(t("qpBatchRun"), { i: V.batch.i, n: V.batch.n }) + '</p><button type="button" class="fp-save" data-fp="batchStop">' + t("qpStop") + "</button>"
        : '<button type="button" class="fp-qpbtn" data-fp="mpNext"' + (mp.pal ? "" : " disabled") + ">" + t("mpNext") + '</button><button type="button" class="navbtn" data-fp="mpAll"' + (mp.pal ? "" : " disabled") + ">" + t("mpAll") + '</button><p class="fp-note2">' + t("mpBatchNote") + "</p>") + "</div>";
    if (!fresh && pn.dataset.kind === "mp" && !pn.hidden && pn.querySelector("[data-mp]")) {
      var tmp = document.createElement("div"); tmp.innerHTML = html2;
      pn.querySelector("#fp-mp-st").textContent = st;
      [".fp-mpl", ".fp-qb", ".fp-mpdesc", ".fp-mbatch"].forEach(function (sel) { var a = pn.querySelector(sel), b = tmp.querySelector(sel); if (a && b) a.innerHTML = b.innerHTML; });
      return;
    }
    var first = pn.hidden || pn.dataset.kind !== "mp";
    pn.dataset.kind = "mp"; pn.innerHTML = html2;
    pn.hidden = false; if (first) openAuto();
  }
  function flowSeg(attr, o, pre) {
    var cm = o.flow === "calm";
    return '<div class="fp-row"><label>' + t("flowL") + '</label><div class="fp-seg">' + [["active", "fActive"], ["calm", "fCalm"]].map(function (q) {
      return '<button type="button" ' + attr + '="' + q[0] + '" aria-pressed="' + (o.flow === q[0]) + '">' + t(q[1]) + "</button>"; }).join("") + "</div></div>" +
      (cm ? '<div class="fp-row"><label for="fp-' + pre + '-calm">' + t("calmL") + '<span id="fp-' + pre + '-calm-v">' + o.calm + ' %</span></label><input type="range" id="fp-' + pre + '-calm" data-' + (pre === "q" ? "qp" : "mp") + '="calm" min="0" max="100" step="1" value="' + o.calm + '"></div><p class="fp-desc fp-flown">' + t("flowNote") + "</p>" : "");
  }
  function guideSeg(attr, cur) {
    return '<div class="fp-row"><label>' + t("guideL") + '</label><div class="fp-seg">' + [["classic", "gClassic"], ["organic", "gOrganic"]].map(function (o) {
      return '<button type="button" ' + attr + '="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + t(o[1]) + "</button>"; }).join("") + "</div></div>" + (cur === "organic" ? '<p class="fp-desc">' + t("guideNote") + "</p>" : "");
  }
  function typeSeg(attr, cur) {
    return '<div class="fp-row"><label>' + t("ptype") + '</label><div class="fp-seg fp-seg4">' + [["stroke", "tStroke"], ["spray", "tSpray"], ["crayon", "tCrayon"], ["hair", "tHair"]].map(function (o) {
      return '<button type="button" ' + attr + '="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + t(o[1]) + "</button>"; }).join("") + "</div></div>";
  }
  function qpPanel() {
    var pn = V.root.querySelector("#fp-qp"); if (!pn) return;
    var q = V.qp; if (!q) { pn.hidden = true; return; }
    function sl(k, lab, min, max, u) { return '<div class="fp-row"><label for="fp-q-' + k + '">' + lab + '<span id="fp-q-' + k + '-v">' + S.qp[k] + u + '</span></label><input type="range" id="fp-q-' + k + '" data-qp="' + k + '" min="' + min + '" max="' + max + '" step="1" value="' + S.qp[k] + '"></div>'; }
    var wasQ = !pn.hidden && pn.dataset.kind === "qp";
    var lidx = q.edit ? V.qpl.findIndex(function (L) { return L.id === q.edit; }) : -1;
    pn.innerHTML = '<div class="fp-qph"><b>' + t("qpH") + '</b><span class="fp-lname">' + (lidx >= 0 ? fmt(t("layN"), { n: lidx + 1 }) : fmt(t("layN"), { n: V.qpl.length + 1 }) + " · " + t("layDraft")) + "</span>" + (q.keyHex ? '<span class="fp-qk" style="background:' + q.keyHex + '" title="' + t("qpKey") + '"></span>' : "") + '<span class="fp-qs">' + t(q.applied ? "qpApplied" : q.stage === "pick" ? "qpPick" : "qpTune") + '</span><button type="button" class="fp-x" data-fp="qpNo" aria-label="' + t("close") + '" title="' + t("close") + ' (Esc)">×</button></div>' +
      sl("hard", t("qpHard"), 0, 100, " %") + (q.stage === "tune" ? flowSeg("data-qflow", S.qp, "q") + typeSeg("data-qtype", S.qp.type) + guideSeg("data-qguide", S.qp.guide) + sl("human", t("qpHuman"), 0, 100, " %") + sl("angle", t("qpAngle"), 0, 180, "°") + sl("width", t("qpWidth"), 2, 40, "px") : '<p class="fp-desc">' + t("qpHardNote") + "</p>") +
      '<div class="fp-qb">' + (q.stage === "tune" ? (q.edit ? '<button type="button" class="fp-save" data-fp="layNew">' + t("layNew") + '</button><button type="button" class="navbtn" data-fp="qpSeed">' + t("qpSeed") + '</button><button type="button" class="navbtn" data-fp="qpRepick">' + t("qpRepick") + '</button><button type="button" class="navbtn" data-fp="layDel">' + t("layDel") + "</button>"
        : '<button type="button" class="fp-save" data-fp="laySave">' + t("laySave") + '</button><button type="button" class="navbtn" data-fp="qpSeed">' + t("qpSeed") + '</button><button type="button" class="navbtn" data-fp="qpRepick">' + t("qpRepick") + "</button>") : "") + "</div>" +
      (V.qpl.length ? '<p class="fp-note2">' + t("layNote") + "</p>" : "") +
      (q.stage === "tune" || V.qpl.length ? '<div class="fp-qbatch"><b class="fp-rh">' + t("rendH") + " · " + fmt(t("rendCount"), { n: qpStack().length }) + "</b>" + (V.batch ? '<p class="fp-desc" id="fp-qbat">' + fmt(t("qpBatchRun"), { i: V.batch.i, n: V.batch.n }) + '</p><button type="button" class="fp-save" data-fp="batchStop">' + t("qpStop") + "</button>"
        : '<button type="button" class="fp-qpbtn fp-rmain" data-fp="qpOk"' + (q.applied ? " disabled" : "") + ">" + t("rendFrame") + "</button>" + (F.n > 1 ? '<button type="button" class="navbtn" data-fp="qpNext">' + t("rendNext") + '</button><button type="button" class="navbtn" data-fp="qpAll">' + t("rendAll") + '</button><p class="fp-desc">' + t("qpBatchNote") + " " + (F.inF != null || F.outF != null ? fmt(t("ioInfo"), { a: ioRange().a + 1, b: ioRange().b + 1, n: ioRange().b - ioRange().a + 1 }) : t("ioAll")) + "</p>" : "")) + "</div>" : "");
    pn.dataset.kind = "qp";
    pn.hidden = false; if (!wasQ) openAuto();
  }

  // ---------- Darstellung ----------
  function layout() {
    if (!V || !F || !F.vw || !V.cv) return;
    var desk = V.root.querySelector("#fp-desk"), aw = desk.clientWidth - 24, ah = desk.clientHeight - 24, sc = Math.min(aw / F.ow, ah / F.oh);
    var cw = Math.max(50, Math.floor(F.ow * sc)), ch = Math.max(50, Math.floor(F.oh * sc)), dpr = window.devicePixelRatio || 1;
    V.cv.style.width = cw + "px"; V.cv.style.height = ch + "px";
    V.cv.width = Math.round(cw * dpr); V.cv.height = Math.round(ch * dpr);
    var side = V.root.querySelector("#fp-side");
    if (side) side.style.maxHeight = window.innerWidth >= 1100 ? Math.max(360, V.root.querySelector(".fp-deskbox").offsetHeight) + "px" : "";
    drawStrip(); need();
  }
  function need() { if (V) V.need = true; }
  var raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!V || !F || !V.layer) return;
    if (V.playing) { playFrame(); return; }
    if (V.down && !V.picking) {
      if (S.tool === "spray") { sprayAt(V.sm, 0); V.need = true; }
      if (V.raw && set().smooth > 0 && Math.hypot(V.raw.x - V.sm.x, V.raw.y - V.sm.y) > 0.5) { smoothStep(V.raw); V.need = true; }
    }
    if (V.mp && V.mp.gen && performance.now() >= V.mp.gen) { V.mp.gen = 0; buildMagic(); }
    if (V.qp) {
      if (V.qp.stage === "pick" && V.qp.dirty) { V.qp.dirty = false; qpMask(); }
      if (V.qp.stage === "tune" && V.qp.gen && performance.now() >= V.qp.gen) { V.qp.gen = 0; buildSketch(); }
      else if (!V.qp.applied && !V.batch && !V.loading) {   // je Durchlauf höchstens eine Layer-Vorschau neu, damit es flüssig bleibt
        for (var li = 0; li < V.qpl.length; li++) { var LL = V.qpl[li]; if (V.qp.edit !== LL.id && !layFresh(LL)) { layBuild(LL); V.need = true; break; } }
      }
    }
    if (V.need) { V.need = false; render(); }
  }
  function render() {
    var x = V.cv.getContext("2d"), W = V.cv.width, H = V.cv.height;
    x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.imageSmoothingQuality = "high";
    if (S.hideVid) { x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); } else x.drawImage(V.frameCv, 0, 0, W, H);
    if (V.peek) return;   // D gehalten: nur das Original
    if (S.onion && V.onionBmp) { x.globalAlpha = 0.3; x.drawImage(V.onionBmp, 0, 0, W, H); x.globalAlpha = 1; }
    var st = set();
    if (V.down && S.tool === "eraser") {
      var tx = V.tmp.getContext("2d"); tx.globalCompositeOperation = "source-over"; tx.clearRect(0, 0, F.ow, F.oh); tx.drawImage(V.layer, 0, 0);
      tx.globalCompositeOperation = "destination-out"; tx.globalAlpha = st.opacity / 100; tx.drawImage(V.stroke, 0, 0); tx.globalAlpha = 1; tx.globalCompositeOperation = "source-over";
      x.drawImage(V.tmp, 0, 0, W, H);
    } else {
      x.drawImage(V.layer, 0, 0, W, H);
      if (V.down) { x.globalAlpha = st.opacity / 100; x.drawImage(strokeImg(), 0, 0, W, H); x.globalAlpha = 1; }
    }
    if (V.mp && V.mp.preview) x.drawImage(V.mp.preview, 0, 0, W, H);
    if (V.qp) {
      if (!V.qp.applied) {
        if (V.qp.mask) x.drawImage(V.qp.mask, 0, 0, W, H);
        qpStack().forEach(function (L) {
          if (!L) { if (V.qp.stage === "tune" && V.qp.sketch) x.drawImage(V.qp.sketch, 0, 0, W, H); }
          else if (layFresh(L)) x.drawImage(L.sk, 0, 0, W, H);
        });
      }
    }
    // Zeiger
    if (V.hover) {
      var k = W / F.ow, hx = V.hover.x * k, hy = V.hover.y * k, dpr = window.devicePixelRatio || 1;
      if (V.mp && (V.mp.preview || V.mp.busy)) { /* kein Pinselzeiger während der Vorschau */ }
      else if (V.qp && !V.qp.applied) {
        if (V.qp.stage === "pick") {
          x.fillStyle = sampleVideo(V.hover); x.strokeStyle = "#fff"; x.lineWidth = 2 * dpr;
          x.fillRect(hx + 14 * dpr, hy - 48 * dpr, 34 * dpr, 34 * dpr); x.strokeRect(hx + 14 * dpr, hy - 48 * dpr, 34 * dpr, 34 * dpr);
          x.strokeStyle = "#000"; x.lineWidth = 1 * dpr; x.strokeRect(hx + 12 * dpr, hy - 50 * dpr, 38 * dpr, 38 * dpr);
        }
      } else if (V.picking) {
        var c = sample(V.hover);
        x.fillStyle = c; x.strokeStyle = "#fff"; x.lineWidth = 2 * dpr;
        x.fillRect(hx + 14 * dpr, hy - 48 * dpr, 34 * dpr, 34 * dpr); x.strokeRect(hx + 14 * dpr, hy - 48 * dpr, 34 * dpr, 34 * dpr);
        x.strokeStyle = "#000"; x.lineWidth = 1 * dpr; x.strokeRect(hx + 12 * dpr, hy - 50 * dpr, 38 * dpr, 38 * dpr);
      } else {
        var r = Math.max(2 * dpr, st.size / 2 * k);
        x.lineWidth = 1 * dpr; x.strokeStyle = "rgba(0,0,0,.7)"; x.beginPath(); x.arc(hx, hy, r + dpr, 0, Math.PI * 2); x.stroke();
        x.strokeStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.arc(hx, hy, r, 0, Math.PI * 2); x.stroke();
      }
    }
  }
  function drawStrip() {
    if (!V || !F) return;
    var c = V.root.querySelector("#fp-strip"); if (!c) return;
    var w = c.clientWidth, dpr = window.devicePixelRatio || 1;
    c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.round(10 * dpr);
    var x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height);
    var fw = c.width / F.n, io = ioRange();
    if (F.inF != null || F.outF != null) {   // Bereich in Koralle, Grenzen als Striche
      x.fillStyle = "rgba(248,118,102,.6)"; x.fillRect(Math.floor(io.a * fw), 0, Math.ceil((io.b - io.a + 1) * fw), c.height);
      x.fillStyle = "#F87666"; x.fillRect(Math.floor(io.a * fw), 0, Math.max(2, Math.round(2 * dpr)), c.height); x.fillRect(Math.ceil((io.b + 1) * fw) - Math.max(2, Math.round(2 * dpr)), 0, Math.max(2, Math.round(2 * dpr)), c.height);
    }
    x.fillStyle = "#95A78D";
    Object.keys(F.paints).forEach(function (k) { x.fillRect(Math.floor(+k * fw), 0, Math.max(Math.ceil(fw), Math.round(dpr)), c.height); });
    if (V.dirty || (V.layer && F.paints[F.idx])) { /* aktueller Frame wird beim Wechsel gespeichert */ }
  }

  // ---------- Abspielen (Vorschau mit der Bemalung) ----------
  function startPlay() {
    if (!F || !V.layer || V.playing || F.photo) return;
    storeCurrent(); setPick(false);
    V.playing = true; V.cache = {}; V.lastShown = null;
    var io = ioRange(); if (F.idx < io.a || F.idx >= io.b) F.idx = io.a;
    V.vid.currentTime = F.idx / F.fps; V.vid.muted = false;
    var p = V.vid.play(); if (p && p.catch) p.catch(function () { V.vid.muted = true; V.vid.play().catch(function () {}); });
    updateBar();
  }
  function stopPlay() {
    if (!V || !V.playing) return;
    V.playing = false; V.vid.pause(); V.vid.muted = true;
    Object.keys(V.cache || {}).forEach(function (k) { var b = V.cache[k]; if (b && b.close) b.close(); });
    V.cache = {};
    goFrame(Math.min(F.n - 1, Math.floor(V.vid.currentTime * F.fps)));
  }
  function playFrame() {
    var v = V.vid, k = Math.min(F.n - 1, Math.floor(v.currentTime * F.fps));
    if (v.ended || k >= F.n - 1 && v.currentTime >= F.dur - 0.05 || F.outF != null && k > F.outF) { stopPlay(); return; }
    for (var j = k; j < Math.min(F.n, k + 8); j++) {
      if (F.paints[j] && !(j in V.cache)) {
        V.cache[j] = null;
        (function (jj) { paintSource(jj).then(function (b) { if (V && V.playing && V.cache && jj in V.cache) V.cache[jj] = b; else if (b && b.close) b.close(); }); })(j);
      }
    }
    Object.keys(V.cache).forEach(function (q) { if (+q < k - 1) { var b = V.cache[q]; if (b && b.close) b.close(); delete V.cache[q]; } });
    var x = V.cv.getContext("2d"), W = V.cv.width, H = V.cv.height;
    if (S.hideVid) { x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); }
    else { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); var s = Math.min(W / v.videoWidth, H / v.videoHeight); x.drawImage(v, (W - v.videoWidth * s) / 2, (H - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s); }
    var img = F.paints[k] ? V.cache[k] : null;
    if (img) x.drawImage(img, 0, 0, W, H);
    if (V.shownIdx !== k) { V.shownIdx = k; F.idx = k; updateBar(true); }
  }

  // ---------- Export ----------
  var busy = false, cancelReq = false;
  // Einzelbild-Export (v0.55): aktueller Frame als PNG in der nativen Auflösung des Videos.
  // Die Malebene ist Full HD mit dem Video "contain" darin; für den Export wird genau die Videofläche herausgeschnitten und auf die native Größe gebracht.
  async function exportFrame() {
    if (!F || !V.layer || V.loading || busy || !F.vw) return;
    if (V.playing) stopPlay();
    var W = F.vw, H = F.vh, i = F.idx;
    if (F.photo && F.vw < F.ow) { W = F.ow; H = F.oh; }   // kleine Fotos in Malauflösung, damit die Bemalung nicht verkleinert wird
    var cv = canvas(W, H), x = cv.getContext("2d");
    var sc = Math.min(F.ow / W, F.oh / H), w = W * sc, h = H * sc, ox = (F.ow - w) / 2, oy = (F.oh - h) / 2;
    try {
      if (S.mode === "video" && F.photo) { x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.drawImage(V.img, 0, 0, W, H); }
      else if (S.mode === "video") {
        var ev = document.createElement("video"); ev.muted = true; ev.playsInline = true; ev.preload = "auto"; ev.src = F.url;
        await new Promise(function (res, rej) { ev.onloadeddata = res; ev.onerror = function () { rej(new Error("video")); }; });
        await seek(ev, tFrame(i)); x.drawImage(ev, 0, 0, W, H); ev.removeAttribute("src"); ev.load();
      } else { x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); }
      x.imageSmoothingQuality = "high"; x.drawImage(V.layer, ox, oy, w, h, 0, 0, W, H);
      var blob = await new Promise(function (res) { cv.toBlob(res, "image/png"); });
      if (!blob) throw new Error("PNG");
      var url = URL.createObjectURL(blob), a = document.createElement("a"), num = String(i + 1); while (num.length < String(F.n).length) num = "0" + num;
      a.href = url; a.download = F.name + (F.photo ? "-framepaint" : "-frame-" + num) + (S.mode === "video" ? "" : "-nur-painting") + ".png"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      note(F.photo ? fmt(t("photoDone"), { w: W, h: H }) : fmt(t("frameDone"), { i: i + 1, w: W, h: H }));
    } catch (e) { note(fmt(t("failed"), { e: e && e.message || e })); }
  }
  function loadMuxer() {
    if (window.Mp4Muxer) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "mp4-muxer.js"; s.onload = res; s.onerror = function () { rej(new Error("mp4-muxer.js")); }; document.head.appendChild(s); });
  }
  var encHw = null, noHwEnc = false;
  async function pickVideoCodec(w, h, br, fps) {
    var list = ["avc1.640028", "avc1.4d0028", "avc1.42e028"];
    for (var i = 0; i < list.length; i++) {
      var cfg = { codec: list[i], width: w, height: h, bitrate: br, bitrateMode: "variable", framerate: fps, latencyMode: "quality", avc: { format: "avc" }, hardwareAcceleration: "prefer-hardware" };
      // seit v0.73 zuerst der Hardware-Encoder der Grafikkarte (bei NVIDIA: NVENC), sonst der Standardweg des Browsers
      for (var hw = 0; hw < 2; hw++) {
        if (hw) delete cfg.hardwareAcceleration;
        if (!hw && noHwEnc) continue;
        try { var r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) { encHw = !hw; return cfg; } } catch (e) {}
      }
    }
    return null;
  }
  async function readAudio() {
    try { var ab = await F.file.arrayBuffer(), ctx = new OfflineAudioContext(2, 48000, 48000); return await new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); }); }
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
  async function doExport() {
    if (busy || !F || !V.layer || F.photo) return;
    if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") { note(t("noSupport")); return; }
    stopPlay(); storeCurrent();
    busy = true; cancelReq = false; updateSide();
    var notes = [];
    try {
      await loadMuxer();
      var OW = F.ow, OH = F.oh, FPS = F.fps, br = S.mbit * 1e6, io = ioRange(), i0 = io.a, n = io.b - io.a + 1, us = 1e6 / FPS;
      var vcfg = await pickVideoCodec(OW, OH, br, FPS);
      if (!vcfg) { note(t("noSupport")); return; }
      var audio = null, acfg = null, ach = 0;
      if (S.audio) {
        audio = await readAudio(); ach = audio ? Math.min(2, audio.numberOfChannels) : 0; acfg = audio ? await pickAudio(ach) : null;
        if (!audio || !acfg) { notes.push(t("noAudio")); audio = null; }
      }
      var target = new Mp4Muxer.ArrayBufferTarget();
      var muxer = new Mp4Muxer.Muxer({ target: target, video: { codec: "avc", width: OW, height: OH, frameRate: FPS },
        audio: audio ? { codec: acfg.mux, sampleRate: 48000, numberOfChannels: ach } : undefined, fastStart: "in-memory", firstTimestampBehavior: "offset" });
      var encErr = null;
      var venc = new VideoEncoder({ output: function (c, m) { muxer.addVideoChunk(c, m); }, error: function (e) { encErr = e; } });
      venc.configure(vcfg);
      var ev = null, rd = S.mode === "video" ? await getReader() : null;
      pfStart("export", n);
      if (S.mode === "video" && !rd) {
        ev = document.createElement("video"); ev.muted = true; ev.playsInline = true; ev.preload = "auto"; ev.src = F.url;
        await new Promise(function (res, rej) { ev.onloadeddata = res; ev.onerror = function () { rej(new Error("video")); }; });
      }
      var cv = canvas(OW, OH), x = cv.getContext("2d"), pNext = paintSource(i0), ta;
      for (var i = 0; i < n; i++) {
        if (cancelReq || encErr) break;
        ta = performance.now();
        if (rd) { var fr = null; try { fr = await rd.at(tFrame(i0 + i)); } catch (er) { fr = null; }
          if (!fr) { rd = null; ev = document.createElement("video"); ev.muted = true; ev.playsInline = true; ev.preload = "auto"; ev.src = F.url; await new Promise(function (res, rej) { ev.onloadeddata = res; ev.onerror = function () { rej(new Error("video")); }; }); }
          else drawVideo(x, fr, OW, OH); }
        if (ev) { await seek(ev, tFrame(i0 + i)); drawVideo(x, ev, OW, OH); }
        else if (!rd) { x.fillStyle = "#fff"; x.fillRect(0, 0, OW, OH); }
        pfAdd("video", performance.now() - ta); ta = performance.now();
        var p = await pNext; pNext = i + 1 < n ? paintSource(i0 + i + 1) : null;   // nächste Bemalung entpackt schon, während dieser Frame encodiert
        if (p) { x.drawImage(p, 0, 0); if (p.close) p.close(); }
        pfAdd("paint", performance.now() - ta); ta = performance.now();
        var vf = new VideoFrame(cv, { timestamp: Math.round(i * us), duration: Math.round(us) });
        venc.encode(vf, { keyFrame: i % (FPS * 2) === 0 }); vf.close();
        while (venc.encodeQueueSize > 8) await new Promise(function (r2) { venc.addEventListener("dequeue", r2, { once: true }); setTimeout(r2, 20); });
        pfAdd("encode", performance.now() - ta); if (PF.run) PF.run.done = i + 1;
        if (i % 3 === 0) note(fmt(t("working"), { i: i + 1, n: n, p: Math.round(i / n * (audio ? 94 : 100)) }));
      }
      if (pNext) pNext.then(function (b) { if (b && b.close) b.close(); }, function () {});
      if (encErr) throw encErr;
      if (cancelReq) { venc.close(); note(t("cancelled")); return; }
      ta = performance.now(); await venc.flush(); venc.close(); pfAdd("encode", performance.now() - ta);
      if (audio) {
        note(t("audioW"));
        var aenc = new AudioEncoder({ output: function (c, m) { muxer.addAudioChunk(c, m); }, error: function (e) { encErr = e; } });
        aenc.configure(acfg.cfg);
        var a0 = Math.min(audio.length, Math.round(i0 / FPS * 48000)), total = Math.max(0, Math.min(audio.length - a0, Math.round(n / FPS * 48000))), step = 1024, chans = [];
        for (var c2 = 0; c2 < ach; c2++) chans.push(audio.getChannelData(c2));
        for (var s = 0; s < total; s += step) {
          var len = Math.min(step, total - s), buf = new Float32Array(len * ach);
          for (var c3 = 0; c3 < ach; c3++) buf.set(chans[c3].subarray(a0 + s, a0 + s + len), c3 * len);
          var ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: len, numberOfChannels: ach, timestamp: Math.round(s / 48000 * 1e6), data: buf });
          aenc.encode(ad); ad.close();
          if (aenc.encodeQueueSize > 50) await new Promise(function (r3) { setTimeout(r3, 2); });
        }
        await aenc.flush(); aenc.close();
        if (encErr) throw encErr;
      }
      muxer.finalize();
      var blob = new Blob([target.buffer], { type: "video/mp4" }), url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = F.name + "-framepaint" + (S.mode === "video" ? "" : "-nur-painting") + ".mp4"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      var pr = pfEnd(n);
      note([fmt(t("done"), { mb: dec(blob.size / 1048576, 1) }) + pfNote(pr)].concat(notes).join(" "));
    } catch (e) {
      if (encHw && !noHwEnc) { noHwEnc = true; note(fmt(t("failed"), { e: (e && e.message) || e }) + " " + t("hwRetry")); }
      else note(fmt(t("failed"), { e: (e && e.message) || e }));
    } finally { if (PF.run && PF.run.kind === "export") pfEnd(PF.run.done || 0); busy = false; updateSide(); }
  }

  // ---------- Oberfläche ----------
  // Stylesheet v0.71: Farbschema Stein #D7D0C8 · Sand #C8C6AF · Schwarz #0A0908, Akzente Salbei #95A78D und Koralle #F87666
  var CSS = "body.fp-theme{--bg:#D7D0C8;--head:#D7D0C8;--edge:#D7D0C8;--card:#C8C6AF;--ink:#0A0908;--soft:rgba(10,9,8,.62);--line:rgba(10,9,8,.16);--accent:#F87666;--sage:#95A78D;--shadow:rgba(10,9,8,.25);color-scheme:light}" +
    "body.fp-theme .rate,body.fp-theme .back{color:var(--soft)}" +
    "html.fp-noscroll,html.fp-noscroll body{overflow:hidden}" +
    ".fp-ver{display:inline-block;margin-left:10px;padding:2px 8px;border-radius:999px;background:var(--ink);font:600 .75rem var(--f-body);color:var(--bg);vertical-align:middle}" +
    ".fp-wrap{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:22px}" +
    ".fp-deskbox{position:relative;min-width:0}" +
    ".fp-desk{position:relative;width:100%;aspect-ratio:16/9;min-height:300px;display:grid;place-items:center;padding:10px;overflow:hidden;background:var(--ink);border-radius:14px;touch-action:none}" +
    ".fp-desk.tall{aspect-ratio:4/5}" +
    ".fp-desk.over{outline:3px dashed var(--accent);outline-offset:-10px}" +
    ".fp-desk canvas{display:block;cursor:none;touch-action:none}.fp-desk canvas.pick,.fp-desk canvas.qp{cursor:crosshair}" +
    ".fp-drop{text-align:center;color:var(--bg);display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px}" +
    ".fp-drop b{font:600 1.4rem/1.2 var(--f-display)}.fp-drop span{color:rgba(215,208,200,.65)}" +
    ".fp-pick{font:600 1rem var(--f-body);padding:12px 22px;border:0;border-radius:999px;background:var(--bg);color:var(--ink);cursor:pointer}" +
    ".fp-load{position:absolute;left:14px;top:14px;padding:4px 10px;border-radius:999px;background:rgba(10,9,8,.7);color:var(--bg);font:600 .8rem var(--f-body)}" +
    ".fp-bar{display:flex;align-items:center;gap:8px;margin-top:10px;padding:8px 10px;background:var(--ink);border-radius:12px;color:var(--bg)}" +
    ".fp-bar .fp-nav{display:grid;place-items:center;min-width:38px;height:36px;font:600 .9rem var(--f-body);padding:0 12px;border:0;border-radius:8px;background:rgba(215,208,200,.1);color:var(--bg);cursor:pointer}" +
    ".fp-bar .fp-nav:hover{background:rgba(215,208,200,.2)}.fp-bar .fp-nav[disabled]{opacity:.3;cursor:default}" +
    ".fp-bar .fp-play{background:var(--accent);color:var(--ink);min-width:104px}.fp-bar .fp-play:hover{background:#FA8C7E}.fp-bar .fp-play.on{background:var(--sage)}" +
    ".fp-bar .fp-fsb svg{width:18px;height:18px}.fp-bar .fp-fsb[aria-pressed=true]{background:var(--sage);color:var(--ink)}" +
    ".fp-fr{font:600 .88rem var(--f-body);font-variant-numeric:tabular-nums;min-width:118px;text-align:center;color:var(--bg)}" +
    ".fp-tl{flex:1;min-width:160px;display:flex;flex-direction:column;gap:4px}" +
    ".fp-tl input{width:100%;accent-color:var(--accent);margin:0}.fp-tl canvas{display:block;width:100%;height:6px;border-radius:3px;background:rgba(215,208,200,.14)}" +
    ".fp-time{font:600 .84rem var(--f-body);font-variant-numeric:tabular-nums;color:rgba(215,208,200,.7);min-width:92px;text-align:right}" +
    ".fp-bar2{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:10px}" +
    ".fp-bar2 .navbtn{border-radius:999px;border-color:var(--line)}.fp-bar2 .navbtn:hover{border-color:var(--ink)}.fp-bar2 .navbtn[disabled]{opacity:.35;cursor:default}" +
    ".fp-other{margin-left:auto}" +
    ".fp-io{display:flex;gap:4px}.fp-bar .fp-io .fp-nav{min-width:32px;padding:0 8px;font-weight:700}.fp-bar .fp-ioc{color:var(--accent)}.fp-ioc[hidden]{display:none!important}" +
    ".fp-lay{position:absolute;right:14px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;gap:10px;max-height:calc(100% - 28px);overflow-y:auto;padding:10px 7px;border-radius:999px;background:rgba(10,9,8,.72);z-index:4;scrollbar-width:none}.fp-lay[hidden]{display:none}" +
    ".fp-ball{flex:none;width:30px;height:30px;padding:0;border:0;border-radius:50%;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.45),transparent 45%),var(--c);box-shadow:inset 0 0 0 1px rgba(215,208,200,.35);cursor:pointer;display:grid;place-items:center;color:var(--bg);font:600 1.1rem/1 var(--f-body)}" +
    ".fp-ball[aria-pressed=true]{box-shadow:0 0 0 2px var(--ink),0 0 0 4px var(--bg)}.fp-ball:hover{transform:scale(1.08)}" +
    ".fp-draft{cursor:default;box-shadow:0 0 0 2px var(--ink),0 0 0 4px var(--accent)}.fp-draft:hover{transform:none}" +
    ".fp-add{background:transparent;box-shadow:inset 0 0 0 1.5px rgba(215,208,200,.6)}.fp-del{background:transparent;box-shadow:none;color:rgba(215,208,200,.75)}.fp-del svg{width:18px;height:18px}.fp-del.arm{background:var(--accent);color:var(--ink)}" +
    ".fp-lname{font-size:.8rem;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--bg)}.fp-rh{font-size:.86rem}.fp-rmain{background:var(--ink);color:var(--bg)}" +
    ".fp-iot{margin:0;padding:8px 10px;border-radius:8px;background:var(--bg);font-size:.82rem;font-weight:600}" +
    ".fp-photo .fp-bar [data-fp=prev],.fp-photo .fp-bar [data-fp=next],.fp-photo .fp-play,.fp-photo .fp-tl,.fp-photo .fp-time,.fp-photo .fp-io,.fp-photo #fp-copy,.fp-photo .fp-chk:has([data-opt=onion]){display:none!important}.fp-photo .fp-fr{text-align:left;flex:1}" +
    ".fp-copy{font:600 .88rem var(--f-body);padding:7px 14px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);cursor:pointer}" +
    ".fp-copy[disabled]{opacity:.3;cursor:default}" +
    ".fp-chk{display:inline-flex;align-items:center;gap:7px;font-weight:500;font-size:.88rem;cursor:pointer}.fp-chk input{width:16px;height:16px;accent-color:var(--ink)}" +
    ".fp-bar3{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:baseline;margin-top:8px}" +
    ".fp-note{margin:0;color:var(--ink);font-size:.86rem;font-weight:600;min-height:1.3em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.fp-note:empty{display:none}" +
    ".fp-keys{margin:0;color:var(--soft);font-size:.78rem}" +
    ".fp-sure{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:var(--ink)}" +
    ".fp-side{display:flex;flex-direction:column;gap:12px;min-width:0}" +
    ".fp-tabs{order:0;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;background:var(--card);border-radius:12px;position:sticky;top:0;z-index:2}" +
    ".fp-tabs button{position:relative;font:600 .9rem var(--f-body);padding:9px 6px;border:0;border-radius:9px;background:transparent;color:var(--ink);cursor:pointer}" +
    ".fp-tabs button:hover{background:rgba(10,9,8,.07)}.fp-tabs button[aria-selected=true]{background:var(--ink);color:var(--bg)}" +
    ".fp-dot{display:inline-block;width:7px;height:7px;margin-left:6px;border-radius:50%;background:var(--accent);vertical-align:middle}" +
    ".fp-sc{order:2;display:flex;flex-direction:column;gap:12px}" +
    ".fp-box{background:var(--card);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px}" +
    ".fp-box h3{font:600 .72rem/1 var(--f-body);letter-spacing:.12em;text-transform:uppercase;color:var(--soft);margin:0}" +
    ".fp-col{display:flex;align-items:center;gap:12px}" +
    ".fp-sw{width:44px;height:44px;flex:none;border-radius:10px;box-shadow:inset 0 0 0 1px rgba(10,9,8,.25)}" +
    ".fp-sw.fp-neon{background:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}" +
    ".fp-sw.fp-neon::after{content:\"\";display:block;margin:13px;height:18px;border-radius:9px;background:#fff;box-shadow:0 0 4px 2px var(--n),0 0 12px 4px var(--n)}" +
    ".fp-col b{font:600 .95rem ui-monospace,SFMono-Regular,Menlo,monospace}" +
    ".fp-mtabs{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--ink);border-radius:999px;overflow:hidden}" +
    ".fp-mtabs button{font:600 .82rem var(--f-body);padding:7px 4px;border:0;background:transparent;color:var(--ink);cursor:pointer}" +
    ".fp-mtabs button+button{border-left:1px solid var(--ink)}.fp-mtabs button[aria-selected=true]{background:var(--ink);color:var(--bg)}" +
    ".fp-mbody{display:flex;flex-direction:column;gap:12px}" +
    ".fp-pk{display:flex;align-items:center;justify-content:center;gap:8px;font:600 .9rem var(--f-body);padding:10px 14px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);cursor:pointer}" +
    ".fp-pk svg{width:18px;height:18px}.fp-pk[aria-pressed=true]{background:var(--accent);color:var(--ink)}.fp-pk[disabled]{opacity:.35;cursor:default}" +
    ".fp-rec{display:flex;flex-wrap:wrap;gap:6px}.fp-rec button{width:24px;height:24px;border:0;border-radius:6px;box-shadow:inset 0 0 0 1px rgba(10,9,8,.25);cursor:pointer;padding:0}" +
    "input.fp-hsl{-webkit-appearance:none;appearance:none;height:14px;border-radius:7px;margin:4px 0;box-shadow:inset 0 0 0 1px rgba(10,9,8,.25)}" +
    "input.fp-hsl::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:var(--bg);border:2px solid var(--ink);cursor:pointer}" +
    "input.fp-hsl::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:var(--bg);border:2px solid var(--ink);cursor:pointer}" +
    ".fp-spec{display:flex;flex-direction:column;gap:12px;padding:12px;border-radius:10px;background:var(--ink);color:var(--bg)}" +
    ".fp-spech{font:600 .72rem/1 var(--f-body);letter-spacing:.12em;text-transform:uppercase;color:rgba(215,208,200,.7)}.fp-spech em{font-style:normal;letter-spacing:0;text-transform:none;margin-left:6px;padding:2px 8px;border-radius:999px;border:1px solid rgba(215,208,200,.3)}" +
    ".fp-neons{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}" +
    ".fp-neons button{height:34px;border-radius:8px;border:1px solid rgba(215,208,200,.15);background:transparent;cursor:pointer;position:relative}" +
    ".fp-neons button::after{content:\"\";position:absolute;left:22%;right:22%;top:13px;height:7px;border-radius:4px;background:#fff;box-shadow:0 0 3px 1px var(--n),0 0 10px 3px var(--n)}" +
    ".fp-neons button[aria-pressed=true]{border-color:var(--bg);background:rgba(215,208,200,.1)}" +
    ".fp-spec .fp-row label{color:var(--bg)}.fp-spec .fp-row label span{color:rgba(215,208,200,.7)}.fp-spec .fp-row input{accent-color:var(--bg)}" +
    ".fp-tools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}" +
    ".fp-tools button{display:flex;flex-direction:column;align-items:center;gap:4px;font:600 .76rem var(--f-body);padding:9px 2px;border:0;border-radius:10px;background:rgba(10,9,8,.06);color:var(--ink);cursor:pointer}" +
    ".fp-tools button:hover{background:rgba(10,9,8,.12)}.fp-tools button svg{width:22px;height:22px}.fp-tools button[aria-pressed=true]{background:var(--ink);color:var(--bg)}" +
    ".fp-row{display:flex;flex-direction:column;gap:6px}" +
    ".fp-row label{display:flex;justify-content:space-between;font-weight:600;font-size:.86rem}" +
    ".fp-row label span{color:var(--soft);font-weight:500;font-variant-numeric:tabular-nums}" +
    ".fp-row input{width:100%;accent-color:var(--ink)}.fp-row input:disabled{opacity:.4}" +
    ".fp-ticks{display:flex;justify-content:space-between;font-size:.76rem;color:var(--soft)}" +
    ".fp-pfbar{display:flex;height:10px;border-radius:5px;overflow:hidden;background:var(--line);margin:2px 0}.fp-pfbar span{display:block;height:100%}" +
    ".fp-pfleg{display:flex;flex-wrap:wrap;gap:4px 12px}.fp-pfleg span{display:inline-flex;align-items:center;gap:5px}.fp-pfleg i{display:inline-block;width:9px;height:9px;border-radius:2px}" +
    ".fp-desc{margin:0;color:var(--soft);font-size:.82rem;line-height:1.45}" +
    ".fp-seg{display:flex;flex-wrap:wrap;border:1px solid var(--ink);border-radius:10px;overflow:hidden}" +
    ".fp-seg button{flex:1 1 auto;font:600 .84rem var(--f-body);padding:8px 10px;border:0;background:transparent;color:var(--ink);cursor:pointer}" +
    ".fp-seg button+button{border-left:1px solid var(--ink)}.fp-seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}" +
    ".fp-seg4{display:grid;grid-template-columns:1fr 1fr}.fp-seg4 button:nth-child(3){border-left:0}.fp-seg4 button:nth-child(n+3){border-top:1px solid var(--ink)}" +
    ".fp-save{font:600 .95rem var(--f-body);padding:11px 18px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);cursor:pointer}.fp-save[disabled]{opacity:.35;cursor:default}" +
    ".fp-qpbtn{font:600 .9rem var(--f-body);padding:10px 14px;border:1.5px solid var(--ink);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.fp-qpbtn:hover{background:var(--ink);color:var(--bg)}.fp-qpbtn[disabled]{opacity:.35;cursor:default;background:transparent;color:var(--ink)}" +
    ".fp-box .navbtn,.fp-qp .navbtn{border-radius:999px}" +
    ".fp-auto{display:grid;grid-template-columns:1fr;gap:8px}" +
    ".fp-abtn{display:flex;flex-direction:column;align-items:flex-start;gap:4px;text-align:left;padding:12px 14px;border:0;border-radius:10px;background:var(--bg);color:var(--ink);cursor:pointer;font:inherit}" +
    ".fp-abtn:hover{background:#E1DBD4}.fp-abtn b{display:flex;align-items:center;gap:8px;width:100%;font:600 .98rem var(--f-display)}" +
    ".fp-abtn kbd{margin-left:auto;font:600 .72rem var(--f-body);padding:2px 7px;border-radius:5px;border:1px solid var(--line)}" +
    ".fp-abtn span{font-size:.82rem;line-height:1.4;color:var(--soft)}" +
    ".fp-abtn[aria-pressed=true]{background:var(--ink);color:var(--bg)}.fp-abtn[aria-pressed=true] span{color:rgba(215,208,200,.7)}.fp-abtn[aria-pressed=true] kbd{border-color:rgba(215,208,200,.3)}" +
    ".fp-abtn[disabled]{opacity:.45;cursor:default}" +
    ".fp-slbox summary{font:600 .72rem/1 var(--f-body);letter-spacing:.12em;text-transform:uppercase;color:var(--soft);cursor:pointer;list-style:none;display:flex;justify-content:space-between}" +
    ".fp-slbox summary::-webkit-details-marker{display:none}.fp-slbox summary::after{content:\"+\";font-size:1rem;line-height:.7}.fp-slbox[open] summary::after{content:\"\u2013\"}" +
    ".fp-slots{display:flex;flex-direction:column;gap:8px}.fp-slot{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;padding:8px 10px;border-radius:10px;background:var(--bg)}" +
    ".fp-slot b{font-size:.86rem}.fp-slot .fp-mpl span{width:14px;height:14px}.fp-slb{grid-column:1/3;display:flex;gap:6px}.fp-slb .navbtn{flex:1}.fp-slb .navbtn[disabled]{opacity:.4;cursor:default}" +
    ".fp-qp{order:1;display:none;flex-direction:column;gap:12px;background:var(--card);border-radius:12px;padding:14px;box-shadow:inset 0 0 0 2px var(--ink)}" +
    ".fp-side[data-tab=auto] .fp-qp:not([hidden]){display:flex}" +
    ".fp-x{order:1;margin-left:auto;width:30px;height:30px;border:0;border-radius:50%;background:var(--ink);color:var(--bg);font:600 1.1rem/1 var(--f-body);cursor:pointer}" +
    ".fp-note2{margin:0;color:var(--soft);font-size:.82rem;line-height:1.45}.fp-qbatch{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line);padding-top:12px}" +
    ".fp-mpl{display:flex;flex-wrap:wrap;gap:4px}.fp-mpl span{width:18px;height:18px;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(10,9,8,.2)}.fp-qb .fp-save[disabled]{opacity:.4;cursor:default}" +
    ".fp-qph{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:-2px 0 0;padding-bottom:10px;border-bottom:1px solid var(--line)}.fp-qph b{font:600 1.05rem var(--f-display)}.fp-qk{width:20px;height:20px;border-radius:5px;box-shadow:inset 0 0 0 1px var(--ink)}" +
    ".fp-qs{order:2;flex-basis:100%;font-size:.82rem;color:var(--soft)}.fp-qb{display:flex;flex-wrap:wrap;gap:8px}.fp-qb .fp-save{padding:9px 16px;font-size:.9rem}" +
    ".fp-stog{display:none}" +
    "@media (min-width:1100px){" +
    "  .fp-wrap{width:calc(100vw - 40px);margin-left:calc((100% - (100vw - 40px)) / 2);grid-template-columns:minmax(0,1fr) 340px;align-items:start;transition:grid-template-columns .25s ease}" +
    "  .fp-wrap.fp-closed{grid-template-columns:minmax(0,1fr) 0px;column-gap:0}" +
    "  .fp-wrap.fp-closed .fp-side{visibility:hidden;overflow:hidden}" +
    "  .fp-desk{aspect-ratio:auto;height:calc(100vh - 150px);min-height:420px}.fp-desk.tall{aspect-ratio:auto}" +
    "  .fp-deskbox{position:sticky;top:12px}" +
    "  .fp-side{position:sticky;top:12px;overflow-y:auto;padding-right:2px;scrollbar-width:thin}" +
    "  .fp-stog{display:grid;place-items:center;position:absolute;top:calc((100vh - 150px) / 2 - 32px);right:-15px;width:14px;height:64px;padding:0;border:0;border-radius:7px;background:var(--ink);color:var(--bg);cursor:pointer;z-index:3}" +
    "  .fp-stog span{width:6px;height:6px;border-top:2px solid currentColor;border-right:2px solid currentColor;transform:translateX(-1px) rotate(45deg)}" +
    "  .fp-wrap.fp-closed .fp-stog{right:-17px}.fp-wrap.fp-closed .fp-stog span{transform:translateX(1px) rotate(-135deg)}" +
    "  .fp-stog:hover{background:var(--accent);color:var(--ink)}" +
    "}" +
    ".fp-wrap.fp-fs{position:fixed;inset:0;z-index:1000;width:100vw;height:100vh;margin:0;padding:12px 22px 12px 12px;background:var(--bg);overflow:hidden;grid-template-columns:minmax(0,1fr) 340px;align-items:start}" +
    ".fp-wrap.fp-fs.fp-closed{grid-template-columns:minmax(0,1fr) 0px}" +
    ".fp-wrap.fp-fs .fp-desk{height:calc(100vh - 118px);aspect-ratio:auto}" +
    ".fp-wrap.fp-fs .fp-deskbox,.fp-wrap.fp-fs .fp-side{position:relative;top:0}" +
    ".fp-wrap.fp-fs .fp-side{max-height:calc(100vh - 24px)!important}" +
    ".fp-wrap.fp-fs .fp-keys{display:none}" +
    ".fp-wrap.fp-fs .fp-stog{display:grid;place-items:center;position:absolute;top:calc((100vh - 118px) / 2 - 32px);right:-15px;width:14px;height:64px;padding:0;border:0;border-radius:7px;background:var(--ink);color:var(--bg);cursor:pointer;z-index:3}" +
    ".fp-wrap.fp-fs .fp-stog span{width:6px;height:6px;border-top:2px solid currentColor;border-right:2px solid currentColor;transform:translateX(-1px) rotate(45deg)}" +
    ".fp-wrap.fp-fs.fp-closed .fp-stog span{transform:translateX(1px) rotate(-135deg)}" +
    ".fp-wrap.fp-fs.fp-closed .fp-side{visibility:hidden;overflow:hidden}" +
    ".fp-wrap:fullscreen{background:var(--bg)}";

  function html() {
    return '<h1 class="ptitle">' + t("title") + '<span class="fp-ver">v' + VERSION + '</span></h1><p class="pintro">' + t("intro") + "</p>" +
      '<div class="fp-wrap' + (S.sideOpen ? "" : " fp-closed") + '"><div class="fp-deskbox"><div class="fp-desk" id="fp-desk"></div><div id="fp-bar"></div><input type="file" id="fp-file" accept="video/*,.mp4,.mov,.m4v,.webm,image/jpeg,image/png,.jpg,.jpeg,.png" hidden>' +
      '<button type="button" class="fp-stog" data-fp="side" aria-label="' + t("sideTog") + '" title="' + t("sideTog") + '" aria-expanded="' + S.sideOpen + '"><span aria-hidden="true"></span></button></div>' +
      '<aside class="fp-side" id="fp-side" data-tab="' + S.tab + '"><div class="fp-tabs" id="fp-tabs" role="tablist"></div><div class="fp-qp" id="fp-qp" hidden></div><div class="fp-sc" id="fp-sc"></div></aside></div>' +
      '<section class="phow"><h2>' + t("howH") + "</h2><p>" + t("how1") + "</p><p>" + t("how2") + "</p><p>" + t("how4") + "</p><p>" + t("how5") + "</p><p>" + t("how3") + "</p></section>";
  }
  function buildUI() {
    var desk = V.root.querySelector("#fp-desk"), bar = V.root.querySelector("#fp-bar");
    if (V.vid) { V.vid.pause(); V.vid.removeAttribute("src"); V.vid.load(); V.vid = null; }
    V.img = null; V.qpl = []; V.qplN = 0; V.qp = null; if (V.mp) { mpTok++; V.mp = null; }
    V.layer = null; V.cv = null; V.undo = []; V.redo = []; V.dirty = false;
    if (!F) {
      desk.classList.remove("tall");
      desk.innerHTML = '<div class="fp-drop"><b>' + t("drop") + "</b><span>" + t("or") + '</span><button type="button" class="fp-pick" data-fp="file">' + t("pick") + '</button><span id="fp-dn">' + t("dropNote") + "</span></div>";
      bar.innerHTML = "";
      updateSide();
      return;
    }
    desk.innerHTML = '<canvas id="fp-cv" aria-label="' + F.name + '"></canvas><div class="fp-lay" id="fp-lay" hidden></div><span class="fp-load" id="fp-load" hidden>' + t("loading") + "</span>";
    var pn0 = V.root.querySelector("#fp-qp"); if (pn0) { pn0.hidden = true; pn0.innerHTML = ""; pn0.dataset.kind = ""; }
    V.cv = desk.querySelector("#fp-cv");
    bar.innerHTML = '<div class="fp-bar"><button type="button" class="fp-nav" data-fp="prev" aria-label="' + t("prev") + '" title="' + t("prev") + ' (←)">◀</button>' +
      '<button type="button" class="fp-nav fp-play" data-fp="play" id="fp-play"></button>' +
      '<button type="button" class="fp-nav" data-fp="next" aria-label="' + t("next") + '" title="' + t("next") + ' (→)">▶</button>' +
      '<span class="fp-fr" id="fp-fr"></span>' +
      '<div class="fp-tl"><input type="range" id="fp-pos" min="0" max="0" step="1" value="0" aria-label="Frame"><canvas id="fp-strip"></canvas></div>' +
      '<span class="fp-time" id="fp-time"></span>' +
      '<span class="fp-io"><button type="button" class="fp-nav" data-fp="ioIn" title="' + t("ioIn") + '" aria-label="' + t("ioIn") + '">I</button><button type="button" class="fp-nav" data-fp="ioOut" title="' + t("ioOut") + '" aria-label="' + t("ioOut") + '">O</button><button type="button" class="fp-nav fp-ioc" data-fp="ioClear" id="fp-ioc" title="' + t("ioClear") + '" aria-label="' + t("ioClear") + '" hidden>×</button></span>' +
      '<button type="button" class="fp-nav fp-fsb" data-fp="fs" id="fp-fsb" title="' + t("fs") + ' (F)" aria-label="' + t("fs") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg></button></div>' +
      '<div class="fp-bar2"><button type="button" class="fp-copy" data-fp="copy" id="fp-copy">⧉ ' + t("copyPrev") + '</button>' +
      '<button type="button" class="navbtn" data-fp="undo" id="fp-undo">' + t("undo") + '</button><button type="button" class="navbtn" data-fp="redo" id="fp-redo">' + t("redo") + '</button>' +
      '<button type="button" class="navbtn" data-fp="clear">' + t("clearF") + "</button>" +
      '<label class="fp-chk"><input type="checkbox" data-opt="onion"' + (S.onion ? " checked" : "") + "> " + t("onion") + "</label>" +
      '<label class="fp-chk"><input type="checkbox" data-opt="hideVid"' + (S.hideVid ? " checked" : "") + "> " + t("hideVid") + "</label>" +
      '<button type="button" class="navbtn fp-other" data-fp="file">' + t("other") + "</button></div>" +
      '<div class="fp-bar3"><p class="fp-note" id="fp-note" aria-live="polite">' + (V.lastNote || "") + '</p><p class="fp-keys">' + t("keys") + "</p></div>";
    V.root.querySelector(".fp-wrap").classList.toggle("fp-photo", !!F.photo);
    if (F.photo) {
      var im = new Image();
      im.onload = function () { if (V && V.img === im) { desk.classList.toggle("tall", im.naturalHeight > im.naturalWidth); onMeta(); } };
      im.onerror = function () { note(t("bad")); };
      V.img = im; im.src = F.url; updateSide(); return;
    }
    var v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = F.url;
    v.addEventListener("loadedmetadata", function () { if (V && V.vid === v) { desk.classList.toggle("tall", v.videoHeight > v.videoWidth); } });
    v.addEventListener("loadeddata", function () { if (V && V.vid === v && !V.layer) onMeta(); }, { once: true });
    v.addEventListener("error", function () { note(t("bad")); });
    V.vid = v;
    updateSide();
  }
  function sliders() {
    var st = set();
    return Object.keys(st).map(function (k) {
      var r = RANGES[k], max = k === "size" && S.tool === "pen" ? 60 : r[1];
      return '<div class="fp-row"><label for="fp-s-' + k + '">' + t(k === "drop" ? "drop2" : k) + '<span id="fp-s-' + k + '-v">' + st[k] + r[2] + '</span></label><input type="range" id="fp-s-' + k + '" data-set="' + k + '" min="' + r[0] + '" max="' + max + '" step="1" value="' + st[k] + '"></div>';
    }).join("") + (S.tool === "hair" ? '<p class="fp-desc">' + t("hairNote") + "</p>" : "") + '<p class="fp-desc">' + t("smoothNote") + "</p>";
  }
  function colorBox(ready) {
    var cm = S.cmode, sw = S.neon ? '<span class="fp-sw fp-neon" style="--n:' + S.neon + '"></span><b>' + t("neonH") + " · " + neonName(S.neon) + "</b>" : '<span class="fp-sw" style="background:' + S.color + '"></span><b id="fp-hex">' + S.color + "</b>";
    var tabs = '<div class="fp-mtabs" role="tablist">' + [["pick", "cmPick"], ["mix", "cmMix"], ["special", "cmSpecial"]].map(function (q) {
      return '<button type="button" role="tab" data-cm="' + q[0] + '" aria-selected="' + (cm === q[0]) + '">' + t(q[1]) + "</button>"; }).join("") + "</div>";
    var rec = S.recent.length ? '<div class="fp-rec">' + S.recent.map(function (c) { return '<button type="button" data-col="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"></button>'; }).join("") + "</div>" : "";
    var body = "";
    if (cm === "pick") body = '<button type="button" class="fp-pk" data-fp="pick" aria-pressed="' + !!(V.picking) + '"' + (ready ? "" : " disabled") + ">" + ICONS.pick + t("picker") + "</button>" + rec + '<p class="fp-desc">' + t("colorNote") + "</p>";
    else if (cm === "mix") {
      var h = S.hsl || (S.hsl = hexHsl(S.color));
      body = [["h", "hue", 360, "°"], ["l", "light", 100, " %"], ["s", "sat", 100, " %"]].map(function (q) {
        var i = "hsl".indexOf(q[0]);
        return '<div class="fp-row"><label for="fp-hsl-' + q[0] + '">' + t(q[1]) + '<span id="fp-hsl-' + q[0] + '-v">' + h[i] + q[3] + '</span></label><input type="range" class="fp-hsl" id="fp-hsl-' + q[0] + '" data-hsl="' + q[0] + '" min="0" max="' + q[2] + '" step="1" value="' + h[i] + '"></div>';
      }).join("") + rec + '<p class="fp-desc">' + t("mixNote") + "</p>";
    } else {
      body = '<div class="fp-spec"><div class="fp-spech">' + t("neonH") + '</div><div class="fp-neons">' + NEON.map(function (n) {
          return '<button type="button" data-neon="' + n[0] + '" style="--n:' + n[0] + '" aria-pressed="' + (S.neon === n[0]) + '" title="' + t(n[1]) + '" aria-label="' + t("neonH") + " " + t(n[1]) + '"></button>'; }).join("") + "</div>" +
        '<div class="fp-row"><label for="fp-glow">' + t("glow") + '<span id="fp-glow-v">' + S.glow + ' %</span></label><input type="range" id="fp-glow" min="0" max="100" step="1" value="' + S.glow + '"></div>' +
        '<div class="fp-spech">' + t("metalH") + ' <em>' + t("soon") + "</em></div></div>" + '<p class="fp-desc">' + t("neonNote") + "</p>";
    }
    return '<div class="fp-box"><h3>' + t("color") + '</h3><div class="fp-col">' + sw + "</div>" + tabs + '<div class="fp-mbody">' + body + "</div></div>";
  }
  function updateSide() {
    if (!V) return;
    var side = V.root.querySelector("#fp-side"), sc = V.root.querySelector("#fp-sc"), ready = F && V.layer;
    if (!side || !sc) return;
    side.dataset.tab = S.tab;
    V.root.querySelector("#fp-tabs").innerHTML = [["paint", "tabPaint"], ["auto", "tabAuto"], ["export", "tabExport"]].map(function (q) {
      var dot = q[0] === "auto" && (V.qp || V.mp) ? '<i class="fp-dot"></i>' : "";
      return '<button type="button" role="tab" data-tab="' + q[0] + '" aria-selected="' + (S.tab === q[0]) + '">' + t(q[1]) + dot + "</button>"; }).join("");
    var html2 = "";
    if (S.tab === "paint") {
      var tools = '<div class="fp-box"><h3>' + t("tool") + '</h3><div class="fp-tools">' + Object.keys(TOOLS).map(function (k) {
        return '<button type="button" data-tool="' + k + '" aria-pressed="' + (S.tool === k) + '" title="' + t(k) + " (" + TOOLS[k].key.toUpperCase() + ')">' + ICONS[k] + t(k === "crayon" ? "crayonS" : k === "hair" ? "hairS" : k) + "</button>";
      }).join("") + '</div><div id="fp-sl" style="display:flex;flex-direction:column;gap:12px">' + sliders() + "</div></div>";
      html2 = colorBox(ready) + tools;
    } else if (S.tab === "auto") {
      html2 = '<div class="fp-box"><h3>' + t("autoH") + '</h3><div class="fp-auto">' +
        '<button type="button" class="fp-abtn" data-fp="qp" aria-pressed="' + !!V.qp + '"' + (ready ? "" : " disabled") + '><b>' + t("qpH") + '<kbd>Q</kbd></b><span>' + t("qpNote") + "</span></button>" +
        '<button type="button" class="fp-abtn" data-fp="mp" aria-pressed="' + !!V.mp + '"' + (ready ? "" : " disabled") + '><b>' + t("mpH") + '<kbd>M</kbd></b><span>' + t("mpNote") + "</span></button></div></div>" +
        '<details class="fp-box fp-slbox"' + (V.slOpen ? " open" : "") + '><summary>' + t("slotsH") + "</summary>" + slotsHTML() + '<p class="fp-desc">' + t("mpSlotsNote") + "</p></details>";
    } else if (F && F.photo) {
      html2 = '<div class="fp-box"><h3>' + t("photoH") + '</h3><div class="fp-seg"><button type="button" data-mode="video" aria-pressed="' + (S.mode === "video") + '">' + t("withVid").replace("Video", t("photo")) + '</button><button type="button" data-mode="paint" aria-pressed="' + (S.mode === "paint") + '">' + t("onlyPaint") + "</button></div>" +
        '<p class="fp-desc">' + fmt(t("photoInfo"), { w: F.vw < F.ow ? F.ow : F.vw || 0, h: F.vw < F.ow ? F.oh : F.vh || 0 }) + '</p><button type="button" class="fp-save" data-fp="frame"' + (ready && !busy ? "" : " disabled") + ">" + t("photoSave") + "</button></div>";
    } else {
      var io0 = ioRange(), ioTxt = F && (F.inF != null || F.outF != null) ? fmt(t("ioInfo"), { a: io0.a + 1, b: io0.b + 1, n: io0.b - io0.a + 1 }) : t("ioAll");
      var locked = !!(F && painted()) || busy, ow = F ? F.ow : 1920, oh = F ? F.oh : 1080, vw0 = F && F.vw ? F.vw : 1920, vh0 = F && F.vh ? F.vh : 1080;
      html2 = '<div class="fp-box"><h3>' + t("exportH") + '</h3><div class="fp-seg"><button type="button" data-mode="video" aria-pressed="' + (S.mode === "video") + '">' + t("withVid") + '</button><button type="button" data-mode="paint" aria-pressed="' + (S.mode === "paint") + '">' + t("onlyPaint") + "</button></div>" +
        '<div class="fp-row"><label for="fp-br">' + t("bitrate") + '<span id="fp-br-v">' + S.mbit + ' Mbit/s</span></label><input type="range" id="fp-br" min="2" max="40" step="1" value="' + S.mbit + '"></div>' +
        '<label class="fp-chk"><input type="checkbox" data-opt="audio"' + (S.audio ? " checked" : "") + "> " + t("audio") + "</label>" +
        '<p class="fp-desc" id="fp-info">' + fmt(t("exportInfo"), { w: ow, h: oh, f: RATES[S.fpsI], br: S.mbit }) + "</p>" + (F ? '<p class="fp-iot">' + ioTxt + "</p>" : "") +
        (busy ? '<button type="button" class="fp-save" data-fp="cancel">' + t("cancel") + "</button>" : '<button type="button" class="fp-save" data-fp="export"' + (ready ? "" : " disabled") + ">" + t("save") + "</button>") + "</div>" +
        '<div class="fp-box"><h3>' + t("frameH") + '</h3><p class="fp-desc">' + fmt(t("frameInfo"), { w: vw0, h: vh0 }) + '</p><button type="button" class="fp-qpbtn" data-fp="frame"' + (ready && !busy ? "" : " disabled") + ">" + t("frameSave") + "</button></div>" +
        '<div class="fp-box"><h3>' + t("fps") + '</h3><div class="fp-row"><label for="fp-fps">' + t("fps") + '<span id="fp-fps-v">' + RATES[S.fpsI] + ' fps</span></label>' +
        '<input type="range" id="fp-fps" min="0" max="2" step="1" value="' + S.fpsI + '"' + (locked ? " disabled" : "") + '><div class="fp-ticks"><span>5</span><span>15</span><span>30</span></div></div>' +
        '<p class="fp-desc">' + (F && F.vw ? fmt(t("fpsInfo"), { n: F.n.toLocaleString(lang === "de" ? "de-DE" : "en-GB"), f: F.fps }) + ". " : "") + (locked ? t("fpsLock") : "") + "</p></div>" + perfHTML();
    }
    sc.innerHTML = html2;
    if (S.tab === "paint" && S.cmode === "mix") hslTracks();
    if (V.pendingFile) noteSure();
  }
  function sideState() {   // Seitenleiste auf- oder zuklappen, Zeichenfläche passt sich an
    var w = V.root.querySelector(".fp-wrap"); if (!w) return;
    w.classList.toggle("fp-closed", !S.sideOpen);
    var b = V.root.querySelector(".fp-stog"); if (b) b.setAttribute("aria-expanded", String(S.sideOpen));
    layout(); setTimeout(layout, 280);
  }
  function openAuto() { if (S.tab !== "auto" || !S.sideOpen) { S.tab = "auto"; if (!S.sideOpen) { S.sideOpen = true; sideState(); } } updateSide(); }
  // Vollbild: echtes Vollbild über die Browser-API, sonst füllt die Fläche das Fenster
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function toggleFS() {
    var w = V.root.querySelector(".fp-wrap"); if (!w) return;
    if (w.classList.contains("fp-fs")) { if (fsEl()) { var ex = document.exitFullscreen || document.webkitExitFullscreen; try { var pr0 = ex.call(document); if (pr0 && pr0.catch) pr0.catch(function () {}); } catch (er) {} } w.classList.remove("fp-fs"); fsDone(); return; }
    w.classList.add("fp-fs");
    var rq = w.requestFullscreen || w.webkitRequestFullscreen;
    if (rq) { try { var pr = rq.call(w); if (pr && pr.catch) pr.catch(function () {}); } catch (er2) {} }
    fsDone();
  }
  function fsDone() {
    var w = V.root.querySelector(".fp-wrap"), on = w && w.classList.contains("fp-fs"), b = V.root.querySelector("#fp-fsb");
    if (b) { b.title = t(on ? "fsOff" : "fs") + " (F)"; b.setAttribute("aria-label", t(on ? "fsOff" : "fs")); b.setAttribute("aria-pressed", String(!!on)); }
    document.documentElement.classList.toggle("fp-noscroll", !!on);
    layout(); setTimeout(layout, 120); setTimeout(layout, 400);
  }
  function onFsChange() { if (!V) return; var w = V.root.querySelector(".fp-wrap"); if (w) w.classList.toggle("fp-fs", !!fsEl()); fsDone(); }
  function updateBar(light) {
    if (!V || !F) return;
    var fr = V.root.querySelector("#fp-fr"); if (!fr) return;
    fr.textContent = F.photo ? t("photo") : fmt(t("frame"), { i: F.idx + 1, n: F.n });
    var ioc = V.root.querySelector("#fp-ioc"); if (ioc) ioc.hidden = F.inF == null && F.outF == null;
    var pos = V.root.querySelector("#fp-pos"); pos.max = F.n - 1; pos.value = F.idx;
    V.root.querySelector("#fp-time").textContent = tc(F.idx / F.fps) + " / " + tc(F.dur);
    if (light) return;
    var pb = V.root.querySelector("#fp-play"); pb.textContent = V.playing ? "❚❚ " + t("pause") : "▶ " + t("play"); pb.classList.toggle("on", !!V.playing);
    V.root.querySelector('[data-fp="prev"]').disabled = F.idx === 0 || V.playing;
    V.root.querySelector('[data-fp="next"]').disabled = F.idx >= F.n - 1 || V.playing;
    V.root.querySelector("#fp-copy").disabled = F.idx === 0 || V.playing || !F.paints[F.idx - 1];
    V.root.querySelector("#fp-undo").disabled = !V.undo.length; V.root.querySelector("#fp-redo").disabled = !V.redo.length;
    var ld = V.root.querySelector("#fp-load"); if (ld) ld.hidden = !V.loading;
    drawStrip();
    var fl = V.root.querySelector("#fp-fps");
    if (fl && !fl.disabled && painted()) updateSide();
  }
  function tc(s) { s = Math.max(0, s || 0); var m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1).replace(".", lang === "de" ? "," : "."); }
  function note(s) { if (!V) return; V.lastNote = s; var n = V.root.querySelector("#fp-note") || V.root.querySelector("#fp-dn"); if (n) n.textContent = s; }
  function noteSure() {
    var n = V.root.querySelector("#fp-note"); if (!n) return;
    n.innerHTML = '<span class="fp-sure">' + t("sure") + ' <button type="button" class="navbtn" data-fp="sureYes">' + t("sureYes") + '</button><button type="button" class="navbtn" data-fp="sureNo">' + t("sureNo") + "</button></span>";
  }

  // ---------- Eingabe ----------
  function onDown(e) {
    if (V && V.batch) return;
    if (!F || !V.layer || e.target !== V.cv || V.playing) return;
    if (e.button !== undefined && e.button > 0) return;
    e.preventDefault();
    var p = toFrame(e);
    if (V.mp && (V.mp.result || V.mp.busy)) { mpApply(); return; }
    if (V.qp && !V.qp.applied) { if (V.qp.stage === "pick") qpFix(p); else qpApply(); return; }
    if (V.picking) { takeColor(sample(p)); setPick(false); return; }
    if (V.loading) return;
    pushUndo();
    try { V.cv.setPointerCapture(e.pointerId); } catch (er) {}
    V.down = true; V.pid = e.pointerId; V.pen = e.pointerType === "pen"; if (!V.pen) p.p = 0.5;
    V.sm = p; V.raw = p; V.rest = 0; V.first = true; V.hover = p;
    V.sx.clearRect(0, 0, F.ow, F.oh); V.bb = null; V.nbb = null; V.neoNew = true;
    segment(p, p); need();
  }
  function onMove(e) {
    if (!F || !V || !V.layer) return;
    if (V.down && e.pointerId === V.pid) {
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!evs.length) evs = [e];
      evs.forEach(function (ce) { var p = toFrame(ce); if (!V.pen) p.p = 0.5; V.raw = p; smoothStep(p); });
      V.hover = V.raw; need(); return;
    }
    if (e.target === V.cv) {
      V.hover = toFrame(e); need();
      if (V.qp && V.qp.stage === "pick") { var hv = labAt(qpGrids().s, V.hover), o = V.qp.hover; if (!o || Math.abs(o[0] - hv[0]) + Math.abs(o[1] - hv[1]) + Math.abs(o[2] - hv[2]) > 0.8) { V.qp.hover = hv; V.qp.dirty = true; } }
    }
    else if (V.hover) { V.hover = null; need(); }
  }
  function onUp(e) {
    if (!V || !V.down || e.pointerId !== V.pid) return;
    // Am Ende holt der geglättete Strich weich zur Loslass-Stelle auf
    if (V.raw && S.tool !== "spray") for (var g = 0; g < 40 && Math.hypot(V.raw.x - V.sm.x, V.raw.y - V.sm.y) > 1; g++) smoothStep(V.raw);
    V.down = false; commitStroke(); need(); updateBar();
  }
  function onLeave() { if (V && !V.down) { V.hover = null; need(); } }
  function setTool(k) { if (!TOOLS[k]) return; if (k !== "eraser") V.lastPaintTool = k; S.tool = k; updateSide(); need(); }
  function onKey(e) {
    if (!V || !F || !V.layer) return;
    if (V.batch) { if (e.key === "Escape") V.batch.stop = true; e.preventDefault(); return; }
    var tg = e.target, tag = tg && tg.tagName;
    if (tag === "INPUT" && tg.type !== "range" && tg.type !== "checkbox" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.ctrlKey || e.metaKey) {
      var k0 = e.key.toLowerCase();
      if (k0 === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k0 === "y") { e.preventDefault(); redo(); }
      return;
    }
    if (e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === "d") { e.preventDefault(); if (!V.peek) { V.peek = true; need(); } return; }
    if (k === "f") { e.preventDefault(); toggleFS(); return; }
    if ((k === "i" || k === "o") && !V.playing) { e.preventDefault(); ioSet(k === "i" ? "in" : "out"); return; }
    if (k === "m") { e.preventDefault(); if (V.mp) endMP(); else startMP(); return; }
    if (V.mp && k === "escape") { endMP(); return; }
    if (V.mp && k === "enter" && V.mp.result) { e.preventDefault(); mpApply(); return; }
    if (k === "q") { e.preventDefault(); if (V.qp) endQP(); else startQP(); return; }
    if (k === "escape" && V.qp) { endQP(); return; }
    if (k === "enter" && V.qp && qpCanRender()) { e.preventDefault(); qpApply(); return; }
    if (V.qp && V.qp.stage === "pick") return;
    if (k === "c") { e.preventDefault(); setPick(!V.picking); return; }
    if (k === "escape" && V.picking) { setPick(false); return; }
    if (k === "escape") { var fw = V.root.querySelector(".fp-wrap"); if (fw && fw.classList.contains("fp-fs") && !fsEl()) { toggleFS(); return; } }
    for (var id in TOOLS) if (TOOLS[id].key === k) { e.preventDefault(); setTool(id); return; }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (tag === "INPUT" && tg.type === "range") return; e.preventDefault(); if (!V.playing && !V.down) goFrame(F.idx + (e.key === "ArrowLeft" ? -1 : 1)); return; }
    if (e.key === " ") { if (tag === "BUTTON") return; e.preventDefault(); if (V.playing) stopPlay(); else startPlay(); return; }
    if (e.key === "[" || e.key === "]") {
      var st = set(); st.size = clamp(st.size + (e.key === "]" ? 1 : -1) * Math.max(1, Math.round(st.size * 0.12)), 1, S.tool === "pen" ? 60 : 200);
      var sl = V.root.querySelector("#fp-s-size"); if (sl) { sl.value = st.size; V.root.querySelector("#fp-s-size-v").textContent = st.size + "px"; }
      need();
    }
  }
  // Quickpaint-Fenster am Kopf verschieben
  var qpDrag = null;
  function onQPDown(e) {
    return;   // seit v0.71 sitzt das Fenster fest in der Seitenleiste
    var hd = e.target.closest && e.target.closest(".fp-qph"); if (!hd) return;
    var pn = hd.parentNode, desk = V.root.querySelector("#fp-desk"), pr = pn.getBoundingClientRect(), dr = desk.getBoundingClientRect();
    qpDrag = { id: e.pointerId, ox: e.clientX - pr.left, oy: e.clientY - pr.top, pn: pn, dr: dr };
    e.preventDefault(); e.stopPropagation();
  }
  function onQPMove(e) {
    if (!qpDrag || e.pointerId !== qpDrag.id) return;
    var d = qpDrag, pn = d.pn, dr = V.root.querySelector("#fp-desk").getBoundingClientRect();
    var l = clamp(e.clientX - d.ox - dr.left, 0, dr.width - pn.offsetWidth), tp = clamp(e.clientY - d.oy - dr.top, 0, dr.height - Math.min(pn.offsetHeight, dr.height));
    pn.style.left = l + "px"; pn.style.top = tp + "px"; pn.style.right = "auto"; V.qpPos = { l: l, t: tp };
  }
  function onQPUp(e) { if (qpDrag && e.pointerId === qpDrag.id) qpDrag = null; }
  function onKeyUp(e) { if (V && (e.key === "d" || e.key === "D") && V.peek) { V.peek = false; need(); } }
  function onBlurWin() { if (V && V.peek) { V.peek = false; need(); } }
  function onWheel(e) {
    if (!V || !V.qp || e.target !== V.cv) return;
    e.preventDefault();
    S.qp.hard = clamp(S.qp.hard + (e.deltaY < 0 ? 2 : -2), 0, 100);
    var sl = V.root.querySelector("#fp-q-hard"); if (sl) { sl.value = S.qp.hard; V.root.querySelector("#fp-q-hard-v").textContent = S.qp.hard + " %"; }
    if (V.qp.stage === "tune") { qpMask(); qpGenSoon(); } else V.qp.dirty = true;
  }
  function onClick(e) {
    var sm = e.target.closest && e.target.closest(".fp-slbox > summary"); if (sm) { V.slOpen = !sm.parentNode.open; return; }
    var b = e.target.closest("[data-lay],[data-fp],[data-tool],[data-mode],[data-col],[data-slot-load],[data-slot-save],[data-qtype],[data-mtype],[data-qflow],[data-mflow],[data-qguide],[data-mguide],[data-tab],[data-cm],[data-neon]"); if (!b) return;
    if (b.dataset.tab && b.getAttribute("role") === "tab" && b.closest(".fp-tabs")) { S.tab = b.dataset.tab; if (!S.sideOpen) { S.sideOpen = true; sideState(); } updateSide(); return; }
    if (b.dataset.cm) { S.cmode = b.dataset.cm; if (S.cmode === "mix") S.hsl = hexHsl(S.color); updateSide(); return; }
    if (b.dataset.neon) { S.neon = b.dataset.neon; if (S.tool === "eraser") S.tool = V.lastPaintTool || "brush"; updateSide(); need(); return; }
    if (b.dataset.lay) { if (!V.batch) layEdit(+b.dataset.lay); return; }
    if (b.dataset.fp === "side") { S.sideOpen = !S.sideOpen; sideState(); return; }
    if (b.dataset.fp === "fs") { toggleFS(); return; }
    if (V.batch) { if (b.dataset.fp === "batchStop") V.batch.stop = true; return; }
    if (b.dataset.qtype && !V.batch) { S.qp.type = b.dataset.qtype; if (V.qp) { V.qp.done = {}; qpSync(); qpPanel(); qpGenSoon(0); } return; }
    if (b.dataset.qguide && !V.batch) { S.qp.guide = b.dataset.qguide; if (V.qp) { V.qp.done = {}; qpSync(); qpPanel(); qpGenSoon(0); } return; }
    if (b.dataset.mguide && !V.batch) { S.mp.guide = b.dataset.mguide; if (V.mp) { V.mp.done = {}; mpTok++; V.mp.busy = true; V.mp.applied = false; V.mp.result = null; V.mp.gen = performance.now(); mpPanel(true); } return; }
    if (b.dataset.qflow && !V.batch) { S.qp.flow = b.dataset.qflow; calmReset(); if (V.qp) { V.qp.done = {}; qpSync(); qpPanel(); qpGenSoon(0); } return; }
    if (b.dataset.mflow && !V.batch) { S.mp.flow = b.dataset.mflow; calmReset(); if (V.mp) { V.mp.done = {}; mpTok++; V.mp.busy = true; V.mp.applied = false; V.mp.result = null; V.mp.gen = performance.now(); mpPanel(true); } return; }
    if (b.dataset.mtype && !V.batch) { S.mp.type = b.dataset.mtype; if (V.mp) { V.mp.done = {}; mpTok++; V.mp.busy = true; V.mp.applied = false; V.mp.result = null; V.mp.gen = performance.now(); mpPanel(true); } return; }
    if (b.dataset.slotLoad !== undefined) { if (F && V.layer) slotLoad(+b.dataset.slotLoad); return; }
    if (b.dataset.slotSave !== undefined) { slotSave(+b.dataset.slotSave); return; }
    if (b.dataset.tool) { setTool(b.dataset.tool); return; }
    if (b.dataset.mode) { S.mode = b.dataset.mode; updateSide(); return; }
    if (b.dataset.col) { takeColor(b.dataset.col); return; }
    var a = b.dataset.fp;
    if (a === "file") { if (busy) return; storeCurrent(); if (F && painted() && !V.pendingFile) { V.pendingFile = "pick"; noteSure(); return; } V.root.querySelector("#fp-file").click(); return; }
    if (a === "sureYes") { var pf = V.pendingFile; V.pendingFile = null; if (pf === "pick") V.root.querySelector("#fp-file").click(); else if (pf) loadFile(pf); return; }
    if (a === "sureNo") { V.pendingFile = null; note(""); return; }
    if (!F || !V.layer) return;
    if (a === "prev") goFrame(F.idx - 1);
    else if (a === "next") goFrame(F.idx + 1);
    else if (a === "play") { if (V.playing) stopPlay(); else startPlay(); }
    else if (a === "copy") copyPrev();
    else if (a === "undo") undo();
    else if (a === "redo") redo();
    else if (a === "clear") clearFrame();
    else if (a === "pick") { if (V.qp) endQP(); setPick(!V.picking); }
    else if (a === "qp") { if (V.mp) endMP(); if (V.qp) endQP(); else startQP(); }
    else if (a === "qpOk") qpApply();
    else if (a === "laySave") laySave();
    else if (a === "layNew") { if (V.mp) endMP(); layNew(); }
    else if (a === "layDel") layDel();
    else if (a === "layClear") layClear();
    else if (a === "qpNo") endQP();
    else if (a === "mp") { if (V.mp) endMP(); else startMP(); }
    else if (a === "mpOk") mpApply();
    else if (a === "mpNext") mpBatch(false);
    else if (a === "mpAll") mpBatch(true);
    else if (a === "mpNo") endMP();
    else if (a === "mpSeed") { S.mp.seed = 1 + Math.floor(Math.random() * 9999); mpTok++; V.mp.pal = null; V.mp.done = {}; V.mp.applied = false; V.mp.gen = performance.now(); V.mp.busy = true; mpPanel(); }
    else if (a === "qpRepick") { if (V.qp) { V.qp.stage = "pick"; V.qp.done = {}; V.qp.key = null; V.qp.keyHex = null; V.qp.applied = false; V.qp.mask = null; V.qp.sketch = null; qpPanel(); need(); } }
    else if (a === "qpNext") qpBatch(false);
    else if (a === "qpAll") qpBatch(true);
    else if (a === "qpSeed") { if (V.qp) { V.qp.done = {}; } S.qp.seed = 1 + Math.floor(Math.random() * 9999); qpSync(); qpGenSoon(0); }
    else if (a === "ioIn") ioSet("in");
    else if (a === "ioOut") ioSet("out");
    else if (a === "ioClear") ioSet("clear");
    else if (a === "export") doExport();
    else if (a === "frame") exportFrame();
    else if (a === "cancel") cancelReq = true;
  }
  function onInput(e) {
    var el = e.target;
    if (V.batch) return;
    if (el.dataset.mp) {
      var mk = el.dataset.mp; S.mp[mk] = +el.value;
      V.root.querySelector("#fp-m-" + mk + "-v").textContent = el.value + (mk === "angle" ? "°" : mk === "width" ? "px" : mk === "layers" ? "" : " %");
      if (V.mp) { if (mk === "layers") V.mp.pal = null; V.mp.done = {}; mpTok++; V.mp.busy = true; V.mp.applied = false; V.mp.result = null; V.mp.gen = performance.now() + 350; mpPanel(); }
      return;
    }
    if (el.dataset.qp) {
      var qk = el.dataset.qp; S.qp[qk] = +el.value;
      V.root.querySelector("#fp-q-" + qk + "-v").textContent = el.value + (qk === "angle" ? "°" : qk === "width" ? "px" : " %");
      if (V.qp) qpSync();   // neue Einstellung: alle Frames gelten wieder als offen, offener Layer übernimmt sie
      if (V.qp && V.qp.applied && V.qp.stage === "tune") { V.qp.applied = false; qpPanel(); }
      if (V.qp) { if (qk === "hard") { if (V.qp.stage === "tune") qpMask(); else V.qp.dirty = true; } if (V.qp.stage === "tune") qpGenSoon(); }
      return;
    }
    if (el.dataset.hsl) {   // Farbe mischen: live malen, ohne die Leiste neu zu bauen
      var hi = "hsl".indexOf(el.dataset.hsl), h = S.hsl || (S.hsl = hexHsl(S.color)); h[hi] = +el.value;
      S.color = hslHex(h[0], h[1], h[2]); S.neon = null;
      V.root.querySelector("#fp-hsl-" + el.dataset.hsl + "-v").textContent = el.value + (hi === 0 ? "°" : " %");
      var sw = V.root.querySelector(".fp-col .fp-sw"), hx = V.root.querySelector("#fp-hex");
      if (sw) { sw.classList.remove("fp-neon"); sw.style.background = S.color; } if (hx) hx.textContent = S.color;
      if (V.qp && V.qp.stage === "tune") { qpSync(); qpGenSoon(250); }
      hslTracks(); if (S.tool === "eraser") { S.tool = V.lastPaintTool || "brush"; updateSide(); } need(); return;
    }
    if (el.id === "fp-glow") { S.glow = +el.value; V.root.querySelector("#fp-glow-v").textContent = S.glow + " %"; need(); return; }
    if (el.dataset.set) {
      var k = el.dataset.set, r = RANGES[k]; set()[k] = +el.value;
      V.root.querySelector("#fp-s-" + k + "-v").textContent = el.value + r[2]; need(); return;
    }
    if (el.id === "fp-br") { S.mbit = +el.value; V.root.querySelector("#fp-br-v").textContent = S.mbit + " Mbit/s"; V.root.querySelector("#fp-info").textContent = fmt(t("exportInfo"), { w: F ? F.ow : 1920, h: F ? F.oh : 1080, f: RATES[S.fpsI], br: S.mbit }); return; }
    if (el.id === "fp-fps") {
      if (F && painted()) { el.value = S.fpsI; return; }
      S.fpsI = +el.value; V.root.querySelector("#fp-fps-v").textContent = RATES[S.fpsI] + " fps";
      if (F && V.layer) { var tm = F.idx / F.fps; F.fps = RATES[S.fpsI]; F.n = Math.max(1, Math.floor(F.dur * F.fps)); V.dirty = false; F.idx = clamp(Math.floor(tm * F.fps), 0, F.n - 1); goFrame(F.idx); }
      return;
    }
    if (el.id === "fp-pos" && F && V.layer && !V.playing) goFrame(+el.value);
  }
  function onChange(e) {
    var el = e.target;
    if (el.id === "fp-file" && el.files[0]) { loadFile(el.files[0]); el.value = ""; return; }
    if (el.id === "fp-fps") { updateSide(); return; }
    if (el.dataset.hsl) { S.recent = [S.color].concat(S.recent.filter(function (q) { return q !== S.color; })).slice(0, 10); var rc = V.root.querySelector(".fp-mbody"); if (rc) updateSide(); return; }
    if (el.dataset.opt) {
      S[el.dataset.opt] = el.checked;
      if (el.dataset.opt === "turbo") { if (!el.checked) poolKill(); updateSide(); }
      if (el.dataset.opt === "onion") reloadOnion(); else need();
      el.blur();
    }
  }
  function onDragOver(e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") < 0) return; e.preventDefault(); V.root.querySelector("#fp-desk").classList.add("over"); }
  function onDragLeave(e) { if (e.target.id === "fp-desk") V.root.querySelector("#fp-desk").classList.remove("over"); }
  function onDrop(e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); V.root.querySelector("#fp-desk").classList.remove("over"); if (!busy) askLoad(e.dataTransfer.files[0]); }
  var rsT = 0;
  function onResize() { clearTimeout(rsT); rsT = setTimeout(layout, 120); }

  function injectCSS() { var o = document.getElementById("fp-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "fp-css"; s.textContent = CSS; document.head.appendChild(s); }
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    injectCSS();
    document.body.classList.add("fp-theme");
    el.innerHTML = html();
    V = { root: el, undo: [], redo: [], need: true };
    el.addEventListener("pointerdown", onDown); window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    el.addEventListener("pointerleave", onLeave, true);
    el.addEventListener("input", onInput); el.addEventListener("change", onChange); el.addEventListener("click", onClick);
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKeyUp); window.addEventListener("blur", onBlurWin); window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onFsChange); document.addEventListener("webkitfullscreenchange", onFsChange);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onQPDown, true); window.addEventListener("pointermove", onQPMove); window.addEventListener("pointerup", onQPUp);
    var desk = el.querySelector("#fp-desk");
    desk.addEventListener("dragover", onDragOver); desk.addEventListener("dragleave", onDragLeave); desk.addEventListener("drop", onDrop);
    buildUI();
    raf = requestAnimationFrame(loop);
  }
  // Beim erneuten Öffnen (z. B. Sprachwechsel) bleibt die Bemalung erhalten, das Video wird neu geladen
  function unmount() {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    document.body.classList.remove("fp-theme"); document.documentElement.classList.remove("fp-noscroll");
    document.removeEventListener("fullscreenchange", onFsChange); document.removeEventListener("webkitfullscreenchange", onFsChange);
    if (fsEl()) { try { var ex = document.exitFullscreen || document.webkitExitFullscreen; var pr = ex.call(document); if (pr && pr.catch) pr.catch(function () {}); } catch (er) {} }
    if (!V) return;
    cancelReq = true;
    storeCurrent(); dropReader(); poolKill();
    if (V.vid) { V.vid.pause(); }
    window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlurWin); window.removeEventListener("resize", onResize);
    V.root.removeEventListener("wheel", onWheel); V.root.removeEventListener("pointerdown", onQPDown, true);
    window.removeEventListener("pointermove", onQPMove); window.removeEventListener("pointerup", onQPUp); qpDrag = null;
    V.root.removeEventListener("pointerdown", onDown); V.root.removeEventListener("pointerleave", onLeave, true);
    V.root.removeEventListener("input", onInput); V.root.removeEventListener("change", onChange); V.root.removeEventListener("click", onClick);
    V = null;
  }

  if (WK) workerMain();
  else window.FramePainter = { mount: mount, unmount: unmount, _debug: function () { return { F: F, V: V, S: S, goFrame: goFrame, exportMP4: doExport, pool: poolGet, reader: getReader, perf: PF }; } };
})();
