'use strict';

// ZUSCHAU-EXTRAS (alles nur zum Anschauen, nichts verändert das Spiel):
//   🎥 Kamera folgt einer Ameise (Taste C, Knopf „Folgen“ oder Klick auf eine Ameise): Die Kamera fliegt hin und
//      begleitet sie. Eine Karte unten links zeigt Name, Sorte, was sie gerade tut und was sie heute geschafft hat.
//   📖 Tagebuch (Taste T): kleine Meldungen wie „Die Königin hat 6 Eier gelegt“, neue Kammern, Angriffe, Beute …
//      Klick auf eine Meldung = Kamera fliegt zu der Stelle.
//   🖥️ Bildschirmschoner (Taste B): alle Leisten weg, die Kamera macht von selbst eine Tour (Ameise begleiten,
//      ganzes Nest, Oberfläche, Königin, Kämpfe). Jede Taste oder Maus beendet ihn.
// Das Spiel meldet Ereignisse über ereignis(typ, ameise, a, b) (Aufrufe in colony.js, ants.js, enemies.js, world.js).

const ZZ = {   // Einstellungen
  folgeZoom: () => canvas.height / 80,     // so nah ist die Kamera beim Folgen
  maxEintraege: 250,                        // so viele Tagebuch-Meldungen bleiben
  speicherKey: 'ameisen-sim-tagebuch',
  schonerKey: 'ameisen-sim-schoner-auto',
  schonerWarten: 180,                       // Sekunden ohne Eingabe, bis der Schoner von selbst startet (wenn an)
};

const SORTE_NAME = { worker: 'Arbeiterin', soldier: 'Soldatin', nurse: 'Pflegerin', queen: 'Königin' };
const SORTE_ICON = { worker: '🐜', soldier: '🛡️', nurse: '🍼', queen: '👑' };
const VORNAMEN = ['Frieda', 'Emma', 'Lotte', 'Ida', 'Greta', 'Paula', 'Mila', 'Hanna', 'Klara', 'Luise', 'Martha',
  'Nele', 'Romy', 'Tilda', 'Wilma', 'Elli', 'Juna', 'Merle', 'Pia', 'Ronja', 'Selma', 'Thea', 'Lina', 'Anni', 'Berta',
  'Carla', 'Dora', 'Edda', 'Fine', 'Hilde', 'Inge', 'Jule', 'Käthe', 'Lene', 'Mara', 'Nora', 'Rosa', 'Sina', 'Uschi', 'Vera'];
const KOENIGIN_NAMEN = ['Viktoria', 'Augusta', 'Theodora', 'Mathilde', 'Adelheid', 'Kunigunde', 'Hildegard', 'Sophia'];
const RAUM_NAME = { food: 'Vorratskammer', eggs: 'Eierkammer', larvae: 'Larvenzimmer', pupae: 'Puppenkammer',
  reserve: 'Reservelager', waste: 'Abfallkammer', queen: 'Königskammer' };
const DING = { egg: 'ein Ei', larva: 'eine Larve', cocoon: 'einen Kokon', leaf: 'ein Blatt', petal: 'ein Blütenblatt',
  seed: 'einen Samen', meat: 'ein Stück Beute', crumb: 'Krümel', shell: 'eine leere Kokonhülle', corpse: 'eine tote Ameise' };
const DING_ICON = { egg: '🥚', larva: '🐛', cocoon: '🫘', leaf: '🍃', petal: '🌸', seed: '🌾', meat: '🍖', crumb: '🧹', shell: '🧹', corpse: '⚰️' };

const zz$ = id => document.getElementById(id);
const zuschauen = {
  folge: null,       // { a, k, flug, zoom, log: [], tot: 0 }
  flug: null,        // freier Kameraflug (z. B. nach Klick im Tagebuch)
  schoner: { an: false, shot: null, blende: 0, start: 0, maus: null, vollbildVonUns: false, letzte: [] },
  hover: null,
  eingabe: performance.now(),
};

