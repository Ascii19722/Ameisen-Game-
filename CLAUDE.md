# CLAUDE.md – Regeln für dieses Projekt

Ameisen-Sim: Pixel-Art-Ameisenkolonie im Querschnitt. Zum Zuschauen und Chillen,
kein Ziel, kein Game Over. Vorbild für die Optik: @ants.sim, Vorbild für den Spielablauf:
fieldnotes.sim (Details in START.md, Abschnitt "Vorbilder").

## Sprache
- Antworten, Kommentare im Code und Commit-Nachrichten auf Deutsch.
- Erklärungen kurz und für Nicht-Profis verständlich.

## Technik
- Reines HTML + JavaScript + Canvas. Kein Framework, kein Build-Schritt, kein npm nötig.
- `index.html` muss per Doppelklick im Browser laufen (`file://`). Darum klassische
  `<script>`-Dateien statt ES-Module.
- Später wird daraus eine .exe (Electron, Stufe 7). Nichts einbauen, was das verhindert.
- Bis ca. 1000 Ameisen sollen flüssig laufen. Keine Arbeit pro Ameise, die mit der
  Weltgröße wächst, wenn es sich vermeiden lässt.

## Aufbau
- `index.html` – Seite und Canvas
- `src/world.js` – Sandraster, Oberfläche, Tunnelplanung
- `src/colony.js` – Kolonie: Königin, Brut (Ei → Larve → Kokon → Ameise), Futter, Kammer-Aufgaben
- `src/ants.js` – Ameisen: Wegfindung, Graben, Sand tragen
- `src/sprites.js` – Ameisen-Bilder von der Seite (Laufbilder je Sorte, vorgezeichnet)
- `src/sky.js` – Himmel, Sonne/Mond, Sterne, Wolken, Wald, Tageszeit
- `src/render.js` – Zeichnen (Pixel-Art, ein Pixel = eine Zelle, dann hochskaliert)
- `src/enemies.js` – Feinde (Spinne, rote Räuber-Ameisen) und Kampf
- `src/save.js` – Speichern im Browser (localStorage), „Neue Welt“
- `src/lebensraeume.js` – Lebensräume (Wald, Wiese, Wüste, Regenwald): Bodenfarben je Art, world.biom
- `src/kolonien.js` – mehrere Kolonien: Liste `kolonien`, kolonieWechseln, fuerJedeKolonie, neueWelt
- `src/main.js` – Start, Spielschleife, Tasten
- `src/honigtoepfe.js` – Honigtöpfe (nur Arten mit ARTEN[art].honigtoepfe): Speicher-Ameisen hängen an Decken tiefer
  Kammern (colony.honig {x, y, fill 0–5}), füllen sich aus dem Vorrat (> 8 Stück) und geben bei Hunger (< 2) Futter ab.
  Bilder (6 Füllstufen) als data-URL in der Datei, aus Claude-Design-Artefakt „Honigtopf“.
- `src/hochzeitsflug.js` – Hochzeitsflug: ab 60 Ameisen alle 3–5 Spieltage (nur tagsüber) fliegen junge Königinnen und
  Männchen aus (globale Liste hochzeit.flieger, keine Ameisen-KI). Einige Königinnen landen auf freiem Boden, werfen die
  Flügel ab, graben Schacht + Kammer (hohlGraben, ohne world.dug) und verschließen den Eingang (hochzeit.gruendungen,
  max. 8, gespeichert). Brut: Eier → Larve → Kokon → erste kleine Arbeiterin. Bilder: bilder/<Art>/Jungkoenigin_Seite_
  Fliegen/Abwerfen_NN.png; ohne (Waldameise) Königinnen-Bild + gemalte Flügel. Meldung oben in der Mitte.
- `src/menue.js` – Bedienoberfläche (HTML in index.html): Anzeige oben links, Leiste oben rechts, Menü (Taste V),
  Tastenhilfe (Taste ?), Fenster „Neue Welt?“. Fenster offen = Tasten gehen nicht ans Spiel.
