'use strict';

// Sound (Stufe 6): Alle Töne werden mit der Web-Audio-API erzeugt – keine Sound-Dateien, kein Download.
// Der Sound schaut nur zu: Er liest den Spielzustand (Ameisen, Feinde, Tageszeit, Kamera) und ändert
// daran nichts. Was gerade im Bild ist, ist zu hören (Krabbeln, Graben, Kampf), und je näher man
// heranzoomt, desto lauter. Links/rechts im Bild = links/rechts im Lautsprecher.
//
// Ebenen:
//  - Atmosphäre: leiser Wind + weicher, tiefer Klangteppich (immer da, sehr ruhig)
//  - Vögel am Tag, Grillen in der Nacht (lauter, wenn man oben an der Oberfläche ist)
//  - Krabbeln: feine Tipp-Geräusche laufender Ameisen im Bild
//  - Graben: leises Knirschen von grabenden Ameisen im Bild
//  - Kampf: Klacken von Kiefern, wenn Ameisen gegen Feinde kämpfen
//
// Bedienung: Knopf 🔊 oben rechts (Klick = stumm/an), Schieber = Lautstärke, Taste M = stumm.
// Browser erlauben Ton erst nach einem Klick oder Tastendruck – darum startet der Sound dann.

const SOUND_KEY = 'ameisen-sim-sound';

const sound = {
  ctx: null,          // AudioContext (erst nach dem ersten Klick)
  master: null,       // Gesamt-Lautstärke
  volume: 0.6,        // 0..1 (Schieber)
  muted: false,
  noise: null,        // vorberechnetes Rauschen, für Wind und kurze Geräusche
  layers: {},         // Dauer-Ebenen (Wind, Teppich, Grillen)
  next: { crawl: 0, dig: 0, fight: 0, bird: 3, chime: 20 },   // wann das nächste Einzel-Geräusch kommt
};

// Einstellungen merken (Lautstärke, stumm)
try {
  const s = JSON.parse(localStorage.getItem(SOUND_KEY));
  if (s) { sound.volume = Math.max(0, Math.min(1, +s.volume || 0)); sound.muted = !!s.muted; }
} catch (e) { /* egal, dann Standard */ }
function saveSoundSettings() {
  try { localStorage.setItem(SOUND_KEY, JSON.stringify({ volume: sound.volume, muted: sound.muted })); } catch (e) { /* egal */ }
}

// ---------- Aufbau ----------

function startSound() {
  if (sound.ctx) { if (sound.ctx.state === 'suspended') sound.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;   // ganz alter Browser: dann eben ohne Ton
  const ac = sound.ctx = new AC();

  // Ein sanfter Begrenzer am Ende, damit es nie knallt
  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -14; limiter.knee.value = 10; limiter.ratio.value = 6;
  limiter.connect(ac.destination);
  sound.master = ac.createGain();
  sound.master.gain.value = masterLevel();
  sound.master.connect(limiter);

  // 2 Sekunden „rosa“ Rauschen (weicher als weißes Rauschen)
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
  }
  sound.noise = buf;

  buildWind(ac);
  buildPad(ac);
  buildCrickets(ac);
}

function masterLevel() { return sound.muted ? 0 : sound.volume * sound.volume * 0.9; }   // Quadrat = natürlicher Regler

// Hilfen: eine Ebene mit eigener Lautstärke, die man weich nachregeln kann
function layerGain(ac, name) {
  const g = ac.createGain();
  g.gain.value = 0;
  g.connect(sound.master);
  sound.layers[name] = g;
  return g;
}
function fadeTo(g, v, time) {
  if (!g) return;
  const t = sound.ctx.currentTime;
  g.gain.cancelScheduledValues(t);
  g.gain.setTargetAtTime(v, t, time);
}
function loopNoise(ac) {
  const src = ac.createBufferSource();
  src.buffer = sound.noise; src.loop = true;
  src.start(0, Math.random() * 2);
  return src;
}
// Langsames Schwanken (LFO) auf einen Regler
function wobble(ac, param, rate, depth) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = rate; g.gain.value = depth;
  o.connect(g); g.connect(param); o.start();
}

