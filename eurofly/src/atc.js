// ===== atc.js · Flughafen im Flug: Himmelspunkte, Info-Fenster, Landeerlaubnis, Piste zeigen (H), Parkplatz zuweisen (seit v0.16) =====
// Ablauf: Punkt über dem Flughafen anklicken → Info-Fenster → „Nach Landeerlaubnis fragen“ → das Spiel nennt die Piste und die Anflugseite.
// Seit v0.61.1 meldet landung.js die Landung (vorher 10 s Bodenkontakt auf genau dieser Piste; auf kurzen Pisten war man da schon abgerollt) → das Spiel weist den nächsten Parkplatz zu, auch ohne Landeerlaubnis. Kommt die Nase im Stand an dessen Ende an → „angekommen“.
// Ereignisse für spätere Updates: window-Event „ef-atc“ mit detail.type = "clearance" | "landed" | "arrived" (+ airport, runway, parking).
import * as THREE from "three";
import { t, addTexts, L2, clamp, el, PR, fmt, DEG } from "ef/core.js";
import { dir8, hdgOf, textSprite } from "ef/airport.js";
import { MarkerEbene } from "ef/marker.js";   // Anflug-Marken über dem fertigen Bild (v0.39.4)
import { verschiebbar, platzieren } from "ef/popup.js";   // Fenster verschiebbar (seit v0.18)

addTexts({
  atKind_intl: L2("Internationaler Flughafen", "International airport"), atKind_reg: L2("Regionalflughafen", "Regional airport"), atKind_field: L2("Flugplatz", "Airfield"),
  atMin: L2("Minimieren", "Minimise"), atAsk: L2("Nach Landeerlaubnis fragen", "Request landing clearance"), atAsk2: L2("Erneut nach Landeerlaubnis fragen", "Request clearance again"), atShow: L2("H · Piste zeigen", "H · Show runway"),
  atRw: L2("Pisten", "Runways"), atNoRw: L2("Keine Piste in dieser Flughafen-Zone.", "No runway inside this airport zone."), atPk: L2("Parkplätze: {n}", "Parking stands: {n}"), atDist: L2("{d} km entfernt", "{d} km away"),
  atNone: L2("Noch keine Freigabe.", "No clearance yet."),
  atClear: L2("Landeerlaubnis erteilt: Piste {r} ({l} m). Anflug aus {s}. Taste H zeigt die Piste.", "Cleared to land: runway {r} ({l} m). Approach from the {s}. Press H to show the runway."),
  atOther: L2("Andere Piste verwenden:", "Use another runway:"), atRwBtn: L2("Piste {r} · {l} m", "Runway {r} · {l} m"), atToastSwitch: L2("Neue Freigabe: Piste {r} ({l} m), Anflug aus {s}", "New clearance: runway {r} ({l} m), approach from the {s}"),
  atLen: L2("Länge", "Length"), atWid: L2("Breite", "Width"),
  atGeb: L2("Landegebühr: {e}", "Landing fee: {e}"),
  atTaxi: L2("Rollen Sie zu Parkplatz {n}.", "Taxi to parking stand {n}."), atNoPark: L2("Gelandet. In dieser Zone gibt es keinen Parkplatz.", "Landed. There is no parking stand in this zone."),
  atArr: L2("Angekommen auf Parkplatz {n}.", "Arrived at parking stand {n}."),
  atToastClear: L2("Landeerlaubnis: Piste {r}, Anflug aus {s}", "Cleared to land: runway {r}, approach from the {s}"),
  atToastTaxi: L2("Rollen Sie zu Parkplatz {n}", "Taxi to parking stand {n}"), atToastArr: L2("Angekommen auf Parkplatz {n}", "Arrived at parking stand {n}"),
  atPapi: L2("PAPI: {x}", "PAPI: {x}"), atPapi0: L2("viel zu niedrig", "much too low"), atPapi1: L2("etwas zu niedrig", "slightly too low"), atPapi2: L2("genau richtig", "on the glide path"), atPapi3: L2("etwas zu hoch", "slightly too high"), atPapi4: L2("zu hoch", "too high"),
  atNoClr: L2("Keine Landeerlaubnis. Erst beim Flughafen anfragen.", "No landing clearance. Request it from the airport first."), atNoRwT: L2("Dieser Flughafen hat keine Piste.", "This airport has no runway.")
});

