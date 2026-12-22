// ===== editor.js · Map-Editor von The Rivals =====
// Grundlage: PolyRunner-Editor (Formen markieren und herausziehen, Gelände- und Bodenpinsel, Kamera, Rückgängig).
// Neu: Auswahl mit Gizmo (verschieben, drehen, skalieren: Formen, Lichter, Volumen, Sonden, Spawns), Spawns, Lichter (Glühbirne, Fläche, Scheinwerfer),
// Atmosphären-Volumen, Reflexions-Sonden, Pfützen als Bodenschicht, Licht backen (bake.js), Style-Editor, Testen.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, RIV, clamp, r3, uid, download, DEG } from "riv/core.js";
import { concrete, LAYERS as TLAYERS } from "riv/textures.js";
import { Prism, ccw, area, DEFAULT_COLOR, MAP_FORMAT, HCOL } from "riv/world.js";
import { Gizmo } from "riv/gizmo.js";
import { bakeMap, BAKE_Q, lightSig } from "riv/bake.js";
import { testArena } from "riv/maps.js";
import { VEG } from "riv/veg.js";
const VEGC = { grass: "#6CA746", grassshort: "#7DB552", grasslong: "#6FA548", grassdry: "#9AAE5A", grassdark: "#3F7F38" };

addTexts({
  tSelect: L2("Auswählen & Gizmo", "Select & gizmo"), tBuild: L2("Formen bauen", "Build shapes"), tPaint: L2("Farbe", "Colour"), tErase: L2("Löschen", "Delete"), tTerrain: L2("Gelände", "Terrain"), tTex: L2("Boden malen", "Paint ground"), tVeg: L2("Gras", "Grass"),
  sSelect: L2("Auswahl", "Select"), sBuild: L2("Bauen", "Build"), sPaint: L2("Farbe", "Colour"), sErase: L2("Löschen", "Delete"), sTerrain: L2("Gelände", "Terrain"), sTex: L2("Boden", "Ground"), sVeg: L2("Gras", "Grass"),
  sSpawn: L2("Spawn", "Spawn"), sLight: L2("Licht", "Light"), sVol: L2("Atmosphäre", "Atmosphere"), sUndo: L2("Zurück", "Undo"), sRedo: L2("Vor", "Redo"),
  eSkyS: L2("Himmel", "Sky"), eBakeS: L2("Licht backen", "Bake light"), eFileS: L2("Datei", "File"), eStyleS: L2("Style", "Style"), eGfx: L2("Grafik", "Graphics"),
  hVeg: L2("Linke Maus halten: Gras pinseln · Shift: wegnehmen · [ ] Radius · wächst nur auf dem Gelände, nicht in Formen", "Hold left mouse: paint grass · Shift: remove · [ ] radius · only grows on terrain, not inside shapes"),
  vTypes: L2("Grasarten (zufällig gemischt)", "Grass kinds (mixed at random)"), vDens: L2("Dichte", "Density"), vSmin: L2("Größe min", "Size min"), vSmax: L2("Größe max", "Size max"), vGap: L2("Abstand", "Spacing"),
  vSlMin: L2("Hang ab", "Slope from"), vSlMax: L2("Hang bis", "Slope up to"), vPaint: L2("Pinseln", "Paint"), vErase: L2("Wegnehmen", "Remove"), vCount: L2("{n} Grasbüschel auf der Map", "{n} grass tufts on the map"),
  vNoTerr: L2("Gras braucht Gelände: erst mit dem Gelände-Pinsel arbeiten oder Boden malen.", "Grass needs terrain: use the terrain brush or paint the ground first."),
  vpHaze: L2("Dunst", "Haze"), vpFog: L2("Nebel", "Fog"), vpDust: L2("Staub im Licht", "Dust in light"), vpSmoke: L2("Rauch", "Smoke"),
  vExplain: L2("Ein Volumen ist ein Kasten voller Luft-Partikel (Nebel, Staub, Rauch). Den Nebel siehst du sofort. Nach „Licht backen“ werfen Wände und Formen Schatten hinein: So entstehen Lichtkegel von Lampen und God Rays der Sonne.",
    "A volume is a box full of particles in the air (fog, dust, smoke). You see the fog right away. After “Bake light” walls and shapes cast shadows into it: that creates light cones from lamps and god rays from the sun."),
  vBaked: L2("Lichtkegel: gebacken ✓", "Light cones: baked ✓"), vUnbaked: L2("Lichtkegel: noch nicht gebacken (Vorschau ohne Schatten)", "Light cones: not baked yet (preview without shadows)"),
  kHowS: L2("Wie funktioniert das?", "How does it work?"), kBleed: L2("Farbreflexion (Abprall-Stärke)", "Colour bleeding (bounce strength)"),
  kHow: L2("So funktioniert's: Von jedem Punkt einer Fläche werden viele Strahlen in alle Richtungen geschossen. Trifft ein Strahl eine farbige Wand, bringt er deren Licht in ihrer Farbe mit (Farbreflexion). Trifft er nichts, kommt Himmelslicht. So entstehen weiche Schatten, Ecken-Abdunklung und farbiges Streulicht. Am stärksten sieht man es im Schatten neben farbigen, sonnigen Flächen. Gleichzeitig werden Lampen-Schatten, Lichtkegel in Volumen und die Spiegelungen in Pfützen berechnet.",
    "How it works: from every point of a surface many rays are shot in all directions. When a ray hits a coloured wall it brings back that wall's light in its colour (colour bleeding). If it hits nothing, sky light comes in. That gives soft shadows, darkened corners and coloured bounce light, most visible in shade next to coloured, sunlit surfaces. Lamp shadows, light cones in volumes and puddle reflections are computed at the same time."),
  kLive: L2("Bis zum Backen zeigt der Editor die Lampen live mit Schatten (Vorschau). Nach dem Backen kommt das Licht aus der Lightmap – genau wie im Spiel.", "Until you bake, the editor shows lamps live with shadows (preview). After baking the light comes from the lightmap – exactly as in game."),
  tSpawn: L2("Spawn", "Spawn"), tLight: L2("Licht", "Light"), tVol: L2("Volumen (Atmosphäre)", "Volume (atmosphere)"), tProbe: L2("Reflexions-Sonde", "Reflection probe"),
  sRect: L2("Viereck", "Rectangle"), sTri: L2("Dreieck", "Triangle"), sCircle: L2("Kreis", "Circle"), sHex: L2("Hexagon", "Hexagon"),
  eSky: L2("Himmel", "Sky"), eBake: L2("Licht backen", "Bake light"), eFile: L2("Datei", "File"), eStyle: L2("Style", "Style"), eTest: L2("Testen", "Test"), eMenu: L2("Menü", "Menu"),
  eTime: L2("Tageszeit", "Time of day"), eAz: L2("Sonnenrichtung", "Sun direction"), eSunI: L2("Sonnenlicht", "Sunlight"), eAmbI: L2("Himmelslicht", "Sky light"),
  eName: L2("Name der Map", "Map name"), eNew: L2("Neue Map", "New map"), eOpen: L2("Öffnen …", "Open …"), eExport: L2("Exportieren", "Export"), eArena: L2("Testarena laden", "Load test arena"),
  eNewQ: L2("Neue, leere Map anfangen? Die aktuelle Map wird verworfen (vorher exportieren!).", "Start a new, empty map? The current map will be discarded (export it first!)."),
  eArenaQ: L2("Testarena laden? Die aktuelle Map wird ersetzt (Strg+Z macht es rückgängig).", "Load the test arena? The current map is replaced (Ctrl+Z undoes it)."),
  eBadFile: L2("Das ist keine Rivals-Map.", "This is not a Rivals map."), eLoaded: L2("Map geladen", "Map loaded"), eExported: L2("Map exportiert", "Map exported"),
  eCount: L2("{s} Formen · {p} Spawns · {l} Lichter · {v} Volumen · {r} Sonden", "{s} shapes · {p} spawns · {l} lights · {v} volumes · {r} probes"),
  eRot: L2("Drehung {a}° (Q/E)", "Rotation {a}° (Q/E)"), eUndo: L2("Rückgängig", "Undo"), eRedo: L2("Wiederholen", "Redo"), eCustom: L2("Eigene Farbe", "Custom colour"),
  eNoSpawn: L2("Tipp: Setz Spawns (N), sonst startet alle in der Mitte.", "Tip: place spawns (N), otherwise everyone starts in the middle."),
  hBuild: L2("Ziehen: Form markieren · loslassen, Maus bewegen: hochziehen · Klick: fertig · Zahl tippen: genaue Höhe · Strg: 0,25-m-Schritte · Alt: ohne Einrasten · Shift: Quadrat / rechtwinklig", "Drag: mark a shape · release, move the mouse: pull it out · click: done · type a number: exact height · Ctrl: 0.25 m steps · Alt: no snapping · Shift: square / right angle"),
  hSelect: L2("Klick: auswählen · Gizmo ziehen · 1 Verschieben, 2 Drehen, 3 Skalieren · Strg+D duplizieren · Entf löschen · Esc abwählen", "Click: select · drag the gizmo · 1 move, 2 rotate, 3 scale · Ctrl+D duplicate · Del delete · Esc deselect"),
  hPaint: L2("Klick: Form füllen · Alt+Klick: Farbe aufnehmen", "Click: fill a shape · Alt+click: pick its colour"), hErase: L2("Klick: Form, Licht, Volumen, Sonde oder Spawn löschen", "Click: delete a shape, light, volume, probe or spawn"),
  hTer: L2("Linke Maus halten: formen · Shift: umgekehrt · [ ] Radius · Ebnen nimmt die Höhe beim Ansetzen", "Hold left mouse: sculpt · Shift: invert · [ ] radius · Flatten uses the height where you start"),
  hTex: L2("Linke Maus halten: malen (Boden und Formen) · Shift: wegmalen · [ ] Radius · Pfützen nur auf flachen Flächen", "Hold left mouse: paint (ground and shapes) · Shift: remove · [ ] radius · puddles only on flat surfaces"),
  hSpawn: L2("Klicken: Spawn setzen · ziehen: Blickrichtung", "Click: place a spawn · drag: facing direction"), hLight: L2("Klick auf eine Fläche: Licht setzen (danach mit dem Gizmo ausrichten)", "Click a surface: place a light (then aim it with the gizmo)"),
  hVol: L2("Klick: Volumen setzen (6 × 4 × 6 m), dann mit dem Gizmo skalieren. Lichtkegel und God Rays nach dem Backen.", "Click: place a volume (6 × 4 × 6 m), then scale it with the gizmo. Light cones and god rays after baking."),
  hProbe: L2("Klick: Sonde setzen. Die Box sollte den Raum umfassen, den sie spiegelt (Pfützen nutzen die nächste Sonde).", "Click: place a probe. The box should cover the space it reflects (puddles use the nearest probe)."),
  hCam: L2("Rechte Maus: drehen · Mitte / Shift+Rechts: schieben · Rad: zoomen · WASD: fahren", "Right mouse: orbit · middle / Shift+right: pan · wheel: zoom · WASD: move"),
  bRaise: L2("Anheben", "Raise"), bLower: L2("Absenken", "Lower"), bSmooth: L2("Glätten", "Smooth"), bFlatten: L2("Ebnen", "Flatten"), bNoise: L2("Rauschen", "Noise"), bErode: L2("Erosion", "Erosion"),
  bRadius: L2("Radius", "Radius"), bStrength: L2("Stärke", "Strength"), bHard: L2("Härte der Kante", "Edge hardness"), bSlMin: L2("Hang ab", "Slope from"), bSlMax: L2("Hang bis", "Slope up to"),
  lGrass: L2("Gras", "Grass"), lDirt: L2("Erde", "Dirt"), lAsphalt: L2("Asphalt", "Asphalt"), lPuddle: L2("Pfütze", "Puddle"), lClear: L2("Wegmalen", "Remove"),
  bTgt: L2("Malen auf", "Paint on"), bTgtAll: L2("Alles", "Everything"), bTgtGround: L2("Nur Boden", "Ground only"), bTgtStruct: L2("Nur Formen", "Shapes only"),
  hErode: L2("Regen-Erosion: wirkt nur an Hängen ab etwa 18°.", "Rain erosion: only works on slopes from about 18°."), hPuddle: L2("Pfützen spiegeln die nächste Reflexions-Sonde (gebacken, kostet im Spiel fast nichts). Ohne Sonde spiegeln sie den Himmel.", "Puddles reflect the nearest reflection probe (baked, nearly free in game). Without a probe they reflect the sky."),
  liBulb: L2("Glühbirne", "Bulb"), liArea: L2("Fläche", "Area"), liSpot: L2("Scheinwerfer", "Spotlight"),
  pPos: L2("Position", "Position"), pRot: L2("Drehung", "Rotation"), pSize: L2("Größe", "Size"), pMove: L2("Verschieben (1)", "Move (1)"), pRotate: L2("Drehen (2)", "Rotate (2)"), pScale: L2("Skalieren (3)", "Scale (3)"),
  pSnap: L2("Einrasten (0,25 m · 15° · 10 %)", "Snap (0.25 m · 15° · 10 %)"), pLocal: L2("Lokale Achsen", "Local axes"), pDel: L2("Löschen", "Delete"), pDup: L2("Duplizieren", "Duplicate"), pNone: L2("Nichts ausgewählt. Klick auf eine Form, ein Licht, ein Volumen, eine Sonde oder einen Spawn.", "Nothing selected. Click a shape, light, volume, probe or spawn."),
  pCol: L2("Farbe", "Colour"), pInt: L2("Stärke", "Intensity"), pRange: L2("Reichweite", "Range"), pBulb: L2("Größe der Birne (weiche Schatten)", "Bulb size (soft shadows)"), pAngle: L2("Kegel-Winkel", "Cone angle"), pPen: L2("Weicher Rand", "Soft edge"),
  pW: L2("Breite", "Width"), pH: L2("Höhe", "Height"), pDyn: L2("Auch im Spiel als Echtzeit-Licht (trifft Spieler, kostet Leistung)", "Also a real-time light in game (lights players, costs performance)"), pShadow: L2("Echtzeit-Schatten", "Real-time shadows"),
  pDens: L2("Dichte", "Density"), pSun: L2("Sonnenstrahlen (God Rays)", "Sun rays (god rays)"), pAmb: L2("Umgebungslicht im Dunst", "Ambient light in the haze"), pLamp: L2("Lampenlicht im Dunst (Lichtkegel)", "Lamp light in the haze (light cones)"),
  pEdge: L2("Weicher Rand der Box", "Soft box edge"), pNoise: L2("Unruhe (Schwaden)", "Unevenness (wisps)"), pYaw: L2("Blickrichtung", "Facing"), pStruct: L2("Form", "Shape"), pSpawn: L2("Spawn", "Spawn"),
  pVol: L2("Volumen", "Volume"), pProbe: L2("Reflexions-Sonde", "Reflection probe"), pLight: L2("Licht", "Light"), pType: L2("Art", "Type"),
  kTitle: L2("Licht backen", "Bake light"), kInfo: L2("Rechnet Licht mit Raytracing in Lightmaps: Schatten und weiche Verdeckung, Licht der Lampen, Lichtabprall mit Farbe (Farbbluten), Sonnen- und Himmelslicht. Dazu Reflexions-Sonden für Pfützen und Lichtkegel in Volumen. Die Sonne bleibt zusätzlich in Echtzeit (Spieler werfen Schatten).",
    "Ray-traces light into lightmaps: shadows and soft occlusion, lamp light, bounced light with colour (colour bleeding), sun and sky light. Plus reflection probes for puddles and light cones in volumes. The sun stays real-time on top (players cast shadows)."),
  kQ: L2("Qualität", "Quality"), kGo: L2("Licht backen", "Bake light"), kStop: L2("Abbrechen", "Cancel"), kClear: L2("Gebackenes Licht entfernen", "Remove baked light"), kNone: L2("Noch nicht gebacken.", "Not baked yet."),
  kOk: L2("Gebacken: {t}, {kb} kB", "Baked: {t}, {kb} kB"), kStale: L2("Map geändert seit dem Backen – neu backen.", "Map changed since baking – bake again."), kDone: L2("Licht gebacken ({s} s)", "Light baked ({s} s)"), kBounce: L2("Lichtabprall", "Light bounces"),
  kProg: L2("Backe … {p} %", "Baking … {p} %")
});
const ICO = {
  select: '<path d="M5 3l10 6-4.5 1.2L13 16l-2 1-2.5-5.6L5 14z"/>',
  build: '<path d="M3 17h14M5.5 17V10h9v7M10 2.5v5M7.6 4.8 10 2.5l2.4 2.3"/>',
  paint: '<path d="M10 2.8c3.2 4.2 5 6.8 5 9.3a5 5 0 0 1-10 0c0-2.5 1.8-5.1 5-9.3z"/>',
  erase: '<path d="M5 5l10 10M15 5 5 15"/>',
  veg: '<path d="M4 17c1-4 1-7 0-10M8 17c0-4 1-8 3-11M12 17c0-3 1-6 4-8M16 17c0-2 .5-4 2-5"/><path d="M2 17h16"/>', terrain: '<path d="M2 16.5 7.5 8l3 4 2.5-3.5 5 8z"/>', tex: '<path d="M12.5 3.5l4 4-6.5 6.5-4-4z"/><path d="M6 10.5c-2.5.5-3 2.5-3 6 3.5 0 5.5-.5 6-3"/>',
  spawn: '<circle cx="10" cy="6" r="3"/><path d="M5 18c0-4 2.2-7 5-7s5 3 5 7"/>', light: '<path d="M10 2.5a5 5 0 0 1 3 9V14H7v-2.5a5 5 0 0 1 3-9zM8 17h4"/>',
  vol: '<path d="M3 6.5 10 3l7 3.5v7L10 17l-7-3.5z"/><path d="M3 6.5 10 10l7-3.5M10 10v7"/>', probe: '<circle cx="10" cy="10" r="6.5"/><path d="M6 8.5a4.5 4.5 0 0 1 4-2.5"/>',
  rect: '<rect x="3.5" y="5" width="13" height="10"/>', tri: '<path d="M10 3.5 17 16H3z"/>', circle: '<circle cx="10" cy="10" r="6.6"/>', hex: '<path d="M6.3 3.8h7.4L17.4 10l-3.7 6.2H6.3L2.6 10z"/>',
  sky: '<circle cx="10" cy="10" r="3.6"/><path d="M10 2v2.2M10 15.8V18M2 10h2.2M15.8 10H18M4.3 4.3l1.6 1.6M14.1 14.1l1.6 1.6M4.3 15.7l1.6-1.6M14.1 5.9l1.6-1.6"/>',
  bake: '<path d="M4 15h12M5 15V9l5-5 5 5v6"/><path d="M8 15v-4h4v4"/>', file: '<path d="M5 2.5h7l3 3v12H5z"/><path d="M12 2.5v3h3"/>', play: '<path d="M6 4l10 6-10 6z"/>',
  undo: '<path d="M7 5 3.5 8.5 7 12"/><path d="M4 8.5h8a4.5 4.5 0 0 1 0 9H9"/>', redo: '<path d="M13 5l3.5 3.5L13 12"/><path d="M16 8.5H8a4.5 4.5 0 0 0 0 9h3"/>', style: '<circle cx="7" cy="8" r="1.4"/><circle cx="12" cy="6" r="1.4"/><path d="M10 2.5a7.5 7.5 0 1 0 0 15c1.5 0 1.5-1.5.8-2.5s0-2.5 1.5-2.5H15a2.5 2.5 0 0 0 2.5-2.5A7.5 7.5 0 0 0 10 2.5z"/>'
};
const svg = (k) => '<svg viewBox="0 0 20 20" aria-hidden="true">' + ICO[k] + "</svg>";
export const PALETTE = ["#9EA1A5", "#C9C7C1", "#E9E5DC", "#6E7176", "#3A3C40", "#E2621B", "#E8C547", "#B5835A", "#C97B84", "#8E6C8A", "#3F7CAC", "#5FC2CF", "#7A9E7E", "#2F5D50"];
const ACC = 0xE2621B;
const BRUSH = { terrain: { r: "tr" }, tex: { r: "pr" }, veg: { r: "vr" } };
// v0.22: Reflexions-Sonden setzt das Spiel selbst (keine Werkzeug mehr); neu: Gras-Pinsel
const TOOLS = [["select", "M"], ["build", "B"], ["paint", "F"], ["erase", "X"], null, ["terrain", "T"], ["tex", "G"], ["veg", "V"], null, ["spawn", "N"], ["light", "L"], ["vol", "O"]];
const SKEY = { select: "sSelect", build: "sBuild", paint: "sPaint", erase: "sErase", terrain: "sTerrain", tex: "sTex", veg: "sVeg", spawn: "sSpawn", light: "sLight", vol: "sVol" };
const TKEY = { veg: "tVeg", select: "tSelect", build: "tBuild", paint: "tPaint", erase: "tErase", terrain: "tTerrain", tex: "tTex", spawn: "tSpawn", light: "tLight", vol: "tVol", probe: "tProbe" };
const HINT = { veg: "hVeg", select: "hSelect", build: "hBuild", paint: "hPaint", erase: "hErase", terrain: "hTer", tex: "hTex", spawn: "hSpawn", light: "hLight", vol: "hVol", probe: "hProbe" };

