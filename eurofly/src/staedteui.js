// ===== staedteui.js · Map-Editor, Reiter STÄDTE (seit v0.77): Stadtgebiet mit dem Pinsel malen, Straßennetz generieren =====
// Wird in editor.js an Editor.prototype gehängt. Das Netz selbst steht in strassennetz.js, Häuser an die Straße stellt der Gebäude-Pinsel (bauten.js).
import * as THREE from "three";
import { t, addTexts, L2, esc, fmt, PR } from "ef/core.js";
import { autosave } from "ef/sceneio.js";
import { MZ } from "ef/strassennetz.js";
import { bautenStrasseFrei } from "ef/bauten.js";

addTexts({
  tStaedte: L2("STÄDTE", "CITIES"), sgNew: L2("+ Neue Stadt", "+ New city"), sgList: L2("Städte", "Cities"), sgName: L2("Name der Stadt", "City name"), sgNone: L2("Noch keine Stadt. Mit „+ Neue Stadt“ anfangen.", "No city yet. Start with “+ New city”."),
  sgHelp: L2("1. Stadt anlegen und benennen. 2. Gebiet mit dem Pinsel malen. 3. Straßennetz generieren. 4. Im Reiter GEBÄUDE die Häuser malen, sie stellen sich von selbst an die Straße.", "1. Create and name a city. 2. Paint its area with the brush. 3. Generate the streets. 4. Paint buildings in the BUILDINGS tab, they line up along the streets by themselves."),
  sgMal: L2("Gebiet malen", "Paint area"), sgWeg: L2("Gebiet löschen", "Erase area"), sgMalH: L2("Linke Maustaste halten und malen, Umschalt löscht. Klick auf eine andere Stadt wählt sie aus.", "Hold the left mouse button to paint, Shift erases. Click another city to select it."),
  sgStil: L2("Straßen-Stil", "Street style"), sg_eu: L2("Europäisch", "European"), sg_us: L2("Amerikanisch", "American"), sgCell: L2("Abstand der Straßen", "Street spacing"), sgAng: L2("Drehung", "Rotation"),
  sgGen: L2("Straßennetz generieren", "Generate streets"), sgGen2: L2("Neues Gebiet dazu generieren", "Generate the new area"), sgGen3: L2("Mit neuen Einstellungen generieren", "Generate with new settings"), sgRnd: L2("Ganz neu würfeln", "Re-roll everything"), sgHaus: L2("Häuser malen →", "Paint buildings →"), sgDel: L2("Stadt entfernen", "Remove city"), sgDelJ: L2("Wirklich? Gebiet und Straßen sind dann weg, Häuser bleiben stehen", "Really? Area and streets will be gone, buildings stay"),
  sgInfo: L2("{a} km² Gebiet · {l} km Straßen", "{a} km² area · {l} km of streets"), sgOk: L2("{n} neue Straßenstücke", "{n} new street sections"), sgOk2: L2("{n} Straßenstücke, {h} Häuser standen im Weg und wurden entfernt", "{n} street sections, {h} buildings were in the way and removed"), sgNix: L2("Hier passt keine neue Straße hin. Gebiet größer malen (Wasser, Flughäfen und steile Hänge bleiben frei).", "No new street fits here. Paint a larger area (water, airports and steep slopes stay clear)."), sgNeu: L2("Stadt {n}", "City {n}"),
  bStr: L2("An Straßen ausrichten", "Line up along streets"), bStrH: L2("Liegt im Pinsel eine Stadtstraße, stehen die Häuser mit der Vorderseite am Gehweg. Für lückenlose Häuserzeilen den Mindestabstand auf 0 stellen.", "If there is a city street under the brush, buildings face the pavement. For closed rows of houses set the minimum gap to 0.")
});

