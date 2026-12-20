// ===== planet/layers.js · Ebenen-Ansicht des Planet Creators (seit v0.23) =====
// Die Kugel von der Seite, in Streifen von Nordpol bis Südpol. Grenzen ziehen (Knöpfe rechts), Ebene anklicken, hinzufügen, löschen, schieben.
import { makeSurface } from "ac/planet/gen.js";

const CSS = `
.pl{position:absolute;inset:0;display:flex;flex-direction:column;user-select:none;-webkit-user-select:none}
.pl canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.pl-bar{position:relative;z-index:3;display:flex;flex-wrap:wrap;gap:5px;padding:8px 8px 0;pointer-events:none}
.pl-bar>*{pointer-events:auto}
.pl-grp{display:flex;gap:3px;flex-wrap:wrap;background:rgba(238,231,216,.93);border:1px solid var(--c-line);border-radius:14px;padding:3px;align-items:center}
.pl-b{border:1px solid transparent;background:transparent;border-radius:10px;padding:5px 9px;font-size:13px;font-weight:600;color:var(--c-ink);cursor:pointer;white-space:nowrap}
.pl-b:hover:not(:disabled){background:rgba(91,138,134,.14)}
.pl-b:disabled{opacity:.35;cursor:default}
.pl-t{padding:0 8px;font-size:12.5px;color:var(--c-soft);font-weight:600}
.pl-hint{position:absolute;left:10px;bottom:8px;z-index:3;font-size:12px;color:#5f5848;background:rgba(238,231,216,.85);padding:3px 10px;border-radius:999px;pointer-events:none;max-width:calc(100% - 20px)}
`;

