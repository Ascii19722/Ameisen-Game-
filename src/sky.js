'use strict';

// Himmel, Wald, Wolken und Tag/Nacht. Alles nur Optik, ohne Einfluss auf die Ameisen.

const DAY_LENGTH = 300;   // Sekunden Spielzeit für einen ganzen Tag (bei Tempo 1×)
const FOREST_SCALE = W / 320;   // mehr Bäume und Wolken in der breiteren Welt

const sky = {
  time: 0.4,              // 0 = Mitternacht, 0.25 Sonnenaufgang, 0.5 Mittag, 0.75 Sonnenuntergang
  day: 1,
  stars: [],
  clouds: [],
  forest: null,           // Bild mit Bäumen, Halmen, Blumen, Büschen und Gras
};

// Farben über den Tag: [Zeit, Himmel oben, Himmel am Horizont, Licht-Tönung (r,g,b,Stärke)]
// Tagsüber der warme lila-orange Himmel wie im Vorbild.
const SKY_KEYS = [
  [0.00, [12, 12, 32],   [36, 32, 64],    [14, 16, 48, 0.50]],
  [0.20, [28, 24, 58],   [78, 56, 92],    [24, 22, 62, 0.40]],
  [0.27, [80, 58, 108],  [246, 160, 112], [255, 140, 90, 0.10]],
  [0.35, [88, 62, 106],  [240, 164, 118], [255, 255, 255, 0.0]],
  [0.50, [98, 76, 126],  [244, 178, 132], [255, 255, 255, 0.0]],
  [0.65, [88, 62, 106],  [240, 164, 118], [255, 255, 255, 0.0]],
  [0.75, [64, 40, 82],   [236, 124, 88],  [255, 110, 70, 0.12]],
  [0.80, [28, 24, 58],   [78, 52, 88],    [24, 22, 62, 0.40]],
  [1.00, [12, 12, 32],   [36, 32, 64],    [14, 16, 48, 0.50]],
];

const lerp = (a, b, k) => a + (b - a) * k;
const lerpArr = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

function skyColors(t) {
  let k = 0;
  while (k < SKY_KEYS.length - 2 && SKY_KEYS[k + 1][0] <= t) k++;
  const a = SKY_KEYS[k], b = SKY_KEYS[k + 1];
  const f = (t - a[0]) / (b[0] - a[0]);
  return { top: lerpArr(a[1], b[1], f), horizon: lerpArr(a[2], b[2], f), light: lerpArr(a[3], b[3], f) };
}

// Wie dunkel ist es? 0 = Tag, 1 = tiefe Nacht
function nightness(t) {
  const d = Math.abs(t - 0.5);        // 0 mittags, 0.5 um Mitternacht
  return Math.max(0, Math.min(1, (d - 0.24) / 0.06));
}

const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

// ---------- Erzeugen ----------

function generateSky() {
  sky.stars = [];
  for (let k = 0; k < 80; k++) {
    sky.stars.push({ x: randInt(0, W - 1), y: randInt(0, SURFACE_Y - 20), b: rand(0.4, 1), p: rand(0, 6.28) });
  }
  sky.clouds = [];
  for (let k = 0; k < 6 * FOREST_SCALE; k++) sky.clouds.push(makeCloud(rand(0, W)));
  sky.forest = makeForest();
}

// Wolke aus runden weißen Bällchen
function makeCloud(x) {
  const w = randInt(18, 34), h = 12;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const puffs = [];
  const n = randInt(3, 6);
  for (let k = 0; k < n; k++) {
    const r = rand(2.2, 3.8);
    puffs.push({ x: lerp(r + 1, w - r - 1, n === 1 ? 0.5 : k / (n - 1)) + rand(-1, 1), y: h - r - 1 - rand(0, 3), r });
  }
  for (let y = 0; y < h; y++) {
    for (let xx = 0; xx < w; xx++) {
      for (const p of puffs) {
        const dx = xx + 0.5 - p.x, dy = y + 0.5 - p.y;
        const d = Math.hypot(dx, dy);
        if (d > p.r) continue;
        g.fillStyle = d > p.r - 1 && dy > 0 ? 'rgb(228,222,226)' : 'rgb(252,250,246)';
        g.fillRect(xx, y, 1, 1);
        break;
      }
    }
  }
  return { img: c, x, y: rand(Math.max(1, SURFACE_Y - 75), SURFACE_Y - 52), speed: rand(0.8, 2.4) };
}

