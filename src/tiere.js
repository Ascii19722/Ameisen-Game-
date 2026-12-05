'use strict';

// TIERE AN DER OBERFLÄCHE (alles in Welt-Auflösung in die Szene gemalt, wird nachts mitgetönt):
//   Blattläuse    – sitzen in Grüppchen an den Futterpflanzen. Ameisen „melken“ sie: Sie streicheln sie mit den
//                   Fühlern und bekommen einen Tropfen Honigtau, den sie in die Vorratskammer tragen (colony.js).
//   Marienkäfer   – fliegen im Frühling/Sommer zu Pflanzen mit Blattläusen und fressen sie. Kommt eine Ameise
//                   zu nah, fliegt der Käfer weg (Ameisen beschützen ihre Blattläuse – wie in echt).
//   Vögel         – Schwärme ziehen am Himmel vorbei; manchmal landet ein Vogel, hüpft herum und pickt.
//                   Ameisen in der Nähe flüchten ins Nest, ab und zu erwischt er eine. Je Lebensraum eine
//                   andere Art (Amsel, Rotkehlchen im Winter, Spatz, Wüstenläufer, Tukan).
//   Dazu:         Glühwürmchen in Sommernächten, Herbstblätter und Blütenblätter im Wind, Schmetterlinge.

const tiere = { kaefer: [], voegel: [], schwaerme: [], fliegen: [], teilchen: [], glueh: [], timer: { kaefer: 20, vogel: 30, schwarm: 8, falter: 5 } };

// ---------- Blattläuse ----------

function laeuseAuffrischen(dt) {
  const jz = jahreszeitNr(), w = winterGrad();
  fuerJedeKolonie(k => {
    if (!k) return;
    const wueste = lebensraumVonArt(k.art) === 'wueste';
    for (const s of colony.sources) {
      if (s.laeuse === undefined) { s.lausMax = Math.random() < (wueste ? 0.3 : 0.6) ? randInt(3, 6) : 0; s.laeuse = w > 0.5 ? 0 : s.lausMax; s.lausT = rand(0, 30); }
      if (!s.lausMax) continue;
      s.lausT -= dt;
      if (s.lausT > 0) continue;
      s.lausT = rand(20, 40);
      // Im Winter verschwinden sie (überwintern als Ei), im Frühling/Sommer vermehren sie sich
      if (w > 0.4) s.laeuse = Math.max(0, s.laeuse - 1);
      else if ((jz === 0 || jz === 1) && s.laeuse < s.lausMax + 2) s.laeuse++;
      else if (jz === 2 && s.laeuse > 0 && Math.random() < 0.3) s.laeuse--;
    }
  });
}

// Wo die Läuse an der Pflanze sitzen (am Stängel, etwas über dem Boden)
function lausPlatz(s, n) {
  const st = s.kind === 'grass' ? [-2, 0, 2][n % 3] : 0;
  const seite = n % 2 ? 1 : -1;
  return [s.x + st + (s.kind === 'grass' ? 0 : seite), -2 - ((n * 2.3) % 7 | 0)];
}

// Aufgabe für eine Arbeiterin: Blattläuse melken (aus colonyTask in colony.js)
function melkAufgabe(a) {
  if (ruheGrad(colony.art) > 0.5 || Math.random() > 0.35) return false;
  const melker = colony.jobs.melken || 0;
  if (melker >= Math.max(1, Math.ceil(ants.length * 0.05))) return false;
  const s = pickRandom(colony.sources, q => q.laeuse > 0 && q.amount > 0);
  return !!s && startJob(a, { type: 'melken', source: s });
}

