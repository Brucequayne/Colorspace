// ===== terrain/view.js · 3D-Ansicht des Terrain Generators (seit v0.18) =====
// Höhenfeld als Gitter-Netz mit Vertex-Farben, Teil-Updates beim Malen, Treffer per Strahl-Marsch auf dem Höhenfeld,
// Pinsel-Kreis auf dem Gelände, Bahnkamera (rechts drehen, Mitte/Shift verschieben, Rad zoomen), Wasserspiegel.
import * as THREE from "three";

export function createTerrainView(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  const cv = renderer.domElement; cv.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd3cab7);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100000);
  scene.add(new THREE.HemisphereLight(0xf3efe6, 0x6f6352, 0.95));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.3); sun.position.set(0.6, 0.9, 0.35); scene.add(sun);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  let mesh = null, geo = null, G = null, H = null, wire = false;
  const ringGeo = new THREE.BufferGeometry(), RN = 96; ringGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RN * 3), 3));
  const ring = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: 0x1f5f5a, depthTest: false, transparent: true, opacity: 0.95 }));
  ring.renderOrder = 999; ring.visible = false; scene.add(ring);
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 4096), 3)); lineGeo.setDrawRange(0, 0);
  const pathLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xb8594a, depthTest: false })); pathLine.renderOrder = 999; scene.add(pathLine);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x3f7a8c, transparent: true, opacity: 0.55, roughness: 0.15, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2; water.visible = false; scene.add(water);
  const ghosts = new THREE.Group(); scene.add(ghosts);
  const cam = { az: 0.75, el: 0.55, dist: 300, target: new THREE.Vector3() };
  let dirty = true, raf = 0, disposed = false;
  const api = { onStroke: null, onHover: null, toolActive: false };

  function updateCam() {
    const ce = Math.cos(cam.el);
    camera.position.set(cam.target.x + Math.sin(cam.az) * ce * cam.dist, cam.target.y + Math.sin(cam.el) * cam.dist, cam.target.z + Math.cos(cam.az) * ce * cam.dist);
    camera.near = Math.max(0.05, cam.dist / 2000); camera.far = cam.dist * 60 + 20000; camera.updateProjectionMatrix();
    camera.lookAt(cam.target); dirty = true;
  }
  function resize() { const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; }
  const ro = new ResizeObserver(resize); ro.observe(host);

  /* lokale Koordinaten: Kachel zentriert um 0 */
  const lx = (x) => x - G.ox - G.sx / 2, lz = (z) => z - G.oz - G.sz / 2;
  function normals(h, g, nor, j0, j1) {
    const nx = g.nx, nz = g.nz;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < nx; i++) {
      const a = i > 0 ? i - 1 : i, b = i < nx - 1 ? i + 1 : i, c = j > 0 ? j - 1 : j, d = j < nz - 1 ? j + 1 : j;
      const gx = (h[j * nx + b] - h[j * nx + a]) / ((b - a) * g.dx), gz = (h[d * nx + i] - h[c * nx + i]) / ((d - c) * g.dz), L = Math.hypot(gx, 1, gz), k = (j * nx + i) * 3;
      nor[k] = -gx / L; nor[k + 1] = 1 / L; nor[k + 2] = -gz / L;
    }
  }
  /* h: Höhen, col: Uint8 RGB, g: Raster */
  function setTerrain(h, col, g, keepView) {
    const same = G && geo && G.nx === g.nx && G.nz === g.nz;
    G = g; H = h;
    if (!same) {
      if (mesh) { scene.remove(mesh); geo.dispose(); }
      geo = new THREE.BufferGeometry();
      const n = g.nx * g.nz, pos = new Float32Array(n * 3), idx = new Uint32Array((g.nx - 1) * (g.nz - 1) * 6);
      let q = 0;
      for (let j = 0; j < g.nz - 1; j++) for (let i = 0; i < g.nx - 1; i++) { const a = j * g.nx + i, b = a + 1, c = a + g.nx, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(n * 3), 3, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
    }
    update(h, col, null);
    water.scale.set(g.sx * 1.6, g.sz * 1.6, 1);
    if (!keepView || !same) fit();
  }
  function update(h, col, rect) {
    if (!geo) return; H = h;
    const g = G, nx = g.nx, j0 = rect ? Math.max(0, rect[1] - 1) : 0, j1 = rect ? Math.min(g.nz - 1, rect[3] + 1) : g.nz - 1;
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, c = geo.attributes.color.array;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, p = k * 3; pos[p] = i * g.dx - g.sx / 2; pos[p + 1] = h[k]; pos[p + 2] = j * g.dz - g.sz / 2; }
    normals(h, g, nor, j0, j1);
    if (col) c.set(col.subarray(j0 * nx * 3, (j1 + 1) * nx * 3), j0 * nx * 3);
    ["position", "normal", "color"].forEach((a) => { const at = geo.attributes[a]; at.clearUpdateRanges(); at.addUpdateRange(j0 * nx * 3, (j1 - j0 + 1) * nx * 3); at.needsUpdate = true; });
    geo.computeBoundingSphere(); dirty = true;
  }
  function setColors(col) { if (!geo) return; geo.attributes.color.array.set(col); const at = geo.attributes.color; at.clearUpdateRanges(); at.needsUpdate = true; dirty = true; }
  function fit() {
    if (!G) return;
    let lo = Infinity, hi = -Infinity; for (let k = 0; k < H.length; k += 7) { if (H[k] < lo) lo = H[k]; if (H[k] > hi) hi = H[k]; }
    cam.target.set(0, (lo + hi) / 2, 0); cam.dist = Math.max(G.sx, G.sz) * 1.25 + (hi - lo) * 0.5; updateCam();
  }
  /* Höhe an lokaler Stelle */
  function hAt(x, z) {
    const fx = (x + G.sx / 2) / G.dx, fz = (z + G.sz / 2) / G.dz;
    if (fx < 0 || fz < 0 || fx > G.nx - 1 || fz > G.nz - 1) return null;
    const i = Math.min(G.nx - 2, Math.floor(fx)), j = Math.min(G.nz - 2, Math.floor(fz)), tx = fx - i, tz = fz - j, k = j * G.nx + i;
    const a = H[k] + (H[k + 1] - H[k]) * tx, b = H[k + G.nx] + (H[k + G.nx + 1] - H[k + G.nx]) * tx; return a + (b - a) * tz;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /* Treffer: Strahl in kleinen Schritten über das Höhenfeld, dann halbieren */
  function pick(cx, cy) {
    if (!G) return null;
    const r = cv.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, step = Math.max(Math.min(G.dx, G.dz) * 0.8, cam.dist / 3000);
    const maxT = cam.dist * 4 + Math.max(G.sx, G.sz) * 2;
    let t = 0, prev = null;
    /* Start beim Eintritt in die Kachel-Box */
    const bx = G.sx / 2, bz = G.sz / 2; let t0 = 0, t1 = maxT;
    [[o.x, d.x, bx], [o.z, d.z, bz]].forEach((q) => { if (Math.abs(q[1]) < 1e-9) return; let a = (-q[2] - q[0]) / q[1], b = (q[2] - q[0]) / q[1]; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); });
    if (t0 > t1) return null;
    for (t = t0; t <= t1; t += step) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, hh = hAt(x, z);
      if (hh != null && y <= hh) {
        let a = prev == null ? t - step : prev, b = t;
        for (let k = 0; k < 14; k++) { const m = (a + b) / 2, hm = hAt(o.x + d.x * m, o.z + d.z * m); if (hm != null && o.y + d.y * m <= hm) b = m; else a = m; }
        const xx = o.x + d.x * b, zz = o.z + d.z * b;
        return { x: xx + G.ox + G.sx / 2, z: zz + G.oz + G.sz / 2, y: o.y + d.y * b };
      }
      prev = t;
    }
    return null;
  }
  function setRing(hit, r) {
    if (!hit || !G) { ring.visible = false; dirty = true; return; }
    const p = ringGeo.attributes.position.array, cx = lx(hit.x), cz = lz(hit.z), lift = Math.max(0.03, r * 0.01);
    for (let k = 0; k < RN; k++) { const a = k / RN * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, hh = hAt(Math.max(-G.sx / 2, Math.min(G.sx / 2, x)), Math.max(-G.sz / 2, Math.min(G.sz / 2, z))); p[k * 3] = x; p[k * 3 + 1] = (hh == null ? hit.y : hh) + lift; p[k * 3 + 2] = z; }
    ringGeo.attributes.position.needsUpdate = true; ring.visible = true; dirty = true;
  }
  function setPath(pts) {
    const p = lineGeo.attributes.position.array, n = Math.min(4096, pts ? pts.length : 0);
    for (let k = 0; k < n; k++) { const q = pts[Math.floor(k * pts.length / n)], x = lx(q.x), z = lz(q.z), hh = hAt(x, z); p[k * 3] = x; p[k * 3 + 1] = (hh == null ? 0 : hh) + 0.15; p[k * 3 + 2] = z; }
    lineGeo.attributes.position.needsUpdate = true; lineGeo.setDrawRange(0, n); dirty = true;
  }
  function setWater(on, level) { water.visible = !!on; water.position.y = level || 0; dirty = true; }
  function setWire(on) { wire = !!on; mat.wireframe = wire; dirty = true; }
  /* Nachbar-Kacheln als graue Vorschau: list [{ dx, dz, h, nx, nz }] (verkleinert) */
  function setGhosts(list) {
    ghosts.children.slice().forEach((m) => { ghosts.remove(m); m.geometry.dispose(); });
    if (!G) return;
    (list || []).forEach((q) => {
      const gg = new THREE.PlaneGeometry(G.sx, G.sz, q.nx - 1, q.nz - 1); gg.rotateX(-Math.PI / 2);
      const p = gg.attributes.position.array; for (let k = 0; k < q.nx * q.nz; k++) p[k * 3 + 1] = q.h[k];
      gg.computeVertexNormals();
      const m = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: 0xa99f8d, roughness: 1, transparent: true, opacity: 0.7 }));
      m.position.set(q.dx * G.sx, 0, q.dz * G.sz); ghosts.add(m);
    });
    dirty = true;
  }

  /* ---------- Maus ---------- */
  let drag = null;
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    cv.setPointerCapture(e.pointerId); cv.focus();
    const paint = e.button === 0 && api.toolActive && !e.shiftKey;
    drag = { x: e.clientX, y: e.clientY, mode: paint ? "paint" : e.button === 1 || (e.button === 0 && e.shiftKey) ? "pan" : "orbit" };
    if (paint) { const hit = pick(e.clientX, e.clientY); drag.last = hit; if (hit && api.onStroke) api.onStroke("start", hit, e); }
  });
  cv.addEventListener("pointermove", (e) => {
    if (drag && drag.mode !== "paint") {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (drag.mode === "orbit") { cam.az -= dx * 0.006; cam.el = Math.max(0.03, Math.min(1.5, cam.el + dy * 0.006)); }
      else { const k = cam.dist * 0.0016, ca = Math.cos(cam.az), sa = Math.sin(cam.az); cam.target.x += (-dx * ca - dy * sa * Math.sin(cam.el)) * k; cam.target.z += (dx * sa - dy * ca * Math.sin(cam.el)) * k; }
      updateCam(); return;
    }
    const hit = pick(e.clientX, e.clientY);
    if (api.onHover) api.onHover(hit, e);
    if (drag && drag.mode === "paint" && hit && api.onStroke) api.onStroke("move", hit, e);
  });
  const end = (e) => { if (drag && drag.mode === "paint" && api.onStroke) api.onStroke("end", null, e); drag = null; };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  cv.addEventListener("pointerleave", () => { if (!drag && api.onHover) api.onHover(null); });
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.max(1, Math.min(60000, cam.dist * Math.exp(e.deltaY * 0.0012))); updateCam(); }, { passive: false });

  function loop() { if (disposed) return; raf = requestAnimationFrame(loop); if (!dirty) return; dirty = false; renderer.render(scene, camera); }
  resize(); updateCam(); loop();
  return Object.assign(api, {
    setTerrain: setTerrain, update: update, setColors: setColors, fit: fit, pick: pick, setRing: setRing, setPath: setPath, setWater: setWater, setWire: setWire, setGhosts: setGhosts, resize: resize,
    get painting() { return !!(drag && drag.mode === "paint"); },
    _cam(az, el, dist, t) { cam.az = az; cam.el = el; cam.dist = dist; if (t) cam.target.set(t[0], t[1], t[2]); updateCam(); },
    _project(x, y, z) { const v = new THREE.Vector3(lx(x), y, lz(z)).project(camera), r = cv.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; },
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); if (geo) geo.dispose(); mat.dispose(); renderer.dispose(); renderer.forceContextLoss();   /* Grafikspeicher sofort freigeben (seit v0.19) */ if (cv.parentNode) cv.parentNode.removeChild(cv); }
  });
}
