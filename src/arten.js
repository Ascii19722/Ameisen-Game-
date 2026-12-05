'use strict';

// Ameisen-Arten. Jede Art kann eigene Bilder (PNG) bekommen, siehe src/bilder.js und bilder/LIESMICH.txt.
// Hat eine Art (noch) keine Bilder, wird die eingebaute Pixel-Ameise in den Ersatzfarben gezeichnet.
//
// Neue Art = neuer Eintrag. Felder:
//   name     Anzeigename
//   kurz     Mehrzahl für die Anzeige oben links (z. B. 'Feuerameisen')
//   woerter  Suchwörter: Kommt eins davon im Datei- oder Ordnernamen vor, gehört das Bild zu dieser Art
//   groesse  Größe im Vergleich zur Waldameise (1 = gleich groß)
//   farben   Ersatzfarben für die eingebaute Ameise (front = Kopf+Brust, body = Hinterleib, leg = Beine)
//   form     Ersatzform (z. B. gW = Hinterleib-Breite, gL = Hinterleib-Länge), siehe CASTES in sprites.js
//   bild     Wie die eigenen Bilder liegen (Werte findest du im Bilder-Prüfer mit den Reglern):
//              breite  so viele Welt-Pixel ist ein Bild der Arbeiterin breit (ganzes Bild inkl. Rand)
//              boden   wo die Füße stehen, als Anteil der Bildhöhe von oben (1 = ganz unten)
//              schaut  'rechts' oder 'links' – in welche Richtung die Ameise auf dem Bild läuft
//              maul    wo getragenes Futter sitzt, [Anteil der Breite, Anteil der Höhe]
//              kasten  eigene Werte je Sorte, z. B. { queen: { breite: 12 } }
//   lebensraum  Welt, in der die Kolonie wohnt (siehe src/lebensraeume.js)
//   nest     wie die Art ihr Nest gräbt (ändert Werte aus BASIS_PLAN in world.js)
//   huegel   'erde' = Hügel aus Erdkrümeln (sonst Kiefernnadeln wie bei der Waldameise)
//   info     kurzer Text (für später: Infotafel in der Open World)
const ARTEN = {
  waldameise: {
    name: 'Rote Waldameise',
    kurz: 'Waldameisen',
    woerter: ['waldameise', 'formica', 'rufa', 'woodant'],
    groesse: 1,
    lebensraum: 'wald',
    // Bilder aus Claude Design (Artefakt „Ameisen: Rote Waldameise“), Ordner bilder/Waldameise.
    // Alle Sorten: 4/15 Welt-Pixel pro Bild-Pixel, damit die Größen zueinander passen (Bilder 21, 14 bzw. 25 Pixel breit).
    // So groß, dass eine Arbeiterin in einen Gang passt (vorher 0,4 – da waren sie breiter als die Gänge).
    bild: {
      breite: 5.6, boden: 1, schaut: 'rechts', maul: [0.74, 0.62],
      kasten: {
        soldier: { breite: 5.6, maul: [0.79, 0.61] },
        nurse: { breite: 3.73, maul: [0.82, 0.7] },
        queen: { breite: 6.67, maul: [0.74, 0.6] },
      },
    },
    info: 'Baut Hügel aus Kiefernnadeln, lebt in großen Kolonien im Wald.',
  },
  feuerameise: {
    name: 'Feuerameise',
    kurz: 'Feuerameisen',
    woerter: ['feuerameise', 'feuer', 'fireant', 'fire', 'solenopsis', 'invicta'],
    groesse: 0.75,
    huegel: 'erde',   // Hügel aus Erdkrümeln statt Kiefernnadeln
    farben: { front: [178, 86, 40], frontShine: [222, 136, 84], body: [92, 36, 22], shine: [150, 80, 56], leg: [130, 60, 34], far: [166, 96, 64] },
    lebensraum: 'wiese',
    // Nest wie in echt: großer Erdhügel, viele kleine Kammern dicht beieinander, lange flache Gänge
    // knapp unter der Erde sternförmig nach außen (Futtersuche), Königin nicht tief.
    nest: { queenDepth: [55, 70], room: [22, 11], royalRoom: [34, 16], chamberGap: 25, ast: [70, 170], astMaxTiefe: 75,
      astDichte: 1.6, stubDichte: 2, wiggle: 0.5, gang: 0.85, huegel: 1 / 3, kammerChance: 0.7, spread: 14, maxTiefe: 130, astTief: 0.05 },
    // Bilder aus Claude Design (Artefakte „Ameisen: Feuerameise“ + „Ameisenspiel Sprites“), Ordner bilder/Feuerameise.
    // 4/15 Welt-Pixel pro Bild-Pixel wie bei der Waldameise.
    bild: {
      breite: 4.0, boden: 1, schaut: 'rechts', maul: [0.9, 0.55],
      kasten: { soldier: { breite: 3.73 }, nurse: { breite: 3.47 }, queen: { breite: 4.53 } },
    },
    info: 'Klein, rotbraun, sticht schmerzhaft. Baut Erdhügel ohne Nadeln.',
  },
  honigameise: {
    name: 'Honigameise',
    kurz: 'Honigameisen',
    woerter: ['honigameise', 'honig', 'honeypot', 'honey', 'myrmecocystus'],
    honigtoepfe: true,   // Speicher-Ameisen hängen an der Kammerdecke (honigtoepfe.js)
    groesse: 0.95,
    huegel: 'erde',
    farben: { front: [196, 138, 70], frontShine: [232, 186, 118], body: [214, 150, 40], shine: [250, 214, 120], leg: [150, 100, 52], far: [186, 140, 90] },
    form: { gW: 1.05 },
    lebensraum: 'wueste',
    // Nest wie in echt: kein Hügel, nur ein Sandring; ein langer, fast senkrechter Schacht geht sehr tief.
    // Kurze Seitengänge führen zu kleinen Kammern wie Etagen. Ganz unten (kühl) hängen die Honigtöpfe.
    nest: { queenDepth: [95, 110], room: [28, 15], royalRoom: [36, 18], chamberGap: 30, ast: [14, 32], astTief: 0,
      astDichte: 1.3, kammerChance: 0.95, tiefgang: 300, wiggle: 0.2, down: 0.06, gang: 0.85, huegel: 1 / 14, groesse: 0.8 },
    // Bilder aus „Ameisen: Honigtopfameise“ + „Ameisenspiel Sprites“, Ordner bilder/Honigameise
    bild: {
      breite: 4.0, boden: 1, schaut: 'rechts', maul: [0.9, 0.55],
      kasten: { soldier: { breite: 3.47 }, nurse: { breite: 2.93 }, queen: { breite: 4.8 } },
    },
    info: 'Manche Arbeiterinnen speichern Honig im Hinterleib und werden zu lebenden Vorratsfässern.',
  },
  bullet: {
    name: 'Bullet-Ameise (Paraponera)',
    kurz: 'Bullet-Ameisen',
    woerter: ['bulletameise', 'bullet', 'paraponera', 'clavata', 'riesenameise', 'patronenameise'],
    groesse: 1.8,
    huegel: 'erde',
    farben: { front: [74, 34, 22], frontShine: [128, 74, 52], body: [44, 22, 16], shine: [104, 66, 50], leg: [70, 36, 24], far: [112, 72, 54] },
    lebensraum: 'regenwald',
    // Nest wie in echt: am Fuß eines Urwaldriesen zwischen den Brettwurzeln, kleine Kolonie,
    // wenige große Kammern, flach, breite Gänge (die Ameisen sind riesig), fast kein Hügel.
    nest: { queenDepth: [38, 50], room: [38, 17], royalRoom: [50, 22], chamberGap: 46, ast: [25, 60], astTief: 0.05,
      astMaxTiefe: 80, astDichte: 0.5, kammerChance: 0.85, groesse: 0.35, gang: 1.35, huegel: 1 / 20, spread: 22, maxTiefe: 95 },
    // Bilder aus „Ameisen: Bullet Ant“ + „Ameisenspiel Sprites“, Ordner bilder/Bullet. Die Bilder sind sehr fein
    // gezeichnet (doppelt so viele Pixel), darum nur 0,15 Welt-Pixel pro Bild-Pixel – sonst passen sie nicht in die Gänge.
    bild: {
      breite: 6.3, boden: 1, schaut: 'rechts', maul: [0.92, 0.6],
      kasten: { soldier: { breite: 7.05 }, nurse: { breite: 4.8 }, queen: { breite: 6.9 } },
    },
    info: 'Riesig, schwarzrot, hat den schmerzhaftesten Stich aller Insekten.',
  },
};