- `src/zuschauen.js` – Zuschau-Extras: Kamera folgt einer Ameise (Taste C / Klick auf Ameise, Karte unten links mit Name,
  Tätigkeit, „heute geschafft“), Tagebuch (Taste T, Meldungen; Klick = Kamera fliegt hin; gespeichert in
  `ameisen-sim-tagebuch`), Bildschirmschoner (Taste B, ohne Leisten, Kamera-Tour mit Überblendungen; im Menü „von selbst
  nach 3 Min.“). Das Spiel meldet Ereignisse über `ereignis(typ, ameise, a, b)` (Aufrufe in colony.js, ants.js,
  enemies.js, world.js – immer mit `typeof ereignis === 'function'` absichern).
- `src/leben.js` – Bodentiere nur zum Anschauen (Regenwürmer, Engerlinge) + Staub beim Graben; in Welt-Auflösung in die Szene gemalt
- `src/wetter.js` – WETTER + JAHRESZEITEN: je Lebensraum eigenes Wetter (klar/wolken/regen/gewitter/schnee, WETTER_CHANCEN),
  Jahreszeiten aus sky.day (JAHRESZEIT_TAGE = 2), Wald im Hintergrund je Jahreszeit umgefärbt (waldFassungenBauen),
  Schneedecke, nasse Erde, Regen/Schnee/Blitz in Bildschirm-Auflösung (wetterVorne), Regenton + Donner,
  Winterruhe (ruheGrad/winterRuhe: Ameisen schlafen in der tiefsten Kammer, Königin legt nicht, Brut wächst kaum).
  Taste R = Wetter wechseln, J = nächste Jahreszeit (auch im V-Menü).
- `src/wasser.js` – Regenwasser im Nest (Fall-Sand-Regel, Raster `wasser`): läuft bei starkem Regen in die Eingänge,
  sammelt sich unten, nasse Kammern (c.nass) werden gemieden, Brut wird gerettet (colony.js), Königin flieht nach oben.
- `src/tiere.js` – Blattläuse an den Futterpflanzen (Job 'melken' → Honigtau-Tropfen, Item 'honig'), Marienkäfer
  (fressen Läuse, fliehen vor Ameisen), Vögel (Schwärme + landende Vögel je Lebensraum, Ameisen flüchten, selten
  wird eine gefressen), Glühwürmchen, Herbstblätter, Blütenblätter, Schmetterlinge.
- `src/sound.js` – Sound (Web-Audio, keine Dateien): liest nur den Spielzustand. Wind + Klangteppich, Vögel (Tag),
  Grillen (Nacht), Krabbeln/Graben/Kampf der Ameisen im Bild (lauter beim Reinzoomen, links/rechts). Knopf 🔊 +
  Schieber oben rechts, Taste M = stumm; Einstellung in localStorage (`ameisen-sim-sound`).
- `src/arten.js` – Ameisen-Arten (Waldameise, Feuerameise, Honigameise, Bullet) + Suchwörter für Sorten,
  Ansichten, Animationen. `src/pflanzen.js` – Futterpflanzen (neue Pflanze = neuer Eintrag).
- `src/bilder.js` – EIGENE BILDER (PNG, ein Bild pro Animationsschritt, aus Claude Design): erkennt Art/Sorte/
  Ansicht/Animation/Nummer am Datei- und Ordnernamen; ohne Bilder bleibt alles eingebaut (Waldameise pixelgleich).
  Quellen: .exe liest `Bilder\Ameisen-Game` auf dem PC (electron/preload.js), Browser nutzt `bilder/` + `bilder/liste.js`
  (`Bilderliste erstellen.bat`). Prüfen: `tools/bilder-pruefer.html` (Knopf „BILDER“), dort Regler für Größe/Boden.
  Jede Ameise hat `art` (colony.art = Art der Kolonie).