function laeuseZeichnen(g) {
  const t = performance.now() / 1000;
  fuerJedeKolonie(() => {
    for (const s of colony.sources) {
      if (!s.laeuse || s.amount <= 0) continue;
      const top = columnTop(s.x);
      for (let n = 0; n < s.laeuse; n++) {
        const [x, dy] = lausPlatz(s, n);
        const wack = Math.sin(t * 2 + n * 1.7 + s.x) > 0.85 ? 1 : 0;   // ab und zu ein Zucken
        // je Pflanze grüne oder schwarze Läuse (hell genug, dass man sie auf dem Grün sieht)
        const schwarz = s.x % 3 === 0;
        g.fillStyle = schwarz ? (n % 3 === 2 ? '#4a3a3a' : '#2e2424') : (n % 3 === 2 ? '#e4f0a0' : '#c8e47a');
        g.fillRect(x, top + dy - wack, 1, 1);
        g.fillStyle = schwarz ? '#1a1414' : '#94b850';
        g.fillRect(x, top + dy + 1 - wack, 1, 1);
      }
      // Honigtau-Tropfen, solange gemolken wird
      if (s.melkBis > world.time) {
        const [x, dy] = lausPlatz(s, 0);
        const blink = Math.sin(t * 6) > 0;
        g.fillStyle = blink ? '#ffe27a' : '#f2b83a';
        g.fillRect(x + (x >= s.x ? 1 : -1), top + dy, 1, 1);
      }
    }
  });
}

// ---------- Marienkäfer ----------

function kaeferSchritt(dt) {
  const jz = jahreszeitNr(), nacht = nightness(sky.time);
  tiere.timer.kaefer -= dt;
  if (tiere.timer.kaefer <= 0) {
    tiere.timer.kaefer = rand(45, 110);
    if ((jz === 0 || jz === 1 || jz === 2 && Math.random() < 0.4) && nacht < 0.3 && tiere.kaefer.length < 3) {
      // Ziel: eine Pflanze mit Blattläusen, wo es nicht regnet
      const ziele = [];
      fuerJedeKolonie(k => {
        if (!k) return;
        for (const s of colony.sources) if (s.laeuse > 0 && s.amount > 0 && biomWetter(lebensraumVonArt(k.art)).regen < 0.2) ziele.push({ s, k });
      });
      if (ziele.length) {
        const z = ziele[randInt(0, ziele.length - 1)];
        if (!tiere.kaefer.some(b => b.s === z.s)) {
          const von = Math.random() < 0.5 ? -1 : 1;
          tiere.kaefer.push({ x: z.s.x + von * rand(60, 110), y: rand(20, 45), s: z.s, k: z.k, zustand: 'flug', t: 0, gefressen: 0, blick: -von, pruef: 0 });
        }
      }
    }
  }
  for (let i = tiere.kaefer.length - 1; i >= 0; i--) {
    const b = tiere.kaefer[i];
    b.t += dt;
    if (b.zustand === 'flug') {
      const top = columnTop(b.s.x), [lx, ldy] = lausPlatz(b.s, 0);
      const zx = lx + (b.blick > 0 ? -1 : 1), zy = top + ldy;
      const dx = zx - b.x, dy = zy - b.y, d = Math.hypot(dx, dy);
      if (b.s.amount <= 0 || !b.s.laeuse) { b.zustand = 'weg'; continue; }
      if (d < 1) { b.x = zx; b.y = zy; b.zustand = 'sitzt'; b.t = 0; continue; }
      const v = Math.min(d, 14 * dt);
      b.x += dx / d * v; b.y += dy / d * v + Math.sin(b.t * 9) * 0.15;
      b.blick = dx > 0 ? 1 : -1;
    } else if (b.zustand === 'sitzt') {
      // frisst ab und zu eine Laus, krabbelt etwas am Stängel
      if (b.t > 14) { b.t = 0; if (b.s.laeuse > 0) { b.s.laeuse--; b.gefressen++; } }
      if (b.gefressen >= 3 || !b.s.laeuse || b.s.amount <= 0 || regenAn(b.x) > 0.3) b.zustand = 'weg';
      // Ameise in der Nähe? Dann schnell weg!
      b.pruef -= dt;
      if (b.pruef <= 0) {
        b.pruef = 0.4;
        for (const a of b.k.ants) if (Math.abs(a.x - b.x) < 4 && Math.abs(a.y - b.y) < 5) { b.zustand = 'weg'; b.flucht = true; break; }
      }
    } else {   // wegfliegen: nach oben und zur Seite
      b.x += b.blick * 10 * dt; b.y -= (b.flucht ? 16 : 9) * dt;
      if (b.y < -6) tiere.kaefer.splice(i, 1);
    }
  }
}

