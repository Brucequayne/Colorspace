// ===== faecher/kopfrechnen.js · Mathe: Kopfrechen-Kette (seit v0.22) =====
// Eine Startzahl, dann 10 Rechenschritte nacheinander (+ und −, auf Schwer auch · und :). Man rechnet im Kopf mit und tippt am Ende nur das Ergebnis ein.
// Seit v0.34 leichter: Leicht = runde Zahlen, 5 s je Schritt · Mittel = das alte Leicht (runde Zahlen, 3,5 s) · Schwer = das alte Mittel (krumme Zahlen, 2,6 s).
// Die alte Schwer-Stufe (Mal und Geteilt) kann kette() weiter erzeugen (Erzeugungs-Stufe 2), wird aber nicht mehr angeboten.
// Wertung: richtig = 10 Punkte (150 € × Stufe), falsch = 0 Punkte (5 €).
import { L2, t, tl, esc, addTexts, PR } from "le/core.js";
import { euro } from "le/save.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  krStart: { de: "Startzahl – merk sie dir!", en: "Starting number – remember it!" }, krStep: { de: "Schritt {i} von 10", en: "Step {i} of 10" },
  krAsk: { de: "Und – was kommt raus?", en: "So – what's the result?" }, krOk: { de: "Fertig", en: "Done" },
  krRight: { de: "Richtig gerechnet!", en: "Correct!" }, krWrong: { de: "Leider falsch – richtig ist {r}.", en: "Not quite – the answer is {r}." },
  krWay: { de: "Rechenweg", en: "Working" }, krYour: { de: "Deine Antwort: {e}", en: "Your answer: {e}" },
  krTiers: { de: "richtig → {a} · falsch → {b}", en: "correct → {a} · wrong → {b}" }
});

const S = stufen(L2("Runde Zahlen, nur Plus und Minus, 5 Sekunden je Schritt", "Round numbers, only plus and minus, 5 seconds per step"),
  L2("Runde Zahlen, nur Plus und Minus, 3,5 Sekunden je Schritt", "Round numbers, only plus and minus, 3.5 seconds per step"),
  L2("Krumme Zahlen, Plus und Minus, 2,6 Sekunden je Schritt", "Uneven numbers, plus and minus, 2.6 seconds per step"));
const TEMPO = [5000, 3500, 2600], GEN = [0, 0, 1];   // je Stufe: Zeit je Schritt, Art der Zahlen (Erzeugungs-Stufe für kette)
const ri = (R, a, b) => a + Math.floor(R() * (b - a + 1));

// Kette erzeugen: Startzahl, 10 Schritte [op, zahl], Zwischenergebnisse. Alle Ergebnisse ganz und ≥ 0.
export function kette(R, lvl) {
  let v = lvl === 0 ? ri(R, 10, 400) * 10 : lvl === 1 ? ri(R, 120, 980) : ri(R, 20, 160);
  const start = v, steps = []; let md = 0;
  for (let k = 0; k < 10; k++) {
    let op, n;
    const wantMd = lvl === 2 && (md < 3 && (R() < 0.42 || (k >= 7 && md < 2)));
    if (wantMd) {
      const div = [2, 3, 4, 5, 10].filter((d) => v % d === 0 && v / d >= 2), mul = v <= 400 ? [2, 3, 4, 5].filter((m) => v * m <= 2400) : [];
      if (div.length && (R() < 0.5 || !mul.length)) { op = ":"; n = div[Math.floor(R() * div.length)]; }
      else if (mul.length) { op = "·"; n = mul[Math.floor(R() * mul.length)]; }
    }
    if (!op) {
      if (lvl === 0) { const r = R(); n = r < 0.5 ? ri(R, 1, 30) * 10 : r < 0.8 ? ri(R, 1, 9) * 100 : ri(R, 1, 19) * 5; }
      else if (lvl === 1) n = R() < 0.75 ? ri(R, 11, 99) : ri(R, 2, 30) * 10;
      else n = ri(R, 11, 99);
      op = R() < 0.5 ? "+" : "-";
      if (op === "-" && v - n < 10) op = "+";
      if (op === "+" && v + n > 9999) op = "-";
    }
    v = op === "+" ? v + n : op === "-" ? v - n : op === "·" ? v * n : v / n;
    if (op === ":" || op === "·") md++;
    steps.push({ op: op, n: n, v: v });
  }
  return { start: start, steps: steps, ziel: v };
}
const opTxt = (op) => (op === "·" ? (PR.lang === "en" ? "×" : "·") : op === ":" ? (PR.lang === "en" ? "÷" : ":") : op === "-" ? "−" : "+");
const num = (n) => n.toLocaleString(PR.lang === "en" ? "en-GB" : "de-DE");