// Wind: gefiltertes Rauschen, das langsam an- und abschwillt
function buildWind(ac) {
  const out = layerGain(ac, 'wind');
  const f = ac.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.7;
  wobble(ac, f.frequency, 0.05, 180);
  const swell = ac.createGain(); swell.gain.value = 0.7;
  wobble(ac, swell.gain, 0.08, 0.3);
  loopNoise(ac).connect(f); f.connect(swell); swell.connect(out);
}

// Klangteppich: ein paar tiefe, leicht verstimmte Sinustöne (ruhiger Akkord), ganz leise
function buildPad(ac) {
  const out = layerGain(ac, 'pad');
  const f = ac.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 700;
  f.connect(out);
  for (const [hz, v] of [[110, 0.35], [164.8, 0.25], [220.6, 0.18], [277.2, 0.12], [329.0, 0.08]]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = hz;
    g.gain.value = v;
    wobble(ac, g.gain, 0.03 + Math.random() * 0.05, v * 0.5);   // jeder Ton atmet etwas anders
    o.connect(g); g.connect(f); o.start();
  }
}

// Grillen: hoher Ton, schnell zirpend (Pulse), in Gruppen an und aus
function buildCrickets(ac) {
  const out = layerGain(ac, 'crickets');
  for (const [hz, rate, group, pan] of [[4400, 28, 0.55, -0.5], [4750, 31, 0.43, 0.45]]) {
    const o = ac.createOscillator(); o.frequency.value = hz;
    const chirp = ac.createGain(); chirp.gain.value = 0;
    // schnelles Zirpen: Rechteck-LFO auf die Lautstärke
    const lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = rate;
    const lg = ac.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(chirp.gain);
    // Gruppen: zirpt ein paar Mal, dann Pause
    const grp = ac.createGain(); grp.gain.value = 0;
    const glfo = ac.createOscillator(); glfo.type = 'square'; glfo.frequency.value = group;
    const gg = ac.createGain(); gg.gain.value = 0.5;
    glfo.connect(gg); gg.connect(grp.gain);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    o.connect(chirp); chirp.connect(grp);
    if (p) { p.pan.value = pan; grp.connect(p); p.connect(out); } else grp.connect(out);
    o.start(); lfo.start(); glfo.start();
  }
}

// ---------- Einzel-Geräusche ----------

// Kurzer Rausch-Stoß durch einen Filter (Tippen, Knirschen, Klacken)
function burst(type, freq, q, dur, vol, pan, when) {
  const ac = sound.ctx, t = when || ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = sound.noise;
  const f = ac.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.004, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g);
  connectPanned(g, pan);
  src.start(t, Math.random() * 1.8, dur + 0.02);
}
function connectPanned(node, pan) {
  const ac = sound.ctx;
  if (ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan || 0));
    node.connect(p); p.connect(sound.master);
  } else node.connect(sound.master);
}

// Ein Vogel: kleine Melodie aus 2–6 Pfeiftönen, die hoch oder runter gleiten
function bird(vol, pan) {
  const ac = sound.ctx;
  const kind = Math.random();
  let t = ac.currentTime + 0.02;
  const n = 2 + Math.floor(Math.random() * 5);
  const base = 2200 + Math.random() * 1800;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine';
  g.gain.value = 0;
  o.connect(g); connectPanned(g, pan);
  o.frequency.setValueAtTime(base, t);
  for (let k = 0; k < n; k++) {
    const len = kind < 0.5 ? 0.07 + Math.random() * 0.05 : 0.14 + Math.random() * 0.12;
    const from = base * (0.85 + Math.random() * 0.3), to = from * (kind < 0.5 ? 1.35 : 0.7 + Math.random() * 0.6);
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.linearRampToValueAtTime(0, t + len);
    t += len + 0.04 + Math.random() * 0.08;
  }
  o.start(ac.currentTime); o.stop(t + 0.05);
}

