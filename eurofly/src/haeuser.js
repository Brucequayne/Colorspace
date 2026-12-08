// ===== haeuser.js · Fertige Häuser für den Map-Editor =====
// Noah baut Häuser im Haus-Editor und exportiert sie als "EuroFly_Haus_<Name>.txt". Claude trägt sie hier ein,
// dann stehen sie im Map-Editor (Werkzeug „Häuser“) als Assets bereit. Format siehe houses.js.
// Häuser aus dem Haus-Editor, die nur im Browser gespeichert sind, erscheinen im Map-Editor als „lokal“
// und werden beim Platzieren mit in die Map geschrieben (Export bleibt vollständig).
import { L2 } from "ef/core.js";
import { gardenParts } from "ef/houses.js";

// Starterhaus (seit v0.18 Noahs Version aus dem Haus-Editor, EuroFly_Haus_Starterhaus.txt): 4 × 3 m, Holzboden, Putz, Tür nach Süden,
// drei Fenster, Satteldach, Schreibtisch mit Laptop + Stuhl, Regal, Bett, Teppich, Stehlampe. Grundstück 10 × 9 m mit Hecke rundherum
// (automatisch wie im Haus-Editor, Eingang vor der Tür frei).
const STARTER_PARTS = [["boden-holz",0,0,0,0],["boden-holz",0,1,0,0],["boden-holz",0,2,0,0],["boden-holz",1,0,0,0],["boden-holz",1,1,0,0],["boden-holz",1,2,0,0],["boden-holz",2,0,0,0],["boden-holz",2,1,0,0],["boden-holz",2,2,0,0],["boden-holz",3,0,0,0],["boden-holz",3,1,0,0],["boden-holz",3,2,0,0],["wand-putz",0,0,0,0],["wand-putz",0,2,2,0],["wand-putz",1,0,0,0],["tuer-putz",1,2,2,0],["fenster-putz",2,0,0,0],["wand-putz",2,2,2,0],["wand-putz",3,0,0,0],["fenster-putz",3,2,2,0],["wand-putz",0,0,3,0],["wand-putz",3,0,1,0],["wand-putz",0,1,3,0],["fenster-putz",3,1,1,0],["wand-putz",0,2,3,0],["wand-putz",3,2,1,0],["boden-platten",1,3,0,0],["boden-platten",2,3,0,0],["dach-schiefer",0,0,1,1,0],["dach-schiefer",1,0,1,1,1],["dach-schiefer",2,0,3,1,1],["dach-schiefer",3,0,3,1,0],["dach-schiefer",0,1,1,1,0],["dach-schiefer",1,1,1,1,1],["dach-schiefer",2,1,3,1,1],["dach-schiefer",3,1,3,1,0],["dach-schiefer",0,2,1,1,0],["dach-schiefer",1,2,1,1,1],["dach-schiefer",2,2,3,1,1],["dach-schiefer",3,2,3,1,0],["giebel-putz",0,0,0,1,0,0],["giebel-putz",0,2,2,1,0,1],["giebel-putz",1,0,0,1,1,0],["giebel-putz",1,2,2,1,1,1],["giebel-putz",2,0,0,1,1,1],["giebel-putz",2,2,2,1,1,0],["giebel-putz",3,0,0,1,0,1],["giebel-putz",3,2,2,1,0,0],["schreibtisch",2,0,0,0],["stuhl",2,1,0,0],["regal",3,0,0,0],["bett",0,1,0,0],["teppich",1,1,0,0],["lampe",1,0,0,0]];
const STARTER_PLOT = [[-2,-2],[-2,-1],[-2,0],[-2,1],[-2,2],[-2,3],[-2,4],[-1,-2],[-1,-1],[-1,0],[-1,1],[-1,2],[-1,3],[-1,4],[0,-2],[0,0],[0,1],[0,2],[0,3],[0,4],[1,-2],[1,-1],[1,0],[1,1],[1,2],[1,3],[1,4],[2,-2],[2,-1],[2,0],[2,1],[2,2],[2,3],[2,4],[3,-2],[3,-1],[3,0],[3,2],[3,3],[3,4],[4,-2],[4,-1],[4,0],[4,1],[4,3],[4,4],[5,-2],[5,-1],[5,0],[5,1],[5,2],[5,3],[5,4],[-3,-3],[-3,-2],[-3,-1],[-3,0],[-3,1],[-3,2],[-3,3],[-3,4],[-3,5],[-2,-3],[-2,5],[-1,-3],[-1,5],[0,-3],[0,5],[1,-3],[1,5],[2,-3],[2,5],[3,-3],[3,5],[4,-3],[4,5],[5,-3],[5,5],[6,-3],[6,-2],[6,-1],[6,0],[6,1],[6,2],[6,3],[6,4],[6,5],[4,2]];
const STARTER = gardenParts({ parts: STARTER_PARTS, plot: STARTER_PLOT }, "hecke");

