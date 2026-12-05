'use strict';

// Die Welt wird in Welt-Auflösung (W×H) gezeichnet und von der Kamera vergrößert auf den
// Bildschirm gebracht (ohne Glättung → Pixel-Art). Ebenen:
//   terrain = Boden, Gänge, Steine, Sandhügel (nur geänderte Stellen werden neu berechnet)
//   scene   = Wolken, Wald und terrain (wird je nach Tageszeit getönt)
//   off     = Himmel + scene
//   antLayer= Ameisen in Bildschirm-Auflösung (Seitenansicht, gedreht)
function makeLayer(w = W, h = H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const off = makeLayer();
const offCtx = off.getContext('2d');
const scene = makeLayer();
const sceneCtx = scene.getContext('2d');
const terrain = makeLayer();
const terrainCtx = terrain.getContext('2d');
const terrainImage = terrainCtx.createImageData(W, H);
const terrainPixels = new Uint32Array(terrainImage.data.buffer);
const antLayer = makeLayer(16, 16);
const antCtx = antLayer.getContext('2d');
// Weicher, ovaler Schatten (einmal vorgezeichnet)
const antShadow = makeLayer(32, 32);
{
  const sg = antShadow.getContext('2d'), gr = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(30,18,10,0.42)'); gr.addColorStop(0.6, 'rgba(30,18,10,0.2)'); gr.addColorStop(1, 'rgba(30,18,10,0)');
  sg.fillStyle = gr; sg.fillRect(0, 0, 32, 32);
}

const rgba = (r, g, b) =>
  (255 << 24) | (Math.max(0, Math.min(255, b | 0)) << 16) |
  (Math.max(0, Math.min(255, g | 0)) << 8) | Math.max(0, Math.min(255, r | 0));

// Bodenschichten: [Grundfarbe, heller Sprenkel, dunkler Ton]. Dazu kommen pro Zelle: weiche Farbflecken
// (world.fleck), feine Streifen in der Schicht, es wird nach unten dunkler, und die Grenzen zwischen den
// Schichten sind verzahnt statt schnurgerade.
const LAYER_COLORS = [
  [[112, 82, 58], [138, 106, 76], [84, 60, 42]],      // Humus (dunkle Walderde)
  [[204, 170, 124], [224, 196, 154], [176, 140, 98]],  // sandiger Boden
  [[196, 128, 88], [220, 160, 118], [166, 104, 70]],   // Lehm (rötlich)
  [[150, 140, 126], [176, 168, 152], [120, 112, 102]], // grauer Untergrund
];
// Steinsorten: [Rand dunkel, Rand hell, Fläche, Glanz]
const ROCK_COLORS = [
  [[70, 68, 72], [104, 102, 108], [132, 132, 138], [168, 168, 174]],   // Granit grau
  [[78, 66, 58], [116, 100, 86], [150, 130, 110], [184, 164, 140]],    // Sandstein braun
  [[64, 70, 80], [96, 104, 116], [118, 128, 142], [156, 166, 180]],    // Schiefer bläulich
  [[86, 62, 58], [128, 96, 88], [160, 124, 112], [196, 160, 146]],     // rötlicher Granit
  [[58, 56, 60], [82, 80, 86], [98, 96, 102], [124, 122, 128]],        // Steinplatte (dunkler Schiefer)
];
const PEBBLE_COLORS = [[128, 126, 132], [150, 130, 108], [112, 120, 134], [164, 150, 132], [104, 92, 84]];
const TUNNEL_BROWN = [104, 70, 46];

function cellIsRock(x, y) {
  return x >= 0 && y >= 0 && x < W && y < H && world.cells[y * W + x] === ROCK;
}
const isTunnel = (x, y) => x >= 0 && y >= 0 && x < W && y < H && world.cells[y * W + x] === AIR && isUnderground(x, y);
function nearTunnel(x, y) {
  for (let k = 0; k < 4; k++) if (isTunnel(x + DX[k], y + DY[k])) return true;
  return false;
}
// Zwei Zellen vom Gang entfernt (festgedrückte Gangwand)
function near2Tunnel(x, y) {
  return isTunnel(x + 2, y) || isTunnel(x - 2, y) || isTunnel(x, y + 2) || isTunnel(x, y - 2) ||
    isTunnel(x + 1, y + 1) || isTunnel(x - 1, y + 1) || isTunnel(x + 1, y - 1) || isTunnel(x - 1, y - 1);
}

// Luft mitten im Sandhügel (der Eingang führt durch den Hügel) wird wie ein Gang gezeichnet
function inMound(x, y) {
  let l = false, r = false;
  for (let d = 1; d <= 3; d++) {
    if (x - d >= 0 && world.cells[y * W + x - d] === LOOSE) l = true;
    if (x + d < W && world.cells[y * W + x + d] === LOOSE) r = true;
  }
  return l && r;
}

// Farbe des gewachsenen Bodens an einer Stelle (ohne Muster) – auch für die Gänge (dunkle Rückwand)
function soilColor(x, y, i, g) {
  // verzahnte Schichtgrenze: jede Zelle schaut 0–3 Zellen versetzt nach ihrer Schicht
  // Lebensraum (Wald, Wiese, Wüste, Regenwald) bestimmt die Farben; an der Grenze franst er aus
  const L = schichtenAn(x, world.fleck[i] + (g - 0.5) * 1.4 + Math.sin(y * 0.13 + x * 0.02) * 0.9 + Math.sin(y * 0.047 + 1.3) * 1.3)[layerOf(x, Math.max(0, y + Math.round(world.fleck[i] * 3 + (g - 0.5) * 2.2)))];
  const f = world.fleck[i];
  // feine Streifen in der Schicht (leicht gewellt)
  const st = Math.sin((y + f * 9) * 0.55 + x * 0.004);
  const streif = st > 0.82 ? 0.06 : st < -0.88 ? -0.07 : 0;
  // nach unten dunkler, Flecken: feucht = dunkler und etwas röter, trocken = heller
  const tiefe = (y - SURFACE_Y) / (H - SURFACE_Y);
  const hell = 1 + f * 0.09 + streif + (g - 0.5) * 0.035 - tiefe * 0.16;
  const base = f < -0.35 ? L[2] : L[0];
  const m = f < -0.35 ? Math.min(1, (-0.35 - f) * 3) : 0;
  return [
    (L[0][0] + (base[0] - L[0][0]) * m) * hell,
    (L[0][1] + (base[1] - L[0][1]) * m) * hell * (f < -0.3 ? 0.98 : 1),
    (L[0][2] + (base[2] - L[0][2]) * m) * hell * (f < -0.3 ? 0.96 : 1),
  ];
}

function cellColor(x, y) {
  const i = y * W + x;
  const cell = world.cells[i];
  const g = world.grain[i];

  if (cell === AIR) {
    if (!isUnderground(x, y) && !inMound(x, y)) return 0;   // Himmel scheint durch
    // Gang: dunkle Rückwand in der Farbe der Schicht. Unter der Decke liegt Schatten, am Boden heller Staub,
    // viel benutzte Wege sind festgetreten (heller, glatter). Bröckliger Rand mit Krümeln.
    const sc = soilColor(x, y, i, g);
    let edge = false;
    for (let k = 0; k < 4; k++) if (solidAt(x + DX[k], y + DY[k])) edge = true;
    let decke = 0;   // Wie nah ist die Decke darüber? (Schatten)
    for (let d = 1; d <= 4; d++) if (solidAt(x, y - d)) { decke = (5 - d) / 4; break; }
    const boden = solidAt(x, y + 1), boden2 = !boden && solidAt(x, y + 2);
    const m = 0.28;
    let n = (g - 0.5) * 7 - decke * 14;
    if (boden) n += 12; else if (boden2) n += 5;
    else if (edge) n -= 9;                                // Wand: klare dunkle Kante
    if (edge && g < 0.3) n += 14;                         // Krümel
    if (boden && g > 0.7) n += 9;                         // Sandkrümel am Gangboden
    const tr = world.traffic[i];
    if (tr > 40) n += tr > 800 ? 13 : tr > 200 ? 9 : 5;   // Laufspur
    // in dunkler Erde (Wald, Regenwald) muss der Gang trotzdem klar dunkler sein als die Wand
    const hs = sc[0] + sc[1] + sc[2], ht = 0.72 * (TUNNEL_BROWN[0] + TUNNEL_BROWN[1] + TUNNEL_BROWN[2]) + m * 0.62 * hs;
    const k = ht > hs * 0.6 ? hs * 0.6 / ht : 1;
    if (n > 0) n *= k * k;   // helle Spuren/Staub dort auch gedämpft, sonst verschwimmt der Gang wieder
    return rgba(lerp(TUNNEL_BROWN[0], sc[0] * 0.62, m) * k + n,
      lerp(TUNNEL_BROWN[1], sc[1] * 0.62, m) * k + n * 0.9,
      lerp(TUNNEL_BROWN[2], sc[2] * 0.62, m) * k + n * 0.75);
  }

  if (cell === ROCK) {   // Stein mit dunklem Rand, Glanz oben links, Schatten unten rechts
    const R = ROCK_COLORS[world.tex[i]] || ROCK_COLORS[0];
    let rim = false;
    for (let k = 0; k < 4; k++) if (!cellIsRock(x + DX[k], y + DY[k])) rim = true;
    if (rim) return (x * 7 + y * 3) % 5 < 2 ? rgba(...R[0]) : rgba(...R[1]);
    const hi = !cellIsRock(x - 1, y - 1) || !cellIsRock(x - 2, y - 2) ? 1 : 0;
    const lo = !cellIsRock(x + 1, y + 1) || !cellIsRock(x + 2, y + 2) ? 1 : 0;
    const n = (g - 0.5) * 18 + (world.fleck[i] * 10);
    const c = hi ? R[3] : R[2];
    const k = lo ? 0.82 : 1;
    // Sprenkel im Granit
    if (g > 0.93 && world.tex[i] !== 2 && world.tex[i] !== 4) return rgba(c[0] * 0.7, c[1] * 0.7, c[2] * 0.7);
    return rgba((c[0] + n) * k, (c[1] + n) * k, (c[2] + n) * k);
  }

  if (cell === ROOT) {   // dicke Baumwurzel: Rinde mit Längsrillen, dunkler Rand, Glanz oben, Knoten
    const isR = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && world.cells[yy * W + xx] === ROOT;
    let rim = false;
    for (let k = 0; k < 4; k++) if (!isR(x + DX[k], y + DY[k])) rim = true;
    const offen = nearTunnel(x, y);   // liegt frei im Gang: heller, man sieht die Rinde
    if (rim && !offen && g < 0.75) return g < 0.4 ? rgba(70, 46, 30) : rgba(84, 56, 36);
    const oben = !isR(x, y - 1) || !isR(x - 1, y - 1);
    const rille = ((x * 3 + y * 7 + ((world.fleck[i] * 6) | 0)) % 5) === 0;
    let c = g < 0.33 ? [98, 66, 42] : g < 0.66 ? [112, 76, 48] : [124, 86, 56];
    if (oben) c = [150, 108, 70];
    else if (rille) c = [84, 56, 36];
    if (g > 0.97) c = [66, 44, 30];   // Knoten
    const k = offen ? 1.12 : 1;
    return rgba(c[0] * k, c[1] * k, c[2] * k);
  }

  let col;
  if (cell === LOOSE && world.huegel[x] === 1) {
    // Erdhügel (z. B. Feuerameise): Krümel in den Farben des Lebensraums, ein paar helle und dunkle Bröckchen
    const ERDE = biomAn(x).huegel || LEBENSRAEUME.wiese.huegel, e = ERDE[Math.floor(g * 97) % 6];
    col = g < 0.06 ? [e[0] * 0.74, e[1] * 0.7, e[2] * 0.68] : g > 0.95 ? [e[0] * 1.2, e[1] * 1.3, e[2] * 1.45] : e;
  } else if (cell === LOOSE) {
    // Waldameisen-Hügel aus Kiefernnadeln und Zweigen: braune Stricheln in verschiedenen Tönen
    const t = ((x * 3 + y * 5) ^ (x * y)) & 7, n = (g - 0.5) * 16;
    const NEEDLE = [[132, 82, 44], [158, 104, 58], [104, 64, 36], [176, 128, 74], [120, 78, 46], [92, 58, 34], [146, 96, 52], [168, 116, 66]];
    const c = NEEDLE[(t + (g > 0.7 ? 3 : 0)) & 7];
    col = [c[0] + n, c[1] + n, c[2] + n];
  } else {
    const sc = soilColor(x, y, i, g);
    const t = world.tex[i];
    if (t === 3) {   // Kiesel in verschiedenen Farben, mit dunklem Rand und hellem Punkt
      let rim = false;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || world.tex[ny * W + nx] !== 3) rim = true;
      }
      const pc = PEBBLE_COLORS[(hash2(x >> 2, y >> 2, 3) * 5) | 0];
      const top = !(y > 0 && world.tex[i - W] === 3);
      col = rim ? (top && g > 0.5 ? [pc[0] * 1.1, pc[1] * 1.1, pc[2] * 1.1] : [pc[0] * 0.62, pc[1] * 0.62, pc[2] * 0.62])
        : [pc[0] + (g - 0.5) * 12, pc[1] + (g - 0.5) * 12, pc[2] + (g - 0.5) * 12];
    } else if (t === 1) col = [sc[0] * 1.09, sc[1] * 1.1, sc[2] * 1.11];
    else if (t === 2) col = [sc[0] * 0.58, sc[1] * 0.53, sc[2] * 0.48];
    else if (t === 4) col = [sc[0] * 0.8 + 8, sc[1] * 0.74 + 4, sc[2] * 0.66];       // feine Wurzel (zart)
    else if (t === 5) col = g < 0.3 ? [92, 64, 42] : g < 0.75 ? [108, 76, 50] : [126, 90, 60];   // dicke Wurzel
    else if (t === 6) col = [sc[0] * 0.86, sc[1] * 0.83, sc[2] * 0.8];                  // alter Wurmgang
    else if (t === 7) col = g < 0.4 ? [236, 226, 204] : [204, 188, 160];                 // Schneckenhaus
    else if (t === 8) col = [sc[0] * 0.97 + 4, sc[1] * 0.88, sc[2] * 0.82];             // Lehmlinse
    else if (t === 9) col = g < 0.5 ? [52, 40, 34] : [70, 54, 44];                      // Holzkohle
    else if (t === 10) col = [sc[0] * 0.5 + 108, sc[1] * 0.5 + 104, sc[2] * 0.5 + 96];               // Pilzfäden
    else if (t === 11 && biomAn(x) === LEBENSRAEUME.wueste) col = [sc[0] * 1.05, sc[1] * 1.04, sc[2] * 1.02];   // Wüste: kein Laub, nur loser Sand
    else if (t === 11) {                                                                  // Laub und Nadeln
      const LAUB = [[96, 62, 36], [138, 84, 40], [170, 104, 44], [120, 92, 52], [78, 54, 34], [186, 132, 60], [104, 78, 44]];
      col = LAUB[(hash2(x >> 1, y, 11) * 7) | 0];
    }
    else col = sc;
    // bröckliger Rand am Gang: ausgebrochene, dunklere Stücke; dahinter festgedrückte Wand
    if (nearTunnel(x, y)) {
      const k = g < 0.4 ? 0.64 : 0.8;
      col = [col[0] * k, col[1] * k * 0.97, col[2] * k * 0.94];
    } else if (g < 0.35 && near2Tunnel(x, y)) {
      col = [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9];
    }
  }
  return rgba(col[0], col[1], col[2]);
}

