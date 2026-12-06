# Leaarn – Aufbau

Lernspiel für Klasse 5–10. Man läuft in 3rd Person durch sein Zuhause (Hub), löst am Schreibtisch mit Laptop Lernaufgaben
und verdient damit Geld, von dem man sich später Neues kaufen kann (bessere Häuser, ein Auto, …).
Grafik im Low-Poly-Look von Poly Racer, viele Module sind aus Poly Racer übernommen. Three.js r170 kommt aus `lib/three/` (nicht doppelt im Repo).

Die Startseite lädt nur `leaarn.js` (Lader). Er meldet seine Module in einer **gemeinsamen Import-Map mit Poly Racer** an
(`window.CSImport`, Browser erlauben meist nur eine Import-Map), jedes Modul bekommt den Cache-Stempel der Startseite.
Neue Module: in `MODULES` in `leaarn.js` eintragen.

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
| `learn.js` | Lernmodus am Laptop: Fächer → Themen → Runde (10 Aufgaben) → Ergebnis mit Belohnung |
| `stats.js` | Statistiken im Laptop (seit v0.14): Lernzeit/Geld je Tag (Woche/Monat, echtes Datum), Runden je Fach, meistgelerntes Fach; Daten aus `save.log` |
| `items.js` | Gegenstände (`ITEMS`, Symbole als SVG), Inventar im Spielstand (`save.inv`, 36 Plätze: 0–8 Schnellauswahl), `give`, `move`, `has` |
| `inventory.js` | Schnellauswahl (1–9) und Rucksack (I) mit Ziehen und Ablegen |
| `musik.js` | Ghettoblaster: CDs (Gegenstände mit `kind: "cd"`, `src`) abspielen, Lautstärke nach Abstand |
| `save.js` | Spielstand: Geld, Zwischenkonto (`offen`, seit v0.12), Lernstatistik je Fach/Thema |
| `sound.js` | Kassen-Klingel beim Einsammeln (eigene Datei `leaarn/sounds/kasse.mp3` wird bevorzugt, sonst synthetisch), Münz-Tick |
| `faecher/` | **ein Modul je Schulfach** (siehe unten), `index.js` = Liste, Aufgabenformat, Belohnung, Prüfen |
| `faecher/wortliste.js` | Englisch-Vokabeln (seit v0.15): die 2500 häufigsten englischen Wörter, eine Zeile je Wort (`englisch=deutsch=Thema=Wortart`) |
| `faecher/vokabeln.js` | Vokabeltest (seit v0.15): Themengebiete, Schwierigkeit, Prüfen mit Synonymen und Tippfehlern, Belohnung |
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

## Fächer und Aufgaben

Je Fach eine Datei in `src/faecher/` (Klasse 5–10): mathe, deutsch, englisch, fremdsprache (Französisch/Latein/Spanisch),
biologie, chemie, physik, geschichte, erdkunde, politik, wirtschaft, religion (Religion/Ethik), kunst, musik, informatik.

```js
export default {
  id: "mathe", name: L2("Mathe", "Maths"), kurz: "M", farbe: "#ED6A5E",
  spiele: [ … geplante Spielarten … ],
  themen: [
    { id, name: L2(…), klasse: 5, art: "eingabe" | "mc" | "wahrfalsch", anzahl: 10, info: L2(…),
      aufgaben: [ … ]            // feste Liste, davon werden 10 gezogen
      erzeugen(R) { … }          // oder berechnet (R = Zufall)
      geplant: true }            // noch ohne Aufgaben → „bald“
  ]
};
```
Aufgaben: `eingabe` `{ frage, antwort }` (antwort darf eine Liste sein), `mc` `{ frage, optionen, richtig }`, `wahrfalsch` `{ frage, richtig }`,
`farbe` (Kunst, seit v0.11: Farbe per Ziehen mischen, Modus `mischen` = A + ? = Ziel, `raten` = A + B = ?; Darstellung in `learn.js` → `renderFarbe`).
Belohnung je Runde (`belohnung` in `faecher/index.js`): Standard 10/10 = 150 €, 5–9 = 75 €, 1–4 = 25 €, 0 = 5 €.
Eigene Stufen je Thema mit `lohn: [{ ab: 5, euro: 100 }, { ab: 1, euro: 25 }, { ab: 0, euro: 5 }]` (Farb-Spiele, 5 Durchgänge).

