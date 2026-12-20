// ===== panel.js · Einstellungs-Leiste, automatisch aus dem Parameter-Schema des Editors gebaut =====
import { tl, t, clamp } from "ac/core.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dec = (step) => { const s = String(step); return s.indexOf(".") < 0 ? 0 : s.length - s.indexOf(".") - 1; };
const open = {};

export function createPanel(host, ed, params, cb) {
  const html = ed.groups.map((g) => {
    const rows = ed.params.filter((p) => p.g === g.id).map((p) => row(p).replace('<div class="acr', '<div data-row="' + p.k + '" class="acr')).join("");
    return '<details class="acg" data-g="' + g.id + '" data-tab="' + (g.tab || (ed.tabs ? ed.tabs[0].id : "")) + '"' + ((open[ed.id + g.id] != null ? open[ed.id + g.id] : !g.closed) ? " open" : "") + '><summary>' + esc(tl(g.l)) + '</summary>' + rows + '</details>';
  }).join("");
  function row(p) {
      const id = "acp-" + p.k, lab = esc(tl(p.l));
      if (p.type === "range") return '<div class="acr"><label for="' + id + '">' + lab + '</label><div class="acv"><input type="range" id="' + id + '" data-k="' + p.k + '" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '"><input type="number" class="acn" data-n="' + p.k + '" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '"><span class="acu">' + esc(p.u || "") + '</span></div></div>';
      if (p.type === "select") return '<div class="acr"><label for="' + id + '">' + lab + '</label><select id="' + id + '" data-k="' + p.k + '">' + p.opts.map((o) => '<option value="' + o.v + '">' + esc(tl(o.l)) + '</option>').join("") + '</select></div>';
      if (p.type === "color") return '<div class="acr acrow"><label for="' + id + '">' + lab + '</label><input type="color" id="' + id + '" data-k="' + p.k + '"></div>';
      if (p.type === "bool") return '<div class="acr acrow"><label for="' + id + '">' + lab + '</label><input type="checkbox" id="' + id + '" data-k="' + p.k + '"></div>';
      if (p.type === "action") return '<div class="acr"><button type="button" class="acb pri" data-wact="' + p.k + '" style="width:100%">' + lab + '</button></div>';   /* Knopf (seit v0.22) */
      if (p.type === "points") return '<div class="acr acpts" data-pts="' + p.k + '"><label>' + lab + '</label><div class="acpl"></div><button type="button" class="acb" data-ptadd="' + p.k + '" style="width:100%;justify-content:center">＋ ' + esc(tl(p.addL)) + '</button></div>';   /* Punkt-Liste (seit v0.26) */
      if (p.type === "seed") return '<div class="acr"><label for="' + id + '">' + lab + '</label><div class="acv"><input type="number" class="acn acseed" id="' + id + '" data-k="' + p.k + '" min="1" max="999999" step="1"><button type="button" class="acb" data-roll="' + p.k + '">🎲 ' + esc(t("roll")) + '</button></div></div>';
      return "";
  }
  host.innerHTML = html;

  /* Regler je nach Einstellung ein- oder ausblenden (seit v0.13, z. B. je Haustyp); Reiter (seit v0.16) blenden ganze Gruppen aus */
  let tab = ed.tabs ? ed.tabs[0].id : "";
  function vis(p) {
    ed.params.forEach((d) => { if (!d.show) return; const el = host.querySelector('[data-row="' + d.k + '"]'); if (el) el.hidden = !d.show(p); });
    host.querySelectorAll(".acg").forEach((g) => { const rows = g.querySelectorAll("[data-row]"); g.hidden = (ed.tabs && g.dataset.tab !== tab) || (rows.length > 0 && Array.prototype.every.call(rows, (r) => r.hidden)); });
  }

  function sync(p) {
    ed.params.forEach((d) => {
      if (d.type === "points") { renderPts(d, p); return; }
      const el = host.querySelector('[data-k="' + d.k + '"]'); if (!el) return; const v = p[d.k];
      if (d.type === "bool") el.checked = !!v; else el.value = v;
      if (d.type === "range") { const n = host.querySelector('[data-n="' + d.k + '"]'); if (n) n.value = (+v).toFixed(dec(d.step)); }
    });
    vis(p);
  }
  const def = (k) => ed.params.find((p) => p.k === k);
  /* Punkt-Liste: je Zeile Nummer, X/Y/Z-Felder und Löschen; Klick auf die Zeile wählt den Punkt (Griffe im 3D-Bild folgen) */
  function renderPts(d, p) {
    const box = host.querySelector('[data-pts="' + d.k + '"] .acpl'); if (!box) return; const arr = p[d.k] || [], sel = Math.min(p[d.sel] | 0, arr.length - 1);
    box.innerHTML = arr.length ? arr.map((q, i) => '<div class="acprow' + (i === sel ? " sel" : "") + '" data-pi="' + i + '"><b>' + (i + 1) + '</b>' + [0, 1, 2].map((a) => '<input type="number" step="0.05" data-pa="' + a + '" min="' + d.lo[a] + '" max="' + d.hi[a] + '" value="' + (+q[a]).toFixed(2) + '" title="' + "XYZ"[a] + ' (m)">').join("") + '<button type="button" class="acb gh" data-pdel="' + i + '" title="' + esc(tl(d.delL)) + '">✕</button></div>').join("") : '<p class="acsm">' + esc(tl(d.emptyL)) + "</p>";
  }
  function ptsOf(el) { const box = el.closest("[data-pts]"); return box ? def(box.dataset.pts) : null; }
  function read(el) {
    const d = def(el.dataset.k); if (!d) return;
    let v;
    if (d.type === "range") v = clamp(+el.value, d.min, d.max);
    else if (d.type === "seed") v = Math.round(clamp(+el.value || 1, 1, 999999));
    else if (d.type === "bool") v = el.checked; else v = el.value;
    return { d: d, v: v };
  }
  host.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.pa !== undefined) {   /* Zahlenfeld eines Punktes */
      const d = ptsOf(el), i = +el.closest("[data-pi]").dataset.pi, a = +el.dataset.pa, n = parseFloat(el.value); if (!d || !isFinite(n)) return;
      const arr = (cb.get()[d.k] || []).map((q) => q.slice()); if (!arr[i]) return; arr[i][a] = clamp(n, d.lo[a], d.hi[a]); cb.set(d.k, arr); cb.set(d.sel, i); host.querySelectorAll('[data-pts="' + d.k + '"] .acprow').forEach((r) => r.classList.toggle("sel", +r.dataset.pi === i)); return;
    }
    if (el.dataset.n) {   /* Zahlenfeld neben dem Regler */
      const d = def(el.dataset.n), n = parseFloat(el.value); if (!isFinite(n)) return;
      const v = clamp(n, d.min, d.max), r = host.querySelector('[data-k="' + d.k + '"]'); r.value = v; cb.set(d.k, v); if (cb.get) vis(cb.get()); return;
    }
    const r = read(el); if (!r) return;
    if (r.d.type === "range") { const n = host.querySelector('[data-n="' + r.d.k + '"]'); if (n) n.value = r.v.toFixed(dec(r.d.step)); }
    cb.set(r.d.k, r.v);
    if (cb.get) vis(cb.get());
  });
  host.addEventListener("change", () => cb.commit());
  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-roll]"); if (b) { cb.roll(b.dataset.roll); return; }
    let x = e.target.closest("[data-ptadd]");
    if (x) { const d = def(x.dataset.ptadd), arr = (cb.get()[d.k] || []).map((q) => q.slice()); if (arr.length >= (d.maxN || 12)) return; arr.push(d.add(cb.get())); cb.set(d.k, arr); cb.set(d.sel, arr.length - 1); renderPts(d, cb.get()); cb.commit(); return; }
    x = e.target.closest("[data-pdel]");
    if (x) { const d = ptsOf(x), i = +x.dataset.pdel, arr = (cb.get()[d.k] || []).map((q) => q.slice()); arr.splice(i, 1); cb.set(d.k, arr); cb.set(d.sel, Math.max(0, Math.min(i, arr.length - 1))); renderPts(d, cb.get()); cb.commit(); return; }
    x = e.target.closest("[data-pi]");
    if (x && e.target.tagName !== "INPUT") { const d = ptsOf(x); cb.set(d.sel, +x.dataset.pi); renderPts(d, cb.get()); cb.commit(); }
  });
  host.addEventListener("toggle", (e) => { const g = e.target.dataset && e.target.dataset.g; if (g) open[ed.id + g] = e.target.open; }, true);
  sync(params);
  return { sync: sync, setTab: (id, p) => { tab = id; vis(p); } };
}
