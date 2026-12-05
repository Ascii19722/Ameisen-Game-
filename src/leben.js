'use strict';

// Leben im Boden (nur zum Anschauen, ohne Einfluss aufs Spiel):
//   Regenwürmer  – kriechen langsam und schlängelnd durch die Erde, weichen Gängen und Steinen aus
//   Engerlinge   – dicke, eingerollte Käferlarven, die in der Erde schlafen und atmen
//   Staub        – Krümel spritzen, wenn eine Ameise Sand abbeißt
// Alles wird in Welt-Auflösung in die Szene gemalt (ein Pixel = eine Zelle) und deshalb nachts mit getönt.

const wuermer = [];
const engerlinge = [];
const staub = [];
let lebenSeed = -1;
let lebenZeit = 0;

const istErde = (x, y) => {
  x = Math.round(x); y = Math.round(y);
  return x > 2 && x < W - 3 && y > world.surface[x] + 5 && y < H - 4 && world.cells[y * W + x] === SAND;
};
// Erde und nicht direkt neben einem Gang (dort würde der Wurm hineinfallen)
const wurmFrei = (x, y) => istErde(x, y) && istErde(x + 2, y) && istErde(x - 2, y) && istErde(x, y + 2) && istErde(x, y - 2);

function lebenAnlegen() {
  lebenSeed = world.seed;
  wuermer.length = 0;
  engerlinge.length = 0;
  staub.length = 0;
  for (let n = 0, tries = 0; n < Math.round(7 * W / 480) && tries < 500; tries++) {
    const x = rand(10, W - 10), y = rand(SURFACE_Y + 12, H - 30);
    if (!wurmFrei(x, y)) continue;
    const dir = rand(0, 6.28), len = randInt(9, 14), segs = [];
    for (let k = 0; k < len; k++) segs.push([x - Math.cos(dir) * k, y - Math.sin(dir) * k]);
    wuermer.push({ segs, dir, v: rand(0.8, 1.4), ph: rand(0, 6.28), seite: 1, ruhe: 0 });
    n++;
  }
  for (let n = 0, tries = 0; n < Math.round(3 * W / 480) && tries < 300; tries++) {
    const x = randInt(10, W - 10), y = randInt(SURFACE_Y + 6, SURFACE_Y + 70);
    if (!wurmFrei(x, y)) continue;
    engerlinge.push({ x, y, s: Math.random() < 0.5 ? 1 : -1, ph: rand(0, 6.28) });
    n++;
  }
}

function lebenSchritt(dt) {
  if (lebenSeed !== world.seed) lebenAnlegen();
  lebenZeit += dt;
  for (const w of wuermer) wurmSchritt(w, dt);
}

function wurmSchritt(w, dt) {
  if (w.ruhe > 0) { w.ruhe -= dt; return; }
  if (Math.random() < dt * 0.02) { w.ruhe = rand(3, 10); return; }   // macht mal Pause
  const h = w.segs[0];
  // schlängeln + Ziel: nicht zu weit nach oben/unten
  w.dir += Math.sin(lebenZeit * 0.9 + w.ph) * 0.6 * dt + rand(-0.3, 0.3) * dt;
  const vx = Math.cos(w.dir), vy = Math.sin(w.dir);
  // vorne tasten: Gang, Stein oder Oberfläche → zur Seite abbiegen
  if (!wurmFrei(h[0] + vx * 2.5, h[1] + vy * 2.5)) {
    w.dir += w.seite * 1.6 * dt;
    w.stau = (w.stau || 0) + dt;
    if (w.stau > 4) { w.segs.reverse(); w.dir = Math.atan2(w.segs[0][1] - w.segs[1][1], w.segs[0][0] - w.segs[1][0]); w.stau = 0; w.seite = -w.seite; }
    return;
  }
  if (w.stau) { w.stau = Math.max(0, w.stau - dt); if (!w.stau && Math.random() < 0.3) w.seite = -w.seite; }
  // Wurm zieht sich zusammen und streckt sich (Kriechwelle): Tempo pulsiert
  const v = w.v * (0.4 + 0.6 * Math.max(0, Math.sin(lebenZeit * 2.2 + w.ph)));
  h[0] += vx * v * dt;
  h[1] += vy * v * dt;
  // Glieder folgen dem Kopf mit festem Abstand
  for (let k = 1; k < w.segs.length; k++) {
    const p = w.segs[k - 1], q = w.segs[k];
    const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1;
    q[0] = p[0] + dx / d * 0.9;
    q[1] = p[1] + dy / d * 0.9;
  }
}

