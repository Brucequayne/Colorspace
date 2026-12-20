// ===== weapon/model.js · Netz-Werkzeuge des neuen Weapon Creators (seit v0.24) =====
// Reine Rechen-Funktionen ohne Oberfläche (laufen auch in Node): Grundformen (Würfel, Kugel, Zylinder), Kanten, Loop Cut,
// Extrudieren, Löschen, Loch füllen, Spiegeln (halbieren / aufklappen), Prüfung „geschlossen“.
// Netz-Format wie im Auto- und Flugzeug-Ersteller: { p: [[x,y,z]…], f: [{ v: [Punkt-Nummern…], g: Flächengruppe }…] }.
// Flächen sind Vielecke (Vierecke, Dreiecke, Deckel mit n Ecken) und zeigen mit der Umlaufrichtung gegen den Uhrzeigersinn nach außen.
// Koordinaten in Metern: X rechts/links (Spiegelebene x = 0), Y oben, Z nach vorn (Mündung).
export const EPS_X = 1e-4;
export const r4 = (v) => Math.round(v * 10000) / 10000;
export const ekey = (a, b) => (a < b ? a + "_" + b : b + "_" + a);
export const cloneMesh = (m) => ({ p: m.p.map((q) => q.slice()), f: m.f.map((f) => ({ v: f.v.slice(), g: f.g | 0 })) });

/* ---------- Grundformen ---------- */
export function wuerfel(w, h, l) {
  const x = w / 2, y = h / 2, z = l / 2;
  const p = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
  const F = (v) => ({ v: v, g: 0 });
  return { p: p, f: [F([1, 2, 6, 5]), F([3, 7, 6, 2]), F([0, 1, 5, 4]), F([4, 5, 6, 7]), F([0, 3, 2, 1]), F([0, 4, 7, 3])] };
}
/* Zylinder, Achse Z (Richtung der Mündung); n Seiten, Deckel sind Vielecke */
export function zylinder(r, l, n) {
  n = Math.max(3, n | 0); const p = [], f = [], h = l / 2;
  for (let s = 0; s < 2; s++) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([r * Math.cos(a), r * Math.sin(a), s ? h : -h]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push({ v: [i, j, n + j, n + i], g: 0 }); }
  const front = [], back = []; for (let i = 0; i < n; i++) { front.push(n + i); back.push(n - 1 - i); }
  f.push({ v: front, g: 0 }, { v: back, g: 0 });
  return { p: p, f: f };
}
/* Kugel (Pole oben und unten, Achse Y): n Segmente um die Achse, m Ringe von Pol zu Pol */
export function kugel(r, n, m) {
  n = Math.max(3, n | 0); m = Math.max(2, m | 0); const p = [[0, r, 0], [0, -r, 0]], f = [], ring = (j, i) => 2 + (j - 1) * n + (i % n);
  for (let j = 1; j < m; j++) { const th = Math.PI * j / m, y = r * Math.cos(th), rho = r * Math.sin(th); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push([rho * Math.cos(a), y, rho * Math.sin(a)]); } }
  for (let i = 0; i < n; i++) f.push({ v: [0, ring(1, i + 1), ring(1, i)], g: 0 });
  for (let j = 1; j < m - 1; j++) for (let i = 0; i < n; i++) f.push({ v: [ring(j, i), ring(j, i + 1), ring(j + 1, i + 1), ring(j + 1, i)], g: 0 });
  for (let i = 0; i < n; i++) f.push({ v: [1, ring(m - 1, i), ring(m - 1, i + 1)], g: 0 });
  return { p: p, f: f };
}
/* Neues Netz einer Grundform; o = { s: Größe (Würfel: Kante, Kugel: Durchmesser, Zylinder: Durchmesser), l: Länge (Zylinder), n: Segmente } */
export function grundform(kind, o) {
  o = o || {};
  if (kind === "cube") { const s = o.s || 0.1; return wuerfel(s, s, s); }
  if (kind === "sphere") { const n = o.n || 16; return kugel((o.s || 0.1) / 2, n, Math.max(4, Math.round(n / 2))); }
  return zylinder((o.s || 0.06) / 2, o.l || 0.2, o.n || 16);
}

