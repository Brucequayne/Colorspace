// ===== weapon/doc.js · Dokument des neuen Weapon Creators (seit v0.24) =====
// doc = { v: 2, name, groups: [{ id, name, c, r, m, e, ei }], objs: [{ id, name, kind, mesh, mirror, indiv, vis, pivot, cut }], nextId, nextG, sound, fwd }
// Flächengruppen sind für die ganze Waffe gemeinsam: jede Fläche trägt die Nummer ihrer Gruppe (f.g), das Material (Farbe, Rauheit,
// Metall, Leuchten) steht in der Gruppe. Gruppe 0 „Standard“ gibt es immer.
import { grundform, halbieren, aufklappen, cloneMesh, runde, drehePunkt, boundingBox, r4 } from "ac/weapon/model.js";

export const FORMAT = "colorspace-weapon-v2";
export const GR0 = { id: 0, name: "Standard", c: "#9aa0a6", r: 0.55, m: 0.25, e: "#ffffff", ei: 0 };
export const KINDS = { cube: ["Würfel", "Cube"], sphere: ["Kugel", "Sphere"], cylinder: ["Zylinder", "Cylinder"] };

export function neuesDoc() { return { v: 2, name: "", groups: [Object.assign({}, GR0)], objs: [], nextId: 1, nextG: 1, fwd: "z", sound: null }; }
export function gruppe(doc, id) { return doc.groups.find((g) => g.id === id) || doc.groups[0]; }
export function neueGruppe(doc, name, c) {
  const g = { id: doc.nextG++, name: name || "Gruppe " + doc.nextG, c: c || "#6c7a86", r: 0.5, m: 0.3, e: "#ffffff", ei: 0 };
  doc.groups.push(g); return g;
}
export function eindeutigerName(doc, base) {
  const names = new Set(doc.objs.map((o) => o.name)); if (!names.has(base)) return base;
  const m = /^(.*?)(?: (\d+))?$/.exec(base), stem = m[1]; for (let i = 2; i < 999; i++) { const n = stem + " " + i; if (!names.has(n)) return n; }
  return base + " " + Date.now() % 1000;
}
/* Neues Objekt aus einer Grundform. o: { s, l, n, mirror, at: [x,y,z], name, g } */
export function neuesObjekt(doc, kind, o) {
  o = o || {}; const mesh = grundform(kind, o), mirror = !!o.mirror;
  if (mirror) halbieren(mesh);
  const at = o.at || [0, 0, 0]; if (mirror) at[0] = 0;
  mesh.p.forEach((q) => { q[0] += at[0]; q[1] += at[1]; q[2] += at[2]; });
  if (o.g) mesh.f.forEach((f) => { f.g = o.g; });
  runde(mesh);
  const ob = { id: doc.nextId++, name: eindeutigerName(doc, o.name || KINDS[kind][0]), kind: kind, mesh: mesh, mirror: mirror, indiv: false, vis: true, pivot: null, cut: false };
  doc.objs.push(ob); return ob;
}
export function objektMitId(doc, id) { return doc.objs.find((o) => o.id === id) || null; }

