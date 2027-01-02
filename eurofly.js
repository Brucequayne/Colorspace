/* Euro Flight Simulator – Lader (seit 08.12.2026, Grundgerüst aus Raycrr v0.21.2).
   Flugzeug-Ersteller (Rumpf aus Zylinder, Flügel aus Quader, Triebwerk-Ersteller) und Testflug auf einer 24-km-Testfläche.
   Die Startseite lädt nur diese Datei. Das Spiel liegt im Ordner eurofly/ als ES-Module; Three.js kommt aus lib/three/.
   Import-Map gemeinsam mit den anderen 3D-Apps (window.CSImport): jedes Modul ("ef/…") bekommt den Cache-Stempel der Startseite.
   Aufbau: eurofly/LIESMICH.md */
(function () {
  var MODULES = [
    "core.js",        // Namensraum, Texte (L2), Speicher (IndexedDB für große Daten), Mathe, Zufall, Rauschen
    "engine.js",      // Renderer, Kamera, Himmel, Sonne/Licht, Nebel, Schatten
    "post.js",        // Look / Nachbearbeitung
    "stylepost.js",   // Style-Nachbearbeitung (seit v0.26)
    "style.js",       // Style-System: Daten, Pre-Effekte, Kamera-Look (seit v0.26)
    "terrain.js", "pinsel.js",     // Gelände (bis 24 × 24 km)
    "road.js",        // Straßen = Landebahnen und Rollwege
    "airport.js",     // Flughäfen: Zonen, Pisten- und Parkplatz-Namen (seit v0.16)
    "wasser.js",      // Wasserspiegel: Ebene mit einstellbarer Höhe, Farbe und Spiegelung (seit v0.17.6)
    "blinklicht.js", "tuerblick.js", "tagesziele.js",   // Blinklichter, Kabine durch offene Türen, Tagesziele (seit v0.77)
    "nachtfenster.js",   // Fenster, die nachts leuchten (seit v0.77)
    "strassennetz.js", "staedteui.js",   // Städte mit Straßennetz, Reiter STÄDTE im Map-Editor (seit v0.77)
    "stadt.js",       // Kosmetische Städte: Straßenmuster (einzeln, Raster, Voronoi) und graue Stadtflächen (seit v0.17)
    "marker.js",      // Anflug-Marken über dem fertigen Bild, unabhängig vom Look (seit v0.39.4)
    "ueberlast.js",   // Schaden durch zu hohes Tempo an Fahrwerk, Klappen, Luftbremsen (seit v0.39.4)
    "atc.js",         // Flughafen im Flug: Punkte, Info-Fenster, Landeerlaubnis (seit v0.16)
    "rollfeld.js",    // Verbindungen von Pisten, Rollwegen, Parkplätzen als glatte Fläche (seit v0.39.2)
    "junction.js",    // Kreuzungen und Einmündungen
    "contrail.js",   // Kondensstreifen (seit v0.25.6)
    "replay.js",      // Aufnahme und Replay-Editor (seit v0.26)
    "styleui.js", "stilstd.js", "fernschatten.js", "wind.js", "effekte.js", "flugschatten.js", "minimap.js",     // Style Editor (seit v0.26)
    "veglod.js",      // Low-Detail-Modelle für Bäume und Steine (seit v0.15.5)
    "euhaus.js",      // die 13 europäischen Häuser: Maße, Fern-Modelle, Zuordnung alter Plätze (seit v0.39.2)
    "bauten.js",      // Gebäude-Pinsel: Häuser aus .glb (Stile, Instancing, Kollision)
    "models.js",      // Low-Poly-Modelle: Bäume, Steine, Gras
    "vegetation.js",  // Vegetation
    "race.js",        // (aus Raycrr, vom Map-Editor gebraucht)
    "fbxdaten.js",    // Noahs Blender-Modelle (Objekte im Map-Editor)
    "save.js", "items.js", "kleidung.js",   // (aus Raycrr, von Häusern/Objekten gebraucht)
    "car.js", "spielautos.js",              // (aus Raycrr, von Objekten im Map-Editor gebraucht)
    "objekte.js",     // Objekte auf der Map
    "houses.js",      // Haus-Bauteile
    "haeuser.js",     // fertige Häuser für den Map-Editor
    "world.js",       // Welt = Gelände + Straßen + Vegetation + Häuser; Testfläche 24 km
    "sceneio.js",     // Map als .txt exportieren/importieren, automatisch speichern
    "input.js",       // Tastatur und Controller
    "carmesh.js",     // Mesh-Baukasten aus Raycrrs Auto-Ersteller (Loop Cut, Extrude, Felgen-Modifier)
    "planemesh.js",   // Flugzeug-Baukasten: Rumpf, Flügel, Triebwerk (gedrehte Felge), Fahrwerk
    "flugbau.js",     // Baukasten: Flügel, Rümpfe, Leitwerke, Triebwerke aus Maßen; Bolder B-250 (seit v0.44)
    "prefabs.js",     // Prefabs im Flugzeug-Ersteller: fertige und eigene Bauteile (seit v0.44)
    "standardflugzeuge.js",   // Mitgelieferte Flugzeuge (JSON-Exporte aus dem Flugzeug-Ersteller)
    "flugzeug.js",    // Flugzeug-Werte (Specs), Liste im Speicher
    "jetsound.js",    // Triebwerk-Synthesizer (seit v0.11)
    "jetsoundtab.js", // Flugzeug-Ersteller: Reiter Sound (seit v0.11)
    "gewichtui.js",   // Gewichts-Übersicht mit MTOW-Linie (seit v0.14)
    "planebau.js",    // Flugzeug-Ersteller: Modellieren
    "planeeditor.js", // Flugzeug-Ersteller: Liste, Reiter Modell und Specs
    "flight.js",      // Testflug: Flugmodell, Fahrwerk, Hebel, künstlicher Horizont
    "stadtui.js",     // Editor-Werkzeuge Infrastruktur und Stadtfläche (seit v0.17)
    "wingflex.js",    // Flügelbiegung (seit v0.21)
    "luken.js",       // Fahrwerksklappen (seit v0.45)
    "klappen.js",     // Klappen und Luftbremsen (seit v0.22)
    "fenster.js",     // Fenster und Türen im Rumpf (seit v0.30)
    "welt.js",        // Welt aus Kacheln (seit v0.20)
    "buendel.js", "leistung.js",   // weniger Zeichenbefehle, Leistungsanzeige (seit v0.40)
    "bodendecke.js", "deckmuster.js",   // Pflanzendecke bis zum Horizont (seit v0.39.9)
    "procveg.js",     // prozedurale Vegetation aus der Bodenart (seit v0.19)
    "terrainimport.js",   // Gelände-Import aus Höhenkarte und Biome-Maske (seit v0.19)
    "importui.js",    // Editor: Import-Dialog (seit v0.19)
    "startwahl.js", "wetter.js", "zeit.js", "thema.js",   // Flughafen-Wahl, Wetter, Tageszeit (v0.40.1), Farben und Formen der Oberfläche (seit v0.37)
    "wasserphysik.js", // Flugzeug im Wasser: Notwasserung, Auftrieb, Volllaufen (seit v0.39.9)
    "zustand.js",     // Zustand und Verschleiß: Federung, Reifen, Bremsen, Triebwerke (seit v0.18)
    "geoschnitt.js",  // Netze an Bruchstellen zerlegen (seit v0.35)
    "crashfx.js",     // Feuer, Rauch, Funken, Bodenspuren, Crash-Geräusche (seit v0.35)
    "softbody.js",    // Flugzeug als verformbarer Körper beim Aufprall (seit v0.37)
    "zerstoerung.js", // Schadensmodell: Bauteile, Bruch, Trümmer, Dellen, Opfer (seit v0.35)
    "popup.js",       // frei verschiebbare Pop-up-Fenster (seit v0.18)
    "hangar.js", "figur.js", "zufuss.js",   // Spieler-Hangars, Spielfigur, Aussteigen und Laufen (seit v0.43)
    "karriere.js", "karriereflug.js", "laptop.js", "gruenden.js",   // Karriere: Regeln und Spielstand, Aufträge im Flug, Laptop, Neue Karriere (seit v0.43)
    "editor.js",      // Map-Editor
    "ladebild.js", "shaderwache.js", "flugbild.js", "tasten.js", "netz.js", "multiplayer.js", "mitflug.js", "teleport.js", "zuschauen.js", "spielstand.js", "wetterlauf.js", "landung.js", "maus.js", "qr.js", "handy.js", "bahnlichter.js", "bauplaene.js", "innenbau.js", "cockpit.js", "innenbild.js", "innenlicht.js", "service.js", "pistenlinie.js", "gross.js", "gebiet.js", "wolken.js", "wolkenui.js", "spiegel.js", "grafikwerte.js", "grafikui.js", "bueroform.js", "stadtform.js", "stadtbau.js", "regen.js", "grafik.js", "abdruecke.js", "innenraum.js", "cockpiteditor.js", "livery.js", "liveryui.js",   // Ladebildschirm, Seitenansicht der Flugzeuge (seit v0.46)
    "menu.js",        // Hauptmenü
    "main.js"         // Hülle: Start, Zustände, Schleife, Gestaltung
  ];

  var stamp = "";
  try { var m = /[?&]v=([^&]+)/.exec(document.currentScript.src); if (m) stamp = m[1]; } catch (e) {}
  var q = stamp ? "?v=" + stamp : "", host = null, mod = null, token = 0;
  var CS = window.CSImport || (window.CSImport = { map: {}, done: false,
    add: function (o) { for (var k in o) if (!(k in this.map)) this.map[k] = o[k]; },
    ensure: function () { if (this.done) return; this.done = true; var s = document.createElement("script"); s.type = "importmap"; s.textContent = JSON.stringify({ imports: this.map }); document.head.appendChild(s); } });
  (function () {
    var imp = { "three": "./lib/three/three.module.min.js" + q, "three/addons/": "./lib/three/addons/" };
    MODULES.forEach(function (f) { imp["ef/" + f] = "./eurofly/src/" + f + q; });
    CS.add(imp);
  })();
  function fail(el, e) {
    el.innerHTML = '<div style="position:fixed;inset:0;z-index:30;background:#111214;color:#bbb;display:flex;align-items:center;justify-content:center;font:600 15px system-ui;padding:24px;text-align:center">' +
      "Euro Flight Simulator konnte nicht geladen werden. / Euro Flight Simulator could not be loaded.<br>" + String((e && e.message) || e) + "</div>";
  }
  window.EuroFly = {
    mount: function (el, lang) {
      host = el; var my = ++token;
      el.innerHTML = '<div style="position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;justify-content:flex-end;padding:0 7vw 9vh;background:linear-gradient(180deg,#141C29 0%,#263850 46%,#6E7F95 74%,#D9A48A 100%);color:#EAF0F6;font:16px system-ui,sans-serif"><h1 style="margin:0 0 6px;font:800 clamp(30px,5vw,58px)/1 system-ui,sans-serif;letter-spacing:-.02em">Euro Flight Simulator</h1><p style="margin:0 0 120px;color:#D3DEEA">' + (lang === "en" ? "Loading program …" : "Programm wird geladen …") + "</p></div>";   /* v0.46: gleiche Farben wie der Ladebildschirm (ladebild.js) */
      CS.ensure();
      import("ef/main.js").then(function (m) { mod = m; if (host === el && my === token) m.mount(el, lang, stamp); }).catch(function (e) { if (host === el) fail(el, e); });
    },
    unmount: function () { token++; if (mod) mod.unmount(); host = null; }
  };
})();
