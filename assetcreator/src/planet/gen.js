// ===== planet/gen.js · Planet Creator: Oberfläche aus Ebenen und Modifiern, Wolken, Atmosphäre, Korona, Ringe (seit v0.23) =====
// Aufbau: Kugel aus Dreiecken (Icosaeder, gleichmäßig unterteilt) → je Punkt Ebenen mischen (Breitengrad, wellige Grenzen) →
// je Ebene bis zu 3 Modifier (Rauschen, Fraktal-Gebirge, Voronoi, Krater, Wellen, Ziegel, Verzerren) zu einer Höhenkarte →
// Wasserstand und Farbverlauf (Color Ramp) → Vertex-Farben. Die Höhenkarte kann die Kugel wirklich verformen (Relief) oder nur schattieren (Bump).
import { hex2lin, clamp } from "ac/core.js";
import { ICO_V, ICO_F, V } from "ac/mesh.js";
import { makeNoise, smooth } from "ac/planet/noise.js";

/* Detailstufen des Exports: Unterteilung je Kante des Icosaeders → 20·n² Dreiecke */
export const DETAIL_N = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];
export const QUICK_N = 24;
export const MAX_FLAT_N = 48;
export const MAXL = 8, MAXR = 6;

/* ---------- Kugelnetz ---------- */
const sphCache = new Map();
export function geoSphere(n) {
  if (sphCache.has(n)) return sphCache.get(n);
  const map = new Map(), pos = [], idx = [];
  const vid = (x, y, z) => {
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const k = Math.round((x + 1) * 32767) * 17179869184 + Math.round((y + 1) * 32767) * 131072 + Math.round((z + 1) * 32767);
    let i = map.get(k); if (i === undefined) { i = pos.length / 3; pos.push(x, y, z); map.set(k, i); } return i;
  };
  const uv = ICO_V.map((a) => V.norm(a));
  const g = []; for (let i = 0; i <= n; i++) g.push(new Int32Array(n + 1 - i));
  ICO_F.forEach((f) => {
    const A = uv[f[0]], B = uv[f[1]], C = uv[f[2]];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const w0 = (n - i - j) / n, w1 = i / n, w2 = j / n;
      g[i][j] = vid(A[0] * w0 + B[0] * w1 + C[0] * w2, A[1] * w0 + B[1] * w1 + C[1] * w2, A[2] * w0 + B[2] * w1 + C[2] * w2);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      idx.push(g[i][j], g[i + 1][j], g[i][j + 1]);
      if (i + j < n - 1) idx.push(g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]);
    }
  });
  const d = { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
  if (sphCache.size > 3) sphCache.delete(sphCache.keys().next().value);
  sphCache.set(n, d); return d;
}

/* ---------- Ebenen und Modifier ---------- */
function stopsOf(P, i, pre) {
  const s = [];
  for (let k = 0; k < 5; k++) s.push({ p: P[pre + "p" + k] / 100, c: hex2lin(P[pre + "c" + k]) });
  s.sort((a, b) => a.p - b.p); return s;
}
function ramp(L, t, out) {
  const s = L.stops; t = clamp(t, 0, 1);
  if (t <= s[0].p) { out[0] = s[0].c[0]; out[1] = s[0].c[1]; out[2] = s[0].c[2]; return; }
  for (let k = 1; k < s.length; k++) {
    if (t <= s[k].p || k === s.length - 1) {
      const a = s[k - 1], b = s[k]; let u = b.p > a.p ? (t - a.p) / (b.p - a.p) : 1; u = clamp(u, 0, 1);
      if (L.ramp === "const") u = 0; else if (L.ramp === "ease") u = u * u * (3 - 2 * u);
      out[0] = a.c[0] + (b.c[0] - a.c[0]) * u; out[1] = a.c[1] + (b.c[1] - a.c[1]) * u; out[2] = a.c[2] + (b.c[2] - a.c[2]) * u; return;
    }
  }
}

