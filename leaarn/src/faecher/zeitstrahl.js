// ===== faecher/zeitstrahl.js · Geschichte „Zeitstrahl-Sprint“ (seit v0.22) =====
// Ereigniskarten gegen die Uhr in die richtige Reihenfolge bringen: Karte anklicken, dann Platz auf dem Zeitstrahl.
// Seit v0.34: 30 neue Ereignisse. Leicht: 5 Karten aus weit auseinanderliegenden Zeiten, 90 s. Mittel: 5 Karten Steinzeit bis Rom, 75 s. Schwer: 6 Karten mit nahen Jahreszahlen, 60 s.
import { L2, t, tl, esc, addTexts, PR } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  zsHow: { de: "Karte anklicken, dann einen Platz auf dem Zeitstrahl. Links ist früher, rechts ist später.", en: "Click a card, then a place on the timeline. Left is earlier, right is later." },
  zsEarly: { de: "früher", en: "earlier" }, zsLate: { de: "später", en: "later" }, zsTime: { de: "{s} s", en: "{s} s" }, zsUp: { de: "Zeit ist um!", en: "Time's up!" },
  zsOrder: { de: "Richtige Reihenfolge", en: "Correct order" }, zsDone: { de: "Ergebnis ↵", en: "Result ↵" }
});

