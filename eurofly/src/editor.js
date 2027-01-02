// ===== editor.js · Map-Editor (aus dem Developer Tool von Poly Racer): Gelände, Malen, Straße, Vegetation, Häuser, Umgebung, Datei =====
// Kamera: rechte Maustaste drehen, mittlere Maustaste (oder Umschalt + rechte) verschieben, Mausrad zoomen, WASD bewegen.
import * as THREE from "three";
import { t, addTexts, L2, tl, clamp, lerp, el, esc, fmt, store, KEYS, PR } from "ef/core.js";
import { LAYERS, ASPHALT, rasterFuer, MAP_STD } from "ef/terrain.js";
import { TYPES } from "ef/vegetation.js";
import { Road, TYPEN, BREITE } from "ef/road.js";
import { OBJEKTE, objName, istAuto, einrasten, KAM_DEF, kameraPose, kameraFokus, objHoehe, hologramm } from "ef/objekte.js";
import { HG, HG_LISTE, istHalle, andocken, halleHoehe, hologrammHalle, imGross } from "ef/hangar.js";   /* Reiter „Spieler“ (v0.43) */
import { HOLO } from "ef/objekte.js";
import { airportAt } from "ef/airport.js";
import { spielAuto, farbName, SPIELAUTOS } from "ef/spielautos.js";
import { GateMarkers, gateAt, normRace, raceOk } from "ef/race.js";   // Rennstrecke (seit Raycrr v0.12)
import { download, dateiText, loadText, autosave, loadStandard, holeText, STD_MAP, STD_FILE, STD_NAME } from "ef/sceneio.js";
import { inPoly, KINDS, textSprite } from "ef/airport.js";   // Flughäfen (seit v0.16)
import { WATER_DEF, WATER_KEYS } from "ef/wasser.js";   // Wasserspiegel (seit v0.17.6)
import { ImportUI } from "ef/importui.js";   /* Gelände-Import aus Höhenkarte + Biome-Maske (seit v0.19) */
import { StadtUI } from "ef/stadtui.js";   // Infrastruktur- und Stadtflächen-Werkzeug (seit v0.17)
import { HOUSES } from "ef/haeuser.js";
import { HouseInst, MAT } from "ef/houses.js";
import { StaedteUI } from "ef/staedteui.js";   /* Städte mit Straßennetz (v0.77) */
import { STILE, bautenPinseln, bautenAnStrasse, stilLaden, typInfo } from "ef/bauten.js";   /* Gebäude-Pinsel (seit v0.15) */

const euro0 = (n) => n.toLocaleString("de-DE") + " €";
addTexts({
  oAutos: L2("Autos (zum Platzieren, z. B. im Autohaus – im Spiel kaufbar)", "Cars (to place, e.g. at a dealership – buyable in game)"), oLack: L2("Lackfarbe dieses Autos", "Paint of this car"), oAnker: L2("Autos rasten im Autohaus auf Rampen und Stellplätzen ein (näher als 3 m).", "Cars snap onto ramps and display spots in the dealership (closer than 3 m)."),
  tRace: L2("Rennen", "Race"), raTitle: L2("Rennstrecke", "Race track"), raMode: L2("Modus", "Mode"), raLap: L2("Runden", "Laps"), raOne: L2("One-Way", "One-way"), raLaps: L2("Anzahl Runden", "Number of laps"),
  raSet: L2("Klick setzt", "Click places"), raStart: L2("Start", "Start"), raSF: L2("Start/Ziel", "Start/finish"), raCp: L2("Checkpoint", "Checkpoint"), raFin: L2("Ziel", "Finish"), raGates: L2("Tore", "Gates"),
  raNone: L2("– noch nicht gesetzt", "– not placed yet"), raFlip: L2("Richtung umdrehen (R)", "Flip direction (R)"), raDel: L2("Löschen (Entf)", "Delete (Del)"), raEarlier: L2("← früher (,)", "← earlier (,)"), raLater: L2("später (.) →", "later (.) →"),
  raWidth: L2("Breite", "Width"), raTest: L2("▶ Test-Rennen", "▶ Test race"), raClear: L2("Alle Tore löschen", "Delete all gates"), raNotReady: L2("Für ein Rennen fehlt noch: {m}", "Still missing for a race: {m}"),
  raHelp: L2("Tore rasten auf der nächsten Straße ein (Mitte, Richtung und Breite der Fahrbahn). Klick auf ein Tor wählt es aus, Ziehen verschiebt es. Der Pfeil zeigt die Fahrtrichtung – R dreht sie um. Checkpoints werden in der Reihenfolge gefahren, in der sie gesetzt wurden (Komma/Punkt ändert sie). Im Runden-Modus ist der Start zugleich das Ziel. Die Strecke wird mit der Map gespeichert und exportiert; im Hauptmenü unter „Rennstrecken“ erscheint sie als „Deine Editor-Map“.", "Gates snap to the nearest road (centre, direction and width of the carriageway). Click a gate to select it, drag to move it. The arrow shows the driving direction – R flips it. Checkpoints are driven in the order they were placed (comma/period changes it). In lap mode the start is also the finish. The track is saved and exported with the map; in the main menu under “Race tracks” it appears as “Your editor map”."),
  rsRace: L2("Rennen: Klick auf die Straße setzt {k} · Klick auf ein Tor wählt es · R dreht die Richtung · Entf löscht", "Race: click the road to place {k} · click a gate to select it · R flips · Del deletes"),
  eTitle: L2("Map-Editor", "Map editor"), eDrive: L2("Auto-Test", "Car test"), eCars: L2("Auto-Ersteller", "Car creator"), ePlay: L2("Spielen", "Play"), eHouseEd: L2("Haus-Editor", "House editor"), eMenu: L2("Hauptmenü", "Main menu"),
  tTerrain: L2("Gelände", "Terrain"), tPaint: L2("Boden malen", "Paint ground"), tRoad: L2("Straße", "Road"), tVeg: L2("Vegetation", "Vegetation"), tBau: L2("Gebäude", "Buildings"),
  bStil: L2("Stil", "Style"), bPaint: L2("Pinseln", "Paint"), bErase: L2("Löschen", "Erase"), bGap: L2("Mindestabstand", "Minimum gap"), bDens: L2("Versuche je Sekunde", "Attempts per second"), bRot: L2("Grundausrichtung", "Base orientation"),
  bRotH: L2("Häuser stehen zufällig in einer von 4 Richtungen: {a}°", "Houses face one of 4 random directions: {a}°"), bSmin: L2("Größe min", "Size min"), bSmax: L2("Größe max", "Size max"), bMix: L2("Mischung (Anteil je Haus)", "Mix (share per house)"),
  bAll: L2("Alle gleich", "All equal"), bNone: L2("Alle aus", "All off"), bCount: L2("{n} Gebäude in der Map", "{n} buildings in the map"), bOnly: L2("Nur diesen Stil löschen", "Erase only this style"),
  bHelp: L2("Linke Maus gedrückt halten und über die Karte ziehen. Häuser berühren sich nie und halten den Mindestabstand ein, Straßen und Landebahn bleiben frei, Bäume im Grundriss verschwinden. Umschalt + Maus löscht im Kreis. Neue Stile (weitere Häuser-Pakete) kommen als eigene Knöpfe dazu.", "Hold the left mouse button and drag over the map. Houses never touch and keep the minimum gap, roads and runways stay clear, trees inside a footprint are removed. Shift + mouse erases in the circle. New styles (more house packs) appear as their own buttons."), tHouse: L2("Häuser", "Houses"), tEnv: L2("Umgebung", "Environment"), tFile: L2("Datei", "File"),
  mRaise: L2("Anheben", "Raise"), mLower: L2("Absenken", "Lower"), mSmooth: L2("Glätten", "Smooth"), mFlatten: L2("Ebnen", "Flatten"), mNoise: L2("Aufrauen", "Roughen"), mErode: L2("Erosion", "Erosion"),
  erGrob: L2("Feine Rinnen ↔ große Täler", "Fine gullies ↔ large valleys"), erAbl: L2("Ablagerung im Tal", "Deposits in the valley"),
  hErode: L2("Erosion: Wasser sammelt sich am ganzen Hang und schneidet verzweigte Täler, dazwischen bleiben Grate stehen. Am besten mit großem Pinsel (ab etwa 300 m) über einen ganzen Berg, 1 bis 3 Sekunden halten. Flache Stellen und alles unter Wasser bleiben, wie sie sind.", "Erosion: water collects over the whole slope and carves branching valleys, leaving ridges between them. Works best with a large brush (from about 300 m) over a whole mountain, held for 1 to 3 seconds. Flat ground and everything under water stay as they are."),
  radius: L2("Pinselgröße", "Brush size"), strength: L2("Stärke", "Strength"),
  hTerrain: L2("Linke Maus formt. Umschalt kehrt Anheben/Absenken um. Ebnen nimmt die Höhe beim Klick. Die Straße bleibt immer auf ihrer Höhe, das Gelände wird darunter weggedrückt.", "Left mouse shapes. Shift inverts raise/lower. Flatten takes the height at the click. The road always keeps its height, the terrain is pushed away below it."),
  hPaint: L2("Linke Maus malt die Bodenart. Steile Hänge werden automatisch zu Fels. Die Bodenart bestimmt später die Haftung neben der Strecke.", "Left mouse paints the ground type. Steep slopes turn to rock automatically. The ground type later sets the grip next to the track."),
  hRoad: L2("Straßentyp wählen, dann Gerade oder Kurve: Klick setzt den Anfang, jeder weitere Klick ein Stück (Kurve: erst Bogenpunkt, dann Ende). Esc oder Rechtsklick beendet die Straße. Verbinden: am Ende einer Straße anfangen oder aufhören (rastet ein; gleicher Typ wird zu einer Straße). Abzweigung: auf einer Straße anfangen oder aufhören. Kreuzung: einfach über eine Straße bauen. C/V: Höhe für Brücken. Auswählen: Straße anklicken, Entf löscht.", "Pick a road type, then straight or curve: click sets the start, every further click adds a piece (curve: bend point first, then end). Esc or right click ends the road. Connect: start or stop at the end of a road (snaps; same type becomes one road). Junction: start or stop on a road. Crossing: just build across a road. C/V: height for bridges. Select: click a road, Del deletes it."),
  hRoadOld: L2("Gerade/Kurve: Klick ins Freie beginnt eine neue Straße, jeder weitere Klick setzt ein Stück (bei Kurve erst Bogenpunkt, dann Ende). Esc oder Rechtsklick beendet die Straße – danach baust du wieder frei. Abzweigung: in einem Platzier-Modus auf einen Punkt einer Straße klicken (oder auf die Fahrbahn) und von dort bauen. Einmündung: auf einer anderen Straße oder ihrem Punkt enden. Brücke über eine Straße: mit V mindestens 3 m höher bauen, die Überführung entsteht automatisch. C/V Höhe (Umschalt = 5 m). Bearbeiten: Punkte ziehen, Umschalt+Ziehen = Höhe, Strg+Klick fügt ein, Entf löscht.", "Straight/curve: clicking empty ground starts a new road, every further click places a piece (for curves first the bend point, then the end). Esc or right click finishes the road – after that you build freely again. Branch: in a placement mode click a point of a road (or its surface) and build from there. Merge: end on another road or one of its points. Bridge over a road: build at least 3 m higher with V, the overpass is created automatically. C/V height (Shift = 5 m). Edit: drag points, Shift+drag = height, Ctrl+click inserts, Del deletes."),
  rEdit: L2("Auswählen", "Select"), rBank: L2("Neigen", "Bank"), rCut: L2("Teil löschen", "Delete part"),
  rsCut: L2("Teil löschen: Maus über die Straße – das rot markierte Stück wird mit Klick gelöscht. Ein Rundkurs wird dabei zur offenen Straße, eine offene Straße wird geteilt.", "Delete part: hover over the road – click deletes the piece marked in red. A circuit becomes an open road, an open road is split in two."),
  rCutHelp: L2("Mehrmals klicken löscht weitere Stücke. Rückgängig mit Strg+Z.", "Click again to delete more pieces. Undo with Ctrl+Z."),
  rsBank: L2("Neigen: Klick auf eine Straße wählt den nächsten Punkt · Regler im Panel neigt die Straße dort", "Bank: click a road to pick the nearest point · the slider in the panel banks the road there"),
  rbTitle: L2("Straße neigen", "Bank road"), rbNone: L2("Klick auf eine Straße: Der nächste Punkt (alle ca. 11 m) wird gewählt.", "Click a road: the nearest point (about every 11 m) is picked."),
  rbHelp: L2("Der Pfeil zeigt die Richtung der Straße. + = linke Seite höher, − = rechte Seite höher. Härte 100 % neigt nur diesen Punkt, weniger nimmt die Nachbarpunkte weich mit (bis ca. 120 m) – so entsteht eine gleichmäßige Steilkurve. Pfeiltasten ← → neigen um 1°, mit Umschalt um 5°. Komma/Punkt wählt den vorigen/nächsten Punkt.", "The arrow shows the road direction. + = left side higher, − = right side higher. Hardness 100 % banks only this point, less takes the neighbours along softly (up to about 120 m) – for an even banked curve. Arrow keys ← → bank by 1°, with Shift by 5°. comma/period picks the previous/next point."),
  rbFlat: L2("Ganze Straße gerade (0°)", "Whole road flat (0°)"), rStraight: L2("Gerade", "Straight"), rCurve: L2("Kurve", "Curve"),
  rTyp: L2("Straßentyp", "Road type"), ty_zwei: L2("2-spurig", "Two-lane"), "ty_zwei-gw": L2("2-spurig + Gehweg", "Two-lane + sidewalk"), ty_ein: L2("Einbahnstraße", "One-way"), "ty_ein-gw": L2("Einbahnstraße + Gehweg", "One-way + sidewalk"), ty_rad: L2("Radweg", "Bike path"), ty_strecke: L2("Piste", "Runway"), ty_rollweg: L2("Rollweg", "Taxiway"), ty_parkspot: L2("Parkspot", "Parking stand"),
  stSel: L2("gilt für die gewählte Straße", "applies to the selected road"), stNew: L2("gilt für neue Straßen dieses Typs", "applies to new roads of this type"),
  stW: L2("Breite", "Width"), stHintP: L2("Piste: weiße Randlinien, dicke gestrichelte Mittellinie, Schwellenbalken und rote LEDs an den Ecken der Enden.", "Runway: white edge lines, thick dashed centre line, threshold bars and red LEDs at the corners of both ends."), stHintR: L2("Rollweg: gelbe Leitlinie, gelbe Randlinien. An Kreuzungen läuft die Leitlinie in Kurven auf Parkspots und Pisten.", "Taxiway: yellow centre line and edge lines. At junctions the line curves onto parking stands and runways."), stHintK: L2("Parkspot: endet im Nichts. Am freien Ende entstehen Haltebalken und Abschlusslinie automatisch. Für die Nummerierung setzt man ihn in eine Flughafen-Zone.", "Parking stand: a dead end. Stop bar and end line appear at the free end. Place it inside an airport zone to get a number."),
  ty_alt: L2("Alte Straße (frei eingestellt)", "Old road (custom)"),
  rSelRoad: L2("Gewählte Straße", "Selected road"), rSetTyp: L2("Gewählten Typ übernehmen", "Apply selected type"), rFlip: L2("Fahrtrichtung umdrehen", "Reverse direction"),
  rsCont: L2("Klick: diese Straße weiterbauen", "Click: continue this road"), rsMerge: L2("verbindet die beiden Straßen", "connects both roads"), rsEndAt: L2("endet am Straßenende", "ends at the road end"),
  rsSel: L2("Klick auf eine Straße wählt sie aus · Entf löscht sie", "Click a road to select it · Del deletes it"), rsX: L2("Kreuzung – die Höhe wird angeglichen", "Crossing – height will be matched"),
  rTerr: L2("Straßen-Terrain", "Road terrain"), rOn: L2("An", "On"), rOff: L2("Aus", "Off"),
  rTerrOn: L2("An: Die Straße formt das Gelände unter sich (aufschütten und abtragen).", "On: the road shapes the terrain below it (fill and cut)."),
  rTerrOff: L2("Aus: Die Straße liegt auf dem vorhandenen Gelände, nur Hervorstehendes wird abgetragen. Wo sie höher als 1,4 m über dem Boden liegt, entsteht automatisch eine Betonbrücke.", "Off: the road sits on the existing terrain, only what sticks out is cut away. Where it runs more than 1.4 m above the ground, a concrete bridge is built automatically."),
  rH: L2("Platzierhöhe über Gelände (C/V)", "Placement height above terrain (C/V)"), pTerr: L2("Gelände anpassen (ab diesem Punkt)", "Shape terrain (from this point)"),
  rStat: L2("Höhe {h} m · Straßen-Terrain {t} · Länge {l} m", "Height {h} m · road terrain {t} · length {l} m"), rCtrl: L2("Bogenpunkt gesetzt – jetzt das Ende klicken", "Bend point set – now click the end"),
  rBridge: L2("{n} m Brücke", "{n} m bridge"), rRoads: L2("{n} Straßen · {l} m", "{n} roads · {l} m"), rRoad: L2("Straße {i} von {n}", "Road {i} of {n}"),
  rHard: L2("Härte (Neigung, Höhe, Anschluss)", "Hardness (banking, height, joins)"),
  hHard: L2("100 % = Änderungen an Neigung und Höhe wirken nur auf den gewählten Punkt, neue Stücke schließen nur knickfrei an. Weniger = die Nachbarpunkte werden weich mitgenommen (bis ca. 120 m) und neue Stücke werden über einen längeren Bereich geglättet.", "100% = banking and height changes only affect the selected point, new pieces only join without a kink. Less = neighbouring points follow softly (up to about 120 m) and new pieces are smoothed over a longer stretch."),
  pCp: L2("Checkpoint (Taste K)", "Checkpoint (key K)"), pCpMain: L2("Checkpoints zählen nur auf der Hauptstrecke (erster Rundkurs).", "Checkpoints only count on the main road (first circuit)."),
  rDelRoad: L2("Diese Straße löschen", "Delete this road"), pBr: L2("Brücke erzwingen (ab diesem Punkt)", "Force bridge (from this point)"),
  rFree: L2("Keine Straße gewählt – der nächste Klick beginnt eine neue.", "No road selected – the next click starts a new one."),
  lgOn: L2("auf dem Gelände", "on the terrain"), lgUp: L2("aufgeschüttet / schwebt", "raised / floating"), lgDown: L2("im Boden (wird abgetragen)", "in the ground (gets cut)"), lgBr: L2("Brücke", "bridge"), lgX: L2("Kreuzung (Höhe wird angeglichen)", "crossing (height gets matched)"),
  rsStart: L2("Klick setzt den Startpunkt einer neuen Straße", "Click sets the start of a new road"), rsBranch: L2("Abzweigung von dieser Straße", "Branch from this road"), rsJoin: L2("mündet in die Straße", "joins the road"),
  rsEnd: L2("Ende {h} m über Gelände", "End {h} m above terrain"), rsCross: L2("Kreuzung – die Höhe wird angeglichen (für eine Brücke mit V höher bauen)", "Crossing – height will be matched (build higher with V for a bridge)"), vSp: L2("Abstand (klein = dichter)", "Spacing (small = denser)"),
  hVeg: L2("Linke Maus pinselt die gewählte Gruppe, Umschalt + linke Maus pinselt Vegetation weg. Jede Pflanze wird nach den Wahrscheinlichkeiten gewählt. Die maximale Hangneigung gilt je Gruppe, sonst kannst du überall malen, auch auf Straßen und Grundstücken. Steine liegen zufällig gedreht.", "Left mouse paints the selected group, Shift + left mouse brushes vegetation away. Each plant is picked by the probabilities. The maximum slope applies per group, otherwise you can paint anywhere, even on roads and plots. Rocks lie in random orientations."),
  hCam: L2("Kamera: rechte Maus oder Q/E halten drehen · mittlere Maus oder Umschalt+rechte verschieben · Rad zoomen · WASD bewegen · 1–8 Werkzeuge · Strg+Z/Y", "Camera: right mouse or hold Q/E rotate · middle mouse or Shift+right pan · wheel zoom · WASD move · 1–8 tools · Ctrl+Z/Y"),
  pPoint: L2("Punkt {i} von {n}", "Point {i} of {n}"), pNone: L2("Kein Punkt gewählt", "No point selected"), height: L2("Höhe", "Height"), width: L2("Breite", "Width"), bank: L2("Neigung (+ links höher)", "Banking (+ left higher)"),
  curbL: L2("Kerbs links", "Curbs left"), curbR: L2("Kerbs rechts", "Curbs right"),
  walkL: L2("Gehweg links", "Sidewalk left"), walkR: L2("Gehweg rechts", "Sidewalk right"), walkSt: L2("Gehweg-Stil", "Sidewalk style"),
  walkEU: L2("Europäisch (Backstein)", "European (brick)"), walkAM: L2("Amerikanisch (Betonplatten)", "American (concrete slabs)"),
  walkAll: L2("Gehweg-Einstellung auf alle Punkte übertragen", "Apply sidewalk settings to all points"), snap: L2("Auf Gelände setzen", "Snap to terrain"), del: L2("Punkt löschen", "Delete point"),
  closed: L2("Rundkurs (geschlossen)", "Circuit (closed)"), fall: L2("Böschung", "Embankment"), snapAll: L2("Alle Punkte auf Gelände", "All points to terrain"), smoothH: L2("Höhenverlauf glätten", "Smooth height profile"),
  roadDel: L2("Straße löschen", "Delete road"), roadLen: L2("Länge {l} m · {n} Punkte", "Length {l} m · {n} points"),
  vPaint: L2("Pinseln", "Paint"), vErase: L2("Radieren", "Erase"), vThin: L2("Ausdünnen", "Thin out"), vdT: L2("Tempo je Sekunde", "Speed per second"), vdM: L2("Mindestens übrig lassen", "Always leave at least"),
  vdN: L2("Hier noch {r} % der Dichte · in diesem Strich {n} Pflanzen weg (rund {d} Dreiecke aus der Nähe)", "{r} % of the density left here · {n} plants removed in this stroke (about {d} triangles up close)"),
  vdH: L2("Maustaste gedrückt halten: Gras, Büsche, Bäume und Felsen werden gleichmäßig weniger, am Rand des Pinsels weich auslaufend. Zuerst verschwinden Pflanzen, die dicht an einer anderen stehen. Strg+Z nimmt den letzten Strich zurück.", "Hold the mouse button: grass, bushes, trees and rocks thin out evenly, fading towards the edge of the brush. Plants standing close to another one go first. Ctrl+Z undoes the last stroke."), vOnly: L2("Radierer nur für diese Gruppe", "Eraser only for this group"), vGroups: L2("Pinsel-Gruppen", "Brush groups"),
  vNew: L2("Neue Gruppe", "New group"), vDelG: L2("Gruppe löschen", "Delete group"), vAdd: L2("+ Typ hinzufügen", "+ Add type"), vDens: L2("Dichte (je 100 m²)", "Density (per 100 m²)"),
  slMin: L2("Hangneigung von", "Slope from"), slMax: L2("Hangneigung bis", "Slope to"), vSlopeMin: L2("Min. Hangneigung", "Min. slope"),
  hSlope: L2("Mit „Hangneigung von/bis“ malst du nur Gelände in diesem Neigungsbereich, z. B. 25–90° für alle Hänge.", "With “slope from/to” you only paint terrain within that slope range, e.g. 25–90° for all slopes."),
  vSmin: L2("Größe min", "Size min"), vSmax: L2("Größe max", "Size max"), vSlope: L2("Max. Hangneigung", "Max. slope"), vRoad: L2("Abstand zur Straße", "Distance to road"), vCount: L2("{n} Pflanzen in der Szene", "{n} plants in the scene"),
  vName: L2("Name", "Name"), vProb: L2("Wahrscheinlichkeit", "Probability"),
  envWater: L2("Wasser", "Water"), envWOn: L2("Wasserfläche anzeigen", "Show water surface"), envWY: L2("Wasserspiegel (Höhe über 0, m)", "Water level (height above 0, m)"), envWC: L2("Wasserfarbe", "Water colour"), envWR: L2("Spiegelung", "Reflection"),
  envWNote: L2("Eine ebene, glatte Fläche ohne Wellen. Sie spiegelt Himmel und Sonne; die Landschaft selbst spiegelt sich nicht. Rein optisch: keine Kollision, kein Auftrieb.", "A flat, smooth surface without waves. It reflects sky and sun; the landscape itself is not reflected. Purely visual: no collision, no buoyancy."),
  envTime: L2("Uhrzeit", "Time of day"), envFog: L2("Dunst/Nebel", "Haze/fog"), envView: L2("Sichtweite", "View distance"), envWind: L2("Wind", "Wind"), envWindDir: L2("Windrichtung", "Wind direction"),
  envNote: L2("Wetter, Wolken mit Wolkenschatten und Lichtquellen folgen in den nächsten Updates.", "Weather, clouds with cloud shadows and light sources follow in the next updates."),
  fName: L2("Streckenname", "Track name"), fExport: L2("Exportieren (.txt)", "Export (.txt)"), fImport: L2("Importieren (.txt)", "Import (.txt)"), fNew: L2("Neue leere Fläche", "New blank area"), fStd: L2("Hauptkarte laden", "Load main map"),
  fNote: L2("Die Map wird automatisch im Browser gespeichert. Für das Spiel: exportieren und mir die .txt schicken.", "The map is saved automatically in the browser. For the game: export and send me the .txt."),
  hsFix: L2("Fertige Häuser", "Finished houses"), hsShops: L2("Läden (Spieler kaufen dort mit E ein)", "Shops (players buy there with E)"), hsLocal: L2("Aus dem Haus-Editor (lokal)", "From the house editor (local)"), hsNoLocal: L2("Noch keine – im Haus-Editor bauen.", "None yet – build some in the house editor."),
  mSize: L2("Größe der neuen Map", "Size of the new map"), mSizeOwn: L2("Eigene Größe (m)", "Custom size (m)"), mapNow: L2("Diese Map: {s} × {s} m · Raster {c} m", "This map: {s} × {s} m · grid {c} m"),
  mNewBtn: L2("Neue leere Map ({s} × {s} m)", "New blank map ({s} × {s} m)"), mSizeHint: L2("Kleine Maps (z. B. 20 × 20 m für Showcase, Garage, Fahrzeugwahl) bekommen ein feineres Raster: bis 40 m 0,5 m, bis 160 m 1 m, bis 640 m 2 m, sonst 4 m. Außerhalb der Fläche ist nichts.", "Small maps (e.g. 20 × 20 m for showcase, garage, car selection) get a finer grid: up to 40 m 0.5 m, up to 160 m 1 m, up to 640 m 2 m, otherwise 4 m. Outside the area there is nothing."),
  oHelfer: L2("Szene", "Scene"), oHelferH: L2("Platzhalter und Kamera sind nur im Map-Editor sichtbar. Sie zeigen mir, wo in deiner Szene die Autos stehen und von wo man schaut.", "Placeholders and camera are only visible in the map editor. They show me where the cars stand in your scene and where it is viewed from."),
  oRotSel: L2("Drehung", "Rotation"), opNr: L2("Nummer", "Number"), opCar: L2("Vorschau-Auto", "Preview car"), opNone: L2("keins", "none"),
  okH: L2("Höhe über Boden", "Height above ground"), okP: L2("Neigung nach unten", "Tilt down"), okR: L2("Rollen", "Roll"), okMM: L2("Brennweite", "Focal length"), okFS: L2("Blende", "Aperture"),
  okAF: L2("Fokus automatisch auf den nächsten Auto-Platzhalter im Bild", "Focus automatically on the nearest car placeholder in view"), okFD: L2("Fokus-Abstand", "Focus distance"),
  okInfo: L2("Fokus {d} m · scharf von ca. {a} bis {b} m", "Focus {d} m · sharp from approx. {a} to {b} m"), okView: L2("Durch die Kamera schauen (V)", "Look through the camera (V)"), okViewEnd: L2("Kamera-Vorschau beenden (V / Esc)", "End camera preview (V / Esc)"),
  okHint: L2("Kleine Blendenzahl (f/1,4) = wenig Schärfe, weicher Hintergrund. Lange Brennweite verstärkt das. Bildausschnitt in der Vorschau = dein Fenster; der gelbe Rahmen zeigt 16:9.", "Small f-number (f/1.4) = shallow focus, soft background. A long focal length increases it. Frame in the preview = your window; the yellow frame shows 16:9."),
  okLive: L2("Kamera-Vorschau · {mm} mm · f/{fs} · Fokus {d} m", "Camera preview · {mm} mm · f/{fs} · focus {d} m"),
  fGame: L2("Aus dem Spiel laden", "Load from the game"), fGameH: L2("Lädt die Hauptkarte so, wie sie im Spiel ist (Standardkarte beim Spielstart). Danach bearbeiten und mit „Exportieren“ als .txt speichern.", "Loads the main map as it is in the game (the standard map at game start). Edit it, then save it as .txt with “Export”."),
  fScStd: L2("Hauptkarte (" + STD_NAME + ")", "Main map (" + STD_NAME + ")"),
  tSpieler: L2("Spieler", "Player"), spH: L2("Hangars für die Karriere", "Career hangars"), spMax: L2("max. Spannweite {w} m · Länge {d} m · Höhe {h} m", "max. span {w} m · length {d} m · height {h} m"), spAuto: L2("Tor zum nächsten Rollweg drehen und andocken", "Turn the door to the nearest taxiway and dock"),
  spHelp: L2("Klick setzt den Hangar, Ziehen verschiebt ihn, R dreht (Umschalt+R = 90°), Entf löscht. Vor dem Tor liegt automatisch ein Stück Rollweg; liegt ein Rollweg in der Nähe, dreht sich der Hangar dorthin und schließt nahtlos an. Gelb = eigener Rollweg, rot = Platz, den die größte Ausbaustufe später braucht. Pro Flughafen reicht einer, er muss in der Flughafen-Zone stehen.", "Click places the hangar, drag moves it, R rotates (Shift+R = 90°), Del deletes. A piece of taxiway is added in front of the door; if a taxiway is nearby, the hangar turns towards it and connects seamlessly. Yellow = its own taxiway, red = space the largest upgrade will need later. One per airport is enough; it must stand inside the airport zone."),
  spList: L2("Flughäfen", "Airports"), spJa: L2("Hangar steht", "hangar placed"), spNein: L2("noch keiner", "none yet"), spKein: L2("Steht in keiner Flughafen-Zone und zählt deshalb nicht.", "Not inside an airport zone, so it doesn't count."),
  tObj: L2("Objekte", "Objects"), oAssets: L2("Assets", "Assets"), oRot: L2("Drehung (Q/E halten, R = 15°)", "Rotation (hold Q/E, R = 15°)"), oAuto: L2("Zur Straße ausrichten", "Face the road"),
  oCount: L2("{n} Objekte auf der Map", "{n} objects on the map"), oSel: L2("Gewähltes Objekt", "Selected object"), oDel: L2("Objekt löschen", "Delete object"),
  oHelp: L2("Mit dem Mauszeiger über die Karte fahren: Das Hologramm zeigt, wo das Objekt steht. Q und E drehen es (gehalten), Klick setzt es. Klick auf ein gesetztes Objekt wählt es (die Ränder leuchten), Ziehen verschiebt es. R dreht das gewählte Objekt um 15° (Umschalt: 90°), Entf löscht, Esc hebt die Auswahl auf. Bis 6 km sieht man das Modell, bis 16 km einen einfarbigen Quader, darüber nichts.", "Move the mouse over the map: the hologram shows where the object will stand. Q and E rotate it (hold), click places it. Click a placed object to select it (its edges glow), drag moves it. R rotates the selected object by 15° (Shift: 90°), Del deletes, Esc clears the selection. The model is shown up to 6 km, a single-colour box up to 16 km, nothing beyond."),
  hsList: L2("Platzierte Häuser", "Placed houses"), hsMove: L2("Verschieben (M)", "Move (M)"), hsMoving: L2("Haus hängt an der Maus: Klick setzt es ab, Esc bricht ab.", "House follows the mouse: click to drop it, Esc cancels."),
  hsGo: L2("Kamera hin", "Go to"), hsHomeTag: L2("Zuhause", "Home"),
  hsSel: L2("Gewähltes Haus", "Selected house"), hsRot: L2("Drehung", "Rotation"), hsY: L2("Höhe", "Height"), hsNum: L2("Genau (Enter)", "Exact (Enter)"), hsHome: L2("Zuhause (Spielstart)", "Home (game start)"), hsDel: L2("Haus löschen", "Delete house"), hsNone: L2("Kein Haus gewählt", "No house selected"),
  hsHelp: L2("Klick ins Freie setzt das gewählte Haus (Gelände wird darunter geebnet, Pflanzen verschwinden). Klick auf ein Haus (oder in der Liste) wählt es, Ziehen oder M verschiebt es. R dreht um 15° (Umschalt: 90°), , und . um 1° (Umschalt: 0,1°), Bild ↑/↓ hebt/senkt um 0,1 m (Umschalt: 0,01 m). Drehung und Höhe lassen sich auch als Zahl eintippen (Enter übernimmt). Entf löscht. Esc hebt die Auswahl auf.", "Click on free ground places the selected house (terrain is levelled, plants are removed). Click a house (or pick it in the list) to select it, drag or press M to move it. R rotates by 15° (Shift: 90°), , and . by 1° (Shift: 0.1°), Page Up/Down raises/lowers by 0.1 m (Shift: 0.01 m). Rotation and height can also be typed as numbers (Enter applies). Del deletes. Esc deselects."),
  hsCount: L2("{n} Häuser in der Map", "{n} houses in the map"),
  fPack: L2("Map wird gepackt …", "Packing the map …"),
  abT: L2("Arbeitsbereich", "Work area"), abA: L2("Auto", "Auto"), abAll: L2("Ganze Map", "Whole map"),
  abH: L2("Zeigt Häuser und gemalte Bäume nur im Umkreis der Kamera. Auto passt sich dem Zoom an.", "Shows buildings and painted trees only around the camera. Auto follows the zoom."),
  fSure: L2("Aktuelle Szene verwerfen? (Rückgängig geht)", "Discard the current scene? (Undo works)"), fDone: L2("Exportiert: {f}", "Exported: {f}"), fBad: L2("Datei konnte nicht gelesen werden.", "The file could not be read."), fLoaded: L2("Geladen: {n}", "Loaded: {n}")
});

