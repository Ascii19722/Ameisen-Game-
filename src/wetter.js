'use strict';

// WETTER UND JAHRESZEITEN
//
// Jahreszeiten: Frühling → Sommer → Herbst → Winter, je JAHRESZEIT_TAGE Spieltage. Der Wald im Hintergrund
// färbt sich passend (Blüten, Herbstlaub, Schnee) und blendet weich in die nächste Jahreszeit über.
// Im Winter ruhen die Ameisen tief unten im Nest (siehe ruheGrad, ants.js/colony.js), in der Wüste
// nur ein bisschen, im Regenwald gar nicht.
//
// Wetter: Jeder Lebensraum hat sein eigenes Wetter (klar, Wolken, Regen, Gewitter, Schnee). Im Regenwald
// regnet es oft, in der Wüste fast nie, Schnee gibt es nur im Wald und auf der Wiese.
// Starker Regen läuft durch den Eingang ins Nest (siehe wasser.js).
//
// Gezeichnet wird in drei Teilen:
//   wetterHimmel(g)   – Regenwolken-Decke am Himmel (Welt-Auflösung, hinter dem Wald)
//   wetterBoden(g)    – Schneedecke, nasse Erde (Welt-Auflösung, wird nachts mitgetönt)
//   wetterVorne(g…)   – Regen, Schnee, Blitze, Abdunkeln (Bildschirm-Auflösung, über allem)

const JAHRESZEIT_TAGE = 2;
const JAHR_TAGE = JAHRESZEIT_TAGE * 4;
const JAHRESZEITEN = [
  { name: 'Frühling', icon: '🌸' },
  { name: 'Sommer', icon: '☀️' },
  { name: 'Herbst', icon: '🍂' },
  { name: 'Winter', icon: '❄️' },
];
const WETTER_NAMEN = {
  klar: { name: 'Klar', icon: '☀️', nacht: '🌙' },
  wolken: { name: 'Bewölkt', icon: '☁️' },
  regen: { name: 'Regen', icon: '🌧️' },
  gewitter: { name: 'Gewitter', icon: '⛈️' },
  schnee: { name: 'Schnee', icon: '🌨️' },
};
// Wie stark Wolken, Regen und Schnee bei jedem Wetter sind
const WETTER_ZIEL = {
  klar: { wolken: 0, regen: 0, schnee: 0 },
  wolken: { wolken: 0.5, regen: 0, schnee: 0 },
  regen: { wolken: 0.82, regen: 0.6, schnee: 0 },
  gewitter: { wolken: 1, regen: 1, schnee: 0 },
  schnee: { wolken: 0.7, regen: 0, schnee: 0.85 },
};
// Wie oft welches Wetter kommt: je Lebensraum und Jahreszeit (Frühling, Sommer, Herbst, Winter)
const WETTER_CHANCEN = {
  wald: [
    { klar: 4, wolken: 3, regen: 3, gewitter: 0.6 },
    { klar: 5, wolken: 2, regen: 1.5, gewitter: 1.6 },
    { klar: 2.5, wolken: 3, regen: 4, gewitter: 0.4 },
    { klar: 2, wolken: 2, schnee: 5, regen: 0.4 },
  ],
  wiese: [
    { klar: 5, wolken: 3, regen: 2.5, gewitter: 0.6 },
    { klar: 6, wolken: 2, regen: 1.2, gewitter: 1.8 },
    { klar: 3, wolken: 3, regen: 3.5, gewitter: 0.3 },
    { klar: 2.5, wolken: 2, schnee: 4.5, regen: 0.4 },
  ],
  wueste: [
    { klar: 10, wolken: 2, regen: 0.8, gewitter: 0.3 },
    { klar: 12, wolken: 1, regen: 0.2, gewitter: 0.6 },
    { klar: 10, wolken: 2, regen: 0.5, gewitter: 0.3 },
    { klar: 8, wolken: 3, regen: 1.2, gewitter: 0.2 },
  ],
  regenwald: [
    { klar: 3, wolken: 3, regen: 4, gewitter: 1.5 },
    { klar: 2.5, wolken: 2.5, regen: 4.5, gewitter: 2.5 },
    { klar: 3, wolken: 3, regen: 4, gewitter: 1.5 },
    { klar: 4, wolken: 3, regen: 3, gewitter: 1 },
  ],
};
const SCHNEE_MOEGLICH = { wald: true, wiese: true, wueste: false, regenwald: false };
// Wie tief die Winterruhe ist (1 = fast alle ruhen, 0 = keine)
const WINTER_RUHE = { wald: 1, wiese: 1, wueste: 0.45, regenwald: 0 };

const wetter = {
  biome: {},          // je Lebensraum: { art, rest, wolken, regen, schnee, decke, nass, blitz }
  sicht: 0,           // Uhr für Regen/Schnee im Bild (echte Zeit, steht bei Pause)
  blitz: null,        // gerade sichtbarer Blitz { x, t, pfad }
  blitzHell: 0,       // Helligkeit des Blitz-Flackerns
  fest: null,         // vom Spieler gewähltes Wetter (Menü/Taste R) bis zum nächsten Wechsel
};
function biomWetter(name) {
  let b = wetter.biome[name];
  if (!b) {
    b = wetter.biome[name] = { art: 'klar', rest: rand(60, 200), wolken: 0, regen: 0, schnee: 0, decke: 0, nass: 0, blitzIn: rand(4, 10) };
  }
  return b;
}

// ---------- Jahreszeit ----------

