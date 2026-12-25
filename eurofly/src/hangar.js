// ===== hangar.js · Spieler-Hangars Klein, Mittel, Groß (seit v0.43) =====
// Im Map-Editor (Reiter „Spieler“) gesetzt. In der Karriere ist nur der Hangar am eigenen HUB begehbar, im freien Flug sind es alle (zum Testen).
// Ein Eintrag ist ein Objekt aus objekte.js: { k: "sh_klein" | "sh_mittel" | "sh_gross", x, z, y, a, rid }. Ankerpunkt = Mitte der Torlinie auf dem Boden,
// vorne = +z (Tor), die Halle liegt bei −z. So bleibt beim Ausbau (klein → mittel → groß) das Tor an seinem Platz. Vor dem Tor liegt ein Stück Rollweg
// (verknüpft über road.uid = e.rid); rollfeld.js verbindet es nahtlos mit jedem Rollweg, der es berührt.
// Nur zur Laufzeit (nicht gespeichert): e._gr = Größe, die gerade steht (Karriere), e._offen = begehbar, e._tor / e._torZ = Tor 0…1 / Ziel, e._tuer / e._tuerZ, e._licht.
// Maße sind die LICHTEN Maße: so breit, tief und hoch darf ein Flugzeug höchstens sein (Tor und Halle gleich breit).
import * as THREE from "three";
import { L2, clamp, lerp } from "ef/core.js";
import { part, merge, M } from "ef/models.js";
import { objParts } from "ef/houses.js";
import { audioCtx, masterOut } from "ef/jetsound.js";

export const HG = {
  klein: { k: "klein", n: L2("Hangar Klein", "Small hangar"), W: 28, D: 30, H: 8.5, weg: 18, stub: 32, preis: 0 },
  mittel: { k: "mittel", n: L2("Hangar Mittel", "Medium hangar"), W: 46, D: 49, H: 16, weg: 23, stub: 32, preis: 4500000 },
  gross: { k: "gross", n: L2("Hangar Groß", "Large hangar"), W: 72, D: 78, H: 21, weg: 30, stub: 42, preis: 14000000 }
};
export const HG_LISTE = ["klein", "mittel", "gross"];
/* v0.44: größte Ausbaustufe je Flughafenart (0 = klein, 1 = mittel, 2 = groß) */
export const HG_MAX = { field: 0, reg: 1, intl: 2 };
const STUB_ALT = 22, STUB_NEU = 32;   /* v0.44: kleiner Hangar steht jetzt so weit vom Rollweg weg wie der mittlere */
export const istHalle = (k) => typeof k === "string" && k.indexOf("sh_") === 0;
export const halleVon = (e) => HG[e._gr] || HG[(e.k || "").slice(3)] || HG.klein;
/* passt ein Flugzeug (Spannweite, Länge, Höhe in m) hinein? */
export const passt = (h, B, L, Ho) => B <= h.W && L <= h.D && Ho <= h.H;
const BU = { b: 7.5, t: 9.5, h: 3.5 };   /* Büro: Anbau links neben dem Tor (lokal +x), Eingang vorne, zur Halle offen */
const SW = -0.75;   /* ab hier (z) bis vors Tor: Schwelle */
const WD = 0.5, SEG = 5;   /* Wandstärke, Segmente des Hubtors */
const DEGR = Math.PI / 180;
const segH = (h) => h.H / SEG, bauH = (h) => h.H + segH(h) + 0.9;