/* Eine Textur-Funktion (0 … 1) an einem Punkt. x,y,z: Punkt mal Größe, u: Einheitsvektor (für Pole und Ziegel) */
function tex(N, m, x, y, z, ux, uy, uz) {
  const t = m.t, d = m.d, o = m.o;
  if (d > 0 && t !== "brick" && t !== "waveY" && t !== "waveX" && t !== "waveZ" && t !== "waveD") {   /* Verzerrung: Koordinaten mit Rauschen verschieben (wie bei Blenders Noise Texture) */
    const k = d * 0.02;
    x += k * N.n3(x * 0.5 + 11.3, y * 0.5 + 5.1, z * 0.5 + 7.7); y += k * N.n3(x * 0.5 + 3.7, y * 0.5 + 17.9, z * 0.5 + 1.3); z += k * N.n3(x * 0.5 + 8.1, y * 0.5 + 2.9, z * 0.5 + 13.7);
  }
  switch (t) {
    case "noise": return N.fbm(x, y, z, o, 0.5, 0);
    case "ridged": return N.fbm(x, y, z, o, 0.5, 1);
    case "billow": return N.fbm(x, y, z, o, 0.55, 2);
    case "vcell": case "vdist": case "vedge": case "crater": {
      let sum = 0, nrm = 0, a = 1, f = 1;
      for (let i = 0; i < o; i++) {
        const vo = N.voronoi(x * f + i * 5.7, y * f + i * 2.3, z * f + i * 9.1); let v;
        if (t === "vcell") v = vo.id;
        else if (t === "vdist") v = 1 - Math.min(1, vo.f1 * 1.25);
        else if (t === "vedge") v = 1 - smooth(0, 0.14, vo.f2 - vo.f1);
        else {
          v = 0.5;
          if (vo.id > 0.35) {
            const R = 0.26 + 0.42 * vo.r, p = vo.f1 / R;
            if (p < 1) v = 0.5 - 0.5 * (1 - p * p) * 0.85 + Math.exp(-((p - 1) * (p - 1)) / 0.03) * 0.3; else v = 0.5 + Math.exp(-((p - 1) * (p - 1)) / 0.03) * 0.3 * (p < 1.5 ? 1 : 0);
          }
          sum += (v - 0.5) * a; nrm += a; a *= 0.6; f *= 2.1; continue;
        }
        sum += v * a; nrm += a; a *= 0.5; f *= 2.1;
      }
      return t === "crater" ? clamp(0.5 + sum * 1.1, 0, 1) : clamp(sum / (nrm || 1), 0, 1);
    }
    case "waveY": case "waveX": case "waveZ": case "waveD": {
      const c = t === "waveY" ? y : t === "waveX" ? x : t === "waveZ" ? z : (x + y + z) * 0.577;
      const w = d > 0 ? (d / 100) * 3 * (N.fbm(x * 0.4 + 9.1, y * 0.4 + 3.3, z * 0.4 + 1.7, o, 0.55, 0) - 0.5) * 2 : 0;
      return 0.5 + 0.5 * Math.sin(6.2831853 * (c * 0.5 + w));
    }
    case "brick": {
      const R = Math.max(2, Math.round(m.s)), lat = Math.asin(clamp(uy, -1, 1)), fr = (lat / Math.PI + 0.5) * R, row = Math.min(R - 1, Math.floor(fr)), rf = fr - row;
      const latC = ((row + 0.5) / R - 0.5) * Math.PI, cols = Math.max(3, Math.round(2 * R * Math.cos(latC)));
      let lon = Math.atan2(uz, ux) / 6.2831853 + 0.5 + (row & 1 ? 0.5 / cols : 0); lon -= Math.floor(lon);
      const cf = lon * cols, col = Math.floor(cf), cr = cf - col, w = 0.03 + d / 100 * 0.22;
      if (rf < w || cr < w * 0.6 * R / Math.max(3, cols / 2)) return 0;
      return 0.4 + 0.6 * N.hs(row, col, 3, 7);
    }
    case "pole": return Math.pow(Math.abs(uy), Math.max(0.1, m.s * 0.35));
  }
  return 0.5;
}
const BL = { mix: 0, add: 1, sub: 2, mul: 3, max: 4, min: 5 };
function mixv(h, v, b, a) {
  switch (b) {
    case 1: return h + (v - 0.5) * a;
    case 2: return h - (v - 0.5) * a;
    case 3: return h * (1 - a + a * v);
    case 4: return h + (Math.max(h, v) - h) * a;
    case 5: return h + (Math.min(h, v) - h) * a;
  }
  return h + (v - h) * a;
}

