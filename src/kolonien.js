'use strict';

// Mehrere Kolonien in einer Welt.
// Der Boden (world.cells, Oberfläche, Schichten) gehört allen. Jede Kolonie hat aber ihr eigenes Nest
// (Grabstellen, Kammern, Eingänge), ihre Ameisen, ihre Vorräte und ihre Feinde.
// Der übrige Code kennt nur EINE Kolonie (`colony`, `ants`, `world.royal` …). Darum wird vor jeder
// Arbeit die Kolonie „eingewechselt“: kolonieWechseln(k) tauscht diese Werte gegen die von k aus.

// Diese Felder von `world` gehören zum Nest einer Kolonie
const NEST_FELDER = ['tips', 'chambers', 'pts', 'branchStarts', 'royal', 'entranceX', 'entrances', 'dug', 'moves', 'xMin', 'xMax'];

// Welche Kolonien es in einer neuen Welt gibt und wo (Anteil der Weltbreite von links)
// Von nass nach trocken: Regenwald – Wald – Wiese – Wüste (jede Art in ihrem Lebensraum, siehe lebensraeume.js)
const WELT_PLAN = [
  { art: 'bullet', lage: 0.125 },
  { art: 'waldameise', lage: 0.375 },
  { art: 'feuerameise', lage: 0.625 },
  { art: 'honigameise', lage: 0.875 },
];

const kolonien = [];
let aktiveKolonie = null;

function kolonieWechseln(k) {
  if (aktiveKolonie === k) return;
  if (aktiveKolonie) {
    for (const f of NEST_FELDER) aktiveKolonie.nest[f] = world[f];
    aktiveKolonie.enemyTimer = enemyTimer;
  }
  aktiveKolonie = k;
  for (const f of NEST_FELDER) world[f] = k.nest[f];
  PLAN = k.plan || BASIS_PLAN;
  colony = k.colony;
  ants = k.ants;
  enemies = k.enemies;
  enemyTimer = k.enemyTimer;
}

// Etwas für jede Kolonie tun (danach ist wieder die vorherige dran)
function fuerJedeKolonie(fn) {
  if (!kolonien.length) { fn(null); return; }   // z. B. im Bau-Editor: nur die eine Kolonie von früher
  const vorher = aktiveKolonie;
  for (const k of kolonien) { kolonieWechseln(k); fn(k); }
  if (vorher) kolonieWechseln(vorher);
}

// Leere Kolonie anlegen und einwechseln; Gebiet von xMin bis xMax, Eingang bei ex
function kolonieAnlegen(art, xMin, xMax, ex) {
  const k = {
    art,
    nest: { tips: [], chambers: [], pts: [], branchStarts: [], royal: null, entranceX: ex, entrances: [ex], dug: 0, moves: 0, xMin, xMax },
    colony: neueKolonieDaten(art),
    plan: planFuerArt(art),   // wie diese Art ihr Nest baut
    ants: [],
    enemies: [],
    enemyTimer: 900,
  };
  kolonien.push(k);
  kolonieWechseln(k);
  huegelFestlegen(k);
  return k;
}

// Hügel-Aussehen und Lebensraum im Gebiet der Kolonie (Waldameise: Kiefernnadeln im Wald, andere: Erde)
function huegelFestlegen(k) {
  const erde = ARTEN[k.art] && ARTEN[k.art].huegel === 'erde' ? 1 : 0;
  const a = Math.max(0, k.nest.xMin - 3), b = Math.min(W, k.nest.xMax + 3);
  world.huegel.fill(erde, a, b);
  world.biom.fill(biomNr(lebensraumVonArt(k.art)), a, b);
}

// Neue Welt mit allen Kolonien aus WELT_PLAN; jede Königin fängt sofort an zu graben
function neueWelt() {
  kolonien.length = 0;
  aktiveKolonie = null;
  world.biom.fill(0);
  const xs = WELT_PLAN.map(p => Math.round(W * p.lage + rand(-25, 25)));
  // Grenze genau zwischen zwei Nestern; dort ist für beide Kolonien „Weltrand“ (unsichtbare Wand im Boden)
  const grenzen = xs.map((x, i) => [i === 0 ? 3 : Math.round((xs[i - 1] + x) / 2) + 3,
    i === xs.length - 1 ? W - 3 : Math.round((x + xs[i + 1]) / 2) - 3]);
  // Lebensräume vorher festlegen, damit die Welt weiß, wo Bäume wachsen (keine Baumwurzeln in der Wüste)
  WELT_PLAN.forEach((p, i) => world.biom.fill(biomNr(lebensraumVonArt(p.art)), Math.max(0, grenzen[i][0] - 3), Math.min(W, grenzen[i][1] + 3)));
  generateWorld(xs);
  WELT_PLAN.forEach((p, i) => {
    const [xMin, xMax] = grenzen[i];
    kolonieAnlegen(p.art, xMin, xMax, xs[i]);
    foundNest();
    resetColony();
    spawnAnts();
  });
  kolonieWechseln(kolonien[0]);
  markAllDirty();
}

// Summe über alle Kolonien, z. B. alleZaehlen(() => ants.length)
function alleZaehlen(fn) {
  let n = 0;
  fuerJedeKolonie(() => { n += fn(); });
  return n;
}