// [Stufe, Jahr (negativ = v. Chr.), ungefähr?, de, en]
const E = [
  [0, -40000, 1, "Menschen malen die ersten Höhlenbilder", "People paint the first cave pictures"],
  [0, -10000, 1, "Menschen werden sesshaft und betreiben Ackerbau", "People settle down and start farming"],
  [0, -2560, 1, "Die Cheops-Pyramide wird gebaut", "The Great Pyramid of Giza is built"],
  [0, -753, 0, "Rom wird gegründet (Sage)", "Rome is founded (legend)"],
  [0, 79, 0, "Der Vesuv begräbt Pompeji", "Vesuvius buries Pompeii"],
  [0, 800, 0, "Karl der Große wird Kaiser", "Charlemagne is crowned emperor"],
  [0, 1096, 0, "Der erste Kreuzzug beginnt", "The First Crusade begins"],
  [0, 1450, 1, "Gutenberg erfindet den Buchdruck", "Gutenberg invents the printing press"],
  [0, 1492, 0, "Kolumbus erreicht Amerika", "Columbus reaches America"],
  [0, 1789, 0, "Die Französische Revolution beginnt", "The French Revolution begins"],
  [0, 1886, 0, "Carl Benz baut das erste Auto", "Carl Benz builds the first car"],
  [0, 1969, 0, "Menschen landen auf dem Mond", "Humans land on the Moon"],
  [0, 1989, 0, "Die Berliner Mauer fällt", "The Berlin Wall falls"],
  [0, 1903, 0, "Die Brüder Wright fliegen mit dem ersten Motorflugzeug", "The Wright brothers fly the first powered aeroplane"],
  [0, 1914, 0, "Der Erste Weltkrieg beginnt", "World War I begins"],
  [0, 2007, 0, "Das erste iPhone kommt auf den Markt", "The first iPhone goes on sale"],
  [1, -2600000, 1, "Frühmenschen benutzen die ersten Steinwerkzeuge", "Early humans use the first stone tools"],
  [1, -40000, 1, "Menschen malen die ersten Höhlenbilder", "People paint the first cave pictures"],
  [1, -10000, 1, "Menschen werden sesshaft und betreiben Ackerbau", "People settle down and start farming"],
  [1, -3300, 1, "Ötzi lebt in den Alpen", "Ötzi lives in the Alps"],
  [1, -3200, 1, "In Mesopotamien wird die Schrift erfunden", "Writing is invented in Mesopotamia"],
  [1, -2560, 1, "Die Cheops-Pyramide wird gebaut", "The Great Pyramid of Giza is built"],
  [1, -1332, 0, "Tutanchamun wird Pharao", "Tutankhamun becomes pharaoh"],
  [1, -776, 0, "Die ersten Olympischen Spiele in Griechenland", "The first Olympic Games in Greece"],
  [1, -509, 0, "Rom wird eine Republik", "Rome becomes a republic"],
  [1, -490, 0, "Schlacht bei Marathon", "Battle of Marathon"],
  [1, -336, 0, "Alexander der Große wird König", "Alexander the Great becomes king"],
  [1, -218, 0, "Hannibal zieht mit Elefanten über die Alpen", "Hannibal crosses the Alps with elephants"],
  [1, -44, 0, "Julius Caesar wird ermordet", "Julius Caesar is murdered"],
  [1, 79, 0, "Der Vesuv begräbt Pompeji", "Vesuvius buries Pompeii"],
  [1, 122, 0, "Der Bau des Hadrianswalls beginnt", "Building of Hadrian's Wall begins"],
  [1, 476, 0, "Das Weströmische Reich geht unter", "The Western Roman Empire falls"],
  [2, -776, 0, "Die ersten Olympischen Spiele in Griechenland", "The first Olympic Games in Greece"],
  [2, -753, 0, "Rom wird gegründet (Sage)", "Rome is founded (legend)"],
  [2, -509, 0, "Rom wird eine Republik", "Rome becomes a republic"],
  [2, -490, 0, "Schlacht bei Marathon", "Battle of Marathon"],
  [2, -336, 0, "Alexander der Große wird König", "Alexander the Great becomes king"],
  [2, -218, 0, "Hannibal zieht mit Elefanten über die Alpen", "Hannibal crosses the Alps with elephants"],
  [2, -44, 0, "Julius Caesar wird ermordet", "Julius Caesar is murdered"],
  [2, -27, 0, "Augustus wird der erste römische Kaiser", "Augustus becomes the first Roman emperor"],
  [2, 9, 0, "Varusschlacht: Germanen besiegen die Römer", "Battle of the Teutoburg Forest: Germanic tribes defeat Rome"],
  [2, 79, 0, "Der Vesuv begräbt Pompeji", "Vesuvius buries Pompeii"],
  [2, 122, 0, "Der Bau des Hadrianswalls beginnt", "Building of Hadrian's Wall begins"],
  [2, 476, 0, "Das Weströmische Reich geht unter", "The Western Roman Empire falls"],
  [2, 622, 0, "Mohammed zieht von Mekka nach Medina", "Muhammad moves from Mecca to Medina"],
  [2, 800, 0, "Karl der Große wird Kaiser", "Charlemagne is crowned emperor"],
  [2, 962, 0, "Otto der Große wird Kaiser", "Otto the Great is crowned emperor"],
  [2, 1066, 0, "Schlacht bei Hastings", "Battle of Hastings"],
  [2, 1096, 0, "Der erste Kreuzzug beginnt", "The First Crusade begins"],
  [2, 1215, 0, "Die Magna Carta wird unterschrieben", "Magna Carta is signed"],
  [2, 1347, 0, "Die Pest erreicht Europa", "The Black Death reaches Europe"],
  [2, 1450, 1, "Gutenberg erfindet den Buchdruck", "Gutenberg invents the printing press"],
  [2, 1492, 0, "Kolumbus erreicht Amerika", "Columbus reaches America"],
  [2, 1517, 0, "Luther veröffentlicht seine 95 Thesen", "Luther publishes his 95 Theses"],
  [2, 1618, 0, "Der Dreißigjährige Krieg beginnt", "The Thirty Years' War begins"],
  [2, 1648, 0, "Der Westfälische Frieden beendet den Dreißigjährigen Krieg", "The Peace of Westphalia ends the Thirty Years' War"],
  [2, 1789, 0, "Die Französische Revolution beginnt", "The French Revolution begins"],
  [2, 1815, 0, "Der Wiener Kongress ordnet Europa neu", "The Congress of Vienna reshapes Europe"],
  [2, 1848, 0, "Revolution in Deutschland", "Revolution in Germany"],
  [2, 1871, 0, "Das Deutsche Kaiserreich wird gegründet", "The German Empire is founded"],
  // ---- seit v0.34: 30 neue Ereignisse (dazu ein paar bekannte jetzt auch in anderen Stufen) ----
  [0, -776, 0, "Die ersten Olympischen Spiele in Griechenland", "The first Olympic Games in Greece"],
  [0, -221, 0, "China wird unter dem ersten Kaiser geeint", "China is united under its first emperor"],
  [0, -44, 0, "Julius Caesar wird ermordet", "Julius Caesar is murdered"],
  [0, 476, 0, "Das Weströmische Reich geht unter", "The Western Roman Empire falls"],
  [0, 1347, 0, "Die Pest erreicht Europa", "The Black Death reaches Europe"],
  [0, 1517, 0, "Luther veröffentlicht seine 95 Thesen", "Luther publishes his 95 Theses"],
  [0, 1522, 0, "Die erste Weltumsegelung (Magellan-Expedition) wird abgeschlossen", "The first voyage around the world (Magellan expedition) is completed"],
  [0, 1776, 0, "Die USA erklären ihre Unabhängigkeit", "The USA declares its independence"],
  [0, 1871, 0, "Das Deutsche Kaiserreich wird gegründet", "The German Empire is founded"],
  [0, 1879, 0, "Edison stellt seine Glühbirne vor", "Edison presents his light bulb"],
  [0, 1928, 0, "Alexander Fleming entdeckt das Penicillin", "Alexander Fleming discovers penicillin"],
  [0, 1939, 0, "Der Zweite Weltkrieg beginnt", "World War II begins"],
  [0, 1945, 0, "Der Zweite Weltkrieg endet", "World War II ends"],
  [0, 1957, 0, "Sputnik, der erste Satellit, umkreist die Erde", "Sputnik, the first satellite, orbits the Earth"],
  [0, 1990, 0, "Deutschland wird wiedervereinigt", "Germany is reunified"],
  [0, 1991, 0, "Das World Wide Web geht online", "The World Wide Web goes online"],
  [1, -300000, 1, "Der moderne Mensch (Homo sapiens) entsteht in Afrika", "Modern humans (Homo sapiens) appear in Africa"],
  [1, -3000, 1, "Der Bau von Stonehenge beginnt", "Building of Stonehenge begins"],
  [1, -1754, 1, "Hammurabi lässt seine Gesetze aufschreiben", "Hammurabi has his laws written down"],
  [1, -399, 0, "Sokrates wird in Athen zum Tode verurteilt", "Socrates is sentenced to death in Athens"],
  [1, -221, 0, "China wird unter dem ersten Kaiser geeint", "China is united under its first emperor"],
  [1, -27, 0, "Augustus wird der erste römische Kaiser", "Augustus becomes the first Roman emperor"],
  [1, 64, 0, "Ein großer Brand zerstört weite Teile Roms", "A great fire destroys large parts of Rome"],
  [1, 80, 0, "Das Kolosseum in Rom wird eröffnet", "The Colosseum in Rome opens"],
  [2, 1190, 0, "Kaiser Barbarossa ertrinkt auf dem Kreuzzug", "Emperor Barbarossa drowns on crusade"],
  [2, 1291, 0, "Gründung der Schweizer Eidgenossenschaft (Überlieferung)", "Founding of the Swiss Confederacy (tradition)"],
  [2, 1356, 0, "Die Goldene Bulle regelt die Wahl des Königs", "The Golden Bull sets the rules for electing the king"],
  [2, 1415, 0, "Jan Hus wird in Konstanz verbrannt", "Jan Hus is burned at the stake in Constance"],
  [2, 1453, 0, "Die Osmanen erobern Konstantinopel", "The Ottomans conquer Constantinople"],
  [2, 1498, 0, "Vasco da Gama erreicht Indien auf dem Seeweg", "Vasco da Gama reaches India by sea"],
  [2, 1521, 0, "Luther verteidigt sich auf dem Reichstag zu Worms", "Luther defends himself at the Diet of Worms"],
  [2, 1525, 0, "Der Deutsche Bauernkrieg", "The German Peasants' War"],
  [2, 1555, 0, "Der Augsburger Religionsfrieden", "The Peace of Augsburg"],
  [2, 1683, 0, "Die Osmanen belagern Wien", "The Ottomans besiege Vienna"],
  [2, 1740, 0, "Friedrich der Große wird König von Preußen", "Frederick the Great becomes King of Prussia"],
  [2, 1776, 0, "Die USA erklären ihre Unabhängigkeit", "The USA declares its independence"],
  [2, 1806, 0, "Das Heilige Römische Reich endet", "The Holy Roman Empire ends"],
  [2, 1813, 0, "Völkerschlacht bei Leipzig", "Battle of the Nations at Leipzig"],
  [2, 1835, 0, "Die erste deutsche Eisenbahn fährt von Nürnberg nach Fürth", "The first German railway runs from Nuremberg to Fürth"],
  [2, 1866, 0, "Krieg zwischen Preußen und Österreich", "War between Prussia and Austria"]
];
const ZEIT = [90, 75, 60], ANZ = [5, 5, 6];