// Supermarkt (seit v0.19.9): 12 × 8 m, ein Stockwerk, Fliesenboden, Flachdach. Vorne (Süden) Schaufenster mit gestreiften Markisen,
// links Eingang und rechts Ausgang als Automatik-Schiebetüren. Innen: Obst- und Gemüseregale an der linken Wand, Gefriertruhen und
// Warenregale an der Rückwand, zwei Regal-Inseln (Rücken an Rücken), zwei Kassen mit Laufband vor dem Ausgang.
// Vor dem Laden ein gepflasterter Vorplatz mit Einkaufswagen. Regale, Truhen und Obststände sind Shop-Objekte (E: einkaufen).
function supermarkt() {
  const P = [], W = 12, D = 8;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) { P.push(["boden-fliese", x, z, 0, 0]); P.push(["dach-flach", x, z, 0, 1]); }
  for (let x = 0; x < W; x++) { P.push(["wand-putz", x, 0, 0, 0]); P.push(["boden-platten", x, D, 0, 0]); P.push(["boden-platten", x, D + 1, 0, 0]); }
  for (let z = 0; z < D; z++) { P.push(["wand-putz", 0, z, 3, 0]); P.push(["wand-putz", W - 1, z, 1, 0]); }
  // Front: Eingang x = 2, Ausgang x = 10, sonst Schaufenster (Ecken Wand)
  const front = ["wand-putz", "schaufenster-markt", "tuer-schiebe", "schaufenster-markt", "schaufenster-markt", "schaufenster-markt", "schaufenster-markt", "schaufenster-markt", "schaufenster-markt", "schaufenster-markt", "tuer-schiebe", "wand-putz"];
  front.forEach((id, x) => { P.push([id, x, D - 1, 2, 0]); if (id === "schaufenster-markt") P.push(["markise-streifen", x, D, 0, 0, 0, 0]); });
  // Obst und Gemüse an der linken Wand (Vorderseite nach innen)
  [1, 3, 5].forEach((z) => P.push(["obstregal", 0, z, 3, 0]));
  // Rückwand: Gefriertruhen und Warenregale
  [2, 4].forEach((x) => P.push(["kuehltruhe", x, 0, 0, 0])); [7, 9].forEach((x) => P.push(["warenregal", x, 0, 0, 0]));
  // Regal-Inseln: je zwei Regale Rücken an Rücken
  [3, 5, 8, 10].forEach((x) => { P.push(["warenregal", x, 2, 2, 0]); P.push(["warenregal", x, 3, 0, 0]); });
  // Kassen (Laufband längs, Kassierer-Seite nach rechts), Gänge zum Ausgang
  [7, 9].forEach((x) => P.push(["kasse", x, 5, 1, 0]));
  P.push(["pflanze", 11, 7, 0, 0]);
  // Vorplatz: Einkaufswagen neben dem Eingang, Pflanzen
  P.push(["einkaufswagen", 0, 8, 1, 0]); P.push(["einkaufswagen", 0, 9, 1, 0]); P.push(["pflanze", 11, 9, 0, 0]);
  const plot = []; for (let x = -1; x <= W; x++) for (let z = -1; z <= D + 2; z++) plot.push([x, z]);
  return { v: 1, name: "Supermarkt", parts: P, plot: plot };
}

// Klamottenladen (seit v0.21.1): 11 × 9 m, Satteldach 22,5° mit Firststück in der Mitte, Ganzglas-Schaufenster mit Puppen hinter 1/4-Wänden,
// Automatik-Tür unter einem Vordach auf Säulen, Fassade und Innenwände gefärbt (Wandfarben). Regale/Ständer verkaufen Kleidung (kleidung.js).
function klamottenladen() {
  const P = [], W = 11, D = 9, AUS = "#F3E9D2", FRONT = "#26385A", IN = "#E9DCC0", wall = (id, x, z, r, out) => P.push([id, x, z, r, 0, 0, 0, [[out || AUS, out ? 0 : 3], [IN, 1]]]);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) P.push([z === 7 && (x <= 3 || x >= 7) && x > 0 && x < 10 ? "boden-fliese" : "boden-holz", x, z, 0, 0]);
  for (let x = 0; x < W; x++) { wall("wand-putz", x, 0, 0); P.push(["boden-platten", x, D, 0, 0]); P.push(["boden-platten", x, D + 1, 0, 0]); }
  for (let z = 0; z < D; z++) { wall(z === 2 || z === 6 ? "fenster-putz" : "wand-putz", 0, z, 3); wall(z === 2 || z === 6 ? "fenster-putz" : "wand-putz", W - 1, z, 1); }
  // Front: Schaufenster links und rechts, Automatik-Tür in der Mitte
  // seit v0.25: großes, cleanes Schaufenster (bodentief), je drei Felder als durchgehende Glasfront
  ["wand-putz", "schaufenster-gross", "schaufenster-gross", "schaufenster-gross", "wand-putz", "tuer-schiebe", "wand-putz", "schaufenster-gross", "schaufenster-gross", "schaufenster-gross", "wand-putz"].forEach((id, x) => {
    wall(id, x, D - 1, 2, FRONT); });   // ohne Markisen, damit die Glasfront frei bleibt
  // Schaufenster-Bereich: 1/4-Wände als Brüstung, dahinter drei Puppen
  [1, 2, 3, 7, 8, 9].forEach((x) => P.push(["wand-viertel-putz", x, 7, 0, 0, 0, 0, [["#F2F0EA", 0], ["#F2F0EA", 0]]]));
  P.push(["puppe-winter", 1, 7, 0, 0]); P.push(["puppe-sommer", 3, 7, 0, 0]); P.push(["puppe-street", 8, 7, 0, 0]);
  // Rückwand: Hosenregale, zwei Umkleiden, Spiegel
  P.push(["kleiderregal", 2, 0, 0, 0]); P.push(["umkleide", 4, 0, 0, 0]); P.push(["standspiegel", 5, 0, 0, 0]); P.push(["umkleide", 6, 0, 0, 0]); P.push(["kleiderregal", 8, 0, 0, 0]);
  // Seiten: Schuhregale links, Hosenregal rechts; Mitte: Kleiderstangen, runde Ständer, Mützentisch; Kasse vorne rechts
  P.push(["schuhregal", 0, 2, 3, 0]); P.push(["schuhregal", 0, 4, 3, 0]); P.push(["kleiderregal", 10, 4, 1, 0]);
  P.push(["kleiderstaender", 3, 3, 0, 0]); P.push(["kleiderstaender", 7, 3, 0, 0]); P.push(["rundstaender", 5, 3, 0, 0]); P.push(["rundstaender", 2, 5, 0, 0]);
  P.push(["accessoires", 5, 5, 0, 0]); P.push(["kasse", 8, 5, 1, 0]); P.push(["pflanze", 0, 6, 0, 0]); P.push(["pflanze", 10, 6, 0, 0]);
  // Satteldach 22,5°: x 0–4 steigt nach Osten, x 5 Firststück (First läuft Nord–Süd), x 6–10 steigt nach Westen; Holzgiebel vorne und hinten
  for (let x = 0; x < W; x++) {
    const s = x <= 5 ? x : W - 1 - x;
    for (let z = 0; z < D; z++) P.push(x === 5 ? ["first-schiefer-22", x, z, 1, 1, s] : ["dach-schiefer-22", x, z, x < 5 ? 1 : 3, 1, s]);
    P.push(["giebel-holz-22", x, 0, 0, 1, s, x === 5 ? 2 : x < 5 ? 0 : 1]); P.push(["giebel-holz-22", x, D - 1, 2, 1, s, x === 5 ? 2 : x < 5 ? 1 : 0]);
  }
  // Vordach über dem Eingang auf zwei Säulen
  [4, 5, 6].forEach((x) => P.push(["dach-flach", x, D, 0, 1])); P.push(["saeule-rund", 4, D, 0, 0]); P.push(["saeule-rund", 6, D, 0, 0]);
  const plot = []; for (let x = -1; x <= W; x++) for (let z = -1; z <= D + 2; z++) plot.push([x, z]);
  return { v: 1, name: "Klamottenladen", parts: P, plot: plot };
}