const v3 = () => new THREE.Vector3();
const lang = (n) => Math.round(n).toLocaleString(PR.lang === "en" ? "en" : "de");
const num = (n, d) => String(+n.toFixed(d)).replace(".", PR.lang === "en" ? "." : ",");
/* Anflug-Tore (v0.39.4): Abstand zur Schwelle in m, bis 2920 m (vorher 1460 m); ZEIGE_T = Anzeigedauer in s (vorher 5) */
const TOR_WEIT = 2920, TORE = [100, 270, 440, 620, 810, 1010, 1220, 1440, 1680, 1930, 2200, 2540, TOR_WEIT], ZEIGE_T = 15;
export class Atc {
  constructor(fl) {
    this.fl = fl; this.world = fl.world; this.mk = new MarkerEbene(fl.eng); this.st = null; this.open = -1; this.showT = 0; this.vis = null; this.beacon = null; this.txT = 0;
    const r = this.root = el("div", "ef-atc"); fl.root.appendChild(r);
    r.innerHTML = '<div class="ef-atcdots"></div><div class="ef-atcpan" hidden><div class="ef-atch"><b class="ef-atcn"></b><button data-a="min" title="' + t("atMin") + '">–</button></div><div class="ef-atck"></div><div class="ef-atcr"></div><div class="ef-atcs"></div><div class="ef-atcalt" hidden></div><div class="ef-atcb"><button data-a="ask" class="ef-pri"></button><button data-a="show">' + t("atShow") + "</button></div></div>";
    this.dots = r.querySelector(".ef-atcdots"); this.pan = r.querySelector(".ef-atcpan"); verschiebbar(this.pan, ".ef-atch", "atc");
    (this.world.apInfo || []).forEach((f, i) => { const b = el("button", "ef-atcdot"); b.setAttribute("data-i", i); b.title = f.ap.name; b.innerHTML = "<i></i><span>" + f.ap.name.replace(/</g, "&lt;") + "</span>"; this.dots.appendChild(b); f.gy = this.world.terrain.heightAt(f.cx, f.cz); });
    this.onClick = (e) => {
      const d = e.target.closest(".ef-atcdot"); if (d) { this.open = +d.getAttribute("data-i"); this.fill(true); e.stopPropagation(); return; }
      const b = e.target.closest("[data-a]"); if (!b) return; const a = b.getAttribute("data-a");
      if (a === "min") { this.open = -1; this.pan.hidden = true; } else if (a === "ask") this.ask(); else if (a === "show") this.zeige(); else if (a === "rw") { const k = b.getAttribute("data-rw").split(",").map(Number); this.waehle(k[0], k[1]); }
      e.stopPropagation();
    };
    r.addEventListener("click", this.onClick);
  }
  info() { return (this.world.apInfo || [])[this.open] || null; }
  ev(type, o) { try { window.dispatchEvent(new CustomEvent("ef-atc", { detail: Object.assign({ type: type }, o || {}) })); } catch (e) {} }
  reset() { this.st = null; this.showT = 0; this.clearVis(); this.clearBeacon(); this.fill(); }
  // ---------- Fenster ----------
  fill(full) {
    const f = this.info(); this.pan.hidden = !f; if (!f) return; if (full) platzieren(this.pan, "atc");
    const q = this.pan.querySelector.bind(this.pan), p = this.fl.p, dist = Math.hypot(f.cx - p.x, f.cz - p.z) / 1000, st = this.st && this.st.i === this.open ? this.st : null;
    q(".ef-atcn").textContent = f.ap.name; q(".ef-atck").textContent = t("atKind_" + f.ap.kind) + " · " + fmt(t("atDist"), { d: num(dist, 1) });
    if (full) q(".ef-atcr").innerHTML = (f.rwys.length ? "<b>" + t("atRw") + "</b>" + f.rwys.map((r) => '<div class="ef-atcrw"><b>' + r.name + "</b><span>" + t("atLen") + " <b>" + lang(r.len) + " m</b> · " + t("atWid") + " " + num(r.w, 0) + " m</span></div>").join("") : '<div class="ef-dim">' + t("atNoRw") + "</div>") + "<div>" + fmt(t("atPk"), { n: f.park.length }) + (this.fl.karriere && f.rwys.length ? " · " + fmt(t("atGeb"), { e: this.fl.karriere.gebText(f) }) : "") + "</div>";
    let s = t("atNone"), altH = "";
    if (st) {
      const rn = st.e.name, side = dir8((hdgOf(st.e.u.x, st.e.u.z) + 180) % 360, PR.lang);
      if (st.phase === "clear") {
        s = fmt(t("atClear"), { r: rn, s: side, l: lang(st.rw.len) });
        const pw = this.fl.bl && this.fl.air && this.fl.bl.werte; if (pw) { const n = pw[0] + pw[1] + pw[2] + pw[3]; s += '<div class="ef-papi">' + pw.map((k) => "<i" + (k ? "" : ' class="ef-rot"') + "></i>").join("") + "<span>" + fmt(t("atPapi"), { x: t("atPapi" + n) }) + "</span></div>"; }   /* v0.56 */
        /* v0.28: andere Piste (oder andere Richtung) wählen */
        const alt = []; f.rwys.forEach((rw, ri) => rw.ends.forEach((e, ei) => { if (e !== st.e) alt.push('<button data-a="rw" data-rw="' + ri + "," + ei + '">' + fmt(t("atRwBtn"), { r: e.name, l: lang(rw.len) }) + "</button>"); }));
        altH = alt.length ? "<span>" + t("atOther") + "</span>" + alt.join("") : "";
      }
      else if (st.phase === "taxi") s = fmt(t("atTaxi"), { n: st.park.nr }); else if (st.phase === "arrived") s = fmt(t("atArr"), { n: st.park.nr }); else s = t("atNoPark");
    }
    if (this.lastS !== s || full) { this.lastS = s; q(".ef-atcs").innerHTML = s; }
    if (this.lastAlt !== altH || full) { this.lastAlt = altH; const A = q(".ef-atcalt"); A.innerHTML = altH; A.hidden = !altH; }   /* Pisten-Knöpfe nur bei Änderung neu (sonst gehen Klicks verloren) */ q('[data-a="ask"]').textContent = t(st ? "atAsk2" : "atAsk");
  }
  // ---------- Landeerlaubnis ----------
  ask() {
    const f = this.info(); if (!f) return;
    if (!f.rwys.length) { this.fl.toast(t("atNoRwT")); return; }
    const P = this.fl.p; let best = null;
    f.rwys.forEach((rw) => rw.ends.forEach((e) => {
      const vx = P.x - e.T.x, vz = P.z - e.T.z, along = vx * e.u.x + vz * e.u.z, lat = vx * -e.u.z + vz * e.u.x;
      const sc = Math.hypot(vx, vz) + Math.abs(lat) * 0.5 + (along > 0 ? 6000 : 0);   // Anflugseite: vor der Schwelle, möglichst in Bahnrichtung
      if (!best || sc < best.sc) best = { sc: sc, rw: rw, e: e };
    }));
    this.clearBeacon(); this.st = { i: this.open, f: f, rw: best.rw, e: best.e, phase: "clear", still: 0, park: null };
    const side = dir8((hdgOf(best.e.u.x, best.e.u.z) + 180) % 360, PR.lang);
    this.fl.toast(fmt(t("atToastClear"), { r: best.e.name, s: side }) + " · " + lang(best.rw.len) + " m"); this.ev("clearance", { airport: f.ap.name, runway: best.e.name });
    this.fill(); this.zeige();
  }
  /* v0.28: bestimmte Piste/Richtung als Freigabe setzen */
  waehle(ri, ei) {
    const st = this.st, f = st ? st.f : null; if (!f || st.phase !== "clear") return; const rw = f.rwys[ri], e = rw && rw.ends[ei]; if (!e) return;
    st.rw = rw; st.e = e; const side = dir8((hdgOf(e.u.x, e.u.z) + 180) % 360, PR.lang);
    this.fl.toast(fmt(t("atToastSwitch"), { r: e.name, s: side, l: lang(rw.len) })); this.ev("clearance", { airport: f.ap.name, runway: e.name }); this.fill(); this.zeige();
  }
  // ---------- Piste zeigen (H): Piste, Anflug-Tore und Gleitpfad für ZEIGE_T Sekunden ----------
  zeige() {
    const st = this.st; if (!st) { this.fl.toast(t("atNoClr")); return; }
    this.clearVis(); const g = this.vis = new THREE.Group(), e = st.e, rw = st.rw, road = rw.road, M = this.mk;
    const mat = new THREE.MeshBasicMaterial({ color: 0x4FD8E8, transparent: true, opacity: 0.4, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.vmats = [[mat, 0.4]];
    /* v0.39.4: alles außer der leuchtenden Bahnfläche liegt in der Marker-Ebene (marker.js) und wird vom Look nicht verändert */
    const kante = M.mat("#5BF0FF", { br: 1.4, px: 0.0022 }), tor = M.mat("#5BF0FF", { br: 2.4, px: 0.0032 }), pfad = M.mat("#FFE45C", { br: 1.2, px: 0.0022, rand: "#3A2C00" }), strahl = M.mat("#5BF0FF", { br: 6, px: 0.0042, a: 0.85, kern: 0.5, rand: "#0E7F92" });
    [kante, tor, pfad].forEach((m) => this.vmats.push([m, 1])); this.vmats.push([strahl, 0.85]);
    /* Piste als leuchtende Fläche mit heller Kante */
    { const P = [], K = [], hw = rw.w / 2, a3 = (q) => [q.x, q.y, q.z]; for (let d = 0; d < road.len; d += 8) { const a = road.secAt(d), b = road.secAt(Math.min(road.len, d + 8)), A = [road.at(a, -hw, 0.35), road.at(a, hw, 0.35), road.at(b, hw, 0.35), road.at(b, -hw, 0.35)]; [0, 1, 2, 0, 2, 3].forEach((i) => P.push(A[i].x, A[i].y, A[i].z)); const s = [-e.u.z, 0, e.u.x]; K.push([a3(road.at(a, -hw, 0.5)), a3(road.at(b, -hw, 0.5)), s], [a3(road.at(a, hw, 0.5)), a3(road.at(b, hw, 0.5)), s]); }
      const gm = new THREE.BufferGeometry(); gm.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(gm, mat); m.renderOrder = 15; m.frustumCulled = false; this.visB = m; this.fl.eng.scene.add(m); g.add(M.band(K, kante)); }
    /* Anflug-Tore: Rahmen quer zur Bahn auf dem 3°-Gleitpfad, doppelt so weit wie früher (bis TOR_WEIT) und nach außen größer; dazu der Pfad als Linie, Pfeile und ein Lichtstrahl an der Schwelle */
    const u = e.u, rt = { x: -u.z, z: u.x }, W0 = Math.max(rw.w + 40, 80), tg = Math.tan(3 * DEG), TL = [], PL = [], hoch = (dd) => { const x = e.T.x - u.x * dd, z = e.T.z - u.z * dd; return [x, Math.max(e.T.y + dd * tg + 21, this.world.terrain.heightAt(x, z) + 27), z]; };
    let alt = null; TORE.forEach((dd, k) => {
      const c = hoch(dd), f = 1 + 0.9 * dd / TOR_WEIT, w = W0 * f / 2, h = 15 * f, E = (a, b) => [c[0] + rt.x * w * a, c[1] + h * b, c[2] + rt.z * w * a], s = [rt.x, 0, rt.z], o = [0, 1, 0];
      TL.push([E(-1, 1), E(1, 1), o], [E(-1, -1), E(1, -1), o], [E(-1, -1), E(-1, 1), s], [E(1, -1), E(1, 1), s]);
      if (k % 2 === 1) TL.push([E(-0.22, 0.32), E(0, -0.2), o], [E(0.22, 0.32), E(0, -0.2), o]);   /* Pfeil in Flugrichtung nach unten */
      if (alt) PL.push([alt, c, null]); else PL.push([[e.T.x, e.T.y + 3, e.T.z], c, null]); alt = c;
    });
    g.add(M.band(TL, tor)); g.add(M.band(PL.flatMap((l) => { const n = Math.max(1, Math.round(Math.hypot(l[1][0] - l[0][0], l[1][2] - l[0][2]) / 60)), at = (q) => l[0].map((v, i) => v + (l[1][i] - v) * q); return Array.from({ length: n }, (_, i) => [at(i / n), at((i + 0.55) / n), null]); }), pfad));
    g.add(M.band([[[e.T.x, e.T.y, e.T.z], [e.T.x, e.T.y + 900, e.T.z], null]], strahl));
    const sp = textSprite(e.name, "#9FF6FF"); sp.material.toneMapped = false; sp.position.set(e.T.x, e.T.y + 90, e.T.z); sp.userData.lab = 1.5; g.add(sp); this.vmats.push([sp.material, 1]);
    M.add(g); this.showT = ZEIGE_T;
  }
  clearVis() { if (!this.vis) return; this.mk.remove(this.vis); if (this.visB) { this.fl.eng.scene.remove(this.visB); this.visB.geometry.dispose(); this.visB.material.dispose(); this.visB = null; } this.vis.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.vis = null; this.vmats = null; }
  // Parkplatz-Leuchtfeuer (gelb, pulsierend) bis zur Ankunft
  setBeacon(p) {
    this.clearBeacon(); const g = this.beacon = new THREE.Group(), y0 = p.end.y, m = this.mk.band([[[p.end.x, y0, p.end.z], [p.end.x, y0 + 160, p.end.z], null]], this.mk.mat("#FFC83A", { br: 4, px: 0.0035, kern: 0.35, rand: "#7A5200" }));
    this.mk.add(m); this.beaconB = m; const sp = textSprite("P" + p.nr, "#FFD66B"); sp.material.toneMapped = false; sp.position.y = 175; sp.userData.lab = 1; g.add(sp); g.position.set(p.end.x, p.end.y, p.end.z); this.beacon.userData.mat = m.material; this.mk.add(g);
  }
  clearBeacon() { if (!this.beacon) return; this.mk.remove(this.beacon); if (this.beaconB) { this.mk.remove(this.beaconB); this.beaconB.geometry.dispose(); this.beaconB.material.dispose(); this.beaconB = null; } this.beacon.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.beacon = null; }
  nose() { const fl = this.fl, L = fl.P.legs.find((l) => l.nose); return L ? v3().set(L.A[0], L.A[1], L.A[2]).applyQuaternion(fl.q).add(fl.p) : fl.p; }
  // ---------- von landung.js ----------
  /* gelandet: nächsten Parkplatz zuweisen */
  gelandet(f) {
    const fl = this.fl, st0 = this.st; if (st0 && st0.f === f && st0.phase !== "clear") return; let S = st0 && st0.f === f ? st0 : null;
    if (!S) { let b = null; f.rwys.forEach((rw) => rw.ends.forEach((e) => { const d = Math.hypot(e.T.x - fl.p.x, e.T.z - fl.p.z); if (!b || d < b.d) b = { d: d, rw: rw, e: e }; })); S = { i: f.i, f: f, rw: b && b.rw, e: b && b.e, still: 0, park: null }; }
    let best = null; f.park.forEach((p) => { const d = Math.hypot(p.end.x - fl.p.x, p.end.z - fl.p.z); if (!best || d < best.d) best = { d: d, p: p }; });
    this.clearVis(); this.clearBeacon(); this.st = S; this.ev("landed", { airport: f.ap.name, runway: S.e ? S.e.name : "" });
    if (best) { S.park = best.p; S.phase = "taxi"; S.still = 0; this.setBeacon(best.p); fl.toast(fmt(t("atToastTaxi"), { n: best.p.nr })); } else { S.phase = "nopark"; fl.toast(t("atNoPark")); } this.fill();
  }
  durchgestartet() {}
  /* wieder in der Luft: der alte Parkplatz gilt nicht mehr */
  abgeflogen() { if (this.st && this.st.phase !== "clear") { this.st = null; this.clearBeacon(); this.fill(); } }
  // ---------- jedes Bild ----------
  update(dt) {
    const fl = this.fl, cam = fl.eng.camera; cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const cv = fl.eng.renderer.domElement, W = fl.eng.vw || cv.clientWidth, H = fl.eng.vh || cv.clientHeight, st = this.st, tmp = v3();
    /* Punkte im Himmel */
    this.dots.childNodes.forEach((b) => {
      const f = this.world.apInfo[+b.getAttribute("data-i")]; if (!f) return;
      tmp.set(f.cx, (f.gy || 0) + 160, f.cz).project(cam);
      const on = tmp.z < 1 && Math.abs(tmp.x) < 1.04 && Math.abs(tmp.y) < 1.04 && this.open !== +b.getAttribute("data-i");
      b.style.display = on ? "" : "none"; if (on) b.style.transform = "translate(" + ((tmp.x * 0.5 + 0.5) * W).toFixed(1) + "px," + ((-tmp.y * 0.5 + 0.5) * H).toFixed(1) + "px)";
    });
    /* Beschriftungen im Raum bleiben gleich groß am Bildschirm */
    [this.vis, this.beacon].forEach((G) => { if (G) G.traverse((o) => { if (o.userData.lab) { const f = +o.userData.lab || 1, d = o.getWorldPosition(tmp).distanceTo(cam.position), k = f * Math.min(0.2, 0.055 + 12 / Math.max(1, d)); o.scale.set(d * k, d * k * 0.5, 1); }   /* v0.28: kleiner, besonders aus der Ferne (vorher 0,2 × Abstand = riesig) */ }); });
    if (this.showT > 0) {
      this.showT -= dt; const k = clamp(this.showT / 1, 0, 1); if (this.vmats) this.vmats.forEach((m) => { if (m[0].uniforms) m[0].uniforms.uA.value = m[1] * k; else m[0].opacity = m[1] * k; }); if (this.showT <= 0) this.clearVis();
    }
    if (this.beacon) { const m = this.beacon.userData.mat; if (m) m.uniforms.uA.value = 0.75 + 0.25 * Math.sin(performance.now() / 300); }
    if (st && !fl.crashed) {
      if (st.phase === "taxi") {
        const p = st.park, N = this.nose(), vx = N.x - p.end.x, vz = N.z - p.end.z, along = vx * p.u.x + vz * p.u.z, lat = vx * -p.u.z + vz * p.u.x;
        if (!fl.air && fl.v.length() < 0.7 && along > -45 && along < 8 && Math.abs(lat) < p.w / 2 + 3) st.still += dt; else st.still = 0;
        if (st.still >= 1.5) { st.phase = "arrived"; this.clearBeacon(); fl.toast(fmt(t("atToastArr"), { n: p.nr })); this.ev("arrived", { airport: st.f.ap.name, runway: st.e.name, parking: p.nr }); this.fill(); }
      }
    }
    this.txT -= dt; if (this.txT <= 0) { this.txT = 0.3; if (this.open >= 0) this.fill(); }
  }
  dispose() { this.root.removeEventListener("click", this.onClick); this.clearVis(); this.clearBeacon(); this.mk.dispose(); this.root.remove(); }
}
