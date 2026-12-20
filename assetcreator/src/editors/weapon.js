// ===== editors/weapon.js · Weapon Creator (neu seit v0.24) =====
// Eigenes Werkzeug mit eigener Oberfläche („App“-Editor, wie der Terrain Generator): Waffen selbst modellieren – beliebig viele Objekte
// aus Würfel, Kugel und Zylinder, Bedienung wie im Flugzeug-/Auto-Ersteller, Flächengruppen mit Material, Clipping beim Export,
// losgelöste Meshes (z. B. Magazin) und ein Schuss-Klang-Baukasten mit WAV-Export. Rechenkern und Oberfläche liegen in ../weapon/.
// (Der alte Mal-Weg von v0.22 – weapon/mask.js, gen.js, paint.js – wird nicht mehr geladen.)
import { L2, registerEditor } from "ac/core.js";
import * as App from "ac/weapon/app.js";

const ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 22h38l4-4h10v8h-8l-3 3h-9l-3 15H22l3-15H6z" fill="currentColor"/><rect x="30" y="38" width="9" height="3" rx="1.5" fill="var(--c-card)"/></svg>';
registerEditor({
  id: "weapon", name: L2("Weapon Creator", "Weapon Creator"), icon: ICON, version: "0.24",
  desc: L2("Waffen selbst modellieren: Würfel, Kugeln und Zylinder einfügen und formen (Bedienung wie im Flugzeug-Ersteller), Flächengruppen mit Material, Teile wie das Magazin als eigenes Mesh, Clipping beim Export und ein Schuss-Sound-Baukasten mit WAV-Export.",
    "Model weapons yourself: add and shape cubes, spheres and cylinders (controls like the aircraft creator), face groups with materials, parts like the magazine as separate meshes, clipping on export and a gunshot sound builder with WAV export."),
  params: [], groups: [],
  app: { mount: (host, api) => App.mount(host, Object.assign({ icon: ICON }, api)), unmount: () => App.unmount(), isDirty: () => App.isDirty(), saveFile: () => App.saveFileApp(), debug: () => ({ S: App._debug(), api: App._api }) }
});
