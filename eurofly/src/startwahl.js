// ===== startwahl.js · Flughafen und Startbahn wählen (seit Euro Flight Simulator v0.37) =====
// Vor dem Freien Flug (Hauptmenü) und beim Neustart „an anderem Flughafen“: links die Karte mit allen Flughäfen, rechts die Bahnen.
// Jede Bahn hat zwei Richtungen (z. B. 09 / 27). Zu jeder Richtung steht Länge und Wind (Gegenwind ist gut, Rückenwind verlängert den Start).
// Die Wahl wird gemerkt (settings.efStart = { ap, r, e }) und gilt auch für „Neu starten“ und den Testflug aus dem Flugzeug-Ersteller.
import { t, addTexts, L2, el, esc, fmt, clamp, store, KEYS, PR, DEG } from "ef/core.js";
import { analyse, dir8 } from "ef/airport.js";
import { LAYER_COL } from "ef/terrain.js";
import { WIND_DEF } from "ef/wind.js";
import { loadPlanes, savePlanes, startStrecke, KEROSIN, PAX_KG } from "ef/flugzeug.js"; import { fluegelFlaeche, anzahlTriebwerke } from "ef/planemesh.js"; import { flugzeugBild } from "ef/flugbild.js";   /* v0.46: Flugzeugwahl */

addTexts({
  swTitle: L2("Wo möchtest du starten?", "Where do you want to start?"), swSub: L2("Flughafen auf der Karte oder in der Liste wählen, dann die Startrichtung.", "Pick an airport on the map or in the list, then the take-off direction."),
  swTitleF: L2("Freier Flug", "Free flight"), swSubF: L2("Flugzeug, Flughafen und Startrichtung wählen.", "Choose aircraft, airport and take-off direction."), swSitz: L2("{n} Sitze", "{n} seats"), swFr: L2("{n} t Fracht", "{n} t cargo"), swStr: L2("Start ab {l} m", "Take-off from {l} m"), swKurz: L2("zu kurz für {n}", "too short for {n}"),
  swGo: L2("Hier starten", "Start here"), swBack: L2("Abbrechen", "Cancel"), swNone: L2("Auf dieser Karte gibt es noch keinen Flughafen mit Piste. Du startest auf der längsten Straße.", "This map has no airport with a runway yet. You start on the longest road."),
  swRwy: L2("Piste {n}", "Runway {n}"), swDir: L2("Start nach {d}", "Take-off to the {d}"), swHead: L2("Gegenwind {v}", "Headwind {v}"), swTail: L2("Rückenwind {v}", "Tailwind {v}"), swCross: L2("Seitenwind {v}", "Crosswind {v}"), swCalm: L2("kaum Wind", "little wind"), swBest: L2("Empfohlen", "Recommended"),
  swKind_intl: L2("International", "International"), swKind_reg: L2("Regional", "Regional"), swKind_field: L2("Flugplatz", "Airfield"), swLong: L2("Längste Bahn {l} m", "Longest runway {l} m")
});

const flughaefen = (world) => { if (!world.apInfo || !world.apInfo.length) { try { analyse(world); } catch (e) {} } return (world.apInfo || []).filter((f) => f.rwys.length); };
/* Startplatz aus der gemerkten Wahl: { x, z, hdg (rad), name } oder null */
export function gewaehlterStart(world, W) {
  if (!W) return null; const f = flughaefen(world).find((q) => q.ap.id === W.ap); if (!f) return null; const r = f.rwys[W.r] || f.rwys[0], e = r.ends[W.e] || r.ends[0], d = Math.min(60, r.len * 0.1);
  return { x: e.T.x + e.u.x * d, z: e.T.z + e.u.z * d, hdg: Math.atan2(e.u.x, e.u.z), name: f.ap.name + " · " + e.name };
}
/* beste Richtung: am wenigsten Rückenwind, bei Gleichstand die erste */
const windAuf = (e, w) => { if (!w || w.on === false || !(w.spd > 0)) return { kopf: 0, quer: 0 }; const a = (w.dir - e.hdg) * DEG; return { kopf: w.spd * Math.cos(a), quer: w.spd * Math.sin(a) }; };

