// ===== pistenlinie.js · Landebahn durch die Armaturen sehen (seit Euro Flight Simulator v0.65) =====
// Nur im Cockpit (Kamera 1, auf dem Pilotensitz) und nur, wenn eingeschaltet: Taste 1 oder der Knopf unten rechts (Einstellung efPLin).
// Zeichnet als SVG über dem Bild den Umriss der Piste und ihre verlängerte Mittellinie in Anflugrichtung. Liegt über allem, scheint also durch Armaturen, Rumpf und Berge.
// Welche Piste: die freigegebene (atc.js) → sonst die am Zielflughafen des Auftrags → sonst die am nächsten Flughafen. Richtung wie bei der Landeerlaubnis: die Seite, auf der man ankommt.
import * as THREE from "three";
import { t, addTexts, L2, fmt, clamp, el, store, KEYS, PR } from "ef/core.js";
import { info as apInfo } from "ef/karriere.js";

addTexts({ plKn: L2("Landebahn-Linie", "Runway line"), plA: L2("Landebahn-Linie AN", "Runway line ON"), plZ: L2("Landebahn-Linie AUS", "Runway line OFF"), plNix: L2("Hier gibt es keine Landebahn in der Nähe.", "There is no runway near here."), plL: L2("Piste {r} · {d} km", "Runway {r} · {d} km") });
const NAH = 0.6, WEIT = 16000, V = () => new THREE.Vector3(), SVG = "http://www.w3.org/2000/svg";

