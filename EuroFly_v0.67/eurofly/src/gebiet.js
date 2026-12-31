// ===== gebiet.js · Wetter nach Gebiet (seit Euro Flight Simulator v0.67) =====
// Ein weiches Feld g(x, z) von −1 (klarer Himmel, wenig Wind) bis +1 (dicke Wolken, viel Wind) liegt über der ganzen Map. Ein Gebiet ist etwa 50 km groß, das Feld wandert mit 8 m/s.
// Dieselbe Formel steht hier (Wind, Karte, Helligkeit) und im Wolken-Shader (stylepost.js), so passen Himmel und Wind zusammen. Gerechnet wird mit der echten Zeit: im Multiplayer sehen alle dasselbe.
// An ist es nur, wenn das Wetter von selbst wechselt (wetterlauf.js, W.reg). Die Regler geben weiter das Grundwetter vor, das Gebiet macht daraus mehr oder weniger.
import * as THREE from "three";

export const GB_U = { value: new THREE.Vector4(0, 0, 0, 0) };   /* Versatz x | Versatz z | Stärke (0 = aus) */
const K1 = 1 / 16000, K2 = 1 / 37000, K3 = 1 / 7000, TEMPO = 8;
const phase = () => (Date.now() / 1000 * TEMPO * K1) % (Math.PI * 200);
/* Stärke je nach Grundwetter: bei klarem Grundwetter sind die Wolkengebiete kleiner */
export const staerke = (menge) => 0.6 + 0.4 * Math.min(1, menge / 45);
export function setzen(k) { const p = phase(); GB_U.value.set(p % (Math.PI * 2), 1.7, k, (p * 1.7) % (Math.PI * 2)); }
export function feld(x, z) {
  const p = phase(), n = Math.sin(x * K1 + p + 1.1 * Math.sin(z * K2)) * Math.cos(z * K1 * 0.87 + 1.7 + 0.9 * Math.sin(x * K2)) + 0.22 * Math.sin(x * K3 + z * K3 * 0.6 + p * 1.7);
  return Math.max(-1, Math.min(1, 1.45 * n / (0.35 + Math.abs(n))));
}
/* Bewölkung 0…1 an einer Stelle aus dem Grundwetter m */
export const menge = (m, g, k) => (g > 0 ? m + (Math.max(m, 0.97) - m) * g * 0.95 * k : m * (1 + g));
export const GB_GLSL = `uniform vec4 uReg; float gbG = 0.0;
void gebiet(vec2 p) {
  if (uReg.z < 0.01) { gbG = 0.0; return; }
  float n = sin(p.x * ${K1.toExponential(6)} + uReg.x + 1.1 * sin(p.y * ${K2.toExponential(6)})) * cos(p.y * ${(K1 * 0.87).toExponential(6)} + uReg.y + 0.9 * sin(p.x * ${K2.toExponential(6)})) + 0.22 * sin(p.x * ${K3.toExponential(6)} + p.y * ${(K3 * 0.6).toExponential(6)} + uReg.w);
  gbG = clamp(1.45 * n / (0.35 + abs(n)), -1.0, 1.0);
}
`;