/* Punkte eines Objekts verändern (ganze Form) */
export function verschiebe(mesh, d) { mesh.p.forEach((q) => { q[0] += d[0]; q[1] += d[1]; q[2] += d[2]; }); return mesh; }
export function skaliere(mesh, s, c) { c = c || [0, 0, 0]; mesh.p.forEach((q) => { for (let k = 0; k < 3; k++) q[k] = c[k] + (q[k] - c[k]) * s[k]; }); return mesh; }
export function drehe(mesh, achse, grad, c) { c = c || [0, 0, 0]; const a = grad * Math.PI / 180; mesh.p = mesh.p.map((q) => drehePunkt(q, c, achse, a)); return mesh; }
/* Maße (als ganze Form) und Mitte setzen */
export function setzeMasse(o, s) {
  const b = boundingBox(o.mirror ? halbVoll(o.mesh) : o.mesh);
  const k = [0, 1, 2].map((i) => (s[i] > 0 && b.s[i] > 1e-9 ? s[i] / b.s[i] : 1)), c = b.c.slice(); if (o.mirror) c[0] = 0;
  skaliere(o.mesh, k, c); runde(o.mesh);
}
export function setzeMitte(o, p) {
  const b = boundingBox(o.mirror ? halbVoll(o.mesh) : o.mesh), d = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]]; if (o.mirror) d[0] = 0;
  verschiebe(o.mesh, d); runde(o.mesh); if (o.pivot) o.pivot = [o.pivot[0] + d[0], o.pivot[1] + d[1], o.pivot[2] + d[2]];
}
function halbVoll(m) { const p = m.p.map((q) => q.slice()); m.p.forEach((q) => { if (Math.abs(q[0]) > 1e-4) p.push([-q[0], q[1], q[2]]); }); return { p: p, f: [] }; }
export function kopie(doc, o) {
  const n = { id: doc.nextId++, name: eindeutigerName(doc, o.name), kind: o.kind, mesh: cloneMesh(o.mesh), mirror: o.mirror, indiv: o.indiv, vis: true, pivot: o.pivot ? o.pivot.slice() : null, cut: o.cut };
  doc.objs.push(n); return n;
}
/* Spiegeln ein-/ausschalten: ein: rechte Hälfte (x ≥ 0) behalten; aus: Hälfte zum ganzen Netz aufklappen */
export function setzeSpiegel(o, an) {
  if (an === o.mirror) return; if (an) halbieren(o.mesh); else o.mesh = aufklappen(o.mesh);
  o.mirror = an; runde(o.mesh);
}

/* ---------- Prüfen beim Laden ---------- */
const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
const hex = (v, d) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
export function bereinige(src) {
  const d = neuesDoc(); if (!src || typeof src !== "object") return d;
  d.name = String(src.name || "").slice(0, 60); d.fwd = ["z", "x", "-z"].includes(src.fwd) ? src.fwd : "z";
  if (Array.isArray(src.groups)) {
    const seen = new Set(); d.groups = [];
    src.groups.slice(0, 200).forEach((g) => {
      if (!g || !Number.isInteger(g.id) || g.id < 0 || seen.has(g.id)) return; seen.add(g.id);
      d.groups.push({ id: g.id, name: String(g.name || "Gruppe").slice(0, 40), c: hex(g.c, GR0.c), r: Math.min(1, Math.max(0, num(g.r, 0.5))), m: Math.min(1, Math.max(0, num(g.m, 0.3))), e: hex(g.e, "#ffffff"), ei: Math.min(20, Math.max(0, num(g.ei, 0))) });
    });
    if (!seen.has(0)) d.groups.unshift(Object.assign({}, GR0));
    d.groups.sort((a, b) => a.id - b.id);
  }
  const gids = new Set(d.groups.map((g) => g.id));
  d.nextG = Math.max(num(src.nextG, 1), ...d.groups.map((g) => g.id + 1));
  let maxId = 0;
  if (Array.isArray(src.objs)) src.objs.slice(0, 300).forEach((o) => {
    if (!o || !o.mesh || !Array.isArray(o.mesh.p) || !Array.isArray(o.mesh.f) || o.mesh.p.length > 60000 || o.mesh.f.length > 120000) return;
    const p = o.mesh.p.map((q) => (Array.isArray(q) && q.length === 3 ? [num(q[0], 0), num(q[1], 0), num(q[2], 0)] : [0, 0, 0])), n = p.length;
    const f = o.mesh.f.filter((q) => q && Array.isArray(q.v) && q.v.length >= 3 && q.v.every((i) => Number.isInteger(i) && i >= 0 && i < n)).map((q) => ({ v: q.v.slice(), g: gids.has(q.g) ? q.g : 0 }));
    const id = Number.isInteger(o.id) && o.id > 0 ? o.id : maxId + 1; maxId = Math.max(maxId, id);
    d.objs.push({ id: id, name: String(o.name || "Objekt").slice(0, 40), kind: KINDS[o.kind] ? o.kind : "cube", mesh: { p: p, f: f }, mirror: !!o.mirror, indiv: !!o.indiv, vis: o.vis !== false,
      pivot: Array.isArray(o.pivot) && o.pivot.length === 3 && o.pivot.every((v) => typeof v === "number" && isFinite(v)) ? o.pivot.slice() : null, cut: !!o.cut });
  });
  d.nextId = Math.max(num(src.nextId, 1), maxId + 1);
  d.sound = src.sound && typeof src.sound === "object" ? src.sound : null;
  return d;
}
export function alsText(doc) { const c = JSON.parse(JSON.stringify(doc)); c.objs.forEach((o) => { o.mesh.p = o.mesh.p.map((q) => q.map(r4)); }); return JSON.stringify({ format: FORMAT, doc: c, saved: new Date().toISOString() }); }

