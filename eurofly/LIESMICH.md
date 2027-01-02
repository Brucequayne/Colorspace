# Euro Flight Simulator – Aufbau

Seit 08.12.2026 (v0.1). Grundgerüst aus **Raycrr v0.21.2** (Engine, Gelände, Straßen, Vegetation, Map-Editor, Auto-Ersteller).
Lader `eurofly.js` im Hauptordner (`window.EuroFly`), Module unter `eurofly/src/` mit dem Präfix `ef/` in der gemeinsamen Import-Map,
Three.js aus `lib/three/`. CSS-Präfix `ef-`, Speicher `eurofly-*`, Debug `window.EFDBG`.

## Dateien

| Datei | Inhalt |
|---|---|
| `main.js` | Hülle: Start, Zustände (`menu`, `flight`, `planes`, `editor`), Schleife, ganze Gestaltung (CSS) |
| `menu.js` | Hauptmenü, aktuelles Flugzeug als Kulisse am Bahnanfang |
| `flugzeug.js` | Flugzeug-Werte (`PLANE_DEF`), Liste im Speicher (`eurofly-planes-v1`, IndexedDB), Kennwerte |
| `planemesh.js` | Flugzeug-Modell: Grundformen (Rumpf = Zylinder, Flügel = Quader, Triebwerk), Triebwerk-Fan als gedrehter Felgen-Modifier, Fahrwerksbeine, fertiges Flugzeug für three.js |
| `planebau.js` | Modellieren im Flugzeug-Ersteller (Kopie von Raycrrs `carbau.js`: Punkte/Kanten/Flächen, G/S/E, Loop Cut, Proportional Editing, Rückgängig) |
| `planeeditor.js` | Flugzeug-Ersteller: Liste, Reiter Modell und Specs (Kopie von Raycrrs `careditor.js`) |
| `jetsound.js` | Triebwerk-Synthesizer (seit v0.11): Schichten mit Tonhöhe Leerlauf → 100 %, Lautstärkekurve über den Schub, Filter, LFO; Umkehrschub, Fahrtwind, Cockpit-Dämpfung; Presets; WAV-Export |
| `jetsoundtab.js` | Reiter Sound im Flugzeug-Ersteller (nach Raycrrs `carsound.js`) |
| `flight.js` | Testflug: Flugmodell, Fahrwerk mit Federung, Hebel, PFD (künstlicher Horizont), Kameras |
| `world.js` | Welt; `testflaeche()` baut die Standardkarte (24 × 24 km, Landebahn 3 km × 45 m in Nord-Süd-Richtung) |
| `carmesh.js` | Mesh-Baukasten aus Raycrr (unverändert bis auf `export` von `geoAus`) |
| übrige | aus Raycrr übernommen (Gelände, Straßen, Kreuzungen, Vegetation, Objekte, Häuser, Map-Editor …) |

## Flugzeug-Modell (`def.mdl`)

`{ v: 1, body, wing, htail, vtail, eng, tf, tr, wf: [x, z], wr: [x, z], gy, engs: [[x, y, z], …] }`, Mesh-Format wie im Auto-Ersteller.
Koordinaten: Boden y = 0 (Fahrwerk ausgefahren, ungefedert), vorne +z, links +x.

- `body` (Rumpf), `wing` (Flügel), `htail` (Höhenleitwerk) und `vtail` (Seitenleitwerk, seit v0.11) speichern nur die linke Hälfte und werden gespiegelt. Das Seitenleitwerk ist ein halb so dicker Quader an der Mitte.
- Sound: `def.snd` (Format siehe Kopf von `jetsound.js`), fehlt er, gilt das Preset Turbofan.
- `eng` ist ein ganzes Triebwerk mit der Achse z. Es sitzt an jeder Stelle in `engs`, Stellen mit x > 5 cm werden rechts gespiegelt.
- Der Fan ist der Felgen-Modifier (`f.rim`) auf der runden Front-Fläche. `felgeTris` erwartet Flächen in der Ebene x = konst.,
  deshalb wird das Triebwerk dafür gedreht (`p' = [z, y, −x]`) und das Ergebnis zurückgedreht (`gedreht`, `triebwerkTris`).
- `tf` ist das Bugrad, `tr` das Hauptrad. `wf[0]` ist der halbe Abstand der Bug-Zwillingsräder (0 = ein Rad), `wr[0]` die halbe Spur.
- `gy` ist die Höhe, an der die Fahrwerksbeine am Rumpf/Flügel sitzen. Beim Einfahren fährt das ganze Bein nach oben und wird dann ausgeblendet.
- Der Schwerpunkt liegt in der Rumpfmitte (Höhe) und knapp vor dem Hauptfahrwerk (das Bugrad trägt ≈ 8 %).

## Flugmodell (keine Simulation, Werte von Noah)

- **Auftrieb:** `L = K·v²·c(α)`. K ist so gewählt, dass bei `vr`, α = 8° und voller Beladung L = Gewicht ist. `c = (α + 2°) / 10°`, über `stall` fällt c ab.
  Klappen ×(1 + flapLift), Luftbremsen ×(1 − brakeLift).
- **Widerstand:** `kD·v²` mit `kD = Gesamtschub / vmax²`, plus Klappen/Luftbremsen/Fahrwerk in %, plus induzierter Widerstand `L·c·0,06`.
- **Triebwerke:** Schub = Leerlauf + Hebel, Hochlaufzeit `spool`, Verbrauch zwischen `burnIdle` und `burn` (l/h je Triebwerk), Kerosin 0,8 kg/l.
- **Drehung:** Ruder geben Drehraten vor (`roll`/`pitch`/`yaw` in °/s), `resp` glättet. Die Wirkung wächst mit (v / 0,85·vr)².
  Lässt man den Knüppel los, hält die Steuerung Bahnwinkel und Querneigung (über 33° zurück auf 33°), dazu ein Schutz vor Strömungsabriss.
- **Fahrwerk:** je Bein Feder (`kMain`/`kNose` kN/m), Dämpfung (`cMain`/`cNose`, Ausfedern × `rebound`) und Federweg.
  Kräfte am Rad drehen den Rumpf (Trägheit aus Länge und Spannweite). Reifen haften quer, die Radbremsen arbeiten mit Anti-Skid,
  die Bugradlenkung geht von `steer` (langsam) zu `steerFast` (ab 60 km/h). Einfahren geht nur ohne Gewicht auf den Rädern.
- **Boden:** Rumpf, Flügelspitzen und Triebwerke schleifen bei leichtem Kontakt (z. B. Heck beim Abheben). Ein harter Aufschlag
  (über 3,5 m/s in den Boden) oder ein durchschlagendes Federbein (über 4,5 m/s) ist ein Absturz.

## Umkehrschub (seit v0.11)

Schubhebel `thr` −1…1 (unter 0 = Umkehrschub, Anzeige: unterste 20 % der Schiene). Leerlauf rastet ein (`idleHold`); unter 0 geht es nur nach
neuem Ansetzen an der Raste (`revOk`: X neu drücken, neu ziehen, neue Mausrad-Bewegung, LT neu drücken). Die Umkehr (`revDep` 0…1, Zeit `revTime`)
fährt erst aus, wenn alle Räder Boden haben (`alleRaeder`), danach bleibt sie draußen, bis der Hebel wieder auf Leerlauf steht.
Schub dann = −`revThrust` % × Schub, die Triebwerke laufen erst bei ganz ausgefahrener Umkehr hoch.

## Kamera (seit v0.11)

Der Blick (rechte Maus) bleibt stehen, Pos1 setzt ihn zurück. J: Verfolger dreht mit dem Flugzeug (`camRef` "flug") oder bleibt starr an den
Welt-Achsen ("welt", Blick 0 = Richtung +Z). Am Boden nickt die Verfolger-Kamera nicht mit, damit das Einfedern sichtbar ist.

## Steuerung im Testflug

W/S Nase runter/hoch · A/D rollen · Q/E Seitenruder bzw. Bugrad · Umschalt/X (oder Bild↑/↓) Schub · F/V Klappen · B Luftbremsen ·
G Fahrwerk · Leertaste Radbremsen · C Kamera (Verfolger/Cockpit) · J Kamera mitdrehen/starr · Pos1 Blick zurück · rechte Maus umschauen · Mausrad Abstand · M Sound · R Neustart · Esc Pause.
Die Hebel unten rechts lassen sich auch ziehen oder mit dem Mausrad bewegen. Controller: linker Stick, RT/LT Schub, A Bremsen, X/B Klappen,
Y Fahrwerk, RB Luftbremsen, LB Kamera.

## Später (Noahs Plan)

Hangar als begehbares Menü, Aufträge (Cargo/Passagiere A → B), Geld, Flugzeuge kaufen/upgraden, Hangar-Upgrades, Kerosin kaufen,
Wartung, Versicherung, Passagier-Bewertungen. Klappen, Luftbremsen und Ruder als animierte Teile am Modell: Die Hebelwerte
(`flaps`, `sb`) und Ruderausschläge (`pIn`, `rIn`, `yIn`) liegen im Testflug schon bereit.

## Seit v0.12

- **Auftrieb aus der Flügelfläche:** `fluegelFlaeche(m)` (planemesh.js) = Grundriss des Flügels von oben, beide Hälften. L = ½ · ρ · v² · Fläche · c(α) · `liftK` %.
  `vr` wird nicht mehr benutzt; die Kennwerte rechnen die Abhebegeschwindigkeit aus (Klappen 1, α 10°).
- **Atmosphäre** (`atmo`, flugzeug.js): ISA-Dichte, Schall-Geschwindigkeit. Schub × σ^0,8 · (1 − 0,25 · Mach), Verbrauch × σ^0,8 · (1 + 0,45 · Mach),
  Widerstand × σ und Wellenwiderstand ab Mach 0,78. `widerstandK`: vmax gilt bei vollem Schub in 11 km Höhe. Höhe = y über 0 der Map.
- **Reichweiten-Rechner** `reise(d, nEng, S, schub, höhe, tank)`: gleiche Formeln, Waagrechtflug, Masse sinkt mit dem Kerosin.
- **Einfahren:** `mdl.rf` (Bug) / `mdl.rm` (Haupt) = `{ rx, ry, rz, dx, dy, dz, hide }` (°/m), `beinLage` dreht am Anschlag, rechte Seite gespiegelt.
- **Ersteller:** Strg+Klick = Bereich (alle Elemente auf kürzesten Wegen A → B über Nachbarn), Taste K = auf der Oberfläche gleiten (nächster Punkt auf der Form vor dem Verschieben).
- **Aufsetzen:** `eurofly/sounds/reifen_aufsetzen.wav` (0,8 s aus Raycrrs `reifenbremsen.wav`), je Rad 0,2 s mit zufälligem Startpunkt.

## Seit v0.13

- **Glatt schattieren:** `glatt(G, grad)` (planemesh.js) mittelt Normalen über Kanten flacher als 35° (`GLATT_GRAD`), für Rumpf, Flügel, Leitwerke, Triebwerk.
- **Spinner:** Felgen-Parameter `sp` (carmesh.js `felgeTris`, Länge × Nabenradius, 0 = flach). Fans ohne `sp` bekommen `RIM_FAN.sp` (2,4). Autos (Raycrr) unberührt.
- **Gewicht:** `mass` = Leergewicht, `payload` = Zuladung (Testflug), `maxPayload`, `mtow`. `gewicht(d, liter)` in flugzeug.js. Flugzeuge bis v0.12 (ohne `payload`) bekommen Zuladung 0, weil ihr Leergewicht sie schon enthielt.

## Seit v0.14

- **Fahrtwind-Sound** aus (`jetsound.js`: Wind-Gain immer 0, Regler im Sound-Reiter entfernt).
- **Zuladung** = `pax` × `PAX_KG` (100 kg) + `cargo`; `seats` Sitzplätze. `zuladung(d)` in flugzeug.js. Aus v0.13 wird `payload` zu Fracht.
- **Gewichts-Übersicht** `gewichtui.js` (`gewichtHtml`), im Testflug Knopf unten links (`gwPanel`, laden nur im Stand), in den Specs. Höchstens `UEBER_MAX` = 115 % MTOW.
  `startStrecke(d, nEng, S, masse)` schätzt den Startlauf (Messung im Flugmodell: 64,6 t ≈ 1.010 m, 81,2 t ≈ 1.570 m, 92,1 t ≈ 2.030 m).
- **Antrieb:** `mdl.art` = "turbine" | "prop", `mdl.pr` = Propeller-Werte (`PROP_DEF`), `setzeAnzahl(m, n)` (Turbine 2/4, Propeller 1/2/4; 1 = Nase).
  Propeller prozedural (`propellerTris`), drehen im Flug (`P.props`, Scheibe ab hoher Drehzahl); Gondel = Triebwerks-Netz ohne Fan (`pr.gondel`).

## Gebäude-Pinsel (seit v0.15, `bauten.js`)

- Stile in `STILE` (bisher `europa` = „Häuser Europäisch“). Neuer Stil: Ordner `eurofly/assets/haeuser/<stil>/` mit den .glb-Dateien und ein Eintrag in `STILE` (id, Name, Ordner, Typen mit Datei). Typ-Kennung z. B. `eu4`.
- .glb wird ohne Zusatz-Bibliothek gelesen (Knoten-Drehung/-Maßstab angewendet), je Haus eine Geometrie mit Farben je Punkt aus `baseColorFactor` – nur Materialfarben, keine Texturen. Gezeichnet als `InstancedMesh` je Typ.
- Map-Feld `bauten: { v: 1, l: [[typ, x, z, drehung°, maßstab], …] }`. Höhe = tiefste Ecke des Grundrisses im Gelände (wird bei Geländeänderung nachgeführt).
- Kollision: Grundriss als gedrehtes Rechteck + Mindestabstand (Trennachsen-Test), Raster 50 m. Nicht auf Straßen (`roadDist`). `belegt(x, z, rand, y)` für Vegetation und Testflug (Absturz).
- Editor-Werkzeug `bau`: `bstil`, `bmode`, `br` Radius, `bdens` Versuche/s, `bgap`, `brot` (Drehung = brot + k·90°), `bsmin`/`bsmax` in %, `bw` Gewichte je Typ (0–100, Standard 50).

## Gelände (seit v0.15.1)

- Pinsel-Radius bis 2400 m, Stärke 0,05–10. Höhe begrenzt auf ±`HMAX` (3000 m, terrain.js).
- Export: Höhen als Int16; bis ±327 m in cm wie bisher, darüber mit `hq: 0.1` (dm). Fehlt `hq`, gilt 0,01.

## Sound und Kamera (seit v0.15.2)

- `flight.js` `abstand()`: Pegel k = Standard-Kamera-Abstand `camDist0` / echter Abstand (0,04…1,4), Tiefpass `lp` 20 kHz → min. 1,8 kHz. An `JetSound.set` als `pegel` und `lp`; Cockpit = 1.

## Editor-Werkzeuge (seit v0.15.3)

- `TOOLS` in editor.js: Gelände, Boden, Straße, Vegetation, Gebäude, Objekte, Umgebung, Datei (Tasten 1–8). Die alten Reiter „Häuser“ und „Rennen“ sind nur aus der Liste genommen; ihr Code und das Map-Feld `race` liegen noch im Quelltext, sind aber nicht erreichbar.

## v0.15.4: Sicht, Schatten, Fans, Räder

- Sichtweite `env.view` 4000–40000 m (Standard 16000); `camera.near` wächst mit `far` (0,3–1,2). Alte Karten mit `view` < 4000 werden beim Laden auf 16000 gesetzt.
- Schatten: `SCHATTEN_WEITE` in engine.js (low ×5, mid ×10, high ×20 auf `half`), Sonnenabstand `sunD` und Schatten-`far` wachsen mit.
- Fans: `triebwerkFans` (planemesh.js) trennt die Fan-Flächen vom Triebwerksnetz; `P.fans[{node, dir, a}]`, Drehung in flight.js (`fanW`, 1,5 + 13·n rad/s, gedeckelt gegen Bildtempo-Effekte).
- Räder: `reifenGruppen`/`reifenTeile` teilen ein Reifen-Netz in zusammenhängende Räder, jedes mit eigener Mitte (y, z) und Drehachse; `L.tyres[{m, R}]`. `b.R` = größte Tiefe unter der Achse. Editor-Knopf „Reifen duplizieren“ (`reifenDuplizieren` in planebau.js).
- Reifenquietschen: Sound beim Start geladen (`Flight.ladeReifen`), Bedingung `airT > 0.2` und 0,35 s Pause je Rad.

## v0.15.5: LOD-Vegetation (`veglod.js`)

- Dateien `eurofly/assets/vegetation/lod/<Name>_LOD.glb`; Zuordnung `LOD_DATEI` (Kiefer→pine, Tanne→fir, Laubbaum→oak, Birke→birch, Busch→bush, Stein→rock, Felsen→cliff). Neue LODs: Datei dorthin legen und in `LOD_DATEI` eintragen (Art `baum` oder `fels`).
- `anpassen()` skaliert das LOD auf die Maße des normalen Modells (Bäume: Höhe und Breite getrennt, Unterkante/Mitte; Fels: gleichmäßig auf mittlere Kantenlänge). Faktoren zur Kontrolle in `LOD_MASS`.
- vegetation.js: Typen mit `_l` (`lodOnly`) = immer LOD; `buildLod` baut Kacheln (400 m) mit Voll- und LOD-Mesh (gleiche Matrizen); Shader schaltet je Pflanze nach Kameraabstand (`uLodD`); `lodCull` blendet Kacheln aus. `setLod(low|mid|high)` = 0 / 1000 / 4000 m. Einstellung `objDetail` im Hauptmenü.
- Pinsel-Gruppen g7/g8 „(low detail)“. Typen ohne LOD (Gras, Boulder, Mittlerer Stein, Felsplatte …) bleiben immer normal.
- Fans: `triebwerkTris(m, "weg")` lässt die Fan-Fläche ganz weg (Fan = eigenes drehendes Teil).

## v0.16: Flughäfen, Piste / Rollweg / Parkspot

- **Straßentypen** (`road.js`, `TYPEN`): `strecke` (heißt im Spiel **Piste**, Name bleibt wegen gespeicherter Karten), `rollweg`, `parkspot` – alle mit `track: true` (Breite `road.tw` je Straße, 4–120 m) und `mark` für die Markierungen. Curbs sind entfernt (`kerbs()`, `kmode`, `kw` gibt es nicht mehr, alte Karten werden still gelesen).
  - Piste: weiße Randlinien, dicke gestrichelte Mittellinie (30/20 m, 90 m vor den Enden aus), Schwellenbalken 6–36 m hinter jedem Ende, rote LEDs (`LED`, `ledTick(t)` in `World.update`) an den Ecken beider Enden (nicht, wenn ein Ende in einer Kreuzung liegt).
  - Rollweg: gelbe Leitlinie + gelbe Randlinien. In Kreuzungen (`junction.js`) zeichnet jeder Rollweg-Arm eine gelbe Bézier-Kurve zu den anderen Armen (Rollweg, Parkspot, Piste).
  - Parkspot: Leitlinie endet 3 m vor einem freien Ende, dort Haltebalken (T) und Abschlusslinie.
- **`airport.js`**: Zonen `world.airports = [{ id, name, kind: intl|reg|field, poly: [[x, z], …] }]` (gespeichert im Szenencode als `airports`). `analyse(world)` läuft am Ende von `World.buildRoads` und schreibt `world.apInfo`: je Zone `rwys` (Pisten mit Mitte in der Zone, Enden mit Nummer aus Kurs/10, L/C/R bei Parallelbahnen) und `park` (Parkspots mit freiem Ende in der Zone, `nr` in der Reihenfolge von `world.roads`). Kompass wie im PFD: 0° = +z, 90° = +x. Nummern werden als Decals auf die Piste/den Parkspot gemalt (`apDecals`, `world.apGroup`).
- **`atc.js`** (im Flug, `Flight.atc`): Punkte im Himmel (DOM), Info-Fenster, „Landeerlaubnis“ (Piste/Ende mit kleinstem Abstand + Anflugseite), 10 s Bodenkontakt auf der Piste → nächster Parkplatz, Ankunft = Nase im Stand (< 0,7 m/s, 1,5 s) im Bereich 45 m vor bis 8 m hinter dem Ende. Taste H = `zeige()` (5 s). Browser-Event `ef-atc` mit `detail.type` = `clearance` | `landed` | `arrived`.
- **Editor**: Reiter 9 „FLUGHAFEN“ (`editor.js`, Methoden `ap…`): Zone zeichnen, wählen, Punkte ziehen, Name/Art, löschen. Rückgängig geht über `world.toJSON()` (enthält `airports`).

## v0.16.1: Detail-Gelände, Kreuzungen, Zone einebnen

- **Detail-Flächen** (`terrain.js`, `setPatches`/`pRecalc`/`pBuild`/`patchAt`): Rechteck um jede Flughafen-Zone (+150 m, `World.zonePatches`) wird aufs grobe Raster erweitert, Überlappungen zusammengelegt. Dort zeichnet ein k-mal feineres Netz (k = 8 ab 40-m-Zellen, sonst 4; max. ~700 000 Zellen je Fläche), das grobe Netz lässt diese Zellen leer (`skip`). Grundhöhe = grobe Fläche (`coarseAt`), Straßen-Einbettung im feinen Raster (`carve(x, z, b, zelle)`), Rand = grobe Kante (keine Spalten). `heightAt` liefert dort die feine Höhe. Nichts davon wird gespeichert. Neu aufbauen: `World.zonesChanged()` (Editor: Zone schließen/löschen/Punkt losgelassen).
- **Kreuzungen** (`junction.js`): Überschneiden sich zwei Kreuzungen auf einer Straße, die in mindestens einer davon endet (kurzes Verbindungsstück), werden sie nicht mehr verschmolzen, sondern bekommen einen Deckel (`node.cap`: Schnitt höchstens bis zur Mitte). Ecken an gedeckelten Armen: Bogen passt sich an, sonst spitz; liegt der Schnitt noch auf dem Nachbarn, Rand-Art `capped` (Schnittpunkt der Kanten, Linie dort ausgelassen, Nachbar-Arm wächst mit). `Road.covered` prüft auch Kreuzungsflächen (`World.onJunction`).
- **Zone einebnen** (`World.levelZone(a, H)`, `zoneHeight(a)`): grobe Grundhöhe in der Zone auf H (150 m weicher Rand), Punkte aller Flughafen-Straßentypen in der Zone (bis 40 m davor) auf H + 0,15.


## v0.16.2: Standardkarte und erstes Flugzeug
- **Standardkarte** = `eurofly/maps/Testflaeche_24_km.txt` (`STD_FILE` in `sceneio.js`, Kennung `STD_MAP` = `efs-test-2`). `loadStandard(world, stamp)` lädt die Datei, Rückfall bei Fehler ist die eingebaute `world.testflaeche()`. Neue Standardkarte von Noah: Datei ersetzen, `STD_MAP` hochzählen (dann ersetzt sie einmal die gespeicherte Szene jedes Besuchers).
- **Mitgelieferte Flugzeuge**: `standardflugzeuge.js` (`STD_PLANES`, je `{ id, def }`, `def` = JSON-Export aus dem Flugzeug-Ersteller). `loadPlanes()` hängt ein Flugzeug mit neuer `id` einmal an die Liste und wählt es (`C.std` merkt sich die gesehenen ids); gleichnamige eigene Flugzeuge bleiben unberührt. Neues Flugzeug: Eintrag mit neuer id ergänzen.
- Triebwerk-WAV aus dem Sound-Reiter ist nur ein Export, der Klang steckt in `def.snd` (`jetsound.js`).

