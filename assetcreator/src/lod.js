// ===== lod.js · LOD-Export (neu gebaut v0.28): sauberes Low-Poly-Haus mit aufgemalter Fassade =====
// Bis v0.27 waren die LODs fünf ausgeschnittene Bilder mit Alpha und ein geratenes Dachnetz: Löcher an den Ecken, schwebende Kanten, verbeulte Dächer.
// Jetzt schreibt der Building Creator beim Bauen eine Hülle mit (meta.lod): jede Wand, jeder Giebel, jede Dachfläche als exakte Fläche, dazu Gauben, Schornsteine, Dachhaus, Vordächer als Kästen.
//   1. Jede Fläche bekommt ein eigenes Bild: orthografische Kamera genau davor, die nur eine dünne Scheibe um die Fläche sieht (so malt kein Nachbarflügel und kein Turm dazwischen).
//   2. Alle Bilder liegen in EINEM Atlas ohne Alpha (JPEG), kleine Teile haben nur eine Farbe (weißer Fleck im Atlas × Vertex-Farbe): 1 Netz, 1 Material, 1 Zeichenaufruf.
//   3. Zwei Stufen: LOD1 (nah, mit Gauben, Balkonen, Brüstungen, Vordächern) und LOD2 (fern, nur Hülle und große Aufbauten, Atlas höchstens 512 Pixel breit).
// Maße und Nullpunkt bleiben wie im Original, die Stufen passen also genau übereinander.
import * as THREE from "three";
import { applyBrickShader } from "ac/procedural.js";

const GLAS_DUNKEL = 0x222a34;   /* Innenraum hinter Glas, wenn nichts dahinter modelliert ist */
const BALKONE = 60;             /* ab so vielen Balkonen bleiben sie auch in LOD1 aufgemalt */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const einh = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function matVon(p, cache) {
  const alpha = p.alpha != null ? p.alpha : 1;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.rough != null ? Math.max(p.rough, 0.6) : 0.9, metalness: Math.min(p.metal || 0, 0.15), side: p.doubleSided ? THREE.DoubleSide : THREE.FrontSide, transparent: alpha < 1, opacity: alpha, depthWrite: alpha >= 1 });
  if (p.emissive) m.emissive = new THREE.Color().setRGB(...p.emissive.map((v) => Math.min(1, v)), THREE.LinearSRGBColorSpace);   /* leuchtende Fenster und Schilder mit aufmalen (seit v0.3) */
  if (p.proc && p.mesh.uv) applyBrickShader(m, p.proc);
  else if (p.tex && p.mesh.uv) {
    const tex = (c, srgb) => { if (cache.has(c)) return cache.get(c); const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = p.tex.wrap === "clamp" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; cache.set(c, t); return t; };
    if (p.tex.map) m.map = tex(p.tex.map, true);
    if (p.tex.normal) { m.normalMap = tex(p.tex.normal, false); const ns = p.tex.nscale || 1; m.normalScale = new THREE.Vector2(ns, -ns); }
  }
  return m;
}

/* Wandstücke derselben Fassade, die genau übereinander liegen (Wand + Brüstung), werden eins */
function wandVerbinden(L) {
  const W = L.filter((e) => e.k === "w").map((e) => Object.assign({}, e)), rest = L.filter((e) => e.k !== "w"), nah = (a, b) => Math.abs(a - b) < 0.02;
  for (let i = 0; i < W.length; i++) for (let j = 0; j < W.length; j++) {
    const a = W[i], b = W[j]; if (i === j || !a || !b) continue;
    if (nah(a.v1, b.v0) && nah(a.a, b.a) && nah(a.b, b.b) && nah(a.O[0], b.O[0]) && nah(a.O[2], b.O[2]) && dot(a.N, b.N) > 0.99) { a.v1 = b.v1; W[j] = null; j = -1; }
  }
  return W.filter(Boolean).concat(rest);
}

