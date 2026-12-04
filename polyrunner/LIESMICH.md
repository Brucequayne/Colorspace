# PolyRunner – Aufbau

Parkour-Zeitfahren in minimalistischem 3D. Ein Level = eine Map mit Start und Ziel, keine Wegweiser. Der Rest des Spiels
dreht sich um Figur, Bewegung und Parkour. Three.js r170 kommt aus `lib/three/` (nicht doppelt im Repo).

Die Startseite lädt nur `polyrunner.js` (Lader). Er meldet seine Module in der gemeinsamen Import-Map an
(`window.CSImport`, zusammen mit Poly Racer und Leaarn), jedes Modul bekommt den Cache-Stempel der Startseite.
Neue Module: in `MODULES` in `polyrunner.js` eintragen. Modul-Präfix: `pru/`.

## Module in `src/`

| Datei | Aufgabe |
|---|---|
| `core.js` | Namensraum `PRU` (Version), Texte (`L2`, `t`), Speicherschlüssel `KEYS`, Zugangscode `DEV_CODE` (282828), Mathe, `ftime` |
| `engine.js` | Renderer, Himmelskuppel (Verlauf + Sonne/Mond im Shader), Tageszyklus (`env.time`, `cycle`, `speed`: 1 = 24 min pro Tag), Licht, Nebel, Schatten folgen dem Blickpunkt, Boden, `concrete(hex)` = matter Beton mit weltfester Körnung (wird nie gestreckt) |
| `world.js` | Map-Daten, `Prism` (Netz, Flächen zum Weiterbauen, Kugel-Kollision), Marker Start/Ziel/Test-Start, `collideSphere`, `ray`, Verlauf über `snapshot`/`restore` |
| `runner.js` | Test-Runner: **Skelett** (`BONES`) + Low-Poly-Strichmännchen, prozedurale Animation je Zustand, Bein-IK |
| `move.js` | Bewegung und Parkour (feste 120 Schritte/s), alle Zahlen in `TUNE` |
| `tweak.js` | Tweaker im Testlauf (T): Regler-Liste `P` (Bewegung `TUNE`, Animation `ANIM`, Größe `TW.size`), Presets, Export `polyrunner-tune`, Messanzeige |
| `play.js` | Testlauf: Verfolgerkamera mit Pointer-Lock, Zeitfahren, Bestzeiten, Pause |
| `testmaps.js` | Feste Testgelände (`TESTMAPS`): Noahs Map-.json als Eintrag, im Map Editor unter Datei → „Testgelände laden“ |
| `editor.js` | Map Editor: Bauen, Start/Ziel/Test-Start, Farbe, Löschen, Himmel, Datei, Rückgängig |
| `haare.js` | Haare: Strähnen aus Wurzeln (Look `hair`), Ruheform am Kopf entlang, Federkette mit Kollision, Malen (`pick`) |
| `kleidung.js` | Kleidung: Entwurf aus Ringen (`newDesign`, `cloneDesign`), Netz bauen (`buildGarment`), Stoff mit Dicke, Physik und Greifen (`Cloth`) |
| `kleider_basis.js` | Grundformen neuer Kleidung: `BASE_BOTTOM` = Noahs Badehose als Punkt-Netz (id `kbasis1`) |
| `rig.js` | Rig der Figur: `RIG_DEFAULT` (Gelenke links + Mitte, Regeln), `computeWeights` (wie figur_bauen.js), `rigData` |
| `riged.js` | Reiter „Rig“ im Charakter-Editor: Gelenke ziehen/eintippen, Gewichte-Ansicht, Röntgen, Beugetest, Export/Import |
| `punkte.js` | Punkt-Editor im Kleidungs-Editor: eigenes Netz Punkt für Punkt (Auswahl, Pfeile, Symmetrie, auf die Haut legen, weiche Auswahl, löschen, unterteilen, Kante ausfahren, Lockerheit) |
| `malen.js` | Stoffpinsel im Kleidungs-Editor: Striche als Formen (Pinsel, Linien, Stempel, Fülleimer, Radierer), Symmetrie, rückgängig |
| `kleided.js` | Kleidungs-Editor (Modus `kleid`, aus dem Charakter-Editor): Entwürfe, Ringe ziehen, Stoff, Dehnen, Export |
| `figur.js` | Spielfigur: lädt `model/figur.bin`, SkinnedMesh auf dem Runner-Skelett, Shader für Haut, Augen, Brauen, enge Kleidung (Speedo), `follow(runner)` |
| `chared.js` | Charakter-Editor (Modus `char`, Knopf „Charakter“ im Map Editor): Haut, Augen, Brauen, Kleidung, Vorschau-Animation |
| `menu.js` | Hauptmenü (Spielen noch gesperrt), Code-Abfrage, Einstellungen |
| `animed.js` | Animations-Editor (Modus `anim`, Knopf „Animationen“ im Map Editor und Charakter-Editor): Laufband + Prüfstrecke (eigene `World`), Bot je Animation (`DEMO`), Haltungen `POSE`, Export `PolyRunner_Animationen.json` |
| `main.js` | Hülle: Zustände `menu`, `editor`, `test`, Schleife, CSS |

## Map-Format (.json)

```
{ format: "polyrunner-map", v: 1, id, name,
  sky: { time, cycle, speed },
  start: { p: [x, y, z], yaw }, finish: { p: [x, y, z] }, test: { p, yaw } | null,
  structs: [ { id, s, o: [x,y,z], n: [..], u: [..], pts: [[a,b], …], h, c } ],
  cps: [ { id, o, n, u, pts } ],   // seit v0.27.5: Checkpoints (flaches Viereck wie eine Struktur ohne h), Reihenfolge = Nummer
  mission: false }                 // seit v0.27.5: Missionsmarker im Testlauf an/aus
```

- Jede Struktur ist ein gerades Prisma: konvexes Vieleck `pts` (gegen den Uhrzeiger) in der Ebene durch `o` mit den Achsen
  `u` und `v = n × u`, entlang `n` um `h` Meter herausgezogen. `s` = Form (`rect`, `tri`, `circle`, `hex`), `c` = Füllfarbe.
  Auf dem Boden ist `n` = oben, auf Dächern auch, an Wänden zeigt `n` waagerecht aus der Wand.
- Maße in Metern, auf mm gerundet. `id` der Map ist der Schlüssel für Bestzeiten (`polyrunner-best-v1`).
- Ziel: Zylinder mit Radius `FINISH_R` (1,4 m), 4 m hoch.
- Speicher im Browser: `polyrunner-map-v1` (Arbeits-Map), `polyrunner-char-v1` (Aussehen der Figur), `polyrunner-settings-v1`, `polyrunner-ui-v1`, `polyrunner-dev`.

Ablauf Level: Noah baut im Editor, exportiert `PolyRunner_<Name>.json` und schickt die Dateien mit Nummer.
Für „Spielen“ kommen sie später als Level-Liste ins Spiel (noch nicht gebaut).

## Bauwerkzeug

Ziehen markiert die Form auf der Fläche unter der Maus (Boden, Dach oder Wand), Loslassen startet das Hochziehen entlang der
Flächen-Normale, Klick setzt die Höhe. Ecken/Kanten rasten an Kanten in derselben Ebene ein, die Höhe an den Höhen aller Ecken
(Alt aus), Strg = 0,25-m-Schritte, Zahl tippen = genaue Höhe. Auf dem Boden dreht Q/E die Form (15°, mit Shift 1°),
auf Flächen richtet sie sich nach der Fläche.

## Skelett (für das echte Modell)

Knochennamen wie gängige Humanoid-Rigs: `Hips, Spine, Chest, Neck, Head`, je Seite `Left…/Right…`:
`Shoulder, UpperArm, LowerArm, Hand, UpperLeg, LowerLeg, Foot, Toes`. Ruhepose: Blick nach +Z, links = +X,
Arme und Beine hängen gerade nach unten. Figur 1,8 m, Hüfte 0,9 m, Ober-/Unterschenkel je 0,415 m.
Das Modell kommt später als SkinnedMesh mit denselben Knochen (oder wird auf sie umgemappt); die Animation in `runner.js` bleibt.

