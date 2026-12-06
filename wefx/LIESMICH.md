# WeFX – Aufbau

- `wefx.js` (im Hauptordner, von `index.html` geladen): Kern – Oberfläche, Player, Effektkette, Export (schneller Weg wie EZ Crop), Baken, Analyse, WebGL-Hilfe `util.shade`.
- `wefx/fx-<id>.js`: je Effekt eine Datei, meldet sich mit `WeFX.register({...})` an und wird beim Öffnen von WeFX nachgeladen.
  Neue Effekte: Datei hier anlegen und die id in `FX_FILES` in `wefx.js` eintragen. Vorlage: `fx-wave.js`.

| Datei | Effekt |
|---|---|
| fx-grade.js | Grading (Belichtung, Kontrast, Lichter/Tiefen, Weiß/Schwarz, Klarheit, Struktur, Weißabgleich, Farbton, Sättigung, Dynamik, HSL) – seit v0.14 |
| fx-grain.js | Filmkorn (35 mm, 16 mm, Super 8, Digital) – seit v0.14 |
| fx-stabil.js | Stabilisierung (Analyse + Glätten/Stativ, Auto-Zoom) – seit v0.14 |
| fx-colorblur.js | Color Blur (auch von SkapeForm genutzt) |
| fx-datamosh.js | Datamosh (auch von SkapeForm genutzt) |
| fx-wave.js | Welle |
| fx-rgbsplit.js | RGB-Split |
| fx-pixelate.js | Pixel |

Seit v0.14.1 liegen die Effekte in diesem Ordner (vorher im Hauptordner).

## Update v0.15 (06.12.2026)
- Pipette (`pick`) hat zusätzlich ein Farbfeld `.wx-pkc` zum Einstellen von Hand.
- An/Aus-Keyframes für jeden Effekt: `it.keys` [{t, on}], `keyOn(it, t)` (vor der ersten Marke gilt das Gegenteil der ersten), in `runChain` wird ein ausgeschalteter Effekt übersprungen; nach einer Pause rendert er mit `cont: false`. Anzeige grün/rot in der Zeitleiste.
- Afterglow: Effekt-Definition kann `nachlauf(p, fps)` liefern (Color Blur: `p.after ? ceil(len) : 0`). `renderVideo` hängt so viele Bilder an, Grundbild = letztes Bild eingefroren, Render mit `after: true`. Nur im Export, Ton wird nicht verlängert.
- Setup-Dateien: Diskette (`data-wx="save"`) schreibt `Setup_<Name>.txt` (JSON `typ: "wefx-setup"`: werte, mix, an, keyframes, bereich), Ordner-Symbol (`load`) lädt sie wieder.
