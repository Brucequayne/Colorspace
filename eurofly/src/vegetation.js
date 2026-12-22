// ===== vegetation.js · Vegetation: Typen, Pinsel-Gruppen mit Wahrscheinlichkeiten, Instanzen, Wind =====
// Eine Pinsel-Gruppe ist eine Auswahl von Typen, jeder mit Wahrscheinlichkeit (Gewicht). Beim Pinseln wird pro Pflanze
// zufällig nach Gewicht gewählt. Später kommen hier die FBX-Assets als weitere Typen dazu, die Gruppen funktionieren gleich.
import * as THREE from "three";
import { L2, tl, clamp, DEG } from "ef/core.js";
import { MODELS } from "ef/models.js";
import { LODG, LOD_DATEI, lodLaden } from "ef/veglod.js";
import { ProcVeg } from "ef/procveg.js";

// sp = Mindestabstand, col = Kollisionsradius bei Größe 1 (0 = keine Kollision; bei Bäumen nur der Stamm), blades = Gras aus Halmen
export const VEG_Q = { high: 1, mid: 0.6, low: 0.3 };   /* Grafikeinstellung Vegetationsdichte (v0.23): Anteil der Pflanzen, der gezeichnet wird */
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
// Nur-Low-Detail-Varianten (seit v0.15.5): gleiche Werte wie das normale Modell, aber immer als LOD gezeichnet (für die Pinsel „… (low detail)“)
Object.keys(LOD_DATEI).forEach((b) => { const B = TYPES[b]; TYPES[b + "_l"] = Object.assign({}, B, { n: L2(B.n.de + " (low detail)", B.n.en + " (low detail)"), lodOnly: b }); });
const LODT = {};   /* normale Typen, die ein LOD haben */
Object.keys(LOD_DATEI).forEach((b) => { LODT[b] = true; });
const LOD_TILE = 400;   /* Kachelgröße für Bäume/Steine mit LOD (m) */
const LOD_ENTF = { low: 0, mid: 1000, high: 4000 };   /* ab dieser Entfernung zur Kamera wird das LOD gezeigt (low: überall nur LOD) */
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
const BIG = 1.2;   // ab diesem Mindestabstand zählt ein Typ als groß
const TILE = 64;   // Kachelgröße für Gras & Kleinkram (Sichtweite)
export const DEFAULT_GROUPS = [
  { id: "g1", n: "Nadelwald", items: [{ t: "pine", p: 55 }, { t: "fir", p: 30 }, { t: "bush", p: 10 }, { t: "rock", p: 5 }], dens: 3, smin: 0.85, smax: 1.25, slopeMin: 0, slope: 38, road: 3 },
  { id: "g2", n: "Laubwald", items: [{ t: "oak", p: 50 }, { t: "birch", p: 25 }, { t: "bush", p: 25 }], dens: 2.5, smin: 0.85, smax: 1.2, slopeMin: 0, slope: 32, road: 3 },
  { id: "g3", n: "Wiese", items: [{ t: "grass", p: 40 }, { t: "grassshort", p: 25 }, { t: "grasslong", p: 15 }, { t: "grassdry", p: 8 }, { t: "flowers", p: 12 }], dens: 55, smin: 0.8, smax: 1.3, slopeMin: 0, slope: 35, road: 0.5 },
  { id: "g5", n: "Wildes Gras", items: [{ t: "grasslong", p: 45 }, { t: "grass", p: 25 }, { t: "grassdark", p: 15 }, { t: "grassdry", p: 15 }], dens: 75, smin: 0.85, smax: 1.4, slopeMin: 0, slope: 40, road: 0.5 },
  { id: "g6", n: "Steine gemischt", items: [{ t: "pebbles", p: 40 }, { t: "stones", p: 25 }, { t: "stonem", p: 18 }, { t: "boulder", p: 12 }, { t: "cliff", p: 5 }], dens: 4, smin: 0.7, smax: 1.4, slopeMin: 0, slope: 70, road: 2 },
  { id: "g4", n: "Felsen", items: [{ t: "boulder", p: 50 }, { t: "cliff", p: 30 }, { t: "slab", p: 20 }], dens: 1, smin: 0.7, smax: 1.5, slopeMin: 0, slope: 80, road: 3 },
  { id: "g7", n: "Nadelwald (low detail)", items: [{ t: "pine_l", p: 55 }, { t: "fir_l", p: 30 }, { t: "bush_l", p: 10 }, { t: "rock_l", p: 5 }], dens: 3, smin: 0.85, smax: 1.25, slopeMin: 0, slope: 38, road: 3 },
  { id: "g8", n: "Laubwald (low detail)", items: [{ t: "oak_l", p: 50 }, { t: "birch_l", p: 25 }, { t: "bush_l", p: 25 }], dens: 2.5, smin: 0.85, smax: 1.2, slopeMin: 0, slope: 32, road: 3 }
];