## Laufen (seit v0.11)

- Tempo und Richtung sind getrennt (`Mover.groundMove`): Antritt `push` mit nachlassender Kraft (`1 − (v/vmax)²`), Auslaufen `friction`,
  Gegenrichtung `brake`, Tempoverlust in Kurven `bleed`. Drehrate = Grip / Tempo, Grip sinkt mit dem Tempo (`gripLow`, `gripLoss`, `gripMin`).
- Blickrichtung `inp.aim` kommt von der Kamera. `Mover.face`: Hüfte (`yaw`) folgt der Laufrichtung, höchstens ±70° (rückwärts ±57°) neben dem Blick;
  der Oberkörper dreht in `runner.js` zurück (`twist`). Seitlich `side` (74 %), rückwärts ~48 %, Sprint nur im Kegel `sprintCone`.
- Gangzyklus in `runner.js` (Zweig `loco`): Frequenz `cad` und Kontaktanteil `beta` aus dem Tempo, Schrittlänge = v·beta/cad (Standfuß steht).
  Gehen/Laufen wird über `rf` überblendet. Neigung aus Grundhaltung + Längsbeschleunigung `acc`, Kurvenlage aus Querbeschleunigung `lat`.

## Neu in v0.13

- Wand hochlaufen (`climb`): `startWallUp(tempo)` — Schritte ab `wallStep1`/`wallStep2` m/s, Schub `wallStepV + wallStepK·tempo` je Schritt,
  Auslöser am Boden (Sprung frontal an der Wand) oder in der Luft kurz nach dem Absprung (`airT < 0.5`).
- Wallrun: `sideFromContact` / `sideWall` (Strahlen zur Seite, Figur wird herangezogen), Winkel ≤ ~50°. Am Boden an der Wand: `brush` → Hand-IK.
- Absprung: `jumpId`, `jumpBoth` (linke Maustaste → `inp.both`, oder aus dem Stand); das Sprungbein wählt `runner.js` aus der Gangphase.
- Hängen: `hangDrop` 1,78 m, Körper optisch 20 cm näher an der Wand (`pivZ`), Pendel `pendulum()`/`applyPendulum()` aus `hang.v0` (Geschwindigkeit vor dem Aufprall), nur wenn `feetFree`.
- Animation: Gelenke als Federn (`j(name, x, y, z, w, zeta)`), Feder-Werte `spring(key, …)` für Neigung, Kurvenlage, Hüfte, Oberkörper-Nachschwingen.
  Kurzes Überblenden bei Moduswechsel (`blend`). Slide-Beine per `limbIK` an Bodenpunkte.
- Licht: Strukturen werfen Schatten mit den Vorderseiten (`shadowSide = FrontSide`), Kontaktschatten unten an senkrechten Wänden (`uAO`).

## Bewegung (Stand v0.12)

- Tasten: WASD (relativ zur Kamera), Shift sprinten, Leertaste: springen / Wandsprung / an der Kante hochziehen / beim Aufkommen abrollen,
  Q/E Hüft-Slide links/rechts (halten), Strg/C ducken und Kante loslassen.
- Stufen ≤ `step` (0,45 m) steigt er im Lauf (`Mover.stepUp`, Versatz optisch über `smooth` ausgeglichen).
- Kanten in der Luft (`Mover.grabLedge`): Höhe über dem Absprungboden ≤ 0,55 m Füße (`vault` „step“), ≤ `vaultHands` (1,3 m) Hände („hands“),
  darüber Hängen (`hang`, Körper `hangDrop` unter der Kante). Im Hängen: Leertaste = Hochziehen („pullup“), A/D hangeln (`edgeAt` prüft die Kante),
  Strg/C oder rückwärts = loslassen, rückwärts + Leertaste = Rücksprung.
- Fallhöhe = höchster Punkt seit Bodenkontakt − Landehöhe. Grenzen `safe`, `stumble`, `deadly` in `TUNE`; Leertaste in der Luft bei schnellem Fall
  = Abrollwunsch (`rollBuf`), kurz nach dem Aufprall noch `lateRoll` Sekunden Zeit. Beinbruch → Modus `broken`, Ragdoll in `runner.js`.
- Slide: `slideSide` +1 links (Q), −1 rechts (E); Aufstehen `startGetup`: Wunschrichtung zur Hüftseite = schnell mit Drehung, andere Seite = langsam.

## Animation (Stand v0.12)

- `Runner.place()` vor `update()` aufrufen. `runner.world` = Welt für Fuß-Strahlen und Ragdoll-Kollision.
- Füße: `ground()` je Fuß (Höhe, Neigung), Becken `pelOff` senkt sich auf den tieferen Fuß.
- Hände: `armIK()` (Zwei-Knochen-IK in 3D, Ellbogen nach `pole`), genutzt beim Hängen, Hochziehen und Hände-Vault.
- Ragdoll: `startRagdoll()` baut 15 Punkte aus den Gelenken, Stäbe dazwischen, `applyRag()` dreht die Knochen danach.

## Bewegung (Stand v0.1, teils überholt)

WASD (relativ zur Kamera), Shift sprinten, Leertaste springen. Strg/C: rutschen ab Sprinttempo, sonst ducken;
kurz vor der Landung nach hohem Fall: abrollen (sonst ab ~4,9 m stolpern). In der Luft an einer Wand entlang: Wallrun,
Leertaste stößt ab. Frontal an der Wand in der Luft: Wandsprung (nicht zweimal hintereinander an derselben Wand, zwischen
zwei Wänden hin und her geht). Am Boden frontal an der Wand + Sprung: Wand hochlaufen. Kanten bis 2,15 m über den Füßen:
automatisch hochziehen, niedrige Hindernisse bis 1,25 m im Lauf überklettern.

## Spielfigur und Charakter-Editor (seit v0.14)

- Quelle: `model/quelle/Charakter_Polyrunner.fbx` (Noahs Modell, ohne Skelett, ohne UVs; Augäpfel, Zähne und Zunge sind eigene Teile).
  `werkzeuge/figur_bauen.js` macht daraus `model/figur.bin`: `node polyrunner/werkzeuge/figur_bauen.js dump` (lädt das FBX per Playwright im Browser,
  schreibt `werkzeuge/figur_roh.json`, nicht hochladen), danach ohne Argument (Auto-Rig, schreibt die .bin). Das Modell wird nicht verändert,
  nur auf **1,40 m** skaliert (Kindgröße, Noahs Wahl), Füße auf y = 0, Blick +Z, gleiche Punkte zusammengelegt.
- `figur.bin`: `PRF1`, Länge + JSON-Kopf (Gelenke `joints`, Augäpfel `eyes` mit Mittelpunkt/Radius/Lidöffnung, Knochenliste), dann Positionen (Uint16, quantisiert),
  Indizes (Uint16), je Punkt 4 Knochen + 4 Gewichte (Uint8) und Teil `aPart` (0 Haut, 1 Haut Hände/Füße, 2/3 Auge links/rechts, 4 Zähne, 5 Zunge).
- Auto-Rig: Gelenke von Hand aus Schnitten durchs Modell bestimmt (`J` im Werkzeug), Gewichte = nächstes Knochensegment der eigenen Körperseite,
  dann 14× über die Oberfläche geglättet. Knochen-Ruhe in `Figur`: Arme/Beine zeigen mit −Y aufs nächste Gelenk (A-Pose = Bind-Pose),
  deshalb kann `follow(runner)` die lokalen Drehungen des Runners 1:1 übernehmen; Becken × `k` (Beckenhöhe 0,69 / 0,9). Arme +0,12 rad weiter abgespreizt.