- `tools/bau-editor.html` – Bau-Editor (Sandkasten): Nutzer malt Gänge/Kammern (mit Aufgaben) im Spiel-Look,
  speichert als Bild/JSON oder startet das Spiel damit. Im Spiel per Knopf „BAU-EDITOR“ erreichbar.
  Bilder/Dateien, die der Nutzer daraus schickt = Vorlage, wie das Nest aussehen soll.
- `electron/main.js` + `package.json` – Start als Programm (.exe); `build-exe.sh` baut die Windows-ZIP
  (lädt fertiges Electron herunter, kein npm install nötig). `Windows-installieren.bat` (+ .ps1) macht
  dasselbe direkt beim Nutzer unter Windows und legt eine Verknüpfung auf den Desktop.
  AUTO-UPDATE: `Ameisen-Sim aktualisieren.bat` (liegt beim Nutzer auf dem Desktop) holt bei jedem Doppelklick den
  Stand des Zweigs claude/new-session-n7qdgx von GitHub (privat → einmalig Token mit Contents: Read-only, gespeichert in
  %LOCALAPPDATA%\Ameisen-Sim-Token.txt). Darum nach jeder Änderung PUSHEN, dann hat der Nutzer sie.
  Alternative UPDATES für den Nutzer: `./build-update-bat.sh` baut `dist/Ameisen-Sim-Update.bat` (Spiel steckt als Base64
  darin, ~60 KB) – diese EINE Datei schicken; Doppelklick installiert/aktualisiert, Spielstand bleibt.

## Optik
- Pixel-Art: alles wird erst in kleiner Auflösung (320×180) gezeichnet und dann
  ohne Glättung hochskaliert.
- Querformat, Vollbild am PC.
- Look wie @ants.sim: Bodenschichten mit Sprenkeln, Steine, braune Gänge, runde Kammern,
  lila-oranger Himmel, runder Wald, helle Info-Karte. Farben stehen in `render.js` und `sky.js`.

## Ameisen-Design (vom Nutzer ausgewählt)
- ART: ROTE WALDAMEISE (Formica rufa), Nutzerwahl. Farben in sprites.js (RUFA): Kopf+Brust rostrot (front),
  Hinterleib schwarzbraun (body), Beine dunkelrot, dunkler Fleck oben auf dem Kopf. Formen (A11, R13, S17, P7) bleiben.
  Hügel aus Kiefernnadeln/Zweigen (LOOSE wird als Nadeln gezeichnet). Räuber-Feinde sind SCHWARZ.
  Hinweis: echte Waldameisen haben keine Säbel-Soldatinnen – S17 bleibt auf Nutzerwunsch.
- Ameisen von oben, eckig, Pixel-Art mit harten Kanten (Posen werden vorgezeichnet, `render.js`).
- Arbeiterin = Design A11: schwarz, schlank (Hinterleib/Brust 0.85, Kopf 0.9), Beine 1.1, feine Pixel (ANT_RES 4), Größe 1.4.
- Königin = R13 (gewählt): K1-Grundform (schwarz, Größe 2.1, Brust 1.35 breit/1.25 lang, Kopf 1.1,
  Flügelstummel) mit langem Hinterleib (Länge 1.7) aus 5 schwarzen Platten mit breiten, leicht
  gebogenen braunen Fugen (Farbe 96,58,36). Hinterleib vorne abgerundet und hinten rund.
  Zwischen Brust und Hinterleib EIN dicker runder Knoten statt eines dünnen Strichs.
- Soldatin = Nr. 2 aus dem 20er-Bogen = S17: grau-schwarz (52,48,50), Säbel-Kiefer (lang, offen, Spitzen
  nach innen), Größe 1.65, großer Kopf (1.55 breit, 1.3 lang), zwei Knoten, kräftige Beine.