export class Editor {
  constructor(app, o) {
    this.app = app; this.world = app.world; this.engine = app.engine; this.cv = app.engine.renderer.domElement;
    const ui = store.get(KEYS.ui, {}), es = ui.ed || {};
    this.tool = es.tool || "build"; this.shape = es.shape || "rect"; this.color = es.color || PALETTE[5]; this.rot = es.rot || 0; this.ltype = es.ltype || "bulb"; this.bq = es.bq || "mid";
    this.bs = Object.assign({ tmode: "raise", tr: 6, ts: 0.8, layer: 0, pr: 2.5, ps: 0.6, ph: 0.35, psmin: 0, psmax: 90, ptgt: "all", vr: 3, vdens: 5, vsmin: 0.8, vsmax: 1.3, vgap: 1, vslmin: 0, vslmax: 35, vtypes: "grass,grassshort", vmode: "paint", bleed: 1.6 }, es.bs || {});
    this.cam = app.editorCam || { tx: 0, ty: 2, tz: 0, yaw: 0.6, pitch: 0.55, dist: 48 };
    this.undo = []; this.redo = []; this.keys = {}; this.draw = null; this.drag = null; this.numBuf = ""; this.sel = null;
    // Arbeits-Map laden (ohne gebackene Daten im normalen Speicher, die liegen extra)
    const m = store.get(KEYS.map, null);
    if (m) { const b = store.get(KEYS.bake, null); if (b && b.map === m.id) m.bake = b.data; this.world.load(m); } else this.world.load(null);
    this.world.helpers.visible = true; this.world.setLightMode("editor");
    this.helpers = new THREE.Group(); this.engine.scene.add(this.helpers);
    this.lineAcc = new THREE.LineBasicMaterial({ color: ACC, depthTest: false, transparent: true });
    this.lineCut = new THREE.LineBasicMaterial({ color: 0x1A1B1E, transparent: true, opacity: 0.75 });
    this.fillAcc = new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    this.cursor = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 24), new THREE.MeshBasicMaterial({ color: ACC, depthTest: false, transparent: true, side: THREE.DoubleSide }));
    this.cursor.renderOrder = 20; this.helpers.add(this.cursor);
    this.hoverLines = new THREE.LineSegments(new THREE.BufferGeometry(), this.lineAcc); this.hoverLines.renderOrder = 19; this.helpers.add(this.hoverLines);
    this.selBox = new THREE.BoxHelper(undefined, ACC); this.selBox.visible = false; this.helpers.add(this.selBox);
    this.helpers.traverse((x) => { x.userData.noProbe = true; }); this.helpers.userData.noProbe = true;
    this.giz = new Gizmo(this.engine, this.world, () => { this.dirty = true; this.renderProps(true); this.refreshSel(); }, (before) => { this.undo.push(before); this.trimUndo(); this.redo = []; this.dirty = true; this.save(); this.renderProps(); });
    this.giz.setSnap(!!es.snap); this.giz.setSpace(es.local ? "local" : "world");
    this.buildUI(); this.bind();
    this.world.onChange = () => { this.dirty = true; this.refreshInfo(); };
    this.setTool(this.tool);
    this.refreshInfo(); this.refreshBake();
  }
  // ---------- Oberfläche ----------
  buildUI() {
    const T = (k) => t(k), env = this.world.map.sky;
    const tool = (k, key) => '<button class="rv-tl" data-tool="' + k + '" title="' + esc(T(TKEY[k])) + (key ? " (" + key + ")" : "") + '">' + svg(k) + "<span>" + T(SKEY[k]) + "</span>" + (key ? "<kbd>" + key + "</kbd>" : "") + "</button>";
    const rb = (attr, ic, lab, extra) => '<button class="rv-tb" ' + attr + (extra || "") + ">" + svg(ic) + "<span>" + T(lab) + "</span></button>";
    const shp = (k, lab, key) => '<button class="rv-ib" data-shape="' + k + '" title="' + T(lab) + " (" + key + ')">' + svg(k) + "</button>";
    const rng = (id, lab, a, b, st, v, u) => '<label>' + T(lab) + ' <em id="' + id + 'v">' + v + (u || "") + '</em></label><input type="range" id="' + id + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + v + '">';
    this.root = el("div", "rv-ed",
      '<div class="rv-brand">THE <b>RIVALS</b> · MAP<span id="rv-mname"></span></div>' +
      '<div class="rv-tools">' + TOOLS.map((x) => x ? tool(x[0], x[1]) : '<i class="rv-sep"></i>').join("") +
        '<i class="rv-sep"></i><div class="rv-ur"><button class="rv-tl rv-tlh" data-a="undo" title="' + T("eUndo") + ' (Strg+Z)">' + svg("undo") + "<span>" + T("sUndo") + '</span></button><button class="rv-tl rv-tlh" data-a="redo" title="' + T("eRedo") + ' (Strg+Y)">' + svg("redo") + "<span>" + T("sRedo") + "</span></button></div></div>" +
      '<div class="rv-right">' + rb('data-pop="sky"', "sky", "eSkyS") + rb('data-pop="bake" id="rv-bakebtn"', "bake", "eBakeS") + rb('data-pop="file"', "file", "eFileS") + rb('data-a="style"', "style", "eStyleS") + rb('data-a="gfx"', "style", "eGfx") +
        '<button class="rv-tb rv-pri" data-a="test" title="Enter">' + svg("play") + "<span>" + T("eTest") + '</span></button><button class="rv-tb" data-a="menu"><span>' + T("eMenu") + "</span></button></div>" +
      '<div class="rv-pop" id="rv-pop-sky" hidden>' + rng("rv-time", "eTime", 0, 24, 0.05, env.time, " h") + rng("rv-az", "eAz", -180, 180, 1, env.az || 0, "°") + rng("rv-suni", "eSunI", 0, 2, 0.05, env.sunI == null ? 1 : env.sunI, "×") + rng("rv-ambi", "eAmbI", 0, 2, 0.05, env.ambI == null ? 1 : env.ambI, "×") + "</div>" +
      '<div class="rv-pop" id="rv-pop-file" hidden><label>' + T("eName") + '</label><input type="text" id="rv-name" maxlength="40">' +
        '<div class="rv-col"><button data-a="new">' + T("eNew") + '</button><button data-a="open">' + T("eOpen") + '</button><button data-a="export" class="rv-pri">' + T("eExport") + '</button><button data-a="arena">' + T("eArena") + "</button></div>" +
        '<p id="rv-count"></p><input type="file" id="rv-file" accept=".json,.txt,application/json" hidden></div>' +
      '<div class="rv-pop rv-popw" id="rv-pop-bake" hidden><b>' + T("kTitle") + '</b><p>' + T("kInfo") + '</p><label>' + T("kQ") + '</label><div class="rv-seg" id="rv-bq">' + Object.keys(BAKE_Q).map((k) => '<button data-bq="' + k + '">' + (RIV.lang === "en" ? BAKE_Q[k].en : BAKE_Q[k].de) + "</button>").join("") + '</div>' +
        '<p class="rv-dim" id="rv-bqi"></p><label>' + T("kBleed") + ' <em id="rv-bleedv">' + this.bs.bleed.toFixed(1) + '×</em></label><input type="range" id="rv-bleed" min="0" max="4" step="0.1" value="' + this.bs.bleed + '">' +
        '<details class="rv-how"><summary>' + T("kHowS") + '</summary><p>' + T("kHow") + "</p><p>" + T("kLive") + '</p></details><div class="rv-col"><button class="rv-pri" data-a="bake" id="rv-bgo">' + T("kGo") + '</button><div class="rv-prog" id="rv-bprog" hidden><i></i><span></span></div><button data-a="unbake">' + T("kClear") + '</button></div><p id="rv-bstat"></p></div>' +
      '<div class="rv-ctx" id="rv-ctx-build">' + shp("rect", "sRect", 1) + shp("tri", "sTri", 2) + shp("circle", "sCircle", 3) + shp("hex", "sHex", 4) + '<span class="rv-rot" id="rv-rot"></span></div>' +
      '<div class="rv-ctx" id="rv-ctx-paint">' + PALETTE.map((c) => '<button class="rv-sw" data-col="' + c + '" style="background:' + c + '"></button>').join("") + '<label class="rv-sw rv-cust" title="' + T("eCustom") + '"><input type="color" id="rv-cust"></label></div>' +
      '<div class="rv-ctx" id="rv-ctx-light">' + ["bulb", "area", "spot"].map((k) => '<button data-lt="' + k + '">' + T({ bulb: "liBulb", area: "liArea", spot: "liSpot" }[k]) + "</button>").join("") + "</div>" +
      '<div class="rv-brush" id="rv-brush" hidden></div><div class="rv-props" id="rv-props" hidden></div>' +
      '<div class="rv-hint" id="rv-hint"></div><div class="rv-dimlab" id="rv-dim" hidden></div>');
    this.app.ui.appendChild(this.root);
    const $ = (s) => this.root.querySelector(s); this.$ = $;
    this.root.addEventListener("click", (e) => this.click(e));
    const sky = () => { const S = this.world.map.sky; S.time = +$("#rv-time").value; S.az = +$("#rv-az").value; S.sunI = +$("#rv-suni").value; S.ambI = +$("#rv-ambi").value; this.engine.setEnv({ time: S.time, az: S.az, sunI: S.sunI, ambI: S.ambI });
      $("#rv-timev").textContent = fmtClock(S.time); $("#rv-azv").textContent = S.az + "°"; $("#rv-suniv").textContent = S.sunI.toFixed(2) + "×"; $("#rv-ambiv").textContent = S.ambI.toFixed(2) + "×"; this.dirty = true; this.refreshBake(); };
    ["#rv-time", "#rv-az", "#rv-suni", "#rv-ambi"].forEach((k) => $(k).addEventListener("input", sky)); sky();
    $("#rv-bleed").addEventListener("input", (e) => { this.bs.bleed = +e.target.value; $("#rv-bleedv").textContent = this.bs.bleed.toFixed(1) + "×"; this.saveUI(); });
    $("#rv-name").addEventListener("input", (e) => { this.world.map.name = e.target.value || "Map"; this.dirty = true; this.refreshInfo(); });
    $("#rv-file").addEventListener("change", (e) => this.importFile(e.target.files && e.target.files[0]));
    $("#rv-cust").addEventListener("input", (e) => { this.color = e.target.value; this.refreshPalette(); this.saveUI(); });
    $("#rv-brush").addEventListener("input", (e) => this.brushInput(e));
    $("#rv-brush").addEventListener("change", (e) => this.brushInput(e, true));
    $("#rv-props").addEventListener("input", (e) => this.propInput(e));
    $("#rv-props").addEventListener("change", (e) => this.propInput(e, true));
    this.root.addEventListener("keydown", (e) => e.stopPropagation(), true);
    this.markBq();
  }
  saveUI() { const u = store.get(KEYS.ui, {}); u.ed = { tool: this.tool, shape: this.shape, color: this.color, rot: this.rot, bs: this.bs, ltype: this.ltype, bq: this.bq, snap: this.giz.snap, local: this.giz.tc.space === "local" }; store.set(KEYS.ui, u); }
  click(e) {
    const b = e.target.closest("button,[data-col]"); if (!b) return;
    if (b.hasAttribute("data-vt")) { const k = b.getAttribute("data-vt"), L = this.bs.vtypes.split(",").filter(Boolean), i = L.indexOf(k); if (i >= 0) { if (L.length > 1) L.splice(i, 1); } else L.push(k); this.bs.vtypes = L.join(","); this.saveUI(); this.renderBrush(); return; }
    if (b.hasAttribute("data-bseg")) { const k = b.getAttribute("data-bseg"), v = b.getAttribute("data-v"); this.bs[k] = /^-?[0-9.]+$/.test(v) ? +v : v; this.saveUI(); this.renderBrush(); return; }
    if (b.hasAttribute("data-tool")) return this.setTool(b.getAttribute("data-tool"));
    if (b.hasAttribute("data-shape")) { this.shape = b.getAttribute("data-shape"); this.setTool("build"); return; }
    if (b.hasAttribute("data-col")) { this.color = b.getAttribute("data-col"); this.refreshPalette(); this.saveUI(); return; }
    if (b.hasAttribute("data-lt")) { this.ltype = b.getAttribute("data-lt"); this.refreshLt(); this.saveUI(); return; }
    if (b.hasAttribute("data-bq")) { this.bq = b.getAttribute("data-bq"); this.markBq(); this.saveUI(); return; }
    if (b.hasAttribute("data-gm")) { this.giz.setMode(b.getAttribute("data-gm")); if (this.sel) this.giz.attach(this.sel); this.renderProps(); return; }
    if (b.hasAttribute("data-pa")) { this.propAction(b.getAttribute("data-pa")); return; }
    if (b.hasAttribute("data-pop")) { const id = b.getAttribute("data-pop"); ["sky", "file", "bake"].forEach((k) => { const p = this.$("#rv-pop-" + k); p.hidden = k !== id ? true : !p.hidden; }); this.refreshInfo(); this.refreshBake(); return; }
    const a = b.getAttribute("data-a");
    if (a === "test") this.test();
    else if (a === "menu") { this.save(); this.app.editorCam = this.cam; this.app.go("menu", { tab: "dev" }); }
    else if (a === "style") this.app.openStyle(!this.app.styleOpen());
    else if (a === "gfx") this.app.openGfx(!this.app.gfxOpen());
    else if (a === "undo") this.doUndo(); else if (a === "redo") this.doRedo();
    else if (a === "new") { if (confirm(t("eNewQ"))) { this.select(null); this.commit(() => { this.world.load(null); }); this.world.map.name = "Neue Map"; this.afterLoad(); } }
    else if (a === "arena") { if (confirm(t("eArenaQ"))) { this.select(null); this.commit(() => { this.world.load(testArena()); }); this.afterLoad(); } }
    else if (a === "open") this.$("#rv-file").click();
    else if (a === "export") this.exportMap();
    else if (a === "bake") this.bake();
    else if (a === "unbake") { if (this.baking) return; delete this.world.map.bake; this.world.applyBake(); store.remove(KEYS.bake); this.save(); this.refreshBake(); }
  }
  afterLoad() { this.world.helpers.visible = true; this.world.setLightMode("editor"); this.save(); this.saveBake(); this.refreshInfo(); this.refreshBake(); const S = this.world.map.sky; this.$("#rv-time").value = S.time; this.$("#rv-az").value = S.az || 0; this.$("#rv-suni").value = S.sunI == null ? 1 : S.sunI; this.$("#rv-ambi").value = S.ambI == null ? 1 : S.ambI; this.$("#rv-time").dispatchEvent(new Event("input")); }
  setTool(k) {
    this.cancel(); this.tool = k; if (k !== "select") this.select(null);
    this.root.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-tool") === k)));
    this.root.querySelectorAll("[data-shape]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-shape") === this.shape)));
    this.$("#rv-ctx-build").hidden = k !== "build"; this.$("#rv-ctx-paint").hidden = k !== "paint" && k !== "build"; this.$("#rv-ctx-light").hidden = k !== "light";
    if (k === "build") this.$("#rv-ctx-paint").hidden = true;
    this.$("#rv-brush").hidden = !BRUSH[k]; if (BRUSH[k]) this.renderBrush(); if (this.ring) this.ring.visible = false;
    this.$("#rv-props").hidden = k !== "select"; if (k === "select") this.renderProps();
    this.refreshPalette(); this.refreshRot(); this.refreshLt(); this.saveUI();
    this.$("#rv-hint").innerHTML = "<b>" + esc(t(HINT[k])) + "</b><span>" + esc(t("hCam")) + "</span>";
  }
  refreshPalette() { this.root.querySelectorAll("[data-col]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-col") === this.color))); const c = this.$("#rv-cust"); if (c && PALETTE.indexOf(this.color) < 0) c.value = this.color; if (c) c.parentNode.style.background = PALETTE.indexOf(this.color) < 0 ? this.color : ""; }
  refreshRot() { this.$("#rv-rot").textContent = t("eRot").replace("{a}", String(Math.round(this.rot))); }
  refreshLt() { this.root.querySelectorAll("[data-lt]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-lt") === this.ltype))); }
  markBq() { this.root.querySelectorAll("[data-bq]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-bq") === this.bq))); const Q = BAKE_Q[this.bq]; this.$("#rv-bqi").textContent = Q ? (RIV.lang === "en" ? Q.ien : Q.ide) : ""; }
  refreshInfo() {
    const m = this.world.map;
    this.$("#rv-mname").textContent = " · " + m.name;
    const n = this.$("#rv-name"); if (document.activeElement !== n) n.value = m.name;
    this.$("#rv-count").textContent = t("eCount").replace("{s}", m.structs.length).replace("{p}", m.spawns.length).replace("{l}", m.lights.length).replace("{v}", m.vols.length).replace("{r}", m.probes.length) + (m.spawns.length ? "" : " · " + t("eNoSpawn"));
  }
  refreshBake() {
    const B = this.world.map.bake, st = this.$("#rv-bstat"), stale = this.bakeStale();
    if (!B) st.textContent = t("kNone"); else st.textContent = t("kOk").replace("{t}", new Date(B.at || Date.now()).toLocaleString(RIV.lang === "en" ? "en-GB" : "de-DE")).replace("{kb}", Math.round(JSON.stringify(B).length / 1024)) + (stale ? " · " + t("kStale") : "");
    st.className = stale ? "rv-err" : "rv-dim";
    this.$("#rv-bakebtn").classList.toggle("rv-warn", !!B && stale);
  }
  bakeStale() {
    const B = this.world.map.bake; if (!B) return false;
    if (this.world.bakeStale()) return true;
    return B.lsig !== lightSig(this.world.map);
  }
  toast(s) { this.app.toast(s); }
  // ---------- Verlauf ----------
  commit(fn) { const before = this.world.snapshot(); fn(); this.undo.push(before); this.trimUndo(); this.redo = []; this.dirty = true; }
  doUndo() { if (!this.undo.length) return; this.cancel(); const s = this.sel; this.select(null); this.redo.push(this.world.snapshot()); this.world.restore(this.undo.pop()); this.restoreView(s); }
  doRedo() { if (!this.redo.length) return; this.cancel(); const s = this.sel; this.select(null); this.undo.push(this.world.snapshot()); this.world.restore(this.redo.pop()); this.restoreView(s); }
  restoreView(s) { this.world.helpers.visible = true; this.world.setLightMode("editor"); this.dirty = true; this.refreshInfo(); this.refreshBake(); if (s && (s.kind === "struct" ? this.world.byId(s.id) : this.world.obj(s.kind, s.id))) this.select(s); }
  save() { const m = this.world.toJSON(); delete m.bake; store.set(KEYS.map, m); this.dirty = false; }
  saveBake() { const B = this.world.map.bake; if (B) store.set(KEYS.bake, { map: this.world.map.id, data: B }); else store.remove(KEYS.bake); }
  trimUndo() { const max = this.world.terrain.active ? 40 : 120; while (this.undo.length > max) this.undo.shift(); }
  // ---------- Datei ----------
  exportMap() {
    const m = this.world.toJSON(), name = (m.name || "Map").replace(/[^A-Za-z0-9ÄÖÜäöüß_-]+/g, "_").replace(/^_+|_+$/g, "") || "Map";
    download("Rivals_Map_" + name + ".json", JSON.stringify(m)); this.toast(t("eExported"));
  }
  importFile(f) {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let m = null; try { m = JSON.parse(String(r.result)); } catch (e) { m = null; }
      if (!m || m.format !== MAP_FORMAT || !Array.isArray(m.structs)) { this.toast(t("eBadFile")); return; }
      this.select(null); this.commit(() => this.world.load(m)); this.afterLoad(); this.toast(t("eLoaded"));
    };
    r.readAsText(f); this.$("#rv-file").value = "";
  }
  test() { this.save(); this.saveBake(); this.app.editorCam = this.cam; this.app.startGame({ kind: "test", map: "editor", bots: 3 }); }
  // ---------- Eingabe ----------
  bind() {
    const cv = this.cv;
    this.h = {
      down: (e) => this.pdown(e), move: (e) => this.pmove(e), up: (e) => this.pup(e),
      wheel: (e) => { e.preventDefault(); this.zoom(e); }, ctx: (e) => e.preventDefault(),
      kup: (e) => { this.keys[e.code] = false; }, blur: () => { this.keys = {}; }
    };
    cv.addEventListener("pointerdown", this.h.down); window.addEventListener("pointermove", this.h.move); window.addEventListener("pointerup", this.h.up);
    cv.addEventListener("wheel", this.h.wheel, { passive: false }); cv.addEventListener("contextmenu", this.h.ctx);
    window.addEventListener("keyup", this.h.kup); window.addEventListener("blur", this.h.blur);
  }
  ndc(e) { const r = this.cv.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
  rayOf(e) { const rc = this.rc || (this.rc = new THREE.Raycaster()); rc.setFromCamera(this.ndc(e), this.engine.camera); return rc.ray; }
  // Treffer: Form-Fläche, Boden oder (withH) Hilfsobjekt (Licht, Volumen, Sonde, Spawn)
  pick(e, withH) {
    const rc = this.rc || (this.rc = new THREE.Raycaster()); rc.setFromCamera(this.ndc(e), this.engine.camera); rc.far = 3000; rc.layers.enableAll();
    const objs = this.world.meshes().concat(this.world.terrain.active ? this.world.terrain.group.children : [], [this.engine.ground]);
    if (withH) this.world.helpers.traverse((o) => { if (o.isMesh) objs.push(o); });
    const hits = rc.intersectObjects(objs, false); if (!hits.length) return null;
    let h = hits[0];
    // Volumen- und Sonden-Kästen nur, wenn nichts anderes näher als 0,5 m davor ist; sonst bevorzugt das Ding dahinter
    if (withH && h.object.userData.helper && (h.object.userData.helper.kind === "vol" || h.object.userData.helper.kind === "probe") && !h.object.userData.probeBall) {
      const nxt = hits.find((x) => !(x.object.userData.helper && (x.object.userData.helper.kind === "vol" || x.object.userData.helper.kind === "probe") && !x.object.userData.probeBall));
      if (nxt && nxt.object.userData.helper) h = nxt;
    }
    if (h.object.userData.helper) return { helper: h.object.userData.helper, point: h.point };
    if (h.object === this.engine.ground || h.object.userData.terrain) return { ground: true, point: h.point, n: h.object.userData.terrain ? this.world.terrain.normalAt(h.point.x, h.point.z) : new THREE.Vector3(0, 1, 0) };
    const it = this.world.itemOf(h.object); if (!it) return null;
    const fi = h.object.geometry.userData.faceOf[h.faceIndex];
    return { item: it, fi: fi, point: h.point, n: it.prism.face(fi).n };
  }
  wpp(p) { const c = this.engine.camera, d = c.position.distanceTo(p); return 2 * d * Math.tan(c.fov * DEG / 2) / Math.max(1, this.cv.clientHeight); }
  key(e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range") return false;
    const c = e.code, ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && c === "KeyZ") { if (e.shiftKey) this.doRedo(); else this.doUndo(); return true; }
    if (ctrl && c === "KeyY") { this.doRedo(); return true; }
    if (ctrl && c === "KeyS") { this.save(); this.exportMap(); return true; }
    if (ctrl && c === "KeyD") { if (this.sel) this.propAction("dup"); return true; }
    if (ctrl) return false;
    if (this.draw && this.draw.phase === "pull") {
      if (/^(Digit|Numpad)[0-9]$/.test(c) || c === "Period" || c === "Comma" || c === "NumpadDecimal") { this.numBuf += (c === "Period" || c === "Comma" || c === "NumpadDecimal") ? "." : c.slice(-1); this.updatePull(); return true; }
      if (c === "Backspace") { this.numBuf = this.numBuf.slice(0, -1); this.updatePull(); return true; }
      if (c === "Enter" || c === "NumpadEnter") { this.finishPull(); return true; }
    }
    if (c === "Escape") { if (this.app.styleOpen()) { this.app.openStyle(false); return true; } if (this.draw || this.drag) { this.cancel(); return true; } if (this.sel) { this.select(null); return true; } this.root.querySelectorAll(".rv-pop").forEach((p) => { p.hidden = true; }); return true; }
    if (c === "Enter" || c === "NumpadEnter") { this.test(); return true; }
    if ((c === "Delete" || c === "Backspace") && this.sel) { this.propAction("del"); return true; }
    if (this.tool === "select" && (c === "Digit1" || c === "Digit2" || c === "Digit3")) { this.giz.setMode(["translate", "rotate", "scale"][+c.slice(-1) - 1]); if (this.sel) this.giz.attach(this.sel); this.renderProps(); return true; }
    const tk = { KeyM: "select", KeyB: "build", KeyF: "paint", KeyX: "erase", KeyT: "terrain", KeyG: "tex", KeyN: "spawn", KeyL: "light", KeyO: "vol", KeyV: "veg" }[c];
    if (tk) { this.setTool(tk); return true; }
    if ((c === "BracketLeft" || c === "BracketRight") && BRUSH[this.tool]) { const rk = BRUSH[this.tool].r, f = c === "BracketRight" ? 1.15 : 1 / 1.15; this.bs[rk] = clamp(Math.round(this.bs[rk] * f * 10) / 10, 0.3, 40); this.saveUI(); this.renderBrush(); return true; }
    const sh = { Digit1: "rect", Digit2: "tri", Digit3: "circle", Digit4: "hex" }[c];
    if (sh && this.tool !== "select") { this.shape = sh; this.setTool("build"); return true; }
    if ((c === "KeyQ" || c === "KeyE") && this.tool === "build") { this.rot = ((this.rot + (c === "KeyE" ? 1 : -1) * (e.shiftKey ? 1 : 15)) % 360 + 360) % 360; this.refreshRot(); this.saveUI(); if (this.draw) this.updateDraw(); return true; }
    if (/^Key[WASD]$/.test(c) || c === "ShiftLeft" || c === "ShiftRight") { this.keys[c] = true; return /^Key/.test(c); }
    return false;
  }
  pdown(e) {
    this.cv.focus();
    this.root.querySelectorAll(".rv-pop").forEach((p) => { if (p.id !== "rv-pop-bake" || !this.baking) p.hidden = true; });
    if (e.button === 2 || e.button === 1) {
      if (this.draw && e.button === 2) { this.cancel(); return; }
      this.drag = { kind: e.button === 1 || e.shiftKey ? "pan" : "orbit", x: e.clientX, y: e.clientY, moved: 0 }; return;
    }
    if (e.button !== 0) return;
    this.lastE = e;
    if (this.tool === "select" && this.giz.hot) return;   // Gizmo greift
    if (BRUSH[this.tool]) {
      const h = this.brushHit(e); if (!h) return;
      this.stroke = { before: this.world.snapshot() }; this.painting = true; this.flatY = h.point.y; this.brushApply(h, 1 / 60);
      return;
    }
    const T = this.tool;
    if (T === "build") {
      if (this.draw && this.draw.phase === "pull") { this.finishPull(); return; }
      const h = this.pick(e); if (!h) return;
      this.startDraw(h, e);
    } else if (T === "select") {
      const h = this.pick(e, true);
      if (!h) { this.select(null); return; }
      if (h.helper) this.select({ kind: h.helper.kind, id: h.helper.id });
      else if (h.item) this.select({ kind: "struct", id: h.item.d.id });
      else this.select(null);
    } else if (T === "paint") {
      const h = this.pick(e); if (!h || !h.item) return;
      if (e.altKey) { this.color = h.item.d.c || DEFAULT_COLOR; this.refreshPalette(); this.saveUI(); return; }
      if (h.item.d.c === this.color) return;
      this.commit(() => this.world.paint(h.item.d.id, this.color)); this.save();
    } else if (T === "erase") {
      const h = this.pick(e, true); if (!h) return;
      if (h.helper) this.commit(() => this.world.removeObj(h.helper.kind, h.helper.id));
      else if (h.item) this.commit(() => this.world.remove(h.item.d.id));
      this.save(); this.hover(e);
    } else if (T === "spawn") {
      const h = this.pick(e); if (!h || h.helper) return;
      const before = this.world.snapshot(), d = this.world.addObj("spawn", { p: h.point.toArray().map(r3), yaw: r3(this.cam.yaw + Math.PI) });
      this.markDrag = { id: d.id, p: h.point.clone(), before: before };
    } else if (T === "light" || T === "vol" || T === "probe") {
      const h = this.pick(e); if (!h || h.helper) return;
      const n = h.n || new THREE.Vector3(0, 1, 0), P = h.point.clone(); let d;
      if (T === "light") {
        const L = this.ltype, q = new THREE.Quaternion(), e3 = new THREE.Euler();
        if (L === "spot") { P.addScaledVector(n, 2.5); q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), n.clone().negate()); }
        else if (L === "area") { P.addScaledVector(n, 0.03); q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); }
        else P.addScaledVector(n, 0.6);
        e3.setFromQuaternion(q, "YXZ");
        d = { type: L, p: P.toArray().map(r3), r: [r3(e3.x / DEG), r3(e3.y / DEG), r3(e3.z / DEG)], c: L === "area" ? "#CFE6FF" : "#FFD9A0", i: L === "spot" ? 80 : L === "area" ? 15 : 20, range: L === "spot" ? 14 : 10, size: 0.1, angle: 30, pen: 35, w: 2, hgt: 1, dyn: false };
      } else if (T === "vol") d = { p: [r3(P.x), r3(P.y + 2), r3(P.z)], r: [0, 0, 0], s: [6, 4, 6], c: "#ffffff", d: 30, sun: 60, amb: 30, lamp: 100, edge: 15, noise: 0 };
      else d = { p: [r3(P.x), r3(P.y + 2), r3(P.z)], r: [0, 0, 0], s: [24, 10, 24] };
      let made = null; this.commit(() => { made = this.world.addObj(T, d); }); this.save();
      this.setTool("select"); this.select({ kind: T, id: made.id });
    }
  }
  pmove(e) {
    this.lastE = e;
    if (this.drag) {
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy);
      const c = this.cam;
      if (this.drag.kind === "orbit") { c.yaw -= dx * 0.006; c.pitch = clamp(c.pitch + dy * 0.005, -0.15, 1.52); }
      else {
        const k = this.wpp(new THREE.Vector3(c.tx, c.ty, c.tz)) / Math.max(0.35, Math.sin(Math.max(0.05, c.pitch))) * 0.9;
        const f = new THREE.Vector3(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)), r = new THREE.Vector3(-f.z, 0, f.x), kx = this.wpp(new THREE.Vector3(c.tx, c.ty, c.tz));
        c.tx += -r.x * dx * kx + f.x * dy * k; c.tz += -r.z * dx * kx + f.z * dy * k;
      }
      return;
    }
    if (e.target !== this.cv && !this.draw && !this.markDrag && !this.painting) return;
    if (BRUSH[this.tool]) return;
    if (this.draw) { if (this.draw.phase === "draw") this.updateDraw(e); else this.updatePull(e); return; }
    if (this.markDrag) { this.dragMark(e); return; }
    this.hover(e);
  }
  pup(e) {
    if (this.drag && (e.button === 2 || e.button === 1)) { this.drag = null; return; }
    if (e.button !== 0) return;
    if (this.draw && this.draw.phase === "draw") this.endDraw(e);
    if (this.markDrag) { const M = this.markDrag; this.markDrag = null; this.undo.push(M.before); this.redo = []; this.save(); this.refreshInfo(); }
    if (this.painting) { this.painting = false; this.undo.push(this.stroke.before); this.trimUndo(); this.redo = []; this.stroke = null; this.save(); this.refreshInfo(); this.refreshBake(); }
  }
  dragMark(e) {
    const M = this.markDrag, d = this.world.obj("spawn", M.id); if (!d) return;
    const r = this.rayOf(e), den = r.direction.y; if (Math.abs(den) < 1e-5) return;
    const tt = (M.p.y - r.origin.y) / den; if (tt < 0) return;
    const P = r.origin.clone().addScaledVector(r.direction, tt), dx = P.x - M.p.x, dz = P.z - M.p.z;
    if (dx * dx + dz * dz > 0.09) { d.yaw = r3(Math.atan2(dx, dz)); this.world.placeHelper("spawn", d); }
  }
  hover(e) {
    const h = this.pick(e, this.tool === "erase" || this.tool === "select");
    this.cursor.visible = false; this.hoverLines.visible = false;
    if (!h) return;
    if (["build", "spawn", "light", "vol", "probe"].indexOf(this.tool) >= 0) {
      if (h.helper) return;
      this.cursor.visible = true; this.cursor.position.copy(h.point).addScaledVector(h.n, 0.01);
      this.cursor.lookAt(h.point.clone().add(h.n)); this.cursor.scale.setScalar(this.wpp(h.point) * 40);
      if (this.tool === "build" && h.item) this.showOutline(h.item.prism.face(h.fi).outline);
    } else if ((this.tool === "paint" || this.tool === "erase" || this.tool === "select") && h.item) {
      this.hoverLines.geometry.dispose(); this.hoverLines.geometry = h.item.prism.lines(); this.hoverLines.visible = true;
    }
  }
  zoom(e) {
    const c = this.cam, k = Math.exp(e.deltaY * 0.0012 * (e.deltaMode === 1 ? 30 : 1));
    const nd = clamp(c.dist * k, 2, 600);
    // zum Mauszeiger hin zoomen
    const h = this.pick(e);
    if (h && !h.marker && nd < c.dist) { const f = 1 - nd / c.dist; c.tx += (h.point.x - c.tx) * f; c.ty += (h.point.y - c.ty) * f; c.tz += (h.point.z - c.tz) * f; }
    c.dist = nd;
  }

  showOutline(pts) {
    const a = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a.push(p.x, p.y, p.z, q.x, q.y, q.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
    this.hoverLines.geometry.dispose(); this.hoverLines.geometry = g; this.hoverLines.visible = true;
  }

  // ---------- Bauen: Ebene, Form zeichnen ----------
  startDraw(h, e, cp) {
    let o, n, u;
    if (h.ground) { n = new THREE.Vector3(0, 1, 0); o = new THREE.Vector3(h.point.x, this.world.terrain.active ? h.point.y : 0, h.point.z); const a = this.rot * DEG; u = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); }
    else { const f = h.item.prism.face(h.fi); n = f.n.clone(); u = f.u.clone(); o = h.point.clone().addScaledVector(n, n.dot(f.o.clone().sub(h.point))); }
    u.addScaledVector(n, -u.dot(n)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    const pl = { o: o, n: n, u: u, v: v, ground: !!h.ground, item: h.item ? h.item.d.id : null };
    this.collectSnaps(pl, h);
    const s2 = this.snap2(pl, this.to2(pl, h.point), h.point, e.altKey);
    this.draw = { phase: "draw", pl: pl, s: s2, c: s2.slice(), pts: null, cp: !!cp };
    this.cursor.visible = false; this.hoverLines.visible = false;
    this.updateDraw(e);
  }
  to2(pl, P) { const d = P.clone().sub(pl.o); return [d.dot(pl.u), d.dot(pl.v)]; }
  from2(pl, a, b, s) { return pl.o.clone().addScaledVector(pl.u, a).addScaledVector(pl.v, b).addScaledVector(pl.n, s || 0); }
  planeHit(pl, e) {
    const r = this.rayOf(e), den = r.direction.dot(pl.n); if (Math.abs(den) < 1e-5) return null;
    const tt = pl.o.clone().sub(r.origin).dot(pl.n) / den; if (tt < 0) return null;
    return r.origin.clone().addScaledVector(r.direction, tt);
  }
  // Einrastpunkte: Ecken und Kanten, die in dieser Ebene liegen (Fläche selbst, Nachbarn)
  collectSnaps(pl, h) {
    const pts = [], segs = [], on = (P) => Math.abs(P.clone().sub(pl.o).dot(pl.n)) < 0.012;
    this.world.items.forEach((it) => {
      const pr = it.prism, N = pr.pts.length, round = it.d.s === "circle";
      [0, pr.h].forEach((s) => {
        const ring = pr.pts.map((p) => pr.at(p[0], p[1], s));
        ring.forEach((P, i) => { const Q = ring[(i + 1) % N]; if (on(P)) { if (!round) pts.push(this.to2(pl, P)); if (on(Q)) segs.push([this.to2(pl, P), this.to2(pl, Q)]); } });
      });
      if (!round) pr.pts.forEach((p) => { const A = pr.at(p[0], p[1], 0), B = pr.at(p[0], p[1], pr.h); if (on(A) && on(B)) segs.push([this.to2(pl, A), this.to2(pl, B)]); });
      if (round) { const c0 = pr.at(pr.c2[0], pr.c2[1], 0), c1 = pr.at(pr.c2[0], pr.c2[1], pr.h); if (on(c0)) pts.push(this.to2(pl, c0)); if (on(c1)) pts.push(this.to2(pl, c1)); }
    });
    pl.snapPts = pts; pl.snapSegs = segs;
  }
  snap2(pl, q, P, noSnap) {
    if (noSnap) { this.snapHit = null; return q; }
    const thr = this.wpp(P) * 11;
    let best = null, bd = thr * thr;
    pl.snapPts.forEach((p) => { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < bd) { bd = d; best = p; } });
    if (best) { this.snapHit = "pt"; return best.slice(); }
    let bs = null; bd = (thr * 0.75) ** 2;
    pl.snapSegs.forEach((sg) => {
      const a = sg[0], b = sg[1], ex = b[0] - a[0], ey = b[1] - a[1], L2v = ex * ex + ey * ey; if (L2v < 1e-8) return;
      const k = clamp(((q[0] - a[0]) * ex + (q[1] - a[1]) * ey) / L2v, 0, 1), p = [a[0] + ex * k, a[1] + ey * k], d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      if (d < bd) { bd = d; bs = p; }
    });
    this.snapHit = bs ? "edge" : null;
    return bs || q;
  }
  shapePts(s, c, shift) {
    const sh = this.draw && this.draw.cp ? "rect" : this.shape, a0 = s[0], b0 = s[1]; let a1 = c[0], b1 = c[1];
    if (sh === "rect" || sh === "tri") {
      if (shift && sh === "rect") { const m = Math.max(Math.abs(a1 - a0), Math.abs(b1 - b0)); a1 = a0 + Math.sign(a1 - a0 || 1) * m; b1 = b0 + Math.sign(b1 - b0 || 1) * m; }
      if (sh === "rect") return [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
      return shift ? [[a0, b0], [a1, b0], [a0, b1]] : [[a0, b0], [a1, b0], [(a0 + a1) / 2, b1]];
    }
    const r = Math.hypot(a1 - a0, b1 - b0); let ph = Math.atan2(b1 - b0, a1 - a0);
    const N = sh === "circle" ? 40 : 6; if (sh === "hex" && shift) ph = Math.round(ph / (Math.PI / 6)) * (Math.PI / 6);
    const out = []; for (let i = 0; i < N; i++) { const w = ph + i * Math.PI * 2 / N; out.push([a0 + Math.cos(w) * r, b0 + Math.sin(w) * r]); }
    return out;
  }
  updateDraw(e) {
    const D = this.draw; e = e || this.lastE; if (!D || !e) return;
    if (D.pl.ground && D.pl.u) { const a = this.rot * DEG, u = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); if (u.distanceTo(D.pl.u) > 1e-6) { const P0 = this.from2(D.pl, D.s[0], D.s[1]); D.pl.u = u; D.pl.v = new THREE.Vector3().crossVectors(D.pl.n, u).normalize(); this.collectSnaps(D.pl); D.s = this.to2(D.pl, P0); } }
    const P = this.planeHit(D.pl, e); if (!P) return;
    D.c = this.snap2(D.pl, this.to2(D.pl, P), P, e.altKey);
    D.pts = this.shapePts(D.s, D.c, e.shiftKey);
    this.drawPreview(D.pl, D.pts, 0);
    // Maße
    const s = D.s, c = D.c, sh = D.cp ? "rect" : this.shape;
    const txt = sh === "rect" || sh === "tri" ? fmtM(Math.abs(c[0] - s[0])) + " × " + fmtM(Math.abs(c[1] - s[1])) + " m" : "r " + fmtM(Math.hypot(c[0] - s[0], c[1] - s[1])) + " m";
    this.label(e, txt + (this.snapHit ? "  ◆" : ""));
  }
  endDraw(e) {
    const D = this.draw; if (!D || !D.pts) { this.cancel(); return; }
    if (area(D.pts) < 0.0025) { this.cancel(); return; }
    // Ziehen beginnt: Achse durch die Mitte der Form, entlang der Normale
    let cx = 0, cy = 0; D.pts.forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= D.pts.length; cy /= D.pts.length;
    D.phase = "pull"; D.anchor = this.from2(D.pl, cx, cy); D.h = 0.02; this.numBuf = "";
    D.s0 = this.lineParam(D, e); D.y0 = e.clientY;
    // Höhen-Einrastwerte: Ebenen aller Ecken entlang der Normale
    const lv = new Set();
    this.world.items.forEach((it) => { const pr = it.prism; pr.pts.forEach((p) => { [0, pr.h].forEach((s) => { const L = pr.at(p[0], p[1], s).sub(D.pl.o).dot(D.pl.n); if (L > 0.05) lv.add(Math.round(L * 1000) / 1000); }); }); });
    D.levels = Array.from(lv);
    this.updatePull(e);
  }
  lineParam(D, e) {
    const r = this.rayOf(e), A = D.anchor, n = D.pl.n, w0 = r.origin.clone().sub(A), b = r.direction.dot(n), d = r.direction.dot(w0), ee = n.dot(w0), den = 1 - b * b;
    if (den < 0.004) return null;
    return (ee - b * d) / den;
  }
  updatePull(e) {
    const D = this.draw; e = e || this.lastE; if (!D || !e) return;
    let h;
    if (this.numBuf) { h = parseFloat(this.numBuf); if (!isFinite(h)) h = D.h; }
    else {
      const s = this.lineParam(D, e);
      if (s == null || D.s0 == null) h = (D.y0 - e.clientY) * this.wpp(D.anchor) * 1.2;
      else h = s - D.s0;
      const snapH = this.wpp(D.anchor.clone().addScaledVector(D.pl.n, Math.max(0, h))) * 9;
      if (e.ctrlKey) h = Math.round(h * 4) / 4;
      else if (!e.altKey) { let best = null, bd = snapH; D.levels.forEach((L) => { const d = Math.abs(L - h); if (d < bd) { bd = d; best = L; } }); if (best != null) h = best; D.snapped = best != null; }
    }
    h = clamp(h, 0.02, 400); D.h = h;
    this.drawPreview(D.pl, D.pts, h);
    this.label(e, (this.numBuf ? this.numBuf + " ▏" : "h " + fmtM(h)) + " m" + (D.snapped && !this.numBuf ? "  ◆" : ""));
  }
  finishPull() {
    const D = this.draw; if (!D || D.phase !== "pull") return;
    const d = { id: uid(), s: this.shape, o: D.pl.o.toArray(), n: D.pl.n.toArray(), u: D.pl.u.toArray(), pts: ccw(D.pts), h: D.h, c: this.newCol || DEFAULT_COLOR };
    this.cancel();
    this.commit(() => this.world.add(d));
    this.save();
  }
  drawPreview(pl, pts, h) {
    this.clearPreview();
    const pr = new Prism({ s: this.shape, o: pl.o.toArray(), n: pl.n.toArray(), u: pl.u.toArray(), pts: pts, h: Math.max(h, 0.001) });
    const g = this.helpers;
    if (h > 0.0015) {
      const m = new THREE.Mesh(pr.geometry(), concrete(DEFAULT_COLOR)); m.castShadow = m.receiveShadow = true; g.add(m); this.prev = [m];
      // Schnitt im Boden (dunkle Fuge) und Oberkante in Akzentfarbe
      const lo = new THREE.Line(loopGeo(pr, 0.004), this.lineCut), hi = new THREE.LineSegments(pr.lines(), this.lineAcc);
      hi.renderOrder = 18; g.add(lo); g.add(hi); this.prev.push(lo, hi);
    } else {
      const fill = new THREE.Mesh(capGeo(pr, 0.004), this.fillAcc), ln = new THREE.Line(loopGeo(pr, 0.006), this.lineAcc); ln.renderOrder = 18;
      g.add(fill); g.add(ln); this.prev = [fill, ln];
    }
  }
  clearPreview() { (this.prev || []).forEach((o) => { this.helpers.remove(o); o.geometry.dispose(); }); this.prev = null; }
  label(e, s) { const d = this.$("#rv-dim"); d.hidden = false; d.textContent = s; const r = this.app.root.getBoundingClientRect(); d.style.left = (e.clientX - r.left + 16) + "px"; d.style.top = (e.clientY - r.top + 14) + "px"; }
  cancel() { this.draw = null; this.clearPreview(); this.numBuf = ""; const d = this.$ && this.$("#rv-dim"); if (d) d.hidden = true; }

  // ---------- Auswahl, Gizmo, Eigenschaften ----------
  select(s) {
    this.sel = s || null; this.giz.attach(this.sel);
    this.refreshSel(); if (this.tool === "select") this.renderProps();
  }
  refreshSel() {
    const s = this.sel; this.selBox.visible = false; if (!s) return;
    let obj = null; if (s.kind === "struct") { const it = this.world.byId(s.id); obj = it && it.mesh; } else obj = this.world.helperOf(s.kind, s.id);
    if (obj) { this.selBox.setFromObject(obj); this.selBox.visible = true; }
  }
  selData() { const s = this.sel; if (!s) return null; if (s.kind === "struct") { const it = this.world.byId(s.id); return it ? it.d : null; } return this.world.obj(s.kind, s.id); }
  renderProps(live) {
    const box = this.$("#rv-props"); if (!box || this.tool !== "select") return;
    const s = this.sel, d = this.selData(), T = (k) => t(k);
    if (!s || !d) { box.innerHTML = "<h3>" + T("tSelect") + "</h3><p>" + T("pNone") + "</p>" + this.gizHtml(); return; }
    if (live && document.activeElement && box.contains(document.activeElement)) return;
    const num = (k, i, v, st) => '<input type="number" data-pn="' + k + '" data-i="' + i + '" step="' + (st || 0.05) + '" value="' + (Math.round(v * 1000) / 1000) + '">';
    const sl = (k, lab, a, b, st, v, u) => '<label class="rv-bl"><span>' + T(lab) + '</span><em id="rv-pv-' + k + '">' + fmtV(v, st) + (u || "") + '</em></label><input type="range" data-pk="' + k + '" data-u="' + (u || "") + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + v + '">';
    const col = (k, lab, v) => '<label class="rv-bl rv-pcol"><span>' + T(lab) + '</span><input type="color" data-pk="' + k + '" value="' + esc(v) + '"></label>';
    const chk = (k, lab, v) => '<label class="rv-chk"><input type="checkbox" data-pk="' + k + '"' + (v ? " checked" : "") + "> " + T(lab) + "</label>";
    let h = "", pos = null, rot = null;
    if (s.kind === "struct") {
      const it = this.world.byId(s.id), pr = it.prism, c = pr.at(pr.c2[0], pr.c2[1], pr.h / 2);
      pos = [c.x, c.y, c.z];
      h = "<h3>" + T("pStruct") + "</h3>" + col("c", "pCol", d.c || DEFAULT_COLOR) + '<label class="rv-bl"><span>' + T("pH") + "</span></label>" + num("h", 0, d.h, 0.05);
    } else {
      pos = d.p; rot = s.kind === "spawn" ? null : (d.r || [0, 0, 0]);
      if (s.kind === "spawn") h = "<h3>" + T("pSpawn") + "</h3>" + sl("yawd", "pYaw", -180, 180, 1, Math.round((d.yaw || 0) / DEG), "°");
      else if (s.kind === "light") {
        h = "<h3>" + T("pLight") + '</h3><div class="rv-seg">' + ["bulb", "area", "spot"].map((k) => '<button data-pa="lt-' + k + '" aria-pressed="' + (d.type === k) + '">' + T({ bulb: "liBulb", area: "liArea", spot: "liSpot" }[k]) + "</button>").join("") + "</div>" +
          col("c", "pCol", d.c || "#ffffff") + sl("i", "pInt", 0, 400, 0.5, d.i == null ? 20 : d.i, "") + sl("range", "pRange", 1, 60, 0.5, d.range || 10, " m") +
          (d.type === "bulb" ? sl("size", "pBulb", 0.02, 1.5, 0.01, d.size || 0.1, " m") : "") + (d.type === "spot" ? sl("angle", "pAngle", 3, 85, 1, d.angle || 30, "°") + sl("pen", "pPen", 0, 100, 1, d.pen == null ? 35 : d.pen, " %") : "") +
          (d.type === "area" ? sl("w", "pW", 0.1, 20, 0.05, d.w || 2, " m") + sl("hgt", "pH", 0.1, 20, 0.05, d.hgt || 1, " m") : "") + chk("dyn", "pDyn", d.dyn) + (d.dyn ? chk("shadow", "pShadow", d.shadow) : "");
      } else if (s.kind === "vol") {
        const vb = this.world.baked && this.world.baked.B && this.world.baked.B.vols && this.world.baked.B.vols[d.id];
        h = "<h3>" + T("pVol") + '</h3><p class="rv-dim">' + T("vExplain") + '</p><p class="' + (vb ? "rv-ok" : "rv-warnt") + '">' + T(vb ? "vBaked" : "vUnbaked") + '</p><div class="rv-seg rv-bseg">' + ["haze", "fog", "dust", "smoke"].map((k) => '<button data-pa="vp-' + k + '">' + T("vp" + k[0].toUpperCase() + k.slice(1)) + "</button>").join("") + "</div>" + col("c", "pCol", d.c || "#ffffff") + sl("d", "pDens", 0, 100, 1, d.d == null ? 30 : d.d, " %") + sl("sun", "pSun", 0, 300, 1, d.sun == null ? 60 : d.sun, " %") + sl("lamp", "pLamp", 0, 400, 1, d.lamp == null ? 100 : d.lamp, " %") +
          sl("amb", "pAmb", 0, 200, 1, d.amb == null ? 30 : d.amb, " %") + sl("edge", "pEdge", 0, 50, 1, d.edge == null ? 15 : d.edge, " %") + sl("noise", "pNoise", 0, 100, 1, d.noise || 0, " %") +
          '<label class="rv-bl"><span>' + T("pSize") + '</span></label><div class="rv-xyz">' + [0, 1, 2].map((i) => num("s", i, (d.s || [6, 4, 6])[i], 0.1)).join("") + "</div>";
      } else if (s.kind === "probe") h = "<h3>" + T("pProbe") + '</h3><p class="rv-dim">' + T("hPuddle") + '</p><label class="rv-bl"><span>' + T("pSize") + '</span></label><div class="rv-xyz">' + [0, 1, 2].map((i) => num("s", i, (d.s || [24, 10, 24])[i], 0.5)).join("") + "</div>";
    }
    h += '<label class="rv-bl"><span>' + T("pPos") + '</span></label><div class="rv-xyz">' + [0, 1, 2].map((i) => num("p", i, pos[i], 0.05)).join("") + "</div>";
    if (rot) h += '<label class="rv-bl"><span>' + T("pRot") + '</span></label><div class="rv-xyz">' + [0, 1, 2].map((i) => num("r", i, rot[i], 1)).join("") + "</div>";
    h += this.gizHtml() + '<div class="rv-col"><button data-pa="dup">' + T("pDup") + " (Strg+D)</button><button data-pa=\"del\">" + T("pDel") + " (Entf)</button></div>";
    const st = box.scrollTop; box.innerHTML = h; box.scrollTop = st;
  }
  gizHtml() { const m = this.giz.mode; return '<div class="rv-seg rv-gm">' + [["translate", "pMove"], ["rotate", "pRotate"], ["scale", "pScale"]].map((x) => '<button data-gm="' + x[0] + '" aria-pressed="' + (m === x[0]) + '">' + t(x[1]) + "</button>").join("") + "</div>" +
    '<label class="rv-chk"><input type="checkbox" data-pk="_snap"' + (this.giz.snap ? " checked" : "") + "> " + t("pSnap") + '</label><label class="rv-chk"><input type="checkbox" data-pk="_local"' + (this.giz.tc.space === "local" ? " checked" : "") + "> " + t("pLocal") + "</label>"; }
  propInput(e, done) {
    const r = e.target, s = this.sel, d = this.selData();
    if (r.dataset.pk === "_snap") { this.giz.setSnap(r.checked); this.saveUI(); return; }
    if (r.dataset.pk === "_local") { this.giz.setSpace(r.checked ? "local" : "world"); this.saveUI(); return; }
    if (!s || !d) return;
    if (!this.propBefore) this.propBefore = this.world.snapshot();
    const k = r.dataset.pk, pn = r.dataset.pn;
    if (k) {
      const v = r.type === "checkbox" ? r.checked : r.type === "color" ? r.value : +r.value;
      if (k === "yawd") d.yaw = r3(v * DEG); else d[k] = v;
      const out = this.$("#rv-pv-" + k); if (out && r.type === "range") out.textContent = fmtV(v, +r.step) + (r.dataset.u || "");
      if (s.kind === "struct" && k === "c") this.world.paint(d.id, v); else if (s.kind !== "struct") { this.world.objChanged(s.kind); }
      if (k === "dyn" && done) this.renderProps();
    } else if (pn) {
      const i = +r.dataset.i, v = +r.value; if (!isFinite(v)) return;
      if (s.kind === "struct") {
        const it = this.world.byId(d.id), pr = it.prism;
        if (pn === "h") { d.h = Math.max(0.02, v); this.world.rebuildItem(d.id); }
        else if (pn === "p") { const c = pr.at(pr.c2[0], pr.c2[1], pr.h / 2), dv = [0, 0, 0]; dv[i] = v - c.getComponent(i); d.o = d.o.map((x, j) => x + dv[j]); this.world.rebuildItem(d.id); }
      } else {
        if (pn === "p") d.p[i] = v; else if (pn === "r") { d.r = d.r || [0, 0, 0]; d.r[i] = v; } else if (pn === "s") { d.s = d.s || [6, 4, 6]; d.s[i] = Math.max(0.2, v); }
        this.world.objChanged(s.kind);
      }
      this.giz.attach(this.sel);
    }
    this.dirty = true; this.refreshSel(); this.refreshBake();
    if (done) { this.undo.push(this.propBefore); this.propBefore = null; this.trimUndo(); this.redo = []; this.save(); }
  }
  propAction(a) {
    const s = this.sel, d = this.selData();
    if (a.indexOf("vp-") === 0 && d) {
      const P = { haze: { c: "#DCE4EC", d: 18, sun: 70, amb: 40, lamp: 80, edge: 25, noise: 10 }, fog: { c: "#E4E8EC", d: 60, sun: 50, amb: 70, lamp: 60, edge: 20, noise: 25 }, dust: { c: "#F2E6D0", d: 30, sun: 160, amb: 20, lamp: 180, edge: 12, noise: 40 }, smoke: { c: "#8C9096", d: 70, sun: 60, amb: 50, lamp: 90, edge: 30, noise: 70 } }[a.slice(3)];
      if (P) { this.commit(() => { Object.assign(d, P); this.world.objChanged("vol"); }); this.save(); this.renderProps(); this.refreshBake(); } return;
    }
    if (a.indexOf("lt-") === 0 && d) { this.commit(() => { d.type = a.slice(3); this.world.objChanged("light"); }); this.save(); this.renderProps(); this.giz.attach(this.sel); return; }
    if (!s || !d) return;
    if (a === "del") { this.commit(() => { if (s.kind === "struct") this.world.remove(s.id); else this.world.removeObj(s.kind, s.id); }); this.select(null); this.save(); this.refreshInfo(); }
    else if (a === "dup") {
      const c = JSON.parse(JSON.stringify(d)); c.id = uid(); let ns = null;
      this.commit(() => {
        if (s.kind === "struct") { const n = new THREE.Vector3(1, 0, 0); c.o = [c.o[0] + 1, c.o[1], c.o[2] + 1]; delete c.tx; this.world.add(c); ns = { kind: "struct", id: c.id }; }
        else { c.p = [c.p[0] + 1, c.p[1], c.p[2] + 1]; this.world.addObj(s.kind, c); ns = { kind: s.kind, id: c.id }; }
      });
      this.save(); this.select(ns); this.refreshInfo();
    }
  }
  // ---------- Backen ----------
  async bake() {
    if (this.baking) { this.baking.cancel = true; return; }
    this.select(null);
    const go = this.$("#rv-bgo"), pr = this.$("#rv-bprog"), t0 = performance.now();
    const job = this.baking = { cancel: false };
    go.textContent = t("kStop"); pr.hidden = false;
    const prog = (k, msg) => { pr.firstChild.style.width = (k * 100).toFixed(1) + "%"; pr.lastChild.textContent = msg || t("kProg").replace("{p}", Math.round(k * 100)); };
    try {
      const B = await bakeMap(this.world, this.engine, Object.assign({}, BAKE_Q[this.bq] || BAKE_Q.mid, { bleed: this.bs.bleed }), prog, job);
      if (B && !job.cancel) {
        B.lsig = lightSig(this.world.map); this.world.map.bake = B; await this.world.applyBake(); this.saveBake(); this.save();
        this.toast(t("kDone").replace("{s}", ((performance.now() - t0) / 1000).toFixed(1)));
      }
    } catch (err) { console.error(err); this.toast("Backen fehlgeschlagen: " + (err && err.message || err)); }
    this.baking = null; go.textContent = t("kGo"); pr.hidden = true; this.refreshBake(); this.world.setLightMode("editor");
  }
  // ---------- Schleife ----------
  update(dt) {
    const c = this.cam, k = this.keys, sp = c.dist * 1.1 * dt * (k.ShiftLeft || k.ShiftRight ? 2.5 : 1);
    const f = new THREE.Vector3(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
    if (k.KeyW) { c.tx += f.x * sp; c.tz += f.z * sp; } if (k.KeyS) { c.tx -= f.x * sp; c.tz -= f.z * sp; }
    if (k.KeyD) { c.tx += r.x * sp; c.tz += r.z * sp; } if (k.KeyA) { c.tx -= r.x * sp; c.tz -= r.z * sp; }
    const cam = this.engine.camera, cp = Math.cos(c.pitch);
    cam.position.set(c.tx + Math.sin(c.yaw) * cp * c.dist, c.ty + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.yaw) * cp * c.dist);
    const gy = this.world.terrain.heightAt(cam.position.x, cam.position.z); if (cam.position.y < gy + 0.3) cam.position.y = gy + 0.3;
    cam.lookAt(c.tx, c.ty, c.tz);
    this.brushTick(dt);
    if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
    this.engine.focus(new THREE.Vector3(c.tx, c.ty, c.tz));
    if (this.sel && this.giz.tc.dragging) this.refreshSel();
    this.saveT = (this.saveT || 0) + dt; if (this.dirty && this.saveT > 1.5 && !this.painting && !this.giz.tc.dragging) { this.saveT = 0; this.save(); this.refreshBake(); }
  }
  dispose() {
    this.save();
    if (this.baking) this.baking.cancel = true;
    const cv = this.cv;
    cv.removeEventListener("pointerdown", this.h.down); window.removeEventListener("pointermove", this.h.move); window.removeEventListener("pointerup", this.h.up);
    cv.removeEventListener("wheel", this.h.wheel); cv.removeEventListener("contextmenu", this.h.ctx);
    window.removeEventListener("keyup", this.h.kup); window.removeEventListener("blur", this.h.blur);
    this.giz.dispose(); this.clearPreview(); this.engine.scene.remove(this.helpers);
    this.helpers.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.world.onChange = null; this.world.helpers.visible = false; this.root.remove();
  }
}
function capGeo(pr, off) {
  const a = [], P = pr.pts.map((p) => pr.at(p[0], p[1], off));
  for (let i = 1; i < P.length - 1; i++) a.push(P[0].x, P[0].y, P[0].z, P[i].x, P[i].y, P[i].z, P[i + 1].x, P[i + 1].y, P[i + 1].z);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); return g;
}
function loopGeo(pr, off) {
  const a = []; pr.pts.concat([pr.pts[0]]).forEach((p) => { const P = pr.at(p[0], p[1], off); a.push(P.x, P.y, P.z); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3)); return g;
}
function fmtM(v) { return (Math.round(v * 100) / 100).toFixed(2).replace(".", RIV.lang === "de" ? "," : "."); }
function fmtClock(h) { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.floor((h - H) * 60); return (H < 10 ? "0" : "") + H + ":" + (M < 10 ? "0" : "") + M; }
function fmtV(v, st) { const d = st >= 1 ? 0 : st >= 0.1 ? 1 : 2; return (+v).toFixed(d).replace(".", RIV.lang === "de" ? "," : "."); }