// Nur den geänderten Bereich neu berechnen
function redrawTerrain() {
  // Laufspuren: einzelne Zellen über die ganze Welt verstreut – nur diese neu färben
  if (world.spur.length) {
    let sx0 = W, sy0 = H, sx1 = 0, sy1 = 0;
    for (const i of world.spur) {
      const x = i % W, y = (i / W) | 0;
      terrainPixels[i] = cellColor(x, y);
      if (x < sx0) sx0 = x; if (x > sx1) sx1 = x; if (y < sy0) sy0 = y; if (y > sy1) sy1 = y;
    }
    world.spur.length = 0;
    terrainCtx.putImageData(terrainImage, 0, 0, sx0, sy0, sx1 - sx0 + 1, sy1 - sy0 + 1);
    if (!world.dirtyRect) { world.dirty = false; return; }
  }
  const r = world.dirtyRect || { x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
  const x0 = Math.max(0, r.x0), y0 = Math.max(0, r.y0), x1 = Math.min(W - 1, r.x1), y1 = Math.min(H - 1, r.y1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) terrainPixels[y * W + x] = cellColor(x, y);
  terrainCtx.putImageData(terrainImage, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  world.dirty = false;
  world.dirtyRect = null;
}

// ---------- Futterpflanzen an der Oberfläche (in Welt-Auflösung) ----------
// Je weniger Futter übrig ist, desto kleiner/kahler wird die Pflanze.
function drawSources(g) {
  fuerJedeKolonie(() => drawSourcesEiner(g));
}
function drawSourcesEiner(g) {
  for (const s of colony.sources) {
    if (hatPflanzenBilder(s.kind) && pflanzenBild(s, 0)) continue;   // eigene Bilder werden in drawPlants gezeichnet
    const top = columnTop(s.x), f = s.amount / s.max;
    const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(s.x + x, top + y, w, h); };
    if (s.kind === 'plant') {   // Blattpflanze: Stängel mit großen Blättern (werden weniger)
      px(0, -14, '#3e6e2c', 1, 14);
      const n = Math.ceil(f * 6);
      for (let k = 0; k < n; k++) {
        const y = -3 - k * 2, d = k % 2 ? 1 : -1, len = 4 - (k >> 1);
        for (let i = 1; i <= len; i++) px(d * i, y - (i >> 1), i === len ? '#8cc45c' : '#5c9a3c');
        px(d * 2, y - 2, '#4c8a34');
      }
    } else if (s.kind === 'flower') {   // Blume: hoher Stängel, große rosa Blüte
      px(0, -16, '#3e6e2c', 1, 16);
      px(-2, -6, '#5c9a3c', 2, 1); px(1, -9, '#5c9a3c', 2, 1); px(-3, -7, '#5c9a3c');
      const petals = [[-2, -18], [2, -18], [-2, -16], [2, -16], [0, -20], [0, -14], [-1, -19], [1, -19], [-1, -15], [1, -15], [-3, -17], [3, -17]];
      const n = Math.ceil(f * petals.length);
      for (let k = 0; k < n; k++) px(petals[k][0], petals[k][1], k % 3 ? '#e8789c' : '#f4a8c0');
      px(-1, -18, '#f0c840', 3, 3);
      px(0, -17, '#d89c28');
    } else {   // Gras mit dicken Samenähren
      for (const [dx, h] of [[-2, 11], [0, 14], [2, 12]]) {
        px(dx, -h, '#7a9a44', 1, h);
        const n = Math.ceil(f * 4);
        for (let k = 0; k < n; k++) { px(dx - 1, -h + k, '#c49a60'); px(dx + 1, -h + k + 1, '#a87a44'); }
        px(dx, -h - 1, '#c49a60');
      }
    }
  }
}

// ---------- Ameisen ----------

function itemImage(it, now) {
  const frames = itemSprites[it.kind === 'corpse' ? 'corpse_' + it.caste : it.kind];
  return frames.length > 1 ? frames[Math.floor(now / 160 + it.ph) % frames.length] : frames[0];
}
// Larven wachsen beim Füttern
const itemScale = it => {
  const k = it.caste ? BROOD_SIZE[it.caste] : 1;
  if (it.kind === 'larva') return k * (0.7 + 0.4 * Math.min(1, it.fed / LARVA_FEEDS));
  if (it.kind === 'cocoon') return k;
  // Futter größer zeichnen, damit der Vorrat gut zu sehen ist
  return it.kind === 'leaf' || it.kind === 'petal' || it.kind === 'seed' || it.kind === 'meat' || it.kind === 'honig' ? 1.6 : 1;
};

// Eigenes Bild zeichnen: verkleinert mit Glättung (sieht bei großen Zeichnungen besser aus),
// vergrößert ohne (bleibt Pixel-Art)
// Ameisen-Bilder glatt drehen: Das kleine Pixelbild wird einmal mit harten Kanten 8-mal vergrößert und
// dann weich gedreht und verkleinert. So bleiben die Pixel als Pixel erkennbar, aber schräge Ameisen
// sehen nicht mehr zerhackt aus und gleiten ohne Pixel-Zittern über den Boden.
function grossesBild(img, f) {
  if (img._gross) return img._gross;
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (!w || !h) return img;
  const c = document.createElement('canvas');
  c.width = w * f; c.height = h * f;
  const cg = c.getContext('2d');
  cg.imageSmoothingEnabled = false;
  cg.drawImage(img, 0, 0, c.width, c.height);
  img._gross = c;
  return c;
}
// Nachts: getönte Kopie des Bildes (wie die Atlas-Kopie in sprites.js). So braucht die Nacht keine
// bildschirmgroße Extra-Ebene mehr – die war bei vielen Ameisen der teuerste Teil des Bildes.
const toenCache = new WeakMap();
let toenSchluessel = '', toenZeit = 0;
function getoent(img) {
  if (!spriteTint) return img;
  const l = spriteTint, now = performance.now();
  const key = `${l[0] >> 3},${l[1] >> 3},${l[2] >> 3},${Math.round(l[3] * 50)}`;
  if (key !== toenSchluessel && (!toenSchluessel || now - toenZeit > 250)) { toenSchluessel = key; toenZeit = now; }
  let c = toenCache.get(img);
  if (c && c.key === toenSchluessel) return c.cv;
  if (!c) { c = { cv: document.createElement('canvas'), key: '' }; toenCache.set(img, c); }
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  if (!w || !h) return img;
  if (c.cv.width !== w || c.cv.height !== h) { c.cv.width = w; c.cv.height = h; }
  const cg = c.cv.getContext('2d');
  cg.globalCompositeOperation = 'copy';
  cg.drawImage(img, 0, 0);
  cg.globalCompositeOperation = 'source-atop';
  cg.fillStyle = `rgba(${l[0] | 0},${l[1] | 0},${l[2] | 0},${l[3].toFixed(3)})`;
  cg.fillRect(0, 0, w, h);
  cg.globalCompositeOperation = 'source-over';
  c.key = toenSchluessel;
  return c.cv;
}
function drawSmooth(g, img, x, y, w, h) {
  img = getoent(img);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, x, y, w, h);
  g.imageSmoothingEnabled = false;
}