## v0.17: Infrastruktur und Stadtfläche (kosmetisch)
- **`stadt.js`**: `world.stadt` (`Stadt`): `areas` = `[{ id, c (Farbton 0–2, `SHADES`), poly }]`, `sets` = Straßengruppen `{ id, kind: line|grid|vor, w, … }` (line: `pts`, `round`; grid/vor: `poly`, `cell`, `jit`, `seed`, `edge`, grid zusätzlich `ang`). Im Kartenexport als `stadt`. Gespeichert werden nur Einstellungen; die Linien (`genLines`) werden deterministisch daraus erzeugt (`rng`, `hrand`, Cache `set._L`).
- Raster: Linienscharen in gedrehten Koordinaten, jede Linie leicht verschoben/schief (Unregelmäßigkeit), gegen das Polygon beschnitten (`clipSeg`). Voronoi: eine zufällige Stelle je Rasterzelle (`hrand`), Zelle = Halbebenen-Beschnitt gegen die 5×5 Nachbarn, Kanten entdoppelt und ans Polygon beschnitten.
- Mesh: Straßen = Bänder in Stücken ≤ Geländezelle (8–30 m), links/rechts einzeln auf `heightAt`, runde Enden; Fläche = Ohrenschnitt + Halbieren der längsten Kante, bis alle Kanten ≤ Schritt (kein Riss, Obergrenze 160 000 Dreiecke). Je Fläche/Gruppe **ein** Mesh in `world.roadGroup`.
- **Zeichenreihenfolge statt Höhe**: Gelände `renderOrder` −3, Fläche −2, Straßen −1.9, alle drei mit `depthWrite: false`. So schreiben sie nie Tiefe, echte Straßen/Pisten/Objekte liegen immer obenauf, und Gelände vor der Fläche (Hügel) verdeckt sie weiter richtig. Höhe nur +0,3 m, damit die Geländedreiecke nicht durchstechen.
- `terrain.onRebuild` (am Ende von `Terrain.rebuild`) → `stadt.dirty()` (150 ms gebündelt) → alles neu auf das Gelände. `stadt.flush()` baut sofort.
- **`stadtui.js`** (an `Editor.prototype` gehängt): Reiter `infra` und `city` (`st…`-Methoden, `data-st`, Regler `st_*`), Zustand `stNew`/`stDraw`/`stDrag`, Auswahl `isel`/`csel`, Anzeige `stG`/`stPv`. Beim Ziehen/Regeln wird höchstens alle 70 ms neu gebaut (`stRb`).
- Keine Kollision, keine Verbindung zu `airport.js`/`atc.js`. Bäume und Büsche stehen weiter auf Stadtflächen (bewusst, nicht herausgerechnet).

## v0.17.5: Editor-Reichweite
- `groundHit` übergibt `Terrain.raycast` die Reichweite `max(3000, cam.dist * 4 + 2000)` (vorher fest 3000 m → Pinsel weg bei großem Abstand). `raycast`-Schritt wächst ab 200 m mit `s * 0,004`.
- Editor-Kamera: `far` ≥ `dist * 2,6 + 3000`, Nebel wächst mit; `dispose` ruft `world.setEnv()` (setzt Sichtweite/Nebel der Karte zurück).

## v0.17.6: Pinsel und Wasser
- Geländepinsel: `sculpt(..., s.ts * 10, …)` im Editor (Erosion unverändert). Vegetationspinsel: Regler 4–160, einmalige Verdopplung des gespeicherten `s.vr` (Marke `s.vr2`).
- **`wasser.js`** (`world.water`): Ebene `ShaderMaterial` (Fresnel zwischen Wasserfarbe und gespiegeltem Himmel `engine.skyZen`/`skyHor`, Sonnenglanz, Nebel), folgt der Kamera in `onBeforeRender`, `renderOrder` −2,5, Kind von `roadGroup` (im Flugzeug-Ersteller ausgeblendet). Einstellungen in `world.env`: `wOn`, `wY`, `wCol`, `wRef` (Standard `WATER_DEF`), `World.setEnv` ruft `water.set`. Keine Physik.
- **v0.17.7**: Wasser-Material mit `polygonOffset` (Faktor 1, Einheiten 3): beendet Z-Fighting mit Gelände bei fast gleicher Höhe (bei 6 km Abstand Bildunruhe 2 % → 0,06 %).
- **v0.17.8**: Flackern endgültig: Gelände-Material (`terrain.js`, `onBeforeCompile`, Uniform `terrain.waterU`, von `World.setEnv`/`setTerrain` gesetzt) verwirft Fragmente unter dem Wasserstand → kein Tiefenstreit mit der Wasserebene mehr (Wasser `polygonOffset` 2/8 nur noch Zugabe). Gras-Sichtweite: `Vegetation.setDist` rechnet ×2.

## v0.17.9: Saubere Kurven für Flughafen-Wege
- `road.js` `filletPath(S, R)` in `sample()` für `TY.track` (Piste, Rollweg, Parkspot), R = halbe Breite × 1,3 + 3 m: Stellen mit Mittellinien-Radius < R (`radii`) werden gruppiert; `filletOne` ersetzt sie durch einen Kreisbogen tangential an die beiden Schenkel (Schnittpunkt der Schenkel, Tangentenlänge R·tan(θ/2), begrenzt durch verfügbare Schenkellänge). Was übrig bleibt (Wenden > 172°, zu kurze Schenkel), wird örtlich geglättet (max. 400 Durchgänge, Enden fest). Offene Ecken am Nahtpunkt geschlossener Wege werden nicht ausgerundet. Bestehende Wege mit ausreichendem Radius bleiben bit-genau gleich.

## v0.18: Zustand und Verschleiß
- **`zustand.js`** (`Zustand`, je Flugzeugname gespeichert in `eurofly-zustand-v1`, `Flight.z`): `fed` Federung, `reif` Reifen, `brem` Bremsen, `tw[i]` Triebwerke (Namen aus `triebwerkNamen(engX)`: 1L/1R innen, 2L/2R außen, M mittig), je 0–100 %. Alle Zahlen als Konstanten oben: `SINK_TAB` (Sinkrate → Federschaden 1/5/15/30/50 %), `SINK_CRASH` 10 m/s, `reifenSchaden` (11 + 20·clamp((v/vrRef − 0,75)/0,55) + Sinkrate·1,5 ≤ 6 + Quer·1,5 ≤ 6), `BREMS_RATE` 1,85 %/s, `triebwerkRate` 0,01…0,03 %/s, ab `HEISS_P` 95 % N1 Timer `heiss[i]`, nach `HEISS_T` 30 s `TW_HEISS` 1 %/s (Timer kühlt bei < 95 % mit 1 s/s ab).
- **Landung** (`flight.js`): beim Aufsetzen nach > 0,8 s Luft merkt `schritt()` `this.td` (senkrechte Sinkrate, Bodentempo, Quergeschwindigkeit); 0,35 s später `tdAuswerten()` → `Zustand.landung()`, Toast „Aufgesetzt mit … · Federung −x % · Reifen −y %“. Das alte Absturz-Kriterium „Federweg durchgeschlagen mit > 4,5 m/s“ ist weg (der Anschlag bleibt als harte Feder); der Rumpf-/Flügel-Aufschlag (`hull`) crasht wie vorher.
- **Auswirkungen** (bei 100 % überall genau Faktor 1, Flugverhalten bit-identisch): `dampf()` (Dämpfer 0,45…1), `haftung()` (Reifen: μ 0,35…1), `bremse()` (Bremskraft 0…1 ab 40 %), `schub(i)` je Triebwerk (0 bei 0 %, 0,5…1 unter 30 %); ungleicher Schub erzeugt ein Giermoment über `engX[i]`.
- `tick(dt, N1, idle, läuft, bremst)` läuft pro Bild in `Flight.update` (Bremsen nur beim Rollen > 0,5 m/s mit Hauptfahrwerk am Boden). R nach Absturz = Wartung (alles 100 %).
- **`popup.js`**: `verschiebbar(panel, kopfSelektor, key)` (Pointer-Events, Position pro `key` bis zum Neuladen, `platzieren()` beim Öffnen). Genutzt für Gewicht, Zustand (`.ef-zspan`) und ATC (`.ef-atcpan`). Knopf „Zustand“ `.ef-zsbtn` über „Gewicht“.
- Neue Standardkarte `maps/Testflaeche_24_km.txt` (16 MB), Kennung `STD_MAP = "efs-test-3"` (gespeicherte Szenen mit alter Kennung werden einmal ersetzt). Editor `push()` begrenzt den Rückgängig-Speicher auf ≈ 80 Mio. Zeichen (mindestens 3 Schritte).

## v0.19: Gelände-Import, prozedurale Vegetation, Pinsel-Tempo
- **`terrainimport.js`** (Logik) + **`importui.js`** (Editor-Reiter „Datei“, an `Editor.prototype` gehängt, Zustand `editor.imp`): `pngLesen` entpackt 16-Bit-Graustufen-PNG selbst (`DecompressionStream("deflate")`, eigene Filter-Rücknahme), `meerFinden` = niedrigster Wert mit ≥ 1 % Flächenanteil (nicht der kleinste Wert), `vorbereiten` rechnet auf das Spielraster herunter (Mittel der Land-Pixel + Landanteil, Biome per Mehrheit; Biome-Wert = Graustufe 26 + 51 · Index), `rechnen` macht Meter (`peak / (max − meer)`), Wassertiefe (Fasenabstand, 3…100 m), Küstenrand je Kante (`edge[N,O,S,W]`, Rauschen `fbm`, auf −100 m), Bodenarten (`BIOM_LAYER = [0,2,1,6,8]`, Baumgrenze, Schneegrenze, Hang > 50° Fels, Ufer Sand). Anwenden = `world.blank(size, true)` + `h`/`paint` setzen + `env.wOn/wY = 0` + `rebuildAll` + `veg.proc.setOn(true)`.
- **`rasterFuer(size, fein)`**: `fein` (Import) oder Größe > 24 000 m → Zelle = `ceil(size / 512)`, also 24,576 km → 48 m, 512 × 512. Alte Maps (≤ 24 000 m) behalten ihr Raster. `MAP_MAX = 24576`. Neue Bodenart Nr. 8 `scrub` (Buschland), `SURF` in `world.js` ergänzt. `Terrain.upAt()` = schnelle Neigung (Normale.y).
- **`procveg.js`** (`veg.proc`): Kacheln um die Kamera: Bäume/Büsche/Felsbrocken 400 m (bis 1600 m weit, nur unter 4500 m Höhe), Kleinkram 64 m (Grassichtweite, max. 500 m, im Editor 220 m, nur unter 700 m Höhe). Erzeugung pro Kachel mit festem Zufall (`rng` aus Kachelnummer), höchstens 7 ms je Bild. Regeln je Bodenart in `RULE`/`MIX` (oben in der Datei). Bäume nur als LOD-Modelle (`*_l`). Nicht gespeichert; in der Map steht nur `veg.proc = { on, d, no[] }` (`no` = gesperrte 32-m-Felder vom Radierer). Ausgeschlossen: Straßen (`roadDist`), Häuser, Bauten, Flughafen-Umrisse (+30 m). Hand-Vorrang: `veg.hand` zählt Handpflanzen je 64-m-Feld (groß/klein), über 3 → dort keine prozedurale Pflanze. Keine Kollision (`veg.near` kennt sie nicht).
- **Pinsel-Tempo** (`vegetation.js`): `dirty[t]` ist `true` (ganzer Typ) oder ein `Set` Kachelschlüssel; `mark`, `markBox`, `build(t, only)`, `buildLod/buildTiles(t, only, keep)` bauen nur betroffene Kacheln (Typen ohne Kachelgröße, z. B. Felsbrocken ohne LOD, bleiben komplett). Suchgitter mit Zahlenschlüsseln (`key`), `delGrid` statt `rebuildGrid` beim Radieren. `heightsChanged(x0,z0,x1,z1)` nach Geländestrichen (Editor merkt `tbox`). Messung 24-km-Testfläche: Malen 109 → 3 ms, Radieren 127 → 10 ms je Bild.
- Neue Module stehen in der Modulliste von `eurofly.js` (sonst „Failed to resolve module specifier“).

## v0.20: Welt aus Kacheln
- **`welt.js`** (`Welt`, `world.terrain` im Kachel-Modus): 5 × 5 `Terrain`-Kacheln (`KACHEL` 24 576 m), Mittelpunkt `(ox, oz) = ((i − 2) · S, (j − 2) · S)`, `cells[j · 5 + i]`, leer = Meer (`SEE` −100 m, `layerAt` 5, kein Netz). Gleiche Schnittstelle wie `Terrain` (`heightAt`, `normalAt`, `layerAt`, `upAt`, `inside`, `raycast`, `sculpt`, `erode`, `paintAt`, `recalc`, `rebuild`, `setPatches`, `waterU`, `carve`, `tilesFor`, `boxToWorld`). Pinsel treffen die Kachel unter dem Mittelpunkt (`last` merkt sie für `recalc/rebuild(box)` und `boxToWorld`).
- **`Terrain`**: neue Parameter `ox, oz, lazy`; Abfragen nehmen Weltkoordinaten (rechnen mit `x − ox`), Netze lokal, `group.position = (ox, 0, oz)`. `makeMeshes(stride)`, `dropMeshes()`, `setStride(k)`, `pump(ms)` (Warteschlange `queue` aus Chunks), `buildChunk` kennt `stride` (Chunk-Seite `CH / stride` Vierecke). Einzel-Modus (alte Maps) unverändert: `lazy = false`, stride 1, sofort gebaut.
- **Streaming** `Welt.update(fx, fz, view, all, ms)` (jedes Bild aus `World.update`; Fokus = `world.focus` (Editor-Kamera-Ziel) oder Kamera): Abstand `d` zur Kachel → stride 1 (`d = 0`), 4 (< 14 km), 8; Netz nur bei `d < view + 3 km` (Editor: alle), Abbau ab `view + 5 km`; Hysterese 500 m. Bauzeit höchstens `ms` je Bild, nächste Kachel zuerst.
- **`World`**: `tiled`, `toTiled()`, `toSingle()`; JSON `welt = { S, n, tiles: [{ i, j, t: terrainJSON }] }` statt `terrain`; `levelZone` rechnet je Kachel; `blank/setTerrain` kehren zum Einzel-Gelände zurück.
- **Nähte** `Welt.naht(A, B)`/`naehte(T)`: Randpunkte auf das Mittel, 3 Zellen nach innen mit Faktor 1 − w/4. Nur bei gleicher Auflösung. Importdialog: Ziel-Kachel 5 × 5 (`impSlots`, `impApply`, `impClear`).
- Grenzen: Flughäfen und Detailflächen über Kachelgrenzen werden geteilt; Netze unterschiedlicher Gröbe haben an Landkanten kleine Spalten (keine Randvernähung); Pflanzen von Hand (`veg.inst`) bleiben eine globale Liste.

## v0.21: Flügelbiegung (Wingflex)
- **`wingflex.js`** (neu, steht in der Modulliste von `eurofly.js`): Biegepunkte `m.flex = { h: [{ x, deg, st }] }` im Flugzeugmodell (`x` = Abstand von der Mitte in m, `deg` = größte Biegung bei Auslegungslast, `st` = Material-Stärke %). Ohne `m.flex` gibt es kein `Flex`-Objekt und keinen Shader (alte Flugzeuge unverändert).
- **Last** je Biegepunkt (`Flex.last_r`): Moment aus elliptischem Auftrieb (`nA · W/2 · mL`) minus Gewichtsmoment von Flügel (5 % Leergewicht je Hälfte), Triebwerken (Schub/9,81/5,5) und Kerosin im Flügel (60 %), geteilt durch das Moment bei 2,5 g und MTOW. Biegewinkel = `deg · nachgiebig(st) · Verhältnis`, `nachgiebig = 2^((50 − st)/25)` (50 % = 1, je 25 % weniger Stärke doppelt so weich), begrenzt auf ±45°.
- **Dynamik** (`Flex.step`): je Biegepunkt Feder-Dämpfer (Eigenfrequenz 0,9…3,1 Hz nach Stärke, Dämpfungsgrad 0,2…0,3). `Flight.schritt` merkt `nA` (Auftrieb / Gewicht); `Flight.update` ruft `P.flex.step(dt, nA, nI, masse, kerosin)` auf, `nI` (Massen-Lastvielfaches) geht mit dem Anteil der Räder am Boden von `nA` (Luft) auf 1 (Boden): am Boden hängt der Flügel durch, beim Aufsetzen schwingt er nach.
- **Darstellung**: Tabelle mit 33 Höhenwerten (`FLEX_N = 32`) aus der weich geblendeten Steigung (Breite je Punkt = halber Abstand zum Nachbarn, 0,4…3 m), Uniform `uDef`/`uB2`; Vertex-Shader per `onBeforeCompile` (Höhe + Normale gedreht, links/rechts gespiegelt), eigene Material-Kopien je Flugzeug und `customDepthMaterial` für den Schatten. Triebwerke und Propeller hängen über `Flex.anhaengen` am Flügel, Fahrwerk bleibt starr.
- **Editor** (`planebau.js`, Reiter Flügel): Knöpfe „Biegepunkt an Auswahl“ (Mittelwert der gewählten Punkte), „Alle Loop Cuts übernehmen“ (`loopStellen`: Punktreihen im Abstand unter 4 % der Halbspannweite, mind. 0,5 m, gelten als ein Schnitt), „Werte automatisch verteilen“ (`flexAuto`); Regler Abstand, größte Biegung, Material-Stärke; Vorschau Aus/Boden/1 g/2,5 g/−1 g (`flexVor`); Biegepunkte als Rahmen im Käfig. Wertänderungen bauen kein neues Netz (`flexNeu`).
- Nur Optik, nur Hauptflügel, nur Auf und Ab (keine Verdrehung). Höhenleitwerk und Seitenleitwerk sind nicht dabei.

## v0.22: Klappen und Luftbremsen als Teile am Flügel
- **`klappen.js`** (neu, in der Modulliste von `eurofly.js`): Teile in `m.parts = [{ n, t: "flap" | "brake", p, f, ax: { zi, zo, yi, yo }, a: [Winkel] }]`. Netz wie der Flügel (nur links, rechts gespiegelt). Achse von innen (kleinstes x des Teils) nach außen (größtes x), `zi/zo` = vor/zurück, `yi/yo` = Höhe. Stufen: Klappe `STUFEN.flap = [0, .25, .5, .75, 1]` (wie `FLAP_POS`, Winkel 0/1/2/3/F), Luftbremse `[0, .5, 1]` (RET/½/FULL, wie der Hebel). `winkel(pt, s)` verbindet die Stufen linear. Positiv: Klappe Hinterkante nach unten, Luftbremse nach oben.
- **Darstellung**: Klasse `TeilAnim` (Uniforms `uAxP`, `uAxD`, `uAng` je Teil, eigene Material-Kopien, `customDepthMaterial`), Drehung im Vertex-Shader (Rodrigues um die Achse, rechte Seite gespiegelt), Normalen mitgedreht; mit Flügelbiegung (v0.21) wird die Höhenverschiebung aus `fx.uni` addiert. `Flight.update` ruft `q.setze(this.flaps | this.sb)` für `P.teile` auf (gleiche Zeitkonstanten wie die Auftriebs-Rechnung, Aerodynamik unverändert).
- **`planemesh.js`**: `neuesTeil(m, typ, nr)` (Kasten an der Hinterkante bzw. auf der Oberseite, folgt der Pfeilung), `normModell`/`rundeModell` kennen `parts`, `flugzeugAusModell` baut `c.parts` und liefert `teile`.
- **Editor** (`planebau.js`): Ziel `"pt<i>"` (`istTeil`, `teil`, `zielMesh`), Abschnitt „Klappen und Luftbremsen“ mit Teile-Liste, „+ Klappe“, „+ Airbrake“, Vorschau-Hebel `pv.f`/`pv.b`; Teil-Einstellungen: Typ wechseln, Teil löschen, vier Achsen-Regler `pt.zi/zo/yi/yo`, Winkel je Stufe `pt.a<i>`, „Achse automatisch“. Achse im Käfig als magenta Linie mit Endkreuzen und Bogenpfeil (positive Richtung). Wertänderungen bauen kein neues Netz.
- Nur Optik: `flapLift`, `flapDrag`, `brakeLift` und `brakeDrag` aus den Specs bleiben die Quelle der Wirkung.

## v0.22.1: Achse festlegen, mitwandernde Achse, Verschiebung je Stufe
- **Achsen-Ansicht** (`Bau.achsMod`, `achsNur`): Neues Teil (`ptnew_*`) oder „Achse bearbeiten“ (`ptedit`) setzt `achsMod`; `rebuild()` baut dann nur das gewählte Teil (kein Flugzeug, keine Flügelbiegung). Die vier Achsen-Regler stehen oben im Panel, „Achse bestätigen“ (`ptfest`) ruft `achseBestaetigen()`. Auch Ziel-Wechsel bestätigt automatisch (`setZiel`).
- **Mitwandernde Achse** (`klappen.js`): `achseFest(pt)` speichert `pt.ar` (Achse als Anteile des Teil-Kastens `teilBox`); `achseAbs(pt)` rechnet mit dem aktuellen Kasten zurück, `achse()` nutzt `ar`, sonst `ax`. Verschieben oder Skalieren des Teils verschiebt die Achse mit. Teile aus v0.22 haben kein `ar` und behalten `ax`, bis sie bestätigt werden.
- **Verschiebung** `pt.s[i]` (m, + nach hinten, entlang −z) je Stufe, wie `pt.a`; `schub(pt, s)` verbindet die Stufen linear. Shader: nach der Drehung `+ vec3(0, 0, -1) · uSl` (Uniform `uSl`, `TeilAnim.uni.sl`). Standard 0 m. `teilPruefen` ergänzt `s`.

## v0.22.2: Vorschau-Hebel mit festen Stufen
- `Bau.teileHtml`: statt der Regler `pv.f`/`pv.b` je ein Knopf pro Stufe (`data-cba="pvf_<i>"` / `pvb_<i>`, Beschriftung aus `STUFEN_TXT`), setzt `vorF`/`vorB` auf `STUFEN[typ][i]` (Hebelstellung wie im Flug) und ruft `teileVorschau()`. Der Regler-Pfad `pv.*` in `input()` bleibt, wird aber nicht mehr angezeigt.

## v0.23: Fehlende Geländeflächen, Hangneigung, Walddichte, Vegetationsdichte
- **Fehlende Flächen nach Import** (`terrain.js`): Chunks wurden angelegt und gezeichnet, bevor `buildChunk` sie gefüllt hatte; beim Stride-Wechsel bekamen sie neue Attribute an derselben `BufferGeometry`. Auf manchen Treibern blieben dabei veraltete Puffer am Zeichnen (ganze Blöcke fehlten, abhängig von Nebel/Schatten-Programm). Jetzt: Chunk-Mesh startet `visible = false`, `buildChunk` legt bei neuer Größe immer eine neue `BufferGeometry` an (alte `dispose()`), danach `visible = true`. Der Wasser-Test im Gelände-Shader steht am Ende (`dithering_fragment`) und rechnet die Welthöhe aus `vViewPosition` (`cameraPosition.y − (transpose(mat3(viewMatrix)) · vViewPosition).y`), kein eigenes `varying` mehr.
- **Editor-Kamera** (`editor.js`): Nahebene `near = clamp(min(dist, Höhe über Grund) · 0,08, 0,3, 4000)` für bessere Tiefengenauigkeit beim weiten Herauszoomen.
- **Hangneigung** (`procveg.js`): `STEIL = 0.82` (≈ 35°); Kleinkram, Bäume, Büsche und Felsbrocken brauchen `upAt ≥ STEIL`. Hand-Instanzen (`veg.inst`) unberührt.
- **Walddichte** `proc.wd` (0,1–3, `setWD`, JSON `veg.proc.wd`): Faktor auf `p` bei Regel `wald` (Bodenart 2). `p > 1` → `nT = ⌊p⌋ (+1 mit Rest-Wahrscheinlichkeit)` Bäume je Rasterpunkt, weitere mit Versatz ±sp/2, jeder einzeln geprüft (Wasser, Neigung, Straße, Gebäude, Grundstück, Flughafen). Editor-Regler `vprocw` (change).
- **Vegetationsdichte** (Einstellung `settings.vegDens` low/mid/high, `VEG_Q = { high: 1, mid: 0.6, low: 0.3 }`): `veg.setQ(q)`; Hand-Instanzen per `keepI` (fester Hash aus x/z, gleiche Pflanzen bleiben), prozedural `d · q`. Wirkt auch im Editor.
- **Datei → Aus dem Spiel laden** zeigt nur `eurofly/maps/` + `STD_FILE` (Testfläche). Import `STRECKEN` aus `editor.js` und `strecken.js` aus der Modulliste entfernt (Datei bleibt im Repo, wird nicht mehr geladen).

