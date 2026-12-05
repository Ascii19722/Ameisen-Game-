'use strict';

// HINLEGE-MODUS (extra einschaltbar, Taste H oder Knopf „HINLEGEN“).
// Normal ist das Spiel reines Zuschauen. Im Hinlege-Modus kann man mit einem Klick Dinge in die Welt legen,
// auf die die Ameisen von selbst reagieren:
//   Pflanzen  → Sammlerinnen schneiden Futter ab (wie bei wilden Pflanzen)
//   Käfer     → mehrere Ameisen tragen ihn gemeinsam zum Eingang
//   Körner    → einzelne Futterstücke, werden in die Vorratskammer getragen
//   Stein     → kommt in den Boden; grabende Ameisen stoßen dagegen und graben drumherum
//   Spinne    → Feind, die Ameisen wehren sich
//   Wegnehmen → entfernt Pflanzen, Beute, Körner und Steine an der Stelle
// Klicken = hinlegen, Ziehen = Bild verschieben (wie immer).

const HINLEGEN = {
  plant:       { emoji: '🌿', name: 'Blattpflanze' },
  flower:      { emoji: '🌼', name: 'Blume' },
  seeds:       { emoji: '🌾', name: 'Gras' },
  beetle:      { emoji: '🪲', name: 'Käfer' },
  grasshopper: { emoji: '🦗', name: 'Heuschrecke' },
  koerner:     { emoji: '🫘', name: 'Körner' },
  stein:       { emoji: '🪨', name: 'Stein' },
  spinne:      { emoji: '🕷️', name: 'Spinne' },
  weg:         { emoji: '🧹', name: 'Wegnehmen' },
};
const hinlegen = { an: false, was: 'plant', maus: null, meldung: '', meldungZeit: 0 };

// ---------- Leiste unten ----------
const leiste = document.getElementById('hinlegeLeiste');
for (const [key, d] of Object.entries(HINLEGEN)) {
  const b = document.createElement('button');
  b.dataset.was = key;
  b.innerHTML = `<span>${d.emoji}</span>${d.name}`;
  b.addEventListener('click', () => { hinlegen.was = key; zeigeLeiste(); b.blur(); });
  leiste.appendChild(b);
}
const hinlegeKnopf = document.getElementById('hinlegen');
const hinlegeBox = document.getElementById('hinlegeBox') || leiste;
function zeigeLeiste() {
  hinlegeBox.style.display = hinlegen.an ? 'flex' : 'none';
  hinlegeKnopf.classList.toggle('an', hinlegen.an);
  leiste.querySelectorAll('button').forEach(b => b.classList.toggle('an', b.dataset.was === hinlegen.was));
  canvas.style.cursor = hinlegen.an ? 'crosshair' : 'grab';
}
function hinlegenUmschalten() { hinlegen.an = !hinlegen.an; zeigeLeiste(); }
hinlegeKnopf.addEventListener('click', e => { e.currentTarget.blur(); hinlegenUmschalten(); });
window.addEventListener('keydown', e => {
  if (e.key === 'h' || e.key === 'H') hinlegenUmschalten();
  if (e.key === 'Escape' && hinlegen.an) hinlegenUmschalten();
});
zeigeLeiste();

