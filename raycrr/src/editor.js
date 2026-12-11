// ===== editor.js · Map-Editor (aus dem Developer Tool von Poly Racer): Gelände, Malen, Straße, Vegetation, Häuser, Umgebung, Datei =====
// Kamera: rechte Maustaste drehen, mittlere Maustaste (oder Umschalt + rechte) verschieben, Mausrad zoomen, WASD bewegen.
import * as THREE from "three";
import { t, addTexts, L2, tl, clamp, lerp, el, esc, fmt, store, KEYS, PR } from "rc/core.js";
import { LAYERS, rasterFuer, MAP_STD } from "rc/terrain.js";
import { TYPES } from "rc/vegetation.js";
import { Road, TYPEN, KMODES, GW_STD, GD_STD } from "rc/road.js";
import { OBJEKTE, objName, istAuto, einrasten, KAM_DEF, kameraPose, kameraFokus } from "rc/objekte.js";
import { spielAuto, farbName, SPIELAUTOS } from "rc/spielautos.js";
import { GateMarkers, gateAt, normRace, raceOk } from "rc/race.js";   // Rennstrecke (seit Raycrr v0.12)
import { download, loadText, autosave, loadStandard, STD_MAP } from "rc/sceneio.js";
import { STRECKEN } from "rc/strecken.js";
import { HOUSES } from "rc/haeuser.js";
import { HouseInst, MAT } from "rc/houses.js";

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
  tTerrain: L2("Gelände", "Terrain"), tPaint: L2("Boden malen", "Paint ground"), tRoad: L2("Straße", "Road"), tVeg: L2("Vegetation", "Vegetation"), tHouse: L2("Häuser", "Houses"), tEnv: L2("Umgebung", "Environment"), tFile: L2("Datei", "File"),
  mRaise: L2("Anheben", "Raise"), mLower: L2("Absenken", "Lower"), mSmooth: L2("Glätten", "Smooth"), mFlatten: L2("Ebnen", "Flatten"), mNoise: L2("Aufrauen", "Roughen"), mErode: L2("Erosion", "Erosion"),
  hErode: L2("Erosion: Regen läuft an Hängen ab etwa 18° bergab, gräbt Rinnen und lagert das Material unten wieder ab. Flache Stellen bleiben unverändert. Länger halten = tiefere Rinnen, Stärke regelt das Tempo.", "Erosion: rain runs down slopes from about 18°, carves gullies and deposits the material further down. Flat ground stays as it is. Hold longer for deeper gullies, strength sets the speed."),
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
  rTyp: L2("Straßentyp", "Road type"), ty_zwei: L2("2-spurig", "Two-lane"), "ty_zwei-gw": L2("2-spurig + Gehweg", "Two-lane + sidewalk"), ty_ein: L2("Einbahnstraße", "One-way"), "ty_ein-gw": L2("Einbahnstraße + Gehweg", "One-way + sidewalk"), ty_rad: L2("Radweg", "Bike path"), ty_strecke: L2("Strecke", "Race track"), ty_schotter: L2("Schotterpiste", "Dirt road"), ty_kies: L2("Kiespiste", "Gravel road"),
  gvTitle: L2("Piste", "Unpaved road"), gvW: L2("Breite", "Width"), gvD: L2("Tiefe", "Depth"), gvSel: L2("gilt für die gewählte Piste", "applies to the selected road"), gvNew: L2("gilt für neue Pisten", "applies to new roads"),
  gvHint: L2("Tiefe = wie stark Spurrillen, Buckel und Schlaglöcher ausgeprägt sind (0 = glatt). Zu Kreuzungen und Brücken hin wird die Piste auf den letzten 14 m gleichmäßig glatt.", "Depth = how pronounced ruts, bumps and potholes are (0 = smooth). Towards junctions and bridges the road gets evenly smooth over the last 14 m."),
  stTitle: L2("Strecke", "Race track"), stSel: L2("gilt für die gewählte Strecke", "applies to the selected track"), stNew: L2("gilt für neue Strecken", "applies to new tracks"),
  stW: L2("Streckenbreite", "Track width"), stK: L2("Curbs", "Kerbs"), stKw: L2("Curb-Breite", "Kerb width"),
  km_aus: L2("Aus", "Off"), km_innen: L2("Kurven innen", "Inside of curves"), km_kurven: L2("Kurven beidseitig", "Curves, both sides"), km_immer: L2("Überall", "Everywhere"),
  stHint: L2("Curbs in Kurven kommen automatisch, wo die Kurve enger als ca. 160 m Radius ist.", "Kerbs in curves appear automatically where the curve is tighter than about 160 m radius."), ty_alt: L2("Alte Straße (frei eingestellt)", "Old road (custom)"),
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
  flyHud: L2("Navigation: WASD bewegen · Maus umschauen · Q/E runter/hoch · Umschalt schneller · Rad Tempo · Linke Maus bestätigt · Esc / N abbrechen", "Navigation: WASD move · mouse look · Q/E down/up · Shift faster · wheel speed · left mouse confirms · Esc / N cancel"),
  fovLab: L2("Sichtfeld", "FOV"), fovTip: L2("P = größeres Sichtfeld · L = kleineres Sichtfeld", "P = higher FOV · L = lower FOV"),
  edCam: L2("Kamera: N = frei navigieren · rechte Maus oder Q/E halten drehen · mittlere Maus oder Umschalt+rechte verschieben · Rad zoomen · WASD bewegen · 1–6 Werkzeuge · Strg+Z/Y", "Camera: N = free navigation · right mouse or hold Q/E rotate · middle mouse or Shift+right pan · wheel zoom · WASD move · 1–6 tools · Ctrl+Z/Y"),
  pPoint: L2("Punkt {i} von {n}", "Point {i} of {n}"), pNone: L2("Kein Punkt gewählt", "No point selected"), height: L2("Höhe", "Height"), width: L2("Breite", "Width"), bank: L2("Neigung (+ links höher)", "Banking (+ left higher)"),
  curbL: L2("Kerbs links", "Curbs left"), curbR: L2("Kerbs rechts", "Curbs right"),
  walkL: L2("Gehweg links", "Sidewalk left"), walkR: L2("Gehweg rechts", "Sidewalk right"), walkSt: L2("Gehweg-Stil", "Sidewalk style"),
  walkEU: L2("Europäisch (Backstein)", "European (brick)"), walkAM: L2("Amerikanisch (Betonplatten)", "American (concrete slabs)"),
  walkAll: L2("Gehweg-Einstellung auf alle Punkte übertragen", "Apply sidewalk settings to all points"), snap: L2("Auf Gelände setzen", "Snap to terrain"), del: L2("Punkt löschen", "Delete point"),
  closed: L2("Rundkurs (geschlossen)", "Circuit (closed)"), fall: L2("Böschung", "Embankment"), snapAll: L2("Alle Punkte auf Gelände", "All points to terrain"), smoothH: L2("Höhenverlauf glätten", "Smooth height profile"),
  roadDel: L2("Straße löschen", "Delete road"), roadLen: L2("Länge {l} m · {n} Punkte", "Length {l} m · {n} points"),
  vPaint: L2("Pinseln", "Paint"), vErase: L2("Radieren", "Erase"), vOnly: L2("Radierer nur für diese Gruppe", "Eraser only for this group"), vGroups: L2("Pinsel-Gruppen", "Brush groups"),
  vNew: L2("Neue Gruppe", "New group"), vDelG: L2("Gruppe löschen", "Delete group"), vAdd: L2("+ Typ hinzufügen", "+ Add type"), vDens: L2("Dichte (je 100 m²)", "Density (per 100 m²)"),
  slMin: L2("Hangneigung von", "Slope from"), slMax: L2("Hangneigung bis", "Slope to"), vSlopeMin: L2("Min. Hangneigung", "Min. slope"),
  hSlope: L2("Mit „Hangneigung von/bis“ malst du nur Gelände in diesem Neigungsbereich, z. B. 25–90° für alle Hänge.", "With “slope from/to” you only paint terrain within that slope range, e.g. 25–90° for all slopes."),
  vSmin: L2("Größe min", "Size min"), vSmax: L2("Größe max", "Size max"), vSlope: L2("Max. Hangneigung", "Max. slope"), vRoad: L2("Abstand zur Straße", "Distance to road"), vCount: L2("{n} Pflanzen in der Szene", "{n} plants in the scene"),
  vName: L2("Name", "Name"), vProb: L2("Wahrscheinlichkeit", "Probability"),
  envTime: L2("Uhrzeit", "Time of day"), envFog: L2("Dunst/Nebel", "Haze/fog"), envView: L2("Sichtweite", "View distance"), envWind: L2("Wind", "Wind"), envWindDir: L2("Windrichtung", "Wind direction"),
  envNote: L2("Wetter, Wolken mit Wolkenschatten und Lichtquellen folgen in den nächsten Updates.", "Weather, clouds with cloud shadows and light sources follow in the next updates."),
  fName: L2("Streckenname", "Track name"), fExport: L2("Exportieren (.txt)", "Export (.txt)"), fImport: L2("Importieren (.txt)", "Import (.txt)"), fNew: L2("Neue leere Fläche", "New blank area"), fStd: L2("Standardkarte (Hub) laden", "Load standard map (hub)"),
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
  fGame: L2("Aus dem Spiel laden", "Load from the game"), fGameH: L2("Lädt die Strecke oder Szene so, wie sie im Spiel ist. Danach bearbeiten und mit „Exportieren“ als .txt speichern.", "Loads the track or scene as it is in the game. Edit it, then save it as .txt with “Export”."),
  fScMenu: L2("Szene: Hauptmenü", "Scene: main menu"), fScPick: L2("Szene: Auto-Wahl", "Scene: car selection"),
  tObj: L2("Objekte", "Objects"), oAssets: L2("Assets", "Assets"), oRot: L2("Drehung (R)", "Rotation (R)"), oAuto: L2("Zur Straße ausrichten", "Face the road"),
  oCount: L2("{n} Objekte auf der Map", "{n} objects on the map"), oSel: L2("Gewähltes Objekt", "Selected object"), oDel: L2("Objekt löschen", "Delete object"),
  oHelp: L2("Klick ins Freie setzt das gewählte Asset (auf Straße und Gehweg in deren Höhe). Klick auf ein Objekt wählt es, Ziehen verschiebt es. R dreht um 15° (Umschalt: 90°), Entf löscht, Esc hebt die Auswahl auf. Laternen drehen ihren Ausleger automatisch zur nächsten Straße.", "Click on free ground places the selected asset (on roads and sidewalks at their height). Click an object to select it, drag to move it. R rotates by 15° (Shift: 90°), Del deletes, Esc deselects. Lamps turn their arm towards the nearest road automatically."),
  hsList: L2("Platzierte Häuser", "Placed houses"), hsMove: L2("Verschieben (M)", "Move (M)"), hsMoving: L2("Haus hängt an der Maus: Klick setzt es ab, Esc bricht ab.", "House follows the mouse: click to drop it, Esc cancels."),
  hsGo: L2("Kamera hin", "Go to"), hsHomeTag: L2("Zuhause", "Home"),
  hsSel: L2("Gewähltes Haus", "Selected house"), hsRot: L2("Drehung", "Rotation"), hsY: L2("Höhe", "Height"), hsNum: L2("Genau (Enter)", "Exact (Enter)"), hsHome: L2("Zuhause (Spielstart)", "Home (game start)"), hsDel: L2("Haus löschen", "Delete house"), hsNone: L2("Kein Haus gewählt", "No house selected"),
  hsHelp: L2("Klick ins Freie setzt das gewählte Haus (Gelände wird darunter geebnet, Pflanzen verschwinden). Klick auf ein Haus (oder in der Liste) wählt es, Ziehen oder M verschiebt es. R dreht um 15° (Umschalt: 90°), , und . um 1° (Umschalt: 0,1°), Bild ↑/↓ hebt/senkt um 0,1 m (Umschalt: 0,01 m). Drehung und Höhe lassen sich auch als Zahl eintippen (Enter übernimmt). Entf löscht. Esc hebt die Auswahl auf.", "Click on free ground places the selected house (terrain is levelled, plants are removed). Click a house (or pick it in the list) to select it, drag or press M to move it. R rotates by 15° (Shift: 90°), , and . by 1° (Shift: 0.1°), Page Up/Down raises/lowers by 0.1 m (Shift: 0.01 m). Rotation and height can also be typed as numbers (Enter applies). Del deletes. Esc deselects."),
  hsCount: L2("{n} Häuser in der Map", "{n} houses in the map"),
  fSure: L2("Aktuelle Szene verwerfen? (Rückgängig geht)", "Discard the current scene? (Undo works)"), fDone: L2("Exportiert: {f}", "Exported: {f}"), fBad: L2("Datei konnte nicht gelesen werden.", "The file could not be read."), fLoaded: L2("Geladen: {n}", "Loaded: {n}")
});