// ---------- Pinsel: Gelände, Boden (aus PolyRunner v0.28; Schichten Gras, Erde, Asphalt, Pfütze) ----------
Editor.prototype.renderBrush = function () {
  const s = this.bs, T = (k) => t(k), box = this.$("#rv-brush"); if (!box || !BRUSH[this.tool]) return;
  const seg = (k, opts, cur) => '<div class="rv-seg rv-bseg">' + opts.map((o) => '<button data-bseg="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '">' + o[1] + "</button>").join("") + "</div>";
  const sl = (k, lab, a, b, st, v, u) => '<label class="rv-bl"><span>' + lab + '</span><em id="rv-bv-' + k + '">' + fmtV(v, st) + (u || "") + '</em></label><input type="range" data-bk="' + k + '" data-u="' + (u || "") + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + v + '">';
  let h = "";
  if (this.tool === "terrain") {
    h = "<h3>" + T("tTerrain") + "</h3>" + seg("tmode", [["raise", T("bRaise")], ["lower", T("bLower")], ["smooth", T("bSmooth")], ["flatten", T("bFlatten")], ["noise", T("bNoise")], ["erode", T("bErode")]], s.tmode) +
      sl("tr", T("bRadius"), 0.5, 40, 0.1, s.tr, " m") + sl("ts", T("bStrength"), 0.05, 2, 0.05, s.ts) + (s.tmode === "erode" ? "<p>" + T("hErode") + "</p>" : "");
  } else if (this.tool === "veg") {
    const sel = s.vtypes.split(","), W = this.world;
    h = "<h3>" + T("tVeg") + "</h3>" + seg("vmode", [["paint", T("vPaint")], ["erase", T("vErase")]], s.vmode) + (W.terrain.active ? "" : '<p class="rv-warnt">' + T("vNoTerr") + "</p>") +
      '<label class="rv-bl"><span>' + T("vTypes") + '</span></label><div class="rv-layers">' + Object.keys(VEG).map((k) => '<button data-vt="' + k + '" aria-pressed="' + (sel.indexOf(k) >= 0) + '"><i style="background:' + VEGC[k] + '"></i>' + (RIV.lang === "en" ? VEG[k].n.en : VEG[k].n.de) + "</button>").join("") + "</div>" +
      sl("vr", T("bRadius"), 0.5, 20, 0.1, s.vr, " m") + sl("vdens", T("vDens"), 0.5, 20, 0.5, s.vdens, " /m²") + sl("vsmin", T("vSmin"), 0.3, 2.5, 0.05, s.vsmin, "×") + sl("vsmax", T("vSmax"), 0.3, 2.5, 0.05, s.vsmax, "×") +
      sl("vgap", T("vGap"), 0.5, 2, 0.05, s.vgap, "×") + sl("vslmin", T("vSlMin"), 0, 90, 1, s.vslmin, "°") + sl("vslmax", T("vSlMax"), 0, 90, 1, s.vslmax, "°") +
      '<p class="rv-dim">' + T("vCount").replace("{n}", W.veg.count()) + "</p>";
  } else if (this.tool === "tex") {
    const L = [[0, T("lGrass")], [1, T("lDirt")], [2, T("lAsphalt")], [3, T("lPuddle")], [4, T("lClear")]];
    h = "<h3>" + T("tTex") + '</h3><div class="rv-layers">' + L.map((o) => '<button data-bseg="layer" data-v="' + o[0] + '" aria-pressed="' + (s.layer === o[0]) + '"><i style="background:' + (o[0] < 4 ? TLAYERS[o[0]].c : "#B9B4A9") + '"></i>' + o[1] + "</button>").join("") + "</div>" +
      (s.layer === 3 ? '<p class="rv-dim">' + T("hPuddle") + "</p>" : "") +
      '<label class="rv-bl"><span>' + T("bTgt") + "</span></label>" + seg("ptgt", [["all", T("bTgtAll")], ["ground", T("bTgtGround")], ["struct", T("bTgtStruct")]], s.ptgt) +
      sl("pr", T("bRadius"), 0.3, 25, 0.1, s.pr, " m") + sl("ps", T("bStrength"), 0.05, 1, 0.05, s.ps) + sl("ph", T("bHard"), 0, 0.95, 0.05, s.ph) +
      sl("psmin", T("bSlMin"), 0, 90, 1, s.psmin, "°") + sl("psmax", T("bSlMax"), 0, 90, 1, s.psmax, "°");
  }
  box.innerHTML = h;
};
Editor.prototype.brushInput = function (e) {
  const el2 = e.target, k = el2.getAttribute && el2.getAttribute("data-bk"); if (!k) return;
  const v = +el2.value, out = this.$("#rv-bv-" + k);
  this.bs[k] = v; if (out) out.textContent = fmtV(v, +el2.step) + (el2.getAttribute("data-u") || "");
  this.saveUI();
};
Editor.prototype.brushHit = function (e) {
  const r = this.rayOf(e), w = this.world;
  const h = this.tool === "terrain" || this.tool === "veg" ? w.groundRay(r.origin, r.direction, 3000) : w.ray(r.origin, r.direction, 3000, false);
  if (!h) return null;
  const onGround = h.object === w.terrain.group, n = h.face ? (h.terrain || onGround ? h.face.normal.clone() : h.face.normal.clone().transformDirection(h.object.matrixWorld)) : new THREE.Vector3(0, 1, 0);
  return { point: h.point.clone(), n: n, ground: onGround };
};
Editor.prototype.brushApply = function (h, dt) {
  const s = this.bs, w = this.world, T = w.terrain, P = h.point, shift = !!(this.keys.ShiftLeft || this.keys.ShiftRight || (this.lastE && this.lastE.shiftKey));
  dt = Math.min(dt, 0.05);
  if (this.tool === "terrain") {
    w.terrainOn();
    let mode = s.tmode; if (shift) mode = mode === "raise" ? "lower" : mode === "lower" ? "raise" : mode;
    const box = mode === "erode" ? T.erode(P.x, P.z, s.tr, s.ts, dt, Math.random) : T.sculpt(mode, P.x, P.z, s.tr, s.ts, dt, this.flatY);
    if (box) w.terrainChanged(box);
  } else if (this.tool === "veg") {
    const R = s.vr; if (s.vmode === "erase" || shift) { if (w.veg.erase(P.x, P.z, R)) w.veg.refresh(false); }
    else w.veg.paint({ types: s.vtypes.split(","), dens: s.vdens, smin: s.vsmin, smax: s.vsmax, slMin: Math.min(s.vslmin, s.vslmax), slMax: Math.max(s.vslmin, s.vslmax), gap: s.vgap }, P.x, P.z, R, dt);
  } else if (this.tool === "tex") {
    const layer = s.layer === 4 ? -1 : shift ? (s.layer === 3 ? -4 : -1) : s.layer, smin = Math.min(s.psmin, s.psmax), smax = Math.max(s.psmin, s.psmax);
    if (s.ptgt !== "struct" && (T.active || (layer >= 0 && Math.abs(P.y) <= s.pr))) {
      w.terrainOn(); const box = T.paintAt(layer, P.x, P.z, s.pr, s.ps, dt, s.ph, layer === 3 ? 0 : smin, layer === 3 ? Math.min(smax, 25) : smax, P.y); T.rebuild(box[0], box[1], box[2], box[3]);
    }
    if (s.ptgt !== "ground") w.paintStructs(layer, P, s.pr, s.ps, dt, s.ph, smin, smax);
  }
  this.dirty = true;
};
Editor.prototype.brushTick = function (dt) {
  if (!BRUSH[this.tool]) { if (this.ring) this.ring.visible = false; return; }
  if (!this.ring) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(97 * 3), 3));
    this.ring = new THREE.Line(g, this.lineAcc); this.ring.renderOrder = 22; this.ring.frustumCulled = false; this.helpers.add(this.ring);
  }
  this.cursor.visible = false; this.hoverLines.visible = false;
  const e = this.lastE, h = e && !this.drag ? this.brushHit(e) : null;
  this.ring.visible = !!h; if (!h) return;
  const r = this.bs[BRUSH[this.tool].r], a = this.ring.geometry.attributes.position, T = this.world.terrain, n = h.n;
  if (h.ground) for (let i = 0; i <= 96; i++) { const an = i / 96 * Math.PI * 2, x = h.point.x + Math.cos(an) * r, z = h.point.z + Math.sin(an) * r; a.setXYZ(i, x, T.heightAt(x, z) + 0.05, z); }
  else {
    const u = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(n).normalize() : new THREE.Vector3(1, 0, 0).cross(n).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    for (let i = 0; i <= 96; i++) { const an = i / 96 * Math.PI * 2, q = h.point.clone().addScaledVector(n, 0.03).addScaledVector(u, Math.cos(an) * r).addScaledVector(v, Math.sin(an) * r); a.setXYZ(i, q.x, q.y, q.z); }
  }
  a.needsUpdate = true;
  if (this.painting) this.brushApply(h, dt);
};