function pix(g, col, x, y) {
  g.fillStyle = css(col);
  g.fillRect(x, y, 1, 1);
}

function fillCircle(g, cx, cy, r, colorAt) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r * r) continue;
      pix(g, colorAt(dx / r, dy / r), x, y);
    }
  }
}

// Wald in mehreren Schichten: hinten blass, vorne kräftig grün.
const FOREST_LAYERS = [
  { crown: [196, 178, 120], trunk: [206, 150, 116], count: 22, r: [7, 11], h: [26, 34] },
  { crown: [164, 170, 104], trunk: [176, 120, 92],  count: 18, r: [7, 11], h: [22, 32] },
  { crown: [128, 160, 88],  trunk: [134, 92, 66],   count: 14, r: [6, 10], h: [18, 30] },
];

// Hintergrund (Bäume, Pflanzen, Grasstreifen) – für jeden Lebensraum eigener Maler (siehe lebensraeume.js)
function makeForest() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const stuecke = typeof biomStuecke === 'function' ? biomStuecke() : [{ a: 0, b: W, name: 'wald' }];
  for (const st of stuecke) (HINTERGRUND_MALER[st.name] || malWald)(g, st.a, st.b);
  return c;
}

function malWald(g, a, b) {
  const ground = SURFACE_Y, FOREST_SCALE = (b - a) / 320;

  FOREST_LAYERS.forEach((L, li) => {
    for (let k = 0; k < L.count * FOREST_SCALE; k++) {
      const x = rand(a - 6, b + 6);
      const r = rand(L.r[0], L.r[1]);
      const cy = ground - rand(L.h[0], L.h[1]);
      // dünner Stamm
      g.fillStyle = css(L.trunk);
      g.fillRect(Math.round(x), Math.round(cy), li === 2 ? 2 : 1, ground - Math.round(cy));
      // Krone aus 1–3 Kreisen, oben links etwas heller
      const blobs = randInt(1, 3);
      for (let b = 0; b < blobs; b++) {
        const bx = x + rand(-r * 0.5, r * 0.5), by = cy + rand(-r * 0.3, r * 0.2), br = r * rand(0.7, 1);
        fillCircle(g, bx, by, br, (dx, dy) =>
          dx + dy < -0.9 ? L.crown.map(v => v + 10) : (dx + dy > 0.9 ? L.crown.map(v => v - 10) : L.crown));
      }
    }
  });

  // ein paar kräftig grüne Bäume ganz vorne
  for (let k = 0; k < 3 * FOREST_SCALE; k++) {
    const x = rand(a + 10, b - 10), r = rand(6, 9), cy = ground - rand(28, 36);
    g.fillStyle = 'rgb(104,70,50)';
    g.fillRect(Math.round(x), Math.round(cy), 2, ground - Math.round(cy));
    for (let b = 0; b < 3; b++) {
      fillCircle(g, x + rand(-r * 0.6, r * 0.6), cy + rand(-r * 0.4, r * 0.3), r * rand(0.7, 1), (dx, dy) =>
        dx + dy < -0.8 ? [96, 172, 84] : (dx + dy > 0.8 ? [58, 128, 62] : [74, 150, 72]));
    }
    // kleine helle Früchte/Blätter
    for (let s = 0; s < 4; s++) pix(g, [196, 226, 160], Math.round(x + rand(-r, r)), Math.round(cy + rand(-r * 0.6, r * 0.6)));
  }

  // gelbe Halme im Zickzack
  for (let k = 0; k < 14 * FOREST_SCALE; k++) {
    let x = Math.round(rand(a, b)), y = ground - 1;
    const hgt = randInt(10, 22);
    for (let s = 0; s < hgt; s++) {
      pix(g, s > hgt - 6 ? [236, 214, 72] : [196, 186, 70], x, y - s);
      if (s % 4 === 3) x += Math.random() < 0.5 ? -1 : 1;
    }
  }

  // Pusteblumen: dünner Stiel mit weißer Kugel
  for (let k = 0; k < 7 * FOREST_SCALE; k++) {
    const x = Math.round(rand(a, b)), hgt = randInt(9, 16);
    g.fillStyle = 'rgb(108,150,80)';
    g.fillRect(x, ground - hgt, 1, hgt);
    fillCircle(g, x + 0.5, ground - hgt, 1.8, () => [246, 244, 236]);
  }

  // Büsche am Boden
  for (let k = 0; k < 9 * FOREST_SCALE; k++) {
    const x = rand(a, b), r = rand(2.5, 4.5);
    fillCircle(g, x, ground - r * 0.5, r, (dx, dy) => dy < -0.4 ? [78, 154, 74] : [56, 126, 60]);
    if (Math.random() < 0.6) pix(g, [230, 236, 220], Math.round(x), Math.round(ground - r));
  }

  // Grasstreifen mit Halmen und kleinen weißen Blüten
  for (let x = a; x < b; x++) {
    pix(g, [64, 128, 52], x, ground - 1);
    const hgt = randInt(0, 3);
    const col = [[72, 140, 56], [96, 166, 70], [58, 118, 48]][randInt(0, 2)];
    for (let s = 1; s <= hgt; s++) pix(g, col, x, ground - 1 - s);
    if (Math.random() < 0.05) {
      pix(g, [90, 150, 70], x, ground - 2);
      pix(g, [90, 150, 70], x, ground - 3);
      pix(g, [250, 250, 244], x, ground - 4);
    }
  }
}