// ---------- kleine Helfer ----------
const glatt = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const sanft = t => t < 0 ? 0 : t > 1 ? 1 : (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function kolonieVon(a) {
  for (const k of kolonien) if (k.ants.includes(a)) return k;
  return null;
}
function antPos(a) {   // Lage in der Welt wie beim Zeichnen (zwischen zwei Feldern weich)
  let x = a.x, y = a.y;
  if (a.path && a.pi < a.path.length) {
    const n = a.path[a.pi];
    x += (n % W - a.x) * a.t;
    y += (((n / W) | 0) - a.y) * a.t;
  }
  if (a.hop) y += a.hop;
  return { x: x + 0.5, y: y + 0.5 };
}
function antName(a) {
  if (!a.name) {
    a.name = a.caste === 'queen' ? KOENIGIN_NAMEN[Math.floor(Math.random() * KOENIGIN_NAMEN.length)]
      : VORNAMEN[Math.floor(Math.random() * VORNAMEN.length)];
  }
  return a.caste === 'queen' ? 'Königin ' + a.name : a.name;
}
function draussen(a) { return a.y < world.surface[Math.max(0, Math.min(W - 1, a.x))]; }
function heute(a) {   // was die Ameise heute geschafft hat (wird jeden Tag neu gezählt)
  if (!a.heute || a.heute.tag !== sky.day) a.heute = { tag: sky.day, futter: 0, sand: 0, gefuettert: 0, brut: 0, putzen: 0 };
  return a.heute;
}
function zahlWort(n, eins, viele) { return `${n} ${n === 1 ? eins : viele}`; }
function weltZuBild(x, y) { return { x: (x - cam.x) * cam.zoom + canvas.width / 2, y: (y - cam.y) * cam.zoom + canvas.height / 2 }; }
function esc(t) { return String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

// Was macht die Ameise gerade? (für die Karte und den Bildschirmschoner)
function taetigkeit(a, k) {
  if (a.dead) return '💀 ist gestorben';
  if (a.foe) return `⚔️ kämpft gegen ${a.foe.type === 'spider' ? 'eine Spinne' : 'eine Räuberin'}`;
  if (a.caste === 'queen') {
    if (a.state === 'toRoyal') return '👑 zieht in eine tiefere Kammer um';
    if (k && !k.nest.royal) return '⛏️ gräbt die erste Kammer';
    return a.path ? '👑 läuft durch ihre Kammer' : '🥚 legt Eier und lässt sich füttern';
  }
  if (a.state === 'escort' || a.state === 'toEscort') return '🛡️ begleitet die Königin';
  if (a.state === 'haul') return '💪 schleppt mit anderen eine Beute heim';
  if (a.pause > 0 && a.path) return '👃 schnuppert und tastet mit den Fühlern';
  const j = a.job;
  if (j) {
    const holt = j.phase === 'fetch';
    if (j.type === 'forage') return holt ? (a.state === 'pick' ? '✂️ schneidet Futter ab' : '🌿 läuft zu einer Futterpflanze') : `${DING_ICON[a.load && a.load.kind] || '🍃'} bringt Futter ins Lager`;
    if (j.type === 'queen') return holt ? '🍽️ holt Futter für die Königin' : '👑 bringt der Königin Futter';
    if (j.type === 'larva') return holt ? '🍼 holt Futter für eine Larve' : '🍼 füttert eine hungrige Larve';
    if (j.type === 'prey') return '🪲 hilft, eine Beute zu holen';
    if (j.type === 'move' && j.item) {
      const d = j.item.kind;
      if (d === 'egg' || d === 'larva' || d === 'cocoon') {
        return holt ? `${DING_ICON[d]} holt ${DING[d]}` : `${DING_ICON[d]} trägt ${DING[d]} in die ${RAUM_NAME[j.room && j.room.role] || 'richtige Kammer'}`;
      }
      if (d === 'corpse' && j.item.caste !== 'raider') return '⚰️ trägt eine tote Schwester weg';
      if (d === 'crumb' || d === 'shell' || d === 'corpse') return j.dumpX !== undefined ? '🗑️ bringt Abfall nach draußen' : '🧹 räumt Abfall weg';
      return holt ? '📦 sammelt loses Futter ein' : '📦 räumt Futter ins Lager';
    }
  }
  if (a.carry || a.state === 'dropping') return '⛏️ trägt Sand nach draußen';
  if (a.state === 'digging') return '⛏️ gräbt am Gang';
  if (a.state === 'toDig') return '🚶 läuft zur Grabstelle';
  if (a.state === 'guard') return '🛡️ hält Wache';
  if (a.state === 'wander') return draussen(a) ? '🌤️ schaut sich draußen um' : '🚶 erkundet die Gänge';
  if (a.state === 'rest') return '😴 ruht sich kurz aus';
  return '🐜 ist unterwegs';
}

// ---------- Ereignisse aus dem Spiel ----------
function zaehler(k) {
  if (!k.tb) k.tb = { v: { eier: 0, schl: 0, sold: 0, pfl: 0 }, d: { eier: 0, schl: 0, futter: 0, sand: 0, tote: 0 }, kampf: null, ms: -1 };
  return k.tb;
}
function ereignis(typ, a, x, y) {
  const k = aktiveKolonie;
  if (!k) return;
  const z = zaehler(k);
  const f = zuschauen.folge, meine = f && a && f.a === a;
  switch (typ) {
    case 'ei': z.v.eier++; z.d.eier++; break;
    case 'geschluepft':
      z.v.schl++; z.d.schl++;
      if (a.caste === 'soldier') z.v.sold++;
      if (a.caste === 'nurse') z.v.pfl++;
      break;
    case 'gegraben':
      heute(a).sand++; z.d.sand++;
      if (meine) folgeLog('⛏️ hat Sand weggegraben');
      break;
    case 'abgeliefert': {   // x = Aufgabe, y = abgegebenes Ding
      const h = heute(a), d = y && y.kind;
      let text = null;
      if (x.type === 'forage') { h.futter++; z.d.futter++; text = `${DING_ICON[d] || '🍃'} hat ${DING[d] || 'Futter'} ins Lager gebracht`; }
      else if (x.type === 'queen') { h.gefuettert++; text = '👑 hat die Königin gefüttert'; }
      else if (x.type === 'larva') { h.gefuettert++; text = '🍼 hat eine Larve gefüttert'; }
      else if (d === 'egg' || d === 'larva' || d === 'cocoon') { h.brut++; text = `${DING_ICON[d]} hat ${DING[d]} umgebettet`; }
      else if (d === 'crumb' || d === 'shell' || d === 'corpse') { h.putzen++; text = x.dumpX !== undefined ? '🗑️ hat Abfall rausgebracht' : '🧹 hat aufgeräumt'; }
      else if (d) { h.futter++; text = '📦 hat Futter eingeräumt'; }
      if (meine && text) folgeLog(text);
      break;
    }
    case 'tot':
      z.d.tote++;
      if (z.kampf) z.kampf.tote++;
      if (meine) { f.tot = performance.now(); folgeLog('💀 ist im Kampf gestorben'); }
      break;
    case 'feindBesiegt': if (z.kampf) z.kampf.besiegt++; break;
    case 'beute':
      eintragen(k, x.kind === 'grasshopper' ? '🦗' : '🪲',
        `${x.kind === 'grasshopper' ? 'Eine tote Heuschrecke' : 'Ein toter Käfer'} wurde gemeinsam ins Nest geschleppt`,
        { x: x.x, y: x.y, wichtig: true, sperre: 'beute', zerlegt: x.portions });
      break;
    case 'kammer':
      if (x.royal) eintragen(k, '👑', 'Die Königskammer ist fertig – jetzt kann die Königin Eier legen', { x: x.cx, y: x.cy, wichtig: true });
      else eintragen(k, '🏠', `Neue Kammer fertig: ${RAUM_NAME[x.role] || 'Kammer'}`, { x: x.cx, y: x.cy, sperre: 'kammer' + x.role, wichtig: true });
      break;
    case 'umzug':
      eintragen(k, '👑', 'Die Königin zieht in eine tiefere, sichere Kammer um', { x: x.cx, y: x.cy, wichtig: true });
      break;
  }
}

// ---------- 📖 Tagebuch ----------
const tagebuch = { eintraege: [], ungelesen: 0, filter: 'alle', tag: -1, viertel: -1, sig: '', sperren: {} };
const tbListe = zz$('tbListe'), tbBox = zz$('tagebuch'), tbKnopf = zz$('tbKnopf'), tbZahl = zz$('tbZahl');

function weltSignatur() { return kolonien.map(k => k.art + k.nest.entranceX).join('|'); }

// Neue Meldung. o: { x, y, wichtig, sperre (gleiche Meldung nicht zu oft), art: 'summe' }
function eintragen(k, icon, text, o = {}) {
  const jetzt = performance.now();
  if (o.sperre) {
    const key = (k ? k.art : '') + o.sperre;
    if (tagebuch.sperren[key] && jetzt - tagebuch.sperren[key] < 8000) return;
    tagebuch.sperren[key] = jetzt;
  }
  const e = { tag: sky.day, zeit: clockText(), icon, text, art: k ? k.art : null, x: o.x, y: o.y, typ: o.typ || '' };
  if (o.stats) e.stats = o.stats;
  tagebuch.eintraege.push(e);
  if (tagebuch.eintraege.length > ZZ.maxEintraege) tagebuch.eintraege.splice(0, tagebuch.eintraege.length - ZZ.maxEintraege);
  eintragZeigen(e, true);
  if (!tbOffen()) { tagebuch.ungelesen++; zahlZeigen(); }
  if (zuschauen.schoner.an && (o.wichtig || o.typ === 'summe')) schonerUntertitel(icon + ' ' + text, k ? artName(k.art) : '');
}

function eintragHTML(e) {
  const wer = e.art ? `<b class="wer" style="--f:${artFarbe(e.art)}">${esc(artName(e.art))}</b>` : '';
  const stats = e.stats ? `<div class="tbStats">${e.stats.map(s => `<span>${esc(s)}</span>`).join('')}</div>` : '';
  return `<span class="zeit">${e.zeit}</span><span class="ico">${e.icon}</span><div class="txt">${wer}${esc(e.text)}${stats}</div>`;
}
let tbLetzterTag = -1;
function eintragZeigen(e, neu) {
  if (e.tag !== tbLetzterTag) {   // Überschrift für jeden Tag
    tbLetzterTag = e.tag;
    const h = document.createElement('div');
    h.className = 'tbTag';
    h.textContent = `📅 Tag ${e.tag}`;
    tbListe.prepend(h);
  }
  const d = document.createElement('div');
  d.className = 'eintrag' + (e.x !== undefined ? ' hin' : '') + (e.typ ? ' ' + e.typ : '') + (neu ? ' neu' : '');
  d.dataset.art = e.art || '';
  d.innerHTML = eintragHTML(e);
  if (e.x !== undefined) {
    d.title = 'Klick: Kamera fliegt hin';
    d.addEventListener('click', () => { folgenStopp(); kameraFlug(e.x, e.y, canvas.height / 110, 1.3); });
  }
  if (tagebuch.filter !== 'alle' && e.art && e.art !== tagebuch.filter) d.hidden = true;
  // neue Meldung kommt direkt unter die Überschrift des Tages
  const kopf = tbListe.firstElementChild;
  if (kopf && kopf.classList.contains('tbTag')) kopf.after(d); else tbListe.prepend(d);
  // alte Einträge unten wegnehmen
  while (tbListe.children.length > ZZ.maxEintraege + 40) tbListe.lastElementChild.remove();
  const leer = zz$('tbLeer');
  if (leer) leer.remove();
}
function tagebuchNeuZeigen() {
  tbListe.innerHTML = '';
  tbLetzterTag = -1;
  for (const e of tagebuch.eintraege) eintragZeigen(e, false);
  if (!tagebuch.eintraege.length) tbListe.innerHTML = '<div id="tbLeer">Noch nichts passiert … 🐜</div>';
}
function filterZeigen() {
  const box = zz$('tbFilter');
  const arten = ['alle', ...kolonien.map(k => k.art)];
  const key = arten.join(',');
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.innerHTML = arten.map(a => a === 'alle' ? '<button data-f="alle">Alle</button>'
      : `<button data-f="${a}" title="${esc(artName(a))}"><i style="background:${artFarbe(a)}"></i>${esc(artName(a))}</button>`).join('');
    box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { tagebuch.filter = b.dataset.f; filterZeigen(); b.blur(); }));
  }
  box.querySelectorAll('button').forEach(b => b.classList.toggle('an', b.dataset.f === tagebuch.filter));
  tbListe.querySelectorAll('.eintrag').forEach(d => { d.hidden = tagebuch.filter !== 'alle' && d.dataset.art && d.dataset.art !== tagebuch.filter; });
}
function tbOffen() { return !tbBox.classList.contains('zu'); }
function tagebuchZeigen(an) {
  tbBox.classList.toggle('zu', !an);
  tbKnopf.classList.toggle('an', an);
  if (an) {
    tagebuch.ungelesen = 0; zahlZeigen(); filterZeigen();
    tbListe.querySelectorAll('.neu').forEach(d => d.classList.remove('neu'));
    tbListe.scrollTop = 0;
  }
}
function zahlZeigen() {
  const t = tagebuch.ungelesen > 99 ? '99+' : String(tagebuch.ungelesen);
  if (tbZahl.textContent !== t) tbZahl.textContent = t;
  tbZahl.hidden = !tagebuch.ungelesen;
}
tbKnopf.addEventListener('click', e => { e.currentTarget.blur(); tagebuchZeigen(!tbOffen()); });
zz$('tbZu').addEventListener('click', () => tagebuchZeigen(false));

