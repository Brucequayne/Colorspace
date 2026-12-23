// ===== scifi/retro80/index.js · Style 1: 80s Retro-Futurismus (seit v0.3) =====
// Farbwelten und Verknüpfung. Formen: bauteile.js, Gebäude: typen.js.
import { L2 } from "ac/core.js";
import { bauteile } from "ac/scifi/retro80/bauteile.js";
import { typen } from "ac/scifi/retro80/typen.js";
import { stil } from "ac/scifi/retro80/stil.js";   /* Zuordnung für den Baukasten (seit v0.34) */

const pal = (id, de, en, c) => ({ id: id, l: L2(de, en), c: c });
export const retro80 = {
  id: "retro80", name: L2("80s Retro-Futurismus", "80s retro-futurism"), jahr: "1977–1989",
  desc: L2("Große Körper mit breiten 45°-Schrägen, abgestufte Dächer, lange Schlitzfenster, Technik in dunklen Fugen.", "Large volumes with wide 45° slopes, stepped roofs, long slit windows, machinery in dark gaps."),
  typen: typen, bauteile: bauteile, stil: stil,
  /* Reihenfolge der Farben: siehe FARBEN in scifi/index.js */
  paletten: [
    /* die ersten drei sind die drei Häuser aus dem Referenzbild 9b7 */
    pal("basis", "Basis hellgrau", "Base light grey", { hull: "#e9eceb", hull2: "#c9d0d3", acc: "#b06a3c", tech: "#4b4e50", metal: "#8f979c", roof: "#b9bebd", ground: "#bdbdb9", dust: "#b0a797", mark: "#474b4d", glass: "#15191c", plant: "#66744f", water: "#4f8fa6", warm: "#ffd9a0", glow: "#4fb4d6", neon: "#ff6a45" }),
    pal("sandgrau", "Sandgrau", "Sand grey", { hull: "#e3dac8", hull2: "#d2bba6", acc: "#a8623c", tech: "#4d4945", metal: "#8b929a", roof: "#b9b09e", ground: "#b0a694", dust: "#a08c72", mark: "#54493f", glass: "#161616", plant: "#6d7550", water: "#4a8aa0", warm: "#ffcf90", glow: "#46a8cc", neon: "#ff7038" }),
    pal("beton", "Betongrau", "Concrete grey", { hull: "#c4c6c2", hull2: "#a8acab", acc: "#8f5a3c", tech: "#3e4041", metal: "#7c8790", roof: "#8f918d", ground: "#96948d", dust: "#857c6d", mark: "#3a3c3d", glass: "#101315", plant: "#5c6a48", water: "#447f94", warm: "#ffd9a8", glow: "#3f9fc4", neon: "#ff5a3c" }),
    pal("wueste", "Wüstenstation", "Desert station", { hull: "#d8c6a4", hull2: "#c0a480", acc: "#b2512d", tech: "#57504a", metal: "#97918a", roof: "#a59274", ground: "#c2a884", dust: "#bd9462", mark: "#4a3a2c", glass: "#20262a", plant: "#6f7d4a", water: "#4fa2b2", warm: "#ffb257", glow: "#55d4e6", neon: "#ff6a2b" }),
    pal("polar", "Polarstation", "Polar station", { hull: "#dde1e1", hull2: "#b4bfc5", acc: "#c8602b", tech: "#4b535a", metal: "#8f989d", roof: "#9aa5ab", ground: "#c3ccd1", dust: "#b9c4cc", mark: "#3b444b", glass: "#1c262e", plant: "#5f7a66", water: "#5fb0cc", warm: "#ffc477", glow: "#5ad8ff", neon: "#ff5136" }),
    pal("flotte", "Flottenstützpunkt", "Fleet base", { hull: "#a9adab", hull2: "#838a8c", acc: "#a43a2b", tech: "#43474a", metal: "#7e8486", roof: "#74797a", ground: "#8d8f8d", dust: "#7d776c", mark: "#2e3133", glass: "#171c20", plant: "#5d6d4c", water: "#4a90a4", warm: "#ffd08a", glow: "#7fe3ff", neon: "#ff3b2f" }),
    pal("unterstadt", "Unterstadt", "Undercity", { hull: "#818b86", hull2: "#606d6b", acc: "#cf6d2a", tech: "#3b4242", metal: "#6f7a7a", roof: "#535d5c", ground: "#6f746f", dust: "#5d584c", mark: "#262b2b", glass: "#12181a", plant: "#4f6b4a", water: "#3f8f86", warm: "#ff9a4a", glow: "#45c4ff", neon: "#46f58a" }),
    pal("wolken", "Wolkenstadt", "Cloud city", { hull: "#efe5d8", hull2: "#dcb79d", acc: "#cf6a35", tech: "#6b5c57", metal: "#b3a59a", roof: "#cfae97", ground: "#e0cdb9", dust: "#cfae92", mark: "#6a4a3e", glass: "#2b2c36", plant: "#7f8f5f", water: "#6fbccb", warm: "#ffd49a", glow: "#fff0c8", neon: "#ff5f7c" }),
    pal("dschungel", "Dschungelposten", "Jungle outpost", { hull: "#a0a688", hull2: "#76825f", acc: "#c5952f", tech: "#474b40", metal: "#7f8473", roof: "#6b7358", ground: "#8f8a68", dust: "#6f6444", mark: "#33382a", glass: "#161d1a", plant: "#4c7a37", water: "#4a9a8a", warm: "#ffb861", glow: "#7dffcf", neon: "#ff7a2e" })
  ]
};
