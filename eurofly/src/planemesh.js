// ===== planemesh.js · Flugzeug-Baukasten: Grundformen, Triebwerk-Ersteller (gedrehte Felge), fertiges Flugzeug für three.js (seit v0.1) =====
// Ein Flugzeug-Modell steckt in def.mdl (wird mit dem Flugzeug gespeichert und exportiert):
//   { v: 1, body: Rumpf, wing: Flügel, htail: Höhenleitwerk, vtail: Seitenleitwerk (seit v0.11), eng: Triebwerk, tf: Bugrad, tr: Hauptrad, wf: [x, z], wr: [x, z], gy: Fahrwerks-Anschlag (m), engs: [[x, y, z], …] }
//   Mesh-Format wie im Auto-Ersteller (carmesh.js): { p: [[x, y, z]], f: [{ v, c, r, m, t, rim? }] }
// Koordinaten: Boden y = 0 bei ausgefahrenem, ungefedertem Fahrwerk, vorne +z, links +x. Rumpf und Flügel speichern nur die linke Hälfte
// (x ≥ 0) und werden gespiegelt. Das Triebwerk ist ein ganzes Netz mit der Achse auf z (Mitte im Ursprung); es sitzt an jeder Stelle in engs,
// Stellen mit x > 5 cm bekommen rechts ein gespiegeltes zweites Triebwerk. Bugrad und Hauptrad sind Reifen wie beim Auto (Achse x).
// wf = Bugrad (x = halber Abstand der Zwillingsräder, unter 5 cm = ein einzelnes Rad in der Mitte), wr = Hauptfahrwerk (x = halbe Spur).
// Die Fahrwerksbeine gehen senkrecht von der Radmitte bis zur Höhe gy hoch (dort sitzen sie am Rumpf/Flügel) und fahren beim Einfahren
// nach oben in den Rumpf (erst einmal einfach, wie Noah es wollte).
// Triebwerk-Ersteller: Die Front des Triebwerks ist eine runde Fläche in der Ebene z = konstant. Der Felgen-Modifier aus dem Auto-Ersteller
// (carmesh.js felgeTris) erwartet Flächen in der Ebene x = konstant – deshalb wird das Triebwerk für die Felge um 90° gedreht
// (p' = [z, y, −x]), die Felge dort gebaut und das Ergebnis zurückgedreht. So schaut der „Fan“ nach vorne.
import * as THREE from "three";
import { flNormal, meshTris, bodyGeo, tireGeo, geoAus, cylTire, reifenMass, bodyBox, istFelgenFlaeche, feinReifen, cloneMesh, felgeTris } from "ef/carmesh.js";

const r3 = (v) => Math.round(v * 1000) / 1000;
export const ENG_X = 0.05;   // Triebwerk / Bugrad mit |x| darüber wird gespiegelt
export const RIM_FAN = { st: "turbine", n: 18, bw: 0.62, tp: 1.0, tw: 0.55, dp: 0.12, th: 0.03, hub: 0.3, lip: 0.03, nuts: 0, cap: true, bk: false, c: "#B5B8BC", rg: 0.32, mt: 0.85, bg: "#121315", sp: 2.4 };   /* sp (seit v0.13): Spinner-Länge × Nabenradius */