function tagebuchLeeren() {
  tagebuch.eintraege = []; tagebuch.ungelesen = 0; tagebuch.sperren = {};
  for (const k of kolonien) k.tb = null;
  tagebuch.sig = weltSignatur();
  tagebuch.tag = sky.day; tagebuch.viertel = Math.floor(sky.time * 4);
  tagebuchNeuZeigen(); zahlZeigen(); filterZeigen();
  eintragen(null, '🌱', `Eine neue Welt! ${kolonien.length === 1 ? 'Eine Königin fängt' : kolonien.length + ' Königinnen fangen'} an, ihr Nest zu graben.`);
}
function tagebuchSpeichern() {
  try {
    localStorage.setItem(ZZ.speicherKey, JSON.stringify({ sig: tagebuch.sig, eintraege: tagebuch.eintraege.slice(-150) }));
  } catch (e) { /* voll oder verboten: egal */ }
}
function tagebuchLaden() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(ZZ.speicherKey)); } catch (e) { d = null; }
  if (d && d.sig === weltSignatur() && Array.isArray(d.eintraege)) {
    tagebuch.eintraege = d.eintraege;
    tagebuch.sig = d.sig;
    tagebuch.tag = sky.day; tagebuch.viertel = Math.floor(sky.time * 4);
    tagebuchNeuZeigen(); filterZeigen();
  } else tagebuchLeeren();
}

