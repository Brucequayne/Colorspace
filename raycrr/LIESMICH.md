# Raycrr – Aufbau

Rennspiel in Low-Poly-3D. **Raycrr v0.1 ist eine Kopie von Leaarn v0.32** (03.12.2026) und wird ab hier eigenständig weitergebaut.
Leaarn bleibt unverändert im Ordner `leaarn/`.

Unterschiede zu Leaarn:
- Eigene Namen: Lader `raycrr.js` (`window.Raycrr`), Module `rc/…` in der gemeinsamen Import-Map, CSS-Präfix `rc-`, Speicher `raycrr-*`, Dateien `raycrr/maps`, `raycrr/sounds`, Exporte `Raycrr_Map_…`/`Raycrr_Haus_…`.
- Entfernt: `faecher/`, `learn.js` (Lernmodus), Zwischenkonto und Fokus. `stats.js` zeigt nur noch Finanzen.
- `laptop.js`: Laptop am Schreibtisch (Interaktion `lernen` heißt intern weiter so) mit Finanzen und „Wohnung einrichten“.
- Map-Editor: Straßen neigen (siehe unten).

## Straßen neigen (seit v0.1)

Jeder Straßenpunkt hat `bank` (Grad, −30…30, + = linke Seite höher in Punkt-Reihenfolge). road.js rechnet die Neigung schon immer in Querschnitt
(`S[i].tan`, `L`/`R`), Physik (`query`), Gelände und Kreuzungen ein; in Leaarn fehlte nur die Bedienung.
Editor (`editor.js`): Straßen-Werkzeug, Modus `bank` („Neigen“). Klick auf eine Straße wählt den nächsten Punkt (`sr`/`sel`), `bankHandles()` zeigt alle Punkte
der Straße und einen Richtungspfeil, Regler `pb` + Härte `rhard` (über `soft("bank", Δ)`), Tasten ← → (±1°, Umschalt ±5°), Komma/Punkt = voriger/nächster Punkt (`bankKey`),
Knopf „Ganze Straße gerade“ (`bflat`).

## Auto-Ersteller: Proportional Editing (seit v0.11)

`carbau.js`: `prop` (an/aus, Taste O), `propR` (Radius m), `propH` (Härte 0…1), gemerkt in `raycrr-ui-v1` → `prop`. `propWeights(vs)` gibt nicht gewählten Punkten
ein Gewicht nach Abstand zum nächsten gewählten Punkt (`propFall`: voll bis Härte · 0,95 · R, dann smoothstep bis 0 am Rand). `start()` legt `op.pv` an (nur G/S),
`bewegen()` verschiebt/skaliert diese Punkte mit Gewicht, Mausrad/Bild ↑↓ während G/S ändert den Radius (`propNeu` rechnet vom Ausgangsnetz neu). Kreis `propRing`
(zur Kamera gedreht, in `kamera()` → `propKreis()`), betroffene Punkte orange im Käfig. Rückgängig/Wiederholen: Pfeile `#rc-ceundo` in der Kopfzeile von careditor.js
(nur im Modell-Reiter, gesperrt bei leerem Stapel).

## Rennstrecken, Ghost, Lenkung, Reifen (seit v0.12)

- `race.js` (neu geschrieben): `world.race = { mode: "lap"|"one", laps, start, finish, cps }`, Tor = `{ x, z, y, a, w }` (a = Fahrtrichtung, vorwärts = (sin a, cos a)).
  Gespeichert in der Map (`world.toJSON().race`). `gateAt` rastet auf die nächste Straße ein, `crosses` prüft das Durchfahren in Fahrtrichtung.
  `GateMarkers` (Pfosten, Banner mit Schrift, Linie, im Editor Richtungspfeil), `RaceRun` (Ablauf, Zwischenzeiten, Bestzeiten), `Ghost` (Abspielen).
  Bestzeiten in `raycrr-best-v2` je `raceKey` (Herkunft `b:<id>` bzw. `e:<Mapname>` + Form der Tore): `lap`/`run` mit Zwischenzeiten und Ghost-Spur (alle 50 ms, ganzzahlig), `race[Runden]` = Gesamtzeit.
- `strecken.js`: Liste `STRECKEN` fürs Hauptmenü. **Neue Strecke von Noah:** Map-Export nach `raycrr/strecken/` legen, Eintrag `{ id, name, info, file }` ergänzen. Platzhalter: Testring (`gen: "standard"`), Hub-Sprint (`map: "hub.txt"`, Tore per `auto` aus Straße 4).
- `main.js`: `app.raceTrack(eintrag)` lädt die Strecke in die Welt (`app.trackOn`) und startet `drive` mit `{ race, track, fromTracks }`. Jeder Wechsel weg von der Fahrt lädt die eigene Map wieder (`loadSaved`).
- `menu.js`: Reiter Rennstrecken (`tracks()`), Auto-Wahl, beste Zeiten. `editor.js`: Werkzeug `race` (Taste 8; Datei ist jetzt 9), `raceDown/raceMove/raceKey`, Test-Rennen.
- `drive.js`: `steering()` – Tastatur-Glättung ab 60 km/h (τ bis 0,36 s, Ausschlag bis −30 %), Maussteuerung J (`aimYaw`, Pointer Lock, Wunsch-Drehrate aus dem Richtungsfehler → Lenkwinkel wie beim Einspurmodell + Korrektur über die echte Drehrate). Ergebnis-Bild `zeigeErgebnis()`.
- `carmesh.js`: `TIRE_N = 64`, `feinReifen()` verfeinert Drehkörper-Reifen (Profile über die Topologie, jedes alte Segment in K = round(64/M) Teile), angewendet in `normModell` und `carAusModell`.

## Strecke, Box, Lenkglättung (seit v0.13)

- `road.js`: Typ `strecke` (`TYPEN.strecke.track`), je Straße `tw` (Breite), `kmode` (`KMODES`: aus/innen/kurven/immer), `kw` (Curb-Breite, je Querschnitt `s.kw` statt fester `CW`).
  `kerbs()` setzt `cl`/`cr` aus der Krümmung (enger als `KR` = 160 m). Jede Straße hat jetzt `uid`; `pit` = Parkbuchten `{ n, a, b, side, depth }` (Linien in `buildMesh`), `boxKey` = Lage der zugehörigen Box.
- `objekte.js`: Objekt `box` (`BX`: 24 Garagen à 4,6 m, Tiefe 14 m), `sync()` legt die Boxengasse als Straße an bzw. führt sie nach (`e.rid` = `road.uid`), `unsync()` beim Löschen,
  `carve()` ebnet das Gelände (eingebunden in `world.carve`), `hit()` zum Anklicken, Kollision `BOXCOLS`. Editor: `boxCheck()` rechnet nach Setzen/Ziehen/Drehen/Löschen Straßen + Gelände neu.
- Einstellung `steerSmooth` (0–200 %, `app.settings`, Menü → Einstellungen), wirkt in `drive.js` `steering()`.

---

*Ab hier die übernommene Beschreibung aus Leaarn (Pfade gelten mit `raycrr/` statt `leaarn/`).*

## Module in `src/`