// Stelle im Jahr: 0 … 4 (0 = Frühlingsanfang, 3 = Winteranfang)
function jahrPos() {
  const t = ((sky.day - 1) + sky.time) % JAHR_TAGE;
  return (t < 0 ? t + JAHR_TAGE : t) / JAHRESZEIT_TAGE;
}
function jahreszeitNr() { return Math.floor(jahrPos()) % 4; }
// Wie sehr Winter ist: 0 … 1 (weich am Anfang und Ende des Winters)
function winterGrad() {
  const p = jahrPos();
  let d = Math.abs(p - 3.5);
  if (d > 2) d = 4 - d;
  return Math.max(0, Math.min(1, (0.7 - d) / 0.35));
}
// Wie sehr die Ameisen dieser Art gerade ruhen (0 … 1); einmal pro Schritt neu berechnet
const ruheCache = {};
function ruheGrad(art) {
  const v = ruheCache[art];
  return v === undefined ? 0 : v;
}
function ruheAuffrischen() {
  const w = winterGrad();
  for (const art in ARTEN) ruheCache[art] = w * (WINTER_RUHE[lebensraumVonArt(art)] ?? 1);
}

// ---------- Wetter über die Zeit ----------

function wetterWuerfeln(name) {
  const tab = (WETTER_CHANCEN[name] || WETTER_CHANCEN.wald)[jahreszeitNr()];
  const kalt = winterGrad();
  let summe = 0;
  for (const k in tab) summe += tab[k];
  let r = Math.random() * summe;
  let art = 'klar';
  for (const k in tab) { r -= tab[k]; if (r <= 0) { art = k; break; } }
  // Schnee nur, wo es kalt genug ist; Regen wird im tiefen Winter zu Schnee
  if (art === 'schnee' && (!SCHNEE_MOEGLICH[name] || kalt < 0.4)) art = 'regen';
  if (art === 'regen' && SCHNEE_MOEGLICH[name] && kalt > 0.8) art = 'schnee';
  return art;
}

function wetterSchritt(dt) {
  ruheAuffrischen();
  for (const name of BIOM_LISTE) {
    const b = biomWetter(name);
    b.rest -= dt;
    if (b.rest <= 0) {
      b.art = wetterWuerfeln(name);
      // Gewitter und Regen dauern kürzer als schönes Wetter
      b.rest = b.art === 'gewitter' ? rand(50, 110) : b.art === 'regen' ? rand(80, 200) : rand(120, 320);
    }
    // Schnee schmilzt zu Regen, wenn es warm wird
    if (b.art === 'schnee' && winterGrad() < 0.25) b.art = 'regen';
    const z = WETTER_ZIEL[b.art];
    const k = Math.min(1, dt / 14);   // weich überblenden (ca. 15 Sekunden)
    b.wolken += (z.wolken - b.wolken) * k;
    b.regen += (z.regen - b.regen) * k;
    b.schnee += (z.schnee - b.schnee) * k;
    // Schneedecke wächst bei Schneefall, taut wenn es warm ist
    if (SCHNEE_MOEGLICH[name]) {
      const w = winterGrad();
      if (b.schnee > 0.2) b.decke = Math.min(1, b.decke + b.schnee * dt / 70);
      else if (w < 0.5 || b.regen > 0.2) b.decke = Math.max(0, b.decke - dt / (b.regen > 0.2 ? 40 : 90));
    } else b.decke = 0;
    // Nasse Erde: wird bei Regen dunkel, trocknet langsam (in der Wüste schnell)
    if (b.regen > 0.15) b.nass = Math.min(1, b.nass + b.regen * dt / 25);
    else b.nass = Math.max(0, b.nass - dt / (name === 'wueste' ? 40 : 160));
    // Blitze bei Gewitter
    if (b.regen > 0.8 && b.art === 'gewitter') {
      b.blitzIn -= dt;
      if (b.blitzIn <= 0) { b.blitzIn = rand(3, 11); blitzStarten(name); }
    }
  }
  // Winterkammer je Kolonie: die tiefste Kammer (dort ruhen die Ameisen im Winter)
  wetter.kammerZeit = (wetter.kammerZeit || 0) - dt;
  if (wetter.kammerZeit <= 0) {
    wetter.kammerZeit = 5;
    fuerJedeKolonie(() => {
      let tief = null;
      for (const c of world.chambers) if (!c.nass && (!tief || c.floor > tief.floor)) tief = c;
      colony.winterKammer = tief;
    });
  }
}

// WINTERRUHE (aus decide in ants.js): Im Winter gehen die meisten Ameisen in die tiefste Kammer und ruhen dort.
// Liefert true, wenn die Ameise damit versorgt ist.
function winterRuhe(a) {
  const r = ruheGrad(a.art);
  if (r <= 0.05 || Math.random() > r * 0.9) return false;
  const k = colony.winterKammer;
  if (!k) return false;
  const half = (k.halb || PLAN.room[0] / 2) + 2;
  if (Math.abs(a.x - k.cx) <= half && a.y >= k.floor - 10 && a.y <= k.floor + 1) {
    a.state = 'rest';
    a.timer = rand(6, 16) * (0.5 + r * 0.5);
    return true;
  }
  const tx = k.cx + randInt(-half + 3, half - 3);
  const goal = bfs(idx(a.x, a.y), i => { const x = i % W, y = (i / W) | 0; return Math.abs(x - tx) <= 3 && y >= k.floor - 4 && y <= k.floor; }, N);
  if (setPath(a, goal)) { a.state = 'winter'; return true; }
  return false;
}

// Vom Spieler: Wetter in dem Lebensraum, der gerade im Bild ist, weiterschalten (Taste R / Menü)
function wetterWeiter() {
  const name = biomImBild(), b = biomWetter(name);
  const folge = ['klar', 'wolken', 'regen', 'gewitter'];
  if (SCHNEE_MOEGLICH[name]) folge.push('schnee');
  b.art = folge[(folge.indexOf(b.art) + 1) % folge.length];
  b.rest = rand(150, 260);
  if (b.art === 'gewitter') b.blitzIn = 1.5;
  wetterMeldung(`${WETTER_NAMEN[b.art].icon} ${BIOM_DATEN[biomNr(name)].name}: ${WETTER_NAMEN[b.art].name}`);
}
// Vom Spieler: zur nächsten Jahreszeit springen (Taste J / Menü)
function naechsteJahreszeit() {
  const p = jahrPos(), naechste = (Math.floor(p) + 1) % 4;
  const tagImJahr = ((sky.day - 1) % JAHR_TAGE + JAHR_TAGE) % JAHR_TAGE;
  let ziel = naechste * JAHRESZEIT_TAGE - tagImJahr;   // so viele Tage weiter
  if (ziel <= 0) ziel += JAHR_TAGE;
  sky.day += ziel;
  sky.time = 0.3;   // Morgen
  // Wetter neu würfeln, passend zur neuen Jahreszeit
  for (const name of BIOM_LISTE) {
    const b = biomWetter(name);
    b.art = wetterWuerfeln(name); b.rest = rand(90, 220);
    if (naechste === 3 && SCHNEE_MOEGLICH[name]) { b.art = 'schnee'; b.decke = Math.max(b.decke, 0.35); }
    if (naechste !== 3) b.decke = 0;
  }
  ruheAuffrischen();
  const j = JAHRESZEITEN[naechste];
  wetterMeldung(`${j.icon} ${j.name}`);
}

