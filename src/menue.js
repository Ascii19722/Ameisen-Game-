'use strict';

// BEDIENOBERFLÄCHE: Anzeige oben links (HUD), Menü (Knopf „Menü“ oder Taste V), Tastenhilfe (Taste ?),
// Fenster „Neue Welt?“. Alles ist HTML (siehe index.html) – hier werden nur Texte gesetzt und Knöpfe verbunden.
// Die Anzeige wird 4× pro Sekunde aufgefrischt und nur geändert, wenn sich etwas ändert (spart Rechenzeit).

const $ = id => document.getElementById(id);

// ---------- Anzeige oben links ----------
// Farbe je Art für den Punkt vor dem Namen (sonst Farbe aus arten.js, sonst Rost-Orange)
const ART_FARBE = { waldameise: '#a8452c', feuerameise: '#e0782a', honigameise: '#d9a43a', bullet: '#4a2c20' };
function artFarbe(art) {
  if (ART_FARBE[art]) return ART_FARBE[art];
  const f = ARTEN[art] && ARTEN[art].farben;
  return f ? `rgb(${f.body.join(',')})` : '#b5704a';
}
function artName(art) { return ARTEN[art] ? ARTEN[art].kurz || ARTEN[art].name : art; }

function setze(el, text) { if (el && el.textContent !== text) el.textContent = text; }

let hudKolonienKey = '';
function hudAuffrischen() {
  if (typeof sky === 'undefined' || typeof kolonien === 'undefined') return;
  // Uhr mit Sonne/Mond je nach Tageszeit
  const nacht = typeof nightness === 'function' ? nightness(sky.time) : 0;
  const t = sky.time, icon = nacht > 0.5 ? '🌙' : (t < 0.3 || t > 0.72) ? '🌅' : '☀️';
  const uhr = $('hudUhr'), uhrText = `Tag ${sky.day} · ${clockText()}`;
  if (uhr.dataset.t !== icon + uhrText) { uhr.dataset.t = icon + uhrText; uhr.innerHTML = `<span>${icon}</span>${uhrText}`; }
  // Tempo-Hinweis
  const schafft = perf.realSpeed < speed * 0.9 ? ` (schafft ${Math.max(1, Math.round(perf.realSpeed))}×)` : '';
  setze($('hudTempo'), paused ? '⏸ Pause' : speed > 1 ? `⏩ ${speed}×${schafft}` : '');
  // Zahlen
  setze($('hzAmeisen'), String(alleZaehlen(() => ants.length)));
  setze($('hzBrut'), String(alleZaehlen(broodCount)));
  setze($('hzFutter'), String(alleZaehlen(foodCount)));
  // Eine Zeile pro Kolonie: Farbpunkt, Name, Anzahl, darunter wie weit das Nest gegraben ist
  const zeilen = [];
  let angriff = false;
  fuerJedeKolonie(() => {
    zeilen.push({ art: colony.art, n: ants.length, nest: nestPercent() });
    if (enemies.length) angriff = true;
  });
  const box = $('hudKolonien');
  const key = zeilen.map(z => z.art).join(',');
  if (key !== hudKolonienKey) {   // Kolonien haben sich geändert (z. B. neue Welt): Zeilen neu bauen
    hudKolonienKey = key;
    box.innerHTML = zeilen.map(z => `<div class="kolonie" title="Balken: wie weit das Nest gegraben ist">
      <i style="background:${artFarbe(z.art)}"></i><span>${artName(z.art)}</span><b></b>
      <div class="balken"><div style="background:${artFarbe(z.art)}"></div></div></div>`).join('');
  }
  const els = box.children;
  zeilen.forEach((z, k) => {
    if (!els[k]) return;
    setze(els[k].querySelector('b'), `🐜 ${z.n}`);
    const bar = els[k].querySelector('.balken div'), w = z.nest + '%';
    if (bar.style.width !== w) bar.style.width = w;
    els[k].title = `${artName(z.art)}: Nest zu ${z.nest} % gegraben`;
  });
  if (perf.show) { const r = $('hud').getBoundingClientRect(); perf.y = (r.bottom + 10) * pxScale; }
  const a = $('hudAngriff');
  if (a.hidden === angriff) a.hidden = !angriff;
}
setInterval(hudAuffrischen, 250);
hudAuffrischen();