// Wird 4× pro Sekunde aufgerufen: Zusammenfassungen, Angriffe, Meilensteine, neue Welt erkennen
const VIERTEL = ['in der Nacht', 'am Morgen', 'am Nachmittag', 'am Abend'];
const MEILENSTEINE = [50, 100, 150, 200, 250];
function tagebuchTakt() {
  if (!kolonien.length) return;
  if (weltSignatur() !== tagebuch.sig) { tagebuchLeeren(); folgenStopp(); return; }
  const viertel = Math.floor(sky.time * 4), schnell = !paused && speed > 16;
  if (viertel !== tagebuch.viertel) {
    const welches = tagebuch.viertel;
    tagebuch.viertel = viertel;
    const wann = VIERTEL[welches] || 'zuletzt', Wann = wann.charAt(0).toUpperCase() + wann.slice(1);
    const mitNews = kolonien.filter(k => { const v = zaehler(k).v; return v.eier || v.schl; });
    if (mitNews.length === 1 && !schnell) {   // nur eine Kolonie hat Neuigkeiten: ganzer Satz
      const k = mitNews[0], v = k.tb.v, teile = [];
      if (v.eier) teile.push(`hat die Königin ${zahlWort(v.eier, 'Ei', 'Eier')} gelegt`);
      if (v.schl) {
        let t = `${v.schl === 1 ? 'ist eine junge Ameise' : `sind ${v.schl} junge Ameisen`} geschlüpft`;
        const extra = [];
        if (v.sold) extra.push(zahlWort(v.sold, 'Soldatin', 'Soldatinnen'));
        if (v.pfl) extra.push(zahlWort(v.pfl, 'Pflegerin', 'Pflegerinnen'));
        if (extra.length) t += ` (darunter ${extra.join(' und ')})`;
        teile.push(t);
      }
      eintragen(k, v.eier ? '🥚' : '🐣', `${Wann} ${teile.join(', und es ')}.`);
    } else if (mitNews.length > 1 && !schnell) {   // mehrere: EIN Eintrag mit kleinen Zahlen je Kolonie
      let eier = 0, schl = 0;
      const stats = mitNews.map(k => {
        const v = k.tb.v; eier += v.eier; schl += v.schl;
        return `${artName(k.art)}: ${v.eier ? '🥚' + v.eier : ''}${v.eier && v.schl ? ' ' : ''}${v.schl ? '🐣' + v.schl : ''}`;
      });
      const teile = [];
      if (eier) teile.push(`haben die Königinnen ${zahlWort(eier, 'Ei', 'Eier')} gelegt`);
      if (schl) teile.push(`${schl === 1 ? 'ist eine junge Ameise' : `sind ${schl} junge Ameisen`} geschlüpft`);
      eintragen(null, eier ? '🥚' : '🐣', `${Wann} ${teile.join(', und es ')}.`, { stats });
    }
    for (const k of kolonien) zaehler(k).v = { eier: 0, schl: 0, sold: 0, pfl: 0 };
  }
  if (sky.day !== tagebuch.tag) {   // ein Tag ist vorbei: Zusammenfassung je Kolonie
    const gestern = tagebuch.tag;
    tagebuch.tag = sky.day;
    if (gestern > 0) {
      // EINE Karte für alle Kolonien: je Kolonie eine kleine Zeile mit Zahlen
      let summe = 0;
      const stats = kolonien.map(k => {
        const d = zaehler(k).d;
        summe += k.ants.length;
        return `${artName(k.art)}: 🐜${k.ants.length} · 🥚${d.eier} · 🐣${d.schl} · 🍃${d.futter}${d.tote ? ' · 💀' + d.tote : ''}`;
      });
      eintragen(null, '📊', `So war Tag ${gestern}: ${kolonien.length > 1 ? 'Alle Kolonien zusammen haben' : 'Die Kolonie hat'} jetzt ${summe} Ameisen.`, { typ: 'summe', stats });
      for (const k of kolonien) k.tb.d = { eier: 0, schl: 0, futter: 0, sand: 0, tote: 0 };
    }
  }
  for (const k of kolonien) {
    const z = zaehler(k);
    // Angriff: Beginn und Ende
    if (k.enemies.length && !z.kampf) {
      const e = k.enemies[0], spinne = e.type === 'spider';
      const n = k.enemies.filter(x => x.type === 'raider').length;
      z.kampf = { tote: 0, besiegt: 0, spinne };
      eintragen(k, spinne ? '🕷️' : '⚔️', spinne ? 'Eine Spinne schleicht sich ans Nest heran!' : `${n} Räuber-Ameisen greifen an!`,
        { x: e.x, y: e.y, wichtig: true });
    } else if (!k.enemies.length && z.kampf) {
      const kf = z.kampf;
      z.kampf = null;
      let text = kf.spinne ? (kf.besiegt ? 'Die Spinne wurde besiegt – jetzt gibt es viel Futter!' : 'Die Spinne ist wieder weg.')
        : (kf.besiegt ? `Angriff abgewehrt! ${zahlWort(kf.besiegt, 'Räuberin', 'Räuberinnen')} besiegt.` : 'Die Räuber sind wieder abgezogen.');
      if (kf.tote) text += ` ${kf.tote === 1 ? 'Eine Ameise ist' : kf.tote + ' Ameisen sind'} dabei gestorben.`;
      eintragen(k, kf.besiegt ? '🛡️' : '🌿', text, { x: k.nest.entranceX, y: SURFACE_Y, wichtig: true });
    }
    // Meilensteine: 50, 100, 150 … Ameisen
    let stufe = 0;
    while (stufe < MEILENSTEINE.length && k.ants.length >= MEILENSTEINE[stufe]) stufe++;
    if (z.ms < 0) z.ms = stufe;   // beim Laden nicht alles nachholen
    else if (stufe > z.ms) {
      z.ms = stufe;
      eintragen(k, '🎉', `Schon ${MEILENSTEINE[stufe - 1]} ${artName(k.art)}! Die Kolonie wächst.`, { x: k.nest.entranceX, y: SURFACE_Y + 20, wichtig: true });
    } else if (stufe < z.ms) z.ms = stufe;
  }
}

// ---------- 🎥 Kamera folgt einer Ameise ----------
const fkKarte = zz$('folgeKarte'), folgeKnopf = zz$('folgeKnopf');

// Kamera weich irgendwohin fliegen lassen (Zoom wird „logarithmisch“ gemischt, das wirkt gleichmäßig)
function kameraFlug(x, y, zoom, dauer = 1.2) {
  zuschauen.flug = { von: { x: cam.x, y: cam.y, z: cam.zoom }, zu: { x, y, z: zoom }, t: 0, dauer };
}
function kameraMischen(von, zu, t) {
  cam.x = von.x + (zu.x - von.x) * t;
  cam.y = von.y + (zu.y - von.y) * t;
  cam.zoom = Math.exp(Math.log(von.z) + (Math.log(zu.z) - Math.log(von.z)) * t);
}

