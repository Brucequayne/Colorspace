// ===== scifi/crossaint/index.js · Style 3: Y2K Crossaint (seit v0.33) =====
// Farbwelten und Verknüpfung. Formen: bauteile.js, Gebäude: typen.js.
import { L2 } from "ac/core.js";
import { bauteile } from "ac/scifi/crossaint/bauteile.js";
import { typen } from "ac/scifi/crossaint/typen.js";
import { stil } from "ac/scifi/crossaint/stil.js";   /* Zuordnung für den Baukasten (seit v0.34) */

const pal = (id, de, en, c) => ({ id: id, l: L2(de, en), c: c });
export const crossaint = {
  id: "crossaint", name: L2("Y2K Crossaint", "Y2K Crossaint"),
  desc: L2("Weltstadt der 2000er: geschachtelte Bogenschalen, Pylone mit runder Schulter, Untertassen-Kuppeln, Nadeln und dicht belegte Dächer.", "World city of the 2000s: nested arch shells, pylons with round shoulders, saucer domes, spires and densely packed roofs."),
  typen: typen, bauteile: bauteile, stil: stil,
  /* hull = Schalen, hull2 = Rippen und zweite Schale, roof = Kuppeln, metal = Fensterränder und Tore, glow = Lichtlinien */
  paletten: [
    pal("hauptstadt", "Hauptstadt", "Capital", { hull: "#f3eee2", hull2: "#dccfb8", acc: "#9a5a3a", tech: "#3f4854", metal: "#cfcabd", roof: "#a9b5b0", ground: "#c9c1b0", dust: "#a08a68", mark: "#4a4640", glass: "#1f3248", plant: "#6f8a58", water: "#4c8fb8", warm: "#ffd58c", glow: "#7fd4ff", neon: "#ff6aa8" }),
    pal("perle", "Perlmutt", "Mother of pearl", { hull: "#f6f3f7", hull2: "#cdd5ea", acc: "#e07ab8", tech: "#4a4f66", metal: "#dfe4f0", roof: "#c3cfe4", ground: "#dcdce6", dust: "#b0a8b4", mark: "#4a4f66", glass: "#2c3f78", plant: "#7fa588", water: "#5fb0e6", warm: "#ffe2b8", glow: "#8ce8ff", neon: "#ff7ad4" }),
    pal("chrom", "Chromblau", "Chrome blue", { hull: "#d3dbe4", hull2: "#8fa8c4", acc: "#3f7fd0", tech: "#2f3a4c", metal: "#e4ebf2", roof: "#7f9ab4", ground: "#b4bdc6", dust: "#8a8f94", mark: "#2f3a4c", glass: "#12284c", plant: "#5f8a70", water: "#3a8ad0", warm: "#ffe6b0", glow: "#5cc8ff", neon: "#6a8cff" }),
    pal("kupfer", "Kupferviertel", "Copper quarter", { hull: "#ecd6b8", hull2: "#c98a62", acc: "#7a3b2c", tech: "#43383a", metal: "#d8b48c", roof: "#7fae9c", ground: "#c9ae8c", dust: "#96704c", mark: "#43302a", glass: "#26323c", plant: "#728a4e", water: "#4a9a9c", warm: "#ffc878", glow: "#8cf0dc", neon: "#ff7a50" }),
    pal("senat", "Senatsrot", "Senate red", { hull: "#ead9d2", hull2: "#b8707a", acc: "#8c2f42", tech: "#443a48", metal: "#d9c6c4", roof: "#a58a9c", ground: "#cdbdb8", dust: "#957670", mark: "#4a2c38", glass: "#2c2444", plant: "#74865c", water: "#6a8cc0", warm: "#ffd09a", glow: "#c8a8ff", neon: "#ff5a7a" }),
    pal("jade", "Jadegärten", "Jade gardens", { hull: "#e6ece0", hull2: "#a3c4ac", acc: "#3f8a74", tech: "#3a4c4a", metal: "#d3dfd6", roof: "#74a898", ground: "#c4cdbc", dust: "#8f8f70", mark: "#33443f", glass: "#17404a", plant: "#5f9a50", water: "#46b0b4", warm: "#ffe0a0", glow: "#7cf0c8", neon: "#ff8ab0" }),
    pal("nachtstadt", "Nachtstadt", "Night city", { hull: "#7c8494", hull2: "#4f5a72", acc: "#b04a8c", tech: "#20252f", metal: "#98a2b4", roof: "#525f78", ground: "#5c626e", dust: "#4a463f", mark: "#c4cce0", glass: "#0c1428", plant: "#48644e", water: "#2c62a0", warm: "#ffc068", glow: "#4cd4ff", neon: "#ff4ac0" })
  ]
};