- Aussehen nur im Shader auf der Ruhe-Position (`position` vor dem Skinning), dadurch liegt alles exakt auf der Haut:
  Augen = Leinwand-Textur in Blickrichtung projiziert (`eyeCanvas`), Brauen = Leinwand von vorne aufs Gesicht (`browCanvas`, Ausschnitt `FACE`),
  Speedo = Felder in `pruSpeedo()` (Bund oben, Beinausschnitt je Bein über Winkel um die Beinachse, Seitenstreifen über Winkel um den Körper).
  Enge Kleidung später genauso (eigene Felder), weite Kleidung als eigene Netze mit Stoffphysik (v0.16), Haare v0.15.
- Look (`LOOK_DEFAULT`): `{ v, skin, eyes: { type, iris, size, pupil, shine }, brows: { type, color, size, thick, y, gap, tilt }, bottom }`.
  Export `PolyRunner_Figur.json` mit `format: "polyrunner-look"`.
- Vorschau im Editor: Runner läuft unsichtbar auf der Stelle (Laufband), Boden-Strahlen über eine Ersatz-Welt (`FAKEWORLD`).

## Haare (seit v0.15)

- Look `hair = { groups: [{ id, len (m), type, color, thick }], roots: [[x, y, z, nx, ny, nz, gruppe], …] }`, Wurzeln in Ruhe-Koordinaten.
  Typen: `glatt, wellen, locken, wild, braids, dreads, dreadsdick`. Jede Wurzel = eine Strähne (flache, spitz zulaufende Anime-Strähne, Braids/Dreads rund).
- Kopf-Höhenkarte (`headMap`): größter Hautabstand vom Kopfmittelpunkt `HC` je Richtung (64 × 40), dient für Ruheform, Kollision und „auf die Haut legen“.
  Malen: Strahl wird mit der Kopf-Matrix in Ruhe-Koordinaten gedreht und gegen das Kopf-Teilnetz (Haut über y 1,13) getestet.
- Ruheform (`makeStrand`): Startrichtung = Schwerkraft entlang der Kopfhaut (oben: nach hinten) + Abheben, Schritt für Schritt aus dem Kopf geschoben, fällt dann;
  Typ-Verformung quer zur Strähne. Zufall je Wurzel fest (Samen aus der Position).
- Physik (`update`): Federkette wie VRM-Spring-Bones — Trägheit mit Dämpfung, Zug zur mit dem Kopf gedrehten Ruherichtung (Wurzel steif, Spitze weich),
  Schwerkraft, Fahrtwind (`wind`, im Editor = Laufband-Tempo), Länge zum Vorgänger exakt, Kollision Kopf + Kapseln `COLL` (Hals, Brust, Schultern, Bauch).
- Kopfhaut-Tönung: Attribut `aHair` (Farbe + Anteil) auf der Figur, im Shader über die Haut gemischt.
- Editor: Reiter „Haare“ (Ansicht springt auf den Kopf, Animation Stehen). Linke Maus auf dem Kopf malt/radiert, daneben dreht. Einstellungen des Pinsels in `polyrunner-ui-v1` (`hb`).

## Kleidung (seit v0.17: echte Stoffnetze, Kleidungs-Editor)

- Keine Kleidung mehr im Haut-Shader (Badehose, Tanktop usw. aus v0.14–v0.16 entfernt). Look: `wear = { top: Entwurf|null, bottom: Entwurf|null }` (Kopien).
- Entwürfe in `polyrunner-kleider-v1` (Liste), Format `polyrunner-kleid`:
  - Oberteil `{ kind: "top", color, thick (mm), stiff (0–1), neck: { d (Tiefe, − = Kragen), w (Breite 0–1), ease }, arm (Armausschnitt m), torso: [{ y, ease }] (aufsteigend, [0] = Saum), sleeve: [{ t, ease }] (t = m entlang des Arms ab Schulter, letzter = Ärmelende, 0 = ärmellos) }`
  - Hose `{ kind: "bottom", …, waist: { y, ease }, leg: [{ L, ease }] }` — L: 0 = T-Badehose, bis 0,15 wandert die Seite zum Schritt (Panty), darüber waagrechte Öffnung bei y = 0,622 − (L − 0,15), über den Knöchel hinaus angesetzt.
  - `ease` = Weite in m über der Haut (zwischen den Ringen linear), Hals-Weite oben im Rumpf eingeblendet.
- `buildGarment`: Feld je Hautpunkt (Klasse Rumpf/Arm/Bein/Kopf über den stärksten Knochen, `bodyInfo` einmal je Modell), Dreiecke mit einem inneren Punkt kopiert, äußere Punkte auf die Schnittlinie geschoben;
  Weite über die Normale, Rumpf unter der Brust und Hosenbeine fallen zusätzlich von der breitesten Stelle innerhalb der Falllänge (≈ 8–9 × Weite) darüber (Radien-Tabellen `tor`, `legs`);
  Ansetzen (`extend`) für Saum unter 0,70, Ärmel über 0,315 m, Hose über den Knöchel. `pin` = wie fest am Körper (eng/oben fest, weit/unten lose).
- `Cloth`: CPU-Skinning der Anker, Verlet, Zug zum Anker, Stofflängen mit Straffheit (`slack` 1–1,35, Stärke, Durchgänge), Abstand zur Haut `mn` (+ `setLayer` = Oberteil über der Hose),
  Kapseln Beine/Unterarme. Netz = Außenhaut + Innenhaut (− Normale × Dicke) + Rand an den Öffnungen. Greifen: `pick(ray)`, `grab(i, punkt)` (Handvoll bis 3 cm), `drag`, `release`, `strain()`.
- Editor: Ringe = Randschleifen (Öffnungen) bzw. äußerster Stoffpunkt je Richtung im Band (Zwischenringe), anklicken → ziehen (dy = Länge, dx = Weite), Neubau höchstens alle 110 ms.
- Ablauf mit Noah: er exportiert `PolyRunner_Kleid_<Name>.json`, Claude legt sie als feste Kleidung ins Spiel (Ordner/Liste noch festzulegen).

## Größe, Tweaker, Charakter im Testlauf (seit v0.18)

- Bewegung (`move.js`) und Runner rechnen weiter in 1,8-m-Einheiten. Figurgröße `TW.size` (Standard 1,40 m) → Maßstab `k = size / 1,8`.
  `ScaledWorld` (move.js) rechnet Welt-Abfragen um (`collideSphere`, `ray`: Punkte × k hin, ÷ k zurück). Der Runner hängt in einer Gruppe mit Maßstab k
  (`runner.ws = k`, Weltpositionen im Runner werden durch `ws` geteilt). Play rechnet Kamera, Ziel, Spawn und Messung mit k um.
- Charakter im Testlauf: `Figur.follow(runner, k)`, Wind = −Geschwindigkeit (echt) für Haare/Stoff. Umschalten F oder im Tweaker, gemerkt in `polyrunner-ui-v1` (`fig`).
- Tweaker: Werte roh in `polyrunner-tune-v1` ({size, T, A}), Presets in `polyrunner-tune-presets-v1`. Längen/Tempi/Beschleunigungen werden in echten Metern gezeigt (roh × k).
  Export `PolyRunner_Einstellungen.json` (`format: "polyrunner-tune"`, `werte` echt, `raw` roh) → Claude übernimmt sie als Standard in `TUNE`/`ANIM`/`SIZE_DEF`.
- Animations-Faktoren `ANIM` in runner.js (Gangzyklus, Federn der Gelenke); neue Stellschrauben dort ergänzen und in `P` (tweak.js) eintragen.
- Kleidung: Ärmellänge ab der Achsel (`kinfo.t0`), Badehosen-Beinöffnung als schräge Ebene je Bein durch den Steg (`legField`, `GUSSET`).

## Punkt-Editor (seit v0.19)