// Welcher Lebensraum ist in der Bildmitte?
function biomImBild() {
  const x = Math.max(0, Math.min(W - 1, Math.round(cam.x)));
  return BIOM_LISTE[world.biom[x]] || 'wald';
}

// ---------- Werte je Bildspalte (weich über die Grenzen der Lebensräume) ----------

const WSTUECK = 16, WN = Math.ceil(W / WSTUECK);
const spWolken = new Float32Array(WN), spRegen = new Float32Array(WN), spSchnee = new Float32Array(WN);
const spDecke = new Float32Array(WN), spNass = new Float32Array(WN);
const spTmp = new Float32Array(WN);
function glaetten(a) {
  // zweimal ein kleines Mittel über 5 Stücke (80 Pixel): weiche Ränder zwischen den Lebensräumen
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < WN; i++) {
      let s = 0, n = 0;
      for (let j = i - 2; j <= i + 2; j++) if (j >= 0 && j < WN) { s += a[j]; n++; }
      spTmp[i] = s / n;
    }
    a.set(spTmp);
  }
}
function stueckeAuffrischen() {
  for (let i = 0; i < WN; i++) {
    const x = Math.min(W - 1, i * WSTUECK + (WSTUECK >> 1));
    const b = biomWetter(BIOM_LISTE[world.biom[x]] || 'wald');
    spWolken[i] = b.wolken; spRegen[i] = b.regen; spSchnee[i] = b.schnee; spDecke[i] = b.decke; spNass[i] = b.nass;
  }
  glaetten(spWolken); glaetten(spRegen); glaetten(spSchnee); glaetten(spDecke); glaetten(spNass);
}
const stueckAn = (arr, x) => arr[Math.max(0, Math.min(WN - 1, (x / WSTUECK) | 0))];

// Oberste feste Zelle je Spalte (Boden oder Hügel), alle halbe Sekunde neu
const obenY = new Int16Array(W);
let obenZeit = -1;
function obenAuffrischen(jetzt) {
  if (jetzt - obenZeit < 500 && obenZeit >= 0) return false;
  obenZeit = jetzt;
  const c = world.cells;
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H && c[y * W + x] === AIR) y++;
    // Eingangsloch: dort ist kein Boden oben, also die Höhe der Nachbarn nehmen
    obenY[x] = y > world.surface[x] + 1 ? world.surface[x] : y;
  }
  return true;
}

// ---------- Blitz und Donner ----------

let letzterBlitz = 0;
function blitzStarten(name) {
  // Im Zeitraffer nicht dauernd blitzen lassen (höchstens alle 2,5 echten Sekunden)
  const jetzt = performance.now();
  if (jetzt - letzterBlitz < 2500) return;
  letzterBlitz = jetzt;
  const st = biomStuecke().filter(s => s.name === name);
  if (!st.length) return;
  const s = st[randInt(0, st.length - 1)];
  const x = rand(s.a + 20, s.b - 20);
  const pfad = [];
  let px = x + rand(-20, 20), py = 6;
  pfad.push(px, py);
  const unten = (obenY[Math.round(x)] || SURFACE_Y) - 1;
  while (py < unten) {
    py = Math.min(unten, py + rand(4, 9));
    px += rand(-5, 5) + (x - px) * 0.25;
    pfad.push(px, py);
  }
  // kleiner Seitenast
  const ast = [];
  const k = 2 * randInt(1, Math.max(1, (pfad.length >> 1) - 2));
  let ax = pfad[k], ay = pfad[k + 1];
  for (let n = 0; n < 3; n++) { ast.push(ax, ay); ax += rand(-8, 8); ay += rand(3, 7); }
  ast.push(ax, ay);
  wetter.blitz = { x, t: 0.45, pfad, ast };
  wetter.blitzHell = 1;
  donner(x);
}

function donner(x) {
  if (typeof sound === 'undefined' || !sound.ctx || sound.ctx.state !== 'running' || sound.muted) return;
  const hw = canvas.width / 2 / cam.zoom;
  const pan = Math.max(-1, Math.min(1, (x - cam.x) / Math.max(1, hw) * 0.8));
  const fern = Math.min(1, Math.abs(x - cam.x) / 400);
  const t = sound.ctx.currentTime + 0.25 + fern * 1.5;
  burst('lowpass', 900, 0.7, 0.35, 0.35 * (1 - fern * 0.6), pan, t);           // Krachen
  burst('lowpass', 140, 0.9, 2.6, 0.6 * (1 - fern * 0.5), pan, t + 0.05);       // Grollen
  burst('lowpass', 90, 0.8, 3.2, 0.45 * (1 - fern * 0.5), -pan * 0.5, t + 0.5);
}

// ---------- Hintergrund-Wald je Jahreszeit ----------
// Aus dem gemalten Wald (sky.forest) werden vier Fassungen berechnet: Farben je Jahreszeit und Lebensraum.