// Sorten (Kasten) in einer Kolonie. Schlüssel = Name im Spiel, woerter = Suchwörter in Dateinamen.
// Reihenfolge zählt: „jungkoenigin“ muss vor „koenigin“ geprüft werden.
const KASTEN = {
  princess: { name: 'Junge Königin', woerter: ['jungkoenigin', 'prinzessin', 'princess', 'gefluegelt', 'winged', 'alate', 'gyne'] },
  queen: { name: 'Königin', woerter: ['koenigin', 'queen', 'regina'] },
  male: { name: 'Männchen', woerter: ['maennchen', 'drohne', 'drone', 'male'] },
  soldier: { name: 'Soldatin', woerter: ['soldatin', 'soldat', 'soldier', 'major', 'krieger', 'waechter'] },
  nurse: { name: 'Pflegerin', woerter: ['pflegerin', 'amme', 'nurse', 'brutpflege'] },
  worker: { name: 'Arbeiterin', woerter: ['arbeiterin', 'arbeiter', 'worker', 'minor', 'sammlerin'] },
};

// Ansichten
const ANSICHTEN = {
  seite: { name: 'von der Seite', woerter: ['seite', 'seitlich', 'seitenansicht', 'side', 'profil', 'profile'] },
  oben: { name: 'von oben', woerter: ['oben', 'draufsicht', 'aufsicht', 'top', 'topdown', 'vonoben'] },
};

