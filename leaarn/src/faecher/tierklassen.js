// ===== faecher/tierklassen.js · Biologie „Tierklassen-Sortierer“ (seit v0.22) =====
// 10 Tiere, je in eine von 5 Wirbeltierklassen sortieren (Tasten 1–5). Nach jeder Antwort eine kurze Erklärung.
// Leicht: bekannte Tiere mit Merkmal-Hinweis. Mittel: nur der Name, auch Wal, Fledermaus, Pinguin. Schwer: Grenzfälle wie Schnabeltier, Blindschleiche, Axolotl.
import { L2 } from "le/core.js";
import { shuffle } from "le/faecher/werkzeug.js";
import { stufen, minispiel, mcSpiel } from "le/faecher/spiele.js";

const KL = [L2("Säugetier", "Mammal"), L2("Vogel", "Bird"), L2("Fisch", "Fish"), L2("Reptil", "Reptile"), L2("Amphibie", "Amphibian")];
// [Stufe, Klasse 0–4, Name de, Name en, Hinweis de, Hinweis en, Erklärung de, Erklärung en]
const T = [
  [0, 0, "Hund", "Dog", "hat Fell, Welpen trinken Milch", "has fur, puppies drink milk", "Fell und Milch für die Jungen: typisch Säugetier.", "Fur and milk for the young: typical mammal."],
  [0, 0, "Kuh", "Cow", "hat Fell, gibt Milch für ihr Kalb", "has fur, gives milk to its calf", "Kühe säugen ihre Kälber, also Säugetier.", "Cows suckle their calves, so: mammal."],
  [0, 0, "Pferd", "Horse", "hat Fell, das Fohlen wird lebend geboren", "has fur, the foal is born alive", "Lebend geboren und gesäugt: Säugetier.", "Born alive and suckled: mammal."],
  [0, 0, "Eichhörnchen", "Squirrel", "hat Fell und einen buschigen Schwanz", "has fur and a bushy tail", "Fell ist ein sicheres Zeichen für ein Säugetier.", "Fur is a sure sign of a mammal."],
  [0, 0, "Elefant", "Elephant", "hat Haut mit Haaren, das Junge trinkt Milch", "skin with hair, the calf drinks milk", "Auch Elefanten säugen ihre Jungen: Säugetier.", "Elephants suckle their young too: mammal."],
  [0, 1, "Amsel", "Blackbird", "hat Federn und legt Eier ins Nest", "has feathers, lays eggs in a nest", "Federn hat nur eine Tierklasse: die Vögel.", "Only one class has feathers: birds."],
  [0, 1, "Adler", "Eagle", "hat Federn, Schnabel und Flügel", "has feathers, a beak and wings", "Federn und Schnabel: Vogel.", "Feathers and a beak: bird."],
  [0, 1, "Huhn", "Chicken", "hat Federn und legt Eier mit harter Schale", "has feathers, lays hard-shelled eggs", "Auch wenn es kaum fliegt: Federn machen es zum Vogel.", "Even if it hardly flies: feathers make it a bird."],
  [0, 1, "Papagei", "Parrot", "hat bunte Federn und einen krummen Schnabel", "has colourful feathers and a curved beak", "Federn und Schnabel: Vogel.", "Feathers and a beak: bird."],
  [0, 2, "Forelle", "Trout", "hat Schuppen und atmet mit Kiemen", "has scales and breathes with gills", "Kiemen und Flossen: Fisch.", "Gills and fins: fish."],
  [0, 2, "Goldfisch", "Goldfish", "lebt im Wasser, hat Flossen und Kiemen", "lives in water, has fins and gills", "Kiemen ein Leben lang: Fisch.", "Gills all its life: fish."],
  [0, 2, "Hai", "Shark", "hat Flossen und atmet mit Kiemen", "has fins and breathes with gills", "Haie atmen mit Kiemen, also Fisch.", "Sharks breathe with gills, so: fish."],
  [0, 2, "Lachs", "Salmon", "hat Schuppen, Flossen und Kiemen", "has scales, fins and gills", "Schuppen, Flossen, Kiemen: Fisch.", "Scales, fins, gills: fish."],
  [0, 3, "Eidechse", "Lizard", "hat trockene Schuppenhaut und legt Eier an Land", "dry scaly skin, lays eggs on land", "Trockene Schuppenhaut: Reptil.", "Dry scaly skin: reptile."],
  [0, 3, "Krokodil", "Crocodile", "hat Hornschuppen und legt Eier an Land", "has horny scales, lays eggs on land", "Krokodile sind Reptilien, auch wenn sie oft im Wasser sind.", "Crocodiles are reptiles, even though they are often in water."],
  [0, 3, "Schildkröte", "Tortoise", "hat einen Panzer und legt Eier in den Sand", "has a shell, lays eggs in sand", "Panzer und Eier an Land: Reptil.", "Shell and eggs on land: reptile."],
  [0, 3, "Schlange", "Snake", "hat keine Beine, aber trockene Schuppen", "has no legs but dry scales", "Schlangen sind Reptilien mit Schuppenhaut.", "Snakes are reptiles with scaly skin."],
  [0, 4, "Frosch", "Frog", "hat feuchte Haut, die Larve heißt Kaulquappe", "moist skin, the larva is a tadpole", "Kaulquappe im Wasser, Frosch an Land: Amphibie.", "Tadpole in water, frog on land: amphibian."],
  [0, 4, "Kröte", "Toad", "hat feuchte, warzige Haut und laicht im Teich", "moist warty skin, spawns in ponds", "Laich im Wasser, feuchte Haut: Amphibie.", "Spawn in water, moist skin: amphibian."],
  [0, 4, "Feuersalamander", "Fire salamander", "hat feuchte Haut und gelbe Flecken", "moist skin with yellow spots", "Salamander haben feuchte, schuppenlose Haut: Amphibie.", "Salamanders have moist skin without scales: amphibian."],
  [1, 0, "Wal", "Whale", "", "", "Wale atmen mit Lungen und säugen ihre Jungen: Säugetier, kein Fisch.", "Whales breathe with lungs and suckle their young: mammal, not fish."],
  [1, 0, "Delfin", "Dolphin", "", "", "Delfine kommen zum Atmen an die Oberfläche und säugen: Säugetier.", "Dolphins surface to breathe and suckle: mammal."],
  [1, 0, "Fledermaus", "Bat", "", "", "Sie fliegt, hat aber Fell und säugt: Säugetier.", "It flies but has fur and suckles: mammal."],
  [1, 0, "Seehund", "Seal", "", "", "Seehunde haben Fell und säugen ihre Jungen: Säugetier.", "Seals have fur and suckle their young: mammal."],
  [1, 0, "Igel", "Hedgehog", "", "", "Die Stacheln sind umgebaute Haare: Säugetier.", "The spines are changed hairs: mammal."],
  [1, 0, "Maulwurf", "Mole", "", "", "Maulwürfe haben Fell und säugen: Säugetier.", "Moles have fur and suckle: mammal."],
  [1, 1, "Pinguin", "Penguin", "", "", "Pinguine können nicht fliegen, haben aber Federn: Vogel.", "Penguins can't fly but have feathers: bird."],
  [1, 1, "Strauß", "Ostrich", "", "", "Der größte Vogel der Welt kann nicht fliegen, hat aber Federn.", "The world's biggest bird can't fly but has feathers."],
  [1, 1, "Kolibri", "Hummingbird", "", "", "Winzig klein, aber mit Federn und Schnabel: Vogel.", "Tiny, but with feathers and a beak: bird."],
  [1, 1, "Eule", "Owl", "", "", "Eulen haben Federn und legen Eier: Vogel.", "Owls have feathers and lay eggs: bird."],
  [1, 1, "Ente", "Duck", "", "", "Schwimmt, hat aber Federn: Vogel.", "Swims, but has feathers: bird."],
  [1, 2, "Seepferdchen", "Seahorse", "", "", "Sieht nicht so aus, hat aber Kiemen und Flossen: Fisch.", "Doesn't look like it, but has gills and fins: fish."],
  [1, 2, "Aal", "Eel", "", "", "Aale sehen aus wie Schlangen, atmen aber mit Kiemen: Fisch.", "Eels look like snakes but breathe with gills: fish."],
  [1, 2, "Rochen", "Ray", "", "", "Rochen sind flache Verwandte der Haie: Fisch.", "Rays are flat relatives of sharks: fish."],
  [1, 2, "Hering", "Herring", "", "", "Kiemen, Schuppen, Flossen: Fisch.", "Gills, scales, fins: fish."],
  [1, 3, "Chamäleon", "Chameleon", "", "", "Chamäleons haben trockene Schuppenhaut: Reptil.", "Chameleons have dry scaly skin: reptile."],
  [1, 3, "Leguan", "Iguana", "", "", "Leguane sind Echsen und damit Reptilien.", "Iguanas are lizards and so reptiles."],
  [1, 3, "Ringelnatter", "Grass snake", "", "", "Eine heimische Schlange: Reptil.", "A native snake: reptile."],
  [1, 3, "Meeresschildkröte", "Sea turtle", "", "", "Lebt im Meer, legt ihre Eier aber an Land: Reptil.", "Lives in the sea but lays its eggs on land: reptile."],
  [1, 4, "Laubfrosch", "Tree frog", "", "", "Auch auf Bäumen: Frösche sind Amphibien.", "Even in trees: frogs are amphibians."],
  [1, 4, "Bergmolch", "Alpine newt", "", "", "Molche legen Eier ins Wasser und haben feuchte Haut: Amphibie.", "Newts lay eggs in water and have moist skin: amphibian."],
  [1, 4, "Unke", "Fire-bellied toad", "", "", "Unken sind kleine Kröten: Amphibie.", "Fire-bellied toads are small toads: amphibian."],
  [2, 0, "Schnabeltier", "Platypus", "", "", "Es legt Eier, säugt aber seine Jungen und hat Fell: Säugetier.", "It lays eggs but suckles its young and has fur: mammal."],
  [2, 0, "Seekuh", "Manatee", "", "", "Seekühe atmen mit Lungen und säugen: Säugetier.", "Manatees breathe with lungs and suckle: mammal."],
  [2, 0, "Schuppentier", "Pangolin", "", "", "Trotz Schuppen säugt es seine Jungen: Säugetier.", "Despite its scales it suckles its young: mammal."],
  [2, 0, "Gürteltier", "Armadillo", "", "", "Der Panzer täuscht: Gürteltiere säugen ihre Jungen.", "The armour fools you: armadillos suckle their young."],
  [2, 0, "Ameisenigel", "Echidna", "", "", "Legt Eier wie das Schnabeltier und säugt: Säugetier.", "Lays eggs like the platypus and suckles: mammal."],
  [2, 1, "Kiwi", "Kiwi", "", "", "Die Federn sehen aus wie Haare, trotzdem ein Vogel.", "Its feathers look like hair, but it's a bird."],
  [2, 1, "Kaiserpinguin", "Emperor penguin", "", "", "Taucht wie ein Fisch, hat aber Federn: Vogel.", "Dives like a fish but has feathers: bird."],
  [2, 2, "Lungenfisch", "Lungfish", "", "", "Er kann Luft atmen, hat aber Kiemen und Flossen: Fisch.", "It can breathe air but has gills and fins: fish."],
  [2, 2, "Fliegender Fisch", "Flying fish", "", "", "Er gleitet über das Wasser, bleibt aber ein Fisch mit Kiemen.", "It glides over the water but is still a fish with gills."],
  [2, 2, "Schlammspringer", "Mudskipper", "", "", "Er hüpft an Land, ist aber ein Fisch mit Kiemen.", "It hops on land but is a fish with gills."],
  [2, 2, "Muräne", "Moray eel", "", "", "Schlangenförmig, aber mit Kiemen: Fisch.", "Snake-shaped, but with gills: fish."],
  [2, 3, "Blindschleiche", "Slow worm", "", "", "Sieht aus wie eine Schlange, ist eine Echse ohne Beine: Reptil.", "Looks like a snake, is a legless lizard: reptile."],
  [2, 3, "Gecko", "Gecko", "", "", "Geckos sind Echsen mit Schuppenhaut: Reptil.", "Geckos are lizards with scaly skin: reptile."],
  [2, 3, "Komodowaran", "Komodo dragon", "", "", "Die größte Echse der Welt: Reptil.", "The world's largest lizard: reptile."],
  [2, 3, "Alligator", "Alligator", "", "", "Wie Krokodile: Reptil mit Hornschuppen.", "Like crocodiles: a reptile with horny scales."],
  [2, 4, "Axolotl", "Axolotl", "", "", "Ein Schwanzlurch, der im Wasser bleibt und Kiemen behält: Amphibie.", "A salamander that stays in water and keeps its gills: amphibian."],
  [2, 4, "Grottenolm", "Olm", "", "", "Lebt in Höhlen im Wasser, ist aber ein Schwanzlurch: Amphibie.", "Lives in cave water but is a salamander: amphibian."],
  [2, 4, "Blindwühle", "Caecilian", "", "", "Sieht aus wie ein Wurm, ist aber eine Amphibie ohne Beine.", "Looks like a worm but is a legless amphibian."],
  [2, 4, "Kammmolch", "Great crested newt", "", "", "Molche sind Amphibien mit feuchter Haut.", "Newts are amphibians with moist skin."]
];

