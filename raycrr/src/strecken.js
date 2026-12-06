// ===== strecken.js · Rennstrecken im Hauptmenü (seit Raycrr v0.12) =====
// Eine Strecke ist eine Map mit Renn-Einstellungen (world.race). Einträge:
//   { id, name: L2, info: L2, file: "Datei.txt", mode, laps } → Noahs Map-Export aus raycrr/strecken/ (Tore stehen in der Datei; mode/laps nur für die Anzeige im Menü)
//   { id, name, info, map: "hub.txt", auto: {…} }          → Map aus raycrr/maps/, Tore werden aus einer Straße berechnet
//   { id, name, info, gen: "standard", auto: {…} }         → eingebaute Testkarte (world.standard), Tore berechnet
// auto: { road: Index, mode: "lap" | "one", laps, from, to (m entlang der Straße, nur One-Way), cps: Anzahl Checkpoints }
// Neue Strecke von Noah: Datei nach raycrr/strecken/ legen und hier einen Eintrag mit file ergänzen.
import { L2 } from "rc/core.js";
import { gateOnRoad } from "rc/race.js";

export const STRECKEN = [
  { id: "valleyrun", name: L2("Rennen 1: Valley Run", "Race 1: Valley Run"), info: L2("Rundkurs durchs Tal · 10 Checkpoints", "Circuit through the valley · 10 checkpoints"),
    file: "Rennen_1_Valley_Run.txt", mode: "lap", laps: 1 },
  { id: "nuernbergring", name: L2("Rennen 2: Nürnbergring", "Race 2: Nürnbergring"), info: L2("Rundkurs mit Steilkurven · 13 Checkpoints", "Circuit with banked corners · 13 checkpoints"),
    file: "Rennen_2_Nuernbergring.txt", mode: "lap", laps: 1 },
  { id: "testring", name: L2("Testring", "Test ring"), info: L2("Rundkurs auf der eingebauten Testkarte · 3 Runden · Platzhalter zum Ausprobieren", "Circuit on the built-in test map · 3 laps · placeholder to try things out"),
    gen: "standard", auto: { road: 0, mode: "lap", laps: 3, cps: 3 } },
  { id: "hubsprint", name: L2("Hub-Sprint", "Hub sprint"), info: L2("One-Way auf der langen Landstraße der Hub-Karte · Platzhalter zum Ausprobieren", "One-way on the long country road of the hub map · placeholder to try things out"),
    map: "hub.txt", auto: { road: 4, mode: "one", from: 60, to: 2300, cps: 4 } }
];

// Tore aus einer Straße berechnen
export function autoRace(world, a) {
  const R = world.roads[a.road] || world.road; if (!R || R.S.length < 2) return null;
  if (a.mode === "lap") {
    const L = R.len, n = a.cps || 3, cps = [];
    for (let k = 1; k <= n; k++) cps.push(gateOnRoad(R, L * k / (n + 1)));
    return { mode: "lap", laps: a.laps || 3, start: gateOnRoad(R, 2), finish: null, cps: cps };
  }
  const f = a.from || 0, to = Math.min(a.to || R.len - 20, R.len - 5), n = a.cps || 3, cps = [];
  for (let k = 1; k <= n; k++) cps.push(gateOnRoad(R, f + (to - f) * k / (n + 1)));
  return { mode: "one", laps: 1, start: gateOnRoad(R, f), finish: gateOnRoad(R, to), cps: cps };
}