// Vorschau-Farben (Palette): Stein = auf dem Gelände, Stahlblau = aufgeschüttet/schwebt, Koralle = im Boden, Petrol = Brücke, Gelb = kreuzt zu niedrig
const GC = { on: "#C6C5B9", up: "#4A6D7C", down: "#ED6A5E", br: "#62929E", x: "#F2C14E" };
const GCc = {}; Object.keys(GC).forEach((k) => { GCc[k] = new THREE.Color(GC[k]); });
addTexts({
  wxRefl: L2("Spiegelung (gebacken)", "Reflection (baked)"), wxBake: L2("Gebackene Spiegelung verwenden", "Use baked reflection"), wxBakeBtn: L2("Spiegelung jetzt backen (an der Kamera)", "Bake reflection now (at the camera)"),
  wxBakeRes: L2("Auflösung der Spiegelung", "Reflection resolution"), wxBakeNote: L2("Die Spiegelung wird einmal gerendert (Himmel und Landschaft um die Kamera) und dann nur noch abgespielt, das spart Leistung. Nach Änderungen an Gelände, Pflanzen oder Tageszeit neu backen. Der Backpunkt wird in der Map gespeichert.", "The reflection is rendered once (sky and landscape around the camera) and then only played back to save performance. Bake again after changes to terrain, plants or time of day. The bake point is saved in the map."),
  wxBaked: L2("Gebacken bei x {x}, z {z}", "Baked at x {x}, z {z}"),
  wxWaves: L2("Fake-Wellen (Fläche bleibt eben)", "Fake waves (surface stays flat)"), wxAmp: L2("Stärke", "Strength"), wxLen: L2("Wellenlänge", "Wavelength"), wxSpd: L2("Tempo", "Speed"), wxDir: L2("Richtung", "Direction"), wxChop: L2("Unruhe (Chaos)", "Choppiness"),
  wxDet: L2("Feines Kräuseln", "Fine ripples"), wxFade: L2("Ausblenden mit Entfernung", "Fade with distance"), wxTint: L2("Helligkeits-Variation", "Brightness variation"),
  wxFoam: L2("Küstenschaum", "Coast foam"), wxFmOn: L2("Schaum an Küsten", "Foam on coasts"), wxFmW: L2("Breite des Schaums", "Foam width"), wxFmStr: L2("Stärke des Schaums", "Foam strength"), wxFmLen: L2("Abstand der Schaumlinien", "Spacing of foam lines"),
  wxFmSpd: L2("Tempo der Schaumlinien", "Speed of foam lines"), wxFmNoise: L2("Körnung (Größe der Flecken)", "Grain (blob size)"), wxFmEdge: L2("Schaumkante am Ufer", "Shore edge foam"), wxFmCol: L2("Schaumfarbe", "Foam colour"),
  wxFmFade: L2("Sichtweite des Schaums", "Foam visibility range"), wxFmShallow: L2("Flachwasser aufhellen", "Lighten shallow water"),
  wxExp: L2("Wasser-Einstellungen exportieren", "Export water settings"), wxReset: L2("Wasser zurücksetzen", "Reset water"), wxExpDone: L2("Wasser-Einstellungen exportiert: {f}", "Water settings exported: {f}"),
  wxNote: L2("Der Schaum folgt der Küste in einem Fenster von 6 km um die Kamera. Ändere ich etwas am Gelände, rechnet er sich nach einem Moment neu.", "The foam follows the coast in a 6 km window around the camera. After terrain edits it recalculates after a moment.")
});
addTexts({
  tAirport: L2("FLUGHAFEN", "AIRPORT"), apNew: L2("+ Neue Zone", "+ New zone"), apNewOn: L2("Zone zeichnen … (Esc bricht ab)", "Drawing zone … (Esc cancels)"),
  apHelp: L2("Markiert Gelände als Flughafen. „Neue Zone“ wählen, Punkte setzen; Klick auf den ersten Punkt, Enter oder Rechtsklick schließt die Zone. Sonst wählt ein Klick in eine Zone sie aus, ihre Punkte lassen sich ziehen. Pisten (Mitte in der Zone) und Parkspots (freies Ende in der Zone) darin werden automatisch benannt und nummeriert.", "Marks terrain as an airport. Choose “New zone” and place points; clicking the first point, Enter or right click closes the zone. Otherwise a click inside a zone selects it and its points can be dragged. Runways (centre inside the zone) and parking stands (free end inside the zone) are named and numbered automatically."),
  apDrawHint: L2("{n} Punkte. Klick auf den ersten Punkt, Enter oder Rechtsklick schließt die Zone, Rücktaste löscht den letzten Punkt.", "{n} points. Click the first point, Enter or right click to close the zone, Backspace removes the last point."),
  apList: L2("Flughäfen", "Airports"), apName: L2("Flughafen-Name", "Airport name"), apKind: L2("Art", "Type"), apk_intl: L2("International", "International"), apk_reg: L2("Regional", "Regional"), apk_field: L2("Flugplatz", "Airfield"),
  apRw: L2("Pisten (automatisch benannt)", "Runways (named automatically)"), apNoRw: L2("Keine Piste in der Zone (Straßentyp Piste, Mitte in der Zone).", "No runway in the zone (road type Runway, centre inside the zone)."),
  apPk: L2("Parkplätze (Reihenfolge des Setzens)", "Parking stands (order of placement)"), apNoPk: L2("Keine Parkplätze (Parkspot, freies Ende in der Zone).", "No parking stands (Parking stand, free end inside the zone)."),
  apDel: L2("Zone löschen", "Delete zone"), apLev: L2("Zone einebnen", "Level zone"), apLevY: L2("Höhe (m)", "Height (m)"), apLevGo: L2("Zone einebnen", "Level zone"),
  apLevH: L2("Setzt das Gelände in der Zone auf diese Höhe (weicher Übergang 150 m nach außen) und legt alle Pisten, Rollwege und Parkspots der Zone flach darauf. Vorschlag: mittlere Pistenhöhe. Rückgängig mit Strg+Z.", "Sets the terrain inside the zone to this height (soft 150 m transition outside) and lays all runways, taxiways and parking stands of the zone flat on it. Suggested: mean runway height. Undo with Ctrl+Z."),
  apLevDone: L2("Zone auf {h} m eingeebnet", "Zone levelled to {h} m"), apNone: L2("Noch keine Flughafen-Zone. „Neue Zone“ wählen.", "No airport zone yet. Choose “New zone”.")
});
const TOOLS = [["terrain", "tTerrain"], ["paint", "tPaint"], ["road", "tRoad"], ["veg", "tVeg"], ["bau", "tBau"], ["obj", "tObj"], ["env", "tEnv"], ["file", "tFile"], ["airport", "tAirport"], ["staedte", "tStaedte"], ["infra", "tInfra"], ["city", "tCity"], ["spieler", "tSpieler"]]   /* Häuser und Rennen entfernt (v0.15.3) */;