// Krümel spritzen beim Abbeißen (an der Stelle x, y, Farbe vom Boden dort)
function staubWolke(x, y, n) {
  if (staub.length > 220) return;
  const xi = Math.max(0, Math.min(W - 1, Math.round(x))), yi = Math.max(0, Math.min(H - 1, Math.round(y)));
  const L = schichtenAn(xi)[layerOf(xi, yi)];
  for (let k = 0; k < Math.min(4, 1 + (n >> 2)); k++) {
    const c = Math.random() < 0.5 ? L[1] : L[0];
    staub.push({ x: x + rand(-0.5, 0.5), y: y + rand(-0.5, 0.5), vx: rand(-7, 7), vy: rand(-9, -2), t: rand(0.35, 0.7),
      farbe: `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` });
  }
}

let lebenLetztes = 0;
function lebenZeichnen(g) {
  const jetzt = performance.now();
  const dt = lebenLetztes ? Math.min(0.1, (jetzt - lebenLetztes) / 1000) : 0;
  lebenLetztes = jetzt;
  if (lebenSeed !== world.seed) lebenAnlegen();
  const c = world.cells;
  // Regenwürmer: rosa, Gürtel (Clitellum) heller, Kopf dunkler. Nur dort sichtbar, wo Erde ist
  // (über einem Gang sieht es aus, als krieche er dahinter).
  for (const w of wuermer) {
    const n = w.segs.length;
    for (let k = n - 1; k >= 0; k--) {
      const x = Math.round(w.segs[k][0]), y = Math.round(w.segs[k][1]);
      if (x < 0 || y < 0 || x >= W || y >= H || c[y * W + x] !== SAND) continue;
      g.fillStyle = k === 0 ? '#a8606a' : k === 3 || k === 4 ? '#e09a8c' : k % 3 === 0 ? '#b8707a' : '#cc8a8e';
      g.fillRect(x, y, 1, 1);
    }
  }
  // Engerlinge: weißlich, eingerollt wie ein C, brauner Kopf, atmen (ein Pixel geht hin und her)
  for (const e of engerlinge) {
    if (c[e.y * W + e.x] !== SAND) continue;
    const atem = Math.sin(lebenZeit * 1.3 + e.ph) > 0 ? 1 : 0;
    g.fillStyle = '#eee2c8';
    g.fillRect(e.x - 1, e.y - 1, 3, 1);
    g.fillRect(e.x - 2 * e.s, e.y, 1, 1 + atem);
    g.fillRect(e.x - 1, e.y + 1 + atem, 3, 1);
    g.fillStyle = '#d8c6a0';
    g.fillRect(e.x, e.y - 1, 1, 1);
    g.fillStyle = '#a0643a';   // Kopf
    g.fillRect(e.x + 2 * e.s, e.y - 1, 1, 2);
  }
  // Staub
  for (let k = staub.length - 1; k >= 0; k--) {
    const p = staub[k];
    p.t -= dt;
    if (p.t <= 0) { staub[k] = staub[staub.length - 1]; staub.pop(); continue; }
    p.vy += 40 * dt;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    if (solidAt(Math.round(nx), Math.round(ny))) { p.vx *= -0.3; p.vy *= -0.3; }
    else { p.x = nx; p.y = ny; }
    g.fillStyle = p.farbe;
    g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
}