| Datei | Aufgabe |
|---|---|
| `core.js` | Namensraum, Texte (`L2`, `t`), Speicherschlüssel, Mathe, Zufall, Rauschen (aus Poly Racer) |
| `engine.js` | Renderer, Kamera, Himmel, Sonne nach Uhrzeit, Nebel, Schatten (aus Poly Racer) |
| `terrain.js`, `road.js`, `vegetation.js`, `models.js`, `wind.js`, `race.js`, `car.js`, `drive.js`, `input.js`, `sceneio.js` | aus Poly Racer (Gelände 360² auf 1440 m, Straßenbau, Vegetation, Auto für später) |
| `houses.js` | **Haus-Bauteile** (`PARTS`), Hausbau aus Bauteilen (`buildHouse`), Kollision (Wand-Strecken, Möbel-Kästen), Türen, Interaktionen, `HouseInst` (Haus in der Welt) |
| `haeuser.js` | **fertige Häuser** für den Map-Editor (`HOUSES`, bisher `starter`) |
| `junction.js` | Kreuzungen und Einmündungen (seit v0.19.8) |
| `besitz.js` | Häuser kaufen und mieten (seit v0.20) |
| `world.js` | Welt = Gelände + Straßen + Vegetation + Häuser (`houses`, Gelände wird unter Häusern geebnet), Standard-Hub |
| `player.js` | Spielfigur: Low-Poly-Modell mit Lauf-Animation, Laufen/Rennen/Springen, Kollision, Kamera-Strahl gegen Wände (`camHit`) |
| `play.js` | Spielen: Kamera (3rd Person, drinnen steiler über die Wände), Türen und Schreibtisch mit E, Geld-Anzeige, Pause |
| `laptop.js` | Laptop am Schreibtisch: Finanzen, Wohnung einrichten |
| `stats.js` | Statistiken im Laptop (seit v0.14): Lernzeit/Geld je Tag (Woche/Monat, echtes Datum), Runden je Fach, meistgelerntes Fach; Daten aus `save.log` |
| `items.js` | Gegenstände (`ITEMS`, Symbole als SVG), Inventar im Spielstand (`save.inv`, 36 Plätze: 0–8 Schnellauswahl), `give`, `move`, `has` |
| `inventory.js` | Schnellauswahl (1–9) und Rucksack (I) mit Ziehen und Ablegen |
| `musik.js` | Ghettoblaster: CDs (Gegenstände mit `kind: "cd"`, `src`) abspielen, Lautstärke nach Abstand |
| `save.js` | Spielstand: Geld, Zwischenkonto (`offen`, seit v0.12), Lernstatistik je Fach/Thema |
| `sound.js` | Kassen-Klingel beim Einsammeln (eigene Datei `leaarn/sounds/kasse.mp3` wird bevorzugt, sonst synthetisch), Münz-Tick |
| `editor.js` | Map-Editor (Developer Tool aus Poly Racer + Werkzeug **Häuser**) |
| `houseeditor.js` | Haus-Editor (getrennt vom Map-Editor), Bulldozer (B, Treffer über `partAt` → Bauteil-Nummer je Netzstück), Kamera Q/E |
| `shop.js` | Supermarkt-Regale (seit v0.17): Einkaufen mit E, Waren = Gegenstände mit `laden` und `preis` in items.js |
| `charedit.js` | Charakter-Editor (seit v0.13): Name, Alter, Farben Oberteil/Hose/Schuhe/Haare, startet beim ersten Spielstart; Daten in `save.char` |
| `menu.js`, `main.js` | Hauptmenü, Hülle, Zustände (`menu`, `play`, `editor`, `house`, `drive`), CSS |

## Häuser

Ein Haus = Liste von Bauteilen auf einem 1-m-Raster, Etagen à 2,8 m:
`{ v: 1, name, parts: [[id, x, z, r, etage, stufe, spiegeln], …] }`

- Zellen-Teile (Boden, Dach, Möbel) liegen in Zelle (x, z), `r` = Drehung in 90°-Schritten (Möbel: vorne = Seite des Nutzers).
- Kanten-Teile (Wände, Fenster, Türen, Geländer, Giebel) liegen auf einer Zellkante: `r` 0 = Norden (z klein), 1 = Osten, 2 = Süden, 3 = Westen. Türen schwingen in die Zelle, an der sie gesetzt wurden.
- Dachschrägen steigen in Richtung `r` um 1 m je Zelle, `stufe` hebt sie (und Giebel) um je 1 m. Giebel `spiegeln` = steigt andersherum.
- Teile auf Etage 1 liegen auf den Wänden der Etage 0 (Decke/Dach). Wer im Haus auf einer überdachten Zelle steht, sieht alles darüber nicht.
- Fensterglas ist ein eigenes, halb durchsichtiges Netz ohne Schatten (Sonnenlicht fällt ins Zimmer). Ausgeblendete Etagen (drinnen) werfen weiter Schatten (unsichtbares Material, `cutAbove`).
- Interaktionen: `act: "lernen"` (Schreibtisch), Türen automatisch. Kollision: Wände als Strecken, Möbel mit `box`.

Ablauf: Noah baut im Haus-Editor, exportiert `Leaarn_Haus_<Name>.txt` und schickt sie. Claude trägt das Haus in `haeuser.js` ein
(neuer Schlüssel in `HOUSES`), dann steht es im Map-Editor unter „Fertige Häuser“. Häuser aus der Browser-Liste des Haus-Editors
lassen sich im Map-Editor schon vorher als „lokal“ platzieren – ihre Daten werden dann in die Map geschrieben.

Grundstück (seit v0.14): `plot: [[x, z], …]` Zellen im Haus. Auf der Map wird das Rechteck um Grundstück + Haus (+0,5 m) flach gemacht (`plotRect`, `carve`), dort wachsen keine Pflanzen (`world.onPlot`). Ohne Grundstück: Haus + 2 m.

Sitzen (seit v0.16): Möbel mit `sit: [[x, z, fx, fz, Sitzhöhe], …]` (lokal um die Zellmitte, f = Blickrichtung) bekommen je Platz eine Interaktion `sitzen`
(Stuhl, Sofa mit zwei Plätzen, Bettkante). E setzt hin (`Player.sitDown`, Figur hat dafür Kniegelenke), E oder Laufen steht auf (`Play.stand` sucht die freie Stelle
vor, neben oder hinter dem Sitz). Ein Stuhl bis 1 m vor einem Schreibtisch gehört zum Laptop (`desk`): nicht einzeln benutzbar, beim Öffnen des Laptops setzt man sich darauf.

Möbel-Lager (seit v0.16): Teile mit `act: "lager"` und `lager: "kleidung" | "regal" | "essen"` (Kleiderschrank, Regal, Kühlschrank) haben 64 Plätze (8 × 8),
gespeichert in `leaarn-save-v1` → `lager[Schlüssel]`. Schlüssel = `home:<Bauteil-Nummer>` im Zuhause (bleibt beim Verschieben des Hauses), sonst `<k>@<x>,<z>:<Nummer>`.
Erlaubte Arten in `LAGER` (items.js): Kleiderschrank nur `kind: "kleidung"`, Kühlschrank nur `kind: "essen"`, Regal alles. Muster-Gegenstände: `muetze`, `apfel` (noch nicht erhältlich).

Drehung (Hotfix v0.18): Das Modell dreht mit `rotation.y = −a`, `toLocal`/`toWorld`/`dirToWorld`/`dirToLocal` rechnen passend dazu
(Welt = x·cos a − z·sin a, x·sin a + z·cos a). Map-Editor: Häuser über die Liste „Platzierte Häuser“ wählen, `M` = Verschieben (`moveStart`/`moveDrop`/`moveCancel`).
Starterhaus (v0.18): Noahs Export, Hecke per `gardenParts` (houses.js, auch vom Haus-Editor benutzt) beim Laden erzeugt.

Map-Eintrag: `{ k: "starter" | "lokal", d: Hausdaten (nur lokal), x, z, y, a (Grad), home }`. `home` = Zuhause (Spielstart vor der ersten Tür).

## Straßen (seit v0.19)

Straßentypen in `TYPEN` (road.js): `zwei`, `zwei-gw`, `ein`, `ein-gw`, `rad` – Fahrbahnbreite (2,6 m je Spur), Gehweg beidseitig, Markierungen.
Eine Straße mit `typ` ignoriert Breite/Kerbs/Gehweg der Punkte (alte Straßen ohne `typ` bleiben wie gebaut). Kreuzungen: `prio()` (breiter, dann älter)
gewinnt, die andere lässt dort ihren Belag weg; Markierungen und Gehwege entfallen auf fremder Fahrbahn (`onRoad`). Editor: Einrasten in `endAt`
(Straßenende → Verbinden, gleicher Typ wird eine Straße; Straße → Einmündung `j`), `matchCross` gleicht Kreuzungen in der Höhe an, Griffe nur an offenen Enden.

## Kreuzungen (seit v0.19.8)

`junction.js`: `findNodes` sucht Knoten (Straßenende auf einer Straße = Einmündung, Mittellinien kreuzen sich auf gleicher Höhe ±1,5 m = Kreuzung,
Ende an Ende = Übergang; nahe Knoten und Knoten mit überlappenden Bereichen werden verschmolzen). `buildOne` macht daraus Arme (jede Richtung,
in die eine Straße vom Knoten weggeht), sortiert sie nach Winkel und baut zwischen je zwei Armen eine Ecke: `fillet` (Innenecke, Bordstein-Bogen
4 m mit Gehweg, 3 m ohne, 1,2 m Radweg, bei spitzen Winkeln kleiner), `reflex` (stumpfe Außenseite: scharfe Ecke), `along` (durchgehende Straße:
Rand folgt der Straße). Jeder Arm wird hinter dem Bogen mit einem exakten Querschnitt geschnitten (`Road.secAt`), die Straße spart den Bereich aus
(`Road.jz`, `Road.pieces`, Enden in `Road.jEnd`). Die Kreuzung zeichnet Asphalt als Fächer um die Mitte, Randlinien (auf der Fächerhöhe),
Gehwege mit Bordstein um die Ecken und Seitenwände in eigene Netze (`World.jmesh`, `World.jwmesh`). Physik `jQuery`, Gelände `jCarve`
(drinnen 15 cm darunter, Rand 2,5 m bündig, dahinter Böschung; hinter den Schnittlinien gilt die Straße), Pflanzenabstand `jDist`.
`Road.nearest` liefert `over` (Abstand hinter einem offenen Ende): dort gibt es keine Straße, kein Abtragen und keinen Pflanzen-Freiraum mehr,
Sackgassen bekommen einen runden Gelände-Abschluss und eine Stirnwand. `World.carve`: unter einer Fahrbahn wird immer abgesenkt.

