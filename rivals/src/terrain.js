// ===== terrain.js · Gelände (aus PolyRunner v0.28): feines Höhenraster, glattes Netz in Kacheln, Formen wie in Leaarn, Boden malen =====
// The Rivals: vier Gewichte je Rasterpunkt (Gras, Erde, Asphalt gemischt, Pfütze obendrauf), Lightmap-Koordinate uv1, Material je Kachel (Sonde).
// Raster RES × RES Zellen über SIZE Meter um die Kartenmitte (0, 0): 384 × 384 Zellen à 0,5 m = 192 m (Leaarn: 4-m-Zellen).
// Außerhalb des Rasters geht der Boden flach auf Höhe 0 weiter (die alte Bodenplatte). Der äußerste Rand des Rasters bleibt auf 0,
// damit kein Spalt zur Platte entsteht. Solange nichts geformt oder gemalt ist, ist das Gelände aus (active = false): alte Maps
// sehen exakt aus wie vorher und kosten nichts.
// Texturen: je Rasterpunkt drei Gewichte (Gras, Erde, Sand, je 0–255), im Shader zu echten Oberflächen gemischt (textures.js).
import * as THREE from "three";
import { clamp, lerp } from "riv/core.js";
import { surface } from "riv/textures.js";

export const T_SIZE = 192, T_RES = 384, T_CH = 32;
const EDGE = 2;   // so viele Rasterpunkte am Rand bleiben flach auf 0

export function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
// Bytes ↔ Text: Lauflängen (Paare Anzahl, Wert) + base64. Flache, ungemalte Bereiche werden so fast nichts.
export function b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
export function packRLE(u8) {
  const out = []; let i = 0;
  while (i < u8.length) { const v = u8[i]; let n = 1; while (n < 255 && i + n < u8.length && u8[i + n] === v) n++; out.push(n, v); i += n; }
  return b64(Uint8Array.from(out));
}
export function unpackRLE(s, len) {
  const a = unb64(s), o = new Uint8Array(len); let k = 0;
  for (let i = 0; i + 1 < a.length && k < len; i += 2) { const n = a[i], v = a[i + 1]; for (let q = 0; q < n && k < len; q++) o[k++] = v; }
  return o;
}

