// ===== animed.js · Animations-Editor (seit v0.22): alle Animationen ansehen und die Körperhaltung je Animation einstellen =====
// Vorschau: Laufband (Stehen, Gehen, Laufen, Sprinten, Ducken) oder Prüfstrecke (eigene kleine Welt mit Stämmen, Stufen, Treppen, Kasten, Wand, Kante),
// auf der ein Bot die gewählte Animation in Schleife vorführt – mit derselben Bewegung (move.js) und Animation (runner.js) wie im Testlauf.
// Einstellbar je Animation: Vorneigung, Hüfthöhe und je Körperteil eine Zusatz-Drehung (vor/zurück, drehen, seitlich), Paare gespiegelt.
// Dazu die allgemeinen Animations-Faktoren (wie im Tweaker). Gespeichert unter KEYS.pose, Export PolyRunner_Animationen.json → Claude macht es zum Standard.
// Seit v0.25 Zeitleiste mit Keyframes je Animation (runner.js AKEYS): Spur wählen (ganzer Körper oder Körperteil), an jeder Stelle der Animation
// Keyframes setzen, verschieben, löschen; Werte je Keyframe. Klick in die Zeitleiste springt an die Stelle (die Vorführung wird bis dahin
// durchgerechnet), bei Pause zeigt die Figur Änderungen sofort. Gespeichert unter KEYS.akeys, im Export als „keys“.
import * as THREE from "three";
import { t, addTexts, L2, el, esc, store, KEYS, clamp, damp, download, PRU } from "pru/core.js";
import { Runner, ANIM, ANIM_DEF, POSE, POSE_DEF, POSE_PARTS, setPose, clonePose, AKEYS, KEYS_DEF, KEY_TIME, setKeys, cloneKeys, evalTrack } from "pru/runner.js";
import { Mover, ScaledWorld, TUNE } from "pru/move.js";
import { loadTune, saveTune, kOf, TW } from "pru/tweak.js";
import { Figur, loadFigur, cloneLook } from "pru/figur.js";
import { RIG_JOINTS } from "pru/rig.js";
import { World } from "pru/world.js";
import { charCSS } from "pru/chared.js";

addTexts({
  aTitle: L2("Animationen", "Animations"), aHint: L2("Linke Maus: drehen · Rad: zoomen · Leertaste: Pause · ← → ein Bild zurück/vor · bei Pause Gelenkpunkte ziehen (Umschalt = um die Längsachse drehen) · Esc: zurück", "Left mouse: orbit · wheel: zoom · Space: pause · ← → one frame back/forward · when paused drag joint points (Shift = twist) · Esc: back"),
  aJoint: L2("Gelenke direkt: Pause, dann einen Gelenkpunkt an der Figur ziehen. Die Punkte sind die Drehpunkte aus dem Rig (Charakter-Editor → Rig), die Linien die Körperteile. Ziehen dreht das Körperteil, das am Punkt beginnt (am Knie also den Unterschenkel), und setzt den Keyframe an der Stelle des Abspielkopfs. Umschalt + ziehen dreht es um sich selbst.", "Joints directly: pause, then drag a joint point on the figure. The points are the pivots from the rig (character editor → Rig), the lines are the body parts. Dragging turns the body part that starts at the point (at the knee: the shin) and sets the keyframe at the playhead. Shift + drag twists it."),
  aNotActive: L2("„{n}“ läuft an dieser Stelle nicht (Stärke 0 %) – erst „Zur Animation springen“.", "“{n}” isn't running here (strength 0 %) – use “Jump to the animation” first."),
  aOff: L2("„{n}“ läuft an dieser Stelle nicht (Stärke 0 %). Keyframes wirken nur dort, wo die Animation läuft.", "“{n}” isn't running at this spot (strength 0 %). Keyframes only work where the animation runs."),
  aDummyRig: L2("Der Dummy hat eigene, vereinfachte Maße. Die Gelenkpunkte genau wie im Rig gibt es mit Figur „Charakter“ (unten links).", "The dummy has its own simplified proportions. Joint points exactly as in the rig: figure “Character” (bottom left)."),
  aGoAnim: L2("Zur Animation springen", "Jump to the animation"), aGoFail: L2("In der Vorführung nicht gefunden – „Neu starten“ und abspielen.", "Not found in the demo – “Restart” and play."),
  aStr: L2("Stärke {p} %", "Strength {p} %"), aWith: L2("gleichzeitig: ", "at the same time: "),
  aTlHelp: L2("Zeit (oben rechts) = wo die Animation gerade steht. Stärke = wie stark sie gerade wirkt: Keyframes wirken nur mit dieser Stärke, bei 0 % gar nicht. Andere Animationen, die gleichzeitig laufen, mischen sich dazu.", "Time (top right) = where the animation is right now. Strength = how strongly it acts right now: keyframes only act with this strength, at 0 % not at all. Other animations running at the same time are mixed in."),
  aBack: L2("Zurück", "Back"), aExport: L2("Exportieren", "Export"), aImport: L2("Importieren …", "Import …"), aBad: L2("Das sind keine PolyRunner-Animationen.", "These are not PolyRunner animations."),
  aLoaded: L2("Animationen geladen", "Animations loaded"), aActive: L2("Stärke von „{n}“: {p} %", "Strength of “{n}”: {p} %"),
  aPose: L2("Haltung", "Posture"), aLean: L2("Vorneigung ganzer Körper", "Forward lean, whole body"), aHip: L2("Hüfthöhe", "Hip height"), aPart: L2("Körperteil", "Body part"),
  aX: L2("vor / zurück", "forward / back"), aY: L2("drehen", "twist"), aZ: L2("seitlich", "sideways"), aPair: L2("Paare: links eingestellt, rechts gespiegelt", "Pairs: set on the left, mirrored on the right"),
  aResetOne: L2("Diese Animation zurücksetzen", "Reset this animation"), aResetAll: L2("Alles auf Standard", "Everything to default"), aResetQ: L2("Alle Haltungen und Faktoren auf Standard zurücksetzen?", "Reset all postures and factors to default?"),
  aGeneral: L2("Allgemein (alle Animationen)", "General (all animations)"), aSlow: L2("Tempo", "Speed"), aFig: L2("Figur", "Figure"), aDummy: L2("Dummy", "Dummy"), aChar: L2("Charakter", "Character"),
  aRestart: L2("Neu starten", "Restart"), aPause: L2("Pause", "Pause"), aChanged: L2("geändert", "changed"),
  aNote: L2("Exportierte Animationen (.json, mit Grundhaltungen, Keyframes und Faktoren) an Claude schicken, dann werden sie der Standard im Spiel. Im Testlauf gelten sie sofort.", "Send exported animations (.json, with base postures, keyframes and factors) to Claude, then they become the game's default. They apply in the test run right away."),
  ag_loco: L2("Laufen", "Locomotion"), ag_terrain: L2("Gelände", "Terrain"), ag_air: L2("Luft", "Air"), ag_parkour: L2("Parkour", "Parkour"),
  an_idle: L2("Stehen", "Stand"), an_walk: L2("Gehen", "Walk"), an_run: L2("Laufen", "Run"), an_sprint: L2("Sprinten", "Sprint"), an_crouch: L2("Ducken", "Crouch"),
  an_rough: L2("Korrekturschritte", "Correction steps"), an_stairsUp: L2("Treppe hoch", "Stairs up"), an_stairsDown: L2("Treppe runter", "Stairs down"), an_hop: L2("Mini-Hüpfer", "Mini hop"), an_swing: L2("Schwung-Klettern", "Swing vault"), an_flank: L2("Mauer-Flanke", "Wall side vault"),
  an_jump: L2("Sprung", "Jump"), an_fall: L2("Fallen", "Fall"), an_land: L2("Landen", "Landing"), an_roll: L2("Abrollen", "Roll"), an_stun: L2("Stolpern", "Stumble"),
  an_slide: L2("Slide", "Slide"), an_getup: L2("Aufstehen", "Get up"), an_wallrun: L2("Wallrun", "Wallrun"), an_climb: L2("Wand hoch", "Wall climb"), an_hang: L2("Hängen", "Hang"),
  an_pullup: L2("Hochziehen", "Pull up"), an_hangSwing: L2("Schwingen (frei hängen)", "Swing (free hang)"), an_hangTurn: L2("Umdrehen an der Kante", "Turn at the ledge"), an_pullover: L2("Hochziehen über Mauer", "Pull over wall"), an_vaultHands: L2("Überklettern (Hände)", "Vault (hands)"), an_vaultStep: L2("Aufsteigen (Fuß)", "Step up (foot)"),
  ap_hips: L2("Becken", "Pelvis"), ap_spine: L2("Bauch", "Belly"), ap_chest: L2("Brust", "Chest"), ap_neck: L2("Hals", "Neck"), ap_head: L2("Kopf", "Head"),
  ap_shoulder: L2("Schultern", "Shoulders"), ap_uarm: L2("Oberarme", "Upper arms"), ap_larm: L2("Unterarme", "Forearms"), ap_hand: L2("Hände", "Hands"),
  ap_uleg: L2("Oberschenkel", "Thighs"), ap_lleg: L2("Unterschenkel", "Shins"), ap_foot: L2("Füße", "Feet"),
  aTl: L2("Zeitleiste", "Timeline"), aTrack: L2("Spur", "Track"), aBody: L2("Ganzer Körper", "Whole body"), aKeySet: L2("Keyframe setzen (K)", "Set keyframe (K)"), aKeyDel: L2("Löschen (Entf)", "Delete (Del)"),
  aKeyPrev: L2("◀ Keyframe", "◀ Keyframe"), aKeyNext: L2("Keyframe ▶", "Keyframe ▶"), aStep: L2("Bild ▶", "Frame ▶"), aStepB: L2("◀ Bild", "◀ Frame"), aKeyNone: L2("Läuft gerade: Pause drücken (Leertaste) oder in die Zeitleiste klicken. Bei Pause ändern Regler und Gelenkpunkte immer den Keyframe genau an der Stelle des Abspielkopfs (gibt es dort keinen, entsteht er). Rauten lassen sich ziehen.", "Playing: press pause (Space) or click the timeline. While paused, sliders and joint points always change the keyframe exactly at the playhead (if there is none, one is created). Diamonds can be dragged."),
  aKeyHere: L2("Noch kein Keyframe bei {p} % – ein Regler legt ihn hier an", "No keyframe at {p} % yet – a slider creates it here"),
  aKeyAt: L2("Keyframe bei {p} %", "Keyframe at {p} %"), aInactive: L2("nicht aktiv", "not active"), aTrackClear: L2("Alle Keyframes dieser Spur löschen", "Delete all keyframes on this track"),
  aGait: L2("Gangzyklus: ohne eigene rechte Spur läuft rechts dasselbe einen halben Schritt später, gespiegelt.", "Gait cycle: without its own right track, the right side does the same half a step later, mirrored."),
  aSideOwn: L2("Rechts eigene Spur", "Own track for the right"), aSideL: L2("Links", "Left"), aSideR: L2("Rechts", "Right"), aSideMir: L2("Rechts = Spiegelbild von links", "Right = mirror of left"),
  aCyc: L2("Schleife", "Loop"), aOnce: L2("einmal", "once"), aBase: L2("Grundhaltung (ganze Animation, ohne Zeit)", "Base posture (whole animation, no timing)"),
  aSeeking: L2("springe …", "seeking …"),
  // was 0 … 100 % auf der Zeitleiste bedeuten (seit v0.26.2)
  td_idle: L2("Schleife über 4 s Stehen.", "Loop over 4 s of standing."),
  td_walk: L2("Ein Doppelschritt (beide Füße), dann wieder von vorn.", "One double step (both feet), then from the start again."),
  td_run: L2("Ein Doppelschritt (beide Füße), dann wieder von vorn.", "One double step (both feet), then from the start again."),
  td_sprint: L2("Ein Doppelschritt (beide Füße), dann wieder von vorn.", "One double step (both feet), then from the start again."),
  td_crouch: L2("Ein Doppelschritt geduckt, dann wieder von vorn.", "One crouched double step, then from the start again."),
  td_rough: L2("Ein Doppelschritt in Schleife, solange er über Hindernisse am Boden läuft. Läuft gemischt mit Gehen/Laufen.", "One double step in a loop while running over obstacles on the ground. Mixed with walk/run."),
  td_stairsUp: L2("Ein Doppelschritt in Schleife, solange er Treppe hoch geht – nicht die ganze Treppe. Läuft gemischt mit Gehen/Laufen.", "One double step in a loop while going up stairs – not the whole staircase. Mixed with walk/run."),
  td_stairsDown: L2("Ein Doppelschritt in Schleife, solange er Treppe runter geht – nicht die ganze Treppe. Läuft gemischt mit Gehen/Laufen.", "One double step in a loop while going down stairs – not the whole staircase. Mixed with walk/run."),
  td_hop: L2("0 % = Absprung, 100 % = Landung oben.", "0 % = take-off, 100 % = landing on top."),
  td_swing: L2("0 % = Beginn, 100 % = Ende der Bewegung.", "0 % = start, 100 % = end of the movement."),
  td_flank: L2("0 % = Beginn, 100 % = Ende der Bewegung.", "0 % = start, 100 % = end of the movement."),
  td_jump: L2("0 % = Absprung, 100 % = höchster Punkt. Danach übernimmt „Fallen“.", "0 % = take-off, 100 % = highest point. Then “Fall” takes over."),
  td_fall: L2("0 % = Beginn des Fallens, 100 % = nach 1 s Fall. Kurze Stürze erreichen 100 % nie.", "0 % = start of the fall, 100 % = after 1 s of falling. Short falls never reach 100 %."),
  td_land: L2("0 % = Aufsetzen, 100 % = wieder aufgerichtet. Die Stärke hängt von der Fallhöhe ab (höchstens 85 %).", "0 % = touch-down, 100 % = upright again. The strength depends on the fall height (at most 85 %)."),
  td_roll: L2("0 % = Beginn, 100 % = Ende der Rolle.", "0 % = start, 100 % = end of the roll."),
  td_stun: L2("0 % = Aufprall, 100 % = wieder bereit.", "0 % = impact, 100 % = ready again."),
  td_slide: L2("0 % = Beginn, 100 % = nach 0,45 s. Danach bleibt die Haltung von 100 %, bis er aufsteht.", "0 % = start, 100 % = after 0.45 s. After that the posture of 100 % stays until he gets up."),
  td_getup: L2("0 % = Beginn, 100 % = steht wieder.", "0 % = start, 100 % = standing again."),
  td_wallrun: L2("Ein Doppelschritt an der Wand, dann wieder von vorn.", "One double step on the wall, then from the start again."),
  td_climb: L2("0 % = erster Schritt an der Wand, 100 % = letzter Schritt.", "0 % = first step on the wall, 100 % = last step."),
  td_hang: L2("Schleife über 3 s Hängen. Hangeln schiebt die Zeit weiter.", "Loop over 3 s of hanging. Shimmying moves the time on."),
  td_hangTurn: L2("0 % = schaut zur Wand, 100 % = ganz umgedreht.", "0 % = facing the wall, 100 % = fully turned round."),
  td_hangSwing: L2("Ein Pendelschwung in Schleife, 0 % = vorderster Punkt.", "One swing in a loop, 0 % = front-most point."),
  td_pullup: L2("0 % = Beginn, 100 % = Ende der Bewegung.", "0 % = start, 100 % = end of the movement."),
  td_pullover: L2("0 % = Beginn, 100 % = Ende der Bewegung.", "0 % = start, 100 % = end of the movement."),
  td_vaultHands: L2("0 % = Beginn, 100 % = Ende der Bewegung.", "0 % = start, 100 % = end of the movement."),
  td_vaultStep: L2("0 % = Beginn, 100 % = Ende der Bewegung.", "0 % = start, 100 % = end of the movement."),
  af_stride: L2("Schrittlänge", "Stride length"), af_lift: L2("Fuß anheben", "Foot lift"), af_bob: L2("Auf und Ab", "Bounce"), af_lean: L2("Vorneigung (Laufen)", "Lean (running)"), af_roll: L2("Kurvenlage", "Banking"),
  af_arms: L2("Armschwung", "Arm swing"), af_elbow: L2("Ellbogen beugen", "Elbow bend"), af_sway: L2("Hüftschwung", "Hip sway"), af_twist: L2("Oberkörper zum Blick", "Torso to view"), af_spring: L2("Gelenk-Tempo", "Joint speed"), af_damp: L2("Gelenk-Dämpfung", "Joint damping")
});