## Objekte und Gras-Sichtweite (seit v0.19)

`objekte.js`: Assets in `OBJEKTE` (bisher `laterne`), Map-Feld `objs: [{ k, x, z, y, a }]`, Kollision über `Objekte.near`. Für FBX-Modelle liegt
`FBXLoader.js` in `lib/three/addons/loaders/`. Gras/Kleinkram (`sp < 1,2`) liegt in 64-m-Kacheln (`buildTiles`), `cull` blendet Kacheln
außerhalb der Gras-Sichtweite aus (Einstellung `grass` in `leaarn-settings-v1`, 0 = unbegrenzt), der Shader lässt die Halme davor wegschrumpfen.
Im Map-Editor gilt keine Grenze (`veg.limit = false`).

## Straßen: Gehweg (seit v0.16)

Punkte haben zusätzlich `sl`, `sr` (Gehweg links/rechts ab diesem Punkt) und `gs` (0 europäisch = kleine Backsteine, 1 amerikanisch = Betonplatten 1,5 m).
Gehweg = 2,4 m breit inkl. Bordstein, 15 cm über der Fahrbahn, liegt außen neben den Kerbs. Pflaster als eigenes Netz `wmesh` mit zwei im Browser gezeichneten Texturen
(`walkTex` in road.js), Bordstein und Stirnseiten im normalen Straßennetz. Physik: `query` liefert `kind: "walk"`, Gelände-Randstreifen liegt bündig mit dem Gehweg,
auf Brücken rückt die Brüstung an die Gehweg-Außenkante (`face(q, Seite)`). Pflanzen halten Abstand zum Gehweg (`roadDist`).

## Garten und Supermarkt (seit v0.17)

Zaun (`zaun`) und Hecke (`hecke`) sind Kanten-Teile (`fence`/`hedge`), zählen nicht zur Grundfläche (Drehpunkt des Hauses bleibt gleich), aber zur Kollision
(`HouseInst.reach`, Grenzen `min2`/`max2`). `HouseEditor.autoGarden(id)`: Rand des Grundstücks (Etage 0), ohne Kanten mit Hauswand, Eingang 2 m vor der ersten Tür.
Supermarkt-Teile mit `act: "laden"` und `laden: "tiefkuehl" | "obst" | "allg"` (Gefriertruhe, Obstregal, Warenregal) öffnen `Shop` (shop.js).

Läden (seit v0.19.7): Wandteile `shopwin: 1|2|3` (Schaufenster, Glas als eigenes Netz), `door: true, auto: true` = Automatik-Schiebetür (zwei Flügelgruppen `door.leaves`,
öffnet in `HouseInst.update(dt, pl)`, wenn der Spieler (`world.sensor`, gesetzt von Play) vor oder hinter der Tür steht; Kollision wie bei Türen über `s.door.open > 0.45`, keine E-Interaktion).
Neue Bauteil-Art `kind: "deco"` (Markisen, `awn: 1|2|3`): liegt auf einer Kante, eigener Platz (`slot` "a…"), ersetzt die Wand nicht, ragt in die angeklickte Zelle, `p[6]` = 1 spiegelt die Seite.
Kategorie `objekte` ersetzt `shop` (Teile-IDs unverändert); `HouseEditor` biegt eine gespeicherte Kategorie `shop` auf `objekte` um.

Supermarkt (seit v0.19.9): fertiges Haus `supermarkt` in haeuser.js (per Code gebaut, 12 × 8 m, Grundstück +1 m, vorne +3 m), im Haus-Editor
„Supermarkt als Vorlage“ (neues Haus in der Liste). Sortiment in items.js (`preis`, `laden`).

## Standardkarte, Häuser kaufen, Hunger (seit v0.20)

Standardkarte: `leaarn/maps/hub.txt` (Export aus dem Map-Editor, Feld `std: "hub-1"`). sceneio.js: `STD_MAP`, `savedIsCurrent`, `loadStandard`.
Beim Start wird eine gespeicherte Szene nur übernommen, wenn ihre Kennung `std` gleich `STD_MAP` ist, sonst einmal die Standardkarte geladen
(`app.ready`). Neue Karte: Datei ersetzen und `STD_MAP` hochzählen. Fertige Häuser mit `preis`/`miete` (haeuser.js, `villa`) sind abgeschlossen:
besitz.js (`save.besitz`, `kaufen`, `mieten`, `abrechnen` je echtem Tag, Dialog `Makler`), play.js `inSide` (Innenseite der Tür = Seite mit Boden).
Hunger: save.js `HUNGER` (60 Min. voll → leer, Aufwachen mit 25 %), `save.hunger`, Items mit `satt`, essen mit F (`take`), Ohnmacht `faintNow`, Bett `bed()`.

## Schritte, Steine, freie Vegetation (seit v0.20.1)
Schrittgeräusche: `src/schritt.js`, Dateien `leaarn/sounds/step_hart_1–7.mp3` und `step_gras_1–7.mp3` (aus Shizuku). Untergrund: Straße/Gehweg/Hausboden/Kies/Fels = hart, Erde = beide gemischt (Tiefpass 750 Hz, Tempo ×0,8), sonst Gras. Der Takt kommt aus der Beinanimation (`Player.onStep`).
Vegetation: das `rot`-Feld codiert zusätzlich `2π · (frei + 2 · Steinlage)`: Steine werden zufällig gedreht (`ROTMAX`), `frei` = auf Straße/Grundstück gemalt, wird von `clearRoad` nicht entfernt. Format der Karten bleibt gleich.
Trinken: Items mit `trink: 1` (Wasser, Milch). Sport: `faecher/sport.js`.

## Kleidung und Klamottenladen (seit v0.21)
`src/kleidung.js`: 48 Formen (`FORMEN`, je Slot kopf/hals/ober/jacke/hose/schuhe) × 2 Varianten (`V`, Farben/Muster streifen, karo, tarn, block) = 96 Artikel mit IDs `kl_<form>_<n>` (nie umbenennen). Muster sind Teilkästen, keine Texturen. `koerper(look)` baut die Figur je Glied (player.js `figure`, Schaufensterpuppen über `puppeParts`). Getragen: `save.char.outfit` (Item-IDs), geändert mit F am Kleiderschrank (`src/outfit.js`). Läden: Regale/Ständer in houses.js mit `laden` kl-acc, kl-pulli, kl-mantel, kl-hose, kl-schuhe (shop.js).
Steckbrief: großes Periodensystem `bigPse()` in learn.js.

## Dächer, Säulen, Wandfarben, Pool (seit v0.21.1)
Dach/Giebel: `rise` (Steigung je Zelle, 22,5° = tan 22,5°), `ridge` = Firststück (zwei halbe Schrägen zur Zellmitte, r gerade/ungerade = First-Richtung). Giebel f = 2 = Spitze. Säulen: obj mit `col` (eigener Platz „c“). 1/4-Wand: `quarter`. Geländer: Handlauf über die ganze Kante, Pfosten (`rposts`) an den Enden.
Wandfarben: Index 7 eines Wandteils `[[Farbe, Stil] | null (Seite entlang der Kanten-Normale = außen), [Farbe, Stil] | null]`, Stile `WSTIL`, gebaut als dünne Farbschicht (`paintOver`). Werkzeug im Haus-Editor: Kategorie „paint“, Palette `PAL`.
Pool: Bodenteil `pool`; `poolParts` baut Rand + Becken. Becken liegt unter dem Weltboden: Maske schreibt Stencil, `POOL_F` setzt dort die Tiefe zurück, dann Inneres und Wasser (Renderer mit `stencil: true`). Nicht begehbar (Kasten-Kollision).
Licht: Gelände `castShadow`, Sonne in engine.js (Kern, Strahlen, Schein), Linsenreflex `flare()` mit Verdeckung über `world.sunBlocked`. Figur: `SCALE` 0,9 in player.js.

