// ===== faecher/winkel.js · Mathe „Winkel messen“ mit Geodreieck (seit v0.28, vorher „Winkel einstellen“ seit v0.23) =====
// In einem Dreieck oder Viereck ist ein Winkel markiert. Das Geodreieck liegt daneben: mit der Maus ziehen, mit dem Mausrad
// in 1°-Schritten drehen (Umschalt: 10°), am Scheitel ansetzen und ablesen. Den Wert eintippen, Enter prüft.
// Alle Kanten haben ganzzahlige Richtungen, so lässt sich das Geodreieck mit 1°-Schritten genau anlegen.
// 5 Winkel, je 2 Punkte. Leicht: Dreiecke, Fünferwinkel, Geodreieck rastet am Eckpunkt ein. Mittel: Dreiecke und Vierecke, jeder Winkel.
// Schwer: auch eingedrückte Vierecke mit überstumpfem Winkel (über 180°), kein Einrasten, Geodreieck liegt schräg.
import { L2, t, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  wkHow: { de: "Geodreieck ziehen, mit dem Mausrad drehen (1°, mit Umschalt 10°). Die Null in der Mitte der langen Kante auf den Scheitel setzen, die Kante auf einen Schenkel legen und am anderen Schenkel ablesen.", en: "Drag the set square, turn it with the mouse wheel (1°, with Shift 10°). Put the zero in the middle of the long edge on the vertex, lay the edge along one arm and read the value at the other arm." },
  wkAsk: { de: "Miss den Winkel α bei {p}", en: "Measure the angle α at {p}" }, wkDrei: { de: "Dreieck", en: "Triangle" }, wkVier: { de: "Viereck", en: "Quadrilateral" },
  wkIn: { de: "α =", en: "α =" }, wkRot: { de: "drehen", en: "turn" }, wkReset: { de: "Geodreieck zurücklegen", en: "Put set square back" },
  wkRes: { de: "Ziel {z}°, du {d}° · {o}° daneben", en: "Target {z}°, you {d}° · {o}° off" }, wkOfN: { de: "Winkel {i} von {n}", en: "Angle {i} of {n}" },
  wkReflex: { de: "Tipp: Über 180° misst man den Rest bis 360° und rechnet 360° minus Rest.", en: "Tip: above 180° measure the rest up to 360° and take 360° minus the rest." },
  wkSpitz: { de: "spitzer Winkel (unter 90°)", en: "acute angle (under 90°)" }, wkRecht: { de: "rechter Winkel (90°)", en: "right angle (90°)" }, wkStumpf: { de: "stumpfer Winkel (zwischen 90° und 180°)", en: "obtuse angle (between 90° and 180°)" },
  wkUeber: { de: "überstumpfer Winkel (über 180°)", en: "reflex angle (over 180°)" }
});

const VW = 680, VH = 440, GL = 180, RAD = Math.PI / 180;   // Zeichenfläche; halbe Länge der Geodreieck-Kante
const art = (w) => (w < 90 ? "wkSpitz" : w === 90 ? "wkRecht" : w < 180 ? "wkStumpf" : "wkUeber");
const dir = (h) => [Math.cos(h * RAD), -Math.sin(h * RAD)];   // Richtung h (Grad, gegen den Uhrzeigersinn) in Bildschirm-Koordinaten
const f1 = (v) => v.toFixed(1);

