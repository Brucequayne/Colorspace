// ===== vegetation.js · Vegetation: Typen, Pinsel-Gruppen mit Wahrscheinlichkeiten, Instanzen, Wind =====
// Eine Pinsel-Gruppe ist eine Auswahl von Typen, jeder mit Wahrscheinlichkeit (Gewicht). Beim Pinseln wird pro Pflanze
// zufällig nach Gewicht gewählt. Später kommen hier die FBX-Assets als weitere Typen dazu, die Gruppen funktionieren gleich.
import { GQ } from "ef/grafikwerte.js";
import * as THREE from "three";
import { L2, tl, clamp, DEG } from "ef/core.js";
import { MODELS } from "ef/models.js";
import { LODG, LOD_DATEI, lodLaden } from "ef/veglod.js";
import { ProcVeg } from "ef/procveg.js";
import { Bodendecke } from "ef/bodendecke.js";
import { Buendel, statisch } from "ef/buendel.js";

// sp = Mindestabstand, col = Kollisionsradius bei Größe 1 (0 = keine Kollision; bei Bäumen nur der Stamm), blades = Gras aus Halmen
export const TYPES = {
  pine: { n: L2("Kiefer", "Pine"), sp: 2.6, shadow: true, sway: 1, col: 0.28 },
  fir: { n: L2("Tanne", "Fir"), sp: 2.4, shadow: true, sway: 0.8, col: 0.24 },
  oak: { n: L2("Laubbaum", "Broadleaf"), sp: 3.2, shadow: true, sway: 1, col: 0.4 },
  birch: { n: L2("Birke", "Birch"), sp: 2.2, shadow: true, sway: 1.3, col: 0.2 },
  bush: { n: L2("Busch", "Bush"), sp: 1.4, shadow: true, sway: 0.6, col: 0 },
  grass: { n: L2("Gras", "Grass"), sp: 0.38, shadow: false, sway: 2.2, col: 0, blades: true },
  grasslong: { n: L2("Hohes Gras", "Tall grass"), sp: 0.42, shadow: false, sway: 2.6, col: 0, blades: true },
  grassdry: { n: L2("Trockenes Gras", "Dry grass"), sp: 0.4, shadow: false, sway: 2.2, col: 0, blades: true },
  grassshort: { n: L2("Kurzes Gras", "Short grass"), sp: 0.34, shadow: false, sway: 1.4, col: 0, blades: true },
  grassdark: { n: L2("Dunkles Gras", "Dark grass"), sp: 0.38, shadow: false, sway: 2.2, col: 0, blades: true },
  flowers: { n: L2("Blumen", "Flowers"), sp: 0.45, shadow: false, sway: 2, col: 0, blades: true },
  pebbles: { n: L2("Kiesel (fußballgroß)", "Pebbles (football size)"), sp: 0.6, shadow: false, sway: 0, col: 0 },
  stones: { n: L2("Kleine Steine", "Small stones"), sp: 0.8, shadow: true, sway: 0, col: 0 },
  rock: { n: L2("Stein", "Rock"), sp: 1.8, shadow: true, sway: 0, col: 0.55 },
  stonem: { n: L2("Mittlerer Stein", "Medium rock"), sp: 1.6, shadow: true, sway: 0, col: 0.6 },
  slab: { n: L2("Felsplatte", "Rock slab"), sp: 2.5, shadow: true, sway: 0, col: 0 },
  boulder: { n: L2("Großer Felsbrocken", "Boulder"), sp: 3.2, shadow: true, sway: 0, col: 1.55 },
  cliff: { n: L2("Fels (größer als ein Auto)", "Rock (larger than a car)"), sp: 5.5, shadow: true, sway: 0, col: 2.9 }
};
/* v0.40.1: Die Low-Detail-Modelle sind nur noch LOD (Ansicht aus der Ferne) der normalen Pflanzen, keine eigenen Arten mehr. Alte Karten mit „pine_l“, „oak_l“ usw. werden beim Laden
   auf die normalen Arten umgestellt (gleiche Stelle, Drehung und Größe), ebenso die Pinsel-Gruppen. */
export const artVon = (t) => (/_l$/.test(t) && LOD_DATEI[t.slice(0, -2)] ? t.slice(0, -2) : t);
function gruppenNormal(G) {
  const L = G.filter((g) => !(/^g[78]$/.test(g.id) && /low detail/i.test(g.n || "")));
  L.forEach((g) => { const o = []; (g.items || []).forEach((it) => { const a = artVon(it.t), d = o.find((q) => q.t === a); if (d) d.p = Math.min(100, d.p + it.p); else o.push(Object.assign({}, it, { t: a })); }); g.items = o; });
  return L;
}
const LODT = {};   /* normale Typen, die ein LOD haben */
Object.keys(LOD_DATEI).forEach((b) => { LODT[b] = true; });
const FELD = 64, BLOCK = 24, LODF = 6;   /* v0.39: Feld = 64 m (Speicher und Gras-Netz), Block = 24 × 24 Felder = 1536 m (Rückgängig, Speichern), Baum-Kachel = 6 × 6 Felder = 384 m */
const LOD_TILE = FELD * LODF;   /* Kachelgröße für Bäume/Steine mit LOD (m) */
const fkey = (fx, fz) => (fx + 2048) * 4096 + fz + 2048, bkey = (bx, bz) => (bx + 128) * 256 + bz + 128, div = (a, b) => Math.floor(a / b);
/* wachsende Zahlenliste (x, z, rot, Größe je Pflanze): halb so viel Speicher wie eine normale Liste */
class Liste {
  constructor(a, n) { this.a = a || new Float32Array(16); this.n = n || 0; }
  push(x, z, rot, s) { if (this.n + 4 > this.a.length) { const b = new Float32Array(Math.ceil(this.a.length * 1.6 / 4) * 4 + 4); b.set(this.a); this.a = b; } const a = this.a, n = this.n; a[n] = x; a[n + 1] = z; a[n + 2] = rot; a[n + 3] = s; this.n = n + 4; }
  kopie() { return new Liste(this.a.slice(0, this.n), this.n); }
}
export const LOD_STREU = 0.85;   /* jeder Baum wechselt an einer etwas anderen Stelle (85–100 % der Entfernung), damit keine Linie im Wald zu sehen ist */
// rot-Feld (seit v0.20.1, Format bleibt gleich): rot = Drehung (0–6,2) + 2π · code; code = frei (Bit 0) + 2 · Zufallszahl der Steinlage (0 = keine Kippung)
// frei = mit dem Pinsel auf Straße oder Grundstück gemalt: wird beim Umbauen der Straße nicht mehr entfernt
const TAU = Math.PI * 2, ROTMAX = { rock: 9, stonem: 9, stones: 9, pebbles: 9, boulder: 0.5, cliff: 0.45, slab: 0.2 };   // 9 = beliebig im Raum gedreht, sonst maximale Kippung (rad)
const fr = (v) => v - Math.floor(v);
function dec(rot) { const c = Math.floor((rot + 0.002) / TAU); return { yaw: rot - c * TAU, free: c & 1, seed: c >> 1 }; }
const QY = new THREE.Quaternion(), QT = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3();
function orient(q, t, rot) {
  const d = dec(rot), m = ROTMAX[t]; q.setFromAxisAngle(UP, d.yaw); if (!d.seed || !m) return q;
  const a = fr(Math.sin(d.seed * 12.9898) * 43758.5453), b = fr(Math.sin(d.seed * 78.233) * 24634.6345), c = fr(Math.sin(d.seed * 37.719) * 31415.9265);
  if (m >= 3) { const s1 = Math.sqrt(1 - a), s2 = Math.sqrt(a); return q.set(s1 * Math.sin(TAU * b), s1 * Math.cos(TAU * b), s2 * Math.sin(TAU * c), s2 * Math.cos(TAU * c)); }   // gleichverteilte Zufallsdrehung
  AX.set(Math.cos(a * TAU), 0, Math.sin(a * TAU)); QT.setFromAxisAngle(AX, b * m); return q.premultiply(QT);
}
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const BIG = 1.2;   // ab diesem Mindestabstand zählt ein Typ als groß
export const DEFAULT_GROUPS = [
  { id: "g1", n: "Nadelwald", items: [{ t: "pine", p: 55 }, { t: "fir", p: 30 }, { t: "bush", p: 10 }, { t: "rock", p: 5 }], dens: 3, smin: 0.85, smax: 1.25, slopeMin: 0, slope: 38, road: 3 },
  { id: "g2", n: "Laubwald", items: [{ t: "oak", p: 50 }, { t: "birch", p: 25 }, { t: "bush", p: 25 }], dens: 2.5, smin: 0.85, smax: 1.2, slopeMin: 0, slope: 32, road: 3 },
  { id: "g3", n: "Wiese", items: [{ t: "grass", p: 40 }, { t: "grassshort", p: 25 }, { t: "grasslong", p: 15 }, { t: "grassdry", p: 8 }, { t: "flowers", p: 12 }], dens: 55, smin: 0.8, smax: 1.3, slopeMin: 0, slope: 35, road: 0.5 },
  { id: "g5", n: "Wildes Gras", items: [{ t: "grasslong", p: 45 }, { t: "grass", p: 25 }, { t: "grassdark", p: 15 }, { t: "grassdry", p: 15 }], dens: 75, smin: 0.85, smax: 1.4, slopeMin: 0, slope: 40, road: 0.5 },
  { id: "g6", n: "Steine gemischt", items: [{ t: "pebbles", p: 40 }, { t: "stones", p: 25 }, { t: "stonem", p: 18 }, { t: "boulder", p: 12 }, { t: "cliff", p: 5 }], dens: 4, smin: 0.7, smax: 1.4, slopeMin: 0, slope: 70, road: 2 },
  { id: "g4", n: "Felsen", items: [{ t: "boulder", p: 50 }, { t: "cliff", p: 30 }, { t: "slab", p: 20 }], dens: 1, smin: 0.7, smax: 1.5, slopeMin: 0, slope: 80, road: 3 }
];