const waldJahr = { basis: null, bilder: [] };
function waldFassungenBauen() {
  const quelle = sky.forest, hoehe = SURFACE_Y + 1;
  waldJahr.basis = quelle;
  waldJahr.bilder = [];
  const src = quelle.getContext('2d').getImageData(0, 0, W, hoehe);
  const d0 = src.data;
  for (let jz = 0; jz < 4; jz++) {
    const c = makeLayer(W, hoehe), g = c.getContext('2d');
    const img = g.createImageData(W, hoehe), d = img.data;
    d.set(d0);
    if (jz !== 1) jahreszeitFaerben(d, d0, jz, hoehe);
    else sommerFaerben(d, d0, hoehe);
    g.putImageData(img, 0, 0);
    waldJahr.bilder.push(c);
  }
}

// Ist das Pixel ein grünes Blatt / Gras?
const istGruen = (r, g, b) => g > r + 8 && g > b + 4;
const hell = (r, g, b) => (r * 0.3 + g * 0.59 + b * 0.11);

function sommerFaerben(d, d0, hoehe) {
  // Sommer: wie gemalt, nur die Wüste etwas ausgebleicht
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < W; x++) {
    if (BIOM_LISTE[world.biom[x]] !== 'wueste') continue;
    const i = (y * W + x) * 4;
    if (!d0[i + 3]) continue;
    const l = hell(d0[i], d0[i + 1], d0[i + 2]);
    d[i] = d0[i] * 0.85 + l * 0.15 + 8; d[i + 1] = d0[i + 1] * 0.85 + l * 0.15 + 6; d[i + 2] = d0[i + 2] * 0.85 + l * 0.15;
  }
}

const HERBST_FARBEN = [[214, 122, 48], [190, 70, 40], [228, 178, 62], [160, 98, 52], [204, 146, 56], [110, 140, 70]];
// Zusammenhängende grüne Flächen (Baumkronen) finden: jede Krone bekommt im Herbst ihre eigene Farbe
function kronenFinden(d0, hoehe) {
  const n = W * hoehe, nr = new Int32Array(n).fill(-1), stapel = [];
  let id = 0;
  for (let s = 0; s < n; s++) {
    if (nr[s] >= 0 || !d0[s * 4 + 3] || !istGruen(d0[s * 4], d0[s * 4 + 1], d0[s * 4 + 2])) continue;
    nr[s] = id; stapel.push(s);
    while (stapel.length) {
      const i = stapel.pop(), x = i % W;
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j < 0 || j >= n || nr[j] >= 0 || (j === i - 1 && x === 0) || (j === i + 1 && x === W - 1)) continue;
        const k = j * 4;
        if (!d0[k + 3] || !istGruen(d0[k], d0[k + 1], d0[k + 2])) continue;
        nr[j] = id; stapel.push(j);
      }
    }
    id++;
  }
  return nr;
}

function jahreszeitFaerben(d, d0, jz, hoehe) {
  const boden = SURFACE_Y;
  const krone = jz === 2 ? kronenFinden(d0, hoehe) : null;
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (!d0[i + 3]) continue;
      const r = d0[i], g = d0[i + 1], b = d0[i + 2];
      const biom = BIOM_LISTE[world.biom[x]];
      const gruen = istGruen(r, g, b);
      const obenFrei = y === 0 || !d0[i - W * 4 + 3];   // Luft darüber: hier liegt Schnee / sitzt eine Blüte
      const oben2 = obenFrei || y === 1 || !d0[i - W * 8 + 3];   // bis 2 Pixel unter der Oberkante
      const h = hash2(x, y, 77);
      let nr = r, ng = g, nb = b;
      if (jz === 0) {   // FRÜHLING: frisches Hellgrün, Blüten auf den Kronen
        if (gruen) {
          nr = r * 0.92 + 10; ng = Math.min(255, g * 1.08 + 6); nb = b * 0.9;
          if (biom === 'wald' && y < boden - 8 && ((obenFrei && h < 0.3) || hash2(x, y, 41) < 0.05)) { const p = h < 0.11; nr = p ? 246 : 252; ng = p ? 186 : 244; nb = p ? 204 : 238; }
          else if (biom === 'wiese' && y > boden - 6 && h < 0.07) { const f = [[244, 206, 70], [236, 96, 80], [250, 248, 240]][(h * 100 | 0) % 3]; nr = f[0]; ng = f[1]; nb = f[2]; }
          else if (biom === 'wueste' && obenFrei && h < 0.25) { const f = h < 0.12 ? [236, 84, 140] : [250, 214, 80]; nr = f[0]; ng = f[1]; nb = f[2]; }
        }
      } else if (jz === 2) {   // HERBST: bunte Kronen, gelbes Gras
        if (gruen && (biom === 'wald' || biom === 'wiese' && y < boden - 10)) {
          // Farbe je Krone; große, zusammengewachsene Kronen wechseln weich von einer Farbe zur nächsten
          const kid = krone[y * W + x], v = hash2(kid, 1, 5) * HERBST_FARBEN.length + x / 70;
          const a = HERBST_FARBEN[Math.floor(v) % HERBST_FARBEN.length], c = HERBST_FARBEN[(Math.floor(v) + 1) % HERBST_FARBEN.length];
          const m = v - Math.floor(v), mm = m < 0.7 ? 0 : (m - 0.7) / 0.3;
          const k = hell(r, g, b) / 130;
          nr = (a[0] + (c[0] - a[0]) * mm) * k; ng = (a[1] + (c[1] - a[1]) * mm) * k; nb = (a[2] + (c[2] - a[2]) * mm) * k;
        } else if (gruen && biom === 'wiese') {
          const k = hell(r, g, b) / 140;
          nr = 206 * k; ng = 176 * k; nb = 92 * k;
        } else if (gruen && biom === 'regenwald' && h < 0.12) {
          nr = r * 1.3; ng = g * 1.05; nb = b * 0.7;
        } else if (!gruen && biom === 'wald' && r > 150 && g > 140 && b < 140) {   // blasse Bäume hinten: rötlicher
          nr = r * 1.04 + 6; ng = g * 0.92; nb = b * 0.85;
        }
      } else if (jz === 3) {   // WINTER: Schnee auf Kronen und Gras, dunkles Wintergrün, kahle Halme
        if (biom === 'wald' || biom === 'wiese') {
          const unten = y >= boden - 4;
          // Schneehauben: oben auf den Kronen 1–2 Pixel, dazu Flecken auf der Krone
          const flecken = hash2(x >> 1, y, 31) < 0.07;
          if ((gruen || (r > 180 && g > 160 && b < 110)) && (obenFrei || (oben2 && h < 0.75) || flecken || (unten && h < 0.8))) {
            const s = 234 + h * 18; nr = s - 8; ng = s - 3; nb = Math.min(255, s + 8);
          } else if (gruen) {   // dunkles, kühles Wintergrün (wie Tannen)
            const k = hell(r, g, b) / 140;
            nr = 58 * k; ng = 92 * k; nb = 90 * k;
          } else if (r > 180 && g > 160 && b < 110) {   // gelbe Halme → trocken braun
            nr = 168; ng = 146; nb = 108;
          } else if (r > 150 && g > 140 && b < 140) {   // blasse Bäume hinten: hell graublau, oben weiß (verschneit)
            if (oben2) { nr = 236; ng = 240; nb = 248; } else { const l = hell(r, g, b); nr = l * 0.9 + 10; ng = l * 0.94 + 12; nb = l + 22; }
          }
        } else if (biom === 'wueste') {   // kühler, etwas blasser
          const l = hell(r, g, b);
          nr = r * 0.88 + l * 0.08; ng = g * 0.9 + l * 0.08; nb = b * 0.95 + l * 0.12;
        }
      }
      d[i] = nr; d[i + 1] = ng; d[i + 2] = nb;
    }
  }
}

