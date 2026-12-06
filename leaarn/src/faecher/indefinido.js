// ===== faecher/indefinido.js · Spanisch „Tabelle ausfüllen: pretérito indefinido“ (seit Leaarn v0.36.1) =====
// Die Tabelle aus Noahs Schulbuch (hablar, comer, vivir, ser/ir × 6 Personen) ist leer. Wörter aus der Wortbank anklicken und in die richtige Zelle setzen
// (oder erst die Zelle, dann das Wort). Leicht: genau die 24 Formen aus der Tabelle. Mittel: + 8 typisch spanische Formen, die nicht passen
// (Presente, Imperfecto, Perfecto). Schwer: + 16, darunter Formen mit fehlendem Akzent und falschen Endungen.
// Tipps (Hilfsblatt) erklären Regeln und Formen, ohne die Lösungen der Tabelle zu verraten.
import { L2, t, tl, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  piHow: { de: "Klick ein Wort an und dann die passende Zelle (oder erst die Zelle, dann das Wort). Klick auf ein gesetztes Wort nimmt es zurück.", en: "Click a word, then the right cell (or the cell first, then the word). Click a placed word to take it back." },
  piBank: { de: "Wörter", en: "Words" }, piLeft: { de: "Noch {n} Zellen frei", en: "{n} cells left" }, piTips: { de: "Tipps zu den Regeln", en: "Tips on the rules" }, piTipsHide: { de: "Tipps ausblenden", en: "Hide tips" },
  piDone: { de: "Ergebnis ↵", en: "Result ↵" }, piExtra: { de: "{n} Wörter gehören nicht in die Tabelle.", en: "{n} words don't belong in the table." },
  piWas: { de: "{v}, {p}: {r} (du: {d})", en: "{v}, {p}: {r} (you: {d})" }
});

const PERS = ["yo", "tú", "él/ella", "nosotros/-as", "vosotros/-as", "ellos/-as"];
const VERBEN = [
  { inf: "hablar", f: ["hablé", "hablaste", "habló", "hablamos", "hablasteis", "hablaron"] },
  { inf: "comer", f: ["comí", "comiste", "comió", "comimos", "comisteis", "comieron"] },
  { inf: "vivir", f: ["viví", "viviste", "vivió", "vivimos", "vivisteis", "vivieron"] },
  { inf: "ser/ir", f: ["fui", "fuiste", "fue", "fuimos", "fuisteis", "fueron"] }
];
// Wörter, die nicht in die Tabelle gehören – Mittel: andere Zeiten (gut zu erkennen), Schwer zusätzlich: fast richtige Formen (Akzent fehlt, falsche Endung)
const FREMD_MITTEL = ["hablo", "hablas", "habla", "hablan", "como", "comes", "come", "comemos", "vivo", "vives", "vive", "viven", "soy", "eres", "vamos", "van",
  "hablaba", "hablábamos", "comía", "comían", "vivía", "vivíais", "era", "eran", "iba", "íbamos", "he hablado", "has comido", "ha vivido", "hemos sido", "han ido"];
const FREMD_SCHWER = ["hable", "hablo", "comi", "comio", "vivi", "vivio", "fué", "fuí", "hablastes", "comistes", "fuistes", "hablieron", "comaron", "vivaron", "comieste", "viviaste", "hablimos", "fueran", "fuera", "hablara", "comiera"];

export function runde(R, lvl) {
  const richtig = new Set(VERBEN.flatMap((v) => v.f));
  const nimm = (liste, n, schon) => shuffle(liste.filter((w) => !richtig.has(w) && !schon.has(w)), R).slice(0, n);
  const extra = [], schon = new Set();
  if (lvl >= 1) nimm(FREMD_MITTEL, lvl === 2 ? 8 : 8, schon).forEach((w) => { extra.push(w); schon.add(w); });
  if (lvl === 2) nimm(FREMD_SCHWER, 8, schon).forEach((w) => { extra.push(w); schon.add(w); });
  const bank = shuffle(VERBEN.flatMap((v) => v.f).concat(extra), R);
  return { art: "spiel", lvl: lvl, bank: bank, extra: extra.length };
}
const zelle = (v, p) => v + ":" + p;
const loesung = (k) => { const [v, p] = k.split(":").map(Number); return VERBEN[v].f[p]; };
const ZELLEN = VERBEN.flatMap((v, vi) => PERS.map((p, pi) => zelle(vi, pi)));