Zwischenkonto (seit v0.12): Belohnungen gehen erst aufs Zwischenkonto im Laptop; „Belohnungen einsammeln“ oder Aufstehen bucht sie aufs Spielerkonto (Kassen-Klingel, fliegende Scheine in `play.js` → `collect`).

Color Guesser (seit v0.12, art `guess`): Farbe 4 s zeigen (`zeigen`), dann HSB-Regler; Bewertung 0–10 aus CIEDE2000-Abstand (`rating` in `farben.js`), 5 Runden, `wertung(scores)` im Thema: Summe aufgerundet in Euro + Bonus, wenn alle Runden über 5/7,5/9 (+25/50/125 €, nur höchste Stufe).

Vokabeltest (seit v0.15, art `vokabel`, Englisch, zwei Themen `vokabeln-de` / `vokabeln-en`): Thema mit `setup: true` → vor dem Start Einstellungs-Seite
(Themengebiet `kat`: `alle`, `k:<Thema>`, `w:<Wortart>`; Schwierigkeit `lvl` 0–2 = Drittel des Bereichs nach Häufigkeit; gemerkt in `leaarn-ui-v1` → `vok`).
5 Wörter gleichzeitig, jedes einzeln bestätigen (`renderVok`/`vConfirm` in `learn.js`). Punkte je Wort: 2 richtig, 1 Tippfehler (bis 3 Buchstaben keiner, 4–6 einer, ab 7 zwei;
kein Tippfehler, wenn die Eingabe selbst ein anderes bekanntes Wort ist), Synonym-Bonus fürs zweite Wort nach Komma (+2/+1, nur wenn das erste zählt).
Bei Deutsch → Englisch zählen alle englischen Wörter, die dieselbe deutsche Übersetzung haben (groß → big, large, tall …). Schreibvarianten (`color|colour`) und
männlich/weiblich (Lehrer/Lehrerin) zählen als dasselbe Wort. Gleichlautende Wörter (Hotel, Hand) höchstens eins je Durchgang.
Belohnung `VOK_LOHN`: 0 = 5 €, 1–5 = 25 €, 6–9 = 75 €, 10 = 150 €, über 10 = 250 €, mal 1 / 1,3 / 1,6 je Schwierigkeit (aufgerundet).

Periodensystem (Chemie, seit v0.19.1, art `pse`, Thema `periodensystem`): Daten und Regeln in `faecher/elemente.js` (118 Elemente mit Name,
Alternativnamen, Masse, Kategorie, Zustand; Periode/Gruppe/Platz und Elektronen pro Schale werden berechnet, `FAKT` = Wissenswertes).
Setup-Seite = erkundbares Periodensystem (`renderPseSetup`, Klick klappt die Infokarte neben dem Element auf), dann 5 Runden Symbol → Name
(`renderPseQ`/`pCheck`/`pNext`), Punkte 2/1/0 wie beim Vokabeltest, Schwierigkeit in `STUFEN_PSE` (gemerkt in `leaarn-ui-v1` → `pse`).

Schalenmodelle bauen (Chemie, seit v0.19.2, art `schale`, Thema `schalenmodell`): 2 Elemente, Modell `{ p, n, sh }` bauen
(`renderSchaleQ`, `sDraw`, `sBtn`, `sEl`; Rechtsklick auf eine Schale = Elektron weg), Wertung `schaleBewerte` in elemente.js
(je 1 Punkt: Protonen, Neutronen = gerundete Masse − Z, Schalen = Periode, Elektronen gesamt, Verteilung; auf Leicht/Mittel sind die Neutronen vorgegeben und gesperrt – Flag `nfix` in `STUFEN_SCHALE`, seit v0.19.3). Ausklappbares Periodensystem `sPanel`
(Element gewählt → nur dessen Infos, ohne Schalenverteilung). Stufen `STUFEN_SCHALE`, gemerkt in `leaarn-ui-v1` → `schale`.