// Möbelhaus (seit v0.27): 16 × 12 m (etwa doppelt so groß wie die anderen Läden), Flachdach, Glasfront, vier Abteilungen mit Ausstellungsstücken
// und je einer Theke zum Einkaufen. Davor ein Parkplatz mit zwei Ladeplätzen für E-Autos.
function moebelhaus() {
  const P = [], W = 16, D = 12, AUS = "#4A6D7C", IN = "#F2F0EA", wall = (id, x, z, r, out) => P.push([id, x, z, r, 0, 0, 0, [[out || AUS, 0], [IN, 0]]]);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) { P.push([x >= 9 && z <= 4 ? "boden-fliese" : "boden-holz", x, z, 0, 0]); P.push(["dach-flach", x, z, 0, 1]); }
  for (let x = 0; x < W; x++) wall("wand-putz", x, 0, 0);
  for (let z = 0; z < D; z++) { wall(z % 4 === 2 ? "fenster-putz" : "wand-putz", 0, z, 3); wall(z % 4 === 2 ? "fenster-putz" : "wand-putz", W - 1, z, 1); }
  // Front: durchgehende Glasfront (großes Schaufenster), Schiebetür in der Mitte
  for (let x = 0; x < W; x++) wall(x === 0 || x === W - 1 ? "wand-putz" : x === 7 || x === 8 ? "tuer-schiebe" : "schaufenster-gross", x, D - 1, 2, "#2B2E30");
  // Wohnzimmer (vorne links): zwei Couches, Fernseher, Teppich, Tisch mit Stühlen, Lampe
  P.push(["teppich", 2, 8, 0, 0]); P.push(["couch-braun", 2, 9, 2, 0]); P.push(["fernseher", 2, 6, 0, 0]); P.push(["couch-gruen", 5, 8, 1, 0]);
  P.push(["tisch", 4, 6, 0, 0]); P.push(["stuhl", 4, 5, 0, 0]); P.push(["lampe", 1, 10, 0, 0]); P.push(["moebel-tresen-wohnen", 6, 10, 2, 0]);
  // Schlafen & Arbeiten (hinten links): Bett, Schrank, Regal, Schreibtisch mit Stuhl
  P.push(["bett", 1, 1, 0, 0]); P.push(["schrank", 3, 0, 0, 0]); P.push(["regal", 4, 0, 0, 0]); P.push(["schreibtisch", 6, 0, 0, 0]); P.push(["stuhl", 6, 1, 2, 0]);
  P.push(["pflanze", 0, 3, 0, 0]); P.push(["moebel-tresen-schlaf", 6, 3, 0, 0]);
  // Küche & Bad (hinten rechts, Fliesen): Kühlschrank, Waschmaschinen, Badewanne
  P.push(["kuehlschrank", 10, 0, 0, 0]); P.push(["waschmaschine", 11, 0, 0, 0]); P.push(["waschmaschine", 12, 0, 0, 0]); P.push(["badewanne", 14, 1, 0, 0]); P.push(["moebel-tresen-kueche", 11, 3, 0, 0]);
  // Deko (vorne rechts): Pflanzen, Ghettoblaster, Lampen, Teppich
  P.push(["pflanze", 10, 7, 0, 0]); P.push(["pflanze", 14, 7, 0, 0]); P.push(["pflanze", 14, 9, 0, 0]); P.push(["teppich", 12, 8, 0, 0]); P.push(["ghettoblaster", 12, 6, 0, 0]);
  P.push(["lampe", 10, 9, 0, 0]); P.push(["moebel-tresen-deko", 11, 10, 2, 0]);
  // Kasse am Eingang
  P.push(["kasse", 9, 9, 1, 0]);
  // Gehweg und Parkplatz: Buchten je 3 m (weiße Linie an der Westkante), rechts zwei Ladeplätze für E-Autos
  for (let x = 0; x < W; x++) {
    P.push(["boden-platten", x, D, 0, 0]);
    for (let z = D + 1; z <= D + 5; z++) {
      const ev = x >= 13 && z <= D + 3;
      P.push([x === 0 || z === D + 5 ? "boden-asphalt" : ev ? "boden-strom" : (x - 1) % 3 === 0 ? "boden-parkplatz" : "boden-asphalt", x, z, 3, 0]);
    }
  }
  [6, 7, 8, 9].forEach((x) => P.push(["dach-flach", x, D, 0, 1])); P.push(["saeule-eckig", 6, D, 0, 0]); P.push(["saeule-eckig", 9, D, 0, 0]);
  const plot = []; for (let x = -1; x <= W; x++) for (let z = -1; z <= D + 6; z++) plot.push([x, z]);
  return { v: 1, name: "Möbelhaus", parts: P, plot: plot };
}