## v0.23.1: Kamera zur Kachel, Gras-Sichtweite
- **`importui.js`**: Knopf `data-imp="jump"` unter dem Kachel-Raster → `impJump()`: `cam.x/z = (i − 2) · KACHEL, (j − 2) · KACHEL`, `dist = 26 000`, `pitch ≥ 1,05`.
- **`vegetation.js`**: `grassK` (2 bei `setQ(q ≥ 0,6)`, also Hoch/Mittel, sonst 1); `setDist(d)` merkt `distBase` und setzt `dist = d · 2 · grassK`. `procveg.js`: Radius Kleinkram bis 900 m (vorher 500 m).

## v0.24: Hauptkarte als Standard, neues TESTFLUGZEUG
- **Standardkarte** `sceneio.js`: `STD_MAP = "efs-main-1"`, `STD_FILE = "MainMap.txt"` (`eurofly/maps/MainMap.txt` = Noahs `EuroFly_Map_MAINMAP_011.txt`, `std` im Kopf auf `efs-main-1` gesetzt, sonst unverändert). Gespeicherte Szenen mit `efs-test-3` werden beim nächsten Start einmal ersetzt. `Testflaeche_24_km.txt` wird nicht mehr benutzt (im Repo löschen). Texte: `fStd` „Hauptkarte laden“, `fScStd`, `fGameH`, Menü-Fußzeile, Ladehinweis.
- **Standardflugzeug** `standardflugzeuge.js`: einziger Eintrag `ef-std-2` (TESTFLUGZEUG, Export aus dem Flugzeug-Ersteller inkl. `snd`) mit `ersetzt: ["Neues Flugzeug 3 2", "TESTFLUGZEUG"]`. `loadPlanes`: neue id mit `ersetzt` → gleichnamige und ersetzte Einträge raus, neues Flugzeug hinten dran und gewählt. Leere Liste und „Auf Testflugzeug zurücksetzen“ (`planeeditor.js`) nehmen `STD_PLANES[0].def` statt `PLANE_DEF`. Die WAV wird nicht gebraucht (Sound läuft live aus `snd`).
- **Detail-Flächen in der Kachel-Welt** (`terrain.js` `makeMeshes`): `rebuild()` baut nichts, solange eine Kachel kein Netz hat, deshalb wurden die Flughafen-Detailflächen (`pBuild`) in der Kachel-Welt nie gebaut (Löcher neben den Pisten, grober Boden dort ausgelassen). `makeMeshes` ruft jetzt für jede Detail-Kachel `pBuild` auf.

## v0.24.1: Klappen duplizieren, Fernbäume ×16, Flughafen-Schrift
- **`planebau.js`**: Knopf `ptdup` im Teile-Panel: `JSON.parse(JSON.stringify(teil))` (Netz `p`/`f`, Achse `ax`/`ar`, Winkel `a`, Verschiebungen `s`, Typ `t`), Name „… Kopie“ (bei Doppelung „Kopie 2“, …), Kopie wird `ziel` und liegt deckungsgleich auf dem Original.
- **`procveg.js`**: dritte Kachelart `kind 2` (Fernring): `CS_F = 1024`, Raster `SP_F = 36 m`, `p ·= 4` (¼ der Dichte), Bäume ×1,5, keine Felsbrocken. Radius `Rf = min(Rb · 16, env.view)` (Rb = 1600 m, also höchstens 25,6 km). `fernSicht()` blendet Fernkacheln aus, die ganz im Nahbereich liegen.
- **`airport.js`** `textSprite`: Textur 1024×512, Schrift 300 px, Kontur 46 px, Mipmaps; Skalierung in `atc.js` (0,2 · Entfernung) und `editor.js` (0,18 · Entfernung) um ca. 1,8× größer.

## v0.25: Gebäude-Stil „Büros“
- **`bauten.js`**: neuer Stil `buero` in `STILE` (`teile: true`, Ordner `eurofly/assets/haeuser/buero/`, Dateien `Buero_01.glb` … `Buero_20.glb`, Typ-IDs `bu1` … `bu20`; Noahs Dateien `Büro_xx.glb`, ohne Umlaut umbenannt). Jeder Typ trägt `T.teile`.
- **`glbTeile(buf)`** (neu, neben `glbLesen`; beide nutzen `glbDaten`): ein Teil je Material mit Position, Normale, UV, Farbe = Vertexfarbe (COLOR_0) × Materialfarbe, Rauigkeit/Metall, `glas` (Name enthält „Glas“), `zwei` (doubleSided) und dem eingebetteten Bild. Die Büro-Modelle haben ihre Farben in COLOR_0 (Materialfarbe weiß), 6–7 Materialien je Modell (Fassade, Fassade Beton/Sandstein mit Textur, Glas, Rahmen und Details, Dach, Metall, teils Solarmodule).
- **Texturen/Materialien geteilt**: `texFuer` (Bild → `THREE.Texture`, Schlüssel aus Länge + Stichproben der Bytes, `createImageBitmap`, `flipY = false`, sRGB, Mipmaps, Anisotropie 4) und `matFuer` (Schlüssel aus Bild, Rauigkeit, Metall, Glas, doppelseitig). Ohne Umgebungsbild werden Werte angepasst: Glas Rauigkeit ≥ 0,28 und nicht metallisch, sonst Rauigkeit ≥ 0,45 und Metall ≤ 0,15 (sonst wirken die Flächen fast schwarz).
- **Zeichnen**: `GEO[id].teile = [{ geo, mat }]` (Europa: ein Teil mit dem alten `MAT`); `Bauten.neu()` macht je Teil ein `InstancedMesh`, `meshes[id]` ist jetzt eine Liste. Maße (`hx`, `hz`, `h`) aus der Gesamt-Box, Kollision und Höhe wie bisher.
- **Editor**: Mischungsliste zeigt `Breite × Tiefe × Höhe`.
- Größe: 20 Dateien, zusammen etwa 27 MB (die zwei Türme 4,1 und 4,9 MB). Sie laden erst, wenn der Büro-Stil im Pinsel-Panel geöffnet wird oder ein Büro in der Karte steht.

## v0.25.1: Objekte neu (Hangar, Logistik), Hologramm, LOD
- **`objekte.js`**: alle bisherigen Assets bekommen `alt: true` (bleiben im Code, damit alte Maps laden, aber nicht mehr im Editor). Neuer Katalog am Dateiende (`KAT`, Daten `KATDATA`): `hangar1…3`, `logistik1…2`, Modelle in `eurofly/assets/objekte/<Name>.glb`. Je Objekt `kat: true`, `noAuto: true`, `box = [x min, x max, Höhe, z min, z max]` (m, Boden y = 0, vorne +z), `farbe` (häufigste Farbe), `rad`, `dim`, `laden()` (lädt die .glb erst bei Bedarf, `glbFertig` aus `bauten.js`), `hit`, `build()` (Gruppe mit Fern-Quader, `userData.kat = { A, cube, detail, st }`). `box` und `farbe` sind aus der .glb berechnet (Hüllquader, flächengewichtete häufigste Farbe aus Vertexfarbe × mittlere Texturfarbe); bei neuen Objekten neu berechnen.
- **LOD** `Objekte.lod(cam)` (jedes Bild aus `World.update`): `LOD_NAH = 6000` m, `LOD_AUS = 16000` m, 2 % Hysterese. Stufe 0 = Modell (`detailDran` hängt es an, sobald geladen; bis dahin Quader), 1 = Quader, 2 = `root.visible = false`. Modell-Geometrie und Materialien sind zwischen allen Kopien geteilt (`remove` gibt sie nicht frei).
- **Hologramm** `hologramm(A)` + `Editor.objVisual()`: Material `HOLO` (Fresnel, laufende Linien, additiv) auf dem Modell (bis geladen: Quader) und Grundriss-Linie; folgt dem Mauszeiger (`groundHit`), versteckt über Objekten und über dem Panel (`ptrCanvas`). Stehhöhe `objHoehe` = tiefster `groundY` unter Mitte und Ecken des Grundrisses − 5 cm (gilt auch beim Setzen und Ziehen).
- **Q/E**: im Objekte-Werkzeug mit Katalog-Auswahl dreht `update()` `s.oa` (70 °/s, Umschalt 12 °/s) statt der Kamera (Kamera weiter mit rechter Maustaste). Regler `oa` 0–359° (`oaUI`), R und Umschalt+R unverändert.
- **Auswahl** `Objekte.glow(o, an)`: Material `GLOW` (Fresnel, orange, additiv, leicht pulsierend) über Modell und Fern-Quader; `objVisual` setzt/entfernt es passend zu `osel` (nur im Objekte-Werkzeug).
- **Kollision/Pflanzen**: `Objekte.belegt(x, z, rand, y)` (gedrehter Grundriss, Höhe); `flight.js` (Rumpf-Punkte → Absturz), `procveg.js`, `vegetation.js`. `Editor.vegNeu()` löscht Handpflanzen im Grundriss und setzt die prozedurale Vegetation zurück (beim Setzen, Ziehen-Ende, Drehen mit R).
- Standard-Auswahl `s.ok = "hangar1"`, alte Werte aus gespeicherten Einstellungen werden ersetzt.

## v0.25.2: LOD für Büro-Gebäude
- **`bauten.js`**: `LOD_NAH = 6000`, `LOD_AUS = 16000` (jetzt hier, `objekte.js` importiert sie). Tabelle `BUERO_LOD` (je Büro `b` = [x min, x max, Höhe, z min, z max], `f` = häufigste Farbe; berechnet aus den .glb: Hüllquader und flächengewichtete häufigste Farbe aus Vertexfarbe × mittlere Texturfarbe, bei neuen Büros neu berechnen). Für Stile mit `teile: true` legt der Code beim Start `GEO[id]` als Platzhalter an (`teile: null`, Maße `hx, hz, cx, cz, h`): Pinsel, Kollision und Platz-Prüfung brauchen das Modell nicht mehr. `typLaden` ersetzt den Platzhalter durch das echte Modell.
- **`Bauten.neu()`** rechnet je Eintrag einmal die Modell-Matrix (`lodD[id].m`) und die Quader-Matrix (`cm` = Modell-Matrix × Verschiebung zur Hüllmitte × Maße × Maßstab des Gebäudes), danach `lodAn(id, true)`. **`lodAn(id)`** (alle 250 ms aus `update()`): Stufe je Gebäude (0 Modell, 1 Quader, 2 nichts, 2 % Hysterese) nach 3D-Abstand zur Kamera; verteilt die Matrizen auf die Modell-Teile (`meshes[id]`) und einen `InstancedMesh` mit Einheitswürfel (`cubes[id]`, Lambert, Farbe je Typ). Ein Büro in Stufe 0, dessen Modell noch nicht da ist, erscheint als Quader und löst `typLaden` aus.
- Europa-Häuser: ohne LOD, wie vorher (ein `InstancedMesh` je Teil).


## v0.25.3: Wiesen-Zwischenstufe
- **`procveg.js`**: neue Zellart `kind 3` (`CS_M = 128`, `SP_M = 1.4·√2`): Ring von `Rs` bis `2·Rs` (`R.m`). Das √2-weitere Raster mit gleicher Wahrscheinlichkeit ergibt genau 50 % Dichte. Zellen komplett innerhalb 0,8·`Rs` werden übersprungen bzw. in `fernSicht` ausgeblendet. Nur kleine Typen (Gras, Blumen, Kiesel, Steine), keine Schatten.
- **`vegetation.js`**: Uniforms `distN`/`distM`; Material-Variante `"ring"` blendet im Vertex-Shader bei 80–100 % von `distN` ein und bei 80–100 % von `distM` aus. `ringGeo(t)`: nur die erste Hälfte der Halme (Blumen bleiben voll).
- Ring gilt wie Nahgras nur unter 700 m Höhe; `Rs` ist auf 900 m begrenzt, der Ring reicht also höchstens bis 1800 m.

## v0.25.4: Büro-LOD weiter
- **`bauten.js`**: neue Konstanten `BUERO_NAH = 10000`, `BUERO_AUS = 24000` nur für die Büros; `LOD_NAH`/`LOD_AUS` (6000/16000) gelten weiter für Objekte. Gezeichnet wird trotzdem nur, was in die Kamera-Sichtweite (`env.view × 1,3`) passt.

## v0.25.5: Gewicht ohne Limit, Lautstärke, Autopilot, neues Flugzeugmodell, Map 0.15
- **`flight.js` `gwSetzen`**: weder Höchstzuladung noch `UEBER_MAX` (115 %) kappen mehr; Fracht-Regler bis `max(maxPayload, 1,5·MTOW − Leergewicht)`. `UEBER_MAX` gilt nur noch im Flugzeug-Ersteller.
- **Lautstärke**: `jetsound.js` `masterOut(c)` / `setVolume(v)` (ein GainNode vor `destination`, nur für den echten AudioContext); Triebwerk und Reifen laufen darüber. Einstellung `efVol` (0–1). UI `.ef-vol` unten rechts (Hebel dafür 44 px höher).
- **Autopilot**: Knopf `.ef-apbtn` (unten links, dritter), Fenster `.ef-appan` (verschiebbar, Schlüssel `ap`), Taste Z (`apSchalten`). Zustand `this.ap = { on, spd, hdg, alt, set }`. `apRegeln(dt, ctl)` in `steuer()`: Kurs → Soll-Querneigung (max. 25°, positive Querneigung = Linkskurve, daher Vorzeichen −1) → `ctl.roll`; Höhe → Soll-Bahnwinkel (max. ±7°, bei IAS < 0,9·Vr kein Steigen) → `ctl.pitch`; IAS → Schubhebel. Wirkt nur in der Luft (`air`, `airT > 1`), Steuertasten/Schub schalten ihn ab.
- **`standardflugzeuge.js`**: neue id `ef-std-3` (nur `mdl` neu, Sound `snd` unverändert), ersetzt „TESTFLUGZEUG“ in der Liste.
- **`maps/MainMap.txt`** = MAINMAP 0.15.
- **`veglod.js`**: `nadelGruen()` für die LODs von Tanne und Kiefer: Sättigung × `NADEL_SAT` (0,5), Helligkeit × `NADEL_HELL` (0,8).

## v0.25.6: Contrails, Wasser (Spiegelung, Schaum, Wellen)
- **`contrail.js`** (neu, in `eurofly.js` in der Modulliste): `Contrails` = Ring-Puffer (7000) aus Billboard-Quads (`InstancedBufferGeometry`, alles im Shader). `ctStaerke(h)` linear von `CT_AB` = 1000 m (0) bis `CT_VOLL` = 11000 m (1) über Meeresspiegel (`p.y`). Stärke steuert Dichte (Abstand 14 → 6 m), Lebensdauer (14 → 64 s), Größe und Alpha. `flight.js`: `ctLoc` (Auslass je Triebwerk: `alleTriebwerke` − `cg`, 2,2·`engR` nach hinten; Propeller-Flugzeuge leer), Update nach dem Positionsabgleich, `clear()` bei `reset()`.
- **`wasser.js`** neu geschrieben: `WATER_DEF` (alle Felder, `WATER_KEYS` für den Export).
  - Spiegelung: `bake(x, z)` rendert per `CubeCamera` (Auflösung `wBakeRes`) Himmel und Landschaft von (x, Wasserhöhe+3, z) mit Wasser und Sonnenscheibe ausgeblendet; der Shader liest `textureCube(uEnv, R)`. Auto-Backen 3,5 s nach dem ersten Sichtbarwerden (an `wBX/wBZ` oder der Kamera), neu per `requestBake` (Editor-Knopf, Auflösungswechsel).
  - Küstenschaum: Uferkarte `uShore` (1024², 6144 m Fenster um die Kamera, Half-Float, Wert = Gelände − Wasserhöhe, −16…48 m), gefüllt in `tick()` zeilenweise (96 Zeilen/Bild); neu bei Kamera > 1500 m aus der Mitte oder `dirty()` (Gelände geändert, `world.js`: `onRebuild`). Im Shader: Abstand zum Ufer = Tiefe / Neigung; Schaumlinien (`fract`), Körnung (fbm), Kante, Flachwasser-Aufhellung.
  - Fake-Wellen: 5 Sinus-Wellen + 2 Rausch-Ebenen + feines Kräuseln → Normale `N`; verzerrt Spiegel-Lookup, Sonnenglanz und Helligkeit.
  - Hinweis: `THREE.UniformsUtils.merge` klont Texturen, deshalb wird `uShore` danach neu gesetzt.
- **`editor.js`**: Umgebung-Reiter mit Abschnitten Spiegelung / Fake-Wellen / Küstenschaum (Schlüssel `wx_<Feld>`), Knöpfe „Spiegelung jetzt backen“, „Wasser-Einstellungen exportieren“ (JSON `EuroFly_Wasser_Einstellungen.json`), „Wasser zurücksetzen“.
- **`world.js`**: `water.hAt`, `water.tick(dt, cam)` in `update`, `water.dirty()` bei Geländeänderung.

## v0.26: Replay-Editor und Style Editor
- **`replay.js`** (neu): `Recorder` (Ring-Puffer `Float32Array`, 30 Hz, 5 min; je Bild Zeit, Lage, Drehung, Klappen, Luftbremse, Fahrwerk, N1, Kraftstoff ja/nein, Absturz, Lastvielfaches, in der Luft, je Bein Einfederung/Lenkung/Raddrehung). `flight.js` schreibt in `update()` nach der Physik (`simT`), `reset()` leert. `Replay` (Modus im Testflug, `F.rp`): Snapshot beim Öffnen, `R.apply(t)` stellt das Flugzeug, `F.darstellen()` (aus `update` herausgelöst) zeichnet. Kameras: `spiel` (Verfolger, `camDist` geglättet), `cockpit` (Zoom = FOV), `frei` (`fc.pos`, WASD/QE/Umschalt, Blick folgt oder Maus-Drehung). Glättung = exponentiell, Rate 30 → 1,5/s. `camera.userData.zoom` für den Style.
- **`style.js`** (neu): Style-Daten (`styleNeu`, `styleNorm`, Export-JSON), Vorlagen (`FILME`, `vorlagen()`, `zufall()`), `StyleSystem` an der Engine (`engine.style`): aktiv bei Editor-Vorschau oder „Im Spiel verwenden“ (`eurofly-style-v1-on`). `vorher()` setzt PRE-Werte nur fürs Rendern (Licht, Schatten-Intensität, Nebel, Himmel, Sonne, Flare-Stärke, FOV/Dutch/Wackeln) und gibt eine Rücksetz-Funktion zurück. Materialien (Lambert/Phong/Standard/Toon) bekommen einmal `onBeforeCompile`-Zusätze (Toon-Stufen, Schattenfarbe, Randlicht, Glanz, Sättigung, Vertex-Wackeln) mit gemeinsamen Uniforms `SU`; Flat-Shading schaltet `material.flatShading`.
- **`stylepost.js`** (neu): `StylePost.render()` – Szene in MSAA-Textur mit Tiefe → Bewegungsunschärfe → DOF (Bokeh-Form) → GRADE (Luftperspektive, Höhennebel, Layer-Dunst, Schärfe, Belichtung, WB, Tonemapping → sRGB, dann Grading im Bildraum; Layer-Werte als `uG[4×24]` vec4, pro Bildpunkt nach Layer-Gewicht gemischt) → Tilt-Shift → Art-Styles (je ein Pass, Stärke `uAmt` = vec4 je Layer) → Leuchten aus ¼-Kopien (Bloom, Halation, Streifen, Diffusion) → FINAL (Gate Weave, CRT-Wölbung, Verzerrung, Glitch, VHS, CA, Sicht-Modi, Zeilensprung, CRT, Vignette, Flackern, Staub, Korn, Vorher/Nachher). Layer-Gewicht `lwAt()` aus Abstand bzw. Welthöhe (Tiefe → Weltposition über `uInvVP`). Kanten: `edgeDN` (zweite Ableitung der Tiefe + Normalen-Knick), `edgeL`, `edgeD`.
- **`styleui.js`** (neu): `StyleEditor` (über `app.styleEditor`, Knopf im Replay). Schema-gesteuert (`SCHEMA`, `ART_P`), Pfade `pre.x`, `L.x` (gewählter Layer), `Lk.i.x`, `art.p.id.x`, `L.amt.id`. Reiter: Licht & Szene, Farbe, Kamera, Retro, Art-Styles, Layer, Vorlagen. Export `EuroFly_Style_<Name>.json`.
- **`engine.js`**: `render()` nimmt `this.style.render()`, wenn aktiv; Flares × `flareK`.
- Noahs Export → Standard: Inhalt als Style setzen (`styleNorm`) und `imSpiel` als Standard einschalten.

## v0.27 · Standard-Look, Wasser-Defaults, Flackern, Verschleiß
- **`stilstd.js`** (neu): Noahs Style-Export als `STD_STYLE`. `StyleSystem` lädt ihn einmal pro `STD_STYLE_VER` (localStorage `eurofly-style-v1-std`) und schaltet `imSpiel` ein. Vorlage „Standard-Look“ im Style Editor. Neue Datei muss in `eurofly.js` (MODULES) stehen.
- **`wasser.js`**: `WATER_DEF` = Noahs Werte (ohne wOn/wY/wBX/wBZ/wBake); Fragment-Shader schreibt `gl_FragDepth` entlang des Sehstrahls um `0.4 + d²·uDB` m nach hinten (`uDB = 3 / (near · 2^24)`) – gegen Tiefen-Streit mit flachem Land knapp über dem Wasser.
- **`zustand.js`**: Triebwerksverschleiß ×1/5 (`TW_LEER` 0,002, `TW_95` 0,006, `TW_HEISS` 0,2 %/s).
- **Karte**: `eurofly/maps/MainMap.txt` = MAINMAP 0.16 (Env mit Wasser-Werten).

## v0.27.1 · Sauberer Rand um Vordergrund
- **`stylepost.js`**: `nearUv()` (nächster Tiefenwert im Umkreis von 4 px); `lwAt()` und die Luftperspektive/der Höhennebel im GRADE-Pass benutzen ihn. Hintergrund-Layer (Art-Styles, Dunst) reichen so nicht mehr in Flugzeug-Kanten.