function kaeferZeichnen(g) {
  const t = performance.now();
  for (const b of tiere.kaefer) {
    const x = Math.round(b.x), y = Math.round(b.y), s = b.blick;
    const fliegt = b.zustand !== 'sitzt';
    if (fliegt && (t / 40 | 0) % 2) {   // Flügel flirren
      g.fillStyle = 'rgba(236,236,244,0.75)';
      g.fillRect(x - 2, y - 3, 2, 1); g.fillRect(x + 1, y - 3, 2, 1);
    }
    g.fillStyle = '#d4342a'; g.fillRect(x - 1, y - 2, 3, 1); g.fillRect(x - 1, y - 1, 3, 1);
    g.fillStyle = '#f07060'; g.fillRect(x - 1 + (s > 0 ? 0 : 2), y - 2, 1, 1);   // Glanz
    g.fillStyle = '#1a1414'; g.fillRect(x, y - 1, 1, 1);                          // Punkte / Mittelnaht
    g.fillRect(x - 1 + (s > 0 ? 2 : 0), y - 2, 1, 1);
    g.fillRect(x + 2 * s, y - 1, 1, 1);                                           // Kopf
  }
}

// ---------- Vögel ----------

// Pixel-Karte eines Vogels (schaut nach rechts, Füße unten). Zeichen → Farbe aus der Vogelart.
// H Kopf, E Auge, k Schnabel, B Körper, W Flügel, C Brust, T Schwanz, L Beine
const VOGEL_KARTE = {
  steht: ['......HH..', '.....HHEHk', 'TT..BBHHC.', '.TBBWWWBC.', '..BWWWBBC.', '...BBBBC..', '....L.L...'],
  pickt: ['..........', '..........', 'TT..BBB...', '.TBBWWWBB.', '..BWWWBBHH', '...BBBBCHE', '....L.L..k'],
  flugA: ['...WW.....', '....WW.HH.', 'TTBBBBHHEk', '..BBBBC...'],
  flugB: ['.......HH.', 'TTBBBBHHEk', '..BBBBC...', '...WW.....', '..WW......'],
};
const VOGEL_ARTEN = {
  amsel: { H: '#2a2628', B: '#332e30', W: '#4a4346', C: '#3a3436', T: '#221e20', E: '#f0b040', k: '#f0a830', L: '#c88a3a' },
  rotkehlchen: { H: '#8a6a4a', B: '#7e6044', W: '#6a5038', C: '#e2703c', T: '#5e4630', E: '#141010', k: '#3a2c20', L: '#8a6040' },
  spatz: { H: '#8a8478', B: '#9a7448', W: '#6e4e30', C: '#d2c0a0', T: '#5e4228', E: '#141010', k: '#4a3c2c', L: '#a07a50' },
  wuestenlaeufer: { H: '#b49470', B: '#c4a27a', W: '#8e6e4c', C: '#ecdcc0', T: '#6a5038', E: '#141010', k: '#5a4632', L: '#9a7a5a' },
  tukan: { H: '#1c1a1c', B: '#1e1c1e', W: '#2c282c', C: '#f8f2d8', T: '#141214', E: '#58a8e8', k: '#f4a22a', L: '#5a6cb0' },
};
function vogelArt(biom) {
  if (biom === 'regenwald') return 'tukan';
  if (biom === 'wueste') return 'wuestenlaeufer';
  if (biom === 'wiese') return 'spatz';
  return winterGrad() > 0.5 ? 'rotkehlchen' : 'amsel';
}

