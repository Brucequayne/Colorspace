// ===== faecher/fehler.js · Fehler-Detektiv Deutsch und Englisch (seit v0.22) =====
// 5 Sätze, in jedem steckt genau ein Fehler. Fehlerwort anklicken (1 Punkt) und richtig hinschreiben (+1 Punkt) → max. 10 Punkte.
// Satz-Format: Stufe|Text, Fehler als {falsch|richtig}. Groß-/Kleinschreibung zählt bei der Verbesserung.
import { L2, t, tl, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  feHow: { de: "Klick in jedem Satz auf das falsche Wort und schreib es richtig in das Feld. Dann „Prüfen“.", en: "In each sentence click the wrong word and type it correctly in the box. Then “Check”." },
  feFound: { de: "gefunden", en: "found" }, feFix: { de: "verbessert", en: "corrected" }, feWas: { de: "Fehler: {w} → {r}", en: "Mistake: {w} → {r}" }, feDone: { de: "Ergebnis ↵", en: "Result ↵" }
});

const DE = `
1|Am Wochenende fahren wir mit dem {auto|Auto} zu Oma.
1|Mein {bruder|Bruder} spielt jeden Tag Fußball.
1|Die Katze schläft auf dem warmen {sofa|Sofa}.
1|Im Sommer gehen wir oft ins {schwimmbad|Schwimmbad}.
1|{heute|Heute} scheint die Sonne den ganzen Tag.
1|Lena isst zum Frühstück ein {brötchen|Brötchen} mit Honig.
1|Der Hund bellt laut, wenn es an der {tür|Tür} klingelt.
1|Wir haben in Mathe eine schwere {aufgabe|Aufgabe} bekommen.
1|Ich wünsche mir zum Geburtstag ein neues {Fahrad|Fahrrad}.
1|Mein Vater trinkt morgens immer einen {Kafee|Kaffee}.
1|Im Herbst fallen die bunten Blätter von den {Beumen|Bäumen}.
1|Die Kinder spielen fröhlich auf dem {schulhof|Schulhof}.
1|Mia hat heute ihr Heft {fergessen|vergessen}.
1|Nach der Schule mache ich meine {hausaufgaben|Hausaufgaben}.
1|Der Lehrer schreibt das Datum an die {tafel|Tafel}.
1|Am Abend lese ich gern ein spannendes {buch|Buch}.
1|Unsere Klasse fährt im Mai in den {zoo|Zoo}.
1|Opa erzählt uns {imer|immer} lustige Geschichten.
1|Im Winter bauen wir einen großen {Schneeman|Schneemann}.
1|Die Sonne geht im {osten|Osten} auf.
1|Paul hat einen kleinen {hamster|Hamster} als Haustier.
1|Meine Schwester kann schon sehr schnell {schwimen|schwimmen}.
1|Ein Jahr hat zwölf {monate|Monate}.
1|Der Bäcker backt jeden Morgen frisches {brot|Brot}.
1|Im Garten wachsen rote {tomaten|Tomaten}.
2|Ich hoffe, {das|dass} morgen die Sonne scheint.
2|{Dass|Das} Fahrrad gehört meinem Bruder.
2|Weißt du, {das|dass} Wale Säugetiere sind?
2|Das Buch, {dass|das} auf dem Tisch liegt, ist neu.
2|Wir {spilen|spielen} nach der Schule Basketball.
2|Mein Onkel hat {fiele|viele} Bücher im Regal.
2|Der {Fus|Fuß} tut mir nach dem Spiel weh.
2|Die Suppe ist noch sehr {heis|heiß}.
2|Draußen ist es {nas|nass} und kalt.
2|Der Ball rollte über die {Strase|Straße}.
2|Im Herbst {fligen|fliegen} viele Vögel nach Süden.
2|Ich {wolte|wollte} eigentlich ins Kino gehen.
2|Wir {müßen|müssen} heute früh aufstehen.
2|Der Zug fährt um acht {Ur|Uhr} ab.
2|Ich {neme|nehme} jeden Morgen den Bus zur Schule.
2|Auf der Weide steht eine braune {Ku|Kuh}.
2|Der Film war wirklich {spanend|spannend}.
2|Tim hat beim Wettlauf {gewonen|gewonnen}.
2|Ich glaube, {das|dass} du recht hast.
2|Meine Oma {wont|wohnt} in einem kleinen Dorf.
2|Im Kino {sasen|saßen} wir ganz vorne.
2|Der Hund {frist|frisst} gerne Knochen.
2|Am Himmel {zihen|ziehen} dunkle Wolken auf.
2|Er {lies|ließ} seinen Schirm im Bus liegen.
2|Das {Zimer|Zimmer} meiner Schwester ist sehr ordentlich.
3|Wir warten {seid|seit} einer halben Stunde auf den Bus.
3|Ihr {seit|seid} heute aber früh in der Schule!
3|Nach den Ferien treffen wir uns {wider|wieder} im Park.
3|Der Zug kam nach langer Fahrt {entlich|endlich} am Bahnhof an.
3|Das Konzert war {eigendlich|eigentlich} viel zu kurz.
3|Die {Leufer|Läufer} starteten pünktlich um zehn Uhr.
3|In den {Heusern|Häusern} brannte noch Licht.
3|Unsere {Nachtbarn|Nachbarn} haben einen großen Garten.
3|Wir haben im Urlaub ein altes {Schlos|Schloss} besichtigt.
3|Die {Bibliotek|Bibliothek} hat heute geschlossen.
3|Im Chemieunterricht machen wir ein spannendes {Experimänt|Experiment}.
3|Der Wanderweg war {schmahl|schmal} und steil.
3|Das {Ergebniss|Ergebnis} der Klassenarbeit war gut.
3|Gestern {gieng|ging} ich mit meiner Mutter einkaufen.
3|Der Hund {rante|rannte} quer über die Wiese.
3|Der Sturm hat den alten Baum {umgeworffen|umgeworfen}.
3|Ich habe mich über dein Geschenk sehr {gefreud|gefreut}.
3|Die Zwillinge sehen sich zum {verwechseln|Verwechseln} ähnlich.
3|Beim {lesen|Lesen} vergesse ich oft die Zeit.
3|Der Kuchen {schmekt|schmeckt} wirklich lecker.
3|Die {Mannschafft|Mannschaft} hat das Spiel knapp verloren.
3|Er hat sich beim Sport am Knie {verletz|verletzt}.
3|Der {Rytmus|Rhythmus} des Liedes ist ziemlich schnell.
3|Unser {Lerer|Lehrer} erklärt alles sehr geduldig.
3|Am {wochenende|Wochenende} besuchen wir unsere Verwandten.
`;
const EN = `
1|My {freind|friend} lives next door.
1|Yesterday {i|I} played football with my dad.
1|We have English on {monday|Monday}.
1|She has two {cat|cats} and a dog.
1|I eat {a|an} apple every morning.
1|My sister is {an|a} good swimmer.
1|There are seven days in a {weak|week}.
1|My favourite colour is {bleu|blue}.
1|We go to {scool|school} by bus.
1|The {wether|weather} is very nice today.
1|My mum works in a {hospitel|hospital}.
1|I {lik|like} pizza and chips.
1|The children are playing in the {gardn|garden}.
1|Can you open the {windo|window}, please?
1|My birthday is in {july|July}.
1|There is {a|an} elephant at the zoo.
1|I have got three {sister|sisters}.
1|Please close the {dor|door}.
1|We live in a big {hous|house}.
1|My dad speaks {english|English} and German.
1|Thank you {verry|very} much!
1|My brother is ten years {olt|old}.
1|I like to {reed|read} comics.
1|Our teacher is very {nise|nice}.
1|My {frend|friend} Tom has a red bike.
2|My brother {play|plays} football every Saturday.
2|She {go|goes} to school by bike.
2|They {was|were} at the cinema yesterday.
2|{Do|Does} your sister like horses?
2|How {much|many} apples do you want?
2|There are three {childs|children} in the garden.
2|I saw two {mouses|mice} in the kitchen.
2|The students forgot {there|their} books.
2|He {don't|doesn't} like spinach.
2|We {goed|went} to London last summer.
2|My parents {is|are} at work.
2|My cat {catch|catches} mice at night.
2|Tom {have|has} a new computer.
2|I {buyed|bought} a new T-shirt yesterday.
2|She can {swims|swim} very fast.
2|How {many|much} milk is in the fridge?
2|I have two {foots|feet}.
2|Yesterday we {play|played} in the park.
2|Where {is|are} my shoes?
2|We {eated|ate} pizza for dinner.
2|My grandma {watchs|watches} TV every evening.
2|There {is|are} many books on the shelf.
2|Last week I {see|saw} a funny film.
2|The {mans|men} are working on the roof.
2|She {studys|studies} English and French.
3|The dog is wagging {it's|its} tail.
3|{Your|You're} my best friend.
3|This bag is {to|too} heavy for me.
3|My brother is taller {then|than} me.
3|{Their|They're} going to the beach tomorrow.
3|This is the {goodest|best} cake I have ever eaten.
3|She is {runing|running} to the bus stop.
3|I can't find my keys {anywere|anywhere}.
3|I have {saw|seen} this film twice.
3|He {writed|wrote} a letter to his grandma.
3|The museum is {to|too} far to walk.
3|{Its|It's} raining again today.
3|Is this {you're|your} jacket?
3|Yesterday was {hoter|hotter} than today.
3|My sister is {swiming|swimming} in the lake.
3|Elephants are {biger|bigger} than horses.
3|We {was|were} very tired after the trip.
3|Did you {went|go} to the party?
3|I haven't finished my homework {jet|yet}.
3|The {beautifull|beautiful} castle is on a hill.
3|{There|They're} playing football in the rain.
3|I usually get up {erly|early} on Mondays.
3|They {maked|made} a cake for their mum.
3|Can you help me, {pleese|please}?
3|She {knowed|knew} the answer.
`;

