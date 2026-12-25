# Annahmen und Parameter

Alle Werte stehen versioniert in `js/params.js` (Version `0.6.0-prototyp`); die Werte der Wasserversorgung in
`js/water-params.js` (`PARAMS.wasser`, siehe Abschnitt „Neu in 0.6.0“). Jede Zeile ist eine **Annahme**, bis sie
fachlich bestätigt ist.

| Bereich | Parameter | Wert | Status |
|---|---|---|---|
| Horizonte | `horizonsH` | 1, 2, 4, 6 h | Spezifikation |
| Raster | `grid.cellM` / `grid.halfSizeM` | 25 m / 5.000 m | Annahme, Performance auf Tablet zu prüfen |
| Ensemble | Läufe, Seed | 24, 20240601 | Annahme |
| Ensemble | Windrichtung | ±25° gleichverteilt | Annahme |
| Ensemble | Windstärke | ×0,75 bis ×1,35 | Annahme |
| Ensemble | Tote-Brennstoff-Feuchte | ±2 %-Punkte | Annahme |
| Band | „wahrscheinlich“ / „möglich“ | ≥ 50 % / ≥ 10 % der Läufe | Annahme |
| Wetter | Warnung Datenalter | > 3 h | Spezifikation (Annahme) |
| Feuchte | 1-h-Feuchte | Gleichgewichtsfeuchte (Simard 1968) + 2 %-Pkt. je mm Regen 24 h (max. +15) | Annahme, Methode zu prüfen |
| Feuchte | 10-h / 100-h | 1-h + 1 / 1-h + 2 + 1 %-Pkt. je mm Regen 72 h | Annahme |
| Feuchte | Grenzen | 3–40 % | Annahme |
| Feuchte | lebend krautig / holzig | 90 % / 120 % | Annahme (Sommer) |
| Wind | Reduktion 10 m → Flammenhöhe | offen 0,4, Wald 0,2 | Annahme |
| Brennstoff | Nadelwald (`leaf_type=needleleaved`) | Anderson FM10 | Annahme, mit Forst abzustimmen |
| Brennstoff | Laubwald (`broadleaved`) | FM9 | Annahme |
| Brennstoff | Wald ohne/mit gemischter Angabe | FM8 | Annahme |
| Brennstoff | Wiese, Gras, Obstwiese | FM1 | Annahme |
| Brennstoff | Acker | FM1 (bei reifem Getreide eher FM3) | Annahme |
| Brennstoff | Gebüsch, Heide | FM5 | Annahme |
| Brennstoff | Fläche ohne OSM-Landnutzung | FM1 | Annahme |
| Brennstoff | Siedlung, Gebäudezellen, Wasser | nicht brennbar | Annahme (optimistisch) |
| Barrieren | Straßen `motorway` … `residential`, Bahn, Fluss/Kanal | nicht brennbar, kein Überspringen | Annahme (optimistisch) |
| Barrieren | `track`, `path`, Bach | keine Barriere im Modell, nur Riegelkandidat | Annahme (konservativ) |
| Vorschläge | Anfahrt `anfahrtMin` | 30 min, seit 0.4.0 **nur Ersatzwert** (kein einplanbares Fahrzeug; Pflichtfahrzeug ohne schätzbare Anfahrt) | Annahme |
| Vorschläge | Aufbauzeit Riegel `setupMin` | **20 min** (Schnellangriff, kurze Schlauchstrecke) | **Festlegung Auftraggeber 29.11.2026** – überholt: 45 min (Annahme bis 0.9.0) |
| Vorschläge | Einsatzbereitschaft / Prüfgrenze Riegel | früheste Bereitschaft eines geeigneten Löschfahrzeugs (`anfahrt.lineReadyVehicleRank` = 1) + Mindest-Wirkzeit; je Abschnitt Prüfung der Bereitschaft des zugeordneten Fahrzeugs; zweite Prüfgrenze für die nächste deutlich spätere Bereitschaft (z. B. 40 min) | **geändert in 0.4.0** (bis 0.3.0: pauschal 75 min) |
| Vorschläge | Mindest-Wirkzeit `lineMinLeadMin` | 30 min: Prüfzeitpunkt für Linien = Bereitschaft + 30 min | **am 29.11.2026 vom Auftraggeber ausdrücklich unverändert bestätigt**; ohne sie wären Linien möglich, an denen kein Fahrzeug sicher stehen kann (0 = nur Bereitschaft) |
| Vorschläge | Linie gültig | alle Linienzellen außerhalb der „möglich“-Zone zum Prüfzeitpunkt, Abstand ≥ 50 m (`lineClearanceM`) | Annahme |
| Vorschläge | „quer“ / „vor der Front“ | Winkel zur Hauptrichtung ≥ 45°; Linienmitte ≤ 60° neben der Hauptrichtung; jede Zelle in Ausbreitungsrichtung vor der Zone (Querstreifen ±50 m) | Annahme |
| Vorschläge | im Ausbreitungsbereich | Linie höchstens 50 m von der 6-h-„möglich“-Zone; Verlängerung 150 m je Seite; Mindestlänge 100 m | Annahme |
| Vorschläge | ohne gültige Linie | keine Linie, Meldung „Keine geeignete Riegelstellung gefunden“ mit Anzahl verworfener Kandidaten je Grund | Vorgabe |
| Vorschläge | Sicherheitspuffer Fahrzeug `vehicleSafetyMin` | „möglich“-Front am Standort frühestens 60 min nach Einsatzbereitschaft (≥ 135 min) und kein einzelner Lauf vor der Bereitschaft (> 75 min) | Annahme, offen. **Geändert**: bis 0.2.0 „früheste Ankunft (einzelner Lauf) ≥ 45 + 60 min“ ohne Anfahrt |
| Vorschläge | Mindestabstand zum 1-h-„möglich“-Bereich | 100 m (Bereitstellungsraum 300 m) | Annahme, offen |
| Vorschläge | Gewichte Riegelbewertung (nur gültige Linien) | Barrieretyp 1,0; Vorlauf 1,0; Länge −0,3; Schutz 0,8; Lage 0,8; quer 0,5; Abdeckung Frontbreite 1,5 | Annahme |
| Vorschläge | Befahrbarkeit | Straßen und `track` grade1–3/ohne Angabe | Annahme, Waldwege vor Ort prüfen |
| Fahrzeuge | Löschwasser | Riegel/Objektschutz/Pendel nur mit Tank > 0 (bzw. Löschfahrzeugtyp bei unbekanntem Tank); nie ELW, KdoW, MTF/MTW, DLK, GW, RW | Annahme |
| Fahrzeuge | Abschnitt je Fahrzeug an der Linie `sectionPerVehicleM` | **100 m**; Fahrzeuge je Linie = Länge / 100 m aufgerundet, höchstens `maxVehiclesPerLine` = **12** (abgeleitet: 12 × 100 m = 1.200 m wie bisher 4 × 300 m), Standorte in Abschnittsmitte auf der brandabgewandten Seite, mind. 60 m auseinander | **Festlegung Auftraggeber 29.11.2026** (100 m) – überholt: 300 m / max. 4 (Annahme bis 0.9.0). Der Deckel 12 ist **abgeleitet**, nicht festgelegt |
| Fahrzeuge | Reihenfolge der Aufgaben | R1-Abschnitte → Objektschutz je bedrohter Bebauung (nach Bedrohungszeit, max. 4) → R2/R3-Abschnitte → Wasserversorgung je Linie | Annahme |
| Fahrzeuge | bedrohte Bebauung | OSM-Gebäude/Wohnflächen ≤ 50 m von der 6-h-„möglich“-Zone; Lücken ≤ 100 m = ein Objekt; 1 Fahrzeug je Objekt; Aufbau Objektschutz 15 min | Annahme |
| Fahrzeuge | Wasserversorgung | Entnahmestelle ≤ 300 m von der Linienmitte: Schlauchleitung (Hinweis); sonst 1 Fahrzeug (größter Tank) für Pendelverkehr | Annahme |
| Fahrzeuge | Bereitstellungsraum | nächster sicherer, befahrbarer Punkt in der Gegenrichtung (±72°), ≥ 300 m vom 1-h-Bereich, ≤ 3 km; dort ELW (Führung), MTF (Personalreserve) und nur überzählige Löschfahrzeuge (Reserve mit Begründung) | Annahme |
| Fahrzeuge | nicht eingeplant | DLK, GW-G, KEF (Ausstattung offen) – Hinweis im UI | Annahme |
| Wasser | Abgabe je Fahrzeug | 400 l/min | Annahme |
| Wasser | Schlauchleitung bis `hoseMaxM` | 300 m Luftlinie, Länge +20 % | Annahme |
| Wasser | Pendelgeschwindigkeit | 25 km/h, Weg = Luftlinie × 1,3 | Annahme (kein Routing) |
| Fahrzeuge | HLF 20 Tank/Pumpe | 1.600 l / 2.000 l/min | Normwert (Mindestwert), zu prüfen |
| Fahrzeuge | LF 20 Tank/Pumpe | 2.000 l / 2.000 l/min | Normwert (Mindestwert), zu prüfen |
| Karte | Startmittelpunkt | 50,858° N / 7,335° O | Annahme (nur Kartenstart) |
| Projektion | lokale äquidistante Näherung | – | Abweichung von EPSG:25832 |
| Gelände | DGM | DGM1 NRW, Flächenmittel auf ca. 25 m (EPSG:4326), Neunkirchen-Seelscheid + 5 km | Datenquelle amtlich; Mittelung und Ausschnitt: Annahme |
| Gelände | Höhe je Zelle | bilinear aus dem 25-m-DGM an der Zellmitte | Annahme |
| Hang | Steigung je Zelle (seit 0.9.6) | Neigung und Exposition nach Horn (3 × 3 Zellen) | Literatur, übertragen |
| Hang | Hangfaktor | φS = 5,275 · β^−0,3 · tan² (Rothermel 1972), Kopfrate R0 · (1 + φ) mit φ = Vektorsumme aus φW und φS | Literatur, übertragen |
| Hang | Kombination mit Wind (seit 0.9.6) | vektoriell wie behave, Ellipse aus dem effektiven Wind | gegen behave geprüft (2.100 Fälle) |
| Hang | bergab, Wind gegen den Hang | keine Verlangsamung: nie unter der Rate in der Ebene | **[V] Festlegung Auftraggeber 24.12.2026** (konservativ, abweichend von behave) |
| Hang | Obergrenze `dem.maxTanSlope` | tan 0,7 (≈ 35°); steilere Zellen wie 35° | Annahme |
| Hang | außerhalb DGM / fehlende Höhe | eben, mit Warnung | Annahme |
| Anzeige | Schummerung offline | Horn, Licht aus 315°/45°, Überhöhung 1,5 | nur Darstellung |
| Anzeige | Standarddarstellung `display.defaultMode` | Konturen; Umschalter Konturen/Raster in der Legende, Wahl im localStorage | Vorgabe |
| Anzeige | Konturen | Marching Squares auf Zeitfeldern (lineare Interpolation; nicht erreichte Zellen, Werte jenseits 6 h und Rasterrand: halber Weg; Brandflächenzellen: Front ab Zellrand), Chaikin 2 Iterationen, Douglas-Peucker 0,2 Zellen (5 m) | nur Darstellung |
| Anzeige | Flächenabweichung Kontur/Raster | Tests seit 0.9.6: < 5 % ab 200 Zellen (12,5 ha), < 6 % ab 100 Zellen (größter Wert −5,1 % bei 163 Zellen); unter 100 Zellen bis ca. 35 % (einzelne Zellen sind als Kontur nicht flächentreu darstellbar). Hinweis in der Legende ab 5 % | gemessen (tests/model.test.mjs) |
| Anzeige | Rasteransicht | Zellumrisse entlang der Zellränder (flächentreu), Referenzlauf nur als Linie | nur Darstellung |

## Befunde 0.3.0 (Fehleranalyse zum Nutzer-Screenshot)

- **Schwarze Kästchen**: `renderOverlay` (bis 0.2.0) malte für jeden Horizont jede Zelle des Referenzlaufs, die einen nicht erreichten 4er-Nachbarn hat, deckend schwarz (Alpha 255) ins Rasterbild. Die vier Umrisse lagen bei langsamer Ausbreitung (rückwärtig, flankierend) nur 1–2 Zellen auseinander und verschmolzen zu Blöcken um die Brandfläche; außerdem wurden Zellen neben nicht brennbaren Zellen (Gebäude, Straßen, Gewässer) markiert. Im synthetischen Testfall waren 220 von 736 farbigen Zellen (30 %) schwarz. Kein NaN-/Indexfehler. Die Schraffur bestand aus Bildpixeln (2 px je Zelle, Periode 6 px) und erschien deshalb als Streifen in Rastergröße.
- **Riegel R1 durch die 2–4-h-Zone**: Die Linie im Screenshot ist gerade und hat Fahrzeuge an beiden Enden; das entspricht der geometrischen Ersatzlinie ohne OSM-Daten (vermutlich war Overpass beim Nutzer nicht erreichbar; **nicht sicher**, Protokoll prüfen). Diese wurde an der ersten Stelle der Achse gesetzt, an der die früheste Ankunft ≥ 45 + 60 min war; die übrige Linie wurde nicht geprüft. Mit OSM genügte für Wegelinien eine Ankunft nach 45 min.
- **Nur zwei Fahrzeuge im Einsatz**: Die Aufgabenliste war fest: R1 → 2 Fahrzeuge bei Index ⌊n/3⌋ und ⌊2n/3⌋ der Punktliste (bei 2 Punkten = Enden), Objektschutz nur für die eine früheste Gebäudezelle und nur mit OSM, R2/R3 je 1. Die geometrische Ersatzlinie liefert genau eine Linie → 2 Aufgaben → 2 Fahrzeuge; alle übrigen Löschfahrzeuge (3 mit Wasser) und der ELW gingen in den Bereitstellungsraum, dort mit identischen Koordinaten und um je 34 px versetzten Labels („gestapelt“). Ohne OSM gibt es keine Gebäudedaten, daher kein Objektschutz für die Bebauung im Osten/Norden.


## Neu in 0.4.0

### Bereitschaft eigene Wehr (VORGABE AUFTRAGGEBER, keine Annahme)

| Parameter | Wert | Status |
|---|---|---|
| `bereitschaftEigeneWehr.gleicherTeil` | 25 min von Alarm bis löschbereit (inkl. Ausrücken, Anfahrt, Aufbau), Einsatzort im Gemeindeteil des Löschzugs | **Vorgabe Auftraggeber, 22.11.2026** |
| `bereitschaftEigeneWehr.andererTeil` | 40 min, Einsatzort im anderen Gemeindeteil | **Vorgabe Auftraggeber, 22.11.2026** |
| Zuordnung Löschzug → Gemeindeteil | lz-nk → Neunkirchen, lz-se → Seelscheid | Vorgabe |
| Gemeindeteil des Einsatzorts | Gemarkung (ALKIS) → Teil: Seelscheid → Seelscheid (Name, Gerätehaus SE); Wolperath → Neunkirchen (Gerätehaus NK liegt darin); Eischeid, Herkenrath → Neunkirchen, Söntgerath → Seelscheid (näheres Gerätehaus); historische Gemeindegrenze nicht in den offenen Daten, Herleitung über Gemarkungen | **bestätigt vom Auftraggeber (Feuerwehr Neunkirchen-Seelscheid), 22.11.2026** |
| Gemeindeteil unbekannt (`unbekanntMin`) | 40 min für beide Löschzüge | Annahme (konservativ) |
| Einsatzort außerhalb des Gemeindegebiets | eigene Fahrzeuge: Anfahrt geschätzt + Aufbau, mindestens 25 min (`ausserhalbMinMin`); ohne Koordinate 40 min | Annahme |
| Manuelle Wahl „Einsatzort im Gemeindeteil“ | überschreibt die automatische Bestimmung, wird protokolliert | Vorgabe |

### Anfahrt fremder Fahrzeuge (`PARAMS.anfahrt`, geschätzt, kein Routing)

| Parameter | Wert | Status |
|---|---|---|
| Formel | Ausrückzeit + Luftlinie Wache→Einsatzstelle × Umwegfaktor ÷ Geschwindigkeit; Bereitschaft = Anfahrt + Aufbau (**20 min** Riegel, 15 min Objektschutz) | Formel Annahme; Aufbau Riegel **Festlegung Auftraggeber 29.11.2026** – überholt: 45 min (Annahme bis 0.9.0) |
| `umwegfaktor` | 1,4 | Annahme, zu prüfen |
| `kmh` | ELW/KdoW/MTF/MTW 60, HLF/LF/MLF/TSF/GW 50, TLF/DLK/SW 45 km/h (Präfix des Typs) | Annahme |
| `ausrueckMin` | FF 7 min (Spanne 5–8 min), BF 1,5 min; Wache kann `ausrueckzeit_min` angeben | Annahme |
| `maxAnfahrtMin` | 45 min (Option im UI); Pflichtfahrzeuge unabhängig davon | Annahme |
| ohne Koordinate | Fahrzeug nicht eingeplant, Hinweis (Ausnahme: Pflichtfahrzeug, dann Ersatzwert 30 min + Aufbau) | Vorgabe/Annahme |
| zu spät für Riegel | Bereitschaft + Mindest-Wirkzeit (30 min) später als die „möglich“-Front an der Linie | Wirkzeit am 29.11.2026 vom Auftraggeber unverändert bestätigt |
| Bereitstellungsraum begrenzt | max. 3 Reserve, 2 Führung, 2 Personal (nächste zuerst); weitere „nicht benötigt“ | Annahme |
| Großtanker | Typen `TW `, `LTW`, `WLF`: nur Wasserversorgung/Pendelverkehr, dort bevorzugt; nicht für Grundschutz | Annahme |

### Pflichtfahrzeuge und Grundschutz (Vorgabe Auftraggeber)

| Parameter | Wert | Status |
|---|---|---|
| `pflichtFahrzeuge` | se-hlf20, se-lfkats, se-lf20 (LZ Seelscheid); je Fahrzeug im UI änderbar (Häkchen „Pflicht“) | **Vorgabe Auftraggeber** |
| Vorrang | Pflichtfahrzeuge erhalten Aufgaben vor allen anderen; Sicherheitsregeln gelten weiter; ohne sichere Aufgabe „Pflichtfahrzeug – bereitgestellt“ im Bereitstellungsraum (nicht Reserve) mit Begründung | Vorgabe |
| nicht verfügbar | nicht eingeplant, deutlicher Hinweis | Vorgabe |
| `grundschutz.wachen` | Gerätehäuser lz-nk (Sankt-Franziskus-Weg 3), lz-se (Hausener Straße 2) | Vorgabe |
| Auswahl | verfügbares, wasserführendes Fahrzeug einer anderen Kommune, nicht im Einsatz, nicht doppelt; Typstufe HLF/LF vor TLF/MLF/TSF-W vor sonstigen, innerhalb der Stufe kürzeste geschätzte Anfahrt zum Gerätehaus | Vorgabe; Typstufen = **Annahme** |
| ohne Nachbarfahrzeug | „Kein Fahrzeug aus Nachbarkommune verfügbar – Grundschutz nicht sichergestellt“ | Vorgabe |

### Geländewind (`PARAMS.terrain.wind`, vereinfachte diagnostische Korrektur)

| Parameter | Wert | Quelle / Status |
|---|---|---|
| Schalter | `enabled` (UI „Geländewind: an/aus“); aus = einheitlicher Wind (Prüfsummentest, seit 0.9.6 neue Prüfsumme) | Vorgabe |
| Glättung | Box-Filter Radius 2 Zellen, 3 Durchläufe (≈ Gauß) auf Höhe; Sx 2 Durchläufe; Strukturtensor Fenster ±150 m | Annahme |
| Abschattung Sx | max. Horizontwinkel in Luv-Richtung bis 300 m (16 Sektoren, linear interpoliert), Normierung 15°, Gewicht 0,25 | Methode: Winstral, Elder & Davis (2002), J. Hydrometeorology 3; Werte Annahme |
| TPI | Höhe − Mittel im Quadrat ±400 m, Normierung 40 m, Gewicht 0,15 | Methode verbreitet (Weiss 2001, **zu prüfen**); Werte Annahme |
| Luv-/Leehang | Neigung in Windrichtung, Normierung tan 0,3, Gewicht 0,15 | angelehnt an MicroMet (Liston & Elder 2006, **zu prüfen**); Werte Annahme |
| Faktor | 1 − 0,25·Sx + 0,15·TPI + 0,15·Luv, begrenzt 0,5–1,4 | Annahme (Auftrag) |
| Tal | Taltiefe −TPI 5–30 m (linear), Kohärenz Strukturtensor 0,3–0,7; Drehung zur Talachse bis 70 % × √cos(Winkel); Dämpfung quer zum Tal bis 30 % | Annahme |
| Hangwind | nur bei synoptischem Wind < 12 km/h (linear abnehmend); tags bis 2 m/s hangaufwärts (voll ab Sonnenhöhe 20°), nachts bis 1,5 m/s hangabwärts (voll ab −6°); volle Stärke ab Neigung tan 0,3 | Annahme (Größenordnung 1–3 m/s laut Auftrag) |
| Sonnenstand | NOAA „General Solar Position Calculations“ (Deklination, Zeitgleichung, Refraktion 0,833° für Auf-/Untergang) | Formeln aus Literaturkenntnis, Test gegen bekannte Zeiten (±15 min) |
| Tageszeit | Mitte der Prognosestunde; ohne Zeitstempel weder Hangwind noch Feuchtekorrektur | Annahme |
| Ensemble | Stärke aller Geländekorrekturen je Lauf ×0,5–1,5 (gleichverteilt), Referenzlauf ×1 | Annahme |
| Anzeige | Pfeile alle 250 m, Länge 170 m × Faktor (0,45–1,8), Farbe: < 0,75 / 0,75–0,95 / 0,95–1,05 / 1,05–1,2 / > 1,2 | nur Darstellung |
| Nicht modelliert | Massenerhaltung (WindNinja: Phase 3), Wirbel/Leewalzen, feuerinduzierte Winde, Inversionen/Kaltluftseen, Föhn (hier nicht relevant), Bewölkung | Grenze |

### Feinbrennstofffeuchte nach Exposition (`PARAMS.terrain.moisture`)

| Parameter | Wert | Status |
|---|---|---|
| Ansatz | tagsüber dM = −8 %-Pkt. × (cos Einfallswinkel am Hang − cos Zenit), begrenzt −3 … +3 %-Pkt., × Ensemble-Stärke; nachts 0; wolkenlos | **eigene, einfache Annahme**; Fosberg/Rothermel-Korrekturtabellen NICHT übernommen (Werte nicht sicher bekannt) |
| Wirkung | 1-h und 10-h voll, 100-h nicht | Annahme |
| Quantisierung | 0,25 %-Pkt. für die Ratentabelle | Rechentechnik |

### Gemessene Wirkung und Laufzeit (tests/model.test.mjs, Node 22, Sandbox)

| Lage | Rechenzeit Ensemble 24+1 aus / an | Fläche 6 h „möglich“ | Referenzlauf 6 h |
|---|---|---|---|
| Hang südl. Gemeindegebiet, Grünland, 6 km/h SW | 127 / 617 ms | 561,6 → 542,8 ha (−3,4 %) | −9,9 % |
| dto., 12 km/h SW | 412 / 1.043 ms | 2.593,6 → 2.457,6 ha (−5,2 %) | −15,0 % |
| Tal bei Eischeid, 6 km/h SW | 153 / 533 ms | −3,5 % | −20,7 % |
| dto., 12 km/h SW | 418 / 681 ms | −0,5 % | −20,1 % |

## Neu in 0.4.2 (Befunde zum Nutzer-Screenshot „nur zwei Fahrzeuge an der Front“)

### Befunde (Code-Belege)

| Beobachtung | Ursache | Beleg |
|---|---|---|
| nur EINE Riegellinie | Ohne OSM-Daten erzeugt `lineSuggestions` genau eine geometrische Ersatzlinie: die erste Lage quer zur Hauptrichtung, die alle Bedingungen erfüllt, und kehrt sofort zurück. Es werden keine Alternativen bewertet, die Verwerfungszähler bleiben 0. | `js/suggest.js` (geometrischer Zweig in `lineSuggestions`, `return` in der Schleife über `d`) |
| wenige Fahrzeuge an der Linie | Grundbesetzung = `ceil(Länge / sectionPerVehicleM)` (**100 m**, Festlegung Auftraggeber 29.11.2026 – überholt: 300 m bis 0.9.0), gekappt auf `maxVehiclesPerLine` (**12**, abgeleitet – überholt: 4 bis 0.9.0). Abschnitte ohne rechtzeitig einsatzbereites Fahrzeug bleiben frei (Sicherheitsregel: Bereitschaft + `lineMinLeadMin` ≤ Ankunft der „möglich“-Front). | `js/suggest.js` (`lineTasks`, Prüfung `ready + lineMinLeadMin > line.minArrivalMin`) |
| kein Objektschutz | `threatenedObjects` braucht `osm.objects.wohnbebauung`; ohne OSM-Daten gibt es keine Gebäudedaten. Mit OSM gilt: Bebauung höchstens `objectThreatDistM` (50 m) von der 6-h-„möglich“-Zone entfernt. | `js/suggest.js` (`threatenedObjects`), `PARAMS.suggestions.objectThreatDistM` |
| wasserführende Fahrzeuge als „Reserve“ | Es gab nur Aufgaben zur ERSTEN Bereitschaftsstufe (früheste Bereitschaft). Fahrzeuge der zweiten Stufe (z. B. Löschzug im anderen Gemeindeteil, 40 statt 25 min) waren für die vorderste Linie zu spät und fielen deshalb pauschal in den Bereitstellungsraum. Die zweite Prüfgrenze wurde nur gezeichnet, aber nicht zur Planung genutzt. | `js/suggest.js` (`lineInfo.second`), `js/app.js` (`ready-label r2`) |
| Grundschutzfahrzeug im Bereitstellungsraum | Der Grundschutz wurde ZULETZT berechnet und durfte nur Fahrzeuge nehmen, die nicht „eingeplant“ waren – auch die bloße Reserve/Bereitstellung galt als eingeplant. Damit verdrängte die Reserve die Vorgabe Grundschutz. | bis 0.4.1: `grundschutz(..., planned, ...)` am Ende von `compute` |

### Korrekturen

| Thema | Neu | Status |
|---|---|---|
| Reihenfolge | Einsatzaufgaben (Riegel, Objektschutz, Wasserversorgung) → **Grundschutz (Vorgabe)** → Verstärkung/Flanke → Bereitstellungsraum. Ein Grundschutzfahrzeug steht am Gerätehaus und erscheint nie im Bereitstellungsraum. | Vorgabe umgesetzt |
| Auffanglinie zweite Stufe (`secondStageLines`, `lineMinSeparationM`) | Sind Fahrzeuge für die vorderste Linie zu spät einsatzbereit, wird eine zweite Riegelstellung gegen die „möglich“-Zone zum SPÄTEREN Prüfzeitpunkt gesucht (mind. 200 m hinter der ersten). Findet sich keine, wird das begründet. | Annahme |
| Verstärkung/Ablösung (`lineReinforceToMax`) | Bleiben rechtzeitig einsatzbereite Löschfahrzeuge übrig, werden offen gebliebene Abschnitte nachbesetzt, statt die Fahrzeuge zu parken. **Geändert in 0.9.1:** nur noch bis zur Grundbesetzung der Linie (`ceil(Länge / 100 m)`), nicht mehr bis `maxVehiclesPerLine` – sonst hätten 12 Fahrzeuge auf einer 250 m langen Linie gestanden. Die 100 m je Fahrzeug sind seit 0.9.1 eine **Festlegung des Auftraggebers vom 29.11.2026** (überholt: 300 m, Annahme bis 0.9.0); der Ablösungsbedarf bleibt offen. | Festlegung (100 m) + Annahme (Nachbesetzung), **offen** |
| Flankensicherung (`maxFlankVehicles`, `flankOffsetM`) | Neue Aufgabe „Flanke“: bis zu 2 übrige wasserführende Fahrzeuge seitlich der Hauptausbreitungsrichtung (seitliche Ausdehnung der „möglich“-Zone + 150 m je Stufe). KEINE durchgehende Flankenlinie, keine Barrierenprüfung. | Annahme, **offen** |
| Begründung je Fahrzeug im Bereitstellungsraum | Jedes Fahrzeug nennt den konkreten Grund (zu spät für Riegel X, kein sicherer Standort, Aufgaben an früher bereite Fahrzeuge vergeben, kein Löschwasser) und seine Bereitschaftszeit. | – |
| Hinweis geometrische Linie | Ohne OSM weist die App ausdrücklich darauf hin, dass genau eine Ersatzlinie je Bereitschaftsstufe erzeugt und keine Alternative bewertet wird. | – |
| Kartenbeschriftungen | Überlappende Label (Fahrzeuge, Linien, Prüfgrenzen, Horizonte) werden nach dem Zeichnen gemessen und senkrecht/waagerecht versetzt; die Markerposition bleibt unverändert (nur Anzeige). | – |

Unverändert (bewusst NICHT aufgeweicht): Mindestabstand zur „möglich“-Zone, Sicherheitspuffer `vehicleSafetyMin`,
Mindest-Wirkzeit `lineMinLeadMin`, Mindestabstand zum 1-h-Bereich, Befahrbarkeitsprüfung, Pflichtfahrzeug-Vorrang.

## Neu in 0.5.0 (Ortssuche)

Die Suche enthält **keine Modellparameter**; sie liefert nur Orte. Trotzdem gehen Annahmen und Festlegungen ein, die die
Lagebeurteilung beeinflussen können:

| Thema | Festlegung | Status |
|---|---|---|
| Suchgebiet | Neunkirchen-Seelscheid + alle Kommunen mit gemeinsamer Grenze laut DVG1 (Overath, Siegburg, Ruppichteroth, Lohmar, Much, Hennef). Außerhalb gibt es nur Koordinaten oder die Online-Suche. | Festlegung (Gebiet der Fahrzeugdaten) |
| Ortsteile | „Ortsteil“ = benannte **Ortslage** des Basis-DLM (`AX_Ortslage`, Attribut `NAM`). Das ist nicht identisch mit den amtlichen Ortsteilen/Wohnplätzen; kleine Weiler ohne Ortslage fehlen. | **Annahme**, mit dem Auftraggeber zu prüfen |
| Mittelpunkt einer Straße | diejenige Hausadresse, die dem Schwerpunkt aller Adressen der Straße am nächsten liegt (liegt damit sicher an der Straße, anders als der geometrische Schwerpunkt). | Annahme (nur Anzeige) |
| Fläche statt Punkt | Straße, Ortsteil und Kommune zoomen auf die umschließende BBox (Straße mit 15 % Rand); „Als Zündpunkt setzen“ nimmt dort den Mittelpunkt. Das ist **kein** Hinweis auf den tatsächlichen Brandort. | Annahme (Anzeige) |
| Gleichnamige Straßen | Straßen gleichen Namens in einer Gemeinde (unterschiedliche Straßenschlüssel) bleiben getrennt; unterschieden wird über die Ortslage. Treffer in Neunkirchen-Seelscheid stehen vor Treffern aus Nachbarkommunen (Bonus). | Annahme (Ranking) |
| Hausnummern | Zusatz wird berücksichtigt („12a“); unbekannter Zusatz → Hausnummer ohne Zusatz mit Hinweis; Bereiche („12-14“) werden auf die erste Nummer abgebildet; unbekannte Nummer → Straße mit Hinweis. | Annahme |
| Lagequalität der Adressen | Kennzeichen A/B/C aus `gebref` wird angezeigt; die Bedeutung ist **zu prüfen** (Formatbeschreibung in der Erstellungsumgebung nicht abrufbar). Die Koordinate ist die **Gebäudereferenz**, nicht die Zufahrt. | **offen** |
| Tippfehlertoleranz | eine Vertauschung/Auslassung (OSA-Distanz 1), ab 8 Zeichen zwei. Keine phonetische Suche. | Annahme |
| Koordinaten | ETRS89 = WGS84 gesetzt (Abweichung < 1 m, wie beim DGM). UTM nur Nordhalbkugel; Gauß-Krüger (DHDN) wird **abgelehnt** statt genähert. Koordinaten außerhalb von Suchgebiet oder DGM werden gekennzeichnet. | Festlegung |
| Rettungspunkte: Aktualitätsfrist | Warnung, wenn die Veröffentlichung mehr als **7 Monate** zurückliegt (`PARAMS` unabhängig, Konstante `rpMaxAgeMonths` in `js/search.js` und `KWF.maxAgeMonths` in `js/app.js`). Das KWF exportiert etwa zweimal jährlich; die Frist ist eine **Annahme** auf dieser Grundlage. | Annahme |
| Rettungspunkte: Ausschnitt | Nur Punkte im Gebiet (BBox + ca. 2 km): 655 von 71.621. Inhalt unverändert. Ob die Weitergabe eines Ausschnitts unter **CC BY-ND 4.0** zulässig ist, ist **lizenzrechtlich zu prüfen**. | **offen** |
| Rettungspunkte: Darstellung | Marker ab Zoom 13, Nummer ab Zoom 14; Nummern, die andere Kartenbeschriftungen überdecken würden, werden ausgeblendet (Marker und Popup bleiben erreichbar). Dadurch sind bei dichter Lage **nicht alle Nummern gleichzeitig lesbar**. | Annahme (Anzeige) |
| Online-Suche | Nur auf ausdrückliche Aktion, höchstens 1 Anfrage/s, `bounded=1` auf das Gebiet, keine Weitergabe personenbezogener Daten (kein `email`-Parameter gesetzt). Der eingegebene Suchtext verlässt dabei das Gerät – darauf weist die Listenzeile hin. | Festlegung, Nutzungsbedingungen **zu prüfen** |
| Datenschutz | Suchindex und Rettungspunkte liegen offline im Projekt; ohne Online-Suche verlässt kein Suchtext das Gerät. Jede Auswahl wird lokal im Sitzungsprotokoll vermerkt (Hash-Kette). | Festlegung |

## Neu in 0.6.0 (Wasserversorgung)

