/* Asset Creator – Lader (seit v0.1; seit v0.11 Vollbild mit Startmenü, steht in FULL der Startseite; seit v0.12 mit Building Creator, seit v0.13 mit Hallen und Abstufungen, seit v0.14 mit Rock Creator und Paletten, seit v0.15 mit prozeduralem Ziegel-Material, seit v0.16 mit Detail-Painter für Efeu und Brüche, seit v0.17 mit Fabriken und Rohren, seit v0.18 mit Terrain Generator, v0.18.5 Hotfix Auge/Höhenregler/Wasserfluss, seit v0.19 ohne Zwischenspeicher: beim Verlassen wird alles freigegeben, Speichern nur als Datei).
   3D-Werkzeug für eigene Assets mit GLB-Export. Jeder Editor (Tree Creator, später Building Creator, Auto …) ist eine eigene Datei
   in assetcreator/src/editors/. Die Startseite lädt nur diese Datei; die Module liegen im Ordner assetcreator/ und Three.js kommt aus lib/three/.
   Import-Map gemeinsam mit den anderen 3D-Apps (window.CSImport): jedes Modul ("ac/…") bekommt den Cache-Stempel der Startseite.
   Neuer Editor: Datei in editors/, Zeile in editors/index.js, Zeile in MODULES.
   Aufbau: assetcreator/LIESMICH.md */