// Autohaus (seit v0.31.3): Halle 16 × 10 m mit doppelter Raumhöhe (5,6 m, halle: true = obere Wände und Decke bleiben drinnen sichtbar),
// Glasfront vorne über beide Höhen und große Fenster an der Ostseite. Innen zwei Rampen im Schaufenster (Front zum Glas) und zwei Stellplätze
// hinten, Verkaufstresen. Davor ein Vorplatz mit drei Stellplätzen und rechts der Abholplatz an der Straße (Front zur Straße).
// Rampen und Stellplätze sind Anker: Autos aus dem Map-Editor rasten dort ein. Gekaufte Autos stehen auf dem Abholplatz.
function autohaus() {
  const P = [], W = 16, D = 10, AUS = "#475657", IN = "#F2F0EA", wall = (id, x, z, r, l, out) => P.push([id, x, z, r, l, 0, 0, [[out || AUS, 0], [IN, 0]]]);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) { P.push(["boden-fliese", x, z, 0, 0]); P.push(["dach-flach", x, z, 0, 2]); }
  for (let l = 0; l < 2; l++) {
    for (let x = 0; x < W; x++) wall("wand-putz", x, 0, 0, l);
    for (let z = 0; z < D; z++) { wall("wand-putz", 0, z, 3, l); wall(z >= 2 && z <= 8 ? "schaufenster-gross" : "wand-putz", W - 1, z, 1, l, "#2B2E30"); }
    for (let x = 0; x < W; x++) wall(x === 0 || x === W - 1 ? "wand-putz" : l === 0 && (x === 7 || x === 8) ? "tuer-schiebe" : "schaufenster-gross", x, D - 1, 2, l, "#2B2E30");
  }
  // Schaufenster: zwei Rampen, Front zur Glasfront (Süden); hinten zwei Stellplätze quer, dazwischen der Verkaufstresen
  P.push(["auto-rampe", 3, 6, 0, 0]); P.push(["auto-rampe", 12, 6, 0, 0]);
  P.push(["autoplatz", 4, 2, 1, 0]); P.push(["autoplatz", 11, 2, 3, 0]);
  P.push(["kasse", 7, 1, 0, 0]); P.push(["pflanze", 1, 9, 0, 0]); P.push(["pflanze", 14, 9, 0, 0]); P.push(["pflanze", 7, 0, 0, 0]); P.push(["pflanze", 8, 0, 0, 0]);
  // Gehweg, Vorplatz (Platten) mit drei Stellplätzen, rechts Asphalt mit dem Abholplatz (Front zur Straße)
  for (let x = 0; x < W; x++) { P.push(["boden-platten", x, D, 0, 0]); for (let z = D + 1; z <= D + 6; z++) P.push([x >= 11 ? "boden-asphalt" : "boden-platten", x, z, 0, 0]); }
  [2, 5, 8].forEach((x) => P.push(["autoplatz", x, D + 3, 0, 0]));
  P.push(["abholplatz", 13, D + 3, 0, 0]);
  [6, 7, 8, 9].forEach((x) => P.push(["dach-flach", x, D, 0, 1])); P.push(["saeule-eckig", 6, D, 0, 0]); P.push(["saeule-eckig", 9, D, 0, 0]);
  const plot = []; for (let x = -1; x <= W; x++) for (let z = -1; z <= D + 7; z++) plot.push([x, z]);
  return { v: 1, name: "Autohaus", parts: P, plot: plot, halle: true };
}