**Simulation mit Annahmen, keine Einsatzplanung.** Alle Werte stehen in `js/water-params.js` (`PARAMS.wasser`,
Parameterversion `0.1.0-entwurf`). **Nichts davon ist validiert**: kein Abgleich mit einem Löschwasserkataster, keine
Pumpenkennlinien, keine Ortskenntnis. Kennzeichnung wie im Modul: `[V]` Vorgabe Auftraggeber, `[App]` aus den
bestehenden App-Parametern übernommen (dort selbst Annahme), `[F]` Faustwert aus der Feuerwehrausbildung
(**Primärquelle nicht eingesehen**), `[P]` physikalisch begründet, `[A]` Annahme ohne belegte Quelle.

### Zeit und Verfahren

| Parameter | Wert | Status | Bemerkung |
|---|---|---|---|
| `horizonMin` | 360 min | `[V]` | Prognosezeitraum 6 h wie im übrigen Lagebild |
| `dtMin` | 1 min | `[V]` | Warteschlangen rücken zu Beginn des nächsten Schrittes nach, Diskretisierungsfehler ≤ 1 min je Vorgang |
| Fahrwege | Luftlinie × Umwegfaktor | `[App]` | **kein Routing**, keine Steigungen, Engstellen, Wendeprobleme |
| Determinismus | keine Zufallszahlen | – | gleiche Eingabe ⇒ gleiches Ergebnis (durch Test abgesichert) |

### Wasserbedarf der Abnehmer (`bedarf`)

| Parameter | Wert | Status | Bemerkung |
|---|---|---|---|
| Riegelstellung je Fahrzeug | 2 C-Rohre × 150 l/min = 300 l/min | `[A]` | Auftrag nennt 100–200 l/min je Rohr; 150 l/min als Mittelwert. **Zu prüfen:** tatsächliche Rohranzahl je Fahrzeug |
| Objektschutz je Fahrzeug | 2 × 100 l/min = 200 l/min | `[A]` | **zu prüfen** |
| Flankensicherung | wie Riegelstellung (300 l/min) | `[A]` | Festlegung der Integration 0.6.0, **mit der Feuerwehr zu prüfen** |
| Wenderohr (`mode: "wenderohr"`) | 800 l/min | `[A]` | in der App derzeit nicht gesetzt |
| `einsatzAnteil` | 1,0 | `[A]` | durchgehende Wasserabgabe, konservativ; realistisch kleiner (Pausen, Umsetzen) – **festlegen** |
| Tanknachfüllung des Abnehmers | 400 l/min, erst ab 50 % Beckenfüllung | `[A]` | damit der Tank des Abnehmers das Becken nicht leert |
| `maxAbstandBeckenM` | 400 m | `[A]` | nur Hinweis in der Oberfläche, keine Rechengröße |
| Beginn des Bedarfs | ab der **Bereitschaftszeit des jeweiligen Fahrzeugs** (`readyMin` aus `js/suggest.js`) | `[App]` | Auffanglinie der zweiten Bereitschaftsstufe liefert dadurch automatisch spätere Abnehmer |

### Entnahmestellen (`quellen`)

| Parameter | Wert | Status | Bemerkung |
|---|---|---|---|
| Hydrant ohne Angabe | 800 l/min | `[A]` | entspricht dem kleinsten Löschwasserbedarfswert (48 m³/h) der Tabelle in **DVGW W 405**; das ist der Bedarf eines Versorgungsgebiets, **keine Leistungszusage je Hydrant**. Normtext nicht eingesehen. **Zu prüfen: Löschwasserkataster / Wasserversorger** |
| Hydrant nach Durchmesser | ≤ 80 mm: 600; ≤ 100: 800; ≤ 150: 1.200; sonst 1.600 l/min | `[A]` | grobe Staffel ohne Quelle, **zu prüfen** |
| Hydrant: OSM-Tags | `flow_rate`, `fire_hydrant:flow_capacity`, `…:flow_rate`, `flow_capacity` (m³/h und l/s umgerechnet) | – | gelten als **ungeprüft** |
| Füllplätze je Hydrant | 1 gleichzeitig | `[A]` | ein Standrohr; Doppelstandrohr **zu prüfen** |
| Rüstzeit Hydrant | 3 min je Füllung | `[A]` | Standrohr setzen, kuppeln, abkuppeln |
| Offenes Gewässer: Füllrate | Nennförderstrom × 0,5 | `[A]` | Saughöhe, Saugleitung, Tankfüllleitung. **Zu prüfen** |
| Offenes Gewässer: gleichzeitig | 2 Fahrzeuge | `[A]` | setzt zwei nutzbare Saugstellen voraus – vor Ort selten gegeben |
| Rüstzeit offenes Gewässer | 6 min je Füllung | `[A]` | |
| Zuschlag „unsicheres“ Gewässer | 10 min bei der Auswahl | `[A]` | Steuergröße, keine physikalische Größe |
| Löschwasserteich/-behälter ohne Tag | 100 m³ | `[A]` | **zu prüfen**, Kataster |
| Gewässer „ausreichend“ ab | 5.000 m² Fläche; Fluss = ausreichend, Bach = unsicher | `[A]` | Wasserführung im Sommer unbekannt, reine Typzuordnung. Die App liefert für Gewässerflächen **keine Fläche** mit (`js/osm.js` setzt nur den Mittelpunkt) – sie werden deshalb als „unsicher, Größe unbekannt“ eingestuft |
| Gewässer verworfen unter | 300 m² | `[A]` | |
| Zugang zum Gewässer | befahrbarer Weg ≤ 30 m | `[A]` | Uferbeschaffenheit, Saughöhe, Wenden **nicht** geprüft |
| `maxPendelM` | 8.000 m Luftlinie | `[A]` | weiter entfernte Entnahmestellen werden nicht angefahren |
| Manuell gesetzte Stelle ohne Typ | wie Hydrant ohne Angabe (800 l/min) | `[A]` | in der Oberfläche als Annahme gekennzeichnet |

**Grundsätzlich:** Entnahmestellen aus OpenStreetMap sind **ungeprüft** (Lage, Existenz, Ergiebigkeit). Die Oberfläche
kennzeichnet sie (gestrichelter Rand, „?“, Tabellenspalte). Verifiziert sind nur die in der App bestätigten Punkte.
**Ohne OSM-Daten werden keine Entnahmestellen angenommen**; der Reiter weist darauf hin.

### Schlauchleitung / Förderstrecke (`schlauch`)

| Parameter | Wert | Status | Bemerkung |
|---|---|---|---|
| Grenze Schlauch ↔ Pendelverkehr | 600 m Schlauchweg | `[V/A]` | im Auftrag als Beispiel genannt, konfigurierbar |
| Umwegfaktor Schlauchweg | 1,2 | `[App]` | wie `suggestions` |
| Druckverlust B-Leitung | 1,0 bar je 100 m bei 800 l/min, quadratisch mit Q | `[F]` | Ausbildungsfaustwert, Primärquelle nicht eingesehen; Schlauchalter/-typ unberücksichtigt |
| max. Förderstrom je Leitung | 1.200 l/min | `[A]` | eine B-Leitung; zwei parallele Leitungen **nicht** modelliert |
| Auslegungsreserve | Bedarf × 1,25, mindestens 400 l/min | `[A]` | |
| Pumpenausgangsdruck | 8 bar | `[F/A]` | **keine Pumpenkennlinie**, fester Wert je Fahrzeug |
| Mindesteingangsdruck | 1,5 bar | `[F]` | |
| Höhendruck | 0,1 bar je m | `[P]` | 10 m Wassersäule ≈ 0,98 bar |
| Höhenprofil | DGM 25 m, Schritt 25 m entlang der Luftlinie, höchster Punkt maßgebend | – | DGM1 NRW, Geobasis NRW, dl-de/zero-2-0; der echte Schlauchweg kann anders verlaufen. Ohne DGM wird die Höhe **nicht** geprüft |
| Aufbauzeit | 10 min + 2 min je 100 m | `[A]` | hängt an Personal und Gelände |
| Pumpenstandorte | gleichmäßig verteilt | `[A]` | Befahrbarkeit der Standorte **nicht** geprüft |

### Pendelverkehr (`pendel`)

| Parameter | Wert | Status | Bemerkung |
|---|---|---|---|
| Umwegfaktor Fahrweg | 1,3 | `[App]` | wie `suggest.waterText` |
| Geschwindigkeit Straße / Waldweg | 25 / 10 km/h | `[App]` / `[A]` | langsamer Anteil = Abstand zur nächsten Straße. **Zu prüfen** |
| Füllrate am Hydranten | min(Pumpe, Ergiebigkeit), höchstens 1.600 l/min | `[A]` | max. 2 B-Leitungen |
| Füllrate ohne Pumpe (TW/LTW) | 800 l/min | `[A]` | **zu prüfen** – für die Großtanker entscheidend |
| Entleeren ins Becken | 1.600 l/min (ohne Pumpe 800) | `[A]` | Auftrag nennt 1.600–2.000 l/min |
| Rüstzeit am Becken | 2 min je Entleerung | `[A]` | |
| Anfahrt mit vollem Tank | ja | `[A]` | Fahrzeuge entleeren zuerst ins Becken |
| max. Anfahrt | 90 min | `[A]` | Großtanker werden trotz langer Anfahrt bevorzugt |
| Großtanker ab | 8.000 l oder Typ `TW`/`LTW`/`WLF` | `[A]`/`[V]` | bevorzugte Auswahl (Auftrag: Großtanker bevorzugen) |
| TLF ab | 2.400 l oder Typ `TLF`/`PTLF` | `[A]` | |
| Reservefaktor der Planung | 1,15 | `[A]` | |
| Beckenwechsel nach | 3 min Warten | `[A]` | |
| Nachplanung | max. 6 Durchläufe, ab 5 % ungedecktem Bedarf | `[A]` | nur Verbesserungen werden übernommen |

### Pufferbecken (`becken`)

| Parameter | Wert | Status | Bemerkung |
|---|---|---|---|
| Volumen | 5.000 l | `[V]` | Faltbehälter laut Auftrag |
| **Einspeisestellen je Becken** | **3** | **`[V]`** | **Festlegung Auftraggeber 29.11.2026** – überholt: 1 (Annahme bis 0.9.0). Mit 1 Einspeisestelle entfielen im Entwurfsszenario ca. 23 % der Einsatzzeit der Pendelfahrzeuge auf Wartezeit am Becken. Gemessene Wirkung der Änderung: in einer beckenbegrenzten Kontrolllage (ein Abnehmer 1.200 l/min, drei Hydranten, acht TLF 4000) steigt die Lieferung von 813 auf 1.200 l/min (Deckung 68 % → 100 %), der Wartezeitanteil am Becken sinkt von 42,1 % auf 11,6 %. In der synthetischen E2E-Lage bleibt die Wirkung aus, weil dort die **Entnahmestelle** der Engpass ist (siehe Abschnitt „Neu in 0.9.1“). |
| Aufbauzeit | 5 min ab Eintreffen des ersten zugeordneten Fahrzeugs | `[A]` | |
| Becken je Gruppe | Bedarf / 600 l/min, aufgerundet, höchstens 4 | `[A]` | reine Dimensionierungsregel |
| **Becken ohne Abnehmer** | als **„Reservestandort“** gekennzeichnet, **nicht eingeplant** | Festlegung 0.6.0 | Die Dimensionierungsregel kann mehr Becken erzeugen, als die Zuordnung „Abnehmer → nächstes Becken“ nutzt. Solche Becken erhalten keine Versorgung und keine Pendelfahrzeuge, erscheinen gestrichelt auf der Karte, mit eigenem Hinweis in der Liste und `rolle` im Export. **Ob sie aufgebaut werden, entscheidet die Einsatzleitung** (vorher wurden sie stillschweigend mitgeplant) |
| Abnehmer-Cluster | 400 m | `[A]` | |
| Standort | 80 m hinter dem Abnehmerschwerpunkt (vom Brand weg), Suchradius 600 m, Mindestabstand 20 m zwischen Becken | `[A]` | |
| Sicherheitsabstand zur „möglich“-Zone | 100 m, Zeitbezug 6 h | `[A]` | Ersatzkriterium, wenn kein Standort außerhalb liegt: Zone darf den Standort frühestens 120 min nach Bereitschaft erreichen |
| Standortbewertung Waldweg | 50 m Strafmaß gegenüber Straße | `[A]` | |
| Untergrund, Platzbedarf, Gefälle | **nicht geprüft** | – | ein Faltbehälter braucht eine ebene Fläche – die Simulation kennt sie nicht |

### Fahrzeugauswahl und Ausschlüsse (`fahrzeuge`)

| Regel | Status | Bemerkung |
|---|---|---|
| Fahrzeuge der Kommune Neunkirchen-Seelscheid ausgeschlossen | `[V]` | eigene Kräfte für Riegel/Objektschutz/Grundschutz |
| Pflichtfahrzeuge (`se-hlf20`, `se-lfkats`, `se-lf20`) ausgeschlossen | `[V]` | aus `PARAMS.pflichtFahrzeuge` |
| Grundschutzfahrzeuge an den Gerätehäusern ausgeschlossen | `[V]` | aus `suggest.grundschutz` |
| Abnehmer selbst (Riegel, Auffanglinie, Flanke, Objektschutz) ausgeschlossen | `[A]` | ein Fahrzeug hat eine Aufgabe |
| Fahrzeuge im **Bereitstellungsraum** und mit der Vorschlagsaufgabe **„Wasserversorgung“** bleiben verfügbar | Festlegung 0.6.0 | Sie sind Reserve bzw. genau für diese Aufgabe gedacht. Folge: Die Fahrzeugliste des Wassermoduls kann von den Vorschlägen im Reiter „Lage“ abweichen (dort „Wasserversorgung/Pendelverkehr“ als grobe Abschätzung, hier die gerechnete Zuteilung). **Mit der Feuerwehr abzustimmen** |
| Typen ohne Löschwasser (`ELW, KdoW, MTF, MTW, DLK, DL, GW, RW`) ausgeschlossen | `[App]` | wie `suggestions.noWaterTypes` |
| Tankvolumen unbekannt oder 0, Anfahrt nicht schätzbar, Anfahrt > 90 min | `[A]` | Ausschluss mit Begründung im Reiter |
| Anfahrtszeiten | `[App]` | aus `js/dispatch.js` (Ausrückzeit + Luftlinie × Umwegfaktor ÷ Geschwindigkeit), **kein Routing** |
| Besatzung / Atemschutz / Ablösung nach 6 h | **nicht modelliert** | – |

### Engpassdiagnose (`diagnose`)

| Parameter | Wert | Status |
|---|---|---|
| Entnahmestelle „überlastet“ | ≥ 90 % belegt **und** Ø Wartezeit > 5 min je Füllung | `[A]` |
| Engpass allgemein | Pendelfahrzeuge warten > 25 % ihrer Einsatzzeit | `[A]` |
| Hinweis Becken | Ø Wartezeit je Fahrzeug > 10 min | `[A]` |
| eingeschwungener Zustand | mindestens die letzten 60 min des Zeitraums | `[A]` |
| Empfehlung „zusätzlich X Tanker“ | Defizit / mittlere Lieferung je eingesetztem Pendelfahrzeug | `[A]`, lineare Hochrechnung, gilt nur ohne Engpass an Quelle/Becken |

### Oberfläche

| Festlegung | Status | Bemerkung |
|---|---|---|
| Zeitregler 0–6 h, Schritt 1 min | `[V]` | entspricht `dtMin`/`horizonMin` |
| Geschwindigkeit 1× / 10× / 60× bezogen auf Echtzeit | `[A]` | 60× = 1 h Simulation je Minute; Position zwischen zwei Minutenwerten **linear** interpoliert |
| Füllstandsanzeige | Prozent des 5.000-l-Beckens, blinkender roter Rand bei leerem Becken | – | |
| Schlauchleitung durchgezogen, Pendelroute gestrichelt | `[V]` | Pendelrouten sind **Luftlinien** zwischen tatsächlich genutzter Entnahmestelle und Becken, aus der Simulation abgeleitet |
| Symbole | H = Hydrant (eckig), ≈ = offenes Gewässer (rund), T = Behälter/Teich (gefüllt), ? = Typ offen (gepunktet) | `[A]` | kein genormtes taktisches Zeichen (**zu prüfen:** Darstellung nach FwDV/DV 102 gewünscht?) |
| Bedienelemente ≥ 52 px (`--tap`), Dark/Light wie `css/app.css` | `[App]` | Tablet mit Handschuhen |

### Offene Fragen an die Feuerwehr / den Auftraggeber (Wasserversorgung)

1. **Löschwasserkataster:** Gibt es eine geprüfte Liste von Entnahmestellen mit Ergiebigkeit (Hydranten, Teiche,
   Saugstellen)? Dann ersetzt sie die OSM-Annahmen vollständig.
2. **Hydrantenergiebigkeit:** Welche Werte darf man im Gemeindegebiet ansetzen (800 l/min ist eine grobe Annahme)?
   Zusagen des Wasserversorgers, auch zur gleichzeitigen Entnahme an mehreren Hydranten?
3. **Füllrate der Großtanker ohne eigene Pumpe** (TW 17000, LTW 14000) am Hydranten und an der Saugstelle?
4. **Entleeren ins Faltbecken:** 1.600 l/min realistisch? ~~Wie viele Fahrzeuge können gleichzeitig einspeisen?~~
   **Am 29.11.2026 festgelegt: 3** (überholt: 1, Annahme bis 0.9.0 – damals der größte Engpass im Modell).
5. **Wasserbedarf je Riegelfahrzeug:** 2 Rohre à 150 l/min durchgehend – oder mit welchem Einsatzanteil? Zählt die
   Flankensicherung wie eine Riegelstellung (derzeit ja)?
6. **Anzahl verfügbarer Faltbehälter (5.000 l) im Kreis** und wer sie bringt – bisher wird angenommen, dass an jedem
   geplanten Standort einer verfügbar ist. Sollen Reservestandorte ohne Abnehmer überhaupt ausgewiesen werden?
7. **Standortkriterien für Becken:** Mindestfläche, Gefälle, Abstand zum Riegel, Räumungsvorlauf – derzeit nur 100 m
   Abstand zur „möglich“-Zone und ein befahrbarer Weg.
8. **Grenze Schlauchleitung ↔ Pendelverkehr:** 600 m sinnvoll? Wie viele B-Leitungen und Verstärkerpumpen stehen zur
   Verfügung?
9. **Pendelgeschwindigkeit** 25 km/h Straße / 10 km/h Waldweg – passt das zu den Erfahrungswerten?
10. **Darstellung:** Sollen die Symbole taktischen Zeichen folgen? Welche Angaben gehören in Ausdruck und Export für
    die Einsatzleitung?
11. **Ablösung/Betriebsdauer:** Was passiert nach 6 h – soll die Simulation Ablösezyklen abbilden?
12. **Fahrzeugzuteilung:** Dürfen Fahrzeuge aus dem Bereitstellungsraum für die Wasserversorgung verplant werden
    (derzeit ja)? Soll die Vorschlagsaufgabe „Wasserversorgung“ im Reiter „Lage“ durch die gerechnete Zuteilung des
    Wassermoduls ersetzt werden?

## Neu in 0.7.0 (Rückzugsflächen und Fluchtwege)

Modul `js/safearea.js` / `js/safearea-ui.js`, Parameter `PARAMS.safearea` in `js/params.js` (die Werte stehen
zusätzlich als `SafeArea.DEFAULTS` im Rechenkern; der Block in `params.js` überschreibt sie).

**Grundsatz:** Es wird keine Zahl erfunden und **keine Fläche erfunden**. Ohne Landnutzungsdaten (OSM) gibt das Modul
einen Hinweis aus statt Vorschläge zu produzieren; dann bleibt nur die abgebrannte Fläche, die sich aus der von der
Einsatzleitung gezeichneten Brandfläche ergibt.

### Quellenlage – der wichtigste Befund

**Es gibt keine belegte deutsche Vorgabe mit Zahlen.** Keine der eingesehenen deutschen Quellen nennt eine
zahlenmäßige Mindestgröße eines Sicherheitsbereichs. In Deutschland gilt **LACES** (Lookout, Anchor point,
Communication, Escape route, Safety zone; löste „FRAU“ ab); der Sicherheitsbereich wird dort **qualitativ** beschrieben
(bekanntgeben, frei von Brandlast, keine Gefährdungen, Sammelplatz beim Rückzug), der Rückzugsweg ist zu erkunden, zu
markieren und einzuweisen. Quellen: Taschenkarte 423 „Vegetationsbrandbekämpfung – Sicherheit“ und Fachinfo 312
(Staatliche Feuerwehrschulen Bayern), Taschenkarte Vegetationsbrand (BKS-Portal RLP, 04.07.2023); außerdem existiert
eine DFV-/AGBF-Fachempfehlung „Sicherheit und Taktik im Waldbrandeinsatz“ (Nr. 2, 10.07.2018) bzw.
„… im Vegetationsbrandeinsatz“ (Juni 2020).

Die **gesamte Dimensionierung dieses Moduls stützt sich deshalb auf US-Literatur**:

| Aussage | Quelle | Status |
|---|---|---|
| Radius der Sicherheitsfläche ≥ **4 × maximale Flammenhöhe**; Grenzwert **7,0 kW/m²** (Verbrennung 2. Grades an unbedeckter Haut in unter 90 s); Modell gilt für **ebenes Gelände ohne Wind**; „für die meisten Feuer müssen Sicherheitsflächen breiter als 20 m sein“. **Der Faktor 4 ist seit 0.9.1 nicht mehr maßgeblich** (Festlegung Auftraggeber 29.11.2026: 6 ×); der Mindestradius von 10 m aus derselben Quelle gilt weiter | Butler, B. W. & Cohen, J. D. (1998): *Firefighter Safety Zones: A Theoretical Model Based on Radiative Heating.* Int. J. Wildland Fire 7(2):73–77, doi:10.1071/WF9980073 | **belegt** |
| Überblick, Forschungsbedarf, Grundlage der neueren Regel SSD = 8 · Δ · Vegetationshöhe (vom Autor selbst als **vorläufig** bezeichnet) | Butler, B. W. (2014): Int. J. Wildland Fire 23(3):295–308, doi:10.1071/WF13021 | **belegt** |
| Empirische Auswertung von Entrapments: ohne Feuerschutzzelt und bei Hang < 25 % rund 20–50 m bei Flammen unter 10 m, darüber das 1- bis 4-fache der Flammenhöhe. **Die Vierfach-Regel ist eher zu klein**: für *nicht*-tödliche Verletzungen lagen die Abstände beim 1–2-, 6–7- bzw. 12–16-fachen der früheren 4×-Regel (Timber/Brush/Grass). **Auf diesen Befund stützt sich die Festlegung des Auftraggebers vom 29.11.2026 auf 6 × Flammenlänge** (Untergrenze des berichteten Bereichs); eine belegte deutsche Vorgabe mit Zahlen gibt es weiterhin nicht | Page, W. G. & Butler, B. W. (2017): Int. J. Wildland Fire 26:655–667, doi:10.1071/WF16213 (Open Access) | **belegt** |
| Δ (Hang-/Wind-Zuschlag) liegt zwischen 1 und 10, Butler hält 1 bis 5 für wahrscheinlicher; Rechenbeispiel 3 ft Sagebrush, 20 % Hang, 10 mph Wind → Δ = 4; Zuschlag 10 ft Radius je 20 Einsatzkräfte, 5 ft je Fahrzeug; bei Hang über 40 % soll die Fläche 6- bis 10-fach größer sein | NWCG „Safety Zone Research“ und USFS-Zusammenfassung 2019 | **Primärabgleich offen** – die Hosts (nwcg.gov, fs.usda.gov, research.fs.usda.gov) waren aus der Entwicklungsumgebung nicht erreichbar; die Angaben stammen aus Suchindex-Auszügen. **Butlers Zuschlagstabelle konnte nicht im Original geprüft werden.** |
| Flammenlänge **L[m] = 0,0775 · I[kW/m]^0,46**; Feuerlinienintensität I = H · w_a · r | Byram (1959), metrische Form nach Alexander (1982) | **belegt** |
| Gehgeschwindigkeit **v = 6 · exp(−3,5 · \|s + 0,05\|) km/h**, abseits der Wege Faktor 3/5 | Tobler, W. (1993) Hiking Function | belegt, **Originaltext nicht eingesehen** |

**Weitere Negativbefunde:** Das vfdb-Merkblatt MB 05-04 behandelt **nicht** Sicherheit, sondern Löschwasserzusätze; ein
vfdb-Merkblatt mit zahlenmäßigen Vorgaben zu Sicherheitsbereichen wurde **nicht gefunden**. Ein „Waldbrandhandbuch
NRW“ wurde **nicht gefunden** (gefunden: Taschenkarte Waldbrand des IdF NRW, Waldbrandvorsorgekonzept Wald und Holz
NRW 2022 – beide nicht öffnbar).

### Parameter (`PARAMS.safearea`)

| Parameter | Wert | Status |
|---|---|---|
| `residenceTimeConst` | 384 (t_res = 384/σ in min, σ in 1/ft) | **zu prüfen** (meist Anderson 1969 zugeschrieben, Primärabgleich offen) |
| `byramA` / `byramB` | 0,0775 / 0,46 | belegt (Byram 1959) |
| Bezugsstunde der Flammenlänge | ungünstigste Wetterstunde im Prognosehorizont | Annahme (konservativ) |
| Hang in der Flammenlänge | **nicht** berücksichtigt (Hang wirkt über Δ) | Annahme, vermeidet Doppelzählung |
| Randbrennstoff | ungünstigste Klasse mit ≥ 5 % Anteil am Flächenumfang (`edgeShareMin`); bei Flächen mit eigener Brandlast zusätzlich die eigene Klasse | Annahme |
| `ssdFlameFactor` | **6** | **Festlegung Auftraggeber 29.11.2026**, gestützt auf Page & Butler (2017) – überholt: 4 (Butler & Cohen 1998, bis 0.9.0), laut Page & Butler (2017) **zu klein**. Einzige maßgebliche Stelle: `PARAMS.safearea.ssdFlameFactor` in `js/params.js` |
| `minSsdM` | 10 m Radius (= 20 m Breite) | belegt (Butler & Cohen 1998) |
| `deltaSlopePerTan` | Δ_Hang = 1 + 7,5 · Steigung(tan), nur bergauf | **Annahme** (Interpolation, s. u.) |
| `deltaWindPerRef` / `windRefKmh` | Δ_Wind = 1 + 0,6 · (Wind / 16,09 km/h) | **Annahme** (Interpolation, s. u.) |
| `deltaMax` | Δ ≤ 10 | belegt (NWCG-Wertebereich) |
| `addPer20PersonsM` / `addPerVehicleM` | 3,048 m je 20 Einsatzkräfte / 1,524 m je Fahrzeug | belegt (10 ft / 5 ft), Primärabgleich offen |
| `defaultPersons` / `defaultVehicles` | 9 / 1 | **Annahme** (eine Gruppe je Fahrzeug) |
| `conditionalFactor` | ab 70 % des Soll-Radius „bedingt geeignet“ | **Annahme** |
| `minAreaCells` | 4 Zellen (2.500 m²) | Annahme |
| `maxAreas` / `maxAreaDistM` | 12 Flächen / 3.000 m um den Brandschwerpunkt | Annahme |
| `blackAfterMin` | 30 min nach Durchzug der Front gilt die Fläche als abgebrannt | **Annahme, mit der Feuerwehr zu klären** |
| `roadKmh` / `trackKmh` | 40 km/h Straße / 20 km/h Wirtschafts-/Waldweg | **Annahme, kein Beleg gefunden** |
| `slopeSlowK` | v = v₀ / (1 + 4 · Steigung bergauf); bergab keine Beschleunigung | **Annahme, kein Beleg** |
| `footOffPath` | Fußweg abseits der Wege × 0,6 | belegt (Tobler) |
| `reactionMin` | 2 min (Erkennen, Rückzugsbefehl, Aufsitzen) | **Annahme** |
| `maxRouteMin` | 60 min Suchgrenze | Annahme |
| `bufferMin` | 15 min Sicherheitspuffer auf die Fluchtzeit | **Annahme** |
| `warnReserveMin` | unter 10 min Reserve = „knapp“ | **Annahme** |
| `routeHoldMin` (0.9.12) | 120 min: so lange nach der Einsatzbereitschaft soll der Weg offen bleiben, sonst wird ein Umweg gesucht | **Annahme** |

**Herleitung von Δ (Annahme).** Die Originaltabelle lag nicht vor. Δ wird multiplikativ angesetzt und auf die beiden
belegten Stützstellen gelegt:

* Δ(0 % Hang, 0 Wind) = 1 (Definition der Regel)
* Δ(20 % Hang, 10 mph) = 4 → mit Δ_Hang(0,20) = 2,5 folgt Δ_Wind(10 mph) = 1,6
* Prüfpunkt: Δ(40 % Hang, 10 mph) = 4,0 · 1,6 = **6,4** – liegt im belegten Band 6 bis 10

Ergebnis: `Δ = clamp((1 + 7,5·tan) · (1 + 0,6·u/16,09), 1, 10)`. **Wichtig:** Die Flammenlänge enthält den Wind bereits
über Rothermel; Δ_Wind wirkt zusätzlich. Das ist bewusst konservativ, kann den Wind aber **doppelt zählen** – an der
Originaltabelle bzw. mit der Feuerwehr zu prüfen. Bergab wird **kein** Abschlag gerechnet (Δ_Hang ≥ 1), weil die
Quellen dafür keinen Faktor hergeben.

**Flammenhöhe vs. Flammenlänge:** Butler & Cohen beziehen sich auf die Flammen*höhe*, dieses Modul rechnet mit der
Flammen*länge* nach Byram, weil nur diese aus dem Modellkern ableitbar ist. Bei Wind und Hang ist die Flammenlänge
**größer** als die Höhe; der Ansatz ist damit konservativ, aber nicht identisch mit der Quelle. **Zu prüfen.**

### Kandidatenflächen

| Flächentyp | OSM-Herkunft | erreichbare Höchstbewertung | Begründung |
|---|---|---|---|
| Gewässer | `natural=water`, `landuse=reservoir|basin` | bedingt | ohne Brandlast, aber nicht befahrbar |
| Abgebrannte Fläche | aus der gezeichneten Brandfläche | geeignet | „the black“; Glutnester/Rückzündung als Hinweis |
| Steinbruch | `landuse=quarry` | geeignet | ohne Brandlast |
| Parkplatz | `amenity=parking` | geeignet | ohne Brandlast |
| Sportfläche | `leisure=pitch|track|sports_centre` | geeignet | ohne Brandlast |
| Hof-/Betriebsfläche | `landuse=farmyard` | geeignet | ohne Brandlast |
| Acker | `landuse=farmland` | **bedingt** | Erntezustand aus OSM unbekannt |
| Grünland / Wiese | `landuse=meadow|grass`, `natural=grassland` | **bedingt** | trägt selbst Vegetation |

Weitere Annahmen: Flächen mit Brandlast im Ausbreitungsbereich (Zellen mit „möglich“-Ankunft ≤ 6 h) werden
**ausgeschlossen** (über ein unabgeerntetes Feld läuft das Feuer hinweg). Maß für „groß genug“ ist der größte
einbeschriebene Kreis, nicht die Fläche in ha. Ziel der Fluchtwege ist der Kernbereich (Randabstand ≥ Soll-Radius).

### Grenzen des Moduls

* **Kein Routing.** Die Fluchtwege laufen über das 25-m-Raster der App (8er-Nachbarschaft), nicht über ein
  Straßennetz. Einbahnstraßen, Durchfahrtsbreiten, Wendemöglichkeiten, Tragfähigkeit von Brücken und Gegenverkehr sind
  **nicht** berücksichtigt.
* **Rauch, Sicht, Hitze unterwegs** werden nicht modelliert. Ein Fluchtweg, der mit mehr als 25 m Abstand am Feuer
  entlangführt, wird nicht schlechter bewertet als einer, der davon wegführt. **Offen.**
* ~~Keine zeitabhängige Prüfung des Weges~~: **seit 0.9.12 geprüft**, siehe „Neu in 0.9.12“.
* Flammenlänge am Rand nur aus dem OSM-Brennstoff; Bestandsaufbau, Kronenfeuer, Flugfeuer und Totholz fehlen –
  Kronenfeuer würde die Soll-Radien deutlich vergrößern.
* Gewässertiefe, Ufer und Zugänglichkeit werden nicht geprüft.
* Mehrere Fahrzeuge auf derselben Fläche werden beim Platzbedarf **nicht** addiert (je Standort ein Fahrzeug, neun
  Einsatzkräfte).
* Die abgebrannte Fläche wird aus der **gezeichneten** Brandfläche abgeleitet, nicht aus einer Beobachtung. Ob sie
  tatsächlich durchgebrannt und abgekühlt ist, weiß die App nicht.

### Offene Fragen an die Feuerwehr (Rückzugsflächen)

1. **Gibt es bei Ihnen eine Vorgabe mit Zahlen** zur Mindestgröße eines Sicherheitsbereichs (Dienstvorschrift,
   Taschenkarte, Fachempfehlung)? **Antwort 29.11.2026: nein, es gibt keine deutsche Vorgabe mit Zahlen.** Der
   Auftraggeber hat stattdessen **6 × Flammenlänge × Δ** festgelegt (Untergrenze aus Page & Butler 2017).
2. Darf Δ wie hier interpoliert werden, oder wird **Butlers Originaltabelle** (IRPG bzw. Safety-Zone-App) beschafft und
   verbindlich hinterlegt? (Dringend: die Zahl geht linear in den Soll-Radius ein.)
3. ~~Soll der Soll-Radius dem Befund von **Page & Butler (2017)** folgen und über die Vierfach-Regel hinausgehen?~~
   **Entschieden am 29.11.2026: ja, Faktor 6** (Untergrenze des dort berichteten Bereichs 1–2-, 6–7- bzw.
   12–16-fach). Offen bleibt, ob für Nadelwald/Kronenfeuer ein höherer Faktor gelten soll: auch 6 liegt noch am
   unteren Rand. Gemessene Wirkung siehe Abschnitt „Neu in 0.9.1“.
4. Ab wann gilt eine abgebrannte Fläche als Rückzugsfläche (hier 30 min nach Durchzug der Front)? Welche Rolle spielen
   Glutnester und Rückzündung?
5. Welche **Geschwindigkeiten** sind im Rückzug realistisch – Wirtschafts-/Waldweg (hier 20 km/h), Straße (hier
   40 km/h)? Welcher **Sicherheitspuffer** (hier 15 min) und welche **Reaktionszeit** (hier 2 min)?