// ---------- Menü (Taste V) ----------
const menue = $('menue'), menueKnopf = $('menueKnopf');
function menueOffen() { return !menue.classList.contains('zu'); }
function menueZeigen(an) {
  menue.classList.toggle('zu', !an);
  menueKnopf.classList.toggle('an', an);
  $('mLeistung').classList.toggle('an', perf.show);
  $('mVollbild').classList.toggle('an', !!document.fullscreenElement);
}
menueKnopf.addEventListener('click', e => { e.stopPropagation(); menueZeigen(!menueOffen()); menueKnopf.blur(); });
// Klick daneben schließt das Menü
window.addEventListener('pointerdown', e => {
  if (menueOffen() && !menue.contains(e.target) && !menueKnopf.contains(e.target)) menueZeigen(false);
});
// Jeder Menüpunkt schließt danach das Menü
menue.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { b.blur(); menueZeigen(false); }));
$('mVollbild').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
});
$('mAnsicht').addEventListener('click', () => resetCam());
$('mKolonie').addEventListener('click', () => naechsteKolonie());
$('mLeistung').addEventListener('click', () => { perf.show = !perf.show; });
$('mHilfe').addEventListener('click', () => fensterZeigen($('hilfe'), true));
$('tipp').addEventListener('click', () => fensterZeigen($('hilfe'), true));

// ---------- Fenster (Tastenhilfe, Neue Welt?) ----------
function fensterZeigen(f, an) { f.classList.toggle('zu', !an); }
function offenesFenster() { return document.querySelector('.schleier:not(.zu)'); }
document.querySelectorAll('.schleier').forEach(f => {
  f.addEventListener('pointerdown', e => { if (e.target === f) fensterZeigen(f, false); });   // Klick auf den dunklen Rand
  f.querySelectorAll('[data-zu]').forEach(b => b.addEventListener('click', () => fensterZeigen(f, false)));
});
let neueWeltWeiter = null;
function frageNeueWelt(weiter) {
  neueWeltWeiter = weiter;
  fensterZeigen($('frage'), true);
  setTimeout(() => $('frageJa').focus(), 50);
}
$('frageJa').addEventListener('click', () => {
  fensterZeigen($('frage'), false);
  $('frageJa').blur();
  if (neueWeltWeiter) neueWeltWeiter();
  neueWeltWeiter = null;
});

// ---------- Tasten ----------
// Läuft VOR den anderen Tasten-Abfragen (capture): Ist ein Fenster offen, gehen die Tasten nicht ans Spiel.
window.addEventListener('keydown', e => {
  if (typeof zuschauen !== 'undefined' && zuschauen.schoner.an) return;   // Bildschirmschoner: jede Taste beendet ihn (zuschauen.js)
  const f = offenesFenster();
  if (f) {
    if (e.key === 'Escape' || (f.id === 'hilfe' && (e.key === '?' || e.key === 'F1'))) fensterZeigen(f, false);
    if (f.id === 'frage' && e.key === 'Enter') { e.preventDefault(); $('frageJa').click(); }
    e.stopImmediatePropagation();
    return;
  }
  if (e.key === 'v' || e.key === 'V') { menueZeigen(!menueOffen()); e.stopImmediatePropagation(); return; }
  if (e.key === '?' || e.key === 'F1') { e.preventDefault(); fensterZeigen($('hilfe'), true); e.stopImmediatePropagation(); return; }
  if (e.key === 'Escape' && menueOffen()) { menueZeigen(false); e.stopImmediatePropagation(); return; }
  if (menueOffen() && (e.key === 'f' || e.key === 'F' || e.key === 'i' || e.key === 'I')) setTimeout(() => menueZeigen(true), 0);
}, true);