// Kamera (seit v0.17.1): Blendenreihe und Schärfebereich (Zerstreuungskreis 0,03 mm, Vollformat)
const FSTOPS = [1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
function schaerfe(mm, N, s) { const f = mm / 1000, H = f * f / (N * 0.00003) + f, a = s * (H - f) / (H + s - 2 * f), b = s >= H ? Infinity : s * (H - f) / (H - s); return [a, b]; }
export class Editor {
  constructor(app) {
    this.app = app; this.world = app.world; this.eng = app.engine;
    const u = store.get(KEYS.ui, {});
    this.s = Object.assign({ tool: "terrain", tmode: "raise", er: 40, ea: 50, tr: 22, ts: 0.5, layer: 0, pr: 12, psmin: 0, psmax: 90, vg: 0, vmode: "paint", vr: 18, vdr: 80, vdt: 10, vdm: 30, vonly: false, rmode: "straight", rtyp: "zwei-gw", ok: "hangar1", sk: "mittel", sauto: true, oa: 0, oauto: true, rterr: 1, rh: 0, bstil: "europa", bmode: "paint", br: 60, bgap: 4, bdens: 20, brot: 0, bsmin: 90, bsmax: 115, bonly: false, bw: {}, rhard: 60, stw: 45, hk: "starter", ha: 0, gk: "start" }, u.ed || {});
    if (!OBJEKTE[this.s.ok] || !OBJEKTE[this.s.ok].kat) this.s.ok = "hangar1";   /* alte Assets stehen nicht mehr zur Wahl (v0.25.1) */
    if (!this.s.pr20) { this.s.pr = Math.min(1600, (this.s.pr || 12) * 20); this.s.pr20 = 1; }   /* Bodenpinsel 20-mal so groß (v0.17.6), gespeicherten Wert einmal mit 20 malen */
    if (!this.s.vr2) { this.s.vr = Math.min(160, (this.s.vr || 18) * 2); this.s.vr2 = 1; }   /* Vegetationspinsel doppelt so groß (v0.17.6), gespeicherten Wert einmal verdoppeln */
    if (!TOOLS.some((x) => x[0] === this.s.tool)) this.s.tool = "terrain";   /* gespeicherte Werkzeuge, die es nicht mehr gibt */
    this.sgInit(); this.stInit(); this.apSel = -1; this.apNew = false; this.apDraw = null; this.apDrag = null; this.apG = new THREE.Group(); this.eng.scene.add(this.apG);   /* Flughafen-Zonen (v0.16) */
    this.apPv = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xFFD34A, depthTest: false, transparent: true })); this.apPv.renderOrder = 15; this.apPv.frustumCulled = false; this.apPv.visible = false; this.eng.scene.add(this.apPv);
    this.gsel = null; this.gdrag = null;   // Rennen: gewähltes Tor ("start" | "finish" | Index)
    this.hsel = null; this.hghost = null; this.hgk = "";
    this.cam = Object.assign({ x: 0, y: 0, z: 0, dist: 420, yaw: 0.6, pitch: 0.85 }, u.cam || {});
    this.sel = -1; this.sr = -1; this.undo = []; this.redo = []; this.mouse = new THREE.Vector2(); this.hit = null; this.btn = -1; this.drag = null;
    this.ray = new THREE.Raycaster();
    // Pinsel-Kreis
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(65 * 3), 3));
    this.ring = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xFFE08A, depthTest: false, transparent: true })); this.ring.renderOrder = 10; this.eng.scene.add(this.ring);
    this.handles = new THREE.Group(); this.eng.scene.add(this.handles);
    this.world.focus = this.cam; this.world.allTiles = true;   /* Kachel-Welt: Netze nach Editor-Ziel, alle Kacheln sichtbar (v0.20) */
    this.world.veg.limit = false;   // im Map-Editor kurzer Umkreis für prozedurales Gras
    this.world.bauten.nah = 600; this.world.bauten.hausNah = 350;   /* Büros im Editor nur in der Nähe als volles Modell (v0.39) */
    this.hGeo = new THREE.SphereGeometry(1.4, 10, 6); this.hMat = new THREE.MeshBasicMaterial({ color: 0xFFD34A, depthTest: false }); this.hSel = new THREE.MeshBasicMaterial({ color: 0xFF5A2A, depthTest: false }); this.hOff = new THREE.MeshBasicMaterial({ color: 0x8FD3E0, depthTest: false });
    this.hOff2 = this.hOff; this.hBr = new THREE.MeshBasicMaterial({ color: 0x62929E, depthTest: false }); this.hCp = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, depthTest: false });
    this.gates = new GateMarkers(this.world);
    // Vorschau: farbiges Band in Straßenbreite (Farbe = Lage zum Gelände), Lote zum Boden, Endmarke
    this.ghost = new Road(); this.ghost.world = this.world; this.ghost.base = (x, z) => this.world.terrain.heightAt(x, z, true);
    this.gm = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide })); this.gm.renderOrder = 12; this.gm.frustumCulled = false;
    this.gl = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9 })); this.gl.renderOrder = 12; this.gl.frustumCulled = false;
    this.mk = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, depthTest: false, transparent: true, opacity: 0.9 })); this.mk.renderOrder = 13;
    this.eng.scene.add(this.gm); this.eng.scene.add(this.gl); this.eng.scene.add(this.mk); this.gm.visible = this.gl.visible = this.mk.visible = false;
    this.pv = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xFF5A2A, depthTest: false, transparent: true, opacity: 0.95 })); this.pv.renderOrder = 12; this.pv.frustumCulled = false; this.eng.scene.add(this.pv); this.place = null;
    this.lMat = new THREE.LineBasicMaterial({ color: 0xFFD34A, transparent: true, opacity: 0.6, depthTest: false });
    this.buildUI();
    const c = this.eng.renderer.domElement;
    this.onDown = (e) => this.down(e); this.onMove = (e) => this.move(e); this.onUp = (e) => this.up(e); this.onWheel = (e) => this.wheel(e); this.onCtx = (e) => e.preventDefault();
    c.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp);
    c.addEventListener("wheel", this.onWheel, { passive: false }); c.addEventListener("contextmenu", this.onCtx);
    this.rebuildHandles();
    this.world.objs.zeigeHelfer(true, true); this.camView = null;
  }
  dispose() {
    const c = this.eng.renderer.domElement;
    c.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("wheel", this.onWheel); c.removeEventListener("contextmenu", this.onCtx);
    this.setGhost(null); this.objAus();
    this.eng.dof = null; this.world.objs.zeigeHelfer(false, true);   // Szenen-Helfer nur im Editor (seit v0.17.1)
    this.world.focus = null; this.world.allTiles = false; this.world.veg.limit = true; this.world.bauten.stufe(); this.world.sichtEd = 0; this.world.malt = false; if (this.selM) { this.eng.scene.remove(this.selM); this.selM.geometry.dispose(); }
    if (this.cutM) { this.eng.scene.remove(this.cutM); this.cutM.geometry.dispose(); }
    this.sgAus(); this.stDispose(); this.world.setEnv(); this.apClear(); this.eng.scene.remove(this.apG); this.eng.scene.remove(this.apPv); this.apPv.geometry.dispose();
    this.eng.scene.remove(this.ring); this.eng.scene.remove(this.handles); this.eng.scene.remove(this.pv); this.eng.scene.remove(this.gm); this.eng.scene.remove(this.gl); this.eng.scene.remove(this.mk); this.gates.dispose(); this.root.remove(); this.saveUI();
  }
  saveUI() { const u = store.get(KEYS.ui, {}); u.ed = this.s; u.cam = this.cam; store.set(KEYS.ui, u); }
  // ---------- Oberfläche ----------
  buildUI() {
    const r = this.root = el("div", "ef-ed");
    r.innerHTML = '<div class="ef-top"><b>' + t("eTitle") + '</b><span class="ef-name" id="ef-ename"></span><span class="ef-sp"></span>' +
      '<span class="ef-ab" title="' + esc(t("abH")) + '">' + t("abT") + ' <select id="ef-ab">' + [["0", t("abA")], ["2000", "2 km"], ["5000", "5 km"], ["10000", "10 km"], ["1e6", t("abAll")]].map((o) => '<option value="' + o[0] + '"' + (String(this.s.ab || 0) === o[0] ? " selected" : "") + '>' + o[1] + '</option>').join("") + '</select></span>' +
      '<button data-e="undo" title="Strg+Z">↶</button><button data-e="redo" title="Strg+Y">↷</button><button data-e="flight" class="ef-pri">✈ ' + (PR.lang === "en" ? "Test flight" : "Testflug") + '</button><button data-e="planes">' + (PR.lang === "en" ? "Aircraft creator" : "Flugzeug-Ersteller") + '</button><button data-e="menu">' + t("eMenu") + "</button></div>" +
      '<div class="ef-tools">' + TOOLS.map((x, i) => '<button data-tool="' + x[0] + '"><i>' + (i < 10 ? (i + 1) % 10 : "") + "</i>" + t(x[1]) + "</button>").join("") + "</div>" +
      '<div class="ef-panel" id="ef-panel"></div><div class="ef-status"><span id="ef-st"></span><span>' + t("hCam") + "</span></div>" +
      '<input type="file" id="ef-file" accept=".txt,.json,.gz,text/plain" hidden><input type="file" id="ef-imp-h" accept=".png,image/png" hidden><input type="file" id="ef-imp-b" accept=".png,image/png" hidden>';
    this.app.ui.appendChild(r);
    r.addEventListener("click", (e) => this.click(e)); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("change", (e) => this.change(e)); r.addEventListener("keydown", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-n"); if (!k) return; e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); if (!this.hset(k, e.target.value)) e.target.classList.add("ef-bad"); } else if (e.key === "Escape") { e.target.blur(); this.panel(); } else e.target.classList.remove("ef-bad"); });
    this.panel();
  }
  panel() { if (this.selM) this.selShow();
    const s = this.s, w = this.world, P = this.root.querySelector("#ef-panel");
    this.root.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-tool") === s.tool)));
    this.root.querySelector("#ef-ename").textContent = w.name;
    const sl = (k, lab, min, max, step, v, unit) => '<label class="ef-row"><span>' + lab + ' <em id="pv-' + k + '">' + fmtv(v, step) + (unit || "") + '</em></span><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" data-u="' + (unit || "") + '"></label>';
    const seg = (k, opts, cur) => '<div class="ef-seg">' + opts.map((o) => '<button data-seg="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + "</button>").join("") + "</div>";
    const chk = (k, lab, v) => '<label class="ef-chk"><input type="checkbox" data-k="' + k + '"' + (v ? " checked" : "") + "> " + lab + "</label>";
    let h = "";
    if (s.tool === "terrain") h = "<h3>" + t("tTerrain") + "</h3>" + seg("tmode", [["raise", t("mRaise")], ["lower", t("mLower")], ["smooth", t("mSmooth")], ["flatten", t("mFlatten")], ["noise", t("mNoise")], ["erode", t("mErode")]], s.tmode) +
      sl("tr", t("radius"), 3, 2400, 1, s.tr, " m") + sl("ts", t("strength"), 0.05, 10, 0.05, s.ts) + (s.tmode === "erode" ? sl("er", t("erGrob"), 0, 100, 5, s.er, " %") + sl("ea", t("erAbl"), 0, 100, 5, s.ea, " %") + "<p>" + t("hErode") + "</p>" : "") + "<p>" + t("hTerrain") + "</p>";
    else if (s.tool === "paint") h = "<h3>" + t("tPaint") + '</h3><div class="ef-layers">' + LAYERS.map((L, i) => '<button data-seg="layer" data-v="' + i + '" aria-pressed="' + (s.layer === i) + '"><i style="background:' + L.c + '"></i>' + tl(L.n) + "</button>").join("") + "</div>" +
      sl("pr", t("radius"), 2, 1600, 1, s.pr, " m") + sl("psmin", t("slMin"), 0, 90, 1, s.psmin, "°") + sl("psmax", t("slMax"), 0, 90, 1, s.psmax, "°") + "<p>" + t("hPaint") + " " + t("hSlope") + "</p>";
    else if (s.tool === "road") {
      // Straßenwerkzeug (seit v0.19): fertige Straßentypen, keine Ankerpunkte mehr
      const R = this.rd(), RS = w.roads.filter((r) => r.pts.length > 1);
      let bl = 0, tl2 = 0; RS.forEach((r) => { tl2 += r.len; for (let i = 0; i < r.segCount(); i++) { const a = r.S[i], b = r.S[(i + 1) % r.S.length]; if (a.br && b.br) bl += a.p.distanceTo(b.p); } });
      const lg = (c, k) => '<span class="ef-lg"><i style="background:' + c + '"></i>' + t(k) + "</span>";
      h = "<h3>" + t("tRoad") + '</h3><p class="ef-dim">' + fmt(t("rRoads"), { n: RS.length, l: Math.round(tl2) }) + (bl > 0 ? " · " + fmt(t("rBridge"), { n: Math.round(bl) }) : "") + "</p>" +
        '<div class="ef-row"><span>' + t("rTyp") + '</span></div><div class="ef-groups ef-rtyp">' + Object.keys(TYPEN).map((k) => '<button data-seg="rtyp" data-v="' + k + '" aria-pressed="' + (s.rtyp === k) + '">' + t("ty_" + k) + "</button>").join("") + "</div>" +
        seg("rmode", [["edit", t("rEdit")], ["straight", t("rStraight")], ["curve", t("rCurve")], ["bank", t("rBank")], ["cut", t("rCut")]], s.rmode) +
        sl("rh", t("rH"), -30, 80, 0.5, s.rh, " m") +
        '<div class="ef-row"><span>' + t("rTerr") + "</span></div>" + seg("rterr", [[1, t("rOn")], [0, t("rOff")]], s.rterr) +
        '<div class="ef-legend">' + lg(GC.on, "lgOn") + lg(GC.up, "lgUp") + lg(GC.down, "lgDown") + lg(GC.br, "lgBr") + lg(GC.x, "lgX") + "</div>";
      { const TT = R && R.typ && TYPEN[R.typ] && TYPEN[R.typ].track ? R : null, ty = TT ? TT.typ : s.rtyp;   // Piste / Rollweg / Parkspot: Breite einstellbar (v0.16)
        if (TYPEN[ty] && TYPEN[ty].track) h += '<div class="ef-box"><b>' + t("ty_" + ty) + '</b> <span class="ef-dim">' + t(TT ? "stSel" : "stNew") + "</span>" + sl("stw", t("stW"), BREITE[0], BREITE[1], 0.5, TT ? TT.tw : s.stw, " m") + '<p class="ef-dim">' + t(ty === "strecke" ? "stHintP" : ty === "rollweg" ? "stHintR" : "stHintK") + "</p></div>"; }
      if (s.rmode === "cut") h += '<div class="ef-box"><b>' + t("rCut") + '</b><p class="ef-dim">' + t("rsCut") + " " + t("rCutHelp") + "</p></div>";
      if (s.rmode === "bank") {   // Straßen neigen (Raycrr v0.1)
        const P = this.pt();
        h += '<div class="ef-box"><b>' + t("rbTitle") + "</b>" + (R && P ? ' <span class="ef-dim">' + fmt(t("pPoint"), { i: this.sel + 1, n: R.pts.length }) + "</span>" +
          sl("pb", t("bank"), -30, 30, 0.5, P.bank || 0, "°") + sl("rhard", t("rHard"), 0, 100, 5, s.rhard, " %") +
          '<div class="ef-btns"><button data-e="bflat">' + t("rbFlat") + "</button></div>" : '<p class="ef-dim">' + t("rbNone") + "</p>") + '<p class="ef-dim">' + t("rbHelp") + "</p></div>";
      } else if (R && R.pts.length > 1 && !this.pt()) {
        h += '<div class="ef-box"><b>' + t("rSelRoad") + '</b> <span class="ef-dim">' + t("ty_" + (R.typ || "alt")) + " · " + Math.round(R.len) + " m</span>" +
          '<div class="ef-btns">' + (R.typ !== s.rtyp ? '<button data-e="rtypset">' + t("rSetTyp") + "</button>" : "") + (R.typ && TYPEN[R.typ].one ? '<button data-e="rflip">' + t("rFlip") + "</button>" : "") + '<button data-e="rdel">' + t("rDelRoad") + "</button></div></div>";
      }
      h += "<p>" + t("hRoad") + "</p>";
    } else if (s.tool === "obj") {
      const O = this.osel;
      h = "<h3>" + t("tObj") + '</h3><p class="ef-dim">' + fmt(t("oCount"), { n: w.objs.list.length }) + "</p><h4>" + t("oAssets") + '</h4><div class="ef-groups">' +
        Object.keys(OBJEKTE).filter((k) => OBJEKTE[k].kat).map((k) => { const D = OBJEKTE[k].dim; return '<button data-seg="ok" data-v="' + k + '" aria-pressed="' + (s.ok === k) + '"><span>' + esc(objName(k)) + '<small class="ef-dim" style="display:block">' + Math.round(D[0]) + "×" + Math.round(D[1]) + "×" + Math.round(D[2]) + " m</small></span></button>"; }).join("") + "</div>" +
        sl("oa", t("oRot"), 0, 359, 1, Math.round(s.oa), "°");
      if (O && OBJEKTE[O.e.k] && OBJEKTE[O.e.k].helper) h += '<div class="ef-box"><b>' + t("oSel") + '</b> <span class="ef-dim">' + esc(objName(O.e.k)) + "</span>" + this.helferUI(O, sl, chk) + '<div class="ef-btns"><button data-e="odel">' + t("oDel") + "</button></div></div>";
      else if (O) h += '<div class="ef-box"><b>' + t("oSel") + '</b> <span class="ef-dim">' + esc(objName(O.e.k)) + '</span>' + (istAuto(O.e.k) ? (() => { const A = spielAuto(OBJEKTE[O.e.k].auto); return '<p class="ef-dim">' + t("oLack") + '</p><div class="ef-lack">' + A.farben.map((f, i) => '<button data-olack="' + i + '" title="' + esc(farbName(A, i)) + '" aria-pressed="' + ((O.e.l || 0) === i) + '" style="background:' + f[1] + '"></button>').join("") + "</div>"; })() : "") + '<div class="ef-btns"><button data-e="odel">' + t("oDel") + "</button></div></div>";
      h += "<p>" + t("oHelp") + "</p>";
    } else if (s.tool === "spieler") {
      const O = this.osel && istHalle(this.osel.e.k) ? this.osel : null, nf = (v) => String(v).replace(".", PR.lang === "en" ? "." : ",");
      h = "<h3>" + t("tSpieler") + "</h3><h4>" + t("spH") + '</h4><div class="ef-groups">' + HG_LISTE.map((k) => { const q = HG[k]; return '<button data-seg="sk" data-v="' + k + '" aria-pressed="' + (s.sk === k) + '"><span>' + esc(tl(q.n)) + '<small class="ef-dim" style="display:block">' + fmt(t("spMax"), { w: nf(q.W), d: nf(q.D), h: nf(q.H) }) + "</small></span></button>"; }).join("") + "</div>" +
        chk("sauto", t("spAuto"), s.sauto) + sl("oa", t("oRot"), 0, 359, 1, Math.round(s.oa), "°");
      if (O) { const F = airportAt(w, O.e.x, O.e.z); h += '<div class="ef-box"><b>' + t("oSel") + '</b> <span class="ef-dim">' + esc(objName(O.e.k)) + (F ? " · " + esc(F.ap.name) : "") + "</span>" + (F ? "" : '<p class="ef-senote">' + t("spKein") + "</p>") + '<div class="ef-btns"><button data-e="odel">' + t("oDel") + "</button></div></div>"; }
      h += "<h4>" + t("spList") + '</h4><div class="ef-splist">' + (w.apInfo || []).map((f) => { const n = w.objs.hl.filter((o) => { const q = airportAt(w, o.e.x, o.e.z); return q && q.ap.id === f.ap.id; }).length; return "<div><span>" + esc(f.ap.name) + '</span><b class="' + (n ? "ef-gut" : "ef-dim") + '">' + (n ? "✓ " + t("spJa") : t("spNein")) + "</b></div>"; }).join("") + "</div><p>" + t("spHelp") + "</p>";
    } else if (s.tool === "veg") {
      const V = w.veg, G = V.groups, g = G[clamp(s.vg, 0, G.length - 1)];
      h = "<h3>" + t("tVeg") + "</h3>" + seg("vmode", [["paint", t("vPaint")], ["thin", t("vThin")], ["erase", t("vErase")]], s.vmode) + (s.vmode === "thin" ?
        sl("vdr", t("radius"), 10, 600, 5, s.vdr, " m") + sl("vdt", t("vdT"), 2, 50, 1, s.vdt, " %") + sl("vdm", t("vdM"), 0, 90, 5, s.vdm, " %") + '<p class="ef-dim" id="ef-vdn">' + this.duennText() + "</p><p>" + t("vdH") + "</p>" :
        sl("vr", t("radius"), 4, 160, 1, s.vr, " m") + chk("vonly", t("vOnly"), s.vonly)) + (s.vmode === "thin" ? "" :
        '<h4>' + t("vGroups") + '</h4><div class="ef-groups">' + G.map((x, i) => '<button data-seg="vg" data-v="' + i + '" aria-pressed="' + (i === s.vg) + '">' + esc(x.n) + "</button>").join("") + '<button data-e="gnew">+ ' + t("vNew") + "</button></div>");
      if (g && s.vmode !== "thin") {
        h += '<div class="ef-box"><label class="ef-row"><span>' + t("vName") + '</span><input type="text" data-k="gname" value="' + esc(g.n) + '"></label>' +
          g.items.map((it, i) => '<div class="ef-item"><span>' + (TYPES[it.t] ? tl(TYPES[it.t].n) : it.t) + ' <em id="pv-gi' + i + '">' + it.p + ' %</em></span><input type="range" data-k="gi' + i + '" min="0" max="100" step="1" value="' + it.p + '"><button data-e="gix' + i + '" title="×">×</button></div>').join("") +
          '<select data-k="gadd"><option value="">' + t("vAdd") + "</option>" + Object.keys(TYPES).filter((k) => !g.items.some((it) => it.t === k)).map((k) => '<option value="' + k + '">' + tl(TYPES[k].n) + "</option>").join("") + "</select>" +
          sl("gdens", t("vDens"), 0.2, 150, 0.1, g.dens) + sl("gsp", t("vSp"), 0.25, 1.5, 0.05, g.sp == null ? 1 : g.sp) + sl("gsmin", t("vSmin"), 0.3, 3, 0.05, g.smin) + sl("gsmax", t("vSmax"), 0.3, 3, 0.05, g.smax) + sl("gslopeMin", t("vSlopeMin"), 0, 80, 1, g.slopeMin || 0, "°") + sl("gslope", t("vSlope"), 5, 90, 1, g.slope, "°") + sl("groad", t("vRoad"), 0, 30, 0.5, g.road, " m") +
          '<div class="ef-btns"><button data-e="gdel">' + t("vDelG") + "</button></div></div>";
      }
      h += '<h4>' + (PR.lang === "en" ? "Procedural vegetation" : "Prozedurale Vegetation") + "</h4>" + chk("vproc", PR.lang === "en" ? "Grow plants from the ground texture (near the camera, not saved)" : "Pflanzen aus der Bodenart wachsen lassen (nur nahe der Kamera, wird nicht gespeichert)", V.proc.on) +
        (V.proc.on ? '<label class="ef-row"><span>' + (PR.lang === "en" ? "Density %" : "Dichte %") + '</span><input type="text" inputmode="numeric" data-k="vprocd" value="' + Math.round(V.proc.d * 100) + '"></label>' + sl("vprocw", PR.lang === "en" ? "Forest density" : "Walddichte", 10, 300, 5, Math.round(V.proc.wd * 100), " %") + '<p class="ef-dim">' + (PR.lang === "en" ? "Hand-painted plants win: where more than 3 of the same size stand in a 64 m field, nothing is generated. The eraser blocks the area for good." : "Von Hand gemalte Pflanzen haben Vorrang: Stehen in einem 64-m-Feld mehr als 3 gleich große, wächst dort nichts dazu. Der Radierer sperrt die Fläche dauerhaft.") + "</p>" : "") +
        '<p class="ef-dim">' + fmt(t("vCount"), { n: V.count() }) + "</p><p>" + t("hVeg") + "</p>";
    } else if (s.tool === "bau") {   /* Gebäude-Pinsel (seit v0.15) */
      const S = STILE.find((q) => q.id === s.bstil) || STILE[0], bw = s.bw || {}, rr = [0, 90, 180, 270].map((a) => (a + s.brot) % 360).join("°, ");
      if (S.stadt) stilLaden(S.id);   /* v0.78: Modelle schon beim Auswählen holen */
      if (S.typen.some((T) => !typInfo(T.id))) stilLaden(S.id).then(() => { if (this.s.tool === "bau" && this.root && this.root.isConnected) this.panel(); });
      h = "<h3>" + t("tBau") + "</h3><h4>" + t("bStil") + '</h4><div class="ef-groups">' + STILE.map((q) => '<button data-seg="bstil" data-v="' + q.id + '" aria-pressed="' + (q.id === S.id) + '">' + esc(tl(q.n)) + "</button>").join("") + "</div>" +
        seg("bmode", [["paint", t("bPaint")], ["erase", t("bErase")]], s.bmode) + sl("br", t("radius"), 10, 400, 5, s.br, " m") + sl("bdens", t("bDens"), 1, 60, 1, s.bdens) + sl("bgap", t("bGap"), 0, 30, 0.5, s.bgap, " m") + (w.netz.bb ? chk("bstr", t("bStr"), s.bstr) + '<p class="ef-dim">' + t("bStrH") + "</p>" : "") +
        sl("brot", t("bRot"), 0, 89, 1, s.brot, "°") + '<p class="ef-dim" id="ef-brot">' + fmt(t("bRotH"), { a: rr }) + "</p>" +
        sl("bsmin", t("bSmin"), 50, 150, 1, s.bsmin, " %") + sl("bsmax", t("bSmax"), 50, 150, 1, s.bsmax, " %") + chk("bonly", t("bOnly"), s.bonly) +
        "<h4>" + t("bMix") + '</h4><div class="ef-box">' + S.typen.map((T) => { const v = bw[T.id] == null ? 50 : bw[T.id], G = typInfo(T.id); return '<label class="ef-row"><span>' + esc(tl(T.n)) + (G ? ' <i class="ef-dim">' + Math.round(G.hx * 2) + "×" + Math.round(G.hz * 2) + "×" + Math.round(G.h) + " m</i>" : "") + ' <em id="pv-bw_' + T.id + '">' + v + ' %</em></span><input type="range" data-k="bw_' + T.id + '" min="0" max="100" step="1" value="' + v + '" data-u=" %"></label>'; }).join("") +
        '<div class="ef-btns"><button data-e="bwall">' + t("bAll") + '</button><button data-e="bwnone">' + t("bNone") + "</button></div></div>" +
        '<p class="ef-dim" id="ef-bcount">' + fmt(t("bCount"), { n: w.bauten.count() }) + "</p><p>" + t("bHelp") + "</p>";
    } else if (s.tool === "house") {
      const loc = store.get(KEYS.houses, []), hb = (k, n) => '<button data-hk="' + esc(k) + '" aria-pressed="' + (s.hk === k) + '">' + esc(n) + "</button>";
      h = "<h3>" + t("tHouse") + '</h3><p class="ef-dim">' + fmt(t("hsCount"), { n: w.houses.length }) + "</p><h4>" + t("hsFix") + '</h4><div class="ef-groups">' + Object.keys(HOUSES).filter((k) => !HOUSES[k].laden).map((k) => hb(k, tl(HOUSES[k].n))).join("") + "</div>" +
        "<h4>" + t("hsShops") + '</h4><div class="ef-groups">' + Object.keys(HOUSES).filter((k) => HOUSES[k].laden).map((k) => hb(k, tl(HOUSES[k].n))).join("") + "</div>" +   /* seit v0.25 */
        "<h4>" + t("hsLocal") + "</h4>" + (Array.isArray(loc) && loc.length ? '<div class="ef-groups">' + loc.map((d, i) => hb("lokal:" + i, d.name || "?")).join("") + "</div>" : '<p class="ef-dim">' + t("hsNoLocal") + "</p>") +
        sl("ha", t("hsRot"), 0, 345, 15, s.ha, "°");
      const H = this.hsel;
      // Liste der platzierten Häuser (seit v0.18): Klick wählt das Haus und fährt die Kamera hin
      h += "<h4>" + t("hsList") + " (" + w.houses.length + ')</h4><div class="ef-groups">' + w.houses.map((x, i) => '<button data-hs="' + i + '" aria-pressed="' + (x === H) + '">' + esc(x.def.name || x.e.k) + (x.e.home ? " · " + t("hsHomeTag") : "") + "</button>").join("") + "</div>";
      if (H) h += '<div class="ef-box"><b>' + t("hsSel") + '</b> <span class="ef-dim">' + esc(H.def.name || H.e.k) + "</span>" + sl("hrot", t("hsRot"), 0, 359.9, 0.1, +(H.e.a || 0).toFixed(1), "°") +
        '<div class="ef-btns ef-hrfine ef-hr4">' + [-1, -0.1, 0.1, 1].map((v) => '<button data-hr="' + v + '">' + (v > 0 ? "+" : "−") + String(Math.abs(v)).replace(".", ",") + "°</button>").join("") + "</div>" + numf("hrot", (+(H.e.a || 0)).toFixed(1), "°") + sl("hy", t("hsY"), -50, 150, 0.01, +(+H.e.y).toFixed(2), " m") +
        '<div class="ef-btns ef-hrfine">' + [-1, -0.1, -0.01, 0.01, 0.1, 1].map((v) => '<button data-hh="' + v + '">' + (v > 0 ? "+" : "−") + String(Math.abs(v)).replace(".", ",") + "</button>").join("") + "</div>" + numf("hy", (+H.e.y).toFixed(2), " m") +
        chk("hhome", t("hsHome"), !!H.e.home) + (this.hmove ? '<p class="ef-good">' + t("hsMoving") + "</p>" : "") + '<div class="ef-btns"><button data-e="hmove"' + (this.hmove ? ' aria-pressed="true"' : "") + ">" + t("hsMove") + '</button><button data-e="hgo">' + t("hsGo") + '</button><button data-e="hdel">' + t("hsDel") + "</button></div></div>";
      else h += '<p class="ef-dim">' + t("hsNone") + "</p>";
      h += "<p>" + t("hsHelp") + "</p>";
    } else if (s.tool === "env") {
      const E = w.env, WD = Object.assign({}, WATER_DEF, E);
      h = "<h3>" + t("tEnv") + "</h3>" + sl("etime", t("envTime"), 0, 24, 0.25, E.time, " h") + sl("efog", t("envFog"), 0, 100, 1, E.fog, " %") + sl("eview", t("envView"), 4000, 40000, 500, E.view, " m") +
        sl("ewind", t("envWind"), 0, 100, 1, E.wind, " %") + sl("ewdir", t("envWindDir"), 0, 359, 1, E.windDir, "°") +
        "<h4>" + t("envWater") + "</h4>" + chk("ewon", t("envWOn"), WD.wOn) + '<label class="ef-row"><span>' + t("envWY") + '</span><input type="number" step="0.5" data-k="ewy" value="' + WD.wY + '"></label>' + '<label class="ef-row"><span>' + t("envWC") + '</span><input type="color" data-k="ewc" value="' + esc(WD.wCol) + '"></label>' + sl("ewr", t("envWR"), 0, 100, 1, WD.wRef, " %") + '<p class="ef-dim">' + t("envWNote") + "</p>" +
        "<h4>" + t("wxRefl") + "</h4>" + chk("wx_wBake", t("wxBake"), WD.wBake) + '<label class="ef-row"><span>' + t("wxBakeRes") + '</span><select data-k="wx_wBakeRes">' + [256, 512, 1024, 2048].map((r) => '<option value="' + r + '"' + (+WD.wBakeRes === r ? " selected" : "") + ">" + r + "</option>").join("") + "</select></label>" +
        '<div class="ef-btns"><button data-e="wbake">' + t("wxBakeBtn") + '</button></div><p class="ef-dim" id="ef-wbaked">' + (WD.wBX != null ? fmt(t("wxBaked"), { x: Math.round(WD.wBX), z: Math.round(WD.wBZ) }) : "") + "</p><p class=\"ef-dim\">" + t("wxBakeNote") + "</p>" +
        "<h4>" + t("wxWaves") + "</h4>" + sl("wx_wvAmp", t("wxAmp"), 0, 100, 1, WD.wvAmp, " %") + sl("wx_wvLen", t("wxLen"), 2, 200, 1, WD.wvLen, " m") + sl("wx_wvSpd", t("wxSpd"), 0, 300, 5, WD.wvSpd, " %") + sl("wx_wvDir", t("wxDir"), 0, 359, 1, WD.wvDir, "°") +
        sl("wx_wvChop", t("wxChop"), 0, 100, 1, WD.wvChop, " %") + sl("wx_wvDet", t("wxDet"), 0, 100, 1, WD.wvDet, " %") + sl("wx_wvFade", t("wxFade"), 200, 20000, 100, WD.wvFade, " m") + sl("wx_wvTint", t("wxTint"), 0, 100, 1, WD.wvTint, " %") +
        "<h4>" + t("wxFoam") + "</h4>" + chk("wx_fmOn", t("wxFmOn"), WD.fmOn) + sl("wx_fmW", t("wxFmW"), 0, 120, 1, WD.fmW, " m") + sl("wx_fmStr", t("wxFmStr"), 0, 100, 1, WD.fmStr, " %") + sl("wx_fmLen", t("wxFmLen"), 2, 60, 0.5, WD.fmLen, " m") + sl("wx_fmSpd", t("wxFmSpd"), 0, 300, 5, WD.fmSpd, " %") +
        sl("wx_fmNoise", t("wxFmNoise"), 1, 40, 0.5, WD.fmNoise, " m") + sl("wx_fmEdge", t("wxFmEdge"), 0, 10, 0.1, WD.fmEdge, " m") + '<label class="ef-row"><span>' + t("wxFmCol") + '</span><input type="color" data-k="wx_fmCol" value="' + esc(WD.fmCol) + '"></label>' +
        sl("wx_fmFade", t("wxFmFade"), 500, 20000, 100, WD.fmFade, " m") + sl("wx_fmShallow", t("wxFmShallow"), 0, 100, 1, WD.fmShallow, " %") + '<p class="ef-dim">' + t("wxNote") + '</p>' +
        '<div class="ef-btns"><button data-e="wexp">' + t("wxExp") + '</button><button data-e="wreset">' + t("wxReset") + "</button></div> " + '<p class="ef-dim">' + t("envNote") + "</p>";
    } else if (s.tool === "race") {   // Rennstrecke (seit Raycrr v0.12)
      const R = w.race || { mode: "lap", laps: 3, start: null, finish: null, cps: [] }, lap = R.mode === "lap", gs = this.gsel;
      if (!lap || s.gk !== "finish") {} else s.gk = "cp";
      const item = (id, lab, set) => '<button data-gsel="' + id + '" aria-pressed="' + (gs === id) + '"' + (set ? "" : " disabled") + ">" + lab + (set ? "" : ' <span class="ef-dim">' + t("raNone") + "</span>") + "</button>";
      const miss = []; if (!R.start) miss.push(t(lap ? "raSF" : "raStart")); if (!lap && !R.finish) miss.push(t("raFin"));
      h = "<h3>" + t("raTitle") + '</h3><div class="ef-row"><span>' + t("raMode") + "</span></div>" + seg("gmode", [["lap", t("raLap")], ["one", t("raOne")]], R.mode) +
        (lap ? sl("glaps", t("raLaps"), 1, 20, 1, R.laps, "") : "") +
        '<div class="ef-row"><span>' + t("raSet") + "</span></div>" + seg("gk", [["start", t(lap ? "raSF" : "raStart")], ["cp", t("raCp")]].concat(lap ? [] : [["finish", t("raFin")]]), s.gk) +
        "<h4>" + t("raGates") + '</h4><div class="ef-groups ef-gates">' + item("start", t(lap ? "raSF" : "raStart"), !!R.start) + R.cps.map((g, i) => item(i, t("raCp") + " " + (i + 1), true)).join("") + (lap ? "" : item("finish", t("raFin"), !!R.finish)) + "</div>";
      const G = this.gateGet(gs);
      if (G) h += '<div class="ef-box">' + sl("gw", t("raWidth"), 4, 60, 0.5, G.w, " m") + '<div class="ef-btns"><button data-e="gflip">' + t("raFlip") + '</button><button data-e="gdel">' + t("raDel") + "</button>" + (typeof gs === "number" ? '<button data-e="gup">' + t("raEarlier") + '</button><button data-e="gdown">' + t("raLater") + "</button>" : "") + "</div></div>";
      h += (miss.length ? '<p class="ef-dim">' + fmt(t("raNotReady"), { m: miss.join(", ") }) + "</p>" : "") + '<div class="ef-btns ef-col"><button data-e="gtest" class="ef-pri"' + (raceOk(w.race) ? "" : " disabled") + ">" + t("raTest") + '</button><button data-e="gclear">' + t("raClear") + "</button></div><p>" + t("raHelp") + "</p>";
      this.status(fmt(t("rsRace"), { k: t(s.gk === "cp" ? "raCp" : s.gk === "finish" ? "raFin" : lap ? "raSF" : "raStart") }));
    } else if (s.tool === "airport") {
      h = this.apPanel();
    } else if (s.tool === "staedte") {
      h = this.sgPanel();
    } else if (s.tool === "infra" || s.tool === "city") {
      h = this.stPanel();
    } else if (s.tool === "file") {
      h = "<h3>" + t("tFile") + '</h3><label class="ef-row"><span>' + t("fName") + '</span><input type="text" data-k="fname" value="' + esc(w.name) + '"></label>' +
        '<div class="ef-btns ef-col"><button data-e="export" class="ef-pri">' + t("fExport") + '</button><button data-e="import">' + t("fImport") + '</button><button data-e="std">' + t("fStd") + '</button>' + "</div>" + this.spielMaps() + this.sizeUI() + this.impUI() + "<p>" + t("fNote") + "</p>";
    }
    P.innerHTML = h; this.apShow(); this.stShow(); if (s.tool === "file") this.impShow();
    this.ring.visible = s.tool === "terrain" || s.tool === "paint" || s.tool === "veg" || s.tool === "bau" || (s.tool === "staedte" && !!this.sgCur());
    this.handles.visible = s.tool === "road"; if (this.cutM && (s.tool !== "road" || s.rmode !== "cut")) this.cutM.visible = false;
    this.gateShow();
    if (s.tool !== "house") this.setGhost(null);
    /* Zahlenfeld (seit v0.28): Wert tippen, Enter übernimmt */
    function numf(k, v, unit) { return '<label class="ef-numf"><span>' + t("hsNum") + '</span><input type="text" inputmode="decimal" data-n="' + k + '" value="' + String(v).replace(".", ",") + '"><i>' + unit.trim() + "</i></label>"; }
    function fmtv(v, st) { return st < 1 ? (+v).toFixed(st < 0.1 ? 2 : 1) : v; }
  }
  status(msg) { const e = this.root.querySelector("#ef-st"); if (e) e.textContent = msg || ""; }
  // Maps aus dem Spiel laden (seit v0.20), zum Überarbeiten und neu Exportieren. v0.23: die 5 Raycrr-Maps (3 Rennstrecken, 2 Szenen) sind raus, hier steht nur noch die Standard-Testkarte
  spielMaps() {
    const L = [["eurofly/maps/" + STD_FILE, t("fScStd")]];
    return "<h4>" + t("fGame") + '</h4><div class="ef-btns ef-col">' + L.map((x) => '<button data-e="gload" data-f="' + esc(x[0]) + '">' + esc(x[1]) + "</button>").join("") + '</div><p class="ef-dim">' + t("fGameH") + "</p>";
  }
  // Map-Größe für „Neue leere Map“ (seit v0.17.1)
  sizeUI() {
    const T = this.world.terrain, n = (v) => String(+(+v).toFixed(1)).replace(".", ","), R = rasterFuer(this.s.msize || MAP_STD);
    return "<h4>" + t("mSize") + '</h4><p class="ef-dim">' + fmt(t("mapNow"), { s: n(T.size), c: n(T.cell) }) + '</p><div class="ef-groups">' +
      [20, 40, 80, 160, 320, 640, 1440, 4000, 12000, 24000, 24576].map((v) => '<button data-seg="msize" data-v="' + v + '" aria-pressed="' + (+this.s.msize === v) + '">' + v + " m</button>").join("") + "</div>" +
      '<label class="ef-row"><span>' + t("mSizeOwn") + '</span><input type="text" inputmode="numeric" data-k="msize" value="' + n(R.size) + '"></label>' +
      '<div class="ef-btns ef-col"><button data-e="blank">' + fmt(t("mNewBtn"), { s: n(R.size) }) + '</button></div><p class="ef-dim">' + t("mSizeHint") + "</p>";
  }
  // Szenen-Helfer (seit v0.17.1): Felder für Auto-Platzhalter und Szenen-Kamera
  helferUI(O, sl, chk) {
    const e = O.e, rot = ((((e.a || 0) + 180) % 360) + 360) % 360 - 180;
    let h = sl("o_a", t("oRotSel"), -180, 180, 0.5, +rot.toFixed(1), "°");
    if (e.k === "autoplatz") {
      h += sl("o_nr", t("opNr"), 1, 12, 1, e.nr || 1, "") + '<p class="ef-dim">' + t("opCar") + '</p><div class="ef-groups"><button data-ocar="" aria-pressed="' + !e.car + '">' + t("opNone") + "</button>" +
        SPIELAUTOS.map((a) => '<button data-ocar="' + a.id + '" aria-pressed="' + (e.car === a.id) + '">' + esc(a.def.name) + "</button>").join("") + "</div>";
      const A = e.car && spielAuto(e.car); if (A) h += '<div class="ef-lack">' + A.farben.map((f, i) => '<button data-olack="' + i + '" title="' + esc(farbName(A, i)) + '" aria-pressed="' + ((e.l || 0) === i) + '" style="background:' + f[1] + '"></button>').join("") + "</div>";
    } else if (e.k === "kamera") {
      const k = Object.assign({}, KAM_DEF, e), fi = FSTOPS.reduce((b, v, i) => (Math.abs(v - k.fs) < Math.abs(FSTOPS[b] - k.fs) ? i : b), 0), d = kameraFokus(e, this.world), r = schaerfe(k.mm, k.fs, d), n1 = (v) => String(+v.toFixed(v < 10 ? 2 : 1)).replace(".", ",");
      h += sl("o_ch", t("okH"), 0.1, 20, 0.05, k.ch, " m") + sl("o_cp", t("okP"), -45, 85, 0.5, k.cp, "°") + sl("o_cr", t("okR"), -30, 30, 0.5, k.cr, "°") +
        sl("o_mm", t("okMM"), 14, 200, 1, k.mm, " mm") + sl("o_fsi", t("okFS"), 0, FSTOPS.length - 1, 1, fi, "").replace('<em id="pv-o_fsi">' + fi + "</em>", '<em id="pv-o_fsi">f/' + String(FSTOPS[fi]).replace(".", ",") + "</em>") +
        chk("o_af", t("okAF"), !(k.fd > 0)) + (k.fd > 0 ? sl("o_fd", t("okFD"), 0.3, 100, 0.1, k.fd, " m") : "") +
        '<p class="ef-dim" id="ef-okinfo">' + fmt(t("okInfo"), { d: n1(d), a: n1(r[0]), b: r[1] === Infinity ? "∞" : n1(r[1]) }) + "</p>" +
        '<div class="ef-btns ef-col"><button data-e="camview" class="ef-pri">' + t(this.camView === O ? "okViewEnd" : "okView") + '</button></div><p class="ef-dim">' + t("okHint") + "</p>";
    }
    return h;
  }
  // Durch die Szenen-Kamera schauen: Pose, Bildwinkel aus der Brennweite, Schärfentiefe in der Engine
  camViewSet(o) {
    this.camView = o || null; const W = this.world;
    W.objs.zeigeHelfer(true, !o); if (!o) this.eng.dof = null;
    let lab = this.root.querySelector("#ef-camlab"); if (o && !lab) { lab = el("div", "ef-camlab", ""); lab.id = "ef-camlab"; this.root.appendChild(lab); this.frame = el("div", "ef-camframe", ""); this.root.appendChild(this.frame); }
    if (!o && lab) { lab.remove(); if (this.frame) this.frame.remove(); this.frame = null; }
    this.root.classList.toggle("ef-camviewing", !!o);
    if (this.s.tool === "obj" || this.s.tool === "spieler") this.panel();
  }
  kamerasNeu() { this.world.objs.list.forEach((o) => { if (o.e.k === "kamera" && !(o.e.fd > 0)) this.world.objs.neu(o); }); }
  // Haus fein drehen (seit v0.27): Schritte bis 0,1°
  /* Haus-Höhe fein (seit v0.28) und Werte direkt setzen */
  hhoch(d) { const H = this.hsel; if (!H) return; this.push(); H.e.y = +((+H.e.y || 0) + d).toFixed(2); H.place(); this.world.housesChanged(); autosave(this.world); this.panel(); }
  hset(k, raw) {
    const H = this.hsel; if (!H) return false; const v = parseFloat(String(raw).replace(",", ".").replace(/[^0-9.+-]/g, "")); if (!isFinite(v)) return false;
    this.push(); if (k === "hrot") H.e.a = +(((v % 360) + 360) % 360).toFixed(1); else H.e.y = +Math.max(-500, Math.min(500, v)).toFixed(2);
    H.place(); this.world.housesChanged(); autosave(this.world); this.panel(); return true;
  }
  hdreh(d) { const H = this.hsel; if (!H) return; this.push(); H.e.a = +((((H.e.a || 0) + d) % 360 + 360) % 360).toFixed(1); H.place(); this.world.housesChanged(); autosave(this.world); this.panel(); }
  click(e) {
    const im = e.target.closest("[data-imp]"); if (im) { this.impClick(im); return; }
    const ap = e.target.closest("[data-ap]"); if (ap) { this.apAction(ap.getAttribute("data-ap"), ap); return; }
    const sgb = e.target.closest("[data-sg]"); if (sgb) { this.sgClick(sgb.getAttribute("data-sg"), sgb); return; }
    const stb = e.target.closest("[data-st]"); if (stb) { this.stClick(stb.getAttribute("data-st"), stb); return; }
    const oc = e.target.closest("[data-ocar]"); if (oc && this.osel) { this.push(); const v = oc.getAttribute("data-ocar"); this.osel.e.car = v || undefined; this.osel.e.l = undefined; this.world.objs.neu(this.osel); this.panel(); autosave(this.world); return; }
    const lk = e.target.closest("[data-olack]"); if (lk && this.osel) { this.push(); this.osel.e.l = +lk.getAttribute("data-olack") || undefined; this.world.objs.neu(this.osel); this.panel(); autosave(this.world); return; }
    const tb = e.target.closest("[data-tool]"); if (tb) { this.setTool(tb.getAttribute("data-tool")); return; }
    const hs = e.target.closest("[data-hs]"); if (hs) { const H = this.world.houses[+hs.getAttribute("data-hs")]; if (H) { if (this.hmove) this.moveCancel(); this.hsel = H; this.cam.x = H.e.x; this.cam.z = H.e.z; this.cam.dist = Math.min(this.cam.dist, 60); this.panel(); this.saveUI(); } return; }
    const hr = e.target.closest("[data-hr]"); if (hr && this.hsel) { this.hdreh(+hr.getAttribute("data-hr")); return; }
    const hh = e.target.closest("[data-hh]"); if (hh && this.hsel) { this.hhoch(+hh.getAttribute("data-hh")); return; }   // Feindrehung (seit v0.27)
    const hk = e.target.closest("[data-hk]"); if (hk) { this.s.hk = hk.getAttribute("data-hk"); this.hgk = ""; this.panel(); this.saveUI(); return; }
    const gb = e.target.closest("[data-gsel]"); if (gb) { const v = gb.getAttribute("data-gsel"), id = /^\d+$/.test(v) ? +v : v, G = this.gateGet(id); this.gsel = id; if (G) { this.cam.x = G.x; this.cam.z = G.z; this.cam.dist = Math.min(this.cam.dist, 120); } this.gateChanged(false); this.panel(); return; }
    const sg0 = e.target.closest('[data-seg="gmode"]'); if (sg0) { this.push(); const R = this.raceObj(); R.mode = sg0.getAttribute("data-v"); if (R.mode === "lap" && this.gsel === "finish") this.gsel = null; this.gateChanged(); return; }
    const sg = e.target.closest("[data-seg]");
    if (sg) { const k = sg.getAttribute("data-seg"), v = sg.getAttribute("data-v"); this.s[k] = /^(layer|vg|rterr)$/.test(k) ? +v : v;
      if (k === "rmode") { this.place = null; this.sel = -1; this.rebuildHandles(); }
      if (k === "rtyp" && TYPEN[v] && TYPEN[v].track) this.s.stw = TYPEN[v].w;   /* Standardbreite des Typs (v0.16) */
      if (k === "rtyp" && this.pt() && this.rd() && this.rd().typ !== v) { this.selNone(); this.rebuildHandles(); }   // anderer Typ: nächster Klick beginnt eine neue Straße
      this.panel(); this.preview(); this.saveUI(); return; }
    const b = e.target.closest("[data-e]"); if (!b) return;
    const a = b.getAttribute("data-e"), w = this.world, R = this.rd(), p = this.pt();
    if (a === "undo") this.doUndo(); else if (a === "redo") this.doRedo();
    else if (a === "camview") { const o = this.osel && this.osel.e.k === "kamera" ? this.osel : null; this.camViewSet(this.camView || !o ? null : o); }
    else if (a === "drive") { autosave(w, true); this.app.flug({ fromEditor: true }); }
    else if (a === "gtest") { autosave(w, true); this.app.flug({ fromEditor: true }); }
    else if (a === "gflip") this.raceKey({ code: "KeyR" }); else if (a === "gdel") this.raceKey({ code: "Delete" }); else if (a === "gup") this.raceKey({ code: "Comma" }); else if (a === "gdown") this.raceKey({ code: "Period" });
    else if (a === "gclear") { if (w.race) { this.push(); w.race = null; this.gsel = null; this.gateChanged(); } }
    else if (a === "cars" || a === "planes") { autosave(w, true); this.app.go("planes"); }   // Flugzeug-Ersteller (Euro Flight Simulator)
    else if (a === "flight") { autosave(w, true); this.app.flug({ fromEditor: true }); }   // Testflug auf dieser Map
    else if (a === "play") { autosave(w, true); this.app.go("play", { fromEditor: true }); }
    else if (a === "house") { autosave(w, true); this.app.go("house"); }
    else if (a === "odel" && this.osel) { this.push(); w.objs.remove(this.osel); this.osel = null; this.boxCheck(); this.panel(); autosave(w); }
    else if (a === "hmove" && this.hsel) { if (this.hmove) this.moveCancel(); else this.moveStart(); }
    else if (a === "hgo" && this.hsel) { this.cam.x = this.hsel.e.x; this.cam.z = this.hsel.e.z; this.cam.dist = Math.min(this.cam.dist, 60); this.saveUI(); }
    else if (a === "hdel" && this.hsel) { this.hmove = null; this.push(); w.removeHouse(this.hsel); this.hsel = null; w.housesChanged(); this.panel(); autosave(w); }
    else if (a === "menu") { autosave(w, true); this.app.menue(); }
    else if (/^py[+-]\d$/.test(a) && p) { this.push(); this.soft("y", +a.slice(2)); this.roadEdit(true); }
    else if (a === "snap" && p) { this.push(); p.y = w.terrain.heightAt(p.x, p.z, true) + 0.15; this.roadEdit(true); }
    else if (a === "pdel" && p) this.delPoint();
    else if ((a === "pgs0" || a === "pgs1") && p) { this.push(); p.gs = a === "pgs1" ? 1 : 0; this.roadEdit(true); this.panel(); }
    else if (a === "walkall" && R && p) { this.push(); R.pts.forEach((q) => { q.sl = !!p.sl; q.sr = !!p.sr; q.gs = p.gs ? 1 : 0; }); this.roadEdit(true); this.panel(); }
    else if (a === "snapall" && R) { this.push(); R.pts.forEach((q) => { q.y = w.terrain.heightAt(q.x, q.z, true) + 0.15; }); this.roadEdit(true); }
    else if (a === "smoothh" && R) { this.push(); const n = R.pts.length, y = R.pts.map((q) => q.y); R.pts.forEach((q, i) => { const pa = R.closed ? y[(i - 1 + n) % n] : y[Math.max(0, i - 1)], pb = R.closed ? y[(i + 1) % n] : y[Math.min(n - 1, i + 1)]; q.y = (y[i] * 2 + pa + pb) / 4; }); this.roadEdit(true); }
    else if (a === "rtypset" && R) { this.push(); R.typ = this.s.rtyp; if (TYPEN[R.typ].track) R.tw = this.s.stw; R.pts.forEach((q) => { q.w = TYPEN[R.typ].w; q.cl = q.cr = false; q.a = 0; }); this.roadEdit(true); this.selShow(); }
    else if (a === "bflat" && R) { this.push(); R.pts.forEach((q) => { q.bank = 0; }); this.roadEdit(true); }
    else if (a === "rflip" && R) { this.push(); R.pts.reverse(); this.roadEdit(true); this.selShow(); }
    else if (a === "rdel" && R) { this.push(); w.removeRoad(R); if (!w.roads.length) w.addRoad(); this.selNone(); this.roadEdit(true); }
    else if (a === "bwall" || a === "bwnone") { const S = STILE.find((q) => q.id === this.s.bstil) || STILE[0], bw = this.s.bw || (this.s.bw = {}); S.typen.forEach((T) => { bw[T.id] = a === "bwall" ? 50 : 0; }); this.panel(); }
    else if (a === "gnew") { const G = w.veg.groups; G.push({ id: "g" + Date.now(), n: t("vNew") + " " + (G.length + 1), items: [{ t: "bush", p: 100 }], dens: 3, smin: 0.8, smax: 1.2, slope: 35, road: 2 }); this.s.vg = G.length - 1; this.panel(); autosave(w); }
    else if (a === "gdel") { const G = w.veg.groups; if (G.length > 1) { G.splice(this.s.vg, 1); this.s.vg = 0; this.panel(); autosave(w); } }
    else if (/^gix\d+$/.test(a)) { const g = w.veg.groups[this.s.vg]; g.items.splice(+a.slice(3), 1); this.panel(); autosave(w); }
    else if (a === "wbake") { const cx = this.cam.x, cz = this.cam.z; w.setEnv({ wBX: cx, wBZ: cz }); w.water.requestBake(cx, cz); const el2 = this.root.querySelector("#ef-wbaked"); if (el2) el2.textContent = fmt(t("wxBaked"), { x: Math.round(cx), z: Math.round(cz) }); }
    else if (a === "wexp") { const o = {}; WATER_KEYS.forEach((k) => { o[k] = w.env[k] !== undefined ? w.env[k] : WATER_DEF[k]; }); const f = "EuroFly_Wasser_Einstellungen.json", bl = new Blob([JSON.stringify(o, null, 1)], { type: "application/json" }), url = URL.createObjectURL(bl), an = document.createElement("a"); an.href = url; an.download = f; document.body.appendChild(an); an.click(); an.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000); this.app.toast(fmt(t("wxExpDone"), { f: f })); }
    else if (a === "wreset") { const o = {}; WATER_KEYS.forEach((k) => { if (k !== "wOn" && k !== "wY") o[k] = WATER_DEF[k]; }); w.setEnv(o); this.panel(); }
    else if (a === "export") { this.app.toast(t("fPack")); download(w, w.name).then((f) => this.app.toast(fmt(t("fDone"), { f: f }), 5000)); }
    else if (a === "import") this.root.querySelector("#ef-file").click();
    else if (a === "gload") {
      if (!confirmLite(t("fSure"))) return; const f = b.getAttribute("data-f");
      holeText(f + (PR.stamp ? "?v=" + PR.stamp : "")).then((txt) => {
        if (this.app.mode !== this) return; this.push();
        if (loadText(w, txt)) { w.std = STD_MAP; w.stdN = STD_NAME;   /* bleibt beim nächsten Start erhalten */ this.selNone(); this.rebuildHandles(); this.panel(); autosave(w); const T = w.terrain; this.cam.x = 0; this.cam.z = 0; this.cam.dist = clamp(T.size * 0.6, 20, 700); this.app.toast(fmt(t("fLoaded"), { n: w.name })); }
        else { this.undo.pop(); this.app.toast(t("fBad")); }
      }).catch(() => this.app.toast(t("fBad")));
    }
    else if (a === "std" || a === "blank") {
      if (!confirmLite(t("fSure"))) return; this.push();
      const done = () => { this.selNone(); this.rebuildHandles(); this.panel(); autosave(w); };
      if (a === "std") loadStandard(w, PR.stamp).then((ok) => { if (ok) done(); else { this.undo.pop(); this.app.toast(t("laFehlT"), 6000); } });
      else { const R = rasterFuer(this.s.msize || MAP_STD); w.blank(R.size); this.cam.x = 0; this.cam.z = 0; this.cam.dist = clamp(R.size * 1.1, 6, 30000); done(); }   // Größe seit v0.17.1   // Standardkarte aus eurofly/maps/MainMap.txt (seit v0.24)
    }
  }
  input(e) {
    const k = e.target.getAttribute("data-k"); if (!k) return;
    const w = this.world, R = this.rd(), p = this.pt(), v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value, g = w.veg.groups[this.s.vg];
    const lab = this.root.querySelector("#pv-" + k); if (lab && e.target.type === "range") lab.textContent = (e.target.step < 1 ? (+v).toFixed(e.target.step < 0.1 ? 2 : 1) : v) + (e.target.getAttribute("data-u") || "");
    if (/^sg_/.test(k)) { this.sgInput(k, v); return; }
    if (/^st_/.test(k)) { this.stInput(k, v); return; }
    if (k === "aplev") { this.apLev = v; this.apLevI = this.apSel; return; }
    if (k === "apname") { const a = this.world.airports[this.apSel]; if (a) { if (!this.apTyping) { this.push(); this.apTyping = true; } a.name = String(v).slice(0, 60); } return; }
    if (k === "stw") {   // Piste / Rollweg / Parkspot: Breite
      this.s[k] = v; const R0 = this.rd(); if (R0 && R0.typ && TYPEN[R0.typ] && TYPEN[R0.typ].track) { if (!this.sliding) { this.push(); this.sliding = true; } R0.tw = v; this.roadEdit(false); }
      return;
    }
    if (/^o_/.test(k) && this.osel) {   // Szenen-Helfer (seit v0.17.1)
      const O = this.osel, E = O.e; if (!this.sliding && e.target.type === "range") { this.push(); this.sliding = true; }
      if (k === "o_af") { this.push(); E.fd = v ? 0 : +kameraFokus(E, w).toFixed(1); w.objs.neu(O); autosave(w); this.panel(); return; }
      if (k === "o_a") E.a = (+v + 360) % 360; else if (k === "o_fsi") E.fs = FSTOPS[+v]; else E[k.slice(2)] = +v;
      if (k === "o_fsi" && lab) lab.textContent = "f/" + String(E.fs).replace(".", ",");
      w.objs.neu(O); if (E.k === "autoplatz") this.kamerasNeu(); return;
    }
    if (k === "msize") { this.s.msize = v; return; }
    if (/^bw_/.test(k)) { (this.s.bw || (this.s.bw = {}))[k.slice(3)] = +v; return; }
    if (k === "brot") { const q = this.root.querySelector("#ef-brot"); if (q) q.textContent = fmt(t("bRotH"), { a: [0, 90, 180, 270].map((a) => (a + +v) % 360).join("°, ") }); }
    if (k in this.s) { this.s[k] = v; if (k === "rh") this.preview(); if (k === "ha") this.hgk = ""; return; }
    if ((k === "hrot" || k === "hy") && this.hsel) { if (!this.sliding) { this.push(); this.sliding = true; } if (k === "hrot") this.hsel.e.a = v; else this.hsel.e.y = v; this.hsel.place(); const nf = this.root.querySelector('[data-n="' + k + '"]'); if (nf) nf.value = (+v).toFixed(k === "hy" ? 2 : 1).replace(".", ","); return; }
    if (k === "py" || k === "pw" || k === "pb") {
      if (!p) return; if (!this.sliding) { this.push(); this.sliding = true; }
      if (k === "pw") p.w = v; else { const key = k === "py" ? "y" : "bank"; this.soft(key, v - p[key]); }   // Höhe und Neigung mit Härte
      this.roadEdit(false); return;
    }
    if (k === "glaps") { if (!this.sliding) { this.push(); this.sliding = true; } this.raceObj().laps = v; return; }
    if (k === "gw") { const G = this.gateGet(this.gsel); if (!G) return; if (!this.sliding) { this.push(); this.sliding = true; } G.w = v; this.gateChanged(false); return; }
    if (k === "fall") { if (!R) return; if (!this.sliding) { this.push(); this.sliding = true; } R.fall = v; return; }
    if (k === "gname" && g) { g.n = v; return; }
    if (/^gi\d+$/.test(k) && g) { g.items[+k.slice(2)].p = v; lab.textContent = v + " %"; return; }
    if (g && /^g(dens|sp|smin|smax|slope|slopeMin|road)$/.test(k)) { g[k.slice(1)] = v; return; }
    if (/^wx_/.test(k)) { const key = k.slice(3), val = (key === "fmCol") ? String(v) : (typeof v === "boolean" ? v : parseFloat(String(v))); if (typeof val === "number" && !isFinite(val)) return; if (key === "wBakeRes" && e.target.tagName === "SELECT") return this.wxSet(key, val); this.wxSet(key, val); return; }
    if (/^ew(on|y|c|r)$/.test(k)) { const m = { ewon: "wOn", ewy: "wY", ewc: "wCol", ewr: "wRef" }, val = k === "ewon" ? !!v : k === "ewc" ? String(v) : parseFloat(String(v).replace(",", ".")); if (typeof val === "number" && !isFinite(val)) return; w.setEnv({ [m[k]]: val }); return; }
    if (/^e(time|fog|view|wind|wdir)$/.test(k)) { const m = { etime: "time", efog: "fog", eview: "view", ewind: "wind", ewdir: "windDir" }; w.setEnv({ [m[k]]: v }); return; }
    if (k === "fname") { w.name = v; this.root.querySelector("#ef-ename").textContent = v; }
  }
  /* Wasser-Einstellung setzen (v0.25.6); Änderung der Auflösung backt neu */
  wxSet(key, val) { const w = this.world; w.setEnv({ [key]: val }); if (key === "wBakeRes" || (key === "wBake" && val)) w.water.requestBake(isFinite(+w.env.wBX) && w.env.wBX != null ? +w.env.wBX : this.cam.x, isFinite(+w.env.wBZ) && w.env.wBZ != null ? +w.env.wBZ : this.cam.z); }
  change(e) {
    const w = this.world, k = e.target.getAttribute("data-k");
    if (e.target.id === "ef-ab") { this.s.ab = e.target.value; this.saveUI(); e.target.blur(); return; }
    if (e.target.id === "ef-imp-h" || e.target.id === "ef-imp-b") { this.impFile(e.target, e.target.id === "ef-imp-h" ? "h" : "b"); return; }
    { const ik = e.target.getAttribute("data-impn"); if (ik) { this.impNum(ik, e.target.value); return; } }
    if (k === "vproc") { w.veg.proc.setOn(e.target.checked); autosave(w); this.panel(); return; }
    if (k === "vprocw") { w.veg.proc.setWD(+e.target.value / 100); autosave(w); return; }   /* Walddichte (v0.23): nur Bäume auf Waldboden */
    if (k === "vprocd") { const v = parseFloat(String(e.target.value).replace(",", ".")); if (v === v) { w.veg.proc.setD(v / 100); autosave(w); } this.panel(); return; }
    if (k === "apname") { this.apTyping = false; autosave(w); this.apShow(); const bn = this.root.querySelector('[data-ap="sel"][data-i="' + this.apSel + '"]'); if (bn && w.airports[this.apSel]) bn.textContent = w.airports[this.apSel].name; return; }   /* Panel nicht neu zeichnen: sonst geht der Klick auf den nächsten Knopf verloren */
    if (e.target.id === "ef-file" && e.target.files[0]) {
      const f = e.target.files[0]; e.target.value = "";
      dateiText(f).catch(() => "").then((txt) => { this.push(); if (loadText(w, txt)) { this.selNone(); this.rebuildHandles(); this.panel(); autosave(w); this.app.toast(fmt(t("fLoaded"), { n: w.name })); } else { this.undo.pop(); this.app.toast(t("fBad")); } });
      return;
    }
    if (k === "psl" || k === "psr") { const R = this.rd(), p = this.pt(); if (!R || !p) return; this.push(); p[k === "psl" ? "sl" : "sr"] = e.target.checked; this.roadEdit(true); this.panel(); return; }
    if (k === "pcl" || k === "pcr" || k === "pt" || k === "pbr" || k === "pcp" || k === "closed") {
      const R = this.rd(), p = this.pt(); if (!R) return; this.push();
      if (k === "closed") R.closed = e.target.checked && R.pts.length >= 3; else if (k === "pt" && p) p.t = e.target.checked ? 1 : 0; else if (k === "pbr" && p) p.b = e.target.checked ? 1 : 0; else if (k === "pcp" && p) { p.cp = e.target.checked ? 1 : 0; if (p.cp) p.a = 0; } else if (p) p[k === "pcl" ? "cl" : "cr"] = e.target.checked;
      this.roadEdit(true); return;
    }
    if (k === "gadd" && e.target.value) { const g = w.veg.groups[this.s.vg]; g.items.push({ t: e.target.value, p: 50 }); this.panel(); autosave(w); return; }
    if (k === "hhome" && this.hsel) { this.push(); w.houses.forEach((h) => { delete h.e.home; }); if (e.target.checked) this.hsel.e.home = true; autosave(w); return; }
    if (/^sg_/.test(k || "")) { this.sgChange(k); return; }
    if (/^st_/.test(k || "")) { this.stChange(); return; }
    if (/^o_/.test(k || "") && this.sliding) { this.sliding = false; autosave(w); this.panel(); return; }
    if (k === "msize") { const R = rasterFuer(String(this.s.msize).replace(",", ".")); this.s.msize = R.size; this.panel(); return; }
    if (this.sliding) { this.sliding = false; if (k === "stw") this.roadEdit(true); if (k === "glaps" || k === "gw") autosave(w); if (k === "py" || k === "pw" || k === "pb" || k === "fall") this.roadEdit(true); if (k === "hrot" || k === "hy") { w.housesChanged(); autosave(w); } }
    if (k === "fname" || /^g/.test(k || "") || /^e/.test(k || "")) autosave(w);
    this.saveUI();
  }
  setTool(tool) { if ((tool === "spieler") !== (this.s.tool === "spieler")) this.osel = null; if (tool !== "airport") { this.apNew = false; this.apDraw = null; } if (tool !== this.s.tool) this.stReset(); this.s.tool = tool; this.panel(); this.saveUI(); }
  // Box (v0.13): hat sich die verknüpfte Boxengasse geändert → Straßen, Kreuzungen und Gelände neu
  boxCheck() { const w = this.world; if (!w.boxDirty) return; w.boxDirty = false; w.roadChanged(); this.rebuildHandles(); }
  // ---------- Rennstrecke (seit Raycrr v0.12) ----------
  raceObj() { const w = this.world; if (!w.race) w.race = normRace({ mode: "lap", laps: 3 }); return w.race; }
  gateGet(id) { const R = this.world.race; if (!R || id == null) return null; return id === "start" ? R.start : id === "finish" ? R.finish : R.cps[id] || null; }
  gateSet(id, g) { const R = this.raceObj(); if (id === "start") R.start = g; else if (id === "finish") R.finish = g; else R.cps[id] = g; }
  gateShow() { const R = this.world.race; this.gates.build(this.s.tool === "race" ? R : null, { sel: this.gsel, arrows: true }); }
  gateChanged(full) { this.gateShow(); if (full !== false) { this.panel(); autosave(this.world); } }
  // Tor unter dem Punkt (in der Torbreite, bis 5 m davor/dahinter)
  gatePick(x, z) {
    const R = this.world.race; if (!R) return null; const L = []; if (R.start) L.push(["start", R.start]); R.cps.forEach((g, i) => L.push([i, g])); if (R.mode === "one" && R.finish) L.push(["finish", R.finish]);
    let best = null, bd = 1e9; L.forEach(([id, g]) => { const fx = Math.sin(g.a), fz = Math.cos(g.a), al = (x - g.x) * fx + (z - g.z) * fz, la = (x - g.x) * fz - (z - g.z) * fx; if (Math.abs(al) < 5 && Math.abs(la) < g.w / 2 + 1 && Math.abs(al) < bd) { bd = Math.abs(al); best = id; } });
    return best;
  }
  // neues Tor an der Straße; Richtung so, dass sie vom vorigen Tor wegzeigt
  gateNew(x, z, ref) {
    const w = this.world, g = gateAt(w, x, z) || { x: x, z: z, y: w.terrain.heightAt(x, z, true), a: ref ? ref.a : 0, w: 12 };
    if (ref && (g.x - ref.x) * Math.sin(g.a) + (g.z - ref.z) * Math.cos(g.a) < 0) g.a = Math.atan2(-Math.sin(g.a), -Math.cos(g.a));
    return g;
  }
  raceDown(e) {
    const w = this.world, s = this.s, g = this.groundHit(e.clientX, e.clientY); if (!g) return;
    const hit = this.gatePick(g.x, g.z);
    if (hit != null) { this.gsel = hit; this.push(); this.gdrag = { id: hit, moved: false }; this.gateChanged(false); this.panel(); return; }
    this.push(); const R = this.raceObj();
    if (s.gk === "start") { R.start = this.gateNew(g.x, g.z, null); if (R.start && R.start === this.gateGet("start") && this.gsel !== "start") {} this.gsel = "start"; }
    else if (s.gk === "finish" && R.mode === "one") { R.finish = this.gateNew(g.x, g.z, R.cps[R.cps.length - 1] || R.start); this.gsel = "finish"; }
    else { R.cps.push(this.gateNew(g.x, g.z, R.cps[R.cps.length - 1] || R.start)); this.gsel = R.cps.length - 1; }
    this.gateChanged();
  }
  raceMove(e) {
    const D = this.gdrag, g = this.groundHit(e.clientX, e.clientY); if (!D || !g) return;
    const old = this.gateGet(D.id); if (!old) return; const n = this.gateNew(g.x, g.z, null);
    if (Math.sin(n.a) * Math.sin(old.a) + Math.cos(n.a) * Math.cos(old.a) < 0) n.a = Math.atan2(-Math.sin(n.a), -Math.cos(n.a));   // Richtung beibehalten
    this.gateSet(D.id, n); D.moved = true; this.gateChanged(false);
  }
  raceKey(e) {
    const id = this.gsel, G = this.gateGet(id), R = this.world.race;
    if ((e.code === "Delete" || e.code === "Backspace") && G) { this.push(); if (typeof id === "number") R.cps.splice(id, 1); else this.gateSet(id, null); this.gsel = null; this.gateChanged(); return true; }
    if (e.code === "KeyR" && G && !e.ctrlKey) { this.push(); G.a = Math.atan2(-Math.sin(G.a), -Math.cos(G.a)); this.gateChanged(); return true; }
    if ((e.code === "Comma" || e.code === "Period") && typeof id === "number") { const j = id + (e.code === "Period" ? 1 : -1); if (j < 0 || j >= R.cps.length) return true; this.push(); const tmp = R.cps[j]; R.cps[j] = R.cps[id]; R.cps[id] = tmp; this.gsel = j; this.gateChanged(); return true; }
    if (e.code === "Escape" && id != null) { this.gsel = null; this.gateChanged(); return true; }
    return false;
  }
  // ---------- Flughafen-Zonen (seit v0.16) ----------
  apPanel() {
    const w = this.world, A = w.airports, I = w.apInfo || [], i = this.apSel, a = A[i], f = I[i];
    let h = "<h3>" + t("tAirport") + '</h3><p class="ef-dim">' + t("apHelp") + '</p><div class="ef-btns"><button data-ap="new"' + (this.apNew ? ' class="ef-pri"' : "") + ">" + t(this.apNew ? "apNewOn" : "apNew") + "</button></div>";
    if (this.apNew) h += '<p class="ef-dim">' + fmt(t("apDrawHint"), { n: (this.apDraw || []).length }) + "</p>";
    if (!A.length && !this.apNew) h += '<p class="ef-dim">' + t("apNone") + "</p>";
    if (A.length) h += '<div class="ef-row"><span>' + t("apList") + '</span></div><div class="ef-groups">' + A.map((x, k) => '<button data-ap="sel" data-i="' + k + '" aria-pressed="' + (k === i) + '">' + esc(x.name) + "</button>").join("") + "</div>";
    if (a && f) {
      h += '<div class="ef-box"><label class="ef-row"><span>' + t("apName") + '</span><input type="text" data-k="apname" value="' + esc(a.name) + '"></label>' +
        '<div class="ef-row"><span>' + t("apKind") + '</span></div><div class="ef-groups">' + KINDS.map((k) => '<button data-ap="kind" data-v="' + k + '" aria-pressed="' + (a.kind === k) + '">' + t("apk_" + k) + "</button>").join("") + "</div>" +
        '<div class="ef-row"><span><b>' + t("apRw") + "</b></span></div>" + (f.rwys.length ? f.rwys.map((q) => "<div>" + q.name + ' <span class="ef-dim">' + Math.round(q.len) + " m × " + Math.round(q.w) + " m</span></div>").join("") : '<p class="ef-dim">' + t("apNoRw") + "</p>") +
        '<div class="ef-row"><span><b>' + t("apPk") + "</b></span></div>" + (f.park.length ? "<div>" + f.park.map((p) => "P" + p.nr).join(" · ") + "</div>" : '<p class="ef-dim">' + t("apNoPk") + "</p>") +
        '<div class="ef-row"><span><b>' + t("apLev") + '</b></span></div><p class="ef-dim">' + t("apLevH") + '</p><label class="ef-row"><span>' + t("apLevY") + '</span><input type="number" step="0.1" data-k="aplev" value="' + (this.apLev != null && this.apLevI === i ? this.apLev : Math.round(w.zoneHeight(a) * 10) / 10) + '"></label>' +
        '<div class="ef-btns"><button data-ap="level">' + t("apLevGo") + '</button><button data-ap="del">' + t("apDel") + "</button></div></div>";
    }
    return h;
  }
  apAction(a, b) {
    const w = this.world;
    if (a === "new") { this.apNew = !this.apNew; this.apDraw = this.apNew ? [] : null; this.panel(); return; }
    if (a === "sel") { this.apSel = +b.getAttribute("data-i"); const f = (w.apInfo || [])[this.apSel]; if (f) { this.cam.x = f.cx; this.cam.z = f.cz; } this.panel(); return; }
    const A = w.airports[this.apSel]; if (!A) return;
    if (a === "kind") { this.push(); A.kind = b.getAttribute("data-v"); autosave(w); this.panel(); return; }
    if (a === "level") { const H = this.apLev != null && this.apLevI === this.apSel ? +this.apLev : w.zoneHeight(A); if (!isFinite(H)) return; this.push(); w.levelZone(A, H); this.apLev = null; autosave(w); this.panel(); this.app.toast(fmt(t("apLevDone"), { h: (Math.round(H * 10) / 10).toString().replace(".", PR.lang === "en" ? "." : ",") })); return; }
    if (a === "del") { this.push(); w.airports.splice(this.apSel, 1); this.apSel = Math.min(this.apSel, w.airports.length - 1); w.zonesChanged(); autosave(w); this.panel(); }
  }
  apClose() {
    const D = this.apDraw; if (!this.apNew || !D || D.length < 3) return;
    this.push(); const w = this.world, n = w.airports.length + 1; w.airports.push({ id: "ap" + Date.now().toString(36), name: PR.lang === "en" ? "Airport " + n : "Flughafen " + n, kind: "reg", poly: D.map((p) => [p[0], p[1]]) });
    this.apSel = w.airports.length - 1; this.apNew = false; this.apDraw = null; this.apPv.visible = false; w.zonesChanged(); autosave(w); this.panel();
  }
  apDown(e) {
    const g = this.groundHit(e.clientX, e.clientY); if (!g) return; const w = this.world, tol = Math.max(6, this.cam.dist * 0.025);
    if (this.apNew) {
      const D = this.apDraw || (this.apDraw = []);
      if (D.length >= 3 && Math.hypot(g.x - D[0][0], g.z - D[0][1]) < tol) { this.apClose(); return; }
      D.push([g.x, g.z]); this.apHover(e); this.panel(); return;
    }
    const a = w.airports[this.apSel];
    if (a) { let bi = -1, bd = tol; a.poly.forEach((p, i) => { const d = Math.hypot(p[0] - g.x, p[1] - g.z); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) { this.push(); this.apDrag = { i: bi, moved: false }; return; } }
    let hit = -1; for (let i = w.airports.length - 1; i >= 0; i--) if (w.airports[i].poly.length >= 3 && inPoly(w.airports[i].poly, g.x, g.z)) { hit = i; break; }
    this.apSel = hit; this.panel();
  }
  apDragMove(e) { const g = this.groundHit(e.clientX, e.clientY), a = this.world.airports[this.apSel]; if (!g || !a) return; a.poly[this.apDrag.i] = [g.x, g.z]; this.apDrag.moved = true; this.world.airportsChanged(); this.apShow(); }
  apHover(e) {
    const g = this.groundHit(e.clientX, e.clientY), D = this.apDraw; if (!g || !D || !D.length) { this.apPv.visible = false; return; }
    const T = this.world.terrain, P = D.concat([[g.x, g.z]]), pos = []; P.forEach((p) => pos.push(p[0], T.heightAt(p[0], p[1]) + 3, p[1]));
    this.apPv.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); this.apPv.geometry.computeBoundingSphere(); this.apPv.visible = true;
  }
  apKey(e) {
    if (this.apNew) {
      if (e.code === "Enter" || e.code === "NumpadEnter") { this.apClose(); return true; }
      if (e.code === "Escape") { this.apNew = false; this.apDraw = null; this.apPv.visible = false; this.panel(); return true; }
      if (e.code === "Backspace") { if (this.apDraw && this.apDraw.length) { this.apDraw.pop(); this.apPv.visible = false; this.panel(); } return true; }
      return false;
    }
    if ((e.code === "Delete" || e.code === "Backspace") && this.world.airports[this.apSel]) { this.apAction("del"); return true; }
    if (e.code === "Escape" && this.apSel >= 0) { this.apSel = -1; this.panel(); return true; }
    return false;
  }
  apClear() { const G = this.apG; while (G.children.length) { const o = G.children.pop(); if (o.userData.shared) continue; if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } }
  // Zonen als Linie auf dem Gelände, Punkte der gewählten Zone, Namen der Pisten und Parkplätze
  apShow() {
    const G = this.apG, w = this.world, T = w.terrain; this.apClear(); G.visible = this.s.tool === "airport"; this.apPv.visible = G.visible && this.apPv.visible; if (!G.visible) return;
    const ring = (P, color, closed) => {
      const pos = [], n = P.length, last = closed ? n : n - 1;
      for (let i = 0; i < last; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / 25)); for (let j = 0; j < k; j++) { const f = j / k, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; pos.push(x, T.heightAt(x, z) + 3, z); } }
      if (closed) pos.push(P[0][0], T.heightAt(P[0][0], P[0][1]) + 3, P[0][1]); else if (n) pos.push(P[n - 1][0], T.heightAt(P[n - 1][0], P[n - 1][1]) + 3, P[n - 1][1]);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: color, depthTest: false, transparent: true, opacity: 0.95 })); m.renderOrder = 14; m.frustumCulled = false; G.add(m);
    };
    const vh = (x, z, mat) => { const m = new THREE.Mesh(this.hGeo, mat); m.position.set(x, T.heightAt(x, z) + 3, z); m.renderOrder = 16; m.userData.vh = true; m.userData.shared = true; G.add(m); };
    const lab = (txt, col, x, y, z) => { const s = textSprite(txt, col); s.position.set(x, y, z); G.add(s); };
    w.airports.forEach((a, i) => {
      if (a.poly.length < 3) return; const sel = i === this.apSel; ring(a.poly, sel ? 0xED6A5E : 0x62929E, true);
      if (sel) a.poly.forEach((p) => vh(p[0], p[1], this.hSel));
      const f = (w.apInfo || [])[i]; if (f) lab(a.name, "#FFFFFF", f.cx, T.heightAt(f.cx, f.cz) + 40, f.cz);
    });
    (w.apInfo || []).forEach((f) => {
      f.rwys.forEach((q) => q.ends.forEach((e) => lab(e.name, "#9FF6FF", e.T.x + e.u.x * 30, e.T.y + 12, e.T.z + e.u.z * 30)));
      f.park.forEach((p) => lab("P" + p.nr, "#FFD66B", p.end.x, p.end.y + 10, p.end.z));
    });
    if (this.apDraw && this.apDraw.length) { this.apDraw.forEach((p) => vh(p[0], p[1], this.hMat)); }
  }
  // ---------- Rückgängig ----------
  /* Rückgängig (v0.39): Ein Schritt merkt sich keinen Text der ganzen Map mehr, sondern nur die Teile, die sich danach ändern (Blöcke werden vor der Änderung kopiert). Kostet wenige ms, deshalb 40 Schritte */
  push() { this.undo.push(this.world.stand()); while (this.undo.length > 40) this.undo.shift(); { const M = new Set(); for (let k = this.undo.length - 1; k >= 0; k--) { this.undo[k].T.forEach((q) => M.add(q.t)); if (M.size > 30) { this.undo.splice(0, k); break; } } }   /* v0.68: höchstens rund 30 Gelände-Stände (je 5 MB) */ this.redo = []; this.world.ed = true; }
  /* Ausdünnen (v0.79): fünfmal je Sekunde ein kleiner Schritt, Tempo in % je Sekunde */
  duennen(hp, dt) {
    const s = this.s, V = this.world.veg, D = this.vd || (this.vd = { t: 0, f: 0, n: 0, d: 0 }); D.t += Math.min(dt, 0.1); D.f += dt; D.x = hp.x; D.z = hp.z; if (D.t < 0.2) return;
    const fern = D.f > 0.9; if (fern) D.f = 0; V.duenne(hp.x, hp.z, s.vdr, 1 - Math.pow(1 - s.vdt / 100, D.t), s.vdm / 100, fern, (t, n) => { D.n += n; D.d += n * V.dreiecke(t); }); D.t = 0;
    const tx = this.duennText(), c = this.root.querySelector("#ef-vdn"); if (c) c.textContent = tx; this.status(tx);
  }
  duennText() { const D = this.vd, V = this.world.veg, z = (n) => Math.round(n).toLocaleString(PR.lang === "en" ? "en" : "de"); return D && D.x != null ? fmt(t("vdN"), { r: Math.round(V.proc.rest(D.x, D.z) * 100), n: z(D.n), d: z(D.d) }) : fmt(t("vCount"), { n: V.count() }); }
  doUndo() { if (!this.undo.length) return; const u = this.undo.pop(), C = this.world.stand(); this.redo.push(C); this.world.standHolen(u, C); this.after(); }
  doRedo() { if (!this.redo.length) return; const u = this.redo.pop(), C = this.world.stand(); this.undo.push(C); this.world.standHolen(u, C); this.after(); }
  after() { this.stAfter(); this.apNew = false; this.apDraw = null; this.apDrag = null; this.apSel = Math.min(this.apSel, this.world.airports.length - 1); this.gsel = null; this.hsel = null; this.hdrag = null; this.hmove = null; this.osel = null; this.odrag = null; if (!this.rd()) this.selNone(); else if (this.sel >= this.rd().pts.length) this.sel = -1; this.rebuildHandles(); this.panel(); autosave(this.world); }
  // ---------- Straße ----------
  // Auswahl: Straße sr, Punkt sel. Im Platzier-Modus ist der gewählte Punkt der Anker, von dem aus gebaut wird.
  rd() { return this.world.roads[this.sr] || null; }
  pt() { const r = this.rd(); return r ? r.pts[this.sel] || null : null; }
  selNone() { this.sr = -1; this.sel = -1; this.place = null; }
  roadEdit(full) {
    const w = this.world;
    if (full) { this.prune(); w.roadChanged(); } else { const r = this.rd(); if (r) { r.sample(); r.markBridges(); r.buildMesh(); } }
    this.rebuildHandles(); if (full) { this.panel(); autosave(w); }
  }
  // Straßen mit weniger als 2 Punkten entfernen (außer der gerade begonnenen)
  prune() {
    const w = this.world, keep = this.rd();
    w.roads.slice().forEach((r) => { if (r.pts.length < 2 && r !== keep) w.removeRoad(r); });
    if (!w.roads.length) w.addRoad();
    this.sr = keep ? w.roads.indexOf(keep) : -1; if (this.sr < 0) this.sel = -1;
  }
  // Griffe (seit v0.19): nur noch die offenen Enden der Straßen – dort weiterbauen oder andocken. Keine Zwischen-/Ankerpunkte mehr
  rebuildHandles() {
    const H = this.handles; while (H.children.length) { const c = H.children.pop(); if (c.isLine) c.geometry.dispose(); }
    const T = this.world.terrain; this.hm = []; this.gateShow();
    if (this.s.tool === "road" && this.s.rmode === "bank") { this.bankHandles(); this.selShow(); return; }
    this.world.roads.forEach((R, ri) => { if (R.closed || R.pts.length < 1) return; [0, R.pts.length - 1].forEach((i, k) => {
      if (k && R.pts.length < 2) return; const p = R.pts[i];
      const on = ri === this.sr && i === this.sel, m = new THREE.Mesh(this.hGeo, on ? this.hSel : this.hMat); m.position.set(p.x, p.y + 1.2, p.z); m.renderOrder = 11;
      m.userData.k = on ? 1.1 : 0.9; H.add(m); this.hm.push({ m: m, r: ri, i: i });
      const gy = T.heightAt(p.x, p.z, true), lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(p.x, gy, p.z)]);
      const l = new THREE.Line(lg, this.lMat); l.renderOrder = 11; H.add(l);
    }); });
    this.selShow();
  }
  // Neigen: Punkte der gewählten Straße als kleine Marken, gewählter Punkt groß; Pfeil zeigt die Richtung der Straße (+ = links höher)
  bankHandles() {
    const R = this.rd(), H = this.handles; if (!R || R.pts.length < 2) return;
    R.pts.forEach((p, i) => {
      const on = i === this.sel, m = new THREE.Mesh(this.hGeo, on ? this.hSel : this.hMat); m.position.set(p.x, p.y + (on ? 1.6 : 0.9), p.z); m.renderOrder = 11;
      m.userData.k = on ? 1.1 : 0.45; H.add(m); this.hm.push({ m: m, r: this.sr, i: i });
    });
    const P = this.pt(); if (!P || R.S.length < 2) return;
    const q = R.nearest(P.x, P.z); if (!q || !q.t) return;
    const L = Math.hypot(q.t.x, q.t.z) || 1, tx = q.t.x / L, tz = q.t.z / L, y = P.y + 0.6, len = 7;
    const a = new THREE.Vector3(P.x - tx * len * 0.5, y, P.z - tz * len * 0.5), b = new THREE.Vector3(P.x + tx * len * 0.5, y, P.z + tz * len * 0.5);
    const sx = -tz * len * 0.15, sz = tx * len * 0.15, kx = b.x - tx * len * 0.22, kz = b.z - tz * len * 0.22;
    const lg = new THREE.BufferGeometry().setFromPoints([a, b, new THREE.Vector3(kx + sx, y, kz + sz), b, new THREE.Vector3(kx - sx, y, kz - sz)]);
    const l = new THREE.Line(lg, this.lMat); l.renderOrder = 12; H.add(l);
  }
  // Modus Neigen: , / . voriger/nächster Punkt, ← → Neigung ±1° (Umschalt ±5°). true = verbraucht
  bankKey(e) {
    const R = this.rd(), p = this.pt(); if (!R || !p) return false;
    if (e.code === "Comma" || e.code === "Period") { const n = R.pts.length, d = e.code === "Period" ? 1 : -1; this.sel = R.closed ? (this.sel + d + n) % n : clamp(this.sel + d, 0, n - 1); this.rebuildHandles(); this.panel(); return true; }
    if (e.code === "ArrowLeft" || e.code === "ArrowRight") { const st = (e.shiftKey ? 5 : 1) * (e.code === "ArrowRight" ? 1 : -1); this.push(); this.soft("bank", clamp(Math.round(((p.bank || 0) + st) * 2) / 2, -30, 30) - (p.bank || 0)); this.roadEdit(true); return true; }
    return false;
  }
  // gewählte Straße im Modus Auswählen hervorheben
  selShow() {
    if (!this.selM) { this.selM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xED6A5E, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })); this.selM.renderOrder = 10; this.eng.scene.add(this.selM); }
    const R = this.rd(), on = this.s.tool === "road" && (this.s.rmode === "edit" || this.s.rmode === "bank") && R && R.S.length > 1; this.selM.visible = !!on; if (!on) return; this.selM.material.opacity = this.s.rmode === "bank" ? 0.18 : 0.45;   // Neigen: Straße bleibt gut sichtbar
    const P = [], S = R.S, n = R.segCount(); for (let i = 0; i < n; i++) { const a = S[i], b = S[(i + 1) % S.length]; [a.L, a.R, b.R, a.L, b.R, b.L].forEach((v) => P.push(v.x, v.y + 0.3, v.z)); }
    this.selM.geometry.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); this.selM.geometry = g;
  }
  // ---------- Teil löschen (seit v0.18): Stück zwischen zwei Punkten einer Straße ----------
  cutAt(g) {
    if (!g) return null; let best = null, bd = 1e9;
    this.world.roads.forEach((r, ri) => {
      const P = r.pts, n = P.length; if (n < 2) return;
      for (let i = 0; i < (r.closed ? n : n - 1); i++) {
        const a = P[i], b = P[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, L2q = dx * dx + dz * dz, u = L2q > 1e-9 ? clamp(((g.x - a.x) * dx + (g.z - a.z) * dz) / L2q, 0, 1) : 0;
        const d = Math.hypot(a.x + dx * u - g.x, a.z + dz * u - g.z), lim = Math.max(a.w || 8, b.w || 8) / 2 + 4;
        if (d < lim && d < bd) { bd = d; best = { ri: ri, i: i }; }
      }
    });
    return best;
  }
  cutShow(c) {
    if (!this.cutM) { this.cutM = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xFF3B2A, transparent: true, opacity: 0.75, depthTest: false, side: THREE.DoubleSide })); this.cutM.renderOrder = 14; this.cutM.frustumCulled = false; this.eng.scene.add(this.cutM); }
    if (!c) { this.cutM.visible = false; return; }
    const R = this.world.roads[c.ri], n = R.pts.length, a = R.pts[c.i], b = R.pts[(c.i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, w = Math.max(a.w, b.w) / 2 + 0.5;
    const v = [a.x + nx * w, a.y + 0.4, a.z + nz * w, a.x - nx * w, a.y + 0.4, a.z - nz * w, b.x + nx * w, b.y + 0.4, b.z + nz * w, b.x - nx * w, b.y + 0.4, b.z - nz * w];
    this.cutM.geometry.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); this.cutM.geometry.setIndex([0, 1, 2, 1, 3, 2]); this.cutM.visible = true;
  }
  cutRoad(ri, i) {
    const w = this.world, R = w.roads[ri], P = R.pts, n = P.length;
    if (R.closed) { R.pts = P.slice(i + 1).concat(P.slice(0, i + 1)); R.closed = false; }   // Rundkurs → offene Straße, Lücke am gelöschten Stück
    else {
      const o = R.toJSON(), B = P.slice(i + 1); R.pts = P.slice(0, i + 1);
      if (B.length >= 2) { delete o.uid; o.pit = undefined; o.box = undefined; o.closed = false; o.pts = o.pts.slice(i + 1); const N = w.addRoad(o); if (N.pts[0]) N.pts[0].j = 0; }   // zweite Hälfte als eigene Straße
    }
    if (R.pts.length) { R.pts[0].j = 0; R.pts[R.pts.length - 1].j = 0; }
    if (R.pts.length < 2) { w.removeRoad(R); if (!w.roads.length) w.addRoad(); }
    this.selNone(); this.rebuildHandles(); this.roadEdit(true); this.panel();
  }
  delPoint() {
    const w = this.world, R = this.rd(); if (!R || !R.pts[this.sel]) return; this.push();
    R.pts.splice(this.sel, 1);
    if (R.pts.length < 2) { w.removeRoad(R); if (!w.roads.length) w.addRoad(); this.selNone(); } else { this.sel = Math.min(this.sel, R.pts.length - 1); if (R.pts.length < 3) R.closed = false; }
    this.roadEdit(true);
  }
  // Griff unter der Maus: Fangradius = Größe des Griffs auf dem Bildschirm + 10 px. Gewählter Punkt gewinnt bei Gleichstand.
  pickHandle(cx, cy) {
    const r = this.eng.renderer.domElement.getBoundingClientRect(), cam = this.eng.camera, v = new THREE.Vector3(), th = Math.tan(cam.fov * Math.PI / 360) * 2; let best = null, bd = 1e9;
    (this.hm || []).forEach((h) => {
      v.copy(h.m.position); const dist = v.distanceTo(cam.position); v.project(cam); if (v.z > 1) return;
      const sx = (v.x + 1) / 2 * r.width + r.left, sy = (1 - v.y) / 2 * r.height + r.top, d = Math.hypot(sx - cx, sy - cy);
      const rad = 1.4 * h.m.scale.x / (dist * th) * r.height, lim = Math.max(14, rad + 10), sc = d - (h.r === this.sr && h.i === this.sel ? 4 : 0);
      if (d < lim && sc < bd) { bd = sc; best = h; }
    });
    return best;
  }
  // ---------- Straße platzieren (Gerade / Kurve) ----------
  // Endpunkt unter der Maus. Liegt er auf einer anderen Straße (etwa gleiche Höhe), rastet er auf deren Mitte ein (Einmündung, j)
  // Einrasten (seit v0.19): 1. offenes Ende einer Straße (Verbinden), 2. auf einer Straße (Einmündung/Abzweigung, j), 3. frei
  endAt(g) {
    const w = this.world, E = { x: g.x, z: g.z, y: w.terrain.heightAt(g.x, g.z, true) + 0.15 + this.s.rh }, A = this.pt(), AR = this.rd();
    let best = null, bd = 1e9; const rad = Math.max(4, this.cam.dist * 0.02);
    w.roads.forEach((r, ri) => { if (r.closed || r.pts.length < 2) return; [0, r.pts.length - 1].forEach((i) => {
      if (r === AR && i === this.sel) return; const p = r.pts[i], d = Math.hypot(p.x - g.x, p.z - g.z); if (d < rad && d < bd) { bd = d; best = { x: p.x, z: p.z, y: p.y, j: 1, end: { r: r, ri: ri, i: i } }; }
    }); });
    if (best) return best;
    for (const r of w.roads) {
      if (r.S.length < 2) continue; const q = r.nearest(g.x, g.z); if (!q || q.over > 0.5 || Math.abs(q.d) > q.w / 2 + q.walk + 0.5) continue;
      const sy = q.y; if (Math.abs(sy - E.y) > (this.s.rh === 0 ? 4 : 2.5)) continue;   // deutlich höher/tiefer: Brücke darüber statt Einmündung
      if (r === AR && A) { const qa = r.nearest(A.x, A.z); if (qa) { let dd = Math.abs(qa.dist - q.dist); if (r.closed) dd = Math.min(dd, r.len - dd); if (dd < 25) continue; } }
      return { x: q.cx, z: q.cz, y: q.y, j: 1, road: r };
    }
    return E;
  }
  // Punkte für ein neues Stück von A bis E (Gerade oder Bogen über C), etwa alle 11 m ein Hilfspunkt
  // Weg entlang der Straße (waagrecht) bis zu jedem Punkt
  cum(R) { const s = [0]; for (let i = 1; i < R.pts.length; i++) s.push(s[i - 1] + Math.hypot(R.pts[i].x - R.pts[i - 1].x, R.pts[i].z - R.pts[i - 1].z)); const n = R.pts.length; const tot = s[n - 1] + (R.closed && n > 1 ? Math.hypot(R.pts[0].x - R.pts[n - 1].x, R.pts[0].z - R.pts[n - 1].z) : 0); return { s: s, tot: tot }; }
  // Änderung am gewählten Punkt mit Härte: 100 % = nur dieser Punkt, weniger = Nachbarn weich mit (Kosinus-Abfall bis 120 m)
  soft(key, delta) {
    const R = this.rd(), i = this.sel; if (!R || !R.pts[i] || !delta) return;
    const rad = (1 - this.s.rhard / 100) * 120, c = this.cum(R);
    R.pts.forEach((p, j) => {
      let d = Math.abs(c.s[j] - c.s[i]); if (R.closed) d = Math.min(d, c.tot - d);
      const w = j === i ? 1 : rad <= 0 || d >= rad ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d / rad);
      if (w > 0) { p[key] += delta * w; if (key === "bank") p.bank = clamp(p.bank, -30, 30); }
    });
  }
  // Neues Stück mit weichem Höhenverlauf: erst knickfrei (Hermite, Steigung des vorigen Stücks), dann über einen
  // Bereich vor und hinter dem Anschluss geglättet (Breite nach Härte). Gibt { pts, prev: [[index, y]], ay } zurück.
  placePlan(A, E, C) {
    const R = this.rd(), pts = this.plan(A, E, C), out = { pts: pts, prev: [], ay: A.y };
    if (!R) return out;
    const back = [], i = this.sel, rev = this.isEnd(R, i) && i === 0 && R.pts.length > 1, along = this.isEnd(R, i);
    if (along) for (let k = 1; k < R.pts.length && k < 40; k++) { const j = rev ? k : i - k; if (j < 0 || j >= R.pts.length) break; back.push(j); }
    const rad = 10 + (1 - this.s.rhard / 100) * 60, sig = rad / 2.5;
    const follow = this.s.rh === 0 && !E.j;   // Ende auf Bodenhöhe darf mitgeglättet werden, eine gewählte Höhe bleibt fest
    // Kette: ältere Punkte … A, neue Punkte; Lage s entlang der Kette (A = 0)
    const ch = [], P = R.pts;
    let sAcc = 0, prv = A;
    for (const j of back) { sAcc -= Math.hypot(P[j].x - prv.x, P[j].z - prv.z); prv = P[j]; if (-sAcc > rad * 1.6) break; ch.unshift({ y: P[j].y, s: sAcc, j: j, fix: !!P[j].j || -sAcc >= rad, b: Math.max(0, 1 + sAcc / rad) }); }
    ch.push({ y: A.y, s: 0, a: true, fix: !!A.j || !along, b: 1 });
    sAcc = 0; prv = A; pts.forEach((q, k) => { sAcc += Math.hypot(q.x - prv.x, q.z - prv.z); prv = q; ch.push({ y: q.y, s: sAcc, q: q, fix: k === pts.length - 1 && (!!E.j || !follow), b: 1 }); });
    const endFix = ch[ch.length - 1].fix, sEnd = sAcc;
    if (endFix) ch.forEach((e) => { if (e.q) e.b = clamp((sEnd - e.s) / (rad * 0.8), 0, 1); });   // vor einem festen Ende sanft in den knickfreien Verlauf zurück
    for (let it = 0; it < 2; it++) {
      const ny = ch.map((e) => { if (e.fix) return e.y; let sw = 0, sy = 0; for (const f of ch) { const d = f.s - e.s; if (Math.abs(d) > sig * 2.5) continue; const g = Math.exp(-d * d / (2 * sig * sig)); sw += g; sy += g * f.y; } return sy / sw; });
      ch.forEach((e, k) => { e.y = lerp(e.y, ny[k], e.b); });
    }
    ch.forEach((e) => { if (e.q) e.q.y = e.y; else if (e.a) out.ay = e.y; else out.prev.push([e.j, e.y]); });
    return out;
  }
  plan(A, E, C) {
    const T = this.world.terrain, s = this.s;
    const pos = (f) => C ? { x: (1 - f) * (1 - f) * A.x + 2 * f * (1 - f) * C.x + f * f * E.x, z: (1 - f) * (1 - f) * A.z + 2 * f * (1 - f) * C.z + f * f * E.z } : { x: lerp(A.x, E.x, f), z: lerp(A.z, E.z, f) };
    let L = 0, q = pos(0); for (let k = 1; k <= 24; k++) { const r2 = pos(k / 24); L += Math.hypot(r2.x - q.x, r2.z - q.z); q = r2; }
    const base = (x, z) => T.heightAt(x, z, true);
    const follow = s.rh === 0 && !E.j && Math.abs(A.y - (base(A.x, A.z) + 0.15)) < 0.6;   // auf Bodenhöhe: dem Gelände entlang der Linie folgen (dichtere Punkte)
    const n = Math.max(1, Math.ceil(L / (follow ? 5 : 11)));
    // Steigung am Anschluss = Steigung des vorigen Stücks (wenn am Ende weitergebaut wird), am Ende = mittlere Steigung
    const R = this.rd(), m1 = (E.y - A.y) / Math.max(1, L); let m0 = m1;
    if (R && this.isEnd(R, this.sel) && R.pts.length > 1 && R.pts[this.sel] === A) { const P0 = R.pts[this.sel === 0 ? 1 : this.sel - 1], dd = Math.hypot(A.x - P0.x, A.z - P0.z); if (dd > 0.5) m0 = clamp((A.y - P0.y) / dd, -0.35, 0.35); }
    const out = [];
    for (let k = 1; k <= n; k++) {
      const f = k / n, c = pos(f); let y;
      if (k === n) y = E.y;
      else if (follow) y = base(c.x, c.z) + 0.15;   // Gelände; geglättet wird danach in placePlan
      else { const h00 = 2 * f * f * f - 3 * f * f + 1, h10 = f * f * f - 2 * f * f + f, h01 = -2 * f * f * f + 3 * f * f, h11 = f * f * f - f * f; y = h00 * A.y + h10 * L * m0 + h01 * E.y + h11 * L * m1; }   // knickfrei
      out.push({ x: k === n ? E.x : c.x, z: k === n ? E.z : c.z, y: y, w: (TYPEN[this.curTyp()] || {}).w || A.w || 12, bank: 0, cl: false, cr: false, t: s.rterr, a: 0, j: k === n && E.j ? 1 : 0 });
    }
    return out;
  }
  isEnd(R, i) { return !R.closed && (i === 0 || i === R.pts.length - 1); }
  closing(h) { const R = this.rd(), n = R ? R.pts.length : 0; return !!R && h.r === this.sr && h.i === 0 && !R.closed && n >= 3 && this.sel === n - 1; }
  curTyp() { const R = this.rd(); return R && this.pt() ? R.typ || null : this.s.rtyp; }
  newRoad(p0) { const w = this.world, nr = w.addRoad(); nr.typ = this.s.rtyp; nr.closed = false; nr.tw = this.s.stw; nr.pts.push(Object.assign({ w: TYPEN[nr.typ].w, bank: 0, cl: false, cr: false, t: this.s.rterr, a: 0 }, p0)); return nr; }
  // Platzieren (seit v0.19): Start (frei, am Straßenende = weiterbauen, auf einer Straße = Abzweigung), Stück anhängen, Ende einrasten,
  // gleicher Typ am fremden Ende = beide Straßen werden eine. Kreuzungen auf gleicher Höhe werden in der Höhe angeglichen.
  commitPlace(E, close) {
    const w = this.world, s = this.s, C = s.rmode === "curve" && this.place ? this.place.ctrl : null, A = this.pt(); let R = this.rd();
    this.push(); this.place = null;
    if (!A) {
      if (E.end && E.end.r.typ === s.rtyp) { this.sr = E.end.ri; this.sel = E.end.i; this.roadEdit(true); this.preview(); return; }   // gleicher Typ: weiterbauen
      const nr = this.newRoad({ x: E.x, z: E.z, y: E.y, j: E.j ? 1 : 0 });
      this.sr = w.roads.indexOf(nr); this.sel = 0; this.roadEdit(true); this.preview(); return;
    }
    const pp = this.placePlan(A, E, C), pts = pp.pts;
    pp.prev.forEach((e) => { R.pts[e[0]].y = e[1]; }); A.y = pp.ay;
    if (close) { pts.pop(); A.t = s.rterr; R.pts.splice(this.sel + 1, 0, ...pts); R.closed = true; this.selNone(); }
    else {
      A.t = s.rterr;
      if (this.sel === 0 && R.pts.length > 1) { pts.forEach((q) => { q.t = s.rterr; }); R.pts.unshift(...pts.reverse()); this.sel = 0; }   // am Anfang weiterbauen
      else { R.pts.push(...pts); this.sel = R.pts.length - 1; }
    }
    // am Ende einer anderen Straße gleichen Typs angedockt: zu einer Straße verbinden
    if (E.end && E.end.r !== R && E.end.r.typ && E.end.r.typ === R.typ) {
      const O = E.end.r, op = O.pts.slice(); if (E.end.i !== 0) op.reverse(); op.shift();   // gemeinsamen Punkt nicht doppelt
      (this.sel === 0 ? R.pts[0] : R.pts[R.pts.length - 1]).j = 0;   // Verbindungsstelle ist keine Einmündung
      if (this.sel === 0) R.pts.unshift(...op.reverse()); else R.pts.push(...op);
      w.removeRoad(O); this.sr = w.roads.indexOf(R); this.selNone(); this.matchCross(R); this.roadEdit(true); this.preview(); return;
    }
    if (E.end && E.end.r === R) { R.closed = R.pts.length >= 3; if (R.closed) R.pts.pop(); this.selNone(); }   // eigenes Ende getroffen: Rundkurs
    else if (E.j) this.selNone();   // auf einer Straße geendet: Einmündung, die Straße ist fertig
    this.matchCross(R); this.roadEdit(true); this.preview();
  }
  // Kreuzungen auf etwa gleicher Höhe: Schnittpunkt als Punkt einfügen und die Höhe sanft an die andere Straße angleichen
  matchCross(R) {
    const w = this.world, P = R.pts; if (P.length < 2) return;
    for (const o of w.roads) {
      if (o === R || o.S.length < 2) continue;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], qa = o.nearest(a.x, a.z), qb = o.nearest(b.x, b.z); if (!qa || !qb || Math.sign(qa.d) === Math.sign(qb.d)) continue;
        if (Math.abs(qa.d) > o.maxHalf() * 3 || Math.abs(qb.d) > o.maxHalf() * 3) continue;
        const f = Math.abs(qa.d) / (Math.abs(qa.d) + Math.abs(qb.d)), x = lerp(a.x, b.x, f), z = lerp(a.z, b.z, f), q = o.nearest(x, z); if (!q) continue;
        const y0 = lerp(a.y, b.y, f); if (Math.abs(q.y - y0) > 2.5 || q.br) continue;   // deutlich höher: Brücke, nicht angleichen
        if (a.j || b.j) continue;
        const np = Object.assign({}, a, { x: x, z: z, y: q.y, j: 0, a: 0 }); P.splice(i + 1, 0, np); i++;
        const c = this.cum(R), si = c.s[i];   // Nachbarn bis 14 m weich mitnehmen
        P.forEach((p, k) => { const d = Math.abs(c.s[k] - si); if (k !== i && d < 14 && !p.j) { const wgt = 0.5 + 0.5 * Math.cos(Math.PI * d / 14); p.y = lerp(p.y, q.y, wgt); } });
      }
    }
  }
  // Vorschau: farbiges Band in Straßenbreite, Lote zum Boden, Endmarke, Hinweise in der Statuszeile
  preview() {
    const s = this.s, w = this.world, on = s.tool === "road" && (s.rmode === "straight" || s.rmode === "curve") && this.btn < 0, g = on ? this.groundHit(this.cx || 0, this.cy || 0) : null;
    this.gm.visible = this.gl.visible = this.mk.visible = this.pv.visible = false;
    if (s.tool === "road" && s.rmode === "edit") this.status(t("rsSel"));
    if (s.tool === "road" && s.rmode === "bank") this.status(t("rsBank"));
    if (s.tool === "road" && s.rmode === "cut") { this.status(t("rsCut")); this.cutShow(this.btn < 0 ? this.cutAt(this.groundHit(this.cx || 0, this.cy || 0)) : null); } else this.cutShow(null);
    if (!g) return;
    const E = this.endAt(g), A = this.pt(), C = s.rmode === "curve" && this.place ? this.place.ctrl : null;
    this.mk.position.set(E.x, E.y + 0.6, E.z); this.mk.scale.setScalar(Math.max(0.8, this.cam.dist * 0.008)); this.mk.material.color.set(E.end ? 0x7FC8D4 : E.j ? 0xFFFFFF : 0xED6A5E); this.mk.visible = true;
    const hgt = (v) => (v > 0 ? "+" : "") + v.toFixed(1);
    if (!A) { this.status(t("ty_" + s.rtyp) + " · " + (E.end ? (E.end.r.typ === s.rtyp ? t("rsCont") : t("rsBranch")) : E.j ? t("rsBranch") : t("rsStart"))); return; }
    const pp = this.placePlan(A, E, C), P = [Object.assign({}, A, { y: pp.ay })].concat(pp.pts), G = this.ghost;
    G.pts = P.map((q) => Object.assign({}, q)); G.closed = false; G.typ = this.curTyp(); { const R0 = this.rd(), T = R0 && this.pt() && R0.typ && TYPEN[R0.typ] && TYPEN[R0.typ].track ? R0 : null; G.tw = T ? T.tw : this.s.stw; } G.sample(); G.markBridges();
    const S = G.S, T = w.terrain, pos = [], col = [], lp = [], lc = []; let cross = false, mBr = 0, mDown = 0;
    const cst = S.map((q, i) => {
      const gy = T.heightAt(q.p.x, q.p.z), dy = q.p.y - gy;
      if (!q.br && q.d > 15 && q.d < G.len - 15) for (const r of w.roads) { if (r.S.length < 2) continue; const o = r.query(q.p.x, q.p.z); if (o && Math.abs(o.h - q.p.y) < 3) { cross = true; return GCc.x; } }
      if (q.br) { if (i) mBr += q.p.distanceTo(S[i - 1].p); return GCc.br; }
      if (dy < -0.6) { if (i) mDown += q.p.distanceTo(S[i - 1].p); return GCc.down; }
      return dy > 0.6 ? GCc.up : GCc.on;
    });
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1], ca = cst[i], cb = cst[i + 1];
      [a.L, a.R, b.R, a.L, b.R, b.L].forEach((v, k) => { pos.push(v.x, v.y + 0.25, v.z); const c = k === 0 || k === 1 || k === 3 ? ca : cb; col.push(c.r, c.g, c.b); });
    }
    S.forEach((q, i) => { if (i % 3 && i !== S.length - 1) return; const gy = T.heightAt(q.p.x, q.p.z), c = cst[i]; [q.L, q.R].forEach((v) => { lp.push(v.x, v.y, v.z, v.x, gy, v.z); lc.push(c.r, c.g, c.b, c.r, c.g, c.b); }); });
    const set = (m, p2, c2) => { m.geometry.dispose(); const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(p2, 3)); gg.setAttribute("color", new THREE.Float32BufferAttribute(c2, 3)); m.geometry = gg; m.visible = p2.length > 0; };
    set(this.gm, pos, col); set(this.gl, lp, lc);
    if (C) { this.pv.geometry.dispose(); this.pv.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(A.x, A.y + 0.6, A.z), new THREE.Vector3(C.x, T.heightAt(C.x, C.z) + 0.6, C.z), new THREE.Vector3(E.x, E.y + 0.6, E.z)]); this.pv.visible = true; }
    const eh = E.y - T.heightAt(E.x, E.z);
    let msg = Math.round(G.len) + " m · " + fmt(t("rsEnd"), { h: hgt(eh) }) + " · " + t("rTerr") + " " + t(s.rterr ? "rOn" : "rOff");
    if (s.rmode === "curve" && !C) msg = fmt(t("rStat"), { h: hgt(s.rh), t: t(s.rterr ? "rOn" : "rOff"), l: Math.round(G.len) });
    else if (C) msg = t("rCtrl") + " · " + msg;
    if (mBr > 0) msg += " · " + fmt(t("rBridge"), { n: Math.round(mBr) });
    if (mDown > 0) msg += " · " + Math.round(mDown) + " m " + t("lgDown");
    if (E.end) msg += " · " + (E.end.r.typ && E.end.r.typ === this.curTyp() && E.end.r !== this.rd() ? t("rsMerge") : t("rsEndAt")); else if (E.j) msg += " · " + t("rsJoin");
    if (cross) msg += " · " + t("rsCross");
    this.status(msg);
  }
  // ---------- Maus ----------
  rayAt(cx, cy) {
    const r = this.eng.renderer.domElement.getBoundingClientRect();
    this.mouse.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.eng.camera); return this.ray.ray;
  }
  groundHit(cx, cy) { const ry = this.rayAt(cx, cy); return this.world.terrain.raycast(ry.origin, ry.direction, Math.max(3000, this.cam.dist * 4 + 2000)); }   /* Reichweite wächst mit dem Abstand der Kamera (v0.17.5, vorher fest 3000 m) */
  down(e) {
    this.btn = e.button; this.last = [e.clientX, e.clientY]; this.d0 = [e.clientX, e.clientY]; this.cx = e.clientX; this.cy = e.clientY;
    const ae = document.activeElement; if (ae && ae !== document.body && ae.blur) ae.blur();
    if (e.button !== 0) return;
    const s = this.s, w = this.world;
    if (s.tool === "road") {
      const g = this.groundHit(e.clientX, e.clientY);
      if (s.rmode === "cut") { const c = this.cutAt(g); if (c) { this.push(); this.cutRoad(c.ri, c.i); this.cutShow(null); } return; }   // Teil löschen (seit v0.18)
      if (s.rmode === "bank") {   // Neigen: Straße unter der Maus, dort den nächsten Punkt wählen
        let best = null, bd = 1e9; if (g) w.roads.forEach((r, ri) => { if (r.S.length < 2) return; const q = r.nearest(g.x, g.z); if (q && Math.abs(q.d) < q.w / 2 + q.walk + 1 && Math.abs(q.d) < bd) { bd = Math.abs(q.d); best = ri; } });
        if (best == null) this.selNone(); else { const R = w.roads[best]; let bi = 0, bpd = 1e9; R.pts.forEach((p, i) => { const d = Math.hypot(p.x - g.x, p.z - g.z); if (d < bpd) { bpd = d; bi = i; } }); this.sr = best; this.sel = bi; }
        this.rebuildHandles(); this.panel(); return;
      }
      if (s.rmode === "edit") {   // Auswählen: Straße unter der Maus wählen
        let best = null, bd = 1e9; if (g) w.roads.forEach((r, ri) => { if (r.S.length < 2) return; const q = r.nearest(g.x, g.z); if (q && Math.abs(q.d) < q.w / 2 + q.walk + 1 && Math.abs(q.d) < bd) { bd = Math.abs(q.d); best = ri; } });
        this.sr = best == null ? -1 : best; this.sel = -1; this.rebuildHandles(); this.panel(); return;
      }
      const h = this.pickHandle(e.clientX, e.clientY);
      if (h) {   // Klick auf ein Straßenende: dort anfangen oder dort enden
        const R = w.roads[h.r], P = R.pts[h.i], E = { x: P.x, z: P.z, y: P.y, j: 1, end: { r: R, ri: h.r, i: h.i } };
        if (this.pt() && h.r === this.sr && h.i === this.sel) return;
        if (s.rmode === "curve" && this.pt() && !this.place) { this.place = { ctrl: { x: P.x, z: P.z } }; this.preview(); return; }
        this.commitPlace(E, false); return;
      }
      if (!g) return;
      if (s.rmode === "curve" && this.pt() && !this.place) { this.place = { ctrl: { x: g.x, z: g.z } }; this.preview(); return; }
      this.commitPlace(this.endAt(g), false); return;
    }
    if (s.tool === "airport") { this.apDown(e); return; }
    if (s.tool === "infra" || s.tool === "city") { this.stDown(e); return; }
    if (s.tool === "race") { this.raceDown(e); return; }
    if (s.tool === "obj" || s.tool === "spieler") {   // Objekte (seit v0.19): wählen/ziehen oder neu setzen
      const g = this.groundHit(e.clientX, e.clientY); if (!g) return;
      const sp = s.tool === "spieler", hit0 = w.objs.at(g.x, g.z, Math.max(1, this.cam.dist * 0.012)), hit = hit0 && istHalle(hit0.e.k) === sp ? hit0 : null;
      if (hit) { this.osel = hit; this.push(); this.odrag = { o: hit, moved: false }; this.panel(); return; }
      if (sp) { this.push(); this.osel = w.objs.add(this.halleEntwurf(g)); this.vegNeu(); this.boxCheck(); this.panel(); autosave(w); return; }
      const A = OBJEKTE[s.ok]; if (!A) return; this.push();
      const fa = s.oauto && !A.noAuto ? w.objs.faceRoad(g.x, g.z) : null, en = { k: s.ok, x: g.x, z: g.z, y: A.noAuto && !A.helper ? w.terrain.heightAt(g.x, g.z, true) : w.objs.groundY(g.x, g.z), a: fa != null ? fa : s.oa };
      if (A.kat) { en.a = Math.round(s.oa * 10) / 10; en.y = objHoehe(A, en, w); }
      if (s.ok === "autoplatz") { en.nr = 1 + w.objs.list.reduce((m, o) => (o.e.k === "autoplatz" ? Math.max(m, o.e.nr || 1) : m), 0); en.car = "faro"; }
      if (s.ok === "kamera") Object.assign(en, KAM_DEF);
      if (!A.noAuto) einrasten(w, en); this.osel = w.objs.add(en); this.vegNeu(); this.boxCheck(); this.panel(); autosave(w); return;
    }
    if (s.tool === "house") {
      if (this.hmove) { this.moveDrop(); return; }
      const g = this.groundHit(e.clientX, e.clientY); if (!g) return;
      const hit = w.houseAt(g.x, g.z, 0.5);
      if (hit) { this.hsel = hit; this.push(); this.hdrag = { h: hit, dx: hit.e.x - g.x, dz: hit.e.z - g.z, moved: false }; this.panel(); return; }
      const def = this.houseDefSel(); if (!def) return;
      this.push();
      const en = { k: this.s.hk.indexOf("lokal:") === 0 ? "lokal" : this.s.hk, x: g.x, z: g.z, y: w.terrain.heightAt(g.x, g.z, true), a: this.s.ha };
      if (en.k === "lokal") en.d = JSON.parse(JSON.stringify(def));
      if (!w.houses.some((h) => h.e.home)) en.home = true;
      this.hsel = w.addHouse(en); w.housesChanged(); this.panel(); autosave(w); return;
    }
    if (s.tool === "terrain" || s.tool === "paint" || s.tool === "veg" || s.tool === "bau" || s.tool === "staedte") {
      if (s.tool === "staedte" && !this.sgDown(e)) return;
      this.push(); this.painting = true; this.pbox = null; this.bacc = 1; this.vd = null; this.hit = this.groundHit(e.clientX, e.clientY);
      if (this.hit && s.tool === "terrain") this.flatY = w.terrain.heightAt(this.hit.x, this.hit.z, true);
    }
  }
  move(e) {
    this.cx = e.clientX; this.cy = e.clientY; this.ptrCanvas = e.target === this.eng.renderer.domElement;
    if (this.apDrag && this.btn === 0) { this.apDragMove(e); return; }
    if (this.stDrag && this.btn === 0) { this.stDragMove(e); return; }
    if (this.stOn() && this.stNew && this.stDraw && this.stDraw.length && this.btn < 0) this.stHover(e);
    if (this.s.tool === "airport" && this.apNew && this.apDraw && this.apDraw.length && this.btn < 0) this.apHover(e);
    if (this.btn === 2 || this.btn === 1) {
      const dx = e.clientX - this.last[0], dy = e.clientY - this.last[1]; this.last = [e.clientX, e.clientY]; const c = this.cam;
      if (this.btn === 1 || e.shiftKey) { const k = c.dist * 0.0016, co = Math.cos(c.yaw), si = Math.sin(c.yaw); c.x += (-co * dx - si * dy) * k; c.z += (si * dx - co * dy) * k; }
      else { c.yaw -= dx * 0.005; c.pitch = clamp(c.pitch + dy * 0.004, 0.08, 1.5); }
      return;
    }
    if (this.drag && this.btn === 0) {
      const p = this.world.roads[this.drag.r].pts[this.drag.i]; this.drag.moved = true;
      if (e.shiftKey) { this.sr = this.drag.r; this.sel = this.drag.i; this.soft("y", this.drag.py - (e.clientY - this.drag.y0) * 0.12 * Math.max(0.3, this.cam.dist / 300) - p.y); }
      else { const g = this.groundHit(e.clientX, e.clientY); if (g) { p.x = g.x; p.z = g.z; } }
      this.roadEdit(false); this.panelPoint(); return;
    }
    if (this.gdrag && this.btn === 0) { this.raceMove(e); return; }
    if (this.odrag && this.btn === 0) {
      const g = this.groundHit(e.clientX, e.clientY); if (g) { const o = this.odrag.o, W = this.world, nA = (OBJEKTE[o.e.k] || {}).noAuto; if (!istHalle(o.e.k)) { o.e.x = g.x; o.e.z = g.z; } const hp = (OBJEKTE[o.e.k] || {}).helper; if (!istHalle(o.e.k)) o.e.y = nA && !hp ? W.terrain.heightAt(g.x, g.z, true) : W.objs.groundY(g.x, g.z); if (istHalle(o.e.k)) { if (!this.odrag.moved && Math.hypot(g.x - (this.odrag.gx == null ? (this.odrag.gx = g.x, this.odrag.gz = g.z, g.x) : this.odrag.gx), g.z - this.odrag.gz) < 1.5) return; const E = this.halleEntwurf(g, o.e.k.slice(3), o.e); Object.assign(o.e, { x: E.x, z: E.z, y: E.y, a: E.a }); } if (OBJEKTE[o.e.k] && OBJEKTE[o.e.k].kat) o.e.y = objHoehe(OBJEKTE[o.e.k], o.e, W); if (nA) { if (hp) { W.objs.neu(o); if (o.e.k === "autoplatz") this.kamerasNeu(); } else W.objs.place(o); this.odrag.moved = true; return; } if (this.s.oauto) { const fa = W.objs.faceRoad(g.x, g.z); if (fa != null) o.e.a = fa; } einrasten(W, o.e); W.objs.place(o); this.odrag.moved = true; }
      return;
    }
    if (this.hmove && this.btn < 0) {   // Verschieben (seit v0.18): Haus folgt der Maus
      const g = this.groundHit(e.clientX, e.clientY); if (g) { const H = this.hmove.h; H.e.x = g.x; H.e.z = g.z; H.e.y = this.world.terrain.heightAt(g.x, g.z, true); H.place(); this.hmove.moved = true; }
      return;
    }
    if (this.hdrag && this.btn === 0) {
      const g = this.groundHit(e.clientX, e.clientY); if (g) { const H = this.hdrag.h; H.e.x = g.x + this.hdrag.dx; H.e.z = g.z + this.hdrag.dz; H.e.y = this.world.terrain.heightAt(H.e.x, H.e.z, true); H.place(); this.hdrag.moved = true; }
      return;
    }
    if (this.painting) this.hit = this.groundHit(e.clientX, e.clientY);
    if (this.s.tool === "road" && this.btn < 0) this.preview();
  }
  panelPoint() { const p = this.pt(), i = this.root.querySelector('[data-k="py"]'), v = this.root.querySelector("#pv-py"); if (p && i) { i.value = p.y; v.textContent = p.y.toFixed(1) + " m"; } }
  up(e) {
    if (this.painting && this.s.tool === "veg" && this.s.vmode === "thin" && this.vd && this.vd.x != null) this.world.veg.proc.lichte(this.pbox ? (this.pbox[0] + this.pbox[2]) / 2 : this.vd.x, this.pbox ? (this.pbox[1] + this.pbox[3]) / 2 : this.vd.z, this.pbox ? Math.max(this.pbox[2] - this.pbox[0], this.pbox[3] - this.pbox[1]) / 2 : this.s.vdr, true);   /* Fern-Kacheln nachziehen */
    if (this.stDrag) this.stUp();
    if (this.btn === 2 && this.stOn() && this.stNew && this.d0 && Math.hypot(e.clientX - this.d0[0], e.clientY - this.d0[1]) < 5) this.stClose();
    if (this.apDrag) { if (this.apDrag.moved) { this.world.zonesChanged(); autosave(this.world); this.panel(); } else this.undo.pop(); this.apDrag = null; }
    if (this.btn === 2 && this.s.tool === "airport" && this.apNew && this.d0 && Math.hypot(e.clientX - this.d0[0], e.clientY - this.d0[1]) < 5) this.apClose();
    if (this.gdrag) { if (this.gdrag.moved) this.gateChanged(); else this.undo.pop(); this.gdrag = null; }
    if (this.odrag) { if (this.odrag.moved) { this.vegNeu(); this.boxCheck(); autosave(this.world); } else this.undo.pop(); this.odrag = null; }
    if (this.hdrag) { if (this.hdrag.moved) { this.world.housesChanged(); autosave(this.world); } else this.undo.pop(); this.hdrag = null; this.panel(); }
    if (this.drag) { if (this.drag.moved) this.roadEdit(true); else this.undo.pop(); this.drag = null; this.place = null; }
    // Rechtsklick ohne Ziehen beendet die Straße (wie Esc)
    if (this.btn === 2 && this.s.tool === "road" && this.d0 && Math.hypot(e.clientX - this.d0[0], e.clientY - this.d0[1]) < 5) this.endRoad();
    if (this.painting) { this.painting = false; const w = this.world; if (this.s.tool === "terrain") { const b = this.tbox, T = w.terrain; this.tbox = null; if (b) { const q = b; w.veg.heightsChanged(q[0], q[1], q[2], q[3]); } else w.veg.refresh(false); } else if ((this.s.tool === "paint" || this.s.tool === "bau") && this.pbox) w.veg.proc.resetBox(this.pbox[0], this.pbox[1], this.pbox[2], this.pbox[3]); w.malt = false; autosave(w); if (this.s.tool === "staedte") this.sgUp(); }   /* v0.19: nur die berührten Pflanzen-Kacheln neu, nicht mehr alles */
    this.btn = -1; this.saveUI();
    if (this.s.tool === "road") this.preview();
  }
  endRoad() { if (this.place) { this.place = null; this.preview(); return; } if (this.sr < 0) return; this.selNone(); this.prune(); this.world.roadChanged(); this.rebuildHandles(); this.panel(); this.preview(); }
  wheel(e) { e.preventDefault(); this.cam.dist = clamp(this.cam.dist * Math.exp(e.deltaY * 0.0012), 2, 30000);   /* Euro Flight Simulator: bis 30 km (24-km-Testgelände) */   /* seit v0.17.1 bis 2 m (kleine Maps) */ }
  key(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return false;
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.shiftKey ? this.doRedo() : this.doUndo(); return true; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") { this.doRedo(); return true; }
    const n0 = parseInt(e.key, 10), n = n0 === 0 ? 10 : n0; if (n >= 1 && n <= TOOLS.length && !e.ctrlKey) { this.setTool(TOOLS[n - 1][0]); return true; }
    if (this.s.tool === "airport" && this.apKey(e)) return true;
    if (this.stOn() && this.stKey(e)) return true;
    if (this.s.tool === "road" && this.s.rmode === "bank" && this.bankKey(e)) return true;
    if (this.s.tool === "race" && this.raceKey(e)) return true;   // Straßen neigen (Raycrr v0.1)
    if ((e.code === "KeyQ" || e.code === "KeyE") && !e.ctrlKey && !e.metaKey) return true;   // Kamera drehen (gehalten, siehe update)
    if ((e.code === "Delete" || e.code === "Backspace") && this.s.tool === "road") { const R = this.rd(); if (R && !this.pt()) { this.push(); this.world.removeRoad(R); if (!this.world.roads.length) this.world.addRoad(); this.selNone(); this.roadEdit(true); } return true; }
    if (this.camView && e.code === "Escape") { this.camViewSet(null); return true; }
    if (e.code === "KeyV" && !e.ctrlKey && !e.metaKey && (this.camView || this.s.tool !== "road")) { const o = this.camView ? null : this.osel && this.osel.e.k === "kamera" ? this.osel : this.world.objs.list.find((x) => x.e.k === "kamera"); if (this.camView || o) { this.camViewSet(o); return true; } }
    if (this.s.tool === "obj" || this.s.tool === "spieler") {
      if ((e.code === "Delete" || e.code === "Backspace") && this.osel) { this.push(); this.world.objs.remove(this.osel); this.osel = null; this.boxCheck(); this.panel(); autosave(this.world); return true; }
      if (e.code === "KeyR") { const st = e.shiftKey ? 90 : 15; if (this.osel) { this.push(); this.osel.e.a = ((this.osel.e.a || 0) + st) % 360; if (istHalle(this.osel.e.k)) this.osel.e.y = halleHoehe(this.world, this.osel.e); this.world.objs.place(this.osel); this.vegNeu(); this.boxCheck(); autosave(this.world); } else { this.s.oa = (this.s.oa + st) % 360; } this.panel(); this.saveUI(); return true; }
      if (e.code === "Escape" && this.osel) { this.osel = null; this.panel(); return true; }
    }
    if (this.s.tool === "house") {
      if ((e.code === "Delete" || e.code === "Backspace") && this.hsel) { this.hmove = null; this.push(); this.world.removeHouse(this.hsel); this.hsel = null; this.world.housesChanged(); this.panel(); autosave(this.world); return true; }
      if ((e.code === "PageUp" || e.code === "PageDown") && this.hsel) { this.hhoch((e.code === "PageUp" ? 1 : -1) * (e.shiftKey ? 0.01 : 0.1)); return true; }   /* Bild ↑/↓ = 0,1 m (Umschalt 0,01 m), seit v0.28 */
      if ((e.code === "Comma" || e.code === "Period") && this.hsel) { this.hdreh((e.code === "Period" ? 1 : -1) * (e.shiftKey ? 0.1 : 1)); return true; }   // , / . = 1° (Umschalt 0,1°)
      if (e.code === "KeyR") {
        const st = e.shiftKey ? 90 : 15;
        if (this.hsel) { this.push(); this.hsel.e.a = ((this.hsel.e.a || 0) + st) % 360; this.hsel.place(); this.world.housesChanged(); autosave(this.world); }
        else { this.s.ha = (this.s.ha + st) % 360; this.hgk = ""; }
        this.panel(); this.saveUI(); return true;
      }
      if (e.code === "Escape" && this.hmove) { this.moveCancel(); return true; }
      if (e.code === "KeyM" && this.hsel && !e.ctrlKey) { if (this.hmove) this.moveCancel(); else this.moveStart(); return true; }
      if (e.code === "Escape" && this.hsel) { this.hsel = null; this.panel(); return true; }
    }
    if (this.s.tool === "road" && (e.code === "KeyC" || e.code === "KeyV") && !e.ctrlKey && !e.metaKey) {
      const st = (e.shiftKey ? 5 : 1) * (e.code === "KeyV" ? 1 : -1), p = this.pt();
      { this.s.rh = clamp(this.s.rh + st, -30, 80); const i = this.root.querySelector('[data-k="rh"]'), v = this.root.querySelector("#pv-rh"); if (i) { i.value = this.s.rh; v.textContent = this.s.rh.toFixed(1) + " m"; } this.preview(); this.saveUI(); }
      return true;
    }
    if (e.code === "Escape" && this.place) { this.place = null; this.preview(); return true; }
    if (e.code === "Escape" && this.sr >= 0) { this.endRoad(); return true; }
    return false;
  }
  // ---------- jedes Bild ----------
  update(dt) {
    const s0 = this.s, c = this.cam, inp = this.app.input, sp = (inp.k("ShiftLeft", "ShiftRight") ? 3 : 1) * c.dist * 0.9 * dt;
    const ae = document.activeElement;
    if (!ae || !/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.type === "range" || ae.type === "checkbox") {
      const f = (inp.k("KeyW") ? 1 : 0) - (inp.k("KeyS") ? 1 : 0), s = (inp.k("KeyD") ? 1 : 0) - (inp.k("KeyA") ? 1 : 0);
      if (f || s) { const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw); c.x += (-sx * f + sz * s) * sp; c.z += (-sz * f - sx * s) * sp; }
      const rot = (inp.k("KeyQ") ? 1 : 0) - (inp.k("KeyE") ? 1 : 0);
      if (rot && (s0.tool === "spieler" || (s0.tool === "obj" && OBJEKTE[s0.ok] && OBJEKTE[s0.ok].kat))) { s0.oa = (((s0.oa + rot * (inp.k("ShiftLeft", "ShiftRight") ? 12 : 70) * dt) % 360) + 360) % 360; this.oaUI(); }   /* Objekt-Vorschau drehen (seit v0.25.1) */
      else if (rot) c.yaw += rot * 1.9 * dt;   // Q/E halten: Kamera drehen (seit v0.17)
    }
    const lT = this.world.terrain, lim = lT.size / 2 + 20; c.x = clamp(c.x, lT.ox - lim, lT.ox + lim); c.z = clamp(c.z, lT.oz - lim, lT.oz + lim);
    if (this.camView) {   // Kamera-Vorschau (seit v0.17.1)
      const o = this.camView; if (this.world.objs.list.indexOf(o) < 0) { this.camViewSet(null); return; }
      const P = kameraPose(o.e), k = Object.assign({}, KAM_DEF, o.e), d = kameraFokus(o.e, this.world), cam = this.eng.camera;
      cam.position.copy(P.pos); cam.quaternion.copy(P.quat); if (Math.abs(cam.fov - P.fov) > 1e-3) { cam.fov = P.fov; cam.updateProjectionMatrix(); }
      this.eng.dof = { focus: d, fs: k.fs, mm: k.mm }; this.eng.focus(P.pos.clone().addScaledVector(P.dir, Math.min(d, 60)));
      this.ring.visible = false; this.handles.visible = false;
      const lab = this.root.querySelector("#ef-camlab"); if (lab) lab.textContent = fmt(t("okLive"), { mm: Math.round(k.mm), fs: String(k.fs).replace(".", ","), d: String(+d.toFixed(1)).replace(".", ",") }) + " · V / Esc";
      if (this.frame) { const W = innerWidth, H = innerHeight, fw = Math.min(W, H * 16 / 9), fh = fw * 9 / 16; Object.assign(this.frame.style, { width: fw + "px", height: fh + "px", left: (W - fw) / 2 + "px", top: (H - fh) / 2 + "px" }); }
      return;
    }
    const T = this.world.terrain; c.y = lerp(c.y, T.heightAt(c.x, c.z), 1 - Math.exp(-dt * 4));
    const cam = this.eng.camera, cp = Math.cos(c.pitch);
    cam.position.set(c.x + Math.sin(c.yaw) * cp * c.dist, c.y + Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * cp * c.dist);
    const gy = T.heightAt(cam.position.x, cam.position.z) + (c.dist < 30 ? 0.3 : 2); if (cam.position.y < gy) cam.position.y = gy;
    cam.lookAt(c.x, c.y, c.z);
    { const need = c.dist * 2.6 + 3000, cm = this.eng.camera, fg = this.eng.scene.fog, agl = Math.max(0.3, cam.position.y - T.heightAt(cam.position.x, cam.position.z) - 40), nr = clamp(Math.min(c.dist, agl) * 0.08, 0.3, 4000); if (cm.far < need) cm.far = need; if (Math.abs(cm.near - nr) > nr * 0.02 || cm.far === need) { cm.near = nr; cm.updateProjectionMatrix(); } if (fg) { fg.near = Math.max(fg.near, need * 0.7); fg.far = Math.max(fg.far, need * 0.95); } }   /* v0.23: Nahebene wächst mit dem Abstand – sonst reicht die Tiefengenauigkeit aus 40 km Höhe nicht und das Wasser verdeckt flache Inselteile */   /* weit herauszoomen: Sichtweite und Nebel wachsen mit (v0.17.5) */ if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
    this.eng.focus(new THREE.Vector3(c.x, c.y, c.z));
    if (this.stG.visible) this.stG.traverse((o) => { if (o.userData.vh) o.scale.setScalar(clamp(o.position.distanceTo(cam.position) * 0.011, 0.5, 30)); });
    if (this.apG.visible) this.apG.traverse((o) => { const d = o.position.distanceTo(cam.position); if (o.userData.lab) o.scale.set(d * 0.18, d * 0.09, 1); else if (o.userData.vh) o.scale.setScalar(clamp(d * 0.011, 0.5, 30)); });
    if (this.handles.visible && this.hm) for (const h of this.hm) { const m = h.m, k = clamp(m.position.distanceTo(cam.position) * 0.011, 0.5, 30) * m.userData.k; m.scale.setScalar(k); }
    if (!(s0.tool === "road" && (s0.rmode === "straight" || s0.rmode === "curve"))) this.gm.visible = this.gl.visible = this.mk.visible = this.pv.visible = false;
    if (s0.tool === "house") this.houseGhost();
    this.objVisual();
    this.world.malt = !!this.painting; { const ab = +this.s.ab || 0; this.world.sichtEd = ab ? ab + c.dist : clamp(c.dist * 5 + 2500, 4000, 45000); }   /* Arbeitsbereich (v0.39): Umkreis um die Kamera */
    this.sgZeigen();
    // Pinsel-Kreis
    const s = this.s, rad = s.tool === "terrain" ? s.tr : s.tool === "paint" ? s.pr : s.tool === "bau" ? s.br : s.tool === "staedte" ? s.sr_ : s.tool === "veg" && s.vmode === "thin" ? s.vdr : s.vr, h = this.btn < 0 || this.btn === 0 ? this.groundHit(this.cx || 0, this.cy || 0) : null;
    if (this.ring.visible && h) {
      const a = this.ring.geometry.attributes.position;
      for (let i = 0; i <= 64; i++) { const an = i / 64 * Math.PI * 2, x = h.x + Math.cos(an) * rad, z = h.z + Math.sin(an) * rad; a.setXYZ(i, x, T.heightAt(x, z) + 0.4, z); }
      a.needsUpdate = true; this.ring.geometry.computeBoundingSphere();
    }
    // Pinseln, solange die linke Maustaste gehalten wird
    if (this.painting && this.hit) {
      const w = this.world, hp = this.hit; { const R = rad + 45, b = this.pbox || (this.pbox = [1e9, 1e9, -1e9, -1e9]); b[0] = Math.min(b[0], hp.x - R); b[1] = Math.min(b[1], hp.z - R); b[2] = Math.max(b[2], hp.x + R); b[3] = Math.max(b[3], hp.z + R); }   /* berührtes Rechteck (m) */
      if (s.tool === "terrain") {
        let mode = s.tmode; if (inp.k("ShiftLeft", "ShiftRight")) mode = mode === "raise" ? "lower" : mode === "lower" ? "raise" : mode;
        const roh = mode === "erode" ? T.erode(hp.x, hp.z, s.tr, { str: s.ts, dt: Math.min(dt, 0.05), grob: s.er / 100, abl: s.ea / 100, see: w.env.wOn ? +w.env.wY || 0 : null }) : T.sculpt(mode, hp.x, hp.z, s.tr, s.ts * 10, Math.min(dt, 0.05), this.flatY), box = roh && T.boxToWorld(roh);
        if (box) { w.gelaendeRect(box); const b = this.tbox; this.tbox = b ? [Math.min(b[0], box[0]), Math.min(b[1], box[1]), Math.max(b[2], box[2]), Math.max(b[3], box[3])] : box.slice(); }
      } else if (s.tool === "paint") { const box = T.paintAt(s.layer, hp.x, hp.z, s.pr, Math.min(s.psmin, s.psmax), Math.max(s.psmin, s.psmax)); w.gelaendeRect(T.boxToWorld(box), true); if (s.layer === ASPHALT) w.veg.erase(hp.x, hp.z, s.pr); }   /* v0.67: auf Asphalt wächst nichts, auch gesetzte Pflanzen kommen weg */
      else if (s.tool === "veg") {
        const g = w.veg.groups[s.vg]; if (!g) return;
        if (s.vmode === "thin") { this.duennen(hp, dt); return; }
        if (s.vmode === "erase" || inp.k("ShiftLeft", "ShiftRight")) w.veg.erase(hp.x, hp.z, s.vr, s.vonly ? g.items.map((it) => it.t) : null);
        else w.veg.paint(g, hp.x, hp.z, s.vr, Math.min(dt, 0.05), Math.random);
        this.status(fmt(t("vCount"), { n: w.veg.count() }));
      } else if (s.tool === "staedte") this.sgMalen(hp, s.smode === "erase" || inp.k("ShiftLeft", "ShiftRight"));
      else if (s.tool === "bau") {   /* Gebäude pinseln: Versuche je Sekunde × Fläche (bezogen auf 60 m Radius) */
        if (s.bmode === "erase" || inp.k("ShiftLeft", "ShiftRight")) w.bauten.weg(hp.x, hp.z, s.br, s.bonly ? s.bstil : null);
        else { this.bacc += s.bdens * Math.min(dt, 0.05) * Math.max(1, (s.br * s.br) / 3600) * 3; const n = Math.min(400, Math.floor(this.bacc)); this.bacc -= n; if (n && (!s.bstr || bautenAnStrasse(w.bauten, s, hp.x, hp.z, Math.max(1, Math.ceil(n / 3)), Math.random) < 0)) bautenPinseln(w.bauten, s, hp.x, hp.z, n, Math.random); }
        const c = this.root.querySelector("#ef-bcount"); if (c) c.textContent = fmt(t("bCount"), { n: w.bauten.count() }); this.status(fmt(t("bCount"), { n: w.bauten.count() }));
      }
    }
  }
}
// Häuser: Vorschau des gewählten Hauses unter der Maus (halb durchsichtig), Auswahl-Hilfen
Editor.prototype.houseDefSel = function () {
  const k = this.s.hk; if (HOUSES[k]) return HOUSES[k].d;
  if (k.indexOf("lokal:") === 0) { const l = store.get(KEYS.houses, []); return (Array.isArray(l) && l[+k.slice(6)]) || null; }
  return null;
};
Editor.prototype.setGhost = function (def) {
  if (this.hghost) { this.hghost.dispose(); this.hghost = null; }
  if (!def) { this.hgk = ""; return; }
  const en = { k: "ghost", d: def, x: 0, z: 0, y: 0, a: this.s.ha }; this.hghost = new HouseInst(en, def);
  if (!this.gmat) this.gmat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false });
  this.hghost.root.traverse((o) => { if (o.isMesh) { o.material = this.gmat; o.castShadow = false; } });
  this.eng.scene.add(this.hghost.root);
};
// Haus verschieben (seit v0.18): aufnehmen → folgt der Maus → Klick setzt ab (Gelände wird neu geebnet), Esc stellt es zurück
Editor.prototype.moveStart = function () {
  const H = this.hsel; if (!H) return; this.push();
  this.hmove = { h: H, x: H.e.x, z: H.e.z, y: H.e.y, moved: false }; this.panel();
};
Editor.prototype.moveDrop = function () {
  const M = this.hmove; if (!M) return; this.hmove = null;
  if (M.moved) { this.world.housesChanged(); autosave(this.world); } else this.undo.pop();
  this.panel();
};
Editor.prototype.moveCancel = function () {
  const M = this.hmove; if (!M) return; this.hmove = null;
  M.h.e.x = M.x; M.h.e.z = M.z; M.h.e.y = M.y; M.h.place(); this.undo.pop(); this.panel();
};
Editor.prototype.houseGhost = function () {
  const key = this.s.hk + "|" + this.s.ha;
  if (key !== this.hgk) { this.setGhost(this.houseDefSel()); this.hgk = key; }
  const G = this.hghost; if (!G) return;
  const g = this.btn < 0 ? this.groundHit(this.cx || 0, this.cy || 0) : null, over = g && this.world.houseAt(g.x, g.z, 0.5);
  G.root.visible = !!g && !over && !this.hmove;
  if (g && !over) { G.e.x = g.x; G.e.z = g.z; G.e.y = this.world.terrain.heightAt(g.x, g.z); G.e.a = this.s.ha; G.place(); }
};
// Objekte (seit v0.25.1): Hologramm-Vorschau unter der Maus, Auswahl-Leuchten, Bäume im Grundriss weg
Editor.prototype.objAus = function () {
  if (this.ogh) { this.eng.scene.remove(this.ogh.g); this.ogh.g.traverse((m) => { if (m.isLine && m.geometry) m.geometry.dispose(); }); this.ogh = null; }
  if (this.glowO) { this.world.objs.glow(this.glowO, false); this.glowO = null; }
};
Editor.prototype.oaUI = function () {
  const a = Math.round(this.s.oa) % 360, r = this.root && this.root.querySelector('[data-k="oa"]'), em = this.root && this.root.querySelector("#pv-oa");
  if (r) r.value = a; if (em) em.textContent = a + "°";
};
Editor.prototype.vegNeu = function () {
  const w = this.world, o = this.osel, A = o && OBJEKTE[o.e.k];
  if (A && A.sh) w.veg.eraseWhere(o.e.x, o.e.z, 130, (vx, vz) => imGross(o.e, vx, vz, 1.5)); else if (A && A.kat) w.veg.eraseWhere(o.e.x, o.e.z, A.rad + 40, (vx, vz) => w.objs.belegt(vx, vz, 0.8));
  if (w.veg.proc) w.veg.proc.reset();
};
Editor.prototype.objVisual = function () {
  const s = this.s, w = this.world, sp = s.tool === "spieler", on = (s.tool === "obj" || sp) && !this.camView, want = on ? this.osel : null;
  if (want !== this.glowO) { if (this.glowO) w.objs.glow(this.glowO, false); if (want && OBJEKTE[want.e.k] && (OBJEKTE[want.e.k].kat || OBJEKTE[want.e.k].sh)) w.objs.glow(want, true); this.glowO = want; }
  const A = on ? OBJEKTE[sp ? "sh_" + s.sk : s.ok] : null;
  if (!A || !(A.kat || A.sh)) { if (this.ogh) this.ogh.g.visible = false; return; }
  const key = (sp ? "sh_" + s.sk : s.ok) + "|" + (A._m ? 1 : 0);
  if (!this.ogh || this.ogh.key !== key) { this.objAus2(); this.ogh = { key: key, g: sp ? hologrammHalle(s.sk, HOLO) : hologramm(A) }; this.ogh.g.rotation.order = "YXZ"; this.eng.scene.add(this.ogh.g); if (!A._m) A.laden(); }
  const G = this.ogh.g, g = this.btn < 0 && this.ptrCanvas !== false ? this.groundHit(this.cx || 0, this.cy || 0) : null, over = g && w.objs.at(g.x, g.z, Math.max(1, this.cam.dist * 0.012));
  G.visible = !!g && !over;
  if (G.visible && sp) { const e = this.halleEntwurf(g); G.position.set(e.x, e.y, e.z); G.rotation.y = e.a * Math.PI / 180; G.updateMatrixWorld(true); }
  else if (G.visible) { const e = { x: g.x, z: g.z, a: s.oa }; G.position.set(g.x, objHoehe(A, e, w), g.z); G.rotation.y = s.oa * Math.PI / 180; G.updateMatrixWorld(true); }
};
/* Platz für einen neuen Spieler-Hangar an der Stelle g: am nächsten Rollweg andocken oder frei mit der eingestellten Drehung (v0.43) */
Editor.prototype.halleEntwurf = function (g, k, alt) {
  k = k || this.s.sk; const A = this.s.sauto ? andocken(this.world, g.x, g.z, k) : null, e = { k: "sh_" + k, x: g.x, z: g.z, y: 0, a: alt ? alt.a || 0 : Math.round(this.s.oa * 10) / 10, rid: alt ? alt.rid : undefined };
  if (A) { e.x = A.x; e.z = A.z; e.a = Math.round(A.a * 10) / 10; } e.y = A && A.y != null ? A.y : halleHoehe(this.world, e); return e;
};
Editor.prototype.objAus2 = function () { if (this.ogh) { this.eng.scene.remove(this.ogh.g); this.ogh.g.traverse((m) => { if (m.isLine && m.geometry) m.geometry.dispose(); }); this.ogh = null; } };
function confirmLite(msg) { try { return window.confirm(msg); } catch (e) { return true; } }
Object.assign(Editor.prototype, ImportUI);
Object.assign(Editor.prototype, StaedteUI); Object.assign(Editor.prototype, StadtUI);   /* Infrastruktur / Stadtfläche (v0.17) */
