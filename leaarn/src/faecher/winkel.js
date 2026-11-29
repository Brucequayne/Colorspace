// ===== faecher/winkel.js · Mathe „Winkel einstellen“ (seit v0.23) =====
// Einen Schenkel mit der Maus (oder den Pfeiltasten) drehen, bis der verlangte Winkel erreicht ist – wie mit dem Geodreieck.
// 5 Winkel, je 2 Punkte. Leicht: Skala mit Zahlen und Anzeige. Mittel: Skala ohne Zahlen, keine Anzeige. Schwer: keine Skala, auch überstumpfe Winkel.
import { L2, t, esc, addTexts } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel } from "le/faecher/spiele.js";

addTexts({
  wkHow: { de: "Zieh den roten Schenkel mit der Maus. Pfeiltasten: 1° (mit Umschalt 10°).", en: "Drag the red arm with the mouse. Arrow keys: 1° (with Shift 10°)." },
  wkSet: { de: "Stelle {w}° ein", en: "Set {w}°" }, wkRes: { de: "Ziel {z}°, du {d}° · {o}° daneben", en: "Target {z}°, you {d}° · {o}° off" }, wkOfN: { de: "Winkel {i} von {n}", en: "Angle {i} of {n}" },
  wkSpitz: { de: "spitzer Winkel (unter 90°)", en: "acute angle (under 90°)" }, wkRecht: { de: "rechter Winkel (90°)", en: "right angle (90°)" }, wkStumpf: { de: "stumpfer Winkel (zwischen 90° und 180°)", en: "obtuse angle (between 90° and 180°)" },
  wkGestreckt: { de: "gestreckter Winkel (180°)", en: "straight angle (180°)" }, wkUeber: { de: "überstumpfer Winkel (über 180°)", en: "reflex angle (over 180°)" }
});

const VW = 360, VH = 230, CX = 180, CY = 200, RR = 150;   // Scheitel unten in der Mitte (Leicht/Mittel)
const VH2 = 280, CY2 = 140, RR2 = 128;                      // Schwer: Scheitel in der Mitte, ganzer Kreis
const art = (w) => (w < 90 ? "wkSpitz" : w === 90 ? "wkRecht" : w < 180 ? "wkStumpf" : w === 180 ? "wkGestreckt" : "wkUeber");
function geo(lvl) { return lvl === 2 ? { h: VH2, cy: CY2, r: RR2 } : { h: VH, cy: CY, r: RR }; }
const pt = (g, w, r) => [CX + r * Math.cos(w * Math.PI / 180), g.cy - r * Math.sin(w * Math.PI / 180)];
function bogen(g, w, r) { if (w <= 0) return ""; if (w >= 359.5) w = 359.5; const p = pt(g, w, r); return "M" + CX + "," + g.cy + " L" + (CX + r) + "," + g.cy + " A" + r + "," + r + " 0 " + (w > 180 ? 1 : 0) + " 0 " + p[0].toFixed(1) + "," + p[1].toFixed(1) + " Z"; }
function skala(g, lvl) {
  if (lvl === 2) return "";
  let s = '<path class="le-wkprot" d="M' + (CX - g.r - 12) + "," + g.cy + " A" + (g.r + 12) + "," + (g.r + 12) + " 0 0 1 " + (CX + g.r + 12) + "," + g.cy + ' Z"/>';
  for (let w = 0; w <= 180; w += 5) {
    const big = w % 10 === 0, a = pt(g, w, g.r + 12), b = pt(g, w, g.r + 12 - (w % 30 === 0 ? 16 : big ? 10 : 5));
    s += '<line class="le-wktick" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"/>';
    if (lvl === 0 && w % 30 === 0) { const c = pt(g, w, g.r - 14); s += '<text class="le-wknum" x="' + c[0].toFixed(1) + '" y="' + (c[1] + 4).toFixed(1) + '">' + w + "</text>"; }
  }
  return s;
}
function svg(a, s) {
  const g = geo(a.lvl), z = a.ziel[s.i], shown = s.ph === "shown", w = s.w, e = pt(g, w, g.r), f = pt(g, 0, g.r);
  const ziel = shown ? pt(g, z, g.r) : null;
  return '<svg class="le-wk" id="le-wksvg" viewBox="0 0 ' + VW + " " + g.h + '" width="' + VW + '">' + skala(g, a.lvl) +
    '<path id="le-wkarc" class="le-wkarc" d="' + bogen(g, w, 46) + '"/>' +
    (shown ? '<path class="le-wkarcz" d="' + bogen(g, z, 62) + '"/><line class="le-wkz" x1="' + CX + '" y1="' + g.cy + '" x2="' + ziel[0].toFixed(1) + '" y2="' + ziel[1].toFixed(1) + '"/>' : "") +
    '<line class="le-wkfix" x1="' + CX + '" y1="' + g.cy + '" x2="' + f[0] + '" y2="' + f[1] + '"/>' +
    '<line id="le-wkarm" class="le-wkarm" x1="' + CX + '" y1="' + g.cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '"/>' +
    '<circle id="le-wkknob" class="le-wkknob" cx="' + e[0].toFixed(1) + '" cy="' + e[1].toFixed(1) + '" r="9"/><circle class="le-wkv" cx="' + CX + '" cy="' + g.cy + '" r="4"/>' +
    (a.lvl === 0 && !shown ? '<text id="le-wkread" class="le-wkread" x="' + CX + '" y="' + (g.cy - 58) + '">' + w + "°</text>" : "") + "</svg>";
}
function punkte(lvl, off) { return lvl === 2 ? (off <= 5 ? 2 : off <= 10 ? 1 : 0) : off <= 2 ? 2 : off <= 5 ? 1 : 0; }

