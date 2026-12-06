/* Leaarn – Lader.
   Lernspiel: Hub (Zuhause) in Low-Poly-3D wie Poly Racer, Lernaufgaben am Schreibtisch bringen Geld.
   Die Startseite lädt nur diese Datei. Das Spiel liegt im Ordner leaarn/ als ES-Module; Three.js kommt aus lib/three/.
   Import-Map gemeinsam mit Poly Racer (window.CSImport): jedes Modul ("le/…") bekommt den Cache-Stempel der Startseite.
   Aufbau: leaarn/LIESMICH.md */
(function () {
  var MODULES = [
    "core.js",        // Namensraum, Texte (L2), Speicher, Mathe, Zufall, Rauschen (aus Poly Racer)
    "engine.js",      // Renderer, Kamera, Himmel, Sonne/Licht, Nebel, Schatten (aus Poly Racer)
    "terrain.js",     // Gelände 360 × 360 auf 1440 m (aus Poly Racer)
    "road.js",        // Straßen (aus Poly Racer)
    "junction.js",    // Kreuzungen und Einmündungen (seit v0.19.8)
    "models.js",      // Low-Poly-Modelle: Bäume, Steine, Gras, Auto (aus Poly Racer)
    "vegetation.js",  // Vegetation (aus Poly Racer, wächst nicht in Häusern)
    "wind.js",        // Wind-Symbol (aus Poly Racer)
    "race.js",        // Checkpoints (aus Poly Racer, für spätere Fahr-Aufgaben)
    "fbxdaten.js",    // Noahs Blender-Modelle als fertige Netze (seit v0.25)
    "objekte.js",     // Objekte auf der Map: Straßenlaterne … (seit v0.19)
    "houses.js",      // Haus-Bauteile, Hausbau, Kollision, Türen, Interaktionen
    "haeuser.js",     // fertige Häuser für den Map-Editor (Starterhaus)
    "besitz.js",      // Häuser kaufen und mieten (seit v0.20)
    "wohnung.js",     // Wohnung einrichten, Möbel-Lager, Umzug (seit v0.24)
    "world.js",       // Welt = Gelände + Straßen + Vegetation + Häuser; Standard-Hub
    "sceneio.js",     // Map als .txt exportieren/importieren, automatisch speichern
    "input.js",       // Tastatur und Controller
    "car.js",         // Fahrzeug (aus Poly Racer, später: Auto kaufen)
    "drive.js",       // Auto-Test im Map-Editor
    "autos.js",       // Autos aus dem Auto-Ersteller, Kennwerte per Simulation (seit v0.26)
    "carmesh.js",     // Auto-Baukasten: Mesh, Loop Cut, Extrude, Radhaus-Boolean (seit v0.30)
    "carbau.js",      // Auto-Baukasten: Modellier-Oberfläche (seit v0.30)
    "motorsound.js",  // Motorsound-Synthesizer, läuft beim Fahren live (seit v0.31)
    "carsound.js",    // Auto-Ersteller: Reiter Sound (seit v0.31)
    "spielautos.js",  // Autos im Spiel: Preis, Lackfarben, Fahrwerte + Modell + Sound (seit v0.31.2)
    "autohaus.js",    // Auto kaufen im Spiel (seit v0.31.2)
    "careditor.js",   // Auto-Ersteller (seit v0.26)
    "save.js",        // Spielstand: Geld, Zwischenkonto, Lernstatistik
    "items.js",       // Gegenstände, Inventar-Daten
    "kleidung.js",    // Kleidung: Formen, Varianten, Figur-Aufbau, Schaufensterpuppen (seit v0.21)
    "outfit.js",      // Outfit ändern am Kleiderschrank (seit v0.21)
    "inventory.js",   // Schnellauswahl 1–9, Rucksack (I), Ziehen und Ablegen
    "musik.js",       // Ghettoblaster
    "schritt.js",     // Schrittgeräusche (seit v0.20.1)
    "sound.js",       // Kassen-Klingel, Münz-Tick
    "faecher/werkzeug.js", "faecher/farben.js", "faecher/wortliste.js", "faecher/wortliste_es.js", "faecher/vokabeln.js", "faecher/elemente.js", "faecher/spiele.js", "faecher/kopfrechnen.js", "faecher/fehler.js", "faecher/zeiten.js", "faecher/familia.js", "faecher/indefinido.js", "faecher/tierklassen.js", "faecher/phaenomene.js", "faecher/zeitstrahl.js", "faecher/rechner.js", "faecher/aufgaben.js", "faecher/mathe7.js", "faecher/termwaage.js", "faecher/winkel.js", "faecher/symmetrie.js", "faecher/formeln.js", "faecher/boni.js", "faecher/laender.js", "faecher/laenderraten.js", "faecher/karte_deutschland.js", "faecher/karte_europa.js", "faecher/karte_afrika.js", "faecher/karte_asien.js", "faecher/karte_nordamerika.js", "faecher/karte_suedamerika.js", "faecher/karte_ozeanien.js", "faecher/karte_welt.js", "faecher/mathe.js", "faecher/deutsch.js", "faecher/englisch.js", "faecher/fremdsprache.js", "faecher/biologie.js",
    "faecher/chemie.js", "faecher/physik.js", "faecher/geschichte.js", "faecher/erdkunde.js", "faecher/politik.js", "faecher/wirtschaft.js",
    "faecher/religion.js", "faecher/kunst.js", "faecher/musik.js", "faecher/informatik.js", "faecher/sport.js",
    "faecher/index.js", // alle Fächer, Aufgabenformat, Belohnung
    "stats.js",       // Statistiken im Laptop
    "learn.js",       // Lernmodus am Laptop
    "player.js",      // Spielfigur: Modell, Laufen, Kollision
    "shop.js",        // Supermarkt-Regale: Einkaufen (seit v0.17)
    "play.js",        // Spielen: Hub, Kamera, Türen, Schreibtisch
    "editor.js",      // Map-Editor (Gelände, Straße, Vegetation, Häuser, Umgebung, Datei)
    "houseeditor.js", // Haus-Editor (mit Bulldozer)
    "charedit.js",    // Charakter-Editor (erster Start)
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
    MODULES.forEach(function (f) { imp["le/" + f] = "./leaarn/src/" + f + q; });
    CS.add(imp);
  })();
  function fail(el, e) {
    el.innerHTML = '<div style="position:fixed;inset:0;z-index:30;background:#111214;color:#bbb;display:flex;align-items:center;justify-content:center;font:600 15px system-ui;padding:24px;text-align:center">' +
      "Leaarn konnte nicht geladen werden. / Leaarn could not be loaded.<br>" + String((e && e.message) || e) + "</div>";
  }
  window.Leaarn = {
    mount: function (el, lang) {
      host = el; var my = ++token;
      el.innerHTML = '<div style="position:fixed;inset:0;z-index:30;background:#111214"></div>';
      CS.ensure();
      import("le/main.js").then(function (m) { mod = m; if (host === el && my === token) m.mount(el, lang, stamp); }).catch(function (e) { if (host === el) fail(el, e); });
    },
    unmount: function () { token++; if (mod) mod.unmount(); host = null; }
  };
})();
