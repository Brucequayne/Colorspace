// ===== faecher/aufgaben.js · Aufgaben mit Eingabefeldern (seit v0.23) =====
// Gemeinsamer Ablauf für Mathe-Übungen: pro Aufgabe ein Bild (SVG/HTML), ein Text und ein oder mehrere Felder.
// Feldarten: "zahl" (Komma oder Punkt, Toleranz tol), "bruch" (3/8, 0,375 oder 37,5 % – alles gleichwertig), "wahl" (Knöpfe).
// Nach „Prüfen“ kommen die Lösungen, eine Erklärung und optional ein Bild „nachher“ (ersetzt dann das Bild, z. B. Animation). Punkte = Anteil richtiger Felder · 10.
import { t, tl, esc, addTexts, PR } from "le/core.js";
import { rechnerKnopf, rechnerMount, rechnerClick } from "le/faecher/rechner.js";

addTexts({
  afOfN: { de: "Aufgabe {i} von {n}", en: "Task {i} of {n}" }, afFill: { de: "Erst alle Felder ausfüllen.", en: "Fill in all fields first." },
  afSol: { de: "Lösung: {s}", en: "Answer: {s}" }
});

const loc = () => (PR.lang === "en" ? "en-GB" : "de-DE");
// Zahl hübsch: höchstens 2 Nachkommastellen, deutsches Komma
export function zf(n, dig) { return (+n).toLocaleString(loc(), { maximumFractionDigits: dig == null ? 2 : dig, useGrouping: Math.abs(n) >= 10000 }); }
// Geldbetrag: ganze Euro ohne Nachkommastellen, sonst immer zwei
export function geld(n) { const r = Math.round(n * 100) / 100; return r.toLocaleString(loc(), { minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2, useGrouping: Math.abs(r) >= 10000 }) + " €"; }
export const ggt = (a, b) => (b ? ggt(b, a % b) : Math.abs(a));
export function kuerze(z, n) { const g = ggt(z, n) || 1; return z / g + "/" + n / g; }

// Eingabe → Zahl (null, wenn unlesbar). Erlaubt 4,50 · 4.50 · 1.234,5 · Einheiten dahinter
export function leseZahl(s) {
  let x = String(s || "").replace(/\s|€|cm²|cm|m²|km|kg|°|grad/gi, "").replace(/−/g, "-");
  if (!x) return null;
  if (x.includes(",") && x.includes(".")) x = x.replace(/\./g, "");
  x = x.replace(",", ".");
  return /^[-+]?\d*\.?\d+$/.test(x) ? +x : null;
}
export function leseBruch(s) {
  const x = String(s || "").replace(/\s/g, "").replace(/−/g, "-");
  let m = x.match(/^([-+]?\d+)\/(\d+)$/); if (m) return +m[2] ? +m[1] / +m[2] : null;
  m = x.match(/^(.+)%$/); if (m) { const v = leseZahl(m[1]); return v == null ? null : v / 100; }
  return leseZahl(x);
}
function richtig(f, v) {
  if (f.art === "wahl") return v === f.antwort;
  if (f.art === "bruch") { const z = leseBruch(v); return z != null && Math.abs(z - f.antwort) < 1e-6; }
  const z = leseZahl(v); return z != null && Math.abs(z - f.antwort) <= (f.tol == null ? 1e-6 : f.tol);
}
function zeige(f) { return f.zeige != null ? f.zeige : f.art === "wahl" ? tl(f.optionen[f.antwort]) : zf(f.antwort) + (f.einheit ? " " + f.einheit : ""); }

