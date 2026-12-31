// ===== minimap.js · Karte im Testflug (seit v0.28) =====
// 4. Knopf unten links öffnet ein verschiebbares Fenster mit einer Karte von oben (Norden oben = +Z, Osten rechts = −X, wie der Kurs im PFD).
// Zu sehen: Gelände (Farbe der Bodenschicht, Hang-Schattierung, Wasser), Flughäfen mit Pisten und Namen, das eigene Flugzeug als roter Pfeil
// in Flugrichtung und die geflogene Strecke als Linie. Mausrad zoomt (um den Mauszeiger), Ziehen verschiebt die Karte.
// Nach dem Verschieben folgt die Karte dem Flugzeug nicht mehr; der Knopf ⌖ (oder Doppelklick) zentriert wieder und folgt.
// Das Kartenbild wird beim ersten Öffnen in Häppchen gerechnet (einige Zeilen pro Bild), damit nichts ruckelt.
import { feld, menge, staerke } from "ef/gebiet.js";
import * as THREE from "three";
import { t, addTexts, L2, clamp, store, KEYS } from "ef/core.js";
import { LAYER_COL } from "ef/terrain.js";
import { verschiebbar, platzieren } from "ef/popup.js";
import { MP } from "ef/multiplayer.js";

addTexts({ mmBtn: L2("🗺 Karte", "🗺 Map"), mmFuss: L2("K: Karte schließen · Laufen geht weiter · Maus ziehen: umschauen", "K: close the map · you can keep walking · drag mouse: look around"), mmTitle: L2("Karte", "Map"), mmCenter: L2("Zentrieren und folgen", "Centre and follow"), mmHint: L2("Mausrad zoomen · ziehen verschieben · Doppelklick zentrieren", "Wheel zoom · drag to pan · double-click to centre"), mmW: L2("Wetter", "Weather"), mmWT: L2("Wind und Turbulenzen in deiner Flughöhe zeigen", "Show wind and turbulence at your altitude"), mmWL: L2("Turbulenz", "Turbulence"), mmW0: L2("ruhig", "calm"), mmW1: L2("leicht", "light"), mmW2: L2("mäßig", "moderate"), mmW3: L2("stark", "severe"), mmBuild: L2("Karte wird gezeichnet …", "Drawing map …") });

