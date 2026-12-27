// ===== bahnlichter.js · Pistenlichter bei Nacht und PAPI (seit v0.56) =====
// Randlichter: weiße Lampen alle 60 m an beiden Seiten jeder Piste, dazu eine Reihe an jeder Schwelle (vom Anflug aus grün, von der Bahn aus rot). Nur in der Dämmerung und nachts.
// PAPI (Precision Approach Path Indicator): vier Lampen links neben jedem Pistenende internationaler und regionaler Flughäfen. Sie leuchten nur mit Landeerlaubnis und nur an der
//   freigegebenen Seite. 4 weiß = viel zu hoch, 2 weiß + 2 rot = genau auf 3°, 4 rot = viel zu niedrig. Der Zielpunkt ist derselbe wie bei den Anflug-Toren (Taste H, atc.js).
// Die Plätze sucht das Spiel selbst (platz()): zuerst links, dann rechts, nicht auf Rollwegen, nicht an Häusern, mit freier Sicht in den Anflug.
// Gezeichnet wird in der Marker-Ebene (marker.js): scharf und unabhängig vom Look, verdeckt von allem, was davor steht. Eine Zeichnung für alle Randlichter, eine für die PAPI-Lampen.
import * as THREE from "three";
import { clamp, DEG } from "ef/core.js";