## Wohnung einrichten (seit v0.24)
`wohnung.js`: Am Laptop (Navigation „Wohnung einrichten“) schaltet `Play.openWohnung()` in die Einrichten-Ansicht (`Einrichten`): eigene Kamera von oben, Möbel aufnehmen/abstellen auf dem Raster, R dreht, Entf lagert ein, Bild ↑/↓ wechselt die Etage.
Spielstand `save.wohnung = { haus, layout, lager, next }`: `layout[Haus-ID]` ersetzt die Möbel (Bauteile mit `cat: "obj"` oder `"deko"`) aus dem Bauplan dieses Hauses, `lager` sind eingelagerte Möbel. Jedes Möbel hat eine feste `uid` (steht im Bauteil an Stelle 8); Lager-Möbel speichern ihren Inhalt unter `save.lager["m:<uid>"]` (alte Schlüssel „home:<Nummer>“ werden beim ersten Einrichten umgezogen).
Umzug (`einziehen`) beim Kaufen/Mieten, Mietende/Kündigung (`ausziehen`): siehe Kommentar oben in wohnung.js. Neue Möbel/Deko für das Spiel: als Bauteil in houses.js mit `cat: "obj"` (oder `"deko"`) anlegen, dann sind sie automatisch verschiebbar und einlagerbar; ein Lager-Symbol kommt in `ICO` (sonst ein Platzhalter).

## Blender-Modelle (seit v0.25)
Noahs FBX-Dateien werden nicht zur Laufzeit geladen, sondern einmal umgerechnet in `fbxdaten.js` (Netz in Millimetern, Farbe je Dreieck, Farben wie in Blender). Möbel: Bauteil in houses.js mit `fbx: "<Schlüssel>"` (+ `box`, optional `sit`). Map-Objekte: Eintrag in objekte.js mit `build: fbxObj("<Schlüssel>")` und `col` oder `cols` (mehrere Kollisionskreise). Vorne = +z.

## Autos (seit v0.26)
`careditor.js` ist der Auto-Ersteller (Modus „cars“, aus Hauptmenü und Map-Editor). Die Autos liegen lokal unter `leaarn-cars-v1` (`autos.js`: `loadCars`, `saveCars`, `aktuellesAuto`); das gewählte Auto fährt im Auto-Test. `kennwerte()` simuliert 0–100, Vmax und Verbrauch mit der echten Fahrphysik auf einer flachen bzw. 6 % steilen Teststrecke.
`car.js`: alle Werte in `CAR_DEF` (neu: `steerRate`, `steerSens`, `vmax`, `abs`, `tcs`, `downF`, `downR`, `tank`, `eta`, `idleL`, `cut`). Verbrauch = Motorleistung / (Wirkungsgrad · 32 MJ/l), Wirkungsgrad aus Drehzahl und Last (`effic`), Schubabschaltung, Leerlauf als Minimum. `car.fuelX` (Spiel-Faktor) bestimmt, wie schnell der Tank im Spiel leer wird. Tempomat: `car.setCruise(m/s)`.

## Möbelhaus, Böden, E-Autos (seit v0.27)
Möbelhaus: `moebelhaus()` in haeuser.js (16×12, `laden: true`). Die vier Theken sind Bauteile `moebel-tresen-*` (houses.js, `act: "laden"`, `laden: "mo-<abteilung>"`, `tresen: true`). Sortiment und Preise in `MOEBEL` (shop.js, Abteilung → [Bauteil-ID, Preis]); Kaufen legt `{ id, uid }` in `save.wohnung.lager`.
Böden: `boden-asphalt`, `boden-bodenplatte` (Fugen), `boden-parkplatz` (Linie an Kante r, dreht mit R), `boden-strom` (`strom: true`). `buildHouse` sammelt Ladeplatten-Felder in `b.strom` ([x, z, Etage]); drive.js `aufLadeplatte()` prüft sie.
Häuser drehen: `H.e.a` in Grad mit 0,1° Genauigkeit (`hdreh` in editor.js).
E-Autos: `CAR_DEF.elektro`, `akku` (kWh), `etaE`, `reku`, `ladeKW`; `capOf(d)` liefert Akku bzw. Tank. Bei Elektro sind `car.fuel`/`used` in kWh; Verbrauch = Antriebsleistung / etaE + Standby − Rekuperation (Schub und Bremse).

## Update v0.28
Editor: Häuser-Höhe fein über `hhoch(d)`, Werte direkt über `hset(k, wert)` (Zahlenfelder `data-n="hrot"`/`"hy"`, Enter übernimmt, Escape verwirft).
Möbelhaus: `buildHouse` setzt `b.schau`, sobald ein Bauteil mit `tresen: true` im Haus ist, und lässt dann nur Tür- und Laden-Aktionen übrig.
Finanzen: `zahlen(art, betrag, name)` in save.js zieht Geld ab und bucht in `save.fin` ([{ t, k, e, n }], höchstens 2000 Einträge); `buchen()` für Einnahmen (Hausverkauf). Arten: miete, haus, verkauf, essen, kleidung, moebel, sonst. Neue Ausgaben bitte immer über `zahlen()` laufen lassen. Anzeige: `Stats.finanzen()` in stats.js.
Mathe: `winkel.js` ist jetzt „Winkel messen“ (ID unverändert `winkel-einstellen`). Figuren mit ganzzahligen Kantenrichtungen, Geodreieck als SVG-Gruppe (Null im Ursprung, Drehung `gd.a`). `rechner.js` ist der Taschenrechner, eingeschaltet über `aufgabenSpiel(kopf, klasse, { rechner: true })`. `formeln.js`: Formeln mit Klassenstufe, Stufe = Klassenbereich (5–7, 7–8, 9–10). Kleines 1×1 hat eigene `lohn`-Stufen.
Fehler-Detektiv: Fehler `{falsch|richtig|Art}` (Art Z/G/R/F/T), Stufen-Kennung im Text 1/2/3 sowie M und S (Deutsch). Bei M/S hängen Satzzeichen am Wort; Satzzeichen zählen nur, wenn sie selbst der Fehler sind (`stimmt()`). Mehrere Fehler je Text möglich.
Länder raten: Lupe in learn.js (`kLupeSetup`, `kLupe`), Kopie der Karte in `.le-klsvg`, wird je Runde neu übernommen.

## Update v0.30: Dev-kit und Auto-Baukasten
Dev-kit: menu.js, Knopf unter „Spielstand zurücksetzen“. Masterpasswort `DEV_CODE` in core.js (282828), wird nach richtiger Eingabe unter `KEYS.dev` gemerkt. Das ist nur ein Sichtschutz, kein echter Schutz (der Code steht im Quelltext).
Modell: `def.mdl` im Auto (carmesh.js, Kopf der Datei beschreibt das Format). Karosserie = linke Hälfte (x ≥ 0), wird gespiegelt; Reifen = ganze Meshes mit Achse x. `specAusModell(def)` setzt wheels, R, size, area aus dem Modell (Gewicht vorne über `mdl.wfv`, Versatz `dz`).
Operationen in carmesh.js: `kantenRing` + `loopCut`, `extrude`, `loescheFlaechen`, `dreiecke` (Ear Clipping). Radhaus: `bodyTris` schneidet mit eigener BSP-CSG Zylinder um alle 4 Räder aus.
Oberfläche: carbau.js (`Bau`), eingebunden im Reiter „Modell“ von careditor.js. Im Spiel baut `carAusModell(def, renderer)` das Auto (car.js), mit Zwischenspeicher je Modell.
Für mich zum Einbauen: Auto im Auto-Ersteller „Exportieren“ (JSON mit Fahrwerten und Modell).

## Hotfix v0.30.1: Achse per Mausrad

In `carbau.js`: Während G/S/E speichert `down()` die gedrückte mittlere Taste in `op.mmb`; `move()` ruft dann `achseAusRichtung()` auf. Diese vergleicht die Zugrichtung der Maus mit den auf den Bildschirm projizierten Weltachsen (Winkel, gewichtet mit der Bildschirmlänge, damit eine auf die Kamera zeigende Achse nicht gewinnt) und setzt `op.axis`. X/Y/Z-Tasten bleiben.

## Hotfix v0.30.2: Kamera beim Fahren

`drive.js`: Verfolgerkamera mit träger Blickrichtung (`camDir`, Rate 2,2/s; Position 3,4/s, Blick 5/s). Alt gehalten: `ly`/`lp` (Gier/Nick) folgen der Mausposition relativ zum Druckzeitpunkt, beim Loslassen weich zurück auf 0; sie schwenken die Kamera um das Auto (Verfolger) bzw. drehen den Blick (Motorhaube, `hq` folgt dem Auto leicht verzögert). Motorhaubenkamera: `def.cam = {x,y,z,pitch,fov}` relativ zur Fahrzeugmitte (Standard in `CAR_DEF`, in `normCar` ergänzt), im Auto-Ersteller unter Specs; `Bau.camMark()` zeigt die Position im Modell.

