'use strict';

// Hochzeitsflug: Ist eine Kolonie groß genug, krabbeln an einem hellen Tag geflügelte junge Königinnen und
// Männchen aus dem Nest und fliegen los. Die Männchen verschwinden am Himmel. Einige Königinnen landen
// irgendwo, werfen ihre Flügel ab, graben sich ein und verschließen den Eingang (neue Kolonie, „Gründung“).
// In der kleinen Kammer legt sie Eier; nach und nach kommen Larve, Kokon und die erste kleine Arbeiterin.
//
// Die Flieger gehören zu keiner Kolonie (sie fliegen über alle Gebiete) und laufen nicht über die Ameisen-KI.
// Bilder: „Jungkoenigin_Seite_Fliegen/Abwerfen“ aus Claude Design (Feuer-, Honig-, Bulletameise).
// Ohne eigene Bilder (Waldameise): Königinnen-Bild mit gemalten, durchsichtigen Flügeln.

const HOCHZEIT_AB = 60;                  // so viele Ameisen braucht eine Kolonie
const HOCHZEIT_PAUSE = [900, 1500];      // Spielsekunden zwischen zwei Flügen derselben Kolonie (3–5 Tage)
const HOCHZEIT_ERSTER = [300, 700];      // der erste Flug kommt früher
const GRUENDUNGEN_MAX = 8;
const FLUG_TEMPO = 14;                   // Welt-Pixel pro Sekunde

const hochzeit = { flieger: [], gruendungen: [], meldung: null };

// ---------- Ablauf je Kolonie ----------
function hochzeitKolonie(dt) {
  if (colony.flugTimer === undefined) colony.flugTimer = rand(...HOCHZEIT_ERSTER);
  if (ants.length < HOCHZEIT_AB) return;
  colony.flugTimer -= dt;
  if (colony.flugTimer > 0 || nightness(sky.time) > 0) return;
  colony.flugTimer = rand(...HOCHZEIT_PAUSE);
  const ex = pickRandom(world.entrances, () => true) ?? world.entranceX;
  const prinzessinnen = randInt(3, 5), maennchen = randInt(4, 7);
  for (let i = 0; i < prinzessinnen + maennchen; i++) {
    const face = Math.random() < 0.5 ? -1 : 1;
    hochzeit.flieger.push({
      art: colony.art, typ: i < prinzessinnen ? 'p' : 'm', x: ex + rand(-1, 1), y: columnTop(ex) - 1,
      vx: 0, vy: 0, face, phase: 'raus', t: rand(0.3, 1.5) + i * rand(0.4, 0.9), lauf: rand(1.5, 4),
      ph: Math.random() * 6.28, hoehe: SURFACE_Y - rand(20, 60), dauer: rand(10, 28),
    });
  }
  hochzeitMeldung(`💍 Hochzeitsflug bei den ${ARTEN[colony.art] ? ARTEN[colony.art].kurz : 'Ameisen'}!`);
}

// ---------- Flieger bewegen (einmal pro Schritt für alle) ----------
function bodenY(x) { return columnTop(Math.max(1, Math.min(W - 2, Math.round(x)))) - 1; }