// Eine spannende Ameise aussuchen (draußen, mit Aufgabe oder mit Last), sonst irgendeine
function spannendeAmeise(k, ohne) {
  const liste = k.ants.filter(a => !a.dead && a.caste !== 'queen' && a !== ohne);
  if (!liste.length) return k.ants.find(a => !a.dead) || null;
  const gut = liste.filter(a => a.job || a.load || a.carry || draussen(a) || a.state === 'digging');
  const aus = gut.length ? gut : liste;
  return aus[Math.floor(Math.random() * aus.length)];
}
// Kolonie, auf die die Kamera gerade schaut
function kolonieImBild() {
  if (!kolonien.length) return null;
  return kolonien.find(k => cam.x >= k.nest.xMin - 3 && cam.x <= k.nest.xMax + 3)
    || kolonien.reduce((b, k) => Math.abs(k.nest.entranceX - cam.x) < Math.abs(b.nest.entranceX - cam.x) ? k : b);
}

function folgen(a, k, still) {
  if (!a) return;
  k = k || kolonieVon(a);
  if (!k) return;
  antName(a);
  const p = antPos(a);
  zuschauen.flug = null;
  zuschauen.folge = { a, k, zoom: Math.max(cam.zoom, Math.min(maxZoom(), ZZ.folgeZoom())), log: [], tot: 0, taet: '',
    flug: { von: { x: cam.x, y: cam.y, z: cam.zoom }, t: 0, dauer: Math.hypot(p.x - cam.x, p.y - cam.y) > 400 ? 1.8 : 1.3 } };
  if (zuschauen.schoner.an) zuschauen.folge.zoom = Math.min(maxZoom(), ZZ.folgeZoom());
  folgeLog(`${SORTE_ICON[a.caste] || '🐜'} ${a.caste === 'queen' ? 'Die Kamera besucht die Königin' : 'Die Kamera begleitet sie jetzt'}`);
  if (!still) karteZeigen();
}
function folgenStopp() {
  if (!zuschauen.folge) return;
  zuschauen.folge = null;
  karteZeigen();
}
function andereAmeise() {
  const f = zuschauen.folge, k = (f && f.k) || kolonieImBild();
  if (!k) return;
  folgen(spannendeAmeise(k, f && f.a), k);
}
function folgeLog(text) {
  const f = zuschauen.folge;
  if (!f) return;
  const letzt = f.log[f.log.length - 1];
  if (letzt && letzt.text === text) { letzt.n++; letzt.zeit = clockText(); }
  else f.log.push({ zeit: clockText(), text, n: 1 });
  if (f.log.length > 6) f.log.shift();
  f.logNeu = true;
}

// Karte unten links (HTML) – nur ändern, was sich geändert hat
function karteZeigen() {
  const f = zuschauen.folge;
  const sichtbar = !!f && !zuschauen.schoner.an;
  fkKarte.classList.toggle('zu', !sichtbar);
  folgeKnopf.classList.toggle('an', !!f);
  document.body.classList.toggle('folgt', !!f);
  if (!f) return;
  const a = f.a, k = f.k;
  const kopf = `${SORTE_ICON[a.caste] || '🐜'}|${antName(a)}|${a.caste}|${k.art}`;
  if (fkKarte.dataset.kopf !== kopf) {
    fkKarte.dataset.kopf = kopf;
    zz$('fkIcon').textContent = SORTE_ICON[a.caste] || '🐜';
    zz$('fkIcon').style.background = artFarbe(k.art);
    zz$('fkName').textContent = antName(a);
    zz$('fkWer').innerHTML = `${esc(SORTE_NAME[a.caste] || 'Ameise')} · <b style="color:${artFarbe(k.art)}">${esc(artName(k.art))}</b>`;
  }
  setze(zz$('fkAlter'), a.caste === 'queen' ? 'gründet das Nest' : (a.geboren && a.geboren < sky.day ? `seit Tag ${a.geboren} dabei` : 'heute geschlüpft'));
  const t = taetigkeit(a, k);
  setze(zz$('fkTut'), t);
  if (f.taet !== t) { f.taet = t; }
  const h = heute(a);
  const stats = a.caste === 'queen'
    ? `🥚 ${zaehler(k).d.eier} Eier heute · 🐜 ${k.ants.length} Kinder`
    : `🍃 ${h.futter} · ⛏️ ${h.sand} · 🍼 ${h.gefuettert} · 🥚 ${h.brut} · 🧹 ${h.putzen}`;
  setze(zz$('fkHeute'), stats);
  if (f.logNeu) {
    f.logNeu = false;
    zz$('fkLog').innerHTML = f.log.slice().reverse().map(l =>
      `<div><span>${l.zeit}</span>${esc(l.text)}${l.n > 1 ? ` <b>×${l.n}</b>` : ''}</div>`).join('');
  }
  fkKarte.classList.toggle('gestorben', !!a.dead);
}
folgeKnopf.addEventListener('click', e => { e.currentTarget.blur(); if (zuschauen.folge) folgenStopp(); else andereAmeise(); });
zz$('fkAndere').addEventListener('click', e => { e.currentTarget.blur(); andereAmeise(); });
zz$('fkKoenigin').addEventListener('click', e => {
  e.currentTarget.blur();
  const f = zuschauen.folge, k = (f && f.k) || kolonieImBild();
  const q = k && k.ants.find(a => a.caste === 'queen');
  if (q) folgen(q, k);
});
zz$('fkStopp').addEventListener('click', e => { e.currentTarget.blur(); folgenStopp(); });

// Jedes Bild (vor dem Zeichnen): Kamera bewegen
function zuschauenKamera(dt) {
  const f = zuschauen.folge;
  if (f) {
    const a = f.a;
    // gestorben oder verschwunden (neue Welt): kurz zeigen, dann eine andere Ameise
    if (!f.tot && (a.dead || !f.k.ants.includes(a))) { f.tot = performance.now(); if (!a.dead) a.dead = true; folgeLog('💀 ist nicht mehr da'); }
    if (f.tot && performance.now() - f.tot > 3500) {
      if (kolonien.includes(f.k)) folgen(spannendeAmeise(f.k), f.k, zuschauen.schoner.an); else folgenStopp();
      return;
    }
    const p = antPos(a);
    if (f.flug) {
      f.flug.t += dt / f.flug.dauer;
      kameraMischen(f.flug.von, { x: p.x, y: p.y - 2, z: f.zoom }, sanft(f.flug.t));
      if (f.flug.t >= 1) f.flug = null;
    } else {
      const w = 1 - Math.exp(-dt * 4.5);   // weich hinterher (unabhängig von den Bildern pro Sekunde)
      cam.x += (p.x - cam.x) * w;
      cam.y += (p.y - 2 - cam.y) * w;
      cam.zoom += (f.zoom - cam.zoom) * (1 - Math.exp(-dt * 3));
    }
    clampCam();
  } else if (zuschauen.flug) {
    const fl = zuschauen.flug;
    fl.t += dt / fl.dauer;
    kameraMischen(fl.von, fl.zu, sanft(fl.t));
    if (fl.t >= 1) zuschauen.flug = null;
    clampCam();
  }
  if (zuschauen.schoner.an) schonerSchritt(dt);
}