// Blasser Baum im Hintergrund (Krone aus Kreisen)
function blasserBaum(g, x, ground, r, h, crown, trunk, dick = 1) {
  const cy = ground - h;
  g.fillStyle = css(trunk);
  g.fillRect(Math.round(x), Math.round(cy), dick, ground - Math.round(cy));
  for (let k = 0; k < randInt(1, 3); k++) {
    fillCircle(g, x + rand(-r * 0.5, r * 0.5), cy + rand(-r * 0.3, r * 0.2), r * rand(0.7, 1), (dx, dy) =>
      dx + dy < -0.9 ? crown.map(v => v + 10) : (dx + dy > 0.9 ? crown.map(v => v - 10) : crown));
  }
}

// WIESE (Feuerameise): offenes Grasland, nur ein paar ferne Bäume, hohes Gras und Wildblumen
function malWiese(g, a, b) {
  const ground = SURFACE_Y, n = (b - a) / 320;
  for (let k = 0; k < 6 * n; k++) blasserBaum(g, rand(a, b), ground, rand(5, 8), rand(14, 22), [190, 178, 122], [200, 150, 118]);
  for (let k = 0; k < 3 * n; k++) blasserBaum(g, rand(a, b), ground, rand(5, 8), rand(12, 18), [158, 168, 102], [170, 120, 92]);
  // sanfte Hügelkette ganz hinten
  for (let x = a; x < b; x++) {
    const h = 6 + Math.sin(x * 0.03) * 3 + Math.sin(x * 0.011 + 2) * 4;
    g.fillStyle = 'rgb(176,180,112)';
    g.fillRect(x, ground - h, 1, h);
  }
  // hohes Gras: grüne und gelbe Halme, leicht gebogen
  for (let k = 0; k < 90 * n; k++) {
    let x = Math.round(rand(a, b));
    const hgt = randInt(5, 14), col = Math.random() < 0.3 ? [214, 196, 86] : [[88, 152, 64], [110, 170, 72], [72, 136, 56]][randInt(0, 2)];
    for (let s = 0; s < hgt; s++) {
      pix(g, col, x, ground - 1 - s);
      if (s % 5 === 4) x += Math.random() < 0.5 ? -1 : 1;
    }
  }
  // Wildblumen: rot, gelb, lila, weiß
  for (let k = 0; k < 26 * n; k++) {
    const x = Math.round(rand(a, b)), hgt = randInt(5, 12);
    g.fillStyle = 'rgb(96,148,70)';
    g.fillRect(x, ground - hgt, 1, hgt);
    const f = [[226, 72, 58], [244, 206, 70], [168, 108, 196], [246, 244, 236]][randInt(0, 3)];
    pix(g, f, x, ground - hgt - 1); pix(g, f, x - 1, ground - hgt); pix(g, f, x + 1, ground - hgt);
    pix(g, [250, 230, 120], x, ground - hgt);
  }
  // Grasnarbe
  for (let x = a; x < b; x++) {
    pix(g, [86, 146, 58], x, ground - 1);
    for (let s = 1; s <= randInt(1, 4); s++) pix(g, [[96, 160, 64], [118, 176, 74], [80, 140, 56]][randInt(0, 2)], x, ground - 1 - s);
  }
}

