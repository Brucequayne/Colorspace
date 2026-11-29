// ===== faecher/termwaage.js · Mathe „Term-Waage“ (seit v0.23) =====
// Gleichungen wie 3x + 4 = 19 an einer Balkenwaage lösen: auf beiden Seiten dasselbe rechnen (− 4, : 3 …), bis x allein steht.
// 5 Gleichungen, je 2 Punkte. Mit höchstens 2 Umwegen über dem kürzesten Weg gibt es 2 Punkte, sonst 1. „Lösung zeigen“ gibt 0.
// Leicht: ax + b = c. Mittel: auch minus und die Zahl links. Schwer: x auf beiden Seiten, auch negative Zahlen.
import { L2, t, esc, addTexts, PR } from "le/core.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  twHow: { de: "Rechne auf beiden Seiten dasselbe, bis x allein steht. Rechenzeichen wählen, Zahl eintippen (auch „2x“), Enter.", en: "Do the same to both sides until x stands alone. Pick an operation, type a number (or “2x”), press Enter." },
  twGo: { de: "Anwenden", en: "Apply" }, twUndo: { de: "Zurück", en: "Undo" }, twGive: { de: "Lösung zeigen", en: "Show solution" }, twSolved: { de: "Gelöst: x = {x}", en: "Solved: x = {x}" },
  twNoDiv: { de: "Das geht nicht glatt auf. Versuch erst etwas anderes.", en: "That doesn't divide evenly. Try something else first." }, twBad: { de: "Das verstehe ich nicht. Beispiel: − 4 oder : 3 oder − 2x", en: "I don't understand that. Example: − 4 or ÷ 3 or − 2x" },
  twZero: { de: "Damit wäre x ganz verschwunden.", en: "That would make x disappear." }, twNull: { de: "Mit 0 geht das nicht.", en: "You can't use 0 for that." },
  twSteps: { de: "{n} Schritte (kürzester Weg: {k})", en: "{n} steps (shortest: {k})" }, twShown: { de: "Lösungsweg", en: "Solution" }, twOfN: { de: "Gleichung {i} von {n}", en: "Equation {i} of {n}" }
});

