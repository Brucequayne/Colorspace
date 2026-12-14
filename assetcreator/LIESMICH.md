# Asset Creator – Aufbau

3D-Werkzeug von Color Space für eigene Assets mit GLB-Export. **v0.1** (15.12.2026): Grundstruktur + erster Editor (Tree Creator).

## Dateien
- `assetcreator.js` (Hauptordner): Lader, `window.AssetCreator.mount/unmount`, Modulliste `MODULES`, Import-Map `ac/…`.
- `assetcreator/src/core.js`: Namensraum `AC`, Texte `L2`, Zufall `rng(seed)`, Farben (`hex2lin`: sRGB → linear), Editor-Register (`registerEditor`, `sanitize`).
- `mesh.js`: gemeinsames Netz-Format. `MeshBuilder` (pos/nor/col/idx), `tube()` (Röhre mit Spitze/Deckel), `triFlat()`, `finish(flat)`, `icosa(sub)`, Vektor-Helfer `V`.
- `glb.js`: `buildGLB(parts, meta)` → ArrayBuffer (glTF 2.0 binär, POSITION/NORMAL/COLOR_0/Indizes, ein Material je Teil).
- `store.js`: Autospeicher (`localStorage`, Schlüssel `colorspace-assetcreator-v1`) und Projektdatei-Format (`colorspace-asset-project`).
- `viewport.js`: three.js-Ansicht, Bahnkamera von Hand, Licht, Boden, Raster, Maßstab-Figur, Rendern nur bei Änderung.
- `panel.js`: baut die Einstellungs-Leiste aus dem Parameter-Schema des Editors (range, select, color, bool, seed).
- `main.js`: Hülle (Leiste, Editor-Wechsel, Aufbau, Export, Rückgängig, Autospeicher).
- `editors/index.js`: Liste der Editoren (+ `PLANNED` = ausgegraute Platzhalter). `editors/tree.js`: Tree Creator.

## Neuen Editor einbauen
1. Datei `editors/<name>.js`: am Ende `registerEditor({ id, name, version, groups, params, presets, keep, build })`.
   - `params`: Liste von `{ k, g (Gruppe), type: range|select|color|bool|seed, l: L2(…), def, min, max, step, u }`.
   - `build(params)` gibt `{ parts: [{ name, mesh, doubleSided, rough }] }` zurück. `mesh` kommt aus `MeshBuilder.finish(flat)`.
2. Zeile `import "ac/editors/<name>.js";` in `editors/index.js` (und aus `PLANNED` streichen).
3. Zeile `"editors/<name>.js"` in `MODULES` von `assetcreator.js`.
Leiste, Vorlagen, Autospeicher, Projektdatei, Rückgängig und GLB-Export funktionieren dann ohne weiteren Code.

## Konventionen
- Maßstab 1 Einheit = 1 Meter, Y nach oben, Boden bei 0. Farben als Vertex-Farben (keine Texturen bis auf Weiteres).
- Gleicher Seed = gleiches Ergebnis. Zufall, der nicht die Form ändern soll (z. B. Blätter), läuft über eigene `rng`-Ströme je Teil.
- Der Autospeicher hält je Editor einen Stand (`projects[editorId]`), Fremdwerte laufen über `sanitize`.

## Tree Creator (v0.1)
Rekursive Äste (`grow`): Stamm → Hauptäste → Unteräste (bis 3 Ebenen), Kurve mit fester Biegeachse plus Schwerkraft, Radius verjüngt, Astansatz mit Drehwinkel je Ast, Krone als Kegelform.
Blätter an den Enden der letzten Ebene: Klumpen (Ikosaeder, Low), Raute (Mid), gewölbtes Blatt (High), Nadeln. Detailgrad `poly` (low/mid/high) steuert Rundung, Segmente, Kugel-Unterteilung und Blattmenge. Obergrenze 60 000 Blätter.

## Geplant
Building Creator (modulare Häuser), Car Creator (aus Raycrr `carmesh.js`/`carbau.js`), weitere Exportformate (OBJ, Color-Space-JSON), Texturen.