/* Welt ↔ Halle */
export function lokal(e, x, z) { const a = (e.a || 0) * DEGR, c = Math.cos(a), s = Math.sin(a), dx = x - e.x, dz = z - e.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
export function welt(e, x, z) { const a = (e.a || 0) * DEGR, c = Math.cos(a), s = Math.sin(a); return { x: e.x + x * c + z * s, z: e.z - x * s + z * c }; }
export const drinnen = (e, x, z, r) => { const h = halleVon(e), q = lokal(e, x, z), g = r || 0; return (Math.abs(q.x) < h.W / 2 - g && q.z < -g && q.z > -h.D + g) || (q.x >= h.W / 2 - g && q.x < h.W / 2 + WD + BU.b - g && q.z < -g && q.z > -BU.t + g); };

/* Plätze im Büro (Hallen-Koordinaten): Schreibtisch an der Rückwand des Anbaus, Lichtschalter neben dem Eingang */
/* v0.47: Hangar = unzerstörbare Zone. Bug, Mitte oder Heck eines Flugzeugs (Weltpunkte P) in einem Hangar? */
export const inHangar = (hl, P) => hl.some((o) => P.some((p) => p.y < o.e.y + halleVon(o.e).H + 3 && drinnen(o.e, p.x, p.z)));
export function plaetze(h) {
  const x0 = h.W / 2 + WD, xm = x0 + BU.b / 2;
  return { tisch: { x: xm + 1.5, z: -BU.t + 0.95 }, stuhl: { x: xm + 1.62, z: -BU.t + 1.75 }, tuer: { x: xm - 1.6, z: -0.15 }, licht: { x: xm - 0.35, z: -0.35 }, tor: { x: h.W / 2 - 0.4, z: -1.1 }, start: { x: xm - 0.4, z: -4.4 }, kasten: { x: h.W / 2 + 0.25, z: -1.1 } };
}

// ---------- Kollision: Kästen in Hallen-Koordinaten [x0, x1, y0, y1, z0, z1, art] ----------
function kaesten(e) {
  const h = halleVon(e), W = h.W / 2, D = h.D, Hb = bauH(h), P = plaetze(h), x0 = W, x1 = W + BU.b + WD * 2, o = [];
  o.push([-W - WD, -W, -2, Hb, -D - WD, 0, "w"]);                                    /* rechte Wand (lokal −x) */
  o.push([W, W + WD, -2, Hb, -D - WD, -BU.t, "w"], [W, W + WD, BU.h, Hb, -BU.t, 0, "w"], [W, W + WD, -2, BU.h, -2.1, 0, "w"]);   /* linke Wand mit Öffnung zum Büro */
  o.push([-W - WD, W + WD, -2, Hb, -D - WD, -D, "w"]);                               /* Rückwand */
  o.push([-W - WD, W + WD, h.H, Hb, -1.3, 0.3, "w"]);                                /* Torsturz */
  o.push([-W - WD, W + WD, h.H + 0.6, Hb + 1.5, -D - WD, 0, "d"]);                   /* Dach */
  o.push([x1 - WD, x1, -2, BU.h, -BU.t - WD, 0, "w"], [x0, x1, -2, BU.h, -BU.t - WD, -BU.t, "w"], [x0, x1, BU.h, BU.h + 0.4, -BU.t - WD, 0.2, "d"]);
  const tb = 0.65; o.push([x0, P.tuer.x - tb, -2, BU.h, -0.3, 0, "w"], [P.tuer.x + tb, x1, -2, BU.h, -0.3, 0, "w"], [P.tuer.x - tb, P.tuer.x + tb, 2.3, BU.h, -0.3, 0, "w"]);
  if ((e._tuer || 0) < 0.5) o.push([P.tuer.x - tb, P.tuer.x + tb, -2, 2.3, -0.25, -0.05, "t"]);
  o.push([P.tisch.x - 0.7, P.tisch.x + 0.75, 0, 0.8, P.tisch.z - 0.35, P.tisch.z + 0.32, "m"]);
  o.push([x1 - WD - 0.55, x1 - WD, 0, 2, -5.6, -2.4, "m"]);                         /* Regal */
  o.push([x0 + WD + 0.1, x0 + WD + 1.0, 0, 0.9, -BU.t, -BU.t + 1.9, "m"]);          /* Sofa */
  const t = e._tor || 0; if (t < 0.985) o.push([-W, W, t > 0.01 ? t * h.H : -2, h.H + 0.2, -0.75, -0.1, "t"]);   /* Tor: hängt je nach Öffnung */
  return o;
}
const kasten = (e) => { const s = (e._gr || "") + (e._tor || 0).toFixed(3) + ((e._tuer || 0) < 0.5); if (e._ks !== s) { e._ks = s; e._kb = kaesten(e); } return e._kb; };
/* Figur (Kreis r, Füße y, Höhe hoch) aus den Kästen schieben; p in Weltkoordinaten, gibt true zurück, wenn berührt */
export function schieben(e, p, r, hoch) {
  const h = halleVon(e), q = lokal(e, p.x, p.z); if (Math.abs(q.x) > h.W / 2 + BU.b + 3 || q.z > 3 || q.z < -h.D - 3) return false; const y = p.y - e.y; let hit = false;
  kasten(e).forEach((b) => {
    if (y + hoch < b[2] || y > b[3] - 0.25) return; const cx = clamp(q.x, b[0], b[1]), cz = clamp(q.z, b[4], b[5]); let ox = q.x - cx, oz = q.z - cz, d = Math.hypot(ox, oz); if (d >= r) return;
    if (d < 1e-6) { const l = q.x - b[0], rr = b[1] - q.x, u = q.z - b[4], dn = b[5] - q.z, m = Math.min(l, rr, u, dn); if (m === l) q.x = b[0] - r; else if (m === rr) q.x = b[1] + r; else if (m === u) q.z = b[4] - r; else q.z = b[5] + r; }
    else { q.x = cx + ox / d * r; q.z = cz + oz / d * r; } hit = true;
  });
  if (hit) { const w = welt(e, q.x, q.z); p.x = w.x; p.z = w.z; } return hit;
}
/* Kamera-Strahl a → b gegen Wände, Dach und Tor: Anteil 0…1 bis zum ersten Treffer */
export function strahl(e, a, b) {
  const h = halleVon(e); if (Math.hypot(a.x - e.x, a.z - e.z) > h.D + h.W + 60) return 1; const A = lokal(e, a.x, a.z), B = lokal(e, b.x, b.z), ay = a.y - e.y, by = b.y - e.y; let best = 1;
  kasten(e).forEach((k) => {
    if (k[6] === "m") return; let t0 = 0, t1 = 1;
    for (const [p, q, lo, hi] of [[A.x, B.x, k[0], k[1]], [ay, by, k[2], k[3]], [A.z, B.z, k[4], k[5]]]) { const d = q - p; if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return; continue; } let u = (lo - p) / d, v = (hi - p) / d; if (u > v) { const x = u; u = v; v = x; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return; }
    if (t0 > 0 && t0 < best) best = t0;
  });
  return best;
}

// ---------- Modell ----------
const HMAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), DMAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, shadowSide: THREE.DoubleSide });   /* Dächer: beide Seiten werfen Schatten, sonst fällt unter dem dünnen Dach ein Sonnenstreifen in den Raum */
const SMAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const F = { wand: "#D5D8D6", wand2: "#B9C0C2", innen: "#C9CDCB", dach: "#5B6870", stahl: "#7E8A91", dunkel: "#2E3439", boden: "#A5A7A4", boden2: "#969996", linie: "#E8C24A", akz: "#C38D74", tor: "#8FA3AD", tor2: "#7F949F", petrol: "#29647F", weiss: "#F0F1EE", holz: "#A87B52", glas: "#9FC6D4" };
const LAMPE_AN = 0xFFF4DC, LAMPE_AUS = 0x4A4E52;
function rumpf(h) {
  const W = h.W / 2, D = h.D, Hb = bauH(h), P = [], DP = P.dach = []; let n = 0;
  const K = (x0, x1, y0, y1, z0, z1, c) => P.push(part(new THREE.BoxGeometry(Math.max(0.01, x1 - x0), Math.max(0.005, y1 - y0), Math.max(0.01, z1 - z0)), c, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1), 0, ++n));
  // Boden (Sockel verdeckt den Hang), Rollmarkierung bis zur Rückwand
  K(-W - WD + 0.02, W + WD - 0.02, -2.6, 0.012, -D - WD + 0.02, SW, F.boden); K(W + WD - 0.02, W + BU.b + WD * 2 - 0.02, -2.6, 0.012, -BU.t - WD + 0.02, 0.35, F.boden2);   /* v0.49.9: Außenflächen 2 cm hinter den Wänden, sonst flackern sie */
  K(-0.12, 0.12, 0.012, 0.028, -D + 3.3, SW, F.linie); K(-3, 3, 0.012, 0.028, -D + 3, -D + 3.3, F.linie);
  for (const s of [-1, 1]) K(s < 0 ? -W + 0.6 : W - 0.78, s < 0 ? -W + 0.78 : W - 0.6, 0.012, 0.028, -D + 0.6, -0.9, F.linie);
  /* v0.49.9: Der Streifen unter dem Tor liegt über dem Anfang des Rollwegs. Der wird mit polygonOffset gezeichnet und kam von weitem durch, darum eigenes Netz mit stärkerem Versatz */
  P.schwelle = []; const S = (x0, x1, y0, y1, z0, z1, c) => P.schwelle.push(part(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), c, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1), 0, ++n)); S(-W - WD + 0.02, W + WD - 0.02, -2.6, 0.012, SW, 0.35, F.boden); S(-0.12, 0.12, 0.012, 0.028, SW, 0.3, F.linie);
  // Wände: außen Blech mit Sockelstreifen, innen heller Stahl mit Stützen
  const wand = (x0, x1, y0, z0, z1) => { K(x0, x1, y0, Hb, z0, z1, F.wand); };
  wand(-W - WD, -W, -0.1, -D, 0); wand(W, W + WD, BU.h, -BU.t, 0); wand(W, W + WD, -0.1, -D, -BU.t); K(W, W + WD, 0, BU.h, -2.1, 0, F.wand);
  K(-W - WD, W + WD, -0.1, Hb, -D - WD, -D, F.wand);
  K(-W - WD - 0.03, -W - WD, 0, 1.1, -D - WD, 0, F.petrol); K(W + WD, W + WD + 0.03, 0, 1.1, -D - WD, -BU.t - WD, F.petrol); K(-W - WD, W + WD, 0, 1.1, -D - WD - 0.03, -D - WD, F.petrol);
  const nS = Math.max(3, Math.round(D / 7.5)); for (let i = 0; i <= nS; i++) { const z = -0.9 - (D - 1.6) * i / nS; K(-W + 0.0, -W + 0.18, 0, h.H + 0.7, z - 0.16, z + 0.16, F.stahl); if (z < -BU.t - 0.3) K(W - 0.18, W, 0, h.H + 0.7, z - 0.16, z + 0.16, F.stahl); K(-W, W, h.H + 0.35, h.H + 0.8, z - 0.14, z + 0.14, F.stahl); }
  for (const x of [-0.62, 0, 0.62]) K(x * W - 0.09, x * W + 0.09, h.H + 0.5, h.H + 0.7, -D, 0, F.stahl);
  // Fensterband oben an den Längswänden (nur aufgesetzt)
  for (let i = 0; i < nS; i++) { const z0 = -1.6 - (D - 2.4) * i / nS, z1 = z0 - (D - 2.4) / nS + 0.9; K(-W - WD - 0.04, -W - WD, h.H * 0.72, h.H * 0.86, z1, z0, F.glas); K(-W, -W + 0.03, h.H * 0.72, h.H * 0.86, z1, z0, F.glas); if (h.H * 0.72 > BU.h + 1) { K(W + WD, W + WD + 0.04, h.H * 0.72, h.H * 0.86, z1, z0, F.glas); K(W - 0.03, W, h.H * 0.72, h.H * 0.86, z1, z0, F.glas); } }
  // Torrahmen: Pfosten (außen), Sturz mit Kasten für die Segmente
  K(-W - WD - 0.05, W + WD + 0.05, h.H, Hb - 0.03, -1.2, 0.25, F.wand2); K(-W - WD, W + WD, h.H + 0.25, h.H + 0.25 + Math.min(1.1, segH(h) * 0.5), 0.25, 0.32, F.petrol); K(-W - 0.35, -W + 0.03, 0, h.H, -0.9, 0.12, F.dunkel); K(W - 0.03, W + 0.35, 0, h.H, -0.9, 0.12, F.dunkel);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K(s < 0 ? -W - 0.36 : W - 0.04, s < 0 ? -W + 0.04 : W + 0.36, i * 0.34, i * 0.34 + 0.17, 0.12, 0.15, i % 2 ? F.dunkel : F.linie);
  // Dach: flaches Satteldach mit Überstand
  const dh = Math.min(3, h.W * 0.045), l = Math.hypot(W + WD + 0.6, dh), an = Math.atan2(dh, W + WD + 0.6);
  for (const s of [-1, 1]) DP.push(part(new THREE.BoxGeometry(l + 0.1, 0.3, D + WD + 1.3), F.dach, new THREE.Matrix4().makeTranslation(s * (W + WD + 0.6) / 2, Hb + dh / 2 + 0.05, -(D + WD) / 2 + 0.3).multiply(new THREE.Matrix4().makeRotationZ(-s * an)), 0, ++n));
  { const g = new THREE.BufferGeometry(); const v = []; for (const z of [-0.02, -D - WD + 0.02]) { const A = [-W - WD, Hb, z], B = [W + WD, Hb, z], C = [0, Hb + dh - 0.02, z]; v.push(...A, ...B, ...C, ...B, ...A, ...C); } g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); P.push(part(g, F.wand2, null, 0, ++n)); }
  // Büro-Anbau
  const x0 = W, x1 = W + BU.b + WD * 2, Q = plaetze(h), tb = 0.65;
  K(x1 - WD, x1, -0.1, BU.h, -BU.t - WD, 0, F.wand); K(x0 + WD, x1 - WD, -0.1, BU.h, -BU.t - WD, -BU.t, F.wand); DP.push(part(new THREE.BoxGeometry(x1 + 0.35 - x0 - WD, 0.35, BU.t + WD + 0.9), F.dach, M((x0 + WD + x1 + 0.35) / 2, BU.h + 0.175, (0.2 - BU.t - WD) / 2, 1), 0, ++n));
  K(x0 + WD, Q.tuer.x - tb, 0, BU.h, -0.3, 0, F.wand); K(Q.tuer.x - tb, Q.tuer.x + tb, 2.3, BU.h, -0.3, 0, F.wand);
  { const a = Q.tuer.x + tb, b = x1 - WD, f0 = a + 1.1, f1 = b - 0.5; K(a, f0, 0, BU.h, -0.3, 0, F.wand); K(f1, b, 0, BU.h, -0.3, 0, F.wand); K(f0, f1, 0, 1.0, -0.3, 0, F.wand); K(f0, f1, 2.5, BU.h, -0.3, 0, F.wand); K(f0, f1, 1.0, 1.06, -0.36, 0.06, F.weiss); K((f0 + f1) / 2 - 0.04, (f0 + f1) / 2 + 0.04, 1.0, 2.5, -0.2, -0.1, F.weiss); }
  K(x1 - WD - 0.02, x1 - WD, 0, 1.0, -BU.t, -0.3, F.petrol); K(x0 + WD, x1 - WD - 0.02, 0, 1.0, -BU.t, -BU.t + 0.02, F.petrol);
  K(x0 + WD + 0.2, x1 - WD - 0.4, 0.012, 0.03, -BU.t + 0.3, -BU.t + 3.4, "#6E8792");   /* Teppich */
  // Möbel (Schreibtisch und Stuhl aus Leaarn)
  const setz = (id, x, z, ry) => objParts(id, 7).forEach((g) => { g.applyMatrix4(M(x, 0.012, z, 1, 1, 1, ry || 0)); P.push(g); });
  setz("schreibtisch", Q.tisch.x, Q.tisch.z); setz("stuhl", Q.stuhl.x, Q.stuhl.z);
  const rx = x1 - WD - 0.28; K(rx - 0.26, rx + 0.26, 0, 2.0, -5.6, -5.55, F.holz); K(rx - 0.26, rx + 0.26, 0, 2.0, -2.45, -2.4, F.holz); for (let i = 0; i < 5; i++) K(rx - 0.26, rx + 0.26, 0.05 + i * 0.47, 0.09 + i * 0.47, -5.55, -2.45, F.holz);
  const of = ["#C38D74", "#29647F", "#E8C24A", "#7FA36E", "#F0F1EE", "#ED6A5E"]; for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) if ((i * 5 + j * 3) % 7) K(rx - 0.18, rx + 0.18, 0.09 + i * 0.47, 0.4 + i * 0.47 - ((i + j) % 3) * 0.03, -5.4 + j * 0.32, -5.4 + j * 0.32 + 0.12, of[(i * 3 + j) % 6]);
  { const a = x0 + WD + 0.12, z = -BU.t + 0.1; K(a, a + 0.85, 0.1, 0.42, z, z + 1.75, "#5B6870"); K(a, a + 0.22, 0.42, 0.85, z, z + 1.75, "#4E5A61"); K(a + 0.22, a + 0.85, 0.42, 0.6, z, z + 0.2, "#4E5A61"); K(a + 0.22, a + 0.85, 0.42, 0.6, z + 1.55, z + 1.75, "#4E5A61"); K(a + 0.24, a + 0.8, 0.42, 0.52, z + 0.22, z + 0.86, F.akz); K(a + 0.24, a + 0.8, 0.42, 0.52, z + 0.89, z + 1.53, F.akz); }
  K(Q.tisch.x - 1.1, Q.tisch.x + 1.3, 1.35, 2.5, -BU.t + 0.02, -BU.t + 0.06, "#DCE6EA"); K(Q.tisch.x - 1.16, Q.tisch.x + 1.36, 1.29, 1.35, -BU.t + 0.02, -BU.t + 0.08, F.dunkel); K(Q.tisch.x - 1.16, Q.tisch.x + 1.36, 2.5, 2.56, -BU.t + 0.02, -BU.t + 0.08, F.dunkel);   /* Karte an der Wand */
  [[-0.7, 1.7, 0.7, 0.3], [0.1, 1.9, 0.5, 0.35], [0.5, 1.55, 0.45, 0.3], [-0.3, 2.15, 0.4, 0.2]].forEach((q) => K(Q.tisch.x + q[0], Q.tisch.x + q[0] + q[2], q[1], q[1] + q[3], -BU.t + 0.06, -BU.t + 0.085, "#8DB89A"));
  K(Q.licht.x - 0.07, Q.licht.x + 0.07, 1.15, 1.32, -0.33, -0.3, F.weiss); K(Q.licht.x - 0.025, Q.licht.x + 0.025, 1.2, 1.27, -0.35, -0.33, F.akz);   /* Lichtschalter innen neben dem Eingang */
  // Torsteuerung: Kasten am linken Pfosten, innen
  K(W - 0.02, W, 1.0, 1.55, -1.3, -0.95, F.linie); K(W - 0.05, W - 0.02, 1.32, 1.42, -1.18, -1.07, "#5FCB6E"); K(W - 0.05, W - 0.02, 1.13, 1.23, -1.18, -1.07, "#ED6A5E");
  // Werkbank, Regal und Fässer an der Rückwand
  { const a = -W + 0.5, z = -D + 0.15; K(a, a + 3.2, 0.86, 0.94, z, z + 0.75, F.holz); K(a, a + 0.1, 0, 0.86, z, z + 0.7, F.dunkel); K(a + 3.1, a + 3.2, 0, 0.86, z, z + 0.7, F.dunkel); K(a + 0.3, a + 1.0, 0.1, 0.8, z + 0.05, z + 0.65, "#ED6A5E"); for (let i = 0; i < 4; i++) K(a + 0.33, a + 0.97, 0.18 + i * 0.16, 0.2 + i * 0.16, z + 0.65, z + 0.67, F.dunkel); K(a + 1.6, a + 2.0, 0.94, 1.15, z + 0.2, z + 0.5, F.petrol); K(a, a + 3.2, 1.3, 2.1, z - 0.02, z + 0.03, F.stahl); for (let i = 0; i < 7; i++) K(a + 0.3 + i * 0.4, a + 0.36 + i * 0.4, 1.45, 1.75 + (i % 3) * 0.1, z + 0.03, z + 0.06, i % 2 ? F.dunkel : F.akz); }
  for (let i = 0; i < 3; i++) P.push(part(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 12), ["#29647F", "#C38D74", "#29647F"][i], M(-W + 4.5 + (i % 2) * 0.62, 0.45, -D + 0.5 + (i > 1 ? 0.6 : 0), 1), 0, ++n));
  return P;
}
/* Fenster des Büros (durchsichtig) */
const GLAS = new THREE.MeshLambertMaterial({ color: 0x9FC6D4, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
const GEO = {};   /* fertige Netze je Größe (von allen Hangars geteilt) */
function netze(h) {
  if (GEO[h.k]) return GEO[h.k]; const RP = rumpf(h), g = { rumpf: merge(RP), dach: merge(RP.dach), schwelle: merge(RP.schwelle) }, W = h.W / 2, sH = segH(h), P = [];
  const K = (L, x0, x1, y0, y1, z0, z1, c) => L.push(part(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), c, M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1), 0, L.length + 3));
  K(P, -W + 0.02, W - 0.02, 0, sH, -0.05, 0.05, F.tor); const n = Math.round(h.W / 4.6); for (let i = 0; i <= n; i++) { const x = -W + 0.1 + (h.W - 0.2) * i / n; K(P, x - 0.08, x + 0.08, 0.01, sH - 0.01, -0.065, 0.065, F.tor2); } K(P, -W + 0.01, W - 0.01, -0.012, 0.14, -0.085, 0.085, F.dunkel);
  g.seg = merge(P); const T = []; K(T, 0, 1.28, 0.02, 2.28, -0.04, 0.04, F.petrol); K(T, 0.3, 0.98, 1.3, 1.95, -0.055, 0.055, F.glas); K(T, 1.08, 1.18, 1.0, 1.05, -0.1, 0.1, F.weiss); g.tuer = merge(T);
  const La = [], nz = Math.max(3, Math.round(h.D / 9)), nx = h.W > 60 ? 4 : h.W > 35 ? 3 : 2; for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) K(La, (j + 0.5) / nx * h.W - W - 0.9, (j + 0.5) / nx * h.W - W + 0.9, h.H + 0.22, h.H + 0.34, -(i + 0.5) / nz * h.D - 0.22, -(i + 0.5) / nz * h.D + 0.22, "#FFFFFF");
  { const x = W + WD + BU.b / 2; K(La, x - 0.9, x + 0.9, BU.h - 0.08, BU.h - 0.005, -3.1, -2.8, "#FFFFFF"); K(La, x - 0.9, x + 0.9, BU.h - 0.08, BU.h - 0.005, -BU.t + 2.2, -BU.t + 2.5, "#FFFFFF"); }
  g.lampen = merge(La); g.teile = [{ geo: g.rumpf, mat: HMAT }, { geo: g.dach, mat: DMAT }, { geo: g.schwelle, mat: SMAT }]; return (GEO[h.k] = g);
}
function schildTex(text) { const c = document.createElement("canvas"); c.width = 1024; c.height = 96; const x = c.getContext("2d"); x.fillStyle = "#29647F"; x.fillRect(0, 0, 1024, 96); x.fillStyle = "#EDF4F7"; x.font = "700 62px system-ui,sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 512, 51, 980); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export function halleBau(e) {
  const h = halleVon(e), N = netze(h), g = new THREE.Group(), W = h.W / 2, Q = plaetze(h), sh = (g.userData.sh = { h: h, seg: [], lm: new THREE.MeshBasicMaterial({ color: e._licht ? LAMPE_AN : LAMPE_AUS }) });
  const mk = (geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = true; g.add(m); return m; };
  mk(N.rumpf, HMAT); mk(N.dach, DMAT); mk(N.schwelle, SMAT); for (let i = 0; i < SEG; i++) sh.seg.push(mk(N.seg, HMAT)); sh.tuer = mk(N.tuer, HMAT); sh.tuer.position.set(Q.tuer.x - 0.64, 0, -0.15); mk(N.lampen, sh.lm, false);
  { const a = Q.tuer.x + 0.65 + 1.1, b = W + BU.b + WD - 0.5, f = mk(new THREE.PlaneGeometry(b - a, 1.5), GLAS, false); f.receiveShadow = false; f.position.set((a + b) / 2, 1.75, -0.15); }
  sh.schild = new THREE.Group(); g.add(sh.schild); schild(e, g, e._name || ""); stellen(e, g); return g;
}
/* Name über dem Tor (Karriere: Airline) */
export function schild(e, g, text) { const sh = g.userData.sh; e._name = text || ""; sh.schild.children.slice().forEach((m) => { sh.schild.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); }); if (!text) return; const h = sh.h, b = Math.min(1.05, segH(h) * 0.45), m = new THREE.Mesh(new THREE.PlaneGeometry(b * 1024 / 96, b), new THREE.MeshLambertMaterial({ map: schildTex(text) })); m.position.set(0, h.H + 0.27 + Math.min(1.1, segH(h) * 0.5) / 2, 0.34); sh.schild.add(m); }
/* Hubtor: die Segmente schieben sich hinter den Sturz. Das unterste nimmt nacheinander die oberen mit */
function stellen(e, g) {
  const sh = g.userData.sh, h = sh.h, s = segH(h), hub = (e._tor || 0) * h.H; for (let i = 0; i < SEG; i++) { sh.seg[i].position.set(0, Math.max(i * s, Math.min(h.H + 0.02, hub)), -0.24 - i * 0.13); }
  sh.tuer.rotation.y = -(e._tuer || 0) * 1.75; sh.lm.color.set(e._licht ? LAMPE_AN : LAMPE_AUS);
}

