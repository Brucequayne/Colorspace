// ===== faecher/familia.js · Spanisch „Mi familia“ (seit v0.22) =====
// Stammbaum mit 9 Personen. Aus spanischen Hinweisen herausfinden, wer wer ist: Namen anklicken, dann Platz im Baum anklicken.
// Leicht: 5 Unbekannte, alle Hinweise aus Anas Sicht („Pedro es mi padre“). Mittel: 5 Unbekannte, Hinweise als Kette („Rosa es la madre de Pedro“).
// Leicht und Mittel: Plätze aus Anas Sicht beschriftet. Schwer: 7 Unbekannte, nur ♂/♀ an den Plätzen, Hinweise gemischt, 3 falsche Namen, keine Wortliste.
import { L2, t, tl, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  mfHow: { de: "Lies die Hinweise. Klick einen Namen an und dann den Platz im Stammbaum.", en: "Read the clues. Click a name, then its place in the family tree." },
  mfClues: { de: "Hinweise", en: "Clues" }, mfNames: { de: "Namen", en: "Names" }, mfWords: { de: "Wörter", en: "Words" }, mfMe: { de: "ich", en: "me" },
  mfLeft: { de: "Noch {n} Plätze frei", en: "{n} places left" }, mfWas: { de: "{r}: {n} (du: {d})", en: "{r}: {n} (you: {d})" }, mfDone: { de: "Ergebnis ↵", en: "Result ↵" }
});

const MANN = ["Pedro", "Carlos", "Javier", "Miguel", "Pablo", "Diego", "Luis", "Antonio", "Jorge", "Manuel", "Andrés", "Sergio", "Raúl", "Hugo"];
const FRAU = ["Lucía", "María", "Carmen", "Sofía", "Elena", "Laura", "Isabel", "Paula", "Marta", "Rosa", "Clara", "Pilar", "Julia", "Inés"];
// Plätze: x/y in % der Baumfläche, g = Geschlecht ("h" offen: hermano/hermana, primo/prima je Runde)
const PL = {
  abuelo: { x: 37.5, y: 13, g: "m" }, abuela: { x: 62.5, y: 13, g: "f" },
  tia: { x: 12.5, y: 48, g: "f" }, tio: { x: 37.5, y: 48, g: "m" }, padre: { x: 62.5, y: 48, g: "m" }, madre: { x: 87.5, y: 48, g: "f" },
  primo: { x: 25, y: 85, g: "h" }, yo: { x: 62.5, y: 85, g: "f" }, herm: { x: 87.5, y: 85, g: "h" }
};
const ELT = { padre: ["abuelo", "abuela"], tio: ["abuelo", "abuela"], yo: ["padre", "madre"], herm: ["padre", "madre"], primo: ["tio", "tia"] };
const EHE = { abuelo: "abuela", abuela: "abuelo", padre: "madre", madre: "padre", tio: "tia", tia: "tio" };
const WORT = { esposo: ["esposo", "esposa"], padre: ["padre", "madre"], hijo: ["hijo", "hija"], hermano: ["hermano", "hermana"], abuelo: ["abuelo", "abuela"], nieto: ["nieto", "nieta"], tio: ["tío", "tía"], sobrino: ["sobrino", "sobrina"], primo: ["primo", "prima"] };
const GLOSS = [["abuelo / abuela", L2("Opa / Oma", "grandfather / grandmother")], ["padre / madre", L2("Vater / Mutter", "father / mother")], ["hijo / hija", L2("Sohn / Tochter", "son / daughter")],
  ["hermano / hermana", L2("Bruder / Schwester", "brother / sister")], ["tío / tía", L2("Onkel / Tante", "uncle / aunt")], ["primo / prima", L2("Cousin / Cousine", "cousin")],
  ["esposo / esposa", L2("Ehemann / Ehefrau", "husband / wife")], ["nieto / nieta", L2("Enkel / Enkelin", "grandson / granddaughter")], ["sobrino / sobrina", L2("Neffe / Nichte", "nephew / niece")], ["mi", L2("mein / meine", "my")], ["se llama", L2("heißt", "is called")], ["tiene", L2("hat", "has")]];

const sib = (a, b) => a !== b && ELT[a] && ELT[b] && ELT[a][0] === ELT[b][0];
// Verwandtschaft: Was ist X für Y? → Schlüssel aus WORT oder null (Schwager/Schwiegermutter lassen wir weg)
function rel(x, y) {
  if (x === y) return null;
  if (EHE[x] === y) return "esposo";
  if (ELT[y] && ELT[y].includes(x)) return "padre";
  if (ELT[x] && ELT[x].includes(y)) return "hijo";
  if (sib(x, y)) return "hermano";
  if (ELT[y] && ELT[y].some((p) => ELT[p] && ELT[p].includes(x))) return "abuelo";
  if (ELT[x] && ELT[x].some((p) => ELT[p] && ELT[p].includes(y))) return "nieto";
  if (ELT[y] && ELT[y].some((p) => Object.keys(PL).some((s) => sib(s, p) && (s === x || EHE[s] === x)))) return "tio";
  if (ELT[x] && ELT[x].some((p) => Object.keys(PL).some((s) => sib(s, p) && (s === y || EHE[s] === y)))) return "sobrino";
  if (ELT[x] && ELT[y] && ELT[x].some((p) => ELT[y].some((q) => sib(p, q)))) return "primo";
  return null;
}

