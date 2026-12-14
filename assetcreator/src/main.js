// ===== main.js · Hülle des Asset Creators: Leiste, Editor-Wechsel, Aufbau, Export, Autospeicher =====
import { AC, EDITORS, L2, t, tl, addTexts, fmt, defaultsOf, sanitize, editorById } from "ac/core.js";
import { PLANNED } from "ac/editors/index.js";
import { createViewport } from "ac/viewport.js";
import { createPanel } from "ac/panel.js";
import { buildGLB } from "ac/glb.js";
import * as Store from "ac/store.js";

addTexts({
  roll: L2("Würfeln", "Roll"), undo: L2("Rückgängig", "Undo"), redo: L2("Wiederholen", "Redo"), nw: L2("Neu", "New"),
  pname: L2("Projektname", "Project name"), preset: L2("Vorlagen", "Presets"),
  glb: L2("Als GLB exportieren", "Export as GLB"), psave: L2("Projekt speichern", "Save project"), pload: L2("Projekt laden", "Load project"),
  soon: L2("Kommt in einer späteren Version", "Coming in a later version"), later: L2("bald", "soon"),
  vGrid: L2("Raster", "Grid"), vShadow: L2("Schatten", "Shadows"), vWire: L2("Drahtgitter", "Wireframe"), vScale: L2("Maßstab 1,8 m", "Scale 1.8 m"), vFit: L2("Ansicht", "Fit view"),
  tris: L2("Dreiecke", "Triangles"), verts: L2("Punkte", "Vertices"), saved: L2("Automatisch gespeichert", "Saved automatically"), nosave: L2("Speichern im Browser nicht möglich", "Cannot save in the browser"),
  badFile: L2("Das ist keine Asset-Creator-Projektdatei.", "This is not an Asset Creator project file."), badEd: L2("Dieser Editor ist in dieser Version nicht vorhanden: {e}", "This editor is not available in this version: {e}"),
  exported: L2("GLB exportiert", "GLB exported"), empty: L2("Nichts zu exportieren.", "Nothing to export."),
  hint: L2("Ziehen: drehen · Rechtsklick oder Shift: verschieben · Rad: zoomen", "Drag: rotate · right-click or Shift: pan · wheel: zoom"),
  back: L2("Zurück", "Back"), poly: L2("Dreiecke", "Triangles")
});

let V = null, vp = null, panel = null, raf = 0, saveT = 0, toastT = 0;

