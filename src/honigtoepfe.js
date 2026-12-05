'use strict';

// Honigtöpfe der Honigameise: Speicher-Ameisen hängen in tiefen Kammern an der Decke. Ist viel Futter
// im Lager, wird ein Stück davon in einen Honigtopf „umgefüllt“ (der Hinterleib wird dicker, 6 Stufen).
// Wird das Futter knapp, geben die Honigtöpfe wieder Futter ab.
// Bilder: Claude-Design-Artefakt „Honigtopf“ (Stufe 0 leer … Stufe 5 voll), als kleine PNGs hier drin.
const HONIGTOPF_BILDER = [
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABMAAAARCAYAAAA/mJfHAAABKklEQVR4nGPoC1T+z8DAwIBOEwLY9DHi0ly0/i7jvr7A/05F6xkZGBgYovQF/y+7+J4Rn4VMRevvMhatv8sIMwBdgaIA538PVd7/yy6+Z4zSF/yvJcIDNwhZX9H6u4wsuFzVF6j8/8LhSwy5jlIMDAwMDEJcLP9NlIQYTJQQ8kSHAzoblxyyfgxvERsByN7EaRghg7GFK0mgL1D5f5S+IEEXM1FkC7mGZbppUm5YX6Dyf1MVcYbTd14SjBy8hh0utfpvqiKOYTjJhsE0nb7zkuH0nZdEGYjTsKvPv5IkzsDAwIA1OzEwMDBoS3Iz3HzyhoGPgxlF3FKRj0FdRoSBgeEu8S4rWn+X8dOPvwzqMiIMn378hWN1GREG2+5jWBMuwdSMHJswS3CpBQAXnI+LZ/BLawAAAABJRU5ErkJggg==',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABMAAAASCAYAAAC5DOVpAAABUUlEQVR4nJWSP0+DQBjGn2vqnyoaqY1tHDRAHWpMcKhLnXRycGFh4DPowgdh4jN0cOEbOGjiZlJcnKiJOjRxaEKgQ0tyTkXAO46+C3e87/O757174RgaBYDiVxQsHeGJbS8gj45Br22PAICly3ToT0nZgTXbC4jtBWQJKBYoew16c7JDh/6UWLpMT1tSCsrqbC8gdZ4rx9Do6PkN91eHAIDmVp321Sb66l++8j0U17xcVv+vraoPkG2TCxOBWfe6UjiGRi1dFjquVYFddNuVDhVadk0l5+ju4YOrKYW5pkK3pTUMeh0AwMv7BHG04AK5MNdUqNzeBwBMvn5yuY31GhPIHNpszOMQt5fHqTMAiKMFs7b0AeZxiEGvk0JEUerMH4fwx2G6Xkb3oLE6TFd3c85GnxHOjyRum6WwZJbg6fU73Z+1NpHMEm69cDRY/3mj8QtkVJsMVZgvygAAAABJRU5ErkJggg==',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABMAAAATCAYAAAByUDbMAAABRElEQVR4nGPoC1T+z8DAwIBOEwLY9DHi0ly0/i7jvr7A/05F6xkZGBgYovQF/y+7+J4Rn4VMRevvMhatv8sIMwBdgaIA538PVd7/yy6+Z4zSF/yvJcIDNwhZX9H6u4wsuFzVF6j8/8LhSwy5jlIMDAwMDEJcLP9NlIQYTJQQ8kSHAzL7cKnVf1xyyPoxvEVsBCB7E6dhhAzGFq4kgb5A5f9R+oIEXcxEkS1ogKCTZ0bLo7gofelDnHrwGjYzWv6/qBgng52uJAMDAwPDocvPGV6/+o7TQJyGzYyW/6+orcLAwMDAcOnkDRQ5Xh4WrAZiNQxm0JfXT1FchQywuRBnBOAzCBfAmp0YGBgYDp17y3Do3FucGjVluIg3zM5IGMVldrqSKC58/eo7hh6i0xnMQHwAb2x+/vIHqxxJsYlsIDZxXOkMAGMQnZNmVKM9AAAAAElFTkSuQmCC',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABMAAAAUCAYAAABvVQZ0AAABZ0lEQVR4nKWSMUvDUBSFzyuhUDXQRKcMoTZKUZCk2sVJzOSaTbIE3R2Mo/8hPyGYpWv+QQYdHGvdOgSkQzepUEEownPQxDR5L4l4ljy4Oed+790Lz9IoAOS/VWL5CM/shjGJPIuabkgAwNYlOhzPSVnDhhvGxA1jkgTkf9hut+jZrkiH4zmxdYnub22kQVmfG8ZE4FF5lkafHp5xdaoAAOQ1gQ66Mgbd33rtd8ifebWsv3CtugPIXpMbVhXMetc/ybM0autSJXHjX11yqkT2HXWF6DKYcj3cgu+oVO2IMPvfqxGNZmlt+rJghjLDfEelxskRACAI7pnN9M56IZC5tIkM+R3G9WGBLKGrJPMdlb6+Lct6pNpsN1fomGQ3FwfpOU8EAI+TBY57YoGOe81sSGIG8DOQYgOAs2fRaAazr6STvD3vlZIm4k5z+fHJNQFAsyXUn+bOnsQNMvsK7sJJPbKEroyMtbRfa62hGlfUYRAAAAAASUVORK5CYII=',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABMAAAAWCAYAAAAinad/AAABgklEQVR4nJWTPUvDUBSG3ysiSmtp/EAbqaBFxDpkMYvQYp1c6xhwqqtLwL/RfyCIla7ZBBeXThIEK9hSMJPQog4tguB2HSTxNvfcm3qWftye5zz37Qnq1QIHgPhrUlF9TNXsegG7q1f5oesxAHAsgzfbQ6YbOOV6AXO9gIWA+A82snP8aGueN9tD5lgGLy6lI5DY53oBm1JZ1asF/th6wlnFxNpiCo5l8L3NBZyWVsih2hzi71VnYr80gcrjefCF3VyKvIEWlgSe6Iq6ap3vc8cyEleG/APi5b+8TTRUq9yo5Umbk4tXsk8Ja9TyfHsnC9s2f+38fnTW645IIAlr1PK8fFwBANxc3pLD0pkZCSjBQtB6+i8n0QoAbNuE7/clw2lqqsomrIf798hOaSbmJNq0Op8oFTPS98B4ftrVCMMvFTMAxq8bnmnNBh/fOr5UueXZyEzK7KC8OjHItk1cX3Vos//aiVakWWhHhR2vXnc09lm5tKrtF0GJSysCdVbU4/QD9Ie+8oOAYOYAAAAASUVORK5CYII=',
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABMAAAAXCAYAAADpwXTaAAABn0lEQVR4nKWTv0/CQBTHvzUs4M9iF2lDIsQ0waGEsNQNJwdi7EaYHbq49L9w6WjYHCDYrZOrDhrdCJhI4lAGg7qQEE10PQfT33cthu/Sy13f933evXswtTIBgOg3TbQ4jhVs2A53Y2rk0LA5AGgrPOmP5lxSwhXDdjjDdjjXIPrD7laWHO2tk/5ozrUVnlSENc8oGGfYDpdhUZlamQzvnnDWKAAA8rkMqZfyqJf884XvIbpmnQXjY2Ut2oBgmUwzmvHzxzf2d1apBv+WqZVJW+FTiVeWyhJRIrKlS1SaVmdKjaM+DUuXSLUmQFZFAMDL45t3JqsiqjWBDAezmGksg6VLpHl6AgDonl8lgYPfzoYMQ2au0XRwHyIJkkUVJIw1oHt57ZUH+CXejj5DCWjyyCxdIq/vP+yaElQs5NDqTMOzedwshi49rURXw8EMAOOdLWJAU4jsojcBehN/I7hO0EFlAwClm9WaAMDv4lLdlFURsiqi0xkDiJfM6mSMLEjHInKfSEPZRHQKqDNm6RJ5GH8xCYC/e0odp6gpbZ816L/N2ssD/7Q13QAAAABJRU5ErkJggg=='
].map(url => { const img = new Image(); img.src = url; return img; });
const HONIGTOPF_PX = 0.3;          // Welt-Pixel pro Bild-Pixel (voller Topf ≈ 6 × 7 Welt-Pixel)
const HONIGTOPF_ABSTAND = 7;       // Abstand der Töpfe an der Decke
const HONIG_TIEFE = 60;            // nur Kammern, die so tief unter der Oberfläche liegen
const HONIG_TAKT = 3;              // alle 3 s Spielzeit wird geprüft