export class Vegetation {
  constructor(world) {
    this.world = world; this.group = new THREE.Group(); statisch(this.group);   /* v0.40 */
    /* v0.39: Pflanzen liegen in Blöcken und Feldern statt in einer großen Liste je Typ. Jede Änderung fasst nur die berührten Felder an.
       gen/g: Copy-on-write. stand() merkt sich die Blöcke (kostet fast nichts), danach geänderte Blöcke und Felder werden vorher kopiert. */
    this.ver = 0; this.vm = 0; this.bl = new Map(); this.gen = 1; this.anz = 0; this.sv = new Set();   /* sv: seit dem letzten Speichern geänderte Blöcke */
    this.uS = new Map(); this.uB = new Map(); this.dS = new Set(); this.dB = new Set(); this.todo = []; this.sKey = ""; this.sofort = false; this.sichtB = 34000; this.gitter = [];
    this.groups = JSON.parse(JSON.stringify(DEFAULT_GROUPS));
    this.time = { value: 0 }; this.wind = { value: 0.4 }; this.windDir = { value: new THREE.Vector2(0, 1) };
    this.geo = {}; this.mat = {};
    // Gras-Sichtweite (seit v0.19): Gras, Blumen und Kleinkram liegen in Kacheln (TILE m), weiter entfernte Kacheln werden nicht gezeichnet,
    // davor schrumpfen die Halme weich weg. limit = false (Map-Editor): alles sichtbar
    this.dist = { value: 200 }; this.distV = { value: 200 }; this.hoeheF = 1;   /* v0.40: distV = Sichtweite nach Flughöhe (aus 400 m Höhe ist ein Grasbüschel kleiner als ein Bildpunkt und flimmert nur noch) */
    this.limit = true;
    this.distN = { value: 0 }; this.distM = { value: 1e6 }; this.distX = { value: 1e6 };   /* Gras-Zwischenstufe (v0.25.3): innerer und äußerer Radius des Rings (setzt procveg.js) */
    
    /* LOD (seit v0.15.5): Modus und Modelle; die Dateien laden im Hintergrund, danach werden betroffene Typen neu gebaut */
    this.buB = new Buendel(this.group, 1536);   /* ferne gemalte Bäume, zusammengefasst (v0.40) */
    this.decke = new Bodendecke(this);   /* Pflanzendecke bis zum Horizont (v0.39.9) */
    this.proc = new ProcVeg(this, TYPES);   /* prozedurale Vegetation aus der Bodenart (v0.19) */
    this.q = 1; this.qg = 1;   /* Vegetationsdichte der Grafikeinstellung (v0.23): 1 = Hoch (wie in der Karte), Mittel/Niedrig zeigen nur einen festen Anteil */
    this.lodD = { value: GQ.baumD }; this.fernD = { value: 1500 };   /* fernD: ab hier stehen die Fernring-Bäume (procveg.js) */ this.lodReady = false; this.lodKey = null;
    lodLaden().then((n) => { this.lodReady = n > 0; this.proc.reset(); this.alleNeu(false); });
  }
  /* v0.71: qg = Dichte von Gras und Kleinkram, getrennt von Bäumen, Büschen und Felsen (q) */
  setQ(q, qg) { q = clamp(+q || 1, 0.05, 1); if (qg != null) { qg = clamp(+qg || 0, 0, 1); if (qg !== this.qg) { this.qg = qg; this.qg0 = 1; } } const gk = q >= 0.6 ? 2 : 1; if (gk !== (this.grassK || 1)) { this.grassK = gk; if (this.distBase != null) this.setDist(this.distBase); this.proc.last = ""; }   /* v0.23.1: Gras/Wiese bei Hoch und Mittel doppelt so weit sichtbar */
    if (q === this.q && !this.qg0) return; this.q = q; this.qg0 = 0; this.alleNeu(true); this.proc.reset(); }
  /* bleibt Instanz k bei der Dichte q sichtbar? Fester Zufall aus der Lage: beim Umschalten verschwinden immer dieselben Pflanzen */
  keepI(a, k, dq) { if (dq >= 1) return true; const h = Math.sin(a[k] * 12.9898 + a[k + 1] * 78.233) * 43758.5453; return h - Math.floor(h) < dq; }
  /* v0.71: volle Modelle bis m Meter (vorher drei feste Stufen) */
  setLod(m) {
    if (m === this.lodD.value) return; this.lodD.value = m; this.lodKey = null; this.culled = null; this.proc.last = "";
  }
  name(t) { return tl(TYPES[t].n); }
  geoOf(t) { if (!this.geo[t]) this.geo[t] = MODELS[t](); return this.geo[t]; }
  /* v0.40: Gras ab etwa 150 m – jeder Halm nur noch ein Dreieck statt drei (der Knick im Halm ist dort kleiner als ein Bildpunkt). n = Anteil der Halme, k = Breite */
  halmGeo(t, n, k) {
    const key = "halm:" + t + ":" + n; if (this.geo[key]) return this.geo[key]; const g = this.geoOf(t), at = g.attributes, ges = at.position.count, H = t === "flowers" ? 90 : ges, nb = Math.floor(H / 9), keep = Math.max(5, Math.ceil(nb * n)), r = new THREE.BufferGeometry();
    ["position", "color", "normal"].forEach((nm) => { const A = at[nm].array, o = []; for (let b = 0; b < keep; b++) { const p = b * 27, L = [p, p + 3, p + 24]; if (nm !== "position") L.forEach((q) => o.push(A[q], A[q + 1], A[q + 2])); else { const mx = (A[p] + A[p + 3]) / 2, mz = (A[p + 2] + A[p + 5]) / 2; L.forEach((q, i) => o.push(i < 2 ? mx + (A[q] - mx) * k : A[q], A[q + 1], i < 2 ? mz + (A[q + 2] - mz) * k : A[q + 2])); } } for (let i = H * 3; i < ges * 3; i++) o.push(A[i]); r.setAttribute(nm, new THREE.Float32BufferAttribute(o, 3)); });
    r.computeBoundingSphere(); r.computeBoundingBox(); return (this.geo[key] = r);
  }
  /* Halme eines Gras-Netzes nach Entfernung der Kachel zur Kamera: voll oder vereinfacht (v0.40) */
  grasLod(m, t, d) { const w = m.userData.lod2 ? d > 150 : d > 175; if (w === !!m.userData.lod2) return; m.userData.lod2 = w; m.geometry = w ? this.halmGeo(t, 1, 1.25) : this.geoOf(t); }
  ringGeo(t, weit) {
    if (weit) {   /* v0.39.5: äußerer Ring – ein Drittel der Halme, dafür breiter und etwas höher, damit sie aus 1 km noch zu sehen sind */
      const k = "ring2:" + t; if (this.geo[k]) return this.geo[k]; const g = this.halmGeo(t, 0.34, 1.25), keep = g.attributes.position.count, r = new THREE.BufferGeometry();
      ["position", "color", "normal"].forEach((n) => { const at = g.attributes[n]; r.setAttribute(n, new THREE.Float32BufferAttribute(at.array.slice(0, keep * at.itemSize), at.itemSize)); });
      r.scale(2.6, 1.45, 2.6); r.attributes.normal = new THREE.Float32BufferAttribute(g.attributes.normal.array.slice(0, keep * 3), 3); r.computeBoundingSphere(); r.computeBoundingBox(); this.geo[k] = r; return r;
    }
    /* Ring-Gras (v0.25.3): nur die erste Hälfte der Halme, spart Dreiecke in der Ferne */
    if (!TYPES[t].blades || t === "flowers") return this.geoOf(t);
    const k = "ring:" + t; if (this.geo[k]) return this.geo[k];
    return (this.geo[k] = this.halmGeo(t, 0.3, 2.2));
  }
  lodGeo(t) { return LODG[t] || null; }
  matOf(t, kind) {
    const mk = kind ? t + ":" + kind : t; if (this.mat[mk]) return this.mat[mk];
    const bl = TYPES[t].blades, m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !bl, side: bl ? THREE.DoubleSide : THREE.FrontSide }), sway = TYPES[t].sway, U = this;
    if (bl) m.emissive = new THREE.Color(0x10180A);   // Gras etwas Eigenleuchten, damit es im Schatten nicht schwarz wird
    const small = TYPES[t].sp < BIG, ring = kind === "ring" || kind === "ring2", weit = kind === "ring2";
    if (sway || small || kind) m.onBeforeCompile = (sh) => {
      // Gras: Rückseiten der Halme nicht abdunkeln (sonst kehrt sich die Normale nach unten um → schwarze Flecken)
      if (bl) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - 1\.0/, "1.0"));   // Wind: Höhe × Windstärke × Typ in Windrichtung, Böen mit Phase je Pflanze aus ihrer Lage
      sh.uniforms.uTime = U.time; sh.uniforms.uWind = U.wind; sh.uniforms.uWindDir = U.windDir; sh.uniforms.uDist = U.distV; if (ring) { sh.uniforms.uDistN = weit ? U.distM : U.distN; sh.uniforms.uDistM = weit ? U.distX : U.distM; }
      // Kleinkram: ab 80 % der Sichtweite weich wegschrumpfen
      /* Ring (v0.25.3): wächst zwischen 80 % und 100 % des inneren Radius ein und schrumpft vor dem äußeren Radius wieder weg */
      if (ring) sh.vertexShader = "uniform float uDistN; uniform float uDistM;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float gd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); transformed *= smoothstep(uDistN * 0.8, uDistN, gd) * (1.0 - smoothstep(uDistM * 0.8, uDistM, gd)); }\n#endif");
      if (small && !ring) sh.vertexShader = "uniform float uDist;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float gd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); transformed *= 1.0 - smoothstep(uDist * 0.8, uDist, gd); }\n#endif");
      if (kind === "fullP" || kind === "lodP") sh.uniforms.uFernD = U.fernD;
      if (kind && !ring) {   /* LOD-Umschaltung je Pflanze nach Entfernung zur Kamera: full verschwindet jenseits, lod diesseits der Grenze (seit v0.15.5) */
        sh.uniforms.uLodD = kind === "fern" ? U.fernD : U.lodD;
        sh.vertexShader = "uniform float uLodD; " + (/P$/.test(kind) ? "uniform float uFernD;" : "") + "\n" + sh.vertexShader.replace("#include <project_vertex>", "#ifdef USE_INSTANCING\n{ float lgd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz), lgk = uLodD * (" + LOD_STREU.toFixed(2) + " + " + (1 - LOD_STREU).toFixed(2) + " * fract(sin(dot(instanceMatrix[3].xz, vec2(0.129898, 0.78233))) * 437.5453)); " + (/^full/.test(kind) ? "if (lgd > lgk) transformed *= 0.0;" : "if (lgd <= lgk) transformed *= 0.0;") +
          /* v0.67: gewachsene Bäume (procveg.js). Kern-Bäume (kleine Marke in der Matrix) stehen in Nah und Fern an derselben Stelle und werden dort nur ausgetauscht, alle anderen schrumpfen davor weg. So kommt beim Wegfliegen kein Baum mehr dazu */
          (/P$/.test(kind) ? " float lgf = uFernD * (lgk / uLodD); if (abs(instanceMatrix[1].x) > 5.0e-5) { if (lgd > lgf) transformed *= 0.0; } else transformed *= 1.0 - smoothstep(lgf * 0.8, lgf, lgd);" : "") +
          (kind === "fern" ? " transformed *= mix(0.66667, 1.0, smoothstep(uLodD, uLodD * 2.4, lgd));" : "") + " }\n#endif\n#include <project_vertex>");
      }
      if (!sway) return; sh.uniforms.uSway = { value: sway };
      sh.vertexShader = "uniform float uTime;uniform float uWind;uniform float uSway;uniform vec2 uWindDir;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat wph = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;\nfloat wy = max(0.0, position.y);\nfloat wk = wy * uWind * uSway;\n" +
        "float gust = 0.6 + 0.4 * sin(uTime * 0.7 + dot(instanceMatrix[3].xz, uWindDir) * 0.05);\n" +
        "vec2 wo = uWindDir * (0.035 + sin(uTime * 1.9 + wph) * 0.03) * gust + vec2(-uWindDir.y, uWindDir.x) * sin(uTime * 3.1 + wph * 1.7) * 0.012;\n" +
        "vec3 wl = (inverse(mat3(instanceMatrix)) * vec3(wo.x, 0.0, wo.y)) * wk;\ntransformed += wl;\n#endif");
    };
    const pk = "veg-" + [bl ? 1 : 0, sway ? 1 : 0, small ? 1 : 0, kind || ""].join(); m.customProgramCacheKey = () => pk;   /* v0.72: Windstärke ist ein Regler statt fester Text. So teilen sich alle Pflanzen gleicher Bauart einen Shader (vorher je Art ein eigener, zusammen über 60) */
    return (this.mat[mk] = m);
  }
  // ---------- Felder und Blöcke (v0.39) ----------
  /* Feld an (x, z) zum Lesen (oder undefined) */
  feld(x, z) { return this.feldF(div(x, FELD), div(z, FELD)); }
  feldF(fx, fz) { const B = this.bl.get(bkey(div(fx, BLOCK), div(fz, BLOCK))); return B && B.f.get(fkey(fx, fz)); }
  /* Feld zum Ändern: legt es an oder kopiert es, wenn es noch zu einem gemerkten Stand gehört */
  feldW(fx, fz) {
    const bx = div(fx, BLOCK), bz = div(fz, BLOCK), bk = bkey(bx, bz), k = fkey(fx, fz), g = this.gen; let B = this.bl.get(bk);
    if (!B) this.bl.set(bk, (B = { k: bk, bx: bx, bz: bz, g: g, f: new Map(), lod: null })); else if (B.g !== g) this.bl.set(bk, (B = { k: bk, bx: bx, bz: bz, g: g, f: new Map(B.f), lod: null }));
    let F = B.f.get(k); if (F && F.g === g) return F; this.sv.add(bk);
    if (!F) { F = { k: k, fx: fx, fz: fz, g: g, by: {}, eig: {}, n0: 0, n1: 0, grid: null }; B.lod = null; } else { const A = F; F = { k: k, fx: fx, fz: fz, g: g, by: Object.assign({}, A.by), eig: {}, n0: A.n0, n1: A.n1, grid: A.grid }; A.grid = null; if (F.grid) this.gitter.push(F); B.lod = null; }
    B.f.set(k, F); return F;
  }
  listeW(F, t) { let L = F.by[t]; if (!L) { L = F.by[t] = new Liste(); F.eig[t] = 1; } else if (!F.eig[t]) { L = F.by[t] = L.kopie(); F.eig[t] = 1; } return L; }
  /* alle Felder, die ein Rechteck berühren */
  felder(x0, z0, x1, z1, fn) { for (let a = div(x0, FELD); a <= div(x1, FELD); a++) for (let b = div(z0, FELD); b <= div(z1, FELD); b++) { const F = this.feldF(a, b); if (F) fn(F); } }
  jedes(fn) { this.bl.forEach((B) => B.f.forEach((F) => { fn(F); })); }
  /* Suchgitter (2 m) eines Feldes: entsteht erst, wenn dort gesucht wird; höchstens 500 Felder gleichzeitig */
  gitterVon(F) {
    if (F.grid) return F.grid; const G = F.grid = new Array(1024), x0 = F.fx * FELD, z0 = F.fz * FELD;
    Object.keys(F.by).forEach((t) => { const L = F.by[t], a = L.a; for (let k = 0; k < L.n; k += 4) { const i = Math.min(31, Math.max(0, div(a[k] - x0, 2))) * 32 + Math.min(31, Math.max(0, div(a[k + 1] - z0, 2))); (G[i] || (G[i] = [])).push(t, a[k], a[k + 1], a[k + 3]); } });
    this.gitter.push(F); if (this.gitter.length > 500) this.gitter.splice(0, 250).forEach((q) => { q.grid = null; }); return G;
  }
  /* Pflanzen in den 2-m-Zellen um (x, z), r = Zellen: fn(typ, x, z, größe), true = abbrechen */
  um(x, z, r, fn) {
    const gx = div(x, 2), gz = div(z, 2);
    for (let fa = (gx - r) >> 5; fa <= (gx + r) >> 5; fa++) for (let fb = (gz - r) >> 5; fb <= (gz + r) >> 5; fb++) {
      const F = this.feldF(fa, fb); if (!F) continue; const G = this.gitterVon(F), ox = fa * 32, oz = fb * 32, i0 = Math.max(0, gx - r - ox), i1 = Math.min(31, gx + r - ox), j0 = Math.max(0, gz - r - oz), j1 = Math.min(31, gz + r - oz);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = G[i * 32 + j]; if (l) for (let k = 0; k < l.length; k += 4) if (fn(l[k], l[k + 1], l[k + 2], l[k + 3])) return true; }
    }
    return false;
  }
  // Platz frei? Seit v0.12 getrennt nach Größenklasse: Kleines (Gras, Blumen, Kiesel) hält nur Abstand zu Kleinem,
  // Großes (Bäume, Büsche, Steine) nur zu Großem. So kann man in einen Wald Gras malen und auf eine Wiese Bäume.
  // Kleines wächst nicht im Stamm bzw. Fels. k = Abstandsfaktor der Gruppe (unter 1 = dichter).
  free(x, z, sp, k) {
    k = k == null ? 1 : k;
    const big = sp >= BIG;
    return !this.um(x, z, Math.ceil((sp * Math.max(1, k) + 3) / 2), (t, px, pz, gr) => {
      const T = TYPES[t], ob = T.sp >= BIG; let s;
      if (ob === big) s = Math.max(sp, T.sp) * k; else if (ob) s = (T.col ? T.col * gr : T.sp * 0.3 * gr) + 0.12; else return false;
      const dx = px - x, dz = pz - z; return dx * dx + dz * dz < s * s;
    });
  }
  pick(g, R) {
    let sum = 0; g.items.forEach((it) => { if (TYPES[it.t]) sum += Math.max(0, it.p); });
    if (sum <= 0) return null; let v = R() * sum;
    for (const it of g.items) { if (!TYPES[it.t]) continue; v -= Math.max(0, it.p); if (v <= 0) return it.t; }
    return g.items[g.items.length - 1].t;
  }
  // Hindernisse in der Nähe (für die Fahrphysik): cb(x, z, radius) für alles mit Kollision
  near(x, z, R, cb) { this.um(x, z, Math.ceil(R / 2), (t, px, pz, s) => { const c = TYPES[t].col; if (c) cb(px, pz, c * s); }); }
  /* Bäume und Felsen mit Stamm-Kollision im Umkreis (Flugzeug-Schadensmodell, v0.35): cb(typ, x, z, größe, y, mesh, index) – gemalte und prozedurale */
  baeume(x, z, R, cb) {
    this.um(x, z, Math.ceil(R / 2), (t, px, pz, s) => { if (TYPES[t].col) cb(t, px, pz, s, null, null, -1); });
    this.proc.baeume(x, z, R, cb);
  }
  /* Maße eines Typs bei Größe 1: Höhe, Kronen-Radius, Stamm-Radius, Felsen (fällt nicht um) */
  typMass(t) {
    const c = this._tm || (this._tm = {}); if (c[t]) return c[t];
    const g = this.geoOf(t); if (!g.boundingBox) g.computeBoundingBox(); const bb = g.boundingBox, T = TYPES[t];
    return (c[t] = { h: Math.max(1, bb.max.y), rk: Math.max(0.5, Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2), rs: T.col || 0.3, fels: !T.sway });
  }
  // Gilt der Platz? Gelände vorhanden, Hangneigung zwischen min und max, Abstand zur Straße
  ok(g, x, z, frei) {
    const w = this.world, T = w.terrain;
    if (!T.inside(x, z)) return false;
    const ny = T.normalAt(x, z).y; if (ny < Math.cos(g.slope * DEG) || ny > Math.cos((g.slopeMin || 0) * DEG) + 1e-6) return false;
    if (frei) return true;   // Pinsel (seit v0.20.1): Straße und Grundstück sind kein Hindernis mehr – frei malen
    if (this.blocked(g, x, z)) return false;   // Zufallswald beim Erzeugen der Karte: nicht auf Straße und Grundstück
    return true;
  }
  // Liegt der Punkt dort, wo früher nicht gepflanzt werden durfte (Straße mit Abstand, Grundstück)? Solche Pflanzen sind „frei“ und bleiben beim Straßenbau stehen
  blocked(g, x, z) { const w = this.world; return w.roadDist(x, z) < 1.3 + g.road || !!(w.onPlot && w.onPlot(x, z, 1)) || !!(w.bauten && w.bauten.belegt(x, z, 0.8)) || !!(w.objs && w.objs.belegt(x, z, 0.8)); }
  // Pinseln: Anzahl aus Dichte (je 100 m²) × Fläche × Zeit
  paint(g, x, z, r, dt, R) {
    this.acc = (this.acc || 0) + g.dens / 100 * Math.PI * r * r * dt * 1.4;
    let n = Math.floor(this.acc); this.acc -= n; n = Math.min(n, 600);
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, t = this.pick(g, R);
      if (!t || !this.ok(g, px, pz, true) || !this.free(px, pz, TYPES[t].sp, g.sp == null ? 1 : g.sp)) continue;
      if (this.world.bauten && this.world.bauten.belegt(px, pz, 0.8)) continue;
      if (this.world.objs && this.world.objs.belegt(px, pz, 0.8)) continue;   /* nicht in Gebäude (seit v0.15) */
      const fre = this.blocked(g, px, pz) ? 1 : 0, seed = ROTMAX[t] ? 1 + Math.floor(R() * 900) : 0;   // Steine: zufällige Raumdrehung bzw. Kippung (seit v0.20.1)
      this.add(t, px, pz, R() * 6.2 + TAU * (fre + 2 * seed), g.smin + R() * (g.smax - g.smin));
    }
  }
  // ---------- Ändern ----------
  add(t, x, z, rot, s) {
    const F = this.feldW(div(x, FELD), div(z, FELD)), L = this.listeW(F, t); L.push(x, z, rot, s); if (TYPES[t].sp >= BIG) F.n0++; else F.n1++; this.anz++; this.ver = ++this.vm;
    if (F.grid) { const a = L.a, k = L.n - 4, i = Math.min(31, Math.max(0, div(a[k] - F.fx * FELD, 2))) * 32 + Math.min(31, Math.max(0, div(a[k + 1] - F.fz * FELD, 2))); (F.grid[i] || (F.grid[i] = [])).push(t, a[k], a[k + 1], a[k + 3]); }
    this.mark(F, t);
  }
  mark(F, t) { if (TYPES[t].sp < BIG) this.dS.add(F.k); else this.dB.add(fkey(div(F.fx, LODF), div(F.fz, LODF))); }
  /* Pflanzen eines Feldes löschen, für die weg(x, z, rot) zutrifft */
  siebe(F0, weg, only) {
    let F = null;
    Object.keys(F0.by).forEach((t) => {
      if (only && only.indexOf(t) < 0) return; const L0 = F0.by[t], a = L0.a; let k = 0; while (k < L0.n && !weg(a[k], a[k + 1], a[k + 2])) k += 4; if (k >= L0.n) return;
      if (!F) F = this.feldW(F0.fx, F0.fz); const L = this.listeW(F, t), b = L.a; let o = k, n = 0;
      for (; k < L.n; k += 4) { if (weg(b[k], b[k + 1], b[k + 2])) { n++; continue; } b[o] = b[k]; b[o + 1] = b[k + 1]; b[o + 2] = b[k + 2]; b[o + 3] = b[k + 3]; o += 4; }
      L.n = o; if (!o) delete F.by[t]; if (TYPES[t].sp >= BIG) F.n0 -= n; else F.n1 -= n; this.anz -= n; this.mark(F, t);
    });
    if (F) { F.grid = null; this.ver = ++this.vm; } return !!F;
  }
  erase(x, z, r, only) { const r2 = r * r; this.proc && this.proc.noPaint(x, z, r); this.felder(x - r, z - r, x + r, z + r, (F) => { this.siebe(F, (a, b) => (a - x) * (a - x) + (b - z) * (b - z) <= r2, only); }); }
  // Pflanzen im Kreis entfernen, für die fn(x, z) zutrifft (Gebäude-Pinsel, seit v0.15)
  eraseWhere(x, z, r, fn) { const r2 = r * r; this.felder(x - r, z - r, x + r, z + r, (F) => { this.siebe(F, (a, b) => (a - x) * (a - x) + (b - z) * (b - z) <= r2 && fn(a, b)); }); }
  /* Ausdünnen (v0.79): nimmt im Kreis den Anteil k (0…1) der Pflanzen weg, in der Mitte voll, zum Rand hin weich auslaufend. Zuerst gehen Pflanzen, die dicht neben einer anderen gleicher Größe stehen, darum
     entstehen keine Löcher. min = Restdichte, unter die es nirgends geht. cb(typ, anzahl) für die Anzeige.
     Gemalte Pflanzen werden wirklich gelöscht (die Map wird kleiner), für gewachsene merkt sich procveg.js die Restdichte je 16-m-Feld. Diese Karte läuft auch unter gemalten Pflanzen mit und kennt so die Grenze min */
  duenne(x, z, r, k, min, fern, cb) {
    const P = this.proc, w = (a, b) => { const d = Math.hypot(a - x, b - z) / r; return d >= 1 ? 0 : 1 - smooth((d - 0.35) / 0.65); }, re = Math.max(r, 14);
    this.felder(x - r, z - r, x + r, z + r, (F) => this.duenneFeld(F, (a, b) => { const g = w(a, b); return g > 0 && P.rest(a, b) > min + 0.004 ? g * k : 0; }, cb));
    P.senke(x, z, re, (a, b) => { const d = Math.hypot(a - x, b - z) / re; return d >= 1 ? 0 : k * (1 - smooth((d - 0.35) / 0.65)); }, min); P.lichte(x, z, re + 16, fern, cb);
  }
  duenneFeld(F0, w, cb) {
    const weg = new Map(), x0 = F0.fx * FELD, z0 = F0.fz * FELD;
    [true, false].forEach((gross) => {
      const n = gross ? F0.n0 : F0.n1; if (!n) return; const X = [], Z = [], W = [], T = [], I = []; let sum = 0, mx = 0;
      Object.keys(F0.by).forEach((t) => { if ((TYPES[t].sp >= BIG) !== gross) return; const L = F0.by[t], a = L.a; for (let i = 0; i < L.n; i += 4) { const g = w(a[i], a[i + 1]); X.push(a[i]); Z.push(a[i + 1]); W.push(g); T.push(t); I.push(i); sum += g; if (g > mx) mx = g; } });
      let q = Math.floor(sum + Math.random()); if (n > 3) q = Math.min(q, n - 4);   /* ab 4 Pflanzen gehört das Feld der Hand: Fiele es darunter, wüchsen plötzlich gewachsene Pflanzen hinein (procveg.js) */
      if (q <= 0) return; const N = X.length, C = Math.max(1, Math.sqrt(FELD * FELD / N) * 1.2), G = Math.ceil(FELD / C), kopf = new Int32Array(G * G).fill(-1), next = new Int32Array(N), tot = new Uint8Array(N), zx = (v) => Math.min(G - 1, Math.max(0, Math.floor(v / C)));
      for (let i = 0; i < N; i++) { const c = zx(X[i] - x0) * G + zx(Z[i] - z0); next[i] = kopf[c]; kopf[c] = i; }
      const eng = (i) => { const a = zx(X[i] - x0), b = zx(Z[i] - z0); let d = 4 * C * C; for (let u = Math.max(0, a - 1); u <= Math.min(G - 1, a + 1); u++) for (let v = Math.max(0, b - 1); v <= Math.min(G - 1, b + 1); v++) for (let j = kopf[u * G + v]; j >= 0; j = next[j]) { if (j === i || tot[j]) continue; const e = (X[j] - X[i]) ** 2 + (Z[j] - Z[i]) ** 2; if (e < d) d = e; } return d; };
      /* viermal so viele Kandidaten wie nötig auslosen (Mitte öfter als Rand), die engsten davon gehen */
      const K = [], da = new Uint8Array(N); for (let v = 0; v < q * 16 && K.length < q * 4; v++) { const i = Math.floor(Math.random() * N); if (da[i] || Math.random() * mx >= W[i]) continue; da[i] = 1; K.push([eng(i), i]); } K.sort((a, b) => a[0] - b[0]);
      let rest = q; const nimm = (i) => { tot[i] = 1; rest--; let s = weg.get(T[i]); if (!s) weg.set(T[i], (s = new Set())); s.add(I[i]); };
      const spaet = []; for (const c of K) { if (!rest) break; if (eng(c[1]) > c[0] * 1.7 + 1e-6) spaet.push(c[1]); else nimm(c[1]); } for (const i of spaet) { if (!rest) break; nimm(i); }   /* Nachbar eben erst verschwunden: nur, wenn sonst zu wenige zusammenkommen */
    });
    if (!weg.size) return; const F = this.feldW(F0.fx, F0.fz);
    weg.forEach((S, t) => { const L = this.listeW(F, t), b = L.a; let o = 0; for (let i = 0; i < L.n; i += 4) { if (S.has(i)) continue; if (o !== i) { b[o] = b[i]; b[o + 1] = b[i + 1]; b[o + 2] = b[i + 2]; b[o + 3] = b[i + 3]; } o += 4; } L.n = o; if (!o) delete F.by[t]; if (TYPES[t].sp >= BIG) F.n0 -= S.size; else F.n1 -= S.size; this.anz -= S.size; this.mark(F, t); if (cb) cb(t, S.size); });
    F.grid = null; this.ver = ++this.vm;
  }
  /* Dreiecke eines Modells (volle Stufe), für die Anzeige beim Ausdünnen */
  dreiecke(t) { const g = this.geoOf(t); return (g.index ? g.index.count : g.attributes.position.count) / 3; }
  // Pflanzen, die jetzt auf der Straße stehen, entfernen. box (v0.30.2, optional): nur in diesem Rechteck prüfen
  clearRoad(box, nah) {
    const w = this.world, weg = (x, z, rot) => !(box && (x < box[0] || x > box[2] || z < box[1] || z > box[3])) && (dec(rot).free ? !!nah && w.feldDist(x, z) < -0.3 : w.roadDist(x, z) < 1.5 || !!(w.onPlot && w.onPlot(x, z, 1)));
    /* nah (v0.39.2, beim Laden): nur Felder, die eine Straße berühren – so verschwindet Gras, das auf dem Asphalt (auch in den neuen weiten Kurven) steht */
    if (nah) { const L = []; this.jedes((F) => { const x = F.fx * FELD, z = F.fz * FELD; if (!w.roads.some((r) => r.bb && x < r.bb[2] && x + FELD > r.bb[0] && z < r.bb[3] && z + FELD > r.bb[1])) return; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (w.roadDist(x + i * FELD / 4, z + j * FELD / 4) < 13) { L.push(F); return; } }); L.forEach((F) => this.siebe(F, weg)); return; }
    if (box) this.felder(box[0], box[1], box[2], box[3], (F) => { this.siebe(F, weg); }); else { const L = []; this.jedes((F) => L.push(F)); L.forEach((F) => this.siebe(F, weg)); }
  }
  /* Pflanzen im Rechteck auf die neue Geländehöhe (ohne die prozedurale Vegetation zurückzusetzen) */
  markHeights(x0, z0, x1, z1) { this.felder(x0, z0, x1, z1, (F) => { if (F.n1) this.dS.add(F.k); if (F.n0) this.dB.add(fkey(div(F.fx, LODF), div(F.fz, LODF))); }); }
  /* Gelände hat sich in einem Rechteck geändert (Meter): Pflanzen dort bekommen neue Höhen */
  heightsChanged(x0, z0, x1, z1) { this.markHeights(x0, z0, x1, z1); this.proc && this.proc.resetBox(x0, z0, x1, z1); }
  count() { return this.anz; }
  // ---------- Rückgängig ----------
  /* Stand merken: nur die Liste der Blöcke. Alles, was danach geändert wird, kopiert sich vorher selbst. */
  stand() { if (this._st && this._st.ver === this.ver && this._st.anz === this.anz) return this._st; this.gen++; return (this._st = { ver: this.ver, anz: this.anz, bl: new Map(this.bl) }); }
  holen(S) {
    if (S.ver === this.ver && S.anz === this.anz) return; const alt = this.bl, neu = S.bl, ks = new Set([...alt.keys(), ...neu.keys()]);
    ks.forEach((k) => { const A = alt.get(k), B = neu.get(k); if (A === B) return; this.sv.add(k); const fs = new Set([...(A ? A.f.keys() : []), ...(B ? B.f.keys() : [])]); fs.forEach((f) => { const a = A && A.f.get(f), b = B && B.f.get(f); if (a === b) return; [a, b].forEach((F) => { if (!F) return; if (F.n1) this.dS.add(f); if (F.n0) this.dB.add(fkey(div(F.fx, LODF), div(F.fz, LODF))); }); }); });
    this.gen++; this.bl = new Map(neu); this.anz = S.anz; this.ver = S.ver; this._st = S; this.sKey = "";
  }
  // ---------- Netze: nur in der Nähe der Kamera (v0.39) ----------
  /* Alle vorhandenen Netze neu (neue Höhen, Dichte, LOD-Modelle); sofort = beim nächsten Bild in einem Rutsch bauen (nach dem Laden) */
  alleNeu(sofort) { this.uS.forEach((u, k) => this.dS.add(k)); this.uB.forEach((u, k) => this.dB.add(k)); this.sKey = ""; if (sofort) this.sofort = true; }
  refresh(all) { if (all) this.alleNeu(true); }
  lodVon(B) { if (B.lod) return B.lod; const L = B.lod = new Map(); B.f.forEach((F) => { if (!F.n0) return; const k = fkey(div(F.fx, LODF), div(F.fz, LODF)); let l = L.get(k); if (!l) L.set(k, (l = [])); l.push(F); }); return L; }
  dropU(U, k) { const u = U.get(k); if (!u) return; u.m.forEach((m) => { this.buB.raus(m); this.group.remove(m); m.dispose(); }); U.delete(k); }
  /* Welche Felder und Baum-Kacheln werden gebraucht? Nur wenn sich die Kamera 32 m bewegt hat oder sich etwas geändert hat */
  bedarf(cam) {
    const R = Math.min(2500, this.dist.value) + FELD * 0.75, Rb = this.sichtB, key = Math.round(cam.x / 32) + "," + Math.round(cam.z / 32) + "," + Math.round(R) + "," + Math.round(Rb) + "," + this.bl.size; if (key === this.sKey) return; this.sKey = key;
    const T = this.todo = [], hf = FELD / 2;
    this.felder(cam.x - R, cam.z - R, cam.x + R, cam.z + R, (F) => { if (!F.n1 || this.uS.has(F.k)) return; const d = Math.hypot(F.fx * FELD + hf - cam.x, F.fz * FELD + hf - cam.z); if (d < R) T.push([d, 0, F.k, F.fx, F.fz]); });
    this.bl.forEach((B) => { const hb = BLOCK * FELD / 2, dx = Math.max(0, Math.abs(B.bx * BLOCK * FELD + hb - cam.x) - hb), dz = Math.max(0, Math.abs(B.bz * BLOCK * FELD + hb - cam.z) - hb); if (dx * dx + dz * dz > Rb * Rb) return;
      this.lodVon(B).forEach((l, k) => { if (this.uB.has(k)) return; const lx = div(l[0].fx, LODF), lz = div(l[0].fz, LODF), d = Math.hypot((lx + 0.5) * LOD_TILE - cam.x, (lz + 0.5) * LOD_TILE - cam.z); if (d < Rb + LOD_TILE) T.push([d + 200, 1, k, lx, lz]); }); });
    T.sort((a, b) => a[0] - b[0]); this.ti = 0;
    this.uS.forEach((u, k) => { if (Math.hypot(u.cx - cam.x, u.cz - cam.z) > R * 1.2 + 100) this.dropU(this.uS, k); });
    this.uB.forEach((u, k) => { if (Math.hypot(u.cx - cam.x, u.cz - cam.z) > Rb * 1.05 + LOD_TILE * 2) this.dropU(this.uB, k); });
  }
  bauen(cam) {
    this.bedarf(cam); const t0 = performance.now(), ms = this.sofort ? 1500 : 5, voll = () => performance.now() - t0 > ms;
    const R = Math.min(2500, this.dist.value) + FELD;
    if (this.dS.size) for (const k of this.dS) { this.dS.delete(k); const fx = div(k, 4096) - 2048, fz = k % 4096 - 2048; if (this.uS.has(k) || Math.hypot((fx + 0.5) * FELD - cam.x, (fz + 0.5) * FELD - cam.z) < R) this.baueS(k, fx, fz); if (voll()) break; }
    if (this.dB.size && !voll()) for (const k of this.dB) { this.dB.delete(k); const lx = div(k, 4096) - 2048, lz = k % 4096 - 2048; if (this.uB.has(k) || Math.hypot((lx + 0.5) * LOD_TILE - cam.x, (lz + 0.5) * LOD_TILE - cam.z) < this.sichtB) this.baueB(k, lx, lz); if (voll()) break; }
    while (this.ti < this.todo.length && !voll()) { const q = this.todo[this.ti++]; if (q[1]) { if (!this.uB.has(q[2])) this.baueB(q[2], q[3], q[4]); } else if (!this.uS.has(q[2])) this.baueS(q[2], q[3], q[4]); }
    if (this.ti >= this.todo.length && !this.dS.size && !this.dB.size) this.sofort = false;
  }
  /* Matrizen der Pflanzen eines Typs aus mehreren Feldern */
  matrizen(t, base, fs) {
    const T = this.world.terrain, mx = this._mx || (this._mx = new THREE.Matrix4()), q = this._mq || (this._mq = new THREE.Quaternion()), sc = this._ms || (this._ms = new THREE.Vector3()), p = this._mp || (this._mp = new THREE.Vector3()); let n = 0; fs.forEach((F) => { const L = F.by[t]; if (L) n += L.n / 4; });
    const out = new Float32Array(n * 16), dq = TYPES[t].sp < BIG ? this.qg : this.q; let i = 0;
    fs.forEach((F) => { const L = F.by[t]; if (!L) return; const a = L.a; for (let k = 0; k < L.n; k += 4) { if (!this.keepI(a, k, dq)) continue; orient(q, base, a[k + 2]); sc.setScalar(a[k + 3]); p.set(a[k], T.heightAt(a[k], a[k + 1]) - 0.08 * a[k + 3], a[k + 1]); mx.compose(p, q, sc); mx.toArray(out, i * 16); i++; } });
    return i === n ? out : out.slice(0, i * 16);
  }
  netz(geo, mat, A, schatten, ud) { const m = new THREE.InstancedMesh(geo, mat, 0); m.instanceMatrix = A; m.count = A.count; m.castShadow = !!schatten; m.receiveShadow = true; m.computeBoundingSphere(); m.userData = ud; this.group.add(m); return m; }
  /* Gras, Blumen, Kleinkram eines Feldes */
  baueS(k, fx, fz) {
    this.dropU(this.uS, k); const F = this.feldF(fx, fz); if (!F || !F.n1) return; const u = { m: [], cx: (fx + 0.5) * FELD, cz: (fz + 0.5) * FELD };
    Object.keys(F.by).forEach((t) => { if (TYPES[t].sp >= BIG) return; const M = this.matrizen(t, t, [F]); if (M.length) u.m.push(this.netz(this.geoOf(t), this.matOf(t), new THREE.InstancedBufferAttribute(M, 16), TYPES[t].shadow, { cx: u.cx, cz: u.cz, gt: TYPES[t].blades ? t : null })); });
    this.uS.set(k, u); this.culled = null; if (this.onCell && u.m.length) this.onCell({ kind: 1, x: u.cx, z: u.cz, h: FELD / 2, meshes: u.m, trees: null, tm: {} });
  }
  // Bäume und Steine (seit v0.15.5 mit LOD): je Kachel ein Mesh mit dem normalen Modell und eines mit dem LOD (gleiche Matrizen!).
  // Welches gezeigt wird, entscheidet lodCull() nach Kamera-Entfernung, in der Übergangszone der Shader je Pflanze.
  baueB(k, lx, lz) {
    this.dropU(this.uB, k); const fs = [], ts = new Set(); for (let a = 0; a < LODF; a++) for (let b = 0; b < LODF; b++) { const F = this.feldF(lx * LODF + a, lz * LODF + b); if (F && F.n0) { fs.push(F); Object.keys(F.by).forEach((t) => { if (TYPES[t].sp >= BIG) ts.add(t); }); } }
    if (!fs.length) return; const u = { m: [], cx: (lx + 0.5) * LOD_TILE, cz: (lz + 0.5) * LOD_TILE };
    ts.forEach((t) => {
      const lg = this.lodReady && LODT[t] ? LODG[t] : null, M0 = this.matrizen(t, t, fs), sh = TYPES[t].shadow; if (!M0.length) return; const M = new THREE.InstancedBufferAttribute(M0, 16);   /* beide Modelle teilen sich die Matrizen */
      const ud = (lod, nl) => ({ cx: u.cx, cz: u.cz, lod: lod, nurLod: nl });   /* nurLod: es gibt nur ein Modell, immer zeigen */
      if (!lg) { u.m.push(this.netz(this.geoOf(t), this.matOf(t), M, sh, ud(false, true))); return; }
      u.m.push(this.netz(this.geoOf(t), this.matOf(t, "full"), M, sh, ud(false, false))); u.m.push(this.netz(lg, this.matOf(t, "lod"), M, false, ud(true, false)));
    });
    this.uB.set(k, u); this.lodKey = null;
  }
  /* v0.71: Gras-Distanz aus der Grafik-Tabelle (grafikwerte.js), bis v0.70 aus dem Style Editor. gs = dichter Nahbereich, gm = halbe Dichte, gx = bis hier stehen Halme, grasH = Faktor für die Flughöhe, ab der das Gras zusammenrückt */
  grasSetzen() {
    if (!this.limit) return; const W = this.qg > 0 ? GQ.grasW : 0; this.bueW = clamp(GQ.deckeW, 50, 2800); this.grasH = clamp(W / 1600, 0.15, 2.5);
    this.gs = Math.min(GQ.grasN, W / 2); this.gm = W <= 1200 ? W : Math.min(1200, Math.max(this.gs * 2, W * 0.35)); this.gx = W;
    if (this.dist.value !== this.gs) { this.dist.value = this.gs; this.culled = null; }
  }
  setDist(d) { this.distBase = d; this.dist.value = d > 0 ? d * 2 * (this.grassK || 1) : 1e6;   /* Gras-Sichtweite doppelt (v0.17.8); grassK: Vegetationsdichte Hoch/Mittel nochmal doppelt (v0.23.1) */ this.culled = null; }
  lodCull(cam) {
    const thr = this.lodD.value, H = LOD_TILE / 2;
    this.uB.forEach((U) => U.m.forEach((m) => {
      const u = m.userData;
      const dx = Math.abs(u.cx - cam.x), dz = Math.abs(u.cz - cam.z), dmin = Math.hypot(Math.max(0, dx - H), Math.max(0, dz - H)), dmax = Math.hypot(dx + H, dz + H);
      if (u.nurLod) { if (dmin > (m.userData.bu ? 1300 : 1500)) this.buB.rein(m, u.cx, u.cz, true); else { if (m.userData.bu) this.buB.raus(m); m.visible = true; } return; }
      if (u.lod && dmin > (m.userData.bu ? 1300 : 1500) && dmin > thr) { this.buB.rein(m, u.cx, u.cz, true); return; }   /* v0.40: weit weg im Paket zeichnen */
      if (m.userData.bu) this.buB.raus(m); m.visible = u.lod ? dmax >= thr * LOD_STREU : dmin < thr;
    }));
  }
  /* v0.71: Netze mit Bäumen, Büschen und Felsen (für die Spiegelung im Wasser) */
  grosse() { const L = this.buB.g.children.concat(this.proc.buF.g.children); this.uB.forEach((u) => u.m.forEach((m) => L.push(m))); this.proc.cells.forEach((c) => { if (c.kind === 0) c.meshes.forEach((m) => L.push(m)); }); return L; }
  // Kacheln außerhalb der Sichtweite ausblenden (jedes Bild, nur wenn sich die Kamera ein Stück bewegt hat). Seit v0.39 auch im Editor: der Shader schrumpft weiter entfernte Halme ohnehin auf null
  cull(cam) {
    /* v0.40: weniger Rechenzeit je Bild fürs Nachwachsen (gleichmäßigere Bildrate), nur in den ersten Sekunden nach dem Laden mehr */
    const jetzt = performance.now(); if (!this.t0) this.t0 = jetzt; const frisch = jetzt - this.t0 < 4000; if (this.lcx != null && Math.hypot(cam.x - this.lcx, cam.z - this.lcz) > 1500) this.t0 = jetzt; this.lcx = cam.x; this.lcz = cam.z;
    this.grasSetzen();
    { const T = this.world.terrain, h = T ? cam.y - T.heightAt(clamp(cam.x, T.ox - T.size / 2, T.ox + T.size / 2), clamp(cam.z, T.oz - T.size / 2, T.oz + T.size / 2)) : 0; this.hoeheF = this.limit ? clamp(1 - (h / this.grasH - 220) / 260, 0, 1) : 1; this.distV.value = this.limit ? Math.max(0.01, this.dist.value * this.hoeheF) : this.dist.value; }
    this.proc.update(cam, frisch ? 8 : 3.5); this.bauen(cam); this.decke.update(cam, frisch ? 5 : this.proc.todo && this.proc.todo.length ? 1.5 : 3);
    const k2 = Math.round(cam.x / 40) + "," + Math.round(cam.z / 40) + "," + this.lodD.value; if (k2 !== this.lodKey) { this.lodKey = k2; this.lodCull(cam); } this.buB.pflege(1.5);
    const lim = this.hoeheF > 0 ? this.dist.value * this.hoeheF : -1e4, key = Math.round(cam.x / 8) + "," + Math.round(cam.z / 8) + "," + lim;
    if (key === this.culled) return; this.culled = key;
    const r = lim + FELD * 0.75; this.uS.forEach((u) => { const d = Math.hypot(u.cx - cam.x, u.cz - cam.z), v = d < r; u.m.forEach((m) => { m.visible = v; if (v && m.userData.gt) this.grasLod(m, m.userData.gt, d); }); });
  }
  update(dt, wind, dirDeg) { this.time.value += dt; this.wind.value = wind; const a = (dirDeg || 0) * DEG; this.windDir.value.set(Math.sin(a), Math.cos(a)); }
  // ---------- Speichern ----------
  /* für den Export: je Typ eine Liste (Format wie bisher) */
  instObj() { const o = {}; this.jedes((F) => Object.keys(F.by).forEach((t) => { const L = F.by[t], a = L.a, l = o[t] || (o[t] = []); for (let k = 0; k < L.n; k += 4) l.push(Math.round(a[k] * 10) / 10, Math.round(a[k + 1] * 10) / 10, Math.round(a[k + 2] * 100) / 100, Math.round(a[k + 3] * 100) / 100); })); return o; }
  instText() { return JSON.stringify(this.instObj()); }
  klein() { return { groups: this.groups, proc: this.proc.toJSON() }; }
  /* ein Block fürs Speichern im Browser: { typ: Float32Array } */
  blockDaten(k) { const B = this.bl.get(k); if (!B) return null; const n = {}, o = {}, i = {}; let da = false; B.f.forEach((F) => Object.keys(F.by).forEach((t) => { n[t] = (n[t] || 0) + F.by[t].n; })); Object.keys(n).forEach((t) => { if (n[t]) { o[t] = new Float32Array(n[t]); i[t] = 0; da = true; } }); B.f.forEach((F) => Object.keys(F.by).forEach((t) => { const L = F.by[t]; if (!L.n) return; o[t].set(L.a.subarray(0, L.n), i[t]); i[t] += L.n; })); return da ? o : null; }
  toJSON() { return Object.assign({ inst: this.instObj() }, this.klein()); }
  /* o.inst = { typ: [x, z, rot, s, …] } (Datei) oder o.teile = [{ typ: Float32Array }, …] (Browser-Speicher, v0.39).
     opt.keepInst: Pflanzen behalten (nur Gruppen/Zufallswald übernehmen) */
  fromJSON(o, opt) {
    const keep = !!(opt && opt.keepInst);
    if (!keep) {
      this.ver = ++this.vm; this.gen++; this.bl.forEach((B, k) => this.sv.add(k)); this.bl = new Map(); this.anz = 0; this.gitter = []; Array.from(this.uS.keys()).forEach((k) => this.dropU(this.uS, k)); Array.from(this.uB.keys()).forEach((k) => this.dropU(this.uB, k)); this.dS.clear(); this.dB.clear(); this.todo = []; this.ti = 0;
      const lies = (I) => Object.keys(I).forEach((t0) => {
        const t = artVon(t0); if (!TYPES[t]) return; const a = I[t0], big = TYPES[t].sp >= BIG; let lx = 1e9, lz = 1e9, F = null, L = null;
        for (let k = 0; k + 3 < a.length; k += 4) { const fx = div(a[k], FELD), fz = div(a[k + 1], FELD); if (fx !== lx || fz !== lz) { lx = fx; lz = fz; F = this.feldW(fx, fz); L = this.listeW(F, t); } L.push(a[k], a[k + 1], a[k + 2], a[k + 3]); if (big) F.n0++; else F.n1++; this.anz++; }
      });
      if (o && o.inst) lies(o.inst); if (o && o.teile) o.teile.forEach(lies); this.bl.forEach((B) => { B.lod = null; }); this.sKey = "";
    }
    if (o && o.groups && o.groups.length) { this.groups = gruppenNormal(o.groups); this.groups.forEach((g) => { if (g.slopeMin == null) g.slopeMin = 0; }); DEFAULT_GROUPS.forEach((d) => { if (!this.groups.some((g) => g.id === d.id)) this.groups.push(JSON.parse(JSON.stringify(d))); }); }
    this.proc.fromJSON(o && o.proc); if (!(opt && opt.noRefresh)) this.refresh(true);
  }
}
