// ===== tagesziele.js · Tagesziele der Karriere (seit Euro Flight Simulator v0.77) =====
// Jeden Kalendertag drei zufällige Ziele aus ZIELE, je 250.000 € beim Erreichen. Gezählt wird in karriereflug.js (Strecke, Landungen, Ablieferungen).
// Spielstand: S.tag = { d: "2027-01-02", z: [{ k, v (Stand), f (fertig) }] }. Der Zähler läuft nur vorwärts, das Geld kommt genau einmal.
import { t, addTexts, L2, fmt, el, clamp, PR } from "ef/core.js";
import * as K from "ef/karriere.js";

addTexts({
  tzT: L2("Tagesziele", "Daily goals"), tzH: L2("Drei Ziele, jeden Tag neu. Für jedes geschaffte Ziel gibt es {e}.", "Three goals, new every day. Each completed goal pays {e}."), tzNeu: L2("Neue Ziele in {h}", "New goals in {h}"), tzFertig: L2("Geschafft · {e} erhalten", "Done · {e} received"), tzOk: L2("Tagesziel geschafft!", "Daily goal completed!"), tzAlle: L2("Alle drei Ziele geschafft. Morgen gibt es neue.", "All three goals done. New ones tomorrow."),
  tz_km: L2("Lege {n} km zurück", "Fly {n} km"), tz_land: L2("{n} Starts und Landungen", "{n} take-offs and landings"), tz_pax: L2("Befördere {n} Passagiere", "Carry {n} passengers"), tz_t: L2("Liefere {n} t Güter ab", "Deliver {n} t of cargo"), tz_perf: L2("Schließe einen Auftrag mit 100 % ab", "Finish a contract with 100 %"),
  tzx_km: L2("Gezählt wird jeder Kilometer in der Luft, auch ohne Auftrag.", "Every kilometre in the air counts, even without a contract."), tzx_land: L2("Ein Flug zählt ab einer Minute in der Luft.", "A flight counts from one minute in the air."), tzx_pax: L2("Zählt, sobald sie am Ziel ausgestiegen sind.", "Counts once they have disembarked at the destination."), tzx_t: L2("Zählt beim Entladen am Ziel, auch Beiladung.", "Counts when unloaded at the destination, belly cargo included."), tzx_perf: L2("Passagiere zu 100 % zufrieden oder Fracht ohne Verlust.", "Passengers 100 % satisfied or cargo without any loss.")
});
export const ZIELE = { km: 500, land: 5, pax: 500, t: 50, perf: 1 }, TZ_GELD = 250000;
const heute = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
/* Ziele von heute, bei einem neuen Tag neu gewürfelt */
export function ziele() {
  const S = K.karriere(); if (!S) return []; const d = heute(); if (!S.tag || S.tag.d !== d || !Array.isArray(S.tag.z)) { const L = Object.keys(ZIELE); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), x = L[i]; L[i] = L[j]; L[j] = x; } S.tag = { d: d, z: L.slice(0, 3).map((k) => ({ k: k, v: 0 })) }; K.sichern(); }
  return S.tag.z;
}
export const titel = (q) => fmt(t("tz_" + q.k), { n: K.zahl(ZIELE[q.k]) });
/* n dazu. fl = laufender Flug (für die Meldung) */
export function zaehlen(k, n, kf) { const q = ziele().find((z) => z.k === k); if (!q || q.f || !(n > 0)) return; q.v = Math.min(ZIELE[k], q.v + n); if (q.v < ZIELE[k] - 1e-6) return; q.v = ZIELE[k]; q.f = 1; K.buchen("tagesziel", TZ_GELD, titel(q)); melden(q, kf); }
/* Meldung oben in der Mitte, danach fliegt der Betrag aufs Konto oben rechts. Mehrere kommen nacheinander */
let frei = 0;
function melden(q, kf) {
  const R = kf && kf.fl && kf.fl.root; if (!R) return; const jetzt = performance.now(), warte = Math.max(0, frei - jetzt); frei = jetzt + warte + 4300; kf.tzW = (kf.tzW || 0) + TZ_GELD;   /* tzW = unterwegs: das Konto oben rechts zeigt den Betrag erst, wenn er dort ankommt */
  const da = () => { kf.tzW -= TZ_GELD; kf.pop(TZ_GELD); };
  setTimeout(() => {
    if (!R.isConnected) { kf.tzW -= TZ_GELD; return; } const c = el("div", "ef-tzm", '<i>★</i><div><small>' + t("tzOk") + "</small><b>" + titel(q) + "</b></div><em>+" + K.euro(TZ_GELD) + "</em>"); R.appendChild(c); requestAnimationFrame(() => c.classList.add("ef-da"));
    setTimeout(() => {
      const e = c.querySelector("em"), Z = R.querySelector(".ef-geld"), a = e.getBoundingClientRect(), b = Z && Z.getBoundingClientRect(); if (b && b.width && a.width && e.animate) {
        const f = el("div", "ef-tzf", e.textContent); R.appendChild(f); const r = R.getBoundingClientRect(); f.style.left = a.left - r.left + "px"; f.style.top = a.top - r.top + "px"; e.style.visibility = "hidden"; const dx = b.left + b.width * 0.45 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
        f.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + dx * 0.5 + "px," + (dy * 0.5 - 26) + "px) scale(1.15)", opacity: 1, offset: 0.55 }, { transform: "translate(" + dx + "px," + dy + "px) scale(.55)", opacity: 0.25 }], { duration: 950, easing: "cubic-bezier(.45,.05,.3,1)" }).onfinish = () => { f.remove(); Z.classList.add("ef-tzp"); setTimeout(() => Z.classList.remove("ef-tzp"), 700); da(); };
      } else da();
      c.classList.remove("ef-da"); setTimeout(() => c.remove(), 600);
    }, 2600);
  }, warte);
}
/* Reiter im Laptop */
export function html() {
  const L = ziele(), n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n, h = Math.floor(m / 36e5), mi = Math.floor(m % 36e5 / 6e4);
  return '<section class="ef-lkarte"><h3>' + t("tzT") + " <small>" + fmt(t("tzNeu"), { h: h + " h " + mi + " min" }) + "</small></h3><p>" + fmt(t("tzH"), { e: K.euro(TZ_GELD) }) + '</p><div class="ef-tz">' + L.map((q) => { const s = ZIELE[q.k]; return '<article class="' + (q.f ? "ef-an" : "") + '"><i>' + (q.f ? "✓" : "★") + "</i><div><b>" + titel(q) + "</b><small>" + (q.f ? fmt(t("tzFertig"), { e: K.euro(TZ_GELD) }) : t("tzx_" + q.k)) + '</small><i class="ef-lbar"><u style="width:' + clamp(q.v / s * 100, 0, 100).toFixed(1) + "%;background:var(--ef-" + (q.f ? "gut" : "blau") + ')"></u></i></div><em>' + K.zahl(q.k === "km" || q.k === "t" ? Math.floor(q.v * 10) / 10 : q.v, q.k === "t" && q.v % 1 ? 1 : 0) + " / " + K.zahl(s) + (q.k === "km" ? " km" : q.k === "t" ? " t" : "") + "</em></article>"; }).join("") + "</div>" + (L.every((q) => q.f) ? '<p class="ef-gut">' + t("tzAlle") + "</p>" : "") + "</section>";
}
export const TZ_CSS = `.ef-tz{display:grid;gap:10px;margin-top:6px}.ef-tz article{display:grid;grid-template-columns:38px 1fr auto;gap:14px;align-items:center;padding:12px 14px;border-radius:12px;background:rgba(166,180,198,.07);border:1px solid rgba(166,180,198,.14)}.ef-tz article.ef-an{border-color:var(--ef-gut)}.ef-tz article>i{font-style:normal;font-size:20px;text-align:center;color:var(--ef-acht)}.ef-tz article.ef-an>i{color:var(--ef-gut)}.ef-tz b{display:block}.ef-tz small{display:block;margin:2px 0 8px}.ef-tz em{font-style:normal;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.ef-tzm{position:absolute;left:50%;top:158px;transform:translate(-50%,-26px);opacity:0;transition:transform .45s cubic-bezier(.2,.8,.3,1),opacity .35s;z-index:60;display:flex;align-items:center;gap:14px;padding:12px 20px;border-radius:16px;background:rgba(22,30,43,.95);border:1px solid var(--ef-gut);color:#fff;pointer-events:none;max-width:92vw;box-shadow:0 10px 34px rgba(0,0,0,.4)}.ef-tzm.ef-da{transform:translate(-50%,0);opacity:1}.ef-tzm>i{font-style:normal;font-size:24px;color:var(--ef-acht)}.ef-tzm small{display:block;color:#A6B4C6}.ef-tzm b{display:block;font-size:16px}.ef-tzm em,.ef-tzf{font-style:normal;font:800 20px/1.1 system-ui,sans-serif;color:var(--ef-gut);white-space:nowrap}.ef-tzf{position:absolute;z-index:61;pointer-events:none;text-shadow:0 1px 5px #000}.ef-geld.ef-tzp{animation:eftzp .7s ease-out}@keyframes eftzp{30%{transform:scale(1.12);box-shadow:0 0 0 3px var(--ef-gut)}}`;
void PR;