const ABST = 60, SICHT = 15000, WINKEL = [2.5, 2.8333, 3.1667, 3.5];   /* PAPI-Grenzen von außen nach innen (links der Bahn: innen am steilsten) */
const VS = `attribute vec3 aC; attribute vec3 aC2; attribute vec2 aR; attribute float aG; uniform float uH, uMin; varying vec3 vC; varying float vD; varying float vS;
void main() {
  vec4 a = viewMatrix * vec4(position, 1.0); float d = max(1.0, -a.z); vD = length(a.xyz);
  vec2 k = cameraPosition.xz - position.xz; vC = dot(aR, aR) > 0.01 && dot(k, aR) > 0.0 ? aC2 : aC;
  vec4 b = a; b.xyz *= 1.0 - min(0.5, 6.0 / max(12.0, vD)) - 0.002;   /* etwas zur Kamera gerückt: Gras und Bodenrundung verdecken nichts */
  gl_Position = projectionMatrix * b; float s = aG * projectionMatrix[1][1] * uH * 0.5 / d; vS = s; gl_PointSize = clamp(s, uMin * uH / 1080.0, 46.0 * uH / 1080.0);
}`;
const FS = `uniform float uA, uTief, uSicht, uHof, uWeiss; uniform sampler2D tTief; uniform vec2 uRes; varying vec3 vC; varying float vD; varying float vS;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float kern = 1.0 - smoothstep(0.05, 0.22, r), hof = pow(1.0 - r, 2.5);
  float a = uA * max(kern, hof * uHof) * (1.0 - smoothstep(0.55, 1.0, vD / uSicht)) * mix(1.0, clamp(vS / 2.0, 0.0, 1.0), 0.3);
  if (uTief > 0.5) { float z = texture2D(tTief, gl_FragCoord.xy / uRes).x; if (z < gl_FragCoord.z - 0.0000004) discard; }
  if (a < 0.004) discard; gl_FragColor = vec4(mix(vC, vec3(1.0), kern * uWeiss), a);
}`;
export class Bahnlichter {
  constructor(fl) {
    this.fl = fl; this.world = fl.world; this.M = fl.atc.mk; this.n = -1; this.papi = new Map(); this.werte = null; const P = [], C = [], C2 = [], R = [], G = [], out = {};
    const dazu = (x, z, y0, c, c2, r, g) => { const h = this.world.ground(x, z, out, y0 + 1.5).h; P.push(x, clamp(h, y0 - 3, y0 + 2) + 0.45, z); C.push(...c); C2.push(...(c2 || c)); R.push(...(r || [0, 0])); G.push(g); };
    const W = [1, 0.97, 0.88], GR = [0.25, 1, 0.5], RO = [1, 0.22, 0.15], alle = []; (this.world.apInfo || []).forEach((f) => f.rwys.forEach((rw) => alle.push([f, rw])));
    alle.forEach(([, rw]) => {
      const r = rw.road, L = rw.len, n = Math.max(2, Math.round(L / ABST)), andere = alle.filter((q) => q[1] !== rw && Math.hypot(q[1].mid.x - rw.mid.x, q[1].mid.z - rw.mid.z) < (L + q[1].len) / 2 + 100).map((q) => q[1].road), frei = (x, z) => !andere.some((o) => o.query(x, z));
      for (let i = 0; i <= n; i++) { const s = r.secAt(Math.min(L, i * L / n)); if (!s) continue; [-1, 1].forEach((k) => { const q = r.at(s, k * (rw.w / 2 + 1.2), 0); if (frei(q.x, q.z)) dazu(q.x, q.z, q.y, W, null, null, 1.5); }); }
      rw.ends.forEach((e) => { const s = r.secAt(e.k ? L : 0), m = Math.max(4, Math.round(rw.w / 6)); for (let i = 0; i <= m; i++) { const q = r.at(s, (i / m - 0.5) * rw.w, 0), x = q.x - e.u.x * 1.5, z = q.z - e.u.z * 1.5; if (frei(x, z)) dazu(x, z, q.y, GR, RO, [e.u.x, e.u.z], 1.3); } });
    });
    this.anzahl = P.length / 3; if (this.anzahl) { this.rand = this.punkte(P, C, C2, R, G, { hof: 0.45, min: 3.6, weiss: 0.15, add: true }); this.rand.visible = false; this.M.add(this.rand); }
    /* PAPI: Gehäuse stehen immer da, die Lampen nur für die freigegebene Seite */
    const K = []; alle.forEach(([f, rw]) => { if (f.ap.kind !== "intl" && f.ap.kind !== "reg") return; rw.ends.forEach((e) => { const p = this.platz(rw, e, andereBahnen(alle, rw)); if (p) { this.papi.set(e, p); p.L.forEach((q) => K.push([q, e])); } }); });
    if (K.length) {
      const g = new THREE.BoxGeometry(1.1, 0.5, 0.9), I = this.kasten = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xE8743B }), K.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), o = new THREE.Vector3(0, 1, 0), eins = new THREE.Vector3(1, 1, 1);
      K.forEach((k, i) => { q.setFromAxisAngle(o, Math.atan2(k[1].u.x, k[1].u.z)); m.compose(new THREE.Vector3(k[0][0], k[0][1] - 0.15, k[0][2]), q, eins); I.setMatrixAt(i, m); }); I.frustumCulled = false; I.castShadow = false; I.receiveShadow = false; fl.eng.scene.add(I);
    }
    this.lampen = this.punkte(new Array(12).fill(0), new Array(12).fill(1), new Array(12).fill(1), new Array(8).fill(0), [3.6, 3.6, 3.6, 3.6], { hof: 0.42, min: 6 }); this.lampen.visible = false; this.lampen.renderOrder = 2; this.M.add(this.lampen);
  }
  punkte(P, C, C2, R, G, o) {
    const g = new THREE.BufferGeometry(), a = (n, v, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, k)); a("position", P, 3); a("aC", C, 3); a("aC2", C2, 3); a("aR", R, 2); a("aG", G, 1);
    const U = this.M.U, m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uA: { value: 1 }, uH: { value: 1080 }, uMin: { value: o.min }, uHof: { value: o.hof }, uWeiss: { value: o.weiss || 0 }, uSicht: { value: SICHT }, tTief: U.tTief, uTief: U.uTief, uRes: U.uRes }, transparent: true, depthTest: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
  }
  /* Platz für die vier Lampen eines Pistenendes: { L: [[x, y, z] × 4, außen → innen], Z: Zielpunkt } */
  platz(rw, e, bahnen) {
    const r = rw.road, W = this.world, T = W.terrain, breit = rw.w >= 38, sp = breit ? 9 : 7, D = clamp(rw.len * 0.24, 90, 401), out = {}; let best = null;
    const hs = (W.houses || []).map((h) => h.e).filter((h) => Math.hypot(h.x - e.T.x, h.z - e.T.z) < 700);
    for (const sd of [-1, 1]) for (const dd of [0, -30, 30, -60, 60, -90]) for (const ab of breit ? [14, 20, 28] : [10, 15, 22]) {
      const d = clamp(D + dd, 40, rw.len * 0.45), s = r.secAt(e.k ? rw.len - d : d); if (!s) continue; const li = -sd, L = []; let mi = Math.abs(dd) * 0.05 + (sd > 0 ? 6 : 0) + (ab - 10) * 0.2;   /* sd -1 = links aus Sicht des Anflugs (li = 1). Minuspunkte: verschoben, rechts, weit weg */
      for (let i = 0; i < 4; i++) {
        const m0 = r.at(s, 0, 0), k = li * (rw.w / 2 + ab + (3 - i) * sp), q = { x: m0.x + e.u.z * k, y: s.p.y, z: m0.z - e.u.x * k }, g = W.ground(q.x, q.z, out, q.y + 3); if (g.kind !== "terrain") mi += 30; const h = g.h; if (Math.abs(h - s.p.y) > 2.5) mi += 12; if (bahnen.some((o) => o.query(q.x, q.z))) mi += 200;
        hs.forEach((o) => { if (Math.hypot(o.x - q.x, o.z - q.z) < 16) mi += 60; }); W.objs.near(q.x, q.z, 3, () => { mi += 25; }); W.veg.near(q.x, q.z, 3, () => { mi += 4; }); L.push([q.x, Math.max(h, s.p.y - 6) + 0.95, q.z]);
      }
      const m = L[1]; for (const w of [30, 80, 160, 300, 600, 1000, 1600, 2400]) { if (T.heightAt(m[0] - e.u.x * w, m[2] - e.u.z * w) > m[1] + w * Math.tan(2.2 * DEG)) mi += 20; hs.forEach((o) => { if (Math.hypot(o.x - m[0] + e.u.x * w, o.z - m[2] + e.u.z * w) < 14) mi += 40; }); }
      if (!best || mi < best.mi) best = { mi: mi, rechts: sd > 0, L: L, d: d, Z: [s.p.x, s.p.y, s.p.z] }; if (mi < 1.5) return best;
    }
    return best;
  }
  /* Wie steil sieht man den Zielpunkt? Gerechnet wird von dem Flugzeug aus, um das es geht (nicht von der Kamera dahinter), beim Zuschauen vom beobachteten */
  winkel(Z) { const fl = this.fl, p = fl.zs ? fl.zs.p : fl.leer || fl.fuss.an ? fl.eng.camera.position : fl.p; return Math.atan2(p.y - Z[1], Math.max(1, Math.hypot(p.x - Z[0], p.z - Z[2]))) / DEG; }
  update() {
    const fl = this.fl, e = fl.eng, H = e.renderer.domElement.height || 1080, tk = e.tagK == null ? 1 : e.tagK, n = clamp((0.62 - tk) / 0.4, 0, 1);
    if (this.rand) { this.rand.visible = n > 0; if (n > 0) { const u = this.rand.material.uniforms; u.uA.value = n; u.uH.value = H; } }
    const st = fl.atc.st, p = st && st.phase === "clear" ? this.papi.get(st.e) : null; this.lampen.visible = !!p; if (!p) { this.werte = null; this.anF = null; return; }
    const g = this.lampen.geometry, C = g.attributes.aC, w = this.winkel(p.Z); if (this.anF !== st.e) { this.anF = st.e; p.L.forEach((q, i) => g.attributes.position.setXYZ(i, q[0] - st.e.u.x * 0.6, q[1], q[2] - st.e.u.z * 0.6)); g.attributes.position.needsUpdate = true; }
    this.werte = WINKEL.map((a, i) => { const k = clamp((w - a) / 0.06 + 0.5, 0, 1); C.setXYZ(i, 1, 0.1 + 0.88 * k, 0.07 + 0.86 * k); return k > 0.5 ? 1 : 0; }); if (p.rechts) this.werte.reverse(); C.needsUpdate = true;
    const u = this.lampen.material.uniforms; u.uH.value = H; u.uHof.value = 0.3 + 0.3 * n;
  }
  dispose() { [this.rand, this.lampen].forEach((o) => { if (o) { this.M.remove(o); o.geometry.dispose(); o.material.dispose(); } }); if (this.kasten) { this.fl.eng.scene.remove(this.kasten); this.kasten.geometry.dispose(); this.kasten.material.dispose(); this.kasten.dispose(); } }
}
const andereBahnen = (alle, rw) => alle.filter((q) => q[1] !== rw).map((q) => q[1].road);