// Fläche mit gewünschter Normalen-Richtung anlegen (Reihenfolge wird bei Bedarf umgedreht)
function face(m, v, want, props) {
  const f = Object.assign({ v: v, c: "#D9DADC", r: 0.4, m: 0.3, t: "" }, props || {}), n = flNormal(m, f);
  if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) f.v = f.v.slice().reverse();
  m.f.push(f); return f;
}
// Drehkörper um die z-Achse (Mitte bei y = yc): prof = [[z, r], …] von hinten nach vorne. half = nur x ≥ 0 (für gespiegelte Teile).
// caps: [hinten, vorne] = Flächen-Eigenschaften oder null; ringProps(i) = Eigenschaften für das Band zwischen Ring i und i+1.
function lathe(prof, N, yc, half, caps, ringProps) {
  const m = { p: [], f: [] }, K = half ? N / 2 + 1 : N, ang = (k) => half ? k / (K - 1) * Math.PI : k / N * Math.PI * 2;
  prof.forEach((q) => { for (let k = 0; k < K; k++) { const a = ang(k); m.p.push([r3(half && (k === 0 || k === K - 1) ? 0 : q[1] * Math.sin(a)), r3(yc - q[1] * Math.cos(a)), r3(q[0])]); } });
  const at = (i, k) => i * K + (half ? k : k % N);
  for (let i = 0; i < prof.length - 1; i++) {
    const kk = half ? K - 1 : N;
    const dz = prof[i + 1][0] - prof[i][0], dr = prof[i + 1][1] - prof[i][1], nz = -dr, nr = dz;   /* Normale im Profil (z, r): Profil läuft hinten → vorne außen herum */
    for (let k = 0; k < kk; k++) { const am = (ang(k) + ang(k + 1)) / 2, out = [Math.sin(am) * nr, -Math.cos(am) * nr, nz]; face(m, [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], out, ringProps ? ringProps(i) : null); }
  }
  [0, prof.length - 1].forEach((i, j) => { const c = caps && caps[j]; if (!c) return; const v = []; for (let k = 0; k < K; k++) v.push(at(i, k)); face(m, v, [0, 0, j ? 1 : -1], c); });
  return m;
}
// ---------- Grundformen ----------
export function startRumpf(L, R, yc, col) { L = L || 36; R = R || 2; return lathe([[-L / 2, R], [L / 2, R]], 32, yc == null ? 3.2 : yc, true, [{ c: col || "#E9EAEC" }, { c: col || "#E9EAEC" }], () => ({ c: col || "#E9EAEC" })); }
export function startFluegel(span, chord, th, y0, col, zc) {
  span = span || 34; chord = chord || 4.6; th = th || 0.45; y0 = y0 == null ? 2.0 : y0; zc = zc || 0;
  const x1 = span / 2, z0 = zc - chord / 2, z1 = zc + chord / 2, y1 = y0 + th, m = { p: [[0, y0, z0], [x1, y0, z0], [x1, y1, z0], [0, y1, z0], [0, y0, z1], [x1, y0, z1], [x1, y1, z1], [0, y1, z1]], f: [] }, P = { c: col || "#D7D9DC", r: 0.45, m: 0.35 };
  face(m, [1, 2, 6, 5], [1, 0, 0], P); face(m, [3, 7, 6, 2], [0, 1, 0], P); face(m, [0, 1, 5, 4], [0, -1, 0], P); face(m, [4, 5, 6, 7], [0, 0, 1], P); face(m, [0, 3, 2, 1], [0, 0, -1], P);
  return m;
}
// Triebwerk: Gondel mit Einlauf-Lippe, Fan (Felgen-Modifier auf der runden Front-Fläche), schmalerer Auslass hinten
export function startTriebwerk(R, L, col) {
  R = R || 0.9; L = L || 3.6; const z0 = -L / 2, z1 = L / 2, lip = { c: "#C9CCD0", r: 0.3, m: 0.8 }, nac = { c: col || "#E4E5E7", r: 0.4, m: 0.3 }, dark = { c: "#202124", r: 0.7, m: 0.3 };
  // Außenhaut: hinten (Auslass) → vorne (Lippe), dann nach innen und ein Stück zurück zur Fan-Fläche
  const prof = [[z0, R * 0.62], [z0 + L * 0.3, R * 0.98], [z1 - L * 0.12, R], [z1, R * 0.96], [z1, R * 0.86], [z1 - 0.28, R * 0.84]];
  const m = lathe(prof, 32, 0, false, [dark, Object.assign({ rim: Object.assign({}, RIM_FAN) }, dark)], (i) => (i >= 3 ? lip : nac));
  return m;
}
// Leitwerke (seit v0.11): Quader wie der Flügel, am Rumpfende. Höhenleitwerk gespiegelt (Spannweite), Seitenleitwerk = halbe Dicke an der Mitte.
export const LEITWERK = ["htail", "vtail"];
export function startHoehenleitwerk(bb, col) { bb = bb || { z0: -18, y0: 1.2, y1: 5.2 }; return startFluegel(12, 3, 0.3, (bb.y0 + bb.y1) / 2 + 0.3, col || "#D7D9DC", bb.z0 + 2.2); }
export function startSeitenleitwerk(bb, col) { bb = bb || { z0: -18, y0: 1.2, y1: 5.2 }; return startFluegel(0.36, 4, 6, bb.y1 - 0.3, col || "#D7D9DC", bb.z0 + 2.6); }
// Einfahren (seit v0.12): je Fahrwerk eine eingefahrene Lage, um den Anschlag oben am Bein gedreht und verschoben.
//   rx = nach hinten klappen (+) / nach vorne (−), rz = zur Mitte klappen (+) / nach außen (−), ry = um die Bein-Achse drehen (°),
//   dx = zur Mitte (+), dy = hoch, dz = nach vorne (m), hide = ganz eingefahren ausblenden. Rechte Seite wird gespiegelt.
export const EIN_BUG = { rx: -90, ry: 0, rz: 0, dx: 0, dy: 0.2, dz: 0, hide: true }, EIN_HAUPT = { rx: 0, ry: 0, rz: 88, dx: 0, dy: 0.15, dz: 0, hide: true };
export function einfahrLage(m, nose) { return Object.assign({}, nose ? EIN_BUG : EIN_HAUPT, (nose ? m.rf : m.rm) || {}); }
const DEGR = Math.PI / 180, ease = (e) => e * e * (3 - 2 * e);
// Lage eines Beins bei Einfahr-Stand e (0 = draußen … 1 = drinnen): Verschiebung [x, y, z] und Drehung (Quaternion) am Anschlag
export function beinLage(E, sx, e, outQ) {
  const k = ease(Math.max(0, Math.min(1, e))), s = sx ? 1 : -1;   /* linkes Bein (x > 0): zur Mitte = −x */
  const qT = new THREE.Quaternion().setFromEuler(new THREE.Euler(E.rx * DEGR, s * E.ry * DEGR, s * E.rz * DEGR, "XYZ"));
  (outQ || (outQ = new THREE.Quaternion())).identity().slerp(qT, k);
  return { d: [s * E.dx * k, E.dy * k, E.dz * k], q: outQ, hide: E.hide && e > 0.985 };
}
// Flügelfläche (seit v0.12): Grundriss von oben, beide Hälften (Flügel bis zur Mitte, also auch der Teil im Rumpf – wie die echte Bezugsfläche)
export function fluegelFlaeche(m) {
  const W = m.wing; let A = 0;
  W.f.forEach((f) => { let y = 0; const v = f.v; for (let i = 0; i < v.length; i++) { const a = W.p[v[i]], b = W.p[v[(i + 1) % v.length]]; y += (a[2] - b[2]) * (a[0] + b[0]); } if (y > 0) A += y / 2; });
  return A * 2;
}
export function startModell() {
  return { v: 1, body: startRumpf(), wing: startFluegel(), htail: startHoehenleitwerk(), vtail: startSeitenleitwerk(), eng: startTriebwerk(), tf: cylTire(0.38, 0.26, 32), tr: cylTire(0.58, 0.42, 48), wf: [0.32, 12.5], wr: [3.6, -1.4], gy: 2.1, engs: [[5.8, 1.35, 2.4]] };
}
export function normModell(m) {
  if (!m || !m.body) return startModell();
  const o = JSON.parse(JSON.stringify(m)), S = startModell(); o.v = 1;
  ["body", "wing", "eng", "tf", "tr"].forEach((k) => { if (!o[k] || !o[k].p || !o[k].f) o[k] = S[k]; });
  if (!o.htail || !o.htail.p) o.htail = startHoehenleitwerk(bodyBox(o.body));   /* Flugzeuge aus v0.1: Leitwerke am Ende ihres Rumpfs */
  if (!o.vtail || !o.vtail.p) o.vtail = startSeitenleitwerk(bodyBox(o.body));
  if (!Array.isArray(o.wf)) o.wf = S.wf; if (!Array.isArray(o.wr)) o.wr = S.wr; if (!(o.gy > 0)) o.gy = S.gy;
  if (!Array.isArray(o.engs)) o.engs = S.engs; o.engs = o.engs.filter((e) => Array.isArray(e) && e.length === 3);
  return o;
}
export function rundeModell(m) { ["body", "wing", "htail", "vtail", "eng", "tf", "tr"].forEach((k) => { const x = m[k]; x.p = x.p.map((q) => q.map(r3)); x.f.forEach((f) => { f.r = r3(f.r); f.m = r3(f.m); }); }); return m; }