Element-Steckbrief (Chemie, seit v0.19.4, art `steck`, Thema `steckbrief`): 1 Element (nur Hauptgruppen bis Radon), 9 Felder `STECK_FELDER`
(Symbol, Hauptgruppe über römische Knöpfe, Periode, Ordnungszahl, Elektronen, Valenzelektronen, Protonen, Neutronen, Atommasse gerundet), je 1 Punkt,
alle 9 richtig = +1 Bonuspunkt (`steckBewerte`/`steckSoll` in elemente.js). UI `renderSteckQ`/`tCheck`/`renderSteckDone`, Periodensystem wieder `sPanel`
(auf Schwer `spse.lite`: Karte zeigt nur Ordnungszahl und Masse). Stufen `STUFEN_STECK`, gemerkt in `leaarn-ui-v1` → `steck`.

Länder raten (Erdkunde, seit v0.19.5, art `karte`, Thema `laender-raten`): Logik in `faecher/laenderraten.js` (`KARTEN`, `STUFEN_KARTE`, `laenderZiehen`,
`landBewerte` 2/1/0 → 1 / ½ / 0 Punkte, `laenderWertung`), Namen und Schwierigkeits-Gruppen in `faecher/laender.js` (`LAND`, `BUNDESLAND`, `GRUPPEN` je Karte
leicht/mittel/schwer). Karten `faecher/karte_<id>.js` (SVG-Pfade, aus Natural Earth 1:50m bzw. deutschlandGeoJSON mit mapshaper erzeugt, flächentreue Projektion,
werden erst beim Spielen per `import()` geladen). UI `renderKarteQ` / `kMark` / `kOpen` (verschiebbares Fenster) / `kCheck` / `renderKarteDone`, gemerkt in `leaarn-ui-v1` → `karte`.
Stufen: Leicht = Gruppe 1, Mittel = 7 aus Gruppe 2 + Rest Gruppe 1, Schwer = 6 aus Gruppe 3 + Rest Gruppe 2. Deutschland, Südamerika, Ozeanien ohne Stufen.

Element-Fenster (seit v0.19.6): `winPlace(fenster, art, [[Selektor, Gewicht], …], schonen)` setzt Info-Fenster an die freieste Stelle im sichtbaren Laptop-Inhalt
(Raster-Suche, gewichtete Überdeckung) und macht sie an `[data-wdrag]` verschiebbar; die verschobene Stelle wird je Spielart gemerkt (`this.wpos`).
Spiel 1: `#le-pinfo` liegt jetzt direkt im Laptop-Inhalt. Spiel 2/3: Klick im Periodensystem → `sPick` → Schublade zu, `sFloat` zeigt `#le-sfloat`.

Fach-Boni (seit v0.19.4, `faecher/boni.js`): Liste `BONI` mit Fach, Prozent und Ende (deutsche Zeit). Wirkt in `finish()` nach dem Stufen-Faktor,
vor dem Fokus-Bonus; Banner mit Timer auf der Fach-Kachel (`bonusTag`) und über den Themen (`bonusBar`), Timer `bTick` jede Sekunde.
Abgelaufene Einträge wirken nicht mehr; für den nächsten Bonus einfach einen Eintrag ergänzen.

Stufen statt Jahrgänge (seit v0.15): `klasse` 5–6 = Basics, 7–8 = Fortgeschritten, 9–10 = Experte, `stufe: "alle"` = Alle Stufen.

