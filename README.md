# Waldbrand-Lagebild Neunkirchen-Seelscheid (Prototyp, Version 0.9.16-prototyp)

> **TESTVERSION – nicht für den Einsatz.** **Modellprognose, unvalidiert. Keine Handlungsanweisung. Entscheidung und Verantwortung liegen bei der Einsatzleitung.**

Veröffentlicht (Test) unter <https://sfelske3006-stack.github.io/waldbrand-app/> (GitHub Pages, Unterpfad `/waldbrand-app/`; alle Pfade relativ).

Browser-App für Einsatzleiter bei Vegetations- und Waldbränden: Brandfläche einzeichnen, Wetter laden oder vor Ort eingeben, Ausbreitung für 1/2/4/6 h mit Unsicherheitsband berechnen, einfache Vorschläge für Riegelstellungen und Fahrzeugstandorte, dazu eine Simulation der Löschwasserversorgung (Pufferbecken, Förderstrecke, Pendelverkehr) und Vorschläge für Rückzugsflächen mit Fluchtwegen je Fahrzeug. Wind und Fahrzeugstandorte lassen sich direkt auf der Karte ändern (drehbarer Windpfeil, Fahrzeuge per Drag & Drop). Seit 0.9.0 wird zusätzlich die **Vorgeschichte des Wetters** (30–60 Tage) ausgewertet: Brennstofffeuchte je Stunde, Fire Weather Index (FFMC/DMC/DC/ISI/BUI/FWI) und eine Trockenheitsampel, die in die Prognose eingeht. Die gesamte Rechnung läuft im Browser, ein Server ist nicht nötig.

## Start

```bash
cd waldbrand-app
python3 -m http.server 8080      # oder: npm start
```

Dann im Browser `http://localhost:8080` öffnen. Ein statischer Server ist nötig, weil die Fahrzeugliste per `fetch` geladen wird (über `file://` geht das nicht; dann die Liste in der Ansicht „Fahrzeuge“ importieren).

Tests:

```bash
npm test          # Unit- und Szenariotests: Berechnungskern (model.test.mjs), Ortssuche (search.test.mjs), Wasserversorgung (water.test.mjs), node --test
npm run e2e       # Browser-Test mit Playwright/Chromium; Screenshots in ein Temp-Verzeichnis (Pfad steht in der ersten Zeile), docs/ bleibt unberührt
UPDATE_DOCS=1 npm run e2e   # dasselbe, Screenshots aber nach docs/ und danach auf 256 Farben quantisiert (tools/quantize-docs-png.mjs, braucht Python 3 mit Pillow)
SHOT_DIR=/pfad npm run e2e  # Screenshots in ein selbst gewähltes Verzeichnis
npm run build:vorschau   # Einzeldatei-Vorschau dist/vorschau.html (für die Artifact-Seite)
```

Seit 0.9.4 verändert weder `npm test` noch `npm run e2e` eine versionierte Datei. Der e2e-Lauf
prüft das am Ende selbst (Änderungszeit und Größe aller Dateien aus `git ls-files`, dazu neue
unversionierte Dateien) und schlägt fehl, wenn doch etwas geändert wurde; einzige Ausnahme sind die
Screenshots in `docs/` bei `UPDATE_DOCS=1`. Bis 0.9.3 schrieb jeder Lauf `docs/*.png` als 24-Bit-PNG
neu (4,8 MB → 18 MB), das musste von Hand zurückgesetzt werden.

Stand 0.6.0: 101 Unit-/Szenariotests (78 Modell/Suche + 23 Wasserversorgung) und 108 Browser-Tests, alle bestanden.

`npm run e2e` prüft zusätzlich den Betrieb unter einem Unterpfad (statischer Server unter `/waldbrand-app/` wie GitHub Pages), das Cache-Busting (`?v=<Version>` an allen eigenen Skripten, CSS- und Datendateien) und erzeugt `docs/screenshot-gelaendewind.png`.

**Version und Cache-Busting:** Die Version steht an drei Stellen und wird per Test auf Gleichheit geprüft: `js/params.js` (`PARAMS.version`), `index.html` (`window.WB_VERSION` im kleinen Loader) und `package.json`. Der Loader in `index.html` lädt alle eigenen CSS- und JS-Dateien aus einer zentralen Liste mit `?v=<Version>`; Datendateien (`data/*.json`, `data/dgm25.bin`) lädt die App ebenfalls mit `?v=`. Bei einer neuen Version alle drei Stellen ändern. Neue JS-Dateien in `WB_JS` (index.html) eintragen (Test prüft das).

Geländemodell neu erzeugen (nur nötig bei neuem DGM-Stand oder anderem Gebiet; Ergebnis liegt bereits in `data/`):

```bash
# Voraussetzungen: GDAL-Kommandozeilenwerkzeuge (z. B. apt-get install gdal-bin), Python 3 mit numpy,
# Netzzugang zu www.opengeodata.nrw.de. Rohdaten (~1,2 GB, 483 Kacheln) NICHT ins Projekt legen.
python3 tools/build-dgm.py --raw-dir /tmp/dgm_raw            # lädt, mittelt, schreibt data/dgm25.bin + .json
python3 tools/build-dgm.py --raw-dir /tmp/dgm_raw --stream   # bei wenig Plattenplatz: Kachel für Kachel, Rohdaten sofort löschen
python3 tools/build-dgm.py --raw-dir /tmp/dgm_raw --keep-raw # 1-m-Kacheln als Cache behalten
```

Weitere Werkzeuge (Rohdaten nicht ins Projekt legen): `tools/build-gemeindeteile.py --gpkg <ALKIS-GeoPackage Rhein-Sieg-Kreis>` erzeugt `data/gemeindeteile.json` (Gemarkungen, ca. 50 KB); `tools/merge-fahrzeuge-rsk.py <fahrzeuge_rsk.json>` führt die Kreis-Fahrzeugrecherche mit `data/fahrzeuge.json` zusammen.

Das Skript liest die Gemeindegrenze aus den amtlichen Verwaltungsgrenzen (DVG1), legt 5 km Puffer an, lädt nur die nötigen 1-km-Kacheln, mittelt mit `gdalbuildvrt` + `gdalwarp -r average` auf ca. 25 m (EPSG:4326) und prüft den Höhenbereich. Danach `npm test` ausführen (Test „Mitgeliefertes DGM“).

Google Maps (optional): In `config.js` `googleMapsApiKey` eintragen. Erst dann erscheint im Ebenen-Menü „Google Luftbild (nur Anzeige)“. Ohne Key gibt es keinen Umschalter. Google-Bilder werden nie ausgewertet; die Analyse nutzt nur offene Daten.

## Bedienung (Kurzfassung)

1. Beim Start die Modellgrenzen bestätigen (einmal je Sitzung, wird protokolliert).
   **Suchfeld oben links** in der Werkzeugleiste: Ortsteil, Straße, Adresse mit Hausnummer, Rettungspunkt-Nummer oder Koordinate eingeben (siehe Abschnitt „Suche“).
2. **Brandfläche zeichnen**: Eckpunkte antippen, „Fläche fertig“. Punkte bleiben verschiebbar. Alternativ **Zündpunkt + Radius**. Zum Anfahren eines Orts die **Ortssuche** über der Karte nutzen.
3. **Wetter laden** (Open-Meteo) oder **Beispieldaten** (deutlich als fiktiv markiert). Unter „Werte vor Ort überschreiben“ alle Werte manuell setzen; überschriebene Werte sind mit * markiert.
   **Trockenheit / Vorgeschichte des Wetters (Abschnitt 2b, neu in 0.9.0)**: „Vorgeschichte laden“ holt 30–60 Tage Stundenwerte (Vorgabe 60, einstellbar) über einen zweiten Open-Meteo-Abruf und zeigt Trockenheitsampel, FWI-Einstufung, Zahl der ausgewerteten Vortage, Zeitstempel und Datenalter, ein Diagramm (Niederschlag je Tag, Brennstofffeuchte 1 h/10 h/100 h, letzte 7 Tage hervorgehoben) sowie unter „Kennzahlen und Rechenweg“ alle Zwischengrößen. Ohne Netz oder ohne Vorgeschichte wird **nichts erfunden**: die Feuchte bleibt bei der bisherigen Herleitung, das Unsicherheitsband wird verbreitert und der Rückfall steht im Ergebnis, im Protokoll und im Export. Siehe Abschnitt „Trockenheit und Vorgeschichte des Wetters“.
4. Optional **OSM-Daten laden** (Brennstoff, Wege, Gewässer, Gebäude, Hydranten). Ohne OSM wird mit einem wählbaren Ersatz-Brennstoff ohne Barrieren gerechnet; das wird im Ergebnis angezeigt. Das **Geländemodell** (DGM, offline) wird beim Start automatisch geladen; Status im Abschnitt „Gelände & Brennstoff“. „Geländeschummerung anzeigen“ blendet eine offline berechnete Schummerung ein; im Ebenen-Menü gibt es zusätzlich die amtliche WMS-Schummerung (online).
5. **Prognose berechnen**: je Horizont „wahrscheinlich“ (halbtransparente Fläche, durchgezogener Rand) und „möglich“ (Schraffur, gestrichelter Rand), dünne schwarze Linie = Referenzlauf, Beschriftung „1 h … 6 h“. **Darstellung umschaltbar in der Legende**: „Konturen“ (Standard; Isochronen aus dem 25-m-Raster per Marching Squares, Chaikin-Glättung, Hinweis zur Flächenabweichung) oder „Raster 25 m“ (ungeglättete Zellen, Umrisse entlang der Zellränder, für Fachleute). Die Wahl wird auf dem Gerät gespeichert. Kennzahlen beruhen immer auf dem Raster.
6. **Einsatzvorschläge**: Riegellinien (R1…R3) nur, wenn sie zum Zeitpunkt der frühesten Einsatzbereitschaft eines Löschfahrzeugs (siehe „Bereitschaft“ unten) zuzüglich 30 min Mindest-Wirkzeit (am 29.11.2026 vom Auftraggeber ausdrücklich unverändert bestätigt) vollständig außerhalb der „möglich“-Zone liegen, quer zur Hauptausbreitungsrichtung und vor der Front; diese Grenze ist als lila gepunktete Linie eingezeichnet. Sonst Meldung „Keine geeignete Riegelstellung gefunden“ mit Grund. Löschfahrzeuge mit Wasser werden nach Linienlänge (100 m je Fahrzeug, **Festlegung des Auftraggebers vom 29.11.2026**; überholt: 300 m, Annahme bis 0.9.0), Objektschutz an bedrohter Bebauung und Wasserversorgung/Pendelverkehr verteilt. **Ab 0.4.2** werden übrige wasserführende Fahrzeuge nicht mehr pauschal geparkt: Sind Fahrzeuge für die vorderste Linie zu spät einsatzbereit, wird für die zweite Bereitschaftsstufe (z. B. 40 statt 25 min) eine **Auffanglinie** gesucht; danach **verstärken** rechtzeitig bereite Fahrzeuge eine Linie bis zur Grundbesetzung (Linienlänge ÷ 100 m, höchstens 12 Fahrzeuge je Linie – abgeleitet aus der Festlegung vom 29.11.2026, damit 12 × 100 m = 1.200 m wie bisher 4 × 300 m; überholt: max. 4 bis 0.9.0) und bis zu zwei Fahrzeuge übernehmen die **Flankensicherung** (Annahme, siehe docs/assumptions.md). **Ab 0.9.3** gilt zusätzlich: Kommt keine zweite Linie zustande, verstärken die für die erste Linie zu späten Fahrzeuge als **„Nachrücker“** deren freie Abschnitte, solange die Zellprüfung den Abschnitt zu ihrem Eintreffzeitpunkt freigibt (Festlegung des Auftraggebers vom 05.12.2026). Erst dann stehen Fahrzeuge im **Bereitstellungsraum** (ein Marker mit Liste) – jedes mit konkreter Begründung, warum es dort steht. Fahrzeuge ohne Löschwasser (ELW, MTF, DLK, GW-G) nie im Löscheinsatz. Fahrzeuge auf der Karte verschieben (wird geprüft und markiert), Vorschläge sperren oder verwerfen, „Vorschläge neu berechnen“ zeigt den Unterschied.
   **Bereitschaft je Fahrzeug (ab 0.4.0)**: Fahrzeuge der FF Neunkirchen-Seelscheid nach **Vorgabe Auftraggeber (22.11.2026)**: Einsatzort im eigenen Gemeindeteil 25 min, im anderen 40 min von Alarm bis löschbereit (inkl. Ausrücken, Anfahrt, Aufbau). Gemeindeteil automatisch aus der ALKIS-Gemarkung (teils Annahme, siehe unten) oder manuell („Einsatzort im Gemeindeteil“). Fahrzeuge anderer Kommunen: Anfahrt **geschätzt** = Luftlinie Wache→Einsatzstelle × 1,4 ÷ 50 km/h (je Klasse) + 7 min Ausrücken, plus 20 min Aufbau (**Festlegung des Auftraggebers vom 29.11.2026**; überholt: 45 min, Annahme bis 0.9.0); die Anfahrt bleibt Annahme, **kein Routing**. Fahrzeuge werden nach Bereitschaft eingeplant; wer für einen Riegelabschnitt zu spät käme, wird als „zu spät für Riegel X“ gekennzeichnet. Ohne Wachenkoordinate: nicht eingeplant (Hinweis). Option „nur Fahrzeuge bis X min Anfahrt einplanen“ (Standard 45 min).
   **Pflichtfahrzeuge** (Vorgabe Auftraggeber): HLF 20, LF 20 und LF KatS des LZ Seelscheid werden bei jedem Einsatz vorrangig eingebunden (unabhängig von der Anfahrtsgrenze, Sicherheitsregeln gelten weiter); ohne sichere Aufgabe „Pflichtfahrzeug – bereitgestellt“ im Bereitstellungsraum mit Begründung. Häkchen „Pflicht“ je Fahrzeug in der Fahrzeugliste.
   **Grundschutz** (Vorgabe Auftraggeber): je ein wasserführendes Fahrzeug aus einer Nachbarkommune an den Gerätehäusern Neunkirchen und Seelscheid (bevorzugt HLF/LF, dann TLF/MLF/TSF-W, kürzeste geschätzte Anfahrt zum Gerätehaus; Annahme), manuell tauschbar, auf der Karte („GS“), in Liste, Protokoll und Export. **Ab 0.4.2** wird der Grundschutz direkt nach den Einsatzaufgaben und VOR Verstärkung, Flanke und Bereitstellungsraum vergeben; ein Grundschutzfahrzeug steht am Gerätehaus und nie im Bereitstellungsraum.
   **Geländewind** (Abschnitt 3, Schalter „Geländewind: an/aus“): lokaler Wind und Feuchte je Zelle aus dem DGM, Ebene „Geländewind“ mit Pfeilen (alle 250 m, Farbe = Faktor lokal/synoptisch). Aus = einheitlicher Wind im ganzen Rechengebiet (Prüfsummentest).
7. **Rückzugsflächen und Fluchtwege (Abschnitt 6 im Reiter „Lage“, neu in 0.7.0)**: Nach jeder Prognose werden aus Landnutzung (OSM) und Gelände Flächen ohne Brandlast vorgeschlagen (Gewässer, abgebrannte Fläche, Steinbruch, Parkplatz, Sportfläche, Hoffläche, Acker, Grünland), je Fläche mit Soll-Radius, Status (geeignet / bedingt geeignet / ungeeignet) und Begründung, dazu je eingesetztem Fahrzeug ein Fluchtweg (Fahrzeug und zu Fuß) mit geschätzter Zeit. Ist die Fluchtzeit plus Sicherheitspuffer größer als die Zeit, bis die „möglich“-Front den Standort erreichen kann, erscheint eine Warnung an der Fahrzeugkarte, auf der Karte und im Protokoll. **Seit 0.9.12** wird auch der Weg selbst gegen die „möglich“-Front geprüft: Ist der schnellste Weg gesperrt, sucht die App einen Umweg; gibt es keinen, zeigt sie keine Linie und meldet „kritisch“. **Seit 0.9.15** schlägt sie Standorte bevorzugt dort vor, wo ein Fahrweg offen bleibt. Jede Fläche lässt sich verwerfen (bleibt über Neuberechnungen erhalten, wird protokolliert, die Vorschläge werden danach neu berechnet). **Ohne OSM-Daten wird nichts erfunden**: dann bleibt nur die abgebrannte Fläche und ein Hinweis. Details und Quellenlage: Abschnitt „Rückzugsflächen und Fluchtwege“.
8. **Wasserversorgung (Reiter „Wasser“, neu in 0.6.0)**: Aus den Fahrzeugvorschlägen (Riegel, Auffanglinie, Flanke, Objektschutz), den Entnahmestellen, dem Wegenetz und dem Gelände wird eine **Simulation** der Löschwasserversorgung über 6 h gerechnet: Pufferbecken (Faltbehälter 5.000 l), Förderstrecken bis 600 m Schlauchweg, sonst Pendelverkehr. Zeitregler mit Abspielen (1× / 10× / 60×) bewegt Fahrzeuge und Füllstände, je Becken ein Diagramm (Füllstand, Zufluss, Verbrauch). Becken lassen sich auf der Karte verschieben, hinzufügen und löschen – es wird jedes Mal neu gerechnet. Details: Abschnitt „Wasserversorgung“.
9. **Windpfeil unten links auf der Karte (neu in 0.8.0)**: Richtung durch Ziehen am Pfeilkopf (Maus, Finger, Stift), Stärke am eigenen großen Regler, Feinmodus 1° / 0,5 km/h, Tastatur am fokussierten Pfeil (Pfeiltasten, Umschalt = fein, Bild auf/ab = 45°, Pos1/Ende, `0` = echtes Wetter). Jede Änderung ist **als manuelle Überschreibung gekennzeichnet** (rote Marke am Pfeil, „*“ in der Wettertabelle, Vermerk in Protokoll und Export) und löst nach ca. 300 ms eine **neue Prognose** mit Fortschrittsanzeige und Abbruch aus; „Zurück auf echtes Wetter“ nimmt alles zurück. Über „Zeitplan …“ lassen sich Stützstellen setzen (ab Uhrzeit Richtung/Stärke, dazwischen interpoliert).
10. **Fahrzeuge per Drag & Drop (neu in 0.8.0)**: Im Reiter „Fahrzeuge“ am Griff `⠿` ein Fahrzeug auf die Karte ziehen. Während des Ziehens zeigen Hilfslinien Abstand zur Front, nächste Riegelstellung und nächste Entnahmestelle mit Zahlen. Beim Ablegen wird der Standort mit derselben Prüfung wie die Vorschläge geprüft (`Suggest.checkPosition`), das Fahrzeug einer Riegellinie zugeordnet und die Linie **nur dann** verlängert oder verschoben, wenn sie dabei sicher bleibt – sonst bleibt sie unverändert, mit Begründung. Von Hand gesetzte Fahrzeuge sind gesperrt und werden von „Vorschläge neu berechnen“ nicht umgesetzt; Entfernen und Rückgängig stehen unter den Einsatzvorschlägen.
11. **Szenario B** (z. B. „Wind aus 270°“) neben A vergleichen; der Vergleich zeigt zusätzlich eine Kennzahlentabelle mit Differenzen und kann **A und B gleichzeitig** zeichnen (durchgezogen/gestrichelt, ohne Farbe unterscheidbar).
12. **Protokoll**: lokale Hash-Kette (SHA-256), Export als JSON und GeoJSON.
13. **Drucken / PDF** (Reiter „Protokoll“, auch Strg+P): Blatt 1 zeigt den eingestellten Kartenausschnitt mit Legende, dahinter folgt eine Einsatzübersicht mit Uhrzeiten, danach alle Abschnitte. Vorher die Karte so einstellen, wie sie gedruckt werden soll.

## Änderungen in Version 0.9.16