## Hotfix v0.30.3: Fahrwerkshöhe

`car.js`: `def.ride` (m) verschiebt über `mountOf(d)` den Aufhängungspunkt nach unten, die Karosserie steht damit höher (negativ = tiefer). `def.niveau` (Standard true): `vorspannung(d)` gibt je Achse eine Federvorspannung, sodass die Feder im Stand zu 75 % eingefedert ist – genau die Annahme, mit der `carAusModell` die Karosserie platziert. Ohne Niveau federt das Auto wie früher frei nach Gewicht/Federhärte.

## Update v0.31: Motorsound

`motorsound.js`: `MotorSound(snd, ctx)` baut einen Web-Audio-Graphen (Oszillatoren bzw. Rauschen durch Bandpass → Mix → Verzerrung → Tiefpass → Zündpuls-Modulation → Kompressor). `set(rpm, load, an)` wird jeden Frame aufgerufen. Grundton = rpm/60 × Zylinder/2, jeder Oszillator spielt `ord` × Grundton mit Lautstärke `vol × exp(−((rpm−peak)/breite)²)`, abhängig vom Gas über `gas`. Format `def.snd` steht im Dateikopf; ohne `def.snd` liefert `sndOf(d)` ein Preset passend zum Motor. `renderWav()` rendert ein Hochdrehen über einen OfflineAudioContext. `car.js` setzt dafür `car.load` (wirksames Gas).

`carsound.js`: Reiter Sound im Auto-Ersteller (Presets, Regler, Oszillatoren, Kurvengrafik, Vorhören). `drive.js` spielt den Sound live, M = stumm.

## Hotfix v0.31.1: Motorsound realistischer

`motorsound.js`: Typ `zuend` ist ein AudioWorklet (Quelltext als Blob im Modul, keine Extra-Datei) und erzeugt pro Zündung einen abklingenden Stoß mit zufälliger Stärke und zufälligem Zeitpunkt. Je Oszillator gibt es einen eigenen Biquad-Filter (Grenze = `fOrd` × Tonhöhe) und einen LFO (Oszillator oder Zufallspuffer) auf Lautstärke, `detune` der Quelle oder `detune` des Filters. Global gibt es den Auspuff-Kammfilter (Delay mit Rückkopplung, Länge → Verzögerung 2·L/343 s) und Schubknallen (gefiltertes Rauschen, in `set()` zufällig aufgerissen). `normSnd` ergänzt alte Sounds an Ort und Stelle. Das Format steht im Dateikopf.

## Update v0.31.2: Spiel-Autos und Autokauf

`spielautos.js`: Liste `SPIELAUTOS` mit `{ id, preis, farben: [[Name, Farbe]], def }`, wobei `def` der Export aus dem Auto-Ersteller ist. `lackiert(a, i)` färbt alle Lack-Flächen in der Originalfarbe um. Jedes Auto dort wird in `objekte.js` automatisch zum Objekt `auto-<id>` (Map-Eintrag `l` = Lackfarbe, Modell über `carAusModell`, im Stand eingefedert, Kollision als Kreisreihe). Der Map-Editor zeigt es unter „Autos“ mit Farbwahl. Im Spiel öffnet `play.findAct` an einem platzierten Auto den Dialog `autohaus.js`; gekaufte Autos liegen in `save.autos = [{id, l, t}]`, die Buchung läuft unter der Kategorie `auto`. `careditor.js` legt jedes Spiel-Auto einmalig in die eigene Liste (Merker `leaarn-spielautos-v1`).

Neues Auto einbauen: Export-JSON als weiteren Eintrag in `SPIELAUTOS` einfügen.

## Update v0.31.3: Autohaus, eigene Autos fahren

`haeuser.js` → `autohaus()` (Def-Flag `halle: true`: `cutAbove` blendet drinnen nichts aus). Neue Teile in `houses.js`: `auto-rampe` und `autoplatz` mit `slot: {h, p}` sowie `abholplatz` (`abhol`). `buildHouse` sammelt sie in `b.slots`/`b.abhol`, `HouseInst.anker(abhol)` liefert Weltkoordinaten {x, z, y, a, p}. `objekte.einrasten(world, e)` setzt Autos im Map-Editor auf den nächsten Anker (bis 3 m), mit Neigung `e.p` (Rotation in YXZ-Reihenfolge).

Kauf (`autohaus.js`): Das Auto bekommt `pos` = nächster Abholplatz (bis 80 m). Ein dort geparktes eigenes Auto rückt 3,2 m zur Seite. `play.parken()` setzt eigene Autos als `temp`-Objekte (werden nicht in die Map gespeichert). E am eigenen Auto öffnet `drive` mit `{ carDef, besitz: i }`. Dort setzt `reset()` das Auto an `pos`, `aussteigen()` speichert `pos`/`fuel` und wechselt zurück nach `play` mit `{ spawn }`. Es gibt keine Kollision Auto ↔ Haus.

Kamera beim Fahren: `zoom` (Mausrad, 3,2–26 m), C wechselt zwischen außen und Motorhaube.

## Speicher im Browser

`leaarn-scene-v1` (Map), `leaarn-save-v1` (Geld, Lernstatistik), `leaarn-houses-v1` (Häuser aus dem Haus-Editor),
`leaarn-settings-v1`, `leaarn-ui-v1`, `leaarn-dev` (Editor-Code **616161**).

## Geplant

Laden/Kaufen (bessere Häuser, Möbel), Treppen und begehbare Obergeschosse, Auto kaufen und über die Map fahren (car.js/drive.js stehen bereit,
Kollision Auto ↔ Haus fehlt noch), weitere Fächer und Spielarten, Orte auf der Map mit Aufgaben.

## Großer Speicher (seit dem Update vom 04.12.2026)
Große Schlüssel (Liste `BIG` in `src/core.js`) liegen in IndexedDB (Datenbank `colorspace-big`, Tabelle `kv`, Schlüssel wie vorher), nicht im localStorage, den sich alle Apps von Color Space teilen (≈ 5 Mio. Zeichen). `core.js` liest sie beim Laden einmal in `MEM` (Top-Level-`await bigInit()`), `store.get/raw` bleiben dadurch synchron; `set/setRaw` schreiben in `MEM` und asynchron nach IndexedDB. Alte localStorage-Einträge werden beim Start übernommen und erst gelöscht, wenn die Kopie gleich zurückgelesen wurde (sonst bleibt der Schlüssel im localStorage, `KEEP`). Ohne IndexedDB läuft alles wie früher. Neue große Daten: Schlüssel in `BIG` eintragen. Löschen über `store.remove(k)`. Three.js liegt seit diesem Update in `lib/three/`.


## Update v0.14: Prozedurale Felgen (05.12.2026)
- Felge = Modifier auf einer Reifenfläche: `f.rim` (Parameter, Standard `RIM_DEF` in `carmesh.js`). Nur wirksam, wenn die Fläche rund und eben ist und um die Achse liegt (`istFelgenFlaeche`: ≥ 8 Punkte, eben in x, Radius-Verhältnis > 0,85).
- `meshTris` ersetzt solche Flächen durch `felgeTris(m, f)`: Felgenhorn, dunkles Felgenbett mit Boden, Bremsscheibe, Speichen je Stil (`RIM_STILE`: speichen, doppel, turbine, kreuz, scheibe), Nabe, Radmuttern, Kappe. Außenseite = Richtung der Flächennormale. Spiegeln (`sx`) erzeugt neue Punkte (Dreiecke teilen Punkt-Objekte).
- Bedienung in `carbau.js`: `felgenHtml`, `felgePick` (runde Fläche mit größtem x), Knöpfe `rimpick/rimon/rimoff`, Stil `data-cbrs`, Muttern `data-cbrn`, Regler `data-cb="rim.<k>"` (Prozent/Millimeter werden umgerechnet). `cloneMesh` kopiert `rim` mit.
- Leaarn hat den Code noch nicht (dort bleibt die Fläche flach), bis der Auto-Editor wieder angeglichen wird.