function drawPicture(g, img, x, y, w, h) {
  g.imageSmoothingEnabled = w < img.naturalWidth;
  img = getoent(img);
  g.drawImage(img, x, y, w, h);
  g.imageSmoothingEnabled = false;
}

// Pflanzen mit eigenen Bildern (in Bildschirm-Auflösung, damit Details sichtbar bleiben)
function drawPlants(g, cam, cw, ch, now) {
  const s = cam.zoom;
  for (const p of colony.sources) {
    const b = hatPflanzenBilder(p.kind) && pflanzenBild(p, now);
    if (!b) continue;
    const h = b.hoehe * s, w = h * b.img.naturalWidth / b.img.naturalHeight;
    const sx = (p.x + 0.5 - cam.x) * s + cw / 2, sy = (columnTop(p.x) - cam.y) * s + ch / 2;
    if (sx + w / 2 < 0 || sx - w / 2 > cw || sy < 0 || sy - h > ch) continue;
    drawPicture(g, b.img, sx - w / 2, sy - h, w, h);
  }
}

// Eigenes Ameisen-Bild an der Stelle, an die vorher translate/rotate/scale gesetzt wurde (Füße bei 0,0)
function drawAntPicture(g, b, s) {
  const m = b.masse, w = m.breite * s, h = w * b.img.naturalHeight / b.img.naturalWidth;
  if (m.schaut === 'links') g.scale(-1, 1);
  drawSmooth(g, grossesBild(b.img, 8), -w / 2, -h * m.boden, w, h);
  return [(m.maul[0] - 0.5) * w, (m.maul[1] - m.boden) * h];   // gilt im (evtl. gespiegelten) Bild
}