// Ersetzt im Himmel-Vordergrund das Zeichnen des Waldes (sky.js): weich zwischen den Jahreszeiten blenden
function wetterWaldZeichnen(g) {
  if (waldJahr.basis !== sky.forest || !waldJahr.bilder.length) waldFassungenBauen();
  // Überblenden rund um den Wechsel der Jahreszeit (letzte 10 % der alten bis erste 10 % der neuen)
  const p = jahrPos(), jz = Math.floor(p) % 4, f = p - Math.floor(p);
  let von = jz, ueber = 0;
  if (f > 0.9) ueber = (f - 0.9) / 0.2;
  else if (f < 0.1) { von = (jz + 3) % 4; ueber = (f + 0.1) / 0.2; }
  g.drawImage(waldJahr.bilder[von], 0, 0);
  if (ueber > 0.01) {
    g.globalAlpha = ueber * ueber * (3 - 2 * ueber);
    g.drawImage(waldJahr.bilder[(von + 1) % 4], 0, 0);
    g.globalAlpha = 1;
  }
}

// ---------- Wolken ----------

// Dunkle Fassung einer Wolke (für Regenwetter), einmal pro Wolke berechnet
function dunkleWolke(c) {
  if (c.dunkel && c.dunkelVon === c.img) return c.dunkel;
  const k = makeLayer(c.img.width, c.img.height), g = k.getContext('2d');
  g.drawImage(c.img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(78, 84, 100, 0.72)';
  g.fillRect(0, 0, k.width, k.height);
  c.dunkel = k; c.dunkelVon = c.img;
  return k;
}
function wetterWolkenZeichnen(g, c) {
  const x = Math.round(c.x), y = Math.round(c.y);
  g.drawImage(c.img, x, y);
  const w = stueckAn(spWolken, x + (c.img.width >> 1));
  if (w > 0.25) {
    g.globalAlpha = Math.min(1, (w - 0.25) * 1.6);
    g.drawImage(dunkleWolke(c), x, y);
    g.globalAlpha = 1;
  }
}

// Wolkendecke bei Regen: ein langes Band aus dicken grauen Wolken, oben am Himmel
let wolkenBand = null, wolkenBandNacht = null;
function wolkenBandBauen() {
  const bw = W * 2, bh = 44;
  const mach = (hellF, dunkelF) => {
    const c = makeLayer(bw, bh), g = c.getContext('2d');
    // Wolkenballen: Kreise mit hellerer Oberseite
    for (let k = 0; k < bw / 7; k++) {
      const x = (k * 7 + rand(-3, 3)) % W, r = rand(6, 13), y = rand(4, 24);
      for (const dx of [0, W]) {
        fillCircle(g, x + dx, y, r, (px, py) => py < -0.45 ? hellF : py > 0.4 ? dunkelF.map(v => v - 8) : dunkelF);
      }
    }
    // obere Kante ausfransen: oben ganz zu
    g.fillStyle = css(dunkelF);
    g.fillRect(0, 0, bw, 6);
    return c;
  };
  wolkenBand = mach([170, 172, 184], [128, 130, 144]);
  wolkenBandNacht = mach([58, 60, 78], [40, 42, 58]);
}
function wetterHimmel(g) {
  if (!wolkenBand) wolkenBandBauen();
  const nacht = nightness(sky.time);
  // Winterhimmel: kühler und blasser (nur wo es Winter gibt)
  const wg = winterGrad();
  if (wg > 0.02) {
    for (const st of biomStuecke()) {
      const s = WINTER_RUHE[st.name] ? (SCHNEE_MOEGLICH[st.name] ? 1 : 0.4) : 0;
      if (!s) continue;
      g.fillStyle = `rgba(196,212,236,${(wg * s * 0.34 * (1 - nacht * 0.7)).toFixed(3)})`;
      g.fillRect(st.a, 0, st.b - st.a, SURFACE_Y);
    }
  }
  const drift = (wetter.sicht * 3) % W;
  for (let i = 0; i < WN; i++) {
    const w = spWolken[i];
    if (w < 0.35) continue;
    const a = Math.min(1, (w - 0.35) * 1.7);
    const x = i * WSTUECK, sx = (x + drift) % W, yv = -14 + a * 14;   // dichter = tiefer
    g.globalAlpha = a * (1 - nacht);
    if (g.globalAlpha > 0.01) g.drawImage(wolkenBand, sx, 0, WSTUECK, 44, x, yv, WSTUECK, 44);
    g.globalAlpha = a * nacht;
    if (g.globalAlpha > 0.01) g.drawImage(wolkenBandNacht, sx, 0, WSTUECK, 44, x, yv, WSTUECK, 44);
  }
  g.globalAlpha = 1;
}

// ---------- Boden: Schneedecke und nasse Erde (Welt-Auflösung) ----------

const schneeLage = makeLayer(W, SURFACE_Y + 12);
const schneeCtx = schneeLage.getContext('2d');
let schneeStufe = -1, schneeLeer = true;
function schneeNeu() {
  // Stufe: Schneedecke in 12 Schritten je Stück → nur neu malen, wenn sich etwas sichtbar ändert
  let key = 0, irgendwo = false;
  for (let i = 0; i < WN; i += 3) { const s = Math.round(spDecke[i] * 12); key = (key * 31 + s) | 0; if (s) irgendwo = true; }
  const stufe = key ^ obenZeit;
  if (stufe === schneeStufe) return;
  schneeStufe = stufe;
  schneeCtx.clearRect(0, 0, W, schneeLage.height);
  schneeLeer = !irgendwo;
  if (!irgendwo) return;
  for (let x = 0; x < W; x++) {
    const dk = stueckAn(spDecke, x);
    if (dk < 0.03) continue;
    const top = obenY[x];
    if (top <= 1 || top > SURFACE_Y + 6) continue;
    const h0 = hash2(x, 3, 9), h1 = hash2(x >> 2, 4, 9);
    if (dk < 0.35 && h0 > dk * 2.8) continue;   // dünne Schneedecke: nur einzelne Flecken
    const dick = Math.max(1, Math.round(dk * (1.5 + h1 * 1.6)));
    // oben hell, unten bläulicher Schatten, ab und zu ein Glitzern
    for (let k = 0; k < dick; k++) {
      const y = top - 1 - k;
      schneeCtx.fillStyle = k === dick - 1 ? (h0 > 0.93 ? '#ffffff' : '#f4f7fb') : k === 0 ? '#c9d4e6' : '#e4eaf4';
      schneeCtx.fillRect(x, y, 1, 1);
    }
    // ein bisschen Schnee liegt auch auf der Erde neben dem Rand (weiße Krümel auf der obersten Bodenzeile)
    if (dk > 0.5 && h0 < 0.5) { schneeCtx.fillStyle = 'rgba(232,238,246,0.55)'; schneeCtx.fillRect(x, top, 1, 1); }
  }
}

function wetterBoden(g) {
  // Nasse Erde: oberste Bodenschicht dunkler (wo es geregnet hat)
  let nassDa = false;
  for (let i = 0; i < WN; i++) if (spNass[i] > 0.04) { nassDa = true; break; }
  if (nassDa) {
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < WN; i++) {
      const n = spNass[i];
      if (n <= 0.04) continue;
      // nach unten weich auslaufend (oben am nassesten)
      for (let s = 0; s < 6; s++) {
        g.fillStyle = `rgba(30,22,34,${(n * (s ? 0.22 * (1 - s / 6) : 0.18)).toFixed(3)})`;
        if (s === 0) g.fillRect(i * WSTUECK, SURFACE_Y - 30, WSTUECK, 30);
        else g.fillRect(i * WSTUECK, SURFACE_Y + (s - 1) * 5, WSTUECK, 5);
      }
    }
    g.globalCompositeOperation = 'source-over';
  }
  schneeNeu();
  if (!schneeLeer) g.drawImage(schneeLage, 0, 0);
}