const ri = (R, a, b) => a + Math.floor(R() * (b - a + 1));
// Gleichung als Objekt { a, b, c, d }:  a·x + b = c·x + d
function seite(k, z) {
  const p = []; if (k) p.push((k === 1 ? "" : k === -1 ? "−" : (k < 0 ? "−" : "") + Math.abs(k)) + "x");
  if (z || !p.length) p.push(p.length ? (z < 0 ? "− " : "+ ") + Math.abs(z) : (z < 0 ? "−" : "") + Math.abs(z));
  return p.join(" ");
}
export const zeile = (g) => (g.swap ? seite(g.c, g.d) + " = " + seite(g.a, g.b) : seite(g.a, g.b) + " = " + seite(g.c, g.d));
const geloest = (g) => (g.a === 1 && g.b === 0 && g.c === 0) || (g.c === 1 && g.d === 0 && g.a === 0);
const loesung = (g) => (g.a === 1 ? g.d : g.b);
function kurz(g) { let n = g.a && g.c ? 1 : 0; if ((g.a > g.c ? g.b : g.d) !== 0) n++; if (Math.abs(g.a - g.c) !== 1) n++; return Math.max(1, n); }
// kürzester Lösungsweg als Text (für „Lösung zeigen“)
function weg(g0) {
  const out = [zeile(g0)]; let g = Object.assign({}, g0);
  const ap = (op, n, x) => { g = rechne(g, op, n, x).g; out.push(zeile(g) + "   | " + op + " " + (x ? (n === 1 ? "" : n) + "x" : n)); };
  if (g.a && g.c) { if (g.a > g.c) ap("−", g.c, true); else ap("−", g.a, true); }
  if (g.a) { if (g.b) ap(g.b > 0 ? "−" : "+", Math.abs(g.b)); if (g.a !== 1) ap(":", g.a); }
  else { if (g.d) ap(g.d > 0 ? "−" : "+", Math.abs(g.d)); if (g.c !== 1) ap(":", g.c); }
  return out;
}
function rechne(g, op, n, x) {
  const h = Object.assign({}, g);
  if (op === "+" || op === "−") { const s = op === "+" ? n : -n; if (x) { h.a += s; h.c += s; } else { h.b += s; h.d += s; } }
  else if (x) return { err: "twBad" };
  else if (op === "·") { if (!n) return { err: "twNull" }; h.a *= n; h.b *= n; h.c *= n; h.d *= n; }
  else { if (!n) return { err: "twNull" }; if ([h.a, h.b, h.c, h.d].some((v) => v % n)) return { err: "twNoDiv" }; h.a /= n; h.b /= n; h.c /= n; h.d /= n; }
  if (!h.a && !h.c) return { err: "twZero" };
  return { g: h };
}
function erzeuge(R, lvl) {
  const x = ri(R, lvl === 2 ? -6 : 1, 12) || 3;
  if (lvl === 0) { const a = ri(R, 1, 6) === 1 && R() < 0.5 ? 1 : ri(R, 2, 6), b = ri(R, 1, 20); return { a: a, b: b, c: 0, d: a * x + b }; }
  if (lvl === 1) { const a = ri(R, 2, 9), b = ri(R, -20, 20) || -5, g = { a: a, b: b, c: 0, d: a * x + b }; if (R() < 0.4) g.swap = true; return g; }
  const c = ri(R, 1, 5), a = c + ri(R, 1, 5), b = ri(R, -15, 15), d = (a - c) * x + b;
  return R() < 0.5 ? { a: a, b: b, c: c, d: d } : { a: c, b: d, c: a, d: b, swap: R() < 0.5 };
}
// Waage: links und rechts die Gewichte, x als Kisten, Zahlen als Kugeln (Zehner als großer Block, negative Zahlen als Ballons)
function waage(g) {
  const L = g.swap ? [g.c, g.d] : [g.a, g.b], Rr = g.swap ? [g.a, g.b] : [g.c, g.d];
  const teile = (k, z) => {
    const it = [];
    if (k > 0 && k <= 8) for (let i = 0; i < k; i++) it.push('<span class="le-twx">x</span>'); else if (k) it.push('<span class="le-twx le-twbig">' + (k === -1 ? "−" : k) + "x</span>");
    if (z > 0) { const ten = Math.floor(z / 10), one = z % 10; if (ten > 3) it.push('<span class="le-tw10">' + ten * 10 + "</span>"); else for (let i = 0; i < ten; i++) it.push('<span class="le-tw10">10</span>'); for (let i = 0; i < one; i++) it.push('<span class="le-tw1"></span>'); }
    if (z < 0) { if (z < -9) it.push('<span class="le-twn le-twbig">' + z + "</span>"); else for (let i = 0; i < -z; i++) it.push('<span class="le-twn">−1</span>'); }
    return it.join("");
  };
  return '<div class="le-tww"><div class="le-twpan"><div class="le-twitems">' + teile(L[0], L[1]) + '</div><i></i></div><div class="le-twpan"><div class="le-twitems">' + teile(Rr[0], Rr[1]) + '</div><i></i></div><div class="le-twbeam"></div><div class="le-twpost"></div></div>';
}

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { i: 0, hist: [[a.gl[0]]], op: "−", inp: "", res: [], ph: "ask", msg: "" });
    const n = a.gl.length, H = s.hist[s.i], g = H[H.length - 1], shown = s.ph === "shown", r = s.res[s.i];
    const dots = a.gl.map((x, i) => { const v = s.res[i]; return '<i class="' + (v ? (v.p === 2 ? "le-ok" : v.p ? "le-half" : "le-no") : i === s.i ? "le-now" : "") + '"></i>'; }).join("");
    const histHtml = H.map((h, k) => "<li" + (k === H.length - 1 ? ' class="le-twnow"' : "") + "><b>" + esc(zeile(h)) + "</b>" + (h.op ? "<span>| " + esc(h.op) + "</span>" : "") + "</li>").join("");
    const ops = ["+", "−", "·", ":"].map((o) => '<button data-twop="' + o + '" class="' + (s.op === o ? "le-on" : "") + '"' + (shown ? " disabled" : "") + ">" + o + "</button>").join("");
    L.body(L.gHead(t("twOfN").replace("{i}", s.i + 1).replace("{n}", n)) + '<div class="le-dots">' + dots + "</div>" +
      '<div class="le-tw"><div class="le-tweq">' + esc(zeile(g)) + "</div>" + waage(g) +
      '<div class="le-twrow"><ol class="le-twhist">' + histHtml + "</ol>" +
      (shown ? '<div class="le-twres ' + (r.p === 2 ? "le-vg" : r.p ? "le-vm" : "le-vb") + '"><b>' + esc(t("twSolved").replace("{x}", String(loesung(r.ziel)).replace("-", "−"))) + "</b>" +
        (r.give ? "<p>" + t("twShown") + ":</p><pre>" + esc(weg(a.gl[s.i]).join("\n")) + "</pre>" : "<p>" + t("twSteps").replace("{n}", r.n).replace("{k}", r.k) + "</p>") + "</div>"
        : '<div class="le-twctl"><p class="le-dim">' + t("twHow") + '</p><div class="le-twops">' + ops + '<input id="le-twin" value="' + esc(s.inp) + '" autocomplete="off" spellcheck="false"><button class="le-pri" data-twgo="1">' + t("twGo") + " ↵</button></div>" +
          (s.msg ? '<p class="le-bad">' + t(s.msg) + "</p>" : "") + '<div class="le-btns"><button data-twundo="1"' + (H.length < 2 ? " disabled" : "") + ">" + t("twUndo") + '</button><button data-twgive="1">' + t("twGive") + "</button></div></div>") + "</div>" +
      (shown ? '<div class="le-btns"><button class="le-pri le-vgo" data-twnext="1">' + t("msNext") + " ↵</button></div>" : "") + "</div>");
    if (!shown) { const ip = L.root.querySelector("#le-twin"); if (ip) setTimeout(() => ip.focus(), 0); }
  },
  apply(L, a) {
    const s = a.s; if (s.ph !== "ask") return;
    const txt = String(s.inp).replace(/\s/g, "").replace(/−|–/g, "-").replace(/\*/g, "·").replace(/[\/÷]/g, ":");
    const m = txt.match(/^([+\-·:]?)(-?\d*)(x?)$/i);
    if (!m || (!m[2] && !m[3])) { s.msg = "twBad"; this.render(L, a); return; }
    const op = m[1] ? (m[1] === "-" ? "−" : m[1]) : s.op, nn = m[2] && m[2] !== "-" ? +m[2] : m[2] === "-" ? -1 : 1, x = !!m[3];
    const H = s.hist[s.i], res = rechne(H[H.length - 1], op, nn, x);
    if (res.err) { s.msg = res.err; this.render(L, a); return; }
    res.g.op = op + " " + (x ? (nn === 1 ? "" : nn) + "x" : nn); res.g.swap = H[0].swap; H.push(res.g); s.inp = ""; s.msg = "";
    if (geloest(res.g)) { const steps = H.length - 1, k = kurz(a.gl[s.i]); s.res[s.i] = { p: steps <= k + 2 ? 2 : 1, n: steps, k: k, ziel: res.g }; s.ph = "shown"; }
    else if (H.length > 14) { s.res[s.i] = { p: 0, give: true, ziel: this.ende(a.gl[s.i]) }; s.ph = "shown"; }
    this.render(L, a);
  },
  ende(g0) { const x = (g0.d - g0.b) / (g0.a - g0.c); return { a: 1, b: 0, c: 0, d: x }; },
  next(L, a) { const s = a.s; s.i++; s.ph = "ask"; s.msg = ""; s.inp = ""; if (s.i >= a.gl.length) { const p = s.res.reduce((x, r) => x + r.p, 0); L.gEnd(p, { r: s.res.filter((r) => r.p === 2).length }); return; } s.hist[s.i] = [a.gl[s.i]]; this.render(L, a); },
  click(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    const o = e.target.closest("[data-twop]"); if (o && s.ph === "ask") { s.op = o.getAttribute("data-twop"); this.render(L, a); return true; }
    if (e.target.closest("[data-twgo]")) { this.apply(L, a); return true; }
    if (e.target.closest("[data-twundo]") && s.ph === "ask") { const H = s.hist[s.i]; if (H.length > 1) H.pop(); s.msg = ""; this.render(L, a); return true; }
    if (e.target.closest("[data-twgive]") && s.ph === "ask") { s.res[s.i] = { p: 0, give: true, ziel: this.ende(a.gl[s.i]) }; s.ph = "shown"; this.render(L, a); return true; }
    if (e.target.closest("[data-twnext]")) { this.next(L, a); return true; }
    return false;
  },
  input(L, e) { const a = L.q.list[0]; if (e.target.id === "le-twin") { a.s.inp = e.target.value; return true; } return false; },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "shown") this.next(L, a); else this.apply(L, a); return true; }
    return false;
  },
  review(L, q) {
    const a = q.list[0], wr = a.gl.map((g, i) => [g, a.s.res[i]]).filter((x) => x[1] && x[1].p < 2);
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(zeile(x[0])) + " <b>x = " + String(loesung(x[1].ziel)).replace("-", "−") + "</b></span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const TERMWAAGE = minispiel({
  id: "term-waage", name: L2("Term-Waage", "Equation balance"), klasse: 7, stufe: null, spiel: SPIEL,
  info: L2("Gleichungen an der Balkenwaage lösen: auf beiden Seiten dasselbe rechnen.", "Solve equations on a balance: do the same to both sides."),
  regeln: L2("5 Gleichungen. Die Waage bleibt nur im Gleichgewicht, wenn du auf beiden Seiten dasselbe rechnest. Wähle ein Rechenzeichen und tipp die Zahl ein (z. B. − 4, dann : 3), bis x allein steht. Auf dem kürzesten Weg (2 Umwege sind erlaubt) gibt es 2 Punkte, mit mehr Schritten 1 Punkt.",
    "5 equations. The balance only stays level if you do the same to both sides. Pick an operation and type the number (e.g. − 4, then ÷ 3) until x stands alone. The shortest way (2 extra steps allowed) earns 2 points, more steps 1 point."),
  stufen: stufen(L2("3x + 4 = 19: erst wegnehmen, dann teilen", "3x + 4 = 19: subtract, then divide"), L2("Auch Minus und Zahl links (15 = 4x − 5)", "Minus and number on the left too (15 = 4x − 5)"), L2("x auf beiden Seiten, negative Lösungen", "x on both sides, negative solutions")),
  erzeugen(R, opt) { const lv = (opt && opt.lvl) | 0; return [{ art: "spiel", gl: [0, 1, 2, 3, 4].map(() => erzeuge(R, lv)) }]; }
});
export const _tw = { rechne, weg, kurz, erzeuge, zeile, geloest };