// Hilfsblatt: Regeln und Formen, ohne die Wörter der Tabelle vorzusagen
const TIPPS = [
  [L2("Wann?", "When?"), L2("Das pretérito indefinido erzählt abgeschlossene Ereignisse in der Vergangenheit. Typische Zeitangaben: ayer, la semana pasada, el fin de semana pasado, el mes pasado, el verano pasado, el año pasado, en 2016.", "The pretérito indefinido tells finished events in the past. Typical time words: ayer, la semana pasada, el fin de semana pasado, el mes pasado, el verano pasado, el año pasado, en 2016.")],
  [L2("Nicht verwechseln", "Don't mix up"), L2("Geht es um heute, diese Woche, diesen Monat oder dieses Jahr (hoy, esta semana, este año, ya, todavía no, nunca), nimmt man das pretérito perfecto: haber + Partizip (he, has, ha … + -ado/-ido). Formen mit -aba/-ía sind Imperfecto – beides gehört nicht in diese Tabelle.", "For today, this week, this month or this year (hoy, esta semana, este año, ya, todavía no, nunca) you use the pretérito perfecto: haber + participle (he, has, ha … + -ado/-ido). Forms with -aba/-ía are imperfect – neither belongs in this table.")],
  [L2("Bauplan", "Building plan"), L2("Stamm (Infinitiv ohne -ar/-er/-ir) + Endung. Bei -ar-Verben steckt in den Endungen meist ein a, bei -er- und -ir-Verben ein i.", "Stem (infinitive without -ar/-er/-ir) + ending. The endings of -ar verbs mostly contain an a, those of -er and -ir verbs an i.")],
  [L2("-er = -ir", "-er = -ir"), L2("-er- und -ir-Verben haben im indefinido genau die gleichen Endungen.", "-er and -ir verbs have exactly the same endings in the indefinido.")],
  [L2("Akzente", "Accents"), L2("yo und él/ella tragen bei regelmäßigen Verben einen Akzent auf der letzten Silbe. Ohne Akzent ist es eine andere Form (oft Presente).", "With regular verbs, yo and él/ella carry an accent on the last syllable. Without it, it is a different form (often present tense).")],
  [L2("tú und vosotros", "tú and vosotros"), L2("Die tú-Form endet auf -ste – ohne s am Ende. vosotros endet auf -steis.", "The tú form ends in -ste – no s at the end. vosotros ends in -steis.")],
  [L2("nosotros", "nosotros"), L2("Bei -ar- und -ir-Verben sieht die nosotros-Form genauso aus wie im Presente – nur der Satz zeigt, welche Zeit gemeint ist.", "For -ar and -ir verbs the nosotros form looks exactly like the present – only the sentence shows which tense is meant.")],
  [L2("ellos", "ellos"), L2("Die ellos/ellas-Form endet immer auf -ron.", "The ellos/ellas form always ends in -ron.")],
  [L2("ser und ir", "ser and ir"), L2("ser und ir haben im indefinido die gleichen, kurzen, unregelmäßigen Formen – ganz ohne Akzent. Welches Verb gemeint ist, zeigt der Satz.", "ser and ir share the same short irregular forms in the indefinido – without any accent. The sentence shows which verb is meant.")],
  [L2("Unregelmäßige Stämme", "Irregular stems"), L2("Viele häufige Verben haben einen eigenen Stamm und Endungen ohne Akzent (-e, -iste, -o, -imos, -isteis, -ieron), z. B. tener → tuv-, estar → estuv-, poder → pud-, poner → pus-, saber → sup-, querer → quis-, venir → vin-, hacer → hic- (él/ella hizo). Nach j heißt es -eron: decir → dij-, traer → traj-.", "Many common verbs have their own stem and endings without accent (-e, -iste, -o, -imos, -isteis, -ieron), e.g. tener → tuv-, estar → estuv-, poder → pud-, poner → pus-, saber → sup-, querer → quis-, venir → vin-, hacer → hic- (él/ella hizo). After j it is -eron: decir → dij-, traer → traj-.")]
];

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { put: {}, sel: null, cell: null, ph: "ask", tipps: false }), shown = s.ph === "shown";
    const used = new Set(Object.values(s.put)), frei = ZELLEN.filter((k) => s.put[k] == null).length;
    const td = (k) => {
      const w = s.put[k], txt = w == null ? null : shown ? w : a.bank[w], ok = shown ? w === loesung(k) : null, aim = !shown && (s.sel != null || s.cell === k);
      return '<td><button class="le-pic' + (w != null ? " le-picset" : "") + (s.cell === k ? " le-on" : "") + (aim && w == null ? " le-picaim" : "") + (ok === true ? " le-vg" : ok === false ? " le-vb" : "") + '" data-pic="' + k + '"' + (shown ? " disabled" : "") + ">" +
        (txt != null ? "<b>" + esc(txt) + "</b>" : "<i>…</i>") + (ok === false ? "<em>" + esc(loesung(k)) + "</em>" : "") + "</button></td>";
    };
    const tab = '<table class="le-pit"><thead><tr><th></th>' + VERBEN.map((v) => "<th>" + esc(v.inf) + "</th>").join("") + "</tr></thead><tbody>" +
      PERS.map((p, pi) => "<tr><th>" + esc(p) + "</th>" + VERBEN.map((v, vi) => td(zelle(vi, pi))).join("") + "</tr>").join("") + "</tbody></table>";
    const chips = a.bank.map((w, i) => '<button class="le-mfn le-piw' + (s.sel === i ? " le-on" : "") + (used.has(i) ? " le-mfused" : "") + '" data-piw="' + i + '"' + (shown || used.has(i) ? " disabled" : "") + ">" + esc(w) + "</button>").join("");
    const tipps = s.tipps ? '<div class="le-pitips">' + TIPPS.map((x) => "<p><b>" + esc(tl(x[0])) + "</b> " + esc(tl(x[1])) + "</p>").join("") + "</div>" : "";
    L.body(L.gHead(shown ? "" : t("piLeft").replace("{n}", frei)) + '<p class="le-dim">' + t("piHow") + "</p>" +
      '<div class="le-pi"><div class="le-pitab"><div class="le-pihead">el pretérito indefinido</div>' + tab + "</div>" +
      '<div class="le-piside"><h4>' + t("piBank") + (a.extra ? ' <small class="le-dim">' + t("piExtra").replace("{n}", a.extra) + "</small>" : "") + '</h4><div class="le-mfpool">' + chips + "</div>" +
      '<button class="le-pitbtn" data-pitip="1">' + t(s.tipps ? "piTipsHide" : "piTips") + "</button>" + tipps + "</div></div>" +
      '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-piend="1">' + t("piDone") + "</button>" : '<button class="le-pri le-vgo" data-pichk="1"' + (frei ? " disabled" : "") + ">" + t("msCheck") + " ↵</button>") + "</div>");
  },
  setze(a, k, i) { const s = a.s; for (const q in s.put) if (s.put[q] === i) delete s.put[q]; s.put[k] = i; s.sel = null; s.cell = null; },
  check(L, a) {
    const s = a.s; if (s.ph !== "ask" || ZELLEN.some((k) => s.put[k] == null)) return;
    const put = {}; ZELLEN.forEach((k) => { put[k] = a.bank[s.put[k]]; }); s.put = put;   // ab hier Wörter statt Indizes (Anzeige der Lösung)
    a.r = ZELLEN.filter((k) => put[k] === loesung(k)).length; a.pts = Math.round(10 * a.r / ZELLEN.length); s.ph = "shown"; this.render(L, a);
  },
  click(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.target.closest("[data-pitip]")) { s.tipps = !s.tipps; this.render(L, a); return true; }
    if (e.target.closest("[data-pichk]")) { this.check(L, a); return true; }
    if (e.target.closest("[data-piend]")) { L.gEnd(a.pts, { r: a.r }); return true; }
    if (s.ph !== "ask") return false;
    const w = e.target.closest("[data-piw]");
    if (w) { const i = +w.getAttribute("data-piw"); if (s.cell) this.setze(a, s.cell, i); else s.sel = s.sel === i ? null : i; this.render(L, a); return true; }
    const c = e.target.closest("[data-pic]");
    if (c) {
      const k = c.getAttribute("data-pic");
      if (s.sel != null) this.setze(a, k, s.sel);
      else if (s.put[k] != null) { delete s.put[k]; s.cell = null; }   // gesetztes Wort zurück in die Wortbank
      else s.cell = s.cell === k ? null : k;
      this.render(L, a); return true;
    }
    return false;
  },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "ask") this.check(L, a); else L.gEnd(a.pts, { r: a.r }); return true; }
    if (e.code === "Escape" && (s.sel != null || s.cell)) { s.sel = null; s.cell = null; this.render(L, a); return true; }
    return false;
  },
  review(L, q) {
    const a = q.list[0], wr = ZELLEN.filter((k) => a.s.put[k] !== loesung(k));
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((k) => { const [v, p] = k.split(":").map(Number); return "<span>" + esc(t("piWas").replace("{v}", VERBEN[v].inf).replace("{p}", PERS[p]).replace("{r}", loesung(k)).replace("{d}", a.s.put[k] || "–")) + "</span>"; }).join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const INDEFINIDO_TABELLE = minispiel({
  id: "preterito-indefinido-tabla", name: L2("Tabelle ausfüllen: pretérito indefinido", "Fill in the table: pretérito indefinido"), klasse: 8, spiel: SPIEL,
  info: L2("Die Konjugationstabelle aus dem Buch (hablar, comer, vivir, ser/ir) mit den richtigen Formen füllen.", "Fill the conjugation table from the book (hablar, comer, vivir, ser/ir) with the right forms."),
  regeln: L2("Die Tabelle hat 24 leere Zellen: 4 Verben × 6 Personen. Setz jedes Wort aus der Wortbank in die richtige Zelle – erst das Wort anklicken, dann die Zelle (oder umgekehrt). Ab Mittel liegen zusätzlich Wörter in der Wortbank, die nicht in die Tabelle gehören. Die Tipps erklären die Regeln, ohne die Lösungen zu verraten. Punkte: 10 × richtige Zellen / 24.",
    "The table has 24 empty cells: 4 verbs × 6 persons. Put every word from the word bank into the right cell – click the word, then the cell (or the other way round). From Medium on, the word bank also holds words that don't belong in the table. The tips explain the rules without giving away the answers. Points: 10 × correct cells / 24."),
  stufen: stufen(L2("Nur die 24 Formen aus der Tabelle", "Only the 24 forms from the table"),
    L2("+ 8 Wörter, die nicht passen (andere Zeiten)", "+ 8 words that don't fit (other tenses)"),
    L2("+ 16 Wörter, die nicht passen – auch fast richtige Formen ohne Akzent oder mit falscher Endung", "+ 16 words that don't fit – including almost-right forms without accent or with a wrong ending")),
  erzeugen(R, opt) { return [runde(R, (opt && opt.lvl) | 0)]; }
});
