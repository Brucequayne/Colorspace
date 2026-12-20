// ===== weapon/app.js · Weapon Creator (seit v0.24): Oberfläche, Objekte, Flächengruppen, Speichern, Export, Sound =====
// Modellieren wie im Flugzeug-/Auto-Ersteller (Modeller in edit.js), aber mit beliebig vielen Objekten aus Würfel, Kugel und Zylinder.
// Beim Export werden alle sichtbaren, geschlossenen Objekte zu EINER Form vereinigt (nur Sichtbares bleibt übrig);
// Objekte mit Haken „Individuelles Mesh“ (z. B. Magazin) bleiben eigene Meshes mit eigenem Drehpunkt.
import { AC } from "ac/core.js";
import * as Store from "ac/store.js";
import { buildGLB } from "ac/glb.js";
import { Modeller } from "ac/weapon/edit.js";
import * as DOC from "ac/weapon/doc.js";
import { baueExport } from "ac/weapon/csg.js";
import { objektBox } from "ac/weapon/model.js";
import * as SND from "ac/weapon/sound.js";

const T2 = (de, en) => (AC.lang === "en" ? en : de);
const tl = (o) => (o && typeof o === "object" ? (AC.lang === "en" ? o.en : o.de) : o);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const UIKEY = "colorspace-weapon-ui-v2";
const cm = (v) => Math.round(v * 1000) / 10;   // m → cm (eine Nachkommastelle)
let S = null, toastT = 0;

const CSS = `
.wc-tabs{display:flex;gap:4px;background:var(--c-card);border:1px solid var(--c-line);border-radius:999px;padding:3px;margin:6px 0 8px}
.wc-tabs button{flex:1;border:0;background:transparent;border-radius:999px;padding:7px 6px;font-weight:600;font-size:13px;color:var(--c-soft);cursor:pointer}
.wc-tabs button[aria-selected=true]{background:var(--c-acc);color:var(--c-accink)}
.wc-sec{background:var(--c-card);border:1px solid var(--c-line);border-radius:14px;margin:8px 0;overflow:hidden}
.wc-sh{display:flex;align-items:center;gap:8px;width:100%;border:0;background:transparent;padding:9px 12px;font-weight:600;font-size:13.5px;color:var(--c-ink);cursor:pointer;text-align:left}
.wc-sh::before{content:"";width:7px;height:7px;border-right:2px solid var(--c-acc);border-bottom:2px solid var(--c-acc);transform:rotate(-45deg);transition:transform .15s;flex:none}
.wc-sec.open>.wc-sh::before{transform:rotate(45deg)}
.wc-sh small{margin-left:auto;font-weight:400;color:var(--c-soft);font-size:11.5px}
.wc-sb{display:none;padding:0 12px 10px}.wc-sec.open>.wc-sb{display:block}
.wc-list{display:flex;flex-direction:column;gap:3px;margin:2px 0 8px;max-height:230px;overflow-y:auto}
.wc-row{display:flex;align-items:center;gap:6px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:9px;padding:3px 7px;cursor:pointer;font-size:13px}
.wc-row.sel{border-color:var(--c-acc);background:#e3ece9;box-shadow:inset 3px 0 0 var(--c-acc)}
.wc-row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.wc-row .tg{font-size:11px;color:var(--c-soft);white-space:nowrap}
.wc-row .sw{width:14px;height:14px;border-radius:4px;border:1px solid rgba(0,0,0,.25);flex:none}
.wc-eye{border:0;background:transparent;cursor:pointer;font-size:14px;width:22px;padding:0;color:var(--c-ink)}.wc-eye.off{opacity:.3}
.wc-btns{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}.wc-btns .acb{padding:4px 9px;border-radius:8px;font-size:12.5px}
.wc-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:4px 0}
.wc-grid .acb{justify-content:center;flex-direction:column;gap:0;padding:6px 2px;font-size:11.5px;border-radius:10px;line-height:1.15;text-align:center}
.wc-grid .acb b{font-size:15px;font-weight:600}
.wc-grid .acb[aria-pressed=true],.wc-btns .acb[aria-pressed=true]{background:var(--c-acc);color:var(--c-accink);border-color:var(--c-acc2)}
.wc-modes{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0 6px}
.wc-modes .acb{justify-content:center;padding:6px 2px;font-size:12px;border-radius:9px}
.wc-modes .acb[aria-pressed=true]{background:var(--c-acc);color:var(--c-accink);border-color:var(--c-acc2)}
.wc-f{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin:3px 0}
.wc-f label{font-size:11px;color:var(--c-soft);display:block}
.wc-f input,.wc-t input[type=text],.wc-t select{width:100%;min-width:0;background:var(--c-panel);border:1px solid var(--c-line);border-radius:8px;padding:4px 6px;font-size:13px;outline:none;box-sizing:border-box}
.wc-f input:focus,.wc-t input:focus{border-color:var(--c-acc)}
.wc-t{margin:4px 0}.wc-t>label{display:block;font-size:12px;color:var(--c-soft);margin-bottom:2px}
.wc-ck{display:flex;align-items:center;gap:8px;margin:5px 0;font-size:13px;cursor:pointer}.wc-ck input{width:17px;height:17px;accent-color:var(--c-acc);flex:none}
.wc-ck small{color:var(--c-soft);font-size:11.5px}
.wc-note{font-size:12px;color:var(--c-soft);background:var(--c-panel);border-radius:10px;padding:7px 10px;margin:6px 0}
.wc-note.warn{background:#f1ddd6;color:#7a3a2c}
.wc-sl{margin:6px 0}.wc-sl>label{display:flex;justify-content:space-between;font-size:12.5px;color:var(--c-soft);margin-bottom:1px}
.wc-sl>label b{font-weight:600;color:var(--c-ink)}
.wc-sl input[type=range]{width:100%;accent-color:var(--c-acc);height:18px;margin:0}
.wc-pre{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}.wc-pre .acb{padding:4px 9px;border-radius:999px;font-size:12px}
.wc-play{position:sticky;top:-14px;z-index:3;background:var(--c-panel);padding:6px 0 4px;border-bottom:1px solid var(--c-line);margin-bottom:6px}
.wc-box{position:absolute;border:1px dashed #FFA03A;background:rgba(255,160,58,.12);pointer-events:none;z-index:4}
.wc-pop{position:absolute;z-index:30;width:330px;max-width:calc(100% - 20px);max-height:calc(100% - 20px);display:flex;flex-direction:column;background:var(--c-bg);border:1px solid var(--c-line);border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.28);overflow:hidden}
.wc-ph{display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--c-card);border-bottom:1px solid var(--c-line);cursor:move;font-weight:600;font-size:13.5px;user-select:none}
.wc-ph span{flex:1}.wc-ph button{border:0;background:transparent;font-size:16px;cursor:pointer;color:var(--c-soft)}
.wc-pb{overflow-y:auto;padding:8px 10px 10px}
.wc-gr{display:flex;align-items:center;gap:6px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:9px;padding:3px 6px;margin:3px 0;cursor:pointer;font-size:13px}
.wc-gr.sel{border-color:var(--c-acc);background:#e3ece9;box-shadow:inset 3px 0 0 var(--c-acc)}
.wc-gr .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.wc-gr .ct{font-size:11px;color:var(--c-soft);white-space:nowrap}
.wc-gr .sw{width:16px;height:16px;border-radius:5px;border:1px solid rgba(0,0,0,.3);flex:none}
.wc-two{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.wc-two input[type=color]{width:100%;height:28px;padding:0;border:1px solid var(--c-line);border-radius:7px;background:var(--c-panel)}
@media(max-width:760px){.wc-pop{width:calc(100% - 20px)}}
`;

