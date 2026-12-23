// ===== scifi/baukasten.js · Bedienung des Baukastens (seit v0.34) =====
// Anklicken, ziehen, hinzufügen, stapeln, teilen. Die Rechnerei auf dem Plan steht in plan.js, das Aussehen in bau.js.
// main.js legt mit createWerk(api) die Leiste im Reiter „Bauteile“ und die Werkzeugleiste im Bild an. Die Auswahl gehört nicht zum Projekt und wird nicht gespeichert.
import { L2, tl, clamp, rng } from "ac/core.js";
import { ARTEN, ART_LISTE, GRUPPEN, STIL_KEYS, MAX, felder, feld, val, masse, kasten, basisY, teil, kinder, nachkommen, kopie, neu, neueId, verschiebe, drehe, zieheSeite, zieheHoehe, loesche, kopiere, schneide, spiegle, setzeAuf, wuerfleForm, wuerfleDetails, uebertrage, setzeStockwerke, achsen } from "ac/scifi/plan.js";

let BR = null;   /* Brücke zu index.js: planVon(params) */
export function verbinde(o) { BR = o; }
let WAHL = [], NEU = null, NB = "schieben", RAST = 0.5, START = null, OFFEN = { form: true, kante: true, dach: true, fas: true, anb: true };
export function wahl(ids) { if (ids) WAHL = ids.slice(); return WAHL; }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const rnd = (v, s) => Math.round(Math.round(v / s) * s * 1000) / 1000, zufall = () => rng((Math.random() * 1e9) | 0), nf = (v) => (Math.round(v * 100) / 100).toLocaleString("de-DE");
const TX = {
  neu: L2("Teil hinzufügen", "Add a part"), hin: L2("Wähle eine Art und klicke dann ins Bild: auf den Boden, auf ein Dach oder an eine Wand.", "Pick a kind, then click into the view: on the ground, on a roof or on a wall."), setz: L2("Klicke ins Bild, wo „{n}“ hin soll. Esc bricht ab.", "Click into the view where “{n}” should go. Esc cancels."),
  leer: L2("Klicke im Bild auf ein Bauteil. Du kannst dann jede Seite einzeln ziehen. Mit Umschalt + Klick wählst du mehrere.", "Click a part in the view. You can then drag every side on its own. Shift + click selects several."), alle: L2("Alle Teile", "All parts"), alleW: L2("Alle auswählen", "Select all"), nichts: L2("Auswahl aufheben", "Clear selection"),
  drauf: L2("⬆ Draufsetzen", "⬆ Stack on top"), kop: L2("⧉ Kopieren", "⧉ Duplicate"), teilen: L2("✂ Teilen", "✂ Split"), etage: L2("⬍ Waagerecht teilen", "⬍ Split into floors"), spie: L2("⇋ Spiegeln", "⇋ Mirror"), dre: L2("⟳ 15°", "⟳ 15°"), wf: L2("🎲 Form", "🎲 Shape"), wd: L2("🎲 Details", "🎲 Details"), weg: L2("🗑 Löschen", "🗑 Delete"), ueb: L2("Look auf alle dieser Art übertragen", "Apply look to all of this kind"), std: L2("Einstellungen zurücksetzen", "Reset settings"),
  nb: L2("Nachbarn beim Ziehen", "Neighbours while dragging"), nb1: L2("rücken mit", "move along"), nb2: L2("geben Platz ab", "give up space"), nb3: L2("bleiben stehen", "stay put"), mehr: L2("{n} Teile gewählt", "{n} parts selected"), viele: L2("Mehr als {n} Teile gehen nicht.", "No more than {n} parts."), sch: L2("Zu klein zum Teilen.", "Too small to split.")
};
const t_ = (k, o) => tl(TX[k]).replace(/\{(\w)\}/g, (m, q) => (o && o[q] != null ? o[q] : m));

