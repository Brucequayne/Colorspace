# Asset Creator – Aufbau

3D-Werkzeug von Color Space für eigene Assets mit GLB-Export. **v0.1** (15.12.2026): Grundstruktur + Tree Creator. **v0.12**: Building Creator. **v0.13**: Halle, Abstufungen, Hochhäuser. **v0.14**: Rock Creator, Paletten, Texturen. **v0.15**: prozedurales Ziegel-Material. **v0.22**: Weapon Creator. **v0.23**: Planet Creator.

## Dateien
- `assetcreator.js` (Hauptordner): Lader, `window.AssetCreator.mount/unmount`, Modulliste `MODULES`, Import-Map `ac/…`.
- `assetcreator/src/core.js`: Namensraum `AC`, Texte `L2`, Zufall `rng(seed)`, Farben (`hex2lin`: sRGB → linear), Editor-Register (`registerEditor`, `sanitize`).
- `mesh.js`: gemeinsames Netz-Format. `MeshBuilder` (pos/nor/col/idx), `tube()` (Röhre mit Spitze/Deckel), `triFlat()`, `finish(flat)`, `icosa(sub)`, Vektor-Helfer `V`.
- `glb.js`: `buildGLB(parts, meta)` → ArrayBuffer (glTF 2.0 binär, POSITION/NORMAL/COLOR_0/Indizes, ein Material je Teil).
- `store.js`: Autospeicher (`localStorage`, Schlüssel `colorspace-assetcreator-v1`) und Projektdatei-Format (`colorspace-asset-project`).
- `viewport.js`: three.js-Ansicht, Bahnkamera von Hand, Licht, Boden, Raster, Maßstab-Figur, Rendern nur bei Änderung.
- `panel.js`: baut die Einstellungs-Leiste aus dem Parameter-Schema des Editors (range, select, color, bool, seed).
- `main.js`: Hülle (Startmenü, Editor, Aufbau, Export, Rückgängig, Autospeicher, Creme-Design als CSS-Variablen `--c-*`).
- `editors/index.js`: Liste der Editoren (+ `PLANNED` = Karten „Kommt bald“ im Startmenü). `editors/tree.js`: Tree Creator. `editors/building.js`: Building Creator. `editors/rock.js`: Rock Creator. `editors/weapon.js`: Weapon Creator (mit `weapon/mask.js`, `weapon/paint.js`, `weapon/gen.js`).
- `procedural.js`: prozedurale Materialien (seit v0.15): Ziegel wie Blenders Brick Texture als JS-Formel, GLSL-Shader und Blender-Skript.
- `textures.js`: prozedurale Kacheltexturen (Fassaden, Dächer) und das Mauerwerk-Raster (seit v0.14).

## Neuen Editor einbauen
1. Datei `editors/<name>.js`: am Ende `registerEditor({ id, name, desc, icon, version, groups, params, presets, keep, build })`. `desc` und `icon` (SVG, `currentColor`) erscheinen auf der Karte im Startmenü.
   - `params`: Liste von `{ k, g (Gruppe), type: range|select|color|bool|seed, l: L2(…), def, min, max, step, u }`.
   - `build(params)` gibt `{ parts: [{ name, mesh, doubleSided, rough }] }` zurück. `mesh` kommt aus `MeshBuilder.finish(flat)`.
2. Zeile `import "ac/editors/<name>.js";` in `editors/index.js` (und aus `PLANNED` streichen).
3. Zeile `"editors/<name>.js"` in `MODULES` von `assetcreator.js`.
Leiste, Vorlagen, Autospeicher, Projektdatei, Rückgängig und GLB-Export funktionieren dann ohne weiteren Code.

## Konventionen
- Maßstab 1 Einheit = 1 Meter, Y nach oben, Boden bei 0. Farben als Vertex-Farben (keine Texturen bis auf Weiteres).
- Gleicher Seed = gleiches Ergebnis. Zufall, der nicht die Form ändern soll (z. B. Blätter), läuft über eigene `rng`-Ströme je Teil.
- Der Autospeicher hält je Editor einen Stand (`projects[editorId]`), Fremdwerte laufen über `sanitize`.

## Tree Creator (v0.1)
Rekursive Äste (`grow`): Stamm → Hauptäste → Unteräste (bis 3 Ebenen), Kurve mit fester Biegeachse plus Schwerkraft, Radius verjüngt, Astansatz mit Drehwinkel je Ast, Krone als Kegelform.
Blätter an den Enden der letzten Ebene: Klumpen (Ikosaeder, Low), Raute (Mid), gewölbtes Blatt (High), Nadeln. Detailgrad `poly` (low/mid/high) steuert Rundung, Segmente, Kugel-Unterteilung und Blattmenge. Obergrenze 60 000 Blätter.

## Geplant
Building Creator (modulare Häuser), Car Creator (aus Raycrr `carmesh.js`/`carbau.js`), weitere Exportformate (OBJ, Color-Space-JSON), Texturen.

## v0.11 (15.12.2026)
- **Vollbild:** `assetcreator` steht in `FULL` der Startseite. `.ac` liegt `position:fixed; inset:0; z-index:40` über allem, `html` bekommt beim Öffnen `overflow:hidden` (wird beim Schließen zurückgesetzt). Der Patchnotes-Knopf der Startseite (`.fbar`) schwebt unten rechts.
- **Startmenü** (`#ac-menu`, `menuHTML()`): Karten aus `EDITORS` + `PLANNED`, „Zuletzt: …“ aus dem Autospeicher. `openEditor(id)` erzeugt die 3D-Ansicht, `showMenu()` speichert und gibt sie wieder frei (spart Grafikspeicher im Menü). Start immer im Menü.
- **Design:** Creme-Töne als CSS-Variablen auf `.ac` (`--c-bg #DCD3C1`, `--c-panel`, `--c-card`, `--c-line`, `--c-ink`, `--c-acc #5B8A86`), Radien 10–18 px. Viewport-Farben in `viewport.js`.
- **Tree Creator, organisches Wachstum:** Gerüst je Ast fein in 15-cm-Schritten (`STEP`), Netz per `POLY[..].seg` ausgedünnt, Knickstellen bleiben in Mid/High (`poly.kinks`).
  Je Schritt: feste Biegung (`bend`), Schlängeln (`wobble`, Zufallsrichtung mit Trägheit 0,82), Knicke (`kink`, Wahrscheinlichkeit je Schritt = 15 cm / Abstand, Abstand 2,6 m → 0,6 m, Winkel bis ≈ 46°),
  Schwerkraft, Lichtstreben (`photo`, wächst zur Spitze hin), Schiefe (`asym`, Richtung aus dem Seed). Radius mit geglättetem Rauschen (`knots`), Ringpunkte verschoben (`barkRough`, `tube(..., {rough, rnd})`).
  Astverteilung: `attachJitter` (Höhe und Drehung), `lenVar`, `prune` (Ast fällt weg, Zufall vorher gezogen). Stammgabelung: `forks`, `forkAt`, `forkAngle` (Stamm-Unterteil mit `capEnd`, Leittriebe als Ebene 0 mit `zone.fork`).
  Zufall: `hsh(seed, i)` gibt jedem Ast, jeder Gabel und jedem Blattbüschel einen eigenen `rng`-Strom.
