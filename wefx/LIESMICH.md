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
