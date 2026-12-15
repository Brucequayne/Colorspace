// ===== editors/index.js · Liste aller Editoren =====
// Neuer Editor = eine Datei in diesem Ordner + eine Zeile hier + eine Zeile in MODULES von assetcreator.js.
import { L2 } from "ac/core.js";
import "ac/editors/tree.js";      // Tree Creator (seit v0.1)

/* Geplante Editoren: erscheinen im Startmenü als „Kommt bald“, bis es sie gibt */
export const PLANNED = [
  { id: "building", name: L2("Building Creator", "Building Creator"),
    desc: L2("Häuser prozedural: Stockwerke, Fassadentypen, Fenster, Detailgrad.", "Procedural houses: floors, facade types, windows, detail level."),
    icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 58V22l20-14 20 14v36z" fill="currentColor"/><g fill="var(--c-card)"><rect x="20" y="28" width="8" height="8" rx="1"/><rect x="36" y="28" width="8" height="8" rx="1"/><rect x="20" y="42" width="8" height="8" rx="1"/><rect x="36" y="42" width="8" height="16" rx="1"/></g></svg>' },
  { id: "car", name: L2("Car Creator", "Car Creator"),
    desc: L2("Autos modellieren, übernommen aus dem Auto-Baukasten von Raycrr.", "Model cars, taken over from the car builder in Raycrr."),
    icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 40v-8l8-2 8-10h20l10 10 6 2v8z" fill="currentColor"/><circle cx="18" cy="42" r="7" fill="currentColor" stroke="var(--c-card)" stroke-width="3"/><circle cx="46" cy="42" r="7" fill="currentColor" stroke="var(--c-card)" stroke-width="3"/></svg>' }
];