const GROUPS = { loco: ["idle", "walk", "run", "sprint", "crouch"], terrain: ["rough", "stairsUp", "stairsDown", "hop", "swing", "flank"], air: ["jump", "fall", "land", "roll", "stun"], parkour: ["slide", "getup", "wallrun", "climb", "hang", "hangTurn", "hangSwing", "pullup", "pullover", "vaultHands"] };
const FACT = [["stride", 0.6, 1.6], ["lift", 0, 2.5], ["bob", 0, 3], ["lean", 0, 3], ["roll", 0, 2.5], ["arms", 0, 2.5], ["elbow", 0, 2], ["sway", 0, 3], ["twist", 0, 2], ["spring", 0.3, 2], ["damp", 0.3, 1.5]];

// ---------- Prüfstrecke (echte Meter): Bahnen entlang +x ----------
const box = (x0, x1, z0, z1, y0, h) => ({ s: "rect", o: [x0, y0, z1], n: [0, 1, 0], u: [1, 0, 0], pts: [[0, 0], [x1 - x0, 0], [x1 - x0, z1 - z0], [0, z1 - z0]], h: h });
const bar = (x, y, r, z0, z1) => { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return { s: "circle", o: [x, y, z0], n: [0, 0, 1], u: [1, 0, 0], pts: pts, h: z1 - z0 }; };
const log = (x, r, z0, z1, sink) => { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return { s: "circle", o: [x, r * (1 - (sink || 0.35)), z0], n: [0, 0, 1], u: [1, 0, 0], pts: pts, h: z1 - z0 }; };
function course() {
  const S = [], A = (d, c) => { d.c = c || "#9EA1A5"; S.push(d); };
  // Bahn A (z 0): Stämme, kleine Stufen, Kasten bis Knie, Kasten bis Hüfte, Treppe hoch und runter
  [[6, 0.1], [6.42, 0.14], [6.9, 0.17], [7.45, 0.12], [7.9, 0.16], [8.45, 0.13]].forEach(([x, r]) => A(log(x, r, -1.4, 1.4), "#8C7B68"));
  A(box(10, 11, -1.4, 1.4, 0, 0.12)); A(box(11.6, 12.4, -1.4, 1.4, 0, 0.18));
  A(box(14.5, 15.7, -1.4, 1.4, 0, 0.38), "#B0A59A"); A(box(19, 20.6, -1.4, 1.4, 0, 0.74), "#B0A59A");
  for (let i = 0; i < 6; i++) A(box(23 + i * 0.3, 27.2, -1.4, 1.4, 0, 0.17 * (i + 1)), "#A8ACB0");
  for (let i = 0; i < 6; i++) A(box(27.2, 29.2 + (5 - i) * 0.3, -1.4, 1.4, 0, 0.17 * (i + 1)), "#A8ACB0");
  // Bahn B (z 7): Sprung auf der Fläche, hoher Block zum Runterfallen (3,6 m), niedriger Block zum Landen (2,4 m)
  A(box(12, 16, 5.6, 8.4, 0, 3.6), "#9AA0A6"); A(box(22, 25, 5.6, 8.4, 0, 2.4), "#9AA0A6");   // seit v0.26.2 2,4 m: Landen läuft mit voller Stärke
  // Bahn C (z 14): Wand für den Wallrun (links), Wand frontal zum Hochlaufen
  A(box(4, 22, 15.2, 15.6, 0, 3.2), "#A3A7AB"); A(box(30, 31, 12.4, 15.6, 0, 5.2), "#A3A7AB");   // seit v0.25 höher: Wand-hoch läuft ganz durch (Keyframes)
  // Bahn D (z 21): Kante zum Greifen (2 m), Kasten 1 m (Hände)
  A(box(9, 11, 19.6, 22.4, 0, 2.0), "#A3A7AB"); A(box(19, 20.4, 19.6, 22.4, 0, 1.0), "#B0A59A");
  // Bahn E (z 28, seit v0.23): dünne Mauern – niedrig (Flanke) und hoch (hängen, drüberziehen)
  A(box(12, 12.08, 26.6, 29.4, 0, 0.84), "#9EA1A5"); A(box(24, 24.18, 26.6, 29.4, 0, 2.0), "#9EA1A5");
  // Bahn F (z 35, seit v0.24): Stange zum Schwingen (2,3 m hoch, 4 cm dick)
  A(bar(12, 2.3, 0.04, 33.6, 36.4), "#7D8389");
  return { format: "polyrunner-map", v: 1, id: "pruefstrecke", name: "Prüfstrecke", sky: { time: 15.2, cycle: false, speed: 1 }, start: null, finish: null, test: null, structs: S };
}
// Kamera-Winkel je Vorführung: Standard schräg von vorn, far = von der anderen Seite, cy = eigener Winkel
const camYaw = (D) => D.cy != null ? D.cy : D.far ? Math.PI - 0.45 : 0.45;
// Gelenkpunkte: Knochen → [Teil, Seite] und Endpunkt (Kind-Knochen oder Punkt im eigenen Knochen)
const BONE_PART = {}; POSE_PARTS.forEach(([p, bn, pair]) => { if (pair) { BONE_PART["Left" + bn] = [p, "L"]; BONE_PART["Right" + bn] = [p, "R"]; } else BONE_PART[bn] = [p, null]; });
const JTIP = {}; Object.keys(BONE_PART).forEach((bn) => {
  const s = bn.startsWith("Left") ? "Left" : bn.startsWith("Right") ? "Right" : "", b = bn.slice(s.length);
  const C = { Hips: "Spine", Spine: "Chest", Chest: "Neck", Neck: "Head", Shoulder: "UpperArm", UpperArm: "LowerArm", LowerArm: "Hand", UpperLeg: "LowerLeg", LowerLeg: "Foot", Foot: "Toes" }[b];
  JTIP[bn] = C ? [(C === "Spine" || C === "Chest" || C === "Neck" || C === "Head" ? "" : s) + C] : [null, b === "Head" ? [0, 0.17, 0.02] : [0, -0.09, 0]];
});
// Name des Drehpunkts wie im Rig-Reiter (Charakter-Editor) – seit v0.26.2 liegen die Punkte genau dort
const RIGNAME = {}; RIG_JOINTS.forEach(([k, de, en]) => { RIGNAME[k.replace(/^Left/, "")] = [de, en]; });
const jointName = (bn) => { const en = PRU.lang === "en", n = RIGNAME[bn.replace(/^(Left|Right)/, "")]; const side = bn.startsWith("Left") ? (en ? " left" : " links") : bn.startsWith("Right") ? (en ? " right" : " rechts") : ""; return (n ? (en ? n[1] : n[0]) : bn) + side; };
const wrapA = (a) => ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
// Vorführung je Animation: Laufband (tm = Tempo in 1,8-m-Einheiten) oder Bahn (z), Start (x, y), Ende x, Tasten
const DEMO = {
  idle: { tm: 0 }, walk: { tm: 1.6 }, run: { tm: "run" }, sprint: { tm: "sprint" }, crouch: { tm: 1.6, crouch: true },
  rough: { z: 0, x: 3, end: 10.2 }, stairsUp: { z: 0, x: 21, end: 25.8 }, stairsDown: { z: 0, x: 25.6, y: 1.03, end: 32.5 },
  hop: { z: 0, x: 12.6, end: 17, lmb: true }, swing: { z: 0, x: 16, end: 21.8, lmb: true },
  jump: { z: 7, x: 0, end: 9, jumpX: 3.2 }, land: { z: 7, x: 22.5, y: 2.4, end: 30 }, fall: { z: 7, x: 12.5, y: 3.6, end: 21 },
  roll: { z: 7, x: 12.5, y: 3.6, end: 22, roll: 0.42 }, stun: { z: 7, x: 12.5, y: 3.6, end: 21 },
  slide: { z: 7, x: -8, end: 9, sprint: true, slideX: -1, hold: 5 }, getup: { z: 7, x: -8, end: 9, sprint: true, slideX: -1, hold: 5 },
  wallrun: { far: 1, z: 14.85, x: 0, end: 23, sprint: true, jumpX: 3.6 }, climb: { far: 1, z: 14, x: 22.5, end: 31, sprint: true, jumpX: 28.6 },
  hang: { far: 1, z: 21, x: 3, end: 12, sprint: false, jumpX: 7.9, pullT: 3.3 }, pullup: { far: 1, z: 21, x: 3, end: 12, jumpX: 7.9, pullT: 0.9 },
  vaultHands: { far: 1, z: 21, x: 13.5, end: 22, jumpX: 18.1 },
  flank: { z: 28.2, x: 6, end: 16.5, lmb: true },
  hangTurn: { cy: -2.2, z: 21, x: 3, end: 16, jumpX: 7.9, turn: 1 }, hangSwing: { z: 35, x: 5, end: 22, jumpX: 10.35, pump: 1 }, pullover: { far: 1, z: 28, x: 18, end: 28, jumpX: 22.9, pullT: 0.9 }
};