- Entwurf mit `mesh = { rev, pos, tris, src, pin, extra }` (Ruhe-Koordinaten, `src` = Hautpunkt für die Knochengewichte): `buildGarment` nimmt dann dieses Netz statt der Ringe.
  `bakeMesh` übernimmt das Ringe-Ergebnis als Startnetz. `Cloth.setDesign` baut neu, wenn sich `mesh.rev` ändert.
- `bodySearch(data)`: Raster der Hautpunkte (`nearest`), `project(p, off)` = nächster Punkt auf der Hautoberfläche + Normale × off (für „auf die Haut legen“).
- Bearbeitet wird in der Bind-Pose (`Figur.bindPose()`, nicht `skeleton.pose()` – das verschiebt die Hüfte), Stoff in Ruheform (`Cloth.showRest`), keine Haare/andere Kleidung.
- Spiegelpartner `mir` (x ↔ −x, 3 mm), Hautabstand `off` je Punkt beim Übernehmen. Verschieben: Gewichte bei Start (`beginMove`), Summe der Bewegung, Spiegelpartner gespiegelt, Mittelpunkte bleiben auf x = 0; neuer `src` = nächster Hautpunkt.
- Unterteilen: Kanten zwischen zwei gewählten Punkten bekommen einen Mittelpunkt, Dreiecke werden in 2/3/4 geteilt (keine Lücken).

## Badehose als Grundform, Stoffpinsel, Kante ausfahren (seit v0.20)

- `kleider_basis.js`: `BASE_BOTTOM` aus Noahs `PolyRunner_speedo.json`. `newDesign("bottom")` klont sie (neue id). `designList()` (kleidung.js) legt sie beim allerersten Start
  einmal in die Entwurfsliste (`ui.kbase`); ein ganz neuer Look (ohne `wear`) trägt sie (`cloneLook`). Neue Grundformen (z. B. Oberteil) genauso dort eintragen.
- Stoffpinsel: `design.paint` = Liste von Elementen `[art, cx,cy,cz, ux,uy,uz, nx,ny,nz, L, s, weich, wert, spiegel, farbe|null, rough, metal]` in Ruhe-Koordinaten
  (Bind-Pose). Arten `PAINT_T` (0 Kreis, 1 Ring, 2 Quadrat, 3 Raute, 4 Dreieck, 5 Stern, 10 Linie/Pinsel rund, 11 Pinsel eckig, 12 Streifen (wert = Anzahl), 13 Zickzack, 14 Pfeil, 15 Punkte).
  farbe `null` = Radierer (zurück zum Grundstoff). Grundstoff: `color`, `rough`, `metal` (Fülleimer).
- Zeichnen im Shader (`PAINT_GLSL`, `paintMaterial`): Elemente als Float-Datentextur (6 Texel je Element, max. 2048), Geometrie hat `aRest`/`aRestN` (Ruheform),
  Fragment projiziert entlang n (Tiefe ≤ max(L, s)·0,7 + 12 mm, nur zugewandte Seite), 2D-Formen als Abstandsfelder, Kante weich über `fwidth`/Weichheit.
  Kleine Umgebungs-Textur (`envTex`) für Metallic. `Cloth.previewPaint(list)` zeigt Vorschau ohne Speichern.
- Malen-Modus in kleided (`mode = "malen"`, `MalEd`): Bind-Pose + Ruheform wie der Punkt-Editor; `Cloth.pick(ray, true)` nimmt nur zugewandte Dreiecke und liefert die Ruhe-Normale.
  Pinsel = kurze Linien-Stücke (Abstand 0,35 × Größe), Sprung > 8 cm = neu ansetzen. Symmetrie spiegelt x, u, n und dreht das Spiegel-Vorzeichen (Form wird gespiegelt).
- Punkt-Editor: „Kante ausfahren“ (E) – offene Kanten zwischen gewählten Punkten bekommen eine neue Reihe (Länge `o.ext`), Richtung weg vom Dreieck in der Fläche,
  nur aus der Haut heraus geschoben (min. 4 mm), Vierecke mit der Drehrichtung der Kante; neue Reihe ist danach gewählt. „Lockerheit“ setzt `pin` der Auswahl (1 − Wert).

## Rig (seit v0.21)

- Rig = `{ format: "polyrunner-rig", joints, soft, armY, legY, spread }`, Gelenke nur links + Mitte (rechts gespiegelt, Mitte x = 0), Speicher `polyrunner-rig-v1` (`KEYS.rig`).
  Zusatzpunkte: `_HipsLow` (Anfang Becken-Segment), `_HeadEnd`, `_LeftHandEnd`, `_LeftToesEnd` (Enden der Segmente, nur für die Gewichte).
- `loadFigur` lädt figur.bin als `BASE`; ist das gespeicherte Rig = `RIG_DEFAULT`, gelten die Gewichte aus der Datei, sonst `rigData` (Gewichte im Browser, ca. 0,1 s).
  `setRig(rig)` ersetzt die Figur-Daten (`DATA.rig`, `DATA.base`). `Figur.follow` nimmt `rig.spread` für den Armabstand.
- Gewichte: Port aus figur_bauen.js (nächstes Segment, eigene Körperseite, Höhengrenzen, Hand/Fuß-Bonus, dann `soft` Runden Glättung – ab Runde 2 an Ort und Stelle wie im Original).
  Mit dem Standard-Rig weichen ~2 % der Punkte (Hals/Kopf) leicht von figur.bin ab: figur.bin wurde aus den ungerundeten FBX-Punkten gerechnet. Neues Standard-Rig → `RIG_DEFAULT` + figur.bin mit derselben Rechnung neu bauen.
- Figur-Shader: `uWB`/`uWB2` färbt die Gewichte eines Knochens (+ Spiegel), `Figur.xray(on)`. Im Rig-Reiter ohne Haare/Kleidung (`CharEd.figLook`). Posen: A-Pose (`bindPose`), Animation, Beugetest (`RigEd.frame`).

## Bewegungs-Patch, Animations-Editor (seit v0.22)

- **Boden über Strahlen:** In den Modi normal/slide/roll/getup/stun/impact beginnt die Kapsel erst `TUNE.step` über den Füßen (`Mover.liftNow`, `offs`).
  Darunter trägt `support(up, down)`: 9 senkrechte Strahlen (Mitte, 4 auf 0,5 R, 4 auf 0,9 R) suchen den höchsten begehbaren Punkt (Normale y ≥ 0,3).
  `ground(wasG, jumped)` stellt die Figur nach `resolve()` darauf: am Boden hoch bis `step` und runter bis `step` (Treppe), in der Luft Landung (nur bei vy ≤ 0,3).
  Stufen ab 5 cm (intern) setzen `upT`/`downT` (0,75 s), beides kurz hintereinander `roughT` → Tempo-Grenzen in `groundMove` (`roughK`, `upK`, `downK`, mit Shift eigene Grenzen).
  Optisch: `smooth.y` gleicht jede Stufe aus, Abklingrate `stepSmooth()` hängt vom Tempo ab (sonst hinkt der Körper auf Treppen hinterher). Das alte `stepUp`/`snap` gibt es nicht mehr.
- **Linke Maus gehalten** (`inp.lmb`, play.js: `this.lmb`): `obstacle(dir, sp)` sucht voraus (`probe` mit eigenen Abständen) eine Kante zwischen `step` und `swing` innerhalb `R + 0,1 + sp·0,075`.
  Bis `hop`: Mini-Hüpfer (vy für Höhe + 12 cm, Tempo reicht bis auf die Oberseite, `hop`-Zustand für die Animation, `jumpId++`). Bis `swing`: `startVault("swing", …)` mit Schwung (`keep` ≥ 85 % Tempo).
- **Kanten-Fixes:** `probe` nimmt nur uns zugewandte Wandnormalen (sonst −Laufrichtung). `startVault(…, dir)` merkt die Laufrichtung (`C.dir`), danach geht es in diese Richtung weiter, nie zurück.
  Wand hochlaufen aus der Luft nur bis 0,5 s nach einem echten Sprung (`jumpAge`).
