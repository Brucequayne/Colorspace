/* Draw Space: eine weiße Fläche von 100.000 × 100.000 Pixeln zum Kritzeln.
   Gespeichert wird nur, was bemalt ist: in Kacheln zu 500 × 500 Pixeln, die erst beim Malen entstehen.
   Werkzeuge, Pinsel (und später Stempel) sind Register, neue Einträge brauchen keinen Umbau.
   Alles läuft im Browser, nichts verlässt das Gerät. */
(function () {
  "use strict";

  var VERSION = "0.4", T = 500, NT = 200, WORLD = T * NT, ZMIN = 0.01, ZMAX = 16;
  var lang = "de";
  function L2(de, en) { return { de: de, en: en }; }
  var TX = {
    title: L2("Draw Space", "Draw Space"), back: L2("Apps", "Apps"),
    brush: L2("Pinsel", "Brush"), ruler: L2("Lineal", "Ruler"), hand: L2("Verschieben", "Pan"),
    undo: L2("Rückgängig", "Undo"), redo: L2("Wiederholen", "Redo"),
    zin: L2("Hineinzoomen", "Zoom in"), zout: L2("Herauszoomen", "Zoom out"), home: L2("Zur Mitte", "Back to centre"),
    exp: L2("Exportieren", "Export"), help: L2("Hilfe", "Help"),
    wind: L2("Windstärke", "Wind strength"), windDir: L2("Windrichtung", "Wind direction"), turb: L2("Turbulenz", "Turbulence"),
    windNote: L2("Wind verweht die feinen Tropfen weiter als die schweren, die Sprühfahne wird nach hinten dünner und breiter. Turbulenz bringt Böen, die Stärke und Richtung leicht schwanken lassen. Der Pfeil zeigt, wohin der Wind weht.", "Wind carries the fine droplets further than the heavy ones, so the plume gets thinner and wider towards the end. Turbulence adds gusts that make strength and direction waver slightly. The arrow shows where the wind blows."),
    curve: L2("Kurve", "Curve"), pressure: L2("Druck", "Pressure"), spread: L2("Streuung", "Spread"), flow: L2("Menge", "Amount"),
    bright: L2("Helligkeit", "Brightness"), brushes: L2("Pinselarten", "Brush types"), lines: L2("Linien", "Lines"),
    curveNote: L2("Erst eine Linie ziehen, dann die Linie irgendwo greifen und biegen. Anfang und Ende bleiben fest, beim Loslassen wird sie gemalt. Enter malt sie gerade, Esc verwirft sie.", "First drag a line, then grab it anywhere and bend it. Start and end stay fixed, releasing paints it. Enter paints it straight, Esc discards it."),
    curveHint: L2("Linie greifen und biegen", "Grab the line and bend it"),
    roundNote: L2("Gleichmäßiger, runder Strich.", "Even, round stroke."),
    hairNote: L2("Weicher, langhaariger Pinsel: buschig und etwas träge, mit Streifen und Schlieren in der Farbe. Je mehr Druck, desto breiter fächern die Haare auf.", "Soft, long-haired brush: bushy and a little sluggish, with streaks and smears in the paint. More pressure spreads the hairs wider."),
    bristleNote: L2("Flacher Borstenpinsel: rauer und direkt. Quer zur Borstenkante wird der Strich breit, längs schmal, die Kante dreht sich langsam mit deiner Bewegung.", "Flat bristle brush: rougher and direct. Across the bristle edge the stroke is wide, along it narrow, and the edge slowly turns with your motion."),
    sprayNote: L2("Sprüht einzelne Pixel und sprüht weiter, solange du hältst. Wenig Streuung sammelt die Punkte in der Mitte, viel verteilt sie gleichmäßig.", "Sprays single pixels and keeps spraying while you hold. Low spread gathers the dots in the middle, high spreads them evenly."),
    size: L2("Dicke", "Size"), opacity: L2("Deckkraft", "Opacity"), smooth: L2("Glättung", "Smoothing"),
    colour: L2("Farbe", "Colour"), recent: L2("Zuletzt benutzt", "Recently used"),
    smoothNote: L2("Glättung zieht den Strich wie an einer Schnur hinter der Maus her. Bei 100 % entstehen sehr ruhige, geschwungene Linien.", "Smoothing pulls the stroke behind the mouse like on a string. At 100% you get very calm, flowing lines."),
    rulerNote: L2("Ziehen zeichnet eine gerade Linie mit dem Pinsel. Mit Umschalt rastet der Winkel in 15°-Schritten ein.", "Drag to draw a straight line with the brush. Hold Shift to snap the angle in 15° steps."),
    brushNote: L2("Tipp: Umschalt + Klick zieht eine gerade Linie vom letzten Strichende.", "Tip: Shift + click draws a straight line from the end of the last stroke."),
    cropH: L2("Bereich exportieren", "Export area"), cropHint: L2("Zieh einen Rahmen um den Bereich. Ecken und Kanten lassen sich verschieben.", "Drag a frame around the area. Corners and edges can be moved."),
    cropFit: L2("Alles Gemalte", "Everything painted"), cropGo: L2("Als JPEG exportieren", "Export as JPEG"), cancel: L2("Abbrechen", "Cancel"),
    cropMax: L2("Zu groß für den Export: höchstens 16.384 px pro Seite und 120 Megapixel.", "Too large to export: at most 16,384 px per side and 120 megapixels."),
    cropEmpty: L2("Noch nichts gemalt.", "Nothing painted yet."), saving: L2("JPEG wird erstellt …", "Creating JPEG …"),
    saved: L2("Gespeichert: {f}", "Saved: {f}"),
    stamp: L2("Stempel", "Stamp"), stampNew: L2("Neuer Stempel aus Bereich", "New stamp from area"),
    stampH: L2("Stempel aufnehmen", "Capture stamp"), stampHint: L2("Zieh einen Rahmen um das, was zum Stempel werden soll. Das Weiß des Blatts wird nicht mitgenommen.", "Drag a frame around what should become the stamp. The white of the paper is not included."),
    stampGo: L2("Als Stempel speichern", "Save as stamp"), stampMax: L2("Zu groß für einen Stempel: höchstens 4.096 px pro Seite.", "Too large for a stamp: at most 4,096 px per side."),
    stampEmpty: L2("Im Rahmen ist nichts gemalt.", "Nothing is painted inside the frame."), stampSaved: L2("Stempel gespeichert: {w} × {h} px", "Stamp saved: {w} × {h} px"),
    stampNone: L2("Noch kein Stempel. Erst einen Bereich als Stempel aufnehmen.", "No stamp yet. First capture an area as a stamp."),
    stampList: L2("Deine Stempel", "Your stamps"), stampDel: L2("Stempel löschen", "Delete stamp"),
    scale: L2("Größe", "Size"), rot: L2("Drehung", "Rotation"), gap: L2("Abstand beim Ziehen", "Spacing when dragging"),
    stampNote: L2("Beim Aufnehmen wählst du Rechteck oder Freihand (wie ein Snipping-Tool, für genaue Formen). Klick setzt den Stempel, Ziehen setzt ihn mehrfach im eingestellten Abstand. Bei 100 % Größe und 0° Drehung ist er pixelgenau. Die Stempel bleiben, solange die Seite offen ist.", "When capturing, choose rectangle or freehand (like a snipping tool, for precise shapes). Click places the stamp, dragging places it repeatedly at the set spacing. At 100% size and 0° rotation it is pixel-exact. Stamps are kept as long as the page is open."),
    img: L2("Bild einfügen", "Insert image"), imgDrop: L2("Bild loslassen: wird pixelgenau eingefügt", "Drop the image: it is inserted pixel-exact"),
    imgBusy: L2("Bild wird eingefügt …", "Inserting image …"), imgDone: L2("Eingefügt: {f} · {w} × {h} px, pixelgenau", "Inserted: {f} · {w} × {h} px, pixel-exact"),
    imgBad: L2("Das Bild konnte nicht gelesen werden.", "The image could not be read."), imgBig: L2("Zu groß: höchstens 16.384 px pro Seite und 100 Megapixel.", "Too large: at most 16,384 px per side and 100 megapixels."),
    marker: L2("Textmarker", "Highlighter"), neon: L2("Neonfarben", "Neon colours"),
    markerNote: L2("Flache, durchscheinende Spitze wie ein echter Textmarker: waagrecht voller Strich, senkrecht schmal. Überlagerungen werden dunkler, Schrift darunter bleibt sichtbar. Innerhalb eines Strichs bleibt die Farbe gleichmäßig.", "Flat, see-through tip like a real highlighter: full stroke horizontally, narrow vertically. Overlaps get darker, writing underneath stays visible. Within one stroke the colour stays even."),
    text: L2("Text", "Text"), symbol: L2("Symbole", "Symbols"),
    font: L2("Schrift", "Font"), f_sans: L2("Klar", "Sans"), f_serif: L2("Serif", "Serif"), f_mono: L2("Mono", "Mono"), f_hand: L2("Hand", "Hand"),
    bold: L2("Fett", "Bold"), fs: L2("Schriftgröße", "Font size"), osize: L2("Größe", "Size"), orot: L2("Drehung", "Rotation"), oop: L2("Deckkraft", "Opacity"),
    lw: L2("Linienstärke", "Line width"), fillOn: L2("Gefüllt", "Filled"), fillOff: L2("Umriss", "Outline"),
    sh_circle: L2("Kreis", "Circle"), fillT: L2("Füllen", "Fill"), tol: L2("Toleranz", "Tolerance"), grow: L2("Rand überdecken", "Cover edge"),
    fillNote: L2("Klick füllt die zusammenhängende Fläche gleicher Farbe (wie ein Farbeimer). Toleranz: wie ähnlich die Farben sein dürfen. „Rand überdecken“ schiebt die Füllung ein paar Pixel unter den Rand der Linien, damit kein heller Saum bleibt. Gefüllt wird im sichtbaren Ausschnitt.", "Click fills the connected area of the same colour (like a paint bucket). Tolerance: how similar the colours may be. “Cover edge” pushes the fill a few pixels under the edge of the lines so no light fringe remains. Filling works within the visible view."),
    fillFar: L2("Zum Füllen näher heranzoomen – der sichtbare Ausschnitt ist zu groß.", "Zoom in closer to fill – the visible view is too large."),
    fillOpen: L2("Die Fläche ist nicht geschlossen: gefüllt bis zum Rand des sichtbaren Ausschnitts.", "The area is not closed: filled up to the edge of the visible view."),
    fillSame: L2("Die Fläche hat schon diese Farbe.", "The area already has this colour."),
    fontLoad: L2("Schriften werden geladen …", "Loading fonts …"),
    cmRect: L2("Rechteck", "Rectangle"), cmLasso: L2("Freihand", "Freehand"),
    lassoHint: L2("Mit gedrückter Maustaste um das herumfahren, was zum Stempel werden soll. Beim Loslassen schließt sich die Form. Neu ziehen ersetzt sie.", "Hold the mouse button and trace around what should become the stamp. Releasing closes the shape. Drawing again replaces it."),
    sh_excl: L2("Ausrufezeichen", "Exclamation mark"), sh_tri: L2("Dreieck", "Triangle"), sh_rect: L2("Viereck", "Rectangle"), sh_arrow: L2("Pfeil", "Arrow"),
    odel: L2("Löschen (Entf)", "Delete (Del)"), burn: L2("Einbrennen (E)", "Burn in (E)"), burnAll: L2("Alle einbrennen (Umschalt+E)", "Burn in all (Shift+E)"),
    burned: L2("Eingebrannt – jetzt normale Farbe. Strg+Z macht es wieder beweglich.", "Burned in – now normal paint. Ctrl+Z makes it movable again."), burnedN: L2("{n} Objekte eingebrannt. Strg+Z macht sie wieder beweglich.", "{n} objects burned in. Ctrl+Z makes them movable again."),
    burnNone: L2("Nichts zum Einbrennen da.", "Nothing to burn in."), burnNoSel: L2("Erst ein Objekt auswählen (oder „Alle einbrennen“).", "Select an object first (or “Burn in all”)."), selOne: L2("Ausgewählt – Änderungen gelten für dieses Objekt.", "Selected – changes apply to this object."),
    textNote: L2("Klick auf eine freie Stelle: neuer Text, einfach lostippen. Esc oder Klick daneben beendet. Text anklicken und ziehen: verschieben. Griffe: oben drehen (Umschalt rastet in 15°-Schritten), Ecke größer/kleiner. Ausgewählten Text noch einmal anklicken oder doppelklicken: weiterschreiben. Entf löscht.", "Click a free spot: new text, just start typing. Esc or a click elsewhere finishes. Click and drag a text: move it. Handles: top rotates (Shift snaps to 15°), corner resizes. Click a selected text again or double-click: keep writing. Del deletes."),
    symNote: L2("Form wählen, dann Klick auf eine freie Stelle: Das Symbol wird gesetzt und ist ausgewählt. Anklicken und ziehen: verschieben. Griffe: oben drehen (Umschalt rastet in 15°-Schritten), Ecke größer/kleiner, rechte und untere Kante strecken. Entf löscht.", "Pick a shape, then click a free spot: the symbol is placed and selected. Click and drag: move it. Handles: top rotates (Shift snaps to 15°), corner resizes, right and bottom edge stretch. Del deletes."),
    objTop: L2("Text und Symbole liegen über dem Gemalten und bleiben beweglich, bis du sie einbrennst (E). Danach sind sie normale Farbe. Beim Export und im Stempel sind sie dabei.", "Text and symbols sit above the painting and stay movable until you burn them in (E). After that they are normal paint. They are included in the export and in stamps."),
    helpTxt: L2("Mausrad zoomt, Leertaste halten oder mittlere bzw. rechte Maustaste zum Verschieben. Tasten: B Pinsel · 1–5 Pinselart (5 Textmarker) · L Lineal · K Kurve · S Stempel · G Füllen · T Text · Y Symbole · Entf löscht Text/Symbol · E brennt ein (Umschalt+E alle) · H Verschieben · [ ] Dicke · Strg+Z / Strg+Y · 0 zur Mitte · + / − Zoom · Esc bricht ab. Die Fläche ist 100.000 × 100.000 Pixel groß, die kleine Karte unten links zeigt, wo du bist. Deine Zeichnung bleibt erhalten, solange die Seite offen ist. Fotos (JPEG, PNG) einfach auf die Fläche ziehen oder mit Strg+V einfügen: 1 Bildpixel = 1 Pixel der Fläche.",
                 "The mouse wheel zooms, hold Space or use the middle or right mouse button to pan. Keys: B brush · 1–5 brush type (5 highlighter) · L ruler · K curve · S stamp · G fill · T text · Y symbols · Del deletes text/symbol · E burns in (Shift+E all) · H pan · [ ] size · Ctrl+Z / Ctrl+Y · 0 centre · + / − zoom · Esc cancels. The area is 100,000 × 100,000 pixels, the small map at the bottom left shows where you are. Your drawing is kept as long as the page is open. Drag photos (JPEG, PNG) onto the area or paste them with Ctrl+V: 1 image pixel = 1 pixel of the area.")
  };
  function t(k) { return TX[k][lang]; }
  function fmt(s, o) { return s.replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function num(n) { return Math.round(n).toLocaleString(lang === "de" ? "de-DE" : "en-GB"); }

  // ---------- Frutiger-Aero-Icons (gemeinsame Verläufe in einem defs-Block) ----------
  var DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<linearGradient id="dsAqua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4F9FF"/><stop offset=".45" stop-color="#62CBF3"/><stop offset="1" stop-color="#1373C4"/></linearGradient>' +
    '<linearGradient id="dsGreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0FFE2"/><stop offset=".5" stop-color="#84D757"/><stop offset="1" stop-color="#2B8A27"/></linearGradient>' +
    '<linearGradient id="dsGlassG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9FFF4" stop-opacity=".95"/><stop offset="1" stop-color="#55C98F" stop-opacity=".8"/></linearGradient>' +
    '<linearGradient id="dsSilver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#C8D2DC"/><stop offset="1" stop-color="#7D8B99"/></linearGradient>' +
    '<linearGradient id="dsGloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<radialGradient id="dsOrb" cx=".38" cy=".3" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".35" stop-color="#8EDCFA"/><stop offset="1" stop-color="#1572C2"/></radialGradient>' +
    '<radialGradient id="dsOrbG" cx=".38" cy=".3" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".35" stop-color="#A6E98A"/><stop offset="1" stop-color="#23862A"/></radialGradient>' +
    '<radialGradient id="dsLens" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".95"/><stop offset="1" stop-color="#5FC6F0" stop-opacity=".55"/></radialGradient>' +
    '</defs></svg>';
  var GLOSS = function (cx, cy, rx, ry) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#dsGloss)"/>'; };
  var ICONS = {
    brush: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(42 16 16)"><rect x="13.3" y="14" width="5.4" height="16" rx="2.7" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".6"/><rect x="14.2" y="15" width="1.5" height="13" rx=".75" fill="#fff" opacity=".75"/>' +
      '<rect x="12.8" y="9.5" width="6.4" height="5" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".5"/><path d="M12.8 9.5 C13 4 15 1.5 16 1 C17 1.5 19 4 19.2 9.5 Z" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".5"/><path d="M14.2 8.5 C14.4 5 15.2 3.4 16 2.7" stroke="#fff" stroke-width="1" fill="none" opacity=".7"/></g></svg>',
    hair: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(42 16 16)"><rect x="13.6" y="16" width="4.8" height="15" rx="2.4" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".6"/><rect x="14.4" y="17" width="1.3" height="12" rx=".65" fill="#fff" opacity=".75"/>' +
      '<rect x="13" y="12" width="6" height="4.5" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".5"/><path d="M13 12 C10 9 10.5 4 12.5 2 C13.5 4 14.5 1 16 0.5 C17.5 1 18.5 4 19.5 2 C21.5 4 22 9 19 12 Z" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".5"/><path d="M14 10 C13.4 7 14 4.5 15 3 M16.5 10.5 C16.8 7 17.3 5 18 3.5" stroke="#fff" stroke-width=".8" fill="none" opacity=".6"/></g></svg>',
    bristle: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(42 16 16)"><rect x="13.6" y="16" width="4.8" height="15" rx="2.4" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".6"/><rect x="14.4" y="17" width="1.3" height="12" rx=".65" fill="#fff" opacity=".75"/>' +
      '<rect x="10.5" y="11" width="11" height="5.5" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".5"/><path d="M10.5 11 L10.8 3 L21.2 3 L21.5 11 Z" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".5"/><path d="M12.5 10.5V4M15 10.5V3.5M17.5 10.5V4M20 10.5V4" stroke="rgba(0,0,0,.25)" stroke-width=".7"/><path d="M11.8 10V4.5" stroke="#fff" stroke-width=".9" opacity=".6"/></g></svg>',
    spray: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="12" y="11" width="11" height="18" rx="3" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".7"/><rect x="13.5" y="12.5" width="2.2" height="14" rx="1.1" fill="#fff" opacity=".7"/>' +
      '<rect x="14" y="6.5" width="7" height="4.5" rx="1" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".5"/><rect x="15.5" y="4" width="4" height="3" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".5"/>' +
      '<g fill="var(--dscol,#E2621B)"><rect x="9" y="4" width="1.6" height="1.6"/><rect x="6" y="6.5" width="1.6" height="1.6"/><rect x="9.5" y="8" width="1.6" height="1.6"/><rect x="4" y="3" width="1.6" height="1.6"/><rect x="6.5" y="1.5" width="1.6" height="1.6"/><rect x="3.5" y="9" width="1.6" height="1.6"/></g></svg>',
    curve: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 26 C9 6 23 6 28 26" fill="none" stroke="#0E5EA3" stroke-width="4.6" stroke-linecap="round"/><path d="M4 26 C9 6 23 6 28 26" fill="none" stroke="url(#dsAqua)" stroke-width="3" stroke-linecap="round"/><path d="M8 18 C11 11 15 10 18 10.2" fill="none" stroke="#fff" stroke-width="1" opacity=".75"/>' +
      '<circle cx="4" cy="26" r="2.8" fill="url(#dsOrbG)" stroke="#1F6B1E" stroke-width=".6"/><circle cx="28" cy="26" r="2.8" fill="url(#dsOrbG)" stroke="#1F6B1E" stroke-width=".6"/><circle cx="16" cy="11" r="3.4" fill="#fff" stroke="#0E5EA3" stroke-width="1.2"/></svg>',
    ruler: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(-32 16 16)"><rect x="1.5" y="10.5" width="29" height="11" rx="2" fill="url(#dsGlassG)" stroke="#2B8A27" stroke-width=".8"/>' +
      '<path d="M5 10.5v4M9 10.5v6M13 10.5v4M17 10.5v6M21 10.5v4M25 10.5v6" stroke="#1F6B1E" stroke-width=".9"/><rect x="2.5" y="11.3" width="27" height="4" rx="1.5" fill="#fff" opacity=".55"/></g></svg>',
    hand: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.5" fill="url(#dsOrb)" stroke="#0E5EA3" stroke-width=".7"/>' + GLOSS(16, 10, 9, 5.5) +
      '<path d="M16 6l3 4h-2v4h4v-2l4 3-4 3v-2h-4v4h2l-3 4-3-4h2v-4h-4v2l-4-3 4-3v2h4v-4h-2z" fill="#fff" stroke="#0E5EA3" stroke-width=".5"/></svg>',
    undo: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 6 L3 13 L12 20 V15.5 C18 15 23 17 26 24 C26 15 21 9.5 12 10 Z" fill="url(#dsGreen)" stroke="#1F6B1E" stroke-width=".8" stroke-linejoin="round"/><path d="M11 8.5 L5.5 13 M13 11.5 C18 11.5 22 13.5 24 18" stroke="#fff" stroke-width="1.1" fill="none" opacity=".75"/></svg>',
    redo: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="matrix(-1 0 0 1 32 0)"><path d="M12 6 L3 13 L12 20 V15.5 C18 15 23 17 26 24 C26 15 21 9.5 12 10 Z" fill="url(#dsGreen)" stroke="#1F6B1E" stroke-width=".8" stroke-linejoin="round"/><path d="M11 8.5 L5.5 13 M13 11.5 C18 11.5 22 13.5 24 18" stroke="#fff" stroke-width="1.1" fill="none" opacity=".75"/></g></svg>',
    zin: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M19.5 19.5 L28 28" stroke="#2D3A46" stroke-width="5" stroke-linecap="round"/><path d="M20.5 20.5 L27 27" stroke="#8C99A6" stroke-width="1.5" stroke-linecap="round"/><circle cx="13" cy="13" r="10" fill="url(#dsLens)" stroke="url(#dsSilver)" stroke-width="3"/>' + GLOSS(12, 9, 6, 3.5) + '<path d="M8.5 13h9M13 8.5v9" stroke="#0E5EA3" stroke-width="2.4" stroke-linecap="round"/></svg>',
    zout: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M19.5 19.5 L28 28" stroke="#2D3A46" stroke-width="5" stroke-linecap="round"/><path d="M20.5 20.5 L27 27" stroke="#8C99A6" stroke-width="1.5" stroke-linecap="round"/><circle cx="13" cy="13" r="10" fill="url(#dsLens)" stroke="url(#dsSilver)" stroke-width="3"/>' + GLOSS(12, 9, 6, 3.5) + '<path d="M8.5 13h9" stroke="#0E5EA3" stroke-width="2.4" stroke-linecap="round"/></svg>',
    home: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.5" fill="url(#dsOrb)" stroke="#0E5EA3" stroke-width=".7"/><path d="M8 11 C11 8 14 9 15 12 C16 15 12 16 13 19 C14 22 10 23 7.5 20 C5.5 17 5.5 14 8 11Z M18 6.5 C22 6 26 9 27 13 C24 13 22 12 20 13 C18 11 17 9 18 6.5Z M19 18 C22 17 25 18 26 20 C24 24 21 26 18 26 C17 23 17 20 19 18Z" fill="url(#dsGreen)" opacity=".95"/>' + GLOSS(16, 9.5, 9.5, 5.5) + '</svg>',
    exp: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="4" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".7"/>' + GLOSS(16, 9, 11, 5) +
      '<path d="M8 12V8h4M24 12V8h-4M8 20v4h4M24 20v4h-4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="square"/><path d="M16 10.5v8M12.5 15.5l3.5 3.5 3.5-3.5" stroke="#1F6B1E" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 10.5v8M12.5 15.5l3.5 3.5 3.5-3.5" stroke="#9BE36F" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    help: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.5" fill="url(#dsOrb)" stroke="#0E5EA3" stroke-width=".7"/>' + GLOSS(16, 10, 9, 5.5) + '<path d="M12.2 12.5 C12.2 9.8 14 8.3 16.2 8.3 C18.6 8.3 20.2 9.9 20.2 12 C20.2 15 16.6 15.2 16.6 18.5" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="16.6" cy="23" r="1.8" fill="#fff"/></svg>',
    stamp: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="7" r="5" fill="url(#dsOrb)" stroke="#0E5EA3" stroke-width=".7"/>' + GLOSS(16, 5, 3.2, 1.8) +
      '<rect x="14" y="11" width="4" height="7" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".5"/><rect x="6" y="18" width="20" height="6" rx="1.5" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".7"/><rect x="7.5" y="19" width="17" height="1.6" rx=".8" fill="#fff" opacity=".7"/>' +
      '<rect x="7" y="24" width="18" height="3" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".5"/><rect x="4" y="28.6" width="24" height="1.6" fill="var(--dscol,#E2621B)" opacity=".55"/></svg>',
    img: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="5" width="26" height="22" rx="2.5" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".7"/><rect x="6" y="8" width="20" height="16" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".5"/>' +
      '<circle cx="21" cy="12.5" r="2.4" fill="#FFE27A" stroke="#C99A1A" stroke-width=".5"/><path d="M6 24 L12.5 15 L17 20.5 L20 17.5 L26 24 Z" fill="url(#dsGreen)" stroke="#1F6B1E" stroke-width=".6" stroke-linejoin="round"/>' + GLOSS(16, 10, 9, 2.5) + '</svg>',
    marker: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(42 16 16)"><rect x="11.5" y="13" width="9" height="17" rx="2" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".6"/><rect x="12.6" y="14" width="2" height="14" rx="1" fill="#fff" opacity=".75"/>' +
      '<rect x="12.3" y="9.5" width="7.4" height="3.8" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".5"/><path d="M12.8 9.5 L13.6 3 L19.2 5.5 L19.2 9.5 Z" fill="var(--dscol,#FFF200)" stroke="rgba(0,0,0,.35)" stroke-width=".5"/></g>' +
      '<path d="M3 29 H17" stroke="var(--dscol,#FFF200)" stroke-width="4" opacity=".55"/></svg>',
    text: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="4" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".7"/>' + GLOSS(16, 9, 11, 5) +
      '<path d="M9 24 L16 7 L23 24 M11.6 18 H20.4" stroke="#0E5EA3" stroke-width="4" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M9 24 L16 7 L23 24 M11.6 18 H20.4" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    symbol: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 3 L18 17 H2 Z" fill="url(#dsGreen)" stroke="#1F6B1E" stroke-width=".8" stroke-linejoin="round"/><path d="M10 7v5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="14.4" r="1" fill="#fff"/>' +
      '<path d="M12 23 H23 V19 L30 25 L23 31 V27 H12 Z" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".8" stroke-linejoin="round"/><rect x="21" y="5" width="9" height="9" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".6"/></svg>',
    fill: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 9.5 C7 2.5 21 2.5 21 9.5" fill="none" stroke="#6B7987" stroke-width="1.4"/><g transform="rotate(-28 14 18)"><path d="M5 11 H23 L20.5 29 H7.5 Z" fill="url(#dsAqua)" stroke="#0E5EA3" stroke-width=".8" stroke-linejoin="round"/><path d="M8.2 14 L9.6 26.5" stroke="#fff" stroke-width="1.3" opacity=".7"/><ellipse cx="14" cy="11" rx="9" ry="2.8" fill="url(#dsSilver)" stroke="#6B7987" stroke-width=".6"/><ellipse cx="14" cy="11" rx="6.8" ry="1.6" fill="var(--dscol,#E2621B)"/></g>' +
      '<path d="M26 13.5 C28 17.5 30 20.5 30 23 A4 4 0 0 1 22 23 C22 20.5 24 17.5 26 13.5 Z" fill="var(--dscol,#E2621B)" stroke="rgba(0,0,0,.35)" stroke-width=".6"/><ellipse cx="24.6" cy="21.5" rx=".9" ry="1.6" fill="#fff" opacity=".6"/></svg>',
    close: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="url(#dsOrb)" stroke="#0E5EA3" stroke-width=".7"/>' + GLOSS(16, 11, 8, 4.5) + '<path d="M11.5 11.5l9 9M20.5 11.5l-9 9" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>'
  };

  // ---------- Register: Pinsel, Werkzeuge, später Stempel ----------
  // Pinsel-Schnittstelle: begin(E, p) bereitet den Strich vor, step(E, p) malt bis zum Punkt p, tick(E, p) optional (z. B. Spray beim Halten).
  // E.P(x0, y0, x1, y1, fn) malt in die Strichebene, E.R() ist der Zufall des Strichs (fest pro Strich, damit Vorschauen nicht flackern),
  // E.o sind die Einstellungen des Pinsels, E.rgb die Farbe. Ein neuer Pinsel ist nur ein neuer Eintrag hier.
  function shade(rgb, f) { return "rgb(" + rgb.map(function (v) { return clamp(Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)), 0, 255); }).join(",") + ")"; }
  function sub(E, p, spacing, fn) {   // Wegstück in gleich lange Schritte teilen
    var a = E.last, dx = p.x - a.x, dy = p.y - a.y, L = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(L / spacing));
    for (var i = 1; i <= n; i++) fn({ x: a.x + dx * i / n, y: a.y + dy * i / n, p: a.p + (p.p - a.p) * i / n }, L / n);
    E.last = p;
  }
  var BRUSHES = {
    round: { name: L2("Rundpinsel", "Round brush"), icon: "brush", note: "roundNote", settings: ["size", "opacity", "smooth"], def: { size: 12, opacity: 100, smooth: 35 },
      begin: function (E, p) { E.last = p; this.line(E, p, p); },
      step: function (E, p) { this.line(E, E.last, p); E.last = p; },
      line: function (E, a, b) {
        var w = Math.max(0.5, E.o.size * (E.pen ? 0.3 + 0.7 * b.p : 1)), r = w / 2 + 2, col = E.col;
        E.P(Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, function (x) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); });
      } },
    // Langhaariger Pinsel: viele feine Haare, jedes folgt der Spitze leicht verzögert (träge), mit eigener Farbnuance und Farbmenge.
    // Die Farbe geht im Strich langsam aus, trockene Haare setzen aus: so entstehen Streifen und Schlieren.
    hair: { name: L2("Haarpinsel", "Hair brush"), icon: "hair", note: "hairNote", settings: ["size", "opacity", "smooth", "pressure"], def: { size: 34, opacity: 100, smooth: 35, pressure: 50 },
      begin: function (E, p) {
        var o = E.o, n = clamp(Math.round(o.size * 0.8), 10, 70), R = E.R; E.h = [];
        for (var i = 0; i < n; i++) { var r = Math.sqrt(R()) * 0.5, a = R() * Math.PI * 2, sh = (R() - 0.5) * 0.32; E.h.push({ ox: Math.cos(a) * r, oy: Math.sin(a) * r, w: 0.035 + 0.065 * R(), al: 0.35 + 0.5 * R(), c: shade(E.rgb, sh), k: 0.22 + 0.45 * R(), load: 0.8 + 0.2 * R(), dry: 0.6 + 0.8 * R(), x: null, y: null }); }
        E.last = p; this.at(E, p, 0);
      },
      step: function (E, p) { var self = this; sub(E, p, Math.max(1, E.o.size * 0.1), function (q, d) { self.at(E, q, d); }); },
      at: function (E, q, d) {
        var o = E.o, pr = o.pressure / 100, splay = o.size * (0.5 + 0.75 * pr) * (E.pen ? 0.4 + 0.6 * q.p : 1), wm = o.size * (0.6 + 0.9 * pr), segs = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, R = E.R;
        E.h.forEach(function (h) {
          var tx = q.x + h.ox * splay, ty = q.y + h.oy * splay;
          if (h.x === null) { h.x = tx; h.y = ty; }
          var nx = h.x + (tx - h.x) * h.k, ny = h.y + (ty - h.y) * h.k;
          h.load = Math.max(0.18, h.load - d / (o.size * 55) * h.dry * (1 - 0.4 * pr));
          if (R() > 0.08 + (1 - h.load) * 0.5 || d === 0) segs.push([h.x, h.y, nx, ny, Math.max(0.4, h.w * wm), h.al * (0.35 + 0.65 * h.load), h.c]);
          x0 = Math.min(x0, h.x, nx); y0 = Math.min(y0, h.y, ny); x1 = Math.max(x1, h.x, nx); y1 = Math.max(y1, h.y, ny);
          h.x = nx; h.y = ny;
        });
        if (!segs.length) return;
        var m = o.size * 0.2 + 2;
        E.P(x0 - m, y0 - m, x1 + m, y1 + m, function (x) {
          x.lineCap = "round";
          segs.forEach(function (sg) { x.globalAlpha = sg[5]; x.strokeStyle = sg[6]; x.lineWidth = sg[4]; x.beginPath(); x.moveTo(sg[0], sg[1]); x.lineTo(sg[2] === sg[0] && sg[3] === sg[1] ? sg[2] + 0.01 : sg[2], sg[3]); x.stroke(); });
          x.globalAlpha = 1;
        });
      } },
    // Flacher Borstenpinsel: Borsten sitzen auf einer Kante, die nur langsam der Bewegung nachdreht. Direkt (ohne Verzögerung) und rauer.
    bristle: { name: L2("Borstenpinsel", "Bristle brush"), icon: "bristle", note: "bristleNote", settings: ["size", "opacity", "smooth", "pressure"], def: { size: 40, opacity: 100, smooth: 20, pressure: 55 },
      begin: function (E, p) {
        var o = E.o, n = clamp(Math.round(o.size * 0.45), 6, 36), R = E.R; E.bb = [];
        for (var i = 0; i < n; i++) E.bb.push({ u: (i + 0.5) / n - 0.5 + (R() - 0.5) * 0.6 / n, v: (R() - 0.5) * 0.12, w: 0.07 + 0.07 * R(), al: 0.6 + 0.35 * R(), c: shade(E.rgb, (R() - 0.5) * 0.18), x: null, y: null });
        E.phi = Math.PI / 4 + (R() - 0.5) * 0.3; E.last = p; this.at(E, p, null);
      },
      step: function (E, p) { var self = this, prev = E.last; sub(E, p, Math.max(1, E.o.size * 0.08), function (q) { self.at(E, q, prev); prev = q; }); },
      at: function (E, q, prev) {
        var o = E.o, pr = o.pressure / 100, R = E.R;
        if (prev) {   // Kante dreht langsam quer zur Bewegungsrichtung
          var dx = q.x - prev.x, dy = q.y - prev.y;
          if (dx * dx + dy * dy > 1e-6) { var tgt = Math.atan2(dy, dx) + Math.PI / 2, df = tgt - E.phi; df = ((df + Math.PI / 2) % Math.PI + Math.PI) % Math.PI - Math.PI / 2; E.phi += df * 0.045; }
        }
        var L = o.size * (0.7 + 0.6 * pr) * (E.pen ? 0.4 + 0.6 * q.p : 1), cx = Math.cos(E.phi), sy = Math.sin(E.phi), wm = o.size * (0.6 + 0.8 * pr), segs = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        E.bb.forEach(function (b) {
          var nx = q.x + cx * b.u * L - sy * b.v * L, ny = q.y + sy * b.u * L + cx * b.v * L;
          if (b.x === null) { b.x = nx; b.y = ny; }
          if (R() > 0.06 * (1 - pr) + 0.01) segs.push([b.x, b.y, nx, ny, Math.max(0.5, b.w * wm * (0.85 + 0.3 * R())), b.al, b.c]);
          x0 = Math.min(x0, b.x, nx); y0 = Math.min(y0, b.y, ny); x1 = Math.max(x1, b.x, nx); y1 = Math.max(y1, b.y, ny);
          b.x = nx; b.y = ny;
        });
        if (!segs.length) return;
        var m = o.size * 0.15 + 2;
        E.P(x0 - m, y0 - m, x1 + m, y1 + m, function (x) {
          x.lineCap = "round";
          segs.forEach(function (sg) { x.globalAlpha = sg[5]; x.strokeStyle = sg[6]; x.lineWidth = sg[4]; x.beginPath(); x.moveTo(sg[0], sg[1]); x.lineTo(sg[2] === sg[0] && sg[3] === sg[1] ? sg[2] + 0.01 : sg[2], sg[3]); x.stroke(); });
          x.globalAlpha = 1;
        });
      } },
    // Spraydose: einzelne Pixel, weiter sprühend solange gehalten. Streuung: 0 = gebündelt in der Mitte, 100 = gleichmäßig im Kreis.
    // Wind: jeder Tropfen wird abhängig von seiner Größe verweht. Feine Tropfen fliegen weit, schwere fallen nah an der Düse.
    // Je weiter ein Tropfen fliegt, desto mehr weicht er seitlich ab, so entsteht eine Sprühfahne, die nach hinten dünner und breiter wird.
    // Turbulenz: Böen ändern Stärke und Richtung weich über die Zeit, dazu kleine Abweichungen pro Tropfen.
    spray: { name: L2("Spraydose", "Spray can"), icon: "spray", note: "sprayNote", settings: ["size", "opacity", "smooth", "spread", "flow", "wind", "windDir", "turb"], def: { size: 80, opacity: 100, smooth: 10, spread: 60, flow: 50, wind: 0, windDir: 0, turb: 30 },
      begin: function (E, p) { var R = E.R; E.t = 0; E.ph = [R() * 6.28, R() * 6.28, R() * 6.28, R() * 6.28]; E.last = p; this.at(E, p, 1); },
      step: function (E, p) { var self = this; sub(E, p, Math.max(1, E.o.size * 0.25), function (q) { self.at(E, q, 0.6); }); },
      tick: function (E, p) { this.at(E, p, 0.4); },
      at: function (E, q, amt) {
        var o = E.o, r = o.size / 2, n = Math.round(o.flow / 100 * r * 1.3 * amt) + 1, ex = 2.2 - 1.7 * o.spread / 100, R = E.R, pts = [];
        var W = o.wind / 100, T = (o.turb || 0) / 100, ph = E.ph || [0, 0, 0, 0];
        E.t = (E.t || 0) + 0.06 * (0.5 + amt);
        // Böe: weiches Rauschen aus überlagerten Schwingungen (fest pro Strich, damit Vorschauen nicht flackern)
        var gA = Math.sin(E.t * 1.3 + ph[0]) * 0.6 + Math.sin(E.t * 3.1 + ph[1]) * 0.3 + Math.sin(E.t * 7.3 + ph[2]) * 0.1;
        var gS = Math.sin(E.t * 1.7 + ph[3]) * 0.6 + Math.sin(E.t * 4.3 + ph[0]) * 0.4;
        var dir = (o.windDir || 0) * Math.PI / 180 + gA * T * 0.75, str = W * (1 + gS * T * 0.7), reach = o.size * 2.8 * Math.max(0, str);
        var x0 = q.x - r, y0 = q.y - r, x1 = q.x + r, y1 = q.y + r;
        for (var i = 0; i < n; i++) {
          var d = r * Math.pow(R(), ex), a = R() * Math.PI * 2, px = q.x + Math.cos(a) * d, py = q.y + Math.sin(a) * d;
          if (reach > 0) {
            var fine = Math.min(1.7, -Math.log(1 - R() * 0.99) * 0.42), drift = reach * fine, da = dir + (R() - 0.5) * T * 0.35;
            var side = (R() + R() + R() - 1.5) * drift * (0.2 + 0.2 * T);
            px += Math.cos(da) * drift - Math.sin(da) * side; py += Math.sin(da) * drift + Math.cos(da) * side;
          }
          px = Math.floor(px); py = Math.floor(py); pts.push(px, py);
          if (px < x0) x0 = px; if (py < y0) y0 = py; if (px > x1) x1 = px; if (py > y1) y1 = py;
        }
        var col = E.col;
        E.P(x0 - 2, y0 - 2, x1 + 2, y1 + 2, function (x) { x.fillStyle = col; for (var k = 0; k < pts.length; k += 2) x.fillRect(pts[k], pts[k + 1], 1, 1); });
      } }
  };
  // Konvexe Hülle (für die Textmarker-Spitze, die als flaches Rechteck über den Weg gezogen wird)
  function hull(P) {
    P.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var cr = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [];
    for (var i = 0; i < P.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], P[i]) <= 0) lo.pop(); lo.push(P[i]); }
    for (var j = P.length - 1; j >= 0; j--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], P[j]) <= 0) up.pop(); up.push(P[j]); }
    up.pop(); lo.pop(); return lo.concat(up);
  }
  // Textmarker (seit v0.31): flache Spitze (senkrecht stehend), durchscheinend, Überlagerung wie echte Farbe (multiply).
  // Die Strichebene ist deckend, die Deckkraft kommt erst beim Übertragen: im selben Strich wird es daher nicht dunkler.
  BRUSHES.marker = { name: L2("Textmarker", "Highlighter"), icon: "marker", note: "markerNote", settings: ["size", "opacity", "smooth"], def: { size: 26, opacity: 55, smooth: 30 }, comp: "multiply", neon: true,
    begin: function (E, p) { E.last = p; this.seg(E, p, p); },
    step: function (E, p) { this.seg(E, E.last, p); E.last = p; },
    seg: function (E, a, b) {
      var hh = E.o.size / 2, hw = Math.max(0.75, E.o.size * 0.16), P = [], col = E.col;
      [a, b].forEach(function (q) { P.push([q.x - hw, q.y - hh], [q.x + hw, q.y - hh], [q.x + hw, q.y + hh], [q.x - hw, q.y + hh]); });
      var H = hull(P);
      E.P(Math.min(a.x, b.x) - hw - 2, Math.min(a.y, b.y) - hh - 2, Math.max(a.x, b.x) + hw + 2, Math.max(a.y, b.y) + hh + 2, function (x) {
        x.fillStyle = col; x.beginPath(); x.moveTo(H[0][0], H[0][1]); for (var i = 1; i < H.length; i++) x.lineTo(H[i][0], H[i][1]); x.closePath(); x.fill();
      });
    } };
  var NEON = ["#FFF200", "#D4FF00", "#39FF14", "#00F5FF", "#4D9DFF", "#B967FF", "#FF3EA5", "#FF9F1C"];
  var STAMPS = {};   // Platz für Stempel: { id: { name, icon, place(E, p) } }
  var RANGES = { wind: [0, 100, " %"], windDir: [0, 359, "°"], turb: [0, 100, " %"], size: [1, 400, "px"], opacity: [1, 100, " %"], smooth: [0, 100, " %"], pressure: [0, 100, " %"], spread: [0, 100, " %"], flow: [1, 100, " %"], scale: [10, 400, " %"], rot: [0, 359, "°"], gap: [10, 300, " %"], tol: [0, 100, " %"], grow: [0, 6, "px"],
    fs: [6, 600, "px"], osize: [8, 3000, "px"], orot: [0, 359, "°"], oop: [5, 100, " %"], lw: [1, 120, "px"] };
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; }; }

  // ---------- Dokument: Kacheln (bleiben erhalten, solange die Seite offen ist) ----------
  var DOC = new Map(), MIPS = new Map(), STROKE = new Map(), MIP = 50;
  var S = { tool: "brush", brush: "round", lineTool: "ruler", stamps: [], stampSel: -1, st: { scale: 100, opacity: 100, rot: 0, gap: 100 }, bs: {}, h: 212, s: 0.87, v: 0.82, r: 28, g: 110, b: 210, recent: [], view: null, last: null };
  Object.keys(BRUSHES).forEach(function (k) { S.bs[k] = Object.assign({}, BRUSHES[k].def); });
  function cur() { return S.bs[S.brush]; }
  function hsv2rgb(h, s2, v) { var c = v * s2, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r = 0, g = 0, b = 0; if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; } return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]; }
  function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0; if (d) { if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); } return [(h + 360) % 360, mx ? d / mx : 0, mx]; }
  function setHSV(h, s2, v) { S.h = h; S.s = s2; S.v = v; var c = hsv2rgb(h, s2, v); S.r = c[0]; S.g = c[1]; S.b = c[2]; }
  function setHex(hx) { var r = parseInt(hx.substr(1, 2), 16), g = parseInt(hx.substr(3, 2), 16), b = parseInt(hx.substr(5, 2), 16), q = rgb2hsv(r, g, b); S.h = q[0]; S.s = q[1]; S.v = q[2]; S.r = r; S.g = g; S.b = b; }
  var V = null, UNDO = [], REDO = [];
  // ---------- Objekte (seit v0.31): Text und Symbole über dem Gemalten, jederzeit verschiebbar ----------
  // { id, k: "text"|"sym", x, y (Mitte, Welt), rot (Grad), op (%), col "#RRGGBB" | text: t, fs, font, bold | sym: sh, w, h, fill, lw }
  var OBJ = [], SEL = null, OID = 1;
  var FONTS = { sans: 'system-ui,"Segoe UI",Roboto,Arial,sans-serif', serif: 'Georgia,"Times New Roman",serif', mono: 'ui-monospace,Consolas,"Courier New",monospace', hand: '"Segoe Print","Bradley Hand","Comic Sans MS",cursive' };
  // Schriften (seit v0.4): 87 freie Google-Fonts, je Kategorie in einer Datei drawspace-fonts/<kategorie>.bin (Kopf: 4 Byte Länge + JSON [id, Gewicht, Start, Länge], danach die WOFF-Dateien).
  // Eine Kategorie wird erst geladen, wenn sie in der Liste sichtbar wird oder ein Text sie braucht. Reihenfolge: von normal bis sehr grafisch.
  var FCATS = [["sys", L2("System", "System")], ["sans", L2("Klar", "Clean")], ["serif", L2("Serif", "Serif")], ["mono", L2("Schreibmaschine", "Monospace")], ["hand", L2("Handschrift", "Handwriting")],
    ["script", L2("Schreibschrift", "Script")], ["display", L2("Plakativ", "Headline")], ["retro", L2("Retro und Pixel", "Retro and pixel")], ["grafik", L2("Grafisch", "Graphic")], ["plakat", L2("Effekt", "Effect")], ["wild", L2("Sehr grafisch", "Very graphic")]];
  var FLIST = [["roboto","Roboto","sans",1],["opensans","Open Sans","sans",1],["lato","Lato","sans",1],["nunito","Nunito","sans",1],["worksans","Work Sans","sans",1],["montserrat","Montserrat","sans",1],["raleway","Raleway","sans",1],["spacegrotesk","Space Grotesk","sans",1],["oswald","Oswald","sans",1],["lora","Lora","serif",1],["merriweather","Merriweather","serif",1],["librebaskerville","Libre Baskerville","serif",1],["cormorant","Cormorant Garamond","serif",1],["playfair","Playfair Display","serif",1],["dmserif","DM Serif Display","serif"],["abril","Abril Fatface","serif"],["jetbrains","JetBrains Mono","mono",1],["spacemono","Space Mono","mono",1],["courierprime","Courier Prime","mono",1],["caveat","Caveat","hand",1],["patrickhand","Patrick Hand","hand"],["kalam","Kalam","hand",1],["indieflower","Indie Flower","hand"],["shadows","Shadows Into Light","hand"],["gloria","Gloria Hallelujah","hand"],["permmarker","Permanent Marker","hand"],["rocksalt","Rock Salt","hand"],["dancing","Dancing Script","script",1],["satisfy","Satisfy","script"],["pacifico","Pacifico","script"],["lobster","Lobster","script"],["kaushan","Kaushan Script","script"],["yellowtail","Yellowtail","script"],["greatvibes","Great Vibes","script"],["sacramento","Sacramento","script"],["bebas","Bebas Neue","display"],["anton","Anton","display"],["archivoblack","Archivo Black","display"],["bowlby","Bowlby One","display"],["righteous","Righteous","display"],["bangers","Bangers","display"],["shrikhand","Shrikhand","display"],["ultra","Ultra","display"],["notable","Notable","display"],["rubikmono","Rubik Mono One","display"],["bungee","Bungee","display"],["orbitron","Orbitron","retro",1],["audiowide","Audiowide","retro"],["racingsans","Racing Sans One","retro"],["blackops","Black Ops One","retro"],["wallpoet","Wallpoet","retro"],["vt323","VT323","retro"],["silkscreen","Silkscreen","retro"],["pressstart","Press Start 2P","retro"],["unifraktur","UnifrakturMaguntia","grafik"],["pirata","Pirata One","grafik"],["metalmania","Metal Mania","grafik"],["sedgwick","Sedgwick Ave Display","grafik"],["lacquer","Lacquer","grafik"],["frederick","Fredericka the Great","grafik"],["londrina","Londrina Outline","grafik"],["kumar","Kumar One Outline","grafik"],["bungeeinline","Bungee Inline","plakat"],["bungeehair","Bungee Hairline","plakat"],["bungeeshade","Bungee Shade","plakat"],["rampart","Rampart One","plakat"],["trainone","Train One","plakat"],["vastshadow","Vast Shadow","plakat"],["ewert","Ewert","plakat"],["fascinate","Fascinate","plakat"],["plaster","Plaster","plakat"],["frijole","Frijole","plakat"],["fasterone","Faster One","plakat"],["monoton","Monoton","plakat"],["codystar","Codystar","plakat"],["monofett","Monofett","plakat"],["creepster","Creepster","wild"],["nosifer","Nosifer","wild"],["rubikdirt","Rubik Dirt","wild"],["rubikspray","Rubik Spray Paint","wild"],["rubikwet","Rubik Wet Paint","wild"],["rubikpuddles","Rubik Puddles","wild"],["rubikglitch","Rubik Glitch","wild"],["rubikbeastly","Rubik Beastly","wild"],["rubikmicrobe","Rubik Microbe","wild"],["rubikmaze","Rubik Maze","wild"],["zentokyo","Zen Tokyo Zoo","wild"]];
  var FCAT = {}, FNAME = { sans: L2("Klar (System)", "Sans (system)"), serif: L2("Serif (System)", "Serif (system)"), mono: L2("Mono (System)", "Mono (system)"), hand: L2("Hand (System)", "Hand (system)") }, FLOAD = {};
  FLIST.forEach(function (f) { FCAT[f[0]] = f[2]; FNAME[f[0]] = f[1]; FONTS[f[0]] = '"DS-' + f[0] + '",' + (f[2] === "serif" ? FONTS.serif : f[2] === "mono" ? FONTS.mono : f[2] === "hand" || f[2] === "script" ? FONTS.hand : FONTS.sans); });
  function fontName(id) { var n = FNAME[id]; return n ? (n.de ? n[lang] : n) : id; }
  function loadFontCat(c) {
    if (FLOAD[c] || !window.FontFace || !window.fetch) return FLOAD[c];
    FLOAD[c] = fetch("drawspace-fonts/" + c + ".bin?v=" + VERSION).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(function (buf) {
      var n = new DataView(buf).getUint32(0, true), idx = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
      return Promise.all(idx.map(function (e) { var ff = new FontFace("DS-" + e[0], buf.slice(base + e[2], base + e[2] + e[3]), { weight: String(e[1]) }); return ff.load().then(function (f) { document.fonts.add(f); }, function () {}); }));
    }).then(function () { if (V) { if (V.edit) placeEditor(); V.miniDirty = true; need(); } }, function () { FLOAD[c] = null; });
    return FLOAD[c];
  }
  function needFont(id) { var c = FCAT[id]; if (c && !FLOAD[c]) loadFontCat(c); }
  var SHAPES = { excl: 0.34, tri: 1.15, rect: 1, circle: 1, arrow: 2.4 };   // Seitenverhältnis w/h beim Setzen
  S.tx = { font: "sans", bold: true, fs: 48, rot: 0, op: 100 };
  S.sy = { sh: "arrow", size: 160, rot: 0, op: 100, fill: 1, lw: 10 };
  S.fl = { tol: 20, grow: 1, opacity: 100 }; S.stLasso = false;
  var MC = null;
  function objFont(o) { needFont(o.font); return (o.bold ? "700 " : "400 ") + o.fs + "px " + (FONTS[o.font] || FONTS.sans); }
  function objDims(o) {
    if (o.k === "sym") return { w: o.w, h: o.h };
    if (!MC) MC = canvas(4, 4).getContext("2d");
    MC.font = objFont(o); var L = o.t.split("\n"), w = 0;
    L.forEach(function (l) { w = Math.max(w, MC.measureText(l).width); });
    return { w: Math.max(w, o.fs * 0.35), h: L.length * o.fs * 1.2, L: L };
  }
  function objById(id) { for (var i = 0; i < OBJ.length; i++) if (OBJ[i].id === id) return OBJ[i]; return null; }
  function selObj() { return SEL == null ? null : objById(SEL); }
  function toLocal(o, p) { var a = -o.rot * Math.PI / 180, dx = p.x - o.x, dy = p.y - o.y; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }; }
  function toWorld(o, lx, ly) { var a = o.rot * Math.PI / 180; return { x: o.x + lx * Math.cos(a) - ly * Math.sin(a), y: o.y + lx * Math.sin(a) + ly * Math.cos(a) }; }
  function objPath(x, o) {   // Umriss des Symbols in lokalen Koordinaten (Mitte 0,0)
    var w = o.w, h = o.h, a = w / 2, b = h / 2;
    x.beginPath();
    if (o.sh === "rect") x.rect(-a, -b, w, h);
    else if (o.sh === "circle") x.ellipse(0, 0, a, b, 0, 0, Math.PI * 2);
    else if (o.sh === "tri") { x.moveTo(0, -b); x.lineTo(a, b); x.lineTo(-a, b); x.closePath(); }
    else if (o.sh === "arrow") { var hl = Math.min(w * 0.45, h * 0.95), st = h * 0.19; x.moveTo(-a, -st); x.lineTo(a - hl, -st); x.lineTo(a - hl, -b); x.lineTo(a, 0); x.lineTo(a - hl, b); x.lineTo(a - hl, st); x.lineTo(-a, st); x.closePath(); }
    else if (o.sh === "excl") { var r = Math.min(w * 0.42, h * 0.12), bt = w * 0.42, bb = w * 0.27, by = b - 2.6 * r; x.moveTo(-bt, -b); x.lineTo(bt, -b); x.lineTo(bb, by); x.lineTo(-bb, by); x.closePath(); x.moveTo(r, b - r); x.arc(0, b - r, r, 0, Math.PI * 2); }
  }
  function drawObj(x, o) {
    x.save(); x.translate(o.x, o.y); x.rotate(o.rot * Math.PI / 180); x.globalAlpha = o.op / 100;
    if (o.k === "text") {
      var d = objDims(o), lh = o.fs * 1.2; x.font = objFont(o); x.fillStyle = o.col; x.textBaseline = "middle"; x.textAlign = "left";
      d.L.forEach(function (l, i) { x.fillText(l, -d.w / 2, -d.h / 2 + (i + 0.5) * lh); });
    } else {
      objPath(x, o);
      if (o.fill || o.sh === "excl") { x.fillStyle = o.col; x.fill(); }
      if (!o.fill) { x.strokeStyle = o.col; x.lineWidth = o.lw; x.lineJoin = "round"; x.stroke(); }
    }
    x.restore();
  }
  function drawObjs(x) { OBJ.forEach(function (o) { if (!(V && V.edit && V.edit.id === o.id)) drawObj(x, o); }); }
  function objBox(o) {   // achsparalleles Rechteck in Welt (für Export, Minikarte, Sichtprüfung)
    var d = objDims(o), m = o.k === "sym" && !o.fill ? o.lw : 0, a = o.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    var ex = (c * d.w + sn * d.h) / 2 + m, ey = (sn * d.w + c * d.h) / 2 + m;
    return { x0: o.x - ex, y0: o.y - ey, x1: o.x + ex, y1: o.y + ey };
  }
  function hitObj(p) {
    for (var i = OBJ.length - 1; i >= 0; i--) { var o = OBJ[i], d = objDims(o), l = toLocal(o, p), pad = 6 / V.z + (o.k === "sym" && !o.fill ? o.lw / 2 : 0); if (Math.abs(l.x) <= d.w / 2 + pad && Math.abs(l.y) <= d.h / 2 + pad) return o; }
    return null;
  }
  function objHandles(o) {   // Griffe in Bildschirm-Koordinaten
    var d = objDims(o), pd = 4 / V.z, w2 = d.w / 2 + pd, h2 = d.h / 2 + pd, f = function (lx, ly) { var q = toWorld(o, lx, ly); return w2s(q.x, q.y); };
    var H = [{ id: "rot", p: f(0, -h2 - 26 / V.z) }, { id: "c", p: f(w2, h2) }];
    if (o.k === "sym") H.push({ id: "r", p: f(w2, 0) }, { id: "b", p: f(0, h2) });
    return { H: H, box: [f(-w2, -h2), f(w2, -h2), f(w2, h2), f(-w2, h2)], top: f(0, -h2) };
  }
  function snapObjs() { return JSON.stringify(OBJ); }
  // Änderung über das Panel: ein Rückgängig-Schritt je Eigenschaft, schnelle Folgeänderungen (Regler ziehen) werden zusammengefasst
  function objChange(o, key, fn) {
    var g = V.objG, now = Date.now();
    if (!g || g.key !== key || g.id !== o.id || now - g.t > 900) pushUndo([{ objs: snapObjs() }]);
    V.objG = { key: key, id: o.id, t: now }; fn(o); V.miniDirty = true; need();
  }
  function color() { return "rgb(" + S.r + "," + S.g + "," + S.b + ")"; }
  function hexCol() { return "#" + [S.r, S.g, S.b].map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("").toUpperCase(); }
  function tileGet(map, k, create) { var c = map.get(k); if (!c && create) { c = canvas(T, T); map.set(k, c); } return c; }
  // Malt in alle Kacheln, die das Welt-Rechteck berühren. fn bekommt einen Kontext in Weltkoordinaten.
  function paintRect(map, x0, y0, x1, y1, fn) {
    var tx0 = Math.max(0, Math.floor(x0 / T)), tx1 = Math.min(NT - 1, Math.floor(x1 / T)), ty0 = Math.max(0, Math.floor(y0 / T)), ty1 = Math.min(NT - 1, Math.floor(y1 / T));
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
      var c = tileGet(map, ty * NT + tx, true), x = c.getContext("2d");
      x.save(); x.translate(-tx * T, -ty * T); fn(x); x.restore();
    }
  }
  function updateMip(k) {
    var c = DOC.get(k);
    if (!c) { MIPS.delete(k); return; }
    var m = MIPS.get(k) || canvas(MIP, MIP), x = m.getContext("2d");
    x.clearRect(0, 0, MIP, MIP); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, MIP, MIP); MIPS.set(k, m);
  }
  function copyTile(c) { if (!c) return null; var d = canvas(T, T); d.getContext("2d").drawImage(c, 0, 0); return d; }
  function commitStroke() {
    if (!STROKE.size) return;
    var entries = [];
    STROKE.forEach(function (sc, k) {
      var d = DOC.get(k); entries.push({ k: k, before: copyTile(d) });
      if (!d) { d = canvas(T, T); DOC.set(k, d); }
      var x = d.getContext("2d"); x.globalAlpha = V.strokeOp == null ? 1 : V.strokeOp; x.globalCompositeOperation = V.strokeComp || "source-over"; x.drawImage(sc, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
      updateMip(k);
    });
    STROKE.clear(); pushUndo(entries); V.miniDirty = true;
  }
  function undoCount() { return UNDO.reduce(function (s, e) { return s + e.length; }, 0); }
  function pushUndo(entries) { UNDO.push(entries); REDO = []; while (UNDO.length > 1 && (UNDO.length > 40 || undoCount() > 300)) UNDO.shift(); updateBtns(); }
  function swap(from, to) {
    var e = from.pop(); if (!e) return;
    to.push(e.map(function (it) {
      if (it.objs != null) { var now = snapObjs(); OBJ = JSON.parse(it.objs); return { objs: now }; }
      var cur = DOC.get(it.k); var b = it.before; if (b) DOC.set(it.k, b); else DOC.delete(it.k); updateMip(it.k); return { k: it.k, before: cur || null };
    }));
    if (SEL != null && !selObj()) SEL = null;
    V.objG = null; V.miniDirty = true; need(); updateBtns(); if (S.tool === "text" || S.tool === "symbol") updatePanel();
  }
  function undo() { if (V.down) return; endEdit(); swap(UNDO, REDO); }
  function redo() { if (V.down) return; endEdit(); swap(REDO, UNDO); }

  // ---------- Ansicht ----------
  function w2s(x, y) { return { x: (x - V.vx) * V.z, y: (y - V.vy) * V.z }; }
  function s2w(x, y) { return { x: V.vx + x / V.z, y: V.vy + y / V.z }; }
  function center(wx, wy, z) { if (z) V.z = clamp(z, ZMIN, ZMAX); V.vx = wx - V.w / 2 / V.z; V.vy = wy - V.h / 2 / V.z; clampView(); }
  function clampView() {   // Rand: höchstens eine halbe Bildschirmbreite über die Fläche hinaus
    var mx = V.w / 2 / V.z, my = V.h / 2 / V.z;
    V.vx = clamp(V.vx, -mx, WORLD - mx); V.vy = clamp(V.vy, -my, WORLD - my);
  }
  function zoomAt(sx, sy, f) {
    var p = s2w(sx, sy), nz = clamp(V.z * f, ZMIN, ZMAX);
    V.z = nz; V.vx = p.x - sx / nz; V.vy = p.y - sy / nz; clampView(); need(); updateZoom();
  }
  function need() { if (V) V.need = true; }

  function render() {
    var x = V.ctx, W = V.w, H = V.h, z = V.z;
    x.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    x.fillStyle = "#BFCCD8"; x.fillRect(0, 0, W, H);
    var a = w2s(0, 0), b = w2s(WORLD, WORLD), ax = Math.max(0, a.x), ay = Math.max(0, a.y), bx = Math.min(W, b.x), by = Math.min(H, b.y);
    if (bx > ax && by > ay) { x.fillStyle = "#fff"; x.fillRect(ax, ay, bx - ax, by - ay); }
    var tx0 = Math.max(0, Math.floor(V.vx / T)), ty0 = Math.max(0, Math.floor(V.vy / T)), tx1 = Math.min(NT - 1, Math.floor((V.vx + W / z) / T)), ty1 = Math.min(NT - 1, Math.floor((V.vy + H / z) / T));
    var mip = T * z < 110;
    x.imageSmoothingEnabled = z < 2; x.imageSmoothingQuality = "high";
    function draw(map, k) {
      var c = map.get(k); if (!c) return;
      var tx = k % NT, ty = (k - tx) / NT, sx = Math.floor((tx * T - V.vx) * z), sy = Math.floor((ty * T - V.vy) * z), ex = Math.floor(((tx + 1) * T - V.vx) * z), ey = Math.floor(((ty + 1) * T - V.vy) * z);
      x.drawImage(c, sx, sy, ex - sx, ey - sy);
    }
    function each(map, fn) {
      var cells = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
      if (tx1 < tx0 || ty1 < ty0) return;
      if (cells <= map.size) { for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) if (map.has(ty * NT + tx)) fn(ty * NT + tx); }
      else map.forEach(function (_, k) { var tx = k % NT, ty = (k - tx) / NT; if (tx >= tx0 && tx <= tx1 && ty >= ty0 && ty <= ty1) fn(k); });
    }
    each(DOC, function (k) { draw(mip ? MIPS : DOC, k); });
    if (STROKE.size) { x.globalAlpha = V.strokeOp == null ? 1 : V.strokeOp; x.globalCompositeOperation = V.strokeComp || "source-over"; each(STROKE, function (k) { draw(STROKE, k); }); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }
    x.imageSmoothingEnabled = true;
    // Text und Symbole (über dem Gemalten)
    if (OBJ.length) {
      x.save(); x.setTransform(V.dpr * z, 0, 0, V.dpr * z, -V.vx * z * V.dpr, -V.vy * z * V.dpr);
      var vx1 = V.vx + W / z, vy1 = V.vy + H / z;
      OBJ.forEach(function (o) { if (V.edit && V.edit.id === o.id) return; var bb = objBox(o); if (bb.x1 < V.vx || bb.y1 < V.vy || bb.x0 > vx1 || bb.y0 > vy1) return; drawObj(x, o); });
      x.restore(); x.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    }
    var objTool = S.tool === "text" || S.tool === "symbol", so = objTool ? selObj() : null;
    if (so) {   // Auswahlrahmen mit Griffen
      var oh = objHandles(so), bx = oh.box;
      x.lineWidth = 1; x.setLineDash([5, 4]); x.strokeStyle = "rgba(14,94,163,.9)"; x.beginPath(); x.moveTo(bx[0].x, bx[0].y); for (var bi = 1; bi < 4; bi++) x.lineTo(bx[bi].x, bx[bi].y); x.closePath(); x.stroke(); x.setLineDash([]);
      if (!V.edit) {
        var rh = oh.H[0].p; x.strokeStyle = "rgba(14,94,163,.9)"; x.beginPath(); x.moveTo(oh.top.x, oh.top.y); x.lineTo(rh.x, rh.y); x.stroke();
        oh.H.forEach(function (h) { x.fillStyle = "#fff"; x.strokeStyle = h.id === "rot" ? "#2B8A27" : "#1373C4"; x.lineWidth = 2; x.beginPath(); if (h.id === "rot") x.arc(h.p.x, h.p.y, 6, 0, Math.PI * 2); else x.rect(h.p.x - 5, h.p.y - 5, 10, 10); x.fill(); x.stroke(); });
      }
    }
    if (S.tool === "symbol" && V.hover && !V.down && !V.crop && !V.panning && !V.space && !hitObj(V.hover) && !(so && handleAt(w2s(V.hover.x, V.hover.y)))) {   // Vorschau des Symbols am Zeiger
      var gh = newSym(V.hover); x.save(); x.setTransform(V.dpr * z, 0, 0, V.dpr * z, -V.vx * z * V.dpr, -V.vy * z * V.dpr); gh.op = Math.min(gh.op, 100) * 0.45; drawObj(x, gh); x.restore(); x.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    }
    if (V.edit) placeEditor();
    // Lineal-Anzeige
    if (V.rul) {
      var r = V.rul, s1 = w2s(r.a.x, r.a.y), s2 = w2s(r.b.x, r.b.y), len = Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y), ang = Math.round((Math.atan2(-(r.b.y - r.a.y), r.b.x - r.a.x) * 180 / Math.PI + 360) % 360);
      x.setLineDash([6, 5]); x.strokeStyle = "rgba(14,94,163,.8)"; x.lineWidth = 1; x.beginPath(); x.moveTo(s1.x, s1.y); x.lineTo(s2.x, s2.y); x.stroke(); x.setLineDash([]);
      label(x, num(len) + " px · " + ang + "°", s2.x + 14, s2.y + 18);
    }
    if (V.curve) {   // Kurve: Sehne, feste Enden, Griffpunkt
      var cq = V.curve, ca = w2s(cq.a.x, cq.a.y), cb = w2s(cq.b.x, cq.b.y);
      x.setLineDash([5, 5]); x.strokeStyle = "rgba(14,94,163,.55)"; x.lineWidth = 1; x.beginPath(); x.moveTo(ca.x, ca.y); x.lineTo(cb.x, cb.y); x.stroke(); x.setLineDash([]);
      [ca, cb].forEach(function (h) { x.fillStyle = "#fff"; x.strokeStyle = "#2B8A27"; x.lineWidth = 2; x.beginPath(); x.arc(h.x, h.y, 5, 0, Math.PI * 2); x.fill(); x.stroke(); });
      if (cq.stage === "bend") { var cm = bez(cq, cq.grab == null ? 0.5 : cq.grab), cms = w2s(cm.x, cm.y); x.fillStyle = "#fff"; x.strokeStyle = "#0E5EA3"; x.lineWidth = 2; x.beginPath(); x.arc(cms.x, cms.y, 6, 0, Math.PI * 2); x.fill(); x.stroke(); if (cq.grab == null) label(x, t("curveHint"), cms.x + 12, cms.y - 10); }
    }
    if (V.crop) drawCrop(x);
    // Pinselzeiger
    var gst = S.tool === "stamp" && S.stamps[S.stampSel];
    if (gst && V.hover && !V.crop && !V.panning && !V.space) {   // Stempel-Vorschau
      var gp = w2s(V.hover.x, V.hover.y), gk = S.st.scale / 100 * z;
      x.save(); x.globalAlpha = V.down ? 0 : 0.55; x.imageSmoothingEnabled = gk < 1; x.translate(gp.x, gp.y); x.rotate(S.st.rot * Math.PI / 180); x.scale(gk, gk);
      x.drawImage(gst.cv, -gst.w / 2, -gst.h / 2); x.globalAlpha = 1; x.lineWidth = 1 / gk; x.setLineDash([4 / gk, 4 / gk]); x.strokeStyle = "rgba(14,94,163,.8)"; x.strokeRect(-gst.w / 2, -gst.h / 2, gst.w, gst.h); x.restore();
    } else if (V.hover && !V.crop && !V.panning && S.tool !== "hand" && S.tool !== "fill" && !objTool && !V.space) {
      var hs = w2s(V.hover.x, V.hover.y), rr = Math.max(1.5, cur().size / 2 * z);
      x.lineWidth = 1; x.strokeStyle = "rgba(0,0,0,.55)"; x.beginPath(); x.arc(hs.x, hs.y, rr + 1, 0, Math.PI * 2); x.stroke();
      x.strokeStyle = "rgba(255,255,255,.95)"; x.beginPath(); x.arc(hs.x, hs.y, rr, 0, Math.PI * 2); x.stroke();
    }
    if (V.miniDirty || V.viewMoved) drawMini();
    V.viewMoved = false;
    var st = V.root.querySelector("#ds-pos"); if (st && V.hover) st.textContent = num(clamp(V.hover.x, 0, WORLD)) + " , " + num(clamp(V.hover.y, 0, WORLD));
  }
  function label(x, txt, lx, ly) {
    x.font = "600 12px " + getComputedStyle(document.body).fontFamily;
    var w = x.measureText(txt).width + 14;
    x.fillStyle = "rgba(255,255,255,.92)"; x.strokeStyle = "rgba(14,94,163,.6)"; x.lineWidth = 1;
    x.fillRect(lx, ly - 15, w, 22); x.strokeRect(lx + .5, ly - 14.5, w - 1, 21);
    x.fillStyle = "#12324F"; x.fillText(txt, lx + 7, ly);
  }

  // ---------- Minikarte ----------
  function drawMini() {
    var c = V.mini; if (!c) return;
    V.miniDirty = false;
    var x = c.getContext("2d"), S2 = c.width, f = S2 / WORLD, dpr = V.dpr;
    x.clearRect(0, 0, S2, S2); x.fillStyle = "rgba(255,255,255,.85)"; x.fillRect(0, 0, S2, S2);
    x.fillStyle = "#1373C4";
    DOC.forEach(function (_, k) { var tx = k % NT, ty = (k - tx) / NT; x.fillRect(Math.floor(tx * T * f), Math.floor(ty * T * f), Math.max(1.5 * dpr, T * f), Math.max(1.5 * dpr, T * f)); });
    x.fillStyle = "#E2621B"; OBJ.forEach(function (o) { var b = objBox(o); x.fillRect(Math.floor(b.x0 * f), Math.floor(b.y0 * f), Math.max(1.5 * dpr, (b.x1 - b.x0) * f), Math.max(1.5 * dpr, (b.y1 - b.y0) * f)); });
    var vx = V.vx * f, vy = V.vy * f, vw = V.w / V.z * f, vh = V.h / V.z * f;
    x.strokeStyle = "#E2621B"; x.lineWidth = 1.5 * dpr; x.strokeRect(vx, vy, Math.max(3 * dpr, vw), Math.max(3 * dpr, vh));
  }

  // ---------- Malen: Strich-Motor (gleich für Freihand, Lineal und Kurve) ----------
  var ENG = null;
  function engBegin(p, seed) {
    var o = cur(); V.strokeOp = o.opacity / 100; V.strokeComp = BRUSHES[S.brush].comp || null;
    ENG = { b: BRUSHES[S.brush], o: o, rgb: [S.r, S.g, S.b], col: "rgb(" + S.r + "," + S.g + "," + S.b + ")", pen: V.pen, R: rng(seed == null ? (Math.random() * 4294967295) | 0 : seed),
      P: function (x0, y0, x1, y1, fn) { paintRect(STROKE, x0, y0, x1, y1, fn); need(); } };
    ENG.b.begin(ENG, p);
  }
  function engTo(p) { if (ENG) ENG.b.step(ENG, p); }
  // Glättung wie an einer Schnur: der Pinsel bewegt sich erst, wenn die Maus weiter als die Schnurlänge entfernt ist,
  // dazu ein weiches Nachziehen. 0 % = direkt, 100 % = Schnur von 100 Bildschirm-Pixeln und starkes Nachziehen.
  function smoothStep(raw) {
    var s = cur().smooth / 100, Rl = Math.pow(s, 1.4) * 100 / V.z, dx = raw.x - V.sm.x, dy = raw.y - V.sm.y, d = Math.hypot(dx, dy);
    if (d <= Rl || d === 0) return;
    var f = (d - Rl) / d, k = 1 - 0.72 * s, nx = { x: V.sm.x + dx * f * k, y: V.sm.y + dy * f * k, p: raw.p };
    if (Math.hypot(nx.x - V.sm.x, nx.y - V.sm.y) < 0.05 / V.z) return;
    engTo(nx); V.sm = nx;
  }
  function snapAngle(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), an = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
    return { x: a.x + Math.cos(an) * L, y: a.y + Math.sin(an) * L, p: b.p };
  }
  function addRecent() { var h = hexCol(); S.recent = [h].concat(S.recent.filter(function (q) { return q !== h; })).slice(0, 10); updatePanel(true); }
  function drawPath(pts, seed) { STROKE.clear(); engBegin(pts[0], seed); for (var i = 1; i < pts.length; i++) engTo(pts[i]); }
  function bez(c, tt) { var it = 1 - tt, k = c.c || { x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2 }; return { x: it * it * c.a.x + 2 * it * tt * k.x + tt * tt * c.b.x, y: it * it * c.a.y + 2 * it * tt * k.y + tt * tt * c.b.y, p: 0.5 }; }
  function curvePts(c) { var L = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) + (c.c ? Math.hypot(c.c.x - (c.a.x + c.b.x) / 2, c.c.y - (c.a.y + c.b.y) / 2) : 0), n = clamp(Math.round(L / 3), 2, 800), pts = []; for (var i = 0; i <= n; i++) pts.push(bez(c, i / n)); return pts; }
  function curveDraw() { drawPath(curvePts(V.curve), V.curve.seed); }
  function curveCommit() { if (!V.curve) return; if (STROKE.size) { commitStroke(); S.last = V.curve.b; addRecent(); } V.curve = null; need(); }
  function curveCancel() { STROKE.clear(); V.curve = null; need(); }
  var TOOLS = {
    brush: { key: "b", icon: function () { return BRUSHES[S.brush].icon; },
      down: function (p, e) {
        if (e.shiftKey && S.last) { drawPath([S.last, p]); commitStroke(); S.last = p; addRecent(); return false; }
        engBegin(p); V.sm = p; V.raw = p; return true;
      },
      move: function (evs) { evs.forEach(function (p) { V.raw = p; smoothStep(p); }); },
      tick: function () { smoothStep(V.raw); if (ENG && ENG.b.tick) ENG.b.tick(ENG, V.sm); },
      up: function () {   // weich zur Loslass-Stelle aufschließen
        for (var g = 0; g < 80 && Math.hypot(V.raw.x - V.sm.x, V.raw.y - V.sm.y) > 0.5 / V.z; g++) { var n = { x: V.sm.x + (V.raw.x - V.sm.x) * 0.3, y: V.sm.y + (V.raw.y - V.sm.y) * 0.3, p: V.raw.p }; engTo(n); V.sm = n; }
        commitStroke(); ENG = null; S.last = V.sm; addRecent();
      }
    },
    ruler: { key: "l", icon: "ruler", line: true,
      down: function (p) { V.rul = { a: p, b: p, seed: (Math.random() * 4294967295) | 0 }; drawPath([p, p], V.rul.seed); return true; },
      move: function (evs, e) { var p = evs[evs.length - 1]; V.rul.b = e.shiftKey ? snapAngle(V.rul.a, p) : p; drawPath([V.rul.a, V.rul.b], V.rul.seed); },
      up: function () { commitStroke(); ENG = null; S.last = V.rul.b; V.rul = null; addRecent(); }
    },
    // Kurve: erst Linie ziehen, dann greifen und biegen. Der gegriffene Punkt der Kurve folgt der Maus, Anfang und Ende bleiben fest.
    curve: { key: "k", icon: "curve", line: true,
      down: function (p) {
        var c = V.curve;
        if (c && c.stage === "bend") {
          var s0 = w2s(p.x, p.y), best = -1, bd = 1e9, pts = curvePts(c);
          pts.forEach(function (q, i) { var sq = w2s(q.x, q.y), d = Math.hypot(sq.x - s0.x, sq.y - s0.y); if (d < bd) { bd = d; best = i; } });
          if (bd <= 22) { c.grab = clamp(best / (pts.length - 1), 0.12, 0.88); c.dragging = true; return true; }
          curveCommit();
        }
        V.curve = { a: p, b: p, c: null, stage: "draw", seed: (Math.random() * 4294967295) | 0 }; curveDraw(); return true;
      },
      move: function (evs, e) {
        var c = V.curve, p = evs[evs.length - 1]; if (!c) return;
        if (c.stage === "draw") { c.b = e.shiftKey ? snapAngle(c.a, p) : p; }
        else if (c.dragging) { var tt = c.grab, it = 1 - tt; c.c = { x: (p.x - it * it * c.a.x - tt * tt * c.b.x) / (2 * tt * it), y: (p.y - it * it * c.a.y - tt * tt * c.b.y) / (2 * tt * it) }; }
        curveDraw();
      },
      up: function () {
        var c = V.curve; if (!c) return;
        if (c.stage === "draw") { if (Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) * V.z < 4) { curveCancel(); return; } c.stage = "bend"; need(); return; }
        if (c.dragging) curveCommit();
      }
    },
    // Stempel: Klick setzt ihn, Ziehen setzt ihn im eingestellten Abstand mehrfach (alles zusammen ist ein Schritt fürs Rückgängigmachen)
    stamp: { key: "s", icon: "stamp",
      down: function (p) {
        var st = S.stamps[S.stampSel]; if (!st) { note(t("stampNone")); return false; }
        STROKE.clear(); V.strokeOp = S.st.opacity / 100; V.strokeComp = null; stampAt(st, p); V.stLast = p; return true;
      },
      move: function (evs) {
        var st = S.stamps[S.stampSel]; if (!st) return;
        var k = S.st.scale / 100, gap = Math.max(2, Math.max(st.w, st.h) * k * S.st.gap / 100);
        evs.forEach(function (p) {
          var dx = p.x - V.stLast.x, dy = p.y - V.stLast.y, d = Math.hypot(dx, dy);
          while (d >= gap) { var q = { x: V.stLast.x + dx / d * gap, y: V.stLast.y + dy / d * gap }; stampAt(st, q); V.stLast = q; dx = p.x - q.x; dy = p.y - q.y; d = Math.hypot(dx, dy); }
        });
      },
      up: function () { commitStroke(); V.stLast = null; }
    },
    // Füllen (seit v0.4): Farbeimer, füllt die zusammenhängende Fläche im sichtbaren Ausschnitt
    fill: { key: "g", icon: "fill", down: function (p) { fillAt(p); return false; } },
    hand: { key: "h", icon: "hand", pan: true },
    text: { key: "t", icon: "text", obj: "text" },
    symbol: { key: "y", icon: "symbol", obj: "sym" }
  };
  // Gemeinsame Bedienung für Text und Symbole: Griff ziehen, Objekt ziehen, auf freie Stelle klicken = neues Objekt
  function handleAt(sp) { var o = selObj(); if (!o || V.edit) return null; var oh = objHandles(o); for (var i = 0; i < oh.H.length; i++) if (Math.hypot(sp.x - oh.H[i].p.x, sp.y - oh.H[i].p.y) <= 10) return oh.H[i].id; return null; }
  function newSym(p) {
    var y = S.sy, r = SHAPES[y.sh], w = r >= 1 ? y.size : y.size * r, h = r >= 1 ? y.size / r : y.size;
    return { id: 0, k: "sym", x: p.x, y: p.y, rot: y.rot, op: y.op, col: hexCol(), sh: y.sh, w: w, h: h, fill: y.fill, lw: y.lw };
  }
  ["text", "symbol"].forEach(function (id) {
    var kind = TOOLS[id].obj;
    TOOLS[id].down = function (p, e) {
      if (V.edit) endEdit();
      var sp = w2s(p.x, p.y), h = handleAt(sp), o = h ? selObj() : hitObj(p);
      if (o) {
        var was = SEL === o.id; if (!was) { SEL = o.id; takeColor(o); updatePanel(); }
        V.og = { mode: h || "move", o: o, before: snapObjs(), p0: p, x0: o.x, y0: o.y, rot0: o.rot, fs0: o.fs, w0: o.w, h0: o.h, d0: objDims(o), was: was, moved: false, dbl: e.detail >= 2 };
        need(); return true;
      }
      var before = snapObjs();
      if (kind === "text") {
        var t0 = S.tx, nt = { id: OID++, k: "text", x: p.x, y: p.y, rot: t0.rot, op: t0.op, col: hexCol(), t: "", fs: t0.fs, font: t0.font, bold: t0.bold };
        OBJ.push(nt); SEL = nt.id; updatePanel(); startEdit(nt, before, true); return false;
      }
      var ns = newSym(p); ns.id = OID++; OBJ.push(ns); SEL = ns.id; pushUndo([{ objs: before }]); addRecent(); updatePanel(); V.miniDirty = true; need(); return false;
    };
    TOOLS[id].move = function (evs, e) {
      var g = V.og; if (!g) return; var p = evs[evs.length - 1], o = g.o;
      if (g.mode === "move") { o.x = g.x0 + p.x - g.p0.x; o.y = g.y0 + p.y - g.p0.y; if (Math.hypot(p.x - g.p0.x, p.y - g.p0.y) * V.z > 3) g.moved = true; }
      else if (g.mode === "rot") { var an = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI + 90; if (e.shiftKey) an = Math.round(an / 15) * 15; o.rot = Math.round(((an % 360) + 360) % 360); g.moved = true; }
      else {
        var l = toLocal(o, p), d0 = g.d0;
        if (g.mode === "c") { var f = Math.max(0.05, (Math.abs(l.x) + Math.abs(l.y)) / (d0.w / 2 + d0.h / 2)); if (o.k === "text") o.fs = clamp(Math.round(g.fs0 * f), 6, 600); else { o.w = Math.max(4, g.w0 * f); o.h = Math.max(4, g.h0 * f); } }
        else if (g.mode === "r") o.w = Math.max(4, Math.abs(l.x) * 2);
        else if (g.mode === "b") o.h = Math.max(4, Math.abs(l.y) * 2);
        g.moved = true;
      }
      need();
    };
    TOOLS[id].up = function () {
      var g = V.og; V.og = null; if (!g) return;
      if (g.moved) { pushUndo([{ objs: g.before }]); V.miniDirty = true; updatePanel(); }
      else if (g.mode === "move" && g.o.k === "text" && (g.was || g.dbl)) startEdit(g.o, g.before, false);
      need();
    };
  });
  function takeColor(o) { if (o && o.col && o.col !== hexCol()) setHex(o.col); }
  function deleteSel() { var o = selObj(); if (!o) return; endEdit(); if (!objById(o.id)) return; pushUndo([{ objs: snapObjs() }]); OBJ = OBJ.filter(function (q) { return q.id !== o.id; }); SEL = null; V.miniDirty = true; updatePanel(); need(); }
  // Einbrennen: Objekte werden in die Malebene gezeichnet und sind danach normale Farbe (übermalbar, radierbar). Ein Rückgängig-Schritt macht sie wieder beweglich.
  function burn(all) {
    endEdit();
    var list = all ? OBJ.slice() : (selObj() ? [selObj()] : []);
    if (!list.length) { note(t(all ? "burnNone" : "burnNoSel")); return; }
    var keys = {}, order = [];
    list.forEach(function (o) {
      var b = objBox(o), tx0 = Math.max(0, Math.floor(b.x0 / T)), tx1 = Math.min(NT - 1, Math.floor(b.x1 / T)), ty0 = Math.max(0, Math.floor(b.y0 / T)), ty1 = Math.min(NT - 1, Math.floor(b.y1 / T));
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) { var k = ty * NT + tx; if (!keys[k]) { keys[k] = 1; order.push(k); } }
    });
    var entries = [{ objs: snapObjs() }];
    order.forEach(function (k) { entries.push({ k: k, before: copyTile(DOC.get(k)) }); });
    list.forEach(function (o) { var b = objBox(o); paintRect(DOC, b.x0, b.y0, b.x1, b.y1, function (x) { drawObj(x, o); }); });
    order.forEach(updateMip);
    var ids = {}; list.forEach(function (o) { ids[o.id] = 1; });
    OBJ = OBJ.filter(function (q) { return !ids[q.id]; }); if (SEL != null && ids[SEL]) SEL = null;
    V.objG = null; pushUndo(entries); V.miniDirty = true; updatePanel(); need();
    note(t(all && list.length > 1 ? "burnedN" : "burned").replace("{n}", list.length));
  }
  // Text bearbeiten: Textfeld direkt über dem Text (gedreht, im Zoom), linke obere Ecke bleibt beim Tippen stehen
  function startEdit(o, before, isNew) {
    endEdit();
    var ta = document.createElement("textarea"); ta.className = "ds-ta"; ta.value = o.t; ta.spellcheck = false; ta.setAttribute("aria-label", t("text"));
    V.root.querySelector("#ds-root").appendChild(ta);
    V.edit = { id: o.id, ta: ta, before: before, isNew: isNew, t0: o.t };
    ta.addEventListener("input", function () {
      var ob = objById(V.edit.id); if (!ob) return; var d0 = objDims(ob); ob.t = ta.value; var d1 = objDims(ob);
      var q = toWorld(ob, (d1.w - d0.w) / 2, (d1.h - d0.h) / 2); ob.x = q.x; ob.y = q.y; need();
    });
    ta.addEventListener("keydown", function (ev) { if (ev.key === "Escape" || (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); ev.stopPropagation(); endEdit(); } });
    ta.addEventListener("blur", function () { setTimeout(function () { if (V && V.edit && V.edit.ta === ta) endEdit(); }, 0); });
    placeEditor(); need();
    try { ta.focus(); } catch (er) {}   // sofort, damit beim schnellen Lostippen kein Buchstabe als Tastenkürzel verloren geht
    setTimeout(function () { try { ta.focus(); var n = ta.value.length; ta.setSelectionRange(n, n); } catch (er) {} }, 0);
  }
  function placeEditor() {
    var ed = V.edit, o = ed && objById(ed.id); if (!o) return;
    var d = objDims(o), z = V.z, tl = toWorld(o, -d.w / 2, -d.h / 2), s = w2s(tl.x, tl.y), ta = ed.ta;
    ta.style.left = s.x + "px"; ta.style.top = s.y + "px"; ta.style.width = (d.w * z + Math.max(8, o.fs * z * 0.8)) + "px"; ta.style.height = (d.h * z + 2) + "px";
    ta.style.font = (o.bold ? "700 " : "400 ") + (o.fs * z) + "px " + (FONTS[o.font] || FONTS.sans); ta.style.lineHeight = (o.fs * 1.2 * z) + "px";
    ta.style.color = o.col; ta.style.caretColor = o.col; ta.style.opacity = o.op / 100; ta.style.transform = "rotate(" + o.rot + "deg)";
  }
  function endEdit() {
    var ed = V && V.edit; if (!ed) return; V.edit = null;
    var o = objById(ed.id); ed.ta.remove();
    if (o && !o.t.replace(/\s/g, "")) { OBJ = OBJ.filter(function (q) { return q.id !== o.id; }); if (SEL === o.id) SEL = null; if (!ed.isNew) pushUndo([{ objs: ed.before }]); }
    else if (o && (ed.isNew || o.t !== ed.t0)) { pushUndo([{ objs: ed.before }]); if (ed.isNew) addRecent(); }
    V.miniDirty = true; if (S.tool === "text" || S.tool === "symbol") updatePanel(); need();
  }
  // Farbeimer: sichtbaren Ausschnitt (Papier weiß + Gemaltes) lesen, Fläche ab dem Klickpunkt per Scanline sammeln,
  // um „Rand überdecken“ Pixel ausdehnen (deckt den weichen Saum der Linien), in die Strichebene malen und wie einen Strich übernehmen.
  function fillAt(p) {
    var px = Math.floor(p.x), py = Math.floor(p.y);
    if (px < 0 || py < 0 || px >= WORLD || py >= WORLD) return;
    var X0 = Math.max(0, Math.floor(V.vx)), Y0 = Math.max(0, Math.floor(V.vy)), X1 = Math.min(WORLD, Math.ceil(V.vx + V.w / V.z)), Y1 = Math.min(WORLD, Math.ceil(V.vy + V.h / V.z)), w = X1 - X0, h = Y1 - Y0;
    if (w < 1 || h < 1) return;
    if (w * h > 24e6) { note(t("fillFar")); return; }
    var c = canvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
    for (var ty = Math.floor(Y0 / T); ty <= Math.floor((Y1 - 1) / T); ty++) for (var tx = Math.floor(X0 / T); tx <= Math.floor((X1 - 1) / T); tx++) { var tc = DOC.get(ty * NT + tx); if (tc) x.drawImage(tc, tx * T - X0, ty * T - Y0); }
    var d = x.getImageData(0, 0, w, h).data, sx = px - X0, sy = py - Y0, si = (sy * w + sx) * 4, r0 = d[si], g0 = d[si + 1], b0 = d[si + 2], thr = S.fl.tol * 2.55;
    if (Math.abs(r0 - S.r) + Math.abs(g0 - S.g) + Math.abs(b0 - S.b) < 3 && S.fl.opacity >= 100) { note(t("fillSame")); return; }
    var M = new Uint8Array(w * h), st = [sx, sy], open = false, bx0 = sx, by0 = sy, bx1 = sx, by1 = sy;
    var ok = function (i) { var k = i * 4; return !M[i] && Math.abs(d[k] - r0) <= thr && Math.abs(d[k + 1] - g0) <= thr && Math.abs(d[k + 2] - b0) <= thr; };
    while (st.length) {
      var yy = st.pop(), xx = st.pop(), row = yy * w, l = xx, r = xx;
      if (!ok(row + xx)) continue;
      while (l > 0 && ok(row + l - 1)) l--;
      while (r < w - 1 && ok(row + r + 1)) r++;
      for (var i = l; i <= r; i++) M[row + i] = 1;
      if (l === 0 || r === w - 1 || yy === 0 || yy === h - 1) open = true;
      if (l < bx0) bx0 = l; if (r > bx1) bx1 = r; if (yy < by0) by0 = yy; if (yy > by1) by1 = yy;
      for (var nyi = 0; nyi < 2; nyi++) {
        var ny = nyi ? yy + 1 : yy - 1; if (ny < 0 || ny >= h) continue; var nr = ny * w, inRun = false;
        for (var j = l; j <= r; j++) { var o2 = ok(nr + j); if (o2 && !inRun) { st.push(j, ny); inRun = true; } else if (!o2) inRun = false; }
      }
    }
    var g = Math.round(S.fl.grow);
    for (var it = 0; it < g; it++) {   // ausdehnen um 1 Pixel (8 Nachbarn)
      var ax0 = Math.max(0, bx0 - 1), ay0 = Math.max(0, by0 - 1), ax1 = Math.min(w - 1, bx1 + 1), ay1 = Math.min(h - 1, by1 + 1), N = M.slice();
      for (var y2 = ay0; y2 <= ay1; y2++) for (var x2 = ax0; x2 <= ax1; x2++) {
        if (M[y2 * w + x2]) continue;
        var hit = false;
        for (var dy = -1; dy <= 1 && !hit; dy++) { var y3 = y2 + dy; if (y3 < 0 || y3 >= h) continue; for (var dx = -1; dx <= 1; dx++) { var x3 = x2 + dx; if (x3 >= 0 && x3 < w && M[y3 * w + x3]) { hit = true; break; } } }
        if (hit) N[y2 * w + x2] = 1;
      }
      M = N; bx0 = ax0; by0 = ay0; bx1 = ax1; by1 = ay1;
    }
    var fw = bx1 - bx0 + 1, fh = by1 - by0 + 1, fc = canvas(fw, fh), fx = fc.getContext("2d"), im = fx.createImageData(fw, fh), q = im.data;
    for (var y4 = 0; y4 < fh; y4++) for (var x4 = 0; x4 < fw; x4++) if (M[(y4 + by0) * w + x4 + bx0]) { var k2 = (y4 * fw + x4) * 4; q[k2] = S.r; q[k2 + 1] = S.g; q[k2 + 2] = S.b; q[k2 + 3] = 255; }
    fx.putImageData(im, 0, 0);
    var wx = X0 + bx0, wy = Y0 + by0;
    if (V.curve) curveCommit();
    STROKE.clear(); V.strokeOp = S.fl.opacity / 100; V.strokeComp = null;
    paintRect(STROKE, wx, wy, wx + fw - 1, wy + fh - 1, function (cx) { cx.imageSmoothingEnabled = false; cx.drawImage(fc, wx, wy); });
    commitStroke(); addRecent(); need();
    if (open) note(t("fillOpen"));
  }
  // Stempel an Weltpunkt p (Mitte) in die Strichebene drücken
  function stampAt(st, p) {
    var k = S.st.scale / 100, a = S.st.rot * Math.PI / 180, w = st.w * k, h = st.h * k;
    var ex = (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h) / 2, ey = (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h) / 2;
    var exact = k === 1 && !S.st.rot, x0 = Math.round(p.x - st.w / 2), y0 = Math.round(p.y - st.h / 2);
    paintRect(STROKE, p.x - ex - 2, p.y - ey - 2, p.x + ex + 2, p.y + ey + 2, function (x) {
      if (exact) { x.imageSmoothingEnabled = false; x.drawImage(st.cv, x0, y0); return; }
      x.imageSmoothingEnabled = k < 1 || !!S.st.rot; x.imageSmoothingQuality = "high";
      x.translate(p.x, p.y); x.rotate(a); x.scale(k, k); x.drawImage(st.cv, -st.w / 2, -st.h / 2);
    });
    need();
  }
  // Bereich als Stempel speichern: nur die Kacheln (durchsichtig), das Weiß des Blatts ist nicht Teil davon. Leere Ränder werden abgeschnitten.
  function saveStamp() {
    var r = cropRect(); if (!cropOK(r)) return;
    var c = canvas(r.w, r.h), x = c.getContext("2d", { willReadFrequently: true });
    var tx0 = Math.max(0, Math.floor(r.x / T)), tx1 = Math.min(NT - 1, Math.floor((r.x + r.w - 1) / T)), ty0 = Math.max(0, Math.floor(r.y / T)), ty1 = Math.min(NT - 1, Math.floor((r.y + r.h - 1) / T));
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) { var tc = DOC.get(ty * NT + tx); if (tc) x.drawImage(tc, tx * T - r.x, ty * T - r.y); }
    x.save(); x.translate(-r.x, -r.y); drawObjs(x); x.restore();
    var la = V.crop.lasso;
    if (la) { x.globalCompositeOperation = "destination-in"; x.beginPath(); la.forEach(function (q, i) { if (i) x.lineTo(q.x - r.x, q.y - r.y); else x.moveTo(q.x - r.x, q.y - r.y); }); x.closePath(); x.fillStyle = "#000"; x.fill(); x.globalCompositeOperation = "source-over"; }
    var d = x.getImageData(0, 0, r.w, r.h).data, bx0 = r.w, by0 = r.h, bx1 = -1, by1 = -1;
    for (var yy = 0; yy < r.h; yy++) for (var xx = 0; xx < r.w; xx++) if (d[(yy * r.w + xx) * 4 + 3]) { if (xx < bx0) bx0 = xx; if (xx > bx1) bx1 = xx; if (yy < by0) by0 = yy; if (yy > by1) by1 = yy; }
    if (bx1 < 0) { note(t("stampEmpty")); return; }
    var w = bx1 - bx0 + 1, h = by1 - by0 + 1, sc = canvas(w, h); sc.getContext("2d").drawImage(c, bx0, by0, w, h, 0, 0, w, h);
    var th = canvas(64, 64), tk = Math.min(60 / w, 60 / h, 4), tx2 = th.getContext("2d"); tx2.imageSmoothingEnabled = tk < 1; tx2.drawImage(sc, (64 - w * tk) / 2, (64 - h * tk) / 2, w * tk, h * tk);
    S.stamps.push({ cv: sc, w: w, h: h, thumb: th.toDataURL() }); S.stampSel = S.stamps.length - 1;
    endCrop(); setTool("stamp"); note(fmt(t("stampSaved"), { w: num(w), h: num(h) }));
  }
  // Bild (JPEG, PNG …) pixelgenau einfügen: 1 Bildpixel = 1 Pixel der Fläche, Mitte am Punkt (wx, wy)
  async function insertImage(file, wx, wy) {
    if (!file || !/^image\//.test(file.type) || !V || V.down) return;
    note(t("imgBusy"));
    var bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { note(t("imgBad")); return; }
    if (!V) return;
    var w = bmp.width, h = bmp.height;
    if (w > 16384 || h > 16384 || w * h > 100e6) { note(t("imgBig")); bmp.close && bmp.close(); return; }
    var x0 = clamp(Math.round(wx - w / 2), 0, Math.max(0, WORLD - w)), y0 = clamp(Math.round(wy - h / 2), 0, Math.max(0, WORLD - h));
    if (V.curve) curveCommit();
    STROKE.clear(); V.strokeOp = 1; V.strokeComp = null;
    paintRect(STROKE, x0, y0, x0 + w - 1, y0 + h - 1, function (x) { x.imageSmoothingEnabled = false; x.drawImage(bmp, x0, y0); });
    commitStroke(); bmp.close && bmp.close();
    note(fmt(t("imgDone"), { f: file.name || "Bild", w: num(w), h: num(h) })); need();
  }
  function toolIcon(id) { var ic = TOOLS[id].icon; return ICONS[typeof ic === "function" ? ic() : ic]; }

  // ---------- Export-Rahmen ----------
  function lassoRect(la) { var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; la.forEach(function (q) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }); x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); return { x: x0, y: y0, w: Math.min(WORLD, Math.ceil(x1)) - x0, h: Math.min(WORLD, Math.ceil(y1)) - y0 }; }
  function cropRect() { var c = V.crop; if (c.lasso) return lassoRect(c.lasso); return { x: Math.round(Math.min(c.x0, c.x1)), y: Math.round(Math.min(c.y0, c.y1)), w: Math.round(Math.abs(c.x1 - c.x0)), h: Math.round(Math.abs(c.y1 - c.y0)) }; }
  function cropOK(r) { if (V.crop && V.crop.mode === "stamp") return r.w >= 1 && r.h >= 1 && r.w <= 4096 && r.h <= 4096; return r.w >= 1 && r.h >= 1 && r.w <= 16384 && r.h <= 16384 && r.w * r.h <= 120e6; }
  function drawCrop(x) {
    var c = V.crop;
    if (c.mode === "stamp" && S.stLasso) {   // Freihand: außen abdunkeln, Form mit Rand
      var la = c.lasso || c.ldraw;
      if (!la || la.length < 2) { var g0 = V.root.querySelector('[data-ds="cropGo"]'); if (g0) g0.disabled = true; return; }
      var sp = la.map(function (q) { return w2s(q.x, q.y); }), poly = function () { x.beginPath(); sp.forEach(function (q, i) { if (i) x.lineTo(q.x, q.y); else x.moveTo(q.x, q.y); }); if (c.lasso) x.closePath(); };
      if (c.lasso) { x.fillStyle = "rgba(10,40,70,.35)"; x.beginPath(); x.rect(0, 0, V.w, V.h); sp.forEach(function (q, i) { if (i) x.lineTo(q.x, q.y); else x.moveTo(q.x, q.y); }); x.closePath(); x.fill("evenodd"); }
      poly(); x.strokeStyle = "#fff"; x.lineWidth = 2; x.stroke(); x.setLineDash([6, 6]); poly(); x.strokeStyle = "#1373C4"; x.stroke(); x.setLineDash([]);
      var lr = lassoRect(la), lok = !!c.lasso && cropOK(lr), lb = w2s(lr.x, lr.y);
      label(x, num(lr.w) + " × " + num(lr.h) + " px", Math.min(V.w - 160, Math.max(8, lb.x)), Math.max(24, lb.y - 12));
      var el2 = V.root.querySelector("#ds-cdim"); if (el2) el2.textContent = num(lr.w) + " × " + num(lr.h) + " px";
      var go2 = V.root.querySelector('[data-ds="cropGo"]'), wn2 = V.root.querySelector("#ds-cwarn"); if (go2) go2.disabled = !lok; if (wn2) wn2.hidden = !c.lasso || lok;
      return;
    }
    if (c.x0 == null) { label(x, t(c.mode === "stamp" ? "stampHint" : "cropHint"), 16, V.h - 60); return; }
    var r = cropRect(), a = w2s(r.x, r.y), b = w2s(r.x + r.w, r.y + r.h);
    x.fillStyle = "rgba(10,40,70,.35)";
    x.fillRect(0, 0, V.w, a.y); x.fillRect(0, b.y, V.w, V.h - b.y); x.fillRect(0, a.y, a.x, b.y - a.y); x.fillRect(b.x, a.y, V.w - b.x, b.y - a.y);
    x.strokeStyle = "#fff"; x.lineWidth = 2; x.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    x.setLineDash([6, 6]); x.strokeStyle = "#1373C4"; x.lineWidth = 2; x.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); x.setLineDash([]);
    hpts(a, b).forEach(function (h) { x.fillStyle = "#fff"; x.fillRect(h.x - 5, h.y - 5, 10, 10); x.strokeStyle = "#1373C4"; x.lineWidth = 1.5; x.strokeRect(h.x - 5, h.y - 5, 10, 10); });
    label(x, num(r.w) + " × " + num(r.h) + " px", Math.min(V.w - 160, Math.max(8, a.x)), Math.max(24, a.y - 12));
    var el = V.root.querySelector("#ds-cdim"); if (el) el.textContent = num(r.w) + " × " + num(r.h) + " px";
    var go = V.root.querySelector('[data-ds="cropGo"]'), warn = V.root.querySelector("#ds-cwarn"), ok = cropOK(r);
    if (go) go.disabled = !ok; if (warn) warn.hidden = ok || r.w < 1 || r.h < 1;
  }
  function hpts(a, b) {
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    return [{ id: "nw", x: a.x, y: a.y }, { id: "n", x: mx, y: a.y }, { id: "ne", x: b.x, y: a.y }, { id: "e", x: b.x, y: my }, { id: "se", x: b.x, y: b.y }, { id: "s", x: mx, y: b.y }, { id: "sw", x: a.x, y: b.y }, { id: "w", x: a.x, y: my }];
  }
  function cropHit(sx, sy) {
    var c = V.crop; if (!c || c.x0 == null || (c.mode === "stamp" && S.stLasso)) return null;
    var r = cropRect(), a = w2s(r.x, r.y), b = w2s(r.x + r.w, r.y + r.h), hs = hpts(a, b);
    for (var i = 0; i < hs.length; i++) if (Math.abs(sx - hs[i].x) <= 9 && Math.abs(sy - hs[i].y) <= 9) return hs[i].id;
    if (sx > a.x && sx < b.x && sy > a.y && sy < b.y) return "move";
    return null;
  }
  function startCrop(mode) {
    if (V.down) return; if (V.curve) curveCommit(); endEdit(); V.crop = { x0: null, mode: mode || "exp" };
    var box = V.root.querySelector("#ds-crop"), st = mode === "stamp"; box.hidden = false; V.root.querySelector("#ds-cdim").textContent = "–";
    box.querySelector("b").textContent = t(st ? "stampH" : "cropH"); box.querySelector(".ds-desc").textContent = t(st ? "stampHint" : "cropHint");
    box.querySelector('[data-ds="cropGo"]').textContent = t(st ? "stampGo" : "cropGo"); box.querySelector("#ds-cwarn").textContent = t(st ? "stampMax" : "cropMax");
    syncCropMode();
    setCursor(); need();
  }
  function syncCropMode() {
    var box = V.root.querySelector("#ds-crop"), st = V.crop && V.crop.mode === "stamp", m = box.querySelector("#ds-cmode"); m.hidden = !st;
    Array.prototype.forEach.call(m.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", String((b.dataset.ds === "cmLasso") === !!S.stLasso)); });
    box.querySelector('[data-ds="cropFit"]').hidden = st && S.stLasso;
    if (st) box.querySelector(".ds-desc").textContent = t(S.stLasso ? "lassoHint" : "stampHint");
  }
  function endCrop() { V.crop = null; V.cdrag = null; V.root.querySelector("#ds-crop").hidden = true; setCursor(); need(); }
  function contentBox() {   // genaue Grenzen alles Gemalten (Randkacheln werden pixelgenau geprüft)
    if (!DOC.size && !OBJ.length) return null;
    var x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    OBJ.forEach(function (o) { var b = objBox(o); x0 = Math.min(x0, Math.floor(b.x0)); y0 = Math.min(y0, Math.floor(b.y0)); x1 = Math.max(x1, Math.ceil(b.x1)); y1 = Math.max(y1, Math.ceil(b.y1)); });
    DOC.forEach(function (c, k) {
      var tx = k % NT, ty = (k - tx) / NT, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, T, T).data, bx0 = T, by0 = T, bx1 = -1, by1 = -1;
      for (var y = 0; y < T; y++) for (var x = 0; x < T; x++) if (d[(y * T + x) * 4 + 3]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      if (bx1 < 0) return;
      x0 = Math.min(x0, tx * T + bx0); y0 = Math.min(y0, ty * T + by0); x1 = Math.max(x1, tx * T + bx1 + 1); y1 = Math.max(y1, ty * T + by1 + 1);
    });
    return x1 < 0 ? null : { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(WORLD, x1), y1: Math.min(WORLD, y1) };
  }
  async function exportCrop() {
    var r = cropRect(); if (!cropOK(r)) return;
    note(t("saving")); await new Promise(function (res) { setTimeout(res, 30); });
    var c = canvas(r.w, r.h), x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, r.w, r.h);
    var tx0 = Math.max(0, Math.floor(r.x / T)), tx1 = Math.min(NT - 1, Math.floor((r.x + r.w - 1) / T)), ty0 = Math.max(0, Math.floor(r.y / T)), ty1 = Math.min(NT - 1, Math.floor((r.y + r.h - 1) / T));
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) { var tc = DOC.get(ty * NT + tx); if (tc) x.drawImage(tc, tx * T - r.x, ty * T - r.y); }
    x.save(); x.translate(-r.x, -r.y); drawObjs(x); x.restore();
    var name = "drawspace-" + r.w + "x" + r.h + ".jpg";
    c.toBlob(function (b) {
      if (!b) return;
      var u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 10000);
      note(fmt(t("saved"), { f: name }));
    }, "image/jpeg", 0.92);
    endCrop();
  }

  // ---------- Eingabe ----------
  var PTR = new Map();
  function sxy(e) { var r = V.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function wp(e) { var s = sxy(e), w = s2w(s.x, s.y); return { x: w.x, y: w.y, p: e.pointerType === "pen" ? (e.pressure || 0.5) : 0.5 }; }
  function onDown(e) {
    if (e.target !== V.cv) return;
    closeFly();
    e.preventDefault();
    try { V.cv.setPointerCapture(e.pointerId); } catch (er) {}
    PTR.set(e.pointerId, sxy(e));
    if (PTR.size === 2) {   // zwei Finger: zoomen und verschieben
      if (V.down) { STROKE.clear(); V.down = false; V.rul = null; }
      var pts = Array.from(PTR.values()); V.pinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), c: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } }; V.panning = null; return;
    }
    if (PTR.size > 2) return;
    var s = sxy(e);
    if (V.crop && V.crop.mode === "stamp" && S.stLasso && e.button === 0 && !V.space) { var lw0 = s2w(s.x, s.y); V.crop.lasso = null; V.crop.ldraw = [{ x: clamp(lw0.x, 0, WORLD), y: clamp(lw0.y, 0, WORLD) }]; need(); return; }
    if (V.crop && !(V.crop.mode === "stamp" && S.stLasso)) {
      var h = cropHit(s.x, s.y), w = s2w(s.x, s.y);
      if (!h) { V.crop.x0 = V.crop.x1 = clamp(w.x, 0, WORLD); V.crop.y0 = V.crop.y1 = clamp(w.y, 0, WORLD); h = "se"; }
      else { var r = cropRect(); V.crop.x0 = r.x; V.crop.y0 = r.y; V.crop.x1 = r.x + r.w; V.crop.y1 = r.y + r.h; }
      V.cdrag = { h: h, sx: w.x, sy: w.y, c: Object.assign({}, V.crop) }; need(); return;
    }
    if (e.button === 1 || e.button === 2 || V.space || TOOLS[S.tool].pan) { V.panning = { sx: s.x, sy: s.y, vx: V.vx, vy: V.vy }; V.cv.style.cursor = "grabbing"; return; }
    if (e.button !== 0) return;
    V.pen = e.pointerType === "pen";
    var p = wp(e);
    if (TOOLS[S.tool].down(p, e)) { V.down = true; V.pid = e.pointerId; }
    V.hover = p; need();
  }
  function onMove(e) {
    if (!V) return;
    if (PTR.has(e.pointerId)) PTR.set(e.pointerId, sxy(e));
    if (V.pinch && PTR.size === 2) {
      var pts = Array.from(PTR.values()), d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), c = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      V.vx -= (c.x - V.pinch.c.x) / V.z; V.vy -= (c.y - V.pinch.c.y) / V.z;
      if (V.pinch.d > 0) zoomAt(c.x, c.y, d / V.pinch.d);
      V.pinch = { d: d, c: c }; clampView(); V.viewMoved = true; need(); return;
    }
    if (V.panning) { var s = sxy(e); V.vx = V.panning.vx - (s.x - V.panning.sx) / V.z; V.vy = V.panning.vy - (s.y - V.panning.sy) / V.z; clampView(); V.viewMoved = true; need(); return; }
    if (V.crop && V.crop.ldraw) {
      var lp = V.crop.ldraw, ls = lp[lp.length - 1], ev2 = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; if (!ev2.length) ev2 = [e];
      ev2.forEach(function (ce) { var q = sxy(ce), qw = s2w(q.x, q.y), lq = w2s(ls.x, ls.y); if (Math.hypot(q.x - lq.x, q.y - lq.y) >= 2) { ls = { x: clamp(qw.x, 0, WORLD), y: clamp(qw.y, 0, WORLD) }; lp.push(ls); } });
      need(); return;
    }
    if (V.cdrag) {
      var s2 = sxy(e), w = s2w(s2.x, s2.y), dg = V.cdrag, c0 = dg.c, cr = V.crop, dx = w.x - dg.sx, dy = w.y - dg.sy;
      if (dg.h === "move") { var ww = c0.x1 - c0.x0, hh = c0.y1 - c0.y0; cr.x0 = clamp(c0.x0 + dx, 0, WORLD - ww); cr.y0 = clamp(c0.y0 + dy, 0, WORLD - hh); cr.x1 = cr.x0 + ww; cr.y1 = cr.y0 + hh; }
      else {
        if (dg.h.indexOf("w") >= 0) cr.x0 = clamp(c0.x0 + dx, 0, WORLD); if (dg.h.indexOf("e") >= 0) cr.x1 = clamp(c0.x1 + dx, 0, WORLD);
        if (dg.h.indexOf("n") >= 0) cr.y0 = clamp(c0.y0 + dy, 0, WORLD); if (dg.h.indexOf("s") >= 0) cr.y1 = clamp(c0.y1 + dy, 0, WORLD);
      }
      need(); return;
    }
    if (V.down && e.pointerId === V.pid) {
      var evs = (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]); if (!evs.length) evs = [e];
      TOOLS[S.tool].move(evs.map(wp), e); V.hover = wp(e); return;
    }
    if (e.target === V.cv) {
      V.hover = wp(e); need();
      if (!V.crop && !V.space && (S.tool === "text" || S.tool === "symbol")) { var hd = handleAt(sxy(e)); V.cv.style.cursor = hd === "rot" ? "grab" : hd === "c" ? "nwse-resize" : hd === "r" ? "ew-resize" : hd === "b" ? "ns-resize" : hitObj(V.hover) ? "move" : S.tool === "text" ? "text" : "crosshair"; }
      if (V.crop) { var hh2 = cropHit(sxy(e).x, sxy(e).y); V.cv.style.cursor = hh2 === "move" ? "move" : hh2 ? (/^(n|s)$/.test(hh2) ? "ns-resize" : /^(e|w)$/.test(hh2) ? "ew-resize" : /^(nw|se)$/.test(hh2) ? "nwse-resize" : "nesw-resize") : "crosshair"; }
    }
  }
  function onUp(e) {
    if (!V) return;
    PTR.delete(e.pointerId);
    if (V.pinch) { if (PTR.size < 2) V.pinch = null; return; }
    if (V.panning) { V.panning = null; setCursor(); return; }
    if (V.crop && V.crop.ldraw) { var ld = V.crop.ldraw; V.crop.ldraw = null; V.crop.lasso = ld.length >= 3 ? ld : null; need(); return; }
    if (V.cdrag) { V.cdrag = null; var r = cropRect(); var c = V.crop; c.x0 = r.x; c.y0 = r.y; c.x1 = r.x + r.w; c.y1 = r.y + r.h; need(); return; }
    if (V.down && e.pointerId === V.pid) { V.down = false; TOOLS[S.tool].up(); updatePanel(true); need(); }
  }
  function onWheel(e) {
    if (e.target !== V.cv) return;
    e.preventDefault();
    var s = sxy(e), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(s.x, s.y, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)));
    V.viewMoved = true;
  }
  function onKey(e) {
    if (!V) return;
    var tg = e.target, tag = tg && tg.tagName;
    if (tag === "INPUT" && tg.type === "text" || tag === "TEXTAREA") return;
    if (e.key === " " ) { if (!V.space) { V.space = true; setCursor(); } e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey) {
      var k0 = e.key.toLowerCase();
      if (k0 === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k0 === "y") { e.preventDefault(); redo(); }
      return;
    }
    var k = e.key.toLowerCase();
    if ((k === "delete" || k === "backspace") && (S.tool === "text" || S.tool === "symbol") && selObj()) { e.preventDefault(); deleteSel(); return; }
    if (k === "e" && (S.tool === "text" || S.tool === "symbol")) { e.preventDefault(); burn(e.shiftKey); return; }
    if (k === "escape" && SEL != null && (S.tool === "text" || S.tool === "symbol")) { SEL = null; updatePanel(); need(); return; }
    if (k === "enter" && S.tool === "text" && selObj() && selObj().k === "text") { e.preventDefault(); startEdit(selObj(), snapObjs(), false); return; }
    if (k === "escape") { if (V.curve) curveCancel(); else if (closeFly()) {} else if (V.crop) endCrop(); else if (!V.root.querySelector("#ds-help").hidden) V.root.querySelector("#ds-help").hidden = true; return; }
    if (k === "enter" && V.crop) { if (V.crop.mode === "stamp") saveStamp(); else exportCrop(); return; }
    if (k === "enter" && V.curve && V.curve.stage === "bend") { curveCommit(); return; }
    if (V.crop) return;
    for (var id in TOOLS) if (TOOLS[id].key === k) { setTool(id); return; }
    var bi = "12345".indexOf(k); if (bi >= 0 && Object.keys(BRUSHES)[bi]) { setBrush(Object.keys(BRUSHES)[bi]); return; }
    if (k === "[" || k === "]") { var o = cur(); o.size = clamp(o.size + (k === "]" ? 1 : -1) * Math.max(1, Math.round(o.size * 0.12)), 1, 400); var ss = V.root.querySelector("#ds-s-size"); if (ss) { ss.value = o.size; V.root.querySelector("#ds-v-size").textContent = o.size + "px"; } need(); return; }
    if (k === "0") { center(WORLD / 2, WORLD / 2, 1); V.viewMoved = true; need(); updateZoom(); return; }
    if (k === "+" || k === "=") { zoomAt(V.w / 2, V.h / 2, 1.25); return; }
    if (k === "-") { zoomAt(V.w / 2, V.h / 2, 0.8); return; }
  }
  // Bilder ablegen / einfügen
  function hasFiles(e) { var ty = e.dataTransfer && e.dataTransfer.types; return !!ty && Array.prototype.indexOf.call(ty, "Files") >= 0; }
  function onDragIn(e) { if (!hasFiles(e)) return; e.preventDefault(); V.dragN++; V.root.querySelector("#ds-drop").hidden = false; }
  function onDragOver(e) { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }
  function onDragOut(e) { if (!hasFiles(e)) return; V.dragN = Math.max(0, V.dragN - 1); if (!V.dragN) V.root.querySelector("#ds-drop").hidden = true; }
  function onDrop(e) {
    if (!hasFiles(e)) return; e.preventDefault(); V.dragN = 0; V.root.querySelector("#ds-drop").hidden = true;
    var f = Array.prototype.filter.call(e.dataTransfer.files, function (q) { return /^image\//.test(q.type); })[0]; if (!f) { note(t("imgBad")); return; }
    var r = V.cv.getBoundingClientRect(), w = s2w(e.clientX - r.left, e.clientY - r.top); insertImage(f, w.x, w.y);
  }
  function onPaste(e) {
    if (!V) return; var tg = e.target; if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA")) return;
    var it = e.clipboardData && Array.prototype.filter.call(e.clipboardData.items || [], function (q) { return q.kind === "file" && /^image\//.test(q.type); })[0]; if (!it) return;
    e.preventDefault(); var f = it.getAsFile(), p = V.hover || { x: V.vx + V.w / 2 / V.z, y: V.vy + V.h / 2 / V.z }; insertImage(f, p.x, p.y);
  }
  function onKeyUp(e) { if (V && e.key === " ") { V.space = false; setCursor(); } }
  function onBlur() { if (V) { V.space = false; setCursor(); } }
  function setCursor() { if (!V || !V.cv) return; V.cv.style.cursor = V.crop ? "crosshair" : (V.space || S.tool === "hand") ? "grab" : S.tool === "text" ? "text" : S.tool === "symbol" || S.tool === "fill" ? "crosshair" : "none"; need(); }
  function setTool(id) {
    if (!TOOLS[id] || V.down) return;
    if (id !== "curve" && V.curve) curveCommit();
    if (id !== S.tool) { endEdit(); SEL = null; }
    S.tool = id; if (TOOLS[id].line) S.lineTool = id;
    syncTools(); updatePanel(); setCursor();
  }
  function setBrush(id) {
    if (!BRUSHES[id] || V.down) return;
    // Textmarker merkt sich seine eigene (Neon-)Farbe, die anderen Pinsel ihre
    if (id === "marker" && S.brush !== "marker") { S.normCol = hexCol(); setHex(S.markCol || NEON[0]); }
    else if (id !== "marker" && S.brush === "marker") { S.markCol = hexCol(); if (S.normCol) setHex(S.normCol); }
    S.brush = id; if (S.tool === "hand" || S.tool === "text" || S.tool === "symbol" || S.tool === "fill") { endEdit(); SEL = null; S.tool = "brush"; } closeFly(); syncTools(); updatePanel(); need(); }
  function syncTools() {
    var g1 = V.root.querySelector('[data-grp="brush"] > .ds-ib'), g2 = V.root.querySelector('[data-grp="line"] > .ds-ib');
    if (g1) { g1.innerHTML = ICONS[BRUSHES[S.brush].icon] + '<i class="ds-car"></i>'; g1.setAttribute("aria-pressed", String(S.tool === "brush")); g1.title = BRUSHES[S.brush].name[lang] + " (B)"; }
    if (g2) { g2.innerHTML = ICONS[TOOLS[S.lineTool].icon] + '<i class="ds-car"></i>'; g2.dataset.tool = S.lineTool; g2.setAttribute("aria-pressed", String(!!TOOLS[S.tool].line)); g2.title = t(S.lineTool) + " (" + TOOLS[S.lineTool].key.toUpperCase() + ")"; }
    ["hand", "stamp", "fill", "text", "symbol"].forEach(function (id) { var hb = V.root.querySelector('.ds-tools > [data-tool="' + id + '"]'); if (hb) hb.setAttribute("aria-pressed", String(S.tool === id)); });
    Array.prototype.forEach.call(V.root.querySelectorAll("[data-brush]"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.brush === S.brush)); });
    Array.prototype.forEach.call(V.root.querySelectorAll(".ds-fly [data-tool]"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.tool === S.tool)); });
  }
  function closeFly() { var open = false; Array.prototype.forEach.call(V.root.querySelectorAll(".ds-fly"), function (f) { if (!f.hidden) open = true; f.hidden = true; }); return open; }
  function onMiniDown(e) {
    var r = V.mini.getBoundingClientRect(), go = function (ev) { var fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height; center(clamp(fx, 0, 1) * WORLD, clamp(fy, 0, 1) * WORLD); V.viewMoved = true; need(); };
    go(e); V.miniDrag = go; e.preventDefault();
  }
  function onMiniMove(e) { if (V && V.miniDrag && e.buttons) V.miniDrag(e); }
  function onMiniUp() { if (V) V.miniDrag = null; }
  function onClick(e) {
    var b = e.target.closest("[data-ds],[data-tool],[data-col],[data-brush],[data-stamp],[data-sdel],[data-ofont],[data-oshape],[data-ofill],[data-obold]"); if (!b) { if (!e.target.closest(".ds-fly")) closeFly(); return; }
    if (b.dataset.ofont || b.dataset.oshape || b.dataset.ofill != null || b.dataset.obold != null) { objButton(b.dataset); return; }
    if (b.dataset.brush) { setBrush(b.dataset.brush); return; }
    if (b.dataset.sdel != null) { var di = +b.dataset.sdel; S.stamps.splice(di, 1); if (S.stampSel >= S.stamps.length) S.stampSel = S.stamps.length - 1; else if (S.stampSel > di) S.stampSel--; updatePanel(); need(); return; }
    if (b.dataset.stamp != null) { S.stampSel = +b.dataset.stamp; updatePanel(); need(); return; }
    if (b.dataset.tool) {
      var grp = b.parentNode && b.parentNode.classList.contains("ds-grp") ? b.parentNode : null;
      if (grp) {   // Gruppenknopf: Werkzeug wählen und Auswahl aufklappen
        var wasTool = grp.dataset.grp === "brush" ? "brush" : S.lineTool, fly = grp.querySelector(".ds-fly"), wasOpen = !fly.hidden;
        closeFly(); setTool(wasTool); fly.hidden = wasOpen; return;
      }
      closeFly(); setTool(b.dataset.tool); return;
    }
    if (b.dataset.col) { setHex(b.dataset.col); updateColorUI(); return; }
    var a = b.dataset.ds;
    if (a === "undo") undo(); else if (a === "redo") redo();
    else if (a === "zin") zoomAt(V.w / 2, V.h / 2, 1.4); else if (a === "zout") zoomAt(V.w / 2, V.h / 2, 1 / 1.4);
    else if (a === "home") { center(WORLD / 2, WORLD / 2, 1); V.viewMoved = true; need(); updateZoom(); }
    else if (a === "exp") { if (V.crop) endCrop(); else startCrop("exp"); }
    else if (a === "help") { var hp = V.root.querySelector("#ds-help"); hp.hidden = !hp.hidden; }
    else if (a === "helpX") V.root.querySelector("#ds-help").hidden = true;
    else if (a === "cropGo") { if (V.crop && V.crop.mode === "stamp") saveStamp(); else exportCrop(); }
    else if (a === "stampNew") startCrop("stamp");
    else if (a === "img") V.root.querySelector("#ds-file").click();
    else if (a === "cropNo") endCrop();
    else if (a === "cmRect" || a === "cmLasso") { S.stLasso = a === "cmLasso"; if (V.crop) { V.crop = { x0: null, mode: V.crop.mode }; syncCropMode(); } need(); }
    else if (a === "odel") deleteSel();
    else if (a === "burn") burn(false); else if (a === "burnAll") burn(true);
    else if (a === "cropFit") {
      var bx = contentBox(); if (!bx) { note(t("cropEmpty")); return; }
      var m = 20; V.crop = { x0: Math.max(0, bx.x0 - m), y0: Math.max(0, bx.y0 - m), x1: Math.min(WORLD, bx.x1 + m), y1: Math.min(WORLD, bx.y1 + m) };
      var zf = Math.min(V.w / (V.crop.x1 - V.crop.x0), V.h / (V.crop.y1 - V.crop.y0)) * 0.8;
      center((V.crop.x0 + V.crop.x1) / 2, (V.crop.y0 + V.crop.y1) / 2, zf); V.viewMoved = true; updateZoom(); need();
    }
  }
  function onInput(e) {
    var el = e.target;
    if (el.dataset.oset) { objSet(el.dataset.oset, +el.value); V.root.querySelector("#ds-v-" + el.dataset.oset).textContent = el.value + RANGES[el.dataset.oset][2]; return; }
    if (el.dataset.fset) { var kf = el.dataset.fset; S.fl[kf] = +el.value; V.root.querySelector("#ds-v-" + kf).textContent = el.value + RANGES[kf][2]; return; }
    if (el.dataset.sset) { var k2 = el.dataset.sset; S.st[k2] = +el.value; V.root.querySelector("#ds-v-" + k2).textContent = el.value + RANGES[k2][2]; need(); return; }
    if (el.dataset.set) { cur()[el.dataset.set] = +el.value; var r = RANGES[el.dataset.set]; V.root.querySelector("#ds-v-" + el.dataset.set).textContent = el.value + r[2];
      if (el.dataset.set === "windDir") { var wa = V.root.querySelector("#ds-warr"); if (wa) wa.style.transform = "rotate(" + el.value + "deg)"; } if (V.curve) curveDraw(); need(); return; }
    if (el.id === "ds-bri") { setHSV(S.h, S.s, +el.value / 100); updateColorUI(); return; }
    if (el.id === "ds-hex") { var m = /^#?([0-9a-f]{6})$/i.exec(el.value.trim()); if (m) { setHex("#" + m[1]); updateColorUI(true); } }
  }

  // ---------- Oberfläche ----------
  function note(s) { var n = V && V.root.querySelector("#ds-note"); if (!n) return; n.textContent = s; n.hidden = !s; clearTimeout(V.noteT); V.noteT = setTimeout(function () { if (V) n.hidden = true; }, 4000); }
  function updateBtns() { if (!V) return; var u = V.root.querySelector('[data-ds="undo"]'), r = V.root.querySelector('[data-ds="redo"]'); if (u) u.disabled = !UNDO.length; if (r) r.disabled = !REDO.length; }
  function updateZoom() { var z = V && V.root.querySelector("#ds-zoom"); if (z) z.textContent = (V.z >= 0.1 ? Math.round(V.z * 100) : (V.z * 100).toFixed(1).replace(".", lang === "de" ? "," : ".")) + " %"; }
  function sl(k, lab, so, attr) { var r = RANGES[k], o = so || cur(); return '<div class="ds-row"><label for="ds-s-' + k + '">' + lab + (k === "windDir" ? '<i class="ds-warr" id="ds-warr" style="transform:rotate(' + o[k] + 'deg)"></i>' : "") + '<span id="ds-v-' + k + '">' + o[k] + r[2] + '</span></label><input type="range" id="ds-s-' + k + '" ' + (attr ? "data-" + attr : so === S.fl ? 'data-fset' : so ? 'data-sset' : 'data-set') + '="' + k + '" min="' + r[0] + '" max="' + r[1] + '" step="1" value="' + o[k] + '"></div>'; }
  // Werte für das Panel: das ausgewählte Objekt der passenden Art, sonst die Vorgaben für neue Objekte
  function objTarget() { var o = selObj(), kind = S.tool === "text" ? "text" : "sym"; return o && o.k === kind ? o : null; }
  function objVals() {
    var o = objTarget();
    if (S.tool === "text") return o ? { fs: o.fs, orot: o.rot, oop: o.op, font: o.font, bold: o.bold } : { fs: S.tx.fs, orot: S.tx.rot, oop: S.tx.op, font: S.tx.font, bold: S.tx.bold };
    return o ? { osize: Math.round(Math.max(o.w, o.h)), orot: o.rot, oop: o.op, lw: o.lw, sh: o.sh, fill: o.fill } : { osize: S.sy.size, orot: S.sy.rot, oop: S.sy.op, lw: S.sy.lw, sh: S.sy.sh, fill: S.sy.fill };
  }
  function objSet(k, v) {   // Regler: Vorgabe für neue Objekte und – falls ausgewählt – das Objekt selbst
    var o = objTarget(), tx = S.tool === "text";
    if (k === "fs") S.tx.fs = v; else if (k === "osize") S.sy.size = v; else if (k === "orot") { if (tx) S.tx.rot = v; else S.sy.rot = v; } else if (k === "oop") { if (tx) S.tx.op = v; else S.sy.op = v; } else if (k === "lw") S.sy.lw = v;
    if (o) objChange(o, k, function (ob) {
      if (k === "fs") ob.fs = v; else if (k === "orot") ob.rot = v; else if (k === "oop") ob.op = v; else if (k === "lw") ob.lw = v;
      else if (k === "osize") { var m = Math.max(ob.w, ob.h) || 1; ob.w *= v / m; ob.h *= v / m; }
      if (V.edit) placeEditor();
    });
    need();
  }
  function objButton(ds) {
    var o = objTarget();
    if (ds.ofont) { S.tx.font = ds.ofont; if (o) objChange(o, "font", function (ob) { ob.font = ds.ofont; }); }
    else if (ds.obold != null) { var nb = !(o ? o.bold : S.tx.bold); S.tx.bold = nb; if (o) objChange(o, "bold", function (ob) { ob.bold = nb; }); }
    else if (ds.oshape) S.sy.sh = ds.oshape;   // Form gilt für das nächste Symbol (gesetzte bleiben, wie sie sind)
    else if (ds.ofill != null) { var nf = +ds.ofill; S.sy.fill = nf; if (o) objChange(o, "fill", function (ob) { ob.fill = nf; }); }
    if (V.edit) placeEditor();
    updatePanel(); need();
  }
  function shapeIcon(sh) {
    var o = { sh: sh, w: 0, h: 0 }, r = SHAPES[sh], m = 22; o.w = r >= 1 ? m : m * r; o.h = r >= 1 ? m / r : m;
    var c = canvas(64, 64), x = c.getContext("2d"); x.scale(2, 2); x.translate(16, 16); objPath(x, o); x.fillStyle = "#1C8FD6"; x.strokeStyle = "#0E5EA3"; x.lineWidth = 1.2; x.fill(); x.stroke();
    return '<img alt="" src="' + c.toDataURL() + '">';
  }
  function objPanel() {
    var tx = S.tool === "text", v = objVals(), o = objTarget(), h = "<h3>" + ICONS[tx ? "text" : "symbol"] + t(tx ? "text" : "symbol") + "</h3>";
    if (tx) {
      h += '<div class="ds-desc">' + t("font") + ': <b class="ds-fcur" style="font-family:' + (FONTS[v.font] || FONTS.sans).replace(/"/g, "'") + '">' + fontName(v.font) + '</b></div><div class="ds-fl" id="ds-fl">' + FCATS.map(function (c) {
          var ids = c[0] === "sys" ? ["sans", "serif", "mono", "hand"] : FLIST.filter(function (f) { return f[2] === c[0]; }).map(function (f) { return f[0]; });
          return '<div class="ds-flh" data-fcat="' + c[0] + '">' + c[1][lang] + "</div>" + ids.map(function (f) { return '<button type="button" data-ofont="' + f + '" aria-pressed="' + (v.font === f) + '" style="font-family:' + FONTS[f].replace(/"/g, "'") + '">' + fontName(f) + "</button>"; }).join("");
        }).join("") + '</div><div class="ds-seg"><button type="button" data-obold="1" aria-pressed="' + !!v.bold + '" style="font-weight:800">' + t("bold") + "</button></div>" + sl("fs", t("fs"), v, "oset");
    } else {
      h += '<div class="ds-shp">' + ["excl", "tri", "rect", "circle", "arrow"].map(function (sh) { return '<button type="button" data-oshape="' + sh + '" aria-pressed="' + (S.sy.sh === sh) + '" title="' + t("sh_" + sh) + '">' + shapeIcon(sh) + "<span>" + t("sh_" + sh) + "</span></button>"; }).join("") + "</div>" +
        '<div class="ds-seg"><button type="button" data-ofill="1" aria-pressed="' + (v.fill === 1) + '">' + t("fillOn") + '</button><button type="button" data-ofill="0" aria-pressed="' + (v.fill === 0) + '">' + t("fillOff") + "</button></div>" +
        sl("osize", t("osize"), v, "oset") + (v.fill ? "" : sl("lw", t("lw"), v, "oset"));
    }
    h += sl("orot", t("orot"), v, "oset") + sl("oop", t("oop"), v, "oset");
    if (o) h += '<p class="ds-desc ds-sel">' + t("selOne") + '</p><button type="button" class="ds-btn ds-pri" data-ds="burn">' + t("burn") + '</button> <button type="button" class="ds-btn" data-ds="odel">' + t("odel") + "</button>";
    if (OBJ.length) h += '<button type="button" class="ds-btn" data-ds="burnAll">' + t("burnAll") + "</button>";
    return h + '<p class="ds-desc">' + t(tx ? "textNote" : "symNote") + '</p><p class="ds-desc">' + t("objTop") + "</p>";
  }
  function updatePanel(recentOnly, fromHex) {
    if (!V) return;
    V.root.style.setProperty("--dscol", color());
    var p = V.root.querySelector("#ds-panel");
    if (recentOnly) { var rc = p.querySelector("#ds-rec"); if (rc) rc.innerHTML = recentHTML(); return; }
    var tool = S.tool, fl0 = p.querySelector("#ds-fl"), keep = V.pTool === tool ? { p: p.scrollTop, f: fl0 ? fl0.scrollTop : 0 } : { p: 0, f: 0 }; V.pTool = tool;
    if (tool === "hand") { p.hidden = true; return; }
    p.hidden = false;
    if (tool === "stamp") {
      p.innerHTML = "<h3>" + ICONS.stamp + t("stamp") + "</h3>" +
        '<button type="button" class="ds-btn ds-pri" data-ds="stampNew">' + t("stampNew") + "</button>" +
        (S.stamps.length ? '<div class="ds-desc">' + t("stampList") + '</div><div class="ds-stl">' + S.stamps.map(function (st, i) {
          return '<div class="ds-st"><button type="button" class="ds-sti" data-stamp="' + i + '" aria-pressed="' + (i === S.stampSel) + '" title="' + st.w + " × " + st.h + ' px"><img alt="" src="' + st.thumb + '"></button><button type="button" class="ds-sdel" data-sdel="' + i + '" title="' + t("stampDel") + '" aria-label="' + t("stampDel") + '">×</button></div>';
        }).join("") + "</div>" : '<p class="ds-desc">' + t("stampNone") + "</p>") +
        sl("scale", t("scale"), S.st) + sl("opacity", t("opacity"), S.st) + sl("rot", t("rot"), S.st) + sl("gap", t("gap"), S.st) +
        '<p class="ds-desc">' + t("stampNote") + "</p>";
      return;
    }
    var B = BRUSHES[S.brush], head = TOOLS[tool].line ? toolIcon(tool) + t(tool) + '<small> · ' + B.name[lang] + "</small>" : ICONS[B.icon] + B.name[lang], ot = !!TOOLS[tool].obj, fill = tool === "fill";
    p.innerHTML = (fill ? "<h3>" + ICONS.fill + t("fillT") + "</h3>" + sl("tol", t("tol"), S.fl) + sl("grow", t("grow"), S.fl) + sl("opacity", t("opacity"), S.fl) + '<p class="ds-desc">' + t("fillNote") + "</p>" :
      ot ? objPanel() : "<h3>" + head + "</h3>" + B.settings.map(function (k) { return sl(k, t(k)); }).join("") +
      '<p class="ds-desc">' + t(B.note) + "</p>" + (S.brush === "spray" ? '<p class="ds-desc">' + t("windNote") + "</p>" : "") + (TOOLS[tool].line ? '<p class="ds-desc">' + t(tool === "ruler" ? "rulerNote" : "curveNote") + "</p>" : '<p class="ds-desc">' + t("smoothNote") + "</p>")) +
      '<h3 class="ds-h2">' + t("colour") + '</h3>' + (!ot && !fill && B.neon ? '<div class="ds-desc">' + t("neon") + '</div><div class="ds-rec ds-neon">' + NEON.map(function (c) { return '<button type="button" data-col="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"></button>'; }).join("") + "</div>" : "") + '<div class="ds-wheelw"><canvas class="ds-wheel" id="ds-wheel" width="380" height="380" aria-label="' + t("colour") + '"></canvas></div>' +
      '<div class="ds-row ds-rgb"><label for="ds-bri">' + t("bright") + '<span id="ds-briv">' + Math.round(S.v * 100) + ' %</span></label><input type="range" id="ds-bri" min="0" max="100" step="1" value="' + Math.round(S.v * 100) + '"></div>' +
      '<div class="ds-col"><span class="ds-orb" style="background:' + color() + '"></span><input type="text" id="ds-hex" value="' + hexCol() + '" maxlength="7" spellcheck="false" aria-label="' + t("colour") + ' Hex"></div>' +
      '<div id="ds-rec">' + recentHTML() + "</div>" + (tool === "brush" ? '<p class="ds-desc">' + t("brushNote") + "</p>" : "");
    V.wheelV = -1; drawWheel(); updateColorUI();
    var wc = p.querySelector("#ds-wheel"); wc.addEventListener("pointerdown", onWheelDown);
    p.scrollTop = keep.p;
    var fl = p.querySelector("#ds-fl");
    if (fl) {   // Schriftliste: Kategorien laden, sobald sie ins Bild scrollen
      fl.scrollTop = keep.f;
      var heads = fl.querySelectorAll("[data-fcat]");
      if (window.IntersectionObserver) { var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { loadFontCat(x.target.dataset.fcat); io.unobserve(x.target); } }); }, { root: fl, rootMargin: "120px" }); Array.prototype.forEach.call(heads, function (h) { if (h.dataset.fcat !== "sys") io.observe(h); }); }
      else FCATS.forEach(function (c) { loadFontCat(c[0]); });
    }
  }
  // Farbkreis: Winkel = Farbton, Abstand zur Mitte = Sättigung, darunter ein Regler für die Helligkeit
  function drawWheel() {
    var c = V.root.querySelector("#ds-wheel"); if (!c) return;
    var W = c.width, r = W / 2, x = c.getContext("2d");
    if (V.wheelV !== S.v || !V.wheelImg) {
      var id = x.createImageData(W, W), d = id.data;
      for (var yy = 0; yy < W; yy++) for (var xx = 0; xx < W; xx++) {
        var dx = xx - r + 0.5, dy = yy - r + 0.5, dist = Math.sqrt(dx * dx + dy * dy), o = (yy * W + xx) * 4;
        if (dist > r) continue;
        var hue = (Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360, c3 = hsv2rgb(hue, Math.min(1, dist / (r - 1)), S.v);
        d[o] = c3[0]; d[o + 1] = c3[1]; d[o + 2] = c3[2]; d[o + 3] = dist > r - 1 ? Math.round((r - dist) * 255) : 255;
      }
      V.wheelImg = id; V.wheelV = S.v;
    }
    x.putImageData(V.wheelImg, 0, 0);
    var an = (S.h - 90) * Math.PI / 180, mx = r + Math.cos(an) * S.s * (r - 1), my = r + Math.sin(an) * S.s * (r - 1);
    x.lineWidth = 4; x.strokeStyle = "rgba(0,0,0,.55)"; x.beginPath(); x.arc(mx, my, 11, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 3; x.strokeStyle = "#fff"; x.beginPath(); x.arc(mx, my, 9, 0, Math.PI * 2); x.stroke();
  }
  function onWheelDown(e) {
    var c = e.currentTarget; e.preventDefault();
    try { c.setPointerCapture(e.pointerId); } catch (er) {}
    var pick = function (ev) { var r = c.getBoundingClientRect(), dx = ev.clientX - r.left - r.width / 2, dy = ev.clientY - r.top - r.height / 2, R = r.width / 2; setHSV((Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360, Math.min(1, Math.hypot(dx, dy) / R), S.v); updateColorUI(); };
    pick(e);
    var mv = function (ev) { pick(ev); }, up = function () { c.removeEventListener("pointermove", mv); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up); };
    c.addEventListener("pointermove", mv); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
  }
  // Farbe ändern, ohne das Panel neu zu bauen (sonst bricht das Ziehen ab)
  function updateColorUI(fromHex) {
    V.root.style.setProperty("--dscol", color());
    var p = V.root.querySelector("#ds-panel"), o = p.querySelector(".ds-orb"); if (o) o.style.background = color();
    var hx = p.querySelector("#ds-hex"); if (hx && !fromHex) hx.value = hexCol();
    var br = p.querySelector("#ds-bri"); if (br) { br.value = Math.round(S.v * 100); var full = hsv2rgb(S.h, S.s, 1); br.style.setProperty("--lo", "#000"); br.style.setProperty("--hi", "rgb(" + full.join(",") + ")"); p.querySelector("#ds-briv").textContent = Math.round(S.v * 100) + " %"; }
    drawWheel();
    var so = (S.tool === "text" || S.tool === "symbol") && selObj(), hc = hexCol();
    if (so && so.col !== hc) objChange(so, "col", function (o) { o.col = hc; if (V.edit) placeEditor(); });
    syncTools(); need();
  }
  function recentHTML() { return S.recent.length ? '<div class="ds-desc">' + t("recent") + '</div><div class="ds-rec">' + S.recent.map(function (c) { return '<button type="button" data-col="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="' + c + '"></button>'; }).join("") + "</div>" : ""; }
  function btn(id, act) { return '<button type="button" class="ds-ib" data-ds="' + act + '" title="' + t(id) + '" aria-label="' + t(id) + '">' + ICONS[id] + "</button>"; }
  function html() {
    return DEFS + '<div class="ds" id="ds-root"><canvas class="ds-cv" id="ds-cv"></canvas>' +
      '<header class="ds-top ds-glass"><a class="ds-back" href="#">← ' + t("back") + '</a><b class="ds-title">' + t("title") + '</b><span class="ds-ver">v' + VERSION + "</span>" +
      '<span class="ds-sep"></span><div class="ds-tools">' +
        '<div class="ds-grp" data-grp="brush"><button type="button" class="ds-ib" data-tool="brush" aria-label="' + t("brush") + '"></button><div class="ds-fly ds-glass" hidden><b>' + t("brushes") + "</b>" +
          Object.keys(BRUSHES).map(function (id, i) { return '<button type="button" class="ds-fi" data-brush="' + id + '">' + ICONS[BRUSHES[id].icon] + "<span>" + BRUSHES[id].name[lang] + "</span><kbd>" + (i + 1) + "</kbd></button>"; }).join("") + "</div></div>" +
        '<div class="ds-grp" data-grp="line"><button type="button" class="ds-ib" data-tool="ruler" aria-label="' + t("lines") + '"></button><div class="ds-fly ds-glass" hidden><b>' + t("lines") + "</b>" +
          ["ruler", "curve"].map(function (id) { return '<button type="button" class="ds-fi" data-tool="' + id + '">' + ICONS[TOOLS[id].icon] + "<span>" + t(id) + "</span><kbd>" + TOOLS[id].key.toUpperCase() + "</kbd></button>"; }).join("") + "</div></div>" +
        '<button type="button" class="ds-ib" data-tool="stamp" title="' + t("stamp") + ' (S)" aria-label="' + t("stamp") + '">' + ICONS.stamp + "</button>" +
        '<button type="button" class="ds-ib" data-tool="fill" title="' + t("fillT") + ' (G)" aria-label="' + t("fillT") + '">' + ICONS.fill + "</button>" +
        '<button type="button" class="ds-ib" data-tool="text" title="' + t("text") + ' (T)" aria-label="' + t("text") + '">' + ICONS.text + "</button>" +
        '<button type="button" class="ds-ib" data-tool="symbol" title="' + t("symbol") + ' (Y)" aria-label="' + t("symbol") + '">' + ICONS.symbol + "</button>" +
        '<button type="button" class="ds-ib" data-tool="hand" title="' + t("hand") + ' (H)" aria-label="' + t("hand") + '">' + ICONS.hand + "</button></div>" +
      '<span class="ds-sep"></span>' + btn("undo", "undo") + btn("redo", "redo") +
      '<span class="ds-grow"></span>' + btn("zout", "zout") + '<span class="ds-zoom" id="ds-zoom"></span>' + btn("zin", "zin") + btn("home", "home") +
      '<span class="ds-sep"></span>' + btn("img", "img") + btn("exp", "exp") + btn("help", "help") + '<input type="file" id="ds-file" accept="image/*" hidden></header>' +
      '<aside class="ds-panel ds-glass" id="ds-panel"></aside>' +
      '<div class="ds-bl"><canvas class="ds-mini ds-glass" id="ds-mini" title="100.000 × 100.000"></canvas><span class="ds-pos ds-glass" id="ds-pos">–</span></div>' +
      '<div class="ds-crop ds-glass" id="ds-crop" hidden><b>' + t("cropH") + '</b><span class="ds-cdim" id="ds-cdim">–</span><span class="ds-desc">' + t("cropHint") + '</span><div class="ds-seg" id="ds-cmode" hidden><button type="button" data-ds="cmRect">' + t("cmRect") + '</button><button type="button" data-ds="cmLasso">' + t("cmLasso") + '</button></div><span class="ds-cwarn" id="ds-cwarn" hidden>' + t("cropMax") + "</span>" +
        '<div class="ds-cb"><button type="button" class="ds-btn" data-ds="cropFit">' + t("cropFit") + '</button><button type="button" class="ds-btn ds-pri" data-ds="cropGo" disabled>' + t("cropGo") + '</button><button type="button" class="ds-btn" data-ds="cropNo">' + t("cancel") + " (Esc)</button></div></div>" +
      '<div class="ds-help ds-glass" id="ds-help" hidden><button type="button" class="ds-ib ds-x" data-ds="helpX" aria-label="×">' + ICONS.close + "</button><b>" + t("title") + "</b><p>" + t("helpTxt") + "</p></div>" +
      '<div class="ds-drop" id="ds-drop" hidden><span class="ds-glass">' + t("imgDrop") + '</span></div>' +
      '<div class="ds-note ds-glass" id="ds-note" hidden></div></div>';
  }
  var CSS = ".ds{color-scheme:light;-webkit-user-select:none;user-select:none;position:fixed;inset:0;z-index:75;background:#BFCCD8;overflow:hidden;font-family:var(--f-body);color:#12324F;--dsink:#12324F}" +
    ".ds *{font-style:normal}" +
    ".ds-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:none}" +
    ".ds-glass{background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(214,238,255,.7));border:1px solid rgba(255,255,255,.95);box-shadow:0 6px 22px rgba(16,58,104,.25),inset 0 1px 0 #fff;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}" +
    ".ds-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:6px;padding:6px max(12px,env(safe-area-inset-right,0px)) 6px max(12px,env(safe-area-inset-left,0px));border-width:0 0 1px;flex-wrap:wrap}" +
    ".ds-back{font:600 .9rem var(--f-body);color:#0E5EA3;text-decoration:none;padding:6px 8px}.ds-back:hover{text-decoration:underline}" +
    ".ds-title{font:600 1.05rem var(--f-display);margin-left:4px}.ds-ver{font:600 .72rem var(--f-body);color:#3D6688;border:1px solid rgba(14,94,163,.35);padding:1px 7px}" +
    ".ds-sep{width:1px;height:28px;background:rgba(14,94,163,.25);margin:0 6px}.ds-grow{flex:1}" +
    ".ds-tools{display:flex;gap:4px}" +
    ".ds-ib{width:40px;height:40px;display:grid;place-items:center;padding:4px;border:1px solid transparent;background:transparent;cursor:pointer;transition:background .12s,border-color .12s,transform .08s}" +
    ".ds-ib svg{width:30px;height:30px;display:block;filter:drop-shadow(0 1px 1.5px rgba(10,50,90,.35))}" +
    ".ds-ib:hover{background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.95),rgba(140,214,250,.45));border-color:rgba(255,255,255,.95)}" +
    ".ds-ib:active{transform:translateY(1px)}.ds-ib[disabled]{opacity:.35;cursor:default;background:transparent}" +
    ".ds-ib[aria-pressed=true]{background:radial-gradient(circle at 50% 35%,#fff,rgba(98,203,243,.75));border-color:#62CBF3;box-shadow:0 0 0 2px rgba(98,203,243,.45),inset 0 1px 0 #fff}" +
    ".ds-grp{position:relative}.ds-grp>.ds-ib{position:relative}.ds-car{position:absolute;right:1px;bottom:1px;width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid #0E5EA3;transform:rotate(-45deg)}" +
    ".ds-fly{position:absolute;left:0;top:46px;z-index:5;min-width:210px;padding:8px;display:flex;flex-direction:column;gap:2px}.ds-fly[hidden]{display:none}.ds-fly b{font:600 .72rem var(--f-body);letter-spacing:.1em;text-transform:uppercase;color:#3D6688;padding:2px 6px 6px}" +
    ".ds-fi{display:flex;align-items:center;gap:10px;padding:6px 8px;border:1px solid transparent;background:transparent;cursor:pointer;font:600 .9rem var(--f-body);color:#12324F;text-align:left}.ds-fi svg{width:30px;height:30px;flex:none;filter:drop-shadow(0 1px 1.5px rgba(10,50,90,.35))}.ds-fi span{flex:1}" +
    ".ds-fi kbd{font:600 .72rem var(--f-body);color:#3D6688;border:1px solid rgba(14,94,163,.35);padding:0 5px}.ds-fi:hover{background:radial-gradient(circle at 30% 40%,rgba(255,255,255,.95),rgba(140,214,250,.45));border-color:rgba(255,255,255,.95)}" +
    ".ds-fi[aria-pressed=true]{background:radial-gradient(circle at 30% 35%,#fff,rgba(98,203,243,.6));border-color:#62CBF3}" +
    ".ds-warr{position:relative;display:inline-block;width:22px;height:12px;margin:0 auto 0 8px;align-self:center}.ds-warr::before{content:'';position:absolute;left:1px;right:6px;top:5px;height:2px;background:#0E5EA3}.ds-warr::after{content:'';position:absolute;right:0;top:1px;border-left:8px solid #0E5EA3;border-top:5px solid transparent;border-bottom:5px solid transparent}" +
    ".ds-panel h3 small{font:500 .8rem var(--f-body);color:#3D6688}" +
    ".ds-wheelw{display:flex;justify-content:center}.ds-wheel{width:156px;height:156px;border-radius:50%;cursor:crosshair;touch-action:none;box-shadow:0 0 0 1px rgba(14,94,163,.35),0 3px 10px rgba(10,50,90,.25)}" +
    ".ds-zoom{min-width:56px;text-align:center;font:600 .85rem var(--f-body);font-variant-numeric:tabular-nums}" +
    ".ds-panel{position:absolute;left:max(12px,env(safe-area-inset-left,0px));top:70px;width:250px;max-height:calc(100% - 285px);overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}" +
    ".ds-panel[hidden]{display:none}" +
    ".ds-panel h3{display:flex;align-items:center;gap:8px;margin:0;font:600 .95rem var(--f-display)}.ds-panel h3 svg{width:26px;height:26px}.ds-h2{margin-top:4px!important}" +
    ".ds-row{display:flex;flex-direction:column;gap:4px}.ds-row label{display:flex;justify-content:space-between;font:600 .84rem var(--f-body)}.ds-row label span{color:#3D6688;font-weight:500;font-variant-numeric:tabular-nums}" +
    ".ds-row input{width:100%;accent-color:#1C8FD6;margin:0}" +
    ".ds-rgb input{-webkit-appearance:none;appearance:none;height:12px;background:linear-gradient(90deg,var(--lo),var(--hi));border:1px solid rgba(14,94,163,.35)}" +
    ".ds-rgb input::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#8EDCFA 45%,#1572C2);border:1px solid #0E5EA3;cursor:pointer}" +
    ".ds-rgb input::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#8EDCFA 45%,#1572C2);border:1px solid #0E5EA3;cursor:pointer}" +
    ".ds-col{display:flex;align-items:center;gap:10px}.ds-orb{width:40px;height:40px;border-radius:50%;flex:none;border:1px solid rgba(10,50,90,.5);box-shadow:inset 0 -6px 10px rgba(0,0,0,.25),inset 0 6px 8px rgba(255,255,255,.6),0 2px 5px rgba(10,50,90,.3)}" +
    ".ds-col input{width:100%;font:600 .9rem ui-monospace,SFMono-Regular,Menlo,monospace;padding:7px 8px;border:1px solid rgba(14,94,163,.4);background:rgba(255,255,255,.85);color:#12324F}" +
    ".ds-desc{margin:0;color:#3D6688;font-size:.8rem;line-height:1.4}" +
    ".ds-rec{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}.ds-rec button{width:22px;height:22px;border-radius:50%;border:1px solid rgba(10,50,90,.45);cursor:pointer;padding:0;box-shadow:inset 0 3px 4px rgba(255,255,255,.55)}" +
    ".ds-bl{position:absolute;left:max(12px,env(safe-area-inset-left,0px));bottom:max(12px,env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:6px;align-items:flex-start}" +
    ".ds-mini{width:150px;height:150px;cursor:pointer;touch-action:none}" +
    ".ds-pos{font:600 .78rem var(--f-body);font-variant-numeric:tabular-nums;padding:3px 8px}" +
    ".ds-crop{position:absolute;left:50%;transform:translateX(-50%);top:66px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 16px;max-width:calc(100% - 24px);text-align:center}" +
    ".ds-crop[hidden],.ds-help[hidden],.ds-note[hidden]{display:none}" +
    ".ds-cdim{font:600 1.3rem var(--f-display);font-variant-numeric:tabular-nums;color:#0E5EA3}.ds-cwarn{color:#B03A20;font-size:.84rem;font-weight:600}" +
    ".ds-cb{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}" +
    ".ds-btn{font:600 .88rem var(--f-body);padding:8px 14px;border:1px solid rgba(14,94,163,.45);background:linear-gradient(180deg,#fff,#DDEFFC);color:#12324F;cursor:pointer;box-shadow:inset 0 1px 0 #fff}" +
    ".ds-btn:hover{border-color:#1C8FD6}.ds-btn[disabled]{opacity:.45;cursor:default}" +
    ".ds-pri{background:linear-gradient(180deg,#E9FAFF 0%,#62CBF3 48%,#1C8FD6 52%,#1373C4 100%);color:#fff;border-color:#0E5EA3;text-shadow:0 1px 1px rgba(0,40,80,.5)}" +
    ".ds-help{position:absolute;right:max(12px,env(safe-area-inset-right,0px));top:66px;width:min(360px,calc(100% - 24px));padding:12px 16px;font-size:.88rem;line-height:1.5}.ds-help p{margin:6px 0 0}.ds-x{position:absolute;right:6px;top:6px;width:32px;height:32px}.ds-x svg{width:24px;height:24px}" +
    ".ds-stl{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.ds-st{position:relative}" +
    ".ds-sti{width:100%;aspect-ratio:1;display:grid;place-items:center;padding:4px;cursor:pointer;border:1px solid rgba(14,94,163,.35);background:repeating-conic-gradient(#fff 0 25%,#E3EEF7 0 50%) 0 0/12px 12px}" +
    ".ds-sti img{max-width:100%;max-height:100%;image-rendering:auto}.ds-sti[aria-pressed=true]{border-color:#1C8FD6;box-shadow:0 0 0 2px rgba(98,203,243,.7)}" +
    ".ds-sdel{position:absolute;right:-5px;top:-5px;width:18px;height:18px;padding:0;border-radius:50%;border:1px solid #0E5EA3;background:#fff;color:#0E5EA3;font:700 12px/1 var(--f-body);cursor:pointer}.ds-sdel:hover{background:#E2621B;color:#fff;border-color:#E2621B}" +
    ".ds-drop{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(19,115,196,.18);outline:3px dashed #1373C4;outline-offset:-14px;pointer-events:none}.ds-drop[hidden]{display:none}.ds-drop span{padding:12px 18px;font:600 1rem var(--f-body)}" +
    ".ds-note{position:absolute;left:50%;transform:translateX(-50%);bottom:max(16px,env(safe-area-inset-bottom,0px));padding:8px 14px;font:600 .88rem var(--f-body)}" +
    ".ds-ta{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:1px dashed rgba(14,94,163,.85);background:rgba(255,255,255,.08);resize:none;overflow:hidden;white-space:pre;transform-origin:0 0;-webkit-user-select:text;user-select:text}" +
    ".ds-seg{display:flex;flex-wrap:wrap;gap:4px}.ds-seg button{flex:1;min-width:46px;padding:6px 6px;font-size:.86rem;border:1px solid rgba(14,94,163,.4);background:linear-gradient(180deg,#fff,#E3F2FC);color:#12324F;cursor:pointer}" +
    ".ds-seg button[aria-pressed=true]{background:radial-gradient(circle at 50% 30%,#fff,rgba(98,203,243,.75));border-color:#1C8FD6;box-shadow:0 0 0 2px rgba(98,203,243,.4)}" +
    ".ds-shp{display:grid;grid-template-columns:repeat(auto-fill,minmax(60px,1fr));gap:4px}.ds-shp button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 2px;border:1px solid rgba(14,94,163,.35);background:linear-gradient(180deg,#fff,#E3F2FC);cursor:pointer;font:600 .62rem var(--f-body);color:#12324F}" +
    ".ds-shp img{width:32px;height:32px}.ds-shp button[aria-pressed=true]{border-color:#1C8FD6;box-shadow:0 0 0 2px rgba(98,203,243,.6);background:radial-gradient(circle at 50% 30%,#fff,rgba(98,203,243,.5))}" +
    ".ds-fl{height:270px;flex:0 0 auto;overflow:auto;display:flex;flex-direction:column;border:1px solid rgba(14,94,163,.35);background:rgba(255,255,255,.6);margin-bottom:4px}" +
    ".ds-fl button{display:block;width:100%;text-align:left;padding:5px 9px;border:0;border-bottom:1px solid rgba(14,94,163,.12);background:transparent;color:#12324F;cursor:pointer;font-size:1.05rem;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:30px}" +
    ".ds-fl button:hover{background:rgba(98,203,243,.22)}.ds-fl button[aria-pressed=true]{background:radial-gradient(circle at 30% 30%,#fff,rgba(98,203,243,.7));box-shadow:inset 0 0 0 1px #1C8FD6}" +
    ".ds-flh{position:sticky;top:0;z-index:1;padding:4px 9px;font:600 .72rem var(--f-body);letter-spacing:.04em;text-transform:uppercase;color:#0E5EA3;background:linear-gradient(180deg,#F4FBFF,#DDEFFC);border-bottom:1px solid rgba(14,94,163,.25)}" +
    ".ds-fcur{font-size:1rem;color:#12324F}#ds-cmode{margin:4px 0}" +
    ".ds-sel{color:#0E5EA3;font-weight:600}.ds-neon button{width:26px;height:26px}" +
    "@media (max-width:760px){.ds-bl{bottom:70px}.ds-panel{top:auto;bottom:250px;width:min(250px,calc(100% - 24px));max-height:40%}.ds-title,.ds-ver{display:none}.ds-sep{margin:0 2px}.ds-ib{width:36px;height:36px}.ds-ib svg{width:26px;height:26px}.ds-mini{width:110px;height:110px}}";

  function layout() {
    if (!V) return;
    var r = V.root.querySelector("#ds-root").getBoundingClientRect(), dpr = window.devicePixelRatio || 1, cx = V.w ? V.vx + V.w / 2 / V.z : WORLD / 2, cy = V.h ? V.vy + V.h / 2 / V.z : WORLD / 2;
    V.w = r.width; V.h = r.height; V.dpr = dpr;
    V.cv.width = Math.round(V.w * dpr); V.cv.height = Math.round(V.h * dpr);
    var ms = V.mini.getBoundingClientRect(); V.mini.width = Math.round(ms.width * dpr); V.mini.height = Math.round(ms.height * dpr);
    center(cx, cy); V.miniDirty = true; need();
  }
  var raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!V) return;
    if (V.down && TOOLS[S.tool].tick) TOOLS[S.tool].tick();
    if (V.need) { V.need = false; render(); }
  }
  function injectCSS() { var o = document.getElementById("ds-css"); if (o) o.remove(); var s = document.createElement("style"); s.id = "ds-css"; s.textContent = CSS; document.head.appendChild(s); }
  function mount(el, l) {
    unmount();
    lang = l === "en" ? "en" : "de";
    injectCSS();
    el.innerHTML = html();
    V = { root: el, need: true, ov: document.body.style.overflow };
    V.cv = el.querySelector("#ds-cv"); V.ctx = V.cv.getContext("2d"); V.mini = el.querySelector("#ds-mini");
    document.body.style.overflow = "hidden";
    var v0 = S.view || { x: WORLD / 2, y: WORLD / 2, z: 1 };
    V.z = v0.z; V.w = 0; V.h = 0; layout(); center(v0.x, v0.y, v0.z);
    V.cv.addEventListener("pointerdown", onDown); window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
    V.cv.addEventListener("wheel", onWheel, { passive: false }); V.cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    V.cv.addEventListener("pointerleave", function () { if (V && !V.down) { V.hover = null; need(); } });
    V.mini.addEventListener("pointerdown", onMiniDown); window.addEventListener("pointermove", onMiniMove); window.addEventListener("pointerup", onMiniUp);
    el.addEventListener("click", onClick); el.addEventListener("input", onInput);
    el.querySelector("#ds-file").addEventListener("change", function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) insertImage(f, V.vx + V.w / 2 / V.z, V.vy + V.h / 2 / V.z); });
    V.dragN = 0;
    el.addEventListener("dragenter", onDragIn); el.addEventListener("dragover", onDragOver); el.addEventListener("dragleave", onDragOut); el.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKeyUp); window.addEventListener("blur", onBlur); window.addEventListener("resize", layout);
    syncTools(); updatePanel(); updateBtns(); updateZoom(); setCursor();
    OBJ.forEach(function (o) { if (o.k === "text") needFont(o.font); });
    raf = requestAnimationFrame(loop);
  }
  function unmount() {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    if (!V) return;
    if (V.down) { V.down = false; commitStroke(); }
    if (V.curve) curveCommit();
    S.view = { x: V.vx + V.w / 2 / V.z, y: V.vy + V.h / 2 / V.z, z: V.z };
    window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("pointermove", onMiniMove); window.removeEventListener("pointerup", onMiniUp);
    window.removeEventListener("paste", onPaste);
    window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlur); window.removeEventListener("resize", layout);
    document.body.style.overflow = V.ov || "";
    PTR.clear(); V = null;
  }
  window.DrawSpace = { mount: mount, unmount: unmount, BRUSHES: BRUSHES, TOOLS: TOOLS, STAMPS: STAMPS,
    _debug: function () { return { DOC: DOC, V: V, S: S, UNDO: UNDO, exportCrop: exportCrop, contentBox: contentBox, insertImage: insertImage, saveStamp: saveStamp, objs: function () { return OBJ; }, sel: function () { return SEL; } }; } };
})();
