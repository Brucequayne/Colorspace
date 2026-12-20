// ===== weapon/paint.js · Mal-Fläche des Weapon Creators (seit v0.22) =====
// Seitenansicht der Waffe malen: Raster aus 5-mm-Zellen, Farbklassen (Körper, Magazin/Griff, Lauf, Schaft, Optik),
// Pinsel, Radierer, Linie, Rechteck, Füllen. Im Hintergrund steht ein Mensch (1,80 m) als Maßstab, die Hand sitzt auf der Griffposition der Vorlagen.
// Zoom: Mausrad, Verschieben: Mitteltaste, rechte Taste oder Leertaste + ziehen.
import { GW, GH, CELL, GX0, CLS, HUMAN_HAND, emptyMask, encode, decode, templateMask, bboxOf, m2cx, m2cy } from "ac/weapon/mask.js";

const CSS = `
.wp{position:absolute;inset:0;display:flex;flex-direction:column;user-select:none;-webkit-user-select:none}
.wp canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;cursor:crosshair}
.wp-bar{position:relative;z-index:3;display:flex;flex-wrap:wrap;gap:5px;padding:8px 8px 0;pointer-events:none}
.wp-bar>*{pointer-events:auto}
.wp-grp{display:flex;gap:3px;flex-wrap:wrap;background:rgba(238,231,216,.93);border:1px solid var(--c-line);border-radius:14px;padding:3px}
.wp-b{border:1px solid transparent;background:transparent;border-radius:10px;padding:5px 9px;font-size:13px;font-weight:600;color:var(--c-ink);cursor:pointer;display:flex;align-items:center;gap:6px;white-space:nowrap}
.wp-b:hover{background:rgba(91,138,134,.14)}
.wp-b[aria-pressed=true]{background:var(--c-acc);color:var(--c-accink)}
.wp-b i{width:13px;height:13px;border-radius:50%;display:inline-block;border:2px solid rgba(255,255,255,.75);box-shadow:0 0 0 1px rgba(0,0,0,.25)}
.wp-b[aria-pressed=true] i{border-color:#fff}
.wp-sz{display:flex;align-items:center;gap:6px;padding:0 8px;font-size:12px;color:var(--c-soft)}
.wp-sz input{width:92px;accent-color:var(--c-acc)}
.wp-hint{position:absolute;left:10px;bottom:8px;z-index:3;font-size:12px;color:#5f5848;background:rgba(238,231,216,.85);padding:3px 10px;border-radius:999px;pointer-events:none;max-width:calc(100% - 20px)}
`;