- Vorlagen neu: Knorrige Eiche (`eiche`), Windflüchter (`wind`).

## v0.12 (15.12.2026): Building Creator
- **Datei** `editors/building.js`. Haustyp über Parameter `btype` (bisher nur `block`); neue Typen kommen als weitere Option dazu und teilen sich Fassaden-, Fenster-, Balkon-, EG-, Dach- und Technik-Code.
- **Aufbau:** Haus mittig auf (0,0,0), Breite = `bays × bayW` (X), Tiefe = `baysZ × bayW` (Z), Höhe = `gfH + (floors − 1) × floorH`. Vier Fassaden als `frame(O, U, len)` mit eigenem System u (entlang), v (Höhe), w (außen); N = U × Y.
  Fassaden sind Flächen (keine Wandstärke), Fensteröffnungen echte Löcher mit Laibung (`reveal`). Wandstücke je Achse und Geschoss über `wallPiece()` (Muster je Fassadenart), Öffnungen über `opening()`.
- **Netze/Materialien:** `Geo`-Helfer (quad mit Wunsch-Normale, hexa/box/obox/beam/cyl/pipe). Fünf Teile: Fassade, Glas (doppelseitig), Rahmen und Details, Dach (doppelseitig), Metall (`metal: 0.35`). Alles Flat Shading, Vertex-Farben.
- **Zufall:** `hash(seed, …)` je Fenster (`s·100000 + f·1000 + b`), je Balkon-Spalte, je EG-Achse, Dach-Assets (`9`). `vary` steuert Farbschwankung, Schilderfarben, Balkon-Versatz.
- **Dach:** `frustum(außen, innen, yb, yt)` baut Walm/Sattel/Mansarde, Giebeldreiecke separat. `roofY(x,z)` für Schornsteine. Dach-Assets nur auf Flachdach, Platzsuche über ein 0,5-m-Raster (`place()`).
- **Griffe (neu im Kern):** Editor liefert `handles(params)` → `[{ id, k, pos, dir, per, sym, color, l }]`. `viewport.setHandles()` zeichnet Pfeile (immer sichtbar), Ziehen projiziert die Maus auf die Bildschirm-Achse; `main.onHandle()` rechnet `start + Weg × (sym ? 2 : 1) / per` in ganze Schritte um.
- **Eigene Vorlagen (neu im Kern):** im Autospeicher unter `userPresets[editorId]`, speichern alle Parameter außer `seed`. Knopf „Neuer Seed“ in der Ansicht.
- Panel-Gruppen können mit `closed: true` eingeklappt starten. GLB schreibt `metallicFactor` aus `part.metal`.

## v0.13 (15.12.2026): Halle, Abstufungen, Hotfixes
- **Stufen:** `layout(p)` liefert `T` = Basis (Block oder Halle) + bis zu 4 Abstufungen (`t{i}F/X/Z/OX/OZ`). Jede Stufe: Rechteck `x0..x1/z0..z1`, `y0..y1`, `nf`, `fb` (erstes globales Stockwerk). Fassaden je Stufe über `facOf(t)`; `floorY(t, li)` gibt die Höhe eines Stockwerks.
  Obere Stufe bekommt die gewählte Dachform (`roofTop`), die anderen ein Flachdach (`flatRoof`) mit `terrace` (Attika, Geländer, Gesims). Kanten, die von der nächsten Stufe überbaut sind, bekommen keine Attika (`freeEdges`). Überstehende Stufen haben eine Untersicht.
- **Halle** (`btype: "halle"`, `hallBase`): Löcher werden als Liste gesammelt (Hangartor, Rampen, Rolltore, kleine Türen, Lichtband), `slot()` sucht freie Plätze, `wallHoles()` füllt die Wand um beliebige Rechtecke. Dachformen zusätzlich `tonne` (Kreisbogen, First entlang Z) und `shed`. Hallen-Satteldach hat den First immer entlang Z (Giebel vorne, wie bei Hangars). Teil „Boden“ für den LKW-Vorplatz.
- **Fallrohre** (Hotfix): `HOLES[stufe][seite]` sammelt belegte u-Bereiche (Fenster mit Umrahmung und Läden, Türen, Balkone, Schilder, Vordächer, Feuerleiter). `freeU()` sucht die nächste freie Stelle (±halbe Achse), sonst entfällt das Rohr.
- **Mansarde** (Hotfix): `roofY` berechnet jetzt die echte Höhe (steiler Teil bis `ins`, darüber Walm).
- **Panel:** Parameter können `show(p)` haben; Zeilen und leere Gruppen werden ausgeblendet. Editor kann `onParam(k, p)` haben (Haustyp-Wechsel setzt Größen). Griffe können `step` haben (Hallenhöhe in 0,5 m).
- Kamera reicht jetzt bis 3 km Abstand (Wolkenkratzer).

## v0.14 (15.12.2026): Rock Creator, Paletten, Texturen
- **Kern:** `MeshBuilder(true)` führt UVs mit (`vert(p,n,c,uv)`, `triFlat(..., ta, tb, tc)`, `finish` kopiert sie). Teile können `tex: { map, normal, wrap, nscale }` (Canvas) und `alpha` haben.
  `buildGLB` ist jetzt **async** (Bilder per `canvas.toBlob`): Farbe JPEG, Normal-Map PNG, Sampler Repeat oder Clamp, `alphaMode: BLEND`. `store.zip(files)` schreibt ein ZIP ohne Kompression.