// ---------- Figuren ----------
// Ecken gegen den Uhrzeigersinn: Kante i geht von P[i] nach P[i+1] mit Richtung h[i]; an jeder Ecke Linksknick um 180° − Innenwinkel
function figur(R, kind, lvl) {
  for (let tries = 0; tries < 400; tries++) {
    const st = lvl === 0 ? 5 : 1, ri = (a, b) => a + st * Math.floor(R() * ((b - a) / st + 1));
    let ang, len;
    if (kind === 3) {
      const a0 = ri(lvl === 0 ? 30 : 22, 115), a1 = ri(lvl === 0 ? 30 : 22, Math.min(120, 158 - a0)); ang = [a0, a1, 180 - a0 - a1];
      if (ang[2] < 22) continue;
      len = [Math.sin(ang[2] * RAD), Math.sin(ang[0] * RAD), Math.sin(ang[1] * RAD)];   // Sinussatz: Seite gegenüber dem Winkel
    } else {
      const konkav = kind === 5;
      if (konkav) { const big = ri(195, 235), r3 = 360 - big; const x = ri(28, r3 - 70), y = ri(28, r3 - x - 28); ang = shuffle([big, x, y, r3 - x - y], R); if (Math.min(...ang) < 28) continue; }
      else { const a = ri(55, 130), b = ri(55, 130), c = ri(55, Math.min(140, 360 - a - b - 55)); ang = [a, b, c, 360 - a - b - c]; if (ang[3] < 55 || ang[3] > 140) continue; }
      len = null;
    }
    const n = ang.length, h = [Math.floor(R() * 360)]; for (let i = 1; i < n; i++) h.push(h[i - 1] + 180 - ang[i]);
    if (!len) {   // Viereck: l0, l1 wählen, l2 und l3 aus der Schließbedingung
      const l0 = 0.7 + R() * 0.6, l1 = 0.7 + R() * 0.6, u = [0, 1, 2, 3].map((i) => dir(h[i])), bx = -(l0 * u[0][0] + l1 * u[1][0]), by = -(l0 * u[0][1] + l1 * u[1][1]);
      const det = u[2][0] * u[3][1] - u[3][0] * u[2][1]; if (Math.abs(det) < 1e-3) continue;
      const l2 = (bx * u[3][1] - u[3][0] * by) / det, l3 = (u[2][0] * by - bx * u[2][1]) / det;
      len = [l0, l1, l2, l3]; if (Math.min(...len) < 0.35 || Math.max(...len) / Math.min(...len) > 3.2) continue;
    }
    let P = [[0, 0]]; for (let i = 0; i < n - 1; i++) { const d = dir(h[i]); P.push([P[i][0] + d[0] * len[i], P[i][1] + d[1] * len[i]]); }
    if (n === 4 && kreuzt(P)) continue;
    // markierter Winkel: bei eingedrückten Vierecken der überstumpfe, sonst zufällig
    const m = kind === 5 ? ang.findIndex((a) => a > 180) : Math.floor(R() * n);
    // einpassen: Fläche 620 × 380, am markierten Scheitel müssen beide Schenkel lang genug zum Ablesen sein
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), w = Math.max(...xs) - Math.min(...xs), hh = Math.max(...ys) - Math.min(...ys);
    const sc = Math.min(600 / w, 360 / hh), ox = (VW - w * sc) / 2 - Math.min(...xs) * sc, oy = (VH - hh * sc) / 2 - Math.min(...ys) * sc;
    P = P.map((p) => [p[0] * sc + ox, p[1] * sc + oy]);
    const prev = P[(m + n - 1) % n], next = P[(m + 1) % n], dm = (q) => Math.hypot(q[0] - P[m][0], q[1] - P[m][1]);
    if (Math.min(dm(prev), dm(next)) < 150) continue;
    return { P: P, ang: ang, h: h.map((x) => ((x % 360) + 360) % 360), m: m, n: n };
  }
  return null;
}
function kreuzt(P) {   // schneiden sich gegenüberliegende Kanten? (nur Vierecke)
  const s = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const x = (a, b, c, d) => s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0;
  return x(P[0], P[1], P[2], P[3]) || x(P[1], P[2], P[3], P[0]);
}
function bogen(F, r) {
  const p = F.P[F.m], a = F.ang[F.m], h = F.h[F.m], s = dir(h), e = dir(h + a);
  return "M" + f1(p[0]) + "," + f1(p[1]) + " L" + f1(p[0] + s[0] * r) + "," + f1(p[1] + s[1] * r) + " A" + r + "," + r + " 0 " + (a > 180 ? 1 : 0) + " 0 " + f1(p[0] + e[0] * r) + "," + f1(p[1] + e[1] * r) + " Z";
}