// Jedes Bild (nach dem Zeichnen): Ring und Namensschild an der gefolgten Ameise, Ring unter der Maus
function zuschauenZeichnen() {
  if (zuschauen.schoner.an) return;
  const u = canvas.height / 1080, now = performance.now();
  const h = zuschauen.hover;
  if (h && (!zuschauen.folge || zuschauen.folge.a !== h) && !h.dead) ring(h, u, now, 0.55, false);
  const f = zuschauen.folge;
  if (f && !f.tot) ring(f.a, u, now, 1, true);
}
function ring(a, u, now, alpha, mitName) {
  const groesse = (typeof casteLook === 'function' ? casteLook(a.art, a.caste).size : 1.4);
  // Mitte des Körpers: von den Füßen ein Stück „nach oben“ (je nachdem, wie die Ameise gerade gedreht ist)
  const p = antPos(a), dr = a.vr !== undefined ? a.vr : a.rot || 0, sr = Math.sin(dr), cr = Math.cos(dr), hh = groesse * 0.45;
  const s = weltZuBild(p.x - sr * 0.5 + sr * hh, p.y + cr * 0.5 - cr * hh);
  const r = Math.max(13 * u, cam.zoom * groesse * 1.25);
  if (s.x < -r * 3 || s.y < -r * 3 || s.x > canvas.width + r * 3 || s.y > canvas.height + r * 3) return;
  const puls = 1 + Math.sin(now / 380) * 0.06;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = Math.max(2, 2.5 * u);
  ctx.strokeStyle = 'rgba(255, 244, 222, 0.9)';
  ctx.shadowColor = 'rgba(255, 190, 110, 0.9)';
  ctx.shadowBlur = 12 * u;
  ctx.setLineDash([r * 0.5, r * 0.28]);
  ctx.lineDashOffset = -now / 40;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * puls, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  if (mitName) {
    const name = antName(a);
    ctx.font = `700 ${Math.round(15 * u)}px system-ui, "Segoe UI", sans-serif`;
    const tw = ctx.measureText(name).width, ph = 24 * u, pw = tw + 22 * u;
    const px = s.x - pw / 2, py = s.y - r * 1.15 - ph - 8 * u;
    ctx.fillStyle = 'rgba(246, 240, 228, 0.95)';
    roundRect(px, py, pw, ph, ph / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 96, 72, 0.35)';
    ctx.lineWidth = 1.5 * u;
    ctx.stroke();
    // kleines Dreieck zur Ameise
    ctx.beginPath();
    ctx.moveTo(s.x - 6 * u, py + ph - 0.5);
    ctx.lineTo(s.x + 6 * u, py + ph - 0.5);
    ctx.lineTo(s.x, py + ph + 6 * u);
    ctx.closePath();
    ctx.fillStyle = 'rgba(246, 240, 228, 0.95)';
    ctx.fill();
    ctx.fillStyle = '#3e3128';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, s.x, py + ph / 2 + 0.5 * u);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

// ---------- Maus: Ameise anklicken, Ziehen beendet das Folgen ----------
function ameiseBei(sx, sy) {   // sx/sy in Bildschirm-Pixeln (Canvas)
  const wx = cam.x + (sx - canvas.width / 2) / cam.zoom, wy = cam.y + (sy - canvas.height / 2) / cam.zoom;
  const r = Math.max(2.5, 18 * pxScale / cam.zoom);
  let best = null, bd = r * r;
  for (const k of kolonien) {
    for (const a of k.ants) {
      if (a.dead) continue;
      const dx = a.x + 0.5 - wx, dy = a.y + 0.5 - wy;
      if (dx * dx > bd || dy * dy > bd) continue;
      const p = antPos(a), d = (p.x - wx) ** 2 + (p.y - 1 - wy) ** 2;
      if (d < bd) { bd = d; best = a; }
    }
  }
  return best;
}
let zzDown = null, hoverPlan = false, hoverMaus = null;
canvas.addEventListener('mousedown', e => { zzDown = { x: e.clientX, y: e.clientY, weg: false }; });
window.addEventListener('mousemove', e => {
  if (zzDown && e.buttons && !zzDown.weg && Math.hypot(e.clientX - zzDown.x, e.clientY - zzDown.y) > 6) {
    zzDown.weg = true;   // Bild wird verschoben: nicht mehr folgen
    folgenStopp();
    zuschauen.flug = null;
  }
});
canvas.addEventListener('mouseup', e => {
  const d = zzDown; zzDown = null;
  if (!d || d.weg || e.button !== 0 || zuschauen.schoner.an) return;
  if (typeof hinlegen !== 'undefined' && hinlegen.an) return;
  const a = ameiseBei(e.offsetX * pxScale, e.offsetY * pxScale);
  if (a) folgen(a);
});
canvas.addEventListener('mousemove', e => {
  hoverMaus = { x: e.offsetX * pxScale, y: e.offsetY * pxScale, knopf: e.buttons };
  if (hoverPlan) return;
  hoverPlan = true;
  requestAnimationFrame(() => {
    hoverPlan = false;
    const m = hoverMaus;
    const aus = !m || m.knopf || zuschauen.schoner.an || (typeof hinlegen !== 'undefined' && hinlegen.an);
    zuschauen.hover = aus ? null : ameiseBei(m.x, m.y);
    if (!aus) canvas.style.cursor = zuschauen.hover ? 'pointer' : 'grab';
  });
});
canvas.addEventListener('mouseleave', () => { hoverMaus = null; zuschauen.hover = null; });
canvas.addEventListener('wheel', () => { if (zuschauen.folge && !zuschauen.folge.flug) zuschauen.folge.zoom = cam.zoom; }, { passive: true });

// ---------- 🖥️ Bildschirmschoner ----------
const schonerEl = zz$('schoner'), blendeEl = zz$('schonerBlende'), stEl = zz$('schonerText');
const LR_NAME = { wald: 'im Wald', wiese: 'auf der Wiese', wueste: 'in der Wüste', regenwald: 'im Regenwald' };

function schonerStart() {
  const S = zuschauen.schoner;
  if (S.an) return;
  S.an = true;
  S.start = performance.now();
  S.maus = null;
  S.vorher = { x: cam.x, y: cam.y, zoom: cam.zoom, folge: zuschauen.folge };
  S.letzte = [];
  S.zaehl = undefined;
  if (typeof hinlegen !== 'undefined' && hinlegen.an) hinlegenUmschalten();
  if (typeof menueZeigen === 'function') menueZeigen(false);
  tagebuchZeigen(false);
  document.body.classList.add('schoner');
  schonerEl.classList.remove('zu');
  zuschauen.folge = null;
  karteZeigen();
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().then(() => { S.vollbildVonUns = true; }).catch(() => {});
  }
  S.shot = null;
  S.blende = 0;
  blendeEl.style.opacity = '1';
  setTimeout(() => { if (S.an) naechsterShot(); }, 50);
}
function schonerEnde() {
  const S = zuschauen.schoner;
  if (!S.an) return;
  S.an = false;
  S.shot = null;
  document.body.classList.remove('schoner');
  schonerEl.classList.add('zu');
  stEl.classList.remove('da');
  blendeEl.style.opacity = '0';
  zuschauen.folge = null;
  zuschauen.flug = null;
  karteZeigen();
  if (S.vollbildVonUns && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  S.vollbildVonUns = false;
  zuschauen.eingabe = performance.now();
}

// Plan für die nächste Einstellung. Arten: ameise, nest, oben, koenigin, kampf
function naechsterShot() {
  const S = zuschauen.schoner;
  if (!kolonien.length) return;
  // Gibt es gerade einen Kampf, den wir noch nicht gezeigt haben? Dann dahin.
  const kampfK = kolonien.find(k => k.enemies.some(e => !e.dead) && !S.letzte.includes('kampf' + kolonien.indexOf(k)));
  let art, k;
  if (kampfK) { art = 'kampf'; k = kampfK; }
  else {
    const folge = ['nest', 'ameise', 'oben', 'ameise', 'koenigin', 'ameise', 'nest', 'oben', 'ameise'];
    S.zaehl = S.zaehl === undefined ? 0 : S.zaehl + 1;   // fängt mit dem ganzen Nest an
    art = folge[S.zaehl % folge.length];
    // reihum durch die Kolonien, aber nicht starr
    S.kNr = ((S.kNr === undefined ? Math.floor(Math.random() * kolonien.length) : S.kNr) + (Math.random() < 0.75 ? 1 : 0)) % kolonien.length;
    k = kolonien[S.kNr];
  }
  S.letzte.push(art === 'kampf' ? 'kampf' + kolonien.indexOf(k) : art);
  if (S.letzte.length > 6) S.letzte.shift();

  const cw = canvas.width, ch = canvas.height;
  const shot = { art, k, t: 0, dauer: 22 };
  const lr = typeof lebensraumVonArt === 'function' ? LR_NAME[lebensraumVonArt(k.art)] || '' : '';
  zuschauen.folge = null;
  if (art === 'ameise' || art === 'koenigin') {
    const a = art === 'koenigin' ? k.ants.find(x => x.caste === 'queen') : spannendeAmeise(k);
    if (!a) { shot.art = 'nest'; return shotNest(shot, lr); }
    shot.dauer = art === 'koenigin' ? 16 : 24;
    const p = antPos(a);
    cam.x = p.x; cam.y = p.y - 2; cam.zoom = Math.min(maxZoom(), ZZ.folgeZoom()) * 0.82;
    clampCam();
    folgen(a, k, true);
    zuschauen.folge.flug = null;
    zuschauen.folge.zoom = Math.min(maxZoom(), ZZ.folgeZoom());
    shot.a = a;
    const t = art === 'koenigin' ? `👑 ${antName(a)}` : `${SORTE_ICON[a.caste] || '🐜'} ${antName(a)}`;
    schonerTitel(t, `${art === 'koenigin' ? 'Königin' : SORTE_NAME[a.caste] || 'Ameise'} der ${artName(k.art)} · ${taetigkeit(a, k)}`);
  } else if (art === 'kampf') {
    const e = k.enemies.find(x => !x.dead) || k.enemies[0];
    shot.dauer = 16;
    shot.e = e;
    cam.zoom = cw / 200; cam.x = e.x; cam.y = e.y - 4;
    clampCam();
    schonerTitel(e.type === 'spider' ? '🕷️ Achtung, Spinne!' : '⚔️ Angriff!', `Die ${artName(k.art)} verteidigen ihr Nest`);
  } else if (art === 'oben') {
    const rechts = Math.random() < 0.5, weite = 70;
    const x0 = Math.max(k.nest.xMin + 40, Math.min(k.nest.xMax - 40, k.nest.entranceX + (rechts ? -weite : weite)));
    const x1 = Math.max(k.nest.xMin + 40, Math.min(k.nest.xMax - 40, k.nest.entranceX + (rechts ? weite : -weite)));
    const z = cw / 180;
    shot.von = { x: x0, y: SURFACE_Y - 16, z };
    shot.zu = { x: x1, y: SURFACE_Y - 12, z: z * 1.08 };
    shot.dauer = 20;
    kameraMischen(shot.von, shot.zu, 0);
    clampCam();
    schonerTitel(`🌿 Draußen ${lr}`, `Hier sammeln die ${artName(k.art)} ihr Futter`);
  } else shotNest(shot, lr);
  S.shot = shot;
  S.blende = -1;   // aufblenden
  blendeEl.style.opacity = '0';
}
function shotNest(shot, lr) {
  const S = zuschauen.schoner, k = shot.k, cw = canvas.width, ch = canvas.height;
  let x0 = k.nest.entranceX - 50, x1 = k.nest.entranceX + 50, y1 = SURFACE_Y + 50;
  for (const c of k.nest.chambers) { x0 = Math.min(x0, c.cx - 25); x1 = Math.max(x1, c.cx + 25); y1 = Math.max(y1, c.cy + 18); }
  const y0 = SURFACE_Y - 25;
  const z = Math.min(cw / (x1 - x0), ch / (y1 - y0)) * 0.95;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, rechts = Math.random() < 0.5 ? 1 : -1;
  shot.von = { x: mx - rechts * 8, y: my, z };
  shot.zu = { x: mx + rechts * 8, y: my + 4, z: z * 1.15 };
  shot.dauer = 18;
  kameraMischen(shot.von, shot.zu, 0);
  clampCam();
  schonerTitel(`🏠 Das Nest der ${artName(k.art)}`, `${k.ants.length} Ameisen · ${k.nest.chambers.length ? zahlWort(k.nest.chambers.length, 'Kammer', 'Kammern') : 'noch ohne Kammer'} ${lr}`);
  S.shot = shot;
  S.blende = -1;
  blendeEl.style.opacity = '0';
}

function schonerSchritt(dt) {
  const S = zuschauen.schoner, shot = S.shot;
  if (!shot || S.blende === 1) return;
  shot.t += dt;
  if (shot.von) {   // langsame Kamerafahrt (Ken-Burns)
    kameraMischen(shot.von, shot.zu, glatt(shot.t / shot.dauer));
    clampCam();
  } else if (shot.e) {   // Kampf: dem Feind weich folgen
    const e = shot.e, w = 1 - Math.exp(-dt * 2.5);
    cam.x += (e.x - cam.x) * w; cam.y += (e.y - 4 - cam.y) * w;
    clampCam();
    if (e.dead || e.gone) shot.dauer = Math.min(shot.dauer, shot.t + 3);
  } else if (shot.a && zuschauen.folge && zuschauen.folge.a !== shot.a) {
    shot.dauer = Math.min(shot.dauer, shot.t + 6);   // Ameise gestorben → andere übernommen: bald weiter
  }
  if (shot.t >= shot.dauer) {   // abblenden, dann nächste Einstellung
    S.blende = 1;
    blendeEl.style.opacity = '1';
    stEl.classList.remove('da');
    setTimeout(() => { if (S.an) naechsterShot(); }, 950);
  }
}
let titelTimer = 0;
function schonerTitel(titel, unter) {
  zz$('stTitel').textContent = titel;
  zz$('stUnter').textContent = unter;
  stEl.classList.remove('da', 'klein');
  clearTimeout(titelTimer);
  titelTimer = setTimeout(() => {
    stEl.classList.add('da');
    titelTimer = setTimeout(() => stEl.classList.remove('da'), 7000);
  }, 900);
}
function schonerUntertitel(text, wer) {
  const S = zuschauen.schoner;
  if (!S.shot || S.blende === 1 || performance.now() - S.start < 3000) return;
  zz$('stTitel').textContent = text;
  zz$('stUnter').textContent = wer;
  stEl.classList.add('da', 'klein');
  clearTimeout(titelTimer);
  titelTimer = setTimeout(() => stEl.classList.remove('da'), 6000);
}
// Jede Eingabe beendet den Schoner (die erste Sekunde nicht: beim Vollbild-Wechsel wackelt die Maus)
function schonerEingabe(e) {
  zuschauen.eingabe = performance.now();
  const S = zuschauen.schoner;
  if (!S.an) return;
  if (e.type === 'mousemove') {
    if (performance.now() - S.start < 1200) return;
    if (!S.maus) { S.maus = { x: e.clientX, y: e.clientY }; return; }
    if (Math.hypot(e.clientX - S.maus.x, e.clientY - S.maus.y) < 40) return;
  }
  if (e.type === 'keydown') { e.preventDefault(); e.stopImmediatePropagation(); }
  if (e.type === 'mousedown' || e.type === 'pointerdown') { e.preventDefault(); e.stopImmediatePropagation(); }
  schonerEnde();
}
['keydown', 'mousedown', 'mousemove', 'wheel', 'touchstart'].forEach(t => window.addEventListener(t, schonerEingabe, { capture: true, passive: t !== 'keydown' && t !== 'mousedown' }));
document.addEventListener('fullscreenchange', () => {
  // Esc im Vollbild verlässt das Vollbild (die Taste kommt nicht bei uns an): dann auch den Schoner beenden
  const S = zuschauen.schoner;
  if (S.an && !document.fullscreenElement && S.vollbildVonUns && performance.now() - S.start > 800) { S.vollbildVonUns = false; schonerEnde(); }
});

// Von selbst starten, wenn lange niemand etwas macht (im Menü einschaltbar)
let schonerAuto = false;
try { schonerAuto = localStorage.getItem(ZZ.schonerKey) === '1'; } catch (e) { /* egal */ }
function autoZeigen() { zz$('mSchonerAuto').classList.toggle('an', schonerAuto); setze(zz$('mSchonerAutoText'), schonerAuto ? 'An' : 'Aus'); }
zz$('mSchonerAuto').addEventListener('click', () => {
  schonerAuto = !schonerAuto;
  try { localStorage.setItem(ZZ.schonerKey, schonerAuto ? '1' : '0'); } catch (e) { /* egal */ }
  autoZeigen();
});
autoZeigen();
setInterval(() => {
  if (schonerAuto && !zuschauen.schoner.an && !offenesFenster() && performance.now() - zuschauen.eingabe > ZZ.schonerWarten * 1000) schonerStart();
}, 2000);

// ---------- Knöpfe und Tasten ----------
zz$('mFolgen').addEventListener('click', () => andereAmeise());
zz$('mTagebuch').addEventListener('click', () => tagebuchZeigen(true));
zz$('mSchoner').addEventListener('click', () => setTimeout(schonerStart, 150));
window.addEventListener('keydown', e => {
  if (zuschauen.schoner.an || e.ctrlKey || e.altKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === 'c') andereAmeise();   // nochmal C = andere Ameise
  else if (key === 'x' && zuschauen.folge) folgenStopp();
  else if (key === 't') tagebuchZeigen(!tbOffen());
  else if (key === 'b') schonerStart();
  else if (key === 'escape') { if (zuschauen.folge) folgenStopp(); else if (tbOffen()) tagebuchZeigen(false); }
  else if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd', '0', 'k'].includes(key)) { folgenStopp(); zuschauen.flug = null; }
});

// ---------- Takt: Karte und Tagebuch auffrischen ----------
setInterval(() => { tagebuchTakt(); if (zuschauen.folge) karteZeigen(); }, 250);
setInterval(tagebuchSpeichern, 20000);
window.addEventListener('beforeunload', tagebuchSpeichern);
document.addEventListener('visibilitychange', () => { if (document.hidden) tagebuchSpeichern(); });
tagebuchLaden();

window.sim.zuschauen = zuschauen;
window.sim.folgen = folgen;
window.sim.schonerStart = schonerStart;
window.sim.schonerEnde = schonerEnde;
window.sim.tagebuch = tagebuch;
window.sim.eintragen = eintragen;