- **Schwere Editoren** (`heavy: true`): `build(p, { quick })`. Beim Ziehen/Malen baut `main` eine Vorschau (`quick`), 550 ms nach der letzten Änderung die volle Qualität (`finalBuild`). Export baut vorher immer voll.
- **Pinsel:** Editor liefert `brushes`, `dab(p, meta, hit, tool)` → neue Strich-Liste (Parameter-Typ `strokes`, wird gespeichert und ist rückgängig machbar) und `brushRadius()`. `viewport.setPaint({ radius, onDab })`: links malen, rechts drehen, Ring als Cursor.
- **Palette:** Editor liefert `palette: [{ k, type: pct|add|int, l, def, max }]`. Varianten = Kopie der Parameter + `rng(hash(salt, i))` (neuer Seed, Streuung). Vorschau im Raster (`arrange`), Export als ZIP (`exportPack`): jede Variante als GLB + `_Pack.glb`.
- **Punkt-Griffe:** Griff mit `planar: true, kx, kz` wird auf der waagerechten Ebene gezogen (Building: Versatz der Stufen).
- **Rock Creator** (`editors/rock.js`): Würfel-Kugel mit 6 × N × N (N = √(Dreiecke/12)), Radius als Funktion der Richtung (`makeField`): Ellipsoid + Bruchebenen (Soft-Min), Rauschbänder (ins Netz bis zur Netz-Auflösung, darüber in die Normal-Map), Risse, Poren, Schichten, flache Unterseite, Kerben (weich: Gauß-Mulde, hart: Schnitt mit geneigter Ebene). Textur-Atlas 3 × 2 Kacheln mit Rand, gleiche Abbildung für Netz-UVs und Backen. Moos-Polster als eigenes Teil.
- **Building:** `textures.js` erzeugt Fassaden- und Dachtexturen; `masonry()` ist das gemeinsame Raster für Ziegel-Textur und 3D-Ziegel (`masonry3D`). Dachflächen laufen über `roofFace()` (Ebenen-Koordinaten s/t, Reihen, optional 3D-Ziegel). Innenraum über `room()`.

## v0.15 (15.12.2026): prozedurales Ziegel-Material
- `procedural.js`: `brick(x, y, P)` ist die Cycles-Formel von Blenders Brick Texture (Reihen, Versatz/Frequenz, Stauchung/Frequenz, Fuge mit weichem Rand, Zufallsfarbe über `brick_noise` mit 32-Bit-Ganzzahlen).
  Dieselbe Formel als GLSL in `applyBrickShader(mat, P)` (onBeforeCompile, `USE_UV`, Relief über Ableitungen) und in `blenderScript()` (legt TexCoord → Mapping → Brick Texture → Bump an; Mapping rechnet glTF-UV mit gespiegeltem V wieder in Meter um).
- Teil mit `proc: P` (P.tile = Kachelgröße in Metern): Die Ansicht nutzt den Shader, der GLB bekommt das eingebackene Bild (`bakeBrick`, Steinnummern periodisch gemacht, damit die Kachel nahtlos ist).
- Building: `brickMode` (`proc` | `bild`), Parameter `pbW, pbH, pbMortar, pbSmooth, pbOff, pbOffF, pbSq, pbSqF, pbBias, pbBump`. `brickProc3D()` baut 3D-Ziegel aus `brickRow()` (gleiche Reihen wie der Shader).
- Kern: Editor kann `extras: [{ id, l, show(p), make(p, parts, base) → { name, data, mime } }]` liefern; `main` zeigt dafür Knöpfe neben dem GLB-Export.

## v0.16 (15.12.2026): Detail-Painter (Efeu, Brüche)
- **Kern, Reiter:** Editor kann `tabs: [{ id, l, brush }]` haben; Gruppen bekommen `tab` (ohne Angabe: erster Reiter). `panel.setTab(id, p)` blendet fremde Gruppen aus, `main.setTab()` versteckt im Pinsel-Reiter die Vorlagen (`#ac-pre`) und wählt den zuletzt benutzten Pinsel.
  Pinsel können `clr` (Text für „Alle … löschen“) haben, die Knöpfe entstehen daraus (`data-clr`). Editor kann `brushHint` liefern. Eigene Vorlagen speichern keine Parameter vom Typ `strokes` und behalten beim Laden die aktuellen.
- **Building, Striche:** `{ k: "efeu" | "bruch", t: Stufe, s: Seite, d: [u, v, Radius] }`. `build()` liefert `meta.facades` (O, U, N, len, base, top), `dab()` sucht die Fassade mit dem kleinsten Abstand und passender Normale.
- **Brüche:** `wallPiece()` schiebt Wandstücke, die einen Bruch berühren, in `F.pieces`; nach allen Stufen baut `brokenFacade()` sie (Nachbarn über Fenster und Geschosse hinweg über `inPiece`). Feld: `covAt()` (Abdeckung mit Rauschen, Index `mkIdx` in 1-m-Feldern) und `depthOf()`.
  Schichten je Material (`layersOf`): Raster `gridP` (prozedurale Ziegel, `brickRow`), `gridM` (Verbände aus `masonry`) oder `gridF` (feines Raster für Putz, Beton, Blech). Ein Stein fehlt ganz, wenn die Tiefe in seiner Mitte über 40 % der Schicht reicht; Seitenflächen nur zu nicht fehlenden Nachbarn (oben/unten je Nachbarstein der anderen Reihe).
  Dahinter Höhenfeld aus Putz (`zEnd` bis Bruchtiefe, ab `wallT` offen → `cavity()`), Beton mit Bewehrung, lose (`breakLoose`) und halb herausgezogene Steine, Schutt (`debris()`, landet auf der Stufe darunter oder am Boden). Bänder und Gesimse laufen über `cutU/cutV`.
- **Efeu** (`ivyOn`): Ranken starten am unteren Rand der Maske je Spalte, Zufallsweg nach oben mit Ausweichen und Verzweigung, Blätter (6 Dreiecke, gewölbt) mit Abstand bis `ivyDepth`. Obergrenzen: 24 000 Blätter, Ranken-Röhren bis ca. 70 000 Dreiecke.
- Neue Teile: „Bruchstellen“, „Schutt“, „Efeu“ (doppelseitig). Testhilfe `viewport._cam(az, el, dist, ziel)`.

