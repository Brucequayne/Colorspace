// ===== ueberlast.js · Schaden durch zu hohes Tempo an Fahrwerk, Klappen und Luftbremsen (seit Euro Flight Simulator v0.39.4) =====
// Jedes Fahrwerksbein, jede Klappe und jede Luftbremse (links und rechts getrennt) hat einen eigenen Wert von 100 bis 0 %.
//  · Grenze Vo = Overspeed-Warnung (60 % der Höchstgeschwindigkeit, angezeigtes Tempo). Der Schaden läuft stetig, solange das Teil draußen und das Tempo zu hoch ist.
//  · Fahrwerk, Klappen ab Stufe 2, Luftbremsen ab ½: ab Vo. Nur wenig ausgefahren (Klappen 1, Luftbremsen bis ¼): erst ab 15 % über Vo. Dazwischen gleitend.
//  · Rate in % pro Sekunde: wächst mit dem Ausschlag (voll ausgefahren am meisten) und mit dem Tempo darüber (+10 % Tempo ≈ doppelt so schnell). Jedes Teil ist etwas anders stabil (±25 %).
//  · Unter 50 %: Gefahr, dass das Teil klemmt (beim Fahren des Hebels oder unter Last). Es bleibt dann stehen, wo es ist. Bei 0 % bricht es ab und fällt als Trümmerteil.
// Klemmende oder fehlende Klappen wirken nur noch anteilig; ist eine Seite anders als die andere, rollt das Flugzeug.
// Werte stehen in zustand.js (z.tl, je Flugzeug gespeichert), Wartung macht alles heil. u.log merkt sich je Flug, wann etwas geklemmt hat oder gebrochen ist (Replay).
import * as THREE from "three";
import { addTexts, t, L2, clamp } from "ef/core.js";
import { TeilAnim, teilX, teilBox } from "ef/klappen.js";

addTexts({
  ulFlap: L2("Klappe {n}", "Flap {n}"), ulBrake: L2("Luftbremse {n}", "Airbrake {n}"), ulFlap1: L2("Klappen", "Flaps"), ulBrake1: L2("Luftbremsen", "Airbrakes"), ulL: L2("links", "left"), ulR: L2("rechts", "right"),
  ulGearN: L2("Bugrad", "Nose gear"), ulGearM: L2("Hauptfahrwerk", "Main gear"), ulHead: L2("Fahrwerk, Klappen, Luftbremsen", "Gear, flaps, airbrakes"),
  ulJam: L2("{n} klemmt", "{n} is stuck"), ulOff: L2("{n} ist abgebrochen", "{n} broke off"), ulTJam: L2("KLEMMT", "STUCK"), ulTOff: L2("ABGEBROCHEN", "BROKEN OFF"),
  ulWbein: L2("FAHRWERK ÜBERLASTET – LANGSAMER", "GEAR OVERLOADED – SLOW DOWN"), ulWflap: L2("KLAPPEN ÜBERLASTET – LANGSAMER", "FLAPS OVERLOADED – SLOW DOWN"), ulWbrake: L2("LUFTBREMSEN ÜBERLASTET – LANGSAMER", "AIRBRAKES OVERLOADED – SLOW DOWN"),
  ulWjam: L2("{n} KLEMMT", "{n} STUCK"), ulWoff: L2("{n} FEHLT", "{n} MISSING"), ulWn: L2("{n} TEILE DEFEKT", "{n} PARTS FAILED"),
  ulLim: L2("Tempo-Grenzen: {a} km/h für Fahrwerk, Klappen ab Stufe 2 und Luftbremsen · {b} km/h für Klappen 1 und Luftbremsen bis ¼", "Speed limits: {a} km/h for gear, flaps from stage 2 and airbrakes · {b} km/h for flaps 1 and airbrakes up to ¼")
});
const lerp = (a, b, u) => a + (b - a) * u, hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return (h * 0.6180339) % 1; };
export const VO = 0.6, VO_KLEIN = 1.15;   /* Grenze als Anteil von vmax (wie die Overspeed-Warnung); wenig ausgefahren: 15 % darüber */
/* Grenze (Vielfaches von Vo) und Grundrate (% pro Sekunde) nach Ausschlag s (0…1) */
export const grenze = (art, s) => (art === "bein" ? 1 : lerp(VO_KLEIN, 1, clamp((s - 0.25) / 0.25, 0, 1)));
export const rate = (art, s, r) => { const x = r - grenze(art, s); if (x < 0 || s < 0.02) return 0; return (art === "bein" ? 0.8 : lerp(art === "flap" ? 0.3 : 0.25, art === "flap" ? 1.3 : 1.1, clamp((s - 0.25) / 0.75, 0, 1))) * (1 + 9 * x); };

