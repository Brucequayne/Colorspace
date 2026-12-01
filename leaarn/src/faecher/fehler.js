// ===== faecher/fehler.js · Fehler-Detektiv Deutsch und Englisch (seit v0.22) =====
// Je Fehler: Wort anklicken (1 Punkt) und richtig hinschreiben (+1 Punkt), Summe auf 0–10 umgerechnet.
// Satz-Format: Stufe|Text, Fehler als {falsch|richtig} oder {falsch|richtig|Art} (Art: Z Satzzeichen, G Groß/klein, R Rechtschreibung, F Formulierung, T Zeitform).
// Stufen im Text: 1, 2, 3 (Einzelsätze), M und S (Deutsch seit v0.28: längere Sätze und Textausschnitte mit mehreren Fehlern). Groß-/Kleinschreibung zählt.
import { L2, t, tl, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  feHow: { de: "Klick in jedem Satz auf das falsche Wort und schreib es richtig in das Feld. Dann „Prüfen“.", en: "In each sentence click the wrong word and type it correctly in the box. Then “Check”." },
  feFound: { de: "gefunden", en: "found" }, feHowN: { de: "Klick die falschen Wörter an und schreib sie richtig. Fehlt ein Komma oder ist ein Satzzeichen falsch, klick das Wort davor an und verbessere es mit Satzzeichen. Dann „Prüfen“.", en: "Click the wrong words and correct them. If a comma is missing or a punctuation mark is wrong, click the word before it and fix it including the punctuation. Then “Check”." },
  feNErr: { de: "{n} Fehler", en: "{n} mistakes" }, fe1Err: { de: "1 Fehler", en: "1 mistake" }, feMarked: { de: "{k} von {n} markiert", en: "{k} of {n} marked" }, feScore: { de: "{p} von {m} Punkten", en: "{p} of {m} points" }, feFix: { de: "verbessert", en: "corrected" }, feWas: { de: "Fehler: {w} → {r}", en: "Mistake: {w} → {r}" }, feDone: { de: "Ergebnis ↵", en: "Result ↵" }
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
M|Als wir gestern Abend nach Hause {kommen|kamen|T}, war die Haustür schon {abgeschloßen|abgeschlossen|R}.
M|Meine Freundin Sarah ist zwei Jahre älter {wie|als|F} ich, aber trotzdem gehen wir in dieselbe Klasse.
M|Ich {glaube|glaube,|Z} dass wir das Spiel am Samstag gegen die Mannschaft aus dem Nachbardorf gewinnen werden.
M|Unser Nachbar, {wo|der|F} immer so freundlich grüßt, hat seit gestern einen kleinen Hund.
M|Letzten Sommer {fahren|fuhren|T} wir mit dem Zug an die {ostsee|Ostsee|G}. Das Wasser war kalt, aber wir sind trotzdem jeden Tag geschwommen.
M|Kannst du mir bitte {sagen|sagen,|Z} wann der nächste Bus zum Bahnhof {färt|fährt|R}?
M|Der Film war so {Spannend|spannend|G}, dass ich mich die ganze Zeit kaum getraut habe, Popcorn zu essen.
M|Nach dem Essen {gehen|gingen|T} alle in den Garten. Dort spielten wir Fußball, bis es {Dunkel|dunkel|G} wurde.
M|Ich weiß noch nicht, {wenn|ob|F} meine Eltern mir das neue Handy erlauben. Ich frage sie heute {abend|Abend|G}.
M|Wir {haben|sind|T} gestern lange durch die Altstadt gelaufen und haben am Ende noch ein Eis gegessen.
M|Die Lehrerin erklärte {uns|uns,|Z} dass der Test auf nächste {woche|Woche|G} verschoben wird.
M|Mein Opa erzählt oft von früher. Als er jung {ist|war|T}, gab es noch keine {Händys|Handys|R}. Zum Telefonieren musste er zur Telefonzelle gehen.
M|Heute {morgen|Morgen|G} habe ich den Bus {verpast|verpasst|R}, weil mein Wecker nicht geklingelt hat.
M|Wohin fährst du in den {Ferien.|Ferien?|Z} Ich fahre mit meiner Familie nach {spanien|Spanien|G}.
M|Nachdem wir den Kuchen {gebackt|gebacken|R} hatten, durfte jeder in der Klasse ein Stück probieren.
M|Das ist der {einzigste|einzige|F} Weg, auf dem wir noch rechtzeitig zum Bahnhof kommen.
M|Morgen {schrieben|schreiben|T} wir eine Englischarbeit, deshalb lerne ich heute noch die {Vokabelen|Vokabeln|R}.
M|Er fragte {mich|mich,|Z} ob ich am {wochenende|Wochenende|G} mit ins Kino komme.
M|{gestern|Gestern|G} hat mein kleiner Bruder zum ersten Mal ganz allein sein Zimmer {aufgereumt|aufgeräumt|R}.
M|Vor zwei Jahren {zieht|zog|T} unsere Familie von Hamburg nach München. Am Anfang vermisste ich meine alten {freunde|Freunde|G} sehr.
M|Die Kinder, die im Park {spielten|spielten,|Z} hatten sichtlich viel {spass|Spaß|R}.
M|Weißt {du|du,|Z} wo mein Schlüssel {liegt.|liegt?|Z} Ich habe schon überall gesucht.
S|Seit wir in der neuen Wohnung {wohnen|wohnen,|Z} habe ich endlich ein eigenes Zimmer. Letzte Woche {streichen|strichen|T} wir die Wände blau. Meine Mutter meint, dass es jetzt viel {gemühtlicher|gemütlicher|R} ist.
S|Ich bin mir nicht {sicher|sicher,|Z} ob wir die Aufgabe richtig verstanden haben. {Seid|Seit|R} Montag arbeiten wir in Gruppen. Bis Freitag sollen wir die {ergebnisse|Ergebnisse|G} vorstellen.
S|Als ich gestern vom {training|Training|G} nach Hause {komme|kam|T}, wartete mein Bruder schon vor der Tür. Er hatte {wider|wieder|R} seinen Schlüssel vergessen. Ich fragte {ihn|ihn,|Z} warum er nicht einfach geklingelt hatte.
S|Ihr {seit|seid|R} herzlich zu meiner Geburtstagsfeier eingeladen. Bringt bitte etwas zum {essen|Essen|G} mit. Wer nicht kommen {kann|kann,|Z} sagt mir bitte bis Freitag Bescheid.
S|Im Mittelalter {leben|lebten|T} die meisten Menschen auf dem Land. Nur wenige konnten lesen und schreiben. Die {Bauer|Bauern|F} mussten einen Teil ihrer {ernte|Ernte|G} an den Grundherrn abgeben.
S|Das Experiment hat {gezeigt|gezeigt,|Z} dass Wasser bei 100 Grad siedet. Wir {messten|maßen|R} die Temperatur alle zwei Minuten. Die Werte haben wir in eine {tabelle|Tabelle|G} eingetragen.
S|Mein Lieblingsbuch ist viel spannender {wie|als|F} der Film dazu. Es handelt von einem Mädchen, {dass|das|R} allein durch die {wüste|Wüste|G} reist. Am Ende findet sie ihren Vater wieder.
S|Gestern Abend {gibt|gab|T} es ein starkes Gewitter. Es blitzte und donnerte so {laut|laut,|Z} dass unser Hund unter das Sofa kroch. Zum Glück ist niemandem etwas {passirt|passiert|R}.
S|Liebe Oma, vielen Dank für das tolle {paket|Paket|G}! Die Kekse {schmeken|schmecken|R} wunderbar. Ich {hoffe|hoffe,|Z} dass wir uns in den Ferien bald wiedersehen.
S|Während der {pause|Pause|G} stritten sich zwei Jungen um den Ball. Die Aufsicht, die alles beobachtet {hatte|hatte,|Z} ging sofort dazwischen. Danach {vertragen|vertrugen|T} sich die beiden wieder.
S|Wenn ich groß {bin|bin,|Z} möchte ich Tierärztin werden. Schon als kleines Kind {kümmere|kümmerte|T} ich mich um verletzte Vögel. Mein {grösster|größter|R} Wunsch ist eine eigene Praxis.
S|Obwohl unsere Mannschaft gut {spielte|spielte,|Z} endete das Spiel unentschieden. Der Trainer war trotzdem {zufriden|zufrieden|R}. Nächste Woche {spielten|spielen|T} wir gegen den {tabellenersten|Tabellenersten|G}.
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

const WORT = /\{([^|}]*)\|([^}]+)\}|[A-Za-zÄÖÜäöüßÀ-ÿ'’]+|\s+|[^\sA-Za-zÄÖÜäöüßÀ-ÿ'’{]+/g;
const PUNKT = /^[.,!?;:]+$/;
// Text → Teile: Wörter (w), Fehler (w falsch, r richtig, k Art), Zwischenraum (s). an = Satzzeichen ans Wort hängen (seit v0.28 bei Mittel/Schwer,
// sonst würde ein Fehler-Wort mit Satzzeichen auffallen)
function teile(txt, an) {
  const out = []; let m; WORT.lastIndex = 0;
  while ((m = WORT.exec(txt))) {
    if (m[0][0] === "{") { const p = m[2].split("|"); out.push({ w: m[1], f: true, r: p[0], k: p[1] || "" }); }
    else if (/^[A-Za-zÄÖÜäöüßÀ-ÿ'’]+$/.test(m[0])) out.push({ w: m[0] });
    else if (an && PUNKT.test(m[0]) && out.length && out[out.length - 1].w != null) { const x = out[out.length - 1]; x.w += m[0]; if (x.f) x.r += m[0]; }
    else out.push({ s: m[0] });
  }
  return out;
}
function liste(raw) { return raw.trim().split("\n").map((l) => { const i = l.indexOf("|"); return { lvl: l.slice(0, i), txt: l.slice(i + 1) }; }); }
const glatt = (s) => String(s).trim().replace(/[’`´]/g, "'").replace(/\s+/g, " ");
// Verbesserung richtig? Gehört das Satzzeichen nicht zum Fehler, zählt es nicht mit (darf fehlen oder dastehen)
function stimmt(x, ein) {
  const a = glatt(ein), r = glatt(x.r), P = /[.,!?;:]+$/, pz = (v) => (v.match(P) || [""])[0];
  if (a === r) return true;
  return pz(x.w) === pz(x.r) && a.replace(P, "") === r.replace(P, "");
}
const ART = { Z: L2("Satzzeichen", "Punctuation"), G: L2("Groß/klein", "Capitals"), R: L2("Rechtschreibung", "Spelling"), F: L2("Formulierung", "Wording"), T: L2("Zeitform", "Tense") };

// Ein Eintrag = ein Satz oder Textausschnitt mit einem oder mehreren Fehlern. Je Fehler: gefunden 1 Punkt, verbessert noch 1 Punkt.
// Markieren: bei einem Fehler ersetzt ein neuer Klick die Markierung, bei mehreren Fehlern kann man so viele Wörter markieren, wie es Fehler gibt
// (darüber hinaus ersetzt der Klick die zuletzt markierte Stelle). × hebt eine Markierung auf. Punkte gesamt werden auf 0–10 umgerechnet.
function spiel() {
  const nF = (T) => T.filter((x) => x.f).length;
  return {
    render(L, a) {
      const s = a.s || (a.s = { sel: a.saetze.map(() => []), fix: a.saetze.map(() => ({})), ph: "ask" }), shown = s.ph === "shown";
      const satz = (T, si) => {
        const n = nF(T), E = shown ? a.erg[si] : null;
        return '<div class="le-fesatz' + (shown ? (E.p === E.max ? " le-vg" : E.p ? " le-vm" : " le-vb") : "") + (a.zahl ? " le-femulti" : "") + '"><i>' + (si + 1) + "</i><p>" + T.map((x, wi) => {
          if (x.s != null) return esc(x.s);
          const on = s.sel[si].includes(wi), fx = s.fix[si][wi];
          if (on && !shown) return '<span class="le-feon"><input class="le-fein" data-fi="' + si + ":" + wi + '" value="' + esc(fx) + '" size="' + Math.max(5, x.w.length + 2) + '" autocomplete="off" spellcheck="false">' + (n > 1 ? '<button class="le-fexx" data-fx="' + si + ":" + wi + '" title="×">×</button>' : "") + "</span>";
          const ok = on && x.f && stimmt(x, fx || ""), cls = shown ? (x.f ? " le-fef" : on ? " le-fex" : "") : "";
          const lab = shown && x.f ? "<s>" + esc(x.w) + "</s> <b>" + esc(x.r) + "</b>" + (on && !ok ? " <em>(" + esc(fx || "?") + ")</em>" : "") + (x.k && ART[x.k] ? ' <u class="le-feart">' + esc(tl(ART[x.k])) + "</u>" : "") : shown && on ? esc(x.w) + " <em>→ " + esc(fx || "?") + "</em>" : esc(x.w);
          return '<button class="le-few' + cls + '" data-fw="' + si + ":" + wi + '"' + (shown ? " disabled" : "") + ">" + lab + "</button>";
        }).join("") + "</p>" + (shown ? "<small>" + (n > 1 ? esc(t("feScore").replace("{p}", E.p).replace("{m}", E.max)) : (E.found ? "✓ " : "✗ ") + t("feFound") + " · " + (E.ok ? "✓ " : "✗ ") + t("feFix")) + "</small>" : a.zahl ? "<small>" + esc(t(n > 1 ? "feNErr" : "fe1Err").replace("{n}", n)) + (n > 1 ? " · " + esc(t("feMarked").replace("{k}", s.sel[si].length).replace("{n}", n)) : "") + "</small>" : "") + "</div>";
      };
      L.body(L.gHead() + '<p class="le-dim">' + t(a.zahl ? "feHowN" : "feHow") + '</p><div class="le-fe">' + a.saetze.map(satz).join("") + "</div>" +
        '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-fend="1">' + t("feDone") + "</button>" : '<button class="le-pri le-vgo" data-fchk="1">' + t("msCheck") + " ↵</button>") + "</div>");
      const ip = s.focus ? L.root.querySelector('[data-fi="' + s.focus + '"]') : null;
      if (ip && !shown) setTimeout(() => { ip.focus(); const n = ip.value.length; try { ip.setSelectionRange(n, n); } catch (e) { } }, 0);
    },
    check(L, a) {
      const s = a.s; if (s.ph !== "ask") return; let pts = 0, max = 0;
      a.erg = a.saetze.map((T, si) => {
        let p = 0, fd = 0, ok = 0; const n = nF(T);
        T.forEach((x, wi) => { if (!x.f) return; if (s.sel[si].includes(wi)) { fd++; p++; if (stimmt(x, s.fix[si][wi] || "")) { ok++; p++; } } });
        pts += p; max += 2 * n; return { found: fd === n, ok: ok === n, p: p, max: 2 * n };
      });
      a.pts = Math.round(10 * pts / Math.max(1, max)); s.ph = "shown"; this.render(L, a);
    },
    click(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (e.target.closest("[data-fchk]")) { this.check(L, a); return true; }
      if (e.target.closest("[data-fend]")) { L.gEnd(a.pts, {}); return true; }
      const xx = e.target.closest("[data-fx]"); if (xx && s.ph === "ask") { const [si, wi] = xx.getAttribute("data-fx").split(":").map(Number); s.sel[si] = s.sel[si].filter((v) => v !== wi); delete s.fix[si][wi]; s.focus = null; this.render(L, a); return true; }
      const w = e.target.closest("[data-fw]");
      if (w && s.ph === "ask") {
        const [si, wi] = w.getAttribute("data-fw").split(":").map(Number), n = nF(a.saetze[si]), sel = s.sel[si];
        if (!sel.includes(wi)) { if (sel.length >= n) { const old = sel.pop(); delete s.fix[si][old]; } sel.push(wi); s.fix[si][wi] = a.saetze[si][wi].w; }
        s.focus = si + ":" + wi; this.render(L, a); return true;
      }
      return false;
    },
    input(L, e) { const a = L.q.list[0]; if (e.target.hasAttribute("data-fi")) { const [si, wi] = e.target.getAttribute("data-fi").split(":").map(Number); a.s.fix[si][wi] = e.target.value; a.s.focus = si + ":" + wi; return true; } return false; },
    key(L, e) {
      const a = L.q.list[0], s = a.s; if (!s) return false;
      if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "ask") this.check(L, a); else L.gEnd(a.pts, {}); return true; }
      return false;
    },
    review(L, q) {
      const a = q.list[0], wr = [];
      a.saetze.forEach((T, si) => T.forEach((x, wi) => { if (x.f && !(a.s.sel[si].includes(wi) && stimmt(x, a.s.fix[si][wi] || ""))) wr.push(x); }));
      return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((f) => "<span>" + esc(t("feWas").replace("{w}", f.w).replace("{r}", f.r)) + (f.k && ART[f.k] ? " <em>" + esc(tl(ART[f.k])) + "</em>" : "") + "</span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
    }
  };
}

// wahl(L0, lv, R) → Liste von { txt, an } (an = Satzzeichen ans Wort hängen), zahl = Fehlerzahl je Eintrag anzeigen
function thema(id, name, raw, info, regeln, S, wahl) {
  const L0 = liste(raw);
  return minispiel({ id: id, name: name, stufen: S, spiel: spiel(), info: info, regeln: regeln,
    erzeugen(R, opt) {
      const lv = (opt && opt.lvl) | 0;
      if (wahl) { const w = wahl(L0, lv, R); return [{ art: "spiel", zahl: w.zahl, saetze: w.liste.map((x) => teile(x.txt, x.an)) }]; }
      return [{ art: "spiel", saetze: shuffle(L0.filter((x) => x.lvl === String(lv + 1)), R).slice(0, 5).map((x) => teile(x.txt)) }];
    } });
}
// Deutsch (seit v0.28): Leicht = die früheren Stufen Leicht und Mittel (5 Sätze, je ein Fehler). Mittel = 4 lange Sätze oder kurze Texte
// mit 1–2 Fehlern (M). Schwer = 3 Textausschnitte mit 3–4 Fehlern (S) und 2 schwierige Einzelsätze (frühere Stufe Schwer).
function wahlDE(L0, lv, R) {
  const p = (k, n) => shuffle(L0.filter((x) => k.includes(x.lvl)), R).slice(0, n);
  if (lv === 0) return { zahl: false, liste: p(["1", "2"], 5) };
  if (lv === 1) return { zahl: true, liste: p(["M"], 4).map((x) => ({ txt: x.txt, an: true })) };
  return { zahl: true, liste: shuffle(p(["S"], 3).map((x) => ({ txt: x.txt, an: true })).concat(p(["3"], 2).map((x) => ({ txt: x.txt, an: true }))), R) };
}
export const FEHLER_DE = thema("fehler-detektiv", L2("Fehler-Detektiv", "Mistake detective"), DE,
  L2("Sätze und kurze Texte mit Fehlern: finden und verbessern.", "German sentences and short texts with mistakes: find and correct them."),
  L2("Klick das falsche Wort an (1 Punkt) und schreib es richtig (noch 1 Punkt). Groß- und Kleinschreibung zählt! Leicht: 5 Sätze mit genau einem Fehler. Mittel und Schwer: längere Sätze und kurze Texte mit mehreren Fehlern – Satzzeichen, Groß- und Kleinschreibung, Rechtschreibung, Formulierungen und Zeitformen. Wie viele Fehler drinstecken, steht unter jedem Text. Fehlt ein Komma, klick das Wort davor an und schreib das Komma dazu.",
    "Click the wrong word (1 point) and write it correctly (1 more point). Capital letters count! Easy: 5 sentences with exactly one mistake. Medium and hard: longer sentences and short texts with several mistakes – punctuation, capitals, spelling, wording and tenses. The number of mistakes is shown under each text. If a comma is missing, click the word before it and add the comma."),
  stufen(L2("5 Sätze mit je einem Fehler: Groß- und Kleinschreibung, das/dass, ie, ss/ß, doppelte Mitlaute", "5 sentences with one mistake each: capitals, das/dass, ie, ss/ß, double consonants"), L2("4 lange Sätze oder kurze Texte mit 1–2 Fehlern: auch Kommas, Fragezeichen, Zeitformen, Formulierungen", "4 long sentences or short texts with 1–2 mistakes: commas, question marks, tenses, wording too"), L2("3 Textausschnitte mit 3–4 Fehlern und 2 schwierige Sätze (seit/seid, wieder/wider, end/ent)", "3 text extracts with 3–4 mistakes and 2 tricky sentences (seit/seid, wieder/wider, end/ent)")), wahlDE);
export const FEHLER_EN = thema("mistake-detective", L2("Fehler-Detektiv (Englisch)", "Mistake detective"), EN,
  L2("5 englische Sätze mit je einem Fehler: finden und verbessern.", "5 sentences with one mistake each: find and correct it."),
  L2("In jedem der 5 englischen Sätze steckt genau ein Fehler. Klick das falsche Wort an (1 Punkt) und schreib es richtig (noch 1 Punkt). Groß- und Kleinschreibung zählt!", "Each of the 5 sentences has exactly one mistake. Click the wrong word (1 point) and write it correctly (1 more point). Capital letters count!"),
  stufen(L2("Rechtschreibung, I, Wochentage, a/an, Mehrzahl", "Spelling, I, days, a/an, plurals"), L2("he/she/it mit -s, was/were, do/does, much/many, Vergangenheit", "he/she/it -s, was/were, do/does, much/many, past tense"), L2("its/it's, your/you're, to/too, then/than, Steigerung", "its/it's, your/you're, to/too, then/than, comparatives")));