function hatHonigtoepfe() { return !!(ARTEN[colony.art] && ARTEN[colony.art].honigtoepfe); }

// Deckenhöhe über (x, y): erster fester Boden nach oben
function deckeUeber(x, y) {
  for (let yy = y; yy > SURFACE_Y; yy--) if (world.cells[idx(x, yy)] !== AIR) return yy;
  return -1;
}

// Freie Plätze an Kammerdecken (tiefe Kammern, nicht die Königskammer)
function honigPlaetze() {
  const plaetze = [];
  for (const c of world.chambers) {
    if (c.royal || c.cy < SURFACE_Y + HONIG_TIEFE) continue;
    const y = Math.round(c.cy);
    for (const sd of [-1, 1]) {
      for (let x = Math.round(c.cx) + (sd > 0 ? 0 : -HONIGTOPF_ABSTAND); Math.abs(x - c.cx) < 40; x += sd * HONIGTOPF_ABSTAND) {
        if (x < 2 || x >= W - 2 || world.cells[idx(x, y)] !== AIR) break;
        const d = deckeUeber(x, y), boden = c.floor || y + 4;
        if (d < 0 || boden - d < 8) continue;   // zu niedrig: der volle Topf würde den Boden berühren
        if (Math.abs(deckeUeber(x - 1, y) - d) > 2 || Math.abs(deckeUeber(x + 1, y) - d) > 2) continue;   // Decke zu schräg
        if (colony.honig.some(t => Math.abs(t.x - x) < HONIGTOPF_ABSTAND - 1 && Math.abs(t.y - d) < 6)) continue;
        plaetze.push({ x, y: d });
      }
    }
  }
  return plaetze;
}