/* ==================== Griffe im Bild ==================== */
const FARB = { x: 0xc0574a, z: 0x4a74b8, h: 0x4f9a5b, m: 0xd09a2c, d: 0x8a5bb0, k: 0xe07b2f };
/* null = nichts gewählt */
export function griffe(P) {
  WAHL = WAHL.filter((id) => teil(P, id)); if (!WAHL.length || NEU) return null; const H = [], c = (o) => H.push(Object.assign({ custom: true, per: 1 }, o));
  if (WAHL.length === 1) {
    const t = teil(P, WAHL[0]), k = kasten(P, t), a = achsen(k.g), v = [a.N, a.U, [-a.N[0], -a.N[1]], [-a.U[0], -a.U[1]]], ym = k.y0 + Math.min(k.h * 0.5, 14), rand = 0.5;
    if (t.a !== "ganz") [0, 1, 2, 3].forEach((s) => { const kx = s % 2 ? "w" : "d"; if (!feld(t, kx)) return; const e = (s % 2 ? k.w : k.d) / 2 + rand; c({ id: "s" + s, pos: [k.x + v[s][0] * e, ym, k.z + v[s][1] * e], dir: [v[s][0], 0, v[s][1]], color: s % 2 ? FARB.x : FARB.z }); });
    if (feld(t, "h") && t.a !== "platz") c({ id: "h", pos: [k.x, k.y1 + Math.max(0.6, Math.min(4, k.h * 0.12)), k.z], dir: [0, 1, 0], color: FARB.h });
    if (t.a === "koerper") [0, 1, 2, 3].forEach((s) => { const kk = ["kv", "kr", "kh", "kl"][s], w = val(t, kk), e = (s % 2 ? k.w : k.d) / 2 - w; c({ id: "k" + s, klein: true, pos: [k.x + v[s][0] * e, k.y1, k.z + v[s][1] * e], dir: [v[s][0], 0, v[s][1]], color: FARB.k }); });
    if (!t.auf && t.a !== "platz" && t.a !== "ganz") c({ id: "y", klein: !(t.y > 0.05), pos: [k.x - v[1][0] * k.w * 0.34, k.y0, k.z - v[1][1] * k.w * 0.34], dir: [0, 1, 0], color: 0x3f8f9a });
    c({ id: "m", planar: true, pos: [k.x, k.y0 + 0.15, k.z], color: FARB.m }); { const e = Math.hypot(k.w, k.d) / 2 + 1.6, q = [v[0][0] * k.d + v[1][0] * k.w, v[0][1] * k.d + v[1][1] * k.w], l = Math.hypot(q[0], q[1]) || 1; c({ id: "d", planar: true, pos: [k.x + q[0] / l * e, k.y0 + 0.15, k.z + q[1] / l * e], color: FARB.d }); }
    return H;
  }
  const B = huelle(P, WAHL), ym = B.y0 + Math.min((B.y1 - B.y0) * 0.5, 14); [[0, 0, 1], [1, 1, 0], [2, 0, -1], [3, -1, 0]].forEach((s) => c({ id: "g" + s[0], pos: [s[1] ? (s[1] > 0 ? B.x1 + 0.5 : B.x0 - 0.5) : (B.x0 + B.x1) / 2, ym, s[2] ? (s[2] > 0 ? B.z1 + 0.5 : B.z0 - 0.5) : (B.z0 + B.z1) / 2], dir: [s[1], 0, s[2]], color: s[0] % 2 ? FARB.x : FARB.z }));
  c({ id: "h", pos: [(B.x0 + B.x1) / 2, B.y1 + 1, (B.z0 + B.z1) / 2], dir: [0, 1, 0], color: FARB.h }); c({ id: "m", planar: true, pos: [(B.x0 + B.x1) / 2, B.y0 + 0.15, (B.z0 + B.z1) / 2], color: FARB.m }); c({ id: "d", planar: true, pos: [B.x1 + 2, B.y0 + 0.15, B.z1 + 2], color: FARB.d }); return H;
}
function huelle(P, ids) { const B = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9 }; ids.forEach((id) => { const t = teil(P, id); if (!t) return; const k = kasten(P, t), a = achsen(k.g), ex = Math.abs(a.U[0]) * k.w / 2 + Math.abs(a.N[0]) * k.d / 2, ez = Math.abs(a.U[1]) * k.w / 2 + Math.abs(a.N[1]) * k.d / 2; B.x0 = Math.min(B.x0, k.x - ex); B.x1 = Math.max(B.x1, k.x + ex); B.z0 = Math.min(B.z0, k.z - ez); B.z1 = Math.max(B.z1, k.z + ez); B.y0 = Math.min(B.y0, k.y0); B.y1 = Math.max(B.y1, k.y1); }); return B; }
/* Lage an Kanten anderer Teile einrasten: liefert die Korrektur für x und z */
function rasten(P, ids) { const B = huelle(P, ids), fest = []; ids.forEach((id) => { fest.push(id); nachkommen(P, id).forEach((t) => fest.push(t.id)); }); let bx = 0.45, bz = 0.45, dx = 0, dz = 0; P.forEach((t) => { if (fest.indexOf(t.id) >= 0 || t.a === "platz" || t.a === "mast") return; const q = huelle(P, [t.id]); if (q.z1 > B.z0 - 1 && q.z0 < B.z1 + 1) [q.x0 - B.x0, q.x1 - B.x1, q.x0 - B.x1, q.x1 - B.x0, (q.x0 + q.x1 - B.x0 - B.x1) / 2].forEach((d) => { if (Math.abs(d) < bx) { bx = Math.abs(d); dx = d; } }); if (q.x1 > B.x0 - 1 && q.x0 < B.x1 + 1) [q.z0 - B.z0, q.z1 - B.z1, q.z0 - B.z1, q.z1 - B.z0, (q.z0 + q.z1 - B.z0 - B.z1) / 2].forEach((d) => { if (Math.abs(d) < bz) { bz = Math.abs(d); dz = d; } }); }); return [dx, dz]; }
/* Ziehen: immer vom Stand beim Anfassen aus rechnen. d = Weg in Metern (Pfeile) oder { x, z } (Punkte) */
export function ziehe(h, d, ph, p) {
  if (ph === "start") { START = { P: kopie(BR.planVon(p)), wahl: WAHL.slice(), txt: "" }; return false; } if (!START) return false; const P = kopie(START.P), ids = START.wahl, ein = teil(P, ids[0]); let txt = ""; if (!ein) return false;
  if (/^s\d$/.test(h.id)) { const s = +h.id[1]; zieheSeite(P, ids[0], s, rnd(d, RAST), NB); const m = masse(ein); txt = tl(L2("Breite ", "Width ")) + nf(m.w) + " m · " + tl(L2("Tiefe ", "Depth ")) + nf(m.d) + " m"; }
  else if (/^g\d$/.test(h.id)) { const s = +h.id[1], B = huelle(P, ids), v = [[0, 1], [1, 0], [0, -1], [-1, 0]][s], w = rnd(d, RAST); ids.forEach((id) => { const t = teil(P, id), b = huelle(P, [id]), rand = s === 0 ? B.z1 - b.z1 : s === 1 ? B.x1 - b.x1 : s === 2 ? b.z0 - B.z0 : b.x0 - B.x0; if (rand > 1.2) return; const a = achsen(t.g || 0), L = [a.N, a.U, [-a.N[0], -a.N[1]], [-a.U[0], -a.U[1]]]; let be = 0, bw = -2; L.forEach((q, i) => { const z = q[0] * v[0] + q[1] * v[1]; if (z > bw) { bw = z; be = i; } }); zieheSeite(P, id, be, w, "frei"); }); txt = (w > 0 ? "+" : "") + nf(w) + " m"; }
  else if (h.id === "h") { ids.forEach((id) => { const t = teil(P, id); if (ids.length > 1 && t.auf && ids.indexOf(t.auf) >= 0 && Math.abs(d) < 1) return; zieheHoehe(P, id, d); }); txt = (feld(ein, "f") ? val(ein, "f") + tl(L2(" Stockwerke · ", " floors · ")) : "") + nf(masse(ein).h) + " m"; }
  else if (/^k\d$/.test(h.id)) { const k = ["kv", "kr", "kh", "kl"][+h.id[1]], f = feld(ein, k); ein[k] = clamp(rnd(val(ein, k) - d, 0.25), f.min, f.max); if (!ein[k]) delete ein[k]; txt = tl(ein[k] < 0 ? L2("Überhang ", "Overhang ") : L2("Schräge ", "Slope ")) + nf(Math.abs(ein[k] || 0)) + " m"; }
  else if (h.id === "y") { ein.y = Math.max(0, rnd((ein.y || 0) + d, 0.5)); if (!ein.y) delete ein.y; txt = tl(L2("Höhe über dem Boden ", "Height above ground ")) + nf(ein.y || 0) + " m"; }
  else if (h.id === "m") { verschiebe(P, ids, rnd(d.x, RAST), rnd(d.z, RAST)); const r = rasten(P, ids); if (r[0] || r[1]) verschiebe(P, ids, r[0], r[1]); txt = "X " + nf(ein.x) + " · Z " + nf(ein.z); }
  else if (h.id === "d") { const B = huelle(START.P, ids), one = ids.length === 1 ? teil(START.P, ids[0]) : null, cx = one ? one.x : (B.x0 + B.x1) / 2, cz = one ? one.z : (B.z0 + B.z1) / 2, a0 = Math.atan2(h.pos[0] - cx, h.pos[2] - cz), a1 = Math.atan2(h.pos[0] + d.x - cx, h.pos[2] + d.z - cz), g = rnd((a1 - a0) * 180 / Math.PI, 5); if (g) drehe(P, ids, g, [cx, cz]); txt = nf(ein.g || 0) + "°"; }
  const neuS = JSON.stringify(P); if (ph === "end") { const s0 = JSON.stringify(START.P); START = null; if (neuS === s0) return false; } if (txt && BR.toast) BR.toast(txt); if (JSON.stringify(BR.planVon(p)) === neuS) return false; p.sfPlan = P; p.sfVar = 0; return true;
}