const offOf = (a, m) => ((Math.imul(a | 0, m | 0) >>> 0) % 2000) / 20 - 50;
/* ---------- Planet: Funktion „Punkt → Farbe, Höhe, Wasser“ ---------- */
export function makeSurface(P) {
  const N = makeNoise(P.seed | 0), nl = Math.max(1, Math.min(MAXL, P.nl | 0)), layers = [];
  let sumW = 0; for (let i = 0; i < nl; i++) sumW += Math.max(0.5, P["l" + i + "_w"]);
  let acc = 0;
  for (let i = 0; i < nl; i++) {
    const pre = "l" + i + "_", w = Math.max(0.5, P[pre + "w"]); acc += w / sumW;
    const L = {
      bnd: acc, wob: P[pre + "wob"] / 100, wf: P[pre + "wf"], soft: Math.max(0.0006, P[pre + "soft"] / 100 * 0.5), scale: P[pre + "scale"],
      sea: P[pre + "sea"] / 100, deep: hex2lin(P[pre + "deep"]), shal: hex2lin(P[pre + "shal"]), con: P[pre + "con"], bias: P[pre + "bias"] / 100,
      ramp: P[pre + "ramp"], stops: stopsOf(P, i, pre), mods: [],
      ox: offOf(P.seed * 7 + i * 131 + P[pre + "off"] * 17, 2654435761), oy: offOf(P.seed * 13 + i * 71 + P[pre + "off"] * 29, 2246822519), oz: offOf(P.seed * 19 + i * 53 + P[pre + "off"] * 43, 3266489917)
    };
    for (let j = 0; j < 3; j++) {
      const t = P[pre + "m" + j + "t"]; if (t === "none") continue;
      L.mods.push({ t: t, b: BL[P[pre + "m" + j + "b"]] || 0, bn: P[pre + "m" + j + "b"], a: P[pre + "m" + j + "a"] / 100, s: P[pre + "m" + j + "s"], d: P[pre + "m" + j + "d"], o: Math.round(P[pre + "m" + j + "o"]) });
    }
    layers.push(L);
  }
  const tilt = (P.tilt || 0) * Math.PI / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
  const pole = P.pole / 100, poleC = hex2lin(P.poleC), poleN = P.poleN / 100;
  const tmp = [0, 0, 0], wts = new Float64Array(nl), as = new Float64Array(nl);

  /* Höhenwert 0 … 1 einer Ebene an einem Punkt */
  function layerH(L, x, y, z) {
    let qx = x * L.scale + L.ox, qy = y * L.scale + L.oy, qz = z * L.scale + L.oz, h = 0.5;
    for (let k = 0; k < L.mods.length; k++) {
      const m = L.mods[k];
      if (m.t === "warp") {   /* Verzerren: verschiebt die Koordinaten für alle folgenden Modifier */
        const sx = qx * m.s, sy = qy * m.s, sz = qz * m.s, a = m.a * 0.9;
        qx += a * (N.fbm(sx, sy, sz, m.o, 0.5, 0) - 0.5) * 2; qy += a * (N.fbm(sx + 31.4, sy + 7.7, sz + 19.1, m.o, 0.5, 0) - 0.5) * 2; qz += a * (N.fbm(sx + 5.3, sy + 41.2, sz + 23.9, m.o, 0.5, 0) - 0.5) * 2;
        continue;
      }
      const v = tex(N, m, qx * m.s, qy * m.s, qz * m.s, x, y, z);
      h = mixv(h, v, m.b, m.a);
    }
    return clamp((h - 0.5) * L.con + 0.5 + L.bias, 0, 1);
  }
  /* Gewichte der Ebenen am Breitengrad (mit welligen, weichen Grenzen) */
  function weights(x, y, z) {
    if (nl === 1) { wts[0] = 1; return; }
    const t = Math.acos(clamp(y, -1, 1)) / Math.PI;
    for (let k = 0; k < nl - 1; k++) {
      const L1 = layers[k + 1]; let b = layers[k].bnd;
      if (L1.wob > 0) b += (N.fbm(x * L1.wf + k * 5.3 + 2.1, y * L1.wf + k * 3.1, z * L1.wf + k * 7.7, 3, 0.5, 0) - 0.5) * 2 * L1.wob;
      const s = L1.soft; as[k] = t <= b - s ? 0 : t >= b + s ? 1 : smooth(b - s, b + s, t);
    }
    let pr = 1;
    for (let i = 0; i < nl; i++) { const a = i < nl - 1 ? as[i] : 0; wts[i] = pr * (1 - a); pr *= i < nl - 1 ? as[i] : 1; }
  }
  /* Relief-Wert −1 … 1 (Wasser = 0) einer Ebene */
  function relOf(L, hh) { return L.sea > 0 ? (hh < L.sea ? 0 : (hh - L.sea) / (1 - L.sea)) : (hh - 0.5) * 2; }
  const o = { r: 0, g: 0, b: 0, rel: 0, water: 0, ice: 0 };
  /* Punkt (Weltkoordinaten, Einheitskugel) → o. full = false: nur Relief */
  function sample(wx, wy, wz, full) {
    const x = wx * ct + wy * st, y = -wx * st + wy * ct, z = wz;   /* Achsneigung */
    weights(x, y, z);
    let r = 0, g = 0, b = 0, rel = 0, wat = 0, sw = 0;
    for (let i = 0; i < nl; i++) {
      const w = wts[i]; if (w < 0.003) continue; sw += w;
      const L = layers[i], hh = layerH(L, x, y, z), isW = L.sea > 0 && hh < L.sea;
      rel += w * relOf(L, hh);
      if (!full) continue;
      if (isW) { const u = Math.pow(smooth(0, 1, hh / L.sea), 1.6); r += w * (L.deep[0] + (L.shal[0] - L.deep[0]) * u); g += w * (L.deep[1] + (L.shal[1] - L.deep[1]) * u); b += w * (L.deep[2] + (L.shal[2] - L.deep[2]) * u); wat += w; }
      else { ramp(L, L.sea > 0 ? (hh - L.sea) / (1 - L.sea) : hh, tmp); r += w * tmp[0]; g += w * tmp[1]; b += w * tmp[2]; }
    }
    if (sw > 0 && sw !== 1) { r /= sw; g /= sw; b /= sw; rel /= sw; wat /= sw; }
    let ice = 0;
    if (pole > 0) {
      const thr = 1 - pole * 0.55, ay = Math.abs(y) + poleN * 0.25 * (N.fbm(x * 3.1 + 40, y * 3.1, z * 3.1, 4, 0.5, 0) - 0.5) * 2;
      ice = smooth(thr - 0.03, thr + 0.03, ay);
      if (ice > 0) { rel = rel * (1 - ice) + ice * 0.05; if (full) { r += (poleC[0] - r) * ice; g += (poleC[1] - g) * ice; b += (poleC[2] - b) * ice; wat *= 1 - ice; } }
    }
    o.r = r; o.g = g; o.b = b; o.rel = rel; o.water = wat > 0.5 ? 1 : 0; o.ice = ice; return o;
  }
  function weightsAt(wx, wy, wz) { weights(wx * ct + wy * st, -wx * st + wy * ct, wz); return wts; }
  return { sample: sample, o: o, weightsAt: weightsAt };
}