6. Sollen **Gewässer** überhaupt als Rückzugsfläche vorgeschlagen werden (hier höchstens „bedingt geeignet“, weil nicht
   befahrbar)? Gilt dasselbe für **Acker und Grünland**, deren Erntezustand aus OSM nicht hervorgeht?
7. Mit welcher **Personalstärke je Standort** soll der Platzbedarf gerechnet werden (hier eine Gruppe, 9
   Einsatzkräfte, ein Fahrzeug)? Sollen mehrere Fahrzeuge auf einer Fläche addiert werden?
8. Soll der Rückzugsweg **zeitabhängig** gegen die Front geprüft werden (Lage während der Flucht), und wie sind Rauch
   und Sicht zu bewerten?
9. Wer gibt den Sicherheitsbereich bekannt und wie wird er markiert (LACES)? Soll die App dafür einen Ausdruck je
   Fläche liefern?

## Neu in 0.8.0 (Karten-Interaktion: Windpfeil, Fahrzeuge ziehen)

Module `js/windrose.js`, `js/vehicle-drag.js`, `js/interaktion-ui.js`; Parameter in der eigenen Datei
`js/interaktion-params.js` (`PARAMS.interaktion`, wie `js/water-params.js`). **Jede Zahl dort ist eine
Annahme**, solange sie nicht mit der Feuerwehr abgestimmt ist. Fehlt die Datei, arbeiten die Module mit
denselben Werten aus ihren eigenen DEFAULTS weiter.

### Windpfeil (`PARAMS.interaktion.wind`)

| Parameter | Wert | Status |
|---|---|---|
| `snapDeg` / `fineSnapDeg` | Rastung 5° / fein 1° | **Annahme** |
| `snapKmh` / `fineSnapKmh` | 1 km/h / 0,5 km/h | **Annahme** |
| `maxKmh` | 120 km/h Obergrenze der Bedienung | **Annahme** |
| `minDragPx` | unter 18 px vom Drehpunkt keine eindeutige Richtung (Daumen auf dem Drehpunkt) | **Annahme** |
| `debounceMs` | 300 ms nach dem Loslassen wird neu gerechnet | **Vorgabe Auftraggeber**; mit 0,5–1 s Ensemble-Rechnung auf dem Tablet **zu prüfen** (häufige Abbrüche) |
| `keyStepDeg` / `keyFineStepDeg` / `keyPageDeg` | 5° / 1° / 45° | **Annahme** |
| `holdAfterLast` | nach der letzten Zeitplan-Stützstelle wird deren Wert gehalten | **Annahme** |
| Böen ohne Angabe | aus dem echten Wetter übernommen, mindestens der Mittelwind (eine Böe kann nicht unter dem Mittelwind liegen) | **Annahme**, im Ergebnis gekennzeichnet (`gustDerived`) |
| Bezugsgröße | der Pfeil setzt den **synoptischen 10-m-Wind**; die Geländekorrektur (0.4.0) rechnet unverändert darauf | übernommen aus dem Kern |
| Anzeige | der Pfeil zeigt die Werte der **ersten** Prognosestunde; bei aktivem Zeitplan wäre eine Zeitleiste sinnvoll (`Windrose.timeline()` liefert die Daten, Anzeige fehlt) | **offen** |

Die Überschreibung ist **keine Messung und keine Vorhersage**, sondern ein vom Bediener gesetzter Eingangswert.
Sie wird deshalb an fünf Stellen gekennzeichnet: Marke am Pfeil, „*“ je Stunde in der Wettertabelle, Warnung im
Prognoseergebnis, Protokoll (`wind_manuell`, dazu `wind_manuell`/`wind_text`/`ueberschriebene_stunden` im Eintrag
`prognose`) und GeoJSON (`wind_*` an der Brandfläche).

### Fahrzeuge ziehen (`PARAMS.interaktion.drag`)

| Parameter | Wert | Status |
|---|---|---|
| `snapRadiusM` | Ablage näher als 150 m = Zuordnung zur Riegellinie | **Annahme** |
| `maxExtendM` | Linie wird höchstens 300 m je Ende verlängert | **Annahme** |
| `maxShiftM` / `shiftStepM` | Querverschiebung höchstens 60 m, in Schritten von 10 m | **Annahme** |
| `waterGuideMaxM` | Hilfslinie zur nächsten Entnahmestelle bis 2.000 m | **Annahme** |
| `lockOnDrop` | von Hand gesetzte Fahrzeuge sind gegen Umsetzen gesperrt | **Annahme** |
| `undoDepth` | 20 Schritte Rückgängig | **Annahme** |
| `tapTargetPx` | Ziehpunkte ≥ 52 px (wie `--tap` in `css/app.css`) | übernommen |

**Nicht aufgeweicht:** Die Sicherheitsprüfung des Ablageorts ist unverändert `Suggest.checkPosition`
(js/suggest.js); das Zellkriterium der Linie ist seit 0.8.0 `Suggest.lineCellsOk` – dieselbe Funktion, die
`evalCells()` bei der automatischen Suche benutzt. Das Ziehmodul bringt **keine eigene** Sicherheitslogik mit.

**Nicht geprüft** werden bei der Linienanpassung die geometrischen Kriterien „quer zur Hauptausbreitungsrichtung“
und „vor der Front“. Begründung: Die Verlängerung läuft auf der eigenen Achse weiter und die Querverschiebung ist
auf 60 m begrenzt, die Achse ändert sich also praktisch nicht. **Annahme, mit der Feuerwehr zu klären.**

### Grenzen

* **Rückgängig/Wiederherstellen umfasst nur die von Hand gesetzten Fahrzeuge** (flache Schnappschüsse, Tiefe 20).
  Windänderungen und Linienanpassungen sind **nicht** umkehrbar – bewusst, weil ein vollständiger Verlauf einen
  größeren Umbau bedeutet hätte.
* Eine angepasste Riegellinie wird **automatisch gesperrt**, sonst erzeugt der nächste `Suggest.compute` sie aus den
  OSM-Kandidaten neu. Beim Entsperren geht die Anpassung bei der nächsten Berechnung verloren.
* Der Windpfeil ändert **nur** Wind (`windKmh`, `windDirDeg`, `gustKmh`). Temperatur, Feuchte und Regen bleiben beim
  Bedienfeld „Werte vor Ort überschreiben“.
* Das Platzieren eines Fahrzeugs ist **immer erlaubt**, auch wenn die Prüfung nicht erfüllt ist; die App warnt mit
  Zahlen und protokolliert. Die Entscheidung bleibt bei der Einsatzleitung.

### Offene Fragen an die Feuerwehr (Karten-Interaktion)

1. Sind Rastung (5°, fein 1°), Zuordnungsradius (150 m), Verlängerung (≤ 300 m je Ende) und Querverschiebung
   (≤ 60 m) brauchbar?
2. Ist die Entprellung von 300 ms richtig gewählt? Auf dem Tablet dauert eine Ensemble-Rechnung 0,5–1 s; **am Gerät
   zu messen**, ob häufige Abbrüche stören.
3. Dürfen „quer zur Hauptrichtung“ und „vor der Front“ bei einer Handanpassung ungeprüft bleiben (siehe oben)?
4. Soll eine angepasste Linie automatisch gesperrt werden (so umgesetzt) oder beim nächsten Neuberechnen verworfen?
5. Sollen von Hand gesetzte Fahrzeuge immer gesperrt sein, oder soll die Sperre je Fahrzeug abgefragt werden?
6. Welche Wind-Obergrenze ist sinnvoll (hier 120 km/h)? Sollen Böen getrennt eingebbar bleiben, und ist die
   Ableitung „Böe mindestens Mittelwind“ akzeptabel?
7. Soll der Windpfeil bei aktivem Zeitplan eine Zeitleiste zeigen (ein Pfeil je Stunde)?

## Neu in 0.9.0 (Trockenheit / Vorgeschichte des Wetters)

Parameter: `PARAMS.trockenheit` (eigene Datei `js/fuelhistory-params.js`, Version `0.9.0-prototyp`).
Rechenkern `js/fuelhistory.js`, Oberfläche `js/fuelhistory-ui.js`, Tests `tests/fuelhistory.test.mjs`.
Kennzeichnung wie im Modul: **[Q]** belegt (Quelle genannt und eingesehen), **[Q?]** Quelle genannt,
Primärquelle nicht eingesehen → *zu prüfen*, **[A]** eigene Annahme, **[V]** Vorgabe Auftraggeber,
**[App]** aus den bestehenden App-Parametern übernommen.

**Alles in diesem Modul ist unvalidiert. Die Trockenheitsampel ist keine amtliche Waldbrandgefahrenstufe**;
der DWD-Waldbrandgefahrenindex (WBI) ist nicht angebunden und nicht abgeglichen.

### Wetterabruf (Vorgeschichte)

| Punkt | Status | Anmerkung |
|---|---|---|
| Vergangenheit über `past_days` der Forecast-API | **[Q]** | heruntergeladene Open-Meteo-Doku: `past_days`, Integer, Standard 0 |
| Größter belegter Wert 92 Tage | **[Q]** | Optionsliste der Doku bis „3 months“; eine harte Obergrenze nennt die Parametertabelle nicht → *zu prüfen*. Die Bedienung bietet 30–60 Tage ([V]), der Parameter `pastDaysMax` bleibt 92. |
| Archiv/Reanalyse `archive-api.open-meteo.com/v1/archive` | **[Q]** | ERA5/ERA5-Land „Daily with 5 days delay“; deckt die letzten Tage nicht ab, deshalb für „heute“ immer die Forecast-API |
| Lizenz CC BY 4.0, Quellen u. a. DWD, ECMWF/Copernicus | **[Q]** | Namensnennung erfolgt im Bedienfeld |
| Freie Nutzung nur **nichtkommerziell** (< 10.000 Abrufe/Tag) | **[Q]** | **Ob der Einsatzbetrieb einer Feuerwehr darunter fällt, ist ungeklärt → zu prüfen.** Gilt auch für den bisherigen Wetterabruf in `js/weather.js`. |
| Niederschlag = Summe der vorangegangenen Stunde, übrige Werte Momentanwerte | **[Q]** | daraus die 24-h-Summe für den FWI: Stunden [Mittag−23 h … Mittag] |
| Variablen `temperature_2m`, `relative_humidity_2m`, `precipitation`, `wind_speed_10m` | **[A]** | Böen und Strahlung werden nicht gebraucht |
| Koordinaten auf 2 Nachkommastellen (ca. 1 km) gerundet | **[App]** | wie `js/weather.js` (Datenschutz) |
| Zwischenspeicher 12 h, Warnung ab 48 h, Platzgrenze 1,5 MB | **[A]** | `localStorage` in `try/catch`; bei Platzmangel wird nur jede dritte Stunde gespeichert |
| **Der Abruf wurde nicht gegen den echten Dienst geprüft** | | Open-Meteo ist in der Entwicklungsumgebung gesperrt. URL-Bau, Auswertung, Cache und Fehlerwege sind gegen einen Mock getestet, das Verhalten ohne Netz zusätzlich im Browser-Test. **Vor dem Einsatz einmal gegen den echten Dienst prüfen** (Feldnamen, Einheiten, Zeitstempel). |

**Punktwetter**: alle Werte stammen aus einem Modellgitterpunkt, nicht aus einer Messung am Brandort.
Niederschlag ist im Modellgitter besonders unsicher (Gewitterzellen) – gerade „Tage seit dem letzten Regen“ kann
daneben liegen. Dafür gibt es die manuelle Ersatzeingabe (synthetisch, überall gekennzeichnet).

### Tote Brennstofffeuchte (1 h / 10 h / 100 h)

| Punkt | Status | Anmerkung |
|---|---|---|
| Gleichgewichtsfeuchte nach Simard (1968) | **[App]/[Q?]** | identische Funktion wie `FireModel.equilibriumMoisture`; Test prüft Gleichheit auf 1e−12 |
| Fortschreibung `m ← EMC + (m − EMC)·e^(−Δt/τ)`, τ = 1/10/100 h | **[Q?]** | Standardansatz („timelag“, Byram 1963, Fosberg 1971, zusammengefasst in Andrews 2018 RMRS-GTR-371), **Primärquellen nicht eingesehen**. Test prüft die 63-%- und 95-%-Marken. |
| **Regenbenetzung: eigene Annahme** | **[A]** | Zuschlag je Stunde = min(k · Regen[mm/h], max/h), danach auf die Sättigung begrenzt: 1 h `k = 6,0 %/mm`, 12 %/h, Sättigung 35 %; 10 h `2,0`/5/30; 100 h `0,6`/2/25. **Keine Literaturformel übernommen** (NFDRS-Randbedingung, Nelson 2000 nicht sicher bekannt). |
| Gegenprobe zur 1-h-Klasse | **[Q]** | `FuelHistory.ffmcMoisture(FFMC)` (Van Wagner 1987 Gl. 1 umgestellt) liefert die Feuchte der FFMC-Streuschicht als unabhängigen Vergleichswert; im Trockenszenario liegen beide 2,5 %-Punkte auseinander (Testschranke 6). |
| Keine getrennte Adsorptions-/Desorptions-EMC | **[A]** | vereinfachend, tendenziell zu trocken beim Befeuchten |
| Regen unter 0,1 mm/h zählt nicht; Schranken 1,5 … 40 % | **[A]/[App]** | Obergrenze wie `PARAMS.moisture.max` |
| Startwert = Gleichgewichtsfeuchte der ersten Stunde | **[A]** | nach 5·τ ohne Einfluss (100 h ≈ 21 Tage), bei 30–60 Tagen Vorlauf bedeutungslos |
| Kein 1000-h-Brennstoff, keine Humusauflage als eigene Klasse | **[A]** | Tiefenwirkung steckt nur in DMC/DC und im Dürre-Faktor |

### Lebende Brennstofffeuchte — alles [A]

In Deutschland wird Live Fuel Moisture nicht flächig erhoben (*zu prüfen*, ob der Landesbetrieb Wald und Holz NRW
Werte hat). Monatswerte (% Trockenmasse), linear zwischen Monatsmitten interpoliert:
Kraut/Gras `30, 30, 45, 90, 120, 120, 100, 80, 60, 45, 30, 30`;
Gehölz/Nadeln `90, 90, 95, 110, 130, 130, 120, 110, 100, 95, 90, 90`.
Dürre-Abschlag über den Drought Code: linearer Anteil 0 bei DC ≤ 200, 1 bei DC ≥ 600; Kraut bis −45 %
(Untergrenze 30 %), Gehölz bis −20 % (Untergrenze 70 %). Bisher standen hier die Festwerte 90 % / 120 %
(`PARAMS.moisture.liveHerb/liveWoody`); die Abweichung ist auf ± 60 %-Punkte begrenzt.
**Vergilben („curing“)**: Bei hohem BUI wird ein Teil der Krautbeladung als **toter** Feinbrennstoff gerechnet
(bis 50 % bei BUI ≥ 160, ab BUI 60) – der einzige Eingriff in die Brennstoffmodelle, nur bei Modellen mit
Krautanteil (FM2, FM4–FM7, FM10).

### FWI-System (Van Wagner 1987)

| Punkt | Status | Anmerkung |
|---|---|---|
| Gleichungen FFMC, DMC, DC, ISI, BUI, FWI, DSR | **[Q]** | Van Wagner, C. E. (1987), Forestry Technical Report 35, in der Fassung von `cffdrs`/`xclim`; der Quelltext von `xclim` 1.0.0 (`xclim/compute/fire/_cffwis.py`) wurde eingesehen, die Gleichungsnummern stehen im Code |
| **Verifikation** | **[Q]** | 150 synthetische Tage inkl. Grenzfällen (Regen 0,5/1,5/2,8 mm, Starkregen, Frost, 100 % rF, Windstille, 40 Tage Dürre) gegen `xclim`: größte absolute Abweichung **FFMC 2,8·10⁻¹⁴, DMC 0, DC 0, ISI 4,0·10⁻¹⁵, BUI 0, FWI 5,7·10⁻¹⁴** – reine Gleitkomma-Rundung. Referenz `tests/fixtures/fwi_xclim.json`. |
| Faktor `1e-4` statt `1e-6` in der DMC-Trocknungsrate (Gl. 16) | **[Q]** | so in `cffdrs` und `xclim`; mit `1e-6` wäre der DMC um den Faktor 100 zu klein |
| Eingang 12 Uhr Lokalzeit, Niederschlag der vorangegangenen 24 h | **[Q]** | Definition des Systems; umgesetzt mit `Intl` und `Europe/Berlin` (Sommerzeit, Test prüft 120 min im Juli, 60 min im Dezember). Ohne `Intl`: dokumentierter Rückfall auf +60 min. |
| Tageslängen `Le`/`Lf` für 30–90° N | **[Q]** | Tabellen aus Van Wagner (1987) in der Fassung von `xclim`; das Gebiet liegt bei ca. 50,85° N, also in derselben Tabellenzeile |
| Startwerte FFMC 85 / DMC 6 / DC 15 („spring startup“) | **[Q?]** | übliche Startwerte, Primärquelle nicht eingesehen. **Gemessener Einfluss nach 60 trockenen Tagen** (Test „FWI-Startwerte“) gegenüber 60/60/150: **ΔFFMC = 0, ΔDMC = 8,1, ΔDC = 121,5**. |
| **Der DC-Startwert ist die wichtigste Einzelannahme** | | Der DC ist ein **Summenspeicher** und wird nur von Regen über 2,8 mm gesenkt; in Trockenperioden bleibt der Startwert praktisch erhalten. |
| **Überwinterung des DC** (Van Wagner/Lawson) nicht umgesetzt | **[A]** | *zu prüfen*; bei Einsätzen im Frühjahr ist der DC deshalb besonders unsicher |
| Keine Schneedecke, keine Feuersaison-Logik | **[A]** | FWI-Werte im Winter sind nicht aussagekräftig |
| **Kalibrierung** | | Das FWI-System ist für **kanadische Nadelwälder** entwickelt und **nicht für deutsche Mischwälder validiert**. |
| Tage ohne vollständige Mittagswerte | **[A]** | Codes werden fortgeschrieben, nicht neu gerechnet; die Anzahl wird gezählt und im Bedienfeld gemeldet. „Vollständig“ = Mittagswerte vorhanden und mindestens 12 der 24 Regenstunden bekannt. |

### Trockenheitsampel

| Punkt | Status | Anmerkung |
|---|---|---|
| FWI-Klassengrenzen 5,2 / 11,2 / 21,3 / 38,0 / 50,0 | **[Q?]** | so im europäischen Waldbrandinformationssystem **EFFIS** gebräuchlich; **Primärquelle (JRC/EFFIS) nicht eingesehen** → *zu prüfen*, Zahlen nicht ohne Beleg ändern |
| Dreistufung grün / gelb / rot (Klasse ≤ 1 / = 2 / ≥ 3) | **[A]** | eigene Zusammenfassung, damit die Ampel im Einsatz schnell lesbar ist; FWI-Zahl und Klassenbezeichnung stehen immer daneben. Zusätzlich ein Muster im Ampelpunkt (Farbfehlsichtigkeit). |
| Hinweistexte DC > 300 / > 500, BUI > 40 / > 90, Trockentage 10 / 21 | **[A]** | keine Quelle, im Bedienfeld als Annahme gekennzeichnet |
| Kennzahlen: Tage seit Regen ≥ 1 mm und ≥ 5 mm, Summen 7/30/60 Tage | **[V]** | Vorgabe Auftraggeber; Tagesgrenze Mittag bis Mittag wie beim FWI |
| Kein Abgleich mit dem DWD-WBI | | anderes Verfahren, **nicht angebunden**; die Ampel darf nicht als amtliche Stufe gelesen werden |

### Kopplung an das Ausbreitungsmodell (alle Zahlen [A], alle Wirkungen begrenzt)

1. **Basisfeuchte** je Prognosestunde ersetzt die bisherige Herleitung; begrenzt auf ± 6 (1 h) / ± 8 (10 h) /
   ± 12 (100 h) %-Punkte, Lebendfeuchte ± 60 %-Punkte. Begründung: Die bisherige Herleitung ist grob, aber
   eingeführt; eine größere Verschiebung wäre ein anderer Modellcharakter und soll nicht unbemerkt passieren.
   Jede Begrenzung wird im Bedienfeld, im Protokoll und in den Warnungen des Ergebnisses gemeldet.
2. **Dürre-Effekt** über den BUI (Voreinstellung; DC wählbar): linearer Anteil 0 bei BUI ≤ 40, 1 bei BUI ≥ 120.
   Voreinstellung `modus = "reaktionsintensitaet"`: Faktor auf die Reaktionsintensität und damit auf die Rate,
   höchstens **× 1,20**. Alternative `"brennstoffmenge"` (nicht voreingestellt): Beladungen bis × 1,25 –
   **Warnung**: mehr Grobbrennstoff bei gleicher Brennstofftiefe erhöht die Packungsdichte, die Rate kann dadurch
   *sinken* (gemessen FM8: trocken/nass nur × 1,05).
3. **Ensemble-Spannweite** der toten Feuchte: × 1,0 bis × 1,6 mit der Dürre, mindestens × 1,4 bei manueller
   Ersatzeingabe und **× 1,8 ohne Vorgeschichte**. Die Zufallsfolge bleibt unverändert (gleiche Zahl von
   `rand()`-Aufrufen), nur die Amplitude ändert sich.
4. **Plausibilitätsrahmen**: Das Verhältnis der Kopffeuerrate „mit Vorgeschichte“ zu „ohne“ soll zwischen 0,3 und
   3,0 liegen (im Test geprüft; gemessen trocken × 1,14, nass × 0,74 gegenüber der bisherigen Herleitung).
5. **Schalter aus = bisheriges Verhalten, bitgenau** (Test: gleiche Referenz- und Ensemble-Ergebnisse).
6. **Keine doppelte Austrocknung**: Die Vorgeschichte liefert nur die Basis; die Expositionskorrektur aus
   `js/terrain.js` (± 3 %-Punkte) wird danach addiert, der Dürre-Faktor wirkt auf die Rate statt auf die Feuchte.
   Zusammen höchstens 9 %-Punkte trockener als die bisherige Rechnung.

### Gemessene Wirkung (synthetische Szenarien, gleiches Einsatztagwetter)

| | 60 Tage trocken | 60 Tage nass | Schalter aus |
|---|---|---|---|
| Feuchte 1 h / 10 h / 100 h | 6,7 / 9,2 / 8,9 % | 10,7 / 15,1 / 20,1 % | 6,1 / 7,1 / 8,1 % |
| Lebendfeuchte Kraut | 54 % | 80 % | 90 % |
| FFMC / DMC / DC | 91,6 / 210 / 487 | 82,4 / 9 / 153 | – |
| BUI / FWI | 210 / 40,3 („sehr hoch“) | 15 / 3,7 („sehr gering“) | – |
| Kopffeuerrate Mischwald (FM8) | 0,297 m/min | 0,193 m/min | 0,259 m/min |
| Kopffeuerrate Grasland (FM1) | 29,2 m/min | 8,8 m/min | – |
| Referenzfläche nach 6 h | 0,69 ha | 0,31 ha | 0,50 ha |
| Fläche „möglich“ nach 6 h | 1,31 ha | 0,69 ha | – |

Der große Unterschied beim Grasland kommt von der Extinktionsfeuchte von nur 12 % in FM1 – eine Eigenschaft des
Rothermel-Modells, nicht dieses Moduls. Die 1-h-Klasse läuft innerhalb des 6-h-Horizonts auf die
Gleichgewichtsfeuchte der Prognosestunden zu; der bleibende Effekt kommt aus der 10-h- und 100-h-Klasse, der
Lebendfeuchte, dem Dürre-Faktor und der Ensemble-Spannweite.

### Verhalten ohne Netz oder ohne Vorgeschichte

Es werden **keine Ersatzwerte erfunden**. Ohne abrufbare Vorgeschichte bleibt die Brennstofffeuchte bei der
bisherigen Herleitung (Gleichgewichtsfeuchte + Regenzuschlag), das Unsicherheitsband der Feuchte wird auf × 1,8
verbreitert, und der Rückfall steht sichtbar im Bedienfeld, im Ergebnisblock, im Protokoll (`trockenheit`,
`ausgewertet: false`) und im GeoJSON-Export. Die Prognose läuft weiter. Geprüft im Browser-Test (`tests/e2e.mjs`).

### Grenzen des Moduls

* kein Bodenwasser-/Verdunstungsmodell, keine Schneedecke, kein Frostboden, keine DC-Überwinterung
* keine flächige Differenzierung: Vorgeschichte und Dürre gelten für das ganze Rechengebiet gleich
* keine Beschattung durch den Bestand (Waldinnenklima ist feuchter als die Freifläche)
* keine Messung am Brandort, keine Bodenfeuchtesensoren, keine Waldbrandgefahrenstufen des DWD
* keine Validierung an realen Bränden

### Offene Fragen an die Feuerwehr (Trockenheit)

1. EFFIS-FWI-Klassengrenzen gegen die Primärquelle prüfen, Ampelzuordnung abstimmen, Verhältnis zum DWD-WBI klären
   (soll der WBI angebunden werden, und über welche Schnittstelle?).
2. Darf die Ampel im Einsatz gezeigt werden, solange sie keine amtliche Gefahrenstufe ist?
3. Grenzen der Kopplung (± 6/8/12 %-Punkte, × 1,20 auf die Rate, × 1,6 bzw. × 1,8 auf das Unsicherheitsband) mit
   der Einsatzleitung abstimmen: Sie bestimmen, wie stark die Vorgeschichte das Lagebild verschieben darf.
4. DC-Startwert und Überwinterungsregel für das Frühjahr klären.
5. Regenbenetzungs-Parameter und Lebendfeuchte-Monatswerte gegen Messwerte oder ein Literaturmodell prüfen
   (Forst / Landesbetrieb Wald und Holz NRW).
6. Nutzungsbedingungen von Open-Meteo für den Einsatzbetrieb klären (nichtkommerziell); Abruf einmal gegen den
   echten Dienst prüfen.
7. Soll die Vorgeschichte automatisch beim Start geladen werden (Datenvolumen im Feld) oder nur auf Knopfdruck?
8. `past_days` > 92 Tage: Verhalten der API prüfen, sonst Archiv-API verwenden.

---

# Neu in 0.9.1: Festlegungen des Auftraggebers vom 29.11.2026 und die gemessene Wirkung

Alle Werte dieses Abschnitts sind **Festlegungen des Auftraggebers (Feuerwehr Neunkirchen-Seelscheid) vom
29.11.2026**, keine Literaturannahmen. Überholte Werte stehen mit Datum daneben. Die Messungen sind mit den
echten Fahrzeugdaten (`data/fahrzeuge.json`, 150 Fahrzeuge, 93 Wachen) in zwei Lagen gerechnet:

* **Lage 1** – 50,8705 N / 7,3120 O, Mischwald, Wind 225° / 12 km/h, Zündfläche r = 60 m, 12 Ensemble-Läufe
* **Lage 2** – 50,8045 N / 7,3405 O, dichter Nadelwald, Wind 270° / 20 km/h, sonst gleich

## Übersicht der Festlegungen

| Nr. | Festlegung | Wert ab 0.9.1 | überholt (bis 0.9.0) | Ort im Code |
|---|---|---|---|---|
| F | Sicherheitsabstand Rückzugsflächen | **6 × Flammenlänge** | 4 × (Butler & Cohen 1998) | `PARAMS.safearea.ssdFlameFactor` |
| G | Rollentrennung Lage / Wasserversorgung | ein Fahrzeug, eine Rolle | Doppelrolle möglich | `js/rollen.js` |
| H | Linienabschnitt je Fahrzeug | **100 m** | 300 m | `PARAMS.suggestions.sectionPerVehicleM` |
| H | Fahrzeuge je Linie (**abgeleitet**, nicht festgelegt) | **12** | 4 | `PARAMS.suggestions.maxVehiclesPerLine` |
| H | Aufbauzeit nach Ankunft | **20 min** | 45 min | `PARAMS.suggestions.setupMin` |
| H | Mindest-Wirkzeit an der Linie | 30 min (**unverändert bestätigt**) | 30 min | `PARAMS.suggestions.lineMinLeadMin` |
| H | Einspeisestellen je Faltbecken | **3** | 1 | `PARAMS.wasser.becken.maxEntleerer` |
| J | Startradius Zündpunkt | zusätzlich **10 m** wählbar | ab 25 m | `index.html`, `#sel-radius` |

## F: Sicherheitsabstand 4 × gegen 6 × Flammenlänge – gemessen

Soll-Radius = `ssdFlameFactor` × Flammenlänge × Δ, mindestens 10 m, zuzüglich Zuschlag für Personal und Fahrzeuge
(9 Personen, 1 Fahrzeug):

| Flammenlänge | 4 × (Lage 1) | 6 × (Lage 1) | 4 × (Lage 2) | 6 × (Lage 2) |
|---|---|---|---|---|
| 1 m | 10,0 m | 10,0 m | 10,0 m | 10,5 m |
| 2 m | 11,6 m | 17,4 m | 14,0 m | 20,9 m |
| 3 m | 17,4 m | 26,1 m | 20,9 m | 31,4 m |
| 5 m | 28,9 m | 43,4 m | 34,9 m | 52,4 m |

Bei 1 m Flammenlänge greift in Lage 1 noch der **Mindestradius 10 m** (`minSsdM`, Butler & Cohen 1998); er wandert
bewusst nicht mit. Darüber wächst der Soll-Radius genau um den Faktor 6/4 = 1,5.

**Wie viele Flächen bestehen die Prüfung?** In beiden Lagen wurde ohne OSM-Daten gerechnet; die Kandidatensuche
findet dann nur die **abgebrannte Fläche** (eine Fläche), und diese besteht die Prüfung sowohl mit 4 × als auch mit
6 ×, weil sie mit der Front mitwächst und ihr einbeschriebener Kreis deutlich über 52 m liegt.

**Dieser Befund ist eine Grenze der Messung, kein Entlastungsbeweis.** Ohne Landnutzungsdaten gibt es keine
Äcker, Wiesen, Parkplätze, Steinbrüche oder Gewässer zu bewerten, also auch keine kleinen Kandidaten, die an 6 ×
scheitern könnten. Mit OSM-Daten ist genau das zu erwarten: eine Fläche mit 25 m einbeschriebenem Radius ist bei
3 m Flammenlänge mit 4 × noch „geeignet“ (17,4 m) und mit 6 × nur noch „bedingt geeignet“ (26,1 m; Schwelle
„bedingt“ = 70 % des Soll-Radius = 18,3 m), bei 5 m Flammenlänge mit 6 × „ungeeignet“. **Offen und vom
Auftraggeber zu entscheiden:** ob in einer echten Lage mit OSM-Daten noch genug Flächen übrig bleiben. Die
Messung ist mit geladenen OSM-Daten zu wiederholen; ein Agent ohne Netzzugang kann das nicht leisten.

## H: Wirkung der Taktikwerte auf Front und Bereitstellungsraum – gemessen

| Größe | Lage 1 vorher | Lage 1 nachher | Lage 2 vorher | Lage 2 nachher |
|---|---|---|---|---|
| Fahrzeuge insgesamt eingeplant | 13 | **11** | 14 | **15** |
| davon an der Front (Riegel, Flanke, Objektschutz) | 7 | **5** | 8 | **9** |
| davon im Bereitstellungsraum | 6 | 6 | 6 | 6 |
| Riegelfahrzeuge | 5 | **3** | 5 | 5 |
| Riegellinien | 2 | **1** | 2 | 2 |
| Länge Linie 1 | 3.700 m | 3.700 m | 5.400 m | 5.400 m |
| besetzt auf Linie 1 | 3 Fz = 900 m | 3 Fz = **300 m** | 3 Fz = 900 m | 3 Fz = **300 m** |
| Lücke auf Linie 1 | 2.800 m | **3.400 m** | 4.500 m | **5.100 m** |

**BEFUND 1 – die Festlegung „100 m je Fahrzeug“ bringt kein Fahrzeug zusätzlich an die Front.** Begrenzend ist
nicht die Abschnittslänge, sondern die **Bereitschaft**: Ein Fahrzeug darf nur auf eine Linie, wenn es dort
mindestens 30 min vor dem Eintreffen der „möglich“-Front löschbereit ist. In Lage 1 erreicht die Front die Linie
nach 55 min, das Fahrzeug muss also nach 25 min löschbereit sein. Das schaffen genau **drei** Fahrzeuge: die drei
Pflichtfahrzeuge des Gemeindeteils Seelscheid (Bereitschaftsvorgabe 25 min im eigenen Gemeindeteil). Das nächste
Fahrzeug ist nach 34 min löschbereit und damit zu spät. Die Abschnittslänge ändert daran nichts – sie ändert nur,
wie viele Abschnitte die App **ausweist**: 12 statt 4 und damit 9 statt 1 unbesetzte Abschnitte. Die Lücke wird
seit 0.9.1 mit Zahlen gemeldet (`js/suggest.js`, Hinweis „Linie NICHT durchgehend besetzt“), die App behauptet
keine Abdeckung, die es nicht gibt. **Die vom Auftraggeber beanstandete Ursache („nur zwei Fahrzeuge an der
Front“) liegt in der Bereitschaftsregel 25/40 min gegenüber der Ankunftszeit der Front, nicht im wirksamen
Abschnitt je Fahrzeug.**

**BEFUND 2 – die Aufbauzeit 20 statt 45 min kostet in Lage 1 zwei Fahrzeuge an der Front.** Die Auffanglinie für
die zweite Bereitschaftsstufe (Annahme seit 0.4.2) wird gegen die „möglich“-Zone zum Zeitpunkt der *zweiten*
Bereitschaft geprüft. Mit 45 min Aufbau lag diese bei 59 min, die Zone war groß, die Auffanglinie lag weit genug
hinter der ersten Linie (Mindestabstand `lineMinSeparationM`) und trug **2 Fahrzeuge: HLF 20 und LF 20 des
Löschzugs Neunkirchen**. Mit 20 min Aufbau liegt die zweite Bereitschaft bei 33 min, die Zone ist kleiner, und
jede gefundene Lage liegt zu nah an der ersten Linie – die App meldet „Keine zweite Riegelstellung … nur Lagen zu
nah an der ersten Linie“. Die beiden Fahrzeuge des Löschzugs Neunkirchen (löschbereit 40 min) sind für die erste
Linie weiterhin zu spät und verlieren damit ihre Aufgabe; sie erscheinen in der Begründung „Nicht benötigt“.
**Die Sicherheitsprüfung ist unverändert streng – der Verlust ist keine Abschwächung, sondern deren Folge.**
In Lage 2 (stärkerer Wind, längere Linien) tritt der Effekt nicht auf: dort bleiben beide Linien, die Front steigt
von 8 auf 9. **Zu entscheiden:** ob 20 min Aufbau für alle Fahrzeuge gelten sollen oder nur für den eigenen
Löschzug im eigenen Gemeindeteil, und ob die Auffanglinie weiter am Mindestabstand zur ersten Linie scheitern darf.