- Pflegerin = P7: grau-schwarz (Körper 52,48,50 / Glanz 112,106,110 / Beine 40,38,40), klein (Größe 1.05, Hinterleib 0.9).
- Junge Königin (Flieger) = P11: schwarz, Größe 1.85, Flügel, zwei Knoten.
- Männchen = P27: grau-schwarz, schlank (Größe 1.45, kleiner Kopf 0.75), Flügel.
- Schwerkraft: Eier, Larven, Kokons (und später Futter), die abgelegt werden, fallen nach unten
  und bleiben auf dem Kammerboden oder aufeinander liegen (rutschen schräg ab wie Sand).
- Brut: Ei = Nr. 2 (cremefarben 244,232,200, oval). Kokon = Nr. 13 (beige, wie fieldnotes). Larve: offen.
- Gang-Stil = G31 (ants.sim-Form, halbdurchsichtiges Braun, Ameisen-Laufspur, Sandkrümel, BRÖCKLIGER Rand
  mit ausgebrochenen Stücken). Gänge größer (ca. 4 Pixel), Kammern größer (ca. 1,4×) und klar umrissen.
  WICHTIG: nichts perfekt rund – Kammern schief und beulig, Boden leicht krumm, Gangbreite schwankt
  (gegraben hat immer Macken). Stil wie „G31 unregelmäßig G9“ (mit Brut am Boden) gefällt.
  Gänge sollen LANG sein: Seitengänge laufen weit hinaus, bevor sie in eine Kammer münden;
  Hauptgang windet sich nach unten. Favorit war L3 (lang, Kammern weit draußen).
- Gänge NICHT vorberechnen (keine festen Bögen/Pläne)! Sie entstehen beim Graben: jede grabende Ameise
  hat eine grobe Wunschrichtung, wackelt zufällig, weicht Steinen aus, zweigt manchmal ab, verbindet
  sich selten mit anderen Gängen, und gräbt am Ende eine Kammer aus vielen kleinen Grab-Bewegungen
  (Boden wird flachgetreten). Siehe Vorschau-Bogen „Selbst gegraben“. Die aktuelle Gangplanung in
  world.js (Zickzack-Plan) muss dafür in Stufe 3 ersetzt werden.
- KEIN fest programmierter Bauablauf (keine vorgegebenen Bögen/Schleifen)! Es gibt nur einen BAUPLAN aus
  Neigungen; jede grabende Ameise entscheidet selbst. Jedes Nest wird anders. Regeln (Wahrscheinlichkeiten):
  * Königin gräbt am Eingang los, eher nach unten, wackelt leicht; irgendwann gräbt sie die erste Kammer.
  * Gangspitzen wackeln zufällig, haben leichte Neigung (Königin: nach unten; Äste: zur Seite, leicht abwärts).
  * Abstand halten: Gänge weichen anderen Gängen aus; stößt ein Gang auf einen anderen, hört er meist auf
    (selten Durchbruch = Schleife). Steinen wird ausgewichen.
  * Je größer die Kolonie, desto öfter neue Abzweige (aber nur wo vorne Platz ist, mit Abstand zu anderen Abzweigen).
  * Am Gangende manchmal eine Kammer; Seitenkammern über kurzen Stummel – nur wo genug Platz ist
    (Mindestabstand zu anderen Kammern und Gängen).
  * KEIN Röntgenblick: Steine (und Weltrand) bemerkt eine Ameise erst, wenn sie beim Graben dagegen stößt.
    Dann tastet sie sich am Stein entlang zur Seite (merkt sich die Seite); kommt sie lange nicht vorbei,
    endet der Gang dort. Kammern werden um Steine herum gegraben (Stein bleibt stehen).
  * Eigene Gänge kennen die Ameisen (sie laufen darin herum, Ortssinn) – Abstand zu bekannten Gängen
    halten ist erlaubt, Wissen über Unbekanntes im Boden nicht.
  * ERST IN DIE TIEFE, DANN IN DIE BREITE: Die Königin gräbt zuerst einen langen Schacht weit nach unten;
    Abzweige zur Seite kommen erst mit wachsender Kolonie. Die Königskammer liegt möglichst TIEF
    (die Königin zieht mit nach unten, wenn das Nest tiefer wird). Ausgegrabener Sand wird nach oben
    getragen und bildet einen Sandhügel am Eingang, der mit dem Nest wächst.
  * Manche neuen Gänge suchen die Tiefe; gibt ein Gang auf, versucht es später eine andere Ameise woanders.
  Vorschau: Bogen „Ohne Röntgenblick“ (Nest A/B im Zeitraffer).