export function createPainter(host, api) {
  const en = () => api.lang() === "en", tx = (de, e) => (en() ? e : de);
  host.innerHTML = '<style>' + CSS + '</style><div class="wp"><canvas tabindex="0"></canvas><div class="wp-bar" id="wp-bar"></div><div class="wp-hint" id="wp-hint"></div></div>';
  const root = host.querySelector(".wp"), cv = root.querySelector("canvas"), ctx = cv.getContext("2d"), bar = root.querySelector("#wp-bar"), hint = root.querySelector("#wp-hint");
  const off = document.createElement("canvas"); off.width = GW; off.height = GH;
  const octx = off.getContext("2d"), img = octx.createImageData(GW, GH), px32 = new Uint32Array(img.data.buffer);
  const RGBA = [0], le = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  CLS.forEach((c, i) => { if (!c) return; const n = parseInt(c.col.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255, a = 235; RGBA[i] = le ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0; });

  let mask = emptyMask(), lastText = "", cls = 1, tool = "brush", size = 3, W = 1, H = 1, dpr = 1, raf = 0, imgDirty = true, disposed = false;
  const view = { s: 300, ox: 0, oy: 0 };
  let cur = null, stroke = null, pan = null, space = false, shapeStart = null, shapeEnd = null, lastPush = 0;
  const ptrs = new Map(); let pinch = null;

  /* ---------- Oberfläche ---------- */
  const TOOLS = [["brush", "✎", "Pinsel", "Brush", "B"], ["eraser", "⌫", "Radierer", "Eraser", "E"], ["line", "╱", "Linie", "Line", "L"], ["rect", "▭", "Rechteck", "Rectangle", "R"], ["fill", "◐", "Füllen", "Fill", "G"]];
  function renderBar() {
    bar.innerHTML = '<div class="wp-grp">' + CLS.filter(Boolean).map((c) => '<button type="button" class="wp-b" data-cls="' + c.id + '" aria-pressed="' + (cls === c.id && tool !== "eraser") + '" title="' + (en() ? c.hint.en : c.hint.de) + ' [' + c.id + ']"><i style="background:' + c.col + '"></i>' + (en() ? c.l.en : c.l.de) + '</button>').join("") + '</div>' +
      '<div class="wp-grp">' + TOOLS.map((q) => '<button type="button" class="wp-b" data-tool="' + q[0] + '" aria-pressed="' + (tool === q[0]) + '" title="' + (en() ? q[3] : q[2]) + ' [' + q[4] + ']">' + q[1] + ' ' + (en() ? q[3] : q[2]) + '</button>').join("") +
      '<span class="wp-sz">' + tx("Größe", "Size") + ' <input type="range" min="1" max="40" step="1" value="' + size + '" data-size><b id="wp-szv">' + (size * 0.5).toFixed(1) + ' cm</b></span></div>' +
      '<div class="wp-grp"><button type="button" class="wp-b" data-pact="tpl" title="' + tx("Vorlage des gewählten Waffentyps laden", "Load the template of the selected weapon type") + '">↺ ' + tx("Vorlage", "Template") + '</button><button type="button" class="wp-b" data-pact="clear">✕ ' + tx("Leeren", "Clear") + '</button><button type="button" class="wp-b" data-pact="fit">⌖ ' + tx("Ansicht", "View") + '</button></div>';
    showHint();
  }
  function showHint(extra) {
    const c = CLS[cls];
    hint.textContent = (extra ? extra + " · " : "") + (tool === "eraser" ? tx("Radierer", "Eraser") : (en() ? c.l.en : c.l.de) + ": " + (en() ? c.hint.en : c.hint.de));
  }
  bar.addEventListener("click", (e) => {
    const c = e.target.closest("[data-cls]"); if (c) { cls = +c.dataset.cls; if (tool === "eraser") tool = "brush"; renderBar(); return; }
    const t = e.target.closest("[data-tool]"); if (t) { tool = t.dataset.tool; renderBar(); return; }
    const a = e.target.closest("[data-pact]"); if (!a) return;
    if (a.dataset.pact === "tpl") { mask = templateMask(api.get().type); push(true); }
    else if (a.dataset.pact === "clear") { mask = emptyMask(); push(true); }
    else if (a.dataset.pact === "fit") fitView();
  });
  bar.addEventListener("input", (e) => { if (e.target.dataset.size != null) { size = +e.target.value; root.querySelector("#wp-szv").textContent = (size * 0.5).toFixed(1) + " cm"; dirty(); } });

  /* ---------- Ansicht ---------- */
  const X = (x) => x * view.s + view.ox, Y = (y) => view.oy - y * view.s, ix = (px) => (px - view.ox) / view.s, iy = (py) => (view.oy - py) / view.s;
  function fitView() {
    const x0 = -0.35, x1 = 1.55, y0 = -0.05, y1 = 1.9, top = 52, s = Math.min((W - 30) / (x1 - x0), (H - top - 34) / (y1 - y0));
    view.s = Math.max(60, s); view.ox = W / 2 - (x0 + x1) / 2 * view.s; view.oy = top + (H - top) / 2 + (y0 + y1) / 2 * view.s - 6; dirty();
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    if (w === W && h === H && cv.width === Math.round(w * dpr)) return;
    const first = W === 1; W = w; H = h; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); if (first || !view.fitted) { fitView(); view.fitted = true; } dirty();
  }
  const ro = new ResizeObserver(resize); ro.observe(host);

  /* ---------- Raster ---------- */
  function refreshAll() { for (let j = 0; j < GH; j++) { const o = j * GW, r = (GH - 1 - j) * GW; for (let i = 0; i < GW; i++) px32[r + i] = RGBA[mask[o + i]] || 0; } imgDirty = true; dirty(); }
  function setCell(i, j, c) { if (i < 0 || j < 0 || i >= GW || j >= GH) return; const k = j * GW + i; if (mask[k] === c) return; mask[k] = c; px32[(GH - 1 - j) * GW + i] = RGBA[c] || 0; imgDirty = true; }
  function stamp(ci, cj, d, c) {
    const r = Math.max(0.5, d / 2), r2 = r * r - (d <= 1 ? 0 : 0);
    for (let j = Math.floor(cj - r); j <= Math.ceil(cj + r); j++) for (let i = Math.floor(ci - r); i <= Math.ceil(ci + r); i++) { const dx = i + 0.5 - ci, dy = j + 0.5 - cj; if (d <= 1 ? (i === Math.floor(ci) && j === Math.floor(cj)) : dx * dx + dy * dy <= r2) setCell(i, j, c); }
  }
  const brushCls = () => (tool === "eraser" ? 0 : cls);
  function line(a, b, d, c) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(0.5, d * 0.25))); for (let k = 0; k <= n; k++) stamp(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, d, c); }
  function rect(a, b, c) { const i0 = Math.min(Math.floor(a[0]), Math.floor(b[0])), i1 = Math.max(Math.floor(a[0]), Math.floor(b[0])), j0 = Math.min(Math.floor(a[1]), Math.floor(b[1])), j1 = Math.max(Math.floor(a[1]), Math.floor(b[1])); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) setCell(i, j, c); }
  function flood(i, j, c) {
    if (i < 0 || j < 0 || i >= GW || j >= GH) return; const from = mask[j * GW + i]; if (from === c) return;
    const st = [j * GW + i]; mask[st[0]] = c; px32[(GH - 1 - j) * GW + i] = RGBA[c] || 0;
    while (st.length) {
      const k = st.pop(), x = k % GW, y = (k / GW) | 0;
      [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].forEach((p) => { if (p[0] < 0 || p[1] < 0 || p[0] >= GW || p[1] >= GH) return; const q = p[1] * GW + p[0]; if (mask[q] === from) { mask[q] = c; px32[(GH - 1 - p[1]) * GW + p[0]] = RGBA[c] || 0; st.push(q); } });
    }
    imgDirty = true;
  }
  const cellOf = (e) => { const r = cv.getBoundingClientRect(), x = ix(e.clientX - r.left), y = iy(e.clientY - r.top); return [m2cx(x) - 0.5 + 0.5, m2cy(y)]; };   /* Zellkoordinate als Kommazahl */

  /* Text des Rasters an die Waffe geben: laufend (ohne Rückgängig-Schritt) und am Ende (mit) */
  function push(final) {
    const text = encode(mask); lastText = text;
    if (final) { api.set("shape", text); api.commit(); } else api.live("shape", text);
    refreshAll();
  }

  /* ---------- Zeichnen ---------- */
  function dirty() { if (!raf && !disposed) raf = requestAnimationFrame(draw); }
  function human() {
    ctx.save(); ctx.fillStyle = ctx.strokeStyle = "#CFC4AB"; ctx.lineCap = ctx.lineJoin = "round"; const s = view.s;
    const L = (pts, w) => { ctx.lineWidth = w * s; ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke(); };
    L([[-0.02, 1.0], [0.02, 0.52], [-0.005, 0.1]], 0.15); L([[0.01, 1.0], [0.1, 0.55], [0.07, 0.1]], 0.14); L([[0.0, 0.045], [0.17, 0.045]], 0.085);
    L([[-0.015, 1.0], [-0.01, 1.42]], 0.27); L([[0.0, 1.5], [0.025, 1.6]], 0.1);
    ctx.beginPath(); ctx.arc(X(0.035), Y(1.69), 0.105 * s, 0, 7); ctx.fill();
    L([[-0.0, 1.44], [0.2, 1.2], [HUMAN_HAND[0], HUMAN_HAND[1]]], 0.085);
    ctx.fillStyle = "#BBAE92"; ctx.beginPath(); ctx.arc(X(HUMAN_HAND[0]), Y(HUMAN_HAND[1]), 0.04 * s, 0, 7); ctx.fill();
    /* Maßlinie 1,80 m */
    ctx.strokeStyle = "#8b8165"; ctx.fillStyle = "#6d6555"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(-0.31), Y(0)); ctx.lineTo(X(-0.31), Y(1.8)); ctx.moveTo(X(-0.34), Y(0)); ctx.lineTo(X(-0.28), Y(0)); ctx.moveTo(X(-0.34), Y(1.8)); ctx.lineTo(X(-0.28), Y(1.8)); ctx.stroke();
    ctx.font = "600 12px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.save(); ctx.translate(X(-0.335), Y(0.9)); ctx.rotate(-Math.PI / 2); ctx.fillText(tx("1,80 m", "1.80 m"), 0, 0); ctx.restore();
    ctx.restore();
  }
  function draw() {
    raf = 0; if (disposed) return;
    if (imgDirty) { octx.putImageData(img, 0, 0); imgDirty = false; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = "#E6DECB"; ctx.fillRect(0, 0, W, H);
    const s = view.s, xa = ix(0), xb = ix(W), ya = iy(H), yb = iy(0);
    /* Meter-Raster: 10 cm dünn, 50 cm kräftiger */
    ctx.lineWidth = 1;
    for (let q = Math.ceil(xa * 10); q <= Math.floor(xb * 10); q++) { ctx.strokeStyle = q % 5 === 0 ? "rgba(120,108,84,.34)" : "rgba(120,108,84,.14)"; ctx.beginPath(); ctx.moveTo(Math.round(X(q / 10)) + 0.5, 0); ctx.lineTo(Math.round(X(q / 10)) + 0.5, H); ctx.stroke(); }
    for (let q = Math.ceil(ya * 10); q <= Math.floor(yb * 10); q++) { ctx.strokeStyle = q % 5 === 0 ? "rgba(120,108,84,.34)" : "rgba(120,108,84,.14)"; ctx.beginPath(); ctx.moveTo(0, Math.round(Y(q / 10)) + 0.5); ctx.lineTo(W, Math.round(Y(q / 10)) + 0.5); ctx.stroke(); }
    ctx.fillStyle = "#6d6555"; ctx.font = "11px system-ui,sans-serif"; ctx.textAlign = "left";
    for (let q = Math.ceil(ya * 2); q <= Math.floor(yb * 2); q++) if (q > 0) ctx.fillText((q * 50) + " cm", 4, Math.round(Y(q / 2)) - 3);
    ctx.fillStyle = "#8b8165"; ctx.fillRect(0, Math.round(Y(0)), W, 2);
    human();
    ctx.textAlign = "right"; ctx.fillStyle = "#6d6555"; ctx.font = "600 12px system-ui,sans-serif"; ctx.fillText(tx("Mündung →", "Muzzle →"), W - 10, H - 12);
    /* Mal-Raster */
    ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, GW, GH, X(GX0), Y(GH * CELL), GW * CELL * s, GH * CELL * s);
    const pc = CELL * s;
    if (pc >= 6) {   /* einzelne Zellen sichtbar */
      ctx.strokeStyle = "rgba(60,50,30,.12)"; ctx.lineWidth = 1; ctx.beginPath();
      const i0 = Math.max(0, Math.floor(m2cx(xa))), i1 = Math.min(GW, Math.ceil(m2cx(xb))), j0 = Math.max(0, Math.floor(m2cy(ya))), j1 = Math.min(GH, Math.ceil(m2cy(yb)));
      for (let i = i0; i <= i1; i++) { const x = Math.round(X(GX0 + i * CELL)) + 0.5; ctx.moveTo(x, Y(j0 * CELL)); ctx.lineTo(x, Y(j1 * CELL)); }
      for (let j = j0; j <= j1; j++) { const y = Math.round(Y(j * CELL)) + 0.5; ctx.moveTo(X(GX0 + i0 * CELL), y); ctx.lineTo(X(GX0 + i1 * CELL), y); }
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(60,50,30,.35)"; ctx.setLineDash([5, 4]); ctx.strokeRect(X(GX0) + 0.5, Y(GH * CELL) + 0.5, GW * pc, GH * pc); ctx.setLineDash([]);
    /* Vorschau Linie / Rechteck */
    if (shapeStart && shapeEnd) {
      const col = tool === "eraser" ? "#888" : CLS[cls].col; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.globalAlpha = 0.75;
      const cx = (c) => X(GX0 + c * CELL), cy = (c) => Y(c * CELL);
      if (tool === "line") { ctx.lineWidth = Math.max(1, size * pc); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cx(shapeStart[0]), cy(shapeStart[1])); ctx.lineTo(cx(shapeEnd[0]), cy(shapeEnd[1])); ctx.stroke(); }
      else if (tool === "rect") { const a = [Math.min(Math.floor(shapeStart[0]), Math.floor(shapeEnd[0])), Math.min(Math.floor(shapeStart[1]), Math.floor(shapeEnd[1]))], b = [Math.max(Math.floor(shapeStart[0]), Math.floor(shapeEnd[0])) + 1, Math.max(Math.floor(shapeStart[1]), Math.floor(shapeEnd[1])) + 1]; ctx.fillRect(cx(a[0]), cy(b[1]), (b[0] - a[0]) * pc, (b[1] - a[1]) * pc); }
      ctx.globalAlpha = 1;
    }
    /* Pinselring */
    if (cur && !pan && tool !== "fill") {
      const r = Math.max(0.5, size / 2) * pc; ctx.strokeStyle = tool === "eraser" ? "#777" : CLS[cls].col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cur.x, cur.y, Math.max(2, r), 0, 7); ctx.stroke();
    }
  }

  /* ---------- Maus und Touch ---------- */
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    cv.focus(); cv.setPointerCapture(e.pointerId); const r = cv.getBoundingClientRect(); ptrs.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    if (ptrs.size === 2) { stroke = null; shapeStart = shapeEnd = null; pinch = null; return; }
    if (e.button === 1 || e.button === 2 || space) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.style.cursor = "grabbing"; return; }
    if (e.button !== 0) return;
    const c = cellOf(e);
    if (tool === "fill") { flood(Math.floor(c[0]), Math.floor(c[1]), cls); push(true); return; }
    if (tool === "line" || tool === "rect") { shapeStart = c; shapeEnd = c; stroke = { id: e.pointerId, shape: true }; dirty(); return; }
    stroke = { id: e.pointerId, last: c }; stamp(c[0], c[1], size, brushCls()); push(false); lastPush = performance.now();
  });
  cv.addEventListener("pointermove", (e) => {
    const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (ptrs.has(e.pointerId)) { const p = ptrs.get(e.pointerId), ox = p.x, oy = p.y; p.x = px; p.y = py; if (ptrs.size === 2) { twoFinger(e.pointerId, ox, oy); return; } }
    cur = { x: px, y: py };
    const c = cellOf(e), mx = ix(px), my = iy(py);
    showHint(Math.round(mx * 100) + " / " + Math.round(my * 100) + " cm");
    if (pan && e.pointerId === pan.id) { view.ox += e.clientX - pan.x; view.oy += e.clientY - pan.y; pan.x = e.clientX; pan.y = e.clientY; dirty(); return; }
    if (stroke && e.pointerId === stroke.id) {
      if (stroke.shape) shapeEnd = c;
      else { line(stroke.last, c, size, brushCls()); stroke.last = c; const now = performance.now(); if (now - lastPush > 140) { push(false); lastPush = now; } else { imgDirty = true; } }
    }
    dirty();
  });
  function twoFinger(id, ox, oy) {
    const a = [...ptrs.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
    if (pinch) { zoomAt(mx, my, d / pinch.d); view.ox += mx - pinch.mx; view.oy += my - pinch.my; }
    pinch = { d: d, mx: mx, my: my }; dirty();
  }
  function zoomAt(px, py, k) { const ns = Math.min(4000, Math.max(60, view.s * k)), f = ns / view.s; view.ox = px - (px - view.ox) * f; view.oy = py - (py - view.oy) * f; view.s = ns; }
  const up = (e) => {
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
    if (pan && e.pointerId === pan.id) { pan = null; cv.style.cursor = "crosshair"; return; }
    if (!stroke || e.pointerId !== stroke.id) return;
    if (stroke.shape) {
      const c = cellOf(e); shapeEnd = c;
      if (tool === "line") line(shapeStart, shapeEnd, size, brushCls()); else rect(shapeStart, shapeEnd, brushCls());
      shapeStart = shapeEnd = null;
    }
    stroke = null; push(true);
  };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", () => { cur = null; dirty(); });
  cv.addEventListener("wheel", (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); dirty(); }, { passive: false });
  cv.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
    if (k === " ") { space = true; cv.style.cursor = "grab"; e.preventDefault(); }
    else if (/^[1-5]$/.test(k)) { cls = +k; if (tool === "eraser") tool = "brush"; renderBar(); }
    else if (k === "b") { tool = "brush"; renderBar(); } else if (k === "e") { tool = "eraser"; renderBar(); } else if (k === "l") { tool = "line"; renderBar(); } else if (k === "r") { tool = "rect"; renderBar(); } else if (k === "g") { tool = "fill"; renderBar(); }
    else if (k === "[") { size = Math.max(1, size - 1); renderBar(); } else if (k === "]") { size = Math.min(40, size + 1); renderBar(); }
  });
  cv.addEventListener("keyup", (e) => { if (e.key === " ") { space = false; cv.style.cursor = "crosshair"; } });

  renderBar(); resize();
  return {
    sync(p) { if (p.shape !== lastText) { mask = decode(p.shape); lastText = p.shape; refreshAll(); } dirty(); },
    show() { resize(); dirty(); },
    destroy() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); host.innerHTML = ""; },
    _debug: { get mask() { return mask; }, view: view, setTool(t, c, s) { tool = t; if (c) cls = c; if (s) size = s; renderBar(); }, bbox: () => bboxOf(mask) }
  };
}
