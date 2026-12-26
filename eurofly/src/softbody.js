// ===== softbody.js · Das Flugzeug als verformbarer Körper beim Crash (seit Euro Flight Simulator v0.37) =====
// Solange das Flugzeug fliegt oder nur leicht schleift, rechnet flight.js es als starren Körper. Bei einem echten Aufprall übernimmt dieses Modul:
// Das ganze Flugzeug besteht dann aus etwa 120 Elementen (Rumpf: Scheiben × 6 Tortenstücke, Flügel/Leitwerk/Triebwerke: Kästen). Benachbarte
// Elemente teilen sich Knoten (Massepunkte). In jedem Element halten Stäbe die Knoten auf Abstand:
//  · Wird ein Stab stärker belastet als seine Fließkraft, gibt er nach und behält die neue Länge (plastisch: Rumpf staucht, biegt, verdreht sich).
//  · Reißt die Dehnung über die Bruchgrenze der Naht zum Nachbarn (jede Naht ist etwas anders fest), trennen sich die beiden Elemente: die gemeinsamen
//    Knoten werden verdoppelt. So brechen Stücke dort ab, wo die Kräfte am größten sind – große, mittlere und einzelne kleine.
// Rechnung: Position-Based Dynamics mit 8 Teilschritten je Bild. Alle Stücke gehören bis zum Stillstand zur selben Rechnung, nichts friert ein.
// Zeichnen: ein einziges Netz für das ganze Flugzeug. Eine kleine Float-Textur enthält je Element 8 Eckpunkte (xyz + Schaden) und die Drehung; der
// Vertex-Shader verformt das Netz damit. Fürs Replay wird nur diese Textur aufgenommen.
import * as THREE from "three";
import { clamp } from "ef/core.js";

const SEK = 6, TW = 9, G = 9.81;   /* Tortenstücke je Rumpfscheibe, Texel je Element */
const v3 = () => new THREE.Vector3();
/* Stellwerte: kl/kq = Fließkraft längs/quer einer Rumpfscheibe (× Fluggewicht), tau = Faktor auf die Bruchdehnung, mu = Reibung Erde/Asphalt, grab = zusätzliche Bremsung in Erde (1/s), sink = Einsinken (m) */
export const SBW = { kl: 3.5, kq: 2.1, tau: 0.55, bug: 10, muE: 1.05, muA: 0.55, grab: 0.8, sink: 0.16, form: 0.85, wing: 6, max: 16 };
/* Knoten-Paare (Stäbe): Tortenstück 6 Ecken (0 Mitte, 1/2 außen | 3 Mitte, 4/5 außen), Kasten 8 Ecken (s·4 + u·2 + v) */
const paare = (n) => { const o = []; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) o.push([a, b]); return o; };
const P6 = paare(6), P8 = paare(8);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const VS_KOPF = `
attribute vec4 aS;   /* s, u, v im Element · Element-Nummer (Kasten: + 0.5) */
uniform highp sampler2D uSB; varying float vSchad;
vec3 sbP; vec4 sbQ; float sbD;
vec3 sbDreh(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void sbRechne() {
  int e = int(floor(aS.w)); vec4 r;
  if (fract(aS.w) < 0.25) {
    vec4 a = texelFetch(uSB, ivec2(0, e), 0), b = texelFetch(uSB, ivec2(1, e), 0), c = texelFetch(uSB, ivec2(2, e), 0), d = texelFetch(uSB, ivec2(3, e), 0), f = texelFetch(uSB, ivec2(4, e), 0), g = texelFetch(uSB, ivec2(5, e), 0);
    r = mix(a + aS.y * (b - a) + aS.z * (c - a), d + aS.y * (f - d) + aS.z * (g - d), aS.x);
  } else {
    vec4 h[8]; for (int i = 0; i < 8; i++) h[i] = texelFetch(uSB, ivec2(i, e), 0);
    r = mix(mix(mix(h[0], h[1], aS.z), mix(h[2], h[3], aS.z), aS.y), mix(mix(h[4], h[5], aS.z), mix(h[6], h[7], aS.z), aS.y), aS.x);
  }
  sbD = clamp(r.w, 0.0, 1.0); sbQ = texelFetch(uSB, ivec2(8, e), 0); vSchad = sbD;
  vec3 p = position, w = vec3(sin(p.z * 3.1 + p.y * 2.3) + sin(p.x * 4.7 - p.z * 1.9), sin(p.x * 3.7 + p.z * 2.6) + sin(p.y * 5.3 + p.z * 4.1), sin(p.y * 4.1 - p.x * 2.9) + sin(p.z * 5.9));
  sbP = r.xyz + sbDreh(sbQ, w) * 0.115 * sbD * sbD;   /* zerknittertes Blech */
}`;
function patch(m, uni, tiefe) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSB = uni;
    let v = sh.vertexShader.replace("#include <common>", "#include <common>\n" + VS_KOPF);
    if (tiefe) v = v.replace("#include <begin_vertex>", "sbRechne();\nvec3 transformed = sbP;");
    else {
      v = v.replace("#include <beginnormal_vertex>", "sbRechne();\nvec3 objectNormal = sbDreh(sbQ, normal);").replace("#include <begin_vertex>", "vec3 transformed = sbP;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSchad;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.35, 1.0, vSchad);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec3 fN = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(fN, normal) < 0.0) fN = -fN; normal = normalize(mix(normal, fN, smoothstep(0.04, 0.3, vSchad))); }");
    }
    sh.vertexShader = v;
  };
  m.customProgramCacheKey = () => "efsoft" + (tiefe ? "d" : "s"); return m;
}