Farbmischen (`faecher/farben.js`): Farbe = Pigment-Anteile [Rot, Gelb, Blau, Weiß, Schwarz], Mischen = gleiche Teile.
Rot/Gelb/Blau werden über den RYB-Würfel (wie Malfarben, Itten) in RGB umgerechnet, Weiß/Schwarz danach beigemischt. Neue Malfarben in `PAINTS` eintragen.
Noah liefert Themen (Fach, Klasse, Inhalt), Claude macht daraus Aufgaben und – je nach Fach – eigene Spiele.

## Fokus (seit v0.17)

`leaarn-save-v1` → `fokus` (0…1). `Play.focusTick`: lädt nur, solange im Laptop eine Lern-Challenge läuft (`learn.view === "quiz"`), mit `1/300` je Sekunde
(leer → voll in 5 Min.), sinkt in der offenen Welt mit `1/600` je Sekunde (voll → leer in 10 Min.), steht im Laptop-Menü und in der Pause. Gespeichert etwa alle 5 s.
Voller Fokus beim Abschluss einer Runde: Belohnung × 1,15 aufgerundet (`Learn.finish`, `q.boost`). Werte in `FOKUS` (save.js).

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

## Spanisch (seit v0.20.3)
Das Fach mit der ID `fremdsprache` heißt jetzt Spanisch (ID bleibt wegen Statistik und Boni). Vokabeltest wie Englisch: `faecher/vokabeln.js` baut mit `sprache(RAW, code)` den Test für eine Sprache (`VOK_EN`, `VOK_ES`); Wörter in `faecher/wortliste_es.js` (gleiches Zeilenformat, Formen mit `|`, Nomen mit Artikel). Themen tragen `vok`, `optKey` (Einstellungen in leaarn-ui-v1 → `vokEs`) und `regeln`.

## Kleidung und Klamottenladen (seit v0.21)
`src/kleidung.js`: 48 Formen (`FORMEN`, je Slot kopf/hals/ober/jacke/hose/schuhe) × 2 Varianten (`V`, Farben/Muster streifen, karo, tarn, block) = 96 Artikel mit IDs `kl_<form>_<n>` (nie umbenennen). Muster sind Teilkästen, keine Texturen. `koerper(look)` baut die Figur je Glied (player.js `figure`, Schaufensterpuppen über `puppeParts`). Getragen: `save.char.outfit` (Item-IDs), geändert mit F am Kleiderschrank (`src/outfit.js`). Läden: Regale/Ständer in houses.js mit `laden` kl-acc, kl-pulli, kl-mantel, kl-hose, kl-schuhe (shop.js).
Steckbrief: großes Periodensystem `bigPse()` in learn.js.

## Dächer, Säulen, Wandfarben, Pool (seit v0.21.1)
Dach/Giebel: `rise` (Steigung je Zelle, 22,5° = tan 22,5°), `ridge` = Firststück (zwei halbe Schrägen zur Zellmitte, r gerade/ungerade = First-Richtung). Giebel f = 2 = Spitze. Säulen: obj mit `col` (eigener Platz „c“). 1/4-Wand: `quarter`. Geländer: Handlauf über die ganze Kante, Pfosten (`rposts`) an den Enden.
Wandfarben: Index 7 eines Wandteils `[[Farbe, Stil] | null (Seite entlang der Kanten-Normale = außen), [Farbe, Stil] | null]`, Stile `WSTIL`, gebaut als dünne Farbschicht (`paintOver`). Werkzeug im Haus-Editor: Kategorie „paint“, Palette `PAL`.
Pool: Bodenteil `pool`; `poolParts` baut Rand + Becken. Becken liegt unter dem Weltboden: Maske schreibt Stencil, `POOL_F` setzt dort die Tiefe zurück, dann Inneres und Wasser (Renderer mit `stencil: true`). Nicht begehbar (Kasten-Kollision).
Licht: Gelände `castShadow`, Sonne in engine.js (Kern, Strahlen, Schein), Linsenreflex `flare()` mit Verdeckung über `world.sunBlocked`. Figur: `SCALE` 0,9 in player.js.