const SPIEL = {
  render(L, a) {
    const s = a.s || (a.s = { i: 0, w: a.start[0], res: [], ph: "ask" }), n = a.ziel.length, shown = s.ph === "shown", z = a.ziel[s.i], r = s.res[s.i];
    const dots = a.ziel.map((x, i) => { const v = s.res[i]; return '<i class="' + (v ? (v.p === 2 ? "le-ok" : v.p ? "le-half" : "le-no") : i === s.i ? "le-now" : "") + '"></i>'; }).join("");
    L.body(L.gHead(t("wkOfN").replace("{i}", s.i + 1).replace("{n}", n)) + '<div class="le-dots">' + dots + "</div>" +
      '<div class="le-wkbox"><h3 class="le-wkt">' + t("wkSet").replace("{w}", z) + "</h3>" + svg(a, s) +
      (shown ? '<div class="le-mcxe ' + (r.p === 2 ? "le-vg" : "le-vb") + '"><b>' + esc(t("wkRes").replace("{z}", z).replace("{d}", r.d).replace("{o}", r.off)) + "</b> " + esc(z + "° = " + t(art(z))) + "</div>"
        : '<p class="le-dim">' + t("wkHow") + "</p>") +
      '<div class="le-btns">' + (shown ? '<button class="le-pri le-vgo" data-wknext="1">' + t("msNext") + " ↵</button>" : '<button class="le-pri le-vgo" data-wkchk="1">' + t("msCheck") + " ↵</button>") + "</div></div>");
    if (!shown) this.bind(L, a);
  },
  // Ziehen: direkt an der SVG, ohne alles neu zu zeichnen
  bind(L, a) {
    const el = L.root.querySelector("#le-wksvg"); if (!el) return; const g = geo(a.lvl);
    const winkel = (ev) => {
      const rc = el.getBoundingClientRect(), x = (ev.clientX - rc.left) / rc.width * VW - CX, y = g.cy - (ev.clientY - rc.top) / rc.height * g.h;
      let w = Math.round(Math.atan2(y, x) * 180 / Math.PI); if (w < 0) w += 360;
      if (a.lvl < 2 && w > 180) w = w > 270 ? 0 : 180;
      return w % 360;
    };
    let drag = false;
    el.addEventListener("pointerdown", (ev) => { drag = true; try { el.setPointerCapture(ev.pointerId); } catch (e) { } this.set(L, a, winkel(ev)); ev.preventDefault(); });
    el.addEventListener("pointermove", (ev) => { if (drag) this.set(L, a, winkel(ev)); });
    const up = () => { drag = false; }; el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  },
  set(L, a, w) {
    const s = a.s; if (s.ph !== "ask") return; s.w = w; const g = geo(a.lvl), e = pt(g, w, g.r), q = (id) => L.root.querySelector(id);
    const arm = q("#le-wkarm"), kn = q("#le-wkknob"), arc = q("#le-wkarc"), rd = q("#le-wkread");
    if (arm) { arm.setAttribute("x2", e[0].toFixed(1)); arm.setAttribute("y2", e[1].toFixed(1)); }
    if (kn) { kn.setAttribute("cx", e[0].toFixed(1)); kn.setAttribute("cy", e[1].toFixed(1)); }
    if (arc) arc.setAttribute("d", bogen(g, w, 46)); if (rd) rd.textContent = w + "°";
  },
  check(L, a) {
    const s = a.s; if (s.ph !== "ask") return; const z = a.ziel[s.i], off = Math.min(Math.abs(s.w - z), 360 - Math.abs(s.w - z));
    s.res[s.i] = { d: s.w, off: off, p: punkte(a.lvl, off) }; s.ph = "shown"; this.render(L, a);
  },
  next(L, a) { const s = a.s; s.i++; s.ph = "ask"; if (s.i >= a.ziel.length) { L.gEnd(s.res.reduce((x, r) => x + r.p, 0), { r: s.res.filter((r) => r.p === 2).length }); return; } s.w = a.start[s.i]; this.render(L, a); },
  click(L, e) {
    const a = L.q.list[0]; if (!a.s) return false;
    if (e.target.closest("[data-wkchk]")) { this.check(L, a); return true; }
    if (e.target.closest("[data-wknext]")) { this.next(L, a); return true; }
    return false;
  },
  key(L, e) {
    const a = L.q.list[0], s = a.s; if (!s) return false;
    if (e.code === "Enter" || e.code === "NumpadEnter") { if (s.ph === "shown") this.next(L, a); else this.check(L, a); return true; }
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.code];
    if (d && s.ph === "ask") { const max = a.lvl === 2 ? 360 : 181; let w = s.w + d * (e.shiftKey ? 10 : 1); if (a.lvl === 2) w = (w + 360) % 360; else w = Math.max(0, Math.min(180, w)); this.set(L, a, w % max); return true; }
    return false;
  },
  review(L, q) {
    const a = q.list[0], wr = a.ziel.map((z, i) => [z, a.s.res[i]]).filter((x) => x[1] && x[1].p < 2);
    return "<h4>" + t("lMist") + "</h4>" + (wr.length ? '<div class="le-mist">' + wr.map((x) => "<span>" + esc(t("wkRes").replace("{z}", x[0]).replace("{d}", x[1].d).replace("{o}", x[1].off)) + "</span>").join("") + "</div>" : '<p class="le-good">' + t("lNoMist") + "</p>");
  }
};

