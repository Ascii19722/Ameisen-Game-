'use strict';

// WASSER IM NEST: Bei starkem Regen läuft Wasser durch den Eingang hinein. Es fließt die Gänge hinunter
// und sammelt sich in den tiefsten Kammern. Dort liegende Brut ist dann „nass“ und wird von den Ameisen
// in eine trockene Kammer gerettet (colony.js: misplaced/roomFor/colonyTask). Die Königin flieht nach oben,
// bis ihre Kammer wieder trocken ist. Nach dem Regen versickert das Wasser langsam im Boden.
//
// Einfache Fall-Sand-Regel: Jede Wasserzelle fällt nach unten, sonst schräg nach unten, sonst seitwärts.
// Es gibt nie mehr als ein paar hundert Wasserzellen pro Nest, das kostet fast nichts.

const wasser = new Uint8Array(N);   // 1 = hier steht Wasser
let wasserZellen = [];               // Liste der Wasserzellen (Index im Raster)
let wasserTakt = 0, wasserPruef = 0, wasserTick = 0;
let wasserLaeufe = [];               // zum Zeichnen: [x, y, Länge, Oberfläche?] je waagerechtem Stück
let wasserBudget = 4;                // höchstens so viele Fließ-Schritte pro Bild (Zeitraffer bleibt flüssig)
let wasserNeu = false;               // hat sich das Wasser seit dem letzten Bild bewegt?
const WASSER_TAKT = 1 / 24;          // so oft fließt das Wasser einen Schritt (Spielzeit)

const frei = j => world.cells[j] === AIR && !wasser[j];
const unterGrund = j => { const x = j % W; return ((j - x) / W) >= world.surface[x]; };

function wasserSchritt(dt) {
  wasserTakt += dt;
  let n = 0;
  while (wasserTakt >= WASSER_TAKT && n < 3 && wasserBudget > 0) { wasserTakt -= WASSER_TAKT; wasserFliessen(); n++; wasserBudget--; }
  if (wasserTakt > WASSER_TAKT * 3) wasserTakt = 0;   // Zeitraffer: nicht aufholen, sonst wird es teuer
  if (n) wasserNeu = true;
  wasserPruef -= dt;
  if (wasserPruef <= 0) { wasserPruef = 1; wasserZulauf(1); kammernPruefen(); }
}

// Regen läuft in die Eingänge (je nach Regenstärke im Lebensraum der Kolonie)
function wasserZulauf(dt) {
  fuerJedeKolonie(k => {
    if (!k) return;
    const b = biomWetter(lebensraumVonArt(k.art));
    const r = b.regen;
    if (r < 0.35) return;
    // Obergrenze: wie viel Wasser in dieses Nest darf (kleines Nest: wenig)
    const grenze = Math.max(120, Math.min(650, world.dug * 0.05));
    let da = 0;
    for (const i of wasserZellen) { const x = i % W; if (x >= world.xMin && x <= world.xMax) da++; }
    if (da >= grenze) return;
    const menge = Math.round(Math.pow(r, 1.5) * 22 * dt * (b.art === 'gewitter' ? 1.4 : 1));
    for (const ex of world.entrances) {
      for (let m = 0; m < menge && da < grenze; m++) {
        const x = ex + randInt(-1, 1);
        if (x < 1 || x >= W - 1) continue;
        // oberste Luftzelle unter der Erdoberfläche im Eingang
        for (let y = world.surface[x]; y < world.surface[x] + 8 && y < H - 1; y++) {
          const j = y * W + x;
          if (world.cells[j] !== AIR) break;
          if (!wasser[j]) { wasser[j] = 1; wasserZellen.push(j); da++; break; }
        }
      }
    }
  });
}

