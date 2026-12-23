// ===== scifi/outsider/index.js · Style 2: Desert Outsiders (seit v0.31) =====
// Farbwelten und Verknüpfung. Formen: bauteile.js, Gebäude: typen.js.
import { L2 } from "ac/core.js";
import { bauteile } from "ac/scifi/outsider/bauteile.js";
import { typen } from "ac/scifi/outsider/typen.js";
import { stil } from "ac/scifi/outsider/stil.js";   /* Zuordnung für den Baukasten (seit v0.34) */

const pal = (id, de, en, c) => ({ id: id, l: L2(de, en), c: c });
export const outsider = {
  id: "outsider", name: L2("Desert Outsiders", "Desert Outsiders"),
  desc: L2("Runde Ecken, dunkle Pult- und Tonnendächer, helle Lamellenbänder über Warnstreifen, Pillenfenster, gezackte Schiebetüren.", "Rounded corners, dark shed and barrel roofs, pale slat bands above hazard stripes, pill windows, zigzag sliding doors."),
  typen: typen, bauteile: bauteile, stil: stil,
  /* hull = Wände, hull2 = Lamellen, roof = Dachschalen, glass = dunkelrotes Glas, water färbt auch die Isolatoren */
  paletten: [
    pal("staub", "Wüstenstaub", "Desert dust", { hull: "#ecddbc", hull2: "#fff6dc", acc: "#ee6c2c", tech: "#4b4f48", metal: "#a9a392", roof: "#87927f", ground: "#d3bf97", dust: "#c79a5e", mark: "#4d4032", glass: "#5e2b26", plant: "#7f8a50", water: "#4a86b4", warm: "#ff9c4e", glow: "#58dcc8", neon: "#ff4a30" }),
    pal("graugruen", "Graugrün", "Grey-green", { hull: "#bfc7b9", hull2: "#f6f6e2", acc: "#f0662e", tech: "#404a45", metal: "#979d94", roof: "#6d7f77", ground: "#b9b8a4", dust: "#8f8a70", mark: "#363c38", glass: "#5a2c2c", plant: "#66774e", water: "#3f72a8", warm: "#ff8f45", glow: "#50e0cc", neon: "#ff4632" }),
    pal("rost", "Rostlager", "Rust camp", { hull: "#cfa27b", hull2: "#fbe2ba", acc: "#f0a030", tech: "#48403a", metal: "#92816f", roof: "#7c5442", ground: "#caa679", dust: "#a8683c", mark: "#40291e", glass: "#3a2622", plant: "#80864a", water: "#4f8a9a", warm: "#ffb060", glow: "#66e0d0", neon: "#ff5030" }),
    pal("salz", "Salzebene", "Salt flat", { hull: "#efede4", hull2: "#fffdf2", acc: "#dd5a34", tech: "#50565a", metal: "#a4a9aa", roof: "#8d9a9c", ground: "#ebe6d8", dust: "#cdbf9f", mark: "#4b5052", glass: "#4a2f34", plant: "#8a9a70", water: "#4e92c0", warm: "#ffb878", glow: "#6adcf0", neon: "#ff5a44" }),
    pal("lehm", "Roter Lehm", "Red clay", { hull: "#dc9f78", hull2: "#fce8c8", acc: "#2f6f78", tech: "#4b3f39", metal: "#9d8a78", roof: "#8a5a4a", ground: "#d6a57c", dust: "#b8693f", mark: "#4a2c20", glass: "#2c2a30", plant: "#7a8a4e", water: "#3c8c98", warm: "#ffc070", glow: "#70e8d8", neon: "#ff5a3a" }),
    pal("schmuggler", "Schmugglernest", "Smugglers' den", { hull: "#94968a", hull2: "#d8cfab", acc: "#d9762a", tech: "#2f3432", metal: "#74776c", roof: "#454d49", ground: "#8f8468", dust: "#77623f", mark: "#23211c", glass: "#4a201c", plant: "#5c6a40", water: "#355f8c", warm: "#ff8238", glow: "#48f0b8", neon: "#ff3c28" }),
    pal("oase", "Oase", "Oasis", { hull: "#dad8bd", hull2: "#fff8de", acc: "#d98a2c", tech: "#40504c", metal: "#939a8c", roof: "#4f7f78", ground: "#d9c79c", dust: "#c2a064", mark: "#38443f", glass: "#3c2c34", plant: "#5f8a48", water: "#3aa0b0", warm: "#ffb45c", glow: "#5cf0d8", neon: "#ff6a3c" })
  ]
};
