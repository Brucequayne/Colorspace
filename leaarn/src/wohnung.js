// ===== wohnung.js · Wohnung einrichten und Möbel-Lager (seit v0.24) =====
// Am Laptop öffnet „Wohnung einrichten“ eine Ansicht von oben auf das eigene Zuhause: Möbel anklicken und woanders abstellen, drehen (R),
// ins Lager räumen (Entf) oder aus dem Lager holen. Das Lager sieht man nur hier (nicht im normalen Inventar).
// Spielstand: save.wohnung = { haus, layout, lager, next }
//   haus   = Haus-ID des aktuellen Zuhauses ("start" = Starterhaus, sonst "<Art>@x,z")
//   layout = { Haus-ID: [Möbel] } – ersetzt die Möbel aus dem Bauplan dieses Hauses (Wände, Böden, Dach bleiben aus dem Bauplan)
//   lager  = [Möbel] – eingelagerte Möbel, Reihenfolge = Reihenfolge im Lager
//   Möbel  = { id (Bauteil), x, z, r, l, uid, o (Herkunfts-Haus), ok (Hausart, wenn es als Einbaumöbel zu einem kaufbaren Haus gehört), p0 (Platz im Bauplan) }
// Jedes Möbel hat eine feste uid: Regal, Kleiderschrank und Kühlschrank behalten so ihren Inhalt (save.lager["m:<uid>"]), auch im Lager.
// Umzug (Haus kaufen/mieten): die Möbel des alten Zuhauses kommen ins Lager. Mietende: eigene Möbel aus dem Miethaus ins Lager,
// Zuhause wird wieder das Starterhaus, seine eigenen Möbel stellen sich (soweit im Lager) an ihren alten Platz zurück.
// Einbaumöbel eines gemieteten Hauses (ok) bleiben im Haus: verschieben ja, einlagern erst nach dem Kauf.
import * as THREE from "three";
import { t, addTexts, L2, tl, el, esc } from "le/core.js";
import { PARTS, HouseInst, buildHouse, LH, FLOOR, cellKey, partName } from "le/houses.js";
import { houseDef } from "le/haeuser.js";
import { besitz, kaufbar, hausName } from "le/besitz.js";
import { save, persist } from "le/save.js";
import { tick } from "le/sound.js";

addTexts({
  woTitle: L2("Wohnung einrichten", "Furnish your home"), woStore: L2("Lager", "Storage"), woEmpty: L2("Das Lager ist leer. Möbel, die du aus der Wohnung räumst, landen hier.", "Storage is empty. Furniture you take out of your home ends up here."),
  woCount: L2("{n} Möbel", "{n} pieces"), woLevel: L2("Etage", "Floor"), woEG: L2("Erdgeschoss", "Ground floor"), woOG: L2("{n}. Obergeschoss", "Floor {n}"),
  woDone: L2("Fertig (Esc)", "Done (Esc)"), woRot: L2("Drehen (R)", "Rotate (R)"), woPut: L2("Ins Lager (Entf)", "To storage (Del)"), woCancel: L2("Abbrechen", "Cancel"),
  woHold: L2("Du trägst: {n}", "Carrying: {n}"), woDrop: L2("Hier klicken: ins Lager", "Click here: put in storage"),
  woHelp: L2("Klick auf ein Möbel: aufnehmen · Klick auf den Boden: abstellen · R drehen · Entf ins Lager · Rechte Maustaste ziehen: Kamera drehen · Mausrad: Zoom · WASD: Ansicht verschieben · Bild ↑/↓: Etage",
    "Click furniture: pick up · Click the floor: put down · R rotate · Del to storage · Drag with right mouse: turn camera · Wheel: zoom · WASD: move view · Page Up/Down: floor"),
  woBlocked: L2("Hier ist kein Platz.", "There's no room here."), woBuiltIn: L2("Das gehört zum Mietshaus – du kannst es verschieben, aber erst nach dem Kauf einlagern.", "This belongs to the rented house – you can move it, but only store it after buying."),
  woDesk: L2("Den Schreibtisch mit Laptop brauchst du – verschieben geht, einlagern nicht.", "You need the desk with the laptop – you can move it, but not store it."),
  woMoved: L2("Umgezogen: {h} ist jetzt dein Zuhause. {n} Möbel sind im Lager (Laptop → Wohnung einrichten).", "Moved: {h} is your home now. {n} pieces are in storage (laptop → furnish your home)."),
  woMoved0: L2("Umgezogen: {h} ist jetzt dein Zuhause.", "Moved: {h} is your home now."),
  woBack: L2("Dein Zuhause ist wieder das Starterhaus. Deine Möbel aus {h} sind im Lager (Laptop → Wohnung einrichten).", "Your home is the starter house again. Your furniture from {h} is in storage (laptop → furnish your home)."),
  woNoHome: L2("Kein Zuhause gefunden.", "No home found.")
});
const fm = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));