/* ---------- Netz-Helfer ---------- */
function vertexNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { n[q] += nx; n[q + 1] += ny; n[q + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
/* Teilnetz: nur die Dreiecke, für die keep(tri) wahr ist (Eckpunkte werden neu nummeriert) */
function subMesh(m, keep, withA) {
  const map = new Int32Array(m.pos.length / 3).fill(-1), ids = [], idx = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    if (!keep(t / 3)) continue;
    for (let k = 0; k < 3; k++) { const v = m.idx[t + k]; if (map[v] < 0) { map[v] = ids.length; ids.push(v); } idx.push(map[v]); }
  }
  if (!idx.length) return null;
  const cn = withA ? 4 : 3, pos = new Float32Array(ids.length * 3), nor = new Float32Array(ids.length * 3), col = new Float32Array(ids.length * cn);
  ids.forEach((v, i) => { pos[i * 3] = m.pos[v * 3]; pos[i * 3 + 1] = m.pos[v * 3 + 1]; pos[i * 3 + 2] = m.pos[v * 3 + 2]; nor[i * 3] = m.nor[v * 3]; nor[i * 3 + 1] = m.nor[v * 3 + 1]; nor[i * 3 + 2] = m.nor[v * 3 + 2]; for (let k = 0; k < cn; k++) col[i * cn + k] = m.col[v * cn + k]; });
  return { pos: pos, nor: nor, col: col, idx: new Uint32Array(idx) };
}

/* ---------- Planet erzeugen ---------- */
export function generate(P, opt) {
  opt = opt || {};
  const quick = !!opt.quick, nFull = DETAIL_N[clamp(Math.round(P.detail) - 1, 0, 9)], flat = !!P.flat;
  let n = quick ? Math.min(nFull, QUICK_N) : nFull; if (flat) n = Math.min(n, MAX_FLAT_N);
  const R = P.radius, parts = [], surf = makeSurface(P), s = surf.o;
  const sph = geoSphere(n), nv = sph.pos.length / 3, relief = P.relief / 100, bump = P.bump / 100;
  const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), wf = new Uint8Array(nv), rels = new Float32Array(nv);
  const e = Math.max(0.004, 0.9 / n);
  for (let i = 0; i < nv; i++) {
    const x = sph.pos[i * 3], y = sph.pos[i * 3 + 1], z = sph.pos[i * 3 + 2];
    surf.sample(x, y, z, true);
    col[i * 3] = s.r; col[i * 3 + 1] = s.g; col[i * 3 + 2] = s.b; wf[i] = s.water; rels[i] = s.rel;
    const rr = R * (1 + relief * (s.water ? 0 : s.rel));
    pos[i * 3] = x * rr; pos[i * 3 + 1] = y * rr; pos[i * 3 + 2] = z * rr;
  }
  let nor;
  if (relief > 0.0005) nor = vertexNormals(pos, sph.idx); else { nor = new Float32Array(sph.pos); }
  if (bump > 0.001) {   /* Schein-Relief: Normalen mit dem Gefälle der Höhenkarte kippen (die Kugel bleibt glatt) */
    const k = bump * 0.35 / e * (relief > 0.0005 ? 0.5 : 1);
    for (let i = 0; i < nv; i++) {
      if (wf[i]) continue;
      const x = sph.pos[i * 3], y = sph.pos[i * 3 + 1], z = sph.pos[i * 3 + 2];
      const t1x = -z, t1y = 0, t1z = x, l1 = Math.hypot(t1x, t1z); let ax, ay, az;
      if (l1 < 1e-4) { ax = 1; ay = 0; az = 0; } else { ax = t1x / l1; ay = 0; az = t1z / l1; }
      const bx = y * az - z * ay, by = z * ax - x * az, bz = x * ay - y * ax;
      const r0 = rels[i];
      const g1 = (surf.sample(x + ax * e, y + ay * e, z + az * e, false).rel - r0) / e, g2 = (surf.sample(x + bx * e, y + by * e, z + bz * e, false).rel - r0) / e;
      let nx = nor[i * 3] - k * 0.03 * (g1 * ax + g2 * bx), ny = nor[i * 3 + 1] - k * 0.03 * (g1 * ay + g2 * by), nz = nor[i * 3 + 2] - k * 0.03 * (g1 * az + g2 * bz);
      const l = Math.hypot(nx, ny, nz) || 1; nor[i * 3] = nx / l; nor[i * 3 + 1] = ny / l; nor[i * 3 + 2] = nz / l;
    }
  }
  let tris = 0, base = { pos: pos, nor: nor, col: col, idx: sph.idx };
  if (flat) {   /* Low-Poly-Look: jedes Dreieck bekommt eine Farbe und eine Normale */
    const F = sph.idx.length / 3, p2 = new Float32Array(F * 9), n2 = new Float32Array(F * 9), c2 = new Float32Array(F * 9), i2 = new Uint32Array(F * 3), w2 = new Uint8Array(F);
    for (let t = 0; t < F; t++) {
      const a = sph.idx[t * 3], b = sph.idx[t * 3 + 1], c = sph.idx[t * 3 + 2], vs = [a, b, c];
      const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const cr = (col[a * 3] + col[b * 3] + col[c * 3]) / 3, cg = (col[a * 3 + 1] + col[b * 3 + 1] + col[c * 3 + 1]) / 3, cb = (col[a * 3 + 2] + col[b * 3 + 2] + col[c * 3 + 2]) / 3;
      for (let k = 0; k < 3; k++) { const v = vs[k], o = (t * 3 + k) * 3; p2[o] = pos[v * 3]; p2[o + 1] = pos[v * 3 + 1]; p2[o + 2] = pos[v * 3 + 2]; n2[o] = nx; n2[o + 1] = ny; n2[o + 2] = nz; c2[o] = cr; c2[o + 1] = cg; c2[o + 2] = cb; i2[t * 3 + k] = t * 3 + k; }
      w2[t] = wf[a] + wf[b] + wf[c] >= 2 ? 1 : 0;
    }
    base = { pos: p2, nor: n2, col: c2, idx: i2 }; var triWater = (t) => w2[t] === 1;
  } else { var triWater = (t) => wf[sph.idx[t * 3]] + wf[sph.idx[t * 3 + 1]] + wf[sph.idx[t * 3 + 2]] >= 2; }
  const unlit = !!P.unlit;
  const land = subMesh(base, (t) => !triWater(t)), sea = subMesh(base, (t) => triWater(t));
  if (land) { parts.push({ name: "Planet_Land", mesh: land, rough: P.rough, metal: P.metal, unlit: unlit }); tris += land.idx.length / 3; }
  if (sea) { parts.push({ name: "Planet_Wasser", mesh: sea, rough: P.wrough, metal: P.wmetal, unlit: unlit }); tris += sea.idx.length / 3; }

  /* Wolken: durchsichtige Hülle, Deckkraft je Punkt aus Rauschen */
  if (P.cloud > 0) {
    const N = makeNoise(P.seed * 3 + 11), nc = quick ? 16 : Math.max(16, Math.min(64, Math.round(n * 0.7))), cs = geoSphere(nc), m = cs.pos.length / 3, cc = hex2lin(P.cloudC), rc = R * (1 + P.cloudH / 100);
    const cp = new Float32Array(m * 3), cn = new Float32Array(m * 3), ccol = new Float32Array(m * 4), cov = P.cloud / 100, sw = P.cloudSwirl / 100, sc = P.cloudScale, so = Math.max(0.05, 0.5 - 0.45 * P.cloudSoft / 100);
    for (let i = 0; i < m; i++) {
      let x = cs.pos[i * 3], y = cs.pos[i * 3 + 1], z = cs.pos[i * 3 + 2];
      cp[i * 3] = x * rc; cp[i * 3 + 1] = y * rc; cp[i * 3 + 2] = z * rc; cn[i * 3] = x; cn[i * 3 + 1] = y; cn[i * 3 + 2] = z;
      let qx = x * sc, qy = y * sc, qz = z * sc;
      if (sw > 0) { qx += sw * 1.3 * (N.fbm(qx * 0.6 + 4, qy * 0.6, qz * 0.6, 3, 0.5, 0) - 0.5); qy += sw * 1.3 * (N.fbm(qx * 0.6 + 14, qy * 0.6 + 6, qz * 0.6, 3, 0.5, 0) - 0.5); qz += sw * 1.3 * (N.fbm(qx * 0.6, qy * 0.6 + 9, qz * 0.6 + 21, 3, 0.5, 0) - 0.5); }
      const v = N.fbm(qx, qy, qz, Math.round(P.cloudDet), 0.55, 2), a = smooth(1 - cov - so, 1 - cov + so, v) * P.cloudA / 100, sh = 0.92 + 0.08 * smooth(0.3, 0.9, v);
      ccol[i * 4] = cc[0] * sh; ccol[i * 4 + 1] = cc[1] * sh; ccol[i * 4 + 2] = cc[2] * sh; ccol[i * 4 + 3] = a;
    }
    parts.push({ name: "Wolken", mesh: { pos: cp, nor: cn, col: ccol, colA: true, idx: cs.idx }, rough: 1, metal: 0, vtxAlpha: true, unlit: unlit }); tris += cs.idx.length / 3;
  }
  /* Atmosphäre: eine Hülle, leicht durchsichtig */
  const shell = (name, rad, color, alpha, un, nn) => {
    const g = geoSphere(quick ? 12 : Math.max(8, Math.min(nn || 24, Math.round(n * 0.75)))), m = g.pos.length / 3, sp = new Float32Array(m * 3), c = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) { sp[i * 3] = g.pos[i * 3] * rad; sp[i * 3 + 1] = g.pos[i * 3 + 1] * rad; sp[i * 3 + 2] = g.pos[i * 3 + 2] * rad; c[i * 3] = color[0]; c[i * 3 + 1] = color[1]; c[i * 3 + 2] = color[2]; }
    parts.push({ name: name, mesh: { pos: sp, nor: new Float32Array(g.pos), col: c, idx: g.idx }, rough: 1, metal: 0, alpha: alpha, unlit: !!un }); tris += g.idx.length / 3;
  };
  if (P.atm > 0 && !unlit) shell("Atmosphaere", R * (1 + P.atmH / 100), hex2lin(P.atmC), clamp(P.atm / 100, 0.02, 0.95), false);
  if (unlit && P.corona > 0) {   /* Korona: viele durchsichtige Hüllen, die nach außen weich verblassen */
    const cc = hex2lin(P.coronaC), k = P.corona / 100, reach = 0.08 + 0.7 * P.coronaS / 100, K = quick ? 4 : 7;
    for (let q = 1; q <= K; q++) { const t = q / K; shell("Korona_" + q, R * (1 + reach * Math.pow(t, 1.25)), cc, clamp(0.3 * k * Math.pow(1 - t * 0.92, 1.8) * (K === 7 ? 1 : 1.7), 0.01, 0.9), true, 20); }
  }
  /* Ringe */
  const nr = Math.max(0, Math.min(MAXR, P.nr | 0));
  for (let i = 0; i < nr; i++) tris += ring(parts, P, i, R, quick);
  return { parts: parts, meta: { info: flat && n < nFull && !quick ? "Low-Poly auf " + n + " begrenzt (max. " + (20 * n * n).toLocaleString("de-DE") + " Dreiecke)" : "" } };
}