/* ==================== Leiste und Werkzeuge ==================== */
export const CSS = `
.acw-neu{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin:2px 0 6px}
.acw-neu button{display:flex;flex-direction:column;align-items:center;gap:3px;background:var(--c-panel);border:1px solid var(--c-line);border-radius:10px;padding:7px 2px 5px;font-size:11px;line-height:1.1;cursor:pointer;min-width:0}
.acw-neu button:hover{border-color:var(--c-acc)}.acw-neu svg{width:24px;height:24px;color:var(--c-acc)}
.acw-neu button[aria-pressed=true]{background:var(--c-acc);border-color:var(--c-acc);color:var(--c-accink);--c-card:var(--c-acc)}.acw-neu button[aria-pressed=true] svg{color:var(--c-accink)}
.acw-kopf{display:flex;align-items:center;gap:8px;margin:4px 0 8px}.acw-kopf svg{width:26px;height:26px;color:var(--c-acc);flex:none}.acw-kopf input{flex:1;min-width:0;font-weight:600;background:transparent;border:1px solid transparent;border-radius:8px;padding:4px 6px;outline:none}.acw-kopf input:hover,.acw-kopf input:focus{border-color:var(--c-line);background:var(--c-panel)}
.acw-akt{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 6px}.acw-akt .acb{padding:5px 9px;font-size:12.5px}
.acw-list{display:flex;flex-wrap:wrap;gap:4px;padding:2px 0 8px}.acw-list button{border:1px solid var(--c-line);background:var(--c-panel);border-radius:999px;padding:3px 9px;font-size:12px;cursor:pointer}.acw-list button:hover{border-color:var(--c-acc)}.acw-list button[aria-pressed=true]{background:var(--c-acc);border-color:var(--c-acc);color:var(--c-accink)}
.acw-bar{position:absolute;left:12px;right:12px;margin:0 auto;width:fit-content;bottom:48px;display:flex;flex-wrap:wrap;justify-content:center;gap:5px;background:rgba(238,231,216,.94);border:1px solid var(--c-line);border-radius:16px;padding:6px;box-shadow:0 8px 22px -12px rgba(58,52,43,.5)}
.acw-bar[hidden]{display:none}.acw-bar:not([hidden])~.ac-toast{bottom:112px}
.acw-bar .acb{padding:6px 10px;font-size:13px;white-space:nowrap}.acw-bar .acw-nb{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--c-soft);padding:0 4px}.acw-bar select{width:auto;padding:4px 6px;font-size:12.5px}
.acw-hin{background:#e3ece9;border:1px solid var(--c-acc);border-radius:10px;padding:8px 10px;font-size:13px;margin:0 0 8px}
@media(max-width:760px){.acw-bar{left:8px;right:8px;bottom:8px;width:auto;flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;scrollbar-width:none}.acw-bar .acb,.acw-bar .acw-nb{flex:none}.acw-neu{grid-template-columns:repeat(5,1fr)}}
`;
const ICO = (a) => '<svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">' + ARTEN[a].icon + "</svg>";
const dez = (st) => { const s = String(st); return s.indexOf(".") < 0 ? 0 : Math.min(2, s.length - s.indexOf(".") - 1); };