## Update v0.15 (05.12.2026)
- Auto `columbus` (Pekko Columbus) in `spielautos.js`, Lack = Flächen in `#a69b9b`. Motorsound = `def.snd` aus dem Export (das WAV aus dem Sound-Reiter ist nur eine Vorschau, wird nicht gebraucht).
- Strecke `valleyrun` = `strecken/Rennen_1_Valley_Run.txt` (Noahs Map-Export mit Toren), erste in `STRECKEN`; Datei-Einträge haben `mode`/`laps` für die Anzeige im Menü.
- Raycrr nicht mehr in `SECRET` (index.html), nur noch in `PRE`.
- Manuelle Schaltung: Einstellung `settings.manual`; `car.manual` (setzt `drive.js` jedes Bild), `shiftUp/shiftDown` in car.js (R ↔ N ↔ 1 … n, Runterschalt-Schutz über `rpmW`, R nur unter 1,5 m/s), manuell ist W auch im R Gas. Tasten in `drive.key`: Umschalt hoch, F runter, G tanken. Controller in `input.drive(dt, manual)`: B (1) hoch, A (0) runter, Handbremse X (2) bzw. bei Automatik A oder X.

## Update v0.16 (06.12.2026)
- Gelände unter geneigten Straßen (`road.carve(x, z, cell)`): Rasterpunkte bis 1,5 Zellen vor der tiefen Fahrbahnkante liegen auf Höhe der tiefen Kante, unter der Fahrbahn bei Neigung etwas tiefer (`0,15 + 0,6·tan`). Vorher ragte das 4-m-Raster an der tiefen Kante durch (gemessen am Nürnbergring: 2912 → 13 Messpunkte, max. 35 → 6 cm). Das Raster bleibt 4 m.
- Fahrkamera (drive.js): Versatz zum Auto geglättet (`camRel`, `lookRel`), Tempo-Abstand `camX` linear bis +1,5 m bei 300 km/h.
- Sichtfeld: `settings.fov` (Standard 55°), Regler im Pausenmenü (`data-pfov`) und in den Einstellungen; Motorhaube um denselben Betrag verschoben.
- Curb-Sound (`curbsound.js`, neu in `MODULES`): je Rad Anteil der Reifenbreite auf dem Curb (5 Messpunkte über 26 cm), für jede Fuge (`RIPPE` = 0,32 m) ein kurzer synthetischer Schlag, Lautstärke linear mit dem Anteil.
- Strecke „Rennen 2: Nürnbergring“ (`strecken/Rennen_2_Nuernbergring.txt`, 1 Runde, 13 Checkpoints).
- v0.16.1: Curb-Sound = Noahs `sounds/curb.wav` (Lautstärke je Schlag 0,75 = Lautheit seines 100-km/h-Beispiels), ein Schlag je Curb-Streifen (`RIPPE` 2,2 m → 12,6 Schläge/s bei 100 km/h, gemessen in seinem Beispiel ≈ 0,077 s Abstand). Ohne Datei: synthetischer Ersatz.

## Update v0.17 (06.12.2026)
- Hauptmenü: „Spielen“ ausgegraut (`disabled`, bis Noah den neuen Racing-Hub liefert), „Rennstrecken“ ist der Hauptknopf.
- `strecken.js`: Testring und Hub-Sprint entfernt (gen/map-Einträge funktionieren weiter).
- Rundenzahl 1–20 je Rundkurs im Menü (`raycrr-runden-v1` je Strecken-id), übergeben als `opts.laps` an Drive; Drive nimmt eine Kopie von `world.race` mit dieser Rundenzahl (die Map selbst bleibt unverändert). Bestzeiten fürs Rennen gelten je Rundenzahl (wie vorher `best.race[laps]`).
- Auto-Wahl als eigener Schritt (menu.js `pick`, `pickUI`, `statsHTML`, `zeigeAuto`, `pickGo`): Welt ausgeblendet wie im Auto-Ersteller, Bühne mit drehendem Modell (`autoModell` aus objekte.js), Lackfarben aus `spielautos.js`, 15 Werte (0–100, Spitze, Verbrauch simuliert über `kennwerte`, Cache `KENN`). Start über `app.raceTrack(strecke, { carDef, laps })`. Letzte Wahl in `raycrr-autowahl-v1`.
- `spielautos.js`: Lambotti Faro (Noahs Export vom 06.12.), `imSpiel(def)` = Spiel-Auto mit gleichem Namen. Im Spiel nur Sprotto, Columbus, Faro; lokale Autos (Auto-Ersteller) erscheinen in der Auto-Wahl nur mit Dev-kit-Code und rot.
- Auto-Ersteller: Liste zeigt „im Spiel“ / rot „lokal“ (Abgleich über den Namen).

## Update v0.17.1 (06.12.2026): Szenen bauen
- **Map-Größe** (`terrain.js` `rasterFuer(size)`, `MAP_STD` 1440): 10–1440 m, Raster bis 40 m 0,5 m · bis 160 m 1 m · bis 640 m 2 m · sonst 4 m. Kachelgröße `CH` muss im Raster aufgehen (36, sonst 40/32/…). `world.setTerrain(size, res)` legt das Gelände neu an (alle Module greifen über `world.terrain` zu, nie zwischengespeichert). `world.fromJSON` nimmt Größe/Raster aus der Datei; alte Maps mit 4-m-Raster (auch kleinere aus v0.1) landen wie bisher in 1440 m. `world.standard()` stellt 1440 m wieder her. Editor: Datei → „Größe der neuen Map“ (`sizeUI`, `s.msize`), Zoom bis 2 m.
- **Szenen-Helfer** (`objekte.js`, `helper: true`, nur im Editor sichtbar über `objs.zeigeHelfer(v, edOnly)`; Teile mit `userData.nurEditor` verschwinden in der Kamera-Vorschau, das Vorschau-Auto bleibt):
  - `autoplatz`: Fläche `PLATZ` 2,3 × 5,0 m, Pfeil = vorne (+z), Felder `nr`, `car` (id aus spielautos.js), `l` (Lack).
  - `kamera`: Felder `ch` Höhe, `cp` Neigung nach unten, `cr` Rollen, `mm` Brennweite (Vollformat, 24 mm Sensorhöhe → `vfovAus`), `fs` Blende, `fd` Fokus (0 = automatisch auf den nächsten Platzhalter im Bild, `kameraFokus`). Pose über `kameraPose(e)`.
  - Zusatzfelder kommen über `extra` mit in den Export (`extraOut`).
- **Schärfentiefe** (`engine.js` `renderDOF`, an mit `engine.dof = { focus, fs, mm }`): Szene + Tiefe in ein Render-Target (HalfFloat, 4× MSAA), dann ein Bokeh-Durchgang (goldener Winkel, ca. 130 Proben, Radius max. 3 % der Bildhöhe). Zerstreuungskreis physikalisch: c = f²/(N·(s−f))·|d−s|/d.
- Editor: `helferUI`, `camViewSet(o)` (Taste V, Esc beendet), `kamerasNeu()` (Auto-Fokus nach Verschieben von Platzhaltern). Für Noahs Szenen (Fahrzeugwahl, Garage, Showcase): Map-Export laden, an jeden `autoplatz` das gewählte Auto setzen, Blick und Schärfe aus `kamera` übernehmen.

## Update v0.17.2 (06.12.2026): Schatten
- `engine.js` `SCHATTEN` (Stufen low/mid/high) + `schattenStufe(v)`; Einstellung `settings.shadows` = false | "low" | "mid" | "high" (alt `true` → "low", Umstellung in main.js). `quality()` setzt Kartengröße (2048/4096/4096), Bereich (±90/±70/±42 m), Bias/normalBias (0,2/0,14/0,045), Typ (PCFSoft, bei Hoch PCF mit radius 1,4).
- `focus(v)`: Bereich bei Mittel/Hoch um `fwd` × half in Blickrichtung verschoben, Mittelpunkt auf das Raster der Schattenkarte eingerastet (kein Kantenflimmern).
- Autoschatten: Die Karosserie aus dem Auto-Ersteller ist einseitig und unten offen (von oben fehlen die Rückseiten, mit normalBias 0,5 blieb fast nichts). `carAusModell` setzt `castShadow = false` am Körper und hängt eine unsichtbare Kopie (`SCHATTEN_MAT`: colorWrite aus, `shadowSide` beidseitig, `userData.schattenProxy`) an, um 3 % zur Mitte verkleinert (kein Streifen-Flimmern auf der echten Oberfläche). Ghost blendet sie aus, `autoModell` (objekte.js) setzt am Proxy kein receiveShadow.