- `TUNE`/`ANIM` = Noahs Tweaker-Werte vom 28.11.2026. Tune-Speicher hat jetzt `v: 2`; ältere Speicher/Exporte verlieren `step` (war die alte Stufenhöhe bis Knie).
- **Animation (runner.js):** `probeG(side, f, lat)` = Untergrund ohne Seiteneffekt. Im Gangzyklus: Standfuß auf seinem Untergrund, Schwungfuß von der Abhebe-Höhe (`F.y0`) zum Landepunkt (`Lf`)
  und über Kanten gehoben; liegt am Landepunkt eine Kante (±7 cm, > 3,5 cm Höhenunterschied), rückt der Fuß 10 cm weiter (`F.dx`). Becken senkt sich nur für Füße früh im Stand (`F.w`).
  Gelände-Gewichte `terr.up/dn/rough` ändern Takt, Knieheben, Neigung, Hüfte, Armabstand, Fußdrehung (Korrekturschritte), Treppe hoch: Becken folgt `s.lag` (Glättungsrest der Bewegung).
  Mini-Hüpfer im Luft-Zweig (`s.hop`), Schwung-Klettern im Vault-Zweig (`kind === "swing"`, Seite wechselt je Sprung, `swingSide`).
- **Haltungen:** `POSE` (Speicher `polyrunner-pose-v1`, `KEYS.pose`, geladen in `loadTune`), Standard `POSE_DEF`. Je Animation `{ lean (Grad), hip (cm), parts: { teil: [x, y, z] Grad } }`,
  Teile `POSE_PARTS` (Paare gespiegelt: y und z für rechts negativ). Gewichte je Animation aus `poseWeights()` (`runner.pw`), Hüfte geht in `leg()` ein (Füße bleiben am Boden).
  Neue Animationen: in `ANIM_KEYS` + `poseWeights` + `DEMO`/`GROUPS` in animed.js eintragen. Noahs Export `PolyRunner_Animationen.json` → `pose` als `POSE_DEF`, `faktoren` als `ANIM`.
- **Prüfstrecke** (animed.js `course()`): Bahn A Stämme/Stufen/Kasten 0,38/0,74/Treppe hoch und runter (je 0,17 m), Bahn B Sprung + Blöcke 3,6/1,6 m, Bahn C Wand (Wallrun) + Wand frontal, Bahn D Kante 2 m + Kasten 1 m.
- **Rig:** `RIG_DEFAULT` = Noahs Rig, fest in figur.bin über `werkzeuge/rig_einbauen.js` (Node + Playwright, rechnet mit `computeWeights` aus rig.js – identisch zum Rig-Reiter).
- Testgelände: Bot-Lauf (Playwright, `P.botLmb`) über `TESTMAPS[0]` in Luftlinie/Zickzack, mit/ohne Sprint: keine Hänger, keine Sprünge > 11,5 m/s, keine Rückwürfe.


## Mauern (seit v0.23)

- **Mauer** = Oberfläche, die hinter der Kante nach höchstens `TUNE.wallD` (0,9 intern ≈ 70 cm) endet: `Mover.wallDepth(L)` tastet mit senkrechten Strahlen in 4-cm-Schritten entlang −n.
- `probe` sucht zuerst die Wandfläche mit einem waagrechten Strahl (Höhe `minUp` + 4 cm) und misst knapp dahinter – sonst fallen dünne Mauern zwischen die Messpunkte.
- **Mauer-Flanke** (`obstacle`, linke Maus): dünne Mauer über `hop` bis `TUNE.flank` (1,55 intern ≈ 1,20 m) → `startOver("over", …)`. Dicke Hindernisse wie bisher (Hüpfer/Schwung).
  Aus der Luft (`grabLedge`) an einer dünnen Mauer bis `vaultHands` über der Figur ebenfalls `over`; ist die Kante > 1,2 über der Figur, erst hochstemmen (`pre`-Phase, `lift`).
  Aus dem Hängen (Leertaste, `stepHang`) an einer dünnen Mauer → `startOver("pullover", …)`: hochziehen, Beine seitlich drüber, hinten in die Luft (Fall/Landung normal).
  Kein Platz hinter der Mauer → altes Verhalten.
- **Bahn** (`stepOver`): optional `pre` (hoch an die Kante bis `s0`), dann waagrecht gleichmäßig `s0 → b` (b = hinter der Mauer, Boden per Strahl), Höhe im Bogen mit Gipfel `peak` bei `cu` (Anteil bis Mauermitte).
  Landet auf dem Boden, wenn er kaum tiefer als der Absprung liegt (`land`), sonst Ausstieg in der Luft mit passender Fallgeschwindigkeit. Tempo danach `keep` (≈ Bahntempo × 1,15).
- **Hand** (`C.side`): Bewegung quer zur Mauer nach links (kommt von rechts) → rechte Hand (+1), nach rechts → linke (−1), gerade → abwechselnd (`overSide`). Handpunkt `C.hand` auf der Mauermitte neben der Bahn.
- **Animation** (runner.js, Vault-Zweig `over`/`pullover`): Stützhand per IK (`hands.only`), Körper rollt über den Stützarm (`roll = side · 0,85`), Beine weit vor und zur anderen Seite, freier Arm hoch.
  Haltungen im Animations-Editor: `flank` und `pullover`. Prüfstrecke Bahn E (z 28): Mauer 0,84 m × 8 cm, Mauer 2,0 m × 18 cm.
- Test: Bot auf Noahs Mauer-Map (W + linke Maus, Sprung vor hohen Wänden, Leertaste beim Hängen): Flanke über 0,84 m, Hochstemmen über 1,47 m, Hochziehen + drüber an 2,43 m (zwei Mauern), keine Hänger/Sprünge/Rückwürfe.

## Frei hängen, Schwingen, Abstoßen (seit v0.24)

- **Wand unter der Kante?** `Mover.wallBelow(L)`: drei waagrechte Strahlen 0,45/0,9/1,35 unter der Oberkante von außen zur Kante. Keine Wand → `startSwing` (frei), sonst Hängen wie bisher.
  Stange = frei und oben nicht tiefer als 0,36 (`wallDepth`). Griffpunkt `H.grip` (Stange: Mitte oben, Kante: 4 cm innen), Körper hängt `H.D` = hangDrop + 0,08 darunter.
- **Pendel** (`stepSwing`): Winkel `H.th` (> 0 = Füße nach vorn, unter die Kante), `H.om`; Länge 1,15, Dämpfung klein mit W/S, sonst 0,55. W pumpt vorwärts (`swingPump`), S rückwärts, Grenze `swingMax`.
  Körperplatz über Kugeln entlang Hände → Füße (`bodyFree`), anstoßen = abprallen. Hangeln nur bei |th| < 0,3 (Oberfläche per Strahl von oben).
  Leertaste: W + Leertaste und oben Platz (keine Stange) → `pullup`; sonst loslassen: Richtung = Vorzeichen von th, Stärke `k = smooth(|th| / swingMax)`, vel = f·(1,2 + relH·k) + up·(1,5 + relV·k).
  `leaveSwing` setzt die Kapsel unter den Körperschwerpunkt an einen freien Platz, die Anzeige gleitet über `smooth` nach. Strg/C: fallen mit Bahn-Tempo.
- **Kante im Flug fangen** (`airCatch`, ohne Wandkontakt): in Flugrichtung `probe(…, 1.2, reach)`, nur echte Kante (`L.real`: Wandfläche getroffen oder Rand ertastet), Abstand bis R + 0,38, keine Decke über dem Kopf.
  `probe` tastet bei dünnen Stangen ohne getroffene Seitenfläche von der Trefferstelle zurück, bis die Oberfläche aufhört (Kante).