/* ---------- Hilfen ---------- */
function toast(msg, err) { if (!S) return; const el = S.root.querySelector("#wc-toast"); el.textContent = msg; el.className = "ac-toast on" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => { if (el) el.className = "ac-toast"; }, 3200); }
function loadUi() { try { return JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch (e) { return {}; } }
function saveUi(o) { try { localStorage.setItem(UIKEY, JSON.stringify(Object.assign(loadUi(), o))); } catch (e) { /* leer */ } }
const gName = (id) => { const g = S.doc.groups.find((q) => q.id === id); return g ? g.name : "?"; };
function sec(id, title, body, sub) { const open = S.open[id] !== false && (S.open[id] || id === "obj" || id === "tool"); return '<div class="wc-sec' + (open ? " open" : "") + '"><button type="button" class="wc-sh" data-wsec="' + id + '">' + title + (sub ? "<small>" + sub + "</small>" : "") + '</button><div class="wc-sb">' + body + "</div></div>"; }
function ck(k, label, on, extra) { return '<label class="wc-ck"><input type="checkbox" data-wk="' + k + '"' + (on ? " checked" : "") + (extra || "") + "><span>" + label + "</span></label>"; }
function slid(attr, label, min, max, step, val, unit, log) {
  const pos = log ? Math.round(Math.log(val / min) / Math.log(max / min) * 1000) : val, mn = log ? 0 : min, mx = log ? 1000 : max, st = log ? 1 : step;
  return '<div class="wc-sl"><label>' + label + "<b>" + fmt(val, step) + (unit ? " " + unit : "") + '</b></label><input type="range" ' + attr + ' min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + pos + '" data-min="' + min + '" data-max="' + max + '" data-step="' + step + '" data-unit="' + (unit || "") + '"' + (log ? ' data-log="1"' : "") + "></div>";
}
function fmt(v, step) { const d = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3; return (+v).toLocaleString(AC.lang === "en" ? "en-US" : "de-DE", { minimumFractionDigits: 0, maximumFractionDigits: d }); }
function sliderVal(el) { const v = +el.value; if (!el.dataset.log) return v; const mn = +el.dataset.min, mx = +el.dataset.max, x = mn * Math.pow(mx / mn, v / 1000), st = +el.dataset.step; return st >= 1 ? Math.round(x) : Math.round(x / st) * st; }
function liveLabel(el, val) { const b = el.parentNode.querySelector("label b"); if (b) b.textContent = fmt(val, +el.dataset.step) + (el.dataset.unit ? " " + el.dataset.unit : ""); }

/* ---------- Oberfläche: Modell ---------- */
function objRows() {
  const d = S.doc, ed = S.ed; if (!d.objs.length) return '<div class="wc-note">' + T2("Noch kein Objekt. Füge unten eine Grundform ein oder lade die Beispiel-Pistole.", "No object yet. Add a basic shape below or load the example pistol.") + "</div>";
  return '<div class="wc-list">' + d.objs.map((o) => {
    const gs = new Set(o.mesh.f.map((f) => f.g | 0)), sw = gs.size === 1 ? DOC.gruppe(d, [...gs][0]).c : "#999";
    return '<div class="wc-row' + (o.id === ed.act ? " sel" : "") + '" data-wobj="' + o.id + '"><button type="button" class="wc-eye' + (o.vis === false ? " off" : "") + '" data-weye="' + o.id + '" title="' + T2("Sichtbar (auch im Export)", "Visible (also in export)") + '">' + (o.vis === false ? "◌" : "●") + '</button><span class="sw" style="background:' + sw + '"></span><span class="nm">' + esc(o.name) + '</span><span class="tg">' + (o.indiv ? "◆ " + T2("einzeln", "separate") + " " : "") + (o.mirror ? "⇋ " : "") + "</span></div>";
  }).join("") + "</div>";
}
function aktivBox() {
  const o = S.ed.o; if (!o) return "";
  const b = objektBox(o), c = b.c.map(cm), s = b.s.map(cm), pv = o.pivot ? o.pivot.map(cm) : null;
  return '<div class="wc-t"><label>' + T2("Name", "Name") + '</label><input type="text" maxlength="40" data-of="name" value="' + esc(o.name) + '"></div>' +
    ck("indiv", T2("Individuelles Mesh", "Separate mesh") + " <small>" + T2("– als eigenes Teil exportieren (z. B. Magazin)", "– export as its own part (e.g. magazine)") + "</small>", o.indiv) +
    (o.indiv ? ck("cut", T2("Schneidet Loch in den Körper", "Cuts a hole into the body") + " <small>" + T2("(Magazinschacht)", "(magazine well)") + "</small>", o.cut) : "") +
    ck("mirror", T2("Gespiegelt (links = rechts)", "Mirrored (left = right)") + " <small>" + T2("wie EuroFly", "like EuroFly") + "</small>", o.mirror) +
    '<div class="wc-f"><div><label>X ' + T2("Mitte", "centre") + ' (cm)</label><input type="number" step="0.1" data-of="p0" value="' + c[0] + '"></div><div><label>Y</label><input type="number" step="0.1" data-of="p1" value="' + c[1] + '"></div><div><label>Z</label><input type="number" step="0.1" data-of="p2" value="' + c[2] + '"></div></div>' +
    '<div class="wc-f"><div><label>' + T2("Breite X", "Width X") + ' (cm)</label><input type="number" step="0.1" min="0.1" data-of="s0" value="' + s[0] + '"></div><div><label>' + T2("Höhe Y", "Height Y") + '</label><input type="number" step="0.1" min="0.1" data-of="s1" value="' + s[1] + '"></div><div><label>' + T2("Länge Z", "Length Z") + '</label><input type="number" step="0.1" min="0.1" data-of="s2" value="' + s[2] + '"></div></div>' +
    (o.indiv ? '<div class="wc-note">' + T2("Drehpunkt (Ursprung des Teils für die Animation): ", "Pivot (origin of the part for animation): ") + "<b>" + (pv ? pv.join(" / ") + " cm" : T2("Mitte", "centre")) + '</b></div><div class="wc-btns"><button type="button" class="acb" data-wact="pv-mid">' + T2("Mitte", "Centre") + '</button><button type="button" class="acb" data-wact="pv-sel">' + T2("auf Auswahl", "to selection") + '</button><button type="button" class="acb" data-wact="pv-zero">' + T2("Nullpunkt", "Origin") + "</button></div>" : "");
}
function panelModell() {
  const ed = S.ed, d = S.doc, o = ed.o, st = ed.stats(), M = ed.modus;
  const objSec = sec("obj", "▣ " + T2("Objekte", "Objects"), objRows() +
    '<div class="wc-btns"><button type="button" class="acb" data-wadd="cube">＋ ' + T2("Würfel", "Cube") + '</button><button type="button" class="acb" data-wadd="sphere">＋ ' + T2("Kugel", "Sphere") + '</button><button type="button" class="acb" data-wadd="cylinder">＋ ' + T2("Zylinder", "Cylinder") + '</button></div>' +
    slid('data-wopt="seg"', T2("Segmente (Kugel, Zylinder)", "Segments (sphere, cylinder)"), 6, 48, 2, S.seg) +
    '<div class="wc-btns"><button type="button" class="acb" data-wact="dup"' + (o ? "" : " disabled") + '>⧉ ' + T2("Duplizieren", "Duplicate") + ' (Shift+D)</button><button type="button" class="acb" data-wact="delobj"' + (o ? "" : " disabled") + '>🗑 ' + T2("Löschen", "Delete") + '</button></div>' + aktivBox(), d.objs.length + "");
  const tools = sec("tool", "✎ " + T2("Auswahl und Werkzeuge", "Selection and tools"),
    '<div class="wc-modes">' + [[0, T2("Objekt", "Object") + " (0)"], [1, T2("Punkte", "Points") + " (1)"], [2, T2("Kanten", "Edges") + " (2)"], [3, T2("Flächen", "Faces") + " (3)"]].map((q) => '<button type="button" class="acb" data-wmode="' + q[0] + '" aria-pressed="' + (M === q[0]) + '">' + q[1] + "</button>").join("") + "</div>" +
    '<div class="wc-grid">' + [["G", "↔", T2("Verschieben", "Move"), "move"], ["S", "⤢", T2("Skalieren", "Scale"), "scale"], ["R", "⟳", T2("Drehen", "Rotate"), "rot"], ["E", "⇪", T2("Extrudieren", "Extrude"), "ext"], ["Ctrl+R", "▥", "Loop Cut", "loop"], ["X", "✕", T2("Löschen", "Delete"), "del"], ["A", "▦", T2("Alles", "All"), "all"], ["", "⇄", T2("Normalen drehen", "Flip normals"), "flip"], ["F", "◍", T2("Loch füllen", "Fill hole"), "fill"]]
      .map((q) => '<button type="button" class="acb" data-wtool="' + q[3] + '" title="' + q[0] + '"><b>' + q[1] + "</b>" + q[2] + (q[0] ? " (" + q[0] + ")" : "") + "</button>").join("") + "</div>" +
    '<div class="wc-note">' + T2("Bedienung wie im Flugzeug-Ersteller: Rechte Maus = drehen, Umschalt+rechte Maus = verschieben, Rad = Zoom. Beim Verschieben X/Y/Z = Achse sperren, Zahl tippen = genauer Wert (cm), Strg = einrasten, Alt+Klick = Kantenschleife, Strg+Klick = Bereich.", "Controls like the aircraft creator: right mouse = orbit, Shift+right mouse = pan, wheel = zoom. While moving: X/Y/Z lock the axis, type a number for an exact value (cm), Ctrl snaps, Alt+click = edge loop, Ctrl+click = range.") + "</div>", "");
  const nsel = ed.sel.size, gOpts = d.groups.map((g) => '<option value="' + g.id + '"' + (g.id === S.gSel ? " selected" : "") + ">" + esc(g.name) + "</option>").join("");
  const flaechen = sec("faces", "◧ " + T2("Flächengruppen und Material", "Face groups and material"),
    '<div class="wc-note">' + (M === 3 ? nsel + " " + T2("Fläche(n) gewählt", "face(s) selected") : T2("Zum Zuweisen in den Flächen-Modus (3) wechseln und Flächen wählen.", "To assign, switch to face mode (3) and select faces.")) + "</div>" +
    '<div class="wc-t"><label>' + T2("Gruppe", "Group") + '</label><select data-wgsel>' + gOpts + '</select></div><div class="wc-btns"><button type="button" class="acb pri" data-wact="assign">' + T2("Auswahl dieser Gruppe zuweisen", "Assign selection to this group") + '</button><button type="button" class="acb" data-wact="gpop">' + T2("Flächengruppen-Fenster", "Face group window") + "</button></div>", d.groups.length + "");
  const hilfen = sec("help", "☰ " + T2("Hilfen", "Helpers"), ck("glide", T2("Auf der Fläche gleiten", "Glide on the surface") + " (K)", ed.gleiten) + ck("prop", T2("Proportional bearbeiten", "Proportional editing") + " (O)", ed.prop) +
    (ed.prop ? slid('data-wopt="propR"', T2("Radius", "Radius"), 0.5, 60, 0.5, Math.round(ed.propR * 1000) / 10, "cm") + slid('data-wopt="propH"', T2("Härte", "Hardness"), 0, 1, 0.01, ed.propH, "") : ""), "");
  const ansicht = sec("view", "◐ " + T2("Ansicht", "View"), '<div class="wc-btns">' + [["front", T2("Vorne", "Front") + " (1)"], ["side", T2("Seite", "Side") + " (3)"], ["top", T2("Oben", "Top") + " (7)"], ["free", T2("Frei", "Free")], ["fit", T2("Alles zeigen", "Show all")]].map((q) => '<button type="button" class="acb" data-wview="' + q[0] + '">' + q[1] + "</button>").join("") + "</div>" +
    ck("xray", T2("Röntgen (durchsichtig)", "X-ray (see-through)"), ed.xray) + ck("grid", T2("Raster und Achsen", "Grid and axes"), ed.gridOn) + ck("ruler", T2("Lineal 30 cm (Größenvergleich)", "30 cm ruler (size reference)"), S.ref.ruler) + ck("human", T2("Mensch 1,80 m (Größenvergleich)", "Human 1.80 m (size reference)"), S.ref.human) + ck("prev", T2("Clipping-Vorschau (so wird exportiert)", "Clipping preview (what gets exported)"), ed.vorschau), "");
  const E = S.last, warn = E && E.warn.length ? '<div class="wc-note warn">' + E.warn.map(warnText).join("<br>") + "</div>" : "";
  const prevInfo = ed.vorschau && ed.prev ? '<div class="wc-note">' + T2("Vorschau", "Preview") + ": <b>" + ed.prev.trisIn + " → " + ed.prev.trisOut + "</b> " + T2("Dreiecke", "triangles") + (ed.prev.parts.length > 1 ? " · " + ed.prev.parts.length + " " + T2("Meshes", "meshes") : "") + "</div>" + (ed.prev.warn.length ? '<div class="wc-note warn">' + ed.prev.warn.map(warnText).join("<br>") + "</div>" : "") : "";
  const exp = sec("exp", "⬇ " + T2("Export", "Export"), '<div class="wc-t"><label>' + T2("Mündung zeigt nach", "Muzzle points to") + '</label><select data-wk="fwd"><option value="z"' + (d.fwd === "z" ? " selected" : "") + ">+Z (" + T2("Standard", "default") + ')</option><option value="x"' + (d.fwd === "x" ? " selected" : "") + ">+X (" + T2("wie der alte Waffen-Creator", "like the old weapon creator") + ')</option><option value="-z"' + (d.fwd === "-z" ? " selected" : "") + ">−Z</option></select></div>" +
    ck("clip", T2("Objekte beim Export zu einer Form vereinigen (Clipping)", "Merge objects into one shape on export (clipping)"), S.clip) + prevInfo +
    '<div class="wc-btns"><button type="button" class="acb pri" data-wact="export">⬇ ' + T2("Als GLB exportieren", "Export as GLB") + '</button></div>' +
    (E ? '<div class="wc-note">' + T2("Zuletzt", "Last") + ": <b>" + E.trisIn + " → " + E.trisOut + "</b> " + T2("Dreiecke", "triangles") + " · " + E.meshes + " Mesh" + (E.meshes === 1 ? "" : "es") + "</div>" + warn : ""), "");
  const proj = sec("proj", "📄 " + T2("Projekt", "Project"), '<div class="wc-btns"><button type="button" class="acb" data-wact="example">' + T2("Beispiel-Pistole laden", "Load example pistol") + '</button><button type="button" class="acb" data-wact="new">' + T2("Neu (leer)", "New (empty)") + '</button></div><div class="wc-note">' + T2("Modell: ", "Model: ") + st.tris + " " + T2("Dreiecke", "triangles") + " · " + st.verts + " " + T2("Punkte", "points") + "</div>", "");
  return objSec + tools + flaechen + hilfen + ansicht + exp + proj;
}
function warnText(w) {
  if (w.k === "open") return "⚠ " + T2("„", "“") + esc(w.n) + T2("“ ist nicht geschlossen (Loch im Netz) und wird deshalb nicht mit den anderen vereinigt.", "” is not closed (hole in the mesh) and is not merged with the others.");
  if (w.k === "openI") return "⚠ " + T2("„", "“") + esc(w.n) + T2("“ ist nicht geschlossen; das Loch im Körper wird deshalb nicht geschnitten.", "” is not closed; its hole in the body is not cut.");
  return "⚠ " + T2("Zu komplett für das Vereinigen: ", "Too complex to merge: ") + esc(w.n) + " – " + T2("diese Objekte bleiben ungeschnitten.", "these objects stay uncut.");
}

/* ---------- Oberfläche: Sound ---------- */
function ctrlHtml(c) {
  const v = S.P[c.k], lab = tl(c.l);
  if (c.bool) return '<label class="wc-ck"><input type="checkbox" data-sk="' + c.k + '"' + (v ? " checked" : "") + "><span>" + lab + "</span></label>";
  if (c.sel) return '<div class="wc-t"><label>' + lab + '</label><select data-sk="' + c.k + '">' + c.sel.map((o) => '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + ">" + esc(tl(o[1])) + "</option>").join("") + "</select></div>";
  return slid('data-sk="' + c.k + '"', lab, c.min, c.max, c.step, v, c.u || "", c.log);
}
function panelSound() {
  const P = S.P, run = S.sp && S.sp.laeuft;
  const play = '<div class="wc-play"><div class="wc-btns"><button type="button" class="acb pri" data-sact="auto">' + (run ? "■ " + T2("Stopp", "Stop") : "▶ " + T2("Dauerfeuer", "Full auto")) + '</button><button type="button" class="acb" data-sact="one">● ' + T2("Einzelschuss", "Single shot") + '</button><span class="tg" style="font-size:12px;color:var(--c-soft)">' + (S.snBusy ? T2("rechnet …", "rendering …") : "") + "</span></div>" +
    slid('data-sopt="rpm"', T2("Feuerrate", "Rate of fire"), 20, 1500, 1, S.rpm, T2("Schuss/min", "rpm"), true) + "</div>";
  const pre = '<div class="wc-pre">' + SND.PRESETS.map((p) => '<button type="button" class="acb" data-spre="' + p.id + '">' + esc(tl(p.t)) + "</button>").join("") + "</div>";
  const exp = '<div class="wc-btns"><button type="button" class="acb" data-sact="wav1">⬇ WAV ' + T2("Einzelschuss", "single shot") + '</button><button type="button" class="acb" data-sact="wavN">⬇ WAV ' + T2("Dauerfeuer", "full auto") + "</button></div>" + slid('data-sopt="dauer"', T2("Länge des Dauerfeuers", "Full-auto length"), 1, 20, 0.5, S.dauer, "s") +
    slid('data-sopt="burst"', T2("Salve (Schüsse beim Abspielen, 0 = endlos)", "Burst (shots when playing, 0 = endless)"), 0, 60, 1, S.burst, "");
  const secs = SND.SECTIONS.filter((s) => s.fx === "all" || s.fx === P.type).map((s) => sec("s_" + s.id, tl(s.t), (s.tip ? '<div class="wc-note">' + esc(tl(s.tip)) + "</div>" : "") + s.c.map(ctrlHtml).join(""), "")).join("");
  return play + sec("s_pre", "🎚 " + T2("Vorlagen", "Presets"), pre, "") + sec("s_exp", "⬇ " + T2("Export und Salve", "Export and burst"), exp, "") + secs;
}
function panel() {
  if (!S) return; const el = S.root.querySelector("#wc-panel"); if (!el) return;
  const sc = el.parentNode.scrollTop; el.innerHTML = S.tab === "modell" ? panelModell() : panelSound(); el.parentNode.scrollTop = sc;
  S.root.querySelectorAll("[data-wtab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.wtab === S.tab ? "true" : "false"));
  const u = S.root.querySelector("#wc-undo"), r = S.root.querySelector("#wc-redo"); if (u) u.disabled = !S.ed.canUndo; if (r) r.disabled = !S.ed.canRedo;
  S.root.querySelector("#wc-vtools").style.display = S.tab === "modell" ? "" : "none"; S.root.querySelector("#wc-hint").style.display = S.tab === "modell" ? "" : "none";
  const dn = S.root.querySelector("#wc-name"); if (dn && document.activeElement !== dn) dn.value = S.doc.name;
  popup(); stat();
}
let panelQ = 0; function panelSoon() { if (panelQ) return; panelQ = requestAnimationFrame(() => { panelQ = 0; panel(); }); }
function stat() {
  if (!S) return; const st = S.ed.stats(), el = S.root.querySelector("#wc-stat"); if (!el) return;
  el.innerHTML = S.tab === "sound" ? "<b>" + T2("Sound", "Sound") + "</b> · " + (S.P.type === "en" ? T2("Energiewaffe", "energy weapon") : T2("Schusswaffe", "firearm")) + " · " + S.rpm + " rpm" : "<b>" + S.doc.objs.length + "</b> " + T2("Objekte", "objects") + " · <b>" + st.tris + "</b> " + T2("Dreiecke", "triangles") + (S.ed.o ? " · " + T2("aktiv", "active") + ": <b>" + esc(S.ed.o.name) + "</b> (" + [T2("Objekt", "object"), T2("Punkte", "points"), T2("Kanten", "edges"), T2("Flächen", "faces")][S.ed.modus] + ")" : "");
}
/* ---------- Flächengruppen-Fenster ---------- */
function popup() {
  if (!S) return; const host = S.root.querySelector("#wc-pop"); if (!host) return;
  if (!S.pop) { host.hidden = true; return; } host.hidden = false; const d = S.doc, ed = S.ed, o = ed.o;
  const tot = new Map(), mine = new Map(); d.objs.forEach((q) => q.mesh.f.forEach((f) => { const g = f.g | 0; tot.set(g, (tot.get(g) || 0) + 1); if (q === o) mine.set(g, (mine.get(g) || 0) + 1); }));
  const gs = DOC.gruppe(d, S.gSel), m = ed.modus === 3 ? ed.sel.size : 0;
  const rows = d.groups.map((g) => '<div class="wc-gr' + (g.id === S.gSel ? " sel" : "") + '" data-wgr="' + g.id + '"><span class="sw" style="background:' + g.c + '"></span><span class="nm">' + esc(g.name) + '</span><span class="ct">' + (mine.get(g.id) || 0) + " / " + (tot.get(g.id) || 0) + "</span></div>").join("");
  const body = host.querySelector(".wc-pb"), sc = body.scrollTop;
  body.innerHTML = '<div class="wc-note">' + T2("Zahlen: Flächen in diesem Objekt / im ganzen Modell. Jede Gruppe hat ein gemeinsames Material.", "Numbers: faces in this object / in the whole model. Each group has one shared material.") + "</div>" + rows +
    '<div class="wc-btns"><button type="button" class="acb" data-wact="gsel">' + T2("Gruppe wählen", "Select group") + '</button><button type="button" class="acb" data-wact="gselAdd">' + T2("dazu wählen", "add to selection") + '</button><button type="button" class="acb pri" data-wact="assign"' + (m ? "" : " disabled") + ">" + T2("Zuweisen", "Assign") + (m ? " (" + m + ")" : "") + '</button></div>' +
    '<div class="wc-btns"><button type="button" class="acb" data-wact="gnew">＋ ' + T2("Neue Gruppe", "New group") + '</button><button type="button" class="acb" data-wact="gnewSel"' + (m ? "" : " disabled") + ">＋ " + T2("aus Auswahl", "from selection") + '</button><button type="button" class="acb" data-wact="gdel"' + (gs.id === 0 ? " disabled" : "") + ">🗑 " + T2("Löschen", "Delete") + '</button></div>' +
    '<div class="acl" style="margin-top:10px">' + T2("Material der Gruppe", "Group material") + '</div><div class="wc-t"><label>' + T2("Name", "Name") + '</label><input type="text" maxlength="40" data-gf="name" value="' + esc(gs.name) + '"></div>' +
    '<div class="wc-two"><div class="wc-t"><label>' + T2("Farbe", "Colour") + '</label><input type="color" data-gf="c" value="' + gs.c + '"></div><div class="wc-t"><label>' + T2("Leuchtfarbe", "Glow colour") + '</label><input type="color" data-gf="e" value="' + (gs.e || "#ffffff") + '"></div></div>' +
    slid('data-gf="r"', T2("Rauheit", "Roughness"), 0, 1, 0.01, gs.r, "") + slid('data-gf="m"', T2("Metall", "Metal"), 0, 1, 0.01, gs.m, "") + slid('data-gf="ei"', T2("Leuchten", "Emission"), 0, 10, 0.1, gs.ei, "");
  body.scrollTop = sc;
}
function popPos(x, y) { const el = S.root.querySelector("#wc-pop"), v = S.root.querySelector(".ac-view").getBoundingClientRect(); S.popXY = [Math.max(0, Math.min(v.width - 120, x)), Math.max(0, Math.min(v.height - 40, y))]; el.style.left = S.popXY[0] + "px"; el.style.top = S.popXY[1] + "px"; }

/* ---------- Aktionen ---------- */
function setDoc(doc) { S.doc = doc; S.P = SND.bereinigeP(doc.sound); S.gSel = 0; S.last = null; S.ed.setDoc(doc); S.snDirty = true; S.changed = false; panel(); }
function chg() { if (!S) return; S.changed = true; const u = S.root.querySelector("#wc-undo"), r = S.root.querySelector("#wc-redo"); if (u) u.disabled = !S.ed.canUndo; if (r) r.disabled = !S.ed.canRedo; stat(); }
function dateiName() { return Store.safeName(S.doc.name, "Waffe"); }
async function exportGLB() {
  const d = S.doc; if (!d.objs.some((o) => o.vis !== false && o.mesh.f.length)) { toast(T2("Nichts zu exportieren – erst Objekte einfügen.", "Nothing to export – add objects first."), true); return; }
  S.ed.cancel(); toast(T2("Rechnet …", "Working …")); await new Promise((r) => setTimeout(r, 30));
  try {
    const res = baueExport(Object.assign({}, d, { partName: d.name ? Store.safeName(d.name, "Waffe") : "Waffe" }), { fwd: d.fwd, winkel: 35, clip: S.clip }), nm = dateiName();
    if (!res.parts.length) { toast(T2("Nichts zu exportieren.", "Nothing to export."), true); return; }
    const glb = await buildGLB(res.parts, { name: nm }); Store.download(nm + ".glb", glb, "model/gltf-binary");
    S.last = { trisIn: res.trisIn, trisOut: res.trisOut, warn: res.warn, meshes: res.parts.length };
    toast(T2("Exportiert", "Exported") + " · " + nm + ".glb · " + res.trisOut + " " + T2("Dreiecke", "triangles") + (res.parts.length > 1 ? " · " + res.parts.length + " Meshes" : "") + (res.warn.length ? " · ⚠" : "")); panel();
  } catch (e) { console.error(e); toast(String(e.message || e), true); }
}
function saveFile() {
  S.doc.sound = Object.assign({}, S.P); const text = DOC.alsText(S.doc); Store.download(dateiName() + ".acweapon.json", text, "application/json"); S.changed = false; toast(T2("Projekt gespeichert", "Project saved")); return Promise.resolve();
}
async function loadFile(f) {
  try {
    const o = JSON.parse(await f.text());
    if (o && o.format === "colorspace-asset-project") { toast(T2("Das ist ein Projekt aus dem alten Waffen-Creator (bis v0.23) – es passt nicht zum neuen Modellier-Creator.", "That is a project from the old weapon creator (up to v0.23) – it does not fit the new modelling creator."), true); return; }
    if (!o || o.format !== DOC.FORMAT || !o.doc) throw new Error("format");
    setDoc(DOC.bereinige(o.doc)); S.ed.fit(); toast(T2("Projekt geladen", "Project loaded"));
  } catch (e) { console.error(e); toast(T2("Datei konnte nicht gelesen werden.", "File could not be read."), true); }
}
function confirmDiscard(fn) { if (!S.changed) { fn(); return; } if (window.confirm(T2("Es gibt ungespeicherte Änderungen. Trotzdem fortfahren?", "There are unsaved changes. Continue anyway?"))) fn(); }
function modellAktion(a) {
  const ed = S.ed, o = ed.o;
  if (a === "dup") { if (o) { ed.objektKopie(o.id); ed.commit(); } } else if (a === "delobj") { if (o) ed.objektLoeschen(o.id); }
  else if (a === "assign") { ed.zuweisen(S.gSel); }
  else if (a === "gpop") { S.pop = !S.pop; if (S.pop && !S.popXY) popPos(12, 60); panel(); }
  else if (a === "export") exportGLB();
  else if (a === "example") confirmDiscard(() => { const d = DOC.beispielPistole(); setDoc(d); S.ed.fit(); toast(T2("Beispiel-Pistole geladen", "Example pistol loaded")); })
  else if (a === "new") confirmDiscard(() => { setDoc(DOC.neuesDoc()); })
  else if (a === "gsel") ed.waehleGruppe(S.gSel, false); else if (a === "gselAdd") ed.waehleGruppe(S.gSel, true)
  else if (a === "gnew" || a === "gnewSel") { const g = DOC.neueGruppe(S.doc, T2("Gruppe", "Group") + " " + S.doc.nextG, "#" + [0, 0, 0].map(() => (80 + Math.floor(Math.random() * 120)).toString(16)).join("")); S.gSel = g.id; if (a === "gnewSel") ed.zuweisen(g.id); else ed.gruppenGeaendert(); }
  else if (a === "gdel") { if (S.gSel === 0) return; const id = S.gSel; S.doc.objs.forEach((q) => q.mesh.f.forEach((f) => { if ((f.g | 0) === id) f.g = 0; })); S.doc.groups = S.doc.groups.filter((g) => g.id !== id); S.gSel = 0; ed.gruppenGeaendert(); }
  else if (a === "pv-mid" || a === "pv-zero" || a === "pv-sel") {
    if (!o) return; if (a === "pv-mid") o.pivot = null; else if (a === "pv-zero") o.pivot = [0, 0, 0];
    else { const vs = ed.selVerts(); if (!vs.size) { toast(T2("Erst Punkte, Kanten oder Flächen wählen.", "Select points, edges or faces first."), true); return; } const c = [0, 0, 0]; vs.forEach((i) => { const p = o.mesh.p[i]; c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }); o.pivot = c.map((v) => Math.round(v / vs.size * 1e4) / 1e4); }
    ed.kaefig(); ed.commit(); panel();
  }
}
function tool(t) {
  const ed = S.ed; ed.cv.focus();
  if (t === "move") ed.start("G"); else if (t === "scale") ed.start("S"); else if (t === "rot") ed.start("R"); else if (t === "ext") ed.extrudieren(); else if (t === "loop") ed.loopStart(); else if (t === "del") ed.loeschen(); else if (t === "all") ed.alles(); else if (t === "flip") ed.umdrehen(); else if (t === "fill") ed.fuellen();
}
/* Objekteigenschaften ändern (Name, Haken, Maße) */
function objFeld(k, el, fertig) {
  const ed = S.ed, o = ed.o; if (!o) return;
  if (k === "name") { if (!fertig) return; o.name = (el.value || "").trim().slice(0, 40) || o.name; ed.objektGeaendert(o.id); return; }
  if (!fertig) return; const v = parseFloat(String(el.value).replace(",", "."));
  if (!isFinite(v)) { panel(); return; }
  if (k[0] === "p") { const b = objektBox(o), c = b.c.slice(); c[+k[1]] = v / 100; DOC.setzeMitte(o, c); }
  else { const s = [0, 0, 0]; s[+k[1]] = Math.max(0.001, v / 100); DOC.setzeMasse(o, s); }
  ed.geometrieGeaendert(o.id);
}
function onInput(e) {
  const t = e.target; if (!S) return; const fertig = e.type === "change";
  if (t.dataset.of) { objFeld(t.dataset.of, t, fertig); return; }
  if (t.dataset.gf) {   // Material der Gruppe
    const g = DOC.gruppe(S.doc, S.gSel), k = t.dataset.gf; if (k === "name") { if (fertig) { g.name = t.value.trim().slice(0, 40) || g.name; S.ed.gruppenGeaendert(); } return; }
    if (t.type === "range") { const v = sliderVal(t); g[k] = v; liveLabel(t, v); } else g[k] = t.value;
    S.ed.materialGeaendert(); if (fertig) { S.ed.commit(); popup(); } return;
  }
  if (t.dataset.wopt) {
    const v = sliderVal(t); liveLabel(t, v);
    if (t.dataset.wopt === "seg") S.seg = v; else if (t.dataset.wopt === "propR") { S.ed.propR = v / 100; S.ed.propSave(); S.ed.kaefig(); } else if (t.dataset.wopt === "propH") { S.ed.propH = v; S.ed.propSave(); }
    return;
  }
  if (t.dataset.sopt) {
    const v = sliderVal(t); liveLabel(t, v);
    if (t.dataset.sopt === "rpm") { S.rpm = v; if (S.sp) S.sp.rpm = v; stat(); } else if (t.dataset.sopt === "dauer") S.dauer = v; else if (t.dataset.sopt === "burst") S.burst = v;
    return;
  }
  if (t.dataset.sk) {
    const k = t.dataset.sk; let v; if (t.type === "range") { v = sliderVal(t); liveLabel(t, v); } else if (t.type === "checkbox") v = t.checked; else v = t.value;
    S.P[k] = v; S.changed = true; soundNeu(); if (k === "type" && fertig) panel(); return;
  }
  if (!fertig) return;
  if (t.dataset.wk) {
    const k = t.dataset.wk, ed = S.ed, o = ed.o;
    if (k === "fwd") { S.doc.fwd = t.value; ed.commit(); }
    else if (k === "clip") { S.clip = t.checked; saveUi({ clip: S.clip }); ed.vorschauNeu(); }
    else if (k === "xray") ed.setXray(t.checked); else if (k === "grid") ed.setGrid(t.checked); else if (k === "ruler" || k === "human") { S.ref[k] = t.checked; ed.setRef(S.ref.human, S.ref.ruler); } else if (k === "prev") ed.vorschauSetzen(t.checked);
    else if (k === "glide") ed.gleitenSetzen(t.checked); else if (k === "prop") { ed.propToggle(); }
    else if (o && (k === "indiv" || k === "cut")) { o[k] = t.checked; ed.objektGeaendert(o.id); }
    else if (o && k === "mirror") { DOC.setzeSpiegel(o, t.checked); ed.sel = new Set(); ed.geometrieGeaendert(o.id); }
    panel(); return;
  }
  if (t.dataset.wgsel !== undefined) { S.gSel = +t.value; popup(); }
}
function onClick(e) {
  const q = (s) => e.target.closest(s); let b = q("[data-wsec]");
  if (b) { const id = b.dataset.wsec, open = b.parentNode.classList.contains("open"); S.open[id] = !open; b.parentNode.classList.toggle("open", !open); return; }
  if ((b = q("[data-weye]"))) { const o = DOC.objektMitId(S.doc, +b.dataset.weye); if (o) { o.vis = o.vis === false; S.ed.objektGeaendert(o.id); } e.stopPropagation(); return; }
  if ((b = q("[data-wobj]"))) { S.ed.setActive(+b.dataset.wobj); return; }
  if ((b = q("[data-wadd]"))) { const k = b.dataset.wadd, o = S.ed.objektHinzu(k, { n: S.seg, g: S.gSel }); S.ed.cv.focus(); if (S.doc.objs.length === 1) S.ed.fit(); return; }
  if ((b = q("[data-wmode]"))) { S.ed.setModus(+b.dataset.wmode); S.ed.lastModus = +b.dataset.wmode || S.ed.lastModus; return; }
  if ((b = q("[data-wtool]"))) { tool(b.dataset.wtool); return; }
  if ((b = q("[data-wview]"))) { if (b.dataset.wview === "fit") S.ed.fit(); else S.ed.ansicht(b.dataset.wview); return; }
  if ((b = q("[data-wgr]"))) { S.gSel = +b.dataset.wgr; popup(); const sel = S.root.querySelector("[data-wgsel]"); if (sel) sel.value = S.gSel; return; }
  if ((b = q("[data-wact]"))) { modellAktion(b.dataset.wact); return; }
  if ((b = q("[data-wtab]"))) { S.tab = b.dataset.wtab; if (S.tab === "sound") soundVorbereiten(); panel(); return; }
  if ((b = q("[data-spre]"))) { const id = b.dataset.spre, v = SND.PRESETS.find((p) => p.id === id); S.P = SND.vorlage(id); S.rpm = v.rpm; S.changed = true; panel(); soundNeu(true); return; }
  if ((b = q("[data-sact]"))) { soundAktion(b.dataset.sact); return; }
  if ((b = q("[data-tact]"))) { const a = b.dataset.tact; if (a === "back") S.api.back(); else if (a === "undo") S.ed.undo(); else if (a === "redo") S.ed.redo(); else if (a === "save") saveFile(); else if (a === "load") S.root.querySelector("#wc-file").click(); else if (a === "export") { if (S.tab === "sound") soundAktion("wav1"); else exportGLB(); } else if (a === "popclose") { S.pop = false; popup(); } }
}
/* ---------- Sound ---------- */
function soundVorbereiten() { if (!S.sp) { S.sp = new SND.Spieler(); S.sp.onTick = () => { if (S) panelSoon(); }; } if (S.snDirty || !S.vars) soundNeu(false); }
function soundNeu(spiele) {
  S.snDirty = true; clearTimeout(S.snT);
  S.snT = setTimeout(async () => {
    if (!S) return; const tok = ++S.snTok; S.snBusy = true; panelBusy();
    try { const v = await SND.renderVarianten(S.P, 6, S.P.ms_norm); if (!S || tok !== S.snTok) return; S.vars = v; S.snDirty = false; if (S.sp && S.sp.ctx) S.sp.setze(v); else S.varsNeu = true; }
    catch (er) { console.error(er); toast(String(er.message || er), true); }
    S.snBusy = false; panelBusy(); if (spiele && S) soundAktion("one");
  }, spiele ? 10 : 200);
}
function panelBusy() { const el = S && S.root.querySelector(".wc-play .tg"); if (el) el.textContent = S.snBusy ? T2("rechnet …", "rendering …") : ""; }
async function bereit() { for (let i = 0; i < 200 && (S.snDirty || S.snBusy || !S.vars); i++) { if (!S.snBusy && S.snDirty) { clearTimeout(S.snT); S.snDirty = false; const tok = ++S.snTok; S.snBusy = true; try { S.vars = await SND.renderVarianten(S.P, 6, S.P.ms_norm); } catch (e) { console.error(e); } S.snBusy = false; if (tok === S.snTok) { if (S.sp && S.sp.ctx) S.sp.setze(S.vars); } } else await new Promise((r) => setTimeout(r, 25)); } return !!S.vars; }
async function soundAktion(a) {
  if (!S.sp) soundVorbereiten(); const sp = S.sp;
  if (a === "auto") { if (sp.laeuft) { sp.stop(); panel(); return; } sp.sicher(); if (!(await bereit())) return; if (S.varsNeu || !sp.bufs.length) { sp.setze(S.vars); S.varsNeu = false; } sp.start(S.rpm, S.burst); panel(); return; }
  if (a === "one") { sp.sicher(); if (!(await bereit())) return; if (S.varsNeu || !sp.bufs.length) { sp.setze(S.vars); S.varsNeu = false; } sp.einzel(); return; }
  if (a === "wav1" || a === "wavN") {
    if (!(await bereit())) return; const nm = dateiName();
    if (a === "wav1") { Store.download(nm + "_Schuss.wav", SND.wav(S.vars[0]), "audio/wav"); toast(T2("Exportiert", "Exported") + " · " + nm + "_Schuss.wav"); }
    else { const d = SND.dauerfeuer(S.vars, S.rpm, S.dauer, 800); Store.download(nm + "_Dauerfeuer_" + S.rpm + "rpm.wav", SND.wav(d), "audio/wav"); toast(T2("Exportiert", "Exported") + " · " + nm + "_Dauerfeuer_" + S.rpm + "rpm.wav · " + (d.length / SND.SR).toFixed(1) + " s"); }
  }
}
/* ---------- Tastatur ---------- */
function onKey(e) {
  if (!S) return; const t = e.target, tag = t && t.tagName; if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && !["range", "checkbox", "button"].includes(t.type))) return;
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") { e.preventDefault(); saveFile(); return; }
  if (S.tab === "sound") { if (e.code === "Space" && tag !== "BUTTON") { e.preventDefault(); soundAktion("auto"); } return; }
  if (tag === "BUTTON" && (e.code === "Space" || e.code === "Enter")) return;
  if (S.ed.key(e)) e.preventDefault();
}

/* ---------- Einhängen ---------- */
export function mount(host, api) {
  unmount(); const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  host.innerHTML = '<div class="ace" style="height:100%"><header class="ac-top"><button type="button" class="acb gh" data-tact="back">← <span>' + T2("Menü", "Menu") + '</span></button>' +
    '<div class="ac-title"><div class="acm-ico">' + (api.icon || "") + '</div><span>Weapon Creator <small>Asset Creator v' + AC.VERSION + '</small></span></div><div style="display:flex;gap:8px"><button type="button" class="acb" data-tact="save" title="' + T2("Projekt als Datei speichern (Strg+S)", "Save the project as a file (Ctrl+S)") + '">💾 ' + T2("Speichern", "Save") + '</button><button type="button" class="acb" data-tact="load">📂 ' + T2("Laden", "Load") + '</button><button type="button" class="acb pri" data-tact="export">⬇ ' + T2("Exportieren", "Export") + '</button></div></header>' +
    '<div class="ac-main"><aside class="ac-side"><div class="acp"><input type="text" id="wc-name" maxlength="60" placeholder="' + T2("Name der Waffe", "Weapon name") + '"><button type="button" class="acb" data-tact="undo" id="wc-undo" title="Ctrl+Z">↶ ' + T2("Zurück", "Undo") + '</button><button type="button" class="acb" data-tact="redo" id="wc-redo" title="Ctrl+Y">↷ ' + T2("Vor", "Redo") + '</button></div>' +
    '<div class="wc-tabs" role="tablist"><button type="button" data-wtab="modell">🔫 ' + T2("Modell", "Model") + '</button><button type="button" data-wtab="sound">🔊 ' + T2("Sound", "Sound") + '</button></div><div id="wc-panel"></div><input type="file" id="wc-file" accept=".json,application/json" hidden></aside>' +
    '<section class="ac-view"><div class="ac-cv" id="wc-cv"></div><div class="ac-tools" id="wc-vtools"><button type="button" class="acb" data-wview="front">' + T2("Vorne", "Front") + '</button><button type="button" class="acb" data-wview="side">' + T2("Seite", "Side") + '</button><button type="button" class="acb" data-wview="top">' + T2("Oben", "Top") + '</button><button type="button" class="acb" data-wview="fit">⌖ ' + T2("Alles", "All") + '</button></div>' +
    '<div class="wc-pop" id="wc-pop" hidden><div class="wc-ph" id="wc-ph"><span>◧ ' + T2("Flächengruppen", "Face groups") + '</span><button type="button" data-tact="popclose">✕</button></div><div class="wc-pb"></div></div>' +
    '<div class="ac-stat" id="wc-stat"></div><div class="ac-hint" id="wc-hint"></div><div class="ac-toast" id="wc-toast"></div></section></div></div>';
  const ui = loadUi();
  S = { host: host, root: host, api: api, style: st, tab: "modell", open: { s_pre: true, s_exp: true, s_crack: true, s_ene: true }, seg: 16, gSel: 0, pop: false, popXY: null, clip: ui.clip !== false, ref: { ruler: true, human: false }, last: null, changed: false, P: SND.defaults(), rpm: 600, dauer: 3, burst: 0, vars: null, snDirty: true, snBusy: false, snTok: 0, sp: null };
  S.doc = DOC.neuesDoc();
  S.ed = new Modeller(host.querySelector("#wc-cv"), { ui: () => ui, saveUi: saveUi, status: (t) => { const h = host.querySelector("#wc-hint"); if (h) h.textContent = t; }, panel: panelSoon, change: chg, toast: toast, aktiveGruppe: () => S.gSel });
  S.ed.setDoc(S.doc); S.changed = false; S.ed.setGrid(true); S.ed.status();
  host.addEventListener("click", onClick); host.addEventListener("input", onInput); host.addEventListener("change", (e) => { if (e.target.id === "wc-file") { if (e.target.files[0]) loadFile(e.target.files[0]); e.target.value = ""; return; } onInput(e); });
  host.querySelector("#wc-name").addEventListener("input", (e) => { S.doc.name = e.target.value; S.changed = true; });
  const ph = host.querySelector("#wc-ph"); ph.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; const r = host.querySelector("#wc-pop").getBoundingClientRect(), v = host.querySelector(".ac-view").getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; ph.setPointerCapture(e.pointerId); const mv = (ev) => popPos(ev.clientX - v.left - dx, ev.clientY - v.top - dy), up = () => { ph.removeEventListener("pointermove", mv); ph.removeEventListener("pointerup", up); }; ph.addEventListener("pointermove", mv); ph.addEventListener("pointerup", up); });
  window.addEventListener("keydown", onKey); panel();
}
export function unmount() {
  if (!S) return; clearTimeout(S.snT); clearTimeout(toastT); if (panelQ) cancelAnimationFrame(panelQ); panelQ = 0;
  window.removeEventListener("keydown", onKey); if (S.sp) S.sp.close(); S.ed.dispose(); if (S.style.parentNode) S.style.parentNode.removeChild(S.style); S.host.innerHTML = ""; S = null;
}
export function isDirty() { return !!(S && S.changed); }
export function saveFileApp() { return S ? saveFile() : Promise.resolve(); }
export function _debug() { return S; }
export const _api = { exportGLB: () => exportGLB(), setDoc: (d) => setDoc(d), tool: (t) => tool(t), panel: () => panel(), soundNeu: () => soundNeu(), bereit: () => bereit() };
