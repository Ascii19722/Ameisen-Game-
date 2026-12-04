'use strict';

// Speichern im Browser (localStorage): Boden, Gänge, Kammern, Ameisen, Brut, Futter und Tageszeit.
// Gespeichert wird automatisch alle 20 Sekunden und beim Schließen.
const SAVE_KEY = 'ameisen-sim-v2';       // mehrere Kolonien
const OLD_SAVE_KEY = 'ameisen-sim-v1';   // früher: eine Kolonie (wird beim ersten Laden übernommen)

// Lange Zahlenreihen kurz machen: [Wert, Anzahl, Wert, Anzahl, …]
function packRuns(arr) {
  const out = [];
  let v = arr[0], n = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === v) n++;
    else { out.push(v, n); v = arr[i]; n = 1; }
  }
  out.push(v, n);
  return out;
}
function unpackRuns(runs, arr) {
  let i = 0;
  for (let k = 0; k < runs.length; k += 2) { arr.fill(runs[k], i, i + runs[k + 1]); i += runs[k + 1]; }
}

function itemData(it) {
  const carrier = it.by;
  const d = { kind: it.kind, x: carrier ? carrier.x : it.x, y: carrier ? carrier.y : it.y, lvl: carrier ? 0 : it.lvl,
    room: carrier || !it.room ? -1 : world.chambers.indexOf(it.room) };
  if (it.caste) d.caste = it.caste;
  if (it.art) d.art = it.art;
  if (it.dumped) d.dumped = true;
  if (it.age !== undefined) { d.age = it.age; d.fed = it.fed; d.lastFed = it.lastFed; d.ph = it.ph; }
  return d;
}

// Daten der Kolonie, die gerade dran ist (Nest, Ameisen, Vorräte)
function kolonieSpeichern() {
  // Was gerade getragen wird, auch mitspeichern
  const carried = ants.filter(a => a.load).map(a => a.load);
  const food = colony.food.concat(carried.filter(it => !colony.food.includes(it) && listOf(it) === colony.food));
  return {
    nest: {
      tips: world.tips, pts: world.pts, branchStarts: world.branchStarts,
      chambers: world.chambers.map(c => ({ cx: c.cx, cy: c.cy, floor: c.floor, royal: c.royal, role: c.role })),
      entranceX: world.entranceX, dug: world.dug, moves: world.moves, entrances: world.entrances,
      xMin: world.xMin, xMax: world.xMax,
    },
    ants: ants.map(a => ({ x: a.x, y: a.y, caste: a.caste, art: a.art, speed: a.speed })),
    colony: {
      food: food.map(itemData), brood: colony.brood.map(itemData), sources: colony.sources,
      waste: colony.waste.map(itemData), dumpX: colony.dumpX, preyTimer: colony.preyTimer,
      prey: colony.prey.map(p => ({ x: p.x, y: p.y, kind: p.kind, need: p.need, portions: p.portions })),
      art: colony.art, queenFood: colony.queenFood, eatTimer: colony.eatTimer, layTimer: colony.layTimer,
    },
  };
}