/* Flächen mit Bild und Flächen mit Farbe aus der Hülle. Kachel = { r, u, n (Bild-rechts, Bild-oben, Normale), x0, y0, w, h, lage, vor, hinter, bg } */
function flaechen(L, tief) {
  const T = [], F = [], G = [], teil = new Map();   /* F = { pts, n, k: Kachel }, G = { pts, n | ns, c } */
  const farbe = (pts, aus, c, nah) => { let n = einh(kreuz(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); if (dot(n, aus) < 0) { pts = pts.slice().reverse(); n = n.map((v) => -v); } G.push({ pts: pts, n: n, c: c, nah: nah }); };
  const bildF = (pts, aus, o) => {
    let n = einh(kreuz(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); if (dot(n, aus) < 0) { pts = pts.slice().reverse(); n = n.map((v) => -v); }
    const kn = o.proj === "top" ? [0, 1, 0] : n, r = Math.abs(kn[1]) > 0.999 ? [1, 0, 0] : einh(kreuz([0, 1, 0], kn)), u = kreuz(kn, r);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, l0 = Infinity, l1 = -Infinity;
    pts.forEach((q) => { const x = dot(q, r), y = dot(q, u), l = dot(q, kn); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); l0 = Math.min(l0, l); l1 = Math.max(l1, l); });
    if (o.same && teil.has(o.same)) { const k = teil.get(o.same); F.push({ pts: pts, n: n, k: k, r: r, u: u, dx: x0 - k.x0, dy: y0 - k.y0, nah: o.nah }); return; }   /* eigene Achsen (seit v0.3): dasselbe Bild auch für gedrehte Flächen, z. B. runde Türme */
    if (o.proj && teil.has("proj")) { const k = teil.get("proj"), a = k.x0 + k.w, b = k.y0 + k.h; k.x0 = Math.min(k.x0, x0); k.y0 = Math.min(k.y0, y0); k.w = Math.max(a, x1) - k.x0; k.h = Math.max(b, y1) - k.y0; k.l0 = Math.min(k.l0, l0); k.lage = Math.max(k.lage, l1); F.push({ pts: pts, n: n, k: k, dx: 0, dy: 0, nah: o.nah }); return; }
    const k = { r: r, u: u, n: kn, x0: x0, y0: y0, w: x1 - x0, h: y1 - y0, lage: l1, l0: l0, vor: o.vor, hinter: o.hinter, bg: o.bg, nah: o.nah }; T.push(k); if (o.same) teil.set(o.same, k); if (o.proj) teil.set("proj", k);
    F.push({ pts: pts, n: n, k: k, dx: 0, dy: 0, nah: o.nah });
  };
  const balk = L.filter((e) => e.balk).length > BALKONE;
  L.forEach((e) => {
    if (e.k === "w") {
      const P = (u, v) => [e.O[0] + e.U[0] * u, v, e.O[2] + e.U[2] * u];
      bildF([P(e.a, e.v0), P(e.b, e.v0), P(e.b, e.v1), P(e.a, e.v1)], e.N, { vor: 1.35, hinter: Math.max(1.7, tief + 0.6), bg: GLAS_DUNKEL });
    } else if (e.k === "p") {   /* Brüstung: Deckel und Innenseite */
      const P = (u, v, w) => [e.O[0] + e.U[0] * u + e.N[0] * w, v, e.O[2] + e.U[2] * u + e.N[2] * w], ni = e.N.map((v) => -v);
      farbe([P(e.a, e.v1, 0), P(e.b, e.v1, 0), P(e.b, e.v1, e.w), P(e.a, e.v1, e.w)], [0, 1, 0], e.c2, true); farbe([P(e.a, e.v0, e.w), P(e.b, e.v0, e.w), P(e.b, e.v1, e.w), P(e.a, e.v1, e.w)], ni, e.c, true);
    } else if (e.k === "f") {
      if (e.glatt) { farbe(e.pts, e.n, e.c, false); return; }
      const wand = e.wand;
      bildF(e.pts, e.n, { proj: e.proj, same: e.same, bg: e.c, vor: wand ? (e.nah0 || 1.35) : e.flach ? 1.7 : e.boden ? 0.6 : 0.35, hinter: wand ? (e.hin0 || 0.6) : 0.4 });
    } else if (e.k === "b") {
      if (e.balk && balk) return;
      const P = e.P, m = P.reduce((q, v) => [q[0] + v[0] / 8, q[1] + v[1] / 8, q[2] + v[2] / 8], [0, 0, 0]);
      [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]].forEach((q, i) => {
        const pts = q.map((k) => P[k]), c = pts.reduce((a, v) => [a[0] + v[0] / 4, a[1] + v[1] / 4, a[2] + v[2] / 4], [0, 0, 0]), aus = sub(c, m);
        if (i === 2 && (c[1] < 0.05 || !e.nah || e.vorn)) return;   /* Unterseite nur, wo man sie sieht (Balkon, Vordach) */
        if (i === 4 && (e.vorn || e.balk)) return;                  /* Rückseite an der Wand */
        if (i === 5 && e.vorn) { bildF(pts, aus, { same: e.vorn, bg: GLAS_DUNKEL, vor: 0.25, hinter: e.tief || 0.5, nah: true }); return; }
        farbe(pts, aus, i === 3 && e.c2 ? e.c2 : e.c, e.nah);
      });
    } else if (e.k === "c") {
      const n = e.n || 8, pt = (k, y, r) => [e.x + Math.cos(k / n * Math.PI * 2) * r, y, e.z + Math.sin(k / n * Math.PI * 2) * r], ny = (e.r0 - e.r1) / Math.max(0.01, e.y1 - e.y0), nr = (k) => einh([Math.cos(k / n * Math.PI * 2), ny, Math.sin(k / n * Math.PI * 2)]);
      for (let k = 0; k < n; k++) G.push({ pts: [pt(k + 1, e.y0, e.r0), pt(k, e.y0, e.r0), pt(k, e.y1, e.r1), pt(k + 1, e.y1, e.r1)], ns: [nr(k + 1), nr(k), nr(k), nr(k + 1)], c: e.c, nah: e.nah });
      if (e.r1 > 0.05) G.push({ pts: Array.from({ length: n }, (_, k) => pt(n - k, e.y1, e.r1)), n: [0, 1, 0], c: e.deckel || e.c, nah: e.nah });
    }
  });
  return { T: T.filter((k) => k.w > 0.01 && k.h > 0.01), F: F, G: G };
}