// WÜSTE (Honigameise): Tafelberge in der Ferne, Säulenkakteen, Feigenkakteen, trockene Büsche, Sand
function malWueste(g, a, b) {
  const ground = SURFACE_Y, n = (b - a) / 320;
  // Tafelberge (flache rote Felsen) ganz hinten
  for (let k = 0; k < 3 * n; k++) {
    const x0 = rand(a - 20, b), w = rand(30, 70), h = rand(12, 24);
    for (let x = Math.round(x0); x < x0 + w; x++) {
      if (x < a || x >= b) continue;
      const rand2 = Math.min(x - x0, x0 + w - x);
      const hh = Math.min(h, rand2 * 1.4);
      g.fillStyle = 'rgb(222,160,118)';
      g.fillRect(x, ground - hh, 1, hh);
      if (hh >= h - 1) { g.fillStyle = 'rgb(236,184,140)'; g.fillRect(x, ground - hh, 1, 2); }
    }
  }
  // Dünen
  for (let x = a; x < b; x++) {
    const h = 4 + Math.sin(x * 0.045) * 2.5 + Math.sin(x * 0.017 + 1) * 3;
    g.fillStyle = 'rgb(230,196,140)';
    g.fillRect(x, ground - h, 1, h);
  }
  // Säulenkakteen (Saguaro) mit Armen
  for (let k = 0; k < 7 * n; k++) {
    const x = Math.round(rand(a + 4, b - 4)), h = randInt(14, 30), dunkel = Math.random() < 0.5;
    const c1 = dunkel ? [70, 128, 72] : [96, 150, 84], c2 = [54, 104, 60];
    g.fillStyle = css(c1); g.fillRect(x, ground - h, 3, h);
    g.fillStyle = css(c2); g.fillRect(x + 2, ground - h + 1, 1, h - 1);
    for (const sd of [-1, 1]) {
      if (Math.random() < 0.3) continue;
      const ay = ground - randInt(Math.round(h * 0.35), Math.round(h * 0.7)), ah = randInt(4, 8);
      const ax = sd < 0 ? x - 3 : x + 3;
      g.fillStyle = css(c1); g.fillRect(Math.min(ax, x), ay, 3, 2); g.fillRect(ax + (sd < 0 ? 0 : 1), ay - ah, 2, ah);
    }
    pix(g, [246, 232, 160], x + 1, ground - h - 1);   // kleine Blüte oben
  }
  // Feigenkakteen: runde Scheiben übereinander
  for (let k = 0; k < 10 * n; k++) {
    const x = rand(a + 3, b - 3);
    for (let s = 0; s < randInt(2, 4); s++) {
      const px = x + rand(-3, 3), py = ground - 2 - s * 2.5 - rand(0, 1.5);
      fillCircle(g, px, py, rand(1.6, 2.4), (dx, dy) => dx + dy < -0.5 ? [124, 168, 96] : [92, 140, 78]);
    }
    if (Math.random() < 0.5) pix(g, [222, 64, 96], Math.round(x), Math.round(ground - 9));
  }
  // trockene Büsche (graugrün) und dürre Halme
  for (let k = 0; k < 14 * n; k++) {
    const x = rand(a, b), r = rand(1.8, 3.4);
    fillCircle(g, x, ground - r * 0.6, r, (dx, dy) => dy < -0.3 ? [150, 156, 110] : [122, 128, 92]);
  }
  for (let k = 0; k < 30 * n; k++) {
    const x = Math.round(rand(a, b)), hgt = randInt(2, 6);
    for (let s = 0; s < hgt; s++) pix(g, [206, 184, 120], x + (s > 2 ? 1 : 0), ground - 1 - s);
  }
  // Sandboden mit Kieseln
  for (let x = a; x < b; x++) {
    pix(g, [214, 180, 126], x, ground - 1);
    if (Math.random() < 0.3) pix(g, [226, 194, 140], x, ground - 2);
    if (Math.random() < 0.04) pix(g, [150, 132, 116], x, ground - 2);
  }
}