// ---------- Vorne: Regen, Schnee, Blitz (Bildschirm-Auflösung) ----------

const TROPFEN = 2600, FLOCKEN = 1400;
const tx = new Float32Array(TROPFEN), ty = new Float32Array(TROPFEN), tv = new Float32Array(TROPFEN), ts = new Float32Array(TROPFEN);
for (let i = 0; i < TROPFEN; i++) { tx[i] = Math.random(); ty[i] = Math.random(); tv[i] = rand(0.75, 1.25); ts[i] = Math.random(); }
const fx = new Float32Array(FLOCKEN), fy = new Float32Array(FLOCKEN), fv = new Float32Array(FLOCKEN), fs = new Float32Array(FLOCKEN), fp = new Float32Array(FLOCKEN);
for (let i = 0; i < FLOCKEN; i++) { fx[i] = Math.random(); fy[i] = Math.random(); fv[i] = rand(0.6, 1.4); fs[i] = Math.random(); fp[i] = rand(0, 6.28); }

const mod = (a, m) => ((a % m) + m) % m;
let wetterLetztes = 0;
let vorneDt = 0;

function wetterVorne(g, cw, ch, cam) {
  const jetzt = performance.now();
  vorneDt = wetterLetztes ? Math.min(0.1, (jetzt - wetterLetztes) / 1000) : 0;
  wetterLetztes = jetzt;
  if (!paused) wetter.sicht += vorneDt;
  const z = cam.zoom, ox = cw / 2 - cam.x * z, oy = ch / 2 - cam.y * z;   // Welt → Bildschirm: x * z + ox
  const nacht = nightness(sky.time);
  const sxW = x => x * z + ox;
  const wx0 = Math.max(0, Math.floor(-ox / z)), wx1 = Math.min(W - 1, Math.ceil((cw - ox) / z));
  const bodenY = SURFACE_Y * z + oy;                  // Höhe der Erdoberfläche auf dem Bildschirm
  if (bodenY < -40) { blitzVerblassen(); return; }    // nur unter der Erde im Bild: kein Wetter zu sehen
  const k = z / pxScale;                              // wie groß alles ist (1 = ganz herausgezoomt)

  // 1. Abdunkeln bei Wolken (Himmel und Oberfläche)
  const grad = g.createLinearGradient(0, 0, 0, bodenY + 6 * z);
  grad.addColorStop(0, 'rgba(36,40,58,1)');
  grad.addColorStop(Math.max(0.01, Math.min(0.99, (bodenY - 2 * z) / (bodenY + 6 * z))), 'rgba(36,40,58,0.8)');
  grad.addColorStop(1, 'rgba(36,40,58,0)');
  g.fillStyle = grad;
  let i0 = Math.max(0, (wx0 / WSTUECK | 0) - 1), i1 = Math.min(WN - 1, (wx1 / WSTUECK | 0) + 1);
  for (let i = i0; i <= i1; i++) {
    const w = spWolken[i];
    if (w < 0.05) continue;
    g.globalAlpha = w * (0.34 - nacht * 0.18);
    // gerundet statt floor/ceil: sonst überlappen sich die Stücke um 1 Pixel → helle/dunkle senkrechte Streifen
    const xa = Math.round(sxW(i * WSTUECK)), xb = Math.round(sxW((i + 1) * WSTUECK));
    g.fillRect(xa, 0, xb - xa, bodenY + 6 * z);
  }
  g.globalAlpha = 1;

  // 2. Regen: schräge Striche; jeder Tropfen fällt nur, wo es stark genug regnet (ts < Regenstärke)
  let regenDa = false, schneeDa = false;
  for (let i = i0; i <= i1; i++) { if (spRegen[i] > 0.02) regenDa = true; if (spSchnee[i] > 0.02) schneeDa = true; }
  const t = wetter.sicht;
  if (regenDa) {
    const bw = cw * 1.1, bh = Math.max(60, bodenY + 30);
    const len = Math.max(7, Math.min(26, 4 + k * 2.4)) * pxScale, wind = 0.22;
    const fall = (520 + k * 60) * pxScale;
    const farbe = nacht > 0.5 ? 'rgba(150,170,210,' : 'rgba(205,220,240,';
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      const n0 = pass ? 0 : TROPFEN >> 2, n1 = pass ? TROPFEN >> 2 : TROPFEN;   // ein Viertel vorne: dicker, schneller
      const vf = pass ? 1.25 : 0.85;
      for (let i = n0; i < n1; i++) {
        const sy = mod(ty[i] * bh + t * fall * tv[i] * vf + cam.y * z * 0.0, bh) - 30;
        const sx = mod(tx[i] * bw - cam.x * z + sy * wind, bw) - cw * 0.05;
        const wxp = (sx - ox) / z;
        if (wxp < 0 || wxp >= W) continue;
        if (ts[i] > stueckAn(spRegen, wxp)) continue;
        const xb = Math.round(wxp);
        const grund = obenY[xb] * z + oy;
        if (sy > grund) continue;
        const l = Math.min(len * (pass ? 1.2 : 0.8), sy + 30);
        g.moveTo(sx, sy);
        g.lineTo(sx - wind * l, sy - l);
      }
      g.strokeStyle = farbe + (pass ? '0.62)' : '0.36)');
      g.lineWidth = (pass ? 1.6 : 1) * pxScale * Math.min(1.6, Math.max(0.8, k / 4));
      g.stroke();
    }
    // Spritzer am Boden: kleine helle Kronen, jedes Bild woanders (wirkt wie Prasseln)
    g.fillStyle = nacht > 0.5 ? 'rgba(170,190,225,0.55)' : 'rgba(225,235,248,0.7)';
    const sp = Math.min(3, Math.max(1, k * 0.35)) * pxScale;
    for (let n = 0; n < 70; n++) {
      const wxp = rand(wx0, wx1);
      const r = stueckAn(spRegen, wxp);
      if (Math.random() > r) continue;
      const xb = Math.round(wxp), sx = sxW(wxp), sy = obenY[xb] * z + oy;
      g.fillRect(sx - sp * 1.5, sy - sp * 1.2, sp, sp);
      g.fillRect(sx + sp * 0.5, sy - sp * 1.4, sp, sp);
      g.fillRect(sx - sp * 0.5, sy - sp * 2.2, sp, sp);
    }
  }
  // 3. Schnee: weiche Flocken, die hin- und herschaukeln
  if (schneeDa) {
    const bw = cw * 1.1, bh = Math.max(60, bodenY + 20);
    const fall = (34 + k * 7) * pxScale;
    for (let pass = 0; pass < 2; pass++) {
      g.fillStyle = pass ? (nacht > 0.5 ? 'rgba(210,218,236,0.9)' : 'rgba(255,255,255,0.95)') : (nacht > 0.5 ? 'rgba(190,200,224,0.55)' : 'rgba(248,250,255,0.6)');
      const n0 = pass ? 0 : FLOCKEN >> 2, n1 = pass ? FLOCKEN >> 2 : FLOCKEN;
      const gr = (pass ? 2.6 : 1.6) * pxScale * Math.min(2.2, Math.max(0.9, k / 4));
      for (let i = n0; i < n1; i++) {
        const sy = mod(fy[i] * bh + t * fall * fv[i] * (pass ? 1.3 : 0.8), bh) - 20;
        const sx = mod(fx[i] * bw - cam.x * z + Math.sin(t * 1.3 * fv[i] + fp[i]) * 14 * pxScale, bw) - cw * 0.05;
        const wxp = (sx - ox) / z;
        if (wxp < 0 || wxp >= W) continue;
        if (fs[i] > stueckAn(spSchnee, wxp)) continue;
        if (sy > obenY[Math.round(wxp)] * z + oy) continue;
        g.fillRect(sx, sy, gr, gr);
      }
    }
  }
  // 4. Blitz
  blitzZeichnen(g, cw, ch, z, ox, oy, bodenY);
}