- **Abstoßen** (`stepHang`): `H.turn` = Winkel Kamera ↔ Blick zur Wand (gedämpft), Figur dreht bis 0,62 rad mit, Rest in Bauch/Brust/Hals/Kopf (runner.js). Blick von der Wand weg (aim·n > 0,2) oder S + Leertaste →
  vel = Blickrichtung (mind. 0,35 von der Wand weg)·`hangKick` + up·`hangKickUp`. S allein lässt nicht mehr los (nur Strg/C).
- **Kamera** (play.js): frei hängend ruhig unter den Händen; an einer Wand hängend und umgedreht hoch über der Kante (hinter der Wand), Blick schräg nach unten in Kamerarichtung.
- **Animation:** frei hängend dreht `applyPendulum` die Figur um `H.grip` mit th aus der Bewegung (`freePend`); vorn Hüfte gebeugt, hinten gestreckt. Haltungen `hangSwing`, `hangTurn` (Gewicht nach |turn|).
  Prüfstrecke Bahn F (z 35): Stange 2,3 m, 4 cm (`bar()` in animed.js = Kreis-Prisma mit n entlang z). Vorführung `cy` = eigener Kamerawinkel.
- Badehose: `BASE_BOTTOM` = Noahs Netz (mesh.rev 1760). `cloneDesign` ersetzt ältere Kopien derselben id (kleinere rev) durch die Grundform, Farbe/Malerei bleiben.
- Testgelände: `TESTMAPS` „mauern“ (v0.23) und „kanten“ (v0.24). Test: Szenario-Bot `kante` (Wand hoch → hängen → Kamera drehen → abstoßen → Rand fangen → schwingen → hoch → Ziel, 6,7 s), Loslassen bei verschiedenen Winkeln.

## Neues Spielermodell vom 29.11.2026 (v0.24.1)
- Ablauf bei einem neuen FBX von Noah (Noah ändert nur Kleinigkeiten, Claude baut ein): neues FBX nach `model/quelle/Charakter_Polyrunner.fbx`, dann
  1. `node polyrunner/werkzeuge/figur_bauen.js dump` und `node polyrunner/werkzeuge/figur_bauen.js` (schreibt `figur.bin` mit Auto-Rig, `figur_roh.json` nicht hochladen),
  2. `node polyrunner/werkzeuge/rig_einbauen.js` (Noahs Rig, Gewichte),
  3. Vorher/Nachher vergleichen: Punktabgleich alt gegen neu (Verschiebung, Abweichung je Höhe). Das FBX vom 29.11. lag um 10,14 Rohdaten-Einheiten (≈ 2,1 cm) in z verschoben → `Z_SHIFT` in `figur_bauen.js`. Kommt ein weiteres FBX in derselben Lage, bleibt `Z_SHIFT`.
- **Kleidungsnetze hängen mit `src` (Punktnummer) an der Haut.** Ändert sich die Punktreihenfolge (jedes neue FBX tut das), muss man sie übersetzen:
  `node polyrunner/werkzeuge/modell_remap_bauen.js <alte figur.bin> <neue figur.bin>` schreibt `src/model_remap.js` (`MODEL_REV`, `REMAP`: je alter Hautpunkt der neue Punkt + geglättete Hautverschiebung, `migrateMesh`). Der Stoff wandert mit der Haut (Abstand bleibt).
  Netze tragen `mesh.model`; fehlt es (oder ist es kleiner als `MODEL_REV`), übersetzt `cloneDesign` das Netz beim Laden (gespeicherte Hosen, importierte `PolyRunner_Kleid_*.json`). `BASE_BOTTOM` (kleider_basis.js) ist schon übersetzt (`model: 2`). Beim nächsten Modellwechsel: `MODEL_REV` erhöhen und die Tabelle neu bauen, dabei die alte Tabelle als Zwischenschritt beachten (Netze mit `model: 1` brauchen dann 1→2→3, oder die Tabelle baut direkt 1→3 aus der alten figur.bin).
  `model_remap.js` steht in `MODULES` in `polyrunner.js` (Import-Map), sonst lädt das Spiel nicht.
- Haare: Wurzeln sind Weltpositionen auf der Kopfhaut, Kopf hat sich nur um wenige mm geändert → nichts nötig.

## Kleidung anliegend, Keyframes je Animation (seit v0.25)
- **Anliegen** (`design.fit`, 0…1, Regler „Am Körper anliegen“ im Kleidungs-Editor): 1 = `Cloth.update` setzt den Stoff direkt auf den Anker (Ruhepunkt, mit denselben Knochen-Gewichten wie sein Hautpunkt `src` gehäutet) und schiebt ihn nur aus der Haut (`pushOut`, Mindestabstand `mn`). Keine Physik. Zwischenwerte erhöhen die Rückstellkraft zum Anker (`kk`). Beim Greifen im Editor (`grabbed`) gilt immer die Physik. Standard in `cloneDesign`: Hosen mit eigenem Netz oder ohne Beinringe über 16 cm (Badehose, Slip) = 1, sonst 0.
- **Keyframes** (`runner.js`): `AKEYS[anim] = { body: [[t, lean°, hip cm]], parts: { uleg: [[t, x°, y°, z°]], ulegR: … } }`, Standard `KEYS_DEF`, Speicher `KEYS.akeys` (`polyrunner-akeys-v1`), geladen in `loadTune`. `evalTrack` = Catmull-Rom, zyklisch für `KEY_TIME` „c“ (Schleife) und „g“ (Gangzyklus: rechts = links bei t + 0,5, gespiegelt; eigene rechte Spur wird dort nicht benutzt). Sonst Paare: rechts = Spiegelbild links, außer es gibt `<teil>R`.
- Zeit je Animation: `keyTime` (Gang: `phase`; Stehen: 4-s-Schleife; Hängen: Hangel-Phase + 3-s-Schleife; Schwingen: Pendelphase aus th/om; Wand hoch: `climbT / dur` (neu `climbUp.dur` in move.js); Klettern/Flanke/Hochziehen: `C.k`; Sprung: 1 − vy/vy0; Landen: 1 − land/land0; Slide `slideT/0,45`; Rest Uhr je Animation `kclk`). Gespiegelt (`km`): Flanke/Hochziehen über Mauer `C.side < 0`, Schwung-Klettern `swingSide < 0`, Slide/Aufstehen Seite < 0, Umdrehen `turn < 0`.
- Anwendung: `keyStep` (Gewichte `kw` weich nachgeführt, Zeiten `kt`) und `applyKeys` nach den Gelenk-Federn, vor Pendel und IK. `ko` = Zusatz je Knochen, `limbIK` zieht ihn beim Zurückschreiben in `cur` wieder ab (sonst summiert er sich). `applyKeys(true)` = Vorschau bei Pause (aus `cur`, IK-Knochen `ikB` bleiben).
- Editor (`animed.js`): Zeitleiste `#pru-tl`, Spur = `part` („body“ oder Körperteil), `side`, `kSel` (gewählter Keyframe als Array-Referenz), `seek(t)` rechnet die Vorführung mit `simStep(1/120, true)` bis zur Stelle (Schleifen ab jetzt weiter, sonst Neustart), `frameStep`, `preview`. Export v2: `{ format: "polyrunner-anim", v: 2, pose, keys, faktoren }`. Einbauen: `keys` → `KEYS_DEF`, `pose` → `POSE_DEF`, `faktoren` → `ANIM`.