// ---------- Geodreieck (lokal: Null im Ursprung, lange Kante auf der x-Achse, Spitze oben) ----------
let GEO = null;
function geoSvg() {
  if (GEO) return GEO;
  let s = '<polygon class="le-gdbody" points="' + -GL + ",0 " + GL + ",0 0," + -GL + '"/>';
  s += '<polygon class="le-gdhole" points="-16,-136 16,-136 0,-152"/>';
  for (let c = -8; c <= 8; c++) { const x = c * 20; s += '<line class="le-gdmm" x1="' + x + '" y1="0" x2="' + x + '" y2="' + (c % 5 ? -7 : -11) + '"/>'; if (c && c % 2 === 0) s += '<text class="le-gdcm" x="' + x + '" y="-14">' + Math.abs(c) + "</text>"; if (c < 8) s += '<line class="le-gdmm" x1="' + (x + 10) + '" y1="0" x2="' + (x + 10) + '" y2="-4"/>'; }
  for (let w = 0; w <= 180; w++) {
    const big = w % 10 === 0, mid = w % 5 === 0, c = Math.cos(w * RAD), sn = -Math.sin(w * RAD), r1 = 122, r0 = big ? 104 : mid ? 110 : 115;
    s += '<line class="' + (big ? "le-gdt le-gdtb" : "le-gdt") + '" x1="' + f1(c * r0) + '" y1="' + f1(sn * r0) + '" x2="' + f1(c * r1) + '" y2="' + f1(sn * r1) + '"/>';
    if (big && w > 0 && w < 180) { s += '<text class="le-gdn" x="' + f1(c * 94) + '" y="' + f1(sn * 94 + 3.5) + '">' + w + '</text><text class="le-gdn2" x="' + f1(c * 80) + '" y="' + f1(sn * 80 + 3) + '">' + (180 - w) + "</text>"; }
  }
  s += '<line class="le-gd0" x1="0" y1="0" x2="0" y2="-26"/><circle class="le-gd0c" cx="0" cy="0" r="3.5"/>';
  return (GEO = s);
}
const gdTf = (g) => "translate(" + f1(g.x) + "," + f1(g.y) + ") rotate(" + -g.a + ")";
function gdStart(lvl, R) { return { x: VW - 200, y: VH - 24, a: lvl === 2 ? 5 + Math.floor(R() * 60) : 0 }; }

