// ===== stats.js · Finanzen im Laptop (Raycrr: ohne Lernstatistik) =====
// Grundlage: save.fin = [{ t, k, e, n }] (Buchungen aus save.js → zahlen/buchen).
import { t, addTexts, L2, tl, esc, PR } from "rc/core.js";
import { save, euro } from "rc/save.js";

addTexts({
  sTitle: L2("Statistiken", "Statistics"), sWeek: L2("Woche", "Week"), sMonth: L2("Monat", "Month"), sTime: L2("Zeit gelernt", "Time learned"), sMoney: L2("Geld verdient", "Money earned"),
  sRounds: L2("Runden je Fach", "Rounds per subject"), sTop: L2("Am meisten gelernt", "Learned most"), sNone: L2("Noch keine Lernzeit – spiel eine Runde, dann erscheint hier deine Statistik.", "No learning time yet – play a round and your statistics appear here."),
  sNoRounds: L2("Noch keine Runden gespielt.", "No rounds played yet."), sTotalT: L2("Lernzeit gesamt", "Total learning time"), sTotalE: L2("Verdient gesamt", "Total earned"), sTotalR: L2("Runden gesamt", "Total rounds"),
  sFin: L2("Finanzen", "Finances"), sIn: L2("Eingenommen", "Income"), sOut: L2("Ausgegeben", "Spent"), sBal: L2("Bilanz", "Balance"), sSpend: L2("Ausgaben nach Art", "Spending by type"),
  sLast: L2("Letzte Buchungen", "Recent transactions"), sNoFin: L2("In diesem Zeitraum gab es keine Einnahmen oder Ausgaben.", "No income or spending in this period."), sLernL: L2("Lernen", "Learning"),
  fk_miete: L2("Miete", "Rent"), fk_haus: L2("Hauskauf", "House purchase"), fk_verkauf: L2("Hausverkauf", "House sale"), fk_essen: L2("Lebensmittel", "Food"), fk_kleidung: L2("Kleidung", "Clothing"), fk_moebel: L2("Möbel", "Furniture"), fk_sonst: L2("Sonstiges", "Other"), fk_auto: L2("Autos", "Cars"),
  sKW: L2("KW", "Week"), sMin: L2("Min.", "min"), sStd: L2("Std.", "h"), sPrev: L2("früher", "earlier"), sNext: L2("später", "later")
});
const FK = { miete: "#ED6A5E", haus: "#4A6D7C", moebel: "#62929E", essen: "#E3C567", kleidung: "#C6C5B9", verkauf: "#7FA36B", sonst: "#475657", auto: "#B58BD6" };
const WD = { de: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] };
const MO = { de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"], en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] };
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dkey = (d) => d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
export const hm = (sec) => { const m = Math.round(sec / 60); return Math.floor(m / 60) + ":" + ("0" + (m % 60)).slice(-2); };
function kw(d) { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), n = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - n); const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x - y0) / 864e5 + 1) / 7); }