// ---------- Daten ----------
export function W() { const S = save(); if (!S.wohnung) S.wohnung = { haus: "start", layout: {}, lager: [], next: 1 }; const w = S.wohnung; w.layout = w.layout || {}; w.lager = w.lager || []; w.next = w.next || 1; return w; }
export const istMoebel = (id) => !!(PARTS[id] && (PARTS[id].cat === "obj" || PARTS[id].cat === "deko"));   // „deko“: für kommende Deko-Objekte
export const hausId = (h) => (h.e.home ? "start" : h.e.k + "@" + Math.round(h.e.x) + "," + Math.round(h.e.z));
export const moebelName = (id) => partName(id).replace(/\s*\(.*\)\s*$/, "");
export function wohnHaus(world) { const id = W().haus; return world.houses.find((h) => hausId(h) === id) || world.home(); }
// darf ein Möbel ins Lager? (Einbaumöbel eines Miethauses nicht, Laptop-Schreibtisch extra geprüft)
export function lagerbar(m) { if (!m.ok) return true; const b = besitz(m.ok); return !!(b && b.art === "kauf"); }
// Bauplan eines Hauses mit gespeicherten Möbeln: Möbel aus dem Bauplan raus, gespeicherte rein (uid an Stelle 8 des Bauteils)
export function defFor(h) {
  const orig = houseDef(h.e), L = W().layout[hausId(h)]; if (!L) return orig;
  return Object.assign({}, orig, { parts: orig.parts.filter((p) => !istMoebel(p[0])).concat(L.map((m) => [m.id, m.x, m.z, m.r, m.l, 0, 0, null, m.uid])) });
}
// Möbel eines Hauses zum ersten Mal übernehmen: uids vergeben, Inhalt der Lager-Möbel umziehen (alter Schlüssel „…:Bauteil-Nummer“ → „m:uid“)
export function ensureLayout(h) {
  const w = W(), id = hausId(h); if (w.layout[id]) return w.layout[id];
  const S = save(), orig = houseDef(h.e), base = (h.e.home ? "home" : h.e.k + "@" + Math.round(h.e.x) + "," + Math.round(h.e.z)) + ":", ok = kaufbar(h.e.k) ? h.e.k : undefined, L = [];
  orig.parts.forEach((p, pi) => {
    if (!istMoebel(p[0])) return;
    const m = { id: p[0], x: p[1] | 0, z: p[2] | 0, r: (p[3] | 0) & 3, l: p[4] | 0, uid: w.next++, o: id, p0: [p[1] | 0, p[2] | 0, (p[3] | 0) & 3, p[4] | 0] }; if (ok) m.ok = ok;
    if (S.lager && S.lager[base + pi]) { S.lager["m:" + m.uid] = S.lager[base + pi]; delete S.lager[base + pi]; }
    L.push(m);
  });
  w.layout[id] = L; persist(); return L;
}
// Haus neu bauen (gleicher Map-Eintrag, neue Möbel), gibt die neue Instanz zurück
export function rebuild(world, h, orig) {
  const i = world.houses.indexOf(h); if (i < 0) return h;
  const nh = new HouseInst(h.e, orig ? houseDef(h.e) : defFor(h)); world.houseGroup.remove(h.root); h.dispose(); world.houses[i] = nh; world.houseGroup.add(nh.root); return nh;
}
// beim Start des Spielmodus: alle Häuser mit gespeicherten Möbeln umbauen; beim Verlassen zurück auf den Bauplan (für die Editoren)
export function applyAll(world) { const L = W().layout; world.houses.slice().forEach((h) => { if (L[hausId(h)]) rebuild(world, h); }); }
export function restoreAll(world) { const L = W().layout; world.houses.slice().forEach((h) => { if (L[hausId(h)]) rebuild(world, h, true); }); }

