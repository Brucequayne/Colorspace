// ===== blinklicht.js · Blinklichter am Flugzeug bei Nacht (seit Euro Flight Simulator v0.77) =====
// Rote Blinklichter an beiden Flügelspitzen und unten am Rumpf. Keine Lichtquellen, nur ein heller Kern mit Schein; von weitem bleibt er mindestens ein paar Bildpunkte groß.
// Die Spitzen hängen an der Flügelbiegung (wingflex.js). Fehlt nach einem Unfall etwas, bleiben die Lichter aus.
import * as THREE from "three";

let TEX = null;
const tex = () => { if (TEX) return TEX; const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.12, "rgba(255,215,205,1)"); g.addColorStop(0.25, "rgba(255,60,40,.75)"); g.addColorStop(0.55, "rgba(255,25,15,.2)"); g.addColorStop(1, "rgba(255,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); TEX = new THREE.CanvasTexture(c); TEX.colorSpace = THREE.SRGBColorSpace; return TEX; };
/* kurzer Blitz, weich an und aus: Spitzen doppelt, Rumpf einmal dazwischen */
const blitz = (u, a, l) => { const x = (u - a) / l; return x < 0 || x > 1 ? 0 : Math.sin(x * Math.PI); };

export class Blinklichter {
  /* P = flugzeugAusModell(…), tips = [Vector3, Vector3] relativ zum Schwerpunkt (fehlt es, aus dem Flügelnetz) */
  constructor(P) {
    this.P = P; this.L = []; this.v = new THREE.Vector3(); const B = new THREE.Box3(), dazu = (x, y, z, rumpf) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); s.position.set(x, y, z); s.visible = false; s.renderOrder = 4; P.group.add(s); this.L.push({ s: s, r: rumpf }); if (!rumpf && P.flex) P.flex.anhaengen(s, x); };
    const W = P.netz && P.netz.wing; if (W) { const p = W.geometry.attributes.position, o = W.position; let m = 0; for (let i = 0; i < p.count; i++) m = Math.max(m, Math.abs(p.getX(i))); let y = 0, z = 0, n = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > m - 0.25) { y += p.getY(i); z += p.getZ(i); n++; } if (n) [1, -1].forEach((k) => dazu(k * (m + 0.1) + o.x, y / n + o.y, z / n + o.z, false)); }
    const R = P.netz && P.netz.body; if (R) { const p = R.geometry.attributes.position, o = R.position; if (!R.geometry.boundingBox) R.geometry.computeBoundingBox(); B.copy(R.geometry.boundingBox); const zm = (B.min.z + B.max.z) / 2, lz = (B.max.z - B.min.z) * 0.08; let y = 1e9; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - zm) < lz && Math.abs(p.getX(i)) < 0.8) y = Math.min(y, p.getY(i)); if (y > 1e8) y = B.min.y; dazu(o.x, y - 0.14 + o.y, zm + o.z, true); }
  }
  /* nacht 0…1, an = Strom da und nichts abgebrochen, ph = Versatz in s (jedes Flugzeug blinkt für sich) */
  update(nacht, an, cam, ph) {
    const u = (performance.now() / 1000 + (ph || 0)) % 1.5, a = an && nacht > 0.02 ? nacht : 0, sp = Math.max(blitz(u, 0, 0.13), blitz(u, 0.22, 0.13)), ru = blitz(u, 0.8, 0.2);
    this.L.forEach((l) => { const k = a * (l.r ? ru : sp); l.s.visible = k > 0.03; if (!l.s.visible) return; l.s.getWorldPosition(this.v); const d = this.v.distanceTo(cam.position); l.s.scale.setScalar(Math.max(1.3, d * 0.014) * (0.7 + 0.3 * k)); l.s.material.opacity = k * (d > 9000 ? Math.max(0, 1 - (d - 9000) / 9000) : 1); });
  }
  dispose() { this.L.forEach((l) => { l.s.removeFromParent(); l.s.material.dispose(); }); this.L = []; }
}
