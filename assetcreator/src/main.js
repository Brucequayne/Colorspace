// ===== main.js · Hülle des Asset Creators: Startmenü, Editor, Aufbau, Export, Autospeicher =====
// Seit v0.11: eigenes Vollbild (ohne Color-Space-Kopfzeile), Startmenü mit allen Creators, Creme-Design.
import { AC, EDITORS, L2, t, tl, addTexts, fmt, defaultsOf, sanitize, editorById } from "ac/core.js";
import { PLANNED } from "ac/editors/index.js";
import { createViewport } from "ac/viewport.js";
import { createPanel } from "ac/panel.js";
import { buildGLB } from "ac/glb.js";
import * as Store from "ac/store.js";

addTexts({
  roll: L2("Würfeln", "Roll"), undo: L2("Rückgängig", "Undo"), redo: L2("Wiederholen", "Redo"), nw: L2("Neu", "New"),
  pname: L2("Asset-Name", "Asset name"), preset: L2("Vorlagen", "Presets"),
  glb: L2("Als GLB exportieren", "Export as GLB"), psave: L2("Speichern", "Save"), pload: L2("Laden", "Load"),
  psaveT: L2("Projekt als Datei speichern", "Save project as a file"), ploadT: L2("Projektdatei laden", "Load a project file"),
  soon: L2("Kommt bald", "Coming soon"), start: L2("Starten", "Start"), last: L2("Zuletzt: {n}", "Last: {n}"), unnamed: L2("ohne Namen", "unnamed"),
  menu: L2("Menü", "Menu"), exit: L2("Color Space", "Color Space"),
  intro: L2("Baue eigene 3D-Assets mit Reglern und exportiere sie als GLB für Blender, Godot, Unity oder Unreal. Wähle einen Creator.", "Build your own 3D assets with sliders and export them as GLB for Blender, Godot, Unity or Unreal. Pick a creator."),
  foot: L2("Alles bleibt auf deinem Gerät. Jeder Creator speichert seinen Stand automatisch im Browser.", "Everything stays on your device. Each creator saves its state automatically in the browser."),
  vGrid: L2("Raster", "Grid"), vShadow: L2("Schatten", "Shadows"), vWire: L2("Drahtgitter", "Wireframe"), vScale: L2("Maßstab 1,8 m", "Scale 1.8 m"), vFit: L2("Ansicht", "Fit view"),
  tris: L2("Dreiecke", "Triangles"), verts: L2("Punkte", "Vertices"), nosave: L2("Speichern im Browser nicht möglich", "Cannot save in the browser"),
  badFile: L2("Das ist keine Asset-Creator-Projektdatei.", "This is not an Asset Creator project file."), badEd: L2("Dieser Editor ist in dieser Version nicht vorhanden: {e}", "This editor is not available in this version: {e}"),
  exported: L2("GLB exportiert", "GLB exported"), empty: L2("Nichts zu exportieren.", "Nothing to export."),
  hint: L2("Ziehen: drehen · Rechtsklick/Shift: verschieben · Rad: zoomen", "Drag: rotate · right-click/Shift: pan · wheel: zoom"),
  hintH: L2("Pfeile ziehen: Größe ändern", "Drag arrows: change size"),
  vHandles: L2("Pfeile", "Arrows"), seedNew: L2("Neuer Seed", "New seed"),
  upTitle: L2("Eigene Vorlagen", "Your presets"), upNew: L2("＋ Aktuelle Einstellungen als Vorlage", "＋ Save current settings as preset"),
  upName: L2("Name der Vorlage", "Preset name"), upSave: L2("Speichern", "Save"), upSaved: L2("Vorlage gespeichert", "Preset saved"),
  upDel: L2("Vorlage löschen", "Delete preset"), upEmpty: L2("Noch keine. Speichere deinen Stil hier und probiere dann neue Seeds.", "None yet. Save your style here, then try new seeds."),
  upInfo: L2("Eine Vorlage merkt sich alle Einstellungen außer dem Seed.", "A preset keeps all settings except the seed.")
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
.ac-hint{position:absolute;left:12px;bottom:44px;font-size:12px;color:#6d6555;pointer-events:none;text-align:left;background:rgba(238,231,216,.7);padding:2px 9px;border-radius:999px}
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
.acg{background:var(--c-card);border:1px solid var(--c-line);border-radius:var(--r);padding:4px 12px;margin:8px 0}
.acg summary{cursor:pointer;font-weight:600;padding:8px 0;list-style:none;display:flex;align-items:center;gap:8px}
.acg summary::-webkit-details-marker{display:none}
.acg summary::before{content:"";width:7px;height:7px;border-right:2px solid var(--c-acc);border-bottom:2px solid var(--c-acc);transform:rotate(-45deg);transition:transform .15s}
.acg[open] summary::before{transform:rotate(45deg)}
.acg[open]{padding-bottom:8px}
.acr{margin:8px 0}.acr label{display:block;font-size:13px;color:var(--c-soft);margin-bottom:3px}
.acv{display:flex;align-items:center;gap:8px}
.acv input[type=range]{flex:1;min-width:0;accent-color:var(--c-acc);height:18px}
.acn{width:66px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:8px;padding:4px 6px;font-size:13px;outline:none}.acn:focus{border-color:var(--c-acc)}.acseed{width:96px}
.acu{width:22px;font-size:12px;color:var(--c-soft)}
.acrow{display:flex;align-items:center;justify-content:space-between}.acrow label{margin:0}
.acrow input[type=checkbox]{width:18px;height:18px;accent-color:var(--c-acc)}
.ac select{width:100%;background:var(--c-panel);border:1px solid var(--c-line);border-radius:10px;padding:6px 8px;outline:none}
.ac input[type=color]{width:46px;height:28px;border:1px solid var(--c-line);border-radius:8px;background:var(--c-panel);padding:2px;cursor:pointer}
.ac :focus-visible{outline:2px solid var(--c-acc);outline-offset:2px}
@media(max-width:760px){
  .ac{overflow-y:auto}.ace{flex:none}.ac-main{flex-direction:column-reverse}.ac-view{flex:none;height:56vh;min-height:300px}
  .ac-side{width:100%;max-width:none;overflow:visible}.ac-hint{display:none}.ac-tools{flex-wrap:nowrap;overflow-x:auto;align-items:flex-start;scrollbar-width:none}.ac-tg,.ac-tools .acb{flex:none;white-space:nowrap}
  .ac-top .acb span{display:none}
}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function shell() {
  return '<div class="ac" id="ac-root"><div class="acm" id="ac-menu"></div>' +
    '<div class="ace" id="ac-edit" hidden><header class="ac-top"><button type="button" class="acb gh" data-act="menu">← <span>' + t("menu") + '</span></button>' +
    '<div class="ac-title" id="ac-title"></div><button type="button" class="acb pri" data-act="glb">⬇ ' + t("glb") + '</button></header>' +
    '<div class="ac-main"><aside class="ac-side"><div class="acp"><input type="text" id="ac-name" maxlength="60" aria-label="' + t("pname") + '" placeholder="' + t("pname") + '">' +
    '<button type="button" class="acb" data-act="undo" id="ac-undo" title="Ctrl+Z">↶ ' + t("undo") + '</button><button type="button" class="acb" data-act="redo" id="ac-redo" title="Ctrl+Y">↷ ' + t("redo") + '</button><button type="button" class="acb" data-act="new">' + t("nw") + '</button>' +
    '<button type="button" class="acb" data-act="psave" title="' + t("psaveT") + '">' + t("psave") + '</button><button type="button" class="acb" data-act="pload" title="' + t("ploadT") + '">' + t("pload") + '</button><input type="file" id="ac-file" accept=".json,application/json" hidden></div>' +
    '<div class="acl">' + t("preset") + '</div><div class="acch" id="ac-presets"></div>' +
    '<div class="acl">' + t("upTitle") + '</div><div class="acch" id="ac-upresets"></div><button type="button" class="acb gh" data-act="upnew" style="padding-left:0">' + t("upNew") + '</button>' +
    '<div class="acupf" id="ac-upform" hidden><input type="text" id="ac-upname" maxlength="40" placeholder="' + t("upName") + '"><button type="button" class="acb pri" data-act="upsave">' + t("upSave") + '</button></div><p class="acsm" id="ac-upinfo" hidden>' + t("upInfo") + '</p>' +
    '<div id="ac-params"></div></aside>' +
    '<section class="ac-view"><div class="ac-cv" id="ac-cv"></div><div class="ac-tools">' +
    ["handles", "grid", "shadows", "wire", "scale"].map((k) => '<label class="ac-tg" data-tg="' + k + '"><input type="checkbox" data-opt="' + k + '"' + (k === "grid" || k === "shadows" || k === "handles" ? " checked" : "") + '>' + t({ handles: "vHandles", grid: "vGrid", shadows: "vShadow", wire: "vWire", scale: "vScale" }[k]) + '</label>').join("") +
    '<button type="button" class="acb" data-act="seed">🎲 ' + t("seedNew") + '</button><button type="button" class="acb" data-act="fit">⌖ ' + t("vFit") + ' (F)</button></div>' +
    '<div class="ac-stat" id="ac-stat"></div><div class="ac-hint" id="ac-hint">' + t("hint") + '</div><div class="ac-toast" id="ac-toast"></div></section></div></div></div>';
}

function menuHTML() {
  const st = Store.load() || { projects: {} };
  const card = (e, ok) => {
    const pr = ok && st.projects[e.id], last = pr ? fmt(t("last"), { n: esc(pr.name || t("unnamed")) }) : "";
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
function snap() { return JSON.stringify(V.params); }
function commit() {
  const s = snap(); if (V.hist[V.hi] === s) return;
  V.hist = V.hist.slice(0, V.hi + 1); V.hist.push(s); if (V.hist.length > 120) V.hist.shift(); V.hi = V.hist.length - 1; updUndo();
}
function resetHist() { V.hist = [snap()]; V.hi = 0; updUndo(); }
function updUndo() { V.root.querySelector("#ac-undo").disabled = V.hi <= 0; V.root.querySelector("#ac-redo").disabled = V.hi >= V.hist.length - 1; }
function goHist(d) { const i = V.hi + d; if (i < 0 || i >= V.hist.length) return; V.hi = i; V.params = JSON.parse(V.hist[i]); panel.sync(V.params); updUndo(); schedule(); }
function setParam(k, v) { V.params[k] = v; if (V.ed.onParam && V.ed.onParam(k, V.params)) panel.sync(V.params); schedule(); }
function schedule() { if (V.pend) return; V.pend = true; requestAnimationFrame(() => { if (!V) return; V.pend = false; if (V.ed && vp) { rebuild(); autosave(); } }); }

function rebuild() {
  const t0 = performance.now(); let out;
  try { out = V.ed.build(V.params); } catch (e) { console.error(e); toast(String(e.message || e), true); return; }
  V.parts = out.parts; vp.setParts(out.parts);
  vp.setHandles(V.ed.handles ? V.ed.handles(V.params) : []);
  const ms = performance.now() - t0, loc = AC.lang === "en" ? "en-US" : "de-DE"; let tr = 0, vt = 0;
  out.parts.forEach((p) => { tr += p.mesh.idx.length / 3; vt += p.mesh.pos.length / 3; });
  V.root.querySelector("#ac-stat").innerHTML = t("tris") + ' <b class="' + (tr > 150000 ? "hot" : "") + '">' + tr.toLocaleString(loc) + '</b> · ' + t("verts") + ' <b>' + vt.toLocaleString(loc) + '</b> · ' + Math.round(ms) + ' ms';
}
function saveNow() { if (!V || !V.ed) return; const o = Store.load() || { projects: {} }; o.editor = V.ed.id; o.projects[V.ed.id] = { name: V.name, params: V.params }; if (!Store.save(o)) toast(t("nosave"), true); }
function autosave() { clearTimeout(saveT); saveT = setTimeout(saveNow, 350); }

/* ---------- Griffe (seit v0.12) ---------- */
function onHandle(h, d, ph) {
  if (!V || !V.ed) return;
  if (ph === "start") { V.hStart = V.params[h.k]; return; }
  const def = V.ed.params.find((q) => q.k === h.k); if (!def) return;
  const st = h.step || 1, v = Math.max(def.min, Math.min(def.max, V.hStart + Math.round(d * (h.sym ? 2 : 1) / h.per) * st));
  if (v !== V.params[h.k]) { V.params[h.k] = v; panel.sync(V.params); schedule(); }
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
  const list = userPresets().filter((u) => u.name !== name); list.push({ id: "u" + Date.now().toString(36), name: name, v: v }); saveUserPresets(list);
  inp.value = ""; V.root.querySelector("#ac-upform").hidden = true; V.root.querySelector("#ac-upinfo").hidden = true; renderUserPresets(); toast(t("upSaved"));
}
function applyUserPreset(id) {
  const u = userPresets().find((x) => x.id === id); if (!u) return;
  V.params = sanitize(V.ed, Object.assign({}, u.v, { seed: V.params.seed })); panel.sync(V.params); commit(); schedule(); setTimeout(() => vp && vp.fit(), 30);
}

/* ---------- Bildschirme ---------- */
function showMenu() {
  if (V.ed) { clearTimeout(saveT); saveNow(); }
  if (vp) { vp.dispose(); vp = null; }
  V.ed = null; V.parts = null; panel = null;
  const m = V.root.querySelector("#ac-menu"); m.innerHTML = menuHTML(); m.hidden = false; V.root.querySelector("#ac-edit").hidden = true;
}
function openEditor(id, params, name) {
  const ed = editorById(id); if (!ed) return;
  V.root.querySelector("#ac-menu").hidden = true; V.root.querySelector("#ac-edit").hidden = false;
  if (!vp) vp = createViewport(V.root.querySelector("#ac-cv"));
  V.root.querySelectorAll("[data-opt]").forEach((c) => vp.setOpt(c.dataset.opt, c.checked));
  V.ed = ed;
  const saved = (Store.load() || { projects: {} }).projects[id];
  V.params = sanitize(ed, params || (saved && saved.params));
  V.name = name != null ? name : (saved && saved.name) || "";
  V.root.querySelector("#ac-name").value = V.name;
  V.root.querySelector("#ac-title").innerHTML = '<div class="acm-ico">' + (ed.icon || "") + '</div><span>' + esc(tl(ed.name)) + ' <small>Asset Creator v' + AC.VERSION + '</small></span>';
  panel = createPanel(V.root.querySelector("#ac-params"), ed, V.params, {
    set: setParam, commit: commit, get: () => V.params,
    roll: (k) => { V.params[k] = 1 + Math.floor(Math.random() * 99999); panel.sync(V.params); commit(); schedule(); }
  });
  V.root.querySelector("#ac-presets").innerHTML = (ed.presets || []).map((p) => '<button type="button" class="acb" data-preset="' + p.id + '">' + esc(tl(p.l)) + '</button>').join("");
  vp.onHandle = onHandle;
  V.root.querySelector('[data-tg="handles"]').hidden = !ed.handles;
  V.root.querySelector('[data-act="seed"]').hidden = !ed.params.some((q) => q.k === "seed");
  V.root.querySelector("#ac-hint").textContent = ed.handles ? t("hintH") + " · " + t("hint") : t("hint");
  V.root.querySelector("#ac-upform").hidden = true; V.root.querySelector("#ac-upinfo").hidden = true;
  renderUserPresets();
  resetHist(); schedule(); requestAnimationFrame(() => { if (vp) { vp.resize(); vp.fit(); } });
}

function applyPreset(id) {
  const pr = V.ed.presets.find((p) => p.id === id); if (!pr) return;
  const keep = {}; (V.ed.keep || []).forEach((k) => { keep[k] = V.params[k]; });
  V.params = sanitize(V.ed, Object.assign(defaultsOf(V.ed), pr.v, keep));
  panel.sync(V.params); commit(); schedule(); setTimeout(() => vp && vp.fit(), 30);
}

/* ---------- Aktionen ---------- */
function fileBase() { return Store.safeName(V.name, tl(V.ed.name)); }
function doExport() {
  if (!V.parts || !V.parts.some((p) => p.mesh.idx.length)) { toast(t("empty"), true); return; }
  const buf = buildGLB(V.parts, { name: V.name || tl(V.ed.name), version: AC.VERSION });
  Store.download(fileBase() + ".glb", buf, "model/gltf-binary"); toast(t("exported") + " · " + (buf.byteLength / 1024).toFixed(0) + " KB");
}
function onAct(a) {
  if (a === "menu") showMenu();
  else if (a === "glb") doExport();
  else if (a === "undo") goHist(-1); else if (a === "redo") goHist(1);
  else if (a === "fit") vp && vp.fit();
  else if (a === "seed") { V.params.seed = 1 + Math.floor(Math.random() * 99999); panel.sync(V.params); commit(); schedule(); }
  else if (a === "upnew") { const f = V.root.querySelector("#ac-upform"); f.hidden = !f.hidden; V.root.querySelector("#ac-upinfo").hidden = f.hidden; if (!f.hidden) V.root.querySelector("#ac-upname").focus(); }
  else if (a === "upsave") addUserPreset();
  else if (a === "new") { V.params = defaultsOf(V.ed); panel.sync(V.params); commit(); schedule(); setTimeout(() => vp && vp.fit(), 30); }
  else if (a === "psave") Store.download(fileBase() + ".acproject.json", Store.projectText(V.ed.id, V.name, V.params, AC.VERSION), "application/json");
  else if (a === "pload") V.root.querySelector("#ac-file").click();
}
function loadFile(f) {
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    if (!V) return;
    try {
      const o = Store.parseProject(String(rd.result));
      if (!editorById(o.editor)) { toast(fmt(t("badEd"), { e: o.editor }), true); return; }
      if (V.ed) saveNow();
      openEditor(o.editor, o.params, o.name); autosave();
    } catch (e) { toast(t("badFile"), true); }
  };
  rd.readAsText(f);
}
function onClick(e) {
  const o = e.target.closest("[data-open]"); if (o) { openEditor(o.dataset.open); return; }
  const a = e.target.closest("[data-act]"); if (a) { onAct(a.dataset.act); return; }
  const p = e.target.closest("[data-preset]"); if (p) { applyPreset(p.dataset.preset); return; }
  const up = e.target.closest("[data-upreset]"); if (up) { applyUserPreset(up.dataset.upreset); return; }
  const ud = e.target.closest("[data-updel]"); if (ud) { saveUserPresets(userPresets().filter((u) => u.id !== ud.dataset.updel)); renderUserPresets(); }
}
function onKey(e) {
  if (!V || !V.ed) return; const tg = e.target, tag = tg && tg.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && /^(text|number)$/.test(tg.type))) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); goHist(e.shiftKey ? 1 : -1); }
  else if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); goHist(1); }
  else if (k === "f" && !e.ctrlKey && !e.metaKey && !e.altKey) vp && vp.fit();
}

