// ===== editors/terrain.js · Terrain Generator (seit v0.18) =====
// Eigenes Werkzeug mit eigener Oberfläche („App“-Editor): der Rechenkern liegt in ../terrain/.
// main.js ruft app.mount(host, api) statt des üblichen Parameter-Panels auf.
import { L2, registerEditor } from "ac/core.js";
import * as App from "ac/terrain/app.js";

const ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 50 22 22l9 13 8-11 21 26z" fill="currentColor"/><path d="M22 22l5 7-5-2-4 4z" fill="var(--c-card)" opacity=".75"/><path d="M4 56h56" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
registerEditor({
  id: "terrain", name: L2("Terrain Generator", "Terrain Generator"), icon: ICON, version: "0.18",
  desc: L2("Gelände bis 8 × 8 km: Layer wie in Gaea (Gebirge, Dünen, Canyon, Erosion …), Pinsel, Texturen nach Hang, nahtlose Kacheln. Export als GLB, Höhenkarte und Texturen.",
    "Terrain up to 8 × 8 km: layers like in Gaea (mountains, dunes, canyon, erosion …), brushes, textures by slope, seamless tiles. Export as GLB, height map and textures."),
  params: [], groups: [],
  app: { mount: (host, api) => App.mount(host, Object.assign({ icon: ICON }, api)), unmount: () => App.unmount(), isDirty: () => App.isDirty(), saveFile: () => App.saveFile(), debug: () => ({ S: App._debug(), api: App._api }) }
});