## v0.27.2 · Rand, Fern-Schatten, Handbremse, Mausrad-Kamera
- **`stylepost.js`**: `nearUv()` Radius 4 → 1,2 px (nur noch 8 Taps).
- **`fernschatten.js`** (neu, in MODULES): `FernSchatten` rendert nur Gelände (Ebene 2, `userData.terrain`) per Ortho-Kamera entlang der Sonne in eine Tiefentextur (2048/4096, Halbbreite = `engine.sh.half × FERN_FAKTOR` = 8). Neu gerendert, wenn man sich >7 % der Halbbreite bewegt, die Sonne wandert oder das Gelände neu gebaut wird (`dirty()`, aus `world.js`), höchstens alle 400 ms. `FS_U`/`FS_DECL`/`FS_FRAG` werden in `terrain.js` ins Gelände-Material gepatcht (`reflectedLight.directDiffuse *= fsVis(...)` vor `aomap_fragment`); dort, wo die normale Sonnenschattenkarte (`uNSMat`) greift, wirkt sie allein, außerhalb die Fernkarte (weicher Übergang). Ohne Schatten (Einstellung aus) ist sie aus.
- **`flight.js`**: `handbrake` (Strg+Leertaste, `key()`), HUD „HANDBREMSE“; Mausrad-Klick: `mousedown`/`auxclick` `preventDefault`, `setPointerCapture`, Nick-Grenze Außenkamera ±1,3.

## v0.28 · Wind, Wirbel, Rauch, Drehgestelle, Flugzeugschatten, Karte
- **`wind.js`** (neu): `Wind` (Feld `at(p, agl, out)`; Grundwind mit Höhenprofil, Böen, Seitenböen, Turbulenz als räumliches Sinus-Feld, Scherung unter `shearH` mit Fallwind; Einstellungen in `settings.efWind`), `WindUI` (Knopf `.ef-wibtn` oben rechts, Fenster `.ef-wipan`, Vorlagen).
- **`flight.js`**: Physik mit Luftgeschwindigkeit `va = v − windV` (Auftrieb, Widerstand, α, β, Ruderwirkung, Mach); `Vair` für IAS. Bodenlenkung (Gierrate = v·tan(Lenkwinkel)/Radstand, volle Haftung < 50 km/h). Flügel: `nI = nA·(1−gf) + gf·(1 + aUp/g·1,4)`. `drehgestelle()` (Feder + Bodenbedingung). OVERSPEED (< 3000 m, IAS ≥ 0,6·vmax) mit Klacker. PFD mit festem Horizont + Wind-Pfeil. Knöpfe `ef-auf` (blau).
- **`effekte.js`** (neu): `Wirbel` (Band je Flügelspitze, Noise ab 0,2 s, Drift im Windfeld, Absinken), `ReifenRauch` (Puffs; `wirbel()` = senkrechter Wirbel mit Drehung, Sog, Aufwind).
- **`flugschatten.js`** (neu): eigene Tiefenkarte nur fürs Flugzeug (Ebene 3, eng ums Flugzeug, 1024/2048/4096); alle beleuchteten Materialien bekommen `psVis` aufs direkte Licht; das Flugzeug wirft nicht mehr in die normale Karte.
- **`minimap.js`** (neu): Karte mit Basisbild (512², häppchenweise) + Detailbild beim Zoomen, Flughäfen, Strecke, Pfeil. Norden (+Z) oben, +X links (wie die 3D-Welt von oben).
- **`planemesh.js`**: Drehgestell-Gelenk `leg.bog` (Räder mit z-Abstand > 0,3 m), `BOGIE_LUFT`.
- **`flugzeug.js`**: `hoehenAnteil`, `schubFaktor` ×(1 + 0,2·h), `verbrauchFaktor` ×(1 − 0,2·h); Widerstand weiter mit `schubFaktor0` geeicht.
- **`atc.js`**: Pistenlänge, „Andere Piste verwenden“ (`waehle`), kleinere Beschriftung im Raum.

## v0.28.1 · Parkposition-Absturz, Wind am Boden
- **`objekte.js`**: `hoehenRaster(A)` (Zellen 1,5 m, größte Dreieckshöhe, flach < 0,4 m ignoriert, Wände entlang der Kanten); `belegt()` nutzt es für bewegte Körper (`y` gesetzt), der Quader bleibt nur fürs Platzieren (`y == null`). Ohne geladenes Modell: nachladen, solange keine Kollision.
- **`flight.js`**: `allOn` (alle Räder am Boden) → seitlich Bewegung über Grund statt Luft (kein Seitenwind-Schieben, kein Wetterfahnen-Effekt); Reifen-Seitengrip `vlat / 0.08` statt `/ 0.35`.

## v0.28.2 · Effekte im Replay, Bugrad-Lenkgeschwindigkeit, Standard-Look
- **`flight.js`**: `rauchAusstoss(dt)` (gemeinsam für Flug und Replay), `replayEffekte(adv, sprung)` (v aus Positionen, Aufsetzen der Hauptfahrwerke → Rauch); Bugrad dreht mit `d.steerRate` (°/s).
- **`replay.js`**: ruft `replayEffekte` vor `darstellen`; Schnappschuss enthält jetzt `v`; Effekte werden bei Start/Ende/Sprung geleert.
- **`flugzeug.js`/`planeeditor.js`**: neues Feld `steerRate` (Standard 25 °/s, Regler 2–120).
- **`stilstd.js`**: neuer Standard-Look, `STD_STYLE_VER = "0.28.2"`.

## v0.29 · Querruder, Höhenruder, Editor-Ordnung, Parkbremse P
- **`klappen.js`**: Typen `ail` (Querruder) und `elev` (Höhenruder), `a = [oben°, unten°]`, Steuerwert −1…+1; neuer Uniform `uAngR` (rechte Seite eigener Winkel → Querruder gegenläufig). `TYPEN`, `TEIL_NAME`, `istSteuer`.
- **`planemesh.js`**: `neuesTeil` legt Querruder außen an die Flügel-Hinterkante, Höhenruder an die Hinterkante des Höhenleitwerks; Höhenruder ohne Flügelbiegung.
- **`flight.js`**: `ruderR`/`ruderP` = kommandierte Roll-/Nickrate (normiert), weich nachgeführt (`ailS`/`elvS`); Taste P = Parkbremse. **`replay.js`**: zeichnet beide Werte mit auf (W = 18 + Beine·3).
- **`planebau.js`**: `sec()` (aufklappbare Abschnitte, Zustand in `KEYS.ui.cbSec`), neue Reihenfolge in `panelHtml`, Teile-Liste nach Art, `popup()`/`popupWeg()` (Teil-Fenster `.ef-ptpop`, verschiebbar). **`planeeditor.js`**: ruft `bau.popup()`, Klicks im Teil-Fenster gehen an `bau.click`.

## v0.29.1 · Loch füllen (F)
- **`planebau.js`**: `fuellen()` – Randkanten (genau eine Fläche, Kanten auf der Mittelebene zählen bei gespiegelten Teilen nicht) als Graph; Bestandteil mit einem gewählten Punkt muss ein Ring sein oder eine Kette, deren beide Enden auf x = 0 liegen. Eine n-Eck-Fläche (Ear Clipping in `dreiecke`), Normale weg von der Teil-Mitte, Eigenschaften der Nachbarfläche; Taste F und Knopf „Loch füllen“.

## v0.29.2 · Kopien verschiebbar, x-Achse
- **`planebau.js`**: `op.ganz` (alle Punkte des Netzes gewählt) → kein Gleiten beim Verschieben; Gleiten-Hinweis in Abschnitt-Kopf und Statuszeile; Regler `pt.xi`/`pt.xo`.
- **`klappen.js`**: Achse optional mit `xi`/`xo` (absolut in `ax`, als Anteile der Teilbreite in `ar`); ohne Angabe wie bisher die Teilbreite.

## v0.29.3 · Neues TESTFLUGZEUG
- **`standardflugzeuge.js`**: einziger Eintrag jetzt `ef-std-4` (Export aus dem Flugzeug-Ersteller: neues Modell mit 8 Teilen, Werte `roll` 21, `brake` 305, `steer` 39, `steerFast` 5, `steerRate` 13; `snd` unverändert) mit `ersetzt: ["Neues Flugzeug 3 2", "TESTFLUGZEUG"]`.

## v0.29.4 · Kamera versetzen, Free Cam mitfliegen, Verschleiß, Flughafen-Vegetation, Wasser
- **`flight.js`**: `pan {x, y}` (Meter in Kamera-Achsen). Mittlere Maus = `look.drag.pan` → `pan`, rechte Maus dreht wie bisher. `kameraStellen` verschiebt die fertige Kamera um `pan` (Verfolger nach `lookAt`, Cockpit nach der Drehung), Boden-Grenze bleibt. Pos1 und Kamerawechsel setzen `pan` zurück.
- **`replay.js`**: Free Cam: mittlere Maus verschiebt `fc.pos` entlang der Kamera-Achsen; Häkchen `data-rp="carry"` → `carry`/`carryP`, pro Bild wird die Flugzeug-Verschiebung auf `fc.pos` und `sp` addiert (Blickrichtung bleibt, Offset bleibt in Weltachsen). `setCam` setzt `F.pan` zurück.
- **`zustand.js`**: `TW_LEER` 0,0001 und `TW_95` 0,0003 %/s (vorher 0,002 / 0,006); Speichern der Triebwerke mit 4 Nachkommastellen.
- **`procveg.js`**: `inAirport` jetzt auch im Kleinzeug-Zweig (Gras, Blumen), nicht nur bei Bäumen.
- **`wasser.js`**: Fragment mit Uferkarte-Höhe `d0 > 0,5 m` (Land) wird verworfen; Schaum × `1 − smoothstep(−0,02, 0,12, d0)`; Tiefen-Zuschlag `1,0 + dc² · uDB` m, `uDB` = 4 Tiefenschritte (vorher 0,4 m und 3).
- **`terrain.js`**: Wasser-Verwurf des Geländes mit Spielraum `0,03 + 4·10⁻⁶ · Abstand` m (Land genau auf Wasserhöhe flackert nicht mehr).


## v0.30 · Fenster und Türen (Boolean), Tür-Animation, Layer bis 128 km
- **`fenster.js`** (neu, in MODULES): Fensterreihen `m.fen = [{ typ, n, z, dz, y, w, h, r, d, gap }]` und Tür-Reihen `m.tuer = [{ typ, n, z, dz, y, w, h, r, d, fen, a: { o, u, t1, hg, hx, hz, w, t2 } }]` wie ein Array-Modifier (Anzahl `n`, erste Mitte `z`, Abstand `dz` nach hinten). Typen `FEN_TYPEN` / Stile `TUER_STILE` (bisher nur `airliner`); neuer Typ = Eintrag mit Standardwerten. `fenPruefen`/`tuerPruefen` begrenzen alle Werte (auch in `normModell`).
- **Vorrang** (`oeffnungen`): erst alle Türen, dann Fenster; ein Fenster entfällt, wenn es einer Tür näher als `gap` kommt (und wenn es ein anderes Fenster überlappt).
- **Boolean** (`rumpfMitOeffnungen`, Cache nach Rumpf + Reihen): Schnitt entlang x in der Seitenansicht (z, y). Rumpf-Dreiecke mit |Normale.x| > 0,2 werden gegen die runde Rechteck-Form (`umriss`, konvex) geschnitten (`minus`: Stücke außerhalb je Kante), die Form vorher an allen Dreieckskanten unterteilt (`schnitte`), damit Wand und Rumpf bündig sind. Wand gerade nach −x (Tiefe `d`), Boden als Fächer: Fenster = Glas (`t: "win"`), Tür = dunkel. Höhe der Oberfläche `Raster.x(z, y)` (äußerste Fläche). Liegt ein Punkt der Form nicht auf der Rumpfseite, fehlt die Öffnung (Zähler `fehl`). Ergebnis enthält beide Seiten; `m.body` bleibt unverändert (Editor-Netz, Masse, Physik).
- **Türblatt** (`tuerBlatt`): Ringe von der Kante zur Mitte auf die Oberfläche gelegt, Dicke `TUER_DICKE` 9 cm, Spalt `TUER_SPALT` 1,2 cm, optional Türfenster. Gelenk `H` an der vorderen/hinteren Kante (`hx` nach außen, `hz` über die Kante), `sg` so, dass das freie Ende nach außen schwenkt. `tuerStand(D, zeit)` → [Schritt 1, Schritt 2] (0…1, weich), `tuerStellen(node, D, s1, s2, sx)` (Knoten am Gelenk + Schritt-1-Versatz, Drehung um y; rechts gespiegelt), `tuerTris(D, sx)` (Netz um −Gelenk).
- **`planemesh.js`**: `rumpfGeo(m)`; `flugzeugAusModell` liefert `tueren: [{ node, D, sx }]` (geschlossen gestellt).
- **`planebau.js`**: Abschnitt „Fenster und Türen“ (`ftHtml`, Auswahl `ftSel = { k: "fen"|"tuer", i }`, Regler `fw.*`/`td.*`/`ta.*`, Neubau 40 ms gebündelt), Tür-Vorschau `vorT` (Regler `tv`, Knöpfe Zu/Schritt 1/Offen), Gelenk als magenta Linie im Käfig.
- **`flight.js`**: Taste T (`tueren()`, nur am Boden unter 3 m/s), `doorZ`/`doorT` (Sekunden seit „öffnen“, läuft beim Schließen zurück, im Rechenschritt), `darstellen` stellt alle Türen. **`replay.js`**: `doorT` wird aufgezeichnet (W = 19 + Beine·3).
- **Style-Layer** (`style.js` `LAYER_MAX` = 128 000 m): Regler „Von/Bis“ (Abstand) bis 128 km; „Bis“ ganz rechts = ohne Ende (Shader bekommt 10⁹, deckt auch den Himmel). `styleNorm` hebt alte Höchststellungen (≥ 40 km) auf 128 km.

## v0.30.1 · Häuser flackern in der Ferne nicht mehr

- **`bauten.js` `geoPutzen(geo)`**: läuft beim Laden jedes Europa-Hauses (nach `glbLesen`). Findet Dreiecke, die in derselben Ebene liegen (gleiche Richtung, alle Ecken unter 6 cm Abstand) und sich überlappen, und schneidet von der hinteren Fläche den bedeckten Teil weg (2D-Differenz konvexer Vielecke, Farbe und Normale werden per Schwerpunktkoordinaten übernommen). Vorne ist, was in Normalenrichtung weiter außen liegt, bei gleicher Ebene das spätere Dreieck.
- Büros (`glbTeile`) sind nicht betroffen (haben Fern-Quader).

## v0.30.2 · Feines Bodenmalen an Flughäfen, Straßen-Performance, Editor-Performance

- **Map/Flugzeug:** `eurofly/maps/MainMap.txt` = MAINMAP 0.2 (Kennung bleibt `efs-main-1`). `standardflugzeuge.js`: `ef-std-5` (nur kNose/cNose geändert, `snd` identisch).
- **Feine Bodenarten (`terrain.js`):** jede Detail-Fläche hat `P.pt` (Bodenart je feinem Punkt, `pFarben()` füllt aus der groben Bodenart und übernimmt Quellen). `paintAt` malt zusätzlich im feinen Raster (kleiner Pinsel: nächster Punkt), `pBuild` und `layerAt` lesen `P.pt`. Speichern: `pf: [{ x0, z0, c, nx, nz, d }]` (nur bemalte Flächen, lokale Meter). Beim Laden → `pfAlt`, `setPatches` übernimmt sie per Lage (auch nach Verschieben der Zone; `pfNeu` sorgt dafür, dass bei Rückgängig der geladene Stand gilt).
- **Straßen (`road.js`):** `bb` (Kasten um alle Rasterfelder) und `gkey()` (Zahlen-Schlüssel); `nearest`/`lowerAt` springen außerhalb des Kastens sofort heraus.
- **`world.roadChanged()`:** `roadSig()` merkt Kennung (`toJSON` als Text) und Kasten jeder Straße. Nur geänderte/neue/gelöschte Straßen → alter + neuer Kasten (+20 m, zusammengelegt) → `terrain.recalcWorld(box)` (Terrain/Welt), `veg.clearRoad(box)` (entfernt einzeln per `delGrid`, kein `rebuildGrid`), `veg.markHeights` + `refresh(false)`. Erster Aufruf ohne Kennungen: wie bisher alles. `rebuildAll` setzt die Kennungen.
- **Speichern/Rückgängig:** `veg.ver` zählt jede Änderung der Pflanzen; `instObj()`/`instText()` cachen danach. `world.toText()` setzt den Pflanzen-Text ein (`sceneText`, Autospeichern, Rückgängig). Rückgängig-Einträge sind `{ t, v }`; gleicher Pflanzen-Stand → `world.fromJSON(o, { keepVeg: true })` lädt die Pflanzen nicht neu. `rebuildAll` baut das Pflanzen-Suchgitter nicht mehr doppelt.
- **Gebäude:** `Bauten.update` baut bei `dirty` höchstens alle 120 ms neu.
- **Gemessen (Hauptkarte, langsamer Testrechner ohne GPU):** Punkt setzen 5–7 s → 0,2–0,5 s; komplette Einbettung 3,0 s → 0,6 s; Pflanzen auf Straße prüfen (alle) 2,3 s → 0,8 s; Map als Text 0,5 s → 0,05–0,1 s; Rückgängig 2,7 s → 1,5 s.

## v0.30.3 (17.12.2026): Hauptkarte als .gz
- GitHub nimmt im Browser-Upload nur Dateien bis 25 MB. Die Hauptkarte (MAINMAP 0.2, 27,7 MB) liegt deshalb als `eurofly/maps/MainMap.txt.gz` (gzip -9, 8,4 MB) im Repo. `STD_FILE = "MainMap.txt.gz"`.
- `holeText(url)` in sceneio.js: lädt die Datei und entpackt `.gz` mit `DecompressionStream("gzip")`; sonst normaler Text. Benutzt von `loadStandard`, `fetchTrack` und dem Knopf „Spiel-Maps laden“ im Editor.
- Die alte `eurofly/maps/MainMap.txt` (MAINMAP 0.11) wird nicht mehr geladen und kann im Repo gelöscht werden.
- Neue Maps über 25 MB: lokal mit `gzip -9 -n MainMap.txt` packen und die `.gz` ins Repo legen.

## v0.31 (17.12.2026): Höhennebel mit Noise-Muster
- **Style-Werte (`PRE_DEF` in style.js, Zeilen in styleui.js):** `hfogN` (Dichte-Variation %), `hfogCov` (Abdeckung %), `hfogSoft` (Weiche Ränder %), `hfogWave` (± m), `hfogSize` (m), `hfogStr` (Streckung %), `hfogDir` (°, Zugrichtung, wie `windDir`: Vektor (sin, cos) in x/z), `hfogOct` (1–4), `hfogSpd` (m/s), `hfogEvo` (%), `hfogSeed`. Alte Styles bekommen die Standardwerte (`mergeDef`), `hfogN = 0` und `hfogWave = 0` = altes Verhalten.
- **Shader (`GRADE` in stylepost.js):** `hfV` = 3D-Value-Noise, `hfF` = bis zu 4 Oktaven. Entlang des Sichtstrahls 8 Proben (mit Versatz je Pixel gegen Streifen). An jeder Probe: Rauschwert n (0–1, Kontrast gestreckt) → Nebeloberkante `H + (n − 0.5) · 2 · Welle` und Dichte-Faktor `smoothstep(1 − Abdeckung ± Weichheit, n)`, gemischt mit 1 über `hfogN`. Ohne Muster: unveränderte 6 Proben.
- **Bewegung (`render` in stylepost.js):** `_hf` sammelt `drift` (m) und `evo` (Rauschkoordinate) über die echte Zeit (dt auf 0,25 s begrenzt, zählt nur, wenn Muster an ist). Der Versatz wird in JS berechnet und als `uHfO` übergeben, damit der Shader keine großen Zeiten multipliziert.
- **Vorschau und Spiel:** wirkt überall, wo die Style-Nachbearbeitung läuft (Editor, Flug, Aufnahme).

## v0.32 (18.12.2026): Wolkenschichten
- **Style-Werte (`PRE_DEF`):** je Schicht `c1…`/`c2…`: `On`, `H` (Untergrenze m), `T` (Dicke m), `Dens`, `Cov`, `Soft`, `Edge`, `Bulge`, `Shade`, `Silver`, `Fade`, `Size`, `Str`, `Dir`, `Oct`, `Spd`, `Evo`, `Seed`, `Col` (oben), `ColB` (unten). Schicht 1: Haufenwolke (2200 m, 500 m dick), Schicht 2: Schleierwolke (5000 m, 350 m dick, Streckung 300 %).
- **Oberfläche:** `cloudHtml(k)` in styleui.js (Zeile `["cloud", k]` im Schema, direkt vor „Luftperspektive“). Ausklappen über `offenArt["cl"+k]`, gleicher Klick-Pfad wie bei den Art-Styles.
- **Shader (`GRADE` in stylepost.js):** nach dem Höhennebel, vor Belichtung/Tonemapping. Der Sichtstrahl wird mit der Platte `[H, H+T]` geschnitten (Himmelspixel: Abstand 150 km statt Sichtweite, damit Wolken am Horizont nicht an der Kamera-Ferne abreißen). Länge im Raum höchstens 30 km, 10 Proben mit Versatz je Pixel. Je Probe `clN` (gleiches Rauschen wie `hfF`, 3D, bis 4 Oktaven), `smoothstep` für Abdeckung und Weichheit, senkrechtes Profil (weiche Unter-/Oberseite, Obergrenze mit Wölbung abhängig vom Rauschwert). Deckkraft `1 − exp(−Dichte · Länge)`, mal Verblassen mit dem Abstand. Farbe: Mischung unten/oben nach mittlerer Höhe der Dichte (Schattierung), Aufhellung zur Sonne (Silberrand), Nachtfaktor aus `sunDir.y`.
- **Sonne:** `style.js` setzt `post.sunDir = engine.sunDir` vor jedem Bild.
- **Bewegung:** `_cw` sammelt Zug und Wandel je Schicht über die echte Zeit (wie `_hf` beim Höhennebel), nur solange die Schicht an ist.
- **Grenzen:** keine Wolkenschatten auf dem Gelände, keine echte Volumenbeleuchtung (Licht nur aus Höhe in der Schicht und Sonnenrichtung).


## v0.33 (20.12.2026): Wolkenlicht und Wolkenschatten
- **Style-Werte (`PRE_DEF`):** global `cQual` (0 = aus wie v0.32, 1 mittel, 2 hoch). Je Schicht neu: `Shd` (Schatten am Boden), `Self` (Selbstschatten), `Pow` (Powder), `SunC` (Sonnenfarbe), `Amb` (Umgebungslicht). `Silver` steuert jetzt die Vorwärtsstreuung (HG-Wert g = 0,15 + 0,55 · Silver).
- **Shader (`GRADE`):** `clD()` liefert die Dichte an einem Punkt (gleiche Formel wie die Sicht). **Schatten:** vor den Schichten, nur für Nicht-Himmelspixel unterhalb der Schichtoberkante, Strahl zur Sonne durch die Platte, 2 bzw. 4 Proben (Oktaven auf 2 begrenzt), Abdunkeln mit `vec3(0.40, 0.47, 0.62)` je nach Stärke, ausgeblendet mit Sonnenhöhe und Entfernung (`Fade`). **Licht:** je Sichtprobe 3 bzw. 5 Proben zur Sonne (Länge bis zur Oberkante, max. 1800 m), Durchlässigkeit, Powder, HG-Phase. Mit `Self` = 0 oder `cQual` = 0 bleibt die alte Höhenschattierung. Farben werden von vorne nach hinten akkumuliert (`Tr`, `col`).
- **JS:** `uCx` (je Schicht 2 Vektoren), `uClQ` (Qualität, Lichtproben, Schattenproben, an), `uClSC` (Sonnenfarbe aus Sonnenhöhe).
- **Vorlagen:** `wschoen`, `wgewitter`, `wabend` in `vorlagen()`.
- **Grenzen:** Der Schatten dunkelt im Nachbild das ganze Pixel ab (Direktlicht und Umgebungslicht lassen sich dort nicht trennen), deshalb Regler statt fester Werte. Die zwei Schichten beleuchten sich nicht gegenseitig, und die Reihenfolge der Schichten ist weiterhin 1 vor 2. Kein Licht aus der Wolke auf Flugzeugteile.

