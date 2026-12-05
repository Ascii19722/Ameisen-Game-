'use strict';

// Lebensräume: Jede Ameisen-Art wohnt in ihrer eigenen Welt mit passendem Boden und passender Umgebung.
//   Waldameise  → Wald       (Walderde, Sand, Lehm – wie bisher)
//   Feuerameise → Wiese      (rote Tonerde, hohes Gras, Wildblumen)
//   Honigameise → Wüste      (lockerer Sand, heller Kalk, roter Sandstein, Kakteen)
//   Bullet      → Regenwald  (dicke dunkle Humusschicht, rote Tropenerde, Riesenbäume, Lianen)
// Welcher Lebensraum wo ist, steht je Spalte in world.biom (Nummer in BIOM_LISTE).
// Neuer Lebensraum = neuer Eintrag hier + eine Malfunktion in sky.js (HINTERGRUND_MALER).

const LEBENSRAEUME = {
  wald: {
    name: 'Wald',
    // Bodenschichten von oben nach unten: [Grundfarbe, heller Sprenkel, dunkler Ton]
    schichten: [
      [[112, 82, 58], [138, 106, 76], [84, 60, 42]],      // Humus (dunkle Walderde)
      [[204, 170, 124], [224, 196, 154], [176, 140, 98]],  // sandiger Boden
      [[196, 128, 88], [220, 160, 118], [166, 104, 70]],   // Lehm (rötlich)
      [[150, 140, 126], [176, 168, 152], [120, 112, 102]], // grauer Untergrund
    ],
    huegel: null,   // Waldameisen bauen aus Kiefernnadeln (eigenes Muster in render.js)
  },
  wiese: {
    name: 'Wiese',
    schichten: [
      [[120, 80, 54], [146, 102, 72], [92, 60, 40]],       // dünne Grasnarbe
      [[184, 104, 66], [206, 132, 92], [156, 82, 50]],     // rote Tonerde
      [[198, 134, 80], [220, 162, 108], [168, 108, 62]],   // orange Lehm
      [[150, 132, 120], [176, 160, 146], [120, 104, 94]],  // grauer Untergrund
    ],
    huegel: [[150, 98, 64], [158, 104, 68], [146, 94, 60], [162, 108, 72], [154, 100, 66], [142, 90, 58]],
  },
  wueste: {
    name: 'Wüste',
    schichten: [
      [[214, 180, 126], [232, 204, 156], [188, 152, 100]], // lockerer Wüstensand
      [[226, 208, 172], [242, 228, 198], [200, 180, 142]], // heller Kalk (Caliche, fest)
      [[194, 114, 74], [216, 142, 100], [164, 90, 56]],    // roter Sandstein
      [[162, 138, 116], [186, 166, 146], [132, 112, 94]],  // grauer Untergrund
    ],
    huegel: [[212, 178, 124], [222, 190, 138], [204, 168, 114], [228, 198, 148], [216, 182, 128], [196, 160, 108]],
  },
  regenwald: {
    name: 'Regenwald',
    schichten: [
      [[66, 48, 36], [90, 68, 52], [46, 32, 24]],          // dicke, nasse Humusschicht
      [[150, 72, 48], [176, 98, 68], [122, 56, 36]],       // rote Tropenerde (Laterit)
      [[178, 96, 60], [202, 124, 86], [148, 76, 46]],      // orange Lehm
      [[118, 104, 96], [144, 130, 120], [94, 82, 76]],     // grauer Untergrund
    ],
    huegel: [[96, 66, 44], [108, 76, 50], [86, 58, 38], [118, 84, 56], [100, 70, 46], [78, 52, 34]],
  },
};
const BIOM_LISTE = Object.keys(LEBENSRAEUME);
const BIOM_DATEN = BIOM_LISTE.map(k => LEBENSRAEUME[k]);

world.biom = new Uint8Array(W);   // je Spalte: Nummer des Lebensraums (0 = Wald)

const biomNr = name => Math.max(0, BIOM_LISTE.indexOf(name));
const lebensraumVonArt = art => (ARTEN[art] && ARTEN[art].lebensraum) || 'wald';

// Bodenschichten an einer Stelle. Mit `zitter` (−1…1) franst die Grenze zwischen zwei Lebensräumen aus,
// statt schnurgerade zu sein.
function schichtenAn(x, zitter = 0) {
  const xb = Math.max(0, Math.min(W - 1, x + Math.round(zitter * 7)));
  return BIOM_DATEN[world.biom[xb]].schichten;
}
function biomAn(x) {
  return BIOM_DATEN[world.biom[Math.max(0, Math.min(W - 1, x))]];
}

// Zusammenhängende Stücke gleichen Lebensraums: [{ a, b, name }] (b = erste Spalte danach)
function biomStuecke() {
  const out = [];
  let a = 0;
  for (let x = 1; x <= W; x++) {
    if (x === W || world.biom[x] !== world.biom[a]) { out.push({ a, b: x, name: BIOM_LISTE[world.biom[a]] }); a = x; }
  }
  return out;
}