function hochzeitSchritt(dt) {
  const fl = hochzeit.flieger;
  for (let i = fl.length - 1; i >= 0; i--) {
    const f = fl[i];
    f.t -= dt;
    if (f.phase === 'raus') {   // erst im Eingang warten, dann ein Stück über den Boden krabbeln
      if (f.t > 0) continue;
      f.x += f.face * 5 * dt;
      f.y = bodenY(f.x);
      f.lauf -= dt;
      f.schritt = (f.schritt || 0) + dt * 8;
      if (f.lauf <= 0 || f.x < 3 || f.x > W - 3) { f.phase = 'flug'; f.t = f.dauer; f.vy = -10; }
    } else if (f.phase === 'flug') {
      f.ph += dt * 2.2;
      if (f.typ === 'm' && f.t < 0) {   // Männchen: steigen auf und verschwinden
        f.vy += (-14 - f.vy) * dt;
      } else {
        const ziel = f.hoehe + Math.sin(f.ph * 0.7) * 6;
        f.vy += ((ziel - f.y) * 0.8 - f.vy) * dt * 1.5;
      }
      f.vx += (f.face * FLUG_TEMPO - f.vx) * dt;
      if (Math.random() < dt * 0.15) f.face = -f.face;   // ab und zu umdrehen
      f.x += f.vx * dt; f.y += f.vy * dt + Math.sin(f.ph * 3) * 0.12;
      if (f.x < 10 && f.face < 0) f.face = 1;
      if (f.x > W - 10 && f.face > 0) f.face = -1;
      if (f.y < -15) { fl.splice(i, 1); continue; }
      if (f.typ === 'p' && f.t < 0) {
        const x = landePlatz(f.x);
        if (x === null || hochzeit.gruendungen.length + landende() >= GRUENDUNGEN_MAX || Math.random() < 0.45) {
          f.typ = 'weg'; f.vy = -12;   // fliegt davon (die meisten jungen Königinnen schaffen es nicht)
          f.phase = 'davon';
        } else { f.phase = 'landen'; f.zielX = x; }
      }
    } else if (f.phase === 'davon') {
      f.ph += dt * 2.2;
      f.vy += (-14 - f.vy) * dt;
      f.x += f.face * FLUG_TEMPO * dt; f.y += f.vy * dt;
      if (f.y < -15 || f.x < -10 || f.x > W + 10) fl.splice(i, 1);
    } else if (f.phase === 'landen') {   // zum Landeplatz fliegen und sanft absinken
      f.ph += dt * 2.2;
      const dx = f.zielX - f.x;
      f.face = dx < 0 ? -1 : 1;
      f.x += Math.sign(dx) * Math.min(Math.abs(dx), FLUG_TEMPO * dt);
      const boden = bodenY(f.x);
      f.y += Math.abs(dx) > 30 ? (f.hoehe - f.y) * dt : Math.min(boden - f.y, 9 * dt);
      if (Math.abs(dx) < 0.5 && f.y >= boden - 0.2) {
        if (!platzFrei(Math.round(f.x))) { f.zielX = landePlatz(f.x) ?? f.x; if (!platzFrei(Math.round(f.zielX))) { f.phase = 'davon'; f.typ = 'weg'; } continue; }
        f.x = Math.round(f.x); f.y = boden; f.phase = 'abwerfen'; f.t = 2.2;
      }
    } else if (f.phase === 'abwerfen') {   // Flügel abwerfen (sie bleiben noch eine Weile liegen)
      if (f.t <= 0) {
        hochzeit.gruendungen.push({ art: f.art, x: f.x, top: f.y + 1, tiefe: 0, t: 0, face: f.face, fluegel: 40, fertig: false });
        fl.splice(i, 1);
      }
    }
  }
  // Gründungen: erst eingraben, dann Brut
  for (const g of hochzeit.gruendungen) {
    g.t += dt;
    if (g.fluegel > 0) g.fluegel -= dt;
    if (!g.fertig) gruendungGraben(g, dt);
  }
}
function landende() { let n = 0; for (const f of hochzeit.flieger) if (f.phase === 'landen' || f.phase === 'abwerfen') n++; return n; }

// Landeplatz in der Nähe: ebener, ungestörter Boden, weit weg von Nestern und anderen Gründungen
function platzFrei(x) {
  if (x < 12 || x > W - 12) return false;
  const top = columnTop(x);
  if (Math.abs(top - world.surface[x]) > 1 || Math.abs(columnTop(x - 4) - top) > 2 || Math.abs(columnTop(x + 4) - top) > 2) return false;
  for (const k of kolonien) for (const e of k.nest.entrances || [k.nest.entranceX]) if (Math.abs(e - x) < 35) return false;
  for (const g of hochzeit.gruendungen) if (Math.abs(g.x - x) < 25) return false;
  for (let y = top; y < top + 30; y++) for (let xx = x - 9; xx <= x + 9; xx++) {
    const c = world.cells[idx(xx, y)];
    if (c !== SAND && c !== LOOSE) return false;
  }
  return true;
}
function landePlatz(nahe) {
  for (let v = 0; v < 25; v++) {
    const x = Math.round(nahe + rand(-160, 160));
    if (platzFrei(x)) return x;
  }
  return null;
}