// ---------- Platz prüfen (lokale Haus-Koordinaten) ----------
const KLEIN = [0.42, 0.42];
export function flaeche(id, x, z, r) {
  if (id === "teppich") return null;   // Teppich: darf unter anderen Möbeln liegen
  const b = (PARTS[id] && PARTS[id].box) || KLEIN, w = r & 1 ? b[1] : b[0], d = r & 1 ? b[0] : b[1];
  return { x0: x + 0.5 - w / 2, x1: x + 0.5 + w / 2, z0: z + 0.5 - d / 2, z1: z + 0.5 + d / 2 };
}
const zelle = (x, z) => ({ x0: x, x1: x + 1, z0: z, z1: z + 1 });
const schneidet = (a, b, m) => a.x0 < b.x1 - m && b.x0 < a.x1 - m && a.z0 < b.z1 - m && b.z0 < a.z1 - m;
// passt Möbel m (mit x, z, r, l) ins Haus b, ohne andere Möbel (liste) oder Wände zu treffen?
export function passt(b, m, liste) {
  const F = flaeche(m.id, m.x, m.z, m.r) || zelle(m.x, m.z), e = 0.04;
  for (let cx = Math.floor(F.x0 + e); cx <= Math.floor(F.x1 - e); cx++) for (let cz = Math.floor(F.z0 + e); cz <= Math.floor(F.z1 - e); cz++) if (!b.cells.has(cellKey(cx, cz, m.l))) return false;
  const A = flaeche(m.id, m.x, m.z, m.r);
  if (A) {
    for (const o of liste) { if (o === m || o.l !== m.l) continue; const B = flaeche(o.id, o.x, o.z, o.r); if (B && schneidet(A, B, 0.08)) return false; }
    for (const s of b.segs) {
      if (s.l !== m.l || s.garden) continue;
      const sx0 = Math.min(s.ax, s.bx), sx1 = Math.max(s.ax, s.bx), sz0 = Math.min(s.az, s.bz), sz1 = Math.max(s.az, s.bz), q = 0.03;
      if (sx1 - sx0 < 1e-3) { if (sx0 > A.x0 + q && sx0 < A.x1 - q && sz1 > A.z0 + q && sz0 < A.z1 - q) return false; }
      else if (sz1 - sz0 < 1e-3) { if (sz0 > A.z0 + q && sz0 < A.z1 - q && sx1 > A.x0 + q && sx0 < A.x1 - q) return false; }
    }
  } else if (liste.some((o) => o !== m && o.l === m.l && o.id === "teppich" && o.x === m.x && o.z === m.z)) return false;   // nicht zwei Teppiche auf einer Zelle
  return true;
}
const hatSchreibtisch = (L) => L.some((m) => PARTS[m.id] && PARTS[m.id].act === "lernen");