/* Kacheln in Reihen packen (hohe zuerst), Rand PAD Pixel um jede; Ecke oben links bleibt für den weißen Fleck frei */
function packen(T, ppm, pad, lim) {
  const px = T.map((k) => ({ k: k, w: Math.max(4, Math.round(k.w * ppm)), h: Math.max(4, Math.round(k.h * ppm)) })).sort((a, b) => b.h - a.h || b.w - a.w); let best = null;
  const minW = Math.max(...px.map((q) => q.w)) + 2 * pad;
  for (let W = 64; W <= lim; W *= 2) for (const f of [1, 1.25, 1.5, 1.75]) {
    const w = Math.round(W * f); if (w < minW || w > lim) continue;
    let x = 12, y = 0, rh = 12; const pos = px.map((q) => { const cw = q.w + 2 * pad, ch = q.h + 2 * pad; if (x + cw > w) { x = 0; y += rh; rh = 0; } const p = { x: x + pad, y: y + pad, w: q.w, h: q.h }; x += cw; rh = Math.max(rh, ch); return p; });
    const h = Math.ceil((y + rh) / 4) * 4; if (h > lim) continue; const wert = w * h * (1 + 0.15 * Math.abs(Math.log2(w / h))); if (!best || wert < best.wert) best = { wert: wert, w: w, h: h, pos: new Map(px.map((q, i) => [q.k, pos[i]])) };
  }
  return best;
}
/* Pixel je Meter so, dass alle Kacheln zusammen etwa „ziel“ Pixel belegen */
function passend(T, ziel, max, pad, lim) {
  const A = T.reduce((s, k) => s + k.w * k.h, 0); let ppm = Math.min(max, Math.sqrt(ziel / Math.max(1, A)));
  for (let i = 0; i < 40; i++) { const l = packen(T, ppm, pad, lim); if (l) return Object.assign(l, { ppm: ppm }); ppm *= 0.93; }
  return null;
}