export class Terrain {
  constructor() {
    this.size = T_SIZE; this.res = T_RES; this.cell = T_SIZE / T_RES; this.n = T_RES + 1; this.org = -T_SIZE / 2;
    this.h = new Float32Array(this.n * this.n);          // Höhe je Rasterpunkt
    this.w = new Uint8Array(this.n * this.n * 4);        // Gewichte Gras, Erde, Asphalt, Pfütze je Rasterpunkt
    this.active = false;
    this.group = new THREE.Group(); this.group.visible = false; this.chunks = [];
    this.base = "#B9B4A9"; this.mat = surface(this.base, { grain: 0.8, ao: 0, vertex: true });
    const C = T_CH, nc = this.res / C, nv = (C + 1) * (C + 1), idx = [];
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1;
      // abwechselnde Diagonale wie Leaarn (heightAt rechnet genauso)
      if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    this.nch = nc;
    for (let cz = 0; cz < nc; cz++) for (let cx = 0; cx < nc; cx++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      g.setAttribute("tw", new THREE.BufferAttribute(new Float32Array(nv * 4), 4));
      g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
      g.setIndex(idx.slice());
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.castShadow = true; m.userData.terrain = true;
      this.group.add(m); this.chunks.push({ m: m, cx: cx, cz: cz });
    }
  }
  setActive(b) { this.active = !!b; this.group.visible = this.active; }
  idx(i, j) { return j * this.n + i; }
  inside(x, z) { return Math.abs(x) < this.size / 2 && Math.abs(z) < this.size / 2; }
  // Ist überhaupt etwas geformt oder gemalt?
  used() { for (let i = 0; i < this.h.length; i++) if (this.h[i] !== 0) return true; for (let i = 0; i < this.w.length; i++) if (this.w[i]) return true; return false; }
  rebuildAll() { this.chunks.forEach((ch) => this.buildChunk(ch)); }
  // Kacheln im Bereich (Rasterpunkte) neu bauen
  rebuild(i0, j0, i1, j1) {
    const C = T_CH;
    this.chunks.forEach((ch) => { const a0 = ch.cx * C, b0 = ch.cz * C; if (a0 > i1 + 1 || a0 + C < i0 - 1 || b0 > j1 + 1 || b0 + C < j0 - 1) return; this.buildChunk(ch); });
  }
  buildChunk(ch) {
    const C = T_CH, g = ch.m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, W = g.attributes.tw.array, U1 = g.attributes.uv1.array, H = this.h, n = this.n, c = this.cell, org = this.org;
    let v = 0;
    for (let jj = 0; jj <= C; jj++) for (let ii = 0; ii <= C; ii++) {
      const i = ch.cx * C + ii, j = ch.cz * C + jj, k = j * n + i;
      P[v * 3] = org + i * c; P[v * 3 + 1] = H[k]; P[v * 3 + 2] = org + j * c;
      // Normale aus dem Gefälle (glatt schattiert; das feine Raster braucht keinen Low-Poly-Look)
      const hl = H[j * n + Math.max(0, i - 1)], hr = H[j * n + Math.min(this.res, i + 1)], hd = H[Math.max(0, j - 1) * n + i], hu = H[Math.min(this.res, j + 1) * n + i];
      let nx = hl - hr, ny = 2 * c, nz = hd - hu; const L = Math.hypot(nx, ny, nz); N[v * 3] = nx / L; N[v * 3 + 1] = ny / L; N[v * 3 + 2] = nz / L;
      W[v * 4] = this.w[k * 4] / 255; W[v * 4 + 1] = this.w[k * 4 + 1] / 255; W[v * 4 + 2] = this.w[k * 4 + 2] / 255; W[v * 4 + 3] = this.w[k * 4 + 3] / 255;
      U1[v * 2] = (i + 0.5) / (this.res + 1); U1[v * 2 + 1] = (j + 0.5) / (this.res + 1);
      v++;
    }
    g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.tw.needsUpdate = true; g.attributes.uv1.needsUpdate = true;
    g.computeBoundingSphere(); g.computeBoundingBox();
  }
  // Höhe genau auf dem Dreiecksnetz; außerhalb des Rasters 0
  heightAt(x, z) {
    if (!this.active) return 0;
    const gx = (x - this.org) / this.cell, gz = (z - this.org) / this.cell;
    if (gx < 0 || gz < 0 || gx >= this.res || gz >= this.res) return 0;
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, n = this.n, H = this.h;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    if ((i + j) & 1) return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    return fx >= fz ? a + (b - a) * fx + (d - b) * fz : a + (c - a) * fz + (d - c) * fx;
  }
  // Flächennormale des Dreiecks unter (x, z) – genau wie die Kollision sie spürt
  normalAt(x, z, out) {
    out = out || new THREE.Vector3();
    if (!this.active) return out.set(0, 1, 0);
    const gx = (x - this.org) / this.cell, gz = (z - this.org) / this.cell;
    if (gx < 0 || gz < 0 || gx >= this.res || gz >= this.res) return out.set(0, 1, 0);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, n = this.n, H = this.h, c = this.cell;
    const a = H[j * n + i], b = H[j * n + i + 1], cc = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    let sx, sz;   // Steigung in x und z (m pro Zelle)
    if ((i + j) & 1) { if (fx + fz <= 1) { sx = b - a; sz = cc - a; } else { sx = d - cc; sz = d - b; } }
    else { if (fx >= fz) { sx = b - a; sz = d - b; } else { sx = d - cc; sz = cc - a; } }
    return out.set(-sx, c, -sz).normalize();
  }
  // Strahl gegen Gelände: in Schritten vorwärts, dann fein eingrenzen. Liefert Abstand oder -1.
  raycast(o, d, far) {
    if (!this.active) return -1;
    const step = Math.max(0.12, this.cell * 0.5); let prev = 0;
    if (o.y < this.heightAt(o.x, o.z) - 0.001) return -1;   // Start unter dem Boden: nichts
    for (let s = step; s <= far + step; s += step) {
      const ss = Math.min(s, far), y = o.y + d.y * ss;
      if (y <= this.heightAt(o.x + d.x * ss, o.z + d.z * ss)) {
        let lo = prev, hi = ss;
        for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m <= this.heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
        return hi;
      }
      prev = ss; if (ss >= far) break;
    }
    return -1;
  }
  // Senkrechter Strahl nach unten: exakt
  downHit(x, y, z, far) { const g = this.heightAt(x, z); return y >= g - 0.001 && y - g <= far ? y - g : -1; }