export class PistenLinie {
  constructor(F) {
    this.F = F; this.an = !!F.app.settings.efPLin; this.zT = 0; this.Z = null; this.P = Array.from({ length: 10 }, V); this.a = V(); this.b = V(); const r = F.root, s = this.svg = document.createElementNS(SVG, "svg"); s.setAttribute("class", "ef-plin"); s.setAttribute("aria-hidden", "true");
    const pf = (k) => { const p = document.createElementNS(SVG, "path"); p.setAttribute("class", k); s.appendChild(p); return p; }; this.h = pf("ef-plh"); this.m = pf("ef-plm"); this.k = pf("ef-plk"); this.t = pf("ef-plt"); s.style.display = "none"; r.insertBefore(s, r.firstChild); this.lab = el("div", "ef-pllab", "<i></i><span></span>"); this.lab.hidden = true; r.insertBefore(this.lab, s.nextSibling); this.sicht = false;
    this.kn = el("button", "ef-gwbtn ef-plkn", t("plKn") + " <kbd class=\"ef-kz\">1</kbd>"); this.kn.hidden = true; this.kn.addEventListener("click", () => { this.kn.blur(); this.schalten(); }); this.knopf();
  }
  schalten() { const S = this.F.app.settings; this.an = !this.an; S.efPLin = this.an; store.set(KEYS.settings, S); this.zT = 0; this.knopf(); this.F.toast(t(!this.an ? "plZ" : this.waehle() ? "plA" : "plNix")); }
  knopf() { this.kn.setAttribute("aria-pressed", this.an); }
  /* Piste und Anflugrichtung bestimmen; bei der einmal gewählten bleiben, solange nichts deutlich besser passt */
  waehle() {
    const F = this.F, W = F.world, L = (W.apInfo || []).filter((f) => f.rwys.length), st = F.atc && F.atc.st, p = F.p; if (st && st.phase === "clear" && st.e) { this.Z = { f: st.f, rw: st.rw, e: st.e }; return this.Z; } if (!L.length) { this.Z = null; return null; }
    const K = F.karriere, m = K && K.auftrag, zi = m && F.air ? apInfo(W, m.st < 2 ? m.a : m.b) : null, d = (f) => Math.hypot(f.cx - p.x, f.cz - p.z); const f = zi && zi.rwys && zi.rwys.length ? zi : L.reduce((a, q) => (d(q) < d(a) ? q : a)); const wert = (rw, e) => { const x = p.x - e.T.x, z = p.z - e.T.z, l = x * e.u.x + z * e.u.z, q = Math.abs(x * -e.u.z + z * e.u.x); if (l > -50 && l < rw.len + 400 && q < 220) return F.v.x * e.u.x + F.v.z * e.u.z > 0 || F.v.lengthSq() < 9 ? 0 : 9000; return Math.hypot(x, z) + q * 0.5 + (l > 0 ? 6000 : 0); };
    let b = null; f.rwys.forEach((rw) => rw.ends.forEach((e) => { const w = wert(rw, e) * (this.Z && this.Z.e === e ? 0.8 : 1); if (!b || w < b.w) b = { w: w, f: f, rw: rw, e: e }; })); this.Z = b; return b;
  }
  /* Strecke im Raum → Stück im Bild (vor der Kamera abgeschnitten) */
  strich(A, B, cam, w, h) { const a = this.a.copy(A).applyMatrix4(cam.matrixWorldInverse), b = this.b.copy(B).applyMatrix4(cam.matrixWorldInverse), n = -NAH; if (a.z > n && b.z > n) return ""; if (a.z > n) a.lerp(b, (a.z - n) / (a.z - b.z)); else if (b.z > n) b.lerp(a, (b.z - n) / (b.z - a.z)); a.applyMatrix4(cam.projectionMatrix); b.applyMatrix4(cam.projectionMatrix); const X = (v) => clamp((v.x * 0.5 + 0.5) * w, -2e4, 2e4).toFixed(1) + " " + clamp((0.5 - v.y * 0.5) * h, -2e4, 2e4).toFixed(1); return "M" + X(a) + "L" + X(b); }
  zeigen(an) { if (an === this.sicht) return; this.sicht = an; this.svg.style.display = an ? "" : "none"; if (!an) this.lab.hidden = true; }
  /* aus innenraum.js bei jedem Bild, mit der fertigen Kamera der Welt */
  zeichnen(cam, dt, cockpit) {
    const F = this.F; if (!this.an || !cockpit) { this.zeigen(false); return; } if ((this.zT -= dt) <= 0) { this.zT = 0.4; this.waehle(); } const Z = this.Z; if (!Z) { this.zeigen(false); return; } this.zeigen(true);
    const e = Z.e, o = Z.rw.ends.find((q) => q !== e) || e, P = this.P, hw = Z.rw.w / 2, ry = 0.6, w = F.eng.vw || innerWidth, h = F.eng.vh || innerHeight; cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); const ecke = (i, T, s) => P[i].set(T.x - e.u.z * hw * s, T.y + ry, T.z + e.u.x * hw * s);
    ecke(0, e.T, -1); ecke(1, e.T, 1); ecke(2, o.T, 1); ecke(3, o.T, -1); P[4].set(e.T.x, e.T.y + ry, e.T.z); P[5].set(e.T.x - e.u.x * WEIT, e.T.y + ry, e.T.z - e.u.z * WEIT); P[6].set(o.T.x, o.T.y + ry, o.T.z); const S = (i, j) => this.strich(P[i], P[j], cam, w, h);
    const kante = S(1, 2) + S(2, 3) + S(3, 0), schw = S(0, 1), mitte = S(4, 5), innen = S(4, 6); this.h.setAttribute("d", kante + schw + mitte); this.m.setAttribute("d", mitte); this.k.setAttribute("d", kante + innen); this.t.setAttribute("d", schw);
    /* Schild an der Schwelle; ist sie nicht im Bild, zeigt ein Pfeil am Rand dorthin */
    const v = this.a.copy(P[4]).applyMatrix4(cam.matrixWorldInverse), hin = v.z > -NAH; let x, y, da = false; if (!hin) { const q = this.b.copy(v).applyMatrix4(cam.projectionMatrix); x = (q.x * 0.5 + 0.5) * w; y = (0.5 - q.y * 0.5) * h; da = x > 70 && x < w - 70 && y > 60 && y < h - 60; } const L = this.lab, d = Math.hypot(e.T.x - F.p.x, e.T.z - F.p.z) / 1000, tx = fmt(t("plL"), { r: e.name, d: (d < 10 ? d.toFixed(1) : String(Math.round(d))).replace(".", PR.lang === "en" ? "." : ",") }); if (tx !== this.lt) { this.lt = tx; L.querySelector("span").textContent = tx; }
    const l = (F.p.x - e.T.x) * e.u.x + (F.p.z - e.T.z) * e.u.z, q = Math.abs((F.p.x - e.T.x) * -e.u.z + (F.p.z - e.T.z) * e.u.x); L.hidden = (da && d < 1.2) || (l > -200 && l < Z.rw.len && q < 200); if (L.hidden) return;   /* kurz vor und über der Piste stört das Schild nur */
    L.classList.toggle("ef-plweg", !da); if (!da) { let dx = hin ? v.x : x - w / 2, dy = hin ? -v.y : y - h / 2; if (hin && Math.abs(dx) < 1e-3) dx = 1; if (hin) dy = Math.max(dy, Math.abs(dx) * 0.05); const k = Math.min((w / 2 - 90) / Math.max(1e-6, Math.abs(dx)), (h / 2 - 100) / Math.max(1e-6, Math.abs(dy))); x = w / 2 + dx * k; y = h / 2 + dy * k; L.querySelector("i").style.transform = "rotate(" + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(0) + "deg)"; } L.style.left = Math.round(x) + "px"; L.style.top = Math.round(da ? y - 14 : y) + "px";
  }
  dispose() { this.svg.remove(); this.lab.remove(); this.kn.remove(); }
}
export const PL_CSS = `
.ef-plin{position:absolute;inset:0;width:100%;height:100%;pointer-events:none!important;z-index:0;overflow:hidden}.ef-plin path{fill:none;stroke-linecap:round}.ef-plh{stroke:rgba(4,20,28,.42);stroke-width:6}.ef-plm{stroke:#5BF0FF;stroke-width:2.4;stroke-dasharray:16 11;opacity:.9}.ef-plk{stroke:#5BF0FF;stroke-width:2.4;opacity:.95}.ef-plt{stroke:#FFE45C;stroke-width:4}
.ef-pllab{position:absolute;transform:translate(-50%,-100%);display:flex;align-items:center;gap:8px;padding:3px 9px;border-radius:7px;background:rgba(6,26,34,.78);color:#BDF7FF;font-size:12.5px;font-weight:700;white-space:nowrap;pointer-events:none!important;z-index:1;font-variant-numeric:tabular-nums}.ef-pllab[hidden]{display:none!important}.ef-pllab i{display:none}.ef-pllab.ef-plweg{transform:translate(-50%,-50%)}.ef-pllab.ef-plweg i{display:block;width:16px;height:12px;background:#5BF0FF;clip-path:polygon(0 28%,55% 28%,55% 0,100% 50%,55% 100%,55% 72%,0 72%)}
.ef-root .ef-reihe .ef-kz{display:inline-block;margin-left:4px}.ef-root .ef-plkn[aria-pressed=true]{background:#17606E!important;border-color:#5BF0FF!important;color:#fff!important}
`;