function netz(Fl, lay, nahe, name, canvas) {
  const pos = [], nor = [], uv = [], col = [], idx = [], wu = 5 / lay.w, wv = 5 / lay.h;
  const dreiecke = (n, b) => { for (let k = 1; k + 1 < n; k++) idx.push(b, b + k, b + k + 1); };
  Fl.F.forEach((f) => {
    if (f.nah && !nahe) return; const k = f.k, q = lay.pos.get(k); if (!q) return; const b = pos.length / 3;
    f.pts.forEach((p) => {
      const x = (dot(p, f.r || k.r) - f.dx - k.x0) / k.w, y = (dot(p, f.u || k.u) - f.dy - k.y0) / k.h;
      pos.push(p[0], p[1], p[2]); nor.push(f.n[0], f.n[1], f.n[2]); col.push(1, 1, 1); uv.push((q.x + 0.5 + x * (q.w - 1)) / lay.w, (q.y + 0.5 + (1 - y) * (q.h - 1)) / lay.h);
    });
    dreiecke(f.pts.length, b);
  });
  Fl.G.forEach((g) => {
    if (g.nah && !nahe) return; const b = pos.length / 3;
    g.pts.forEach((p, i) => { const n = g.ns ? g.ns[i] : g.n; pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(Math.min(1, g.c[0]), Math.min(1, g.c[1]), Math.min(1, g.c[2])); uv.push(wu, wv); });
    dreiecke(g.pts.length, b);
  });
  return { name: name, mesh: { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), uv: new Float32Array(uv), idx: new Uint32Array(idx) }, rough: 0.95, metal: 0, doubleSided: true, tex: { map: canvas, wrap: "clamp" } };
}