- Steine: WENIGE (ca. 10–15 im Nestbereich, verschiedene Größen), so wie im ants.sim-Video.
- Kammer-Aufgaben (wie in echten Nestern): Königin, Eier, Larven, Puppen (Kokons), Vorrat (Samen/Futter),
  Abfall (weit weg, abseits), Winterkammer (ganz tief), leere Reserve. Brut wird je nach Wärme hoch/runter
  getragen (oben warm am Tag, unten bei Kälte/Nacht).
  Später ggf. ergänzen: Kammern dort, wo Brut abgelegt wird (echte Ameisen).
- Kammern NICHT dicht aneinander: wie im ants.sim-Video klein und rund (ca. 3–4× Gangbreite),
  zwischen zwei Kammern mindestens eine Kammerbreite Sand (Mindestabstand), Kammern am Ende von
  Ästen oder an Knicken, an einem kurzen Stummel. Viel freier Sand rund ums Nest.
- Proportionen wie im ants.sim-Video (nachgemessen): Kammer ca. 3,5–4 Ameisenlängen breit und gut 2 hoch;
  Hauptgang ca. 1 Ameise breit, Seitengänge etwas schmaler; Äste 4–9 Ameisenlängen; ganzes Nest ca.
  45–50 Ameisenlängen tief (lang gezogen). Favoriten: Bogen „Proportionen“ Nr. 1–3 (wie 3 und 4).
  Folge: Das Nest ist dann ca. 300 Welt-Pixel tief – größer als der jetzige Bildschirm (320×180).
  ENTSCHIEDEN: Die Welt wird größer, mit Kamera zum Scrollen und Zoomen (rein- und rauszoomen),
  kommt mit Stufe 3 (zieht diesen Teil von Stufe 7 vor).
- Seitenansicht: Ameisen gibt es auch von der Seite (Querschnitt = wir schauen seitlich ins Nest).
  Seiten-Modell für Königin (R13), Arbeiterin (A11), Soldatin (S17), Pflegerin (P7), 3 Haltungen
  (flach / hoch / Hinterleib hoch) – Auswahl und wann Seiten- vs. Draufsicht steht noch aus.
- Ameisen drehen sich: am Gangende/bei Richtungswechsel wenden sie sichtbar (Körper wird kurz schmal
  = Drehung), an Wänden und Ecken drehen sie sich mit und klettern hoch/runter.
- Larve = L4 (gelblich, mit Ringen und kleinem Kopf, windet sich). Larven unterscheiden sich je Sorte
  vor allem in der GRÖSSE: Pflegerin < Arbeiterin < Männchen < Soldatin < Königin-Larve.
- Sorten unterscheiden sich im KÖRPERBAU (nach echten Ameisen):
  Königin = größte, gewölbte Flugbrust mit Abschnitten und Flügelnarben, 3 Punktaugen, große Augen, großer Hinterleib.
  Soldatin = groß, riesiger eckiger Kopf, Säbel-Kiefer, normale schmale Brust.
  Arbeiterin = klein, schlank, kleiner Kopf, kleine Augen, schmale Brust. Pflegerin = noch kleiner.
  Männchen = kleiner Kopf, sehr große Augen, Flugbrust mit Flügeln, schlanker Hinterleib.
  Junge Königin = wie Königin, mit Flügeln.