export const WINKEL = minispiel({
  id: "winkel-einstellen", name: L2("Winkel einstellen", "Set the angle"), klasse: 6, stufe: null, spiel: SPIEL,
  info: L2("Den Schenkel drehen, bis der Winkel stimmt – wie mit dem Geodreieck.", "Turn the arm until the angle is right, like with a protractor."),
  regeln: L2("5 Winkel. Dreh den roten Schenkel mit der Maus (oder mit den Pfeiltasten), bis der verlangte Winkel erreicht ist, dann „Prüfen“. Auf Leicht und Mittel gibt es bis 2° daneben 2 Punkte und bis 5° noch 1 Punkt. Auf Schwer ohne Skala gilt 5° bzw. 10°.",
    "5 angles. Turn the red arm with the mouse (or the arrow keys) until it shows the angle asked for, then “Check”. On easy and medium up to 2° off gives 2 points, up to 5° gives 1 point. On hard, without a scale, it's 5° and 10°."),
  stufen: stufen(L2("Skala mit Zahlen und Gradanzeige, Zehnerwinkel", "Scale with numbers and readout, multiples of 10"), L2("Skala ohne Zahlen, keine Anzeige, Fünferwinkel", "Scale without numbers, no readout, multiples of 5"), L2("Keine Skala, auch überstumpfe Winkel bis 350°", "No scale, reflex angles up to 350° too")),
  erzeugen(R, opt) {
    const lv = (opt && opt.lvl) | 0, pool = [];
    if (lv === 0) for (let w = 20; w <= 170; w += 10) pool.push(w); else if (lv === 1) for (let w = 15; w <= 175; w += 5) if (w % 10) pool.push(w); else pool.push(w);
    else for (let w = 15; w <= 345; w += 5) if (w !== 180 && w !== 90) pool.push(w);
    let ziel = shuffle(pool, R).slice(0, 5);
    if (lv === 2 && !ziel.some((w) => w > 180)) ziel[0] = 200 + 5 * Math.floor(R() * 29);
    const start = ziel.map((z) => { for (let v = 0; v < 50; v++) { const w = lv === 2 ? Math.floor(R() * 72) * 5 : Math.floor(R() * 19) * 10; if (Math.abs(w - z) >= 35) return w; } return 0; });
    return [{ art: "spiel", lvl: lv, ziel: ziel, start: start }];
  }
});