## v0.34 (21.12.2026): Neue Standardkarte, Standardflugzeug und Standard-Look
- **Map:** `eurofly/maps/MainMap.txt.gz` = MAINMAP 0.21 (29,3 MB roh, gzip -9 -n: 8,8 MB). Kennung bleibt `efs-main-1`, `STD_FILE` unverändert. Wer schon eine gespeicherte Szene hat, behält sie (Kennung gleich); neue Karte laden: im Map-Editor „Spiel-Maps laden“ oder den Browser-Speicher der Seite löschen.
- **Flugzeug (`standardflugzeuge.js`):** `ef-std-6` (vorher `ef-std-5`). Geändert gegenüber ef-std-5: `color`, `mass`, `seats`, `pax`, `cargo`, `maxPayload`, `mtow`, `mdl`. `snd` und alle Flugwerte unverändert.
- **Look (`stilstd.js`):** `STD_STYLE_VER = "0.34"`, `STD_STYLE` = Export „Standard-Look“ vom 21.12.2026 (ohne `exportiert`/`version`). Enthält die neuen Wolkenwerte (`cQual`, `c1Shd` … `c2Amb`). Jeder Spieler bekommt ihn einmal beim ersten Start und er wird eingeschaltet.
- **Größe:** Alle Dateien im Paket liegen unter 25 MB (größte: die Map als .gz mit 8,8 MB). Die alten Dateien `maps/MainMap.txt` (12,7 MB) und `maps/Testflaeche_24_km.txt` werden nicht mehr geladen und können im Repo gelöscht werden.

## v0.35 (22.12.2026): Schadensmodell (Zerstörung, Feuer, Opfer)
- **Module:** `zerstoerung.js` (Bauteile, Kontakt, Bruch, Trümmer, Dellen, Brand-Logik, Insassen, Bericht, Fenster „Schaden“, Replay), `crashfx.js` (Partikel Feuer/Rauch/Funken/Dreck, Bodenspuren, zwei feste Feuer-Lichter, Geräusche), `geoschnitt.js` (Netz an Ebenen zerlegen). In `eurofly.js` eingetragen.
- **Aufbau (`Zerstoerung.aufbauen`):** braucht `P.netz` aus `flugzeugAusModell` (planemesh.js: Rumpf, Flügel, Leitwerke, Klappen-Netze; Triebwerke mit `userData.k`, Propeller mit `pn.k`). Jedes Bauteil hat eine eigene Gruppe `tr` (im Flugzeug-Frame); beim Abreißen wandert sie in eine Trümmer-Gruppe in der Szene. Bruchstellen: `bruchStellen(md)` (auch für die Vorschau im Ersteller), Rumpf-Stellen optional in `md.brk = { v, h }` (z in m).
- **Physik:** Kontaktpunkte je Teil (`punkteVon`), Boden/Hindernisse einmal je Bild gesammelt (`vorbereiten`: Häuser `bauten.kaesten`, Objekte `objs.kaesten` mit Höhenraster, Haus-Editor-Häuser, Bäume `veg.baeume` inkl. prozeduraler), Kräfte je Teilschritt (`kontakt`, Feder × Masse, beim Lösen schwach = kein Katapult). Zerknautschen, wenn das Moment am Anschluss über der halben Bruchlast liegt; `hp` = tiefste Delle / `dmax`. Bruch am Anschluss in `gelenke` (Kräfte, Fahrwerkslast über `beinKraft`, Trägheit; 25 ms geglättet). Bruchlast: Rumpf 12 g der Stück-Masse, Flügel 3,75 × Anteil am Auftrieb, Leitwerk 4 ×, Triebwerk 9 g.
- **Fahrwerk:** `beinPruefen` – Hauptfahrwerk bricht bei Sinkrate > `SINK_BRUCH` (6 m/s) beim Aufsetzen, Bugrad > 8,4 m/s, Seitentempo > 5 m/s. `gearLeg(i)` für klemmende/fehlende Beine; Störung in `ausfahren()`.
- **Folgen im Flugmodell (flight.js):** `Z.mWeg` (Masse), `Z.mrWeg` (Schwerpunkt-Drehmoment), `Z.flWeg`/`alWeg` (Auftrieb und Rollmoment), `rollF`/`pitchF`/`yawF`/`betaF`/`htF` (Ruder, Stabilität). Nach `absturz()` läuft die Physik weiter, bis alles steht (`Z.halt`), Auftrieb dann × 0,25.
- **Insassen (`opfer`):** je Rumpfstück aus g-Spitze (0,15 s gemittelt), Aufprall-Tempo, Delle, Abriss, Explosion; Evakuierung 90 s ab Stillstand; Kabinenbrand ab Hitze 1 (`brand`, ~1 min starkes Feuer daneben).
- **Leistung:** im Reiseflug ~0,1 ms je Bild. Keine neuen Lichter/Materialien nach dem Start (Shader werden beim Start übersetzt). Wichtig für spätere Änderungen: nie Lichter ein-/ausblenden, nur `intensity`.

## v0.36 (22.12.2026): Zerstörung im Replay
- `Zerstoerung.replay(tt, adv, sprung)` stellt den Zustand zur Zeit `tt` her; `rpT` = gezeigte Zeit (null = Flug). Alles, was im Flug dauerhaft geändert wird, braucht einen Zeitstempel und muss dort zurückgenommen werden (Teile `tBruch`, Fahrwerk `klemmT`, Biegung `flexT`/`flexSnap`, Gras `gras[].t`, Bäume `faelle[].t0`, Dellen `pt.hist`).
- `anbauen(tt)` prüft den echten Eltern-Knoten jedes Teils, keinen Merker (Fehler in v0.35).
- Effekte: `CrashFx.merk()` protokolliert im Flug, `abspielen()` im Replay; Geräusche in `rec.k` (Knall) und `rec.g` (Schleifen).
- `veg.onCell` (procveg.js) → `neueKachel`: legt Bäume und entfernt Gras auf neu erzeugten Kacheln.

## v0.37 (22.12.2026): Verformbarer Rumpf, Startplatz-Wahl, Wetter, neue Oberfläche
- **Neue Module (in `eurofly.js` eingetragen):** `softbody.js`, `startwahl.js`, `wetter.js`, `thema.js`.
- **`softbody.js`:** 121 Elemente (Rumpf: Scheiben × 6 Sektoren, Flügel/Leitwerk/Triebwerke als Kästen), Knoten mit plastischen Stäben (bleibende Verformung), 8 Teilschritte. Je Teilschritt werden die Stäbe **einmal vorwärts und einmal rückwärts** durchlaufen – nur eine Richtung ist instabil (Rumpf zerplatzt im freien Fall). Nähte mit zufälliger Festigkeit (`naht`, Bruchdehnung `tau`, Aufplatzen `kr`), 0–2 Schwachstellen je Absturz (`schwach`), Risse laufen im Ring weiter (`rz`), härterer Aufschlag = spröder (`hart`). Abstimmung in `SBW`. Bodenkontakt nimmt nur Tempo weg und hebt langsam an (kein Katapult). Anzeige: Netz in der Grafikkarte über eine Float-Textur verformt, genau diese Textur wird fürs Replay aufgezeichnet.
- **Umschaltung (`zerstoerung.js`):** `kontakt()` setzt `weich`, `uebergang()` startet den Körper. Auslöser: Rumpf im Gelände über 14 m/s, Rumpf senkrecht über 5 m/s (Asphalt/Hindernis 7), Boden allgemein über 9, Haus/Fels über 14. Darunter gilt weiter das starre Modell aus v0.35.
- **Fahrwerk im Gelände:** `beinErde()` reißt die Beine über 17 m/s ab. Reibung starr: Gelände 0,8, Asphalt 0,5; Trümmer 1,15 / 0,7.
- **`startwahl.js`:** `settings.efStart = { ap, r, e }`. **`wetter.js`:** `settings.efWetter`, überschreibt die Wolken des Looks nur beim Zeichnen (`engine.style.wetter`), im Style-Editor aus.
- **`thema.js`:** rechnet die alten Farben im CSS auf die Palette `FARBE` um und hängt Regeln an. Neue Farben immer dort ändern, nicht in `main.js`.
- **Wind (`flight.js`, `wind.js`):** Verzögerung `windS`, Einblenden nach dem Abheben `bodenK`, Kurshalten `spur`, kleinere Seitenkraft und Windfahne.
- **`effekte.js`:** Reifenqualm mit Wirbelfeld `luft()` und Muster 0–3, `Kondens` für die Wolken über den Flügeln (`konds`, auch im Replay).

## v0.38 (22.12.2026): Seitenruder, weicher Boden, flachere Kondenswolken
- **Seitenruder (`klappen.js`, Typ `rud`):** senkrechte Achse, „innen“ = unten, „außen“ = oben, x = 0 bei mittigem Leitwerk. `a = [links °, rechts °]`, Steuerwert + = nach rechts. Die rechte Hälfte wird im Shader gespiegelt gerechnet, deshalb Gegenwinkel. `amFluegel(pt)` sagt, ob ein Teil mit dem Flügel biegt. Start-Netz: `neuesSeitenruder()` in `planemesh.js`. Neue Typen zusätzlich in `planebau.js` eintragen: Liste in `teileHtml`, Regex `ptnew_`, Vorschau `steuerVorTeil`.
- **Flug:** `ruderY` (Pedale + Kurshalten) → `rudS` (weich). Replay-Aufnahme hat dafür ein Feld mehr, dazu das Einsinken je Rad. Schaden: Seitenruder gehört zum Bauteil `sl`.
- **Weicher Boden (`flight.js`, Fahrwerk auf `terrain`):** je Rad `S.tief` (0…0,55, nach Last je Reifen, rollend halb so tief) und `S.ein` (m). Rollwiderstand `0,05 + tief`, im Stand × 1,3 (eigene Mulde), dazu Tempo-Anteil. `weicherBoden()`: Spuren, Gras, Meldungen (`sumpf` 0–3).
- **`beinErde()`:** Bein reißt erst über 27 m/s, Gefahr wächst quadratisch mit dem Tempo.
- **Kondenswolken:** eigener Shader `KVS` (quer zur Hochachse halb so hoch), Zeit × 2.

## v0.39 (22.12.2026): Map in Blöcken, MAINMAP 0.22, neues Standardflugzeug
- **Pflanzen (`vegetation.js`):** `bl` = Map(Block 1536 m → Felder 64 m → je Typ eine `Liste` aus Float32). Lesen `feld(x, z)`, ändern nur über `feldW`/`listeW` (Copy-on-write: gehört das Feld zu einem gemerkten Stand, wird es vorher kopiert). Suchgitter entsteht je Feld erst bei Bedarf. Netze nur in der Nähe: `uS` (Gras je Feld, bis zur Gras-Sichtweite), `uB` (Bäume je 384 m, bis `sichtB`), gebaut in `bauen()` mit 7 ms je Bild, nach dem Laden (`sofort`) in einem Rutsch.
- **Gebäude (`bauten.js`):** Gruppen je Typ und Block 3072 m (`gr`), Büros eine Gruppe je Typ. Neue Häuser werden angehängt, Suchraster hält die Einträge selbst. Einträge nie ändern, nur ersetzen.
- **Rückgängig:** `world.stand()` / `world.standHolen(S, C)`; Gelände-Stand je Kachel wird geteilt, wenn nichts geändert ist. Nur Höhen/Bodenarten anders → nur das Rechteck neu. Straßen, Flughäfen, neue Map → `rebuildAll()` (1–2 s wie bisher).
- **Speichern (`sceneio.js`, `core.js`):** IndexedDB-Schlüssel `eurofly-map-v2:` + `basis` | `t:i,j` | `v:block` | `b:block` | `sid`. Eine Transaktion, nur geänderte Teile. `sid` erkennt einen anderen Tab (dann alles neu schreiben, nichts mischen). Der alte Gesamttext `eurofly-scene-v1` wird gelesen und nach dem ersten Speichern gelöscht.
- **Export:** Maps über 4 MB als `EFMAPGZ1:` + Base64(gzip). Auspacken in Python: `gzip.decompress(base64.b64decode(txt[9:]))`. Der entpackte Inhalt ist das alte JSON-Format.
- **Neue Hauptkarte einspielen:** entpackten Text mit `gzip -9 -n` nach `maps/MainMap.txt.gz`, `STD_NAME` in `sceneio.js` anpassen. Über 25 MB gepackt: Text teilen, jede Hälfte packen und in `STD_FILE` mit Komma auflisten.
- **Flugzeug:** `ef-std-7`.

## v0.39.1 (22.12.2026): Ruhige Wolken, 105 % Schub, Raste bei 94 %
- **Blickstrahlen (`stylepost.js`, HEAD):** `wPos` = Kamera + `vRay(uv)` × Tiefe (`uRayX/Y/Z`, `uNF`), nicht mehr über die umgekehrte Gesamt-Matrix (zu ungenau weit weg vom Mittelpunkt). `isSky` erst ab 0,9999999.
- **Wolken:** eigene Durchgänge in halber Auflösung (`wolken()`): `WSCHATT` (x Schatten, y Abstand, z Höhennebel mit Muster) und `WOLKEN` (vormultipliziert), beide mit festem 4×4-Versatz (`bayer`), danach `WBLUR` (5×5, Ränder halb = genau ein 4×4-Mittel). Das Muster hebt sich nur auf, wenn Versatz und Mittel zusammenpassen, also beide zusammen ändern. `GRADE` setzt sie mit Abstandsgewicht ein (eigener Abstand des Punkts, nicht `nearUv`, sonst heller Saum an Bergen).
- **Schub (`flight.js`):** `N1_VOLL` 1,05 nur bei Hebel = 1, `this.n` geht dann leicht über 1. Autopilot nutzt höchstens 99 %. Umkehrschub unverändert.
- **Raste:** `RASTE` 0,94. `schub(dx, v)` für Tasten, Rad, Gamepad (450 ms Halt, ab Tempo 0,7 Hebelwege/s kein Halt), `raste(v)` beim Ziehen mit der Maus.
- **Passagiere:** `PAX_START` 85, begrenzt auf `seats`. Testflug aus dem Flugzeug-Creator nimmt die Zahl von dort.

## v0.39.2 (22.12.2026): Rollfeld-Flächen, 13 europäische Häuser mit LOD
- **`rollfeld.js` (neu):** Verbindungen zwischen Straßen mit `mark` (Piste, Rollweg, Parkplatz). `sammeln()` findet Berührungen, fasst nahe zusammen und legt je Straße den Bereich fest; `ecken()` baut die Kurven; `raster()` füllt ein gemeinsames Raster `sd` (Abstand zum Rand, negativ = Asphalt) und `h` (Höhe). Netz, `fQuery`, `fCarve`, `fDist`, `fRand` lesen nur dieses Raster. Höhe: auf dem wichtigsten Streifen genau dessen Profil, daneben Übergang über `LB` = 16 m, an den Schnitten genau die Straße. Ergebnis je Verbindung in `CACHE`.
- **`junction.js`** baut nur noch Verbindungen, an denen eine normale Straße beteiligt ist. `buildJunctions` hängt die Rollfeld-Netze an dasselbe Mesh.
- **Physik:** `world.ground()` lässt den Asphaltrand über 1,5 m auf das Gelände auslaufen (`road.saum()`, `jRand`). `flight.js`: `S.bh` begrenzt, wie schnell der Boden unter einem rollenden Rad steigen darf (Hang + 1,2 m/s).
- **Gras:** `veg.clearRoad(null, true)` nach dem Laden, auch frei gemaltes auf Flughafen-Asphalt (`world.feldDist`).
- **Häuser:** `Haeuser_Europa.glb` = 13 Wurzelknoten, Zahlen quantisiert (Positionen in mm, Knoten-Maßstab 0,001), Bilder geteilt. `euhaus.js`: Maße, Dachflächen, Farben, `euLod(i)` (Fern-Modell), `euPasst(e)` (Haus und Maßstab für einen Eintrag; alte Typen `eu1`…`eu10` = Plätze, neue `en1`…`en13` mit Grundmaß 0,75). Die alten Dateien `EuroFly_Haus_Europe_*.glb` werden nicht mehr geladen.
- **Stufen (`bauten.js`):** `HAUS_NAH` 650 m Hauptmodell (höchstens etwa `HAUS_MAX` 420 Häuser, `nahR` passt sich an), `HAUS_MITTE` 1100 m Fern-Modell mit Fenstern, darüber Fern-Modell.

## v0.39.3 (22.12.2026): Türen schieben, glatter Rumpf, MAINMAP 0.24
- **Türen (`fenster.js`):** `a.sl` (längs, + = nach vorne), `a.sa` (nach außen), `a.sh` (nach oben) in m, laufen in Schritt 2 gleichzeitig mit der Drehung `a.w`. Fehlen sie, sind sie 0 (alte Flugzeuge unverändert). Knopf `ftpar` in `planebau.js`.
- **Glatte Normalen:** `eckNormalen()` mittelt am unzerschnittenen Rumpf (35°-Regel wie `glatt()`), `normaleBei()` rechnet dazwischen. Dreiecke tragen sie als `n`, `geoAus()` reicht sie als `nv` weiter, `glatt()` übernimmt sie. Wände, Fenster und Kanten haben kein `n` und werden wie bisher gemittelt.
- **Map:** MAINMAP 0.24 (27.603 Gebäude, 32 Straßen), gepackt 17,7 MB. **Flugzeug:** `ef-std-8`.
- **`rollfeld.js`:** `hinter(…, lage)` prüft am Schnitt auch die Streckenlage, sonst blieb in Kurven ein Spalt von 15 cm.

## v0.39.4 · Struktur in den Wolken, Anflug-Marken, Overspeed-Schaden, Tailerons, Ansicht im Bild

- **Wolken** (`src/stylepost.js`: `clD`): neuer Wert Struktur `K` (Look-Schieber `c1Struct`/`c2Struct`, Wetter-Regler `struktur`). Eine große weiche Maske teilt den Himmel in raue und ruhige Gegenden.
  Raue Gegenden bekommen gefaltete Kanten in zwei Größen (`b`), zerrissene Unterseiten (`un`), dunkle Falten (`clB`) und dunklere Bäuche. `K = 0` ist genau das Bild bis v0.39.3. Jeder Wetterwechsel würfelt `struktur` (`neueStruktur` in `src/wetter.js`).
- **Anflug-Marken** (`src/marker.js`, neu): eigene Szene, die nach allen Bildeffekten gezeichnet wird (`Engine.render` → `marker.zeichnen`). Verdeckung über den Tiefenpuffer der Welt, hinter Hindernissen bleiben 22 % sichtbar.
  `band()` zeichnet Streifen mit Mindestbreite am Bildschirm. Tore: `TORE`, `TOR_WEIT`, Dauer `ZEIGE_T` in `src/atc.js`. Nur die leuchtende Bahnfläche selbst liegt weiter in der Spielwelt.
- **Karte** (`src/minimap.js`): Anfluglinie der freigegebenen Piste (10 km), solange `atc.st.phase === "clear"`.
- **Overspeed-Schaden** (`src/ueberlast.js`, neu): Grenze `VO` = 60 % von `vmax` (wie die Warnung), wenig ausgefahren `VO_KLEIN` = 15 % mehr. `rate(art, s, r)` = % pro Sekunde. Werte liegen in `zustand.js` (`z.tl`), gespeichert je Flugzeug.
  Unter 50 % kann ein Teil klemmen (`klemmt`), bei 0 % bricht es ab (`bricht`; Klappen über `Zerstoerung.klappeAb`, Beine über die normale Bruch-Warteschlange). `eff()`/`rollen()` geben die Wirkung an die Flugphysik.
  Neustart ersetzt Abgebrochenes, Schäden und Klemmer bleiben bis zur Wartung. `u.log` macht das Replay richtig.
- **Tailerons** (`src/klappen.js` Typ `tail`, `src/planemesh.js`: `neuesTaileron`): schneidet das Höhenleitwerk außerhalb des Rumpfs ab (`ganz: true`), baut vorhandene Höhenruder ein, Achse bei 45 % der Tiefe. `mx` = Roll-Anteil. Löschen setzt das Netz zurück ins Leitwerk.
  Jedes Höhenruder lässt sich auch per Typ-Knopf in ein Taileron umwandeln.
- **Ansicht** (`src/planebau.js`: `ansichtUI`): Ausklapper oben rechts im Bild statt Abschnitt in der Liste.

## v0.39.5 · Flaptracks, Gras doppelt so weit

- **Flaptracks** (`src/klappen.js` Typ `track`): Teil in `m.parts` ohne eigene Achse. `kl` = Kennung der Klappe (`pt.id` der Klappe, vergibt `binden()`), `klappeVon(m, pt)` sucht sie. Fehlt sie: fest am Flügel.
  `kn` = Spitze bleibt am Flügel (Knick an der Klappenachse im Shader, `GLSL_KNICK`, Übergang `KNICK` = 0,3 m), `mx` = Mitgehen in %. `TeilAnim` bekommt die Klappe als dritten Wert und rechnet mit deren Achse, Winkeln und Verschiebungen.
  `src/planemesh.js`: `neuesFlaptrack` (Startform, sucht sich die Klappe mit den wenigsten Flaptracks), `trackNach` (entlang der Klappe schieben, auch beim Duplizieren).
  Schaden: folgt der Klappe je Seite (`ueberlast.js`: `this.an`), ohne feste Spitze bricht es mit ihr ab (`klMesh.an` in `zerstoerung.js`).
- **Gras** (`src/procveg.js`): dritter Ring (Kachel-Art 4, `CS_X`, `SP_X`) von 2× bis 4× Gras-Sichtweite, also 800–1600 m, nur bei Vegetation „Hoch“ und nicht im Map-Editor. 1/7 der Dichte, ein Drittel der Halme, dafür breitere und höhere Büschel (`ringGeo(t, true)`).
  Die Ringe füllen jetzt auch gemalte Wiesen, deren eigenes Gras bei der einfachen Sichtweite endet.

## v0.39.6 · Neuer Standard-Look

- **`stilstd.js`**: `STD_STYLE` = Noahs Export „Standard-Look“ vom 23.12.2026 (aus v0.39.4, ohne `exportiert`/`version`), `STD_STYLE_VER = "0.39.6"`. Jeder Spieler bekommt ihn einmal beim ersten Start und er wird eingeschaltet. Enthält jetzt auch die Wolken-Struktur (`c1Struct` 40, `c2Struct` 25).

## v0.39.9 · Wasser und geschlossene Pflanzendecke

- **`wasserphysik.js`** (neu, `Z.wp`): Streifen je Bauteil (`stk`: r Rumpfscheibe, f Flügel/Höhenleitwerk, s Seitenleitwerk, t Gondel, b Rad). `kraefte()` läuft je Teilschritt aus `flight.schritt` (Auftrieb, Slamming nach Campbell/Weynberg, Reibung, Formwiderstand), Kräfte gehen in `T.fc/T.mc` wie beim Boden, also brechen Teile über dieselben Grenzlasten. Stellwerte in `WAS`.
  Zu hart (`weichV` Sinkrate, `weichG` Verzögerung, `quer` Quertempo) → `Z.weich` → `softbody.js`; dort `sbVorbereiten` (je Bild) und `sbKnoten` (je Teilschritt). Volllaufen: `fluten()` (Türen, Risse `hp`, Ritzen), Wasser je Rumpfstück `T.wasser` in m³. `status`: 1 gleitet, 2 schwimmt, 3 läuft voll, 4 gesunken. Mit „Schadensmodell aus“ schwimmt das Flugzeug, ohne zu brechen oder vollzulaufen.