// ---------- Maus: Klick (ohne Ziehen) legt hin ----------
function weltPunkt(e) {
  const sx = e.offsetX * pxScale, sy = e.offsetY * pxScale;
  return { x: cam.x + (sx - canvas.width / 2) / cam.zoom, y: cam.y + (sy - canvas.height / 2) / cam.zoom };
}
let klickStart = null;
canvas.addEventListener('mousedown', e => { klickStart = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('mouseup', e => {
  const s = klickStart; klickStart = null;
  if (!hinlegen.an || !s || e.button !== 0) return;
  if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 5) return;   // war Ziehen, kein Klick
  const p = weltPunkt(e);
  legeHin(hinlegen.was, p.x, p.y);
});
canvas.addEventListener('mousemove', e => { hinlegen.maus = weltPunkt(e); });
canvas.addEventListener('mouseleave', () => { hinlegen.maus = null; });
// nach dem Ziehen (main.js setzt „grab“) wieder das Fadenkreuz zeigen
window.addEventListener('mouseup', () => { if (hinlegen.an) setTimeout(() => { canvas.style.cursor = 'crosshair'; }, 0); });

function melde(text) { hinlegen.meldung = text; hinlegen.meldungZeit = 2.5; }

// ---------- Hinlegen ----------
// Was man hinlegt, gehört der Kolonie, in deren Gebiet die Stelle liegt (links Waldameisen, rechts Feuerameisen)
function kolonieBei(x) {
  if (typeof kolonien === 'undefined' || !kolonien.length) return null;
  return kolonien.find(k => x >= k.nest.xMin - 3 && x <= k.nest.xMax + 3)
    || kolonien.reduce((b, k) => Math.abs(k.nest.entranceX - x) < Math.abs(b.nest.entranceX - x) ? k : b);
}
function legeHin(was, wx, wy) {
  const k = kolonieBei(Math.round(wx));
  if (!k) return legeHinEiner(was, wx, wy);
  const vorher = aktiveKolonie;
  kolonieWechseln(k);
  try { return legeHinEiner(was, wx, wy); } finally { kolonieWechseln(vorher); }
}
function legeHinEiner(was, wx, wy) {
  const x = Math.round(wx), y = Math.round(wy);
  if (x < 6 || x >= W - 6 || y < 0 || y >= H) return melde('Zu nah am Rand');
  if (was === 'stein') return legeStein(x, y);
  if (was === 'weg') return wegnehmen(x, y);
  if (was === 'spinne') return legeSpinne(x);
  if (isEntranceColumn(x) || Math.abs(x - world.entranceX) < 4) return melde('Nicht direkt auf den Eingang');
  if (PFLANZEN[was]) {
    if (colony.sources.length >= 20) return melde('Schon genug Pflanzen da');
    if (colony.sources.some(s => Math.abs(s.x - x) < 6)) return melde('Da steht schon eine Pflanze');
    const m = PFLANZEN[was].menge || [6, 14], max = m[1];
    colony.sources.push({ x, kind: was, amount: max, max });
    return melde(`${HINLEGEN[was].emoji} ${HINLEGEN[was].name} gepflanzt`);
  }
  if (PREY[was]) {
    if (colony.prey.length >= 6) return melde('Schon genug Beute da');
    if (colony.prey.some(p => Math.abs(p.x - x) < 8)) return melde('Da liegt schon Beute');
    colony.prey.push({ x, y: columnTop(x) - 1, kind: was, need: PREY[was].need, portions: PREY[was].portions,
      carriers: [], moving: false, wait: 0 });
    return melde(`${HINLEGEN[was].emoji} ${HINLEGEN[was].name} hingelegt`);
  }
  if (was === 'koerner') {
    const draussen = colony.food.filter(f => !f.room && !f.by).length;
    if (draussen >= 40) return melde('Es liegen schon viele Körner herum');
    for (let k = 0; k < 5; k++) {
      let kx = Math.max(4, Math.min(W - 5, x + randInt(-3, 3)));
      if (isEntranceColumn(kx)) kx = x;
      const f = { kind: 'seed', room: null, lvl: 0, by: null, claim: null };
      colony.food.push(f);
      dropLoose(f, kx, columnTop(kx) - 1);
    }
    return melde('🫘 Körner verstreut');
  }
}

// Stein: nur in festen Boden (Gänge bleiben frei, die Ameisen werden nicht eingemauert)
function legeStein(x, y) {
  if (y < world.surface[x] + 3) return melde('Steine kommen in den Boden – weiter unten klicken');
  const r = 4;
  let n = 0;
  for (let yy = y - r; yy <= y + r; yy++) {
    for (let xx = x - r - 1; xx <= x + r + 1; xx++) {
      if (xx < 3 || xx >= W - 3 || yy >= H - 3 || yy < world.surface[xx] + 2) continue;
      const dx = (xx - x) / (r + 1), dy = (yy - y) / r;
      if (dx * dx + dy * dy > 1 + rand(-0.15, 0.1)) continue;
      const i = idx(xx, yy), c = world.cells[i];
      if (c === SAND || c === LOOSE) { world.cells[i] = ROCK; n++; }
    }
  }
  if (!n) return melde('Hier ist kein fester Boden');
  markDirty(x - r - 2, y - r - 1, x + r + 2, y + r + 1);
  melde('🪨 Stein in den Boden gelegt');
}

function legeSpinne(x) {
  if (enemies.some(e => e.type === 'spider')) return melde('Es ist schon eine Spinne da');
  const y = groundTop(x) - 1;
  enemies.push({ type: 'spider', x, y, hp: ENEMY.spider.hp, maxHp: ENEMY.spider.hp, state: 'come',
    targetX: x, life: 0, foe: null, walk: 0, face: x < world.entranceX ? 1 : -1 });
  melde('🕷️ Spinne losgelassen – die Ameisen wehren sich!');
}

// Wegnehmen: alles in der Nähe des Klicks
function wegnehmen(x, y) {
  let n = 0;
  const nah = 6;
  const beiArbeit = test => { for (const a of ants) if (a.job && test(a.job)) { endJob(a); decide(a); } };
  for (const s of colony.sources.filter(s => Math.abs(s.x - x) < nah)) {
    beiArbeit(j => j.source === s);
    colony.sources.splice(colony.sources.indexOf(s), 1); n++;
  }
  for (const p of colony.prey.filter(p => Math.abs(p.x - x) < nah && Math.abs(p.y - y) < 12)) {
    beiArbeit(j => j.prey === p);
    colony.prey.splice(colony.prey.indexOf(p), 1); n++;
  }
  for (const f of colony.food.filter(f => !f.room && !f.by && Math.abs(f.x - x) < nah && Math.abs(f.y - y) < nah)) {
    beiArbeit(j => j.item === f);
    removeItem(f); n++;
  }
  // Steine im Umkreis werden wieder zu Sand
  let st = 0;
  for (let yy = y - 5; yy <= y + 5; yy++) {
    for (let xx = x - 5; xx <= x + 5; xx++) {
      if (xx < 0 || xx >= W || yy < 0 || yy >= H || (xx - x) ** 2 + (yy - y) ** 2 > 25) continue;
      const i = idx(xx, yy);
      if (world.cells[i] === ROCK) { world.cells[i] = SAND; st++; }
    }
  }
  if (st) { markDirty(x - 6, y - 6, x + 6, y + 6); n++; }
  melde(n ? '🧹 Weggenommen' : 'Hier ist nichts zum Wegnehmen');
}

// ---------- Anzeige: Vorschau an der Maus + kurze Meldung ----------
function drawHinlegen(dt) {
  if (hinlegen.meldungZeit > 0) hinlegen.meldungZeit -= dt;
  if (!hinlegen.an) return;
  const u = canvas.height / 1080;
  const m = hinlegen.maus;
  if (m) {
    const sx = canvas.width / 2 + (m.x - cam.x) * cam.zoom, sy = canvas.height / 2 + (m.y - cam.y) * cam.zoom;
    ctx.font = `${Math.round(34 * u)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // kleiner Ring zeigt genau die Stelle, an der es landet
    ctx.strokeStyle = 'rgba(255, 246, 234, 0.9)';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.arc(sx, sy, 7 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.8;
    ctx.fillText(HINLEGEN[hinlegen.was].emoji, sx, sy - 30 * u);
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }
  zeigeTipp();
}

// Tipp über der Leiste (HTML): kurze Meldung nach dem Hinlegen, sonst die Bedienung.
// Nur ändern, wenn sich der Text ändert (spart dem Browser Arbeit).
const hinlegeTipp = document.getElementById('hinlegeTipp');
function zeigeTipp() {
  if (!hinlegeTipp) return;
  const meldung = hinlegen.meldungZeit > 0;
  const text = meldung ? hinlegen.meldung
    : `${HINLEGEN[hinlegen.was].emoji} ${HINLEGEN[hinlegen.was].name} · Klicken = hinlegen · Ziehen = verschieben · H oder Esc = aus`;
  if (hinlegeTipp.textContent !== text) hinlegeTipp.textContent = text;
  hinlegeTipp.classList.toggle('meldung', meldung);
}

window.sim.legeHin = legeHin;
window.sim.hinlegen = hinlegen;
