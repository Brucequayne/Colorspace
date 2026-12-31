// ===== main.js · Hülle des Asset Creators: Startmenü, Editor, Aufbau, Export, Autospeicher =====
// Seit v0.11: eigenes Vollbild (ohne Color-Space-Kopfzeile), Startmenü mit allen Creators, Creme-Design.
import { freeAll as freeWorkers } from "ac/workers.js";
import { AC, EDITORS, L2, t, tl, addTexts, fmt, defaultsOf, sanitize, editorById, rng, hash, clamp } from "ac/core.js";
import { moved } from "ac/mesh.js";
import { PLANNED } from "ac/editors/index.js";
import { createViewport } from "ac/viewport.js";
import { createPanel } from "ac/panel.js";
import { buildGLB } from "ac/glb.js";
import { baueLOD } from "ac/lod.js";
import * as Store from "ac/store.js";

addTexts({
  roll: L2("Würfeln", "Roll"), undo: L2("Rückgängig", "Undo"), redo: L2("Wiederholen", "Redo"), nw: L2("Neu", "New"),
  pname: L2("Asset-Name", "Asset name"), preset: L2("Vorlagen", "Presets"),
  glb: L2("Als GLB exportieren", "Export as GLB"), psave: L2("💾 Speichern", "💾 Save"), pload: L2("📂 Laden", "📂 Load"),
  psaveT: L2("Projekt als Datei speichern", "Save project as a file"), ploadT: L2("Projektdatei laden", "Load a project file"),
  lvT: L2("Fortschritt verwerfen?", "Discard progress?"),
  lvP: L2("Beim Verlassen wird nichts zwischengespeichert – deine Änderungen gehen verloren, wenn du sie nicht als Datei speicherst.", "Nothing is kept when you leave – your changes are lost unless you save them as a file."),
  lvNo: L2("Ohne Speichern schließen", "Close without saving"), lvSave: L2("Speichern und beenden", "Save and quit"), lvCancel: L2("Abbrechen", "Cancel"),
  soon: L2("Kommt bald", "Coming soon"), start: L2("Starten", "Start"), last: L2("Zuletzt: {n}", "Last: {n}"), unnamed: L2("ohne Namen", "unnamed"),
  menu: L2("Menü", "Menu"), exit: L2("Color Space", "Color Space"),
  intro: L2("Baue eigene 3D-Assets mit Reglern und exportiere sie als GLB für Blender, Godot, Unity oder Unreal. Wähle einen Creator.", "Build your own 3D assets with sliders and export them as GLB for Blender, Godot, Unity or Unreal. Pick a creator."),
  foot: L2("Alles bleibt auf deinem Gerät. Gespeichert wird nur als Datei über „Speichern“.", "Everything stays on your device. Your work is only kept when you save it as a file."),
  vGrid: L2("Raster", "Grid"), vShadow: L2("Schatten", "Shadows"), vWire: L2("Drahtgitter", "Wireframe"), vScale: L2("Maßstab 1,8 m", "Scale 1.8 m"), vTrueb: L2("Trübes Licht", "Overcast light"), vFit: L2("Ansicht", "Fit view"),
  tris: L2("Dreiecke", "Triangles"), verts: L2("Punkte", "Vertices"), nosave: L2("Speichern im Browser nicht möglich", "Cannot save in the browser"),
  badFile: L2("Das ist keine Asset-Creator-Projektdatei.", "This is not an Asset Creator project file."), badEd: L2("Dieser Editor ist in dieser Version nicht vorhanden: {e}", "This editor is not available in this version: {e}"),
  glbLod: L2("Mit LOD exportieren", "Export with LOD"), glbLodT: L2("Exportiert das Modell und zwei einfache Stufen dazu: LOD1 (nah) und LOD2 (fern). Alle drei Dateien liegen in einer ZIP.", "Exports the model plus two simple levels: LOD1 (near) and LOD2 (far). All three files are in one ZIP."), lodWork: L2("Baue LOD-Stufen …", "Building LOD levels …"), lodDone: L2("Export mit LOD", "Export with LOD"), lodFail: L2("LOD konnte nicht erstellt werden.", "Could not build the LOD."),
  lodV0: L2("Ansicht: Original", "View: original"), lodVT: L2("Zeigt das Haus als Original, LOD1 oder LOD2. Jede Änderung am Haus schaltet zurück auf das Original.", "Shows the house as original, LOD1 or LOD2. Any change to the house switches back to the original."),
  exported: L2("GLB exportiert", "GLB exported"), empty: L2("Nichts zu exportieren.", "Nothing to export."),
  hint: L2("Ziehen: drehen · Rechtsklick/Shift: verschieben · Rad: zoomen", "Drag: rotate · right-click/Shift: pan · wheel: zoom"),
  hintW: L2("Teil anklicken, Pfeile ziehen: Seiten und Höhe · orange Punkte: Schrägen · gelb: verschieben · lila: drehen", "Click a part, drag arrows: sides and height · orange dots: slopes · yellow: move · purple: rotate"),
  hintH: L2("Pfeile ziehen: Größe ändern", "Drag arrows: change size"),
  vHandles: L2("Pfeile", "Arrows"), seedNew: L2("Neuer Seed", "New seed"),
  upTitle: L2("Eigene Vorlagen", "Your presets"), upNew: L2("＋ Aktuelle Einstellungen als Vorlage", "＋ Save current settings as preset"),
  upName: L2("Name der Vorlage", "Preset name"), upSave: L2("Speichern", "Save"), upSaved: L2("Vorlage gespeichert", "Preset saved"),
  upDel: L2("Vorlage löschen", "Delete preset"), upEmpty: L2("Noch keine. Speichere deinen Stil hier und probiere dann neue Seeds.", "None yet. Save your style here, then try new seeds."),
  upInfo: L2("Eine Vorlage merkt sich alle Einstellungen außer dem Seed.", "A preset keeps all settings except the seed."),
  brush: L2("Pinsel", "Brush"), bOff: L2("Drehen", "Orbit"), bHint: L2("Links auf dem Modell malen · rechts ziehen dreht · Rad zoomt", "Paint with left button · right-drag orbits · wheel zooms"),
  pal: L2("Palette", "Palette"), palTitle: L2("Palette aus dem aktuellen Modell", "Palette from the current model"), palN: L2("Anzahl Varianten", "Number of variations"),
  palSeeds: L2("Seeds variieren", "Vary seeds"), palRoll: L2("Neu würfeln", "Re-roll"), palZip: L2("Pack exportieren (ZIP)", "Export pack (ZIP)"), palDone: L2("Fertig", "Done"),
  palPick: L2("Variante übernehmen:", "Take over variation:"), palInfo: L2("Variante 1 ist dein Modell. Der Pack enthält jede Variante als eigene GLB-Datei und alle zusammen in einer Datei.", "Variation 1 is your model. The pack contains each variation as its own GLB file plus all of them in one file."),
  palWork: L2("Exportiere Variante {i} von {n} …", "Exporting variation {i} of {n} …"), palDoneT: L2("Pack exportiert", "Pack exported"),
  palZipLod: L2("Pack mit LOD exportieren (ZIP)", "Export pack with LOD (ZIP)"), palZipLodT: L2("Jede Variante als Original, LOD1 (nah) und LOD2 (fern), dazu alle Varianten zusammen in jeder Stufe.", "Each variation as original, LOD1 (near) and LOD2 (far), plus all variations together at every level."),
  palInfoLod: L2("Mit LOD kommen zu jeder Datei zwei einfache Stufen dazu: LOD1 und LOD2.", "With LOD, every file gets two simple levels: LOD1 and LOD2."),
  palLodWork: L2("Baue LOD-Stufen für Variante {i} von {n} …", "Building LOD levels for variation {i} of {n} …"), palLodDone: L2("Pack mit LOD exportiert", "Pack with LOD exported"),
  palLodFehlt: L2("Pack exportiert, aber ohne LOD bei Variante {v}", "Pack exported, but without LOD for variation {v}"), palFail: L2("Pack konnte nicht exportiert werden.", "Could not export the pack."),
  fine: L2("Feinberechnung …", "Refining …"), preview: L2("Vorschau", "Preview"), exporting: L2("Exportiere …", "Exporting …"),
  offset: L2("Versatz", "Offset")
});

let V = null, vp = null, panel = null, saveT = 0, toastT = 0;

