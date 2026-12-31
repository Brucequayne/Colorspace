// ===== scifi/neoceo/index.js · Style 5: Neo-CEO (seit v0.36) =====
// Farbwelten und Verknüpfung. Kleine Teile: bauteile.js, Baukörper und Fassade: stil.js, Kompositionen der 11 Typen: plaene.js, Schale und Boden: tex.js.
import { L2 } from "ac/core.js";
import { bauteile } from "ac/scifi/neoceo/bauteile.js";
import { stil } from "ac/scifi/neoceo/stil.js";
import { typen } from "ac/scifi/neoceo/typen.js";
import { schale, platten, tile, da } from "ac/scifi/neoceo/tex.js";

const pal = (id, de, en, c) => ({ id: id, l: L2(de, en), c: c });
export const neoceo = {
  id: "neoceo", name: L2("Neo-CEO", "Neo-CEO"),
  desc: L2("Moderne Konzernarchitektur: weiße Decks mit gebrochenen Ecken, tief liegendes dunkles Glas, klare orange Lichtlinien.", "Modern corporate architecture: white decks with cut corners, deep-set dark glass, crisp orange light lines."),
  nurBau: true,   /* gibt es nur im Baukasten, keine klassische Fassung */
  typen: typen, bauteile: bauteile, stil: stil, tex: { hull: schale, slab: platten, da: da }, tile: tile,
  mat: { hull: { rough: 0.5 }, tech: { rough: 0.5, metal: 0.1 }, metal: { rough: 0.34, metal: 0.35 }, glass: { rough: 0.08, metal: 0.15 }, gnd: { rough: 0.8 }, warm: { st: 0.7 }, warm2: { st: 0.2 }, glow: { st: 0.5 }, neon: { st: 0.7 } },
  start: { sfWear: 0.1, sfLit: 0.3, sfGlow: 1 },
  /* hull = Schale, hull2 = kühles Hellgrau, acc = lackierte Flächen, glow = Lichtlinien (gleicher Farbton wie acc) */
  paletten: [
    pal("zentrale", "Konzernzentrale Weiß-Orange", "Headquarters white and orange", { hull: "#f4f3f0", hull2: "#d3d4d8", acc: "#f28a1c", tech: "#1f242c", metal: "#8b9098", roof: "#c9cace", ground: "#c4c5c9", dust: "#a19d96", mark: "#2f3845", glass: "#1b2a36", plant: "#5f7350", water: "#3f7f95", warm: "#ffd7a3", glow: "#ff8a14", neon: "#ff6a0a" }),
    pal("graphit", "Graphit-Orange", "Graphite and orange", { hull: "#5a5f67", hull2: "#3f444c", acc: "#f08418", tech: "#14171c", metal: "#7b818a", roof: "#3a3f46", ground: "#7d8087", dust: "#6b6863", mark: "#e6e4df", glass: "#101820", plant: "#55684a", water: "#2f6679", warm: "#ffcf96", glow: "#ff8412", neon: "#ff5a0a" }),
    pal("kobalt", "Kobalt", "Cobalt", { hull: "#f1f3f5", hull2: "#ccd3db", acc: "#1f63d6", tech: "#1a212c", metal: "#87909c", roof: "#c2c8d0", ground: "#c0c5cb", dust: "#9a9b9c", mark: "#24344f", glass: "#14263c", plant: "#5b7356", water: "#3a7cab", warm: "#ffe0b8", glow: "#2f86ff", neon: "#3aa0ff" }),
    pal("smaragd", "Smaragd", "Emerald", { hull: "#f1f3ef", hull2: "#cfd6d0", acc: "#12936a", tech: "#1b2523", metal: "#87928e", roof: "#c3cac5", ground: "#c0c5c0", dust: "#99998f", mark: "#1f3a33", glass: "#15302e", plant: "#4c7a48", water: "#3b8c86", warm: "#ffe2b0", glow: "#1fd096", neon: "#38e0a4" }),
    pal("champagner", "Champagner und Bronze", "Champagne and bronze", { hull: "#ece3d4", hull2: "#cdbfa9", acc: "#a8743a", tech: "#2a241f", metal: "#a08a6c", roof: "#bfb29d", ground: "#c2b8a7", dust: "#9c8f7b", mark: "#4b3b2a", glass: "#2a2723", plant: "#6d7449", water: "#4f8288", warm: "#ffd49a", glow: "#ffb04a", neon: "#ff9a3a" }),
    pal("karmin", "Karmin", "Crimson", { hull: "#f0f0f1", hull2: "#c8cacf", acc: "#c4202c", tech: "#202226", metal: "#8a8d93", roof: "#c0c2c6", ground: "#bdbfc3", dust: "#98959a", mark: "#33363c", glass: "#1b2027", plant: "#5d6f51", water: "#3f7488", warm: "#ffdcb0", glow: "#ff3a34", neon: "#ff2a2a" }),
    pal("vorstand", "Vorstandsetage Schwarz", "Black executive floor", { hull: "#2b2e34", hull2: "#1e2126", acc: "#c9a25a", tech: "#0e1013", metal: "#8d8674", roof: "#212429", ground: "#5a5d63", dust: "#55524d", mark: "#e2d3b0", glass: "#0a0f14", plant: "#4c5c40", water: "#24505e", warm: "#ffd08a", glow: "#ffc266", neon: "#ffb040" })
  ]
};