function blitzVerblassen() {
  if (!wetter.blitz) return;
  wetter.blitz.t -= vorneDt;
  if (wetter.blitz.t <= 0) wetter.blitz = null;
}
function blitzZeichnen(g, cw, ch, z, ox, oy, bodenY) {
  const b = wetter.blitz;
  if (!b) return;
  b.t -= vorneDt;
  if (b.t <= 0) { wetter.blitz = null; return; }
  // Flackern: hell – kurz dunkel – nochmal hell
  const p = b.t / 0.45, an = p > 0.75 || (p > 0.35 && p < 0.6);
  const hellig = an ? p : p * 0.3;
  // Himmel blitzt auf
  g.fillStyle = `rgba(230,236,255,${(hellig * 0.32).toFixed(3)})`;
  g.fillRect(0, 0, cw, Math.max(0, bodenY + 4 * z));
  if (!an) return;
  const linie = (pfad, breite, farbe) => {
    g.beginPath();
    for (let i = 0; i < pfad.length; i += 2) {
      const x = pfad[i] * z + ox, y = pfad[i + 1] * z + oy;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.lineWidth = breite; g.strokeStyle = farbe; g.stroke();
  };
  g.lineJoin = 'round'; g.lineCap = 'round';
  const s = Math.max(1, z / pxScale / 3) * pxScale;
  linie(b.pfad, 7 * s, 'rgba(170,190,255,0.25)');
  linie(b.ast, 4 * s, 'rgba(170,190,255,0.2)');
  linie(b.pfad, 2.4 * s, 'rgba(255,255,255,0.95)');
  linie(b.ast, 1.3 * s, 'rgba(255,255,255,0.8)');
  g.lineJoin = 'miter'; g.lineCap = 'butt';
}

// ---------- Ton: Regenrauschen ----------

let regenTon = null;
function regenTonBauen() {
  const ac = sound.ctx;
  const out = ac.createGain();
  out.gain.value = 0;
  out.connect(sound.master);
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
  loopNoise(ac).connect(hp); hp.connect(lp); lp.connect(out);
  regenTon = { out, lp };
}
// Wie viel Regen/Schnee gerade im Bild ist (0 … 1), für Ton und Vögel
function regenImBild() {
  if (typeof cam === 'undefined') return 0;
  const hw = canvas.width / 2 / cam.zoom;
  const a = Math.max(0, ((cam.x - hw) / WSTUECK) | 0), b = Math.min(WN - 1, ((cam.x + hw) / WSTUECK) | 0);
  let s = 0, n = 0;
  for (let i = a; i <= b; i++) { s += spRegen[i]; n++; }
  return n ? s / n : 0;
}
function wetterTon() {
  if (typeof sound === 'undefined' || !sound.ctx || sound.ctx.state !== 'running') return;
  if (!regenTon) regenTonBauen();
  const r = regenImBild();
  const hh = canvas.height / 2 / cam.zoom, y0 = cam.y - hh, y1 = cam.y + hh;
  const oben = Math.max(0, Math.min(1, (SURFACE_Y - y0) / (y1 - y0) * 2 + 0.25));   // unter der Erde: dumpf und leiser
  fadeTo(regenTon.out, paused ? 0 : r * (0.08 + 0.2 * oben), 1.2);
  const t = sound.ctx.currentTime;
  regenTon.lp.frequency.cancelScheduledValues(t);
  regenTon.lp.frequency.setTargetAtTime(700 + 4800 * oben, t, 0.8);
}
setInterval(wetterTon, 120);

// ---------- Anzeige und Meldungen ----------

let meldungBis = 0;
function wetterMeldung(text) {
  const el = document.getElementById('wetterMeldung');
  if (!el) return;
  el.textContent = text;
  el.classList.add('an');
  meldungBis = performance.now() + 2200;
}
function wetterHudAuffrischen() {
  if (typeof sky === 'undefined' || typeof cam === 'undefined') return;
  const el = document.getElementById('hudWetter');
  if (el) {
    const j = JAHRESZEITEN[jahreszeitNr()], name = biomImBild(), b = biomWetter(name);
    const wn = WETTER_NAMEN[b.art];
    const icon = b.art === 'klar' && nightness(sky.time) > 0.5 ? wn.nacht : wn.icon;
    const text = `${j.icon} ${j.name} · ${icon} ${wn.name}`;
    if (el.textContent !== text) el.textContent = text;
    el.title = `${BIOM_DATEN[biomNr(name)].name}: ${wn.name} (Taste R: Wetter wechseln, J: nächste Jahreszeit)`;
  }
  const m = document.getElementById('wetterMeldung');
  if (m && m.classList.contains('an') && performance.now() > meldungBis) m.classList.remove('an');
  // Hinweis, wenn Wasser im Nest steht oder die Ameisen Winterruhe halten
  const h = document.getElementById('hudWasser');
  if (h && typeof wasserImNest === 'function') {
    const nass = wasserImNest();
    let text = '';
    if (nass) text = typeof nass === 'string' ? `🌊 Wasser im Nest der ${nass}! Sie retten die Brut` : '🌊 Wasser im Nest! Die Ameisen retten die Brut';
    else if (winterGrad() > 0.6 && Object.values(ruheCache).some(v => v > 0.5)) text = '💤 Winterruhe: Die Ameisen schlafen tief unten';
    if (h.textContent !== text) h.textContent = text;
    h.hidden = !text;
    h.classList.toggle('winter', !nass);
  }
}
setInterval(wetterHudAuffrischen, 300);

// Tasten: R = Wetter wechseln, J = nächste Jahreszeit
window.addEventListener('keydown', e => {
  if (e.key === 'r' || e.key === 'R') wetterWeiter();
  if (e.key === 'j' || e.key === 'J') naechsteJahreszeit();
});
document.getElementById('mWetter')?.addEventListener('click', () => wetterWeiter());
document.getElementById('mJahreszeit')?.addEventListener('click', () => naechsteJahreszeit());

// ---------- Speichern ----------

function wetterSpeichern() {
  const b = {};
  for (const name in wetter.biome) {
    const w = wetter.biome[name];
    b[name] = { art: w.art, rest: w.rest, wolken: w.wolken, regen: w.regen, schnee: w.schnee, decke: w.decke, nass: w.nass };
  }
  return { biome: b };
}
function wetterLaden(d) {
  if (!d || !d.biome) return;
  for (const name in d.biome) Object.assign(biomWetter(name), d.biome[name]);
}

// Jeder Schritt: Bildspalten-Werte weich nachführen (billig: 100 Stücke)
function wetterBildSchritt() {
  obenAuffrischen(performance.now());
  stueckeAuffrischen();
}