export function runde(R, lvl) {
  const g = { primo: R() < 0.5 ? "m" : "f", herm: R() < 0.5 ? "m" : "f" }, gs = (s) => PL[s].g === "h" ? g[s] : PL[s].g;
  const word = (x, y) => { const r = rel(x, y); return r ? WORT[r][gs(x) === "m" ? 0 : 1] : null; };
  const m = shuffle(MANN, R), f = shuffle(FRAU, R), name = { yo: "Ana" };
  for (const s of Object.keys(PL)) if (s !== "yo") name[s] = gs(s) === "m" ? m.pop() : f.pop();
  const anders = shuffle(Object.keys(PL).filter((s) => s !== "yo"), R), unb = anders.slice(0, lvl === 2 ? 7 : 5), known = new Set(Object.keys(PL).filter((s) => !unb.includes(s)));
  // Hinweise: immer eine Person, die eindeutig aus einer schon bekannten folgt
  const clues = [], rest = unb.slice();
  while (rest.length) {
    const opts = [];
    for (const x of rest) for (const y of known) { const w = word(x, y); if (!w || (lvl === 0 && y !== "yo")) continue; if (Object.keys(PL).filter((z) => z !== y && word(z, y) === w).length !== 1) continue; opts.push({ x: x, y: y, w: w }); }
    let pool = opts; if (lvl > 0) { const nicht = opts.filter((o) => o.y !== "yo"); if (nicht.length && R() < 0.8) pool = nicht; }
    const c = pool[Math.floor(R() * pool.length)]; clues.push(c); known.add(c.x); rest.splice(rest.indexOf(c.x), 1);
  }
  const art = (x) => gs(x) === "m" ? "el" : "la", una = (x) => gs(x) === "m" ? "un" : "una", cap = (s) => s[0].toUpperCase() + s.slice(1);
  const txt = clues.map((c) => {
    const X = name[c.x], v = Math.floor(R() * 3);
    if (c.y === "yo") return v === 1 ? "Mi " + c.w + " se llama " + X + "." : v === 2 && lvl > 0 ? X + " es " + art(c.x) + " " + c.w + " de Ana." : X + " es mi " + c.w + ".";
    const Y = name[c.y];
    if (lvl === 2 && v === 1) return Y + " tiene " + una(c.x) + " " + c.w + " que se llama " + X + ".";
    if (v === 2) return cap(art(c.x)) + " " + c.w + " de " + Y + " se llama " + X + ".";
    return X + " es " + art(c.x) + " " + c.w + " de " + Y + ".";
  });
  const extra = lvl === 2 ? shuffle(m.slice(0, 2).concat(f.slice(0, 1)), R) : [];
  return { art: "spiel", lvl: lvl, name: name, g: g, unb: unb, clues: lvl === 2 ? shuffle(txt, R) : txt, pool: shuffle(unb.map((s) => name[s]).concat(extra), R) };
}