## Haare gelen (seit v0.25.1)
- Wurzel optional mit 5 weiteren Werten: `[x, y, z, nx, ny, nz, gruppe, gx, gy, gz, anheben, halt]` (`cloneHair` behält sie, wenn alle endlich sind). Ohne sie: natürliche Form wie bisher (`restDir(n)` = Schwerkraft auf die Kopfhaut projiziert, Anheben `LIFT0`).
- `makeStrand(…, gel)`: Startrichtung = Kämm-Richtung (auf die Kopfhaut projiziert) × (1 − anheben) + Normale × anheben; Durchhängen je Glied × (1 − 0,95·halt); `hug` = (1 − anheben)² · 0,85 zieht flach gegelte Glieder an die Kopfhaut (nur bis 3,5 cm Abstand, danach frei). Physik: Steifigkeit + 9·halt, Dämpfung + 0,3·halt, Schwerkraft × (1 − 0,9·halt), Wind × (1 − 0,8·halt).
- Charakter-Editor (`chared.js`): Werkzeuge `gel`/`wash`, `gelDab(hit, dir)` mischt Richtung/Anheben/Halt mit Gewicht Stärke × Abfall zum Pinselrand, `stroke()` nimmt die Zugrichtung seit dem letzten Schritt (ab 3 mm), Symmetrie gespiegelt (x, gx negiert). `hb.gs/lift/hold/onlyG` im UI-Speicher. „Gruppe ganz auswaschen“ = `hairCmd("washall")`.

## Gelenkpunkte im Animations-Editor (seit v0.25.2)
- Bei Pause Kugeln an den Enden der Körperteile (`BONE_PART`, `JTIP` in animed.js; Figur-Knochen `fig.b`, im Dummy-Modus `runner.b`). `jointDown`: Teil/Seite wählen, bei Paaren eigene rechte Spur anlegen (`setOwnR(true, true)`, Kopie dessen, was rechts gerade läuft; leere Spur bekommt einen neutralen Keyframe), gespiegelte Ausführung (`runner.km`) = Seiten getauscht und y/z negiert, dann `setKey()` an der aktuellen Stelle.
- `jointMove`: Ende des Knochens auf die Ebene senkrecht zur Blickrichtung → Drehung `setFromUnitVectors` (Welt) → in den Eltern-Rahmen → neue Euler-Winkel (XYZ) des Runner-Knochens → Differenz ÷ Gewicht der Animation (`kw`) in Grad auf den Keyframe. Sprünge > 0,9 rad je Schritt werden ausgelassen (Euler-Mehrdeutigkeit). Umschalt = nur y (Längsachse).
- Gangzyklus mit eigener rechter Spur (`<teil>R`): gilt zur selben Zeit t (runner.js `applyKeys`), ohne sie weiter links bei t + 0,5 gespiegelt.


## Stufensprung, Flug-Slide, freie Kamera (seit v0.26)
- Eingabe: `play.js` setzt `inp.rmb` (rechte Maus, Bot: `P.botRmb`), Kontextmenü auf der Leinwand gesperrt.
- Stufensprung (`move.js`, Block „Stufensprung“): `this.chain = { n, y, g, air, top }`. Rechte Maus + Lauf: waagrechter Strahl knapp über den Füßen findet eine Stufe (Höhe 0,12 … `hop`) innerhalb `R + Tempo·0,09` → Trittstein-Abstoß (vy reicht für Stufe + 0,2), n+1. Über eine Stufe hinweg auf eine höhere gelandet (`top`) zählt mit. Ab n ≥ 1 an einer Kante (Boden fällt ab) oder vor etwas Höherem als `hop` → großer Absprung `jump × chain2` (n wird 2) bzw. `× chain3` (n wird 3) + `chainFwd`. Kette endet bei losgelassener Maus, Landung nicht höher, > 1,4 s am Boden oder n = 3. `chainCd` 0,2 s gegen Doppelauslösung. Leertaste + rechte Maus startet mit n = 1.
- Flug-Slide: Q/E bis `airSlideWin` nach dem Absprung, Tempo × (1 + `airSlide` · Anteil), `this.airSlide`; Landung: kein Abrollen (`impact` mit `noRoll`), schnell genug → Boden-Slide. Pose: runner.js Slide-Zweig mit `s.airSlide`.
- Alt-Kamera (`play.js`): `freeCam` hält Lauf-/Blickrichtung (`by`), beim Loslassen `camBack` → Kamera dämpft zurück.
- Gemessen (Bot): Noahs Stufen-Map (Stufen 0,32/0,65 m, Mauer 2,32 m) mit rechter Maus über die Mauer, ohne davor gestoppt; Flug-Slide flach +28,7 % (Sprint), +21 % nach 0,1 s.

## Animations-Editor: Bild zurück, Keyframe am Abspielkopf (seit v0.26.1)
- `frameBack()` (← / Knopf „◀ Bild“): die Vorführung lässt sich nicht rückwärts rechnen, deshalb `seek(t − fd, null, tol)` mit feinen Schritten (1/480 s), Treffer beim Überschreiten der Zielstelle. `fd` = Weg je Bild, gemessen in `frameStep()`.
- `keyHere(create)`: Keyframe der gewählten Spur am Abspielkopf (angesprungene Raute `pinK`/`pinT` zählt, sonst ±0,4 %), mit `create` neu angelegt (Werte aus `evalTrack`). `setKey`, Gelenkpunkte und Keyframe-Regler gehen bei Pause immer darüber; `render()` setzt `kSel` bei Pause auf `keyHere(false)`. Ohne Keyframe zeigen die Regler den laufenden Wert.
- `seek(tt, K, tol)`: K = Raute, die danach als Keyframe an dieser Stelle gilt. Gezogene Raute → Abspielkopf springt mit.

## Animations-Editor überarbeitet (seit v0.26.2)
- Gelenkpunkte = Drehpunkte (Weltposition des Knochens, bei Figur „Charakter“ identisch mit dem Rig, geprüft), Linien Drehpunkt → `tipPos` (LineSegments `hl`), Name am Mauszeiger (`jointName` aus `RIG_JOINTS` + Körperteil). Ziehen: Versatz `J.o` (gegriffen am Drehpunkt, das Ende folgt der Mausbewegung). Der Dummy hat eigene Maße (`BONES` in runner.js).
- Aktiv/Stärke überall = `runner.kw[sel]` (`strength()`/`active()`, > 0,05) – dieselbe Stärke, mit der die Keyframes wirken. Zeile `#pru-ast`: Stärke-Balken + „gleichzeitig“ (andere kw > 0,1). Nicht aktiv bei Pause → Hinweis + Knopf „Zur Animation springen“ (`seek(curT)`), Keyframe setzen gesperrt.
- `td_<anim>`: Bedeutung von 0–100 % je Animation (unter dem Titel).
- Zeitbasis: Mini-Hüpfer `hop.dur` (Flugzeit, move.js), Stolpern `stunK` (Aufprall + Stolpern, move.js `stunDur`). Vorführung: Landeblock 2,4 m, Slide gehalten (`hold`), Hängen 3,3 s, Laufband startet mit Zieltempo.
- Prüfwerkzeug (flüchtig): /tmp/lt26/audit.js misst je Animation Anteil aktiv, max. Stärke, erreichte Zeit 0–100 %.

