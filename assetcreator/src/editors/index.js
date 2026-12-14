// ===== editors/index.js · Liste aller Editoren =====
// Neuer Editor = eine Datei in diesem Ordner + eine Zeile hier + eine Zeile in MODULES von assetcreator.js.
import { L2 } from "ac/core.js";
import "ac/editors/tree.js";      // Tree Creator (seit v0.1)

/* Geplante Editoren: erscheinen ausgegraut in der Leiste, bis es sie gibt */
export const PLANNED = [
  { id: "building", name: L2("Building Creator", "Building Creator") },
  { id: "car", name: L2("Car Creator", "Car Creator") }
];