// ---------- Triebwerk: gedrehte Felge ----------
const rot = (p) => [p[2], p[1], -p[0]], back = (q) => [-q[2], q[1], q[0]];
export function gedreht(m) { return { p: m.p.map(rot), f: m.f }; }
// Seit v0.12: Die Fan-Fläche muss nicht auf der Triebwerks-Achse liegen (verschobene Triebwerks-Netze behalten ihren Fan).
function fanCheck(M, f) {
  if (!f || f.v.length < 8) return false;
  const P = f.v.map((i) => M.p[i]); let x0 = 0, cy = 0, cz = 0; P.forEach((q) => { x0 += q[0]; cy += q[1]; cz += q[2]; }); x0 /= P.length; cy /= P.length; cz /= P.length;
  let rmin = 1e9, rmax = 0; for (const q of P) { if (Math.abs(q[0] - x0) > 0.012 * Math.max(1, Math.hypot(q[1] - cy, q[2] - cz))) return false; const r = Math.hypot(q[1] - cy, q[2] - cz); rmin = Math.min(rmin, r); rmax = Math.max(rmax, r); }
  return rmax > 0.04 && rmin / rmax > 0.85;
}
export function istFanFlaeche(m, f) { return fanCheck(gedreht(m), f); }
export function fanFlaecheGedreht(M, f) { return fanCheck(M, f); }
export function triebwerkTris(m) {
  const M = gedreht(m), fan = new Set(); M.f.forEach((f, i) => { if (f.rim && fanCheck(M, f)) fan.add(i); });
  const rest = meshTris({ p: M.p, f: M.f.filter((_, i) => !fan.has(i)).map((f) => (f.rim ? Object.assign({}, f, { rim: null }) : f)) }, false);
  fan.forEach((i) => { const f = M.f[i]; felgeTris(M, Object.assign({}, f, { rim: Object.assign({ sp: RIM_FAN.sp }, f.rim) })).forEach((t) => rest.push(t)); });   /* ältere Fans bekommen den Spinner auch */
  return rest.map((t) => ({ q: t.q.map(back), f: t.f }));
}
const spiegelTris = (tris) => tris.map((t) => { const q = t.q.map((v) => [-v[0], v[1], v[2]]); return { q: [q[0], q[2], q[1]], f: t.f }; });
const versetzt = (tris, o) => tris.map((t) => ({ q: t.q.map((v) => [v[0] + o[0], v[1] + o[1], v[2] + o[2]]), f: t.f }));
export function triebwerkGeo(m, renderer, sx) { const T = triebwerkTris(m); return geoAus(sx ? spiegelTris(T) : T, renderer); }
// Alle Triebwerks-Stellen (gespiegelt)
export function alleTriebwerke(m) { const out = []; (m.engs || []).forEach((e, i) => { out.push({ p: e, i: i, sx: false }); if (e[0] > ENG_X) out.push({ p: [-e[0], e[1], e[2]], i: i, sx: true }); }); return out; }
export function anzahlTriebwerke(m) { return alleTriebwerke(m).length; }
// Fahrwerksbeine: [x, z, Reifen, Bug?] (Modell-Koordinaten, x mit Vorzeichen)
export function alleBeine(m) {
  const out = [], nf = m.wf[0] > ENG_X;
  out.push({ x: nf ? m.wf[0] : 0, z: m.wf[1], k: "tf", nose: true, sx: false }); if (nf) out.push({ x: -m.wf[0], z: m.wf[1], k: "tf", nose: true, sx: true });
  out.push({ x: m.wr[0], z: m.wr[1], k: "tr", nose: false, sx: false }); out.push({ x: -m.wr[0], z: m.wr[1], k: "tr", nose: false, sx: true });
  out.forEach((b) => { const rm = reifenMass(m[b.k]); b.R = rm.R; b.hw = rm.hw; });
  return out;
}
// Maße und Schwerpunkt: Schwerpunkt längs knapp vor dem Hauptfahrwerk (Bugrad trägt ≈ 8 %), Höhe = Rumpfmitte
export function masse(m) {
  const bb = bodyBox(m.body), wb = bodyBox(m.wing), hb = bodyBox(m.htail), vb = bodyBox(m.vtail); let ex = 0, ey0 = 1e9, ez0 = 1e9, ez1 = -1e9; const er = reifenMass(gedreht(m.eng));   // Triebwerk-Radius (gedreht: Achse x)
  const eb = bodyBox({ p: m.eng.p.map((q) => [Math.abs(q[0]), q[1], q[2]]) });
  alleTriebwerke(m).forEach((e) => { ex = Math.max(ex, Math.abs(e.p[0]) + er.R); ey0 = Math.min(ey0, e.p[1] + eb.y0); ez0 = Math.min(ez0, e.p[2] + eb.z0); ez1 = Math.max(ez1, e.p[2] + eb.z1); });
  const zcg = m.wr[1] + 0.08 * (m.wf[1] - m.wr[1]), ycg = (bb.y0 + bb.y1) / 2;
  return { L: Math.max(bb.z1, wb.z1, ez1, hb.z1, vb.z1) - Math.min(bb.z0, wb.z0, ez0, hb.z0, vb.z0), span: Math.max(bb.W, wb.W, ex * 2, hb.W), H: Math.max(bb.y1, wb.y1, hb.y1, vb.y1), body: bb, wing: wb, htail: hb, vtail: vb, cg: [0, ycg, zcg], engR: er.R, engY0: ey0 === 1e9 ? null : ey0 };
}
// Glatt schattieren (seit v0.13): Normalen je Punkt aus den angrenzenden Dreiecken mitteln, aber nur über Kanten flacher als „grad“ –
// runde Teile (Rumpf, Triebwerk, Spinner) wirken glatt, echte Kanten (Flügelkante, Deckel, Fenster-Ränder) bleiben scharf.
export const GLATT_GRAD = 35;
export function glatt(G, grad) {
  const g = G.geo, P = g.attributes.position.array, nT = P.length / 9, cosG = Math.cos((grad || GLATT_GRAD) * Math.PI / 180), fn = new Float32Array(nT * 3), fa = new Float32Array(nT);
  for (let t = 0; t < nT; t++) { const o = t * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; fa[t] = l; }
  const key = (i) => Math.round(P[i] * 2000) + "," + Math.round(P[i + 1] * 2000) + "," + Math.round(P[i + 2] * 2000), M = new Map();
  for (let v = 0; v < nT * 3; v++) { const k = key(v * 3); let l = M.get(k); if (!l) M.set(k, (l = [])); l.push(v); }
  const N = new Float32Array(P.length);
  M.forEach((l) => l.forEach((v) => { const t = (v / 3) | 0; let x = 0, y = 0, z = 0; l.forEach((w) => { const u = (w / 3) | 0, d = fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2]; if (d >= cosG) { x += fn[u * 3] * fa[u]; y += fn[u * 3 + 1] * fa[u]; z += fn[u * 3 + 2] * fa[u]; } }); const n = Math.hypot(x, y, z) || 1; N[v * 3] = x / n; N[v * 3 + 1] = y / n; N[v * 3 + 2] = z / n; }));
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  G.mats.forEach((m) => { m.flatShading = false; m.needsUpdate = true; });
  return G;
}
// Fahrwerksbein als Zylinder (Länge 1, von y = 0 nach unten), skaliert beim Federn
export function beinGeo() { const g = new THREE.CylinderGeometry(0.11, 0.13, 1, 10); g.translate(0, -0.5, 0); return g; }
export const BEIN_MAT = new THREE.MeshStandardMaterial({ color: 0x9C9FA4, roughness: 0.35, metalness: 0.85, flatShading: true });