/* ---------- Kanten und Flächen ---------- */
export function kantenMap(m) {   // Kante → Flächen
  const E = new Map();
  m.f.forEach((f, fi) => f.v.forEach((a, i) => { const b = f.v[(i + 1) % f.v.length], k = ekey(a, b); if (!E.has(k)) E.set(k, { a: Math.min(a, b), b: Math.max(a, b), f: [] }); E.get(k).f.push(fi); }));
  return E;
}
export function flNormal(m, f) {   // Newell
  let x = 0, y = 0, z = 0; const v = f.v;
  for (let i = 0; i < v.length; i++) { const a = m.p[v[i]], b = m.p[v[(i + 1) % v.length]]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
export function flMitte(m, f) { const c = [0, 0, 0]; f.v.forEach((i) => { c[0] += m.p[i][0]; c[1] += m.p[i][1]; c[2] += m.p[i][2]; }); return c.map((x) => x / f.v.length); }
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
/* Vieleck → Dreiecke (Ear Clipping in der Flächenebene) */
export function dreiecke(m, f) {
  const v = f.v; if (v.length < 3) return []; if (v.length === 3) return [[v[0], v[1], v[2]]];
  if (v.length === 4) { const a = m.p[v[0]], c = m.p[v[2]], b = m.p[v[1]], d = m.p[v[3]]; return dist2(a, c) <= dist2(b, d) ? [[v[0], v[1], v[2]], [v[0], v[2], v[3]]] : [[v[0], v[1], v[3]], [v[1], v[2], v[3]]]; }
  const n = flNormal(m, f), ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
  const i0 = (ax + 1) % 3, i1 = (ax + 2) % 3, sg = n[ax] >= 0 ? 1 : -1, P = v.map((i) => [m.p[i][i0], m.p[i][i1]]);
  const idx = v.map((_, i) => i), out = [], cr = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg;
  let guard = 0;
  while (idx.length > 3 && guard++ < 800) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length], A = P[ia], B = P[ib], C = P[ic];
      if (cr(A, B, C) <= 1e-14) continue;
      let inside = false; for (const j of idx) { if (j === ia || j === ib || j === ic) continue; const Q = P[j]; if (cr(A, B, Q) >= 0 && cr(B, C, Q) >= 0 && cr(C, A, Q) >= 0) { inside = true; break; } }
      if (inside) continue;
      out.push([v[ia], v[ib], v[ic]]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length > 3) for (let k = 1; k < idx.length - 1; k++) out.push([v[idx[0]], v[idx[k]], v[idx[k + 1]]]);   // Notfall: Fächer
  else out.push([v[idx[0]], v[idx[1]], v[idx[2]]]);
  return out;
}

/* Kantenring für Loop Cut (wie Blender): von der Kante a–b über gegenüberliegende Kanten der Vierecke weiter, bis zu einem Rand,
   einem Nicht-Viereck oder zurück zum Anfang. Ergebnis: gerichtete Kanten [u, v] (u liegen alle auf derselben Seite) */
export function kantenRing(m, a, b) {
  const E = kantenMap(m), e0 = E.get(ekey(a, b)); if (!e0) return null;
  const k0 = ekey(a, b);
  const walk = (u, v, F0) => {
    const out = []; let F = F0; const seen = new Set();
    for (let n = 0; n < 2000; n++) {
      if (F == null || seen.has(F)) break; const q = m.f[F].v; if (q.length !== 4) break; seen.add(F);
      const iu = q.indexOf(u), iv = q.indexOf(v); let nu, nv;
      if (iv === (iu + 1) % 4) { nu = q[(iu + 3) % 4]; nv = q[(iu + 2) % 4]; } else { nu = q[(iu + 1) % 4]; nv = q[(iu + 2) % 4]; }
      const k = ekey(nu, nv); if (k === k0) return { e: out, closed: true };
      out.push([nu, nv]); const ee = E.get(k); F = ee.f.find((x) => x !== F && !seen.has(x)); u = nu; v = nv;
      if (F == null) break;
    }
    return { e: out, closed: false };
  };
  const w1 = walk(a, b, e0.f[0]); if (w1.closed) return { e: [[a, b]].concat(w1.e), closed: true };
  const w2 = e0.f.length > 1 ? walk(a, b, e0.f[1]) : { e: [] };
  return { e: w2.e.reverse().concat([[a, b]], w1.e), closed: false };
}
/* Loop Cut ausführen: n Schnitte (Anteile ts); gibt die neuen Eckpunkte je Ringkante zurück (zum Verschieben danach) */
export function loopCut(m, ring, ts) {
  const ins = new Map(), cuts = [];
  ring.e.forEach(([u, v]) => {
    const ids = ts.map((t) => { const a = m.p[u], b = m.p[v]; m.p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); return m.p.length - 1; });
    ins.set(ekey(u, v), { u: u, ids: ids }); cuts.push({ u: u, v: v, ids: ids });
  });
  const along = (a, b) => { const x = ins.get(ekey(a, b)); if (!x) return null; return x.u === a ? x.ids.slice() : x.ids.slice().reverse(); };
  const nf = [];
  m.f.forEach((f) => {
    const q = f.v;
    if (q.length === 4) {
      for (let r = 0; r < 2; r++) {
        const s0 = along(q[r], q[r + 1]), s1 = along(q[(r + 3) % 4], q[(r + 2) % 4]);
        if (s0 && s1 && !along(q[r + 1], q[(r + 2) % 4])) {
          const A = [q[r]].concat(s0, [q[r + 1]]), B = [q[(r + 3) % 4]].concat(s1, [q[(r + 2) % 4]]);
          for (let j = 0; j < A.length - 1; j++) nf.push(Object.assign({}, f, { v: [A[j], A[j + 1], B[j + 1], B[j]] }));
          return;
        }
      }
    }
    const v2 = []; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; v2.push(a); const s = along(a, b); if (s) v2.push(...s); });
    nf.push(Object.assign({}, f, { v: v2 }));
  });
  m.f = nf; return cuts;
}
/* Flächen extrudieren (zusammenhängend wie in Blender): neue Eckpunkte für die Auswahl, Seitenwände an den Rändern.
   Seitenwände genau auf der Spiegelebene x = 0 entfallen (die Spiegelung schließt dort). Gibt die neuen Eckpunkte zurück. */
