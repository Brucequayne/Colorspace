// ===== bodendecke.js · Pflanzendecke bis zum Horizont (seit v0.39.9, neu aufgebaut in v0.40) =====
// Damit Wiesen und Waldboden nie nackt aussehen, liegt überall auf Gras, trockenem Gras, Waldboden und Buschland eine geschlossene Decke aus einfachen Büscheln:
// flache Pyramiden aus 3 Dreiecken in der Farbe des Bodens. Wie groß ein Büschel ist, hängt von der Entfernung zur Kamera ab: nah kniehoch, weiter weg immer größer.
//  · v0.40: Jedes Büschel ist von nah bis fern DASSELBE (gleicher Ort, gleiche Farbe, gleiche Drehung). Es wächst stufenlos mit der Entfernung, und je weiter weg, desto mehr
//    Nachbarn versinken im Boden: auf doppelter Entfernung steht noch jedes vierte, dafür doppelt so groß. Vorher hatte jede Stufe eigene Büschel, die sich an den
//    Übergängen ständig gegenseitig ersetzten – das war das Flackern.
//  · Stufen sind nur noch Pakete für die Grafikkarte: Stufe i zeichnet von R/2 bis R (jeweils doppelt so weit wie die vorige). Der Wechsel ist unsichtbar.
//  · Tiefe: aus einigen Kilometern unterscheidet der Tiefenpuffer nur noch Meter. Die Büschel werden deshalb 0,4 % näher einsortiert (nur die Tiefe, nicht das Bild),
//    sonst streiten sie sich mit dem Boden.
//  · Kacheln (32 × 32 Büschel) werden einmal ausgerechnet und behalten, bis sie außer Reichweite sind.
//  · Jenseits der letzten Stufe malt der Gelände-Shader ein passendes Muster auf den Boden (deckmuster.js): kostet keine Dreiecke.
// Frei bleiben: Flughäfen (mit 30 m Rand), Straßen, Städte, Grundstücke, Gebäude, Wasser und steile Hänge.
import * as THREE from "three";
import { fbm, clamp } from "ef/core.js";
import { LAYER_COL } from "ef/terrain.js";
import { FS_U, FS_DECL, FS_FRAG } from "ef/fernschatten.js";
import { DECK_U } from "ef/deckmuster.js";
import { statisch } from "ef/buendel.js";
import { GQ } from "ef/grafikwerte.js";

const NC = 32;   /* Büschel je Kachel-Kante */
/* je Qualität: kleinster Büschel-Abstand (m), Verhältnis Reichweite / Büschel-Abstand, Zahl der Stufen (jede doppelt so weit) */
const QUAL = [{ s0: 1.6, n: 50, st: 5 }, { s0: 1.15, n: 74, st: 6 }, { s0: 0.85, n: 104, st: 6 }];
/* v0.41: Zwischen diesen Entfernungen (m) laufen die Büschel aus, dahinter malt der Boden das Muster selbst (deckmuster.js). Weiter weg wären es 20 bis 50 m breite, fast flache Dreiecke,
   die sich alle gegenseitig durchschneiden: Mit jeder kleinen Bewegung liegt ein anderes vorn, das war das Flackern zwischen 2 und 7 km */
const AUS = 1700, AUS_A = 0.6;   /* v0.43: Ende einstellbar im Style Editor (pre.bueW), Beginn des Auslaufens = 60 % davon, stufenlos über alle Stufen */
/* Bodenarten mit Decke: Höhe (Faktor), Farbstreuung */
const ART = { 0: { h: 1, v: 0.12 }, 1: { h: 0.9, v: 0.11 }, 2: { h: 1.6, v: 0.15 }, 8: { h: 1.5, v: 0.15 } };
const STEIL = 0.8;
/* fester Zufall aus Gitterplatz und Kennzahl (32 Bit) */
function mix(a, b, c) { let h = Math.imul(a, 0x9E3779B1) ^ Math.imul(b, 0x85EBCA77) ^ Math.imul(c + 1, 0xC2B2AE3D); h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return (h ^ (h >>> 15)) >>> 0; }