// ---------- Eintrag für den Objekt-Katalog ----------
function wegPunkte(e, h) {   /* Rollweg vor dem Tor: von der Torlinie (0,6 m unter das Tor) nach außen */
  const L = h.stub + 0.6, n = Math.max(2, Math.ceil(L / 11)), out = []; for (let i = 0; i <= n; i++) { const q = welt(e, 0, -0.6 + L * i / n); out.push({ x: q.x, z: q.z, y: e.y, w: h.weg, bank: 0, cl: false, cr: false, sl: false, sr: false, t: 1, a: 0 }); } return out;
}
export function eintrag(k) {
  const h0 = HG[k], g = HG.gross, A = {
    n: h0.n, sh: true, spieler: true, noAuto: true, col: 0, rad: Math.hypot(h0.W / 2 + BU.b + 2, h0.D + 2), box: [-h0.W / 2 - WD, h0.W / 2 + BU.b + WD * 2, bauH(h0) + Math.min(3, h0.W * 0.045), -h0.D - WD, 0.35], dim: [h0.W, h0.D, h0.H], sh0: h0,
    get _m() { return { teile: netze(h0).teile }; }, laden() { return Promise.resolve(A._m); }, build: halleBau,
    sync(o, world) {
      const e = o.e, h = h0; let R = world.roads.find((r) => r.uid === e.rid);
      if (k === "klein" && R && R.pts.length > 1) {   /* v0.44: vor dem Update gesetzte kleine Hangars rücken 10 m zurück, das Ende am Rollweg bleibt */
        const a = R.pts[0], b = R.pts[R.pts.length - 1]; if (Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - STUB_ALT - 0.6) < 0.5) { const q = welt(e, 0, STUB_ALT - STUB_NEU); e.x = Math.round(q.x * 100) / 100; e.z = Math.round(q.z * 100) / 100; }
      }
      const key = [e.x, e.z, e.y, e.a || 0].map((v) => Math.round(v * 100)).join(","); if (R && R.boxKey === key) return false;
      const neu = wegPunkte(e, h); if (R && !R.boxKey && R.pts.length === neu.length && R.pts.every((p, i) => Math.hypot(p.x - neu[i].x, p.z - neu[i].z) < 0.3 && Math.abs(p.y - neu[i].y) < 0.3)) { R.boxKey = key; return false; }   /* gerade geladen: liegt schon richtig */
      if (!R) { R = world.addRoad(); e.rid = R.uid; } R.typ = "rollweg"; R.tw = h.weg; R.closed = false; R.pts = neu; R.boxKey = key; R.sample(); R.markBridges(); R.buildMesh(); return true;
    },
    unsync(o, world) { const R = world.roads.find((r) => r.uid === o.e.rid); if (R) world.removeRoad(R); return !!R; },
    hit(e, x, z) { const h = halleVon(e), q = lokal(e, x, z); return q.x > -h.W / 2 - WD && q.x < h.W / 2 + BU.b + 1 && q.z < 0.4 && q.z > -h.D - WD; },
    /* Gelände unter der Halle eben auf Bodenhöhe, 10 m weicher Rand */
    carve(e, x, z) { const h = halleVon(e), q = lokal(e, x, z), ox = Math.max(0, -h.W / 2 - 1.5 - q.x, q.x - h.W / 2 - BU.b - 2), oz = Math.max(0, -h.D - 1.5 - q.z, q.z - 0.8), d = Math.hypot(ox, oz); if (d >= 10) return null; const u = 1 - d / 10; return { h: e.y - 0.06, w: d <= 0 ? 1 : u * u * (3 - 2 * u) }; }
  };
  return A;
}
/* Bodenhöhe in der Halle (Räder, Figur); null = nicht in dieser Halle */
export function boden(e, x, z) { const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz > 12500) return null; const h = halleVon(e), q = lokal(e, x, z); if (q.z > 0.3 || q.z < -h.D - WD) return null; if (Math.abs(q.x) <= h.W / 2 + WD || (q.x > 0 && q.x <= h.W / 2 + BU.b + WD * 2 && q.z >= -BU.t - WD)) return e.y + 0.012; return null; }
export function belegt(e, x, z, r, y) { const h = halleVon(e), q = lokal(e, x, z), g = r || 0; if (q.z > 0.3 + g || q.z < -h.D - WD - g || q.x < -h.W / 2 - WD - g || q.x > h.W / 2 + WD * 2 + BU.b + g) return false; if (y == null) return true; const k = lokal(e, x, z); return kasten(e).some((b) => b[6] !== "m" && k.x > b[0] - g && k.x < b[1] + g && k.z > b[4] - g && k.z < b[5] + g && y - e.y > b[2] - g && y - e.y < b[3] + g); }
/* Platz der größten Ausbaustufe (Editor räumt dort die Pflanzen weg) */
export function imGross(e, x, z, r) { const h = HG.gross, q = lokal(e, x, z); return q.z < h.stub + r && q.z > -h.D - WD - r && q.x > -h.W / 2 - WD - r && q.x < h.W / 2 + BU.b + 1 + r && !(q.z > 0.3 + r && Math.abs(q.x) > h.weg / 2 + r); }
/* Kästen für das Schadensmodell des Flugzeugs */
export function schadenKaesten(e, i, x, z, R, cb) {
  const h = halleVon(e); if (Math.hypot(e.x - x, e.z - z) > Math.hypot(h.W / 2 + BU.b, h.D) + R + 2) return; const a = (e.a || 0) * DEGR, c = Math.cos(a), s = Math.sin(a);
  kasten(e).forEach((b, k) => { if (b[6] === "m") return; cb({ id: "h" + i + "_" + k, x: e.x, z: e.z, c: c, s: s, u0: b[0], u1: b[1], v0: b[4], v1: b[5], y0: e.y + b[2], y1: e.y + b[3] }); });
}

