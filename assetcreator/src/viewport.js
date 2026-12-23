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

  const opt = { grid: true, shadows: true, wire: false, scale: false };
  const cam = { az: 0.7, el: 0.28, dist: 14, target: new THREE.Vector3(0, 4, 0) };
  let dirty = true, raf = 0, radius = 6, disposed = false, hasFit = false, small = false, space = false, stars = null;   /* small: kleine Objekte wie Waffen (seit v0.22): 10-cm-Raster, nahe Kamera */
  const bbox = new THREE.Box3();

  function updateCam() {
    const ce = Math.cos(cam.el);
    camera.position.set(cam.target.x + Math.sin(cam.az) * ce * cam.dist, cam.target.y + Math.sin(cam.el) * cam.dist, cam.target.z + Math.cos(cam.az) * ce * cam.dist);
    /* Nahgrenze wächst mit dem Abstand (seit v0.3): sonst flimmern aufgesetzte Flächen an sehr hohen Gebäuden */
    if (!small && !space) { const n = Math.max(0.08, Math.min(8, cam.dist * 0.004)); if (Math.abs(n - camera.near) > n * 0.05) { camera.near = n; camera.updateProjectionMatrix(); } }
    camera.lookAt(cam.target); scaleHandles(); dirty = true;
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
    ground.scale.setScalar(radius * 2.2); ground.visible = !space;
    if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); grid = null; }
    let size = Math.ceil(radius * 2.2) * 2, div = Math.min(size, 120);
    if (small) { let unit = 0.1; while (radius * 4.4 / unit > 120) unit *= 5; size = Math.ceil(radius * 2.2 / unit) * unit * 2; div = Math.max(2, Math.round(size / unit)); }   /* 10-cm-Raster für kleine Objekte (seit v0.22) */
    grid = new THREE.GridHelper(size, div, 0x9c9078, 0xb3a78f); grid.position.y = 0.001; grid.visible = opt.grid && !space; scene.add(grid);
    const e = Math.max(radius, s.y * 0.8) * 1.3;
    sun.position.set(c.x + e * 0.8, c.y + e * 1.6, c.z + e * 0.6); sun.target.position.set(c.x, 0, c.z); sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = small ? 0.01 : 0.1; sc.far = e * 5; sc.updateProjectionMatrix();
    if (small) { fig.position.x = c.x - s.x * 0.5 - 0.5; fig.position.z = -0.35; } else { fig.position.x = Math.max(s.x, s.z) * 0.5 + 1.2; fig.position.z = 0; }
  }

  function clear() { group.children.slice().forEach((m) => { group.remove(m); m.geometry.dispose(); ["map", "normalMap"].forEach((k) => { if (m.material[k]) m.material[k].dispose(); }); m.material.dispose(); }); }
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
      m.castShadow = alpha >= 1 && !p.vtxAlpha && !p.unlit; m.receiveShadow = !p.unlit; group.add(m);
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
      const ball = new THREE.Mesh(new THREE.SphereGeometry(h.planar ? 0.17 : 0.08, 14, 10), mat);
      const pickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false });
      const pick = h.planar ? new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), pickMat) : new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.15, 8), pickMat);
      if (!h.planar) pick.position.y = 0.88;
      (h.planar ? [ball, pick] : [shaft, cone, ball, pick]).forEach((m) => { m.renderOrder = 999; g.add(m); });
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
    dirty = true;
  }

  /* Maus und Touch: links drehen, rechts / Shift verschieben, Rad / zwei Finger zoomen */
  const ptr = new Map(); let pinch = 0;
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => {
    if (e.button === 0 && !drag && !painting) {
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
    if (!p) { if (e.pointerType === "mouse") { if (paint) showRing(hitModel(e)); else setHover(hitHandle(e)); } return; }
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
  };
  cv.addEventListener("pointerleave", () => { if (!painting) showRing(null); });
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.min(Math.max(cam.dist * Math.exp(e.deltaY * 0.0012), 0.05), 3000); updateCam(); }, { passive: false });
  cv.tabIndex = 0;

  function loop() { if (disposed) return; raf = requestAnimationFrame(loop); if (dirty) { dirty = false; renderer.render(scene, camera); } }
  resize(); updateCam(); loop();

  return {
    setParts: setParts, setOpt: setOpt, setHandles: setHandles,
    /* Weltraum-Ansicht (seit v0.23, Planet Creator): dunkler Hintergrund mit Sternen, kein Boden, kein Raster */
    setSpace(on) {
      space = !!on; scene.background = new THREE.Color(space ? 0x04060d : 0xd3cab7); hemi.intensity = space ? 0.32 : 1.15; ground.visible = !space; fig.visible = space ? false : opt.scale;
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
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); clear(); clearHandles(); if (grid) { grid.geometry.dispose(); grid.material.dispose(); } renderer.dispose(); renderer.forceContextLoss();   /* Grafikspeicher sofort freigeben (seit v0.19) */ if (cv.parentNode) cv.parentNode.removeChild(cv); }
  };
}