export function extrude(m, faces, mirror) {
  const cnt = new Map(), map = new Map();
  faces.forEach((fi) => { const v = m.f[fi].v; v.forEach((a, i) => { const b = v[(i + 1) % v.length], k = ekey(a, b); cnt.set(k, (cnt.get(k) || 0) + 1); }); });
  faces.forEach((fi) => m.f[fi].v.forEach((a) => { if (!map.has(a)) { m.p.push(m.p[a].slice()); map.set(a, m.p.length - 1); } }));
  const side = [];
  faces.forEach((fi) => { const f = m.f[fi], v = f.v; v.forEach((a, i) => {
    const b = v[(i + 1) % v.length]; if (cnt.get(ekey(a, b)) !== 1) return;
    if (mirror && Math.abs(m.p[a][0]) < EPS_X && Math.abs(m.p[b][0]) < EPS_X) return;
    side.push(Object.assign({}, f, { v: [a, b, map.get(b), map.get(a)] }));
  }); });
  faces.forEach((fi) => { m.f[fi].v = m.f[fi].v.map((a) => map.get(a)); });
  m.f.push(...side);
  return Array.from(map.values());
}
/* Flächen löschen und nicht mehr benutzte Punkte entfernen */
export function loescheFlaechen(m, faces) { const S = new Set(faces); m.f = m.f.filter((f, i) => !S.has(i)); aufraeumen(m); }
export function aufraeumen(m) {
  const used = new Set(); m.f.forEach((f) => f.v.forEach((a) => used.add(a)));
  const map = new Map(), p = []; m.p.forEach((q, i) => { if (used.has(i)) { map.set(i, p.length); p.push(q); } });
  m.p = p; m.f.forEach((f) => { f.v = f.v.map((a) => map.get(a)); });
  m.f = m.f.filter((f) => new Set(f.v).size >= 3);
}

