// ===== popup.js · Pop-up-Fenster frei verschiebbar machen (seit v0.18) =====
// verschiebbar(panel, "h4", "gw"): Ziehen an der Kopfzeile (Selektor), die Position bleibt bis zum Neuladen der Seite erhalten.
// Das Fenster behält seine CSS-Lage, bis es zum ersten Mal gezogen wird; danach gilt left/top in Pixeln (right/bottom werden gelöscht).
import { PR } from "ef/core.js";
const POS = {};   /* key → { l, t } relativ zum Elternelement */
const rahmen = (P) => { const o = P.offsetParent || P.parentElement; return o ? o.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }; };
export function platzieren(P, key) {   /* gemerkte Position anwenden und im Bild halten (z. B. nach Fenstergrößen-Änderung) */
  const s = POS[key]; if (!s) return;
  const R = rahmen(P), w = P.offsetWidth || 300, h = P.offsetHeight || 100;
  const l = Math.max(0, Math.min(R.width - Math.min(w, R.width), s.l)), t = Math.max(0, Math.min(R.height - 30, s.t));
  P.style.left = l + "px"; P.style.top = t + "px"; P.style.right = "auto"; P.style.bottom = "auto";
}
/* zu (v0.56): Funktion zum Schließen → kleines × rechts in der Kopfzeile. Fenster, die ihren Inhalt neu schreiben, bekommen es wieder */
export function verschiebbar(P, kopf, key, zu) {
  P.classList.add("ef-drag");
  if (zu) {
    const x = document.createElement("button"); x.type = "button"; x.className = "ef-xzu"; x.textContent = "×"; x.title = PR.lang === "en" ? "Close" : "Schließen"; x.setAttribute("aria-label", x.title); x.addEventListener("click", (e) => { e.stopPropagation(); zu(); });
    const an = () => { const k = P.querySelector(kopf); if (k && x.parentNode !== k) k.appendChild(x); }; an(); new MutationObserver(an).observe(P, { childList: true });
  }
  P.addEventListener("pointerdown", (e) => {
    const k = e.target.closest(kopf); if (!k || !P.contains(k) || e.button !== 0) return;
    if (e.target.closest("button,input,select,textarea,a")) return;   /* Knöpfe in der Kopfzeile bleiben bedienbar */
    e.preventDefault(); e.stopPropagation();
    const R = rahmen(P), b = P.getBoundingClientRect(), dx = e.clientX - b.left, dy = e.clientY - b.top;
    P.style.left = (b.left - R.left) + "px"; P.style.top = (b.top - R.top) + "px"; P.style.right = "auto"; P.style.bottom = "auto";
    try { k.setPointerCapture(e.pointerId); } catch (er) {}
    P.classList.add("ef-dragging");
    const mv = (ev) => {
      const w = P.offsetWidth, h = P.offsetHeight;
      const l = Math.max(0, Math.min(R.width - w, ev.clientX - dx - R.left)), t = Math.max(0, Math.min(R.height - Math.min(h, R.height), ev.clientY - dy - R.top));
      P.style.left = l + "px"; P.style.top = t + "px"; POS[key] = { l: l, t: t };
    };
    const up = () => { P.classList.remove("ef-dragging"); k.removeEventListener("pointermove", mv); k.removeEventListener("pointerup", up); k.removeEventListener("pointercancel", up); };
    k.addEventListener("pointermove", mv); k.addEventListener("pointerup", up); k.addEventListener("pointercancel", up);
  });
  return P;
}
