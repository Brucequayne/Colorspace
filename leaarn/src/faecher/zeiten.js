// ===== faecher/zeiten.js · Deutsch „Zeiten-Tabelle“ (seit v0.29) =====
// Tabelle: jede Zeile ein Verb mit Person, jede Spalte eine Zeitform. Eine Form pro Zeile ist vorgegeben, den Rest füllt man aus.
// Leicht: 5 Verben (vor allem regelmäßige), 4 Zeiten, jede Zeile in einer anderen Zeit vorgegeben – so sieht man, wie die Zeiten aussehen.
// Mittel: 5 Verben gemischt, 5 Zeiten (+ Plusquamperfekt), jede Zeile in einer anderen Zeit vorgegeben.
// Schwer: 4 unregelmäßige Verben, 6 Zeiten (+ Futur II), alles im Präsens vorgegeben, keine Merkhilfen.
// Jedes richtige Feld 1 Punkt, Summe auf 0–10 umgerechnet. Pronomen darf man mitschreiben, Groß-/Kleinschreibung zählt nicht.
// Verb-Format: Infinitiv|Präsens ich,du,er,wir,ihr,sie|Präteritum ich,…,sie|Partizip II|h oder s (Hilfsverb)|Gruppe (r = regelmäßig, u = unregelmäßig)
// Mehrere richtige Formen mit "/" (z. B. lasest/last).
import { L2, t, tl, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  ztHow: { de: "Füll die leeren Felder aus: dasselbe Verb und dieselbe Person, nur in der Zeit der Spalte. Das Pronomen kannst du weglassen. Enter springt ins nächste Feld.", en: "Fill in the empty boxes: same verb and person, just in the tense of the column. You can leave out the pronoun. Enter jumps to the next box." },
  ztHowS: { de: "Alle Verben stehen im Präsens. Bring sie in die anderen Zeiten. Das Pronomen kannst du weglassen.", en: "All verbs are given in the present tense. Put them into the other tenses. You can leave out the pronoun." },
  ztVerb: { de: "Person · Verb", en: "Person · verb" }, ztRes: { de: "{r} von {n} Feldern richtig", en: "{r} of {n} boxes right" }, ztWas: { de: "{p} {v} ({z}): {r}", en: "{p} {v} ({z}): {r}" }
});