**Zum Deckel `maxVehiclesPerLine` = 12:** Er ist **abgeleitet**, keine Festlegung. Mit 300 m je Fahrzeug deckten
4 Fahrzeuge 1.200 m ab; 12 × 100 m hält diese Länge. Ohne die Anhebung hätte eine Linie nur noch 400 m abdecken
können, und die App hätte für eine 3.700 m lange Linie eine Abdeckung behauptet, die es nicht gibt. In den
gemessenen Lagen wird der Deckel **nicht erreicht** (3 von 12 Abschnitten besetzt); er ist derzeit also
wirkungslos. **Mit der Feuerwehr zu klären:** Personalbedarf von 12 Fahrzeugen je Linie.

**Zur Doppelzählung der Aufbauzeit (geprüft, keine Doppelzählung):** `Dispatch.readiness()` gibt für Fahrzeuge der
eigenen Wehr im Gemeindegebiet den Vorgabewert 25 bzw. 40 min **unverändert** zurück – ab Alarm bis löschbereit,
Aufbau enthalten; `setupMin` wird dort **nicht** addiert. Addiert wird er nur, wo keine Vorgabe greift (Fahrzeuge
anderer Kommunen, Einsatzort außerhalb des Gemeindegebiets). Mit `setupMin` = 45 ergab die Rückrechnung der
ausgewiesenen Anfahrtszeit (`readyMin − setupMin`) im Vorgabefall negative Werte (25 − 45 = −20 min); das ist in
0.9.1 behoben (`js/suggest.js`, `anfahrtSource`). Ein Test hält die Regel fest
(`tests/rollen.test.mjs`, „Aufbauzeit wird NICHT doppelt gerechnet“).

## H: Pendelkette – Rollentrennung und drei Zuläufe getrennt ausgewiesen

Die beiden Festlegungen wirken gegenläufig und sind deshalb **getrennt** gemessen:

| Ursache | Wirkung auf die Pendelkette | Messung |
|---|---|---|
| Rollentrennung (G) – **senkt** | Fahrzeuge mit einer Rolle im Reiter „Lage“ (einschließlich Bereitstellungsraum) sind für die Wasserversorgung gesperrt; es stehen weniger Pendelfahrzeuge zur Verfügung | Reicht die Lieferung nicht, erscheint seit 0.9.1 die Warnung „Wasserversorgung unterbesetzt – n Fahrzeuge fehlen“ mit Soll, Ist, offener Menge und Lieferrate je Fahrzeug, statt stillschweigend einer schwächeren Kette (`tests/rollen.test.mjs`) |
| Drei Zuläufe je Faltbecken – **hebt** | Wartezeit am Becken sinkt, Lieferung steigt | Beckenbegrenzte Kontrolllage (ein Abnehmer 1.200 l/min, drei Hydranten DN 150, acht TLF 4000): Lieferung **813 → 1.200 l/min** (Deckung 68 % → 100 %), Wartezeitanteil am Becken **42,1 % → 11,6 %** (`tests/water.test.mjs`, „Faltbecken: drei Zuläufe …“) |

In der synthetischen E2E-Lage bleibt die Wirkung der drei Zuläufe aus, weil dort die **Entnahmestelle** der
Engpass ist, nicht das Becken. Welche der beiden Festlegungen überwiegt, hängt damit von der Lage ab und ist keine
feste Zahl.

## N (Messauftrag): Ring aus runden Symbolen um die Brandfläche – Ursache

**Es sind die verschiebbaren Eckpunkte der Brandfläche.** Die Funktion „Zündpunkt + Radius“ erzeugt die
Brandfläche als Vieleck mit **genau 24** Eckpunkten (`js/app.js`, `setIgnitionPoint()` und der Kartenklick im Modus
`point`: `Array.from({ length: 24 }, …)`). `drawPoly()` setzt an **jeden** Eckpunkt einen ziehbaren Marker
`.vx-marker` – ein Kreis von 34 × 34 px, weiß mit 4 px rotem Rand (`css/app.css`). Bei 24 Eckpunkten auf einem
Kreis ergibt das den beobachteten Ring aus „etwa 20 runden Symbolen“.

**So gewollt ist nur der Zweck, nicht das Ergebnis.** Die Marker gibt es, damit eine von Hand gezeichnete Fläche
nachträglich bearbeitet werden kann (3–8 Eckpunkte, dort sinnvoll). Für die generierte Kreisfläche sind sie ein
**Darstellungsfehler**: Bei 50 m Radius liegen die 24 Punkte 13 m auseinander, bei 10 m Radius 2,6 m – die 34 px
breiten Marker überdecken sich in jedem praktisch genutzten Maßstab vollständig und verdecken genau den Bereich,
auf den es ankommt (Brandfläche und unmittelbare Umgebung). Zusätzlich stehen `.vx-marker` in `FIXED_SEL`
(`js/app.js`), gelten also als unverschiebbar, und alle anderen Kartenbeschriftungen weichen ihnen aus.

**Nicht behoben in 0.9.1** (Auftrag: Behebung erst nach Rückmeldung). Vorschlag zur Entscheidung: Eckpunktmarker
nur bei von Hand gezeichneten Flächen zeigen, bei der generierten Kreisfläche stattdessen einen einzelnen
Mittelpunktgriff mit Radiusanzeige; oder die Zahl der Eckpunkte vom Radius abhängig machen (bei 10 m genügen 8).

## I: Wind-Bedienfeld ein-/ausklappbar – gemessene Höhen

Festlegung des Auftraggebers vom 29.11.2026: Das Feld `.wb-wind` unten links verdeckte zu viel
Karte. Eingeklappt bleiben **Pfeil, Richtung und Stärke** sichtbar, dazu die Kennzeichnung
„manuell überschrieben“ und die Fortschrittsanzeige mit „Abbrechen“; ausgeklappt kommen
Stärkeregler, die beiden Kästchen, „Zeitplan …“, „Zurück auf echtes Wetter“ und der Tastaturhinweis.

| Fenster | Kartenhöhe | ausgeklappt | eingeklappt | Breite eingeklappt |
|---|---|---|---|---|
| 1400 × 950 | 854 px | 613 px | **272 px** (−56 %) | 212 px |
| Tablet hoch 820 × 1180 | 684 px | 609 px | **252 px** (−59 %) | 212 px |

Maßstab und Zoomknöpfe sind in beiden Zuständen frei und anklickbar (im E2E-Test mit
`elementFromPoint` geprüft, nicht nur rechnerisch). Die Klappschaltfläche ist 52 px hoch, also über
`--tap` (44 px). Der Zustand liegt im `localStorage` (`wb_wind_open`) und überlebt den
Seitenneuaufbau.

**Das Drehen funktioniert eingeklappt** – mit Pfeiltasten und mit Maus/Finger (gemessen: 245° →
Pfeiltaste 250° → Ziehen 320°). Die Mitte des Pfeilfelds ist dabei absichtlich ein toter Bereich
(`js/interaktion-ui.js`, `onDown`: `radiusPx < 6`), damit ein Tippen in die Mitte den Pfeil nicht
springen lässt. **Die Kennzeichnung „manuell überschrieben“ bleibt eingeklappt sichtbar** (roter
Rahmen und Fähnchen) – sicherheitsrelevant, sonst übersieht jemand, dass nicht mit echtem Wetter
gerechnet wird.

## L: Wassermarker mit Kurzwörtern – Überdeckungen gemessen

Festlegung des Auftraggebers vom 29.11.2026: `R` → **Riegel**, `O` → **Objekt**, `P` → **Pumpe**,
`V` → **Verstärker**. Umgesetzt als abgerundete Beschriftungsfelder im Stil der vorhandenen
Fahrzeug- und Linienbeschriftungen (`.veh-marker`, `.line-label`); die Farbgebung bleibt
(`--accent` für Abnehmer, `--w-hose` für Pumpen).

**Überdeckungen in dichter Lage** (E2E-Testlage, Kartenausschnitt auf Brandfläche, Linien,
Fahrzeuge, Becken und Entnahmestellen eingepasst):

| Stand | Beschriftungen | Überdeckungen |
|---|---|---|
| Buchstaben, `.wcons`/`.wpump` in `FIXED_SEL` (bis 0.9.0) | 112 | 4 |
| Kurzwörter, weiter in `FIXED_SEL` | 112 | **12** |
| Kurzwörter in `LABEL_SEL`, Rang 3, ohne Ausblenden | 144 | **35** |
| Kurzwörter in `LABEL_SEL`, Rang 3, **mit Ausblenden** (Stand 0.9.1) | 144 | **0** |

**Antwort auf die Frage des Auftrags:** Nein, `.wcons`/`.wpump` gehören mit der neuen Breite
**nicht mehr in `FIXED_SEL`**. Als unverschiebbare Hindernisse verdrängten 50–80 px breite Felder
reihum die Fahrzeug- und Linienbeschriftungen (4 → 12 Überdeckungen). Sie stehen jetzt in
`LABEL_SEL` mit dem **niedrigsten Vorrang (Rang 3)**: Sie weichen Fahrzeugen, Linien, Prüfgrenzen
und Rettungspunkten aus und werden **ausgeblendet**, wenn kein freier Platz bleibt – dieselbe Regel
wie bei den Rettungspunkt-Nummern und den Ortsnamen. In `FIXED_SEL` bleiben nur die punktgenauen
Marker, deren Position selbst die Information ist (Eckpunkte der Brandfläche, Entnahmestellen,
Becken).

**WIRD DIE KARTE DADURCH UNÜBERSICHTLICHER? JA, im unmittelbaren Umfeld der Brandfläche.** Auf dem
selbst angesehenen Bildschirmfoto stehen im Umkreis von rund 300 m um die Brandfläche bis zu sechs
Felder „Riegel“ nebeneinander, weil jeder Riegelabschnitt ein eigener Abnehmer ist. Mit Buchstaben
war derselbe Bereich ruhiger. Das Ausblenden bei Platzmangel begrenzt den Schaden, bedeutet aber,
dass in genau diesem Bereich ein Teil der Abnehmer **keine** Beschriftung trägt.
**Zu entscheiden:** ob die Abnehmer je Linie zu EINEM Marker zusammengefasst werden sollen
(„Riegel R1 – 3 Abschnitte“) statt einer je Abschnitt. Das wäre die wirksame Abhilfe; sie ändert
aber die Bedeutung des Markers und ist deshalb nicht ohne Rückmeldung umgesetzt.

**Legende**: Es gab bis 0.9.0 **gar keine** Legende für die Wassermarker – deshalb konnte der
Auftraggeber „R“ nirgends nachschlagen. Neu in 0.9.1: alle vier Rollen im Klartext, dazu
Förderstrecke und Pendelroute. Sie steht **dauerhaft im Reiter „Wasser“** und zusätzlich auf der
Karte, **solange dieser Reiter offen ist**. Grund für die Einschränkung auf der Karte: dauerhaft
eingehängt wuchs der Legendenkasten (Prognose + Rückzugsflächen + Wasser) von 235 px auf **837 px**
und verdeckte bei 854 px Kartenhöhe fast die ganze rechte Kartenseite – derselbe Fehler, den der
Auftraggeber an Windfeld und Werkzeugleiste beanstandet hat. Der Kasten hat seit 0.9.1 zusätzlich
eine Höhenschranke von 60 % der Kartenhöhe mit eigenem Rollbalken.
Jeder Marker trägt außerdem einen **Tooltip mit Rolle im Klartext, Bedarf bzw. Zulauf in l/min und
Entfernung** (Abnehmer: Entfernung zum Pufferbecken; Pumpen: Schlauchweg zur vorhergehenden Pumpe).

## O: Ortsnamen im Luftbild – Entscheidung und Messung

Festlegung des Auftraggebers vom 29.11.2026: Im Luftbild muss lesbar sein, welcher Ort zu sehen ist.

**Entschieden: aus eigenen Daten** (`data/suche-index.json`, 306 Ortslagen aus dem Basis-DLM NRW),
nicht über einen Beschriftungsdienst. Begründung:

1. **Offline.** Die Daten liegen bereits lokal vor; die App bleibt ohne Netz vollständig benutzbar.
   Für den Einsatz ist das der ausschlaggebende Punkt.
2. **Volle Kontrolle über Schrift und Entzerrung.** Nur so lassen sich die Namen den
   Einsatzbeschriftungen unterordnen (siehe unten). Ein Dienst liefert ein fertiges Bild.
3. **Es gibt keinen geprüften transparenten WMS-Layer von Geobasis NRW.** `nw_dtk_col` ist deckend
   und verdeckt das Luftbild vollständig – scheidet damit aus, wie im Auftrag vorgegeben.
4. **Keine zweite Namensliste**: es sind dieselben Daten, die die Suche verwendet.

**Lesbarkeit**: weißer Textkern mit dunkler Kontur (vier `text-shadow`-Richtungen), kein deckender
Kasten. Selbst angesehen: auf hellem wie dunklem Untergrund lesbar. **Einschränkung der Prüfung:**
Im Testlauf sind die Kacheldienste gesperrt, das Luftbild konnte dort nicht geladen werden; die
Beurteilung stützt sich auf den Kontrast gegen hellen und dunklen Untergrund, nicht auf das echte
DOP. **Vor dem Einsatz am echten Luftbild nachsehen.**

**Zoomabhängigkeit** (Schwelle = Diagonale der Ortslage; Messung bei 50,8045 N / 7,3405 O,
Fenster 1400 × 950):

| Zoomstufe | Schwelle Ortsausdehnung | Namen sichtbar | wegen Überdeckung entfallen |
|---|---|---|---|
| 11 | – (unter Mindeststufe) | **0** | 0 |
| 12 | 1.600 m | 13 | 15 |
| 13 | 1.100 m | 22 | 12 |
| 14 | 700 m | 17 | 6 |
| 15 | 400 m | 8 | 0 |
| 16 | 0 m (alle) | 2 | 0 |
| 17 | 0 m (alle) | 0 | 0 |

Die **Anzahl** steigt nicht durchgehend: beim Hineinzoomen liegen schlicht weniger Ortslagen im
Bild. Was steigt, ist die **Auflösung** – bei Zoom 12 nur große Orte (Overath, Seelscheid,
Uckerath), ab Zoom 15 auch Weiler (Bröl, Remschoß, Heisterschoß). Bei Zoom 17 (Ausschnitt rund
200 m) liegt im gemessenen Waldstück keine Ortslage mehr – dann gibt es korrekterweise keinen Namen.

**Gemessener und behobener Mangel:** Zuerst wurde nur geprüft, ob der **Mittelpunkt** einer Ortslage
im Bild liegt. Ab Zoom 16 stand damit **kein einziger** Name mehr auf der Karte – gerade beim
Hineinzoomen auf die Einsatzstelle. Geprüft wird jetzt die Überschneidung mit der **Ausdehnung** der
Ortslage; liegt der Mittelpunkt außerhalb, wird die Beschriftung an den Bildrand gezogen.

**Vorrang**: Die Ortsnamen weichen allen Einsatzbeschriftungen aus (Fahrzeuge, Linien, Prüfgrenzen,
Rückzugsflächen, Wassermarker, Rettungspunkte) und **entfallen**, wenn kein freier Platz bleibt –
nie umgekehrt. Gemessen in der Testlage bei Zoom 15: **0 Überdeckungen** von Einsatzbeschriftungen
durch Ortsnamen. Die Entzerrung läuft bewusst NACH `declutterLabels()`, damit die Ortsnamen die
endgültigen Plätze kennen.

**Topografische Karte**: Dort und auf OpenStreetMap tritt die Ebene automatisch zurück (gemessen:
0 eigene Namen auf der Topografie, wieder vorhanden auf dem Luftbild) – zwei Namensebenen
übereinander sind unlesbar.

**Grenze der Daten:** Der Suchindex führt keine Einwohnerzahl und keine amtliche Ortsklasse. Als
Rangfolge dient die **Ausdehnung** der Ortslage. Das ist eine Annahme, keine amtliche Gewichtung;
ein großes Gewerbegebiet kann dadurch vor einem kleineren, aber bekannteren Dorf erscheinen.
**Mit dem Auftraggeber zu klären**, ob eine eigene Rangliste der Orte hinterlegt werden soll.

**Nebenwirkung, die der Auftraggeber kennen muss:** Die Ebene ist laut Vorgabe **voreingestellt
eingeschaltet** und braucht den Suchindex. Dadurch wird `data/suche-index.json` (878 kB) zusammen
mit `data/rettungspunkte-kwf.json` (98 kB) **beim Start** geladen statt wie bisher erst beim ersten
Fokus im Suchfeld. Schaltet man die Ortsnamen im Ebenenschalter ab, lädt die Seite die Dateien
wieder erst beim Fokus. **Zu entscheiden**, ob der Startabruf hinnehmbar ist.

## P: Werkzeugleiste ein-/ausklappbar – Entscheidung und Maße

Festlegung des Auftraggebers vom 29.11.2026.

**Entschieden: Das Suchfeld bleibt sichtbar, nur die Knöpfe klappen weg.**
Begründung: Im Einsatz wird am häufigsten gesucht. Eine kompakte Lupe, die das Feld erst aufzieht,
kostet einen zusätzlichen Griff und blendet genau die Eingabe aus, die gebraucht wird; mit
Handschuhen wäre sie ein zweites Ziel. Das Suchfeld ist zugleich das schmalste Element der Leiste –
es sichtbar zu lassen kostet kaum Kartenfläche, während die sechs Knöpfe über die ganze Breite laufen.

| Fenster | Karte | Leiste ausgeklappt | Leiste eingeklappt | Suchfeld |
|---|---|---|---|---|
| 1400 × 950 (wie beim Auftraggeber) | 960 × 880 px | 936 × 112 px | 936 × **52 px** (−54 % Höhe) | 480 × 52 px, frei |
| Tablet hoch 820 × 1180 | 820 × 684 px | 796 × 172 px | 796 × **112 px** (−35 % Höhe) | 796 × 52 px, frei |

Im Tablet-Hochformat nimmt das Suchfeld die volle Breite ein; eingeklappt bleiben deshalb zwei
Zeilen (Suchfeld 52 px + Klappschaltfläche 52 px + Abstand). Das Suchfeld ist in beiden Zuständen
frei anklickbar (mit `elementFromPoint` geprüft, nicht nur rechnerisch). Die Klappschaltfläche ist
52 px hoch (über `--tap` = 44 px). Der Zustand liegt im `localStorage` (`wb_tools_open`) und
überlebt den Seitenneuaufbau.

**Inhalt in dieser Version geändert:** „Mein Standort“ ist ersatzlos entfallen (Punkt E), „Auf Lage
zoomen“ ist hinzugekommen (Punkt A) – unter dem Strich weiterhin sechs Knöpfe.

**Zeichenmodus:** „Letzten Punkt entfernen“ und „Fläche fertig“ liegen im klappbaren Block. Beim
Start des Zeichnens klappt die Leiste deshalb von selbst auf (sonst käme man aus dem Zeichenmodus
nicht mehr heraus) und stellt danach den gespeicherten Zustand wieder her.

**Gemessener und behobener Fehler:** Als eigener Flex-Kasten belegte der Knopfblock eine
zusätzliche Zeile; die Leiste wurde 172 statt 112 px hoch, „Auf Lage zoomen“ geriet unter das
Windfeld und war nicht mehr anklickbar. Der Block läuft jetzt mit `display: contents` im Umbruch
der Leiste mit.

## M (Messauftrag, nichts geändert): Umbruchbreite der Reiterleiste

**Ergebnis: Die Reiterleiste bricht IMMER um – bei jeder Fensterbreite von 600 bis 2.200 px.**
Gemessen in 20-px-Schritten von 2.200 px abwärts: schon bei 2.200 px stehen die fünf Reiter in zwei
Zeilen, in der zweiten Zeile steht **„Grenzen & Quellen“** – genau das, was der Auftraggeber sieht.
Eine einzeilige Darstellung wird in diesem Bereich **nie** erreicht.

**Ursache (keine Fensterbreite, sondern die Seitenleiste):** Die Reiterleiste sitzt in der
Seitenleiste mit fester Breite. Gemessen ist sie **439 px** breit, die fünf Reiter brauchen
zusammen **549 px** – es fehlen rund **110 px**. Die Seitenleiste wächst nicht mit dem Fenster, der
Umbruch hängt deshalb nicht von der Fensterbreite ab.

**Nichts geändert** (Messauftrag). Zur Entscheidung durch den Auftraggeber, falls der Umbruch stören
soll: Seitenleiste verbreitern, kürzere Reiterbeschriftungen („Quellen“ statt „Grenzen & Quellen“)
oder kleinere Schrift in der Reiterleiste. Ein sechster Reiter ist ausgeschlossen (Vorgabe).

## J (Ergänzung): echte Teilzellenbelegung – Vorschlag, in 0.9.1 NICHT umgesetzt

Gemessen (25-m-Raster, 24-Eck um den Zündpunkt, `Grid.polygonCells`):

| Startradius | Zellen (Mittelpunkt auf Zellmitte) | Zellen (auf Zellgrenze) | Startfläche | Kreisfläche | Fläche „möglich“ nach 1 h | nach 6 h |
|---|---|---|---|---|---|---|
| 10 m | **1** | 1 | 0,0625 ha | 0,0314 ha | 95,6 ha | 2.732 ha |
| 25 m | 4 | 3 | 0,25 ha | 0,196 ha | 103,3 ha | 2.763 ha |
| 50 m | 12 | – | 0,75 ha | 0,785 ha | 114,2 ha | 2.796 ha |
| 100 m | 52 | – | 3,25 ha | 3,142 ha | 141,2 ha | 2.871 ha |
| 200 m | 208 | – | 13,0 ha | 12,57 ha | 195,9 ha | 3.008 ha |

Jeder Radius bis 15 m belegt genau **eine** Zelle; 10 m ist von 2, 5, 12 und 15 m nicht zu
unterscheiden. 10 m und 25 m liefern **nicht** dasselbe (1 gegen 4 Zellen), aber der Unterschied
schrumpft mit der Zeit: nach 1 h 8 %, nach 6 h 1,1 %. Die Auswahl ist eingebaut und **direkt an der
Auswahl gekennzeichnet** (`#radius-hint`): „Die Rechenauflösung beträgt 25 m: ein Startradius unter
25 m wird auf eine ganze Rasterzelle (25 × 25 m = 625 m²) aufgerundet.“

**Vorschlag für eine spätere Version (nicht umgesetzt):** echte Teilzellenbelegung, d. h. je Zelle
ein Belegungsgrad 0–1 statt „brennt / brennt nicht“.
*Aufwand:* `Grid.polygonCells` müsste einen Flächenanteil je Zelle liefern (Polygon-Zell-Verschnitt,
z. B. Sutherland–Hodgman je Kandidatenzelle); `js/model.js` müsste den Anteil als Startzeit-Versatz
führen (eine zu 30 % belegte Zelle ist später voll durchgezündet als eine zu 100 % belegte), und
Ensemble-Auswertung, Konturen und Flächenbilanz müssten mit Bruchwerten rechnen. Geschätzt 3–5
Personentage, davon der größte Teil in den Tests (Massenbilanz, Determinismus, Konturabweichung).
*Rechenzeitwirkung:* Der Verschnitt selbst fällt einmal je Lage an und ist vernachlässigbar
(< 10 ms). Die Ausbreitungsrechnung müsste jedoch je Zelle einen Gleitkommawert statt eines
Bitwerts führen – bei 160.000 Zellen × 24 Läufen × 360 Zeitschritten schätzungsweise **20–40 %
mehr Rechenzeit**. *Nutzen:* Er beschränkt sich auf die erste Viertelstunde und auf Startradien
unter einer Zellweite; nach 1 h liegt der Unterschied zwischen 10 m und 25 m schon unter 10 %.
**Empfehlung: nicht umsetzen, solange die Zellweite 25 m beträgt** – eine feinere Zellweite (10 m)
im Nahbereich brächte mehr und wäre ehrlicher.

# Neu in 0.9.2: Entscheidungen des Auftraggebers vom 01.12.2026

Alle Punkte dieses Abschnitts sind **Entscheidungen des Auftraggebers vom 01.12.2026** nach Vorlage
von Messwerten, keine Annahmen der Entwicklung. Punkt A ist ein reiner **Untersuchungsauftrag**: am
Code und an den Taktikparametern wurde dafuer nichts geaendert.

## A (Untersuchung, NICHTS geaendert): Warum kommt die Auffanglinie der zweiten Stufe nicht?

**Ausgangsbefund 0.9.1:** Die Umstellung der Aufbauzeit von 45 auf 20 min kostete in der damaligen
Testlage 1 zwei Fahrzeuge an der Front (7 -> 5). Der Vorgaenger schloss aus **einer** Lage, die
Ursache sei der Mindestabstand `lineMinSeparationM` = 200 m zur ersten Linie. Der Auftraggeber hat
entschieden, die Ursache erst breiter zu pruefen.

### Messaufbau (wiederholbar)

`node mess-a.mjs` (Scratchpad; kein Repo-Code geaendert). Je Lage: Gitter 5.000 m Halbkante,
25 m Zelle, 12 Ensemble-Laeufe, Geländemodell **DGM1 NRW** geladen, Fahrzeugliste
`data/fahrzeuge.json` (150 Fahrzeuge), Wetter konstant 27 °C / 30 % rH / kein Regen, 7 Stunden.
OSM-Daten, wo verwendet, sind die **synthetischen** Testdaten `hillOsm()` aus `tests/synth-osm.mjs`
(echte Overpass-Daten sind in der Testumgebung nicht abrufbar; das ist eine Grenze der Messung und
in der Beurteilung beruecksichtigt). Variiert wurde nur `suggestions.setupMin` (45 gegen 20) und im
zweiten Schritt `suggestions.lineMinSeparationM` (0/50/100/150/200 m) – beides in **tiefen Kopien**
der Parameter.

| Lage | Koordinate | Hoehe | Gemeindeteil | Brennstoff | Wind | OSM |
|---|---|---|---|---|---|---|
| 1 | 50,8045 / 7,3405 | 97 m | Seelscheid | Nadelwald | 12 km/h aus 225° | synthetisch |
| 2 | 50,8705 / 7,3120 | 160 m | Neunkirchen | Mischwald | 25 km/h aus 225° | synthetisch |
| 3 | 50,8100 / 7,2800 | 141 m | Seelscheid | Gruenland (Feldrand) | 18 km/h aus 270° | synthetisch |
| 4 | 50,8650 / 7,3300 | 192 m | Neunkirchen | Mischwald (Ortsrand) | 10 km/h aus 45° | synthetisch |
| 5 | 50,8300 / 7,3600 | 135 m | Seelscheid | Nadelwald (Hanglage) | 20 km/h aus 180° | synthetisch |
| 6 | 50,8705 / 7,3120 | 160 m | Neunkirchen | Mischwald | 25 km/h aus 225° | **keine** |
| 7 | 50,8045 / 7,3405 | 97 m | Seelscheid | Nadelwald | 12 km/h aus 225° | **keine** |
| 8 | 50,7900 / 7,3200 | 122 m | Seelscheid | Laubwald (Gemeinderand) | 30 km/h aus 90° | **keine** |

### Messwerte

| Lage | Front 45 min | Front 20 min | Diff | Linien 45/20 | 2. Stufe 45 | 2. Stufe 20 | Linienabstand 45/20 | Ursache bei 20 min |
|---|---|---|---|---|---|---|---|---|
| 1 | 18 | 18 | 0 | 3 / 3 | nein | nein | 999 m / 999 m | nicht versucht |
| 2 | 10 | 22 | **+12** | 3 / 3 | nein | nein | 1.148 m / 1.148 m | nicht versucht |
| 3 | 14 | 21 | **+7** | 2 / 2 | nein | nein | 561 m / 561 m | nicht versucht |
| 4 | 0 | 0 | 0 | 0 / 0 | nein | nein | – | nicht versucht (keine Linie) |
| 5 | 15 | 15 | 0 | 2 / 2 | nein | nein | 368 m / 368 m | nicht versucht |
| 6 | 7 | 8 | **+1** | 2 / 2 | ja | ja | 1.100 m / 625 m | – |
| 7 | 7 | **5** | **-2** | 2 / 1 | ja | **nein** | 325 m / – | **Mindestabstand** |
| 8 | 7 | 12 | **+5** | 2 / 2 | ja | ja | 825 m / 450 m | – |

Bereitschaft der ersten Stufe: in allen acht Lagen 25 min (Vorgabe eigener Gemeindeteil). Zweite
Stufe: 40 min bei 45 min Aufbau, 31 bis 36 min bei 20 min Aufbau.

### BEFUND 1 – Der Mindestabstand ist NICHT die allgemeine Ursache

In **einer von acht** Lagen (Lage 7) verhindert der Mindestabstand die zweite Linie. In **fuenf von
acht** Lagen wird eine zweite Stufe **gar nicht versucht**, in einer scheitert sie an einem anderen
Kriterium. Die Umstellung 45 -> 20 min kostet nur in Lage 7 Fahrzeuge an der Front (-2); in vier
Lagen bringt sie Fahrzeuge (+1 bis +12), in drei aendert sie nichts. **Der Befund des Vorgaengers
beschreibt einen Sonderfall, nicht die Regel.** Lage 7 ist dieselbe Koordinate und dasselbe Wetter
wie die damalige Testlage 1 – der Vorgaenger hat richtig gemessen, aber zu weit verallgemeinert.

Warum die zweite Stufe meist nicht einmal versucht wird, steht in `js/suggest.js` (Block
`tooLateForFirst` / `ctx2`): Sie wird nur gesucht, wenn es wasserfuehrende Fahrzeuge gibt, die fuer
die **erste** Linie zu spaet sind (`rdy.ready + lineMinLeadMin > allLines[0].minArrivalMin`). Mit
20 min Aufbau sinkt die Bereitschaft aller Fahrzeuge ohne Bereitschaftsvorgabe um 25 min, und damit
sind sie fuer die erste Linie **rechtzeitig** – die zweite Stufe ist dann schlicht nicht noetig. In
Lage 2 ist das direkt ablesbar: bei 45 min Aufbau wird sie versucht (und scheitert am Linienkriterium
zum spaeteren Pruefzeitpunkt), bei 20 min Aufbau entfaellt der Anlass, und die Front steigt von 10
auf 22 Fahrzeuge.

### BEFUND 2 – Was in Lage 7 wirklich begrenzt: die Bereitschaftsluecke, nicht der Abstand

Ohne OSM-Daten erzeugt `lineSuggestions()` **genau eine** geometrische Linie und gibt sie sofort
zurueck (`js/suggest.js`, Zweig „Ohne OSM“, `return` in der Schleife). Dieser Zweig prueft das
Argument `excluded` **nicht** – die Linie der zweiten Stufe ist deshalb keine andere Lage, sondern
dieselbe Konstruktion, nur zum **spaeteren** Pruefzeitpunkt gerechnet. Ihr Abstand zur ersten Linie
ist damit nichts anderes als der Weg, den die „moeglich“-Front in der Zeit zwischen den beiden
Bereitschaftsstufen zurueckgelegt hat:

| Lage | Luecke 2. minus 1. Stufe | gemessener Linienabstand | Ausbreitung an der Linie |
|---|---|---|---|
| 6 (45 min) | 15 min | 1.100 m | 73,3 m/min |
| 6 (20 min) | 8 min | 625 m | 78,1 m/min |
| 7 (45 min) | 15 min | 325 m | 21,7 m/min |
| 7 (20 min) | 6 min | 125 m (nur im Sweep sichtbar) | 20,8 m/min |
| 8 (45 min) | 15 min | 825 m | 55,0 m/min |
| 8 (20 min) | 8 min | 450 m | 56,3 m/min |

Der Abstand ist also **Ausbreitungsgeschwindigkeit × Bereitschaftsluecke**. Lage 7 ist die langsame
Lage (12 km/h Wind, Nadelwald, rund 21 m/min); 200 m Abstand verlangen dort eine Luecke von
**mindestens 9,5 min**. Mit 45 min Aufbau betraegt sie 15 min (Abstand 325 m, Linie wird gefunden),
mit 20 min Aufbau nur 6 min (125 m, Linie faellt durch). In den schnellen Lagen 6 und 8 reichen
dieselben 6 bis 8 min fuer 450 bis 625 m – dort wirkt der Mindestabstand nie.

**Der feste Meterwert vergleicht also Dinge, die nicht vergleichbar sind:** eine Laenge gegen ein
Produkt aus Geschwindigkeit und Zeit. Er trifft systematisch die **langsamen** Lagen, in denen zwei
Linien taktisch am wenigsten schaedlich waeren, und nie die schnellen.

### BEFUND 3 – Bei welchem Wert kaemen die Fahrzeuge zum Einsatz (Sweep)

| `lineMinSeparationM` | 0 m | 50 m | 100 m | 150 m | 200 m |
|---|---|---|---|---|---|
| Lage 7: Fahrzeuge an der Front | 7 | 7 | **7** | 5 | 5 |
| Lage 7: Linienabstand | 125 m | 125 m | **125 m** | – | – |
| Lagen 1–6, 8 | unveraendert | unveraendert | unveraendert | unveraendert | unveraendert |

Die Schwelle liegt zwischen **100 und 150 m**. Bei 100 m kommen die beiden Fahrzeuge des Loeschzugs
Neunkirchen an die Front, und die beiden Linien liegen dann **125 m** auseinander. Keine andere der
acht Lagen reagiert auf den Wert – in sechs wird die zweite Stufe nicht versucht, in Lage 6 und 8
liegt der Abstand mit 450 bis 625 m weit ueber jedem der gesweepten Werte.