// ---------- Ameisen genau wie im Artefakt ----------
// Für jede Lage gibt es im Artefakt eigene Laufbilder (bergauf, Wand hoch/runter, Decke). Die passende wird
// gewählt; nur der kleine Rest-Winkel wird gedreht. Liegt die Ameise genau in einer Lage (oder um 90°/180°
// gedreht), wird das Bild Pixel für Pixel scharf gezeichnet – genau wie im Artefakt, ohne Weichzeichnen.
//   F = Blickrichtung im Bild, D = Richtung zu den Füßen (beides für ein Bild, das nach rechts schaut)
const LAGEN = [
  { anim: null, F: [1, 0], D: [0, 1] },   // normales Laufbild
  { anim: 'hang30', F: [0.866, -0.5], D: [0.5, 0.866] },
  { anim: 'hang45', F: [0.707, -0.707], D: [0.707, 0.707] },
  { anim: 'wandhoch', F: [0, -1], D: [1, 0] },
  { anim: 'wandrunter', F: [0, 1], D: [-1, 0] },
  { anim: 'decke', F: [1, 0], D: [0, -1] },
];
const lagenCache = {};
function lagenListen(art, kaste) {
  const key = art + '|' + kaste;
  const c = lagenCache[key];
  if (c && c.fertig) return c.l;
  let fertig = true;
  const l = LAGEN.map(L => {
    if (!L.anim) return null;
    const v = BILDER.ameisen[art] && BILDER.ameisen[art][kaste] && BILDER.ameisen[art][kaste].seite;
    const alle = v && v[L.anim];
    if (!alle) return null;
    const bereit = alle.filter(bildBereit);
    if (bereit.length < alle.length) fertig = false;
    return bereit.length ? bereit : null;
  });
  lagenCache[key] = { l, fertig };
  return l;
}
const LAGE_VIERTEL = Math.PI / 2;
function drawAntPNG(g, a, pic, s, sx, sy, cr, sr, vf, squash) {
  const m = pic.masse, schaut = m.schaut === 'links' ? -1 : 1;
  const r = m.breite / pic.img.naturalWidth;   // Welt-Pixel pro Bild-Pixel (für alle Lagen gleich)
  const Fx = cr * vf, Fy = sr * vf, Dx = -sr, Dy = cr, detA = Fx * Dy - Fy * Dx;
  const anim = ameisenAnim(a);
  const listen = anim === 'laufen' || anim === 'tragen' ? lagenListen(a.art || 'waldameise', a.caste) : null;
  let best = -1, bestH = 1, bestRho = 0, bestScore = 1e9;
  for (let i = 0; i < LAGEN.length; i++) {
    if (i > 0 && !(listen && listen[i])) continue;
    const L = LAGEN[i];
    for (let h = 1; h >= -1; h -= 2) {
      const fx = h * schaut * L.F[0], fy = L.F[1], dx = h * schaut * L.D[0], dy = L.D[1];
      if ((fx * dy - fy * dx > 0) !== (detA > 0)) continue;
      const rho = Math.atan2(fx * Fy - fy * Fx, fx * Fx + fy * Fy);
      const score = Math.abs(rho) - (i === a.lage ? 0.12 : 0);   // etwas Trägheit: kein Hin- und Herspringen
      if (score < bestScore) { bestScore = score; best = i; bestH = h; bestRho = rho; }
    }
  }
  a.lage = best;
  const L = LAGEN[best];
  let img = pic.img;
  if (best > 0) { const l = listen[best]; img = l[Math.floor(a.walk * l.length / WALK_FRAMES) % l.length].img; }
  const w = img.naturalWidth * r * s, hh = img.naturalHeight * r * s;
  const Fix = schaut * L.F[0], Fiy = L.F[1], Dix = schaut * L.D[0], Diy = L.D[1];
  // Ankerpunkt (Füße) im Bild: normales Bild wie bisher unten Mitte, die anderen an der Fuß-Seite
  const ax = best === 0 ? w / 2 : w / 2 + Dix * w / 2, ay = best === 0 ? hh * m.boden : hh / 2 + Diy * hh / 2;
  // Liegt sie genau in einer Lage oder um 90°/180° gedreht, wird gerade (scharf) gezeichnet
  const q = Math.round(bestRho / LAGE_VIERTEL);
  const scharf = squash > 0.98 && Math.abs(bestRho - q * LAGE_VIERTEL) < 0.07;
  const rho = scharf ? q * LAGE_VIERTEL : bestRho;
  const co = Math.round(Math.cos(rho) * 1e6) / 1e6, si = Math.round(Math.sin(rho) * 1e6) / 1e6;
  const hs = bestH * squash;
  if (scharf) {
    g.setTransform(co * hs, si * hs, -si, co, Math.round(sx), Math.round(sy));
    g.imageSmoothingEnabled = false;
    g.drawImage(getoent(img), Math.round(-ax), Math.round(-ay), Math.round(w), Math.round(hh));
  } else {
    g.setTransform(co * hs, si * hs, -si, co, sx, sy);
    drawSmooth(g, grossesBild(img, 8), -ax, -ay, w, hh);
  }
  // Maul (für das, was sie trägt) im selben Bild-Raum
  if (best === 0) return [m.maul[0] * w - ax, m.maul[1] * hh - ay];
  return [w / 2 + Fix * w * 0.42 - ax, hh / 2 + Fiy * hh * 0.42 - ay];
}