(function () {
  var MODULES = [
    "core.js",             // Namensraum, Texte (L2), Zufall, Farben, Editor-Register
    "workers.js",          // Rechnen auf allen Kernen: Worker-Pool für Terrain Generator und Rock Creator (seit v0.27)
    "mesh.js",             // gemeinsames Netz-Format (Positionen, Normalen, Vertex-Farben), Röhren, Kugeln
    "glb.js",              // GLB-Export (glTF 2.0 binär)
    "lod.js",              // LOD-Export: Low-Poly-Hülle mit aufgemalter Fassade, LOD1 und LOD2 (seit v0.21, neu v0.28)
    "store.js",            // Autospeicher im Browser, Projektdateien
    "viewport.js",         // 3D-Ansicht mit Bahnkamera
    "panel.js",            // Einstellungs-Leiste aus dem Parameter-Schema
    "textures.js",         // prozedurale Fassaden- und Dachtexturen (seit v0.14)
    "procedural.js",       // prozedurale Materialien: Ziegel wie Blenders Brick Texture (seit v0.15)
    "editors/tree.js",     // Tree Creator (seit v0.1)
    "scifi/tex.js",        // Sci-Fi-Gebäude: Texturen für Hüllplatten und Böden (seit v0.3)
    "scifi/kit.js",        // Sci-Fi-Gebäude: Baukasten (Grundkörper, Fassadenflächen, LOD-Hülle), für alle Styles (seit v0.3)
    "scifi/types.js",      // Sci-Fi-Gebäude: Typen mit Maßen und Vorlagen, für alle Styles (seit v0.3)
    "scifi/plan.js",       // Baukasten: Bauteile, Einstellungen, Werkzeuge auf dem Bauplan (seit v0.34)
    "scifi/plaene.js",     // Baukasten: Grundpläne der 11 Gebäudetypen (seit v0.34)
    "scifi/bau.js",        // Baukasten: baut jedes Bauteil prozedural (seit v0.34)
    "scifi/baukasten.js",  // Baukasten: Bedienung, Griffe, Leiste (seit v0.34)
    "scifi/retro80/bauteile.js", // Style 1 „80s Retro-Futurismus“: Bauteile (seit v0.3)
    "scifi/retro80/typen.js",    // Style 1: die 11 Gebäudetypen (seit v0.3)
    "scifi/retro80/stil.js",   // Style 1: Zuordnung für den Baukasten (seit v0.34)
    "scifi/retro80/index.js",    // Style 1: Farbwelten (seit v0.3)
    "scifi/outsider/bauteile.js", // Style 2 „Desert Outsiders“: Bauteile (seit v0.31)
    "scifi/outsider/typen.js",    // Style 2: die 11 Gebäudetypen (seit v0.31)
    "scifi/outsider/stil.js",   // Style 2: Zuordnung für den Baukasten (seit v0.34)
    "scifi/outsider/index.js",    // Style 2: Farbwelten (seit v0.31)
    "scifi/crossaint/bauteile.js", // Style 3 „Y2K Crossaint“: Bauteile (seit v0.33)
    "scifi/crossaint/typen.js",    // Style 3: die 11 Gebäudetypen (seit v0.33)
    "scifi/crossaint/stil.js",   // Style 3: Zuordnung für den Baukasten (seit v0.34)
    "scifi/crossaint/index.js",    // Style 3: Farbwelten (seit v0.33)
    "scifi/dystopian/tex.js",       // Style 4 „Dystopian Brutalist“: Sichtbeton und rissige Platten (seit v0.35)
    "scifi/dystopian/plaene.js",    // Style 4: eigene Kompositionen der Gebäudetypen (seit v0.35)
    "scifi/dystopian/bauteile.js",  // Style 4: Schutt, kahle Bäume, Mahnmale, Geländer (seit v0.35)
    "scifi/dystopian/typen.js",     // Style 4: ganze Gebäude (seit v0.35)
    "scifi/dystopian/stil.js",      // Style 4: Baukörper aus Betonschichten, Fassade, Dächer (seit v0.35)
    "scifi/dystopian/index.js",     // Style 4: Farbwelten (seit v0.35)
    "scifi/neoceo/tex.js",          // Style 5 „Neo-CEO“: weiße Verbundplatten (seit v0.36)
    "scifi/neoceo/plaene.js",       // Style 5: eigene Kompositionen der Gebäudetypen (seit v0.36)
    "scifi/neoceo/bauteile.js",     // Style 5: Stelen, Geländer, Pflanzkübel, Skulpturen (seit v0.36)
    "scifi/neoceo/typen.js",        // Style 5: ganze Gebäude, eigene Arena (seit v0.36)
    "scifi/neoceo/stil.js",         // Style 5: Decks, Glasbänder, Bügel, Dächer (seit v0.36)
    "scifi/neoceo/index.js",        // Style 5: Farbwelten (seit v0.36)
    "scifi/index.js",      // Sci-Fi-Gebäude: Liste der Styles, Parameter, Aufbau (seit v0.3)
    "editors/building.js", // Building Creator (seit v0.12)
    "editors/rock.js",     // Rock Creator (seit v0.14)
    "weapon/model.js",     // Weapon Creator: Grundformen, Netz-Werkzeuge (Loop Cut, Extrudieren …) (seit v0.24)
    "weapon/csg.js",       // Weapon Creator: Vereinigen (Clipping), glatte Normalen, Export-Aufbau (seit v0.24)
    "weapon/doc.js",       // Weapon Creator: Dokument (Objekte, Flächengruppen), Beispiel-Pistole (seit v0.24)
    "weapon/edit.js",      // Weapon Creator: Modellieren mit der Bedienung von EuroFly/Raycrr (seit v0.24)
    "weapon/sound.js",     // Weapon Creator: Schuss-Klang-Baukasten, WAV-Export (seit v0.24)
    "weapon/app.js",       // Weapon Creator: Oberfläche, Flächengruppen-Fenster, Speichern, Export (seit v0.24)
    "editors/weapon.js",   // Weapon Creator (neu seit v0.24)
    "planet/noise.js",     // Planet Creator: Rauschen, Voronoi (seit v0.23)
    "planet/gen.js",       // Planet Creator: Generator (seit v0.23)
    "planet/layers.js",    // Planet Creator: Ebenen-Ansicht (seit v0.23)
    "editors/planet.js",   // Planet Creator (seit v0.23)
    "terrain/engine.js",   // Terrain Generator: Rauschen, Layer, Erosion, Texturen, PNG (seit v0.18)
    "terrain/brushes.js",  // Terrain Generator: Pinsel (seit v0.18)
    "terrain/view.js",     // Terrain Generator: 3D-Ansicht des Höhenfelds (seit v0.18)
    "terrain/app.js",      // Terrain Generator: Oberfläche, Kacheln, Speicher, Export (seit v0.18)
    "editors/terrain.js",  // Terrain Generator (seit v0.18)
    "editors/index.js",    // Liste der Editoren
    "main.js"              // Hülle: Leiste, Editor-Wechsel, Export, Autospeicher
  ];
  var stamp = "";
  try { var m = /[?&]v=([^&]+)/.exec(document.currentScript.src); if (m) stamp = m[1]; } catch (e) {}
  var q = stamp ? "?v=" + stamp : "", host = null, mod = null, token = 0;
  var CS = window.CSImport || (window.CSImport = { map: {}, done: false,
    add: function (o) { for (var k in o) if (!(k in this.map)) this.map[k] = o[k]; },
    ensure: function () { if (this.done) return; this.done = true; var s = document.createElement("script"); s.type = "importmap"; s.textContent = JSON.stringify({ imports: this.map }); document.head.appendChild(s); } });
  (function () {
    var imp = { "three": "./lib/three/three.module.min.js" + q, "three/addons/": "./lib/three/addons/" };
    MODULES.forEach(function (f) { imp["ac/" + f] = "./assetcreator/src/" + f + q; });
    CS.add(imp);
  })();
  function fail(el, e) {
    el.innerHTML = '<div style="padding:40px 20px;color:#bbb;text-align:center;font:600 15px system-ui">' +
      "Asset Creator konnte nicht geladen werden. / Asset Creator could not be loaded.<br>" + String((e && e.message) || e) + "</div>";
  }
  window.AssetCreator = {
    mount: function (el, lang) {
      host = el; var my = ++token;
      CS.ensure();
      import("ac/main.js").then(function (m) { mod = m; if (host === el && my === token) m.mount(el, lang, stamp); }).catch(function (e) { if (host === el) fail(el, e); });
    },
    unmount: function () { token++; if (mod) mod.unmount(); host = null; },
    _debug: function () { return mod && mod._debug ? mod._debug() : null; }
  };
})();