window.RV_EDCSS = (window.RV_EDCSS || "") + `
.rv-ed{position:absolute;inset:0}
.rv-brand{position:absolute;left:14px;top:12px;font:800 15px var(--f-display,system-ui,sans-serif);letter-spacing:.04em;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.35);pointer-events:none!important}.rv-brand b{color:#E2621B;font-weight:800}
.rv-brand span{font:600 12px var(--f-body,system-ui,sans-serif);letter-spacing:0;opacity:.8}
.rv-ib{width:40px;height:40px;padding:0!important;display:flex;align-items:center;justify-content:center}
.rv-root svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:square;display:block}
.rv-tools{position:absolute;left:14px;top:46px;display:flex;flex-direction:column;gap:4px}.rv-sep{height:8px;display:block}
.rv-right{position:absolute;right:14px;top:12px;display:flex;gap:4px}.rv-warn{border-color:#E8C547!important;color:#E8C547!important}
.rv-tb{height:40px;display:flex;align-items:center;gap:7px;padding:0 13px!important;font-size:13px!important}
.rv-pop{position:absolute;right:14px;top:58px;width:260px;background:rgba(20,21,24,.95);border:1px solid #3A3D42;padding:12px;z-index:4}.rv-popw{width:330px}
.rv-pop[hidden]{display:none}.rv-pop label{display:flex;justify-content:space-between;color:#A9ACB2;font-weight:600;margin:8px 0 3px}.rv-pop em{color:#ECEAE4}.rv-pop p{color:#A9ACB2;margin:8px 0 0;line-height:1.4;font-size:12px}
.rv-prog{position:relative;height:22px;background:#1B1C1F;border:1px solid #3A3D42}.rv-prog i{position:absolute;left:0;top:0;bottom:0;background:#E2621B;width:0}.rv-prog span{position:relative;display:block;text-align:center;line-height:20px;font-weight:700;font-size:12px}.rv-prog[hidden]{display:none}
.rv-brush,.rv-props{position:absolute;right:14px;top:58px;width:270px;max-height:calc(100% - 120px);overflow-y:auto;background:rgba(20,21,24,.94);border:1px solid #3A3D42;padding:12px;color:#ECEAE4;scrollbar-width:thin}.rv-brush[hidden],.rv-props[hidden]{display:none}
.rv-brush h3,.rv-props h3{margin:0 0 8px;font-size:14px}.rv-brush p,.rv-props p{color:#A9ACB2;font-size:12px;line-height:1.4;margin:6px 0}
.rv-bl{display:flex;justify-content:space-between;align-items:center;color:#A9ACB2;font-weight:600;margin:9px 0 3px}.rv-bl em{color:#ECEAE4}.rv-pcol input{width:46px;height:24px;padding:0;border:1px solid #44474D;background:none}
.rv-xyz{display:flex;gap:3px}.rv-xyz input{padding:5px 5px!important;font-size:12px!important}
.rv-gm{margin-top:12px}.rv-bseg button{font-size:11px!important;padding:6px 7px!important}
.rv-layers{display:flex;flex-direction:column;gap:3px}.rv-layers button{display:flex;align-items:center;gap:8px;text-align:left}.rv-layers i{width:14px;height:14px;display:inline-block;border:1px solid rgba(0,0,0,.4)}
.rv-ctx{position:absolute;left:50%;top:12px;transform:translateX(-50%);display:flex;gap:4px;align-items:center;padding:4px;background:rgba(20,21,24,.7);border:1px solid #2E3035}
.rv-ctx[hidden]{display:none}.rv-rot{padding:0 10px 0 8px;color:#C6C5B9;font-weight:600;white-space:nowrap}
.rv-sw{width:30px;height:30px;padding:0!important;border:2px solid rgba(0,0,0,.25)!important;display:block;cursor:pointer}.rv-sw[aria-pressed=true]{outline:2px solid #fff;outline-offset:1px}
.rv-cust{position:relative;background:conic-gradient(#E2621B,#E8C547,#7A9E7E,#5FC2CF,#3F7CAC,#8E6C8A,#C97B84,#E2621B)}.rv-cust input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
.rv-hint{position:absolute;left:66px;bottom:14px;max-width:min(620px,48vw);display:flex;flex-direction:column;gap:3px;color:#ECEAE4;font-size:11.5px;line-height:1.35;text-shadow:0 1px 5px rgba(0,0,0,.6);pointer-events:none!important}
.rv-hint b{font-weight:600}.rv-hint span{opacity:.7}
.rv-dimlab{position:absolute;background:#141518;color:#fff;border-left:3px solid #E2621B;padding:4px 8px;font-weight:700;pointer-events:none!important;white-space:pre}.rv-dimlab[hidden]{display:none}
`;