const VERBEN = `machen|mache,machst,macht,machen,macht,machen|machte,machtest,machte,machten,machtet,machten|gemacht|h|r
spielen|spiele,spielst,spielt,spielen,spielt,spielen|spielte,spieltest,spielte,spielten,spieltet,spielten|gespielt|h|r
lachen|lache,lachst,lacht,lachen,lacht,lachen|lachte,lachtest,lachte,lachten,lachtet,lachten|gelacht|h|r
kaufen|kaufe,kaufst,kauft,kaufen,kauft,kaufen|kaufte,kauftest,kaufte,kauften,kauftet,kauften|gekauft|h|r
lernen|lerne,lernst,lernt,lernen,lernt,lernen|lernte,lerntest,lernte,lernten,lerntet,lernten|gelernt|h|r
sagen|sage,sagst,sagt,sagen,sagt,sagen|sagte,sagtest,sagte,sagten,sagtet,sagten|gesagt|h|r
kochen|koche,kochst,kocht,kochen,kocht,kochen|kochte,kochtest,kochte,kochten,kochtet,kochten|gekocht|h|r
wohnen|wohne,wohnst,wohnt,wohnen,wohnt,wohnen|wohnte,wohntest,wohnte,wohnten,wohntet,wohnten|gewohnt|h|r
hören|höre,hörst,hört,hören,hört,hören|hörte,hörtest,hörte,hörten,hörtet,hörten|gehört|h|r
fragen|frage,fragst,fragt,fragen,fragt,fragen|fragte,fragtest,fragte,fragten,fragtet,fragten|gefragt|h|r
malen|male,malst,malt,malen,malt,malen|malte,maltest,malte,malten,maltet,malten|gemalt|h|r
tanzen|tanze,tanzt,tanzt,tanzen,tanzt,tanzen|tanzte,tanztest,tanzte,tanzten,tanztet,tanzten|getanzt|h|r
arbeiten|arbeite,arbeitest,arbeitet,arbeiten,arbeitet,arbeiten|arbeitete,arbeitetest,arbeitete,arbeiteten,arbeitetet,arbeiteten|gearbeitet|h|r
wandern|wandere/wandre,wanderst,wandert,wandern,wandert,wandern|wanderte,wandertest,wanderte,wanderten,wandertet,wanderten|gewandert|s|r
sein|bin,bist,ist,sind,seid,sind|war,warst,war,waren,wart,waren|gewesen|s|u
haben|habe,hast,hat,haben,habt,haben|hatte,hattest,hatte,hatten,hattet,hatten|gehabt|h|u
gehen|gehe,gehst,geht,gehen,geht,gehen|ging,gingst,ging,gingen,gingt,gingen|gegangen|s|u
kommen|komme,kommst,kommt,kommen,kommt,kommen|kam,kamst,kam,kamen,kamt,kamen|gekommen|s|u
fahren|fahre,fährst,fährt,fahren,fahrt,fahren|fuhr,fuhrst,fuhr,fuhren,fuhrt,fuhren|gefahren|s|u
essen|esse,isst,isst,essen,esst,essen|aß,aßest,aß,aßen,aßt,aßen|gegessen|h|u
lesen|lese,liest,liest,lesen,lest,lesen|las,lasest/last,las,lasen,last,lasen|gelesen|h|u
schreiben|schreibe,schreibst,schreibt,schreiben,schreibt,schreiben|schrieb,schriebst,schrieb,schrieben,schriebt,schrieben|geschrieben|h|u
finden|finde,findest,findet,finden,findet,finden|fand,fandest/fandst,fand,fanden,fandet,fanden|gefunden|h|u
sehen|sehe,siehst,sieht,sehen,seht,sehen|sah,sahst,sah,sahen,saht,sahen|gesehen|h|u
laufen|laufe,läufst,läuft,laufen,lauft,laufen|lief,liefst,lief,liefen,lieft,liefen|gelaufen|s|u
trinken|trinke,trinkst,trinkt,trinken,trinkt,trinken|trank,trankst,trank,tranken,trankt,tranken|getrunken|h|u
sprechen|spreche,sprichst,spricht,sprechen,sprecht,sprechen|sprach,sprachst,sprach,sprachen,spracht,sprachen|gesprochen|h|u
nehmen|nehme,nimmst,nimmt,nehmen,nehmt,nehmen|nahm,nahmst,nahm,nahmen,nahmt,nahmen|genommen|h|u
geben|gebe,gibst,gibt,geben,gebt,geben|gab,gabst,gab,gaben,gabt,gaben|gegeben|h|u
bleiben|bleibe,bleibst,bleibt,bleiben,bleibt,bleiben|blieb,bliebst,blieb,blieben,bliebt,blieben|geblieben|s|u
schlafen|schlafe,schläfst,schläft,schlafen,schlaft,schlafen|schlief,schliefst,schlief,schliefen,schlieft,schliefen|geschlafen|h|u
helfen|helfe,hilfst,hilft,helfen,helft,helfen|half,halfst,half,halfen,halft,halfen|geholfen|h|u
fliegen|fliege,fliegst,fliegt,fliegen,fliegt,fliegen|flog,flogst,flog,flogen,flogt,flogen|geflogen|s|u
singen|singe,singst,singt,singen,singt,singen|sang,sangst,sang,sangen,sangt,sangen|gesungen|h|u
denken|denke,denkst,denkt,denken,denkt,denken|dachte,dachtest,dachte,dachten,dachtet,dachten|gedacht|h|u
bringen|bringe,bringst,bringt,bringen,bringt,bringen|brachte,brachtest,brachte,brachten,brachtet,brachten|gebracht|h|u
wissen|weiß,weißt,weiß,wissen,wisst,wissen|wusste,wusstest,wusste,wussten,wusstet,wussten|gewusst|h|u
werfen|werfe,wirfst,wirft,werfen,werft,werfen|warf,warfst,warf,warfen,warft,warfen|geworfen|h|u
fallen|falle,fällst,fällt,fallen,fallt,fallen|fiel,fielst,fiel,fielen,fielt,fielen|gefallen|s|u`.split("\n").map((l) => { const p = l.split("|"); return { inf: p[0], pr: p[1].split(","), pt: p[2].split(","), p2: p[3], aux: p[4], g: p[5] }; });

const HAB = { pr: "habe,hast,hat,haben,habt,haben".split(","), pt: "hatte,hattest,hatte,hatten,hattet,hatten".split(",") };
const SEI = { pr: "bin,bist,ist,sind,seid,sind".split(","), pt: "war,warst,war,waren,wart,waren".split(",") };
const WER = "werde,wirst,wird,werden,werdet,werden".split(",");
const PERS = ["ich", "du", "er/sie/es", "wir", "ihr", "sie (Pl.)"];
const PRON = [["ich"], ["du"], ["er", "sie", "es", "er/sie/es", "man"], ["wir"], ["ihr"], ["sie"]];