export class AnimEd {
  constructor(app) {
    this.app = app; this.engine = app.engine; this.cv = app.engine.renderer.domElement;
    charCSS();
    if (!document.getElementById("pru-css-anim")) { const s = document.createElement("style"); s.id = "pru-css-anim"; s.textContent = CSS; document.head.appendChild(s); }
    app.world.group.visible = false; this.markVis = Object.values(app.world.markers).map((m) => { const v = m.visible; m.visible = false; return [m, v]; });
    this.envOld = Object.assign({}, this.engine.env); this.engine.setEnv({ time: 15.2, cycle: false });
    loadTune(); setPose(store.get(KEYS.pose, null) || POSE_DEF);
    const u = store.get(KEYS.ui, {}) || {};
    this.sel = u.anSel && DEMO[u.anSel] ? u.anSel : "sprint"; this.part = u.anPart || "spine"; this.side = "L"; this.kSel = null; this.slow = 1; this.paused = false; this.figMode = u.fig === "dummy" ? "dummy" : "char";
    // far: Kamera von der anderen Seite (sonst steht die Wand im Bild)
    this.cam = { yaw: camYaw(DEMO[this.sel]), pitch: 0.1, dist: 3.3 }; this.camT = Object.assign({}, this.cam); this.camP = null;
    // eigene kleine Welt
    this.mw = new World(this.engine); this.mw.load(course()); Object.values(this.mw.markers).forEach((m) => { m.visible = false; });
    this.k = kOf(); this.sw = new ScaledWorld(this.mw, this.k);
    this.rg = new THREE.Group(); this.rg.scale.setScalar(this.k); this.engine.scene.add(this.rg);
    this.runner = new Runner(this.engine.scene); this.runner.world = this.sw; this.runner.ws = this.k; this.rg.add(this.runner.root);
    this.mover = new Mover(this.sw); this.wind = new THREE.Vector3(); this.inp = { wish: new THREE.Vector3(), jump: false, crouch: false, crouchHeld: false, sprint: false, slide: null, slideHeld: false, lmb: false };
    this.tm = { mode: "idle", speed: 0, acc: 0, lat: 0, land: 0, moveRel: 0, turning: false, back: false, jumpId: 0, jumpBoth: false, twist: 0, vy: 0, airT: 0, up: 0, down: 0, rough: 0 };
    this.buildUI(); this.bind();
    this.restart();
    loadFigur().then((d) => { if (this.dead) return; this.fig = new Figur(this.engine.scene, d, cloneLook(store.get(KEYS.char, null))); this.fig.root.scale.setScalar(TW.size / 1.4); this.syncFig(); }).catch(() => {});
    this.syncFig();
  }
  syncFig() { const c = this.figMode === "char" && !!this.fig; this.runner.setVisible(!c); if (this.fig) this.fig.setVisible(c); this.runner.setBody(c ? this.fig.runnerBody() : null); }
  saveUI() { const u = store.get(KEYS.ui, {}) || {}; u.anSel = this.sel; u.anPart = this.part; u.fig = this.figMode; store.set(KEYS.ui, u); }
  // ---------- Oberfläche ----------
  buildUI() {
    this.root = el("div", "pru-ce pru-ae",
      '<div class="pru-brand">POLY<b>RUNNER</b><span>' + t("aTitle") + "</span></div>" +
      '<div class="pru-chint">' + esc(t("aHint")) + "</div>" +
      '<div class="pru-right"><button class="pru-tb" data-a="export">' + t("aExport") + '</button><button class="pru-tb" data-a="import">' + t("aImport") + '</button><button class="pru-tb pru-pri" data-a="back">' + t("aBack") + "</button></div>" +
      '<div class="pru-alist" id="pru-alist"></div>' +
      '<div class="pru-cp"><div class="pru-cbody" id="pru-abody"></div></div>' +
      '<div class="pru-cbl"><b>' + t("aSlow") + '</b><div class="pru-seg" id="pru-aslow"></div><b>' + t("aFig") + '</b><div class="pru-seg" id="pru-afig"></div></div>' +
      '<div class="pru-aact" id="pru-aact"></div>' +
      '<input type="file" accept=".json,application/json" id="pru-afile" hidden>');
    this.app.ui.appendChild(this.root);
    this.$ = (q) => this.root.querySelector(q);
    this.render();
  }
  changed(k) {
    const a = POSE[k], kd = cloneKeys(KEYS_DEF)[k] || null, ka = AKEYS[k] || null;
    return (!!a && JSON.stringify(a) !== JSON.stringify(clonePose(POSE_DEF)[k] || null)) || JSON.stringify(ka) !== JSON.stringify(kd);
  }
  // ---------- Keyframes: Spur der Auswahl ----------
  isGait() { return KEY_TIME[this.sel] === "g"; }
  isPair() { return !!(POSE_PARTS.find((p) => p[0] === this.part) || [])[2]; }
  trackName() { if (this.part === "body") return "body"; return this.part + (this.isPair() && this.side === "R" && this.hasR() ? "R" : ""); }
  hasR() { const A = AKEYS[this.sel]; return !!(A && A.parts[this.part + "R"]); }
  track(create) {
    const k = this.sel, n = this.trackName();
    let A = AKEYS[k]; if (!A) { if (!create) return null; A = AKEYS[k] = { parts: {} }; }
    if (n === "body") { if (!A.body && create) A.body = []; return A.body || null; }
    if (!A.parts[n] && create) A.parts[n] = []; return A.parts[n] || null;
  }
  nVals() { return this.part === "body" ? 2 : 3; }
  cleanKeys() {
    const A = AKEYS[this.sel]; if (!A) return;
    if (A.body && !A.body.length) delete A.body;
    for (const p in A.parts) if (!A.parts[p].length) delete A.parts[p];
    if (!A.body && !Object.keys(A.parts).length) delete AKEYS[this.sel];
  }
  // wirkt die gewählte Animation gerade? (dieselbe Stärke, mit der die Keyframes angewendet werden)
  strength() { return this.runner.kw ? this.runner.kw[this.sel] || 0 : 0; }
  active() { return this.strength() > 0.05; }
  curT() { return this.runner.kt && this.runner.kt[this.sel] != null ? this.runner.kt[this.sel] : 0; }
  saveKeys() { clearTimeout(this.sk); this.sk = setTimeout(() => store.set(KEYS.akeys, cloneKeys(AKEYS)), 200); }
  // Keyframe genau an der Stelle des Abspielkopfs (seit v0.26.1): angesprungene Raute zählt, sonst ±0,4 %; create = sonst neu anlegen (Werte = was dort gerade läuft)
  keyHere(create) {
    const t = this.curT(), tr = Math.round(t * 1000) / 1000; let L = this.track(false);
    if (this.pinK && L && L.indexOf(this.pinK) >= 0 && Math.abs(this.pinT - t) < 1e-6) return this.pinK;
    let K = L ? L.find((q) => Math.abs(q[0] - tr) < 0.004) : null;
    if (K || !create) return K || null;
    L = this.track(true); const v = evalTrack(L, tr, !!KEY_TIME[this.sel], this.nVals());
    K = [tr].concat(v.map((x) => Math.round(x * 10) / 10)); L.push(K); L.sort((a, b) => a[0] - b[0]);
    this.pinK = K; this.pinT = t; return K;
  }
  setKey() {
    if (this.paused && !this.active()) { this.app.toast(t("aNotActive").replace("{n}", t("an_" + this.sel))); return; }
    this.kSel = this.keyHere(true); this.saveKeys(); this.render(); this.preview();
  }
  delKey() {
    const L = this.track(false); if (!L || !this.kSel) return; const i = L.indexOf(this.kSel); if (i >= 0) L.splice(i, 1);
    this.kSel = null; this.cleanKeys(); this.saveKeys(); this.render(); this.preview();
  }
  jumpKey(dir) {
    const L = this.track(false); if (!L || !L.length) return; const t = this.curT(), cyc = !!KEY_TIME[this.sel];
    let K = dir > 0 ? L.find((q) => q[0] > t + 0.002) : L.slice().reverse().find((q) => q[0] < t - 0.002);
    if (!K && cyc) K = dir > 0 ? L[0] : L[L.length - 1];
    if (!K) return; this.kSel = K; this.seek(K[0], K);
  }
  // rechte Seite eigene Spur an/aus: an = Kopie dessen, was rechts gerade läuft (Spiegelbild von links, im Gangzyklus einen halben Zyklus versetzt),
  // dadurch ändert sich beim Einschalten nichts am Bild; aus = rechte Spur löschen
  setOwnR(on, quiet) {
    const A = AKEYS[this.sel] || (AKEYS[this.sel] = { parts: {} }), p = this.part, g = this.isGait();
    if (on) {
      const L = A.parts[p] || []; let R = L.map((q) => [g ? Math.round(((q[0] + 0.5) % 1) * 1000) / 1000 : q[0], q[1], -q[2], -q[3]]).sort((a, b) => a[0] - b[0]);
      if (!R.length) R = [[Math.round(this.curT() * 1000) / 1000, 0, 0, 0]];   // leere Spur würde sofort verworfen: ein neutraler Keyframe hält sie
      A.parts[p + "R"] = R; this.side = "R";
    }
    else { delete A.parts[p + "R"]; this.side = "L"; }
    this.kSel = null; this.cleanKeys(); this.saveKeys(); if (!quiet) { this.render(); this.preview(); }
  }
  // Vorschau bei Pause: Keyframes neu auf die stehende Figur legen
  preview() {
    if (!this.paused) return;
    this.runner.applyKeys(true); this.runner.root.updateMatrixWorld(true);
    if (this.fig && this.figMode === "char") { this.fig.follow(this.runner, this.k); this.fig.simulate(1 / 240, this.wind); }
  }
  tlHTML() {
    const A = AKEYS[this.sel], L = this.track(false) || [], all = [];
    if (A) { if (A.body) A.body.forEach((q) => all.push(q[0])); for (const p in A.parts) A.parts[p].forEach((q) => all.push(q[0])); }
    return '<div class="pru-tlbar"></div>' + all.map((t) => '<s style="left:' + (t * 100).toFixed(2) + '%"></s>').join("") +
      L.map((q, i) => '<i data-ki="' + i + '" class="' + (q === this.kSel ? "on" : "") + '" style="left:' + (q[0] * 100).toFixed(2) + '%"></i>').join("") + '<u id="pru-tlh"></u>';
  }
  render() {
    const L = this.$("#pru-alist");
    L.innerHTML = Object.keys(GROUPS).map((g) => "<b>" + t("ag_" + g) + "</b>" + GROUPS[g].map((k) => '<button data-an="' + k + '" aria-pressed="' + (k === this.sel) + '">' + esc(t("an_" + k)) + (this.changed(k) ? ' <i title="' + t("aChanged") + '">•</i>' : "") + "</button>").join("")).join("");
    const A = POSE[this.sel] || { lean: 0, hip: 0, parts: {} }, pv = A.parts[this.part] || [0, 0, 0], KA = AKEYS[this.sel];
    const rng = (key, lab, min, max, step, val, unit) => "<h4>" + lab + ' <em data-aout="' + key + '">' + fmt(val) + unit + '</em></h4><input type="range" data-av="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '">';
    const krng = (i, lab, min, max, val, unit) => "<h4>" + lab + ' <em data-kout="' + i + '">' + fmt(val) + unit + '</em></h4><input type="range" data-kv="' + i + '" min="' + min + '" max="' + max + '" step="0.5" value="' + val + '">';
    const pair = this.isPair(), gait = this.isGait(), own = pair && this.hasR();
    if (this.kSel && (this.track(false) || []).indexOf(this.kSel) < 0) this.kSel = null;
    if (this.paused && !this.seeking) this.kSel = this.keyHere(false);   // bei Pause gilt immer der Keyframe an der Stelle des Abspielkopfs
    const hasTrack = (p) => !!KA && (p === "body" ? !!KA.body : !!(KA.parts[p] || KA.parts[p + "R"]));
    const on = this.active();
    let h = "<h4 class=\"pru-atit\">" + esc(t("an_" + this.sel)) + ' <small>' + (KEY_TIME[this.sel] ? t("aCyc") : t("aOnce")) + "</small></h4>" +
      '<p class="pru-atd">' + esc(t("td_" + this.sel)) + "</p>" +
      "<h4>" + t("aTl") + ' <em id="pru-tlt"></em></h4><div class="pru-tl" id="pru-tl">' + this.tlHTML() + "</div>" +
      '<div class="pru-ast" id="pru-ast" title="' + esc(t("aTlHelp")) + '"><span class="pru-astb"><i></i></span><b></b><small></small></div>' +
      '<div class="pru-tlb"><button data-a="kprev">' + t("aKeyPrev") + '</button><button data-a="stepb">' + t("aStepB") + '</button><button data-a="step">' + t("aStep") + '</button><button data-a="knext">' + t("aKeyNext") + "</button></div>" +
      '<div class="pru-tlb"><button class="pru-pri" data-a="kset">' + t("aKeySet") + '</button><button data-a="kdel"' + (this.kSel ? "" : " disabled") + ">" + t("aKeyDel") + "</button></div>" +
      "<h4>" + t("aTrack") + '</h4><div class="pru-opts pru-aparts"><button data-ap="body" aria-pressed="' + (this.part === "body") + '">' + t("aBody") + (hasTrack("body") ? " ◆" : "") + "</button>" +
      POSE_PARTS.map(([p]) => '<button data-ap="' + p + '" aria-pressed="' + (p === this.part) + '">' + esc(t("ap_" + p)) + (hasTrack(p) ? " ◆" : "") + "</button>").join("") + "</div>";
    if (pair && gait && !own) h += "<p>" + t("aGait") + "</p>";
    if (pair) h += '<label class="pru-chk"><input type="checkbox" data-a2="ownr"' + (own ? " checked" : "") + "> " + t("aSideOwn") + "</label>" +
      (own ? '<div class="pru-seg"><button data-side="L" aria-pressed="' + (this.side !== "R") + '">' + t("aSideL") + '</button><button data-side="R" aria-pressed="' + (this.side === "R") + '">' + t("aSideR") + "</button></div>" : gait ? "" : "<p>" + t("aSideMir") + "</p>");
    if (this.paused && !this.seeking && !on) {
      // an dieser Stelle läuft die Animation nicht: nichts zum Einstellen, aber ein Weg dorthin
      h += '<p class="pru-aoff">' + esc(t("aOff").replace("{n}", t("an_" + this.sel))) + '</p><div class="pru-col"><button class="pru-pri" data-a="goanim">' + t("aGoAnim") + "</button></div>";
    } else if (this.kSel) {
      const K = this.kSel; h += '<h4 class="pru-kat">' + t("aKeyAt").replace("{p}", fmt(K[0] * 100)) + "</h4>";
      h += this.part === "body" ? krng(1, t("aLean"), -45, 45, K[1], "°") + krng(2, t("aHip"), -30, 20, K[2], " cm") : krng(1, t("aX"), -120, 120, K[1], "°") + krng(2, t("aY"), -120, 120, K[2], "°") + krng(3, t("aZ"), -120, 120, K[3], "°");
    } else if (this.paused) {
      // noch kein Keyframe hier: Regler zeigen, was gerade läuft; die erste Änderung legt den Keyframe an
      const tt = this.curT(), v = evalTrack(this.track(false) || [], tt, !!KEY_TIME[this.sel], this.nVals()).map((x) => Math.round(x * 10) / 10);
      h += '<h4 class="pru-kat">' + t("aKeyHere").replace("{p}", fmt(tt * 100)) + "</h4>";
      h += this.part === "body" ? krng(1, t("aLean"), -45, 45, v[0], "°") + krng(2, t("aHip"), -30, 20, v[1], " cm") : krng(1, t("aX"), -120, 120, v[0], "°") + krng(2, t("aY"), -120, 120, v[1], "°") + krng(3, t("aZ"), -120, 120, v[2], "°");
    } else h += "<p>" + t("aKeyNone") + "</p>";
    h += '<p class="pru-ajh">' + t("aTlHelp") + "</p>";
    if (this.track(false)) h += '<div class="pru-col"><button data-a="kclear">' + t("aTrackClear") + "</button></div>";
    h += '<p class="pru-ajh">' + t("aJoint") + "</p>" + (this.figMode !== "char" ? '<p class="pru-ajh">' + t("aDummyRig") + "</p>" : "");
    h += '<details class="pru-agen pru-abase"' + (this.baseOpen ? " open" : "") + "><summary>" + t("aBase") + "</summary>" +
      rng("lean", t("aLean"), -40, 40, 0.5, A.lean, "°") + rng("hip", t("aHip"), -25, 15, 0.5, A.hip, " cm") +
      (this.part !== "body" ? "<h4>" + esc(t("ap_" + this.part)) + "</h4>" + rng("x", t("aX"), -90, 90, 0.5, pv[0], "°") + rng("y", t("aY"), -90, 90, 0.5, pv[1], "°") + rng("z", t("aZ"), -90, 90, 0.5, pv[2], "°") + (pair ? "<p>" + t("aPair") + "</p>" : "") : "") + "</details>" +
      '<div class="pru-col"><button data-a="resetone">' + t("aResetOne") + "</button></div>" +
      '<details class="pru-agen"' + (this.genOpen ? " open" : "") + "><summary>" + t("aGeneral") + "</summary>" + FACT.map(([k, mn, mx]) => "<h4>" + t("af_" + k) + ' <em data-aout="f_' + k + '">×' + fmt(ANIM[k], 2) + '</em></h4><input type="range" data-af="' + k + '" min="' + mn + '" max="' + mx + '" step="0.01" value="' + ANIM[k] + '">').join("") + "</details>" +
      '<div class="pru-col"><button data-a="resetall">' + t("aResetAll") + "</button></div><p>" + t("aNote") + "</p>";
    const body = this.$("#pru-abody"), sc = body.scrollTop; body.innerHTML = h; body.scrollTop = sc;
    this.$("#pru-aslow").innerHTML = [[1, "1×"], [0.5, "½×"], [0.25, "¼×"], [0.1, "⅒×"]].map(([v, l]) => '<button data-slow="' + v + '" aria-pressed="' + (this.slow === v) + '">' + l + "</button>").join("") + '<button data-a="pause" aria-pressed="' + this.paused + '">' + t("aPause") + '</button><button data-a="restart">' + t("aRestart") + "</button>";
    this.$("#pru-afig").innerHTML = '<button data-fig="dummy" aria-pressed="' + (this.figMode !== "char") + '">' + t("aDummy") + '</button><button data-fig="char" aria-pressed="' + (this.figMode === "char") + '">' + t("aChar") + "</button>";
    this.tlUpdate(true);
  }
  // Zeitleiste: Abspielkopf und Zeit (jedes Bild); full = Rauten neu
  tlUpdate(full) {
    const tl = this.$("#pru-tl"); if (!tl) return;
    if (full) tl.innerHTML = this.tlHTML();
    const act = this.active(), tt = this.curT(), hd = this.$("#pru-tlh"), o = this.$("#pru-tlt");
    if (hd) { hd.style.left = (tt * 100).toFixed(2) + "%"; hd.style.opacity = act ? 1 : 0.35; }
    const txt = this.seeking ? t("aSeeking") : act ? fmt(tt * 100) + " %" : t("aInactive"); if (o && o.textContent !== txt) o.textContent = txt;
    // Stärke + was gleichzeitig läuft
    const st = this.$("#pru-ast"); if (!st) return;
    const w = this.strength(), kw = this.runner.kw || {};
    st.querySelector("i").style.width = Math.round(w * 100) + "%"; st.classList.toggle("off", !act);
    const sb = t("aStr").replace("{p}", Math.round(w * 100)); if (st.querySelector("b").textContent !== sb) st.querySelector("b").textContent = sb;
    const oth = Object.keys(kw).filter((k) => k !== this.sel && kw[k] > 0.1).sort((a, b) => kw[b] - kw[a]).slice(0, 3).map((k) => t("an_" + k) + " " + Math.round(kw[k] * 100) + " %");
    const so = oth.length ? t("aWith") + oth.join(", ") : ""; if (st.querySelector("small").textContent !== so) st.querySelector("small").textContent = so;
  }
  save() { clearTimeout(this.st); this.st = setTimeout(() => store.set(KEYS.pose, clonePose(POSE)), 200); }
  setVal(key, v) {
    const k = this.sel, A = POSE[k] || (POSE[k] = { lean: 0, hip: 0, parts: {} });
    if (key === "lean" || key === "hip") A[key] = v;
    else { const p = A.parts[this.part] || (A.parts[this.part] = [0, 0, 0]); p["xyz".indexOf(key)] = v; if (!p.some((x) => x)) delete A.parts[this.part]; }
    if (!A.lean && !A.hip && !Object.keys(A.parts).length) delete POSE[k];
    this.save();
  }
  bind() {
    this.root.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.an) { const was = DEMO[this.sel]; this.sel = d.an; this.kSel = null; this.saveUI(); this.render(); this.restart(); const D = DEMO[this.sel]; if (camYaw(D) !== camYaw(was || {})) this.camT.yaw = camYaw(D); }
      else if (d.ap) { this.part = d.ap; this.kSel = null; this.side = "L"; this.saveUI(); this.render(); }
      else if (d.side) { this.side = d.side; this.kSel = null; this.render(); }
      else if (d.slow) { this.slow = +d.slow; this.render(); }
      else if (d.fig) { this.figMode = d.fig; this.saveUI(); this.syncFig(); this.render(); }
      else if (d.a === "pause") { this.paused = !this.paused; this.render(); }
      else if (d.a === "restart") this.restart();
      else if (d.a === "kset") this.setKey();
      else if (d.a === "kdel") this.delKey();
      else if (d.a === "kprev") this.jumpKey(-1);
      else if (d.a === "knext") this.jumpKey(1);
      else if (d.a === "step") this.frameStep();
      else if (d.a === "stepb") this.frameBack();
      else if (d.a === "goanim") { if (!this.seek(this.curT())) this.app.toast(t("aGoFail")); }
      else if (d.a === "kclear") { const A = AKEYS[this.sel], n = this.trackName(); if (A) { if (n === "body") delete A.body; else delete A.parts[n]; } this.kSel = null; this.cleanKeys(); this.saveKeys(); this.render(); this.preview(); }
      else if (d.a === "resetone") { const def = clonePose(POSE_DEF)[this.sel]; if (def) POSE[this.sel] = def; else delete POSE[this.sel]; const kd = cloneKeys(KEYS_DEF)[this.sel]; if (kd) AKEYS[this.sel] = kd; else delete AKEYS[this.sel]; this.kSel = null; this.save(); this.saveKeys(); this.render(); this.preview(); }
      else if (d.a === "resetall") { if (confirm(t("aResetQ"))) { setPose(POSE_DEF); setKeys(KEYS_DEF); Object.assign(ANIM, ANIM_DEF); saveTune(); this.kSel = null; this.save(); this.saveKeys(); this.render(); this.preview(); } }
      else if (d.a === "export") download("PolyRunner_Animationen.json", JSON.stringify({ format: "polyrunner-anim", v: 2, pose: clonePose(POSE), keys: cloneKeys(AKEYS), faktoren: Object.assign({}, ANIM) }, null, 1));
      else if (d.a === "import") this.$("#pru-afile").click();
      else if (d.a === "back") this.back();
    });
    this.root.addEventListener("input", (e) => {
      const i = e.target;
      if (i.dataset.av) { const v = +i.value; this.setVal(i.dataset.av, v); const o = this.root.querySelector('[data-aout="' + i.dataset.av + '"]'); if (o) o.textContent = fmt(v) + (i.dataset.av === "hip" ? " cm" : "°"); this.preview(); }
      else if (i.dataset.kv && (this.kSel || this.paused)) {
        const n = +i.dataset.kv, v = +i.value;
        if (this.paused) { const K = this.keyHere(true); if (K !== this.kSel) { this.kSel = K; this.tlUpdate(true); const hk = this.$(".pru-kat"); if (hk) hk.textContent = t("aKeyAt").replace("{p}", fmt(K[0] * 100)); } }
        this.kSel[n] = v; const o = this.root.querySelector('[data-kout="' + n + '"]'); if (o) o.textContent = fmt(v) + (this.part === "body" && n === 2 ? " cm" : "°"); this.saveKeys(); this.preview(); }
      else if (i.dataset.af) { const k = i.dataset.af; ANIM[k] = +i.value; saveTune(); const o = this.root.querySelector('[data-aout="f_' + k + '"]'); if (o) o.textContent = "×" + fmt(ANIM[k], 2); }
      else if (i.dataset.a2 === "ownr") this.setOwnR(i.checked);
    });
    this.root.addEventListener("change", (e) => {
      const i = e.target;
      if (i.dataset.av || i.dataset.kv) this.render();   // Punkte (•) in den Listen nachziehen
      if (i.id === "pru-afile") { const f = i.files[0]; if (f) f.text().then((s) => { let o = null; try { o = JSON.parse(s); } catch (x) {} if (!o || o.format !== "polyrunner-anim") { this.app.toast(t("aBad")); return; } setPose(o.pose || {}); if (o.keys) setKeys(o.keys); if (o.faktoren) { for (const k in o.faktoren) if (k in ANIM && isFinite(o.faktoren[k])) ANIM[k] = +o.faktoren[k]; saveTune(); } store.set(KEYS.pose, clonePose(POSE)); store.set(KEYS.akeys, cloneKeys(AKEYS)); this.kSel = null; this.render(); this.preview(); this.app.toast(t("aLoaded")); }); i.value = ""; }
    });
    this.root.addEventListener("toggle", (e) => { if (e.target.classList && e.target.classList.contains("pru-agen")) { if (e.target.classList.contains("pru-abase")) this.baseOpen = e.target.open; else this.genOpen = e.target.open; } }, true);
    // Zeitleiste: Raute anklicken/ziehen, sonst an die Stelle springen
    this.root.addEventListener("pointerdown", (e) => {
      const tl = e.target.closest && e.target.closest("#pru-tl"); if (!tl) return; e.preventDefault();
      const r = tl.getBoundingClientRect(), tAt = (x) => clamp((x - r.left) / r.width, 0, 1), L = this.track(false);
      if (e.target.dataset && e.target.dataset.ki != null && L) {
        const K = L[+e.target.dataset.ki]; this.kSel = K; this.render(); let moved = false;
        const mv = (ev) => { moved = true; K[0] = Math.round(tAt(ev.clientX) * 1000) / 1000; L.sort((a, b) => a[0] - b[0]); this.tlUpdate(true); this.preview(); };
        const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); this.saveKeys(); this.kSel = K; this.seek(K[0], K); };
        window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
      } else if (!this.seek(tAt(e.clientX))) this.app.toast(t("aGoFail"));
    });
    this.h = {
      down: (e) => { e.preventDefault(); if (e.button === 0 && this.jointDown(e)) return; this.drag = { x: e.clientX, y: e.clientY }; },
      move: (e) => { if (this.jdrag) { this.jointMove(e); return; } if (!this.drag) { this.jointHover(e); return; } const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.camT.yaw -= dx * 0.008; this.camT.pitch = clamp(this.camT.pitch + dy * 0.006, -0.5, 1.2); },
      up: () => { this.drag = null; if (this.jdrag) { this.jdrag = null; this.saveKeys(); this.render(); } },
      wheel: (e) => { e.preventDefault(); this.camT.dist = clamp(this.camT.dist * Math.exp(e.deltaY * 0.0012), 1.2, 9); },
      ctx: (e) => e.preventDefault()
    };
    this.cv.addEventListener("mousedown", this.h.down); window.addEventListener("mousemove", this.h.move); window.addEventListener("mouseup", this.h.up);
    this.cv.addEventListener("wheel", this.h.wheel, { passive: false }); this.cv.addEventListener("contextmenu", this.h.ctx);
  }
  back() { this.app.go(this.app.animFrom || "char"); }
  key(e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox") return false;
    if (e.key === "Escape") { this.back(); return true; }
    if (e.code === "Space") { this.paused = !this.paused; this.render(); return true; }
    if (e.code === "KeyK") { this.setKey(); return true; }
    if (e.key === "Delete" || e.key === "Backspace") { this.delKey(); return true; }
    if (e.key === "ArrowRight") { this.frameStep(); return true; }
    if (e.key === "ArrowLeft") { this.frameBack(); return true; }
    return false;
  }
  // ---------- Vorführung ----------
  restart() {
    const D = DEMO[this.sel]; this.dt0 = 0; this.camP = null; this.wait = 0; this.didJump = false; this.didRoll = false; this.didSlide = false; this.pullAt = null;
    if (D.tm != null) {
      // Laufband: gleich mit dem richtigen Tempo los (sonst läuft nach dem Wechsel erst noch die vorige Animation aus)
      this.mover.spawn([-30 / this.k, 0, -6 / this.k], Math.PI / 2); this.tread = true;
      this.tm.speed = D.tm === "run" ? TUNE.run : D.tm === "sprint" ? TUNE.sprint : D.tm; return;
    }
    this.tread = false;
    this.mover.spawn([D.x / this.k, (D.y || 0) / this.k, D.z / this.k], Math.PI / 2);
    this.runner.rag = null;
  }
  // ein Rechenschritt der Vorführung (Bot + Animation); fast = ohne Figur-Physik (beim Springen an eine Stelle)
  simStep(step, fast) {
    const D = DEMO[this.sel], K = this.k;
    if (this.tread) {
      // Laufband: Runner auf der Stelle, Tempo wie im Spiel
      const v = D.tm === "run" ? TUNE.run : D.tm === "sprint" ? TUNE.sprint : D.tm, S = this.tm;
      S.speed = damp(S.speed, v, 3.5, step); S.mode = D.crouch ? "crouch" : S.speed > 0.05 || v > 0 ? "run" : "idle"; S.sprint = D.tm === "sprint";
      this.runner.place(new THREE.Vector3(-30 / K, 0, -6 / K), Math.PI / 2); this.runner.update(step, S);
      this.wind.set(-S.speed * K, 0, 0);
    } else {
      const mv = this.mover, inp = this.inp, x = mv.pos.x * K;
      // geradeaus, dabei die Spur halten
      const dz = D.z - mv.pos.z * K; inp.wish.set(1, 0, clamp(dz * 0.8, -0.5, 0.5)).normalize();
      inp.aim = Math.PI / 2; inp.sprint = !!D.sprint; inp.lmb = !!D.lmb; inp.crouchHeld = false;
      if (D.turn && mv.mode === "hang") {
        // Kamera langsam nach hinten drehen, dann abspringen
        inp.wish.set(0, 0, 0); this.pullAt = this.pullAt == null ? 0 : this.pullAt + step;
        inp.aim = Math.PI / 2 + Math.PI * clamp((this.pullAt - 0.4) / 1.1, 0, 1); if (this.pullAt > 2.1) { inp.jump = true; this.pullAt = -9; }
      } else if (D.turn && this.pullAt != null && this.pullAt < -5) inp.aim = -Math.PI / 2;
      if (D.pump && mv.mode === "hang") {
        // vorwärts pumpen, nach ~3 s am vorderen Umkehrpunkt loslassen
        const H = mv.hang; this.pullAt = this.pullAt == null ? 0 : this.pullAt + step;
        inp.wish.set(H.om >= 0 ? 1 : -1, 0, 0);
        if (this.pullAt > 3 && H.th > 0.8 && Math.abs(H.om) < 0.6) { inp.jump = true; this.pullAt = -9; }
      }
      if (this.sel === "hang" || this.sel === "pullup" || this.sel === "pullover") { if (mv.mode === "hang") { inp.wish.set(0, 0, 0); this.pullAt = this.pullAt == null ? 0 : this.pullAt + step; if (this.pullAt > D.pullT) { inp.jump = true; this.pullAt = -9; } } }
      if (D.jumpX != null && !this.didJump && x > D.jumpX) { inp.jump = true; this.didJump = true; }
      if (D.slideX != null && !this.didSlide && x > D.slideX) { inp.slide = "L"; this.didSlide = true; }
      inp.slideHeld = this.didSlide && x < D.slideX + (D.hold || 2.2);
      if (D.roll && !this.didRoll && !mv.grounded && mv.airT > D.roll) { inp.jump = true; this.didRoll = true; }
      const s = mv.update(step, inp); inp.jump = false; inp.slide = null;
      mv.events.length = 0;
      this.runner.place(mv.view, mv.yaw); this.runner.update(step, s);
      this.wind.copy(mv.vel).multiplyScalar(-K);
      // Ende der Bahn, Beinbruch oder zu lange: kurz warten, neu
      this.dt0 += step;
      if (x > D.end || mv.mode === "broken" || this.dt0 > 14 || (D.turn && this.pullAt != null && this.pullAt < -5 && mv.grounded)) { this.wait += step; if (this.wait > (mv.mode === "broken" ? 1.6 : 0.5)) this.restart(); }
    }
    if (!fast && this.fig && this.figMode === "char") { this.fig.follow(this.runner, K); this.fig.simulate(step, this.wind); }
  }
  // An eine Stelle der Zeitleiste springen: Vorführung bis dorthin durchrechnen (Schleifen ab jetzt weiter, sonst von vorn), dann Pause
  seek(tt, K, tol) {
    const k = this.sel, cyc = !!KEY_TIME[k], R = this.runner, h = tol ? 1 / 480 : 1 / 120, tl = tol || 0.01;   // ein Bild zurück: feiner rechnen
    const on = () => R.pw && (R.pw[k] || 0) > 0.05;
    let pd = null;   // mit tol (ein Bild zurück): Treffer erst beim Überschreiten der Zielstelle, nicht schon am Fensterrand
    const near = (a) => { let d = tt - a; if (cyc) d = (((d % 1) + 1.5) % 1) - 0.5; if (!cyc) return a >= tt - 0.002; if (!tol) return Math.abs(d) < tl; const c = pd != null && pd > 0 && d <= 0 && d > -0.1; pd = d; return c; };
    if (!(cyc && on())) this.restart();
    let n = 0, hit = false;
    while (n++ < 14 / h) { this.simStep(h, true); if (on() && near(R.kt[k])) { hit = true; break; } }
    if (this.fig && this.figMode === "char") { this.fig.follow(R, this.k); for (let i = 0; i < 20; i++) this.fig.simulate(1 / 120, this.wind); }
    // angesprungene Raute gilt als „Keyframe an dieser Stelle“, auch wenn der Abspielkopf ein paar Zehntel daneben landet
    if (K) { this.pinK = K; this.pinT = this.curT(); this.kSel = K; }
    this.paused = true; this.render();
    return hit;
  }
  frameStep() {
    const t0 = this.curT(), on0 = this.runner.pw && (this.runner.pw[this.sel] || 0) > 0.05;
    this.paused = true; this.simStep(1 / 60);
    let d = this.curT() - t0; if (KEY_TIME[this.sel]) d = ((d % 1) + 1) % 1;
    if (on0 && d > 0.0005 && d < 0.2) this.fd = d;   // Weg je Bild merken (für ein Bild zurück)
    this.render();
  }
  // ein Bild zurück (seit v0.26.1): Die Vorführung lässt sich nicht rückwärts rechnen, deshalb wird bis kurz vor die jetzige Stelle neu gerechnet
  frameBack() {
    const cyc = !!KEY_TIME[this.sel], t0 = this.curT();
    if (!(this.fd > 0)) { this.frameStep(); if (!(this.fd > 0)) this.fd = 0.01; }
    const d = this.fd; let tt = t0 - d;
    if (cyc) tt = ((tt % 1) + 1) % 1; else if (tt <= 0) tt = 0;
    this.seek(tt, null, d * 0.2);
  }
  update(dt) {
    const step = this.paused ? 0 : dt * this.slow, D = DEMO[this.sel], K = this.k;
    if (step > 0) this.simStep(step);
    if (this.tread) this.camFollow(new THREE.Vector3(-30, 0, -6), dt);
    else { const mv = this.mover, fh = mv.mode === "hang" && mv.hang && mv.hang.free ? mv.hang : null; this.camFollow((fh ? fh.grip.clone().setY(fh.grip.y - 1.6) : mv.view.clone()).multiplyScalar(K), dt); }
    // wie stark läuft die gewählte Animation gerade?
    const w = this.strength();
    this.actW = this.paused ? w : damp(this.actW || 0, w, 6, dt);
    const act = this.$("#pru-aact"); const txt = t("aActive").replace("{n}", t("an_" + this.sel)).replace("{p}", Math.round(this.actW * 100)); if (act.textContent !== txt) act.textContent = txt;
    act.style.setProperty("--w", Math.round(this.actW * 100) + "%");
    this.tlUpdate(false);
    this.jointHandles();
    this.engine.tick(dt);
  }
  // ---------- Gelenkpunkte direkt ziehen (seit v0.25.2) ----------
  // Je Körperteil ein Punkt an seinem Ende (Knie für den Oberschenkel, Knöchel für den Unterschenkel …). Ziehen dreht das Körperteil so, dass sein
  // Ende der Maus folgt (Umschalt: um die Längsachse). Das wird als Keyframe der gewählten Animation an der aktuellen Stelle gespeichert.
  skel() { return this.fig && this.figMode === "char" ? this.fig.b : this.runner.b; }
  tipPos(bn, S) {
    const T = JTIP[bn]; if (!T) return null;
    if (T[0]) return S[T[0]].getWorldPosition(new THREE.Vector3());
    return S[bn].localToWorld(new THREE.Vector3(T[1][0], T[1][1], T[1][2]));
  }
  jointHandles() {
    const show = this.paused && !this.seeking && (this.actW || 0) > 0.05;
    if (!this.hg) {
      this.hg = new THREE.Group(); this.hgeo = new THREE.SphereGeometry(1, 12, 8); this.engine.scene.add(this.hg);
      Object.keys(BONE_PART).forEach((bn) => { const m = new THREE.Mesh(this.hgeo, new THREE.MeshBasicMaterial({ color: 0xC6C5B9, depthTest: false, transparent: true, opacity: 0.9 })); m.renderOrder = 40; m.name = bn; this.hg.add(m); });
      // Linien vom Drehpunkt zum Ende jedes Körperteils (wie das Skelett im Rig-Reiter)
      const n = Object.keys(BONE_PART).length, lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      this.hl = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xC6C5B9, depthTest: false, transparent: true, opacity: 0.55 })); this.hl.renderOrder = 39; this.hl.frustumCulled = false; this.hg.add(this.hl);
    }
    this.hg.visible = show; if (!show) { if (this.jlab) this.jlab.hidden = true; return; }
    const S = this.skel(); if (this.fig && this.figMode === "char") this.fig.root.updateMatrixWorld(true); else this.runner.root.updateMatrixWorld(true);
    const cam = this.engine.camera, lp = this.hl.geometry.attributes.position; let li = 0;
    this.hg.children.forEach((m) => {
      if (m === this.hl) return;
      const p = S[m.name] ? S[m.name].getWorldPosition(new THREE.Vector3()) : null, q = this.tipPos(m.name, S);
      if (!p) { m.visible = false; return; } m.visible = true; m.position.copy(p);
      if (q) { lp.setXYZ(li++, p.x, p.y, p.z); lp.setXYZ(li++, q.x, q.y, q.z); }
      const [pt, sd] = BONE_PART[m.name], sel = pt === this.part && (!sd || (this.jSide || "L") === sd);
      m.scale.setScalar(cam.position.distanceTo(p) * (sel || m.name === this.jHover ? 0.011 : 0.0075));
      m.material.color.set(sel ? 0xE2621B : m.name === this.jHover ? 0xECEAE4 : 0xC6C5B9);
    });
    for (let i = li; i < lp.count; i++) lp.setXYZ(i, 0, 0, 0);
    lp.needsUpdate = true; this.hl.geometry.setDrawRange(0, li);
  }
  // nächster Gelenkpunkt unter der Maus (Bildpunkte), höchstens 14 px entfernt
  jointAt(e) {
    if (!this.paused || !this.hg || !this.hg.visible) return null;
    const r = this.cv.getBoundingClientRect(), cam = this.engine.camera; let best = null, bd = 14 * 14;
    this.hg.children.forEach((m) => { if (!m.visible || m === this.hl) return; const v = m.position.clone().project(cam); if (v.z > 1) return; const x = (v.x + 1) / 2 * r.width + r.left, y = (1 - v.y) / 2 * r.height + r.top, d = (x - e.clientX) ** 2 + (y - e.clientY) ** 2; if (d < bd) { bd = d; best = m.name; } });
    return best;
  }
  jointHover(e) {
    const h = this.jointAt(e); if (h !== this.jHover) { this.jHover = h; this.cv.style.cursor = h ? "grab" : ""; }
    // Name am Mauszeiger: Drehpunkt (wie im Rig) und welches Körperteil sich dreht
    if (!this.jlab) { this.jlab = el("div", "pru-jlab", ""); this.root.appendChild(this.jlab); }
    this.jlab.hidden = !h; if (!h) return;
    const jn = jointName(h), pn = t("ap_" + BONE_PART[h][0]), txt = jn.split(" ")[0] === pn ? jn : jn + " → " + pn; if (this.jlab.textContent !== txt) this.jlab.textContent = txt;
    this.jlab.style.left = (e.clientX + 14) + "px"; this.jlab.style.top = (e.clientY + 12) + "px";
  }
  jointDown(e) {
    const bn = this.jointAt(e); if (!bn) return false;
    const w = this.runner.kw ? this.runner.kw[this.sel] || 0 : 0; if (w < 0.05) { this.app.toast(t("aNotActive").replace("{n}", t("an_" + this.sel))); return true; }
    const [part, side] = BONE_PART[bn], mir = !!(this.runner.km && this.runner.km[this.sel]);
    this.part = part; this.jSide = side;
    // Paare: jede Seite bekommt ihre eigene Spur (sonst würde die andere Seite mitwandern); gespiegelte Ausführung: Seiten getauscht
    if (side) { if (!this.hasR()) this.setOwnR(true, true); this.side = mir ? (side === "L" ? "R" : "L") : side; } else this.side = "L";
    this.saveUI(); this.setKey();
    this.jdrag = { bn: bn, sgn: mir ? -1 : 1, x: e.clientX, y: e.clientY, w: w, o: null };   // o = Abstand Maus → Ende des Körperteils (man greift am Drehpunkt)
    if (this.jlab) this.jlab.hidden = true;
    this.cv.style.cursor = "grabbing";
    return true;
  }
  jointMove(e) {
    const J = this.jdrag, K = this.kSel; if (!K) return;
    const S = this.skel(), bone = S[J.bn], rb = this.runner.b[J.bn]; if (!bone || !rb) return;
    if (this.fig && this.figMode === "char") this.fig.root.updateMatrixWorld(true); else this.runner.root.updateMatrixWorld(true);
    let d = [0, 0, 0];
    if (e.shiftKey) d[1] = (e.clientX - J.x) * 0.012;   // um die Längsachse drehen
    else {
      const A = bone.getWorldPosition(new THREE.Vector3()), B = this.tipPos(J.bn, S), cam = this.engine.camera, r = this.cv.getBoundingClientRect();
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
      const n = cam.getWorldDirection(new THREE.Vector3()), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, B), P = ray.ray.intersectPlane(pl, new THREE.Vector3()); if (!P) return;
      // gegriffen wird am Drehpunkt: das Ende des Körperteils folgt der Mausbewegung (nicht der Maus selbst)
      if (!J.o) { const r0 = new THREE.Raycaster(); r0.setFromCamera(new THREE.Vector2((J.x - r.left) / r.width * 2 - 1, -(J.y - r.top) / r.height * 2 + 1), cam); const P0 = r0.ray.intersectPlane(pl, new THREE.Vector3()); if (!P0) return; J.o = B.clone().sub(P0); }
      P.add(J.o);
      const d0 = B.clone().sub(A), d1 = P.clone().sub(A); if (d0.lengthSq() < 1e-8 || d1.lengthSq() < 1e-8) return;
      const qw = new THREE.Quaternion().setFromUnitVectors(d0.normalize(), d1.normalize()), pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      const ql = pq.clone().invert().multiply(qw).multiply(pq), qn = ql.multiply(rb.quaternion.clone()), en = new THREE.Euler().setFromQuaternion(qn, "XYZ");
      d = [wrapA(en.x - rb.rotation.x), wrapA(en.y - rb.rotation.y), wrapA(en.z - rb.rotation.z)];
      if (Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])) > 0.9) return;   // Euler-Sprung (Winkel-Mehrdeutigkeit): diesen Schritt auslassen
    }
    J.x = e.clientX; J.y = e.clientY;
    const deg = 180 / Math.PI / Math.max(0.05, J.w), cl = (v) => Math.round(clamp(v, -180, 180) * 10) / 10;
    K[1] = cl(K[1] + d[0] * deg); K[2] = cl(K[2] + J.sgn * d[1] * deg); K[3] = cl(K[3] + J.sgn * d[2] * deg);
    this.preview(); this.syncKeyInputs();
  }
  syncKeyInputs() {
    const K = this.kSel; if (!K) return;
    for (let i = 1; i < K.length; i++) { const inp = this.root.querySelector('[data-kv="' + i + '"]'), o = this.root.querySelector('[data-kout="' + i + '"]'); if (inp) inp.value = K[i]; if (o) o.textContent = fmt(K[i]) + "°"; }
  }
  camFollow(p, dt) {
    const c = this.cam, T = this.camT; c.yaw = damp(c.yaw, T.yaw, 10, dt); c.pitch = damp(c.pitch, T.pitch, 10, dt); c.dist = damp(c.dist, T.dist, 8, dt);
    if (!this.camP) this.camP = p.clone(); else { this.camP.x = damp(this.camP.x, p.x, 30, dt); this.camP.y = damp(this.camP.y, p.y, 6, dt); this.camP.z = damp(this.camP.z, p.z, 30, dt); }
    const cam = this.engine.camera, cp = Math.cos(c.pitch), tgt = this.camP.clone(); tgt.y += 0.75;
    cam.fov = 40; cam.near = 0.02; cam.updateProjectionMatrix();
    // Ziel nach links schieben (Feld rechts)
    const off = 0.16 * c.dist, ox = Math.cos(c.yaw) * off, oz = -Math.sin(c.yaw) * off;
    cam.position.set(tgt.x + Math.sin(c.yaw) * cp * c.dist + ox, tgt.y + Math.sin(c.pitch) * c.dist, tgt.z + Math.cos(c.yaw) * cp * c.dist + oz);
    cam.lookAt(tgt.x + ox, tgt.y, tgt.z + oz);
    this.engine.focus(this.camP);
  }
  dispose() {
    this.dead = true; clearTimeout(this.st); clearTimeout(this.sk); if (this.hg) { this.engine.scene.remove(this.hg); this.hgeo.dispose(); this.hl.geometry.dispose(); this.hg.children.forEach((m) => m.material.dispose()); } store.set(KEYS.pose, clonePose(POSE)); store.set(KEYS.akeys, cloneKeys(AKEYS));
    this.cv.removeEventListener("mousedown", this.h.down); window.removeEventListener("mousemove", this.h.move); window.removeEventListener("mouseup", this.h.up);
    this.cv.removeEventListener("wheel", this.h.wheel); this.cv.removeEventListener("contextmenu", this.h.ctx);
    if (this.fig) this.fig.dispose(); this.runner.dispose(); this.engine.scene.remove(this.rg); this.mw.dispose(); this.root.remove();
    this.app.world.group.visible = true; this.markVis.forEach(([m, v]) => { m.visible = v; });
    this.engine.setEnv({ time: this.envOld.time, cycle: this.envOld.cycle, speed: this.envOld.speed });
    const cam = this.engine.camera; cam.fov = 60; cam.near = 0.08; cam.updateProjectionMatrix();
  }
}
function fmt(v, d) { return (+v).toFixed(d == null ? 1 : d).replace(".", ","); }
const CSS = `
.pru-alist{position:absolute;left:14px;top:76px;bottom:168px;width:168px;overflow:auto;display:flex;flex-direction:column;gap:3px;background:rgba(20,21,24,.88);border:1px solid #3A3D42;padding:8px}
.pru-alist b{color:#A9ACB2;font-size:11px;margin:8px 0 2px;letter-spacing:.03em}.pru-alist b:first-child{margin-top:0}
.pru-alist button{text-align:left;padding:6px 8px!important;font-size:12px!important}.pru-alist i{color:#E2621B;font-style:normal}
.pru-ae .pru-chint{left:196px}
.pru-aact{position:absolute;left:50%;top:14px;transform:translateX(-50%);background:rgba(20,21,24,.86);padding:6px 12px;font-weight:700;color:#ECEAE4;font-variant-numeric:tabular-nums;pointer-events:none!important;background-image:linear-gradient(90deg,rgba(226,98,27,.55) var(--w,0%),transparent var(--w,0%))}
.pru-aparts{grid-template-columns:repeat(3,1fr)!important}.pru-aparts button{font-size:11px!important}
.pru-atit{color:#ECEAE4!important;font-size:15px!important}.pru-atit small{color:#8E9298;font-weight:400;font-size:11px;margin-left:6px}
.pru-tl{position:relative;height:30px;background:#1A1B1E;border:1px solid #3A3D42;margin:4px 0 6px;cursor:pointer;touch-action:none;user-select:none}
.pru-tl .pru-tlbar{position:absolute;left:0;right:0;top:50%;height:1px;background:#3A3D42}
.pru-tl s{position:absolute;top:4px;bottom:4px;width:1px;background:rgba(198,197,185,.28);pointer-events:none}
.pru-tl i{position:absolute;top:50%;width:11px;height:11px;margin:-6px 0 0 -6px;background:#C6C5B9;transform:rotate(45deg);cursor:ew-resize}
.pru-tl i.on{background:#E2621B;outline:2px solid #ECEAE4}
.pru-tl u{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#E2621B;pointer-events:none;text-decoration:none}
.pru-tlb{display:flex;gap:4px;margin-bottom:4px}.pru-tlb button{flex:1;font-size:11px!important;padding:6px 4px!important}
.pru-atd{color:#C6C5B9!important;font-size:12px!important;margin:2px 0 8px!important}
.pru-ast{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin:6px 0 2px;font-size:12px;color:#ECEAE4}.pru-ast b{font-variant-numeric:tabular-nums}.pru-ast small{flex-basis:100%;color:#8E9298;font-size:11px}
.pru-astb{width:70px;height:6px;background:#3A3D42;display:inline-block}.pru-astb i{display:block;height:100%;width:0;background:#E2621B}.pru-ast.off b{color:#8E9298}
.pru-aoff{color:#ED6A5E!important}
.pru-jlab{position:fixed;z-index:60;pointer-events:none;background:rgba(20,21,24,.92);border:1px solid #3A3D42;color:#ECEAE4;font-size:12px;padding:3px 7px;white-space:nowrap}
.pru-kat{color:#E2621B!important}.pru-ajh{color:#8E9298!important;font-size:11px!important}
.pru-chk{display:flex;align-items:center;gap:6px;font-size:12px;color:#C6C5B9;margin:6px 0}
.pru-agen{margin-top:12px;border-top:1px solid #3A3D42;padding-top:6px}.pru-agen summary{cursor:pointer;font-weight:700;color:#C6C5B9}
`;