const WORT = /\{([^|}]+)\|([^}]+)\}|[A-Za-zÄÖÜäöüßÀ-ÿ'’]+|\s+|[^\sA-Za-zÄÖÜäöüßÀ-ÿ'’{]+/g;
// Satz in Teile: { w: Wort, f: true (Fehler), r: richtig } bzw. { s: Leerraum/Satzzeichen }
function teile(txt) {
  const out = []; let m; WORT.lastIndex = 0;
  while ((m = WORT.exec(txt))) { if (m[1]) out.push({ w: m[1], f: true, r: m[2] }); else if (/^[A-Za-zÄÖÜäöüßÀ-ÿ'’]+$/.test(m[0])) out.push({ w: m[0] }); else out.push({ s: m[0] }); }
  return out;
}
function liste(raw) { return raw.trim().split("\n").map((l) => { const i = l.indexOf("|"); return { lvl: +l.slice(0, i), txt: l.slice(i + 1) }; }); }
const norm = (s) => String(s).trim().replace(/[’`´]/g, "'").replace(/[.,!?;:]+$/, "");

function spiel() {
  return {
    render(L, a) {
      const s = a.s || (a.s = { sel: a.saetze.map(() => -1), fix: a.saetze.map(() => ""), ph: "ask" }), shown = s.ph === "shown";
      const satz = (T, si) => '<div class="le-fesatz' + (shown ? (a.erg[si].p === 2 ? " le-vg" : a.erg[si].p ? " le-vm" : " le-vb") : "") + '"><i>' + (si + 1) + "</i><p>" + T.map((x, wi) => {
        if (x.s != null) return esc(x.s);
        if (s.sel[si] === wi && !shown) return '<input class="le-fein" data-fi="' + si + '" value="' + esc(s.fix[si]) + '" size="' + Math.max(5, x.w.length + 2) + '" autocomplete="off" spellcheck="false">';
        const cls = shown ? (x.f ? " le-fef" : s.sel[si] === wi ? " le-fex" : "") : "";
        const lab = shown && x.f ? '<s>' + esc(x.w) + "</s> <b>" + esc(x.r) + "</b>" + (s.sel[si] === wi && !a.erg[si].ok ? " <em>(" + esc(s.fix[si] || "?") + ")</em>" : "") : shown && s.sel[si] === wi ? esc(x.w) + " <em>→ " + esc(s.fix[si] || "?") + "</em>" : esc(x.w);
        return '<button class="le-few' + cls + '" data-fw="' + si + ":" + wi + '"' + (shown ? " disabled" : "") + ">" + lab + "</button>";
      }).join("") + "</p>" + (shown ? "<small>" + (a.erg[si].found ? "✓ " + t("feFound") : "✗ " + t("feFound")) + " · " + (a.erg[si].ok ? "✓ " + t("feFix") : "✗ " + t("feFix")) + "</small>" : "") + "</div>";
      L.body(L.gHead() + '<p class="le-dim">' + t("feHow") + '</p><div class="le-fe">' + a.saetze.map(satz).join("") + "</div>" +
        '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-fend="1">' + t("feDone") + "</button>" : '<button class="le-pri le-vgo" data-fchk="1">' + t("msCheck") + " ↵</button>") + "</div>");
      const ip = L.root.querySelector(".le-fein:focus") || (s.focus != null ? L.root.querySelector('[data-fi="' + s.focus + '"]') : null);
      if (ip && !shown) setTimeout(() => { ip.focus(); const n = ip.value.length; try { ip.setSelectionRange(n, n); } catch (e) { } }, 0);
    },
    check(L, a) {
      const s = a.s; if (s.ph !== "ask") return; let pts = 0;
      a.erg = a.saetze.map((T, si) => { const fi = T.findIndex((x) => x.f), found = s.sel[si] === fi, ok = found && norm(s.fix[si]) === norm(T[fi].r); const p = (found ? 1 : 0) + (ok ? 1 : 0); pts += p; return { found: found, ok: ok, p: p }; });
      a.pts = pts; s.ph = "shown"; this.render(L, a);
    },
    click(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (e.target.closest("[data-fchk]")) { this.check(L, a); return true; }
      if (e.target.closest("[data-fend]")) { L.gEnd(a.pts, {}); return true; }
      const w = e.target.closest("[data-fw]"); if (w && s.ph === "ask") { const [si, wi] = w.getAttribute("data-fw").split(":").map(Number); s.sel[si] = wi; s.fix[si] = a.saetze[si][wi].w; s.focus = si; this.render(L, a); return true; }
      return false;
    },
    input(L, e) { const a = L.q.list[0]; if (e.target.hasAttribute("data-fi")) { a.s.fix[+e.target.getAttribute("data-fi")] = e.target.value; return true; } return false; },
    key(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "ask") this.check(L, a); else L.gEnd(a.pts, {}); return true; }
      return false;
    },
    review(L, q) {
      const a = q.list[0], wr = a.saetze.map((T, i) => [T, a.erg[i]]).filter((x) => x[1].p < 2);
      return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => { const f = x[0].find((y) => y.f); return "<span>" + esc(t("feWas").replace("{w}", f.w).replace("{r}", f.r)) + "</span>"; }).join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
    }
  };
}

function thema(id, name, raw, info, regeln, S) {
  const L0 = liste(raw);
  return minispiel({ id: id, name: name, stufen: S, spiel: spiel(), info: info, regeln: regeln,
    erzeugen(R, opt) { const lv = ((opt && opt.lvl) | 0) + 1; return [{ art: "spiel", saetze: shuffle(L0.filter((x) => x.lvl === lv), R).slice(0, 5).map((x) => teile(x.txt)) }]; } });
}
export const FEHLER_DE = thema("fehler-detektiv", L2("Fehler-Detektiv", "Mistake detective"), DE,
  L2("5 Sätze mit je einem Rechtschreibfehler: finden und verbessern.", "5 German sentences with one spelling mistake each: find and correct it."),
  L2("In jedem der 5 Sätze steckt genau ein Fehler. Klick das falsche Wort an (1 Punkt) und schreib es richtig (noch 1 Punkt). Groß- und Kleinschreibung zählt!", "Each of the 5 sentences has exactly one mistake. Click the wrong word (1 point) and write it correctly (1 more point). Capital letters count!"),
  stufen(L2("Groß- und Kleinschreibung, einfache Wörter", "Capital letters, simple words"), L2("das/dass, ie, ss/ß, Dehnungs-h, doppelte Mitlaute", "das/dass, ie, ss/ß, lengthening h, double consonants"), L2("seit/seid, wieder, end/ent, äu/eu, schwierige Wörter", "seit/seid, wieder, end/ent, äu/eu, tricky words")));
export const FEHLER_EN = thema("mistake-detective", L2("Fehler-Detektiv (Englisch)", "Mistake detective"), EN,
  L2("5 englische Sätze mit je einem Fehler: finden und verbessern.", "5 sentences with one mistake each: find and correct it."),
  L2("In jedem der 5 englischen Sätze steckt genau ein Fehler. Klick das falsche Wort an (1 Punkt) und schreib es richtig (noch 1 Punkt). Groß- und Kleinschreibung zählt!", "Each of the 5 sentences has exactly one mistake. Click the wrong word (1 point) and write it correctly (1 more point). Capital letters count!"),
  stufen(L2("Rechtschreibung, I, Wochentage, a/an, Mehrzahl", "Spelling, I, days, a/an, plurals"), L2("he/she/it mit -s, was/were, do/does, much/many, Vergangenheit", "he/she/it -s, was/were, do/does, much/many, past tense"), L2("its/it's, your/you're, to/too, then/than, Steigerung", "its/it's, your/you're, to/too, then/than, comparatives")));