export class SoftBody {
  /* Z = Zerstoerung (Bauteile mit Netzen, Massen, Festigkeiten). Aufbau einmal beim Start des Testflugs */
  constructor(Z) {
    this.Z = Z; this.F = Z.F; this.E = []; this.K = []; this.naht = []; this.link = []; this.an = false; this.wach = false; this.zeigt = false; this.samen = 1;
    /* Flügelbiegung für den Aufbau auf null (Triebwerke hängen sonst um die Biegung versetzt im Netz) */
    const fl = Z.F.P.flex, D = fl && fl.uni.def.value, alt = D && Array.from(D); if (D) { for (let i = 0; i < D.length; i++) D[i] = 0; fl.stellen(); }
    this.gitter(); this.netz(); this.speicher();
    if (D) { for (let i = 0; i < D.length; i++) D[i] = alt[i]; fl.stellen(); }
  }
  // ================= Gitter =================
  knoten(x, y, z, off) { this.K.push([x, y, z, off || 0]); return this.K.length - 1; }
  gitter() {
    const Z = this.Z, F = this.F, M = F.M, cg = M.cg, b = M.body, E = this.E, [bug, mitte, heck] = Z.rumpf;
    // ---- Rumpf: Stationen entlang z, Bruchstellen sind immer dabei ----
    const L = b.z1 - b.z0, dz = clamp(L / 17, 1.3, 3.4), st = [];
    [[b.z0, Z.bruchZ[0]], [Z.bruchZ[0], Z.bruchZ[1]], [Z.bruchZ[1], b.z1]].forEach((S, k) => { const n = Math.max(2, Math.round((S[1] - S[0]) / dz)); for (let i = 0; i < n; i++) st.push(S[0] + (S[1] - S[0]) * i / n); if (k === 2) st.push(S[1]); });
    this.st = st;
    const pos = []; Z.rumpf.forEach((T) => { if (T.geos[0]) { const P = T.geos[0].o; for (let i = 0; i < P.length; i += 3) pos.push(P[i], P[i + 1], P[i + 2]); } });
    const ring = st.map((z) => { let tol = dz * 0.3, r = null; for (let tr = 0; tr < 5 && !r; tr++, tol *= 1.8) { let x1 = 0, y0 = 1e9, y1 = -1e9, n = 0; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 2] - z) < tol) { n++; x1 = Math.max(x1, Math.abs(pos[i])); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); } if (n > 6) r = { rx: Math.max(0.45, x1), ry: Math.max(0.45, (y1 - y0) / 2), y: (y0 + y1) / 2 }; } return r || { rx: 1, ry: 1, y: (b.y0 + b.y1) / 2 }; });
    { const n = st.length - 1; ring[0].rx = Math.max(0.45, ring[0].rx * 0.6); ring[0].ry = Math.max(0.45, ring[0].ry * 0.6); ring[n].rx = Math.max(0.45, ring[n].rx * 0.5); ring[n].ry = Math.max(0.45, ring[n].ry * 0.5); }
    const kn = st.map((z, i) => { const R = ring[i], c = this.knoten(0, R.y - cg[1], z - cg[2]), o = []; for (let j = 0; j < SEK; j++) { const a = -Math.PI / 2 + j * 2 * Math.PI / SEK; o.push(this.knoten(Math.cos(a) * R.rx, R.y + Math.sin(a) * R.ry - cg[1], z - cg[2])); } return { c: c, o: o }; });
    this.nBug0 = kn[Math.max(0, kn.length - 4)].c; this.nBug = this.K.length;   /* Knoten der Nase: graben sich stärker ein */
    const ne = st.length - 1, rid = [];
    const mr = Z.rumpf.map((T) => T.mass + T.pay), len = Z.rumpf.map((T) => T.z1 - T.z0); void mr; void len;
    for (let i = 0; i < ne; i++) {
      const zm = (st[i] + st[i + 1]) / 2, T = zm > Z.bruchZ[1] ? bug : zm < Z.bruchZ[0] ? heck : mitte; rid[i] = [];
      for (let j = 0; j < SEK; j++) { const j1 = (j + 1) % SEK; rid[i][j] = E.length; E.push({ T: T, art: "r", w: true, k: [kn[i].c, kn[i].o[j], kn[i].o[j1], kn[i + 1].c, kn[i + 1].o[j], kn[i + 1].o[j1]], i: i, j: j, teil: (st[i + 1] - st[i]) / Math.max(0.1, T.z1 - T.z0) / SEK, ra: (ring[i].rx + ring[i + 1].rx) / 2 / Math.max(0.5, M.body.W / 2) }); }
    }
    const naht = (a, b2, art, fest) => this.naht.push({ a: a, b: b2, art: art, f: fest || 1, ab: false });
    for (let i = 0; i < ne; i++) for (let j = 0; j < SEK; j++) { naht(rid[i][j], rid[i][(j + 1) % SEK], "seite"); if (i + 1 < ne) naht(rid[i][j], rid[i + 1][j], "ring", Math.abs(st[i + 1] - Z.bruchZ[0]) < 0.01 || Math.abs(st[i + 1] - Z.bruchZ[1]) < 0.01 ? 0.55 : 1); }
    this.rid = rid;
    // ---- Kästen: Schnitt = { a: Achsenwert, u0,u1,v0,v1 }, ax = Achse (0 x, 1 y, 2 z), ua, va ----
    const kasten = (T, S, ax, ua, va, dick) => {
      const ks = S.map((s) => { const m = (s.v0 + s.v1) / 2, hv = Math.max((s.v1 - s.v0) / 2, dick / 2), off = hv - (s.v1 - s.v0) / 2, mu = (s.u0 + s.u1) / 2, hu = Math.max((s.u1 - s.u0) / 2, 0.35); s.U = [mu - hu, mu + hu]; s.V = [m - hv, m + hv]; const out = []; for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const p = [0, 0, 0]; p[ax] = s.a; p[ua] = s.U[u]; p[va] = s.V[v]; const nr = this.knoten(p[0] - cg[0], p[1] - cg[1], p[2] - cg[2], va === 1 ? off : 0), T1 = Array.isArray(T) ? T[0] : T; if (T1.art === "fluegel" || (T1.art === "tw" && T1.parent && T1.parent.art === "fluegel")) this.K[nr].fl = true; out.push(nr); } return out; });
      const ids = []; for (let i = 0; i + 1 < S.length; i++) { ids.push(E.length); E.push({ T: Array.isArray(T) ? T[i] : T, art: "k", k: ks[i].concat(ks[i + 1]), S: [S[i], S[i + 1]], ax: ax, ua: ua, va: va, teil: 1 }); if (i) naht(ids[i - 1], ids[i], "kasten"); }
      return ids;
    };
    const schnitt = (P, x, ax, ua, va, tol) => { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, best = 1e9; for (let i = 0; i < P.length; i += 3) best = Math.min(best, Math.abs(P[i + ax] - x)); for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + ax] - x) <= best + tol) { u0 = Math.min(u0, P[i + ua]); u1 = Math.max(u1, P[i + ua]); v0 = Math.min(v0, P[i + va]); v1 = Math.max(v1, P[i + va]); } return { a: x, u0: u0, u1: u1, v0: v0, v1: v1 }; };
    const link = (a, b2, n, f) => { this.link.push({ a: a, b: b2, n: n, f: f, ab: false }); };
    const nahe = (e, tn) => { let bi = -1, bd = 1e9; const c = this.mitteVon(E[e]); E.forEach((q, i) => { if (q.T.art !== tn || i === e) return; const d = this.mitteVon(q).distanceTo(c); if (d < bd) { bd = d; bi = i; } }); return bi; };
    // Flügel: Mittelkasten quer durch den Rumpf, dann nach außen; Teile je Bauteil unterteilt
    const wp = []; Z.teile.forEach((T) => { if (T.art === "fluegel" && T.geos[0]) { const o = T.geos[0].o; for (let i = 0; i < o.length; i++) wp.push(o[i]); } });
    const r0 = Z.r0, xs = [], tl = []; Z.wseg[1].forEach((T, k) => { const n = Math.max(1, Math.round((T.x1 - T.x0) / 3.6)); for (let i = 0; i < n; i++) { xs.push(T.x0 + (T.x1 - T.x0) * i / n); tl.push(k); } }); xs.push(Z.b2);
    this.xs = xs; this.wid = { 1: [], "-1": [] };
    const S = []; for (let i = xs.length - 1; i >= 0; i--) S.push(schnitt(wp, -xs[i], 0, 2, 1, 0.35)); for (let i = 0; i < xs.length; i++) S.push(schnitt(wp, xs[i], 0, 2, 1, 0.35));
    const Tl = []; for (let i = tl.length - 1; i >= 0; i--) Tl.push(Z.wseg[-1][tl[i]]); Tl.push(mitte); tl.forEach((k) => Tl.push(Z.wseg[1][k]));
    const wi = kasten(Tl, S, 0, 2, 1, 0.9), nh = tl.length; this.wc = wi[nh]; E[this.wc].wc = true;
    for (let i = 0; i < nh; i++) { this.wid[-1][i] = wi[nh - 1 - i]; this.wid[1][i] = wi[nh + 1 + i]; }
    { const cz = this.mitteVon(E[this.wc]).z + cg[2]; let k = 0; st.forEach((z, i) => { if (i < ne && Math.abs((z + st[i + 1]) / 2 - cz) < Math.abs((st[k] + st[k + 1]) / 2 - cz)) k = i; }); for (let q = Math.max(0, k - 1); q <= Math.min(ne - 1, k + 1); q++) [0, SEK - 1, 1, SEK - 2].forEach((j) => link(this.wc, rid[q][j], 4, 1.2)); }
    // Leitwerke
    const tp = (T) => (T.tail ? T.geos.reduce((a, g) => a.concat(Array.from(g.o)), []) : T.geos[0] ? T.geos[0].o : []);   /* v0.39.4: mit Taileron zählt das ganze Leitwerk */
    Z.teile.forEach((T) => {
      if (T.art === "hlw") { const P = tp(T); if (!P.length) return; let xe = 0; for (let i = 0; i < P.length; i += 3) xe = Math.max(xe, Math.abs(P[i])); const s = T.seite, x0 = 0.05, xm = xe * 0.5, SS = [x0, xm, xe].map((x) => schnitt(P, s * x, 0, 2, 1, 0.35)); if (s < 0) SS.reverse(); const id = kasten(T, SS, 0, 2, 1, 0.6), inn = s < 0 ? id[1] : id[0]; T.sbE = id; const Q = T.parent && T.parent.art === "slw" && T.parent.sbE; link(inn, Q ? Q[Q.length - 1] : nahe(inn, "rumpf"), 8, 0.7); }   /* v0.42: T-Leitwerk hängt am Seitenleitwerk */
      if (T.art === "slw") { const P = tp(T); if (!P.length) return; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < P.length; i += 3) { y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); } const id = kasten(T, [y0, (y0 + y1) / 2, y1].map((y) => schnitt(P, y, 1, 2, 0, 0.5)), 1, 2, 0, 0.6); T.sbE = id; link(id[0], nahe(id[0], "rumpf"), 8, 0.7); }
      if (T.art === "tw") {
        const bb = new THREE.Box3(); T.tr.traverse((o) => { if (o.isMesh && o.geometry && !(o.material && o.material.transparent)) { o.updateWorldMatrix(true, false); const m = new THREE.Matrix4().copy(this.F.P.group.matrixWorld).invert().multiply(o.matrixWorld); o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(m)); } }); if (bb.isEmpty()) return;
        const mk = (z) => ({ a: z + cg[2], u0: bb.min.x + cg[0], u1: bb.max.x + cg[0], v0: bb.min.y + cg[1], v1: bb.max.y + cg[1] }), id = kasten(T, [mk(bb.min.z), mk(bb.max.z)], 2, 0, 1, 0.8); T.sbE = id;
        const p = T.parent; let ziel = -1; if (p && p.art === "fluegel") { const c = this.mitteVon(E[id[0]]); let bd = 1e9; this.wid[p.seite].forEach((e) => { const d = Math.abs(this.mitteVon(E[e]).x - c.x); if (d < bd) { bd = d; ziel = e; } }); } else ziel = nahe(id[0], "rumpf"); if (ziel >= 0) link(id[0], ziel, 8, 0.8);
      }
    });
    this.nE = E.length;
  }
  mitteVon(e) { const c = v3(); e.k.forEach((k) => { const K = this.K[k]; c.x += K[0]; c.y += K[1]; c.z += K[2]; }); return c.multiplyScalar(1 / e.k.length); }
  // ================= Netz =================
  /* Lage eines Punkts (Körper-Koordinaten rel. zum Schwerpunkt) im Element e → [s, u, v]; exakt umkehrbar mit den Eckpunkten */
  einbetten(e, x, y, z, out) {
    const E = this.E[e], K = this.K, k = E.k;
    if (E.art === "r") {
      const A = K[k[0]], B = K[k[3]], s = clamp((z - A[2]) / (B[2] - A[2]), -0.6, 1.6), m = (a, b, i) => K[k[a]][i] + (K[k[b]][i] - K[k[a]][i]) * s;
      const cx = m(0, 3, 0), cy = m(0, 3, 1), ax = m(1, 4, 0) - cx, ay = m(1, 4, 1) - cy, bx = m(2, 5, 0) - cx, by = m(2, 5, 1) - cy, px = x - cx, py = y - cy, det = ax * by - ay * bx;
      out[0] = s; out[1] = (px * by - py * bx) / det; out[2] = (ax * py - ay * px) / det; return out;
    }
    const cg = this.F.M.cg, p = [x + cg[0], y + cg[1], z + cg[2]], S = E.S, s = (p[E.ax] - S[0].a) / (S[1].a - S[0].a), l = (a, b) => a + (b - a) * s, u0 = l(S[0].U[0], S[1].U[0]), u1 = l(S[0].U[1], S[1].U[1]), w0 = l(S[0].V[0], S[1].V[0]), w1 = l(S[0].V[1], S[1].V[1]);
    out[0] = s; out[1] = (p[E.ua] - u0) / (u1 - u0); out[2] = (p[E.va] - w0) / (w1 - w0); return out;
  }
  /* Element für einen Punkt des Bauteils T */
  elementFuer(T, x, y, z, wc) {
    const cg = this.F.M.cg;
    if (wc) return this.wc;
    if (T.art === "rumpf") {
      const zz = z + cg[2], st = this.st; let i = 0; while (i < st.length - 2 && zz > st[i + 1]) i++;
      const A = this.K[this.E[this.rid[i][0]].k[0]], B = this.K[this.E[this.rid[i][0]].k[3]], s = clamp((zz - st[i]) / (st[i + 1] - st[i]), 0, 1), cy = A[1] + (B[1] - A[1]) * s, o = this.K[this.E[this.rid[i][1]].k[2]], rx = Math.max(0.3, Math.abs(o[0])) / Math.sin(Math.PI / 3), ry = Math.max(0.3, Math.abs(this.K[this.E[this.rid[i][0]].k[1]][1] - A[1]));
      let a = Math.atan2((y - cy) / ry, x / rx) + Math.PI / 2; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return this.rid[i][Math.min(SEK - 1, Math.floor(a / (2 * Math.PI / SEK)))];
    }
    if (T.art === "fluegel") { const xx = Math.abs(x + cg[0]); let i = 0; while (i < this.xs.length - 2 && xx > this.xs[i + 1]) i++; return this.wid[T.seite][i]; }
    if (!T.sbE) return -1; if (T.sbE.length === 1) return T.sbE[0]; let be = -1, bd = 1e9; const E0 = this.E[T.sbE[0]], c = [x, y, z][E0.ax] + cg[E0.ax]; T.sbE.forEach((e) => { const S = this.E[e].S, d = Math.abs(c - (S[0].a + S[1].a) / 2); if (d < bd) { bd = d; be = e; } }); return be;
  }
  netz() {
    const Z = this.Z, cg = this.F.M.cg, grpI = new THREE.Matrix4(); this.F.P.group.updateMatrixWorld(true); grpI.copy(this.F.P.group.matrixWorld).invert();
    const B = new Map(); this.tex = new THREE.DataTexture(new Float32Array(TW * this.nE * 4), TW, this.nE, THREE.RGBAFormat, THREE.FloatType); this.uni = { value: this.tex };
    const key = (m) => [m.type, m.color && m.color.getHex(), m.roughness, m.metalness, m.emissive && m.emissive.getHex(), m.emissiveIntensity, m.envMapIntensity, m.vertexColors].join();
    const cutR = this.st.slice(1, -1).map((z) => z - cg[2]), cutW = this.xs.slice(1, -1).map((x) => -x).reverse().concat(this.xs.slice(1, -1));
    const M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), va = v3(), out = [0, 0, 0];
    Z.teile.forEach((T) => {
      if (T.art === "bein") return;
      T.tr.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.normal) return; const mats = [].concat(o.material); if (mats[0].transparent) return;
        o.updateWorldMatrix(true, false); M.multiplyMatrices(grpI, o.matrixWorld); N3.getNormalMatrix(M);
        const wc = T === Z.root && T.geos.length > 1 && T.geos.findIndex((q) => q.g === o.geometry) === 1, g = o.geometry, P = g.attributes.position.array, Nn = g.attributes.normal.array, I = g.index;
        const groups = g.groups.length ? g.groups : [{ start: 0, count: I ? I.count : P.length / 3, materialIndex: 0 }], cuts = T.art === "rumpf" && !wc ? cutR : T.art === "fluegel" ? cutW : null, ax = T.art === "fluegel" ? 0 : 2;
        groups.forEach((gr) => {
          const m = mats[gr.materialIndex] || mats[0], ky = key(m); let b = B.get(ky); if (!b) B.set(ky, (b = { m: m, p: [], n: [], s: [], rg: [] })); const r0 = b.p.length / 3;
          const tri = (V) => {   /* V: 3 × [x,y,z,nx,ny,nz] */
            const cx = (V[0][0] + V[1][0] + V[2][0]) / 3, cy = (V[0][1] + V[1][1] + V[2][1]) / 3, cz = (V[0][2] + V[1][2] + V[2][2]) / 3, e = this.elementFuer(T, cx, cy, cz, wc); if (e < 0) return;
            V.forEach((v) => { this.einbetten(e, v[0], v[1], v[2], out); b.p.push(v[0], v[1], v[2]); b.n.push(v[3], v[4], v[5]); b.s.push(out[0], out[1], out[2], e + (this.E[e].art === "k" ? 0.5 : 0)); });
          };
          for (let t = gr.start; t < gr.start + gr.count; t += 3) {
            const V = [0, 1, 2].map((c) => { const i = (I ? I.array[t + c] : t + c) * 3; va.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(M); const r = [va.x, va.y, va.z]; va.set(Nn[i], Nn[i + 1], Nn[i + 2]).applyMatrix3(N3).normalize(); r.push(va.x, va.y, va.z); return r; });
            if (!cuts) { tri(V); continue; }
            const lo = Math.min(V[0][ax], V[1][ax], V[2][ax]), hi = Math.max(V[0][ax], V[1][ax], V[2][ax]); let poly = V, fertig = false;
            for (const c of cuts) {   /* von unten nach oben Scheiben abschneiden */
              if (c <= lo + 1e-4) continue; if (c >= hi - 1e-4) break;
              const u = [], ob = []; for (let i = 0; i < poly.length; i++) { const A = poly[i], C = poly[(i + 1) % poly.length], da = A[ax] - c, db = C[ax] - c; if (da <= 1e-5) u.push(A); if (da >= -1e-5) ob.push(A); if ((da < -1e-5 && db > 1e-5) || (da > 1e-5 && db < -1e-5)) { const f = da / (da - db), X = A.map((q, k) => q + (C[k] - q) * f); u.push(X); ob.push(X); } }
              for (let i = 1; i < u.length - 1; i++) tri([u[0], u[i], u[i + 1]]); poly = ob; if (poly.length < 3) { fertig = true; break; }
            }
            if (!fertig) for (let i = 1; i < poly.length - 1; i++) tri([poly[0], poly[i], poly[i + 1]]);
          }
          b.rg.push({ a: r0, n: b.p.length / 3 - r0, T: T, an: o.userData.an || null });
        });
      });
    });
    let n = 0; B.forEach((b) => { n += b.p.length / 3; }); const p = new Float32Array(n * 3), nn = new Float32Array(n * 3), s = new Float32Array(n * 4), g = new THREE.BufferGeometry(), mats = []; let o = 0; this.rg = [];
    B.forEach((b) => { p.set(b.p, o * 3); nn.set(b.n, o * 3); s.set(b.s, o * 4); const c = b.p.length / 3; g.addGroup(o, c, mats.length); b.rg.forEach((r) => { r.a += o; this.rg.push(r); }); o += c; const m = b.m.clone(); m.side = THREE.DoubleSide; m.flatShading = false; mats.push(patch(m, this.uni, false)); });
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nn, 3)); g.setAttribute("aS", new THREE.BufferAttribute(s, 4)); this.s0 = s.slice(); this.geo = g;
    this.mesh = new THREE.Mesh(g, mats); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.userData.noProbe = true;
    this.mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), this.uni, true);
    this.mesh.position.set(0, -4000, 0); this.F.eng.scene.add(this.mesh);   /* sichtbar unter der Welt: so werden die Shader schon beim Start übersetzt */
    this.warm = 3;
  }
  speicher() {
    const nE = this.nE, nmax = this.K.length + nE * 8; this.nmax = nmax; let nB = 0; this.E.forEach((e) => { nB += e.k.length === 6 ? 15 : 28; }); this.nBe = nB; this.link.forEach((l) => { l.b0 = nB; nB += l.n * 2; }); this.nB = nB;
    const f = (n) => new Float64Array(n); this.x = f(nmax * 3); this.x0 = f(nmax * 3); this.v = f(nmax * 3); this.w = f(nmax); this.mk = f(nmax); this.off = f(nmax); this.gh = f(nmax); this.gnx = f(nmax); this.gnz = f(nmax); this.gt = new Uint8Array(nmax); this.gr = f(nmax); this.roll = f(nmax); this.nahe = new Uint8Array(nmax); this.fk = f(nmax); this.schl = new Uint8Array(nmax);
    this.cn = new Int32Array(nE * 8).fill(-1); this.bA = new Int32Array(nB); this.bB = new Int32Array(nB); this.bnA = new Int32Array(nB); this.bnB = new Int32Array(nB); this.bL = f(nB); this.bL0 = f(nB); this.bF = f(nB); this.bT = new Uint8Array(nB); this.bE = new Int32Array(nB);   /* bT: 0 längs, 1 quer, 2 Verbindung, 255 aus */
    this.zug = f(nE); this.zugQ = f(nE); this.stau = f(nE); this.dn = f(nmax);
  }
  // ================= Übergabe starr → verformbar =================
  start() {
    const F = this.F, Z = this.Z, E = this.E, q = F.q, p = F.p, wW = v3().copy(F.w).applyQuaternion(q), fl = F.P.flex; this.samen = Math.random() * 1000; this.O = p.clone(); this.t0 = F.simT; this.an = true; this.wach = true; this.bruch = 0; this.rec = { t: [], d: [] }; this.recT = -1; this.ruheT = 0; this.stuecke = 1;
    /* Klappenstellung, Flügelbiegung und vorhandene Dellen ins Netz übernehmen */
    this.anpassen();
    const n0 = this.K.length; this.nK = n0; const a = v3(), r = v3(), pf = this.K.map((K) => K);
    this.x.fill(0); this.mk.fill(0); this.zug.fill(0); this.zugQ.fill(0); this.stau.fill(0); this.dn.fill(0); this.schl.fill(0); this.fk.fill(0); this.gh.fill(0); this.v.fill(0); this.off.fill(0); this.letzt = [];
    for (let i = 0; i < n0; i++) { const K = pf[i], fy = fl && K.fl ? fl.defAt(K[0]) : 0; a.set(K[0], K[1] + fy, K[2]).applyQuaternion(q); this.x[i * 3] = a.x; this.x[i * 3 + 1] = a.y; this.x[i * 3 + 2] = a.z; r.crossVectors(wW, a).add(F.v); this.v[i * 3] = r.x; this.v[i * 3 + 1] = r.y; this.v[i * 3 + 2] = r.z; this.off[i] = K[3]; }
    // Massen
    const fuel = F.fuel * 0.8, cnt = new Map(); E.forEach((e) => { e.akt = !e.T.weg; if (!e.akt) return; const k = e.T.id + (e.wc ? "c" : ""); cnt.set(k, (cnt.get(k) || 0) + e.teil); });
    E.forEach((e, i) => {
      const T = e.T; for (let c = 0; c < 8; c++) this.cn[i * 8 + c] = c < e.k.length ? e.k[c] : -1; if (!e.akt) { e.m = 0; return; }
      const M = T.art === "rumpf" ? (e.wc ? T.mass * 0.25 + T.fuelS * fuel : T.mass * (T === Z.root ? 0.75 : 1) + T.pay) : T.mass + T.fuelS * fuel; e.m = Math.max(60, M * e.teil / cnt.get(T.id + (e.wc ? "c" : "")));
      if (T.art === "rumpf" && !e.wc) { [0, 3].forEach((c) => { this.mk[e.k[c]] += e.m * 0.2; }); [1, 2, 4, 5].forEach((c) => { this.mk[e.k[c]] += e.m * 0.15; }); } else e.k.forEach((k) => { this.mk[k] += e.m / 8; });
    });
    for (let i = 0; i < n0; i++) { this.w[i] = this.mk[i] > 0 ? 1 / Math.max(25, this.mk[i]) : 0; if (!this.w[i]) this.schl[i] = 1; }
    // Stäbe
    const Mg = (F.masse - Z.mWeg) * G, hf = Z.huelle || 1, KL = SBW.kl * Mg / 54 * hf, KQ = SBW.kq * Mg / 60 * hf;   /* hf (v0.54): Rumpffestigkeit */
     let b = 0;
    E.forEach((e, i) => {
      const pr = e.k.length === 6 ? P6 : P8, st = e.akt;
      pr.forEach((P) => {
        const lang = e.k.length === 6 ? (P[0] < 3) !== (P[1] < 3) : (P[0] < 4) !== (P[1] < 4); this.bA[b] = i * 8 + P[0]; this.bB[b] = i * 8 + P[1]; this.bE[b] = i; this.bT[b] = st ? (lang ? 0 : 1) : 255;
        let Fy; if (e.art === "r") { const sk = clamp(e.ra, 0.45, 1.1) * (0.85 + 0.3 * hash(this.samen + i)); Fy = (lang ? KL : KQ) * sk; }
        else if (e.T.art === "tw") Fy = 30 * e.m * G; else { const dick = Math.max(0.5, e.S[0].V[1] - e.S[0].V[0]); Fy = e.wc ? 2.5 * Mg : (e.T.Mlim || 1e6) / dick / SBW.wing; }
        this.bF[b] = Fy; b++;
      });
    });
    this.link.forEach((l, li) => {
      const A = E[l.a], B = E[l.b], ok = A.akt && B.akt; l.ab = !ok; const mk = Math.min(A.T.m0S || A.m, 0.35 * F.masse), Fy = (A.wc ? 5 * Mg / 12 : A.T.art === "tw" ? 9 * A.T.mass * G : Math.max(6 * mk * G, (A.T.Mlim || 0) / 1.2)) * l.f / l.n;
      for (let c = 0; c < l.n; c++) {   /* jede Ecke des Anbauteils an die zwei nächsten Ecken des Trägers */
        const cA = A.k.length === 8 ? (l.n === 8 ? c : [0, 3, 4, 7][c]) : c, na = A.k[cA], d = B.k.map((k, kc) => [Math.hypot(this.K[k][0] - this.K[na][0], this.K[k][1] - this.K[na][1], this.K[k][2] - this.K[na][2]), kc]).sort((x, y) => x[0] - y[0]);
        for (let h = 0; h < 2; h++) { this.bA[b] = l.a * 8 + cA; this.bB[b] = l.b * 8 + d[(h + c) % 4][1]; this.bE[b] = li; this.bT[b] = ok ? 2 : 255; this.bF[b] = Fy; b++; }
      }
    });
    for (let i = 0; i < this.nB; i++) { const A = this.bnA[i] = this.cn[this.bA[i]], B = this.bnB[i] = this.cn[this.bB[i]]; const dx = this.x[A * 3] - this.x[B * 3], dy = this.x[A * 3 + 1] - this.x[B * 3 + 1], dz = this.x[A * 3 + 2] - this.x[B * 3 + 2]; this.bL[i] = this.bL0[i] = Math.max(0.05, Math.hypot(dx, dy, dz)); }
    /* Schwachstellen: meist hat der Rumpf 1–2 Ringe, die unter Biegung zuerst nachgeben (jedes Mal andere). Je härter der Aufschlag, desto spröder das Ganze. */
    const hart = this.hart = Math.max(0, Math.min(1, (((Z.weich && Z.weich.vn) || 0) / Math.sqrt(hf) - 14) / 42)), nr = E.reduce((m, e) => (e.art === "r" ? Math.max(m, e.i) : m), 0), u = Math.random(), sw = new Set(); for (let k = u < 0.2 * hf ? 0 : u < 0.65 * Math.sqrt(hf) ? 1 : 2; k > 0; k--) sw.add(2 + Math.floor(Math.random() * Math.max(1, nr - 4))); this.schwach = sw; this.rz = new Array(nr + 2).fill(0);
    this.naht.forEach((s, i) => { s.ab = !(E[s.a].akt && E[s.b].akt); const h = hash(this.samen * 1.7 + i * 3.1), h2 = hash(this.samen + i * 7.7); s.tau = (s.art === "ring" ? 0.075 + 0.26 * h * h : s.art === "seite" ? 0.16 + 0.55 * h : 0.05 + 0.12 * h) * s.f * SBW.tau; s.kr = h2 < 0.3 + 0.4 * hart ? 0.55 + 0.4 * h - 0.2 * hart : 9; if (s.art === "ring" && sw.has(E[s.a].i)) { s.tau = (0.028 + 0.03 * h) * SBW.tau / 0.55; s.kr = 0.4 + 0.2 * h; } s.tau *= 1 - 0.6 * hart; if (s.art === "ring" || s.art === "seite") { const w = Math.pow(hf, 0.8); s.tau *= w; if (s.kr < 9) s.kr = hf >= 3 ? 9 : s.kr * w; } });   /* tau = Bruchdehnung, kr = Stauchung, ab der die Naht aufplatzt (nur manche) */
    this.inz = []; E.forEach((e, i) => { e.k.forEach((k) => { (this.inz[k] || (this.inz[k] = [])).push(i); }); }); this.nE2 = new Map(); this.naht.forEach((s, i) => { this.nE2.set(s.a * 4096 + s.b, i); this.nE2.set(s.b * 4096 + s.a, i); }); this.nn = E.map(() => []); this.naht.forEach((s, i) => { this.nn[s.a].push(i); this.nn[s.b].push(i); });
    Z.rumpf.forEach((T) => { T.sv = null; T.sg = 1; }); this.gruppen(); this.zeigen(true); this.textur();
  }
  /* Netz-Punkte mit Klappenwinkel und Dellen neu einbetten (Grundzustand: s0) */
  anpassen() {
    const S = this.geo.attributes.aS, s = S.array, P = this.geo.attributes.position.array, cg = this.F.M.cg, o = [0, 0, 0], q = v3(), d = v3(), ax = v3(); s.set(this.s0);
    this.rg.forEach((r) => {
      if (r.T.weg) return; const an = r.an, pts = r.T.dellt ? r.T.pts.filter((pt) => pt.D.lengthSq() > 1e-4) : []; if (!an && !pts.length) return;
      const U = an && an.uni; if (an && Math.abs(U.ang.value) + Math.abs(U.angR.value) + Math.abs(U.sl.value) < 1e-3 && !pts.length) return;
      for (let i = r.a; i < r.a + r.n; i++) {
        let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (an) { const mx = x + cg[0], sg = mx < 0 ? -1 : 1; q.set(mx * sg, y + cg[1], z + cg[2]); ax.copy(U.axD.value); q.sub(U.axP.value).applyAxisAngle(ax, sg > 0 ? U.ang.value : U.angR.value).add(U.axP.value); q.z -= U.sl.value; x = q.x * sg - cg[0]; y = q.y - cg[1]; z = q.z - cg[2]; }
        for (const pt of pts) { const R2 = r.T.A.r * r.T.A.r, d2 = (P[i * 3] - pt.p0.x) ** 2 + (P[i * 3 + 1] - pt.p0.y) ** 2 + (P[i * 3 + 2] - pt.p0.z) ** 2; if (d2 < R2) { const f = (1 - d2 / R2) ** 2; d.copy(pt.D).multiplyScalar(f); x += d.x; y += d.y; z += d.z; } }
        this.einbetten(Math.floor(s[i * 4 + 3]), x, y, z, o); s[i * 4] = o[0]; s[i * 4 + 1] = o[1]; s[i * 4 + 2] = o[2];
      }
    });
    S.needsUpdate = true;
  }
  // ================= Brechen =================
  brechen(ni) {
    const N = this.naht[ni]; if (N.ab) return false; N.ab = true; this.bruch++; if (N.art === "ring" && this.rz) this.rz[this.E[N.a].i]++; const ca = this.cn;
    const nodes = new Set(); for (let c = 0; c < 8; c++) { const k = ca[N.a * 8 + c]; if (k < 0) continue; for (let d = 0; d < 8; d++) if (ca[N.b * 8 + d] === k) nodes.add(k); }
    nodes.forEach((k) => {
      const L = this.inz[k]; if (!L || L.length < 2) return; const par = L.map((e, i) => i), find = (i) => { while (par[i] !== i) i = par[i]; return i; };
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const s = this.nE2.get(L[i] * 4096 + L[j]); if (s != null && !this.naht[s].ab) par[find(i)] = find(j); }
      const root = find(0), neu = new Map();
      for (let i = 0; i < L.length; i++) { const r = find(i); if (r === root) continue; if (!neu.has(r)) { if (this.nK >= this.nmax) return; const m = this.nK++; neu.set(r, m); for (let c = 0; c < 3; c++) { this.x[m * 3 + c] = this.x[k * 3 + c]; this.x0[m * 3 + c] = this.x0[k * 3 + c]; this.v[m * 3 + c] = this.v[k * 3 + c]; } this.off[m] = this.off[k]; this.gh[m] = this.gh[k]; this.gnx[m] = this.gnx[k]; this.gnz[m] = this.gnz[k]; this.gt[m] = this.gt[k]; this.nahe[m] = this.nahe[k]; this.dn[m] = this.dn[k]; this.schl[m] = 0; this.inz[m] = []; } const m = neu.get(r), e = L[i]; this.inz[m].push(e); for (let c = 0; c < 8; c++) if (ca[e * 8 + c] === k) ca[e * 8 + c] = m; }
      if (!neu.size) return; this.inz[k] = L.filter((e, i) => find(i) === root);
      [k].concat(Array.from(neu.values())).forEach((m) => { let s = 0; this.inz[m].forEach((e) => { s += this.E[e].m / this.E[e].k.length; }); this.mk[m] = s; this.w[m] = 1 / Math.max(25, s); });
    });
    this.neuV = true; const F = this.F, c = this.eort(N.a, v3()); this.Z.riss(c, F.v, N.art, N.a, N.b); return true;
  }
  linkAb(li) { const l = this.link[li]; if (l.ab) return; l.ab = true; for (let i = l.b0; i < l.b0 + l.n * 2; i++) this.bT[i] = 255; this.neuV = true; this.Z.riss(this.eort(l.a, v3()), this.F.v, "link", l.a, l.b); }
  /* zusammenhängende Stücke (über heile Nähte und Verbindungen) */
  gruppen() {
    const E = this.E, par = E.map((e, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    this.naht.forEach((s) => { if (!s.ab) par[find(s.a)] = find(s.b); });
    const lw = new Map(); this.link.forEach((l) => { if (!l.ab) { const k = l.a; lw.set(k, (lw.get(k) || 0) + 1); par[find(l.a)] = find(l.b); } });
    const G2 = new Map(); E.forEach((e, i) => { if (!e.akt) { e.g = -1; return; } const r = find(i); let g = G2.get(r); if (!g) G2.set(r, (g = { id: r, m: 0, e: [], ruhe: 0, schl: false })); g.m += e.m; g.e.push(i); e.g = r; });
    this.G = Array.from(G2.values()).sort((a, b) => b.m - a.m); this.stuecke = this.G.length; for (let i = 0; i < this.nB; i++) { if (this.bT[i] === 255) continue; this.bnA[i] = this.cn[this.bA[i]]; this.bnB[i] = this.cn[this.bB[i]]; } this.neuV = false;
  }
  // ================= Rechnen =================
  /* dt = Bildzeit. ground: F.world.ground */
  schritt(dt) {
    if (!this.wach || dt <= 0) return; const F = this.F, Z = this.Z, W = F.world, n = 8, h = dt / n, T = this.tmp || (this.tmp = {}), O = this.O, x = this.x, v = this.v, x0 = this.x0, w = this.w, nK = this.nK;
    const g = T.g || (T.g = {}), hb = Z.hind, hk = []; this.fk.fill(0);
    let vm = 0; for (let i = 0; i < nK; i++) if (!this.schl[i]) vm = Math.max(vm, Math.abs(v[i * 3]) + Math.abs(v[i * 3 + 1]) + Math.abs(v[i * 3 + 2]));
    for (let i = 0; i < nK; i++) {
      if (this.schl[i]) continue; const o = i * 3, wx = x[o] + O.x, wy = x[o + 1] + O.y, wz = x[o + 2] + O.z; this.nahe[i] = 0; const reich = 3 + vm * dt * 1.5;
      if (this.gh[i] === 0 || wy - this.gh[i] < reich + 25 || (this.takt = (this.takt || 0) + 1) % 8 === 0) { W.ground(wx, wz, g, wy + 1.5); this.gh[i] = g.h; const ny = g.n ? Math.max(0.3, g.n.y) : 1; this.gnx[i] = g.n ? g.n.x / ny : 0; this.gnz[i] = g.n ? g.n.z / ny : 0; this.gt[i] = g.kind && g.kind !== "terrain" ? 1 : 0; }
      this.nahe[i] = wy - this.gh[i] < reich ? 1 : 0;
      /* Erdboden ist nicht überall gleich: an manchen Stellen gräbt sich ein Teil fest und reißt den Rumpf herum (biegt und bricht ihn) */
      if (!this.gt[i]) { const u = Math.sin(wx * 0.23 + this.samen) * Math.sin(wz * 0.19 - this.samen * 1.3) + 0.4 * Math.sin(wx * 0.61 + wz * 0.47); this.gr[i] = SBW.grab * (i < this.nBug && i >= this.nBug0 ? SBW.bug : 1) * (0.7 + (u > 0.55 ? 9 * (u - 0.55) + 1.5 : 0)); }
      const mg = 2 + vm * dt * 1.5; for (let k = 0; k < hb.length; k++) { const ob = hb[k]; if (ob.weg) continue; if (ob.typ === "baum") { const r = ob.rs + mg; if ((wx - ob.x) ** 2 + (wz - ob.z) ** 2 < r * r && wy < ob.y0 + ob.h + mg) hk.push(i, k); } else { const dx = wx - ob.x, dz = wz - ob.z, u = dx * ob.c - dz * ob.s, q = dx * ob.s + dz * ob.c; if (u > ob.u0 - mg && u < ob.u1 + mg && q > ob.v0 - mg && q < ob.v1 + mg && wy < ob.y1 + mg) hk.push(i, k); } }
    }
    const gx = T.gx || (T.gx = new Float64Array(this.nmax * 2)); for (let i = 0; i < nK; i++) { gx[i * 2] = x[i * 3]; gx[i * 2 + 1] = x[i * 3 + 2]; }
    const hit = T.hit || (T.hit = { n: v3(), pen: 0, krone: false }), Pw = T.pw || (T.pw = v3()), bT = this.bT, bA = this.bnA, bB = this.bnB, bL = this.bL, bL0 = this.bL0, bF = this.bF, bE = this.bE, hh = h * h;
    const wp = Z.wp, na = wp.da; if (na) wp.sbVorbereiten(this);   /* v0.39.9: Wasser */
    const maxSt = SBW.max * (0.8 + 0.6 * hash(this.samen + 5) + 1.1 * (this.hart || 0));
    for (let s = 0; s < n; s++) {
      const N = this.nK; if (na) wp.sbKnoten(this, h);
      for (let i = 0; i < N; i++) {
        if (this.schl[i]) continue; const o = i * 3; v[o + 1] -= G * h; const sp = Math.sqrt(v[o] * v[o] + v[o + 1] * v[o + 1] + v[o + 2] * v[o + 2]), d = Math.exp(-h * (0.02 + 0.0016 * sp)); v[o] *= d; v[o + 1] *= d; v[o + 2] *= d;
        x0[o] = x[o]; x0[o + 1] = x[o + 1]; x0[o + 2] = x[o + 2]; x[o] += v[o] * h; x[o + 1] += v[o + 1] * h; x[o + 2] += v[o + 2] * h;
      }
      /* Stäbe: Abstand halten, höchstens mit der Fließkraft; was darüber liegt, verformt bleibend */
      /* vorwärts und rückwärts in einem Teilschritt: nur so bleibt die Rechnung stabil (eine Richtung allein schaukelt sich auf) */
      for (let q = 0, nq = this.nB * 2; q < nq; q++) {
        const b = q < this.nB ? q : nq - 1 - q, ty = bT[b]; if (ty === 255) continue; const A = bA[b], B = bB[b]; if (this.schl[A] && this.schl[B]) continue; const wa = w[A], wb = w[B], ws = wa + wb; if (ws === 0) continue; const a3 = A * 3, b3 = B * 3;
        const dx = x[a3] - x[b3], dy = x[a3 + 1] - x[b3 + 1], dz = x[a3 + 2] - x[b3 + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; let C = l - bL[b]; const mx = bF[b] * hh * ws;
        if (C > mx || C < -mx) {   /* Fließen */
          const voll = C, mn = 0.28 * bL0[b]; let r = C > 0 ? mx : -mx; let L2 = bL[b] + (voll - r) * SBW.form; if (L2 < mn) { L2 = mn; r = l - mn; } bL[b] = L2; C = r; const st = (L2 - bL0[b]) / bL0[b];
          if (ty === 2) { if (st > 0.3 || st < -0.55) this.linkAb(bE[b]); }
          else { const e = bE[b]; if (st > 0) { if (ty === 0) { if (st > this.zug[e]) this.zug[e] = st; } else if (st > this.zugQ[e]) this.zugQ[e] = st; } else if (-st > this.stau[e]) this.stau[e] = -st; this.heiss = true; }
        }
        const k = C / l / ws; x[a3] -= dx * k * wa; x[a3 + 1] -= dy * k * wa; x[a3 + 2] -= dz * k * wa; x[b3] += dx * k * wb; x[b3 + 1] += dy * k * wb; x[b3 + 2] += dz * k * wb;
      }
      /* Boden: Tempo in den Boden hinein wird aufgehoben (kein Rückprall), Reibung bis mu × Andruck; Erde bremst zusätzlich (Teile graben sich ein).
         Wer schon zu tief steckt, wird langsam herausgehoben, ohne Tempo zu bekommen – sonst würden Trümmer hochkatapultiert */
      for (let i = 0; i < N; i++) {
        if (!this.nahe[i] || this.schl[i]) continue; const o = i * 3, ax = this.gt[i], tief = this.gh[i] - O.y - (x[o] - gx[i * 2]) * this.gnx[i] - (x[o + 2] - gx[i * 2 + 1]) * this.gnz[i] - (ax ? 0 : SBW.sink) - this.off[i] - x[o + 1]; if (tief <= 0) continue;
        let tx = x[o] - x0[o], tz = x[o + 2] - x0[o + 2]; const ty = -(tx * this.gnx[i] + tz * this.gnz[i]), dy = x[o + 1] - x0[o + 1], pen = Math.max(0, ty - dy), tl = Math.sqrt(tx * tx + tz * tz + ty * ty);
        const raus = Math.min(tief, pen + 0.006 + 0.1 * tl); x[o + 1] += raus; let f = 0; if (tl > 1e-9) f = Math.min(1, (ax ? SBW.muA : SBW.muE) * pen / tl + (ax ? 0 : h * this.gr[i]) + h * this.roll[i]);
        x[o] -= tx * f; x[o + 2] -= tz * f; const vy = pen > 0 ? ty * (1 - f) : dy; x0[o + 1] = x[o + 1] - vy; this.fk[i] += pen / hh / w[i];
      }
      /* Häuser, Objekte, Baumstämme */
      for (let q = 0; q < hk.length; q += 2) {
        const i = hk[q], ob = hb[hk[q + 1]]; if (ob.weg || this.schl[i]) continue; const o = i * 3; Pw.set(x[o] + O.x, x[o + 1] + O.y, x[o + 2] + O.z); const H = Z.hindKontakt(ob, Pw, hit); if (!H || H.krone) continue; let tx = x[o] - x0[o], ty = x[o + 1] - x0[o + 1], tz = x[o + 2] - x0[o + 2]; const vn = tx * H.n.x + ty * H.n.y + tz * H.n.z; let dv = Math.max(0, -vn), fest = true;
        if (ob.cap < Infinity) { const mx = ob.cap * hh * w[i] * 4; if (dv > mx) { dv = mx; fest = false; T.bv = (T.bv || v3()).set(v[o], v[o + 1], v[o + 2]); Z.baumFaellt(ob, T.bv); } }
        const raus = fest ? Math.min(H.pen, dv + 0.02) : dv; tx -= H.n.x * vn; ty -= H.n.y * vn; tz -= H.n.z * vn; const tl = Math.hypot(tx, ty, tz), f = tl > 1e-9 ? Math.min(1, 0.6 * dv / tl) : 0, nv = vn + dv; this.fk[i] += dv / hh / w[i];
        x[o] += H.n.x * raus; x[o + 1] += H.n.y * raus; x[o + 2] += H.n.z * raus; x0[o] = x[o] - tx * (1 - f) - H.n.x * nv; x0[o + 1] = x[o + 1] - ty * (1 - f) - H.n.y * nv; x0[o + 2] = x[o + 2] - tz * (1 - f) - H.n.z * nv;
      }
      const ih = 1 / h; for (let i = 0; i < N; i++) { if (this.schl[i]) continue; const o = i * 3; v[o] = (x[o] - x0[o]) * ih; v[o + 1] = (x[o + 1] - x0[o + 1]) * ih; v[o + 2] = (x[o + 2] - x0[o + 2]) * ih; }
      if (this.heiss) {   /* Nähte prüfen */
        this.heiss = false; const zu = this.stuecke > maxSt ? 3 : this.stuecke > maxSt * 0.6 ? 1.6 : 1; let br = 0;
        for (let i = 0; i < this.naht.length && br < 5; i++) {
          const S = this.naht[i]; if (S.ab) continue; const a = S.a, b = S.b, zg = S.art === "seite" ? Math.max(this.zugQ[a], this.zugQ[b]) : Math.max(this.zug[a], this.zug[b]), sg = Math.max(this.stau[a], this.stau[b]);
          let tau = S.tau * zu; if (S.art === "ring") { const m = this.nn[a].reduce((q, k) => q + (this.naht[k].art === "seite" && this.nachbarAb(k, a, b) ? 1 : 0), 0); tau *= m ? 0.6 : 1; const c = this.rz[this.E[a].i]; if (c > 1) tau *= this.schwach.has(this.E[a].i) ? [0.3, 0.16, 0.08, 0.04][Math.min(3, c - 2)] : 1 - 0.13 * c; }   /* Risse wandern weiter */
          if (zg > tau || sg > S.kr * zu) { this.brechen(i); br++; }
        }
      }
      if (this.neuV) this.gruppen();
    }
    this.nachher(dt);
  }
  /* Ist neben der Ringnaht a|b schon die Naht im Nachbarsektor (über k) gerissen? */
  nachbarAb(k, a, b) { const s = this.naht[k], a2 = s.a === a ? s.b : s.a, eb = this.E[b], e2 = this.E[a2]; if (e2.art !== "r" || eb.art !== "r") return false; const n = this.nE2.get(a2 * 4096 + this.rid[eb.i][e2.j]); return n != null && this.naht[n].ab; }
  nachher(dt) {
    const F = this.F, Z = this.Z, E = this.E, x = this.x, v = this.v; let wach = false;
    // Schaden je Knoten (fürs Aussehen und die Insassen)
    E.forEach((e, i) => { if (!e.akt) return; const d = clamp(Math.max(this.stau[i] * 1.5, this.zug[i] * 3, this.zugQ[i] * 2.5) * (e.art === "k" ? 1.3 : 1), 0, 1); e.d = d; for (let c = 0; c < 8; c++) { const k = this.cn[i * 8 + c]; if (k >= 0 && d * 0.9 > this.dn[k]) this.dn[k] = d * 0.9; } });
    // Ruhe je Stück
    this.G.forEach((g) => { if (g.schl) return; let m = 0; g.e.forEach((e) => { for (let c = 0; c < 8; c++) { const k = this.cn[e * 8 + c]; if (k >= 0) m = Math.max(m, v[k * 3] ** 2 + v[k * 3 + 1] ** 2 + v[k * 3 + 2] ** 2); } }); const kont = g.e.some((e) => { for (let c = 0; c < 8; c++) { const k = this.cn[e * 8 + c]; if (k >= 0 && this.fk[k] > 0) return true; } return false; }); g.v = Math.sqrt(m); if (Z.wp.da && !kont) g.ruhe = F.simT - this.t0 > 78 ? 1 : 0; else if (kont && m < 0.35 * 0.35) g.ruhe += dt; else if (kont && m < 1.2 * 1.2) g.ruhe += dt * 0.3; else g.ruhe = 0; if (g.ruhe > 0.8) { g.schl = true; g.e.forEach((e) => { for (let c = 0; c < 8; c++) { const k = this.cn[e * 8 + c]; if (k >= 0) { this.schl[k] = 1; v[k * 3] = v[k * 3 + 1] = v[k * 3 + 2] = 0; } } }); } else wach = true; });
    this.G.forEach((g) => { const r = g.e.length < 9 ? 1.5 : 0; g.e.forEach((e) => { for (let c = 0; c < 8; c++) { const k = this.cn[e * 8 + c]; if (k >= 0) this.roll[k] = r; } }); });   /* kleine Stücke rollen nicht ewig weiter */
    this.wach = wach;
    // Hauptstück → Ort/Tempo des Flugzeugs (Kamera, Anzeigen)
    const g = this.haupt && this.G.find((q) => q.e.indexOf(this.haupt) >= 0 && q.m > this.G[0].m * 0.5) || this.G[0]; if (g) {
      this.haupt = this.haupt && g.e.indexOf(this.haupt) >= 0 ? this.haupt : (g.e.find((e) => E[e].art === "r") || g.e[0]); let sx = 0, sy = 0, sz = 0, vx = 0, vy = 0, vz = 0, m = 0; g.e.forEach((e) => { const k = E[e].k.length, me = E[e].m / k; for (let c = 0; c < k; c++) { const n = this.cn[e * 8 + c] * 3; sx += x[n] * me; sy += x[n + 1] * me; sz += x[n + 2] * me; vx += v[n] * me; vy += v[n + 1] * me; vz += v[n + 2] * me; m += me; } });
      const T = this.tmp, P = (T.hp || (T.hp = v3())).set(sx / m + this.O.x, sy / m + this.O.y, sz / m + this.O.z); F.v.set(vx / m, vy / m, vz / m); F.Vair = F.v.length(); F.w.set(0, 0, 0); F.p.addScaledVector(F.v, dt).lerp(P, 1 - Math.exp(-dt * 7)); }
    // Belastung der Insassen je Rumpfstück: Mittelknoten, über 0,15 s gemittelt
    Z.rumpf.forEach((T) => { if (T.weg) return; let n = 0, ax = 0, ay = 0, az = 0, hp = 0, ne = 0, tot = 0; E.forEach((e, i) => { if (e.T !== T || e.art !== "r") return; const k = this.cn[i * 8] * 3; ax += v[k]; ay += v[k + 1]; az += v[k + 2]; n++; hp += e.d || 0; ne++; tot = Math.max(tot, e.d || 0); }); if (!n) return; ax /= n; ay /= n; az /= n; if (T.sv) { const q = Math.hypot((ax - T.sv[0]) / dt, (ay - T.sv[1]) / dt + G, (az - T.sv[2]) / dt) / G; T.sg += (q - T.sg) * Math.min(1, dt / 0.15); T.gPeak = Math.max(T.gPeak, T.sg); Z.gPeak = Math.max(Z.gPeak, T.sg); } T.sv = [ax, ay, az]; T.hp = Math.min(T.hp, 1 - 0.95 * clamp(hp / ne * 1.25, 0, 1)); T.sruhe = Math.hypot(ax, ay, az) < 0.7; });
    this.effekte(dt); this.textur();
    if (F.simT - this.recT >= 1 / 30 - 1e-4 || !this.wach) { this.recT = F.simT; if (this.rec.t.length < 2400) { this.rec.t.push(F.simT); this.rec.d.push(this.tex.image.data.slice()); } }
  }
  /* Schleifspuren, Erde, Funken an den am stärksten belasteten Knoten */
  effekte(dt) {
    const Z = this.Z, F = this.F, fx = Z.fx, v = this.v, x = this.x, O = this.O, tt = F.simT, a = this.tmp.ea || (this.tmp.ea = v3()), b = this.tmp.eb || (this.tmp.eb = v3()); let kr = 0, ru = 0, n = 0; const Mg = F.masse * G;
    for (let i = 0; i < this.nK; i++) {
      const o = i * 3; if (this.fk[i] <= 0 || this.schl[i] || this.gh[i] < Z.wp.wy - 0.3) { this.letzt[i] = null; continue; } const sp = Math.hypot(v[o], v[o + 2]); if (sp < 2.5) { this.letzt[i] = null; continue; } n++; const k = clamp(this.fk[i] / 8 / Mg * 6, 0, 1);
      a.set(x[o] + O.x, this.gh[i] + 0.05, x[o + 2] + O.z); b.set(v[o], v[o + 1], v[o + 2]);
      if (this.gt[i]) { if (Math.random() < dt * 30) fx.funken(a, b, 2 + Math.round(6 * k)); Z.funkenT = 0.3; kr += 0.12 + k; } else { if (Math.random() < dt * 5 * (0.4 + k)) fx.dreck(a, b, 2 + Math.round(4 * k)); Z.dreckT = 0.3; ru += 0.1 + k; }
      const L = this.letzt[i]; if (!L) this.letzt[i] = a.clone(); else if (L.distanceToSquared(a) > 1.4) { fx.spur(L, a, 1.5, this.gt[i] ? "kratzer" : "erde", tt); if (!this.gt[i]) Z.grasQ.push([a.x, a.z, 1.6]); L.copy(a); }
    }
    Z.kratz = (Z.kratz || 0) + Math.min(1, kr * 0.3); Z.rumpel = (Z.rumpel || 0) + Math.min(1, ru * 0.3); void n;
  }
  /* Druckwelle: Knoten wegstoßen, Nähte in der Nähe reißen (kleine Teile) */
  druck(P, k) {
    const R = 9 + 5 * k, cx = P.x - this.O.x, cy = P.y - this.O.y, cz = P.z - this.O.z, D = (o) => Math.hypot(this.x[o] - cx, this.x[o + 1] - cy, this.x[o + 2] - cz); this.wach = true;
    this.naht.forEach((s, i) => { if (s.ab || this.stuecke > 26) return; const d = this.eort(s.a, this.tmp.dp || (this.tmp.dp = v3())).distanceTo(P); if (d < R * 0.45 && Math.random() < 0.45 * k * (1 - d / (R * 0.45))) { this.brechen(i); this.gruppen(); } });
    for (let i = 0; i < this.nK; i++) { const o = i * 3, d = Math.max(1, D(o)); if (d > R || !this.w[i]) continue; const f = 9.5 * k * (1 - d / R) * Math.min(1, 220 * this.w[i]); this.schl[i] = 0; this.v[o] += (this.x[o] - cx) / d * f; this.v[o + 1] += (Math.abs(this.x[o + 1] - cy) / d + 0.35) * f; this.v[o + 2] += (this.x[o + 2] - cz) / d * f; this.dn[i] = Math.max(this.dn[i], clamp(1.1 - d / (R * 0.7), 0, 0.85)); }
    this.G.forEach((g) => { g.schl = false; g.ruhe = 0; g.e.forEach((e) => { for (let c = 0; c < 8; c++) { const q = this.cn[e * 8 + c]; if (q >= 0) this.schl[q] = 0; } }); });
  }
  // ================= Zeichnen =================
  eort(e, out) { const k = this.E[e].k.length; out.set(0, 0, 0); for (let c = 0; c < k; c++) { const n = this.cn[e * 8 + c] * 3; out.x += this.x[n]; out.y += this.x[n + 1]; out.z += this.x[n + 2]; } return out.multiplyScalar(1 / k).add(this.O); }
  textur() {
    const D = this.tex.image.data, E = this.E, x = this.x, cn = this.cn, q = this.tmp && this.tmp.tq || ((this.tmp || (this.tmp = {})).tq = new THREE.Quaternion()), m = this.tmp.tm || (this.tmp.tm = new THREE.Matrix4()), a = this.tmp.ta || (this.tmp.ta = v3()), b = this.tmp.tb || (this.tmp.tb = v3()), c = this.tmp.tc || (this.tmp.tc = v3());
    for (let e = 0; e < E.length; e++) {
      const o = e * TW * 4, X = E[e], n = X.k.length;
      if (!X.akt) { for (let k = 0; k < 8; k++) { D[o + k * 4] = 0; D[o + k * 4 + 1] = -5000; D[o + k * 4 + 2] = 0; D[o + k * 4 + 3] = 0; } D[o + 35] = 1; continue; }
      for (let k = 0; k < n; k++) { const i = cn[e * 8 + k]; D[o + k * 4] = x[i * 3]; D[o + k * 4 + 1] = x[i * 3 + 1]; D[o + k * 4 + 2] = x[i * 3 + 2]; D[o + k * 4 + 3] = this.dn[i]; }
      this.rahmen(e, (k, w) => { const i = cn[e * 8 + k] * 3; w.set(x[i], x[i + 1], x[i + 2]); }, a, b, c, m); q.setFromRotationMatrix(m);
      if (!X.qr) { X.qr = new THREE.Quaternion(); this.rahmen(e, (k, w) => { const K = this.K[X.k[k]]; w.set(K[0], K[1], K[2]); }, a, b, c, m); X.qr.setFromRotationMatrix(m).invert(); }
      q.multiply(X.qr); D[o + 32] = q.x; D[o + 33] = q.y; D[o + 34] = q.z; D[o + 35] = q.w;
    }
    this.tex.needsUpdate = true;
  }
  rahmen(e, P, a, b, c, m) {
    const X = this.E[e], p = this.tmp.rp || (this.tmp.rp = [0, 1, 2, 3, 4, 5, 6, 7].map(v3)), n = X.k.length; for (let k = 0; k < n; k++) P(k, p[k]);
    if (n === 6) { a.copy(p[3]).add(p[4]).add(p[5]).sub(p[0]).sub(p[1]).sub(p[2]); b.copy(p[2]).sub(p[1]).add(p[5]).sub(p[4]); } else { a.copy(p[4]).add(p[5]).add(p[6]).add(p[7]).sub(p[0]).sub(p[1]).sub(p[2]).sub(p[3]); b.copy(p[2]).add(p[3]).add(p[6]).add(p[7]).sub(p[0]).sub(p[1]).sub(p[4]).sub(p[5]); }
    if (a.lengthSq() < 1e-8) a.set(0, 0, 1); a.normalize(); b.addScaledVector(a, -b.dot(a)); if (b.lengthSq() < 1e-8) b.set(1, 0.01, 0).addScaledVector(a, -a.x); b.normalize(); c.crossVectors(a, b); m.makeBasis(a, b, c);
  }
  zeigen(an) { this.zeigt = an; this.mesh.visible = an || this.warm > 0; if (an) this.mesh.position.copy(this.O); else this.mesh.position.set(0, -4000, 0); this.F.P.group.visible = true; this.Z.teile.forEach((T) => { if (T.tr.parent === this.F.P.group) T.tr.visible = !an; }); }
  /* Fester Punkt an Bauteil T (Körper-Koordinaten) → Anker { e, s, u, v } für Feuer und Lecks */
  anker(T, pb) { let e = this.elementFuer(T, pb.x, pb.y, pb.z, false); if (e < 0 || !this.E[e].akt) return null; const o = this.einbetten(e, pb.x, pb.y, pb.z, [0, 0, 0]); return { e: e, s: clamp(o[0], -0.3, 1.3), u: clamp(o[1], -0.5, 1.5), v: clamp(o[2], -0.5, 1.5) }; }
  /* Welt-Ort eines Ankers aus der gezeigten Textur (gilt im Flug und im Replay) */
  ort(A, out) {
    const D = this.tex.image.data, o = A.e * TW * 4, r = [0, 0, 0]; for (let c = 0; c < 3; c++) { const g = (k) => D[o + k * 4 + c]; const l = (a, b, f) => a + (b - a) * f; if (this.E[A.e].k.length === 6) r[c] = l(g(0) + A.u * (g(1) - g(0)) + A.v * (g(2) - g(0)), g(3) + A.u * (g(4) - g(3)) + A.v * (g(5) - g(3)), A.s); else r[c] = l(l(l(g(0), g(1), A.v), l(g(2), g(3), A.v), A.u), l(l(g(4), g(5), A.v), l(g(6), g(7), A.v), A.u), A.s); }
    return out.set(r[0] + this.O.x, r[1] + this.O.y, r[2] + this.O.z);
  }
  /* Replay: Zustand zur Zeit tt zeigen (zwischen zwei Aufnahmen gemischt); vorher wird das starre Flugzeug gezeigt */
  replay(tt) {
    const R = this.rec; if (!this.an || !R.t.length || tt < this.t0) { if (this.zeigt) this.zeigen(false); return false; } if (!this.zeigt) this.zeigen(true);
    let lo = 0, hi = R.t.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.t[m] <= tt) lo = m; else hi = m; } const A = R.d[lo], B = R.d[Math.min(lo + 1, R.d.length - 1)], tb = R.t[Math.min(lo + 1, R.t.length - 1)], f = tb > R.t[lo] ? clamp((tt - R.t[lo]) / (tb - R.t[lo]), 0, 1) : 0, D = this.tex.image.data; if (f <= 0) D.set(A); else for (let i = 0; i < D.length; i++) D[i] = A[i] + (B[i] - A[i]) * f; this.tex.needsUpdate = true; return true;
  }
  replayEnde() { if (!this.an) return; this.zeigen(true); this.textur(); }
  reset() { this.an = false; this.wach = false; this.rec = { t: [], d: [] }; this.haupt = null; this.zeigen(false); }
  /* nach ein paar Bildern (Shader übersetzt) das wartende Netz ausblenden */
  bild() { if (this.warm > 0 && --this.warm === 0 && !this.zeigt) this.mesh.visible = false; }
  dispose() { this.F.eng.scene.remove(this.mesh); this.geo.dispose(); this.mesh.material.forEach((m) => m.dispose()); this.mesh.customDepthMaterial.dispose(); this.tex.dispose(); }
}