## Minispiele (seit v0.22)
Ein Minispiel ist ein Thema mit `art: "spiel"`. learn.js bleibt allgemein: Einstellungen (`renderGSetup`, Stufen-Regler `data-gl`, gespeichert in leaarn-ui-v1 unter `g_<Thema-ID>`), Kopfzeile `gHead`, Ende `gEnd(punkte, details)` → `finish()`, Ergebnis `renderGDone`. Das Spiel selbst ist ein Objekt `spiel = { render(L, a), click(L, e), key(L, e), input(L, e), review(L, q) }`; Zeitgeber laufen in `L.pt` (Intervall) / `L.ptm` (Timeout) und werden von `gStop()` bei Start, Navigation und Ende gelöscht.
Gemeinsames in `faecher/spiele.js`: `stufen()` (Leicht/Mittel/Schwer, Faktor 1 / 1,3 / 1,6), `wertung()` (0–10 Punkte → 150 / 75 / 25 / 5 € wie beim Periodensystem), `minispiel()`, `mcSpiel()` (Multiple Choice mit Erklärung).
Spiele: `kopfrechnen.js` (Mathe), `fehler.js` (Deutsch und Englisch, Sätze mit `{falsch|richtig}`), `familia.js` (Spanisch, Stammbaum, Hinweise werden aus den Verwandtschaften erzeugt und sind immer eindeutig), `tierklassen.js` (Biologie), `phaenomene.js` (Physik), `zeitstrahl.js` (Geschichte).

Mathe seit v0.23: `aufgaben.js` ist ein gemeinsamer Ablauf für Aufgaben mit Eingabefeldern (`zahl` mit Toleranz, `bruch` – 3/8, 0,375 und 37,5 % zählen gleich –, `wahl` als Knöpfe; optional `nachher` ersetzt nach dem Prüfen das Bild). Darauf laufen `mathe7.js` (Wertetabelle füllen, Rabatt-Shop, Fläche & Umfang, Glücksrad-Wette) und `symmetrie.js` (Achse oder Punkt?, Symmetrien werden aus den Koordinaten berechnet). Eigene Abläufe haben `termwaage.js` (Gleichungen an der Balkenwaage, Zustand a·x + b = c·x + d) und `winkel.js` (Schenkel ziehen, Pointer-Events direkt am SVG).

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

## Update v0.29
Karte: neue `leaarn/maps/hub.txt`, Kennung `STD_MAP = "hub-2"` (sceneio.js). Gespeicherte Szenen mit `hub-1` werden einmal ersetzt. Für die nächste Karte die Kennung wieder hochzählen.
Zeiten-Tabelle: `faecher/zeiten.js`. Verbliste `VERBEN` (Infinitiv|Präsens 6 Personen|Präteritum 6 Personen|Partizip II|h/s|r/u), weitere richtige Formen mit "/". Die Zeiten werden aus Präsens, Präteritum, Partizip und Hilfsverb gebildet (`ZEITEN`), die Stufen stehen in `STUFE` (Zeiten, Zeilenzahl, Vorgabe gemischt oder alles Präsens, Verb-Auswahl, Merkhilfen).
Länder raten: eigene Lohn-Tabelle `LAENDER_LOHN` (PSE_LOHN × 1,5, aufgerundet) in laenderraten.js; `pseTiers(faktor, punkte, tabelle)` zeigt sie an.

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

## Update v0.32: neue Standardkarte, Mathe-Aktion

- **Standardkarte:** `leaarn/maps/hub.txt` ist Noahs aktualisierte Hub-Karte, Kennung `hub-3` (`STD_MAP` in `sceneio.js`). Eine gespeicherte Szene mit älterer Kennung wird beim nächsten Start einmal ersetzt. Für die nächste Karte: Datei austauschen und die Kennung in beiden Stellen hochzählen.
- **Fach-Aktionen:** in `faecher/boni.js` steht je Eintrag `{ fach, pct, bis }`. Aktuell Mathe +50 % bis 03.12.2026 00:00 (deutsche Zeit). Banner und Countdown erscheinen automatisch, danach wirkt der Eintrag nicht mehr.

