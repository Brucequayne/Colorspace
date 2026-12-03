// ===== laptop.js · Laptop am Schreibtisch (Raycrr v0.1): Finanzen und Wohnung einrichten =====
// Ersetzt Leaarns learn.js (Lernmodus, Fächer, Zwischenkonto, Fokus sind in Raycrr entfernt).
// Schnittstelle wie vorher (play.js): new Laptop(app, onClose, onCollect, onWohnung), root, view, key(e), dispose().
import { t, addTexts, L2, el, store, KEYS } from "rc/core.js";
import { Stats } from "rc/stats.js";

addTexts({
  nStats: L2("Finanzen", "Finances"), nHome: L2("Wohnung einrichten", "Furnish home"), nClose: L2("Schließen", "Close"),
  lFull: L2("Vollbild", "Fullscreen"), lWin: L2("Fenster", "Window"), lEsc: L2("Esc schließt den Laptop", "Esc closes the laptop")
});

export class Laptop {
  constructor(app, onClose, onCollect, onWohnung) {
    this.app = app; this.onClose = onClose; this.onWohnung = onWohnung; this.view = "stats";
    this.root = el("div", "rc-lap", '<div class="rc-lapf"><div class="rc-scr"><div class="rc-bar"><b>RAYCRR</b><span class="rc-sp"></span><button class="rc-fullb" data-l="full" id="rc-lfull"></button><button data-l="close" title="Esc">×</button></div>' +
      '<div class="rc-lmain"><nav class="rc-nav"><button data-nav="stats">' + t("nStats") + "</button>" + (onWohnung ? '<button data-nav="wohnung" class="rc-navwo">' + t("nHome") + "</button>" : "") + '<span class="rc-sp"></span><button data-nav="close">' + t("nClose") + '</button></nav><div class="rc-lbody" id="rc-lbody"></div></div></div><div class="rc-lbase"></div><div class="rc-lhint">' + t("lEsc") + "</div></div>");
    app.ui.appendChild(this.root); this.stats = new Stats();
    this.full(!!(store.get(KEYS.ui, {}).lapFull));
    this.root.addEventListener("click", (e) => this.click(e));
    this.render();
  }
  dispose() { this.root.remove(); }
  full(on) {
    this.isFull = on; this.root.classList.toggle("rc-full", on);
    const b = this.root.querySelector("#rc-lfull"); if (b) { b.textContent = on ? "⤡ " + t("lWin") : "⤢ " + t("lFull"); b.setAttribute("aria-pressed", String(on)); }
    const u = store.get(KEYS.ui, {}); u.lapFull = on; store.set(KEYS.ui, u);
  }
  nav(to) {
    if (to === "close") { this.close(); return; }
    if (to === "wohnung") { if (this.onWohnung) this.onWohnung(); return; }
    this.view = to; this.render();
  }
  render() {
    this.root.querySelectorAll("[data-nav]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-nav") === this.view)));
    this.root.querySelector("#rc-lbody").innerHTML = this.stats.html(); this.stats.bind(this.root);
  }
  click(e) {
    const nv = e.target.closest("[data-nav]"); if (nv) { this.nav(nv.getAttribute("data-nav")); return; }
    const st = e.target.closest("[data-st]"); if (st) { if (this.stats.click(st)) this.render(); return; }
    const b = e.target.closest("[data-l]"); if (!b) return;
    const a = b.getAttribute("data-l");
    if (a === "close") this.close(); else if (a === "full") this.full(!this.isFull);
  }
  close() { if (this.onClose) this.onClose(); }
  // Tasten aus dem Spiel. true = verbraucht
  key(e) { if (e.code === "Escape") { this.close(); return true; } return false; }
}