// Boden ausheben, ohne den Grab-Zähler einer Kolonie zu verändern
function hohlGraben(cx, cy, r) {
  const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r), y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r || x < 1 || x >= W - 1 || y < SURFACE_Y - 6 || y >= H - 2) continue;
    const i = idx(x, y);
    if (world.cells[i] === SAND || world.cells[i] === LOOSE) { world.cells[i] = AIR; n++; }
  }
  if (n) markDirty(x0 - 1, y0 - 1, x1 + 1, y1 + 1);
}
const GRUENDUNG_SCHACHT = 18;
function gruendungGraben(g, dt) {
  const vorher = g.tiefe;
  g.tiefe = Math.min(GRUENDUNG_SCHACHT + 4, g.tiefe + dt * 2.2);
  for (let d = Math.floor(vorher); d <= Math.floor(g.tiefe); d++) {
    if (d <= GRUENDUNG_SCHACHT) hohlGraben(g.x + Math.round(Math.sin(d * 0.4) * 1.5), g.top + d, 1.4);
    else { hohlGraben(g.x - 3, g.top + GRUENDUNG_SCHACHT + 2, 3.4); hohlGraben(g.x + 3, g.top + GRUENDUNG_SCHACHT + 2.4, 3.2); }
  }
  if (g.tiefe >= GRUENDUNG_SCHACHT + 4) {   // Eingang hinter sich verschließen
    for (let y = g.top; y < g.top + 3; y++) for (let x = g.x - 2; x <= g.x + 2; x++) if (world.cells[idx(x, y)] === AIR) world.cells[idx(x, y)] = LOOSE;
    markDirty(g.x - 3, g.top - 1, g.x + 3, g.top + 4);
    g.fertig = true; g.t = 0;
  }
}

// ---------- Zeichnen ----------
const FLUEGEL_BILD_CACHE = new Map();
function dunkleresBild(img) {   // Männchen: kleiner und dunkler
  let c = FLUEGEL_BILD_CACHE.get(img);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = img.naturalWidth * 8; c.height = img.naturalHeight * 8;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(25,18,14,0.55)';
  g.fillRect(0, 0, c.width, c.height);
  FLUEGEL_BILD_CACHE.set(img, c);
  return c;
}
function pxProBildPx(art) {   // Welt-Pixel pro Bild-Pixel, gemessen an der Königin
  const q = animBilder(art, 'queen', 'seite', 'laufen', false);
  return q ? bildMasse(art, 'queen').breite / q.liste[0].img.naturalWidth : 0.3;
}
function fliegerBild(f, now) {
  const fliegt = f.phase !== 'raus' && f.phase !== 'abwerfen';
  if (f.typ === 'm') {   // Männchen: eigenes Bild aus dem Artefakt (Flügel schon drin)
    const r = animBilder(f.art, 'male', 'seite', 'fliegen', false);
    if (r) return { img: r.liste[Math.floor(now / 60 + f.ph * 10) % r.liste.length].img, fluegel: false, male: true };
  }
  if (f.phase === 'abwerfen') {
    const r = animBilder(f.art, 'princess', 'seite', 'abwerfen', false);
    if (r) return { img: r.liste[Math.min(r.liste.length - 1, Math.floor((1 - f.t / 2.2) * r.liste.length))].img, fluegel: false };
  } else {
    const r = animBilder(f.art, 'princess', 'seite', 'fliegen', false);
    if (r) {
      // im Flug schnell schlagen, beim Krabbeln Flügel ruhig angelegt (erstes Bild)
      const k = fliegt ? Math.floor(now / 45 + f.ph * 10) % r.liste.length : 0;
      return { img: r.liste[k].img, fluegel: false };
    }
  }
  const q = animBilder(f.art, 'queen', 'seite', 'laufen', false);
  if (!q) return null;
  const k = f.phase === 'raus' ? Math.floor(f.schritt || 0) % q.liste.length : 0;
  return { img: q.liste[k].img, fluegel: f.phase !== 'abwerfen' || f.t > 1.1, schlag: fliegt };
}
function maleFluegel(g, w, h, now, f, schlag) {   // durchsichtige Flügel über dem Rücken
  // Ansatz an der Brust, Flügel zeigen nach hinten; im Flug schlagen sie auf und ab, sonst liegen sie flach
  const a = schlag ? 0.5 + 0.5 * Math.sin(now / 28 + f.ph * 10) : 0;
  g.fillStyle = 'rgba(225,235,245,0.5)';
  g.strokeStyle = 'rgba(120,130,145,0.65)';
  g.lineWidth = Math.max(0.5, w / 50);
  for (const s of [1, 0.8]) {
    g.save();
    g.translate(w * 0.08, -h * 0.7);
    g.rotate(schlag ? 0.15 + a * 1.1 * s : 0.06 * s);
    g.beginPath();
    g.ellipse(-w * 0.3 * s, 0, w * 0.33 * s, h * 0.16 * s, 0, 0, Math.PI * 2);
    g.fill(); g.stroke();
    g.restore();
  }
}