**Fachliche Folge von 125 m Abstand:** Bei 21 m/min erreicht dieselbe Front die zweite Linie
**6 Minuten** nach der ersten. Die Sicherheitspruefung je Fahrzeug bleibt erfuellt (jede Linie wird
einzeln gegen die „moeglich“-Zone zu ihrem Pruefzeitpunkt geprueft, Mindest-Wirkzeit 30 min), aber
die **Auffangfunktion** der zweiten Linie ist dahin: Sie ist kein Rueckfall, sondern eine zweite
Stellung im selben Brandabschnitt, 6 min spaeter. Beide Besatzungen stehen praktisch gleichzeitig
unter der Front, in Rauch und Waerme derselben Flankenentwicklung, und ein Rueckzug der vorderen
Linie fuehrt durch die hintere. Das ist keine Verstaerkung in der Tiefe, sondern eine Verdichtung –
fuer die es in `js/suggest.js` schon einen eigenen, sauberen Weg gibt (`Verstaerkung` je Linie,
`maxVehiclesPerLine`).

### Entscheidungsvorlage – drei Wege

**Weg 1: Nichts aendern (Stand 0.9.1).** Vorteil: Keine Aenderung an einer Sicherheitsregel; zwei
Linien liegen immer mindestens 200 m auseinander, die hintere ist in jeder Lage ein echter
Rueckfall. Nachteil: In langsamen Lagen verlieren bis zu zwei Fahrzeuge ihre Aufgabe und erscheinen
als „nicht benoetigt“, obwohl sie einsatzbereit sind. Gemessene Haeufigkeit: 1 von 8 Lagen, dort
-2 Fahrzeuge an der Front.

**Weg 2: Statt der Meterzahl eine ZEITdifferenz fordern** (z. B. „die Front muss die hintere Linie
mindestens 20 min nach der vorderen erreichen“, also `l2.minArrivalMin - l1.minArrivalMin >= X`).
Vorteil: Das ist die Groesse, auf die es fachlich ankommt – Zeit zum Zurueckgehen, Umbauen und
Wiederaufbauen. Sie wirkt in schnellen und langsamen Lagen gleich und ist mit der schon vorhandenen
`lineMinLeadMin` = 30 min begruendbar. In Lage 7 wuerde sie die zweite Linie bei 6 min Luecke
**weiterhin** ablehnen – das Fahrzeugproblem bliebe, aber mit einer Begruendung, die im Einsatz
nachvollziehbar ist. Nachteil: Aenderung an einer Sicherheitsregel, muss mit der Feuerwehr
abgestimmt und neu durchgemessen werden; der Zahlenwert X ist zunaechst eine Annahme.

**Weg 3: Die zu spaeten Fahrzeuge nicht auf eine zweite Linie, sondern als Verstaerkung auf die
erste.** Vorteil: Kein Eingriff in die Liniengeometrie und in keine Sicherheitspruefung; der
Mechanismus ist vorhanden (`Verstaerkung`, bis `maxVehiclesPerLine`), und bei 100 m Abschnitt je
Fahrzeug ist die erste Linie in allen acht Lagen **nicht** durchgehend besetzt – Platz ist also da.
Die Fahrzeuge kommen an die Front, ohne dass zwei Stellungen 125 m voneinander entstehen. Nachteil:
Keine Tiefe in der Abwehr; faellt die Linie, faellt sie ganz. Und es ist eine Taktikentscheidung,
nicht nur eine Parameteraenderung.

**Hinweis zur Belastbarkeit:** Alle Lagen mit OSM nutzen **synthetische** OSM-Daten. Dass die zweite
Stufe in den OSM-Lagen nie am Mindestabstand scheitert, haengt daran, dass dort mehrere
Wegekandidaten mit grossem Abstand zur Verfuegung stehen. Mit echten Overpass-Daten kann das Bild
anders aussehen; die Messung sollte vor einer endgueltigen Entscheidung mit echten OSM-Daten fuer
mindestens drei Lagen wiederholt werden. **Der Auftraggeber entscheidet.**

## B: Rueckzugswarnung nur noch am Fahrzeugmarker

**Entscheidung:** Kein eigenes Schild `sa-warnbadge` mehr auf der Karte; roter Rand und Symbol
direkt am Fahrzeugmarker. Grund: Ohne OSM-Daten findet die App nur **eine** Rueckzugsflaeche (die
abgebrannte Flaeche selbst), und fast jeder Standort wird `kritisch`. Gemessen im E2E-Lauf ohne
OSM-Daten und ohne diese eine Flaeche: **12 von 12 Standorten kritisch** – bis 0.9.1 waren das 12
rote Schilder auf der Karte. Die Warnung ist fachlich richtig, die Darstellung skalierte nicht.

Umgesetzt (`js/safearea-ui.js`, `js/app.js`, `css/safearea.css`):

- `SafeAreaUI.markerStatus(res, positionId)` liest **nur** das vorhandene Ergebnis von
  `SafeArea.plan()`. **Die Bedingung der Warnung ist unveraendert** – `SafeArea.checkRoutes()`
  entscheidet weiter allein ueber Reserve gegen die Front (Test „Bedingung der Warnung unveraendert“
  in `tests/safearea.test.mjs`).
- Nicht allein ueber Farbe: `kritisch` = gefuelltes Dreieck **▲** und durchgezogener roter Ring,
  `knapp` = hohles Dreieck **△** und gestrichelter gelber Ring, unauffaellig = kein Symbol. Drei
  Stufen sind damit an **Form** und an **Randart** unterscheidbar, nicht nur an der Farbe.
- Tooltip am Marker traegt den Rechenweg, der bis 0.9.1 am Schild hing: Rolle, Status, Flammenlaenge,
  Soll-Radius und freier Radius der naechsten Flaeche, Laufzeit und Weglaenge, Ankunft der
  „moeglich“-Front, Puffer, Reserve.
- **Der Grund gehoert dazu.** Ohne OSM-Daten steht an der Warnung selbst: „Rueckzug nicht gesichert –
  keine OSM-Daten geladen: als Rueckzugsflaeche ist nur die bereits abgebrannte Flaeche bekannt. Das
  ist ein DATENPROBLEM, kein taktisches Ergebnis.“ Untergebracht an **zwei** Stellen, bewusst
  doppelt: im Marker-Tooltip (dort schaut man bei einem roten Marker zuerst hin) und als
  Sammelhinweis `#sa-noosm` oben in der Seitenleiste, mit der Zahl der betroffenen Standorte und dem
  Hinweis, OSM-Daten zu laden. Ein Schild je Standort gibt es gerade nicht mehr – deshalb braucht es
  den Sammelhinweis, sonst stuende der Grund nur unter „Hinweise und Grenzen“.
- Die Seitenleiste fuehrt weiterhin **alle** betroffenen Standorte einzeln mit Begruendung auf
  (gemessen: 12 Eintraege bei 12 betroffenen Standorten) und nennt dort auch das Symbol, das am
  Marker zu suchen ist.
- `LABEL_SEL` in `js/app.js` traegt `.sa-warnbadge` nicht mehr; `.sa-sw.warn` in `css/safearea.css`
  ist entfallen, die Legende nennt stattdessen die beiden Markerzustaende.
- Mehrere Fahrzeuge an einem Sammelmarker: der **schaerfste** Status der Gruppe bestimmt Rand und
  Symbol; im Tooltip steht je Fahrzeug Rolle, Aufgabe und sein eigener Status.

**Geprueftes Risiko (Auftrag): Faellt ein roter Rand bei EINEM kritischen Standort unter zwanzig
noch auf?** Siehe eigener Abschnitt „B: Auffaelligkeit“ weiter unten.

## C1: Riegel-Schilder je Linie gebuendelt

Bis 0.9.1 trug **jeder Abnehmer** ein eigenes Feld `.wcons`, und jeder Riegelabschnitt ist ein
eigener Abnehmer. Gemessen in der E2E-Lage: **15 Riegelabschnitte auf 2 Linien plus 1 Objektschutz
plus 2 Flankenstellen = 18 Felder**; nach der Buendelung **5 Felder** (2 Linien + 1 Objektschutz +
2 Flanke). Ueberlagerungen der Abnehmerfelder untereinander: **0 vorher, 0 nachher** – die Felder
lagen schon vorher auseinander, aber zwoelf Felder entlang einer Linie verdecken die Linie selbst
und die Fahrzeugbeschriftungen; das ist der eigentliche Gewinn.

- Beschriftung „Riegel R1 – 12 Abschnitte“; Wasserbedarf der Linie **summiert**, im Tooltip nach
  Abschnitten aufgeschluesselt (je Abschnitt Bedarf, Bereitschaft, Zulauf, Entfernung zum Becken).
- **Position:** Mittel der Abschnittspositionen. Begruendung: Die Abschnitte liegen nach
  `js/suggest.js` (`pointAt((q + 0.5) / n)`) gleichmaessig ueber die Linie verteilt; ihr Mittel ist
  die **Linienmitte**. Der erste Abschnitt liegt am Linienende – ein Marker dort haette auf die
  falsche Stelle gezeigt.
- **Objektschutz bleibt einzeln** – geprueft an `js/suggest.js` (`threatenedObjects`): Die
  Objektschutz-Abnehmer entstehen aus **getrennten** Gebaeudegruppen (`objectClusterGapM` = 100 m)
  mit eigener Lage und eigener Bedrohungszeit. Ein gemeinsamer Marker laege zwischen den Gebaeuden,
  also nirgends, und ein summierter Bedarf waere keine Groesse, die irgendwo gemeinsam gefoerdert
  wird. Die Begruendung des Auftrags stimmt also.
- Abnehmer **ohne** Linienzuordnung (Flankensicherung, von Hand gesetzt) bleiben ebenfalls einzeln.
- Die Rechnung ist unveraendert: `lineId`/`lineLabel` gehen durch `planSupply()` durch, ohne Bedarf,
  Beckenzuordnung oder Fahrzeugrollen zu beruehren (Test in `tests/water.test.mjs`).

## C2: Mittelpunktgriff statt 24 Eckpunktgriffen bei der erzeugten Kreisflaeche

„Zuendpunkt + Radius“ erzeugt ein Vieleck mit 24 Eckpunkten; bis 0.9.1 setzte `drawPoly()` an jeden
einen Ziehgriff `.vx-marker` (34 × 34 px). Bei 50 m Radius liegen die Punkte 13 m auseinander, bei
10 m nur 2,6 m – die Griffe ueberdeckten sich vollstaendig und verdeckten die Brandflaeche.

- Erzeugte Kreisflaeche: **ein** Griff in der Mitte, mit dem Radius als Zahl daneben. Gemessen bei
  10 m und bei 200 m Radius: 1 Griff statt 24.
- **Griff ziehen = Kreis verschieben.** Das ist die Bedeutung eines Mittelpunktgriffs; ein Griff fuer
  zwei Dinge (verschieben und Radius) waere nicht bedienbar.
- **Radius ueber die vorhandene Auswahl „Startradius Zuendpunkt“**, die jetzt auch auf eine bereits
  erzeugte Kreisflaeche wirkt. Begruendung: Der Radius ist eine Zahl aus einer kurzen Liste
  (10–200 m) – eine Auswahl trifft man am Tablet mit Handschuh zuverlaessiger als eine Ziehbewegung,
  und die gewaehlte Zahl steht hinterher schwarz auf weiss. Jede Aenderung wird protokolliert.
- **Handgezeichnete Flaechen behalten ihre Eckpunkte** (dort sind sie die einzige Bearbeitungsart).
- **Von Hand veraendern:** Ein Knopf „Eckpunkte bearbeiten“ in der Statuszeile macht aus der
  erzeugten Kreisflaeche eine handgezeichnete Flaeche mit 24 Eckpunktgriffen; die Radiusauswahl wirkt
  darauf dann nicht mehr. Das ist **nicht umkehrbar** – die Flaeche ist danach kein Kreis mehr, ein
  „Radius“ waere nicht definiert. Umgekehrt setzt jeder neue Zuendpunkt wieder eine erzeugte
  Kreisflaeche. Der Zustand „erzeugter Kreis“ gehoert zur Flaeche und ueberlebt das Neuladen
  (`wb_poly_circle`), sonst stuenden nach dem Oeffnen der Seite wieder 24 Griffe auf einem Kreis.

## C3: Becken „noch nicht aufgebaut“ statt „0 %“ bei Zeitpunkt 0

`js/water.js` startet jedes Becken mit `level: 0` – ein Faltbehaelter wird leer aufgebaut. Das ist
korrekt, aber „0 %“ liest sich wie ein Mangel.

- Bei `t < readyMin`: Kurzform **„Aufbau“** auf dem Marker (der Beckenmarker ist 38 px breit;
  Schrift dafuer auf 9 px, Rand gepunktet), Langform im `title` des Markers und in der Beckenliste
  („Bis 0:30 h noch nicht aufgebaut (Faltbehaelter wird leer aufgebaut, kein Mangel)“).
- Ab `readyMin` wieder die Prozentanzeige. **Die Unterscheidung bleibt:** Die Klasse `empty`
  („leer obwohl bereit“, roter blinkender Rand) wird unveraendert **erst ab** `readyMin` gesetzt.
  Der E2E-Test prueft, dass kein Becken gleichzeitig `pending` und `empty` traegt.
- Zusaetzlicher Fall, bei der Messung aufgefallen: Becken **ohne** Versorgung (Reservestandorte)
  erreichen `readyMin` nie (`Infinity`). Dauerhaft „Aufbau“ waere dort irrefuehrend – sie zeigen
  **„ohne“** und im `title` „keine Versorgung geplant, wird im Prognosezeitraum nicht aufgebaut“.
  Bis 0.9.1 zeigten sie dauerhaft „0 %“, was denselben falschen Mangel-Eindruck erzeugte.

## Sicherheitsbefunde vom 01.12.2026 (behoben in 0.9.2)

### S1: Zwei Tooltips schrieben Fremddaten ungeprueft in die Seite

Leaflet legt Tooltip-Zeichenketten als **HTML** in die Seite. Zwei Stellen in `js/water-ui.js`
entgingen dem sonst durchgehenden `esc()`:

- Pendelrouten-Tooltip mit `r.source.id`. Diese Id stammt aus der Overpass-Antwort (`js/osm.js`
  bildet sie als `${el.type}/${el.id}`) – also **Fremddaten**.
- Fahrzeug-Tooltip mit `p.label` (= `bezeichnung || typ || id`) und `p.id`. Diese stammen aus
  `data/fahrzeuge.json` **oder aus einer vom Anwender importierten Fahrzeugdatei**.

Tragweite: Eingeschleuster Code laeuft im Origin der App und kann den gesamten `localStorage` lesen
und aendern – also auch das Protokoll mit Brandflaeche und Fahrzeugpositionen, unbemerkt, weil die
Hash-Kette danach neu gerechnet werden kann.

Behoben: `esc()` um alle vier Interpolationen. **Zusaetzlich zweite Sicherung an der Datenquelle:**
Der Fahrzeugimport prueft jetzt die Freitextfelder (`id`, `typ`, `bezeichnung`, `wache`, `kommune`,
`quelle`, `tank_quelle`, `pumpe_quelle`, `koordinate_status`, `hinweis`).

