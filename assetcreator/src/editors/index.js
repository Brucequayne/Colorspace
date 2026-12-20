// ===== editors/index.js · Liste aller Editoren =====
// Neuer Editor = eine Datei in diesem Ordner + eine Zeile hier + eine Zeile in MODULES von assetcreator.js.
import { L2 } from "ac/core.js";
import "ac/editors/tree.js";      // Tree Creator (seit v0.1)
import "ac/editors/building.js";  // Building Creator (seit v0.12)
import "ac/editors/rock.js";      // Rock Creator (seit v0.14)
import "ac/editors/weapon.js";    // Weapon Creator (seit v0.22)
import "ac/editors/planet.js";    // Planet Creator (seit v0.23)
import "ac/editors/terrain.js";   // Terrain Generator (seit v0.18)

/* Geplante Editoren: erscheinen im Startmenü als „Kommt bald“, bis es sie gibt */
/* Car Creator ist bis zur Umsetzung ausgeblendet (seit v0.18) */
export const PLANNED = [];
const LATER = [
  { id: "car", name: L2("Car Creator", "Car Creator"),
    desc: L2("Autos modellieren, übernommen aus dem Auto-Baukasten von Raycrr.", "Model cars, taken over from the car builder in Raycrr."),
    icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 40v-8l8-2 8-10h20l10 10 6 2v8z" fill="currentColor"/><circle cx="18" cy="42" r="7" fill="currentColor" stroke="var(--c-card)" stroke-width="3"/><circle cx="46" cy="42" r="7" fill="currentColor" stroke="var(--c-card)" stroke-width="3"/></svg>' }
];