/* ---------- Beispiel: einfache Pistole aus Grundformen (Z = Mündung) ---------- */
export function beispielPistole() {
  const d = neuesDoc(); d.name = "Pistole";
  const G = (name, c, r, m) => { const g = neueGruppe(d, name, c); g.r = r; g.m = m; return g.id; };
  const gSchlitten = G("Schlitten", "#2f3338", 0.38, 0.85), gGriff = G("Griff Polymer", "#1b1c1f", 0.8, 0.05), gLauf = G("Lauf Stahl", "#7d848c", 0.3, 0.95), gMag = G("Magazin", "#4a4f55", 0.5, 0.7), gPunkt = G("Visier Leuchtpunkt", "#e8e8e8", 0.6, 0.0);
  const add = (kind, o, size, at, g, rotX) => {
    const ob = neuesObjekt(d, kind, Object.assign({ at: [0, 0, 0] }, o)); ob.mesh.f.forEach((f) => { f.g = g; });
    if (size) { const mm = boundingBox(ob.mirror ? aufklappen(ob.mesh) : ob.mesh); const sc = [size[0] ? size[0] / (mm.s[0] || 1) : 1, size[1] ? size[1] / (mm.s[1] || 1) : 1, size[2] ? size[2] / (mm.s[2] || 1) : 1]; skaliere(ob.mesh, sc, ob.mirror ? [0, 0, 0] : mm.c); }
    if (rotX) drehe(ob.mesh, [1, 0, 0], rotX, [0, 0, 0]);
    verschiebe(ob.mesh, ob.mirror ? [0, at[1], at[2]] : at); runde(ob.mesh); return ob;
  };
  add("cube", { name: "Schlitten", mirror: true, s: 0.1 }, [0.03, 0.032, 0.185], [0, 0.058, 0.005], gSchlitten);
  add("cube", { name: "Griffstück", mirror: true, s: 0.1 }, [0.03, 0.026, 0.15], [0, 0.029, -0.012], gGriff);
  add("cylinder", { name: "Lauf", mirror: true, s: 0.014, l: 0.05, n: 12 }, null, [0, 0.058, 0.108], gLauf);
  add("cube", { name: "Griff", mirror: true, s: 0.1 }, [0.032, 0.105, 0.052], [0, -0.022, -0.062], gGriff, -14);
  add("cube", { name: "Abzugsbügel", mirror: true, s: 0.1 }, [0.012, 0.006, 0.05], [0, 0.011, 0.022], gGriff);
  add("cube", { name: "Abzug", mirror: true, s: 0.1 }, [0.007, 0.022, 0.007], [0, 0.026, 0.014], gSchlitten);
  add("cube", { name: "Korn", mirror: true, s: 0.1 }, [0.004, 0.008, 0.008], [0, 0.077, 0.088], gPunkt);
  add("cube", { name: "Kimme", mirror: true, s: 0.1 }, [0.018, 0.008, 0.01], [0, 0.077, -0.078], gSchlitten);
  const mag = add("cube", { name: "Magazin", mirror: true, s: 0.1 }, [0.024, 0.1, 0.04], [0, -0.034, -0.066], gMag, -14);
  mag.indiv = true; mag.cut = true;
  return d;
}
