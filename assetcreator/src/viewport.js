// ===== viewport.js · 3D-Ansicht: Bahnkamera, Licht, Boden, Raster, Maßstab-Figur =====
import * as THREE from "three";

export function createViewport(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const cv = renderer.domElement; cv.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd3cab7);   /* Creme-Design seit v0.11 */
  scene.fog = null;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 500);
  scene.add(new THREE.HemisphereLight(0xf3efe6, 0x8a7d66, 1.15));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0xc6bba3, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true; scene.add(ground);
  let grid = null;
  const fig = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.36, 4, 12), new THREE.MeshStandardMaterial({ color: 0x8a7f70, roughness: 0.8 }));
  fig.position.y = 0.9; fig.castShadow = true; fig.visible = false; scene.add(fig);
  const group = new THREE.Group(); scene.add(group);

  const opt = { grid: true, shadows: true, wire: false, scale: false };
  const cam = { az: 0.7, el: 0.28, dist: 14, target: new THREE.Vector3(0, 4, 0) };
  let dirty = true, raf = 0, radius = 6, disposed = false, hasFit = false;
  const bbox = new THREE.Box3();

  function updateCam() {
    const ce = Math.cos(cam.el);
    camera.position.set(cam.target.x + Math.sin(cam.az) * ce * cam.dist, cam.target.y + Math.sin(cam.el) * cam.dist, cam.target.z + Math.cos(cam.az) * ce * cam.dist);
    camera.lookAt(cam.target); dirty = true;
  }
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(host);

  function fit() {
    if (bbox.isEmpty()) return;
    const c = bbox.getCenter(new THREE.Vector3()), s = bbox.getSize(new THREE.Vector3()), r = Math.max(s.length() * 0.5, 0.5);
    cam.target.copy(c); cam.dist = r / Math.sin(camera.fov * Math.PI / 360) * 1.05; updateCam();
  }
  function layoutScene() {
    const s = bbox.getSize(new THREE.Vector3()), c = bbox.getCenter(new THREE.Vector3());
    radius = Math.max(4, s.x, s.z, s.y * 0.7);
    ground.scale.setScalar(radius * 2.2);
    if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); grid = null; }
    const size = Math.ceil(radius * 2.2) * 2; grid = new THREE.GridHelper(size, Math.min(size, 120), 0x9c9078, 0xb3a78f); grid.position.y = 0.001; grid.visible = opt.grid; scene.add(grid);
    const e = Math.max(radius, s.y * 0.8) * 1.3;
    sun.position.set(c.x + e * 0.8, c.y + e * 1.6, c.z + e * 0.6); sun.target.position.set(c.x, 0, c.z); sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera; sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.1; sc.far = e * 5; sc.updateProjectionMatrix();
    fig.position.x = Math.max(s.x, s.z) * 0.5 + 1.2;
  }

  function clear() { group.children.slice().forEach((m) => { group.remove(m); m.geometry.dispose(); m.material.dispose(); }); }
  /* parts: [{name, mesh:{pos,nor,col,idx}, doubleSided, rough}] */
  function setParts(parts) {
    clear();
    parts.forEach((p) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.mesh.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(p.mesh.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(p.mesh.col, 3));
      g.setIndex(new THREE.BufferAttribute(p.mesh.idx, 1));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.rough != null ? p.rough : 0.9, metalness: 0, side: p.doubleSided ? THREE.DoubleSide : THREE.FrontSide, wireframe: opt.wire }));
      m.castShadow = true; m.receiveShadow = true; group.add(m);
    });
    bbox.setFromObject(group); if (bbox.isEmpty()) bbox.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
    layoutScene();
    if (!hasFit) { hasFit = true; fit(); }
    dirty = true;
  }
  function setOpt(k, v) {
    opt[k] = v;
    if (k === "grid" && grid) grid.visible = v;
    if (k === "shadows") { sun.castShadow = v; ground.receiveShadow = v; group.children.forEach((m) => { m.material.needsUpdate = true; }); }
    if (k === "wire") group.children.forEach((m) => { m.material.wireframe = v; });
    if (k === "scale") fig.visible = v;
    dirty = true;
  }

  /* Maus und Touch: links drehen, rechts / Shift verschieben, Rad / zwei Finger zoomen */
  const ptr = new Map(); let pinch = 0;
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey }); if (ptr.size === 2) pinch = 0; cv.focus(); });
  cv.addEventListener("pointermove", (e) => {
    const p = ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 2) {
      const a = [...ptr.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch) { cam.dist = Math.min(Math.max(cam.dist * pinch / d, 0.3), 300); updateCam(); } pinch = d; return;
    }
    if (p.b === 2 || p.b === 1 || p.sh || e.shiftKey) {
      const k = cam.dist * 0.0016, right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), upv = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      cam.target.addScaledVector(right, -dx * k).addScaledVector(upv, dy * k); if (cam.target.y < -2) cam.target.y = -2;
    } else { cam.az -= dx * 0.0069; cam.el = Math.min(Math.max(cam.el + dy * 0.0069, -0.2), 1.5); }
    updateCam();
  });
  const up = (e) => { ptr.delete(e.pointerId); pinch = 0; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.min(Math.max(cam.dist * Math.exp(e.deltaY * 0.0012), 0.3), 300); updateCam(); }, { passive: false });
  cv.tabIndex = 0;

  function loop() { if (disposed) return; raf = requestAnimationFrame(loop); if (dirty) { dirty = false; renderer.render(scene, camera); } }
  resize(); updateCam(); loop();

  return {
    setParts: setParts, setOpt: setOpt, fit: fit, resize: resize, opt: opt, canvas: cv,
    render() { renderer.render(scene, camera); },
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); clear(); if (grid) { grid.geometry.dispose(); grid.material.dispose(); } renderer.dispose(); if (cv.parentNode) cv.parentNode.removeChild(cv); }
  };
}