export class Vegetation {
  constructor(world) {
    this.world = world; this.group = new THREE.Group();
    this.ver = 0; this.inst = {}; this.meshes = {}; this.dirty = {}; this.grid = new Map(); this.hand = new Map();
    this.groups = JSON.parse(JSON.stringify(DEFAULT_GROUPS));
    this.time = { value: 0 }; this.wind = { value: 0.4 }; this.windDir = { value: new THREE.Vector2(0, 1) };
    this.geo = {}; this.mat = {};
    // Gras-Sichtweite (seit v0.19): Gras, Blumen und Kleinkram liegen in Kacheln (TILE m), weiter entfernte Kacheln werden nicht gezeichnet,
    // davor schrumpfen die Halme weich weg. limit = false (Map-Editor): alles sichtbar
    this.dist = { value: 200 }; this.limit = true;
    this.distN = { value: 0 }; this.distM = { value: 1e6 };   /* Gras-Zwischenstufe (v0.25.3): innerer und äußerer Radius des Rings (setzt procveg.js) */
    Object.keys(TYPES).forEach((t) => { this.inst[t] = []; });
    /* LOD (seit v0.15.5): Modus und Modelle; die Dateien laden im Hintergrund, danach werden betroffene Typen neu gebaut */
    this.proc = new ProcVeg(this, TYPES);   /* prozedurale Vegetation aus der Bodenart (v0.19) */
    this.q = 1;   /* Vegetationsdichte der Grafikeinstellung (v0.23): 1 = Hoch (wie in der Karte), Mittel/Niedrig zeigen nur einen festen Anteil */
    this.lodMode = "mid"; this.lodD = { value: LOD_ENTF.mid }; this.lodReady = false; this.lodKey = null;
    lodLaden().then((n) => { this.lodReady = n > 0; this.proc.reset(); Object.keys(TYPES).forEach((t) => { if ((LODT[t] || TYPES[t].lodOnly) && this.inst[t].length) this.dirty[t] = true; }); });
  }
  setQ(q) { q = clamp(+q || 1, 0.05, 1); const gk = q >= 0.6 ? 2 : 1; if (gk !== (this.grassK || 1)) { this.grassK = gk; if (this.distBase != null) this.setDist(this.distBase); this.proc.last = ""; }   /* v0.23.1: Gras/Wiese bei Hoch und Mittel doppelt so weit sichtbar */
    if (q === this.q) return; this.q = q; this.refresh(true); this.proc.reset(); }
  /* bleibt Instanz k bei der Dichte q sichtbar? Fester Zufall aus der Lage: beim Umschalten verschwinden immer dieselben Pflanzen */
  keepI(a, k) { if (this.q >= 1) return true; const h = Math.sin(a[k] * 12.9898 + a[k + 1] * 78.233) * 43758.5453; return h - Math.floor(h) < this.q; }
  /* Objekt-Detail der Grafikeinstellung: low = nur LOD, mid = LOD ab 1 km, high = LOD ab 4 km */
  setLod(m) {
    if (!(m in LOD_ENTF)) m = "mid"; if (m === this.lodMode) return; this.lodMode = m; this.lodD.value = LOD_ENTF[m]; this.lodKey = null; this.culled = null;
    Object.keys(TYPES).forEach((t) => { if ((LODT[t] || TYPES[t].lodOnly) && this.inst[t].length) this.dirty[t] = true; });
  }
  name(t) { return tl(TYPES[t].n); }
  geoOf(t) { if (!this.geo[t]) this.geo[t] = TYPES[t].lodOnly ? (LODG[TYPES[t].lodOnly] || MODELS[TYPES[t].lodOnly]()) : MODELS[t](); return this.geo[t]; }
  ringGeo(t) {
    /* Ring-Gras (v0.25.3): nur die erste Hälfte der Halme, spart Dreiecke in der Ferne */
    if (!TYPES[t].blades || t === "flowers") return this.geoOf(t);
    const k = "ring:" + t; if (this.geo[k]) return this.geo[k];
    const g = this.geoOf(t), nb = Math.floor(g.attributes.position.count / 9), keep = Math.max(6, Math.ceil(nb * 0.5)) * 9, r = new THREE.BufferGeometry();
    ["position", "color", "normal"].forEach((n) => { const at = g.attributes[n]; r.setAttribute(n, new THREE.Float32BufferAttribute(at.array.slice(0, keep * at.itemSize), at.itemSize)); });
    r.computeBoundingSphere(); r.computeBoundingBox(); this.geo[k] = r; return r;
  }
  lodGeo(t) { return LODG[t] || null; }
  matOf(t, kind) {
    const mk = kind ? t + ":" + kind : t; if (this.mat[mk]) return this.mat[mk];
    const bl = TYPES[t].blades, m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !bl, side: bl ? THREE.DoubleSide : THREE.FrontSide }), sway = TYPES[t].sway, U = this;
    if (bl) m.emissive = new THREE.Color(0x10180A);   // Gras etwas Eigenleuchten, damit es im Schatten nicht schwarz wird
    const small = TYPES[t].sp < BIG, ring = kind === "ring";
    if (sway || small || kind) m.onBeforeCompile = (sh) => {
      // Gras: Rückseiten der Halme nicht abdunkeln (sonst kehrt sich die Normale nach unten um → schwarze Flecken)
      if (bl) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - 1\.0/, "1.0"));   // Wind: Höhe × Windstärke × Typ in Windrichtung, Böen mit Phase je Pflanze aus ihrer Lage
      sh.uniforms.uTime = U.time; sh.uniforms.uWind = U.wind; sh.uniforms.uWindDir = U.windDir; sh.uniforms.uDist = U.dist; if (ring) { sh.uniforms.uDistN = U.distN; sh.uniforms.uDistM = U.distM; }
      // Kleinkram: ab 80 % der Sichtweite weich wegschrumpfen
      /* Ring (v0.25.3): wächst zwischen 80 % und 100 % des inneren Radius ein und schrumpft vor dem äußeren Radius wieder weg */
      if (ring) sh.vertexShader = "uniform float uDistN; uniform float uDistM;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float gd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); transformed *= smoothstep(uDistN * 0.8, uDistN, gd) * (1.0 - smoothstep(uDistM * 0.8, uDistM, gd)); }\n#endif");
      if (small && !ring) sh.vertexShader = "uniform float uDist;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ float gd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); transformed *= 1.0 - smoothstep(uDist * 0.8, uDist, gd); }\n#endif");
      if (kind && !ring) {   /* LOD-Umschaltung je Pflanze nach Entfernung zur Kamera: full verschwindet jenseits, lod diesseits der Grenze (seit v0.15.5) */
        sh.uniforms.uLodD = U.lodD;
        sh.vertexShader = "uniform float uLodD;\n" + sh.vertexShader.replace("#include <project_vertex>", "#ifdef USE_INSTANCING\n{ float lgd = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz); " + (kind === "full" ? "if (lgd > uLodD) transformed *= 0.0;" : kind === "lod" ? "if (lgd < uLodD) transformed *= 0.0;" : "") + " }\n#endif\n#include <project_vertex>");
      }
      if (!sway) return;
      sh.vertexShader = "uniform float uTime;uniform float uWind;uniform vec2 uWindDir;\n" + sh.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat wph = instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13;\nfloat wy = max(0.0, position.y);\nfloat wk = wy * uWind * " + sway.toFixed(2) + ";\n" +
        "float gust = 0.6 + 0.4 * sin(uTime * 0.7 + dot(instanceMatrix[3].xz, uWindDir) * 0.05);\n" +
        "vec2 wo = uWindDir * (0.035 + sin(uTime * 1.9 + wph) * 0.03) * gust + vec2(-uWindDir.y, uWindDir.x) * sin(uTime * 3.1 + wph * 1.7) * 0.012;\n" +
        "vec3 wl = (inverse(mat3(instanceMatrix)) * vec3(wo.x, 0.0, wo.y)) * wk;\ntransformed += wl;\n#endif");
    };
    m.customProgramCacheKey = () => "veg-" + mk;   // je Typ eigenes Programm (Wind-Stärke steht im Shader)
    return (this.mat[mk] = m);
  }
  /* Suchgitter (seit v0.19): Zahlenschlüssel statt Text (Pinseln war dadurch bei vielen Pflanzen zäh). Zusätzlich zählt hand[] die von Hand gesetzten Pflanzen je 64-m-Feld (für die prozedurale Vegetation). */
  key(x, z) { return (Math.floor(x / 2) + 16384) * 32768 + Math.floor(z / 2) + 16384; }
  handKey(x, z) { return (Math.floor(x / 64) + 512) * 1024 + Math.floor(z / 64) + 512; }
  addGrid(t, k) {
    const a = this.inst[t], gk = this.key(a[k], a[k + 1]); let l = this.grid.get(gk); if (!l) this.grid.set(gk, (l = [])); l.push(t, a[k], a[k + 1], a[k + 3]);
    const hk = this.handKey(a[k], a[k + 1]), c = this.hand.get(hk) || [0, 0]; c[TYPES[t].sp >= BIG ? 0 : 1]++; this.hand.set(hk, c);
  }
  /* eine Pflanze aus dem Gitter nehmen (Radieren: nur betroffene Felder, kein Neuaufbau) */
  delGrid(t, x, z) {
    const gk = this.key(x, z), l = this.grid.get(gk);
    if (l) { for (let i = 0; i < l.length; i += 4) if (l[i] === t && l[i + 1] === x && l[i + 2] === z) { l.splice(i, 4); break; } if (!l.length) this.grid.delete(gk); }
    const hk = this.handKey(x, z), c = this.hand.get(hk); if (c) c[TYPES[t].sp >= BIG ? 0 : 1]--;
  }
  rebuildGrid() { this.grid.clear(); this.hand.clear(); Object.keys(this.inst).forEach((t) => { const a = this.inst[t]; for (let k = 0; k < a.length; k += 4) this.addGrid(t, k); }); }
  // Platz frei? Seit v0.12 getrennt nach Größenklasse: Kleines (Gras, Blumen, Kiesel) hält nur Abstand zu Kleinem,
  // Großes (Bäume, Büsche, Steine) nur zu Großem. So kann man in einen Wald Gras malen und auf eine Wiese Bäume.
  // Kleines wächst nicht im Stamm bzw. Fels. k = Abstandsfaktor der Gruppe (unter 1 = dichter).
  free(x, z, sp, k) {
    k = k == null ? 1 : k;
    const big = sp >= BIG, r = Math.ceil((sp * Math.max(1, k) + 3) / 2), gx = Math.floor(x / 2) + 16384, gz = Math.floor(z / 2) + 16384;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const l = this.grid.get((gx + a) * 32768 + gz + b); if (!l) continue;
      for (let i = 0; i < l.length; i += 4) {
        const T = TYPES[l[i]], ob = T.sp >= BIG; let s;
        if (ob === big) s = Math.max(sp, T.sp) * k;
        else if (ob) s = (T.col ? T.col * l[i + 3] : T.sp * 0.3 * l[i + 3]) + 0.12;
        else continue;
        const dx = l[i + 1] - x, dz = l[i + 2] - z; if (dx * dx + dz * dz < s * s) return false;
      }
    }
    return true;
  }
  pick(g, R) {
    let sum = 0; g.items.forEach((it) => { if (TYPES[it.t]) sum += Math.max(0, it.p); });
    if (sum <= 0) return null; let v = R() * sum;
    for (const it of g.items) { if (!TYPES[it.t]) continue; v -= Math.max(0, it.p); if (v <= 0) return it.t; }
    return g.items[g.items.length - 1].t;
  }
  // Hindernisse in der Nähe (für die Fahrphysik): cb(x, z, radius) für alles mit Kollision
  near(x, z, R, cb) {
    const r = Math.ceil(R / 2), gx = Math.floor(x / 2) + 16384, gz = Math.floor(z / 2) + 16384;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const l = this.grid.get((gx + a) * 32768 + gz + b); if (!l) continue;
      for (let i = 0; i < l.length; i += 4) { const c = TYPES[l[i]].col; if (c) cb(l[i + 1], l[i + 2], c * l[i + 3]); }
    }
  }
  /* Bäume und Felsen mit Stamm-Kollision im Umkreis (Flugzeug-Schadensmodell, v0.35): cb(typ, x, z, größe, y, mesh, index) – gemalte und prozedurale */
  baeume(x, z, R, cb) {
    const r = Math.ceil(R / 2), gx = Math.floor(x / 2) + 16384, gz = Math.floor(z / 2) + 16384;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const l = this.grid.get((gx + a) * 32768 + gz + b); if (!l) continue;
      for (let i = 0; i < l.length; i += 4) if (TYPES[l[i]].col) cb(l[i], l[i + 1], l[i + 2], l[i + 3], null, null, -1);
    }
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
      const fre = this.blocked(g, px, pz) ? 1 : 0, seed = ROTMAX[TYPES[t].lodOnly || t] ? 1 + Math.floor(R() * 900) : 0;   // Steine: zufällige Raumdrehung bzw. Kippung (seit v0.20.1)
      this.add(t, px, pz, R() * 6.2 + TAU * (fre + 2 * seed), g.smin + R() * (g.smax - g.smin));
    }
  }
  /* Kachelgröße, in der ein Typ gebaut wird (0 = als ein Mesh; dann wird immer der ganze Typ neu gebaut) */
  tileOf(t) { return TYPES[t].sp < BIG ? TILE : (LODT[t] || TYPES[t].lodOnly) && (this.lodReady || TYPES[t].lodOnly) ? LOD_TILE : 0; }
  tk(x, z, S) { return (Math.floor(x / S) + 512) * 1024 + Math.floor(z / S) + 512; }
  /* v0.19: nur die berührte Kachel neu bauen (vorher wurde bei jedem Pinselstrich der ganze Typ neu gebaut: ~100 ms je 100 000 Pflanzen) */
  mark(t, x, z) { if (this.dirty[t] === true) return; const S = this.tileOf(t); if (!S) { this.dirty[t] = true; return; } (this.dirty[t] || (this.dirty[t] = new Set())).add(this.tk(x, z, S)); }
  markBox(t, x0, z0, x1, z1) {
    if (this.dirty[t] === true) return; const S = this.tileOf(t); if (!S) { this.dirty[t] = true; return; }
    const d = this.dirty[t] || (this.dirty[t] = new Set());
    for (let cx = Math.floor(x0 / S); cx <= Math.floor(x1 / S); cx++) for (let cz = Math.floor(z0 / S); cz <= Math.floor(z1 / S); cz++) d.add((cx + 512) * 1024 + cz + 512);
  }
  /* Gelände hat sich in einem Rechteck geändert (Meter): Pflanzen dort bekommen neue Höhen */
  heightsChanged(x0, z0, x1, z1) { Object.keys(this.inst).forEach((t) => { if (this.inst[t].length) this.markBox(t, x0, z0, x1, z1); }); this.refresh(false); this.proc && this.proc.reset(); }
  add(t, x, z, rot, s) { const a = this.inst[t]; a.push(x, z, rot, s); this.ver++; this.addGrid(t, a.length - 4); this.mark(t, x, z); }
  erase(x, z, r, only) {
    const r2 = r * r; this.proc && this.proc.noPaint(x, z, r);
    Object.keys(this.inst).forEach((t) => {
      if (only && only.indexOf(t) < 0) return;
      const a = this.inst[t], n = a.length; let o = null;
      for (let k = 0; k < n; k += 4) {
        const dx = a[k] - x, dz = a[k + 1] - z;
        if (dx * dx + dz * dz <= r2) { if (!o) o = a.slice(0, k); this.delGrid(t, a[k], a[k + 1]); this.mark(t, a[k], a[k + 1]); }
        else if (o) o.push(a[k], a[k + 1], a[k + 2], a[k + 3]);
      }
      if (o) { this.inst[t] = o; this.ver++; }
    });
  }
  // Pflanzen im Kreis entfernen, für die fn(x, z) zutrifft (Gebäude-Pinsel, seit v0.15)
  eraseWhere(x, z, r, fn) {
    let hit = false;
    Object.keys(this.inst).forEach((t) => {
      const a = this.inst[t], o = []; for (let k = 0; k < a.length; k += 4) { const dx = a[k] - x, dz = a[k + 1] - z; if (dx * dx + dz * dz > r * r || !fn(a[k], a[k + 1])) o.push(a[k], a[k + 1], a[k + 2], a[k + 3]); }
      if (o.length !== a.length) { this.inst[t] = o; this.dirty[t] = true; hit = true; }
    });
    if (hit) { this.ver++; this.rebuildGrid(); }
  }
  // Pflanzen, die jetzt auf der Straße stehen, entfernen
  /* box (v0.30.2, optional): nur Pflanzen in diesem Rechteck prüfen. Entfernte Pflanzen werden einzeln aus dem Suchgitter genommen (kein Neuaufbau) */
  clearRoad(box) {
    const w = this.world; let hit = false;
    Object.keys(this.inst).forEach((t) => {
      const a = this.inst[t]; let o = null;
      for (let k = 0; k < a.length; k += 4) {
        const x = a[k], z = a[k + 1];
        const weg = !(box && (x < box[0] || x > box[2] || z < box[1] || z > box[3])) && !dec(a[k + 2]).free && (w.roadDist(x, z) < 1.5 || !!(w.onPlot && w.onPlot(x, z, 1)));
        if (weg) { if (!o) o = a.slice(0, k); this.delGrid(t, x, z); this.mark(t, x, z); }
        else if (o) o.push(x, z, a[k + 2], a[k + 3]);
      }
      if (o) { this.inst[t] = o; hit = true; }
    });
    if (hit) this.ver++;
  }
  /* Pflanzen im Rechteck auf die neue Geländehöhe (ohne die prozedurale Vegetation zurückzusetzen) */
  markHeights(x0, z0, x1, z1) { Object.keys(this.inst).forEach((t) => { if (this.inst[t].length) this.markBox(t, x0, z0, x1, z1); }); }
  /* Pflanzen als Text für Speichern/Rückgängig (v0.30.2): nur neu, wenn sich etwas geändert hat (ver) */
  instObj() { if (this._io && this._io.ver === this.ver) return this._io.o; const o = {}; Object.keys(this.inst).forEach((t) => { if (this.inst[t].length) o[t] = this.inst[t].map((v, i) => (i % 4 < 2 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100)); }); this._io = { ver: this.ver, o: o }; return o; }
  instText() { if (this._it && this._it.ver === this.ver) return this._it.s; const s = JSON.stringify(this.instObj()); this._it = { ver: this.ver, s: s }; return s; }
  count() { let n = 0; Object.keys(this.inst).forEach((t) => { n += this.inst[t].length / 4; }); return n; }
  refresh(all) { Object.keys(this.inst).forEach((t) => { if (all || this.dirty[t]) this.build(t, all ? null : this.dirty[t]); }); }
  build(t, only) {
    this.dirty[t] = false;
    const a = this.inst[t], n = a.length / 4, S = this.tileOf(t); if (!(only instanceof Set) || !S) only = null;
    const old = this.meshes[t], olds = old ? (old.list || [].concat(old)) : [];
    if (only) {   /* Teilbau: nur die Kacheln aus „only“ entfernen und neu erzeugen */
      const keep = []; olds.forEach((o) => { if (only.has(o.userData.key)) { this.group.remove(o); o.dispose(); } else keep.push(o); });
      if (TYPES[t].sp < BIG) this.buildTiles(t, only, keep); else this.buildLod(t, only, keep);
      return;
    }
    olds.forEach((o) => { this.group.remove(o); o.dispose(); });
    if (!n) { this.meshes[t] = null; return; }
    if (TYPES[t].sp < BIG) { this.buildTiles(t); return; }
    if ((LODT[t] || TYPES[t].lodOnly) && (this.lodReady || TYPES[t].lodOnly)) { this.buildLod(t); return; }
    const ks = []; for (let k = 0; k < a.length; k += 4) if (this.keepI(a, k)) ks.push(k); if (!ks.length) { this.meshes[t] = null; return; }
    const m = new THREE.InstancedMesh(this.geoOf(t), this.matOf(t), ks.length), T = this.world.terrain, mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i]; orient(q, t, a[k + 2]); sc.setScalar(a[k + 3]);
      p.set(a[k], T.heightAt(a[k], a[k + 1]) - 0.08 * a[k + 3], a[k + 1]); mx.compose(p, q, sc); m.setMatrixAt(i, mx);
    }
    m.castShadow = TYPES[t].shadow; m.receiveShadow = true; m.computeBoundingSphere();
    this.group.add(m); this.meshes[t] = m;
  }
  // Bäume und Steine mit LOD (seit v0.15.5): Kacheln von 400 m, je Kachel ein Mesh mit dem normalen Modell und eines mit dem LOD (gleiche Matrizen!).
  // Nur-LOD-Typen („_l“) und die Einstellung „niedrig“ bauen nur das LOD. Welches gezeigt wird, entscheidet cull() nach Kamera-Entfernung.
  buildLod(t, only, keep) {
    const a = this.inst[t], T = this.world.terrain, B = new Map(), list = keep ? keep.slice() : [], base = TYPES[t].lodOnly || t, nurLod = !!TYPES[t].lodOnly || this.lodMode === "low";
    for (let k = 0; k < a.length; k += 4) { const key = this.tk(a[k], a[k + 1], LOD_TILE); if (only && !only.has(key)) continue; if (!this.keepI(a, k)) continue; let l = B.get(key); if (!l) B.set(key, (l = [])); l.push(k); }
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), lg = LODG[base];
    B.forEach((l, key) => {
      const cx = (Math.floor(key / 1024) - 512 + 0.5) * LOD_TILE, cz = ((key % 1024) - 512 + 0.5) * LOD_TILE;
      const mk = (geo, mat, lod) => {
        const m = new THREE.InstancedMesh(geo, mat, l.length);
        l.forEach((k, i) => { orient(q, base, a[k + 2]); sc.setScalar(a[k + 3]); p.set(a[k], T.heightAt(a[k], a[k + 1]) - 0.08 * a[k + 3], a[k + 1]); mx.compose(p, q, sc); m.setMatrixAt(i, mx); });
        m.castShadow = lod ? (nurLod && TYPES[t].shadow) : TYPES[t].shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.userData = { cx: cx, cz: cz, lod: lod, nurLod: nurLod, key: key }; this.group.add(m); list.push(m);
      };
      if (!nurLod) mk(this.geoOf(t), this.matOf(t, "full"), false);
      if (lg) mk(lg, this.matOf(base, nurLod ? "lodlow" : "lod"), true);
      else if (nurLod) mk(this.geoOf(t), this.matOf(t), true);
    });
    this.meshes[t] = list.length ? { list: list } : null; this.culled = null; this.lodKey = null;
  }
  // Kleinkram in Kacheln (TILE × TILE m) bauen
  buildTiles(t, only, keep) {
    const a = this.inst[t], T = this.world.terrain, B = new Map(), out = keep ? keep.slice() : [];
    for (let k = 0; k < a.length; k += 4) { const key = this.tk(a[k], a[k + 1], TILE); if (only && !only.has(key)) continue; if (!this.keepI(a, k)) continue; let l = B.get(key); if (!l) B.set(key, (l = [])); l.push(k); }
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), p = new THREE.Vector3();
    B.forEach((l, key) => {
      const m = new THREE.InstancedMesh(this.geoOf(t), this.matOf(t), l.length), kk = [Math.floor(key / 1024) - 512, (key % 1024) - 512];
      l.forEach((k, i) => { orient(q, t, a[k + 2]); sc.setScalar(a[k + 3]); p.set(a[k], T.heightAt(a[k], a[k + 1]) - 0.08 * a[k + 3], a[k + 1]); mx.compose(p, q, sc); m.setMatrixAt(i, mx); });
      m.castShadow = TYPES[t].shadow; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.cx = (kk[0] + 0.5) * TILE; m.userData.cz = (kk[1] + 0.5) * TILE; m.userData.key = key;
      this.group.add(m); out.push(m);
    });
    this.meshes[t] = out.length ? out : null; this.culled = null;
  }
  setDist(d) { this.distBase = d; this.dist.value = d > 0 ? d * 2 * (this.grassK || 1) : 1e6;   /* Gras-Sichtweite doppelt (v0.17.8); grassK: Vegetationsdichte Hoch/Mittel nochmal doppelt (v0.23.1) */ this.culled = null; }
  // Kacheln außerhalb der Sichtweite ausblenden (jedes Bild, nur wenn sich die Kamera eine Kachel weit bewegt hat)
  lodCull(cam) {
    const thr = this.lodD.value, H = LOD_TILE / 2;
    Object.keys(this.meshes).forEach((t) => {
      const M2 = this.meshes[t]; if (!M2 || !M2.list) return;
      M2.list.forEach((m) => {
        const u = m.userData; if (u.nurLod) { m.visible = true; return; }
        const dx = Math.abs(u.cx - cam.x), dz = Math.abs(u.cz - cam.z), dmin = Math.hypot(Math.max(0, dx - H), Math.max(0, dz - H)), dmax = Math.hypot(dx + H, dz + H);
        m.visible = u.lod ? dmax >= thr : dmin < thr;
      });
    });
  }
  cull(cam) {
    this.proc.update(cam);
    const k2 = Math.round(cam.x / 40) + "," + Math.round(cam.z / 40) + "," + this.lodD.value + "," + this.lodMode; if (k2 !== this.lodKey) { this.lodKey = k2; this.lodCull(cam); }
    const lim = this.limit ? this.dist.value : 1e6, key = Math.round(cam.x / 8) + "," + Math.round(cam.z / 8) + "," + lim;
    if (key === this.culled) return; this.culled = key;
    const r = lim + TILE * 0.75;
    Object.keys(this.meshes).forEach((t) => { const M2 = this.meshes[t]; if (!Array.isArray(M2)) return; M2.forEach((m) => { m.visible = Math.hypot(m.userData.cx - cam.x, m.userData.cz - cam.z) < r; }); });
  }
  update(dt, wind, dirDeg) { this.time.value += dt; this.wind.value = wind; const a = (dirDeg || 0) * DEG; this.windDir.value.set(Math.sin(a), Math.cos(a)); this.refresh(false); }
  toJSON() { return { inst: this.instObj(), groups: this.groups, proc: this.proc.toJSON() }; }
  /* opt.keepInst: Pflanzen behalten (nur Gruppen/Zufallswald übernehmen), opt.noRefresh: Netze baut der Aufrufer (v0.30.2) */
  fromJSON(o, opt) {
    const keep = !!(opt && opt.keepInst);
    if (!keep) { this.ver++; Object.keys(this.inst).forEach((t) => { this.inst[t] = []; }); }
    if (!keep && o && o.inst) Object.keys(o.inst).forEach((t) => { if (this.inst[t]) this.inst[t] = o.inst[t].slice(); });
    if (o && o.groups && o.groups.length) { this.groups = o.groups; this.groups.forEach((g) => { if (g.slopeMin == null) g.slopeMin = 0; }); DEFAULT_GROUPS.forEach((d) => { if (!this.groups.some((g) => g.id === d.id)) this.groups.push(JSON.parse(JSON.stringify(d))); }); }
    this.proc.fromJSON(o && o.proc); if (!keep) this.rebuildGrid(); if (!(opt && opt.noRefresh)) this.refresh(true);
  }
}