function vogelSchritt(dt) {
  const nacht = nightness(sky.time);
  // Schwärme am Himmel
  tiere.timer.schwarm -= dt;
  if (tiere.timer.schwarm <= 0) {
    tiere.timer.schwarm = rand(25, 70);
    if (nacht < 0.3 && tiere.schwaerme.length < 2) {
      const von = Math.random() < 0.5 ? -1 : 1, n = randInt(3, 8), y = rand(14, 40), x0 = von < 0 ? -20 : W + 20;
      const vs = [];
      for (let k = 0; k < n; k++) vs.push({ dx: -von * (k * rand(4, 7)), dy: (k % 2 ? 1 : -1) * Math.ceil(k / 2) * rand(1.5, 3), ph: rand(0, 6.28) });
      tiere.schwaerme.push({ x: x0, y, v: -von * rand(14, 22), vs });
    }
  }
  for (let i = tiere.schwaerme.length - 1; i >= 0; i--) {
    const s = tiere.schwaerme[i];
    s.x += s.v * dt;
    s.y += Math.sin(world.time * 0.4 + i) * 0.05;
    if (s.x < -80 || s.x > W + 80) tiere.schwaerme.splice(i, 1);
  }
  // Ein Vogel landet nahe einem Nest
  tiere.timer.vogel -= dt;
  if (tiere.timer.vogel <= 0) {
    tiere.timer.vogel = rand(50, 120);
    if (nacht < 0.25 && tiere.voegel.length < 2 && kolonien.length) {
      const k = kolonien[randInt(0, kolonien.length - 1)], biom = lebensraumVonArt(k.art);
      if (biomWetter(biom).regen < 0.25) {
        const zx = Math.round(k.nest.entranceX + (Math.random() < 0.5 ? -1 : 1) * rand(20, 70));
        if (zx > k.nest.xMin + 5 && zx < k.nest.xMax - 5) {
          const von = Math.random() < 0.5 ? -1 : 1;
          tiere.voegel.push({ x: zx + von * 70, y: rand(10, 30), zx, k, art: vogelArt(biom), zustand: 'anflug', blick: -von, t: 0, hops: randInt(5, 10), pick: 0, scheuchen: 0 });
        }
      }
    }
  }
  for (let i = tiere.voegel.length - 1; i >= 0; i--) {
    const v = tiere.voegel[i];
    v.t += dt;
    const boden = columnTop(Math.round(v.x)) - 1;
    if (v.zustand === 'anflug') {
      const zy = columnTop(v.zx) - 1, dx = v.zx - v.x, dy = zy - v.y, d = Math.hypot(dx, dy);
      if (d < 1.5) { v.x = v.zx; v.y = zy; v.zustand = 'boden'; v.t = 0; v.naechst = rand(0.4, 1); continue; }
      const sp = Math.min(d, 30 * dt);
      v.x += dx / d * sp; v.y += dy / d * sp;
      v.blick = dx > 0 ? 1 : -1;
    } else if (v.zustand === 'boden') {
      v.y = boden; v.pick = Math.max(0, v.pick - dt);
      v.naechst -= dt;
      if (v.naechst <= 0) {
        if (v.hops <= 0 || regenAn(v.x) > 0.3 || nightness(sky.time) > 0.3) { v.zustand = 'abflug'; continue; }
        v.hops--;
        if (Math.random() < 0.55) {   // hüpfen
          const nx = v.x + (Math.random() < 0.7 ? v.blick : -v.blick) * randInt(2, 5);
          if (nx > v.k.nest.xMin + 3 && nx < v.k.nest.xMax - 3) { v.blick = nx > v.x ? 1 : -1; v.hopVon = v.x; v.hopZu = nx; v.hopT = 0; }
          v.naechst = rand(0.5, 1.1);
        } else {                      // picken
          v.pick = 0.35; v.naechst = rand(0.5, 1);
          vogelPickt(v);
        }
      }
      if (v.hopZu !== undefined) {
        v.hopT += dt * 4;
        if (v.hopT >= 1) { v.x = v.hopZu; v.hopZu = undefined; }
        else v.x = v.hopVon + (v.hopZu - v.hopVon) * v.hopT;
      }
      // Ameisen in der Nähe flüchten ins Nest
      v.scheuchen -= dt;
      if (v.scheuchen <= 0) { v.scheuchen = 0.5; ameisenScheuchen(v); }
    } else {   // abflug
      v.x += v.blick * 26 * dt; v.y -= 18 * dt;
      if (v.y < -10) tiere.voegel.splice(i, 1);
    }
  }
}

