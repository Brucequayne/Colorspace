# The Rivals – Aufbau

PvP-Ego-Shooter in stilisiertem Low-Poly-3D mit viel Bewegung (Slide, Wallrun, Klettern). Online mit Einladungscode,
erster Spielmodus Free for All. Dazu Training (mit Dummies), ein Map-Editor mit gebackenem Licht, ein Waffen-Editor und
ein Replay-Editor mit dem Style-Editor aus Euro Flight Simulator. Three.js r170 kommt aus `lib/three/` (nicht doppelt im Repo).

Die Startseite lädt nur `rivals.js` (Lader). Er meldet die Module in der gemeinsamen Import-Map an (`window.CSImport`),
jedes Modul bekommt den Cache-Stempel der Startseite. Neue Module: in `MODULES` in `rivals.js` eintragen. Modul-Präfix: `riv/`.
Zusätzlich gebraucht: `lib/three/addons/controls/TransformControls.js` (Gizmo im Editor, aus three 0.170.0).

Grundlage: Bewegung, Test-Dummy, Prismen-Bau und Geländepinsel stammen aus PolyRunner (`pru/` → `riv/`, eigene Kopien,
PolyRunner bleibt unverändert). Style-Editor aus Euro Flight Simulator, Distanzen auf Arenen umgestellt.

## Module in `src/`