/* Ring: ebene Scheibe mit Bändern, Lücken und weichen Rändern (Farbe und Deckkraft je Punkt) */
function ring(parts, P, i, R, quick) {
  const pre = "r" + i + "_", N = makeNoise(P.seed * 5 + i * 101 + 7), c1 = hex2lin(P[pre + "c1"]), c2 = hex2lin(P[pre + "c2"]);
  const detail = clamp(Math.round(P.detail), 1, 10), RS = quick ? 48 : Math.min(40 * detail, Math.max(48, Math.round(P[pre + "bands"] * 6))), AS = quick ? 48 : 64 + 8 * detail;
  const rin = P[pre + "in"], rout = Math.max(rin + 0.02, P[pre + "out"]), bands = P[pre + "bands"], con = P[pre + "con"], op = P[pre + "op"] / 100, fade = Math.max(0.001, P[pre + "fade"] / 100 * 0.5), gaps = Math.round(P[pre + "gaps"]), gw = P[pre + "gapw"] / 100;
  const gp = []; for (let g = 0; g < gaps; g++) gp.push([0.08 + 0.84 * N.hs(g, 1, 2, 3), (0.2 + 0.8 * N.hs(g, 4, 5, 6)) * gw * 0.18]);
  const nv = (RS + 1) * (AS + 1), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 4), idx = new Uint32Array(RS * AS * 6);
  /* Lage: Normale entlang der gewählten Achse, dann neigen und drehen */
  const ax = P[pre + "axis"], A = ax === "x" ? [1, 0, 0] : ax === "z" ? [0, 0, 1] : [0, 1, 0], perp = ax === "x" ? [0, 0, 1] : [1, 0, 0], tilt = P[pre + "tilt"] * Math.PI / 180, turn = P[pre + "turn"] * Math.PI / 180;
  const place = (v) => {   /* v liegt in der Ebene mit Normale +Y */
    if (ax === "x") v = V.rot(v, [0, 0, 1], -Math.PI / 2); else if (ax === "z") v = V.rot(v, [1, 0, 0], Math.PI / 2);
    v = V.rot(v, perp, tilt); return V.rot(v, A, turn);
  };
  const nrm = place([0, 1, 0]);
  for (let a = 0; a <= AS; a++) {
    const th = a / AS * Math.PI * 2, cx = Math.cos(th), sz = Math.sin(th);
    for (let r = 0; r <= RS; r++) {
      const u = r / RS, rad = (rin + (rout - rin) * u) * R, k = a * (RS + 1) + r, p = place([cx * rad, 0, sz * rad]);
      pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2]; nor[k * 3] = nrm[0]; nor[k * 3 + 1] = nrm[1]; nor[k * 3 + 2] = nrm[2];
      const v1 = N.fbm(u * bands, 3.3, 7.1, 4, 0.55, 0), v2 = N.fbm(u * bands * 3.7 + 20, 1.1, 5.5, 3, 0.5, 0), cl = N.n3(u * 6 + 50, cx * 1.3, sz * 1.3) * 0.5 + 0.5;
      const tt = clamp((v1 - 0.5) * con * 2 + 0.5, 0, 1);
      let al = op * (0.45 + 0.55 * v2) * (0.82 + 0.18 * cl);
      for (let g = 0; g < gp.length; g++) { const dd = Math.abs(u - gp[g][0]), w = gp[g][1]; if (dd < w) al *= 0.03 + 0.97 * smooth(0, 1, dd / w); }
      al *= smooth(0, fade, u) * smooth(0, fade, 1 - u);
      col[k * 4] = c1[0] + (c2[0] - c1[0]) * tt; col[k * 4 + 1] = c1[1] + (c2[1] - c1[1]) * tt; col[k * 4 + 2] = c1[2] + (c2[2] - c1[2]) * tt; col[k * 4 + 3] = clamp(al, 0, 1);
    }
  }
  let q = 0;
  for (let a = 0; a < AS; a++) for (let r = 0; r < RS; r++) {
    const v0 = a * (RS + 1) + r, v1 = v0 + 1, v2 = v0 + RS + 1, v3 = v2 + 1;
    idx[q++] = v0; idx[q++] = v2; idx[q++] = v1; idx[q++] = v1; idx[q++] = v2; idx[q++] = v3;
  }
  parts.push({ name: "Ring_" + (i + 1), mesh: { pos: pos, nor: nor, col: col, colA: true, idx: idx }, rough: P[pre + "rough"], metal: 0, doubleSided: true, vtxAlpha: true, unlit: !!P.unlit });
  return idx.length / 3;
}