- **`crashfx.js`**: Teilchen-Arten `tropfen` (gestreckte Tropfen) und `nebel` (weiche Sprites), `Schaum` (Flecken, deren Alter nur aus der Zeit `uT` kommt), Ausstoß über `spritzer`, `gischt`, `saeule` (im Protokoll fürs Replay). Ton: `wasser()`, `platsch()`, `knall(st, "w", k)`.
- **`zerstoerung.js`**: `grund()`/`W2` = Boden oder Wasseroberfläche. Feuerquellen unter Wasser gehen aus. `ertrinken()` für Insassen in untergegangenen Rumpfstücken.
- **`bodendecke.js`** (neu, `veg.decke`): Büschel aus 3 Dreiecken in Bodenfarbe auf Gras, trockenem Gras, Waldboden, Buschland. Stufen mit doppelter Reichweite und doppelter Größe (`QUAL` je Vegetationsqualität), Kacheln mit 32 × 32 Instanzen, `spuren()`/`stellen(tt)` für Schneisen (auch im Replay). Nicht im Map-Editor. Gesperrte Radierer-Felder werden trotzdem bedeckt.
- **`deckmuster.js`** (neu): dasselbe Muster als Shader im Gelände jenseits der letzten Stufe (`DECK_U.uDk`). Flughafen-Flächen nutzen `terrain.matP` ohne Muster.
- `procveg.js`: äußerer Gras-Ring auf 1/12 der Dichte (vorher 1/7), dazwischen liegt jetzt die Bodendecke.

## v0.40 · Ruhige Bodendecke, Leistung, Leistungsanzeige

- **`bodendecke.js`**: Büschel sind über alle Stufen dieselben. Ein grobes Büschel ist über `mix()` immer eines der vier Kinder der nächstfeineren Stufe (gleicher Ort, Farbe, Drehung). `aF.a` = gibt es auch in der nächsten Stufe; die übrigen versinken zwischen 62 und 96 % der Stufe. Größe stufenlos (`deW`), Hang je Stufe überblendet (`aN.xy` → `aG`). Tiefe 0,4 % nach vorn (`gl_Position.z`), damit der Tiefenpuffer in der Ferne eindeutig ist.
- **`deckmuster.js`**: drei feste Zellgrößen, jede blendet über `dFdx/dFdy` aus, sobald sie kleiner als wenige Bildpunkte wird.
- **`buendel.js`** (neu): `Buendel` fasst ferne Instanz-Netze gleicher Geometrie und gleichen Materials zusammen (`procveg.buF` ferne Bäume, `buX` äußerer Gras-Ring, `veg.buB` gemalte Bäume ab 1500 m). `statisch(gruppe)`: Lage der Kinder wird nur beim Einhängen gerechnet. Wer Objekte darin bewegt, muss `gruppe.userData.lage = true` setzen.
- **Gelände** (`terrain.js`): Kacheln mit gröberem Raster werden zu 16 Netzen gebündelt (`buendeln`/`entbuendeln`), im Map-Editor nie.
- **Gras**: ab 150 m ein Dreieck je Halm (`halmGeo`, `grasLod`). Die Ringe schrumpfen mit der Flughöhe (120–350 m), Nahgras ab 220–480 m Höhe (`hoeheF`, `distV`).
- **Material-Prüfung**: Lichter liegen in allen Ebenen (`layers.enableAll`), sonst prüft three.js nach jedem Schatten-Durchgang alle Materialien neu. Neue Lichter bitte ebenso anlegen. Flache durchsichtige Flächen mit `forceSinglePass`.
- **`leistung.js`** (neu): Leistungsanzeige, Taste L (`app.lf`). Schleife in `main.js` ruft `beginn/teil/ende`. Grafikkarte über `EXT_disjoint_timer_query_webgl2`. Einstellungen `leistung` (aus/klein/gross), `leistungM`, `leistungPos`.

## v0.40.1 · Low-Detail-Bäume nur noch als LOD, Tageszeit im Flug

- **Keine `_l`-Arten mehr** (`vegetation.js`): Low-Detail-Modelle sind nur noch LOD. `artVon("pine_l")` = `"pine"`, greift beim Laden (Datei und Browser-Speicher). `gruppenNormal()` stellt Pinsel-Gruppen um und entfernt g7/g8. `MainMap.txt.gz` enthält weiter `_l`-Einträge, das ist gewollt und kein Fehler.
- **LOD-Grenze** `LOD_ENTF` (400 / 1000 / 2500 m), je Pflanze gestreut (`LOD_STREU`, 85–100 %). Material-Arten: `full`, `lod`, `fern`.
- **`procveg.js`**: nahe Kacheln (Art 0) haben je Pflanze zwei Netze mit gemeinsamen Matrizen (`userData.lodP` 1 = normal, 2 = LOD). Fernring-Bäume (Art 2) erscheinen erst ab `fernD` (hinter den dichten Bäumen), dafür Walddichte nah ×1,25. Schatten der Bäume richten sich nach der heutigen Entfernung (800 m).
- **`zeit.js`** (neu): Tageszeit-Knopf im Flug, `settings.efZeit` (Stunden) oder null = Uhrzeit der Karte. Geht nur an die Engine (`eng.setEnv`), `world.env.time` bleibt unverändert.
- **Nacht**: `engine.tagK` (1 Tag, 0 Nacht) dunkelt feste Farben des Looks ab (`style.js` Himmel/Nebel, `stylepost.js` Wolken/Dunst/Höhennebel). Am Tag unverändert.

## v0.41 · Ruhige Ferne, Flaptracks zum Verbinden

- **`bodendecke.js`**: Büschel laufen zwischen `AUS` (900–1700 m) aus, feinste Qualität nur noch 6 Stufen. Weiter weg waren es 20–50 m breite, fast flache Dreiecke, die sich gegenseitig durchschneiden (Flackern 2–7 km). `uDe.w` = Anteil von „Ende“, bei dem alles versunken ist.
- **`deckmuster.js`**: malt ab dort das Muster (kleinste Zelle 11 m). Zellkanten werden über die Bildpunkt-Breite geglättet (`dkZelle` mit d1, d2), harte Kanten flimmern sonst selbst.
- **`flight.js` `nahbereich()`**: vordere Kameragrenze 0,8 bis 6,4 m, je nach Abstand zu Flugzeug und Boden (nur Außenansicht, nicht im Replay oder nach einem Absturz).
- **Flaptracks** (`klappen.js`, `planemesh.js`, `planebau.js`): neues Teil = halber Zylinder (`KANTEN` = 16 Längskanten), fest am Flügel. `tkStart/tkKlick/tkVerbinden` verbinden es mit einer Klappe (`kl`). Bewegung = Klappe minus Klappe in Stellung 0, dadurch verrutscht beim Verbinden nichts. Weggefallen: `kn` (Knick) und `mx` (Mitgehen) bei Flaptracks.
- **Daten**: TESTFLUGZEUG `ef-std-9`, Standard-Look `STD_STYLE_VER` 0.41.

## v0.42 · Militärtransporter

- **`standardflugzeuge.js`**: neuer Eintrag `ef-std-mil-1` „TESTFLUGZEUG MILITÄR“ (hinter TESTFLUGZEUG, weil `STD_PLANES[0]` das Flugzeug für „Zurücksetzen“ ist). Normales Flugzeug-JSON, im Ersteller voll bearbeitbar. Flügel, Höhen- und Seitenleitwerk sind an Klappen und Rudern ausgeschnitten; die Flügelfläche zählt deshalb nur den festen Teil (177 m²), `liftK` 155 gleicht das aus.
- **T-Leitwerk** (`zerstoerung.js`, `softbody.js`): Liegt das Höhenleitwerk über der Mitte des Seitenleitwerks, ist es dessen Kind (`hL`/`hR` < `sl`) und bricht mit ihm ab.

## v0.42.1 · Neuer Stand des Militärtransporters

- **`standardflugzeuge.js`**: TESTFLUGZEUG MILITÄR ist jetzt Noahs eigener Export (`ef-std-mil-2`, ersetzt beim ersten Start das gleichnamige Flugzeug in der Liste). Für den nächsten Stand: neue id, `ersetzt: []` lassen.

## v0.43 · Karriere, Spieler-Hangars, zu Fuß

- **`hangar.js`**: Objekte `sh_klein/sh_mittel/sh_gross` (Reiter „Spieler“ im Map-Editor). Anker = Mitte der Torlinie, Halle bei −z. `HG` = lichte Maße, Preise, Rollweg-Stück. `sync()` legt den eigenen Rollweg an (`road.uid = e.rid`), `andocken()` dreht zum nächsten Rollweg. Laufzeitfelder mit `_` am Eintrag (`_gr` Größe, `_offen`, `_tor`, `_licht`) werden nicht gespeichert. Kollision = Kästen (`kasten`) für Figur, Kamera und Schadensmodell; Boden über `world.ground` (`kind: "halle"`). `HallenLicht` = zwei Strahler mit Schatten plus zwei Punktlichter, wandern zur nächsten Halle mit Licht.
- **`figur.js`, `zufuss.js`**: Figur aus Leaarn; `flight.fuss` steuert Aus-/Einsteigen, Interaktionen (`suche`/`benutzen`), Sitzen, Kamera. `flight.motorAus` = Triebwerke aus, solange man draußen ist; `flight.leer` = kein Flugzeug da.
- **`karriere.js`**: alle Regeln und Zahlen (`ECO`, `MARKT`) und der Spielstand (`KEYS.karriere`), keine Oberfläche. Neues Flugzeug zum Kaufen: Eintrag in `standardflugzeuge.js`, dann id + Preis in `MARKT`.
- **`karriereflug.js`**: `karriereStart(app, o)` baut den Flug aus dem Spielstand; `KarriereFlug` = Aufträge, Laden, Bewertung (`bewerten`), Speichern (`merken`), Absturz. Der Zustand liegt je Flugzeug im Spielstand (`Zustand` bekommt eine `quelle`).
- **`laptop.js`**: Laptop, Tablet (I), Test-Laptop im freien Flug, dazu das CSS (`LAP_CSS`). **`gruenden.js`**: neue Karriere, HUB verlegen, wenn der Hangar auf der Map fehlt.
- **Gras** (`vegetation.js` `grasSetzen`): `pre.grasW` (Halme bis) und `pre.bueW` (Büschel bis) aus dem Style. Standard 1600/1700 m = Stand v0.42.
- **Federung**: `FEDER_K` in `zustand.js`.

## v0.44 · Bolder B-250, Prefabs, Rumpfteile, Parents

- **`flugbau.js`** (neu): Baukasten ohne Three.js. `rumpf`, `fluegel`, `hoehenleitwerk`, `seitenleitwerk`, `turbofan`, `propgondel`, `raeder` bauen Netze aus Maß-Tabellen; Klappen, Ruder, Störklappen und Flaptracks passen genau in die Ausschnitte. `b250()` ist das ganze Flugzeug (wird beim ersten Zugriff gebaut, kein JSON). Der Rumpf hat von 7,4 bis 26 m hinter der Nase denselben Querschnitt mit Schnitten alle 1,55 m (zum Verlängern).
- **`prefabs.js`** (neu): Reiter „Prefabs“. `herausloesen(m, art)` / `einsetzen(m, art, daten, passend)`, Arten rumpf, fluegel, leit, trieb, teil. `ank` am Rumpf = wo Flügel und Leitwerk sitzen. Mitgelieferte in `FERTIG` (aus flugbau.js oder aus den Standard-Flugzeugen), eigene in `KEYS.prefabs`.
- **Rumpfteile** (`klappen.js` Art `body`, `planemesh.js` `neuesRumpfteil`, `koerperTrennen`): eigene Teile in `m.parts`. Im Spiel baut `rumpfGanz(m)` sie in den Rumpf ein (`flight.js`, `masse`, `flugzeugAusModell`), Schaden und Verformung kennen sie also nicht einzeln. Neue Rumpfteile hinten anhängen, die Nummern der Klappen im Zustand hängen an der Reihenfolge.
- **Parents** (`klappen.js` `eltern`, `engEltern`, `kinder`): `pt.pa` bzw. `m.engPa[i]`, ohne Angabe gilt `elternStd`. `planebau.js` nimmt beim Bewegen eines ganzen Teils alle Kinder samt Achsen und Biegepunkten mit (`kinderMerken`, `kinderBewegen`). Ganze gespiegelte Teile skalieren um die Flugzeugmitte.
- **Harkon-400**: Kennung bleibt `ef-std-mil-2` (Karrieren). `flugzeug.js` `harkon()` benennt vorhandene Flugzeuge einmal um und trennt die losen Körper ab, eigene Änderungen bleiben.
- **Hangars**: `HG_MAX` je Flughafenart, `karriere.js` `maxStufe` / `stufePruefen` (zu große Hangars werden zurückgestuft, der Preis kommt zurück). Kleiner Hangar `stub` 32; `sync()` rückt früher gesetzte 10 m zurück.

## v0.45 · Fahrwerksklappen, Miete nach Stunden

- **`luken.js`** (neu): Teil-Art `luke` (Flächen aus Rumpf, Flügel oder Rumpfteil). `lukeBauen`, `lukeAufloesen` (Flächen zurück, Punkte werden wieder verbunden), `lukeNetz` (Dicke), `schachtNetz` (dunkler Raum dahinter; `rumpfGanz` baut ihn in Rumpf bzw. Flügel ein und setzt `sch` auf 0). `LukenLauf` steuert den Ablauf; `flight.js` hält das Fahrwerk an, bis alle Klappen offen sind. Assistent in `planebau.js` (`lkStart`, `lkWeiter`, `lkKlick`), Vorschau des Ablaufs in `tick(dt)`. Replay: ein Wert je Klappe.
- **Flugzeuge**: B-250 ist jetzt Noahs JSON (`ef-std-b250-2`); `alt` am Eintrag nennt frühere Kennungen, `karriere()` stellt Spielstände um. `flugbau.js` bleibt für die Prefabs.
- **Markt**: `MARKT` entsteht aus `STD_PLANES`, Preis aus `schaetzPreis()` (oder `preis` am Eintrag).
- **Miete** (`karriere.js`): `mieten`, `verlaengern`, `mietErstattung`, `mietEnde`, Preis `ECO.miete` × Kaufpreis je Stunde. `karriereflug.js` `mietTick`: Hinweise, Überziehen nur mit laufendem Auftrag (zählt Spielzeit), sonst Rückgabe.
- **Flugzeugliste** (`planeeditor.js` `herkunft`): Vergleich über den Namen mit `STD_PLANES`, `*` = gegenüber dem Spiel geändert.

## v0.46 · Ladebildschirme, Luftaufnahme im Menü, Flugzeugwahl
- `ladebild.js`: `laden(app, { titel, text, bild, machen, max, kuer, nurWeit })`. Zeigt den Ladebildschirm, ruft `machen()` auf und arbeitet dann an der neuen Kameraposition die Warteschlangen ab (Gelände, Modelle, Wald, Pflanzendecke). Danach Shader übersetzen (`renderer.compile`), vier Bilder in alle Richtungen und 30 verdeckte Bilder zum Einlaufen. `max` = harte Zeitgrenze, `kuer` = Zeitgrenze für die Ferne, `nurWeit` = Ladebild nur, wenn die Kamera danach weiter weg steht. Solange `app.lade` gesetzt ist, steht das Spiel still.
- `main.js`: `app.menue()` und `app.flug(opts)` wechseln mit Ladebildschirm, `app.go(...)` bleibt der direkte Wechsel. `app.ready` ist erst fertig, wenn das Hauptmenü geladen ist. Tests: `app.ohneLade = true`.
- `karriereflug.js`: `karriereLaden(app, o)` für Hauptmenü und Gründung; Aktionen am Laptop bauen den Flug weiter ohne Ladebild neu auf, außer es geht an einen anderen Ort (ab 700 m).
- `menu.js`: Werte der Luftaufnahme in `MENU` (Höhe, Uhrzeit, Radius, Tempo, Wolken). `Menu.schoen()` sucht die Stelle mit viel Land und Bergen selbst.
- `startwahl.js`: `flugzeuge: true` zeigt die Flugzeuge mit Seitenansicht (`flugbild.js`) und Startstrecke; die Wahl gilt auch im Flugzeug-Ersteller als aktuelles Flugzeug.

## v0.47 · Rumpf als Eltern von allem, Aussteigen-Taste, Schutzzone, Tastenbelegung, Propeller-Sounds
- `planebau.js` `rumpfMerken`/`kinderBewegen`: ganzer Rumpf bewegt alles mit (Flügel, Leitwerke, Teile, Triebwerke, Fenster, Türen, `wf`, `wr`, `gy`, `brk`). Räder bleiben am Boden, die Beine (`gy`) werden länger. Parent „nichts“ bleibt stehen.
- `zufuss.js`: `blase()` (E am Boden bis 15 km/h) zeigt `.ef-raus` für 3 s, `rausWollen()` hält an und steigt aus. `torHinweis()` zeigt „O“ vor dem geschlossenen eigenen Tor.
- `zerstoerung.js` `sicher()`: `ruhig` gilt im Hangar (bis 54 km/h, `inHangar` in `hangar.js`) und 4 s nach `reset()` (`schutzT`). `unfall` wird in dieser Zeit nicht mehr gesetzt.
- `tasten.js`: Liste für den Reiter „Tastenbelegung“ im Pausenmenü. Neue Taste → dort eintragen.
- `jetsound.js`: Wellenformen `blatt` und `kolben` (PeriodicWave), LFO-Form `blatt`, `lHzM` = LFO-Tempo bei 100 % Schub. Presets `prop`, `prop6`, `kolben`, `stern`. `flugzeug.js` stellt unveränderte alte Propeller-Sounds einmalig um (`v047-prop`).

## v0.48 · Bugklappen getrennt, Horizont, Fluganzeige umschalten
- `luken.js` `lukeNetz`: Punkte auf der Spiegelebene rücken um `SPALT` (6 mm) zur Seite. Der Shader in `klappen.js` erkennt die Seite an `position.x < 0`, Punkte bei genau 0 zählten für beide Hälften zur linken Klappe. Nur bei quer liegendem Scharnier bleibt es eine Klappe.
- `flight.js` `pfd()`: Horizont und Nick-Leiter wandern mit `pitchA`, ohne Querneigung; das Symbol bleibt in der Mitte und dreht mit `bank`.
- `pfdModus(m, neu)`: Taste K, 1 = Fenster, 2 = durchsichtig (`.ef-pfdfrei`), 3 = aus (`.ef-pfdaus`), gespeichert in `settings.efPfd`.

## v0.49 · Harkon-S500, neue Stände von Harkon-400 und B-250, Regionalaufträge
- `harkons500.js` (neu): baut die Harkon-S500 aus dem Baukasten (Vorbild ATR 42-600), samt Fahrwerksklappen über `lukeBauen`. In `standardflugzeuge.js` als `get def()`, Kennung `ef-std-s500-1`. Sobald Noah eine eigene Fassung schickt (Cockpit-Fenster): neue Kennung mit JSON, alte in `alt`.
- `flugbau.js`: Option `nase` (Farbe der Vorderkante bei Flügel und Leitwerken), `verkleidung()` für Rumpfteile mit freiem Verlauf.
- Kennungen: Harkon-400 `ef-std-mil-3`, B-250 `ef-std-b250-3`, die alten stehen in `alt` (Karrieren laufen weiter).
- Feld `vmo` (km/h IAS): Grenze für die Warnung OVERSPEED unter 3.000 m, ohne Angabe wie bisher 0,6 × `vmax`.
- `karriere.js`: `neuerAuftrag(…, reg)`, drei Regionalaufträge je Flughafen (`m.reg`).

## v0.49.6 · Harkon S-300, MAINMAP 0.32, Karriere-Regeln
- `standardflugzeuge.js`: Harkon S-300 (`ef-std-s500-2`, `alt: ef-std-s500-1`, ersetzt „Harkon-S500“ in der Liste) als JSON. `harkons500.js` wird nicht mehr geladen und kann im Repo gelöscht werden. Neues Feld `nurFrei`: Flugzeug fehlt im Markt; `aussortieren()` nimmt es aus laufenden Karrieren (voller Kaufpreis zurück).
- `maps/MainMap.txt.gz` = MAINMAP 0.32 (24,5 MB gepackt). **Die nächste größere Map muss geteilt werden** (`STD_FILE` mit Komma).
- `karriere.js`, Zahlen in `ECO`: `umzug` (Preis nach Art des Ziels), `mietRef`/`mietRep`/`mietStufe` (Reputation zum Mieten = 50 + 12 · log2(Preis / Preis der S-300)), `repKm`, `repPax`, `repOk`, `repTot`, `repUnf`.
- `starts()` = Flugplätze mit Hangar, `umzuege()`/`umziehen()`, `mietDarf()`/`mietNot()` (ohne Flugzeug ist das kleinste immer mietbar), `lohn(m, r)`.
- `zufuss.js`: `blDa()` steuert die Taste „Aussteigen“ (Parkbremse an und unter 0,5 m/s); E lenkt nur noch.

## v0.49.8 · Anschnallzeichen, MAINMAP 0.33
- `karriereflug.js`: `gurt()` (Taste U, Knopf im Auftragsfenster, nur mit Passagieren an Bord), Zustand in `S.auftrag.gurt`. Grenzwerte für die Passagiere in `GURT` (ohne / mit Anschnallzeichen). Sound `sounds/anschnallzeichen.mp3` (Noahs Datei, Stille abgeschnitten).
- Auftragsfenster: Die Entfernung wird einzeln geändert, das Fenster nicht mehr bei jedem Schritt neu gebaut.
- Hauptkarte 0.33 ist gepackt über 25 MB und deshalb in zwei Dateien geteilt: `maps/MainMap.txt.gz` und `maps/MainMap_2.txt.gz` (`STD_FILE`). Beide gehören zusammen.

## v0.49.9 · Autopilot und Triebwerke, Auftragsfenster, Hangar-Flackern
- `zustand.js`: `HEISS_T` 40 s (Schaden), `HEISS_W` 30 s (orange Warnung), `hitze()`, `voll`. `flight.js` `apRegeln`: `apKuehl` hält N1 unter 95 %, bis `hitze()` 0 ist.
- `karriere.js`: `ECO.tot` 175.000, `schwer`/`leicht` entfallen (Versicherung zahlt).
- `karriereflug.js`: Auftragsfenster auch zu Fuß, solange ein Auftrag läuft.
- `hangar.js`: Flächen lagen genau aufeinander. Achtung: `part()` tönt jedes Teil leicht anders, also flackern auch gleichfarbige Überlappungen. Schwelle unter dem Tor ist ein eigenes Netz (`SMAT` mit polygonOffset), weil der Rollweg darunter mit Versatz gezeichnet wird.

## v0.49.91 · Grafik „Gelände“, Laptop-Hänger, Miet-Abrechnung, Flight Cycles
- `settings.terr` (low/mid/high) → `veg.gelaende()`: `decke.aus` (Büschel und Fernmuster), `world.update` setzt `terrain.feinR` = 16 km bei „Hoch“. `terrain.js` `feinUm()`: feines Raster je Gruppe (4 × 4 Blöcke), Bündel je Gruppe (`bund[g]`), Warteschlange nach Entfernung sortiert.
- `karriere.js` `fest()`/`strecke()`: Kapazität und Startstrecke je Typ einmal ausrechnen. Nie `flugDef()` in Schleifen aufrufen, es kopiert das ganze Modell.
- `mietAbrechnung(f)`, `ECO.mietTank` 25 %.
- Flight Cycles: `S.stat.zy` (gesamt), `S.serie` (seit dem letzten Unfall), `f.zy` (Flugzeug); `zyklus(f)` nach mindestens 60 s in der Luft. `ECO.mietZyk` für Flugzeuge über dem 1,5-fachen Referenzpreis.