// REGENWALD (Bullet-Ameise): Riesenbäume mit Brettwurzeln, Lianen, Farne, große Blätter, dunkles Grün
function malRegenwald(g, a, b) {
  const ground = SURFACE_Y, n = (b - a) / 320;
  // dichtes Blätterdach hinten (dunstig)
  for (let k = 0; k < 40 * n; k++) blasserBaum(g, rand(a - 6, b + 6), ground, rand(8, 13), rand(34, 52), [104, 140, 92], [118, 100, 78]);
  for (let k = 0; k < 26 * n; k++) blasserBaum(g, rand(a - 6, b + 6), ground, rand(8, 12), rand(28, 44), [72, 118, 70], [96, 76, 58], 2);
  // Riesenbäume vorne: dicker Stamm, Brettwurzeln, Krone weit oben
  // Am Nest der Bullet-Ameisen steht immer ein Urwaldriese – sie wohnen zwischen seinen Brettwurzeln
  const nestBaeume = (typeof kolonien !== 'undefined' ? kolonien : [])
    .filter(k => lebensraumVonArt(k.art) === 'regenwald' && k.nest.entranceX >= a && k.nest.entranceX < b)
    .map(k => k.nest.entranceX + 10);
  const baeume = [];
  for (let k = 0; k < 4 * n; k++) baeume.push({ x: Math.round(rand(a + 8, b - 8)), gross: false });
  for (const x of nestBaeume) baeume.push({ x, gross: true });
  for (const { x, gross } of baeume) {
    const top = ground - (gross ? 70 : randInt(48, 62)), d = gross ? 3 : 2, br = gross ? 10 : 6;
    g.fillStyle = 'rgb(92,70,52)'; g.fillRect(x - d, top, 2 * d + 1, ground - top);
    g.fillStyle = 'rgb(118,92,68)'; g.fillRect(x - d, top, 1, ground - top);
    for (let s = 0; s < br; s++) {   // Brettwurzeln: Dreiecke unten am Stamm
      g.fillStyle = s % 3 ? 'rgb(92,70,52)' : 'rgb(108,84,62)';
      g.fillRect(x - d - 1 - (s >> 1), ground - br + s, 1, br - s);
      g.fillRect(x + d + 1 + (s >> 1), ground - br + s, 1, br - s);
    }
    for (let c = 0; c < 4; c++) {
      fillCircle(g, x + rand(-12, 12), top + rand(-3, 5), rand(7, 11), (dx, dy) =>
        dx + dy < -0.8 ? [70, 150, 70] : (dx + dy > 0.8 ? [34, 94, 48] : [50, 122, 58]));
    }
    // Lianen hängen herab
    for (let l = 0; l < 3; l++) {
      let lx = x + randInt(-12, 12);
      const len = randInt(18, 40);
      for (let s = 0; s < len; s++) {
        pix(g, s % 7 === 3 ? [96, 168, 80] : [58, 112, 54], lx, top + 6 + s);
        if (s % 6 === 5) lx += Math.random() < 0.5 ? -1 : 1;
      }
    }
  }
  // Farne und große Blätter am Boden
  for (let k = 0; k < 22 * n; k++) {
    const x = rand(a, b), h = rand(4, 9);
    for (let s = 0; s < h; s++) {
      const w = Math.round((h - s) * 0.6);
      g.fillStyle = s % 2 ? 'rgb(64,138,62)' : 'rgb(48,116,54)';
      g.fillRect(Math.round(x - w), ground - 1 - s, w * 2 + 1, 1);
    }
  }
  for (let k = 0; k < 12 * n; k++) {
    const x = rand(a, b), r = rand(2.5, 4);
    fillCircle(g, x, ground - r - rand(0, 3), r, (dx, dy) => dx < 0 ? [86, 164, 76] : [62, 136, 64]);
    if (Math.random() < 0.3) pix(g, [236, 92, 70], Math.round(x), Math.round(ground - 2 * r - 1));   // rote Blüte
  }
  // Laubstreu am Boden
  for (let x = a; x < b; x++) {
    pix(g, [[84, 62, 40], [62, 104, 50], [110, 78, 48]][randInt(0, 2)], x, ground - 1);
    if (Math.random() < 0.5) pix(g, [52, 108, 52], x, ground - 2);
  }
}