// ---------- Setzen im Map-Editor ----------
/* Rollweg in der Nähe? Dann dreht sich das Tor zu ihm, und der Abstand passt so, dass der eigene Rollweg in seiner Mitte endet. null = nichts in Reichweite */
export function andocken(world, x, z, k) {
  const h = HG[k]; let best = null, bd = 150; world.roads.forEach((r) => { if (r.typ !== "rollweg" || r.S.length < 2 || r.boxKey) return; const q = r.nearest(x, z); if (!q) return; const d = Math.hypot(q.cx - x, q.cz - z); if (d < bd) { bd = d; best = { q: q, r: r }; } });
  if (!best) return null; const q = best.q, dx = q.cx - x, dz = q.cz - z, d = Math.hypot(dx, dz); if (d < 6) return null; const s = Math.max(q.w / 2 + 3, h.stub), H = best.r.query(q.cx, q.cz);
  return { x: q.cx - dx / d * s, z: q.cz - dz / d * s, a: ((Math.atan2(dx, dz) / DEGR) % 360 + 360) % 360, y: H ? H.h : null };
}
/* Bodenhöhe beim Setzen: Rollweg am Ende des eigenen Stücks, sonst Gelände am Tor + 15 cm (wie Straßen) */
export function halleHoehe(world, e) {
  const h = halleVon(e); for (let s = h.stub; s >= 0; s -= 4) { const q = welt(e, 0, s); for (const r of world.roads) { if (r.uid === e.rid || !r.typ || r.boxKey || r.S.length < 2) continue; const w = r.query(q.x, q.z); if (w && w.kind !== "curb" && Math.abs(w.h - world.terrain.heightAt(q.x, q.z, true)) < 6) return w.h; } }
  return world.terrain.heightAt(e.x, e.z, true) + 0.15;
}
/* Vorschau unter der Maus: Halle als Hologramm, eigener Rollweg, dazu der Platz, den die größte Stufe später braucht */
export function hologrammHalle(k, holo) {
  const g = new THREE.Group(), h = HG[k], G = HG.gross, m = new THREE.Mesh(netze(h).rumpf, holo), m2 = new THREE.Mesh(netze(h).dach, holo); m.renderOrder = m2.renderOrder = 6; g.add(m, m2); const rahmen = (P, c, y) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(P.concat([P[0]]).map((q) => new THREE.Vector3(q[0], y, q[1]))), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthTest: false })); l.renderOrder = 7; g.add(l); };
  rahmen([[-h.weg / 2, 0], [h.weg / 2, 0], [h.weg / 2, h.stub], [-h.weg / 2, h.stub]], 0xE8C24A, 0.3); rahmen([[-G.W / 2 - WD, 0], [G.W / 2 + BU.b + 1, 0], [G.W / 2 + BU.b + 1, -BU.t], [G.W / 2 + WD, -BU.t], [G.W / 2 + WD, -G.D - WD], [-G.W / 2 - WD, -G.D - WD]], 0xED6A5E, 0.35); return g;
}