Der Zeichenvorrat wurde **an den echten Daten gemessen**, nicht geschaetzt. Ein erster Entwurf
sperrte zusaetzlich `" ' ` & \ { }` – die Messung an `data/fahrzeuge.json` (150 Fahrzeuge) ergab
sofort **vier Fehlablehnungen**: echte Quellen-URLs enthalten `&` (`…?cHash=…&id=…`). Verboten sind
deshalb nur die spitzen Klammern `< >` und Steuer-/unsichtbare Zeichen – das ist, womit sich
ueberhaupt ein Element erzeugen laesst. Eine Zeile mit solchen Zeichen wird **nicht uebernommen**.
Die Laengengrenze liegt bei **300 Zeichen**: gemessen sind 129 Felder der echten Liste laenger als
120 Zeichen (Normangaben bis 214 Zeichen, z. B. „DIN 14530-11: Loeschwasserbehaelter ≥2.000 l;
FPN 10-…“); ein Deckel von 120 haette sie stillschweigend gekuerzt. Zu lange Werte werden gekuerzt
**und gemeldet**, nicht verworfen – der Import soll nicht an einem ueberlangen Namen scheitern.

E2E-Pruefung: ein boesartiger Name in einer importierten Fahrzeugdatei und eine boesartige `id` in
einer synthetischen Overpass-Antwort. Der Text erscheint als Text, es entsteht kein Element, und
`window.__xss` bleibt ungesetzt.

### S2: Overpass bekam den Brandort metergenau

`js/osm.js` baute die Bounding-Box mit `toFixed(5)` – rund **1 m** genau – und ihr Mittelpunkt ist
der Schwerpunkt der Brandflaeche. Jeder „OSM laden“-Klick hinterliess beim Dienstbetreiber einen
Logeintrag „diese IP fragt genau dieses Waldstueck ab“, mit Zeitstempel. Bei Open-Meteo ist dieselbe
Frage in `js/weather.js` seit langem geloest (2 Dezimalstellen, Kommentar „Datenschutz“), bei der
Vorgeschichte ebenso – bei Overpass fehlte es.

Behoben: `Osm.snapBounds()` rundet auf **3 Dezimalstellen** (ca. 110 m in der Breite, ca. 70 m in der
Laenge auf dieser Breite) und weitet dabei **nach aussen** auf ein festes Raster auf (`floor` fuer
Sued/West, `ceil` fuer Nord/Ost). Damit geht kein Gebiet verloren, und wiederholte Abrufe derselben
Lage ergeben **dieselbe** Box; der Mittelpunkt der Box ist dann nicht mehr der Brandschwerpunkt,
sondern eine Rasterzelle. Am Ergebnis aendert das nichts: das Rechenraster ist 25 m, die Box ca.
10 km. Gemessen: aus `50.804523 / 7.340517 / 50.894478 / 7.462291` wird
`50.804 / 7.340 / 50.895 / 7.463`; eine um wenige Meter verschobene Lage ergibt dieselbe Box.

### S3: `dist/vorschau.html` lud Leaflet vom CDN ohne Integritaetspruefung

`tools/build-artifact.mjs` erzeugte `<script src="https://cdnjs.cloudflare.com/…/leaflet.js">` ohne
`integrity`. Die normale App ist nicht betroffen (sie laedt `vendor/leaflet/leaflet.js` lokal), aber
die Vorschaudatei wird ueber GitHub Pages mitveroeffentlicht.

**Entscheidung: Leaflet wird eingebettet, das CDN entfaellt ganz – kein `integrity`-Hash.**
Begruendung gegen den Hash: Er waere nur richtig, wenn die Datei bei cdnjs Byte fuer Byte der
lokalen `vendor/leaflet/leaflet.js` (Leaflet 1.9.4) entspricht. Das ist hier **nicht pruefbar**, weil
externe Hosts in dieser Umgebung gesperrt sind; ein geratener Hash macht die Vorschau unbenutzbar –
der Browser verwirft das Skript, und die Karte fehlt ganz. Begruendung fuer das Einbetten: Die
Vorschau ist eine **Einzeldatei**; CSS, Fahrzeugliste, Gemeindeteile und auf Wunsch das
Gelaendemodell stehen schon inline. Ein einzelner externer Abruf widerspricht diesem Zweck und ist
zugleich die einzige Stelle, ueber die fremder Code hineinkommen kann. Kosten: **1.344 KB statt
1.187 KB (+157 KB, +13 %)**. Ein Test haelt fest, dass `dist/vorschau.html` kein Skript von aussen
mehr einbindet.

## D: Reiterleiste einzeilig – gemessen, mit einem Befund gegen die Auftragsannahme

**Die Annahme des Auftrags trifft nicht zu, und kuerzere Namen allein haetten nichts geholfen.**

Gemessen (`node mess-d.mjs` im Scratchpad, Chromium, deviceScaleFactor 1, Modellgrenzen-Dialog
bestaetigt; Eigenbreite je Reiter = Textbreite in der tatsaechlichen Schrift plus Innenabstand):

| Reiter | Eigenbreite vorher | Eigenbreite nachher | Einsparung |
|---|---|---|---|
| Lage | 41 px | 41 px | 0 |
| Fahrzeuge | 80 px | 80 px | 0 |
| Wasser | 59 px | 59 px | 0 |
| Protokoll | 68 px | 68 px | 0 |
| **Grenzen & Quellen -> Grenzen** | **134 px** | **66 px** | **68 px** |
| **Summe** | **382 px** | **314 px** | **68 px** |

**Befund 1: Es fehlten nie 110 px.** Die Leiste ist 439 px breit, die fuenf Reiter brauchten
zusammen **382 px** – sie passten also schon vorher. Die Angabe „549 px noetig, 110 px fehlen“ aus
der Messung zu 0.9.1 ist mit diesen Beschriftungen nicht reproduzierbar.

**Befund 2: Die Ursache war die Spaltenzahl, nicht die Breite.** `css/app.css` setzte
`.tabs { grid-template-columns: repeat(4, 1fr) }` – **vier** Spalten fuer **fuenf** Reiter. Der
fuenfte fiel deshalb bei **jeder** Fensterbreite in die zweite Zeile, auch bei 820 px und 2.200 px,
wo mehr als doppelt so viel Platz da ist wie gebraucht. Das deckt sich genau mit der Beobachtung
des Auftraggebers („bricht immer um, in der zweiten Zeile steht allein ‚Grenzen & Quellen‘“) – nur
die Erklaerung war eine andere. **Mit kuerzeren Namen allein waere die Leiste zweizeilig
geblieben**; das ist das „echte Hindernis“, das hier zu melden ist.

**Umgesetzt: beides.** `repeat(5, 1fr)` **und** ein kuerzerer Name. Beides ist noetig: Mit fuenf
Spalten stehen 439/5 = **88 px** je Reiter zur Verfuegung; „Grenzen & Quellen“ braucht 134 px und
bricht dann **innerhalb** seiner Zelle auf zwei Textzeilen um (gemessen: Leistenhoehe 55 statt
54 px, Textzeilen 1/1/1/1/**2**). Mit „Grenzen“ (66 px) bleibt jeder Reiter einzeilig.

| Breite | vorher | nachher |
|---|---|---|
| 1.280 × 800 (Auftraggeber) | 2 Zeilen, Leiste 107 px hoch | **1 Zeile, 54 px** |
| 820 × 1.180 (Tablet hoch) | 2 Zeilen, 106 px | **1 Zeile, 54 px** |
| 600 × 900 | 2 Zeilen, 106 px | **1 Zeile, 54 px** |
| 2.200 × 1.200 | 2 Zeilen, 107 px | **1 Zeile, 54 px** |

Gewonnen werden **53 px Hoehe** in der Seitenleiste, bei jeder gemessenen Breite, auch im
Tablet-Hochformat. Dort bricht nichts mehr um.

**Zur Namenswahl „Grenzen“** (statt „Quellen“, „Grundlagen“, „Datenlage“ – alle gemessen und alle
passend): Der Reiter enthaelt vier Karten – Modellgrenzen, Datenquellen, Quellen der Suche und neu
„Daten auf diesem Geraet und Betrieb ohne Netz“. **Drei davon sind Grenzen**, eine sind Quellen.
Das Wort steht ausserdem schon im Pflichtdialog beim Start („Modellgrenzen bestaetigen“), fuehrt
den Anwender also mit demselben Begriff zurueck zur sicherheitsrelevanten Seite. **Abwaegung, die
der Auftraggeber kennen sollte:** Wer die Pflicht-Attribution (KWF, Geobasis NRW, OpenStreetMap)
sucht, sucht eher unter „Quellen“. Die Ueberschriften der Karten im Reiter heissen weiterhin
„Modellgrenzen“, „Datenquellen“ und „Suche: Quellen und Lizenzen“, beides ist nach einem Tippen
sichtbar. Wenn der Auftraggeber „Quellen“ vorzieht: 60 px statt 66 px, passt ebenso.

**Mitgezogen** wurde der Name in `index.html`, `js/app.js` (vier Stellen, darunter die
Modellgrenzen-Liste), `js/fuelhistory-ui.js`, `tests/e2e.mjs` und `README.md`. Ein Test haelt fest,
dass kein Verweis auf den alten Namen stehen bleibt und dass kein Reitername wieder zu lang wird.

## Punkt 4: Was auf dem Geraet gespeichert bleibt – offengelegt

**Entscheidung des Auftraggebers vom 01.12.2026:** Die lokale Speicherung bleibt, **wie sie ist** –
kein Knopf „alle lokalen Daten loeschen“, keine Verfallsfrist, keine Verschluesselung. Stattdessen
legt die App offen, was sie speichert, und nennt die vorhandenen Loeschwege.

Erhoben aus dem Quelltext (alle `wb_…`-Schluessel in `js/*.js`), nicht geschaetzt: Brandflaeche
(`wb_poly`, seit 0.9.2 zusaetzlich `wb_poly_circle`), **das vollstaendige Protokoll mit
Zeitstempeln und Pruefsummen** (`wb_protokoll_v1`), Fahrzeugliste und Wachen einschliesslich
importierter (`wb_vehicles`), Wetterwerte mit Koordinate und manuelle Ueberschreibungen (`wb_wx`,
`wb_overrides`), Wettervorgeschichte im Zwischenspeicher mit **Koordinate im Schluesselnamen**
(`wb_fuelhistory…`), Bearbeitungen an Entnahmestellen (`wb_water_manual`, `wb_water_edits`),
verworfene Rueckzugsflaechen (`wb_sa_dismissed`), gewaehlter Gemeindeteil (`wb_teil`) sowie
Bedieneinstellungen ohne Einsatzbezug.

Untergebracht an zwei Stellen: als Aufzaehlungspunkt in den **Modellgrenzen** (damit im
Pflichtdialog beim Start **und** im Reiter) und als eigene Karte „Daten auf diesem Geraet und
Betrieb ohne Netz“ im Reiter **„Grenzen“**, mit der Liste der Schluessel und den Loeschwegen:
„Flaeche loeschen“, „Protokoll leeren“, „Mitgelieferte Liste laden“ und das Loeschen der
Websitedaten im Browser. Der Hinweis nennt ausdruecklich, dass Loeschknopf, Verfallsfrist und
Verschluesselung **bewusst zurueckgestellt** wurden.

## Punkt 5: Betrieb ohne Netz – was geht und was nicht

**Entscheidung des Auftraggebers vom 01.12.2026:** Offline-Faehigkeit wird **vorerst nicht**
umgesetzt; stattdessen sagt die App, was ohne Netz geht und was nicht.

- **Kaltstart ohne Netz schlaegt vollstaendig fehl** – die Seite selbst kommt von GitHub Pages.
- **Faellt aus**, wenn das Netz waehrend des Betriebs wegbricht: Kartenhintergrund (Kacheldienste),
  OSM-Daten (Overpass), Live-Wetter (Open-Meteo), Wettervorgeschichte, Online-Ortssuche (Nominatim).
- **Bleibt nutzbar:** Gelaendemodell (DGM1 NRW), eigener Suchindex, Rettungspunkte, mitgelieferte
  Fahrzeugliste, Gemeindeteile und das vollstaendige Rechenmodell. Prognose und Vorschlaege laufen
  weiter – mit Beispielwetter oder von Hand eingetragenen Werten und mit dem Ersatzbrennstoff statt
  der OSM-Brennstoffkarte. Jeder Rueckfall wird angezeigt; es wird nichts erfunden.

**Ausfallanzeige: ja, aber nur in eine Richtung.** In der Kopfzeile erscheint ein Hinweis „KEIN
NETZ …“, sobald der Browser `navigator.onLine === false` meldet (Ereignisse `online`/`offline`).
Eine Anzeige „online“ gibt es **bewusst nicht**: `navigator.onLine === true` heisst nur, dass eine
Netzwerkschnittstelle da ist – ein WLAN ohne Weg ins Netz meldet ebenfalls „online“. In der einen
Richtung ist die Auskunft dagegen verlaesslich: Meldet der Browser „offline“, gibt es sicher keine
Verbindung. Deshalb meldet die App **nur den Ausfall**. Dass ein **fehlender** Hinweis kein Beleg
fuer eine nutzbare Verbindung ist, steht im Reiter „Grenzen“ ausdruecklich dabei.

# Neu in 0.9.3: Festlegungen des Auftraggebers vom 05.12.2026

## A: Hover-Fenster am Fahrzeug – Ursache gemessen und behoben

**Nutzermeldung:** „Wenn ich die Maus auf ein Fahrzeug setze erscheint das graue Fenster, dieses ist
aber oft durch andere Fenster verdeckt.“

**Gemessene Ursache** (Chromium, Fenster 1280 × 800, Kartenfenster 840 × 704, Testlage mit 150
Fahrzeugen). Das Hover-Fenster war ein **Leaflet-Tooltip** (`.leaflet-tooltip`) im Pane
`.leaflet-tooltip-pane` mit **z-index 650**. Dieses Pane liegt in `.leaflet-map-pane`; Leaflet setzt
dort dauerhaft ein `transform`, und ein `transform` erzeugt einen **eigenen Stapelkontext**. Die
z-index-Werte aller Panes gelten deshalb nur **innerhalb** der Karte – nach aussen tritt die ganze
Karte mit **z-index 400** auf.

| Element | gemessener z-index | Verhaeltnis zum Hover-Fenster (vorher) |
|---|---|---|
| `.leaflet-tile-pane` | 200 (in der Karte) | darunter |
| `.leaflet-marker-pane` (Fahrzeug- und Horizontlabel) | 600 (in der Karte) | darunter |
| `.leaflet-tooltip-pane` (das Hover-Fenster) | 650 (in der Karte) | – |
| `.leaflet-map-pane` (die ganze Karte nach aussen) | **400** | – |
| `.legend` (Legende) | 700 | **darueber** |
| `.maptools` (Werkzeugleiste) | 800, bei offener Trefferliste 1001 | **darueber** |
| `.maphint`, `.mapoffview` (seit 0.9.16 `.leistenhinweis` in der Werkzeugleiste) | 800 | **darueber** |
| `.leaflet-bottom/.leaflet-top` (Zoom, Massstab, Windfeld `.wb-wind`) | 1000 | **darueber** |
| `.modal`, `.wb-drag-ghost` | 2000 | darueber (bleibt so) |

Die Fahrzeug- und Horizontlabel (Marker-Pane 600) lagen also **nicht** ueber dem Fenster; verdeckt
wurde es von Legende, Werkzeugleiste und dem Wind-Bedienfeld. Dazu zwei weitere gemessene Maengel:
Leaflet setzt am Tooltip `opacity: 0.9` (daher „grau“ ueber dem Luftbild) und `white-space: nowrap` –
gemessen ein Fenster von **939 px Breite** in einem **840 px** breiten Kartenfenster, Kasten von
x = −497 bis x = 442, also **beidseitig ausserhalb**.

**Umsetzung (`js/hover.js`, neu; `css/app.css`; `js/app.js`).** Ein eigener Leaflet-Pane haette
nicht genuegt – er laege wieder in `.leaflet-map-pane`. Das Fenster haengt deshalb direkt im
Kartencontainer (`#map`, z-index `auto`) und traegt **z-index 1200**: ueber allen Panes, ueber
Legende, Werkzeugleiste und Windfeld, unter den modalen Dialogen. Die Leaflet-Tooltips bleiben die
**einzige Quelle des Textes** (`bindTooltip`/`getTooltip`, `sticky`); nur die Anzeige wandert, das
Modul faengt `tooltipopen`/`tooltipclose` ab. Dauerhafte Beschriftungen (`permanent: true`, z. B. die
Rettungspunkt-Nummern) bleiben unberuehrt – sie sind Kartenbeschriftung und muessen mit der Karte
wandern.

Eigene Positionsrechnung gegen die Bounding-Box des Kartencontainers: vier Kandidaten (rechts,
links, unten, oben vom Marker), jeder in die Karte hineingeschoben; genommen wird der erste, der
weder Marker noch Mauszeiger ueberdeckt. Deckender Hintergrund (`--surface`) statt `opacity: 0.9`,
2 px Rand in Textfarbe, Umbruch statt `nowrap`, `max-width` 420 px, `pointer-events: none`.

**Gemessen nach der Aenderung** an drei Stellen (Fahrzeug am rechten Rand, am unteren Rand, direkt
neben dem Wind-Bedienfeld): Fenster 420 × 528 px, **vollstaendig im Kartenfenster**,
`elementFromPoint` liefert in der Mitte und an allen vier Ecken das Fenster selbst, auch dort, wo es
Windfeld, Werkzeugleiste und Legende ueberlappt; nichts abgeschnitten; der Zeiger bleibt frei.

**Grenze der Pruefung (offen):** `pointer-events: none` nimmt ein Element grundsaetzlich aus der
Trefferpruefung des Browsers heraus – `elementFromPoint` liefert sonst immer das Element *darunter*.
Der e2e-Test schaltet die Trefferflaeche fuer die Messung kurz ein und danach wieder aus; gemessen
wird damit genau die Zeichenreihenfolge, nicht das Verhalten im Betrieb. Nicht geaendert wurde ein
anderer, dabei aufgefallener Punkt: Ein Fahrzeugmarker, der **hinter** der Legende oder der
Werkzeugleiste liegt, nimmt die Maus gar nicht erst an – dort erscheint also auch kein Hover-Fenster.

## B: Zu spaete Fahrzeuge verstaerken die erste Linie („Nachruecker“)

**Entscheidung des Auftraggebers vom 05.12.2026** auf die Entscheidungsvorlage unter „A: Warum kommt
die Auffanglinie der zweiten Stufe nicht?“ (0.9.2): **Weg 3.** Wortlaut: „Statt einer zweiten Linie
verstaerken sie die erste, die in allen acht Lagen nicht durchgehend besetzt ist. Der Mechanismus
ist vorhanden. Preis: keine Tiefe in der Abwehr, nur eine Linie.“

**Ist-Zustand vor der Aenderung** (`js/suggest.js`). Ein Fahrzeug, das fuer die erste Linie zu spaet
einsatzbereit ist, wurde bei der Zuordnung uebersprungen (Gatter
`ready + lineMinLeadMin > line.minArrivalMin`), in `dispatch.late` vermerkt und bekam eine
Begruendung. Kam eine **Auffanglinie der zweiten Bereitschaftsstufe** zustande, bekam es dort eine
Aufgabe. Kam keine zustande, fiel es weiter durch: Grundschutz am Geraetehaus (Vorgabe, hat Vorrang),
sonst Flankensicherung (hoechstens `maxFlankVehicles` = 2, ohne Wirkzeit-Pruefung), sonst Reserve im
Bereitstellungsraum (hoechstens `maxReserve`), sonst „nicht benoetigt“. **Gemessen** ueber die acht
Lagen (gleiche Messanordnung wie 0.9.2, `mess-b.mjs` im Scratchpad, 12 Ensemble-Laeufe je Lage,
DGM1, 150 Fahrzeuge aus `data/fahrzeuge.json`), Beispiel Lage 7: von 133 fuer die erste Linie zu
spaeten wasserfuehrenden Fahrzeugen waren 83 „nicht benoetigt“, 42 ohne Aufgabe, 3 Reserve, 2 Flanke,
2 Grundschutz, 1 Wasserversorgung – **keines an der Front**.

**Umsetzung.** Kommt **keine** Linie der zweiten Stufe zustande – gleich aus welchem Grund –, duerfen
die zu spaeten Fahrzeuge die **erste** Linie auffuellen, solange sie nicht durchgehend besetzt ist.
Platzzahl wie ueberall: Linienlaenge / `sectionPerVehicleM` (100 m), gedeckelt auf
`maxVehiclesPerLine` (12). Der Schritt laeuft **nach** der regulaeren Verstaerkung
(`lineReinforceToMax`) und **vor** der Flankensicherung, der Grundschutz behaelt also seinen Vorrang.
Neuer Parameter `suggestions.lateReinforceFirstLine` (Standard `true`).

**Keine Sicherheitsregel wird aufgeweicht.** Aufgehoben ist genau **eine** Bedingung: die
Mindest-Wirkzeit `lineMinLeadMin` – sie ist der Grund, warum das Fahrzeug ueberhaupt Nachruecker ist.
Jede Zelle des Abschnitts geht durch **dieselbe** Funktion `lineCellsOk()` wie ueberall sonst, nur
gerechnet zum **Zeitpunkt des Eintreffens dieses Fahrzeugs** (nicht Eintreffen + 30 min): liegt der
Abschnitt dann in der „moeglich“-Zone oder haelt er die `lineClearanceM` = 50 m nicht ein, wird
**nicht** zugeordnet. Der Standort selbst geht durch die unveraenderte Pruefung in `pickPosition()`
(`safeCell` mit der Bereitschaft dieses Fahrzeugs, Mindestabstand zum 1-h-Bereich, Befahrbarkeit).

**Kennzeichnung.** Kurzwort **„Nachruecker“** am Kartenmarker (`.nachr-mk`) und als Kennzeichen in
der Fahrzeugkarte (`.flag.nachr`); der Begruendungstext nennt den Grund („zu spaet fuer die Linie,
keine zweite Riegelstellung zustande gekommen, verstaerkt deshalb die erste“) und sagt ausdruecklich,
dass das Fahrzeug **nach** der Front an der Linie eintrifft.

**Die Lueckenrechnung zaehlt Nachruecker NICHT als rechtzeitig besetzt.** Sonst wuerde die App eine
Abdeckung behaupten, die es zum massgeblichen Zeitpunkt nicht gibt. Der Hinweis „Linie NICHT
durchgehend besetzt“ rechnet weiter nur mit den rechtzeitigen Fahrzeugen und nennt die Nachruecker
getrennt.

### Gemessene Wirkung ueber die acht Lagen (12 Laeufe je Lage, sonst unveraendert)

| Lage | 2. Linie | 1. Linie | Plaetze | rechtzeitig besetzt | frei | zu spaet | **Nachruecker** | Front vorher → nachher |
|---|---|---|---|---|---|---|---|---|
| 1 | nein | 2.300 m | 12 | 12 | 0 | 0 | 0 | 18 → 18 |
| 2 | nein | 700 m | 7 | 7 | 0 | 12 | 0 (Linie voll) | 22 → 22 |
| 3 | nein | 1.650 m | 12 | 12 | 0 | 0 | 0 | 21 → 21 |
| 4 | – (keine Linie) | – | 0 | 0 | 0 | 0 | 0 | 0 → 0 |
| 5 | nein | 1.950 m | 12 | 12 | 0 | 0 | 0 | 15 → 15 |
| 6 | **ja** | 6.300 m | 12 | 2 | 10 | 134 | 0 (zweite Linie da) | 8 → 8 |
| 7 | nein | 4.800 m | 12 | 3 | 9 | 133 | **9** | **5 → 14** |
| 8 | **ja** | 6.100 m | 12 | 3 | 9 | 133 | 0 (zweite Linie da) | 12 → 12 |

**Befund:** Genau **eine von acht** Lagen aendert sich – dieselbe Lage 7, an der die Untersuchung in
0.9.2 den Mindestabstand als Ursache gemessen hat. Dort kommen **9 Fahrzeuge** zusaetzlich an die
Front (5 → 14), und die Zahl der Fahrzeuge ohne Aufgabe sinkt von 128 auf 119. In den Lagen 6 und 8
kommt die Auffanglinie der zweiten Stufe zustande, die Regel greift also nicht. In Lage 2 gibt es
zwar 12 zu spaete Fahrzeuge, die erste Linie ist aber mit 7 von 7 Plaetzen voll – es aendert sich
nichts. In den Lagen 1, 3, 4 und 5 gibt es ueberhaupt keine zu spaeten Fahrzeuge.

**Offen / Grenzen:** Die Lagen mit OSM nutzen weiterhin **synthetische** OSM-Daten (`hillOsm()`);
mit echten Overpass-Daten kann das Bild anders aussehen. Der fachliche Preis der Entscheidung –
keine Tiefe in der Abwehr, faellt die Linie, faellt sie ganz – ist vom Auftraggeber ausdruecklich in
Kauf genommen und steht hier als Annahme, nicht als Beleg.

## C: Content-Security-Policy – gemessen, formuliert, gegen die echte Seite geprueft

GitHub Pages sendet keine eigenen Kopfzeilen, deshalb steht die Richtlinie als
`<meta http-equiv="Content-Security-Policy">` in `index.html` (vor dem Loader, sonst gilt sie fuer
ihn nicht) und – vom Bauwerkzeug erzeugt – in `dist/vorschau.html`.

**Richtlinie der App (`index.html`):**

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
img-src 'self' data: https://www.wms.nrw.de https://tile.openstreetmap.org https://tile.googleapis.com;
connect-src 'self' https://api.open-meteo.com https://archive-api.open-meteo.com
            https://overpass-api.de https://nominatim.openstreetmap.org https://tile.googleapis.com;
font-src 'self'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none';
manifest-src 'self'; base-uri 'self'; form-action 'none'
```

**Messungen vor der Formulierung** (nicht geraten, Stand 05.12.2026):

| Frage | Gemessen | Folge fuer die Richtlinie |
|---|---|---|
| Inline-Skripte in `index.html` | 3 (Loader im `<head>`, Versionsnummer in der Kopfzeile, Modulliste am Ende von `<body>`) | ausgelagert nach `loader.js` → `script-src 'self'` **ohne** `'unsafe-inline'` |
| `<style>`-Bloecke, `cssText`, `insertRule` | 0 / 0 / 0 | `style-src` braucht kein `'unsafe-inline'` *dafuer* |
| `style="…"`-Attribute | 2 in `index.html`, 13 in erzeugtem HTML (Fuellstandsbalken, Pfeilwinkel, Spaltenbreiten) | `style-src 'unsafe-inline'` noetig (CSP3 `style-src-attr` faellt auf `style-src` zurueck) |
| Leaflet und Inline-Stile | Leaflet positioniert Panes ueber die CSSOM (`el.style.transform`) | von `style-src` **nicht** betroffen – Leaflet ist nicht der Grund |
| `data:`-Bilder | 2 Stellen: Offline-Schummerung (`js/app.js`, `toDataURL()` → `.wb-shade`) und Brennstoffkarte (`.wb-overlay`) | `img-src data:` **zwingend**, sonst fehlen diese Ebenen |
| Web Worker, `eval`, `<iframe>`, `<form>`, `@font-face`, `@import`, Ereignis-Attribute (`onclick=`) | 0 | `worker-src/frame-src/form-action/object-src 'none'`, kein `'unsafe-eval'`, kein `'unsafe-hashes'` |
| genutzte Fremd-Hosts | `www.wms.nrw.de` (DOP, DTK, Schummerung), `tile.openstreetmap.org`, `tile.googleapis.com` (nur mit Key), `api.open-meteo.com`, `archive-api.open-meteo.com`, `overpass-api.de`, `nominatim.openstreetmap.org` | je nach Zweck in `img-src` bzw. `connect-src` |

**Entscheidung zu den Inline-Skripten (die eigentliche Frage des Auftrags):** `'unsafe-inline'` haette
die Richtlinie an der Stelle entwertet, an der sie in dieser App ueberhaupt etwas nuetzt. Fremddaten
kommen hier aus dem Fahrzeugimport, aus Overpass und aus der Suche und werden mit `esc()` in
`innerHTML` geschrieben. Ein per `innerHTML` eingefuegtes `<script>` fuehrt der Browser ohnehin nicht
aus; ein `<img onerror="…">` dagegen schon – und genau das verhindert `script-src 'self'`.
Deshalb der **saubere Weg**: der Loader steht jetzt in `loader.js`, `index.html` enthaelt **kein**
ausfuehrbares Skript mehr (im Test geprueft). Die beiden Dinge, die bisher im Inline-Skript standen,
wurden dabei umgebaut:

- **Dateiliste** → JSON-Datenblock `<script type="application/json" id="wb-manifest">` in
  `index.html`. Ein Datenblock wird nicht ausgefuehrt, die CSP betrifft ihn nicht; die Liste bleibt
  damit dort, wo sie hingehoert (eine Datei, ein Blick), und `tests/model.test.mjs` prueft sie weiter.
- **Versionsnummer** → im `src` des Loaders (`loader.js?v=0.9.3-prototyp`, von dort gelesen) und
  zusaetzlich als sichtbarer Text in der Kopfzeile. Beides prueft der Test gegen `js/params.js` und
  `package.json`. Der Loader wird dadurch mitversioniert; eine veraltete, zwischengespeicherte
  Dateiliste kann also keine neuen Module uebersehen.
- **Reihenfolge der Module**: `loader.js` steht im `<head>` und schreibt die Modul-Skripte mit
  `defer`. Sie laufen damit in Dokumentreihenfolge **nach** dem Parsen – fachlich dasselbe wie
  vorher am Ende von `<body>`, nur mit vollstaendig geparster Seite. Im E2E-Lauf (227 Pruefungen)
  keine Abweichung.

**Nonces und Hashes in `index.html`** waeren moeglich, aber hier eine Falle: Der Hash eines
Inline-Skripts, das die Versionsnummer enthaelt, aendert sich mit **jeder** Version. Wer die Version
anhebt und den Hash vergisst, verliert die **ganze** App (der Browser verwirft alle Skripte), und
zwar lautlos. Ein Nonce setzt einen Server voraus, den GitHub Pages nicht bietet.

**Einzeldatei-Vorschau (`dist/vorschau.html`):** Hier stehen alle Skripte zwangsläufig inline.
`'unsafe-inline'` waere die Aufgabe des Schutzes, deshalb berechnet `tools/build-artifact.mjs` je
Inline-Block einen **sha256-Hash** und schreibt ihn in die Richtlinie (gemessen: 32 Bloecke,
32 Hashes). Der Browser fuehrt genau diese Bloecke aus und sonst keinen. Preis: Wer die erzeugte
Datei von Hand aendert, macht sie unbrauchbar – deshalb prueft `tests/model.test.mjs` die Hashes
gegen den Dateiinhalt, eine Abweichung fliegt im Test auf und nicht erst im Browser. Die Datei
beginnt jetzt mit `<meta charset="utf-8">`: ohne feste Kodierung decodiert ein Server mit anderer
Vorgabe die Umlaute anders, die Hashes passen dann nicht mehr. `frame-ancestors` fehlt auch hier.

**Pruefung gegen die echte Seite (Playwright, Chromium, 05.12.2026).** Gesammelt wurden
`securitypolicyviolation`-Ereignisse (vor dem Laden registriert) und alle Konsolenmeldungen vom Typ
`error`/`warning`. Die Fremddienste wurden mit Attrappen beantwortet – was die CSP blockt, erreicht
den Attrappen-Handler nie, jede beantwortete Anfrage ist also der Beleg, dass der Host erlaubt ist.

```
### Ziel /                              ### Ziel /dist/vorschau.html
Modellgrenzen bestaetigt        OK      Modellgrenzen bestaetigt        OK
App geladen (window.__wb)       OK      App geladen (window.__wb)       OK
Wetterabruf Open-Meteo          OK      Wetterabruf Open-Meteo          OK
OSM-Abruf Overpass              OK      OSM-Abruf Overpass              OK
Vorgeschichte (Open-Meteo)      OK      Vorgeschichte (Open-Meteo)      OK
Kachelebene OpenStreetMap       OK      Kachelebene OpenStreetMap       OK
Schummerung (WMS online)        OK      Schummerung (WMS online)        OK
Prognose gerechnet              OK      Prognose gerechnet              OK
Brennstoffkarte (data:-Bild)    OK      Brennstoffkarte (data:-Bild)    OK
Offline-Schummerung (data:)     OK      Offline-Schummerung   kein DGM eingebettet (auch vor 0.9.3)
Suche: Offline-Index            OK      Suche: Index 404 (Einzeldatei hat kein data/, auch vor 0.9.3)
Suche online (Nominatim)        OK
CSP-Verstoesse: 0                       CSP-Verstoesse: 0
Konsole error/warning: 0                Konsole error/warning: 1 (der 404 der Suche)
Hosts beantwortet: www.wms.nrw.de, tile.openstreetmap.org, api.open-meteo.com,
                   overpass-api.de, nominatim.openstreetmap.org, archive-api.open-meteo.com
Gegenprobe archive-api.open-meteo.com (erlaubt):      HTTP 200
Gegenprobe example.org (nicht erlaubt):               FEHLER Failed to fetch
   -> securitypolicyviolation {directive: "connect-src", blocked: "https://example.org/"}
```

Die Gegenprobe ist der Beleg, dass „0 Verstoesse“ nicht einfach die Abwesenheit einer Richtlinie
ist: Ein Host, der nicht in `connect-src` steht, wird blockiert und gemeldet. Dieselben vier
Pruefungen laufen jetzt im E2E-Test (`tests/e2e.mjs`, Abschnitt „0.9.3 (C)“).

**Offen / Grenzen – ehrlich benannt:**

- **`frame-ancestors` ist ueber GitHub Pages nicht moeglich.** In einem `meta`-Element wird die
  Direktive ignoriert, und eigene Kopfzeilen kann man auf GitHub Pages nicht setzen. Die App kann
  also weiterhin in eine fremde Seite eingebettet werden (Clickjacking). Das braucht einen eigenen
  Server oder ein CDN vor der Seite; `X-Frame-Options` hat dasselbe Problem (nur als Kopfzeile wirksam).
- **`style-src 'unsafe-inline'` bleibt.** Die 15 gemessenen `style`-Attribute tragen berechnete
  Werte (Fuellstand, Winkel). Sie liessen sich mit CSS-Variablen verschieben – Aufwand und
  Fehlerrisiko stehen gegen einen geringen Gewinn, denn ohne `script-src 'unsafe-inline'` ist aus
  einem Stilangriff kein Codeangriff mehr zu machen. Nicht erledigt, bewusst.
- **`report-uri`/`report-to` fehlt** (kein Server, der Berichte annimmt): Verstoesse im Einsatz
  sieht nur, wer die Browserkonsole aufmacht.
- **`archive-api.open-meteo.com` ist in der Oberflaeche nicht erreichbar** (erst ab mehr als 92
  Tagen Vorgeschichte, die Auswahl bietet 30–60). Der Host steht trotzdem in `connect-src`, weil
  `js/fuelhistory-params.js` ihn vorsieht; geprueft wurde er nur ueber den direkten Abruf oben,
  nicht ueber die Bedienung.
- **`tile.googleapis.com`** steht in der Richtlinie, wurde aber **nicht gemessen** – es gibt keinen
  Google-Key in `config.js`. Ohne den Eintrag waere die Ebene mit Key stumm blockiert.
- Gemessen wurde nur **Chromium** (die Umgebung hat keinen zweiten Browser). Firefox und Safari
  setzen dieselben Direktiven um; `style-src-attr` wird nicht benutzt, gerade weil aeltere Browser
  es ignorieren und dann auf `style-src` zurueckfallen wuerden.

## D: Eingangspruefung gehaertet – Positivliste, Koordinaten, Overpass

Gehaertet wurden die beiden Stellen, an denen FREMDE Daten in die App kommen: der Fahrzeugimport
(Datei des Anwenders) und die Overpass-Antwort. Der Rechenkern steht jetzt in `js/validate.js`
(DOM-frei, `WbValidate.vehicles(list, P)`); `js/app.js` ruft ihn auf. Grund fuer den Umzug: in
`js/app.js` war die Pruefung nur ueber die Oberflaeche pruefbar, der Auftrag verlangt Unit-Tests
(`tests/eingaben.test.mjs`, 10 Pruefungen, in `package.json` eingetragen).

**1. Positivliste statt Durchreichen.** Bis 0.9.2 endete die Pruefung mit `out.push({ ...v, … })`:
Jedes Feld einer importierten Datei landete unveraendert im Zustand, im `localStorage`, im
Protokoll und im Export – geprueft wurden nur **zehn** namentlich bekannte Textfelder. Ein
unbekanntes Feld wie `extraspalte: "<img src=x onerror=…>"` kam also ungeprueft durch (sichtbar
wurde es nur deshalb nicht, weil keine Anzeigestelle es ausgibt – das ist Glueck, keine Sicherung).
Jetzt uebernimmt der Import nur die **28 Felder** der Positivliste in `js/validate.js`; alles andere
wird verworfen und als **Hinweis** gemeldet (nicht als Fehler, damit eine fremde Liste mit
Zusatzspalten importierbar bleibt). Gemessen im E2E-Lauf: von einer Datei mit `onclick` und
`extraspalte` bleiben 13 Felder uebrig, beide Fremdfelder sind weg und stehen im Hinweis.

Die Liste ist an der echten Datei **gemessen**: `data/fahrzeuge.json` nutzt 24 verschiedene Felder,
dazu kommen die von `Dispatch.normalize()` erzeugten Namen (`quellentyp` aus `quelle_typ`). Ein
Unit-Test vergleicht Feld fuer Feld und schlaegt an, wenn die Liste zu eng wird. Vier Felder, die
der Code nirgends liest (`baujahr`, `funkrufname`, `wache_name`, `gelaendegaengig_quelle`), bleiben
ausdruecklich drin: Sie sind Offenlegung der Herkunft und duerfen bei Import und Export nicht
verloren gehen.

**2. Koordinaten.** Bis 0.9.2 liefen `lat`/`lon` durch dieselbe Zahlenpruefung wie der Tankinhalt:
„Zahl und nicht negativ“. Folgen, alle gemessen und jetzt im Unit-Test festgehalten:

| Eingabe | bis 0.9.2 | ab 0.9.3 |
|---|---|---|
| `lat: 1234` | uebernommen | Fehler „ausserhalb des gueltigen Bereichs -90 bis 90“ |
| `lon: 999` | uebernommen | Fehler „ausserhalb … -180 bis 180“ |
| `lat: -33.9` (Suedhalbkugel) | **abgelehnt** („< 0“) | gueltig |
| `lat: ""`, `lat: null`, `lat: []`, `lat: false` | zu **0** geworden (Golf von Guinea) | leer bleibt leer, `[]`/`false` sind Fehler |
| `lat: "NaN"`, `lat: "Infinity"` | NaN im Zustand | Fehler „ist keine Zahl“ |
| `lat: 48.2, lon: 16.37` (Wien) | stumm uebernommen | uebernommen **mit Hinweis** |
| `lat: 7.33, lon: 50.85` (vertauscht) | stumm uebernommen | Hinweis „Sind lat und lon vertauscht?“ |

`Number()` war dabei die eigentliche Falle: `Number("")`, `Number(null)`, `Number([])` und
`Number(false)` sind **alle 0** – also „endlich“ und im Fall von lat/lon sogar im gueltigen
Bereich. `js/validate.js` nimmt deshalb nur eine echte Zahl oder eine nicht leere Zeichenkette an.
Die Plausibilitaetspruefung ist **nur ein Hinweis** und ihr Fenster absichtlich grosszuegig
gerundet (NRW 50,2–52,7 N / 5,7–9,6 E; Deutschland 47,1–55,2 N / 5,7–15,2 E): Koblenz
(50,36/7,59) liegt knapp jenseits der Landesgrenze und loest **keinen** Hinweis aus, damit
Nachbarkreise und -gemeinden nicht aus der Liste fallen (im Test festgehalten).

**3. Nicht verschaerft (bewusst, Messung aus 0.9.2 gilt weiter).** Verboten bleiben nur die spitzen
Klammern `< >` und Steuer-/unsichtbare Zeichen; `" ' \` & \ { }` bleiben erlaubt – ein erster
Entwurf sperrte sie mit und lehnte vier echte Eintraege ab (Quellen-URLs mit `&`). Die
Laengengrenze bleibt 300 Zeichen (129 Felder der echten Liste sind laenger als 120, das laengste
hat 214); Kuerzungen sind Hinweise, keine Fehler.

**4. Overpass (`js/osm.js`).** `waterPointsOf()` pruefte die Koordinaten bis 0.9.2 nur auf
„nicht undefined“, `geomXY()` nur auf „Punkt vorhanden“ (`filter(Boolean)`). Jetzt `Number.isFinite`
auf beide Werte, mit derselben Vorsicht gegen `Number("")`/`Number(null)`. Im Test gemessen, an
einer Antwort mit sieben Elementen:

| Element | bis 0.9.2 | ab 0.9.3 |
|---|---|---|
| Hydrant `lat: null` | Marker bei `NaN` | verworfen |
| Hydrant `lat: "keine Zahl"` | Marker bei `NaN` | verworfen |
| Behaelter `lon: ""` | Marker bei **50,85 / 0** (Golf von Guinea) | verworfen |
| Gewaesserflaeche mit einem Punkt `lat: null` | Mittelpunkt **38,13** N statt 50,84 N (Afrika) | Mittelpunkt nur aus brauchbaren Punkten (50,8417 N) |
| Flaeche mit zu wenig brauchbaren Punkten | Mittelpunkt `NaN` | verworfen |

Verworfene Punkte werden **gezaehlt** und in der Statuszeile und im Protokoll genannt
(`verworfene_punkte`), statt stumm zu verschwinden. Ein zweiter Unit-Test rastert dieselbe Flaeche
einmal mit sauberer und einmal mit verdorbener Geometrie: gleiche Zellenzahl, die unbrauchbaren
Punkte veraendern das Brennstoffraster nicht.

**5. Gegenprobe (die wichtigste Pruefung des Punktes).** `data/fahrzeuge.json` mit **150 echten
Fahrzeugen** laeuft vollstaendig durch: 0 Fehler, 150 Fahrzeuge im Ergebnis, keine Kuerzung, kein
Standorthinweis, kein Feld verloren. Wuerde auch nur ein Eintrag abgelehnt, waere die Pruefung zu
streng – der Test schlaegt dann an.

**Offen / Grenzen – ehrlich benannt:**

- Die **mitgelieferte** Liste und eine im `localStorage` gespeicherte Liste laufen **nicht** durch
  `validateVehicles()`, sondern nur durch `Dispatch.normalize()` (`applyVehicleData`). Geprueft wird
  der Weg, auf dem fremde Daten hereinkommen (Dateiimport). Wer den `localStorage` des Geraets
  beschreiben kann, umgeht die Pruefung – das war vor 0.9.3 so und ist es weiterhin.
- Die **Wachenliste** (`wachen[]`) wird nur von `Dispatch.normalize()` vereinheitlicht; eine
  Positivliste und die Koordinatenpruefung gibt es dafuer **noch nicht**. Ein Gegenstueck
  `WbValidate.stations()` ist vorgemerkt, im Auftrag 0.9.3 aber nicht enthalten.
- Die Plausibilitaetsfenster sind **gerundete Rechtecke**, keine Gemeindegrenzen. Ein Punkt im
  Rechteck, aber im Nachbarland (z. B. Niederlande nahe der Grenze) loest keinen Hinweis aus.
- Die uebrigen Felder der Overpass-Antwort (`tags`, `id`, `type`) werden **nicht** gefiltert; sie
  gehen escaped in die Anzeige (Sicherheitsbefund 0.9.2, dort gemessen). Eine Positivliste fuer
  OSM-Tags waere ein eigener Schritt.

# Neu in 0.9.4: Festlegungen des Auftraggebers vom 06.12.2026

Wortlaut: „1. Ja, Legende einklappen“ – „2. Ja“ (Umfang 0.9.4: Wasserversorgung der Nachruecker
nachrechnen, Wachenliste absichern).

## A: Legende ein-/ausklappbar – gemessen

| Zustand | Groesse (1280 × 800, Lage mit Prognose und Vorschlaegen) |
|---|---|
| ausgeklappt (Voreinstellung) | 250 × 422 px |
| eingeklappt | 158 × 66 px (Kopfzeile = `--tap` 52 px + Innenabstand 2 × 6 px + Rand 2 px) |

- Muster wie die Werkzeugleiste (`js/app.js`, `wb_tools_open`): Schluessel `wb_legend_open` im
  localStorage, Zugriff ueber `store` (try/catch), Voreinstellung ausgeklappt. Das Windfeld speichert
  seinen Zustand ebenfalls (`wb_wind_open`); alle drei verhalten sich damit gleich.
- Eingeklappt verschwindet alles ausser der Kopfzeile, auch „Konturen / Raster 25 m“. Nach dem
  Aufklappen ist der Umschalter unveraendert bedienbar (e2e).
- `#sa-legend` und `#w-legend` liegen in `#legend-body`. `WaterUI.setLegend()` setzt nur deren
  Inhalt; der Klappzustand bleibt beim Wechsel Wasser → Lage erhalten (e2e: 66 px in beiden Reitern).
- **Befund 0.9.3 entschaerft, nicht beseitigt:** Unter der ausgeklappten Legende bekommt ein
  Fahrzeugmarker weiterhin kein `mouseover` (e2e prueft die Ausgangslage mit `elementFromPoint`).
  Eingeklappt erscheint das Hover-Fenster an derselben Stelle (e2e). Unter dem Windfeld gilt dasselbe;
  auch das Windfeld ist einklappbar.

## Testuhr fuer die Nachruecker-Lage (Befund beim Testlauf 06.12.2026)

Der e2e-Block „0.9.3 (B)“ fiel am 06.12.2026 um 13 Uhr UTC durch, am 05.12.2026 gegen 07 Uhr UTC war
er gruen. Ursache: `Weather.sampleWeather(now)` hat einen Tagesgang (Temperatur, Feuchte, Wind nach
UTC-Stunde). Um 13 Uhr UTC kam in der synthetischen Lage die zweite Linie zustande, damit gab es keine
Nachruecker – das Programm war richtig, der Test tageszeitabhaengig. Die Uhr steht in diesem Block
und im Legenden-Block jetzt fest (`page.clock.setFixedTime`, 05.12.2026 07:00 UTC). Die uebrigen
e2e-Bloecke mit Beispielwetter pruefen keine Ergebnisse, die an einer Schwelle haengen; sie wurden
nicht einzeln auf Tageszeitabhaengigkeit untersucht.

## B: Traegt die Wasserversorgung die Nachruecker? – gemessen

Messaufbau: dieselben acht Lagen wie Messung B in 0.9.3 (synthetische OSM-Daten `tests/synth-osm.mjs`
in Lage 1–5, ohne OSM in 6–8; konstantes Wetter 27 °C, 30 % rF; 12 Ensemble-Laeufe), je Lage einmal
mit und einmal ohne `suggestions.lateReinforceFirstLine`. Die Wasser-Eingabe ist wie in
`waterInput()` gebaut (Abnehmer aus den Vorschlaegen, Entnahmestellen, Fahrzeuge mit geschaetzter
Anfahrt, Rollen-Ausschluss, Wegenetz, DGM, Gefahrenzone). Zusatzlage **7b** = Lage 7 plus zwei von Hand
erfasste Entnahmestellen (Hydrant 600 m und Saugstelle 1,5 km suedwestlich, also auf der
brandabgewandten Seite), weil keine der acht Lagen Nachruecker UND Entnahmestellen hat.

| Lage | Nachruecker | Bedarf l/min (ohne → mit) | Deckung (ohne → mit) | ungedeckt in 6 h | Becken | Pendelfahrzeuge |
|---|---|---|---|---|---|---|
| 1–6, 8 | 0 | unveraendert | unveraendert | unveraendert | unveraendert | unveraendert |
| 7 (ohne OSM, keine Entnahmestelle) | 9 | 1.500 → 4.200 | 0 % → 1 % | 491.400 l → 1.340.400 l | 4 → 8 | 0 → 0 |
| 7b (7 + Hydrant + Saugstelle) | 9 | 1.500 → 4.200 | **84 % → 24 %** | 73.200 l → 928.477 l | 4 → 8 | 14 → 62 |

**Wirkung auf die von Anfang an eingeplanten Riegelfahrzeuge (Lage 7b):**

| Fahrzeug | ungedeckt ohne → mit Nachruecker | erstes Trockenlaufen ohne → mit |
|---|---|---|
| HLF 20 SE (R1, Abschnitt 1) | 16.449 l → 71.700 l | 53 min → 41 min |
| LF 20 SE (R1, Abschnitt 2) | 19.051 l → 71.800 l | 53 min → 40 min |
| LF KatS SE (R1, Abschnitt 3) | 9.900 l → 82.400 l | **99 min → 28 min** |

Befunde:
- **Ja, die Nachruecker verschlechtern bei knappem Wasser die Versorgung der zuerst eingeplanten
  Fahrzeuge.** Alle Abnehmer einer Linie haengen an denselben Becken; das Wassermodul verteilt ohne
  Vorrang. In Lage 7 (gar keine Entnahmestelle) ist der Effekt nicht sichtbar, weil dort ohnehin jedes
  Fahrzeug nach Leerfahren seines Tanks trocken ist.
- Nachruecker rechnen mit ihrer **eigenen** Bereitschaftszeit (Lage 7: 31–40 min), nicht mit der Zeit
  der Linie. Seit 0.9.4 liegt die Bildung der Abnehmer in `Water.consumersFromSuggestions()` und ist per
  Unit-Test gesichert (`tests/auffanglinie.test.mjs`).
- Nebenbefund, kein Fehler: In Lage 7 tauchen mit Nachruecker-Regel zwei andere Fahrzeuge als
  Flankensicherung auf (LF 10 Buisdorf, LF 20 KatS Uckerath). Die beiden Fahrzeuge, die ohne die Regel
  die Flanke sicherten (HLF 10 Happerschoss, LF 10 Winterscheid), sind jetzt Nachruecker; die Flanke
  geht an die naechsten im Pool.
- **Sichtbarkeit:** Bis 0.9.3 stand ein Defizit nur im Reiter „Wasser“ (Kennzahl rot, Diagnose
  „Kritisch“). Jetzt steht im Reiter „Lage“ direkt unter den Alarmzeilen eine Zeile mit Deckung,
  Zahl der trocken laufenden Abnehmer, erstem Trockenlaufen (getrennt: von Anfang an eingeplant) und dem
  Bedarf der Nachruecker; rot, sobald ein Defizit oder ein Trockenlaufen vorliegt (e2e).
- **An der Taktik ist nichts geaendert.** Moegliche Wege (Entscheidung Auftraggeber): Vorrang beim
  Wasser fuer die zuerst eingeplanten Fahrzeuge, Nachruecker nur so weit, wie das Wasser reicht, oder
  so lassen wie es ist.
- Grenze der Messung: synthetische Lagen, die Entnahmestellen der Zusatzlage sind erfunden, alle
  Werte des Wassermoduls sind Annahmen (Abschnitt „Neu in 0.6.0“).

**Rechenzeit `Suggest.compute`** (Node, Median aus 5 Laeufen je Lage, 24 Ensemble-Laeufe, gleiche
Maschine nacheinander):

| Stand | Lage 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| 0.9.2 (4088d76) | 152 ms | 161 | 143 | 125 | 157 | 234 | 224 | 234 |
| 0.9.3 (caba642) | 201 | 163 | 162 | 127 | 127 | 365 | 308 | 228 |
| 0.9.4 (Arbeitsstand) | 151 | 179 | 114 | 87 | 159 | 285 | 363 | 250 |

Die Streuung zwischen zwei Laeufen derselben Version liegt in derselben Groessenordnung wie der
Unterschied zwischen den Versionen. Belastbar ist nur: hoechstens rund 0,15 s mehr in den Lagen ohne
OSM, gegenueber 0,2–2 s fuer das Ensemble selbst.

Korrigiert nebenbei: Der Protokolleintrag `wasser_annahmen` nannte noch „nur ein Fahrzeug speist
gleichzeitig in ein Becken ein“ – seit 0.9.1 sind es drei (Festlegung 29.11.2026).

## C – Wachen und gespeicherte Liste (Eingangspruefung)

**Gemessen an `data/fahrzeuge.json`:** 93 Wachen, 11 Rohfelder je Wache (id, name, adresse,
adresse_quelle, lat, lon, koordinate_status, bemerkung, kommune, koordinate_genau, typ), laengster
Text 188 Zeichen, 5 Wachen ohne Koordinate (Status „Offen: Koordinate pruefen (keine Adresse
gefunden)“: sw-ollheim, al-gielsdorf, al-impekoven, me-merl, sb-brueckberg). Kein Fahrzeug hat eine
eigene Koordinate; alle nehmen die ihrer Wache.

**Positivliste Wachen** (`WbValidate.WACHE_FELDER`): die 11 Rohfelder, die von `Dispatch.normalize()`
erzeugten Namen (einheit, quelle, quellentyp, annahmen) und zwei Felder, die der Code liest, obwohl die
mitgelieferte Liste sie nicht hat: `kurz` (Kartenbeschriftung) und `ausrueckzeit_min`
(`Dispatch.ausrueckFor`). Synonyme, die `normalize()` bereits auf den kanonischen Namen abgebildet hat
(z. B. `quelle_typ` → `quellentyp`), werden still verworfen, wenn der kanonische Name einen Wert hat;
sonst meldete die mitgelieferte Liste bei jedem Start „quelle_typ (150×) nicht uebernommen“.

**Entscheidungen (Annahmen, nicht vom Auftraggeber festgelegt):**
- Unbrauchbare Wachenkoordinate: beide Werte verwerfen, auch die gueltige Haelfte. Eine halbe
  Koordinate ist keine.
- Unbrauchbare **Fahrzeug**koordinate in der gespeicherten Liste: Koordinate verwerfen, das Fahrzeug
  faellt auf die Koordinate seiner Wache zurueck. Das ist dasselbe Verhalten wie bei fehlender
  Koordinate; die mitgelieferte Liste arbeitet ausschliesslich so. Hat auch die Wache keine, wird das
  Fahrzeug nicht eingeplant und namentlich gemeldet.
- Pflichtfahrzeuge ohne Koordinate werden weiterhin mit pauschaler Anfahrt eingeplant (unveraendert seit
  0.8.x); die neue Pruefung aendert daran nichts.
- „Unbrauchbar“ heisst: kein einziges Fahrzeug mit id und Typ bleibt uebrig, oder der Speicherinhalt ist
  kein lesbares JSON. Dann laedt die App die mitgelieferte Liste und laesst die gespeicherte
  unveraendert, bis sie ueberschrieben wird (kein stilles Loeschen).
- Die bereinigte Fassung wird nur zurueckgeschrieben, wenn die Pruefung etwas zu melden hatte.

**Gegenprobe (Unit-Test):** 93 Wachen und 150 Fahrzeuge, keine Fehler, keine Hinweise, jeder Wert
unveraendert (Feld-fuer-Feld). e2e: praeparierte Liste im localStorage mit Fremdfeld, vergiftetem
Fahrzeug und Wache mit lat 9999 → Fremdfeld und Fahrzeug weg, Hinweis sichtbar, Fahrzeug der Wache
nicht eingeplant (Anfahrt „unbekannt“), Protokolleintrag; kaputtes JSON und Liste ohne brauchbares
Fahrzeug → mitgelieferte Liste mit Hinweis.

## D – Rueckzugswarnung am Fahrzeugmarker

**Messaufbau** (`scratchpad/mess-d.mjs`, nicht im Repo): Lage wie im e2e-Hauptlauf (Viereck in
Kartenmitte, Beispielwetter 07:00 UTC, Nadelwald ohne OSM), alle Rueckzugsflaechen verworfen, Zoom
13–17. Zusaetzlich eine Lage mit synthetischen OSM-Daten: dort gab es keinen einzigen Warnmarker,
der Befund aus 0.9.2 (Flaechenbeschriftung ueber dem kritischen Marker) liess sich damit nicht
nachstellen. Die Grundkarte (Luftbild/Topographie) aendert die Stapelung nicht, sie liegt im
tilePane unter allem; im Test sind die Kacheln ohnehin gesperrt.

`elementFromPoint` allein reicht nicht: nicht interaktive Beschriftungen (Isochronen, „moeglich
bei“, Ortsnamen) haben `pointer-events: none` und waeren unsichtbar. Gemessen wurde deshalb zweimal:
sichtbar (Huellen durchlaessig, alle Inhalte treffbar) und mit dem echten Zeiger.

**Wo die Beschriftungen liegen** (Leaflet-Panes, z-index des Panes; innerhalb des markerPane
z-index = Bildschirm-y + Offset):

| Element | Pane | Offset |
|---|---|---|
| Isochronen „1 h“ … (`.hz-label`), „moeglich bei … min“ (`.ready-label`), Riegel (`.line-label`) | markerPane (600) | 0 |
| Rueckzugsflaechen (`.sa-label`), Wache/Grundschutz (`.st-marker`, `.gs-marker`), Ortsnamen | markerPane (600) | 0 |
| Wasser: Becken 300, Pumpe/Verstaerker 500; Mittelpunktgriff der Brandflaeche 400 | markerPane (600) | wie angegeben |
| Fahrzeugmarker bis 0.9.3 | markerPane (600) | 0 |
| Fahrzeugmarker ab 0.9.4: gewoehnlich / knapp / kritisch | markerPane (600) | 1000 / 2000 / 3000 |
| Rettungspunkt-Nummern (dauerhafte Tooltips), Hover-Tooltips | tooltipPane (650) | – |
| Hover-Fenster (`.wb-hover`, seit 0.9.3 ausserhalb der Karten-Panes) | eigene Ebene | z-index 1200 |

**Befunde vorher → nachher** (Warnmarker je Zoomstufe 13:4, 14:7, 15:9, 16:16, 17:16):
- Sichtbar verdeckt: 1 → 0. Der eine Fall war die Grundschutz-Beschriftung einer Wache ueber dem
  Warnmarker „Bereitstellungsraum“ bei Zoom 13 (z 561 gegen 399, Ueberlappung 3.973 px²).
- Zeiger am ▲ trifft ein anderes Fahrzeug: je 1 bei Zoom 13 und 14 → 0. Ursache: die leere Huelle
  eines vom Entflechten verschobenen Nachbarmarkers.
- Verschobene Warnmarker: 4–13 je Zoomstufe vorher, danach gleich viele. Sie weichen jetzt aber nur
  noch festen Punktmarkern und anderen Warnmarkern aus, keiner Beschriftung mehr.

**Annahme / Restrisiko:** Rettungspunkt-Nummern liegen im tooltipPane und damit ueber JEDEM Marker.
Sie weichen den Fahrzeugmarkern aus oder werden ausgeblendet (`obstacleSelector` in js/app.js). In
den Messlagen gab es keine Ueberlappung. Ob sie nach jeder Verschiebung eines Warnmarkers neu
ausweichen, ist nicht gesondert geprueft.

# Neu in 0.9.5: Festlegungen des Auftraggebers vom 09.12.2026

## A – Vorrang beim Wasser fuer die zuerst eingeplanten Fahrzeuge

Festlegung: „Vorrang Erstfahrzeuge“. Umsetzung in `js/water.js` (`simulate`), Parameter in
`js/water-params.js`:

| Parameter | Wert | Status |
|---|---|---|
| `bedarf.vorrangErstfahrzeuge` | true | [V] Festlegung 09.12.2026 |
| `bedarf.vorrangReserveMin` | 5 min | [A] Annahme: etwa der Abstand zweier Entleerungen bei knapper Lage |

Regeln:
1. Rang 0 = von Anfang an eingeplant, Rang 1 = Nachruecker (`spaet`).
2. Am Becken wird Rang 0 zuerst bedient. Rang 1 erhaelt nur Wasser oberhalb der Reserve
   (Bedarf der aktiven Rang-0-Abnehmer am Becken × 5 min, hoechstens das Beckenvolumen von 5.000 l).
   Dasselbe gilt fuer das Nachfuellen des eigenen Tanks.
3. Ein Becken hat Rang 0, sobald es mindestens einen Rang-0-Abnehmer versorgt. Pendelfahrzeuge
   fahren zuerst ein Rang-0-Becken an, das Platz fuer ihre Ladung hat (Volumen − Fuellstand −
   bereits zugesagte Ladungen ≥ min(Ladung, 2.000 l)). Nur wenn keins Platz hat, ein Rang-1-Becken.
   Beim Beckenwechsel eines wartenden Fahrzeugs gilt dieselbe Reihenfolge.
4. Gibt es keine Nachruecker, ist alles wie bis 0.9.4 (Unit-Test, exakter Vergleich).

**Messung** (`scratchpad/mess-wasser.mjs`, dieselben neun Lagen wie 0.9.4 B, 12 Ensemble-Laeufe):
Lagen 1–7 und 8 mit und ohne Nachruecker-Regel unveraendert. Lage 7 aendert sich nicht, weil dort
ohne Entnahmestelle kein Wasser zu verteilen ist. Lage 7b (mit Nachruecker), je Fahrzeug
ungedeckte Menge und erstes Trockenlaufen:

| Abnehmer | ohne Nachruecker | 0.9.4 (anteilig) | 0.9.5 (Vorrang) |
|---|---|---|---|
| HLF 20 SE (R1, Abschnitt 1) | 16.449 l, 53 min | 71.700 l, 41 min | 48.291 l, 47 min |
| LF 20 SE (R1, Abschnitt 2) | 19.051 l, 53 min | 71.800 l, 40 min | 50.509 l, 42 min |
| LF KatS SE (R1, Abschnitt 3) | 9.900 l, 99 min | 82.400 l, 28 min | 22.098 l, 28 min |
| LF 10 Buisdorf (Flanke) | – | 80.600 l, 91 min | 24.800 l, 94 min |
| LF 20 KatS Uckerath (Flanke) | – | 79.400 l, 95 min | 26.600 l, 104 min |

Gesamt ungedeckt (alle 14 Abnehmer) 928.477 → 923.898 l: Das Wasser wird anders verteilt, nicht
vermehrt.

**Warum nicht der Stand „ohne Nachruecker“ erreicht wird** (gemessen, Becken und Pendelfahrzeuge):
- Ohne Nachruecker pendeln 14 Fahrzeuge, das erste trifft nach 19 min ein, Becken bereit nach
  23,7 min. Mit Nachrueckern sind die Fahrzeuge mit 19 und 22 min Anfahrt selbst Nachruecker; das
  erste Pendelfahrzeug trifft nach 22 min ein, Becken bereit nach 27,0 min. Das LF KatS SE (Tank
  1.000 l, ab 25 min) ist deshalb nach 28 min leer, bevor sein Becken Wasser hat.
- Rang-1-Becken bekommen weiter Wasser, sobald kein Rang-0-Becken Platz hat (rund 105.000 l in 6 h).
  Das ist gewollt: Wasser, das die Erstfahrzeuge nicht aufnehmen koennen, bleibt nicht ungenutzt.
- Offene Entscheidung: Sollen wasserfuehrende Fahrzeuge, die fuer den Pendelverkehr gebraucht werden,
  Vorrang vor dem Einsatz als Nachruecker haben? Das ist eine Frage der Fahrzeugzuteilung
  (`js/rollen.js`, `js/suggest.js`), nicht der Wasserverteilung.

Grenze: synthetische Lagen, die Entnahmestellen in 7b sind erfunden, alle Werte des Wassermoduls
sind Annahmen.

## B – Ausbreitungsmodell gegen behave (US Forest Service) – gemessen

Referenz: behave (github.com/firelab/behave, Commit 3ca33d5), die Rechenbibliothek von BehavePlus.
Laut LICENCE.md von Bundesbediensteten erstellt und gemeinfrei (17 U.S.C. § 105). Der Treiber
(`tools/behave-referenz/driver.cpp`) setzt den Wind direkt in Flammenhöhe (DirectMidflame), Wind direkt
hangaufwärts, und liest die Kopfrate in Richtung der stärksten Ausbreitung.

Raster der Eingaben (1.680 Fälle): FM 1, 2, 3, 5, 8, 9, 10; 1-h-Feuchte 3/6/9/12 % (10 h +1, 100 h +2
Punkte); Lebendfeuchte 60/120 %; Wind in Flammenhöhe 0/88/264/440/880 ft/min (0–16 km/h); tan
Hangneigung 0/0,3/0,6; Windbegrenzung aus und an.

**Vor der Korrektur (Stand 0.9.4)**, größte Abweichung der Kopfrate gegen behave:

| FM | behave mit Begrenzung | behave ohne Begrenzung | Reaktionsintensität |
|---|---|---|---|
| 1 | +33,9 % | −52,3 % | −0,1 % |
| 2 | 0,0 % | 0,0 % | −0,2 % |
| 3 | +0,1 % | +0,1 % | +0,2 % |
| 5 | +21,0 % | −3,0 % | −0,2 % |
| 8 | +31,9 % | −26,3 % | +0,1 % |
| 9 | +0,3 % | +0,3 % | +0,2 % |
| 10 | +0,2 % | +0,2 % | +0,1 % |

Alle Abweichungen über 0,5 % (30 Fälle) betreffen Fälle, in denen die Windbegrenzung greift.
Ursache: Die App begrenzte nur den Wind (U ≤ 0,9 · I_R) und addierte den Hang danach. behave
begrenzt den effektiven Wind aus Wind und Hang zusammen (`SurfaceFire::applyWindSpeedLimit`). In
der Voreinstellung ist die Begrenzung bei behave ausgeschaltet (`isWindLimitEnabled_ = false`, „an
option, off by default“).

**Nach der Korrektur (0.9.5)**: In beiden Modi und für alle 7 Modelle liegt die Abweichung bei
höchstens 0,3 %. Die Begrenzung greift in denselben Fällen wie bei behave (Unit-Test). Die Rest-
abweichung ist vermutlich die fehlende Größenklassen-Gewichtung (behave gewichtet die Nettobeladung
mit `sizeSortedFractionOfSurfaceArea`). Geprüft ist das nicht.

Umsetzung im Raster: Mit `"rothermel1972"` ist jede Kante auf R0 · (1 + phi_grenz) begrenzt. Dabei
ist phi_grenz = C · (0,9 · I_R)^B · (β/β_op)^−E. Das gilt nach dem Hangzuschlag, ohne und mit
Geländewind. Mit `"keine"` entfällt die Obergrenze.

**[V] Entscheidung 0.9.5: Voreinstellung `"keine"`** wie behave. Begründung: Referenz und
Vorsichtsprinzip. Eine zu schnelle Prognose ist für die Einsatzplanung der kleinere Fehler.
Die Literaturlage ist nicht abschließend geprüft (Andrews, Cruz, Rothermel 2013,
Int. J. Wildland Fire 22, halten die Begrenzung für zu streng; nur aus Literaturkenntnis, **zu prüfen**).
Rückweg: `PARAMS.rothermel.windLimit = "rothermel1972"`.

Ab welchem 10-m-Wind die alte Grenze greift (Wind-Reduktionsfaktor offen 0,4, Wald 0,2):

| Klasse | FM | 1-h-Feuchte 4 % | 8 % | Mehr bei 40 / 60 km/h (8 %) |
|---|---|---|---|---|
| Grünland, Acker, unbekannt | 1 | 36 km/h | 31 km/h | +64 % / +277 % |
| Gebüsch | 5 | 109 km/h | 42 km/h | 0 % / +65 % |
| Mischwald | 8 | 85 km/h | 70 km/h | 0 % / 0 % |
| Laubwald | 9 | 222 km/h | 183 km/h | 0 % |
| Nadelwald | 10 | 513 km/h | 446 km/h | 0 % |

Absolute Werte FM 1, 6 % Feuchte: 40 km/h → 126 m/min (vorher 90), 50 km/h → 200 m/min (90),
60 km/h → 291 m/min (90). Mit Begrenzung blieb die Rate ab etwa 35 km/h konstant bei 90 m/min.
Ohne Begrenzung entsprechen 60 km/h einer Ausbreitung von 29 % der Windgeschwindigkeit. Das ist
vermutlich eher zu schnell. Deshalb erscheint der Hinweis im Ergebnis.

Grenzen: Geprüft ist nur der Punkt-Kern `rothermel()`. Nicht geprüft sind die Ellipse
(Anderson 1983), die Addition von Wind und Hang je Kante statt vektorieller Kombination
(behave rechnet Wind quer zum Hang vektoriell), die Feuchteherleitung und das Raster. Die
Fixture-Werte gelten nur für die Anderson-Modelle der App.

# Neu in 0.9.6: Festlegungen des Auftraggebers vom 23.12.2026

- **[V] Windbegrenzung: keine.** Die Voreinstellung `"keine"` aus 0.9.5 ist damit bestätigt.
- **[V] „Pendeln zuerst“**: Wasserführende Fahrzeuge, die für den Pendelverkehr nötig sind, werden
  nicht als Nachrücker vergeben, solange das Becken sonst zu spät bereit ist.
- **[V] Wind und Hang vektoriell** kombinieren wie behave (Teil B).
- **[V] Hang bremst nie** (nachgetragen am 24.12.2026): auch nicht bergab oder bei Wind gegen den Hang.

## A – Pendeln zuerst

Umsetzung: `Rollen.mitPendelVorrang` (js/rollen.js), `opts.pendelReserve` und `opts.ohneNachruecker`
in `Suggest.compute`. Auslegung der Festlegung, vom Auftraggeber noch nicht bestätigt:
- „nötig“ = im Wasserplan ohne Nachrücker als Pendel-, Pumpen- oder Verstärkerfahrzeug eingesetzt.
- „nicht als Nachrücker“ gilt auch für Flanke und Reserve, wenn Nachrücker das Fahrzeug dorthin
  verdrängen. Gemessen: Das TLF 3000 (Anfahrt 19 min) stand als Reserve im Bereitstellungsraum.
- „zu spät“ = das erste Becken wäre ohne Freihalten mindestens 1 min später bereit
  (`pendelMinGewinnMin`, [A]).
- [A] Schutzregel: kein Freihalten, wenn die Fehlmenge steigt UND das erste Fahrzeug früher trocken ist.

Messung im Endstand 0.9.6 (`node tools/mess-nachruecker.mjs`, ab 0.9.7 mit strengem Vorrang und deshalb anderen Werten; Lage 7b, 12 Läufe, Werte der zuerst
eingeplanten Fahrzeuge: ungedeckt / erstes trocken / erstes Becken bereit). r = Startradius. „ohne Regel“ =
Zuteilung wie 0.9.5, aber mit der berichtigten Ellipse aus Teil B. Nur Varianten, in denen die Regel
greift (6 von 11, alle mit Gemeindeteil Seelscheid); in den übrigen 5 gibt es keine Nachrücker:

| Variante | ohne Nachrücker | ohne Regel | Pendeln zuerst |
|---|---|---|---|
| r 60 | 81.781 l / 75 / 23,7 min | 161.975 l / 28 / 27,0 min | 170.466 l / 40 / 23,7 min |
| r 100 | 79.731 l / 75 / 23,7 min | 159.313 l / 28 / 27,0 min | 154.392 l / 31 / 23,7 min |
| r 60, ohne Geländewind | 79.028 l / 75 / 23,7 min | 167.200 l / 28 / 27,0 min | 164.514 l / 40 / 23,7 min |
| r 100, ohne Geländewind | 81.700 l / 79 / 23,7 min | 157.286 l / 28 / 27,0 min | 164.470 l / 35 / 23,7 min |
| r 60, Wind 16 km/h | 82.917 l / 75 / 23,7 min | 161.677 l / 28 / 27,0 min | 166.146 l / 31 / 23,7 min |
| r 150, Wind 10 km/h | 84.197 l / 66 / 23,7 min | 182.532 l / 28 / 27,0 min | 157.115 l / 31 / 23,7 min |

**Berichtigt am 24.12.2026 (Fehler im Messskript, nicht in der App):** Das Skript übergab Hydrant und
Saugstelle in einem Feld, das `Water.classifySource` nicht liest. Beide zählten deshalb als „Typ offen“
(800 l/min, ein Fahrzeug gleichzeitig). Die zuerst veröffentlichten Fehlmengen (ohne Nachrücker 126.150 bis
130.700 l, mit Nachrückern 193.104 bis 209.696 l) waren dadurch zu hoch. Die Aussage zur Regel bleibt gleich.
Ein Unit-Test prüft jetzt die Einstufung.

Freigehalten wird jeweils das TLF 3000 Siegburg Ost, in der letzten Variante zusätzlich das TLF 4000
Buisdorf. Vor Teil B griff die Regel in 4 anderen Varianten; in einer davon lief das erste Fahrzeug
9 min früher trocken (57 statt 66 min) bei 3 % weniger Fehlmenge. Das ist also möglich.

**Befund:** Die Regel stellt die frühe Beckenbereitschaft wieder her. Das erste Trockenlaufen kommt 3 bis
12 min später, die Fehlmenge ändert sich um −14 bis +5 %. Der Abstand zum Stand „ohne Nachrücker“
bleibt groß, der größte Teil der Fehlmenge hängt also nicht an diesen Tankfahrzeugen. Ursache: Teil C.

**Nicht reproduzierbar:** Das Messskript von 0.9.4/0.9.5 lag nicht im Repo und ist verloren. Die neu
gebaute Lage 7b liefert andere Werte als die Tabelle in „Neu in 0.9.5“ (mit dem Code vor Teil B 1–6 statt 9 Nachrücker). Die
Tabellen sind deshalb nicht miteinander vergleichbar. Das Skript liegt jetzt in `tools/`.

Grenze: synthetische Lagen, erfundene Entnahmestellen, alle Werte des Wassermoduls sind Annahmen.

## B – Wind und Hang vektoriell, Einheitenfehler in der Ellipse

**Befund (Fehler, behoben):** `lengthToWidth()` erhielt den Wind in mi/h, nutzte aber die
Koeffizienten 0,2566 und 0,1548 für m/s. behave rechnet in mi/h mit 0,1147 und 0,0692
(`FireSize::calculateSurfaceFireLengthToWidthRatio`); das Verhältnis ist 0,447, also der Faktor von mi/h
nach m/s. Der Fehler bestand seit der ersten Version. Der Abgleich in 0.9.5 hat ihn nicht gefunden,
weil er nur die Kopfrate umfasste; die Ellipse war dort als ungeprüft vermerkt.

| Wind in Flammenhöhe | L/B bis 0.9.5 | L/B ab 0.9.6 |
|---|---|---|
| 3 mi/h | 1,91 | 1,30 |
| 5 mi/h | 3,19 | 1,59 |
| 10 mi/h | 8,00 (Obergrenze) | 2,78 |

**Wind und Hang:** φ = |φW · Windrichtung + φS · hangaufwärts|, Kopfrate R0 · (1 + φ) in Richtung der
Summe, effektiver Wind U = (φ / kW)^(1/B), daraus die Ellipse (`FireModel.windHang`). Abgleich mit
behave (Commit 3ca33d5, `tools/behave-referenz/driver-vektor.cpp`): 2.100 Fälle, 7 Modelle, eine
Feuchte (6/7/8 %, lebend 90 %), 5 Windstufen, 4 Hangneigungen, 5 Windrichtungen, mit und ohne
Windbegrenzung. Toleranzen im Test: Kopfrate und L/B 1 %, Rate in beliebiger Richtung 2 %.

**Bewusste Abweichung, [V] Festlegung Auftraggeber 24.12.2026 („Hang bremst nie“):** Die Rate ist in keiner Richtung kleiner als in der Ebene bei gleichem Wind.
behave bremst bergab und bei Wind gegen den Hang. Beibehalten wird damit die bisherige Regel
„bergab keine Verlangsamung“. Wirkung gegenüber reinem behave: 0 bis +11 % Fläche (Tabelle).

Referenzlauf nach 2 h, mit Geländemodell und Geländewind, ein Brennstoff im ganzen Gebiet. Fläche in ha:

| Lage | 0.9.5 | nur Vektor, alte Ellipse | 0.9.6 | reines behave |
|---|---|---|---|---|
| Nadelwald 12 km/h | 2,6 | 2,4 | 3,7 | 3,7 |
| Mischwald 25 km/h | 1,4 | 1,4 | 1,6 | 1,6 |
| Grünland 18 km/h | 252,9 | 254,1 | 595,2 | 553,3 |
| Mischwald 10 km/h | 1,0 | 1,0 | 1,0 | 1,0 |
| Nadelwald 20 km/h | 3,8 | 3,4 | 4,9 | 4,6 |
| Laubwald 30 km/h | 5,6 | 5,7 | 9,1 | 8,2 |

Fast die gesamte Änderung kommt aus der berichtigten Ellipse, nicht aus der Vektorsumme. Die Weite in
Hauptrichtung ändert sich kaum (Laubwald 313 → 288 m, sonst höchstens 1 %).

**Geänderte Tests:** Prüfsumme „Geländewind aus“ neu erzeugt; zwei Vorschlagstests mit weniger Wind
(15 → 10 und 14 → 12 km/h), weil sonst Fahrzeuge zu spät sind bzw. beide Prüfgrenzen dieselbe Linie
ergeben; Toleranz der Konturfläche für 100–200 Zellen von 5 auf 6 % (gemessen −5,1 % bei 163 Zellen).

**Flächen- und Wassertabellen aus früheren Versionen** in dieser Datei und im README sind mit der alten
Ellipse gerechnet und nicht nachgeführt.

Grenzen: Der Abgleich prüft die Umsetzung, nicht die Treffsicherheit. Das Verhalten auf realen
Bränden ist nicht geprüft.

## C – Ursache des Wassermangels mit Nachrückern (gemessen am 24.12.2026, App unverändert)

Messung: `node tools/mess-wassermangel.mjs` (`--alles` für die volle Bilanz; die Läufe a–g rechnen fest mit dem Vorrang bis 0.9.6). Sechs Varianten der Lage 7b mit
Nachrückern, Betrachtung 6 h. Je Lauf wird EIN Einfluss geändert. Angegeben ist die ungedeckte Wassermenge der
fünf zuerst eingeplanten Fahrzeuge (Bedarf rund 494.000 l) als Spanne über die sechs Varianten:

| Lauf | ungedeckt | Aussage |
|---|---|---|
| ohne Nachrücker | 79.000–84.200 l | Vergleichsstand |
| heute, mit Nachrückern | 154.400–170.500 l | 72.900–88.700 l mehr |
| a) Nachrücker an der Linie, aber ohne Verbrauch | 74.400–86.100 l | Mehrbedarf ist die Ursache |
| b) Nachrücker rechnerisch zusätzlich im Pendelverkehr | 147.900–171.600 l | fehlende Tanker sind es nicht |
| c) Entnahmestellen ohne Grenze | 50–2.500 l | Entnahmestellen sind der Engpass |
| d) Nachrücker bekommen aus gemeinsamen Becken nichts | 132.800–148.900 l | Teilursache, 8.200 bis 31.800 l |
| e) keine Tanker zu Becken, an denen nur Nachrücker hängen | 100.700–132.800 l | größere Teilursache, 37.700 bis 56.400 l |
| d + e | 64.200–72.000 l | der Mehrmangel ist weg |
| f) weniger Tanker (Auswahl wie in a) | 163.500–180.700 l | weniger Tanker helfen nicht |
| g) eine zusätzliche Saugstelle, 1,5 km | 112.400–124.700 l | hilft, reicht nicht |
| g) zwei zusätzliche Saugstellen | 55.000–86.500 l | etwa Stand ohne Nachrücker |

**Ursache:** Hydrant und Saugstelle sind in allen Varianten zu 89 bis 102 % belegt und geben in 6 h mit
Nachrückern 357.700 bis 379.500 l ab, ohne 386.500 bis 394.000 l. Die 5 bis 7 Nachrücker verdoppeln den Bedarf
etwa (zusätzlich 488.700 bis 681.600 l) und teilen sich dieselbe Menge. Zwei Wege:
1. **Eigene Becken der Nachrücker** (2 bis 3) erhalten 59.300 bis 80.000 l; davon 23.900 bis 46.700 l, während
   ein Erstfahrzeug zu wenig Wasser hat.
2. **Gemeinsame Becken:** Der Vorrang aus 0.9.5 hält dort nur 5 min Bedarf zurück
   (`vorrangReserveMin`). Was darüber liegt, entnehmen die Nachrücker mit.

Warum Tanker trotz Vorrang zu Nachrücker-Becken fahren (Kopie des Wassermoduls mit Zähler):
- Bei der ersten Anfahrt (27.500 bis 39.900 l): Alle Tanker melden ihr Ziel schon beim Losfahren an. Die
  Becken der Erstfahrzeuge gelten dadurch als voll, bevor der erste Tropfen da ist.
- Im Umlauf (31.500 bis 45.400 l): Das Modell prüft den Platz im Becken beim Losfahren und rechnet nicht mit
  dem Verbrauch bis zur Ankunft.

Den Nutzen haben die Nachrücker nur begrenzt: Ihnen fehlen heute 75 bis 84 % ihres Bedarfs.

**Erprobt in einer Kopie (eingebaut wurde eine verbesserte Fassung, siehe „Neu in 0.9.7“):** Ziel erst bei Ankunft festlegen, Platz mit
Verbrauch bis zur Ankunft rechnen, gemeinsame Becken ganz für die Erstfahrzeuge zurückhalten. Ergebnis:
98.400 bis 108.000 l statt 154.400 bis 170.500 l, erstes Trockenlaufen nach 60 bis 88 statt 31 bis 40 min. Den
Nachrückern fehlen dann 49.700 bis 71.700 l mehr. Die Erprobung hatte zwei Mängel: Der Wechsel des Beckens bei
der Ankunft kostete keine Fahrzeit, und Nachrücker an gemeinsamen Becken bekamen auch bei reichlich Wasser nichts.

**Kennwert „erstes Trockenlaufen“:** Er taugt nicht als Maß für den Mangel. In drei nachgesehenen Varianten (r 60,
r 100, Wind 16 km/h) ist das Trockenlaufen bei Minute 31 eine Lücke beim Anlaufen: Einem LF 20 fehlen rund
440 l, also etwa 1,5 min Wasser. In Lauf a tritt sie auch ohne Verbrauch der Nachrücker auf (28 bis 31 min).

**Nebenbefund, App:** Von Hand auf der Karte gesetzte Entnahmestellen haben keinen Typ und lassen sich auch nicht
einstufen. Das Wassermodul rechnet sie immer mit 800 l/min, einem Fahrzeug gleichzeitig und ohne
Pumpe, auch wenn es eine Saugstelle ist. In 0.9.6 nicht geändert, behoben in 0.9.8.

**Nicht geprüft:** Schlauchleitungen kommen in Lage 7b nicht vor. Dass eine Förderstrecke an ein
Nachrücker-Becken gehen kann (Sortierung nur nach Bedarf), ist aus dem Code abgeleitet und nicht gemessen.

Genauigkeit: Einzelwerte schwanken. Lauf b weicht um −16.500 bis +14.500 l vom Stand heute ab, obwohl er kaum etwas ändert.
Unterschiede unter etwa 15.000 l in einer einzelnen Variante sind nicht belastbar. Synthetische Lagen,
erfundene Entnahmestellen, alle Werte des Wassermoduls sind Annahmen.

# Neu in 0.9.7: Festlegung des Auftraggebers vom 24.12.2026

- **[V] Strenger Vorrang beim Wasser** für die zuerst eingeplanten Fahrzeuge (Antwort „Vorrang einbauen“ auf den
  Befund in 0.9.6, Teil C).

## A – Strenger Vorrang

Umsetzung in `js/water.js` (`trenneNachruecker()` in der Planung, `platz()`, `freiNachr()` und `arrive()` in
`simulate`), Schalter `bedarf.vorrangStreng`. Auslegung, vom Auftraggeber noch nicht einzeln bestätigt:
1. Nachrücker hängen an eigenen Becken, wenn eines innerhalb von `maxAbstandBeckenM` (400 m) liegt. In Lage 7b
   liegen sie 51 bis 186 m entfernt. Die Zahl der Becken bleibt gleich.
2. Tanker legen das Becken der ersten Ladung erst bei der Ankunft fest; Umfahren kostet Fahrzeit.
3. Der freie Platz im Becken wird mit dem Verbrauch der Erstfahrzeuge bis zur Ankunft gerechnet.
4. Am gemeinsamen Becken (nur ohne eigenes in Reichweite) entnehmen Nachrücker nur, was dort und in den Tankern direkt
   davor zusammen über eine volle Beckenfüllung hinausgeht, und nie aus der Reserve (`vorrangReserveMin`).

Punkt 1 und 4 weichen vom Vorschlag ab („gemeinsame Becken ganz für die Erstfahrzeuge“). Grund: Mit voller
Zurückhaltung fehlten Nachrückern an gemeinsamen Becken auch bei unbegrenzter Entnahme fast ihr ganzer Bedarf (5 von 6 Varianten).

Messung (`node tools/mess-wassermangel.mjs`, 6 h, zuerst eingeplante Fahrzeuge: ungedeckt / erstes trocken):

| Variante | ohne Nachrücker | 0.9.6 | 0.9.7 | 0.9.7, zwei weitere Saugstellen |
|---|---|---|---|---|
| r 60 | 81.781 l / 75 min | 170.466 l / 40 min | 94.600 l / 72 min | 472 l |
| r 100 | 79.731 l / 75 min | 154.392 l / 31 min | 105.014 l / 64 min | 0 l |
| r 60, ohne Geländewind | 79.028 l / 75 min | 164.514 l / 40 min | 95.600 l / 73 min | 0 l |
| r 100, ohne Geländewind | 81.700 l / 79 min | 164.470 l / 35 min | 103.702 l / 70 min | 113 l |
| r 60, Wind 16 km/h | 82.917 l / 75 min | 166.146 l / 31 min | 111.300 l / 64 min | 0 l |
| r 150, Wind 10 km/h | 84.197 l / 66 min | 157.115 l / 31 min | 117.133 l / 75 min | 1.257 l |

- Den Nachrückern fehlen 440.700 bis 622.600 l, 48.600 bis 79.400 l mehr als in 0.9.6. Ohne Grenze der Entnahmestellen
  fehlen ihnen höchstens 11.200 l, den Erstfahrzeugen nichts.
- **Rest:** 12.800 bis 32.900 l mehr als ohne Nachrücker. An Nachrücker-Becken gehen weiter 37.800 bis 48.200 l,
  wenn die Becken der Erstfahrzeuge beim Eintreffen eines Tankers voll sind.
- Zusätzlich geprüft: ein bzw. zwei Becken, drei Quellenstärken, 3 bis 16 Tanker (30 Kombinationen). Den
  Erstfahrzeugen fehlt nirgends mehr als in 0.9.6. 16 davon prüft ein Unit-Test.
- **Verworfen:** eine gelockerte Reserve, damit Nachrücker auch an einem Becken mit drei Erstfahrzeugen Wasser
  bekommen. Bei einem Hydranten mit 800 l/min und 16 Tankern fehlten den Erstfahrzeugen 135.800 statt 117.000 l.

**Bekannte Grenze (seit 0.9.5):** Ab drei Erstfahrzeugen an einem Becken bekommen Nachrücker dort auch bei reichlich
Wasser nichts, weil die Reserve (5 min × 900 l/min) fast das ganze Becken umfasst. Das kommt nur vor, wenn kein eigenes
Becken in Reichweite ist; der Reiter „Wasser“ warnt dann.

## B – Fehler „erstes Leerlaufen“

Beim Umbau auf Ränge (0.9.5) wurde `needB` nach Rang statt nach Becken gegliedert, die Abfrage für
`firstEmptyMin` aber nicht angepasst. Bei zwei oder mehr Becken blieb der Wert immer leer. Betroffen waren Anzeige, Warnung
`becken_leer`, Protokoll und Export, nicht die Mengen. Behoben, mit Unit-Test.

Grenze wie bisher: synthetische Lagen, erfundene Entnahmestellen, alle Werte des Wassermoduls sind Annahmen.

# Neu in 0.9.8: Art von Hand gesetzter Entnahmestellen

- **[V] Auswahl der Art** beim Setzen (Antwort „Typauswahl einbauen“ vom 24.12.2026 auf den Nebenbefund in 0.9.6, Teil C).

Umsetzung: `Water.MANUELL_TYPEN` und `Water.manuelleArt()` in `js/water.js`, Dialog `waterArtDialog()` in `js/app.js`.
Die Einstufung selbst (`classifySource`) ist unverändert; Handpunkte nutzen jetzt dieselben Regeln wie OSM-Punkte.

| Auswahl | rechnet als | Angabe | ohne Angabe |
|---|---|---|---|
| Hydrant | Hydrant, ohne Pumpe | l/min | 800 l/min `[A]` |
| Saugstelle, Fluss | offenes Gewässer, mit Fahrzeugpumpe, ausreichend | – | – |
| Bach | offenes Gewässer, mit Fahrzeugpumpe, unsicher (nachrangig) | – | – |
| See oder Teich | offenes Gewässer, mit Fahrzeugpumpe, unsicher (Größe unbekannt) | – | – |
| Löschwasserteich, Löschwasserbehälter | Behälter, mit Fahrzeugpumpe | m³ | 100 m³ `[A]` |
| Unbekannt oder keine Wahl | wie Hydrant, Warnung im Reiter „Wasser“ | – | 800 l/min `[A]` |

Auslegung, vom Auftraggeber noch nicht einzeln bestätigt:
1. Keine Vorauswahl. Die App rät die Art nicht.
2. Bach und See gelten als unsicher, auch wenn der Punkt als verifiziert markiert ist. Der Dialog weist darauf hin, dass
   „Saugstelle“ zu wählen ist, wenn sicher genug Wasser da ist.
3. Eingabegrenzen 50 bis 10.000 l/min und 1 bis 100.000 m³ fangen Tippfehler ab `[A]`. Sie sind keine fachlichen Grenzwerte.
4. Nur ganze Zahlen: „1.200“ liest das Zahlenfeld des Browsers als 1,2.

Messung (Lage 7b mit einem Hydranten und einer Saugstelle, beide als Handpunkt, sechs Varianten wie in 0.9.7, 6 h,
ungedeckter Bedarf der zuerst eingeplanten Fahrzeuge):

| Variante | ohne Art | Art gewählt |
|---|---|---|
| r 60 | 153.200 l | 94.600 l |
| r 100 | 167.900 l | 105.014 l |
| r 60, ohne Geländewind | 158.481 l | 95.600 l |
| r 100, ohne Geländewind | 167.694 l | 103.702 l |
| r 60, Wind 16 km/h | 163.700 l | 111.300 l |
| r 150, Wind 10 km/h | 175.600 l | 117.133 l |

Ohne Art hat die App den Mangel in dieser Lage also um 52.400 bis 64.000 l zu hoch angegeben. Umgekehrt kann es auch zu
günstig sein: Ein kleiner Behälter ohne Art rechnet wie ein Hydrant mit unbegrenztem Vorrat.

Grenze wie bisher: synthetische Lagen, erfundene Entnahmestellen, alle Werte des Wassermoduls sind Annahmen.

# Neu in 0.9.9: Automatische Neuberechnung nach Änderung an Entnahmestellen

- **[V] Automatisch neu rechnen** (Antwort vom 24.12.2026 auf die Frage, was nach einer neuen oder geänderten
  Entnahmestelle mit den Fahrzeugvorschlägen passieren soll).

Umsetzung: `waterChanged()` in `js/app.js` ruft `computeSuggestions(true, anlass)` auf, denselben Weg wie der Knopf
„Vorschläge neu berechnen“. Der e2e-Test vergleicht beide Ergebnisse (gleiche Fahrzeuge, Aufgaben, Standorte, Linien).

Auslegung, vom Auftraggeber noch nicht einzeln bestätigt:
1. Als Änderung zählen auch Löschen und Verifizieren. Verifizieren ändert die Texte der Vorschläge, nicht die Rechnung.
2. Beim Setzen wird erst nach dem Dialog zur Art gerechnet, damit sich die Fahrzeuge nicht zweimal verschieben.
3. Neu geladene OSM-Daten zählen nicht dazu. Sie ändern auch Brennstoff und Barrieren und brauchen eine neue Prognose.
4. Von Hand gesetzte Pufferbecken werden zurückgesetzt, weil sie zur alten Fahrzeugverteilung gehören. Das galt schon vorher.

Rechenzeit (Chromium, kleine Testlage, Laborrechner): 0,3 s, mit vierfach gebremster CPU 1,4 bis 1,5 s. In dieser Zeit reagiert die
Oberfläche nicht; die Meldung „Vorschläge werden neu berechnet …“ steht vorher auf der Karte. Auf echten Geräten nicht gemessen.

# Neu in 0.9.10: Handy-Ansicht

- **[V] Windfeld und Legende starten auf dem Handy eingeklappt** (Antwort „Auf Handy einklappen“ vom 24.12.2026).

„Handy“ heißt: Fenster höchstens 520 px breit oder höchstens 520 px hoch `[A]`. 520 px ist die vorhandene Grenze der
Stilregeln für schmale Geräte; die Höhe erfasst das Querformat. Umsetzung: `KLEINER_SCHIRM` in `js/app.js`, Layout in
`css/interaktion.css`. Ein gespeicherter Zustand (`wb_wind_open`, `wb_legend_open`) geht vor.

Messung in Chromium, Startansicht ohne Lage, Raster 6 px: Anteil der Kartenfläche, der nicht unter Bedienelementen liegt,
und Bedienelemente, deren Mitte verdeckt ist (0.9.10 mit gesetztem manuellem Wind):

| Fenster | Karte | frei 0.9.9 | frei 0.9.10 | verdeckt 0.9.9 (Zahl) | verdeckt 0.9.10 |
|---|---|---|---|---|---|
| 390 × 780 | 390 × 499 | 17 % | 48 % | 6 | 0 |
| 360 × 640 | 360 × 410 | 10 % | 33 % | 6 | 0 |
| 844 × 390 | 844 × 226 | 28 % | 35 % | 3 | 0 |
| 667 × 375 | 667 × 218 | 20 % | 22 % | 3 | 0 |
| 932 × 430 | 492 × 334 | 22 % | 33 % | 5 | 0 |

- Im Querformat bleibt die Karte klein. Den meisten Platz nehmen Warnleiste (Pflichtanzeige) und Werkzeugknöpfe ein; diese
  lassen sich über „Werkzeuge“ einklappen.
- **Tablet in 0.9.10 nicht geändert (behoben in 0.9.11):** Bei 820 × 1180 verdeckt das ausgeklappte Windfeld beim Start die Knöpfe „Werkzeuge“ und
  „Entnahmestelle setzen“, bei 1180 × 820 „Brandfläche zeichnen“ und „Entnahmestelle setzen“.
- Nicht auf echten Geräten geprüft. Eingeblendete Browserleisten verkleinern die Karte weiter.

# Neu in 0.9.11: Windfeld auf dem Tablet

- **[V] Das Windfeld startet auf dem Tablet eingeklappt** (Antwort „Auf Tablet einklappen“ vom 24.12.2026). Die Legende bleibt
  offen, sie verdeckt dort keinen Knopf.

„Tablet“ heißt: Finger als Hauptzeiger (`pointer: coarse`) oder Fenster bis 1200 px Breite `[A]`. Die Breite kommt dazu, weil ein
Windows-Tablet mit Maus oder Dock keinen Finger meldet. Folge: Auch schmale Fenster am PC starten eingeklappt. Umsetzung:
`WIND_ZU` in `js/app.js`.

Messung in Chromium, Startansicht mit manuellem Wind, Legende offen, Raster 8 px:

| Fenster | frei, Windfeld offen | frei, eingeklappt | verdeckt, offen (0.9.10) | verdeckt, eingeklappt |
|---|---|---|---|---|
| 768 × 1024 | 46 % | 50 % | Werkzeuge, Entnahmestelle, Klappknopf | nichts |
| 800 × 1280 | 54 % | 62 % | Werkzeuge, Entnahmestelle | nichts |
| 820 × 1180 | 53 % | 60 % | Werkzeuge, Entnahmestelle | nichts |
| 1024 × 768 | 39 % | 47 % | Brandfläche zeichnen, Fläche löschen | nichts |
| 1024 × 1366 | 63 % | 71 % | Werkzeuge, Auf Lage zoomen | nichts |
| 1180 × 820 | 53 % | 60 % | Brandfläche zeichnen, Entnahmestelle | nichts |
| 1280 × 800 | 56 % | 64 % | Zündpunkt + Radius | nichts |
| 1366 × 1024 | 66 % | 75 % | nichts | nichts |

- **PC mit Maus, 1280 × 800:** Startet wie bisher offen. Mit manuellem Wind verdeckt das Feld dort „Zündpunkt + Radius“. Bei
  1440 × 900 und 1920 × 1080 ist nichts verdeckt. (Richtigstellung vom 25.12.2026: Gemessen war nur die Mitte der Knöpfe und
  ohne den Randhinweis. Mit ihm waren auch dort Knöpfe verdeckt. Behoben in 0.9.16.)
- Nicht auf echten Geräten geprüft.

# Neu in 0.9.12: Fluchtwege gegen das Feuer, Ausdruck

Auftrag vom 24.12.2026: Antwort „Ja“ auf die Frage, ob zuerst Fluchtwege und Ausdruck korrigiert werden sollen. Zu den
Einzelheiten gibt es keine Festlegung, **alle Werte dieses Abschnitts sind Annahmen `[A]`** und mit der Feuerwehr zu klären.

## Fluchtwege

**Befund bis 0.9.11.** Der schnellste Weg galt ungeprüft; verglichen wurde nur die Ankunft der Front am Standort. Ohne OSM-Daten
ist die abgebrannte Fläche das einzige Ziel. Die App führte deshalb jeden Standort vor der Front quer durch das Feuer dorthin und
meldete „ok“.

| Regel | Wert | Status |
|---|---|---|
| Sperrung | Eine Zelle ist gesperrt, sobald die „möglich“-Front sie oder eine ihrer acht Nachbarzellen erreicht (25 m) | `[A]` |
| Dauer | Gesperrt bleibt gesperrt bis zum Ende der Prognose, auch wenn die Fläche inzwischen abgebrannt wäre | `[A]`, vorsichtig |
| Puffer unterwegs | Jede Zelle ist 15 min vor ihrer Sperrung passiert (`bufferMin`, derselbe Wert wie am Standort) | `[A]` |
| Ziel | Der Kernbereich der Rückzugsfläche ist ausgenommen, dort deckt der Soll-Radius das Feuer am Rand ab | `[A]` |
| Haltezeit | Gesucht wird der schnellste Weg, der bis 120 min nach der Einsatzbereitschaft offen bleibt (`routeHoldMin`) | `[A]` |
| Umweg | Nur wenn er den spätesten Aufbruch um mehr hinausschiebt, als er länger dauert. Ist der schnellste Weg selbst knapp, zählt jede Minute | `[A]` |
| Bereitschaft | Spätester Aufbruch vor der Einsatzbereitschaft = kritisch, weniger als 10 min danach = knapp | `[A]` |
| Fahrzeug eingeschlossen | Kein offener Fahrzeugweg, aber ein Fußweg = kritisch, der Fußweg wird genannt | `[A]` |
| Nur Fußweg in den Daten | Enthalten die OSM-Daten keinen Fahrweg zu einer Fläche, zählt der Fußweg. Seit 0.9.14 ist der Standort dann mindestens „knapp“ (bis 0.9.13 „ok“, wenn die Zeit reichte) | `[V]` 24.12.2026 |

Warum die Nachbarzellen zählen: Befestigte Straßen brennen im Modell nicht und haben deshalb **nie** eine eigene Ankunftszeit.
Eine Straße durch brennenden Wald hätte sonst immer als frei gegolten.

Einsatzbereitschaft: dieselbe Regel wie bei den Vorschlägen (`Dispatch.readiness`, eigene Löschzüge 25/40 min nach Vorgabe). Ist
die Anfahrt unbekannt, gilt der pauschale Ersatzwert (30 min + Aufbau).

**Messung** in Chromium mit synthetischen Lagen, gleiche Standorte. „Durch Feuer“ heißt: Mindestens eine Zelle des Wegs brennt,
wenn man zum spätesten angezeigten Zeitpunkt aufbricht.

| Lage | Standorte | Wege „ok/knapp“ bis 0.9.11 | davon durch Feuer | Wege ab 0.9.12 | davon durch Feuer | Status ab 0.9.12 |
|---|---|---|---|---|---|---|
| Wegenetz am Hang, Beispielwetter | 20 | 20 | 10 | 20 | 0 | 19 ok, 1 knapp |
| Park-/Sportplatz, Teich, Beispielwetter | 20 | 19 | 8 | 19 | 0 | 20 ok |
| dieselbe Lage, Wind aus 300° | 22 | 21 | 14 | 21 | 0 | 22 ok |
| ohne OSM-Daten | 19 | 19 | 19 | 0 | – | 19 kritisch |

Die Zahlen hängen von der Uhrzeit des Beispielwetters ab. Rechenzeit der Rückzugsprüfung bisher 49 bis 404 ms, jetzt 49 bis
522 ms (Laborrechner).

**Gegenprobe:** 400 Zufallslagen mit zufälligen Fronten, Straßen und Zielflächen gegen eine unabhängige Suche: 427 Wege, davon 190
Umwege, keiner durch Feuer; 92-mal „gesperrt“ gemeldet, kein einziges Mal zu Unrecht. 120 dieser Lagen laufen als Unit-Test mit.

**Hover-Fenster:** Bis 0.9.11 schnitt das Fenster lange Texte ohne Hinweis ab. Lage ohne OSM-Daten, je 21 Fenster: am PC 1, am Handy
hochkant 1, quer 7. Weil dort jetzt jedes Fahrzeug warnt, wären es 1, 3 und 21 geworden, in 3 davon hätte die Warnung selbst gefehlt.
Deshalb steht sie jetzt oben, und zu lange Texte werden mit Hinweis gekürzt (PC 0, hochkant 1, quer 12).

**Grenzen:** Rauch, Hitze und Sicht fehlen weiter. Die Prüfung ist so gut wie die Prognose: Dreht der Wind, stimmt auch der Weg nicht
mehr. Nach jeder Änderung neu rechnen.

**In 0.9.13 behoben – Standorte auf befestigten Straßen** (Stand 0.9.12, siehe „Neu in 0.9.13“): Die Standortregel der *Vorschläge* (`Suggest.safeCell`,
`Suggest.checkPosition`) sieht nur die eigene Zelle. Auf befestigten Straßen ist sie deshalb immer erfüllt. In Testlagen mit Brand
150 bis 500 m neben einer Straße galten bis zu 37 von 166 Straßenzellen als sicher, obwohl es daneben ab 63 min brennt (gefordert
100 min). 4 Fahrzeuge schlug die App dort an Stellen vor, an denen es daneben mehr als 5 min zu früh brennt. Die Rückzugsprüfung
meldet alle 4 als kritisch.

## Ausdruck

**Befund bis 0.9.11.** Die App ist am Bildschirm so hoch wie das Fenster und rollt innen. Dieselben Regeln galten auf Papier, deshalb
wurde nur der sichtbare Teil gedruckt: eine Seite. Die Legende war ausgeblendet, Hintergrundfarben ließ der Browser weg; weiße Schrift
stand auf Weiß.

| Entscheidung | Wert | Status |
|---|---|---|
| Kartenausschnitt | wie am Bildschirm eingestellt; die App verschiebt ihn nicht (Festlegung vom 29.11.2026) | `[V]` |
| Größe der Karte | höchstens 700 × 590 px auf A4 hoch, damit die Legende mit auf Blatt 1 passt | `[A]` |
| Beschriftung in der Karte | höchstens auf 80 % verkleinert, auf großen Bildschirmen wird sie dafür vor dem Druck vergrößert | `[A]` |
| Zeiten der Einsatzübersicht | Uhrzeit ab Prognosebeginn, in Klammern die Dauer | `[A]` |
| Lange Fahrzeuglisten | ab 13 Einträgen nur die Anzahl, Namen in der App | `[A]` |
| Nicht gedruckt | nicht eingeplante Fahrzeuge, Wachenkoordinaten, Einzelwerte der Wettervorgeschichte, Einzeltabelle der Fluchtwege, Quellenkapitel; ungekürzt rund 80 Seiten | `[A]` |

Gemessen in Chromium, Lage mit 20 Fahrzeugen und 8 Becken: 17 Seiten, unabhängig vom Gerät (390, 820, 1180, 1280, 1920 und 2560 px
Breite, Tag und Nacht), PDF in 0,6 bis 1,7 s. Ohne Prognose 5 Seiten.

- **Nicht auf einem echten Drucker und nur in Chromium geprüft.** Fußzeile und Seitenzahl brauchen Randfelder (`@page`). Kann ein
  Browser das nicht, steht „TESTVERSION“ an jeder Überschrift, Druckzeit und Datenalter auf Blatt 1; Seitenzahlen fehlen dann.
- Fehlende Kartenkacheln werden nicht nachgeladen. Gedruckt wird, was am Bildschirm steht.

# Neu in 0.9.13: Standorte neben dem Feuer, Nachprüfung nach neuer Prognose

Auftrag vom 24.12.2026: Antwort „Ja“ auf die Frage, ob als Nächstes die Fahrzeugstandorte auf Straßen korrigiert werden sollen.
Zu den Einzelheiten gibt es keine Festlegung, **die Werte sind Annahmen `[A]`**.

## Feuer in der Nachbarzelle

| Entscheidung | Wert | Status |
|---|---|---|
| Umkreis | Feuer in der eigenen oder einer der acht Nachbarzellen (25 m) zählt als Feuer am Standort, wie bei Fluchtwegen | `[A]` |
| Zeitpuffer | unverändert: Front frühestens 60 min nach der Bereitschaft (`vehicleSafetyMin`), kein einzelner Lauf davor | `[A]` |
| Gilt für | Fahrzeugvorschläge, Bereitstellungsraum, Ankunftszeit an Linien, gezogene Fahrzeuge, Becken | `[A]` |

Die Regel steht nur noch an einer Stelle (`Grid.nearMin`).

**Gemessen:** 32 synthetische Lagen (8 Windrichtungen, Brand 150/300/500/800 m neben einer befestigten Straße), 0.9.12 gegen
0.9.13 auf denselben Prognosen.

| | 0.9.12 | 0.9.13 |
|---|---|---|
| Fahrzeuge mit Aufgabe / davon an Riegeln | 179 / 134 | 175 / 130 |
| Feuer nebenan zu früh | 8 (7 auf Straßen), bis 35 min | 0 |
| Bereitstellungsraum zu früh gefährdet | 8 von 32 | 0 von 32 |
| Linien | 25 | 25 |
| Hinweise „kein sicherer Standort“ | 34 | 43 |
| Abstand Fahrzeug zur Linie im Mittel | 0 m | 2 m |

93 Standorte oder Aufgaben haben sich geändert. Rechenzeit je Lage 148 ms gegen 162 ms (Laborrechner).

**Richtigstellung vom 24.12.2026:** Hier standen die doppelten Zahlen aus 64 Lagen. Zwei Datensätze mit gleichem Straßennetz
liefern dieselben Vorschläge, jede Lage war doppelt gezählt. An den Verhältnissen ändert sich nichts.

## Nachprüfung behaltener Elemente

**Befund bis 0.9.12**, im Browser nachgestellt (Wind 225°/18 km/h, dann 300°/35 km/h): Ein von Hand gesetztes HLF 20 zeigte weiter
„Sicherheitsannahmen erfüllt“, obwohl es daneben nach 69 min brannte (gefordert 95 min). Ein gesperrtes Fahrzeug hatte keine
Prüfung (79 statt 102 min). Eine gesperrte Linie nannte 126 statt 111 min bis zur Front. Die Rückzugswarnung war schon richtig.

| Entscheidung | Wert | Status |
|---|---|---|
| Wann geprüft wird | nach jeder Rechnung, nach Rückgängig/Wiederherstellen und nach dem Löschen der Fläche | `[A]` |
| Folge für Fahrzeuge | nur Warnung, der Standort bleibt | `[A]` |
| Folge für gesperrte Linien | Warnung, Linie bleibt, bekommt aber keine Fahrzeuge zugeteilt | `[A]` |

## Offen, mit der Feuerwehr zu klären

- **Zwei verschiedene Vorläufe:** Eine Linie braucht 30 min zwischen Bereitschaft und Front (Festlegung vom 29.11.2026), ein
  Fahrzeugstandort 60 min (Annahme). Eine Linie kann deshalb gültig sein, ohne dass direkt an ihr ein Fahrzeug stehen darf. Bis
  0.9.12 hat der Fehler das an Straßen verdeckt. Größter Verlust in den Testlagen: 8 → 5 Fahrzeuge.
- **„Entsperren“** eines von Hand gesetzten Fahrzeugs gibt es für „Vorschläge neu berechnen“ nicht frei; dafür muss man es
  entfernen. Verhalten seit 0.8.0, nicht geändert.
- Nur mit synthetischen Lagen und nur in Chromium geprüft.

# Neu in 0.9.14: Nur ein Fußweg gilt als „knapp“

Festlegung des Auftraggebers vom 24.12.2026, Antwort „Ja, knapp“ auf die Frage, ob ein Standort, von dem nur ein Fußweg zur
Rückzugsfläche führt, als „knapp“ gelten soll.

| Entscheidung | Wert | Status |
|---|---|---|
| Kein befahrbarer Weg, Fußweg vorhanden | mindestens „knapp“, unabhängig von der Zeit | `[V]` |
| Zeit reicht auch zu Fuß nicht, oder der Fahrweg ist durch Feuer gesperrt | weiter „kritisch“ | `[A]`, wie bisher |
| Front erreicht den Standort im Prognosezeitraum nicht | ebenfalls „knapp“ | `[A]`, aus dem Wortlaut |
| Fahrzeug steht schon in der Rückzugsfläche | „ok“, es braucht keinen Weg | `[A]` |

**Gemessen:** 16 synthetische Lagen (8 Windrichtungen, 2 Brandorte), 280 Standorte: 126 wechseln von „ok“ auf „knapp“, 154
bleiben „ok“. Der Anteil hängt vom Wegenetz ab. Auf der echten Karte haben nur 5 von 5.482 Standorten bloß einen Fußweg (Messung
unter „Neu in 0.9.15“).

**Richtigstellung vom 24.12.2026:** Hier standen 32 Lagen, 560 Standorte und 252 Wechsel. Die beiden Datensätze liefern aber
dieselben Vorschläge, jede Lage war doppelt gezählt.

# Neu in 0.9.15: Standorte bevorzugt mit offenem Fahrweg

Festlegung des Auftraggebers vom 24.12.2026, Antwort „Ja, Fahrweg bevorzugen“ auf die Frage, ob Bereitstellungsraum und Standorte
bevorzugt dort vorgeschlagen werden sollen, wo es einen Fahrweg zur Rückzugsfläche gibt.

**Befund bis 0.9.14.** Der Fahrweg spielte bei der Standortwahl keine Rolle, die App warnte hinterher. Auf der echten Karte lag das
selten an einem fehlenden Weg: Von 79 Standorten mit Warnung hatten 5 nur einen Fußweg, bei 74 konnte das Feuer den Fahrweg zu früh
abschneiden. „Bevorzugen“ heißt deshalb: Der Fahrweg muss **offen bleiben**, nicht nur vorhanden sein.

| Regel | Wert | Status |
|---|---|---|
| Vorrang | Plätze mit offenem Fahrweg gehen vor, erst danach zählen Nähe, Zeit bis zum Feuer und Straßenart wie bisher | `[V]` |
| Kein Zwang | Gibt es im Suchradius keinen solchen Platz, bleibt der sonst gewählte, mit Warnung. Kein Fahrzeug verliert seine Aufgabe | `[A]`, aus „bevorzugt“ |
| Sicherheitsregeln und Suchradius | unverändert (500 m am Riegel und an der Flanke, 300 m Objektschutz, 200 bis 400 m Wasser, 3 km Bereitstellungsraum) | wie bisher |
| „Offen“ | Der späteste Aufbruch liegt mindestens 10 min nach der Einsatzbereitschaft (`warnReserveMin`). Dieselbe Rechnung wie in der Rückzugsprüfung, 2 min Reaktion und 15 min Puffer sind abgezogen | `[A]` |
| Rangfolge | offen, dann knapp, dann „kein Fahrweg“ und „vom Feuer gesperrt“ gleichauf: In beiden Fällen kommt das Fahrzeug nicht weg | `[A]` |
| Bereitstellungsraum | Maßgeblich ist das Fahrzeug, das zuletzt eintrifft | `[A]` |
| Schlauchhinweis | wenn ein versetztes Riegelfahrzeug mehr als 300 m (`hoseMaxM`) von seinem Linienabschnitt entfernt steht | `[A]` |
| „Fläche verwerfen“ und „aufnehmen“ | berechnet die Vorschläge neu, analog zur Festlegung „Automatisch neu rechnen“ für Entnahmestellen | `[A]` |
| Riegellinien | werden nicht nach dem Fahrweg ausgesucht | nicht beauftragt |

**Messung auf der echten Karte:** 240 Lagen im Raum Neunkirchen-Seelscheid (zufälliger Brandort am nächsten Wald, 8 Windrichtungen, 10/18/30 km/h),
je 24 Läufe, gleiche Prognose für beide Versionen, dieselbe Rückzugsprüfung.

| | 0.9.14 | 0.9.15 |
|---|---|---|
| Standorte | 5.482 | 5.482 |
| davon „kritisch“ | 56 | **2** |
| davon „knapp“, weil die Zeit kaum reicht | 18 | 12 |
| davon „knapp“, weil nur ein Fußweg | 5 | **0** |
| Fahrzeuge mit Aufgabe | 4.013 | 4.013 |
| Riegellinien | 577 | 577 |
| Riegelfahrzeuge über 300 m vom eigenen Linienabschnitt | 39 | 63 |

- Betroffen sind 24 der 240 Lagen. In 2 davon wandert der Bereitstellungsraum (202 und 500 m).
- 57 Einsatzfahrzeuge werden versetzt: Median 292 m, 90 % bis 474 m, höchstens 605 m.
- Künstliche Lagen mit dünnem Wegenetz (64 Lagen, je zwei mit gleichem Straßennetz, aber anderen Rückzugsflächen; 1.164 Standorte):
  „ok“ 628 → 758. Das kommt fast nur vom Bereitstellungsraum, er wandert dort 0,6 bis 1,4 km.
- Rechenzeit für Vorschläge und Rückzugsprüfung unverändert (Median 287 → 283 ms, Laborrechner), weil beide dasselbe Wegenetz
  nutzen.

**Gegenprobe:** Die Vorhersage je Rasterzelle stimmt bei allen 5.482 Standorten mit der anschließenden Rückzugsprüfung überein. Ein
Unit-Test vergleicht beides zusätzlich für jede dritte befahrbare Zelle in fünf Lagen, auch dicht an den Grenzwerten.

**Grenzen**

- Die Kartendaten der Messung stammen aus Overture Maps (Stand 16.12.2026, Quelle OpenStreetMap), nicht aus der Abfrage der App. Es
  fehlen darin die Wegequalität (`tracktype`, alle Waldwege gelten als befahrbar) und einzelne Gebäude. Das Wetter ist konstant.
- Ein als offen gemeldeter Weg ist nicht vor Ort geprüft. Schranken, Tragfähigkeit, Breite und Wendemöglichkeit kennt die App nicht.
- Der Vorrang ist streng: Auch 400 m Versatz werden in Kauf genommen, wenn näher kein Fahrweg offen bleibt. Ob das taktisch passt,
  muss die Feuerwehr entscheiden.

# Neu in 0.9.16: Bedienelemente der Karte überdecken sich nicht mehr

Auftrag vom 25.12.2026, Antwort „Knöpfe freilegen“.

**Ursachen bis 0.9.15** (gemessen):

1. Der Randhinweis „Die Lage setzt sich außerhalb des Kartenausschnitts fort“ lag oben in der Mitte und damit fast immer auf Knöpfen.
2. Das Windfeld war fest „Fensterhöhe minus 290 px“ hoch. Wie viele Zeilen die Werkzeugleiste hat und dass die Kopfzeile nach der
   Prognose wächst, ging nicht ein.
3. Der Ebenenschalter lag am PC auf dem letzten Knopf der ersten Zeile.
4. Die Anleitung zum Zeichnen lag unter Zoom, Maßstab und Windfeld.
5. Die Quellenangabe wird mit weiteren Ebenen bis zu sechs Zeilen hoch und lag auf Zoom und Legende.

| Regel | Wert | Status |
|---|---|---|
| Werkzeugknöpfe sind frei | Windfeld, Legende und Hinweise enden unter der Leiste, die Höhe wird gemessen (`kartenPlatz()` in `js/app.js`) | `[V]` |
| Windfeld am PC | bleibt beim Start offen, wird kürzer und rollt in sich, mindestens 100 px | `[A]`, vorher angekündigt |
| Randhinweis und offenes Windfeld | Das Windfeld ändert seine Höhe nicht, wenn der Hinweis beim Verschieben kommt und geht. Sonst wandern die Regler unter dem Finger | `[A]` |
| „Kleine Karte“ | Handy (höchstens 520 px breit oder hoch) oder Karte schmaler als 560 px, etwa ein halbes Fenster am PC | `[A]` |
| Knöpfe bei der Eingabe | Auf der kleinen Karte sind beim Zeichnen, beim Zündpunkt und bei der Entnahmestelle nur die dafür nötigen Knöpfe zu sehen | `[A]` |
| Knopfhöhe im Querformat | 44 statt 48 px, Schrift 13 statt 14 px. Dafür meist zwei statt drei Zeilen | `[A]` |
| Quellenangabe | vollständig, auf der kleinen Karte in 11 px Schrift | `[A]` |
| Zu wenig Platz für alles | Die Werkzeugleiste liegt vor dem eingeklappten Windfeld. Leiste einklappen gibt es frei | `[A]` |
| „manuell überschrieben“ | ist immer ganz zu sehen. Bei manuellem Wind liegt das eingeklappte Windfeld deshalb vor der Leiste | Sicherheitsvorgabe, Umsetzung `[A]` |
| Fortschritt der Neuberechnung | eigenes Kästchen neben dem Windfeld, auf dem Handy quer links davon, nicht höher als das flachste Feld | `[A]` |
| Kurztext im eingeklappten Feld | ohne „(manuell)“, das sagt die rote Marke daneben. Sonst wüchse das Feld beim Drehen um eine Zeile | `[A]` |

**Messung** in Chromium: 56 Fenstergrößen (29 PC, 12 Tablet, 15 Handy hoch und quer), 55 Punkte je Bedienelement, auch die
Hinweistexte. „Betroffen“ heißt: Mindestens ein Element ist nicht vollständig frei.

| Zustand | betroffen 0.9.15 | betroffen 0.9.16 |
|---|---|---|
| Start | 41 | 2 |
| nach der Prognose, mit Randhinweis | 55 | 2 |
| beim Zeichnen | 56 | 2 |
| Werkzeugleiste eingeklappt | 55 | 2 |
| Ebene „Rettungspunkte“ an | 55 | 4 |
| Windfeld und Legende von Hand geöffnet | 55 | 17 |
| Wind von Hand gedreht, Windfeld wie beim Start | 56 | 4 |
| dasselbe, während die Neuberechnung läuft | 56 | 9 |

Beispiele nach der Prognose, freier Anteil des am stärksten verdeckten Knopfs, Höhe des Windfelds und Höhe der Leiste beim Zeichnen:

| Fenster | 0.9.15 | 0.9.16 | Windfeld | Leiste beim Zeichnen |
|---|---|---|---|---|
| PC 1280 × 720 | Werkzeuge 0 % | 100 % | 430 → 382 px | 172 → 172 px |
| PC 1366 × 768 | Werkzeuge 0 % | 100 % | 478 → 430 px | 172 → 172 px |
| PC 1920 × 950 | Brandfläche zeichnen 0 % | 100 % | 609 → 609 px | 112 → 112 px |
| Tablet 1024 × 768 | Zündpunkt + Radius 0 % | 100 % | 252 → 252 px | 232 → 232 px |
| Handy 390 × 780 | Zündpunkt + Radius 36 % | 100 % | 110 → 110 px | 268 → 173 px |
| Handy 667 × 375 | Zündpunkt + Radius 0 % | 100 % | 90 → 78 px | 214 → 94 px |

**Grenzen**

- **iPhone SE (320 × 568, auch über „Anzeigezoom“) und quer 568 × 320:** Für alles zugleich reicht der Platz nicht. Die
  Werkzeugknöpfe sind frei, der Klappknopf des Windfelds ist teilweise verdeckt, bis man die Leiste einklappt. Quer liegt dann der
  Randhinweis auf dem Zoomknopf „+“.
- **Rettungspunkte auf dem Handy:** Bei 360 × 640 und 800 × 336 verdeckt die Leiste 11 bis 20 % vom Klappknopf des Windfelds.
- **Manueller Wind in sehr kleinen Fenstern** (320 × 568, 568 × 320, PC 880 × 560): Das Windfeld verdeckt rund ein Drittel eines
  Werkzeugknopfs. Die Marke „manuell überschrieben“ hat Vorrang.
- **Während der Neuberechnung** (am PC rund 1 s, auf Handys nicht gemessen) liegt das Fortschrittskästchen in schmalen Fenstern zum Teil
  auf der Legende, bei 915 × 412 auf den Zoomknöpfen. Die Marke und „Abbrechen“ sind in allen 56 Größen frei.
- **Von Hand geöffnetes Windfeld auf dem Handy** liegt weiter auf einem Teil der Werkzeugknöpfe. Suchfeld,
  „Werkzeuge“ und der Klappknopf des Windfelds sind frei.
- **1400 × 780:** Beim Zeichnen braucht die Leiste eine Zeile mehr (172 statt 112 px), weil der Ebenenschalter Platz bekommt.
- Nachgestellte Fenstergrößen, keine echten Geräte und kein anderer Browser. Eingeblendete Browserleisten verkleinern die Karte weiter.
