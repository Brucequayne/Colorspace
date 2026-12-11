// ===== strecken.js · Rennstrecken im Hauptmenü (seit Raycrr v0.12) =====
// Eine Strecke ist eine Map mit Renn-Einstellungen (world.race). Einträge:
//   { id, name: L2, info: L2, file: "Datei.txt", mode, laps } → Noahs Map-Export aus raycrr/strecken/ (Tore stehen in der Datei; bei Rundkursen wählt man die Rundenzahl 1–20 im Menü, seit v0.17)
//   { id, name, info, map: "hub.txt", auto: {…} }          → Map aus raycrr/maps/, Tore werden aus einer Straße berechnet
//   { id, name, info, gen: "standard", auto: {…} }         → eingebaute Testkarte (world.standard), Tore berechnet
// auto: { road: Index, mode: "lap" | "one", laps, from, to (m entlang der Straße, nur One-Way), cps: Anzahl Checkpoints }
// Testring und Hub-Sprint in v0.17 entfernt (Noah); gen/map-Einträge funktionieren weiter.
// Neue Strecke von Noah: Datei nach raycrr/strecken/ legen und hier einen Eintrag mit file ergänzen.
import { L2 } from "rc/core.js";
import { gateOnRoad } from "rc/race.js";

export const STRECKEN = [
  { id: "valleyrun", name: L2("Rennen 1: Valley Run", "Race 1: Valley Run"), info: L2("Rundkurs durchs Tal · 10 Checkpoints", "Circuit through the valley · 10 checkpoints"),
    file: "Rennen_1_Valley_Run.txt", mode: "lap", laps: 1 },
  { id: "nuernbergring", name: L2("Rennen 2: Nürnbergring", "Race 2: Nürnbergring"), info: L2("Rundkurs mit Steilkurven · 13 Checkpoints", "Circuit with banked corners · 13 checkpoints"),
    file: "Rennen_2_Nuernbergring.txt", mode: "lap", laps: 1 },
  { id: "montacana", name: L2("Rennen 3: Montacana Circuit", "Race 3: Montacana Circuit"), info: L2("Rundkurs · 7 Checkpoints", "Circuit · 7 checkpoints"),
    file: "Rennen_3_Montacana_Circuit.txt", mode: "lap", laps: 1 },
  { id: "hillclimb", name: L2("Rennen 4: Hillclimb Rodeo", "Race 4: Hillclimb Rodeo"), info: L2("Bergrennen One-Way · 22 Checkpoints", "Hill climb one-way · 22 checkpoints"),
    file: "Rennen_4_Hillclimb_Rodeo.txt", mode: "one", laps: 1 }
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
