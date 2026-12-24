// ===== scifi/dystopian/index.js · Style 4: Dystopian Brutalist (seit v0.35) =====
// Farbwelten und Verknüpfung. Kleine Teile: bauteile.js, Baukörper und Fassade: stil.js, Kompositionen der 11 Typen: plaene.js, Beton: tex.js.
import { L2 } from "ac/core.js";
import { bauteile } from "ac/scifi/dystopian/bauteile.js";
import { stil } from "ac/scifi/dystopian/stil.js";
import { typen } from "ac/scifi/dystopian/typen.js";
import { beton, platten, tile, da } from "ac/scifi/dystopian/tex.js";

const pal = (id, de, en, c) => ({ id: id, l: L2(de, en), c: c });
export const dystopian = {
  id: "dystopian", name: L2("Dystopian Brutalist", "Dystopian Brutalist"),
  desc: L2("Riesige Betonriegel, weite Auskragungen, tiefe Schlitze und Raster. Verwittert, still, mit wenig Licht.", "Huge concrete slabs, wide cantilevers, deep slots and grids. Weathered, silent, with little light."),
  nurBau: true,   /* gibt es nur im Baukasten, keine klassische Fassung */
  trueb: true,    /* Ansicht schaltet auf trübes Licht */
  typen: typen, bauteile: bauteile, stil: stil, tex: { hull: beton, slab: platten, da: da }, tile: tile,
  mat: { hull: { rough: 0.96 }, tech: { rough: 0.85, metal: 0.05 }, metal: { rough: 0.72, metal: 0.25 }, glass: { rough: 0.24, metal: 0.05 }, gnd: { rough: 0.98 }, warm: { st: 0.55 }, warm2: { st: 0.09 }, neon: { st: 0.8 } },   /* Fenster glimmen nur */
  lodTon: 0.62, start: { sfWear: 0.65, sfLit: 0.3, sfGlow: 1 },
  /* hull = Beton, hull2 = zweiter Beton, acc = Rost und Vorhänge, glow = kaltes Licht, neon = Warnlicht */
  paletten: [
    pal("asche", "Aschebeton", "Ash concrete", { hull: "#c5c0b4", hull2: "#aba69b", acc: "#74402e", tech: "#2b2d2d", metal: "#77746c", roof: "#7b7870", ground: "#8f8b80", dust: "#4b4538", mark: "#cfc8b4", glass: "#10161a", plant: "#55602f", water: "#1d2a2c", warm: "#ffd09a", glow: "#cfdad4", neon: "#e0432c" }),
    pal("nass", "Nasser Beton", "Wet concrete", { hull: "#8f9291", hull2: "#7c8183", acc: "#5c4638", tech: "#1f2325", metal: "#666c6e", roof: "#5d6263", ground: "#6d7170", dust: "#33332f", mark: "#b9bfbd", glass: "#0b1115", plant: "#46563a", water: "#16252b", warm: "#ffc98c", glow: "#b8d6e0", neon: "#d63a2e" }),
    pal("basalt", "Basalt", "Basalt", { hull: "#6d6a66", hull2: "#5a5855", acc: "#7d3324", tech: "#181919", metal: "#5a5853", roof: "#474542", ground: "#56534e", dust: "#2a2622", mark: "#a39c8c", glass: "#07090b", plant: "#3f4a2a", water: "#0f1819", warm: "#ffb878", glow: "#d0c8b4", neon: "#f04a2a" }),
    pal("staub", "Staubsturm", "Dust storm", { hull: "#c4ad8a", hull2: "#a88f6e", acc: "#7c4426", tech: "#33291f", metal: "#7f705a", roof: "#8f7b5f", ground: "#a48c68", dust: "#6e532f", mark: "#e0cda6", glass: "#1a1611", plant: "#6b6a35", water: "#33352a", warm: "#ffd29a", glow: "#e6d2a4", neon: "#d9542a" }),
    pal("rost", "Rostgürtel", "Rust belt", { hull: "#a5988a", hull2: "#8a6f5c", acc: "#8a4526", tech: "#2b2521", metal: "#7a5c48", roof: "#6e5c4e", ground: "#827565", dust: "#54392a", mark: "#cdb99e", glass: "#13120f", plant: "#5c5a30", water: "#23281f", warm: "#ffc082", glow: "#dcc4a0", neon: "#e84a22" }),
    pal("frost", "Dauerfrost", "Permafrost", { hull: "#c3c8c9", hull2: "#a7b0b4", acc: "#5b4a4a", tech: "#2a3034", metal: "#848c90", roof: "#b7bfc2", ground: "#b4bbbd", dust: "#6a6f70", mark: "#3a4246", glass: "#121b22", plant: "#5a6650", water: "#22343c", warm: "#ffd8ac", glow: "#c6e4f0", neon: "#d8433a" }),
    pal("ministerium", "Ministerium", "Ministry", { hull: "#cfc9ba", hull2: "#8c8a84", acc: "#8e1f1a", tech: "#1f1f1f", metal: "#6e6b64", roof: "#66635c", ground: "#9b968a", dust: "#4c473c", mark: "#7f1c18", glass: "#0c0e10", plant: "#4c5532", water: "#1a2224", warm: "#ffd9a8", glow: "#f0e4cc", neon: "#ff2a1e" })
  ]
};