function saveGame() {
  try {
    const liste = [];
    fuerJedeKolonie(() => liste.push(kolonieSpeichern()));
    const data = {
      v: 2, W, H,
      world: {
        cells: packRuns(world.cells), tex: packRuns(world.tex),
        surface: Array.from(world.surface), layers: world.layers.map(l => Array.from(l)), time: world.time, seed: world.seed,
      },
      kolonien: liste,
      sky: { time: sky.time, day: sky.day },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    return false;   // z. B. Speicher voll oder gesperrt: dann eben nicht speichern
  }
}

// Eine gespeicherte Kolonie in die Kolonie laden, die gerade dran ist
function kolonieLaden(d) {
  const w = d.nest;
  world.tips = w.tips;
  world.pts = w.pts;
  world.branchStarts = w.branchStarts;
  world.chambers = w.chambers.map((c, k) => ({ ...c, id: k }));
  world.royal = world.chambers.find(c => c.royal) || null;
  world.entranceX = w.entranceX;
  world.dug = w.dug;
  world.moves = w.moves || 0;
  world.entrances = w.entrances || [w.entranceX];
  if (w.xMin !== undefined) { world.xMin = w.xMin; world.xMax = w.xMax; }

  ants.length = 0;
  for (const a0 of d.ants) {
    const a = createAnt(a0.x, a0.y, a0.caste, a0.art || 'waldameise');
    a.speed = a0.speed;
    ants.push(a);
  }
  const item = it => ({ ...it, room: it.room >= 0 ? world.chambers[it.room] : null, by: null, claim: null, feeder: null });
  const c = d.colony;
  colony.food = c.food.map(item);
  colony.brood = c.brood.map(item);
  colony.waste = (c.waste || []).map(item);
  colony.prey = (c.prey || []).map(p => ({ ...p, carriers: [], moving: false, wait: 0 }));
  colony.jobs = {};
  colony.art = c.art || 'waldameise';
  colony.dumpX = c.dumpX || world.entranceX + 70;
  colony.preyTimer = c.preyTimer || 60;
  // Lose Dinge fallen auf den Boden
  for (const it of colony.food.concat(colony.brood, colony.waste)) if (!it.room) { const dumped = it.dumped; dropLoose(it, it.x, Math.round(it.y)); it.dumped = dumped; }
  colony.sources = c.sources;
  colony.queenFood = c.queenFood;
  colony.eatTimer = c.eatTimer;
  colony.layTimer = c.layTimer;
  colony.sourceTimer = 0;
  resetEnemies();
}

function loadGame() {
  let data;
  try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return false; }
  if (!data || data.v !== 2 || data.W !== W || data.H !== H) return altenSpielstandLaden();
  const w = data.world;
  unpackRuns(w.cells, world.cells);
  unpackRuns(w.tex, world.tex);
  world.surface.set(w.surface);
  w.layers.forEach((l, k) => { world.layers[k] = Int16Array.from(l); });
  for (let i = 0; i < N; i++) world.grain[i] = Math.random();
  world.seed = w.seed || randInt(1, 1e9);   // ältere Spielstände ohne seed: neue Farbflecken
  makeFleck();
  world.traffic.fill(0);
  world.time = w.time || 0;
  world.huegel.fill(0);
  kolonien.length = 0;
  aktiveKolonie = null;
  for (const d of data.kolonien) {
    const art = d.colony.art || 'waldameise';
    kolonieAnlegen(art, d.nest.xMin ?? 3, d.nest.xMax ?? W - 3, d.nest.entranceX);
    kolonieLaden(d);
  }
  kolonieWechseln(kolonien[0]);
  markAllDirty();
  sky.time = data.sky.time;
  sky.day = data.sky.day;
  return true;
}

// Spielstand von früher (eine Kolonie, schmalere Welt): Das alte Nest bleibt links erhalten,
// rechts daneben kommt neuer Boden mit der neuen Kolonie dazu.
function altenSpielstandLaden() {
  let data;
  try { data = JSON.parse(localStorage.getItem(OLD_SAVE_KEY)); } catch (e) { return false; }
  if (!data || data.v !== 1 || data.world.surface.length > W - 200) return false;
  const w = data.world, OW = w.surface.length;
  neueWelt();   // erst eine ganz neue Welt …
  // … dann links den alten Boden hineinkopieren
  const cells = new Uint8Array(OW * H), tex = new Uint8Array(OW * H);
  unpackRuns(w.cells, cells);
  unpackRuns(w.tex, tex);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < OW; x++) { world.cells[y * W + x] = cells[y * OW + x]; world.tex[y * W + x] = tex[y * OW + x]; }
  }
  for (let x = 0; x < OW; x++) {
    world.surface[x] = w.surface[x];
    for (let k = 0; k < 3; k++) world.layers[k][x] = w.layers[k][x];
  }
  world.time = w.time || 0;
  // Erste Kolonie = die alte; die zweite bekommt nur das Gebiet rechts vom alten Boden
  kolonieWechseln(kolonien[0]);
  kolonieLaden({ nest: { ...w, xMin: 3, xMax: OW - 3 }, ants: data.ants, colony: data.colony });
  kolonien[0].art = colony.art;
  huegelFestlegen(kolonien[0]);
  if (kolonien.length > 1) {
    kolonieWechseln(kolonien[1]);
    world.xMin = Math.max(world.xMin, OW + 3);
    // Pflanzen und Beute, die jetzt im falschen Gebiet stehen, verschwinden (es wachsen neue nach)
    colony.sources = colony.sources.filter(s => s.x >= world.xMin + 3);
    colony.prey = colony.prey.filter(p => p.x >= world.xMin + 5);
    kolonieWechseln(kolonien[0]);
  }
  markAllDirty();
  sky.time = data.sky.time;
  sky.day = data.sky.day;
  return true;
}

// Alles von vorn: neue Welt, neue Königinnen, neue Arbeiterinnen
function newColony() {
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(OLD_SAVE_KEY); } catch (e) { /* egal */ }
  neueWelt();
  generateSky();
  sky.time = 0.4;
  sky.day = 1;
}