const CSS = `
.ac{position:fixed;left:0;right:0;bottom:0;display:flex;flex-direction:column;background:var(--bg,#273132);color:var(--ink,#ECEBE4);font:400 14px/1.4 var(--f-body,system-ui,sans-serif);z-index:5}
.ac *{box-sizing:border-box}
.ac-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;padding:8px 14px;background:var(--head,#2D3839);border-bottom:1px solid var(--line,#46565A)}
.ac-title{font:600 16px var(--f-display,system-ui);letter-spacing:.2px}.ac-title span{color:var(--soft,#AFB3AA);font-weight:400;margin-left:6px;font-size:13px}
.ac-tabs{display:flex;gap:6px;flex:1;flex-wrap:wrap}
.ac-tab{border:1px solid var(--line,#46565A);background:transparent;color:var(--ink,#ECEBE4);padding:5px 12px;border-radius:6px;font:inherit;cursor:pointer}
.ac-tab[aria-pressed=true]{background:#62929E;border-color:#62929E;color:#10191a;font-weight:600}
.ac-tab:disabled{opacity:.45;cursor:not-allowed}.ac-tab small{margin-left:6px;opacity:.8}
.ac-main{flex:1;min-height:0;display:flex}
.ac-side{width:340px;max-width:44vw;flex:none;overflow-y:auto;background:var(--card,#313D3F);border-right:1px solid var(--line,#46565A);padding:10px 12px 24px}
.ac-view{position:relative;flex:1;min-width:0}
.ac-view>.ac-cv{position:absolute;inset:0}
.ac-tools{position:absolute;top:10px;left:10px;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 20px)}
.ac-tg{display:flex;align-items:center;gap:6px;background:rgba(30,40,41,.82);border:1px solid var(--line,#46565A);border-radius:6px;padding:4px 9px;font-size:13px;cursor:pointer;user-select:none;color:var(--ink,#ECEBE4)}
.ac-tg input{margin:0}
.ac-btn{background:rgba(30,40,41,.82);border:1px solid var(--line,#46565A);border-radius:6px;padding:4px 10px;color:var(--ink,#ECEBE4);font:inherit;font-size:13px;cursor:pointer}
.ac-stat{position:absolute;left:10px;bottom:8px;font-size:12px;color:var(--soft,#AFB3AA);background:rgba(30,40,41,.7);padding:3px 9px;border-radius:5px;pointer-events:none}
.ac-stat b{color:var(--ink,#ECEBE4);font-weight:600}.ac-stat .hot{color:#ED6A5E}
.ac-hint{position:absolute;right:10px;bottom:8px;font-size:12px;color:var(--soft,#AFB3AA);pointer-events:none;text-align:right}
.ac-toast{position:absolute;left:50%;top:14px;transform:translateX(-50%);background:#62929E;color:#10191a;font-weight:600;padding:6px 14px;border-radius:6px;opacity:0;transition:opacity .2s;pointer-events:none}
.ac-toast.on{opacity:1}.ac-toast.err{background:#ED6A5E}
.acp{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.acp input[type=text]{flex:1 1 100%;background:var(--bg,#273132);border:1px solid var(--line,#46565A);border-radius:6px;color:inherit;padding:6px 9px;font:inherit}
.acb{background:var(--bg,#273132);border:1px solid var(--line,#46565A);border-radius:6px;color:inherit;padding:5px 10px;font:inherit;font-size:13px;cursor:pointer}
.acb:hover:not(:disabled),.ac-btn:hover{border-color:#62929E}.acb:disabled{opacity:.4;cursor:default}
.acb.pri{background:#62929E;border-color:#62929E;color:#10191a;font-weight:600}
.acl{font-size:12px;color:var(--soft,#AFB3AA);margin:10px 0 4px;text-transform:uppercase;letter-spacing:.6px}
.acch{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px}
.acg{border-top:1px solid var(--line,#46565A);padding:6px 0 4px}
.acg summary{cursor:pointer;font-weight:600;padding:4px 0;list-style:none}.acg summary::before{content:"▸ ";color:#62929E}.acg[open] summary::before{content:"▾ "}
.acr{margin:6px 0}.acr label{display:block;font-size:13px;color:var(--soft,#AFB3AA);margin-bottom:2px}
.acv{display:flex;align-items:center;gap:6px}.acv input[type=range]{flex:1;min-width:0;accent-color:#62929E}
.acn{width:64px;background:var(--bg,#273132);border:1px solid var(--line,#46565A);border-radius:5px;color:inherit;padding:3px 5px;font:inherit;font-size:13px}.acseed{width:90px}
.acu{width:22px;font-size:12px;color:var(--soft,#AFB3AA)}
.acrow{display:flex;align-items:center;justify-content:space-between}.acrow label{margin:0}
.ac select{width:100%;background:var(--bg,#273132);border:1px solid var(--line,#46565A);border-radius:6px;color:inherit;padding:5px 7px;font:inherit}
.ac input[type=color]{width:44px;height:26px;border:1px solid var(--line,#46565A);border-radius:5px;background:none;padding:1px}
@media(max-width:760px){.ac{position:relative!important;top:auto!important;height:auto}.ac-tabs{flex-wrap:nowrap;overflow-x:auto;flex:1 1 100%;order:3}.ac-tab{white-space:nowrap}.ac-main{flex-direction:column-reverse;flex:none}.ac-view{flex:none;height:56vh;min-height:300px}.ac-side{width:100%;max-width:none;flex:none;overflow:visible;border-right:0;border-top:1px solid var(--line,#46565A)}.ac-hint{display:none}.ac-tools{flex-wrap:nowrap;overflow-x:auto}.ac-tg,.ac-btn{white-space:nowrap}}
`;