export class Stats {
  constructor() { this.mode = "week"; this.off = 0; }
  // Tage des gewählten Zeitraums (echtes Datum): Woche Mo–So oder Kalendermonat; off = wie viele Zeiträume zurück
  days() {
    const now = day0(new Date()), out = [];
    if (this.mode === "week") { const mo = new Date(now); mo.setDate(now.getDate() - ((now.getDay() + 6) % 7) + this.off * 7); for (let i = 0; i < 7; i++) { const d = new Date(mo); d.setDate(mo.getDate() + i); out.push(d); } }
    else { const m = new Date(now.getFullYear(), now.getMonth() + this.off, 1); for (let d = new Date(m); d.getMonth() === m.getMonth(); d.setDate(d.getDate() + 1)) out.push(new Date(d)); }
    return out;
  }
  title(ds) {
    const L = PR.lang === "en" ? "en" : "de", a = ds[0], b = ds[ds.length - 1], f = (d) => d.getDate() + "." + (d.getMonth() + 1) + ".";
    return this.mode === "week" ? t("sKW") + " " + kw(a) + " · " + f(a) + "–" + f(b) + b.getFullYear() : MO[L][a.getMonth()] + " " + a.getFullYear();
  }
  html() {
    const S = save(), L = PR.lang === "en" ? "en" : "de";
    let h = '<div class="rc-stats"><div class="rc-lhead"><h2>' + t("sFin") + '</h2><span class="rc-sp"></span>' +
      '<div class="rc-seg"><button data-st="week" aria-pressed="' + (this.mode === "week") + '">' + t("sWeek") + '</button><button data-st="month" aria-pressed="' + (this.mode === "month") + '">' + t("sMonth") + "</button></div></div>";
    const ds = this.days(), idx = {}; ds.forEach((d, i) => { idx[dkey(d)] = i; });
    h += '<div class="rc-per"><button data-st="prev" title="' + t("sPrev") + '">‹</button><b>' + this.title(ds) + '</b><button data-st="next"' + (this.off >= 0 ? " disabled" : "") + ' title="' + t("sNext") + '">›</button></div>';
    h += this.finanzen(S, idx, L);
    return h + '<div class="rc-tip" id="rc-tip"></div></div>';
  }
  // Finanzübersicht (seit v0.28): Einnahmen (Lernlohn, Hausverkauf) und Ausgaben je Art im gewählten Zeitraum, dazu die letzten Buchungen
  finanzen(S, idx, L) {
    const fin = (S.fin || []).filter((x) => idx[dkey(new Date(x.t))] != null);
    const ein = fin.filter((x) => x.e > 0).reduce((a, x) => a + x.e, 0), per = {}; fin.forEach((x) => { if (x.e < 0) per[x.k] = (per[x.k] || 0) - x.e; });
    const aus = Object.keys(per).reduce((a, k) => a + per[k], 0), bil = ein - aus;
    let h = '<div class="rc-chart rc-fin"><h4>' + t("sFin") + "</h4>";
    h += '<div class="rc-kpis rc-kpis3"><div class="rc-kpi"><small>' + t("sIn") + '</small><b class="rc-pos">' + euro(ein) + '</b><span>&nbsp;</span></div><div class="rc-kpi"><small>' + t("sOut") + '</small><b class="rc-neg">' + euro(aus) + '</b><span>&nbsp;</span></div><div class="rc-kpi"><small>' + t("sBal") + '</small><b class="' + (bil < 0 ? "rc-neg" : "rc-pos") + '">' + (bil < 0 ? "−" : "+") + euro(Math.abs(bil)) + "</b><span>&nbsp;</span></div></div>";
    const ks = Object.keys(per).sort((a, b) => per[b] - per[a]), mx = Math.max(1, ...ks.map((k) => per[k]));
    if (ks.length) h += "<h5>" + t("sSpend") + '</h5><div class="rc-hbars">' + ks.map((k) => '<div class="rc-hb" data-tip="' + esc(t("fk_" + k)) + ": " + euro(per[k]) + " (" + Math.round(per[k] / aus * 100) + ' %)"><span><i style="background:' + (FK[k] || FK.sonst) + '"></i>' + esc(t("fk_" + k)) + '</span><div><em style="width:' + (per[k] / mx * 100) + "%;background:" + (FK[k] || FK.sonst) + '"></em></div><b>' + euro(per[k]) + "</b></div>").join("") + "</div>";
    const last = fin.slice(-8).reverse();
    if (last.length) h += "<h5>" + t("sLast") + '</h5><div class="rc-buch">' + last.map((x) => { const d = new Date(x.t); return "<div><small>" + WD[L][(d.getDay() + 6) % 7] + " " + d.getDate() + "." + (d.getMonth() + 1) + ". " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + '</small><i style="background:' + (FK[x.k] || FK.sonst) + '"></i><span>' + esc(t("fk_" + x.k)) + (x.n ? ' <em>' + esc(x.n) + "</em>" : "") + '</span><b class="' + (x.e < 0 ? "rc-neg" : "rc-pos") + '">' + (x.e < 0 ? "−" : "+") + euro(Math.abs(x.e)) + "</b></div>"; }).join("") + "</div>";
    if (!ein && !aus) h += '<p class="rc-dim">' + t("sNoFin") + "</p>";
    return h + "</div>";
  }
  // Knöpfe (Woche/Monat, vor/zurück) und Hover-Tooltip; gibt true zurück, wenn neu gezeichnet werden soll
  click(b) {
    const a = b.getAttribute("data-st");
    if (a === "week" || a === "month") { if (this.mode !== a) { this.mode = a; this.off = 0; } }
    else if (a === "prev") this.off--; else if (a === "next") this.off = Math.min(0, this.off + 1);
    return true;
  }
  bind(root) {
    const tip = root.querySelector("#rc-tip"), box = root.querySelector(".rc-stats"); if (!tip || !box) return;
    box.addEventListener("pointermove", (e) => {
      const g = e.target.closest("[data-tip]"); if (!g) { tip.style.display = "none"; return; }
      const r = box.getBoundingClientRect(); tip.textContent = g.getAttribute("data-tip"); tip.style.display = "block";
      tip.style.left = Math.min(r.width - tip.offsetWidth - 4, e.clientX - r.left + 12) + "px"; tip.style.top = (e.clientY - r.top + box.scrollTop - 30) + "px";
    });
    box.addEventListener("pointerleave", () => { tip.style.display = "none"; });
  }
}
// Säulendiagramm als SVG: eine Reihe, eine Farbe, dezentes Raster, Wert-Beschriftung nur am Maximum, Hover über die ganze Spalte
function bars(v, lab, tips, col, fmtv) {
  const W = 640, H = 130, pl = 34, pb = 20, pt = 8, n = v.length, mx = nice(Math.max(...v, 1)), cw = (W - pl) / n, bw = Math.max(2, Math.min(34, cw - 2));
  let s = '<svg class="rc-svg" viewBox="0 0 ' + W + " " + H + '" role="img">';
  [0, 0.5, 1].forEach((k) => { const y = pt + (H - pb - pt) * (1 - k); s += '<line x1="' + pl + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" class="rc-grid"/><text x="' + (pl - 5) + '" y="' + (y + 3) + '" class="rc-ax" text-anchor="end">' + fmtv(mx * k) + "</text>"; });
  const im = v.indexOf(Math.max(...v));
  v.forEach((x, i) => {
    const hgt = (H - pb - pt) * x / mx, cx = pl + cw * i + cw / 2;
    s += '<g data-tip="' + esc(tips[i]) + '"><rect x="' + (pl + cw * i) + '" y="' + pt + '" width="' + cw + '" height="' + (H - pb - pt) + '" fill="transparent"/>';
    if (x > 0) s += '<rect x="' + (cx - bw / 2) + '" y="' + (H - pb - hgt) + '" width="' + bw + '" height="' + hgt + '" fill="' + col + '"/>';
    if (i === im && x > 0) s += '<text x="' + cx + '" y="' + (H - pb - hgt - 3) + '" class="rc-val" text-anchor="middle">' + fmtv(x) + "</text>";
    if (lab[i]) s += '<text x="' + cx + '" y="' + (H - 6) + '" class="rc-ax" text-anchor="middle">' + lab[i] + "</text>";
    s += "</g>";
  });
  return s + "</svg>";
}
function nice(m) { const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