## v0.17 (15.12.2026): Fabrik, Schornsteine, Rohre
- **Fabrik** (`btype: "fabrik"`): `isHall()` gilt auch für Fabriken (gleiche Basis `hallBase`, Stufe `kind: "hall"`), `isFab()` für das Eigene. Fenster als Löcher `k: "fab"` je Achse (`fabWin`: `bogen` | `raster` | `keine`, `fabWinW`, `fabWinH`); `opening()` kennt jetzt `o.trans` (waagerechte Sprossen). Zwickel über Rundbögen laufen über die Fassadentextur.
- **Schornsteine** (`fabStacks`, `stackPos` hinten/seite/dach, `stackStyle` ziegel/beton/metall, `stackH`, `stackR`, `stackBands`, Farbe `stackColor`): Sockel, Schaft als `tube` mit Verjüngung und Ruß-Verlauf, Kopf, Ringe, Leiter. Frei stehende halten Abstand zu Rampen/Vordach/Vorplatz. Teil „Schornsteine“.
- **Rohre** (Pinsel `rohr`): Punkte `{ k: "rohr", t, s, d: [u, v, Rohr-Nr.], r: Durchmesser }`, aktives Rohr in `pipeId` (Parameter ohne Gruppe, nicht im Panel). Weg im Umfangs-Raum P (Summe der Fassadenlängen einer Stufe): erst waagerecht auf dem kürzeren Weg, dann senkrecht; an Hausecken Viertelkreis mit Radius = Wandabstand (N der einen Seite = U der vorherigen).
  Danach Knicke als Bézier-Bögen, Enden in die Wand (Wandplatte) oder unter 0,4 m in den Boden. Flansche/Alu-Bänder, Halter alle 1,6 m. Teil „Rohre“.
- **Kern:** `dab(p, meta, hit, tool, ph)` bekommt die Phase (start | move). Pinsel können `hint` und `acts: [{ id, l }]` haben; der Editor wertet sie in `brushAct(id, p)` aus (true = geändert).

## v0.18 (15.12.2026): Terrain Generator
- **App-Editor:** `registerEditor({ id, …, app: { mount(host, api), unmount(), lastName() } })`. main.js zeigt dann statt des Parameter-Panels `#ac-app` und ruft `app.mount` auf (`api.back` = zurück zum Menü). Car Creator steht vorerst nicht in `PLANNED`. GLB: `mesh.col` ist optional.
- **Dateien:** `terrain/engine.js` (Simplex, fBm, Ridged, Hex, Layer-Typen `LTYPES`, `evalStack` mit Cache je Layer, Tropfen-Erosion `droplet`/`erodeField`, `thermal`, `blur`, `pinEdges`, Textur-Farben `colorize`, PNG-Schreiber 8/16 bit), `terrain/brushes.js` (Geometrie-Pinsel auf Delta-Raster, `rampApply`, `wheelApply`, `paintDab`), `terrain/view.js` (Höhenfeld-Netz, Teil-Updates, Strahl-Marsch-Treffer, Pinselkreis, Nachbarn grau), `terrain/app.js` (Oberfläche, Undo, IndexedDB, Kacheln, Export), `editors/terrain.js`.
- **Daten:** Projekt in localStorage `colorspace-terrain-v1` (Layer, Textur-Layer, Pinsel, Kacheln). Raster in IndexedDB `colorspace-terrain` unter `"tx,tz|sculpt:ID"`, `|mask:ID`, `|tex:ID` (Arbeitsraster, beim Rasterwechsel neu abgetastet), dazu `|edges` und `|thumb` je Kachel.
- **Stapel:** Generator → Feld r, Filter → f(h), Pinsel-Ebene → h + D; Mischen `combine()` mit Stärke und Maske. Beim Malen wird nur das Rechteck neu gemischt, Layer darüber per Differenz (alt) weitergereicht, nach dem Strich wird alles neu gerechnet. Layer mit `masked` wirken in Kacheln ohne Maske nicht.
- **Kacheln:** Weltkoordinaten (Kachel × Größe). Nach dem Rechnen werden die Ränder an gespeicherte Nachbar-Ränder gezogen (Band 4 %). Export in höherer Auflösung zieht alle vier Ränder auf die Ränder des Arbeitsrasters, so passen Nachbarn in jeder Auflösung exakt.
- **Export:** volle Auflösung = Punktabstand, höchstens 4097 Punkte je Seite; GLB-Netz höchstens 2049; Textur „vertex-genau“ (UV auf Texelmitten), Höhenkarte 16 bit mit projektweitem oder Kachel-Bereich, Info-JSON mit Displace-Stärke und Mittelwert.

## v0.18.5 (15.12.2026): Hotfix
- **index.html:** Für `assetcreator` bekommt die Leiste unten rechts die Klasse `fbar fold`: nur der Knopf `.fbeye` (Auge) ist sichtbar, Patchnotes-Knopf und Bewertung liegen in `.fbin` und werden per Klick ein-/ausgeklappt. Andere Spiele unverändert.
- **Terrain, Textur-Layer:** `heightRange()` liefert Bereich und Schrittweite aus dem aktuellen Gelände; „ab“ ganz links speichert −9999, „bis“ ganz rechts 9999 (= keine Grenze). Panel wird neu gezeichnet, wenn sich der Bereich ändert.
- **Terrain, Wasserfluss (`waterDab`):** Tropfen werden nur verfolgt (Fluss-Menge `F`, Endpunkte `DEP`), dann wird `F` auf Rinnenbreite weichgezeichnet und als Abtrag `amt·(1−e^(−F·Breite/Sättigung))·Gefälle` abgezogen (Abtrag leicht geglättet); 55 % des Volumens landet als weicher Fächer an den Endpunkten.

## v0.19 (15.12.2026): Freigeben beim Verlassen, Speichern nur als Datei
- **Kein Autosave mehr:** `saveNow()`/`autosave()` in main.js sind leer; beim Start werden `projects`/`editor` aus `colorspace-assetcreator-v1` entfernt (eigene Vorlagen bleiben). Terrain: `loadProject()` startet immer neu, localStorage-Schlüssel wird gelöscht, IndexedDB nur noch während der Sitzung (Nachbar-Kacheln) und beim Öffnen/Verlassen geleert.
- **Verlassen:** `requestLeave(next)` prüft `isDirty()` (`V.dirty` wird in `commit()` und beim Namen gesetzt, beim Speichern zurückgesetzt; App-Editoren liefern `app.isDirty()` und `app.saveFile()`). Dialog `#ac-leave` mit `data-lv="cancel|no|save"`, Esc = Abbrechen. `beforeunload` warnt bei ungespeicherten Änderungen.
- **Freigeben:** `showMenu()` setzt Parameter, Verlauf, Palette auf null; beide Ansichten rufen nach `renderer.dispose()` auch `forceContextLoss()` (WebGL-Kontext sofort frei). Terrain-`unmount()` erhöht `S.gen` (laufende Auswertung bricht am nächsten Takt ab), leert Raster, Cache, Undo, `EN.freeCaches()`, schließt die Datenbank.