function wasserFliessen() {
  if (!wasserZellen.length) return;
  wasserTick++;
  const c = world.cells, L = wasserZellen;
  L.sort((a, b) => b - a);   // untere Zellen zuerst
  // Versickern je Lebensraum: Regnet es nur im Regenwald, trocknet das Nest im Wald trotzdem (vorher zählte
  // der stärkste Regen irgendwo in der Welt – dann blieb das Wasser oft für immer stehen)
  const versickernJe = BIOM_LISTE.map(name => biomWetter(name).regen > 0.35 ? 0.00012 : 0.0026);
  let k = 0;
  for (let n = 0; n < L.length; n++) {
    let i = L[n];
    if (c[i] !== AIR) { wasser[i] = 0; continue; }   // zugeschüttet
    const x = i % W, y = (i - x) / W;
    if (y >= H - 2 || x < 2 || x >= W - 2) { wasser[i] = 0; continue; }
    // Versickern: wo Erde angrenzt (nicht an Stein), verschwindet ab und zu ein bisschen Wasser
    const versickern = versickernJe[world.biom[x]];
    if (Math.random() < versickern) {
      const unten = c[i + W];
      if (unten === SAND || unten === LOOSE || c[i - 1] === SAND || c[i + 1] === SAND) { wasser[i] = 0; continue; }
      // auf Stein oder Wurzel: verdunstet langsamer, aber bleibt nicht für immer liegen
      if (Math.random() < 0.3) { wasser[i] = 0; continue; }
    }
    let ziel = -1;
    const d = (wasserTick + x) & 1 ? 1 : -1;   // abwechselnd links/rechts zuerst
    if (frei(i + W)) ziel = i + W;
    else if (frei(i + W + d) && frei(i + d)) ziel = i + W + d;
    else if (frei(i + W - d) && frei(i - d)) ziel = i + W - d;
    else {
      // seitwärts fließen (bis zu 3 Zellen weit, an einer Kante fällt es hinunter)
      for (const s of [d, -d]) {
        let j = i;
        for (let m = 0; m < 3; m++) {
          const q = j + s;
          if (!frei(q)) break;
          j = q;
          if (frei(q + W)) break;
        }
        // nur wenn es dort tiefer geht: sonst schwappen die obersten Zellen ewig hin und her (flackert)
        if (j !== i && frei(j + W)) { ziel = j; break; }
      }
    }
    if (ziel >= 0 && unterGrund(ziel)) { wasser[i] = 0; wasser[ziel] = 1; i = ziel; }
    L[k++] = i;
  }
  L.length = k;
}

function alleRegen() {
  let r = 0;
  for (const name in wetter.biome) r = Math.max(r, wetter.biome[name].regen);
  return r;
}

// Kammern prüfen: ist eine Kammer nass? (Wasser am Boden)  Dazu: Königin aus dem Wasser holen.
function kammernPruefen() {
  fuerJedeKolonie(k => {
    for (const ch of world.chambers) {
      let nass = 0, alle = 0;
      const half = ch.halb || (ch.royal ? PLAN.royalRoom : PLAN.room)[0] / 2;
      for (let x = Math.round(ch.cx - half); x <= ch.cx + half; x += 2) {
        if (x < 1 || x >= W - 1) continue;
        for (let y = ch.floor; y >= ch.floor - 3; y--) {
          const j = y * W + x;
          if (world.cells[j] === AIR && solidAt(x, y + 1)) { alle++; if (wasser[j] || wasser[j - W]) nass++; break; }
        }
      }
      const war = ch.nass;
      ch.nass = alle > 0 && nass / alle > 0.25;
      if (war !== ch.nass) roleVersion++;
    }
    const q = colony.queen;
    if (q && wasser[idx(q.x, q.y)] && q.state === 'rest') q.timer = 0;   // aufwachen und fliehen
  });
}

const imWasser = it => {
  const x = Math.round(it.x), y = Math.round(it.y);
  if (x < 0 || x >= W || y < 1 || y >= H) return false;
  const j = y * W + x;
  return wasser[j] === 1 || wasser[j - W] === 1;
};
// Steht in einem Nest Wasser in einer Kammer? (für die Anzeige)
function wasserImNest() {
  if (!wasserZellen.length) return false;
  let ja = false;   // gibt den kurzen Namen der ersten nassen Kolonie zurück (sonst false)
  fuerJedeKolonie(() => { if (!ja && world.chambers.some(c => c.nass)) ja = (ARTEN[colony.art] && ARTEN[colony.art].kurz) || true; });
  return ja;
}
// Alle Kammern dieser Aufgabe stehen unter Wasser?
function alleNass(role) {
  let da = false;
  for (const c of world.chambers) if (c.role === role) { if (!c.nass) return false; da = true; }
  return da;
}