- Seitenansicht: Beine KURZ, Körper nah am Boden (nicht hochbeinig), kleine Schritte.
- Laufen: deutlicher Dreifuß-Gang (je 3 Beine heben sich, schwingen nach vorne, setzen auf; die anderen
  3 schieben), Knie knicken, Füße heben sich sichtbar, Körper wippt leicht, Fühler tasten.
- Graben: Ameisen beißen nur Sand ab, der an einen offenen Gang grenzt und in ihrer Reichweite liegt
  (Krümel für Krümel, nie aus dem Nichts). Ameisen ohne Halt fallen herunter.
- Futter: Pflanzen an der Oberfläche (Blätter, Blüten, Samen) → Vorratskammer → Königin und Larven.
  Die Königin isst ständig; ist sie satt, legt sie Eier. Brut wird in ihre Kammer getragen.
- Beute: tote Insekten (Käfer, Grashüpfer) liegen an der Oberfläche, mehrere Ameisen tragen sie zum
  Eingang, dort wird sie in Stücke zerlegt. Abfall (Reste, Kokonhüllen) kommt in die Abfallkammer
  (abseits) oder, solange es keine gibt, auf den Abfallhaufen draußen. Brut: tagsüber in die obere,
  nachts in die untere Larven-/Puppenkammer.
- Feinde: Spinne (oben, frisst bis zu 3 Ameisen, zieht verletzt ab), rote Räuber (stehlen Brut).
  Ameisen wehren sich, Soldatinnen eilen herbei. Kein Game Over: die Königin ist unverwundbar.
  Tote eigene Ameisen = Abfall, tote Räuber = Futter. Feinde erst ab 40 Ameisen.
- Nutzerwunsch: Seitengänge fast WAAGERECHT nach links/rechts (wie Etagen), schon früh (nicht erst nach der
  Königskammer); der Schacht der Königin hat aber Vorrang. MEHR Gänge (dichtes Netz, auch schräge Abzweige
  von waagerechten Gängen); nicht jeder Gang braucht eine Kammer. Angefangene Kammern haben beim Graben Vorrang.
- Nutzerwunsch (Skizze): Kammern verteilt am ENDE langer Seitengänge (nicht direkt am Hauptschacht).
  Königin liegt still in ihrer eigenen Kammer (dort beginnen keine neuen Gänge), wird gefüttert, legt laufend
  Eier. Futterkammer gut sichtbar (größere Futterstücke) und etwa halb voll; ist der Vorrat unter 40 %,
  legt die Königin keine Eier (Kolonie regelt sich selbst).
- Königskammer auf HALBER Höhe (Schacht 105–125 Pixel tief, PLAN.queenDepth), nicht ganz unten (Nutzer-Skizze).
- Umzug der Königin (derzeit AUS, PLAN.royalMoves = 0, Nutzerwunsch): ab 60/120/… Ameisen graben sie tiefer unten eine neue Königskammer; ist sie fertig,
  holen 4 Arbeiterinnen die Königin ab und begleiten sie hinunter (vorne/hinten). Alte Kammer bekommt neue Aufgabe.
  Baustellen ohne Fortschritt (150 s) werden aufgegeben.
- Nutzerwünsche (Runde 2): Königskammer 1,5× so groß (PLAN.royalSize). Neue Ausgänge mit wachsender Kolonie (1 je 50
  Ameisen, max. 4) dort, wo Futter weit weg vom nächsten Eingang wächst. Sand-Hügel an jedem Eingang, flach und breit,
  wächst mit dem Graben (ca. 1/8 des Aushubs). Steinplatten an den Schichtgrenzen mit wenigen Lücken (Ameisen
  tasten sich entlang). Zeitraffer-Schieber bis 100×. Ameisen laufen bis 2 Pixel von der Wand entfernt (nicht nur an
  der Wand), damit sie Nischen nicht umrunden müssen.