function html() {
  return '<div class="ac" id="ac-root"><header class="ac-top"><div class="ac-title">Asset Creator<span>v' + AC.VERSION + '</span></div><nav class="ac-tabs" id="ac-tabs"></nav>' +
    '<button type="button" class="acb pri" data-act="glb">' + t("glb") + '</button></header>' +
    '<div class="ac-main"><aside class="ac-side" id="ac-side"><div class="acp"><input type="text" id="ac-name" maxlength="60" aria-label="' + t("pname") + '" placeholder="' + t("pname") + '">' +
    '<button type="button" class="acb" data-act="undo" id="ac-undo">↶ ' + t("undo") + '</button><button type="button" class="acb" data-act="redo" id="ac-redo">↷ ' + t("redo") + '</button><button type="button" class="acb" data-act="new">' + t("nw") + '</button>' +
    '<button type="button" class="acb" data-act="psave">⬇ ' + t("psave") + '</button><button type="button" class="acb" data-act="pload">⬆ ' + t("pload") + '</button><input type="file" id="ac-file" accept=".json,application/json" hidden></div>' +
    '<div class="acl">' + t("preset") + '</div><div class="acch" id="ac-presets"></div><div id="ac-params"></div></aside>' +
    '<section class="ac-view"><div class="ac-cv" id="ac-cv"></div><div class="ac-tools">' +
    ["grid", "shadows", "wire", "scale"].map((k) => '<label class="ac-tg"><input type="checkbox" data-opt="' + k + '"' + (k === "grid" || k === "shadows" ? " checked" : "") + '>' + t({ grid: "vGrid", shadows: "vShadow", wire: "vWire", scale: "vScale" }[k]) + '</label>').join("") +
    '<button type="button" class="ac-btn" data-act="fit">⌖ ' + t("vFit") + ' (F)</button></div>' +
    '<div class="ac-stat" id="ac-stat"></div><div class="ac-hint">' + t("hint") + '</div><div class="ac-toast" id="ac-toast"></div></section></div></div>';
}

function toast(msg, err) {
  const el = V.root.querySelector("#ac-toast"); if (!el) return;
  el.textContent = msg; el.className = "ac-toast on" + (err ? " err" : ""); clearTimeout(toastT);
  toastT = setTimeout(() => { el.className = "ac-toast"; }, err ? 3600 : 1600);
}

/* ---------- Zustand ---------- */
function snap() { return JSON.stringify(V.params); }
function commit() {
  const s = snap();
  if (V.hist[V.hi] === s) return;
  V.hist = V.hist.slice(0, V.hi + 1); V.hist.push(s); if (V.hist.length > 120) V.hist.shift(); V.hi = V.hist.length - 1; updUndo();
}
function resetHist() { V.hist = [snap()]; V.hi = 0; updUndo(); }
function updUndo() { V.root.querySelector("#ac-undo").disabled = V.hi <= 0; V.root.querySelector("#ac-redo").disabled = V.hi >= V.hist.length - 1; }
function goHist(d) {
  const i = V.hi + d; if (i < 0 || i >= V.hist.length) return;
  V.hi = i; V.params = JSON.parse(V.hist[i]); panel.sync(V.params); updUndo(); schedule();
}
function setParam(k, v) { V.params[k] = v; schedule(); }
function schedule() { if (V.pend) return; V.pend = true; requestAnimationFrame(() => { V.pend = false; if (V) { rebuild(); autosave(); } }); }

function rebuild() {
  const t0 = performance.now(); let out;
  try { out = V.ed.build(V.params); } catch (e) { console.error(e); toast(String(e.message || e), true); return; }
  V.parts = out.parts; vp.setParts(out.parts);
  const ms = performance.now() - t0; let tr = 0, vt = 0;
  out.parts.forEach((p) => { tr += p.mesh.idx.length / 3; vt += p.mesh.pos.length / 3; });
  V.root.querySelector("#ac-stat").innerHTML = t("tris") + ' <b class="' + (tr > 150000 ? "hot" : "") + '">' + tr.toLocaleString(AC.lang === "en" ? "en-US" : "de-DE") + '</b> · ' + t("verts") + ' <b>' + vt.toLocaleString(AC.lang === "en" ? "en-US" : "de-DE") + '</b> · ' + Math.round(ms) + ' ms';
}

function autosave() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    if (!V) return; const o = Store.load() || { projects: {} };
    o.editor = V.ed.id; o.projects[V.ed.id] = { name: V.name, params: V.params };
    if (!Store.save(o)) toast(t("nosave"), true);
  }, 350);
}

