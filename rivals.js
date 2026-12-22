/* The Rivals – Lader.
   PvP-Ego-Shooter mit Fokus auf Bewegung (Wallrun, Slide, Klettern aus PolyRunner), Online mit Einladungscode, Map-Editor mit gebackenem Licht.
   Die Startseite lädt nur diese Datei. Das Spiel liegt im Ordner rivals/ als ES-Module; Three.js kommt aus lib/three/.
   Import-Map gemeinsam mit den anderen 3D-Spielen (window.CSImport), jedes Modul ("riv/…") bekommt den Cache-Stempel der Startseite.
   Aufbau: rivals/LIESMICH.md */
(function () {
  var MODULES = [
    "core.js",     // Namensraum, Texte (L2), Speicher, Mathe
    "textures.js", // Beton, gemalte Böden (Gras, Erde, Asphalt), Pfützen mit Spiegelung, Lightmaps
    "terrain.js",  // Gelände (aus PolyRunner): Höhenraster, Pinsel, Bodenfarben
    "volumes.js",  // Atmosphären-Volumen (Dunst, Lichtkegel, God Rays)
    "engine.js",   // Renderer, Himmel, Sonne, Nebel, Bildkette
    "world.js",    // Map: Formen, Kollision, Spawns, Lichter, Volumen, Sonden, gebackenes Licht
    "runner.js",   // Test-Dummy (aus PolyRunner): Skelett + Animation
    "move.js",     // Bewegung (aus PolyRunner, für den Shooter umgebaut)
    "gunrig.js",   // physische Waffe: Trägheit, Kollision, Mündung und Lauf (seit v0.2)
    "shotsynth.js",   // Schuss-Synthesizer (seit v0.21)
    "veg.js",   // Gras-Pinsel (seit v0.22)
    "gfx.js",   // Grafik-Tweaker (seit v0.22)
    "weapons.js",  // Waffen: Stats, Modelle, Sounds
    "avatar.js",   // sichtbare Spielfigur mit Waffe und Trefferzonen
    "match.js",    // Regeln: Free for All
    "net.js",      // Online: Einladungscode, WebRTC
    "replay.js",   // Aufnahme und Replay-Editor
    "maps.js",     // eingebaute Maps
    "stilstd.js", "stylepost.js", "style.js", "styleui.js",   // Style-System und Style-Editor (aus Euro Flight Simulator)
    "play.js",     // Spiel: Ego-Ansicht, Schießen, HUD, Training, Online
    "bake.js",     // Licht backen (Raytracing in Workern)
    "gizmo.js",    // Verschieben/Drehen/Skalieren im Editor
    "editor.js",   // Map-Editor
    "weaponed.js", // Waffen-Editor
    "menu.js",     // Hauptmenü
    "main.js"      // Hülle
  ];
  var stamp = "";
  try { var m = /[?&]v=([^&]+)/.exec(document.currentScript.src); if (m) stamp = m[1]; } catch (e) {}
  var q = stamp ? "?v=" + stamp : "", host = null, mod = null, token = 0;
  var CS = window.CSImport || (window.CSImport = { map: {}, done: false,
    add: function (o) { for (var k in o) if (!(k in this.map)) this.map[k] = o[k]; },
    ensure: function () { if (this.done) return; this.done = true; var s = document.createElement("script"); s.type = "importmap"; s.textContent = JSON.stringify({ imports: this.map }); document.head.appendChild(s); } });
  (function () {
    var imp = { "three": "./lib/three/three.module.min.js" + q, "three/addons/": "./lib/three/addons/" };
    MODULES.forEach(function (f) { imp["riv/" + f] = "./rivals/src/" + f + q; });
    CS.add(imp);
  })();
  function fail(el, e) {
    el.innerHTML = '<div style="position:fixed;inset:0;z-index:30;background:#000;color:#bbb;display:flex;align-items:center;justify-content:center;font:600 15px system-ui;padding:24px;text-align:center">' +
      "The Rivals konnte nicht geladen werden. / The Rivals could not be loaded.<br>" + String((e && e.message) || e) + "</div>";
  }
  window.Rivals = {
    stamp: stamp,
    mount: function (el, lang) {
      host = el; var my = ++token;
      el.innerHTML = '<div style="position:fixed;inset:0;z-index:30;background:#000"></div>';
      CS.ensure();
      import("riv/main.js").then(function (m) { mod = m; if (host === el && my === token) m.mount(el, lang, stamp); }).catch(function (e) { if (host === el) fail(el, e); });
    },
    unmount: function () { token++; if (mod) mod.unmount(); host = null; }
  };
})();