// Ameisen in der Nähe des Vogels laufen schnell ins Nest
function ameisenScheuchen(v) {
  const vorher = aktiveKolonie;
  kolonieWechseln(v.k);
  for (const a of ants) {
    if (a.caste === 'queen' || a.job || a.load || a.foe || a.state === 'flieht') continue;
    if (Math.abs(a.x - v.x) > 16 || isUnderground(a.x, a.y) || a.y < v.y - 8) continue;
    const goal = bfs(idx(a.x, a.y), i => { const x = i % W, y = (i / W) | 0; return y >= world.surface[x] + 8; }, N);
    if (setPath(a, goal)) { a.tip = null; a.carry = false; a.timer = 0; a.state = 'flieht'; a.pause = 0; }
  }
  if (vorher) kolonieWechseln(vorher);
}

// Pickt der Vogel genau dort, wo eine Ameise ist, erwischt er sie manchmal (nie die Königin)
function vogelPickt(v) {
  const sx = v.x + v.blick * 3;
  for (const a of v.k.ants) {
    if (a.caste !== 'worker' || a.job || a.load || a.dead) continue;
    if (Math.abs(a.x - sx) <= 1.5 && Math.abs(a.y - v.y) <= 2 && Math.random() < 0.3) {
      a.dead = true;
      v.hops = Math.min(v.hops, 1);   // satt: bald weg
      return;
    }
  }
}

function vogelZeichnen(g, v) {
  const fliegt = v.zustand !== 'boden';
  const karte = fliegt ? (Math.floor(performance.now() / 110) % 2 ? VOGEL_KARTE.flugA : VOGEL_KARTE.flugB)
    : v.pick > 0 ? VOGEL_KARTE.pickt : VOGEL_KARTE.steht;
  const farben = VOGEL_ARTEN[v.art];
  const hop = v.hopZu !== undefined ? -Math.round(Math.sin(v.hopT * Math.PI) * 2) : 0;
  const x0 = Math.round(v.x), y0 = Math.round(v.y) + hop;
  for (let r = 0; r < karte.length; r++) {
    const zeile = karte[r];
    for (let c = 0; c < zeile.length; c++) {
      const ch = zeile[c];
      if (ch === '.') continue;
      g.fillStyle = farben[ch];
      const dx = c - 5;
      g.fillRect(x0 + (v.blick > 0 ? dx : -dx), y0 - (karte.length - 1) + r, 1, 1);
    }
  }
  if (v.art === 'tukan' && !fliegt && v.pick <= 0) {   // großer Tukan-Schnabel
    g.fillStyle = farben.k; g.fillRect(x0 + (v.blick > 0 ? 5 : -7), y0 - 5, 3, 1); g.fillRect(x0 + (v.blick > 0 ? 5 : -6), y0 - 4, 2, 1);
  }
}

function schwaermeZeichnen(g) {
  const t = performance.now() / 1000, nacht = nightness(sky.time);
  g.fillStyle = nacht > 0.2 ? 'rgba(30,26,40,0.8)' : 'rgba(64,52,70,0.85)';
  for (const s of tiere.schwaerme) {
    for (const v of s.vs) {
      const x = Math.round(s.x + v.dx), y = Math.round(s.y + v.dy), oben = Math.sin(t * 9 + v.ph) > 0;
      g.fillRect(x, y, 1, 1);
      g.fillRect(x - 1, y - (oben ? 1 : 0), 1, 1);
      g.fillRect(x + 1, y - (oben ? 1 : 0), 1, 1);
    }
  }
}

// ---------- Kleinkram: Blätter, Blüten, Schmetterlinge, Glühwürmchen ----------