// Brut und Futter, die am Boden liegen
function drawItems(g, cam, cw, ch, now) {
  const s = cam.zoom, k = s / SPRITE_RES;
  for (const list of [colony.waste, colony.food, colony.prey, colony.brood]) {
    for (const it of list) {
      if (it.by) continue;
      if (it.kind === 'corpse') {   // eigenes „tot“-Bild?
        const b = leichenBild(it);
        if (b) {
          const sx = (it.x + 0.5 - cam.x) * s + cw / 2, sy = (it.y + 1 - cam.y) * s + ch / 2;
          if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) continue;
          g.save(); g.translate(sx, sy); drawAntPicture(g, b, s); g.restore();
          continue;
        }
      }
      const img = itemImage(it, now), sc = itemScale(it), size = img.width * k * sc;
      const sx = (it.x + 0.5 - cam.x) * s + cw / 2;
      const sy = (it.y + 1 - cam.y) * s + ch / 2 - ITEM_HALF[it.kind] * ITEM_SCALE * k * sc;
      if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
      blit(g, img, sx - size / 2, sy - size / 2, size, size);
    }
  }
}

// Echte Zeit seit dem letzten Bild (nicht Spielzeit): Drehen und Umdrehen im Bild laufen damit auch im
// Zeitraffer ruhig und weich, statt mehrmals pro Sekunde hin- und herzuflackern.
let bildDt = 1 / 60, letztesBild = 0;