export function createWerk(api) {
  const { box, bar } = api; let html = "", barH = "", tot = false; BR.toast = api.toast; WAHL = []; NEU = null;
  const plan = () => BR.planVon(api.get()), an = () => BR.istBau(api.get());
  /* eine Änderung am Plan: Kopie anlegen, ändern, übernehmen */
  function aendere(fn, still) { const P = kopie(plan()), r = fn(P), Q = Array.isArray(r) && r.length && typeof r[0] === "object" && r[0].a ? r : Array.isArray(r) && r.leer ? [] : P; const p = api.get(); p.sfPlan = Q; p.sfVar = 0; if (!still) api.commit(); sync(); api.neu(); return r; }
  const waehle = (ids) => { WAHL = ids; NEU = null; sync(); api.griffe(); };

  function feldHTML(d, t) {
    const id = "acw-" + d.k, lab = esc(tl(d.l)), v = val(t, d.k);
    if (d.type === "range") return '<div class="acr"><label for="' + id + '">' + lab + '</label><div class="acv"><input type="range" id="' + id + '" data-wk="' + d.k + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '" value="' + v + '"><input type="number" class="acn" data-wn="' + d.k + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '" value="' + (+v).toFixed(dez(d.step)) + '" aria-label="' + lab + '"><span class="acu">' + esc(d.u || "") + "</span></div></div>";
    if (d.type === "select") return '<div class="acr"><label for="' + id + '">' + lab + '</label><select id="' + id + '" data-wk="' + d.k + '">' + d.opts.map((o) => '<option value="' + o.v + '"' + (o.v === v ? " selected" : "") + ">" + esc(tl(o.l)) + "</option>").join("") + "</select></div>";
    return '<div class="acr acrow"><label for="' + id + '">' + lab + '</label><input type="checkbox" id="' + id + '" data-wk="' + d.k + '"' + (v ? " checked" : "") + "></div>";
  }
  const sichtbar = (d, t, P) => (!d.show || d.show(t)) && !(d.g === "eg" && t.a !== "platz" && (t.auf || t.y > 0.05)) && !(d.k === "un" && (t.auf || !(t.y > 0.05))) && !(P && d.k === "y" && t.a === "ganz" && t.auf);
  function zeichne() {
    const P = plan(), S = WAHL.map((id) => teil(P, id)).filter(Boolean), t = S[0], gleich = t && S.every((q) => q.a === t.a && (q.a !== "ganz" || q.ty === t.ty));
    let h = '<div class="acbox"><div class="acl">' + esc(t_("neu")) + '</div><div class="acw-neu">' + ART_LISTE.map((a) => '<button type="button" data-wneu="' + a + '" aria-pressed="' + (NEU === a) + '" title="' + esc(tl(ARTEN[a].name)) + '">' + ICO(a) + "<span>" + esc(tl(ARTEN[a].kurz)) + "</span></button>").join("") + '</div><p class="acsm">' + esc(NEU ? t_("setz", { n: tl(ARTEN[NEU].name) }) : t_("hin")) + "</p></div>";
    if (!t) h += '<p class="acw-hin">' + esc(t_("leer")) + "</p>";
    else {
      h += '<div class="acbox"><div class="acw-kopf">' + ICO(t.a) + (S.length > 1 ? "<b>" + esc(t_("mehr", { n: S.length })) + "</b>" : '<input type="text" maxlength="30" data-wname value="' + esc(t.nm || "") + '" placeholder="' + esc(tl(ARTEN[t.a].name)) + '" aria-label="Name">') + '</div><div class="acw-akt">' + akt("wf") + akt("wd") + (S.length === 1 && t.a === "koerper" ? akt("etage") : "") + akt("std") + (S.length === 1 && P.some((q) => q !== t && q.a === t.a) ? akt("ueb") : "") + "</div></div>";
      const F = (gleich ? felder(t) : felder(t).filter((d) => S.every((q) => feld(q, d.k))).filter((d) => STIL_KEYS.indexOf(d.k) >= 0 || /^(w|d|h|fh|g|y)$/.test(d.k))).filter((d) => sichtbar(d, t, P));
      GRUPPEN.forEach((g) => { const L = F.filter((d) => d.g === g.id); if (L.length) h += '<details class="acg" data-wg="' + g.id + '"' + (OFFEN[g.id] ? " open" : "") + "><summary>" + esc(tl(g.l)) + "</summary>" + L.map((d) => feldHTML(d, t)).join("") + "</details>"; });
    }
    const z = {}; h += '<details class="acg" data-wg="liste"' + (OFFEN.liste ? " open" : "") + "><summary>" + esc(t_("alle")) + " (" + P.length + ')</summary><div class="acw-list"><button type="button" data-wakt="alles">' + esc(t_("alleW")) + "</button>" + P.map((q) => { z[q.a] = (z[q.a] || 0) + 1; return '<button type="button" data-wid="' + q.id + '" aria-pressed="' + (WAHL.indexOf(q.id) >= 0) + '">' + esc(q.nm || tl(ARTEN[q.a].kurz) + " " + z[q.a]) + "</button>"; }).join("") + "</div></details>";
    return h;
  }
  const akt = (k) => '<button type="button" class="acb" data-wakt="' + k + '">' + esc(t_(k)) + "</button>";
  function leiste() { if (!an() || !WAHL.length && !NEU) return ""; if (NEU) return '<span class="acw-nb">' + esc(t_("setz", { n: tl(ARTEN[NEU].name) })) + "</span>" + '<button type="button" class="acb" data-wakt="ab">' + esc(tl(L2("Abbrechen", "Cancel"))) + "</button>"; const P = plan(), t = teil(P, WAHL[0]), eins = WAHL.length === 1; if (!t) return ""; return (eins && !/mast|zeichen|saeulen/.test(t.a) ? akt("drauf") : "") + akt("kop") + (eins && /koerper|platz|bruecke|tank/.test(t.a) ? akt("teilen") : "") + akt("spie") + akt("dre") + akt("wf") + akt("wd") + akt("weg") + (eins && /koerper/.test(t.a) ? '<label class="acw-nb">' + esc(t_("nb")) + '<select data-wnb>' + [["schieben", "nb1"], ["teilen", "nb2"], ["frei", "nb3"]].map((o) => '<option value="' + o[0] + '"' + (NB === o[0] ? " selected" : "") + ">" + esc(t_(o[1])) + "</option>").join("") + "</select></label>" : ""); }
  /* Struktur nur neu zeichnen, wenn sie sich ändert; sonst nur Werte setzen (beim Ziehen läuft das je Bild) */
  function struktur() { const P = plan(), S = WAHL.map((id) => teil(P, id)).filter(Boolean), t = S[0]; return [NEU, WAHL.join(","), P.map((q) => q.id + q.a + (q.nm || "")).join(","), S.map((q) => q.a + (q.ty || "")).join(","), t ? felder(t).filter((d) => sichtbar(d, t, P)).map((d) => d.k).join(",") : "", OFFEN.liste ? 1 : 0, api.lang()].join("|"); }
  function sync() {
    if (tot) return; const ja = an(); WAHL = ja ? WAHL.filter((id) => teil(plan(), id)) : []; box.hidden = !ja || api.tab() !== "teile"; const bh = leiste(); if (bh !== barH) { bar.innerHTML = barH = bh; } bar.hidden = !bh; if (box.hidden) { return; } const s = struktur(); if (s !== html) { const sc = api.scroll(); box.innerHTML = zeichne(); html = s; api.scroll(sc); return; }
    const t = teil(plan(), WAHL[0]); if (!t) return; box.querySelectorAll("[data-wk]").forEach((el) => { if (el === document.activeElement && el.type !== "range") return; const v = val(t, el.dataset.wk); if (el.type === "checkbox") el.checked = !!v; else if (String(el.value) !== String(v)) el.value = v; }); box.querySelectorAll("[data-wn]").forEach((el) => { if (el === document.activeElement) return; const d = feld(t, el.dataset.wn) || felder(t).find((q) => q.k === el.dataset.wn); el.value = (+val(t, el.dataset.wn)).toFixed(dez(d.step)); });
  }
  function setze(k, v, fertig) {
    aendere((P) => { WAHL.forEach((id) => { const t = teil(P, id), d = t && (feld(t, k) || felder(t).find((q) => q.k === k)); if (!d) return; if (d.type === "range") v = clamp(+v, d.min, d.max); if (k === "f") setzeStockwerke(t, v); else if (k === "x") verschiebe(P, [id], v - (t.x || 0), 0); else if (k === "z") verschiebe(P, [id], 0, v - (t.z || 0)); else if (k === "g") drehe(P, [id], v - (t.g || 0)); else { t[k] = v; if (d.def === v && !/^(w|d|h|n|y)$/.test(k)) delete t[k]; if (k === "ty") Object.keys(t).forEach((e) => { if (e.indexOf("q_") === 0) delete t[e]; }); } }); }, !fertig); if (fertig) api.commit();
  }
  function aktion(k) {
    const P0 = plan(), ids = WAHL.slice(), voll = (n) => { if (P0.length + n > MAX) { api.toast(t_("viele", { n: MAX }), true); return true; } return false; };
    if (k === "alles") { waehle(P0.map((t) => t.id)); return; } if (k === "nichts") { waehle([]); return; } if (k === "ab") { NEU = null; sync(); api.griffe(); return; } if (!ids.length) return;
    if (k === "weg") { WAHL = []; aendere((P) => { const Q = loesche(P, ids); if (!Q.length) { const e = neu(Q, "koerper", {}); void e; } return Q; }); return; }
    if (k === "kop") { if (voll(ids.length)) return; let n; aendere((P) => { n = kopiere(P, ids); }); waehle(n); } else if (k === "spie") { if (voll(ids.length)) return; let n; aendere((P) => { n = spiegle(P, ids); }); waehle(n); }
    else if (k === "drauf") { if (voll(1)) return; let n; aendere((P) => { const u = teil(P, ids[0]); n = setzeAuf(P, ids[0], u.a === "rund" ? "rund" : "koerper", { fa: val(u, "fa") || "auto", fb: feld(u, "fb") ? val(u, "fb") : 3.6, da: "auto" }); }); if (n) waehle([n]); }
    else if (k === "teilen" || k === "etage") { if (voll(1)) return; let n = null; const Q = kopie(P0); if (!schneide(Q, ids[0], k === "etage")) { api.toast(t_("sch"), true); return; } aendere((P) => { n = schneide(P, ids[0], k === "etage"); }); waehle([n]); }
    else if (k === "dre") aendere((P) => { drehe(P, ids, 15); }); else if (k === "wf") aendere((P) => { const r = zufall(); ids.forEach((id) => wuerfleForm(P, id, r)); }); else if (k === "wd") aendere((P) => { const r = zufall(); ids.forEach((id) => wuerfleDetails(P, id, r)); });
    else if (k === "std") aendere((P) => { ids.forEach((id) => { const t = teil(P, id); felder(t).forEach((d) => { if (!/^(w|d|h|x|y|z|g|n|ty|fh)$/.test(d.k)) delete t[d.k]; }); }); }); else if (k === "ueb") aendere((P) => { uebertrage(P, ids[0], P.map((t) => t.id)); }); api.griffe();
  }
  /* ---------- Setzen eines neuen Teils ---------- hit = { id, p, n } aus viewport.treffer; Ergebnis: fertiges Teil für die Vorschau oder null */
  function platz(hit) {
    if (!hit) return null; const P = plan(), u = hit.id ? teil(P, hit.id) : null, a = NEU, n = ARTEN[a].neu, t = Object.assign({ a: a, s: 1 }, n), sn = (v) => rnd(v, RAST); t.x = sn(hit.p[0]); t.z = sn(hit.p[2]); delete t.y;
    if (!u || u.a === "platz") { if (a === "bruecke" || a === "plattform") t.y = n.y; if (a !== "platz" && u && val(u, "ra") === "stufen") t.y = 0.5; return t; } if (a === "platz") return t; if (a === "ganz") { if (hit.n[1] > 0.5) t.auf = u.id; return t; }
    if (hit.n[1] > 0.5 || hit.p[1] > kasten(P, u).y1 - 0.4) { const m = masse(u); t.auf = u.id; if (u.g) t.g = u.g; if (t.w) t.w = Math.max(1, Math.min(t.w, rnd(m.w * 0.8, 0.5))); if (t.d) t.d = Math.max(1, Math.min(t.d, rnd(m.d * 0.8, 0.5))); if (a === "koerper" || a === "rund") t.h = 6.2; return t; }
    /* an der Wand: Blickrichtung nach außen, Höhe auf ganze Stockwerke */
    const y0 = basisY(P, u), fh = feld(u, "fh") ? val(u, "fh") : 3, eh = !u.auf && !(u.y > 0.05) && feld(u, "eh") ? val(u, "eh") : 0, y = Math.max(0, hit.p[1] - y0 - eh), l = Math.hypot(hit.n[0], hit.n[2]) || 1, N = [hit.n[0] / l, hit.n[2] / l], g = rnd(Math.atan2(N[0], N[1]) * 180 / Math.PI, 5); let yy = y0 + (hit.p[1] - y0 < eh ? 0 : eh + Math.floor(y / fh) * fh); if (yy < 0.6 && !/plattform|bruecke/.test(a)) yy = 0; const s = yy > 0;
    if (a === "bruecke") { t.g = g + 90 > 180 ? g - 270 : g + 90; t.w = 10; const o = t.w / 2 - 0.4; t.x = sn(hit.p[0] + N[0] * o); t.z = sn(hit.p[2] + N[1] * o); t.y = rnd(Math.max(2.5, yy), 0.1); return t; }
    if (s && (a === "koerper" || a === "rund")) { t.w = a === "rund" ? 4 : 5; t.d = a === "rund" ? 4 : 3; t.h = rnd(fh * 2, 0.1); t.fh = fh; t.fa = a === "rund" ? "band" : "gross"; t.fd = 1; } if (g) t.g = g; const o = (masse(t).d || 2) / 2 - (s ? 0.25 : 0.05); t.x = rnd(hit.p[0] + N[0] * o, 0.25); t.z = rnd(hit.p[2] + N[1] * o, 0.25); if (s) t.y = rnd(yy, 0.1); if (a === "plattform") t.y = rnd(Math.max(2, yy), 0.1); return t;
  }
  function klick(hit, e) {
    if (!an()) return false; if (NEU) { const v = platz(hit); if (!v) return true; if (plan().length >= MAX) { api.toast(t_("viele", { n: MAX }), true); return true; } let id; aendere((P) => { const t = Object.assign({}, v, { id: neueId(P), s: 1 + Math.floor(Math.random() * 99990) }); P.push(t); id = t.id; }); const mehr = e && e.shiftKey; if (!mehr) NEU = null; WAHL = [id]; api.zeigeTab(); sync(); api.griffe(); return true; }
    const id = hit && hit.id; if (!id) { if (WAHL.length) waehle([]); return true; } if (e && (e.shiftKey || e.ctrlKey || e.metaKey)) { const i = WAHL.indexOf(id); waehle(i < 0 ? WAHL.concat(id) : WAHL.filter((q) => q !== id)); } else waehle([id]); api.zeigeTab(); return true;
  }
  function taste(e) {
    if (!an()) return false; const k = e.key, c = e.ctrlKey || e.metaKey; if (k === "Escape") { if (NEU) { NEU = null; sync(); api.griffe(); return true; } if (WAHL.length) { waehle([]); return true; } return false; }
    if (c && k.toLowerCase() === "a") { aktion("alles"); return true; } if (!WAHL.length) return false; if (k === "Delete" || k === "Backspace") { aktion("weg"); return true; } if (c && k.toLowerCase() === "d") { aktion("kop"); return true; } if (!c && !e.altKey && k.toLowerCase() === "r") { aendere((P) => { drehe(P, WAHL, e.shiftKey ? -15 : 15); }); return true; }
    const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]; if (v) { const s = e.shiftKey ? 2 : 0.5; aendere((P) => { verschiebe(P, WAHL, v[0] * s, v[1] * s); }); return true; } return false;
  }
  const onC = (e) => {
    const n = e.target.closest("[data-wneu]"); if (n) { NEU = NEU === n.dataset.wneu ? null : n.dataset.wneu; WAHL = []; sync(); api.griffe(); return; } const a = e.target.closest("[data-wakt]"); if (a) { aktion(a.dataset.wakt); return; } const i = e.target.closest("[data-wid]"); if (i) { const id = +i.dataset.wid; waehle(e.shiftKey || e.ctrlKey ? (WAHL.indexOf(id) < 0 ? WAHL.concat(id) : WAHL.filter((q) => q !== id)) : [id]); }
  };
  const onI = (e) => { const el = e.target, k = el.dataset.wk || el.dataset.wn; if (el.dataset.wname !== undefined) { return; } if (!k || el.tagName === "SELECT") return; if (el.dataset.wn && !isFinite(parseFloat(el.value))) return; const v = el.type === "checkbox" ? el.checked : parseFloat(el.value); setze(k, v, false); };
  const onCh = (e) => { const el = e.target; if (el.dataset.wnb !== undefined) { NB = el.value; return; } if (el.dataset.wname !== undefined) { aendere((P) => { const t = teil(P, WAHL[0]); if (t) { t.nm = el.value.trim().slice(0, 30); if (!t.nm) delete t.nm; } }); return; } const k = el.dataset.wk || el.dataset.wn; if (!k) return; if (el.tagName === "SELECT") setze(k, el.value, true); else api.commit(); };
  const onT = (e) => { const g = e.target.dataset && e.target.dataset.wg; if (g) { OFFEN[g] = e.target.open; if (g === "liste") html = struktur(); } };
  [box, bar].forEach((b) => { b.addEventListener("click", onC); b.addEventListener("input", onI); b.addEventListener("change", onCh); b.addEventListener("toggle", onT, true); });
  return { sync: sync, klick: klick, taste: taste, wahl: () => WAHL, setzt: () => !!NEU, geist: (hit) => { const t = platz(hit); if (!t) return null; const P = kopie(plan()); t.id = neueId(P); P.push(t); return kasten(P, t); }, aktion: aktion, setze: setze, waehle: waehle, neuArt: (a) => { NEU = a; sync(); api.griffe(); },
    destroy() { tot = true; [box, bar].forEach((b) => { b.removeEventListener("click", onC); b.removeEventListener("input", onI); b.removeEventListener("change", onCh); b.removeEventListener("toggle", onT, true); b.innerHTML = ""; b.hidden = true; }); WAHL = []; NEU = null; START = null; } };
}