// Ab und zu ein ganz leiser, weicher Glockenton (Pentatonik) – nur für die ruhige Stimmung
function chime(vol) {
  const ac = sound.ctx, t = ac.currentTime + 0.02;
  const notes = [440, 493.9, 554.4, 659.3, 740, 880];
  const hz = notes[Math.floor(Math.random() * notes.length)];
  for (const [mul, v] of [[1, 1], [2.01, 0.25]]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = hz * mul;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * v, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    o.connect(g); connectPanned(g, Math.random() * 1.2 - 0.6);
    o.start(t); o.stop(t + 3.6);
  }
}

// ---------- Jedes Bild: Spielzustand lesen und Ton anpassen ----------

let soundLast = 0;
function updateSound() {
  if (!sound.ctx || sound.ctx.state !== 'running' || sound.muted || sound.volume <= 0) return;
  const now = sound.ctx.currentTime;
  const dt = Math.min(0.25, now - soundLast); soundLast = now;

  // Was ist im Bild? (Kamera aus main.js)
  const hw = canvas.width / 2 / cam.zoom, hh = canvas.height / 2 / cam.zoom;
  const x0 = cam.x - hw, x1 = cam.x + hw, y0 = cam.y - hh, y1 = cam.y + hh;
  const near = Math.min(1, Math.max(0.15, (cam.zoom - minZoom()) / (maxZoom() * 0.35 - minZoom())));   // 0.15 weit weg … 1 ganz nah
  const skyPart = Math.max(0, Math.min(1, (SURFACE_Y - y0) / (y1 - y0) * 2 + 0.15));   // wie viel Oberfläche/Himmel zu sehen ist
  const night = nightness(sky.time);
  const running = !paused;

  // Dauer-Ebenen weich nachregeln
  fadeTo(sound.layers.wind, 0.10 + 0.22 * skyPart, 1.5);
  fadeTo(sound.layers.pad, 0.035 + 0.02 * night, 2);
  // Wetter (wetter.js): bei Regen keine Vögel und Grillen, im Winter keine Grillen
  const regen = typeof regenImBild === 'function' ? regenImBild() : 0;
  const winter = typeof winterGrad === 'function' ? winterGrad() : 0;
  fadeTo(sound.layers.crickets, night * (0.012 + 0.03 * skyPart) * (1 - regen) * (1 - winter), 2);

  // Ameisen im Bild zählen: laufend, grabend, kämpfend (mit mittlerer Position für links/rechts)
  let walk = 0, dig = 0, fight = 0, wx = 0, dx = 0, fx = 0;
  if (running) {
    for (const a of ants) {
      if (a.dead || a.x < x0 || a.x > x1 || a.y < y0 || a.y > y1) continue;
      const s = a.state;
      if (s === 'digging') { dig++; dx += a.x; }
      else if (s === 'fight' || s === 'attack') { fight++; fx += a.x; }
      else if (a.path && s !== 'rest') { walk++; wx += a.x; }
    }
  }
  const panOf = (sum, n) => n ? ((sum / n - cam.x) / hw) * 0.8 : 0;
  const randPan = (sum, n) => panOf(sum, n) + (Math.random() - 0.5) * 0.6;
  const tempo = Math.min(2, Math.sqrt(speed));   // Zeitraffer: etwas mehr Gewusel, aber nicht chaotisch

  // Krabbeln: viele kleine, sehr leise Tipp-Geräusche (höchstens ~25 pro Sekunde)
  sound.next.crawl -= dt;
  if (walk > 0 && sound.next.crawl <= 0) {
    const rate = Math.min(25, 2 + walk * 0.6 * near * tempo);
    burst('highpass', 5200 + Math.random() * 2500, 0.8, 0.012 + Math.random() * 0.01,
      0.05 + 0.10 * near, randPan(wx, walk));
    sound.next.crawl = (0.5 + Math.random()) / rate;
  }
  // Graben: dumpferes Knirschen, oft zwei kurz hintereinander
  sound.next.dig -= dt;
  if (dig > 0 && sound.next.dig <= 0) {
    const rate = Math.min(8, 0.6 + dig * 0.5 * near * tempo);
    const pan = randPan(dx, dig), v = 0.10 + 0.22 * near, t = sound.ctx.currentTime;
    burst('bandpass', 900 + Math.random() * 900, 1.4, 0.05 + Math.random() * 0.05, v, pan, t);
    if (Math.random() < 0.6) burst('bandpass', 1300 + Math.random() * 900, 1.6, 0.04, v * 0.6, pan, t + 0.07 + Math.random() * 0.05);
    sound.next.dig = (0.5 + Math.random()) / rate;
  }
  // Kampf: helles, trockenes Klacken
  sound.next.fight -= dt;
  if (fight > 0 && sound.next.fight <= 0) {
    const rate = Math.min(10, 2 + fight * 0.8 * tempo);
    burst('bandpass', 2500 + Math.random() * 1500, 4, 0.025, 0.18 + 0.2 * near, randPan(fx, fight));
    sound.next.fight = (0.5 + Math.random()) / rate;
  }
  // Vögel am Tag (seltener in der Dämmerung, kaum unter der Erde)
  sound.next.bird -= dt;
  if (sound.next.bird <= 0) {
    if (night < 0.6 && Math.random() < (1 - night) * (0.25 + 0.75 * skyPart) * (1 - regen) * (1 - winter * 0.6)) bird(0.03 + 0.05 * skyPart, Math.random() * 1.6 - 0.8);
    sound.next.bird = 1.5 + Math.random() * 6;
  }
  // Ganz selten ein weicher Glockenton
  sound.next.chime -= dt;
  if (sound.next.chime <= 0) {
    chime(0.02);
    sound.next.chime = 25 + Math.random() * 40;
  }
}
setInterval(updateSound, 50);   // 20× pro Sekunde reicht, unabhängig von der Spielschleife