export const StaedteUI = {
  sgInit() { this.sgSel = null; this.sgG = null; this.sgT = 0; if (!(this.s.sr_ > 0)) this.s.sr_ = 300; if (!this.s.smode) this.s.smode = "paint"; if (this.s.bstr == null) this.s.bstr = true; },
  sgCur() { const L = this.world.netz.L; return L.find((C) => C.id === this.sgSel) || null; },
  sgKey(C) { return C.stil + "," + C.cell + "," + C.ang; },
  sgPanel() {
    const N = this.world.netz, C = this.sgCur(), s = this.s, sl = (k, lab, a, b, st, v, u) => '<label class="ef-row"><span>' + lab + ' <em id="pv-' + k + '">' + v + u + '</em></span><input type="range" data-k="' + k + '" min="' + a + '" max="' + b + '" step="' + st + '" value="' + v + '" data-u="' + u + '"></label>';
    let h = "<h3>" + t("tStaedte") + '</h3><p class="ef-dim">' + t("sgHelp") + '</p><div class="ef-btns"><button data-sg="new" class="' + (N.L.length ? "" : "ef-pri") + '">' + t("sgNew") + "</button></div>";
    h += N.L.length ? '<div class="ef-row"><span>' + t("sgList") + '</span></div><div class="ef-groups">' + N.L.map((q) => '<button data-sg="sel" data-i="' + q.id + '" aria-pressed="' + (q === C) + '">' + esc(q.name) + "</button>").join("") + "</div>" : '<p class="ef-dim">' + t("sgNone") + "</p>";
    if (C) {
      const seg = (k, L, v) => '<div class="ef-seg">' + L.map((o) => '<button data-sg="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (o[0] === v) + '">' + o[1] + "</button>").join("") + "</div>";
      h += '<div class="ef-box"><label class="ef-row"><span>' + t("sgName") + '</span><input type="text" maxlength="40" data-k="sg_name" value="' + esc(C.name) + '"></label><p class="ef-dim" id="ef-sginfo">' + this.sgInfo(C) + "</p>" +
        '<div class="ef-row"><span>' + t("sgStil") + "</span></div>" + seg("stil", [["eu", t("sg_eu")], ["us", t("sg_us")]], C.stil) + seg("mode", [["paint", t("sgMal")], ["erase", t("sgWeg")]], s.smode) + sl("sg_r", t("radius"), 20, 2000, 10, s.sr_, " m") +
        '<div class="ef-btns ef-col"><button data-sg="gen" class="ef-pri"' + (C.M.size || C.E.length ? "" : " disabled") + ">" + t(!C.E.length ? "sgGen" : C.g === this.sgKey(C) ? "sgGen2" : "sgGen3") + '</button></div><p class="ef-dim">' + t("sgMalH") + "</p>" + sl("sg_cell", t("sgCell"), 60, 200, 5, C.cell, " m") + sl("sg_ang", t("sgAng"), 0, 89, 1, C.ang, "°") +
        '<div class="ef-btns ef-col">' + (C.E.length ? '<button data-sg="rnd">' + t("sgRnd") + '</button><button data-sg="haus">' + t("sgHaus") + "</button>" : "") + '<button data-sg="del">' + t(this.sgDelS === C.id ? "sgDelJ" : "sgDel") + "</button></div></div>";
    }
    return h;
  },
  sgInfo(C) { const z = (v) => v.toFixed(1).replace(".", PR.lang === "en" ? "." : ","), N = this.world.netz; return fmt(t("sgInfo"), { a: z(N.flaeche(C)), l: z(N.laenge(C) / 1000) }); },
  sgClick(a, b) {
    const w = this.world, N = w.netz, C = this.sgCur(); if (a !== "del") this.sgDelS = null;
    if (a === "new") { this.push(); let n = N.L.length + 1; while (N.L.some((q) => q.name === fmt(t("sgNeu"), { n: n }))) n++; const q = N.neu(fmt(t("sgNeu"), { n: n }), C ? C.stil : "eu"); this.sgSel = q.id; this.s.smode = "paint"; autosave(w); this.panel(); const i = this.root.querySelector('[data-k="sg_name"]'); if (i) { i.focus(); i.select(); } return; }
    if (a === "sel") { this.sgSel = b.getAttribute("data-i"); const q = this.sgCur(), m = q && N.mitte(q); if (m) { this.cam.x = m[0]; this.cam.z = m[1]; } this.panel(); return; }
    if (!C) return;
    if (a === "mode") { this.s.smode = b.getAttribute("data-v"); this.panel(); return; }
    if (a === "stil") { const v = b.getAttribute("data-v"); if (v !== C.stil) { this.push(); C.stil = v; autosave(w); } this.panel(); return; }
    if (a === "haus") { this.setTool("bau"); return; }
    if (a === "del") { if (this.sgDelS !== C.id) { this.sgDelS = C.id; this.panel(); return; } this.sgDelS = null; this.push(); const bb = N.bb; N.weg(C); this.sgSel = N.L.length ? N.L[N.L.length - 1].id : null; if (bb) w.netzFrei(bb); autosave(w); this.panel(); return; }
    if (a === "gen" || a === "rnd") {
      this.push(); const ganz = a === "rnd" || C.g !== this.sgKey(C), bb = N.bb; if (a === "rnd") C.seed = 1 + Math.floor(Math.random() * 999999); const n = N.erzeugen(C, ganz); C.g = this.sgKey(C); const h = bautenStrasseFrei(w.bauten);
      const b2 = N.bb, B = bb && b2 ? [Math.min(bb[0], b2[0]), Math.min(bb[1], b2[1]), Math.max(bb[2], b2[2]), Math.max(bb[3], b2[3])] : b2 || bb; if (B) w.netzFrei(B); autosave(w); this.panel();
      this.app.toast(n > 0 ? fmt(t(h ? "sgOk2" : "sgOk"), { n: n, h: h }) : t("sgNix"), 5000);
    }
  },
  sgInput(k, v) { const C = this.sgCur(), q = k.slice(3); if (q === "r") { this.s.sr_ = +v; return; } if (!C) return; if (!this.sliding) { this.push(); this.sliding = true; } if (q === "name") C.name = String(v).slice(0, 40); else if (q === "cell") C.cell = +v; else if (q === "ang") C.ang = +v; },
  sgChange(k) { this.sliding = false; const C = this.sgCur(); if (!C) return; if (k === "sg_name") { if (!C.name.trim()) C.name = fmt(t("sgNeu"), { n: this.world.netz.L.indexOf(C) + 1 }); const b = this.root.querySelector('[data-sg="sel"][data-i="' + C.id + '"]'); if (b) b.textContent = C.name; autosave(this.world); } else if (k !== "sg_r") { autosave(this.world); this.panel(); } },
  /* Klick: auf eine andere Stadt = auswählen, sonst Strich beginnen. Rückgabe: wird gemalt? */
  sgDown(e) { const g = this.groundHit(e.clientX, e.clientY); if (!g) return false; const o = this.world.netz.an(g.x, g.z), C = this.sgCur(); if (o && o !== C) { this.sgSel = o.id; this.panel(); return false; } return !!C; },
  sgMalen(hp, weg) { const C = this.sgCur(); if (!C) return; if (this.world.netz.malen(C, hp.x, hp.z, this.s.sr_, weg)) this.sgAlt = true; },
  sgUp() { this.sgAlt = true; this.panel(); },
  sgAus() { if (this.sgG) { this.eng.scene.remove(this.sgG); this.sgG.geometry.dispose(); this.sgG = null; } },
  /* gemalte Gebiete durchscheinend über dem Gelände: je Reihe zusammenhängende Felder in Stücken von höchstens 96 m */
  sgZeigen() {
    if (this.s.tool !== "staedte") { if (this.sgG) this.sgG.visible = false; return; } const now = performance.now(), N = this.world.netz, key = this.sgSel + "|" + N.L.map((C) => C.id + C.M.size).join(",") + N.ver; if (this.sgG) this.sgG.visible = true; if ((key === this.sgK && !this.sgAlt) || now - this.sgT < 120) return; this.sgK = key; this.sgAlt = false; this.sgT = now;
    const P = [], K = [], I = [], T = this.world.terrain, cur = this.sgCur(), y = (i, j) => T.heightAt(i * MZ, j * MZ) + 1.5;
    N.toMaske((C, j, a, l) => { const f = C === cur ? [1, 0.42, 0.24] : [0.35, 0.68, 0.78]; for (let q = 0; q < l; q += 4) { const n = Math.min(4, l - q), o = P.length / 3; [[a + q, j], [a + q + n, j], [a + q + n, j + 1], [a + q, j + 1]].forEach((p) => { P.push(p[0] * MZ, y(p[0], p[1]), p[1] * MZ); K.push(...f); }); I.push(o, o + 2, o + 1, o, o + 3, o + 2); } });
    this.sgAus(); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); const m = this.sgG = new THREE.Mesh(g, this.sgMat || (this.sgMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }))); m.renderOrder = 9; m.frustumCulled = false; this.eng.scene.add(m);
    const i = this.root.querySelector("#ef-sginfo"); if (i && cur) i.textContent = this.sgInfo(cur); const b = this.root.querySelector('[data-sg="gen"]'); if (b && cur) b.disabled = !(cur.M.size || cur.E.length);
  }
};