export const TIERKLASSEN = minispiel({
  id: "tierklassen", name: L2("Tierklassen-Sortierer", "Animal class sorter"),
  spiel: mcSpiel(L2("Zu welcher Tierklasse gehört …", "Which animal class is …"), "le-tk"),
  info: L2("10 Tiere in Säugetier, Vogel, Fisch, Reptil oder Amphibie sortieren.", "Sort 10 animals into mammal, bird, fish, reptile or amphibian."),
  regeln: L2("Dir werden 10 Tiere gezeigt. Sortiere jedes in eine der 5 Wirbeltierklassen (Tasten 1–5). Nach jeder Antwort erfährst du, woran man die Klasse erkennt. Jede richtige Antwort bringt 1 Punkt.",
    "You see 10 animals. Sort each into one of the 5 vertebrate classes (keys 1–5). After each answer you learn how to recognise the class. Each correct answer is 1 point."),
  stufen: stufen(L2("Bekannte Tiere mit Hinweis auf ein Merkmal", "Well-known animals with a hint"), L2("Nur der Name, auch Wal, Fledermaus und Pinguin", "Name only, including whale, bat and penguin"), L2("Knifflige Tiere wie Schnabeltier, Blindschleiche und Axolotl", "Tricky ones like platypus, slow worm and axolotl")),
  erzeugen(R, opt) {
    const lv = (opt && opt.lvl) | 0, pool = T.filter((x) => x[0] === lv), k = shuffle(pool, R).slice(0, 10);
    return [{ art: "spiel", fragen: k.map((x) => ({ text: L2(x[2], x[3]), sub: x[4] ? L2(x[4], x[5]) : null, optionen: KL, richtig: x[1], erkl: L2(x[6], x[7]) })) }];
  }
});