function teilchenSchritt(dt) {
  const jz = jahreszeitNr(), p = jahrPos() % 1;
  if (!tiere.stuecke || tiere.stueckeVon !== world.seed || Math.random() < 0.002) { tiere.stuecke = biomStuecke(); tiere.stueckeVon = world.seed; }
  // Herbst: Blätter fallen im Wald (und ein paar auf der Wiese); Frühling: Blütenblätter
  const st = tiere.stuecke;
  for (const s of st) {
    let rate = 0, farben = null;
    if (jz === 2 && (s.name === 'wald' || s.name === 'regenwald' && Math.random() < 0.15)) { rate = 0.9; farben = ['#d67a30', '#be4628', '#e4b23e', '#a06234']; }
    else if (jz === 0 && s.name === 'wald' && p < 0.8) { rate = 0.35; farben = ['#f6bccc', '#fcf4ee', '#f0a0b8']; }
    if (!rate) continue;
    const w = biomWetter(s.name);
    rate *= (s.b - s.a) / 320 * (1 + w.regen * 1.5);
    if (Math.random() < rate * dt && tiere.teilchen.length < 140) {
      tiere.teilchen.push({ x: rand(s.a, s.b), y: SURFACE_Y - rand(18, 40), vx: rand(-2, 4), ph: rand(0, 6.28), farbe: farben[randInt(0, farben.length - 1)], liegt: 0 });
    }
  }
  for (let i = tiere.teilchen.length - 1; i >= 0; i--) {
    const b = tiere.teilchen[i];
    if (b.liegt > 0) { b.liegt -= dt; if (b.liegt <= 0) tiere.teilchen.splice(i, 1); continue; }
    b.ph += dt * 2.4;
    b.x += (b.vx + Math.sin(b.ph) * 6) * dt;
    b.y += (3.5 + Math.cos(b.ph * 1.3) * 2) * dt;
    const xb = Math.round(b.x);
    if (xb < 0 || xb >= W) { tiere.teilchen.splice(i, 1); continue; }
    if (b.y >= obenY[xb] - 1) { b.y = obenY[xb] - 1; b.liegt = rand(6, 14); }
  }
  // Schmetterlinge im Sommer (Wiese, Wald) am Tag
  tiere.timer.falter -= dt;
  if (tiere.timer.falter <= 0) {
    tiere.timer.falter = rand(8, 20);
    if ((jz === 1 || jz === 0) && nightness(sky.time) < 0.2 && tiere.fliegen.length < 6) {
      const s = st.filter(q => q.name === 'wiese' || q.name === 'wald' || q.name === 'regenwald');
      if (s.length) {
        const q = s[randInt(0, s.length - 1)];
        if (biomWetter(q.name).regen < 0.15) {
          const farbe = q.name === 'regenwald' ? ['#3a8ae0', '#f2c230'][randInt(0, 1)] : ['#f4f0e8', '#f2c84a', '#e88a3a', '#9ab8f0'][randInt(0, 3)];
          tiere.fliegen.push({ x: rand(q.a, q.b), y: SURFACE_Y - rand(10, 30), vx: rand(-6, 6), vy: 0, ph: rand(0, 6.28), farbe, t: rand(25, 50) });
        }
      }
    }
  }
  for (let i = tiere.fliegen.length - 1; i >= 0; i--) {
    const f = tiere.fliegen[i];
    f.t -= dt; f.ph += dt * 3;
    if (Math.random() < dt * 0.6) f.vx = rand(-7, 7);
    f.x += f.vx * dt;
    const zielY = SURFACE_Y - 14 + Math.sin(f.ph * 0.4) * 8;
    f.y += ((zielY - f.y) * 0.6 + Math.sin(f.ph * 2.3) * 6) * dt;
    if (f.t <= 0 || regenAn(f.x) > 0.3) { f.y -= 20 * dt; if (f.y < -4 || f.t < -6) tiere.fliegen.splice(i, 1); }
    else if (f.x < 2 || f.x > W - 2) tiere.fliegen.splice(i, 1);
  }
  // Glühwürmchen: Sommernächte (und spätes Frühjahr) im Wald, auf der Wiese, im Regenwald
  const nacht = nightness(sky.time);
  const sollen = (jz === 1 || (jz === 0 && p > 0.6)) && nacht > 0.4 ? 1 : 0;
  if (sollen && tiere.glueh.length < 70 && Math.random() < dt * 8) {
    const s = st.filter(q => q.name !== 'wueste' && biomWetter(q.name).regen < 0.3);
    if (s.length) { const q = s[randInt(0, s.length - 1)]; tiere.glueh.push({ x: rand(q.a, q.b), y: SURFACE_Y - rand(3, 26), ph: rand(0, 6.28), v: rand(0.5, 1.2), t: rand(20, 50) }); }
  }
  for (let i = tiere.glueh.length - 1; i >= 0; i--) {
    const f = tiere.glueh[i];
    f.t -= dt; f.ph += dt * f.v;
    f.x += Math.sin(f.ph * 0.7) * 2.2 * dt;
    f.y += Math.cos(f.ph * 0.9) * 1.6 * dt;
    if (f.t <= 0 || !sollen && Math.random() < dt * 0.5) tiere.glueh.splice(i, 1);
  }
}