// Zeiten: id, Name, Merkhilfe, Form(verb, person) → Liste richtiger Formen
const alle = (v) => v.split("/");
const ZEITEN = [
  { id: "pr", n: L2("Präsens", "Present"), h: L2("jetzt, gerade", "now"), f: (v, p) => alle(v.pr[p]) },
  { id: "pt", n: L2("Präteritum", "Simple past"), h: L2("erzählte Vergangenheit", "narrated past"), f: (v, p) => alle(v.pt[p]) },
  { id: "pf", n: L2("Perfekt", "Present perfect"), h: L2("haben/sein + Partizip II", "haben/sein + past participle"), f: (v, p) => [(v.aux === "s" ? SEI : HAB).pr[p] + " " + v.p2] },
  { id: "pq", n: L2("Plusquamperfekt", "Past perfect"), h: L2("hatte/war + Partizip II", "hatte/war + past participle"), f: (v, p) => [(v.aux === "s" ? SEI : HAB).pt[p] + " " + v.p2] },
  { id: "f1", n: L2("Futur I", "Future I"), h: L2("werden + Infinitiv", "werden + infinitive"), f: (v, p) => [WER[p] + " " + v.inf] },
  { id: "f2", n: L2("Futur II", "Future II"), h: L2("werden + Partizip II + haben/sein", "werden + past participle + haben/sein"), f: (v, p) => [WER[p] + " " + v.p2 + " " + (v.aux === "s" ? "sein" : "haben")] }
];
const STUFE = [
  { z: ["pr", "pt", "pf", "f1"], n: 5, mix: true, pool: (v) => v.g === "r" || ["sein", "haben", "gehen", "kommen"].includes(v.inf), hilfe: true },
  { z: ["pr", "pt", "pf", "pq", "f1"], n: 5, mix: true, pool: () => true, hilfe: true },
  { z: ["pr", "pt", "pf", "pq", "f1", "f2"], n: 4, mix: false, pool: (v) => v.g === "u", hilfe: false }
];

