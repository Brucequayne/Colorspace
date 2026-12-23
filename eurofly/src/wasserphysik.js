// ===== wasserphysik.js · Flugzeug im Wasser: Aufprall, Gleiten, Schwimmen, Volllaufen, Sinken (seit Euro Flight Simulator v0.39.9) =====
// Das Flugzeug wird für das Wasser in Streifen zerlegt: Rumpfscheiben (Ellipsen mit eigener Unterkante), Flügel- und Leitwerksplatten, Triebwerksgondeln, Räder.
// Je Streifen und Teilschritt:
//  · Auftrieb: verdrängtes Volumen × Dichte (archimedisch), abzüglich des Wassers, das schon im Rumpf steht.
//  · Aufschlag („Slamming“): 0,5·ρ·Cs·Breite·vn². vn = Tempo der Rumpfunterseite senkrecht ins Wasser, also Sinkrate + Vorwärtstempo × Anstellung + Neigung der Unterkante.
//    Cs fällt mit der Eintauchtiefe (Campbell/Weynberg). Daraus folgt alles Weitere: flach und mit dem Heck zuerst gleitet das Flugzeug und wird
//    weich gebremst, steil oder schnell wirkt Wasser wie Beton, denn die Kraft wächst mit dem Quadrat.
//  · Reibung und Formwiderstand: bremsen das Flugzeug im Wasser; Gondeln, Flügelspitzen, Klappen und Räder haken ein und reißen das Flugzeug herum.
// Alle Kräfte gehen wie beim Boden in die Bauteile: hält ein Anschluss nicht, reißt das Teil ab. Bricht der Rumpf, übernimmt softbody.js (hier: sbKnoten).
// Volllaufen: Wasser dringt durch offene Türen, Risse und (sehr langsam) durch Ritzen ein. Geschlossen und heil schwimmt das Flugzeug lange.
import * as THREE from "three";
import { clamp, t, addTexts, L2, fmt } from "ef/core.js";

const RHO = 1000, G = 9.81, v3 = () => new THREE.Vector3();
/* Stellwerte */
export const WAS = { slam: 1, reib: 0.004, kante: 0.75, platte: 1.5, gondel: 0.95, rad: 0.9, sicher: 1.7, laengs: 3.2, druck: 95e3, weichG: 13, weichV: 13.5, quer: 24, ritze: 0.02, schwapp: 0.16 };
addTexts({
  wsTouch: L2("Notwasserung – Türen geschlossen halten (T), dann schwimmt das Flugzeug", "Ditching – keep the doors closed (T) and the aircraft stays afloat"), wsEng: L2("{n}: Wasser im Triebwerk", "{n}: water ingestion"),
  wsFlood: L2("WASSER IM RUMPF {p} %", "FLOODING {p} %"), wsSink: L2("FLUGZEUG SINKT", "AIRCRAFT SINKING"), wsDoor: L2("Wasser läuft durch die offenen Türen", "Water is coming in through the open doors"),
  wsRep: L2("Notwasserung geglückt", "Ditching survived"), wsRow: L2("Im Wasser", "In the water"), ws1: L2("schwimmt", "afloat"), ws2: L2("läuft voll ({p} %)", "flooding ({p} %)"), ws3: L2("gesunken", "sunk"), ws4: L2("Wrackteile treiben und sinken", "wreckage drifting and sinking")
});