// ---------- Fertiges Flugzeug fürs Spiel ----------
// group liegt im Schwerpunkt (Modell-Koordinaten minus cg). legs[i]: { node (oben am Anschlag), strut, wheel (Gruppe mit Reifen), A: Anschlag
// relativ zum Schwerpunkt, R, nose, Lr: Beinlänge ungefedert (Anschlag → Radmitte) }.
const CACHE = new Map();
export function flugzeugAusModell(d, renderer) {
  const m = d.mdl, key = JSON.stringify(m), M = masse(m), cg = M.cg;
  let c = CACHE.get(key);
  if (!c) {
    const tf = feinReifen(m.tf, 32), tr = feinReifen(m.tr, 48);
    c = { body: glatt(bodyGeo({ body: m.body, archOn: false }, renderer)), wing: glatt(bodyGeo({ body: m.wing, archOn: false }, renderer)), htail: glatt(bodyGeo({ body: m.htail, archOn: false }, renderer)), vtail: glatt(bodyGeo({ body: m.vtail, archOn: false }, renderer)), eng: [glatt(triebwerkGeo(m.eng, renderer, false)), glatt(triebwerkGeo(m.eng, renderer, true))],
      tf: [tireGeo(tf, renderer, false), tireGeo(tf, renderer, true)], tr: [tireGeo(tr, renderer, false), tireGeo(tr, renderer, true)], leg: beinGeo() };
    CACHE.set(key, c); if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
  }
  const g = new THREE.Group(), add = (G, x, y, z, par) => { const o = new THREE.Mesh(G.geo, G.mats); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; (par || g).add(o); return o; };
  add(c.body, -cg[0], -cg[1], -cg[2]); add(c.wing, -cg[0], -cg[1], -cg[2]); add(c.htail, -cg[0], -cg[1], -cg[2]); add(c.vtail, -cg[0], -cg[1], -cg[2]);
  const engs = alleTriebwerke(m).map((e) => add(c.eng[e.sx ? 1 : 0], e.p[0] - cg[0], e.p[1] - cg[1], e.p[2] - cg[2]));
  const legs = alleBeine(m).map((b) => {
    const node = new THREE.Group(); node.position.set(b.x - cg[0], m.gy - cg[1], b.z - cg[2]); g.add(node);
    const steer = new THREE.Group(); node.add(steer);
    const strut = new THREE.Mesh(c.leg, BEIN_MAT); strut.castShadow = true; strut.position.x = b.sx ? b.hw * 0.9 : -b.hw * 0.9; if (b.nose && Math.abs(b.x) < ENG_X) strut.position.x = 0; steer.add(strut);
    const wheel = new THREE.Group(), G = c[b.k][b.sx ? 1 : 0], tm = new THREE.Mesh(G.geo, G.mats); tm.castShadow = true; wheel.add(tm); steer.add(wheel);
    const Lr = Math.max(0.2, m.gy - b.R);
    return { node: node, steer: steer, strut: strut, wheel: wheel, tyre: tm, A: [b.x - cg[0], m.gy - cg[1], b.z - cg[2]], R: b.R, nose: b.nose, Lr: Lr, spin: 0, ein: einfahrLage(m, b.nose), sx: b.sx && !(b.nose && Math.abs(b.x) < ENG_X), x: b.x };
  });
  return { group: g, legs: legs, engs: engs, M: M };
}
// Bein zeichnen: Federweg c (m, eingefedert), Einfahren e (0 = draußen … 1 = drinnen), Lenkwinkel, Raddrehung
export function beinStellen(L, c, e, steer, spin) {
  const len = Math.max(0.05, L.Lr - c);
  const P = beinLage(L.ein, L.sx, e, L.node.quaternion);   /* seit v0.12: weich in die eingestellte Lage klappen */
  L.node.visible = !P.hide;
  L.node.position.set(L.A[0] + P.d[0], L.A[1] + P.d[1], L.A[2] + P.d[2]);
  L.steer.rotation.y = steer || 0;
  L.strut.scale.y = len; L.wheel.position.y = -len; L.tyre.rotation.x = spin || 0;
}
export { cloneMesh };
