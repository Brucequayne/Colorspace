// ===== planebau.js · Flugzeug-Baukasten im Flugzeug-Ersteller (seit Euro Flight Simulator v0.1, Kopie von Raycrrs carbau.js) =====
// Teile: Rumpf (Start: Zylinder), Flügel (Start: Quader) – beide gespiegelt –, Triebwerk (Triebwerk-Ersteller = gedrehter Felgen-Modifier),
// Bugrad und Hauptrad. Bedienung wie im Auto-Ersteller von Raycrr:
// Tasten: 1 Punkte, 2 Kanten, 3 Flächen · Klick wählt (Umschalt: dazu), Ziehen im Leeren: Rahmen, Alt+Klick: Kantenschleife
// G verschieben, S skalieren, E extrudieren, Strg+R Loop Cut (Mausrad: Anzahl, danach schieben), X/Entf Flächen löschen, A alles
// Während G/S/E: X, Y, Z sperrt die Achse (nochmal = frei), Strg rastet ein, Klick/Enter bestätigt, Rechtsklick/Esc bricht ab
// Kamera: rechte oder mittlere Maustaste ziehen = drehen, mit Umschalt = verschieben, Alt + linke Maus = drehen, Mausrad = Zoom
// Ziffernblock 1/3/7: Ansicht vorne/Seite/oben. Strg+Z rückgängig, Strg+Umschalt+Z / Strg+Y wiederholen (auch Pfeile oben rechts, seit Raycrr v0.11).
// Proportional Editing (seit Raycrr v0.11, wie Blender): O schaltet an/aus. Beim Verschieben (G) und Skalieren (S) werden auch Punkte im
// Einflussbereich (Radius propR um den nächsten gewählten Punkt) mitgenommen, mit Gewicht w = 1 in der inneren Zone (Härte · Radius),
// danach weich (smoothstep) auf 0 am Rand. Mausrad / Bild ↑↓ während G/S ändert den Radius. Kreis = Einflussbereich um die Auswahl.
// Die Karosserie ist gespiegelt (nur die linke Hälfte x ≥ 0 wird bearbeitet, Punkte auf der Mitte bleiben auf der Mitte).
import * as THREE from "three";
import { t, L2, addTexts, esc, clamp, store, KEYS, PR } from "ef/core.js";
const PR_LANG = () => PR.lang;
import { RIM_STILE, RIM_DEF, istFelgenFlaeche, flMitte, ekey, EPS_X, kantenMap, kantenRing, loopCut, extrude, loescheFlaechen, dreiecke, flNormal, reifenMass, bodyBox, bodyGeo, tireGeo, cloneMesh, geoAus } from "ef/carmesh.js";
import { FEN_TYPEN, TUER_STILE, fensterReihen, tuerReihen, neueFensterReihe, neueTuerReihe, fenPruefen, tuerPruefen, rumpfMitOeffnungen, hatOeffnungen, tuerStand, tuerStellen, tuerTris, tuerDauer } from "ef/fenster.js";
import { jetPreset, istPropSound } from "ef/jetsound.js";
import { Flex, flexHinges, halbSpann, loopStellen, flexAuto, flexHinzu, nachgiebig } from "ef/wingflex.js";
import { reifenGruppen, istProp, propParams, propOffset, propGeo, propNode, setzeAnzahl, PROP_DEF, glatt, RIM_FAN, ENG_X, fanFlaecheGedreht, beinLage, einfahrLage, EIN_BUG, EIN_HAUPT, startRumpf, startFluegel, startTriebwerk, rundeModell, gedreht, istFanFlaeche, triebwerkGeo, alleTriebwerke, alleBeine, masse, beinGeo, BEIN_MAT, anzahlTriebwerke, neuesTeil, taileronZurueck, trackNach, neuesRumpfteil, koerper, koerperTrennen, herausnehmen, rumpfGanz, teilNetz } from "ef/planemesh.js";
import { teile, teilPruefen, teilX as teilXB, achse, achseAuto, achseFest, achseAbs, winkel, TeilAnim, STUFEN, STUFEN_TXT, WINKEL_DEF, WINKEL_MAX, TYPEN, TEIL_NAME, MIX_DEF, istSteuer, amFluegel, klappeVon, binden, eltern, elternStd, engEltern, kinder, kreis, kennung, HAUPT } from "ef/klappen.js";
import { lukeBauen, scharnierNeu, lukeAufloesen, schachtNetz, randKanten, kantenZug, luken, istLuke, LukenLauf } from "ef/luken.js";   /* Fahrwerksklappen (v0.45) */
import { verschiebbar, platzieren } from "ef/popup.js";
import { bruchStellen } from "ef/zerstoerung.js";   /* Sollbruchstellen (v0.35) */
import { HG, HG_LISTE, grenzen, passt } from "ef/hangar.js";   /* Hangar-Größen als Kasten (v0.43) */
const specAusModell = () => null;   /* Flugzeug: keine Auto-Physikwerte aus dem Modell */

addTexts({
  cbEdit: L2("Bearbeiten", "Edit"), cbBody: L2("Rumpf", "Fuselage"), cbWing: L2("Flügel", "Wing"), cbHT: L2("Höhenleitwerk", "Horizontal tail"), cbVT: L2("Seitenleitwerk", "Vertical tail"), cbEng: L2("Triebwerk", "Engine"), cbTF: L2("Bugrad", "Nose wheel"), cbTR: L2("Hauptrad", "Main wheel"),
  cbSel: L2("Auswahl", "Selection"), cbV: L2("1 Punkte", "1 Vertices"), cbE: L2("2 Kanten", "2 Edges"), cbF: L2("3 Flächen", "3 Faces"), cbN: L2("{n} ausgewählt", "{n} selected"),
  cbTools: L2("Werkzeuge", "Tools"), cbLoop: L2("Loop Cut", "Loop cut"), cbExt: L2("Extrudieren", "Extrude"), cbMove: L2("Verschieben", "Move"), cbScale: L2("Skalieren", "Scale"), cbDel: L2("Löschen", "Delete"),
  cbAll: L2("Alles", "All"), cbFlip: L2("Normalen umdrehen", "Flip normals"), cbFill: L2("Loch füllen", "Fill hole"), ptXi: L2("Achse innen: links/rechts (x)", "Axis inner end: left/right (x)"), ptXo: L2("Achse außen: links/rechts (x)", "Axis outer end: left/right (x)"), cbGlideAn: L2("Gleiten AN (K)", "Glide ON (K)"),
  cbFillNeed: L2("Erst einen Punkt oder eine Kante am Rand des Lochs wählen (Modus 1 oder 2), dann F.", "First select a vertex or edge on the rim of the hole (mode 1 or 2), then F."),
  cbFillNone: L2("Kein geschlossener Rand gefunden. Der Rand muss einen Ring ergeben (bei gespiegelten Teilen darf er an der Mitte offen sein).", "No closed rim found. The rim must form a ring (on mirrored parts it may be open at the centre."),
  cbFillOk: L2("Loch gefüllt ({n} Fläche)", "Hole filled ({n} face)"),
  cbProp: L2("Proportional", "Proportional"), cbPropOn: L2("An", "On"), cbPropOff: L2("Aus", "Off"), cbPropR: L2("Einflussbereich", "Influence radius"), cbPropH: L2("Härte des Abfalls", "Falloff hardness"),
  cbPropHint: L2("Wie Proportional Editing in Blender: Beim Verschieben (G) und Skalieren (S) werden Punkte im Kreis mitgenommen, zum Rand hin immer schwächer. Härte 0 % = weicher Abfall über den ganzen Kreis, 100 % = fast alles im Kreis voll. Taste O schaltet an/aus, Mausrad oder Bild ↑/↓ während G/S ändert den Bereich.", "Like proportional editing in Blender: when moving (G) and scaling (S), points inside the circle follow, weaker towards the edge. Hardness 0 % = soft falloff across the whole circle, 100 % = almost everything inside at full strength. O toggles, mouse wheel or Page Up/Down during G/S changes the radius."),
  cbPropS: L2("Proportional {r} m", "Proportional {r} m"), cbPropKey: L2("Taste O", "key O"),
  cbAxis: L2("Während Verschieben/Skalieren: X, Y oder Z sperrt die Achse, nochmal drücken = frei. Oder Mausrad gedrückt halten und in Achsrichtung ziehen. Strg rastet ein.", "While moving/scaling: X, Y or Z locks the axis, press again = free. Or hold the middle mouse button and drag in the axis direction. Ctrl snaps."),
  cbFace: L2("Fläche", "Face"), cbFaceHint: L2("Im Flächen-Modus (3) Flächen wählen, dann färben oder als Fenster/Licht verwenden.", "In face mode (3) select faces, then colour them or use them as window/light."),
  cbCol: L2("Farbe", "Colour"), cbRough: L2("Rauheit", "Roughness"), cbMetal: L2("Metallic", "Metallic"), cbLack: L2("Normal (Lack)", "Normal (paint)"), cbWin: L2("Als Fenster verwenden", "Use as window"),
  cbFL: L2("Als Scheinwerfer verwenden", "Use as headlight"), cbRL: L2("Als Rücklicht verwenden", "Use as tail light"), cbAllCol: L2("Farbe auf alle Lack-Flächen", "Colour all paint faces"),
  cbFest: L2("Festes Fahrwerk", "Fixed landing gear"), cbFestH: L2("Fährt im Flug nicht ein. Das Hauptbein wird nicht gezeichnet, bau es als Rumpfteil.", "Doesn't retract in flight. The main leg isn't drawn, build it as a fuselage part."),
  cbWheels: L2("Fahrwerk", "Landing gear"), cbXF: L2("Bugrad: halber Abstand (0 = ein Rad)", "Nose: half spacing (0 = single wheel)"), cbZF: L2("Bugrad: vor/zurück", "Nose: fore/aft"), cbXR: L2("Hauptfahrwerk: halbe Spur", "Main gear: half track"), cbZR: L2("Hauptfahrwerk: vor/zurück", "Main gear: fore/aft"), cbGY: L2("Höhe der Fahrwerksbeine (Anschlag)", "Gear leg height (mount)"),
  cbGlide: L2("Auf der Oberfläche gleiten", "Slide along the surface"), cbGlideHint: L2("An: Beim Verschieben (G) bleiben die Punkte auf der bisherigen Form, das Netz verformt sich nicht – gut, um Kanten und Schnitte zu verlegen. Taste K schaltet um.", "On: when moving (G), points stay on the existing shape and the mesh doesn't deform – handy for moving edges and cuts. Key K toggles."),
  cbEin: L2("Einfahren: {n}", "Retracting: {n}"), cbEinB: L2("Bugfahrwerk", "nose gear"), cbEinH: L2("Hauptfahrwerk", "main gear"),
  cbERX: L2("Klappen nach hinten (+) / vorne (−)", "Fold backwards (+) / forwards (−)"), cbERZ: L2("Klappen zur Mitte (+) / nach außen (−)", "Fold inwards (+) / outwards (−)"), cbERY: L2("Um die Bein-Achse drehen", "Twist around the leg"),
  cbEDX: L2("Verschieben zur Mitte", "Shift inwards"), cbEDY: L2("Verschieben nach oben", "Shift up"), cbEDZ: L2("Verschieben nach vorne", "Shift forwards"),
  cbEHide: L2("Ganz eingefahren ausblenden", "Hide when fully retracted"), cbEVor: L2("Vorschau: eingefahren", "Preview: retracted"),
  cbEHint: L2("Gedreht wird oben am Anschlag des Beins. Im Testflug klappt das Fahrwerk weich (mit der Einfahrzeit aus den Specs) in diese Lage. Die rechte Seite wird gespiegelt.", "The leg pivots at its top mount. In the test flight the gear folds smoothly into this pose (using the retract time from the specs). The right side is mirrored."),
  cbArt: L2("Antrieb", "Propulsion"), cbTurbine: L2("Turbine", "Turbofan"), cbProp2: L2("Propeller", "Propeller"), cbAnz: L2("Anzahl", "Count"),
  cbAnzHint: L2("Die Triebwerke werden neu an den Flügel gesetzt (Stellen mit x > 0 gespiegelt). Danach frei verschiebbar.", "Engines are re-placed on the wing (positions with x > 0 mirrored). Freely movable afterwards."),
  cbAnzHintP: L2("1 = vorne an der Nase, 2 oder 4 = an den Flügeln. Danach frei verschiebbar.", "1 = at the nose, 2 or 4 = on the wings. Freely movable afterwards."),
  cbPropBl: L2("Propeller", "Propeller"), cbPN: L2("Blätter", "Blades"), cbPD: L2("Durchmesser", "Diameter"), cbPBW: L2("Blatttiefe (× Radius)", "Blade chord (× radius)"), cbPTW: L2("Blatt-Anstellwinkel", "Blade pitch"),
  cbPSW: L2("Pfeilung der Spitze", "Tip sweep"), cbPSR: L2("Spinner-Radius (× Radius)", "Spinner radius (× radius)"), cbPSP: L2("Spinner-Länge", "Spinner length"), cbPDZ: L2("Abstand nach vorne", "Distance forward"),
  cbPC: L2("Farbe Blätter", "Blade colour"), cbPCS: L2("Farbe Spinner", "Spinner colour"), cbPGon: L2("Gondel anzeigen", "Show nacelle"), cbPTip: L2("Gelbe Spitzen", "Yellow tips"),
  cbPHint: L2("Die Gondel ist das Triebwerks-Netz (ohne Fan) und lässt sich hier modellieren. Ohne Gondel steht nur der Propeller frei an der Stelle.", "The nacelle is the engine mesh (without fan) and can be modelled here. Without nacelle only the propeller stands at the position."),
  cbSndProp: L2("Sound auf Preset Turboprop umgestellt.", "Sound switched to the turboprop preset."), cbSndFan: L2("Sound auf Preset Turbofan umgestellt.", "Sound switched to the turbofan preset."),
  cbEngs: L2("Triebwerke", "Engines"), cbEngN: L2("{n} Stück (Stellen mit x > 0 gespiegelt)", "{n} total (positions with x > 0 mirrored)"), cbEX: L2("Seitlich (x)", "Sideways (x)"), cbEY: L2("Höhe (y)", "Height (y)"), cbEZ: L2("Vor/zurück (z)", "Fore/aft (z)"),
  cbEAdd: L2("+ Triebwerk-Stelle", "+ Engine position"), cbEDel: L2("Stelle entfernen", "Remove position"), cbEPlace: L2("Triebwerk setzen (Klick auf den Boden)", "Place engine (click the ground)"),
  cbFan: L2("Fan (Triebwerk-Front)", "Fan (engine front)"), cbFanMake: L2("Fan erstellen", "Create fan"), cbFanDel: L2("Fan entfernen", "Remove fan"), cbFanPick: L2("Front-Fläche wählen", "Select front face"),
  cbFanHint: L2("Für den Fan die runde Front-Fläche des Triebwerks wählen (Flächen-Modus 3), z. B. mit „Front-Fläche wählen“. Er schaut immer nach vorne (+z).", "For the fan, select the round front face of the engine (face mode 3), e.g. with “Select front face”. It always faces forward (+z)."),
  cbFanInfo: L2("Der Fan ist der Felgen-Modifier aus dem Auto-Ersteller, um 90° gedreht: Die Fläche bleibt, Schaufeln, Nabe und Spinner kommen aus den Reglern.", "The fan is the rim modifier from the car creator, turned by 90°: the face stays, blades, hub and spinner come from the sliders."),
  cbFanNone: L2("Keine runde Front-Fläche gefunden. Tipp: die Vorderseite mit E nach innen extrudieren und mit S verkleinern.", "No round front face found. Tip: extrude the front face inwards with E and shrink it with S."),
  cbTdup: L2("Reifen duplizieren", "Duplicate tyre"), cbTdupOk: L2("Reifen kopiert. Die Kopie ist gewählt: mit Verschieben an die gewünschte Stelle setzen.", "Tyre copied. The copy is selected: move it into place."),
  cbPlace: L2("Reifen setzen (Klick auf den Boden)", "Place tyre (click the ground)"), cbF2R: L2("Vorne → hinten übernehmen", "Copy front → rear"), cbR2F: L2("Hinten → vorne übernehmen", "Copy rear → front"),
  cbArch: L2("Radhaus ausschneiden", "Cut wheel arches"), cbArchL: L2("Luft im Radhaus", "Wheel arch clearance"),
  cbHg: L2("Passt es in den Hangar?", "Does it fit the hangar?"), cbHg_klein: L2("Klein", "Small"), cbHg_mittel: L2("Mittel", "Medium"), cbHg_gross: L2("Groß", "Large"), cbHgJa: L2("Passt hinein", "It fits"), cbHgNein: L2("Passt nicht: {x}", "Doesn't fit: {x}"), cbHgB: L2("Spannweite", "span"), cbHgL: L2("Länge", "length"), cbHgH: L2("Höhe", "height"), cbHgT: L2("Gedrückt halten = nur solange zeigen, kurz klicken = an/aus", "Hold = show while pressed, short click = on/off"),
  cbView: L2("Ansicht", "View"), cbFront: L2("Vorne", "Front"), cbSide: L2("Seite", "Side"), cbTop: L2("Oben", "Top"), cbXray: L2("Röntgen", "X-ray"), cbRoad: L2("Landebahn", "Runway"),
  cbReset: L2("Teil neu (Grundform)", "New part (basic shape)"), cbResetQ: L2("Dieses Teil wirklich durch die Grundform ersetzen?", "Really replace this part with the basic shape?"),
  cbInfo: L2("Länge {l} · Spannweite {b} · Höhe {h} · Abstand Bug–Hauptfahrwerk {w} · {n} Triebwerke", "Length {l} · span {b} · height {h} · nose–main gear {w} · {n} engines"),
  cbRoadHint: L2("Weiße Linien: Landebahn, 45 m breit (Raster 10 m). Rotes Kreuz = Schwerpunkt (knapp vor dem Hauptfahrwerk). Fahrwerk ist hier ausgefahren und ungefedert.", "White lines: runway, 45 m wide (10 m grid). Red cross = centre of gravity (just ahead of the main gear). Gear is shown extended and unloaded."),
  cbStat: L2("1/2/3 Auswahlmodus · G verschieben · S skalieren · E extrudieren · Strg+R Loop Cut · X löschen · F Loch füllen · L Verbundene · T Teil unter der Maus wählen · Rechte Maus: drehen · Umschalt+rechte Maus: verschieben · Rad: Zoom", "1/2/3 select mode · G move · S scale · E extrude · Ctrl+R loop cut · X delete · F fill hole · L linked · T pick part under mouse · Right mouse: orbit · Shift+right mouse: pan · Wheel: zoom"),
  cbOpG: L2("Verschieben", "Move"), cbOpS: L2("Skalieren", "Scale"), cbOpE: L2("Extrudieren", "Extrude"), cbFree: L2("frei", "free"), cbNorm: L2("Normale", "normal"),
  cbOpHint: L2("Klick/Enter: fertig · Rechtsklick/Esc: abbrechen · X/Y/Z oder Mausrad ziehen: Achse", "Click/Enter: done · Right-click/Esc: cancel · X/Y/Z or MMB drag: axis"),
  cbLoopHint: L2("Loop Cut: auf eine Kante zeigen · Mausrad: Anzahl {n} · Klick: schneiden · Esc: abbrechen", "Loop cut: point at an edge · Wheel: count {n} · Click: cut · Esc: cancel"),
  cbSlide: L2("Schnitt verschieben · Klick: fertig · Esc: Mitte", "Slide the cut · Click: done · Esc: centre"),
  cbPlaceHint: L2("Klick auf den Boden setzt {a}. Esc: abbrechen", "Click the ground to place {a}. Esc: cancel"),
  cbRim: L2("Felge", "Rim"), cbRimMake: L2("Felge erstellen", "Create rim"), cbRimDel: L2("Felge entfernen", "Remove rim"), cbRimPick: L2("Felgenfläche wählen", "Select rim face"),
  cbRimHint: L2("Für eine Felge im Rad die runde Mittelfläche wählen (Flächen-Modus 3), z. B. mit „Felgenfläche wählen“.", "For a rim, select the round centre face of the wheel (face mode 3), e.g. with “Select rim face”."),
  cbRimInfo: L2("Die Felge ist ein Modifier auf dieser Fläche: Die Fläche bleibt, die Felge wird aus den Reglern erzeugt und passt sich ihrer Größe an.", "The rim is a modifier on this face: the face stays, the rim is generated from the sliders and follows its size."),
  cbRimNone: L2("Kein runde Mittelfläche gefunden. Tipp: die Seitenfläche des Rads mit E nach innen extrudieren und mit S verkleinern.", "No round centre face found. Tip: extrude the wheel's side face inwards with E and shrink it with S."),
  rs_speichen: L2("Speichen", "Spokes"), rs_doppel: L2("Doppelspeichen", "Split spokes"), rs_turbine: L2("Turbine", "Turbine"), rs_kreuz: L2("Kreuzspeichen", "Mesh"), rs_scheibe: L2("Scheibe", "Dish"),
  rn: L2("Anzahl", "Count"), rbw: L2("Breite", "Width"), rtp: L2("Verjüngung (außen)", "Taper (outer)"), rtw: L2("Schwung", "Twist"), rdp: L2("Schüssel-Tiefe", "Dish depth"), rth: L2("Speichendicke", "Spoke thickness"),
  rsp: L2("Spinner (Länge × Nabe)", "Spinner (length × hub)"), rspHint: L2("Runde, spitze Nabe wie bei Airliner-Triebwerken. 0 % = flach.", "Round, pointed hub like on airliner engines. 0 % = flat."),
  rhub: L2("Nabe", "Hub"), rlip: L2("Felgenhorn", "Lip"), rnuts: L2("Radmuttern", "Lug nuts"), rcap: L2("Nabenkappe", "Centre cap"), rbk: L2("Bremsscheibe", "Brake disc"),
  rc: L2("Felgenfarbe", "Rim colour"), rbg: L2("Felgenbett", "Rim barrel"), rrg: L2("Rauheit", "Roughness"), rmt: L2("Metall", "Metal"),
  cbNeedF: L2("Erst im Flächen-Modus (3) Flächen auswählen.", "Select faces in face mode (3) first."), cbNeedSel: L2("Erst etwas auswählen.", "Select something first."),
  ptH: L2("Klappen und Luftbremsen", "Flaps and airbrakes"), ptNewF: L2("+ Klappe", "+ Flap"), ptNewB: L2("+ Airbrake", "+ Airbrake"), ptNone: L2("Noch keine Teile. Neue Teile starten als flacher Kasten auf dem Flügel und werden mit allen Werkzeugen oben wie ein Flügel modelliert (links, rechts wird gespiegelt). Sie dürfen in den Flügel hineinragen.", "No parts yet. New parts start as a flat box on the wing and are modelled with all tools above like a wing (left side, right is mirrored). They may reach into the wing."),
  ptTyp: L2("Typ", "Type"), ptFlap: L2("Klappe", "Flap"), ptBrake: L2("Airbrake", "Airbrake"), ptTypW: L2("Typ wechseln", "Change type"),
  ptAx: L2("Drehachse (magenta Linie, Pfeil = positive Richtung)", "Rotation axis (magenta line, arrow = positive direction)"), ptZi: L2("Achse innen: vor/zurück (z)", "Axis inner end: forward/back (z)"), ptZo: L2("Achse außen: vor/zurück (z)", "Axis outer end: forward/back (z)"), ptYi: L2("Achse innen: Höhe (y)", "Axis inner end: height (y)"), ptYo: L2("Achse außen: Höhe (y)", "Axis outer end: height (y)"), ptAuto: L2("Achse automatisch (vordere Kante)", "Axis automatic (front edge)"),
  ptWin: L2("Winkel je Stufe", "Angle per stage"), ptWinF: L2("Positiv = Hinterkante nach unten.", "Positive = trailing edge down."), ptWinB: L2("Positiv = Hinterkante nach oben.", "Positive = trailing edge up."), ptStufe: L2("Stufe", "Stage"),
  ptVor: L2("Vorschau", "Preview"), ptVorF: L2("Klappenhebel", "Flap lever"), ptVorB: L2("Luftbremsen-Hebel", "Airbrake lever"), ptDel: L2("Teil löschen", "Delete part"), ptDup: L2("Duplizieren", "Duplicate"), ptCopy: L2("Kopie", "copy"),
  ptAxHint: L2("Nur das Teil ist sichtbar. Lege die Drehachse fest (magenta Linie) und prüfe sie mit dem Vorschau-Hebel oben. „Achse bestätigen“ blendet das Flugzeug wieder ein und sperrt die Achse: Sie wandert dann mit, wenn du das Teil verschiebst oder skalierst.", "Only the part is visible. Set the rotation axis (magenta line) and check it with the preview lever above. “Confirm axis” shows the aircraft again and locks the axis: it then moves along when you move or scale the part."),
  ptFest: L2("Achse bestätigen", "Confirm axis"), ptEdit: L2("Achse bearbeiten", "Edit axis"), ptLocked: L2("Achse ist gesperrt und wandert mit dem Teil.", "Axis is locked and moves with the part."), ptNotLocked: L2("Achse ist nicht an das Teil gebunden. „Achse bearbeiten“ und bestätigen, damit sie mitwandert.", "Axis is not tied to the part. Use “Edit axis” and confirm so that it moves along."),
  ptAngle: L2("Winkel", "angle"), ptSlide: L2("Verschiebung nach hinten", "slide backwards"), ptSlHint: L2("Die Verschiebung fährt das Teil zusätzlich nach hinten (+) oder vorne (−), zum Beispiel für Fowler-Klappen. Die Stufe 0 ist die eingefahrene Lage.", "The slide also moves the part backwards (+) or forwards (−), for example for Fowler flaps. Stage 0 is the retracted position."),
  ptReset: L2("Teil zurücksetzen", "Reset part"),
  /* v0.29: Steuerklappen, aufklappbare Abschnitte, Teil-Fenster */
  ptH2: L2("Bewegliche Teile", "Moving parts"), ptAil: L2("Querruder", "Aileron"), ptElev: L2("Höhenruder", "Elevator"), ptNewA: L2("+ Querruder", "+ Aileron"), ptNewE: L2("+ Höhenruder", "+ Elevator"),
  ptGrF: L2("Klappen", "Flaps"), ptGrB: L2("Luftbremsen", "Airbrakes"), ptGrA: L2("Querruder (Rollen)", "Ailerons (roll)"), ptGrE: L2("Höhenruder (Nicken)", "Elevators (pitch)"), ptLeer: L2("noch keins", "none yet"),
  ptVorA: L2("Querruder-Vorschau (Rollen)", "Aileron preview (roll)"), ptVorE: L2("Höhenruder-Vorschau (Nicken)", "Elevator preview (pitch)"), ptLinks: L2("links", "left"), ptRechts: L2("rechts", "right"), ptHoch: L2("Nase hoch", "nose up"), ptRunter: L2("Nase runter", "nose down"),
  ptUp: L2("Ausschlag nach oben", "Deflection up"), ptDown: L2("Ausschlag nach unten", "Deflection down"), ptWinC: L2("Hinterkante. Im Flug folgt das Ruder der Steuerung (auch Fly-by-Wire und Autopilot): Querruder links und rechts gegenläufig, Höhenruder beide gleich. Querruder biegen mit dem Flügel, Höhenruder nicht.", "Trailing edge. In flight the surface follows the controls (incl. fly-by-wire and autopilot): ailerons left and right opposite, elevators both the same. Ailerons bend with the wing, elevators don't."),
  ptMax: L2("Größte Ausschläge", "Maximum deflections"), ptPop: L2("Teil", "Part"), ptClose: L2("Schließen", "Close"), ptOpenHint: L2("Ein Teil anklicken öffnet seine Einstellungen in einem eigenen Fenster.", "Click a part to open its settings in its own window."),
  /* v0.39.5: Flaptracks */
  ptTrack: L2("Flaptrack", "Flap track"), ptGrK: L2("Flaptracks", "Flap tracks"), ptNewK: L2("+ Flaptrack", "+ Flap track"), tkB: L2("Verbindung", "Connection"),
  tkFest: L2("Fest am Flügel. Bewegt sich nicht mit den Klappen.", "Fixed to the wing. Does not move with the flaps."), tkAn: L2("Klebt an {k} und macht jede Bewegung mit.", "Stuck to {k} and follows every movement."),
  tkVerb: L2("Mit Klappe verbinden", "Connect to a flap"), tkAndere: L2("Andere Klappe", "Other flap"), tkLoes: L2("Verbindung lösen", "Disconnect"), tkAbbr: L2("Abbrechen", "Cancel"),
  tkWahl: L2("Klicke jetzt im Bild auf die Klappe (türkis) oder wähle sie hier:", "Now click the flap in the picture (turquoise) or pick it here:"), tkDran: L2("Verbunden mit {k}. Mit der Klappen-Vorschau kannst du es testen.", "Connected to {k}. Use the flap preview to test it."),
  tkKeine: L2("Es gibt noch keine Klappe. Lege zuerst eine Klappe an.", "There is no flap yet. Add a flap first."),
  tkX: L2("Position entlang der Spannweite", "Position along the span"), tkLos: L2("{n} Flaptrack(s) sitzen jetzt fest am Flügel.", "{n} flap track(s) are now fixed to the wing."),
  /* v0.39.4: Tailerons, Ansicht im Bild */
  ptTail: L2("Taileron", "Taileron"), ptNewT: L2("+ Taileron", "+ Taileron"), ptGrT: L2("Tailerons (Nicken + Rollen)", "Tailerons (pitch + roll)"), ptMix: L2("Roll-Anteil", "Roll share"),
  ptWinT: L2("Hinterkante. Beim Nicken drehen beide Seiten gleich, beim Rollen gegenläufig (wie bei Kampfjets). Der Roll-Anteil sagt, wie viel vom Ausschlag beim vollen Rollen benutzt wird.", "Trailing edge. In pitch both sides turn the same way, in roll they turn opposite (like on fighter jets). The roll share sets how much of the deflection full roll uses."),
  ptTailT: L2("Das Höhenleitwerk dreht jetzt als Ganzes. Vorhandene Höhenruder sind mit eingebaut. Löschen setzt es wieder fest ans Leitwerk.", "The whole horizontal tail now rotates. Existing elevators were built in. Deleting it fixes it to the tail again."),
  cbPersp: L2("3D", "3D"), cbBack: L2("Hinten", "Back"), cbViewT: L2("Ansicht: Blickrichtung, Röntgen, Landebahn", "View: direction, X-ray, runway"),
  /* v0.38: Seitenruder */
  ptRud: L2("Seitenruder", "Rudder"), ptNewR: L2("+ Seitenruder", "+ Rudder"), ptGrR: L2("Seitenruder (Gieren)", "Rudders (yaw)"), ptVorR: L2("Seitenruder-Vorschau (Gieren)", "Rudder preview (yaw)"), ptNL: L2("Nase links", "nose left"), ptNR: L2("Nase rechts", "nose right"),
  ptLi: L2("Ausschlag nach links", "Deflection to the left"), ptRe: L2("Ausschlag nach rechts", "Deflection to the right"),
  ptWinR: L2("Hinterkante. Im Flug folgt das Seitenruder den Pedalen (Q/E) und dem Kurshalten. Ruder nach rechts = Nase nach rechts.", "Trailing edge. In flight the rudder follows the pedals (Q/E) and the track hold. Rudder to the right = nose to the right."),
  ptZu: L2("Achse unten: vor/zurück (z)", "Axis lower end: forward/back (z)"), ptZob: L2("Achse oben: vor/zurück (z)", "Axis upper end: forward/back (z)"), ptYu: L2("Achse unten: Höhe (y)", "Axis lower end: height (y)"), ptYob: L2("Achse oben: Höhe (y)", "Axis upper end: height (y)"), ptXu: L2("Achse unten: seitlich (x)", "Axis lower end: sideways (x)"), ptXob: L2("Achse oben: seitlich (x)", "Axis upper end: sideways (x)"),
  secPart: L2("Bauteil", "Component"), secTools: L2("Auswahl und Werkzeuge", "Selection and tools"), secHelp: L2("Gleiten und Proportional", "Glide and proportional"), secAntrieb: L2("Antrieb", "Propulsion"),
  /* v0.30: Fenster und Türen */
  ftH: L2("Fenster und Türen", "Windows and doors"), ftFen: L2("Fensterreihen", "Window rows"), ftTuer: L2("Türen", "Doors"), ftNewF: L2("+ Fensterreihe", "+ Window row"), ftNewT: L2("+ Tür-Reihe", "+ Door row"),
  ftReihe: L2("Reihe {i} · {n}×", "Row {i} · {n}×"), ftHint: L2("Wie der Array-Modifier in Blender: Anzahl, Startstelle und Abstand. Jede Öffnung schneidet ein Loch in den Rumpf (Boolean, beide Seiten). Türen haben Vorrang: Fenster zu nah an einer Tür entfallen. Eine Reihe anklicken zeigt ihre Einstellungen.", "Like the array modifier in Blender: count, start position and spacing. Each opening cuts a hole into the fuselage (boolean, both sides). Doors take priority: windows too close to a door are skipped. Click a row to show its settings."),
  ftStat: L2("{f} Fenster · {t} Türen je Seite", "{f} windows · {t} doors per side"), ftWeg: L2("{n} Fenster wegen Türen ausgelassen", "{n} windows skipped because of doors"), ftFehl: L2("{n} Öffnungen liegen nicht ganz auf der Rumpfseite und fehlen", "{n} openings are not fully on the fuselage side and are missing"),
  ftTyp: L2("Typ", "Type"), ftStil: L2("Stil", "Style"), ftN: L2("Anzahl (Array)", "Count (array)"), ftZ: L2("Erste Öffnung: vor/zurück (z)", "First opening: fore/aft (z)"), ftDZ: L2("Abstand (nach hinten)", "Spacing (towards the tail)"),
  ftY: L2("Höhe der Mitte (y)", "Height of centre (y)"), ftW: L2("Breite", "Width"), ftHh: L2("Höhe", "Height"), ftR: L2("Rundung der Ecken", "Corner rounding"), ftD: L2("Tiefe des Schnitts", "Cut depth"), ftGap: L2("Abstand zu Türen", "Gap to doors"),
  ftDup: L2("Duplizieren", "Duplicate"), ftDel: L2("Reihe löschen", "Delete row"), ftTFen: L2("Fenster in der Tür", "Window in the door"),
  ftAn: L2("Tür-Animation", "Door animation"), ftS1: L2("Schritt 1: nach außen", "Step 1: outwards"), ftO: L2("Nach außen", "Outwards"), ftU: L2("Nach oben", "Upwards"), ftT1: L2("Dauer Schritt 1", "Duration step 1"),
  ftS2: L2("Schritt 2: schieben und drehen", "Step 2: slide and rotate"), ftSch: L2("Schieben", "Slide"), ftDr: L2("Drehen um das Gelenk", "Rotate around the hinge"), ftSl: L2("Längs (+ nach vorne)", "Lengthwise (+ forward)"), ftSa: L2("Nach außen", "Outwards"), ftSh: L2("Nach oben", "Upwards"), ftPar: L2("Nur schieben, wie beim Airliner", "Slide only, like an airliner"), ftHg: L2("Gelenk", "Hinge"), ftHgV: L2("vorne", "front"), ftHgH: L2("hinten", "rear"), ftHx: L2("Gelenk: Abstand nach außen", "Hinge: distance outwards"), ftHz: L2("Gelenk: über die Türkante hinaus", "Hinge: beyond the door edge"),
  ftWk: L2("Winkel", "Angle"), ftT2: L2("Dauer Schritt 2", "Duration step 2"), ftAnHint: L2("Eine Airliner-Tür hat Tiefe und kann nicht direkt schräg drehen: Schritt 1 schiebt sie aus dem Rumpf, Schritt 2 schiebt sie am Rumpf entlang, dreht sie um das Gelenk (magenta Linie) oder beides zugleich. Im Testflug öffnet und schließt T alle Türen (nur im Stand).", "An airliner door has depth and can't swing straight away: step 1 pushes it out of the fuselage, step 2 slides it along the fuselage, swings it around the hinge (magenta line) or both at once. In the test flight T opens and closes all doors (only when stopped)."),
  ftVor: L2("Vorschau Türen", "Door preview"), ftZu: L2("Zu", "Closed"), ftNach1: L2("Nach Schritt 1", "After step 1"), ftOffen: L2("Offen", "Open"),
  brkH: L2("Sollbruchstellen", "Break points"), brkV: L2("Rumpf bricht vorne bei (z)", "Fuselage breaks at front (z)"), brkHi: L2("Rumpf bricht hinten bei (z)", "Fuselage breaks at rear (z)"), brkAuto: L2("Automatisch (an Loop Cuts)", "Automatic (at loop cuts)"),
  brkHint: L2("Rote Rahmen: hier reißt der Rumpf bei einem Unfall in Bug, Mitte und Heck. Automatisch: vor der Flügel-Vorderkante und hinter der Hinterkante, eingerastet an Loop Cuts.", "Red frames: this is where the fuselage tears into nose, centre and tail in an accident. Automatic: ahead of the wing leading edge and behind the trailing edge, snapped to loop cuts."),
  brkW: L2("Reißstellen je Seite: {x}", "Tear lines per side: {x}"), brkWHint: L2("Rote Rahmen: hier kann der Flügel bei einem Unfall reißen – an den Loop Cuts nahe 38 %, 66 % und 86 % der Spannweite. Mehr Loop Cuts = genauer platzierte Bruchstellen.", "Red frames: this is where the wing can tear in an accident – at the loop cuts near 38 %, 66 % and 86 % of the span. More loop cuts = more precisely placed tear lines."),
  /* v0.44: Rumpfteile und Parents */
  rtH: L2("Rumpfteile", "Fuselage parts"), rtNeu: L2("Neues Teil", "New part"), rtForm_quader: L2("Quader", "Box"), rtForm_zylinder: L2("Zylinder", "Cylinder"), rtForm_halb: L2("Verkleidung", "Fairing"), rtForm_tropfen: L2("Tropfen", "Teardrop"), rtForm_kuppel: L2("Kuppel", "Dome"),
  rtMitte: L2("Mittig", "Centred"), rtSeite: L2("Links und rechts", "Left and right"), rtHint: L2("Feste Körper am Rumpf, zum Beispiel Verkleidungen, Fahrwerkswannen oder Antennen. Jedes Teil lässt sich einzeln wählen, verschieben und formen. Im Flug gehören sie zum Rumpf.", "Solid bodies on the fuselage, such as fairings, gear pods or antennas. Each part can be selected, moved and shaped on its own. In flight they belong to the fuselage."),
  rtLos: L2("Lose Körper abtrennen", "Split loose bodies"), rtLosN: L2("{n} Körper sind jetzt eigene Rumpfteile.", "{n} bodies are now separate fuselage parts."), rtLos0: L2("Hier gibt es keine losen Körper.", "There are no loose bodies here."), rtSel: L2("Auswahl abtrennen", "Split selection"), rtSelOk: L2("Die Auswahl ist jetzt das Rumpfteil „{n}“.", "The selection is now the fuselage part “{n}”."), rtSelN: L2("Erst Flächen im Rumpf wählen (nicht alle), dann abtrennen.", "First select faces of the fuselage (not all), then split."), rtEin: L2("Fest in den Rumpf einbauen", "Merge into the fuselage"), rtEinQ: L2("Dieses Teil fest in den Rumpf einbauen? Danach ist es nicht mehr einzeln in der Liste.", "Merge this part into the fuselage? It will no longer be listed separately."),
  ptBody: L2("Rumpfteil", "Fuselage part"), ptName: L2("Name", "Name"), cbLink: L2("Verbundene", "Linked"), cbLinkN: L2("Erst eine Fläche, Kante oder einen Punkt wählen, dann L.", "First select a face, edge or vertex, then L."),
  paRest: L2("alles, was daran hängt, Fenster, Türen und Fahrwerk (Räder bleiben am Boden)", "everything attached to them, windows, doors and landing gear (wheels stay on the ground)"),
  paH: L2("Parent", "Parent"), paAn: L2("Hängt an", "Attached to"), paStd: L2("Standard: {n}", "Default: {n}"), paNix: L2("nichts (bleibt stehen)", "nothing (stays put)"), paKl: L2("Klebt an {k} (siehe Verbindung)", "Stuck to {k} (see connection)"), paKi: L2("Bewegt sich mit", "Moves along"), paKi0: L2("An diesem Teil hängt nichts.", "Nothing is attached to this part."), paMit: L2("Angehängte Teile mitbewegen", "Move attached parts along"),
  paGanz: L2("Ganzes Teil verschieben", "Move whole part"), paGanzS: L2("Ganzes Teil skalieren", "Scale whole part"), paHint: L2("Verschiebst oder skalierst du das ganze Teil (A = alles wählen, dann G oder S), gehen alle angehängten Teile samt Drehachsen mit. Bei einzelnen Punkten oder Flächen bleiben sie stehen. Am Rumpf hängt das ganze Flugzeug: Rumpf anheben hebt alles an.", "When you move or scale the whole part (A = select all, then G or S), all attached parts follow, including their axes. When you move single vertices or faces they stay put. The whole aircraft hangs on the fuselage: raising the fuselage raises everything."), paEng: L2("Triebwerk {i}", "Engine {i}"),
  /* v0.45: Fahrwerksklappen */
  lkH: L2("Fahrwerksklappen", "Gear doors"), lkNeu: L2("+ Neue Fahrwerksklappe", "+ New gear door"), lkHint: L2("Klappen, die sich öffnen, damit das Fahrwerk nicht durch die Hülle geht. Du markierst die Flächen und danach die Kante fürs Scharnier, die rechte Seite wird gespiegelt.", "Doors that open so the landing gear doesn't pass through the skin. Mark the faces, then the hinge edge, the right side is mirrored."), lkPlay: L2("▶ Ein- und Ausfahren zeigen", "▶ Show retract and extend"), lkStop: L2("■ Anhalten", "■ Stop"),
  lkW: L2("Neue Fahrwerksklappe", "New gear door"), lkW2: L2("Scharnier ändern", "Change hinge"), lkS1: L2("1. Flächen markieren", "1. Mark the faces"), lkS1T: L2("Klicke die Flächen an, die sich öffnen sollen. Nochmal klicken nimmt eine wieder weg. Rumpf, Rumpfteile und Flügel gehen. Sind die Flächen zu groß, schneide sie vorher mit Loop Cut (Strg+R) passend.", "Click the faces that should open. Click again to remove one. Fuselage, fuselage parts and wing all work. If the faces are too large, cut them to size with loop cuts (Ctrl+R) first."), lkS2: L2("2. Scharnier wählen", "2. Choose the hinge"), lkS2T: L2("Klicke eine türkise Randkante an, dort sitzt das Scharnier (magenta). Gerade Nachbarkanten gehen mit, mit Umschalt nimmst du weitere dazu.", "Click a turquoise edge, that is where the hinge sits (magenta). Straight neighbouring edges are included, hold Shift to add more."),
  lkN1: L2("{n} Flächen gewählt", "{n} faces selected"), lkN2: L2("{n} Kanten gewählt", "{n} edges selected"), lkWeiter: L2("Flächen bestätigen (Enter)", "Confirm faces (Enter)"), lkFertig: L2("Scharnier bestätigen (Enter)", "Confirm hinge (Enter)"), lkZur: L2("Zurück", "Back"), lkAb: L2("Abbrechen", "Cancel"), lkNo1: L2("Markiere zuerst mindestens eine Fläche.", "Mark at least one face first."), lkNo1b: L2("Das ist das ganze Bauteil. Markiere nur die Flächen der Klappe.", "That is the whole component. Mark only the faces of the door."), lkNo2: L2("Klicke zuerst eine türkise Randkante an.", "Click a turquoise edge first."), lkWechsel: L2("Eine Klappe gehört zu einem Bauteil. Die Auswahl beginnt jetzt bei diesem Bauteil neu.", "A door belongs to one component. The selection now starts again on this component."), lkOk: L2("„{n}“ ist fertig. Stelle jetzt Winkel und Zeit ein.", "“{n}” is ready. Now set angle and time."),
  lkWi: L2("Öffnungswinkel", "Opening angle"), lkZt: L2("Zeit zum Öffnen", "Opening time"), lkSch: L2("Tiefe des Schachts dahinter", "Depth of the well behind it"), lkSchH: L2("Der Schacht ist der dunkle Raum hinter der Klappe. 0 = du schaust in die Hülle.", "The well is the dark space behind the door. 0 = you look into the hull."), lkUm: L2("Andere Richtung", "Other direction"), lkHin: L2("Scharnier neu wählen", "Choose hinge again"), lkWeg: L2("Klappe auflösen", "Remove door"), lkZu0: L2("Bleibt offen", "Stays open"), lkZu1: L2("Schließt wieder", "Closes again"), lkZuT: L2("Wenn das Fahrwerk draußen ist", "When the gear is down"), lkVor: L2("Vorschau: offen", "Preview: open"), lkAblauf: L2("Beim Ein- und Ausfahren öffnen zuerst alle Klappen, dann bewegt sich das Fahrwerk.", "When retracting or extending, all doors open first, then the gear moves."),
  fxH: L2("Flügelbiegung", "Wing flex"), fxN: L2("{n} Biegepunkte", "{n} hinges"),
  fxHint: L2("Der Flügel bleibt ein Netz, wird aber an den Biegepunkten in Abschnitte geteilt. Jeder Punkt hat eine größte Biegung und eine Material-Stärke. Mit mehr Loop Cuts als Biegepunkten wird die Biegekurve feiner. Nur Optik: Die Biegung kommt aus Auftrieb, Gewicht, Triebwerken und Kerosin und wirkt nicht auf den Flug.", "The wing stays one mesh but is split into sections at the hinges. Each hinge has a maximum bend and a material strength. More loop cuts as hinges give a finer bend curve. Visual only: the bend comes from lift, weight, engines and fuel and does not affect flight."),
  fxAdd: L2("Biegepunkt an Auswahl", "Hinge at selection"), fxLoop: L2("Alle Loop Cuts übernehmen", "Use all loop cuts"), fxAuto: L2("Werte automatisch verteilen", "Distribute values automatically"), fxDel: L2("Biegepunkt entfernen", "Remove hinge"), fxClear: L2("Alle entfernen", "Remove all"),
  fxX: L2("Abstand von der Mitte", "Distance from centre"), fxDeg: L2("Größte Biegung (Auslegungslast)", "Maximum bend (design load)"), fxSt: L2("Material-Stärke (100 % steif, 0 % sehr weich)", "Material strength (100 % stiff, 0 % very soft)"),
  fxVor: L2("Vorschau", "Preview"), fxVOff: L2("Aus", "Off"), fxVBoden: L2("Boden", "Ground"), fxV1: L2("Flug 1 g", "Flight 1 g"), fxV25: L2("2,5 g", "2.5 g"), fxVm1: L2("−1 g", "−1 g"),
  fxNeedSel: L2("Erst im Flügel einen Loop Cut (Punkte oder Kanten) auswählen, oder „Alle Loop Cuts übernehmen“ drücken.", "Select a loop cut (vertices or edges) on the wing first, or press “Use all loop cuts”."),
  fxNone: L2("Keine Loop Cuts im Flügel gefunden. Mit Strg+R Schnitte quer zur Spannweite setzen.", "No loop cuts found on the wing. Use Ctrl+R to cut across the span."), fxDoppelt: L2("An dieser Stelle gibt es schon einen Biegepunkt.", "There is already a hinge here.")
});

