// ===== viewport.js · 3D-Ansicht: Bahnkamera, Licht, Boden, Raster, Maßstab-Figur =====
// Seit v0.14: Texturen und Transparenz je Teil, Pinsel-Modus (Malen auf dem Modell), Punkt-Griffe zum Verschieben auf der Ebene.
import * as THREE from "three";
import { applyBrickShader } from "ac/procedural.js";

export function createViewport(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const cv = renderer.domElement; cv.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd3cab7);   /* Creme-Design seit v0.11 */
  scene.fog = null;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 8000);
  const hemi = new THREE.HemisphereLight(0xf3efe6, 0x8a7d66, 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0xc6bba3, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true; scene.add(ground);
  let grid = null;
  const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.36, 4, 12), new THREE.MeshStandardMaterial({ color: 0x8a7f70, roughness: 0.8 }));
  fig.position.y = 0.9; fig.castShadow = true; fig.visible = false; scene.add(fig);
  const group = new THREE.Group(); scene.add(group);
  /* Griffe (seit v0.12): Pfeile zum Ziehen, z. B. Stockwerke und Achsen im Building Creator */
  const hGroup = new THREE.Group(); hGroup.renderOrder = 999; scene.add(hGroup);
  const ray = new THREE.Raycaster(), picks = [];
  let drag = null, hoverG = null, onHandle = null;
  /* Pinsel (seit v0.14) */
  let paint = null, painting = null;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: 0x5b8a86, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.renderOrder = 998; ring.visible = false; scene.add(ring);

  const opt = { grid: true, shadows: true, wire: false, scale: false, trueb: false };
  const cam = { az: 0.7, el: 0.28, dist: 14, target: new THREE.Vector3(0, 4, 0) };
  let dirty = true, raf = 0, radius = 6, disposed = false, hasFit = false, small = false, space = false, stars = null;   /* small: kleine Objekte wie Waffen (seit v0.22): 10-cm-Raster, nahe Kamera */
  const bbox = new THREE.Box3();

  /* Trübes Licht (seit v0.35): bedeckter Himmel, tiefe Sonne, Dunst. Nur Ansicht, der Export bleibt gleich */
  const dunst = new THREE.Fog(0x5c666a, 10, 100);
  function licht() {
    const t = !!opt.trueb && !space; scene.fog = t ? dunst : null; if (!space) scene.background = new THREE.Color(t ? 0x5c666a : 0xd3cab7);
    hemi.color.set(t ? 0xaebac0 : 0xf3efe6); hemi.groundColor.set(t ? 0x4a4842 : 0x8a7d66); hemi.intensity = space ? 0.32 : t ? 0.95 : 1.15; sun.color.set(t ? 0xf0e6d2 : 0xfff1dc); sun.intensity = t ? 3.8 : 2.4; ground.material.color.set(t ? 0x57554e : 0xc6bba3); layoutScene(); updateCam();
  }
  function updateCam() {
    const ce = Math.cos(cam.el);
    camera.position.set(cam.target.x + Math.sin(cam.az) * ce * cam.dist, cam.target.y + Math.sin(cam.el) * cam.dist, cam.target.z + Math.cos(cam.az) * ce * cam.dist);
    /* Nahgrenze wächst mit dem Abstand (seit v0.3): sonst flimmern aufgesetzte Flächen an sehr hohen Gebäuden */
    if (!small && !space) { const n = Math.max(0.08, Math.min(8, cam.dist * 0.004)); if (Math.abs(n - camera.near) > n * 0.05) { camera.near = n; camera.updateProjectionMatrix(); } }
    if (scene.fog) { dunst.near = cam.dist * 0.7; dunst.far = cam.dist * 1.6 + radius * 3.4; } camera.lookAt(cam.target); scaleHandles(); dirty = true;
  }
  function scaleHandles() { const k = cam.dist * 0.075; hGroup.children.forEach((g) => g.scale.setScalar(k)); }
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(host);

  function fit() {
    if (bbox.isEmpty()) return;
    const c = bbox.getCenter(new THREE.Vector3()), s = bbox.getSize(new THREE.Vector3()), r = Math.max(s.length() * 0.5, 0.05);
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);   /* schmale Ansicht (Mal-Fläche daneben, seit v0.22): die Breite entscheidet */
    cam.target.copy(c); cam.dist = r / Math.sin(Math.min(vf, hf) / 2) * 1.05; updateCam();
  }
  function layoutScene() {
    const s = bbox.getSize(new THREE.Vector3()), c = bbox.getCenter(new THREE.Vector3());
    radius = Math.max(small ? 0.8 : 4, s.x, s.z, s.y * 0.7);
    ground.scale.setScalar(radius * (opt.trueb && !space ? 9 : 2.2)); ground.visible = !space;
    if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); grid = null; }
    let size = Math.ceil(radius * 2.2) * 2, div = Math.min(size, 120);
    if (small) { let unit = 0.1; while (radius * 4.4 / unit > 120) unit *= 5; size = Math.ceil(radius * 2.2 / unit) * unit * 2; div = Math.max(2, Math.round(size / unit)); }   /* 10-cm-Raster für kleine Objekte (seit v0.22) */
    const tr = opt.trueb && !space; grid = new THREE.GridHelper(size, div, tr ? 0x4b4a45 : 0x9c9078, tr ? 0x504e48 : 0xb3a78f); grid.position.y = 0.001; grid.visible = opt.grid && !space; scene.add(grid);
    const e = Math.max(radius, s.y * 0.8) * 1.3;
    if (tr) sun.position.set(c.x + e * 1.5, c.y + e * 0.95, c.z + e * 0.5); else sun.position.set(c.x + e * 0.8, c.y + e * 1.6, c.z + e * 0.6); sun.target.position.set(c.x, 0, c.z); sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = small ? 0.01 : 0.1; sc.far = e * 5; sc.updateProjectionMatrix();
    if (small) { fig.position.x = c.x - s.x * 0.5 - 0.5; fig.position.z = -0.35; } else { fig.position.x = Math.max(s.x, s.z) * 0.5 + 1.2; fig.position.z = 0; }
  }

  /* ---------- Bauteile anklicken (seit v0.34, Sci-Fi-Baukasten) ----------
     teile = Kästen aus meta.teile { id, x, z, g, w, d, h, y0, y1 }; je Netz stehen in userData.teile die Dreiecks-Bereiche */
  let TEILE = [], wahlIds = [], hoverId = 0, klick = null, klickCb = null, geistCb = null, bewegt = 0; const wGroup = new THREE.Group(); wGroup.renderOrder = 990; scene.add(wGroup);
  const geist = new THREE.Group(); geist.visible = false; scene.add(geist); { const bg = new THREE.BoxGeometry(1, 1, 1); geist.add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0x5b8a86, transparent: true, opacity: 0.32, depthWrite: false }))); geist.add(new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({ color: 0x2f5a56, depthTest: false, transparent: true }))); }
  function wLeer() { wGroup.children.slice().forEach((m) => { wGroup.remove(m); if (m.userData.geteilt) m.geometry.deleteAttribute("position"); m.geometry.dispose(); m.material.dispose(); }); }
  function kastenLinien(k, farbe, op, fest) { const b = new THREE.BoxGeometry(k.w + 0.06, k.h + 0.06, k.d + 0.06), e = new THREE.EdgesGeometry(b); b.dispose(); const l = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: farbe, transparent: true, opacity: op, depthTest: !fest })); l.position.set(k.x, k.y0 + k.h / 2, k.z); l.rotation.y = k.g * Math.PI / 180; l.renderOrder = 991; wGroup.add(l); }
  function wahlZeigen() {
    wLeer(); wahlIds.forEach((id) => { const k = TEILE.find((t) => t.id === id); if (k) kastenLinien(k, 0x2f6f69, 0.95, true); });
    if (hoverId && wahlIds.indexOf(hoverId) < 0) { const k = TEILE.find((t) => t.id === hoverId); if (k) kastenLinien(k, 0x3a342b, 0.55, false); }
    group.children.forEach((m) => { const L = m.userData.teile; if (!L) return; L.forEach((t) => { const an = wahlIds.indexOf(t.id) >= 0; if (!an) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", m.geometry.getAttribute("position")); g.setIndex(new THREE.BufferAttribute(m.geometry.index.array.slice(t.a * 3, t.b * 3), 1)); const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x3fa79c, transparent: true, opacity: wahlIds.length > 6 ? 0.1 : 0.13, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: m.material.side })); o.userData.geteilt = true; o.frustumCulled = false; wGroup.add(o); }); }); dirty = true;
  }
  /* Strahl gegen gedrehte Kästen, dann genau gegen die Dreiecke der getroffenen Teile */
  function treffer(e, grob) {
    setRay(e); const O = ray.ray.origin, D = ray.ray.direction, L = []; TEILE.forEach((k) => { const a = k.g * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = O.x - k.x, z = O.z - k.z, o = [x * c - z * s, O.y, x * s + z * c], d = [D.x * c - D.z * s, D.y, D.x * s + D.z * c], ob = grob ? 0.4 : Math.max(5, k.h * 0.5), r = grob ? 0.3 : 3, A = [-k.w / 2 - r, k.y0 - (grob ? 0 : 4), -k.d / 2 - r], B = [k.w / 2 + r, k.y1 + ob, k.d / 2 + r]; let t0 = 0, t1 = 1e9; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < A[i] || o[i] > B[i]) return; continue; } let p = (A[i] - o[i]) / d[i], q = (B[i] - o[i]) / d[i]; if (p > q) { const h = p; p = q; q = h; } t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return; } L.push({ id: k.id, t: t0, a: k.a }); }); L.sort((a, b) => a.t - b.t);
    if (grob) { const f = L.find((q) => q.a !== "platz") || L[0]; return f ? { id: f.id } : null; } let best = 1e9, id = 0, n = null; const M = group.children.filter((m) => m.userData.teile && m.material.opacity >= 1);
    for (let q = 0; q < L.length; q++) { if (L[q].t > best) break; for (let j = 0; j < M.length; j++) { const T = M[j].userData.teile, P = M[j].geometry.getAttribute("position").array; for (let i = 0; i < T.length; i++) { if (T[i].id !== L[q].id) continue; for (let f = T[i].a * 9; f < T[i].b * 9; f += 9) {
      const ax = P[f], ay = P[f + 1], az = P[f + 2], e1x = P[f + 3] - ax, e1y = P[f + 4] - ay, e1z = P[f + 5] - az, e2x = P[f + 6] - ax, e2y = P[f + 7] - ay, e2z = P[f + 8] - az, px = D.y * e2z - D.z * e2y, py = D.z * e2x - D.x * e2z, pz = D.x * e2y - D.y * e2x, det = e1x * px + e1y * py + e1z * pz; if (det < 1e-10) continue; const tx = O.x - ax, ty = O.y - ay, tz = O.z - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (D.x * qx + D.y * qy + D.z * qz) / det; if (v < 0 || u + v > 1) continue; const t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t > 0.01 && t < best) { best = t; id = L[q].id; n = [e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x]; } } } } }
    if (id) { const l = Math.hypot(n[0], n[1], n[2]) || 1; return { id: id, p: [O.x + D.x * best, O.y + D.y * best, O.z + D.z * best], n: [n[0] / l, n[1] / l, n[2] / l] }; }
    return ray.ray.intersectPlane(GPLANE, GHIT) && GHIT.length() < 900 ? { id: 0, p: [GHIT.x, 0, GHIT.z], n: [0, 1, 0] } : null;
  }
  function geistZeigen(k) { geist.visible = !!k; if (k) { geist.position.set(k.x, k.y0 + k.h / 2, k.z); geist.rotation.y = k.g * Math.PI / 180; geist.scale.set(k.w, Math.max(0.1, k.h), k.d); } dirty = true; }
  function schweben(e) { const jetzt = performance.now(); if (jetzt - bewegt < 45) return; bewegt = jetzt; if (geistCb) { const h = treffer(e); geistZeigen(h ? geistCb(h) : null); cv.style.cursor = "crosshair"; return; } const h = TEILE.length ? treffer(e, true) : null, id = h ? h.id : 0; if (id !== hoverId) { hoverId = id; wahlZeigen(); } if (!hoverG) cv.style.cursor = id ? "pointer" : ""; }

  function clear() { wLeer(); group.children.slice().forEach((m) => { group.remove(m); m.geometry.dispose(); ["map", "normalMap"].forEach((k) => { if (m.material[k]) m.material[k].dispose(); }); m.material.dispose(); }); }
  function texOf(cache, canvas, wrap, srgb) {
    if (cache.has(canvas)) return cache.get(canvas);
    const t = new THREE.CanvasTexture(canvas); t.flipY = false; t.anisotropy = 4;
    t.wrapS = t.wrapT = wrap === "clamp" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; cache.set(canvas, t); return t;
  }
  /* parts: [{name, mesh:{pos,nor,col,idx}, doubleSided, rough}] */
  function setParts(parts, keepView) {
    clear(); const cache = new Map();
    parts.forEach((p) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.mesh.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(p.mesh.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(p.mesh.col, p.mesh.colA ? 4 : 3));   /* colA: Farbe mit Deckkraft je Punkt (seit v0.23, Wolken und Ringe) */
      g.setIndex(new THREE.BufferAttribute(p.mesh.idx, 1));
      if (p.mesh.uv) g.setAttribute("uv", new THREE.BufferAttribute(p.mesh.uv, 2));
      const alpha = p.alpha != null ? p.alpha : 1;
      const clear = alpha < 1 || !!p.vtxAlpha, side = p.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
      const mat = p.unlit   /* selbstleuchtend (Sterne, seit v0.23): reine Farbe ohne Licht */
        ? new THREE.MeshBasicMaterial({ vertexColors: true, side: side, wireframe: opt.wire, transparent: clear, opacity: alpha, depthWrite: !clear })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.rough != null ? p.rough : 0.9, metalness: p.metal || 0, side: side, wireframe: opt.wire, transparent: clear, opacity: alpha, depthWrite: !clear });
      if (p.emissive) mat.emissive = new THREE.Color().setRGB(p.emissive[0], p.emissive[1], p.emissive[2], THREE.LinearSRGBColorSpace);   /* Leuchten (seit v0.22) */
      if (p.proc && p.mesh.uv) applyBrickShader(mat, p.proc);   /* prozedurales Material (seit v0.15): Muster live im Shader statt Bild */
      else if (p.tex && p.mesh.uv) {
        if (p.tex.map) mat.map = texOf(cache, p.tex.map, p.tex.wrap, true);
        if (p.tex.normal) { mat.normalMap = texOf(cache, p.tex.normal, p.tex.wrap, false); const ns = p.tex.nscale || 1; mat.normalScale = new THREE.Vector2(ns, -ns); }
      }
      const m = new THREE.Mesh(g, mat);
      m.castShadow = alpha >= 1 && !p.vtxAlpha && !p.unlit; m.receiveShadow = !p.unlit; m.userData.teile = p.teile || null; group.add(m);
    });
    bbox.setFromObject(group); if (bbox.isEmpty()) bbox.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
    layoutScene();
    if (!hasFit && !keepView) { hasFit = true; fit(); }
    dirty = true;
  }
  function clearHandles() { hGroup.children.slice().forEach((g) => { hGroup.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }); picks.length = 0; hoverG = null; }
  /* list: [{ id, pos:[x,y,z], dir:[x,y,z], color }] */
  function setHandles(list) {
    clearHandles();
    (list || []).forEach((h) => {
      const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: h.color, depthTest: false, depthWrite: false, transparent: true, opacity: 0.92 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), mat); shaft.position.y = 0.5;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 14), mat); cone.position.y = 1.15;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(h.planar ? 0.14 : h.klein ? 0.095 : 0.08, 14, 10), mat);
      const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false });
      const pick = h.planar || h.klein ? new THREE.Mesh(new THREE.SphereGeometry(h.klein ? 0.22 : 0.3, 10, 8), pickMat) : new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 8), pickMat);
      if (!h.planar && !h.klein) pick.position.y = 0.88;
      (h.planar || h.klein ? [ball, pick] : [shaft, cone, ball, pick]).forEach((m) => { m.renderOrder = 999; g.add(m); });
      if (h.planar) { const r2 = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 32), mat); r2.rotation.x = -Math.PI / 2; r2.renderOrder = 999; g.add(r2); }
      g.position.set(h.pos[0], h.pos[1], h.pos[2]);
      if (!h.planar) g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(h.dir[0], h.dir[1], h.dir[2]).normalize());
      g.userData.h = h; g.userData.mat = mat; pick.userData.g = g; picks.push(pick); hGroup.add(g);
    });
    hGroup.visible = opt.handles !== false; scaleHandles(); dirty = true;
  }
  function setRay(e) { const r = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera); }
  function hitHandle(e) {
    if (!picks.length || !hGroup.visible) return null;
    setRay(e); const hit = ray.intersectObjects(picks, false)[0];
    return hit ? hit.object.userData.g : null;
  }
  const GPLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), GHIT = new THREE.Vector3();
  function hitModel(e) {
    if (paint && paint.ground) { setRay(e); return ray.ray.intersectPlane(GPLANE, GHIT) ? { p: [GHIT.x, 0, GHIT.z], n: [0, 1, 0] } : null; }   /* Boden-Pinsel (seit v0.20, Grundriss-Raster) */
    setRay(e); const hit = ray.intersectObjects(group.children, false).find((h) => h.object.material.opacity >= 1);
    if (!hit) return null;
    const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
    return { p: [hit.point.x, hit.point.y, hit.point.z], n: [n.x, n.y, n.z] };
  }
  function planeHit(e, y) { setRay(e); const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), v = new THREE.Vector3(); return ray.ray.intersectPlane(pl, v) ? v : null; }
  function showRing(hit) {
    if (!hit || !paint) { if (ring.visible) { ring.visible = false; dirty = true; } return; }
    ring.visible = true; ring.position.set(hit.p[0] + hit.n[0] * 0.01, hit.p[1] + hit.n[1] * 0.01, hit.p[2] + hit.n[2] * 0.01);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...hit.n)); ring.scale.setScalar(paint.radius || 0.2); dirty = true;
  }
  function screenOf(v) { const r = cv.getBoundingClientRect(), p = v.clone().project(camera); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; }
  function setHover(g) {
    if (hoverG === g) return; if (hoverG) hoverG.userData.mat.opacity = 0.92; hoverG = g; if (g) g.userData.mat.opacity = 1;
    hGroup.children.forEach((c) => c.scale.setScalar(cam.dist * 0.075 * (c === g ? 1.18 : 1))); cv.style.cursor = g ? "grab" : ""; dirty = true;
  }
  function setOpt(k, v) {
    opt[k] = v;
    if (k === "handles") hGroup.visible = v;
    if (k === "grid" && grid) grid.visible = v && !space;
    if (k === "shadows") { sun.castShadow = v; ground.receiveShadow = v; group.children.forEach((m) => { m.material.needsUpdate = true; }); }
    if (k === "wire") group.children.forEach((m) => { m.material.wireframe = v; });
    if (k === "scale") fig.visible = v;
    if (k === "trueb") licht();
    dirty = true;
  }

  /* Maus und Touch: links drehen, rechts / Shift verschieben, Rad / zwei Finger zoomen */
  const ptr = new Map(); let pinch = 0;
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    klick = null; if (e.button === 0 && !drag && !painting) {
      const g = hitHandle(e);
      if (g) {
        const h = g.userData.h, p0 = new THREE.Vector3(...h.pos);
        if (h.planar) { const q = planeHit(e, h.pos[1]); drag = { id: e.pointerId, h: h, p0: q, d: { x: 0, z: 0 } }; }
        else { const a = screenOf(p0), b = screenOf(p0.clone().add(new THREE.Vector3(...h.dir))); drag = { id: e.pointerId, h: h, sx: e.clientX, sy: e.clientY, ax: b[0] - a[0], ay: b[1] - a[1], d: 0 }; }
        cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; if (onHandle) onHandle(h, drag.d, "start"); return;
      }
      if (paint) {   /* Pinsel: links malt, rechts dreht */
        const hit = hitModel(e);
        if (hit) { painting = { id: e.pointerId, last: hit.p }; cv.setPointerCapture(e.pointerId); paint.onDab(hit, "start"); showRing(hit); return; }
      }
    }
    if (klickCb && !paint && e.button === 0 && !ptr.size) klick = { id: e.pointerId, x: e.clientX, y: e.clientY };
    cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey }); if (ptr.size === 2) pinch = 0; cv.focus(); });
  cv.addEventListener("pointermove", (e) => {
    if (drag) {
      if (e.pointerId !== drag.id) return;
      if (drag.h.planar) { const q = planeHit(e, drag.h.pos[1]); if (q && drag.p0) drag.d = { x: q.x - drag.p0.x, z: q.z - drag.p0.z }; }
      else { const l2 = drag.ax * drag.ax + drag.ay * drag.ay || 1; drag.d = ((e.clientX - drag.sx) * drag.ax + (e.clientY - drag.sy) * drag.ay) / l2; }
      if (onHandle) onHandle(drag.h, drag.d, "move"); return;
    }
    if (painting) {
      if (e.pointerId !== painting.id) return;
      const hit = hitModel(e); showRing(hit);
      if (hit) { const d = Math.hypot(hit.p[0] - painting.last[0], hit.p[1] - painting.last[1], hit.p[2] - painting.last[2]); if (d > (paint.radius || 0.2) * 0.35) { painting.last = hit.p; paint.onDab(hit, "move"); } }
      return;
    }
    const p = ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === "mouse") { if (paint) showRing(hitModel(e)); else { setHover(hitHandle(e)); if (klickCb) { if (hoverG) { if (hoverId) { hoverId = 0; wahlZeigen(); } } else schweben(e); } } } return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 2) {
      const a = [...ptr.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch) { cam.dist = Math.min(Math.max(cam.dist * pinch / d, 0.3), 3000); updateCam(); } pinch = d; return;
    }
    if (paint ? (p.b === 1 || (p.b === 2 && (p.sh || e.shiftKey))) : (p.b === 2 || p.b === 1 || p.sh || e.shiftKey)) {
      const k = cam.dist * 0.0016, right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), upv = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      cam.target.addScaledVector(right, -dx * k).addScaledVector(upv, dy * k); if (cam.target.y < -2) cam.target.y = -2;
    } else { cam.az -= dx * 0.0069; cam.el = Math.min(Math.max(cam.el + dy * 0.0069, -0.2), 1.5); }
    updateCam();
  });
  const up = (e) => {
    if (drag && e.pointerId === drag.id) { const d = drag; drag = null; cv.style.cursor = paint ? "crosshair" : ""; if (onHandle) onHandle(d.h, d.d, "end"); return; }
    if (painting && e.pointerId === painting.id) { painting = null; if (paint) paint.onDab(null, "end"); return; }
    ptr.delete(e.pointerId); pinch = 0;
    if (klick && klick.id === e.pointerId && e.type === "pointerup" && klickCb && Math.hypot(e.clientX - klick.x, e.clientY - klick.y) < 6) { const k = klick; klick = null; void k; klickCb(treffer(e), e); } else klick = null;
  };
  cv.addEventListener("pointerleave", () => { if (!painting) showRing(null); if (hoverId) { hoverId = 0; wahlZeigen(); } if (geist.visible) geistZeigen(null); });
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.min(Math.max(cam.dist * Math.exp(e.deltaY * 0.0012), 0.05), 3000); updateCam(); }, { passive: false });
  cv.tabIndex = 0;

  function loop() { if (disposed) return; raf = requestAnimationFrame(loop); if (dirty) { dirty = false; renderer.render(scene, camera); } }
  resize(); updateCam(); loop();

  return {
    setParts: setParts, setOpt: setOpt, setHandles: setHandles,
    /* Bauteile (seit v0.34): Kästen setzen, Auswahl zeigen, Klick melden, Vorschau beim Setzen. null schaltet alles ab */
    setTeile(list, ids) { TEILE = list || []; wahlIds = (ids || []).slice(); if (hoverId && !TEILE.some((t) => t.id === hoverId)) hoverId = 0; wahlZeigen(); },
    setWahl(ids) { wahlIds = ids.slice(); wahlZeigen(); }, setKlick(f) { klickCb = f; if (!f) { TEILE = []; wahlIds = []; hoverId = 0; geistCb = null; geistZeigen(null); wahlZeigen(); } }, setGeist(f) { geistCb = f; if (!f) { geistZeigen(null); cv.style.cursor = ""; } }, _treffer: treffer,
    zeige(k) { const r = Math.hypot(k.x1 - k.x0, k.y1 - k.y0, k.z1 - k.z0) / 2; cam.target.set((k.x0 + k.x1) / 2, (k.y0 + k.y1) / 2, (k.z0 + k.z1) / 2); cam.dist = Math.max(4, r / Math.sin(camera.fov * Math.PI / 360) * 1.5); updateCam(); },
    /* Weltraum-Ansicht (seit v0.23, Planet Creator): dunkler Hintergrund mit Sternen, kein Boden, kein Raster */
    setSpace(on) {
      space = !!on; if (opt.trueb) { opt.trueb = false; licht(); } scene.background = new THREE.Color(space ? 0x04060d : 0xd3cab7); hemi.intensity = space ? 0.32 : 1.15; ground.visible = !space; fig.visible = space ? false : opt.scale;
      if (grid) grid.visible = opt.grid && !space;
      if (space && !stars) {
        const n = 900, a = new Float32Array(n * 3); let s = 12345; const r = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
        for (let i = 0; i < n; i++) { const z = r() * 2 - 1, t = r() * 6.2832, q = Math.sqrt(1 - z * z); a[i * 3] = q * Math.cos(t) * 4500; a[i * 3 + 1] = z * 4500; a[i * 3 + 2] = q * Math.sin(t) * 4500; }
        const gs = new THREE.BufferGeometry(); gs.setAttribute("position", new THREE.BufferAttribute(a, 3));
        stars = new THREE.Points(gs, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.7, sizeAttenuation: false, fog: false, depthWrite: false })); scene.add(stars);
      }
      if (stars) stars.visible = space;
      camera.near = space ? 0.01 : small ? 0.01 : 0.08; camera.updateProjectionMatrix(); dirty = true;
    },
    /* Kleine Objekte (seit v0.22): feines Raster, Kamera nah dran */
    setSmall(on) { small = !!on; camera.near = small || space ? 0.01 : 0.08; camera.updateProjectionMatrix(); dirty = true; },
    /* Feste Ansichten (seit v0.22): Seite, Oben, Vorne, Hinten, frei = schräg */
    setView(v) {
      const V = { side: [0, 0], top: [0, 1.5], front: [Math.PI / 2, 0], back: [-Math.PI / 2, 0], free: [0.7, 0.28] }[v]; if (!V) return;
      cam.az = V[0]; cam.el = V[1]; updateCam();
    },
    /* Pinsel an/aus: { radius, onDab(hit|null, phase) } oder null */
    setPaint(p) { paint = p; if (!p) { painting = null; showRing(null); } cv.style.cursor = p ? "crosshair" : ""; },
    setBrushRadius(r) { if (paint) { paint.radius = r; if (ring.visible) { ring.scale.setScalar(r); dirty = true; } } },
    get painting() { return !!painting; },
    _hitAt(x, y) { return hitModel({ clientX: x, clientY: y }); },
    _cam(az, el, dist, t) { cam.az = az; cam.el = el; cam.dist = dist; cam.target.set(t[0], t[1], t[2]); updateCam(); },
    _project(p) { const r = cv.getBoundingClientRect(), q = screenOf(new THREE.Vector3(p[0], p[1], p[2])); return { x: r.left + q[0], y: r.top + q[1] }; }, set onHandle(f) { onHandle = f; }, get dragging() { return !!drag; }, _handleScreen(id) { const g = hGroup.children.find((c) => c.userData.h.id === id); if (!g) return null; const r = cv.getBoundingClientRect(), a = screenOf(g.position.clone()), b = screenOf(g.position.clone().add(new THREE.Vector3(...(g.userData.h.dir || [1, 0, 0])).multiplyScalar(cam.dist * 0.075 * 1.1))); return { x: r.left + b[0], y: r.top + b[1], ax: b[0] - a[0], ay: b[1] - a[1] }; }, fit: fit, resize: resize, opt: opt, canvas: cv,
    render() { renderer.render(scene, camera); },
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); clear(); clearHandles(); geist.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); if (grid) { grid.geometry.dispose(); grid.material.dispose(); } renderer.dispose(); renderer.forceContextLoss();   /* Grafikspeicher sofort freigeben (seit v0.19) */ if (cv.parentNode) cv.parentNode.removeChild(cv); }
  };
}
