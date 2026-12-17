/* EZ Crop 0.52 – Videos im Browser auf 9:16, 4:5 oder 1:1 zuschneiden, Crop-Fahrt live per Maus aufnehmen. Für Color Space.
   Einbindung: ezcrop.js per script-Tag laden, dann EzCrop.mount(element, "de" | "en") und EzCrop.unmount().
   Für den Export wird mp4-muxer.js (MIT) aus demselben Ordner nachgeladen. Videos verlassen nie das Gerät.
   Seit v0.52: schnellere KI (esrgan.js v2: float16, neuer Rechenkern, mehrere Bilder gleichzeitig, KI-Bild geht direkt als VideoFrame zum Encoder;
   beim KI-Export wird der Hardware-Encoder der Grafikkarte zuerst versucht).
   Seit v0.5: Look wie WeFX (eigenes Farbschema über body.ez-theme) und optionale KI-Aufwertung im Export (Real-ESRGAN über esrgan.js, WebGPU). */
(function () {
  "use strict";

  var VERSION = "0.52", FPS = 30, BITRATE = 40000000;   // hohe Bitrate: Export ist Zwischenmaterial fürs Schnittprogramm
  // TikTok-Variante: fertige Datei zum direkten Hochladen. Mäßige, gleichmäßige Bitrate, damit TikTok möglichst schonend neu kodiert
  var TT_BR30 = 12000000, TT_BR60 = 15000000, TT_HFR = 47;   // ab 47 Bilder/s in der Quelle (50, 59,94, 60) wird mit 60 exportiert
  // Formate: Seitenverhältnis und Full-HD-Ausgabe (Breite immer 1080)
  var FORMATS = { "9:16": { aw: 9, ah: 16, w: 1080, h: 1920 }, "4:5": { aw: 4, ah: 5, w: 1080, h: 1350 }, "1:1": { aw: 1, ah: 1, w: 1080, h: 1080 } };
  var FORMAT_ORDER = ["9:16", "4:5", "1:1"];
  function F() { return FORMATS[(E && E.ar) || "9:16"]; }
  var lang = "de";

  function L2(de, en) { return { de: de, en: en }; }
  var TX = {
    title: L2("EZ Crop", "EZ Crop"),
    intro: L2("Video laden, Format wählen (9:16, 4:5 oder 1:1), abspielen und den Rahmen live mit der Maus führen. EZ Crop merkt sich die Fahrt als Keyframes und rechnet nur diesen Ausschnitt als Full-HD-MP4 für TikTok, Instagram und Co. heraus. Das Video verlässt dein Gerät nicht.",
              "Load a video, pick a format (9:16, 4:5 or 1:1), play it and steer the frame live with your mouse. EZ Crop remembers the move as keyframes and renders only that section as a Full HD MP4 for TikTok, Instagram and similar. The video never leaves your device."),
    formatH: L2("Format", "Format"), f916: L2("9:16 · Reels, TikTok", "9:16 · Reels, TikTok"), f45: L2("4:5 · Feed", "4:5 · feed"), f11: L2("1:1 · Quadrat", "1:1 · square"),
    drop: L2("Video hierher ziehen", "Drop a video here"), or: L2("oder", "or"), pick: L2("Video auswählen", "Choose video"),
    dropNote: L2("MP4, MOV oder WebM · bleibt auf deinem Gerät", "MP4, MOV or WebM · stays on your device"),
    other: L2("Anderes Video", "Other video"), play: L2("Abspielen", "Play"), pause: L2("Pause", "Pause"),
    hint: L2("Während das Video läuft: Rahmen mit gedrückter Maus führen, das wird aufgezeichnet. Im Pausenmodus setzt Ziehen einen einzelnen Keyframe.",
             "While the video plays: hold the mouse and steer the frame, this gets recorded. When paused, dragging sets a single keyframe."),
    preview: L2("Vorschau {ar}", "Preview {ar}"), scale: L2("Größe des Rahmens", "Frame size"), smooth: L2("Glättung", "Smoothing"),
    keys: L2("{n} Keyframes", "{n} keyframes"), noKeys: L2("Noch keine Keyframes: der Rahmen steht still.", "No keyframes yet: the frame stays still."),
    clear: L2("Keyframes löschen", "Clear keyframes"), sure: L2("Wirklich alle löschen?", "Really clear all?"),
    rec: L2("Aufnahme", "Recording"),
    inB: L2("[ Start", "[ In"), outB: L2("Ende ]", "Out ]"), rngX: L2("Bereich aufheben", "Clear range"),
    inT: L2("Startpunkt auf die aktuelle Stelle setzen (Taste I)", "Set the start point to the current position (key I)"), outT: L2("Endpunkt auf die aktuelle Stelle setzen (Taste O)", "Set the end point to the current position (key O)"),
    rngAll: L2("Exportiert wird das ganze Video ({d}). Mit [ Start und Ende ] (Tasten I und O) grenzt du den Bereich ein.", "The whole video gets exported ({d}). Use [ In and Out ] (keys I and O) to narrow the range."),
    rngOn: L2("Exportiert wird nur {a} bis {b} ({d}).", "Only {a} to {b} gets exported ({d})."),
    exportH: L2("Export", "Export"), exportInfo: L2("MP4 · {w} × {h} · 30 Bilder/s · H.264, variable Bitrate um {br} Mbit/s · mit Ton. Hohe Bitrate als Zwischenmaterial fürs Schnittprogramm.", "MP4 · {w} × {h} · 30 fps · H.264, variable bitrate around {br} Mbps · with audio. High bitrate as intermediate footage for your editing tool."),
    modeHD: L2("Full HD · Schnitt", "Full HD · editing"), modeTT: L2("TikTok · Full HD", "TikTok · Full HD"), modeLow: L2("Low Quality · nativ", "Low quality · native"),
    ttInfo: L2("MP4 · {w} × {h} · {fps} Bilder/s · H.264 mit gleichmäßigen {br} Mbit/s · Ton AAC. Fertig zum direkten Hochladen: TikTok kodiert jedes Video neu, aber eine Datei in genau diesem Rahmen wird am schonendsten behandelt.",
                "MP4 · {w} × {h} · {fps} fps · H.264 at a steady {br} Mbps · AAC audio. Ready to upload directly: TikTok re-encodes every video, but a file in exactly this range is treated most gently."),
    ttSrc: L2("Quelle: {fps} Bilder/s, deshalb Export mit {out}.", "Source: {fps} fps, so the export uses {out}."),
    ttSrc50: L2("Quelle: 50 Bilder/s, Export mit 60 (jedes sechste Bild doppelt, kaum sichtbar).", "Source: 50 fps, exported at 60 (every sixth frame doubled, barely visible)."),
    ttUnknown: L2("Bildrate der Quelle noch unbekannt: einmal kurz abspielen, dann erkennt EZ Crop 50/60 Bilder/s. Bis dahin Export mit 30.", "Source frame rate not known yet: play it briefly and EZ Crop detects 50/60 fps. Until then the export uses 30."),
    lowInfo: L2("Für Material, das schon mit wenig Bitrate kam: Der Ausschnitt wird in seiner echten Pixelgröße gerendert, ohne Hochskalieren, und die Bitrate richtet sich nach der Quelle (hier etwa {src} Mbit/s). Maßgeblich ist der größte Rahmen der Fahrt.",
                "For footage that already came with a low bitrate: the section is rendered at its real pixel size, without upscaling, and the bitrate follows the source (about {src} Mbps here). The largest frame of the move sets the size."),
    aiOn: L2("Mit KI verbessern (Real-ESRGAN)", "Enhance with AI (Real-ESRGAN)"),
    aiD: L2("Ein neuronales Netz rechnet jedes Bild des Ausschnitts neu: Kompressionsblöcke und Rauschen verschwinden, Kanten und Strukturen werden glaubwürdig nachgezeichnet. Gut für schlechtes oder klein aufgelöstes Material, das du hochskalierst. Läuft auf deiner Grafikkarte (WebGPU) und ist deutlich langsamer als der normale Export. Format, Bitrate und Bildrate bleiben wie im gewählten Modus, beim TikTok-Modus also eine fertige TikTok-Datei.",
             "A neural network redraws every frame of the section: compression blocks and noise disappear, edges and textures are redrawn believably. Good for bad or low-resolution footage that you scale up. Runs on your graphics card (WebGPU) and is much slower than the normal export. Format, bitrate and frame rate stay as in the chosen mode, so the TikTok mode still gives a finished TikTok file."),
    aiDen: L2("Entrauschen", "Denoise"), aiQ: L2("Qualität", "Quality"), aiQ1: L2("Schnell", "Fast"), aiQ2: L2("Hoch · 4× langsamer", "High · 4× slower"),
    aiNo: L2("Dieser Browser bietet kein WebGPU, die KI-Aufwertung geht hier nicht (aktuelles Chrome oder Edge nehmen).", "This browser offers no WebGPU, AI enhancement is not possible here (use a current Chrome or Edge)."),
    aiLoad: L2("KI wird geladen …", "Loading AI …"), aiFail: L2("KI-Aufwertung nicht möglich, ohne KI exportiert:", "AI enhancement not possible, exported without AI:"),
    aiWork: L2("KI · ", "AI · "),
    aiStat: L2("KI auf {gpu} · {prec} · Encoder: {enc}.", "AI on {gpu} · {prec} · encoder: {enc}."), encHW: L2("Grafikkarte", "graphics card"), encSW: L2("Software", "software"), encAuto: L2("vom Browser gewählt", "chosen by the browser"),
    save: L2("Als MP4 exportieren", "Export as MP4"), cancel: L2("Abbrechen", "Cancel"),
    working: L2("Bild {i} von {n} … {p} %", "Frame {i} of {n} … {p}%"), speed: L2(" · {f} Bilder/s", " · {f} fps"),
 audio: L2("Ton wird kodiert …", "Encoding audio …"),
    done: L2("Fertig: {mb} MB, im Schnitt {mbit} Mbit/s.", "Done: {mb} MB, {mbit} Mbps on average."), took: L2("Dauer {s} s ({x}× Echtzeit).", "Took {s} s ({x}× real time)."), cancelled: L2("Abgebrochen.", "Cancelled."),
    noSupport: L2("Dein Browser kann keine Videos kodieren. Bitte Chrome, Edge, Opera oder Safari in aktueller Version verwenden.", "Your browser cannot encode video. Please use a current Chrome, Edge, Opera or Safari."),
    opusNote: L2("Hinweis: Dieser Browser kann kein AAC kodieren, der Ton ist deshalb Opus. Für TikTok besser Chrome oder Edge unter Windows oder macOS nutzen.", "Note: this browser cannot encode AAC, so the audio is Opus. For TikTok, better use Chrome or Edge on Windows or macOS."),
    noAudio: L2("Ohne Ton exportiert: Die Tonspur ließ sich nicht lesen.", "Exported without audio: the audio track could not be read."),
    swRoute: L2("Der Hardware-Encoder hat Bilder verloren, deshalb wurde mit dem Software-Encoder exportiert (langsamer, aber vollständig).", "The hardware encoder lost frames, so it was exported with the software encoder (slower, but complete)."),
    silentAudio: L2("Die Tonspur ließ sich nicht lesen, der Ton ist deshalb still.", "The audio track could not be read, so the audio is silent."),
    failed: L2("Export fehlgeschlagen: {e}", "Export failed: {e}"),
    bad: L2("Diese Datei konnte nicht als Video geöffnet werden.", "This file could not be opened as a video."),
    howH: L2("So funktioniert’s", "How it works"),
    how1: L2("Spiel das Video ab und halte die Maus im Bild gedrückt: Der Rahmen im gewählten Format folgt deiner Hand, und jede Bewegung wird mit der Zeit des Videos gespeichert. Fährst du eine Stelle später noch einmal, ersetzt die neue Fahrt die alte nur dort, wo du gefahren bist. Mit dem Regler für die Größe zoomst du hinein, auch das wird beim Abspielen aufgezeichnet.",
             "Play the video and hold the mouse down in the picture: the frame in the chosen format follows your hand, and every movement is stored with the video's time. If you go over a passage again later, the new move replaces the old one only where you moved. The size slider zooms in, and that is recorded during playback too."),
    how2: L2("Glättung nimmt kleine Zitterer aus der Fahrt. Der Export rechnet Bild für Bild den Ausschnitt in Full HD heraus: 1080 × 1920 bei 9:16, 1080 × 1350 bei 4:5 und 1080 × 1080 bei 1:1, jeweils 30 Bilder pro Sekunde mit variabler Bitrate um 40 Mbit/s. Das ist bewusst hoch, weil das Video danach im Schnittprogramm meist noch einmal gerendert wird und dabei möglichst wenig Qualität verlieren soll. Der Ton wird übernommen. Das Format kannst du jederzeit wechseln, die Fahrt bleibt erhalten. Mit [ Start und Ende ] (Tasten I und O) setzt du Start- und Endpunkt an der aktuellen Stelle, dann wird nur der Bereich dazwischen exportiert.",
             "Smoothing takes small jitters out of the move. The export renders the section frame by frame in Full HD: 1080 × 1920 for 9:16, 1080 × 1350 for 4:5 and 1080 × 1080 for 1:1, each at 30 frames per second with a variable bitrate around 40 Mbps. That is deliberately high, because the video usually gets rendered once more in your editing tool and should lose as little quality as possible there. The audio is kept. You can switch the format at any time, the move is kept. With [ In and Out ] (keys I and O) you set start and end points at the current position, and only the range in between gets exported."),
    how3: L2("Der Export läuft vollständig in deinem Browser. Bei MP4 und MOV liest EZ Crop das Video am Stück und nutzt dafür, wenn der Browser es erlaubt, die Grafikkarte zum Entschlüsseln und Kodieren; der Ton wird nebenher fertig gemacht. Wie schnell das ist, hängt vom Rechner ab. Andere Formate (z. B. WebM) laufen über den langsameren Weg Bild für Bild.",
             "The export runs entirely in your browser. For MP4 and MOV, EZ Crop reads the video in one pass and, where the browser allows it, uses the graphics card for decoding and encoding; the audio is prepared alongside. How fast that is depends on your computer. Other formats (e.g. WebM) take the slower frame-by-frame route.")
  };
  function t(k) { return TX[k][lang]; }
  function fmt(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dur(s) { var v = (Math.round(s * 10) / 10).toFixed(1); return (lang === "de" ? v.replace(".", ",") : v) + " s"; }
  function tc(s) { s = Math.max(0, s || 0); var m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); }

  // ---------- Zustand ----------
  var E = null;   // { file, url, name, dur, vw, vh, keys:[{t,x,y,s}], cur:{x,y,s}, smooth }
  var V = null;

  // Rahmen in Quellpixeln aus Mitte (0–1) und Größe (Anteil der Höhe)
  function rect(c) {
    var f = F(), ch = c.s * E.vh, cw = ch * f.aw / f.ah;
    if (cw > E.vw) { cw = E.vw; ch = cw * f.ah / f.aw; }
    var x = clamp(c.x * E.vw, cw / 2, E.vw - cw / 2), y = clamp(c.y * E.vh, ch / 2, E.vh - ch / 2);
    return { x: x - cw / 2, y: y - ch / 2, w: cw, h: ch };
  }
  function interp(tm) {
    var k = E.keys;
    if (!k.length) return { x: E.cur.x, y: E.cur.y, s: E.cur.s };
    if (tm <= k[0].t) return k[0];
    if (tm >= k[k.length - 1].t) return k[k.length - 1];
    var lo = 0, hi = k.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (k[mid].t <= tm) lo = mid; else hi = mid; }
    var a = k[lo], b = k[hi], f = (tm - a.t) / ((b.t - a.t) || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, s: a.s + (b.s - a.s) * f };
  }
  function path(tm) {
    var w = E.smooth / 100 * 0.4;
    if (!E.keys.length || w <= 0) return interp(tm);
    var sx = 0, sy = 0, ss = 0, n = 0;
    for (var i = -4; i <= 4; i++) { var p = interp(tm + w * i / 4), wt = 5 - Math.abs(i); sx += p.x * wt; sy += p.y * wt; ss += p.s * wt; n += wt; }
    return { x: sx / n, y: sy / n, s: ss / n };
  }
  function setKey(tm, c) {
    var k = E.keys, i = k.findIndex(function (q) { return Math.abs(q.t - tm) < 1 / 60; });
    var nk = { t: tm, x: c.x, y: c.y, s: c.s };
    if (i >= 0) k[i] = nk; else { k.push(nk); k.sort(function (a, b) { return a.t - b.t; }); }
  }
  // Aufnahme: ersetzt nur die Keyframes zwischen dem letzten aufgenommenen Zeitpunkt und jetzt
  // Start- und Endpunkt des Exports (Sekunden). null = Anfang bzw. Ende des Videos
  function rngA() { return E.inP != null ? E.inP : 0; }
  function rngB() { return E.outP != null ? Math.min(E.outP, E.dur) : E.dur; }
  function setIn(tm) { tm = clamp(tm, 0, E.dur); if (E.outP != null && tm > E.outP - 0.1) E.outP = null; E.inP = tm < 0.05 ? null : tm; keysSig = ""; updateSide(); }
  function setOut(tm) { tm = clamp(tm, 0, E.dur); if (E.inP != null && tm < E.inP + 0.1) E.inP = null; E.outP = tm > E.dur - 0.05 ? null : tm; keysSig = ""; updateSide(); }
  function recordKey(tm, c) {
    var prev = V.recPrev;
    if (prev === null || tm < prev) { prev = tm - 1e-3; }
    E.keys = E.keys.filter(function (q) { return !(q.t > prev && q.t <= tm + 1e-4); });
    E.keys.push({ t: tm, x: c.x, y: c.y, s: c.s });
    E.keys.sort(function (a, b) { return a.t - b.t; });
    V.recPrev = tm;
  }

  // ---------- Laden ----------
  function loadFile(file) {
    if (!file || !/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name || "")) { note(t("bad")); return; }
    if (E && E.url) URL.revokeObjectURL(E.url);
    var url = URL.createObjectURL(file);
    E = { file: file, url: url, name: (file.name || "video").replace(/\.[^.]+$/, ""), dur: 0, vw: 0, vh: 0, keys: [], cur: { x: 0.5, y: 0.5, s: 1 }, smooth: 40, inP: null, outP: null, mode: (E && E.mode) || "hd", ar: (E && E.ar) || "9:16", ai: !!(E && E.ai), aiDen: E && E.aiDen != null ? E.aiDen : 0.5, aiQ: (E && E.aiQ) || 2 };
    if (V) buildUI();
  }
  // Bildrate der Quelle: aus dem MP4/MOV-Kopf (stts der Videospur), sonst beim Abspielen gemessen
  function fourcc(dv, a) { return String.fromCharCode(dv.getUint8(a), dv.getUint8(a + 1), dv.getUint8(a + 2), dv.getUint8(a + 3)); }
  function walkBoxes(dv, a, b, cb) {
    while (a + 8 <= b) {
      var sz = dv.getUint32(a), ty = fourcc(dv, a + 4), hl = 8;
      if (sz === 1) { sz = dv.getUint32(a + 8) * 4294967296 + dv.getUint32(a + 12); hl = 16; } else if (sz === 0) sz = b - a;
      if (sz < hl || a + sz > b) break;
      cb(ty, a + hl, a + sz); a += sz;
    }
  }
  async function probeFps(file) {
    try {
      var size = file.size, off = 0, moov = null;
      while (off + 8 <= size) {
        var h = new DataView(await file.slice(off, Math.min(size, off + 16)).arrayBuffer());
        var sz = h.getUint32(0), ty = fourcc(h, 4), hl = 8;
        if (sz === 1 && h.byteLength >= 16) { sz = h.getUint32(8) * 4294967296 + h.getUint32(12); hl = 16; } else if (sz === 0) sz = size - off;
        if (sz < hl) return 0;
        if (ty === "moov") { if (sz > 300e6) return 0; moov = new DataView(await file.slice(off + hl, off + sz).arrayBuffer()); break; }
        off += sz;
      }
      if (!moov) return 0;
      var best = 0;
      walkBoxes(moov, 0, moov.byteLength, function (ty, a, b) {
        if (ty !== "trak") return;
        var vid = false, ts = 0, frames = 0, ticks = 0;
        function deep(t2, a2, b2) {
          if (t2 === "mdia" || t2 === "minf" || t2 === "stbl") walkBoxes(moov, a2, b2, deep);
          else if (t2 === "hdlr") vid = vid || fourcc(moov, a2 + 8) === "vide";   // MOV hat in minf ein zweites hdlr (Daten), das nicht überschreiben
          else if (t2 === "mdhd") ts = moov.getUint8(a2) === 1 ? moov.getUint32(a2 + 20) : moov.getUint32(a2 + 12);
          else if (t2 === "stts") { var n = moov.getUint32(a2 + 4); for (var i = 0; i < n && a2 + 16 + i * 8 <= b2; i++) { var c = moov.getUint32(a2 + 8 + i * 8); frames += c; ticks += c * moov.getUint32(a2 + 12 + i * 8); } }
        }
        walkBoxes(moov, a, b, deep);
        if (vid && ts && frames > 1 && ticks) best = Math.max(best, frames / (ticks / ts));
      });
      return best > 1 && best < 1000 ? best : 0;
    } catch (e) { return 0; }
  }
  function snapFps(f) { var std = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 120]; for (var i = 0; i < std.length; i++) if (Math.abs(f - std[i]) / std[i] < 0.025) return std[i]; return f; }
  function measureFps(vid, ed) {     // Rückfall (z. B. WebM): Abstände der echten Videobilder beim Abspielen
    if (!vid.requestVideoFrameCallback) return;
    var last = -1, d = [];
    function cb(now, m) {
      if (E !== ed || V == null || V.vid !== vid || ed.fps) return;
      if (last >= 0 && m.mediaTime > last) { var x = m.mediaTime - last; if (x < 0.1) d.push(x); }
      last = m.mediaTime;
      if (d.length >= 24) { d.sort(function (a, b) { return a - b; }); ed.fps = snapFps(1 / d[d.length >> 1]); updateSide(); return; }
      vid.requestVideoFrameCallback(cb);
    }
    vid.requestVideoFrameCallback(cb);
  }
  function onMeta() {
    var vid = V.vid;
    E.dur = vid.duration || 0; E.vw = vid.videoWidth; E.vh = vid.videoHeight;
    if (!E.vw) { note(t("bad")); return; }
    var ed = E;
    /* v0.51: Ist die Tonspur länger als das Bild, meldet der Player die längere Dauer. Dann endet die Arbeitsdauer am letzten echten Videobild,
       sonst hätte der Export am Ende ein Standbild (Ton läuft weiter, Bild steht). */
    if (!ed.vEndTried) { ed.vEndTried = true; mp4Index(ed.file).then(function (ix) { var ve = ix ? videoEnd(ix) : 0; if (E === ed && ve > 0.2 && ve < ed.dur - 0.02) { ed.vEnd = ve; ed.dur = ve; if (ed.outP != null && ed.outP > ve) ed.outP = null; if (ed.inP != null && ed.inP > ve - 0.1) ed.inP = null; keysSig = ""; updateSide(); } }, function () {}); }
    if (!ed.fpsTried) { ed.fpsTried = true; probeFps(ed.file).then(function (f) { if (E === ed && f) { ed.fps = f; updateSide(); } else if (E === ed) measureFps(vid, ed); }); }
    layout(); updateSide();
  }

  // ---------- Darstellung ----------
  function layout() {
    if (!V || !E || !E.vw) return;
    var desk = V.root.querySelector("#ez-desk"), cv = V.cv;
    var aw = desk.clientWidth - 36, ah = desk.clientHeight - 36, sc = Math.min(aw / E.vw, ah / E.vh);
    var cw = Math.round(E.vw * sc), ch = Math.round(E.vh * sc), dpr = window.devicePixelRatio || 1;
    cv.style.width = cw + "px"; cv.style.height = ch + "px";
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    V.sc = cv.width / E.vw;
    var f = F(), pv = V.pv, ph = Math.min(pv.parentNode.clientWidth * f.ah / f.aw, Math.max(260, (window.innerWidth >= 1100 ? desk.clientHeight : window.innerHeight) * 0.6)), pw = Math.round(ph * f.aw / f.ah);
    ph = Math.round(pw * f.ah / f.aw);
    pv.style.width = pw + "px"; pv.style.height = ph + "px";
    pv.width = Math.round(pw * dpr); pv.height = Math.round(ph * dpr);
    var side = V.root.querySelector("#ez-side");
    if (side) side.style.maxHeight = window.innerWidth >= 1100 ? V.root.querySelector(".ez-deskbox").offsetHeight + "px" : "";
  }
  function current() {
    if (V.drag) return E.cur;
    return path(V.vid.currentTime);
  }
  var raf = 0, lastRec = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    if (!V || !E || !E.vw || V.vid.readyState < 2) return;
    var vid = V.vid, tm = vid.currentTime, playing = !vid.paused && !vid.ended;
    if (V.drag && playing && tm - lastRec >= 1 / 30) { recordKey(tm, E.cur); lastRec = tm; }
    if (!V.drag && E.keys.length) { var pc = path(tm); E.cur = { x: pc.x, y: pc.y, s: pc.s }; }
    var c = current(), r = rect(c), x = V.cv.getContext("2d"), sc = V.sc, W = V.cv.width, H = V.cv.height;
    x.drawImage(vid, 0, 0, W, H);
    x.fillStyle = "rgba(10,10,10,.6)";
    x.fillRect(0, 0, W, r.y * sc); x.fillRect(0, (r.y + r.h) * sc, W, H - (r.y + r.h) * sc);
    x.fillRect(0, r.y * sc, r.x * sc, r.h * sc); x.fillRect((r.x + r.w) * sc, r.y * sc, W - (r.x + r.w) * sc, r.h * sc);
    var dpr = window.devicePixelRatio || 1;
    x.strokeStyle = V.drag && playing ? "#F87666" : "#F1EFEA"; x.lineWidth = 2 * dpr;
    x.strokeRect(r.x * sc, r.y * sc, r.w * sc, r.h * sc);
    x.strokeStyle = "rgba(241,239,234,.35)"; x.lineWidth = 1 * dpr; x.beginPath();
    for (var i = 1; i < 3; i++) { x.moveTo((r.x + r.w * i / 3) * sc, r.y * sc); x.lineTo((r.x + r.w * i / 3) * sc, (r.y + r.h) * sc); x.moveTo(r.x * sc, (r.y + r.h * i / 3) * sc); x.lineTo((r.x + r.w) * sc, (r.y + r.h * i / 3) * sc); }
    x.stroke();
    if (V.drag && playing) { x.fillStyle = "#F87666"; x.beginPath(); x.arc(r.x * sc + 14 * dpr, r.y * sc + 14 * dpr, 6 * dpr, 0, Math.PI * 2); x.fill(); }
    var p = V.pv.getContext("2d"); p.imageSmoothingQuality = "high";
    p.drawImage(vid, r.x, r.y, r.w, r.h, 0, 0, V.pv.width, V.pv.height);
    // Zeitleiste
    var pos = V.root.querySelector("#ez-pos");
    if (!V.scrub) pos.value = E.dur ? Math.round(tm / E.dur * 1000) : 0;
    V.root.querySelector("#ez-time").textContent = tc(tm) + " / " + tc(E.dur);
    var pb = V.root.querySelector("#ez-play"); var lbl = playing ? t("pause") : t("play");
    if (pb.dataset.l !== lbl) { pb.dataset.l = lbl; pb.textContent = (playing ? "❚❚ " : "▶ ") + lbl; }
    drawKeys();
  }
  var keysSig = "";
  function drawKeys() {
    var k = E.keys, sig = k.length + ":" + (k.length ? k[0].t + k[k.length - 1].t : 0) + ":" + V.cv.width + ":" + E.inP + ":" + E.outP + ":" + E.dur;
    if (sig === keysSig) return; keysSig = sig;
    var c = V.root.querySelector("#ez-keys"), w = c.clientWidth, dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr); c.height = Math.round(10 * dpr);
    var x = c.getContext("2d"); x.clearRect(0, 0, c.width, c.height);
    if (E.dur && (E.inP != null || E.outP != null)) {   // außerhalb des Bereichs abdunkeln, Start/Ende als helle Klammern
      var ax = Math.round(rngA() / E.dur * c.width), bx = Math.round(rngB() / E.dur * c.width), lw = Math.max(2, 2 * dpr);
      x.fillStyle = "rgba(20,20,20,.55)"; x.fillRect(0, 0, ax, c.height); x.fillRect(bx, 0, c.width - bx, c.height);
      x.fillStyle = "#F1EFEA"; if (E.inP != null) x.fillRect(ax, 0, lw, c.height); if (E.outP != null) x.fillRect(bx - lw, 0, lw, c.height);
    }
    x.fillStyle = "#F87666";
    k.forEach(function (q) { var px = Math.round(q.t / (E.dur || 1) * c.width); x.fillRect(px, 0, Math.max(1, dpr), c.height); });
    var n = V.root.querySelector("#ez-kn"); if (n) n.textContent = k.length ? fmt(t("keys"), { n: k.length.toLocaleString(lang === "de" ? "de-DE" : "en-GB") }) : t("noKeys");
  }

  // ---------- Export ----------
  var busy = false, cancelReq = false;
  function loadMuxer() {
    if (window.Mp4Muxer) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = "mp4-muxer.js"; s.onload = res; s.onerror = function () { rej(new Error("mp4-muxer.js")); };
      document.head.appendChild(s);
    });
  }
  function loadEsrgan() {
    if (window.CSEsrgan) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "esrgan.js?v=" + VERSION; s.onload = res; s.onerror = function () { rej(new Error("esrgan.js")); }; document.head.appendChild(s); });
  }
  function seek(v, tm) { return new Promise(function (res) { var done = function () { v.removeEventListener("seeked", done); res(); }; v.addEventListener("seeked", done); v.currentTime = tm; }); }
  function srcBitrate() { return E.file && E.dur ? E.file.size * 8 / E.dur : BITRATE; }
  // Ausgabegröße und Bitrate für den gewählten Modus
  function spec() {
    var f = F();
    if (E.mode === "tt") { var hf = E.fps >= TT_HFR; return { w: f.w, h: f.h, br: hf ? TT_BR60 : TT_BR30, fps: hf ? 60 : 30, cbr: true }; }
    if (E.mode !== "low") return { w: f.w, h: f.h, br: BITRATE, fps: FPS };
    var a0 = rngA(), b0 = rngB(), list = E.keys.length ? E.keys.filter(function (q) { return q.t >= a0 && q.t <= b0; }).concat([path(a0), path(b0)]) : [E.cur], maxH = 0;
    list.forEach(function (c) { maxH = Math.max(maxH, rect(c).h); });
    var uw = f.aw * 2, uh = f.ah * 2;                                               // kleinste Einheit mit geraden Werten im exakten Format
    var k = clamp(Math.round(maxH / uh), Math.ceil(320 / uh), f.h / uh), w = k * uw, h = k * uh;   // höchstens Full HD
    var br = srcBitrate() * (w * h) / (E.vw * E.vh) * 3;                            // Pixelanteil der Quelle plus viel Reserve fürs zweite Rendern
    br = clamp(Math.round(br / 1e5) * 1e5, 4000000, BITRATE);
    return { w: w, h: h, br: br, fps: FPS };
  }
  function mb1(v) { var s = (v / 1e6).toFixed(1); return lang === "de" ? s.replace(".", ",") : s; }
  async function pickVideoCodec(sp, swOnly, hwFirst) {
    // Level 4.2 erlaubt die hohe Bitrate (High bis 62,5 Mbit/s), Level 4.0 als Rückfall mit gedeckelter Bitrate.
    // Seit v0.4: je Eintrag zuerst der Hardware-Encoder (Grafikkarte), dann der Software-Encoder – Qualitätsstufe geht vor Hardware.
    var list = [["avc1.64002a", 62.5e6], ["avc1.4d002a", 50e6], ["avc1.42e02a", 50e6], ["avc1.640028", 25e6], ["avc1.4d0028", 20e6], ["avc1.42e028", 20e6]];
    /* v0.52: beim KI-Export zuerst jede Kombination mit dem Hardware-Encoder probieren (auch mit variabler statt gleichmäßiger Bitrate),
       damit der Prozessor nicht zusätzlich kodieren muss, während die Grafikkarte die KI rechnet */
    if (hwFirst && !swOnly) {
      for (var i0 = 0; i0 < list.length; i0++) {
        var md0 = sp.cbr ? ["constant", "variable"] : ["variable"];
        for (var j0 = 0; j0 < md0.length; j0++) {
          var c0 = { codec: list[i0][0], width: sp.w, height: sp.h, bitrate: Math.min(sp.br, list[i0][1]), bitrateMode: md0[j0], framerate: sp.fps, latencyMode: "quality", avc: { format: "avc" }, hardwareAcceleration: "prefer-hardware" };
          try { var r0 = await VideoEncoder.isConfigSupported(c0); if (r0.supported) return c0; } catch (e0) {}
        }
      }
    }
    for (var i = 0; i < list.length; i++) {
      var modes = sp.cbr ? ["constant", "variable"] : ["variable"];   // TikTok: gleichmäßige Bitrate ohne Spitzen, falls der Browser das kann
      for (var j = 0; j < modes.length; j++) {
        for (var hw = swOnly ? 1 : 0; hw < 2; hw++) {
          var cfg = { codec: list[i][0], width: sp.w, height: sp.h, bitrate: Math.min(sp.br, list[i][1]), bitrateMode: modes[j], framerate: sp.fps, latencyMode: "quality", avc: { format: "avc" } };
          cfg.hardwareAcceleration = hw === 0 ? "prefer-hardware" : swOnly ? "prefer-software" : "no-preference";
          try { var r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) {}
        }
      }
    }
    return null;
  }
  async function readAudio() {
    try {
      var ab = await E.file.arrayBuffer(), ctx = new OfflineAudioContext(2, 48000, 48000);
      return await ctx.decodeAudioData(ab);   // Promise-Form: keine unbehandelte Fehlermeldung, wenn die Datei keinen Ton hat
    } catch (e) { return null; }
  }
  async function pickAudio(ch) {
    var opts = [["mp4a.40.2", "aac", 192000], ["opus", "opus", 160000]];
    for (var i = 0; i < opts.length; i++) {
      var cfg = { codec: opts[i][0], sampleRate: 48000, numberOfChannels: ch, bitrate: opts[i][2] };
      try { if (typeof AudioEncoder !== "undefined" && (await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg: cfg, mux: opts[i][1] }; } catch (e) {}
    }
    return null;
  }
  // Warten, bis in der Warteschlange eines Coders wieder Platz ist (Ereignis „dequeue“, mit kurzem Zeitlimit als Sicherheit)
  function roomIn(c, limit) {
    if (c.encodeQueueSize <= limit && !(c.decodeQueueSize > limit)) return null;
    return new Promise(function (res) { var done = function () { c.removeEventListener("dequeue", done); clearTimeout(to); res(); }, to = setTimeout(done, 30); c.addEventListener("dequeue", done); });
  }

  // ---------- MP4/MOV lesen (seit v0.4): Probentabelle der Videospur für den VideoDecoder ----------
  // Liefert { v: { codec, desc, cw, ch, rot, samples:[{o, n, pts, key}] (pts in µs, Reihenfolge = Dekodierreihenfolge) }, a: { ch } | null } oder null
  function hex2(n) { return (n < 16 ? "0" : "") + n.toString(16); }
  function codecString(fmt, cfgBox, dv) {
    if (!cfgBox) return null;
    var a = cfgBox[0], b = cfgBox[1];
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
    // Probenbeschreibung: Format, Größe, Codec-Konfiguration
    var e0 = vt.stsd[0] + 8, fmt = fourcc(dv, e0 + 4), eEnd = e0 + dv.getUint32(e0), cw = dv.getUint16(e0 + 32), chh = dv.getUint16(e0 + 34), cfgBox = null;
    walkBoxes(dv, e0 + 86, eEnd, function (ty, a2, b2) { if (/^(avcC|hvcC|vpcC|av1C)$/.test(ty) && !cfgBox) cfgBox = [a2, b2, ty]; });
    var codec = codecString(fmt, cfgBox, dv); if (!codec) return null;
    var desc = cfgBox[2] === "avcC" || cfgBox[2] === "hvcC" ? new Uint8Array(dv.buffer, dv.byteOffset + cfgBox[0], cfgBox[1] - cfgBox[0]).slice() : undefined;
    // Probentabelle: Größen, Dateipositionen, Zeiten, Schlüsselbilder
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
      cto = new Array(n).fill(0); var v1 = dv.getUint8(vt.ctts) === 1, nCt = dv.getUint32(vt.ctts + 4), k3 = 0;
      // Versatz immer mit Vorzeichen lesen: manche Encoder schreiben negative Werte auch in Version 0
      for (var e3 = 0; e3 < nCt; e3++) { var cc = dv.getUint32(vt.ctts + 8 + e3 * 8), ov = dv.getInt32(vt.ctts + 12 + e3 * 8); for (var q3 = 0; q3 < cc && k3 < n; q3++) cto[k3++] = ov; }
    }
    var key = null;
    if (vt.stss) { key = new Uint8Array(n); var nSs = dv.getUint32(vt.stss + 4); for (var e4 = 0; e4 < nSs; e4++) { var ki = dv.getUint32(vt.stss + 8 + e4 * 4) - 1; if (ki >= 0 && ki < n) key[ki] = 1; } }
    // Bearbeitungsliste (elst): leere Einträge verschieben nach hinten, der erste echte Eintrag schneidet vorne ab (wie beim Abspielen im Browser)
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
    if (at && at.stsd) {
      var ae = at.stsd[0] + 8, ach = dv.getUint16(ae + 24);
      aud = { ch: ach >= 1 && ach <= 16 ? ach : 2 };
    }
    return { v: { codec: codec, desc: desc, cw: cw, ch: chh, rot: vt.rot, samples: samples }, a: aud };
  }
  // Ende der Videospur: letzte Anzeigezeit plus eine Bilddauer (in Sekunden), 0 wenn unbekannt
  function videoEnd(ix) {
    var p = ix.v.samples.map(function (q) { return q.pts; }).sort(function (a, b) { return a - b; });
    if (p.length < 2) return 0;
    var d = [], i; for (i = Math.max(1, p.length - 30); i < p.length; i++) d.push(p[i] - p[i - 1]); d.sort(function (a, b) { return a - b; });
    return (p[p.length - 1] + Math.max(1000, d[d.length >> 1])) / 1e6;
  }
  // Datei in großen Stücken lesen statt Probe für Probe (Proben liegen meist hintereinander)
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

  // Ein Ausgabebild aus einem Quellbild (VideoFrame oder <video>) zeichnen. rot = Drehung aus dem Dateikopf (nur VideoFrame)
  function drawCrop(x, src, r, OW, OH, rot) {
    if (!rot || !src.displayWidth) {
      var sw = src.displayWidth || E.vw, sx = sw / E.vw, sh2 = (src.displayHeight || E.vh) / E.vh;
      x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(src, r.x * sx, r.y * sh2, r.w * sx, r.h * sh2, 0, 0, OW, OH); return;
    }
    var fw = src.displayWidth, fh = src.displayHeight, dw = rot % 180 ? fh : fw, dh = rot % 180 ? fw : fh, kx = OW / r.w, ky = OH / r.h;
    x.setTransform(kx, 0, 0, ky, -r.x * kx, -r.y * ky); x.scale(E.vw / dw, E.vh / dh);
    if (rot === 90) { x.translate(fh, 0); x.rotate(Math.PI / 2); } else if (rot === 180) { x.translate(fw, fh); x.rotate(Math.PI); } else if (rot === 270) { x.translate(0, fw); x.rotate(-Math.PI / 2); }
    x.drawImage(src, 0, 0, fw, fh); x.setTransform(1, 0, 0, 1, 0, 0);
  }

  function retryErr(kind) { var e = new Error("retry-" + kind); e.ezRetry = kind; return e; }

  // Schneller Weg (seit v0.4): Videospur einmal am Stück mit dem VideoDecoder lesen. Für jedes Ausgabebild gilt das Quellbild,
  // das zu diesem Zeitpunkt zu sehen wäre (letztes Bild mit pts ≤ t), genau wie beim Springen im Video.
  // Liefert false, wenn dieser Weg nicht geht (dann alter Weg); wirft bei Fehlern mitten im Export.
  async function framesDecoded(ix, ctx) {
    var cfg = await decoderConfig(ix); if (!cfg) return false;
    var S = ix.v.samples, rot = ix.v.rot, T0 = ctx.T0, FR = ctx.FR, n = ctx.n, EPS = 120;
    var tOut = function (i) { return Math.round(Math.min(T0 + i / FR, E.dur - 0.001) * 1e6); };
    // erstes nötiges Bild: letztes mit pts ≤ T0; Start beim Schlüsselbild davor (in Dekodierreihenfolge)
    var t0 = tOut(0), tl = tOut(n - 1), firstI = -1, lastI = 0;
    for (var i = 0; i < S.length; i++) { if (S[i].pts <= t0 + EPS && (firstI < 0 || S[i].pts > S[firstI].pts)) firstI = i; if (S[i].pts <= tl + EPS) lastI = i; }
    if (firstI < 0) firstI = 0;
    var start = firstI; while (start > 0 && !S[start].key) start--;
    lastI = Math.min(S.length - 1, Math.max(lastI, firstI) + 4);   // ein paar Proben mehr: Umsortierung bei B-Bildern
    var outQ = [], wake = null, decErr = null, flushed = false, flushDone = false;
    var ping = function () { if (wake) { var w = wake; wake = null; w(); } };
    // Seit v0.41: Zeitstempel der entschlüsselten Bilder nicht vom Decoder übernehmen (Hardware-Decoder liefern sie nicht immer zuverlässig),
    // sondern selbst vergeben: Der Decoder gibt die Bilder in Anzeige-Reihenfolge aus, also bekommt jedes das kleinste noch offene pts.
    var pend = [], st = ctx.stats;
    var stampOf = function (f) {
      var ts = f.timestamp, j = -1;
      for (var q = 0; q < pend.length && q < 16; q++) if (Math.abs(pend[q] - ts) <= 1000) { j = q; break; }
      if (j >= 0) { st.decSkip += j; return pend.splice(0, j + 1)[j]; }
      st.decOdd++; return pend.length ? pend.shift() : ts;
    };
    var dec = new VideoDecoder({ output: function (f) { outQ.push({ f: f, t: stampOf(f) }); ping(); }, error: function (e) { decErr = e; ping(); } });
    dec.addEventListener("dequeue", ping);
    dec.configure(cfg);
    var read = chunkReader(E.file), held = null, oi = 0, si = start;
    var emit = async function (f) { await ctx.frame(oi, f, rot); oi++; };
    try {
      while (oi < n) {
        if (ctx.stop()) break;
        if (decErr) throw decErr;
        if (outQ.length) {
          var f = outQ.shift();
          if (!held && f.t > tOut(oi) + EPS) { while (oi < n && f.t > tOut(oi) + EPS) await emit(f.f); }   // Lücke am Anfang
          while (held && oi < n && f.t > tOut(oi) + EPS) await emit(held.f);
          if (held) held.f.close(); held = f;
          continue;
        }
        if (si <= lastI) {
          if (dec.decodeQueueSize < 6 && outQ.length < 3) {
            var smp = S[si], data = await read(smp.o, smp.n);
            dec.decode(new EncodedVideoChunk({ type: smp.key ? "key" : "delta", timestamp: smp.pts, data: data }));
            var pi = pend.length; while (pi > 0 && pend[pi - 1] > smp.pts) pi--; pend.splice(pi, 0, smp.pts);   // sortiert einfügen
            si++; continue;
          }
        } else if (!flushed) { flushed = true; dec.flush().then(function () { flushDone = true; ping(); }, function (e) { decErr = decErr || e; ping(); }); }
        else if (flushDone && !outQ.length) break;
        await new Promise(function (res) { wake = res; setTimeout(ping, 50); });
      }
      while (!ctx.stop() && held && oi < n) await emit(held.f);   // Rest: letztes Bild steht
      if (!ctx.stop() && oi < n) throw new Error("decode");
    } finally {
      if (held) held.f.close(); outQ.forEach(function (f2) { f2.f.close(); });
      try { dec.close(); } catch (e) {}
    }
    return true;
  }
  // Alter Weg (Rückfall, z. B. WebM): für jedes Ausgabebild im <video> an die Stelle springen
  async function framesSeek(ctx) {
    var ev = document.createElement("video"); ev.muted = true; ev.playsInline = true; ev.preload = "auto"; ev.src = E.url;
    await new Promise(function (res, rej) { ev.onloadeddata = res; ev.onerror = function () { rej(new Error("video")); }; });
    for (var i = 0; i < ctx.n; i++) {
      if (ctx.stop()) break;
      await seek(ev, Math.min(ctx.T0 + i / ctx.FR, E.dur - 0.001));
      await ctx.frame(i, ev, 0);
    }
    ev.removeAttribute("src"); ev.load();
  }

  async function doExport() {
    if (busy || !E || !E.vw) return;
    if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") { note(t("noSupport")); return; }
    busy = true; cancelReq = false; updateSide(); V.vid.pause();
    var notes = [], fastTry = false, retry = false, venc = null, encErr = null;
    try {
      await loadMuxer();
      var sp = spec(), OW = sp.w, OH = sp.h, FR = sp.fps;
      var vcfg = await pickVideoCodec(sp, !!E.swEnc, !!(E.ai && navigator.gpu));
      if (!vcfg) { note(t("noSupport")); return; }
      // Ton wird sofort im Hintergrund gelesen (läuft parallel zum Video)
      var audioP = readAudio();
      var ix = null; if (!E.noFast && typeof VideoDecoder !== "undefined" && typeof EncodedVideoChunk !== "undefined") { try { ix = await mp4Index(E.file); } catch (e) { ix = null; } }
      // Drehung aus dem Dateikopf muss zur Bildgröße des Players passen, sonst lieber den alten Weg
      if (ix) { var rw = ix.v.rot % 180 ? ix.v.ch : ix.v.cw, rh = ix.v.rot % 180 ? ix.v.cw : ix.v.ch; if (!rw || !rh || Math.abs(rw / rh - E.vw / E.vh) > 0.03 * (E.vw / E.vh)) ix = null; }
      var audio = null, ach = 0, acfg = null, audioKnown = false;
      if (ix) { if (ix.a) { ach = Math.min(2, ix.a.ch); acfg = await pickAudio(ach); } else notes.push(t("noAudio")); }
      else {
        audio = await audioP; audioKnown = true; ach = audio ? Math.min(2, audio.numberOfChannels) : 0; acfg = audio ? await pickAudio(ach) : null;
        if (!audio) notes.push(t("noAudio")); else if (!acfg) { notes.push(t("noAudio")); audio = null; }
      }
      if (ix && ix.a && !acfg) notes.push(t("noAudio"));
      if (acfg && acfg.mux === "opus") notes.push(t("opusNote"));
      var target = new Mp4Muxer.ArrayBufferTarget();
      var muxer = new Mp4Muxer.Muxer({ target: target, video: { codec: "avc", width: OW, height: OH, frameRate: FR },
        audio: acfg ? { codec: acfg.mux, sampleRate: 48000, numberOfChannels: ach } : undefined, fastStart: "in-memory", firstTimestampBehavior: "offset" });
      // Seit v0.41: Zeitstempel der kodierten Bilder selbst vergeben (Liste der geschickten Zeiten), statt sie vom Encoder zu übernehmen.
      // Passt ein Zeitstempel zu einem späteren Eintrag, hat der Encoder Bilder verloren (encDrop) → danach mit Software-Encoder neu.
      var stats = { decOdd: 0, decSkip: 0, encOdd: 0, encDrop: 0 }, sent = [];
      venc = new VideoEncoder({ output: function (c, m) {
        var ts = c.timestamp, j = -1;
        for (var q = 0; q < sent.length && q < 64; q++) if (Math.abs(sent[q] - ts) <= 1000) { j = q; break; }
        var use; if (j >= 0) { stats.encDrop += j; use = sent.splice(0, j + 1)[j]; } else { stats.encOdd++; use = sent.length ? sent.shift() : ts; }
        muxer.addVideoChunk(c, m, use);
      }, error: function (e) { encErr = e; } });
      venc.configure(vcfg);
      var cv = document.createElement("canvas"); cv.width = OW; cv.height = OH;
      var x = cv.getContext("2d", { alpha: false, desynchronized: true }); x.imageSmoothingQuality = "high";
      var T0 = rngA(), T1 = rngB();   // nur der Bereich zwischen Start- und Endpunkt
      if (ix) { var vEnd = videoEnd(ix); if (vEnd > 0.2 && T1 > vEnd) T1 = vEnd; }   /* v0.51: nie über das letzte echte Videobild hinaus (sonst Standbild am Ende) */
      var D = Math.max(1 / FR, T1 - T0);
      /* KI (v0.5): Ausschnitt erst in Win × Hin zeichnen, das Netz vergrößert ×4, dann auf die Ausgabegröße.
         Win folgt der echten Pixelbreite des größten Rahmens (nicht unter Ausgabe ÷ 4, nicht über Ausgabe ÷ 4 × Qualität). */
      var useAI = false, Win = 0, Hin = 0, c1 = null, x1 = null;
      if (E.ai && navigator.gpu) {
        note(t("aiLoad"));
        try { await loadEsrgan(); useAI = !!(await window.CSEsrgan.init(E.aiDen)); } catch (eL) { useAI = false; }
        if (!useAI) notes.push(t("aiFail") + " " + ((window.CSEsrgan && window.CSEsrgan.error()) || "esrgan.js"));
        else {
          var lst = E.keys.length ? E.keys.filter(function (q) { return q.t >= T0 && q.t <= T1; }).concat([path(T0), path(T1)]) : [E.cur], mw = 0;
          lst.forEach(function (c) { mw = Math.max(mw, rect(c).w); });
          Win = Math.round(clamp(mw, Math.ceil(OW / 4), OW * (E.aiQ || 2) / 4)); if (window.EZ_AIWIN) Win = window.EZ_AIWIN;   /* nur für Tests */
          Hin = Math.max(16, Math.round(Win * OH / OW));
          c1 = document.createElement("canvas"); c1.width = Win; c1.height = Hin; x1 = c1.getContext("2d", { alpha: false }); x1.imageSmoothingQuality = "high";
        }
      }
      var n = Math.max(1, Math.floor(D * FR + 1e-6)), us = 1e6 / FR, tStart = performance.now();

      // Ton: kodieren, sobald er gelesen ist – parallel zum Video. Fehlt er doch, wird Stille geschrieben (die Spur ist schon angemeldet)
      var audioTask = null;
      var encodeAudio = async function (buf) {
        var aenc = new AudioEncoder({ output: function (c, m) { muxer.addAudioChunk(c, m); }, error: function (e) { encErr = e; } });
        aenc.configure(acfg.cfg);
        var s0 = Math.round(T0 * 48000), want = Math.round(n / FR * 48000), total = buf ? Math.min(buf.length, s0 + want) : s0 + want, step = 1024, chans = [];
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
      };
      if (acfg) audioTask = (audioKnown ? Promise.resolve(audio) : audioP).then(function (buf) { if (!buf && !audioKnown) notes.push(t("silentAudio")); return encodeAudio(buf); });

      var ctx = {
        T0: T0, FR: FR, n: n, stats: stats, stop: function () { return cancelReq || !!encErr; },
        frame: async function (i, src, rot) {
          var tm = Math.min(T0 + i / FR, E.dur - 0.001);
          var vf;
          if (useAI) {   /* v0.52: KI-Bild kommt direkt in Ausgabegröße als VideoFrame von der Grafikkarte */
            drawCrop(x1, src, rect(path(tm)), Win, Hin, rot);
            vf = window.CSEsrgan.frame(c1, Win, Hin, Win, Hin, OW, OH, { timestamp: Math.round(i * us), duration: Math.round(us) });
          } else {
            drawCrop(x, src, rect(path(tm)), OW, OH, rot);
            vf = new VideoFrame(cv, { timestamp: Math.round(i * us), duration: Math.round(us) });
          }
          sent.push(Math.round(i * us)); venc.encode(vf, { keyFrame: i % FR === 0 }); vf.close();   // jede Sekunde ein Keyframe: flüssigeres Scrubben im Schnittprogramm
          var w = roomIn(venc, 8); if (w) await w;
          if (useAI) await window.CSEsrgan.throttle();   /* höchstens 3 Bilder gleichzeitig auf der Grafikkarte, kein Warten nach jedem Bild */
          if (i % 5 === 0 || useAI) {
            var el = (performance.now() - tStart) / 1000, fps = el > 0.5 ? Math.round((i + 1) / el * 10) / 10 : 0; if (fps >= 10) fps = Math.round(fps);
            note((useAI ? t("aiWork") : "") + fmt(t("working"), { i: i + 1, n: n, p: Math.round(i / n * 100) }) + (fps ? fmt(t("speed"), { f: String(fps).replace(".", lang === "de" ? "," : ".") }) : ""));
          }
        }
      };
      var fast = false;
      if (ix) { fastTry = true; fast = await framesDecoded(ix, ctx); fastTry = false; }
      if (!fast) await framesSeek(ctx);
      if (encErr) throw encErr;
      if (cancelReq) { venc.close(); if (audioTask) await audioTask.catch(function () {}); note(t("cancelled")); return; }
      if (useAI) await window.CSEsrgan.idle();
      await venc.flush(); venc.close();
      stats.encDrop += sent.length; sent.length = 0;
      if (stats.encDrop > 0 && !E.swEnc) throw retryErr("sw");
      if (audioTask) { note(t("audio")); await audioTask; }
      if (encErr) throw encErr;
      muxer.finalize();
      var blob = new Blob([target.buffer], { type: "video/mp4" }), url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = E.name + "-ezcrop-" + E.ar.replace(":", "x") + (E.mode === "low" ? "-" + OW + "x" + OH : E.mode === "tt" ? "-tiktok-" + FR + "fps" : "") + (E.inP != null || E.outP != null ? "-" + Math.floor(T0) + "s-" + Math.ceil(T1) + "s" : "") + (useAI ? "-ki" : "") + ".mp4"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      var mb = blob.size / 1048576, mbit = blob.size * 8 / (n / FR) / 1e6, secs = (performance.now() - tStart) / 1000;
      V.lastExport = { fast: fast, secs: secs, n: n, hw: vcfg.hardwareAcceleration || "", codec: vcfg.codec, stats: stats };
      if (E.swEnc === "auto") notes.push(t("swRoute"));
      if (useAI) { var inf = window.CSEsrgan.info() || {}; notes.push(fmt(t("aiStat"), { gpu: inf.adapter || "WebGPU", prec: inf.f16 ? "float16" : "float32", enc: vcfg.hardwareAcceleration === "prefer-hardware" ? t("encHW") : vcfg.hardwareAcceleration === "prefer-software" ? t("encSW") : t("encAuto") })); }
      note([fmt(t("done"), { mb: mb.toFixed(1).replace(".", lang === "de" ? "," : "."), mbit: mbit.toFixed(1).replace(".", lang === "de" ? "," : ".") }) + " " + fmt(t("took"), { s: secs.toFixed(1).replace(".", lang === "de" ? "," : "."), x: (n / FR / secs).toFixed(1).replace(".", lang === "de" ? "," : ".") })].concat(notes).join(" "));
    } catch (e) {
      // schneller Weg mittendrin gescheitert (z. B. Decoder kennt das Format doch nicht): noch einmal über den alten Weg
      // Hardware-Encoder hat Bilder verloren: Export startet automatisch neu mit dem Software-Encoder
      if (e && e.ezRetry && !cancelReq) { retry = true; E.swEnc = "auto"; encErr = encErr || e; try { venc.close(); } catch (e2) {} V.lastFail = stats; }
      else if (fastTry && !cancelReq) { retry = true; E.noFast = "auto"; encErr = encErr || e; try { venc.close(); } catch (e2) {} }
      else note(fmt(t("failed"), { e: (e && e.message) || e }));
    } finally { busy = false; updateSide(); if (retry) doExport(); }
  }

  // ---------- Oberfläche ----------
  /* Seit v0.5 im Look von WeFX: eigenes Farbschema über body.ez-theme, abgerundete Flächen, dunkle Wiedergabeleiste, Pillen-Knöpfe */
  var CSS = "body.ez-theme{--bg:#D7D0C8;--head:#D7D0C8;--edge:#D7D0C8;--card:#C8C6AF;--ink:#0A0908;--soft:rgba(10,9,8,.62);--line:rgba(10,9,8,.16);--accent:#F87666;--sage:#95A78D;--shadow:rgba(10,9,8,.25);color-scheme:light}" +
    "body.ez-theme .rate,body.ez-theme .back{color:var(--soft)}" +
    ".ez-ver{display:inline-block;margin-left:10px;padding:2px 8px;border-radius:999px;background:var(--ink);font:600 .75rem var(--f-body);color:var(--bg);vertical-align:middle}" +
    ".ez-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;margin-top:22px}" +
    ".ez-desk{position:relative;width:100%;aspect-ratio:16/9;min-height:300px;display:grid;place-items:center;padding:18px;overflow:hidden;background:var(--ink);border-radius:14px;touch-action:none}" +
    ".ez-desk.over{outline:3px dashed var(--accent);outline-offset:-10px}" +
    ".ez-desk canvas{display:block;cursor:grab;border-radius:4px}.ez-desk canvas.grab{cursor:grabbing}" +
    ".ez-drop{text-align:center;color:var(--bg);display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px}" +
    ".ez-drop b{font:600 1.4rem/1.2 var(--f-display)}.ez-drop span{color:rgba(215,208,200,.65)}" +
    ".ez-pick{font:600 1rem var(--f-body);padding:12px 22px;border:0;border-radius:999px;background:var(--bg);color:var(--ink);cursor:pointer}.ez-pick:hover{background:#E6E0D9}" +
    ".ez-bar{display:flex;align-items:center;gap:10px;margin-top:10px;padding:8px 10px;background:var(--ink);border-radius:12px;color:var(--bg);flex-wrap:wrap}" +
    ".ez-bar button{display:grid;place-items:center;height:36px;font:600 .9rem var(--f-body);padding:0 14px;border:0;border-radius:8px;background:rgba(215,208,200,.1);color:var(--bg);cursor:pointer;min-width:0}" +
    ".ez-bar button:hover{background:rgba(215,208,200,.2)}" +
    ".ez-bar #ez-play{background:var(--accent);color:var(--ink);min-width:118px}.ez-bar #ez-play:hover{background:#FA8C7E}" +
    ".ez-tl{flex:1;min-width:200px;display:flex;flex-direction:column;gap:4px}" +
    ".ez-tl input{width:100%;accent-color:var(--accent);margin:0}.ez-tl canvas{display:block;width:100%;height:10px;border-radius:3px;background:rgba(215,208,200,.14)}" +
    ".ez-time{font:600 .84rem var(--f-body);font-variant-numeric:tabular-nums;color:rgba(215,208,200,.7);min-width:96px;text-align:right}" +
    ".ez-bar.ez-rngbar{background:transparent;padding:0;color:var(--ink)}" +
    ".ez-bar.ez-rngbar button{height:auto;padding:8px 16px;border:1px solid var(--line);border-radius:999px;background:transparent;color:var(--ink);font-weight:600}" +
    ".ez-bar.ez-rngbar button:hover{background:var(--ink);color:var(--bg);border-color:var(--ink)}" +
    ".ez-bar.ez-rngbar .ez-x{color:var(--soft)}.ez-rngbar .ez-x[hidden]{display:none}" +
    ".ez-hint{margin:8px 0 0;color:var(--soft);font-size:.86rem}" +
    ".ez-side{display:flex;flex-direction:column;gap:12px;min-width:0}" +
    ".ez-top{display:flex;justify-content:flex-end}" +
    ".ez-other{font:600 .88rem var(--f-body);padding:8px 16px;border:1px solid var(--line);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.ez-other:hover{border-color:var(--ink)}" +
    ".ez-box{background:var(--card);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:12px}" +
    ".ez-box h3{font:600 .72rem/1 var(--f-body);letter-spacing:.12em;text-transform:uppercase;color:var(--soft);margin:0}" +
    ".ez-pv{display:block;background:var(--ink);max-width:100%;border-radius:8px}" +
    ".ez-row{display:flex;flex-direction:column;gap:6px}" +
    ".ez-row label{display:flex;justify-content:space-between;font-weight:600;font-size:.86rem}" +
    ".ez-row label span{color:var(--soft);font-weight:500;font-variant-numeric:tabular-nums}" +
    ".ez-row input{width:100%;accent-color:var(--ink)}" +
    ".ez-desc{margin:0;color:var(--soft);font-size:.82rem;line-height:1.45}.ez-desc:empty,.ez-desc[hidden]{display:none}" +
    ".ez-seg{display:flex;flex-wrap:wrap;border:1px solid var(--ink);border-radius:10px;overflow:hidden}" +
    ".ez-seg{flex-wrap:nowrap}.ez-seg button{flex:1 1 0;min-width:0;font:600 .8rem/1.25 var(--f-body);padding:8px 5px;border:0;background:transparent;color:var(--ink);cursor:pointer}" +
    ".ez-seg button+button{border-left:1px solid var(--ink)}.ez-seg button:hover{background:rgba(10,9,8,.07)}.ez-seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}" +
    ".ez-btns{display:flex;flex-wrap:wrap;gap:8px}" +
    ".ez-btn{font:600 .84rem var(--f-body);padding:7px 14px;border:1.5px solid var(--ink);border-radius:999px;background:transparent;color:var(--ink);cursor:pointer}.ez-btn:hover,.ez-btn.armed{background:var(--ink);color:var(--bg)}" +
    ".ez-chk{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:.9rem;cursor:pointer}.ez-chk input{width:17px;height:17px;accent-color:var(--accent)}" +
    ".ez-ai{background:var(--bg);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:10px}.ez-ai.on{box-shadow:inset 0 0 0 2px var(--accent)}" +
    ".ez-ai .ez-sub{display:flex;flex-direction:column;gap:10px}.ez-ai .ez-sub[hidden]{display:none}" +
    ".ez-save{font:600 .95rem var(--f-body);padding:12px 18px;border:0;border-radius:999px;background:var(--ink);color:var(--bg);cursor:pointer}.ez-save:hover{background:#2A2826}" +
    ".ez-save.ai{background:var(--accent);color:var(--ink)}.ez-save.ai:hover{background:#FA8C7E}" +
    ".ez-save[aria-disabled=true]{opacity:.35;cursor:default}" +
    ".ez-note{margin:0;color:var(--ink);font-size:.86rem;font-weight:600;min-height:1.3em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}" +
    /* Die Seite setzt für ez-Elemente eckige Kanten (#app [class^="ez-"]); hier mit gleicher Gewichtung, aber später, wieder rund */
    "#app .ez-ver,#app button.ez-pick,#app button.ez-other,#app button.ez-save,#app button.ez-btn,#app .ez-bar.ez-rngbar button{border-radius:999px}" +
    "#app .ez-desk{border-radius:14px}#app .ez-bar,#app .ez-box{border-radius:12px}#app .ez-seg,#app .ez-ai{border-radius:10px}" +
    "#app .ez-bar button{border-radius:8px}#app .ez-pv{border-radius:8px}#app .ez-desk canvas{border-radius:4px}#app .ez-tl canvas{border-radius:3px}#app .ez-seg button{border-radius:0}" +
    "@media (min-width:1100px){" +
      ".ez-wrap{width:min(calc(100vw - 48px),2200px);margin-left:calc((100% - min(calc(100vw - 48px),2200px)) / 2);grid-template-columns:minmax(0,3fr) minmax(320px,1fr);align-items:start}" +
      ".ez-desk{max-height:calc(100vh - 150px)}.ez-deskbox{position:sticky;top:20px}" +
      ".ez-side{position:sticky;top:20px;overflow-y:auto;padding-right:4px;scrollbar-width:thin}" +
    "}";

  function html() {
    return '<h1 class="ptitle">' + t("title") + '<span class="ez-ver">v' + VERSION + '</span></h1><p class="pintro">' + t("intro") + "</p>" +
      '<div class="ez-wrap"><div class="ez-deskbox"><div class="ez-desk" id="ez-desk"></div><div id="ez-bar"></div><input type="file" id="ez-file" accept="video/*,.mp4,.mov,.m4v,.webm" hidden></div>' +
      '<div class="ez-side" id="ez-side"></div></div>' +
      '<section class="phow"><h2>' + t("howH") + "</h2><p>" + t("how1") + "</p><p>" + t("how2") + "</p><p>" + t("how3") + "</p></section>";
  }
  function buildUI() {
    var desk = V.root.querySelector("#ez-desk"), side = V.root.querySelector("#ez-side"), bar = V.root.querySelector("#ez-bar");
    if (V.vid) { V.vid.pause(); V.vid.removeAttribute("src"); V.vid.load(); V.vid = null; }
    if (!E) {
      desk.innerHTML = '<div class="ez-drop"><b>' + t("drop") + "</b><span>" + t("or") + '</span><button type="button" class="ez-pick" data-ez="pick">' + t("pick") + '</button><span id="ez-dn">' + t("dropNote") + "</span></div>";
      bar.innerHTML = ""; side.innerHTML = '<div class="ez-box"><h3>' + fmt(t("preview"), { ar: "" }).trim() + '</h3><p class="ez-desc">' + t("hint") + "</p></div>";
      return;
    }
    desk.innerHTML = '<canvas id="ez-cv" aria-label="' + E.name + '"></canvas>';
    bar.innerHTML = '<div class="ez-bar"><button type="button" id="ez-play" data-ez="play"></button>' +
      '<div class="ez-tl"><input type="range" id="ez-pos" min="0" max="1000" step="1" value="0" aria-label="Position"><canvas id="ez-keys"></canvas></div>' +
      '<span class="ez-time" id="ez-time"></span></div>' +
      '<div class="ez-bar ez-rngbar"><button type="button" data-ez="in" title="' + t("inT") + '">' + t("inB") + '</button><button type="button" data-ez="out" title="' + t("outT") + '">' + t("outB") + '</button><button type="button" class="ez-x" data-ez="rng0" id="ez-rng0">' + t("rngX") + '</button></div><p class="ez-hint">' + t("hint") + "</p>";
    side.innerHTML = '<div class="ez-top"><button type="button" class="ez-other" data-ez="pick">' + t("other") + "</button></div>" +
      '<div class="ez-box"><h3>' + t("formatH") + '</h3><div class="ez-seg">' + FORMAT_ORDER.map(function (k) { return '<button type="button" data-ez="ar" data-ar="' + k + '" id="ez-ar-' + k.replace(":", "x") + '">' + t({ "9:16": "f916", "4:5": "f45", "1:1": "f11" }[k]) + "</button>"; }).join("") + "</div></div>" +
      '<div class="ez-box"><h3 id="ez-pvh"></h3><div><canvas class="ez-pv" id="ez-pv"></canvas></div>' +
      '<div class="ez-row"><label for="ez-scale">' + t("scale") + '<span id="ez-scale-v"></span></label><input type="range" id="ez-scale" min="30" max="100" step="1"></div>' +
      '<div class="ez-row"><label for="ez-smooth">' + t("smooth") + '<span id="ez-smooth-v"></span></label><input type="range" id="ez-smooth" min="0" max="100" step="1"></div>' +
      '<p class="ez-desc" id="ez-kn"></p><div class="ez-btns"><button type="button" class="ez-btn" data-ez="clear">' + t("clear") + "</button></div></div>" +
      '<div class="ez-box"><h3>' + t("exportH") + '</h3><div class="ez-seg"><button type="button" data-ez="mode" data-m="hd" id="ez-m-hd">' + t("modeHD") + '</button><button type="button" data-ez="mode" data-m="tt" id="ez-m-tt">' + t("modeTT") + '</button><button type="button" data-ez="mode" data-m="low" id="ez-m-low">' + t("modeLow") + '</button></div><p class="ez-desc" id="ez-rng"></p><p class="ez-desc" id="ez-info"></p><p class="ez-desc" id="ez-lowinfo"></p>' +
      '<div class="ez-ai" id="ez-ai"><label class="ez-chk"><input type="checkbox" id="ez-ai-on"' + (navigator.gpu ? (E.ai ? " checked" : "") : " disabled") + "> " + t("aiOn") + "</label>" +
        '<p class="ez-desc">' + (navigator.gpu ? t("aiD") : t("aiNo")) + "</p>" +
        '<div class="ez-sub" id="ez-ai-sub"' + (E.ai && navigator.gpu ? "" : " hidden") + '><div class="ez-row"><label for="ez-ai-den">' + t("aiDen") + '<span id="ez-ai-den-v">' + Math.round(E.aiDen * 100) + ' %</span></label><input type="range" id="ez-ai-den" min="0" max="100" step="5" value="' + Math.round(E.aiDen * 100) + '"></div>' +
        '<div class="ez-row"><label>' + t("aiQ") + '</label><div class="ez-seg"><button type="button" data-ez="aiq" data-q="1" id="ez-aiq-1">' + t("aiQ1") + '</button><button type="button" data-ez="aiq" data-q="2" id="ez-aiq-2">' + t("aiQ2") + "</button></div></div></div></div>" +
      '<button type="button" class="ez-save" data-ez="save" id="ez-save">' + t("save") + '</button><p class="ez-note" id="ez-note"></p></div>';
    var vid = document.createElement("video");
    vid.src = E.url; vid.playsInline = true; vid.preload = "auto";
    vid.addEventListener("loadedmetadata", onMeta);
    vid.addEventListener("error", function () { note(t("bad")); });
    V.vid = vid; V.cv = desk.querySelector("#ez-cv"); V.pv = side.querySelector("#ez-pv");
    keysSig = "";
    updateSide();
  }
  function updateSide() {
    if (!V || !E) return;
    var sc = V.root.querySelector("#ez-scale"); if (!sc) return;
    var c = V.vid && E.vw ? current() : E.cur;
    sc.value = Math.round(c.s * 100); V.root.querySelector("#ez-scale-v").textContent = Math.round(c.s * 100) + " %";
    V.root.querySelector("#ez-smooth").value = E.smooth; V.root.querySelector("#ez-smooth-v").textContent = E.smooth + " %";
    FORMAT_ORDER.forEach(function (k) { var b = V.root.querySelector("#ez-ar-" + k.replace(":", "x")); b.setAttribute("aria-pressed", String(E.ar === k)); b.classList.toggle("armed", E.ar === k); });
    V.root.querySelector("#ez-pvh").textContent = fmt(t("preview"), { ar: E.ar });
    ["hd", "tt", "low"].forEach(function (m) { var b = V.root.querySelector("#ez-m-" + m); b.setAttribute("aria-pressed", String(E.mode === m)); b.classList.toggle("armed", E.mode === m); });
    if (E.vw) { var sp = spec(); V.root.querySelector("#ez-info").textContent = fmt(t(E.mode === "tt" ? "ttInfo" : "exportInfo"), { w: sp.w, h: sp.h, br: mb1(sp.br), fps: sp.fps }); }
    var rg = V.root.querySelector("#ez-rng"), on = E.inP != null || E.outP != null;
    V.root.querySelector("#ez-rng0").hidden = !on;
    if (E.vw) rg.textContent = on ? fmt(t("rngOn"), { a: tc(rngA()), b: tc(rngB()), d: dur(rngB() - rngA()) }) : fmt(t("rngAll"), { d: dur(E.dur) });
    var li = V.root.querySelector("#ez-lowinfo"); li.hidden = E.mode === "hd";
    if (E.vw && E.mode === "low") li.textContent = fmt(t("lowInfo"), { src: mb1(srcBitrate()) });
    else if (E.vw && E.mode === "tt") {
      var fr = E.fps ? Math.round(E.fps * 100) / 100 : 0, fs = String(fr).replace(".", lang === "de" ? "," : ".");
      li.textContent = !fr ? t("ttUnknown") : Math.abs(fr - 50) < 0.6 ? t("ttSrc50") : fmt(t("ttSrc"), { fps: fs, out: fr >= TT_HFR ? "60" : "30" });
    }
    var ab = V.root.querySelector("#ez-ai"); if (ab) { var on2 = !!(E.ai && navigator.gpu); ab.classList.toggle("on", on2); V.root.querySelector("#ez-ai-sub").hidden = !on2; [1, 2].forEach(function (q) { var bq = V.root.querySelector("#ez-aiq-" + q); if (bq) bq.setAttribute("aria-pressed", String((E.aiQ || 2) === q)); }); }
    var sv = V.root.querySelector("#ez-save"); sv.classList.toggle("ai", !!(E.ai && navigator.gpu));
    sv.setAttribute("aria-disabled", String(!E.vw)); sv.textContent = busy ? t("cancel") : t("save");
    if (busy) sv.removeAttribute("aria-disabled");
  }
  function note(s) { if (!V) return; var n = V.root.querySelector("#ez-note") || V.root.querySelector("#ez-dn"); if (n) n.textContent = s; }

  // ---------- Eingabe ----------
  function srcPoint(e) {
    var r = V.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }
  function onDown(e) {
    if (!E || !E.vw || busy || e.target.id !== "ez-cv" || (e.button && e.button > 0)) return;
    e.preventDefault();
    var p = srcPoint(e), c = current(), r = rect(c);
    var inside = p.x * E.vw >= r.x && p.x * E.vw <= r.x + r.w && p.y * E.vh >= r.y && p.y * E.vh <= r.y + r.h;
    var cx = (r.x + r.w / 2) / E.vw, cy = (r.y + r.h / 2) / E.vh;
    V.off = inside ? { x: cx - p.x, y: cy - p.y } : { x: 0, y: 0 };
    E.cur = { x: p.x + V.off.x, y: p.y + V.off.y, s: c.s };
    V.drag = true; V.recPrev = null; lastRec = -1; V.cv.classList.add("grab");
    try { V.cv.setPointerCapture(e.pointerId); } catch (er) {}
    if (V.vid.paused) setKeyNow();
  }
  function clampCur() { var r = rect(E.cur); E.cur.x = (r.x + r.w / 2) / E.vw; E.cur.y = (r.y + r.h / 2) / E.vh; }
  function setKeyNow() { clampCur(); setKey(V.vid.currentTime, E.cur); keysSig = ""; }
  function onMove(e) {
    if (!V || !V.drag) return;
    var p = srcPoint(e);
    E.cur = { x: p.x + V.off.x, y: p.y + V.off.y, s: E.cur.s }; clampCur();
    if (V.vid.paused) setKeyNow();
  }
  function onUp() { if (!V || !V.drag) return; V.drag = false; V.cv.classList.remove("grab"); keysSig = ""; updateSide(); }
  function onInput(e) {
    var id = e.target.id;
    if (id === "ez-pos") { V.scrub = true; if (E.dur) V.vid.currentTime = +e.target.value / 1000 * E.dur; return; }
    if (id === "ez-ai-den") { E.aiDen = +e.target.value / 100; V.root.querySelector("#ez-ai-den-v").textContent = e.target.value + " %"; return; }
    if (id === "ez-smooth") { E.smooth = +e.target.value; V.root.querySelector("#ez-smooth-v").textContent = E.smooth + " %"; return; }
    if (id === "ez-scale") {
      var c = current(); E.cur = { x: c.x, y: c.y, s: +e.target.value / 100 }; clampCur();
      V.root.querySelector("#ez-scale-v").textContent = e.target.value + " %";
      if (!V.vid.paused) { if (V.scaleRec === null) V.recPrev = null; recordKey(V.vid.currentTime, E.cur); V.scaleRec = true; }
      else if (E.keys.length) setKeyNow();
      keysSig = "";
    }
  }
  function onChangeEv(e) {
    if (e.target.id === "ez-pos") { V.scrub = false; updateSide(); }
    if (e.target.id === "ez-scale") { V.scaleRec = null; updateSide(); }
    if (e.target.id === "ez-ai-on" && E) { E.ai = e.target.checked; updateSide(); }
    if (e.target.id === "ez-file" && e.target.files[0]) { loadFile(e.target.files[0]); e.target.value = ""; }
  }
  function onClick(e) {
    var b = e.target.closest("[data-ez]"); if (!b) return;
    var a = b.dataset.ez;
    if (a === "pick") { if (!busy) V.root.querySelector("#ez-file").click(); return; }
    if (!E) return;
    if (a === "play") { if (V.vid.paused) V.vid.play(); else V.vid.pause(); return; }
    if (a === "in" || a === "out") { if (!busy && E.dur) (a === "in" ? setIn : setOut)(V.vid.currentTime); return; }
    if (a === "rng0") { if (!busy) { E.inP = E.outP = null; keysSig = ""; updateSide(); } return; }
    if (a === "mode") { if (!busy) { E.mode = b.dataset.m; updateSide(); } return; }
    if (a === "aiq") { if (!busy) { E.aiQ = +b.dataset.q; updateSide(); } return; }
    if (a === "ar") { if (!busy && E.ar !== b.dataset.ar) { E.ar = b.dataset.ar; if (E.vw) { clampCur(); E.keys.forEach(function (q) { var r = rect(q); q.x = (r.x + r.w / 2) / E.vw; q.y = (r.y + r.h / 2) / E.vh; }); layout(); } updateSide(); } return; }
    if (a === "save") { if (busy) cancelReq = true; else doExport(); return; }
    if (a === "clear") {
      if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = t("sure"); setTimeout(function () { if (b.isConnected) { b.classList.remove("armed"); b.textContent = t("clear"); } }, 3500); return; }
      b.classList.remove("armed"); b.textContent = t("clear"); E.cur = current(); E.keys = []; keysSig = ""; updateSide();
    }
  }
  function onKey(e) {
    if (!V || !E || !V.vid || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || "") && e.target.type !== "range") return;
    if ((e.code === "KeyI" || e.code === "KeyO") && !e.ctrlKey && !e.metaKey && !e.altKey && !busy && E.dur) { e.preventDefault(); (e.code === "KeyI" ? setIn : setOut)(V.vid.currentTime); return; }
    if (e.code === "Space") { e.preventDefault(); if (V.vid.paused) V.vid.play(); else V.vid.pause(); }
  }
  function onDragOver(e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") < 0) return; e.preventDefault(); V.root.querySelector("#ez-desk").classList.add("over"); }
  function onDragLeave(e) { if (e.target.id === "ez-desk") V.root.querySelector("#ez-desk").classList.remove("over"); }
  function onDrop(e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); V.root.querySelector("#ez-desk").classList.remove("over"); if (!busy) loadFile(e.dataTransfer.files[0]); }
  var rsT = 0;
  function onResize() { clearTimeout(rsT); rsT = setTimeout(function () { layout(); keysSig = ""; }, 120); }

  function injectCSS() { var o = document.getElementById("ez-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "ez-css"; s.textContent = CSS; document.head.appendChild(s); }
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    injectCSS(); document.body.classList.add("ez-theme");
    el.innerHTML = html();
    V = { root: el, drag: false, scrub: false, recPrev: null, scaleRec: null, sc: 1 };
    el.addEventListener("pointerdown", onDown); window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp);
    el.addEventListener("input", onInput); el.addEventListener("change", onChangeEv); el.addEventListener("click", onClick);
    window.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
    var desk = el.querySelector("#ez-desk");
    desk.addEventListener("dragover", onDragOver); desk.addEventListener("dragleave", onDragLeave); desk.addEventListener("drop", onDrop);
    buildUI();
    raf = requestAnimationFrame(frame);
  }
  function unmount() {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    document.body.classList.remove("ez-theme");
    if (V) {
      cancelReq = true;
      if (V.vid) V.vid.pause();
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize);
      V.root.removeEventListener("pointerdown", onDown); V.root.removeEventListener("input", onInput);
      V.root.removeEventListener("change", onChangeEv); V.root.removeEventListener("click", onClick);
      V = null;
    }
  }

  window.EzCrop = { mount: mount, unmount: unmount, _debug: function () { return { E: E, V: V, path: path, exportMP4: doExport }; } };
})();