// Alle Kolonien nacheinander zeichnen
function drawAnts(g, cam, cw, ch) {
  const jetzt = performance.now();
  bildDt = letztesBild ? Math.min(0.1, (jetzt - letztesBild) / 1000) : 1 / 60;
  letztesBild = jetzt;
  fuerJedeKolonie(() => drawAntsEiner(g, cam, cw, ch));
  if (typeof drawHochzeit === 'function') drawHochzeit(g, cam, cw, ch, jetzt);
}
function drawAntsEiner(g, cam, cw, ch) {
  const now = performance.now();
  g.imageSmoothingEnabled = false;
  drawPlants(g, cam, cw, ch, now);
  drawItems(g, cam, cw, ch, now);
  if (typeof drawHonigtoepfe === 'function') drawHonigtoepfe(g, cam, cw, ch, now);
  for (const e of enemies) if (e.type === 'spider') drawSpider(g, e, cam, cw, ch, now);
  for (const a of ants) drawAnt(g, a, cam, cw, ch, now);
  for (const e of enemies) if (e.type === 'raider') drawAnt(g, e, cam, cw, ch, now);
  g.setTransform(1, 0, 0, 1, 0, 0);
}

// Eine Ameise zeichnen. Statt save/translate/rotate/scale/restore wird die Lage mit einem einzigen
// setTransform gesetzt – bei 1000 Ameisen spart das tausende Aufrufe pro Bild.
function drawAnt(g, a, cam, cw, ch, now) {
  const s = cam.zoom;
  const k = s / SPRITE_RES;   // Sprite-Pixel → Bildschirm
  // Lage in der Welt (ohne neues Array, das spart Müll für den Speicher-Aufräumer)
  let fx = a.x, fy = a.y;
  if (a.path && a.pi < a.path.length) {
    const n = a.path[a.pi];
    fx += (n % W - a.x) * a.t;
    fy += (((n / W) | 0) - a.y) * a.t;
  }
  if (a.hop) fy += a.hop;   // weiches Nachgleiten nach einem Sprung (verschüttet / heruntergefallen)
  // Bild-Drehung (a.vr) folgt der gerechneten Drehung weich; Blickrichtung (a.vf) wechselt erst, wenn die
  // Ameise wirklich eine Weile andersherum läuft
  const rechenWinkel = a.tx !== undefined ? Math.atan2(a.ty, a.tx) : a.rot;
  if (a.vr === undefined) { a.vr = rechenWinkel; a.vf = a.face; a.vfZeit = 0; a.vdreh = 0; }
  a.vr += angleTo(a.vr, rechenWinkel) * Math.min(1, bildDt * 14);
  if (a.face !== a.vf) {
    a.vfZeit += bildDt;
    if (a.vfZeit > 0.15) { a.vf = a.face; a.vfZeit = 0; a.vdreh = 0.2; }
  } else a.vfZeit = 0;
  if (a.vdreh > 0) a.vdreh = Math.max(0, a.vdreh - bildDt);
  // Beim Fühler-Kontakt und Schnuppern wackelt der Körper ein wenig (Kopf tastet hin und her)
  const wack = a.pause > 0 ? Math.sin(now / 65 + (a.ph || 0)) * 0.08 : 0;
  const cr = Math.cos(a.vr + wack), sr = Math.sin(a.vr + wack);
  // Füße auf den Boden setzen: halbe Zelle in Richtung Boden verschieben; im Kampf zappeln sie hin und her
  const jit = a.foe ? Math.sin(now / 25 + a.walk) * 0.3 : 0;
  const sx = (fx + 0.5 - sr * 0.5 + jit - cam.x) * s + cw / 2, sy = (fy + 0.5 + cr * 0.5 - cam.y) * s + ch / 2;
  if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) return;
  // Beim Umdrehen wird der Körper kurz schmal (dreht sich zu uns und wieder weg)
  const squash = a.vdreh > 0 ? Math.max(0.15, Math.abs(a.vdreh / 0.2 * 2 - 1)) : 1;
  const f = a.vf * squash;
  g.setTransform(cr * f, sr * f, -sr, cr, sx, sy);
  // Weicher Schatten unter der Ameise: hebt sie vom Boden ab (nur nah dran, sonst unsichtbar klein)
  if (s >= 4) {
    const sw = s * casteLook(a.art, a.caste).size * 2.6;
    g.drawImage(antShadow, -sw / 2, -sw * 0.14, sw, sw * 0.32);
  }
  const pic = a.art && ameisenBild(a, now);
  let mx, my;   // Maul: hier sitzt, was sie trägt
  if (pic) {
    [mx, my] = drawAntPNG(g, a, pic, s, sx, sy, cr, sr, a.vf, squash);
  } else {
    const img = spritesFor(a.art, a.caste)[a.carry ? 1 : 0][Math.floor(a.walk) % WALK_FRAMES];
    const size = img.width * k;
    // Nah dran (und ohne Nacht-Tönung des Atlas) glatt gedreht wie die eigenen Bilder, sonst schnell aus dem Atlas
    if (k > 1.5) drawSmooth(g, grossesBild(img, 4), -size / 2, -Math.round(img.width * 0.62) * k, size, size);
    else blit(g, img, -size / 2, -Math.round(img.width * 0.62) * k, size, size);
    const u = SPRITE_RES * casteLook(a.art, a.caste).size * k;
    mx = 1.75 * u; my = -0.8 * u;
  }
  if (a.load) {   // Futter oder Brut zwischen den Kiefern
    const li = itemImage(a.load, now), sc = 0.85 * itemScale(a.load), size = li.width * k * sc;
    blit(g, li, mx - size / 2, my - size / 2, size, size);
  } else if (pic && a.carry && !animBilder(a.art, a.caste, 'seite', 'tragen', false)) {
    // eigenes Bild ohne „tragen“: Sandkorn ans Maul malen
    const sand = itemImage({ kind: 'crumb' }, now), size = sand.width * k * 0.7;
    blit(g, sand, mx - size / 2, my - size / 2, size, size);
  }
}