export class WasserPhysik {
  constructor(Z) { this.Z = Z; this.F = Z.F; this.tmp = {}; this.stk = []; this.aufbau(); this.reset(); }
  get wy() { const e = this.F.world.env; return e.wOn ? +e.wY || 0 : -1e9; }
  // ================= Aufbau =================
  /* Schnitt durch die Netze eines Bauteils bei Achse ax = w (Modell-Koordinaten): Grenzen der beiden anderen Achsen */
  schnitt(T, ax, w) {
    const b = [1e9, -1e9, 1e9, -1e9], a1 = ax === 0 ? 1 : 0, a2 = ax === 2 ? 1 : 2; let n = 0;
    T.geos.forEach((G2, gi) => { if (T.art === "rumpf" && gi > 0) return; const P = G2.o, mo = G2.m ? [G2.m.position.x, G2.m.position.y, G2.m.position.z] : null, cg = this.F.M.cg, d = mo ? [mo[0] + cg[0], mo[1] + cg[1], mo[2] + cg[2]] : [0, 0, 0];
      for (let i = 0; i < P.length; i += 9) for (let e = 0; e < 3; e++) { const p = i + e * 3, q = i + ((e + 1) % 3) * 3, u = P[p + ax] + d[ax] - w, v = P[q + ax] + d[ax] - w; if (u * v > 0 || u === v) continue; const f = u / (u - v), x = P[p + a1] + (P[q + a1] - P[p + a1]) * f + d[a1], y = P[p + a2] + (P[q + a2] - P[p + a2]) * f + d[a2]; b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); n++; } });
    return n > 1 ? b : null;
  }
  aufbau() {
    const Z = this.Z, F = this.F, cg = F.M.cg, neu = (T, k, x, y, z, o) => { this.stk.push(Object.assign({ T: T, k: k, c: new THREE.Vector3(x - cg[0], y - cg[1], z - cg[2]), P: v3(), r: v3(), vp: v3(), s: 0, sA: 0, da: false, ti: 0, tr: 9, acc: 0, L: null, vn: 0 }, o)); };
    Z.rumpf.forEach((T) => {
      const len = T.z1 - T.z0, n = Math.max(2, Math.round(len / Math.max(1.2, F.M.L / 18))), dz = len / n; T.vol = 0;
      for (let i = 0; i < n; i++) {
        const za = T.z0 + dz * i, m = this.schnitt(T, 2, za + dz * 0.5), a = this.schnitt(T, 2, za + dz * 0.04), b = this.schnitt(T, 2, za + dz * 0.96); if (!m) continue;
        const rx = Math.max(0.2, (m[1] - m[0]) / 2), ry = Math.max(0.2, (m[3] - m[2]) / 2), sl = a && b ? clamp((b[2] - a[2]) / (dz * 0.92), -0.8, 1.2) : 0; T.vol += Math.PI * rx * ry * dz;
        neu(T, "r", 0, (m[2] + m[3]) / 2, za + dz / 2, { rx: rx, ry: ry, dz: dz, sl: sl, vol: Math.PI * rx * ry * dz, A: 2 * rx * dz });
      }
    });
    this.stk.forEach((e, i) => { e.nr = i; }); this.vRumpf = Z.rumpf.reduce((s, T) => s + T.vol, 0);
    Z.teile.forEach((T) => {
      if ((T.art === "fluegel" || T.art === "hlw") && T.geos.length) {
        const s = T.seite; let x0 = T.x0, x1 = T.x1; if (T.art === "hlw" || x0 == null) { x0 = 1e9; x1 = 0; T.geos.forEach((G2) => { for (let i = 0; i < G2.o.length; i += 3) { const x = Math.abs(G2.o[i] + (G2.m ? G2.m.position.x + cg[0] : 0)); x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }); }
        const n = Math.max(1, Math.round((x1 - x0) / 2.6)), d = (x1 - x0) / n;
        for (let i = 0; i < n; i++) { const xm = x0 + d * (i + 0.5), b = this.schnitt(T, 0, s * xm); if (!b) continue; const c = b[3] - b[2], th = clamp((b[1] - b[0]) * 0.8, 0.08, c * 0.2); neu(T, "f", s * xm, (b[0] + b[1]) / 2, (b[2] + b[3]) / 2, { b: d, ch: c, th: th, vol: d * c * th * 0.62, A: d * c, spitz: T.art === "fluegel" && i === n - 1 && T.k === T.ns - 1 }); }
      } else if (T.art === "slw" && T.geos.length) {
        let y0 = 1e9, y1 = -1e9; T.geos.forEach((G2) => { for (let i = 1; i < G2.o.length; i += 3) { y0 = Math.min(y0, G2.o[i]); y1 = Math.max(y1, G2.o[i]); } });
        for (let i = 0; i < 2; i++) { const d = (y1 - y0) / 2, ym = y0 + d * (i + 0.5), b = this.schnitt(T, 1, ym); if (b) neu(T, "s", 0, ym, (b[2] + b[3]) / 2, { b: d, ch: b[3] - b[2], th: clamp(b[1] - b[0], 0.08, 0.8), vol: d * (b[3] - b[2]) * 0.2, A: d * (b[3] - b[2]) }); }
      } else if (T.art === "tw" && T.pts.length) {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, z0 = 1e9, z1 = -1e9, y = 0, n = 0; T.pts.forEach((p) => { x0 = Math.min(x0, p.p0.x); x1 = Math.max(x1, p.p0.x); y0 = Math.min(y0, p.p0.y); z0 = Math.min(z0, p.p0.z); z1 = Math.max(z1, p.p0.z); if (Math.abs(p.n0.x) > 0.5) { y += p.p0.y; n++; } });
        const prop = z1 - z0 < 0.1, R = prop ? Math.min(0.7, (x1 - x0) / 4) : (x1 - x0) / 2, L = prop ? 1.5 : Math.max(1, (z1 - z0) / 0.8); neu(T, "t", (x0 + x1) / 2 + cg[0], (n ? y / n : y0 + R) + cg[1], (z0 + z1) / 2 + cg[2], { R: R, la: L, vol: Math.PI * R * R * L, A: 2 * R * L });
      }
    });
    F.P.legs.forEach((L, i) => { neu(Z.beinTeil[i], "b", L.A[0] + cg[0], L.A[1] + cg[1] - L.Lr, L.A[2] + cg[2], { leg: i, R: L.R, vol: 0, A: (L.tyres ? L.tyres.length : 1) * L.R * L.R * 0.9 }); });
    /* Türen: Schwelle und Fläche je Tür in Körper-Koordinaten */
    this.tueren = (F.P.tueren || []).map((D) => { const q = D.D, x = q.H[0] - q.a.hx, z = q.zc, T = Z.rumpf.find((R) => z >= R.z0 && z <= R.z1) || Z.root; return { T: T, D: q, c: new THREE.Vector3((D.sx ? -1 : 1) * x - cg[0], q.yc - q.h / 2 - cg[1], z - cg[2]), w: q.w, h: q.h, t: 0 }; });
    this.r0 = this.stk.reduce((m, e) => (e.k === "r" ? Math.max(m, e.rx) : m), 0.5);
  }
  reset() {
    this.da = false; this.n = 0; this.nassA = 0; this.beruehrt = false; this.tW = null; this.gF = 0; this.voll = 0; this.sinkt = false; this.weg = false; this.status = 0; this.tief = 0; this.sprT = 0; this.gMeld = false; this.dMeld = false; this.rausch = 0; this.fM = 0; this.pl = null; this.loch = 0;
    this.stk.forEach((e) => { e.s = 0; e.sA = 0; e.ti = 0; e.tr = 9; e.acc = 0; e.L = null; e.vn = 0; }); this.Z.rumpf.forEach((T) => { T.wasser = 0; T.wSub = 0; }); this.F.nass = false; this.sbN = null;
  }
  // ================= je Bild =================
  /* Ist Wasser in der Nähe? Je Streifen: liegt hier überhaupt Wasser (Gelände unter dem Wasserspiegel)? */
  vorbereiten(dt) {
    const F = this.F, wy = this.wy, p = F.p, T = F.world.terrain; this.y0 = wy; this.da = wy > -1e8 && p.y - this.Z.R - 2 - Math.max(0, -F.v.y) * dt * 2 < wy; if (this.Z.sb.an) this.da = wy > -1e8 && p.y < wy + 90;
    if (!this.da) { this.n = 0; this.nassA = 0; return; }
    for (const e of this.stk) { const P = e.P.copy(e.c).applyQuaternion(F.q).add(p); e.da = !e.T.weg && T.heightAt(P.x, P.z) < wy - 0.05; }
  }
  hatWasser(x, z) { const wy = this.wy; return wy > -1e8 && this.F.world.terrain.heightAt(x, z) < wy - 0.05; }
  /* Oberfläche mit ganz leichter Dünung: ein treibendes Flugzeug steht nie völlig still */
  spiegel(x, z) { const s = this.F.simT; return this.y0 + 0.07 * Math.sin(x * 0.11 + s * 1.1) + 0.06 * Math.sin(z * 0.09 - s * 0.83 + x * 0.03); }
  // ================= Kräfte je Teilschritt =================
  kraefte(dt, m, Fs, tq) {
    if (!this.da) return 0; const F = this.F, Z = this.Z, q = F.q, p = F.p, v = F.v, T = this.tmp, o = (k) => T[k] || (T[k] = v3());
    const f = o("f").set(0, 0, 1).applyQuaternion(q), u = o("u").set(0, 1, 0).applyQuaternion(q), l = o("l").set(1, 0, 0).applyQuaternion(q), wW = o("w").copy(F.w).applyQuaternion(q), Fe = o("Fe"), Fb = o("Fb"), an = Z.set.an && !Z.ruhig;
    let n = 0, nA = 0, gA = 0, sum = 0; Z.rumpf.forEach((R) => { R.wSub = 0; }); const kl = F.ul && F.ul.def ? F.ul.eff("flap") : F.flaps;
    const sum3 = o("sum").set(0, 0, 0);
    for (const e of this.stk) {
      gA += e.A; if (!e.da) { e.s = 0; continue; } if (e.k === "b" && Z.gearLeg(e.leg) < 0.5) { e.s = 0; continue; }
      const P = e.P.copy(e.c).applyQuaternion(q).add(p), r = e.r.copy(P).sub(p), ws = this.spiegel(P.x, P.z);
      /* halbe Ausdehnung des Streifens nach unten (Welt) */
      const hV = e.k === "r" ? Math.hypot(e.rx * l.y, e.ry * u.y) + Math.abs(f.y) * e.dz * 0.5 : e.k === "f" ? Math.abs(l.y) * e.b / 2 + Math.abs(f.y) * e.ch / 2 + e.th / 2 : e.k === "s" ? Math.abs(u.y) * e.b / 2 + Math.abs(f.y) * e.ch / 2 + 0.05 : e.k === "t" ? e.R + Math.abs(f.y) * e.la * 0.5 : e.R, h = ws - (P.y - hV);
      if (h <= 0) { e.s = 0; continue; }
      const s = Math.min(1, h / (2 * hV)), vp = e.vp.crossVectors(wW, r).add(v), ax = vp.dot(f), vu = vp.dot(u), vl = vp.dot(l), sp = vp.length(); n++; e.s = s; e.ws = ws; Fe.set(0, 0, 0); Fb.set(0, 0, 0);
      let anteil = s, vn = 0;
      if (e.k === "r") {
        const c = 1 - 2 * s, fr = (Math.acos(c) - c * Math.sqrt(Math.max(0, 1 - c * c))) / Math.PI, D = 2 * e.rx, sub = fr * e.vol; anteil = fr; e.T.wSub += sub;
        Fb.y = RHO * G * sub * (1 - (e.T.voll || 0)) - RHO * G * D * e.dz * Math.min(1, 4 * s * (1 - s)) * 0.3 * clamp(vp.y, -3, 3);   /* Auftrieb + Wellendämpfung */
        vn = -vu + ax * e.sl;   /* Unterseite ins Wasser; die Nase steigt nach vorn an (trägt), das Heck nach hinten (gleitet) */
        if (u.y > 0) { const cs = 5.15 * (D / (D + 19 * h) + 0.107 * Math.min(1, h / D)); const Q = vn > 0 ? 0.5 * RHO * cs * WAS.slam * D * e.dz * vn * vn * (0.35 + 0.65 * Math.min(1, h / 0.35)) : -0.5 * RHO * 0.12 * D * e.dz * vn * vn * Math.min(1, s * 2); Fe.addScaledVector(u, Q).addScaledVector(f, -Q * e.sl * 0.8); e.pr = Math.max(0, Q) / (D * e.dz); }
        else { const Q = -0.5 * RHO * 0.9 * D * e.dz * s * vu * Math.abs(vu); Fe.addScaledVector(u, Q); e.pr = Math.abs(Q) / (D * e.dz); }   /* auf dem Rücken */
        Fe.addScaledVector(l, -0.5 * RHO * 0.95 * 2 * e.ry * e.dz * s * vl * Math.abs(vl));
        Fe.addScaledVector(f, -0.5 * RHO * WAS.reib * 2 * Math.acos(c) * (e.rx + e.ry) / 2 * e.dz * ax * Math.abs(ax) - 0.5 * RHO * 0.3 * Math.max(0, e.sl) * D * e.dz * s * ax * Math.abs(ax));
      } else if (e.k === "f") {
        Fb.y = RHO * G * e.vol * s - RHO * G * e.A * Math.min(1, 4 * s * (1 - s) + 0.1) * 0.12 * clamp(vp.y, -3, 3); vn = -vu; const sw = Math.min(1, s * 1.6);
        Fe.addScaledVector(u, 0.5 * RHO * WAS.platte * e.A * sw * vn * Math.abs(vn)); const kk = e.T.art === "fluegel" ? 0.28 * kl * (e.T.ail ? 0.3 : 1) : 0;
        Fe.addScaledVector(f, -0.5 * RHO * WAS.kante * (e.th + kk) * e.b * sw * ax * Math.abs(ax)); Fe.addScaledVector(l, -0.5 * RHO * 0.02 * e.A * sw * vl * Math.abs(vl));
      } else if (e.k === "s") { Fb.y = RHO * G * e.vol * s; Fe.addScaledVector(l, -0.5 * RHO * 1.3 * e.A * s * vl * Math.abs(vl)).addScaledVector(f, -0.5 * RHO * 0.3 * e.th * e.b * s * ax * Math.abs(ax)); vn = -vp.y; }
      else if (e.k === "t") { Fb.y = RHO * G * e.vol * 0.3 * s; vn = -vu; Fe.addScaledVector(f, -0.5 * RHO * WAS.gondel * Math.PI * e.R * e.R * s * ax * Math.abs(ax)); Fe.addScaledVector(u, 0.5 * RHO * 1.4 * e.A * s * vn * Math.abs(vn)).addScaledVector(l, -0.5 * RHO * 1.1 * e.A * s * vl * Math.abs(vl)); }
      else { vn = -vp.y; Fe.addScaledVector(vp, -0.5 * RHO * WAS.rad * e.A * s * sp); }
      e.vn = vn; e.ax = ax; nA += e.A * s;
      /* höchstens so viel, dass der Streifen nicht rückwärts geschleudert wird; außerhalb des Rumpfs höchstens etwas mehr, als der Anschluss aushält (danach ist das Teil ab) */
      const X = e.T, fl = Fe.length(); let lim = 0.3 * m * Math.max(1, sp) / dt; if (X !== Z.root && X.art !== "rumpf") lim = Math.min(lim, X.art === "bein" ? m * G * 1.5 : WAS.sicher * X.Mlim / Math.max(X.art === "tw" ? 1.2 : 1, e.c.distanceTo(X.joint)));
      let fx = 0;   /* Flügel: in Flugrichtung (hochkant) viel fester als nach oben. Eine eingetauchte Spitze reißt das Flugzeug deshalb erst herum, bevor sie abbricht */
      if (X.art === "fluegel") { fx = Fe.dot(f); Fe.addScaledVector(f, -fx); const l0 = Fe.length(), lx = Math.min(lim * WAS.laengs, 0.3 * m * Math.max(1, sp) / dt); if (l0 > lim) Fe.multiplyScalar(lim / l0); fx = clamp(fx, -lx, lx); }
      else if (fl > lim) { Fe.multiplyScalar(lim / fl); if (X.art === "bein" && an) e.T.nassK = (e.T.nassK || 0) + dt; }
      if (X.art === "bein" && an && e.T.nassK > 0.05) { e.T.nassK = 0; Z.q.push({ T: X, why: "bein" }); }
      sum3.add(Fe); Fe.add(Fb); if (fx) { sum3.addScaledVector(f, fx); Fs.addScaledVector(f, fx); tq.addScaledVector(o("cr").crossVectors(r, f), fx); } Fs.add(Fe); tq.add(o("cr").crossVectors(r, Fe)); if (fx) Fe.addScaledVector(f, fx / WAS.laengs);
      if (X.art !== "bein") { const J = o("J").copy(X.joint).applyQuaternion(q).add(p); X.fc.add(Fe); X.mc.add(o("cr2").crossVectors(o("rr").copy(P).sub(J), Fe)); }
      /* Druck auf die Rumpfschale: dellt sie ein und kostet Festigkeit */
      if (an && e.k === "r" && e.pr > WAS.druck) { const k = e.pr / WAS.druck - 1; X.hp = Math.max(0.12, X.hp - dt * 0.55 * Math.min(4, k)); this.delle(e, dt * Math.min(3, k) * 1.1); }
      if (e.k === "r") { X.vnMax = Math.max(X.vnMax, Math.min(Math.max(0, -vp.y), Math.max(0, vn)) * 0.7); sum += e.s; }
    }
    this.n = n; this.nassA = gA > 0 ? nA / gA : 0; this.gF += (sum3.length() / (m * G) - this.gF) * Math.min(1, dt / 0.03);
    if (n && !this.beruehrt && (sum > 0 || nA > this.r0)) { this.beruehrt = true; this.tW = F.simT; Z.unfall = true; if (an) { this.meldT = 1.2; } }
    if (an && n && !Z.weich && !Z.sb.an) {   /* zu hart: ab hier rechnet der verformbare Körper */
      const sink = -v.y; this.querT = sum > 0.8 && Math.abs(v.dot(l)) > WAS.quer ? (this.querT || 0) + dt : 0;   /* der Rumpf pflügt quer durchs Wasser */
      if (sum > 0 && (sink > WAS.weichV || this.gF > WAS.weichG || this.querT > 0.12)) Z.weich = { vn: Math.max(sink, Math.min(30, this.gF * 1.1), this.querT > 0.12 ? 9 : 0), ob: false, tempo: v.length(), wasser: true };
    }
    return n;
  }
  /* Rumpfunterseite am Streifen e eindrücken (nächster Kontaktpunkt) */
  delle(e, d) { let b = null, bd = 1e9; if (!e.pts) e.pts = e.T.pts.filter((pt) => pt.n0.y < -0.5); for (const pt of e.pts) { const q = Math.abs(pt.p0.z - e.c.z); if (q < bd) { bd = q; b = pt; } } if (!b) return; const mx = e.T.A.dmax * 0.45; if (b.D.y < mx) { b.D.y = Math.min(mx, b.D.y + d * 0.35); e.T.dDirty = true; } }
  // ================= je Bild nach der Physik =================
  tick(dt) {
    const F = this.F, Z = this.Z, fx = Z.fx, an = Z.set.an, tt = F.simT; if (!this.da) { this.laut(dt, 0); return; }
    const T = this.tmp, wy = this.y0, v = F.v, sbA = Z.sb.an; let laut = 0;
    if (!sbA && this.n) {
      // ---- Triebwerke saugen Wasser an ----
      if (an) this.stk.forEach((e) => { if (e.k !== "t" || e.T.weg || !(e.s > 0.35)) return; e.ti += dt; if (e.ti > 0.12 && F.z.tw[e.T.k] > 0) { F.z.tw[e.T.k] = 0; F.z.dirty = true; F.toast(fmt(t("wsEng"), { n: Z.nameVon(e.T) })); this.dampf(e.P, v, 8); } });
      if (this.meldT > 0 && (this.meldT -= dt) <= 0 && !F.crashed && !Z.sb.an) F.toast(t("wsTouch"));
      this.fluten(dt);
    }
    if (an && Z.tw.some(Boolean) && Z.tw.every((X) => !X || X.weg || F.z.tw[X.k] <= 0) && this.beruehrt) F.nass = true;
    // ---- Gischt, Schaum, Einschläge ----
    if (!sbA) for (const e of this.stk) {
      if (e.T.weg) continue; if (!e.s) { e.tr += dt; e.L = null; continue; }
      const sp = Math.hypot(e.vp.x, e.vp.z), neu = e.tr > 0.35; e.tr = 0; laut += this.streifen(e, sp, neu, dt, tt);
    } else laut = this.sbEffekte(dt);
    this.laut(dt, clamp(laut, 0, 1));
  }
  /* Spritzer eines Streifens: Einschlag (neu eingetaucht), Bugwelle beim Gleiten, Schaumspur */
  streifen(e, sp, neu, dt, tt) {
    const fx = this.Z.fx, T = this.tmp, P = T.sP || (T.sP = v3()), q = this.F.q, vp = e.vp, br = e.k === "r" ? e.rx : e.k === "f" ? e.ch * 0.4 : e.k === "t" ? e.R : 0.5, L = T.sL || (T.sL = v3()); P.set(e.P.x, e.ws, e.P.z);
    L.set(1, 0, 0).applyQuaternion(q); L.y = 0; if (L.lengthSq() > 1e-6) L.normalize(); else L.set(1, 0, 0);
    const wucht = Math.max(0, e.vn) * 0.8 + sp * (e.k === "t" || e.k === "b" || e.spitz ? 0.28 : 0.07);
    if (neu && wucht > 1.5) { const k = clamp(wucht / 16, 0.08, 1) * clamp(e.A / 12, 0.25, 1.3); this.einschlag(P, vp, k, br, tt); }
    if (sp > 2.5) {
      /* Bugwelle: seitlich weg und hoch, am kräftigsten dort, wo der Streifen gerade ins Wasser drückt */
      const kraft = clamp(sp / 45, 0, 1.4) * (0.25 + 0.75 * clamp(e.vn / 5, 0, 1)) * clamp(e.A / 9, 0.3, 1.4) * (e.k === "t" ? 1.6 : e.k === "f" ? 0.9 : 1) * (1 - 0.7 * clamp((e.s - 0.6) / 0.4, 0, 1));
      e.acc += dt * 95 * kraft; if (e.acc >= 2) { const n = Math.min(14, Math.floor(e.acc)); e.acc = Math.min(8, e.acc - n); const seit = e.k === "r" ? 0 : Math.sign(e.c.x) || 0; fx.spritzer(P, vp, n, [L.x, L.z, br, clamp(sp * 0.16, 1.5, 11) * (0.6 + 0.5 * kraft), 0.4 + 0.2 * Math.min(1.6, br), seit]); }
      if (Math.random() < dt * 9 * kraft) this.dampf(P, vp, 1 + Math.round(2 * kraft));
    }
    if (e.k === "r" ? e.nr % 5 === 2 : e.k === "t" || e.spitz) {   /* Schaum auf dem Wasser (jede fünfte Rumpfscheibe genügt, sonst liegen zu viele Flecken übereinander) */
      if (!e.L) { e.L = P.clone(); e.lt = tt; } const d = Math.hypot(P.x - e.L.x, P.z - e.L.z);
      if (d > 1.4 + br * 0.45 || (tt - e.lt > 3 && this.status < 3)) { const k = clamp(0.35 + sp / 30, 0, 1); fx.schaum.add(P.x + L.x * (Math.random() - 0.5) * br * 1.4, P.z + L.z * (Math.random() - 0.5) * br * 1.4, br * (1.1 + 0.6 * Math.random()), br * (0.6 + 2.2 * k), 5 + 30 * k * (0.7 + 0.6 * Math.random()), 0.3 + 0.7 * k, tt); e.L.copy(P); e.lt = tt; }
    }
    return e.A / 60 * clamp(sp / 35, 0, 1.2) + (e.s > 0 && sp < 3 ? 0.004 : 0);
  }
  /* harter Einschlag: Fontäne, Gischt, Schaumring, Geräusch. k = Stärke 0…1,3 */
  einschlag(P, v, k, br, tt) {
    const fx = this.Z.fx; fx.saeule(P, v, k, br); fx.schaum.add(P.x, P.z, br * 1.1 + 1.5 * k, 3 + 9 * k, 14 + 26 * k, 1, tt); fx.schaum.add(P.x, P.z, br + 2 * k, 8 + 16 * k, 4 + 5 * k, -0.9, tt); for (let i = 0; i < 3 * k; i++) fx.schaum.add(P.x + (Math.random() - 0.5) * 9 * k, P.z + (Math.random() - 0.5) * 9 * k, 1 + 2 * k * Math.random(), 2 + 4 * k, 12 + 22 * Math.random(), 0.9, tt);
    this.pl = Math.max(this.pl || 0, k);
  }
  dampf(P, v, n) { this.Z.fx.gischt(P, v, n); }
  laut(dt, x) {
    const Z = this.Z; this.rausch += (x - this.rausch) * Math.min(1, dt * 6); if (this.rausch < 0.003 && x === 0) this.rausch = 0; Z.wasserL = this.rausch;
    this.plT = Math.max(0, (this.plT || 0) - dt); if (this.pl && !this.plT) { Z.knall(clamp(this.pl, 0.12, 1), "w", 1); this.plT = 0.16; this.pl = 0; } else if (this.pl) this.pl *= Math.exp(-dt * 2);
  }
  // ================= Volllaufen =================
  fluten(dt) {
    const F = this.F, Z = this.Z, q = F.q, p = F.p, T = this.tmp, P = T.fP || (T.fP = v3()), an = Z.set.an, mass = F.masse - Z.mWeg, gr = this.r0 / 2, wy = this.y0; let ein = 0, tuer = false, W = 0;
    if (!an) { Z.rumpf.forEach((R) => { R.wasser = 0; R.voll = 0; }); this.voll = 0; this.status = 2; return; }
    Z.rumpf.forEach((R) => { R.q = 0; if (R.weg) return; const s = R.vol > 0 ? R.wSub / R.vol : 0; if (s <= 0) return; const kopf = Math.sqrt(2 * G * Math.max(0.1, s * 2 * this.r0)); R.q = 0.6 * kopf * gr * (WAS.ritze + 1.1 * Math.pow(1 - clamp(R.hp, 0, 1), 1.6)) * s; });
    this.tueren.forEach((D) => {   /* offene Türen: unter der Wasserlinie strömt es, knapp darüber schwappt es hinein */
      const A = D.D.a, auf = clamp(((F.doorT || 0) - A.t1 * 0.5) / (A.t1 * 0.5 + A.t2), 0, 1); if (auf <= 0 || D.T.weg) return; P.copy(D.c).applyQuaternion(q).add(p); const h = wy - P.y, nah = clamp(1 + h / 2.6, 0, 1); let Q = WAS.schwapp * D.w * D.h * (0.35 + 0.65 * nah) * gr;
      if (h > 0) Q += 0.55 * D.w * Math.min(D.h, h) * Math.sqrt(2 * G * Math.max(0.1, h * 0.6)); D.T.q += Q * auf; tuer = true;
      D.t += dt; if (h > -0.5 && D.t > 0.9) { D.t = 0; P.y = wy; Z.fx.schaum.add(P.x, P.z, D.w * 0.8, 1.6, 6, 0.8, F.simT); Z.fx.spritzer(P, F.v, 3, [1, 0, 0.5, 1.6, 0.3, 0]); }
    });
    if (tuer && !this.dMeld) { this.dMeld = true; F.toast(t("wsDoor")); }
    Z.rumpf.forEach((R) => { ein += R.q; R.wasser = Math.min(R.vol * 0.94, (R.wasser || 0) + R.q * dt); });
    /* Wasser läuft im Rumpf zum tieferen Ende */
    const [bug, mi, heck] = Z.rumpf, ho = (R) => { P.set(0, 0, 0); P.z = (R.z0 + R.z1) / 2 - F.M.cg[2]; P.applyQuaternion(q); return P.y - this.r0 + 2 * this.r0 * R.wasser / Math.max(0.1, R.vol); };
    [[bug, mi], [mi, heck]].forEach((K) => { if (K[0].weg || K[1].weg) return; const d = ho(K[0]) - ho(K[1]), Q = Math.sign(d) * Math.min(Math.abs(d) * 1.6 * gr * gr, 40) * dt, von = Q > 0 ? K[0] : K[1], zu = Q > 0 ? K[1] : K[0], x = Math.min(Math.abs(Q), von.wasser, zu.vol * 0.94 - zu.wasser); if (x > 0) { von.wasser -= x; zu.wasser += x; } });
    let sub = 0, V = 0; Z.rumpf.forEach((R) => { if (R.weg) return; W += R.wasser; V += R.vol; sub += R.wSub; R.voll = R.wSub > 0.01 ? clamp(R.wasser / R.wSub, 0, 0.97) : 0; });
    this.voll = V > 0 ? W / (V * 0.94) : 0; let fl = 0; this.stk.forEach((e) => { if (!e.T.weg && e.k !== "r") fl += e.k === "t" ? e.vol * 0.3 : e.vol; }); this.sinkt = (V - W + fl) * RHO < mass * 1.12; void ein; void sub;
    let oben = -1e9; this.stk.forEach((e) => { if (e.k === "r" && !e.T.weg) oben = Math.max(oben, e.P.y + e.ry - wy); }); const slow = F.v.length() < 6; this.oben = oben; this.weg = oben < -0.4;
    this.status = this.weg ? 4 : this.sinkt || this.voll > 0.03 ? 3 : slow ? 2 : 1;
    if (this.weg) { this.blT = (this.blT || 0) + dt; this.wegT = (this.wegT || 0) + dt; if (this.blT > 0.25 && this.wegT < 40) { this.blT = 0; P.set((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * F.M.L * 0.6).applyQuaternion(q).add(p); P.y = wy; Z.fx.schaum.add(P.x, P.z, 0.8 + Math.random(), 2.5, 7, 0.9, F.simT); Z.fx.spritzer(P, F.v, 3, [1, 0, 1, 2, 0.35, 0]); } }   /* Luftblasen über dem gesunkenen Flugzeug */
    else this.wegT = 0;
  }
  /* Insassen, die noch im gesunkenen oder vollgelaufenen Rumpfstück sind */
  ertrinken(X, drin, dt) { if (!this.da || !this.Z.set.an) return 0; const sb = this.Z.sb; const voll = sb.an ? (this.sbVoll ? this.sbVoll(X) : 0) : this.weg ? 1 : (X.wSub || 0) > X.vol * 0.96 ? (X.wasser || 0) / Math.max(1, X.vol) : 0; return voll > 0.92 && drin > 0 ? drin * 0.03 * dt : 0; }
  warnungen(W) { if (!this.n || this.Z.sb.an || !this.Z.set.an) return; const p = Math.round(this.voll * 100); if (p >= 2) W.push("<b class='ef-w" + (this.sinkt ? "red" : "amber") + "'>" + fmt(t("wsFlood"), { p: p }) + "</b>"); if (this.sinkt) W.push("<b class='ef-wred'>" + t("wsSink") + "</b>"); }
  text() { if (this.Z.sb.an) return t("ws4"); return this.status >= 4 ? t("ws3") : this.voll > 0.02 ? fmt(t("ws2"), { p: Math.round(this.voll * 100) }) : t("ws1"); }
  // ================= Trümmer =================
  /* Auftrieb und Widerstand eines Trümmerteils (Kräfte in Fv, tq) */
  truemmer(D, Fv, tq, wW, h) {
    const wy = this.y0; if (!D.nassOk || D.pos.y - D.rW > wy) { D.nass = 0; return; } const T = this.tmp, n = D.pts.length, art = D.S[0].art; let nn = 0; const alt = Math.max(0, this.F.simT - D.t0);
    if (D.auf == null) D.auf = art === "tw" ? 0.22 : art === "bein" ? 0.2 : art === "fluegel" ? 1.9 : 1.6; const auf = D.auf < 1 ? D.auf : Math.max(D.S[0].i % 3 ? 1.12 : 0.72, D.auf - alt * 0.012);   /* Gondeln und Fahrwerke sinken sofort, Flügel und Klappen treiben, manche laufen langsam voll */
    for (const pt of D.pts) {
      const P = (T.tP || (T.tP = v3())).copy(pt.p0).add(pt.D).sub(D.c).applyQuaternion(D.q).add(D.pos), d = wy - P.y; if (d <= 0) continue; nn++;
      const r = (T.tr || (T.tr = v3())).copy(P).sub(D.pos), vp = (T.tv || (T.tv = v3())).crossVectors(wW, r).add(D.v), sp = vp.length(), F1 = (T.tF || (T.tF = v3())), s = Math.min(1, d / 0.7), mk = D.m / n;
      const k = (e) => mk * Math.min(0.4 / h, e * sp); F1.set(-vp.x * k(0.35), -vp.y * k(1.1) + mk * G * auf * s - mk * 0.8 * vp.y, -vp.z * k(0.35)); Fv.add(F1); tq.add((T.tc || (T.tc = v3())).crossVectors(r, F1));
    }
    if (nn && !D.nass && D.v.length() > 5) { const P = (T.tP2 || (T.tP2 = v3())).set(D.pos.x, wy, D.pos.z); this.einschlag(P, D.v, clamp(D.m / 2500, 0.1, 0.7) * clamp(D.v.length() / 30, 0.3, 1), clamp(D.rW * 0.4, 0.5, 3), this.F.simT); }
    if (nn && D.v.length() > 4 && Math.random() < h * 40) { const P = (T.tP2 || (T.tP2 = v3())).set(D.pos.x, wy, D.pos.z); this.Z.fx.spritzer(P, D.v, 4, [1, 0, 1, 3, 0.45, 0]); this.Z.fx.schaum.add(P.x, P.z, 1.2, 2.5, 14, 0.8, this.F.simT); }
    D.nass = nn;
  }
  // ================= Verformbarer Körper (softbody.js) =================
  /* je Bild: Auftriebszahl je Knoten (Vielfaches des Knotengewichts). Stücke laufen nach dem Bruch voll und sinken unterschiedlich schnell, Flügel und Leitwerk treiben länger */
  sbVorbereiten(sb) {
    const n = sb.nmax; if (!this.sbN || this.sbN.length !== n) { this.sbN = new Float64Array(n); this.sbK = new Uint8Array(n); this.sbW = new Uint8Array(n); this.sbAcc = new Float32Array(n); this.sbL = []; this.sbK.fill(0); }
    const B = this.sbN; B.fill(0); this.sbW.fill(0); this.sbT = this.F.simT - sb.t0; const mG = sb.G && sb.G[0] ? sb.G.reduce((s, g) => s + g.m, 0) : 1, Tr = this.F.world.terrain, wy = this.y0;
    (sb.G || []).forEach((g) => {
      const z = Math.abs(Math.sin(g.id * 12.9 + sb.samen)) % 1, klein = 1 - clamp(g.m / mG, 0, 1), ganz = klein < 0.1, tS = ganz ? 70 + 60 * z : 14 + 60 * z, f = clamp((this.sbT - (ganz ? 12 : 3)) / tS, 0, 1); let nR = 0, nF = 0; g.e.forEach((e) => { const a = sb.E[e].T.art; if (a === "rumpf") nR++; else if (a === "fluegel" || a === "hlw" || a === "slw") nF++; });
      const treibt = !nR && nF && z > 0.35; g.fl = f; g.e.forEach((ei) => { const E = sb.E[ei], a = E.T.art, b0 = a === "rumpf" && !E.wc ? 4 : a === "tw" ? 0.3 : 2, b1 = a === "tw" ? 0.25 : treibt ? 1.35 : a === "rumpf" ? 0.55 : 0.8, b = b0 + (b1 - b0) * f; for (let c = 0; c < 8; c++) { const k = sb.cn[ei * 8 + c]; if (k >= 0) { B[k] = Math.max(B[k], b); if (a === "tw" || a === "fluegel" || (k < sb.nBug && k >= sb.nBug0)) this.sbW[k] = 1; } } });
    });
    this.sbDa = this.sbDa && this.sbDa.length === n ? this.sbDa : new Uint8Array(n); for (let i = 0; i < sb.nK; i++) this.sbDa[i] = sb.x[i * 3 + 1] + sb.O.y - wy < 12 + Math.abs(sb.v[i * 3 + 1]) * 0.1 && Tr.heightAt(sb.x[i * 3] + sb.O.x, sb.x[i * 3 + 2] + sb.O.z) < wy - 0.05 ? 1 : 0;
    const vo = (X) => { let a = 0, k = 0; sb.E.forEach((e, i) => { if (e.T !== X || e.art !== "r" || !e.akt) return; k++; const y = sb.x[sb.cn[i * 8] * 3 + 1] + sb.O.y; if (y < wy - 0.8 && this.sbDa[sb.cn[i * 8]]) a++; }); return k ? a / k : 0; }; this.sbVoll = vo;
  }
  /* je Teilschritt: Tempo der Knoten im Wasser ändern (Aufschlag senkrecht hart, waagerecht je nach Teil) */
  sbKnoten(sb, h) {
    const v = sb.v, x = sb.x, wy = this.y0 - sb.O.y, B = this.sbN, N = sb.nK;
    for (let i = 0; i < N; i++) {
      if (!this.sbDa[i] || sb.schl[i]) { this.sbK[i] = 0; continue; } const o = i * 3, d = wy - x[o + 1]; if (d <= 0) { this.sbK[i] = 0; continue; } if (!this.sbK[i]) this.sbK[i] = 2;
      const s = Math.min(1, d / 1.3), sp = Math.sqrt(v[o] * v[o] + v[o + 1] * v[o + 1] + v[o + 2] * v[o + 2]), hak = this.sbW[i], kv = 1 / (1 + h * (1.5 * s * sp * (v[o + 1] < 0 ? 1 : 0.35) + 0.9)), kh = 1 / (1 + h * ((hak ? 0.55 : 0.16) * s * sp + 0.12));
      v[o + 1] = v[o + 1] * kv + G * B[i] * s * h; v[o] *= kh; v[o + 2] *= kh;
    }
  }
  sbEffekte(dt) {
    const sb = this.Z.sb, K = this.sbK, fx = this.Z.fx, T = this.tmp, P = T.eP || (T.eP = v3()), V = T.eV || (T.eV = v3()), wy = this.y0, tt = this.F.simT; let laut = 0, nE = 0; if (!K || !sb.wach) return 0;
    for (let i = 0; i < sb.nK; i++) {
      if (!K[i]) { this.sbL[i] = null; continue; } const o = i * 3; P.set(sb.x[o] + sb.O.x, wy, sb.x[o + 2] + sb.O.z); V.set(sb.v[o], sb.v[o + 1], sb.v[o + 2]); const sp = V.length(), tief = wy - sb.x[o + 1] - sb.O.y;
      if (K[i] === 2) { K[i] = 1; if (sp > 6 && nE < 3 && tt - (this.sbE || 0) > 0.05) { nE++; if (nE === 3) this.sbE = tt; this.einschlag(P, V, clamp(sp / 60, 0.1, 1), 1.4, tt); } }
      if (sp < 1.2 || tief > 3) continue; const k = clamp(sp / 40, 0, 1); laut += 0.02 + 0.09 * k; this.sbAcc[i] += dt * (2 + 26 * k); if (this.sbAcc[i] >= 3) { this.sbAcc[i] = 0; const l = Math.hypot(V.x, V.z) || 1; fx.spritzer(P, V, 3, [-V.z / l, V.x / l, 1.2, 1.5 + 8 * k, 0.4 + 0.4 * k, 0]); }
      if (Math.random() < dt * 2 * k) this.dampf(P, V, 2);
      const L = this.sbL[i]; if (i % 2 === 0 && (!L || L.distanceToSquared(P) > 20)) { this.sbL[i] = P.clone(); fx.schaum.add(P.x, P.z, 1.2 + Math.random(), 1.5 + 2.5 * k, 9 + 22 * k, 0.45 + 0.45 * k, tt); }
    }
    return laut;
  }
}