export class StartWahl {
  /* o: { fertig(wahl), abbruch(), flugzeuge: true = auch das Flugzeug wählen (v0.46) } */
  constructor(app, o) {
    this.app = app; this.o = o; this.world = app.world; this.F = flughaefen(app.world); this.wind = Object.assign({}, WIND_DEF, app.settings.efWind || {});
    const W = app.settings.efStart; this.ap = 0; this.r = 0; this.e = 0;
    if (W && this.F.length) { const i = this.F.findIndex((f) => f.ap.id === W.ap); if (i >= 0) { this.ap = i; this.r = clamp(W.r | 0, 0, this.F[i].rwys.length - 1); this.e = W.e ? 1 : 0; } } else if (this.F.length) { let b = -1; this.F.forEach((f, i) => { const l = Math.max.apply(null, f.rwys.map((q) => q.len)); if (l > b) { b = l; this.ap = i; } }); this.beste(); }
    if (o.flugzeuge) { this.C = loadPlanes(); this.fz = this.C.cur; }
    this.root = el("div", "ef-start", '<div class="ef-stbox' + (this.C ? " ef-stmitf" : "") + '"><header><div><h2>' + t(this.C ? "swTitleF" : "swTitle") + "</h2><p>" + t(this.C ? "swSubF" : "swSub") + '</p></div><button data-sw="x" class="ef-stx" title="' + t("swBack") + '">✕</button></header>' + (this.C ? '<div class="ef-stflz"></div>' : "") + '<div class="ef-stgrid"><canvas class="ef-stmap" width="520" height="520"></canvas><div class="ef-stside"></div></div></div>');
    app.ui.appendChild(this.root); this.cv = this.root.querySelector("canvas"); this.cx = this.cv.getContext("2d"); this.grenzen(); this.grundbild(); this.flotte(); this.seite(); this.karte();
    this.root.addEventListener("click", (e) => { e.stopPropagation(); this.klick(e); }); this.cv.addEventListener("pointermove", (e) => { const i = this.treffer(e); this.cv.style.cursor = i >= 0 ? "pointer" : "default"; if (i !== this.hov) { this.hov = i; this.karte(); } });
    this.onKey = (e) => { if (e.code === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); this.zu(true); } else if (e.code === "Enter") { e.stopImmediatePropagation(); e.preventDefault(); this.los(); } else if (!/^F\d|Tab$/.test(e.code)) e.stopImmediatePropagation(); }; window.addEventListener("keydown", this.onKey, true);
  }
  /* Flugzeuge aus der Liste des Flugzeug-Erstellers, mit Seitenansicht. Startstrecke: voll besetzt, Tank wie beim Start */
  flotte() {
    if (!this.C) return; const nf = (v) => Math.round(v).toLocaleString(PR.lang === "en" ? "en" : "de"), E = this.root.querySelector(".ef-stflz");
    E.innerHTML = this.C.list.map((d, i) => { const s = this.strecke(i), l = d.seats > 0 ? fmt(t("swSitz"), { n: nf(d.seats) }) : fmt(t("swFr"), { n: nf((d.maxPayload || 0) / 1000) }); return '<button data-swf="' + i + '" aria-pressed="' + (i === this.fz) + '"><img alt="" src="' + flugzeugBild(d, 300, 84) + '"><b>' + esc(d.name || "?") + "</b><small>" + l + (isFinite(s) ? " · " + fmt(t("swStr"), { l: nf(Math.ceil(s / 50) * 50) }) : "") + "</small></button>"; }).join("");
    const a = E.querySelector('[aria-pressed="true"]'); if (a) E.scrollLeft = a.offsetLeft - E.clientWidth / 2 + a.offsetWidth / 2;
    E.addEventListener("wheel", (e) => { if (!e.deltaY || E.scrollWidth <= E.clientWidth) return; E.scrollLeft += e.deltaY; e.preventDefault(); }, { passive: false });
  }
  strecke(i) { const S = this.sL || (this.sL = []); if (S[i] == null) { const d = this.C.list[i]; let s = Infinity; try { s = startStrecke(d, Math.max(1, anzahlTriebwerke(d.mdl)), fluegelFlaeche(d.mdl), Math.min(d.mtow || 1e9, d.mass + Math.min(85, d.seats || 0) * PAX_KG + (d.cargo || 0) + d.tank * (d.fuelStart == null ? 50 : d.fuelStart) / 100 * KEROSIN)); } catch (e) {} S[i] = s; } return S[i]; }
  beste() { const f = this.F[this.ap]; if (!f) return; let b = -1e9; f.rwys.forEach((r, i) => r.ends.forEach((e, k) => { const s = Math.min(8, windAuf(e, this.wind).kopf) * 40 + r.len; if (s > b + 1e-6) { b = s; this.r = i; this.e = k; } })); }
  grenzen() {
    const T = this.world.terrain, F = this.F; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; F.forEach((f) => f.rwys.forEach((r) => r.ends.forEach((e) => { x0 = Math.min(x0, e.T.x); x1 = Math.max(x1, e.T.x); z0 = Math.min(z0, e.T.z); z1 = Math.max(z1, e.T.z); })));
    const h = (T.size || 24000) / 2, ox = T.ox || 0, oz = T.oz || 0; if (!F.length) { x0 = ox - h; x1 = ox + h; z0 = oz - h; z1 = oz + h; }
    const s = Math.max(x1 - x0, z1 - z0, 3000) * 1.22; this.B = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: s };
  }
  /* Welt → Kartenbild (Norden oben, +X links wie im PFD und auf der Minimap) */
  pt(x, z) { const n = this.cv.width; return [n / 2 - (x - this.B.x) / this.B.s * n, n / 2 - (z - this.B.z) / this.B.s * n]; }
  grundbild() {
    const n = 130, T = this.world.terrain, env = this.world.env || {}, wY = env.wOn ? +env.wY || 0 : -1e9, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), D = g.createImageData(n, n), st = this.B.s / n, H = new Float32Array((n + 1) * (n + 1)); this.bg = c;
    const X = (i) => this.B.x + this.B.s / 2 - i * st, Z = (j) => this.B.z + this.B.s / 2 - j * st, drin = (x, z) => !T.inside || T.inside(x, z);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = drin(X(i), Z(j)) ? T.heightAt(X(i), Z(j)) : NaN;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const h = H[j * (n + 1) + i], o = (j * n + i) * 4; if (h !== h) { D.data[o] = 24; D.data[o + 1] = 31; D.data[o + 2] = 42; D.data[o + 3] = 255; continue; } let r, q, b;
      if (h < wY) { r = 70; q = 112; b = 138; } else { const C = LAYER_COL[T.layerAt(X(i), Z(j))] || LAYER_COL[0], s = clamp(1 + ((H[j * (n + 1) + i + 1] - h) + (H[(j + 1) * (n + 1) + i] - h)) / st * 0.9, 0.6, 1.3), f = (v) => Math.pow(clamp(v * s, 0, 1), 1 / 2.2) * 255; const m = (f(C.r) + f(C.g) + f(C.b)) / 3; r = f(C.r) * 0.62 + m * 0.2 + 22; q = f(C.g) * 0.62 + m * 0.2 + 28; b = f(C.b) * 0.62 + m * 0.2 + 34; }
      D.data[o] = r; D.data[o + 1] = q; D.data[o + 2] = b; D.data[o + 3] = 255;
    }
    g.putImageData(D, 0, 0);
  }
  karte() {
    const g = this.cx, n = this.cv.width; g.imageSmoothingEnabled = true; g.drawImage(this.bg, 0, 0, n, n); g.fillStyle = "rgba(18,25,36,.18)"; g.fillRect(0, 0, n, n); g.lineCap = "round"; const schild = [];
    this.F.forEach((f, i) => {
      const an = i === this.ap; f.rwys.forEach((r, k) => { const a = this.pt(r.ends[0].T.x, r.ends[0].T.z), b = this.pt(r.ends[1].T.x, r.ends[1].T.z), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, m = Math.max(0, 16 - l) / 2; const sel = an && k === this.r; g.strokeStyle = "rgba(18,25,36,.75)"; g.lineWidth = sel ? 9 : 7; g.beginPath(); g.moveTo(a[0] - dx / l * m, a[1] - dy / l * m); g.lineTo(b[0] + dx / l * m, b[1] + dy / l * m); g.stroke(); g.strokeStyle = sel ? "#F2B391" : an ? "#EAF0F6" : "rgba(234,240,246,.72)"; g.lineWidth = sel ? 5 : 3; g.stroke();
        if (sel) { const e = r.ends[this.e], A = this.pt(e.T.x, e.T.z), u = [-e.u.x, -e.u.z], S = [A[0] + u[0] * 30, A[1] + u[1] * 30]; g.fillStyle = "#F2B391"; g.beginPath(); g.moveTo(S[0] + u[0] * 11, S[1] + u[1] * 11); g.lineTo(S[0] - u[1] * 7 - u[0] * 4, S[1] + u[0] * 7 - u[1] * 4); g.lineTo(S[0] + u[1] * 7 - u[0] * 4, S[1] - u[0] * 7 - u[1] * 4); g.fill(); g.strokeStyle = "rgba(18,25,36,.7)"; g.lineWidth = 1.5; g.stroke(); } });
      const c = this.pt(f.cx, f.cz); g.font = (an ? "700 " : "600 ") + "13px system-ui,sans-serif"; const w = g.measureText(f.ap.name).width + 16; let y = c[1] + 24; const x = clamp(c[0] - w / 2, 4, n - w - 4); while (schild.some((q) => Math.abs(q.y - y) < 24 && x < q.x + q.w && q.x < x + w)) y += 25; y = clamp(y, 4, n - 28); schild.push({ x: x, y: y, w: w, i: i });
      g.fillStyle = an ? "rgba(242,179,145,.96)" : i === this.hov ? "rgba(46,60,79,.95)" : "rgba(24,33,46,.86)"; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, 22, 8) : g.rect(x, y, w, 22); g.fill(); g.fillStyle = an ? "#1B2431" : "#EAF0F6"; g.fillText(f.ap.name, x + 8, y + 15.5);
    });
    this.schild = schild; g.fillStyle = "rgba(234,240,246,.8)"; g.font = "700 12px system-ui,sans-serif"; g.fillText("N", n - 21, 30); g.beginPath(); g.moveTo(n - 17, 6); g.lineTo(n - 22, 17); g.lineTo(n - 12, 17); g.fill();
  }
  treffer(e) { const b = this.cv.getBoundingClientRect(), k = this.cv.width / b.width, x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k; const s = (this.schild || []).find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + 22); if (s) return s.i; let bi = -1, bd = 34; this.F.forEach((f, i) => f.rwys.forEach((r) => { const m = this.pt(r.mid.x, r.mid.z), d = Math.hypot(m[0] - x, m[1] - y); if (d < bd) { bd = d; bi = i; } })); return bi; }
  seite() {
    const S = this.root.querySelector(".ef-stside"), nf = (v) => Math.round(v).toLocaleString(PR.lang === "en" ? "en" : "de"); if (!this.F.length) { S.innerHTML = '<p class="ef-stleer">' + t("swNone") + '</p><button class="ef-pri ef-stgo" data-sw="go">✈ ' + t("swGo") + "</button>"; return; }
    let h = '<div class="ef-stliste">' + this.F.map((f, i) => '<button data-swap="' + i + '" aria-pressed="' + (i === this.ap) + '"><b>' + esc(f.ap.name) + "</b><small>" + t("swKind_" + f.ap.kind) + " · " + fmt(t("swLong"), { l: nf(Math.max.apply(null, f.rwys.map((r) => r.len))) }) + "</small></button>").join("") + "</div>";
    const f = this.F[this.ap]; let bs = -1e9, bk = ""; f.rwys.forEach((r, i) => r.ends.forEach((e, k) => { const s = Math.min(8, windAuf(e, this.wind).kopf) * 40 + r.len; if (s > bs + 1e-6) { bs = s; bk = i + "_" + k; } }));
    h += '<div class="ef-stbahnen">' + f.rwys.map((r, i) => '<div class="ef-stbahn"><h4>' + fmt(t("swRwy"), { n: esc(r.name) }) + " <small>" + nf(r.len) + " m × " + nf(r.w) + " m" + (this.C && r.len < this.strecke(this.fz) ? ' <em class="ef-schl">' + fmt(t("swKurz"), { n: esc(this.C.list[this.fz].name) }) + "</em>" : "") + '</small></h4><div class="ef-stend">' + r.ends.map((e, k) => { const w = windAuf(e, this.wind), kv = Math.abs(w.kopf) >= 2 ? '<i class="' + (w.kopf >= 0 ? "ef-gut" : "ef-schl") + '">' + fmt(t(w.kopf >= 0 ? "swHead" : "swTail"), { v: nf(Math.abs(w.kopf)) + " km/h" }) + "</i>" : ""; const qv = Math.abs(w.quer) >= 4 ? "<i>" + fmt(t("swCross"), { v: nf(Math.abs(w.quer)) + " km/h" }) + "</i>" : ""; return '<button data-swrw="' + i + "_" + k + '" aria-pressed="' + (i === this.r && k === this.e) + '"><b>' + esc(e.name) + "</b><span>" + fmt(t("swDir"), { d: dir8(e.hdg, PR.lang) }) + (bk === i + "_" + k ? ' <em>' + t("swBest") + "</em>" : "") + "</span><small>" + (kv + qv || "<i>" + t("swCalm") + "</i>") + "</small></button>"; }).join("") + "</div></div>").join("") + "</div>";
    S.innerHTML = h + '<button class="ef-pri ef-stgo" data-sw="go">✈ ' + t("swGo") + "</button>";
  }
  klick(e) {
    if (e.target === this.cv) { const i = this.treffer(e); if (i >= 0 && i !== this.ap) { this.ap = i; this.beste(); this.seite(); this.karte(); } return; }
    const fz = e.target.closest("[data-swf]"); if (fz) { this.fz = +fz.getAttribute("data-swf"); this.root.querySelectorAll("[data-swf]").forEach((q) => q.setAttribute("aria-pressed", String(q === fz))); this.seite(); return; }
    const a = e.target.closest("[data-swap]"), r = e.target.closest("[data-swrw]"), b = e.target.closest("[data-sw]");
    if (a) { this.ap = +a.getAttribute("data-swap"); this.beste(); this.seite(); this.karte(); } else if (r) { const q = r.getAttribute("data-swrw").split("_"); this.r = +q[0]; this.e = +q[1]; this.seite(); this.karte(); } else if (b) { if (b.getAttribute("data-sw") === "go") this.los(); else this.zu(true); }
  }
  los() { const f = this.F[this.ap], S = this.app.settings, W = f ? { ap: f.ap.id, r: this.r, e: this.e } : null; if (W) { S.efStart = W; store.set(KEYS.settings, S); } if (this.C && this.fz !== this.C.cur) { this.C.cur = this.fz; savePlanes(this.C); } this.zu(false); this.o.fertig && this.o.fertig(W); }
  zu(ab) { window.removeEventListener("keydown", this.onKey, true); this.root.remove(); this.weg = true; if (ab && this.o.abbruch) this.o.abbruch(); }
}