// ---------- Umzug und Mietende ----------
// h = neues Zuhause (gekauft/gemietet). Gibt Text für die Meldung zurück (oder null, wenn man schon dort wohnt)
export function einziehen(world, h) {
  const w = W(), id = hausId(h); if (w.haus === id) return null;
  const old = wohnHaus(world); ensureLayout(h); let n = 0;
  if (old && old !== h) {
    const oid = hausId(old), L = ensureLayout(old), neuTisch = hatSchreibtisch(w.layout[id]), keep = [];
    // Laptop-Schreibtisch nur einpacken, wenn das neue Haus einen eigenen hat (sonst könnte man nicht mehr lernen)
    L.forEach((m) => { if (lagerbar(m) && (neuTisch || !(PARTS[m.id] && PARTS[m.id].act === "lernen"))) { w.lager.push(m); n++; } else keep.push(m); });
    w.layout[oid] = keep; w.haus = id; persist(); rebuild(world, old);
  } else { w.haus = id; persist(); }
  const nh = world.houses.find((x) => hausId(x) === id); if (nh) rebuild(world, nh);
  return n ? fm(t("woMoved"), { h: hausName(h.e.k), n: n }) : fm(t("woMoved0"), { h: hausName(h.e.k) });
}
// Zuhause prüfen (seit v0.24.1): Hat man neben dem Starterhaus ein gekauftes/gemietetes Haus, ist das immer das Zuhause
// (auch bei Spielständen, in denen vor v0.24 gemietet wurde). Gehört einem das Zuhause nicht mehr, zurück ins Starterhaus.
export function pruefen(world) {
  const w = W(), B = save().besitz || {}, own = world.houses.find((h) => !h.e.home && B[h.e.k] && kaufbar(h.e.k));
  const cur = world.houses.find((h) => hausId(h) === w.haus);
  if (cur && !cur.e.home && !B[cur.e.k]) return ausziehen(world, cur.e.k);
  if (own && (!cur || cur.e.home)) return einziehen(world, own);
  return null;
}
// Mietvertrag für Hausart k beendet (nicht bezahlt oder gekündigt)
export function ausziehen(world, k) {
  const w = W(); let msg = null;
  world.houses.slice().forEach((h) => {
    if (h.e.k !== k) return; const id = hausId(h), L = w.layout[id];
    if (L) { L.forEach((m) => { if (m.ok !== k) w.lager.push(m); }); delete w.layout[id]; rebuild(world, h, true); }
    if (w.haus === id) {
      w.haus = "start"; msg = fm(t("woBack"), { h: hausName(k) });
      const st = world.houses.find((x) => x.e.home);
      if (st) {   // Möbel des Starterhauses aus dem Lager zurück an ihren alten Platz (wenn frei)
        const SL = ensureLayout(st), b = buildHouse(houseDef(st.e));
        w.lager.slice().forEach((m) => { if (m.o !== "start" || !m.p0) return; const q = Object.assign({}, m, { x: m.p0[0], z: m.p0[1], r: m.p0[2], l: m.p0[3] }); if (!passt(b, q, SL)) return; SL.push(q); w.lager.splice(w.lager.indexOf(m), 1); });
        rebuild(world, st);
      }
    }
  });
  persist(); return msg;
}

