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
      art: colony.art, honig: (colony.honig || []).map(t => ({ x: t.x, y: t.y, fill: t.fill })), queenFood: colony.queenFood, eatTimer: colony.eatTimer, layTimer: colony.layTimer,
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
      gruendungen: typeof hochzeitSpeichern === 'function' ? hochzeitSpeichern() : [],
      wetter: typeof wetterSpeichern === 'function' ? wetterSpeichern() : null,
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
  colony.honig = (c.honig || []).map(t => ({ ...t, ph: Math.random() * 6.28 }));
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
  if (typeof hochzeitLaden === 'function') hochzeitLaden(data.gruendungen);
  if (data.wetter && typeof wetterLaden === 'function') wetterLaden(data.wetter);
  return true;
}

// Eine gespeicherte Kolonie um `dx` Spalten nach rechts schieben (für ältere, schmalere Welten)
function kolonieVerschieben(d, dx) {
  const n = d.nest;
  for (const t of n.tips || []) {
    t.x += dx;
    if (t.cx !== undefined) t.cx += dx;
    if (t.ex !== undefined) t.ex += dx;
    if (t.goal) t.goal[0] += dx;
    if (t.blobs) for (const b of t.blobs) b[0] += dx;
  }
  for (const p of n.pts || []) p[0] += dx;
  for (const p of n.branchStarts || []) p[0] += dx;
  for (const c of n.chambers || []) c.cx += dx;
  n.entranceX += dx;
  n.entrances = (n.entrances || [n.entranceX - dx]).map(e => e + dx);
  n.xMin = (n.xMin ?? 3) + dx;
  n.xMax = (n.xMax ?? (d.altW || W) - 3) + dx;
  for (const a of d.ants) a.x += dx;
  const c = d.colony;
  for (const list of [c.food, c.brood, c.waste || [], c.sources || [], c.prey || [], c.honig || []]) for (const it of list) it.x += dx;
  if (c.dumpX) c.dumpX += dx;
}

// Spielstand aus einer schmaleren Welt (v1 = eine Kolonie, v2 mit weniger Lebensräumen): Erst entsteht die
// ganze neue Welt, dann wird der alte Boden mit den alten Nestern dort hineingesetzt, wo ihre Art wohnt.
// Die neuen Kolonien daneben behalten ihr eigenes Gebiet.
function altenSpielstandLaden() {
  let data = null;
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (d && d.v === 2 && d.H === H && d.W < W) data = d;
  } catch (e) { /* kaputt: weiter mit v1 */ }
  if (!data) {
    try {
      const d = JSON.parse(localStorage.getItem(OLD_SAVE_KEY));
      if (d && d.v === 1) {
        const ow = d.world.surface.length;
        data = { W: ow, world: d.world, sky: d.sky, kolonien: [{ nest: { ...d.world, xMin: 3, xMax: ow - 3 }, ants: d.ants, colony: d.colony }] };
      }
    } catch (e) { return false; }
  }
  if (!data || !data.kolonien || !data.kolonien.length || data.W > W - 200) return false;
  const w = data.world, OW = data.W;
  neueWelt();   // erst eine ganz neue Welt …
  // … dann den alten Boden so hineinkopieren, dass das erste alte Nest im Gebiet seiner Art liegt
  const erste = data.kolonien[0], ersteArt = erste.colony.art || 'waldameise';
  const ziel = kolonien.find(k => k.art === ersteArt) || kolonien[0];
  const off = Math.max(0, Math.min(W - OW, ziel.nest.xMin - (erste.nest.xMin ?? 3)));
  const cells = new Uint8Array(OW * H), tex = new Uint8Array(OW * H);
  unpackRuns(w.cells, cells);
  unpackRuns(w.tex, tex);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < OW; x++) { world.cells[y * W + x + off] = cells[y * OW + x]; world.tex[y * W + x + off] = tex[y * OW + x]; }
  }
  for (let x = 0; x < OW; x++) {
    world.surface[x + off] = w.surface[x];
    for (let k = 0; k < 3; k++) world.layers[k][x + off] = w.layers[k][x];
  }
  world.time = w.time || 0;
  // Alte Kolonien ersetzen die neuen gleicher Art
  const ersetzt = new Set();
  for (const d of data.kolonien) {
    const art = d.colony.art || 'waldameise';
    const k = kolonien.find(q => q.art === art && !ersetzt.has(q)) || kolonien.find(q => !ersetzt.has(q));
    if (!k) break;
    ersetzt.add(k);
    d.altW = OW;
    kolonieVerschieben(d, off);
    kolonieWechseln(k);
    kolonieLaden(d);
    k.art = colony.art;
  }
  // Die übrigen neuen Kolonien dürfen nicht in den alten Boden hineingraben
  for (const k of kolonien) {
    if (ersetzt.has(k)) continue;
    kolonieWechseln(k);
    if (world.entranceX < off) world.xMax = Math.min(world.xMax, off - 3);
    else world.xMin = Math.max(world.xMin, off + OW + 3);
    // Pflanzen und Beute, die jetzt im falschen Gebiet stehen, verschwinden (es wachsen neue nach)
    colony.sources = colony.sources.filter(q => q.x >= world.xMin + 3 && q.x < world.xMax - 3);
    colony.prey = colony.prey.filter(q => q.x >= world.xMin + 5 && q.x < world.xMax - 5);
  }
  for (const k of kolonien) { kolonieWechseln(k); k.nest.xMin = world.xMin; k.nest.xMax = world.xMax; huegelFestlegen(k); }
  kolonieWechseln(kolonien[0]);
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
  if (typeof hochzeitLaden === 'function') hochzeitLaden([]);
}