## v0.52 · Multiplayer (v0.50 bis v0.52 zusammen)
- `netz.js` (neu): Verbindung, gleiche Technik wie `rivals/src/net.js`. Änderungen in beiden Dateien machen. Test mit eigenen Servern: `window.EFNET`.
- `multiplayer.js` (neu): `MP` (eine Sitzung, überlebt den Umbau des Flugs: `anKF`/`abKF`), `Anderer` (Flugzeug, Figur, Ton, Namensschild), Nachrichten siehe Kopf der Datei. `MAX` = Spieler je Lobby.
- Gast: `MP.gast` = `{ hub, stufe, firma, name }`. `KarriereFlug.halle` = Hangar des Hosts, `eigen` = eigener, `hub` = wo man sich aufhält. Das eigene Flugzeug ist nur da, wenn `ort.w === "lage"`; geholt mit `ort.soll` ("halle", Nummer des Parkplatzes, "vor") und `ort.gast` (Rückweg kostenlos).
- Auftragsliste beim Gast: `K.NETZ.gast.liste()`; Annehmen fragt den Host (`will`/`darf`). Ablauf wird als Restzeit übertragen.
- `flight.js`: `menuAuf` statt `paused` prüfen, wenn es um das Menü geht. Im Multiplayer hält `pause()` die Welt nicht an.
- `karriere.js` `linien()`: zwei Ziele je Flughafen mit je vier Aufträgen (`m.ln`).
- `Flight.reset()`: Start so hoch, dass auf schrägem Boden kein Rad im Boden steckt.
- Als Nächstes (v0.53): ein Flugzeug zusammen, Pilot und Co-Pilot. Wer steuert, rechnet.
- Uhr: `MP.sz` (geglättet, läuft im Bildtakt) ist Zeitstempel beim Senden und Abspielzeit beim Empfänger. Nicht durch `performance.now()` ersetzen, sonst ruckelt das andere Flugzeug.

## v0.52.1 · Flugzeug des Gasts
- `MP.holen(art, f, start)`: art "halle" | "platz" | "auto". `ortBeimHost()` prüft Platz und Größe. Nach Mieten und Kaufen ruft `laptop.js` "auto" auf.
- `MP.hinweis()` steht oben in Aufträge, Hangar, Markt, solange das Flugzeug zu Hause ist. Knöpfe: `data-mph` (Ort), `data-mpi` (Flugzeug).
- Zu Besuch gibt es kein "bereitstellen / herholen" zum eigenen HUB, sonst verschwindet das Flugzeug aus der Welt des Hosts.

## v0.53 · Zu zweit in einem Flugzeug
- `mitflug.js` (neu): `MP.mf`. Rollen "halter" (Besitzer) und "co". Nachrichten und Übergabe-Nummer `ep` stehen im Kopf der Datei.
- Wer steuert, rechnet die Physik. Beim anderen ruft `flight.js` `mf.folgen()` statt `schritt()` auf. Neue Bedienung im Flug: `if (MP.mf.befehl("…")) return;` an den Anfang, sonst wirkt sie beim Mitfliegenden nicht.
- Co-Pilot: `KarriereFlug.mit` gesetzt, `kf.f` ist null. Auftrag immer über `kf.auftrag` lesen (eigener oder der des Halters), nie direkt `S.auftrag`.
- Das Nachrichtenfeld `w` ist für den Absender reserviert.
- Unfall: `K.unfall(…, mit)` beim Halter, `K.unfallCo()` beim Co-Piloten. Opferzahl kommt vom Halter ("ur").

## v0.54 · Drei neue Flugzeuge, neue Mietstaffel, kein Standbild beim Einsteigen
- **Neue Flugzeuge** (`bauplaene.js`, gebaut mit `flugbau.js`): Harkon S-50 (Vorbild Cessna Caravan), Bolder B-450 (Boeing 757-200), Bolder Buffalo T-II (Boeing C-17). Cockpitscheiben fehlen mit Absicht, die baut Noah. Kommt ein Export von ihm: Eintrag in `standardflugzeuge.js` durch die JSON ersetzen, neue `id`, alte in `alt`.
- **Festes Fahrwerk**: `mdl.fest` (Schalter im Flugzeug-Ersteller), `mdl.bd` = Dicke der Beine, `mdl.auge` = Platz der Cockpit-Kamera.
- **Mieten**: `ECO.mietRep` (von, bis) und `ECO.mietZyk` (für das teuerste). `rang()` ordnet jedes Flugzeug nach Kaufpreis ein, neue Flugzeuge brauchen keine eigenen Zahlen.
- **Aufträge**: `gr: "mini"` (4 bis 12 Personen, bis 1,2 t, ohne Mindest-Ruf) und `gr: "schwer"` (150 bis 200 Personen, 35 bis 75 t, nur zwischen Pisten ab 1.800 m).
- **Shader behalten** (`engine.js`): `behalten()` verhindert, dass three.js Shader beim Neuaufbau eines Flugs wegwirft; `shader()` übersetzt alles vorab. `ladebild.js`: Der kurze Weg (`nurWeit`) zeigt das Ladebild jetzt zuerst; ein weiterer Umbau währenddessen wartet in `app.ladeNach`.
- **Rumpffestigkeit** (`hull`, 25 bis 400 %): wirkt in `zerstoerung.js` (`huelle`) und `softbody.js` (`hf`), nie auf Flugwerte. Harkon S-300 ab Werk 150 %, S-50 200 %.
- **Autopilot**: Höhenregelung wird mit dem Tempo sanfter.

## v0.55 · Bolder R-50, Brior E-90, Harkon HL-8
- **Neue Flugzeuge** in `bauplaene.js`: R-50 (Vorbild CRJ700), E-90 (Embraer 190), HL-8 (Airbus A350-900). Cockpitscheiben fehlen mit Absicht, die baut Noah. Export von ihm einbauen wie bei v0.54.
- **Werkzeuge** in `bauplaene.js`: `einfaerben(N, fn, P)` teilt Flächen an einer Farbkante sauber, `linie()` ist die weiche Kurve dazu, `anbauen()` hängt ein Netz fest an ein Hauptteil.
- **Hecktriebwerke**: `mdl.engPa: ["body"]`. `zerstoerung.js` hängt sie jetzt an den Rumpf statt an den Flügel.
- **Preise**: HL-8 mit festem `preis` 42 Mio, damit die Buffalo das teuerste Flugzeug bleibt und alle bisherigen Mietwerte gleich bleiben. `mietZyk()` rundet unter 13 genau, darüber auf 5.
- **Aufträge**: `gr: "voll"` = 220 bis 345 Personen zwischen Pisten ab 1.800 m, zwei je Flughafen.

## v0.56 · Lobby ohne Umzug, Live-Kamera, PAPI, ein Fenster für Zustand und Schaden
- **Unfall in der Karriere** (`karriereflug.js`, `unfallTick`): Abrechnung erst bei `fl.crashed` oder `Z.unfall && Z.halt`. `Z.unfall` allein heißt nur: Etwas ist abgebrochen, der Flug läuft weiter. Abgebrochene Teile stehen in `f.ab` und fehlen nach dem Neuladen wieder. Zu zweit: Nachricht `br` (Teil), `cr` mit `h: 1` = beschädigt gelandet.
- **Lobby**: Beitreten baut nichts mehr um. `MP.hallen()` stellt Größe, Schild und Zugang der Hangars aller Spieler ein (je HUB), `hl` trägt den HUB in `a`. `kf.halle` ist immer der eigene Hangar. `MP.gast` heißt nur noch „ich bin nicht der Host“.
- **`teleport.js`** (neu): `MP.tp`, Nachricht `tp`. **`zuschauen.js`** (neu): `fl.zs`, ersetzt im Multiplayer das Replay; `STUMM` hält die Tasten vom eigenen Flugzeug fern.
- **`bahnlichter.js`** (neu): Randlichter und PAPI in der Marker-Ebene. `platz()` sucht den Platz selbst. Zielpunkt = Anflug-Tore aus `atc.js` (401 m hinter der Schwelle). Farbe nach der Lage des Flugzeugs, nicht der Kamera.
- **Fenster**: `verschiebbar(P, kopf, key, zu)` setzt das × selbst. Schaden steht in `.ef-zspan` (`Z.schadenHtml()`), `.ef-scpan` gibt es nicht mehr.
- **Flugzeuge**: `d.std` = Kennung der mitgelieferten Fassung (für „Zurücksetzen“), `stdZu(id)`, Rückfall `STD_BASIS`. TESTFLUGZEUG ist gelöscht.

## v0.57 · Noahs überarbeitete Flugzeuge
- **`standardflugzeuge.js`**: S-50, B-450, Buffalo, R-50 und HL-8 sind jetzt Noahs Exporte (Kennung …-2, die alte in `alt`), Zahlen auf 4 Stellen gerundet. Nur die E-90 kommt noch aus `bauplaene.js`.
- **Sound**: In den JSON von Buffalo und HL-8 fehlte der Klang, der in den mitgeschickten WAV steckt. Angenähert: Buffalo = B-450 mit `vol` 1.35, HL-8 = R-50 mit `cut` 5000, `cutMax` 18000. Kommt ein neuer Export mit `snd`, den nehmen.
- **`flight.js` `augeAuto()`**: Cockpit-Blick ohne `mdl.auge` liegt nie unter der Dachlinie.

## v0.58 · Brior E-90 und Bolder B-450
- **`standardflugzeuge.js`**: E-90 (`ef-std-e90-2`) und B-450 (`ef-std-b450-3`) sind Noahs neue Exporte, die alten Kennungen stehen in `alt`. `bauplaene.js` wird für die Flugzeuge nicht mehr gebraucht.
- **Sound der E-90**: In der JSON stand `snd: null`, der Klang ist nach der mitgeschickten WAV angenähert. Kommt ein Export mit `snd`, den nehmen.

## v0.59 · Hauptkarte auf neuen Geräten
- **Ursache**: `loadStandard` sprang bei jedem Downloadfehler still auf `world.testflaeche()` um, und `main.js` speicherte sie mit der Kennung der Hauptkarte. `savedIsCurrent` hielt sie danach für aktuell, das Gerät holte die Map nie wieder.
- **`sceneio.js`**: `holeDatei` (bis zu 4 Versuche, 30 s ohne Daten = Abbruch, gzip wird am Inhalt erkannt). `loadStandard` gibt bei Fehler `false` zurück und lässt die Welt in Ruhe, Grund in `status.grund`. Gespeicherte „Testfläche 24 km“ ohne `ed` gilt nicht mehr als Hauptkarte. Die Adresse der Map hängt am Stand (`STD_NAME`), nicht am Update: **Bei jeder neuen Map `STD_NAME` ändern**.
- **`ladebild.js`**: `holt()` = Fortschritt in MB, `fehler()` = Meldung mit „Nochmal versuchen“.

## v0.59.1 · Tasten X und C getauscht
- `flight.js`, `mitflug.js`, `tasten.js`: `KeyC` = weniger Schub / Umkehrschub, `KeyX` = Kamera Cockpit / außen.

## v0.60 · Karriere-Spielstand exportieren und laden

- `src/spielstand.js` (neu): Datei `EuroFly_Karriere_<Firma>_<Datum>_<Zeit>.json` mit `{ eurofly:"karriere", f, spiel, t, p, s }`. `p` ist eine Prüfsumme über `s` (erkennt Schäden, kein Schutz vor Schummeln). `f` erhöhen, wenn sich das Format unverträglich ändert.
- `karriere.js`: `einsetzen(s)` speichert den Stand und liest ihn über `karriere()` neu ein, damit alte Stände umgestellt werden.
- Exportieren: Hauptmenü und Reiter „Karriere“ (Laptop, Tablet). Laden nur im Hauptmenü.
- Nicht enthalten: eigene Flugzeuge aus dem Ersteller, eigene Maps, Einstellungen.

## v0.61 · Ansprüche, empfindliche Ware, Wetterwechsel, faire Aufträge

- **Notlandung** (`zerstoerung.js`, `ernst()`): Steht das Flugzeug nach einer Berührung (`unfall`), kommt der Bericht nur noch, wenn wirklich etwas Ernstes war (Teil ab, Rumpf unter 85 %, Teil unter 50 %, Schwerverletzte, Feuer, Wasser, Fahrwerk nicht draußen). Sonst wird `unfall` zurückgesetzt.
- **Aufträge** (`karriere.js`, `boerse()`): je Ziel ein Regionalauftrag und je ein Mini-Auftrag für Passagiere und Fracht, auch zu Pisten unter 1.000 m. Gemischte Aufträge gehen über `seltenstes()` an das Ziel mit den wenigsten.
- **Ansprüche und Ware**: `ANSPRUCH`, `WARE`, `regeln(m)`, `heil(m)` in `karriere.js`; Auftragsfelder `an` und `em`. Fracht zahlt den heilen Anteil, bei 100 % plus `WARE.bonus`.
- **Reifen und Bremsen**: fester Preis (`ECO.anteil`). Ausnahme ist die Rückgabe eines Mietflugzeugs (`mietAbrechnung`): dort zählt weiter nur die Abnutzung.
- **Wetter** (`wetterlauf.js`, neu): Wechsel alle 32 bis 55 min, Dauer 4 bis 7 min, gespeichert in `settings.efLauf`. Gebietsweiser Wind: `wind.js`, `region()`, nur mit `W.reg`. Im Multiplayer rechnet der Host.

## v0.61.1 · Autopilot in Teilen, Maussteuerung, Board-Service, Flugabrechnung, Landegebühren

- **Kompass**: Osten ist −X (auf der Karte rechts), Kurs = `atan2(-x, z)` (`airport.js` `hdgOf`, `flight.js`, `wind.js`). Vorher waren Ost und West vertauscht. Interne Winkel (`hdg` in rad beim Hinstellen) sind weiter `atan2(x, z)`.
- **Autopilot**: `ap.m` = was er hält (1 Tempo, 2 Kurs, 4 Höhe), `ap.sm` = wo ein Wert gesetzt ist; `ap.on` und `ap.set` meinen alles. `apSetze(m)`, `apAus(m)`.
- **`maus.js`** (neu): Maussteuerung, gemerkt in `settings.efMaus`. Teile, die der Autopilot hält, lässt sie in Ruhe.
- **`landung.js`** (neu): erkennt Landung und Go-around, meldet `gelandet`, `durchgestartet`, `abgeflogen` an `atc.js` (Parkplatz) und `karriereflug.js` (Gebühr). Grenzwerte in `G`.
- **Gebühren** (`karriere.js`): `landeGeb(f)`; während eines Auftrags in `auftrag.geb` gesammelt und bei der Abrechnung gebucht.
- **Board-Service** (`karriere.js` `SERVICE`): Auftragsfelder `bs`, `bsK` (Personal), `bsE` (verdient), `bsT` (Verkaufszeit in min), `bsX` (von Hand aus), `bsL` (letzter Verkauf).
- **Flugabrechnung**: `karriereflug.js` `abrHtml()`. Kerosin ist der Verbrauch seit der Annahme zum zuletzt bezahlten Preis (`lv`, `le`).

## v0.62 · Autopilot ohne Strömungsabriss

- `flight.js` `apRegeln()`: Höhe über Steig- und Sinkrate, Grenzen in `AP` (oben in der Datei). Tempo geht vor Höhe, gemessen am echten Abrisstempo `vsE` (Gewicht, Klappen, Kurve). Vorher galt der alte feste Wert `d.vr`.
- `alphaGrenze()`: begrenzt das Ziehen nahe am Abrisswinkel, auch für `maus.js`.

## v0.64 · Innenräume, Cockpit, Lackier-Studio

- **`innenbau.js`** (neu): `aufteilung(d)` rechnet aus dem Modell Boden, Sitze, Gänge, Türen, Frachtplätze und Laufwege (`lauf`, `wegHoehe`). `kabineBauen(A)` macht daraus Netze. Arten: `pax`, `klein` (kein Gang), `truppe` (Klappsitze längs), `fracht` (`seats` = 0). Sitze nebeneinander nach Kabinenbreite, Tabelle `BLOECKE`.
- **`cockpit.js`** (neu): Hülle aus den Rumpfflächen, Scheiben sind Flächen mit `t: "win"`. Jedes Modul (`MODULE`) ist eine eigene Gruppe, Änderungen aus `def.inn.cp[id] = { p, r, s, aus }`. Bildschirme: eine Zeichenfläche (`Schirme`).
- **`innenbild.js`** (neu): eigene Szene mit eigener Kamera, gezeichnet nach dem Bild der Welt (`engine.js`, `eng.innen`). Wo ein Fenster ist, bleibt die Welt stehen. Darum zeichnet `innenraum.js` (`vor()`, `seiten()`) die Außenhaut von innen nicht mit.
- **`innenraum.js`** (neu): `F.inn`. Kameras 0 außen, 1 innen, 2 frei; Sitz und Kamera verstellen, laufen, Personal, Licht, Rauschen. Einstellungen: `efSitz`, `efFrei`, `efLichtI`, `efEgoHud`.
- **`cockpiteditor.js`** (neu): Reiter „Cockpit“ im Flugzeug-Ersteller. In der Karriere gilt `def.inn` des Flugzeugs mit derselben Kennung (`std`) aus der Liste.
- **`livery.js`**, **`liveryui.js`** (neu): Objekte in der Seitenansicht (x = Nase bis Heck, 0 bis 1), als Projektion über eigene Materialkopien. Karriere: `S.liv` und `f.liv`, freier Flug: `settings.efLiv`. Multiplayer: Nachricht `liv`.
- **Auftrag abbrechen** (`karriere.js` `ausweichen()`, `karriereflug.js` `umleiten()`, `umgeleitet()`): Auftragsfeld `umw`, das alte Ziel steht in `bz`. Kostet `UMWEG` Reputation, keine Vertragsstrafe.
- **Wetterfilter** (`minimap.js` `wetter()`): Werte aus `wind.js` `karte()`. `region()` liefert jetzt auch `t` (Turbulenz des Gebiets), nur mit wechselndem Wetter.
- Tasten: Z = Sitz oder freie Kamera, Y = Autopilot (nach Beschriftung, nicht nach Lage).

## v0.64.1 · Sonne und Schatten im Flugzeug, Schilder an den Hebeln

- **`innenlicht.js`** (neu): `InnenLicht` gehört zu `InnenBild` (`B.L`). Zwei Tiefenbilder je Bild: die Sonne (`karte()`, parallel, eng um den sichtbaren Teil) und das Himmelslicht aus der Frontscheibe (`himmel()`, nur im Cockpit). Beide werden im Material ausgewertet (`patch()`), nicht über die Schatten von three.js.
- Schattenwerfer liegen auf Ebene 5: alles in der Innenraum-Szene ohne Glas, dazu die Außenhaut mit Flügeln (`huelleNetz()`). Der eigene Kopf ist unsichtbar, wirft aber Schatten (`L.zeig`).
- Weichheit nach Abstand zum Gegenstand (`SONNE_R`), Auflösung und Anzahl der Proben nach Schatten-Stufe in `STUFE`. Schatten „Aus“ = Licht wie in v0.64.
- **`innenraum.js` `sonne()`**: Farbe und Stärke aus `eng.sun`, dazu Wolken (`style.wetter`), Berge und Häuser (`eng.occluder`) und Halle (`eng.innenK`). `innenbild.js` `sonnig()` mischt Tageslicht und Lampen.
- **Schilder** (`innenraum.js` `schild()`, `wert()`, `merkeHebel()`): Name beim Drüberfahren, live beim Betätigen. Änderungen des Autopiloten zeigen kein Schild.
- Der Cockpit-Editor benutzt weiter das gleichmäßige Licht ohne Sonne.

## v0.65 · Service von Hand, Landebahn-Linie

- **`service.js`** (neu): `Handservice` hängt am Innenraum (`I.sv`). Waren und Preise in `SORTEN`, Modelle in `MACH`. Wer was will (`wunsch`) und bestellt (`bestellung`), wird aus Auftragsnummer, Sitz und Sorte gerechnet, darum sehen beide Spieler dasselbe ohne Übertragung.
- **Geld**: `karriere.js` `HAND` und `handBonus()`. Preis der Waren plus 80 bis 150 % der Rate des Personals (`serviceRate`) für die Zeit seit dem letzten Gast. Das Personal verkauft nebenher weiter. Neue Auftragsfelder: `bsS` (bedient: Sitz × 3 + Sorte), `bsH` (Einnahmen von Hand, in `bsE` enthalten), `bsG` (Anzahl Gäste).
- **Multiplayer** (`mitflug.js`): Nachricht `sv` = Gast bedient (Geld bucht der Halter), `geh` = der andere läuft oder sitzt (10×/s), gezeichnet in `innenraum.js` `partner()`. In `lohn` steckt mit `h` der Anteil von Hand, den bekommt auch der Co-Pilot. An jemanden, der gerade läuft, lässt sich das Steuer nicht übergeben.
- **`pistenlinie.js`** (neu): `PistenLinie` (`I.pl`), SVG über dem Bild, Einstellung `efPLin`, Taste 1. Piste: Landeerlaubnis, sonst Ziel des Auftrags, sonst nächster Flughafen.
- `wagenNetz(o)` in `innenbau.js`: `leer` = ohne Flaschen, `f` = Farbe der Sorte.

## v0.66 · Großaufträge, Wiedererkennung, teurere Miete

- **`gross.js`** (neu): Zahlen in `GROSS` (höchstens 3 Verträge, 1 bis 10 Flüge, 25 bis 50 % über dem Einzelauftrag, Signing-Bonus 5 bis 15 %). Angebote `S.ga`, Verträge `S.gv`. Die Uhr (`tick`) zählt Spielzeit, keine echte Zeit.
- **Flug**: bleibt ein normaler `S.auftrag`. `plan()` rechnet aus, was mitfliegt, `einladen()` schreibt `v0`/`g0` (Einzelauftrag), `vv` (Großauftrag), `vw` (Lackierung), `gv` (Vertrag). `m.n`/`m.t` ist danach alles an Bord. `vt` = Flug nur für den Großauftrag. `zurueck()` macht das Einladen rückgängig, `abliefern()` schreibt gut und zahlt bei Abschluss aus. Fracht zählt nur, soweit sie heil ist.
- **Co-Pilot**: bekommt pro Flug den Anteil am Großauftrag, der mitgeflogen ist (`vg.ant` in `lohn`).
- **Lackierung**: `LACK` 15 %, `bunt(f)` (eigenes Flugzeug, Livery mit Farbe oder Ebenen). Mietflugzeuge: gesperrt in `liveryui.js`.
- **Miete**: `ECO.miete` 0,015 (vorher 0,012).

## v0.67 · Größere Karte, Gebietswetter, versteckter Zustand, Versicherungen

- **`gebiet.js`** (neu): `feld(x,z)` −1…1, Gebiete von rund 50 km, wandern mit 8 m/s, echte Zeit (online gleich). Wird benutzt von `stylepost.js` (Wolken), `wetter.js`, `wind.js` `region()` und `minimap.js`. Nur aktiv, wenn Wetter und Wind sich von selbst ändern.
- **`welt.js`**: `RASTER` 8, `ERSTE` −1. Alte Kacheln behalten Nummer (0–4) und Lage, neu sind −1, 5 und 6. Die Mitte der Welt ist `ox/oz`.
- **Bäume** (`procveg.js`, `vegetation.js`): nah und fern aus denselben 36-m-Zellen, ferne Bäume sind eine Teilmenge der nahen.
- **`terrain.js`** Ebene 9 `ASPHALT`, harter Boden in `world.js`. Feine Kanten nur im Umriss eines Flughafens, sonst 48-m-Zellen.
- **`planemesh.js`**: `PAAR_X`, Bugräder als Paar an einem Bein.
- **`zustand.js`**: `tank`, `pump[]`, `verbrauch`, `leck`, `pumpF`; Triebwerksverschleiß × 0,25.
- **`karriere.js`**: Checks `ECO.checks` sind nur Analyse, Ergebnis in `f.bef`, `SICHT` = immer sichtbare Teile, `pflicht` 50. `VERS` = Versicherungen je Spielstunde (Anteil vom Kaufpreis, `sb` Selbstbeteiligung), am Flugzeug `vs`, `vr` (Restsekunden), `va` (verlängern). `groesse()` verbindet Auftragsgröße mit Reputation. `ECO.miete` 0,0165.
- **`grafik.js`** (neu): Grafikeinstellungen für Hauptmenü und Pause. **`abdruecke.js`** (neu): Reifenspuren, Furchen, Einstellung `spuren`, gespeichert je Karriere.
- **`stilstd.js`**: neuer Standard-Look, `STD_STYLE_VER` 0.67.