// ---------- Bewegung ----------
let brumm = null;
function torTon(e, cam, an) {   /* leiser Motor, solange ein Tor fährt */
  if (!an) { if (brumm && brumm.e === e) { const b = brumm; brumm = null; try { b.g.gain.setTargetAtTime(0, b.c.currentTime, 0.12); b.o.forEach((q) => q.stop(b.c.currentTime + 0.8)); } catch (x) { } } return; }
  const c = audioCtx(); if (!c) return; const d = Math.max(4, cam ? cam.distanceTo(new THREE.Vector3(e.x, e.y + 3, e.z)) : 30), v = clamp(5 / d, 0, 0.6) * 0.16;
  if (!brumm) { const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520; g.gain.value = 0; const o = [[52, "sawtooth"], [104.6, "square"], [157, "sawtooth"]].map((q) => { const s = c.createOscillator(); s.type = q[1]; s.frequency.value = q[0]; s.connect(f); s.start(); return s; }); f.connect(g); g.connect(masterOut(c)); brumm = { c: c, g: g, o: o, e: e }; }
  if (brumm.e === e) brumm.g.gain.setTargetAtTime(v, c.currentTime, 0.1);
}
/* jedes Bild: Tor und Tür nachführen. Gibt true zurück, wenn sich etwas bewegt hat (Schatten neu) */
export function tick(o, dt, cam) {
  const e = o.e, g = o.root, h = halleVon(e), zt = e._torZ == null ? 0 : e._torZ, zu = e._tuerZ == null ? 0 : e._tuerZ, t0 = e._tor || 0, u0 = e._tuer || 0; if (t0 === zt && u0 === zu && g.userData.sh.licht === !!e._licht) { torTon(e, cam, false); return false; }
  const v = dt / (h.H * 0.55 + 1.5); e._tor = t0 + clamp(zt - t0, -v, v); if (Math.abs(e._tor - zt) < 1e-4) e._tor = zt; e._tuer = u0 + clamp(zu - u0, -dt * 2.2, dt * 2.2); g.userData.sh.licht = !!e._licht;
  torTon(e, cam, e._tor !== zt); stellen(e, g); return true;
}