// Vorschau-Farben (Palette): Stein = auf dem Gelände, Stahlblau = aufgeschüttet/schwebt, Koralle = im Boden, Petrol = Brücke, Gelb = kreuzt zu niedrig
const GC = { on: "#C6C5B9", up: "#4A6D7C", down: "#ED6A5E", br: "#62929E", x: "#F2C14E" };
const GCc = {}; Object.keys(GC).forEach((k) => { GCc[k] = new THREE.Color(GC[k]); });
const TOOLS = [["terrain", "tTerrain"], ["paint", "tPaint"], ["road", "tRoad"], ["veg", "tVeg"], ["house", "tHouse"], ["obj", "tObj"], ["env", "tEnv"], ["race", "tRace"], ["file", "tFile"]];

// Kamera (seit v0.17.1): Blendenreihe und Schärfebereich (Zerstreuungskreis 0,03 mm, Vollformat)
const FSTOPS = [1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
function schaerfe(mm, N, s) { const f = mm / 1000, H = f * f / (N * 0.00003) + f, a = s * (H - f) / (H + s - 2 * f), b = s >= H ? Infinity : s * (H - f) / (H - s); return [a, b]; }
export class Editor {
  constructor(app) {
    this.app = app; this.world = app.world; this.eng = app.engine;
    const u = store.get(KEYS.ui, {});
    this.s = Object.assign({ tool: "terrain", tmode: "raise", tr: 22, ts: 0.5, layer: 0, pr: 12, psmin: 0, psmax: 90, vg: 0, vmode: "paint", vr: 18, vonly: false, rmode: "straight", rtyp: "zwei-gw", ok: "laterne", oa: 0, oauto: true, rterr: 1, rh: 0, rhard: 60, stw: 12, skm: "innen", skw: 1.3, sgw: GW_STD, sgd: GD_STD, hk: "starter", ha: 0, gk: "start", fov: 55 }, u.ed || {});
    this.fly = null;   /* freie Navigation (N), seit v0.22.3 */
    this.gsel = null; this.gdrag = null;   // Rennen: gewähltes Tor ("start" | "finish" | Index)
    this.hsel = null; this.hghost = null; this.hgk = "";
    this.cam = Object.assign({ x: 0, y: 0, z: 0, dist: 420, yaw: 0.6, pitch: 0.85 }, u.cam || {});
    this.sel = -1; this.sr = -1; this.undo = []; this.redo = []; this.mouse = new THREE.Vector2(); this.hit = null; this.btn = -1; this.drag = null;
    this.ray = new THREE.Raycaster();
    // Pinsel-Kreis
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(65 * 3), 3));
    this.ring = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xFFE08A, depthTest: false, transparent: true })); this.ring.renderOrder = 10; this.eng.scene.add(this.ring);
    this.handles = new THREE.Group(); this.eng.scene.add(this.handles);
    this.world.veg.limit = false;   // im Map-Editor alles Gras zeigen (Gras-Sichtweite gilt nur im Spiel)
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
  /* Sichtfeld des Editors (seit v0.22.3) */
  fovSet(v) {
    this.s.fov = clamp(v, 20, 110); const i = this.root.querySelector("#rc-fov"), l = this.root.querySelector("#rc-fovv");
    if (i) i.value = this.s.fov; if (l) l.textContent = Math.round(this.s.fov) + "°"; if (!this.fovT) this.fovT = setTimeout(() => { this.fovT = 0; this.saveUI(); }, 400);
  }
  /* Freie Navigation: N startet, WASD + Maus, linke Maus bestätigt (seit v0.22.3) */
  flyStart() {
    if (this.fly || this.camView) return;
    const cam = this.eng.camera, c = this.cam, d = new THREE.Vector3(); cam.getWorldDirection(d);
    this.fly = { p: cam.position.clone(), yaw: c.yaw, pitch: Math.asin(clamp(-d.y, -1, 1)), v: clamp(c.dist * 0.5, 8, 300), keep: { x: c.x, y: c.y, z: c.z, dist: c.dist, yaw: c.yaw, pitch: c.pitch } };
    this.ring.visible = false; this.gm.visible = this.gl.visible = this.mk.visible = this.pv.visible = false;
    const h = el("div", "rc-camlab", t("flyHud")); h.id = "rc-flyhud"; h.style.left = "190px"; h.style.transform = "none"; this.root.appendChild(h); this.root.classList.add("rc-camviewing");
    try { const r = this.eng.renderer.domElement; if (r.requestPointerLock) { const q = r.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } } catch (e) { /* ohne Maus-Sperre weiter */ }
  }
  flyEnd(ok) {
    const F = this.fly; if (!F) return; this.fly = null;
    const h = this.root.querySelector("#rc-flyhud"); if (h) h.remove(); this.root.classList.remove("rc-camviewing");
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* egal */ }
    const c = this.cam, T = this.world.terrain;
    if (!ok) { Object.assign(c, F.keep); return; }
    /* Kamera bleibt, wo sie ist: Drehpunkt = Blickpunkt auf dem Gelände (sonst 60 m voraus) */
    const cp = Math.cos(F.pitch), f = new THREE.Vector3(-Math.sin(F.yaw) * cp, -Math.sin(F.pitch), -Math.cos(F.yaw) * cp);
    let q = null; try { q = T.raycast(F.p, f); } catch (e) { q = null; }
    const g = q ? new THREE.Vector3(q.x, q.y, q.z) : (() => { const a = F.p.clone().addScaledVector(f, 60); a.y = T.heightAt(a.x, a.z); return a; })();
    const o = F.p.clone().sub(g), dist = clamp(o.length(), 2, 1600);
    c.x = g.x; c.y = g.y; c.z = g.z; c.dist = dist; c.yaw = Math.atan2(o.x, o.z); c.pitch = clamp(Math.asin(clamp(o.y / dist, -1, 1)), -1.4, 1.5);
    this.saveUI();
  }
  flyUpdate(dt) {
    const F = this.fly, inp = this.app.input, cam = this.eng.camera, cp = Math.cos(F.pitch), sp = (inp.k("ShiftLeft", "ShiftRight") ? 4 : 1) * F.v * dt;
    const f = new THREE.Vector3(-Math.sin(F.yaw) * cp, -Math.sin(F.pitch), -Math.cos(F.yaw) * cp), r = new THREE.Vector3(Math.cos(F.yaw), 0, -Math.sin(F.yaw));
    const fw = (inp.k("KeyW") ? 1 : 0) - (inp.k("KeyS") ? 1 : 0), sd = (inp.k("KeyD") ? 1 : 0) - (inp.k("KeyA") ? 1 : 0), up = (inp.k("KeyE") ? 1 : 0) - (inp.k("KeyQ") ? 1 : 0);
    F.p.addScaledVector(f, fw * sp).addScaledVector(r, sd * sp); F.p.y += up * sp;
    const T = this.world.terrain, lim = T.size / 2 + 20; F.p.x = clamp(F.p.x, -lim, lim); F.p.z = clamp(F.p.z, -lim, lim); F.p.y = Math.max(F.p.y, T.heightAt(F.p.x, F.p.z) + 0.5);
    cam.position.copy(F.p); cam.lookAt(F.p.x + f.x, F.p.y + f.y, F.p.z + f.z);
    if (cam.fov !== this.s.fov) { cam.fov = this.s.fov; cam.updateProjectionMatrix(); }
    this.eng.focus(F.p.clone().addScaledVector(f, 40));
    this.ring.visible = false; this.handles.visible = false;
  }
  dispose() {
    this.flyEnd(false);
    const c = this.eng.renderer.domElement;
    c.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("wheel", this.onWheel); c.removeEventListener("contextmenu", this.onCtx);
    this.setGhost(null);
    this.eng.dof = null; this.world.objs.zeigeHelfer(false, true);   // Szenen-Helfer nur im Editor (seit v0.17.1)
    this.world.veg.limit = true; if (this.selM) { this.eng.scene.remove(this.selM); this.selM.geometry.dispose(); }
    if (this.cutM) { this.eng.scene.remove(this.cutM); this.cutM.geometry.dispose(); }
    this.eng.scene.remove(this.ring); this.eng.scene.remove(this.handles); this.eng.scene.remove(this.pv); this.eng.scene.remove(this.gm); this.eng.scene.remove(this.gl); this.eng.scene.remove(this.mk); this.gates.dispose(); this.root.remove(); this.saveUI();
  }
  saveUI() { const u = store.get(KEYS.ui, {}); u.ed = this.s; u.cam = this.cam; store.set(KEYS.ui, u); }
  // ---------- Oberfläche ----------
  buildUI() {
    const r = this.root = el("div", "rc-ed");
    r.innerHTML = '<div class="rc-top"><b>' + t("eTitle") + '</b><span class="rc-name" id="rc-ename"></span><span class="rc-sp"></span>' +
      '<button data-e="undo" title="Strg+Z">↶</button><button data-e="redo" title="Strg+Y">↷</button><button data-e="play" class="rc-pri">▶ ' + t("ePlay") + '</button><button data-e="drive">' + t("eDrive") + '</button><button data-e="cars">' + t("eCars") + '</button><button data-e="house">' + t("eHouseEd") + '</button><button data-e="menu">' + t("eMenu") + "</button></div>" +
      '<div class="rc-tools">' + TOOLS.map((x, i) => '<button data-tool="' + x[0] + '"><i>' + (i + 1) + "</i>" + t(x[1]) + "</button>").join("") + "</div>" +
      '<div class="rc-panel" id="rc-panel"></div><div class="rc-fov" title="' + t("fovTip") + '"><span>' + t("fovLab") + '</span><input type="range" id="rc-fov" min="20" max="110" step="1"><b id="rc-fovv"></b></div><div class="rc-status"><span id="rc-st"></span><span>' + t("edCam") + "</span></div>" +
      '<input type="file" id="rc-file" accept=".txt,.json,text/plain" hidden>';
    this.app.ui.appendChild(r);
    const fi = r.querySelector("#rc-fov"); fi.value = this.s.fov; r.querySelector("#rc-fovv").textContent = Math.round(this.s.fov) + "°";
    fi.addEventListener("input", () => this.fovSet(+fi.value)); fi.addEventListener("change", () => fi.blur());
    r.addEventListener("click", (e) => this.click(e)); r.addEventListener("input", (e) => this.input(e)); r.addEventListener("change", (e) => this.change(e)); r.addEventListener("keydown", (e) => { const k = e.target.getAttribute && e.target.getAttribute("data-n"); if (!k) return; e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); if (!this.hset(k, e.target.value)) e.target.classList.add("rc-bad"); } else if (e.key === "Escape") { e.target.blur(); this.panel(); } else e.target.classList.remove("rc-bad"); });
    this.panel();
  }
  panel() { if (this.selM) this.selShow();
    const s = this.s, w = this.world, P = this.root.querySelector("#rc-panel");
    this.root.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-tool") === s.tool)));
    this.root.querySelector("#rc-ename").textContent = w.name;
    const sl = (k, lab, min, max, step, v, unit) => '<label class="rc-row"><span>' + lab + ' <em id="pv-' + k + '">' + fmtv(v, step) + (unit || "") + '</em></span><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '" data-u="' + (unit || "") + '"></label>';
    const seg = (k, opts, cur) => '<div class="rc-seg">' + opts.map((o) => '<button data-seg="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + "</button>").join("") + "</div>";
    const chk = (k, lab, v) => '<label class="rc-chk"><input type="checkbox" data-k="' + k + '"' + (v ? " checked" : "") + "> " + lab + "</label>";
    let h = "";
    if (s.tool === "terrain") h = "<h3>" + t("tTerrain") + "</h3>" + seg("tmode", [["raise", t("mRaise")], ["lower", t("mLower")], ["smooth", t("mSmooth")], ["flatten", t("mFlatten")], ["noise", t("mNoise")], ["erode", t("mErode")]], s.tmode) +
      sl("tr", t("radius"), 3, 120, 1, s.tr, " m") + sl("ts", t("strength"), 0.05, 1, 0.05, s.ts) + (s.tmode === "erode" ? "<p>" + t("hErode") + "</p>" : "") + "<p>" + t("hTerrain") + "</p>";
    else if (s.tool === "paint") h = "<h3>" + t("tPaint") + '</h3><div class="rc-layers">' + LAYERS.map((L, i) => '<button data-seg="layer" data-v="' + i + '" aria-pressed="' + (s.layer === i) + '"><i style="background:' + L.c + '"></i>' + tl(L.n) + "</button>").join("") + "</div>" +
      sl("pr", t("radius"), 2, 80, 1, s.pr, " m") + sl("psmin", t("slMin"), 0, 90, 1, s.psmin, "°") + sl("psmax", t("slMax"), 0, 90, 1, s.psmax, "°") + "<p>" + t("hPaint") + " " + t("hSlope") + "</p>";
    else if (s.tool === "road") {
      // Straßenwerkzeug (seit v0.19): fertige Straßentypen, keine Ankerpunkte mehr
      const R = this.rd(), RS = w.roads.filter((r) => r.pts.length > 1);
      let bl = 0, tl2 = 0; RS.forEach((r) => { tl2 += r.len; for (let i = 0; i < r.segCount(); i++) { const a = r.S[i], b = r.S[(i + 1) % r.S.length]; if (a.br && b.br) bl += a.p.distanceTo(b.p); } });
      const lg = (c, k) => '<span class="rc-lg"><i style="background:' + c + '"></i>' + t(k) + "</span>";
      h = "<h3>" + t("tRoad") + '</h3><p class="rc-dim">' + fmt(t("rRoads"), { n: RS.length, l: Math.round(tl2) }) + (bl > 0 ? " · " + fmt(t("rBridge"), { n: Math.round(bl) }) : "") + "</p>" +
        '<div class="rc-row"><span>' + t("rTyp") + '</span></div><div class="rc-groups rc-rtyp">' + Object.keys(TYPEN).map((k) => '<button data-seg="rtyp" data-v="' + k + '" aria-pressed="' + (s.rtyp === k) + '">' + t("ty_" + k) + "</button>").join("") + "</div>" +
        seg("rmode", [["edit", t("rEdit")], ["straight", t("rStraight")], ["curve", t("rCurve")], ["bank", t("rBank")], ["cut", t("rCut")]], s.rmode) +
        sl("rh", t("rH"), -30, 80, 0.5, s.rh, " m") +
        '<div class="rc-row"><span>' + t("rTerr") + "</span></div>" + seg("rterr", [[1, t("rOn")], [0, t("rOff")]], s.rterr) +
        '<div class="rc-legend">' + lg(GC.on, "lgOn") + lg(GC.up, "lgUp") + lg(GC.down, "lgDown") + lg(GC.br, "lgBr") + lg(GC.x, "lgX") + "</div>";
      if (s.rtyp === "strecke" || (R && R.typ === "strecke")) {   // Rennstrecke (seit Raycrr v0.13): Breite und Curbs
        const T = R && R.typ === "strecke" ? R : null, tw = T ? T.tw : s.stw, km = T ? T.kmode : s.skm, kw = T ? T.kw : s.skw;
        h += '<div class="rc-box"><b>' + t("stTitle") + '</b> <span class="rc-dim">' + t(T ? "stSel" : "stNew") + "</span>" + sl("stw", t("stW"), 4, 40, 0.5, tw, " m") +
          '<div class="rc-row"><span>' + t("stK") + '</span></div><div class="rc-groups">' + KMODES.map((k) => '<button data-seg="skm" data-v="' + k + '" aria-pressed="' + (km === k) + '">' + t("km_" + k) + "</button>").join("") + "</div>" +
          (km !== "aus" ? sl("skw", t("stKw"), 0.4, 3, 0.1, kw, " m") : "") + '<p class="rc-dim">' + t("stHint") + "</p></div>";
      }
      { const gvT = (ty) => !!(ty && TYPEN[ty] && TYPEN[ty].gravel), RG = R && gvT(R.typ) ? R : null;   // Piste (seit v0.22): Breite und Tiefe
        if (gvT(s.rtyp) || RG) h += '<div class="rc-box"><b>' + t("gvTitle") + '</b> <span class="rc-dim">' + t(RG ? "gvSel" : "gvNew") + "</span>" + sl("sgw", t("gvW"), 3, 12, 0.5, RG ? RG.tw : s.sgw, " m") + sl("sgd", t("gvD"), 0, 40, 1, RG ? RG.gd : s.sgd, " cm") + '<p class="rc-dim">' + t("gvHint") + "</p></div>"; }
      if (s.rmode === "cut") h += '<div class="rc-box"><b>' + t("rCut") + '</b><p class="rc-dim">' + t("rsCut") + " " + t("rCutHelp") + "</p></div>";
      if (s.rmode === "bank") {   // Straßen neigen (Raycrr v0.1)
        const P = this.pt();
        h += '<div class="rc-box"><b>' + t("rbTitle") + "</b>" + (R && P ? ' <span class="rc-dim">' + fmt(t("pPoint"), { i: this.sel + 1, n: R.pts.length }) + "</span>" +
          sl("pb", t("bank"), -30, 30, 0.5, P.bank || 0, "°") + sl("rhard", t("rHard"), 0, 100, 5, s.rhard, " %") +
          '<div class="rc-btns"><button data-e="bflat">' + t("rbFlat") + "</button></div>" : '<p class="rc-dim">' + t("rbNone") + "</p>") + '<p class="rc-dim">' + t("rbHelp") + "</p></div>";
      } else if (R && R.pts.length > 1 && !this.pt()) {
        h += '<div class="rc-box"><b>' + t("rSelRoad") + '</b> <span class="rc-dim">' + t("ty_" + (R.typ || "alt")) + " · " + Math.round(R.len) + " m</span>" +
          '<div class="rc-btns">' + (R.typ !== s.rtyp ? '<button data-e="rtypset">' + t("rSetTyp") + "</button>" : "") + (R.typ && TYPEN[R.typ].one ? '<button data-e="rflip">' + t("rFlip") + "</button>" : "") + '<button data-e="rdel">' + t("rDelRoad") + "</button></div></div>";
      }
      h += "<p>" + t("hRoad") + "</p>";
    } else if (s.tool === "obj") {
      const O = this.osel;
      h = "<h3>" + t("tObj") + '</h3><p class="rc-dim">' + fmt(t("oCount"), { n: w.objs.list.length }) + "</p><h4>" + t("oAssets") + '</h4><div class="rc-groups">' +
        Object.keys(OBJEKTE).filter((k) => !istAuto(k) && !OBJEKTE[k].helper).map((k) => '<button data-seg="ok" data-v="' + k + '" aria-pressed="' + (s.ok === k) + '">' + esc(objName(k)) + "</button>").join("") + "</div>" +
        "<h4>" + t("oAutos") + '</h4><div class="rc-groups">' + Object.keys(OBJEKTE).filter(istAuto).map((k) => { const A = spielAuto(OBJEKTE[k].auto); return '<button data-seg="ok" data-v="' + k + '" aria-pressed="' + (s.ok === k) + '">' + esc(objName(k)) + ' <small class="rc-dim">' + euro0(A.preis) + "</small></button>"; }).join("") + '</div><p class="rc-dim">' + t("oAnker") + "</p>" +
        "<h4>" + t("oHelfer") + '</h4><div class="rc-groups">' + Object.keys(OBJEKTE).filter((k) => OBJEKTE[k].helper).map((k) => '<button data-seg="ok" data-v="' + k + '" aria-pressed="' + (s.ok === k) + '">' + esc(objName(k)) + "</button>").join("") + '</div><p class="rc-dim">' + t("oHelferH") + "</p>" +
        chk("oauto", t("oAuto"), s.oauto) + sl("oa", t("oRot"), 0, 345, 15, s.oa, "°");
      if (O && OBJEKTE[O.e.k] && OBJEKTE[O.e.k].helper) h += '<div class="rc-box"><b>' + t("oSel") + '</b> <span class="rc-dim">' + esc(objName(O.e.k)) + "</span>" + this.helferUI(O, sl, chk) + '<div class="rc-btns"><button data-e="odel">' + t("oDel") + "</button></div></div>";
      else if (O) h += '<div class="rc-box"><b>' + t("oSel") + '</b> <span class="rc-dim">' + esc(objName(O.e.k)) + '</span>' + (istAuto(O.e.k) ? (() => { const A = spielAuto(OBJEKTE[O.e.k].auto); return '<p class="rc-dim">' + t("oLack") + '</p><div class="rc-lack">' + A.farben.map((f, i) => '<button data-olack="' + i + '" title="' + esc(farbName(A, i)) + '" aria-pressed="' + ((O.e.l || 0) === i) + '" style="background:' + f[1] + '"></button>').join("") + "</div>"; })() : "") + '<div class="rc-btns"><button data-e="odel">' + t("oDel") + "</button></div></div>";
      h += "<p>" + t("oHelp") + "</p>";
    } else if (s.tool === "veg") {
      const V = w.veg, G = V.groups, g = G[clamp(s.vg, 0, G.length - 1)];
      h = "<h3>" + t("tVeg") + "</h3>" + seg("vmode", [["paint", t("vPaint")], ["erase", t("vErase")]], s.vmode) + sl("vr", t("radius"), 2, 80, 1, s.vr, " m") + chk("vonly", t("vOnly"), s.vonly) +
        '<h4>' + t("vGroups") + '</h4><div class="rc-groups">' + G.map((x, i) => '<button data-seg="vg" data-v="' + i + '" aria-pressed="' + (i === s.vg) + '">' + esc(x.n) + "</button>").join("") + '<button data-e="gnew">+ ' + t("vNew") + "</button></div>";
      if (g) {
        h += '<div class="rc-box"><label class="rc-row"><span>' + t("vName") + '</span><input type="text" data-k="gname" value="' + esc(g.n) + '"></label>' +
          g.items.map((it, i) => '<div class="rc-item"><span>' + (TYPES[it.t] ? tl(TYPES[it.t].n) : it.t) + ' <em id="pv-gi' + i + '">' + it.p + ' %</em></span><input type="range" data-k="gi' + i + '" min="0" max="100" step="1" value="' + it.p + '"><button data-e="gix' + i + '" title="×">×</button></div>').join("") +
          '<select data-k="gadd"><option value="">' + t("vAdd") + "</option>" + Object.keys(TYPES).filter((k) => !g.items.some((it) => it.t === k)).map((k) => '<option value="' + k + '">' + tl(TYPES[k].n) + "</option>").join("") + "</select>" +
          sl("gdens", t("vDens"), 0.2, 150, 0.1, g.dens) + sl("gsp", t("vSp"), 0.25, 1.5, 0.05, g.sp == null ? 1 : g.sp) + sl("gsmin", t("vSmin"), 0.3, 3, 0.05, g.smin) + sl("gsmax", t("vSmax"), 0.3, 3, 0.05, g.smax) + sl("gslopeMin", t("vSlopeMin"), 0, 80, 1, g.slopeMin || 0, "°") + sl("gslope", t("vSlope"), 5, 90, 1, g.slope, "°") + sl("groad", t("vRoad"), 0, 30, 0.5, g.road, " m") +
          '<div class="rc-btns"><button data-e="gdel">' + t("vDelG") + "</button></div></div>";
      }
      h += '<p class="rc-dim">' + fmt(t("vCount"), { n: V.count() }) + "</p><p>" + t("hVeg") + "</p>";
    } else if (s.tool === "house") {
      const loc = store.get(KEYS.houses, []), hb = (k, n) => '<button data-hk="' + esc(k) + '" aria-pressed="' + (s.hk === k) + '">' + esc(n) + "</button>";
      h = "<h3>" + t("tHouse") + '</h3><p class="rc-dim">' + fmt(t("hsCount"), { n: w.houses.length }) + "</p><h4>" + t("hsFix") + '</h4><div class="rc-groups">' + Object.keys(HOUSES).filter((k) => !HOUSES[k].laden).map((k) => hb(k, tl(HOUSES[k].n))).join("") + "</div>" +
        "<h4>" + t("hsShops") + '</h4><div class="rc-groups">' + Object.keys(HOUSES).filter((k) => HOUSES[k].laden).map((k) => hb(k, tl(HOUSES[k].n))).join("") + "</div>" +   /* seit v0.25 */
        "<h4>" + t("hsLocal") + "</h4>" + (Array.isArray(loc) && loc.length ? '<div class="rc-groups">' + loc.map((d, i) => hb("lokal:" + i, d.name || "?")).join("") + "</div>" : '<p class="rc-dim">' + t("hsNoLocal") + "</p>") +
        sl("ha", t("hsRot"), 0, 345, 15, s.ha, "°");
      const H = this.hsel;
      // Liste der platzierten Häuser (seit v0.18): Klick wählt das Haus und fährt die Kamera hin
      h += "<h4>" + t("hsList") + " (" + w.houses.length + ')</h4><div class="rc-groups">' + w.houses.map((x, i) => '<button data-hs="' + i + '" aria-pressed="' + (x === H) + '">' + esc(x.def.name || x.e.k) + (x.e.home ? " · " + t("hsHomeTag") : "") + "</button>").join("") + "</div>";
      if (H) h += '<div class="rc-box"><b>' + t("hsSel") + '</b> <span class="rc-dim">' + esc(H.def.name || H.e.k) + "</span>" + sl("hrot", t("hsRot"), 0, 359.9, 0.1, +(H.e.a || 0).toFixed(1), "°") +
        '<div class="rc-btns rc-hrfine rc-hr4">' + [-1, -0.1, 0.1, 1].map((v) => '<button data-hr="' + v + '">' + (v > 0 ? "+" : "−") + String(Math.abs(v)).replace(".", ",") + "°</button>").join("") + "</div>" + numf("hrot", (+(H.e.a || 0)).toFixed(1), "°") + sl("hy", t("hsY"), -50, 150, 0.01, +(+H.e.y).toFixed(2), " m") +
        '<div class="rc-btns rc-hrfine">' + [-1, -0.1, -0.01, 0.01, 0.1, 1].map((v) => '<button data-hh="' + v + '">' + (v > 0 ? "+" : "−") + String(Math.abs(v)).replace(".", ",") + "</button>").join("") + "</div>" + numf("hy", (+H.e.y).toFixed(2), " m") +
        chk("hhome", t("hsHome"), !!H.e.home) + (this.hmove ? '<p class="rc-good">' + t("hsMoving") + "</p>" : "") + '<div class="rc-btns"><button data-e="hmove"' + (this.hmove ? ' aria-pressed="true"' : "") + ">" + t("hsMove") + '</button><button data-e="hgo">' + t("hsGo") + '</button><button data-e="hdel">' + t("hsDel") + "</button></div></div>";
      else h += '<p class="rc-dim">' + t("hsNone") + "</p>";
      h += "<p>" + t("hsHelp") + "</p>";
    } else if (s.tool === "env") {
      const E = w.env;
      h = "<h3>" + t("tEnv") + "</h3>" + sl("etime", t("envTime"), 0, 24, 0.25, E.time, " h") + sl("efog", t("envFog"), 0, 100, 1, E.fog, " %") + sl("eview", t("envView"), 400, 3000, 50, E.view, " m") +
        sl("ewind", t("envWind"), 0, 100, 1, E.wind, " %") + sl("ewdir", t("envWindDir"), 0, 359, 1, E.windDir, "°") + '<p class="rc-dim">' + t("envNote") + "</p>";
    } else if (s.tool === "race") {   // Rennstrecke (seit Raycrr v0.12)
      const R = w.race || { mode: "lap", laps: 3, start: null, finish: null, cps: [] }, lap = R.mode === "lap", gs = this.gsel;
      if (!lap || s.gk !== "finish") {} else s.gk = "cp";
      const item = (id, lab, set) => '<button data-gsel="' + id + '" aria-pressed="' + (gs === id) + '"' + (set ? "" : " disabled") + ">" + lab + (set ? "" : ' <span class="rc-dim">' + t("raNone") + "</span>") + "</button>";
      const miss = []; if (!R.start) miss.push(t(lap ? "raSF" : "raStart")); if (!lap && !R.finish) miss.push(t("raFin"));
      h = "<h3>" + t("raTitle") + '</h3><div class="rc-row"><span>' + t("raMode") + "</span></div>" + seg("gmode", [["lap", t("raLap")], ["one", t("raOne")]], R.mode) +
        (lap ? sl("glaps", t("raLaps"), 1, 20, 1, R.laps, "") : "") +
        '<div class="rc-row"><span>' + t("raSet") + "</span></div>" + seg("gk", [["start", t(lap ? "raSF" : "raStart")], ["cp", t("raCp")]].concat(lap ? [] : [["finish", t("raFin")]]), s.gk) +
        "<h4>" + t("raGates") + '</h4><div class="rc-groups rc-gates">' + item("start", t(lap ? "raSF" : "raStart"), !!R.start) + R.cps.map((g, i) => item(i, t("raCp") + " " + (i + 1), true)).join("") + (lap ? "" : item("finish", t("raFin"), !!R.finish)) + "</div>";
      const G = this.gateGet(gs);
      if (G) h += '<div class="rc-box">' + sl("gw", t("raWidth"), 4, 60, 0.5, G.w, " m") + '<div class="rc-btns"><button data-e="gflip">' + t("raFlip") + '</button><button data-e="gdel">' + t("raDel") + "</button>" + (typeof gs === "number" ? '<button data-e="gup">' + t("raEarlier") + '</button><button data-e="gdown">' + t("raLater") + "</button>" : "") + "</div></div>";
      h += (miss.length ? '<p class="rc-dim">' + fmt(t("raNotReady"), { m: miss.join(", ") }) + "</p>" : "") + '<div class="rc-btns rc-col"><button data-e="gtest" class="rc-pri"' + (raceOk(w.race) ? "" : " disabled") + ">" + t("raTest") + '</button><button data-e="gclear">' + t("raClear") + "</button></div><p>" + t("raHelp") + "</p>";
      this.status(fmt(t("rsRace"), { k: t(s.gk === "cp" ? "raCp" : s.gk === "finish" ? "raFin" : lap ? "raSF" : "raStart") }));
    } else if (s.tool === "file") {
      h = "<h3>" + t("tFile") + '</h3><label class="rc-row"><span>' + t("fName") + '</span><input type="text" data-k="fname" value="' + esc(w.name) + '"></label>' +
        '<div class="rc-btns rc-col"><button data-e="export" class="rc-pri">' + t("fExport") + '</button><button data-e="import">' + t("fImport") + '</button><button data-e="std">' + t("fStd") + '</button>' + "</div>" + this.spielMaps() + this.sizeUI() + "<p>" + t("fNote") + "</p>";
    }
    P.innerHTML = h;
    this.ring.visible = s.tool === "terrain" || s.tool === "paint" || s.tool === "veg";
    this.handles.visible = s.tool === "road"; if (this.cutM && (s.tool !== "road" || s.rmode !== "cut")) this.cutM.visible = false;
    this.gateShow();
    if (s.tool !== "house") this.setGhost(null);
    /* Zahlenfeld (seit v0.28): Wert tippen, Enter übernimmt */
    function numf(k, v, unit) { return '<label class="rc-numf"><span>' + t("hsNum") + '</span><input type="text" inputmode="decimal" data-n="' + k + '" value="' + String(v).replace(".", ",") + '"><i>' + unit.trim() + "</i></label>"; }
    function fmtv(v, st) { return st < 1 ? (+v).toFixed(st < 0.1 ? 2 : 1) : v; }
  }
  status(msg) { const e = this.root.querySelector("#rc-st"); if (e) e.textContent = msg || ""; }
  // Maps aus dem Spiel laden (seit v0.20): Rennstrecken und Szenen direkt aus dem Repo, zum Überarbeiten und neu Exportieren
  spielMaps() {
    const L = STRECKEN.filter((s) => s.file).map((s) => ["raycrr/strecken/" + s.file, tl(s.name)]).concat([["raycrr/szenen/hauptmenue.txt", t("fScMenu")], ["raycrr/szenen/autowahl.txt", t("fScPick")]]);
    return "<h4>" + t("fGame") + '</h4><div class="rc-btns rc-col">' + L.map((x) => '<button data-e="gload" data-f="' + esc(x[0]) + '">' + esc(x[1]) + "</button>").join("") + '</div><p class="rc-dim">' + t("fGameH") + "</p>";
  }
  // Map-Größe für „Neue leere Map“ (seit v0.17.1)
  sizeUI() {
    const T = this.world.terrain, n = (v) => String(+(+v).toFixed(1)).replace(".", ","), R = rasterFuer(this.s.msize || MAP_STD);
    return "<h4>" + t("mSize") + '</h4><p class="rc-dim">' + fmt(t("mapNow"), { s: n(T.size), c: n(T.cell) }) + '</p><div class="rc-groups">' +
      [20, 40, 80, 160, 320, 640, 1440].map((v) => '<button data-seg="msize" data-v="' + v + '" aria-pressed="' + (+this.s.msize === v) + '">' + v + " m</button>").join("") + "</div>" +
      '<label class="rc-row"><span>' + t("mSizeOwn") + '</span><input type="text" inputmode="numeric" data-k="msize" value="' + n(R.size) + '"></label>' +
      '<div class="rc-btns rc-col"><button data-e="blank">' + fmt(t("mNewBtn"), { s: n(R.size) }) + '</button></div><p class="rc-dim">' + t("mSizeHint") + "</p>";
  }
  // Szenen-Helfer (seit v0.17.1): Felder für Auto-Platzhalter und Szenen-Kamera
  helferUI(O, sl, chk) {
    const e = O.e, rot = ((((e.a || 0) + 180) % 360) + 360) % 360 - 180;
    let h = sl("o_a", t("oRotSel"), -180, 180, 0.5, +rot.toFixed(1), "°");
    if (e.k === "autoplatz") {
      h += sl("o_nr", t("opNr"), 1, 12, 1, e.nr || 1, "") + '<p class="rc-dim">' + t("opCar") + '</p><div class="rc-groups"><button data-ocar="" aria-pressed="' + !e.car + '">' + t("opNone") + "</button>" +
        SPIELAUTOS.map((a) => '<button data-ocar="' + a.id + '" aria-pressed="' + (e.car === a.id) + '">' + esc(a.def.name) + "</button>").join("") + "</div>";
      const A = e.car && spielAuto(e.car); if (A) h += '<div class="rc-lack">' + A.farben.map((f, i) => '<button data-olack="' + i + '" title="' + esc(farbName(A, i)) + '" aria-pressed="' + ((e.l || 0) === i) + '" style="background:' + f[1] + '"></button>').join("") + "</div>";
    } else if (e.k === "kamera") {
      const k = Object.assign({}, KAM_DEF, e), fi = FSTOPS.reduce((b, v, i) => (Math.abs(v - k.fs) < Math.abs(FSTOPS[b] - k.fs) ? i : b), 0), d = kameraFokus(e, this.world), r = schaerfe(k.mm, k.fs, d), n1 = (v) => String(+v.toFixed(v < 10 ? 2 : 1)).replace(".", ",");
      h += sl("o_ch", t("okH"), 0.1, 20, 0.05, k.ch, " m") + sl("o_cp", t("okP"), -45, 85, 0.5, k.cp, "°") + sl("o_cr", t("okR"), -30, 30, 0.5, k.cr, "°") +
        sl("o_mm", t("okMM"), 14, 200, 1, k.mm, " mm") + sl("o_fsi", t("okFS"), 0, FSTOPS.length - 1, 1, fi, "").replace('<em id="pv-o_fsi">' + fi + "</em>", '<em id="pv-o_fsi">f/' + String(FSTOPS[fi]).replace(".", ",") + "</em>") +
        chk("o_af", t("okAF"), !(k.fd > 0)) + (k.fd > 0 ? sl("o_fd", t("okFD"), 0.3, 100, 0.1, k.fd, " m") : "") +
        '<p class="rc-dim" id="rc-okinfo">' + fmt(t("okInfo"), { d: n1(d), a: n1(r[0]), b: r[1] === Infinity ? "∞" : n1(r[1]) }) + "</p>" +
        '<div class="rc-btns rc-col"><button data-e="camview" class="rc-pri">' + t(this.camView === O ? "okViewEnd" : "okView") + '</button></div><p class="rc-dim">' + t("okHint") + "</p>";
    }
    return h;
  }
  // Durch die Szenen-Kamera schauen: Pose, Bildwinkel aus der Brennweite, Schärfentiefe in der Engine
  camViewSet(o) {
    this.camView = o || null; const W = this.world;
    W.objs.zeigeHelfer(true, !o); if (!o) this.eng.dof = null;
    let lab = this.root.querySelector("#rc-camlab"); if (o && !lab) { lab = el("div", "rc-camlab", ""); lab.id = "rc-camlab"; this.root.appendChild(lab); this.frame = el("div", "rc-camframe", ""); this.root.appendChild(this.frame); }
    if (!o && lab) { lab.remove(); if (this.frame) this.frame.remove(); this.frame = null; }
    this.root.classList.toggle("rc-camviewing", !!o);
    if (this.s.tool === "obj") this.panel();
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
    const oc = e.target.closest("[data-ocar]"); if (oc && this.osel) { this.push(); const v = oc.getAttribute("data-ocar"); this.osel.e.car = v || undefined; this.osel.e.l = undefined; this.world.objs.neu(this.osel); this.panel(); autosave(this.world); return; }
    const lk = e.target.closest("[data-olack]"); if (lk && this.osel) { this.push(); this.osel.e.l = +lk.getAttribute("data-olack") || undefined; this.world.objs.neu(this.osel); this.panel(); autosave(this.world); return; }
    const tb = e.target.closest("[data-tool]"); if (tb) { this.setTool(tb.getAttribute("data-tool")); return; }
    const hs = e.target.closest("[data-hs]"); if (hs) { const H = this.world.houses[+hs.getAttribute("data-hs")]; if (H) { if (this.hmove) this.moveCancel(); this.hsel = H; this.cam.x = H.e.x; this.cam.z = H.e.z; this.cam.dist = Math.min(this.cam.dist, 60); this.panel(); this.saveUI(); } return; }
    const hr = e.target.closest("[data-hr]"); if (hr && this.hsel) { this.hdreh(+hr.getAttribute("data-hr")); return; }
    const hh = e.target.closest("[data-hh]"); if (hh && this.hsel) { this.hhoch(+hh.getAttribute("data-hh")); return; }   // Feindrehung (seit v0.27)
    const hk = e.target.closest("[data-hk]"); if (hk) { this.s.hk = hk.getAttribute("data-hk"); this.hgk = ""; this.panel(); this.saveUI(); return; }
    const gb = e.target.closest("[data-gsel]"); if (gb) { const v = gb.getAttribute("data-gsel"), id = /^\d+$/.test(v) ? +v : v, G = this.gateGet(id); this.gsel = id; if (G) { this.cam.x = G.x; this.cam.z = G.z; this.cam.dist = Math.min(this.cam.dist, 120); } this.gateChanged(false); this.panel(); return; }
    const sg0 = e.target.closest('[data-seg="gmode"]'); if (sg0) { this.push(); const R = this.raceObj(); R.mode = sg0.getAttribute("data-v"); if (R.mode === "lap" && this.gsel === "finish") this.gsel = null; this.gateChanged(); return; }
    const skm = e.target.closest('[data-seg="skm"]'); if (skm) { const v = skm.getAttribute("data-v"), R0 = this.rd(); this.s.skm = v; if (R0 && R0.typ === "strecke") { this.push(); R0.kmode = v; this.roadEdit(true); } else this.panel(); this.saveUI(); return; }
    const sg = e.target.closest("[data-seg]");
    if (sg) { const k = sg.getAttribute("data-seg"), v = sg.getAttribute("data-v"); this.s[k] = /^(layer|vg|rterr)$/.test(k) ? +v : v;
      if (k === "rmode") { this.place = null; this.sel = -1; this.rebuildHandles(); }
      if (k === "rtyp" && this.pt() && this.rd() && this.rd().typ !== v) { this.selNone(); this.rebuildHandles(); }   // anderer Typ: nächster Klick beginnt eine neue Straße
      this.panel(); this.preview(); this.saveUI(); return; }
    const b = e.target.closest("[data-e]"); if (!b) return;
    const a = b.getAttribute("data-e"), w = this.world, R = this.rd(), p = this.pt();
    if (a === "undo") this.doUndo(); else if (a === "redo") this.doRedo();
    else if (a === "camview") { const o = this.osel && this.osel.e.k === "kamera" ? this.osel : null; this.camViewSet(this.camView || !o ? null : o); }
    else if (a === "drive") { autosave(w, true); this.app.go("drive", { fromEditor: true }); }
    else if (a === "gtest") { autosave(w, true); this.app.go("drive", { fromEditor: true, race: true }); }
    else if (a === "gflip") this.raceKey({ code: "KeyR" }); else if (a === "gdel") this.raceKey({ code: "Delete" }); else if (a === "gup") this.raceKey({ code: "Comma" }); else if (a === "gdown") this.raceKey({ code: "Period" });
    else if (a === "gclear") { if (w.race) { this.push(); w.race = null; this.gsel = null; this.gateChanged(); } }
    else if (a === "cars") { autosave(w, true); this.app.go("cars"); }   // Auto-Ersteller (seit v0.26)
    else if (a === "play") { autosave(w, true); this.app.go("play", { fromEditor: true }); }
    else if (a === "house") { autosave(w, true); this.app.go("house"); }
    else if (a === "odel" && this.osel) { this.push(); w.objs.remove(this.osel); this.osel = null; this.boxCheck(); this.panel(); autosave(w); }
    else if (a === "hmove" && this.hsel) { if (this.hmove) this.moveCancel(); else this.moveStart(); }
    else if (a === "hgo" && this.hsel) { this.cam.x = this.hsel.e.x; this.cam.z = this.hsel.e.z; this.cam.dist = Math.min(this.cam.dist, 60); this.saveUI(); }
    else if (a === "hdel" && this.hsel) { this.hmove = null; this.push(); w.removeHouse(this.hsel); this.hsel = null; w.housesChanged(); this.panel(); autosave(w); }
    else if (a === "menu") { autosave(w, true); this.app.go("menu"); }
    else if (/^py[+-]\d$/.test(a) && p) { this.push(); this.soft("y", +a.slice(2)); this.roadEdit(true); }
    else if (a === "snap" && p) { this.push(); p.y = w.terrain.heightAt(p.x, p.z, true) + 0.15; this.roadEdit(true); }
    else if (a === "pdel" && p) this.delPoint();
    else if ((a === "pgs0" || a === "pgs1") && p) { this.push(); p.gs = a === "pgs1" ? 1 : 0; this.roadEdit(true); this.panel(); }
    else if (a === "walkall" && R && p) { this.push(); R.pts.forEach((q) => { q.sl = !!p.sl; q.sr = !!p.sr; q.gs = p.gs ? 1 : 0; }); this.roadEdit(true); this.panel(); }
    else if (a === "snapall" && R) { this.push(); R.pts.forEach((q) => { q.y = w.terrain.heightAt(q.x, q.z, true) + 0.15; }); this.roadEdit(true); }
    else if (a === "smoothh" && R) { this.push(); const n = R.pts.length, y = R.pts.map((q) => q.y); R.pts.forEach((q, i) => { const pa = R.closed ? y[(i - 1 + n) % n] : y[Math.max(0, i - 1)], pb = R.closed ? y[(i + 1) % n] : y[Math.min(n - 1, i + 1)]; q.y = (y[i] * 2 + pa + pb) / 4; }); this.roadEdit(true); }
    else if (a === "rtypset" && R) { this.push(); R.typ = this.s.rtyp; if (R.typ === "strecke") { R.tw = this.s.stw; R.kmode = this.s.skm; R.kw = this.s.skw; } if (TYPEN[R.typ].gravel) { R.tw = this.s.sgw; R.gd = this.s.sgd; } R.pts.forEach((q) => { q.w = TYPEN[R.typ].w; q.cl = q.cr = false; q.a = 0; }); this.roadEdit(true); this.selShow(); }
    else if (a === "bflat" && R) { this.push(); R.pts.forEach((q) => { q.bank = 0; }); this.roadEdit(true); }
    else if (a === "rflip" && R) { this.push(); R.pts.reverse(); this.roadEdit(true); this.selShow(); }
    else if (a === "rdel" && R) { this.push(); w.removeRoad(R); if (!w.roads.length) w.addRoad(); this.selNone(); this.roadEdit(true); }
    else if (a === "gnew") { const G = w.veg.groups; G.push({ id: "g" + Date.now(), n: t("vNew") + " " + (G.length + 1), items: [{ t: "bush", p: 100 }], dens: 3, smin: 0.8, smax: 1.2, slope: 35, road: 2 }); this.s.vg = G.length - 1; this.panel(); autosave(w); }
    else if (a === "gdel") { const G = w.veg.groups; if (G.length > 1) { G.splice(this.s.vg, 1); this.s.vg = 0; this.panel(); autosave(w); } }
    else if (/^gix\d+$/.test(a)) { const g = w.veg.groups[this.s.vg]; g.items.splice(+a.slice(3), 1); this.panel(); autosave(w); }
    else if (a === "export") { const f = download(w, w.name); this.app.toast(fmt(t("fDone"), { f: f })); }
    else if (a === "import") this.root.querySelector("#rc-file").click();
    else if (a === "gload") {
      if (!confirmLite(t("fSure"))) return; const f = b.getAttribute("data-f");
      fetch(f + (PR.stamp ? "?v=" + PR.stamp : "")).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((txt) => {
        if (this.app.mode !== this) return; this.push();
        if (loadText(w, txt)) { w.std = STD_MAP;   /* bleibt beim nächsten Start erhalten */ this.selNone(); this.rebuildHandles(); this.panel(); autosave(w); const T = w.terrain; this.cam.x = 0; this.cam.z = 0; this.cam.dist = clamp(T.size * 0.6, 20, 700); this.app.toast(fmt(t("fLoaded"), { n: w.name })); }
        else { this.undo.pop(); this.app.toast(t("fBad")); }
      }).catch(() => this.app.toast(t("fBad")));
    }
    else if (a === "std" || a === "blank") {
      if (!confirmLite(t("fSure"))) return; this.push();
      const done = () => { this.selNone(); this.rebuildHandles(); this.panel(); autosave(w); };
      if (a === "std") loadStandard(w, PR.stamp).then((ok) => { if (!ok) w.standard(); done(); });
      else { const R = rasterFuer(this.s.msize || MAP_STD); w.blank(R.size); this.cam.x = 0; this.cam.z = 0; this.cam.dist = clamp(R.size * 1.1, 6, 420); done(); }   // Größe seit v0.17.1   // Standardkarte aus raycrr/maps/hub.txt (seit v0.20)
    }
  }
  input(e) {
    const k = e.target.getAttribute("data-k"); if (!k) return;
    const w = this.world, R = this.rd(), p = this.pt(), v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value, g = w.veg.groups[this.s.vg];
    const lab = this.root.querySelector("#pv-" + k); if (lab && e.target.type === "range") lab.textContent = (e.target.step < 1 ? (+v).toFixed(e.target.step < 0.1 ? 2 : 1) : v) + (e.target.getAttribute("data-u") || "");
    if (k === "sgw" || k === "sgd") {   // Piste (seit v0.22): Breite / Tiefe
      this.s[k] = v; const R0 = this.rd(); if (R0 && TYPEN[R0.typ] && TYPEN[R0.typ].gravel) { if (!this.sliding) { this.push(); this.sliding = true; } if (k === "sgw") R0.tw = v; else R0.gd = v; this.roadEdit(false); }
      return;
    }
    if (k === "stw" || k === "skw") {   // Strecke: Breite / Curb-Breite
      this.s[k] = v; const R0 = this.rd(); if (R0 && R0.typ === "strecke") { if (!this.sliding) { this.push(); this.sliding = true; } if (k === "stw") R0.tw = v; else R0.kw = v; this.roadEdit(false); }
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
    if (/^e(time|fog|view|wind|wdir)$/.test(k)) { const m = { etime: "time", efog: "fog", eview: "view", ewind: "wind", ewdir: "windDir" }; w.setEnv({ [m[k]]: v }); return; }
    if (k === "fname") { w.name = v; this.root.querySelector("#rc-ename").textContent = v; }
  }
  change(e) {
    const w = this.world, k = e.target.getAttribute("data-k");
    if (e.target.id === "rc-file" && e.target.files[0]) {
      const f = e.target.files[0]; e.target.value = "";
      f.text().then((txt) => { this.push(); if (loadText(w, txt)) { this.selNone(); this.rebuildHandles(); this.panel(); autosave(w); this.app.toast(fmt(t("fLoaded"), { n: w.name })); } else { this.undo.pop(); this.app.toast(t("fBad")); } });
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
    if (/^o_/.test(k || "") && this.sliding) { this.sliding = false; autosave(w); this.panel(); return; }
    if (k === "msize") { const R = rasterFuer(String(this.s.msize).replace(",", ".")); this.s.msize = R.size; this.panel(); return; }
    if (this.sliding) { this.sliding = false; if (k === "stw" || k === "skw" || k === "sgw" || k === "sgd") this.roadEdit(true); if (k === "glaps" || k === "gw") autosave(w); if (k === "py" || k === "pw" || k === "pb" || k === "fall") this.roadEdit(true); if (k === "hrot" || k === "hy") { w.housesChanged(); autosave(w); } }
    if (k === "fname" || /^g/.test(k || "") || /^e/.test(k || "")) autosave(w);
    this.saveUI();
  }
  setTool(tool) { this.s.tool = tool; this.panel(); this.saveUI(); }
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
  // ---------- Rückgängig ----------
  push() { this.undo.push(JSON.stringify(this.world.toJSON())); if (this.undo.length > 25) this.undo.shift(); this.redo = []; }
  doUndo() { if (!this.undo.length) return; this.redo.push(JSON.stringify(this.world.toJSON())); this.world.fromJSON(JSON.parse(this.undo.pop())); this.after(); }
  doRedo() { if (!this.redo.length) return; this.undo.push(JSON.stringify(this.world.toJSON())); this.world.fromJSON(JSON.parse(this.redo.pop())); this.after(); }
  after() { this.gsel = null; this.hsel = null; this.hdrag = null; this.hmove = null; this.osel = null; this.odrag = null; if (!this.rd()) this.selNone(); else if (this.sel >= this.rd().pts.length) this.sel = -1; this.rebuildHandles(); this.panel(); autosave(this.world); }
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
  newRoad(p0) { const w = this.world, nr = w.addRoad(); nr.typ = this.s.rtyp; nr.closed = false; nr.tw = this.s.stw; nr.kmode = this.s.skm; nr.kw = this.s.skw; if (TYPEN[nr.typ].gravel) { nr.tw = this.s.sgw; nr.gd = this.s.sgd; } nr.pts.push(Object.assign({ w: TYPEN[nr.typ].w, bank: 0, cl: false, cr: false, t: this.s.rterr, a: 0 }, p0)); return nr; }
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
    G.pts = P.map((q) => Object.assign({}, q)); G.closed = false; G.typ = this.curTyp(); { const R0 = this.rd(), T = R0 && this.pt() && R0.typ === "strecke" ? R0 : null; G.tw = T ? T.tw : this.s.stw; G.kmode = T ? T.kmode : this.s.skm; G.kw = T ? T.kw : this.s.skw; if (G.typ && TYPEN[G.typ].gravel) { const R1 = this.rd(), RG = R1 && this.pt() && R1.typ === G.typ ? R1 : null; G.tw = RG ? RG.tw : this.s.sgw; G.gd = RG ? RG.gd : this.s.sgd; } } G.sample(); G.markBridges();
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
  groundHit(cx, cy) { const ry = this.rayAt(cx, cy); return this.world.terrain.raycast(ry.origin, ry.direction); }
  down(e) {
    if (this.fly) { if (e.button === 0) this.flyEnd(true); return; }   // linke Maus bestätigt die Kamera (v0.22.3)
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
    if (s.tool === "race") { this.raceDown(e); return; }
    if (s.tool === "obj") {   // Objekte (seit v0.19): wählen/ziehen oder neu setzen
      const g = this.groundHit(e.clientX, e.clientY); if (!g) return;
      const hit = w.objs.at(g.x, g.z, Math.max(1, this.cam.dist * 0.012));
      if (hit) { this.osel = hit; this.push(); this.odrag = { o: hit, moved: false }; this.panel(); return; }
      const A = OBJEKTE[s.ok]; if (!A) return; this.push();
      const fa = s.oauto && !A.noAuto ? w.objs.faceRoad(g.x, g.z) : null, en = { k: s.ok, x: g.x, z: g.z, y: A.noAuto && !A.helper ? w.terrain.heightAt(g.x, g.z, true) : w.objs.groundY(g.x, g.z), a: fa != null ? fa : s.oa };
      if (s.ok === "autoplatz") { en.nr = 1 + w.objs.list.reduce((m, o) => (o.e.k === "autoplatz" ? Math.max(m, o.e.nr || 1) : m), 0); en.car = "faro"; }
      if (s.ok === "kamera") Object.assign(en, KAM_DEF);
      if (!A.noAuto) einrasten(w, en); this.osel = w.objs.add(en); this.boxCheck(); this.panel(); autosave(w); return;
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
    if (s.tool === "terrain" || s.tool === "paint" || s.tool === "veg") {
      this.push(); this.painting = true; this.hit = this.groundHit(e.clientX, e.clientY);
      if (this.hit && s.tool === "terrain") this.flatY = w.terrain.heightAt(this.hit.x, this.hit.z, true);
    }
  }
  move(e) {
    if (this.fly) { this.fly.yaw -= (e.movementX || 0) * 0.0025; this.fly.pitch = clamp(this.fly.pitch + (e.movementY || 0) * 0.0025, -1.5, 1.5); return; }
    this.cx = e.clientX; this.cy = e.clientY;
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
      const g = this.groundHit(e.clientX, e.clientY); if (g) { const o = this.odrag.o, W = this.world, nA = (OBJEKTE[o.e.k] || {}).noAuto; o.e.x = g.x; o.e.z = g.z; const hp = (OBJEKTE[o.e.k] || {}).helper; o.e.y = nA && !hp ? W.terrain.heightAt(g.x, g.z, true) : W.objs.groundY(g.x, g.z); if (nA) { if (hp) { W.objs.neu(o); if (o.e.k === "autoplatz") this.kamerasNeu(); } else W.objs.place(o); this.odrag.moved = true; return; } if (this.s.oauto) { const fa = W.objs.faceRoad(g.x, g.z); if (fa != null) o.e.a = fa; } einrasten(W, o.e); W.objs.place(o); this.odrag.moved = true; }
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
    if (this.gdrag) { if (this.gdrag.moved) this.gateChanged(); else this.undo.pop(); this.gdrag = null; }
    if (this.odrag) { if (this.odrag.moved) { this.boxCheck(); autosave(this.world); } else this.undo.pop(); this.odrag = null; }
    if (this.hdrag) { if (this.hdrag.moved) { this.world.housesChanged(); autosave(this.world); } else this.undo.pop(); this.hdrag = null; this.panel(); }
    if (this.drag) { if (this.drag.moved) this.roadEdit(true); else this.undo.pop(); this.drag = null; this.place = null; }
    // Rechtsklick ohne Ziehen beendet die Straße (wie Esc)
    if (this.btn === 2 && this.s.tool === "road" && this.d0 && Math.hypot(e.clientX - this.d0[0], e.clientY - this.d0[1]) < 5) this.endRoad();
    if (this.painting) { this.painting = false; const w = this.world; if (this.s.tool === "terrain") { w.veg.refresh(true); } autosave(w); }
    this.btn = -1; this.saveUI();
    if (this.s.tool === "road") this.preview();
  }
  endRoad() { if (this.place) { this.place = null; this.preview(); return; } if (this.sr < 0) return; this.selNone(); this.prune(); this.world.roadChanged(); this.rebuildHandles(); this.panel(); this.preview(); }
  wheel(e) { e.preventDefault(); if (this.fly) { this.fly.v = clamp(this.fly.v * Math.exp(-e.deltaY * 0.0012), 1, 2000); return; } this.cam.dist = clamp(this.cam.dist * Math.exp(e.deltaY * 0.0012), 2, 1600);   /* seit v0.17.1 bis 2 m (kleine Maps) */ }
  key(e) {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range") return false;
    if (e.code === "KeyN" && !e.ctrlKey && !e.metaKey && !e.repeat) { if (this.fly) this.flyEnd(false); else this.flyStart(); return true; }
    if (this.fly) { if (e.code === "Escape") this.flyEnd(false); return !(e.ctrlKey || e.metaKey); }
    if (e.target.type === "range" && !/^Key[PL]$/.test(e.code)) return false;
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.shiftKey ? this.doRedo() : this.doUndo(); return true; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") { this.doRedo(); return true; }
    const n = parseInt(e.key, 10); if (n >= 1 && n <= TOOLS.length && !e.ctrlKey) { this.setTool(TOOLS[n - 1][0]); return true; }
    if (this.s.tool === "road" && this.s.rmode === "bank" && this.bankKey(e)) return true;
    if (this.s.tool === "race" && this.raceKey(e)) return true;   // Straßen neigen (Raycrr v0.1)
    if ((e.code === "KeyQ" || e.code === "KeyE") && !e.ctrlKey && !e.metaKey) return true;   // Kamera drehen (gehalten, siehe update)
    if ((e.code === "Delete" || e.code === "Backspace") && this.s.tool === "road") { const R = this.rd(); if (R && !this.pt()) { this.push(); this.world.removeRoad(R); if (!this.world.roads.length) this.world.addRoad(); this.selNone(); this.roadEdit(true); } return true; }
    if (this.camView && e.code === "Escape") { this.camViewSet(null); return true; }
    if (e.code === "KeyV" && !e.ctrlKey && !e.metaKey && (this.camView || this.s.tool !== "road")) { const o = this.camView ? null : this.osel && this.osel.e.k === "kamera" ? this.osel : this.world.objs.list.find((x) => x.e.k === "kamera"); if (this.camView || o) { this.camViewSet(o); return true; } }
    if (this.s.tool === "obj") {
      if ((e.code === "Delete" || e.code === "Backspace") && this.osel) { this.push(); this.world.objs.remove(this.osel); this.osel = null; this.boxCheck(); this.panel(); autosave(this.world); return true; }
      if (e.code === "KeyR") { const st = e.shiftKey ? 90 : 15; if (this.osel) { this.push(); this.osel.e.a = ((this.osel.e.a || 0) + st) % 360; this.world.objs.place(this.osel); this.boxCheck(); autosave(this.world); } else { this.s.oa = (this.s.oa + st) % 360; } this.panel(); this.saveUI(); return true; }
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
    if (!ae || !/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.type === "range") { const dv = (inp.k("KeyP") ? 1 : 0) - (inp.k("KeyL") ? 1 : 0); if (dv && !this.camView) this.fovSet(this.s.fov + dv * 30 * dt); }   // P/L: Sichtfeld (v0.22.3)
    if (this.fly) { if (this.camView) this.flyEnd(false); else { this.flyUpdate(dt); return; } }
    if (!ae || !/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.type === "range" || ae.type === "checkbox") {
      const f = (inp.k("KeyW") ? 1 : 0) - (inp.k("KeyS") ? 1 : 0), s = (inp.k("KeyD") ? 1 : 0) - (inp.k("KeyA") ? 1 : 0);
      if (f || s) { const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw); c.x += (-sx * f + sz * s) * sp; c.z += (-sz * f - sx * s) * sp; }
      const rot = (inp.k("KeyQ") ? 1 : 0) - (inp.k("KeyE") ? 1 : 0); if (rot) c.yaw += rot * 1.9 * dt;   // Q/E halten: Kamera drehen (seit v0.17)
    }
    const lim = this.world.terrain.size / 2 + 20; c.x = clamp(c.x, -lim, lim); c.z = clamp(c.z, -lim, lim);
    if (this.camView) {   // Kamera-Vorschau (seit v0.17.1)
      const o = this.camView; if (this.world.objs.list.indexOf(o) < 0) { this.camViewSet(null); return; }
      const P = kameraPose(o.e), k = Object.assign({}, KAM_DEF, o.e), d = kameraFokus(o.e, this.world), cam = this.eng.camera;
      cam.position.copy(P.pos); cam.quaternion.copy(P.quat); if (Math.abs(cam.fov - P.fov) > 1e-3) { cam.fov = P.fov; cam.updateProjectionMatrix(); }
      this.eng.dof = { focus: d, fs: k.fs, mm: k.mm }; this.eng.focus(P.pos.clone().addScaledVector(P.dir, Math.min(d, 60)));
      this.ring.visible = false; this.handles.visible = false;
      const lab = this.root.querySelector("#rc-camlab"); if (lab) lab.textContent = fmt(t("okLive"), { mm: Math.round(k.mm), fs: String(k.fs).replace(".", ","), d: String(+d.toFixed(1)).replace(".", ",") }) + " · V / Esc";
      if (this.frame) { const W = innerWidth, H = innerHeight, fw = Math.min(W, H * 16 / 9), fh = fw * 9 / 16; Object.assign(this.frame.style, { width: fw + "px", height: fh + "px", left: (W - fw) / 2 + "px", top: (H - fh) / 2 + "px" }); }
      return;
    }
    const T = this.world.terrain; c.y = lerp(c.y, T.heightAt(c.x, c.z), 1 - Math.exp(-dt * 4));
    const cam = this.eng.camera, cp = Math.cos(c.pitch);
    cam.position.set(c.x + Math.sin(c.yaw) * cp * c.dist, c.y + Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * cp * c.dist);
    const gy = T.heightAt(cam.position.x, cam.position.z) + (c.dist < 30 ? 0.3 : 2); if (cam.position.y < gy) cam.position.y = gy;
    cam.lookAt(c.x, c.y, c.z); if (cam.fov !== this.s.fov) { cam.fov = this.s.fov; cam.updateProjectionMatrix(); }
    this.eng.focus(new THREE.Vector3(c.x, c.y, c.z));
    if (this.handles.visible && this.hm) for (const h of this.hm) { const m = h.m, k = clamp(m.position.distanceTo(cam.position) * 0.011, 0.5, 30) * m.userData.k; m.scale.setScalar(k); }
    if (!(s0.tool === "road" && (s0.rmode === "straight" || s0.rmode === "curve"))) this.gm.visible = this.gl.visible = this.mk.visible = this.pv.visible = false;
    if (s0.tool === "house") this.houseGhost();
    // Pinsel-Kreis
    const s = this.s, rad = s.tool === "terrain" ? s.tr : s.tool === "paint" ? s.pr : s.vr, h = this.btn < 0 || this.btn === 0 ? this.groundHit(this.cx || 0, this.cy || 0) : null;
    if (this.ring.visible && h) {
      const a = this.ring.geometry.attributes.position;
      for (let i = 0; i <= 64; i++) { const an = i / 64 * Math.PI * 2, x = h.x + Math.cos(an) * rad, z = h.z + Math.sin(an) * rad; a.setXYZ(i, x, T.heightAt(x, z) + 0.4, z); }
      a.needsUpdate = true; this.ring.geometry.computeBoundingSphere();
    }
    // Pinseln, solange die linke Maustaste gehalten wird
    if (this.painting && this.hit) {
      const w = this.world, hp = this.hit;
      if (s.tool === "terrain") {
        let mode = s.tmode; if (inp.k("ShiftLeft", "ShiftRight")) mode = mode === "raise" ? "lower" : mode === "lower" ? "raise" : mode;
        const box = mode === "erode" ? T.erode(hp.x, hp.z, s.tr, s.ts, Math.min(dt, 0.05), Math.random) : T.sculpt(mode, hp.x, hp.z, s.tr, s.ts, Math.min(dt, 0.05), this.flatY);
        if (box) w.terrainChanged(box);
      } else if (s.tool === "paint") { const box = T.paintAt(s.layer, hp.x, hp.z, s.pr, Math.min(s.psmin, s.psmax), Math.max(s.psmin, s.psmax)); T.rebuild(box[0], box[1], box[2], box[3]); }
      else if (s.tool === "veg") {
        const g = w.veg.groups[s.vg]; if (!g) return;
        if (s.vmode === "erase" || inp.k("ShiftLeft", "ShiftRight")) w.veg.erase(hp.x, hp.z, s.vr, s.vonly ? g.items.map((it) => it.t) : null);
        else w.veg.paint(g, hp.x, hp.z, s.vr, Math.min(dt, 0.05), Math.random);
        this.status(fmt(t("vCount"), { n: w.veg.count() }));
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
function confirmLite(msg) { try { return window.confirm(msg); } catch (e) { return true; } }