function switchEditor(id, params, name) {
  const ed = editorById(id); if (!ed) return;
  V.ed = ed;
  const saved = (Store.load() || { projects: {} }).projects[id];
  V.params = sanitize(ed, params || (saved && saved.params));
  V.name = name != null ? name : (saved && saved.name) || "";
  V.root.querySelector("#ac-name").value = V.name;
  V.root.querySelectorAll(".ac-tab[data-ed]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ed === id)));
  panel = createPanel(V.root.querySelector("#ac-params"), ed, V.params, {
    set: setParam, commit: commit,
    roll: (k) => { V.params[k] = 1 + Math.floor(Math.random() * 99999); panel.sync(V.params); commit(); schedule(); }
  });
  V.root.querySelector("#ac-presets").innerHTML = (ed.presets || []).map((p) => '<button type="button" class="acb" data-preset="' + p.id + '">' + tl(p.l) + '</button>').join("");
  resetHist(); vp.fit(); schedule();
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
  if (a === "glb") doExport();
  else if (a === "undo") goHist(-1); else if (a === "redo") goHist(1);
  else if (a === "fit") vp.fit();
  else if (a === "new") { V.params = defaultsOf(V.ed); panel.sync(V.params); commit(); schedule(); setTimeout(() => vp && vp.fit(), 30); }
  else if (a === "psave") Store.download(fileBase() + ".acproject.json", Store.projectText(V.ed.id, V.name, V.params, AC.VERSION), "application/json");
  else if (a === "pload") V.root.querySelector("#ac-file").click();
}
function loadFile(f) {
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const o = Store.parseProject(String(rd.result));
      if (!editorById(o.editor)) { toast(fmt(t("badEd"), { e: o.editor }), true); return; }
      switchEditor(o.editor, o.params, o.name); autosave();
    } catch (e) { toast(t("badFile"), true); }
  };
  rd.readAsText(f);
}

function onClick(e) {
  const a = e.target.closest("[data-act]"); if (a) { onAct(a.dataset.act); return; }
  const p = e.target.closest("[data-preset]"); if (p) { applyPreset(p.dataset.preset); return; }
  const tb = e.target.closest(".ac-tab[data-ed]"); if (tb && tb.dataset.ed !== V.ed.id) { autosaveNow(); switchEditor(tb.dataset.ed); }
}
function autosaveNow() { clearTimeout(saveT); const o = Store.load() || { projects: {} }; o.editor = V.ed.id; o.projects[V.ed.id] = { name: V.name, params: V.params }; Store.save(o); }
function onKey(e) {
  if (!V) return; const tg = e.target, tag = tg && tg.tagName;
  if (tag === "TEXTAREA" || (tag === "INPUT" && /^(text|number)$/.test(tg.type))) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); goHist(e.shiftKey ? 1 : -1); }
  else if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); goHist(1); }
  else if (k === "f" && !e.ctrlKey && !e.metaKey) vp.fit();
}
function onResize() { if (V) place(); }
function place() { const r = V.host.getBoundingClientRect(); V.root.style.top = Math.max(0, Math.round(r.top)) + "px"; vp && vp.resize(); }

export function mount(el, lang, stamp) {
  unmount();
  AC.lang = lang === "en" ? "en" : "de"; AC.stamp = stamp || "";
  const st = document.createElement("style"); st.id = "ac-css"; st.textContent = CSS; document.head.appendChild(st);
  el.innerHTML = html();
  V = { host: el, root: el.querySelector("#ac-root"), style: st, params: null, parts: null, hist: [], hi: 0, pend: false, ed: null, name: "" };
  place();
  vp = createViewport(V.root.querySelector("#ac-cv"));
  V.root.querySelector("#ac-tabs").innerHTML = EDITORS.map((e) => '<button type="button" class="ac-tab" data-ed="' + e.id + '" aria-pressed="false">' + tl(e.name) + '</button>').join("") +
    PLANNED.filter((p) => !editorById(p.id)).map((p) => '<button type="button" class="ac-tab" disabled title="' + t("soon") + '">' + tl(p.name) + '<small>' + t("later") + '</small></button>').join("");
  V.root.addEventListener("click", onClick);
  V.root.addEventListener("change", (e) => { const o = e.target.dataset && e.target.dataset.opt; if (o) vp.setOpt(o, e.target.checked); if (e.target.id === "ac-file") { loadFile(e.target.files[0]); e.target.value = ""; } });
  V.root.querySelector("#ac-name").addEventListener("input", (e) => { V.name = e.target.value; autosave(); });
  window.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
  const last = Store.load(), first = last && editorById(last.editor) ? last.editor : EDITORS[0].id;
  switchEditor(first);
  requestAnimationFrame(place);
}

export function unmount() {
  if (!V) return;
  if (V.ed) autosaveNow();
  window.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize);
  clearTimeout(saveT); clearTimeout(toastT); if (vp) vp.dispose(); vp = null; panel = null;
  if (V.style && V.style.parentNode) V.style.parentNode.removeChild(V.style);
  V.host.innerHTML = ""; V = null;
}

export function _debug() { return { get V() { return V; }, get vp() { return vp; }, buildGLB: buildGLB, EDITORS: EDITORS }; }