/* parts = fertige Teile des Editors, lod = meta.lod. Ergebnis: { stufen: [{ parts, tris, atlas }, …] } (LOD1, LOD2) oder null */
export async function baueLOD(parts, lod, o) {
  o = o || {}; const used = parts.filter((p) => p.mesh && p.mesh.idx.length > 0); if (!used.length || !lod || !lod.L || !lod.L.length) return null;
  const L = wandVerbinden(lod.L), Fl = flaechen(L, lod.tief || 0.1), name = o.name || "Gebaeude"; if (!Fl.T.length) return null;
  const l1 = passend(Fl.T, o.ziel || 900000, 26, 4, 2048), T2 = Fl.T.filter((k) => !k.nah), l2 = passend(T2, 110000, 10, 2, 512); if (!l1 || !l2) return null;
  /* Szene mit dem fertigen Haus; Licht gleichmäßig, leicht von oben links, ohne Schatten – im Spiel kommt das echte Licht dazu */
  const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false, preserveDrawingBuffer: true }), cache = new Map(), mats = [], geos = [], sc = new THREE.Scene();
  try {
    R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace;
    used.forEach((p) => {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p.mesh.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(p.mesh.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(p.mesh.col || new Float32Array(p.mesh.pos.length).fill(1), 3)); if (p.mesh.uv) g.setAttribute("uv", new THREE.BufferAttribute(p.mesh.uv, 2)); g.setIndex(new THREE.BufferAttribute(p.mesh.idx, 1));
      const m = matVon(p, cache); geos.push(g); mats.push(m); sc.add(new THREE.Mesh(g, m));
    });
    sc.add(new THREE.AmbientLight(0xffffff, 2.05)); const S = new THREE.DirectionalLight(0xffffff, 1.35); sc.add(S, S.target);
    const atlas = document.createElement("canvas"); atlas.width = l1.w; atlas.height = l1.h; const c1 = atlas.getContext("2d"), a2 = document.createElement("canvas"); a2.width = l2.w; a2.height = l2.h; const c2 = a2.getContext("2d");
    [[c1, l1], [c2, l2]].forEach(([c, l]) => { c.fillStyle = "#8a8680"; c.fillRect(0, 0, l.w, l.h); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; });
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), v = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    /* Bild samt Rand setzen: erst die Kanten nach außen gezogen, dann das Bild selbst */
    const setze = (c, src, q, pad) => { const w = src.width, h = src.height, e = Math.max(1, Math.round(w / q.w)), f = Math.max(1, Math.round(h / q.h)); c.drawImage(src, 0, 0, w, h, q.x - pad, q.y - pad, q.w + 2 * pad, q.h + 2 * pad); c.drawImage(src, 0, 0, w, f, q.x, q.y - pad, q.w, pad); c.drawImage(src, 0, h - f, w, f, q.x, q.y + q.h, q.w, pad); c.drawImage(src, 0, 0, e, h, q.x - pad, q.y, pad, q.h); c.drawImage(src, w - e, 0, e, h, q.x + q.w, q.y, pad, q.h); c.drawImage(src, 0, 0, w, h, q.x, q.y, q.w, q.h); };
    for (const k of Fl.T) {
      const q = l1.pos.get(k), ss = Math.max(1, Math.min(3, Math.floor(4096 / Math.max(q.w, q.h)))), n = v(k.n), u = v(k.u), r = v(k.r);
      R.setSize(q.w * ss, q.h * ss, false); if (typeof k.bg === "number") R.setClearColor(k.bg, 1); else R.setClearColor(new THREE.Color(Math.min(1, k.bg[0]), Math.min(1, k.bg[1]), Math.min(1, k.bg[2])), 1);
      const m = r.clone().multiplyScalar(k.x0 + k.w / 2).addScaledVector(u, k.y0 + k.h / 2).addScaledVector(n, k.lage);
      cam.left = -k.w / 2; cam.right = k.w / 2; cam.top = k.h / 2; cam.bottom = -k.h / 2; cam.near = 0; cam.far = k.vor + (k.lage - k.l0) + k.hinter; cam.position.copy(m).addScaledVector(n, k.vor); cam.up.copy(u); cam.lookAt(m); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      S.position.copy(m).addScaledVector(n, 10).addScaledVector(u, 6).addScaledVector(r, -4); S.target.position.copy(m); S.target.updateMatrixWorld(); S.updateMatrixWorld();
      R.render(sc, cam);
      /* in Hälften verkleinern, damit feine Fugen nicht flimmern */
      let src = R.domElement; const kl = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); return c; };
      src = kl(q.w, q.h); setze(c1, src, q, 4);
      const q2 = l2.pos.get(k); if (q2) { while (src.width > q2.w * 2 && src.height > q2.h * 2) src = kl(src.width >> 1, src.height >> 1); setze(c2, src, q2, 2); }
    }
    [c1, c2].forEach((c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 11, 11); });
    const st = (nahe, l, cv, nm) => { const p = netz(Fl, l, nahe, name + nm, cv); return { parts: [p], tris: p.mesh.idx.length / 3, atlas: [l.w, l.h], ppm: l.ppm }; };
    return { stufen: [st(true, l1, atlas, "_LOD1"), st(false, l2, a2, "_LOD2")] };
  } finally {
    geos.forEach((g) => g.dispose()); cache.forEach((t) => t.dispose()); mats.forEach((m) => m.dispose()); R.dispose(); try { R.forceContextLoss(); } catch (e) { /* egal */ }
  }
}