// ---------- Symbole für das Lager ----------
const svg = (b) => '<svg viewBox="0 0 32 32" aria-hidden="true">' + b + "</svg>";
const ICO = {
  schreibtisch: svg('<rect x="3" y="13" width="26" height="3" fill="#8A6142"/><rect x="5" y="16" width="2" height="11" fill="#3A3F44"/><rect x="25" y="16" width="2" height="11" fill="#3A3F44"/><rect x="11" y="6" width="10" height="7" fill="#475657"/><rect x="12" y="7" width="8" height="5" fill="#7FB4C4"/>'),
  stuhl: svg('<rect x="9" y="4" width="14" height="12" fill="#62929E"/><rect x="8" y="16" width="16" height="3" fill="#4A6D7C"/><rect x="9" y="19" width="2" height="9" fill="#3A3F44"/><rect x="21" y="19" width="2" height="9" fill="#3A3F44"/>'),
  bett: svg('<rect x="3" y="15" width="26" height="7" fill="#ECEAE4"/><rect x="3" y="11" width="5" height="14" fill="#8A6142"/><rect x="11" y="13" width="18" height="6" fill="#62929E"/><rect x="3" y="22" width="26" height="3" fill="#8A6142"/>'),
  regal: svg('<rect x="6" y="3" width="20" height="26" fill="#8A6142"/><rect x="8" y="5" width="16" height="6" fill="#5E4330"/><rect x="8" y="13" width="16" height="6" fill="#5E4330"/><rect x="8" y="21" width="16" height="6" fill="#5E4330"/><rect x="9" y="6" width="3" height="5" fill="#ED6A5E"/><rect x="13" y="14" width="3" height="5" fill="#62929E"/>'),
  schrank: svg('<rect x="6" y="3" width="20" height="26" fill="#C6C5B9"/><path d="M16 3v26" stroke="#475657" stroke-width="1.5"/><rect x="13" y="14" width="1.6" height="4" fill="#475657"/><rect x="17.4" y="14" width="1.6" height="4" fill="#475657"/>'),
  sofa: svg('<rect x="3" y="10" width="26" height="9" fill="#4A6D7C"/><rect x="3" y="17" width="26" height="7" fill="#62929E"/><rect x="2" y="14" width="4" height="12" fill="#4A6D7C"/><rect x="26" y="14" width="4" height="12" fill="#4A6D7C"/>'),
  tisch: svg('<rect x="3" y="12" width="26" height="3" fill="#8A6142"/><rect x="5" y="15" width="2" height="12" fill="#5E4330"/><rect x="25" y="15" width="2" height="12" fill="#5E4330"/>'),
  kuehlschrank: svg('<rect x="8" y="2" width="16" height="28" fill="#ECEAE4"/><path d="M8 12h16" stroke="#8A8E96" stroke-width="1.5"/><rect x="20" y="5" width="1.6" height="4" fill="#8A8E96"/><rect x="20" y="15" width="1.6" height="7" fill="#8A8E96"/>'),
  lampe: svg('<path d="M10 4h12l3 8H7z" fill="#E8C66A"/><rect x="15" y="12" width="2" height="14" fill="#3A3F44"/><rect x="10" y="26" width="12" height="3" fill="#3A3F44"/>'),
  pflanze: svg('<path d="M16 18c-6-1-9-6-8-11 5 1 8 5 8 11zM16 18c6-1 9-6 8-11-5 1-8 5-8 11zM16 18c0-6 0-10 0-14" fill="#5D8A4E" stroke="#5D8A4E"/><path d="M10 18h12l-2 11h-8z" fill="#B4583F"/>'),
  teppich: svg('<rect x="3" y="8" width="26" height="16" fill="#ED6A5E"/><rect x="6" y="11" width="20" height="10" fill="none" stroke="#ECEAE4" stroke-width="1.5"/><path d="M3 9v14M29 9v14" stroke="#C6C5B9" stroke-width="2" stroke-dasharray="1 1.5"/>'),
  "couch-braun": svg('<rect x="3" y="10" width="26" height="9" fill="#5A322B"/><rect x="3" y="17" width="26" height="7" fill="#7A4A3E"/><rect x="2" y="14" width="4" height="12" fill="#5A322B"/><rect x="26" y="14" width="4" height="12" fill="#5A322B"/>'),
  "couch-gruen": svg('<rect x="3" y="10" width="26" height="9" fill="#586B50"/><rect x="3" y="17" width="26" height="7" fill="#76896B"/><rect x="2" y="14" width="4" height="12" fill="#586B50"/><rect x="26" y="14" width="4" height="12" fill="#586B50"/>'),
  fernseher: svg('<rect x="5" y="4" width="22" height="13" fill="#484848"/><rect x="6.5" y="5.5" width="19" height="10" fill="#1B1C1F"/><rect x="14" y="17" width="4" height="3" fill="#878282"/><rect x="3" y="20" width="26" height="8" fill="#67492D"/><path d="M16 20v8" stroke="#4A3420"/>'),
  badewanne: svg('<path d="M3 14h26v6c0 5-4 8-9 8h-8c-5 0-9-3-9-8z" fill="#ECEAE4"/><rect x="3" y="12" width="26" height="3" fill="#A7A19E"/><path d="M24 12V6h3" stroke="#808080" stroke-width="2" fill="none"/>'),
  waschmaschine: svg('<rect x="7" y="3" width="18" height="26" fill="#F2E9E5"/><rect x="7" y="3" width="18" height="5" fill="#C6C5B9"/><circle cx="16" cy="18" r="6" fill="#808080"/><circle cx="16" cy="18" r="4" fill="#4A6D7C"/>'),
  ghettoblaster: svg('<rect x="3" y="10" width="26" height="15" fill="#3A3F44"/><circle cx="10" cy="18" r="4.5" fill="#1B1C1F" stroke="#8A8E96"/><circle cx="22" cy="18" r="4.5" fill="#1B1C1F" stroke="#8A8E96"/><path d="M9 10V6h14v4" fill="none" stroke="#8A8E96" stroke-width="1.5"/>')
};
export const moebelIco = (id) => ICO[id] || svg('<rect x="5" y="9" width="22" height="16" fill="#62929E"/><text x="16" y="21" font-size="9" font-weight="800" fill="#fff" text-anchor="middle" font-family="sans-serif">' + esc(moebelName(id).slice(0, 2)) + "</text>");