const rolle = (s, g) => { const k = { abuelo: "abuelo", abuela: "abuela", tia: "tía", tio: "tío", padre: "padre", madre: "madre", primo: g.primo === "m" ? "primo" : "prima", herm: g.herm === "m" ? "hermano" : "hermana", yo: "yo" }; return k[s]; };
function linien() {
  const L = (x1, y1, x2, y2) => '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
  return '<svg class="le-mflin" viewBox="0 0 100 100" preserveAspectRatio="none">' +
    L(37.5, 13, 62.5, 13) + L(50, 13, 50, 31) + L(37.5, 31, 62.5, 31) + L(37.5, 31, 37.5, 48) + L(62.5, 31, 62.5, 48) +
    L(12.5, 48, 37.5, 48) + L(62.5, 48, 87.5, 48) + L(25, 48, 25, 85) + L(75, 48, 75, 67) + L(62.5, 67, 87.5, 67) + L(62.5, 67, 62.5, 85) + L(87.5, 67, 87.5, 85) + "</svg>";
}

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { put: {}, sel: null, ph: "ask" }), shown = s.ph === "shown", lab = a.lvl < 2;
    const placed = new Set(Object.values(s.put)), frei = a.unb.filter((x) => !s.put[x]).length;
    const box = (k) => {
      const p = PL[k], fest = !a.unb.includes(k), n = fest ? a.name[k] : s.put[k], ok = shown && !fest ? n === a.name[k] : null;
      const gk = PL[k].g === "h" ? a.g[k] : PL[k].g;   // Schwer: nur ♂/♀, damit der Baum eindeutig bleibt
      const inner = "<small>" + (lab || k === "yo" ? rolle(k, a.g) : gk === "m" ? "♂" : "♀") + "</small>" + "<b>" + (n ? esc(n) : "?") + "</b>" +
        (shown && ok === false ? "<em>" + esc(a.name[k]) + "</em>" : "");
      return '<button class="le-mfp' + (fest ? " le-mffix" : n ? " le-mfset" : "") + (ok === true ? " le-vg" : ok === false ? " le-vb" : "") + (s.sel && !fest && !shown ? " le-mfaim" : "") + '" style="left:' + p.x + "%;top:" + p.y + '%" data-ms="' + k + '"' + (fest || shown ? " disabled" : "") + ">" + inner + "</button>";
    };
    const chips = a.pool.map((n) => '<button class="le-mfn' + (s.sel === n ? " le-on" : "") + (placed.has(n) ? " le-mfused" : "") + '" data-mn="' + esc(n) + '"' + (shown ? " disabled" : "") + ">" + esc(n) + "</button>").join("");
    const gloss = a.lvl < 2 ? '<div class="le-mfgl"><h4>' + t("mfWords") + "</h4>" + GLOSS.map((x) => "<span><b>" + x[0] + "</b> " + esc(tl(x[1])) + "</span>").join("") + "</div>" : "";
    L.body(L.gHead(shown ? "" : t("mfLeft").replace("{n}", frei)) + '<p class="le-dim">' + t("mfHow") + "</p>" +
      '<div class="le-mf"><div class="le-mftree">' + linien() + Object.keys(PL).map(box).join("") + "</div>" +
      '<div class="le-mfside"><h4>' + t("mfClues") + "</h4><ol>" + a.clues.map((c) => "<li>" + esc(c) + "</li>").join("") + "</ol>" +
      "<h4>" + t("mfNames") + '</h4><div class="le-mfpool">' + chips + "</div>" + gloss + "</div></div>" +
      '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-mend="1">' + t("mfDone") + "</button>" : '<button class="le-pri le-vgo" data-mchk="1"' + (frei ? " disabled" : "") + ">" + t("msCheck") + " ↵</button>") + "</div>");
  },
  check(L, a) {
    const s = a.s; if (s.ph !== "ask" || a.unb.some((x) => !s.put[x])) return;
    a.r = a.unb.filter((x) => s.put[x] === a.name[x]).length; a.pts = Math.round(10 * a.r / a.unb.length); s.ph = "shown"; this.render(L, a);
  },
  click(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.target.closest("[data-mchk]")) { this.check(L, a); return true; }
    if (e.target.closest("[data-mend]")) { L.gEnd(a.pts, { r: a.r }); return true; }
    if (s.ph !== "ask") return false;
    const c = e.target.closest("[data-mn]");
    if (c) { const n = c.getAttribute("data-mn"); s.sel = s.sel === n ? null : n; this.render(L, a); return true; }
    const p = e.target.closest("[data-ms]");
    if (p) {
      const k = p.getAttribute("data-ms"); if (!a.unb.includes(k)) return true;
      if (s.sel) { for (const q in s.put) if (s.put[q] === s.sel) delete s.put[q]; s.put[k] = s.sel; s.sel = null; } else delete s.put[k];
      this.render(L, a); return true;
    }
    return false;
  },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "ask") this.check(L, a); else L.gEnd(a.pts, { r: a.r }); return true; }
    if (e.code === "Escape" && s.sel) { s.sel = null; this.render(L, a); return true; }
    return false;
  },
  review(L, q) {
    const a = q.list[0], wr = a.unb.filter((x) => a.s.put[x] !== a.name[x]);
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(t("mfWas").replace("{r}", rolle(x, a.g)).replace("{n}", a.name[x]).replace("{d}", a.s.put[x] || "–")) + "</span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const FAMILIA = minispiel({
  id: "mi-familia", name: "Mi familia", spiel: SPIEL,
  info: L2("Stammbaum-Rätsel: Wer ist Vater, Tante, Cousin? Mit spanischen Hinweisen.", "Family tree puzzle: who is father, aunt, cousin? With Spanish clues."),
  regeln: L2("Ana hat 8 Verwandte. Lies die spanischen Hinweise und setz jeden Namen an den richtigen Platz im Stammbaum: erst den Namen anklicken, dann den Platz. Linien zeigen, wer verheiratet ist und wer wessen Kind ist. 10 Punkte, wenn alle stimmen.",
    "Ana has 8 relatives. Read the Spanish clues and put every name in the right place in the family tree: click the name first, then the place. Lines show who is married and whose child is whose. 10 points if all are right."),
  stufen: stufen(L2("5 Namen, Hinweise aus Anas Sicht („es mi padre“)", "5 names, clues from Ana's view (“es mi padre”)"),
    L2("5 Namen, Hinweise bauen aufeinander auf („la madre de Pedro“)", "5 names, clues build on each other (“la madre de Pedro”)"),
    L2("7 Namen, Plätze ohne Beschriftung, Hinweise durcheinander, 3 Namen gehören nicht dazu, keine Wortliste", "7 names, places unlabelled, clues mixed up, 3 names don't belong, no word list")),
  erzeugen(R, opt) { return [runde(R, (opt && opt.lvl) | 0)]; }
});