// Villa Sensei (seit v0.20, Noahs Haus aus dem Haus-Editor, EuroFly_Haus_Villa_Sensei.txt): zwei Etagen mit Balkon, Satteldach, Hecke ums Grundstück.
// Kann gekauft (75.000 €) oder gemietet werden (3.500 € pro echtem Tag), siehe besitz.js
const VILLA = {"v":1,"name":"Villa Sensei","parts":[["boden-holz",0,-1,0,0],["boden-holz",1,-1,0,0],["boden-holz",2,-1,0,0],["boden-holz",3,-1,0,0],["boden-holz",4,-1,0,0],["boden-holz",5,-1,0,0],["boden-holz",5,-2,0,0],["boden-holz",5,-3,0,0],["boden-holz",5,-4,0,0],["boden-holz",5,-5,0,0],["boden-holz",5,-6,0,0],["boden-holz",5,-7,0,0],["boden-holz",4,-7,0,0],["boden-holz",4,-6,0,0],["boden-holz",4,-5,0,0],["boden-holz",4,-4,0,0],["boden-holz",4,-3,0,0],["boden-holz",4,-2,0,0],["boden-holz",3,-2,0,0],["boden-holz",3,-3,0,0],["boden-holz",3,-4,0,0],["boden-holz",3,-5,0,0],["boden-holz",2,-6,0,0],["boden-holz",2,-7,0,0],["boden-holz",3,-7,0,0],["boden-holz",3,-6,0,0],["boden-holz",1,-7,0,0],["boden-holz",1,-6,0,0],["boden-holz",1,-5,0,0],["boden-holz",1,-4,0,0],["boden-holz",2,-4,0,0],["boden-holz",2,-5,0,0],["boden-holz",2,-3,0,0],["boden-holz",1,-3,0,0],["boden-holz",1,-2,0,0],["boden-holz",2,-2,0,0],["boden-holz",0,-2,0,0],["boden-holz",0,-3,0,0],["boden-holz",0,-4,0,0],["boden-holz",0,-5,0,0],["boden-holz",0,-6,0,0],["boden-holz",0,-7,0,0],["boden-holz",-1,-1,0,0],["boden-holz",-1,-2,0,0],["boden-holz",-1,-3,0,0],["boden-holz",-1,-4,0,0],["boden-holz",-2,-4,0,0],["boden-holz",-2,-5,0,0],["boden-holz",-2,-6,0,0],["boden-holz",-2,-7,0,0],["boden-holz",-1,-7,0,0],["boden-holz",-1,-6,0,0],["boden-holz",-1,-5,0,0],["boden-holz",-2,-3,0,0],["boden-holz",-2,-2,0,0],["boden-holz",-2,-1,0,0],["boden-holz",-2,-8,0,0],["boden-holz",-1,-8,0,0],["boden-holz",0,-8,0,0],["boden-holz",1,-8,0,0],["boden-holz",2,-8,0,0],["boden-holz",3,-8,0,0],["boden-holz",4,-8,0,0],["boden-holz",5,-8,0,0],["boden-holz",-2,-9,0,0],["boden-holz",-1,-9,0,0],["boden-holz",0,-9,0,0],["boden-holz",1,-9,0,0],["boden-holz",2,-9,0,0],["boden-holz",3,-9,0,0],["boden-holz",4,-9,0,0],["boden-holz",5,-9,0,0],["wand-putz",-3,-1,1,0],["wand-putz",-3,-3,1,0],["wand-putz",-3,-5,1,0],["wand-putz",-3,-7,1,0],["wand-putz",-3,-9,1,0],["wand-putz",-2,-1,2,0],["wand-putz",-1,-1,2,0],["wand-putz",0,-1,2,0],["wand-putz",1,-1,2,0],["wand-putz",2,-1,2,0],["wand-putz",3,0,0,0],["wand-putz",4,0,0,0],["wand-putz",5,0,0,0],["wand-putz",5,-1,1,0],["wand-putz",5,-3,1,0],["wand-putz",5,-7,1,0],["wand-putz",5,-9,1,0],["wand-putz",5,-9,0,0],["wand-putz",4,-9,0,0],["wand-putz",3,-10,2,0],["wand-putz",2,-9,0,0],["wand-putz",1,-9,0,0],["wand-putz",0,-9,0,0],["wand-putz",-1,-9,0,0],["wand-putz",-2,-9,0,0],["dach-flach",-2,-1,0,1],["dach-flach",-1,-1,0,1],["dach-flach",0,-1,0,1],["dach-flach",1,-1,0,1],["fenster-putz",6,-2,3,0],["fenster-putz",5,-4,1,0],["fenster-putz",6,-6,3,0],["fenster-putz",6,-8,3,0],["fenster-putz",-2,-2,3,0],["fenster-putz",-3,-4,1,0],["fenster-putz",-2,-6,3,0],["fenster-putz",-3,-8,1,0],["dach-flach",-2,-2,0,1],["dach-flach",-1,-2,0,1],["dach-flach",0,-2,0,1],["dach-flach",1,-2,0,1],["dach-flach",1,-9,0,1],["dach-flach",0,-9,0,1],["dach-flach",-1,-9,0,1],["dach-flach",-2,-9,0,1],["dach-flach",-2,-8,0,1],["dach-flach",-2,-7,0,1],["dach-flach",-2,-3,0,1],["dach-flach",-1,-3,0,1],["dach-flach",0,-3,0,1],["dach-flach",1,-3,0,1],["dach-flach",1,-8,0,1],["dach-flach",0,-8,0,1],["dach-flach",-1,-8,0,1],["dach-flach",-1,-7,0,1],["dach-flach",1,-7,0,1],["dach-flach",0,-7,0,1],["wand-putz",1,-1,1,0],["wand-putz",2,-2,3,0],["wand-putz",1,-3,1,0],["wand-putz",1,-5,1,0],["wand-putz",1,-5,0,0],["wand-putz",0,-5,0,0],["wand-putz",-1,-5,0,0],["wand-putz",-2,-5,0,0],["schreibtisch",-2,-3,3,0],["stuhl",-1,-3,3,0],["boden-holz",2,-1,0,1],["boden-holz",3,-1,0,1],["boden-holz",4,-1,0,1],["boden-holz",5,-1,0,1],["boden-holz",2,-2,0,1],["boden-holz",2,-3,0,1],["boden-holz",2,-4,0,1],["boden-holz",2,-5,0,1],["boden-holz",2,-6,0,1],["boden-holz",2,-7,0,1],["boden-holz",2,-8,0,1],["boden-holz",2,-9,0,1],["boden-holz",3,-9,0,1],["boden-holz",3,-8,0,1],["boden-holz",3,-7,0,1],["boden-holz",3,-6,0,1],["boden-holz",3,-4,0,1],["boden-holz",3,-3,0,1],["boden-holz",3,-2,0,1],["boden-holz",4,-2,0,1],["boden-holz",5,-2,0,1],["boden-holz",5,-3,0,1],["boden-holz",5,-4,0,1],["boden-holz",5,-5,0,1],["boden-holz",5,-6,0,1],["boden-holz",5,-8,0,1],["boden-holz",5,-9,0,1],["boden-holz",4,-9,0,1],["boden-holz",4,-8,0,1],["boden-holz",4,-6,0,1],["boden-holz",4,-5,0,1],["boden-holz",4,-4,0,1],["boden-holz",4,-3,0,1],["boden-holz",3,-5,0,1],["schrank",-2,-9,3,0],["pflanze",-2,-5,3,0],["pflanze",-2,-1,3,0],["tuer-ziegel",2,-4,3,0],["tuer-ziegel",5,-5,1,0],["dach-schiefer",-2,0,0,0,2],["dach-schiefer",-1,0,0,0,2],["dach-schiefer",0,0,0,0,2],["dach-schiefer",1,0,0,0,2],["dach-schiefer",2,0,0,0,2],["dach-schiefer",3,0,0,0,2],["dach-schiefer",4,0,0,0,2],["dach-schiefer",5,0,0,0,2],["dach-flach",5,-1,0,1],["dach-flach",2,-1,0,1],["dach-flach",3,-1,0,1],["dach-flach",4,-1,0,1],["dach-flach",5,-2,0,1],["dach-flach",5,-8,0,1],["dach-flach",5,-9,0,1],["dach-flach",4,-9,0,1],["dach-flach",3,-9,0,1],["dach-flach",2,-9,0,1],["dach-flach",2,-8,0,1],["dach-flach",2,-7,0,1],["dach-flach",2,-3,0,1],["dach-flach",2,-2,0,1],["dach-flach",3,-2,0,1],["dach-flach",4,-2,0,1],["dach-flach",4,-8,0,1],["dach-flach",3,-8,0,1],["giebel-putz",6,-1,3,1,0,0],["dach-schiefer",-2,-1,0,1,0],["dach-schiefer",-1,-1,0,1,0],["dach-schiefer",0,-1,0,1,0],["dach-schiefer",1,-1,0,1,0],["dach-schiefer",2,-1,0,1,0],["dach-schiefer",3,-1,0,1,0],["dach-schiefer",4,-1,0,1,0],["dach-schiefer",5,-1,0,1,0],["giebel-putz",5,-2,1,1,1,1],["giebel-putz",6,-8,3,1,1,1],["giebel-putz",6,-9,3,1,0,1],["dach-schiefer",5,-9,2,1,0],["dach-schiefer",4,-9,2,1,0],["dach-schiefer",3,-9,2,1,0],["dach-schiefer",2,-9,2,1,0],["dach-schiefer",1,-9,2,1,0],["dach-schiefer",0,-9,2,1,0],["dach-schiefer",-1,-9,2,1,0],["dach-schiefer",-2,-9,2,1,0],["dach-schiefer",5,-8,2,1,1],["dach-schiefer",4,-8,2,1,1],["dach-schiefer",3,-8,2,1,1],["dach-schiefer",2,-8,2,1,1],["dach-schiefer",1,-8,2,1,1],["dach-schiefer",-1,-8,2,1,1],["dach-schiefer",-2,-8,2,1,1],["dach-schiefer",0,-8,2,1,1],["dach-schiefer",-2,-2,0,1,1],["dach-schiefer",-1,-2,0,1,1],["dach-schiefer",0,-2,0,1,1],["dach-schiefer",1,-2,0,1,1],["dach-schiefer",3,-2,0,1,1],["dach-schiefer",4,-2,0,1,1],["dach-schiefer",5,-2,0,1,1],["dach-schiefer",2,-2,0,1,1],["gelaender",6,-2,0,1],["gelaender",7,-3,3,1],["gelaender",7,-4,3,1],["gelaender",7,-5,3,1],["gelaender",7,-6,3,1],["gelaender",6,-7,1,1],["gelaender",6,-8,2,1],["boden-holz",6,-3,0,1],["boden-holz",6,-4,0,1],["boden-holz",6,-5,0,1],["boden-holz",6,-6,0,1],["boden-holz",6,-7,0,1],["dach-flach",4,-3,0,1],["dach-flach",3,-3,0,1],["dach-flach",3,-7,0,1],["dach-flach",4,-7,0,1],["dach-flach",5,-7,0,1],["dach-flach",5,-3,0,1],["giebel-putz",5,-3,1,1,2,1],["giebel-putz",6,-7,3,1,2,1],["giebel-putz",-3,-3,1,1,2,1],["giebel-putz",-2,-7,3,1,2,1],["giebel-putz",-2,-8,3,1,1,1],["giebel-putz",-3,-2,1,1,1,1],["giebel-putz",-3,-1,1,1,0,1],["giebel-putz",-2,-9,3,1,0,1],["dach-schiefer",-2,-7,2,1,2],["dach-schiefer",-1,-7,2,1,2],["dach-schiefer",0,-7,2,1,2],["dach-schiefer",1,-7,2,1,2],["dach-schiefer",2,-7,2,1,2],["dach-schiefer",3,-7,2,1,2],["dach-schiefer",4,-7,2,1,2],["dach-schiefer",5,-7,2,1,2],["dach-schiefer",-2,-3,0,1,2],["dach-schiefer",-1,-3,0,1,2],["dach-schiefer",0,-3,0,1,2],["dach-schiefer",1,-3,0,1,2],["dach-schiefer",2,-3,0,1,2],["dach-schiefer",3,-3,0,1,2],["dach-schiefer",4,-3,0,1,2],["dach-schiefer",5,-3,0,1,2],["tuer-putz",6,-4,3,1],["fenster-putz",6,-5,3,1],["fenster-putz",6,-6,3,1],["fenster-putz",-3,-4,3,1],["fenster-putz",-3,-5,3,1],["fenster-putz",-3,-6,3,1],["wand-putz",5,-6,0,1],["wand-putz",4,-6,0,1],["wand-putz",3,-7,2,1],["wand-putz",2,-7,2,1],["wand-putz",1,-7,2,1],["wand-putz",0,-6,0,1],["wand-putz",-1,-7,2,1],["wand-putz",-2,-7,2,1],["wand-putz",-2,-4,2,1],["wand-putz",-1,-3,0,1],["wand-putz",0,-3,0,1],["wand-putz",1,-3,0,1],["wand-putz",2,-3,0,1],["wand-putz",3,-3,0,1],["wand-putz",4,-4,2,1],["wand-putz",5,-4,2,1],["boden-holz",-3,-4,0,1],["boden-holz",-3,-5,0,1],["boden-holz",-3,-6,0,1],["boden-holz",-2,-4,0,1],["boden-holz",0,-5,0,1],["boden-holz",-1,-6,0,1],["boden-holz",-2,-6,0,1],["boden-holz",-2,-5,0,1],["boden-holz",-1,-5,0,1],["boden-holz",-1,-4,0,1],["boden-holz",0,-4,0,1],["boden-holz",1,-4,0,1],["boden-holz",1,-5,0,1],["boden-holz",0,-6,0,1],["boden-holz",1,-6,0,1],["wand-putz",-3,-4,2,1],["wand-putz",-3,-7,2,1],["dach-flach",-3,-5,0,2],["dach-flach",-2,-5,0,2],["dach-flach",-1,-5,0,2],["dach-flach",0,-5,0,2],["dach-flach",1,-5,0,2],["dach-flach",2,-5,0,2],["dach-flach",3,-5,0,2],["dach-flach",4,-5,0,2],["dach-flach",5,-5,0,2],["dach-flach",6,-5,0,2],["dach-flach",-3,-4,0,2],["dach-flach",-2,-4,0,2],["dach-flach",-1,-4,0,2],["dach-flach",0,-4,0,2],["dach-flach",1,-4,0,2],["dach-flach",2,-4,0,2],["dach-flach",3,-4,0,2],["dach-flach",4,-4,0,2],["dach-flach",5,-4,0,2],["dach-flach",-3,-6,0,2],["dach-flach",-2,-6,0,2],["dach-flach",-1,-6,0,2],["dach-flach",0,-6,0,2],["dach-flach",1,-6,0,2],["dach-flach",2,-6,0,2],["dach-flach",3,-6,0,2],["dach-flach",4,-6,0,2],["dach-flach",5,-6,0,2],["dach-flach",6,-6,0,2],["dach-flach",6,-4,0,2],["hecke",10,-11,1,0],["hecke",10,-10,1,0],["hecke",10,-9,1,0],["hecke",10,-8,1,0],["hecke",10,-7,1,0],["hecke",10,-3,1,0],["hecke",10,-2,1,0],["hecke",10,-1,1,0],["hecke",10,0,1,0],["hecke",10,1,1,0],["hecke",-4,-15,0,0],["hecke",-3,-15,0,0],["hecke",-2,-15,0,0],["hecke",-1,-15,0,0],["hecke",0,-15,0,0],["hecke",1,-15,0,0],["hecke",2,-15,0,0],["hecke",3,-15,0,0],["hecke",4,-15,0,0],["hecke",5,-15,0,0],["hecke",6,-15,0,0],["hecke",7,-15,0,0],["hecke",8,-15,0,0],["hecke",9,-15,0,0],["hecke",10,-15,0,0],["hecke",10,-15,1,0],["hecke",10,-14,1,0],["hecke",10,-13,1,0],["hecke",10,-12,1,0],["hecke",-4,5,2,0],["hecke",-3,5,2,0],["hecke",-2,5,2,0],["hecke",-1,5,2,0],["hecke",0,5,2,0],["hecke",1,5,2,0],["hecke",2,5,2,0],["hecke",3,5,2,0],["hecke",4,5,2,0],["hecke",5,5,2,0],["hecke",6,5,2,0],["hecke",7,5,2,0],["hecke",8,5,2,0],["hecke",9,5,2,0],["hecke",10,2,1,0],["hecke",10,3,1,0],["hecke",10,4,1,0],["hecke",10,5,1,0],["hecke",10,5,2,0],["hecke",-7,-15,0,0],["hecke",-7,-15,3,0],["hecke",-7,-14,3,0],["hecke",-7,-13,3,0],["hecke",-7,-12,3,0],["hecke",-7,-11,3,0],["hecke",-7,-10,3,0],["hecke",-7,-9,3,0],["hecke",-7,-8,3,0],["hecke",-7,-7,3,0],["hecke",-7,-6,3,0],["hecke",-7,-3,3,0],["hecke",-7,-2,3,0],["hecke",-7,-1,3,0],["hecke",-7,0,3,0],["hecke",-7,1,3,0],["hecke",-7,2,3,0],["hecke",-7,3,3,0],["hecke",-7,4,3,0],["hecke",-7,5,2,0],["hecke",-7,5,3,0],["hecke",-6,-15,0,0],["hecke",-6,5,2,0],["hecke",-5,-15,0,0],["hecke",-5,5,2,0]],"plot":[[-4,-11],[-4,-10],[-4,-9],[-4,-8],[-4,-7],[-4,-6],[-4,-5],[-4,-4],[-4,-3],[-4,-2],[-4,-1],[-4,0],[-4,1],[-3,-11],[-3,-10],[-3,-9],[-3,-8],[-3,-7],[-3,-6],[-3,-5],[-3,-4],[-3,-3],[-3,-2],[-3,-1],[-3,0],[-3,1],[-2,-11],[-2,-10],[-2,-9],[-2,-8],[-2,-7],[-2,-6],[-2,-5],[-2,-4],[-2,-3],[-2,-2],[-2,-1],[-2,0],[-2,1],[-1,-11],[-1,-10],[-1,-9],[-1,-8],[-1,-7],[-1,-6],[-1,-5],[-1,-4],[-1,-3],[-1,-2],[-1,-1],[-1,0],[-1,1],[0,-11],[0,-10],[0,-9],[0,-8],[0,-7],[0,-6],[0,-5],[0,-4],[0,-3],[0,-2],[0,-1],[0,0],[0,1],[1,-11],[1,-10],[1,-9],[1,-8],[1,-7],[1,-6],[1,-5],[1,-4],[1,-3],[1,-2],[1,-1],[1,0],[1,1],[2,-11],[2,-10],[2,-9],[2,-8],[2,-7],[2,-6],[2,-5],[2,-4],[2,-3],[2,-2],[2,-1],[2,0],[2,1],[3,-11],[3,-10],[3,-9],[3,-8],[3,-7],[3,-6],[3,-5],[3,-4],[3,-3],[3,-2],[3,-1],[3,0],[3,1],[4,-11],[4,-10],[4,-9],[4,-8],[4,-7],[4,-6],[4,-5],[4,-4],[4,-3],[4,-2],[4,-1],[4,0],[4,1],[5,-11],[5,-10],[5,-9],[5,-8],[5,-7],[5,-6],[5,-5],[5,-4],[5,-3],[5,-2],[5,-1],[5,0],[5,1],[6,-11],[6,-10],[6,-9],[6,-8],[6,-7],[6,-6],[6,-5],[6,-4],[6,-3],[6,-2],[6,-1],[6,0],[6,1],[7,-11],[7,-10],[7,-9],[7,-8],[7,-7],[7,-6],[7,-5],[7,-4],[7,-3],[7,-2],[7,-1],[7,0],[7,1],[8,-11],[8,-10],[9,-11],[9,-10],[8,-9],[8,-8],[8,-7],[8,-6],[8,-5],[8,-4],[8,-3],[8,-2],[8,-1],[8,0],[8,1],[9,-9],[9,-8],[9,-7],[9,-6],[9,-5],[9,-4],[9,-3],[9,-2],[9,-1],[9,0],[9,1],[10,-11],[10,-10],[10,-9],[10,-8],[10,-7],[10,-6],[10,-5],[10,-4],[10,-3],[10,-2],[10,-1],[10,0],[10,1],[-4,-15],[-4,-14],[-4,-13],[-4,-12],[-3,-15],[-3,-14],[-3,-13],[-3,-12],[-2,-15],[-2,-14],[-2,-13],[-2,-12],[-1,-15],[-1,-14],[-1,-13],[-1,-12],[0,-15],[0,-14],[0,-13],[0,-12],[1,-15],[1,-14],[1,-13],[1,-12],[2,-15],[2,-14],[2,-13],[2,-12],[3,-15],[3,-14],[3,-13],[3,-12],[4,-15],[4,-14],[4,-13],[4,-12],[5,-15],[5,-14],[5,-13],[5,-12],[6,-15],[6,-14],[6,-13],[6,-12],[7,-15],[7,-14],[7,-13],[7,-12],[8,-15],[8,-14],[8,-13],[8,-12],[9,-15],[9,-14],[9,-13],[9,-12],[10,-15],[10,-14],[10,-13],[10,-12],[-4,2],[-4,3],[-4,4],[-4,5],[-3,2],[-3,3],[-3,4],[-3,5],[-2,2],[-2,3],[-2,4],[-2,5],[-1,2],[-1,3],[-1,4],[-1,5],[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,2],[2,3],[2,4],[2,5],[3,2],[3,3],[3,4],[3,5],[4,2],[4,3],[4,4],[4,5],[5,2],[5,3],[5,4],[5,5],[6,2],[6,3],[6,4],[6,5],[7,2],[7,3],[7,4],[7,5],[8,2],[8,3],[8,4],[8,5],[9,2],[9,3],[9,4],[9,5],[10,2],[10,3],[10,4],[10,5],[-7,-15],[-7,-14],[-7,-13],[-7,-12],[-7,-11],[-7,-10],[-7,-9],[-7,-8],[-7,-7],[-7,-6],[-7,-5],[-7,-4],[-7,-3],[-7,-2],[-7,-1],[-7,0],[-7,1],[-7,2],[-7,3],[-7,4],[-7,5],[-6,-15],[-6,-14],[-6,-13],[-6,-12],[-6,-11],[-6,-10],[-6,-9],[-6,-8],[-6,-7],[-6,-6],[-6,-5],[-6,-4],[-6,-3],[-6,-2],[-6,-1],[-6,0],[-6,1],[-6,2],[-6,3],[-6,4],[-6,5],[-5,-15],[-5,-14],[-5,-13],[-5,-12],[-5,-11],[-5,-10],[-5,-9],[-5,-8],[-5,-7],[-5,-6],[-5,-5],[-5,-4],[-5,-3],[-5,-2],[-5,-1],[-5,0],[-5,1],[-5,2],[-5,3],[-5,4],[-5,5]]};

export const HOUSES = {
  starter: { n: L2("Starterhaus", "Starter house"), d: { v: 1, name: "Starterhaus", parts: STARTER.parts, plot: STARTER.plot } },
  supermarkt: { n: L2("Supermarkt", "Supermarket"), d: supermarkt(), laden: true },   // laden: im Map-Editor unter „Läden“ (seit v0.25)
  villa: { n: L2("Villa Sensei", "Villa Sensei"), d: VILLA, preis: 75000, miete: 3500 },   // preis/miete: kaufbar (seit v0.20)
  klamotten: { n: L2("Klamottenladen", "Clothes shop"), d: klamottenladen(), laden: true },   // seit v0.21.1
  moebelhaus: { n: L2("Möbelhaus", "Furniture store"), d: moebelhaus(), laden: true },   // seit v0.27
  autohaus: { n: L2("Autohaus", "Car dealership"), d: autohaus(), laden: true }   // seit v0.31.3
};
// Hausdaten zu einem Map-Eintrag
export function houseDef(e) { if (e.d) return e.d; const h = HOUSES[e.k]; return h ? h.d : { v: 1, name: "?", parts: [] }; }