// Animationen und wann das Spiel sie zeigt
const ANIMATIONEN = {
  laufen: { name: 'Laufen', woerter: ['laufen', 'lauf', 'gehen', 'walk', 'walking', 'run', 'rennen', 'krabbeln', 'move'] },
  stehen: { name: 'Stehen / Ruhe', woerter: ['stehen', 'steht', 'idle', 'ruhe', 'ruhen', 'still', 'stand', 'warten'] },
  graben: { name: 'Graben', woerter: ['graben', 'dig', 'digging', 'buddeln'] },
  tragen: { name: 'Tragen', woerter: ['tragen', 'traegt', 'carry', 'carrying'] },
  kaempfen: { name: 'Kämpfen', woerter: ['kaempfen', 'kampf', 'angriff', 'angreifen', 'attack', 'fight', 'beissen', 'bite', 'stechen', 'sting'] },
  fressen: { name: 'Fressen', woerter: ['fressen', 'essen', 'eat', 'feed', 'fuettern'] },
  tot: { name: 'Tot', woerter: ['tot', 'dead', 'death', 'sterben', 'leiche'] },
  fliegen: { name: 'Fliegen', woerter: ['fliegen', 'flug', 'abflug', 'fly', 'flying', 'flight'] },
  abwerfen: { name: 'Flügel abwerfen', woerter: ['abwerfen', 'dealate'] },
  // Laufen in anderer Lage (aus dem Artefakt „Ameisen: Rote Waldameise“): bergauf, an der Wand, an der Decke
  hang30: { name: 'Laufen bergauf 30°', woerter: ['hang30'] },
  hang45: { name: 'Laufen bergauf 45°', woerter: ['hang45'] },
  wandhoch: { name: 'Laufen Wand hoch', woerter: ['wandhoch'] },
  wandrunter: { name: 'Laufen Wand runter', woerter: ['wandrunter'] },
  decke: { name: 'Laufen an der Decke', woerter: ['decke'] },
};