| Datei | Aufgabe |
|---|---|
| `core.js` | Namensraum `RIV` (Version), Texte (`L2`, `t`), Speicherschlüssel `KEYS` (große Daten in IndexedDB: Map, Maps, Replays, Bake), `DEV_CODE` (282828), Mathe |
| `engine.js` | Renderer, Himmel (Shader-Kuppel, Uniforms `skyU`), Sonne + Himmelslicht, Nebel, `setEnv`, Nachbearbeitungs-Kette `passes` (Volumen), `render()` über den Style, wenn aktiv |
| `textures.js` | Material-Bausteine: `concrete(hex, {lm})` für Formen, `surface()` fürs Gelände mit 4 Böden (Gras, Erde, Asphalt, Pfütze) und Pfützen-Spiegelung aus einer Reflexions-Sonde. Lightmap-Kanal: `uv1`, Himmelslicht wird bei gebackenen Materialien abgeschaltet (steckt schon in der Lightmap) |
| `terrain.js` | Gelände 192 × 192 m (Raster 0,5 m), Höhe + 4 Bodengewichte je Punkt, Pinsel (heben, senken, glätten, ebnen, malen), RLE-Speicher |
| `world.js` | Map-Daten und Szene: `Prism` (aus PolyRunner) + Lightmap-Layout je Fläche, Spawns, Lichter, Volumen, Sonden, Helfer im Editor, Kollision (`collideSphere`, `ray`), `applyBake()`, `renderProbes()`, Verlauf (`snapshot`/`restore`, ohne Bake) |
| `veg.js` | Vegetation (seit v0.22): Gras-Typen aus Raycrr (Halm-Büschel), Pinsel mit Dichte, Größe, Abstand, Hang-Filter; Instanzen in Kacheln mit Wind und Sichtweite. Map-Feld `veg: { typ: [x, z, drehung, größe, …] }` |
| `gfx.js` | Grafik-Tweaker (seit v0.22): Licht, Farben (eigener Bild-Schritt), Reflexionen, Schatten, Qualität; gespeichert `KEYS.gfx`, Export `rivals-gfx` |
| `volumes.js` | Volumen-Pass: bis 6 Quader, Raymarching im Bild (28 Schritte, Tiefe aus der Szene), Sonne mit Vorwärts-Streuung, gebackenes 3D-Licht → Lichtkegel und God Rays |
| `bake.js` | Licht backen: Raytracing auf allen Kernen (Web Worker), BVH, direktes Licht + Abpraller (Farbbluten), Himmels-Verdeckung, Volumen-Licht. Qualität `BAKE_Q` (Vorschau, Mittel, Hoch) |
| `runner.js` | Test-Dummy aus PolyRunner (Skelett + Low-Poly-Körper, prozedurale Animation) |
| `move.js` | Bewegung (feste 120 Schritte/s), alle Zahlen in `TUNE`. `canClimb` (Einhandwaffe), `speedK` (Mobilität) |
| `gunrig.js` | Physische Waffe (seit v0.2): Haltung vor der Kamera (Hüfte/Visier), Trägheit (Drehfeder, Steifigkeit = Handhabung), Kollision 30×/s (Lauf vom Körper bis zur Mündung: erst zurückziehen, dann abknicken hoch/seitlich/runter, danach wieder gerade), Einschießen auf den Punkt unter dem Fadenkreuz, Mündung + Schuss-Start auf der Laufachse. `rigOf(w)` = Kennpunkte einer Waffe |
| `shotsynth.js` | Schuss-Synthesizer (seit v0.21): Schichten Knall, Körper, Bass, Mechanik, Hall, Echo + Sättigung, Low/High Cut; `playShot()` live und offline, WAV-Export, Vorlagen `SHOT_PRESETS`. Sound-Format `rivals-sound` (an der Waffe `w.sound` oder als Datei) |
| `weapons.js` | Waffen: `BASE_WEAPONS` (Pistole, MP), `derive()` = 4 Hauptwerte → Spielwerte, Schaden mit Abfall, Sprühmuster, Platzhalter-Modelle, Sounds (WebAudio, synthetisch) |
| `avatar.js` | Spielfiguren (auch die eigene, seit v0.2 sichtbar; Kopf in der Ego-Ansicht nur für die Kamera ausgeblendet): Dummy + physische Waffe (GunRig), Hände per IK an Griff und Stütze, Namensschild, Treffer-Prüfung (Kopf-Kugel + Körper-Kapseln an den Knochen) |
| `match.js` | Spielmodi (`MODES`, bisher nur `ffa`), FFA-Regeln: 100 LP, Respawn 3 s, Regeneration nach 5 s, Punkte-/Zeitlimit, Spawn mit größtem Abstand |
| `net.js` | Online: WebRTC-Datenkanäle, Vermittlung über den PeerJS-Server (`NET`), Einladungscode, Host + Gäste (Stern) |
| `play.js` | Spielen (Training, Online, Test aus dem Editor): Ego-Kamera, Viewmodel, HUD, Schießen (Hitscan), Bots, Pause, Aufnahme fürs Replay |
| `replay.js` | `Recorder` (letzte 240 s) und Replay-Modus: Zeitleiste, Tempo, Kameras (Ego, Verfolger, frei), Style-Editor, Export/Import |
| `style.js`, `stylepost.js`, `styleui.js` | Style-Editor aus Euro Flight Simulator (Farbe, Licht, Nebel, Höhennebel, Luftperspektive, Ebenen, Bloom, Konturen, Unschärfe …), Distanzen für Arenen |
| `stilstd.js` | Standard-Look (`STD_STYLE`, Version `STD_STYLE_VER`) |
| `maps.js` | Eingebaute Maps (`MAPS`): Testarena. Geladen wird `rivals/maps/Testarena.json` (Licht vorgebacken, Qualität Mittel); fehlt die Datei, baut `testArena()` sie aus Code (ohne Bake). Neue Map: Datei aus dem Editor exportieren, nach `rivals/maps/` legen, Eintrag in `MAPS` |
| `menu.js` | Hauptmenü: Spielen (Modus → FFA → Lobby), Loadout, Training, Einstellungen, versteckter Reiter oben rechts (Code 282828): Map-Editor, Waffen-Editor, Replay-Editor |
| `weaponed.js` | Waffen-Editor: Mobilität, Präzision, Kontrolle, Handhabung + Grundwerte, abgeleitete Werte, Schadens-Kurve, Export/Import. Bereiche „Modell & Lauf“ (GLB, Lauf-Säule, Griff, Stütze, Visier), „Haltung“ (Dummy-Vorschau Seite/Ego) und „Sound“ (Schuss-Ersteller) |
| `gizmo.js` | Gizmo (TransformControls) für Formen und Objekte: Verschieben, Drehen, Skalieren |
| `editor.js` | Map-Editor: Bauen/Ziehen (wie PolyRunner), Malen, Gelände, Böden, Spawns, Lichter, Volumen, Sonden, Himmel, Backen, Datei, Test |
| `main.js` | Hülle: Zustände `menu`, `play`, `editor`, `weaponed`, `replay`, Schleife, CSS |

## Steuerung im Spiel

WASD laufen, Shift sprinten, Leertaste springen/hochziehen, Strg oder C ducken und sliden (kurz nach dem Absprung: weiterer
Sprung), linke Maus schießen, rechte Maus zielen, R nachladen, 1/2/Q/Mausrad Waffe, Tab Punkte, Esc Pause.

## Bewegung (`move.js`)

- Am Boden Shooter-Steuerung: Zieltempo aus Eingabe × `speedK`, Beschleunigen `accel`, Gegenlenken `counter`, Ausrollen `decel`.
  Rückwärts `back` (86 %). `speedK` = Mobilität der Waffe (`derive().moveK`, beim Zielen `adsMoveK`).