function drawHochzeit(g, cam, cw, ch, now) {
  const s = cam.zoom;
  g.imageSmoothingEnabled = false;
  for (const f of hochzeit.flieger) {
    if (f.phase === 'raus' && f.t > 0) continue;   // noch im Nest
    const sx = (f.x + 0.5 - cam.x) * s + cw / 2, sy = (f.y + 1 - cam.y) * s + ch / 2;
    if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) continue;
    const b = fliegerBild(f, now);
    if (!b) continue;
    const m = bildMasse(f.art, 'queen');
    const gross = f.typ === 'm' && !b.male ? 0.65 : 1;
    const w = b.img.naturalWidth * pxProBildPx(f.art) * s * gross, h = w * b.img.naturalHeight / b.img.naturalWidth;
    const spiegeln = (m.schaut === 'links') !== (f.face < 0);
    const neig = f.phase === 'flug' || f.phase === 'davon' ? Math.max(-0.3, Math.min(0.3, f.vy * 0.03)) * (spiegeln ? -1 : 1) : 0;
    g.setTransform(spiegeln ? -1 : 1, 0, 0, 1, sx, sy);
    if (neig) g.rotate(neig);
    if (b.fluegel && f.phase !== 'raus') maleFluegel(g, w, h, now, f, b.schlag);
    const bild = f.typ === 'm' && !b.male ? dunkleresBild(b.img) : grossesBild(b.img, 8);
    // eigenes Männchen-Bild: Flügelschlag als leichtes Wippen
    const wipp = b.male && f.phase !== 'raus' ? Math.sin(now / 40 + f.ph * 10) * h * 0.06 : 0;
    drawSmooth(g, bild, -w / 2, -h + wipp, w, h);
    if (b.fluegel && f.phase === 'raus') maleFluegel(g, w, h, now, f, false);
  }
  // Gründungen: Königin in ihrer Kammer, daneben die erste Brut; draußen liegen kurz die Flügel
  const k = s / SPRITE_RES;
  for (const gr of hochzeit.gruendungen) {
    const sx = (gr.x + 0.5 - cam.x) * s + cw / 2;
    if (sx < -80 || sx > cw + 80) continue;
    if (gr.fluegel > 0) {   // abgeworfene Flügel neben dem Loch
      g.setTransform(1, 0, 0, 1, sx, (gr.top - cam.y) * s + ch / 2);
      g.globalAlpha = Math.min(1, gr.fluegel / 10) * 0.7;
      g.fillStyle = 'rgb(225,235,245)';
      g.beginPath(); g.ellipse(-3.2 * s, -0.3 * s, 1.8 * s, 0.45 * s, 0.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(-1.6 * s, -0.25 * s, 1.4 * s, 0.4 * s, -0.15, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
    const q = animBilder(gr.art, gr.fertig ? 'queen' : 'queen', 'seite', gr.fertig ? 'stehen' : 'graben', true);
    if (!q) continue;
    const boden = gr.fertig ? gr.top + GRUENDUNG_SCHACHT + 4.6 : gr.top + Math.max(0, gr.tiefe - 1);
    const sy = (boden + 0.5 - cam.y) * s + ch / 2;
    if (sy < -60 || sy > ch + 60) continue;
    const img = q.liste[Math.floor(now / (gr.fertig ? 300 : 120)) % q.liste.length].img;
    const m = bildMasse(gr.art, 'queen');
    const w = m.breite * s * 0.95, h = w * img.naturalHeight / img.naturalWidth;
    const spiegeln = (m.schaut === 'links') !== (gr.face < 0);
    g.setTransform(spiegeln ? -1 : 1, 0, 0, 1, sx + (gr.fertig ? gr.face * 1.5 * s : 0), sy);
    if (!gr.fertig) g.rotate(Math.PI / 2 * 0.85);   // beim Graben kopfüber nach unten
    drawSmooth(g, grossesBild(img, 8), -w / 2, -h * m.boden, w, h);
    if (!gr.fertig) continue;
    // Brut: erst Eier, dann eine Larve, ein Kokon und schließlich die erste kleine Arbeiterin
    const brut = [];
    if (gr.t > 40) brut.push('egg');
    if (gr.t > 90) brut.push('egg');
    if (gr.t > 160) brut.push(gr.t > 420 ? 'cocoon' : 'larva');
    if (gr.t > 260) brut.push('egg');
    g.setTransform(1, 0, 0, 1, 0, 0);
    brut.forEach((kind, i) => {
      const img = itemImage({ kind, ph: i * 2 + gr.x }, now), size = img.width * k * 0.8;
      const bx = sx - gr.face * (1.5 + i * 1.4) * s;
      const by = sy - ITEM_HALF[kind] * ITEM_SCALE * k * 0.8;
      blit(g, img, bx - size / 2, by - size / 2, size, size);
    });
    if (gr.t > 600) {   // erste Arbeiterin (klein, „Nanitic“) läuft in der Kammer hin und her
      const a = animBilder(gr.art, 'worker', 'seite', 'laufen', true);
      if (a) {
        const pos = Math.sin(now / 1800 + gr.x) * 2.2, dir = Math.cos(now / 1800 + gr.x) >= 0 ? 1 : -1;
        const wm = bildMasse(gr.art, 'worker'), ai = a.liste[Math.floor(now / 90) % a.liste.length].img;
        const ww = wm.breite * s * 0.7, wh = ww * ai.naturalHeight / ai.naturalWidth;
        g.setTransform((wm.schaut === 'links') !== (dir < 0) ? -1 : 1, 0, 0, 1, sx + pos * s, sy);
        drawSmooth(g, grossesBild(ai, 8), -ww / 2, -wh * wm.boden, ww, wh);
      }
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

// Kurze Meldung oben in der Mitte (verschwindet nach ein paar Sekunden)
function hochzeitMeldung(text) {
  if (typeof document === 'undefined' || !document.body) return;
  let el = hochzeit.meldung;
  if (!el) {
    el = hochzeit.meldung = document.createElement('div');
    el.style.cssText = 'position:fixed;left:50%;top:86px;transform:translateX(-50%);padding:8px 16px;border-radius:12px;' +
      'background:rgba(250,244,232,0.94);color:#4a3626;font:600 15px system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,0.18);' +
      'pointer-events:none;transition:opacity 0.6s;opacity:0;z-index:20';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(el._aus);
  el._aus = setTimeout(() => { el.style.opacity = '0'; }, 4500);
}

// Speichern / Laden (nur die Gründungen; Flieger in der Luft sind nach dem Laden einfach weg)
function hochzeitSpeichern() {
  return hochzeit.gruendungen.map(g => ({ art: g.art, x: g.x, top: g.top, t: g.t, face: g.face }));
}
function hochzeitLaden(liste) {
  hochzeit.flieger.length = 0;
  hochzeit.gruendungen = (liste || []).map(g => ({ ...g, tiefe: GRUENDUNG_SCHACHT + 4, fluegel: 0, fertig: true }));
}