- KAMMERN (Nutzerwunsch, Vorbild-Bild): alle GLEICH GROSS, liegendes Oval 32×16 Pixel (PLAN.room), Königskammer
  46×22 (PLAN.royalRoom); Boden leicht abgeflacht, Rand leicht unregelmäßig. Form in roomBlobs() (world.js), auch im Editor.
  UPDATE 2026-12-04 (Nutzerwunsch „Tunnelsystem ausgeklügelter“): Kammern jetzt etwas VERSCHIEDEN (kammerForm in world.js):
  ±15 %, oben größer, tief unten kleiner, oft 1–2 seitliche Lappen (Pfannkuchen-Kammern wie in echten Nestern).
  Königskammer unverändert. Im Bau-Editor bleibt die Grundform. Gänge: Breite schwankt weich, Schächte breiter,
  Seitengänge schmaler, Abzweige erst breiter, ab und zu kleine Nischen. Boden: Farbflecken (world.fleck aus world.seed),
  Streifen, verzahnte Schichtgrenzen, Wurzeln/Lehmlinsen/Kiesnester/Schneckenhäuser (world.tex 4–9), Steinsorten
  (world.tex bei ROCK = Sorte 0–4). Laufspur (world.traffic). Ameisen: Fühler-Kontakt bei Begegnungen, Schnupper-Pausen,
  Tempo schwankt.
  UPDATE 2 (Sammy mochte die Wurzeln): Dicke Baumwurzeln sind echte Zellen ROOT (=4, world.js): nicht grabbar, Gänge tasten
  sich daran entlang wie an Steinen (blockedAt). Am Eingang (±24) keine dicken Wurzeln. Dazu Wurzelhaare, Pilzfäden (tex 10),
  Laubschicht oben (tex 11), weicher Schatten unter Ameisen (antShadow in render.js, erst ab Zoom 4).
- Gänge etwas breiter (Radius ca. 2,2 statt 1,6). Eier liegen einzeln mit Abstand am Kammerboden.
- Larven bewegen sich: echte Larven können nicht laufen, sie winden/krümmen sich, heben den Kopf
  (betteln um Futter) und rutschen dabei ein Stück. So animieren.
- Vorschau-Bögen werden als HTML im Scratchpad gebaut (Formen-Parameter wie gW, gL, thW, headW, legLen, Farben).
- Dem Nutzer bei Design-Fragen lieber Beispiele zur Auswahl zeigen und Tipps geben.

## Hinlege-Modus (Nutzerentscheidung 2026-12-04)
- Das Spiel bleibt standardmäßig REINES ZUSCHAUEN. Nur wenn man will: Knopf „HINLEGEN“ oder Taste H schaltet den
  Hinlege-Modus ein (`src/hinlegen.js`). Leiste unten: Pflanzen (Blatt/Blume/Gras), Käfer, Heuschrecke, Körner,
  Stein (nur in festen Boden), Spinne, Wegnehmen. Klick = hinlegen, Ziehen = verschieben, Esc/H = aus.
  Die Dinge nutzen die vorhandenen Abläufe (colony.sources, colony.prey, colony.food, ROCK-Zellen, enemies).