/* Turbulenz (m/s) → Farbe mit Deckkraft */
const TF = [[0, 92, 190, 120, 60], [1, 120, 196, 96, 90], [2, 242, 207, 82, 130], [3.6, 238, 140, 60, 160], [5.5, 214, 58, 52, 185], [9, 160, 30, 80, 200]];
function turbFarbe(v) { let i = 0; while (i < TF.length - 2 && TF[i + 1][0] < v) i++; const a = TF[i], b = TF[i + 1], u = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3, 4].map((k) => Math.round(a[k] + (b[k] - a[k]) * u)); }
const IMG = 512, CW = 340, CH = 300;
export class Minimap {
  constructor(fl) {
    this.fl = fl; this.world = fl.world; this.auf = false; this.follow = true; this.track = []; this.trT = 0; this.cx = 0; this.cz = 0; this.mpp = 40; this.row = 0; this.img = null;
    const r = fl.root;
    this.btn = document.createElement("button"); this.btn.className = "ef-gwbtn ef-mmbtn"; this.btn.innerHTML = t("mmBtn") + "<kbd>K</kbd>"; r.appendChild(this.btn);
    this.pan = document.createElement("div"); this.pan.className = "ef-mmpan"; this.pan.hidden = true;
    this.pan.innerHTML = "<h4>" + t("mmTitle") + '<button data-mm="w" title="' + t("mmWT") + '" aria-pressed="false">' + t("mmW") + '</button><button data-mm="c" title="' + t("mmCenter") + '">⌖</button></h4><canvas></canvas><p class="ef-dim">' + t("mmHint") + '</p><p class="ef-dim ef-mmf">' + t("mmFuss") + "</p>";
    r.appendChild(this.pan); verschiebbar(this.pan, "h4", "map", () => this.toggle(false));
    this.cv = this.pan.querySelector("canvas"); this.cx2 = this.cv.getContext("2d");
    this.btn.addEventListener("click", (e) => { e.stopPropagation(); this.toggle(); });
    this.pan.querySelector('[data-mm="c"]').addEventListener("click", (e) => { e.stopPropagation(); this.follow = true; });
    { const b = this.pan.querySelector('[data-mm="w"]'), S = fl.app.settings, zeig = () => { b.classList.toggle("ef-auf", this.wet); b.setAttribute("aria-pressed", String(this.wet)); }; this.wet = !!S.efMmW; zeig(); b.addEventListener("click", (e) => { e.stopPropagation(); b.blur(); this.wet = !this.wet; S.efMmW = this.wet; store.set(KEYS.settings, S); zeig(); }); }
    this.bounds();
    const cv = this.cv;
    cv.addEventListener("wheel", (e) => {
      e.preventDefault(); e.stopPropagation(); const b = cv.getBoundingClientRect(), mx = e.clientX - b.left - CW / 2, my = e.clientY - b.top - CH / 2;
      const wx = this.cx - mx * this.mpp, wz = this.cz - my * this.mpp, f = Math.exp(e.deltaY * 0.0015);
      this.mpp = clamp(this.mpp * f, 2, this.maxMpp); if (!this.follow) { this.cx = wx + mx * this.mpp; this.cz = wz + my * this.mpp; }
    }, { passive: false });
    cv.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); cv.setPointerCapture(e.pointerId); this.drag = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener("pointermove", (e) => { const d = this.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (this.follow && Math.hypot(dx, dy) < 3) return; this.follow = false; this.cx += dx * this.mpp; this.cz += dy * this.mpp; d.x = e.clientX; d.y = e.clientY; });
    cv.addEventListener("pointerup", () => { this.drag = null; });
    cv.addEventListener("dblclick", (e) => { e.stopPropagation(); this.follow = true; });
  }
  /* Ausdehnung der Karte (eine Fläche oder mehrere Welt-Kacheln) */
  bounds() {
    const T = this.world.terrain; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    if (T.tiles && T.tiles.size) T.tiles.forEach((k) => { x0 = Math.min(x0, k.ox - k.size / 2); x1 = Math.max(x1, k.ox + k.size / 2); z0 = Math.min(z0, k.oz - k.size / 2); z1 = Math.max(z1, k.oz + k.size / 2); });
    else { const ox = T.ox || 0, oz = T.oz || 0, h = (T.size || 24000) / 2; x0 = ox - h; x1 = ox + h; z0 = oz - h; z1 = oz + h; }
    const s = Math.max(x1 - x0, z1 - z0); this.B = { x0: (x0 + x1) / 2 - s / 2, z0: (z0 + z1) / 2 - s / 2, s: s }; this.maxMpp = s / Math.min(CW, CH) * 1.3; this.mpp = Math.min(this.maxMpp, Math.max(8, s / 12 / CW));
  }
  toggle(on) {
    this.auf = on != null ? on : !this.auf; this.pan.hidden = !this.auf; this.btn.classList.toggle("ef-auf", this.auf);
    if (this.auf) { platzieren(this.pan, "map"); if (!this.img) this.startBild(); }
  }
  /* Bild-Auftrag: Ausschnitt (x0, z0, Seite s) mit N × N Punkten, wird zeilenweise gerechnet */
  auftrag(x0, z0, sz, N) { const c = document.createElement("canvas"); c.width = N; c.height = N; const cx = c.getContext("2d"); return { x0: x0, z0: z0, s: sz, N: N, c: c, ctx: cx, data: cx.createImageData(N, N), hs: new Float32Array((N + 1) * (N + 1)), row: 0, fertig: false }; }
  startBild() { const B = this.B; this.basis = this.auftrag(B.x0, B.z0, B.s, IMG); this.img = this.basis.c; this.detail = null; this.dNeu = null; }
  /* einige Zeilen des Kartenbilds rechnen (Höhen mit einer Zeile Vorlauf für die Hang-Schattierung) */
  rechne(J, ms) {
    if (!J || J.fertig) return;
    const T = this.world.terrain, IMG = J.N, st = J.s / IMG, env = this.world.env || {}, wY = env.wOn ? +env.wY || 0 : -1e9, D = J.data.data, H = J.hs, n = IMG + 1, t0 = performance.now();
    const B = { x0: J.x0, z0: J.z0 }, wc = new THREE.Color(env.wCol || "#2E6F8E"), col = new THREE.Color();
    while (J.row < IMG && performance.now() - t0 < ms) {
      const j = J.row;
      if (j === 0) for (let i = 0; i < n; i++) H[i] = T.heightAt(B.x0 + i * st, B.z0);
      for (let i = 0; i < n; i++) H[(j + 1) * n + i] = T.heightAt(B.x0 + i * st, B.z0 + (j + 1) * st);
      for (let i = 0; i < IMG; i++) {
        const h = H[j * n + i], hx = H[j * n + i + 1] - h, hz = H[(j + 1) * n + i] - h, x = B.x0 + (i + 0.5) * st, z = B.z0 + (j + 0.5) * st, o = ((IMG - 1 - j) * IMG + (IMG - 1 - i)) * 4;   /* Norden (+Z) oben, +X links – wie man von oben auf die 3D-Welt schaut */
        if (h < wY) { col.copy(wc).multiplyScalar(0.85 + 0.15 * clamp(1 + (h - wY) / 60, 0, 1)); }
        else { const L = T.layerAt(x, z); col.copy(LAYER_COL[L] || LAYER_COL[0]); const shade = clamp(1 + (hx * 0.7 - hz * 0.7) / st * 0.9, 0.55, 1.35); col.multiplyScalar(shade); }
        D[o] = clamp(col.r, 0, 1) ** (1 / 2.2) * 255; D[o + 1] = clamp(col.g, 0, 1) ** (1 / 2.2) * 255; D[o + 2] = clamp(col.b, 0, 1) ** (1 / 2.2) * 255; D[o + 3] = 255;
      }
      J.row++;
    }
    J.ctx.putImageData(J.data, 0, 0); if (J.row >= IMG) J.fertig = true;
  }
  /* Basisbild zuerst; beim Hineinzoomen zusätzlich ein feines Bild nur für den sichtbaren Ausschnitt */
  bildSchritt() {
    const Bb = this.basis; if (!Bb) return; if (!Bb.fertig) { this.rechne(Bb, 6); return; }
    const basePx = this.B.s / IMG; if (this.mpp > basePx * 0.75) return;
    const want = Math.max(CW, CH) * this.mpp * 1.6, D = this.detail, N = this.dNeu;
    const passt = (J) => J && Math.abs(J.s - want) / want < 0.35 && Math.abs(J.x0 + J.s / 2 - this.cx) < J.s * 0.22 && Math.abs(J.z0 + J.s / 2 - this.cz) < J.s * 0.22;
    if (N) { if (!passt(N) && N.row < N.N * 0.5) this.dNeu = null; else { this.rechne(N, 5); if (N.fertig) { this.detail = N; this.dNeu = null; } return; } }
    if (!passt(D)) this.dNeu = this.auftrag(this.cx - want / 2, this.cz - want / 2, want, 320);
  }
  /* Welt → Bildschirm (Norden oben; +X nach links, damit Kurven wie im Bild aussehen) */
  sx(x) { return CW / 2 - (x - this.cx) / this.mpp; }
  sy(z) { return CH / 2 - (z - this.cz) / this.mpp; }
  update(dt) {
    const fl = this.fl, p = fl.p;
    /* Strecke: alle 1 s oder 120 m einen Punkt (höchstens 4000) */
    this.trT += dt; const L = this.track, last = L[L.length - 1];
    if (!fl.paused && (!last || (this.trT > 1 && Math.hypot(p.x - last[0], p.z - last[1]) > 25) || Math.hypot(p.x - last[0], p.z - last[1]) > 120)) { if (last && Math.hypot(p.x - last[0], p.z - last[1]) > 3000) L.length = 0; L.push([p.x, p.z]); this.trT = 0; if (L.length > 4000) L.splice(0, 1000); }
    if (!this.auf) return;
    this.bildSchritt();
    const Z = fl.fuss, m0 = Z && Z.an && Z.pl ? Z.pl.p : p; if (this.follow) { this.cx = m0.x; this.cz = m0.z; }   /* v0.56: zu Fuß folgt die Karte der Figur */
    const cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1); if (cv.width !== CW * dpr) { cv.width = CW * dpr; cv.height = CH * dpr; cv.style.width = CW + "px"; cv.style.height = CH + "px"; }
    const c = this.cx2; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = "#1B2B33"; c.fillRect(0, 0, CW, CH);
    const B = this.B;
    if (this.img) {   /* Bild: Pixel (0,0) = Nordost-Ecke (x1, z1) */
      [this.basis, this.detail].forEach((J) => { if (!J || (J !== this.basis && !J.fertig)) return; const s = J.s / this.mpp, X = this.sx(J.x0 + J.s), Y = this.sy(J.z0 + J.s); c.imageSmoothingEnabled = true; c.drawImage(J.c, X, Y, s, s); });
      if (!this.basis.fertig) { c.fillStyle = "rgba(15,21,30,.75)"; c.fillRect(0, CH - 22, CW, 22); c.fillStyle = "#C3CEDB"; c.font = "600 11px system-ui,sans-serif"; c.textAlign = "left"; c.fillText(t("mmBuild") + " " + Math.round(this.basis.row / IMG * 100) + " %", 8, CH - 7); }
    }
    if (this.wet) this.wetter(c);
    /* Flughäfen: Pisten als Linien, Name */
    c.lineCap = "round"; c.font = "600 11px system-ui,sans-serif"; c.textAlign = "center";
    (this.world.apInfo || []).forEach((f) => {
      f.rwys.forEach((rw) => { const a = rw.ends[0], b = rw.ends[1]; if (!a || !b) return; c.strokeStyle = "#E9E6DA"; c.lineWidth = Math.max(2, rw.w / this.mpp); c.beginPath(); c.moveTo(this.sx(a.T.x), this.sy(a.T.z)); c.lineTo(this.sx(b.T.x), this.sy(b.T.z)); c.stroke(); });
      const X = this.sx(f.cx), Y = this.sy(f.cz); if (X < -60 || X > CW + 60 || Y < -20 || Y > CH + 20) return;
      c.fillStyle = "#4FD8E8"; c.beginPath(); c.arc(X, Y, 4, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#fff"; c.strokeStyle = "rgba(0,0,0,.7)"; c.lineWidth = 3; c.strokeText(f.ap.name, X, Y - 9); c.fillText(f.ap.name, X, Y - 9);
    });
    /* v0.39.4: Anfluglinie der freigegebenen Piste: gestrichelt auf der verlängerten Mittellinie, Marken alle 2 km, Pfeile zur Schwelle, Piste und Name hervorgehoben */
    const ST = fl.atc && fl.atc.st; if (ST && ST.phase === "clear" && ST.e) {
      const e = ST.e, o = ST.rw.ends.find((q) => q !== e) || e, LEN = 10000, at = (d, q) => [this.sx(e.T.x - e.u.x * d - e.u.z * (q || 0) * this.mpp), this.sy(e.T.z - e.u.z * d + e.u.x * (q || 0) * this.mpp)], linie = (A, B) => { c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); };
      const R = [this.sx(o.T.x), this.sy(o.T.z)], S0 = at(0), S1 = at(LEN); c.lineCap = "butt";
      c.fillStyle = "rgba(255,228,92,.16)"; c.beginPath(); c.moveTo(S0[0], S0[1]); [at(LEN, 16), at(LEN, -16)].forEach((q) => c.lineTo(q[0], q[1])); c.closePath(); c.fill();
      c.strokeStyle = "rgba(0,0,0,.75)"; c.lineWidth = 5; linie(S0, S1); c.strokeStyle = "#FFE45C"; c.lineWidth = 2.5; c.setLineDash([9, 5]); linie(S0, S1); c.setLineDash([]);
      c.lineWidth = 2; for (let k = 2; k <= LEN / 1000; k += 2) linie(at(k * 1000, -5), at(k * 1000, 5));
      const pf = 1000 / this.mpp > 14 ? 2000 : 5000; c.lineJoin = "round"; for (let d = pf / 2; d < LEN; d += pf) { const a = at(d + 5 * this.mpp, 5), m = at(d - 3 * this.mpp), b = at(d + 5 * this.mpp, -5); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(m[0], m[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      c.strokeStyle = "#4FD8E8"; c.lineWidth = Math.max(4, ST.rw.w / this.mpp + 2); linie(S0, R);
      c.font = "700 13px system-ui,sans-serif"; c.textAlign = "center"; const n = at(-0, 0), v = at(500 + 22 * this.mpp, 18); void n; c.strokeStyle = "rgba(0,0,0,.8)"; c.lineWidth = 4; c.strokeText(e.name, v[0], v[1] + 4); c.fillStyle = "#FFE45C"; c.fillText(e.name, v[0], v[1] + 4); c.font = "600 11px system-ui,sans-serif"; c.lineCap = "round";
    }
    /* geflogene Strecke */
    if (L.length > 1) { c.strokeStyle = "rgba(237,106,94,.85)"; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); L.forEach((q, i) => { const X = this.sx(q[0]), Y = this.sy(q[1]); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.lineTo(this.sx(p.x), this.sy(p.z)); c.stroke(); c.setLineDash([]); }
    /* eigenes Flugzeug: roter Pfeil in Flugrichtung */
    if (!fl.leer) { const f = fl.fwdFlat || new THREE.Vector3(0, 0, 1), X = this.sx(p.x), Y = this.sy(p.z), ang = Math.atan2(-f.x, f.z);   /* Bildschirm: rechts = −X, oben = +Z; Pfeil zeigt bei Drehung 0 nach oben */
    c.save(); c.translate(clamp(X, 8, CW - 8), clamp(Y, 8, CH - 8)); c.rotate(ang); c.fillStyle = "#ED3B2E"; c.strokeStyle = "#fff"; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -11); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    if (m0 !== p) {   /* zu Fuß: roter Punkt mit Blickrichtung */
      const X = this.sx(m0.x), Y = this.sy(m0.z), a = Z.cam.yaw + Math.PI; c.save(); c.translate(clamp(X, 8, CW - 8), clamp(Y, 8, CH - 8)); c.rotate(Math.atan2(-Math.sin(a), Math.cos(a))); c.fillStyle = "rgba(237,59,46,.35)"; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 20, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); c.closePath(); c.fill(); c.fillStyle = "#ED3B2E"; c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fill(); c.stroke(); c.restore();
    }
    /* Mitspieler (v0.52): blauer Pfeil, zu Fuß ein Punkt */
    if (MP.an && fl.karriere) MP.leute.forEach((A) => { if (A.innen || (A.mitf && !A.pl)) return; const fl2 = A.P && A.typ, q = fl2 ? A.p : A.pl ? A.pl.p : null; if (!q || !A.buf.length) return; const x = clamp(this.sx(q.x), 8, CW - 8), y = clamp(this.sy(q.z), 8, CH - 8); c.save(); c.translate(x, y); c.fillStyle = "#4F9BE8"; c.strokeStyle = "#fff"; c.lineWidth = 1.5; c.beginPath(); if (fl2) { const g = new THREE.Vector3(0, 0, 1).applyQuaternion(A.q); c.rotate(Math.atan2(-g.x, g.z)); c.moveTo(0, -11); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath(); } else c.arc(0, 0, 5, 0, 7); c.fill(); c.stroke(); c.restore(); c.font = "700 12px system-ui,sans-serif"; c.textAlign = "center"; c.strokeStyle = "rgba(0,0,0,.75)"; c.lineWidth = 3; c.strokeText(A.name, x, y + 22); c.fillStyle = "#CFE4FA"; c.fillText(A.name, x, y + 22); });
    if (this.wet) this.legende(c);
    /* Maßstab und Nordpfeil */
    const nice = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000], m = nice.find((v) => v / this.mpp > 60) || 50000, w = m / this.mpp;
    c.fillStyle = "rgba(15,21,30,.75)"; c.fillRect(8, 8, w + 16, 22); c.strokeStyle = "#fff"; c.lineWidth = 2; c.beginPath(); c.moveTo(16, 22); c.lineTo(16 + w, 22); c.stroke(); c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(m >= 1000 ? m / 1000 + " km" : m + " m", 16 + w / 2, 18);
    c.fillText("N", CW - 16, 20); c.beginPath(); c.moveTo(CW - 16, 24); c.lineTo(CW - 20, 34); c.lineTo(CW - 12, 34); c.closePath(); c.fill();
  }
  /* Wetterfilter (v0.64): Farbe = Turbulenz (grün ruhig, gelb leicht, orange mäßig, rot stark), Pfeile = Wind, je länger und dicker desto stärker, mit km/h. Gilt für die Flughöhe, am Boden für 1000 m */
  wetter(c) {
    const W = this.fl.wind, NX = 44, NY = 39, agl = this.fl.air ? Math.max(150, this.fl.hoehe || 0) : 1000, o = this.wo || (this.wo = {}), jetzt = performance.now(), key = [this.cx, this.cz, this.mpp, Math.round(agl / 100)].join("|");
    if (key !== this.wKey || jetzt - this.wT > 2000) { this.wKey = key; this.wT = jetzt; const g = this.wc || (this.wc = Object.assign(document.createElement("canvas"), { width: NX, height: NY })), x = g.getContext("2d"), D = this.wd || (this.wd = x.createImageData(NX, NY)); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { W.karte(this.cx - ((i + 0.5) / NX - 0.5) * CW * this.mpp, this.cz - ((j + 0.5) / NY - 0.5) * CH * this.mpp, agl, o); const f = turbFarbe(o.t), k = (j * NX + i) * 4; D.data[k] = f[0]; D.data[k + 1] = f[1]; D.data[k + 2] = f[2]; D.data[k + 3] = f[3]; } x.putImageData(D, 0, 0); }
    c.save(); c.imageSmoothingEnabled = true; c.drawImage(this.wc, 0, 0, CW, CH); const st = 62; c.lineCap = "round"; c.lineJoin = "round"; c.font = "700 10px system-ui,sans-serif"; c.textAlign = "center";
    for (let y = st * 0.55; y < CH; y += st) for (let x = st * 0.55; x < CW; x += st) { W.karte(this.cx - (x - CW / 2) * this.mpp, this.cz - (y - CH / 2) * this.mpp, agl, o); if (o.v < 1) continue; const a = (o.d + 180) * Math.PI / 180, l = clamp(7 + o.v * 0.16, 8, 22), dx = Math.sin(a), dy = -Math.cos(a); const pf = (w, f) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(x - dx * l, y - dy * l); c.lineTo(x + dx * l, y + dy * l); c.moveTo(x + dx * l - dx * 6 - dy * 5, y + dy * l - dy * 6 + dx * 5); c.lineTo(x + dx * l, y + dy * l); c.lineTo(x + dx * l - dx * 6 + dy * 5, y + dy * l - dy * 6 - dx * 5); c.stroke(); }, b = o.v > 60 ? 3 : o.v > 30 ? 2.4 : 1.8; pf(b + 2.4, "rgba(8,14,22,.7)"); pf(b, "#fff"); const s = Math.round(o.v), ty = y + (Math.abs(dy) > 0.8 ? 4 : 16), tx = x + (Math.abs(dy) > 0.8 ? 14 : 0); c.strokeStyle = "rgba(8,14,22,.8)"; c.lineWidth = 3; c.strokeText(s, tx, ty); c.fillStyle = "#fff"; c.fillText(s, tx, ty); }
    { const we = this.fl.wetter.W, k = this.fl.wetter.reg ? staerke(we.menge) : 0; const st3 = this.fl.eng.style, nass = st3 && st3.volumen && st3.wkP.rStark > 0 ? st3.wkP.rAb / 100 + 0.08 : 0, mix = (d) => 0.5 + 0.55 * d / 100; if (we.an) { c.font = "20px system-ui,sans-serif"; for (let y = st; y < CH - 24; y += st * 1.5) for (let x = st; x < CW; x += st * 1.5) { const m = k ? menge(we.menge / 100, feld(this.cx - (x - CW / 2) * this.mpp, this.cz - (y - CH / 2) * this.mpp), k) : we.menge / 100; c.fillText(nass && m * 0.9 * mix(we.dicke) > nass ? "🌧️" : m > 0.72 ? "☁️" : m > 0.4 ? "⛅" : m > 0.15 ? "🌤️" : "☀️", x, y); } } }   /* v0.67: Bewölkung je Gebiet */
    c.restore(); this.wLeg = true;
  }
  /* Legende unten, nach allem anderen */
  legende(c) { const T = [["mmW0", 0.5], ["mmW1", 1.7], ["mmW2", 3.2], ["mmW3", 5.5]]; c.fillStyle = "rgba(15,21,30,.82)"; c.fillRect(0, CH - 21, CW, 21); c.font = "600 11px system-ui,sans-serif"; c.textAlign = "left"; c.fillStyle = "#C3CEDB"; c.fillText(t("mmWL"), 8, CH - 7); let x = 78; T.forEach((q) => { const f = turbFarbe(q[1]); c.fillStyle = "rgb(" + f[0] + "," + f[1] + "," + f[2] + ")"; c.fillRect(x, CH - 15, 10, 10); c.fillStyle = "#fff"; c.fillText(t(q[0]), x + 14, CH - 7); x += 24 + c.measureText(t(q[0])).width; }); c.textAlign = "right"; c.fillStyle = "#C3CEDB"; c.fillText("km/h →", CW - 8, CH - 7); }
  dispose() { this.btn.remove(); this.pan.remove(); }
}