## v0.20 (15.12.2026): Fachwerk, Grundriss, Seed-Form, Innenraum-Grundriss
- **Scroll-Fix (main.js):** Die Gruppen im Panel tragen `data-tab`; `onClick` suchte `closest("[data-tab]")` und rief bei jedem Klick in eine Gruppe `setTab()` auf (setzt `scrollTop = 0`). Jetzt nur `#ac-tabs [data-tab]`, und `setTab` tut nichts beim selben Reiter.
- **Kern:** Parameter-Typ `cells` (Liste `[i, j]`, `sanitize` rundet und begrenzt auf ±40). Parameter können `legacy` haben: Wert, wenn der Schlüssel in fremden Daten (Projektdatei, eigene Vorlage) fehlt. `build(p, { quick, tab })` bekommt den Reiter; Editor mit `tabBuild` wird beim Reiterwechsel neu gebaut. Teile mit `helper: true` werden nicht exportiert (`exportParts()` baut neu, wenn `meta.helper`). `meta.info` erscheint in der Statuszeile.
  Pinsel können `tab` (nur in diesem Reiter) und `ground` (Treffer auf der Bodenebene y = 0, `viewport.hitModel`) haben. `dab()` darf `{ set: { … } }` liefern (beliebige Parameter setzen).
- **Grundform (building.js):** `effective(p)` → wirksame Werte (Seed-Variation `seedForm`/`seedFormAmt`: Stockwerke, Achsen, Form aus `shapeCells`: L, T, U, Z) und Rechtecke (`decompose`: gierig das größte freie Rechteck). Ohne Rechtecke: `buildOne()` wie bisher.
  Mit Rechtecken: `buildWings()` baut jeden Flügel mit `buildOne()` (Stufen aus, Feuerleiter/Dachaufbauten nur am größten Flügel), verschiebt ihn und wirft Dreiecke weg, deren drei Ecken im Kasten eines anderen Flügels liegen (bis Traufe, bei Flachdach bis Attika + 0,4 m). Teile gleichen Namens werden zusammengeführt.
  Dach-Verlängerung `_wing.ext`: Läuft der First eines Flügels (Sattel/Walm) auf einen mindestens gleich breiten Nachbarn zu, wird nur das Dach bis zu dessen First verlängert (`roofTop` mit `t.alongX` fest) → Kehlen statt Giebelwand.
  Raster: Zelle (i, j) = x ∈ [i·Achsbreite, (i+1)·Achsbreite], z ebenso, ±14 Zellen. Reiter `grid`: `gridView()` zeigt Raster, Zellen und Flügel (durchsichtig). Pinsel `zelle`/`zweg`, Größe `gridBrush`, Knöpfe `cellsRect`/`cellsClear`. Erster Strich übernimmt die aktuelle Form (`cellsOf`).
  Malstriche (Efeu, Brüche, Rohre) im Flügel-Modus: `t` = Flügel-Nummer.
- **Fachwerk:** Fassadenart `fachwerk` (Putz über `plainPiece`), `fwBay()` je Achse und Geschoss (Pfosten, Schwelle, Rähm, Fensterpfosten, Riegel, Streben je `fwStyle`), `fwGable()` im Satteldach-Giebel. Balken im Teil „Rahmen und Details“, Farbe `timberColor`, Breite `fwBeam`.
- **Innenraum ganzes Stockwerk** (`intPlan: "plan"`, nur Block): `opening()` merkt Glasöffnungen in `F.ops` statt `room()`. Je Stufe ein Grundriss für EG und einer für Obergeschosse (`planOf`, Seed): Flur entlang der langen Seite ab 8 m Tiefe, Räume aus 1 … `intRoom` Achsen, Wände auf Achsgrenzen, Türen 0,9 m. Böden je Raum (`floorColor`), Decke, Innenschale der Außenwand mit Löchern an den Öffnungen, Lampen/Tisch/Schrank (`intFurn`, nur Detailliert).

## v0.21 (17.12.2026): LOD-Export
- **Knopf:** Editor-Eigenschaft `lod: true` (bisher nur Building Creator) blendet `#ac-glblod` in der Kopfzeile ein. `doExportLod()` in main.js: baut das normale GLB (`buildGLB`), dann `baueLOD(parts)` und ein zweites GLB; beide kommen als ZIP (`<Name>.glb`, `<Name>_LOD.glb`, `Store.zip`).
- **`lod.js` `baueLOD(parts, { name, ppm, max })`:** Kasten um alle Teile (`kasten`). Vier Seiten + oben werden mit orthografischen Kameras gerendert (eigener WebGLRenderer, `MeshStandardMaterial` wie im Viewport inkl. Ziegel-Shader und Texturen, Ambient + schwaches Licht aus Blickrichtung, keine Schatten). Zweiter Durchgang = Maske (alle Teile weiß): ihr Alpha ist die Silhouette; wo die Farbe wegen Glas durchsichtig ist (`alpha < 1`), wird mit dunklem Innenraum gefüllt. Farbe wird in transparente Pixel hinein verlängert (`farbRand`) und das PNG wird mit echtem Alpha geschrieben (`png()` aus `terrain/engine.js`, 8 bit RGBA).
- **Atlas:** ein PNG, Aufteilung `aufteilen()`: Modus 0 (2 + 2 + 1 Reihen) oder Modus 1 (vier Seiten nebeneinander, oben darunter), je nach dem, was kleiner wird. Standard 20 Pixel/m, der Atlas wird nie größer als 2048 Pixel; je Ansicht 3 Pixel Rand (`PAD`).
- **Lage der Planes (`wandLagen`):** je Richtung werden die nach außen zeigenden Dreiecke von außen nach innen aufsummiert, bis 8 % ihrer Fläche erreicht sind; dort sitzt die Plane (nicht am äußersten Rand). Die Plane hat trotzdem die volle Kasten-Größe, damit Vorsprünge im Bild bleiben.
- **Dach (`dachNetz`):** Höhenkarte von oben (96 Pixel, Höhe in zwei Farbkanälen). Median-Anteil innerhalb 0,4 m ≥ 85 % → flache Platte auf Median-Höhe. Sonst Profile je Spalte/Reihe, Douglas-Peucker mit höchstens 5 Knicken je Richtung, Höhe an den Knoten. Viele senkrechte Sprünge (> max(1,5 m; 6 % der Höhe) bei über 2 % der Pixel) → Stufen-Dach (waagrechte Platte je Zelle), sonst Rampen-Netz (`schraeg`). Bei `schraeg` gelten an den Seiten nur Flächen mit |Normale · Blickrichtung| ≥ 0,8 (Wände, keine Dachschrägen), dünne Reste werden mit einer Öffnung (Radius 2) entfernt.
- **GLB:** `glb.js` kennt `tex.png` (fertige PNG-Bytes) und `alphaCut` (`alphaMode: "MASK"`, `alphaCutoff`).
- **Grenzen:** Dachschrägen unter etwa 53° zählen als Dach, steilere als Wand. Dachaufbauten (Schornstein, Wassertank) stehen als Bild auf der Wand-Plane. Nicht umgesetzt: LOD für Tree und Rock Creator; die Nutzung im Spiel (EuroFly liest `alphaMode: MASK` bei Bürogebäuden noch nicht).