const HINTERGRUND_MALER = { wald: malWald, wiese: malWiese, wueste: malWueste, regenwald: malRegenwald };

// ---------- Ablauf ----------

function updateSky(dt) {
  sky.time += dt / DAY_LENGTH;
  if (sky.time >= 1) { sky.time -= 1; sky.day++; }
  for (const c of sky.clouds) {
    c.x += c.speed * dt;
    if (c.x > W + 2) Object.assign(c, makeCloud(-c.img.width - rand(0, 40)));
  }
}

function clockText() {
  const m = Math.floor(sky.time * 24 * 60);
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(Math.floor(m % 60 / 10) * 10).padStart(2, '0');
  return `${hh}:${mm}`;
}

// ---------- Zeichnen ----------

// Hintergrund: Himmelsverlauf, Sterne, Mond
function drawSkyBackground(g, now) {
  const t = sky.time;
  const col = skyColors(t);
  for (let y = 0; y < SURFACE_Y; y++) {
    const k = Math.min(1, y / (SURFACE_Y - 4));
    g.fillStyle = css(lerpArr(col.top, col.horizon, k));
    g.fillRect(0, y, W, 1);
  }

  const night = nightness(t);
  if (night > 0) {
    for (const s of sky.stars) {
      const a = night * s.b * (0.7 + 0.3 * Math.sin(now * 0.002 + s.p));
      g.fillStyle = `rgba(255,250,225,${a.toFixed(3)})`;
      g.fillRect(s.x, s.y, 1, 1);
    }
    drawMoon(g, (t + 0.5) % 1);
  }
}

function drawMoon(g, t) {
  if (t < 0.2 || t > 0.8) return;
  const p = (t - 0.2) / 0.6;
  const x = lerp(-8, W + 8, p);
  const y = SURFACE_Y - 10 - Math.sin(Math.PI * p) * (SURFACE_Y - 18);
  fillCircle(g, x, y, 3.5, (dx, dy) => (dx > 0.2 && dy < 0.1 ? [204, 206, 214] : [236, 236, 240]));
}

// Wolken und Wald liegen vor dem Himmel, aber hinter dem Boden.
function drawSkyForeground(g) {
  if (typeof wetterWaldZeichnen !== 'function') {   // z. B. im Bau-Editor ohne Wetter
    for (const c of sky.clouds) g.drawImage(c.img, Math.round(c.x), Math.round(c.y));
    g.drawImage(sky.forest, 0, 0);
    return;
  }
  for (const c of sky.clouds) wetterWolkenZeichnen(g, c);   // bei Regen dunkel (wetter.js)
  tiereHinten(g);                                           // ferne Vogelschwärme (tiere.js)
  wetterWaldZeichnen(g);                                    // Wald je Jahreszeit (wetter.js)
}

// Tageslicht über alles legen, was schon auf g gezeichnet ist (nicht über den Himmel).
function applyLight(g, w, h) {
  const l = skyColors(sky.time).light;
  if (l[3] <= 0.005) return;
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(${l[0] | 0},${l[1] | 0},${l[2] | 0},${l[3].toFixed(3)})`;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}