const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)], AXC = [0xE8503A, 0x7FB04A, 0x4A86D8], AXN = ["X", "Y", "Z"];
// Nächster Punkt auf einem Dreieck (Ericson, Real-Time Collision Detection)
function naechsterPunkt(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], at = (u, v, w, s0, t0) => [u[0] + v[0] * s0 + w[0] * t0, u[1] + v[1] * s0 + w[1] * t0, u[2] + v[2] * s0 + w[2] * t0];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a.slice();
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b.slice();
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(a, ab, ac, d1 / (d1 - d3), 0);
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c.slice();
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(a, ab, ac, 0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const dn = 1 / (va + vb + vc); return at(a, ab, ac, vb * dn, vc * dn);
}
const BAHN = { w: 45, L: 120 };   // Landebahn-Ausschnitt als Hilfslinien (45 m breit)

export class Bau {
  constructor(ed) {
    this.ed = ed; this.eng = ed.eng; this.g = new THREE.Group(); ed.stage.add(this.g);
    this.ziel = "body"; this.engI = 0; this.modus = 3; this.sel = new Set(); this.op = null; this.undoS = []; this.redoS = []; this.xray = false; this.road = true;
    this.gleiten = !!(store.get(KEYS.ui, {}).gleiten); this.ansAuf = store.get(KEYS.ui, {}).ceAns === true; this.blick = "persp"; this.einVor = 0; this.flexSel = 0; this.flexVor = "aus"; this.fx = null; this.vorF = 0; this.vorB = 0; this.vorA = 0; this.vorE = 0; this.vorR = 0; this.secAuf = Object.assign({ luken: true, rteile: true, parent: true, parts: true, fentuer: true, tools: true, face: true, comp: true, antrieb: true, engs: true, rim: true, flex: true, ein: true, wheelsG: true }, (store.get(KEYS.ui, {}) || {}).cbSec || {}); this.teilObjs = []; this.achsMod = false; this.ftSel = null; this.vorT = 0; this.tuerObjs = []; this.mitKinder = store.get(KEYS.ui, {}).ceKind !== false; this.rtSeite = false; this.lkW = null; this.vorL = 1; this.lkLauf = null; this.beine = [];   /* achsMod: Achse festlegen, nur das Teil sichtbar (v0.22.1) */   /* v0.12: auf der Oberfläche gleiten, Vorschau Einfahren */
    { const u = store.get(KEYS.ui, {}).prop || {}; this.prop = !!u.on; this.propR = clamp(+u.r || 3, 0.05, 30); this.propH = clamp(u.h == null ? 0.2 : +u.h, 0, 1); }   // Proportional Editing (v0.11)
    this.propRing = null;
    this.cam = { yaw: 0.85, pitch: 0.32, dist: 62, t: new THREE.Vector3(0, 3, 0) };
    this.ray = new THREE.Raycaster(); this.mouse = { x: 0, y: 0 }; this.csgMs = 0;
    this.solid = new THREE.Group(); this.cage = new THREE.Group(); this.helpG = new THREE.Group(); this.g.add(this.solid, this.cage, this.helpG);
    { const P = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; P.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0)); }   // Kreis des Einflussbereichs (zeigt immer zur Kamera)
      this.propRing = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), new THREE.LineBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.75, depthTest: false })); this.propRing.renderOrder = 20; this.propRing.visible = false; this.g.add(this.propRing); }
    this.strasse(); this.rebuild();
  }
  get d() { return this.ed.d; }
  reset() { this.lkW = null; this.lkLauf = null; this.cancel(); this.achsMod = false; this.tkWahl = false; this.sel = new Set(); this.undoS = []; this.redoS = []; this.ziel = "body"; this.engI = 0; this.rebuild(); }
  get m() { return this.d.mdl; }
  get istTeil() { return /^pt\d+$/.test(this.ziel); }   /* Klappe oder Luftbremse (v0.22): ziel "pt0", "pt1", … */
  get achsNur() { return !!(this.achsMod && this.istTeil && this.teil && this.teil.t !== "track" && this.teil.t !== "body"); }
  achseBestaetigen() { const q = this.teil; if (q) achseFest(q); this.achsMod = false; }
  get teil() { return this.istTeil ? teile(this.m)[+this.ziel.slice(2)] || null : null; }
  zielMesh(o) { return this.istTeil ? (o.parts || [])[+this.ziel.slice(2)] : o[this.ziel]; }
  get mesh() { if (this.istTeil) { const q = this.teil; if (q) return q; this.ziel = "wing"; } return this.m[this.ziel]; }
  get mirror() { return this.istTeil || this.ziel === "body" || this.ziel === "wing" || this.ziel === "htail" || this.ziel === "vtail"; }
  off() {
    if (this.mirror) return [0, 0, 0];
    if (this.ziel === "eng") { const e = this.m.engs[clamp(this.engI, 0, this.m.engs.length - 1)]; return e ? e.slice() : [0, 0, 0]; }
    const w = this.ziel === "tf" ? this.m.wf : this.m.wr, R = reifenMass(this.mesh).R; return [this.ziel === "tf" && w[0] <= ENG_X ? 0 : w[0], R, w[1]];
  }
  /* Felgen-/Fan-Fläche: Räder wie im Auto-Ersteller, Triebwerk um 90° gedreht (Front in Ebene z = konstant) */
  istRim(M, f) { return this.ziel === "eng" ? istFanFlaeche(M, f) : istFelgenFlaeche(M, f); }
  W(i, o) { const p = this.mesh.p[i]; o = o || this.off(); return new THREE.Vector3(p[0] + o[0], p[1] + o[1], p[2] + o[2]); }
  dispose() { this.clear(this.solid); this.clear(this.cage); this.clear(this.helpG); this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.ed.stage.remove(this.g); }
  clear(gr) { while (gr.children.length) { const o = gr.children.pop(); o.traverse((x) => { if (x.geometry) x.geometry.dispose(); const ms = Array.isArray(x.material) ? x.material : x.material ? [x.material] : []; ms.forEach((mm) => mm.dispose()); }); } }
  // ---------- Hilfslinien: Straße, Mitte, Raster ----------
  strasse() {
    const g = this.roadG = new THREE.Group(), lm = new THREE.LineBasicMaterial({ color: 0xF2F0EA, transparent: true, opacity: 0.85 }), pts = [], L = BAHN.L, hw = BAHN.w / 2;
    [-hw, hw].forEach((x) => pts.push(x, 0.01, -L, x, 0.01, L));
    for (let z = -L; z < L; z += 30) pts.push(0, 0.01, z, 0, 0.01, z + 18);
    const gl = new THREE.BufferGeometry(); gl.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); g.add(new THREE.LineSegments(gl, lm));
    const grid = new THREE.GridHelper(120, 12, 0x6A7275, 0x535B5E); grid.position.y = 0.005; grid.material.transparent = true; grid.material.opacity = 0.35; g.add(grid);
    const cx = []; cx.push(-0.8, 0.02, 0, 0.8, 0.02, 0, 0, 0.02, -0.8, 0, 0.02, 0.8); const gc = new THREE.BufferGeometry(); gc.setAttribute("position", new THREE.Float32BufferAttribute(cx, 3));
    this.cross = new THREE.LineSegments(gc, new THREE.LineBasicMaterial({ color: 0xED6A5E })); g.add(this.cross);
    this.g.add(g);
  }
  // ---------- Neu aufbauen: Modell (mit Radhaus-Schnitt), Käfig, Auswahl ----------
  rebuild(schnell) {
    this.clear(this.solid); const m = this.m, rn = this.eng.renderer;
    const add = (G, x, y, z) => { G.mats.forEach((mm) => { mm.side = THREE.DoubleSide; mm.polygonOffset = true; mm.polygonOffsetFactor = 1; mm.polygonOffsetUnits = 1; if (this.xray) { mm.transparent = true; mm.opacity = 0.35; mm.depthWrite = false; } }); const o = new THREE.Mesh(G.geo, G.mats); o.position.set(x, y, z); o.castShadow = !this.xray; o.receiveShadow = true; this.solid.add(o); return o; };
    /* seit v0.13 glatt schattiert wie im Spiel (runde Teile glatt, Kanten über 35° scharf) */
    const nur = this.achsNur, fx = this.fx = !nur && flexHinges(m).length ? new Flex(this.d) : null;   /* Flügelbiegung (v0.21): Vorschau mit dem gleichen Shader wie im Spiel */
    const fo = !nur && hatOeffnungen(m) ? rumpfMitOeffnungen(m) : null; this.ftInfo = fo;   /* v0.30: Rumpf mit Fenstern und Türen (Boolean), Türen als eigene Teile */
    if (!nur) ["body", "wing", "htail", "vtail"].forEach((k) => { const G = k === "body" && fo ? glatt(geoAus(fo.tris, rn)) : glatt(bodyGeo({ body: m[k], archOn: false }, rn)); if (k === "wing" && fx) G.mats.forEach((mm) => fx.patch(mm, false)); const o = add(G, 0, 0, 0); o.userData.ziel = k; if (k === "wing" && fx) o.customDepthMaterial = fx.tiefe(); });
    this.teilObjs = [];   /* Klappen und Luftbremsen (v0.22): gleiche Shader wie im Spiel, Drehung über Vorschau-Regler */
    teile(m).forEach((q, qi) => { if (nur && q !== this.teil) return; const an = new TeilAnim(q, fx && amFluegel(q) ? fx.uni : null, klappeVon(m, q)), G = glatt(bodyGeo({ body: teilNetz(q), archOn: false }, rn)); G.mats.forEach((mm) => an.patch(mm, false)); const o = add(G, 0, 0, 0); o.userData.ziel = "pt" + qi; o.customDepthMaterial = an.tiefe(); this.teilObjs.push(an); });
    if (!nur) luken(m).forEach((q) => { const N = schachtNetz(q); if (!N) return; const G = bodyGeo({ body: N, archOn: false }, rn); if (fx && amFluegel(q)) G.mats.forEach((mm) => fx.patch(mm, false)); add(G, 0, 0, 0); });   /* Schächte der Fahrwerksklappen (v0.45) */
    this.tuerObjs = [];
    if (fo) fo.tueren.forEach((D) => [false, true].forEach((sx) => { const n = new THREE.Group(); this.solid.add(n); const o = add(glatt(geoAus(tuerTris(D, sx), rn)), 0, 0, 0); this.solid.remove(o); n.add(o); this.tuerObjs.push({ node: n, D: D, sx: sx }); }));
    this.tuerVorschau();
    if (nur) { this.teileVorschau(); this.camMark(); this.kaefig(); return; }   /* Achse festlegen: nur das Teil zeigen */
    const eg = [null, null], pg = [null, null], prop = istProp(m), pr = propParams(m), po = propOffset(m);
    alleTriebwerke(m).forEach((e) => {
      const k = e.sx ? 1 : 0;
      if (!prop || pr.gondel || this.ziel === "eng") { if (!eg[k]) eg[k] = glatt(triebwerkGeo(m.eng, rn, e.sx, prop)); const o = add(eg[k], e.p[0], e.p[1], e.p[2]); o.userData.ziel = "eng"; o.userData.engI = e.i; if (prop && !pr.gondel) o.visible = false; if (fx) fx.anhaengen(o, e.p[0]); }
      if (prop) { if (!pg[k]) pg[k] = propGeo(pr, rn, e.sx); const pn = propNode(pg[k], pr, e.sx, [e.p[0] + po[0], e.p[1] + po[1], e.p[2] + po[2]], this.solid); pn.rotor.rotation.z = 0.3; if (fx) fx.anhaengen(pn.node, e.p[0]); }   /* Propeller (seit v0.14) */
    });
    this.beine = []; const tg = {}, leg = this.legGeo || (this.legGeo = beinGeo());
    alleBeine(m).forEach((b) => {   /* Bein als Gruppe am Anschlag: so zeigt die Vorschau die eingestellte eingefahrene Lage */
      const key = b.k + (b.sx ? 1 : 0); if (!tg[key]) tg[key] = tireGeo(m[b.k], rn, b.sx);
      const sx = b.sx && !(b.nose && Math.abs(b.x) < ENG_X), P = beinLage(einfahrLage(m, b.nose), sx, this.einVor);
      const node = new THREE.Group(); node.position.set(b.x + P.d[0], m.gy + P.d[1], b.z + P.d[2]); node.quaternion.copy(P.q); node.visible = !P.hide || this.einVor < 0.999; this.solid.add(node);
      const len = Math.max(0.05, m.gy - b.R), s = new THREE.Mesh(leg, BEIN_MAT); s.position.x = b.nose && Math.abs(b.x) < ENG_X ? 0 : b.sx ? b.hw * 0.9 : -b.hw * 0.9; s.scale.y = len; if (m.bd > 0) s.scale.x = s.scale.z = m.bd; if (m.fest && !b.nose) s.visible = false; s.castShadow = !this.xray; node.add(s);
      const w = add(tg[key], 0, -len, 0); this.solid.remove(w); node.add(w); this.beine.push({ node: node, b: b, sx: sx });
    });
    this.cross.position.z = masse(m).cg[2]; if (fx) this.flexVorschau(); this.teileVorschau();
    this.camMark(); this.kaefig();
  }
  camMark() { }
  /* Türen (v0.30): Vorschau 0…1 über die ganze Öffnungszeit jeder Tür */
  tuerVorschau() { this.tuerObjs.forEach((T) => { const s = tuerStand(T.D, this.vorT * tuerDauer(T.D)); tuerStellen(T.node, T.D, s[0], s[1], T.sx); }); }
  get ftReihe() { const S = this.ftSel; if (!S) return null; const L = S.k === "fen" ? fensterReihen(this.m) : tuerReihen(this.m); return L[S.i] || null; }
  /* Flügelbiegung: Vorschau-Zustand setzen (Aus / Boden / Flug 1 g / 2,5 g / −1 g) */
  flexVorschau() {
    const fx = this.fx; if (!fx) return; const q = fx.startMasse(), V = this.flexVor;
    if (V === "boden") fx.snap(0, 1, q.W, q.fuelKg); else if (V === "g1") fx.snap(1, 1, q.W, q.fuelKg); else if (V === "g25") fx.snap(2.5, 2.5, q.W, q.fuelKg); else if (V === "gm1") fx.snap(-1, -1, q.W, q.fuelKg); else fx.aus();
  }
  /* Klappen und Luftbremsen: Vorschau-Hebel (0…1) auf alle Teile des Typs anwenden */
  teileVorschau() { this.teilObjs.forEach((an) => { const ty = an.pt.t; if (ty === "tail") { an.setze(this.vorE, this.vorA); return; } if (ty === "luke") { an.setze(this.lkLauf ? this.lkLauf.l.s[this.lkLauf.l.L.indexOf(an.pt)] : this.vorL); return; } an.setze(ty === "flap" || ty === "track" ? this.vorF : ty === "brake" ? this.vorB : ty === "ail" ? this.vorA : ty === "rud" ? this.vorR : this.vorE); }); }
  /* Werte geändert (ohne Netz neu zu bauen) */
  flexNeu() { if (!flexHinges(this.m).length) { this.rebuild(true); return; } if (!this.fx) { this.rebuild(true); return; } this.fx.init(this.d); this.flexVorschau(); this.kaefig(); }
  flexH() { const H = flexHinges(this.m); return H.sort((a, b) => a.x - b.x); }
  kaefig() {
    this.clear(this.cage); const M = this.mesh, o = this.off(), E = kantenMap(M), sel = this.selVerts(), selE = this.modus === 2 ? this.sel : null;
    const pos = [], col = [], c0 = new THREE.Color(0x111214), c1 = new THREE.Color(0xFFA03A), cm = new THREE.Color(0x6E7478);
    E.forEach((e, k) => {
      const on = selE ? selE.has(k) : this.modus === 1 ? sel.has(e.a) && sel.has(e.b) : false, c = on ? c1 : c0, a = this.W(e.a, o), b = this.W(e.b, o);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (this.mirror && !(Math.abs(M.p[e.a][0]) < EPS_X && Math.abs(M.p[e.b][0]) < EPS_X)) { pos.push(-a.x, a.y, a.z, -b.x, b.y, b.z); col.push(cm.r, cm.g, cm.b, cm.r, cm.g, cm.b); }
    });
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.cage.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: !this.xray, transparent: true, opacity: 0.9 })));
    const tk = this.istTeil && this.teil && this.teil.t === "track", ka = tk ? klappeVon(this.m, this.teil) : null;
    if (tk && this.tkWahl) teile(this.m).forEach((q) => { if (q.t === "flap") { const o3 = this.klNetz(q); o3.renderOrder = 14; this.cage.add(o3); } });   /* v0.41: anklickbare Klappen */
    if (ka) {   /* v0.39.5: Klappe des gewählten Flaptracks türkis umranden */
      const kp = []; kantenMap(ka).forEach((e) => { const a = ka.p[e.a], b = ka.p[e.b]; [1, -1].forEach((sg) => kp.push(a[0] * sg, a[1], a[2], b[0] * sg, b[1], b[2])); });
      const kg = new THREE.BufferGeometry(); kg.setAttribute("position", new THREE.Float32BufferAttribute(kp, 3)); const kl = new THREE.LineSegments(kg, new THREE.LineBasicMaterial({ color: 0x4FD8E8, depthTest: false, transparent: true, opacity: 0.85 })); kl.renderOrder = 15; this.cage.add(kl);
    }
    if (this.istTeil && this.teil && this.teil.t !== "body" && (!tk || ka)) {   /* Drehachse (v0.22): magenta Linie mit Endkreuzen, Bogenpfeil zeigt die positive Richtung */
      const q = ka || this.teil, A = achse(q), P = new THREE.Vector3().fromArray(A.P), Q = new THREE.Vector3().fromArray(A.Q), k = Q.clone().sub(P).normalize(), mid = P.clone().add(Q).multiplyScalar(0.5),
        u = new THREE.Vector3(0, 0, -1).sub(k.clone().multiplyScalar(k.z * -1)).normalize(), w = new THREE.Vector3().crossVectors(k, u), dir = q.t === "flap" ? w.clone().negate() : w.clone(), ap = [], R = 0.7, cr = 0.12;
      const seg = (a, b) => ap.push(a.x, a.y, a.z, b.x, b.y, b.z), kreuz = (c) => { [new THREE.Vector3(cr, 0, 0), new THREE.Vector3(0, cr, 0), new THREE.Vector3(0, 0, cr)].forEach((d) => seg(c.clone().sub(d), c.clone().add(d))); };
      const arc = (sg) => { let prev = null; for (let i = 0; i <= 12; i++) { const a = i / 12 * 0.9, pt = mid.clone().add(u.clone().multiplyScalar(R * Math.cos(a))).add(dir.clone().multiplyScalar(R * Math.sin(a))); pt.x *= sg; if (prev) seg(prev, pt); prev = pt; }
        const e = prev, tg = dir.clone().multiplyScalar(Math.cos(0.9)).sub(u.clone().multiplyScalar(Math.sin(0.9))); tg.x *= sg; const nrm = new THREE.Vector3(sg, 0, 0).cross(tg).normalize(); [1, -1].forEach((s2) => seg(e, e.clone().sub(tg.clone().multiplyScalar(0.22)).add(nrm.clone().multiplyScalar(0.1 * s2)))); };
      [1, -1].forEach((sg) => { const a = P.clone(), b = Q.clone(); a.x *= sg; b.x *= sg; if (q.t === "rud" && sg < 0 && a.x === 0 && b.x === 0) return; seg(a, b); kreuz(a); kreuz(b); if (q.t !== "rud" || sg > 0) arc(sg); });
      const ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.Float32BufferAttribute(ap, 3)); const al = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: 0xFF4FD8, depthTest: false, transparent: true })); al.renderOrder = 16; this.cage.add(al);
    }
    if (this.ftSel && this.ftSel.k === "tuer" && this.ftInfo) {   /* Tür-Gelenke (v0.30): magenta senkrechte Linien der gewählten Reihe, beide Seiten */
      const hp = []; this.ftInfo.tueren.forEach((D) => { if (D.ri !== this.ftSel.i) return; [1, -1].forEach((sg) => { const x = D.H[0] * sg, y0 = D.yc - D.h / 2, y1 = D.yc + D.h / 2, z = D.H[2]; hp.push(x, y0, z, x, y1, z, x - 0.12, D.yc, z, x + 0.12, D.yc, z, x, D.yc, z - 0.12, x, D.yc, z + 0.12); }); });
      if (hp.length) { const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute(hp, 3)); const hl = new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: 0xFF4FD8, depthTest: false, transparent: true })); hl.renderOrder = 16; this.cage.add(hl); }
    }
    if ((this.ziel === "body" || this.ziel === "wing") && !this.istTeil) {   /* Sollbruchstellen (v0.35): rote Rahmen */
      const B = bruchStellen(rumpfGanz(this.m)), bb = bodyBox(M), rp = [], ring = (pts) => { for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; rp.push(a[0] + o[0], a[1] + o[1], a[2] + o[2], b[0] + o[0], b[1] + o[1], b[2] + o[2]); } };
      if (this.ziel === "body") B.z.forEach((z) => { const W = bb.W / 2 + 0.08; ring([[W, bb.y0 - 0.08, z], [-W, bb.y0 - 0.08, z], [-W, bb.y1 + 0.08, z], [W, bb.y1 + 0.08, z]]); });
      else B.st.forEach((x) => [1, -1].forEach((sg) => ring([[sg * x, bb.y0 - 0.06, bb.z0 - 0.06], [sg * x, bb.y0 - 0.06, bb.z1 + 0.06], [sg * x, bb.y1 + 0.06, bb.z1 + 0.06], [sg * x, bb.y1 + 0.06, bb.z0 - 0.06]])));
      if (rp.length) { const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3)); const rl = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xFF3B30, depthTest: false, transparent: true })); rl.renderOrder = 16; this.cage.add(rl); }
    }
    if (this.ziel === "wing") {   /* Biegepunkte (v0.21): Rahmen quer über den Flügel, der gewählte in Gelb */
      const H = this.flexH(), bb = bodyBox(M), fp = [], fc = [], cc = new THREE.Color(0x35D4E8), cs = new THREE.Color(0xFFE23A);
      H.forEach((h, i) => { const c = i === this.flexSel ? cs : cc, r = [[bb.z0 - 0.05, bb.y0 - 0.05], [bb.z1 + 0.05, bb.y0 - 0.05], [bb.z1 + 0.05, bb.y1 + 0.05], [bb.z0 - 0.05, bb.y1 + 0.05]];
        [1, -1].forEach((sg) => { for (let k = 0; k < 4; k++) { const a = r[k], b = r[(k + 1) % 4]; fp.push(sg * h.x, a[1], a[0], sg * h.x, b[1], b[0]); fc.push(c.r, c.g, c.b, c.r, c.g, c.b); } }); });
      if (fp.length) { const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3)); const fl = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true })); fl.renderOrder = 15; this.cage.add(fl); }
    }
    if (this.modus === 1) {
      const pw = {}; if (this.prop && !this.op) this.propWeights(sel).forEach((q) => { pw[q.i] = q.w; }); else if (this.op && this.op.pv) this.op.pv.forEach((q) => { pw[q.i] = q.w; });   // Einfluss sichtbar
      const pp = [], pc = []; M.p.forEach((p, i) => { const c = sel.has(i) ? c1 : pw[i] ? c0.clone().lerp(c1, 0.25 + 0.75 * pw[i]) : c0; pp.push(p[0] + o[0], p[1] + o[1], p[2] + o[2]); pc.push(c.r, c.g, c.b); });
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute("color", new THREE.Float32BufferAttribute(pc, 3));
      this.cage.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, depthTest: !this.xray })));
    }
    if (this.modus === 3 && this.sel.size) {   // gewählte Flächen orange überlagert
      const tp = []; this.sel.forEach((fi) => { const f = M.f[fi]; if (!f) return; dreiecke(M, f).forEach((tr) => tr.forEach((i) => { const w = this.W(i, o); tp.push(w.x, w.y, w.z); })); });
      const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3));
      this.cage.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: 0xFFA03A, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthTest: !this.xray, depthWrite: false })));
    }
    this.lkZeichnen();
    // unsichtbares Mesh zum Anklicken (Dreieck → Fläche)
    const pp = [], map = []; M.f.forEach((f, fi) => dreiecke(M, f).forEach((tr) => { tr.forEach((i) => { const w = this.W(i, o); pp.push(w.x, w.y, w.z); }); map.push(fi); }));
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
    this.pick = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); this.pick.userData.map = map; this.cage.add(this.pick);
    this.ed.bauInfo && this.ed.bauInfo();
  }
  // ---------- Auswahl ----------
  selVerts() {
    const M = this.mesh, s = new Set();
    if (this.modus === 1) this.sel.forEach((i) => s.add(i));
    else if (this.modus === 2) this.sel.forEach((k) => k.split("_").forEach((x) => s.add(+x)));
    else this.sel.forEach((fi) => M.f[fi] && M.f[fi].v.forEach((i) => s.add(i)));
    return s;
  }
  setModus(n) {
    if (n === this.modus) return; const vs = this.selVerts(), M = this.mesh, ns = new Set();
    if (n === 1) vs.forEach((i) => ns.add(i));
    else if (n === 2) kantenMap(M).forEach((e, k) => { if (vs.has(e.a) && vs.has(e.b)) ns.add(k); });
    else M.f.forEach((f, fi) => { if (f.v.every((i) => vs.has(i))) ns.add(fi); });
    this.modus = n; this.sel = ns; this.kaefig(); this.ed.panel();
  }
  setZiel(z) { if (this.lkW) { this.lkW = null; this.modus = 3; this.vorL = 1; } if (z === this.ziel) { this.kaefig(); this.ed.panel(); return; } if (this.achsNur) this.achseBestaetigen(); this.achsMod = false; this.tkWahl = false; this.cancel(); this.ziel = z; this.sel = new Set(); this.rebuild(); this.ed.panel(); }
  rect() { return this.eng.renderer.domElement.getBoundingClientRect(); }
  scr(v) { const r = this.rect(), p = v.clone().project(this.eng.camera); return { x: (p.x + 1) / 2 * r.width + r.left, y: (1 - p.y) / 2 * r.height + r.top, z: p.z }; }
  rayAt(x, y) { const r = this.rect(); this.ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), this.eng.camera); return this.ray; }
  hitFace(x, y) { const h = this.rayAt(x, y).intersectObject(this.pick, false)[0]; return h ? { fi: this.pick.userData.map[h.faceIndex], d: h.distance, p: h.point } : null; }
  sichtbar(v) {   // Punkt nicht von der eigenen Oberfläche verdeckt (im Röntgen-Modus immer sichtbar)
    if (this.xray) return true; const cp = this.eng.camera.position, dir = v.clone().sub(cp), L = dir.length(); this.ray.set(cp, dir.normalize());
    const h = this.ray.intersectObject(this.pick, false)[0]; return !h || h.distance >= L - 0.01 * Math.max(1, L / 5);
  }
  nearVert(x, y, rad) { const o = this.off(); let best = null, bd = rad || 14; this.mesh.p.forEach((_, i) => { const w = this.W(i, o), s = this.scr(w), dd = Math.hypot(s.x - x, s.y - y); if (s.z < 1 && dd < bd && this.sichtbar(w)) { bd = dd; best = i; } }); return best; }
  nearEdge(x, y, rad, anyVis) {
    const o = this.off(); let best = null, bd = rad || 12;
    kantenMap(this.mesh).forEach((e, k) => {
      const a = this.W(e.a, o), b = this.W(e.b, o), sa = this.scr(a), sb = this.scr(b); if (sa.z > 1 || sb.z > 1) return;
      const vx = sb.x - sa.x, vy = sb.y - sa.y, l2 = vx * vx + vy * vy || 1, tt = clamp(((x - sa.x) * vx + (y - sa.y) * vy) / l2, 0, 1), dd = Math.hypot(sa.x + vx * tt - x, sa.y + vy * tt - y);
      if (dd < bd && (anyVis || this.sichtbar(a.clone().lerp(b, tt)))) { bd = dd; best = { k: k, a: e.a, b: e.b, t: tt }; }
    });
    return best;
  }
  klick(x, y, add, loop) {
    if (this.lkW) { this.lkKlick(x, y, add); return; }
    if (this.tkWahl) { this.tkKlick(x, y); return; }
    let hit = null;
    if (this.modus === 1) hit = this.nearVert(x, y);
    else if (this.modus === 2) { const e = this.nearEdge(x, y); hit = e ? e.k : null; }
    else { const f = this.hitFace(x, y); hit = f ? f.fi : null; }
    if (loop && this.modus !== 3) { const e = this.nearEdge(x, y); if (e) { const L = this.kantenSchleife(e.a, e.b); if (!add) this.sel = new Set(); L.forEach((k) => { if (this.modus === 2) this.sel.add(k); else k.split("_").forEach((v) => this.sel.add(+v)); }); this.kaefig(); this.ed.panel(); return; } }
    if (!add) this.sel = new Set();
    if (hit != null) { if (add && this.sel.has(hit)) this.sel.delete(hit); else { this.sel.add(hit); this.anker = { m: this.modus, z: this.ziel, h: hit }; } }
    this.kaefig(); this.ed.panel();
  }
  // Strg+Klick (seit v0.12): alles zwischen dem zuletzt geklickten Element (A) und dem neuen (B) dazu wählen. „Zwischen“ = alle Elemente,
  // die auf einem der kürzesten Wege über das Netz von A nach B liegen (Schritte über Nachbarn) – auf einem Raster ergibt das das Rechteck A…B,
  // auf einer Reihe die Reihe. Bei Flächen zählen Vielecke mit mehr als 4 Ecken (z. B. Deckel) nicht als Abkürzung.
  bereich(x, y) {
    let hit = null; const M = this.mesh;
    if (this.modus === 1) hit = this.nearVert(x, y); else if (this.modus === 2) { const e = this.nearEdge(x, y); hit = e ? e.k : null; } else { const f = this.hitFace(x, y); hit = f ? f.fi : null; }
    const A = this.anker; if (hit == null) return;
    if (!A || A.m !== this.modus || A.z !== this.ziel || A.h === hit) { this.klick(x, y, true, false); return; }
    let nb, start, ziel;   // Nachbarn je Knoten, Start- und Zielknoten
    if (this.modus === 3) {
      const E = kantenMap(M); nb = M.f.map(() => []);
      E.forEach((e) => { const f = e.f; for (let i = 0; i < f.length; i++) for (let j = 0; j < f.length; j++) if (i !== j) nb[f[i]].push(f[j]); });
      const gross = (fi) => M.f[fi].v.length > 4 && fi !== A.h && fi !== hit; nb = nb.map((l, fi) => (gross(fi) ? [] : l.filter((g) => !gross(g))));
      start = [A.h]; ziel = [hit];
    } else {
      nb = M.p.map(() => []); kantenMap(M).forEach((e) => { if (e.f.length && e.f.every((fi) => M.f[fi].v.length > 4)) return; nb[e.a].push(e.b); nb[e.b].push(e.a); });   /* Kanten nur an Deckeln (z. B. Spiegelnaht) sind keine Abkürzung */
      if (this.modus === 1) { start = [A.h]; ziel = [hit]; } else { start = A.h.split("_").map(Number); ziel = hit.split("_").map(Number); }
    }
    const bfs = (src) => { const d = new Map(); let q = src.slice(); src.forEach((s0) => d.set(s0, 0)); while (q.length) { const nq = []; q.forEach((a) => nb[a].forEach((b) => { if (!d.has(b)) { d.set(b, d.get(a) + 1); nq.push(b); } })); q = nq; } return d; };
    const dA = bfs(start), dB = bfs(ziel); let best = Infinity; ziel.forEach((z) => { if (dA.has(z)) best = Math.min(best, dA.get(z)); });
    if (best === Infinity) { this.klick(x, y, true, false); return; }
    const drin = new Set(); dA.forEach((a, k) => { if (dB.has(k) && a + dB.get(k) <= best) drin.add(k); });
    if (this.modus === 2) { kantenMap(M).forEach((e, k) => { if (drin.has(e.a) && drin.has(e.b)) this.sel.add(k); }); this.sel.add(A.h); this.sel.add(hit); }
    else drin.forEach((k) => this.sel.add(k));
    this.anker = { m: this.modus, z: this.ziel, h: hit };
    this.kaefig(); this.ed.panel();
  }
  // Auf der Oberfläche gleiten (seit v0.12): Punkte beim Verschieben (G) auf die Form vor dem Verschieben zurücklegen – die Form bleibt gleich
  flaechenTris(M0) { const T = []; M0.f.forEach((f) => dreiecke(M0, f).forEach((tr) => T.push(tr.map((i) => M0.p[i])))); if (this.mirror) T.slice().forEach((tr) => T.push(tr.map((q) => [-q[0], q[1], q[2]]))); return T; }
  aufFlaeche(p, T) {
    let best = null, bd = Infinity;
    for (const tr of T) { const c = naechsterPunkt(p, tr[0], tr[1], tr[2]), d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2; if (d < bd) { bd = d; best = c; } }
    return best || p;
  }
  rahmen(x0, y0, x1, y1, add) {
    const l = Math.min(x0, x1), r = Math.max(x0, x1), tp = Math.min(y0, y1), bt = Math.max(y0, y1), inR = (s) => s.z < 1 && s.x >= l && s.x <= r && s.y >= tp && s.y <= bt, o = this.off(), M = this.mesh;
    if (!add) this.sel = new Set();
    const vin = M.p.map((_, i) => { const w = this.W(i, o); return inR(this.scr(w)) && this.sichtbar(w); });
    if (this.modus === 1) vin.forEach((b, i) => { if (b) this.sel.add(i); });
    else if (this.modus === 2) kantenMap(M).forEach((e, k) => { if (vin[e.a] && vin[e.b]) this.sel.add(k); });
    else M.f.forEach((f, fi) => { if (f.v.every((i) => vin[i])) this.sel.add(fi); });
    this.kaefig(); this.ed.panel();
  }
  // Kantenschleife (Alt+Klick): über Punkte mit genau 4 Kanten geradeaus weiter
  kantenSchleife(a, b) {
    const M = this.mesh, E = kantenMap(M), nb = new Map(); E.forEach((e) => { [e.a, e.b].forEach((x) => { if (!nb.has(x)) nb.set(x, []); }); nb.get(e.a).push(e.b); nb.get(e.b).push(e.a); });
    const out = new Set([ekey(a, b)]);
    const geh = (p, q) => {
      for (let n = 0; n < 500; n++) {
        const ns = nb.get(q); if (!ns || ns.length !== 4) return;
        const fe = new Set(E.get(ekey(p, q)).f), nx = ns.find((r) => r !== p && !E.get(ekey(q, r)).f.some((f) => fe.has(f))); if (nx == null) return;
        const k = ekey(q, nx); if (out.has(k)) return; out.add(k); p = q; q = nx;
      }
    };
    geh(a, b); geh(b, a); return out;
  }
  alles() { const M = this.mesh, n = this.modus === 1 ? M.p.length : this.modus === 2 ? kantenMap(M).size : M.f.length; if (this.sel.size >= n) this.sel = new Set(); else { this.sel = new Set(); if (this.modus === 1) M.p.forEach((_, i) => this.sel.add(i)); else if (this.modus === 2) kantenMap(M).forEach((e, k) => this.sel.add(k)); else M.f.forEach((_, i) => this.sel.add(i)); } this.kaefig(); this.ed.panel(); }
  // ---------- Proportional Editing (v0.11) ----------
  propSave() { const u = store.get(KEYS.ui, {}); u.prop = { on: this.prop, r: this.propR, h: this.propH }; store.set(KEYS.ui, u); }
  gleitenSetzen(on) { this.gleiten = on; const u = store.get(KEYS.ui, {}); u.gleiten = on; store.set(KEYS.ui, u); if (this.op && this.op.type === "G") this.bewegen(this.mouse.x, this.mouse.y, false); this.ed.panel(); this.ed.status(); }
  propToggle() { this.prop = !this.prop; this.propSave(); this.kaefig(); this.ed.panel(); this.ed.status(); }
  propFall(d) { const R = this.propR, r0 = this.propH * 0.95 * R; if (d <= r0) return 1; if (d >= R) return 0; const x = 1 - (d - r0) / (R - r0); return x * x * (3 - 2 * x); }
  // Gewichte der nicht gewählten Punkte: Abstand zum nächsten gewählten Punkt (Positionen pos, Standard = aktuelles Netz)
  propWeights(vs, pos) {
    const P = pos || this.mesh.p, out = []; if (!vs.size) return out; const sel = Array.from(vs).map((i) => P[i]), R = this.propR;
    P.forEach((p, i) => { if (vs.has(i)) return; let best = 1e9; for (const q of sel) { const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; } best = Math.sqrt(best); if (best < R) { const w = this.propFall(best); if (w > 0.001) out.push({ i: i, w: w }); } });
    return out;
  }
  // Einfluss neu berechnen (Radius geändert): vom Ausgangsnetz aus
  propNeu() {
    const op = this.op; if (!op || !op.pv) return; const M = this.mesh;
    op.pv.forEach((q) => { M.p[q.i] = q.orig; });
    const base = M.p.map((p) => p.slice()); op.vs.forEach((i, j) => { base[i] = op.orig[j]; });
    op.pv = this.propWeights(new Set(op.vs), base).map((q) => ({ i: q.i, w: q.w, orig: M.p[q.i].slice() }));
    this.bewegen(this.mouse.x, this.mouse.y, false);
  }
  // Kreis: Mitte der Auswahl (bzw. des laufenden Verschiebens), Radius = Einflussbereich; jedes Bild zur Kamera gedreht
  propKreis() {
    const r = this.propRing; if (!r) return;
    const on = this.prop && (this.op ? (this.op.type === "G" || this.op.type === "S") : this.sel.size > 0); r.visible = !!on; if (!on) return;
    let c; if (this.op && this.op.piv) { c = this.op.piv.clone(); if (this.op.type === "G" && this.op.dlt) c.add(this.op.dlt); } else { const vs = this.selVerts(), o = this.off(); c = new THREE.Vector3(); vs.forEach((i) => c.add(this.W(i, o))); c.multiplyScalar(1 / (vs.size || 1)); }
    r.position.copy(c); r.quaternion.copy(this.eng.camera.quaternion); r.scale.setScalar(this.propR);
  }
  // ---------- Rückgängig ----------
  snap() { this.undoS.push(JSON.stringify(this.m)); if (this.undoS.length > 80) this.undoS.shift(); this.redoS = []; }
  undo() { this.lkW = null; this.lkStopp(); if (!this.undoS.length || this.op) return; this.redoS.push(JSON.stringify(this.m)); this.d.mdl = JSON.parse(this.undoS.pop()); this.sel = new Set(); this.fertig(); }
  redo() { this.lkW = null; this.lkStopp(); if (!this.redoS.length || this.op) return; this.undoS.push(JSON.stringify(this.m)); this.d.mdl = JSON.parse(this.redoS.pop()); this.sel = new Set(); this.fertig(); }
  fertig() { rundeModell(this.m); specAusModell(this.d); this.rebuild(); this.ed.modellGeaendert(); }
  // ---------- Verschieben / Skalieren / Extrudieren ----------
  start(type, axis) {
    const vs = this.selVerts(); if (!vs.size) { this.ed.app.toast(t("cbNeedSel")); return false; }
    const o = this.off(), piv = new THREE.Vector3(); vs.forEach((i) => piv.add(this.W(i, o))); piv.multiplyScalar(1 / vs.size);
    if (this.mirror && vs.size >= this.mesh.p.length && this.mesh.p.some((p) => Math.abs(p[0]) < EPS_X)) piv.x = 0;   /* v0.44: ganzes gespiegeltes Teil: um die Flugzeugmitte skalieren */
    this.op = { type: type, axis: axis == null ? null : axis, vs: Array.from(vs), orig: Array.from(vs).map((i) => this.mesh.p[i].slice()), piv: piv, m0: { x: this.mouse.x, y: this.mouse.y }, ps: this.scr(piv), undo: JSON.stringify(this.m), val: 0, ganz: vs.size >= this.mesh.p.length };
    if (this.prop && (type === "G" || type === "S")) this.op.pv = this.propWeights(vs).map((q) => ({ i: q.i, w: q.w, orig: this.mesh.p[q.i].slice() }));   // Proportional Editing
    if (this.op.ganz && type !== "E") this.op.kids = this.kinderMerken();
    this.zeigeAchse(); this.ed.status(); return true;
  }
  // ---------- Parents (v0.44) ----------
  get knoten() { return this.istTeil ? this.teil : HAUPT.indexOf(this.ziel) >= 0 ? this.ziel : null; }
  /* Ausgangslage aller angehängten Teile, Triebwerke und Biegepunkte (und der eigenen, nicht gesperrten Drehachse) */
  kinderMerken() {
    const x = this.knoten; if (!x) return null; const K = this.mitKinder ? kinder(this.m, x) : { parts: [], engs: [] }, ax = (q) => (q.ar || !q.ax ? null : Object.assign({}, q.ax)), F = flexHinges(this.m);
    const R = { alles: x === "body" && this.mitKinder ? this.rumpfMerken(K, ax) : null }; return { parts: K.parts.map((q) => ({ q: q, p: q.p.map((v) => v.slice()), ax: ax(q) })), engs: K.engs.map((i) => ({ i: i, e: this.m.engs[i].slice() })), selbst: this.istTeil && ax(x) ? { q: x, ax: ax(x) } : null, alles: R.alles, flex: x === "wing" && this.mitKinder && F.length ? F.map((h) => ({ h: h, x: h.x })) : null };
  }
  /* v0.47: Am Rumpf hängt das ganze Flugzeug. Flügel und Leitwerke samt ihren Teilen, dazu Fenster, Türen, Räder (Stand längs), Fahrwerks-Anschlag und Sollbruchstellen.
     Die Räder bleiben auf dem Boden: hebt man den Rumpf, werden die Fahrwerksbeine länger. Wer auf „nichts (bleibt stehen)“ steht, bleibt stehen */
  rumpfMerken(K, ax) {
    const m = this.m, da = new Set(K.parts), eng = new Set(K.engs); ["wing", "htail", "vtail"].forEach((k) => { const U = kinder(m, k); U.parts.forEach((q) => { if (!da.has(q)) { da.add(q); K.parts.push(q); } }); U.engs.forEach((i) => { if (!eng.has(i)) { eng.add(i); K.engs.push(i); } }); });
    return { netze: ["wing", "htail", "vtail"].map((k) => ({ M: m[k], p: m[k].p.map((v) => v.slice()) })), reihen: (m.fen || []).concat(m.tuer || []).map((q) => ({ q: q, y: q.y, z: q.z, dz: q.dz, w: q.w, h: q.h })), wf: m.wf.slice(), wr: m.wr.slice(), gy: m.gy, brk: m.brk ? { v: m.brk.v, h: m.brk.h } : null, flex: flexHinges(m).map((h) => ({ h: h, x: h.x })) };
  }
  /* fn = Abbildung eines Punktes [x, y, z]: dieselbe wie beim Elternteil */
  kinderBewegen(K, fn) {
    if (!K) return; const achs = (q, A) => { const i = fn([A.xi != null ? A.xi : 0, A.yi, A.zi]), o = fn([A.xo != null ? A.xo : 0, A.yo, A.zo]); q.ax = { zi: i[2], zo: o[2], yi: i[1], yo: o[1] }; if (A.xi != null) { q.ax.xi = Math.abs(A.xi) < EPS_X ? 0 : Math.max(0, i[0]); q.ax.xo = Math.abs(A.xo) < EPS_X ? 0 : Math.max(0, o[0]); } };
    K.parts.forEach((k) => { k.p.forEach((v, i) => { const n = fn(v); n[0] = Math.abs(v[0]) < EPS_X ? 0 : Math.max(0, n[0]); k.q.p[i] = n; }); if (k.ax) achs(k.q, k.ax); }); if (K.selbst) achs(K.selbst.q, K.selbst.ax);
    K.engs.forEach((k) => { const n = fn(k.e); n[0] = Math.abs(k.e[0]) <= ENG_X ? 0 : Math.max(ENG_X * 2, n[0]); this.m.engs[k.i] = n.map((v) => Math.round(v * 1000) / 1000); });
    if (K.alles) {
      const A = K.alles, m = this.m, r3 = (v) => Math.round(v * 1000) / 1000, o = fn([0, 0, 0]), len = (v, k) => { const p = [0, 0, 0]; p[k] = v; return r3(Math.max(0.01, Math.abs(fn(p)[k] - o[k]))); };
      A.netze.forEach((N) => N.p.forEach((v, i) => { const n = fn(v); n[0] = Math.abs(v[0]) < EPS_X ? 0 : Math.max(0, n[0]); N.M.p[i] = n; }));
      A.reihen.forEach((R) => { const n = fn([0, R.y, R.z]); R.q.y = r3(n[1]); R.q.z = r3(n[2]); R.q.dz = len(R.dz, 2); R.q.w = len(R.w, 2); R.q.h = len(R.h, 1); });
      const a = fn([A.wf[0], A.gy, A.wf[1]]), b = fn([A.wr[0], A.gy, A.wr[1]]); m.wf = [A.wf[0] <= ENG_X ? A.wf[0] : r3(Math.max(ENG_X * 2, a[0])), r3(a[2])]; m.wr = [r3(Math.max(0.3, b[0])), r3(b[2])]; m.gy = r3(clamp(b[1], 0.3, 12));
      if (A.brk) m.brk = { v: r3(fn([0, 0, A.brk.v])[2]), h: r3(fn([0, 0, A.brk.h])[2]) }; if (A.flex.length && !K.flex) K.flex = A.flex;
    }
    if (K.flex) { const b2 = halbSpann(this.m); K.flex.forEach((k) => { k.h.x = Math.round(clamp(fn([k.x, 0, 0])[0], 0.2, Math.max(0.3, b2 - 0.1)) * 100) / 100; }); }
  }
  // ---------- Fahrwerksklappen (v0.45) ----------
  /* Assistent: st 1 = Flächen markieren (normale Flächen-Auswahl), st 2 = Randkante fürs Scharnier; teil = vorhandene Klappe, die nur ein neues Scharnier bekommt */
  lkStart(teil) { this.cancel(); this.lkStopp(); if (teil) { const F = teil.f.map((_, i) => i); this.lkW = { st: 2, teil: teil, F: F, R: randKanten(teil, F), K: new Set() }; this.vorL = 0; this.modus = 2; this.sel = new Set(); this.teileVorschau(); } else { if (this.istTeil && this.teil.t !== "body") this.setZiel("body"); else if (!this.istTeil && this.ziel !== "wing") this.setZiel("body"); this.lkW = { st: 1 }; this.modus = 3; this.sel = new Set(); } this.kaefig(); this.ed.panel(); }
  lkAbbruch() { const W = this.lkW; if (!W) return; this.lkW = null; if (W.teil) this.vorL = 1; this.modus = 3; this.sel = new Set(); this.teileVorschau(); this.kaefig(); this.ed.panel(); }
  lkZurueck() { const W = this.lkW; if (!W || W.st !== 2 || W.teil) return; this.lkW = { st: 1 }; this.modus = 3; this.sel = new Set(W.F); this.kaefig(); this.ed.panel(); }
  lkWeiter() {
    const W = this.lkW, M = this.mesh, toast = (k) => this.ed.app.toast(t(k), 5000); if (!W) return;
    if (W.st === 1) { const F = Array.from(this.sel); if (!F.length) { toast("lkNo1"); return; } if (F.length >= M.f.length) { toast("lkNo1b"); return; } this.lkW = { st: 2, F: F, R: randKanten(M, F), K: new Set() }; this.modus = 2; this.sel = new Set(); this.kaefig(); this.ed.panel(); return; }
    if (!W.K.size) { toast("lkNo2"); return; } this.snap(); let q = W.teil; if (q) scharnierNeu(q, W.K); else { q = lukeBauen(this.m, M, this.istTeil ? this.teil : this.ziel, W.F, W.K); this.ziel = "pt" + this.m.parts.indexOf(q); } this.lkW = null; this.modus = 3; this.sel = new Set(); this.vorL = 1; this.fertig(); this.ed.panel(); this.ed.app.toast(t("lkOk").replace("{n}", q.n), 5000);
  }
  /* Strahl durch (x, y), links oder an der Mitte gespiegelt: trifft auch, wenn auf die rechte Seite geklickt wird */
  lkTreffer(x, y) { const R = this.rayAt(x, y), a = R.intersectObject(this.pick, false)[0], S = R.ray.clone(); R.ray.origin.x *= -1; R.ray.direction.x *= -1; const b = R.intersectObject(this.pick, false)[0]; R.ray.copy(S); const h = !b || (a && a.distance <= b.distance) ? a : b; return h ? { fi: this.pick.userData.map[h.faceIndex], d: h.distance } : null; }
  lkKlick(x, y, add) {
    const W = this.lkW;
    if (W.st === 1) {
      const H = this.rayAt(x, y).intersectObjects(this.solid.children, true).find((h) => { const z = h.object.userData.ziel; return z === "body" || z === "wing" || (/^pt/.test(z || "") && teile(this.m)[+z.slice(2)].t === "body"); }); if (!H) return; const z = H.object.userData.ziel;
      if (z !== this.ziel) { if (this.sel.size) this.ed.app.toast(t("lkWechsel"), 5000); this.ziel = z; this.sel = new Set(); this.kaefig(); } const h = this.lkTreffer(x, y); if (h) { if (this.sel.has(h.fi)) this.sel.delete(h.fi); else this.sel.add(h.fi); } this.kaefig(); this.ed.panel(); return;
    }
    let best = null, bd = 26; const M = this.mesh; W.R.forEach((e) => [1, -1].forEach((sg) => { const P = [e.a, e.b].map((i) => { const p = M.p[i]; return this.scr(new THREE.Vector3(p[0] * sg, p[1], p[2])); }); if (P[0].z > 1 || P[1].z > 1) return; const vx = P[1].x - P[0].x, vy = P[1].y - P[0].y, l2 = vx * vx + vy * vy || 1, u = clamp(((x - P[0].x) * vx + (y - P[0].y) * vy) / l2, 0, 1), d = Math.hypot(P[0].x + vx * u - x, P[0].y + vy * u - y); if (d < bd) { bd = d; best = e; } }));
    if (!best) return; const Z = kantenZug(M, W.R, best.k); if (add && W.K.has(best.k)) Z.forEach((k) => W.K.delete(k)); else { if (!add) W.K = new Set(); Z.forEach((k) => W.K.add(k)); } this.kaefig(); this.ed.panel();
  }
  /* Randkanten türkis, gewähltes Scharnier magenta, gewählte Flächen gelb */
  lkZeichnen() {
    const W = this.lkW, M = this.mesh; if (!W || W.st !== 2) return; const L = { 0: [], 1: [] }, tp = []; W.R.forEach((e) => [1, -1].forEach((sg) => [e.a, e.b].forEach((i) => L[W.K.has(e.k) ? 1 : 0].push(M.p[i][0] * sg, M.p[i][1], M.p[i][2]))));
    W.F.forEach((fi) => dreiecke(M, M.f[fi]).forEach((tr) => [1, -1].forEach((sg) => tr.forEach((i) => tp.push(M.p[i][0] * sg, M.p[i][1], M.p[i][2]))))); const g0 = new THREE.BufferGeometry(); g0.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3)); const fm = new THREE.Mesh(g0, new THREE.MeshBasicMaterial({ color: 0xFFA03A, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthTest: false, depthWrite: false })); fm.renderOrder = 13; this.cage.add(fm);
    [[0, 0x35D4E8], [1, 0xFF4FD8]].forEach((q) => { const p = L[q[0]]; if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: q[1], depthTest: false, transparent: true })); o.renderOrder = 17; this.cage.add(o); const pk = new THREE.Points(g, new THREE.PointsMaterial({ color: q[1], size: q[0] ? 10 : 6, sizeAttenuation: false, depthTest: false, transparent: true })); pk.renderOrder = 17; this.cage.add(pk); });
  }
  /* Vorschau des Ablaufs: Klappen und Fahrwerk wie im Flug, einmal hinein und wieder heraus */
  lkAblauf() { if (this.lkLauf) { this.lkStopp(); return; } this.lkLauf = { l: new LukenLauf(luken(this.m)), gear: 1, ziel: 0, warte: 0.4, nr: 0 }; this.einVor = 0; this.ed.panel(); }
  lkStopp() { if (!this.lkLauf) return; this.lkLauf = null; this.beineStellen(this.einVor); this.teileVorschau(); this.ed.panel(); }
  beineStellen(e) { this.beine.forEach((B) => { const P = beinLage(einfahrLage(this.m, B.b.nose), B.sx, e, B.node.quaternion); B.node.position.set(B.b.x + P.d[0], this.m.gy + P.d[1], B.b.z + P.d[2]); B.node.visible = !P.hide || e < 0.985; }); }
  tick(dt) {
    const A = this.lkLauf; if (!A) return; dt = Math.min(dt, 0.1); if (A.warte > 0) { A.warte -= dt; return; } const halt = A.l.schritt(dt, A.ziel, A.gear), v = dt / Math.max(0.5, this.d.gearTime || 8); if (!halt) A.gear += clamp(A.ziel - A.gear, -v, v);
    this.beineStellen(1 - A.gear); this.teileVorschau(); if (A.gear === A.ziel && A.l.s.every((s, i) => Math.abs(s - (A.ziel && !A.l.L[i].zu ? 1 : 0)) < 1e-4)) { if (A.ziel) { this.lkStopp(); return; } A.ziel = 1; A.warte = 1; }
  }
  lukenHtml(btn) {
    const L = teile(this.m).map((q, i) => [q, i]).filter((x) => istLuke(x[0]));
    return (L.length ? '<div class="ef-ptlist">' + L.map((x) => '<button data-cbz="pt' + x[1] + '" aria-pressed="' + (this.ziel === "pt" + x[1]) + '">' + esc(x[0].n) + "</button>").join("") + "</div>" : "") + '<button class="ef-cbwide" data-cba="lkneu">' + t("lkNeu") + "</button>" + (L.length ? '<button class="ef-cbwide" data-cba="lkplay">' + t(this.lkLauf ? "lkStop" : "lkPlay") + "</button>" : "") + '<p class="ef-dim ef-cbp">' + t("lkHint") + "</p>";
  }
  /* Einstellungen einer Fahrwerksklappe im Teil-Fenster */
  lukeHtml(q, sl, btn, name) {
    return name + sl("lk.w", "lkWi", 0, 180, 1, q.w, "°") + sl("lk.zt", "lkZt", 0.2, 10, 0.1, q.zt, " s") + sl("lk.vor", "lkVor", 0, 100, 1, Math.round(this.vorL * 100), " %") + '<div class="ef-cbtools">' + btn("lkplay", this.lkLauf ? "lkStop" : "lkPlay") + "</div><h4>" + t("lkZuT") + '</h4><div class="ef-seg"><button data-cba="lkzu0" aria-pressed="' + !q.zu + '">' + t("lkZu0") + '</button><button data-cba="lkzu1" aria-pressed="' + !!q.zu + '">' + t("lkZu1") + '</button></div><p class="ef-dim ef-cbp">' + t("lkAblauf") + "</p>" + sl("lk.sch", "lkSch", 0, 3, 0.05, q.sch, " m") + '<p class="ef-dim ef-cbp">' + t("lkSchH") + '</p><div class="ef-cbtools">' + btn("lkhin", "lkHin") + btn("lkum", "lkUm") + '</div><div class="ef-cbtools ef-ptfoot"><button class="ef-dangerl" data-cba="ptdel">' + t("lkWeg") + "</button></div>";
  }
  /* Fenster des Assistenten */
  lkWHtml() { const W = this.lkW, eins = W.st === 1; return '<div class="ef-ptpoph"><b>' + t(W.teil ? "lkW2" : "lkW") + '</b><small></small><button data-cba="lkab" title="' + t("lkAb") + '">×</button></div><div class="ef-ptpopb">' + "<h4>" + t(eins ? "lkS1" : "lkS2") + '</h4><p class="ef-cbp">' + t(eins ? "lkS1T" : "lkS2T") + "</p><p><b>" + t(eins ? "lkN1" : "lkN2").replace("{n}", eins ? this.sel.size : W.K.size) + '</b></p><button class="ef-cbwide ef-pri" data-cba="lkok"' + ((eins ? this.sel.size : W.K.size) ? "" : " disabled") + ">" + t(eins ? "lkWeiter" : "lkFertig") + '</button><div class="ef-cbtools">' + (eins || W.teil ? "" : '<button data-cba="lkzur">' + t("lkZur") + "</button>") + '<button data-cba="lkab">' + t("lkAb") + "</button></div></div>"; }
  ganzWaehlen() { this.sel = new Set(); this.alles(); }
  /* Parent-Auswahl für ein bewegliches Teil, ein Rumpfteil oder das gewählte Triebwerk, dazu die Liste der angehängten Teile */
  elternHtml(btn) {
    const m = this.m, NAM = { body: t("cbBody"), wing: t("cbWing"), htail: t("cbHT"), vtail: t("cbVT") }, nam = (v) => (v == null ? t("paNix") : typeof v === "string" ? NAM[v] : v.t === "flap" ? this.klName(v) : v.n), wahl = (cur, std, sperr) => '<label class="ef-row"><span>' + t("paAn") + '</span><select data-cb="pa"><option value=""' + (cur ? "" : " selected") + ">" + esc(t("paStd").replace("{n}", nam(std))) + "</option>" + HAUPT.map((k) => '<option value="' + k + '"' + (cur === k ? " selected" : "") + ">" + esc(NAM[k]) + "</option>").join("") + teile(m).map((q, i) => (q.t === "track" || (sperr && sperr(q)) ? "" : '<option value="pt' + i + '"' + (cur && q.id === cur ? " selected" : "") + ">" + esc(nam(q)) + "</option>")).join("") + '<option value="-"' + (cur === "-" ? " selected" : "") + ">" + esc(t("paNix")) + "</option></select></label>";
    let h = ""; const q = this.teil;
    if (q) { const k = klappeVon(m, q); h += k ? '<p class="ef-cbp">' + t("paKl").replace("{k}", "<b>" + esc(this.klName(k)) + "</b>") + "</p>" : wahl(q.pa, elternStd(q), (v) => kreis(m, q, v)); }
    else if (this.ziel === "eng" && m.engs[this.engI]) { const a = (m.engPa || [])[this.engI], alt = m.engPa; m.engPa = null; const std = engEltern(m, this.engI); if (alt) m.engPa = alt; else delete m.engPa; h += wahl(a, std); return h; }
    const x = this.knoten; if (!x) return h; const K = kinder(m, x), L = K.parts.map((v) => nam(v)).concat(K.engs.map((i) => t("paEng").replace("{i}", i + 1))); if (x === "body") L.unshift(NAM.wing, NAM.htail, NAM.vtail, t("paRest"));
    h += "<h4>" + t("paKi") + ' <small class="ef-dim">' + L.length + "</small></h4>" + (L.length ? '<p class="ef-dim ef-cbp">' + esc(L.join(" · ")) + "</p>" : '<p class="ef-dim ef-cbp">' + t("paKi0") + "</p>") + (L.length ? '<div class="ef-seg"><button data-cba="pakind" aria-pressed="' + this.mitKinder + '">' + t("paMit") + "</button></div>" : "") + '<div class="ef-cbtools">' + btn("paganz", "paGanz") + btn("paganzs", "paGanzS") + "</div>";
    return h + (q ? "" : '<p class="ef-dim ef-cbp">' + t("paHint") + "</p>");
  }
  elternSetzen(v) {
    const m = this.m, q = this.teil; this.snap(); if (/^pt\d+$/.test(v)) v = kennung(m, m.parts[+v.slice(2)]);
    if (q) { if (v) q.pa = v; else delete q.pa; } else if (this.ziel === "eng") { const L = (m.engPa || []).slice(); while (L.length < m.engs.length) L.push(null); L[this.engI] = v || null; if (L.some(Boolean)) m.engPa = L; else delete m.engPa; } this.fertig(); this.ed.panel();
  }
  // ---------- Rumpfteile (v0.44) ----------
  rumpfteilHtml(btn) {
    const L = teile(this.m), its = L.map((q, i) => [q, i]).filter((x) => x[0].t === "body");
    return '<div class="ef-ptlist">' + its.map((x) => '<button data-cbz="pt' + x[1] + '" aria-pressed="' + (this.ziel === "pt" + x[1]) + '">' + esc(x[0].n) + "</button>").join("") + "</div><h4>" + t("rtNeu") + '</h4><div class="ef-seg"><button data-cba="rtm" aria-pressed="' + !this.rtSeite + '">' + t("rtMitte") + '</button><button data-cba="rts" aria-pressed="' + this.rtSeite + '">' + t("rtSeite") + '</button></div><div class="ef-cbtools">' + ["quader", "zylinder", "halb", "tropfen", "kuppel"].map((k) => btn("rtneu_" + k, "rtForm_" + k)).join("") + "</div>" + '<div class="ef-cbtools">' + (this.ziel === "body" ? btn("rtsel", "rtSel") : "") + btn("rtlos", "rtLos") + '</div><p class="ef-dim ef-cbp">' + t("rtHint") + "</p>";
  }
  rumpfteilNeu(form) { this.cancel(); this.snap(); if (!Array.isArray(this.m.parts)) this.m.parts = []; this.m.parts.push(neuesRumpfteil(this.m, form, this.rtSeite)); this.ziel = "pt" + (this.m.parts.length - 1); this.achsMod = false; this.sel = new Set(); this.fertig(); this.modus = 3; this.alles(); }
  losTrennen() { const q = this.teil && this.teil.t === "body" ? this.teil : null; this.cancel(); this.snap(); const n = koerperTrennen(this.m, q); if (!n) { this.undoS.pop(); this.ed.app.toast(t("rtLos0")); return; } this.sel = new Set(); this.fertig(); this.ed.panel(); this.ed.app.toast(t("rtLosN").replace("{n}", n), 5000); }
  auswahlTrennen() {
    const M = this.mesh, F = this.modus === 3 ? Array.from(this.sel) : (() => { const vs = this.selVerts(), o = []; M.f.forEach((f, i) => { if (f.v.every((v) => vs.has(v))) o.push(i); }); return o; })(); if (!F.length || F.length >= M.f.length) { this.ed.app.toast(t("rtSelN"), 5000); return; }
    this.snap(); const n = herausnehmen(M, F); n.t = "body"; if (!Array.isArray(this.m.parts)) this.m.parts = []; let i = 1; while (this.m.parts.some((q) => q.n === TEIL_NAME.body + " " + i)) i++; n.n = TEIL_NAME.body + " " + i; this.m.parts.push(teilPruefen(n)); this.ziel = "pt" + (this.m.parts.length - 1); this.sel = new Set(); this.fertig(); this.ed.panel(); this.ed.app.toast(t("rtSelOk").replace("{n}", n.n), 5000);
  }
  einbauen() { const q = this.teil; if (!q || q.t !== "body" || !window.confirm(t("rtEinQ"))) return; this.snap(); const r = rumpfGanz(Object.assign({}, this.m, { parts: [q] })).body; this.m.body.p = r.p.map((v) => v.slice()); this.m.body.f = r.f; this.m.parts = this.m.parts.filter((x) => x !== q); this.elternLos(q); if (!this.m.parts.length) delete this.m.parts; this.ziel = "body"; this.sel = new Set(); this.fertig(); this.ed.panel(); }
  elternLos(q) { if (!q.id) return; teile(this.m).forEach((x) => { if (x.pa === q.id) delete x.pa; }); if (this.m.engPa) this.m.engPa = this.m.engPa.map((x) => (x === q.id ? null : x)); }
  /* L: alles, was mit der Auswahl zusammenhängt */
  verbunden() {
    const vs = this.selVerts(); if (!vs.size) { this.ed.app.toast(t("cbLinkN")); return; } const M = this.mesh, nv = new Set(); koerper(M).forEach((K) => { if (K.some((fi) => M.f[fi].v.some((i) => vs.has(i)))) K.forEach((fi) => M.f[fi].v.forEach((i) => nv.add(i))); });
    const s = new Set(); if (this.modus === 1) nv.forEach((i) => s.add(i)); else if (this.modus === 2) kantenMap(M).forEach((e, k) => { if (nv.has(e.a) && nv.has(e.b)) s.add(k); }); else M.f.forEach((f, fi) => { if (f.v.every((i) => nv.has(i))) s.add(fi); }); this.sel = s; this.kaefig(); this.ed.panel();
  }
  /* T: das Teil unter der Maus wird das bearbeitete Teil */
  teilUnterMaus() { const H = this.rayAt(this.mouse.x, this.mouse.y).intersectObjects(this.solid.children, true); for (const h of H) { if (h.object.userData.ziel && h.object.visible) { const u = h.object.userData; if (u.engI != null) this.engI = u.engI; this.setZiel(u.ziel); return; } } }
  zeigeAchse() {
    this.clear(this.helpG); const op = this.op; if (!op || op.axis == null) return;
    const a = op.axis instanceof THREE.Vector3 ? op.axis : AX[op.axis], c = op.axis instanceof THREE.Vector3 ? 0xFFA03A : AXC[op.axis];
    const g = new THREE.BufferGeometry().setFromPoints([op.piv.clone().addScaledVector(a, -30), op.piv.clone().addScaledVector(a, 30)]);
    this.helpG.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: c, depthTest: false })));
  }
  bewegen(x, y, ctrl) {
    const op = this.op, M = this.mesh, mir = this.mirror, cam = this.eng.camera;
    if (op.type === "G" || op.type === "E") {
      let dlt = new THREE.Vector3();
      if (op.axis == null) {   // frei in der Bildebene auf Höhe des Mittelpunkts
        const r = this.rect(), ndc = (px, py) => new THREE.Vector3((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1, op.ps.z).unproject(cam);
        dlt = ndc(x, y).sub(ndc(op.m0.x, op.m0.y)); if (ctrl) dlt.set(Math.round(dlt.x * 20) / 20, Math.round(dlt.y * 20) / 20, Math.round(dlt.z * 20) / 20);
      } else {
        const a = op.axis instanceof THREE.Vector3 ? op.axis : AX[op.axis], s0 = op.ps, s1 = this.scr(op.piv.clone().add(a)), vx = s1.x - s0.x, vy = s1.y - s0.y, l2 = vx * vx + vy * vy || 1;
        let k = ((x - op.m0.x) * vx + (y - op.m0.y) * vy) / l2; if (ctrl) k = Math.round(k * 20) / 20; op.val = k; dlt = a.clone().multiplyScalar(k);
      }
      if (op.ganz && op.type === "G" && this.ziel === "body" && mir) dlt.x = 0;   /* v0.47: der gespiegelte Rumpf bleibt in der Mitte */
      op.dlt = dlt;
      op.vs.forEach((i, j) => { const q = op.orig[j], p = [q[0] + dlt.x, q[1] + dlt.y, q[2] + dlt.z]; if (mir) p[0] = Math.abs(q[0]) < EPS_X ? 0 : Math.max(0, p[0]); M.p[i] = p; });
      if (op.pv) op.pv.forEach((v) => { const q = v.orig, p = [q[0] + dlt.x * v.w, q[1] + dlt.y * v.w, q[2] + dlt.z * v.w]; if (mir) p[0] = Math.abs(q[0]) < EPS_X ? 0 : Math.max(0, p[0]); M.p[v.i] = p; });
      this.kinderBewegen(op.kids, (q) => [q[0] + dlt.x, q[1] + dlt.y, q[2] + dlt.z]);
      if (op.type === "G" && this.gleiten && !op.ganz) {   /* v0.29.2: ist das ganze Teil gewählt, nicht gleiten (sonst klebt eine Kopie auf ihrer eigenen alten Form fest) */
        if (!op.tris) op.tris = this.flaechenTris(this.zielMesh(JSON.parse(op.undo)));
        const glei = (i, q) => { const p = this.aufFlaeche(M.p[i], op.tris); if (mir) p[0] = Math.abs(q[0]) < EPS_X ? 0 : Math.max(0, p[0]); M.p[i] = p; };
        op.vs.forEach((i, j) => glei(i, op.orig[j])); if (op.pv) op.pv.forEach((v) => glei(v.i, v.orig));
      }
    } else {
      const d0 = Math.hypot(op.m0.x - op.ps.x, op.m0.y - op.ps.y) || 1; let f = Math.hypot(x - op.ps.x, y - op.ps.y) / d0; if (ctrl) f = Math.round(f * 10) / 10; op.val = f;
      const o = this.off(), c = [op.piv.x - o[0], op.piv.y - o[1], op.piv.z - o[2]];
      op.vs.forEach((i, j) => { const q = op.orig[j], p = q.slice(); for (let k = 0; k < 3; k++) if (op.axis == null || op.axis === k) p[k] = c[k] + (q[k] - c[k]) * f; if (mir) p[0] = Math.abs(q[0]) < EPS_X ? 0 : Math.max(0, p[0]); M.p[i] = p; });
      if (op.pv) op.pv.forEach((v) => { const q = v.orig, p = q.slice(), fw = 1 + (f - 1) * v.w; for (let k = 0; k < 3; k++) if (op.axis == null || op.axis === k) p[k] = c[k] + (q[k] - c[k]) * fw; if (mir) p[0] = Math.abs(q[0]) < EPS_X ? 0 : Math.max(0, p[0]); M.p[v.i] = p; });
      this.kinderBewegen(op.kids, (q) => q.map((v, k) => (op.axis == null || op.axis === k ? c[k] + (v - c[k]) * f : v)));
    }
    this.rebuild(true); this.ed.status();
  }
  bestaetigen() {
    const op = this.op; if (!op) return; this.op = null; this.clear(this.helpG);
    if (op.type === "slide" || op.type === "loopdone") { this.fertig(); this.ed.status(); return; }
    this.undoS.push(op.undo); if (this.undoS.length > 80) this.undoS.shift(); this.redoS = []; this.fertig(); this.ed.status(); this.ed.panel();
  }
  cancel() {
    const op = this.op; if (!op) return; this.op = null; this.clear(this.helpG);
    if (op.type === "loop" || op.type === "place") { this.ed.status(); this.rebuild(); return; }
    if (op.type === "slide") { op.cuts.forEach((c) => this.setSlide(c, 0.5)); this.fertig(); this.ed.status(); return; }
    this.d.mdl = JSON.parse(op.undo); if (op.type === "E") this.sel = new Set(op.sel0);
    this.rebuild(); this.ed.status(); this.ed.panel();
  }
  /* Achse aus der Mausrichtung: die Weltachse, die auf dem Bildschirm am besten zur Zugrichtung passt */
  achseAusRichtung(x, y, ctrl) {
    const op = this.op, m = op.mmb, dx = x - m.x, dy = y - m.y, l = Math.hypot(dx, dy);
    if (l < 14) { if (op.axis != null && !(op.axis instanceof THREE.Vector3)) this.bewegen(x, y, ctrl); return; }
    const sc = [0, 1, 2].map((k) => { const s1 = this.scr(op.piv.clone().add(AX[k])), vx = s1.x - op.ps.x, vy = s1.y - op.ps.y; return { k: k, vx: vx, vy: vy, len: Math.hypot(vx, vy) }; });
    const mx = Math.max.apply(null, sc.map((q) => q.len)) || 1; let best = null, bv = -1;
    sc.forEach((q) => { const v = q.len > 0 ? Math.abs((q.vx * dx + q.vy * dy) / (q.len * l)) * (0.35 + 0.65 * q.len / mx) : 0; if (v > bv) { bv = v; best = q.k; } });
    if (op.axis !== best) { op.axis = best; this.zeigeAchse(); }
    this.bewegen(x, y, ctrl);
  }
  achse(k) { const op = this.op; if (!op || op.type === "slide") return; op.axis = op.axis === k ? null : k; this.zeigeAchse(); this.bewegen(this.mouse.x, this.mouse.y, false); }
  extrudieren() {
    if (this.modus !== 3 || !this.sel.size) { this.ed.app.toast(t("cbNeedF")); return; }
    const undo = JSON.stringify(this.m), faces = Array.from(this.sel), M = this.mesh;
    const n = new THREE.Vector3(); faces.forEach((fi) => { const v = flNormal(M, M.f[fi]); n.x += v[0]; n.y += v[1]; n.z += v[2]; });
    if (n.lengthSq() < 1e-9) n.set(0, 1, 0); n.normalize();
    extrude(M, faces, this.mirror);
    if (this.start("E", n)) { this.op.undo = undo; this.op.sel0 = faces; }
  }
  loeschen() {
    if (this.modus !== 3 || !this.sel.size) { this.ed.app.toast(t("cbNeedF")); return; }
    this.snap(); loescheFlaechen(this.mesh, Array.from(this.sel)); this.sel = new Set(); this.fertig(); this.ed.panel();
  }
  /* v0.29.1: Loch füllen (F). Ein Punkt oder eine Kante am Rand eines Lochs genügt: der ganze Randring wird gesucht und als eine Fläche geschlossen.
     Bei gespiegelten Teilen (Rumpf, Flügel …) darf der Rand an der Mittelebene (x = 0) offen sein – die Fläche schließt dort, die Spiegelung ergänzt die andere Hälfte.
     Die Fläche zeigt nach außen (weg von der Mitte des Teils) und übernimmt Farbe und Material der Nachbarfläche. */
  fuellen() {
    const M = this.mesh, sel = Array.from(this.selVerts());
    if (!sel.length) { this.ed.app.toast(t("cbFillNeed")); return; }
    const E = kantenMap(M), mid = (i) => this.mirror && Math.abs(M.p[i][0]) < EPS_X, nb = new Map(), kante = new Map();
    E.forEach((e, k) => { if (e.f.length !== 1 || (mid(e.a) && mid(e.b))) return; [[e.a, e.b], [e.b, e.a]].forEach((q) => { if (!nb.has(q[0])) nb.set(q[0], []); nb.get(q[0]).push(q[1]); }); kante.set(k, e.f[0]); });
    const fertigRinge = [], besucht = new Set();
    sel.forEach((s0) => {
      if (!nb.has(s0) || besucht.has(s0)) return;
      const komp = new Set([s0]), st = [s0]; while (st.length) { const a = st.pop(); nb.get(a).forEach((b) => { if (!komp.has(b)) { komp.add(b); st.push(b); } }); }
      komp.forEach((a) => besucht.add(a));
      if (Array.from(komp).some((a) => nb.get(a).length > 2)) return;   /* verzweigter Rand: nicht eindeutig */
      const enden = Array.from(komp).filter((a) => nb.get(a).length === 1);
      if (enden.length && !(enden.length === 2 && enden.every(mid))) return;   /* offener Rand, der nicht an der Mitte endet */
      let a = enden.length ? enden[0] : s0, prev = -1; const ring = [a];
      while (true) { const n = nb.get(a).find((b) => b !== prev && (ring.length < 2 || b !== ring[ring.length - 2])); if (n == null || n === ring[0]) break; if (ring.indexOf(n) >= 0) break; ring.push(n); prev = a; a = n; }
      if (ring.length < 3) return;
      const k0 = kante.get(ekey(ring[0], ring[1])), nach = k0 != null ? M.f[k0] : M.f[0];
      fertigRinge.push({ v: ring, props: nach });
    });
    if (!fertigRinge.length) { this.ed.app.toast(t("cbFillNone")); return; }
    this.snap();
    const c = [0, 0, 0]; M.p.forEach((q) => { c[0] += q[0] / M.p.length; c[1] += q[1] / M.p.length; c[2] += q[2] / M.p.length; }); if (this.mirror) c[0] = 0;
    const neu = [];
    fertigRinge.forEach((R) => {
      const f = { v: R.v.slice(), c: R.props.c || "#D9DADC", r: R.props.r == null ? 0.4 : R.props.r, m: R.props.m == null ? 0.3 : R.props.m, t: "" }, n = flNormal(M, f), fm = flMitte(M, f);
      let w = [fm[0] - c[0], fm[1] - c[1], fm[2] - c[2]]; if (this.mirror) w[0] = Math.max(0, w[0]);
      if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) f.v.reverse();
      M.f.push(f); neu.push(M.f.length - 1);
    });
    this.modus = 3; this.sel = new Set(neu); this.fertig(); this.ed.panel(); this.ed.status();
    this.ed.app.toast(t("cbFillOk").replace("{n}", neu.length));
  }
  umdrehen() { if (this.modus !== 3 || !this.sel.size) { this.ed.app.toast(t("cbNeedF")); return; } this.snap(); this.sel.forEach((fi) => this.mesh.f[fi].v.reverse()); this.fertig(); }
  // ---------- Loop Cut ----------
  loopStart() { this.cancel(); this.op = { type: "loop", n: 1, ring: null }; this.ed.status(); }
  loopVorschau(x, y) {
    const op = this.op, e = this.nearEdge(x, y, 40, this.xray); this.clear(this.helpG); op.ring = null; if (!e) return;
    const ring = kantenRing(this.mesh, e.a, e.b); if (!ring || !ring.e.length) return; op.ring = ring; op.edge = e;
    const o = this.off(), pts = [];
    for (let k = 1; k <= op.n; k++) {
      const tt = k / (op.n + 1), P = ring.e.map(([u, v]) => this.W(u, o).lerp(this.W(v, o), tt));
      for (let i = 0; i < P.length - 1; i++) pts.push(P[i], P[i + 1]); if (ring.closed && P.length > 2) pts.push(P[P.length - 1], P[0]);
      if (P.length === 1) { const w = this.W(ring.e[0][1], o).sub(this.W(ring.e[0][0], o)).multiplyScalar(0.02); pts.push(P[0].clone().sub(w), P[0].clone().add(w)); }
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts); this.helpG.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xF2D23C, depthTest: false })));
    if (this.mirror) { const g2 = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(-p.x, p.y, p.z))); this.helpG.add(new THREE.LineSegments(g2, new THREE.LineBasicMaterial({ color: 0xB89A2A, depthTest: false }))); }
  }
  loopSchneiden() {
    const op = this.op; if (!op.ring) return; const n = op.n, ring = op.ring, e = op.edge;
    const undo = JSON.stringify(this.m), ts = Array.from({ length: n }, (_, k) => (k + 1) / (n + 1)), cuts = loopCut(this.mesh, ring, ts);
    this.undoS.push(undo); if (this.undoS.length > 80) this.undoS.shift(); this.redoS = [];
    // neue Kanten auswählen (Kanten-Modus)
    this.modus = 2; this.sel = new Set(); const E = kantenMap(this.mesh);
    for (let k = 0; k < n; k++) { for (let i = 0; i < cuts.length; i++) { const j = (i + 1) % cuts.length; if (j === 0 && !ring.closed) break; const kk = ekey(cuts[i].ids[k], cuts[j].ids[k]); if (E.has(kk)) this.sel.add(kk); } }
    this.clear(this.helpG);
    if (n === 1) { const st = cuts.find((c) => (c.u === e.a && c.v === e.b) || (c.u === e.b && c.v === e.a)) || cuts[0]; this.op = { type: "slide", cuts: cuts, ref: st, undo: undo }; this.rebuild(true); }
    else { this.op = null; this.fertig(); }
    this.ed.status(); this.ed.panel();
  }
  setSlide(c, tt) { const a = this.mesh.p[c.u], b = this.mesh.p[c.v]; this.mesh.p[c.ids[0]] = [a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt, a[2] + (b[2] - a[2]) * tt]; }
  slide(x, y) {
    const op = this.op, o = this.off(), sa = this.scr(this.W(op.ref.u, o)), sb = this.scr(this.W(op.ref.v, o)), vx = sb.x - sa.x, vy = sb.y - sa.y, l2 = vx * vx + vy * vy || 1;
    const tt = clamp(((x - sa.x) * vx + (y - sa.y) * vy) / l2, 0.03, 0.97); op.cuts.forEach((c) => this.setSlide(c, tt)); this.rebuild(true);
  }
  // ---------- Reifen ----------
  setzeStart() { this.cancel(); this.op = { type: "place" }; this.ed.status(); }
  setze(x, y) {
    const r = this.rayAt(x, y), p = new THREE.Vector3(); if (!r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return;
    if (this.op.eng) { const e = this.m.engs[this.engI]; if (e) { this.snap(); e[0] = Math.round(clamp(Math.abs(p.x), 0, 30) * 100) / 100; e[2] = Math.round(clamp(p.z, -40, 40) * 100) / 100; } this.op = null; this.fertig(); this.ed.status(); this.ed.panel(); return; }
    const front = this.ziel === "tf" ? true : this.ziel === "tr" ? false : p.z >= (this.m.wf[1] + this.m.wr[1]) / 2;
    this.snap(); const w = front ? this.m.wf : this.m.wr; w[0] = Math.round(clamp(Math.abs(p.x), front ? 0 : 0.3, front ? 1.5 : 12) * 100) / 100; w[1] = Math.round(clamp(p.z, -40, 40) * 100) / 100;
    this.op = null; this.fertig(); this.ed.status(); this.ed.panel();
  }
  /* Reifen duplizieren (seit v0.15.4): kopiert das gewählte Rad (ohne Auswahl das erste) neben das Original, die Kopie ist danach gewählt und lässt sich verschieben (Zwillingsreifen, Bogie). */
  reifenDuplizieren() {
    const M = this.mesh; if (!M || !M.f.length) return; this.snap();
    const G = reifenGruppen(M), want = new Set(), vs = this.selVerts(); G.forEach((g, gi) => { if (g.v.some((i) => vs.has(i))) want.add(gi); });
    if (!want.size) want.add(0); const neuF = new Set(), neuV = new Set(), neuE = new Set();
    want.forEach((gi) => {
      const g = G[gi]; let x0 = 1e9, x1 = -1e9; g.v.forEach((i) => { x0 = Math.min(x0, M.p[i][0]); x1 = Math.max(x1, M.p[i][0]); });
      const dx = (x1 - x0) * 1.06 + 0.03, map = new Map();
      g.v.forEach((i) => { map.set(i, M.p.length); M.p.push([M.p[i][0] + dx, M.p[i][1], M.p[i][2]]); });
      g.f.forEach((fi) => { const f = M.f[fi], h = Object.assign({}, f, { v: f.v.map((i) => map.get(i)) }); if (f.rim) h.rim = Object.assign({}, f.rim); M.f.push(h); neuF.add(M.f.length - 1); h.v.forEach((a, k) => { neuV.add(a); neuE.add(ekey(a, h.v[(k + 1) % h.v.length])); }); });
    });
    this.sel = this.modus === 1 ? neuV : this.modus === 2 ? neuE : neuF; this.fertig(); this.ed.panel(); this.ed.app.toast(t("cbTdupOk"));
  }
  uebernehmen(von, nach) { this.snap(); this.m[nach] = cloneMesh(this.m[von]); if (this.ziel === nach) this.sel = new Set(); this.fertig(); }
  neuKarosserie() {
    const z = this.ziel, M = this.mesh, bb = bodyBox(M), col = (M.f.find((f) => !f.t) || {}).c; this.snap();
    if (this.istTeil) { const i = +z.slice(2), q = this.m.parts[i]; if (istLuke(q)) { this.undoS.pop(); return; } if (q.t === "body") { const nt = neuesRumpfteil(this.m, "quader", Math.min.apply(null, q.p.map((v) => v[0])) > 0.05); nt.n = q.n; if (q.id) nt.id = q.id; if (q.pa) nt.pa = q.pa; this.m.parts[i] = nt; this.sel = new Set(); this.fertig(); this.ed.panel(); return; } if (q.ganz) { delete q.ar; q.a = WINKEL_DEF[q.t].slice(); q.ax = achseAuto(q); this.fertig(); this.ed.panel(); return; } const nt = neuesTeil(this.m, q.t, q.t === "tail" ? i || 1 : i, klappeVon(this.m, q)); nt.n = q.n; if (q.id) nt.id = q.id; if (q.kl) nt.kl = q.kl; if (q.pa) nt.pa = q.pa; this.m.parts[i] = nt; }
    else if (z === "body") this.m.body = startRumpf(Math.max(4, bb.L), Math.max(0.5, bb.W / 2), (bb.y0 + bb.y1) / 2, col || this.d.color);
    else if (z === "htail" && teile(this.m).some((q) => q.ganz)) { this.m.parts = this.m.parts.filter((q) => !q.ganz); if (!this.m.parts.length) delete this.m.parts; this.m.htail = startFluegel(Math.max(0.1, bb.W * 2.5), Math.max(0.5, bb.L), Math.max(0.1, bb.H), bb.y0, col, (bb.z0 + bb.z1) / 2); }
    else if (z === "wing" || z === "htail" || z === "vtail") this.m[z] = startFluegel(Math.max(0.1, bb.W), Math.max(0.5, bb.L), Math.max(0.1, bb.H), bb.y0, col, (bb.z0 + bb.z1) / 2);
    else if (z === "eng") this.m.eng = startTriebwerk(Math.max(0.3, reifenMass(gedreht(M)).R), Math.max(1, bb.L), col);
    this.sel = new Set(); this.fertig();
  }
  // Flächen färben / Fenster / Lichter
  flaechen(fn) { if (this.modus !== 3 || !this.sel.size) { this.ed.app.toast(t("cbNeedF")); return; } this.snap(); this.sel.forEach((fi) => { const f = this.mesh.f[fi]; if (f) fn(f); }); this.fertig(); }
  // ---------- Ansicht ----------
  ansicht(v) { const c = this.cam; this.blick = v; if (this.ansEl && !this.ansEl.hidden && this.ansEl.isConnected) this.ansichtUI(this.ansEl.parentNode); if (v === "persp") { c.yaw = 0.85; c.pitch = 0.32; } else if (v === "back") { c.yaw = Math.PI; c.pitch = 0.02; } else if (v === "front") { c.yaw = 0; c.pitch = 0.02; } else if (v === "side") { c.yaw = Math.PI / 2; c.pitch = 0.02; } else if (v === "top") { c.yaw = 0; c.pitch = 1.55; } c.t.set(0, 3, 0); }
  kamera() {
    const c = this.cam, cam = this.eng.camera, cp = Math.cos(c.pitch);
    cam.position.set(c.t.x + Math.sin(c.yaw) * cp * c.dist, c.t.y + Math.sin(c.pitch) * c.dist, c.t.z + Math.cos(c.yaw) * cp * c.dist); cam.lookAt(c.t);
    if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); this.propKreis();
  }
  // ---------- Maus und Tasten (vom Auto-Ersteller weitergereicht) ----------
  down(e) {
    this.mouse = { x: e.clientX, y: e.clientY }; const op = this.op;
    if (op) {
      if (e.button === 2) { this.cancel(); return; }
      if (e.button === 1 && (op.type === "G" || op.type === "S" || op.type === "E")) { op.mmb = { x: e.clientX, y: e.clientY }; return; }   /* Mittlere Maustaste gedrückt halten + ziehen = Achse wählen (wie Blender) */
      if (e.button !== 0) { this.orbit = { x: e.clientX, y: e.clientY, pan: e.shiftKey }; return; }
      if (op.type === "loop") { this.loopSchneiden(); return; }
      if (op.type === "place") { this.setze(e.clientX, e.clientY); return; }
      this.bestaetigen(); return;
    }
    if (e.button === 1 || e.button === 2) { this.orbit = { x: e.clientX, y: e.clientY, pan: e.shiftKey }; return; }
    if (e.button === 0) this.lmb = { x: e.clientX, y: e.clientY, add: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, moved: false };
  }
  move(e) {
    this.mouse = { x: e.clientX, y: e.clientY };
    if (this.orbit) {
      const dx = e.clientX - this.orbit.x, dy = e.clientY - this.orbit.y; this.orbit.x = e.clientX; this.orbit.y = e.clientY;
      if (this.orbit.pan) { const cam = this.eng.camera, k = this.cam.dist * 0.0016, rgt = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1); this.cam.t.addScaledVector(rgt, -dx * k).addScaledVector(up, dy * k); }
      else { this.blickFrei(); this.cam.yaw -= dx * 0.008; this.cam.pitch = clamp(this.cam.pitch + dy * 0.006, -0.2, 1.56); }
      return;
    }
    const op = this.op;
    if (op && op.mmb && (op.type === "G" || op.type === "S" || op.type === "E")) { this.achseAusRichtung(e.clientX, e.clientY, e.ctrlKey); return; }
    if (op) { if (op.type === "loop") this.loopVorschau(e.clientX, e.clientY); else if (op.type === "slide") this.slide(e.clientX, e.clientY); else if (op.type === "G" || op.type === "S" || op.type === "E") this.bewegen(e.clientX, e.clientY, e.ctrlKey); return; }
    if (this.lmb) {
      const L = this.lmb; if (Math.hypot(e.clientX - L.x, e.clientY - L.y) > 5) L.moved = true;
      if (L.moved && L.alt) { const dx = e.clientX - L.x, dy = e.clientY - L.y; L.x = e.clientX; L.y = e.clientY; this.blickFrei(); this.cam.yaw -= dx * 0.008; this.cam.pitch = clamp(this.cam.pitch + dy * 0.006, -0.2, 1.56); return; }
      if (L.moved) this.box(L.x, L.y, e.clientX, e.clientY);
    }
  }
  up(e) {
    if (this.op && this.op.mmb) { this.op.mmb = null; return; }
    if (this.orbit) { this.orbit = null; return; }
    const L = this.lmb; this.lmb = null; if (!L) return; this.box(null);
    if (L.moved && L.alt) return;
    if (L.moved) this.rahmen(L.x, L.y, e.clientX, e.clientY, L.add); else if (L.ctrl) this.bereich(e.clientX, e.clientY); else this.klick(e.clientX, e.clientY, L.add, L.alt);
  }
  box(x0, y0, x1, y1) {
    let b = this.ed.root.querySelector(".ef-cbbox"); if (x0 == null) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.className = "ef-cbbox"; this.ed.root.appendChild(b); }
    b.style.left = Math.min(x0, x1) + "px"; b.style.top = Math.min(y0, y1) + "px"; b.style.width = Math.abs(x1 - x0) + "px"; b.style.height = Math.abs(y1 - y0) + "px";
  }
  wheel(e) {
    if (this.op && this.op.type === "loop") { this.op.n = clamp(this.op.n + (e.deltaY < 0 ? 1 : -1), 1, 12); this.loopVorschau(this.mouse.x, this.mouse.y); this.ed.status(); return; }
    if (this.op && this.op.pv) { this.propR = clamp(this.propR * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.05, 30); this.propSave(); this.propNeu(); this.ed.status(); return; }   // Einflussbereich
    this.cam.dist = clamp(this.cam.dist * Math.exp(e.deltaY * 0.0012), 1.2, 300);
  }
  key(e) {
    const c = e.code, ctrl = e.ctrlKey || e.metaKey;
    if (this.lkW) { if (c === "Enter" || c === "NumpadEnter") { this.lkWeiter(); return true; } if (c === "Escape") { this.lkAbbruch(); return true; } if (/^(Digit[123]|Key[GSEXFKO]|Delete)$/.test(c)) return true; if (ctrl) this.lkAbbruch(); }
    if (ctrl && c === "KeyZ") { e.shiftKey ? this.redo() : this.undo(); return true; }
    if (ctrl && c === "KeyY") { this.redo(); return true; }
    if (ctrl && c === "KeyR") { this.loopStart(); return true; }
    if (c === "Escape") { if (this.tkWahl) this.tkEnde(); else if (this.op) this.cancel(); else { this.sel = new Set(); this.kaefig(); this.ed.panel(); } return true; }
    if (c === "Enter" || c === "NumpadEnter") { if (this.op && this.op.type !== "loop" && this.op.type !== "place") this.bestaetigen(); return true; }
    if (c === "Numpad1") { this.ansicht("front"); return true; } if (c === "Numpad3") { this.ansicht("side"); return true; } if (c === "Numpad7") { this.ansicht("top"); return true; }
    if (this.op && this.op.pv && (c === "PageUp" || c === "PageDown")) { this.propR = clamp(this.propR * (c === "PageUp" ? 1.12 : 1 / 1.12), 0.05, 30); this.propSave(); this.propNeu(); this.ed.status(); return true; }
    if (c === "KeyK" && !ctrl) { this.gleitenSetzen(!this.gleiten); return true; }
    if (c === "KeyO" && !ctrl && (!this.op || this.op.type === "G" || this.op.type === "S")) { this.propToggle(); if (this.op && (this.op.type === "G" || this.op.type === "S")) { if (this.prop) { this.op.pv = []; this.propNeu(); } else { const M = this.mesh; (this.op.pv || []).forEach((q) => { M.p[q.i] = q.orig; }); this.op.pv = null; this.bewegen(this.mouse.x, this.mouse.y, false); } } return true; }
    if (this.op && (this.op.type === "G" || this.op.type === "S" || this.op.type === "E")) { const k = { KeyX: 0, KeyY: 1, KeyZ: 2 }[c]; if (k != null) { this.achse(k); return true; } if (c === "KeyG" || c === "KeyS") return true; }
    if (this.op) return c === "Space";
    if (ctrl) return false;
    if (c === "Digit1" || c === "Digit2" || c === "Digit3") { this.setModus(+c.slice(5)); return true; }
    if (c === "KeyG") { this.start("G"); return true; } if (c === "KeyS") { this.start("S"); return true; } if (c === "KeyE") { this.extrudieren(); return true; }
    if (c === "KeyL") { this.verbunden(); return true; } if (c === "KeyT") { this.teilUnterMaus(); return true; }
    if (c === "KeyF") { this.fuellen(); return true; }   /* v0.29.1: Loch füllen */
    if (c === "KeyX" || c === "Delete") { this.loeschen(); return true; } if (c === "KeyA") { if (e.altKey) { this.sel = new Set(); this.kaefig(); this.ed.panel(); } else this.alles(); return true; }
    return false;
  }
  statusText() {
    const op = this.op, gl = this.gleiten ? t("cbGlideAn") + " · " : ""; if (!op) return gl + t("cbStat");
    if (op.type === "loop") return t("cbLoopHint").replace("{n}", op.n); if (op.type === "slide") return t("cbSlide");
    if (op.type === "place") return t("cbPlaceHint").replace("{a}", t(op.eng ? "cbEng" : this.ziel === "tr" ? "cbTR" : this.ziel === "tf" ? "cbTF" : "cbWheels"));
    const ax = op.axis == null ? t("cbFree") : op.axis instanceof THREE.Vector3 ? t("cbNorm") : AXN[op.axis];
    const v = op.type === "S" ? "×" + (op.val || 1).toFixed(2) : op.dlt ? "Δ " + (op.axis == null ? op.dlt.length() : op.val).toFixed(2) + " m" : "";
    return gl + t(op.type === "G" ? "cbOpG" : op.type === "S" ? "cbOpS" : "cbOpE") + " · " + ax + " · " + v + (op.pv ? " · " + t("cbPropS").replace("{r}", this.propR.toFixed(2)) : "") + " · " + t("cbOpHint");
  }
  // ---------- Seitenleiste ----------
  /* v0.29: aufklappbarer Abschnitt; der Titel ist das erste <h4> im Inhalt (oder title), Zustand bleibt gespeichert */
  sec(key, html, title, extra) {
    let ti = title || "", body = html;
    if (!title) { const m0 = /^<h4>([\s\S]*?)<\/h4>/.exec(html); if (m0) { ti = m0[1]; body = html.slice(m0[0].length); } }
    const auf = this.secAuf[key] != null ? this.secAuf[key] : false;
    return '<details class="ef-cbsec" data-sec="' + key + '"' + (auf ? " open" : "") + "><summary>" + ti + (extra || "") + '</summary><div class="ef-cbsecb">' + body + "</div></details>";
  }
  panelHtml(fmt) {
    const m = this.m, M = this.mesh, seg = (attr, opts, cur) => '<div class="ef-seg">' + opts.map((o) => '<button data-' + attr + '="' + o[0] + '" aria-pressed="' + (o[0] === cur) + '">' + t(o[1]) + "</button>").join("") + "</div>";
    const sl = (k, lab, mn, mx, st, v, u) => '<label class="ef-row"><span>' + t(lab) + ' <em id="cbv-' + k + '">' + fmt(v, st) + u + '</em></span><input type="range" data-cb="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '"></label>';
    const btn = (a, lab, key) => '<button data-cba="' + a + '">' + t(lab) + (key ? " <kbd>" + key + "</kbd>" : "") + "</button>";
    this.popFmt = fmt;
    /* 1. Bauteil wählen (immer offen) */
    let h = "<h4>" + t("secPart") + "</h4>" + seg("cbz", [["body", "cbBody"], ["wing", "cbWing"], ["htail", "cbHT"], ["vtail", "cbVT"], ["eng", "cbEng"], ["tf", "cbTF"], ["tr", "cbTR"]], this.ziel);
    /* 2a. Rumpfteile und Parent (v0.44) */
    h += this.sec("rteile", this.rumpfteilHtml(btn), t("rtH"), ' <small class="ef-dim">' + teile(m).filter((q) => q.t === "body").length + "</small>");
    h += this.sec("luken", this.lukenHtml(btn), t("lkH"), ' <small class="ef-dim">' + luken(m).length + "</small>");   /* v0.45 */
    /* 2. Bewegliche Teile: Liste je Art, Hinzufügen, Vorschau. Einstellungen eines Teils im eigenen Fenster */
    h += this.sec("parts", this.teileHtml(seg, btn, sl), t("ptH2"), ' <small class="ef-dim">' + teile(m).filter((q) => q.t !== "body" && q.t !== "luke").length + "</small>");
    if (!this.istTeil && this.ziel !== "tf" && this.ziel !== "tr") h += this.sec("parent", this.elternHtml(btn), t("paH"));
    /* 2b. Fenster und Türen (v0.30) */
    h += this.sec("fentuer", this.ftHtml(sl, btn), t("ftH"), ' <small class="ef-dim">' + (fensterReihen(m).length + tuerReihen(m).length) + "</small>");
    /* 3. Auswahl und Werkzeuge */
    h += this.sec("tools", seg("cbm", [[1, "cbV"], [2, "cbE"], [3, "cbF"]], this.modus) + '<div class="ef-cbtools">' + btn("loop", "cbLoop", "Strg+R") + btn("ext", "cbExt", "E") + btn("move", "cbMove", "G") + btn("scale", "cbScale", "S") + btn("del", "cbDel", "X") + btn("all", "cbAll", "A") + btn("flip", "cbFlip") + btn("fill", "cbFill", "F") + btn("link", "cbLink", "L") + "</div>" +
      '<p class="ef-dim ef-cbp">' + t("cbAxis") + "</p>", t("secTools"), (this.gleiten ? ' <small class="ef-glon">' + t("cbGlideAn") + "</small>" : "") + ' <small class="ef-dim">' + t("cbN").replace("{n}", this.sel.size) + "</small>");
    /* 4. Fläche und Material */
    const fs = this.modus === 3 ? Array.from(this.sel).map((i) => M.f[i]).filter(Boolean) : [], f0 = fs[0];
    let fh = "";
    if (f0) {
      fh += '<label class="ef-row ef-cecol"><span>' + t("cbCol") + '</span><input type="color" data-cb="col" value="' + esc(f0.c || "#888888") + '"></label>' +
        sl("rough", "cbRough", 0, 1, 0.01, f0.r == null ? 0.5 : f0.r, "") + sl("metal", "cbMetal", 0, 1, 0.01, f0.m == null ? 0 : f0.m, "") +
        '<div class="ef-cbtools ef-cbmat">' + ["", "win", "fl", "rl"].map((k, i) => '<button data-cbt="' + k + '" aria-pressed="' + (fs.every((f) => (f.t || "") === k)) + '">' + t(["cbLack", "cbWin", "cbFL", "cbRL"][i]) + "</button>").join("") + "</div>" +
        (this.mirror ? '<button class="ef-cbwide" data-cba="allcol">' + t("cbAllCol") + "</button>" : "");
    } else fh += '<p class="ef-dim ef-cbp">' + t("cbFaceHint") + "</p>";
    h += this.sec("face", fh, t("cbFace"));
    /* 5. Je nach Bauteil: Antrieb, Triebwerks-Positionen, Felge/Fan, Flügelbiegung, eingefahrene Lage */
    if (this.ziel === "eng") h += this.sec("antrieb", this.antriebHtml(sl, fmt, btn), t("secAntrieb"));
    if (this.ziel === "eng") {
      const E = m.engs, i = clamp(this.engI, 0, E.length - 1), e = E[i];
      let eh = '<div class="ef-seg">' + E.map((_, k) => '<button data-cbei="' + k + '" aria-pressed="' + (k === i) + '">' + (k + 1) + "</button>").join("") + "</div>";
      if (e) eh += sl("ex", "cbEX", 0, 30, 0.05, e[0], " m") + sl("ey", "cbEY", 0, 12, 0.05, e[1], " m") + sl("ez", "cbEZ", -40, 40, 0.05, e[2], " m");
      eh += '<div class="ef-cbtools">' + btn("eadd", "cbEAdd") + (E.length > 1 ? btn("edel", "cbEDel") : "") + btn("eplace", "cbEPlace") + "</div>";
      h += this.sec("engs", eh, t("cbEngs"), ' <small class="ef-dim">' + t("cbEngN").replace("{n}", anzahlTriebwerke(m)) + "</small>");
    }
    if (!this.mirror && !(this.ziel === "eng" && istProp(m))) h += this.sec("rim", this.felgenHtml(fs, sl, fmt));
    if (this.ziel === "wing") h += this.sec("flex", this.flexHtml(sl, btn));
    if (this.ziel === "body" || this.ziel === "wing") h += this.sec("brk", this.brkHtml(sl, btn));   /* v0.35 */
    if (this.ziel === "tf" || this.ziel === "tr") {   /* seit v0.12: eingefahrene Lage je Fahrwerk */
      const E = einfahrLage(m, this.ziel === "tf");
      h += this.sec("ein", sl("evor", "cbEVor", 0, 100, 1, Math.round(this.einVor * 100), " %") +
        sl("erx", "cbERX", -180, 180, 1, E.rx, "°") + sl("erz", "cbERZ", -180, 180, 1, E.rz, "°") + sl("ery", "cbERY", -180, 180, 1, E.ry, "°") +
        sl("edx", "cbEDX", -6, 6, 0.05, E.dx, " m") + sl("edy", "cbEDY", -2, 6, 0.05, E.dy, " m") + sl("edz", "cbEDZ", -8, 8, 0.05, E.dz, " m") +
        '<div class="ef-seg"><button data-cba="ehide" aria-pressed="' + !!E.hide + '">' + t("cbEHide") + "</button></div>" + '<p class="ef-dim ef-cbp">' + t("cbEHint") + "</p>", t("cbEin").replace("{n}", t(this.ziel === "tf" ? "cbEinB" : "cbEinH")));
    }
    /* 6. Fahrwerks-Positionen (offen, wenn ein Fahrwerk gewählt ist) */
    const wh = sl("xf", "cbXF", 0, 1.5, 0.01, m.wf[0], " m") + sl("zf", "cbZF", -40, 40, 0.05, m.wf[1], " m") + sl("xr", "cbXR", 0.3, 12, 0.01, m.wr[0], " m") + sl("zr", "cbZR", -40, 40, 0.05, m.wr[1], " m") + sl("gy", "cbGY", 0.8, 8, 0.05, m.gy, " m") +
      '<div class="ef-cbtools">' + btn("place", "cbPlace") + btn("tdup", "cbTdup") + btn("f2r", "cbF2R") + btn("r2f", "cbR2F") + "</div>";
    h += this.sec(this.ziel === "tf" || this.ziel === "tr" ? "wheelsG" : "wheels", wh + '<div class="ef-seg"><button data-cba="fest" aria-pressed="' + !!m.fest + '">' + t("cbFest") + '</button></div><p class="ef-dim ef-cbp">' + t("cbFestH") + "</p>", t("cbWheels"));
    /* 7. Hilfen beim Bearbeiten: Gleiten, Proportional */
    const gh = "<h4>" + t("cbGlide") + ' <small class="ef-dim">K</small></h4><div class="ef-seg"><button data-cba="glon" aria-pressed="' + this.gleiten + '">' + t("cbPropOn") + '</button><button data-cba="gloff" aria-pressed="' + !this.gleiten + '">' + t("cbPropOff") + '</button></div><p class="ef-dim ef-cbp">' + t("cbGlideHint") + "</p>" +
      "<h4>" + t("cbProp") + ' <small class="ef-dim">' + t("cbPropKey") + "</small></h4>" + '<div class="ef-seg"><button data-cba="propon" aria-pressed="' + this.prop + '">' + t("cbPropOn") + '</button><button data-cba="propoff" aria-pressed="' + !this.prop + '">' + t("cbPropOff") + "</button></div>" +
      (this.prop ? sl("propR", "cbPropR", 0.1, 30, 0.1, this.propR, " m") + sl("propH", "cbPropH", 0, 100, 5, Math.round(this.propH * 100), " %") : "") + '<p class="ef-dim ef-cbp">' + t("cbPropHint") + "</p>";
    h += this.sec("help", gh, t("secHelp"), ' <small class="ef-dim">' + (this.gleiten ? "K" : "") + (this.prop ? " O" : "") + "</small>");
    const ms = masse(m);
    h += '<p class="ef-cbinfo">' + t("cbInfo").replace("{l}", fmt(ms.L, 0.1) + " m").replace("{b}", fmt(ms.span, 0.1) + " m").replace("{h}", fmt(ms.H, 0.1) + " m").replace("{w}", fmt(m.wf[1] - m.wr[1], 0.1) + " m").replace("{n}", anzahlTriebwerke(m)) + "</p>";
    if ((this.mirror && !istLuke(this.teil)) || this.ziel === "eng") h += '<button class="ef-cbwide ef-dangerl" data-cba="newbody">' + t("cbReset") + "</button>";
    return h;
  }
  /* v0.29: Einstellungen des gewählten beweglichen Teils in einem eigenen, verschiebbaren Fenster */
  popup(root, aus) {
    const on = !aus && ((this.istTeil && !!this.teil) || !!this.lkW); let P = this.popEl;
    if (!on) { if (P) P.hidden = true; return; }
    const fmt = this.popFmt || ((v) => String(v));
    const sl = (k, lab, mn, mx, st, v, u) => '<label class="ef-row"><span>' + t(lab) + ' <em id="cbv-' + k + '">' + fmt(v, st) + u + '</em></span><input type="range" data-cb="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + v + '"></label>';
    const btn = (a, lab) => '<button data-cba="' + a + '">' + t(lab) + "</button>";
    if (!P || !P.isConnected) { P = this.popEl = document.createElement("div"); P.className = "ef-ptpop"; root.appendChild(P); verschiebbar(P, ".ef-ptpoph", "ptpop"); P.hidden = true; }
    const neu = P.hidden, sc = P.querySelector(".ef-ptpopb") ? P.querySelector(".ef-ptpopb").scrollTop : 0;
    if (this.lkW) { P.innerHTML = this.lkWHtml(); P.hidden = false; if (neu) platzieren(P, "ptpop"); return; }
    P.innerHTML = '<div class="ef-ptpoph"><b>' + esc(this.teil.n) + '</b><small>' + t({ flap: "ptFlap", brake: "ptBrake", ail: "ptAil", elev: "ptElev", tail: "ptTail", rud: "ptRud", track: "ptTrack", body: "ptBody", luke: "lkH" }[this.teil.t]) + '</small><button data-cba="ptclose" title="' + t("ptClose") + '">×</button></div><div class="ef-ptpopb">' + this.teilHtml(sl, btn) + "</div>";
    P.hidden = false; if (neu) platzieren(P, "ptpop"); P.querySelector(".ef-ptpopb").scrollTop = sc;
  }
  /* v0.39.4: Ansicht als eigener Ausklapper oben rechts im Bild (nicht mehr in der Liste) */
  ansichtUI(root, aus) {
    let A = this.ansEl; if (aus) { if (A) A.hidden = true; return; }
    if (!A || !A.isConnected) { A = this.ansEl = document.createElement("div"); A.className = "ef-ceans"; root.appendChild(A); }
    const b = (a, lab, key, an) => '<button data-cba="' + a + '"' + (an == null ? "" : ' aria-pressed="' + an + '"') + ">" + t(lab) + (key ? " <kbd>" + key + "</kbd>" : "") + "</button>", v = this.blick || "persp";
    A.hidden = false; A.classList.toggle("ef-auf", !!this.ansAuf);
    A.innerHTML = '<button class="ef-ceansk" data-cba="ansicht" aria-expanded="' + !!this.ansAuf + '" title="' + t("cbViewT") + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>' + t("cbView") + "<i>" + (this.ansAuf ? "▴" : "▾") + "</i></button>" +
      (this.ansAuf ? '<div class="ef-ceansb"><div class="ef-ceansg">' + b("vpersp", "cbPersp", "", v === "persp") + b("vfront", "cbFront", "Num1", v === "front") + b("vback", "cbBack", "", v === "back") + b("vside", "cbSide", "Num3", v === "side") + b("vtop", "cbTop", "Num7", v === "top") + '</div><div class="ef-ceansg">' + b("xray", "cbXray", "", this.xray) + b("road", "cbRoad", "", this.road) + '</div><p class="ef-dim">' + t("cbRoadHint") + '</p><div class="ef-ceansg ef-ceanh"><b>' + t("cbHg") + "</b>" + HG_LISTE.map((k) => '<button data-hg="' + k + '" title="' + t("cbHgT") + '" aria-pressed="' + (this.hgK === k) + '">' + t("cbHg_" + k) + "<small>" + HG[k].W + "×" + HG[k].D + "×" + String(HG[k].H).replace(".", PR.lang === "en" ? "." : ",") + " m</small></button>").join("") + '</div><p class="ef-hgt">' + this.hangarText() + "</p></div>" : "");
    if (!A._hg) { A._hg = true;   /* v0.43: Hangar-Grenzen, solange man drückt; kurzer Klick lässt sie stehen */
      A.addEventListener("pointerdown", (e) => { const b = e.target.closest("[data-hg]"); if (!b) return; e.preventDefault(); const k = b.getAttribute("data-hg"), war = this.hgK, T0 = performance.now(); this.hangarZeigen(k); const auf = () => { window.removeEventListener("pointerup", auf); window.removeEventListener("pointercancel", auf); if (performance.now() - T0 > 350 || war === k) this.hangarZeigen(null); }; window.addEventListener("pointerup", auf); window.addEventListener("pointercancel", auf); });
      A.addEventListener("keydown", (e) => { const b = e.target.closest("[data-hg]"); if (b && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); const k = b.getAttribute("data-hg"); this.hangarZeigen(this.hgK === k ? null : k); } });
    }
  }
  /* Grenzen eines Spieler-Hangars um das Flugzeug (v0.43): Kasten der lichten Maße, mittig zur Flugzeuglänge; grün = passt, rot = passt nicht */
  hangarMasse() { const q = masse(this.m); let a = 1e9, b = -1e9; [q.body, q.wing, q.htail, q.vtail].forEach((x) => { if (x && isFinite(x.z0) && isFinite(x.z1)) { a = Math.min(a, x.z0); b = Math.max(b, x.z1); } }); return { B: q.span, L: q.L, H: q.H, z: a < b ? (a + b) / 2 : 0 }; }
  hangarText() { if (!this.hgK) return ""; const h = HG[this.hgK], q = this.hangarMasse(), X = [], nf = (v) => v.toFixed(1).replace(".", PR.lang === "en" ? "." : ","); if (q.B > h.W) X.push(t("cbHgB") + " +" + nf(q.B - h.W) + " m"); if (q.L > h.D) X.push(t("cbHgL") + " +" + nf(q.L - h.D) + " m"); if (q.H > h.H) X.push(t("cbHgH") + " +" + nf(q.H - h.H) + " m"); return X.length ? '<b class="ef-schl">✕ ' + t("cbHgNein").replace("{x}", X.join(", ")) + "</b>" : '<b class="ef-gut">✓ ' + t("cbHgJa") + "</b> (" + nf(q.B) + " × " + nf(q.L) + " × " + nf(q.H) + " m)"; }
  hangarZeigen(k) {
    if (this.hgG) { this.g.remove(this.hgG); this.hgG.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); this.hgG = null; } this.hgK = k;
    if (k) { const h = HG[k], q = this.hangarMasse(); this.hgG = grenzen(k, passt(h, q.B, q.L, q.H) ? 0x5FCB6E : 0xED6A5E); this.hgG.position.z = q.z; this.g.add(this.hgG); }
    if (this.ansEl && this.ansEl.isConnected && !this.ansEl.hidden) { const A = this.ansEl; A.querySelectorAll("[data-hg]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-hg") === k))); const T = A.querySelector(".ef-hgt"); if (T) T.innerHTML = this.hangarText(); }
  }
  blickFrei() { if (!this.blick || this.blick === "persp") return; this.blick = "persp"; if (this.ansEl && this.ansEl.isConnected && !this.ansEl.hidden) this.ansichtUI(this.ansEl.parentNode); }
  popupWeg() { if (this.popEl) { this.popEl.remove(); this.popEl = null; } }
  // Felgen-Modifier (seit Raycrr v0.14): nur bei genau einer runden Mittelfläche im Rad
  felgenHtml(fs, sl, fmt) {
    const M = this.mesh, f0 = fs.length === 1 ? fs[0] : null, ok = f0 && this.istRim(M, f0), E = this.ziel === "eng", T = (a, b) => t(E ? b : a);
    let h = "<h4>" + T("cbRim", "cbFan") + "</h4>";
    if (!ok) return h + '<p class="ef-dim ef-cbp">' + T("cbRimHint", "cbFanHint") + '</p><button class="ef-cbwide" data-cba="rimpick">' + T("cbRimPick", "cbFanPick") + "</button>";
    if (!f0.rim) return h + '<p class="ef-dim ef-cbp">' + T("cbRimInfo", "cbFanInfo") + '</p><button class="ef-cbwide" data-cba="rimon">' + T("cbRimMake", "cbFanMake") + "</button>";
    const p = Object.assign({}, RIM_DEF, E ? { sp: RIM_FAN.sp } : {}, f0.rim), pc = (v) => Math.round(v * 100);
    const chk = (k, lab) => '<label class="ef-row ef-cechk"><input type="checkbox" data-cb="rim.' + k + '"' + (p[k] ? " checked" : "") + "> <span>" + t(lab) + "</span></label>";
    const col = (k, lab) => '<label class="ef-row ef-cecol"><span>' + t(lab) + '</span><input type="color" data-cb="rim.' + k + '" value="' + esc(p[k]) + '"></label>';
    h += '<div class="ef-cbtools ef-cbrim">' + RIM_STILE.map((k) => '<button data-cbrs="' + k + '" aria-pressed="' + (p.st === k) + '">' + t("rs_" + k) + "</button>").join("") + "</div>";
    h += (p.st !== "scheibe" || true ? sl("rim.n", "rn", 2, 20, 1, p.n, "") : "") + sl("rim.bw", "rbw", 5, 100, 1, pc(p.bw), " %") +
      (p.st !== "scheibe" ? sl("rim.tp", "rtp", 20, 250, 5, pc(p.tp), " %") : "") + sl("rim.tw", "rtw", -100, 100, 1, pc(p.tw), " %") +
      sl("rim.dp", "rdp", 0, 120, 1, Math.round(p.dp * 1000), " mm") + sl("rim.th", "rth", 4, 60, 1, Math.round(p.th * 1000), " mm") +
      sl("rim.hub", "rhub", 10, 50, 1, pc(p.hub), " %") + sl("rim.lip", "rlip", 0, 30, 1, pc(p.lip), " %") +
      (E ? sl("rim.sp", "rsp", 0, 500, 5, pc(p.sp), " %") + '<p class="ef-dim ef-cbp">' + t("rspHint") + "</p>" :   /* Triebwerk (v0.13): Spinner statt Muttern/Kappe/Bremse */
      '<label class="ef-row"><span>' + t("rnuts") + '</span></label><div class="ef-seg ef-cbnuts">' + [0, 4, 5, 6, 8].map((v) => '<button data-cbrn="' + v + '" aria-pressed="' + (p.nuts === v) + '">' + v + "</button>").join("") + "</div>" +
      chk("cap", "rcap") + chk("bk", "rbk")) + col("c", "rc") + sl("rim.rg", "rrg", 0, 100, 1, pc(p.rg), " %") + sl("rim.mt", "rmt", 0, 100, 1, pc(p.mt), " %") + col("bg", "rbg") +
      '<button class="ef-cbwide ef-dangerl" data-cba="rimoff">' + T("cbRimDel", "cbFanDel") + "</button>";
    return h;
  }
  /* Liste der beweglichen Teile nach Art (v0.22, seit v0.29 mit Quer- und Höhenrudern), Knöpfe zum Hinzufügen, Vorschau */
  teileHtml(seg, btn, sl) {
    const L = teile(this.m); let h = "";
    [["flap", "ptGrF", "ptNewF"], ["track", "ptGrK", "ptNewK"], ["brake", "ptGrB", "ptNewB"], ["ail", "ptGrA", "ptNewA"], ["elev", "ptGrE", "ptNewE"], ["tail", "ptGrT", "ptNewT"], ["rud", "ptGrR", "ptNewR"]].forEach((g) => {
      const its = L.map((q, i) => [q, i]).filter((x) => x[0].t === g[0]);
      h += '<div class="ef-ptgr"><span>' + t(g[1]) + '</span><div class="ef-ptlist">' + its.map((x) => '<button data-cbz="pt' + x[1] + '" aria-pressed="' + (this.ziel === "pt" + x[1]) + '">' + esc(x[0].n) + "</button>").join("") +
        '<button class="ef-ptadd" data-cba="ptnew_' + g[0] + '">' + t(g[2]) + "</button></div></div>";
    });
    h += '<p class="ef-dim ef-cbp">' + t(L.some((q) => q.t !== "body") ? "ptOpenHint" : "ptNone") + "</p>";
    /* Vorschau (seit v0.22.2 mit festen Stufen wie im Flug), wirkt auf alle Teile der Art */
    const stufen = (typ, lab, cur, pre) => "<h4>" + t(lab) + '</h4><div class="ef-seg">' + STUFEN[typ].map((v, i) => '<button data-cba="' + pre + i + '" aria-pressed="' + (Math.abs(v - cur) < 1e-6) + '">' + STUFEN_TXT[typ][i] + "</button>").join("") + "</div>";
    if (L.some((q) => q.t === "flap")) h += stufen("flap", "ptVorF", this.vorF, "pvf_");
    if (L.some((q) => q.t === "brake")) h += stufen("brake", "ptVorB", this.vorB, "pvb_");
    if (L.some((q) => q.t === "ail" || q.t === "tail")) h += this.steuerVor("pv.a", "ptVorA", this.vorA, "ptLinks", "ptRechts");
    if (L.some((q) => q.t === "elev" || q.t === "tail")) h += this.steuerVor("pv.e", "ptVorE", this.vorE, "ptRunter", "ptHoch");
    if (L.some((q) => q.t === "rud")) h += this.steuerVor("pv.r", "ptVorR", this.vorR, "ptNL", "ptNR");
    return h;
  }
  /* Vorschau-Regler passend zur Art des gewählten Ruders */
  steuerVorTeil(q) { if (q.t === "tail") return this.steuerVor("pv.e", "ptVorE", this.vorE, "ptRunter", "ptHoch") + this.steuerVor("pv.a", "ptVorA", this.vorA, "ptLinks", "ptRechts"); return q.t === "ail" ? this.steuerVor("pv.a", "ptVorA", this.vorA, "ptLinks", "ptRechts") : q.t === "rud" ? this.steuerVor("pv.r", "ptVorR", this.vorR, "ptNL", "ptNR") : this.steuerVor("pv.e", "ptVorE", this.vorE, "ptRunter", "ptHoch"); }
  /* Fenster und Türen (v0.30): Listen, Einstellungen der gewählten Reihe, Tür-Vorschau */
  ftHtml(sl, btn) {
    const m = this.m, F = fensterReihen(m), T = tuerReihen(m), S = this.ftSel, q = this.ftReihe, fo = this.ftInfo, cm = (v) => Math.round(v * 100);
    const liste = (L, k, lab, neu) => '<div class="ef-ptgr"><span>' + t(lab) + '</span><div class="ef-ptlist">' + L.map((r, i) => '<button data-cba="fts_' + k + "_" + i + '" aria-pressed="' + !!(S && S.k === k && S.i === i) + '">' + t("ftReihe").replace("{i}", i + 1).replace("{n}", r.n) + "</button>").join("") + '<button class="ef-ptadd" data-cba="ftnew_' + k + '">' + t(neu) + "</button></div></div>";
    let h = liste(F, "fen", "ftFen", "ftNewF") + liste(T, "tuer", "ftTuer", "ftNewT");
    h += '<div class="ef-ftstat">' + this.ftStatHtml() + "</div>";
    if (q) {
      const f = S.k === "fen", p = f ? "fw." : "td.", TY = f ? FEN_TYPEN : TUER_STILE;
      h += '<div class="ef-ftbox"><h4>' + t(f ? "ftTyp" : "ftStil") + '</h4><div class="ef-seg">' + Object.keys(TY).map((k) => '<button data-cba="fttyp_' + k + '" aria-pressed="' + (q.typ === k) + '">' + esc(TY[k].n[PR_LANG() === "en" ? 1 : 0]) + "</button>").join("") + "</div>";
      h += sl(p + "n", "ftN", 1, f ? 120 : 12, 1, q.n, "") + sl(p + "z", "ftZ", -60, 60, 0.01, q.z, " m") + sl(p + "dz", "ftDZ", f ? 0.1 : 0.5, f ? 3 : 60, 0.01, q.dz, " m") + sl(p + "y", "ftY", -1, 12, 0.01, q.y, " m") +
        sl(p + "w", "ftW", f ? 5 : 30, f ? 120 : 300, 1, cm(q.w), " cm") + sl(p + "h", "ftHh", f ? 5 : 30, f ? 150 : 350, 1, cm(q.h), " cm") + sl(p + "r", "ftR", 0, 100, 1, cm(q.r), " %") + sl(p + "d", "ftD", f ? 1 : 12, f ? 30 : 40, 1, cm(q.d), " cm");
      if (f) h += sl(p + "gap", "ftGap", 0, 150, 1, cm(q.gap), " cm");
      else {
        const A = q.a;
        h += '<div class="ef-seg"><button data-cba="ftfen" aria-pressed="' + !!q.fen + '">' + t("ftTFen") + "</button></div>";
        h += "<h4>" + t("ftAn") + '</h4><p class="ef-dim ef-cbp">' + t("ftAnHint") + "</p>" +
          '<div class="ef-ptst"><b>' + t("ftS1") + "</b>" + sl("ta.o", "ftO", 0, 100, 1, cm(A.o), " cm") + sl("ta.u", "ftU", -30, 30, 1, cm(A.u), " cm") + sl("ta.t1", "ftT1", 0.1, 6, 0.1, A.t1, " s") + "</div>" +
          '<div class="ef-ptst"><b>' + t("ftS2") + "</b>" + '<p class="ef-dim ef-cbp">' + t("ftSch") + "</p>" + sl("ta.sl", "ftSl", -300, 300, 1, cm(A.sl || 0), " cm") + sl("ta.sa", "ftSa", -30, 150, 1, cm(A.sa || 0), " cm") + sl("ta.sh", "ftSh", -100, 250, 1, cm(A.sh || 0), " cm") + '<div class="ef-seg"><button data-cba="ftpar">' + t("ftPar") + '</button></div><p class="ef-dim ef-cbp">' + t("ftDr") + '</p><div class="ef-seg"><span class="ef-ftlab">' + t("ftHg") + '</span><button data-cba="fthg_v" aria-pressed="' + (A.hg !== "h") + '">' + t("ftHgV") + '</button><button data-cba="fthg_h" aria-pressed="' + (A.hg === "h") + '">' + t("ftHgH") + "</button></div>" +
          sl("ta.hx", "ftHx", -30, 150, 1, cm(A.hx), " cm") + sl("ta.hz", "ftHz", -50, 150, 1, cm(A.hz), " cm") + sl("ta.w", "ftWk", -180, 180, 1, A.w, "°") + sl("ta.t2", "ftT2", 0.1, 8, 0.1, A.t2, " s") + "</div>";
      }
      h += '<div class="ef-cbtools ef-ptfoot">' + btn("ftdup", "ftDup") + '<button class="ef-dangerl" data-cba="ftdel">' + t("ftDel") + "</button></div></div>";
    }
    if (T.length) h += "<h4>" + t("ftVor") + "</h4>" + sl("tv", "ftVor", 0, 100, 1, Math.round(this.vorT * 100), " %") + '<div class="ef-seg">' + [["ftv_0", "ftZu"], ["ftv_1", "ftNach1"], ["ftv_2", "ftOffen"]].map((x) => '<button data-cba="' + x[0] + '">' + t(x[1]) + "</button>").join("") + "</div>";
    return h;
  }
  ftStatHtml() {
    const fo = this.ftInfo; if (!fo) return '<p class="ef-dim ef-cbp">' + t("ftHint") + "</p>";
    let h = '<p class="ef-cbp">' + t("ftStat").replace("{f}", fo.n.fen).replace("{t}", fo.n.tuer) + "</p>"; if (fo.wegTuer) h += '<p class="ef-dim ef-cbp">' + t("ftWeg").replace("{n}", fo.wegTuer) + "</p>";
    if (fo.fehl.fen + fo.fehl.tuer) h += '<p class="ef-cbp ef-ftwarn">' + t("ftFehl").replace("{n}", fo.fehl.fen + fo.fehl.tuer) + "</p>";
    return h;
  }
  /* Vorschau-Regler für Querruder/Höhenruder: −100 … +100 % */
  steuerVor(k, lab, v, a, b) {
    return '<label class="ef-row"><span>' + t(lab) + ' <em id="cbv-' + k + '">' + Math.round(v * 100) + ' %</em></span><input type="range" data-cb="' + k + '" min="-100" max="100" step="1" value="' + Math.round(v * 100) + '"></label><div class="ef-ptlr"><span>← ' + t(a) + "</span><span>" + t(b) + " →</span></div>";
  }
  /* Einstellungen des gewählten Teils (im Teil-Fenster): Art, Achse (festlegen oder bearbeiten), Winkel/Ausschläge */
  /* Name einer Klappe, bei gleichen Namen mit Nummer (v0.41) */
  klName(k) { const G = teile(this.m).filter((x) => x.t === "flap" && x.n === k.n); return k.n + (G.length > 1 ? " (" + (G.indexOf(k) + 1) + ")" : ""); }
  /* Flaptrack mit einer Klappe verbinden (v0.41): Auswahl starten, Klick im Bild auswerten, verbinden */
  tkStart() { if (!teile(this.m).some((x) => x.t === "flap")) { this.ed.app.toast(t("tkKeine"), 6000); return; } this.vorF = 0; this.tkWahl = true; this.teileVorschau(); this.kaefig(); this.ed.panel(); }
  tkEnde() { if (!this.tkWahl) return; this.tkWahl = false; this.kaefig(); this.ed.panel(); }
  tkKlick(x, y) {
    let best = null, d = 1e9; const ray = this.rayAt(x, y); teile(this.m).forEach((q) => { if (q.t !== "flap") return; const h = ray.intersectObject(this.klNetz(q), false)[0]; if (h && h.distance < d) { d = h.distance; best = q; } }); if (best) this.tkVerbinden(best);
  }
  klNetz(q) { const p = []; q.f.forEach((f) => dreiecke(q, f).forEach((tr) => [1, -1].forEach((sg) => tr.forEach((i) => p.push(q.p[i][0] * sg, q.p[i][1], q.p[i][2]))))); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x4FD8E8, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthTest: false, depthWrite: false })); }
  tkVerbinden(k) { const q = this.teil; if (!q || q.t !== "track") return; this.snap(); binden(this.m, q, k); this.tkWahl = false; this.fertig(); this.ed.panel(); if (k) this.ed.app.toast(t("tkDran").replace("{k}", this.klName(k)), 5000); }
  teilHtml(sl, btn) {
    const q = this.teil, steuer = istSteuer(q), rg = WINKEL_MAX[q.t], ru = q.t === "rud";
    const name = '<label class="ef-row"><span>' + t("ptName") + '</span><input type="text" data-cb="ptn" maxlength="28" value="' + esc(q.n || "") + '"></label>', par = "<h4>" + t("paH") + "</h4>" + this.elternHtml(btn);
    if (q.t === "luke") return this.lukeHtml(q, sl, btn, name);
    if (q.t === "body") return name + par + '<h4>' + t("cbEdit") + '</h4><div class="ef-cbtools">' + btn("rtlos", "rtLos") + btn("rtein", "rtEin") + '</div><div class="ef-cbtools ef-ptfoot">' + btn("ptdup", "ptDup") + '<button class="ef-dangerl" data-cba="ptdel">' + t("ptDel") + "</button></div>";   /* Rumpfteil (v0.44) */
    const art = '<div class="ef-seg ef-pttyp">' + TYPEN.filter((ty) => ty !== "body" && ty !== "luke").map((ty) => '<button data-cba="ptt_' + ty + '" aria-pressed="' + (q.t === ty) + '">' + t({ flap: "ptFlap", brake: "ptBrake", ail: "ptAil", elev: "ptElev", tail: "ptTail", rud: "ptRud", track: "ptTrack" }[ty]) + "</button>").join("") + "</div>";
    let h = (this.achsNur ? "" : name) + "<h4>" + t("ptTyp") + "</h4>" + art;
    if (q.t === "track") {   /* Flaptrack (v0.39.5): Klappe wählen, Knick, Mitgehen, Lage, Vorschau */
      const L = teile(this.m), K = L.filter((x) => x.t === "flap"), kl = klappeVon(this.m, q), X = teilXB(q), g = (a, lab, on) => '<button data-cba="' + a + '" aria-pressed="' + on + '">' + lab + "</button>", wahl = this.tkWahl && K.length;
      h += "<h4>" + t("tkB") + "</h4>";
      if (wahl) h += '<p class="ef-cbp">' + t("tkWahl") + '</p><div class="ef-ptlist">' + K.map((x) => g("tkb_" + L.indexOf(x), esc(this.klName(x)), kl === x)).join("") + '</div><div class="ef-cbtools">' + btn("tkab", "tkAbbr") + "</div>";
      else h += '<p class="ef-cbp">' + (kl ? t("tkAn").replace("{k}", "<b>" + esc(this.klName(kl)) + "</b>") : t("tkFest")) + '</p><div class="ef-cbtools">' + btn("tkverb", kl ? "tkAndere" : "tkVerb") + (kl ? btn("tkloes", "tkLoes") : "") + "</div>";
      h += sl("tkx", "tkX", 0.1, Math.round(halbSpann(this.m) * 10) / 10, 0.02, (X[0] + X[1]) / 2, " m");
      if (kl) h += "<h4>" + t("ptVorF") + '</h4><div class="ef-seg">' + STUFEN.flap.map((v, i) => g("pvf_" + i, STUFEN_TXT.flap[i], Math.abs(v - this.vorF) < 1e-6)).join("") + "</div>";
      return h + par + '<div class="ef-cbtools ef-ptfoot">' + btn("ptdup", "ptDup") + '<button class="ef-dangerl" data-cba="ptdel">' + t("ptDel") + "</button></div>";
    }
    if (this.achsNur) {   /* Achse festlegen (v0.22.1): Flugzeug ausgeblendet, Achse über vier Regler, danach bestätigen */
      const A = q.ax || achseAuto(q), bb = bodyBox(q), z0 = Math.floor((bb.z0 - 3) * 10) / 10, z1 = Math.ceil((bb.z1 + 3) * 10) / 10, y0 = Math.floor((bb.y0 - 1.5) * 10) / 10, y1 = Math.ceil((bb.y1 + 1.5) * 10) / 10;
      const tx = teilXB(q), x0 = Math.floor(Math.max(0, tx[0] - 2) * 10) / 10, x1 = Math.ceil((tx[1] + 2) * 10) / 10;
      h += "<h4>" + t("ptAx") + '</h4><p class="ef-cbp">' + t("ptAxHint") + "</p>" + sl("pt.zi", ru ? "ptZu" : "ptZi", z0, z1, 0.02, A.zi, " m") + sl("pt.zo", ru ? "ptZob" : "ptZo", z0, z1, 0.02, A.zo, " m") + sl("pt.yi", ru ? "ptYu" : "ptYi", y0, y1, 0.02, A.yi, " m") + sl("pt.yo", ru ? "ptYob" : "ptYo", y0, y1, 0.02, A.yo, " m") +
        sl("pt.xi", ru ? "ptXu" : "ptXi", x0, x1, 0.02, A.xi != null ? A.xi : tx[0], " m") + sl("pt.xo", ru ? "ptXob" : "ptXo", x0, x1, 0.02, A.xo != null ? A.xo : tx[1], " m") + '<div class="ef-cbtools">' + btn("ptauto", "ptAuto") + btn("ptfest", "ptFest") + "</div>";
      if (steuer) h += this.steuerVorTeil(q);
      return h;
    }
    h += "<h4>" + t("ptAx") + '</h4><p class="ef-dim ef-cbp">' + t(q.ar ? "ptLocked" : "ptNotLocked") + '</p><div class="ef-cbtools">' + btn("ptedit", "ptEdit") + "</div>";
    if (steuer) {
      h += "<h4>" + t("ptMax") + '</h4><p class="ef-dim ef-cbp">' + t(ru ? "ptWinR" : q.t === "tail" ? "ptWinT" : "ptWinC") + "</p>" + sl("pt.a0", ru ? "ptLi" : "ptUp", rg[0], rg[1], 0.5, q.a[0], "°") + sl("pt.a1", ru ? "ptRe" : "ptDown", rg[0], rg[1], 0.5, q.a[1], "°") + (q.t === "tail" ? sl("pt.mx", "ptMix", 0, 100, 1, q.mx == null ? MIX_DEF : q.mx, " %") : "");
      h += this.steuerVorTeil(q);
    } else {
      const S = STUFEN[q.t], TX = STUFEN_TXT[q.t];
      h += "<h4>" + t("ptWin") + '</h4><p class="ef-dim ef-cbp">' + t(q.t === "flap" ? "ptWinF" : "ptWinB") + " " + t("ptSlHint") + "</p>" + S.map((s0, i) => '<div class="ef-ptst"><b>' + t("ptStufe") + " " + TX[i] + "</b>" + sl("pt.a" + i, "ptAngle", rg[0], rg[1], 0.5, q.a[i], "°") + sl("pt.s" + i, "ptSlide", -2, 4, 0.01, q.s[i] || 0, " m") + "</div>").join("");
    }
    h += par + '<div class="ef-cbtools ef-ptfoot">' + btn("ptdup", "ptDup") + '<button class="ef-dangerl" data-cba="ptdel">' + t("ptDel") + "</button></div>";
    return h;
  }
  /* Sollbruchstellen (v0.35): Rumpf verschiebbar, Flügel an den Loop Cuts (nur Anzeige) */
  brkHtml(sl, btn) {
    const B = bruchStellen(rumpfGanz(this.m)), f1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(".", PR_LANG() === "en" ? "." : ",");
    if (this.ziel === "wing") return "<h4>" + t("brkH") + '</h4><p class="ef-dim ef-cbp">' + t("brkW").replace("{x}", B.st.map((x) => f1(x) + " m").join(" · ")) + '</p><p class="ef-dim ef-cbp">' + t("brkWHint") + "</p>";
    return "<h4>" + t("brkH") + "</h4>" + sl("brk.v", "brkV", Math.round(B.lim.v[0] * 10) / 10, Math.round(B.lim.v[1] * 10) / 10, 0.1, Math.round(B.z[1] * 100) / 100, " m") + sl("brk.h", "brkHi", Math.round(B.lim.h[0] * 10) / 10, Math.round(B.lim.h[1] * 10) / 10, 0.1, Math.round(B.z[0] * 100) / 100, " m") +
      (B.auto ? "" : '<div class="ef-cbtools">' + btn("brkauto", "brkAuto") + "</div>") + '<p class="ef-dim ef-cbp">' + t("brkHint") + "</p>";
  }
  flexHtml(sl, btn) {
    const H = this.flexH(), i = clamp(this.flexSel, 0, Math.max(0, H.length - 1)), h0 = H[i], b2 = halbSpann(this.m);
    let h = "<h4>" + t("fxH") + ' <small class="ef-dim">' + t("fxN").replace("{n}", H.length) + "</small></h4>";
    h += '<div class="ef-cbtools">' + btn("fxadd", "fxAdd") + btn("fxloop", "fxLoop") + (H.length ? btn("fxauto", "fxAuto") : "") + "</div>";
    if (H.length) {
      h += '<div class="ef-seg">' + H.map((q, k) => '<button data-cba="fxs_' + k + '" aria-pressed="' + (k === i) + '">' + (Math.round(q.x * 10) / 10) + " m</button>").join("") + "</div>";
      h += sl("fx.x", "fxX", 0.2, Math.round((b2 - 0.1) * 100) / 100, 0.05, h0.x, " m") + sl("fx.deg", "fxDeg", 0, 40, 0.5, h0.deg, "°") + sl("fx.st", "fxSt", 0, 100, 1, h0.st, " %");
      h += '<div class="ef-cbtools">' + btn("fxdel", "fxDel") + btn("fxclear", "fxClear") + "</div>";
      h += "<h4>" + t("fxVor") + '</h4><div class="ef-seg">' + [["aus", "fxVOff"], ["boden", "fxVBoden"], ["g1", "fxV1"], ["g25", "fxV25"], ["gm1", "fxVm1"]].map((q) => '<button data-cba="fxv_' + q[0] + '" aria-pressed="' + (this.flexVor === q[0]) + '">' + t(q[1]) + "</button>").join("") + "</div>";
    }
    return h + '<p class="ef-dim ef-cbp">' + t("fxHint") + "</p>";
  }
  antriebHtml(sl, fmt, btn) {
    const m = this.m, prop = istProp(m), pr = propParams(m), n = anzahlTriebwerke(m), seg = (items, cur) => '<div class="ef-seg">' + items.map((q) => '<button data-cba="' + q[0] + '" aria-pressed="' + (q[2] === cur) + '">' + t(q[1]) + "</button>").join("") + "</div>";
    let h = "<h4>" + t("cbArt") + "</h4>" + seg([["art_turbine", "cbTurbine", false], ["art_prop", "cbProp2", true]], prop) +
      "<h4>" + t("cbAnz") + "</h4>" + '<div class="ef-seg">' + (prop ? [1, 2, 4] : [2, 4]).map((k) => '<button data-cba="anz_' + k + '" aria-pressed="' + (n === k) + '">' + k + "</button>").join("") + "</div>" + '<p class="ef-dim ef-cbp">' + t(prop ? "cbAnzHintP" : "cbAnzHint") + "</p>";
    if (prop) {
      const col = (k, lab) => '<label class="ef-row ef-cecol"><span>' + t(lab) + '</span><input type="color" data-cb="pr.' + k + '" value="' + esc(pr[k]) + '"></label>';
      h += "<h4>" + t("cbPropBl") + "</h4>" + sl("pr.n", "cbPN", 2, 8, 1, pr.n, "") + sl("pr.d", "cbPD", 0.5, 7, 0.05, pr.d, " m") + sl("pr.bw", "cbPBW", 5, 45, 1, Math.round(pr.bw * 100), " %") +
        sl("pr.tw", "cbPTW", 5, 60, 1, pr.tw, "°") + sl("pr.sw", "cbPSW", 0, 100, 1, Math.round(pr.sw * 100), " %") + sl("pr.sr", "cbPSR", 5, 35, 1, Math.round(pr.sr * 100), " %") + sl("pr.sp", "cbPSP", 0, 400, 5, Math.round(pr.sp * 100), " %") +
        sl("pr.dz", "cbPDZ", -2, 4, 0.05, pr.dz, " m") + col("c", "cbPC") + col("cs", "cbPCS") +
        '<div class="ef-seg"><button data-cba="prgondel" aria-pressed="' + !!pr.gondel + '">' + t("cbPGon") + '</button><button data-cba="prtip" aria-pressed="' + !!pr.tip + '">' + t("cbPTip") + "</button></div>" + '<p class="ef-dim ef-cbp">' + t("cbPHint") + "</p>";
    }
    return h;
  }
  // Rund-Fläche des Rads automatisch wählen: die runde Fläche mit dem größten |x| auf der Außenseite (bei gleichem Rad die kleinste = innerste)
  felgePick() {
    const M = this.ziel === "eng" ? gedreht(this.mesh) : this.mesh; let best = -1, bx = -1e9, br = 1e9;
    M.f.forEach((f, i) => {
      if (!(this.ziel === "eng" ? fanFlaecheGedreht(M, f) : istFelgenFlaeche(M, f))) return; const c = flMitte(M, f), r = f.v.reduce((q, k) => q + Math.hypot(M.p[k][1] - c[1], M.p[k][2] - c[2]), 0) / f.v.length;
      if (c[0] > bx + 0.003 || (Math.abs(c[0] - bx) <= 0.003 && r < br)) { best = i; bx = c[0]; br = r; }
    });
    if (best < 0) { this.ed.app.toast(t(this.ziel === "eng" ? "cbFanNone" : "cbRimNone")); return; }
    if (this.modus !== 3) this.setModus(3);
    this.sel = new Set([best]); this.kaefig(); this.ed.panel();
  }
  rimSet(fn) { const M = this.mesh; let any = false; this.sel.forEach((fi) => { const f = M.f[fi]; if (f && f.rim) { fn(f.rim); any = true; } }); return any; }
  click(e) {
    const su = e.target.closest("details[data-sec] > summary"); if (su) { const dd = su.parentNode, k = dd.getAttribute("data-sec"); setTimeout(() => { this.secAuf[k] = dd.open; const u = store.get(KEYS.ui, {}) || {}; u.cbSec = this.secAuf; store.set(KEYS.ui, u); }, 0); return true; }
    const rs = e.target.closest("[data-cbrs]"); if (rs) { this.snap(); this.rimSet((r) => { r.st = rs.getAttribute("data-cbrs"); }); this.fertig(); this.ed.panel(); return true; }
    const rn = e.target.closest("[data-cbrn]"); if (rn) { this.snap(); this.rimSet((r) => { r.nuts = +rn.getAttribute("data-cbrn"); }); this.fertig(); this.ed.panel(); return true; }
    const z = e.target.closest("[data-cbz]"); if (z) { this.setZiel(z.getAttribute("data-cbz")); return true; }
    const ei = e.target.closest("[data-cbei]"); if (ei) { this.cancel(); this.engI = +ei.getAttribute("data-cbei"); this.sel = new Set(); this.rebuild(); this.ed.panel(); return true; }
    const mo = e.target.closest("[data-cbm]"); if (mo) { this.setModus(+mo.getAttribute("data-cbm")); return true; }
    const ty = e.target.closest("[data-cbt]"); if (ty) { const k = ty.getAttribute("data-cbt"); this.flaechen((f) => { f.t = k; }); this.ed.panel(); return true; }
    const b = e.target.closest("[data-cba]"); if (!b) return false; const a = b.getAttribute("data-cba");
    if (a === "loop") this.loopStart(); else if (a === "ext") this.extrudieren(); else if (a === "move") { this.mouse = { x: this.rect().left + this.rect().width / 2, y: this.rect().top + this.rect().height / 2 }; this.start("G"); }
    else if (a === "scale") { this.mouse = { x: this.rect().left + this.rect().width * 0.65, y: this.rect().top + this.rect().height / 2 }; this.start("S"); }
    else if (a === "del") this.loeschen(); else if (a === "all") this.alles(); else if (a === "flip") this.umdrehen(); else if (a === "fill") this.fuellen(); else if (a === "link") this.verbunden(); else if (a === "rtm" || a === "rts") { this.rtSeite = a === "rts"; this.ed.panel(); } else if (/^rtneu_/.test(a)) this.rumpfteilNeu(a.slice(6)); else if (a === "rtlos") this.losTrennen(); else if (a === "rtsel") this.auswahlTrennen(); else if (a === "rtein") this.einbauen();
    else if (a === "lkneu") this.lkStart(); else if (a === "lkok") this.lkWeiter(); else if (a === "lkab") this.lkAbbruch(); else if (a === "lkzur") this.lkZurueck(); else if (a === "lkplay") this.lkAblauf(); else if (a === "lkhin") this.lkStart(this.teil);
    else if (a === "lkum" || a === "lkzu0" || a === "lkzu1") { const q = this.teil; if (istLuke(q)) { this.lkStopp(); this.snap(); if (a === "lkum") { if (q.um) delete q.um; else q.um = 1; } else q.zu = a === "lkzu1" ? 1 : 0; this.vorL = 1; this.fertig(); this.ed.panel(); } }
    else if (a === "pakind") { this.mitKinder = !this.mitKinder; const U = store.get(KEYS.ui, {}) || {}; U.ceKind = this.mitKinder; store.set(KEYS.ui, U); this.ed.panel(); }
    else if (a === "paganz" || a === "paganzs") { this.ganzWaehlen(); this.mouse = { x: this.rect().left + this.rect().width * (a === "paganz" ? 0.5 : 0.65), y: this.rect().top + this.rect().height / 2 }; this.start(a === "paganz" ? "G" : "S"); }
    else if (a === "undo") this.undo(); else if (a === "redo") this.redo();
    else if (a === "art_turbine" || a === "art_prop") {
      const prop = a === "art_prop"; if (prop === istProp(this.m)) return true; this.snap(); const n = anzahlTriebwerke(this.m);
      this.m.art = prop ? "prop" : "turbine"; setzeAnzahl(this.m, prop ? (n === 1 ? 1 : n) : n === 1 ? 2 : n); this.engI = 0;
      if (!this.d.snd || !!prop !== istPropSound(this.d.snd.preset)) { this.d.snd = jetPreset(prop ? "prop" : "fan"); this.ed.app.toast(t(prop ? "cbSndProp" : "cbSndFan")); }   /* Sound passend umstellen */
      this.sel = new Set(); this.fertig(); this.ed.panel();
    }
    else if (/^anz_\d$/.test(a)) { this.snap(); setzeAnzahl(this.m, +a.slice(4)); this.engI = 0; this.sel = new Set(); this.fertig(); this.ed.panel(); }
    else if (a === "prgondel" || a === "prtip") { this.snap(); const pr = this.m.pr || (this.m.pr = {}), k = a === "prgondel" ? "gondel" : "tip"; pr[k] = !propParams(this.m)[k]; this.fertig(); this.ed.panel(); }
    else if (a === "fest") { this.snap(); if (this.m.fest) delete this.m.fest; else this.m.fest = 1; this.fertig(); this.ed.panel(); }   /* v0.54 */
    else if (a === "ehide") { const k = this.ziel === "tf" ? "rf" : "rm"; this.snap(); this.m[k] = einfahrLage(this.m, this.ziel === "tf"); this.m[k].hide = !this.m[k].hide; this.fertig(); this.ed.panel(); }
    else if (a === "glon" || a === "gloff") { this.gleitenSetzen(a === "glon"); }
    else if (/^pv[fb]_\d+$/.test(a)) { const i = +a.slice(4); if (a[2] === "f") this.vorF = STUFEN.flap[i]; else this.vorB = STUFEN.brake[i]; this.teileVorschau(); this.ed.panel(); }
    else if (a === "ptclose") { const q = this.teil; this.setZiel(q && (q.t === "body" || (q.t === "luke" && q.pa !== "wing")) ? "body" : q && (q.t === "elev" || q.t === "tail") ? "htail" : q && q.t === "rud" ? "vtail" : "wing"); }
    else if (/^ptt_/.test(a)) { const q = this.teil, ty = a.slice(4); if (q && q.t !== ty) { this.snap(); const alt = q.t; if (alt === "track" || ty === "track") delete q.mx; q.t = ty; q.a = WINKEL_DEF[ty].slice(); q.s = []; if (ty === "rud" || alt === "rud") { q.ax = achseAuto(q); delete q.ar; } teilPruefen(q); if (new RegExp("^" + TEIL_NAME[alt] + "( \\d+)?$").test(q.n || "")) q.n = TEIL_NAME[ty] + " " + (this.m.parts.filter((x) => x.t === ty).length); this.rebuild(); this.fertig(); this.ed.panel(); } }
    else if (/^ptnew_(flap|brake|ail|elev|tail|rud|track)$/.test(a)) {
      const typ = a.slice(6), vor = this.teil; this.snap(); if (!Array.isArray(this.m.parts)) this.m.parts = []; const nr = this.m.parts.filter((q) => q.t === typ).length; const nt = neuesTeil(this.m, typ, nr, vor && vor.t === "flap" ? vor : klappeVon(this.m, vor)); if (!Array.isArray(this.m.parts)) this.m.parts = []; this.m.parts.push(nt); if (nt.ganz) this.ed.app.toast(t("ptTailT"), 7000); this.ziel = "pt" + (this.m.parts.length - 1); this.achsMod = true; this.sel = new Set(); this.fertig(); this.ed.panel();
    }
    else if (a === "ptdup") {   /* v0.24.1: Kopie mit Netz, Achse, Winkeln, Verschiebungen – liegt zuerst exakt auf dem Original, die Kopie ist danach gewählt */
      const q = this.teil; if (q) {
        this.snap(); const k = JSON.parse(JSON.stringify(q)); delete k.ganz; delete k.id; const base = String(q.n || "").replace(/ (Kopie|copy)( \d+)?$/, "").trim() || TEIL_NAME[q.t], namen = new Set(this.m.parts.map((x) => x.n));
        let nr = 1, nm = base + " " + t("ptCopy"); while (namen.has(nm)) nm = base + " " + t("ptCopy") + " " + (++nr);
        k.n = nm; if (q.t === "track") { const X = teilXB(q), kl = klappeVon(this.m, q), R = kl ? teilXB(kl) : [0, halbSpann(this.m)], xm = (X[0] + X[1]) / 2, d = Math.min(1.5, (R[1] - R[0]) / 2); trackNach(this.m, k, xm + d <= R[1] ? xm + d : xm - d); } this.m.parts.push(k); this.ziel = "pt" + (this.m.parts.length - 1); this.achsMod = false; this.sel = new Set(); this.fertig(); this.ed.panel();
      }
    }
    else if (/^tkb_\d+$/.test(a)) this.tkVerbinden(this.m.parts[+a.slice(4)] || null);
    else if (a === "tkverb") this.tkStart(); else if (a === "tkab") this.tkEnde(); else if (a === "tkloes") this.tkVerbinden(null);
    else if (a === "ptdel" && istLuke(this.teil)) { const q = this.teil; this.lkStopp(); this.snap(); const Z = lukeAufloesen(this.m, q); this.ziel = Z === this.m.body ? "body" : Z === this.m.wing ? "wing" : "pt" + this.m.parts.indexOf(Z); this.sel = new Set(); this.fertig(); this.ed.panel(); }   /* Flächen zurück in den Rumpf */
    else if (a === "ptdel") { const i = +this.ziel.slice(2); const ru = this.teil && this.teil.t === "rud", ta = this.teil && (this.teil.ganz || this.teil.t === "tail"); if (this.teil) { const nT = this.m.parts.filter((x) => klappeVon(this.m, x) === this.teil).length; if (nT) this.ed.app.toast(t("tkLos").replace("{n}", nT), 5000); this.snap(); taileronZurueck(this.m, this.teil); const rb = this.teil.t === "body"; this.elternLos(this.teil); this.m.parts.splice(i, 1); if (!this.m.parts.length) delete this.m.parts; this.ziel = rb ? "body" : ru ? "vtail" : ta ? "htail" : "wing"; this.sel = new Set(); this.fertig(); this.ed.panel(); } }
    else if (a === "pttyp") { const q = this.teil; if (q) { this.snap(); q.t = q.t === "flap" ? "brake" : "flap"; q.a = WINKEL_DEF[q.t].slice(); q.s = []; teilPruefen(q); q.n = (q.t === "flap" ? "Klappe " : "Airbrake ") + (+this.ziel.slice(2) + 1); this.fertig(); this.ed.panel(); } }
    else if (a === "ptauto") { const q = this.teil; if (q) { this.snap(); q.ax = achseAuto(q); delete q.ar; this.fertig(); this.ed.panel(); } }
    else if (a === "ptfest") { if (this.teil) { this.snap(); this.achseBestaetigen(); this.fertig(); this.ed.panel(); } }
    else if (a === "ptedit") { const q = this.teil; if (q) { this.snap(); const A = achseAbs(q); q.ax = { zi: Math.round(A.zi * 100) / 100, zo: Math.round(A.zo * 100) / 100, yi: Math.round(A.yi * 100) / 100, yo: Math.round(A.yo * 100) / 100 }; if (A.xi != null) { q.ax.xi = Math.round(A.xi * 100) / 100; q.ax.xo = Math.round(A.xo * 100) / 100; } delete q.ar; this.achsMod = true; this.fertig(); this.ed.panel(); } }
    else if (/^fts_(fen|tuer)_\d+$/.test(a)) { const p = a.split("_"), k = p[1], i = +p[2]; this.ftSel = this.ftSel && this.ftSel.k === k && this.ftSel.i === i ? null : { k: k, i: i }; this.kaefig(); this.ed.panel(); }
    else if (a === "ftnew_fen" || a === "ftnew_tuer") { const k = a.slice(6), m = this.m; this.snap(); if (!Array.isArray(m[k])) m[k] = []; m[k].push(k === "fen" ? neueFensterReihe(m) : neueTuerReihe(m)); this.ftSel = { k: k, i: m[k].length - 1 }; this.fertig(); this.ed.panel(); }
    else if (/^fttyp_/.test(a)) { const q = this.ftReihe, ty = a.slice(6); if (q && q.typ !== ty) { this.snap(); q.typ = ty; this.fertig(); this.ed.panel(); } }
    else if (a === "ftfen") { const q = this.ftReihe; if (q) { this.snap(); q.fen = !q.fen; this.fertig(); this.ed.panel(); } }
    else if (a === "ftpar") { const q = this.ftReihe; if (q && q.a) { this.snap(); const A = q.a; A.w = 0; A.sl = Math.round((q.w + 0.15) * 100) / 100 * (A.hg === "h" ? -1 : 1); A.sa = 0; A.sh = 0; A.o = Math.max(A.o, 0.18); this.fertig(); this.ed.panel(); } }   /* v0.39.3: parallel am Rumpf entlang zur Gelenkseite */
    else if (a === "fthg_v" || a === "fthg_h") { const q = this.ftReihe; if (q && q.a) { this.snap(); q.a.hg = a.slice(5); this.fertig(); this.ed.panel(); } }
    else if (a === "ftdup") { const S = this.ftSel, q = this.ftReihe; if (q) { this.snap(); const L = this.m[S.k], k = JSON.parse(JSON.stringify(q)); if (S.k === "fen") k.y = Math.round((k.y + k.h + 0.4) * 100) / 100; else k.z = Math.round((k.z - k.dz * k.n) * 100) / 100; L.push(k); this.ftSel = { k: S.k, i: L.length - 1 }; this.fertig(); this.ed.panel(); } }
    else if (a === "ftdel") { const S = this.ftSel; if (this.ftReihe) { this.snap(); this.m[S.k].splice(S.i, 1); if (!this.m[S.k].length) delete this.m[S.k]; this.ftSel = null; this.fertig(); this.ed.panel(); } }
    else if (/^ftv_\d$/.test(a)) { const i = +a.slice(4), T = tuerReihen(this.m)[this.ftSel && this.ftSel.k === "tuer" ? this.ftSel.i : 0] || tuerReihen(this.m)[0]; this.vorT = i === 0 ? 0 : i === 2 ? 1 : T ? T.a.t1 / (T.a.t1 + T.a.t2) : 0.5; this.tuerVorschau(); this.ed.panel(); }
    else if (a === "brkauto") { this.snap(); delete this.m.brk; this.kaefig(); this.ed.modellGeaendert(true); this.ed.panel(); }
    else if (/^fxs_\d+$/.test(a)) { this.flexSel = +a.slice(4); this.kaefig(); this.ed.panel(); }
    else if (/^fxv_/.test(a)) { this.flexVor = a.slice(4); this.flexVorschau(); this.ed.panel(); }
    else if (a === "fxadd") {
      const vs = Array.from(this.selVerts()); if (!vs.length) { this.ed.app.toast(t("fxNeedSel")); return true; }
      let x = 0; vs.forEach((i) => { x += Math.abs(this.mesh.p[i][0]) / vs.length; }); this.snap();
      if (!flexHinzu(this.m, x)) { this.undoS.pop(); this.ed.app.toast(t("fxDoppelt")); return true; }
      const H = this.flexH(); this.flexSel = H.findIndex((q) => Math.abs(q.x - Math.round(x * 100) / 100) < 0.2); if (this.flexSel < 0) this.flexSel = 0; this.fertig(); this.ed.panel();
    }
    else if (a === "fxloop") {
      const xs = loopStellen(this.m); if (!xs.length) { this.ed.app.toast(t("fxNone")); return true; } this.snap(); let neu = 0; xs.forEach((x) => { if (flexHinzu(this.m, x)) neu++; });
      if (neu && flexHinges(this.m).length === neu) flexAuto(this.m); this.flexSel = 0; this.fertig(); this.ed.panel();
    }
    else if (a === "fxauto") { this.snap(); flexAuto(this.m); this.fertig(); this.ed.panel(); }
    else if (a === "fxdel") { const H = this.flexH(); if (H.length) { this.snap(); H.splice(clamp(this.flexSel, 0, H.length - 1), 1); this.flexSel = Math.max(0, this.flexSel - 1); if (!H.length) delete this.m.flex; this.fertig(); this.ed.panel(); } }
    else if (a === "fxclear") { this.snap(); delete this.m.flex; this.flexSel = 0; this.fertig(); this.ed.panel(); }
    else if (a === "propon" || a === "propoff") { if ((a === "propon") !== this.prop) this.propToggle(); }
    else if (a === "allcol") { const c = (this.mesh.f[Array.from(this.sel)[0]] || {}).c; if (c) { this.snap(); this.mesh.f.forEach((f) => { if (!f.t) f.c = c; }); if (this.ziel === "body") this.d.color = c; this.fertig(); this.ed.liste(); } }
    else if (a === "eadd") { this.snap(); const e = this.m.engs[this.engI] || [5, 1.4, 2]; this.m.engs.push([Math.round((e[0] + 4) * 100) / 100, e[1], e[2] - 1]); this.engI = this.m.engs.length - 1; this.fertig(); this.ed.panel(); }
    else if (a === "edel") { if (this.m.engs.length > 1) { this.snap(); this.m.engs.splice(this.engI, 1); if (this.m.engPa) this.m.engPa.splice(this.engI, 1); this.engI = Math.max(0, this.engI - 1); this.sel = new Set(); this.fertig(); this.ed.panel(); } }
    else if (a === "eplace") { this.cancel(); this.op = { type: "place", eng: true }; this.ed.status(); }
    else if (a === "tdup") this.reifenDuplizieren();
    else if (a === "place") this.setzeStart(); else if (a === "f2r") this.uebernehmen("tf", "tr"); else if (a === "r2f") this.uebernehmen("tr", "tf");
    else if (a === "vfront") this.ansicht("front"); else if (a === "vside") this.ansicht("side"); else if (a === "vtop") this.ansicht("top"); else if (a === "vpersp") this.ansicht("persp"); else if (a === "vback") this.ansicht("back");
    else if (a === "ansicht") { this.ansAuf = !this.ansAuf; const U = store.get(KEYS.ui, {}) || {}; U.ceAns = this.ansAuf; store.set(KEYS.ui, U); this.ansichtUI(this.ed.root); }
    else if (a === "xray") { this.xray = !this.xray; this.rebuild(); this.ed.panel(); }
    else if (a === "road") { this.road = !this.road; this.roadG.visible = this.road; this.ed.panel(); }
    else if (a === "newbody") { if (window.confirm(t("cbResetQ"))) this.neuKarosserie(); }
    else if (a === "rimpick") this.felgePick();
    else if (a === "rimon") { const f = this.mesh.f[Array.from(this.sel)[0]]; if (f && this.istRim(this.mesh, f)) { this.snap(); f.rim = Object.assign({}, this.ziel === "eng" ? RIM_FAN : RIM_DEF); this.fertig(); this.ed.panel(); } }
    else if (a === "rimoff") { this.snap(); this.sel.forEach((fi) => { const f = this.mesh.f[fi]; if (f) delete f.rim; }); this.fertig(); this.ed.panel(); }
    return true;
  }
  input(e, fmt) {
    const k = e.target.getAttribute("data-cb"); if (!k) return false; const v = e.target.type === "checkbox" ? e.target.checked : e.target.type === "range" ? +e.target.value : e.target.value, m = this.m;
    if (k === "propR" || k === "propH") { if (k === "propR") this.propR = v; else this.propH = v / 100; this.propSave(); const em0 = this.ed.root.querySelector("#cbv-" + k); if (em0) em0.textContent = k === "propR" ? fmt(v, 0.1) + " m" : Math.round(v) + " %"; this.kaefig(); return true; }
    if (k.indexOf("pr.") === 0) {   /* Propeller-Werte */
      if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600);
      const pk = k.slice(3), pr = m.pr || (m.pr = {}); pr[pk] = /^(bw|sw|sr|sp)$/.test(pk) ? v / 100 : v;
      const em3 = this.ed.root.querySelector('[id="cbv-' + k + '"]'); if (em3) em3.textContent = /^(bw|sw|sr|sp)$/.test(pk) ? Math.round(v) + " %" : pk === "tw" ? Math.round(v) + "°" : pk === "n" ? v : fmt(v, 0.01) + " m";
      this.rebuild(true); this.ed.modellGeaendert(true); return true;
    }
    if (k.indexOf("lk.") === 0) {   /* Fahrwerksklappe (v0.45) */
      const q = this.teil, lk = k.slice(3); if (!istLuke(q)) return true; this.lkStopp(); if (lk === "vor") this.vorL = v / 100; else { if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600); q[lk] = v; }
      if (lk === "w" && this.vorL < 0.05) { this.vorL = 1; const r = this.ed.root.querySelector('[data-cb="lk.vor"]'); if (r) r.value = 100; } this.ed.root.querySelectorAll('[id="cbv-' + k + '"]').forEach((e2) => { e2.textContent = lk === "w" ? Math.round(v) + "°" : lk === "vor" ? Math.round(v) + " %" : fmt(v, lk === "zt" ? 0.1 : 0.05) + (lk === "zt" ? " s" : " m"); });
      if (lk === "sch") this.rebuild(true); else this.teileVorschau(); if (lk !== "vor") this.ed.modellGeaendert(true); return true;
    }
    if (k === "pa") { this.elternSetzen(e.target.value); return true; }
    if (k === "ptn") { const q = this.teil; if (!q) return true; if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 1500); q.n = String(v).slice(0, 28) || TEIL_NAME[q.t]; const R = this.ed.root, b = R.querySelector('.ef-ptlist [data-cbz="' + this.ziel + '"]'), hd = R.querySelector(".ef-ptpoph b"); if (b) b.textContent = q.n; if (hd) hd.textContent = q.n; this.ed.modellGeaendert(true); return true; }   /* v0.44: Teil umbenennen */
    if (k === "tkx") {   /* Flaptrack entlang der Klappe schieben (v0.39.5) */
      const q = this.teil; if (!q) return true; if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600);
      trackNach(m, this.teil, v); this.ed.root.querySelectorAll('[id="cbv-tkx"]').forEach((em8) => { em8.textContent = fmt(v, 0.02) + " m"; }); this.rebuild(true); this.ed.modellGeaendert(true); return true;
    }
    if (k.indexOf("pt.") === 0 || k.indexOf("pv.") === 0) {   /* Klappen und Luftbremsen (v0.22): Achse, Winkel, Vorschau ohne neues Netz */
      if (k === "pv.f") this.vorF = v / 100; else if (k === "pv.b") this.vorB = v / 100; else if (k === "pv.a") this.vorA = v / 100; else if (k === "pv.e") this.vorE = v / 100; else if (k === "pv.r") this.vorR = v / 100;
      else { const q = this.teil; if (!q) return true; if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600); const kk = k.slice(3); if (/^a\d+$/.test(kk)) q.a[+kk.slice(1)] = v; else if (/^s\d+$/.test(kk)) q.s[+kk.slice(1)] = v; else if (kk === "mx") q.mx = v; else { if (!q.ax) q.ax = achseAuto(q); if ((kk === "xi" || kk === "xo") && q.ax.xi == null) { const tx = teilXB(q); q.ax.xi = tx[0]; q.ax.xo = tx[1]; } q.ax[kk] = v; } this.teilObjs.forEach((an) => an.init()); this.kaefig(); this.ed.modellGeaendert(true); }
      if (/^pv\./.test(k)) this.ed.root.querySelectorAll('[data-cb="' + k + '"]').forEach((i) => { if (i !== e.target) i.value = v; });   /* Vorschau-Regler gibt es im Panel und im Teil-Fenster */
      this.ed.root.querySelectorAll('[id="cbv-' + k + '"]').forEach((em5) => { em5.textContent = /^pv\.|^pt\.mx/.test(k) ? Math.round(v) + " %" : /^pt\.a/.test(k) ? fmt(v, 0.5) + "°" : /^pt\.s/.test(k) ? fmt(v, 0.01) + " m" : fmt(v, 0.02) + " m"; });
      this.teileVorschau(); return true;
    }
    if (k === "brk.v" || k === "brk.h") {   /* Sollbruchstellen (v0.35): nur Vorschau-Rahmen, kein neues Netz */
      if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600);
      const B = bruchStellen(rumpfGanz(m)); m.brk = m.brk || { v: Math.round(B.z[1] * 100) / 100, h: Math.round(B.z[0] * 100) / 100 }; m.brk[k.slice(4)] = v;
      const em7 = this.ed.root.querySelector('[id="cbv-' + k + '"]'); if (em7) em7.textContent = fmt(v, 0.1) + " m"; this.kaefig(); this.ed.modellGeaendert(true); return true;
    }
    if (k.indexOf("fx.") === 0) {   /* Biegepunkt-Werte (v0.21): kein neues Netz nötig */
      if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600);
      const H = this.flexH(), h0 = H[clamp(this.flexSel, 0, H.length - 1)]; if (!h0) return true; const fk = k.slice(3); h0[fk] = v;
      if (fk === "x") { H.sort((a, b) => a.x - b.x); this.flexSel = H.indexOf(h0); }
      const em4 = this.ed.root.querySelector('[id="cbv-' + k + '"]'); if (em4) em4.textContent = fk === "st" ? Math.round(v) + " %" : fk === "deg" ? fmt(v, 0.5) + "°" : fmt(v, 0.05) + " m";
      this.flexNeu(); this.ed.modellGeaendert(true); return true;
    }
    if (k === "tv") { this.vorT = v / 100; this.tuerVorschau(); const em6 = this.ed.root.querySelector('[id="cbv-tv"]'); if (em6) em6.textContent = Math.round(v) + " %"; return true; }   /* Tür-Vorschau (v0.30), kein Rückgängig-Schritt */
    if (/^(fw|td|ta)\./.test(k)) {   /* Fenster und Türen (v0.30): Werte der gewählten Reihe; Neubau gebündelt (der Boolean-Schnitt braucht einige ms) */
      const q = this.ftReihe; if (!q) return true; if (!this.inputUndo) { this.snap(); this.inputUndo = true; } clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600);
      const fk = k.slice(3), isA = k.indexOf("ta.") === 0, cm = isA ? /^(o|u|hx|hz|sl|sa|sh)$/.test(fk) : /^(w|h|r|d|gap)$/.test(fk), val = cm ? v / 100 : v;
      if (isA) q.a[fk] = val; else q[fk] = val;
      const nq = this.ftSel.k === "fen" ? fenPruefen(q) : tuerPruefen(q); Object.assign(q, nq);
      const em7 = this.ed.root.querySelector('[id="cbv-' + k + '"]'); if (em7) em7.textContent = cm ? Math.round(v) + (fk === "r" ? " %" : " cm") : fk === "n" ? v : isA && fk === "w" ? Math.round(v) + "°" : /^t[12]$/.test(fk) ? fmt(v, 0.1) + " s" : fmt(v, 0.01) + " m";
      clearTimeout(this.ftT); this.ftT = setTimeout(() => { this.rebuild(true); this.ed.modellGeaendert(true); const st = this.ed.root.querySelector(".ef-ftstat"); if (st) st.innerHTML = this.ftStatHtml(); }, 40);
      return true;
    }
    if (k === "evor") { this.einVor = v / 100; this.rebuild(true); const em1 = this.ed.root.querySelector("#cbv-evor"); if (em1) em1.textContent = Math.round(v) + " %"; return true; }   /* nur Vorschau, kein Rückgängig-Schritt */
    if (!this.inputUndo) { this.snap(); this.inputUndo = true; clearTimeout(this.inT); }
    clearTimeout(this.inT); this.inT = setTimeout(() => { this.inputUndo = false; }, 600);
    if (k.indexOf("rim.") === 0) {
      const rk = k.slice(4), pct = { bw: 1, tp: 1, tw: 1, hub: 1, lip: 1, rg: 1, mt: 1 , sp: 1}, mm = { dp: 1, th: 1 };
      const val = e.target.type === "checkbox" ? v : e.target.type === "color" ? v : pct[rk] ? v / 100 : mm[rk] ? v / 1000 : v;
      this.rimSet((r) => { r[rk] = val; });
      const em2 = this.ed.root.querySelector("#cbv-" + k.replace(".", "\\.")) || this.ed.root.querySelector('[id="cbv-' + k + '"]');
      if (em2 && e.target.type === "range") em2.textContent = Math.round(v) + (pct[rk] ? " %" : mm[rk] ? " mm" : "");
      this.rebuild(e.type === "input"); this.ed.modellGeaendert(true);
      return true;
    }
    if (k === "col" || k === "rough" || k === "metal") { this.sel.forEach((fi) => { const f = this.mesh.f[fi]; if (!f) return; if (k === "col") { f.c = v; if (f.t) f.t = ""; } else if (k === "rough") f.r = v; else f.m = v; }); }
    else if (k === "xf") m.wf[0] = v; else if (k === "zf") m.wf[1] = v; else if (k === "xr") m.wr[0] = v; else if (k === "zr") m.wr[1] = v; else if (k === "gy") m.gy = v;
    else if (/^e[dr][xyz]$/.test(k)) { const kk = this.ziel === "tf" ? "rf" : "rm"; if (!this.m[kk]) this.m[kk] = einfahrLage(this.m, this.ziel === "tf"); this.m[kk][k.slice(1)] = v; if (this.einVor < 0.05) { this.einVor = 1; const ev = this.ed.root.querySelector('[data-cb="evor"]'), em1 = this.ed.root.querySelector("#cbv-evor"); if (ev) ev.value = 100; if (em1) em1.textContent = "100 %"; } }
    else if (k === "ex" || k === "ey" || k === "ez") { const en = m.engs[this.engI]; if (en) en["xyz".indexOf(k[1])] = v; }
    const em = this.ed.root.querySelector("#cbv-" + k); if (em) em.textContent = fmt(v, +e.target.step || 0.01) + (/^[xz][fr]$|^gy$|^e[xyz]$|^ed[xyz]$/.test(k) ? " m" : /^er[xyz]$/.test(k) ? "°" : "");
    specAusModell(this.d); this.rebuild(e.type === "input" && e.target.type === "range"); this.ed.modellGeaendert(true);
    if (k === "col" && this.ziel === "body") { this.d.color = v; this.ed.liste(); }
    return true;
  }
}
