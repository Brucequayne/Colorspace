// ===== airport.js · Flughäfen (seit v0.16) =====
// Ein Flughafen ist eine Zone (Vieleck) auf der Karte mit Name und Art. Alles darin wird vom Spiel automatisch erkannt und benannt:
//  · Pisten (Straßentyp „Piste“, Mitte in der Zone) = Landebahnen. Beide Enden bekommen eine Nummer aus dem Kurs (Kurs/10, gerundet),
//    parallele Bahnen L / C / R. Kompass wie im PFD: 0° = +z, 90° = −x (seit v0.61.1).
//  · Parkspots (Mitte des freien Endes in der Zone) = Parkplätze, nummeriert in der Reihenfolge, in der sie gesetzt wurden (Reihenfolge von world.roads).
// world.airports = [{ id, name, kind, poly: [[x, z], …] }], world.apInfo = Auswertung (analyse), world.apGroup = aufgemalte Nummern.
import * as THREE from "three";
import { clamp, DEG } from "ef/core.js";
import { TYPEN } from "ef/road.js";

export const KINDS = ["intl", "reg", "field"];
const pad2 = (n) => (n < 10 ? "0" : "") + n;
/* Kurs in Grad: 0 = Norden (+Z), 90 = Osten (−X, auf der Karte rechts). Bis v0.61 war Osten +X, also auf der Karte links: Ost und West waren vertauscht */
export const hdgOf = (x, z) => ((Math.atan2(-x, z) / DEG) % 360 + 360) % 360;

export function inPoly(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

export function normAirport(a, i) {
  const poly = (a && a.poly || []).map((p) => [+p[0] || 0, +p[1] || 0]);
  return { id: a && a.id ? String(a.id) : "ap" + (i + 1), name: a && a.name ? String(a.name).slice(0, 60) : "Flughafen " + (i + 1), kind: a && KINDS.includes(a.kind) ? a.kind : "reg", poly: poly };
}
export const airportOut = (a) => ({ id: a.id, name: a.name, kind: a.kind, poly: a.poly.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]) });