## Speicher im Browser

`leaarn-scene-v1` (Map), `leaarn-save-v1` (Geld, Lernstatistik), `leaarn-houses-v1` (Häuser aus dem Haus-Editor),
`leaarn-settings-v1`, `leaarn-ui-v1`, `leaarn-dev` (Dev-kit-Code **282828**, seit v0.30).

## Geplant

Laden/Kaufen (bessere Häuser, Möbel), Treppen und begehbare Obergeschosse, Auto kaufen und über die Map fahren (car.js/drive.js stehen bereit,
Kollision Auto ↔ Haus fehlt noch), weitere Fächer und Spielarten, Orte auf der Map mit Aufgaben.

## Voller Browser-Speicher (seit v0.32.1)
Alle Apps von Color Space teilen sich einen localStorage (Chrome: ≈ 5 Mio. Zeichen). Die Leaarn-Map (`leaarn-scene-v1`) allein belegt gut 2 Mio. Zeichen, Raycrr hat eine eigene Kopie. Ist der Speicher voll, schlagen `store.set`/`setRaw` fehl → Ereignis `le-storefull`, main.js zeigt eine Warnung mit den größten Einträgen (`storeUsage`, `kb` in core.js). Dev-kit: `unlockDev()`/`isDev()` merken die Freischaltung im Speicher der Seite (Rückfall sessionStorage), damit der Code auch bei vollem Speicher sofort wirkt.

## Großer Speicher (seit dem Update vom 04.12.2026)
Große Schlüssel (Liste `BIG` in `src/core.js`) liegen in IndexedDB (Datenbank `colorspace-big`, Tabelle `kv`, Schlüssel wie vorher), nicht im localStorage, den sich alle Apps von Color Space teilen (≈ 5 Mio. Zeichen). `core.js` liest sie beim Laden einmal in `MEM` (Top-Level-`await bigInit()`), `store.get/raw` bleiben dadurch synchron; `set/setRaw` schreiben in `MEM` und asynchron nach IndexedDB. Alte localStorage-Einträge werden beim Start übernommen und erst gelöscht, wenn die Kopie gleich zurückgelesen wurde (sonst bleibt der Schlüssel im localStorage, `KEEP`). Ohne IndexedDB läuft alles wie früher. Neue große Daten: Schlüssel in `BIG` eintragen. Löschen über `store.remove(k)`. Three.js liegt seit diesem Update in `lib/three/`.

## Auto-Ersteller wie Raycrr (seit v0.33)
`carbau.js`, `careditor.js`, `carmesh.js` und `autos.js` sind inhaltlich gleich wie in Raycrr (nur `rc`→`le`, `raycrr-`→`leaarn-`): Proportional Editing (`prop`/`propR`/`propH`, Taste O), Rückgängig-Pfeile `#le-ceundo` (CSS in main.js), Reifen `TIRE_N` 64 mit `feinReifen` für alte 12er-Reifen. Autos sind damit zwischen beiden Spielen austauschbar. Bei künftigen Änderungen am Auto-Ersteller beide Spiele gleich halten.