function teilchenZeichnen(g) {
  for (const b of tiere.teilchen) { g.fillStyle = b.farbe; g.fillRect(Math.round(b.x), Math.round(b.y), 1, 1); }
  const t = performance.now() / 1000;
  for (const f of tiere.fliegen) {
    const x = Math.round(f.x), y = Math.round(f.y), auf = Math.sin(t * 16 + f.ph) > 0;
    g.fillStyle = '#2a2020'; g.fillRect(x, y, 1, 1);
    g.fillStyle = f.farbe;
    if (auf) { g.fillRect(x - 1, y - 1, 1, 1); g.fillRect(x + 1, y - 1, 1, 1); }
    else { g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); }
  }
}

// Glühwürmchen leuchten über dem dunklen Bild (Bildschirm-Auflösung, „Licht dazu“)
const gluehBild = (() => {
  const c = makeLayer(32, 32), g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,200,1)'); gr.addColorStop(0.18, 'rgba(230,255,120,0.75)');
  gr.addColorStop(0.5, 'rgba(170,230,60,0.22)'); gr.addColorStop(1, 'rgba(120,200,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return c;
})();
function gluehZeichnen(g, cw, ch, cam) {
  if (!tiere.glueh.length) return;
  const z = cam.zoom, ox = cw / 2 - cam.x * z, oy = ch / 2 - cam.y * z;
  const gr = Math.max(18, z * 5.5);
  g.globalCompositeOperation = 'lighter';
  for (const f of tiere.glueh) {
    const a = Math.max(0, Math.sin(f.ph * 2.2));
    if (a < 0.05) continue;
    const sx = f.x * z + ox, sy = f.y * z + oy;
    if (sx < -gr || sy < -gr || sx > cw + gr || sy > ch + gr) continue;
    g.globalAlpha = a * Math.min(1, f.t / 3);
    g.drawImage(gluehBild, sx - gr / 2, sy - gr / 2, gr, gr);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

// ---------- Zusammen ----------

const regenAn = x => stueckAn(spRegen, Math.max(0, Math.min(W - 1, x)));

function tiereSchritt(dt) {
  laeuseAuffrischen(dt);
  kaeferSchritt(dt);
  vogelSchritt(dt);
  teilchenSchritt(dt);
}

// Ferne Vögel: hinter dem Wald (aus drawSkyForeground)
function tiereHinten(g) { schwaermeZeichnen(g); }
// Tiere am Boden und in der Luft vor dem Wald (in die Szene, nach dem Boden)
function tiereVorne(g) {
  laeuseZeichnen(g);
  teilchenZeichnen(g);
  kaeferZeichnen(g);
  for (const v of tiere.voegel) vogelZeichnen(g, v);
}

function tiereLeeren() {
  tiere.kaefer.length = 0; tiere.voegel.length = 0; tiere.schwaerme.length = 0;
  tiere.fliegen.length = 0; tiere.teilchen.length = 0; tiere.glueh.length = 0;
}