- Slide (Strg/C) ab `slideMin` Tempo, Schub `slideBoost`, am Hang abwärts schneller (`slideSlope`), Grenze `airSlideCap`.
- Flug-Slide: Slide bis `airSlideWin` s nach dem Absprung = weiterer Sprung (bis `airSlide` mehr Tempo).
- Wallrun (seitlich an Wänden), Wand hochlaufen, Kante greifen, hängen, hangeln, hochziehen, Wandsprung.
- **Zweihandwaffen** (`oneHand: false`, z. B. Sturmgewehr): `canClimb = false` → kein Wand-Hochlaufen, kein Hängen, nur Kanten bis 1 m.
  Wallrun und Slide gehen weiter.
- Fallschaden ist aus (`safe`/`stumble`/`deadly` = 999).
- Klettern, Hängen, Hochziehen, Flanke laufen `climbK`-mal schneller (1,3 = 30 %): gleiche Bahn, Zeit gestaucht.

## Map-Format (.json)

```
{ format: "rivals-map", v: 1, id, name,
  sky: { time, az, sunI, ambI },                       // Uhrzeit (0–24), Sonnenrichtung (Grad), Stärke Sonne/Himmel
  structs: [ { id, s, o, n, u, pts, h, c, tex? } ],    // Prismen wie in PolyRunner (+ gemalte Textur tex = RGBA-Raster)
  spawns: [ { id, p: [x,y,z], yaw } ],
  lights: [ { id, type: "bulb"|"spot"|"area", p, r?: [Grad x,y,z], c, i, range, size?, angle?, pen?, w?, hgt?, dyn? } ],
  vols:   [ { id, p, r, s: [x,y,z], c, d, sun, amb, lamp?, edge?, noise? } ],   // Volumen (Dichte d, Sonnen-/Himmels-/Lampenanteil)
  probes: [ { id, p, s } ],                            // alt: von Hand gesetzte Sonden; leer = das Spiel setzt sie selbst (world.autoProbes, seit v0.22)
  veg?: { grass: [x, z, rot, s, …], … },               // Gras (seit v0.22)
  terrain: { n, cell, org, wc: 4, h: RLE, w: RLE },    // Höhe und 4 Bodengewichte (Gras, Erde, Asphalt, Pfütze)
  bake?: { … } }                                       // gebackenes Licht, siehe unten
```

- Lichter: `bulb` = Glühbirne (Punkt, `size` = Birnengröße für weiche Schatten), `spot` = Scheinwerfer (`angle`, Rand `pen` in %),
  `area` = Fläche (`w` × `hgt`). `dyn: true` = auch im Spiel als Echtzeit-Licht (teuer, sparsam benutzen).
  Vor dem Backen zeigt der Editor die Lichter als Echtzeit-Vorschau, danach kommt ihr Licht aus der Lightmap.
- Im Browser speichert der Editor Map und Bake getrennt (`KEYS.map`, `KEYS.bake`), damit Rückgängig schnell bleibt.
  Beim Export landet beides in einer Datei.

## Gebackenes Licht (`bake`)

```
bake: { v: 1, at, q, D, aw, ah, k, png,               // Atlas aw × ah, D Texel/m, PNG (sRGB, Wert × k = Licht)
        items: { structId: [px, py, sig] },             // Platz im Atlas + Fingerabdruck der Form (geändert → Hinweis „neu backen“)
        t: { res, k, png },                             // Gelände: 1 Texel je Rasterpunkt
        vols: { volId: { nx, ny, nz, k, data, sig } },  // 3D-Licht je Volumen: RGB Lampen-Streulicht, A Sonne sichtbar
        lsig }                                          // Fingerabdruck von Lichtern/Himmel/Volumen
```

- Gespeichert wird Lampenlicht + Himmelslicht + Abpraller. Die direkte Sonne bleibt Echtzeit (Spieler werfen Schatten, Sonne ist im Style änderbar).
- Spieler und Waffen bekommen kein gebackenes Licht (nur Sonne + Himmel + `dyn`-Lampen).
- Sonden werden nach dem Laden/Backen einmal gerendert (Würfel 256 px) und spiegeln sich in Pfützen und nassem Asphalt.

## Online (`net.js`)

- Vermittlung (seit v0.24): mehrere öffentliche Server gleichzeitig (`NET.mittler`: PeerJS und drei MQTT-Server, eigene kleine Protokolle, keine
  Bibliothek). Jede Nachricht geht über alle, doppelte werden verworfen. Raumname und AES-Schlüssel kommen per PBKDF2 aus dem Einladungscode, auf
  den öffentlichen Servern liegt also nichts Lesbares. Abgebrochene Verbindungen bauen sich selbst neu auf. Kennung: Host `host`, Gäste `g…`.