Auftrag vom **25.12.2026** („Knöpfe freilegen“): Windfeld, Hinweise, Legende und Ebenenschalter liegen **nicht mehr auf den
Werkzeugknöpfen**. Messwerte und Annahmen: [docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.16“.

- **Gemessen in 56 Fenstergrößen**, nach einer Prognose: Bisher war in 55 davon mindestens ein Bedienelement ganz oder teilweise
  verdeckt, jetzt noch in 2 (iPhone SE hoch und quer). Bei 1280 × 720 war „Werkzeuge“ gar nicht zu treffen, bei 1920 × 950
  „Brandfläche zeichnen“.
- **Windfeld und Legende enden unter der Werkzeugleiste.** Die App misst den Platz, statt mit festen Maßen zu rechnen. Bei niedrigen
  Fenstern ist das offene Windfeld etwas kürzer (1280 × 720: 382 statt 430 px) und rollt in sich.
- **Der Hinweis „Die Lage setzt sich außerhalb des Kartenausschnitts fort“** hängt unter der Leiste statt auf den Knöpfen.
- **Die Anleitung beim Zeichnen** steht jetzt ebenfalls dort. Bisher lag sie unten links unter Zoom und Maßstab. Neu ist der Satz,
  wie man abbricht. Zündpunkt und Entnahmestelle sperren das Einklappen der Leiste jetzt genauso wie das Zeichnen.
- **Neuberechnung nach dem Drehen am Windpfeil:** Fortschritt und „Abbrechen“ stehen jetzt neben dem Windfeld statt darin. Das Feld
  behält seine Höhe. Bisher war „Abbrechen“ im offenen Feld auf den meisten Bildschirmen aus dem Bild gerollt. „manuell überschrieben“
  ist in allen gemessenen Größen ganz zu sehen, ein Tippen darauf klappt das Feld auf oder zu.
- **Handy und schmale Fenster:** Beim Zeichnen, beim Zündpunkt und bei der Entnahmestelle zeigt die Leiste nur die Knöpfe, die
  dafür gebraucht werden. Danach sind alle wieder da. Im Querformat hat die Leiste meist zwei statt drei Zeilen.
- **Dabei behoben:** Mit weiteren Ebenen, etwa den Rettungspunkten, wird die Quellenangabe mehrzeilig. Sie lag dann auf den
  Zoomknöpfen (auch am PC) und auf dem Handy auf der Legende. Außerdem war der gewählte Werkzeugknopf nachts kaum lesbar.
- **Unverändert:** Wer das Windfeld auf dem Handy von Hand öffnet, verdeckt damit einen Teil der Knöpfe, bis er es wieder schließt.
- Nicht auf echten Geräten geprüft.

## Änderungen in Version 0.9.15

Festlegung vom **24.12.2026**: Fahrzeugstandorte und Bereitstellungsraum liegen **bevorzugt dort, wo ein Fahrweg zu einer
Rückzugsfläche offen bleibt**. Messwerte und Annahmen: [docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.15“.

- **Bisher** warnte die App nur. Der Grund war auf der echten Karte fast immer derselbe: Das Feuer konnte den Fahrweg abschneiden,
  bevor das Fahrzeug einsatzbereit ist. Dass ein Fahrweg ganz fehlt, kam kaum vor.
- **Jetzt** gehen unter den sicheren Plätzen im bisherigen Suchradius die mit offenem Fahrweg vor. Gibt es keinen, bleibt der
  bisherige Platz mit Warnung. Kein Fahrzeug verliert dadurch seine Aufgabe, die Sicherheitsregeln sind unverändert.
- **240 Lagen auf der echten Karte, 5.482 Standorte:** „kritisch“ **56 → 2**, „knapp“ **23 → 12**.
- **Preis:** 57 Einsatzfahrzeuge werden dafür versetzt, im Median um 290 m, höchstens um 605 m. Liegt der eigene Linienabschnitt
  danach mehr als 300 m entfernt, steht „Schlauchbedarf prüfen“ dabei.
- Die Zeile **„Fahrweg:“** an der Fahrzeugkarte nennt Versatz und Grund. Beides steht auch im Protokoll.
- **„Fläche verwerfen“ und „aufnehmen“ rechnen die Vorschläge jetzt selbst neu**, weil die Standorte davon abhängen. Gesperrte und
  von Hand gesetzte Fahrzeuge bleiben stehen.
- Ohne OSM-Daten ändert sich nichts. Riegellinien werden nicht nach dem Fahrweg ausgesucht.

## Änderungen in Version 0.9.14

Festlegung vom **24.12.2026**: Führt nur ein **Fußweg** zur Rückzugsfläche, gilt der Standort als **„knapp“**.

- Bisher war er „ok“, wenn die Zeit reichte. Das Fahrzeug müsste dort aber stehen bleiben.
- Die Warnung steht gelb an der Fahrzeugkarte, als △ am Marker, im Abschnitt Rückzug, im Ausdruck und im Protokoll.
- „Kritisch“ bleibt „kritisch“. Steht das Fahrzeug schon in der Rückzugsfläche, bleibt der Standort „ok“.
- **Folge:** mehr gelbe Hinweise, wo Wege fehlen. In künstlichen Testlagen mit dünnem Wegenetz wechseln 126 von 280 Standorten von
  „ok“ auf „knapp“, auf der echten Karte sind es 5 von 5.482. (Richtigstellung vom 24.12.2026: Hier standen 252 von 560, dabei
  waren gleiche Lagen doppelt gezählt.)
- Fehlt ein Weg in den OSM-Daten, obwohl es ihn gibt, warnt die App ebenfalls. Vor Ort prüfen.
- **Dabei behoben:** Die Seitenleiste lief bei den Einsatzvorschlägen seitlich über, weil das Auswahlfeld „Fahrzeug tauschen“ so
  breit war wie sein längster Eintrag. Und „(geschätzt)“ stand bei manchen Anfahrten doppelt.

## Änderungen in Version 0.9.13

Auftrag vom **24.12.2026** (Fahrzeugstandorte auf Straßen korrigieren). Messwerte und Annahmen:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.13“.

**Standorte auf Straßen werden gegen das Feuer daneben geprüft**

- **Fehler bis 0.9.12:** Die App las beim Vorschlagen nur die eigene Rasterzelle. Befestigte Straßen brennen im Modell nicht und
  galten deshalb immer als sicher, auch mit Feuer direkt daneben.
- **Jetzt** zählt Feuer in einer Nachbarzelle (25 m) als Feuer am Standort. Das gilt für Vorschläge, Bereitstellungsraum,
  Ankunftszeit an Linien, gezogene Fahrzeuge und Becken, wie seit 0.9.12 für Fluchtwege.
- 32 Testlagen: Fahrzeuge mit zu frühem Feuer nebenan **8 → 0**, zu früh gefährdeter Bereitstellungsraum **8 → 0**.
- **Folge:** Wo es keinen sicheren Platz gibt, bleibt die Stelle leer. In den Testlagen haben 175 statt 179 Fahrzeuge eine Aufgabe.
  (Richtigstellung vom 24.12.2026: Hier standen die doppelten Zahlen aus 64 Lagen, je zwei davon waren gleich.)

**Neue Prognose, neue Prüfung**

- **Fehler bis 0.9.12:** Gesperrte, verschobene und von Hand gesetzte Fahrzeuge sowie gesperrte Linien behielten nach einer neuen
  Prognose ihr altes Prüfergebnis. Drehte der Wind, stand dort weiter „Sicherheitsannahmen erfüllt“.
- **Jetzt** werden sie bei jeder Rechnung neu geprüft. Ist ein Standort nicht mehr sicher, steht das als „ACHTUNG“ über den
  Vorschlägen, an der Fahrzeugkarte, am Kartenmarker, im Hover-Fenster, im Protokoll und im GeoJSON.
- **Verschoben oder entfernt wird nichts**, das entscheidet die Einsatzleitung. Eine ungültig gewordene gesperrte Linie bekommt
  aber keine Fahrzeuge mehr zugeteilt.
- Ohne Prognose steht an von Hand gesetzten Fahrzeugen „nicht geprüft“.

**Dabei gefundene Fehler, behoben**

- Ein von Hand gesetztes Fahrzeug blieb nach dem Weiterziehen oder Entfernen am alten Ort in den Vorschlägen stehen.
- Aufgaben nannten nach einer Neuberechnung unter Umständen die falsche Linie („R2“) oder eine interne Kennung.
- Zog man eine Linie über ein Fahrzeug zurecht, blieben Ankunftszeit und Vorlauf der alten Lage stehen.

## Änderungen in Version 0.9.12

Auftrag vom **24.12.2026** (Fluchtwege und Ausdruck korrigieren). Messwerte und Annahmen:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.12“.

**Fluchtwege führen nicht mehr durch das Feuer**

- **Fehler bis 0.9.11:** Geprüft wurde nur, wann das Feuer den Standort erreicht, nicht der Weg. In vier Testlagen führten
  **51 von 79** als „ok“ gezeigten Wegen durch brennende Zellen, oft quer durch die Front auf die abgebrannte Fläche.
- **Jetzt** wird jede Zelle des Wegs gegen die „möglich“-Front geprüft, mit 15 min Puffer. Ist der schnellste Weg gesperrt,
  sucht die App einen Umweg und nennt den Grund. Gibt es keinen, zeigt sie keine Linie und meldet „kritisch“.
  Dieselben Testlagen: **0 von 60** Wegen durch das Feuer.
- **Die Einsatzbereitschaft zählt mit:** Müsste ein Fahrzeug abrücken, bevor es überhaupt löschbereit ist, ist der Standort
  kritisch. Bleiben danach weniger als 10 min, ist er knapp.
- Kommt nur noch die Mannschaft zu Fuß heraus, das Fahrzeug aber nicht, ist der Standort ebenfalls kritisch.
- **Ohne OSM-Daten sind jetzt in der Regel alle Standorte kritisch.** Die App kennt dann nur die abgebrannte Fläche, und der
  Weg dorthin führt durch die Front. Abhilfe: OSM-Daten laden oder den Rückzug vor Ort festlegen.
- Gleichlautende Warnungen stehen zusammengefasst mit allen betroffenen Standorten.
- Protokoll und GeoJSON nennen zusätzlich, ab wann der Weg gesperrt ist und wann das Fahrzeug einsatzbereit ist.

**Der Ausdruck zeigt die ganze Lage**

- **Fehler bis 0.9.11:** „Drucken / PDF“ lieferte genau **eine** Seite. Vorschläge, Fahrzeuge, Rückzug, Wasser und Protokoll
  fehlten ohne Hinweis, die Legende auch.
- **Jetzt:** Blatt 1 mit Karte und Legende. Dahinter eine **Einsatzübersicht**: je Fahrzeug Aufgabe, Uhrzeit der
  Löschbereitschaft, Tank und Pumpe, Rückzug mit Uhrzeit des spätesten Aufbruchs. Danach alle Abschnitte. Eine volle Testlage
  mit 20 Fahrzeugen und 8 Becken ergibt 17 Seiten.
- Auf jeder Seite stehen „TESTVERSION – nicht für den Einsatz“, Druckzeit, Prognosezeit und Seitenzahl.
- Gedruckt wird der **eingestellte Kartenausschnitt**; reicht die Lage darüber hinaus, steht das unter der Karte. Auch im
  Nachtmodus wird schwarz auf weiß gedruckt.
- Am Ende steht, was nicht gedruckt wird, zum Beispiel nicht eingeplante Fahrzeuge und Quellenkapitel.
- Jeder Ausdruck wird im Protokoll vermerkt (`ausdruck`).

**Dabei gefundene Fehler, behoben**

- Nach „Fläche verwerfen“ blieb in der Fahrzeugbegründung der alte Rückzugstext stehen, auch wenn der Standort inzwischen
  kritisch war.
- Verschobene Fahrzeuge der eigenen Löschzüge wurden mit geschätzter Anfahrt geprüft statt mit der Vorgabe 25/40 min.
- Der Knopf „verwerfen“ ragte auf dem Handy bis zu 68 px aus der Seitenleiste.
- Das Hover-Fenster großer Fahrzeuggruppen schnitt unten ohne Hinweis ab (Testlage: am PC 1 von 21, am Handy im Querformat
  7 von 21). Die Rückzugswarnung steht dort jetzt oben und nur einmal. Zu lange Texte werden kleiner gesetzt und erst danach
  mit Hinweis gekürzt.
- Zeiten wie „1 h 60 min“ durch falsches Runden.

## Änderungen in Version 0.9.11

Festlegung des Auftraggebers vom **24.12.2026** („Auf Tablet einklappen“). Messwerte:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.11“.

- **Das Windfeld startet auch auf dem Tablet eingeklappt**, die Legende bleibt dort offen. Bisher verdeckte das offene Feld
  beim Start meist zwei Werkzeugknöpfe, zum Beispiel „Brandfläche zeichnen“ oder „Entnahmestelle setzen“.
- Als Tablet gilt jedes Gerät mit Fingerbedienung und jedes Fenster bis 1200 px Breite. Damit starten auch **schmale
  Fenster am PC** mit eingeklapptem Windfeld. Breitere Fenster mit Maus starten wie bisher ausgeklappt.
- Eine eigene Wahl bleibt auf dem Gerät gespeichert und geht vor.
- **Behoben:** Bei 768 × 1024 ragte das ausgeklappte Windfeld aus der Karte und ließ sich nicht mehr schließen. Der
  Klappknopf bleibt jetzt überall stehen, wenn man im Feld rollt.

## Änderungen in Version 0.9.10

Festlegung des Auftraggebers vom **24.12.2026** („Auf Handy einklappen“). Messwerte:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.10“.

**Windfeld und Legende starten auf dem Handy eingeklappt**

- Gilt für Bildschirme bis 520 px Breite oder Höhe, also Hoch- und Querformat. Tablet und Desktop starten wie bisher
  ausgeklappt.
- Wer ein Feld selbst auf- oder zuklappt, behält diese Wahl auf dem Gerät. Drehen des Geräts ändert nichts,
  die Voreinstellung wird nur beim Laden bestimmt.
- Pfeil, Richtung, Stärke und „manuell überschrieben“ bleiben sichtbar, Drehen geht auch eingeklappt.
- Freie Kartenfläche beim Start (390 × 780): **48 statt 17 %**.

**Dabei gefundene Fehler auf dem Handy, behoben**

- Das ausgeklappte Windfeld ragte oben aus der Karte, sein Klappknopf war nicht erreichbar.
- Eingeklappt war das Windfeld im Querformat höher als die Karte. Es ist jetzt flach: Pfeil links, Text rechts.
- Der Knopf „Werkzeuge“ war verdeckt: im Hochformat durch den Ebenenschalter, im Querformat durch das Windfeld.
- Das Löschkreuz der Suche lag im Querformat und auf dem Tablet im Hochformat unter dem Ebenenschalter.
- Nach dem Löschen der Suche blieb „… Treffer“ stehen und verdeckte Werkzeugknöpfe (auf allen Geräten).

## Änderungen in Version 0.9.9

Festlegung des Auftraggebers vom **24.12.2026** („Automatisch neu rechnen“).

**Fahrzeugvorschläge rechnen nach einer Änderung an Entnahmestellen selbst neu**

- **Auslöser:** Entnahmestelle von Hand gesetzt, Art geändert, verifiziert oder nicht mehr verifiziert, gelöscht. Beim
  Setzen rechnet die App erst, wenn der Dialog zur Art geschlossen ist.
- **Rechenweg:** derselbe wie beim Knopf „Vorschläge neu berechnen“. Gesperrte, verschobene und verworfene Elemente
  bleiben, wie sie sind.
- **Fahrzeuge können sich dabei verschieben, auch viele auf einmal.** In der Testlage änderte das Löschen einer von zwei
  Entnahmestellen 12 Elemente. Was stehen bleiben soll, vorher sperren.
- **Meldung auf der Karte:** „Vorschläge neu berechnet: … neu, … entfallen, … geändert“, 10 s lang oder bis zum Antippen. Der Reiter
  „Lage“ und das Protokoll (`vorschlaege_neu`, Feld `automatisch_wegen`) nennen den Anlass.
- **Pufferbecken:** Von Hand gesetzte Becken werden dabei zurückgesetzt. Das war auch bisher so, aber ohne Hinweis. Jetzt
  steht es in der Meldung.
- Ohne Prognose gibt es keine Vorschläge; dann rechnet die App nichts neu.
- Neu geladene OSM-Daten lösen keine Neuberechnung aus. Dafür ist wie bisher „Prognose berechnen“ nötig.

## Änderungen in Version 0.9.8

Auftrag vom **24.12.2026** („Typauswahl einbauen“). Messwerte: [docs/assumptions.md](docs/assumptions.md),
Abschnitt „Neu in 0.9.8“.

**Art der Entnahmestelle wählen**

- **Fehler bis 0.9.7:** Eine von Hand gesetzte Entnahmestelle hatte keine Art. Auch eine Saugstelle rechnete
  wie ein Hydrant mit 800 l/min, mit einem Fahrzeug gleichzeitig und ohne Pumpe.
- Nach dem Antippen der Karte fragt ein Dialog nach der Art: Hydrant, Saugstelle, Fluss, Bach, See oder Teich,
  Löschwasserteich, Löschwasserbehälter oder Unbekannt. Nichts ist vorausgewählt.
- **Freiwillige Angabe:** Ergiebigkeit in l/min beim Hydranten, Volumen in m³ bei Löschwasserteich und
  -behälter. Nur ganze Zahlen ohne Punkt und Komma. Ohne Angabe gelten die bisherigen Annahmen (800 l/min, 100 m³).
- **Nachträglich ändern:** Punkt antippen, „Art wählen“ oder „Art ändern“. Das gilt auch für Punkte, die vor 0.9.8
  gesetzt wurden.
- Ohne Art rechnet die App wie bisher. Der Reiter „Wasser“ warnt dann.
- Die Auswahl wird auf dem Gerät gespeichert, steht im Protokoll und geht in den GeoJSON-Export ein.
- **Fehler behoben:** Kartenfenster (Entnahmestelle, Pufferbecken, Förderstrecke, Suchtreffer) lagen unter
  Windfeld, Legende und Werkzeugknöpfen. Ihre Knöpfe waren dort nicht antippbar, auch „Vor Ort verifiziert“ und
  „Löschen“. Solange ein Fenster offen ist, blendet die App diese Felder samt Zoom und Maßstab aus. Suchfeld und
  Quellenangabe bleiben.
- **Grenze:** Eine neue oder geänderte Entnahmestelle rechnet nur die Wasserversorgung neu. Die Fahrzeugvorschläge
  bleiben, bis „Vorschläge neu berechnen“ gedrückt wird. Seit 0.9.9 rechnet die App sie selbst neu.

## Änderungen in Version 0.9.7

Festlegung des Auftraggebers vom **24.12.2026**: strenger Vorrang beim Wasser für die zuerst eingeplanten
Fahrzeuge. Messwerte: [docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.7“.

**A – Strenger Vorrang für die zuerst eingeplanten Fahrzeuge** (`PARAMS.wasser.bedarf.vorrangStreng`)

- **Eigene Becken für Nachrücker:** Hängt ein Nachrücker am Becken eines zuerst eingeplanten Fahrzeugs,
  wechselt er zu einem Becken, an dem nur Nachrücker hängen, wenn eines innerhalb von 400 m liegt. Es
  entsteht kein zusätzliches Becken.
- **Kein eigenes Becken in Reichweite:** Der Nachrücker erhält dort nur Überschuss, evtl. nichts. Der
  Reiter „Wasser“ weist darauf hin und empfiehlt ein eigenes Becken.
- **Tanker wählen das Becken ihrer ersten Ladung erst bei der Ankunft.** Umfahren kostet Fahrzeit. Der
  Platz im Becken wird mit dem Verbrauch bis zur Ankunft gerechnet.
- Wirkung in den 6 Varianten der Messlage 7b mit Nachrückern: Den zuerst eingeplanten Fahrzeugen fehlen
  **94.600–117.100 l statt 154.400–170.500 l** in 6 h (−25 bis −45 %). Das erste läuft nach 64 bis 75 statt
  31 bis 40 min trocken. Den Nachrückern fehlen 48.600–79.400 l mehr.
- **Der Mangel ist damit kleiner, aber nicht weg.** Die Entnahmestellen bleiben der Engpass. Mit zwei
  weiteren Saugstellen fehlen den zuerst eingeplanten Fahrzeugen höchstens 1.300 l.
- Ohne Nachrücker rechnet die App unverändert (Unit-Test).

**B – Fehler behoben: „erstes Leerlaufen“ eines Beckens**

- Seit 0.9.5 zeigte der Reiter „Wasser“ bei zwei oder mehr Becken immer **„kein Becken läuft leer“**, auch wenn
  eines leer lief. Warnung, Kartenhinweis, Protokoll und Export waren ebenso betroffen. Die berechneten Wassermengen
  stimmten.

## Änderungen in Version 0.9.6

Festlegungen des Auftraggebers vom **23.12.2026**: keine Windbegrenzung im Ausbreitungsmodell
(bleibt wie in 0.9.5), „Pendeln zuerst“, danach Wind und Hang vektoriell. Messwerte:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.6“.

**A – Pendeln zuerst: gebrauchte Tankfahrzeuge werden nicht als Nachrücker gebunden**

- Die App rechnet zusätzlich einen Wasserplan ohne Nachrücker. Fahrzeuge, die dort pendeln oder
  pumpen, im Vorschlag aber Nachrücker, Flanke oder Reserve sind, werden freigehalten. Flanke und
  Reserve gehören dazu, weil Nachrücker andere Fahrzeuge dorthin verdrängen.
- Freigehalten wird nur, wenn das erste Becken der zuerst eingeplanten Fahrzeuge dadurch mindestens
  1 min früher bereit ist (`pendelMinGewinnMin`, Annahme). Fehlt ihnen dann insgesamt mehr Wasser
  **und** läuft das erste früher trocken, bleibt der Vorschlag unverändert.
- Einsatzaufgaben, Pflichtfahrzeuge und Grundschutz bleiben unberührt (Unit-Test).
- Anzeige: Hinweis unter den Einsatzvorschlägen mit Fahrzeugen und Vorher-Nachher-Werten; Protokoll
  (`vorschlaege`, Feld `pendeln_zuerst`) auch dann, wenn die Regel nicht greift, mit Grund.
  Abschalten: `PARAMS.suggestions.pendelVorNachruecker: false`.
- Wirkung in 11 Varianten der Messlage 7b (Endstand 0.9.6): In 6 gibt es Nachrücker, dort greift die
  Regel. Das Becken ist nach 23,7 statt 27,0 min bereit, das erste Fahrzeug läuft 3 bis 12 min später
  trocken. Die Fehlmenge ändert sich um −14 bis +5 %. **Der Wassermangel mit Nachrückern ist damit
  nicht behoben.** Ursache (gemessen am 24.12.2026, Abhilfe in 0.9.7): Die Entnahmestellen sind
  ausgelastet, und die Nachrücker nehmen einen Teil der begrenzten Menge; siehe
  [docs/assumptions.md](docs/assumptions.md), „Neu in 0.9.6“, Teil C.

**B – Wind und Hang als Vektor; Fehler in der Ellipsenform behoben**

- **Fehler seit der ersten Version:** Das Längen-Breiten-Verhältnis (Anderson 1983) wurde mit den
  Koeffizienten für m/s gerechnet, der Wind aber in mi/h eingesetzt. Die Ellipse war viel zu schmal
  (5 mi/h in Flammenhöhe: 3,2 : 1 statt 1,6 : 1). **Die Prognosen bis 0.9.5 haben die Ausbreitung an
  Flanken und Rücken unterschätzt.** Die Kopfrate war richtig.
- Wirkung, Referenzlauf nach 2 h mit Geländemodell: Grünland bei 18 km/h **253 → 595 ha**, seitlich
  613 → 1.213 m; Laubwald bei 30 km/h 5,6 → 9,1 ha; Nadelwald bei 12 km/h 2,6 → 3,7 ha.
- Folge für die Vorschläge: Bei schneller Ausbreitung auf Gras kommen mehr Fahrzeuge zu spät, und
  Riegellinien werden länger oder liegen weiter weg.
- Wind und Hang wirken jetzt je Zelle als Vektorsumme wie bei behave. Kopfrate, Richtung, Ellipse und
  Rate in beliebiger Richtung sind in 2.100 Fällen abgeglichen (`tests/behave.test.mjs`).
- Bewusst anders als behave: Der Hang bremst nie, auch nicht bergab. Das galt schon bisher und ist
  seit dem 24.12.2026 Festlegung des Auftraggebers.
- Rechenzeit: auf Grünland etwa doppelt so lang (12 Läufe 0,5 → 1,3 s), weil mehr Fläche brennt.

## Änderungen in Version 0.9.5

Festlegungen des Auftraggebers vom **09.12.2026**: „Vorrang Erstfahrzeuge“ beim Wasser; als nächster
Schwerpunkt die Prüfung des Ausbreitungsmodells gegen eine Referenz. Messwerte:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.5“.

**A – Vorrang beim Wasser für die zuerst eingeplanten Fahrzeuge**

- Reicht das Wasser nicht, bekommen die von Anfang an eingeplanten Abnehmer es zuerst. Nachrücker
  erhalten nur, was danach übrig bleibt, auch beim Nachfüllen des eigenen Tanks.
- Am selben Becken: Nachrücker entnehmen nur Wasser oberhalb einer Reserve für die Erstfahrzeuge
  (deren Bedarf für 5 min, `PARAMS.wasser.bedarf.vorrangReserveMin`, Annahme). Ohne Reserve nahmen
  sie den Überschuss einer Entleerung sofort weg, und eine Minute später fehlte er den Erstfahrzeugen.
- Zwischen den Becken: Pendelfahrzeuge fahren zuerst ein Becken an, das Erstfahrzeuge versorgt und
  Platz für ihre Ladung hat. Gemessen hängen Nachrücker meist an eigenen Becken; ein Vorrang nur
  innerhalb eines Beckens hätte dort nichts bewirkt.
- Ohne Nachrücker rechnet das Modul exakt wie bis 0.9.4 (Unit-Test; 8 von 9 Messlagen unverändert).
- Anzeige: Reiter „Lage“ und Tooltip am Wasser-Abnehmer nennen die Nachrücker „nachrangig“;
  das Protokoll (`wasser_annahmen`) hält die Regel fest. Abschalten: `vorrangErstfahrzeuge: false`.
- Wirkung in der Messlage 7b (Hydrant und Saugstelle, 9 Nachrücker), ungedeckte Wassermenge der
  zuerst eingeplanten Fahrzeuge: LF KatS SE 82.400 → 22.100 l, HLF 20 SE 71.700 → 48.300 l,
  LF 20 SE 71.800 → 50.500 l; die beiden Flankenfahrzeuge je rund 80.000 → 25.000 l.
- **Nicht behoben, zur Entscheidung:** Das LF KatS SE läuft weiterhin nach 28 statt 99 min trocken.
  Ursache ist nicht mehr die Wasserverteilung, sondern die Fahrzeugzuteilung: Als Nachrücker werden
  auch die schnellsten Tankfahrzeuge eingeplant (Anfahrt 19 und 22 min), die ohne Nachrücker
  pendeln würden. Die Becken sind dadurch erst nach 27,0 statt 23,7 min bereit.

**B – Ausbreitungsmodell gegen die Referenzbibliothek behave geprüft**

- Referenz: behave, die Rechenbibliothek von BehavePlus (US Forest Service, Missoula Fire Sciences
  Laboratory, github.com/firelab/behave, gemeinfrei). Verglichen wurden 1.680 Fälle: die 7
  verwendeten Brennstoffmodelle (FM 1, 2, 3, 5, 8, 9, 10), 4 Totfeuchten, 2 Lebendfeuchten, 5
  Windstärken in Flammenhöhe, 3 Hangneigungen, jeweils mit und ohne Windbegrenzung.
- Gleichungen: Kopfrate und Reaktionsintensität weichen höchstens 0,3 % ab. Die fehlende
  Größenklassen-Gewichtung (Albini 1976b) wirkt bei diesen Modellen kaum.
- **Abweichung gefunden und behoben: Windbegrenzung.** Bisher wurde nur der Wind auf 0,9 · I_R
  begrenzt, der Hangzuschlag kam obendrauf (bis +34 % gegenüber behave). behave rechnet ohne
  Begrenzung, wenn man nichts einstellt; bis 0.9.4 lag die App dort bis −52 % darunter (Gras, starker Wind).
- Neu: `PARAMS.rothermel.windLimit`. Voreinstellung `"keine"` wie behave. Mit `"rothermel1972"`
  werden Wind und Hang zusammen begrenzt, wie bei behave mit eingeschalteter Begrenzung, auch je
  Rasterkante. Beide Varianten stimmen auf 0,3 % mit behave überein.
- **Wirkung:** Nur Grünland, Acker und unbekannte Flächen (FM 1, ab etwa 31–36 km/h Wind in 10 m)
  und Gebüsch (FM 5, ab etwa 42 km/h bei feuchterem Brennstoff) rechnen jetzt schneller. Gras bei
  6 % Feuchte: bei 40 km/h 126 statt 90 m/min, bei 60 km/h 291 statt 90 m/min. Wald (FM 8, 9, 10)
  bleibt bis 70 km/h unverändert.
- Übersteigt der Wind die alte Grenze, erscheint im Ergebnis ein Hinweis: Die Ausbreitung kann
  überschätzt sein. Das Protokoll hält Modus, Klassen und Stunden fest (`windbegrenzung`).
- Grenze: Der Abgleich prüft, ob die Gleichungen richtig umgesetzt sind. Ob das Modell die
  Ausbreitung in deutschen Wäldern trifft, prüft er nicht. Das Modell bleibt unvalidiert.
- Referenzwerte: `tests/fixtures/behave-rothermel.json`, Test `tests/behave.test.mjs`,
  Treiber zum Neuerzeugen: `tools/behave-referenz/`.

## Änderungen in Version 0.9.4

Festlegungen des Auftraggebers vom **06.12.2026** („Ja, Legende einklappen“; „Ja“ zum Umfang).
Messwerte und Grenzen: [docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.4“.

**A – Legende ein-/ausklappbar**

Der Legendenkasten unten rechts (bis zu 422 px hoch) lässt sich wie Windfeld und Werkzeugleiste
einklappen. Eingeklappt bleibt nur die Kopfzeile „Legende Prognose“ (66 px: Bedienhöhe 52 px für
Handschuhe plus Rand). Voreinstellung ausgeklappt, Zustand bleibt auf dem Gerät (`wb_legend_open`).
Die Teil-Legenden Rückzugsflächen und Wasser klappen mit; ein Reiterwechsel ändert den Zustand nicht.
Nebenwirkung, gewollt: Ein Fahrzeugmarker, der unter der Legende liegt (Befund 0.9.3: kein
`mouseover`, kein Hover-Fenster), ist bei eingeklappter Legende wieder erreichbar (e2e-Test).

**B – Wasserversorgung der Nachrücker nachgerechnet, Wasserlage im Reiter „Lage“**

Gemessen über die acht Testlagen aus 0.9.2/0.9.3 und eine Zusatzlage mit Entnahmestellen
(Tabelle in docs/assumptions.md). Nachrücker gibt es nur in Lage 7. Dort fehlt ohne OSM jede
Entnahmestelle, die Versorgung liegt mit und ohne Nachrücker bei 0–1 %. **In der Zusatzlage
(Lage 7 plus Hydrant und Saugstelle) senken die Nachrücker die Deckung von 84 % auf 24 %**, und die
zuerst eingeplanten Riegelfahrzeuge laufen früher trocken (LF KatS SE nach 28 statt 99 min), weil
alle aus denselben Becken entnehmen. An der Taktik ist **nichts** geändert; die Entscheidung liegt
beim Auftraggeber. Neu ist: Die Wasserlage steht als eigene Zeile im Reiter „Lage“ (Deckung, erstes
Trockenlaufen, Bedarf der Nachrücker), rot bei Mangel. Bis 0.9.3 stand ein Defizit nur im Reiter
„Wasser“. Nachrücker rechnen mit ihrer eigenen, späten Bereitschaftszeit (Unit-Test). Rechenzeit der
Vorschläge: 0,1–0,4 s je Lage, Zuwachs durch die Nachrücker-Prüfung höchstens rund 0,15 s.

Zusätzlich behoben: Der e2e-Test der Nachrücker (0.9.3 B) hing von der **Tageszeit** des Testlaufs ab,
weil die Beispielwetterdaten einen Tagesgang haben. Die Testuhr steht jetzt fest auf 07:00 UTC.

**C – Wachenliste und gespeicherte Fahrzeugliste laufen durch die Eingangsprüfung**

- **Wachen** werden beim Import geprüft wie Fahrzeuge (`WbValidate.wachen`, js/validate.js):
  Positivliste der Felder (gemessen an den 93 Wachen der mitgelieferten Liste, dazu `kurz` und
  `ausrueckzeit_min`, die der Code liest), dieselben Textregeln (nur `< >` und unsichtbare
  Steuerzeichen verboten, 300 Zeichen, Kürzung als Hinweis), Koordinaten mit Bereichsprüfung und
  NRW-/Deutschland-Hinweis. Bis 0.9.3 wurde jedes Feld einer Wache durchgereicht.
- Eine Wache mit **unbrauchbarer Koordinate** behält ihren Eintrag, verliert aber die Koordinate
  (Status „Offen: Koordinate beim Import verworfen …“). Ihre Fahrzeuge sind damit „ohne Koordinate“
  und werden nicht eingeplant, wie bei einer fehlenden Koordinate. Beim Datei-Import lehnt das wie
  bisher die ganze Datei ab.
- Die **gespeicherte Liste** (`wb_vehicles`, z. B. vor 0.9.3 importiert) läuft beim Start durch
  dieselbe Prüfung. Der Start blockiert nicht: Meldungen erscheinen als Hinweis im Reiter
  „Fahrzeuge“ und im Protokoll (`fahrzeugliste_geladen`); Einträge mit unerlaubten Zeichen, ohne id,
  ohne Fahrzeugtyp oder doppelt fallen weg; die bereinigte Fassung wird zurückgeschrieben. Bleibt
  kein brauchbares Fahrzeug übrig oder ist der Speicherinhalt kein lesbares JSON, lädt die App die
  mitgelieferte Liste und sagt das (bis 0.9.3 geschah das bei kaputtem JSON still).
- Nebenbefund behoben: `Dispatch.normalize()` machte eine unbrauchbare Koordinate („abc“) still zu
  „fehlt“ und `[]` sogar zu 0 (Golf von Guinea). Jetzt bleibt der Wert stehen, die Prüfung meldet ihn.
- Gegenprobe: alle 93 Wachen und 150 Fahrzeuge der mitgelieferten Liste kommen vollständig und ohne
  Hinweis durch (Feld-für-Feld-Vergleich, Unit-Test).

**D – Rückzugswarnung am Fahrzeugmarker nie verdeckt**

Gemessen (Lage ohne OSM, alle Rückzugsflächen verworfen, Zoom 13–17, 4–16 Warnmarker je Zoomstufe):
- **Sichtbar verdeckt:** ein Fall. Die Grundschutz-Beschriftung einer Wache lag bei Zoom 13 über
  dem Warnmarker „Bereitstellungsraum“. Ursache: Leaflet legt alle Marker und Beschriftungen in
  denselben markerPane und stapelt nach Bildschirmhöhe; was weiter südlich verankert ist, liegt oben.
- **Bedienung:** In zwei von fünf Zoomstufen traf der Zeiger am ▲ eines Warnmarkers ein anderes
  Fahrzeug (Hover-Fenster und Ziehen beim falschen Fahrzeug). Ursache: Beim Entflechten wird nur das
  Symbol verschoben, die durchsichtige Leaflet-Hülle bleibt an der alten Stelle und fängt Eingaben ab.

Geändert:
- Warnmarker liegen über allem im markerPane, gewöhnliche Fahrzeugmarker über allen Beschriftungen
  (z-index-Offset 3000 für kritisch, 2000 für knapp, 1000 für gewöhnliche Fahrzeuge).
- Die Hülle der Fahrzeugmarker ist durchlässig, nur das sichtbare Symbol nimmt Eingaben an.
- Beim Entflechten werden Warnmarker zuerst gesetzt; keine Beschriftung verdrängt sie, ausgeblendet
  werden sie nie. Sie rücken nur von festen Punktmarkern (Eckpunkte, Becken, Entnahmestellen) und
  von anderen Warnmarkern ab. Ganz ohne Verschieben lagen bei Zoom 16/17 je zwei Warnmarker bis zu
  7.700 px² übereinander.
- Nachher: 0 Verdeckungen, 0 Fehltreffer des Zeigers (Messung und e2e mit `elementFromPoint`).
- Nebenwirkung: Fahrzeugmarker liegen jetzt auch über Wasser-Beckenmarkern, Pumpenmarkern und dem
  Mittelpunktgriff der Brandfläche. Das Entflechten hält sie davon weiterhin fern.

**E – Testlauf verändert keine versionierten Dateien mehr**

`npm run e2e` schreibt die Screenshots standardmäßig in ein Temp-Verzeichnis. Neue Bilder für
`docs/` gibt es nur noch mit `UPDATE_DOCS=1`; sie werden dann gleich mit
`tools/quantize-docs-png.mjs` auf 256 Farben gebracht (18,04 MB → 4,78 MB bei 15 Bildern). Der Lauf
prüft am Ende, dass keine versionierte Datei verändert und keine neue angelegt wurde. Diese Prüfung
meldet auch eine Datei, die mit gleichem Inhalt neu geschrieben wurde (gegengeprüft). Die
Screenshots in `docs/` sind mit diesem Weg auf den Stand 0.9.4 gebracht.

## Änderungen in Version 0.9.3

Festlegungen des Auftraggebers vom **05.12.2026**. Messaufbau, Zahlen und offen benannte Grenzen:
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.3“.

**A – Das graue Fenster am Fahrzeug wird nicht mehr verdeckt**

Gemeldet: „Wenn ich die Maus auf ein Fahrzeug setze erscheint das graue Fenster, dieses ist aber oft
durch andere Fenster verdeckt.“ **Ursache gemessen, nicht geraten**: Leaflet hängt den Tooltip in ein
Pane **innerhalb** von `.leaflet-map-pane`; dieses Pane trägt ein `transform` und bildet damit einen
eigenen Stapelkontext. Von außen zählt deshalb nur sein `z-index: 400` – unter Legende (700),
Werkzeugleiste (800/1001), Kartenhinweis (800) und dem Leaflet-Control-Container mit dem Windfeld
(1000). Das Hover-Fenster ist jetzt ein eigenes Element in der Karte (`js/hover.js`, `z-index: 1200`,
unter den Dialogen bei 2000), liegt damit über allen Karten- und Bedienfenstern, bleibt mit eigener
Positionsrechnung **vollständig im Kartenfenster** (klappt bei Platzmangel nach links/oben), ist
deckend mit 2 px Rahmen statt 0,9 Deckkraft und blockiert mit `pointer-events: none` weder Cursor
noch Fahrzeug. Drei Lagen im E2E-Test geprüft (rechter Rand, unterer Rand, neben dem Windfeld).

**B – Zu späte Fahrzeuge verstärken die erste Linie („Nachrücker“)**

Festlegung: „Statt einer zweiten Linie verstärken sie die erste, die in allen acht Lagen nicht
durchgehend besetzt ist. Preis: keine Tiefe in der Abwehr, nur eine Linie.“ Kommt keine zweite
Riegelstellung zustande – gleich aus welchem Grund –, bewerben sich die für die erste Linie zu
späten Fahrzeuge auf deren freie Abschnitte (100 m je Fahrzeug, höchstens 12). Vorher fielen sie
über Grundschutz → Flanke (max. 2) → Reserve bis „nicht benötigt“ durch. **Die Sicherheitsregel ist
unverändert**: der Abschnitt muss dieselbe Prüfung `lineCellOk`/`lineCellsOk` bestehen, jetzt zum
**eigenen Eintreffzeitpunkt** des Fahrzeugs; gelockert wird allein die Vorlaufzeit, die das Fahrzeug
überhaupt „zu spät“ macht. Ist die Linie voll oder der Abschnitt gesperrt, bleibt alles wie vorher.
Solche Fahrzeuge sind am Marker und in der Liste mit **„Nachrücker“** gekennzeichnet und zählen in
der Lückenrechnung **nicht** als rechtzeitig besetzt. Gemessen über dieselben acht Lagen wie in
0.9.2: in **einer** Lage greift die Regel (9 Nachrücker, Fahrzeuge an der Front 5 → 14, ohne Aufgabe
128 → 119); in den übrigen sieben ändert sich nichts, weil es dort keine zu späten Fahrzeuge gibt
oder eine zweite Linie zustande kommt.

**C – Content-Security-Policy**

Die Seite bringt ihre eigene Sicherheitsrichtlinie mit (`<meta http-equiv="Content-Security-Policy">`
in `index.html`, von GitHub Pages lassen sich keine Kopfzeilen setzen). Erlaubt sind nur eigene
Dateien, `data:`-Bilder (die Prognose- und Schummerungs-Ebenen sind Canvas-Bilder), die beiden
Geobasis-NRW-WMS- und Kachelhosts für Bilder und Open-Meteo, Overpass und Nominatim für Abrufe.
**Ohne Inline-Skripte**: der Loader steht jetzt in `loader.js`, `index.html` enthält kein
ausführbares Skript mehr. Das ist der wirksame Teil der Richtlinie – ein in Fremddaten
eingeschmuggeltes `<img onerror="…">` wird dadurch nicht ausgeführt. Die Einzeldatei-Vorschau hat
ihre Skripte zwangsläufig inline; dort erlaubt die Richtlinie genau die **sha256-Hashes** ihrer
eigenen Blöcke (vom Bauwerkzeug berechnet, im Test gegengeprüft). Gegen die echte Seite mit
Playwright geprüft: kein Verstoß, keine Konsolenmeldung, Karte, Luftbild, Schummerung,
Prognose-Overlay, Wetter-, Overpass- und Suchabruf arbeiten weiter; ein nicht erlaubter Host wird
nachweislich blockiert. **Nicht möglich über GitHub Pages**: `frame-ancestors` (Schutz gegen
Einbettung in fremde Seiten) wirkt in einem `meta`-Element nicht – das bleibt offen und steht in
[docs/assumptions.md](docs/assumptions.md).

**D – Eingangsprüfung gehärtet**

Die beiden Stellen, an denen fremde Daten in die App kommen, prüfen genauer: Der **Fahrzeugimport**
übernimmt nur noch die Felder einer Positivliste (28 Felder, an der echten Liste gemessen) – ein
unbekanntes Feld wird verworfen und gemeldet, statt wie bisher unverändert durchgereicht zu werden.
**Koordinaten** werden auf `Number.isFinite` und auf ihren Wertebereich geprüft (lat −90…90,
lon −180…180); bisher galt nur „Zahl ≥ 0“, womit `lat: 1234` durchging, ein leeres Feld zu 0 wurde
(Golf von Guinea) und die Südhalbkugel abgelehnt war. Ein Standort außerhalb von NRW oder
Deutschland ist ein **Hinweis**, kein Fehler – Nachbarkreise fallen nicht aus der Liste, und
vertauschte lat/lon werden als solche benannt. Bei **Overpass** (OSM) werden Punkte ohne brauchbare
Koordinate verworfen und gezählt, statt als `NaN` oder bei 0/0 weiterzulaufen. Die Regeln aus 0.9.2
bleiben unverändert (nur `< >` und unsichtbare Zeichen verboten, Längengrenze 300 Zeichen,
Kürzungen sind Hinweise). Gegenprobe: Die mitgelieferte Liste mit 150 Fahrzeugen passiert die
Prüfung vollständig – kein Eintrag abgelehnt, kein Feld verloren. Der Prüfkern steht als eigenes
Modul `js/validate.js` und ist einzeln getestet (`tests/eingaben.test.mjs`).

## Änderungen in Version 0.9.2

Eine **Untersuchung** (ohne Codeeingriff), drei **Darstellungsentscheidungen**, drei
**Sicherheitsbefunde** und zwei **Offenlegungen** – alle Festlegungen vom **01.12.2026**. Zahlen,
Messaufbau und Begründungen stehen in [docs/assumptions.md](docs/assumptions.md), Abschnitt
„Neu in 0.9.2“.

**A – Auffanglinie der zweiten Bereitschaftsstufe: untersucht, nichts geändert**

Acht realistische Lagen im Gemeindegebiet durchgemessen (verschiedene Zündpunkte, Windrichtungen
und -stärken, mit und ohne OSM-Daten, Geländemodell geladen). Ergebnis: Der Mindestabstand
`lineMinSeparationM` = 200 m ist **nicht** die allgemeine Ursache – er verhindert die zweite Linie
in **einer von acht** Lagen. In fünf Lagen wird eine zweite Stufe gar nicht erst versucht, weil mit
20 min Aufbauzeit kein Fahrzeug mehr für die erste Linie zu spät ist. Die Umstellung 45 → 20 min
kostet nur in dieser einen Lage Fahrzeuge (−2) und bringt in vier Lagen welche (+1 bis +12).
Der Linienabstand ist rechnerisch **Ausbreitungsgeschwindigkeit × Bereitschaftslücke**; ein fester
Meterwert trifft deshalb systematisch die langsamen Lagen. Drei Wege mit Vor- und Nachteilen liegen
dem Auftraggeber vor. **An Code und Parametern wurde dafür nichts geändert.**

**B – Rückzugswarnung nur noch am Fahrzeugmarker**

Das eigene Warnschild auf der Karte entfällt. Der Status hängt jetzt am Fahrzeugmarker: roter Ring
und gefülltes Dreieck ▲ für „kritisch“, gestrichelter Ring und hohles Dreieck △ für „knapp“ –
unterscheidbar an Form und Randart, nicht nur an der Farbe. Der Rechenweg (Flammenlänge,
Soll-Radius, nächste Fläche, Laufzeit, Front, Puffer, Reserve) steht im Tooltip. **Ohne OSM-Daten
steht der Grund an der Warnung**: Dass fast jeder Standort „kritisch“ wird, ist dann ein
Datenproblem und kein taktisches Ergebnis. Die Seitenleiste führt weiterhin alle betroffenen
Standorte einzeln auf. **Die Bedingung der Warnung ist unverändert.**

**C – Drei Darstellungskorrekturen**

- **Riegel-Schilder je Linie gebündelt**: ein Marker je Riegellinie („Riegel R1 – 12 Abschnitte“)
  statt einem je Abschnitt; gemessen 18 → 5 Felder. Bedarf je Linie summiert, Tooltip nach
  Abschnitten aufgeschlüsselt. Objektschutz bleibt einzeln (getrennte Gebäudegruppen).
- **Erzeugte Kreisfläche**: ein Mittelpunktgriff mit Radiusanzeige statt 24 Eckpunktgriffen. Der
  Radius wird über die Auswahl „Startradius Zündpunkt“ geändert, der Griff verschiebt den Kreis.
  Handgezeichnete Flächen behalten ihre Eckpunkte; „Eckpunkte bearbeiten“ wandelt einen erzeugten
  Kreis in eine handgezeichnete Fläche um.
- **Becken bei Zeitpunkt 0**: „Aufbau“ statt „0 %“ (ein Faltbehälter wird leer aufgebaut, das ist
  kein Mangel). „leer obwohl bereit“ bleibt als eigene Warnung erhalten. Becken ohne Versorgung
  zeigen „ohne“.

**D – Reiterleiste einzeilig**

Gemessen und dabei die Ursache korrigiert: Es fehlten nie 110 px – die fünf Reiter brauchen 382 px
und die Leiste hat 439 px. Umgebrochen wurde, weil die Leiste als Raster mit **vier** Spalten für
**fünf** Reiter angelegt war. Jetzt fünf Spalten **und** ein kürzerer Name: „Grenzen & Quellen“ →
**„Grenzen“** (134 → 66 px, 68 px gespart), damit der Reiter in der 88 px breiten Zelle einzeilig
bleibt. Ergebnis bei 1.280 × 800, 820 × 1.180, 600 × 900 und 2.200 × 1.200: **eine Zeile,
Leistenhöhe 54 statt 107 px**.

**Sicherheitsbefunde (01.12.2026)**

- **Fremddaten in Tooltips**: Zwei Tooltips im Wassermodul schrieben Overpass-Ids und
  Fahrzeugnamen ungeprüft in die Seite (Leaflet legt Tooltips als HTML an). Behoben; zusätzlich
  prüft der Fahrzeugimport jetzt die Freitextfelder (spitze Klammern und Steuerzeichen werden
  abgelehnt, Werte über 300 Zeichen gekürzt und gemeldet).
- **Overpass-Abfrage**: Die Bounding-Box ging auf rund 1 m genau an den Dienst. Sie wird jetzt auf
  3 Dezimalstellen (ca. 100 m) **nach außen** auf ein festes Raster gerundet – wie es Open-Meteo in
  `js/weather.js` längst tut. Am Ergebnis ändert das nichts (Rechenraster 25 m, Box ca. 10 km).
- **Einzeldatei-Vorschau**: `dist/vorschau.html` lud Leaflet vom CDN ohne Integritätsprüfung.
  Leaflet wird jetzt eingebettet, das CDN entfällt ganz (+157 KB). Begründung gegen einen
  `integrity`-Hash: Er ließe sich hier nicht gegen die ausgelieferte CDN-Datei prüfen, und ein
  falscher Hash macht die Vorschau unbenutzbar.

**Offenlegungen (Entscheidungen vom 01.12.2026)**

- **Was auf dem Gerät bleibt**: Brandfläche, Fahrzeugpositionen, Wetterwerte, Vorgeschichte und das
  vollständige Protokoll liegen im Browser dieses Geräts, ohne Verfallsfrist. Neue Karte im Reiter
  „Grenzen“ mit der Liste der Speicherschlüssel und den Löschwegen, dazu ein Punkt in den
  Modellgrenzen. Löschknopf, Verfallsfrist und Verschlüsselung sind bewusst zurückgestellt.
- **Betrieb ohne Netz**: Kaltstart ohne Netz schlägt fehl; bei laufender Seite fallen
  Kartenhintergrund, OSM, Live-Wetter und Vorgeschichte aus, während Geländemodell, Suche,
  Rettungspunkte, Fahrzeugliste und das Rechenmodell weiterarbeiten. In der Kopfzeile erscheint ein
  Hinweis, **wenn** der Browser „kein Netz“ meldet; eine Anzeige „online“ gibt es bewusst nicht,
  weil `navigator.onLine` nur in der negativen Richtung verlässlich ist. Offline-Fähigkeit ist
  bewusst zurückgestellt.

## Änderungen in Version 0.9.1

Vier gemeldete **Fehler** behoben und zehn **Festlegungen des Auftraggebers vom 29.11.2026**
umgesetzt. Alle Zahlen, Messwerte und Begründungen stehen in
[docs/assumptions.md](docs/assumptions.md), Abschnitt „Neu in 0.9.1“.

**Fehlerbehebungen**

- **Der Kartenausschnitt bleibt stehen.** Bis 0.9.0 passte die App die Karte nach **jeder**
  Neuberechnung neu ein (`renderOverlay`, `fitBounds`); wer hineingezoomt hatte und den Windpfeil
  drehte, verlor die Ansicht. Automatisch gezoomt wird jetzt nur noch beim **Erstaufbau**, bei
  einem **Treffer der Ortssuche** und beim **Klick auf einen Listeneintrag**. Dafür gibt es den
  Knopf **„Auf Lage zoomen“** in der Werkzeugleiste; wächst die Prognose aus dem Ausschnitt heraus,
  erscheint oben in der Karte ein dezenter Hinweis mit demselben Knopf – **kein Zwangszoom**.
- **Wasserentnahmestellen erscheinen jetzt, wenn das Häkchen gesetzt ist.** Zwei Ursachen: Die
  Marker wurden nur aus dem Ergebnis eines **Prognoselaufs** gebildet, nach „OSM laden“ blieb die
  Ebene also leer; und es gab **zwei** Kartenebenen für dieselben Punkte, die beim Wechsel in den
  Reiter „Wasser“ gegeneinander getauscht wurden und dabei das Häkchen des Anwenders überschrieben.
  Beides behoben: **eine** Ebene „Wasserentnahmestellen“, gefüllt direkt aus den geladenen
  OSM-Daten. Der Eintrag „Wasser: Entnahmestellen + Abnehmer (Modul)“ heißt jetzt
  „Wasser: Abnehmer (Modul)“ und zeigt keine Entnahmestellen mehr.
- **Die Kachelwarnung verschwindet wieder.** Der Zähler hing nur an den Hintergrundebenen; auf
  „Ohne Hintergrund“ konnte er nie zurückgehen und die Kopfzeile warnte dauerhaft. Er folgt jetzt
  den **tatsächlich sichtbaren** Kachelebenen einschließlich der Overlays.
- **Der Grundschutz wird erst mit „Prognose berechnen“ gewählt.** Vorher stand kein
  Grundschutzfahrzeug auf der Karte, in der Liste oder in den Vorschlägen – auch nicht ausgegraut.
  Die Reihenfolge bleibt Einsatzaufgaben → Grundschutz → Verstärkung/Flanke → Bereitstellungsraum;
  bei jeder Neuberechnung wird neu gewählt, nach „Fläche löschen“ verschwindet er wieder.

**Festlegungen des Auftraggebers vom 29.11.2026**

- **Knopf „Mein Standort“ ersatzlos entfernt** (Knopf, Klick-Handler, Geolocation-Aufruf, CSS,
  Tests, Doku). Die Standortfunktion wird nirgends sonst gebraucht; zum Anfahren eines Orts dient
  die Ortssuche.
- **Sicherheitsabstand der Rückzugsflächen 4× → 6× Flammenlänge**, gestützt auf Page & Butler
  (2017). Genau eine maßgebliche Stelle (`PARAMS.safearea.ssdFlameFactor`), ein Test hält den Wert
  fest. **Es gibt weiterhin keine belegte deutsche Vorgabe mit Zahlen.**
- **Rollentrennung Lage / Wasserversorgung**: Ein Fahrzeug erscheint nur an **einer** Stelle
  (`js/rollen.js`). Reichen die übrigen Fahrzeuge nicht, erscheint die Warnung „Wasserversorgung
  unterbesetzt – n Fahrzeuge fehlen“ statt einer stillschweigend schwächeren Kette.
- **Taktikwerte**: Linienabschnitt 300 → **100 m** je Fahrzeug, Aufbauzeit 45 → **20 min**,
  Mindest-Wirkzeit **30 min unverändert**, Faltbecken **3 statt 1** gleichzeitige Einspeisestellen.
  Abgeleitet: höchstens **12** statt 4 Fahrzeuge je Linie, damit die bisher erreichbare Linienlänge
  von 1.200 m erhalten bleibt. Eine nicht durchgehend besetzte Linie wird mit der Länge der Lücke
  gemeldet. **Befund: Mehr Fahrzeuge an der Front bringt das nicht** – begrenzend ist die
  Bereitschaftsregel, nicht der Abschnitt je Fahrzeug (Zahlen in docs/assumptions.md).
- **Wind-Bedienfeld ein- und ausklappbar** (613 → 272 px bei 854 px Kartenhöhe). Eingeklappt
  bleiben Pfeil, Richtung, Stärke und die Kennzeichnung „manuell überschrieben“ sichtbar; **das
  Drehen funktioniert eingeklappt** (Maus, Finger, Pfeiltasten). Zustand bleibt auf dem Gerät.
- **Werkzeugleiste ein- und ausklappbar** (112 → 52 px bei 960 px Kartenbreite). **Das Suchfeld
  bleibt sichtbar**, nur die Knöpfe klappen weg – im Einsatz wird am häufigsten gesucht. Zustand
  bleibt auf dem Gerät.
- **Startradius Zündpunkt: 10 m ergänzt**, mit Hinweis direkt an der Auswahl, dass die
  Rechenauflösung 25 m beträgt und kleinere Werte auf eine ganze Rasterzelle aufgerundet werden.
- **Fahrzeugnamen**: Ortsangaben mit großem Anfangsbuchstaben („LF 10 Ru-Winterscheid“ statt
  „LF 10 ru-winterscheid“), Fahrzeugtyp-Kürzel unverändert. **Befund: Die Anzeigefelder in
  `data/fahrzeuge.json` waren bereits korrekt** – kleingeschrieben sind dort nur die technischen
  Kennungen, die an verbindliche Vorgaben gebunden sind und deshalb **nicht** umbenannt werden
  dürfen. Die Kleinschreibung entstand in der Anzeige und ist jetzt an genau einer Stelle behoben
  (`Dispatch.ortLabel`).
- **Wassermarker mit Kurzwörtern** statt Buchstaben: `R` → **Riegel**, `O` → **Objekt**,
  `P` → **Pumpe**, `V` → **Verstärker**, als abgerundete Beschriftungsfelder. Dazu die bisher
  **ganz fehlende Legende** mit allen vier Rollen (dauerhaft im Reiter „Wasser“, auf der Karte
  solange dieser Reiter offen ist) und ein Tooltip mit Rolle, Bedarf/Zulauf und Entfernung.
- **Ortsnamen im Luftbild** als eigene, abschaltbare Ebene (Voreinstellung eingeschaltet) aus den
  **eigenen Daten** (306 Ortslagen aus `data/suche-index.json`) – heller Textkern mit dunkler
  Kontur, zoomabhängig, und sie weichen allen Einsatzbeschriftungen aus bzw. entfallen. Auf der
  topografischen Karte treten sie automatisch zurück.

**Messaufträge (nichts geändert)**

- **Umbruchbreite der Reiterleiste**: Die Leiste bricht bei **jeder** Fensterbreite von 600 bis
  2.200 px um; „Grenzen & Quellen“ steht immer in der zweiten Zeile. Ursache ist nicht die
  Fensterbreite, sondern die feste Seitenleiste: 439 px verfügbar, 549 px nötig.
- **Ring aus runden Symbolen um die Brandfläche**: Das sind die **24 verschiebbaren Eckpunkte**,
  die „Zündpunkt + Radius“ erzeugt (`.vx-marker`, 34 × 34 px). Für eine von Hand gezeichnete Fläche
  sind sie sinnvoll, für die generierte Kreisfläche sind sie ein **Darstellungsfehler**.
  **Nicht behoben** – Behebung erst nach Rückmeldung.

## Änderungen in Version 0.9.0

**Trockenheit / Vorgeschichte des Wetters** (neu, Abschnitt 2b im Reiter „Lage“, siehe Abschnitt
„Trockenheit und Vorgeschichte des Wetters“): zweiter Open-Meteo-Abruf mit `past_days` (30–60 Tage, Vorgabe 60),
stündliche Fortschreibung der toten Brennstofffeuchte (1 h / 10 h / 100 h) mit Gleichgewichtsfeuchte nach
Simard (1968) und Regenbenetzung (Annahme), jahreszeitliche Lebendfeuchte mit Dürre-Abschlag (Annahme),
**Fire Weather Index nach Van Wagner (1987)** (FFMC, DMC, DC, ISI, BUI, FWI, DSR) mit Mittagswerten 12 Uhr
Lokalzeit – **gegen `xclim` 1.0.0 verifiziert** (größte Abweichung über 150 Tage: FWI 5,7·10⁻¹⁴) –,
Trockenheitsampel nach den bei EFFIS gebräuchlichen FWI-Klassengrenzen, Kennzahlen (Tage seit Regen ≥ 1/5 mm,
Niederschlagssummen 7/30/60 Tage, längste Trockenstrecke), Canvas-Diagramm, manuelle Ersatzeingabe und
Zwischenspeicher (12 h, Warnung ab 48 h).
Die Vorgeschichte geht **begrenzt** in die Prognose ein: `js/model.js` nimmt jetzt die Basisfeuchte **je
Prognosestunde** (`input.moistureSeries`) und die Dürre-Faktoren (`input.drought`) entgegen; der Dürre-Faktor wirkt
auf die Reaktionsintensität (höchstens × 1,20), die Ensemble-Spannweite der Feuchte wird bei Dürre breiter
(höchstens × 1,6; × 1,8 ohne Vorgeschichte). Ohne diese Felder ist das Ergebnis **bitgenau wie bisher** (Test).
Die Feuchtekorrektur nach Exposition aus 0.4.0 wirkt unverändert **danach** – keine doppelte Austrocknung.
Neuer Protokolltyp `trockenheit` (Indexwerte, Vortage, Datenalter, Kopplungsfaktoren, Begrenzungen); GeoJSON um
`fwi`, `dc`, `bui`, `trockenheit_*` an Brandfläche und Prognoseflächen erweitert; neue Karte „Trockenheit und
Vorgeschichte: Quellenlage und Grenzen“ im Reiter „Grenzen“.
Neu: `js/fuelhistory.js`, `js/fuelhistory-ui.js`, `js/fuelhistory-params.js`, `css/fuelhistory.css`,
`tests/fuelhistory.test.mjs`, `tests/fuelhistory-scenarios.cjs`, `tests/fixtures/fwi_xclim.json`.
**Gemessene Wirkung** (synthetische Szenarien, gleiches Einsatztagwetter): 60 trockene gegen 60 nasse Vortage
verdoppeln die Ausbreitung – Kopffeuerrate Mischwald 0,30 gegen 0,19 m/min, Grasland 29,2 gegen 8,8 m/min,
Referenzfläche nach 6 h 0,69 gegen 0,31 ha.
**Größte Unsicherheit: der DC-Startwert** – nach 60 trockenen Tagen unterscheiden sich die Startwerte 85/6/15 und
60/60/150 noch um **121 DC-Punkte**. Das FWI-System ist für **kanadische Nadelwälder kalibriert und nicht für
deutsche Mischwälder validiert**; die Ampel ist **keine amtliche Waldbrandgefahrenstufe** (DWD-WBI nicht
angebunden). Open-Meteo ist nur für **nichtkommerzielle** Nutzung frei – die Eignung für den Feuerwehreinsatz ist
ungeklärt. **Alle Zahlen des Moduls sind Annahmen** (`PARAMS.trockenheit`, [docs/assumptions.md](docs/assumptions.md)).

## Änderungen in Version 0.8.0

**Karten-Interaktion** (neu, siehe Abschnitt „Karten-Interaktion“): drehbarer **Windpfeil** als Leaflet-Control unten
links (Maus, Touch, Tastatur), getrennter Stärkeregler, Zeitplan mit Stützstellen und Interpolation über 0°,
Kennzeichnung der manuellen Überschreibung in Anzeige, Wettertabelle, Protokoll und Export, Knopf „Zurück auf echtes
Wetter“, entprellte Neuberechnung (ca. 300 ms) mit Fortschritt und Abbruch; **A/B-Vergleich** mit Kennzahlentabelle
und gleichzeitiger Darstellung beider Konturen; **Fahrzeuge per Drag & Drop** aus der Fahrzeugliste auf die Karte mit
Hilfslinien, Zuordnung zur Riegellinie, sicherer Linienanpassung, Warnung mit Zahlen, Sperre, Entfernen und
Rückgängig. Protokolltypen `wind_manuell`, `fahrzeug_gesetzt`, `fahrzeug_entfernt`, `fahrzeug_sperre`,
`rueckgaengig`, `wiederherstellen`; GeoJSON um `wind_*`-Eigenschaften an der Brandfläche und `fahrzeug_manuell`
erweitert.
Neu: `js/windrose.js`, `js/vehicle-drag.js`, `js/interaktion-params.js`, `js/interaktion-ui.js`,
`css/interaktion.css`, `tests/interaktion.test.mjs`.
Dabei wurde `js/suggest.js` um `lineCellOk`/`lineCellsOk` erweitert: Das Zellkriterium einer Riegellinie steht damit
nur noch an **einer** Stelle und wird vom Ziehmodul aufgerufen statt kopiert.
**Alle Zahlen des Moduls sind Annahmen** (`PARAMS.interaktion`, [docs/assumptions.md](docs/assumptions.md)).

## Änderungen in Version 0.7.0

**Rückzugsflächen und Fluchtwege** (neu, Abschnitt 6 im Reiter „Lage“, siehe Abschnitt „Rückzugsflächen und Fluchtwege“):
Kandidatenflächen ohne Brandlast aus OSM und aus der gezeichneten Brandfläche, Soll-Radius aus der Flammenlänge
(Byram 1959) nach Butler & Cohen (1998) mit Hang-/Windzuschlag Δ (Annahme, interpoliert), größter einbeschriebener
Kreis als Maß für „groß genug“, Status mit Begründung, zwei Kartenebenen („Safe Areas“, „Fluchtwege“) mit
Sicherheitskreis, Legende und Richtungspfeilen, Tabelle in der Seitenleiste, Fluchtwege je Fahrzeugstandort über das
25-m-Raster (Fahrzeug nur auf befahrbaren Zellen, zu Fuß nach Tobler 1993), Warnung mit Rechenweg bei zu knapper
Reserve, Verwerfen einzelner Flächen, Protokolleinträge `safearea` und `safearea_verworfen`, GeoJSON um
`rueckzugsflaeche` und `fluchtweg` erweitert.
Neu: `js/safearea.js`, `js/safearea-ui.js`, `css/safearea.css`, `tests/safearea.test.mjs`, `tests/safearea-scenario.cjs`.
**Es gibt keine belegte deutsche Vorgabe mit Zahlen** zur Größe eines Sicherheitsbereichs; die Dimensionierung stützt
sich auf US-Literatur und ist in Teilen Annahme (`PARAMS.safearea`, [docs/assumptions.md](docs/assumptions.md)).

## Änderungen in Version 0.6.0

**Wasserversorgung** (neu, eigener Reiter „Wasser“, siehe Abschnitt „Wasserversorgung“): Planung und zeitdiskrete Simulation
(1-min-Schritte, 6 h) der Löschwasserversorgung für die vorgeschlagenen Riegel-, Flanken- und Objektschutzfahrzeuge:
Pufferbecken (Faltbehälter), Förderstrecke mit Druckverlust und Höhenprofil aus dem DGM oder Pendelverkehr mit Warteschlangen
an Entnahmestelle und Becken, Engpassdiagnose im Klartext, Kennzahlen (Bedarf, Lieferung, Defizit, erstes Leerlaufen),
Kartenebenen (Becken mit Füllstand, Schlauchleitungen, Pendelrouten, Fahrzeuge im Zeitverlauf), Zeitregler mit Animation.
Protokolleinträge `wasser_annahmen`, `wasser_plan`, `wasser_becken`, `wasser_export`; GeoJSON um `pufferbecken`,
`schlauchleitung`, `pendelroute`, `wasserabnehmer` und die Einstufung der Entnahmestellen erweitert.
Neu: `js/water.js`, `js/water-params.js`, `js/water-ui.js`, `css/water.css`, `tests/water.test.mjs`.
**Alle Zahlen des Moduls sind Annahmen** (`PARAMS.wasser`, [docs/assumptions.md](docs/assumptions.md)); es ist eine
**Simulation mit Annahmen, keine Einsatzplanung**.

## Änderungen in Version 0.5.0

**Ortssuche** (neu, siehe Abschnitt „Suche“): Suchfeld in der Werkzeugleiste für Ortsteile, Straßen, Adressen mit Hausnummer,
KWF-Rettungspunkte und Koordinaten (Grad, Grad/Minuten, Grad/Minuten/Sekunden, UTM 32 ETRS89), offline aus amtlichen Daten.
Treffer zentrieren die Karte (Adresse/Rettungspunkt/Koordinate: Marker; Straße/Ortsteil/Kommune: umschließendes Rechteck),
Knopf „Als Zündpunkt setzen“ legt die Brandfläche mit dem gewählten Startradius an. Rettungspunkte zusätzlich als abschaltbare
Kartenebene mit Nummer, Tooltip und eigenem Symbol. Der Suchindex (ca. 860 KB) wird erst beim ersten Antippen des Suchfeldes
geladen, damit der Start schnell bleibt. Online-Suche (OpenStreetMap/Nominatim) nur als ausdrücklich angestoßene Ergänzung und
abschaltbar. Neu: `js/search.js`, `js/search-ui.js`, `css/search.css`, `data/suche-index.json`, `data/rettungspunkte-kwf.json`,
`tools/build-suche.py`, `tools/build-rettungspunkte.py`, `tools/httpzip.py`, `tests/search.test.mjs`.

## Suche

### Bedienung

| Eingabe | Beispiel | Ergebnis |
|---|---|---|
| Ortsteil / Ortslage | `Hermerath`, `Seelsch` | Ortsteil, Karte auf die Ortslage (Rechteck) |
| Kommune | `Much`, `Hennef` | Gemeindegebiet (Rechteck) |
| Straße | `Zum Wirbel`, `Hauptstr` | Straße mit Anzahl Hausnummern, Rechteck über alle Adressen |
| Adresse | `Zum Wirbel 12a`, `Hauptstraße 5 Much`, `Zum Wirbel 4, Neunkirchen-Seelscheid` | Adresse mit Marker |
| Rettungspunkt | `01-501-SU`, `01501su`, `rp 01-501-su` | Rettungspunkt mit Beschreibung, Schild, Urheber |
| Koordinate | `50.8045, 7.3405`, `N 50° 48.27' E 7° 20.43'`, `32U 381234 5634567` | Punkt mit Marker, Anzeige in Grad und UTM 32N |

- **Tastatur**: Pfeiltasten wählen, Enter zeigt an, Esc schließt die Liste (zweites Esc leert das Feld). Die Liste ist eine
  ARIA-Combobox mit Listbox; die aktive Zeile steht in `aria-activedescendant`. Touch-Ziele mindestens 52 px (Tablet).
- **Ergebniskarte** unter dem Suchfeld: Bezeichnung, Typ, Koordinate in Grad und UTM 32N, Quelle und Lizenz, Knopf
  **„Als Zündpunkt setzen“** (bei Flächen der Mittelpunkt) und „Schließen“. Jede Auswahl wird im Protokoll vermerkt.
- **Warnungen**: Koordinaten außerhalb des Suchgebiets oder außerhalb des Geländemodells werden gekennzeichnet; bei einer
  Hausnummer ohne Treffer erscheint die Straße mit Hinweis; Gauß-Krüger-Koordinaten werden ausdrücklich abgelehnt.
- **Rettungspunkt-Ebene** (Ebenen-Menü rechts oben, „Rettungspunkte (KWF, ab Zoom 13)“): grünes Quadrat mit weißem Kreuz,
  Nummer als Beschriftung ab Zoom 14, Popup mit Beschreibung, Schild, Urheber, Bundesland, Koordinate und Quellenvermerk.
  Nummern, die andere Kartenbeschriftungen überdecken würden, werden ausgeblendet (Marker bleibt antippbar).
- **Online-Suche**: Nur wenn offline kein Treffer gefunden wurde, erscheint eine eigene Zeile „Online suchen“. Erst beim
  Antippen geht eine Anfrage an Nominatim (kein Autocomplete, höchstens 1 Anfrage/s, auf das Gebiet begrenzt, Ergebnis mit
  „© OpenStreetMap“ gekennzeichnet). Abschaltbar im Reiter „Grenzen“ (Häkchen) oder dauerhaft über
  `searchOnline: false` in `config.js`.

### Datenquellen und Lizenzen

| Inhalt | Quelle | Lizenz | Umfang |
|---|---|---|---|
| Straßen, Adressen mit Hausnummer | Gebäudereferenzen NRW (`gebref`, Stand 01.10.2026), Geobasis NRW | dl-de/zero-2-0 | 3.223 Straßen, 62.152 Adressen |
| Ortsteile | Basis-DLM NRW, Objektart `AX_Ortslage` (Ebene `sie01_f`, Attribut `NAM`), Geobasis NRW | dl-de/zero-2-0 (allgemeine Nutzungsbedingungen; Einzelbeleg zu prüfen) | 306 Ortslagen |
| Kommunen, Suchgebiet | DVG1 Gemeindegrenzen (Stand 12.11.2025), Geobasis NRW | dl-de/zero-2-0 | 7 Kommunen (NKS + 6 Nachbarn) |
| Rettungspunkte | KWF-Rettungspunkte, Gesamtdatensatz (Shapefile `KWF_RP.shp`), Kuratorium für Waldarbeit und Forsttechnik e. V. | **CC BY-ND 4.0** | 655 von 71.621 Punkten (Gebietsausschnitt) |
| Online-Ergänzung | OpenStreetMap / Nominatim | ODbL | nur auf Knopfdruck |

**Pflicht-Quellenvermerk Rettungspunkte** (in der App im Reiter „Grenzen“, in der Kartenattribution, in der
Ergebniskarte und im Popup):
`© KWF-Rettungspunkte v2.21, Datenurheber, www.rettungspunkte-forst.de` – „Datenurheber“ verweist auf
<https://docs.rettungspunkte-forst.de/Metadaten_KWF_Rettungspunkte.pdf>, „www.rettungspunkte-forst.de“ auf
<https://rettungspunkte-forst.de>. Lizenz **CC BY-ND 4.0**, **Daten unverändert** (alle Attribute, Bezeichnungen und
Koordinaten wie geliefert; Bearbeitung nur räumlicher Ausschnitt und Formatwandlung Shapefile → JSON), **Version 2.21,
Stand 10/2026** (veröffentlicht 07.10.2026). Angaben ohne Gewähr
(<https://kwf2020.kwf-online.de/rettungspunkte-download/>). Das KWF exportiert etwa zweimal jährlich und verlangt, veraltete
Versionen zu löschen und durch die aktuelle zu ersetzen: Die App **warnt sichtbar**, sobald die Veröffentlichung mehr als
7 Monate zurückliegt (Reiter „Grenzen“, Statuszeile der Suche und Kopfzeile). Dann `data/rettungspunkte-kwf.json`
mit `tools/build-rettungspunkte.py` neu erzeugen.

### Indizes neu erzeugen

Rohdaten **nicht** ins Projektverzeichnis legen und nach dem Lauf löschen (die Rohpakete sind mehrere GB groß).

```bash
# 1) Suchindex (Adressen, Straßen, Ortsteile, Kommunen). Voraussetzung: Python 3 mit pyproj und pyshp.
#    gebref:   https://www.opengeodata.nrw.de/produkte/geobasis/lk/akt/gebref_txt/gebref_EPSG25832_ASCII.zip
#    dvg1:     https://www.opengeodata.nrw.de/produkte/geobasis/vkg/dvg/dvg1/dvg1_EPSG25832_Shape.zip
#    Basis-DLM (sie01_f, nur das nötige Mitglied per HTTP-Range, siehe tools/httpzip.py):
#              https://www.opengeodata.nrw.de/produkte/geobasis/lm/akt/basis-dlm/basis-dlm_EPSG25832_Shape.zip
python3 -I tools/build-suche.py --gebref raw/gebref/gebref.txt --dvg raw/dvg/dvg1gem_nw.shp \
    --ortslage raw/ortslage_bbox.geojson --out data --fixtures tests/fixtures

# 2) Rettungspunkte (eigener Zyklus, andere Lizenz). Paket von https://rettungspunkte-forst.de herunterladen.
python3 -I tools/build-rettungspunkte.py --shp raw/kwf/KWF_RP.shp --doku raw/kwf/KWF_RP_V2_21_Doku.txt \
    --zip raw/kwf/KWF_RP.zip --veroeffentlicht 2026-10-07 --out data --fixtures tests/fixtures

npm test   # prüft Anzahlen, Stichproben gegen die Rohdaten, Quellenvermerk und Datenstand
```

Beide Skripte schreiben Metadaten (Quelle, Stand, Lizenz, SHA-256 der Rohdateien, Anzahlen) in die JSON-Dateien und legen
Stichproben als Testfixtures unter `tests/fixtures/` ab. Nach dem Austausch der KWF-Datei die Konstanten `KWF` in `js/app.js`
prüfen – der Test „Einbindung: Pflicht-Attribution …“ vergleicht sie mit der Datei.

### Bekannte Grenzen der Suche

- **Nur das Gebiet der 7 Kommunen** (Neunkirchen-Seelscheid und direkte Nachbarn). Außerhalb helfen nur Koordinaten oder die
  Online-Suche.
- **Ortsteile = benannte Ortslagen des Basis-DLM** (bebaute Flächen). Kleine Weiler, Wohnplätze, Hofnamen, Flur-, Wald- und
  Gewässernamen sowie POI (Schulen, Hallen) sind **nicht** enthalten.
- **Adressen** haben den Stand der Gebäudereferenzen (01.10.2026); neue Baugebiete können fehlen. Das Qualitätskennzeichen
  A/B/C aus `gebref` wird angezeigt, seine genaue Bedeutung ist **zu prüfen** (Formatbeschreibung nicht abrufbar).
  Hausnummernbereiche („12-14“) werden auf die erste Nummer abgebildet.
- **Rettungspunkte**: nur der Gebietsausschnitt (BBox + ca. 2 km), Stand 10/2026. Ob die Weitergabe eines Ausschnitts unter
  **CC BY-ND** zulässig ist, ist **lizenzrechtlich zu prüfen**. Die Punkte sind Angaben Dritter (Urheber je Punkt) und ohne
  Gewähr; sie ersetzen keine Erkundung.
- **Tippfehler** werden nur begrenzt ausgeglichen (eine Vertauschung/Auslassung, ab 8 Zeichen zwei). Keine phonetische Suche.
- **Koordinaten**: UTM nur Nordhalbkugel, Zonen 1–60 (Gebiet = Zone 32, ETRS89). **Gauß-Krüger (DHDN) wird abgelehnt**
  (7-stelliger Rechtswert) – eine Umrechnung ohne Datumsübergang wäre um bis zu ca. 100 m falsch. Zwei nackte Ganzzahlen
  (z. B. „50 7“) gelten nicht als Koordinate, sondern als Text.
- Die Suche kennt **keine Brandfläche und keine Prognose**; sie dient nur dem Finden und Zentrieren.

## Wasserversorgung

> **Simulation mit Annahmen, keine Einsatzplanung.** Jede Zahl des Moduls ist eine Annahme, solange sie nicht mit der
> Feuerwehr, dem Kreis bzw. dem Wasserversorger abgestimmt ist. Es gibt **kein Routing** (alle Wege sind Luftlinien mit
> Umwegfaktor), **keine Pumpenkennlinien**, **kein Personal- und Ablösekonzept** und **keinen Abgleich mit einem
> Löschwasserkataster.**

![Reiter „Wasser“ mit Becken, Pendelrouten und Zeitregler](docs/screenshot-wasser.png)

### Bedienung

1. Prognose rechnen (Schritt 4) – daraus entstehen die Einsatzvorschläge und damit die **Abnehmer** mit Wasserbedarf.
2. Reiter **„Wasser“** öffnen. Oben steht der Pflichthinweis des Moduls, darunter Zeitverlauf, Becken, Kennzahlen,
   Engpassdiagnose und die Fahrzeugtabelle. Fehlen Grundlagen (keine Prognose, keine OSM-Daten, keine Entnahmestelle,
   kein Geländemodell), steht das als Hinweis **über** dem Modul – es werden keine Daten erfunden.
3. **Zeitregler** (0–6 h, 1-min-Schritte): Schieber ziehen oder „Start“ mit 1× / 10× / 60× (bezogen auf Echtzeit;
   60× = 1 Stunde Simulation je Minute). Fahrzeuge bewegen sich auf der Karte, Becken zeigen ihren Füllstand in Prozent
   (roter, blinkender Rand = leer), die Diagramme einen Zeitcursor.
4. **Becken bearbeiten**: „Becken hinzufügen“ und dann auf die Karte tippen, Becken ziehen (verschieben) oder im
   Marker-Menü löschen. Jede Änderung rechnet den Plan neu (wenige Millisekunden) und wird protokolliert
   (`wasser_becken` mit Defizit vorher/nachher). „Automatisch neu setzen“ verwirft die manuellen Becken.
5. **Kartenebenen** (Ebenenschalter rechts oben): „Pufferbecken (Wasser)“, „Schlauchleitungen (Wasser)“,
   „Pendelrouten (Luftlinie)“, „Wasserfahrzeuge (Zeitverlauf)“ und „Wasser: Entnahmestellen + Abnehmer (Modul)“.
   Die Modul-Ebene der Entnahmestellen wird beim Öffnen des Reiters eingeschaltet und ersetzt dabei die Ebene
   „Wasserentnahmestellen“ der App (dieselben Punkte, dort liegt das Bearbeiten/Verifizieren); beim Verlassen des
   Reiters wird zurückgeschaltet.
6. **Entnahmestellen** kommen aus denselben Punkten wie bisher: OSM (ungeprüft, gestrichelter Rand und „?“) plus die
   von Hand gesetzten (Werkzeug „Entnahmestelle setzen“, als verifiziert markiert; seit 0.9.8 mit Wahl der Art, seit 0.9.9 mit automatischer Neuberechnung der Vorschläge). Symbole: eckig = Hydrant,
   rund = offenes Gewässer/Saugstelle, gefüllt = Behälter/Teich, gepunktet = Typ offen.
7. **Export/Ausdruck**: Der GeoJSON-Export enthält zusätzlich `pufferbecken`, `schlauchleitung`, `pendelroute`,
   `wasserabnehmer` und bei jeder `entnahmestelle` die Einstufung des Moduls (`ergiebigkeit_lpm`, `grundlage`,
   `annahme_ohne_beleg`). Schlauchleitungen und Pendelrouten sind im Export ausdrücklich als **Luftlinien** markiert.
   Im Ausdruck werden die Bedienelemente der Zeitachse ausgeblendet, Kennzahlen und Diagnose bleiben.

### Modellansatz

- **Abnehmer**: jedes vorgeschlagene Fahrzeug mit Löschaufgabe (Riegel, Auffanglinie und Verstärkung → `Riegel`,
  Flankensicherung, Objektschutz) mit **seiner eigenen Bereitschaftszeit**; der Bedarf beginnt erst ab dieser Zeit.
  Bedarf je Fahrzeug: Riegel/Flanke 2 × 150 l/min, Objektschutz 2 × 100 l/min (Annahmen).
- **Pufferbecken**: Abnehmer innerhalb von 400 m bilden eine Gruppe; je Gruppe Bedarf / 600 l/min Becken (höchstens 4),
  Standort 80 m hinter dem Schwerpunkt vom Brand weg, auf einem befahrbaren Weg (OSM), mit 100 m Abstand zur
  „möglich“-Zone des Prognosezeitraums. Volumen 5.000 l (Faltbehälter, Vorgabe).
- **Versorgung je Becken**: bis 600 m Schlauchweg (Luftlinie × 1,2) eine **Förderstrecke** – Druckbedarf aus Reibung
  (ca. 1 bar je 100 m bei 800 l/min, quadratisch mit dem Durchfluss) und Höhe (0,1 bar je Meter, höchster Punkt aus dem
  DGM 25 m), Pumpen gleichmäßig verteilt, 8 bar Ausgangsdruck, 1,5 bar Mindesteingangsdruck. Sonst (oder zusätzlich)
  **Pendelverkehr**.
- **Pendelverkehr**: Umlauf = Anfahrt + Füllen + Fahrt + Entleeren + Rüst- und Wartezeiten; 25 km/h auf der Straße,
  10 km/h auf Wald-/Wirtschaftswegen, Umwegfaktor 1,3. Warteschlangen (FIFO) an der Entnahmestelle (ein Füllplatz je
  Hydrant, zwei an offenen Gewässern) **und am Becken (drei gleichzeitige Einspeisestellen, Festlegung des Auftraggebers vom 29.11.2026; bis 0.9.0 eine)**.
- **Fahrzeugauswahl**: Großtanker zuerst (TW/LTW/WLF oder ≥ 8.000 l), dann TLF, dann sonstige; innerhalb nach
  geschätzter Lieferleistung, dann Anfahrt. **Ausgeschlossen** (Vorgabe Auftraggeber): Fahrzeuge der Kommune
  Neunkirchen-Seelscheid, Pflichtfahrzeuge, Grundschutzfahrzeuge an den Gerätehäusern, Fahrzeuge ohne Löschwasser oder
  ohne bekannten Tank, Anfahrt über 90 min – und die Abnehmer selbst. Jeder Ausschluss steht mit Grund im Reiter.
  **Seit 0.9.1 (Festlegung Auftraggeber 29.11.2026, Rollentrennung): Fahrzeuge mit einer Rolle im Reiter „Lage“ – Einsatzaufgabe, Grundschutz, Verstärkung/Flanke oder Bereitstellungsraum – sind hier gesperrt und werden mit ihrer Rolle als Grund genannt.** Bis 0.9.0 blieben Bereitstellungsraum und die Vorschläge „Wasserversorgung“ verfügbar; dasselbe Fahrzeug stand dann in zwei Rollen.
- **Simulation**: 1-min-Schritte über 6 h, deterministisch (keine Zufallszahlen). Ergebnis: Füllstand, Zufluss und
  Verbrauch je Becken, Zustand und Ladung je Fahrzeug, Auslastung und Wartezeiten je Entnahmestelle, Kennzahlen im
  eingeschwungenen Zustand (letzte 60 min) und eine Engpassdiagnose im Klartext („Entnahmestelle X überlastet“,
  „zusätzlich 2 Tanker“). Bleibt ein Defizit, plant das Modul bis zu 6-mal nach (mehr Pendelfahrzeuge bzw. ein
  zusätzliches Becken) und übernimmt nur Verbesserungen.

### Annahmen (Auswahl) und Grenzen

Vollständig mit Herkunft und Prüfstatus in [docs/assumptions.md](docs/assumptions.md), Abschnitt „Wasserversorgung“;
jede Zahl steht in `js/water-params.js` (`PARAMS.wasser`).

- **Drei Fahrzeuge können gleichzeitig in ein Becken einspeisen** (`becken.maxEntleerer: 3`) – **Festlegung des
  Auftraggebers vom 29.11.2026**, überholt: 1 (Annahme bis 0.9.0, dort mit rund 23 % Wartezeitanteil der größte
  modellierte Engpass). Gemessen in einer beckenbegrenzten Kontrolllage: Lieferung 813 → 1.200 l/min, Wartezeitanteil
  am Becken 42,1 % → 11,6 %. In der synthetischen E2E-Lage bleibt die Wirkung aus, weil dort die **Entnahmestelle**
  der Engpass ist (65–87 % Wartezeit) – nicht das Becken. Begrenzend ist dann zusätzlich das **Beckenvolumen**
  (5.000 l), nicht die Zahl der Einspeisestellen.
- **Becken ohne Abnehmer**: Die Dimensionierungsregel (Bedarf / 600 l/min je Gruppe) kann mehr Becken erzeugen, als die
  Zuordnung „Abnehmer → nächstes Becken“ nutzt. Solche Becken werden **nicht stillschweigend eingeplant**, sondern als
  **„Reservestandort“** gekennzeichnet (gestrichelt auf der Karte, eigener Hinweis in der Liste, `rolle` im Export);
  sie bekommen keine Versorgung und keine Pendelfahrzeuge. Ob sie aufgebaut werden, entscheidet die Einsatzleitung.
- **Ergiebigkeit der Entnahmestellen**: Hydrant ohne Angabe 800 l/min, nach Durchmesser gestaffelt 600–1.600 l/min;
  Löschteich/-behälter ohne Angabe 100 m³; offene Gewässer nach Fläche/Typ als „ausreichend“ oder „unsicher“
  eingestuft. Alles Annahmen ohne Löschwasserkataster; OSM-Punkte sind **ungeprüft** (Lage, Existenz, Ergiebigkeit).
- **Keine Wege, nur Luftlinien**: Pendelrouten und Schlauchleitungen auf Karte und im Export sind Luftlinien; die
  Fahrzeit ist Luftlinie × 1,3 ÷ Geschwindigkeit. Steigungen, Engstellen, Wenden und Gegenverkehr fehlen.
- **Ohne OSM-Daten** rechnet das Modul weiter, aber: keine Entnahmestellen (es werden **keine erfunden**), keine
  Befahrbarkeitsprüfung der Beckenstandorte, keine Wald-/Wirtschaftswege. Der Reiter sagt das deutlich und verweist auf
  „OSM-Daten laden“ bzw. „Entnahmestelle setzen“. **Ohne Geländemodell** wird die Höhe der Förderstrecke nicht geprüft.
- **Nicht modelliert**: Pumpenkennlinien (fest 8 bar), zwei parallele B-Leitungen, Besatzung/Atemschutz/Ablösung nach
  6 h, Verfügbarkeit und Transport der Faltbehälter, Untergrund und Platzbedarf am Beckenstandort, Wasserentnahme aus
  dem Netz mit Rückwirkung auf die Versorgung, Löschmittelzusätze.
- **Offene Fragen an die Feuerwehr** (Auszug, vollständig in docs/assumptions.md): Löschwasserkataster und
  Hydrantenergiebigkeit, Füllrate der Großtanker ohne eigene Pumpe, Entleerrate und Zahl der Einspeisestellen je
  Becken, Wasserbedarf und Einsatzanteil je Riegelfahrzeug, Zahl verfügbarer Faltbehälter, Standortkriterien,
  Grenze Schlauch/Pendelverkehr, Pendelgeschwindigkeiten, Darstellung nach taktischen Zeichen, Ablösung nach 6 h.

## Trockenheit und Vorgeschichte des Wetters

Neu in 0.9.0. Abschnitt 2b im Reiter „Lage“ (bewusst **kein sechster Reiter**: ein weiterer Reiter bricht auf dem
Tablet im Hochformat um). Rechenkern `js/fuelhistory.js` (DOM-frei, deterministisch), Oberfläche
`js/fuelhistory-ui.js`, Parameter `js/fuelhistory-params.js` (`PARAMS.trockenheit`).

![Abschnitt „Trockenheit / Vorgeschichte des Wetters“ mit Ampel, Diagramm und Kennzahlen](docs/screenshot-trockenheit.png)

### Bedienung

- **„Vorgeschichte laden“** holt die Vergangenheit über einen **zweiten** Open-Meteo-Abruf (`past_days`), unabhängig
  vom Wetterabruf in Abschnitt 2. Die Zahl der **Vortage ist einstellbar (30 – 60, Vorgabe 60)**.
- **Schalter „Vorgeschichte einbeziehen“**: aus = Rechnung wie ohne dieses Modul (Vergleichsrechnung, bitgenau).
- **Trockenheitsampel** (grün/gelb/rot, zusätzlich mit Muster, nicht nur Farbe) mit FWI-Zahl und Klassenbezeichnung.
- **Diagramm**: Niederschlag je Tag (Balken) und tote Brennstofffeuchte 1 h / 10 h / 100 h (Linien) über den
  gewählten Zeitraum, die **letzten 7 Tage hervorgehoben**.
- **„Kennzahlen und Rechenweg“** (aufklappbar): Tage seit Regen ≥ 1 mm und ≥ 5 mm, Niederschlagssummen 7/30/60 Tage,
  längste Trockenstrecke, Feuchten 1 h/10 h/100 h, Feuchte der FFMC-Schicht als unabhängige Gegenprobe,
  Lebendfeuchte, FFMC, DMC, DC, ISI, BUI, FWI, Dürre-Anteil, die wirksamen Kopplungsfaktoren und die Startwerte.
- **Zeile über dem Bedienfeld**: Quelle, Zeitstempel, **Datenalter**, Zahl der ausgewerteten Vortage, Stunden- und
  Mittagswerte, Basisfeuchten. Älter als 12 h = Hinweis, älter als 48 h = Warnung „veraltet“.
- **Manuelle Ersatzeingabe** (aufklappbar): Tage seit Regen ≥ 1/5 mm, Regen 7/30 Tage, Temperatur und rF mittags.
  Daraus wird eine **synthetische** Reihe erzeugt, die überall als solche gekennzeichnet ist.
- Jede Auswertung schreibt einen Protokolleintrag `trockenheit`; die Kennzahlen stehen auch im GeoJSON-Export
  (an der Brandfläche und an den Prognoseflächen) und im Ergebnisblock der Prognose.

### Modellansatz

1. **Tote Brennstofffeuchte** je Stunde: Gleichgewichtsfeuchte nach **Simard (1968)** (dieselbe Funktion wie bisher
   in `js/model.js`), exponentielle Annäherung mit den Zeitkonstanten 1 h / 10 h / 100 h, danach Regenbenetzung
   (eigene Annahme, je Klasse begrenzt auf eine Sättigung).
2. **Lebende Brennstofffeuchte**: Monatswerte für Kraut und Gehölz (Annahme), Dürre-Abschlag über den Drought Code.
3. **FWI-System nach Van Wagner (1987)** aus den Mittagswerten (12 Uhr Lokalzeit, Niederschlagssumme der
   vorangegangenen 24 h): FFMC, DMC, DC, ISI, BUI, FWI, DSR – in der Fassung von `cffdrs`/`xclim`.
   **Verifiziert gegen `xclim` 1.0.0** über 150 synthetische Tage: größte absolute Abweichung FFMC 2,8·10⁻¹⁴,
   DMC 0, DC 0, ISI 4,0·10⁻¹⁵, BUI 0, FWI 5,7·10⁻¹⁴ (Referenz `tests/fixtures/fwi_xclim.json`).
4. **Kopplung an die Prognose** (alles begrenzt, alle Grenzen Annahmen):
   - Die Basisfeuchte je Prognosestunde ersetzt die bisherige Herleitung, höchstens ± 6 / 8 / 12 %-Punkte
     (1 h / 10 h / 100 h) davon entfernt; jede Begrenzung wird gemeldet. Lebendfeuchte ± 60 %-Punkte.
   - Der Dürre-Anteil (aus dem BUI, 40 → 120) skaliert die **Reaktionsintensität** und damit die Ausbreitungsrate
     um höchstens **× 1,20**. Begründung: Bei Dürre trocknen tiefere Streu- und Totholzschichten mit und werden in
     der Flammenfront umgesetzt. (Der Alternativmodus „Brennstoffmenge“ ist vorhanden, aber nicht voreingestellt:
     mehr Grobbrennstoff bei gleicher Brennstofftiefe erhöht die Packungsdichte, die Rate kann dadurch *sinken*.)
   - Ein Teil der Krautbeladung wird bei hohem BUI als **toter** Feinbrennstoff gerechnet („Vergilben“, bis 50 %).
   - Die **Ensemble-Spannweite** der toten Feuchte wird bei Dürre breiter (bis × 1,6), bei manueller Ersatzeingabe
     mindestens × 1,4 und **ohne Vorgeschichte × 1,8**. Die Zufallsfolge bleibt dabei unverändert.
5. **Reihenfolge, keine doppelte Austrocknung**: Feuchte(Zelle, Stunde) = Basisfeuchte aus der Vorgeschichte
   (flächig gleich) + Ensemble-Streuung + Expositionskorrektur aus `js/terrain.js` (unverändert aus 0.4.0,
   ± 3 %-Punkte). Die Vorgeschichte liefert **nur** die Basis; der Dürre-Faktor wirkt auf die Rate, nicht noch
   einmal über die Feuchte.

### Gemessene Wirkung (synthetische Szenarien, gleiches Einsatztagwetter)

| | 60 Tage trocken | 60 Tage nass | ohne Vorgeschichte |
|---|---|---|---|
| Feuchte 1 h / 10 h / 100 h | 6,7 / 9,2 / 8,9 % | 10,7 / 15,1 / 20,1 % | 6,1 / 7,1 / 8,1 % |
| Lebendfeuchte Kraut | 54 % | 80 % | 90 % (fest) |
| FFMC / DMC / DC | 91,6 / 210 / 487 | 82,4 / 9 / 153 | – |
| BUI / FWI | 210 / 40,3 („sehr hoch“) | 15 / 3,7 („sehr gering“) | – |
| Kopffeuerrate Mischwald (FM8) | 0,30 m/min | 0,19 m/min | 0,26 m/min |
| Kopffeuerrate Grasland (FM1) | 29,2 m/min | 8,8 m/min | – |
| Referenzfläche nach 6 h | 0,69 ha | 0,31 ha | 0,50 ha |

Der große Unterschied beim Grasland kommt daher, dass FM1 eine Extinktionsfeuchte von nur 12 % hat – das ist eine
Eigenschaft des Rothermel-Modells, keine Eigenschaft dieses Moduls. Die 1-h-Klasse läuft innerhalb des 6-h-Horizonts
auf die Gleichgewichtsfeuchte der Prognosestunden zu; der bleibende Effekt kommt aus der 10-h- und 100-h-Klasse,
der Lebendfeuchte, dem Dürre-Faktor und der Ensemble-Spannweite.

### Quellenlage – wichtig

- **Belegt**: FWI-Gleichungen (Van Wagner 1987, Fassung `cffdrs`/`xclim`, gegen `xclim` geprüft), `past_days` und
  Archiv-API von Open-Meteo (heruntergeladene Doku), Daten unter CC BY 4.0, Mittagswert-Definition des FWI.
  Abweichung zur Originalschrift: Faktor 1·10⁻⁴ statt 1·10⁻⁶ in der DMC-Trocknungsrate (wie `cffdrs`/`xclim`).
- **Nicht belegt / Annahme**: Regenbenetzung der toten Klassen, Lebendfeuchte-Monatswerte, Dreistufung der Ampel,
  alle Kopplungsgrenzen. Die FWI-Klassengrenzen (5,2 / 11,2 / 21,3 / 38,0 / 50,0) sind bei EFFIS gebräuchlich, die
  **Primärquelle wurde nicht eingesehen**.
- **Open-Meteo ist nur für nichtkommerzielle Nutzung frei** (< 10.000 Abrufe/Tag). Ob der Einsatzbetrieb einer
  Feuerwehr darunter fällt, ist **ungeklärt** und vor einem Einsatz zu klären (betrifft auch den bisherigen
  Wetterabruf).
- Der Abruf wurde **nicht gegen den echten Dienst geprüft** (in der Entwicklungsumgebung gesperrt); URL-Bau,
  Auswertung, Zwischenspeicher und Fehlerwege sind gegen einen Mock getestet.

### Grenzen

- **Der DC-Startwert ist die größte Unsicherheit**: Der Drought Code ist ein Summenspeicher und wird nur von Regen
  über 2,8 mm gesenkt. Nach 60 trockenen Tagen unterscheiden sich die Startwerte 85/6/15 und 60/60/150 noch um
  **121 DC-Punkte** (DMC 8,1; FFMC 0). Die **Überwinterung des DC** (Van Wagner/Lawson) ist nicht umgesetzt – im
  Frühjahr ist der DC deshalb besonders unsicher.
- **Das FWI-System ist für kanadische Nadelwälder kalibriert und für deutsche Mischwälder nicht validiert.**
  Die Trockenheitsampel ist **keine amtliche Waldbrandgefahrenstufe**; der DWD-Waldbrandgefahrenindex (WBI) ist
  nicht angebunden und nicht abgeglichen.
- **Punktwetter** aus einem Modellgitterpunkt, keine Messung am Brandort; Niederschlag ist dort besonders unsicher.
- Keine Schneedecke, kein Frostboden, keine Feuersaison-Logik (Winterwerte sind nicht aussagekräftig), kein
  Bodenwasser-/Verdunstungsmodell, kein 1000-h-Brennstoff, keine Humusauflage als eigene Klasse, keine Beschattung
  durch den Bestand (Waldinnenklima ist feuchter als die Freifläche).
- Vorgeschichte und Dürre gelten **für das ganze Rechengebiet gleich**; nur die Expositionskorrektur unterscheidet
  Zellen. Keine Validierung an realen Bränden.

### Offene Fragen an die Feuerwehr

1. Darf die Trockenheitsampel im Einsatz gezeigt werden, solange sie **keine** amtliche Gefahrenstufe ist – oder
   soll stattdessen der DWD-WBI angebunden werden (und über welche Schnittstelle)?
2. Welche FWI-Klassengrenzen und welche Ampelzuordnung sollen gelten (EFFIS-Werte bestätigen oder ersetzen)?
3. Wie stark darf die Vorgeschichte das Lagebild verschieben? Sind ± 6 / 8 / 12 %-Punkte Feuchte, × 1,20 auf die
   Rate und × 1,6 auf das Unsicherheitsband angemessen?
4. Welcher DC-Startwert gilt zu Saisonbeginn, und soll eine Überwinterungsregel umgesetzt werden?
5. Gibt es Messwerte zur Brennstofffeuchte (Forst, Landesbetrieb Wald und Holz NRW), gegen die das Modell geprüft
   werden kann – insbesondere zur Regenbenetzung und zur Lebendfeuchte?
6. Soll die Vorgeschichte beim Start automatisch geladen werden (Datenvolumen im Feld: 60 Tage ≈ 300–500 kB) oder
   nur auf Knopfdruck wie jetzt?
7. Darf Open-Meteo im Einsatz genutzt werden, oder ist ein vertraglich abgesicherter Dienst nötig?

## Karten-Interaktion (Windpfeil, Fahrzeuge ziehen)

Neu in 0.8.0. **Kein eigener Reiter**: der Windpfeil liegt als Leaflet-Control unten links auf der Karte (über
Maßstab und Zoomknöpfen, die Werkzeugleiste oben links bleibt unberührt), das Ziehen nutzt den vorhandenen Reiter
„Fahrzeuge“ und die Karte. Von Hand gesetzte Fahrzeuge erscheinen unter den Einsatzvorschlägen (Abschnitt 5).

### Windpfeil

* **Drehen** durch Ziehen am Pfeilkopf – Maus, Finger und Stift laufen über denselben Codeweg (Pointer Events).
  Je weiter weg vom Drehpunkt gezogen wird, desto feiner die Auflösung (langer Hebel, für Handschuhe).
  Rastung 5°, mit Umschalttaste oder Schalter „Feinmodus“ 1°.
* **Stärke** an einem eigenen großen Regler (Vorgabe), damit nicht beide Werte gleichzeitig verstellt werden.
  Optional „Stärke beim Ziehen mitändern (Radius)“.
* **Tastatur** nur am fokussierten Pfeil (`role="slider"`, `tabindex="0"`), **keine globalen Kürzel**: Pfeiltasten
  Richtung/Stärke, Umschalt = fein, Bild auf/ab = 45°, Pos1/Ende = 0/Maximum, `0` = zurück auf echtes Wetter.
* **Richtung = Richtung, AUS der der Wind weht**; der Pfeil zeigt in Strömungsrichtung. Gesetzt wird der
  **synoptische 10-m-Wind**; die Geländekorrektur (0.4.0) rechnet unverändert darauf.
* **Zeitplan …**: Stützstellen (ab Uhrzeit, Richtung, Stärke, optional Böen). Vor der ersten Stützstelle gilt das
  echte Wetter bzw. die Pfeileinstellung, dazwischen wird linear interpoliert (Richtung über den kürzeren
  Winkelweg), nach der letzten wird deren Wert gehalten (Annahme). Böen ohne Angabe werden aus dem echten Wetter
  abgeleitet, mindestens Mittelwind (Annahme, gekennzeichnet).
* **Kennzeichnung der Überschreibung**: rote Marke „manuell überschrieben“ am Pfeil, „*“ je betroffener Stunde in der
  Wettertabelle, Warnzeile über der Tabelle, Warnung im Prognoseergebnis, Protokolleintrag `wind_manuell` und
  `wind_manuell`/`wind_text`/`ueberschriebene_stunden` im Eintrag `prognose`, Eigenschaften `wind_*` im GeoJSON.
  **„Zurück auf echtes Wetter“** nimmt alles zurück.
* **Neuberechnung**: ca. 300 ms nach der letzten Änderung (`PARAMS.interaktion.wind.debounceMs`) startet eine neue
  Prognose mit Fortschrittsbalken und Knopf „Abbrechen“; eine noch laufende Rechnung bricht nach einem
  Ensemble-Lauf ab. „Prognose berechnen“ bleibt unverändert daneben bestehen.

### Szenario-Vergleich A/B

Der vorhandene Vergleich bleibt; ergänzt wurden eine **Kennzahlentabelle** (Fläche je Horizont, Hauptrichtung,
Objekte, jeweils mit Differenz B − A) und der Knopf **„Karte: A und B“**, der beide „möglich“-Konturen gleichzeitig
zeichnet – A durchgezogen, B gestrichelt, also **ohne Farbe unterscheidbar**.

### Fahrzeuge per Drag & Drop

* Im Reiter „Fahrzeuge“ steht in jeder Zeile ein Griff `⠿`. Damit lässt sich das Fahrzeug auf die Karte ziehen
  (Maus, Finger, Stift; Ziehpunkte ≥ 52 px, `touch-action: none` nur auf den Ziehflächen).
* **Hilfslinien während des Ziehens** mit Zahlen: Abstand zur „möglich“-Zone zum Prüfzeitpunkt und zum 1-h-Bereich
  (Kreis mit diesem Radius – der kürzeste Weg dorthin wird nicht gesucht, das wäre eine Scheingenauigkeit),
  Lotlinie zur nächsten Riegelstellung mit Entfernung, Linie zur nächsten Entnahmestelle.
* **Beim Ablegen** prüft die App den Standort mit derselben Funktion wie die Vorschläge
  (`Suggest.checkPosition`): Front („möglich“) am Standort, frühester einzelner Lauf, Einsatzbereitschaft des
  Fahrzeugs, Mindestabstand zum 1-h-Bereich. Die Warnung nennt die Zahlen („Front erreicht die Position nach X min,
  Einsatzbereitschaft erst nach Y min“). **Platzieren bleibt immer erlaubt**, die Warnung geht ins Protokoll.
  Seit 0.9.13 zählt Feuer in einer Nachbarzelle (25 m) mit, und die Prüfung läuft nach **jeder neuen Prognose** erneut.
* **Zuordnung zur Riegellinie** innerhalb von 150 m (Annahme). Die Linie wird höchstens 300 m je Ende verlängert oder
  höchstens 60 m quer verschoben – und **nur**, wenn jede Rasterzelle der geänderten Linie das Kriterium aus
  `js/suggest.js` (`Suggest.lineCellsOk`, dieselbe Funktion wie in `evalCells`) weiter erfüllt. Ist keine Stufe
  sicher, bleibt die Linie unverändert, mit Begründung. Eine angepasste Linie wird **automatisch gesperrt**, sonst
  würde der nächste `Suggest.compute` sie aus den OSM-Kandidaten neu erzeugen.
* **Sperre, Entfernen, Rückgängig**: Von Hand gesetzte Fahrzeuge sind gesperrt (Annahme) und werden von „Vorschläge
  neu berechnen“ nicht umgesetzt; der Unterschiedstext nennt sie. Zurückziehen in die Liste oder „Entfernen“ nimmt
  sie weg, „Rückgängig“/„Wiederherstellen“ arbeitet mit flachen Schnappschüssen (Tiefe 20) und umfasst **nur** die
  von Hand gesetzten Fahrzeuge – Windänderungen und Linienanpassungen sind nicht umkehrbar.

### Offene Fragen an die Feuerwehr

1. Sind die Zahlen der Bedienung brauchbar: Rastung 5° (fein 1°), Zuordnungsradius 150 m, Verlängerung ≤ 300 m je
   Ende, Querverschiebung ≤ 60 m, Sperre beim Ablegen?
2. Ist die Entprellung von 300 ms richtig? Auf dem Tablet dauert eine Ensemble-Rechnung 0,5–1 s; zu häufige Abbrüche
   wären störend, eine längere Wartezeit träge. **Am Gerät zu messen.**
3. Beim Anpassen einer Riegellinie werden die geometrischen Kriterien „quer zur Hauptausbreitungsrichtung“ und „vor
   der Front“ **nicht erneut** geprüft (die Achse ändert sich durch Verlängerung auf der eigenen Achse und eine
   Querverschiebung ≤ 60 m praktisch nicht). **Annahme, zu bestätigen.**
4. Soll eine angepasste Linie automatisch gesperrt werden (so umgesetzt) oder beim nächsten Neuberechnen verworfen?
5. Soll der Windpfeil bei aktivem Zeitplan eine kleine Zeitleiste zeigen (ein Pfeil je Stunde)?
   `Windrose.timeline()` liefert die Daten, die Anzeige fehlt noch.
6. Welche Wind-Obergrenze ist sinnvoll (hier 120 km/h) und sollen Böen getrennt eingebbar bleiben?

## Rückzugsflächen und Fluchtwege

Neu in 0.7.0. Abschnitt **6 „Rückzugsflächen und Fluchtwege“** im Reiter „Lage“ (bewusst **kein eigener Reiter**: ein
sechster Reiter bricht auf dem Tablet im Hochformat in die zweite Zeile um, und die Flächen gehören fachlich zu den
Einsatzvorschlägen). Die Prüfung läuft am Ende von `computeSuggestions()`, also bei **jeder** Neuberechnung
(Prognose, „Vorschläge neu berechnen“, Fahrzeug auf der Karte verschieben, Fläche verwerfen). Flächen und Wegenetz stehen seit
0.9.15 schon vorher fest, weil die Standortwahl sie braucht (`rueckzugsGrundlage()` in `js/app.js`).

### Bedienung

* **Tabelle „Rückzugsflächen“**: je Fläche Art, Status (`geeignet` / `bedingt geeignet` / `ungeeignet`), Größe in ha,
  freier Radius (größter einbeschriebener Kreis) gegen Soll-Radius, Flammenlänge, Begründung, Randbrennstoff, Hang,
  Wind, Faktor Δ und – wenn aus OSM bekannt – die Zufahrt. Knopf **„verworfen“/„aufnehmen“** je Zeile; verworfene
  Flächen werden durchgestrichen, nicht mehr als Fluchtziel verwendet, bleiben über Neuberechnungen hinweg verworfen
  und erscheinen im Protokoll (`safearea_verworfen`). Mit OSM-Daten berechnet die App danach die Vorschläge neu (seit 0.9.15). Der Flächenname ist ein Knopf und zentriert die Karte.
* **Tabelle „Fluchtwege je Fahrzeug“**: Fahrzeugweg und Fußweg in Minuten, Strecke, Anstieg, Zeit bis zur
  „möglich“-Front und **Reserve**. Reserve = Front − (Fluchtzeit + Puffer 15 min). Status `kritisch` bei Reserve ≤ 0
  oder fehlendem Fluchtweg, `knapp` unter 10 min, sonst `ok`.
* **Karte**: zwei abschaltbare Ebenen **„Safe Areas“** (Flächen in Statusfarbe, gestrichelter Sicherheitskreis mit dem
  Soll-Radius, Beschriftung „Art · ha · r frei/Soll“) und **„Fluchtwege“** (Linie mit Richtungspfeilen zur Fläche,
  Fahrzeug durchgezogen, Fuß gestrichelt, kritisch dick und rot, dazu ein Schild „Rückzug!“ am Standort). Die Legende
  hängt unter der Kartenlegende. Die Beschriftungen laufen durch die vorhandene Label-Entzerrung aus `js/app.js`.
* **Warnung**: kritisch erscheint zusätzlich oben bei den Einsatzvorschlägen (rote Warnzeile), an der Fahrzeugkarte und
  im Tooltip des Fahrzeugmarkers – jeweils mit den Zahlen des Rechenwegs.
* **Export**: GeoJSON um `rueckzugsflaeche` (Polygon mit `status`, `radius_frei_m`, `radius_soll_m`,
  `flammenlaenge_m`, `faktor_hang_wind`, `verworfen`, `begruendung`) und `fluchtweg` (LineString mit `art`,
  `fluchtzeit_min`, `reserve_min`, `warnung`) erweitert. Protokolleintrag `safearea` mit Flächen, Fluchtwegen,
  Warnungen, Hinweisen und der Quellenliste; er geht wie alle Einträge in die SHA-256-Hashkette ein.

### Modellansatz

1. **Flammenlänge** am Flächenrand: Feuerlinienintensität aus dem vorhandenen Rothermel-Kern (`js/model.js`) für die
   ungünstigste Wetterstunde im Prognosehorizont, daraus die Flammenlänge **L = 0,0775 · I^0,46** (Byram 1959,
   metrische Form nach Alexander 1982). Maßgeblich ist die ungünstigste Brennstoffklasse mit mindestens 5 % Anteil am
   Flächenumfang; bei Flächen mit eigener Brandlast zusätzlich deren Klasse.
2. **Soll-Radius** = 6 × Flammenlänge × Δ (**Festlegung des Auftraggebers vom 29.11.2026**, gestützt auf Page & Butler
   (2017); überholt: 4 × Flammenlänge nach Butler & Cohen (1998), verwendet bis Version 0.9.0. Eine belegte deutsche
   Vorgabe mit Zahlen gibt es nicht), mindestens 10 m, zuzüglich 3,048 m je 20 Einsatzkräfte und 1,524 m je
   Fahrzeug (gerechnet wird mit einer Gruppe und einem Fahrzeug je Standort). Δ = (1 + 7,5 · tan Hang) ·
   (1 + 0,6 · Wind / 16,09 km/h), begrenzt auf 1 bis 10.
3. **Kandidatenflächen** aus OSM (Gewässer, Steinbruch, Parkplatz, Sportfläche, Hoffläche, Acker, Grünland) und aus der
   gezeichneten Brandfläche („the black“, 30 min nach Durchzug der Front – Annahme). Flächen mit eigener Brandlast im
   Ausbreitungsbereich werden ausgeschlossen. Maß für „groß genug“ ist der **größte einbeschriebene Kreis**
   (Chamfer-Distanz), nicht die Fläche in ha: ein langer schmaler Streifen ist keine Sicherheitsfläche. Ab 70 % des
   Soll-Radius lautet der Status „bedingt geeignet“.
4. **Fluchtwege** per Dijkstra über das 25-m-Raster: mit dem Fahrzeug nur auf befahrbaren Zellen (Straße 40 km/h, Weg
   20 km/h, bergauf verlangsamt), zu Fuß über alle passierbaren Zellen nach Tobler (1993), abseits der Wege × 0,6.
   Dazu 2 min Reaktionszeit. Ziel ist der Kernbereich einer Fläche (Randabstand ≥ Soll-Radius).
5. **Warnung** gegen `result.tPossible` am Standort (Zeit, ab der die Zelle in mindestens 10 % der Ensemble-Läufe
   erreicht ist).

### Quellenlage – wichtig

* **Es gibt keine belegte deutsche Vorgabe mit Zahlen.** In Deutschland gilt **LACES**; die eingesehenen deutschen
  Regelwerke (Taschenkarte 423 und Fachinfo 312 der Staatlichen Feuerwehrschulen Bayern, Taschenkarte Vegetationsbrand
  BKS-Portal RLP) beschreiben den Sicherheitsbereich nur **qualitativ** („frei von Brandlast, keine Gefährdungen“).
  Eine zahlenmäßige Mindestgröße wird dort nicht genannt.
* Die Dimensionierung stützt sich deshalb vollständig auf **US-Literatur**: Butler & Cohen (1998)
  doi:10.1071/WF9980073 (Radius ≥ 4 × Flammenhöhe, 7,0 kW/m², ebenes Gelände, „breiter als 20 m“ – **der Faktor 4 ist
  seit 0.9.1 nicht mehr maßgeblich**, der Mindestradius von 10 m aus derselben Quelle gilt weiter), Butler (2014)
  doi:10.1071/WF13021 (Überblick, vorläufige Regel SSD = 8 · Δ · Vegetationshöhe) und Page & Butler (2017)
  doi:10.1071/WF16213.
* **Laut Page & Butler (2017) ist die Vierfach-Regel eher zu klein**: für nicht tödliche Verletzungen ergaben sich
  Abstände beim 1–2-, 6–7- bzw. 12–16-fachen der früheren 4×-Regel (Timber/Brush/Grass). **Auf diesen Befund stützt
  sich die Festlegung des Auftraggebers vom 29.11.2026 auf 6 × Flammenlänge**; 6 ist die Untergrenze des dort
  berichteten Bereichs.
* **Butlers Zuschlagstabelle für Δ konnte nicht im Original geprüft werden** (nwcg.gov, fs.usda.gov und weitere Hosts
  waren aus der Entwicklungsumgebung nicht erreichbar). Δ ist hier aus zwei Stützstellen eines Suchindex-Auszugs
  interpoliert. Vor einem Einsatz ist die Originaltabelle (IRPG bzw. Butlers Safety-Zone-App) zu beschaffen und
  dagegen zu prüfen.
* Ein **vfdb-Merkblatt mit Zahlen zu Sicherheitsbereichen wurde nicht gefunden** (MB 05-04 behandelt
  Löschwasserzusätze); ein „Waldbrandhandbuch NRW“ wurde nicht gefunden.

### Grenzen

* **Kein Routing**: Fluchtwege laufen über das 25-m-Raster (8er-Nachbarschaft). Einbahnstraßen, Durchfahrtsbreiten,
  Wendemöglichkeiten, Tragfähigkeit von Brücken und Gegenverkehr sind nicht berücksichtigt.
* **Rauch, Sicht und Hitze unterwegs** werden nicht modelliert. Seit 0.9.12 wird der Weg gegen die „möglich“-Front geprüft
  (Umkreis 25 m, 15 min Puffer); ein Weg, der in größerem Abstand am Feuer entlangführt, wird aber nicht schlechter bewertet.
* Flammenlänge statt Flammenhöhe (konservativ, aber nicht identisch mit der Quelle); der Wind wirkt über Rothermel
  **und** über Δ und wird dadurch möglicherweise doppelt gezählt.
* Kein Kronenfeuer, kein Flugfeuer, kein Totholz; Gewässertiefe, Ufer und Zugänglichkeit werden nicht geprüft.
  Mehrere Fahrzeuge auf derselben Fläche werden beim Platzbedarf nicht addiert.
* Die abgebrannte Fläche wird aus der **gezeichneten** Brandfläche abgeleitet, nicht aus einer Beobachtung.
* Fahrzeuggeschwindigkeiten (40/20 km/h), Sicherheitspuffer (15 min), Reaktionszeit (2 min), „abgebrannt nach 30 min“,
  Mindestgröße (4 Zellen) und Suchradius (3.000 m) sind **Annahmen ohne Beleg**.

### Offene Fragen an die Feuerwehr

1. Welche Mindestgröße eines Sicherheitsbereichs gilt bei Ihnen – gibt es eine Dienstvorschrift, Taschenkarte oder
   Fachempfehlung **mit Zahlen**? Falls nein: wird die US-Regel (seit 0.9.1 6 × Flammenlänge × Δ nach der Festlegung
   des Auftraggebers vom 29.11.2026; bis 0.9.0 4 ×) als Arbeitsgrundlage akzeptiert?
2. Darf der Zuschlag Δ wie hier interpoliert werden, oder wird Butlers Originaltabelle (IRPG) beschafft und verbindlich
   hinterlegt?
3. Ab wann gilt eine abgebrannte Fläche als Rückzugsfläche (hier 30 min nach Durchzug der Front)? Welche Rolle spielen
   Glutnester und Rückzündung?
4. Welche Geschwindigkeiten sind auf Wirtschafts- und Waldwegen im Rückzug realistisch (hier 20 km/h), welche auf
   Straßen (hier 40 km/h)? Mit welchem Sicherheitspuffer soll gerechnet werden (hier 15 min)?
5. Sollen Gewässer als Rückzugsfläche überhaupt vorgeschlagen werden (hier höchstens „bedingt geeignet“, weil nicht
   befahrbar)? Gilt dasselbe für Acker und Grünland, deren Erntezustand aus OSM nicht hervorgeht?
6. Mit welcher Personalstärke je Standort soll der Platzbedarf gerechnet werden (hier eine Gruppe, 9 Einsatzkräfte,
   ein Fahrzeug)?
7. ~~Soll der Rückzugsweg zeitabhängig gegen die Front geprüft werden?~~ **Seit 0.9.12 umgesetzt.** Offen: Welcher Abstand
   zum Feuer und welcher Zeitpuffer gelten unterwegs (hier 25 m und 15 min, Annahmen), und wie sind Rauch und Sicht zu bewerten?
8. ~~Wie ist ein Standort zu bewerten, von dem **nur ein Fußweg** zur Rückzugsfläche führt?~~ **Festgelegt am 24.12.2026:**
   mindestens „knapp“, auch wenn die Zeit reicht (seit 0.9.14).
9. ~~Sollen Standorte mit offenem Fahrweg bevorzugt werden?~~ **Festgelegt am 24.12.2026:** ja (seit 0.9.15). Offen: Wie weit darf
   ein Fahrzeug dafür von seinem Linienabschnitt entfernt stehen (hier bis zum Rand des Suchradius von 500 m, Annahme)?

## Änderungen in Version 0.4.2

Anlass: Rückfrage der Einsatzleitung „Warum sind nur zwei Fahrzeuge an der Front und so viele wasserführende Fahrzeuge im Bereitstellungsraum?“ Analyse und Belege in `docs/assumptions.md` (Abschnitt „Neu in 0.4.2“).

- **Grundschutz vor Reserve**: Der Grundschutz an den Gerätehäusern (Vorgabe) wird jetzt direkt nach den Einsatzaufgaben vergeben. Bis 0.4.1 verdrängte die bloße Bereitstellung/Reserve die Vorgabe, weil der Grundschutz zuletzt gerechnet wurde und jedes „eingeplante“ Fahrzeug ausschloss. Grundschutzfahrzeuge erscheinen nicht mehr im Bereitstellungsraum.
- **Auffanglinie für die zweite Bereitschaftsstufe**: Die zweite Prüfgrenze (z. B. 70 min) wurde bisher nur gezeichnet. Jetzt wird dafür eine eigene Riegelstellung gesucht, damit später eintreffende Löschzüge eine Aufgabe bekommen statt „Reserve“. Fehlt sie, wird der Grund genannt.
- **Verstärkung/Ablösung und Flankensicherung** für übrige wasserführende Fahrzeuge (Annahmen, abschaltbar über `PARAMS.suggestions`).
- **Begründung je Fahrzeug im Bereitstellungsraum** (zu spät für Riegel X, kein sicherer Standort, Aufgabe an ein früher bereites Fahrzeug vergeben, kein Löschwasser) samt Bereitschaftszeit.
- **Hinweis**: Ohne OSM-Daten wird genau EINE geometrische Ersatzlinie je Bereitschaftsstufe erzeugt; es werden keine Alternativen bewertet.
- **Kartenbeschriftungen entzerrt**: Fahrzeug-, Linien-, Prüfgrenzen- und Horizontlabel weichen sich aus (nur Anzeige, Markerposition unverändert). Screenshot: `docs/screenshot-fahrzeuge.png`.
- **Sicherheitsprüfungen unverändert**: Mindestabstand zur „möglich“-Zone, Sicherheitspuffer, Mindest-Wirkzeit, Mindestabstand zum 1-h-Bereich und Befahrbarkeitsprüfung wurden nicht aufgeweicht.

## Änderungen in Version 0.4.0

- **Geländewind (vereinfacht)**: Windfaktor je Zelle 0,5–1,4 aus Abschattung (Winstral-Sx in Windrichtung, 300 m), Kuppen-/Muldenlage (TPI, 400 m) und Luv-/Leehang; Talkanalisierung (Drehung zur Talachse aus dem Strukturtensor, gewichtet nach Taltiefe, Kohärenz und Winkel); thermischer Hangwind nur bei Wind < 12 km/h (tags 2 m/s hangaufwärts, nachts 1,5 m/s hangabwärts, Sonnenstand nach NOAA-Formeln); Glättung aller Eingangsfelder. `travelTime` nutzt je Kante lokalen Wind und lokale Feuchte; das Ensemble variiert zusätzlich die Stärke der Geländekorrektur (×0,5–1,5). Feinbrennstofffeuchte nach Einstrahlung: Südhänge tagsüber bis 3 %-Pkt. trockener, Nordhänge feuchter (eigene Annahme, keine Korrekturtabelle übernommen). Schalter im UI, Angabe in Ergebnis und Protokoll. Testfälle: im hügeligen Gelände 6-h-„möglich“-Fläche −0,5 bis −5 %, Referenzlauf −10 bis −21 % gegenüber einheitlichem Wind (tests/model.test.mjs, Diagnose).
- **Anfahrt entfernungsbasiert** statt pauschal 30 min, Bereitschaft je Fahrzeug, „zu spät für Riegel X“, Anfahrt in Liste und Tooltip („geschätzt, kein Routing“).
- **Bereitschaftsvorgabe eigene Wehr** 25/40 min nach Gemeindeteil (Vorgabe Auftraggeber), Gemeindeteil aus ALKIS-Gemarkungen (`data/gemeindeteile.json`) oder manuell; zweite Prüfgrenze (40 min + Wirkzeit) auf der Karte.
- **Pflichtfahrzeuge** und **Grundschutz** (siehe Bedienung 6).
- **Fahrzeugdaten Rhein-Sieg-Kreis**: 150 Fahrzeuge (144 wasserführende aus 19 Kommunen + 6 Nicht-Löschfahrzeuge NKS), 93 Wachen, 88 mit Koordinate. Liste filterbar (Kommune, Typ, verfügbar), sortierbar nach Anfahrt; Wachen-Marker bildschirmbezogen gruppiert (ohne Zusatzbibliothek); Import kompatibel mit dem bisherigen JSON, Synonyme für Feldnamen. Bereitstellungsraum begrenzt (max. 3 Reserve, 2 Führung, 2 Personal; Annahme). Großtanker (TW/LTW/WLF) nur Wasserversorgung, dort bevorzugt.
- **Veröffentlichung**: Kopfzeile „TESTVERSION – nicht für den Einsatz“ + Version, Cache-Busting `?v=`, E2E-Test unter Unterpfad.

## Änderungen in Version 0.3.0

- **Schwarze Kästchen behoben**: Der Referenzlauf-Umriss wurde als deckend schwarze 25-m-Zellen ins Rasterbild gemalt, für jeden der vier Horizonte (Zelle erreicht, 4er-Nachbar nicht erreicht, auch an Gebäuden/Straßen/Gewässern). Bei langsamer Ausbreitung liegen die Horizontgrenzen dicht beieinander, daher Blöcke um die Brandfläche (im Test bis ca. 30 % der farbigen Zellen schwarz). Jetzt: Referenzlauf nur als dünne Linie; Schraffur als SVG-Pattern im Bildschirmmaß statt Bildpixel (vorher Streifen in Rastergröße).
- **Konturen/Raster umschaltbar** (siehe Bedienung 5).
- **Riegellogik**: vorher genügte, dass die Linienzellen erst nach 45 min erreicht werden (Linie durfte durch die 1–2-h-Zone gehen); ohne OSM wurde nur ein Punkt auf der Achse geprüft (Front dort ≥ 105 min), die Linie selbst nicht. Jetzt vollständige Prüfung gegen die „möglich“-Zone zum Prüfzeitpunkt, „vor der Front“ und „quer“; sonst keine Linie.
- **Fahrzeuge**: vorher feste Aufgabenliste (R1 mit genau 2 Fahrzeugen bei 1/3 und 2/3 der Punktliste, bei der geometrischen Linie mit 2 Punkten also an den **Enden**, ein Objektschutz nur für die früheste Gebäudezelle, R2/R3 je 1). Ohne OSM oder mit nur einer Linie blieben daher alle übrigen Löschfahrzeuge im Bereitstellungsraum; dort wurden gleiche Koordinaten als gestapelte Labels gezeichnet. Jetzt Verteilung nach Bedarf (siehe Bedienung 6).

## Architektur

Reines HTML/CSS/JavaScript ohne Build-Schritt, Leaflet 1.9.4 lokal unter `vendor/` (für Offline-Fähigkeit vorbereitet). Details und Begründungen: [docs/architecture.md](docs/architecture.md).

| Datei | Aufgabe |
|---|---|
| `config.js` | Betriebskonfiguration (Google-Key, Dienst-URLs). Keine Secrets im Code. |
| `js/params.js` | Versionierte Modellparameter und alle Annahmen (Brennstoffzuordnung, Ensemble, Schwellen, Vorschlagsgewichte). |
| `js/model.js` | Berechnungskern: Rothermel, Ellipse, Raster-Minimum-Travel-Time, Ensemble (inkl. Zeit „möglich“/„wahrscheinlich“ je Zelle), Kennzahlen. Reine Funktionen, Seed-deterministisch. Schnittstelle `FireModel.runEnsemble()`; seit 0.9.0 optional mit Basisfeuchte je Stunde (`input.moistureSeries`) und Dürre-Faktoren (`input.drought`) aus der Wettervorgeschichte – ohne diese Felder bitgenau wie bisher. |
| `js/contour.js` | Anzeigegeometrie: Isochronen (Marching Squares, lineare Interpolation), Chaikin-Glättung, Douglas-Peucker, Löcher/Teilflächen, Zellumrisse für die Rasteransicht. |
| `js/grid.js` | Rechenraster, lokale Projektion, Rasterisierung von Polygonen/Linien, Höhe/Neigung je Zelle (Horn). |
| `js/dem.js` | Geländemodell laden (`data/dgm25.*`), bilineare Höhenabfrage, Schummerung. |
| `js/weather.js` | Open-Meteo, Cache, Überschreibungen, Beispieldaten. |
| `js/osm.js` | Overpass-Abfrage, Brennstoffkarte, Barrieren, Riegelkandidaten, Objekte, Entnahmestellen. |
| `js/terrain.js` | Geländewind: geglättete Geländefelder, Winstral-Sx, TPI, Talachse, Hang-/Talwind, Feuchtekorrektur, Sonnenstand (NOAA). |
| `js/dispatch.js` | Anfahrtsschätzung, Bereitschaft (Vorgabe eigene Wehr), Gemeindeteil, Import-Normalisierung, Filter/Sortierung, Marker-Gruppierung. |
| `js/suggest.js` | Riegel- und Fahrzeugvorschläge, Pflichtfahrzeuge, Grundschutz, Positionsprüfung, Differenz bei Neuberechnung. |
| `js/protocol.js` | Sitzungsprotokoll mit SHA-256-Hash-Kette. |
| `js/water.js` | Wasserversorgung (Rechenkern, DOM-frei, deterministisch): Entnahmestellen einstufen, Becken dimensionieren und verorten, Förderstrecke auslegen (Reibung, Höhe, Pumpen), Pendelverkehr planen, 1-min-Simulation mit Warteschlangen, Kennzahlen und Engpassdiagnose, Zusammenfassung für Protokoll/Export. |
| `js/water-params.js` | Parameterblock `PARAMS.wasser` (eigene Datei, ändert `js/params.js` nicht). Jede Zahl eine Annahme, Herkunft im Kommentar ([A] [F] [P] [V] [App]). |
| `js/water-ui.js` | Oberfläche der Wasserversorgung: Leaflet-Ebenen (Becken mit Füllstand, Schlauch, Pendelrouten, Fahrzeuge), Zeitregler mit Animation, Canvas-Diagramme ohne Zusatzbibliothek, Kennzahlen-/Entnahmestellen-/Fahrzeugtabellen. |
| `css/water.css` | Stile der Wasserversorgung (Präfix `w-`, `wbasin`, `wsrc`, `wveh`), nutzt die Tokens aus `css/app.css`. |
| `js/fuelhistory.js` | Trockenheit / Vorgeschichte des Wetters (Rechenkern, DOM-frei, deterministisch): Abruf mit `past_days` (Forecast- und Archiv-API), Zwischenspeicher, manuelle Ersatzeingabe, stündliche Brennstofffeuchte (Simard 1968 + Zeitkonstanten + Regenbenetzung), Lebendfeuchte, FWI-System nach Van Wagner (1987) mit Mittagswerten in Lokalzeit, Kennzahlen, Trockenheitsampel, begrenzte Kopplungsfaktoren (`baseMoistureForHours`, `couplingFactors`). |
| `js/fuelhistory-params.js` | Parameterblock `PARAMS.trockenheit` (eigene Datei wie `js/water-params.js`). Jede Zahl eine Annahme, Herkunft im Kommentar ([Q] [Q?] [A] [V] [App]). |
| `js/fuelhistory-ui.js` | Oberfläche der Trockenheit: Bedienfeld (Schalter, Vortage 30–60, Laden), Trockenheitsampel mit Muster, Canvas-Diagramm (Niederschlag + Feuchteklassen, letzte 7 Tage hervorgehoben), Kennzahlen/Rechenweg und Ersatzeingabe als aufklappbare Karten, Baustein für den Modellgrenzen-Dialog (`limitsHtml()`). |
| `css/fuelhistory.css` | Stile der Trockenheit (Präfix `fh-`), eigene Farben `--fh-*`, nutzt die Tokens aus `css/app.css` (Tag-/Nachtmodus, `--tap`). |
| `js/windrose.js` | Windpfeil (Rechenteil, DOM-frei): Winkel und Rastung, Interpolation über 0°, Zeitplan, Kennzeichnung der Überschreibung für Anzeige/Protokoll/Export, A/B-Kennzahlen, Entprellung und Abbruchwache. |
| `js/vehicle-drag.js` | Fahrzeuge ziehen: Zuordnung zur Riegellinie, Linienanpassung (verlängern/verschieben/unverändert), Prüfung und Warnung mit Zahlen, Hilfslinien, Ablage mit Sperre, Rückgängig/Wiederherstellen. Nutzt `Suggest.checkPosition` und `Suggest.lineCellsOk` – keine eigene Sicherheitslogik. |
| `js/interaktion-ui.js` | Bedienteil: Windpfeil als Leaflet-Control (Pointer Events für Maus/Touch/Stift, ARIA-Slider), entprellte Neuberechnung mit Fortschritt und Abbruch, A/B-Kennzahlentabelle. |
| `js/interaktion-params.js` | Parameterblock `PARAMS.interaktion` (eigene Datei wie `js/water-params.js`). Jede Zahl eine Annahme. |
| `css/interaktion.css` | Stile der Karten-Interaktion (Präfix `wb-`), nutzt die Tokens aus `css/app.css`. |
| `js/safearea.js` | Rückzugsflächen und Fluchtwege (Rechenkern, DOM-frei, deterministisch): Flammenlänge aus dem Rothermel-Kern, Soll-Radius mit Hang-/Windzuschlag, Kandidatensuche (Komponenten, Chamfer-Distanz, größter einbeschriebener Kreis, Randbrennstoff), Fluchtwege per Dijkstra über das Raster (Fahrzeug/Fuß), Warnung gegen die „möglich“-Front, Darstellung für Protokoll und Export. |
| `js/safearea-ui.js` | Oberfläche der Rückzugsflächen: Leaflet-Ebenen „Safe Areas“ und „Fluchtwege“ (Flächen nach Status, Sicherheitskreis, Beschriftung, Richtungspfeile), Legende an der Kartenlegende, Tabellen in der Seitenleiste, Verwerfen/Zeigen. Nutzt die vorhandene Label-Entzerrung aus `js/app.js`. |
| `css/safearea.css` | Stile der Rückzugsflächen (Präfix `sa-`), nutzt die Tokens aus `css/app.css` (Tag-/Nachtmodus, `--tap`). |
| `js/search.js` | Ortssuche: Index laden (lazy), Bewertung/Ranking, Hausnummern, Rettungspunkt-Nummern, Koordinatenparser (Grad/UTM, Krüger-Reihen ohne proj4), Online-Abfrage (Nominatim, gedrosselt), Quellenvermerke. Ohne Abhängigkeiten, auch unter Node (Tests). |
| `js/search-ui.js` | Bedienung der Suche (Leaflet): Combobox/Listbox, Tastatur, Ergebniskarte, Marker/Rechtecke, Kartenebene „Rettungspunkte“ mit Nummern-Entzerrung. |
| `css/search.css` | Stile der Suche (Präfix `sx-`), nutzt die Tokens aus `css/app.css` (Tag-/Nachtmodus). |
| `css/print.css` | Ausdruck (0.9.12), wird als letzte Stildatei geladen. Klassen `.nur-druck` und `.nur-schirm`; Kartengröße, Einsatzübersicht und Tagfarben setzt `druckAn()` in `js/app.js` kurz vor dem Druck. |
| `js/app.js` | UI, verdrahtet auch die Suche (Zündpunkt, Protokoll, Ebene, Quellenangaben), die Wasserversorgung (Adapter `waterInput()`, Reiter, Ebenen, Protokoll, Export) und die Rückzugsflächen (`computeSafeAreas()` am Ende von `computeSuggestions()`, Warnung je Fahrzeugkarte und Marker, Protokoll, Export) und die Karten-Interaktion (Windpfeil als Control, `Windrose.applyOverride()` in `buildInputs()`, entprellte Neuberechnung, `VehicleDrag.attach()`, Ziehgriffe in der Fahrzeugliste, A/B-Anzeige, Protokoll, Export) und die Trockenheit (`ladeVorgeschichte()`, `droughtForHours()` in `buildInputs()`, Zusammenfassung mit Datenalter, Protokolltyp `trockenheit`, Export, Quellenkarte). |
| `data/fahrzeuge.json` | Fahrzeug- und Wachendaten Rhein-Sieg-Kreis (schema 2), editierbar, Quelle/Quellentyp je Eintrag (ca. 220 KB). |
| `data/gemeindeteile.json` | Gemarkungen Neunkirchen-Seelscheid (ALKIS) mit Zuordnung zu den Gemeindeteilen (ca. 50 KB). |
| `data/dgm25.bin`, `data/dgm25.json` | Geländemodell 25 m (Int16, Dezimeter) mit Metadaten (Quelle, Stand, Lizenz, Raster). |
| `data/suche-index.json` | Offline-Suchindex: 7 Kommunen, 306 Ortslagen, 3.223 Straßen, 62.152 Adressen (ca. 860 KB, delta-kodierte Mikrograd). Wird erst beim ersten Fokus im Suchfeld geladen. |
| `data/rettungspunkte-kwf.json` | KWF-Rettungspunkte v2.21 (Stand 10/2026), Gebietsausschnitt 655 Punkte, Attribute unverändert (ca. 98 KB). |
| `tests/` | Unit-/Szenariotests (`model.test.mjs`, `search.test.mjs`, `water.test.mjs`, `safearea.test.mjs`, `interaktion.test.mjs`, `fuelhistory.test.mjs`), Browser-Test (`e2e.mjs`), synthetische Testdaten (`synth-osm.mjs`, `safearea-scenario.cjs`, `fuelhistory-scenarios.cjs`, keine echten Daten), Stichproben und Referenzwerte (`fixtures/`, u. a. `fwi_xclim.json` aus `xclim` 1.0.0). |
| `tools/build-artifact.mjs` | Erzeugt die Einzeldatei-Vorschau. |
| `tools/build-dgm.py` | Erzeugt `data/dgm25.*` aus dem DGM1 NRW. |
| `tools/build-suche.py` | Erzeugt `data/suche-index.json` aus gebref, Basis-DLM und DVG1 (pyproj, pyshp). |
| `tools/build-rettungspunkte.py` | Erzeugt `data/rettungspunkte-kwf.json` aus dem KWF-Shapefile (eigener Aktualisierungszyklus). |
| `tools/httpzip.py` | Liest einzelne Mitglieder großer ZIP-Dateien per HTTP-Range (Basis-DLM, mehrere GB). |

## Datenquellen, Lizenzen, Status

| Zweck | Quelle | Lizenz / Bedingungen | Status |
|---|---|---|---|
| Luftbild | Geobasis NRW WMS `https://www.wms.nrw.de/geobasis/wms_nw_dop`, Layer `nw_dop_rgb` | dl-de/zero-2-0 (laut `<Fees>` in GetCapabilities) | **Geprüft 21.11.2026**: GetCapabilities und GetMap (EPSG:3857) liefern Bilder; URL und Layername stimmten. |
| Topografie | Geobasis NRW WMS `https://www.wms.nrw.de/geobasis/wms_nw_dtk`, Layer `nw_dtk_col` | laut GetCapabilities: P10 (1:4.100–11.000), DTK250, DTK500 vom BKG: **© GeoBasis-DE / BKG (Jahr) dl-de/by-2-0** (Namensnennung); übrige Maßstäbe: Verweis auf Lizenzbedingungen Geobasis NRW (PDF auf bezreg-koeln.nrw.de, nicht abrufbar) | **Geprüft 21.11.2026**: URL und Layername stimmten. **Korrigiert**: Attribution um BKG ergänzt (vorher pauschal dl-de/zero-2-0). Lizenz der übrigen Maßstäbe **zu prüfen**. |
| Geländemodell | DGM1 NRW (1 m, GeoTIFF), `https://www.opengeodata.nrw.de/produkte/geobasis/hm/dgm1_tiff/dgm1_tiff/`, 483 Kacheln, auf 25 m gemittelt → `data/dgm25.bin` | **dl-de/zero-2-0**, Attribution „Geobasis NRW, dl-de/zero-2-0“. Befund: im Download-Verzeichnis **keine Lizenzdatei** (nur `dgm1_meta.zip` mit Kachelinformationen, Eigentümer „Land NRW, Bezirksregierung Köln, Geobasis NRW“); Lizenzangabe aus Katalog-Metadaten (laut Recherche teils widersprüchlich) und aus den `<Fees>` der Geobasis-WMS (dort ausdrücklich dl-de/zero-2-0) | eingebunden, offline. Stand der Kacheln 18.12.2020 bis 12.02.2022 (Kachel-Metadaten), abgerufen 21.11.2026. Lizenz **zu prüfen** (Katalogeintrag). |
| Schummerung (online) | Geobasis NRW WMS `https://www.wms.nrw.de/geobasis/wms_nw_dgm-schummerung`, Layer `nw_dgm-schummerung_pan` (auch `_col`, `_pan_ne`, `_col_ne`) | dl-de/zero-2-0 (laut GetCapabilities) | **Geprüft 21.11.2026**, optionale Ebene im Ebenen-Menü |
| Gemeindegrenze (nur Build) | DVG1 Verwaltungsgrenzen, Geobasis NRW (Stand 12.11.2025), opengeodata.nrw.de | Lizenz im Paket nicht angegeben (Nutzerinformation ohne Lizenzhinweis); vermutlich dl-de/zero-2-0, **zu prüfen** | nur zur Bestimmung des DGM-Ausschnitts |
| Ersatzkarte | OpenStreetMap-Kacheln `tile.openstreetmap.org` | ODbL, Tile Usage Policy (kein Massenabruf) | Fallback-Ebene; für Betrieb eigener Kachelserver **zu prüfen** |
| Wetter | Open-Meteo Forecast-API (`past_days=3`, stündlich, `best_match`) | Daten CC BY 4.0, kostenlos für nicht-kommerzielle Nutzung | **Zu prüfen**: Nutzungsbedingungen für Behörden-/Einsatznutzung. Im Test blockiert, Fallback „Beispieldaten“ getestet. |
| Wettervorgeschichte (0.9.0) | Open-Meteo Forecast-API mit `past_days` (30–60 Tage, stündlich); Archiv `archive-api.open-meteo.com/v1/archive` (ERA5, 5 Tage Verzögerung) nur für längere Zeiträume | Daten CC BY 4.0, **frei nur für nichtkommerzielle Nutzung** (< 10.000 Abrufe/Tag) | **Zu prüfen**: Eignung für den Feuerwehreinsatz ungeklärt. Im Test blockiert; URL-Bau, Auswertung, Cache und Fehlerwege gegen Mock geprüft, Verhalten ohne Netz im E2E geprüft. |
| Fire Weather Index | Van Wagner (1987), Forestry Technical Report 35, Fassung `cffdrs`/`xclim` | Literatur; Referenzwerte mit `xclim` 1.0.0 (Apache-2.0) erzeugt | **Verifiziert** gegen `xclim` (Abweichung ≤ 5,7·10⁻¹⁴, `tests/fixtures/fwi_xclim.json`). Für kanadische Nadelwälder kalibriert, **für deutsche Mischwälder nicht validiert**. |
| Wetter (DWD) | DWD Open Data, Waldbrandgefahrenindex | – | **Nicht angebunden** (kein Abgleich der Trockenheitsampel mit dem WBI) |
| Brennstoff, Wege, Gewässer, Gebäude, Hydranten | OSM über Overpass API (`overpass-api.de`) | ODbL, Overpass-Nutzungsregeln | Code fertig, im Test mit **synthetischen Testdaten** geprüft (Overpass in der Sandbox blockiert). Für den Betrieb eigene Instanz/Geofabrik-Extrakt **zu prüfen**. |
| Geokodierung Wachen | Nominatim (manuell per Knopf in „Fahrzeuge“) | ODbL, Nutzungsregeln (max. 1 Anfrage/s) | in der Sandbox blockiert, Koordinaten daher **offen** |
| Fahrzeuge/Wachen NKS | www.ffnkse.de | Inhalte der Feuerwehr | siehe unten |
| Fahrzeuge/Wachen Rhein-Sieg-Kreis | Feuerwehr-/Kommunalseiten, Brandschutzbedarfspläne, bos-fahrzeuge.info, Presse (je Fahrzeug `quelle`, `quelle_typ`) | Inhalte der jeweiligen Anbieter | **Ungeprüft, aus Websuche** (Suchindex-Zusammenfassungen, Originalseiten gesperrt). 86 % der Tankvolumen Normwerte (gekennzeichnet). Bestand vermutlich unvollständig. |
| Wachenkoordinaten | GEOBASIS.NRW Gebäudereferenzen (gebref, Stand 01.10.2026) | dl-de/zero-2-0 | 80 exakt, 8 Näherung (gekennzeichnet), 5 ohne Koordinate |
| Gemarkungen (Gemeindeteile) | ALKIS Grundrissdaten vereinfacht, Rhein-Sieg-Kreis (KatasterBezirk), opengeodata.nrw.de, Stand 09/2026 | dl-de/zero-2-0 | Zuordnung zu Gemeindeteilen über Gemarkungen hergeleitet, **bestätigt vom Auftraggeber** (22.11.2026; siehe docs/assumptions.md) |
| Bereitschaftszeiten eigene Wehr 25/40 min | Auftraggeber | – | **Vorgabe Auftraggeber, 22.11.2026** |
| Adressen/Straßen (Suche) | Gebäudereferenzen NRW (`gebref`, Stand 01.10.2026), opengeodata.nrw.de | dl-de/zero-2-0 (Beleg: `<Fees>` WMS NW Gebäudereferenzen) | offline im Index (`data/suche-index.json`), 62.152 Adressen |
| Ortsteile (Suche) | Basis-DLM NRW, `AX_Ortslage` (`sie01_f`, Attribut `NAM`) | dl-de/zero-2-0 laut allgemeinen Nutzungsbedingungen, **Einzelbeleg zu prüfen** | 306 Ortslagen |
| Kommunen/Suchgebiet | DVG1 Gemeindegrenzen (Stand 12.11.2025) | dl-de/zero-2-0 (Beleg: `<Fees>` WMS NW DVG) | 7 Kommunen |
| Rettungspunkte | KWF-Rettungspunkte v2.21, Gesamtdatensatz Shapefile, Kuratorium für Waldarbeit und Forsttechnik e. V., Stand 10/2026 | **CC BY-ND 4.0**, Quellenvermerk „© KWF-Rettungspunkte v2.21, Datenurheber, www.rettungspunkte-forst.de“, Daten unverändert, veraltete Versionen ersetzen | 655 Punkte (Gebietsausschnitt), Warnung nach 7 Monaten. Weitergabe des Ausschnitts unter ND **zu prüfen** |
| Ortssuche online (optional) | Nominatim (`nominatim.openstreetmap.org`) | ODbL, Nutzungsregeln (max. 1 Anfrage/s, kein Autocomplete) | nur auf ausdrückliche Aktion, abschaltbar; im Test **gemockt** |
| Leaflet 1.9.4 | npm-Paket, lokal | BSD-2-Clause (`vendor/leaflet/LICENSE`) | eingebunden |

### Fahrzeugdaten (`data/fahrzeuge.json`)

- Die Website `www.ffnkse.de` war in der Erstellungsumgebung **direkt nicht abrufbar** (Netzwerkrichtlinie). Die Angaben stammen aus dem **Suchindex-Auszug** der Seiten `/departments/lz-nk`, `/departments/lz-se` und `/info/car-details?id=se-lfkats`. Sie müssen gegen die Originalseiten geprüft werden.
- Von der Website: Löschzug Neunkirchen (LZ1, Sankt-Franziskus-Weg 3, 53819): HLF 20, LF 20, GW-G (2016), ELW 1, MTF (+ MTF der Kinderfeuerwehr, nicht aufgenommen). Löschzug Seelscheid (LZ2, Hausener Straße 2, 53819): HLF 20, LF 20, LF KatS (2024, 1.000 l Tank, 2.000 l/min Pumpe), DLK 23-12 (2018), KEF, MTF.
- **Annahme: Normwert**: Tank und Pumpe von HLF 20 (1.600 l, FPN 10-2000) und LF 20 (2.000 l, FPN 10-2000) als Mindestwerte der Normtypen; Fahrzeuge ohne Löschwasser (GW-G, ELW 1, MTF, DLK) mit 0. KEF: **Offen**.
- **Offen**: Funkrufnamen, Maße, Gewichte, Besatzung, Schlauchmaterial. Geländegängigkeit nur teilweise (Feld `gelaendegaengig`).
- **Ab 0.4.0** zusammengeführt mit der Kreis-Recherche (`tools/merge-fahrzeuge-rsk.py`): wasserführende NKS-Fahrzeuge aus der Recherche (ids unverändert; se-hlf20 jetzt 2.000 l laut Gemeinde-Pressemitteilung 06.06.2019), Nicht-Löschfahrzeuge NKS (ELW, MTF, DLK, GW-G, KEF) aus der bisherigen Datei behalten. Wachenkoordinaten NK/SE aus GEOBASIS.NRW-Gebäudereferenzen (NK: Näherung Hausnummer 2 statt 3, Neubau noch nicht im Kataster). Koordinaten lassen sich in der Ansicht „Fahrzeuge“ manuell eintragen. Waldbrand-TLF Königswinter (Land NRW, erwartet 2027): `verfuegbar: false`, wird nicht eingeplant.

## Modellgrenzen

- **Nicht modelliert**: Funkenflug/Spotting (Barrieren stoppen das Feuer vollständig, optimistisch), Windsprünge/Böen, Brandbekämpfungswirkung, Kronenfeuer und Übergänge, Rauch.
- **Geländewind nur vereinfacht** (diagnostische Korrektur, kein Strömungsmodell): **kein massenkonsistentes Windfeld** (WindNinja o. ä. wäre eine Option für Phase 3), **keine Wirbel und Leewalzen**, **keine feuerinduzierten Winde**, **keine Inversionen/Kaltluftseen**, Talwind nicht getrennt von Hangwind, Einstrahlung wolkenlos angenommen. Alle Gewichte und Grenzen sind Annahmen.
- **Föhn wird nicht modelliert und ist hier nicht relevant**: Echter Föhn (warmer, trockener Fallwind nach Überströmen eines Gebirges) tritt im Bergischen Land / Rhein-Sieg-Kreis nicht in nennenswerter Form auf; föhnartige Effekte am Mittelgebirgsrand sind möglich, aber nicht abgebildet.
- **Hangneigung vereinfacht** (DGM1 NRW, 25 m): Neigung und Exposition je Rasterzelle (Horn, 3 × 3 Zellen); Hangeffekt φS = 5,275 · β^−0,3 · tan² (Rothermel 1972), seit 0.9.6 **als Vektor mit dem Wind kombiniert** wie bei behave, Ellipse aus dem effektiven Wind; Steigung begrenzt auf tan 0,7 (≈ 35°, Annahme). Abweichend von behave bremst der Hang nie: Die Rate liegt in keiner Richtung unter der Rate in der Ebene (konservativ); Hang-/Talwinde nur vereinfacht über den Geländewind (siehe unten). Das DGM deckt nur Neunkirchen-Seelscheid + 5 km ab; außerhalb wird eben gerechnet (Warnung). Ohne DGM-Datei rechnet die App wie bisher ohne Hang und zeigt „Hangneigung nicht berücksichtigt“.
- **Rothermel**: Gewichtung nur über Oberflächenanteile (keine Größenklassen-Gewichtung nach Albini 1976b). Seit 0.9.5 gegen die Referenzbibliothek behave (US Forest Service) abgeglichen: 1.680 Fälle, max. 0,3 % Abweichung bei Kopfrate und Reaktionsintensität. **Keine Windbegrenzung** (Voreinstellung wie behave, `PARAMS.rothermel.windLimit`). Bei starkem Wind auf Gras und Gebüsch kann die Rate dadurch überschätzt sein; das Ergebnis zeigt dann einen Hinweis. Der Abgleich prüft die Umsetzung der Gleichungen, nicht die Treffsicherheit.
- **Brennstoffzuordnung** OSM → Anderson-13 (Nadelwald FM10, Laubwald FM9, Mischwald FM8, Grünland/Acker FM1, Gebüsch/Heide FM5, Siedlung/Wasser nicht brennbar) ist eine **Annahme** und muss mit Forst (z. B. Wald und Holz NRW) abgestimmt werden. Nordamerikanische Modelle sind nur begrenzt übertragbar.
- **Brennstofffeuchte**: ohne Vorgeschichte Gleichgewichtsfeuchte nach Simard (1968) + Regenzuschlag (Annahme), Lebendfeuchte fest 90/120 %. Mit eingeschalteter Vorgeschichte (0.9.0) stündliche Fortschreibung über 30–60 Vortage und jahreszeitliche Lebendfeuchte, begrenzt auf ± 6 / 8 / 12 %-Punkte gegenüber der bisherigen Herleitung (Lebendfeuchte ± 60 %-Punkte).
- **Trockenheit / Vorgeschichte** (0.9.0): Punktwetter eines Modellgitterpunkts, kein Bodenwassermodell, keine Schneedecke, keine Überwinterung des DC, keine flächige Differenzierung. **Der DC-Startwert verschiebt das Ergebnis nach 60 Tagen noch um 121 Punkte.** Das FWI-System ist für kanadische Nadelwälder kalibriert und für deutsche Mischwälder nicht validiert; die Trockenheitsampel ist **keine amtliche Waldbrandgefahrenstufe** (DWD-WBI nicht angebunden). Regenbenetzung, Lebendfeuchte und alle Kopplungsgrenzen sind Annahmen.
- **Wind**: 10-m-Wind × Reduktionsfaktor (offen 0,4, Wald 0,2; Annahme). Wetter stündlich, an der Quellzelle zum Ankunftszeitpunkt.
- **Projektion**: lokale äquidistante Näherung statt EPSG:25832 (Fehler im 10-km-Gebiet < 0,1 %).
- **Fahrzeugstandorte** (0.9.13): Feuer am Standort oder in einer Nachbarzelle (25 m) zählt. Hitze, Rauch und Flugfeuer aus größerer Entfernung sind nicht erfasst.
- **Raster** 25 m, Gebiet 10 × 10 km um den Brandschwerpunkt. Wege schmaler als eine Zelle werden nicht als Barriere gerechnet (konservativ), Straßen ab „residential“ und Flüsse schon (optimistisch).
- **Ensemble**: 24 Läufe, Windrichtung ±25°, Windstärke ×0,75–1,35, Tote-Brennstoff-Feuchte ±2 %-Punkte, gleichverteilt; „wahrscheinlich“ ≥ 50 %, „möglich“ ≥ 10 % der Läufe.
- **Vorschläge**: Riegel nur, wenn zum Prüfzeitpunkt (früheste Bereitschaft eines Löschfahrzeugs + Mindest-Wirkzeit 30 min; bis 0.3.0 pauschal 30 + 45 + 30 = 105 min) vollständig außerhalb der „möglich“-Zone (≥ 50 m Abstand), quer (≥ 45°) und vor der Front; Bewertung heuristisch (Barrieretyp, Vorlauf, Länge, Schutzwirkung, Lage, Abdeckung der Frontbreite). Fahrzeugstandorte: „möglich“-Front frühestens 60 min nach Bereitschaft, kein Lauf vor der Bereitschaft, ≥ 100 m vom 1-h-Bereich; seit 0.9.15 bevorzugt mit offenem Fahrweg zu einer Rückzugsfläche. Anfahrt anderer Kommunen ist eine **entfernungsbasierte Schätzung** (kein Routing).
- **Wasserversorgung** (0.6.0, Reiter „Wasser“): Simulation mit Annahmen, keine Einsatzplanung. Keine Routen (Luftlinie × 1,3), keine Pumpenkennlinien (fest 8 bar), kein Löschwasserkataster (Ergiebigkeiten sind Annahmen, OSM-Punkte ungeprüft), **drei Einspeisestellen je Becken** (Festlegung Auftraggeber 29.11.2026; bis 0.9.0 eine), kein Personal-/Ablöseplan über 6 h hinaus, Untergrund und Platzbedarf der Faltbehälter nicht geprüft. Becken ohne zugeordneten Abnehmer werden als „Reservestandort“ gekennzeichnet und nicht eingeplant. Ohne OSM-Daten keine Entnahmestellen (es werden keine erfunden) und keine Befahrbarkeitsprüfung.
- **Darstellung**: Konturen sind eine Glättung des 25-m-Rasters. Flächenabweichung zur Rasterfläche in den Tests < 5 % ab 200 Zellen (12,5 ha), < 6 % ab 100 Zellen; bei sehr kleinen Flächen (wenige Zellen) bis ca. 35 %, dann zeigt die Legende einen Hinweis (Rasteransicht prüfen).

Alle Annahmen mit Werten: [docs/assumptions.md](docs/assumptions.md).

## Gemeindeteile Neunkirchen / Seelscheid (Befund)

Die Grenze der früheren Gemeinden Neunkirchen und Seelscheid (Zusammenschluss 1969) ist in den offenen Daten nicht enthalten. Die Gemeinde hat laut ALKIS **5 Gemarkungen: Eischeid, Herkenrath, Seelscheid, Söntgerath, Wolperath** – eine Gemarkung „Neunkirchen“ gibt es nicht. Zuordnung in `data/gemeindeteile.json`: Seelscheid → Seelscheid (Name; Gerätehaus SE liegt darin), Wolperath → Neunkirchen (Gerätehaus NK liegt darin), Eischeid und Herkenrath → Neunkirchen, Söntgerath → Seelscheid (näheres Gerätehaus). Diese Zuordnung ist eine Herleitung über Gemarkungen, aber **bestätigt vom Auftraggeber (Feuerwehr Neunkirchen-Seelscheid), 22.11.2026**. Außerhalb des Gemeindegebiets: beide Löschzüge entfernungsbasiert + Aufbau, mindestens 25 min (Annahme); Gemeindeteil unbekannt: 40 min für beide (Annahme). Manuelle Wahl im UI überschreibt und wird protokolliert.

## Nicht umgesetzt

- Routing und echte Anfahrtszeiten (OSRM/Valhalla/GraphHopper), fahrzeugtypabhängige Wegeinschränkungen. Anfahrt nur entfernungsbasiert geschätzt; auch der Pendelverkehr der Wasserversorgung rechnet mit Luftlinie × 1,3 und angenommenen Geschwindigkeiten (25 km/h Straße, 10 km/h Waldweg).
- Wasserversorgung **ab 0.6.0 simuliert** (Becken, Förderstrecke mit Höhenprofil und Verstärkerpumpen, Pendelverkehr mit Warteschlangen, Engpassdiagnose), aber **ohne** Löschwasserkataster, Pumpenkennlinien, zwei parallele B-Leitungen, Personal-/Ablöseplan, Verfügbarkeit und Transport der Faltbehälter und ohne Rückwirkung der Entnahme auf das Trinkwassernetz. Die Zahl der Einspeisestellen je Becken ist seit 0.9.1 eine Festlegung des Auftraggebers (3).
- Offline/PWA (Service Worker, Kachel-Cache, vorab gepacktes Datenpaket). Vorbereitet: keine CDN-Abhängigkeit, Rechnung clientseitig, letzte Wetterdaten im lokalen Speicher, Geländemodell und Schummerung als lokale Datei (`data/dgm25.*`).
- ATKIS/Forstdaten, CORINE. Massenkonsistentes Windfeld (WindNinja, Phase 3).
- DWD Open Data und DWD-Waldbrandgefahrenindex; automatischer Quellen-Fallback zwischen zwei Wetterquellen.
- Brandfront als Linie (nur Polygon und Zündpunkt + Radius).
- Drohnen-/Wärmebildimport, Mehrbenutzer-Synchronisation.
- Schrittweise Ergebnisanzeige (Rechnung ist in der Regel nach wenigen Sekunden fertig; Fortschrittsbalken vorhanden).
- Authentifizierung für die Stammdatenpflege, Excel-Import (nur JSON/CSV).
- PDF-Export als eigene Datei (nur Drucken/PDF über den Browser).
- Phase-0-Entscheidungsdokument in voller Form (Kurzfassung in docs/architecture.md), Validierung gegen historische Brände, Lighthouse-/Accessibility-Prüfung, CI.

## Offene Fragen an den Auftraggeber

1. Rechtliche Freigabe, Haftung und Wortlaut der Warnhinweise (Platzhalter in „Grenzen“).
2. Brennstoffzuordnung: Wer von Forst/Feuerwehr prüft sie (Wald und Holz NRW)? Gibt es Baumarten-/Bestandsdaten?
3. Fahrzeugliste: Bestätigung der von ffnkse.de übernommenen Daten, echte Tankvolumen/Pumpenleistungen, Funkrufnamen, Maße, Gewichte, Geländegängigkeit, Wachenkoordinaten.
4. Feuerwehrinterne Sicherheitsabstände und Rückzugsregeln. **Festlegungen des Auftraggebers vom 29.11.2026** (keine Annahmen mehr): Aufbau Riegel 20 min (überholt: 45 min), 100 m Linienabschnitt je Fahrzeug (überholt: 300 m), Mindest-Wirkzeit 30 min (am 29.11.2026 ausdrücklich bestätigt), Sicherheitsabstand der Rückzugsflächen 6 × Flammenlänge (überholt: 4 ×). **Weiterhin Annahmen:** Anfahrt fremder Kommunen geschätzt (Umweg 1,4, 50 km/h, 7 min Ausrücken), Fahrzeugpuffer 60 min, Abstände 50/100 m, Obergrenze 12 Fahrzeuge je Linie (abgeleitet, nicht festgelegt – Personalbedarf zu klären).
5. Hydrantenplan/Löschwasserkonzept, Teich-/Zisternenverzeichnis nutzbar? Dazu die Fragen des Wassermoduls (0.6.0): ~~Wie viele Fahrzeuge können gleichzeitig in ein Faltbecken einspeisen?~~ **Am 29.11.2026 festgelegt: 3** (überholt: 1 angenommen bis 0.9.0 – damals der größte modellierte Engpass). Welche Hydrantenergiebigkeit darf angesetzt werden (derzeit 800 l/min)? Füllrate der Großtanker ohne eigene Pumpe? Entleerrate ins Becken (derzeit 1.600 l/min)? Wasserbedarf und Einsatzanteil je Riegelfahrzeug (derzeit 2 × 150 l/min durchgehend)? Zahl verfügbarer Faltbehälter (5.000 l) und wer sie bringt? Standortkriterien für Becken? Grenze Schlauchleitung/Pendelverkehr (derzeit 600 m)? Pendelgeschwindigkeiten 25/10 km/h? Sollen die Symbole taktischen Zeichen folgen? Ablösezyklen nach 6 h abbilden? (Vollständig in docs/assumptions.md.)
6. Nutzungsbedingungen Open-Meteo und Overpass für den Einsatz; Betrieb eigener Instanzen? Geobasis-NRW-Dienste: URLs/Layer sind geprüft; Lizenzbedingungen der DTK (Geobasis-NRW-PDF) und Lizenzangabe des DGM1-Katalogeintrags bestätigen.
7. Google Maps gewünscht? Wer trägt Key und Kosten?
8. Zielgeräte, Browser, Netzabdeckung; ist Offline-Betrieb (PWA) für Phase 2 Pflicht?
9. Daten historischer Brände zur Validierung.
10. Aufbewahrung und Zugriffsrechte der Einsatzprotokolle; Datenschutzkonzept; Hosting.
11. Gebiet nur Gemeinde oder auch Nachbargemeinden/Überlandhilfe?
12. Zuordnung der Gemarkungen Eischeid, Herkenrath, Söntgerath (und Wolperath) zu den Gemeindeteilen Neunkirchen/Seelscheid für die 25/40-min-Vorgabe bestätigen.
13. Geländewind: Sind Faktorbereich 0,5–1,4, Hangwindstärken und Feuchtekorrektur fachlich vertretbar? Bedarf an einem Strömungsmodell (WindNinja) in Phase 3?
14. Kreis-Fahrzeugdaten gegen die Originalquellen bzw. das Leitstellen-Einsatzleitsystem prüfen.