// ---------- Bedienung: Knopf, Schieber, Taste M ----------

function setMuted(m) {
  sound.muted = m;
  if (sound.ctx) fadeTo(sound.master, masterLevel(), 0.08);
  saveSoundSettings();
  showSoundUi();
}
function setVolume(v) {
  sound.volume = Math.max(0, Math.min(1, v));
  if (sound.volume > 0 && sound.muted) sound.muted = false;
  if (sound.ctx) fadeTo(sound.master, masterLevel(), 0.08);
  saveSoundSettings();
  showSoundUi();
}
function showSoundUi() {
  const b = document.getElementById('ton'), r = document.getElementById('lautstaerke');
  if (!b) return;
  const off = sound.muted || sound.volume === 0;
  b.textContent = off ? '🔇' : sound.volume < 0.4 ? '🔈' : '🔊';
  b.title = off ? 'Ton an (Taste M)' : 'Ton aus (Taste M)';
  if (r && +r.value !== Math.round(sound.volume * 100)) r.value = Math.round(sound.volume * 100);
}

(function setupSoundUi() {
  const b = document.getElementById('ton'), r = document.getElementById('lautstaerke');
  if (b) b.addEventListener('click', e => { startSound(); setMuted(!sound.muted); e.currentTarget.blur(); });
  if (r) {
    r.addEventListener('input', () => { startSound(); setVolume(+r.value / 100); });
    r.addEventListener('change', () => r.blur());
  }
  window.addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') { startSound(); setMuted(!sound.muted); } });
  // Der erste Klick oder Tastendruck irgendwo schaltet den Ton frei (Browser-Regel)
  const unlock = () => { startSound(); if (sound.ctx && sound.ctx.state === 'running') {
    window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); } };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  showSoundUi();
})();