// ---------- Deckenlicht mit Schatten ----------
// Zwei Strahler unter der Decke (vorn und hinten), wandern zur nächsten Halle mit eingeschaltetem Licht. Die Schattenbilder werden nur neu gerechnet, wenn sich etwas bewegt.
export class HallenLicht {
  constructor(eng) { this.eng = eng; this.o = null; this.L = [0, 1].map(() => { const l = new THREE.SpotLight(0xFFEFD2, 0, 90, 1.25, 0.55, 0); l.layers.enableAll(); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.12; l.shadow.camera.near = 0.3; l.shadow.autoUpdate = false; l.visible = false; eng.scene.add(l); eng.scene.add(l.target); return l; }); { const p = this.P = new THREE.PointLight(0xFFEFD2, 0, 11, 1.1); p.layers.enableAll(); p.visible = false; eng.scene.add(p); const r = this.R = new THREE.PointLight(0xFFEFD2, 0, 40, 0.6); r.layers.enableAll(); r.visible = false; eng.scene.add(r); }   /* R = schwaches Streulicht, damit auch die Wände oben etwas abbekommen */ this.k = 0; eng.innenK = 1; }
  neu() { this.L.forEach((l) => { l.shadow.needsUpdate = true; }); }
  update(objs, dt, bewegt) {
    const cam = this.eng.camera.position; let best = null, bd = 260, in0 = null; (objs || []).forEach((o) => { const h = halleVon(o.e), m = welt(o.e, 0, -h.D / 2), d = Math.hypot(m.x - cam.x, m.z - cam.z); if (cam.y - o.e.y < h.H + 1 && drinnen(o.e, cam.x, cam.z, 0)) in0 = o; if (o.e._licht && d < bd) { bd = d; best = o; } });
    if (best !== this.o || (best && this.gr !== halleVon(best.e).k)) {
      this.o = best; this.gr = best ? halleVon(best.e).k : ""; const an = !!best; this.L.forEach((l, i) => { l.visible = an; if (!an) return; const h = halleVon(best.e), q = welt(best.e, 0, -h.D * (i ? 0.74 : 0.26)), y = best.e.y + h.H + 0.15; l.position.set(q.x, y, q.z); l.target.position.set(q.x, best.e.y, q.z); l.target.updateMatrixWorld(); l.angle = clamp(Math.atan(Math.hypot(h.W / 2 + 4, h.D * 0.3) / h.H * 1.15), 0.9, 1.32); l.distance = Math.hypot(h.W, h.D) * 1.3 + 25; l.intensity = 2.8; }); this.P.visible = this.R.visible = an; if (an) { { const h = halleVon(best.e), q = welt(best.e, 0, -h.D * 0.5); this.R.position.set(q.x, best.e.y + h.H * 0.72, q.z); this.R.distance = Math.hypot(h.W, h.D) * 0.62; this.R.intensity = 4.5; } const h = halleVon(best.e), q = welt(best.e, h.W / 2 + WD + BU.b / 2, -BU.t * 0.55); this.P.position.set(q.x, best.e.y + BU.h - 0.7, q.z); this.P.intensity = 3.2; } this.neu();
    } else if (bewegt && best) this.neu();
    const nacht = this.eng.tagK == null ? 1 : this.eng.tagK, ziel = in0 ? (in0.e._licht ? 0.75 : 0.42 + 0.25 * (in0.e._tor || 0)) : 1; this.k += ((in0 ? 1 : 0) - this.k) * Math.min(1, dt * 5); this.eng.innenK = lerp(this.eng.innenK == null ? 1 : this.eng.innenK, ziel, Math.min(1, dt * 5)); void nacht;
  }
  dispose() { [this.P, this.R].forEach((l) => { this.eng.scene.remove(l); l.dispose(); }); this.L.forEach((l) => { this.eng.scene.remove(l); this.eng.scene.remove(l.target); l.dispose(); }); this.eng.innenK = 1; }
}

// ---------- Umrisse: Editor-Vorschau und Größenkasten im Flugzeug-Ersteller ----------
/* Kasten der lichten Maße um den Ursprung (z von −D/2 bis D/2), Boden bei y = 0 */
export function grenzen(k, farbe) {
  const h = HG[k], W = h.W / 2, D = h.D / 2, H = h.H, C = [[-W, -D], [W, -D], [W, D], [-W, D]], v = []; const L = (a, b) => v.push(...a, ...b);
  C.forEach((c, i) => { const d = C[(i + 1) % 4]; L([c[0], 0.02, c[1]], [d[0], 0.02, d[1]]); L([c[0], H, c[1]], [d[0], H, d[1]]); L([c[0], 0, c[1]], [c[0], H, c[1]]); });
  const g = new THREE.Group(), bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.add(new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: farbe || 0x4FD8FF, transparent: true, opacity: 0.95 })));
  const f = new THREE.Mesh(new THREE.BoxGeometry(h.W, H, h.D), new THREE.MeshBasicMaterial({ color: farbe || 0x4FD8FF, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })); f.position.y = H / 2; g.add(f); return g;
}
export { BU as BUERO };