export function createLayers(host, api) {
  const en = () => api.lang() === "en", tx = (de, e) => (en() ? e : de);
  host.innerHTML = "<style>" + CSS + '</style><div class="pl"><canvas tabindex="0"></canvas><div class="pl-bar" id="pl-bar"></div><div class="pl-hint" id="pl-hint"></div></div>';
  const root = host.querySelector(".pl"), cv = root.querySelector("canvas"), ctx = cv.getContext("2d"), bar = root.querySelector("#pl-bar"), hint = root.querySelector("#pl-hint");
  let W = 1, H = 1, dpr = 1, drag = null, raf = 0, disposed = false, geo = null;
  const hex = (c) => "#" + [c[0], c[1], c[2]].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("");
  const lin2s = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const css = (c) => hex([lin2s(c[0]), lin2s(c[1]), lin2s(c[2])]);

  function renderBar() {
    const p = api.get(), nl = p.nl, sel = Math.min(p.sel, nl);
    bar.innerHTML = '<div class="pl-grp"><button type="button" class="pl-b" data-a="addLayer"' + (nl >= 8 ? " disabled" : "") + ">＋ " + tx("Ebene", "Layer") + '</button><button type="button" class="pl-b" data-a="dupLayer"' + (nl >= 8 ? " disabled" : "") + ">⧉ " + tx("Kopie", "Copy") + '</button>' +
      '<button type="button" class="pl-b" data-a="layerUp"' + (sel <= 1 ? " disabled" : "") + ' title="' + tx("Ebene nach Norden schieben", "Move layer north") + '">▲</button><button type="button" class="pl-b" data-a="layerDown"' + (sel >= nl ? " disabled" : "") + ' title="' + tx("Ebene nach Süden schieben", "Move layer south") + '">▼</button>' +
      '<button type="button" class="pl-b" data-a="delLayer"' + (nl <= 1 ? " disabled" : "") + ">✕ " + tx("Löschen", "Delete") + '</button></div><div class="pl-grp"><span class="pl-t">' + tx("Ebene", "Layer") + " " + sel + " / " + nl + "</span></div>";
    hint.textContent = tx("Ebene anklicken zum Bearbeiten · Knöpfe rechts ziehen = Dicke ändern", "Click a layer to edit it · drag the knobs on the right to change thickness");
  }
  bar.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) api.action(b.dataset.a); });

  /* Grenzen als Anteil 0 … 1 von Nord nach Süd */
  function bounds(p) {
    const nl = p.nl; let s = 0; const w = []; for (let i = 0; i < nl; i++) { w.push(Math.max(0.5, p["l" + i + "_w"])); s += w[i]; }
    const b = [0]; let a = 0; for (let i = 0; i < nl; i++) { a += w[i] / s; b.push(a); } b[nl] = 1; return b;
  }
  function layout() {
    const top = Math.max(56, (bar.offsetHeight || 40) + 14), cx = Math.max(90, W * 0.42), cy = top + (H - top - 24) / 2, R = Math.max(40, Math.min(cx - 66, W - cx - 112, (H - top - 44) / 2));
    geo = { cx: cx, cy: cy, R: R, kx: cx + R + 26 };
  }
  const yOf = (t) => geo.cy - geo.R * Math.cos(Math.PI * t), tOf = (y) => Math.acos(Math.max(-1, Math.min(1, (geo.cy - y) / geo.R))) / Math.PI;

  /* Vorschau: die Kugel von der Seite, echt aus der Oberfläche gerechnet; nicht gewählte Ebenen sind abgedunkelt */
  const pv = document.createElement("canvas"), PD = 200; pv.width = PD; pv.height = PD;
  const pctx = pv.getContext("2d"), pimg = pctx.createImageData(PD, PD);
  const LUT = new Uint8Array(4097); for (let i = 0; i <= 4096; i++) { const v = i / 4096; LUT[i] = Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); }
  const q8 = (v) => LUT[Math.min(4096, Math.max(0, Math.round(v * 4096)))];
  let lastSig = "", renderT = 0;
  function renderPreview() {
    renderT = 0; if (disposed) return;
    const p = api.get(), S = makeSurface(p), o = S.o, sel = Math.min(p.sel, p.nl) - 1, d = pimg.data, r = PD / 2;
    for (let j = 0; j < PD; j++) for (let i = 0; i < PD; i++) {
      const x = (i + 0.5 - r) / r, y = -(j + 0.5 - r) / r, rr = x * x + y * y, k = (j * PD + i) * 4;
      if (rr >= 1) { d[k + 3] = 0; continue; }
      const z = Math.sqrt(1 - rr); S.sample(x, y, z, true);
      const f = p.nl > 1 ? 0.4 + 0.6 * Math.min(1, S.weightsAt(x, y, z)[sel] * 1.6) : 1;
      d[k] = q8(o.r) * f; d[k + 1] = q8(o.g) * f; d[k + 2] = q8(o.b) * f; d[k + 3] = 255;
    }
    pctx.putImageData(pimg, 0, 0); dirty();
  }
  const queue = (ms) => { if (!renderT && !disposed) renderT = setTimeout(renderPreview, ms == null ? 60 : ms); };
  function draw() {
    raf = 0; if (disposed) return;
    const p = api.get(), nl = p.nl, sel = Math.min(p.sel, nl) - 1, b = bounds(p);
    layout(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const { cx, cy, R } = geo;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(pv, cx - R, cy - R, R * 2, R * 2);
    const sh = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R * 1.05); sh.addColorStop(0, "rgba(255,255,255,.16)"); sh.addColorStop(0.6, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,.28)");
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = sh; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = "rgba(60,52,38,.55)"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = "600 12.5px system-ui,sans-serif"; ctx.textBaseline = "middle";
    for (let i = 0; i < nl; i++) {
      const ym = (yOf(b[i]) + yOf(b[i + 1])) / 2, half = Math.sqrt(Math.max(0, R * R - (ym - cy) * (ym - cy)));
      ctx.fillStyle = i === sel ? "#2f5c58" : "#6b6352"; ctx.textAlign = "right"; ctx.fillText((i + 1) + " · " + ((b[i + 1] - b[i]) * 100).toFixed(0) + " %", cx - half - 10, ym);
      if (i === sel) { ctx.fillStyle = "#5B8A86"; ctx.beginPath(); ctx.arc(cx - half - 4, ym, 3, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.textAlign = "left";
    for (let k = 1; k < nl; k++) {
      const y = yOf(b[k]), lat = 90 - b[k] * 180, x0 = cx + Math.sqrt(Math.max(0, R * R - (y - cy) * (y - cy)));
      ctx.strokeStyle = "rgba(60,52,38,.5)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(geo.kx, y); ctx.stroke();
      ctx.fillStyle = drag && drag.k === k ? "#5B8A86" : "#EEE7D8"; ctx.strokeStyle = "#5B8A86"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(geo.kx, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = drag && drag.k === k ? "#fff" : "#2f5c58"; ctx.textAlign = "center"; ctx.fillText("↕", geo.kx, y + 0.5);
      ctx.fillStyle = "#6b6352"; ctx.textAlign = "left"; ctx.fillText(Math.abs(lat).toFixed(0) + "° " + (lat >= 0 ? tx("N", "N") : tx("S", "S")), geo.kx + 15, y);
    }
    ctx.textAlign = "center"; ctx.fillStyle = "#6b6352"; ctx.fillText(tx("Nordpol", "North pole"), cx, yOf(0) - 12); ctx.fillText(tx("Südpol", "South pole"), cx, yOf(1) + 14);
  }
  const dirty = () => { if (!raf && !disposed) raf = requestAnimationFrame(draw); };
  function resize() { const r = host.getBoundingClientRect(); if (r.width < 2) return; hint.style.display = r.width < 520 ? "none" : ""; dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); dirty(); }
  const ro = new ResizeObserver(resize); ro.observe(host);

  function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  cv.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return; const p = api.get(), nl = p.nl, b = bounds(p), [x, y] = pos(e); layout();
    for (let k = 1; k < nl; k++) if (Math.hypot(x - geo.kx, y - yOf(b[k])) < 15) {
      /* alle Dicken auf Summe 100 bringen, dann beim Ziehen nur die zwei Nachbarn ändern */
      let s = 0; for (let i = 0; i < nl; i++) s += Math.max(0.5, p["l" + i + "_w"]);
      for (let i = 0; i < nl; i++) p["l" + i + "_w"] = Math.max(0.5, Math.round(Math.max(0.5, p["l" + i + "_w"]) / s * 1000) / 10);
      drag = { k: k, id: e.pointerId }; cv.setPointerCapture(e.pointerId); dirty(); return;
    }
    if (Math.hypot(x - geo.cx, y - geo.cy) < geo.R + 4) {
      const t = tOf(y); let i = 0; while (i < nl - 1 && t > b[i + 1]) i++;
      if (i + 1 !== p.sel) { api.set("sel", i + 1); api.commit(); }
    }
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drag) return; const p = api.get(), nl = p.nl, [, y] = pos(e), k = drag.k; layout();
    const b = bounds(p), lo = b[k - 1] + 0.006, hi = b[k + 1] - 0.006; if (hi <= lo) return;
    const t = Math.min(hi, Math.max(lo, tOf(y))), wa = Math.round((t - b[k - 1]) * 1000) / 10, wb = Math.round((b[k + 1] - t) * 1000) / 10;
    p["l" + (k - 1) + "_w"] = Math.max(0.5, wa); p["l" + k + "_w"] = Math.max(0.5, wb);
    const s = Math.min(p.sel, nl) - 1; if (s === k - 1) p.cur_w = p["l" + (k - 1) + "_w"]; if (s === k) p.cur_w = p["l" + k + "_w"];
    api.live("l" + k + "_w", p["l" + k + "_w"]); dirty();
  });
  const up = (e) => { if (!drag) return; drag = null; api.set("sel", api.get().sel); api.commit(); dirty(); };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  /* Änderungen an der Oberfläche im Reiter-Panel bemerken (die Ebenen-Ansicht wird sonst nur bei Knopfdruck benachrichtigt) */
  const poll = setInterval(() => { if (disposed) return; const sg = JSON.stringify(api.get()); if (sg !== lastSig) { lastSig = sg; queue(); } }, 220);
  resize(); renderBar(); lastSig = JSON.stringify(api.get()); renderPreview();
  return {
    sync() { renderBar(); lastSig = JSON.stringify(api.get()); queue(20); dirty(); }, show() { resize(); dirty(); },
    destroy() { disposed = true; cancelAnimationFrame(raf); clearTimeout(renderT); clearInterval(poll); ro.disconnect(); host.innerHTML = ""; }
  };
}