const CSS = `
.ac{--c-bg:#DCD3C1;--c-panel:#E6DECD;--c-card:#EEE7D8;--c-line:#CBBFA8;--c-ink:#3A342B;--c-soft:#7A7161;--c-acc:#5B8A86;--c-acc2:#4B7672;--c-accink:#F6F1E6;--c-hot:#B8594A;--r:14px;
  position:fixed;inset:0;z-index:40;color-scheme:light;display:flex;flex-direction:column;background:var(--c-bg);color:var(--c-ink);font:400 14px/1.45 var(--f-body,"Instrument Sans",system-ui,sans-serif);overflow:hidden}
.ac *{box-sizing:border-box}
.ac [hidden]{display:none!important}
.ac button,.ac input,.ac select{font:inherit;color:inherit}
.acb{display:inline-flex;align-items:center;gap:6px;background:var(--c-card);border:1px solid var(--c-line);border-radius:10px;padding:6px 12px;font-size:13px;cursor:pointer;text-decoration:none;color:var(--c-ink);transition:border-color .15s,background .15s}
.acb:hover:not(:disabled){border-color:var(--c-acc);background:#F3EDE1}.acb:disabled{opacity:.45;cursor:default}
.acb.pri{background:var(--c-acc);border-color:var(--c-acc);color:var(--c-accink);font-weight:600}.acb.pri:hover{background:var(--c-acc2);border-color:var(--c-acc2)}
.acb.gh{background:transparent;border-color:transparent}.acb.gh:hover{background:var(--c-card);border-color:var(--c-line)}
/* Startmenü */
.acm{flex:1;overflow-y:auto;padding:22px clamp(16px,5vw,64px) 40px}
.acm-top{display:flex;justify-content:space-between;align-items:center;max-width:1080px;margin:0 auto}
.acm-hero{max-width:1080px;margin:34px auto 26px}
.acm-hero h1{font:600 clamp(30px,5vw,46px)/1.05 var(--f-display,system-ui);letter-spacing:-.5px;margin:0}
.acm-hero h1 span{font-size:.4em;font-weight:500;color:var(--c-soft);margin-left:10px;letter-spacing:0;vertical-align:middle}
.acm-hero p{max-width:620px;color:var(--c-soft);font-size:16px;margin:12px 0 0}
.acm-grid{max-width:1080px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px}
.acm-card{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:10px;background:var(--c-card);border:1px solid var(--c-line);border-radius:18px;padding:20px;cursor:pointer;min-height:220px;transition:transform .15s,border-color .15s,box-shadow .15s}
.acm-card:not([disabled]):hover{transform:translateY(-2px);border-color:var(--c-acc);box-shadow:0 10px 24px -14px rgba(58,52,43,.45)}
.acm-card[disabled]{cursor:default;opacity:.62;background:var(--c-panel)}
.acm-ico{width:58px;height:58px;border-radius:14px;background:var(--c-acc);color:var(--c-card);display:flex;align-items:center;justify-content:center}
.acm-card[disabled] .acm-ico{background:#A79C88}
.acm-ico svg{width:36px;height:36px}
.acm-card h2{font:600 19px var(--f-display,system-ui);margin:4px 0 0}
.acm-card p{margin:0;color:var(--c-soft);font-size:14px;flex:1}
.acm-meta{display:flex;justify-content:space-between;align-items:center;width:100%;font-size:12px;color:var(--c-soft)}
.acm-go{color:var(--c-acc2);font-weight:600;font-size:13px}
.acm-tag{background:#D3C9B5;border-radius:999px;padding:2px 9px;font-size:12px;color:var(--c-soft)}
.acm-foot{max-width:1080px;margin:26px auto 0;color:var(--c-soft);font-size:13px}
/* Editor */
.ace{flex:1;min-height:0;display:flex;flex-direction:column}
.ac-top{display:flex;align-items:center;gap:10px;padding:10px 12px 0}
.ac-title{display:flex;align-items:center;gap:10px;font:600 16px var(--f-display,system-ui);flex:1;min-width:0}
.ac-title .acm-ico{width:32px;height:32px;border-radius:9px}.ac-title .acm-ico svg{width:20px;height:20px}
.ac-title small{font-weight:400;font-size:12px;color:var(--c-soft)}
.ac-main{flex:1;min-height:0;display:flex;gap:10px;padding:10px 12px 12px}
.ac-side{width:350px;max-width:44vw;flex:none;overflow-y:auto;overscroll-behavior:contain;background:var(--c-panel);border:1px solid var(--c-line);border-radius:18px;padding:14px 14px 24px;scrollbar-width:thin;scrollbar-color:var(--c-line) transparent}
.ac-view{position:relative;flex:1;min-width:0;border-radius:18px;overflow:hidden;border:1px solid var(--c-line);background:#D3CAB7}
.ac-view>.ac-cv{position:absolute;inset:0}
.ac-tools{position:absolute;top:10px;left:10px;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 20px)}
.ac-tg{display:flex;align-items:center;gap:6px;background:rgba(238,231,216,.9);border:1px solid var(--c-line);border-radius:999px;padding:5px 11px;font-size:13px;cursor:pointer;user-select:none;backdrop-filter:blur(6px)}
.ac-tg input{margin:0;accent-color:var(--c-acc)}
.ac-tools .acb{border-radius:999px;background:rgba(238,231,216,.9)}
.ac-stat{position:absolute;left:10px;bottom:10px;font-size:12px;color:var(--c-soft);background:rgba(238,231,216,.88);padding:4px 11px;border-radius:999px;pointer-events:none}
.ac-stat b{color:var(--c-ink);font-weight:600}.ac-stat .hot{color:var(--c-hot)}
.ac-stage{position:absolute;left:0;top:0;bottom:0;width:60%;background:#E6DECB;border-right:1px solid var(--c-line);z-index:2;overflow:hidden}
.ac-stage[hidden]{display:none}
.ac-view.split>.ac-cv{left:60%}
.ac-view.split .ac-tools{left:calc(60% + 10px);max-width:calc(40% - 20px)}
.ac-view.split .ac-stat{left:calc(60% + 10px)}.ac-view.split .ac-hint{display:none}
.ac-views{display:inline-flex;gap:4px;flex-wrap:wrap}.ac-views .acb{padding:5px 10px;font-size:13px}
@media(max-width:760px){.ac-stage{width:100%;height:56%;bottom:auto;border-right:0;border-bottom:1px solid var(--c-line)}.ac-view.split>.ac-cv{left:0;top:56%}.ac-view.split .ac-tools{left:10px;top:calc(56% + 8px)}.ac-view.split .ac-stat{left:10px}}
.ac-hint{position:absolute;left:12px;bottom:44px;font-size:12px;color:#6d6555;pointer-events:none;text-align:left;background:rgba(238,231,216,.7);padding:2px 9px;border-radius:999px}
.acmodal{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(43,39,34,.38);padding:16px}
.acmbox{background:var(--c-bg);border:1px solid var(--c-line);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.25);max-width:460px;width:100%;padding:20px 22px}
.acmbox h3{margin:0 0 8px;font-size:19px}.acmbox p{margin:0 0 16px;color:var(--c-soft);font-size:14px;line-height:1.45}
.acmbtns{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.ac-toast{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:var(--c-acc);color:var(--c-accink);font-weight:600;padding:7px 16px;border-radius:999px;opacity:0;transition:opacity .2s;pointer-events:none;white-space:nowrap}
.ac-toast.on{opacity:1}.ac-toast.err{background:var(--c-hot)}
.acp{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.acp input[type=text]{flex:1 1 100%;background:var(--c-card);border:1px solid var(--c-line);border-radius:10px;padding:8px 11px;outline:none}
.acp input[type=text]:focus{border-color:var(--c-acc)}
.acl{font-size:11px;font-weight:600;color:var(--c-soft);margin:12px 0 6px;text-transform:uppercase;letter-spacing:.8px}
.acch{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.acch .acb{border-radius:999px}
.acup{display:inline-flex;align-items:stretch;border:1px solid var(--c-line);border-radius:999px;background:var(--c-card);overflow:hidden}.acup .acb{border:0;border-radius:0;background:transparent}.acup .acb+.acb{border-left:1px solid var(--c-line);padding:6px 9px;color:var(--c-soft)}
.acupf{display:flex;gap:6px;margin:4px 0 8px}.acupf input{flex:1;min-width:0;background:var(--c-card);border:1px solid var(--c-line);border-radius:10px;padding:6px 10px;outline:none}.acupf input:focus{border-color:var(--c-acc)}
.acsm{font-size:12px;color:var(--c-soft);margin:0 0 6px}
.actool[aria-pressed=true],.ac-tools .acb.actool[aria-pressed=true]{background:var(--c-acc);border-color:var(--c-acc);color:var(--c-accink)}
.actabs{display:flex;gap:4px;background:var(--c-card);border:1px solid var(--c-line);border-radius:999px;padding:3px;margin:4px 0 6px}
.actabs button{flex:1;border:0;background:transparent;border-radius:999px;padding:7px 10px;font-weight:600;font-size:13px;color:var(--c-soft);cursor:pointer;transition:background .15s,color .15s}
.actabs button:hover{color:var(--c-ink)}.actabs button[aria-selected=true]{background:var(--c-acc);color:var(--c-accink)}
/* Auswahl über den Reglern (seit v0.3): Obergruppe, Style, Gebäudetyp */
.acnseg{display:flex;gap:4px;background:var(--c-card);border:1px solid var(--c-line);border-radius:14px;padding:4px;margin:8px 0 4px}
.acnseg button{flex:1;border:0;background:transparent;border-radius:10px;padding:10px 8px;font-weight:600;font-size:14px;line-height:1.2;color:var(--c-soft);cursor:pointer}
.acnseg button:hover{color:var(--c-ink)}.acnseg button[aria-pressed=true]{background:var(--c-acc);color:var(--c-accink)}
.acnk{display:block;width:100%;text-align:left;background:var(--c-card);border:1px solid var(--c-line);border-radius:var(--r);padding:10px 12px;margin:0 0 6px;cursor:pointer}
.acnk:hover{border-color:var(--c-acc)}.acnk[aria-pressed=true]{border-color:var(--c-acc);box-shadow:inset 0 0 0 1px var(--c-acc)}
.acnk b{display:block;font-size:14px}.acnk span{display:block;font-size:12px;color:var(--c-soft);margin-top:2px}
.acnk i{display:flex;height:10px;border-radius:5px;overflow:hidden;margin-top:8px}.acnk i em{flex:1}
.acnr{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:0 0 6px}
.acnkl{display:flex;gap:4px;margin:0 0 6px}.acnkl button{flex:1;border:1px solid var(--c-line);background:var(--c-card);border-radius:10px;padding:7px 8px;font-size:12.5px;line-height:1.25;cursor:pointer;color:var(--c-soft)}.acnkl button:hover{border-color:var(--c-acc);color:var(--c-ink)}.acnkl button[aria-pressed=true]{border-color:var(--c-acc);box-shadow:inset 0 0 0 1px var(--c-acc);color:var(--c-ink);font-weight:600}
.acnr button{display:flex;flex-direction:column;align-items:center;gap:4px;background:var(--c-card);border:1px solid var(--c-line);border-radius:12px;padding:8px 4px;font-size:12px;line-height:1.2;cursor:pointer;min-width:0}
.acnr button:hover{border-color:var(--c-acc)}.acnr svg{width:28px;height:28px;color:var(--c-acc)}
.acnr button[aria-pressed=true]{background:var(--c-acc);border-color:var(--c-acc);color:var(--c-accink);--c-card:var(--c-acc)}.acnr button[aria-pressed=true] svg{color:var(--c-accink)}
.acpal{background:var(--c-card);border:2px solid var(--c-acc);border-radius:var(--r);padding:6px 12px 10px;margin:8px 0}
.acpv{width:42px;font-size:13px;text-align:right}
.acbox{background:var(--c-card);border:1px solid var(--c-line);border-radius:var(--r);padding:4px 12px 8px;margin:8px 0}
.acg{background:var(--c-card);border:1px solid var(--c-line);border-radius:var(--r);padding:4px 12px;margin:8px 0}
.acg summary{cursor:pointer;font-weight:600;padding:8px 0;list-style:none;display:flex;align-items:center;gap:8px}
.acg summary::-webkit-details-marker{display:none}
.acg summary::before{content:"";width:7px;height:7px;border-right:2px solid var(--c-acc);border-bottom:2px solid var(--c-acc);transform:rotate(-45deg);transition:transform .15s}
.acg[open] summary::before{transform:rotate(45deg)}
.acg[open]{padding-bottom:8px}
.acr{margin:8px 0}.acr label{display:block;font-size:13px;color:var(--c-soft);margin-bottom:3px}
.acv{display:flex;align-items:center;gap:8px}
.acv input[type=range]{flex:1;min-width:0;accent-color:var(--c-acc);height:18px}
.acpl{margin:4px 0 6px}.acprow{display:flex;align-items:center;gap:4px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:9px;padding:3px 5px;margin:3px 0;cursor:pointer}.acprow.sel{border-color:var(--c-acc);background:#e3ece9;box-shadow:inset 3px 0 0 var(--c-acc)}.acprow b{width:16px;font-size:12px;color:var(--c-soft);text-align:center}.acprow input{width:0;flex:1;min-width:0;background:var(--c-card);border:1px solid var(--c-line);border-radius:7px;padding:3px 4px;font-size:12.5px;outline:none}.acprow .acb{padding:2px 6px}
.acn{width:74px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:8px;padding:4px 6px;font-size:13px;outline:none}.acn:focus{border-color:var(--c-acc)}.acseed{width:96px}
.acu{width:22px;font-size:12px;color:var(--c-soft)}
.acrow{display:flex;align-items:center;justify-content:space-between}.acrow label{margin:0}
.acrow input[type=checkbox]{width:18px;height:18px;accent-color:var(--c-acc)}
.ac select{width:100%;background:var(--c-panel);border:1px solid var(--c-line);border-radius:10px;padding:6px 8px;outline:none}
.ac input[type=color]{width:46px;height:28px;border:1px solid var(--c-line);border-radius:8px;background:var(--c-panel);padding:2px;cursor:pointer}
.ac :focus-visible{outline:2px solid var(--c-acc);outline-offset:2px}
#ac-extras:empty{display:none}
@media(max-width:760px){
  #ac-extras{display:none}
  .ac{overflow-y:auto}.ace{flex:none}.ac-main{flex-direction:column-reverse}.ac-view{flex:none;height:56vh;min-height:300px}
  .ac-side{width:100%;max-width:none;overflow:visible}.ac-hint{display:none}.ac-tools{flex-wrap:nowrap;overflow-x:auto;align-items:flex-start;scrollbar-width:none}.ac-tg,.ac-tools .acb{flex:none;white-space:nowrap}
  .ac-top .acb span{display:none}
}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function shell() {
  return '<div class="ac" id="ac-root"><div class="acm" id="ac-menu"></div>' +
    '<div class="ace" id="ac-edit" hidden><header class="ac-top"><button type="button" class="acb gh" data-act="menu">← <span>' + t("menu") + '</span></button>' +
    '<div class="ac-title" id="ac-title"></div><span id="ac-extras"></span><button type="button" class="acb" data-act="lodview" id="ac-lodview" hidden title="' + t("lodVT") + '"></button><button type="button" class="acb" data-act="glblod" id="ac-glblod" hidden title="' + t("glbLodT") + '">⬇ ' + t("glbLod") + '</button><button type="button" class="acb pri" data-act="glb">⬇ ' + t("glb") + '</button></header>' +
    '<div class="ac-main"><aside class="ac-side"><div class="acp"><input type="text" id="ac-name" maxlength="60" aria-label="' + t("pname") + '" placeholder="' + t("pname") + '">' +
    '<button type="button" class="acb" data-act="undo" id="ac-undo" title="Ctrl+Z">↶ ' + t("undo") + '</button><button type="button" class="acb" data-act="redo" id="ac-redo" title="Ctrl+Y">↷ ' + t("redo") + '</button><button type="button" class="acb" data-act="new">' + t("nw") + '</button>' +
    '<button type="button" class="acb" data-act="psave" title="' + t("psaveT") + '">' + t("psave") + '</button><button type="button" class="acb" data-act="pload" title="' + t("ploadT") + '">' + t("pload") + '</button><input type="file" id="ac-file" accept=".json,application/json" hidden></div>' +
    '<div class="actabs" id="ac-tabs" role="tablist" hidden></div>' +
    '<div id="ac-nav" hidden></div>' +
    '<div class="acpal" id="ac-pal" hidden></div>' +
    '<div class="acbox" id="ac-brush" hidden><div class="acl">' + t("brush") + '</div><div class="acch" id="ac-tools"></div><p class="acsm" id="ac-bhint"></p><div class="acch" id="ac-clr"></div></div>' +
    '<div id="ac-pre"><div class="acl">' + t("preset") + '</div><div class="acch" id="ac-presets"></div>' +
    '<div class="acl">' + t("upTitle") + '</div><div class="acch" id="ac-upresets"></div><button type="button" class="acb gh" data-act="upnew" style="padding-left:0">' + t("upNew") + '</button>' +
    '<div class="acupf" id="ac-upform" hidden><input type="text" id="ac-upname" maxlength="40" placeholder="' + t("upName") + '"><button type="button" class="acb pri" data-act="upsave">' + t("upSave") + '</button></div><p class="acsm" id="ac-upinfo" hidden>' + t("upInfo") + '</p></div>' +
    '<div id="ac-werk" hidden></div><div id="ac-params"></div></aside>' +
    '<section class="ac-view"><div class="ac-stage" id="ac-stage" hidden></div><div class="ac-cv" id="ac-cv"></div><div class="ac-tools">' +
    ["handles", "grid", "shadows", "wire", "scale", "trueb"].map((k) => '<label class="ac-tg" data-tg="' + k + '"><input type="checkbox" data-opt="' + k + '"' + (k === "grid" || k === "shadows" || k === "handles" ? " checked" : "") + '>' + t({ handles: "vHandles", grid: "vGrid", shadows: "vShadow", wire: "vWire", scale: "vScale", trueb: "vTrueb" }[k]) + '</label>').join("") +
    '<button type="button" class="acb" data-act="pal" id="ac-palbtn">▦ ' + t("pal") + '</button><button type="button" class="acb" data-act="seed">🎲 ' + t("seedNew") + '</button><button type="button" class="acb" data-act="fit">⌖ ' + t("vFit") + ' (F)</button><span class="ac-views" id="ac-views"></span></div>' +
    '<div class="ac-stat" id="ac-stat"></div><div class="ac-hint" id="ac-hint">' + t("hint") + '</div><div class="acw-bar" id="ac-wbar" hidden></div><div class="ac-toast" id="ac-toast"></div></section></div></div></div>';
}

function menuHTML() {
  const card = (e, ok) => {
    const last = "";
    return '<button type="button" class="acm-card"' + (ok ? ' data-open="' + e.id + '"' : " disabled") + '><div class="acm-ico">' + (e.icon || "") + '</div><h2>' + esc(tl(e.name)) + '</h2><p>' + esc(tl(e.desc || "")) + '</p>' +
      '<div class="acm-meta"><span>' + (ok ? last : "") + '</span>' + (ok ? '<span class="acm-go">' + t("start") + ' →</span>' : '<span class="acm-tag">' + t("soon") + '</span>') + '</div></button>';
  };
  return '<div class="acm-top"><a class="acb gh" href="#">← ' + t("exit") + '</a></div>' +
    '<div class="acm-hero"><h1>Asset Creator<span>v' + AC.VERSION + '</span></h1><p>' + t("intro") + '</p></div>' +
    '<div class="acm-grid">' + EDITORS.map((e) => card(e, true)).join("") + PLANNED.filter((p) => !editorById(p.id)).map((p) => card(p, false)).join("") + '</div>' +
    '<p class="acm-foot">' + t("foot") + '</p>';
}

function toast(msg, err) {
  const el = V.root.querySelector("#ac-toast"); if (!el) return;
  el.textContent = msg; el.className = "ac-toast on" + (err ? " err" : ""); clearTimeout(toastT);
  toastT = setTimeout(() => { if (el) el.className = "ac-toast"; }, err ? 3600 : 1600);
}

/* ---------- Zustand ---------- */
/* Panel und Mal-Fläche (Stage) zugleich auffrischen */
function syncUI() { if (panel) panel.sync(V.params); if (V.stage) V.stage.sync(V.params); renderNav(); if (V.werk) V.werk.sync(); }
/* Auswahl über den Reglern (seit v0.3): Editor liefert nav(params) → [{ k, art: seg | karten | raster, l, opts }]. Reiter und Vorlagen können show(params) haben */
function renderNav() {
  const box = V.root.querySelector("#ac-nav"), ed = V.ed; if (!box || !ed) return; box.hidden = !ed.nav || !!(ed.werk && V.tab === ed.werk.tab); if (!ed.nav) { box.innerHTML = ""; return; }
  const knopf = (n, o, cls, inner) => '<button type="button" class="' + cls + '" data-nav="' + n.k + '" data-val="' + esc(o.v) + '" aria-pressed="' + (V.params[n.k] === o.v) + '">' + inner + '</button>';
  const html = ed.nav(V.params).map((n) => (n.l ? '<div class="acl">' + esc(tl(n.l)) + '</div>' : "") + (n.art === "seg" ? '<div class="acnseg">' + n.opts.map((o) => knopf(n, o, "", esc(tl(o.l)))).join("") + '</div>'
    : n.art === "karten" ? n.opts.map((o) => knopf(n, o, "acnk", '<b>' + esc(tl(o.l)) + '</b><span>' + esc(tl(o.d)) + '</span><i>' + o.farben.map((c) => '<em style="background:' + esc(c) + '"></em>').join("") + '</i>')).join("")
    : n.art === "klein" ? '<div class="acnkl">' + n.opts.map((o) => knopf(n, o, "", esc(tl(o.l)))).join("") + '</div>'
    : '<div class="acnr">' + n.opts.map((o) => knopf(n, o, "", (o.icon || "") + '<span>' + esc(tl(o.l)) + '</span>')).join("") + '</div>') + (n.fuss ? '<p class="acsm">' + esc(tl(n.fuss)) + '</p>' : "")).join("");
  if (V.navHtml !== html || !box.innerHTML) { box.innerHTML = V.navHtml = html; }
  const tabs = tabList(); if (V.tab && tabs.length && !tabs.some((q) => q.id === V.tab)) setTab(tabs[0].id); renderTabs(); renderPresets();
}
function renderPresets() {
  const box = V.root.querySelector("#ac-presets"), html = (V.ed.presets || []).filter((p) => !p.show || p.show(V.params)).map((p) => '<button type="button" class="acb" data-preset="' + p.id + '">' + esc(tl(p.l)) + '</button>').join(""); if (V.preHtml !== html || !box.innerHTML) box.innerHTML = V.preHtml = html;
}
function navSet(k, v) { if (V.params[k] === v) return; setParam(k, v); syncUI(); commit(); if (V.pal && V.pal.on) renderPal(); }
const palList = () => (V.ed.paletteOf && V.ed.paletteOf(V.params)) || V.ed.palette || [];
function snap() { return JSON.stringify(V.params); }
function commit() {
  const s = snap(); if (V.hist[V.hi] === s) return;
  V.hist = V.hist.slice(0, V.hi + 1); V.hist.push(s); V.dirty = true; if (V.hist.length > 120) V.hist.shift(); V.hi = V.hist.length - 1; updUndo();
}
function resetHist() { V.hist = [snap()]; V.hi = 0; updUndo(); }
function updUndo() { V.root.querySelector("#ac-undo").disabled = V.hi <= 0; V.root.querySelector("#ac-redo").disabled = V.hi >= V.hist.length - 1; }
function goHist(d) { const i = V.hi + d; if (i < 0 || i >= V.hist.length) return; V.hi = i; V.params = JSON.parse(V.hist[i]); syncUI(); werkGriffe(); updUndo(); updExtras(); schedule(); }
function setParam(k, v) { V.params[k] = v; if (V.ed.refit && V.ed.refit(k)) V.fitNext = true; if (V.ed.onParam && V.ed.onParam(k, V.params)) syncUI(); updBrush(); updExtras(); schedule(); }
/* Zusatz-Exporte eines Editors (seit v0.15, z. B. Blender-Material) */
function updExtras() {
  if (!V || !V.ed) return;
  const box = V.root.querySelector("#ac-extras"), list = (V.ed.extras || []).filter((x) => !x.show || x.show(V.params));
  const html = list.map((x) => '<button type="button" class="acb" data-extra="' + x.id + '" style="margin-right:8px">⬇ ' + esc(tl(x.l)) + '</button>').join("");
  if (box.innerHTML !== html) box.innerHTML = html;
}
async function doExtra(id) {
  const x = (V.ed.extras || []).find((q) => q.id === id); if (!x) return;
  if (V.quick) { clearTimeout(V.finT); await rebuild(false); }
  const out = V.parts && x.make(V.params, exportParts(), fileBase());
  if (!out) { toast(t("empty"), true); return; }
  Store.download(out.name, out.data, out.mime || "text/plain"); toast(t("exported") + " · " + out.name);
}
/* Aufbau: schwere Editoren (Steine, Ziegel in 3D) bauen beim Ziehen eine schnelle Vorschau und kurz danach die volle Qualität (seit v0.14) */
function schedule() { if (V.pend) return; V.pend = true; requestAnimationFrame(runBuild); }
function runBuild() {
  if (!V) return; V.pend = false; if (!V.ed || !vp) return;
  const heavy = !!V.ed.heavy && !(V.pal && V.pal.on);
  rebuild(heavy || (V.pal && V.pal.on)); autosave();
  clearTimeout(V.finT); if (heavy) V.finT = setTimeout(finalBuild, 550);
}
function finalBuild() {
  if (!V || !V.ed || !vp || (V.pal && V.pal.on)) return;
  if (vp.painting || vp.dragging) { V.finT = setTimeout(finalBuild, 300); return; }
  const st = V.root.querySelector("#ac-stat"); if (st) st.innerHTML += " · " + t("fine");
  setTimeout(() => { if (V && V.ed && vp && V.quick) rebuild(false); }, 30);
}
function statLine(parts, ms, quick) {
  const loc = AC.lang === "en" ? "en-US" : "de-DE"; let tr = 0, vt = 0;
  parts.forEach((p) => { tr += p.mesh.idx.length / 3; vt += p.mesh.pos.length / 3; });
  V.root.querySelector("#ac-stat").innerHTML = t("tris") + ' <b class="' + (tr > 150000 ? "hot" : "") + '">' + tr.toLocaleString(loc) + '</b> · ' + t("verts") + ' <b>' + vt.toLocaleString(loc) + '</b> · ' + Math.round(ms) + ' ms' + (quick ? " · " + t("preview") : "");
}
/* v0.27: Editoren mit buildAsync (Rock Creator) rechnen die volle Qualität auf allen Kernen; ein neuer Aufbau verwirft alte Ergebnisse */
/* Ein Style darf trübes Licht vorschlagen (seit v0.35). Geschaltet wird nur beim Wechsel, danach gilt der Haken in der Ansicht */
function lichtWahl() { const soll = !!(V.ed.trueb && V.ed.trueb(V.params)); if (!vp || V.truebAuto === soll) return; V.truebAuto = soll; const c = V.root.querySelector('[data-opt="trueb"]'); if (c && c.checked !== soll) { c.checked = soll; vp.setOpt("trueb", soll); } }
function rebuild(quick) {
  lichtWahl();
  if (V.pal && V.pal.on) return rebuildPalette();
  const t0 = performance.now(), tok = (V.btok = (V.btok || 0) + 1); let out;
  if (!quick && V.ed.buildAsync) {
    const st = V.root.querySelector("#ac-stat"); if (st && st.innerHTML.indexOf("⏳") < 0) st.innerHTML += " · ⏳";
    return V.ed.buildAsync(V.params, { quick: false, tab: V.tab }).then((o) => { if (V && V.btok === tok && V.ed) applyBuild(o, t0, false); }).catch((e) => { console.error(e); toast(String(e.message || e), true); });
  }
  try { out = V.ed.build(V.params, { quick: !!quick, tab: V.tab }); } catch (e) { console.error(e); toast(String(e.message || e), true); return Promise.resolve(); }
  applyBuild(out, t0, quick); return Promise.resolve();
}
function applyBuild(out, t0, quick) {
  V.parts = out.parts; V.meta = out.meta || null; V.quick = !!quick; vp.setParts(out.parts); lodZurueck();
  if (V.fitNext) { V.fitNext = false; vp.fit(); }
  vp.setHandles(V.ed.handles ? V.ed.handles(V.params) : []); werkBild();
  updBrush(); updExtras(); statLine(out.parts, performance.now() - t0, quick);
  if (out.meta && out.meta.info) { const st = V.root.querySelector("#ac-stat"); if (st) st.innerHTML += " · " + esc(out.meta.info); }
}
/* ---------- Bauteile (seit v0.34, Sci-Fi-Baukasten): ed.werk = { create(api), on(params), tab } ---------- */
const werkAn = () => !!(V && V.werk && vp && V.ed.werk.on(V.params) && !(V.pal && V.pal.on) && !V.lodV);
function werkBild() { const hi = V.root.querySelector("#ac-hint"); if (hi && V.ed && V.ed.werk) { hi.textContent = werkAn() ? t("hintW") : t("hintH") + " · " + t("hint"); hi.hidden = !V.root.querySelector("#ac-wbar").hidden; } if (!V.werk || !vp) return; if (!werkAn()) { vp.setKlick(null); return; } vp.setKlick((hit, e) => { if (werkAn()) V.werk.klick(hit, e); }); vp.setTeile(V.meta && V.meta.teile, V.werk.wahl()); vp.setGeist(V.werk.setzt() ? V.werk.geist : null); }
function werkGriffe() { if (!vp || !V.ed || !V.werk) return; { const hi = V.root.querySelector("#ac-hint"); if (hi) hi.hidden = !V.root.querySelector("#ac-wbar").hidden; } vp.setHandles(V.ed.handles && !(V.pal && V.pal.on) ? V.ed.handles(V.params) : []); if (werkAn()) { vp.setWahl(V.werk.wahl()); vp.setGeist(V.werk.setzt() ? V.werk.geist : null); } }
function werkStart() {
  werkEnde(); if (!V.ed.werk) return; const side = V.root.querySelector(".ac-side");
  V.werk = V.ed.werk.create({ box: V.root.querySelector("#ac-werk"), bar: V.root.querySelector("#ac-wbar"), get: () => V.params, commit: commit, neu: schedule, toast: toast, lang: () => AC.lang, tab: () => V.tab, scroll: (y) => { if (y != null) side.scrollTop = y; return side.scrollTop; }, griffe: werkGriffe, zeigeTab: () => { if (V.tab !== V.ed.werk.tab) setTab(V.ed.werk.tab); } }); V.werk.sync();
}
function werkEnde() { if (V && V.werk) { V.werk.destroy(); V.werk = null; } }
/* Seit v0.19 kein Zwischenspeichern mehr: Fortschritt lebt nur im geöffneten Werkzeug, speichern = Projektdatei */
function saveNow() { /* absichtlich leer */ }
function autosave() { /* absichtlich leer */ }

/* ---------- Griffe (seit v0.12) ---------- */
function onHandle(h, d, ph) {
  if (!V || !V.ed) return;
  if (h.custom && V.ed.dragHandle) {   /* Griffe des Editors selbst (seit v0.26, Tree Creator: Ankerpunkte, Magnet): der Editor ändert die Werte */
    const ch = V.ed.dragHandle(h, d, ph, V.params); if (ch) { syncUI(); schedule(); } if (ph === "end") commit(); return;
  }
  if (h.planar) {   /* Punkt-Griff: Versatz in X und Z (seit v0.14) */
    if (ph === "start") { V.hStart = { x: V.params[h.kx], z: V.params[h.kz] }; return; }
    const dx = V.ed.params.find((q) => q.k === h.kx), dz = V.ed.params.find((q) => q.k === h.kz), st = h.step || 0.5;
    const vx = clamp(V.hStart.x + Math.round(d.x / h.per / st) * st, dx.min, dx.max), vz = clamp(V.hStart.z + Math.round(d.z / h.per / st) * st, dz.min, dz.max);
    if (vx !== V.params[h.kx] || vz !== V.params[h.kz]) { V.params[h.kx] = vx; V.params[h.kz] = vz; syncUI(); schedule(); }
    toast(tl(h.l) + ": X " + vx + " · Z " + vz);
    if (ph === "end") commit();
    return;
  }
  if (ph === "start") { V.hStart = V.params[h.k]; return; }
  const def = V.ed.params.find((q) => q.k === h.k); if (!def) return;
  const st = h.step || 1, v = Math.max(def.min, Math.min(def.max, V.hStart + Math.round(d * (h.sym ? 2 : 1) / h.per) * st));
  if (v !== V.params[h.k]) { V.params[h.k] = v; syncUI(); schedule(); }
  toast(tl(h.l || def.l) + ": " + v);
  if (ph === "end") commit();
}

/* ---------- Eigene Vorlagen (seit v0.12): alle Einstellungen außer dem Seed, je Editor im Browser ---------- */
function userPresets() { const o = Store.load() || {}; return ((o.userPresets || {})[V.ed.id]) || []; }
function saveUserPresets(list) { const o = Store.load() || { projects: {} }; o.userPresets = o.userPresets || {}; o.userPresets[V.ed.id] = list; if (!Store.save(o)) toast(t("nosave"), true); }
function renderUserPresets() {
  const list = userPresets(), el = V.root.querySelector("#ac-upresets");
  el.innerHTML = list.length ? list.map((u) => '<span class="acup"><button type="button" class="acb" data-upreset="' + u.id + '">' + esc(u.name) + '</button><button type="button" class="acb" data-updel="' + u.id + '" title="' + t("upDel") + '" aria-label="' + t("upDel") + '">×</button></span>').join("") : '<p class="acsm">' + t("upEmpty") + '</p>';
}
function addUserPreset() {
  const inp = V.root.querySelector("#ac-upname"), name = inp.value.trim().slice(0, 40) || tl(V.ed.name) + " " + (userPresets().length + 1);
  const v = Object.assign({}, V.params); delete v.seed;
  V.ed.params.forEach((d) => { if (d.type === "strokes" || d.type === "mask") delete v[d.k]; });   /* Pinselstriche gehören zum Modell, nicht zur Vorlage (seit v0.16) */
  const list = userPresets().filter((u) => u.name !== name); list.push({ id: "u" + Date.now().toString(36), name: name, v: v }); saveUserPresets(list);
  inp.value = ""; V.root.querySelector("#ac-upform").hidden = true; V.root.querySelector("#ac-upinfo").hidden = true; renderUserPresets(); toast(t("upSaved"));
}
function applyUserPreset(id) {
  const u = userPresets().find((x) => x.id === id); if (!u) return;
  const keep = { seed: V.params.seed }; V.ed.params.forEach((d) => { if (d.type === "strokes" || d.type === "mask") keep[d.k] = V.params[d.k]; });
  V.params = sanitize(V.ed, Object.assign({}, u.v, keep)); syncUI(); commit(); schedule(); (V.fitNext = true);
}

/* ---------- Reiter (seit v0.16): z. B. Parameter | Detail-Painter ---------- */
const brushTab = () => !V.ed.tabs || V.ed.tabs.some((q) => q.id === V.tab && q.brush);
const tabList = () => (V.ed.tabs || []).filter((q) => !q.show || q.show(V.params));
function renderTabs() {
  const box = V.root.querySelector("#ac-tabs"), tabs = tabList();
  box.hidden = tabs.length < 2;
  box.innerHTML = tabs.map((q) => '<button type="button" role="tab" data-tab="' + q.id + '" aria-selected="' + (V.tab === q.id) + '">' + esc(tl(q.l)) + '</button>').join("");
  V.root.querySelector("#ac-pre").hidden = !!tabs.length && (brushTab() || !!(tabs.find((q) => q.id === V.tab) || {}).nopre);
}
function setTab(id) {
  if (!V.ed.tabs || !V.ed.tabs.some((q) => q.id === id) || id === V.tab) return;
  const was = brushTab(); V.tab = id; const now = brushTab();
  if (panel) panel.setTab(id, V.params);
  renderTabs();
  const tabBr = tabBrushes();
  if (now && !(V.pal && V.pal.on)) { if (V.tool && !was) V.lastTool = V.tool; const keep = tabBr.find((b) => b.id === V.tool) || tabBr.find((b) => b.id === V.lastTool) || tabBr[0]; setTool(keep ? keep.id : null); }
  else if (!now && was) { if (V.tool) V.lastTool = V.tool; setTool(null); }
  else renderTools();
  V.root.querySelector(".ac-side").scrollTop = 0;
  applyStage();
  renderNav(); if (V.werk) V.werk.sync();
  if (V.ed.tabBuild) schedule();   /* Editor zeigt je Reiter etwas anderes (Building: Grundriss-Raster, seit v0.20) */
}

/* ---------- Mal-Fläche neben der 3D-Ansicht (seit v0.22, Weapon Creator): ed.stage = { tab, create(host, api) -> { sync(params), destroy() } } ---------- */
function destroyStage() { if (V && V.stage) { try { V.stage.destroy(); } catch (e) { console.error(e); } V.stage = null; } const h = V && V.root.querySelector("#ac-stage"); if (h) { h.innerHTML = ""; h.hidden = true; } const v = V && V.root.querySelector(".ac-view"); if (v) v.classList.remove("split"); }
function applyStage() {
  const st = V.ed && V.ed.stage; if (!st) return;
  const host = V.root.querySelector("#ac-stage"), view = V.root.querySelector(".ac-view"), on = V.tab === st.tab;
  if (!V.stage) V.stage = st.create(host, { get: () => V.params, set: setParam, live: (k, v) => { V.params[k] = v; schedule(); }, commit: commit, toast: toast, lang: () => AC.lang });
  host.hidden = !on; view.classList.toggle("split", on);
  if (on && V.stage) { V.stage.sync(V.params); if (V.stage.show) V.stage.show(); }
  if (vp) requestAnimationFrame(() => { if (vp) { vp.resize(); if (V.splitWas !== on) vp.fit(); V.splitWas = on; } });   /* beim Umschalten neu einpassen, weil sich die Breite ändert */
}
/* feste Kamerawinkel (seit v0.22) */
function renderViews() {
  const box = V.root.querySelector("#ac-views"), list = V.ed.views || [];
  box.innerHTML = list.map((b) => '<button type="button" class="acb" data-view="' + b.id + '">' + esc(tl(b.l)) + '</button>').join("");
}

/* ---------- Pinsel (seit v0.14) ---------- */
/* Pinsel je Reiter (seit v0.20): Pinsel mit tab erscheinen nur in diesem Reiter, ohne tab in allen Pinsel-Reitern ohne eigene Pinsel */
function tabBrushes() { const all = V.ed.brushes || [], own = all.filter((b) => b.tab === V.tab); return own.length ? own : all.filter((b) => !b.tab); }
function renderTools() {
  const box = V.root.querySelector("#ac-brush"), list = tabBrushes();
  box.hidden = !list.length || (V.pal && V.pal.on) || !brushTab(); if (!list.length) return;
  V.root.querySelector("#ac-tools").innerHTML = '<button type="button" class="acb actool" data-tool="" aria-pressed="' + !V.tool + '">↻ ' + t("bOff") + '</button>' +
    list.map((b) => '<button type="button" class="acb actool" data-tool="' + b.id + '" aria-pressed="' + (V.tool === b.id) + '">' + esc(tl(b.l)) + '</button>').join("");
  const cur = list.find((b) => b.id === V.tool);
  V.root.querySelector("#ac-bhint").textContent = cur && cur.hint ? tl(cur.hint) : V.ed.brushHint ? tl(V.ed.brushHint) : t("bHint");
  V.root.querySelector("#ac-clr").innerHTML = (cur && cur.acts ? cur.acts.map((a) => '<button type="button" class="acb pri" data-bact="' + a.id + '">' + esc(tl(a.l)) + '</button>').join("") : "") +
    list.filter((b) => b.clr).map((b) => '<button type="button" class="acb" data-clr="' + b.id + '">' + esc(tl(b.clr)) + '</button>').join("");
}
function setTool(id) {
  V.tool = id || null; if (V.tool) V.lastTool = V.tool; renderTools();
  if (!vp) return;
  const bd = (V.ed.brushes || []).find((b) => b.id === V.tool);
  vp.setPaint(V.tool ? { radius: V.ed.brushRadius ? V.ed.brushRadius(V.params, V.meta, V.tool) : 0.2, onDab: onDab, ground: !!(bd && bd.ground) } : null);
  vp.setOpt("handles", !V.tool && V.root.querySelector('[data-opt="handles"]').checked);
}
function updBrush() { if (V && V.tool && vp && V.ed.brushRadius) vp.setBrushRadius(V.ed.brushRadius(V.params, V.meta, V.tool)); }
function onDab(hit, ph) {
  if (!V || !V.ed || !V.ed.dab) return;
  if (ph === "end") { commit(); schedule(); return; }
  const s = V.ed.dab(V.params, V.meta, hit, V.tool, ph); if (!s) return;   /* ph: start | move (seit v0.17, z. B. Rohr = ein Punkt je Klick) */
  if (!Array.isArray(s) && s.set) { Object.assign(V.params, s.set); syncUI(); updBrush(); schedule(); return; }   /* beliebige Parameter setzen (seit v0.20, z. B. Grundriss-Zellen) */
  V.params.strokes = s; schedule();
}

/* ---------- Palette (seit v0.14): bis zu 12 Varianten aus dem aktuellen Modell, Export als ZIP ---------- */
function palState() {
  if (!V.palAll) V.palAll = {};
  if (!V.palAll[V.ed.id]) { const sp = {}; palList().forEach((s) => { sp[s.k] = s.def; }); V.palAll[V.ed.id] = { on: false, n: 6, seeds: true, spread: sp, salt: 1 + Math.floor(Math.random() * 99999) }; }
  return V.palAll[V.ed.id];
}
function variantParams(i) {
  const q = JSON.parse(JSON.stringify(V.params)); if (i === 0) return q;
  const r = rng(hash(V.pal.salt, i));
  if (V.pal.seeds && "seed" in q) q.seed = 1 + Math.floor(r() * 99999);
  palList().forEach((s) => {
    const def = V.ed.params.find((x) => x.k === s.k); if (!def) return;
    const a = V.pal.spread[s.k] != null ? V.pal.spread[s.k] : s.def, u = r() * 2 - 1; let v = q[s.k];
    if (s.type === "pct") v = v * (1 + u * a / 100); else if (s.type === "add") v = v + u * a; else v = Math.round(v + u * a);
    v = clamp(v, def.min, def.max); if (def.step >= 1) v = Math.round(v); q[s.k] = v;
  });
  return q;
}
function footprint(parts) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  parts.forEach((p) => { const a = p.mesh.pos; for (let i = 0; i < a.length; i += 3) { if (a[i] < x0) x0 = a[i]; if (a[i] > x1) x1 = a[i]; if (a[i + 2] < z0) z0 = a[i + 2]; if (a[i + 2] > z1) z1 = a[i + 2]; } });
  return isFinite(x0) ? { x0: x0, x1: x1, z0: z0, z1: z1 } : { x0: -1, x1: 1, z0: -1, z1: 1 };
}
/* Varianten im Raster nebeneinander: liefert verschobene Teile */
function arrange(list, wie) {   /* wie: Maße einer anderen Liste nehmen, damit LOD-Stufen genau auf dem Original liegen (seit v0.36) */
  const fps = (wie || list).map(footprint), cell = Math.max(...fps.map((f) => Math.max(f.x1 - f.x0, f.z1 - f.z0))) * 1.3, cols = Math.ceil(Math.sqrt(list.length)), all = [];
  list.forEach((parts, i) => {
    const f = fps[i], cx = (i % cols - (cols - 1) / 2) * cell - (f.x0 + f.x1) / 2, cz = (Math.floor(i / cols) - (Math.ceil(list.length / cols) - 1) / 2) * cell - (f.z0 + f.z1) / 2;
    parts.forEach((p) => all.push(Object.assign({}, p, { name: "V" + String(i + 1).padStart(2, "0") + " " + p.name, mesh: moved(p.mesh, cx, 0, cz) })));
  });
  return all;
}
function rebuildPalette() {
  const t0 = performance.now(), list = [];
  for (let i = 0; i < V.pal.n; i++) { try { list.push(V.ed.build(variantParams(i), { quick: true, palette: true }).parts); } catch (e) { console.error(e); } }
  const all = arrange(list); V.parts = null; V.quick = true; vp.setParts(all, true); vp.setHandles([]);
  if (V.fitNext) { V.fitNext = false; vp.fit(); }
  statLine(all, performance.now() - t0, true);
}
function renderPal() {
  const box = V.root.querySelector("#ac-pal"), P = V.pal; box.hidden = !P.on;
  V.root.querySelector("#ac-palbtn").setAttribute("aria-pressed", String(P.on)); V.root.querySelector("#ac-palbtn").classList.toggle("actool", true);
  if (!P.on) return;
  const sl = (key, min, max, step, val, lab) => '<div class="acr"><label>' + esc(lab) + '</label><div class="acv"><input type="range" data-pal="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><span class="acpv">' + val + '</span></div></div>';
  box.innerHTML = '<div class="acl">' + t("palTitle") + '</div>' + sl("n", 2, 12, 1, P.n, t("palN")) +
    '<div class="acr acrow"><label>' + t("palSeeds") + '</label><input type="checkbox" data-pal="seeds"' + (P.seeds ? " checked" : "") + '></div>' +
    palList().map((s) => sl("sp:" + s.k, 0, s.max, s.type === "pct" ? 1 : s.type === "add" ? 0.01 : 1, P.spread[s.k] != null ? P.spread[s.k] : s.def, tl(s.l))).join("") +
    '<div class="acch"><button type="button" class="acb" data-act="palRoll">🎲 ' + t("palRoll") + '</button><button type="button" class="acb pri" data-act="palZip">⬇ ' + t("palZip") + '</button>' + (V.ed.lod ? '<button type="button" class="acb" data-act="palZipLod" title="' + esc(t("palZipLodT")) + '">⬇ ' + t("palZipLod") + '</button>' : "") + '<button type="button" class="acb" data-act="pal">' + t("palDone") + '</button></div>' +
    '<p class="acsm">' + t("palPick") + '</p><div class="acch">' + Array.from({ length: P.n }, (_, i) => '<button type="button" class="acb" data-palpick="' + i + '">' + (i + 1) + '</button>').join("") + '</div><p class="acsm">' + t("palInfo") + (V.ed.lod ? " " + t("palInfoLod") : "") + '</p>'; packKnoepfe(!!V.packLaeuft);
}
function togglePal(on) {
  V.pal = palState(); V.pal.on = on == null ? !V.pal.on : on;
  if (V.pal.on && V.tool) setTool(null);
  renderPal(); renderTools(); werkGriffe(); schedule(); (V.fitNext = true);
}
/* Pack exportieren. mitLod (seit v0.36): zu jeder Variante und zum Gesamtpaket kommen LOD1 und LOD2 dazu */
async function exportPack(mitLod) {
  if (V.packLaeuft) return; const X = V, ed = V.ed; X.packLaeuft = true; const da = () => V === X && V.ed === ed && V.pal && V.pal.on, n = V.pal.n, base = fileBase(); mitLod = !!(mitLod && ed.lod);
  const P = Array.from({ length: n }, (_, i) => variantParams(i)), files = [], built = [], stufen = [[], []], fehlt = [], warte = () => new Promise((r) => setTimeout(r, 20));   /* Werte vorab festhalten: Regler dürfen sich während des Exports ändern */
  const glb = async (datei, name, parts) => files.push({ name: datei + ".glb", data: await buildGLB(parts, { name: name, version: AC.VERSION }) });
  packKnoepfe(true);
  try {
    for (let i = 0; i < n; i++) {
      const nr = String(i + 1).padStart(2, "0"); toast(fmt(t("palWork"), { i: i + 1, n: n })); await warte();
      const out = ed.buildAsync ? await ed.buildAsync(P[i], { quick: false }) : ed.build(P[i], { quick: false }), parts = out.parts.filter((q) => !q.helper); if (!da()) return;
      built.push(parts); await glb(base + "_" + nr, base + " " + (i + 1), parts);
      if (mitLod) {
        toast(fmt(t("palLodWork"), { i: i + 1, n: n })); await warte(); let L = null; try { L = await baueLOD(parts, out.meta && out.meta.lod, { name: base + "_" + nr }); } catch (e) { console.error(e); } if (!da()) return;
        if (!L) fehlt.push(i + 1); for (let k = 0; k < 2; k++) { const q = L && L.stufen[k]; stufen[k].push(q ? q.parts : parts); if (q) await glb(base + "_" + nr + "_LOD" + (k + 1), base + " " + (i + 1) + " LOD" + (k + 1), q.parts); }
      }
    }
    await glb(base + "_Pack", base + " Pack", arrange(built)); if (mitLod && fehlt.length < n) for (let k = 0; k < 2; k++) await glb(base + "_Pack_LOD" + (k + 1), base + " Pack LOD" + (k + 1), arrange(stufen[k], built));
    if (!da()) return; Store.download(base + (mitLod ? "_Pack_mit_LOD.zip" : "_Pack.zip"), Store.zip(files), "application/zip");
    toast(fehlt.length ? fmt(t("palLodFehlt"), { v: fehlt.join(", ") }) : t(mitLod ? "palLodDone" : "palDoneT") + " · " + n + " × " + (mitLod ? "3 " : "") + "GLB", !!fehlt.length);
  } catch (e) { console.error(e); if (da()) toast(t("palFail"), true); } finally { X.packLaeuft = false; packKnoepfe(false); }
}
function packKnoepfe(aus) { if (V && V.root) V.root.querySelectorAll('[data-act="palZip"],[data-act="palZipLod"]').forEach((b) => { b.disabled = aus; }); }

/* ---------- Bildschirme ---------- */
function showMenu() {
  freeWorkers();   /* Rechen-Worker freigeben (v0.27) */
  closeApp(); closeLeave(); destroyStage(); werkEnde();
  if (vp) { vp.dispose(); vp = null; }
  /* alles vom Werkzeug freigeben (seit v0.19): nichts läuft im Hintergrund weiter */
  clearTimeout(V.finT); V.pend = false;
  V.ed = null; V.parts = null; panel = null; V.tool = null; V.meta = null; V.params = null; V.hist = []; V.hi = 0; V.pal = null; V.palAll = null; V.dirty = false;
  const pv = V.root.querySelector("#ac-params"); if (pv) pv.innerHTML = "";
  const m = V.root.querySelector("#ac-menu"); m.innerHTML = menuHTML(); m.hidden = false; V.root.querySelector("#ac-edit").hidden = true;
}
/* App-Editoren (seit v0.18, z. B. Terrain Generator) bringen ihre eigene Oberfläche mit */
function openApp(ed) {
  V.root.querySelector("#ac-menu").hidden = true; V.root.querySelector("#ac-edit").hidden = true;
  let el = V.root.querySelector("#ac-app"); if (!el) { el = document.createElement("div"); el.id = "ac-app"; el.style.cssText = "flex:1;min-height:0;display:flex;flex-direction:column"; V.root.appendChild(el); }
  el.hidden = false; V.ed = ed; V.app = ed.app;
  ed.app.mount(el, { back: () => requestLeave(), lang: AC.lang });
}
function closeApp() { if (!V.app) return; V.app.unmount(); V.app = null; const el = V.root.querySelector("#ac-app"); if (el) { el.hidden = true; el.innerHTML = ""; } }
function openEditor(id, params, name) {
  const ed = editorById(id); if (!ed) return;
  if (ed.app) { if (vp) { vp.dispose(); vp = null; } openApp(ed); return; }
  closeApp(); destroyStage(); werkEnde();
  V.root.querySelector("#ac-menu").hidden = true; V.root.querySelector("#ac-edit").hidden = false;
  if (!vp) vp = createViewport(V.root.querySelector("#ac-cv"));
  V.root.querySelectorAll("[data-opt]").forEach((c) => vp.setOpt(c.dataset.opt, c.checked));
  V.ed = ed;
  vp.setSmall(!!ed.small); vp.setSpace(!!ed.space); ["grid", "scale"].forEach((k) => { const lb = V.root.querySelector('[data-tg="' + k + '"]'); if (lb) lb.hidden = !!ed.space; }); { const lb = V.root.querySelector('[data-tg="trueb"]'); if (lb) { lb.hidden = !ed.trueb; lb.firstElementChild.checked = false; } vp.setOpt("trueb", false); V.truebAuto = undefined; }   /* Weltraum: kein Raster, keine Mensch-Figur */ { const sc = V.root.querySelector('[data-opt="scale"]'); if (ed.scaleOn != null) { sc.checked = !!ed.scaleOn; vp.setOpt("scale", sc.checked); } }
  V.params = sanitize(ed, params || null);
  V.name = name != null ? name : ""; V.dirty = false;
  V.root.querySelector("#ac-name").value = V.name;
  V.root.querySelector("#ac-title").innerHTML = '<div class="acm-ico">' + (ed.icon || "") + '</div><span>' + esc(tl(ed.name)) + ' <small>Asset Creator v' + AC.VERSION + '</small></span>';
  panel = createPanel(V.root.querySelector("#ac-params"), ed, V.params, {
    set: setParam, commit: commit, get: () => V.params,
    roll: (k) => { V.params[k] = 1 + Math.floor(Math.random() * 99999); syncUI(); commit(); schedule(); }
  });
  V.navHtml = V.preHtml = ""; renderPresets();
  vp.onHandle = onHandle;
  V.root.querySelector('[data-tg="handles"]').hidden = !ed.handles;
  V.root.querySelector('[data-act="seed"]').hidden = !ed.params.some((q) => q.k === "seed");
  V.root.querySelector('#ac-lodview').hidden = !ed.lod; lodZurueck(); V.root.querySelector('#ac-glblod').hidden = !ed.lod;   /* LOD-Export nur für Editoren, die es anbieten (Building Creator, seit v0.21) */
  V.root.querySelector("#ac-hint").textContent = ed.handles ? t("hintH") + " · " + t("hint") : t("hint");
  V.root.querySelector("#ac-upform").hidden = true; V.root.querySelector("#ac-upinfo").hidden = true;
  renderUserPresets();
  V.tool = null; V.lastTool = null; V.meta = null; V.pal = palState(); V.pal.on = false; V.tab = ed.tabs ? ed.tabs[0].id : null; panel.setTab(V.tab, V.params); renderTabs(); renderNav(); renderPal(); renderTools(); vp.setPaint(null); renderViews(); applyStage(); werkStart();
  V.root.querySelector("#ac-palbtn").hidden = !ed.palette;
  updExtras(); resetHist(); schedule(); requestAnimationFrame(() => { if (vp) { vp.resize(); vp.fit(); } });
}

function applyPreset(id) {
  const pr = V.ed.presets.find((p) => p.id === id); if (!pr) return;
  if (pr.keepAll) { V.params = sanitize(V.ed, Object.assign({}, V.params, pr.v)); syncUI(); commit(); schedule(); (V.fitNext = true); return; }   /* Vorlage ändert nur ihre eigenen Werte (seit v0.3, Sci-Fi: Style und Farben bleiben) */
  const keep = {}; (V.ed.keep || []).forEach((k) => { keep[k] = V.params[k]; });
  V.params = sanitize(V.ed, Object.assign(defaultsOf(V.ed), pr.v, keep));
  syncUI(); commit(); schedule(); (V.fitNext = true);
}

/* ---------- Aktionen ---------- */
function fileBase() { return Store.safeName(V.name, tl(V.ed.name)); }
/* Export ohne Hilfsteile (seit v0.20): zeigt die Ansicht gerade nur Hilfen (z. B. Grundriss-Raster), wird das Modell voll gebaut */
function exportModell() {
  if (!V.parts) return null;
  let o = { parts: V.parts, meta: V.meta };
  if (V.meta && V.meta.helper) { try { o = V.ed.build(V.params, { quick: false }); } catch (e) { console.error(e); return null; } }
  return { parts: o.parts.filter((q) => !q.helper), lod: o.meta && o.meta.lod };
}
function exportParts() { const m = exportModell(); return m && m.parts; }
async function doExport() {
  if (V.pal && V.pal.on) return exportPack();
  if (V.quick) { clearTimeout(V.finT); await rebuild(false); }
  const parts = exportParts();
  if (!parts || !parts.some((p) => p.mesh.idx.length)) { toast(t("empty"), true); return; }
  toast(t("exporting"));
  const buf = await buildGLB(parts, { name: V.name || tl(V.ed.name), version: AC.VERSION });
  Store.download(fileBase() + ".glb", buf, "model/gltf-binary"); toast(t("exported") + " · " + (buf.byteLength / 1024).toFixed(0) + " KB");
}
/* Export mit LOD (seit v0.21, neue Technik v0.28): Original, LOD1 und LOD2 zusammen als ZIP */
async function doExportLod() {
  if (V.pal && V.pal.on) return exportPack(true);   /* Palette: ganzer Pack mit LOD (seit v0.36) */
  if (V.quick) { clearTimeout(V.finT); await rebuild(false); }
  const M = exportModell(), parts = M && M.parts;
  if (!parts || !parts.some((p) => p.mesh.idx.length)) { toast(t("empty"), true); return; }
  toast(t("lodWork")); await new Promise((r) => setTimeout(r, 30));
  try {
    const base = fileBase(), name = V.name || tl(V.ed.name), loc = AC.lang === "en" ? "en-US" : "de-DE";
    const files = [{ name: base + ".glb", data: await buildGLB(parts, { name: name, version: AC.VERSION }) }];
    const L = await baueLOD(parts, M.lod, { name: base }); if (!L) { toast(t("lodFail"), true); return; }
    for (let i = 0; i < L.stufen.length; i++) files.push({ name: base + "_LOD" + (i + 1) + ".glb", data: await buildGLB(L.stufen[i].parts, { name: name + " LOD" + (i + 1), version: AC.VERSION }) });
    Store.download(base + "_mit_LOD.zip", Store.zip(files), "application/zip");
    toast(t("lodDone") + " · " + files.map((f, i) => (i ? "LOD" + i + " " + L.stufen[i - 1].tris.toLocaleString(loc) + " △ " : "") + (f.data.byteLength / 1024).toFixed(0) + " KB").join(" + "));
  } catch (e) { console.error(e); toast(t("lodFail"), true); }
}
/* Ansicht Original / LOD1 / LOD2 (seit v0.28) */
function lodKnopf() { const b = V && V.root && V.root.querySelector("#ac-lodview"); if (b) b.textContent = "👁 " + (V.lodV ? "LOD" + V.lodV : t("lodV0")); }
function lodZurueck() { V.lodV = 0; V.lodC = null; lodKnopf(); }
async function lodAnsicht() {
  if (V.lodW || (V.pal && V.pal.on)) return;
  if (V.quick) { clearTimeout(V.finT); await rebuild(false); }
  const n = ((V.lodV || 0) + 1) % 3, quelle = V.parts;
  if (n && !V.lodC) {
    V.lodW = true; toast(t("lodWork")); await new Promise((r) => setTimeout(r, 30));
    try { const M = exportModell(), L = M && await baueLOD(M.parts, M.lod, { name: "LOD" }); if (!V || !V.ed || V.parts !== quelle) return; if (!L) { toast(t("lodFail"), true); return; } V.lodC = L.stufen; }
    catch (e) { console.error(e); toast(t("lodFail"), true); return; } finally { if (V) V.lodW = false; }
  }
  V.lodV = n; const P = n ? V.lodC[n - 1].parts : V.parts; vp.setParts(P, true); werkBild(); statLine(P, 0, false); lodKnopf();
}
function onAct(a) {
  if (a === "menu") requestLeave();
  else if (a === "glb") doExport();
  else if (a === "glblod") doExportLod();
  else if (a === "lodview") lodAnsicht();
  else if (a === "undo") goHist(-1); else if (a === "redo") goHist(1);
  else if (a === "fit") vp && vp.fit();
  else if (a === "seed") { V.params.seed = 1 + Math.floor(Math.random() * 99999); syncUI(); commit(); schedule(); }
  else if (a === "upnew") { const f = V.root.querySelector("#ac-upform"); f.hidden = !f.hidden; V.root.querySelector("#ac-upinfo").hidden = f.hidden; if (!f.hidden) V.root.querySelector("#ac-upname").focus(); }
  else if (a === "upsave") addUserPreset();
  else if (a === "pal") togglePal();
  else if (a === "palRoll") { V.pal.salt = 1 + Math.floor(Math.random() * 99999); schedule(); }
  else if (a === "palZip") exportPack();
  else if (a === "palZipLod") exportPack(true);
  else if (a === "new") { const n = defaultsOf(V.ed); if (V.ed.nav) V.ed.nav(V.params).forEach((q) => { n[q.k] = V.params[q.k]; if (q.k !== "era" && V.ed.onParam) V.ed.onParam(q.k, n); }); V.params = n; syncUI(); commit(); schedule(); (V.fitNext = true); }
  else if (a === "psave") saveFile();
  else if (a === "pload") V.root.querySelector("#ac-file").click();
}
function saveFile() { Store.download(fileBase() + ".acproject.json", Store.projectText(V.ed.id, V.name, V.params, AC.VERSION), "application/json"); V.dirty = false; toast(t("exported") + " · " + fileBase() + ".acproject.json"); }
/* Werkzeug verlassen (seit v0.19): bei Änderungen fragen – ohne Speichern schließen, speichern und beenden, abbrechen */
function isDirty() { if (!V || !V.ed) return false; if (V.app) return !!(V.app.isDirty && V.app.isDirty()); return !!V.dirty; }
function closeLeave() { const m = V && V.root.querySelector("#ac-leave"); if (m) m.remove(); }
function requestLeave(next) {
  next = next || showMenu;
  if (!isDirty()) { next(); return; }
  closeLeave();
  const m = document.createElement("div"); m.className = "acmodal"; m.id = "ac-leave"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true");
  m.innerHTML = '<div class="acmbox"><h3>' + t("lvT") + '</h3><p>' + t("lvP") + '</p><div class="acmbtns"><button type="button" class="acb" data-lv="cancel">' + t("lvCancel") + '</button><button type="button" class="acb" data-lv="no">' + t("lvNo") + '</button><button type="button" class="acb pri" data-lv="save">💾 ' + t("lvSave") + '</button></div></div>';
  V.root.appendChild(m);
  m.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-lv]"); if (!b && e.target !== m) return;
    const a = b ? b.dataset.lv : "cancel";
    if (a === "cancel") { closeLeave(); return; }
    if (a === "save") { try { if (V.app) { if (V.app.saveFile) await V.app.saveFile(); } else saveFile(); } catch (er) { toast(String(er.message || er), true); return; } }
    closeLeave(); next();
  });
  m.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeLeave(); } });
  m.querySelector('[data-lv="save"]').focus();
}
function onUnload(e) { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } }
function loadFile(f) {
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    if (!V) return;
    try {
      const o = Store.parseProject(String(rd.result));
      if (!editorById(o.editor)) { toast(fmt(t("badEd"), { e: o.editor }), true); return; }
      openEditor(o.editor, o.params, o.name);
    } catch (e) { toast(t("badFile"), true); }
  };
  rd.readAsText(f);
}
function onClick(e) {
  const o = e.target.closest("[data-open]"); if (o) { openEditor(o.dataset.open); return; }
  const a = e.target.closest("[data-act]"); if (a) { onAct(a.dataset.act); return; }
  const nv = e.target.closest("[data-nav]"); if (nv) { navSet(nv.dataset.nav, nv.dataset.val); return; }
  const p = e.target.closest("[data-preset]"); if (p) { applyPreset(p.dataset.preset); return; }
  const up = e.target.closest("[data-upreset]"); if (up) { applyUserPreset(up.dataset.upreset); return; }
  const ud = e.target.closest("[data-updel]"); if (ud) { saveUserPresets(userPresets().filter((u) => u.id !== ud.dataset.updel)); renderUserPresets(); return; }
  const vw = e.target.closest("[data-view]"); if (vw) { vp && vp.setView(vw.dataset.view); return; }
  const wa = e.target.closest("[data-wact]"); if (wa) { if (V.ed.action && V.ed.action(wa.dataset.wact, V.params)) { if (V.ed.refit && V.ed.refit(wa.dataset.wact)) V.fitNext = true; syncUI(); commit(); schedule(); } return; }
  const tb = e.target.closest("[data-tool]"); if (tb) { setTool(tb.dataset.tool); return; }
  const tt = e.target.closest('#ac-tabs [data-tab]'); if (tt) { setTab(tt.dataset.tab); return; }   /* v0.20: nur die Reiter-Knöpfe (die Gruppen im Panel tragen auch data-tab, das setzte bei jedem Klick die Liste nach oben) */
  const ba = e.target.closest("[data-bact]"); if (ba) { if (V.ed.brushAct && V.ed.brushAct(ba.dataset.bact, V.params)) { syncUI(); commit(); schedule(); toast(ba.textContent.replace(/^＋\s*/, "")); } return; }
  const cb = e.target.closest("[data-clr]"); if (cb) { V.params.strokes = (V.params.strokes || []).filter((s) => s.k !== cb.dataset.clr); commit(); schedule(); return; }
  const xb = e.target.closest("[data-extra]"); if (xb) { doExtra(xb.dataset.extra); return; }
  const pk = e.target.closest("[data-palpick]"); if (pk) { V.params = sanitize(V.ed, variantParams(+pk.dataset.palpick)); syncUI(); commit(); togglePal(false); }
}
function onKey(e) {
  if (!V || !V.ed || V.app) return; const tg = e.target, tag = tg && tg.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && /^(text|number)$/.test(tg.type))) return;
  const k = e.key.toLowerCase();
  if (V.werk && !(V.pal && V.pal.on) && !(tag === "INPUT" && /^Arrow/.test(e.key)) && V.werk.taste(e)) { e.preventDefault(); return; }
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); goHist(e.shiftKey ? 1 : -1); }
  else if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); goHist(1); }
  else if (k === "f" && !e.ctrlKey && !e.metaKey && !e.altKey) { const L = werkAn() ? V.werk.wahl() : [], T = V.meta && V.meta.teile ? V.meta.teile.filter((q) => L.indexOf(q.id) >= 0) : []; if (vp && T.length) { const r = (q) => Math.max(q.w, q.d) / 2; vp.zeige({ x0: Math.min(...T.map((q) => q.x - r(q))), x1: Math.max(...T.map((q) => q.x + r(q))), z0: Math.min(...T.map((q) => q.z - r(q))), z1: Math.max(...T.map((q) => q.z + r(q))), y0: Math.min(...T.map((q) => q.y0)), y1: Math.max(...T.map((q) => q.y1)) }); } else if (vp) vp.fit(); }
  else if (k === "escape" && V.tool) setTool(null);
}

export function mount(el, lang, stamp) {
  unmount();
  AC.lang = lang === "en" ? "en" : "de"; AC.stamp = stamp || "";
  const st = document.createElement("style"); st.id = "ac-css"; st.textContent = CSS + EDITORS.map((e) => e.css || "").join(""); document.head.appendChild(st);
  el.innerHTML = shell();
  V = { host: el, root: el.querySelector("#ac-root"), style: st, params: null, parts: null, hist: [], hi: 0, pend: false, ed: null, name: "", ov: document.documentElement.style.overflow };
  document.documentElement.style.overflow = "hidden";
  V.root.addEventListener("click", onClick);
  V.root.addEventListener("change", (e) => { const o = e.target.dataset && e.target.dataset.opt; if (o && vp) vp.setOpt(o, o === "handles" ? e.target.checked && !V.tool : e.target.checked); if (e.target.id === "ac-file") { loadFile(e.target.files[0]); e.target.value = ""; } });
  V.root.addEventListener("input", (e) => {
    const k = e.target.dataset && e.target.dataset.pal; if (!k || !V.pal) return;
    if (k === "n") { V.pal.n = +e.target.value; renderPal(); }
    else if (k === "seeds") V.pal.seeds = e.target.checked;
    else if (k.indexOf("sp:") === 0) { V.pal.spread[k.slice(3)] = +e.target.value; const sp = e.target.parentNode.querySelector(".acpv"); if (sp) sp.textContent = e.target.value; }
    schedule();
  });
  V.root.querySelector("#ac-name").addEventListener("input", (e) => { V.name = e.target.value; V.dirty = true; });
  V.root.querySelector("#ac-upname").addEventListener("keydown", (e) => { if (e.key === "Enter") addUserPreset(); });
  window.addEventListener("keydown", onKey); window.addEventListener("beforeunload", onUnload);
  /* alte Zwischenstände aus früheren Versionen entfernen (eigene Vorlagen bleiben) */
  const old = Store.load(); if (old && (old.projects || old.editor)) { delete old.projects; delete old.editor; Store.save(old); }
  showMenu();
}

export function unmount() {
  if (!V) return;
  closeApp();
  werkEnde(); window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onUnload);
  clearTimeout(saveT); clearTimeout(toastT); if (vp) vp.dispose(); vp = null; panel = null;
  if (V.style && V.style.parentNode) V.style.parentNode.removeChild(V.style);
  document.documentElement.style.overflow = V.ov || "";
  V.host.innerHTML = ""; V = null;
}

export function _debug() { return { get V() { return V; }, get vp() { return vp; }, get app() { return V && V.app && V.app.debug ? V.app.debug() : null; }, buildGLB: buildGLB, EDITORS: EDITORS, setTool: setTool, setTab: setTab, togglePal: togglePal, exportPack: exportPack, zip: Store.zip }; }