## Update v0.18 (06.12.2026): Szenen, neues UI, Straßenteile löschen
- **Szenen** in `raycrr/szenen/`: `hauptmenue.txt` (Noahs „Hauptmenü Szene“, 640 m) und `autowahl.txt` („AutoAuswahl Szene 1“, 40 m). `app.szene(name)` lädt sie (Text einmal geholt und im Speicher), setzt `app.szeneAn` und `app.trackOn`, Helfer bleiben unsichtbar. `app.go`: das Menü behält seine Szene, jeder andere Modus (außer Rennen auf Strecken-Datei) lädt die eigene Map zurück (`loadSaved` bzw. Standard). Start mit Charakter: eigene Map wird gar nicht erst geladen (`lazy`).
- Menü (`menu.js`): `szenenBlick(ziel)` = Pose, Bildwinkel, Schärfentiefe aus der Szenen-Kamera; Auto-Wahl stellt das Auto auf den `autoplatz` (Drehung = Platzhalter-Winkel + langsames Drehen), Fokus immer auf dem Auto (Noahs fester Fokus 6,7 m lag vor dem Auto). Ohne Szene: alte Bühne (`buehne()`). „Deine Editor-Map“ liest Rennen/Name aus dem Browser-Speicher (`eigeneMap()`).
- **Neues Spieler-UI** (CSS-Block „Raycrr v0.18“ am Ende von `CSS` in main.js): Variablen `--rc-navy/teal/ice/terra`, nur für `.rc-menu`, `.rc-pause`, `.rc-hud`, `.rc-dlg`, `.rc-char`, `.rc-toast`, `.rc-loadmap`. Abgerundete Ecken brauchen `!important` (global gilt `border-radius:0!important`). Editor unverändert.
- **Drehzahlmesser** (`drive.js` `tachoSVG(red)`, `tachoWinkel`): SVG 260 px, 270° Bogen, Skala bis zur nächsten vollen 1000 über der Drehzahlgrenze, roter Bereich ab `engine.red`, Nadel `#rc-needle` mit Trägheit, Gang `#rc-gear` mit `.rc-shift` ab 92 %.
- **Teil löschen** (editor.js, Straße → Modus `cut`): `cutAt(g)` sucht das nächste Stück zwischen zwei Punkten, `cutShow` markiert rot, `cutRoad(ri, i)`: Rundkurs → offen (Punkte ab i+1 umsortiert), offene Straße → zwei Straßen (zweite Hälfte als neue Straße mit gleichen Einstellungen), Reste unter 2 Punkten fallen weg.

## Update v0.19 (06.12.2026): Replay-Editor, einstellbare Kamera, Look
- **Aufnahme** (`replay.js` `Aufnahme`): Drive schreibt jede Fahrt mit (30 Bilder/s, je Bild 24 Werte: Zeit, Lage, Drehung, Geschwindigkeit, Lenkwinkel, Federweg und Raddrehzahl je Rad, Drehzahl, Last, Gang, km/h; höchstens 20 min). Neustart = neue Aufnahme. `app.replay` = letzte Aufnahme (nur im Speicher).
- **Replay-Editor** (Modus `replay`, `ReplayEditor`): aus Pause/Ergebnis (`data-d="replay"`), behält die Strecke (`app.go` lädt bei `replay` keine eigene Map). Auto als reines Modell (wie Ghost), Räder mit Federweg/Lenkung/Drehung, Motorsound bei 1×. Kameras: `c3` (kamera.js), frei (Ziehen/Mausrad), Motorhaube. Nach Spulen oder Wertänderung rechnet `preroll()` die Kamera-Trägheit 2,5 s vor dem Zeitpunkt nach.
- **Kamera** (`kamera.js`): `KAMERA_STD` (= Kamera bis v0.18), `KAMERA_INFO` (Regler), `Verfolger` wird von Drive und Replay benutzt. Noahs Export → Werte in `KAMERA_STD` eintragen. Im Spiel ersetzt die Spieler-Einstellung „Sichtfeld“ `fov` (außer bei „im Spiel verwenden“).
- **Look** (`post.js`): `LOOK_STD` (neutral), `LookPass` (Szene+Tiefe → verkleinerte Kopien für Klarheit/Struktur und Bloom → Abschluss-Shader). Bewegungsunschärfe aus der Tiefe zurückgerechnet (vorige View-Projection), Maske „Auto bleibt scharf“ über Abstand zur Kamera (`lookCtx.carDist`), normiert auf 60 Bilder/s. `engine.look` (null = aus) und `engine.lookCtx`; Schärfentiefe läuft davor, falls an. Noahs Export → Werte in `LOOK_STD` eintragen und in Drive `engine.look` immer setzen (heute nur mit „im Spiel verwenden“, Speicher `raycrr-look-v1`).
- Export/Import: `Raycrr_Kamera_Look.json` = `{ typ: "raycrr-kamera-look", kamera, look }`.

## Update v0.19.1 (06.12.2026): Standard-Kamera und -Look von Noah, Montacana Circuit
- `kamera.js` `KAMERA_STD` = Noahs Export (Raycrr_Kamera_Look.json vom 06.12.), alte Werte im Kommentar darüber.
- `post.js`: `LOOK_NEUTRAL` (alter neutraler Look) und `LOOK_STD` = Noahs Look. `lookMitStaerke(L, k)` blendet Wirkungs-Werte linear zwischen neutral und L; Form-Werte (`FORM`: Stil, Glow-Schwelle, Vignetten-Weichheit, Korngröße, Split-Farben, Balance) bleiben.
- Drive setzt den Look jetzt immer (`lookSetzen()`): `LOOK_STD` (bzw. der Replay-Editor-Look bei „im Spiel verwenden“) × Einstellung `settings.look` (0–100, Standard 100; Einstellungen und Pausenmenü). Menü und Auto-Wahl bleiben ohne Look.
- `settings.fov` Standard 53,5 (einmalige Umstellung von 55 über `fov191`), Regler in 0,5°-Schritten.
- Strecke `strecken/Rennen_3_Montacana_Circuit.txt` (id `montacana`).

## Update v0.20 (06.12.2026)
- Schattendistanz: `settings.shadowDist` near/mid/far → `engine.quality({ shadowDist })`, `SCHATTEN_DIST` (×1 / ×1,7 / ×2,6 Bereich); Kartengröße wächst mit √Faktor (höchstens 4096), normalBias ebenso.
- Replay-Editor: I/O-Bereich (`ein`/`aus`, Tasten I/O, Anzeige `#rc-rpsel`), Abspielen stoppt bei O. MP4-Export (`exportDialog`, `mp4`): Renderer auf Zielgröße (16:9, Pixelverhältnis 1), normale Bildschleife ruht (`engine.render` ersetzt), Bild für Bild `szene(dt, 1, dt)` → `VideoFrame` aus der WebGL-Leinwand → `VideoEncoder` (H.264, `waehleCodec`, Bitrate ≈ 0,12 Bit je Bildpunkt) → `mp4-muxer.js` (wie EZ Crop nachgeladen). Zeitstempel selbst vergeben. Bewegungsunschärfe mit fester Bildzeit (`lookCtx.frameDt`). Ohne Ton.
- `LOOK_STD` = Noahs zweiter Export (06.12.2026).
- Map-Editor → Datei → „Aus dem Spiel laden“ (`spielMaps()`, `data-e="gload"`): alle `STRECKEN` mit Datei + `szenen/hauptmenue.txt` + `szenen/autowahl.txt`; geladen wird mit `std = STD_MAP`, damit die Map beim nächsten Start nicht durch den Hub ersetzt wird.

## Update v0.21 (06.12.2026)
- Einstellungen: `SET_V = 21` in main.js – ältere Stände werden einmal verworfen. Lenkglättung Standard 10 %, Regler bis 30 % (drive.js begrenzt auf 0,3).
- Erster Start: charedit.js geht nach dem Charakter immer ins Menü. Ohne `settings.preset` zeigt menu.js `presetFrage()` (Low/Mid/High aus `GRAFIK`, `presetSetzen(k)`); Low schaltet Schatten, Look und Menü-Unschärfe (`settings.dof`, neue Einstellung) aus, Auflösung bleibt. High: Schatten hoch/weit, Gras 200 m.
- Übungsmodus: Knopf „Üben“ (`data-ue`) je Strecke → Drive mit `{ race: false, practice: true }`. R halten = `spulenStart`/`spulen` (2-fach Tempo rückwärts durch `Aufnahme`), Loslassen = `spulenEnde` (Aufnahme ab dort abgeschnitten über `Aufnahme.cut(t)`, Countdown `cd` 2 s, dann weiter mit dem Tempo dieses Augenblicks). Keine Zeitmessung, Tore nur gedimmt.