function drawSpider(g, e, cam, cw, ch, now) {
  const s = cam.zoom, k = s / SPRITE_RES;
  const jit = e.foe ? Math.sin(now / 30) * 0.3 : 0;
  const sx = (e.x + 0.5 + jit - cam.x) * s + cw / 2, sy = (e.y + 1 - cam.y) * s + ch / 2;
  if (sx < -200 || sy < -200 || sx > cw + 200 || sy > ch + 200) return;
  const img = spiderSprites[Math.floor(e.walk) % spiderSprites.length];
  g.save();
  g.translate(sx, sy);
  g.scale(e.face, 1);
  blit(g, img, -img.width * k / 2, -SPIDER_GROUND * k, img.width * k, img.height * k);
  g.restore();
}

// ---------- Bildschirm ----------

function render(screenCtx, cw, ch, cam) {
  if (world.dirty) redrawTerrain();
  sceneCtx.clearRect(0, 0, W, H);
  drawSkyForeground(sceneCtx);
  sceneCtx.drawImage(terrain, 0, 0);
  drawSources(sceneCtx);
  if (typeof lebenZeichnen === 'function') lebenZeichnen(sceneCtx);   // Regenwürmer, Engerlinge, Staub (leben.js)
  if (typeof wetterBildSchritt === 'function') {
    wetterBildSchritt();
    wasserZeichnen(sceneCtx);    // Wasser in den Gängen (wasser.js)
    wetterBoden(sceneCtx);       // nasse Erde, Schneedecke (wetter.js)
    tiereVorne(sceneCtx);        // Blattläuse, Marienkäfer, Vögel, Blätter (tiere.js)
  }
  applyLight(sceneCtx, W, H);
  drawSkyBackground(offCtx, performance.now());
  if (typeof wetterHimmel === 'function') wetterHimmel(offCtx);   // Regenwolken-Decke
  offCtx.drawImage(scene, 0, 0);

  screenCtx.fillStyle = '#140d08';
  screenCtx.fillRect(0, 0, cw, ch);
  const s = cam.zoom;
  screenCtx.imageSmoothingEnabled = false;
  screenCtx.drawImage(off, cw / 2 - cam.x * s, ch / 2 - cam.y * s, W * s, H * s);

  // Tagsüber gibt es keine Licht-Tönung: dann die Ameisen direkt auf den Bildschirm.
  // Nachts auch, aber aus der getönten Atlas-Kopie (siehe sprites.js). Nur wenn eigene Bilder (PNG)
  // im Spiel sind, braucht es die Extra-Ebene, die alles auf einmal tönt.
  // Nachts werden alle Bilder einzeln getönt (Atlas-Kopie bzw. getoent()), ohne Extra-Ebene.
  const light = skyColors(sky.time).light;
  spriteTint = light[3] <= 0.005 ? null : light;
  drawAnts(screenCtx, cam, cw, ch);
  spriteTint = null;
  renderVorne(screenCtx, cw, ch, cam);
}

// Über allem: Regen, Schnee, Blitze, Glühwürmchen
function renderVorne(g, cw, ch, cam) {
  if (typeof wetterVorne !== 'function') return;
  // Nur über der Welt zeichnen: ganz herausgezoomt fiel der Regen sonst auch über den dunklen Rand
  const z = cam.zoom, ox = cw / 2 - cam.x * z, oy = ch / 2 - cam.y * z;
  g.save();
  g.beginPath();
  const x0 = Math.max(0, ox), y0 = Math.max(0, oy);
  g.rect(x0, y0, Math.min(cw, ox + W * z) - x0, Math.min(ch, oy + H * z) - y0);
  g.clip();
  gluehZeichnen(g, cw, ch, cam);
  wetterVorne(g, cw, ch, cam);
  g.restore();
}

// Gibt es eigene Ameisen- oder Pflanzenbilder?
const eigeneBilderDa = () => Object.keys(BILDER.ameisen).length > 0 || Object.keys(BILDER.pflanzen).length > 0;