export function jahr(e) {
  const y = e[1], de = PR.lang !== "en", um = e[2] ? (de ? "um " : "c. ") : "";
  if (y <= -1000000) return um + (Math.abs(y) / 1e6).toLocaleString(de ? "de-DE" : "en-GB") + (de ? " Mio. v. Chr." : " million BC");
  if (y < 0) return um + Math.abs(y).toLocaleString(de ? "de-DE" : "en-GB") + (de ? " v. Chr." : " BC");
  return um + y + (y < 1000 ? (de ? " n. Chr." : " AD") : "");
}
function ziehen(R, lvl) {
  const pool = E.filter((e) => e[0] === lvl), n = ANZ[lvl];
  if (lvl === 2) {   // eng beieinander: Fenster aus 9 aufeinanderfolgenden Ereignissen
    const s = pool.slice().sort((a, b) => a[1] - b[1]), st = Math.floor(R() * (s.length - 8));
    return shuffle(s.slice(st, st + 9), R).slice(0, n);
  }
  for (let v = 0; v < 50; v++) { const k = shuffle(pool, R).slice(0, n).sort((a, b) => a[1] - b[1]); if (k.every((e, i) => !i || e[1] - k[i - 1][1] >= 100)) return k; }
  return shuffle(pool, R).slice(0, n);
}

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { slot: a.karten.map(() => -1), sel: -1, ph: "ask", t0: performance.now() }), shown = s.ph === "shown", n = a.karten.length;
    if (!shown && !L.pt) L.pt = setInterval(() => this.tick(L), 250);
    const used = new Set(s.slot), rest = Math.max(0, Math.ceil(a.zeit - (performance.now() - s.t0) / 1000));
    const card = (ki, extra, inSlot) => { const e = a.karten[ki]; return '<button class="le-zscard' + extra + '" ' + (inSlot ? 'data-zs="' + inSlot + '"' : 'data-zc="' + ki + '"') + (shown ? " disabled" : "") + "><span>" + esc(tl(L2(e[3], e[4]))) + "</span>" + (shown ? "<b>" + esc(jahr(e)) + "</b>" : "") + "</button>"; };
    const slots = s.slot.map((ki, i) => {
      const ok = shown ? a.rang[ki] === i : null;
      if (ki < 0) return '<button class="le-zsslot' + (shown ? " le-vb" : s.sel >= 0 ? " le-mfaim" : "") + '" data-zs="' + i + '"' + (shown ? " disabled" : "") + "><i>" + (i + 1) + "</i></button>";
      return '<div class="le-zsslot le-zsfull' + (ok === true ? " le-vg" : ok === false ? " le-vb" : "") + '">' + card(ki, "", String(i)) + "</div>";
    }).join("");
    const pool = a.karten.map((e, ki) => used.has(ki) ? "" : card(ki, s.sel === ki ? " le-on" : "", 0)).join("");
    const order = shown ? '<h4>' + t("zsOrder") + '</h4><ol class="le-zsord">' + a.ord.map((ki) => { const e = a.karten[ki]; return "<li><b>" + esc(jahr(e)) + "</b> " + esc(tl(L2(e[3], e[4]))) + "</li>"; }).join("") + "</ol>" : "";
    L.body(L.gHead(shown ? (s.up ? t("zsUp") : "") : '<span id="le-ztime" class="le-zstime' + (rest <= 10 ? " le-bad" : "") + '">' + t("zsTime").replace("{s}", rest) + "</span>") +
      '<p class="le-dim">' + t("zsHow") + "</p>" +
      '<div class="le-zs"><div class="le-zsaxis"><span>← ' + t("zsEarly") + "</span><span>" + t("zsLate") + ' →</span></div><div class="le-zsrow" style="grid-template-columns:repeat(' + n + ',1fr)">' + slots + "</div>" +
      (shown ? order : '<div class="le-zspool">' + pool + "</div>") + "</div>" +
      '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-zend="1">' + t("zsDone") + "</button>" : '<button class="le-pri le-vgo" data-zchk="1"' + (s.slot.includes(-1) ? " disabled" : "") + ">" + t("msCheck") + " ↵</button>") + "</div>");
  },
  tick(L) {
    const a = L.q && L.q.list[0], s = a && a.s; if (!s || s.ph !== "ask") { clearInterval(L.pt); L.pt = null; return; }
    const rest = Math.max(0, Math.ceil(a.zeit - (performance.now() - s.t0) / 1000)), el = L.root.querySelector("#le-ztime");
    if (el) { el.textContent = t("zsTime").replace("{s}", rest); el.classList.toggle("le-bad", rest <= 10); }
    if (rest <= 0) { s.up = true; this.check(L, a, true); }
  },
  check(L, a, force) {
    const s = a.s; if (s.ph !== "ask" || (!force && s.slot.includes(-1))) return;
    clearInterval(L.pt); L.pt = null;
    a.r = s.slot.filter((ki, i) => ki >= 0 && a.rang[ki] === i).length; a.pts = Math.round(10 * a.r / a.karten.length); a.sek = Math.round((performance.now() - s.t0) / 1000);
    s.ph = "shown"; this.render(L, a);
  },
  click(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.target.closest("[data-zchk]")) { this.check(L, a); return true; }
    if (e.target.closest("[data-zend]")) { L.gEnd(a.pts, { r: a.r, sek: a.sek }); return true; }
    if (s.ph !== "ask") return false;
    const c = e.target.closest("[data-zc]");
    if (c) { const k = +c.getAttribute("data-zc"); s.sel = s.sel === k ? -1 : k; this.render(L, a); return true; }
    const sl = e.target.closest("[data-zs]");
    if (sl) {
      const i = +sl.getAttribute("data-zs");
      if (s.sel >= 0) { s.slot[i] = s.sel; s.sel = -1; } else if (s.slot[i] >= 0) { s.sel = s.slot[i]; s.slot[i] = -1; }   // ohne Auswahl: Karte zurück in die Hand
      this.render(L, a); return true;
    }
    return false;
  },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "ask") this.check(L, a); else L.gEnd(a.pts, { r: a.r, sek: a.sek }); return true; }
    return false;
  },
  review(L, q) {
    const a = q.list[0], wr = a.s.slot.map((ki, i) => [ki, i]).filter((x) => x[0] < 0 || a.rang[x[0]] !== x[1]);
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + a.ord.map((ki) => { const e = a.karten[ki]; return "<span><b>" + esc(jahr(e)) + "</b> " + esc(tl(L2(e[3], e[4]))) + "</span>"; }).join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const ZEITSTRAHL = minispiel({
  id: "zeitstrahl-sprint", name: L2("Zeitstrahl-Sprint", "Timeline sprint"), spiel: SPIEL,
  info: L2("Ereignisse gegen die Uhr in die richtige Reihenfolge bringen.", "Put events in the right order against the clock."),
  regeln: L2("Bring die Ereignisse in die richtige Reihenfolge, bevor die Zeit abläuft: Karte anklicken, dann einen Platz auf dem Zeitstrahl. Eine gelegte Karte kannst du mit einem Klick zurücknehmen. Jede Karte am richtigen Platz bringt Punkte, alle richtig sind 10 Punkte.",
    "Put the events in the right order before time runs out: click a card, then a place on the timeline. Click a placed card to pick it up again. Each card in the right place earns points, all correct is 10 points."),
  stufen: stufen(L2("5 Karten aus weit entfernten Zeiten, 90 Sekunden", "5 cards from far-apart times, 90 seconds"), L2("5 Karten von der Steinzeit bis Rom, 75 Sekunden", "5 cards from the Stone Age to Rome, 75 seconds"), L2("6 Karten mit nahen Jahreszahlen, 60 Sekunden", "6 cards with close dates, 60 seconds")),
  erzeugen(R, opt) {
    const lv = (opt && opt.lvl) | 0, k = shuffle(ziehen(R, lv), R), ord = k.map((e, i) => i).sort((x, y) => k[x][1] - k[y][1]), rang = [];
    ord.forEach((ki, r) => { rang[ki] = r; });
    return [{ art: "spiel", karten: k, ord: ord, rang: rang, zeit: ZEIT[lv] }];
  }
});