function svg(a, s) {
  const F = a.fig[s.i], shown = s.ph === "shown", lab = "ABCD";
  let o = '<svg class="le-gdsvg" id="le-gdsvg" viewBox="0 0 ' + VW + " " + VH + '">';
  o += '<polygon class="le-gdfig" points="' + F.P.map((p) => f1(p[0]) + "," + f1(p[1])).join(" ") + '"/>';
  o += '<path class="le-gdarc" d="' + bogen(F, 30) + '"/>';
  const hm = F.h[F.m] + F.ang[F.m] / 2, la = dir(hm), pm = F.P[F.m];
  o += '<text class="le-gdal" x="' + f1(pm[0] + la[0] * 46) + '" y="' + f1(pm[1] + la[1] * 46 + 6) + '">α</text>';
  // Eckpunkte beschriften (nach außen)
  const cx = F.P.reduce((x, p) => x + p[0], 0) / F.n, cy = F.P.reduce((x, p) => x + p[1], 0) / F.n;
  F.P.forEach((p, i) => { let dx = p[0] - cx, dy = p[1] - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; if (F.ang[i] > 180) { dx = -dx; dy = -dy; } o += '<circle class="le-gdpt" cx="' + f1(p[0]) + '" cy="' + f1(p[1]) + '" r="3.5"/><text class="le-gdlab" x="' + f1(p[0] + dx * 18) + '" y="' + f1(p[1] + dy * 18 + 6) + '">' + lab[i] + "</text>"; });
  o += '<g id="le-gd" class="le-gd" transform="' + gdTf(s.gd) + '">' + geoSvg() + "</g>";
  if (shown) { const sx = pm[0] + la[0] * 64, sy = pm[1] + la[1] * 64; o += '<path class="le-gdarc2" d="' + bogen(F, 30) + '"/><rect class="le-gdsolb" x="' + f1(sx - 26) + '" y="' + f1(sy - 13) + '" width="52" height="24"/><text class="le-gdsol" x="' + f1(sx) + '" y="' + f1(sy + 5) + '">' + F.ang[F.m] + "°</text>"; }   // Lösung über dem Geodreieck
  return o + "</svg>";
}
function punkte(lvl, off) { return lvl === 0 ? (off <= 2 ? 2 : off <= 5 ? 1 : 0) : off <= 1 ? 2 : off <= 3 ? 1 : 0; }

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { i: 0, res: [], ph: "ask", gd: Object.assign({}, a.gd0) }), n = a.fig.length, shown = s.ph === "shown", F = a.fig[s.i], r = s.res[s.i], z = F.ang[F.m];
    const dots = a.fig.map((x, i) => { const v = s.res[i]; return '<i class="' + (v ? (v.p === 2 ? "le-ok" : v.p ? "le-half" : "le-no") : i === s.i ? "le-now" : "") + '"></i>'; }).join("");
    L.body(L.gHead(t("wkOfN").replace("{i}", s.i + 1).replace("{n}", n)) + '<div class="le-dots">' + dots + "</div>" +
      '<div class="le-wkbox le-gdbox"><h3 class="le-wkt">' + esc(t("wkAsk").replace("{p}", "ABCD"[F.m])) + ' <small>' + t(F.n === 3 ? "wkDrei" : "wkVier") + "</small></h3>" + svg(a, s) +
      '<div class="le-gdbar"><button data-gdr="1" title="' + t("wkRot") + ' +1°">⟲ 1°</button><button data-gdr="-1" title="' + t("wkRot") + ' −1°">⟳ 1°</button><button data-gdreset="1">' + t("wkReset") + "</button>" +
      '<span class="le-sp"></span><label class="le-gdin">' + t("wkIn") + ' <input id="le-gdin" type="text" inputmode="numeric" autocomplete="off" maxlength="5"' + (shown ? ' disabled value="' + r.d + '"' : "") + "> °</label></div>" +
      (shown ? '<div class="le-mcxe ' + (r.p === 2 ? "le-vg" : "le-vb") + '"><b>' + esc(t("wkRes").replace("{z}", z).replace("{d}", r.d).replace("{o}", r.off)) + "</b> " + esc(z + "° = " + t(art(z))) + (z > 180 && r.p < 2 ? " " + esc(t("wkReflex")) : "") + "</div>"
        : '<p class="le-dim">' + t("wkHow") + "</p>") +
      '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-wknext="1">' + t("msNext") + " ↵</button>" : '<button class="le-pri le-vgo" data-wkchk="1">' + t("msCheck") + " ↵</button>") + "</div></div>");
    this.bind(L, a);
    const inp = L.root.querySelector("#le-gdin"); if (inp && !shown) try { inp.focus({ preventScroll: true }); } catch (e) { }
  },
  // Geodreieck ziehen (am Körper) und drehen (Mausrad über der Zeichnung) – direkt an der SVG, ohne neu zu zeichnen
  bind(L, a) {
    const el = L.root.querySelector("#le-gdsvg"), g = L.root.querySelector("#le-gd"); if (!el || !g) return; const s = a.s;
    const pos = (ev) => { const M = el.getScreenCTM(), p = el.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const q = M ? p.matrixTransform(M.inverse()) : p; return [q.x, q.y]; };
    let drag = null;
    g.addEventListener("pointerdown", (ev) => { const p = pos(ev); drag = { dx: s.gd.x - p[0], dy: s.gd.y - p[1] }; try { g.setPointerCapture(ev.pointerId); } catch (e) { } g.classList.add("le-gdgrab"); ev.preventDefault(); });
    g.addEventListener("pointermove", (ev) => { if (!drag) return; const p = pos(ev); s.gd.x = Math.max(0, Math.min(VW, p[0] + drag.dx)); s.gd.y = Math.max(0, Math.min(VH, p[1] + drag.dy)); this.snap(a, false); g.setAttribute("transform", gdTf(s.gd)); });
    const up = () => { if (!drag) return; drag = null; g.classList.remove("le-gdgrab"); this.snap(a, true); g.setAttribute("transform", gdTf(s.gd)); };
    g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (ev) => { ev.preventDefault(); this.turn(L, a, (ev.deltaY < 0 ? 1 : -1) * (ev.shiftKey ? 10 : 1)); }, { passive: false });
  },
  // Einrasten am Eckpunkt (nicht auf Schwer): beim Loslassen in 14 px Umkreis
  snap(a, drop) {
    if (a.lvl === 2 || !drop) return; const s = a.s, F = a.fig[s.i];
    for (const p of F.P) if (Math.hypot(p[0] - s.gd.x, p[1] - s.gd.y) < 14) { s.gd.x = p[0]; s.gd.y = p[1]; return; }
  },
  turn(L, a, d) { const s = a.s; s.gd.a = ((s.gd.a + d) % 360 + 360) % 360; const g = L.root.querySelector("#le-gd"); if (g) g.setAttribute("transform", gdTf(s.gd)); },
  check(L, a) {
    const s = a.s; if (s.ph !== "ask") return; const inp = L.root.querySelector("#le-gdin"), v = parseFloat(String(inp ? inp.value : "").replace(",", "."));
    if (!isFinite(v)) { if (inp) { inp.classList.add("le-bad"); inp.focus(); } return; }
    const z = a.fig[s.i].ang[a.fig[s.i].m], d = Math.round(v * 10) / 10, off = Math.round(Math.abs(d - z) * 10) / 10;
    s.res[s.i] = { d: d, off: off, p: punkte(a.lvl, off) }; s.ph = "shown"; this.render(L, a);
  },
  next(L, a) { const s = a.s; s.i++; s.ph = "ask"; if (s.i >= a.fig.length) { L.gEnd(s.res.reduce((x, r) => x + r.p, 0), { r: s.res.filter((r) => r.p === 2).length }); return; } s.gd = Object.assign({}, a.gd0); this.render(L, a); },
  click(L, e) {
    const a = L.q.list[0]; if (!a.s) return false;
    if (e.target.closest("[data-wkchk]")) { this.check(L, a); return true; }
    if (e.target.closest("[data-wknext]")) { this.next(L, a); return true; }
    const r = e.target.closest("[data-gdr]"); if (r) { this.turn(L, a, +r.getAttribute("data-gdr")); return true; }
    if (e.target.closest("[data-gdreset]")) { a.s.gd = Object.assign({}, a.gd0); const g = L.root.querySelector("#le-gd"); if (g) g.setAttribute("transform", gdTf(a.s.gd)); return true; }
    return false;
  },
  input(L, e) { if (e.target.id === "le-gdin") { e.target.classList.remove("le-bad"); return true; } return false; },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "shown") this.next(L, a); else this.check(L, a); return true; }
    return false;
  },
  review(L, q) {
    const a = q.list[0], wr = a.fig.map((F, i) => [F.ang[F.m], a.s.res[i]]).filter((x) => x[1] && x[1].p < 2);
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(t("wkRes").replace("{z}", x[0]).replace("{d}", x[1].d).replace("{o}", x[1].off)) + "</span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const WINKEL = minispiel({
  id: "winkel-einstellen", name: L2("Winkel messen", "Measure angles"), klasse: 6, stufe: null, spiel: SPIEL,
  info: L2("Winkel in Dreiecken und Vierecken mit dem Geodreieck messen.", "Measure angles in triangles and quadrilaterals with a set square."),
  regeln: L2("5 Figuren. Zieh das Geodreieck mit der Maus und dreh es mit dem Mausrad in 1°-Schritten (Umschalt: 10°). Setz die Null in der Mitte der langen Kante auf den Scheitel des Winkels α, leg die Kante auf einen Schenkel und lies am anderen Schenkel ab. Wert eintippen, Enter prüft. Leicht: bis 2° daneben 2 Punkte, bis 5° 1 Punkt. Mittel und Schwer: bis 1° daneben 2 Punkte, bis 3° 1 Punkt.",
    "5 shapes. Drag the set square with the mouse and turn it with the mouse wheel in 1° steps (Shift: 10°). Put the zero in the middle of the long edge on the vertex of angle α, lay the edge along one arm and read the value at the other arm. Type the value, Enter checks. Easy: up to 2° off gives 2 points, up to 5° gives 1 point. Medium and hard: up to 1° off gives 2 points, up to 3° gives 1 point."),
  stufen: stufen(L2("Dreiecke, Fünferwinkel, Geodreieck rastet am Eckpunkt ein", "Triangles, multiples of 5, set square snaps to the corner"), L2("Dreiecke und Vierecke, jeder Winkel", "Triangles and quadrilaterals, any angle"), L2("Auch eingedrückte Vierecke mit Winkeln über 180°, kein Einrasten", "Also dented quadrilaterals with angles over 180°, no snapping")),
  erzeugen(R, opt) {
    const lv = (opt && opt.lvl) | 0;
    const kinds = lv === 0 ? [3, 3, 3, 3, 3] : lv === 1 ? shuffle([3, 3, 4, 4, 4], R) : shuffle([3, 4, 4, 5, 5], R);
    const fig = kinds.map((k) => figur(R, k, lv) || figur(R, 3, lv));
    return [{ art: "spiel", lvl: lv, fig: fig, gd0: gdStart(lv, R) }];
  }
});