## Update v0.21.1 (07.12.2026)
- `LOOK_STD` (post.js) = Noahs dritter Export (Raycrr_Kamera_Look.json vom 07.12.2026). Kamera im Export war identisch mit `KAMERA_STD`, daher unverändert.
- `strecken/Rennen_1_Valley_Run.txt` durch Noahs überarbeitete Fassung ersetzt (Start, Tore, Objekte gleich; Straßen, Gelände und Vegetation neu).

## Update v0.21.2 (08.12.2026)
- Bestzeiten je Auto: Schlüssel in `raycrr-best-v2` = Streckenschlüssel + `#` + Auto (`opts.carKey` aus der Auto-Wahl: Spielauto `c.k`, eigenes Auto `l:<Name>`). `bestOfCar()` (race.js) übernimmt alte Einträge ohne Auto für das Auto, das im Feld `car` steht. Menü: Liste zeigt die schnellste Zeit mit Auto, Auto-Wahl `bestHTML()` die Zeit des gewählten Autos.
- Lenkdämpfung `settings.steerDamp` (0–100 %, Standard 30): `Drive.daempfung(kmh)` multipliziert den Lenkbefehl (Tastatur und Controller, nicht Maussteuerung) mit `1 − s · 0,65 · (kmh − 30)/150` → begrenzt den Einschlag, nicht die Lenkgeschwindigkeit.
- Controller LB / L1 (`buttons[4]`) = Kamera wie C (`inp.cam` in input.js).
- Handbremse (car.js): `hbK` (schnell an, langsam aus), Hinterräder ohne Antrieb, Seitenkraft −55 %, Längskraft −35 %, Haftgrenze −25 % (jeweils mal hbK).
- `reifensound.js`: Noahs `sounds/reifenbremsen.wav` (Schleife 0,6–2,8 s mit vorberechneter Überblendung) und `reifenbremsen_2.wav` (einmal, wenn das Auto in ≈ 1,55 s steht, Vollbremsung geradeaus). „Blockiert“ = Schlupf < −0,2 (über dem Haftpunkt des Reifenmodells). Bremse nur > 90 %, nach 0,3 s, ohne ABS; Handbremse nach 0,3 s (auch mit ABS). Lautstärke der Dateien unverändert, nur bei wenig Tempo leiser.

## v0.22: Schotter- und Kiespiste
- Typen `schotter` und `kies` in `TYPEN` (road.js) mit `gravel`, Belag/Staub/Haftung in `GRAVEL` (mu 1,02 bzw. 0,97, Asphalt 1,35). Breite `tw` (3–12 m, Standard `GW_STD`), Tiefe `gd` in cm (0–40, `GD_STD` 15), beide im Export. Keine Linien, keine Curbs.
- Oberfläche `gProf(dd, o, hw, k)` / `gRaw`: Spurrillen (±0,8 m, wandern), Mitte +0,3, außen +0,55, Buckel, Schlaglöcher, alles mal Tiefe k; um `1,2 · k` angehoben (Rillen ≈ Fahrbahn-Ebene), weil das 4-m-Gelände-Raster sonst quer über schmale Pisten spannt und in den Rillen durchsticht. Rauschen aus `vnoise`, Samen aus `uid`; Rundkurse blenden die letzten 20 m auf den Anfang über.
- Glätte `gFade`: linear über `FADE` = 14 m zu Kreuzungs-Bereichen (`jz`), Brücken und eingemündeten Enden (`gZones`).
- Netz `buildGravel()` → eigenes `gmesh` je Straße (indiziert, weich schattiert, FrontSide), Raster ≈ 1 m × 0,3 m, Bankett `gApron`/`gApronY` (1,6 m Mittel, ausgefranst, bis −0,34 m), freie Enden laufen 1,2 m aus. Kein Asphalt-Quad, keine Seitenwände (außer ohne Gelände-Anpassung).
- Physik `query()`: Höhe und Normale aus dem Profil (Ableitungen quer/längs), `kind: "gravel"`, `mu`/`rr`; Bankett als `apron` (world.ground nimmt dort das Gelände, wenn es höher ist).
- Gelände: unter/neben Pisten 15 cm tiefer (sonst Schattenstreifen auf dem hellen Belag). Staub: `Road.dust` / `World.dust` → `terrain.tintFn`, `terrain.tint`/`tintC` je Rasterpunkt, `buildChunk` mischt die Farbe.
- Kreuzungen: `J.gravel`, wenn alle Arme Pisten sind (Belag der ersten Piste, Bankett `GSK` statt Seitenwand); sonst Asphalt.

## v0.22.1: Unsichtbare Hitboxen auf Brücken
- `Car.obstacles` (car.js): Pflanzen/Steine (`veg.near`) zählen nur, wenn `p.y − terrain.heightAt(Pflanze) ≤ 2,5` – die Kollision war höhenlos, Bäume unter der Brücke blockierten Autos auf der Platte (Test: 116 von 963 Brückenpositionen getroffen, jetzt 0).
- Brüstungen: nur wenn die Auto-Mitte auf der Platte liegt (`|d| < face(q, sd)`, Höhe −0,3…+2,2 m über der Plattenoberseite) und beide Querschnitte des Abschnitts Brücke sind (`q.a.br && q.b.br`, dort ist die Brüstung auch gebaut); `face` jetzt mit Seite (Gehweg wie gezeichnet). Vorher traf eine Straße unter einer niedrigen Brücke (Durchfahrt ≈ 1,6 m) oder eine Nachbarstraße auf gleicher Höhe die Brüstung.
- Test-Muster: Auto per `c.p.set`/`c.q` an Straßenpunkte setzen, `c.impulse` durch Zähler ersetzen, `c.obstacles(fwd)` aufrufen; alt gegen neu über zwei Ports (git worktree).

## v0.22.2: Tastenbelegung, Pekko Pintus, Rennen 4, Look
- Auto-Ersteller (`careditor.js`): Knopf `#rc-cekeysb` („⌨ Tasten“, nur im Reiter Modell) schaltet das Fenster `#rc-cekeys` (`tastenHtml()`, Tastenkappen `.rc-kc`, drei Spalten: Wichtigste / Bearbeiten und Auswahl / Ansicht und Maus). Belegung wie `Bau.key()` in carbau.js; neue Taste dort → auch in `tastenHtml()` eintragen.
- `spielautos.js`: `pintus` (Noahs Export vom 11.12.2026, Lack = Flächen in `#3a70ee`, Preis 22000 = Platzhalter). Motorsound steckt in `def.snd` (die WAV aus dem Export wird nicht gebraucht).
- `strecken.js`: `hillclimb` → `strecken/Rennen_4_Hillclimb_Rodeo.txt` (10 MB, One-Way, 22 Checkpoints; Datei hieß bei Noah „Hillclimp“).
- `post.js` `LOOK_STD` = Noahs Look vom 11.12.2026 (alte Werte im Kommentar darüber). `KAMERA_STD` stimmt mit dem Export überein, unverändert.


## v0.22.3: Freie Navigation und FOV im Map-Editor

- `editor.js`: `flyStart()/flyUpdate()/flyEnd(ok)`. N schaltet `this.fly` ein (Pointer-Lock, WASD über `app.input`, Mausblick über `move()` mit `movementX/Y`). Linke Maus in `down()` ruft `flyEnd(true)`: Drehpunkt = Geländetreffer entlang der Blickrichtung (sonst 60 m voraus), `dist/yaw/pitch` so berechnet, dass die Kamera an derselben Stelle bleibt. Esc / N = `flyEnd(false)` stellt `keep` wieder her.
- FOV: `this.s.fov` (20–110, Standard 55), Regler `#rc-fov` (unten links), P/L gehalten in `update()`. Ersetzt die feste 55 in der Orbit-Kamera. Kamera-Vorschau (V) nutzt weiter das FOV der Kamera-Objekts.
- Statuszeile nutzt `edCam` (der Schlüssel `hCam` wird auch vom Haus-Editor belegt und überschrieb den Text).

## v0.22.4: Freie Navigation und FOV im Auto-Ersteller

- `carbau.js` (Klasse `Bau`): `flyStart()/flyUpdate()/flyEnd(ok)`, `fovSet()`. N in `key()`, linke Maus in `down()` bestätigt (Kamera bleibt exakt an ihrer Stelle, Drehpunkt = Blickachse in Tiefe der Fahrzeugmitte), Mausblick in `move()`, Rad = Tempo. FOV `this.fov` (20–110, Standard 40, gespeichert unter `ui.cefov`), P/L gehalten in `kamera()`.
- `careditor.js`: Regler `#rc-cefov` (Kasten `#rc-cefovb`, nur im Reiter Modell; Tabwechsel bricht die Navigation ab).