// ---------- Einrichten-Modus ----------
const GOOD = new THREE.MeshBasicMaterial({ color: 0x7FC8D4, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false });   // durch Wände sichtbar
const BAD = new THREE.MeshBasicMaterial({ color: 0xED6A5E, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false });
const HOV = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.32, depthWrite: false, depthTest: false });

export class Einrichten {
  constructor(play, h) {
    this.play = play; this.app = play.app; this.world = play.world; this.h = h; this.held = null; this.hov = null; this.ghost = null; this.gkey = ""; this.mouse = null;
    ensureLayout(h); this.h = rebuild(this.world, h);
    const lv = [...new Set([...this.h.b.cells].map((k) => +k.split(",")[2]))].sort((a, b) => a - b); this.levels = lv.length ? lv : [0];
    this.l = this.levels.includes(play.pl.level) && play.pl.house === h ? play.pl.level : this.levels[0];
    const R = Math.max(this.h.hw, this.h.hd);
    this.cam = { yaw: play.cam.yaw, pitch: 1.3, dist: Math.min(26, R * 2.3 + 5), tx: this.h.ox, tz: this.h.oz, pos: new THREE.Vector3(), look: new THREE.Vector3(), snap: true };
    this.ray = new THREE.Raycaster(); play.pl.m.group.visible = false; play.pl.frozen = true;
    this.panel = el("div", "le-wo", ""); this.app.ui.appendChild(this.panel);
    this.panel.addEventListener("click", (e) => this.uiClick(e));
    const c = this.cv = this.app.engine.renderer.domElement; this.drag = null;
    this.onDown = (e) => { if (e.button === 2 || e.button === 1) { this.drag = { x: e.clientX, y: e.clientY }; return; } if (e.button === 0) this.klick(); };
    this.onMove = (e) => { const r = this.cv.getBoundingClientRect(); this.mouse = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
      if (this.drag) { this.cam.yaw -= (e.clientX - this.drag.x) * 0.006; this.cam.pitch = Math.max(0.45, Math.min(1.56, this.cam.pitch + (e.clientY - this.drag.y) * 0.005)); this.drag = { x: e.clientX, y: e.clientY }; } };
    this.onUp = () => { this.drag = null; };
    this.onWheel = (e) => { e.preventDefault(); this.cam.dist = Math.max(4, Math.min(40, this.cam.dist * Math.exp(e.deltaY * 0.0012))); };
    c.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); c.addEventListener("wheel", this.onWheel, { passive: false });
    this.draw();
  }
  get L() { return W().layout[hausId(this.h)]; }
  close() {
    if (this.held) this.abbrechen();
    this.clearGhost(); this.panel.remove();
    const c = this.cv; c.removeEventListener("pointerdown", this.onDown); window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); c.removeEventListener("wheel", this.onWheel);
    this.play.einrichtenEnde(this.h);
  }
  // ---------- Bedienfeld ----------
  draw() {
    const w = W(), groups = {}; w.lager.forEach((m) => { (groups[m.id] = groups[m.id] || []).push(m); });
    const ids = Object.keys(groups), H = this.held;
    const tiles = ids.map((id) => '<button class="le-slot2 le-wot" data-wl="' + id + '" title="' + esc(moebelName(id)) + '">' + moebelIco(id) + (groups[id].length > 1 ? "<b>" + groups[id].length + "</b>" : "") + "<span>" + esc(moebelName(id)) + "</span></button>").join("");
    const lvl = this.levels.length > 1 ? '<div class="le-wolvl"><span>' + t("woLevel") + '</span><button data-wo="dn"' + (this.l === this.levels[0] ? " disabled" : "") + '>▼</button><b>' + (this.l ? fm(t("woOG"), { n: this.l }) : t("woEG")) + '</b><button data-wo="up"' + (this.l === this.levels[this.levels.length - 1] ? " disabled" : "") + ">▲</button></div>" : "";
    this.panel.innerHTML = '<div class="le-wobox"><h3>' + t("woTitle") + "</h3><small>" + esc(hausName(this.h.e.k)) + "</small>" + lvl +
      (H ? '<div class="le-wohold"><div>' + moebelIco(H.m.id) + "<b>" + esc(fm(t("woHold"), { n: moebelName(H.m.id) })) + '</b></div><div class="le-btns"><button data-wo="rot">' + t("woRot") + '</button><button data-wo="put">' + t("woPut") + '</button><button data-wo="cancel">' + t("woCancel") + "</button></div></div>" : "") +
      '<h4>' + t("woStore") + ' <small class="le-dim">' + fm(t("woCount"), { n: w.lager.length }) + "</small></h4>" +
      '<div class="le-wogrid' + (H ? " le-wodrop" : "") + '" data-wo="drop">' + (tiles || '<p class="le-dim">' + t("woEmpty") + "</p>") + (H ? '<div class="le-wodroph">' + t("woDrop") + "</div>" : "") + "</div>" +
      '<p class="le-dim le-wohelp">' + t("woHelp") + '</p><button class="le-pri" data-wo="done">' + t("woDone") + "</button></div>";
  }
  uiClick(e) {
    const b = e.target.closest("[data-wl],[data-wo]"); if (!b) return;
    if (b.hasAttribute("data-wl")) { if (this.held) { this.einlagern(); return; } const id = b.getAttribute("data-wl"), w = W(), i = w.lager.findIndex((m) => m.id === id); if (i < 0) return; const m = w.lager.splice(i, 1)[0]; persist(); this.held = { m: Object.assign({}, m, { l: this.l }), from: "lager", alt: m }; tick(0); this.draw(); return; }
    const a = b.getAttribute("data-wo");
    if (a === "done") this.close(); else if (a === "rot") this.drehen(); else if (a === "put" || (a === "drop" && this.held)) this.einlagern(); else if (a === "cancel") this.abbrechen();
    else if (a === "up" || a === "dn") this.etage(a === "up" ? 1 : -1);
  }
  etage(d) { const i = this.levels.indexOf(this.l) + d; if (i < 0 || i >= this.levels.length) return; this.l = this.levels[i]; if (this.held) this.held.m.l = this.l; this.gkey = ""; this.draw(); }
  // ---------- Aufnehmen, Abstellen, Einlagern ----------
  klick() {
    if (this.held) {
      const m = this.held.m; if (!this.cell) return;
      if (!passt(this.h.b, m, this.L)) { this.app.toast(t("woBlocked")); return; }
      this.L.push(m); this.held = null; persist(); this.h = rebuild(this.world, this.h); tick(2); this.gkey = ""; this.draw(); return;
    }
    if (!this.hov) return;
    const L = this.L, m = this.hov; L.splice(L.indexOf(m), 1); persist(); this.h = rebuild(this.world, this.h);
    this.held = { m: m, from: "haus", alt: Object.assign({}, m) }; this.hov = null; tick(0); this.gkey = ""; this.draw();
  }
  drehen() { if (!this.held) return; this.held.m.r = (this.held.m.r + 1) & 3; this.gkey = ""; tick(1); }
  einlagern() {
    const H = this.held; if (!H) return;
    if (!lagerbar(H.m)) { this.app.toast(t("woBuiltIn")); return; }
    if (PARTS[H.m.id] && PARTS[H.m.id].act === "lernen" && !hatSchreibtisch(this.L)) { this.app.toast(t("woDesk")); return; }
    W().lager.push(H.m); this.held = null; persist(); tick(3); this.gkey = ""; this.draw();
  }
  abbrechen() {
    const H = this.held; if (!H) return; this.held = null;
    if (H.from === "lager") W().lager.push(H.alt); else { this.L.push(H.alt); this.h = rebuild(this.world, this.h); }
    persist(); this.gkey = ""; this.draw();
  }
  key(e) {
    if (e.code === "Escape") { if (this.held) this.abbrechen(); else this.close(); return true; }
    if (e.code === "KeyR" && !e.repeat) { this.drehen(); return true; }
    if ((e.code === "Delete" || e.code === "Backspace") && !e.repeat) {
      if (this.held) this.einlagern(); else if (this.hov) { this.klick(); this.einlagern(); }
      return true;
    }
    if (e.code === "PageUp" || e.code === "PageDown") { this.etage(e.code === "PageUp" ? 1 : -1); return true; }
    if (/^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space)$/.test(e.code)) return true;
    return false;
  }
  // ---------- Bild ----------
  clearGhost() { if (this.ghost) { this.ghost.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.ghost.removeFromParent(); this.ghost = null; } }
  setGhost(m, mat) {
    this.clearGhost(); if (!m) return;
    const b = buildHouse({ parts: [[m.id, m.x, m.z, m.r, m.l]] }); this.ghost = b.group;
    this.ghost.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 30; } });
    this.h.inner.add(this.ghost);
  }
  // Mauszeiger → Punkt auf dem Boden der aktuellen Etage (lokal)
  bodenPunkt() {
    if (!this.mouse) return null; const cam = this.app.engine.camera; this.ray.setFromCamera(this.mouse, cam);
    const o = this.ray.ray.origin, d = this.ray.ray.direction, py = this.h.e.y + this.l * LH + FLOOR; if (d.y > -1e-4) return null;
    const k = (py - o.y) / d.y; if (k < 0) return null; return this.h.toLocal(o.x + d.x * k, o.z + d.z * k);
  }
  update(dt) {
    const inp = this.app.input, c = this.cam, cam = this.app.engine.camera;
    // Ansicht verschieben (relativ zur Blickrichtung, in lokalen Haus-Koordinaten)
    const f = (inp.k("KeyW", "ArrowUp") ? 1 : 0) - (inp.k("KeyS", "ArrowDown") ? 1 : 0), s = (inp.k("KeyD", "ArrowRight") ? 1 : 0) - (inp.k("KeyA", "ArrowLeft") ? 1 : 0);
    if (f || s) { const sp = dt * Math.max(4, c.dist * 0.6), wx = -Math.sin(c.yaw) * f + Math.cos(c.yaw) * s, wz = -Math.cos(c.yaw) * f - Math.sin(c.yaw) * s, d = this.h.dirToLocal(wx, wz); c.tx += d.x * sp; c.tz += d.z * sp;
      const b = this.h.b; c.tx = Math.max(b.min[0] - 2, Math.min(b.max[0] + 2, c.tx)); c.tz = Math.max(b.min[1] - 2, Math.min(b.max[1] + 2, c.tz)); }
    const T = this.h.toWorld(c.tx, c.tz), ty = this.h.e.y + this.l * LH + 0.6, cp = Math.cos(c.pitch);
    const want = new THREE.Vector3(T.x + Math.sin(c.yaw) * cp * c.dist, ty + Math.sin(c.pitch) * c.dist, T.z + Math.cos(c.yaw) * cp * c.dist), look = new THREE.Vector3(T.x, ty, T.z);
    if (c.snap) { c.pos.copy(want); c.look.copy(look); c.snap = false; } else { const k = 1 - Math.exp(-dt * 10); c.pos.lerp(want, k); c.look.lerp(look, k); }
    cam.position.copy(c.pos); cam.lookAt(c.look); this.app.engine.focus(c.look);
    this.world.houses.forEach((h) => h.cutAbove(h === this.h ? this.l : null));
    // Mauszeiger: getragenes Möbel folgt dem Raster, sonst Möbel unter dem Zeiger hervorheben
    const p = this.bodenPunkt(); this.cell = p ? { x: Math.floor(p.x), z: Math.floor(p.z) } : null;
    if (this.held) {
      const m = this.held.m; if (this.cell) { m.x = this.cell.x; m.z = this.cell.z; } m.l = this.l;
      const ok = !!this.cell && passt(this.h.b, m, this.L), key = "H" + m.id + m.x + "," + m.z + m.r + m.l + ok + (this.cell ? 1 : 0);
      if (key !== this.gkey) { this.gkey = key; if (this.cell) this.setGhost(m, ok ? GOOD : BAD); else this.clearGhost(); }
      this.cv.style.cursor = "grabbing";
    } else {
      let best = null, ba = 1e9;
      if (p) for (const m of this.L) { if (m.l !== this.l) continue; const F = flaeche(m.id, m.x, m.z, m.r) || zelle(m.x, m.z), a = (F.x1 - F.x0) * (F.z1 - F.z0) + (m.id === "teppich" ? 10 : 0); if (p.x >= F.x0 && p.x <= F.x1 && p.z >= F.z0 && p.z <= F.z1 && a < ba) { ba = a; best = m; } }
      this.hov = best; const key = best ? "V" + best.uid : "";
      if (key !== this.gkey) { this.gkey = key; this.setGhost(best, HOV); }
      this.cv.style.cursor = best ? "grab" : "";
    }
  }
}