## Ausbau-Ziel (Nutzerwunsch)
- OPEN WORLD mit MEHREREN KOLONIEN verschiedener Arten gleichzeitig (Feuerameisen, Honigameisen, Bullet …).
  Nutzer zeichnet Ameisen (Seite UND oben) und Pflanzen selbst in Claude Design als PNG-Einzelbilder.
  ERSTER SCHRITT FERTIG (src/kolonien.js): Welt 800 breit, links Waldameisen, rechts Feuerameisen (WELT_PLAN).
  Jede Kolonie hat ein Gebiet (world.xMin/xMax) – dort ist für sie im Boden „Weltrand“, die Nester wachsen nicht
  ineinander. Der übrige Code kennt weiter nur EINE Kolonie: kolonieWechseln(k) tauscht `colony`, `ants`, `enemies`
  und die Nest-Felder von `world` (NEST_FELDER) aus; fuerJedeKolonie(fn) macht etwas für alle. Max. 1000 Ameisen
  zusammen (maxAnts). Hügel je Art: ARTEN[art].huegel = 'erde' oder Nadeln (world.huegel je Spalte).
  Spielstand v2 (ameisen-sim-v2); ein alter v1-Stand wird übernommen (altes Nest links, Feuerameisen rechts daneben).
  LEBENSRÄUME (2026-12-05, src/lebensraeume.js): Welt 1600 breit, vier Kolonien von nass nach trocken:
  Regenwald (Bullet) – Wald (Waldameise) – Wiese (Feuerameise) – Wüste (Honigameise). ARTEN[art].lebensraum →
  LEBENSRAEUME (Bodenschichten-Farben, Hügel-Farben); world.biom je Spalte; Hintergrund je Lebensraum in sky.js
  (HINTERGRUND_MALER). Taste K springt zur nächsten Kolonie. Max. 1000 Ameisen = 250 pro Kolonie.
  Eigene Bilder für Feuer-, Honig- und Bulletameise in bilder/<Art> (aus Claude Design, siehe QUELLE.txt dort).
  Ältere Spielstände (v1 oder v2 mit 800 Breite) werden übernommen: alter Boden kommt dorthin, wo seine Art wohnt.
  NESTER JE ART (2026-12-05): ARTEN[art].nest überschreibt BASIS_PLAN (world.js, PLAN = Plan der aktiven Kolonie,
  k.plan). Felder: gang (Gangbreite), groesse (× MAX_DUG), ast/astTief/astMaxTiefe/astDichte, kammerChance, stubDichte,
  tiefgang (extra tiefer Schacht), maxTiefe (Boden-Grenze in blockedAt), huegel (Anteil Aushub auf dem Hügel).
  Feuerameise flach + breit + großer Erdhügel, Honigameise tiefer Schacht mit Kammern daran, Bullet wenige große
  Kammern + Urwaldbaum mit Brettwurzeln am Eingang (sky.js). Wüste ohne Baumwurzeln, Wiese wenige (makeRoots).
  Noch offen: Kolonien begegnen/bekämpfen sich nicht.
- Leistung: Taste I zeigt Bilder/s und Rechen-/Zeichenzeit. Laufkarte (walkMap in ants.js) wird nur bei
  markDirty neu berechnet – Boden nie ohne markDirty ändern.
- Leistung (Dez. 2026): Eingebaute Sprites IMMER mit `blit(g, img, x, y, w, h)` (sprites.js) zeichnen, nicht mit
  drawImage – blit nimmt sie aus dem Sprite-Atlas (ImageBitmap, eine Textur statt hunderter Canvas). Nachts
  kommt die Tönung aus einer getönten Atlas-Kopie (`spriteTint`); nur mit eigenen PNGs gibt es noch die
  Extra-Ebene. Ameisen werden mit einem `setTransform` gesetzt (kein save/restore pro Ameise).
  Zeitraffer: höchstens `SIM_BUDGET` (10 ms) Rechnen pro Bild (main.js), sonst läuft er langsamer
  (HUD zeigt „schafft N×“). Kammer-Fragen (`bestRole`, `warmRoom`) sind gemerkt – nach Änderung einer
  Kammer-Aufgabe `roleVersion++` (passiert in assignRole/moveRoyal).

## Arbeitsweise
- In Stufen bauen (siehe START.md). Pro Stufe nur das, was dazugehört.
- Kleine, saubere Commits. Nach jeder Stufe muss das Spiel lauffähig sein.
- Vor dem Commit im Browser prüfen (keine Fehler in der Konsole).
- Kosten im Blick: knapp arbeiten, nicht unnötig viel umbauen.