export class Bodendecke {
  constructor(veg) {
    this.veg = veg; this.group = new THREE.Group(); this.group.name = "bodendecke"; statisch(this.group); veg.group.add(this.group); this.cells = new Map(); this.todo = []; this.key = ""; this.sp = []; this.q = 2; this.flaechen = null;
    this.uA = { value: new THREE.Vector2(AUS * AUS_A, AUS) };
    this.uL = [];   /* Grenzen je Stufe (gemeinsame Uniforms) */
    /* Büschel: 3-seitige Pyramide, Spitze etwas versetzt. Grundkreis 1, Höhe 1 */
    const E = [0, 1, 2].map((i) => { const a = i * Math.PI * 2 / 3; return [Math.cos(a), 0, Math.sin(a)]; }), S = [0.14, 1, -0.1], p = []; for (let i = 0; i < 3; i++) p.push(...E[(i + 1) % 3], ...E[i], ...S);
    this.pos = new THREE.Float32BufferAttribute(p, 3); this.nor = new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3); this.mats = [];
  }
  stufe(i) { const Q = QUAL[this.q], s = Q.s0 * Math.pow(2, i); return { s: s, R: s * Q.n, CS: s * NC }; }
  mat(i) {
    if (this.mats[i]) return this.mats[i]; const m = new THREE.MeshLambertMaterial({ flatShading: true }), U = this.uL[i] || (this.uL[i] = { value: new THREE.Vector4() });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDe = U; sh.uniforms.uDa = this.uA; Object.keys(FS_U).forEach((k) => { sh.uniforms[k] = FS_U[k]; });
      /* uDe: Beginn der Stufe (< 0 = erste), Ende, Büschel-Abstand, letzte Stufe (Anteil von „Ende“, bei dem alles versunken ist, sonst 0). aO: Ort + Breite, aN: Hang + Höhe + Drehung, aG: Hang der nächsten Stufe, aF: Farbe + „gibt es auch in der nächsten Stufe“ */
      sh.vertexShader = "attribute vec4 aO; attribute vec4 aN; attribute vec2 aG; attribute vec4 aF; uniform vec4 uDe; uniform vec2 uDa; varying vec3 vDC; varying vec3 vDN; varying float vDM;\n" + sh.vertexShader.replace("#include <begin_vertex>", `
        vec3 deO = (modelMatrix * vec4(aO.xyz, 1.0)).xyz; float deD = distance(cameraPosition, deO), deT = clamp(deD / uDe.y * 2.0 - 1.0, 0.0, 1.0), deW = uDe.z * (1.0 + deT);
        float deK = uDe.w > 0.0 ? 1.0 : aF.a > 0.5 ? 1.0 : 1.0 - smoothstep(0.62, 0.96, deD / uDe.y); deK *= 1.0 - smoothstep(uDa.x, uDa.y, deD); if (deD < uDe.x || deD > uDe.y + 0.05 || aN.z <= 0.0) deK = 0.0;
        float deC = cos(aN.w), deS = sin(aN.w), deB = deW * aO.w; vec2 deG = mix(aN.xy, aG, deT); vec3 transformed = position; transformed.xz = mat2(deC, -deS, deS, deC) * transformed.xz * deB;
        transformed.y = position.y * aN.z * min(deW * 0.4, 0.55 + 0.085 * deW) * deK + dot(transformed.xz, deG) - (0.05 + deB * 0.05) - (1.0 - deK) * (0.2 + 0.25 * deB); transformed += aO.xyz; if (deK < 0.002) transformed = aO.xyz;
        vDC = aF.rgb * aF.rgb * (0.93 + 0.14 * position.y); vDN = normalize(normalMatrix * vec3(-deG.x, 1.0, -deG.y)); vDM = 0.62 + 0.3 * smoothstep(350.0, 1300.0, deD);`)
        .replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position.z += projectionMatrix[3][2] * 0.004 * smoothstep(60.0, 500.0, deD);");
      sh.fragmentShader = "varying vec3 vDC; varying vec3 vDN; varying float vDM;\n" + FS_DECL + sh.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb = vDC;").replace("#include <aomap_fragment>", FS_FRAG)
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(vDN), vDM));");   /* halb Büschel, halb Hang: Struktur, aber gleiche Grundhelligkeit wie der Boden */
    };
    m.customProgramCacheKey = () => "efdecke3"; return (this.mats[i] = m);
  }
  drop(c) { if (c.m) { this.group.remove(c.m); c.m.geometry.dispose(); } }
  reset() { this.cells.forEach((c) => this.drop(c)); this.cells.clear(); this.key = ""; this.flaechen = null; this.todo = []; }
  resetBox(x0, z0, x1, z1) { this.cells.forEach((c, k) => { if (c.x + c.h < x0 || c.x - c.h > x1 || c.z + c.h < z0 || c.z - c.h > z1) return; this.drop(c); this.cells.delete(k); }); this.key = ""; }
  /* Flächen ohne Decke: Flughäfen (Rand 30 m), Stadtflächen, Straßennetze der Städte */
  sperren() {
    if (this.flaechen) return this.flaechen; const W = this.veg.world, L = [], neu = (p, r) => { if (!p || p.length < 3) return; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; p.forEach((q) => { x0 = Math.min(x0, q[0]); z0 = Math.min(z0, q[1]); x1 = Math.max(x1, q[0]); z1 = Math.max(z1, q[1]); }); L.push({ p: p, r: r, x0: x0 - r, z0: z0 - r, x1: x1 + r, z1: z1 + r }); };
    (W.airports || []).forEach((a) => neu(a.poly, 30)); if (W.stadt) { W.stadt.areas.forEach((a) => neu(a.poly, 2)); W.stadt.sets.forEach((s) => { if (s.kind !== "line") neu(s.poly, 2); else for (let i = 0; i + 1 < s.pts.length; i++) { const a = s.pts[i], b = s.pts[i + 1]; L.push({ p: [a, b], strich: true, r: s.w / 2 + 1, x0: Math.min(a[0], b[0]) - s.w, z0: Math.min(a[1], b[1]) - s.w, x1: Math.max(a[0], b[0]) + s.w, z1: Math.max(a[1], b[1]) + s.w }); } }); }
    return (this.flaechen = L);
  }
  gesperrt(L, x, z, r) {
    for (const A of L) {
      if (x < A.x0 - r || x > A.x1 + r || z < A.z0 - r || z > A.z1 + r) continue; const p = A.p, n = p.length; let c = false;
      if (!A.strich) for (let i = 0, j = n - 1; i < n; j = i++) if (((p[i][1] > z) !== (p[j][1] > z)) && (x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])) c = !c; if (c) return true; const R = A.r + r;
      for (let i = 0; i < (A.strich ? 1 : n); i++) { const a = p[i], b = p[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1), ex = a[0] + dx * u - x, ez = a[1] + dz * u - z; if (ex * ex + ez * ez < R * R) return true; }
    }
    return false;
  }
  /* jedes Bild; ms = Rechenzeit für neue Kacheln */
  update(cam, ms) {
    const V = this.veg, W = V.world, T = W.terrain; if (!V.limit || !T || !GQ.decke) { if (this.cells.size) this.reset(); DECK_U.uDk.value.set(0, 0, 0, 0); return; }
    const q = GQ.decke - 1; if (q !== this.q) { this.q = q; this.reset(); }
    const Q = QUAL[q], hs = T.size / 2, gy = T.heightAt(clamp(cam.x, T.ox - hs, T.ox + hs), clamp(cam.z, T.oz - hs, T.oz + hs)), alt = Math.max(0, cam.y - gy), top = this.stufe(Q.st - 1); this.alt = alt;
    for (let i = 0; i < Q.st; i++) { const S = this.stufe(i); this.mat(i); this.uL[i].value.set(i ? S.R / 2 : -1, S.R, S.s, i === Q.st - 1 ? 1 : 0); } const ende = Math.min(top.R * 0.99, V.bueW || AUS); this.uA.value.set(ende * AUS_A, ende);
    DECK_U.uDk.value.set(1, ende * 0.53, ende * 0.97, 11);
    const key = Math.round(cam.x / 12) + "," + Math.round(cam.z / 12) + "," + Math.round(alt / 12) + "," + q + "," + ende;
    if (key !== this.key) {
      this.key = key; this.todo = []; const f = this.vor || (this.vor = new THREE.Vector3()); if (this.lc) f.set(cam.x - this.lc.x, 0, cam.z - this.lc.z); this.lc = { x: cam.x, z: cam.z }; if (f.lengthSq() > 0) f.normalize();
      for (let i = 0; i < Q.st; i++) {
        const S = this.stufe(i), rs = 14 + S.R * 0.1, R2 = Math.pow(Math.min(S.R, ende) + rs, 2) - alt * alt; if (R2 <= 0 || (i && S.R * 0.5 > ende)) continue; const R = Math.sqrt(R2), inn = i ? S.R * 0.5 - rs : -1, h = S.CS / 2;   /* rs: Vorrat, damit Kacheln fertig sind, bevor sie gebraucht werden */
        for (let a = Math.floor((cam.x - R) / S.CS); a <= Math.floor((cam.x + R) / S.CS); a++) for (let b = Math.floor((cam.z - R) / S.CS); b <= Math.floor((cam.z + R) / S.CS); b++) {
          const x = (a + 0.5) * S.CS, z = (b + 0.5) * S.CS; if (Math.abs(x) > hs + h || Math.abs(z) > hs + h) continue; const dx = Math.max(0, Math.abs(x - cam.x) - h), dz = Math.max(0, Math.abs(z - cam.z) - h); if (dx * dx + dz * dz > R2) continue;
          const wm = Math.hypot(Math.abs(x - cam.x) + h, Math.abs(z - cam.z) + h, alt); if (wm < inn) continue;
          const k = i * 1e9 + (a + 16384) * 32768 + b + 16384; if (this.cells.has(k)) continue; const d = Math.hypot(x - cam.x, z - cam.z); this.todo.push({ k: k, a: a, b: b, i: i, p: Math.sqrt(dx * dx + dz * dz) / S.R - 0.15 * ((x - cam.x) * f.x + (z - cam.z) * f.z) / Math.max(1, d) - i * 0.12 });
        }
      }
      this.todo.sort((p, r) => p.p - r.p);
      this.cells.forEach((c, k) => { const S = this.stufe(c.i), far = Math.hypot(c.x - cam.x, c.z - cam.z, alt); if (far > S.R * 1.12 + c.h * 2.6 + 20) { this.drop(c); this.cells.delete(k); } });
    }
    const t0 = performance.now(); let n = 0; while (this.todo.length && (n === 0 || performance.now() - t0 < ms)) { const j = this.todo.shift(); if (!this.cells.has(j.k)) { this.bau(j); n++; } }
    /* Kacheln außerhalb des Bereichs ihrer Stufe nicht zeichnen */
    this.cells.forEach((c) => { if (!c.m) return; const S = c.S, dx = Math.abs(c.x - cam.x), dz = Math.abs(c.z - cam.z), al = Math.max(0, cam.y - c.y1), nah = Math.hypot(Math.max(0, dx - c.h), Math.max(0, dz - c.h), al), weit = Math.hypot(dx + c.h, dz + c.h, cam.y - c.y0); c.m.visible = nah < Math.min(S.R, ende) + 1 && (c.i === 0 || weit > S.R * 0.5 - 1); });
  }
  bau(j) {
    const V = this.veg, W = V.world, T0 = W.terrain, S = this.stufe(j.i), s = S.s, s2 = s * 2, s0 = QUAL[this.q].s0, letzte = j.i === QUAL[this.q].st - 1, CS = S.CS, x0 = j.a * CS, z0 = j.b * CS, cx = x0 + CS / 2, cz = z0 + CS / 2, wy = T0.waterU.value;
    /* liegt die Kachel ganz in einem Gelände-Stück, wird dieses direkt gefragt (spart die Suche je Abfrage) */
    let T = T0; if (T0.tileAt) { const Q = T0.tileAt(cx, cz), r = CS / 2 + s2; if (Q && Math.abs(cx - Q.ox) + r < Q.size / 2 && Math.abs(cz - Q.oz) + r < Q.size / 2) T = Q; }
    const O = new Float32Array(NC * NC * 4), N = new Float32Array(NC * NC * 4), G = new Float32Array(NC * NC * 2), F = new Uint8Array(NC * NC * 4); let n = 0, y0 = 1e9, y1 = -1e9;
    const rr = CS / 2 + s2, L = this.sperren().filter((A) => cx + rr > A.x0 && cx - rr < A.x1 && cz + rr > A.z0 && cz - rr < A.z1), nr = W.roadDist(cx, cz) < CS * 0.71 + 6 + s2, hs = W.houses && W.houses.length > 0, sp = s < 8 ? this.sp.filter((q) => Math.abs(q[0] - cx) < CS / 2 + q[2] + s2 && Math.abs(q[1] - cz) < CS / 2 + q[2] + s2) : [], hol = [], bt = W.bauten, ob = W.objs && W.objs.nahe(cx, cz, CS * 0.71 + s2), hy = CS / 2;
    /* hat hier ein Büschel mit dem Abstand w Platz? (größere brauchen mehr) */
    const frei = (x, z, y, w, gx, gz) => {
      if (wy > -1e8 && (y < wy + 0.25 || y - (Math.abs(gx) + Math.abs(gz)) * w < wy)) return false; if (1 / Math.sqrt(1 + gx * gx + gz * gz) < STEIL) return false;
      if (L.length && this.gesperrt(L, x, z, w * 0.75)) return false; if (nr && W.roadDist(x, z) < 1.2 + w * 0.8) return false; if (hs && w < 30 && W.onPlot(x, z, w * 0.5)) return false;
      if (w < 14 && (bt && bt.belegt(x, z, w * 0.6) || ob.length && W.objs.belegt(x, z, w * 0.6, null, ob))) return false; return true;
    }, hang = (x, z, e) => clamp((T.heightAt(x + e, z) - T.heightAt(x - e, z)) / (2 * e), -1, 1), hang2 = (x, z, e) => clamp((T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e), -1, 1), e1 = Math.max(1.2, s * 0.5), e2 = Math.max(1.2, s);
    for (let a = 0; a < NC; a++) for (let b = 0; b < NC; b++) {
      /* von der groben Stufe zur feinsten hinunter: immer dasselbe der vier Kinder. So ist jedes grobe Büschel auch in allen feineren Stufen vorhanden */
      const A0 = j.a * NC + a, B0 = j.b * NC + b; let A = A0, B = B0; for (let k = j.i; k > 0; k--) { const c = mix(A, B, k) & 3; A = A * 2 + (c & 1); B = B * 2 + (c >> 1); }
      const h = mix(A, B, 77), h2 = mix(A, B, 91), r1 = (h & 255) / 255, r2 = ((h >>> 8) & 255) / 255, r3 = ((h >>> 16) & 255) / 255, r4 = (h >>> 24) / 255, x = (A + 0.15 + 0.7 * (h2 & 65535) / 65535) * s0, z = (B + 0.15 + 0.7 * (h2 >>> 16) / 65535) * s0;
      if (!T0.inside(x, z)) continue; const la = T.layerAt(x, z), AR = ART[la]; if (!AR) continue; const y = T.heightAt(x, z), gx = hang(x, z, e1), gz = hang2(x, z, e1); if (!frei(x, z, y, s, gx, gz)) continue;
      const wahl = mix(A0 >> 1, B0 >> 1, j.i + 1) & 3; let bleibt = !letzte && wahl === ((A0 & 1) | (B0 & 1) << 1), hx = gx, hz = gz; if (!letzte) { hx = hang(x, z, e2); hz = hang2(x, z, e2); if (bleibt) bleibt = frei(x, z, y, s2, hx, hz); }
      const o = n * 4, wd = 0.92 + 0.35 * r1, H = AR.h * (0.55 + 0.85 * r2 * r2 + 0.3 * r4); O[o] = x - cx; O[o + 1] = y; O[o + 2] = z - cz; O[o + 3] = wd; N[o] = gx; N[o + 1] = gz; N[o + 2] = H; N[o + 3] = r3 * 6.283; G[n * 2] = hx; G[n * 2 + 1] = hz; y0 = Math.min(y0, y - s2); y1 = Math.max(y1, y + H * Math.min(s2 * 0.4, 0.55 + 0.085 * s2));
      /* Farbe: Bodenart mit weichen Flecken (heller/dunkler, gelblicher/satter) und eigener Streuung je Büschel */
      const c = LAYER_COL[la], fl = (fbm(x * 0.012, z * 0.012, 23, 2) - 0.5) * 2, k = 0.955 + AR.v * (r4 - 0.5) * 2 + 0.2 * fl, w = 0.13 * (r1 - 0.5) + 0.22 * fl; F[o] = 255 * Math.sqrt(clamp(c.r * k * (1 + w), 0, 1)); F[o + 1] = 255 * Math.sqrt(clamp(c.g * k, 0, 1)); F[o + 2] = 255 * Math.sqrt(clamp(c.b * k * (1 - w), 0, 1)); F[o + 3] = bleibt ? 255 : 0;
      if (sp.length) { let t = 1e9; for (const q of sp) if ((x - q[0]) ** 2 + (z - q[1]) ** 2 < (q[2] + s * 0.55) ** 2) t = Math.min(t, q[3]); if (t < 1e9) hol.push([n, H, t, false]); }
      n++;
    }
    const C = { x: cx, z: cz, h: hy + s0, i: j.i, S: S, n: n, m: null, y0: y0, y1: y1, hol: hol };
    if (n) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", this.pos); g.setAttribute("normal", this.nor); const at = (nm, A, k, nn) => g.setAttribute(nm, new THREE.InstancedBufferAttribute(A.slice(0, n * k), k, nn)); at("aO", O, 4); at("aN", N, 4); at("aG", G, 2); at("aF", F, 4, true); g.instanceCount = n;
      const ym = (y0 + y1) / 2, sr = hy + s2 * 1.3; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, ym, 0), Math.hypot(sr * 1.415, (y1 - y0) / 2)); g.boundingBox = new THREE.Box3(new THREE.Vector3(-sr, y0, -sr), new THREE.Vector3(sr, y1, sr));
      const m = C.m = new THREE.Mesh(g, this.mat(j.i)); m.position.set(cx, 0, cz); m.receiveShadow = true; m.castShadow = false; m.userData.noProbe = true; m.raycast = () => {}; this.group.add(m); if (hol.length) this.stellenC(C, this.tt == null ? 1e9 : this.tt);
    }
    this.cells.set(j.k, C);
  }
  // ---------- Bodenspuren (Schadensmodell): dort verschwindet die Decke, im Replay erst zur richtigen Zeit ----------
  spuren(pts) {
    pts.forEach((q) => this.sp.push([q[0], q[1], q[2], q[3]])); if (this.sp.length > 6000) this.sp.splice(0, 1000);
    this.cells.forEach((c) => { if (!c.m) return; const s = c.S.s; if (s >= 8) return; const P = pts.filter((q) => Math.abs(q[0] - c.x) < c.h + q[2] + s && Math.abs(q[1] - c.z) < c.h + q[2] + s); if (!P.length) return; const O = c.m.geometry.attributes.aO.array, N = c.m.geometry.attributes.aN.array;
      for (let i = 0; i < c.n; i++) { if (N[i * 4 + 2] <= 0) continue; for (const q of P) if ((O[i * 4] + c.x - q[0]) ** 2 + (O[i * 4 + 2] + c.z - q[1]) ** 2 < (q[2] + s * 0.55) ** 2) { c.hol.push([i, N[i * 4 + 2], q[3], true]); N[i * 4 + 2] = 0; c.m.geometry.attributes.aN.needsUpdate = true; break; } } });
  }
  stellenC(c, tt) { const N = c.m.geometry.attributes.aN; let ch = false; c.hol.forEach((h) => { const w = h[2] <= tt; if (w === h[3]) return; h[3] = w; N.array[h[0] * 4 + 2] = w ? 0 : h[1]; ch = true; }); if (ch) N.needsUpdate = true; }
  stellen(tt) { this.tt = tt; this.cells.forEach((c) => { if (c.m && c.hol.length) this.stellenC(c, tt); }); }
  spurenWeg() { this.stellen(-1e9); this.tt = null; this.sp.length = 0; this.cells.forEach((c) => { c.hol = []; }); }
}