/* Loch füllen (F): ein Punkt oder eine Kante am Rand eines Lochs genügt, der ganze Randring wird gesucht und als eine Fläche geschlossen.
   Bei gespiegelten Teilen darf der Rand an der Mittelebene offen sein. Die Fläche zeigt nach außen und übernimmt die Gruppe der Nachbarfläche.
   Gibt die Nummern der neuen Flächen zurück (leer = nichts gefunden). */
export function lochFuellen(M, sel, mirror) {
  const E = kantenMap(M), mid = (i) => mirror && Math.abs(M.p[i][0]) < EPS_X, nb = new Map(), kante = new Map();
  E.forEach((e, k) => { if (e.f.length !== 1 || (mid(e.a) && mid(e.b))) return; [[e.a, e.b], [e.b, e.a]].forEach((q) => { if (!nb.has(q[0])) nb.set(q[0], []); nb.get(q[0]).push(q[1]); }); kante.set(k, e.f[0]); });
  const ringe = [], besucht = new Set();
  sel.forEach((s0) => {
    if (!nb.has(s0) || besucht.has(s0)) return;
    const komp = new Set([s0]), st = [s0]; while (st.length) { const a = st.pop(); nb.get(a).forEach((b) => { if (!komp.has(b)) { komp.add(b); st.push(b); } }); }
    komp.forEach((a) => besucht.add(a));
    if (Array.from(komp).some((a) => nb.get(a).length > 2)) return;   /* verzweigter Rand: nicht eindeutig */
    const enden = Array.from(komp).filter((a) => nb.get(a).length === 1);
    if (enden.length && !(enden.length === 2 && enden.every(mid))) return;
    let a = enden.length ? enden[0] : s0, prev = -1; const ring = [a];
    while (true) { const n = nb.get(a).find((b) => b !== prev && (ring.length < 2 || b !== ring[ring.length - 2])); if (n == null || n === ring[0]) break; if (ring.indexOf(n) >= 0) break; ring.push(n); prev = a; a = n; }
    if (ring.length < 3) return;
    const k0 = kante.get(ekey(ring[0], ring[1])), nach = k0 != null ? M.f[k0] : M.f[0];
    ringe.push({ v: ring, g: nach ? nach.g | 0 : 0 });
  });
  if (!ringe.length) return [];
  const c = [0, 0, 0]; M.p.forEach((q) => { c[0] += q[0] / M.p.length; c[1] += q[1] / M.p.length; c[2] += q[2] / M.p.length; }); if (mirror) c[0] = 0;
  const neu = [];
  ringe.forEach((R) => {
    const f = { v: R.v.slice(), g: R.g }, n = flNormal(M, f), fm = flMitte(M, f);
    const w = [fm[0] - c[0], fm[1] - c[1], fm[2] - c[2]]; if (mirror) w[0] = Math.max(0, w[0]);
    if (n[0] * w[0] + n[1] * w[1] + n[2] * w[2] < 0) f.v.reverse();
    M.f.push(f); neu.push(M.f.length - 1);
  });
  return neu;
}

