// ===== maus.js · Maussteuerung im Flug (seit v0.61.1) =====
// Knopf unten links neben dem Autopiloten. Die Maus gibt vor, wohin das Flugzeug fliegt: Mitte = Flügel waagerecht und Höhe halten, links/rechts = Kurve (bis 45° Schräglage), oben/unten = steigen/sinken.
// Am Boden lenkt links/rechts das Bugrad, oben zieht die Nase zum Abheben hoch. Tasten gehen vor, solange man sie drückt. Über Knöpfen und Fenstern gilt die Mitte, beim Umschauen (rechte Maus) der letzte Wert.
import { t, addTexts, L2, clamp, el, store, KEYS, DEG } from "ef/core.js";
addTexts({
  msBtn: L2("🖱 Maus", "🖱 Mouse"), msT: L2("Maussteuerung: Das Flugzeug fliegt dorthin, wohin du zeigst. In der Mitte fliegt es geradeaus.", "Mouse control: the aircraft flies where you point. In the middle it flies straight and level."),
  msAn: L2("Maussteuerung AN. Mitte = geradeaus", "Mouse control ON. Middle = straight and level"), msAus: L2("Maussteuerung AUS", "Mouse control OFF")
});
const M = { bank: 45, hoch: 18, runter: 12, tot: 0.07, weg: 0.4 };   /* Grad bei vollem Ausschlag; tot = ruhige Mitte, weg = Ausschlag als Anteil der kürzeren Bildschirmseite */
export class MausSteuer {
  constructor(fl) {
    this.fl = fl; this.an = !!fl.app.settings.efMaus; this.x = this.y = this.zx = this.zy = 0; const r = fl.root;
    this.btn = el("button", "ef-gwbtn ef-msbtn", t("msBtn")); this.btn.title = t("msT"); r.appendChild(this.btn); this.btn.addEventListener("click", () => { this.btn.blur(); this.schalten(!this.an); });
    this.ui = el("div", "ef-mausz", '<svg viewBox="-100 -100 200 200" aria-hidden="true"><circle r="7"/><path d="M-20 0h10M10 0h10M0 -20v10M0 10v10"/><line x1="0" y1="0" x2="0" y2="0"/><circle class="p" r="4"/></svg>'); r.appendChild(this.ui); this.li = this.ui.querySelector("line"); this.pk = this.ui.querySelector(".p");
    this.onMove = (e) => {
      if (!this.an || fl.look.drag || e.pointerType === "touch") return; const c = fl.eng.renderer.domElement, frei = e.target === c || (e.target.closest && !!e.target.closest(".ef-pfd,.ef-mausz")) || e.target === fl.root; if (!frei) { this.zx = this.zy = 0; return; }
      const b = c.getBoundingClientRect(), R = Math.min(b.width, b.height) * M.weg; let x = (e.clientX - b.left - b.width / 2) / R, y = -(e.clientY - b.top - b.height / 2) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.zx = x; this.zy = y;
    };
    this.onWeg = () => { this.zx = this.zy = 0; }; window.addEventListener("pointermove", this.onMove); document.documentElement.addEventListener("pointerleave", this.onWeg); window.addEventListener("blur", this.onWeg); this.zeig();
  }
  schalten(an) { const fl = this.fl, S = fl.app.settings; this.an = an; this.x = this.y = this.zx = this.zy = 0; S.efMaus = an; store.set(KEYS.settings, S); if (an) fl.apAus(6, true); fl.toast(t(an ? "msAn" : "msAus")); this.zeig(); }
  zeig() { this.btn.classList.toggle("ef-auf", this.an); this.btn.setAttribute("aria-pressed", String(this.an)); }
  /* Eingaben setzen: frei = { n: Nicken, r: Rollen, y: Pedale }, true = diese Achse gehört der Maus */
  steuern(dt, ctl, frei) {
    const fl = this.fl, zu = !this.an || fl.menuAuf || fl.crashed; if (this.ui.hidden !== zu) this.ui.hidden = zu; if (zu) return;
    const k = Math.min(1, dt / 0.12); this.x += (this.zx - this.x) * k; this.y += (this.zy - this.y) * k; const f = (v) => { const a = Math.max(0, Math.abs(v) - M.tot) / (1 - M.tot); return Math.sign(v) * a * (0.45 + 0.55 * a); }, x = f(this.x), y = f(this.y);
    if (fl.air && fl.airT > 0.4) { if (frei.r) ctl.roll = clamp((x * M.bank * DEG - fl.bank) * 3, -1, 1); if (frei.n) { const V = Math.max(40, fl.v.length()); ctl.pitch = fl.alphaGrenze(clamp(((fl.hoehe < 40 ? (g) => g : (g) => fl.fahrtGrenze(g))(y * (y > 0 ? M.hoch : M.runter) * DEG) - fl.gamma) * 7 + 9.81 / V * (1 / Math.max(0.5, Math.cos(fl.bank)) - 1) / Math.max(0.01, fl.d.pitch * DEG), -1, 1)); } }   /* zweiter Teil: in der Kurve etwas ziehen, damit die Höhe bleibt */
    else { if (frei.y) ctl.yaw = x; if (frei.n) ctl.pitch = Math.max(0, y); }
    const X = (this.x * 90).toFixed(1), Y = (-this.y * 90).toFixed(1); this.li.setAttribute("x2", X); this.li.setAttribute("y2", Y); this.pk.setAttribute("cx", X); this.pk.setAttribute("cy", Y);
  }
  dispose() { window.removeEventListener("pointermove", this.onMove); document.documentElement.removeEventListener("pointerleave", this.onWeg); window.removeEventListener("blur", this.onWeg); this.btn.remove(); this.ui.remove(); }
}
export const MAUS_CSS = `
.ef-root .ef-msbtn{left:140px;bottom:102px;min-width:0}.ef-mausz{position:absolute;left:50%;top:50%;width:80vmin;height:80vmin;transform:translate(-50%,-50%);pointer-events:none;z-index:1}.ef-mausz[hidden],.ef-fuss>.ef-mausz,.ef-absturz>.ef-mausz,.ef-rpmode .ef-mausz{display:none!important}
.ef-mausz svg{width:100%;height:100%;overflow:visible;fill:none;stroke:#fff;stroke-width:.45;opacity:.75;filter:drop-shadow(0 0 1px rgba(8,12,20,.9))}.ef-mausz line{stroke-width:.3;stroke-dasharray:1.5 1.5;opacity:.6}.ef-mausz .p{r:1.6px;fill:#F2B391;stroke:none}.ef-mausz circle:not(.p){r:3px}.ef-mausz path{stroke-width:.4;d:path("M-7 0h3M4 0h3M0 -7v3M0 4v3")}
`;