## Update v0.34 (06.12.2026)
- Fach-Boni (`faecher/boni.js`): `fach: "*"` gilt für alle Fächer; `bonusTxt(pct)` zeigt volle Hunderter als Faktor (200 % → „3×“). Aktion: 3× Geld bis 06.12. 23:59.
- Fokus bis 150 % (`FOKUS.max`, `fokusBonusVon`): ab 100 % +15 %, bei 150 % +30 %. Leisten zeigen 0–150 % mit Strich bei 100 %.
- Fokus-Fach (`save.fokusFach = { d, f }`, `heute()` = Datum deutscher Zeit): Abfrage `askFokusFach()` in play.js einmal am Tag, +30 % (`FOKUS_FACH`) auf dieses Fach. Reihenfolge der Boni: Fach-Bonus → Fokus-Fach → Fokus.
- Kopfrechen-Kette leichter (`TEMPO`, `GEN` in kopfrechnen.js). Zeitstrahl-Sprint: 30 neue Ereignisse. Länderraten Deutschland: 5 Runden à 2 Punkte (`runden`, `rundenWert`).
- Kamera drinnen: keine Draufsicht mehr, Decke bleibt (cutAbove nur noch am Schreibtisch und beim Einrichten), Abstand max. 2,3 m, unter der Decke, FOV +15°.
- Fahrkamera: Versatz zum Auto (`camRel`, `lookRel`) wird geglättet statt der Weltposition – kein Zurückfallen mehr bei Tempo; bei hohem Tempo bis 1,5 m weiter weg (`camX`).
- Lambotti Faro (`faro`, 85.000 €) in spielautos.js, in hub.txt auf dem freien Stellplatz im Autohaus. `nachruesten()` (sceneio.js) setzt ihn einmal auch in gespeicherte Szenen.
- Map-Editor: Autos per Klick aufs Modell wählen (`objHit`), Rahmen ums gewählte Objekt (`obox`), Liste „Platzierte Autos“ mit Auswählen/Entfernen.

## Update v0.35 (06.12.2026)
- Villa Sensei neu (Noahs Export) in haeuser.js, Standardkarte neu (`maps/hub.txt`, `STD_MAP` = hub-4; doppelter Lambotti auf derselben Rampe entfernt).
- Giebel färbbar: Index 7 wie bei Wänden ([außen, innen], nur die Farbe, Stil wird bei Giebeln nicht genutzt), `gableParts(…, paint)`, Malen im Haus-Editor (`paintAt`).
- Treppen (`kind: "stair"`, `treppe-holz`, `treppe-holz-offen`, `treppe-beton`, Kategorie „Böden & Treppen“): 4 Zellen lang, eine Etage hoch, Richtung r. `stairCells`, `stairHeight`, `b.stairs`; Böden/Flachdecken der nächsten Etage über der Treppe fallen weg (Treppenloch), Geländer als Kollision. Figur: `groundAt` nimmt die Treppe als schräge Fläche (Stufen-Regel 0,45 m, von der Seite nicht betretbar), `player.onStair`; Kamera drinnen darf auf der Treppe bis unter die Decke der nächsten Etage.
- Spanisch-Vokabeltest: Lehrbuch-Kategorien (`sprache(raw, L, buch)`, Bereich `u:<id>`, `VOK_ES.BUCH`), erste: „Unidad 3 – Mi comunidad: Andalucía“ (`RAW_ES_UNIDAD3` in wortliste_es.js, 81 Wörter aus Noahs Vokabelbuch). Nicht in „Alle Wörter“; Schwierigkeit über die Häufigkeit aus der großen Liste.

## Update v0.36.1 (06.12.2026): Spanisch „Tabelle ausfüllen: pretérito indefinido“
- `faecher/indefinido.js` (Minispiel, `INDEFINIDO_TABELLE`, ersetzt das geplante Thema in `fremdsprache.js`, Modul in `leaarn.js`): Tabelle aus Noahs Buch (hablar, comer, vivir, ser/ir × yo … ellos), 24 Zellen. Wort anklicken → Zelle (oder umgekehrt), Klick auf gesetztes Wort nimmt es zurück.
- Stufen: Leicht = 24 Tabellenformen; Mittel + 8 aus `FREMD_MITTEL` (Presente, Imperfecto, Perfecto); Schwer + 8 davon + 8 aus `FREMD_SCHWER` (fehlende/falsche Akzente, falsche Endungen, Subjuntivo). Punkte = 10 × richtig / 24, Belohnung wie alle Minispiele.
- Tipps (`TIPPS`, Knopf in der Seitenleiste): Regeln aus Noahs Hilfsblatt (Zeitangaben, Abgrenzung perfecto, Bauplan, Akzente, -ste/-steis, -ron, ser = ir, unregelmäßige Stämme) ohne die Tabellenwörter.