const SPIEL = {
  render(L, a) {
    clearTimeout(L.ptm);   // nie zwei Takte gleichzeitig (z. B. nach Vollbild-Wechsel)
    const s = a.s || (a.s = { ph: "start", k: -1 }), lvl = (L.q.opt && L.q.opt.lvl) | 0, dots = a.steps.map((x, i) => '<i class="' + (i < s.k ? "le-ok" : i === s.k ? "le-now" : "") + '"></i>').join("");
    let mid;
    if (s.ph === "start") mid = '<div class="le-kkcard le-kkstart"><small>' + t("krStart") + "</small><b>" + num(a.start) + "</b></div>";
    else if (s.ph === "step") { const st = a.steps[s.k]; mid = '<div class="le-kkcard" data-k="' + s.k + '"><small>' + t("krStep").replace("{i}", s.k + 1) + "</small><b>" + opTxt(st.op) + " " + num(st.n) + "</b></div>"; }
    else mid = '<div class="le-kkcard le-kkask"><small>' + t("krAsk") + '</small><div class="le-in"><input id="le-gans" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="7"><button class="le-pri" data-gok="1">' + t("krOk") + " ↵</button></div>" +
      '<div class="le-pad">' + ["7", "8", "9", "4", "5", "6", "1", "2", "3", "⌫", "0", "↵"].map((k) => '<button data-gk="' + k + '">' + k + "</button>").join("") + "</div></div>";
    L.body(L.gHead() + '<div class="le-dots">' + dots + '</div><div class="le-kk">' + mid + "</div>");
    if (s.ph === "input") { const ip = L.root.querySelector("#le-gans"); if (ip) setTimeout(() => ip.focus(), 0); return; }
    L.ptm = setTimeout(() => { if (s.ph === "start") { s.ph = "step"; s.k = 0; } else if (s.k < 9) s.k++; else { s.ph = "input"; s.k = 10; } this.render(L, a); }, TEMPO[lvl] + (s.ph === "start" ? 600 : 0));
  },
  submit(L, a) {
    const ip = L.root.querySelector("#le-gans"); if (!ip || a.s.ph !== "input") return;
    const v = String(ip.value).replace(/[.\s]/g, "").trim(); if (v === "" || !/^-?\d+$/.test(v)) return;
    a.s.ph = "done"; a.s.e = +v; L.gEnd(+v === a.ziel ? 10 : 0, { e: +v });
  },
  click(L, e) {
    const a = L.q.list[0];
    if (e.target.closest("[data-gok]")) { this.submit(L, a); return true; }
    const k = e.target.closest("[data-gk]"); if (k) { const ip = L.root.querySelector("#le-gans"); if (!ip) return true; const c = k.getAttribute("data-gk");
      if (c === "⌫") ip.value = ip.value.slice(0, -1); else if (c === "↵") this.submit(L, a); else if (ip.value.length < 7) ip.value += c; ip.focus(); return true; }
    return false;
  },
  key(L, e) { const a = L.q.list[0]; if ((e.code === "Enter" || e.code === "NumpadEnter") && a.s && a.s.ph === "input") { this.submit(L, a); return true; } return false; },
  review(L, q) {
    const a = q.list[0], ok = a.s.e === a.ziel;
    return '<p class="' + (ok ? "le-good" : "le-bad") + '">' + (ok ? t("krRight") : esc(t("krWrong").replace("{r}", num(a.ziel)))) + (ok ? "" : " " + esc(t("krYour").replace("{e}", num(a.s.e)))) + "</p>" +
      "<h4>" + t("krWay") + '</h4><div class="le-kkway"><span><b>' + num(a.start) + "</b></span>" + a.steps.map((s) => "<span>" + opTxt(s.op) + " " + num(s.n) + " = <b>" + num(s.v) + "</b></span>").join("") + "</div>";
  }
};

export const KOPFRECHNEN = minispiel({
  id: "kopfrechen-kette", name: L2("Kopfrechen-Kette", "Mental maths chain"), stufen: S, spiel: SPIEL,
  info: L2("Startzahl merken, 10 Rechenschritte im Kopf mitrechnen, am Ende nur das Ergebnis eintippen.", "Remember the starting number, follow 10 steps in your head and type only the final result."),
  regeln: L2("Du siehst eine Startzahl und danach zehn Rechenschritte, einen nach dem anderen. Rechne im Kopf mit – aufschreiben gilt nicht! Am Ende tippst du nur das Ergebnis ein. Richtig = volle Belohnung.", "You see a starting number and then ten steps, one after another. Work it out in your head – no writing! At the end you type only the result. Correct = full reward."),
  erzeugen(R, opt) { return [Object.assign({ art: "spiel" }, kette(R, GEN[(opt && opt.lvl) | 0] | 0))]; },
  tiers(faktor, pts) { const a = euro(Math.ceil(150 * faktor - 1e-9)), b = euro(Math.ceil(5 * faktor - 1e-9)); return pts == null ? t("krTiers").replace("{a}", a).replace("{b}", b) : t("krTiers").replace("{a}", pts >= 10 ? "<b>" + a + "</b>" : a).replace("{b}", pts < 10 ? "<b>" + b + "</b>" : b); }
});