## Körpermaße, Schlüsselbein, Gewichte malen (seit v0.27)
- `Runner.setBody(body)`: Knochen-Abstände + IK-Längen (`this.L`: thigh, shin, uarm, larm, ankle) in Runner-Einheiten. `Figur.runnerBody()` liefert sie aus der eigenen Figur (Knochenposition ÷ k, larm + 4 cm Griffpunkt in der Handfläche). Gesetzt in `syncFig` (play.js, animed.js) und in `Figur.follow`. Dummy = `setBody(null)` = alte Konstanten. Gemessen: Hände beim Hängen/Hochziehen vorher 10–15 cm neben dem IK-Ziel, jetzt 0.
- Hängen: reichen die Arme nicht (`uarm + larm`), hebt `this.reach` den Körper (pivot) an, höchstens 0,35.
- `Figur.follow`: `spread` (Arme vom Körper) wird mit dem Hand-IK-Gewicht ausgeblendet, sonst rutschen die Hände vom Griff.
- `clavicle()` (runner.js, `CLAV` k/max): ab ~45° Armhebung (im Brust-Raum) dreht das Schlüsselbein um die Vorwärtsachse nach oben, Oberarm gegengedreht. Läuft vor dem Hand-IK.
- rig.js: `denseWeights` (Segment → Glättung mit `softB` je Körperteil → Tupfer `paint`), `applyDab`, `packWeights`, `computeWeights` = alles zusammen. Standard-Rig ohne softB/paint gibt bitgenau die Gewichte aus figur.bin. Tupfer `[Knochen, 1|-1|0, x, y, z, r, Stärke, gespiegelt]` in A-Pose-Koordinaten (unabhängig von Punktnummern).
- riged.js: Pinsel nur in der A-Pose (Treffer über ungeskinntes Hilfsnetz `pm`), dichte Gewichte `this.W` einmal je Figur, jeder Tupfer packt nur die betroffenen Punkte neu. Strich-Ende → `rigDirty()` (figur.js), damit Testlauf/Animations-Editor die Figur neu aus dem gespeicherten Rig rechnen.
- Noahs Rig mit Strichen fest einbauen: in `RIG_DEFAULT` eintragen (softB, paint) und `werkzeuge/rig_einbauen.js` laufen lassen (figur.bin neu), sonst passen Standard-Rig und figur.bin nicht zusammen.

## Standard-Charakter (seit v0.27.1)
`LOOK_DEFAULT` in figur.js (Haut, Augen, Brauen, Haare) und `BASE_BOTTOM` in kleider_basis.js (Badehose mit Netz rev 7621, Farbe, Stoffwerte, Malerei) = Noahs Export vom 01.12.2026 (`PolyRunner_Figur.json` / `PolyRunner_Kleid_Badehose.json`). `cloneDesign` stellt ältere Kopien der Grundform (kleinere `mesh.rev`) komplett auf diesen Stand um. Das Rig (`RIG_DEFAULT` in rig.js, Noahs `PolyRunner_Rig.json` vom 01.12.2026) steckt zusätzlich fest in `model/figur.bin` (neu gebaut mit `werkzeuge/rig_einbauen.js`).

## Checkpoints und Missionsmarker (seit v0.27.5)
- Daten: `map.cps` (Reihenfolge = Nummer), `map.mission` (Schalter). world.js: `CpArea` (Ebene + Viereck, `center`, `contains(p)` mit Höhe `-CP_LOW … CP_H` = -0,6 … 4 m über der Fläche), `addCp/removeCp/moveCp`, Anzeige `syncCps` (Fläche, Rand, Nummern-Sprite) in `cpGroup` (hängt in `world.group`, blendet mit den Strukturen aus), `setCpState({ done, t })` = Spielanzeige (nächster gelb pulsierend, erreichte blass, keine Nummern), `null` = Editor.
- Editor: Werkzeug `cp` (Taste K), zeichnet über `startDraw(h, e, true)` immer ein Viereck, kein Hochziehen (`endDraw`, Mindestfläche 0,25 m²), nur ebene Flächen (n.y ≥ 0,7). `,`/`.` über einem Checkpoint = `moveCp(-1/+1)`. Ecken der Checkpoints sind Einrastpunkte. Leiste `#pru-ctx-cp` (Anzahl, Drehung, Schalter `#pru-mission`).
- Testlauf (play.js): `checkCps` jedes Bild (höchster noch nicht erreichter Checkpoint, der die Füße enthält → `cpDone`, `cpAt`), Meldung `#pru-cpmsg`. `respawnCp` (R): Mitte des Checkpoints, Blick zu `nextTarget()`, Uhr läuft weiter, auch aus `fail`. Shift+R / ohne Checkpoint = `restart`. Ziel ab Start nur mit allen Checkpoints. `missionMarker()`: Projektion von `nextTarget()` + 1,4 m, außerhalb des Bildes an den Rand (Pfeil gedreht), Text Nummer/Ziel + Meter.

## Großer Speicher (seit dem Update vom 04.12.2026)
Große Schlüssel (Liste `BIG` in `src/core.js`) liegen in IndexedDB (Datenbank `colorspace-big`, Tabelle `kv`, Schlüssel wie vorher), nicht im localStorage, den sich alle Apps von Color Space teilen (≈ 5 Mio. Zeichen). `core.js` liest sie beim Laden einmal in `MEM` (Top-Level-`await bigInit()`), `store.get/raw` bleiben dadurch synchron; `set/setRaw` schreiben in `MEM` und asynchron nach IndexedDB. Alte localStorage-Einträge werden beim Start übernommen und erst gelöscht, wenn die Kopie gleich zurückgelesen wurde (sonst bleibt der Schlüssel im localStorage, `KEEP`). Ohne IndexedDB läuft alles wie früher. Neue große Daten: Schlüssel in `BIG` eintragen. Löschen über `store.remove(k)`. Three.js liegt seit diesem Update in `lib/three/`.

## Gelände, Texturen, Vegetation (seit v0.28)
- `terrain.js`: Höhenraster 384 × 384 Zellen à 0,5 m (`T_SIZE` 192 m um die Mitte), glattes Netz in 12 × 12 Kacheln (`T_CH` 32), abwechselnde Diagonale; `heightAt`/`normalAt` rechnen exakt auf den Dreiecken, außerhalb 0. Pinsel aus Leaarn (`sculpt` raise/lower/smooth/flatten/noise, `erode`), Rand (`EDGE` 2 Punkte) bleibt auf 0. Gewichte Gras/Erde/Sand je Punkt (`w`, Uint8 × 3), `paintAt(…, yRef)` malt nur in Pinselhöhe. Speichern `map.terrain` = `{size, res, h, w}` mit Lauflängen + base64 (`packRLE`). `active` = false, solange nichts geformt/gemalt ist (dann kein Gelände, volle Bodenplatte).
- Bodenplatte: `engine.groundHole(sz)` – bei aktivem Gelände Platte mit Loch, fest an der Mitte (sonst würde sie Senken verdecken).
- Physik: `world.collideSphere` gegen die Dreiecksebene unter der Kugel, `world.ray` → `groundRay` rechnerisch (senkrecht exakt, sonst Schritte + Eingrenzen), Treffer im Raycaster-Format (`object` = `terrain.group`, `terrain: true`).
- `textures.js`: `surface(hex, {vertex | map})` = concrete-Material + Gras/Erde/Sand im Shader (`pruTex`), Ränder mit Rauschen ausgefranst. Gelände: Attribut `tw`. Strukturen: Malkarte je Struktur (`Prism.layout`: oben Deckel als Rechteck, darunter Seiten als Streifen Umfang × Höhe, 4 px/m, max. ~1000 px), Attribut `pu`, `DataTexture`; gespeichert in `d.tx = {D, w, h, p}`. `world.paintStructs` malt Pixel im 3D-Umkreis; Mischen `mixPaint` (Zielschicht hoch, andere verdrängt).
- `vegetation.js`: Gras-Pinsel aus Leaarn (Halm-Modelle, Wind, Gruppen), nur Gras/Blumen (keine Kollision). Je Pflanze `[x, z, Drehung, Größe, y]`, `y = TER` folgt dem Gelände. `world.surfaceAt` sucht die Oberfläche (Gelände oder Struktur), `revalidate` entfernt Pflanzen gelöschter Strukturen. Kacheln 32 m, Sichtweite 110 m (im Editor alles sichtbar). Wind/Sichtweite über `engine.ticks` (je Bild in `engine.render`).
- Editor: Werkzeuge Gelände (T), Textur (G), Vegetation (V), Feld `#pru-brush`, Einstellungen `bs` in `polyrunner-ui-v1`, `[`/`]` Radius, Rückgängig je Strich (bei Gelände max. 40 Schritte). `world.sync()` schreibt Gelände/Malkarten/Pflanzen erst beim Speichern bzw. Schnappschuss in die Map.