- Gast wiederholt sein Angebot alle 2,5 s. Keine Antwort nach 16 s = `noHost`; Antwort, aber kein Weg (2 Versuche) = `blockiert`.
- `ICE`: STUN und die öffentlichen TURN-Server von PeerJS (Umweg). Fallen die aus, hier einen eigenen TURN-Server eintragen.
- `netzTest()`: Verbindungstest im Menü. Tests: `window.RIVNET = { NET: { mittler }, ICE }` vor dem Laden setzen.
- Kanäle: `r` zuverlässig (Lobby, Treffer, Ereignisse), `u` schnell/unzuverlässig (Bewegung). Große Nachrichten (Map) in Stücken.
- Nachrichten: `hello`/`lobby`/`start` (Lobby, Map-Übertragung), `s` eigener Zustand 30×/s → Host, `S` Host verteilt alle Zustände,
  `f` Schuss-Effekt, `h` Treffer-Meldung des Schützen an den Host, `e` Ereignisse (Schaden, Kill, Respawn), `m` Spielstand 2×/s.
- Der Host entscheidet über Leben, Punkte und Spawns. Treffer meldet der Schütze (der Host prüft nur grob) → schnell, aber nicht cheat-sicher.
- Andere Spieler werden 100 ms in der Vergangenheit gezeigt (Interpolation).

## Waffen (`weapons.js`, Export `rivals-weapon`)

```
{ id, name, cls, slot: "primary"|"secondary", oneHand, mode: "semi"|"auto", dmg, head, rpm, mag, reserve, reload,
  near, far, minDmg,                          // voller Schaden bis near m, ab far m nur noch minDmg %
  mobility, precision, control, handling,     // vier Hauptwerte 1–100
  zoom, tracer, color, accent,
  sound?,                                    // Schuss-Sound (rivals-sound, siehe shotsynth.js), sonst Vorlage nach cls
  hold?: { x, y, z, roll, ads },             // Haltung: Versatz Seite/Höhe/Abstand in cm, Verkanten in Grad (Hüfte), Visier-Abstand in cm
  glb?, glbName?,                             // eigenes Modell (GLB als Base64), sonst Platzhalter nach cls
  rig?: { s, b0, b1, up, g, f, v, noFore?,    // im Modell-Raum: Maßstab, Lauf hinten/Mündung, Oberseite, Griff, Stütze, Visier
          d: { mz, sv, fz, back } } }         // dieselben Punkte im Waffen-Raum (Griff = 0, Lauf −Z, oben +Y, Meter), back = Schaftlänge
```

- Mobilität: Lauftempo mit der Waffe (100 = wie ohne Waffe, 1 = sehr langsam; `moveK = 0,3 + 0,7 · m`), auch beim Zielen.
- Präzision: Streuung aus der Hüfte und im Visier bei Einzelschüssen.
- Kontrolle: Rückstoß, Verziehen zur Seite, Aufblühen der Streuung im Dauerfeuer, Rückkehr.
- Handhabung: Zeit ins Visier, Nachladen, Waffenwechsel, Schießen nach dem Sprint, dazu wie straff die Waffe dem Blick folgt (Trägheit).
- Waffen liegen seit v0.2 in IndexedDB (wegen der Modelle). Online schickt jeder Spieler seine Waffen (mit Modell) einmal an alle (`w`, Nachfrage `wq`).

## Bekannte Grenzen

- Modelle und Sounds sind Platzhalter (kommen von Noah). Keine Vegetation.
- Flächenlicht in der Echtzeit-Vorschau nur angenähert (Scheinwerfer), gebacken korrekt.
- Formen skalieren verwirft ihre gemalte Textur.
- Die Waffen-Kollision prüft die Laufachse (ein Strahl), nicht jede Kante des Modells. Andere Spieler zeigen die Waffen-Haltung aus Blick + eigener Kollisionsrechnung.
- Ohne TURN-Server klappt Online in manchen Netzen nicht.

## Performance-Regeln (seit v0.23)
- **Nie die Zahl der Lichter im Spiel ändern** (Licht hinzufügen/entfernen oder `visible` umschalten, auch indirekt über ein Eltern-Objekt): three.js übersetzt dann alle Shader neu → Standbild. Lichter an- und ausschalten nur über `intensity`. Darum hat keine Waffe ein eigenes Licht; das Mündungsfeuer ist ein einziges `PointLight` in `play.js` (`this.mflash`).
- **Effekt-Materialien:** Für jede Art bleibt ein unsichtbarer Halter in der Szene (`this.keep`), damit das Shader-Programm beim Freigeben der Effekte nicht verworfen wird.
- Beim Spielstart `renderer.compileAsync(scene, camera)`.
