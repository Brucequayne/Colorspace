/* SkapeForm – Vollbild-Videoeditor im TikTok-Stil (9:16, dazu 16:9, 4:5 und 1:1 seit v0.21).
   Seit v0.52: KI-Aufwertung (Real-ESRGAN über WebGPU) als Stufe im Restaurieren-Export.
   Seit v0.51: Restaurieren-Export als Extra-Option (mehrstufige Bildaufbereitung je Quellbild auf der Grafikkarte; der normale Export bleibt unverändert).
   Seit v0.5: Performance-Update (ruhigerer Tastenwechsel, kein Selbst-Springen mehr, schnellerer Export mit Block-Lesen und
   vorgestarteten Decodern je Schnitt) und Post Production (Bildbearbeitung für den ganzen Schnitt als GPU-Shader, auch im Export).
   Seit v0.42: Export als Pipeline (mehrere Decoder parallel, bessere CPU-Auslastung).
   Seit v0.41: Layout-Wahl Auto/Quer/Hoch (Hochformat: Vorschau über die volle Höhe, Einstellungen und Zeitleiste rechts daneben).
   Seit v0.4: globale Clip-Geschwindigkeit (P.speed, je Schnipsel g.sp), Effekte Datamosh/Color Blur aus WeFX (WeFX.effect), helles Design.
   Clips schneiden, Drop-Animationen (Turbulenz, Judder Shake, Zoom Punch, Wackeln) und Live-Schnitt über die Zahlentasten:
   bis zu 10 Clips liegen auf 1–9 und 0. Beim Abspielen schneidet jede Zahl live auf ihren Clip, und zwar dort weiter,
   wo von diesem Clip noch nichts benutzt wurde. Ist ein Clip aufgebraucht, rückt automatisch der nächste Clip aus der
   Bibliothek nach, der noch nie auf einer Taste lag.
   Die Timeline ist magnetisch (keine Lücken). Zeitbasis beim Abspielen ist die Audio-Uhr, damit Live-Schnitte genau
   auf der Musik liegen. Export als MP4 über WebCodecs + mp4-muxer.js. Videos verlassen nie das Gerät.
   Das Projekt bleibt erhalten, solange die Seite offen ist (auch beim Wechsel zu anderen Apps). */