export class Ueberlast {
  constructor(F) {
    this.F = F; const P = F.P, Z = F.Z; this.U = []; this.an = {}; this.last = {}; this.def = false; this.k = null;
    const neu = (o) => { o.h = 0.75 + 0.5 * hash(F.d.name + o.key); o.log = []; o.zA = null; o.kt = null; this.U.push(o); return o; };
    P.legs.forEach((L, i) => neu({ key: "g" + i, art: "bein", i: i, nose: L.nose, s: L.nose ? 0 : L.A[0] + F.M.cg[0] > 0.3 ? 1 : L.A[0] + F.M.cg[0] < -0.3 ? -1 : 0 }));
    ["flap", "brake"].forEach((art) => {
      const L = []; (P.teile || []).forEach((an, qi) => { if (an.pt.t === art) L.push([an, qi]); });
      if (!L.length) { [1, -1].forEach((s) => neu({ key: art[0] + "v" + (s > 0 ? "L" : "R"), art: art, n: 0, s: s, w: 1, m: [] })); return; }   /* Modell ohne sichtbare Teile: je Seite ein gedachtes */
      L.forEach((q, n) => { const x = teilX(q[0].pt), b = teilBox(q[0].pt), A = {}; [1, -1].forEach((s) => { A[s] = neu({ key: art[0] + n + (s > 0 ? "L" : "R"), art: art, n: L.length > 1 ? n + 1 : 0, s: s, w: Math.max(0.1, (x[1] - x[0]) * (b.z1 - b.z0)), an: q[0], m: (Z.klMesh || []).filter((k) => k.qi === q[1] && k.s === s) }); }); this.an[q[1]] = A; });
    });
    /* v0.39.5: Flaptracks folgen ihrer Klappe, auch wenn sie klemmt, und brechen mit ihr ab (klMesh in zerstoerung.js) */
    (P.teile || []).forEach((an, qi) => { if (an.kl) this.an[qi] = this.an[P.teile.findIndex((q) => q.pt === an.kl)]; });
    this.reset();
  }
  st(u) { const T = this.F.z.tl; return T[u.key] || (T[u.key] = { v: 100, f: null }); }
  name(u) { const s = u.s ? " " + t(u.s > 0 ? "ulL" : "ulR") : ""; return u.art === "bein" ? t(u.nose ? "ulGearN" : "ulGearM") + s : (u.n ? t(u.art === "flap" ? "ulFlap" : "ulBrake").replace("{n}", u.n) : t(u.art === "flap" ? "ulFlap1" : "ulBrake1")) + s; }
  /* neuer Start: Abgebrochenes ist ersetzt, ein klemmendes Bein steht unten; Schäden und klemmende Klappen bleiben bis zur Wartung */
  reset() {
    this.U.forEach((u) => { const S = this.st(u); if (S.v <= 0) { S.v = 100; S.f = null; } if (u.art === "bein" && S.f != null) S.f = 1; u.zA = null; u.kt = null; this.dran(u); u.log = [[-1, S.f != null ? "fest" : "ok", S.f]]; }); this.last = {}; this.rechne();
  }
  heil() { const tt = this.F.simT; this.U.forEach((u) => { const S = this.st(u); u.kt = null; if (S.f != null || u.ab) { u.log.push([tt, "ok", null]); } S.v = 100; S.f = null; this.dran(u); }); this.rechne(); }
  /* Netze wieder ans Flugzeug hängen */
  dran(u) { u.ab = false; if (!u.X) return; u.m.forEach((k) => { k.T.tr.add(k.m); k.m.material = k.mat; k.m.customDepthMaterial = k.dep; }); u.X = null; }
  hebel(u) { const F = this.F; return u.art === "flap" ? F.flaps : u.art === "brake" ? F.sb : F.gear; }
  /* Zustand im Replay zur Zeit tt */
  bei(u, tt) { let e = u.log[0]; for (const q of u.log) if (q[0] <= tt) e = q; return e; }
  /* aktuelle Stellung (0…1) eines Teils, auch im Replay */
  stand(u) { const tt = this.F.Z.rpT; if (tt != null) { const e = this.bei(u, tt); return e && e[1] === "fest" ? e[2] : this.hebel(u); } const S = this.st(u); return S.f != null ? S.f : this.hebel(u); }
  /* Bein i: feste Stellung oder null */
  bein(i) { const u = this.U[i]; if (!u || u.art !== "bein") return null; const tt = this.F.Z.rpT; if (tt != null) { const e = this.bei(u, tt); return e && e[1] === "fest" ? e[2] : null; } return this.st(u).f; }
  stellen(an, qi) { const A = this.an[qi]; if (!A) { an.setze(an.pt.t === "brake" ? this.F.sb : this.F.flaps); return; } an.setze(this.stand(A[1]), this.stand(A[-1])); }
  fehlt(u) { return u.ab || (u.m && u.m.length > 0 && u.m.every((k) => k.T.weg)); }
  /* Wirkung auf den Flug: Anteil der noch folgenden Teile + fester Anteil der klemmenden, dazu der Unterschied links − rechts */
  rechne() {
    this.def = false; const K = this.k = { flap: [0, 0, 0, 0], brake: [0, 0, 0, 0], bein: [0, 0] };
    ["flap", "brake"].forEach((art) => { const L = this.U.filter((u) => u.art === art), W = L.reduce((q, u) => q + u.w, 0) || 1, k = K[art]; L.forEach((u) => { const S = this.st(u), w = u.w / W; if (u.ab) { this.def = true; return; } if (S.f != null) { this.def = true; k[0] += w * S.f; k[2] += w * S.f * u.s; } else { k[1] += w; k[3] += w * u.s; } }); });
    const B = this.U.filter((u) => u.art === "bein"); B.forEach((u) => { const S = this.st(u); if (S.f != null) { this.def = true; K.bein[0] += S.f / B.length; } else K.bein[1] += 1 / B.length; });
  }
  eff(art) { const k = this.k[art]; return k[0] + k[1] * (art === "flap" ? this.F.flaps : art === "brake" ? this.F.sb : this.F.gear); }
  seite(art) { const k = this.k[art]; return k[2] + k[3] * (art === "flap" ? this.F.flaps : this.F.sb); }
  /* Rollneigung in rad/s bei ungleichen Seiten (+ = nach rechts) */
  rollen(q) { return (this.seite("flap") * 0.5 - this.seite("brake") * 0.35) * clamp(q, 0, 1.2); }
  klemmt(u, pos) { const S = this.st(u); S.f = Math.round(clamp(pos, 0, 1) * 1000) / 1000; u.kt = null; u.log.push([this.F.simT, "fest", S.f]); this.F.z.dirty = true; this.rechne(); this.F.toast(t("ulJam").replace("{n}", this.name(u))); this.F.Z.knall(0.18, false, 1.6); }
  bricht(u) {
    const S = this.st(u), F = this.F; S.v = 0; S.f = null; u.kt = null; F.z.dirty = true;
    if (u.art === "bein") { F.Z.q.push({ T: F.Z.beinTeil[u.i], why: "bein" }); F.Z.nachSchritt(); this.rechne(); return; }
    u.log.push([F.simT, "ab", null]); this.trennen(u); u.ab = true; this.rechne(); F.toast(t("ulOff").replace("{n}", this.name(u)));
  }
  /* sichtbares Teil als Trümmerstück abwerfen: Shader-Stellung und Biegung einfrieren */
  trennen(u) {
    const M = (u.m || []).filter((k) => !k.T.weg && k.m.parent === k.T.tr); if (!M.length) { this.F.Z.knall(0.5, false, 1.2); return; }
    const s = this.stand(u), fl = u.an.flex, fest = fl ? { def: { value: Array.from(fl.def.value) }, b2: { value: fl.b2.value } } : null, AN = new Map(), eis = (a) => { if (!AN.has(a)) { const n = new TeilAnim(a.pt, fest, a.kl); n.setze(s, s); AN.set(a, n); } return AN.get(a); };
    const X = { id: u.key, art: "klappe", ul: u, i: -1, seite: u.s, kids: [], pts: [], geos: [], tr: new THREE.Group() }; u.X = X;
    M.forEach((k) => { k.mF = null; });
    M.forEach((k) => { k.mat = k.m.material; k.dep = k.m.customDepthMaterial; const an = eis(k.an || u.an), L = an.macheMats([].concat(k.mat)); k.m.material = Array.isArray(k.mat) ? L : L[0]; k.m.customDepthMaterial = an.tiefe(); X.tr.add(k.m); });
    this.F.Z.klappeAb(X, M);
  }
  anbauen(tt) { this.U.forEach((u) => { if (!u.X) return; const ab = this.bei(u, tt)[1] === "ab"; u.m.forEach((k) => { if (!k.mat) return; const z = ab ? u.X.tr : k.T.tr; if (k.m.parent !== z) { if (!k.mF) { k.mF = k.m.material; k.dF = k.m.customDepthMaterial; } z.add(k.m); k.m.material = ab ? k.mF : k.mat; k.m.customDepthMaterial = ab ? k.dF : k.dep; } }); }); }
  /* einmal je Bild nach der Physik */
  tick(dt) {
    const F = this.F, Z = F.Z, frei = Z.set.an && !Z.ruhig && !F.crashed && !Z.sb.an; this.last = {}; if (!frei) return;
    const r = F.Vair * 3.6 * Math.sqrt(F.atm ? F.atm.sigma : 1) / (VO * F.d.vmax);
    for (const u of this.U) {
      const bein = u.art === "bein"; if (bein && F.d.mdl.fest) continue;   /* v0.54: festes Fahrwerk hat keine Tempo-Grenze */
      if (bein ? Z.beinWeg[u.i] || Z.klemm[u.i] : this.fehlt(u)) continue;
      const S = this.st(u), H = this.hebel(u), ziel = bein ? F.gearL : u.art === "flap" ? F.flapI / 4 : F.sbL;
      if (S.f == null) {
        if (u.zA != null && ziel !== u.zA) { u.kt = null; if (S.v < 50 && Math.random() < 0.12 + 0.5 * (1 - S.v / 50)) u.kt = Math.random() * 0.9 * Math.abs(ziel - H) * (bein ? F.d.gearTime : u.art === "flap" ? F.d.flapTime : 1.2); }
        u.zA = ziel; if (u.kt != null && (u.kt -= dt) <= 0 && F.air) this.klemmt(u, H);
      }
      const s = S.f != null ? S.f : H, q = F.air ? rate(u.art, s, r) : 0; if (!(q > 0)) continue;
      this.last[u.art] = true; S.v = Math.max(0, S.v - q / u.h * dt); F.z.dirty = true;
      if (S.v <= 0) this.bricht(u); else if (S.f == null && S.v < 50 && Math.random() < dt * (0.008 + 0.05 * (1 - S.v / 50))) this.klemmt(u, s);
    }
  }
  warnungen(W) {
    const b = (c, x) => "<b class='" + c + "'>" + x + "</b>"; ["bein", "flap", "brake"].forEach((a) => { if (this.last[a]) W.push(b("ef-wred", t("ulW" + a))); });
    const D = this.U.filter((u) => this.st(u).f != null || u.ab); if (D.length > 2) W.push(b("ef-wamber", t("ulWn").replace("{n}", D.length))); else D.forEach((u) => W.push(b("ef-wamber", t(u.ab ? "ulWoff" : "ulWjam").replace("{n}", this.name(u).toUpperCase()))));
  }
  /* Abschnitt im Zustands-Fenster: je Zeile links und rechts */
  html() {
    const F = this.F, Z = F.Z, nf = (v) => String(Math.round(v)), col = (v) => (v > 60 ? "#5FCB6E" : v > 30 ? "#E8A04A" : "#E5806F");
    const cell = (u) => { if (!u) return "<span></span>"; const S = this.st(u), ab = u.art === "bein" ? Z.beinWeg[u.i] : this.fehlt(u), v = ab ? 0 : S.v; return '<span class="ef-ulc"><i class="ef-zsbar"><i style="width:' + v.toFixed(1) + "%;background:" + col(v) + '"></i></i><b style="color:' + col(v) + '">' + (ab ? "–" : nf(v) + " %") + "</b>" + (ab || S.f != null ? '<u class="ef-zsr">' + t(ab ? "ulTOff" : "ulTJam") + "</u>" : "") + "</span>"; };
    const zeile = (lab, a, c) => '<div class="ef-ulrow"><span>' + lab + "</span>" + (c === undefined ? cell(a).replace("ef-ulc", "ef-ulc ef-ul2") : cell(a) + cell(c)) + "</div>";
    let h = '<h5 class="ef-ulh">' + t("ulHead") + "<em>" + t("ulL") + "</em><em>" + t("ulR") + "</em></h5>"; const B = this.U.filter((u) => u.art === "bein");
    B.filter((u) => !u.s).forEach((u) => { h += zeile(t(u.nose ? "ulGearN" : "ulGearM"), u); });
    const Lb = B.filter((u) => u.s > 0), Rb = B.filter((u) => u.s < 0); for (let i = 0; i < Math.max(Lb.length, Rb.length); i++) h += zeile(t("ulGearM"), Lb[i], Rb[i] || null);
    ["flap", "brake"].forEach((art) => { const L = this.U.filter((u) => u.art === art && u.s > 0), R = this.U.filter((u) => u.art === art && u.s < 0); L.forEach((u, i) => { h += zeile(this.name(u).replace(" " + t("ulL"), ""), u, R[i]); }); });
    const vo = VO * F.d.vmax; return h + '<p class="ef-dim">' + t("ulLim").replace("{a}", Math.round(vo)).replace("{b}", Math.round(vo * VO_KLEIN)) + "</p>";
  }
}