export function mount(el, lang, stamp) {
  unmount();
  AC.lang = lang === "en" ? "en" : "de"; AC.stamp = stamp || "";
  const st = document.createElement("style"); st.id = "ac-css"; st.textContent = CSS; document.head.appendChild(st);
  el.innerHTML = shell();
  V = { host: el, root: el.querySelector("#ac-root"), style: st, params: null, parts: null, hist: [], hi: 0, pend: false, ed: null, name: "", ov: document.documentElement.style.overflow };
  document.documentElement.style.overflow = "hidden";
  V.root.addEventListener("click", onClick);
  V.root.addEventListener("change", (e) => { const o = e.target.dataset && e.target.dataset.opt; if (o && vp) vp.setOpt(o, e.target.checked); if (e.target.id === "ac-file") { loadFile(e.target.files[0]); e.target.value = ""; } });
  V.root.querySelector("#ac-name").addEventListener("input", (e) => { V.name = e.target.value; autosave(); });
  V.root.querySelector("#ac-upname").addEventListener("keydown", (e) => { if (e.key === "Enter") addUserPreset(); });
  window.addEventListener("keydown", onKey);
  showMenu();
}

export function unmount() {
  if (!V) return;
  if (V.ed) { clearTimeout(saveT); saveNow(); }
  window.removeEventListener("keydown", onKey);
  clearTimeout(saveT); clearTimeout(toastT); if (vp) vp.dispose(); vp = null; panel = null;
  if (V.style && V.style.parentNode) V.style.parentNode.removeChild(V.style);
  document.documentElement.style.overflow = V.ov || "";
  V.host.innerHTML = ""; V = null;
}

export function _debug() { return { get V() { return V; }, get vp() { return vp; }, buildGLB: buildGLB, EDITORS: EDITORS }; }