(function () {
  "use strict";

  var VERSION = "0.52", OW = 1080, OH = 1920, MIN = 0.1, JF = 12;
  var KEYC = ["#D9D6D0", "#E2621B", "#E3B83F", "#8DBF45", "#23A06A", "#2BB0B8", "#3B7FE0", "#8A6CF0", "#C452C8", "#E0457A"];
  var KEY_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0], PAD_ORDER = [7, 8, 9, 4, 5, 6, 1, 2, 3, 0];
  var ANIMS = ["none", "turb", "judder", "punch", "shake"];
  var lang = "de";
  function L2(de, en) { return { de: de, en: en }; }
  var TX = {
    back: L2("← Apps", "← Apps"), imp: L2("Clips importieren", "Import clips"), full: L2("Vollbild", "Full screen"),
    exp: L2("Exportieren", "Export"), help: L2("Hilfe", "Help"),
    lib: L2("Bibliothek", "Library"),
    libEmpty: L2("Videos hierher ziehen oder oben importieren. Die Reihenfolge hier bestimmt, welcher Clip als Nächstes auf eine frei gewordene Taste rückt. Ziehen sortiert um.", "Drag videos here or import them above. The order here decides which clip moves onto a freed key next. Drag to reorder."),
    loading: L2("lädt …", "loading …"), usedUp: L2("aufgebraucht", "used up"), wasKey: L2("war auf Taste", "was on a key"),
    remove: L2("Aus der Bibliothek entfernen", "Remove from library"),
    keys: L2("Live-Tasten", "Live keys"),
    keysNote: L2("Zahl drücken schneidet live auf den Clip, dort weiter, wo noch nichts benutzt wurde. Belegen: Clip auf eine Taste ziehen oder anklicken und Umschalt + Zahl.", "A number cuts live to its clip, continuing where nothing has been used yet. Assign: drag a clip onto a key, or click it and press Shift + number."),
    empty: L2("leer", "empty"), clear: L2("Taste leeren", "Clear key"),
    fxH: L2("Effekte (Buchstaben halten)", "Effects (hold letters)"),
    fxReset: L2("Regler zurücksetzen", "Reset sliders"), fxRand: L2("Zufall", "Randomize"),
    fxNote: L2("Buchstaben halten, während das Video läuft: Solange du hältst, liegt der Effekt auf dem Bild und landet als eigene Ebene in der Timeline. Dort kannst du ihn verschieben, an den Kanten kürzen oder verlängern, mit S teilen und mit Entf löschen. Im Stillstand zeigt Halten nur eine Vorschau. Auf den Buchstaben klicken, um die Taste zu ändern.", "Hold letters while the video plays: as long as you hold, the effect is on the picture and lands as its own layer in the timeline. There you can move it, shorten or extend it at the edges, split it with S and delete it with Delete. While stopped, holding only shows a preview. Click the letter to change the key."),
    fxKeyT: L2("Taste ändern", "Change key"), fxPress: L2("Taste …", "Key …"),
    fxLearn: L2("Jetzt einen Buchstaben drücken (Esc bricht ab).", "Now press a letter (Esc cancels)."),
    fxBadKey: L2("Nur Buchstaben A–Z, außer S (Teilen).", "Only letters A–Z, except S (split)."),
    fxSel: L2("Effekt „{n}“ ausgewählt ({d}): ziehen verschiebt, Kanten kürzen, S teilt am Abspielkopf, Entf löscht.", "Effect “{n}” selected ({d}): drag to move, edges to trim, S splits at the playhead, Delete removes."),
    modeH: L2("Wiedergabe der Tasten", "Key playback"), modeCont: L2("Weiterspielen", "Continue"), modeRand: L2("Random Time", "Random Time"),
    modeContD: L2("Jede Taste spielt ihren Clip dort weiter, wo sie zuletzt aufgehört hat.", "Each key continues its clip where it last stopped."),
    modeRandD: L2("Jeder Tastendruck springt an eine zufällige, noch unbenutzte Stelle im Clip. Die Lücken dazwischen bleiben verfügbar, bis der ganze Clip gezeigt wurde, erst dann rückt der nächste nach.", "Every key press jumps to a random, still unused spot in the clip. The gaps in between stay available until the whole clip has been shown; only then does the next one move in."),
    fill: L2("Freie Tasten füllen", "Fill free keys"), reset: L2("Zähler zurücksetzen", "Reset counters"),
    liveAnim: L2("Animation bei Live-Schnitten", "Animation on live cuts"),
    str: L2("Stärke", "Strength"), dur: L2("Dauer", "Duration"),
    a_none: L2("Keine", "None"), a_turb: L2("Turbulenz", "Turbulence"), a_judder: L2("Judder Shake", "Judder Shake"),
    a_punch: L2("Zoom Punch", "Zoom Punch"), a_shake: L2("Wackeln", "Wobble"), a_rand: L2("Zufall: Turbulenz / Judder", "Random: turbulence / judder"),
    sound: L2("Ton", "Sound"), clipVol: L2("Originalton der Clips", "Original clip sound"),
    music: L2("Musik", "Music"), musicLoad: L2("Musik laden", "Load music"), musicDel: L2("Entfernen", "Remove"), musicVol: L2("Lautstärke Musik", "Music volume"),
    musicNote: L2("Die Musik startet am Anfang der Timeline. Beim Live-Schneiden ist sie die Uhr, die Schnitte landen genau dort, wo du sie gehört hast.", "The music starts at the beginning of the timeline. While cutting live it is the clock, so cuts land exactly where you heard them."),
    musicBad: L2("Die Musikdatei konnte nicht gelesen werden.", "The music file could not be read."),
    play: L2("▶ Abspielen", "▶ Play"), stop: L2("■ Stopp", "■ Stop"),
    split: L2("Teilen", "Split"), del: L2("Löschen", "Delete"), undo: L2("Rückgängig", "Undo"), redo: L2("Wiederholen", "Redo"),
    anim: L2("Animation", "Animation"), pic: L2("Bild", "Picture"), pFill: L2("Füllen", "Fill"), pFit: L2("Ganz", "Whole"),
    toAll: L2("Auf alle Schnitte", "Apply to all cuts"),
    noSel: L2("Clip in der Timeline anklicken: Animation, Stärke und Bild einstellen.", "Click a clip in the timeline to set animation, strength and picture."),
    stageEmpty: L2("Clips importieren · auf die Zahlentasten legen · Play und Zahlen drücken", "Import clips · put them on the number keys · press play and numbers"),
    rec: L2("LIVE-SCHNITT", "LIVE CUT"),
    keyEmpty: L2("Taste {k} ist leer.", "Key {k} is empty."),
    noMore: L2("Keine unbenutzten Clips mehr in der Bibliothek, Live-Schnitt gestoppt.", "No unused clips left in the library, live cut stopped."),
    swapped: L2("Taste {k}: „{a}“ ist aufgebraucht, jetzt „{b}“.", "Key {k}: “{a}” is used up, now “{b}”."),
    keyFreed: L2("Taste {k}: „{a}“ ist aufgebraucht, kein unbenutzter Clip mehr übrig.", "Key {k}: “{a}” is used up, no unused clip left."),
    inUse: L2("Der Clip wird in der Timeline benutzt und kann nicht entfernt werden.", "The clip is used in the timeline and cannot be removed."),
    assigned: L2("„{n}“ liegt jetzt auf Taste {k}.", "“{n}” is now on key {k}."),
    pickFirst: L2("Erst einen Clip in der Bibliothek anklicken, dann Umschalt + Zahl.", "First click a clip in the library, then Shift + number."),
    filled: L2("{n} Tasten belegt.", "{n} keys assigned."), noFree: L2("Kein unbenutzter Clip für freie Tasten.", "No unused clip for free keys."),
    resetDone: L2("Zähler zurückgesetzt: alle Clips starten wieder von vorn.", "Counters reset: all clips start from the beginning again."),
    takeDone: L2("Live-Schnitt übernommen: {n} Schnitte, {d}.", "Live cut applied: {n} cuts, {d}."),
    bad: L2("„{n}“ konnte nicht gelesen werden.", "“{n}” could not be read."),
    expH: L2("Video exportieren", "Export video"),
    expInfo: L2("MP4 in {w} × {h} ({r}), H.264, Ton als AAC. Alles wird in deinem Browser berechnet, das dauert je nach Länge ein paar Minuten.", "MP4 at {w} × {h} ({r}), H.264, sound as AAC. Everything is computed in your browser, depending on length this takes a few minutes."),
    layH: L2("Layout", "Layout"), layA: L2("Auto", "Auto"), layQ: L2("Quer", "Wide"), layP: L2("Hoch", "Tall"),
    layT: L2("Anordnung der Bereiche. Hoch: die Vorschau nimmt die ganze Höhe ein, Bibliothek links, Einstellungen und Zeitleiste rechts daneben. Quer: bisherige Anordnung. Auto wählt Hoch, sobald das Format höher als breit ist.", "Arrangement of the panels. Tall: the preview uses the full height, library on the left, settings and timeline to its right. Wide: the previous arrangement. Auto picks Tall as soon as the format is taller than wide."),
    fmtH: L2("Format", "Format"), speedH: L2("Tempo", "Speed"),
    speedT: L2("Globale Clip-Geschwindigkeit: 0,5× spielt jeden Clip halb so schnell ab (aus 60-fps-Material wird bei 30 fps Export eine flüssige Zeitlupe), 2× doppelt so schnell. Gilt für alle Clips, bestehende Schnipsel zeigen dasselbe Material im neuen Tempo. Der Ton wird mit verlangsamt.", "Global clip speed: 0.5× plays every clip at half speed (60 fps footage becomes smooth slow motion in a 30 fps export), 2× twice as fast. Applies to all clips, existing pieces show the same footage at the new speed. Sound is slowed down too."),
    speedSet: L2("Tempo {v}: alle Clips laufen jetzt in diesem Tempo, die Timeline ist entsprechend länger oder kürzer.", "Speed {v}: all clips now play at this speed, the timeline is longer or shorter accordingly."),
    ratioT: L2("Bildformat: 9:16 Hochkant (TikTok, Reels), 16:9 Querformat (YouTube), 4:5 (Instagram-Feed), 1:1 Quadrat. Gilt für Vorschau und Export.", "Aspect ratio: 9:16 portrait (TikTok, Reels), 16:9 landscape (YouTube), 4:5 (Instagram feed), 1:1 square. Applies to preview and export."),
    fps: L2("Bilder pro Sekunde", "Frames per second"),
    expGo: L2("Export starten", "Start export"),
    rsH: L2("Restaurieren & aufwerten (Extra-Option)", "Restore & enhance (extra option)"),
    rsD: L2("Langsamerer Export, der schlechtes Material aufbereitet, bevor es in den Schnitt kommt: Blockkanten entlang des Rasters der Kompression glätten, Rauschen und Mückenrauschen kantenerhaltend entfernen, Flimmern über mehrere Bilder beruhigen, Farbstreifen (Banding) auflösen, Kanten ohne Lichthöfe nachschärfen, Mikrokontrast und Farbtiefe zurückholen. Animationen, Effekte und Post Production kommen danach wie gewohnt dazu. Der normale Export oben bleibt unverändert.", "Slower export that cleans up bad footage before it enters the cut: smooths block edges along the compression grid, removes noise and mosquito noise while keeping edges, calms flicker across frames, dissolves banding, re-sharpens edges without halos and brings back micro contrast and color depth. Animations, effects and post production are added afterwards as usual. The normal export above stays unchanged."),
    rsStr: L2("Stärke", "Strength"), rsTmp: L2("Flimmern über mehrere Bilder beruhigen", "Calm flicker across frames"),
    rsGo: L2("Restaurieren & exportieren", "Restore & export"),
    aiOn: L2("KI-Aufwertung (Real-ESRGAN)", "AI enhancement (Real-ESRGAN)"),
    aiD: L2("Ein neuronales Netz rechnet jedes Bild neu und erfindet dabei glaubwürdige Details, saubere Kanten und Strukturen, wo die Kompression sie zerstört hat. Läuft auf deiner Grafikkarte (WebGPU) und ist deutlich langsamer als Echtzeit. Die Regler darüber wirken vorher als Vorbereitung, Stärke 0 schaltet sie ab.", "A neural network redraws every frame and invents believable detail, clean edges and texture where compression destroyed them. Runs on your graphics card (WebGPU) and is much slower than real time. The sliders above act before it as preparation; strength 0 turns them off."),
    aiDen: L2("KI: Entrauschen", "AI: denoise"), aiQ: L2("KI-Qualität", "AI quality"), aiQ1: L2("Schnell", "Fast"), aiQ2: L2("Hoch (4× langsamer)", "High (4× slower)"),
    aiNo: L2("Dieser Browser bietet kein WebGPU, die KI-Aufwertung ist hier nicht möglich (Chrome oder Edge aktuell nehmen).", "This browser offers no WebGPU, AI enhancement is not possible here (use a current Chrome or Edge)."),
    aiLoad: L2("KI wird geladen …", "Loading AI …"), aiFail: L2("KI-Aufwertung nicht möglich, ohne KI exportiert:", "AI enhancement not possible, exported without AI:"), rsWork: L2("Restaurieren: ", "Restoring: "), cancel: L2("Abbrechen", "Cancel"), close: L2("Schließen", "Close"),
    working: L2("Bild {i} von {n} · {p} %", "Frame {i} of {n} · {p} %"), audio: L2("Ton wird gemischt …", "Mixing sound …"),
    done: L2("Fertig: {mb} MB, Download gestartet.", "Done: {mb} MB, download started."), failed: L2("Export fehlgeschlagen: {e}", "Export failed: {e}"),
    cancelled: L2("Export abgebrochen.", "Export cancelled."),
    noSupport: L2("Dein Browser kann keine Videos kodieren (WebCodecs fehlt). Bitte aktuelles Chrome oder Edge nutzen.", "Your browser cannot encode video (WebCodecs missing). Please use a current Chrome or Edge."),
    nothing: L2("Die Timeline ist noch leer.", "The timeline is still empty."),
    opusNote: L2("Ton als Opus, weil dein Browser kein AAC kodieren kann. Für TikTok im Schnittprogramm noch einmal rendern.", "Sound as Opus because your browser cannot encode AAC. Render once more in your editing tool for TikTok."),
    noAudio: L2("Ohne Ton exportiert (kein lesbarer Ton gefunden).", "Exported without sound (no readable sound found)."),
    helpH: L2("So funktioniert SkapeForm", "How SkapeForm works"),
    help1: L2("Clips importieren oder in die Bibliothek ziehen. Die ersten zehn landen automatisch auf den Tasten 1–9 und 0, umlegen per Ziehen auf eine Taste oder Umschalt + Zahl.", "Import clips or drag them into the library. The first ten land on keys 1–9 and 0 automatically; reassign by dragging onto a key or with Shift + number."),
    help2: L2("Live-Schnitt: Leertaste (oder Enter am Ziffernblock) startet die Wiedergabe. Jede Zahl schneidet sofort auf ihren Clip und spielt ihn dort weiter, wo von ihm noch nichts benutzt wurde. Gehst du von 5 auf 7 und zurück auf 5, läuft 5 an der Stelle weiter, an der du es verlassen hast. Dieselbe Zahl noch mal drücken setzt einen neuen Schnitt mit Animation, ohne Sprung im Bild. Eine Zahl im Stillstand startet Wiedergabe und Live-Schnitt zugleich.", "Live cut: Space (or Enter on the numpad) starts playback. Each number instantly cuts to its clip and continues it where nothing of it has been used yet. Going from 5 to 7 and back to 5 continues 5 where you left it. Pressing the same number again adds a new cut with animation, without a jump in the picture. A number while stopped starts playback and the live cut at once."),
    help3b: L2("Random Time (rechts unter den Tasten): Jeder Tastendruck, auch dieselbe Zahl noch mal, springt an eine zufällige Stelle im Clip, die noch nicht benutzt wurde. Läuft eine Stelle in schon benutztes Material, spielt der Clip einfach weiter (seit v0.5 springt er nicht mehr von selbst). Erst am Ende der Datei geht es an eine noch freie Stelle oder zum nächsten Clip. Aufgebraucht ist ein Clip erst, wenn alles von ihm gezeigt wurde (Reste unter einer Zehntelsekunde zählen nicht).", "Random Time (on the right below the keys): every key press, including the same number again, jumps to a random spot in the clip that has not been used yet. If a spot runs into already used material, the clip simply keeps playing (since v0.5 it no longer jumps by itself). Only at the end of the file does it move to a free spot or to the next clip. A clip is only used up once all of it has been shown (leftovers under a tenth of a second do not count)."),
    help3: L2("Ist ein Clip aufgebraucht, holt sich die Taste automatisch den nächsten Clip aus der Bibliothek (von oben nach unten), der noch nie auf einer Taste lag. Der Live-Schnitt überschreibt die Timeline ab der Stelle, an der du die erste Zahl gedrückt hast, bis zum Stopp. Strg+Z macht den ganzen Take rückgängig, auch die Zähler.", "When a clip is used up, the key automatically takes the next clip from the library (top to bottom) that has never been on a key. The live cut overwrites the timeline from where you pressed the first number until you stop. Ctrl+Z undoes the whole take, including the counters."),
    help4: L2("Timeline: Clip anklicken zum Auswählen, ziehen zum Umsortieren, an den Kanten ziehen zum Kürzen oder Verlängern. S teilt am Abspielkopf, Entf löscht. Mausrad scrollt, Strg + Mausrad oder + / − zoomt. ← / → einzelne Bilder, mit Umschalt eine Sekunde.", "Timeline: click a clip to select it, drag to reorder, drag its edges to shorten or extend. S splits at the playhead, Delete removes. Mouse wheel scrolls, Ctrl + wheel or + / − zooms. ← / → single frames, with Shift one second."),
    help5b: L2("Effekte: Buchstaben halten, während das Video läuft (zum Start Negativ auf Q). Das geht beim normalen Abspielen und beim Live-Schnitt gleichzeitig mit den Zahlen. Effekte liegen als eigene Spuren unter den Clips, unabhängig vom Schnitt: Verschiebst du Clips, bleibt der Effekt an seiner Zeit. Ebenen rasten an Schnitten und am Abspielkopf ein.", "Effects: hold letters while the video plays (to start: Negative on Q). This works during normal playback and during a live cut together with the numbers. Effects sit on their own tracks below the clips, independent of the cut: if you move clips, the effect stays at its time. Layers snap to cuts and the playhead."),
    help5: L2("Animationen spielen am Anfang eines Schnitts: Turbulenz (wilde, weiche Kamerabewegung mit Bewegungsunschärfe), Judder Shake (ruckelnde Stöße, das Bild stottert), Zoom Punch und Wackeln. Für Live-Schnitte rechts einstellen, für einzelne Clips über der Timeline.", "Animations play at the start of a cut: Turbulence (wild, smooth camera motion with motion blur), Judder Shake (jerky hits, the picture stutters), Zoom Punch and Wobble. Set them on the right for live cuts, above the timeline for single clips."),
    help6: L2("Alles bleibt auf deinem Gerät. Das Projekt bleibt erhalten, solange diese Seite offen ist.", "Everything stays on your device. The project is kept as long as this page is open."),
    leave: L2("SkapeForm-Projekt geht beim Schließen verloren.", "The SkapeForm project is lost when closing."),
    pp: L2("Post Production", "Post production"), ppT: L2("Bildbearbeitung für den ganzen Schnitt (Vorschau und Export)", "Picture editing for the whole cut (preview and export)"),
    ppOn: L2("Post Production an (aus = Vorher-Bild)", "Post production on (off = before)"), ppReset: L2("Alles zurücksetzen", "Reset all"), ppClose: L2("Schließen", "Close"),
    ppNote: L2("Wirkt auf den gesamten Schnitt, live in der Vorschau und im Export. Doppelklick auf einen Regler setzt ihn auf 0.", "Applies to the whole cut, live in the preview and in the export. Double-click a slider to set it to 0."),
    ppLight: L2("Licht", "Light"), ppColor: L2("Farbe", "Color"), ppDetail: L2("Details", "Detail"), ppLook: L2("Look", "Look"), ppRepair: L2("Rekonstruktion", "Reconstruction"),
    pp_exp: L2("Belichtung", "Exposure"), pp_bri: L2("Helligkeit", "Brightness"), pp_con: L2("Kontrast", "Contrast"), pp_hi: L2("Lichter", "Highlights"), pp_sh: L2("Tiefen", "Shadows"), pp_blk: L2("Schwarzwert", "Blacks"),
    pp_sat: L2("Sättigung", "Saturation"), pp_vib: L2("Dynamik", "Vibrance"), pp_tmp: L2("Temperatur", "Temperature"), pp_tnt: L2("Tönung", "Tint"),
    pp_cla: L2("Klarheit", "Clarity"), pp_shp: L2("Schärfe", "Sharpness"), pp_dh: L2("Dunst entfernen", "Dehaze"),
    pp_vig: L2("Vignette", "Vignette"), pp_grn: L2("Körnung", "Grain"),
    pp_rec: L2("Kompression reparieren", "Repair compression"),
    ppRecD: L2("Für stark komprimierte, matschige Videos: glättet Blockkanten und Rauschen in ruhigen Flächen, schärft echte Kanten nach, holt Mikrokontrast und Farbtiefe zurück und bricht Farbstreifen (Banding) mit feinem Dither auf.", "For heavily compressed, muddy videos: smooths block edges and noise in calm areas, re-sharpens real edges, brings back micro contrast and color depth and breaks up banding with fine dither."),
    ppNoGL: L2("Post Production braucht WebGL, das hier nicht verfügbar ist.", "Post production needs WebGL, which is not available here.")
  };
  function t(k) { return TX[k][lang]; }
  function fmt(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function canvasEl(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function tc(s, fine) {
    s = Math.max(0, s); var m = Math.floor(s / 60), r = s - m * 60;
    if (fine) { var f = Math.floor((r - Math.floor(r)) * 100); return m + ":" + String(Math.floor(r)).padStart(2, "0") + "." + String(f).padStart(2, "0"); }
    return m + ":" + String(Math.floor(r)).padStart(2, "0");
  }
  function sec(s) { var v = s.toFixed(s < 10 ? 1 : 0); return (lang === "de" ? v.replace(".", ",") : v) + " s"; }
  function rnd(seed, k, j) { var x = Math.sin(seed * 12.9898 + k * 78.233 + j * 37.719) * 43758.5453; return x - Math.floor(x); }
  function newSeed() { return Math.floor(Math.random() * 100000) + 1; }
  function noop() {}

  // ---------- Projekt (bleibt erhalten, solange die Seite offen ist) ----------
  var P = {
    clips: [], segs: [], slots: [null, null, null, null, null, null, null, null, null, null],
    sel: 0, selClip: 0, T: 0, nextId: 1, undo: [], redo: [],
    live: { anim: "turb", as: 1, ad: 0.45, mode: "cont" }, clipVol: 1, musicVol: 0.9, music: null,
    pps: 60, scroll: 0, ratio: "9:16", speed: 1,
    pp: { on: true, exp: 0, bri: 0, con: 0, hi: 0, sh: 0, blk: 0, sat: 0, vib: 0, tmp: 0, tnt: 0, cla: 0, shp: 0, dh: 0, vig: 0, grn: 0, rec: 0 },   // Post Production (v0.5), Regler −100…100
    fx: [], selFx: 0, fxKeys: {}, fxSet: {}, fxOpen: { dim: true }           // Effekt-Ebenen: { id, type, start, dur, seed } in Timeline-Zeit; fxSet: Regler je Effekt
  };
  var V = null, raf = 0;
  // Bildformate (Breite × Höhe des Exports). Clips werden wie bisher mit „Füllen“ oder „Einpassen“ hineingesetzt.
  var RATIOS = { "9:16": [1080, 1920], "16:9": [1920, 1080], "4:5": [1080, 1350], "1:1": [1080, 1080] }, RATIO_ORDER = ["9:16", "16:9", "4:5", "1:1"];
  function applyRatio() { var r = RATIOS[P.ratio] || RATIOS["9:16"]; OW = r[0]; OH = r[1]; }
  /* Layout-Wahl (seit v0.41): auto | quer | hoch, wird im Browser gemerkt */
  var LAYS = ["auto", "quer", "hoch"], layPref = "auto";
  try { var lp = window.localStorage.getItem("sf-layout"); if (LAYS.indexOf(lp) >= 0) layPref = lp; } catch (e) { /* ohne Speicher */ }
  function layMode() { return layPref === "auto" ? (OH > OW ? "hoch" : "quer") : layPref; }
  function applyLayout() {
    if (!V) return;
    V.root.classList.toggle("lay-hoch", layMode() === "hoch");
    V.root.querySelectorAll("[data-lay]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lay") === layPref)); });
  }
  function setLayout(k) {
    if (LAYS.indexOf(k) < 0) return; layPref = k;
    try { window.localStorage.setItem("sf-layout", k); } catch (e) { /* egal */ }
    applyLayout(); layoutStage();
  }
  function setRatio(k) {
    if (!RATIOS[k] || (V && V.exporting)) return;
    P.ratio = k; applyRatio();
    if (!V) return;
    V.hold.key = ""; V.pvOk = false;
    V.root.querySelectorAll("[data-ratio]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-ratio") === k)); });
    applyLayout(); layoutStage(); if (V.modal === "export") renderModal(true);
  }
  // Globale Clip-Geschwindigkeit (seit v0.4): 0,5× = Zeitlupe. Jeder Schnipsel merkt sich sein Tempo (sp). Beim Umstellen zeigen alle
  // Schnipsel weiter dasselbe Material, nur in neuem Tempo: ihre Länge in der Timeline ändert sich, Effekt-Ebenen und Abspielkopf wandern mit.
  var SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2];
  function spLabel(v) { var s = String(v); return (lang === "de" ? s.replace(".", ",") : s) + "×"; }
  function setSpeed(v) {
    if (SPEEDS.indexOf(v) < 0 || REC || (V && V.exporting) || v === P.speed) return;
    pushUndo(); stopPlay();
    var k = P.speed / v;
    P.segs.forEach(function (g) { g.dur = g.dur * spOf(g) / v; g.sp = v; });
    P.fx.forEach(function (f) { f.start *= k; f.dur *= k; });
    P.speed = v; layout(); P.T = Math.min(P.T * k, total());
    P.slots.forEach(function (id) { var c = id && clipById(id); if (c && c.vS) setRate(c.vS, v); });
    if (V) { V.root.querySelectorAll("[data-speed]").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.getAttribute("data-speed") === v)); }); renderAll(); note(fmt(t("speedSet"), { v: spLabel(v) })); }
  }
  var REC = null;                                     // laufender Live-Schnitt
  var PL = { on: false, T0: 0, wall: 0, ac: false, acT: 0, seg: null, el: null, msrc: null };
  var AC = null;

  function clipById(id) { for (var i = 0; i < P.clips.length; i++) if (P.clips[i].id === id) return P.clips[i]; return null; }
  function segById(id) { for (var i = 0; i < P.segs.length; i++) if (P.segs[i].id === id) return P.segs[i]; return null; }
  function slotOf(id) { return P.slots.indexOf(id); }
  function layoutList(list) { var s = 0; list.forEach(function (g) { g.start = s; s += g.dur; }); return s; }
  function layout() { layoutList(P.segs); }
  function total() { var n = P.segs.length; return n ? P.segs[n - 1].start + P.segs[n - 1].dur : 0; }
  function segAt(T, list) {
    list = list || P.segs;
    for (var i = 0; i < list.length; i++) if (T >= list[i].start && T < list[i].start + list[i].dur) return list[i];
    return null;
  }
  function mkSeg(clip, inp, dur, anim, key, seed) {
    return { id: P.nextId++, clip: clip, in: inp, dur: dur, sp: P.speed, anim: anim || "none", as: P.live.as, ad: P.live.ad, fit: "fill", key: key == null ? -1 : key, seed: seed || newSeed(), start: 0 };
  }
  function copySeg(g) { var o = {}; for (var k in g) o[k] = g[k]; return o; }

  // ---------- Rückgängig ----------
  function snap() { return JSON.stringify({ sp: P.speed, s: P.segs, f: P.fx, k: P.slots, c: P.clips.map(function (c) { return [c.id, c.pos, c.bound, c.done, c.used]; }) }); }
  function pushUndo() { P.undo.push(snap()); if (P.undo.length > 120) P.undo.shift(); P.redo = []; }
  function restore(str) {
    var o = JSON.parse(str);
    o.c.forEach(function (a) { var c = clipById(a[0]); if (c) { c.pos = a[1]; c.bound = a[2]; c.done = a[3]; c.used = a[4] || []; c.pre = null; } });
    P.segs = o.s.filter(function (g) { return clipById(g.clip); });
    P.fx = o.f || []; if (P.selFx && !fxById(P.selFx)) P.selFx = 0; P.speed = o.sp || 1;
    var old = P.slots.slice();
    P.slots = o.k.map(function (id) { return id && clipById(id) ? id : null; });
    old.forEach(function (id) { if (id && P.slots.indexOf(id) < 0) releaseS(clipById(id)); });
    P.slots.forEach(function (id) { if (id) prepS(clipById(id)); });
    layout(); if (P.sel && !segById(P.sel)) P.sel = 0;
    P.T = Math.min(P.T, total());
    renderAll();
  }
  function undo() { if (REC || !P.undo.length) return; stopPlay(); P.redo.push(snap()); restore(P.undo.pop()); }
  function redo() { if (REC || !P.redo.length) return; stopPlay(); P.undo.push(snap()); restore(P.redo.pop()); }

  // ---------- Video-Elemente ----------
  function mkVid(url) { var v = document.createElement("video"); v.src = url; v.preload = "auto"; v.playsInline = true; v.muted = true; v.preservesPitch = false; v.mozPreservesPitch = false; v.webkitPreservesPitch = false; return v; }   // Tonhöhe folgt dem Tempo wie im Export
  function spOf(g) { return g && g.sp || 1; }        // Geschwindigkeit eines Schnipsels (Quelle läuft sp-mal so schnell wie die Timeline)
  function setRate(el, sp) { if (el && Math.abs(el.playbackRate - sp) > 1e-3) { try { el.playbackRate = sp; } catch (e) {} } }
  /* v0.5: kleine Abweichungen zur Uhr nicht mehr per Seek (Bild steht kurz) korrigieren, sondern das Tempo leicht anpassen */
  function syncEl(el, want, sp) {
    var d = want - el.currentTime;
    if (Math.abs(d) > 0.6) { el.currentTime = want; setRate(el, sp); }
    else if (Math.abs(d) > 0.05) setRate(el, sp * (1 + clamp(d * 0.6, -0.06, 0.06)));
    else setRate(el, sp);
  }
  function setVol(el) { el.volume = clamp(P.clipVol, 0, 1); el.muted = P.clipVol <= 0; }
  var tLRU = [];
  function vT(c) {                                   // Element für die Timeline-Wiedergabe
    if (!c.vT) {
      c.vT = mkVid(c.url); tLRU.push(c);
      while (tLRU.length > 8) {
        var o = tLRU.find(function (x) { return x !== c && x.vT !== PL.el; }); if (!o) break;
        tLRU.splice(tLRU.indexOf(o), 1); o.vT.pause(); o.vT.removeAttribute("src"); o.vT.load(); o.vT = null;
      }
    }
    return c.vT;
  }
  function vS(c) {                                   // Element für die Live-Taste, wartet pausiert an der Zählerstelle
    if (!c.vS) {
      var el = mkVid(c.url); c.vS = el;
      el.addEventListener("loadedmetadata", function () {
        if (c.vS !== el) return;
        var p = REC && REC.cur && REC.cur.clip === c.id ? REC.cur.in + (P.T - REC.cur.t) * REC.cur.sp : c.pre ? c.pre.s : c.pos;
        el.currentTime = Math.min(p, Math.max(0, c.dur - 0.05));
      }, { once: true });
    }
    return c.vS;
  }
  function prepS(c) {
    if (!c) return; var el = vS(c);
    if (REC && REC.cur && REC.cur.clip === c.id) return;
    if (!c.pre || !gapAt(c, c.pre.s)) prepick(c);
    var p = c.pre ? c.pre.s : c.pos;
    if (el.readyState >= 1 && Math.abs(el.currentTime - p) > (P.live.mode === "rand" ? 0.04 : 0.25)) el.currentTime = Math.min(p, Math.max(0, c.dur - 0.05));
  }
  /* v0.5: das gerade verlassene Video erst kurz danach an die nächste Startstelle spulen, damit sein Seek nicht mit dem Start des neuen Videos um den Decoder streitet */
  function prepLater(c) {
    clearTimeout(c.prepT);
    c.prepT = setTimeout(function () { c.prepT = 0; if (V && !(REC && REC.cur && REC.cur.clip === c.id)) prepS(c); }, 350);
  }

  // ---------- Benutztes Material je Clip ----------
  // c.used: sortierte, zusammengeführte Bereiche [von, bis], die schon in einem Live-Schnitt waren.
  // Lücken unter MINGAP zählen als benutzt, sonst bleiben winzige Reste übrig, die nur noch Mini-Schnitte erzeugen.
  var MINGAP = 0.1, SNAP = 0.35;
  function addUsed(c, a, b) {
    if (b - a <= 0.0005) return;
    var u = c.used.concat([[a, b]]).sort(function (x, y) { return x[0] - y[0]; }), out = [];
    u.forEach(function (r) { var l = out[out.length - 1]; if (l && r[0] <= l[1] + 0.002) l[1] = Math.max(l[1], r[1]); else out.push([r[0], r[1]]); });
    c.used = out;
  }
  function gaps(c) {
    var g = [], p = 0;
    c.used.forEach(function (r) { if (r[0] - p >= MINGAP) g.push([p, r[0]]); p = Math.max(p, r[1]); });
    if (c.dur - p >= MINGAP) g.push([p, c.dur]);
    return g;
  }
  function freeTime(c) { return gaps(c).reduce(function (s, g) { return s + g[1] - g[0]; }, 0); }
  function gapAt(c, s) { var g = gaps(c); for (var i = 0; i < g.length; i++) if (s >= g[i][0] - 1e-3 && s < g[i][1] - 0.05) return g[i]; return null; }
  function pickStart(c) {
    var g = gaps(c), i; if (!g.length) return null;
    if (P.live.mode !== "rand") {                     // Weiterspielen: dort, wo zuletzt aufgehört wurde, sonst nächste Lücke
      for (i = 0; i < g.length; i++) if (c.pos >= g[i][0] - 1e-3 && c.pos < g[i][1] - 0.05) return { s: Math.max(c.pos, g[i][0]), e: g[i][1] };
      for (i = 0; i < g.length; i++) if (g[i][0] >= c.pos) return { s: g[i][0], e: g[i][1] };
      return { s: g[0][0], e: g[0][1] };
    }
    var r = Math.random() * freeTime(c);              // Random Time: zufällige Stelle, gewichtet nach Länge der Lücken
    for (i = 0; i < g.length; i++) {
      var L = g[i][1] - g[i][0];
      if (r <= L || i === g.length - 1) {
        var s = g[i][0] + Math.min(r, L), keep = Math.min(0.5, L);
        if (g[i][1] - s < keep) s = g[i][1] - keep;                // mindestens ein kurzes Stück abspielen
        if (s - g[i][0] < SNAP) s = g[i][0];                       // und keinen zu kleinen Rest vorne liegen lassen
        return { s: s, e: g[i][1] };
      }
      r -= L;
    }
    return null;
  }
  function prepick(c) { c.pre = pickStart(c); }
  function releaseS(c) { if (c && c.vS) { c.vS.pause(); c.vS.removeAttribute("src"); c.vS.load(); c.vS = null; } }
  function seekEl(v, tm) {
    return new Promise(function (res) {
      var done = false, fin = function () { if (done) return; done = true; v.removeEventListener("seeked", fin); clearTimeout(to); res(); };
      var to = setTimeout(fin, 3000);
      v.addEventListener("seeked", fin); v.currentTime = tm;
    });
  }

  // ---------- Bibliothek: Import, Vorschaubilder ----------
  function isVideo(f) { return /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name); }
  function isAudio(f) { return /^audio\//.test(f.type) || /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i.test(f.name); }
  function importFiles(files) {
    files = Array.prototype.slice.call(files || []);
    var aud = files.filter(function (f) { return isAudio(f) && !isVideo(f); });
    if (aud.length) loadMusic(aud[0]);
    var vids = files.filter(isVideo).sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }); });
    vids.forEach(function (f) {
      var c = { id: P.nextId++, name: f.name.replace(/\.[^.]+$/, ""), file: f, url: URL.createObjectURL(f), dur: 0, w: 0, h: 0, pos: 0, used: [], pre: null, bound: false, done: false, tiles: [], poster: "", bad: false, vT: null, vS: null };
      P.clips.push(c);
      var m = document.createElement("video"); m.preload = "metadata"; m.muted = true; m.src = c.url;
      m.onloadedmetadata = function () {
        c.dur = isFinite(m.duration) ? m.duration : 0; c.w = m.videoWidth; c.h = m.videoHeight;
        m.removeAttribute("src"); m.load();
        if (!c.dur || !c.w) { c.bad = true; note(fmt(t("bad"), { n: c.name })); renderLib(); return; }
        autoFill(true); renderAll(); TQ.push(c); runTQ();
      };
      m.onerror = function () { c.bad = true; note(fmt(t("bad"), { n: c.name })); renderLib(); };
    });
    renderLib();
  }
  var TQ = [], tqBusy = false;
  async function runTQ() {
    if (tqBusy) return; tqBusy = true;
    while (TQ.length) { var c = TQ.shift(); try { await makeThumbs(c); } catch (e) {} if (V) { renderLib(); renderPads(); } }
    tqBusy = false;
  }
  function coverDraw(x, src, sw, sh, w, h) { var k = Math.max(w / sw, h / sh), dw = sw * k, dh = sh * k; x.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh); }
  async function makeThumbs(c) {
    if (!clipById(c.id)) return;
    var v = mkVid(c.url);
    await new Promise(function (res) { v.onloadeddata = res; v.onerror = res; setTimeout(res, 15000); });
    if (!v.videoWidth) return;
    var pc = canvasEl(96, 128); await seekEl(v, Math.min(c.dur * 0.1, 0.6)); coverDraw(pc.getContext("2d"), v, v.videoWidth, v.videoHeight, 96, 128);
    c.poster = pc.toDataURL("image/jpeg", 0.8);
    if (V) { renderLib(); renderPads(); }
    var n = clamp(Math.ceil(c.dur / 2), 4, 24), tiles = [];
    for (var i = 0; i < n; i++) {
      if (!clipById(c.id)) break;
      var tm = Math.min(c.dur - 0.05, (i + 0.5) / n * c.dur);
      await seekEl(v, tm);
      var cv = canvasEl(54, 72); coverDraw(cv.getContext("2d"), v, v.videoWidth, v.videoHeight, 54, 72);
      tiles.push({ t: tm, cv: cv });
    }
    c.tiles = tiles;
    v.removeAttribute("src"); v.load();
  }
  function removeClip(id) {
    if (P.segs.some(function (g) { return g.clip === id; })) { note(t("inUse")); return; }
    var c = clipById(id); if (!c) return;
    var k = slotOf(id); if (k >= 0) P.slots[k] = null;
    releaseS(c); if (c.vT) { c.vT.pause(); c.vT.removeAttribute("src"); c.vT.load(); c.vT = null; }
    var li = tLRU.indexOf(c); if (li >= 0) tLRU.splice(li, 1);
    P.clips.splice(P.clips.indexOf(c), 1); URL.revokeObjectURL(c.url);
    if (P.selClip === id) P.selClip = 0;
    renderAll();
  }

  // ---------- Live-Tasten ----------
  function nextFree(inOrder) {
    for (var i = 0; i < P.clips.length; i++) {
      var c = P.clips[i];
      if (inOrder && !c.dur && !c.bad) return null;            // beim Import auf ältere Clips warten, damit die Reihenfolge stimmt
      if (c.dur && !c.bad && !c.bound && !c.done && slotOf(c.id) < 0) return c;
    }
    return null;
  }
  function assign(k, id) {
    var c = clipById(id); if (!c || !c.dur) return false;
    if (REC && REC.cur && (REC.cur.slot === k || REC.cur.clip === id)) return false;   // laufenden Clip nicht umlegen
    var old = slotOf(id); if (old >= 0 && old !== k) P.slots[old] = null;
    var prev = P.slots[k]; if (prev && prev !== id) releaseS(clipById(prev));
    P.slots[k] = id; c.bound = true;
    if (c.done || !gaps(c).length) { c.pos = 0; c.used = []; c.done = false; }
    c.pre = null; prepS(c); return true;
  }
  function autoFill(quiet) {
    var n = 0;
    KEY_ORDER.forEach(function (k) { if (P.slots[k]) return; var c = nextFree(quiet); if (c && assign(k, c.id)) n++; });
    if (!quiet) note(n ? fmt(t("filled"), { n: n }) : t("noFree"));
    return n;
  }
  function resetCounters() {
    if (REC) return; pushUndo();
    P.clips.forEach(function (c) { c.pos = 0; c.used = []; c.pre = null; c.done = false; c.bound = slotOf(c.id) >= 0; });
    P.slots.forEach(function (id) { if (id) prepS(clipById(id)); });
    note(t("resetDone")); renderAll();
  }

  function setMode(m) {
    P.live.mode = m;
    P.slots.forEach(function (id) { var c = id && clipById(id); if (c) { c.pre = null; prepS(c); } });
    renderSide();
  }
  function liveHit(k, evT) {
    if (V && V.exporting) return;
    var id = P.slots[k];
    if (!id) { flashPad(k, true); note(fmt(t("keyEmpty"), { k: k })); return; }
    var wasOn = PL.on;
    if (!PL.on) startPlay(true);
    var now = performance.now(), T = clock(now);
    /* v0.5: kam der Tastendruck verspätet an (Seite war kurz beschäftigt), liegt der Schnitt trotzdem dort, wo du gedrückt hast */
    if (wasOn && REC && evT != null && evT > 0 && evT <= now) { T -= Math.min(0.5, (now - evT) / 1000); T = Math.max(T, REC.t0, REC.cur ? REC.cur.t + 0.02 : REC.t0); }
    if (!REC) {
      pushUndo();
      if (PL.el) PL.el.pause();
      PL.seg = null; PL.el = null;
      REC = { t0: T, segs: [], cur: null, pre: 0 };
      P.sel = 0;
    } else closeCur(T);
    openCur(k, T);
    padsOn(); flashPad(k, false); updateBar();
  }
  function openCur(k, T) {
    var c = clipById(P.slots[k]), el = vS(c), g0 = c.pre && gapAt(c, c.pre.s);
    var pk = g0 ? { s: c.pre.s, e: g0[1] } : pickStart(c);
    if (!pk) pk = { s: Math.max(0, c.dur - MINGAP), e: c.dur };
    c.pre = null; clearTimeout(c.prepT); c.prepT = 0;
    if (el.readyState >= 1 && Math.abs(el.currentTime - pk.s) > 0.25) el.currentTime = pk.s;
    setVol(el); setRate(el, P.speed); var pr = el.play(); if (pr) pr.catch(noop);
    var an = P.live.anim === "rand" ? (Math.random() < 0.5 ? "turb" : "judder") : P.live.anim;
    REC.cur = { slot: k, clip: c.id, in: pk.s, end: c.dur, t: T, anim: an, seed: newSeed(), sp: P.speed };   /* v0.5: läuft bis zum Dateiende weiter, auch über schon benutztes Material (kein Selbst-Springen mehr) */
    REC.pre = 0;
  }
  function closeCur(T) {
    var cur = REC && REC.cur; if (!cur) return;
    var c = clipById(cur.clip), d = Math.min(T - cur.t, (cur.end - cur.in) / cur.sp);   // d in Timeline-Sekunden
    if (d > 0.001) { var g = mkSeg(c.id, cur.in, d, cur.anim, cur.slot, cur.seed); g.sp = cur.sp; REC.segs.push(g); }
    addUsed(c, cur.in, cur.in + Math.max(0, d) * cur.sp);
    c.pos = Math.min(c.dur, cur.in + Math.max(0, d) * cur.sp);
    REC.cur = null;
    if (c.vS) { c.vS.pause(); prepLater(c); }         // kurz danach an die nächste Startstelle spulen
  }
  function curSeg(T) {
    var cur = REC.cur; if (!cur) return null;
    return { id: -1, clip: cur.clip, in: cur.in, dur: Math.max(0.001, T - cur.t), sp: cur.sp, anim: cur.anim, as: P.live.as, ad: P.live.ad, fit: "fill", key: cur.slot, seed: cur.seed, start: 0, live: true };
  }
  function liveTick(T) {
    var cur = REC.cur; if (!cur) return;
    var c = clipById(cur.clip), el = c.vS, rest = cur.end - (cur.in + (T - cur.t) * cur.sp);
    if (freeTime(c) - (T - cur.t) * cur.sp < 3 && !REC.pre) { var nf = nextFree(); if (nf) vS(nf); REC.pre = 1; }   // Nachrücker schon mal laden
    if (rest <= 0.03) {
      var tEnd = cur.t + (cur.end - cur.in) / cur.sp, k = cur.slot, name = c.name;
      closeCur(tEnd);
      if (gaps(c).length) { openCur(k, tEnd); padsOn(); return; }   // Dateiende, Clip hat noch freies Material: dorthin springen
      c.done = true; c.pos = c.dur;
      P.slots[k] = null; releaseS(c);
      var nc = nextFree();
      if (!nc) { note(fmt(t("keyFreed"), { k: k, a: name }) + " " + t("noMore")); stopPlay(tEnd); return; }
      assign(k, nc.id); note(fmt(t("swapped"), { k: k, a: name, b: nc.name }));
      openCur(k, tEnd); renderAll();
      return;
    }
    if (el && el.readyState >= 2 && !el.seeking && !el.paused) syncEl(el, cur.in + (T - cur.t) * cur.sp, cur.sp);   // Bild an die Uhr binden
  }
  function cutBefore(list, t0) {
    var out = [];
    list.forEach(function (g) {
      if (g.start + g.dur <= t0 + 1e-6) out.push(copySeg(g));
      else if (g.start < t0 - 1e-6) { var a = copySeg(g); a.dur = t0 - g.start; out.push(a); }
    });
    return out;
  }
  function cutAfter(list, t1) {
    var out = [];
    list.forEach(function (g) {
      if (g.start >= t1 - 1e-6) out.push(copySeg(g));
      else if (g.start + g.dur > t1 + 1e-6) { var b = copySeg(g), cut = t1 - g.start; b.in += cut * spOf(g); b.dur -= cut; b.anim = "none"; b.id = P.nextId++; b.seed = newSeed(); out.push(b); }
    });
    return out;
  }
  function finishRec(T) {
    if (!REC) return;
    closeCur(T);
    var D = REC.segs.reduce(function (s, g) { return s + g.dur; }, 0);
    P.segs = cutBefore(P.segs, REC.t0).concat(REC.segs, cutAfter(P.segs, REC.t0 + D));
    layout();
    var n = REC.segs.length;
    P.T = Math.min(REC.t0 + D, total());
    REC = null;
    P.slots.forEach(function (id) { if (id) prepS(clipById(id)); });
    if (n) note(fmt(t("takeDone"), { n: n, d: sec(D) }));
    renderAll();
  }
  function displaySegs() {
    if (!REC) return P.segs;
    var list = cutBefore(P.segs, REC.t0).concat(REC.segs);
    var cs = curSeg(P.T); if (cs) list.push(cs);
    var D = REC.segs.reduce(function (s, g) { return s + g.dur; }, 0) + (cs ? cs.dur : 0);
    list = list.concat(cutAfter(P.segs, REC.t0 + D).map(function (g) { g.ghost = true; return g; }));
    layoutList(list); return list;
  }

  // ---------- Uhr und Wiedergabe ----------
  function ac() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
    if (AC && AC.state === "suspended") AC.resume().catch(noop);
    return AC;
  }
  function lat() { return AC ? (AC.outputLatency || 0) + (AC.baseLatency || 0) : 0; }
  function clock(now) {
    if (!PL.on) return P.T;
    if (PL.ac && AC && AC.state === "running") return PL.T0 + Math.max(0, AC.currentTime - PL.acT - lat());
    return PL.T0 + (now - PL.wall) / 1000;
  }
  function startClock(T) {
    PL.T0 = T; PL.wall = performance.now(); PL.seg = null;
    stopMusicSrc();
    var a = ac();
    PL.ac = !!(a && a.state === "running");
    if (a) {
      PL.acT = a.currentTime + 0.03;
      var m = P.music;
      if (m && m.buf && T < m.buf.duration) {
        var s = a.createBufferSource(), g = a.createGain(); s.buffer = m.buf; g.gain.value = P.musicVol;
        s.connect(g); g.connect(a.destination); s.start(PL.acT, T); PL.msrc = s; PL.mgain = g;
      }
      if (!PL.ac) { var tries = 0, chk = function () { if (!PL.on) return; if (a.state === "running") PL.ac = true; else if (tries++ < 40) setTimeout(chk, 25); }; setTimeout(chk, 25); }
    }
  }
  function stopMusicSrc() { if (PL.msrc) { try { PL.msrc.stop(); } catch (e) {} PL.msrc.disconnect(); PL.msrc = null; } }
  function startPlay(live) {
    if (PL.on) return;
    if (!live && P.segs.length && P.T >= total() - 0.02) P.T = 0;
    PL.on = true; PL.el = null;
    startClock(P.T);
    updateBar();
  }
  function pauseAll() {
    P.clips.forEach(function (c) { if (c.vT && !c.vT.paused) c.vT.pause(); if (c.vS && !c.vS.paused) c.vS.pause(); });
  }
  function stopPlay(Tend) {
    if (!PL.on) return;
    var T = Tend != null ? Tend : clock(performance.now());
    fxReleaseAll(T);
    PL.on = false; stopMusicSrc(); pauseAll();
    if (REC) finishRec(T); else P.T = clamp(T, 0, total());
    PL.seg = null; PL.el = null;
    updateBar(); renderPads();
  }
  function togglePlay() { if (PL.on) stopPlay(); else if (P.segs.length) startPlay(); else note(t("stageEmpty")); }
  function seekTo(T) {
    if (REC) return;
    P.T = clamp(T, 0, total());
    if (PL.on) { pauseAll(); startClock(P.T); }
  }
  function timelineTick(T) {
    var s = segAt(T); if (!s) return;
    var c = clipById(s.clip), el = vT(c), want = s.in + (T - s.start) * spOf(s);
    if (PL.seg !== s.id) {
      if (PL.el && PL.el !== el) PL.el.pause();
      PL.seg = s.id; PL.el = el;
      if (Math.abs(el.currentTime - want) > 0.06) el.currentTime = want;
      setVol(el); setRate(el, spOf(s)); var pr = el.play(); if (pr) pr.catch(noop);
    } else if (el.readyState >= 2 && !el.seeking && !el.paused) syncEl(el, want, spOf(s));
    var i = P.segs.indexOf(s), nx = P.segs[i + 1];
    if (nx && nx.clip !== s.clip && T > nx.start - 1) {                // nächsten Clip vorspulen
      var ne = vT(clipById(nx.clip));
      if (ne.paused && !ne.seeking && ne.readyState >= 1 && Math.abs(ne.currentTime - nx.in) > 0.05) ne.currentTime = nx.in;
    }
  }
  function srcTimeFor(g, tt) { return g.in + (g.anim === "judder" && tt < g.ad ? Math.floor(tt * JF) / JF : tt) * spOf(g); }
  function stillTick() {
    var s = segAt(P.T) || (P.segs.length && P.T >= total() - 1e-6 ? P.segs[P.segs.length - 1] : null);
    if (!s) return;
    var el = vT(clipById(s.clip)), want = Math.min(srcTimeFor(s, P.T - s.start), s.in + s.dur * spOf(s) - 0.02);
    if (el.readyState >= 1 && !el.seeking && Math.abs(el.currentTime - want) > 0.015) el.currentTime = want;
  }

  // ---------- Animationen ----------
  var NONE = { dx: 0, dy: 0, r: 0, s: 1, g: 0 };
  function animAt(g, tt, W, H) {
    if (!g || g.anim === "none" || tt < 0 || tt >= g.ad) return NONE;
    var p = tt / g.ad, e = (1 - p) * (1 - p), A = g.as, sd = g.seed % 1000, o = { dx: 0, dy: 0, r: 0, s: 1, g: 0 };
    if (g.anim === "turb") {               // weiche, chaotische Kamerabewegung mit Zoom und Bewegungsunschärfe
      o.dx = W * 0.06 * A * e * (Math.sin(tt * 31 + sd) * 0.6 + Math.sin(tt * 53 + sd * 1.7) * 0.4);
      o.dy = H * 0.032 * A * e * (Math.sin(tt * 37 + sd * 2.3) * 0.6 + Math.sin(tt * 61 + sd * 0.9) * 0.4);
      o.r = 0.055 * A * e * Math.sin(tt * 27 + sd * 3.1);
      o.s = 1 + 0.16 * A * e; o.g = Math.min(1, e * A);
    } else if (g.anim === "judder") {      // harte Stöße im 15er-Takt, das Bild stottert dazu im 12er-Takt
      var k = Math.floor(tt * 15);
      o.dx = W * 0.065 * A * e * (rnd(sd, k, 1) * 2 - 1);
      o.dy = H * 0.036 * A * e * (rnd(sd, k, 2) * 2 - 1);
      o.r = 0.04 * A * e * (rnd(sd, k, 3) * 2 - 1);
      o.s = 1 + 0.1 * A * e;
    } else if (g.anim === "punch") {
      o.s = 1 + 0.32 * A * Math.pow(1 - p, 3);
    } else if (g.anim === "shake") {
      o.dx = W * 0.045 * A * e * Math.sin(tt * 70 + sd);
      o.dy = H * 0.012 * A * e * Math.sin(tt * 93 + sd);
    }
    return o;
  }
  function placeImg(x, W, H, src, sw, sh, fit, o) {
    var cover = fit !== "fit";
    var ov = cover ? 1 + Math.max(2 * Math.abs(o.dx) / W, 2 * Math.abs(o.dy) / H) + 1.9 * Math.abs(o.r) : 1;
    var k = cover ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh), dw = sw * k, dh = sh * k, sc = o.s * ov;
    x.save(); x.translate(W / 2 + o.dx, H / 2 + o.dy); if (o.r) x.rotate(o.r); x.scale(sc, sc);
    x.drawImage(src, -dw / 2, -dh / 2, dw, dh); x.restore();
  }
  function drawSeg(x, W, H, src, sw, sh, g, tt, hold) {
    var fit = g.fit || "fill";
    if (hold && g.anim === "judder" && tt >= 0 && tt < g.ad) {        // Vorschau: Bild im 12er-Takt festhalten
      var key = g.id + ":" + g.seed + ":" + Math.floor(tt * JF);
      if (hold.cv.width !== W || hold.cv.height !== H) { hold.cv.width = W; hold.cv.height = H; hold.key = ""; }
      if (hold.key !== key) { var hx = hold.cv.getContext("2d"); hx.fillStyle = "#000"; hx.fillRect(0, 0, W, H); placeImg(hx, W, H, src, sw, sh, fit, NONE); hold.key = key; }
      src = hold.cv; sw = W; sh = H; fit = "fill";
    }
    var o = animAt(g, tt, W, H);
    placeImg(x, W, H, src, sw, sh, fit, o);
    if (o.g > 0.02) {
      x.globalAlpha = 0.32 * o.g; placeImg(x, W, H, src, sw, sh, fit, animAt(g, tt - 1 / 60, W, H));
      x.globalAlpha = 0.18 * o.g; placeImg(x, W, H, src, sw, sh, fit, animAt(g, tt - 2 / 60, W, H));
      x.globalAlpha = 1;
    }
  }


  // ---------- GPU-Effekte (WebGL, seit v0.3) ----------
  // Dimension und Splitter rechnen als Shader: Jeder Bildpunkt des fertigen Bildes holt sich seine Farbe genau einmal aus dem
  // aktuellen Bild. Es wird nichts verkleinert kopiert, die Kosten hängen nur von der Bildschirm- bzw. Export-Auflösung ab.
  // Eine gemeinsame WebGL-Leinwand, die nur wächst (Vorschau und Export wechseln sich so nicht ständig mit Neuanlegen ab).
  var GLX = null;
  var GLSL_HEAD = "precision highp float;uniform sampler2D u_tex;uniform vec2 u_res;uniform float u_t;uniform float u_seed;" +
    "float hash(vec2 p,float s){vec3 p3=fract(vec3(p.xyx+s*0.61803)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}" +
    "float vnoise(vec2 p,float s){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i,s),hash(i+vec2(1.,0.),s),f.x),mix(hash(i+vec2(0.,1.),s),hash(i+vec2(1.,1.),s),f.x),f.y);}" +
    "float fbm(vec2 p,float s,int oct){float t=0.,a=.5,n=0.;for(int i=0;i<4;i++){if(i>=oct)break;t+=a*vnoise(p,s+float(i)*17.);n+=a;p*=2.;a*=.5;}return t/n;}" +
    "vec2 mr(vec2 u){return 1.-abs(1.-mod(u,2.));}" +
    "vec4 px(vec2 q){return texture2D(u_tex,mr(q/u_res));}" +
    "vec2 P0(){return vec2(gl_FragCoord.x,u_res.y-gl_FragCoord.y);}";
  // Dimension = Polymerge aus Pixellab (Form aus Collage-Teilen), zusätzlich bewegen und verformen sich Form und Teile organisch
  var GLSL_DIM = GLSL_HEAD + "uniform float u_mode,u_p,u_Rs,u_cs,u_src,u_ell,u_n,u_swirl,u_warp,u_wf,u_vein,u_ns,u_cseed,u_mv;uniform vec2 u_C,u_rot,u_fxy;" +
    "float sdTri(vec2 p,float r){float k=sqrt(3.);p.y=-p.y;p.x=abs(p.x)-r;p.y=p.y+r/k;if(p.x+k*p.y>0.)p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.;p.x-=clamp(p.x,-2.*r,0.);return -length(p)*sign(p.y);}" +
    "void main(){vec2 P=P0();vec4 base=texture2D(u_tex,P/u_res);float tm=u_t*(.35+u_mv*1.1),mv=u_mv;" +
    "float Rs=u_Rs*(1.+.07*mv*sin(tm*1.3));vec2 e=P-u_C-vec2(sin(tm*.41),cos(tm*.37))*Rs*.06*mv;" +
    "float dx=e.x*u_rot.x+e.y*u_rot.y,dy=(-e.x*u_rot.y+e.y*u_rot.x)*u_ell;vec2 w=vec2(dx,dy),dr=vec2(tm*.23,-tm*.19)*mv;" +
    "float wp=u_warp+.12*mv;if(wp>0.){w.x+=wp*Rs*(fbm(vec2(dx,dy)/Rs*u_wf+vec2(3.1,0.)+dr,u_ns,3)-.5)*2.;w.y+=wp*Rs*(fbm(vec2(dx,dy)/Rs*u_wf+vec2(0.,7.7)-dr,u_ns+3.,3)-.5)*2.;}" +
    "float sd;vec2 q=w;" +
    "if(u_mode<.5)sd=length(w)-Rs;else if(u_mode<1.5)sd=sdTri(w,Rs*.86);" +
    "else if(u_mode<2.5){vec2 uv=w/Rs+dr*.5;float r1=1.-abs(2.*fbm(vec2(uv.x*u_fxy.x*(1.+u_p)+11.,uv.y*u_fxy.y*(1.+u_p)),u_ns+21.,4)-1.);" +
    "float r2=1.-abs(2.*fbm(vec2(uv.x*u_fxy.x*2.3+5.,uv.y*u_fxy.y*2.3+2.),u_ns+37.,3)-1.);float val=max(r1,r2*(.86+u_p*.08))-length(vec2(w.x,w.y*.8))/Rs*.3;sd=(u_vein-val)*Rs*.35;}" +
    "else{float nv=fbm(w/Rs*(1.4+u_p*1.6)+dr*.5,u_ns,4)-length(w)/Rs*.5;sd=(.16-nv)*Rs*.6;}" +
    "if(sd>1.2){gl_FragColor=base;return;}" +
    "if(u_mode<1.5){float r=length(w),sec=6.2831853/(u_mode<.5?u_n:3.),a=atan(w.y,w.x)+(u_swirl+.5*mv*sin(tm*.7))*r/Rs;a=mod(a,sec);a=abs(a-sec/2.);q=r*vec2(cos(a),sin(a));}" +
    "vec2 gc=floor(q/u_cs);float d1=1e30;vec2 b=vec2(0.),bi=vec2(0.);" +
    "for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=gc+vec2(float(i),float(j));float h1=hash(g,u_cseed),h2=hash(g,u_cseed+1.);" +
    "vec2 sp=(g+.5+(vec2(h1,h2)-.5)*.85+.28*mv*vec2(sin(tm*1.3+h1*6.28),cos(tm*1.1+h2*6.28)))*u_cs;vec2 dd=q-sp;float d=dot(dd,dd);if(d<d1){d1=d;b=sp;bi=g;}}" +
    "float an=(hash(bi,u_cseed+3.)*2.-1.)*3.14159*(.4+u_p*.6)+.25*mv*sin(tm*.9+hash(bi,u_cseed+8.)*6.28),cA=cos(an),sA=sin(an);" +
    "float mir=hash(bi,u_cseed+4.)<.5?-1.:1.,scl=1.+(hash(bi,u_cseed+7.)-.5)*u_p*1.4;vec2 l=q-b;vec2 uv2=vec2((l.x*cA-l.y*sA)*mir,l.x*sA+l.y*cA)*scl;" +
    "vec2 of=(vec2(hash(bi,u_cseed+5.),hash(bi,u_cseed+6.))-.5)*u_src*(.3+u_p);vec4 col=px(u_res*.5+of+uv2*(u_src/u_cs));" +
    "gl_FragColor=mix(base,col,clamp(.5-sd/1.2,0.,1.));}";
  // Splitter = Fragments aus Pixellab, aber mit Dynamik: ein Quadtree teilt große Zellen zufällig in immer kleinere,
  // darin Voronoi-Splitter. Viele kleine, wenige große. Jedes Teil zeigt eine gedrehte, gespiegelte Kopie des Bildausschnitts.
  // Splitter = Fragments aus Pixellab, aber mit Dynamik: grobe Voronoi-Splitter, von denen ein Teil zufällig in feinere zerfällt
  // (bis zu vier Stufen). Alle Kanten bleiben Scherbenkanten, viele kleine, wenige große. Jedes Teil zeigt eine gedrehte,
  // gespiegelte Kopie des Bildausschnitts.
  var GLSL_SPL = GLSL_HEAD + "uniform float u_S0,u_split,u_src,u_rot,u_sc,u_seam,u_mir,u_mv;" +
    "void vor(vec2 P,float s,float ks,out vec2 b,out vec2 bi,out float e){vec2 gc=floor(P/s);float d1=1e30,d2=1e30;b=vec2(0.);bi=vec2(0.);" +
    "for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=gc+vec2(float(i),float(j));vec2 sp=(g+.5+(vec2(hash(g,ks),hash(g,ks+1.))-.5)*.9)*s;vec2 dd=P-sp;float d=dot(dd,dd);" +
    "if(d<d1){d2=d1;d1=d;b=sp;bi=g;}else if(d<d2)d2=d;}e=sqrt(d2)-sqrt(d1);}" +
    "void main(){vec2 P=P0();float s=u_S0,ks=u_seed,em=1e30,e;vec2 b,bi;" +
    "for(int L=0;L<4;L++){ks=u_seed+float(L)*31.;vor(P,s,ks,b,bi,e);em=min(em,e);if(L<3&&hash(bi,ks+11.)<u_split*(L==0?.9:1.)){s*=.42;}else break;}" +
    "float tm=u_t*(.4+u_mv),a=(hash(bi,ks+3.)*2.-1.)*3.14159*u_rot+.3*u_mv*sin(tm+hash(bi,ks+9.)*6.28),cA=cos(a),sA=sin(a);" +
    "float m=(u_mir>.5&&hash(bi,ks+4.)<.5)?-1.:1.;vec2 l=P-b;vec2 uv=vec2((l.x*cA-l.y*sA)*m,l.x*sA+l.y*cA);" +
    "vec2 of=(vec2(hash(bi,ks+5.),hash(bi,ks+6.))-.5)*u_sc*u_src*1.5+u_mv*u_src*.12*vec2(sin(tm*.8+hash(bi,ks+7.)*6.28),cos(tm*.7+hash(bi,ks+8.)*6.28));" +
    "vec4 col=px(u_res*.5+of+uv*(u_src/s));" +
    "if(u_seam>0.&&em<u_seam){float k=1.-em/u_seam;col.rgb*=1.-k*k*.85;}" +
    "gl_FragColor=vec4(col.rgb,1.);}";
  function glGet() {
    if (GLX) return GLX.ok ? GLX : null;
    GLX = { ok: false, prog: {} };
    try {
      var cv = document.createElement("canvas"); cv.width = cv.height = 2;
      var gl = cv.getContext("webgl", { premultipliedAlpha: false, alpha: false, antialias: false, preserveDrawingBuffer: true });
      if (!gl) return null;
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      GLX = { ok: true, cv: cv, gl: gl, tex: tex, buf: buf, prog: {} };
      cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); GLX = null; });
      return GLX;
    } catch (e) { return null; }
  }
  function glProg(G, key, fsrc) {
    if (G.prog[key]) return G.prog[key];
    var gl = G.gl, sh = function (type, src) { var o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fsrc));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    var o = { pr: pr, a: gl.getAttribLocation(pr, "a"), u: {} };
    G.prog[key] = o; return o;
  }
  // Bild von x durch den Shader schicken und das Ergebnis zurück auf x zeichnen
  function glFx(x, W, H, key, fsrc, uni) {
    var G = glGet(); if (!G) return;
    var gl = G.gl, P2;
    try { P2 = glProg(G, key, fsrc); } catch (e) { if (window.console) console.warn("SkapeForm-Effekt", key, e); G.prog[key] = null; return; }
    if (G.cv.width < W || G.cv.height < H) { G.cv.width = Math.max(G.cv.width, W); G.cv.height = Math.max(G.cv.height, H); }
    gl.viewport(0, 0, W, H); gl.useProgram(P2.pr);
    gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x.canvas);
    var U = function (n) { if (!(n in P2.u)) P2.u[n] = gl.getUniformLocation(P2.pr, n); return P2.u[n]; };
    gl.uniform1i(U("u_tex"), 0); gl.uniform2f(U("u_res"), W, H);
    Object.keys(uni).forEach(function (n) {
      var v = uni[n], l = U(n); if (!l) return;
      if (v && v.fv) gl.uniform1fv(l, new Float32Array(v.fv)); else if (v && v.f3) gl.uniform3fv(l, new Float32Array(v.f3));
      else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]); else if (v.length === 2) gl.uniform2f(l, v[0], v[1]); else gl.uniform1f(l, v);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
    gl.enableVertexAttribArray(P2.a); gl.vertexAttribPointer(P2.a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    x.drawImage(G.cv, 0, G.cv.height - H, W, H, 0, 0, W, H); x.restore();
  }

  // Mirror: Spiegel als Linie (eine Seite spiegelt die andere) oder als Form (Kreis, Dreieck, Viereck), innen gespiegelt.
  var GLSL_MIR = GLSL_HEAD + "uniform float u_shape,u_flip,u_size,u_edge,u_side;uniform vec2 u_c,u_rot;uniform vec3 u_ec;" +
    "float sdTri(vec2 p,float r){float k=sqrt(3.);p.y=-p.y;p.x=abs(p.x)-r;p.y=p.y+r/k;if(p.x+k*p.y>0.)p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.;p.x-=clamp(p.x,-2.*r,0.);return -length(p)*sign(p.y);}" +
    "void main(){vec2 P=P0(),d=P-u_c;vec2 l=vec2(d.x*u_rot.x+d.y*u_rot.y,-d.x*u_rot.y+d.y*u_rot.x);vec2 q=l;float sd;" +
    "if(u_shape<.5){float v=u_flip<.5?l.x:l.y;v*=u_side;sd=v;if(v<0.){if(u_flip<.5)q.x=-q.x;else q.y=-q.y;}}" +
    "else{if(u_shape<1.5)sd=length(l)-u_size;else if(u_shape<2.5)sd=sdTri(l,u_size*.9);else{vec2 a=abs(l)-vec2(u_size);sd=length(max(a,0.))+min(max(a.x,a.y),0.);}" +
    "if(sd<0.){if(u_flip<.5||u_flip>1.5)q.x=-q.x;if(u_flip>.5)q.y=-q.y;}}" +
    "vec2 w=u_c+vec2(q.x*u_rot.x-q.y*u_rot.y,q.x*u_rot.y+q.y*u_rot.x);vec4 c=sd<0.?px(w):texture2D(u_tex,P/u_res);" +
    "if(u_edge>0.&&abs(sd)<u_edge)c.rgb=mix(c.rgb,u_ec,clamp(1.-abs(sd)/u_edge,0.,1.)*.9);gl_FragColor=vec4(c.rgb,1.);}";
  // Film Grain / Noise: Korn je Bildpunkt, wechselt mit eigener Bildrate. Typen: Film (weich, in den Mitten), Farbe, Digital, Grob.
  var GLSL_GRN = GLSL_HEAD + "uniform float u_type,u_amt,u_size,u_chroma,u_fr,u_dust,u_fade,u_vig;" +
    "float g3(vec2 p,float s){return (hash(p,s)+hash(p,s+1.7)+hash(p,s+3.1))/1.5-1.;}" +
    "void main(){vec2 P=P0();vec3 c=texture2D(u_tex,P/u_res).rgb;float fr=floor(u_t*u_fr),sd=u_seed+fr*7.13;vec2 g=P/u_size;" +
    "float lum=dot(c,vec3(.2126,.7152,.0722)),mid=.35+2.6*lum*(1.-lum);vec3 n;" +
    "if(u_type<.5){float a=(vnoise(g,sd)+vnoise(g*1.9+3.,sd+5.)*.6)/1.6*2.-1.;n=vec3(a)+u_chroma*vec3(vnoise(g,sd+11.)-.5,vnoise(g,sd+13.)-.5,vnoise(g,sd+17.)-.5)*1.4;n*=mid;}" +
    "else if(u_type<1.5){n=vec3(g3(floor(g),sd),g3(floor(g),sd+5.),g3(floor(g),sd+9.))*mix(.5,1.,u_chroma);n=mix(vec3(dot(n,vec3(.333))),n,.6+.4*u_chroma)*mid;}" +
    "else if(u_type<2.5){vec2 cg=floor(g);n=vec3(hash(cg,sd),hash(cg,sd+2.),hash(cg,sd+4.))*2.-1.;n=mix(vec3(n.r),n,u_chroma);}" +
    "else{float a=(vnoise(g*.35,sd)*2.-1.)*1.4+(hash(floor(g),sd)-.5)*.6;n=vec3(a)+u_chroma*vec3(vnoise(g*.35,sd+3.)-.5,0.,vnoise(g*.35,sd+7.)-.5);n*=mid;}" +
    "c+=n*u_amt*.42;" +
    "if(u_dust>0.){float cs=u_res.y*.05;vec2 dc=floor(P/cs);float h=hash(dc,sd+21.);if(h<u_dust*.08){vec2 cp=(dc+vec2(hash(dc,sd+22.),hash(dc,sd+23.)))*cs;float r=cs*(.04+.12*hash(dc,sd+24.));" +
    "float k=smoothstep(r,r*.4,length(P-cp));c=mix(c,vec3(hash(dc,sd+25.)<.7?.05:.95),k*.8);}" +
    "float sx=hash(vec2(fr,1.),u_seed+31.)*u_res.x;if(hash(vec2(fr,2.),u_seed)<u_dust*.5){float k=smoothstep(1.5,0.,abs(P.x-sx-sin(P.y*.02+fr)*3.));c=mix(c,vec3(.85),k*.5);}}" +
    "c=mix(c,vec3(.12)+c*.88,u_fade);" +
    "if(u_vig>0.){vec2 v=(P/u_res-.5)*vec2(u_res.x/u_res.y,1.);c*=1.-u_vig*smoothstep(.25,.95,length(v)*1.2);}" +
    "gl_FragColor=vec4(clamp(c,0.,1.),1.);}";
  // Color Transform: sechs Farbbereiche (Rot, Gelb, Grün, Cyan, Blau, Magenta) wandern je zu einer Zielfarbe (Farbton, Sättigung, Helligkeit),
  // dazu Tönung von Schatten und Lichtern, Sättigung, Kontrast und Stärke.
  var GLSL_CT = GLSL_HEAD + "uniform float u_dh[6],u_sf[6],u_vf[6];uniform vec3 u_sh,u_hi;uniform float u_tone,u_sat,u_con,u_mix;" +
    "vec3 hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));" +
    "float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x);}" +
    "vec3 rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}" +
    "void main(){vec2 P=P0();vec3 c0=texture2D(u_tex,P/u_res).rgb,h=hsv(c0);float dh=0.,sf=0.,vf=0.;" +
    "for(int i=0;i<6;i++){float d=abs(h.x-float(i)/6.);d=min(d,1.-d);float w=max(0.,1.-d*6.);dh+=w*u_dh[i];sf+=w*u_sf[i];vf+=w*u_vf[i];}" +
    "float s1=clamp(h.y*sf*u_sat,0.,1.),v1=h.z*mix(1.,vf,smoothstep(.05,.35,h.y));vec3 c=rgb(vec3(fract(h.x+dh),s1,v1));" +
    "float l=dot(c,vec3(.2126,.7152,.0722));c+=(u_sh-.5)*(1.-l)*(1.-l)*u_tone+(u_hi-.5)*l*l*u_tone;c=(c-.5)*u_con+.5;" +
    "gl_FragColor=vec4(clamp(mix(c0,c,u_mix),0.,1.),1.);}";
  function hexRgb3(h) { var n = parseInt((h || "#000000").slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function rgbHsv(c) { var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = mx - mn, h = 0; if (d) { if (mx === c[0]) h = ((c[1] - c[2]) / d + 6) % 6; else if (mx === c[1]) h = (c[2] - c[0]) / d + 2; else h = (c[0] - c[1]) / d + 4; } return [h / 6, mx ? d / mx : 0, mx]; }
  function hsvHex(h, s2, v) { var i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s2), q = v * (1 - f * s2), u = v * (1 - (1 - f) * s2), r = [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][((i % 6) + 6) % 6]; return "#" + r.map(function (x) { return ("0" + Math.round(x * 255).toString(16)).slice(-2); }).join(""); }
  var CT_BANDS = ["#FF0000", "#FFFF00", "#00FF00", "#00FFFF", "#0000FF", "#FF00FF"], CT_NAMES = [L2("Rot", "Red"), L2("Gelb", "Yellow"), L2("Grün", "Green"), L2("Cyan", "Cyan"), L2("Blau", "Blue"), L2("Magenta", "Magenta")];
  // Color Grades: Zielfarben für Rot, Gelb, Grün, Cyan, Blau, Magenta, dazu Schatten-/Lichter-Tönung, Tönungsstärke, Sättigung, Kontrast
  var CT_GRADES = [
    { id: "teal", n: L2("Orange & Teal", "Orange & Teal"), m: ["#FF6A1A", "#FFA54A", "#3FA08C", "#00A6B4", "#0A7FA6", "#FF5A3C"], sh: "#1E6E7C", hi: "#FFB46E", tone: 45, sat: 110, con: 112 },
    { id: "dgreen", n: L2("Desaturated Green", "Desaturated Green"), m: ["#E36E3C", "#E3A250", "#7C8C68", "#4E8EA2", "#3A6CB2", "#B0607E"], sh: "#2A5E6A", hi: "#FFC48A", tone: 40, sat: 92, con: 108 },
    { id: "bleach", n: L2("Bleach Bypass", "Bleach Bypass"), m: ["#C26A5E", "#C9BA84", "#7E9078", "#7A9A9E", "#6A7A98", "#A07890"], sh: "#3A4044", hi: "#E8E4DA", tone: 25, sat: 62, con: 135 },
    { id: "warm", n: L2("Warmer Film", "Warm Film"), m: ["#FF4A2A", "#FFC23A", "#8CC23A", "#3AB0A0", "#3A60C0", "#E0508A"], sh: "#5A3420", hi: "#FFE0B0", tone: 45, sat: 96, con: 104 },
    { id: "night", n: L2("Kalte Nacht", "Cold Night"), m: ["#C84A6A", "#9CB0A0", "#3A9C8C", "#2AA0E0", "#3A5AFF", "#8A5AE0"], sh: "#0E2048", hi: "#A8CCFF", tone: 55, sat: 82, con: 110 },
    { id: "matrix", n: L2("Matrix", "Matrix"), m: ["#7AA03A", "#B6E04A", "#2AE05A", "#3AC08A", "#2A7A5A", "#6A9A4A"], sh: "#002A10", hi: "#C8FFC0", tone: 55, sat: 85, con: 118 },
    { id: "pastel", n: L2("Pastell", "Pastel"), m: ["#FF9A9A", "#FFE6A0", "#A8E6B4", "#A0E6E6", "#A6B8FF", "#F0A8E0"], sh: "#8AA4C8", hi: "#FFEAF2", tone: 40, sat: 60, con: 84 },
    { id: "ir", n: L2("Infrarot", "Infrared"), m: ["#FF3A3A", "#FFB8C8", "#FF3A8C", "#E0F0FF", "#1A2A6A", "#C83AFF"], sh: "#20184A", hi: "#FFE8F0", tone: 30, sat: 115, con: 108 },
    { id: "vapor", n: L2("Vaporwave", "Vaporwave"), m: ["#FF3AC8", "#FFB0E0", "#3AF0FF", "#7AE0FF", "#7A3CFF", "#FF4FD8"], sh: "#2A0A5A", hi: "#FFC0F0", tone: 50, sat: 120, con: 106 }
  ];
  function ctApply(S2, g) { S2.map = g.m.slice(); S2.sh = g.sh; S2.hi = g.hi; S2.tone = g.tone; S2.sat = g.sat; S2.con = g.con; S2.grade = g.id; }
  function ctRandom(S2) {
    var R = Math.random;
    S2.map = CT_BANDS.map(function () { return hsvHex(R(), 0.25 + R() * 0.75, 0.55 + R() * 0.45); });
    S2.sh = hsvHex(R(), 0.3 + R() * 0.5, 0.2 + R() * 0.3); S2.hi = hsvHex(R(), 0.15 + R() * 0.4, 0.85 + R() * 0.15);
    S2.tone = Math.round(20 + R() * 40); S2.sat = Math.round(70 + R() * 50); S2.con = Math.round(95 + R() * 25); S2.grade = "";
  }
  // Crop Clone: Bild wird in Kacheln ausgeschnitten (nie vergrößert, höchstens 1:1) und als Collage auf eine Hintergrundfarbe gelegt.
  // Jeder Tastendruck würfelt Lage, Ausschnitte und Formen neu. Gezeichnet mit 2D-Clipping: jede Kachel kostet nur ihre eigene Fläche.
  var CC_TMP = null;
  function ccTiles(W, H, S2, seed) {
    var R = rngS(seed * 7919 + 3), mn = Math.min(W, H), base = mn * S2.size / 100, n = Math.max(1, Math.round(S2.count)), out = [], i;
    var shapes = ["rect", "square", "circle", "tri", "strip"];
    function shp() { return S2.shape === "mix" ? shapes[Math.floor(R() * shapes.length)] : S2.shape; }
    function dims(sh, k) { var w = base * k, h = base * k; if (sh === "rect") { var a = 0.6 + R() * 1.0; w *= Math.sqrt(a); h /= Math.sqrt(a); } else if (sh === "strip") { if (R() < 0.5) { w *= 2.2; h *= 0.4; } else { w *= 0.4; h *= 2.2; } } return [w, h]; }
    var lay = S2.layout === "mix" ? ["row", "grid", "stack", "scatter"][Math.floor(R() * 4)] : S2.layout, sh0 = shp();
    if (lay === "row" || lay === "grid") {
      var d = dims(sh0, 1), gap = base * 0.12, fitC = Math.max(1, Math.floor((W * 0.94 + gap) / (d[0] + gap)));
      var cols = lay === "row" ? Math.min(n, fitC) : Math.min(fitC, Math.max(1, Math.ceil(Math.sqrt(n * W / H * d[1] / d[0])))), rows = Math.ceil(n / cols);
      var f3 = Math.min(1, (W * 0.94 - gap * (cols - 1)) / cols / d[0], (H * 0.94 - gap * (rows - 1)) / rows / d[1]); d = [d[0] * f3, d[1] * f3]; gap *= f3;
      var tw = cols * d[0] + (cols - 1) * gap, th = rows * d[1] + (rows - 1) * gap, x0 = (W - tw) / 2 + d[0] / 2, y0 = (H - th) / 2 + d[1] / 2;
      for (i = 0; i < n; i++) { var cx = x0 + (i % cols) * (d[0] + gap), cy = y0 + Math.floor(i / cols) * (d[1] + gap), jj = S2.offset / 100 * base * 0.25; out.push({ sh: sh0, w: d[0], h: d[1], x: cx + (R() - 0.5) * jj, y: cy + (R() - 0.5) * jj }); }
    } else if (lay === "stack") {
      var dd = dims(sh0, 1.25), ang = R() * Math.PI * 2, step = base * (0.08 + S2.offset / 100 * 0.35), sx = W / 2 - Math.cos(ang) * step * (n - 1) / 2, sy = H / 2 - Math.sin(ang) * step * (n - 1) / 2;
      for (i = 0; i < n; i++) out.push({ sh: sh0, w: dd[0], h: dd[1], x: sx + Math.cos(ang) * step * i + (R() - 0.5) * step * 0.4, y: sy + Math.sin(ang) * step * i + (R() - 0.5) * step * 0.4 });
    } else {
      for (i = 0; i < n; i++) { var sh = shp(), k = R() < 0.25 ? 1.3 + R() * 0.5 : 0.45 + R() * 0.7, d2 = dims(sh, k); out.push({ sh: sh, w: d2[0], h: d2[1], x: W * (0.12 + R() * 0.76), y: H * (0.1 + R() * 0.8) }); }
    }
    out.forEach(function (tl) {
      tl.r = (R() - 0.5) * 2 * S2.rot * Math.PI / 180;
      tl.k = Math.min(1, S2.scale / 100 * (0.85 + R() * 0.3));                 // Bild in der Kachel: höchstens 1:1, sonst verkleinert
      var sw = tl.w / tl.k, shh = tl.h / tl.k;
      tl.sx = sw >= W ? W / 2 : sw / 2 + R() * (W - sw); tl.sy = shh >= H ? H / 2 : shh / 2 + R() * (H - shh);
      tl.ph = R() * 6.28;
    });
    return out;
  }
  function ccPath(x, tl) {
    var w = tl.w, h = tl.h; x.beginPath();
    if (tl.sh === "circle") x.ellipse(0, 0, w / 2, h / 2, 0, 0, 6.2832);
    else if (tl.sh === "tri") { x.moveTo(0, -h / 2); x.lineTo(w / 2, h / 2); x.lineTo(-w / 2, h / 2); x.closePath(); }
    else x.rect(-w / 2, -h / 2, w, h);
  }
  function ccDraw(x, W, H, o) {
    var S2 = fxSet("crop");
    if (!CC_TMP) CC_TMP = canvasEl(2, 2);
    if (CC_TMP.width !== W || CC_TMP.height !== H) { CC_TMP.width = W; CC_TMP.height = H; }
    var tx = CC_TMP.getContext("2d"); tx.drawImage(x.canvas, 0, 0);
    var tiles = ccTiles(W, H, S2, o.seed || 1), mn = Math.min(W, H), bw = S2.border * mn / 1080, mv = S2.move / 100;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    x.fillStyle = S2.bg; x.fillRect(0, 0, W, H);
    var ly = Math.max(1, Math.round(S2.layers)), ea = (o.seed || 1) % 360 * Math.PI / 180, es = mn * (0.012 + S2.offset / 100 * 0.05);
    var list = [];   // Schichten: jede Kachel liegt mehrfach leicht versetzt übereinander, die hinteren zuerst
    for (var e = ly - 1; e >= 0; e--) tiles.forEach(function (tl) { list.push(e ? Object.assign({}, tl, { x: tl.x + Math.cos(ea) * es * e, y: tl.y + Math.sin(ea) * es * e, r: tl.r + e * 0.03 }) : tl); });
    list.forEach(function (tl) {
      var dx = mv ? Math.sin(o.t * 0.9 + tl.ph) * mn * 0.015 * mv : 0, dy = mv ? Math.cos(o.t * 0.7 + tl.ph) * mn * 0.015 * mv : 0;
      x.save(); x.translate(tl.x + dx, tl.y + dy); x.rotate(tl.r + (mv ? Math.sin(o.t * 0.5 + tl.ph) * 0.04 * mv : 0));
      if (S2.shadow) { x.save(); x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = mn * 0.025; x.shadowOffsetX = mn * 0.006; x.shadowOffsetY = mn * 0.01; x.fillStyle = S2.bg; ccPath(x, tl); x.fill(); x.restore(); }
      x.save(); ccPath(x, tl); x.clip();
      var sw = tl.w / tl.k, sh = tl.h / tl.k;
      x.drawImage(CC_TMP, tl.sx - sw / 2, tl.sy - sh / 2, sw, sh, -tl.w / 2, -tl.h / 2, tl.w, tl.h);
      x.restore();
      if (bw > 0) { x.lineWidth = bw; x.strokeStyle = S2.bcol; ccPath(x, tl); x.stroke(); }
      x.restore();
    });
    x.restore();
  }
  function rngS(seed) { var a = seed >>> 0 || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t2 = a; t2 = Math.imul(t2 ^ (t2 >>> 15), t2 | 1); t2 ^= t2 + Math.imul(t2 ^ (t2 >>> 7), t2 | 61); return ((t2 ^ (t2 >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Effekte (Buchstaben halten) ----------
  // Ein neuer Effekt = ein Eintrag in FXDEF und seine Kennung in FX_ORDER (Reihenfolge der Spuren und der Anwendung).
  // draw(x, W, H, o) malt über das fertige Bild; o = { t: Sekunden seit Effektbeginn, d: Effektlänge, T: Timeline-Zeit }.
  // Alles andere (Taste, Aufnahme beim Halten, eigene Spur, Schneiden/Verschieben, Vorschau, Export, Rückgängig) läuft automatisch.
  // set: Regler rechts im Panel (k, l, min, max, u; type "seg" mit opts, type "check"), Werte in P.fxSet[typ]. o.seed: Zufall je Tastendruck.
  var FXDEF = {
    neg: {
      name: L2("Negativ", "Negative"), color: "#9B86F2", key: "KeyQ",
      draw: function (x, W, H) { x.save(); x.globalCompositeOperation = "difference"; x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.restore(); }
    },
    dim: {
      name: L2("Dimension", "Dimension"), color: "#4FC3A1", key: "KeyW",
      set: [{ k: "mode", type: "seg", l: L2("Form", "Shape"), opts: [["circle", L2("Kreis", "Circle")], ["tri", L2("Dreieck", "Triangle")], ["roots", L2("Wurzeln", "Roots")], ["noise", L2("Fleck", "Blot")]] },
        { k: "punch", l: L2("Punch", "Punch"), min: 0, max: 100, u: " %" }, { k: "shape", l: L2("Größe der Form", "Shape size"), min: 10, max: 100, u: " %" },
        { k: "cell", l: L2("Größe der Teile", "Piece size"), min: 3, max: 40, u: " %" }, { k: "src", l: L2("Größe des Ausschnitts", "Section size"), min: 5, max: 100, u: " %" },
        { k: "move", l: L2("Bewegung", "Motion"), min: 0, max: 100, u: " %" }],
      def: { mode: "circle", punch: 35, shape: 70, cell: 14, src: 25, move: 50 },
      draw: function (x, W, H, o) {
        var S2 = fxSet("dim"), p = S2.punch / 100, mn = Math.min(W, H), Rs = mn / 2 * S2.shape / 100, R = rngS((o.seed || 1) * 977 + 13);
        var C = [W / 2 + (R() - 0.5) * p * 0.5 * Rs, H / 2 + (R() - 0.5) * p * 0.5 * Rs], rot = (R() - 0.5) * 2 * Math.PI * p, ell = 1 + (R() - 0.5) * p * 0.9;
        var n = Math.max(3, Math.round(5 + R() * (1 + p * 14))), swirl = (R() - 0.5) * 2 * p * 2.6, wf = 1.2 + R() * 1.6, fx = 1.2 + R() * 1.4, fy = 0.5 + R() * 0.6;
        glFx(x, W, H, "dim", GLSL_DIM, { u_t: o.t, u_seed: o.seed % 9973, u_mode: ["circle", "tri", "roots", "noise"].indexOf(S2.mode), u_p: p, u_Rs: Rs, u_cs: Rs * S2.cell / 100 * 1.4,
          u_src: mn * S2.src / 100, u_C: C, u_rot: [Math.cos(rot), Math.sin(rot)], u_ell: ell, u_n: n, u_swirl: swirl, u_warp: p * 0.55, u_wf: wf, u_fxy: [fx, fy],
          u_vein: 0.76 - p * 0.12, u_ns: ((o.seed || 1) * 101 + 7) % 9973, u_cseed: ((o.seed || 1) * 31 + 5) % 9973, u_mv: S2.move / 100 });
      }
    },
    split: {
      name: L2("Splitter", "Splitter"), color: "#E8A04A", key: "KeyE",
      set: [{ k: "size", l: L2("Größte Splitter", "Largest shards"), min: 10, max: 80, u: " %" }, { k: "dyn", l: L2("Dynamik (viele kleine)", "Dynamics (many small)"), min: 0, max: 100, u: " %" },
        { k: "src", l: L2("Größe des Ausschnitts", "Section size"), min: 10, max: 100, u: " %" }, { k: "rot", l: L2("Drehung", "Rotation"), min: 0, max: 100, u: " %" },
        { k: "scatter", l: L2("Streuung", "Scatter"), min: 0, max: 100, u: " %" }, { k: "seam", l: L2("Fugen", "Seams"), min: 0, max: 20, u: "" },
        { k: "move", l: L2("Bewegung", "Motion"), min: 0, max: 100, u: " %" }, { k: "mirror", type: "check", l: L2("Spiegeln wie im Kaleidoskop", "Mirror like a kaleidoscope") }],
      def: { size: 40, dyn: 70, src: 60, rot: 100, scatter: 40, seam: 2, move: 25, mirror: true },
      draw: function (x, W, H, o) {
        var S2 = fxSet("split"), mx = Math.max(W, H);
        glFx(x, W, H, "split", GLSL_SPL, { u_t: o.t, u_seed: (o.seed || 1) % 9973, u_S0: mx * S2.size / 100, u_split: S2.dyn / 100 * 0.8, u_src: Math.min(W, H) * S2.src / 100,
          u_rot: S2.rot / 100, u_sc: S2.scatter / 100, u_seam: S2.seam * mx / 1000, u_mir: S2.mirror ? 1 : 0, u_mv: S2.move / 100 });
      }
    },
    mirror: {
      name: L2("Mirror", "Mirror"), color: "#6FB7FF", key: "KeyR",
      set: [{ k: "shape", type: "seg", l: L2("Spiegel", "Mirror"), opts: [["line", L2("Linie", "Line")], ["circle", L2("Kreis", "Circle")], ["tri", L2("Dreieck", "Triangle")], ["square", L2("Viereck", "Square")]] },
        { k: "flip", type: "seg", l: L2("Richtung", "Direction"), opts: [["h", L2("Horizontal", "Horizontal")], ["v", L2("Vertikal", "Vertical")], ["hv", L2("Beides", "Both")]] },
        { k: "x", l: L2("Position links/rechts", "Position left/right"), min: 0, max: 100, u: " %" }, { k: "y", l: L2("Position oben/unten", "Position up/down"), min: 0, max: 100, u: " %" },
        { k: "rot", l: L2("Drehung", "Rotation"), min: -180, max: 180, u: "°" }, { k: "size", l: L2("Größe der Form", "Shape size"), min: 5, max: 100, u: " %" },
        { k: "edge", l: L2("Rand", "Edge"), min: 0, max: 20, u: "" }, { k: "ecol", type: "color", l: L2("Randfarbe", "Edge colour") },
        { k: "swap", type: "check", l: L2("Seite tauschen (bei Linie)", "Swap side (line)") }],
      def: { shape: "line", flip: "h", x: 50, y: 50, rot: 0, size: 35, edge: 0, ecol: "#FFFFFF", swap: false },
      draw: function (x, W, H, o) {
        var S2 = fxSet("mirror"), a = S2.rot * Math.PI / 180, mn = Math.min(W, H);
        glFx(x, W, H, "mirror", GLSL_MIR, { u_t: o.t, u_seed: 1, u_shape: ["line", "circle", "tri", "square"].indexOf(S2.shape), u_flip: S2.shape === "line" ? (S2.flip === "v" ? 1 : 0) : ["h", "v", "hv"].indexOf(S2.flip),
          u_size: mn * S2.size / 200, u_c: [W * S2.x / 100, H * S2.y / 100], u_rot: [Math.cos(a), Math.sin(a)], u_edge: S2.edge * mn / 1080, u_ec: hexRgb3(S2.ecol), u_side: S2.swap ? -1 : 1 });
      }
    },
    grain: {
      name: L2("Film Grain", "Film grain"), color: "#C9C2A8", key: "KeyT",
      set: [{ k: "type", type: "seg", l: L2("Korn-Typ", "Grain type"), opts: [["film", L2("Film", "Film")], ["color", L2("Farbe", "Colour")], ["digital", L2("Digital", "Digital")], ["coarse", L2("Grob", "Coarse")]] },
        { k: "amt", l: L2("Menge", "Amount"), min: 0, max: 100, u: " %" }, { k: "size", l: L2("Korngröße", "Grain size"), min: 1, max: 12, u: " px" },
        { k: "chroma", l: L2("Farbanteil", "Colour amount"), min: 0, max: 100, u: " %" }, { k: "fps", l: L2("Korn-Bildrate", "Grain frame rate"), min: 1, max: 60, u: " fps" },
        { k: "dust", l: L2("Staub und Kratzer", "Dust and scratches"), min: 0, max: 100, u: " %" }, { k: "fade", l: L2("Ausbleichen", "Fade"), min: 0, max: 100, u: " %" },
        { k: "vig", l: L2("Vignette", "Vignette"), min: 0, max: 100, u: " %" }],
      def: { type: "film", amt: 45, size: 2, chroma: 20, fps: 24, dust: 15, fade: 10, vig: 25 },
      draw: function (x, W, H, o) {
        var S2 = fxSet("grain");
        glFx(x, W, H, "grain", GLSL_GRN, { u_t: o.t, u_seed: (o.seed || 1) % 997, u_type: ["film", "color", "digital", "coarse"].indexOf(S2.type), u_amt: S2.amt / 100, u_size: Math.max(0.6, S2.size * H / 1080),
          u_chroma: S2.chroma / 100, u_fr: S2.fps, u_dust: S2.dust / 100, u_fade: S2.fade / 100 * 0.6, u_vig: S2.vig / 100 * 0.8 });
      }
    },
    color: {
      name: L2("Color Transform", "Color transform"), color: "#E85AA0", key: "KeyF",
      set: [{ k: "grade", type: "grades", l: L2("Color Grades", "Color grades") }, { k: "map", type: "map", l: L2("Farbe → wird zu", "Colour → becomes") },
        { k: "sh", type: "color", l: L2("Tönung Schatten", "Shadow tint") }, { k: "hi", type: "color", l: L2("Tönung Lichter", "Highlight tint") },
        { k: "tone", l: L2("Stärke der Tönung", "Tint strength"), min: 0, max: 100, u: " %" }, { k: "sat", l: L2("Sättigung", "Saturation"), min: 0, max: 200, u: " %" },
        { k: "con", l: L2("Kontrast", "Contrast"), min: 50, max: 160, u: " %" }, { k: "mix", l: L2("Stärke", "Strength"), min: 0, max: 100, u: " %" }],
      def: { grade: "teal", map: CT_GRADES[0].m.slice(), sh: CT_GRADES[0].sh, hi: CT_GRADES[0].hi, tone: 45, sat: 110, con: 112, mix: 100 },
      draw: function (x, W, H, o) {
        var S2 = fxSet("color"), dh = [], sf = [], vf = [];
        CT_BANDS.forEach(function (b, i) {
          var tg = rgbHsv(hexRgb3(S2.map[i])), d = tg[0] - i / 6; d -= Math.round(d);
          dh.push(tg[1] < 0.02 ? 0 : d); sf.push(tg[1]); vf.push(tg[2]);
        });
        var shc = hexRgb3(S2.sh), hic = hexRgb3(S2.hi), cen = function (c) { var m = (c[0] + c[1] + c[2]) / 3; return [c[0] - m + 0.5, c[1] - m + 0.5, c[2] - m + 0.5]; };
        glFx(x, W, H, "color", GLSL_CT, { u_t: o.t, u_seed: 1, "u_dh[0]": { fv: dh }, "u_sf[0]": { fv: sf }, "u_vf[0]": { fv: vf }, u_sh: cen(shc), u_hi: cen(hic),
          u_tone: S2.tone / 100 * 0.6, u_sat: S2.sat / 100, u_con: S2.con / 100, u_mix: S2.mix / 100 });
      }
    },
    mosh: {
      name: L2("Datamosh", "Datamosh"), color: "#5FB8C4", key: "KeyD",
      set: [{ k: "trig", type: "seg", l: L2("I-Frame fällt weg", "I-frame removed"), opts: [["start", L2("Beim Drücken", "On press")], ["cut", L2("Bei Schnitten", "At cuts")], ["interval", L2("Intervall", "Interval")]] },
        { k: "every", l: L2("Intervall", "Interval"), min: 4, max: 240, u: " Frames" }, { k: "sens", l: L2("Schnitt-Empfindlichkeit", "Cut sensitivity"), min: 0, max: 100, u: " %" },
        { k: "dur", l: L2("Dauer (0 = ganze Ebene)", "Duration (0 = whole layer)"), min: 0, max: 300, u: " Frames" }, { k: "fade", l: L2("Auflösen", "Resolve"), min: 1, max: 120, u: " Frames" },
        { k: "str", l: L2("Bewegung", "Motion"), min: 0, max: 300, u: " %" }, { k: "bloom", l: L2("Nachlauf (Bloom)", "Carry-over (bloom)"), min: 0, max: 100, u: " %" },
        { k: "res", l: L2("Restbild", "Residual"), min: 0, max: 100, u: " %" }, { k: "heal", l: L2("Heilen", "Heal"), min: 0, max: 30, u: " %" },
        { k: "block", type: "seg", l: L2("Makroblock", "Macroblock"), opts: [["8", L2("8 px", "8 px")], ["16", L2("16 px", "16 px")], ["32", L2("32 px", "32 px")]] },
        { k: "blocky", l: L2("Blockig", "Blocky"), min: 0, max: 100, u: " %" }, { k: "still", l: L2("Ruhige Flächen einfrieren", "Freeze calm areas"), min: 0, max: 100, u: " %" },
        { k: "bleed", l: L2("Farbbluten", "Colour bleed"), min: 0, max: 100, u: " %" }, { k: "glitch", l: L2("Fehlerblöcke", "Error blocks"), min: 0, max: 100, u: " %" }],
      def: { trig: "start", every: 48, sens: 50, dur: 0, fade: 24, str: 100, bloom: 0, res: 30, heal: 0, block: "16", blocky: 70, still: 30, bleed: 0, glitch: 0 },
      draw: function (x, W, H, o) { wfxDraw("datamosh", "mosh", x, W, H, o); }
    },
    cblur: {
      name: L2("Color Blur", "Color blur"), color: "#F08C7E", key: "KeyB",
      set: [{ k: "key", type: "color", l: L2("Farbe, die einen Schweif zieht", "Colour that leaves a trail") }, { k: "tol", l: L2("Toleranz", "Tolerance"), min: 2, max: 80, u: "" },
        { k: "soft", l: L2("Weiche Kante der Farbe", "Colour edge softness"), min: 0, max: 100, u: " %" }, { k: "len", l: L2("Länge", "Length"), min: 2, max: 120, u: " Frames" },
        { k: "amt", l: L2("Intensität", "Intensity"), min: 0, max: 100, u: " %" }, { k: "life", l: L2("Lebendigkeit", "Liveliness"), min: 0, max: 100, u: " %" },
        { k: "turb", l: L2("Turbulenz", "Turbulence"), min: 0, max: 100, u: " %" }, { k: "drift", l: L2("Drift (Wind)", "Drift (wind)"), min: 0, max: 100, u: " %" },
        { k: "dang", l: L2("Drift-Richtung", "Drift direction"), min: 0, max: 360, u: "°" }, { k: "smooth", l: L2("Kurven glätten", "Smooth curves"), min: 0, max: 100, u: " %" },
        { k: "col", type: "seg", l: L2("Farbe des Schweifs", "Trail colour"), opts: [["orig", L2("Original", "Original")], ["tint", L2("Eigene", "Custom")], ["rainbow", L2("Regenbogen", "Rainbow")]] },
        { k: "tint", type: "color", l: L2("Eigene Farbe", "Custom colour") },
        { k: "blend", type: "seg", l: L2("Mischung", "Blend"), opts: [["normal", L2("Normal", "Normal")], ["screen", L2("Aufhellen", "Screen")], ["glow", L2("Leuchten", "Glow")]] },
        { k: "obj", type: "check", l: L2("Objekt scharf obendrauf", "Keep object sharp on top") }],
      def: { key: "#D9442E", tol: 22, soft: 35, len: 18, amt: 85, life: 25, turb: 0, drift: 0, dang: 270, smooth: 60, col: "orig", tint: "#F87666", blend: "normal", obj: true },
      draw: function (x, W, H, o) { wfxDraw("colorblur", "cblur", x, W, H, o); }
    },
    crop: {
      name: L2("Crop Clone", "Crop clone"), color: "#F2D04A", key: "KeyG",
      set: [{ k: "layout", type: "seg", l: L2("Anordnung", "Layout"), opts: [["mix", L2("Zufall", "Random")], ["row", L2("Reihe", "Row")], ["grid", L2("Raster", "Grid")], ["stack", L2("Stapel", "Stack")], ["scatter", L2("Collage", "Collage")]] },
        { k: "shape", type: "seg", l: L2("Form", "Shape"), opts: [["mix", L2("Gemischt", "Mixed")], ["rect", L2("Rechteck", "Rectangle")], ["square", L2("Quadrat", "Square")], ["circle", L2("Kreis", "Circle")], ["tri", L2("Dreieck", "Triangle")], ["strip", L2("Streifen", "Strip")]] },
        { k: "count", l: L2("Anzahl", "Count"), min: 1, max: 24, u: "" }, { k: "size", l: L2("Größe der Kacheln", "Tile size"), min: 8, max: 90, u: " %" },
        { k: "scale", l: L2("Bild in der Kachel (100 % = 1:1)", "Picture in tile (100% = 1:1)"), min: 20, max: 100, u: " %" },
        { k: "layers", l: L2("Schichten (versetzt übereinander)", "Layers (offset on top)"), min: 1, max: 5, u: "" },
        { k: "offset", l: L2("Versatz", "Offset"), min: 0, max: 100, u: " %" }, { k: "rot", l: L2("Drehung", "Rotation"), min: 0, max: 45, u: "°" },
        { k: "border", l: L2("Rahmen", "Border"), min: 0, max: 30, u: "" }, { k: "bcol", type: "color", l: L2("Rahmenfarbe", "Border colour") },
        { k: "bg", type: "color", l: L2("Background color", "Background color") }, { k: "move", l: L2("Bewegung", "Motion"), min: 0, max: 100, u: " %" },
        { k: "shadow", type: "check", l: L2("Schatten", "Shadow") }],
      def: { layout: "mix", shape: "mix", count: 7, size: 34, layers: 2, scale: 70, offset: 35, rot: 6, border: 6, bcol: "#F4F1EA", bg: "#16181A", move: 15, shadow: true },
      draw: function (x, W, H, o) { ccDraw(x, W, H, o); }
    }
  };
  // Effekte aus WeFX (seit v0.4): Datamosh und Color Blur rechnet derselbe Code wie in WeFX (wefx/fx-datamosh.js, wefx/fx-colorblur.js).
  // Beide bauen sich Bild für Bild auf: Zustand je Effekt, getrennt für Vorschau und Export. Neuer Tastendruck (seed), Sprung in der
  // Zeit oder andere Bildgröße = neuer Anfang (beim Datamosh fällt dort das I-Frame weg).
  var WXS = {};
  function wfxCv(o2, k, W, H) { if (!o2[k] || o2[k].width !== W || o2[k].height !== H) o2[k] = canvasEl(W, H); return o2[k]; }
  function wfxDraw(id, ty, x, W, H, o) {
    var def = window.WeFX && WeFX.effect ? WeFX.effect(id) : null; if (!def) return;   // Datei lädt beim ersten Mal nach
    var exp = !!(V && V.exporting), fps = exp ? (V.fps || 30) : 30, key = ty + (exp ? "x" : "p"), s = WXS[key] || (WXS[key] = { state: {} });
    if (s.w !== W || s.h !== H) { if (def.dispose) { try { def.dispose(s.state); } catch (e) {} } s.state = {}; s.w = W; s.h = H; s.last = null; }
    var frame = Math.round(o.T * fps), L = s.last, gap = L ? frame - L.f : 0, mine = L && L.seed === o.seed;
    var same = !!(mine && gap === 0), cont = !!(mine && gap >= 1 && gap <= 4);
    s.last = { f: frame, seed: o.seed };
    var src = wfxCv(s, "src", W, H), dst = wfxCv(s, "dst", W, H), sx = src.getContext("2d");
    sx.globalCompositeOperation = "copy"; sx.drawImage(x.canvas, 0, 0, W, H, 0, 0, W, H); sx.globalCompositeOperation = "source-over";
    var p = {}, S2 = fxSet(ty); for (var k in S2) p[k] = S2[k];
    try {
      def.render({ src: src, dst: dst, w: W, h: H, scale: W / 1920, t: o.T, frame: frame, fps: fps, p: p, state: s.state, cont: cont, gap: gap, same: same, export: exp, util: WeFX.util });
    } catch (e) { if (window.console) console.warn("SkapeForm " + id, e); return; }
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.drawImage(dst, 0, 0); x.restore();
  }
  function fxSet(ty) { var d = FXDEF[ty]; if (!P.fxSet[ty]) P.fxSet[ty] = JSON.parse(JSON.stringify(d.def || {})); return P.fxSet[ty]; }
  var FX_ORDER = ["mosh", "neg", "dim", "split", "mirror", "crop", "cblur", "color", "grain"], FX_RESERVED = ["KeyS"], FX_MIN = 1 / 30;
  FX_ORDER.forEach(function (ty) { if (!P.fxKeys[ty]) P.fxKeys[ty] = FXDEF[ty].key; });
  function fxById(id) { for (var i = 0; i < P.fx.length; i++) if (P.fx[i].id === id) return P.fx[i]; return null; }
  function keyLabel(code) { return code ? code.replace(/^Key/, "") : "–"; }
  function fxTypeForCode(code) { for (var i = 0; i < FX_ORDER.length; i++) if (P.fxKeys[FX_ORDER[i]] === code) return FX_ORDER[i]; return null; }
  function fxActive(T, noPeek) {
    var out = [];
    FX_ORDER.forEach(function (ty) {
      // gehaltener Effekt gilt immer als aktiv (sonst flackert er, weil seine Länge erst nach dem Zeichnen nachwächst)
      var held = !noPeek && V && V.fxHeld[ty] ? fxById(V.fxHeld[ty]) : null;
      if (held) { out.push({ type: ty, t: Math.max(0, T - held.start), d: held.dur, seed: held.seed || held.id }); return; }
      for (var i = 0; i < P.fx.length; i++) { var f = P.fx[i]; if (f.type === ty && T >= f.start && T < f.start + f.dur) { out.push({ type: ty, t: T - f.start, d: f.dur, seed: f.seed || f.id }); return; } }
      if (!noPeek && V && V.fxPeek[ty]) out.push({ type: ty, t: (performance.now() - V.fxPeek[ty]) / 1000, d: 0, seed: V.fxPeekSeed[ty] || 1 });
    });
    return out;
  }
  function drawFx(x, W, H, list, T) { list.forEach(function (a) { FXDEF[a.type].draw(x, W, H, { t: a.t, d: a.d, T: T, seed: a.seed || 1 }); }); }
  function mergeFx(ty) {                              // gleiche Effekte, die sich überlappen oder berühren, zu einem Stück zusammenfassen
    var mine = P.fx.filter(function (f) { return f.type === ty; }).sort(function (a, b) { return a.start - b.start; }), keep = [];
    mine.forEach(function (f) {
      var l = keep[keep.length - 1];
      if (l && f.start <= l.start + l.dur + 0.01) { var e = Math.max(l.start + l.dur, f.start + f.dur); l.dur = e - l.start; if (P.selFx === f.id) P.selFx = l.id; }
      else keep.push(f);
    });
    P.fx = P.fx.filter(function (f) { return f.type !== ty; }).concat(keep);
  }
  function fxPress(ty) {
    if (V.fxHeld[ty] || V.fxPeek[ty]) return;
    if (!PL.on) { V.fxPeek[ty] = performance.now(); V.fxPeekSeed[ty] = newSeed(); renderFx(); return; }   // im Stillstand nur Vorschau, keine Aufnahme
    if (!REC) pushUndo();                             // im Live-Schnitt gehört der Effekt zum Take (ein Rückgängig für alles)
    var f = { id: P.nextId++, type: ty, start: clock(performance.now()), dur: FX_MIN, seed: newSeed() };   // jeder Druck: neue Zufallsanordnung
    P.fx.push(f); V.fxHeld[ty] = f.id; renderFx(); updateBar();
  }
  function fxEnd(ty, T) {
    var id = V.fxHeld[ty]; delete V.fxHeld[ty];
    var f = id && fxById(id); if (f) { f.dur = Math.max(FX_MIN, T - f.start); mergeFx(ty); }
  }
  function fxRelease(ty) {
    if (!V) return;
    if (V.fxPeek[ty]) delete V.fxPeek[ty];
    if (V.fxHeld[ty]) fxEnd(ty, PL.on ? clock(performance.now()) : P.T);
    renderFx(); updateBar();
  }
  function fxReleaseAll(T) {
    if (!V) return;
    Object.keys(V.fxHeld).forEach(function (ty) { fxEnd(ty, T); });
    V.fxPeek = {}; renderFx();
  }
  function fxTick(T) { Object.keys(V.fxHeld).forEach(function (ty) { var f = fxById(V.fxHeld[ty]); if (f) f.dur = Math.max(FX_MIN, T - f.start); }); }
  function fxSetKey(ty, code) {
    FX_ORDER.forEach(function (o) { if (o !== ty && P.fxKeys[o] === code) P.fxKeys[o] = ""; });   // Buchstabe kann nur einen Effekt haben
    P.fxKeys[ty] = code;
  }

  // ---------- Timeline-Bearbeitung ----------
  function selSeg() { return P.sel ? segById(P.sel) : null; }
  function splitAt() {
    if (REC) return;
    var ef = P.selFx && fxById(P.selFx);
    if (ef) {                                          // ausgewählten Effekt am Abspielkopf teilen
      if (P.T - ef.start < FX_MIN || ef.start + ef.dur - P.T < FX_MIN) return;
      pushUndo(); var nf = { id: P.nextId++, type: ef.type, start: P.T, dur: ef.start + ef.dur - P.T, seed: ef.seed || ef.id };
      ef.dur = P.T - ef.start; P.fx.push(nf); P.selFx = nf.id; updateBar(); return;
    }
    var s = segAt(P.T); if (!s) return;
    var d1 = P.T - s.start; if (d1 < MIN / 2 || s.dur - d1 < MIN / 2) return;
    pushUndo();
    var b = copySeg(s); b.id = P.nextId++; b.in = s.in + d1 * spOf(s); b.dur = s.dur - d1; b.anim = "none"; b.seed = newSeed();
    s.dur = d1; P.segs.splice(P.segs.indexOf(s) + 1, 0, b); layout(); P.sel = b.id; renderAll();
  }
  function delSel() {
    if (REC) return;
    var ef = P.selFx && fxById(P.selFx);
    if (ef) { pushUndo(); P.fx.splice(P.fx.indexOf(ef), 1); P.selFx = 0; updateBar(); return; }
    var s = selSeg(); if (!s) return;
    pushUndo(); P.segs.splice(P.segs.indexOf(s), 1); layout(); P.sel = 0; P.T = Math.min(P.T, total()); renderAll();
  }
  function insertClip(id, idx) {
    var c = clipById(id); if (!c || !c.dur || REC) return;
    pushUndo();
    var g = mkSeg(id, 0, c.dur / P.speed, "none", -1); idx = idx == null ? P.segs.length : clamp(idx, 0, P.segs.length);
    P.segs.splice(idx, 0, g); layout(); P.sel = g.id; renderAll();
  }
  function setSelProp(k, v, all) {
    var s = selSeg(); if (!s && !all) return;
    (all ? P.segs : [s]).forEach(function (g) { g[k] = v; });
    updateBar();
  }

  // ---------- Export ----------
  var cancelReq = false;
  function loadMuxer() {
    if (window.Mp4Muxer) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "mp4-muxer.js"; s.onload = res; s.onerror = function () { rej(new Error("mp4-muxer.js")); }; document.head.appendChild(s); });
  }
  async function pickVideoCodec(fps) {
    var br = fps > 30 ? 30e6 : 20e6;
    var list = [["avc1.64002a", 62.5e6], ["avc1.4d002a", 50e6], ["avc1.42e02a", 50e6], ["avc1.640028", 25e6], ["avc1.4d0028", 20e6], ["avc1.42e028", 20e6]];
    /* v0.5: zuerst den Hardware-Encoder der Grafikkarte versuchen, sonst wie bisher (Browser entscheidet) */
    for (var hw = 0; hw < 2; hw++) {
      for (var i = 0; i < list.length; i++) {
        var cfg = { codec: list[i][0], width: OW, height: OH, bitrate: Math.min(br, list[i][1]), bitrateMode: "variable", framerate: fps, latencyMode: "quality", avc: { format: "avc" } };
        if (!hw) cfg.hardwareAcceleration = "prefer-hardware";
        try { var r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) {}
      }
    }
    return null;
  }
  async function pickAudio() {
    var opts = [["mp4a.40.2", "aac", 192000], ["opus", "opus", 160000]];
    for (var i = 0; i < opts.length; i++) {
      var cfg = { codec: opts[i][0], sampleRate: 48000, numberOfChannels: 2, bitrate: opts[i][2] };
      try { if (typeof AudioEncoder !== "undefined" && (await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg: cfg, mux: opts[i][1] }; } catch (e) {}
    }
    return null;
  }
  async function mixAudio(D) {
    var SR = 48000, ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(D * SR)), SR), any = false, bufs = {};
    if (P.clipVol > 0) {
      for (var i = 0; i < P.segs.length; i++) {
        var g = P.segs[i], c = clipById(g.clip);
        if (!(c.id in bufs)) { try { bufs[c.id] = await ctx.decodeAudioData(await c.file.arrayBuffer()); } catch (e) { bufs[c.id] = null; } }
        var b = bufs[c.id], gsp = spOf(g); if (!b || g.in >= b.duration) continue;
        var s = ctx.createBufferSource(), gn = ctx.createGain(), a = g.start, e2 = g.start + g.dur, f = Math.min(0.004, g.dur / 4);
        s.buffer = b; s.playbackRate.value = gsp; gn.gain.setValueAtTime(0, a); gn.gain.linearRampToValueAtTime(P.clipVol, a + f);
        gn.gain.setValueAtTime(P.clipVol, Math.max(a + f, e2 - f)); gn.gain.linearRampToValueAtTime(0, e2);
        s.connect(gn); gn.connect(ctx.destination); s.start(a, g.in, g.dur * gsp); any = true;
      }
    }
    var m = P.music;
    if (m && m.buf && P.musicVol > 0) {
      var ms = ctx.createBufferSource(), mg = ctx.createGain(); ms.buffer = m.buf; mg.gain.value = P.musicVol;
      ms.connect(mg); mg.connect(ctx.destination); ms.start(0, 0, Math.min(D, m.buf.duration)); any = true;
    }
    return any ? await ctx.startRendering() : null;
  }
  // ---------- Schneller Dekodierpfad für den Export (seit v0.42) ----------
  /* Statt für jedes Ausgabebild per Seek im Video-Element zu springen (dabei dekodiert der Browser jedes Mal ab dem letzten Keyframe neu),
     liest der Export die MP4/MOV-Datei selbst (Sample-Tabellen) und lässt einen VideoDecoder (WebCodecs, wenn möglich Hardware) die Bilder
     der Reihe nach dekodieren. Läuft etwas nicht (anderes Format, HEVC ohne Unterstützung, Fehler), nimmt der Export wie bisher das Video-Element. */
  function bxs(dv, a, b) {
    var out = [], p = a;
    while (p + 8 <= b) {
      var len = dv.getUint32(p), ty = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7)), hd = 8;
      if (len === 1) { len = Number(dv.getBigUint64(p + 8)); hd = 16; } else if (len === 0) len = b - p;
      if (len < hd || p + len > b) break;
      out.push({ t: ty, s: p + hd, e: p + len }); p += len;
    }
    return out;
  }
  /* v0.5: Datei in 4-MB-Blöcken lesen und die Bilddaten daraus schneiden (vorher ein eigener Lesezugriff je Bild) */
  function mkReader(file) {
    var BS = 4194304, cache = new Map(), order = [];
    function blk(b) {
      var p = cache.get(b);
      if (!p) { p = file.slice(b * BS, Math.min(file.size, (b + 1) * BS)).arrayBuffer().then(function (ab) { return new Uint8Array(ab); }); cache.set(b, p); order.push(b); if (order.length > 10) cache.delete(order.shift()); }
      return p;
    }
    return async function (off, len) {
      var b0 = Math.floor(off / BS), b1 = Math.floor((off + len - 1) / BS);
      if (b0 === b1) { var u = await blk(b0), o = off - b0 * BS; return u.subarray(o, o + len); }
      var out = new Uint8Array(len), pos = 0;
      for (var b = b0; b <= b1; b++) { var u2 = await blk(b), s0 = b === b0 ? off - b * BS : 0, e0 = b === b1 ? off + len - b * BS : u2.length; out.set(u2.subarray(s0, e0), pos); pos += e0 - s0; }
      return out;
    };
  }
  function bfind(dv, bx, ty) { for (var i = 0; i < bx.length; i++) if (bx[i].t === ty) return bx[i]; return null; }
  async function mp4Info(file) {
    var size = file.size, pos = 0, moov = null;
    while (pos < size) {
      var h = new DataView(await file.slice(pos, pos + 16).arrayBuffer());
      if (h.byteLength < 8) return null;
      var len = h.getUint32(0), ty = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7)), hd = 8;
      if (len === 1) { len = Number(h.getBigUint64(8)); hd = 16; } else if (len === 0) len = size - pos;
      if (len < hd) return null;
      if (ty === "moov") { if (len > 200e6) return null; moov = new DataView(await file.slice(pos + hd, pos + len).arrayBuffer()); break; }
      pos += len;
    }
    if (!moov) return null;
    var tr = bxs(moov, 0, moov.byteLength).filter(function (b) { return b.t === "trak"; }), V0 = null;
    for (var i = 0; i < tr.length && !V0; i++) {
      var mdia = bfind(moov, bxs(moov, tr[i].s, tr[i].e), "mdia"); if (!mdia) continue;
      var mb = bxs(moov, mdia.s, mdia.e), hdlr = bfind(moov, mb, "hdlr");
      if (hdlr && String.fromCharCode(moov.getUint8(hdlr.s + 8), moov.getUint8(hdlr.s + 9), moov.getUint8(hdlr.s + 10), moov.getUint8(hdlr.s + 11)) === "vide") V0 = { trak: tr[i], mb: mb };
    }
    if (!V0) return null;
    var tb = bxs(moov, V0.trak.s, V0.trak.e), tkhd = bfind(moov, tb, "tkhd"), rot = 0;
    if (tkhd) {
      var mo = tkhd.s + (moov.getUint8(tkhd.s) === 1 ? 52 : 40), a = moov.getInt32(mo) / 65536, b = moov.getInt32(mo + 4) / 65536, c = moov.getInt32(mo + 12) / 65536, d = moov.getInt32(mo + 16) / 65536;
      if (a === 1 && b === 0 && c === 0 && d === 1) rot = 0; else if (a === 0 && b === 1 && c === -1 && d === 0) rot = 90; else if (a === -1 && b === 0 && c === 0 && d === -1) rot = 180; else if (a === 0 && b === -1 && c === 1 && d === 0) rot = 270; else return null;   // gespiegelt / schräg: Video-Element
    }
    var shift = 0, edts = bfind(moov, tb, "edts");
    if (edts) { var el = bfind(moov, bxs(moov, edts.s, edts.e), "elst"); if (el) { var ver = moov.getUint8(el.s), cnt = moov.getUint32(el.s + 4), q = el.s + 8; for (var k = 0; k < cnt; k++) { var mt = ver === 1 ? Number(moov.getBigInt64(q + 8)) : moov.getInt32(q + 4); if (mt >= 0) { shift = mt; break; } q += ver === 1 ? 20 : 12; } } }
    var mdhd = bfind(moov, V0.mb, "mdhd"), ts = moov.getUint32(mdhd.s + (moov.getUint8(mdhd.s) === 1 ? 20 : 12));
    var minf = bfind(moov, V0.mb, "minf"), stbl = minf && bfind(moov, bxs(moov, minf.s, minf.e), "stbl"); if (!stbl) return null;
    var sb = bxs(moov, stbl.s, stbl.e), stsd = bfind(moov, sb, "stsd"), stts = bfind(moov, sb, "stts"), ctts = bfind(moov, sb, "ctts"), stss = bfind(moov, sb, "stss"), stsz = bfind(moov, sb, "stsz"), stsc = bfind(moov, sb, "stsc"), stco = bfind(moov, sb, "stco") || bfind(moov, sb, "co64");
    if (!stsd || !stts || !stsz || !stsc || !stco) return null;
    var se = stsd.s + 8, ety = String.fromCharCode(moov.getUint8(se + 4), moov.getUint8(se + 5), moov.getUint8(se + 6), moov.getUint8(se + 7)), elen = moov.getUint32(se);
    if (!/^(avc1|avc3|hvc1|hev1)$/.test(ety)) return null;
    var cb = bxs(moov, se + 8 + 78, se + elen), cfgB = bfind(moov, cb, ety[0] === "a" ? "avcC" : "hvcC"); if (!cfgB) return null;
    var desc = new Uint8Array(moov.buffer.slice(moov.byteOffset + cfgB.s, moov.byteOffset + cfgB.e)), codec;
    if (ety[0] === "a") codec = ety.slice(0, 4) + "." + [1, 2, 3].map(function (i2) { return ("0" + desc[i2].toString(16)).slice(-2); }).join("");
    else {
      var pr = desc[1], cf = (desc[2] << 24 | desc[3] << 16 | desc[4] << 8 | desc[5]) >>> 0, rv = 0; for (var bI = 0; bI < 32; bI++) if (cf & (1 << bI)) rv |= 1 << (31 - bI);
      var cs = [desc[6], desc[7], desc[8], desc[9], desc[10], desc[11]], cl = 6; while (cl > 1 && cs[cl - 1] === 0) cl--;
      codec = ety.slice(0, 4) + "." + (["", "A", "B", "C"][pr >> 6]) + (pr & 31) + "." + (rv >>> 0).toString(16) + "." + ((pr & 32) ? "H" : "L") + desc[12] + "." + cs.slice(0, cl).map(function (v2) { return v2.toString(16).toUpperCase(); }).join(".");
    }
    var vw = moov.getUint16(se + 8 + 24), vh = moov.getUint16(se + 8 + 26);
    var nS = moov.getUint32(stsz.s + 8), fixed = moov.getUint32(stsz.s + 4); if (!nS || nS > 5e6) return null;
    var szs = new Uint32Array(nS), i2; for (i2 = 0; i2 < nS; i2++) szs[i2] = fixed || moov.getUint32(stsz.s + 12 + i2 * 4);
    var dts = new Float64Array(nS), pts = new Float64Array(nS), key = new Uint8Array(nS), nT = moov.getUint32(stts.s + 4), si = 0, t0 = 0;
    for (i2 = 0; i2 < nT && si < nS; i2++) { var cn = moov.getUint32(stts.s + 8 + i2 * 8), dl = moov.getUint32(stts.s + 12 + i2 * 8); for (var j = 0; j < cn && si < nS; j++) { dts[si++] = t0; t0 += dl; } }
    if (si < nS) return null;
    for (i2 = 0; i2 < nS; i2++) pts[i2] = dts[i2];
    if (ctts) { var nC = moov.getUint32(ctts.s + 4), ci = 0; for (i2 = 0; i2 < nC && ci < nS; i2++) { var c2 = moov.getUint32(ctts.s + 8 + i2 * 8), of = moov.getInt32(ctts.s + 12 + i2 * 8); for (var j2 = 0; j2 < c2 && ci < nS; j2++) pts[ci++] += of; } }
    for (i2 = 0; i2 < nS; i2++) pts[i2] = (pts[i2] - shift) / ts * 1e6;
    if (stss) { var nK = moov.getUint32(stss.s + 4); for (i2 = 0; i2 < nK; i2++) { var kn = moov.getUint32(stss.s + 8 + i2 * 4) - 1; if (kn >= 0 && kn < nS) key[kn] = 1; } } else key.fill(1);
    var offs = new Float64Array(nS), nCh = moov.getUint32(stco.s + 4), co64 = stco.t === "co64", nSc = moov.getUint32(stsc.s + 4), sc = [];
    for (i2 = 0; i2 < nSc; i2++) sc.push([moov.getUint32(stsc.s + 8 + i2 * 12), moov.getUint32(stsc.s + 12 + i2 * 12)]);
    var smp = 0, sci = 0;
    for (i2 = 0; i2 < nCh && smp < nS; i2++) {
      while (sci + 1 < sc.length && sc[sci + 1][0] <= i2 + 1) sci++;
      var po = co64 ? Number(moov.getBigUint64(stco.s + 8 + i2 * 8)) : moov.getUint32(stco.s + 8 + i2 * 4);
      for (var j3 = 0; j3 < sc[sci][1] && smp < nS; j3++) { offs[smp] = po; po += szs[smp]; smp++; }
    }
    if (smp < nS) return null;
    var ord = new Uint32Array(nS); for (i2 = 0; i2 < nS; i2++) ord[i2] = i2;
    ord.sort(function (x1, y1) { return pts[x1] - pts[y1]; });
    return { file: file, rd: mkReader(file), n: nS, szs: szs, pts: pts, key: key, offs: offs, ord: ord, codec: codec, desc: desc, w: vw, h: vh, rot: rot };
  }
  /* Dekodiert der Reihe nach; get(Quellzeit) liefert das dort sichtbare Bild (VideoFrame, gültig bis zum nächsten get/close) */
  function mkFast(info) {
    var F = { dec: null, q: [], idx: 0, ended: false, err: null, wake: null, minPts: 0, gen: 0 };
    function kick() { var w = F.wake; F.wake = null; if (w) w(); }
    async function pump() {
      if (F.pumping) return; F.pumping = true; var gen = F.gen;
      try {
        while (gen === F.gen && F.dec && F.idx < info.n && F.dec.decodeQueueSize < 10 && F.q.length < 5) {
          var i = F.idx++, buf = await info.rd(info.offs[i], info.szs[i]);
          if (gen !== F.gen) break;
          F.dec.decode(new EncodedVideoChunk({ type: info.key[i] ? "key" : "delta", timestamp: Math.round(info.pts[i]), data: buf }));
        }
        if (gen === F.gen && F.dec && F.idx >= info.n && !F.flushing) { F.flushing = true; F.dec.flush().then(function () { if (gen === F.gen) { F.ended = true; kick(); } }, function (e) { if (gen === F.gen) { F.err = e; kick(); } }); }
      } catch (e) { F.err = e; kick(); }
      F.pumping = false;
    }
    function drop() { F.gen++; F.q.forEach(function (f) { try { f.close(); } catch (e) {} }); F.q = []; if (F.dec) { try { F.dec.close(); } catch (e) {} F.dec = null; } F.flushing = false; F.ended = false; F.pumping = false; }
    async function start(tp) {
      drop();
      var lo = 0, hi = info.n - 1, m;   /* letztes Bild mit pts ≤ tp (nach Anzeigezeit sortiert) */
      while (lo < hi) { m = (lo + hi + 1) >> 1; if (info.pts[info.ord[m]] <= tp) lo = m; else hi = m - 1; }
      var tg = info.ord[lo], k = tg; while (k > 0 && !info.key[k]) k--;
      F.minPts = info.pts[tg] - 1; F.idx = k; F.err = null;
      var gen = F.gen, cfg = { codec: info.codec, description: info.desc, codedWidth: info.w, codedHeight: info.h, optimizeForLatency: false };
      F.dec = new VideoDecoder({ output: function (f) { if (gen !== F.gen) { f.close(); return; } if (f.timestamp < F.minPts) { f.close(); pump(); return; } F.q.push(f); kick(); pump(); }, error: function (e) { if (gen === F.gen) { F.err = e; kick(); } } });
      F.dec.configure(cfg);
    }
    F.supported = async function () { try { return !!(await VideoDecoder.isConfigSupported({ codec: info.codec, description: info.desc, codedWidth: info.w, codedHeight: info.h })).supported; } catch (e) { return false; } };
    F.get = async function (st) {
      var tp = st * 1e6;
      if (!F.dec || (F.q.length && tp < F.q[0].timestamp - 1000) || (!F.q.length && F.idx > 0 && tp < F.minPts) || (F.idx < info.n && tp > info.pts[Math.min(info.n - 1, F.idx)] + 3e6)) await start(tp);
      for (var guard = 0; guard < 4000; guard++) {
        while (F.q.length >= 2 && F.q[1].timestamp <= tp + 500) { F.q.shift().close(); pump(); }
        if (F.q.length >= 2 || (F.q.length === 1 && F.ended)) return F.q[0];
        if (F.err) throw F.err;
        pump();
        await new Promise(function (r) { F.wake = r; setTimeout(r, 5000); });
        if (F.q.length >= 2 || (F.q.length === 1 && F.ended)) break;
        if (F.q.length === 0 && F.ended) throw new Error("no frame");
      }
      if (F.q.length) return F.q[0];
      throw new Error("decoder timeout");
    };
    /* nach get: Vorrat auffüllen, solange gezeichnet/kodiert wird */
    F.ahead = function () { pump(); };
    /* v0.5: Decoder schon vor dem Schnitt an die Startstelle bringen, er dekodiert im Hintergrund bis dorthin vor */
    F.prime = function (st) { start(st * 1e6); pump(); };
    F.close = drop;
    return F;
  }
  async function doExport(fps, rso) {   /* rso (v0.51): { str, temporal } nur beim Restaurieren-Export, sonst undefined = normaler Export wie bisher */
    if (!V || V.exporting) return;
    var D = total(); if (!D) { expNote(t("nothing")); return; }
    if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") { expNote(t("noSupport")); return; }
    stopPlay(); V.exporting = true; V.fps = fps; cancelReq = false; renderModal();
    var extra = [], evs = {}, fxs = {};
    try {
      await loadMuxer();
      var vcfg = await pickVideoCodec(fps); if (!vcfg) { expNote(t("noSupport")); return; }
      var aiUsed = false;
      if (rso && rso.ai) { expNote(t("aiLoad")); if (!(await aiInit(rso.den))) { rso.ai = false; extra.push(t("aiFail") + " " + (AI && AI.msg || "")); } }
      expNote(t("audio"));
      var audio = await mixAudio(D), acfg = audio ? await pickAudio() : null;
      if (!audio || !acfg) { audio = null; if (P.clipVol > 0 || P.music) extra.push(t("noAudio")); }
      else if (acfg.mux === "opus") extra.push(t("opusNote"));
      var target = new Mp4Muxer.ArrayBufferTarget();
      var muxer = new Mp4Muxer.Muxer({ target: target, video: { codec: "avc", width: OW, height: OH, frameRate: fps },
        audio: audio ? { codec: acfg.mux, sampleRate: 48000, numberOfChannels: 2 } : undefined, fastStart: "in-memory", firstTimestampBehavior: "offset" });
      var encErr = null;
      var venc = new VideoEncoder({ output: function (c, m) { muxer.addVideoChunk(c, m); }, error: function (e) { encErr = e; } });
      venc.configure(vcfg);
      var cv = canvasEl(OW, OH), x = cv.getContext("2d"); x.imageSmoothingQuality = "high";
      var n = Math.max(1, Math.round(D * fps)), us = 1e6 / fps;
      /* Seit v0.42: Pipeline. Mehrere Video-Elemente je Clip suchen die nächsten Bilder gleichzeitig (jedes dekodiert auf einem eigenen Kern),
         während das aktuelle Bild gezeichnet und kodiert wird. Vorher wartete der Export bei jedem Bild auf genau einen Seek. */
      var LA = Math.max(2, Math.min(5, Math.floor((navigator.hardwareConcurrency || 4) / 2))), nEl = 0, jobs = [], nx = 0;
      var acquire = async function (c, st) {
        var pool = evs[c.id] || (evs[c.id] = []), h = null, bd = 1e9, k;
        for (k = 0; k < pool.length; k++) { if (!pool[k].busy) { var dd = Math.abs(pool[k].el.currentTime - st) + (pool[k].el.currentTime > st ? 5 : 0); if (dd < bd) { bd = dd; h = pool[k]; } } }
        if (!h) {
          if (nEl >= LA + 2) {   /* zu viele Decoder offen: einen freien Elementen anderer Clips abbauen */
            var ids = Object.keys(evs), found = false;
            for (var q = 0; q < ids.length && !found; q++) { var pl = evs[ids[q]]; for (var z = 0; z < pl.length; z++) { if (!pl[z].busy) { pl[z].el.removeAttribute("src"); pl[z].el.load(); pl.splice(z, 1); nEl--; found = true; break; } } }
          }
          h = { el: mkVid(c.url), busy: true }; pool.push(h); nEl++;
          await new Promise(function (res) { h.el.onloadeddata = res; h.el.onerror = res; setTimeout(res, 15000); });
          if (h.el.videoWidth * h.el.videoHeight > 8e6) LA = Math.min(LA, 3);   /* 4K-Material: weniger parallele Decoder, spart Speicher */
        }
        h.busy = true;
        if (Math.abs(h.el.currentTime - st) > 1e-4 || h.el.readyState < 2) await seekEl(h.el, st);
        return h;
      };
      /* schneller Pfad vorbereiten: für jeden benutzten Clip die Datei lesen, sonst bleibt es beim Video-Element */
      var fxDone = {};
      for (var q0 = 0; q0 < P.segs.length; q0++) {
        var c0 = clipById(P.segs[q0].clip); if (!c0 || fxDone[c0.id]) continue; fxDone[c0.id] = true;
        try { if (typeof VideoDecoder !== "undefined" && typeof EncodedVideoChunk !== "undefined" && c0.file && !window.SF_NOFAST) { var inf = await mp4Info(c0.file), FF = inf && mkFast(inf); if (FF && await FF.supported()) { FF.close(); fxs[c0.id] = { info: inf, rc: null, bad: false }; } } } catch (e0) { /* Video-Element */ }
      }
      /* v0.5: je Schnitt ein eigener Decoder; die nächsten AH Schnitte starten schon vorher und dekodieren im Hintergrund bis zu ihrem ersten Bild.
         So wartet der Export bei schnellen Schnitten nicht mehr jedes Mal, bis der Decoder vom letzten Keyframe bis zur Startstelle durch ist. */
      var segDec = {}, AH = (navigator.hardwareConcurrency || 4) >= 8 ? 4 : 3, segLo = 0;
      var decFor = function (si) {
        if (segDec[si]) return segDec[si];
        var g0 = P.segs[si], c1 = g0 && clipById(g0.clip), fz1 = c1 && fxs[c1.id]; if (!fz1 || fz1.bad) return null;
        var F1 = mkFast(fz1.info); F1.prime(Math.min(srcTimeFor(g0, 0) + 0.5 / fps * spOf(g0), Math.max(0, c1.dur - 0.01))); segDec[si] = F1; return F1;
      };
      var segTo = function (si) {
        for (var k4 in segDec) if (+k4 < si) { segDec[k4].close(); delete segDec[k4]; }
        for (var a4 = si; a4 < Math.min(P.segs.length, si + 1 + AH); a4++) decFor(a4);
      };
      var plan = function (i) {
        var T = Math.min(i / fps, D - 1e-4), g = segAt(T) || P.segs[P.segs.length - 1], c = clipById(g.clip), tt = T - g.start;
        var st = Math.min(srcTimeFor(g, tt) + 0.5 / fps * spOf(g), Math.max(0, c.dur - 0.01));   // halber Ausgabe-Frame in Quellzeit, sonst landet die Zeitlupe genau auf Bildgrenzen
        var fz = fxs[c.id];
        return { i: i, T: T, g: g, c: c, tt: tt, st: st, fast: !!fz, p: fz ? null : acquire(c, st) };
      };
      for (var i = 0; i < n; i++) {
        if (cancelReq || encErr || !V) break;
        while (jobs.length < LA && nx < n) jobs.push(plan(nx++));
        var jb = jobs.shift(), h = null, ev = null, sw = 0, sh = 0, fz = fxs[jb.c.id];
        if (jb.fast && fz && !fz.bad) {
          try {
            var si = P.segs.indexOf(jb.g); if (si !== segLo) { segLo = si; } segTo(si);
            var FD = decFor(si); if (!FD) throw new Error("no decoder");
            var fr = await FD.get(jb.st); FD.ahead();
            var dw = fr.displayWidth, dh = fr.displayHeight, rt = fz.info.rot;
            if (!rt) { ev = fr; sw = dw; sh = dh; }
            else {
              var rw = rt === 180 ? dw : dh, rh = rt === 180 ? dh : dw;
              if (!fz.rc || fz.rc.width !== rw || fz.rc.height !== rh) { fz.rc = canvasEl(rw, rh); fz.rx = fz.rc.getContext("2d"); }
              fz.rx.setTransform(1, 0, 0, 1, 0, 0);
              if (rt === 90) fz.rx.setTransform(0, 1, -1, 0, rw, 0); else if (rt === 180) fz.rx.setTransform(-1, 0, 0, -1, rw, rh); else fz.rx.setTransform(0, -1, 1, 0, 0, rh);
              fz.rx.drawImage(fr, 0, 0); fz.rx.setTransform(1, 0, 0, 1, 0, 0);
              ev = fz.rc; sw = rw; sh = rh;
            }
          } catch (e1) { fz.bad = true; Object.keys(segDec).forEach(function (k5) { try { segDec[k5].close(); } catch (e2) {} delete segDec[k5]; }); ev = null; }
        }
        if (!ev) { if (!jb.p) jb.p = acquire(jb.c, jb.st); h = await jb.p; ev = h.el; sw = ev.videoWidth; sh = ev.videoHeight; }
        if (rso && sw) {
          if (rso.str > 0) { var rsc = rsApply(ev, sw, sh, jb.g.id, { str: rso.str, temporal: rso.temporal, n: i }); if (rsc) ev = rsc; }
          if (rso.ai) {   /* KI rechnet auf der Größe, die das Bild im Export später hat (Schnell) bzw. doppelt so groß (Hoch), geteilt durch 4 */
            var kd = (jb.g.fit === "fit" ? Math.min(OW / sw, OH / sh) : Math.max(OW / sw, OH / sh)) * rso.q / 4, Wi = Math.max(16, Math.round(sw * kd)), Hi = Math.max(16, Math.round(sh * kd));
            var cap = window.SF_AICAP || 1.2e6; if (Wi * Hi > cap) { var scl = Math.sqrt(cap / (Wi * Hi)); Wi = Math.round(Wi * scl); Hi = Math.round(Hi * scl); }
            try { var aic = aiRun(ev, sw, sh, Wi, Hi); if (aic) { ev = aic; sw = aic.width; sh = aic.height; aiUsed = true; } } catch (eA) { rso.ai = false; extra.push(t("aiFail") + " " + ((eA && eA.message) || eA)); }
          }
        }
        x.fillStyle = "#000"; x.fillRect(0, 0, OW, OH);
        if (sw) drawSeg(x, OW, OH, ev, sw, sh, jb.g, jb.tt, null);
        drawFx(x, OW, OH, fxActive(jb.T, true), jb.T);
        if (ppOn()) ppApply(x, OW, OH, jb.T, "ex");
        if (h) h.busy = false;
        var vf = new VideoFrame(cv, { timestamp: Math.round(i * us), duration: Math.round(us) });
        venc.encode(vf, { keyFrame: i % fps === 0 }); vf.close();
        if (aiUsed && AI && AI.dev) await AI.dev.queue.onSubmittedWorkDone();
        while (venc.encodeQueueSize > 8) await new Promise(function (r2) { setTimeout(r2, 3); });
        if (i % 5 === 0 || aiUsed) expNote((rso ? t("rsWork") : "") + fmt(t("working"), { i: i + 1, n: n, p: Math.round(i / n * 100) }));
      }
      if (encErr) throw encErr;
      if (cancelReq || !V) { venc.close(); expNote(t("cancelled")); return; }
      await venc.flush(); venc.close();
      if (audio) {
        var aenc = new AudioEncoder({ output: function (c2, m2) { muxer.addAudioChunk(c2, m2); }, error: function (e) { encErr = e; } });
        aenc.configure(acfg.cfg);
        var len = Math.min(audio.length, Math.round(D * 48000)), L = audio.getChannelData(0), R = audio.getChannelData(1);
        for (var s = 0; s < len; s += 1024) {
          var k = Math.min(1024, len - s), buf = new Float32Array(k * 2); buf.set(L.subarray(s, s + k), 0); buf.set(R.subarray(s, s + k), k);
          var ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(s / 48000 * 1e6), data: buf });
          aenc.encode(ad); ad.close();
          if (aenc.encodeQueueSize > 50) await new Promise(function (r3) { setTimeout(r3, 2); });
        }
        await aenc.flush(); aenc.close();
        if (encErr) throw encErr;
      }
      muxer.finalize();
      var blob = new Blob([target.buffer], { type: "video/mp4" }), url = URL.createObjectURL(blob), a = document.createElement("a");
      var d = new Date(), p2 = function (v) { return String(v).padStart(2, "0"); };
      a.href = url; a.download = "skapeform-" + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + "-" + p2(d.getHours()) + p2(d.getMinutes()) + ".mp4";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
      if (V) V.lastExport = blob.size;
      expNote([fmt(t("done"), { mb: (blob.size / 1048576).toFixed(1).replace(".", lang === "de" ? "," : ".") })].concat(extra).join(" "));
    } catch (e) {
      expNote(fmt(t("failed"), { e: (e && e.message) || e }));
    } finally {
      if (typeof segDec !== "undefined" && segDec) Object.keys(segDec).forEach(function (k3) { try { segDec[k3].close(); } catch (e3) {} });
      Object.keys(evs).forEach(function (k2) { evs[k2].forEach(function (h2) { h2.el.removeAttribute("src"); h2.el.load(); }); });
      if (V) { V.exporting = false; renderModal(true); }
    }
  }

  // ---------- Restaurieren-Export (seit v0.51) ----------
  /* Nur für die Extra-Option im Export-Dialog. Jedes Quellbild (in seiner eigenen Auflösung, also im Raster der Kompression) läuft
     durch eine Kette von WebGL-Pässen, erst danach wird es wie gewohnt in den Schnitt gezeichnet:
       1–2  Deblocking waagrecht/senkrecht: Stufen an den 4er/8er-Blockgrenzen (Transformraster von H.264) glätten, wenn beidseits ruhig und die Stufe klein ist (keine echte Kante)
       3    kantenerhaltendes Entrauschen 5×5 (Rauschen, Mückenrauschen um Kanten)
       4    zeitlich: ruhige Bildteile mit dem vorigen Ergebnis mischen (beruhigt Kompressionsflimmern), Bewegung bleibt scharf; neu ab jedem Schnitt
       5    Viertel-Auflösung weichzeichnen (für Banding und Mikrokontrast)
       6    Endpass: Banding in Flächen auflösen + Dither, Kanten mit Halo-Begrenzung nachschärfen, Mikrokontrast, Farbtiefe */
  var RS = null;
  var RS_HEAD = "precision highp float;varying vec2 v;uniform sampler2D S;uniform vec2 px,sz;uniform float st;float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}";
  var RS_DEB = RS_HEAD + "uniform vec2 dir;" +
    "vec3 at(float o){return texture2D(S,v+dir*px*o).rgb;}" +
    "void main(){vec3 c=texture2D(S,v).rgb;float co=dir.x>.5?floor(gl_FragCoord.x):(sz.y-1.-floor(gl_FragCoord.y));float sg=dir.x>.5?1.:-1.;" +
    "float i=mod(co,4.);float bd;if(i<1.5)bd=-(i+.5);else bd=4.-i-.5;" +
    /* Proben links/rechts der Grenze (in Leserichtung), bei senkrechter Richtung ist y im GL-Raum gespiegelt */
    "float b0=bd*sg;vec3 p0=at(b0-.5*sg),q0=at(b0+.5*sg),p1=at(b0-1.5*sg),q1=at(b0+1.5*sg),p2=at(b0-2.5*sg),q2=at(b0+2.5*sg);" +
    "float stp=abs(lum(q0)-lum(p0)),fa=abs(lum(p1)-lum(p0))+abs(lum(p2)-lum(p1)),fb=abs(lum(q1)-lum(q0))+abs(lum(q2)-lum(q1));" +
    "float al=.02+.1*st,be=.015+.05*st;if(stp>al||fa>be||fb>be){gl_FragColor=vec4(c,1.);return;}" +
    "vec3 m=(p2+p1+p0+q0+q1+q2)/6.;float w=(1.-abs(bd)/2.5)*(.6+.4*st);gl_FragColor=vec4(mix(c,m,w),1.);}";
  var RS_BIL = RS_HEAD + "void main(){vec3 c=texture2D(S,v).rgb;float lc=lum(c),sr=.018+.05*st;vec3 a=vec3(0.);float ws=0.;" +
    "for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 o=vec2(float(i),float(j));vec3 q=texture2D(S,v+o*px).rgb;float d=(lum(q)-lc)/sr;float w=exp(-dot(o,o)/4.5-d*d);a+=q*w;ws+=w;}" +
    "gl_FragColor=vec4(mix(c,a/ws,.35+.6*st),1.);}";
  var RS_TMP = RS_HEAD + "uniform sampler2D Pv;uniform float tw;void main(){vec3 c=texture2D(S,v).rgb,p=texture2D(Pv,v).rgb;" +
    "float d=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j))*px*2.;d+=abs(lum(texture2D(S,v+o).rgb)-lum(texture2D(Pv,v+o).rgb));}d/=9.;" +
    "float w=tw*exp(-pow(d/(.012+.02*st),2.));gl_FragColor=vec4(mix(c,p,w),1.);}";
  var RS_FIN = RS_HEAD + "uniform sampler2D B;float h12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}uniform float seed;" +
    "void main(){vec3 c=texture2D(S,v).rgb,mn=c,mx=c,bl=c*4.;" +
    "for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){if(i==0&&j==0)continue;vec3 q=texture2D(S,v+vec2(float(i),float(j))*px).rgb;mn=min(mn,q);mx=max(mx,q);bl+=q*((i==0||j==0)?2.:1.);}bl/=16.;" +
    "vec3 bq=texture2D(B,v).rgb;float lc=lum(c),lb=lum(bq),rng=lum(mx)-lum(mn);" +
    /* Banding: in Flächen (kleiner Bereich, nah am weichen Bild) zur weichen Version + Dither */
    "float fl=(1.-smoothstep(.01,.04+.03*st,rng))*(1.-smoothstep(.015,.05,abs(lc-lb)));c=mix(c,bq,fl*(.35+.4*st));" +
    /* Schärfen mit Halo-Begrenzung */
    "float ed=smoothstep(.02,.1,rng);vec3 sh=c+(c-bl)*(.5+1.6*st)*ed;float m=.01+.02*st;c=clamp(sh,mn-m,mx+m);" +
    /* Mikrokontrast und Farbtiefe */
    "float l=lum(c),mid=1.-pow(abs(l*2.-1.),2.);c+=vec3(l-lb)*(.25+.5*st)*mid;" +
    "l=lum(c);c=mix(vec3(l),c,1.+.14*st*mid);c=(c-.5)*(1.+.05*st)+.5;" +
    "c+=(h12(gl_FragCoord.xy+seed)-.5)*(1.2/255.);gl_FragColor=vec4(clamp(c,0.,1.),1.);}";
  function rsGL() {
    if (RS) return RS.ok ? RS : null;
    RS = { ok: false };
    try {
      var cv = canvasEl(2, 2), gl = cv.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true, depth: false });
      if (!gl) return null;
      var mk = function (fs) {
        var sh = function (ty, src) { var x0 = gl.createShader(ty); gl.shaderSource(x0, src); gl.compileShader(x0); if (!gl.getShaderParameter(x0, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x0)); return x0; };
        var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, PP_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(pr, 0, "a"); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
        var u = {}, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(pr, i).name; u[nm] = gl.getUniformLocation(pr, nm); }
        return { p: pr, u: u };
      };
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      RS.cv = cv; RS.gl = gl; RS.deb = mk(RS_DEB); RS.bil = mk(RS_BIL); RS.tmp = mk(RS_TMP); RS.down = mk(PP_DOWN); RS.blur = mk(PP_BLUR); RS.fin = mk(RS_FIN);
      RS.T = {}; RS.w = 0; RS.h = 0; RS.key = null; RS.ok = true;
    } catch (e) { RS.ok = false; return null; }
    return RS;
  }
  function rsTarget(gl, w, h) {
    var t0 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t0, 0);
    return { t: t0, f: f, w: w, h: h };
  }
  /* src: VideoFrame, Video-Element oder Canvas in Quellgröße sw × sh. key: neuer Wert = neuer Schnitt, das zeitliche Gedächtnis startet neu.
     Gibt eine Canvas in Quellgröße zurück oder null (dann bleibt das Bild unbearbeitet). */
  function rsApply(src, sw, sh, key, opt) {
    var o = rsGL(); if (!o || !sw || !sh) return null;
    var gl = o.gl, T = o.T, st = clamp(opt.str, 0, 1), w4 = Math.max(1, Math.ceil(sw / 4)), h4 = Math.max(1, Math.ceil(sh / 4));
    if (o.w !== sw || o.h !== sh) {
      Object.keys(T).forEach(function (k) { if (T[k].t) { gl.deleteTexture(T[k].t); gl.deleteFramebuffer(T[k].f); } });
      o.cv.width = sw; o.cv.height = sh; o.w = sw; o.h = sh; o.key = null;
      T.a = rsTarget(gl, sw, sh); T.b = rsTarget(gl, sw, sh); T.p0 = rsTarget(gl, sw, sh); T.p1 = rsTarget(gl, sw, sh); T.s1 = rsTarget(gl, w4, h4); T.s2 = rsTarget(gl, w4, h4);
      T.src = { t: gl.createTexture() }; gl.bindTexture(gl.TEXTURE_2D, T.src.t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.src.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { return null; }
    var pass = function (prog, inT, out, set) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null); gl.viewport(0, 0, out ? out.w : sw, out ? out.h : sh);
      gl.useProgram(prog.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, inT); gl.uniform1i(prog.u.S, 0);
      if (prog.u.px) gl.uniform2f(prog.u.px, 1 / sw, 1 / sh); if (prog.u.sz) gl.uniform2f(prog.u.sz, sw, sh); if (prog.u.st) gl.uniform1f(prog.u.st, st);
      if (set) set(prog.u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    pass(o.deb, T.src.t, T.a, function (u) { gl.uniform2f(u.dir, 1, 0); });
    pass(o.deb, T.a.t, T.b, function (u) { gl.uniform2f(u.dir, 0, 1); });
    pass(o.bil, T.b.t, T.a);
    /* zeitlich: Ergebnis in p1, vorheriges in p0; danach tauschen */
    var fresh = o.key !== key || !opt.temporal; o.key = key;
    pass(o.tmp, T.a.t, T.p1, function (u) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fresh ? T.a.t : T.p0.t); gl.uniform1i(u.Pv, 1); gl.uniform1f(u.tw, fresh ? 0 : 0.35 + 0.3 * st); gl.activeTexture(gl.TEXTURE0); });
    var cur = T.p1; T.p1 = T.p0; T.p0 = cur;
    /* Viertel-Auflösung weich */
    pass(o.down, cur.t, T.s1, function (u) { gl.uniform2f(u.px, 1 / sw, 1 / sh); });
    for (var i = 0; i < 2; i++) {
      pass(o.blur, T.s1.t, T.s2, function (u) { gl.uniform2f(u.d, (1 + i) / w4, 0); });
      pass(o.blur, T.s2.t, T.s1, function (u) { gl.uniform2f(u.d, 0, (1 + i) / h4); });
    }
    pass(o.fin, cur.t, null, function (u) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.s1.t); gl.uniform1i(u.B, 1); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(u.seed, (opt.n || 0) % 997); });
    return o.cv;
  }

  // ---------- KI-Aufwertung im Restaurieren-Export (seit v0.52) ----------
  /* Real-ESRGAN „realesr-general-x4v3“ (SRVGGNetCompact, BSD-3, Xintao Wang) als WebGPU-Rechnung im Browser.
     Netz: Faltung 3→64, 32 × (Faltung 64→64 + PReLU), Faltung 64→48, Pixel-Shuffle ×4, plus das ×4 vergrößerte Eingangsbild.
     Gewichte: skapeform-ai/realesr-general-x4v3.bin (float16, erst x4v3, dann die Entrausch-Variante wdn). Der Entrausch-Regler
     mischt beide wie im Original (Gewichte = (1 − e) · x4v3 + e · wdn). Gerechnet wird in Streifen mit 36 Zeilen Überlappung,
     damit große Bilder in die Speichergrenzen der Grafikkarte passen; die Ränder der Streifen sind dadurch exakt. */
  var AI = null, AI_HALO = 36, AI_URL = "skapeform-ai/realesr-general-x4v3.bin";
  var AI_LAYERS = (function () {
    var L = [], off = 0, ci = 3;
    for (var i = 0; i < 34; i++) {
      var co = i === 33 ? 48 : 64, l = { ci: ci, co: co, w: off }; off += co * ci * 9; l.b = off; off += co;
      if (i < 33) { l.a = off; off += co; } else l.a = 0;
      L.push(l); ci = co;
    }
    L.n = off; return L;
  })();
  var AI_CONV = "struct P{W:u32,H:u32,CI:u32,CO:u32,wo:u32,bo:u32,ao:u32,act:u32};" +
    "@group(0)@binding(0)var<uniform>p:P;@group(0)@binding(1)var<storage,read>wt:array<f32>;@group(0)@binding(2)var<storage,read>src:array<f32>;@group(0)@binding(3)var<storage,read_write>dst:array<f32>;" +
    "var<workgroup>tile:array<f32,2592>;var<workgroup>wsh:array<f32,1152>;" +
    "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u,@builtin(local_invocation_id)l:vec3u,@builtin(workgroup_id)wg:vec3u,@builtin(local_invocation_index)li:u32){" +
    "let co0=wg.z*16u;let ox=i32(wg.x*16u)-1;let oy=i32(wg.y*16u)-1;let WH=p.W*p.H;var acc:array<f32,16>;for(var k=0u;k<16u;k++){acc[k]=0.0;}" +
    "for(var c0=0u;c0<p.CI;c0+=8u){let nc=min(8u,p.CI-c0);" +
    "for(var i=li;i<2592u;i+=256u){let c=i/324u;let r=i%324u;let sx=ox+i32(r%18u);let sy=oy+i32(r/18u);var v=0.0;" +
    "if(c<nc&&sx>=0&&sy>=0&&sx<i32(p.W)&&sy<i32(p.H)){v=src[(c0+c)*WH+u32(sy)*p.W+u32(sx)];}tile[i]=v;}" +
    "for(var i=li;i<1152u;i+=256u){let co=i/72u;let r=i%72u;let c=r/9u;let t=r%9u;var v=0.0;" +
    "if(co0+co<p.CO&&c<nc){v=wt[p.wo+((co0+co)*p.CI+c0+c)*9u+t];}wsh[i]=v;}" +
    "workgroupBarrier();" +
    "for(var c=0u;c<nc;c++){for(var t=0u;t<9u;t++){let v=tile[c*324u+(l.y+t/3u)*18u+l.x+t%3u];let wb=c*9u+t;" +
    "for(var k=0u;k<16u;k++){acc[k]+=v*wsh[k*72u+wb];}}}" +
    "workgroupBarrier();}" +
    "if(g.x<p.W&&g.y<p.H){for(var k=0u;k<16u;k++){let co=co0+k;if(co<p.CO){var o=acc[k]+wt[p.bo+co];if(p.act==1u&&o<0.0){o=o*wt[p.ao+co];}dst[co*WH+g.y*p.W+g.x]=o;}}}}";
  var AI_PREP = "struct Q{W:u32,H:u32,r0:u32,Hin:u32,Win:u32,n:u32,a:u32,b:u32};" +
    "@group(0)@binding(0)var<uniform>q:Q;@group(0)@binding(1)var tx:texture_2d<f32>;@group(0)@binding(2)var sm:sampler;@group(0)@binding(3)var<storage,read_write>dst:array<f32>;" +
    "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u){if(g.x>=q.W||g.y>=q.H){return;}" +
    "let Y=f32(q.r0+g.y);let X=f32(g.x);var c=vec3f(0.0);let n=f32(q.n);" +
    "for(var j=0u;j<q.n;j++){for(var i=0u;i<q.n;i++){let uv=vec2f((X+(f32(i)+0.5)/n)/f32(q.Win),(Y+(f32(j)+0.5)/n)/f32(q.Hin));c+=textureSampleLevel(tx,sm,uv,0.0).rgb;}}" +
    "c/=n*n;let WH=q.W*q.H;let o=g.y*q.W+g.x;dst[o]=c.r;dst[WH+o]=c.g;dst[2u*WH+o]=c.b;}";
  var AI_POST = "struct R{W:u32,H:u32,y0:u32,y1:u32,r0:u32,a:u32,b:u32,c:u32};" +
    "@group(0)@binding(0)var<uniform>r:R;@group(0)@binding(1)var<storage,read>f:array<f32>;@group(0)@binding(2)var<storage,read>inp:array<f32>;@group(0)@binding(3)var out:texture_storage_2d<rgba8unorm,write>;" +
    "@compute @workgroup_size(16,16,1)fn main(@builtin(global_invocation_id)g:vec3u){let X=g.x;let Yl=g.y+r.y0*4u;if(X>=r.W*4u||Yl>=r.y1*4u){return;}" +
    "let ix=X/4u;let iy=Yl/4u;let WH=r.W*r.H;let o=iy*r.W+ix;let s=(Yl%4u)*4u+X%4u;var c=vec3f(0.0);" +
    "for(var ch=0u;ch<3u;ch++){c[ch]=f[(ch*16u+s)*WH+o]+inp[ch*WH+o];}" +
    "textureStore(out,vec2u(X,(r.r0+iy)*4u+Yl%4u),vec4f(clamp(c,vec3f(0.0),vec3f(1.0)),1.0));}";
  var AI_BLIT = "@group(0)@binding(0)var tx:texture_2d<f32>;@group(0)@binding(1)var sm:sampler;struct O{@builtin(position)p:vec4f,@location(0)uv:vec2f};" +
    "@vertex fn vs(@builtin(vertex_index)i:u32)->O{var P=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));var o:O;o.p=vec4f(P[i],0.,1.);o.uv=vec2f((P[i].x+1.)*.5,1.-(P[i].y+1.)*.5);return o;}" +
    "@fragment fn fs(i:O)->@location(0)vec4f{return textureSampleLevel(tx,sm,i.uv,0.0);}";
  function f16(h) { var s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 5.960464477539063e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * Math.pow(2, e - 15) * (1 + m / 1024); }
  async function aiInit(den) {
    if (AI && AI.err) return null;
    try {
      if (!AI) {
        if (!navigator.gpu) throw new Error("WebGPU");
        var ad = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }); if (!ad) throw new Error("WebGPU");
        var lim = ad.limits, dev = await ad.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize } });
        var res = await fetch(AI_URL); if (!res.ok) throw new Error(AI_URL);
        var u16 = new Uint16Array(await res.arrayBuffer()); if (u16.length !== AI_LAYERS.n * 2) throw new Error("weights");
        var A = { dev: dev, raw: u16, den: -1, maxB: Math.min(lim.maxStorageBufferBindingSize, lim.maxBufferSize) };
        var cp = function (code) { var m = dev.createShaderModule({ code: code }); return dev.createComputePipeline({ layout: "auto", compute: { module: m, entryPoint: "main" } }); };
        A.conv = cp(AI_CONV); A.prep = cp(AI_PREP); A.post = cp(AI_POST);
        var bm = dev.createShaderModule({ code: AI_BLIT }); A.fmt = navigator.gpu.getPreferredCanvasFormat();
        A.blit = dev.createRenderPipeline({ layout: "auto", vertex: { module: bm, entryPoint: "vs" }, fragment: { module: bm, entryPoint: "fs", targets: [{ format: A.fmt }] }, primitive: { topology: "triangle-list" } });
        A.smp = dev.createSampler({ magFilter: "linear", minFilter: "linear" });
        A.wbuf = dev.createBuffer({ size: AI_LAYERS.n * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        A.ubuf = []; for (var i = 0; i < 36; i++) A.ubuf.push(dev.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
        A.gcv = canvasEl(4, 4); A.ctx = A.gcv.getContext("webgpu"); A.ctx.configure({ device: dev, format: A.fmt, alphaMode: "opaque" });
        A.out2 = canvasEl(4, 4); A.ox = A.out2.getContext("2d");
        dev.lost.then(function () { if (AI) AI.err = true; });
        AI = A;
      }
      if (Math.abs(AI.den - den) > 1e-4) {                     /* Entrausch-Mischung wie im Original: (1 − e) · x4v3 + e · wdn */
        var n = AI_LAYERS.n, f = new Float32Array(n), r = AI.raw;
        for (var k = 0; k < n; k++) f[k] = (1 - den) * f16(r[k]) + den * f16(r[n + k]);
        AI.dev.queue.writeBuffer(AI.wbuf, 0, f); AI.den = den;
      }
      return AI;
    } catch (e) { AI = { err: true, msg: (e && e.message) || String(e) }; return null; }
  }
  function aiAlloc(A, Win, Hin, sw, sh) {
    if (A.Win === Win && A.Hin === Hin && A.sw === sw && A.sh === sh) return;
    var dev = A.dev;
    ["inp", "fa", "fb", "src", "out"].forEach(function (k) { if (A[k]) A[k].destroy(); });
    var rows = Math.floor(A.maxB / (64 * Win * 4)) - 2 * AI_HALO; if (rows < 16) throw new Error("zu breit");
    A.rows = Math.min(Hin, rows); A.HS = Math.min(Hin, A.rows + 2 * AI_HALO);
    A.inp = dev.createBuffer({ size: 3 * Win * A.HS * 4, usage: GPUBufferUsage.STORAGE });
    A.fa = dev.createBuffer({ size: 64 * Win * A.HS * 4, usage: GPUBufferUsage.STORAGE });
    A.fb = dev.createBuffer({ size: 64 * Win * A.HS * 4, usage: GPUBufferUsage.STORAGE });
    A.src = dev.createTexture({ size: [sw, sh], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    A.out = dev.createTexture({ size: [Win * 4, Hin * 4], format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING });
    A.Win = Win; A.Hin = Hin; A.sw = sw; A.sh = sh;
    var bg = function (pl, ents) { return dev.createBindGroup({ layout: pl.getBindGroupLayout(0), entries: ents.map(function (r, i) { return { binding: i, resource: r }; }) }); };
    A.bConv = AI_LAYERS.map(function (l, i) { var s = i === 0 ? A.inp : i % 2 ? A.fa : A.fb, d = i % 2 ? A.fb : A.fa; return bg(A.conv, [{ buffer: A.ubuf[i] }, { buffer: A.wbuf }, { buffer: s }, { buffer: d }]); });
    A.bPrep = bg(A.prep, [{ buffer: A.ubuf[34] }, A.src.createView(), A.smp, { buffer: A.inp }]);
    A.bPost = bg(A.post, [{ buffer: A.ubuf[35] }, { buffer: A.fb }, { buffer: A.inp }, A.out.createView()]);
    A.bBlit = bg(A.blit, [A.out.createView(), A.smp]);
    A.gcv.width = Win * 4; A.gcv.height = Hin * 4; A.out2.width = Win * 4; A.out2.height = Hin * 4;
  }
  /* Rechnet ein Quellbild (Canvas, VideoFrame oder Video in sw × sh) auf Win × Hin verkleinert durch das Netz und gibt eine Canvas in 4 × Win × 4 × Hin zurück. */
  function aiRun(src, sw, sh, Win, Hin) {
    var A = AI; if (!A || A.err) return null;
    aiAlloc(A, Win, Hin, sw, sh);
    var dev = A.dev, q = dev.queue, n = Math.max(1, Math.min(4, Math.round(sw / Win)));
    q.copyExternalImageToTexture({ source: src }, { texture: A.src }, [sw, sh]);
    for (var y0 = 0; y0 < Hin; y0 += A.rows) {
      var y1 = Math.min(Hin, y0 + A.rows), r0 = Math.max(0, y0 - AI_HALO), r1 = Math.min(Hin, y1 + AI_HALO), H = r1 - r0;
      q.writeBuffer(A.ubuf[34], 0, new Uint32Array([Win, H, r0, Hin, Win, n, 0, 0]));
      AI_LAYERS.forEach(function (l, i) { q.writeBuffer(A.ubuf[i], 0, new Uint32Array([Win, H, l.ci, l.co, l.w, l.b, l.a, i < 33 ? 1 : 0])); });
      q.writeBuffer(A.ubuf[35], 0, new Uint32Array([Win, H, y0 - r0, y1 - r0, r0, 0, 0, 0]));
      var enc = dev.createCommandEncoder(), ps = enc.beginComputePass();
      ps.setPipeline(A.prep); ps.setBindGroup(0, A.bPrep); ps.dispatchWorkgroups(Math.ceil(Win / 16), Math.ceil(H / 16));
      ps.setPipeline(A.conv);
      for (var i = 0; i < AI_LAYERS.length; i++) { ps.setBindGroup(0, A.bConv[i]); ps.dispatchWorkgroups(Math.ceil(Win / 16), Math.ceil(H / 16), Math.ceil(AI_LAYERS[i].co / 16)); }
      ps.setPipeline(A.post); ps.setBindGroup(0, A.bPost); ps.dispatchWorkgroups(Math.ceil(Win * 4 / 16), Math.ceil((y1 - y0) * 4 / 16));
      ps.end(); q.submit([enc.finish()]);
    }
    var e2 = dev.createCommandEncoder(), rp = e2.beginRenderPass({ colorAttachments: [{ view: A.ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
    rp.setPipeline(A.blit); rp.setBindGroup(0, A.bBlit); rp.draw(3); rp.end(); q.submit([e2.finish()]);
    A.ox.drawImage(A.gcv, 0, 0);                          /* im selben Schritt in eine normale Canvas kopieren */
    return A.out2;
  }

  // ---------- Post Production (seit v0.5) ----------
  /* Bildbearbeitung für den ganzen Schnitt als WebGL-Shader: das fertige Bild (Clip + Animation + Effekte) wird hochgeladen,
     einmal auf ein Viertel verkleinert und weichgezeichnet (für Klarheit und Dunst), dann rechnet ein Pass alle Regler. Kostet auf
     der Grafikkarte nur wenige Zugriffe je Bildpunkt. Getrennte Leinwände für Vorschau ("pv") und Export ("ex"). */
  var PP_KEYS = [["ppLight", ["exp", "bri", "con", "hi", "sh", "blk"]], ["ppColor", ["sat", "vib", "tmp", "tnt"]], ["ppDetail", ["cla", "shp", "dh"]], ["ppLook", ["vig", "grn"]], ["ppRepair", ["rec"]]];
  var PP_POS = { shp: 1, grn: 1, rec: 1 };            // nur 0…100
  var PPX = {}, ppWarned = false;
  function ppOn() { var o = P.pp; if (!o.on) return false; for (var k in o) if (k !== "on" && o[k]) return true; return false; }
  var PP_VS = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
  var PP_DOWN = "precision highp float;varying vec2 v;uniform sampler2D S;uniform vec2 px;void main(){gl_FragColor=(texture2D(S,v+px*vec2(-1.,-1.))+texture2D(S,v+px*vec2(1.,-1.))+texture2D(S,v+px*vec2(-1.,1.))+texture2D(S,v+px*vec2(1.,1.)))*.25;}";
  var PP_BLUR = "precision highp float;varying vec2 v;uniform sampler2D S;uniform vec2 d;void main(){vec4 c=texture2D(S,v)*.2270;" +
    "c+=(texture2D(S,v+d*1.3846)+texture2D(S,v-d*1.3846))*.3162;c+=(texture2D(S,v+d*3.2308)+texture2D(S,v-d*3.2308))*.0703;gl_FragColor=c;}";
  var PP_FIN = "precision highp float;varying vec2 v;uniform sampler2D S,B;uniform vec2 px,asp,res;uniform float u_exp,u_bri,u_con,u_hi,u_sh,u_blk,u_sat,u_vib,u_tmp,u_tnt,u_cla,u_shp,u_dh,u_vig,u_grn,u_rec,u_seed;" +
    "float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}" +
    "float h12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}" +
    "void main(){vec3 c=texture2D(S,v).rgb;" +
    "vec3 n1=texture2D(S,v+vec2(px.x,0.)).rgb,n2=texture2D(S,v-vec2(px.x,0.)).rgb,n3=texture2D(S,v+vec2(0.,px.y)).rgb,n4=texture2D(S,v-vec2(0.,px.y)).rgb;" +
    "vec3 d1=texture2D(S,v+px).rgb,d2=texture2D(S,v-px).rgb,d3=texture2D(S,v+vec2(px.x,-px.y)).rgb,d4=texture2D(S,v+vec2(-px.x,px.y)).rgb;" +
    "vec3 avg=(c*4.+(n1+n2+n3+n4)*2.+(d1+d2+d3+d4))/16.;float lc=lum(c);" +
    "float grad=length(vec2(lum(n1)-lum(n2),lum(n3)-lum(n4)));" +
    /* Kompression reparieren: kantenerhaltend glätten (Blöcke, Mückenrauschen), echte Kanten nachschärfen */
    "if(u_rec>0.){float sg=.03+.05*u_rec;vec3 acc=c;float ws=1.,w;" +
    "w=exp(-pow((lum(n1)-lc)/sg,2.));acc+=n1*w;ws+=w;w=exp(-pow((lum(n2)-lc)/sg,2.));acc+=n2*w;ws+=w;w=exp(-pow((lum(n3)-lc)/sg,2.));acc+=n3*w;ws+=w;w=exp(-pow((lum(n4)-lc)/sg,2.));acc+=n4*w;ws+=w;" +
    "w=exp(-pow((lum(d1)-lc)/sg,2.))*.7;acc+=d1*w;ws+=w;w=exp(-pow((lum(d2)-lc)/sg,2.))*.7;acc+=d2*w;ws+=w;w=exp(-pow((lum(d3)-lc)/sg,2.))*.7;acc+=d3*w;ws+=w;w=exp(-pow((lum(d4)-lc)/sg,2.))*.7;acc+=d4*w;ws+=w;" +
    "float edge=smoothstep(.025,.14,grad);c=mix(c,acc/ws,u_rec*.85*(1.-edge));" +
    /* große Blockstufen und Farbstreifen in ruhigen Flächen: dort zur weichen Viertel-Auflösung hin mischen */
    "vec3 bq=texture2D(B,v).rgb;float fl=(1.-smoothstep(.02,.05+.05*u_rec,abs(lc-lum(bq))))*(1.-smoothstep(.01,.06,grad));c=mix(c,bq,u_rec*.7*fl);" +
    "c+=(c-avg)*u_rec*1.5*edge;}" +
    "if(u_shp>0.)c+=(c-avg)*u_shp*2.4*smoothstep(.004,.03,grad);" +
    "vec3 bl=texture2D(B,v).rgb;float lb=lum(bl);" +
    "c*=exp2(u_exp*1.5);" +
    "c*=vec3(1.+u_tmp*.12,1.-u_tnt*.09,1.-u_tmp*.12);" +
    "if(u_dh>0.){float k=u_dh*.38*min(bl.r,min(bl.g,bl.b));c=(c-k)/(1.-k);}else if(u_dh<0.)c=mix(c,vec3(lb*.9+.1),-u_dh*.35);" +
    "float l=lum(c),mid=1.-pow(abs(l*2.-1.),2.);c+=vec3(l-lb)*(u_cla*1.4+u_rec*.5+max(u_dh,0.)*.5)*mid;" +
    "l=clamp(lum(c),0.,1.);c*=1.+u_sh*.7*pow(1.-smoothstep(0.,.55,l),2.);c*=1.+u_hi*.4*smoothstep(.45,1.,l);" +
    "float bk=u_blk*.08;c=bk>0.?(c-bk)/(1.-bk):c*(1.+bk)-bk;" +
    "c=(c-.5)*(1.+u_con*.6+u_rec*.06)+.5;" +
    "c=pow(max(c,0.),vec3(exp2(-u_bri*.6)));" +
    "l=lum(c);float sa=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));c=mix(vec3(l),c,max(0.,1.+u_sat+u_vib*(1.-clamp(sa*1.6,0.,1.))+u_rec*.12+max(u_dh,0.)*.15));" +
    "vec2 q=(v-.5)*asp;c*=1.-u_vig*.75*smoothstep(.3,1.05,length(q)*1.5);" +
    "c+=(h12(v*res+u_seed)-.5)*u_grn*.14*(1.-abs(lum(c)*2.-1.)*.5);" +
    "c+=(h12(gl_FragCoord.xy+u_seed*7.31)-.5)/255.;" +
    "gl_FragColor=vec4(clamp(c,0.,1.),1.);}";
  function ppGL(key) {
    var o = PPX[key]; if (o) return o.ok ? o : null;
    o = PPX[key] = { ok: false };
    try {
      var cv = canvasEl(2, 2), gl = cv.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true, depth: false });
      if (!gl) return null;
      var mk = function (fs) {
        var sh = function (ty, src) { var x0 = gl.createShader(ty); gl.shaderSource(x0, src); gl.compileShader(x0); if (!gl.getShaderParameter(x0, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x0)); return x0; };
        var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, PP_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(pr, 0, "a"); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
        var u = {}, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); for (var i = 0; i < n; i++) { var nm = gl.getActiveUniform(pr, i).name; u[nm] = gl.getUniformLocation(pr, nm); }
        return { p: pr, u: u };
      };
      var tx = function () { var t0 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t0; };
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      o.cv = cv; o.gl = gl; o.down = mk(PP_DOWN); o.blur = mk(PP_BLUR); o.fin = mk(PP_FIN);
      o.src = tx(); o.a = tx(); o.b = tx(); o.fa = gl.createFramebuffer(); o.fb = gl.createFramebuffer(); o.w = 0; o.h = 0; o.ok = true;
    } catch (e) { o.ok = false; return null; }
    return o;
  }
  function ppApply(x, W, H, T, key) {
    var o = ppGL(key);
    if (!o) { if (!ppWarned) { ppWarned = true; note(t("ppNoGL")); } return; }
    var gl = o.gl, w4 = Math.max(1, Math.ceil(W / 4)), h4 = Math.max(1, Math.ceil(H / 4)), k, i;
    if (o.w !== W || o.h !== H) {
      o.cv.width = W; o.cv.height = H; o.w = W; o.h = H;
      [[o.a, o.fa], [o.b, o.fb]].forEach(function (pr) { gl.bindTexture(gl.TEXTURE_2D, pr[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w4, h4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, pr[1]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pr[0], 0); });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x.canvas);
    /* 1) verkleinern  2) weichzeichnen waagrecht + senkrecht (für Klarheit und Dunst) */
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.fa); gl.viewport(0, 0, w4, h4);
    gl.useProgram(o.down.p); gl.uniform1i(o.down.u.S, 0); gl.uniform2f(o.down.u.px, 1 / W, 1 / H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    for (i = 0; i < 2; i++) {
      gl.useProgram(o.blur.p); gl.uniform1i(o.blur.u.S, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.fb); gl.bindTexture(gl.TEXTURE_2D, o.a); gl.uniform2f(o.blur.u.d, (1 + i) / w4, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, o.fa); gl.bindTexture(gl.TEXTURE_2D, o.b); gl.uniform2f(o.blur.u.d, 0, (1 + i) / h4); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    /* 3) Endpass auf die volle Größe */
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    var F = o.fin, u = F.u, pp = P.pp; gl.useProgram(F.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.src); gl.uniform1i(u.S, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.a); gl.uniform1i(u.B, 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u.px, 1 / W, 1 / H); gl.uniform2f(u.res, W, H); var mx = Math.max(W, H); gl.uniform2f(u.asp, W / mx, H / mx);
    for (k in pp) if (k !== "on" && u["u_" + k]) gl.uniform1f(u["u_" + k], (pp[k] || 0) / 100);
    gl.uniform1f(u.u_seed, Math.floor(T * 60) % 997);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "copy"; x.drawImage(o.cv, 0, 0, W, H); x.restore();
  }
  function renderPP() {
    if (!V) return; var box = V.root.querySelector("#sf-pp"); if (!box) return;
    box.hidden = !V.ppOpen; V.root.querySelector("#sf-ppb").setAttribute("aria-pressed", String(!!V.ppOpen));
    if (!V.ppOpen) return;
    var row = function (k) { var v = P.pp[k] || 0; return '<div class="sf-row"><label for="sf-pp-' + k + '">' + t("pp_" + k) + ' <span id="sf-pp-' + k + '-v">' + v + '</span></label><input type="range" data-pp="' + k + '" id="sf-pp-' + k + '" min="' + (PP_POS[k] ? 0 : -100) + '" max="100" step="1" value="' + v + '"></div>'; };
    box.innerHTML = '<div class="sf-pph"><h3>' + t("pp") + '</h3><button type="button" data-a="pp-close">' + t("ppClose") + "</button></div>" +
      '<p class="sf-desc">' + t("ppNote") + "</p>" +
      '<label class="sf-chk"><input type="checkbox" id="sf-pp-on"' + (P.pp.on ? " checked" : "") + "> " + t("ppOn") + "</label>" +
      PP_KEYS.map(function (gr) { return '<div class="sf-ppg"><h4>' + t(gr[0]) + "</h4>" + gr[1].map(row).join("") + (gr[0] === "ppRepair" ? '<p class="sf-desc" style="margin-top:6px">' + t("ppRecD") + "</p>" : "") + "</div>"; }).join("") +
      '<div class="sf-btns" style="margin-top:12px"><button type="button" data-a="pp-reset">' + t("ppReset") + "</button></div>";
  }
  function ppSet(k, v) { P.pp[k] = v; var l = V && V.root.querySelector("#sf-pp-" + k + "-v"); if (l) l.textContent = v; var r = V && V.root.querySelector("#sf-pp-" + k); if (r && +r.value !== v) r.value = v; }

  // ---------- Musik ----------
  async function loadMusic(f) {
    var m = { name: f.name.replace(/\.[^.]+$/, ""), file: f, buf: null, peaks: null };
    try {
      var a = ac() || new OfflineAudioContext(2, 48000, 48000);
      m.buf = await a.decodeAudioData(await f.arrayBuffer());
    } catch (e) { note(t("musicBad")); return; }
    var ch = m.buf.getChannelData(0), per = Math.max(1, Math.floor(m.buf.sampleRate / 100)), n = Math.ceil(ch.length / per), pk = new Float32Array(n);
    for (var i = 0; i < n; i++) { var mx = 0, e = Math.min(ch.length, (i + 1) * per); for (var j = i * per; j < e; j += 4) { var v = Math.abs(ch[j]); if (v > mx) mx = v; } pk[i] = mx; }
    m.peaks = pk;
    if (PL.on) stopPlay();
    P.music = m; renderSide(); drawTL();
  }

  // ---------- Oberfläche ----------
  var CSS = ".sf{--sfbg:#DEDBD4;--sfp:#EACDCD;--sfl:#141414;--sfi:#141414;--sfs:rgba(20,20,20,.62);--sfa:#D64B3D;--sfr:#D64B3D;--sfg:#84B8A6;--sfh:#E4C1C1;--sfbtn:#DEDBD4;--sfbh:#D2CEC5;--rad:12px;--rb:8px;position:fixed;inset:0;z-index:75;background:var(--sfbg);color:var(--sfi);font-family:var(--f-body,system-ui,sans-serif);font-size:14px;display:grid;" +
    "grid-template-columns:250px minmax(0,1fr) 310px;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:'top top top' 'lib stage side' 'bot bot side';gap:10px;padding:10px;-webkit-user-select:none;user-select:none;font-style:normal}" +
    ".sf *{box-sizing:border-box;font-style:normal}.sf [hidden]{display:none!important}.sf-sc{display:contents}" +
    ".sf button,.sf select{font:600 13px var(--f-body,system-ui,sans-serif);color:var(--sfi);background:var(--sfbtn);border:1.5px solid var(--sfl);border-radius:var(--rb);padding:6px 11px;cursor:pointer;transition:background .12s,transform .06s}" +
    ".sf button:hover,.sf select:hover{background:var(--sfbh)}.sf button:active{transform:translateY(1px)}.sf button:disabled{opacity:.4;cursor:default;transform:none}" +
    ".sf button:focus-visible,.sf select:focus-visible,.sf input:focus-visible{outline:2px solid var(--sfa);outline-offset:2px}" +
    ".sf button.pri{background:var(--sfa);border-color:var(--sfl);color:#fff}.sf button.pri:hover{background:#C4402F}" +
    ".sf h3{margin:0 0 9px;font:700 11px/1 var(--f-body,system-ui,sans-serif);letter-spacing:.12em;text-transform:uppercase;color:var(--sfi)}" +
    ".sf-top{grid-area:top;display:flex;align-items:center;flex-wrap:wrap;gap:10px 14px;padding:8px 12px;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:var(--rad)}" +
    ".sf-back{color:var(--sfi);text-decoration:none;font-weight:600;padding:5px 10px;border:1.5px solid var(--sfl);border-radius:999px;background:var(--sfbtn)}.sf-back:hover{background:var(--sfbh)}" +
    ".sf-title{font:700 17px var(--f-display,var(--f-body,sans-serif));letter-spacing:.01em}.sf-title span{margin-left:8px;padding:2px 8px;border:1.5px solid var(--sfl);border-radius:999px;font:700 11px var(--f-body,sans-serif);background:var(--sfg)}" +
    ".sf-proj{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.sf-grp{display:flex;align-items:center;gap:7px}.sf-grp em{font:700 11px var(--f-body,sans-serif);letter-spacing:.1em;text-transform:uppercase}" +
    ".sf-note{flex:1;min-width:120px;color:var(--sfa);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}" +
    ".sf-tb{display:flex;gap:6px;margin-left:auto}" +
    ".sf-sw{display:flex}.sf-rat{display:flex}.sf-sw button{border-radius:0}.sf-sw button+button{border-left:0}.sf-sw button:first-child{border-radius:var(--rb) 0 0 var(--rb)}.sf-sw button:last-child{border-radius:0 var(--rb) var(--rb) 0}.sf-sw button:only-child{border-radius:var(--rb)}" +
    ".sf-rat button{padding:5px 9px;font-size:12px;min-width:44px}" +
    ".sf-sw button[aria-pressed=true]{background:var(--sfg);color:var(--sfi);border-color:var(--sfl)}" +
    ".sf-lib{grid-area:lib;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:var(--rad);display:flex;flex-direction:column;min-height:0;padding:12px 0 0;overflow:hidden}" +
    ".sf-lib h3{padding:0 12px}.sf-list{flex:1;overflow-y:auto;padding:0 8px 12px;scrollbar-width:thin}" +
    ".sf-lib.over{outline:2.5px dashed var(--sfg);outline-offset:-7px}" +
    ".sf-le{color:var(--sfs);font-size:13px;line-height:1.45;padding:4px 4px}" +
    ".sf-clip{position:relative;display:flex;gap:9px;padding:6px;border:1.5px solid transparent;border-radius:10px;cursor:grab;margin-bottom:3px}" +
    ".sf-clip:hover{background:var(--sfh)}.sf-clip.sel{border-color:var(--sfl);background:var(--sfbg)}.sf-clip.done{opacity:.45}.sf-clip.dropb{box-shadow:0 -3px 0 var(--sfg)}" +
    ".sf-ct{width:42px;height:56px;flex:none;background:#000 center/cover no-repeat;border-radius:6px;border:1.5px solid var(--sfl)}" +
    ".sf-cb{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;justify-content:center}" +
    ".sf-cb b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sf-cb span{color:var(--sfs);font-size:12px;font-variant-numeric:tabular-nums}" +
    ".sf-cu{display:block;position:relative;height:4px;border-radius:2px;background:rgba(20,20,20,.14);overflow:hidden}.sf-cu i{position:absolute;top:0;height:100%;background:var(--sfa)}" +
    ".sf-ck{position:absolute;left:4px;top:4px;min-width:18px;height:18px;padding:0 4px;border-radius:5px;font:700 12px/18px var(--f-body,sans-serif);text-align:center;color:#111;border:1px solid var(--sfl)}" +
    ".sf-cx{position:absolute;right:4px;top:4px;padding:0 6px!important;line-height:18px;opacity:0;background:transparent!important;border:0!important;color:var(--sfi)!important}.sf-clip:hover .sf-cx{opacity:1}" +
    ".sf-stage{grid-area:stage;position:relative;display:grid;place-items:center;min-height:0;min-width:0;background:var(--sfbg);overflow:hidden;border-radius:var(--rad)}" +
    ".sf-stage canvas{display:block;background:#000;border:1.5px solid var(--sfl);border-radius:10px;box-shadow:0 10px 30px rgba(20,20,20,.16)}" +
    ".sf-ph{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(80%,320px);text-align:center;color:#ECEAE5;font-size:14px;line-height:1.5;pointer-events:none}" +
    ".sf-side{grid-area:side;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:var(--rad);overflow-y:auto;padding:14px 14px 64px;display:flex;flex-direction:column;gap:18px;scrollbar-width:thin}" +
    ".sf-pads{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}" +
    ".sf-pad{position:relative;aspect-ratio:1/1;background:#2A2C2A center/cover no-repeat;border:1.5px solid var(--sfl);border-radius:10px;cursor:pointer;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;transition:transform .06s}" +
    ".sf-pad.wide{grid-column:span 2;aspect-ratio:auto;min-height:72px}.sf-pad::before{content:'';position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.05),rgba(0,0,0,.75))}" +
    ".sf-pad>*{position:relative}.sf-pad.on{border-color:var(--sfl);box-shadow:0 0 0 3px var(--kc)}.sf-pad.hit{transform:scale(.94)}.sf-pad.bad{box-shadow:0 0 0 3px var(--sfr)}.sf-pad.over{border-style:dashed;box-shadow:0 0 0 3px var(--sfg)}" +
    ".sf-pk{position:absolute;left:6px;top:4px;font:700 20px/1 var(--f-display,var(--f-body,sans-serif));color:var(--kc);text-shadow:0 1px 3px #000}" +
    ".sf-pn{padding:0 6px;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#F4F1EA}" +
    ".sf-pt{padding:0 6px 3px;font-size:11px;color:#E4E1DA;font-variant-numeric:tabular-nums}.sf-pe{padding:0 6px 6px;color:#B9B6AF;font-size:12px}" +
    ".sf-pr{display:block;height:4px;background:rgba(0,0,0,.6)}.sf-pr i{display:block;height:100%;background:var(--kc)}" +
    ".sf-px{position:absolute!important;right:3px;top:2px;padding:0 5px;font:700 14px/18px var(--f-body,sans-serif);color:#F4F1EA;opacity:0;cursor:pointer}.sf-pad:hover .sf-px{opacity:.9}" +
    ".sf-fx{display:flex;align-items:center;gap:9px;padding:5px 6px 5px 9px;border:1.5px solid var(--sfl);border-radius:10px;margin-bottom:5px;background:var(--sfbg)}.sf-fx i{width:14px;height:14px;border-radius:4px;border:1px solid var(--sfl);background:var(--fc)}.sf-fx b{flex:1;font-size:13px}" +
    ".sf-fx button{min-width:44px;padding:3px 8px!important;font:700 13px var(--f-body,sans-serif)!important;background:var(--sfp)}.sf-fx button.learn{background:var(--sfa)!important;color:#fff!important}" +
    ".sf-fx.on{box-shadow:0 0 0 3px var(--fc)}" +
    ".sf-fxset{border:1.5px solid var(--sfl);border-left:6px solid var(--fc);border-radius:10px;padding:7px 10px;margin-top:8px;background:var(--sfbg)}.sf-fxset[open]{padding-bottom:10px}.sf-fxset summary{cursor:pointer;list-style:none}.sf-fxset summary::-webkit-details-marker{display:none}" +
    ".sf-fxset summary h4::after{content:'+';margin-left:auto;font-size:15px}.sf-fxset[open] summary h4::after{content:'−'}" +
    ".sf-fxset h4{margin:0;font-size:13px;display:flex;align-items:center;gap:7px}.sf-fxset h4 i{width:10px;height:10px;border-radius:3px;border:1px solid var(--sfl);background:var(--fc)}" +
    ".sf-fxset .sf-sw button{flex:1;padding:4px 6px!important;font-size:12px!important}" +
    ".sf-chk{display:flex;align-items:center;gap:7px;margin-top:8px;font-weight:600;font-size:12px;cursor:pointer}.sf-chk input{accent-color:var(--sfg);width:16px;height:16px}" +
    ".sf-fxr{margin-top:10px;font-size:12px!important;padding:4px 9px!important}" +
    ".sf-fxset .sf-sw{flex-wrap:wrap}.sf-fxset .sf-sw button{flex:1 1 30%}.sf-crow{flex-direction:row!important;align-items:center;justify-content:space-between}" +
    ".sf input[type=color]{width:44px;height:26px;padding:2px;border:1.5px solid var(--sfl);border-radius:6px;background:var(--sfp);cursor:pointer}" +
    ".sf-grades{display:grid;grid-template-columns:1fr 1fr;gap:4px}.sf-grades button{display:flex;align-items:center;gap:6px;text-align:left;font-size:12px!important;padding:4px 6px!important}" +
    ".sf-grades button i{width:22px;height:12px;flex:none;border-radius:3px}.sf-grades button[aria-pressed=true]{background:var(--sfg)}.sf-rand{grid-column:span 2;justify-content:center}" +
    ".sf-map{display:grid;gap:3px}.sf-mapr{display:grid;grid-template-columns:12px 1fr auto 44px;align-items:center;gap:7px;font-size:12px}.sf-mapr i{width:12px;height:12px;border-radius:3px}.sf-mapr b{font-weight:600}" +
    ".sf-desc{margin:0;color:var(--sfs);font-size:12px;line-height:1.5}" +
    ".sf-btns{display:flex;flex-wrap:wrap;gap:6px}" +
    ".sf-row{display:flex;flex-direction:column;gap:5px;margin-top:9px}.sf-row label{display:flex;justify-content:space-between;font-weight:600;font-size:12px}.sf-row label span{color:var(--sfs);font-variant-numeric:tabular-nums}" +
    ".sf input[type=range]{width:100%;accent-color:var(--sfa);margin:0}.sf select{width:100%}" +
    ".sf-bot{grid-area:bot;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:var(--rad);display:flex;flex-direction:column;min-width:0;overflow:hidden}" +
    ".sf-bar{display:flex;align-items:center;gap:6px;padding:7px 10px;flex-wrap:wrap;border-bottom:1.5px solid var(--sfl);min-height:46px}" +
    ".sf-bar .sp{flex:1}.sf-bar select{width:auto}.sf-bar input[type=range]{width:90px}.sf-bar label{color:var(--sfi);font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px;white-space:nowrap}" +
    ".sf-time{font:700 13px var(--f-body,sans-serif);font-variant-numeric:tabular-nums;color:var(--sfs);min-width:118px}.sf-time b{color:var(--sfi)}" +
    ".sf-play{min-width:104px;background:var(--sfg)!important}.sf-play.on{background:var(--sfr)!important;color:#fff!important}" +
    ".sf-seg{display:flex;align-items:center;gap:6px;padding-left:10px;border-left:1.5px solid var(--sfl)}.sf-ns{color:var(--sfs);font-size:12px}" +
    ".sf-tlw{position:relative;height:156px}.sf-tlw canvas{display:block;width:100%;height:100%;touch-action:none}" +
    ".sf-ghost{position:fixed;z-index:400;pointer-events:none;display:flex;gap:6px;align-items:center;padding:4px 8px 4px 4px;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:8px;color:var(--sfi);font:600 12px var(--f-body,sans-serif);box-shadow:0 6px 18px rgba(20,20,20,.2)}" +
    ".sf-ghost i{width:24px;height:32px;border-radius:4px;background:#000 center/cover}" +
    ".sf-pp{grid-area:side;z-index:6;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:var(--rad);overflow-y:auto;padding:14px 14px 40px;scrollbar-width:thin;box-shadow:-6px 0 22px rgba(20,20,20,.14)}" +
    ".sf-pph{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}.sf-pph h3{margin:0}" +
    ".sf-ppg{margin-top:14px;padding-top:10px;border-top:1.5px solid rgba(20,20,20,.18)}.sf-ppg h4{margin:0;font:700 11px var(--f-body,sans-serif);letter-spacing:.1em;text-transform:uppercase}" +
    ".sf button[data-a=pp][aria-pressed=true]{background:var(--sfg)}" +
    ".sf.lay-hoch .sf-pp{grid-row:2/4}" +
    ".sf-ai{margin-top:10px;padding-top:10px;border-top:1.5px solid rgba(20,20,20,.18)}" +
    ".sf-rsx{margin-top:6px;padding:12px 14px;border:1.5px solid var(--sfl);border-radius:12px;background:var(--sfbg)}.sf-rsx h4{margin:0 0 6px;font-size:14px}" +
    ".sf-modal{position:absolute;inset:0;z-index:300;background:rgba(20,20,20,.42);display:grid;place-items:center}" +
    ".sf-box{width:min(560px,calc(100% - 32px));max-height:calc(100% - 40px);overflow-y:auto;background:var(--sfp);border:1.5px solid var(--sfl);border-radius:16px;padding:22px 24px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 60px rgba(20,20,20,.3)}" +
    ".sf-box h2{margin:0;font:700 20px var(--f-display,var(--f-body,sans-serif))}.sf-box p{margin:0;color:var(--sfi);line-height:1.55;font-size:14px}" +
    ".sf-pg{font-variant-numeric:tabular-nums;color:var(--sfa)!important;font-weight:700;min-height:1.4em}" +
    ".sf.drop .sf-stage{outline:3px dashed var(--sfg);outline-offset:-10px}" +
    ".sf ::-webkit-scrollbar{width:8px}.sf ::-webkit-scrollbar-thumb{background:rgba(20,20,20,.25);border-radius:4px}" +
    "@media (max-width:1200px){.sf-grp em{display:none}.sf-rat button{min-width:0;padding:5px 7px}}" +
    "@media (max-width:1000px){.sf{grid-template-columns:190px minmax(0,1fr) 250px}.sf-tb button{padding:6px 8px}}" +
    /* Hochformat-Layout (v0.41): Vorschau über die ganze Höhe, rechts Einstellungen oben und Zeitleiste unten */
    ".sf.lay-hoch{grid-template-columns:200px var(--sfsw,420px) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:'top top top' 'lib stage side' 'lib stage bot'}" +
    ".sf.lay-hoch .sf-side{flex-direction:row;flex-wrap:wrap;align-content:flex-start;gap:16px 22px;padding-bottom:20px}.sf.lay-hoch .sf-side>*{flex:1 1 270px;min-width:0}" +
    ".sf.lay-hoch .sf-pad{aspect-ratio:4/3}" +
    "@media (max-width:1000px){.sf.lay-hoch{grid-template-columns:160px var(--sfsw,360px) minmax(0,1fr)}}";

  function html() {
    var opts = function (list, all) { return list.map(function (a) { return '<option value="' + a + '">' + t("a_" + a) + "</option>"; }).join("") + (all ? '<option value="rand">' + t("a_rand") + "</option>" : ""); };
    return '<div class="sf" id="sf-root">' +
      '<header class="sf-top"><a class="sf-back" href="#">' + t("back") + '</a><b class="sf-title">SkapeForm<span>v' + VERSION + '</span></b>' +
        '<div class="sf-proj"><span class="sf-grp" title="' + t("ratioT") + '"><em>' + t("fmtH") + '</em><span class="sf-sw sf-rat">' + RATIO_ORDER.map(function (k) { return '<button type="button" data-ratio="' + k + '" aria-pressed="' + (P.ratio === k) + '">' + k + "</button>"; }).join("") + "</span></span>" +
        '<span class="sf-grp" title="' + t("layT") + '"><em>' + t("layH") + '</em><span class="sf-sw sf-rat">' + [["auto", "layA"], ["quer", "layQ"], ["hoch", "layP"]].map(function (k) { return '<button type="button" data-lay="' + k[0] + '" aria-pressed="' + (layPref === k[0]) + '">' + t(k[1]) + "</button>"; }).join("") + "</span></span>" +
        '<span class="sf-grp" title="' + t("speedT") + '"><em>' + t("speedH") + '</em><span class="sf-sw sf-rat">' + SPEEDS.map(function (v) { return '<button type="button" data-speed="' + v + '" aria-pressed="' + (P.speed === v) + '">' + spLabel(v) + "</button>"; }).join("") + "</span></span></div>" +
        '<span class="sf-note" id="sf-note"></span><div class="sf-tb">' +
        '<button type="button" data-a="import">' + t("imp") + '</button><button type="button" data-a="full">' + t("full") + '</button>' +
        '<button type="button" data-a="pp" id="sf-ppb" aria-pressed="false" title="' + t("ppT") + '">' + t("pp") + '</button>' +
        '<button type="button" class="pri" data-a="export">' + t("exp") + '</button><button type="button" data-a="help" title="' + t("help") + '">?</button></div>' +
        '<input type="file" id="sf-file" multiple accept="video/*,.mp4,.mov,.m4v,.webm,.mkv" hidden><input type="file" id="sf-mfile" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac" hidden></header>' +
      '<aside class="sf-lib" id="sf-lib"><h3>' + t("lib") + ' <span id="sf-libn"></span></h3><div class="sf-list" id="sf-list"></div></aside>' +
      '<section class="sf-stage" id="sf-stage"><canvas id="sf-pv"></canvas><div class="sf-ph" id="sf-ph">' + t("stageEmpty") + "</div></section>" +
      '<aside class="sf-side" id="sf-side">' +
        '<div><h3>' + t("keys") + '</h3><div class="sf-pads" id="sf-pads"></div></div>' +
        '<p class="sf-desc">' + t("keysNote") + '</p>' +
        '<div><h3>' + t("fxH") + '</h3><div id="sf-fxl"></div><p class="sf-desc" style="margin-top:8px">' + t("fxNote") + '</p><div id="sf-fxs"></div></div>' +
        '<div><h3>' + t("modeH") + '</h3><div class="sf-sw" style="display:flex"><button type="button" data-a="mode-cont" id="sf-mc">' + t("modeCont") + '</button><button type="button" data-a="mode-rand" id="sf-mr">' + t("modeRand") + '</button></div><p class="sf-desc" id="sf-md" style="margin-top:8px"></p></div>' +
        '<div class="sf-btns"><button type="button" data-a="fill">' + t("fill") + '</button><button type="button" data-a="reset">' + t("reset") + "</button></div>" +
        '<div><h3>' + t("liveAnim") + '</h3><select id="sf-lanim">' + opts(ANIMS, true) + "</select>" +
          '<div class="sf-row"><label for="sf-lstr">' + t("str") + ' <span id="sf-lstr-v"></span></label><input type="range" id="sf-lstr" min="20" max="200" step="5"></div>' +
          '<div class="sf-row"><label for="sf-ldur">' + t("dur") + ' <span id="sf-ldur-v"></span></label><input type="range" id="sf-ldur" min="15" max="150" step="5"></div></div>' +
        '<div><h3>' + t("sound") + '</h3><div class="sf-row"><label for="sf-cvol">' + t("clipVol") + ' <span id="sf-cvol-v"></span></label><input type="range" id="sf-cvol" min="0" max="100" step="1"></div>' +
          '<div id="sf-mus"></div></div>' +
      "</aside>" +
      '<aside class="sf-pp" id="sf-pp" hidden></aside>' +
      '<section class="sf-bot"><div class="sf-bar" id="sf-bar">' +
        '<button type="button" class="sf-play" data-a="play" id="sf-play"></button><span class="sf-time" id="sf-time"></span>' +
        '<button type="button" data-a="split" title="S">' + t("split") + '</button><button type="button" data-a="del" title="Entf / Del">' + t("del") + "</button>" +
        '<button type="button" data-a="undo" id="sf-undo" title="Strg+Z">↶</button><button type="button" data-a="redo" id="sf-redo" title="Strg+Y">↷</button>' +
        '<div class="sf-seg" id="sf-seg"><span class="sf-ns" id="sf-ns">' + t("noSel") + '</span><span id="sf-sc" class="sf-sc" hidden>' +
          '<label>' + t("anim") + ' <select id="sf-anim">' + opts(ANIMS, false) + "</select></label>" +
          '<label>' + t("str") + ' <input type="range" id="sf-astr" min="20" max="200" step="5"></label>' +
          '<label>' + t("dur") + ' <input type="range" id="sf-adur" min="15" max="150" step="5"></label>' +
          '<span class="sf-sw" style="display:flex;gap:0"><button type="button" data-a="fill-p" id="sf-pf">' + t("pFill") + '</button><button type="button" data-a="fit-p" id="sf-pw">' + t("pFit") + "</button></span>" +
          '<button type="button" data-a="toall">' + t("toAll") + "</button></span></div>" +
        '<span class="sp"></span><button type="button" data-a="zout" title="−">−</button><button type="button" data-a="zin" title="+">+</button></div>' +
        '<div class="sf-tlw" id="sf-tlw" style="height:' + TLH + 'px"><canvas id="sf-tl"></canvas></div></section>' +
      '<div class="sf-modal" id="sf-modal" hidden></div></div>';
  }

  var noteT = 0;
  function note(s) { if (!V) return; var n = V.root.querySelector("#sf-note"); n.textContent = s; clearTimeout(noteT); noteT = setTimeout(function () { if (V) n.textContent = ""; }, 6000); }

  function renderAll() { renderLib(); renderPads(); renderSide(); renderFx(); renderFxSet(); updateBar(); }
  function renderFx() {
    if (!V) return;
    V.root.querySelector("#sf-fxl").innerHTML = FX_ORDER.map(function (ty) {
      var d = FXDEF[ty], on = V.fxHeld[ty] || V.fxPeek[ty], learn = V.fxLearn === ty;
      return '<div class="sf-fx' + (on ? " on" : "") + '" style="--fc:' + d.color + '"><i></i><b>' + d.name[lang] + '</b>' +
        '<button type="button" data-a="fxkey" data-fx="' + ty + '" class="' + (learn ? "learn" : "") + '" title="' + t("fxKeyT") + '">' + (learn ? t("fxPress") : keyLabel(P.fxKeys[ty])) + "</button></div>";
    }).join("");
  }
  // Regler der Effekte (einmal aufbauen, beim Ziehen nur die Zahl aktualisieren)
  function fxVal(c, v) { return c.type === "check" ? "" : v + (c.u || ""); }
  function renderFxSet() {
    if (!V) return;
    V.root.querySelector("#sf-fxs").innerHTML = FX_ORDER.filter(function (ty) { return FXDEF[ty].set; }).map(function (ty) {
      var d = FXDEF[ty], S2 = fxSet(ty);
      return '<details class="sf-fxset" data-fxd="' + ty + '" style="--fc:' + d.color + '"' + (P.fxOpen[ty] ? " open" : "") + '><summary><h4><i></i>' + d.name[lang] + " · " + keyLabel(P.fxKeys[ty]) + "</h4></summary>" + d.set.map(function (c) {
        var id = "sf-fx-" + ty + "-" + c.k;
        if (c.type === "seg") return '<div class="sf-row"><label>' + c.l[lang] + '</label><div class="sf-btns sf-sw" style="gap:0">' + c.opts.map(function (o) { return '<button type="button" data-fxseg="' + ty + ":" + c.k + ":" + o[0] + '" aria-pressed="' + (S2[c.k] === o[0]) + '">' + o[1][lang] + "</button>"; }).join("") + "</div></div>";
        if (c.type === "color") return '<div class="sf-row sf-crow"><label for="' + id + '">' + c.l[lang] + '</label><input type="color" id="' + id + '" data-fxs="' + ty + ":" + c.k + '" value="' + S2[c.k] + '"></div>';
        if (c.type === "grades") return '<div class="sf-row"><label>' + c.l[lang] + '</label><div class="sf-grades">' + CT_GRADES.map(function (g) { return '<button type="button" data-fxgrade="' + g.id + '" aria-pressed="' + (S2.grade === g.id) + '"><i style="background:linear-gradient(90deg,' + g.sh + "," + g.m[2] + "," + g.m[0] + "," + g.hi + ')"></i>' + g.n[lang] + "</button>"; }).join("") +
          '<button type="button" data-fxrand="' + ty + '" class="sf-rand">⚄ ' + t("fxRand") + "</button></div></div>";
        if (c.type === "map") return '<div class="sf-row"><label>' + c.l[lang] + '</label><div class="sf-map">' + CT_BANDS.map(function (b, i) { return '<span class="sf-mapr"><i style="background:' + b + '" title="' + CT_NAMES[i][lang] + '"></i><b>' + CT_NAMES[i][lang] + '</b>→<input type="color" data-fxmap="' + i + '" value="' + S2.map[i] + '"></span>'; }).join("") + "</div></div>";
        if (c.type === "check") return '<label class="sf-chk"><input type="checkbox" id="' + id + '" data-fxs="' + ty + ":" + c.k + '"' + (S2[c.k] ? " checked" : "") + "> " + c.l[lang] + "</label>";
        return '<div class="sf-row"><label for="' + id + '">' + c.l[lang] + ' <span id="' + id + '-v">' + fxVal(c, S2[c.k]) + '</span></label><input type="range" id="' + id + '" data-fxs="' + ty + ":" + c.k + '" min="' + c.min + '" max="' + c.max + '" step="1" value="' + S2[c.k] + '"></div>';
      }).join("") + '<button type="button" data-fxreset="' + ty + '" class="sf-fxr">' + t("fxReset") + "</button></details>";
    }).join("");
  }
  function ctCustom() { var S3 = fxSet("color"); if (!S3.grade) return; S3.grade = ""; V.root.querySelectorAll("[data-fxgrade]").forEach(function (b) { b.setAttribute("aria-pressed", "false"); }); }
  function fxCtl(ty, k) { var l = FXDEF[ty].set; for (var i = 0; i < l.length; i++) if (l[i].k === k) return l[i]; return null; }
  function renderLib() {
    if (!V) return;
    var box = V.root.querySelector("#sf-list");
    V.root.querySelector("#sf-libn").textContent = P.clips.length ? "· " + P.clips.length : "";
    if (!P.clips.length) { box.innerHTML = '<p class="sf-le">' + t("libEmpty") + "</p>"; return; }
    box.innerHTML = P.clips.map(function (c) {
      var k = slotOf(c.id), bars = c.dur ? c.used.map(function (r) { return '<i style="left:' + (r[0] / c.dur * 100).toFixed(2) + "%;width:" + Math.max(0.4, (r[1] - r[0]) / c.dur * 100).toFixed(2) + '%"></i>'; }).join("") : "";
      var info = c.bad ? "✕" : !c.dur ? t("loading") : tc(c.dur) + (c.done ? " · " + t("usedUp") : c.used.length ? " · " + tc(freeTime(c)) + " " + (lang === "de" ? "übrig" : "left") : "") + (c.bound && k < 0 && !c.done ? " · " + t("wasKey") : "");
      return '<div class="sf-clip' + (P.selClip === c.id ? " sel" : "") + (c.done ? " done" : "") + '" data-c="' + c.id + '">' +
        '<div class="sf-ct" style="background-image:' + (c.poster ? "url(" + c.poster + ")" : "none") + '"></div>' +
        '<div class="sf-cb"><b title="' + esc(c.name) + '">' + esc(c.name) + "</b><span>" + info + '</span><span class="sf-cu">' + bars + '</span></div>' +
        (k >= 0 ? '<span class="sf-ck" style="background:' + KEYC[k] + '">' + k + "</span>" : "") +
        '<button type="button" class="sf-cx" data-cx="' + c.id + '" title="' + t("remove") + '">×</button></div>';
    }).join("");
  }
  function padRest(c, k) {
    var f = freeTime(c);
    if (REC && REC.cur && REC.cur.slot === k) f -= Math.min((P.T - REC.cur.t) * REC.cur.sp, REC.cur.end - REC.cur.in);
    return Math.max(0, f) / P.speed;                 // Restzeit in Timeline-Sekunden (bei 0,5× doppelt so lang)
  }
  function renderPads() {
    if (!V) return;
    V.root.querySelector("#sf-pads").innerHTML = PAD_ORDER.map(function (k) {
      var c = P.slots[k] ? clipById(P.slots[k]) : null, on = REC && REC.cur && REC.cur.slot === k;
      var st = "--kc:" + KEYC[k] + (c && c.poster ? ";background-image:url(" + c.poster + ")" : "");
      var inner = '<span class="sf-pk">' + k + "</span>";
      if (c) { var r = padRest(c, k); inner += '<span class="sf-px" data-px="' + k + '" title="' + t("clear") + '">×</span><span class="sf-pn">' + esc(c.name) + '</span><span class="sf-pt" id="sf-pt' + k + '">' + tc(r, false) + '</span><span class="sf-pr"><i id="sf-pr' + k + '" style="width:' + (c.dur ? r / c.dur * 100 : 0).toFixed(1) + '%"></i></span>'; }
      else inner += '<span class="sf-pe">' + t("empty") + "</span>";
      return '<div class="sf-pad' + (k === 0 ? " wide" : "") + (on ? " on" : "") + '" data-k="' + k + '" style="' + st + '" role="button" tabindex="-1">' + inner + "</div>";
    }).join("");
  }
  function padsOn() {                                  // v0.5: beim Live-Schnitt nur die Markierung umsetzen, statt alle Tasten neu zu bauen
    if (!V) return; var cur = REC && REC.cur ? REC.cur.slot : -1;
    V.root.querySelectorAll(".sf-pad").forEach(function (el) { el.classList.toggle("on", +el.dataset.k === cur); });
  }
  function flashPad(k, bad) {
    if (!V) return; var el = V.root.querySelector('.sf-pad[data-k="' + k + '"]'); if (!el) return;
    var cl = bad ? "bad" : "hit"; el.classList.add(cl); setTimeout(function () { el.classList.remove(cl); }, bad ? 300 : 90);
  }
  function renderSide() {
    if (!V) return; var r = V.root;
    r.querySelector("#sf-lanim").value = P.live.anim;
    var rm = P.live.mode === "rand";
    r.querySelector("#sf-mc").setAttribute("aria-pressed", String(!rm)); r.querySelector("#sf-mr").setAttribute("aria-pressed", String(rm));
    r.querySelector("#sf-md").textContent = t(rm ? "modeRandD" : "modeContD");
    r.querySelector("#sf-lstr").value = Math.round(P.live.as * 100); r.querySelector("#sf-lstr-v").textContent = Math.round(P.live.as * 100) + " %";
    r.querySelector("#sf-ldur").value = Math.round(P.live.ad * 100); r.querySelector("#sf-ldur-v").textContent = sec(P.live.ad);
    r.querySelector("#sf-cvol").value = Math.round(P.clipVol * 100); r.querySelector("#sf-cvol-v").textContent = Math.round(P.clipVol * 100) + " %";
    var m = P.music;
    r.querySelector("#sf-mus").innerHTML = '<div class="sf-row"><label>' + t("music") + " <span>" + (m ? esc(m.name) + " · " + tc(m.buf.duration) : "") + '</span></label><div class="sf-btns"><button type="button" data-a="music">' + t("musicLoad") + "</button>" + (m ? '<button type="button" data-a="music-del">' + t("musicDel") + "</button>" : "") + "</div></div>" +
      (m ? '<div class="sf-row"><label for="sf-mvol">' + t("musicVol") + ' <span id="sf-mvol-v">' + Math.round(P.musicVol * 100) + ' %</span></label><input type="range" id="sf-mvol" min="0" max="100" step="1" value="' + Math.round(P.musicVol * 100) + '"></div>' : "") +
      '<p class="sf-desc" style="margin-top:8px">' + t("musicNote") + "</p>";
  }
  function updateBar() {
    if (!V) return; var r = V.root;
    var pb = r.querySelector("#sf-play"); pb.textContent = PL.on ? t("stop") : t("play"); pb.classList.toggle("on", PL.on);
    r.querySelector("#sf-undo").disabled = !P.undo.length || !!REC; r.querySelector("#sf-redo").disabled = !P.redo.length || !!REC;
    var s = REC ? null : selSeg();
    r.querySelector("#sf-ns").hidden = !!s; r.querySelector("#sf-sc").hidden = !s;
    var ef = !s && !REC && P.selFx ? fxById(P.selFx) : null;
    r.querySelector("#sf-ns").textContent = ef ? fmt(t("fxSel"), { n: FXDEF[ef.type].name[lang], d: sec(ef.dur) }) : t("noSel");
    if (s) {
      r.querySelector("#sf-anim").value = s.anim; r.querySelector("#sf-astr").value = Math.round(s.as * 100); r.querySelector("#sf-adur").value = Math.round(s.ad * 100);
      r.querySelector("#sf-pf").setAttribute("aria-pressed", String(s.fit !== "fit")); r.querySelector("#sf-pw").setAttribute("aria-pressed", String(s.fit === "fit"));
    }
  }
  var lastTime = "";
  function updateTime() {
    var s = "<b>" + tc(P.T, true) + "</b> / " + tc(REC ? Math.max(P.T, total()) : total(), true);
    if (s !== lastTime) { V.root.querySelector("#sf-time").innerHTML = s; lastTime = s; }
  }

  // ---------- Vorschau ----------
  function layoutStage() {
    if (!V) return;
    var st = V.root.querySelector("#sf-stage"), pad = 16;
    if (layMode() === "hoch") {   /* Vorschau-Spalte so breit, dass das Bild die volle Höhe nutzt (v0.41) */
      var tb = V.root.querySelector(".sf-top").getBoundingClientRect(), hh = window.innerHeight - tb.bottom - 20, ww = Math.round((hh - pad * 2) * OW / OH + pad * 2);
      V.root.style.setProperty("--sfsw", Math.max(240, Math.min(ww, Math.round(window.innerWidth * 0.5))) + "px");
    } else V.root.style.removeProperty("--sfsw");
    var r = st.getBoundingClientRect();
    var h = Math.max(100, r.height - pad * 2), w = h * OW / OH;
    if (w > r.width - pad * 2) { w = Math.max(60, r.width - pad * 2); h = w * OH / OW; }
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    V.pcv.style.width = Math.round(w) + "px"; V.pcv.style.height = Math.round(h) + "px";
    V.pcv.width = Math.round(w * dpr); V.pcv.height = Math.round(h * dpr);
    var tl = V.root.querySelector("#sf-tlw").getBoundingClientRect();
    V.tw = tl.width; V.th = tl.height; V.tcv.width = Math.round(tl.width * dpr); V.tcv.height = Math.round(tl.height * dpr); V.dpr = dpr;
  }
  function drawPreview() {
    var x = V.px, W = V.pcv.width, H = V.pcv.height;
    var src = null, g = null, tt = 0, c;
    if (REC && REC.cur) { c = clipById(REC.cur.clip); src = c.vS; g = curSeg(P.T); tt = P.T - REC.cur.t; }
    else if (!REC) {
      var s = segAt(P.T) || (P.segs.length && P.T >= total() - 1e-6 ? P.segs[P.segs.length - 1] : null);
      if (s) { c = clipById(s.clip); src = PL.on && PL.el ? PL.el : c.vT; g = s; tt = Math.min(P.T - s.start, s.dur - 0.001); }
    }
    if (src && src.readyState >= 2 && src.videoWidth && !src.seeking) { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); drawSeg(x, W, H, src, src.videoWidth, src.videoHeight, g, tt, V.hold); drawFx(x, W, H, fxActive(P.T), P.T); if (ppOn()) ppApply(x, W, H, P.T, "pv"); V.pvOk = true; }
    else if (!g || !V.pvOk) { x.fillStyle = "#000"; x.fillRect(0, 0, W, H); }   // sonst letztes Bild stehen lassen, kein Schwarzblitz beim Suchen
    if (REC) {
      var f = Math.max(12, W * 0.045);
      x.fillStyle = "rgba(224,65,47,.92)"; x.fillRect(W * 0.04, W * 0.04, f * 7.2, f * 1.6);
      x.fillStyle = "#fff"; x.font = "700 " + f + "px system-ui,sans-serif"; x.textBaseline = "middle";
      x.fillText("● " + t("rec"), W * 0.04 + f * 0.4, W * 0.04 + f * 0.82);
      if (REC.cur) { x.fillStyle = KEYC[REC.cur.slot]; x.font = "700 " + f * 2.4 + "px system-ui,sans-serif"; x.textAlign = "right"; x.fillText(String(REC.cur.slot), W * 0.95, W * 0.04 + f * 1.2); x.textAlign = "left"; }
    }
    V.root.querySelector("#sf-ph").hidden = !!(P.segs.length || REC);
  }

  // ---------- Timeline zeichnen ----------
  var RUL = 22, TY = 30, TH = 74, FXY = TY + TH + 6, FXH = 17, MY = FXY + FX_ORDER.length * (FXH + 3) + 3, MH = 30, TLH = MY + MH + 8, PADL = 12;
  function laneY(i) { return FXY + i * (FXH + 3); }
  function tToX(T) { return PADL + (T - P.scroll) * P.pps; }
  function xToT(x) { return P.scroll + (x - PADL) / P.pps; }
  function tileAt(c, st) {
    var a = c.tiles; if (!a.length) return null; var best = a[0];
    for (var i = 1; i < a.length; i++) if (Math.abs(a[i].t - st) < Math.abs(best.t - st)) best = a[i];
    return best.cv;
  }
  function drawTL() {
    if (!V) return;
    var x = V.tx, d = V.dpr, W = V.tw, H = V.th;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = "#EACDCD"; x.fillRect(0, 0, W, H);
    // Lineal
    x.fillStyle = "#E4C1C1"; x.fillRect(0, 0, W, RUL);
    var steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120], st = steps[steps.length - 1];
    for (var i = 0; i < steps.length; i++) if (steps[i] * P.pps >= 70) { st = steps[i]; break; }
    var t0 = Math.floor(P.scroll / st) * st;
    x.font = "600 11px system-ui,sans-serif"; x.textBaseline = "middle";
    for (var tt = t0; tt < xToT(W) + st; tt += st) {
      var px = Math.round(tToX(tt)) + 0.5; if (px < 0) continue;
      x.fillStyle = "#141414"; x.fillRect(px, RUL - 8, 1, 8);
      x.fillStyle = "rgba(20,20,20,.7)"; x.fillText(st < 1 ? tc(tt, true).replace(/0$/, "") : tc(tt), px + 4, RUL / 2 - 1);
      for (var q = 1; q < 4; q++) { var qx = Math.round(tToX(tt + st * q / 4)) + 0.5; x.fillStyle = "rgba(20,20,20,.35)"; x.fillRect(qx, RUL - 4, 1, 4); }
    }
    // Spur
    x.fillStyle = "#DEDBD4"; x.fillRect(0, TY, W, TH);
    var list = displaySegs(), mv = V.drag && V.drag.mode === "move" && V.drag.moved ? V.drag : null;
    list.forEach(function (g) {
      var gx = tToX(g.start), gw = g.dur * P.pps; if (gx > W || gx + gw < 0) return;
      var c = clipById(g.clip); if (!c) return;
      x.save(); x.beginPath(); x.rect(gx, TY, Math.max(1, gw - 1), TH); x.clip();
      x.fillStyle = "#2A2C2A"; x.fillRect(gx, TY, gw, TH);
      if (c.tiles.length) {
        var tw = 54 * (TH - 18) / 72, start = Math.max(gx, gx + Math.floor((0 - gx) / tw) * tw);
        for (var bx = start; bx < Math.min(W, gx + gw); bx += tw) { var cv = tileAt(c, g.in + (bx - gx + tw / 2) / P.pps * spOf(g)); if (cv) x.drawImage(cv, bx, TY + 18, tw, TH - 18); }
      }
      x.fillStyle = g.ghost ? "rgba(24,25,24,.55)" : "rgba(0,0,0,.2)"; x.fillRect(gx, TY + 18, gw, TH - 18);
      x.fillStyle = g.live ? "#D64B3D" : "#DEDBD4"; x.fillRect(gx, TY, gw, 18);
      if (g.anim !== "none") {                                  // Animationsdauer als Band
        var aw = Math.min(gw, g.ad * P.pps);
        var gr = x.createLinearGradient(gx, 0, gx + aw, 0); gr.addColorStop(0, "rgba(132,184,166,.85)"); gr.addColorStop(1, "rgba(132,184,166,0)");
        x.fillStyle = gr; x.fillRect(gx, TY + TH - 5, aw, 5);
        x.fillStyle = "#84B8A6"; x.beginPath(); x.moveTo(gx + 3, TY + 22); x.lineTo(gx + 11, TY + 22); x.lineTo(gx + 7, TY + 30); x.lineTo(gx + 12, TY + 30); x.lineTo(gx + 4, TY + 40); x.lineTo(gx + 6, TY + 32); x.lineTo(gx + 2, TY + 32); x.closePath(); x.fill();
      }
      var lx = gx + 4;
      if (g.key >= 0) { x.fillStyle = KEYC[g.key]; x.fillRect(lx, TY + 3, 14, 12); x.fillStyle = "#111"; x.font = "700 10px system-ui,sans-serif"; x.fillText(String(g.key), lx + 4, TY + 9.5); lx += 18; }
      x.fillStyle = g.live ? "#FFFFFF" : "#141414"; x.font = "600 11px system-ui,sans-serif"; x.fillText(c.name, lx, TY + 9.5);
      x.restore();
      var sel = !REC && P.sel === g.id;
      x.strokeStyle = sel ? "#D64B3D" : "#141414"; x.lineWidth = sel ? 3 : 1.5;
      x.globalAlpha = sel ? 1 : 0.7; x.strokeRect(gx + (sel ? 1 : 0.5), TY + (sel ? 1 : 0.5), Math.max(1, gw - (sel ? 3 : 2)), TH - (sel ? 2 : 1)); x.globalAlpha = 1;
      if (mv && mv.id === g.id) { x.fillStyle = "rgba(24,25,24,.6)"; x.fillRect(gx, TY, gw, TH); }
    });
    if (mv) {
      var ix = mv.idx >= P.segs.length ? tToX(total()) : tToX(P.segs[mv.idx].start);
      x.fillStyle = "#84B8A6"; x.fillRect(ix - 2, TY - 4, 4, TH + 8);
    }
    if (V.ldrop != null) { var lx2 = V.ldrop >= P.segs.length ? tToX(total()) : tToX(P.segs[V.ldrop].start); x.fillStyle = "#84B8A6"; x.fillRect(lx2 - 2, TY - 4, 4, TH + 8); }
    if (!list.length) { x.fillStyle = "rgba(20,20,20,.6)"; x.font = "600 12px system-ui,sans-serif"; x.fillText(lang === "de" ? "Timeline leer: Clip hierher ziehen, doppelklicken oder live mit den Zahlen schneiden" : "Timeline empty: drag a clip here, double-click one, or cut live with the numbers", PADL + 4, TY + TH / 2); }
    // Effekt-Spuren
    FX_ORDER.forEach(function (ty, li) {
      var y = laneY(li), def = FXDEF[ty], held = V.fxHeld[ty];
      x.fillStyle = "#DEDBD4"; x.fillRect(0, y, W, FXH);
      x.fillStyle = "rgba(20,20,20,.55)"; x.font = "600 10px system-ui,sans-serif"; x.fillText(keyLabel(P.fxKeys[ty]) + " · " + def.name[lang], 4, y + FXH / 2);
      P.fx.forEach(function (f) {
        if (f.type !== ty) return;
        var fx0 = tToX(f.start), fw = Math.max(2, f.dur * P.pps); if (fx0 > W || fx0 + fw < 0) return;
        x.save(); x.beginPath(); x.rect(fx0, y, fw, FXH); x.clip();
        x.fillStyle = def.color; x.globalAlpha = held === f.id ? 1 : 0.82; x.fillRect(fx0, y, fw, FXH); x.globalAlpha = 1;
        x.fillStyle = "#141414"; x.font = "700 10px system-ui,sans-serif"; x.fillText(keyLabel(P.fxKeys[ty]) + "  " + def.name[lang], fx0 + 5, y + FXH / 2);
        x.restore();
        if (!REC && P.selFx === f.id) { x.strokeStyle = "#141414"; x.lineWidth = 2; x.strokeRect(fx0 + 1, y + 1, Math.max(1, fw - 2), FXH - 2); }
      });
    });
    // Musik
    var m = P.music;
    x.fillStyle = "#DEDBD4"; x.fillRect(0, MY, W, MH);
    if (m) {
      var mx0 = tToX(0), mx1 = tToX(m.buf.duration);
      x.fillStyle = "#84B8A6"; x.fillRect(Math.max(0, mx0), MY, Math.min(W, mx1) - Math.max(0, mx0), MH);
      x.fillStyle = "rgba(20,20,20,.45)";
      var a0 = Math.max(0, Math.floor(xToT(0) * 100)), a1 = Math.min(m.peaks.length, Math.ceil(xToT(W) * 100)), stp = Math.max(1, Math.floor(100 / P.pps));
      for (var p = a0; p < a1; p += stp) {
        var mx = 0; for (var j = p; j < p + stp && j < m.peaks.length; j++) if (m.peaks[j] > mx) mx = m.peaks[j];
        var hh = Math.max(1, mx * (MH - 6)); x.fillRect(tToX(p / 100), MY + MH / 2 - hh / 2, Math.max(1, stp / 100 * P.pps - 0.5), hh);
      }
      x.fillStyle = "#141414"; x.font = "700 11px system-ui,sans-serif"; x.fillText("♪ " + m.name, Math.max(4, mx0 + 4), MY + 9);
    }
    // Abspielkopf
    var hx = Math.round(tToX(P.T)) + 0.5;
    x.fillStyle = "#D64B3D"; x.fillRect(hx - 1, 0, 3, H);
    x.beginPath(); x.moveTo(hx - 6, 0); x.lineTo(hx + 7, 0); x.lineTo(hx + 0.5, 9); x.closePath(); x.fill();
    if (REC) { var rx = tToX(REC.t0); x.fillStyle = "rgba(214,75,61,.22)"; x.fillRect(rx, TY, hx - rx, TH); }
  }
  function follow() {
    var hx = tToX(P.T);
    if (hx > V.tw - 60) P.scroll = P.T - (V.tw * 0.25 - PADL) / P.pps;
    else if (hx < PADL) P.scroll = Math.max(0, P.T - 1);
  }
  function zoom(f, atX) {
    var ax = atX == null ? tToX(P.T) : atX, at = xToT(ax);
    P.pps = clamp(P.pps * f, 4, 600); P.scroll = Math.max(0, at - (ax - PADL) / P.pps);
  }

  // ---------- Zeiger: Timeline ----------
  function tlPos(e) { var r = V.tcv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hitSeg(p) {
    if (p.y < TY || p.y > TY + TH) return null;
    var T = xToT(p.x);
    for (var i = 0; i < P.segs.length; i++) {
      var g = P.segs[i], x0 = tToX(g.start), x1 = tToX(g.start + g.dur);
      if (p.x >= x0 - 4 && p.x <= x1 + 4) {
        var edge = x1 - p.x < 8 ? "R" : p.x - x0 < 8 ? "L" : null;
        if (T >= g.start - 4 / P.pps && T <= g.start + g.dur + 4 / P.pps) return { g: g, edge: edge };
      }
    }
    return null;
  }
  function hitFx(p) {
    for (var li = 0; li < FX_ORDER.length; li++) {
      var y = laneY(li); if (p.y < y || p.y > y + FXH) continue;
      var ty = FX_ORDER[li], best = null;
      P.fx.forEach(function (f) {
        if (f.type !== ty) return;
        var x0 = tToX(f.start), x1 = tToX(f.start + f.dur);
        if (p.x >= x0 - 4 && p.x <= x1 + 4) best = { f: f, edge: x1 - p.x < 7 ? "R" : p.x - x0 < 7 ? "L" : null };
      });
      return best || { lane: ty };
    }
    return null;
  }
  function snapT(T, ex) {                              // an Schnitte und Abspielkopf einrasten (7 px)
    var best = T, bd = 7 / P.pps;
    var cand = [P.T]; P.segs.forEach(function (g) { cand.push(g.start, g.start + g.dur); });
    P.fx.forEach(function (f) { if (f.id !== ex) cand.push(f.start, f.start + f.dur); });
    cand.forEach(function (c) { if (Math.abs(c - T) < bd) { bd = Math.abs(c - T); best = c; } });
    return best;
  }
  function onTLDown(e) {
    if (e.button > 0 || V.exporting) return;
    e.preventDefault(); V.tcv.setPointerCapture(e.pointerId);
    var p = tlPos(e);
    if (REC) return;
    var hf = p.y >= RUL ? hitFx(p) : null;
    if (hf && hf.f) { P.selFx = hf.f.id; P.sel = 0; V.drag = { mode: hf.edge ? "fxtrim" + hf.edge : "fxmove", id: hf.f.id, x0: p.x, s0: hf.f.start, d0: hf.f.dur, undo: false }; updateBar(); return; }
    if (hf) { P.selFx = 0; P.sel = 0; updateBar(); }
    var h = p.y >= RUL ? hitSeg(p) : null;
    if (h && h.edge) { V.drag = { mode: "trim" + h.edge, id: h.g.id, x0: p.x, in0: h.g.in, dur0: h.g.dur, undo: false }; P.sel = h.g.id; P.selFx = 0; updateBar(); return; }
    if (h) { V.drag = { mode: "move", id: h.g.id, x0: p.x, moved: false, idx: 0 }; P.sel = h.g.id; P.selFx = 0; updateBar(); return; }
    if (p.y >= RUL && p.y >= TY && p.y <= TY + TH) { P.sel = 0; P.selFx = 0; updateBar(); }
    V.drag = { mode: "scrub" }; seekTo(xToT(p.x));
  }
  function onTLMove(e) {
    if (!V) return;
    var p = tlPos(e), dg = V.drag;
    if (!dg) {
      if (REC) { V.tcv.style.cursor = "default"; return; }
      var hf = p.y >= RUL ? hitFx(p) : null;
      if (hf && hf.f) { V.tcv.style.cursor = hf.edge ? "ew-resize" : "grab"; return; }
      var h = p.y >= RUL ? hitSeg(p) : null; V.tcv.style.cursor = h && h.edge ? "ew-resize" : h ? "grab" : "default"; return;
    }
    if (dg.mode === "scrub") { seekTo(xToT(p.x)); return; }
    if (dg.mode.indexOf("fx") === 0) {
      var f = fxById(dg.id); if (!f) return;
      if (!dg.undo && Math.abs(p.x - dg.x0) > 2) { pushUndo(); dg.undo = true; V.tcv.style.cursor = dg.mode === "fxmove" ? "grabbing" : "ew-resize"; }
      if (!dg.undo) return;
      var fdt = (p.x - dg.x0) / P.pps, end0 = dg.s0 + dg.d0;
      if (dg.mode === "fxmove") {
        var ns = Math.max(0, dg.s0 + fdt), sn = snapT(ns, f.id);
        if (sn === ns) { var se = snapT(ns + f.dur, f.id); ns = se - f.dur; } else ns = sn;
        f.start = Math.max(0, ns);
      } else if (dg.mode === "fxtrimL") { var st2 = snapT(clamp(dg.s0 + fdt, 0, end0 - FX_MIN), f.id); f.start = Math.min(st2, end0 - FX_MIN); f.dur = end0 - f.start; }
      else { var e2 = snapT(Math.max(dg.s0 + FX_MIN, end0 + fdt), f.id); f.dur = Math.max(FX_MIN, e2 - f.start); }
      return;
    }
    var g = segById(dg.id); if (!g) return;
    var c = clipById(g.clip), dt = (p.x - dg.x0) / P.pps;
    if (dg.mode === "trimL" || dg.mode === "trimR") {
      if (!dg.undo && Math.abs(p.x - dg.x0) > 1) { pushUndo(); dg.undo = true; }
      if (!dg.undo) return;
      var gs = spOf(g);
      if (dg.mode === "trimL") { var ni = clamp(dg.in0 + dt * gs, 0, dg.in0 + (dg.dur0 - MIN) * gs); g.in = ni; g.dur = dg.dur0 - (ni - dg.in0) / gs; }
      else g.dur = clamp(dg.dur0 + dt, MIN, (c.dur - g.in) / gs);
      layout(); P.T = Math.min(P.T, total()); updateBar();
      return;
    }
    if (dg.mode === "move") {
      if (!dg.moved && Math.abs(p.x - dg.x0) > 5) { dg.moved = true; V.tcv.style.cursor = "grabbing"; }
      if (dg.moved) dg.idx = insertIdx(xToT(p.x));
    }
  }
  function insertIdx(T) { for (var i = 0; i < P.segs.length; i++) if (T < P.segs[i].start + P.segs[i].dur / 2) return i; return P.segs.length; }
  function onTLUp() {
    if (!V || !V.drag) return; var dg = V.drag; V.drag = null;
    if (dg.mode.indexOf("fx") === 0) { var f = fxById(dg.id); if (f && dg.undo) mergeFx(f.type); V.tcv.style.cursor = "default"; updateBar(); return; }
    if (dg.mode === "move" && dg.moved) {
      var g = segById(dg.id), from = P.segs.indexOf(g), to = dg.idx;
      if (g && to !== from && to !== from + 1) { pushUndo(); P.segs.splice(from, 1); if (to > from) to--; P.segs.splice(to, 0, g); layout(); }
    }
    V.tcv.style.cursor = "default"; updateBar();
  }
  function onTLWheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.altKey || e.metaKey) { zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, tlPos(e).x); return; }
    var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    P.scroll = Math.max(0, P.scroll + d / P.pps * 0.8);
  }

  // ---------- Zeiger: Bibliothek ziehen (auf Timeline, Tasten oder umsortieren) ----------
  function onDown(e) {
    if (!V || e.button > 0) return;
    ac();
    var x = e.target.closest("[data-cx]"); if (x) return;
    var item = e.target.closest(".sf-clip");
    if (item) { V.ld = { id: +item.dataset.c, x0: e.clientX, y0: e.clientY, on: false }; return; }
  }
  function overTarget(e) {
    var el = document.elementFromPoint(e.clientX, e.clientY); if (!el) return {};
    var pad = el.closest && el.closest(".sf-pad"); if (pad) return { pad: +pad.dataset.k };
    if (el === V.tcv) return { tl: true };
    var it = el.closest && el.closest(".sf-clip"); if (it) return { item: +it.dataset.c };
    if (el.closest && el.closest("#sf-lib")) return { libEnd: true };
    return {};
  }
  function onMove(e) {
    if (!V) return;
    if (V.drag) { onTLMove(e); return; }
    var ld = V.ld; if (!ld) return;
    if (!ld.on && Math.hypot(e.clientX - ld.x0, e.clientY - ld.y0) > 5) {
      var c = clipById(ld.id); if (!c || !c.dur) { V.ld = null; return; }
      ld.on = true; var gh = document.createElement("div"); gh.className = "sf-ghost";
      gh.innerHTML = '<i style="background-image:' + (c.poster ? "url(" + c.poster + ")" : "none") + '"></i>' + esc(c.name); document.body.appendChild(gh); ld.gh = gh;
    }
    if (!ld.on) return;
    ld.gh.style.left = e.clientX + 12 + "px"; ld.gh.style.top = e.clientY + 8 + "px";
    var o = overTarget(e);
    V.root.querySelectorAll(".sf-pad.over,.sf-clip.dropb").forEach(function (el) { el.classList.remove("over", "dropb"); });
    if (o.pad != null) { var pe = V.root.querySelector('.sf-pad[data-k="' + o.pad + '"]'); if (pe) pe.classList.add("over"); }
    if (o.item != null && o.item !== ld.id) { var ie = V.root.querySelector('.sf-clip[data-c="' + o.item + '"]'); if (ie) ie.classList.add("dropb"); }
    V.ldrop = o.tl && !REC ? insertIdx(xToT(e.clientX - V.tcv.getBoundingClientRect().left)) : null;
  }
  function onUp(e) {
    if (!V) return;
    if (V.drag) { onTLUp(e); return; }
    var ld = V.ld; V.ld = null; if (!ld) return;
    if (!ld.on) { P.selClip = ld.id; V.root.querySelectorAll(".sf-clip").forEach(function (el) { el.classList.toggle("sel", +el.dataset.c === ld.id); }); return; }
    ld.gh.remove(); V.ldrop = null;
    V.root.querySelectorAll(".sf-pad.over,.sf-clip.dropb").forEach(function (el) { el.classList.remove("over", "dropb"); });
    var o = overTarget(e), c = clipById(ld.id); if (!c) return;
    if (o.pad != null) { if (!REC || (REC.cur && REC.cur.slot !== o.pad)) { pushUndo(); assign(o.pad, c.id); note(fmt(t("assigned"), { n: c.name, k: o.pad })); renderAll(); } return; }
    if (o.tl) { insertClip(c.id, insertIdx(xToT(e.clientX - V.tcv.getBoundingClientRect().left))); return; }
    if (o.item != null && o.item !== c.id) { var a = P.clips.indexOf(c); P.clips.splice(a, 1); P.clips.splice(P.clips.indexOf(clipById(o.item)), 0, c); renderLib(); return; }
    if (o.libEnd) { P.clips.splice(P.clips.indexOf(c), 1); P.clips.push(c); renderLib(); }
  }

  // ---------- Klicks, Regler, Tasten ----------
  function onClick(e) {
    if (!V) return;
    var cx = e.target.closest("[data-cx]"); if (cx) { removeClip(+cx.dataset.cx); return; }
    var px = e.target.closest("[data-px]"); if (px) { var k = +px.dataset.px; if (REC && REC.cur && REC.cur.slot === k) return; pushUndo(); releaseS(clipById(P.slots[k])); P.slots[k] = null; renderAll(); return; }
    var pad = e.target.closest(".sf-pad"); if (pad) { liveHit(+pad.dataset.k); return; }
    var ly = e.target.closest("[data-lay]"); if (ly) { setLayout(ly.getAttribute("data-lay")); ly.blur(); return; }
    var rt = e.target.closest("[data-ratio]"); if (rt) { setRatio(rt.getAttribute("data-ratio")); rt.blur(); return; }
    var spb = e.target.closest("[data-speed]"); if (spb) { setSpeed(+spb.getAttribute("data-speed")); spb.blur(); return; }
    var fsg = e.target.closest("[data-fxseg]");
    if (fsg) { var q = fsg.getAttribute("data-fxseg").split(":"); fxSet(q[0])[q[1]] = q[2]; fsg.parentNode.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === fsg)); }); fsg.blur(); return; }
    var fgr = e.target.closest("[data-fxgrade]");
    if (fgr) { var gg = CT_GRADES.filter(function (g) { return g.id === fgr.getAttribute("data-fxgrade"); })[0]; ctApply(fxSet("color"), gg); renderFxSet(); return; }
    var frd = e.target.closest("[data-fxrand]");
    if (frd) { ctRandom(fxSet("color")); renderFxSet(); return; }
    var frs = e.target.closest("[data-fxreset]");
    if (frs) { var ty0 = frs.getAttribute("data-fxreset"); P.fxSet[ty0] = JSON.parse(JSON.stringify(FXDEF[ty0].def)); renderFxSet(); return; }
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.dataset.a; if (b.blur) b.blur();
    if (V.exporting && a !== "exp-cancel") return;
    if (a === "import") V.root.querySelector("#sf-file").click();
    else if (a === "music") V.root.querySelector("#sf-mfile").click();
    else if (a === "music-del") { if (PL.on) stopPlay(); P.music = null; renderSide(); }
    else if (a === "full") { var r = V.root; if (document.fullscreenElement) document.exitFullscreen().catch(noop); else if (r.requestFullscreen) r.requestFullscreen().catch(noop); }
    else if (a === "export") openModal("export");
    else if (a === "pp") { V.ppOpen = !V.ppOpen; renderPP(); }
    else if (a === "pp-close") { V.ppOpen = false; renderPP(); }
    else if (a === "pp-reset") { Object.keys(P.pp).forEach(function (k) { if (k !== "on") P.pp[k] = 0; }); renderPP(); }
    else if (a === "help") openModal("help");
    else if (a === "play") togglePlay();
    else if (a === "split") splitAt();
    else if (a === "del") delSel();
    else if (a === "undo") undo();
    else if (a === "redo") redo();
    else if (a === "zin") zoom(1.4);
    else if (a === "zout") zoom(1 / 1.4);
    else if (a === "fill") { if (!REC) { pushUndo(); autoFill(false); renderAll(); } }
    else if (a === "reset") resetCounters();
    else if (a === "fxkey") { V.fxLearn = V.fxLearn === b.dataset.fx ? null : b.dataset.fx; renderFx(); if (V.fxLearn) note(t("fxLearn")); }
    else if (a === "mode-cont" || a === "mode-rand") setMode(a === "mode-rand" ? "rand" : "cont");
    else if (a === "fill-p" || a === "fit-p") { if (selSeg()) { pushUndo(); setSelProp("fit", a === "fit-p" ? "fit" : "fill"); } }
    else if (a === "toall") { var s = selSeg(); if (s) { pushUndo(); P.segs.forEach(function (g) { g.anim = s.anim; g.as = s.as; g.ad = s.ad; g.fit = s.fit; }); } }
    else if (a === "exp-go") { var f = V.root.querySelector('input[name="sf-fps"]:checked'); doExport(f ? +f.value : 30); }
    else if (a === "exp-rs") { var f2 = V.root.querySelector('input[name="sf-fps"]:checked'); doExport(f2 ? +f2.value : 30, { str: V.rsStr != null ? V.rsStr : 0.7, temporal: V.rsTmp !== false, ai: !!navigator.gpu && V.aiOn !== false, den: V.aiDen != null ? V.aiDen : 0.5, q: V.aiQ || 2 }); }
    else if (a === "exp-cancel") { if (V.exporting) cancelReq = true; else closeModal(); }
    else if (a === "close") closeModal();
  }
  function onDbl(e) { var pk = e.target.getAttribute && e.target.getAttribute("data-pp"); if (pk) { ppSet(pk, 0); return; } var it = e.target.closest(".sf-clip"); if (it && !e.target.closest("[data-cx]")) insertClip(+it.dataset.c); }
  function onInput(e) {
    var id = e.target.id, v = +e.target.value, r = V.root;
    var ppk = e.target.getAttribute && e.target.getAttribute("data-pp"); if (ppk) { ppSet(ppk, v); return; }
    if (id === "sf-pp-on") { P.pp.on = e.target.checked; return; }
    if (id === "sf-rs-str") { V.rsStr = v / 100; r.querySelector("#sf-rs-str-v").textContent = v + " %"; return; }
    if (id === "sf-rs-tmp") { V.rsTmp = e.target.checked; return; }
    if (id === "sf-ai-on") { V.aiOn = e.target.checked; return; }
    if (id === "sf-ai-den") { V.aiDen = v / 100; r.querySelector("#sf-ai-den-v").textContent = v + " %"; return; }
    if (e.target.name === "sf-ai-q") { V.aiQ = +e.target.value; return; }
    var fs = e.target.getAttribute && e.target.getAttribute("data-fxs");
    if (fs) {
      var pr = fs.split(":"), c = fxCtl(pr[0], pr[1]), S3 = fxSet(pr[0]);
      S3[pr[1]] = c.type === "check" ? e.target.checked : c.type === "color" ? e.target.value : v;
      if (pr[0] === "color" && (pr[1] === "sh" || pr[1] === "hi")) ctCustom();
      if (c.type !== "check" && c.type !== "color") r.querySelector("#" + id + "-v").textContent = fxVal(c, v);
      return;
    }
    var fm = e.target.getAttribute && e.target.getAttribute("data-fxmap");
    if (fm != null) { fxSet("color").map[+fm] = e.target.value; ctCustom(); return; }
    if (id === "sf-lstr") { P.live.as = v / 100; r.querySelector("#sf-lstr-v").textContent = v + " %"; }
    else if (id === "sf-ldur") { P.live.ad = v / 100; r.querySelector("#sf-ldur-v").textContent = sec(v / 100); }
    else if (id === "sf-cvol") { P.clipVol = v / 100; r.querySelector("#sf-cvol-v").textContent = v + " %"; P.clips.forEach(function (c) { if (c.vT) setVol(c.vT); if (c.vS) setVol(c.vS); }); }
    else if (id === "sf-mvol") { P.musicVol = v / 100; r.querySelector("#sf-mvol-v").textContent = v + " %"; if (PL.mgain) PL.mgain.gain.value = P.musicVol; }
    else if (id === "sf-astr" || id === "sf-adur") {
      if (!V.sliderUndo) { pushUndo(); V.sliderUndo = true; }
      setSelProp(id === "sf-astr" ? "as" : "ad", v / 100);
    }
  }
  function onChange(e) {
    var id = e.target.id;
    if (id === "sf-file" && e.target.files.length) { importFiles(e.target.files); e.target.value = ""; }
    else if (id === "sf-mfile" && e.target.files[0]) { loadMusic(e.target.files[0]); e.target.value = ""; }
    else if (id === "sf-pp-on") P.pp.on = e.target.checked;
    else if (id === "sf-rs-tmp") V.rsTmp = e.target.checked;
    else if (id === "sf-ai-on") V.aiOn = e.target.checked;
    else if (e.target.name === "sf-ai-q") V.aiQ = +e.target.value;
    else if (id === "sf-lanim") P.live.anim = e.target.value;
    else if (id === "sf-anim") { if (selSeg()) { pushUndo(); setSelProp("anim", e.target.value); } }
    else if (id === "sf-astr" || id === "sf-adur") V.sliderUndo = false;
    if (e.target.tagName === "SELECT" || e.target.type === "range") e.target.blur();
  }
  var DOWN = {};                                     // v0.5: gedrückte Tasten, gegen doppelte keydown-Ereignisse ohne repeat-Flag
  function digitOf(code) { var m = /^(?:Digit|Numpad)(\d)$/.exec(code); return m ? +m[1] : -1; }
  function onKey(e) {
    if (!V) return;
    ac();
    var tg = e.target, tag = (tg && tg.tagName) || "";
    if (tag === "TEXTAREA" || (tag === "INPUT" && tg.type !== "range")) return;
    if (!V.root.querySelector("#sf-modal").hidden) { if (e.code === "Escape" && !V.exporting) closeModal(); return; }
    if (V.fxLearn) {                                   // Buchstabe für einen Effekt festlegen
      e.preventDefault();
      if (e.code === "Escape") { V.fxLearn = null; renderFx(); return; }
      if (!/^Key[A-Z]$/.test(e.code) || FX_RESERVED.indexOf(e.code) >= 0) { note(t("fxBadKey")); return; }
      fxSetKey(V.fxLearn, e.code); V.fxLearn = null; renderFx(); renderFxSet(); note(""); return;
    }
    var mod0 = e.ctrlKey || e.metaKey || e.altKey, fty = mod0 ? null : fxTypeForCode(e.code);
    if (fty) { e.preventDefault(); if (!e.repeat) fxPress(fty); return; }
    var d = digitOf(e.code);
    if (d >= 0) {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault(); if (e.repeat || DOWN[e.code]) return; DOWN[e.code] = 1;
      if (e.shiftKey) {
        if (!P.selClip || !clipById(P.selClip)) { note(t("pickFirst")); return; }
        if (REC && REC.cur && REC.cur.slot === d) return;
        pushUndo(); assign(d, P.selClip); note(fmt(t("assigned"), { n: clipById(P.selClip).name, k: d })); renderAll(); return;
      }
      liveHit(d, e.timeStamp); return;
    }
    var mod = e.ctrlKey || e.metaKey;
    switch (e.code) {
      case "Space": case "NumpadEnter": e.preventDefault(); if (!e.repeat) togglePlay(); break;
      case "Escape": if (PL.on) stopPlay(); else { P.sel = 0; P.selFx = 0; updateBar(); } break;
      case "KeyS": if (!mod) { e.preventDefault(); splitAt(); } break;
      case "Delete": case "Backspace": e.preventDefault(); delSel(); break;
      case "KeyZ": if (mod) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); } break;
      case "KeyY": if (mod) { e.preventDefault(); redo(); } break;
      case "Home": e.preventDefault(); seekTo(0); break;
      case "End": e.preventDefault(); seekTo(total()); break;
      case "ArrowLeft": case "ArrowRight":
        if (tag === "INPUT") return;
        e.preventDefault(); if (!PL.on) seekTo(P.T + (e.code === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)); break;
      case "NumpadAdd": case "Equal": case "BracketRight": e.preventDefault(); zoom(1.4); break;
      case "NumpadSubtract": case "Minus": case "Slash": e.preventDefault(); zoom(1 / 1.4); break;
    }
  }
  function onKeyUp(e) { delete DOWN[e.code]; if (!V) return; var ty = fxTypeForCode(e.code); if (ty) { e.preventDefault(); fxRelease(ty); } }
  function onBlur() { DOWN = {}; if (!V) return; Object.keys(V.fxHeld).concat(Object.keys(V.fxPeek)).forEach(function (ty) { fxRelease(ty); }); }
  function onDragOver(e) { if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") < 0) return; e.preventDefault(); V.root.classList.add("drop"); }
  function onDragLeave(e) { if (!e.relatedTarget || !V.root.contains(e.relatedTarget)) V.root.classList.remove("drop"); }
  function onDrop(e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); V.root.classList.remove("drop"); importFiles(e.dataTransfer.files); }
  function onBeforeUnload(e) { if (P.segs.length) { e.preventDefault(); e.returnValue = t("leave"); return t("leave"); } }
  var rsT = 0;
  function onResize() { clearTimeout(rsT); rsT = setTimeout(layoutStage, 60); }

  // ---------- Dialoge ----------
  function openModal(kind) { if (!V) return; stopPlay(); V.modal = kind; renderModal(); }
  function closeModal() { if (!V || V.exporting) return; V.modal = null; V.root.querySelector("#sf-modal").hidden = true; }
  function expNote(s) { if (!V) return; var n = V.root.querySelector("#sf-pg"); if (n) n.textContent = s; else note(s); }
  function renderModal(keepNote) {
    if (!V || !V.modal) return;
    var m = V.root.querySelector("#sf-modal"), old = keepNote && m.querySelector("#sf-pg") ? m.querySelector("#sf-pg").textContent : "";
    m.hidden = false;
    if (V.modal === "help") {
      m.innerHTML = '<div class="sf-box"><h2>' + t("helpH") + "</h2><p>" + t("help1") + "</p><p>" + t("help2") + "</p><p>" + t("help3") + "</p><p>" + t("help3b") + "</p><p>" + t("help4") + "</p><p>" + t("help5") + "</p><p>" + t("help5b") + "</p><p>" + t("help6") + '</p><div class="sf-btns"><button type="button" data-a="close">' + t("close") + "</button></div></div>";
      return;
    }
    var D = total(), ex = V.exporting;
    m.innerHTML = '<div class="sf-box"><h2>' + t("expH") + "</h2><p>" + fmt(t("expInfo"), { w: OW, h: OH, r: P.ratio }) + "</p>" +
      '<p>' + (lang === "de" ? "Länge" : "Length") + ": <b>" + tc(D, true) + "</b> · " + P.segs.length + " " + (lang === "de" ? "Schnitte" : "cuts") + "</p>" +
      '<div class="sf-btns sf-sw" style="align-items:center"><span style="color:#141414;font-weight:700;font-size:13px;margin-right:6px">' + t("fps") + "</span>" +
      [30, 60].map(function (f) { return '<label style="display:flex;align-items:center;gap:4px;margin-right:10px;font-weight:600"><input type="radio" name="sf-fps" value="' + f + '"' + ((V.fps || 30) === f ? " checked" : "") + (ex ? " disabled" : "") + "> " + f + "</label>"; }).join("") + "</div>" +
      '<p class="sf-pg" id="sf-pg">' + esc(old) + "</p>" +
      '<div class="sf-btns">' + (ex ? "" : '<button type="button" class="pri" data-a="exp-go"' + (D ? "" : " disabled") + ">" + t("expGo") + "</button>") +
      "</div>" + (ex ? "" : '<div class="sf-rsx"><h4>' + t("rsH") + '</h4><p class="sf-desc">' + t("rsD") + "</p>" +
        '<div class="sf-row"><label for="sf-rs-str">' + t("rsStr") + ' <span id="sf-rs-str-v">' + Math.round((V.rsStr != null ? V.rsStr : 0.7) * 100) + ' %</span></label><input type="range" id="sf-rs-str" min="0" max="100" step="5" value="' + Math.round((V.rsStr != null ? V.rsStr : 0.7) * 100) + '"></div>' +
        '<label class="sf-chk"><input type="checkbox" id="sf-rs-tmp"' + (V.rsTmp === false ? "" : " checked") + "> " + t("rsTmp") + "</label>" +
        '<div class="sf-ai"><label class="sf-chk"><input type="checkbox" id="sf-ai-on"' + (navigator.gpu ? (V.aiOn === false ? "" : " checked") : " disabled") + "> <b>" + t("aiOn") + "</b></label>" +
          '<p class="sf-desc" style="margin-top:6px">' + (navigator.gpu ? t("aiD") : t("aiNo")) + "</p>" +
          (navigator.gpu ? '<div class="sf-row"><label for="sf-ai-den">' + t("aiDen") + ' <span id="sf-ai-den-v">' + Math.round((V.aiDen != null ? V.aiDen : 0.5) * 100) + ' %</span></label><input type="range" id="sf-ai-den" min="0" max="100" step="5" value="' + Math.round((V.aiDen != null ? V.aiDen : 0.5) * 100) + '"></div>' +
          '<div class="sf-btns sf-sw" style="margin-top:8px;align-items:center"><span style="font-weight:700;font-size:12px;margin-right:8px">' + t("aiQ") + "</span>" +
          [[1, "aiQ1"], [2, "aiQ2"]].map(function (o2) { return '<label style="display:flex;align-items:center;gap:4px;margin-right:10px;font-weight:600;font-size:12px"><input type="radio" name="sf-ai-q" value="' + o2[0] + '"' + ((V.aiQ || 2) === o2[0] ? " checked" : "") + "> " + t(o2[1]) + "</label>"; }).join("") + "</div>" : "") + "</div>" +
        '<div class="sf-btns" style="margin-top:10px"><button type="button" class="pri" data-a="exp-rs"' + (D ? "" : " disabled") + ">" + t("rsGo") + "</button></div></div>") +
      '<div class="sf-btns">' +
      '<button type="button" data-a="exp-cancel">' + (ex ? t("cancel") : t("close")) + "</button></div></div>";
    m.querySelectorAll('input[name="sf-fps"]').forEach(function (r) { r.addEventListener("change", function () { V.fps = +r.value; }); });
    if (!D && !ex) expNote(t("nothing"));
  }

  // ---------- Hauptschleife ----------
  var padT = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!V || V.exporting) return;                   // v0.5: während des Exports nichts zeichnen, alle Leistung geht in den Export
    if (PL.on) {
      var T = clock(now);
      if (REC) { P.T = T; liveTick(T); }
      else if (T >= total()) { stopPlay(total()); }
      else { P.T = T; timelineTick(T); }
      if (PL.on) fxTick(P.T);
      if (PL.on || REC) follow();
    } else stillTick();
    drawPreview(); drawTL(); updateTime();
    if (REC && REC.cur && now - padT > 80) {
      padT = now; var k = REC.cur.slot, c = clipById(REC.cur.clip), el = V.root.querySelector("#sf-pr" + k), tx = V.root.querySelector("#sf-pt" + k);
      if (c && el) { var r = padRest(c, k); el.style.width = (r / c.dur * 100).toFixed(1) + "%"; tx.textContent = tc(r); }
    }
  }

  function injectCSS() { var o = document.getElementById("sf-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "sf-css"; s.textContent = CSS; document.head.appendChild(s); }
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    injectCSS();
    el.innerHTML = html();
    var root = el.querySelector("#sf-root");
    V = { root: root, host: el, pcv: root.querySelector("#sf-pv"), tcv: root.querySelector("#sf-tl"), hold: { cv: canvasEl(2, 2), key: "" }, drag: null, ld: null, ldrop: null, exporting: false, modal: null, fps: 30, fxHeld: {}, fxPeek: {}, fxPeekSeed: {}, fxLearn: null, ppOpen: false }; applyRatio();
    V.px = V.pcv.getContext("2d"); V.tx = V.tcv.getContext("2d");
    root.addEventListener("click", onClick); root.addEventListener("dblclick", onDbl);
    root.addEventListener("input", onInput); root.addEventListener("change", onChange);
    root.addEventListener("toggle", function (e) { var d = e.target; if (d && d.getAttribute && d.getAttribute("data-fxd")) P.fxOpen[d.getAttribute("data-fxd")] = d.open; }, true);
    root.addEventListener("pointerdown", onDown);
    V.tcv.addEventListener("pointerdown", onTLDown); V.tcv.addEventListener("wheel", onTLWheel, { passive: false });
    window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp);
    window.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
    window.addEventListener("keyup", onKeyUp); window.addEventListener("blur", onBlur);
    window.addEventListener("beforeunload", onBeforeUnload);
    root.addEventListener("dragover", onDragOver); root.addEventListener("dragleave", onDragLeave); root.addEventListener("drop", onDrop);
    renderAll(); renderPP(); applyLayout(); layoutStage();
    P.slots.forEach(function (id) { if (id) prepS(clipById(id)); });
    raf = requestAnimationFrame(frame);
  }
  function unmount() {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    if (V) {
      cancelReq = true;
      if (PL.on) stopPlay();
      pauseAll();
      if (V.ld && V.ld.gh) V.ld.gh.remove();
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize);
      window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlur);
      window.removeEventListener("beforeunload", onBeforeUnload);
      if (document.fullscreenElement && V.root.contains(document.fullscreenElement)) document.exitFullscreen().catch(noop);
      V = null;
    }
  }

  window.SkapeForm = { mount: mount, unmount: unmount, _debug: function () { return { aiInit: aiInit, aiRun: aiRun, AI: function () { return AI; }, P: P, REC: REC, PL: PL, liveHit: liveHit, stopPlay: stopPlay, startPlay: startPlay, insertClip: insertClip, splitAt: splitAt, doExport: doExport, mp4Info: mp4Info, mkFast: mkFast, fxActive: fxActive, total: total, clock: clock, assign: assign }; } };
})();