/* ---------- Spiegeln ---------- */
/* Netz an der Ebene x = 0 abschneiden und nur die Seite x ≥ 0 behalten (ohne Deckel an der Schnittfläche: das Spiegeln schließt dort) */
export function halbieren(m) {
  const P = m.p.map((q) => (Math.abs(q[0]) < EPS_X ? [0, q[1], q[2]] : q.slice())), cut = new Map(), nf = [];
  const schnitt = (a, b) => {
    const k = ekey(a, b); if (cut.has(k)) return cut.get(k);
    const A = P[a], B = P[b], t = (0 - A[0]) / (B[0] - A[0]); P.push([0, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); cut.set(k, P.length - 1); return P.length - 1;
  };
  m.f.forEach((f) => {
    const out = [], v = f.v;
    for (let i = 0; i < v.length; i++) {
      const a = v[i], b = v[(i + 1) % v.length], ia = P[a][0] >= 0, ib = P[b][0] >= 0;
      if (ia) out.push(a);
      if (ia !== ib && P[a][0] !== 0 && P[b][0] !== 0) out.push(schnitt(a, b));
    }
    const u = out.filter((x, i) => x !== out[(i + 1) % out.length]);   /* doppelte Nachbarn weg */
    if (new Set(u).size >= 3) nf.push({ v: u, g: f.g | 0 });
  });
  m.p = P; m.f = nf;
  /* Flächen, die ganz auf der Schnittebene liegen, entfallen (die Spiegelung würde sie doppelt zeichnen) */
  m.f = m.f.filter((f) => !f.v.every((i) => Math.abs(m.p[i][0]) < EPS_X));
  aufraeumen(m); return m;
}
/* Gespiegeltes Halbnetz zum ganzen Netz aufklappen: Punkte auf der Mitte bleiben gemeinsam, alles andere wird gespiegelt (Umlaufrichtung umgedreht) */
export function aufklappen(m) {
  const n = m.p.length, map = new Array(n), P = m.p.map((q) => (Math.abs(q[0]) < EPS_X ? [0, q[1], q[2]] : q.slice()));
  for (let i = 0; i < n; i++) { if (Math.abs(P[i][0]) < EPS_X) map[i] = i; else { P.push([-P[i][0], P[i][1], P[i][2]]); map[i] = P.length - 1; } }
  const F = m.f.map((f) => ({ v: f.v.slice(), g: f.g | 0 }));
  m.f.forEach((f) => { if (f.v.every((i) => map[i] === i)) return; F.push({ v: f.v.map((i) => map[i]).reverse(), g: f.g | 0 }); });
  return { p: P, f: F };
}
/* Geschlossen = jede Kante hat genau zwei Flächen, die sie in entgegengesetzter Richtung durchlaufen */
export function geschlossen(m) {
  if (!m.f.length) return false; const dir = new Map();
  for (const f of m.f) for (let i = 0; i < f.v.length; i++) { const a = f.v[i], b = f.v[(i + 1) % f.v.length], k = a + ">" + b; if (dir.has(k)) return false; dir.set(k, 1); }
  for (const k of dir.keys()) { const [a, b] = k.split(">"); if (!dir.has(b + ">" + a)) return false; }
  return true;
}

/* ---------- Maße und Verschieben ---------- */
export function boundingBox(m) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  m.p.forEach((q) => { for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } });
  if (!m.p.length) return { lo: [0, 0, 0], hi: [0, 0, 0], c: [0, 0, 0], s: [0, 0, 0] };
  return { lo: lo, hi: hi, c: lo.map((v, k) => (v + hi[k]) / 2), s: lo.map((v, k) => hi[k] - v) };
}
/* Maße eines (evtl. gespiegelten) Objekts als ganze Form */
export function objektBox(o) { return boundingBox(o.mirror ? aufklappen(o.mesh) : o.mesh); }
export function runde(m) { m.p = m.p.map((q) => q.map(r4)); return m; }
/* Rotation eines Punktes um eine Achse durch c (Rodrigues) */
export function drehePunkt(p, c, a, ang) {
  const co = Math.cos(ang), si = Math.sin(ang), x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], d = (a[0] * x + a[1] * y + a[2] * z) * (1 - co);
  const kx = a[1] * z - a[2] * y, ky = a[2] * x - a[0] * z, kz = a[0] * y - a[1] * x;
  return [c[0] + x * co + kx * si + a[0] * d, c[1] + y * co + ky * si + a[1] * d, c[2] + z * co + kz * si + a[2] * d];
}
/* Kantenschleife (Alt+Klick): über Punkte mit genau 4 Kanten geradeaus weiter */
export function kantenSchleife(m, a, b) {
  const E = kantenMap(m), nb = new Map(); E.forEach((e) => { [e.a, e.b].forEach((x) => { if (!nb.has(x)) nb.set(x, []); }); nb.get(e.a).push(e.b); nb.get(e.b).push(e.a); });
  const out = new Set([ekey(a, b)]);
  const geh = (p, q) => {
    for (let n = 0; n < 500; n++) {
      const ns = nb.get(q); if (!ns || ns.length !== 4) return;
      const fe = new Set(E.get(ekey(p, q)).f), nx = ns.find((r) => r !== p && !E.get(ekey(q, r)).f.some((f) => fe.has(f))); if (nx == null) return;
      const k = ekey(q, nx); if (out.has(k)) return; out.add(k); p = q; q = nx;
    }
  };
  geh(a, b); geh(b, a); return out;
}