## v0.22 (20.12.2026): Weapon Creator
- **Idee:** Wie beim Building Creator wird die Form vorgegeben, aber als **Seitenansicht gemalt** statt als Grundriss. Das Raster hat 480 × 380 Zellen à 5 mm (2,4 m × 1,9 m, Boden bei y = 0, x von −0,6 m bis 1,8 m). Jede Zelle trägt eine Farbklasse: 1 blau Körper, 2 grün Magazin/Griff, 3 rot Lauf, 4 gelb Schaft/Armlehne/Handschutz, 5 pink Optik. Gespeichert wird das Raster als Lauflängen-Text im Parameter `shape` (`a1523b12…`, Buchstabe = Klasse, Zahl = Anzahl; neuer Parametertyp `mask` in `sanitize`).
- **`weapon/mask.js`:** Konstanten, `encode/decode`, Flächenfüller, Vorlagen je Waffentyp in cm (`TEMPLATES`, Griffmitte `hand` wird auf die Hand der Silhouette gelegt), `templateMask(type)`.
- **`weapon/paint.js`:** Mal-Fläche (Canvas) links neben der 3D-Ansicht. Mensch 1,80 m als Maßstab im Hintergrund, Raster 10 cm, Pinsel/Radierer/Linie/Rechteck/Füllen, Pinselgröße, Zoom mit dem Mausrad, Verschieben mit Mittel-/Rechtsklick oder Leertaste, Zwei-Finger-Zoom. Tasten 1–5 Farbe, B E L R G Werkzeug, [ ] Größe. Beim Malen wird die 3D-Ansicht etwa alle 140 ms nachgebaut, beim Loslassen gibt es einen Rückgängig-Schritt.
- **`weapon/gen.js`:** `generate(params, { quick })` → `{ parts, meta }`. Strecken (`sx/sy/sz`) verformt das Raster mit geschützten Bereichen (Spalten mit Grün und Zeilen mit Rot wachsen kaum mit, damit Magazinbreite und Laufdurchmesser bleiben). Körper, Schaft und Handschutz werden als Sweep (abgerundetes Rechteck) entlang X gebaut, Griff und Magazin entlang Y; der Lauf ist ein Drehkörper um die Waffenachse (Rippen, Mündungsgeräte, Minigun-Bündel, Raketenrohr, Taser-Dorne). Magazintiefe kommt aus dem Kaliber (`1,9 · d + 4 mm`), Länge aus der Schusszahl (oder aus der Zeichnung), Trommel bei großer Kapazität, Munitionskasten bei LMG/Minigun. Automatisch: Abzug und Bügel, Schienen, Kimme und Korn, Repetierhebel, Zweibein, Tragegriff, Munitionsgurt, Hahn und Pfanne (alte Epoche), Leuchtstreifen (Zukunft), Schrauben, Auswurffenster, Handschutz-Schlitze. Die Farbplätze (5) bekommen die Teile nach ihrem Anteil; je Farbplatz ein Teil im GLB (eigenes Metallic/Roughness; der fünfte leuchtet über `emissive`).
- **`editors/weapon.js`:** Reiter *Typ*, *Form* (Mal-Fläche, Größe, Strecken, Detail), *Teile*, *Look*. Typen: Pistole, Taser, MP, Sturmgewehr, Scharfschützengewehr, LMG, Raketenwerfer, Minigun. Epochen: altmodisch, Gegenwart, futuristisch. 15 Styles, Zufalls-Palette.
- **Oberfläche (main.js, panel.js, viewport.js, glb.js):** Editor-Eigenschaften `stage: { tab, create(host, api) }` (Mal-Fläche neben der 3D-Ansicht), `views` (feste Kamerawinkel), `small` (10-cm-Raster, Kamera nah), `scaleOn`, `refit`, `action` (Parametertyp `action` = Knopf), Reiter-Eigenschaft `nopre` (Vorlagen ausblenden). Teile können `emissive` tragen (GLB: `emissiveFactor`, über 1 mit `KHR_materials_emissive_strength`).
- **Grenzen:** nur Schusswaffen; Gelb ist bewusst breit gefasst (Schulterstütze, Armauflage, Handschutz). Nahkampf und Geschütze folgen, die Farbbedeutungen werden vorher besprochen.