function honigSchritt(dt) {
  if (!colony.honig) colony.honig = [];
  if (!hatHonigtoepfe()) return;
  colony.honigTakt = (colony.honigTakt || 0) - dt;
  if (colony.honigTakt > 0) return;
  colony.honigTakt = HONIG_TAKT;
  const toepfe = colony.honig;
  // Topf fällt herunter, wenn die Decke weggegraben wurde (kommt praktisch nie vor)
  for (let i = toepfe.length - 1; i >= 0; i--) if (world.cells[idx(toepfe[i].x, toepfe[i].y)] === AIR) toepfe.splice(i, 1);
  // Neuer Honigtopf: ab 40 Ameisen ungefähr einer pro 15 Ameisen
  const ziel = Math.floor((ants.length - 25) / 15);
  if (toepfe.length < ziel) {
    const p = pickRandom(honigPlaetze(), () => true);
    if (p) toepfe.push({ x: p.x, y: p.y, fill: 0, ph: Math.random() * 6.28 });
  }
  if (!toepfe.length) return;
  const vorrat = foodCount();
  if (vorrat > 8) {   // Lager voll genug: ein Stück Futter in einen Topf umfüllen
    const t = pickRandom(toepfe, t => t.fill < 5);
    const f = t && pickRandom(colony.food, f => f.room && !f.by && !f.claim);
    if (f) { removeItem(f); t.fill = Math.min(5, t.fill + 0.5); }
  } else if (vorrat < 2) {   // Futter knapp: ein Topf gibt etwas ab (fällt als Futter auf den Kammerboden)
    const t = pickRandom(toepfe, t => t.fill >= 1);
    if (t) {
      t.fill -= 1;
      const f = { kind: 'seed', room: null, lvl: 0, by: null, claim: null };
      colony.food.push(f);
      let y = t.y + 1;
      while (y < H - 2 && world.cells[idx(t.x, y + 1)] === AIR) y++;
      dropLoose(f, t.x, y);
    }
  }
}

// Zeichnen: hängt an der Decke und schaukelt ganz leicht; die Stufe wächst weich mit
function drawHonigtoepfe(g, cam, cw, ch, now) {
  if (!colony.honig || !colony.honig.length) return;
  const s = cam.zoom;
  for (const t of colony.honig) {
    const sx = (t.x + 0.5 - cam.x) * s + cw / 2, sy = (t.y + 1 - cam.y) * s + ch / 2;
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 60) continue;
    if (t.zeig === undefined) t.zeig = t.fill;
    t.zeig += (t.fill - t.zeig) * Math.min(1, bildDt * 1.5);
    const img = HONIGTOPF_BILDER[Math.max(0, Math.min(5, Math.round(t.zeig)))];
    if (!img.complete || !img.naturalWidth) continue;
    const w = img.naturalWidth * HONIGTOPF_PX * s, h = img.naturalHeight * HONIGTOPF_PX * s;
    const winkel = Math.sin(now / 1400 + t.ph) * 0.05;
    g.setTransform(Math.cos(winkel), Math.sin(winkel), -Math.sin(winkel), Math.cos(winkel), sx, sy - s * 0.6);
    if (s < 3) { g.imageSmoothingEnabled = true; g.drawImage(img, -w / 2, 0, w, h); g.imageSmoothingEnabled = false; }
    else drawSmooth(g, grossesBild(img, 8), -w / 2, 0, w, h);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