## v0.68 · Gelände mit 24-m-Raster, neue Erosion

- **`terrain.js`**: volle Kacheln haben 1024 × 1024 Zellen (`fk` = 2 = Schrittweite des alten 48-m-Rasters). `hochrechnen()` macht aus jedem 48-m-Stand das 24-m-Raster, die Zwischenpunkte liegen genau auf den alten Dreiecken.
- **Detailgrad**: `det` je Block (1,5 km) = zeigt Formen, die im 48-m-Raster fehlen würden (`detNeu`). `lod()` gibt nur diesen Blöcken in der Nähe (`feinN`: 6 km, Grafik hoch 10 km, niedrig 3,5 km, Editor 7 bis 14 km) das volle Raster. `naht4()`: Kanten zu gröberen Nachbarn folgen deren Linie, auch über Kacheln hinweg.
- **Speichern**: `h`/`p` sind weiter das 48-m-Raster, `fh`/`fp` nur der Unterschied im 24-m-Raster (fehlen, wenn nichts fein geformt ist).
- **`pinsel.js`** (neu): `formen()` und `erosion()` auf einem Ausschnitt. `welt.js` schneidet ihn über alle Kacheln (`fenster`, `einsetzen`) und legt beim Anheben leere Kacheln an (`anlegen`).
- **Erosion**: Einzugsgebiet je Punkt, Einschneiden, Hangrutsch, Ablagerung, in drei Größen (96, 48, 24 m).
- **Pinseln**: `gelaendeRect()` merkt Blöcke nur vor (`eil`), `pump()` baut sie. Flughafen-Flächen folgen alle 0,3 s (`pfNach`).
- **`world.js` `carveVor()`**: 256-m-Felder mit Straßen, Kreuzungen und Gebäuden; nur dort wird die Einbettung gerechnet.
- Einzelnes Gelände heißt im Stand jetzt `i: -99` (−1 ist seit v0.67 eine echte Kachel).

## v0.70 · Volumetrische Wolken, Wolken-Editor, Regen, MAINMAP 0.4

- **`wolken.js`** (neu): `Wolken3D.zeichne()` läuft vor der Farbe in `stylepost.js`. Durchgänge: Wetterkarte (512², 164 km), Schattenkarte (84 km, jedes 3. Bild), Werte an der Kamera (`info`: Nebel, Sonne, Regen), Marsch in kleinerer Auflösung (`STUFEN`: höchstens 540 oder 760 Zeilen), Sammeln über mehrere Bilder.
- **Regler**: `FELDER` in `wolken.js` ist die einzige Liste (Name, Grenzen, Standard). `WK_STD` = Standard. Neue Werte von Noah dort eintragen und `WK_VER` erhöhen, dann gelten sie einmal für alle neu.
- **Wetter → Wolken**: `menge`, `dichte`, `dicke`, `struktur` aus dem Wetter-Fenster kommen als `roh` durch (`wetter.js` `wolkenWerte`). Die Regler geben den Look vor, das Wetter verändert ihn. Gebiete wie bisher aus `gebiet.js`, Zug nach gemeinsamer Uhr (`EPOCHE`), damit im Multiplayer alle dieselben Wolken sehen.
- **Einsetzen**: `VOLUMEN` in `stylepost.js`. Alles näher als 400 m (Flugzeug) wird beim Marsch übersprungen und bekommt nur den Nebel an der Kamera, daher saubere Kanten. `WMIX` setzt die Wolken nach den Pinsel-Effekten noch einmal klar ein.
- **Schatten im Licht**: `WK_DECL`/`WK_LICHT` in `patchMat` (`style.js`) nehmen das direkte Sonnenlicht weg, `uSchF` färbt.
- **`regen.js`** (neu): Tropfen und Ton. **`wolkenui.js`** (neu): `WolkenEditor` (Fenster) und `WolkenModus` (Hauptmenü).
- **Grafik**: `settings.wolken` low, mid, high. Startwert nach Grafikkarte (`wolkenStart` in `grafik.js`). Map-Editor und Flugzeug-Ersteller nutzen immer das einfache System (`wkAus`).
- **Map**: `MainMap.txt.gz`, `MainMap_2.txt.gz`, `MainMap_3.txt.gz` (zusammen eine Datei, geteilt wegen 25 MB). Versionen der Map zählen jetzt als Kommazahl (0.4 ist neuer als 0.33).

## v0.71 · Spiegelung im Wasser, Grafik-Presets, Grafik-Editor, versteckte Editoren

- **`spiegel.js`** (neu): Spiegelung im Wasser. 1. `Spiegel.landschaft()` zeichnet vor dem Bild ausgewählte Teile der Szene (`world.spiegelWelt()`) klein für die gespiegelte Kamera. 2. `Wolken3D.spiegel()` (`wolken.js`) rechnet dieselben Wolken für diese Kamera. 3. Durchgang `SPIEGELN` in `stylepost.js` setzt Himmel, Wolken und Landschaft ein. Das Wasser schreibt dafür 1 − Spiegelstärke in den Alphakanal (`uSp` in `wasser.js`). Eine Occlusion Query am Wassernetz schaltet alles ab, wenn kein Wasser im Bild ist. Nicht in Map-Editor und Flugzeug-Ersteller (`wkAus`).
- **`grafikwerte.js`** (neu): einzige Tabelle aller Grafikwerte (`GF_FELDER`) mit den drei Stufen (`GF_STD`). `GQ` = geltende Werte, alle anderen Dateien lesen nur daraus. Neue Standardwerte aus Noahs Export hier eintragen und `GF_VER` hochsetzen.
- **`grafik.js`**: Spieler wählen `settings.grafik` (low, mid, high). `grafikAnwenden()` verteilt die Werte. Eigene Presets liegen in `eurofly-grafik-v1`.
- **`grafikui.js`** (neu): `GrafikEditor` (Fenster) und `GrafikModus` (freie Kamera, sechs Blicke). Export `EuroFly_Grafik.json` mit allen drei Stufen. „Im Flug testen“ öffnet das Fenster über einem Flug (`app.ged`).
- **Editoren**: nur noch hinter dem Knopf oben rechts im Hauptmenü (`.ef-edk`). `edKnoepfe()` in `core.js` zeigt die Editor-Knöpfe auch im Spiel (Wetter-Fenster, Replay, Pausenmenü).
- **Wolken**: Standard = Noahs Export vom 31.12. (`WK_VER` 0.71). Gras-Distanz und Büschel-Distanz sind vom Style-Editor in die Grafik-Tabelle gezogen.
- **Map**: MAINMAP 0.5 (12 Flughäfen), sechs Dateien `MAINMAP_05_1…6.txt.gz` je rund 7,5 MB. Ein Upload auf GitHub soll zusammen unter 30 MB bleiben (46 MB wurden abgelehnt), darum zwei Uploads: erst Map-Teile, dann der Rest. Die alten `MainMap*.txt.gz` werden nicht mehr geladen.

## v0.72 · Stabilität und Leistung

- `shaderwache.js` (neu): sitzt vor `renderer.renderBufferDirect`. Im Ladebild zeichnet `ladebild.js` Probebilder in vier Richtungen, sammelt alle fehlenden Programme (auch Schatten, Wolken, Spiegelung, Regen, Nachbearbeitung) und wartet darauf (höchstens 60 s). Im Spiel werden Materialien, die neu in die Szene kommen, im Hintergrund übersetzt und erst gezeichnet, wenn sie fertig sind. Braucht `KHR_parallel_shader_compile`; ohne die Erweiterung läuft alles wie vorher. `engine.probeEnde()` setzt danach zurück, was in Probebildern unvollständig war.
- `style.js` `einer(o, m)`: erweitert ein einzelnes Material, bevor es zum ersten Mal übersetzt wird (vorher wurden neue Materialien zweimal übersetzt).
- `vegetation.js`: Schwanken im Wind ist ein Uniform, gleich gebaute Pflanzen teilen sich einen Shader.
- Büros: `bueroform.js` (erzeugt) und `assets/haeuser/buero/Buero_LOD.webp` enthalten die Hüllen der 20 Modelle (13 bis 66 Flächen, ein Material). `bauten.js` zeigt bis `bueroV` das volle Modell, bis `bueroW` die Hülle. Maße ohne Antenne aus `BF[i].b`. Ändert sich ein Büromodell, müssen Bild und `bueroform.js` neu erzeugt werden.
- Grafik-Tabelle: `bueroV` (250/400/600 m) ersetzt `bueroN`.
- `veglod.js` `steinFarbe()`: Stein- und Felsen-LOD bekommen die mittlere Farbe des normalen Modells.

## v0.73 · Körnchen auf dem Wasser, Wolken von unten

- `stylepost.js`: Kanten-Effekte (Comic, Umrisse) lasen Rauschen der Tiefe als Flächenknicke. `vPos()` rechnet relativ zur Kamera und über 1 − Tiefe, `dRau()` schätzt den Fehler, `nSt()` nimmt dann weiter entfernte Proben, `nOk()` blendet die Normalen-Kanten aus, wo sie nichts mehr taugen.
- `flight.js` `flugAbstand()`: Die vordere Bildgrenze richtet sich nach dem Abstand zum Quader um das Flugzeug statt zu einer Kugel und rückt dadurch früher vor.
- `wolken.js`: `buN` = Beulen der Unterseite (große aus der Form, kleine aus `tFein`), sie verschieben die Unterkante und steuern das durchscheinende Licht (Regler `durch`, uLj.w). Helligkeit nach der Wolkendicke darüber: 1 / (1 + 0,09 · Tau).

## v0.73.1 · Ein Schadensfall je Stunde, Horizont hinter Wolken

- `karriere.js`: `f.vg` = Sekunden Spielzeit, bis die Versicherung dieses Flugzeugs wieder zahlt (`VERS_SPERRE` = 3600). Gesetzt in `unfall()`, sobald die Versicherung gezahlt hat, läuft in `versTick()`. Kündigen, Wechseln und das Ersatzflugzeug behalten den Wert.
- `wolken.js` MARSCH: Regen und Lichtstrahlen hinter dem mittleren Wolkenabstand (`vW`) werden mit der Durchlässigkeit der Wolke (`TW`) abgeschwächt. Vorher lagen sie bis 45 km immer davor.
- `flight.js` `reiseK()`: Anteil des Seitenwinds, der den Vorhaltewinkel erzeugt: 100 % unter 150 m oder langsam, 35 % ab 600 m und 1,2-fachem Abhebetempo. `hold.b`: Restquerneigung unter 6° geht nach dem Loslassen auf 0.

## v0.73.2 · Schwarzes Bild

- `stylepost.js`: `wPos` und `dist` sind wieder wortgleich mit v0.72, nur die Kantenfunktionen (`edgeDN`, `nrmAt`) benutzen die genaueren `vPos`/`dFein`. Keine von Bildpunkt zu Bildpunkt wechselnde Verzweigung um Texturzugriffe.
- `pruefen()`: Wächter in `step()`. Nicht übersetzbare Shader und Durchgänge, die nur Schwarz liefern (5 Punkte beim 3., 40. und 400. Mal), werden ausgelassen, in `post.fehler` gesammelt und über das Ereignis `ef-grafik` gemeldet (Meldung in `main.js`).

## v0.74 · Handling: Handy-Lenkrad, Luftbremsen ARM, freie Sitzwahl, Kabinenlicht

**Handy-Lenkrad** (`handy.js`, `handyseite.js`, `qr.js`, `../handy.html`)
- Pausenmenü → „Handy-Lenkrad“: QR-Code mit `handy.html?<Stand>#<CODE>[-en]`. Die Verbindung läuft über `netz.js` (direkt von Gerät zu Gerät, eigener Code, unabhängig vom Multiplayer). Der PC ist Host, das Handy Gast. Die Verbindung gehört zur Seite, nicht zum Flug; `settings.efHandy = { code, an }`. War ein Handy verbunden, wartet jeder neue Flug wieder auf denselben Code.
- Handy → PC: `a` (Lage, 50 Hz, schneller Kanal), `thr`, `fl`, `sb` (−1 = ARM), `cam`, `zeit`, `wet`, `ap`. PC → Handy: `s` (Zustand, 10 Hz). Nur das zuletzt verbundene Handy lenkt. Ohne Nachricht gehen die Ruder nach 0,6 s in die Mitte.
- Rollen und Nicken kommen aus der Schwerkraft (`winkel()`), sie wandern nicht. Seitenruder = Schwenken nach Kreisel, die Mitte zieht langsam mit, die ersten 7° zählen nicht. Achsen wirken wie beim Gamepad (Ausschlag = Ruder), am Boden lenkt Drehen das Bugrad. Tasten und Autopilot gehen je Achse vor.
- Hält das Handy die Seite hochkant (Drehsperre), legt sich die Oberfläche selbst quer.

**Luftbremsen ARM** (`flight.js`: `sbSetze`, `sbSchritt`, `sbScharf`): `sbA` = scharf. Öffnet ganz, sobald nach dem Flug ein Hauptfahrwerk am Boden ist. Schub über 60 % danach = wieder ein. Taste B in der Luft: ARM → halb → ganz → ein, am Boden ohne ARM. Im Multiplayer Befehl `sb` mit −1, Zustand Bit 32.

**Sitze** (`innenraum.js`: `suche`, `blickZu`, `prOrt`): Es zählt der freie Sitz im Blick (bis 2,5 m), die Taste steht über dem Sitz.

**Kabinenlicht** (`innenlicht.js`: `laLicht`, `innenbild.js`: `MODI`, `lampen`): Deckenleuchten und Lichtleisten als lange Leuchten mit Abfall, unter den Sitzen dunkler, Leuchtstreifen im Gang mit Schein auf dem Boden. Lichtarten 0 aus, 1 hell, 2 rot, 3 warm, 4 Abend, 5 Nacht und Dimmer in `efLichtI = [Cockpit, Kabine, Helligkeit]`. Schalter: `innenbau.js` `T.schalter`, Fenster `liMenu`.

## v0.75 · Dunkles Bild, Küsten, Wolken hinter Wolken

**Dunkles Bild** (`stylepost.js`: `lebt`, `frisch`; `style.js`: `frisch`, `heilen`, `sichern`; `ladebild.js`)
- Erscheinung: Nach dem Laden ist die gezeichnete Welt schwarz, nur Dunst und Wolken sind zu sehen. „Niedrig → Hoch“ half, weil dabei alle Bildspeicher neu entstehen. Die eigentliche Ursache auf der Grafikkarte ist nicht nachgewiesen (in Software nicht nachstellbar).
- Vorbeugen: Nach den Probebildern im Ladebild wird alles neu angelegt (`style.frisch()`), danach sieht `style.sichern()` noch hinter dem Ladebild nach.
- Wächter im Spiel: alle 0,4 s, später alle 3 s, 16 Punkte, Zurücklesen nebenher. Codes: S = Welt schwarz, P = nach der Spiegelung schwarz, N = ungültige Werte; Ziffer = Stufe (1 neu aufbauen, 2 ohne Kantenglättung, 3 ohne Spiegelung). Ereignis `ef-heil` → Meldung im Bild.
- `main.js`: Zeitschritt mindestens 1 ms. `app.last` lag nach dem Ladebild hinter der Zeit des nächsten Bildes, ein Bild lief rückwärts.

**Küsten** (`wasser.js`): Die Tiefe des Wassers kommt direkt aus dem Abstand zur Kamera (`vRel`, `uNF`). Über die Gesamt-Matrix mit Kartenwerten bis 100.000 m rauschte sie in 6 km um bis zu ±28 m, jetzt ±1,3 m. Dazu rückt `nahbereich()` auch im Replay und in der freien Kamera die vordere Bildgrenze vor.

**Wolken** (`wolken.js`, MARSCH): Die Schritte eines Sichtstrahls reichen immer bis ans Ende. Strahlen am Rand einer nahen Wolke dürfen 50 % mehr rechnen, danach wachsen die Schritte. Den Saum, den die Details wegfressen, überspringt die Suche.

## v0.76 · Neue Standardwerte für Look, Wolken und Grafikstufen

Noahs drei Exporte vom 02.01.2027 sind jetzt der Standard, Wert für Wert übernommen:
- Look: `stilstd.js` (`STD_STYLE`, `STD_STYLE_VER` 0.76)
- Wolken: `wolken.js` (Spalte Standard in `FELDER`, `WK_VER` 0.76). Zugtempo 0: Die Wolken stehen, nur Form und Details bewegen sich.
- Grafikstufen: `grafikwerte.js` (Spalten Niedrig, Mittel, Hoch in `GF_FELDER`, `GF_VER` 0.76)

Durch die neuen Versionsnummern gelten sie bei jedem einmal neu, eigene gespeicherte Werte werden dabei ersetzt.

## v0.77 · Städte mit Straßennetz, Nacht, Tagesziele

**Städte** (`strassennetz.js` = Daten, Generator, Zeichnen; `staedteui.js` = Reiter STÄDTE im Map-Editor)
- Eine Stadt = Maske aus 24-m-Feldern + Knoten und Kanten. In der Map als Feld `netz` (auch in `kleinJSON`), im Rückgängig-Stand getrennt (`S.n`), damit ein Strich nicht die ganze Map neu baut.
- Generator: Gitter mit fester Kennung (i, j) je Knoten, der Zufall hängt nur an Kennung und Startzahl. Erweitern lässt vorhandene Kanten stehen, neue schließen genau an. Europäisch: verbogenes Gitter, fehlende Stücke, schräge Gassen. Amerikanisch: gerades Raster 1 : 1,7.
- Frei bleiben Wasser, Flughäfen (40 m), vorhandene Straßen und Steigungen über 34 %.
- Bänder und Kreuzungen werden an den Dreiecken des Geländes geschnitten. Linien, Zebrastreifen, Gehweg und Laternenschein malt der Shader. Blöcke von 768 m, Autos bis 1,5 km, Lichtpunkte nachts bis 15 km.
- `world.roadDist` enthält jetzt auch Stadtstraßen (Gras, Bäume, Häuser bleiben weg), `roadDist0` ist der alte Wert.
- Gebäude-Pinsel: `bautenAnStrasse` in `bauten.js`, Vorderseite der Modelle = +z.

**Nacht**
- `nachtfenster.js`: leuchtende Fenster über das Attribut `aFe`. **Neue Gebäudemodelle** bekommen sie von selbst, wenn das Glas-Material „Glas“ im Namen hat (`glbFertig`). Fern-Modelle: `fuellen(geo, 3)` für glatte Wände, 4 für Foto-Hüllen.
- `blinklicht.js`: rote Blinklichter an Flügelspitzen und Rumpf, auch bei Mitspielern.
- `engine.js`: Sonne und Mond wechseln erst, wenn beide Lichter auf 0 sind.
- `tuerblick.js`: Kabine durch offene Türen; der schwarze Boden (Material `tuerboden`) ist nur noch bei geschlossener Tür da.

**Karriere**
- Uhr: 2 min = 1 Spielstunde. Karriere nach der echten Zeit (`zeit.js: weltUhr`), freier Flug ab der gewählten Uhrzeit, abschaltbar (`settings.efZeitFest`).
- Wetter in der Karriere: `wetterlauf.js`, Spielstand `S.wx`, Wechsel alle 40 bis 50 min, nicht einstellbar (`fest`).
- `tagesziele.js` (`S.tag`), Statistik `S.stat.kmF / sek / l / ap`, Bonus `ECO.ruf100`, Name `f.nm`, `S.mf` = für immer mietbar, `ECO.miete` 0,02475.

## v0.78 · Fünf neue Gebäude-Stile

- Neue Stile im Gebäude-Pinsel (`bauten.js`: STILE, `stadt: true`): `boston` (bo1…12), `hoch` (ho1…12), `platte` (pl1…12), `indu1` (ia1…12), `indu2` (ib1…12). Die Typ-Kennungen stehen in den Maps und dürfen sich nicht mehr ändern.
- `stadtbau.js`: lädt je Stil `assets/haeuser/stadt/<stil>.bin` (gzip: Kopf als JSON, dann Punkte aller 12 Gebäude und ihrer Fern-Modelle), `<stil>.webp` (Fassaden-Bilder der Fern-Modelle) und `<stil>_fenster.png` (rot = Kennung der Scheibe, grün = Glas). Die vollen Modelle aller Stile teilen sich ein Material; Ziegel, Beton, Putz und Blech liegen als Lagen in `Lagen.webp` (Textur-Array).
- `stadtform.js`: Maße, Farbe, Dreiecke, Schornsteine je Gebäude (automatisch gerechnet).
- LOD in `Bauten.lodStadt`: volles Modell bis „Häuser: volles Modell bis“ (Boston) oder „Büros und Hochhäuser: volles Modell bis“ (die anderen), danach Fern-Modell 1 bis zum Vierfachen, dann Fern-Modell 2. In dichten Städten schrumpft der Umkreis (`stF`), Grenze: „Häuser: höchstens so viele volle Modelle“ × 5.000 Dreiecke.
- Nachtfenster: Kennung und Standort werden jetzt ohne Verlauf (`flat`) an den Shader gegeben, sonst flimmerten einzelne Scheiben.
- Die Original-.glb (102 MB) liegen nicht im Repo. Neue Modelle in diesem Stil müssen erst umgerechnet werden.

## v0.79 · MAINMAP 0.52, Vegetation ausdünnen, neuer Standard-Look

- **Map**: MAINMAP 0.52, sieben Dateien `maps/MAINMAP_052_1…7.txt.gz` (zusammen 49 MB, `STD_FILE`/`STD_NAME` in `sceneio.js`). Zwei Uploads nötig (unter 30 MB je Upload): erst Teile 1 bis 4, dann 5 bis 7 mit dem Rest. `MAINMAP_05_*` wird nicht mehr geladen.
- **Ausdünnen** (Vegetation, `vmode: "thin"`): `Editor.duennen()` ruft fünfmal je Sekunde `Vegetation.duenne()`. Gemalte Pflanzen werden gelöscht, zuerst die mit dem engsten Nachbarn (`duenneFeld`). In Feldern mit mehr als 3 Pflanzen bleiben mindestens 4 stehen, sonst würden dort gewachsene Pflanzen nachrücken.
- **Gewachsene Pflanzen** (`procveg.js`): Karte der Restdichte `dn` (16-m-Felder in Blöcken zu 1024 m, in der Map unter `veg.proc.dn` als base64). `bleibt()` vergleicht sie mit dem festen Rang des Platzes (`rang()`, R2-Folge). `lichte()` nimmt Pflanzen aus schon gezeichneten Kacheln heraus, ohne sie neu zu erzeugen.
- Die Bodendecke (`bodendecke.js`) wird nicht ausgedünnt, sie hält den Boden in der Ferne geschlossen.
- **`stilstd.js`**: neuer Standard-Look, `STD_STYLE_VER` 0.79 (Umrisse 24 → 6, Comic 4 → 10 in der nahen Ebene).