## v0.23 (20.12.2026): Planet Creator
- **Idee:** Planeten, Monde, Gasriesen und Sterne aus Ebenen (Breitengrad-Streifen von Nord- bis Südpol), je Ebene bis zu 3 Modifier (wie Blenders Texturen), Farbverlauf und Wasserstand. Die Höhenkarte ist „falsch“: Sie färbt und schattiert die Kugel, und nur wenn „Relief“ > 0 verformt sie die Geometrie. Alles wird pro Punkt im 3D-Raum gerechnet (keine Naht, keine Polverzerrung).
- **`planet/noise.js`:** `makeNoise(seed)` → `n3` (Perlin), `fbm(x,y,z,oktaven,gain,variante)` (0 normal, 1 Grate, 2 Billow), `voronoi` (F1, F2, Zell-ID, Zellgröße), `hs` (Zellen-Hash). `smooth`.
- **`planet/gen.js`:** `geoSphere(n)` (Icosaeder, jede Kante in n Teile, 20·n² Dreiecke, Eckpunkte zusammengeführt, Cache), `makeSurface(P)` → `sample(x,y,z,full)` und `weightsAt`, `generate(P, {quick})` → `{ parts, meta }`. `DETAIL_N` = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128] (Detailgrad 1–10), Vorschau beim Ziehen höchstens n = 24. Teile: `Planet_Land`, `Planet_Wasser` (Dreiecke nach Mehrheit der Eckpunkte getrennt), `Wolken` (Farbe mit Deckkraft je Punkt), `Atmosphaere`, `Korona_1…7` (nur bei „selbstleuchtend“), `Ring_1…6` (flache Scheibe, doppelseitig, Farbe mit Deckkraft je Punkt).
- **Ebenen:** Grenze k liegt bei der Summe der Dicken (normiert); die obere Grenze jeder Ebene kann mit Rauschen wellen (`wob`, `wf`) und hat einen weichen Übergang (`soft`). Gewichte: `w_i = (∏ a_k, k<i)·(1 − a_i)`, Summe immer 1. Es werden nur Ebenen mit Gewicht > 0,003 gerechnet.
- **Modifier:** `none, noise, ridged, billow, vcell, vdist, vedge, crater, waveY/X/Z/D, brick, pole, warp`; Verrechnung `mix, add, sub, mul, max, min`. Start der Höhe ist 0,5; am Ende `(h − 0,5)·Kontrast + 0,5 + Versatz`. Wasser: Höhe < Wasserstand. Farbverlauf: 5 Stopps, sortiert, linear/weich/Stufen.
- **Parameter-Speicher:** Die 8 Ebenen liegen als `l0_…` bis `l7_…` (Gruppe `none`, ohne Zeile im Panel). Das Panel zeigt nur die gewählte Ebene über Spiegel-Parameter `cur_…`; `onParam` schreibt Änderungen von `cur_…` zurück und lädt sie bei `sel`/`nl`/Aktionen neu (`toCur`). Vorlagen (`makePreset`) setzen beides. Wer Ebenen-Werte von außen ändert, muss `toCur(p)` danach aufrufen.
- **`planet/layers.js`:** Ebenen-Ansicht neben der 3D-Ansicht (Stage des Reiters „Ebenen“): Vorschau der Kugel von der Seite (200 px, echt aus `makeSurface` gerechnet, nicht gewählte Ebenen abgedunkelt), Knöpfe zum Ziehen der Grenzen, Klick wählt die Ebene, Knöpfe für Hinzufügen, Kopieren, Verschieben, Löschen. Ein Zeitgeber (220 ms) merkt Änderungen im Panel und rechnet die Vorschau neu.
- **`editors/planet.js`:** Reiter *Planet* (mit Vorlagen), *Ebenen*, *Hüllen* (Polkappen, Atmosphäre, Wolken, Korona), *Ringe*. 15 Vorlagen (`SPECS`), 15 Ebenen-Vorlagen (`KINDS`).
- **Oberfläche (viewport.js, glb.js, main.js):** Editor-Eigenschaft `space` (`vp.setSpace`: dunkler Hintergrund mit 900 Sternen, kein Boden, kein Raster, Raster- und Maßstab-Schalter ausgeblendet). Netz `colA: true` = COLOR_0 mit 4 Werten (Deckkraft je Punkt; Teil-Eigenschaft `vtxAlpha`), Teil-Eigenschaft `unlit` (Viewport: `MeshBasicMaterial`, GLB: `KHR_materials_unlit`). `mesh.js` exportiert `ICO_V` und `ICO_F`.
- **Grenzen:** Wolken und Atmosphäre sind Hüllen mit gleichmäßiger Deckkraft (kein Leuchten am Rand, das geht im GLB nicht ohne Shader). Stern-Korona besteht aus gestuften Hüllen. Keine Wolkenschatten, keine Planetenschatten auf den Ringen.

## v0.24 (20.12.2026): Weapon Creator neu (selbst modellieren)
- **Idee:** Kein Mal-System und keine Regler mehr. Der Weapon Creator ist jetzt ein „App“-Editor (wie der Terrain Generator, `editors/weapon.js` → `weapon/app.js`) mit eigener Oberfläche. Beliebig viele Objekte aus Würfel, Kugel, Zylinder, jedes einzeln modellierbar mit der Bedienung von EuroFly (`eurofly/src/planebau.js`, Klasse `Bau`) und Raycrr. Die alten Dateien `weapon/mask.js`, `gen.js`, `paint.js` werden nicht mehr geladen (liegen noch im Ordner, können gelöscht werden). Projekte der Version 0.22/0.23 passen nicht mehr.
- **Achsen:** Z = Mündung, Y oben, X links/rechts (Spiegelebene x = 0). Export-Option „Mündung zeigt nach“ +Z (Standard), +X (wie der alte Creator) oder −Z; gedreht wird um Y.
- **`weapon/model.js` (reines JS, ohne Browser testbar):** Netz `{ p: [[x,y,z]…], f: [{ v: […], g: Gruppe }…] }` (Vielecke, gegen den Uhrzeigersinn = außen). Grundformen (`grundform`), Kanten (`kantenMap`), Dreiecke (`dreiecke`, Ohrenschnitt), `loopCut`, `extrude`, `loescheFlaechen`, `lochFuellen`, `halbieren`/`aufklappen` (Spiegel-Objekte speichern nur x ≥ 0), `geschlossen`.
- **`weapon/csg.js`:** `baueExport(doc, { fwd, winkel, clip })`. Alle sichtbaren, **geschlossenen** Nicht-Einzel-Objekte werden mit einem BSP-Baum vereinigt (nur Objekte mit überlappenden Hüllkästen, sonst bleibt das Netz unverändert), danach `verschmelze` (ebene Schnipsel der gleichen Gruppe wieder zu Vielecken). Einzel-Objekte (Haken „Individuelles Mesh“) bleiben eigene Meshes mit Drehpunkt als Node-`translation`; mit „Schneidet Loch“ werden sie vom Körper abgezogen. Offene Objekte gehen ungeschnitten durch und erzeugen eine Warnung. Über 9000 Dreiecke je Gruppe oder bei Fehlern: Rückfall auf ungeschnitten + Warnung. Weiche Normalen nach Winkel (35°, `glaette`).
- **`weapon/doc.js`:** Dokument `{ name, fwd, groups, objs, nextId, nextG, sound }` mit Format `colorspace-weapon-v2` (`.acweapon.json`), `bereinige` prüft geladene Dateien (Grenzen, Indizes, Farben), `beispielPistole`. Flächengruppen sind **global** (Gruppe 0 „Standard“), jede mit Farbe, Rauheit, Metall, Leuchten – im GLB ein Material je Gruppe.
- **`weapon/edit.js`:** Klasse `Modeller` (eigene three.js-Szene, Kamera, Käfig, Auswahl, G/S/R/E, Loop Cut, Proportional, Gleiten, Rückgängig als Gesamt-Schnappschüsse, max. 80, Objekt-Modus, Clipping-Vorschau).
- **`weapon/app.js`:** Oberfläche (Objektliste, Auswahl und Werkzeuge, Flächen, Hilfen, Ansicht, Export, Projekt), verschiebbares Flächengruppen-Fenster, Speichern/Laden, GLB-Export, Reiter Sound.
- **`weapon/sound.js`:** Synthesizer (Web Audio, `OfflineAudioContext`): `SECTIONS` (Regler-Schema), `PRESETS`, `renderShot`, `renderVarianten` (6 Schüsse), `dauerfeuer`, `wav`, Klasse `Spieler` (Wiedergabe in Feuerrate mit Vorausplanung). `glb.js` kennt jetzt `part.subs` (mehrere Materialien in einem Mesh) und `part.pos` (Node-Position).
- **Grenzen:** Clipping ist ein echtes Vereinigen, kein Boolean-Profi: sehr dichte Netze (über 9000 Dreiecke je Gruppe) bleiben ungeschnitten. Sound ist rein synthetisch, die Vorlagen sind Ausgangspunkte zum Weiterdrehen.