const glatt = (s) => String(s || "").toLowerCase().replace(/[.,!]/g, " ").replace(/\s+/g, " ").trim();
// Eingabe prüfen: Pronomen vorne darf stehen
function stimmt(ein, soll, p) {
  let a = glatt(ein); if (!a) return false;
  for (const pr of PRON[p].slice().sort((x, y) => y.length - x.length)) if (a.startsWith(pr + " ")) { a = a.slice(pr.length + 1); break; }
  return soll.some((s) => glatt(s) === a);
}
const zeit = (id) => ZEITEN.find((z) => z.id === id);

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { v: {}, ph: "ask" }), shown = s.ph === "shown", st = STUFE[a.lvl];
    let h = '<table class="le-zt"><thead><tr><th>' + t("ztVerb") + "</th>" + a.zeiten.map((id) => { const z = zeit(id); return "<th>" + esc(tl(z.n)) + (st.hilfe ? "<small>" + esc(tl(z.h)) + "</small>" : "") + "</th>"; }).join("") + "</tr></thead><tbody>";
    a.zeilen.forEach((r, ri) => {
      const v = VERBEN[r.v];
      h += "<tr><th><b>" + esc(PERS[r.p]) + "</b> · " + esc(v.inf) + "</th>" + a.zeiten.map((id, ci) => {
        const soll = zeit(id).f(v, r.p), k = ri + ":" + ci;
        if (id === r.gib) return '<td class="le-ztgiv">' + esc(soll[0]) + "</td>";
        if (!shown) return '<td><input data-zt="' + k + '" value="' + esc(s.v[k] || "") + '" autocomplete="off" spellcheck="false"></td>';
        const ok = stimmt(s.v[k], soll, r.p);
        return '<td class="' + (ok ? "le-ztok" : "le-ztno") + '">' + (ok ? esc(s.v[k]) : (s.v[k] ? "<s>" + esc(s.v[k]) + "</s> " : "") + "<b>" + esc(soll[0]) + "</b>") + "</td>";
      }).join("") + "</tr>";
    });
    h += "</tbody></table>";
    L.body(L.gHead() + '<p class="le-dim">' + t(st.hilfe ? "ztHow" : "ztHowS") + "</p>" + '<div class="le-ztwrap">' + h + "</div>" +
      (shown ? '<p class="le-ztres"><b>' + esc(t("ztRes").replace("{r}", a.richtig).replace("{n}", a.felder)) + "</b></p>" : "") +
      '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-ztend="1">' + t("msNext") + " ↵</button>" : '<button class="le-pri le-vgo" data-ztchk="1">' + t("msCheck") + "</button>") + "</div>");
    if (!shown) { const f = s.fokus ? L.root.querySelector('[data-zt="' + s.fokus + '"]') : L.root.querySelector("[data-zt]"); if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (e) { } }, 0); }
  },
  check(L, a) {
    const s = a.s; if (s.ph !== "ask") return; let r = 0, n = 0;
    a.zeilen.forEach((z, ri) => a.zeiten.forEach((id, ci) => { if (id === z.gib) return; n++; if (stimmt(s.v[ri + ":" + ci], zeit(id).f(VERBEN[z.v], z.p), z.p)) r++; }));
    a.richtig = r; a.felder = n; a.pts = Math.round(10 * r / Math.max(1, n)); s.ph = "shown"; this.render(L, a);
  },
  click(L, e) {
    const a = L.q.list[0]; if (!a.s) return false;
    if (e.target.closest("[data-ztchk]")) { this.check(L, a); return true; }
    if (e.target.closest("[data-ztend]")) { L.gEnd(a.pts, { r: a.richtig }); return true; }
    return false;
  },
  input(L, e) { const k = e.target.getAttribute && e.target.getAttribute("data-zt"); if (!k) return false; const a = L.q.list[0]; a.s.v[k] = e.target.value; a.s.fokus = k; return true; },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code !== "Enter" && e.code !== "NumpadEnter") return false;
    if (s.ph === "shown") { L.gEnd(a.pts, { r: a.richtig }); return true; }
    const all = [...L.root.querySelectorAll("[data-zt]")], i = all.indexOf(document.activeElement);
    if (i >= 0 && i < all.length - 1) { all[i + 1].focus(); s.fokus = all[i + 1].getAttribute("data-zt"); } else this.check(L, a);
    return true;
  },
  review(L, q) {
    const a = q.list[0], wr = [];
    a.zeilen.forEach((z, ri) => a.zeiten.forEach((id, ci) => { if (id === z.gib) return; const soll = zeit(id).f(VERBEN[z.v], z.p); if (!stimmt(a.s.v[ri + ":" + ci], soll, z.p)) wr.push(t("ztWas").replace("{p}", PERS[z.p]).replace("{v}", VERBEN[z.v].inf).replace("{z}", tl(zeit(id).n)).replace("{r}", soll[0])); }));
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(x) + "</span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const ZEITEN_TABELLE = minispiel({
  id: "zeiten-tabelle", name: L2("Zeiten-Tabelle", "Tense table"), klasse: 5, stufe: null, spiel: SPIEL,
  info: L2("Verben in Präsens, Präteritum, Perfekt, Plusquamperfekt und Futur in eine Tabelle eintragen.", "Fill German verbs into a table of tenses: present, past, perfect, past perfect and future."),
  regeln: L2("Jede Zeile ist ein Verb mit Person, jede Spalte eine Zeit. Eine Form pro Zeile ist vorgegeben, die anderen Felder füllst du aus. Leicht: 4 Zeiten, jede Zeile ist in einer anderen Zeit vorgegeben, mit Merkhilfen. Mittel: 5 Zeiten (mit Plusquamperfekt), gemischte Verben. Schwer: 6 Zeiten (mit Futur II), nur unregelmäßige Verben, alles im Präsens vorgegeben, ohne Merkhilfen. Jedes richtige Feld zählt, das Pronomen darfst du weglassen.",
    "Each row is a verb with a person, each column a tense. One form per row is given, you fill in the other boxes. Easy: 4 tenses, each row is given in a different tense, with hints. Medium: 5 tenses (with past perfect), mixed verbs. Hard: 6 tenses (with future II), only irregular verbs, everything given in the present tense, no hints. Every correct box counts, you may leave out the pronoun."),
  stufen: stufen(L2("4 Zeiten, jede Zeile in einer anderen Zeit vorgegeben, mit Merkhilfen", "4 tenses, each row given in a different tense, with hints"), L2("5 Zeiten mit Plusquamperfekt, gemischte Verben", "5 tenses with past perfect, mixed verbs"), L2("6 Zeiten mit Futur II, unregelmäßige Verben, alles im Präsens vorgegeben", "6 tenses with future II, irregular verbs, all given in the present")),
  erzeugen(R, opt) {
    const lv = (opt && opt.lvl) | 0, st = STUFE[lv] || STUFE[0];
    const vs = shuffle(VERBEN.map((v, i) => i).filter((i) => st.pool(VERBEN[i])), R).slice(0, st.n);
    let gib = st.mix ? shuffle(st.z.slice(), R) : []; while (gib.length < st.n) gib = gib.concat(shuffle(st.z.slice(), R));   // Leicht/Mittel: jede Zeile eine andere vorgegebene Zeit
    const pers = shuffle([0, 1, 2, 3, 4, 5], R);
    return [{ art: "spiel", lvl: lv, zeiten: st.z, zeilen: vs.map((v, i) => ({ v: v, p: pers[i % 6], gib: st.mix ? gib[i] : "pr" })) }];
  }
});