  // Rand flach halten
  edge(i, j) { return i < EDGE || j < EDGE || i > this.res - EDGE || j > this.res - EDGE; }
  box(x, z, r) { const c = this.cell; return [Math.floor((x - r - this.org) / c), Math.floor((z - r - this.org) / c), Math.ceil((x + r - this.org) / c), Math.ceil((z + r - this.org) / c)]; }
  // Pinsel wie in Leaarn: raise | lower | smooth | flatten | noise. Stärke 0…1, dt in Sekunden, target = Höhe fürs Ebnen.
  // Geschwindigkeiten sind auf das feine Raster und die kleineren Pinsel abgestimmt (Leaarn: 14 m/s bei voller Stärke).
  sculpt(mode, x, z, r, str, dt, target) {
    const c = this.cell, B = this.box(x, z, r), H = this.h, n = this.n, src = mode === "smooth" ? H.slice() : null;
    const rate = 3 + r * 0.6;   // m pro Sekunde in der Pinselmitte bei Stärke 1 (v0.22: deutlich schneller, Radius 5 m: 6 m/s)
    for (let j = Math.max(0, B[1]); j <= Math.min(this.res, B[3]); j++) for (let i = Math.max(0, B[0]); i <= Math.min(this.res, B[2]); i++) {
      if (this.edge(i, j)) continue;
      const dx = this.org + i * c - x, dz = this.org + j * c - z, d = Math.sqrt(dx * dx + dz * dz) / r;
      if (d >= 1) continue;
      const w = (1 - d * d) * (1 - d * d), k = j * n + i;
      if (mode === "raise") H[k] += str * rate * dt * w;
      else if (mode === "lower") H[k] -= str * rate * dt * w;
      else if (mode === "flatten") H[k] = lerp(H[k], target, clamp(str * 16 * dt * w, 0, 1));
      else if (mode === "smooth") {
        let s = 0, q = 0;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii > this.res || jj > this.res) continue; s += src[jj * n + ii]; q++; }
        H[k] = lerp(H[k], s / q, clamp(str * 20 * dt * w, 0, 1));
      } else if (mode === "noise") H[k] += (hash2(i, j, Math.floor(performance.now() / 120)) - 0.5) * str * rate * 2 * dt * w;
      H[k] = clamp(H[k], -60, 120);
    }
    return [B[0] - 1, B[1] - 1, B[2] + 1, B[3] + 1];
  }
  // Regen-Erosion (aus Leaarn v0.14, aufs feine Raster angepasst): Tropfen starten an Hängen, tragen ab und lagern ab, wo es flacher wird
  erode(x, z, r, str, dt, R) {
    const H = this.h, n = this.n, res = this.res, c = this.cell, rc = r / c, cx = (x - this.org) / c, cz = (z - this.org) / c;
    const drops = Math.min(400, Math.ceil(str * 260 * dt * Math.max(0.3, (rc / 24) * (rc / 24))));
    let i0 = 1e9, j0 = 1e9, i1 = -1e9, j1 = -1e9, any = false;
    const hgt = (px, pz, o) => {
      const ix = Math.floor(px), iz = Math.floor(pz), u = px - ix, v = pz - iz, k = iz * n + ix;
      const a = H[k], b = H[k + 1], cc = H[k + n], d = H[k + n + 1];
      o.h = a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + d * u * v;
      o.gx = (b - a) * (1 - v) + (d - cc) * v; o.gz = (cc - a) * (1 - u) + (d - b) * u; return o;
    };
    const add = (px, pz, amt) => {
      const ix = Math.floor(px), iz = Math.floor(pz), u = px - ix, v = pz - iz, k = iz * n + ix;
      if (this.edge(ix, iz) || this.edge(ix + 1, iz + 1)) return;
      H[k] += amt * (1 - u) * (1 - v); H[k + 1] += amt * u * (1 - v); H[k + n] += amt * (1 - u) * v; H[k + n + 1] += amt * u * v;
      if (ix < i0) i0 = ix; if (iz < j0) j0 = iz; if (ix + 1 > i1) i1 = ix + 1; if (iz + 1 > j1) j1 = iz + 1; any = true;
    };
    const o = {}, o2 = {}, slopeMin = 0.32 * c, sc = c / 4;   // Mengen auf die Zellgröße umgerechnet (Leaarn: 4-m-Zellen)
    for (let q = 0; q < drops; q++) {
      const an = R() * Math.PI * 2, rr = Math.sqrt(R()) * rc;
      let px = cx + Math.cos(an) * rr, pz = cz + Math.sin(an) * rr;
      if (px < 1 || pz < 1 || px >= res - 1 || pz >= res - 1) continue;
      hgt(px, pz, o); if (Math.hypot(o.gx, o.gz) < slopeMin) continue;
      let dx = 0, dz = 0, sp = 1, water = 1, sed = 0;
      for (let st = 0; st < 90; st++) {
        hgt(px, pz, o);
        dx = dx * 0.1 - o.gx * 0.9; dz = dz * 0.1 - o.gz * 0.9;
        const L = Math.hypot(dx, dz); if (L < 1e-6) break; dx /= L; dz /= L;
        const nx = px + dx, nz = pz + dz;
        if (nx < 1 || nz < 1 || nx >= res - 1 || nz >= res - 1) break;
        const fall = Math.max(0, 1 - Math.hypot(px - cx, pz - cz) / (rc * 1.6)); if (fall <= 0) break;
        const dh = hgt(nx, nz, o2).h - o.h, cap = Math.max(-dh, 0.05 * sc) * sp * water * 0.6;
        if (sed > cap || dh > 0) { const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.25; sed -= amt; add(px, pz, amt); }
        else {
          const amt = Math.min((cap - sed) * 0.12 * (0.4 + str) * fall, -dh * 0.5, 0.12 * sc); sed += amt;
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const w = (a === 0 && b === 0 ? 0.36 : (a && b ? 0.06 : 0.1)); add(px + a, pz + b, -amt * w); }
        }
        sp = Math.min(4, Math.sqrt(Math.max(0, sp * sp - dh * 0.5 / sc))); water *= 0.98;
        px = nx; pz = nz;
      }
      if (sed > 0) add(px, pz, sed * 0.8);
    }
    return any ? [i0 - 1, j0 - 1, i1 + 1, j1 + 1] : null;
  }
  // Textur malen: layer 0 Gras, 1 Erde, 2 Asphalt, 3 Pfütze, -1 = alles wegmalen, -4 = nur Pfütze weg. Stärke 0…1 pro Sekunde,
  // weicher Rand (hard 0…1), nur wo die Hangneigung (Grad) zwischen smin und smax liegt. Andere Schichten werden dabei verdrängt.
  paintAt(layer, x, z, r, str, dt, hard, smin, smax, yRef) {
    const c = this.cell, B = this.box(x, z, r), W = this.w, n = this.n, nv = new THREE.Vector3();
    const cmin = Math.cos(smax * Math.PI / 180) - 1e-6, cmax = Math.cos(smin * Math.PI / 180) + 1e-6, filt = smin > 0 || smax < 90;
    const amt = clamp(str * dt * 6, 0, 1) * 255;
    for (let j = Math.max(0, B[1]); j <= Math.min(this.res, B[3]); j++) for (let i = Math.max(0, B[0]); i <= Math.min(this.res, B[2]); i++) {
      const dx = this.org + i * c - x, dz = this.org + j * c - z, dy = yRef == null ? 0 : this.h[j * n + i] - yRef, d = Math.sqrt(dx * dx + dz * dz + dy * dy) / r;
      if (d >= 1) continue;
      if (filt) { this.normalAt(this.org + i * c, this.org + j * c, nv); if (nv.y < cmin || nv.y > cmax) continue; }
      const f = d <= hard ? 1 : 1 - (d - hard) / Math.max(1e-3, 1 - hard), a = amt * f * f * (3 - 2 * f), k = (j * n + i) * 4;
      mixPaint(W, k, layer, a);
    }
    return [B[0] - 1, B[1] - 1, B[2] + 1, B[3] + 1];
  }
  // Speichern: Höhen in Zentimetern als Int16 (Lauflängen), Gewichte als Bytes (Lauflängen)
  toJSON() {
    const q = new Int16Array(this.h.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(clamp(this.h[i], -327, 327) * 100);
    return { size: this.size, res: this.res, wc: 4, h: packRLE(new Uint8Array(q.buffer)), w: packRLE(this.w) };
  }
  fromJSON(o) {
    this.h.fill(0); this.w.fill(0);
    if (o && o.res === this.res && o.size === this.size) {
      try {
        const u = unpackRLE(o.h, this.h.length * 2), q = new Int16Array(u.buffer);
        for (let i = 0; i < this.h.length; i++) this.h[i] = q[i] / 100;
        if (o.wc === 4) this.w.set(unpackRLE(o.w, this.w.length)); else { const w3 = unpackRLE(o.w, this.n * this.n * 3); for (let i = 0; i < this.n * this.n; i++) { this.w[i * 4] = w3[i * 3]; this.w[i * 4 + 1] = w3[i * 3 + 1]; } }
      } catch (e) { this.h.fill(0); this.w.fill(0); }
    }
    this.setActive(!!o && this.used()); if (this.active) this.rebuildAll();
  }
  // Gebackenes Licht und Sonden: je Kachel ein Material (gleiche Sonde = gleiches Material). lm = { tex, k } oder null, probeOf(x, z) → Sonde oder null
  setBake(lm, probeOf) {
    this.chunks.forEach((ch) => {
      const cs = this.cell * T_CH, x = this.org + (ch.cx + 0.5) * cs, z = this.org + (ch.cz + 0.5) * cs, pr = probeOf ? probeOf(x, z) : null;
      ch.m.material = surface(this.base, { grain: 0.8, ao: 0, vertex: true, lm: lm, probe: pr });
    });
  }
  // mittlere Farbe (linear) am Rasterpunkt k, fürs Backen
  albedoAt(k, base, LA) {
    const w = this.w, a = [w[k * 4] / 255, w[k * 4 + 1] / 255, w[k * 4 + 2] / 255], r = Math.max(0, 1 - a[0] - a[1] - a[2]), o = [base[0] * r, base[1] * r, base[2] * r];
    for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) o[c] += LA[q][c] * a[q];
    const wet = w[k * 4 + 3] / 255; for (let c = 0; c < 3; c++) o[c] *= 1 - wet * 0.55;
    return o;
  }
  dispose() { this.chunks.forEach((ch) => ch.m.geometry.dispose()); }
}

// Gewichte mischen: Schichten 0–2 (Gras, Erde, Asphalt) teilen sich 255, Schicht 3 (Pfütze) liegt obendrauf.
// layer -1: alle Schichten um a herunter (Grundboden kommt zurück), -4: nur die Pfütze herunter.
export function mixPaint(W, k, layer, a) {
  if (layer === -1) { for (let q = 0; q < 4; q++) W[k + q] = Math.max(0, W[k + q] - a); return; }
  if (layer === -4) { W[k + 3] = Math.max(0, W[k + 3] - a); return; }
  if (layer === 3) { W[k + 3] = Math.min(255, Math.round(W[k + 3] + a)); return; }
  const cur = W[k + layer], nw = Math.min(255, cur + a);
  W[k + layer] = Math.round(nw);
  let others = 0; for (let q = 0; q < 3; q++) if (q !== layer) others += W[k + q];
  const room = 255 - W[k + layer];
  if (others > room) { const f = room / others; for (let q = 0; q < 3; q++) if (q !== layer) W[k + q] = Math.floor(W[k + q] * f); }
}
