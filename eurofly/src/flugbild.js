// ===== flugbild.js · Seitenansicht eines Flugzeugs als kleines Bild (seit Euro Flight Simulator v0.46) =====
// Für die Flugzeugwahl vor dem freien Flug und den Ladebildschirm. Wird aus den Netzen des Modells auf eine 2D-Fläche gezeichnet (kein WebGL, kein eigenes Bild je Flugzeug nötig).
import { alleTriebwerke, alleBeine, rumpfGanz, istProp, propParams, propOffset, teilNetz } from "ef/planemesh.js";
const BILD = new Map();
export function flugzeugBild(d, W, H) {
  W = W || 420; H = H || 130; const m0 = d.mdl, key = W + "|" + d.name + "|" + d.color + "|" + ["body", "wing", "vtail", "eng"].map((k) => (m0[k] ? m0[k].p.length + ":" + m0[k].f.length + ":" + (m0[k].p[0] || []).join() : "")).join("|") + "|" + (m0.parts || []).length;
  if (BILD.has(key)) return BILD.get(key); const m = rumpfGanz(m0), F = [], dazu = (M, o, z) => { if (!M || !M.p) return; o = o || [0, 0, 0]; M.f.forEach((f) => { const v = f.v.map((i) => { const q = M.p[i]; return [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; }); F.push({ v: v, c: f.t === "win" ? "#22303A" : f.c || d.color || "#888888", x: v.reduce((s, q) => s + q[0], 0) / v.length + (z || 0) }); }); };
  dazu(m.body); dazu(m.vtail); dazu(m.htail); dazu(m.wing); (m.parts || []).forEach((q) => { try { dazu(teilNetz(q), null, 0.05); } catch (e) {} });
  alleTriebwerke(m).forEach((e) => { if (!istProp(m) || propParams(m).gondel) dazu(m.eng, e.p); }); alleBeine(m).forEach((b) => { dazu(m[b.k], [b.x, b.R, b.z]); });
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; F.forEach((f) => f.v.forEach((q) => { a0 = Math.min(a0, q[2]); a1 = Math.max(a1, q[2]); b0 = Math.min(b0, q[1]); b1 = Math.max(b1, q[1]); })); F.sort((p, q) => p.x - q.x);
  const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), s = Math.min((W - 10) / (a1 - a0 || 1), (H - 10) / (b1 - b0 || 1)), X = (z) => W / 2 - (z - (a0 + a1) / 2) * s, Y = (y) => H / 2 - (y - (b0 + b1) / 2) * s; g.lineJoin = "round"; g.lineWidth = 0.7;
  F.forEach((f) => {
    const u = f.v, n = [0, 0, 0]; for (let i = 0; i < u.length; i++) { const p = u[i], q = u[(i + 1) % u.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); }
    const l = Math.hypot(n[0], n[1], n[2]) || 1, h = 0.55 + 0.45 * Math.max(0, Math.min(1, Math.abs(n[0]) / l * 0.6 + n[1] / l * 0.4)), k = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(f.c), C = k ? [1, 2, 3].map((i) => Math.round(parseInt(k[i], 16) * h)) : [140, 140, 140];
    g.fillStyle = g.strokeStyle = "rgb(" + C.join(",") + ")"; g.beginPath(); u.forEach((q, i) => { if (i) g.lineTo(X(q[2]), Y(q[1])); else g.moveTo(X(q[2]), Y(q[1])); }); g.closePath(); g.fill(); g.stroke();
  });
  if (istProp(m)) { const pr = propParams(m), po = propOffset(m); g.strokeStyle = "rgba(60,64,70,.8)"; g.lineWidth = 2; alleTriebwerke(m).forEach((e) => { const x = X(e.p[2] + po[2]); g.beginPath(); g.moveTo(x, Y(e.p[1] - pr.d / 2)); g.lineTo(x, Y(e.p[1] + pr.d / 2)); g.stroke(); }); }
  const u = c.toDataURL("image/png"); BILD.set(key, u); return u;
}