// Königin: Ist ihre Kammer nass, wartet sie weiter oben im Trockenen
function koeniginFlucht(a) {
  const r = world.royal;
  const nassHier = wasser[idx(a.x, a.y)] === 1;
  if (!nassHier && !(r && r.nass)) return false;
  if (nassHier) {
    const y0 = a.y;
    const goal = bfs(idx(a.x, a.y), i => {
      const y = (i / W) | 0;
      return y < y0 - 3 && !wasser[i] && !wasser[i + W] && !wasser[i + 2 * W] && unterGrund(i);
    }, N);
    if (setPath(a, goal)) { a.state = 'flucht'; return true; }
  }
  a.state = 'rest';
  a.timer = rand(3, 6);
  return true;
}

// ---------- Zeichnen ----------

// Waagerechte Wasser-Stücke zusammenfassen (wenige fillRect statt einer pro Zelle)
function wasserLaeufeBauen() {
  const L = wasserZellen.slice().sort((a, b) => a - b);
  const out = [];
  let i = 0;
  while (i < L.length) {
    const s = L[i];
    let e = s;
    while (i + 1 < L.length && L[i + 1] === e + 1 && ((e + 1) % W) !== 0) { i++; e++; }
    const y = (s / W) | 0;
    // Oberfläche: über dem Stück ist kein Wasser
    const oben = !wasser[s - W] && !wasser[e - W];
    out.push(s % W, y, e - s + 1, oben ? 1 : 0);
    i++;
  }
  wasserLaeufe = out;
}

function wasserZeichnen(g) {
  wasserBudget = 4;
  if (wasserNeu) { wasserNeu = false; wasserLaeufeBauen(); }
  const L = wasserLaeufe;
  if (!L.length) return;
  g.fillStyle = 'rgba(52,104,160,0.78)';
  for (let k = 0; k < L.length; k += 4) g.fillRect(L[k], L[k + 1], L[k + 2], 1);
  // Oberfläche heller, mit wanderndem Glanz
  const t = performance.now() / 1000;
  g.fillStyle = 'rgba(150,200,238,0.85)';
  for (let k = 0; k < L.length; k += 4) if (L[k + 3]) g.fillRect(L[k], L[k + 1], L[k + 2], 1);
  g.fillStyle = 'rgba(235,248,255,0.9)';
  for (let k = 0; k < L.length; k += 4) {
    if (!L[k + 3] || L[k + 2] < 4) continue;
    const p = Math.floor((Math.sin(t * 1.7 + L[k + 1] * 0.7 + L[k] * 0.13) * 0.5 + 0.5) * (L[k + 2] - 2));
    g.fillRect(L[k] + p, L[k + 1], 2, 1);
  }
  // Luftbläschen steigen auf
  if (wasserZellen.length > 30 && Math.random() < 0.5) {
    const j = wasserZellen[randInt(0, wasserZellen.length - 1)];
    if (wasser[j - W]) blasen.push({ x: j % W, y: (j / W) | 0, t: rand(0.6, 1.2) });
  }
  g.fillStyle = 'rgba(210,236,255,0.8)';
  for (let k = blasen.length - 1; k >= 0; k--) {
    const b = blasen[k];
    b.t -= 1 / 60;
    b.y -= 0.18;
    const j = Math.round(b.y) * W + Math.round(b.x);
    if (b.t <= 0 || !wasser[j]) { blasen[k] = blasen[blasen.length - 1]; blasen.pop(); continue; }
    g.fillRect(Math.round(b.x + Math.sin(b.y * 2) * 0.6), Math.round(b.y), 1, 1);
  }
}
const blasen = [];

function wasserLeeren() {
  for (const i of wasserZellen) wasser[i] = 0;
  wasserZellen = [];
  wasserLaeufe = [];
}
