// ===== faecher/spiele.js · Gemeinsames für die Minispiele seit v0.22 =====
// Ein Minispiel ist ein Thema mit art: "spiel" (Ablauf in learn.js: renderGSetup, gHead, gEnd, renderGDone).
// Hier: Stufen (Leicht/Mittel/Schwer), Wertung (Punkte 0–10 → Euro wie beim Periodensystem), Multiple Choice mit Erklärung.
import { L2, t, tl, esc, addTexts } from "le/core.js";
import { euro } from "le/save.js";
import { PSE_LOHN } from "le/faecher/elemente.js";

addTexts({
  msNext: { de: "Weiter", en: "Next" }, msCheck: { de: "Prüfen", en: "Check" }, msRight: { de: "Richtig!", en: "Correct!" }, msWrong: { de: "Leider falsch.", en: "Not quite." },
  msSolution: { de: "Lösung", en: "Solution" }, msYours: { de: "deine Antwort", en: "your answer" }, msOfN: { de: "{i} von {n}", en: "{i} of {n}" }
});

// Stufen: Faktor auf die Euro-Belohnung, info = Kurzbeschreibung (je Spiel)
export function stufen(i0, i1, i2) {
  return [{ id: 0, name: L2("Leicht", "Easy"), faktor: 1, info: i0 }, { id: 1, name: L2("Mittel", "Medium"), faktor: 1.3, info: i1 }, { id: 2, name: L2("Schwer", "Hard"), faktor: 1.6, info: i2 }];
}
// Punkte (0–10) → Euro: 10 → 150 €, 6–9 → 75 €, 1–5 → 25 €, 0 → 5 €, mal Stufen-Faktor
export function wertung(S) {
  return (scores, opt) => {
    const summe = Math.max(0, Math.min(10, Math.round(scores.reduce((s, x) => s + (x || 0), 0)))), st = S[(opt && opt.lvl) | 0] || S[0];
    let basis = 5; for (const l of PSE_LOHN) if (summe >= l.ab) { basis = l.euro; break; }
    return { summe: summe, basis: basis, faktor: st.faktor, euro: Math.ceil(basis * st.faktor - 1e-9) };
  };
}
// Thema für ein Minispiel zusammenbauen
export function minispiel(o) {
  const S = o.stufen;
  return Object.assign({ klasse: 5, stufe: "alle", art: "spiel", setup: true, anzahl: 1, maxPunkte: 10, wertung: wertung(S) }, o);
}

// ---------- Multiple Choice mit Erklärung (Physik-Phänomene, Tierklassen) ----------
// a.fragen: [{ text, sub (optional, L2-Hinweis), optionen: [..], richtig, erkl }]. Punkte je richtiger Antwort: 10 / Anzahl.
// Tasten: 1–9 wählen, Enter weiter. kopf = Text über der Frage (z. B. „Was passiert?“)
export function mcSpiel(kopf, klasse) {
  return {
    render(L, a) {
      const s = a.s || (a.s = { i: 0, wahl: [], ph: "ask" }), f = a.fragen[s.i], n = a.fragen.length;
      const dots = a.fragen.map((x, i) => '<i class="' + (i < s.wahl.length ? (s.wahl[i] === a.fragen[i].richtig ? "le-ok" : "le-no") : i === s.i ? "le-now" : "") + '"></i>').join("");
      const done = s.ph === "shown", w = s.wahl[s.i];
      L.body(L.gHead(t("msOfN").replace("{i}", s.i + 1).replace("{n}", n)) + '<div class="le-dots">' + dots + "</div>" +
        '<div class="le-mcx ' + (klasse || "") + '"><div class="le-mcxq">' + (kopf ? "<small>" + esc(tl(kopf)) + "</small>" : "") + "<p>" + esc(tl(f.text)) + "</p>" + (f.sub ? '<div class="le-mcxsub">' + esc(tl(f.sub)) + "</div>" : "") + "</div>" +
        '<div class="le-mc">' + f.optionen.map((o, i) => '<button data-gmc="' + i + '"' + (done ? " disabled" : "") + ' class="' + (done ? (i === f.richtig ? "le-good" : i === w ? "le-bad" : "") : "") + '"><kbd>' + (i + 1) + "</kbd>" + esc(tl(o)) + "</button>").join("") + "</div>" +
        (done ? '<div class="le-mcxe ' + (w === f.richtig ? "le-vg" : "le-vb") + '"><b>' + t(w === f.richtig ? "msRight" : "msWrong") + "</b> " + esc(tl(f.erkl)) + '</div><div class="le-btns"><button class="le-pri le-vgo" data-gnext="1">' + t("msNext") + " ↵</button></div>" : "") + "</div>");
    },
    pick(L, a, i) { const s = a.s; if (!s || s.ph !== "ask" || i >= a.fragen[s.i].optionen.length) return; s.wahl[s.i] = i; s.ph = "shown"; this.render(L, a); },
    next(L, a) {
      const s = a.s; if (!s || s.ph !== "shown") return; s.i++; s.ph = "ask";
      if (s.i >= a.fragen.length) { const r = s.wahl.filter((x, k) => x === a.fragen[k].richtig).length; L.gEnd(Math.round(r * 10 / a.fragen.length), { r: r }); } else this.render(L, a);
    },
    click(L, e) {
      const a = L.q.list[0], b = e.target.closest("[data-gmc]"); if (b) { this.pick(L, a, +b.getAttribute("data-gmc")); return true; }
      if (e.target.closest("[data-gnext]")) { this.next(L, a); return true; } return false;
    },
    key(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (/^(Digit|Numpad)[1-9]$/.test(e.code) && s.ph === "ask") { this.pick(L, a, +e.code.slice(-1) - 1); return true; }
      if ((e.code === "Enter" || e.code === "NumpadEnter") && s.ph === "shown") { this.next(L, a); return true; } return false;
    },
    review(L, q) {
      const a = q.list[0], wr = a.fragen.map((f, i) => [f, a.s.wahl[i]]).filter((x) => x[1] !== x[0].richtig);
      return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(tl(x[0].text)) + " <b>" + esc(tl(x[0].optionen[x[0].richtig])) + "</b> <em>" + esc(t("msYours")) + ": " + esc(tl(x[0].optionen[x[1]] || "–")) + "</em></span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
    }
  };
}
export const euroTxt = euro;