// kopf: kleiner Text über jeder Aufgabe (L2), klasse: CSS-Klasse für Feinheiten, opt.rechner: Taschenrechner zum Aufklappen (seit v0.28)
export function aufgabenSpiel(kopf, klasse, opt) {
  const rc = !!(opt && opt.rechner), host = (L) => L.root.querySelector(".le-af");
  return {
    render(L, a) {
      const s = a.s || (a.s = { i: 0, ein: a.aufgaben.map((x) => x.felder.map((f) => (f.art === "wahl" ? -1 : ""))), ok: [], ph: "ask" });
      const A = a.aufgaben[s.i], n = a.aufgaben.length, shown = s.ph === "shown", ok = s.ok[s.i] || [];
      const dots = a.aufgaben.map((x, i) => { const o = s.ok[i]; return '<i class="' + (o ? (o.every(Boolean) ? "le-ok" : o.some(Boolean) ? "le-half" : "le-no") : i === s.i ? "le-now" : "") + '"></i>'; }).join("");
      const feld = (f, j) => {
        const v = s.ein[s.i][j], cls = shown ? (ok[j] ? " le-vg" : " le-vb") : "";
        let inner;
        if (f.art === "wahl") inner = '<div class="le-afw">' + f.optionen.map((o, k) => '<button data-aw="' + j + ":" + k + '" class="' + (v === k ? "le-on" : "") + (shown && k === f.antwort ? " le-good" : shown && v === k ? " le-bad" : "") + '"' + (shown ? " disabled" : "") + ">" + esc(tl(o)) + "</button>").join("") + "</div>";
        else inner = '<input data-af="' + j + '" value="' + esc(v) + '" autocomplete="off" spellcheck="false" inputmode="' + (f.art === "bruch" ? "text" : "decimal") + '"' + (shown ? " disabled" : "") + (f.ph ? ' placeholder="' + esc(tl(f.ph)) + '"' : "") + ">" + (f.einheit ? "<span>" + esc(f.einheit) + "</span>" : "");
        return '<div class="le-aff' + cls + (f.art === "wahl" ? " le-affw" : "") + '"><label>' + esc(tl(f.lab || "")) + "</label>" + inner + (shown && !ok[j] ? "<em>" + esc(t("afSol").replace("{s}", zeige(f))) + "</em>" : "") + "</div>";
      };
      L.body(L.gHead(t("afOfN").replace("{i}", s.i + 1).replace("{n}", n)) + '<div class="le-dots">' + dots + "</div>" +
        '<div class="le-af ' + (klasse || "") + (rc ? " le-afrc" : "") + '">' + (rc ? rechnerKnopf() : "") + (kopf ? '<small class="le-afk">' + esc(tl(kopf)) + "</small>" : "") + '<p class="le-afq">' + esc(tl(A.text)) + "</p>" +
        '<div class="le-afbody">' + (A.bild ? '<div class="le-afbild">' + (shown && A.nachher ? A.nachher : A.bild) + "</div>" : "") + '<div class="le-affs">' + A.felder.map(feld).join("") + (s.warn && !shown ? '<p class="le-bad">' + t("afFill") + "</p>" : "") + "</div></div>" +
        (shown ? '<div class="le-mcxe ' + (ok.every(Boolean) ? "le-vg" : "le-vb") + '"><b>' + t(ok.every(Boolean) ? "msRight" : "msWrong") + "</b> " + esc(tl(A.erkl)) + "</div>" : "") +
        '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-afn="1">' + t("msNext") + " ↵</button>" : '<button class="le-pri le-vgo" data-afc="1">' + t("msCheck") + " ↵</button>") + "</div></div>");
      if (rc) rechnerMount(host(L));
      if (!shown) { const leer = A.felder.findIndex((f, j) => f.art !== "wahl" && !String(s.ein[s.i][j]).trim()); const ip = L.root.querySelector('[data-af="' + (leer < 0 ? A.felder.findIndex((f) => f.art !== "wahl") : leer) + '"]'); if (ip && !s.keepFocus) setTimeout(() => ip.focus(), 0); }
    },
    check(L, a) {
      const s = a.s, A = a.aufgaben[s.i]; if (s.ph !== "ask") return;
      if (A.felder.some((f, j) => (f.art === "wahl" ? s.ein[s.i][j] < 0 : !String(s.ein[s.i][j]).trim()))) { s.warn = true; this.render(L, a); return; }
      s.warn = false; s.ok[s.i] = A.felder.map((f, j) => richtig(f, s.ein[s.i][j])); s.ph = "shown"; this.render(L, a);
    },
    next(L, a) {
      const s = a.s; if (s.ph !== "shown") return; s.i++; s.ph = "ask";
      if (s.i >= a.aufgaben.length) { let r = 0, m = 0; s.ok.forEach((o) => { m += o.length; r += o.filter(Boolean).length; }); L.gEnd(Math.round(10 * r / m), { r: r, m: m }); } else this.render(L, a);
    },
    click(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (rc && rechnerClick(L, e, host(L))) return true;
      if (e.target.closest("[data-afc]")) { this.check(L, a); return true; }
      if (e.target.closest("[data-afn]")) { this.next(L, a); return true; }
      const w = e.target.closest("[data-aw]");
      if (w && s.ph === "ask") { const [j, k] = w.getAttribute("data-aw").split(":").map(Number); s.ein[s.i][j] = k; this.render(L, a); return true; }
      return false;
    },
    input(L, e) { const a = L.q.list[0]; if (e.target.hasAttribute("data-af")) { a.s.ein[a.s.i][+e.target.getAttribute("data-af")] = e.target.value; return true; } return false; },
    key(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (e.code === "Enter" || e.code === "NumpadEnter") {
        if (s.ph === "shown") { this.next(L, a); return true; }
        // Enter im Feld: zum nächsten leeren Feld springen, sonst prüfen
        const A = a.aufgaben[s.i], leer = A.felder.findIndex((f, j) => f.art !== "wahl" && !String(s.ein[s.i][j]).trim());
        if (leer >= 0) { const ip = L.root.querySelector('[data-af="' + leer + '"]'); if (ip && ip !== e.target) { ip.focus(); return true; } }
        this.check(L, a); return true;
      }
      return false;
    },
    review(L, q) {
      const a = q.list[0], wr = a.aufgaben.map((A, i) => [A, a.s.ok[i] || []]).filter((x) => !x[1].every(Boolean));
      return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(tl(x[0].text)) + " <b>" + x[0].felder.map((f, j) => x[1][j] ? "" : esc((tl(f.lab || "") + " " + zeige(f)).trim())).filter(Boolean).join(" · ") + "</b></span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
    }
  };
}