## v0.25 (20.12.2026): Weapon Creator – Orientierung und Größe
- `weapon/edit.js`: `markierungen()` (Pfeil nach +Z, „VORNE“/„HINTEN“-Schilder als Sprites ohne Tiefentest), Lineal 30 cm, Mensch 1,80 m, `setRef(human, ruler)`. Schalter in `weapon/app.js` unter „Ansicht“ (`S.ref`).

## v0.26 (20.12.2026): Tree Creator – Ankerpunkte, Magnet, mehr Blätter
- **Ankerpunkte (`editors/tree.js`, Parameter `anchors`):** Liste von bis zu 12 Punkten `[x, y, z]` (neuer Parameter-Typ `points` in `core.js` `sanitize`, Panel-Liste in `panel.js`). `anchorPts()` projiziert jeden Punkt auf das Stammgerüst und verschiebt das Gerüst dazwischen weich (Smoothstep), oberhalb des letzten Punktes bleibt der Versatz, der Fuß bleibt stehen. Der Zufall (Wobble, Knicke, Äste) läuft unverändert weiter. Mit Ankerpunkten ist `forks` ausgeschaltet.
- **Griffe:** neues Handle-Merkmal `custom` plus Editor-Hook `dragHandle(h, d, phase, params)` (in `main.js` `onHandle`). Der Editor ändert die Werte selbst. Anker: Kugel (Bodenebene) für jeden Punkt, X/Y/Z-Pfeile für den gewählten Punkt (`anchorSel`). Magnet: drei Pfeile. Schrittweite 5 cm.
- **Magnet:** `magnet` (−1 bis +1), `magX/Y/Z`, `magAim`. Zieht in `grow()` jeden Astschritt zum Punkt (nur Äste, nicht der Stamm) und lenkt schon die Anfangsrichtung des Astes.
- **Blätter:** 13 Formen (`LEAF_OPTS`), zweite Form mit Mischanteil, Wölbung, Ausrichtung, Hängen, Verkleinerung zur Spitze, Farbverlauf, Herbstfarbe, Helligkeit, Blätter an den zwei äußeren Astebenen (`leafAll`). Die Blattzufälle der alten Regler sind unverändert, alte Bäume sehen mit den Standardwerten gleich aus.
- **Grenzen:** Ankerpunkte wirken nur auf den Stamm, nicht auf einzelne Äste. Sehr weit auseinanderliegende Punkte nahe beieinander (unter ca. 0,3 m Höhenabstand) ergeben scharfe Knicke. Die Blüte nutzt die Blattfarben (Blütenfarbe über „Herbst-/Sonderfarbe“).

## v0.27 (22.12.2026): Rechnen auf allen Kernen
- **`workers.js`:** `make("ac/…")` gibt einen Worker-Pool (Größe `CORES` = Kerne − 1, höchstens 16) zurück, der das Modul selbst lädt. Die Import-Map gilt in Workern nicht: Modul-Texte werden geholt, `ac/…`- und `three`-Importe auf feste Adressen (Blob-URLs) umgeschrieben. `pool.run(name, args, transfer)` ruft eine exportierte Funktion auf, Ergebnis-ArrayBuffer werden übertragen. `pool.rows(n, name, argsOf, done)` teilt Zeilen auf. `freeAll()` beim Zurück ins Startmenü. `window.AC_NOWORKERS = true` schaltet Worker zum Vergleichen ab.
- **Terrain (`terrain/engine.js`):** `genRows`/`subGrid` (Generatoren zeilenweise), `filterRows` (Detail, Terrassen), `colorRows`/`colorizePar` (Färben, nur eigene Zeilen samt Masken), `erodeTile` + `erodeField(…, pool)`: Kacheln mit Seite ≥ 2 × (Tropfen-Schritte + Radius), vier Farben-Durchgänge × 4 Runden; Tropfen starten in der Kachel und bleiben im Rand – keine Überschneidung, kein Aufsummieren. Aufteilung hängt nur vom Raster ab (gleicher Seed = gleiches Gelände). `evalStack` nimmt `ctx.pool`. Ohne Pool alles wie früher.
- **Rock Creator:** `rkSamples` (Netz-Punkte je Würfelfläche), `rkBake` (Textur-Zeilen), `buildAsync` für die volle Qualität; Ergebnis identisch zu `build`. `main.js` `rebuild(false)` nutzt `ed.buildAsync`, falls vorhanden (Token verwirft veraltete Ergebnisse), Exporte warten darauf.
- **GPU:** alle `WebGLRenderer` mit `powerPreference: "high-performance"`.

## v0.28 (22.12.2026): Neue LOD-Technik im Building Creator
Ersetzt die Planes-Technik aus v0.21 vollständig.
- **Hülle (`editors/building.js`):** `buildOne` schreibt beim Bauen `meta.lod = { tief, L }` mit: `w` Wandstück, `f` Fläche (Dach, Giebel), `p` Brüstung, `b` Kasten, `c` Rohr/Kegel. Helfer `ldW/ldF/ldB/ldX/ldC`. `nah: true` = nur LOD1, `same` = gemeinsames Bild, `proj: "top"` = Bild von oben. Neue Bauteile, die man von weitem sieht, dort mit eintragen. `buildWings` schneidet gemeinsame Innenwände heraus (`ldFluegel`).
- **`lod.js` `baueLOD(parts, lod, { name, ziel })`:** je Fläche eine orthografische Kamera mit dünner Scheibe (`vor`/`hinter`), alles in einen Atlas ohne Alpha (JPEG). Weißer Fleck oben links × Vertex-Farbe für einfarbige Teile. LOD1 etwa 0,9 Mio. Pixel, höchstens 26 Pixel/m; LOD2 etwa 0,11 Mio. Pixel, höchstens 512 breit.
- **Export:** ZIP mit `<Name>.glb`, `<Name>_LOD1.glb`, `<Name>_LOD2.glb`. Maße und Nullpunkt gleich.
- **Ansicht:** `lodAnsicht()` in `main.js`, jede Änderung schaltet zurück aufs Original.
- **Grenzen:** Balkone mit Stabgeländer, Feuerleitern, Solarmodule und Antennen sind nur aufgemalt; ab 60 Balkonen gilt das für alle. Terrassengeländer fehlen.