// Kompass-Seite (8 Richtungen) für einen Kurs in Grad
const DIR8 = { de: ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"], en: ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] };
export const dir8 = (h, lang) => (DIR8[lang === "en" ? "en" : "de"])[Math.round(h / 45) % 8];

// ---------- Auswertung ----------
function runwayOf(r) {
  const S = r.S, m = S.length, s0 = S[0], s1 = S[m - 1], flat = (t, k) => { const l = Math.hypot(t.x, t.z) || 1; return { x: t.x / l * k, z: t.z / l * k }; };
  const mk = (s, u, k) => { const h = hdgOf(u.x, u.z); let n = Math.round(h / 10) % 36; if (n === 0) n = 36; return { k: k, T: { x: s.p.x, y: s.p.y, z: s.p.z }, u: u, hdg: h, n: n, suffix: "", name: "" }; };
  const mid = r.secAt(r.len / 2);
  return { road: r, len: r.len, w: r.tyW(), mid: { x: mid.p.x, z: mid.p.z }, ends: [mk(s0, flat(s0.t, 1), 0), mk(s1, flat(s1.t, -1), 1)], name: "" };
}
export function analyse(world) {
  const A = world.airports || [], info = A.map((ap, i) => { let cx = 0, cz = 0; ap.poly.forEach((p) => { cx += p[0]; cz += p[1]; }); const n = Math.max(1, ap.poly.length); return { ap: ap, i: i, cx: cx / n, cz: cz / n, rwys: [], park: [] }; });
  const where = (x, z) => info.find((f) => f.ap.poly.length >= 3 && inPoly(f.ap.poly, x, z));
  world.roads.forEach((r) => {
    const TY = r.typ && TYPEN[r.typ]; if (!TY || !TY.mark || r.closed || r.S.length < 2) return;
    if (TY.mark === "piste" && r.len >= 100) { const m = r.secAt(r.len / 2), f = where(m.p.x, m.p.z); if (f) f.rwys.push(runwayOf(r)); }
    else if (TY.mark === "parkspot") {
      const k = !r.jEnd[1] ? 1 : !r.jEnd[0] ? 0 : -1; if (k < 0) return;
      const s = k ? r.S[r.S.length - 1] : r.S[0], f = where(s.p.x, s.p.z); if (!f) return;
      const l = Math.hypot(s.t.x, s.t.z) || 1, u = { x: s.t.x / l * (k ? 1 : -1), z: s.t.z / l * (k ? 1 : -1) };   // Rollrichtung ins freie Ende
      f.park.push({ road: r, nr: f.park.length + 1, k: k, w: r.tyW(), u: u, end: { x: s.p.x, y: s.p.y, z: s.p.z }, stop: { x: s.p.x - u.x * 3, y: s.p.y, z: s.p.z - u.z * 3 } });
    }
  });
  // Pistennamen: gleiche Nummernpaare (z. B. 10/28) = parallele Bahnen, von links nach rechts (aus Sicht des Anflugs) L, C, R
  info.forEach((f) => {
    const grp = {}; f.rwys.forEach((q) => { const key = q.ends[0].n % 18; (grp[key] = grp[key] || []).push(q); });
    Object.values(grp).forEach((G) => {
      if (G.length > 1) for (const e of [0, 1]) {
        const u = G[0].ends[e].u, rt = { x: -u.z, z: u.x }, L = G.slice().sort((a, b) => (a.mid.x * rt.x + a.mid.z * rt.z) - (b.mid.x * rt.x + b.mid.z * rt.z));
        L.forEach((q, i) => { q.ends[e].suffix = i === 0 ? "L" : i === L.length - 1 ? "R" : L.length === 3 ? "C" : "C" + i; });
      }
    });
    f.rwys.forEach((q) => { q.ends.forEach((e) => { e.name = pad2(e.n) + e.suffix; }); q.name = q.ends[0].name + " / " + q.ends[1].name; });
  });
  world.apInfo = info; apDecals(world);
  return info;
}
export function airportAt(world, x, z) { return (world.apInfo || []).find((f) => f.ap.poly.length >= 3 && inPoly(f.ap.poly, x, z)) || null; }

// ---------- aufgemalte Nummern ----------
const TEX = new Map();
function labelTex(top, bottom, color) {
  const key = top + "|" + bottom + "|" + color; if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement("canvas"); c.width = 200; c.height = bottom ? 300 : 160; const g = c.getContext("2d");
  g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.font = "bold 140px Arial, Helvetica, sans-serif";
  g.fillText(top, 100, bottom ? 128 : 134, 190); if (bottom) g.fillText(bottom, 100, 278, 190);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; TEX.set(key, t); return t;
}
function decal(group, c, u, h, top, bottom, color) {
  const tex = labelTex(top, bottom, color), ph = h * (bottom ? 3 : 1.6), pw = ph * 200 / (bottom ? 300 : 160), rt = { x: -u.z, z: u.x };   // rechts von der Blickrichtung u
  const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((k) => [c.x + rt.x * k[0] * pw / 2 + u.x * k[1] * ph / 2, c.z + rt.z * k[0] * pw / 2 + u.z * k[1] * ph / 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P.flatMap((p) => [p[0], c.y, p[1]]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, forceSinglePass: true }));
  m.frustumCulled = false; group.add(m);
}
export function apDecals(world) {
  const G = world.apGroup; if (!G || typeof document === "undefined") return;
  while (G.children.length) { const m = G.children.pop(); m.geometry.dispose(); m.material.dispose(); }
  (world.apInfo || []).forEach((f) => {
    f.rwys.forEach((q) => q.ends.forEach((e) => {
      if (q.len < 140) return; const H = clamp(q.w * 0.2, 2.5, 9), ph = H * 3, d = 42 + ph / 2, s = q.road.secAt(e.k ? q.len - d : d);
      const nm = e.name.replace(/[A-Z].*$/, ""), le = e.name.slice(nm.length).slice(0, 1);
      decal(G, { x: s.p.x, y: s.p.y + 0.03, z: s.p.z }, e.u, H, nm, le, "#EDEDEA");
    }));
    f.park.forEach((p) => {
      if (p.road.len < 25) return; const H = clamp(p.w * 0.1, 1, 3), ph = H * 1.6, d = 9 + ph / 2, s = p.road.secAt(p.k ? p.road.len - d : d);
      decal(G, { x: s.p.x, y: s.p.y + 0.03, z: s.p.z }, p.u, H, String(p.nr), "", "#E6B422");
    });
  });
}

// Beschriftung im Raum (Sprite mit Text), bleibt über die Größe-Skalierung der Aufrufer gleich groß am Bildschirm
export function textSprite(txt, color) {
  /* v0.24.1: 4× so hoch aufgelöste Textur (1024×512), dicke dunkle Kontur, linear gefiltert → scharf auch aus der Ferne */
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d");
  g.font = "bold 300px 'Segoe UI', Arial, Helvetica, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 46; g.strokeStyle = "rgba(0,0,0,0.85)"; g.strokeText(txt, 512, 256, 960); g.fillStyle = color; g.fillText(txt, 512, 256, 960);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.magFilter = THREE.LinearFilter;
  const m = new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false }), sp = new THREE.Sprite(m); sp.renderOrder = 20; sp.userData.lab = true; return sp;
}
