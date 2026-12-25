/*
 * UI-Steuerung: Karte, Zeichnen, Wetter, OSM, Prognose, Vorschläge, Protokoll.
 * Fachlogik liegt in model.js / suggest.js (UI-unabhängig).
 */
(function () {
  "use strict";
  const P = window.PARAMS;
  const CFG = window.APP_CONFIG || {};
  const ARTIFACT = !!window.__ARTIFACT_MODE;
  const $ = (id) => document.getElementById(id);
  const CLASS_LIST = Object.keys(P.fuelClasses);
  const HZ_COLORS = [[122, 10, 10], [192, 40, 28], [227, 116, 27], [232, 185, 35]];
  const CENTER = [50.858, 7.335]; // Annahme: grober Mittelpunkt Neunkirchen-Seelscheid (nur Kartenstart)
  // Cache-Busting: eigene Datendateien mit ?v=<Version> laden (index.html definiert WB_ASSET); Pfade relativ
  const asset = (p) => (typeof window.WB_ASSET === "function" ? window.WB_ASSET(p) : p);

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* nicht verfügbar */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
  };
  /*
   * 0.9.10: Handy (hoch oder quer) – Windfeld und Legende starten eingeklappt (Festlegung Auftraggeber 24.12.2026).
   * Nur die Voreinstellung: Ein von Hand gewählter Zustand ist gespeichert und geht vor. Gleiche Grenze in css/interaktion.css.
   */
  const HANDY = window.matchMedia("(max-width: 520px), (max-height: 520px)");
  const KLEINER_SCHIRM = HANDY.matches;
  /*
   * 0.9.11: Tablet – das Windfeld startet eingeklappt, die Legende bleibt offen (Festlegung Auftraggeber 24.12.2026).
   * Erkannt am Finger als Hauptzeiger. Zusätzlich jedes Fenster bis 1200 px Breite: Ein Windows-Tablet mit Maus oder Dock
   * meldet keinen Finger, und bis dahin verdeckt das offene Feld nachweislich Werkzeugknöpfe (docs/assumptions.md).
   */
  const WIND_ZU = KLEINER_SCHIRM || window.matchMedia("(pointer: coarse), (max-width: 1200px)").matches;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtTime = (t) => new Date(t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const fmtHour = (t) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const fmtNum = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? "–" : Number(v).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d }));
  const compass = (deg) => deg === null ? "–" : ["N", "NO", "O", "SO", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
  const msg = (cls, html) => `<div class="msg ${cls}">${html}</div>`;

  const S = {
    poly: store.get("wb_poly", null), polyCircle: store.get("wb_poly_circle", null), tmpPts: [], mode: null,
    wx: store.get("wb_wx", null), overrides: store.get("wb_overrides", {}),
    osm: null, osmApplied: null,
    vehicles: [], stations: [], vehMeta: null,
    run: null, runB: null, mapShows: "A",
    sug: null, sugState: { locked: new Map(), excluded: new Set() }, sugCtx: null, rollen: null,
    manualWater: store.get("wb_water_manual", []), waterEdits: store.get("wb_water_edits", {}),
    tileErrors: 0,
    dem: null, demError: null, demPromise: null, shadeBuilt: false,
    tw: Object.assign({ wind: P.terrain.wind.enabled, moisture: P.terrain.moisture.enabled }, store.get("wb_tw", {})),
    twLayer: store.get("wb_twlayer", false), twHour: 0,
    maxAnf: store.get("wb_maxanf", P.anfahrt.maxAnfahrtMin),
    gsOverride: store.get("wb_gs_override", {}),
    teilMode: store.get("wb_teil", "auto"), grenzen: null,
    vf: Object.assign({ kommune: "", typ: "", sort: "anfahrt", onlyAvail: false }, store.get("wb_vf", {})),
    // Rückzugsflächen und Fluchtwege (0.7.0): Ergebnis von SafeArea.plan() und die verworfenen Flächen
    // (bleiben über Neuberechnungen hinweg erhalten, damit eine Entscheidung der Einsatzleitung Bestand hat).
    sa: null, saState: { dismissed: store.get("wb_sa_dismissed", []) },
    lageBounds: null,
    // Karten-Interaktion (0.8.0): manuelle Windüberschreibung (Pfeil + Zeitplan) und die von Hand
    // gesetzten Fahrzeuge (Controller aus VehicleDrag.attach).
    windOv: Windrose.emptyOverride(), windCtl: null, manual: null,
    // Trockenheit / Vorgeschichte des Wetters (0.9.0): Auswertung von FuelHistory.load() und die
    // Einstellungen des Bedieners (Schalter, Vortage 30-60, manuelle Ersatzeingabe).
    fh: null,
    fhOpt: Object.assign(
      { enabled: (window.FUELHISTORY_PARAMS || { enabled: true }).enabled, pastDays: (window.FUELHISTORY_PARAMS && window.FUELHISTORY_PARAMS.abruf ? window.FUELHISTORY_PARAMS.abruf.pastDaysDefault : 60), manual: null },
      store.get("wb_fh_opt", {})),
  };

  // ---------------------------------------------------------------- Texte
  const LIMITS_HTML = `<ul>
    <li><b>Kein Funkenflug (Spotting)</b>: Sprünge über Wege, Straßen und Gewässer werden nicht berechnet. Barrieren stoppen das Feuer im Modell vollständig. Das ist optimistisch.</li>
    <li><b>Geländewind nur vereinfacht</b> (Schalter „Geländewind“): Windstärke je Zelle mit Faktor 0,5–1,4 aus Abschattung (Winstral-Sx), Kuppen-/Muldenlage (TPI) und Luv-/Leehang; in ausgeprägten Tälern teilweise Drehung zur Talachse; schwacher thermischer Hangwind (tags hangaufwärts, nachts hangabwärts) nur bei schwachem Wind; Südhänge tagsüber etwas trockener, Nordhänge feuchter. Das ist <b>kein Strömungsmodell</b>: kein massenkonsistentes Windfeld (WindNinja o. ä. wäre eine Option für Phase 3), keine Wirbel und Leewalzen, keine feuerinduzierten Winde, keine Inversionen und Kaltluftseen, keine Windsprünge/Böen.</li>
    <li><b>Föhn wird nicht modelliert.</b> Echter Föhn (Fallwind nach Überströmen eines Gebirges mit Erwärmung und Austrocknung) ist im Bergischen Land/Rhein-Sieg-Kreis nicht relevant; föhnartige Effekte am Mittelgebirgsrand sind möglich, aber nicht abgebildet.</li>
    <li><b>Keine Brandbekämpfungswirkung</b>: Löschmaßnahmen verändern die Prognose nicht.</li>
    <li><b>Kein Kronenfeuer, keine Übergänge Boden-/Kronenfeuer</b>, kein Rauch.</li>
    <li><b>Hangneigung nur vereinfacht</b>: Mit geladenem Geländemodell (DGM1 NRW, auf 25 m gemittelt) erhält die Ausbreitung bergauf einen Zuschlag nach Rothermel; Wind und Hang werden je Rasterzelle als Vektoren kombiniert (gegen die Referenzbibliothek behave geprüft); abweichend davon bremst der Hang nie, auch nicht bergab; Hang- und Talwinde nur über den vereinfachten Geländewind. Ohne DGM wird die Hangneigung nicht berücksichtigt (Warnung im Ergebnis).</li>
    <li><b>Brennstoffkarte</b> aus OpenStreetMap kann veraltet, unvollständig oder falsch sein. Die Zuordnung zu nordamerikanischen Brennstoffmodellen (Anderson 13) ist eine Annahme und nicht mit Forst/Feuerwehr abgestimmt.</li>
    <li><b>Wetterdaten</b> sind Modell- oder Stationswerte, keine Messung am Brandort.</li>
    <li><b>Rothermel-Modell</b> (ohne Größenklassen-Gewichtung; Kopfrate und Ellipse gegen die Referenzbibliothek behave des US Forest Service geprüft, Abweichung der Kopfrate ≤ 0,3 %; das prüft nur die Umsetzung der Gleichungen, nicht die Treffsicherheit), <b>ohne Windbegrenzung</b> (bei starkem Wind auf Gras kann die Rate überschätzt sein, Hinweis im Ergebnis), Ellipsenform nach Anderson (1983), Rasterrechnung (25 m). Tote-Brennstoff-Feuchte aus einem einfachen Ansatz (Gleichgewichtsfeuchte + Regenzuschlag). Das Modell ist unvalidiert.</li>
    <li><b>Manuelle Eingriffe auf der Karte</b> (ab 0.8.0): Der Windpfeil unten links setzt den synoptischen 10-m-Wind; das ist ein <b>vom Bediener gesetzter Eingangswert, keine Messung und keine Vorhersage</b>. Jede Überschreibung ist gekennzeichnet („*“ in der Wettertabelle, Vermerk in Protokoll und Export) und mit „Zurück auf echtes Wetter“ aufhebbar. Von Hand gesetzte Fahrzeuge werden mit derselben Prüfung bewertet wie die Vorschläge; das Platzieren bleibt immer erlaubt, die Warnung geht ins Protokoll. Rückgängig gilt nur für die von Hand gesetzten Fahrzeuge, nicht für Windänderungen und Linienanpassungen. Alle Zahlen der Bedienung (Rastung, Zuordnungsradius, Verlängerung, Verschiebung) sind Annahmen.</li>
    <li><b>Rückzugsflächen und Fluchtwege</b> (ab 0.7.0) sind Vorschläge aus Landnutzung und Gelände. Der Soll-Radius wird ab Version 0.9.1 mit dem <b>6-Fachen der Flammenlänge</b> bemessen – <b>Festlegung des Auftraggebers vom 29.11.2026</b>, gestützt auf Page &amp; Butler (2017); die bis 0.9.0 verwendete Vierfach-Regel (Butler &amp; Cohen 1998) gilt nach dieser Arbeit als <b>zu klein</b>. <b>Es gibt weiterhin keine belegte deutsche Vorgabe mit Zahlen</b> zur Größe eines Sicherheitsbereichs; die Dimensionierung stützt sich vollständig auf US-Literatur (Butler &amp; Cohen 1998, Butler 2014, Page &amp; Butler 2017). Fluchtwege werden ab Version 0.9.12 entlang der ganzen Strecke gegen die „möglich“-Front geprüft, ab 0.9.15 schlägt die App Standorte bevorzugt dort vor, wo ein Fahrweg offen bleibt. Kein Straßenrouting (Raster 25 m), keine Prüfung von Rauch, Sicht und Hitze auf dem Weg. Siehe „Grenzen“.</li>
    <li><b>Rollen der Fahrzeuge sind getrennt</b> (ab 0.9.1, Festlegung des Auftraggebers vom 29.11.2026): Ein Fahrzeug trägt genau <b>eine</b> Rolle. Fahrzeuge mit einer Aufgabe im Reiter „Lage“ – Einsatzaufgabe, Grundschutz, Verstärkung/Flanke oder Bereitstellungsraum – werden <b>nicht zusätzlich</b> für die Wasserversorgung verplant; die Wasserversorgung bedient sich nur aus den Fahrzeugen, die danach übrig sind. Bis 0.9.0 erschien dasselbe Fahrzeug in beiden Reitern in zwei Rollen. Reichen die übrigen Fahrzeuge nicht, erscheint die Warnung „Wasserversorgung unterbesetzt“ mit Fahrzeugzahl – es wird <b>keine</b> schwächere Kette stillschweigend gerechnet.</li>
    <li><b>Taktikwerte der Feuerwehr</b> (ab 0.9.1, Festlegung des Auftraggebers vom 29.11.2026, keine Annahmen): wirksamer Linienabschnitt <b>100 m je Fahrzeug</b> (vorher 300 m), <b>Aufbauzeit 20 min</b> nach Ankunft (vorher 45 min), Mindest-Wirkzeit <b>30 min unverändert</b>. Daraus abgeleitet: höchstens <b>12 Fahrzeuge je Linie</b> (vorher 4), damit die bisher erreichbare Linienlänge von 1.200 m erhalten bleibt. Eine Linie, die damit <b>nicht durchgehend besetzt</b> ist, wird mit der Länge der Lücke gemeldet; die App behauptet keine Abdeckung, die es nicht gibt. Die Bereitschaftsvorgabe der eigenen Wehr (25/40 min, Vorgabe vom 22.11.2026) ist eine <b>Gesamtzeit und enthält den Aufbau bereits</b> – die 20 min werden dort nicht zusätzlich addiert.</li>
    <li><b>Vorschläge</b> berücksichtigen keine echten Fahrzeiten: Die Anfahrt wird aus der Luftlinie Wache–Einsatzstelle × Umwegfaktor ÷ Durchschnittsgeschwindigkeit + Ausrückzeit <b>geschätzt (kein Routing)</b>; Fahrzeuge ohne Wachenkoordinate werden nicht eingeplant. Rückzugswege und Rückzugsflächen werden ab 0.7.0 geprüft (eigener Abschnitt 6), feuerwehrinterne Sicherheitsregeln sind darüber hinaus nicht abgebildet. Riegel werden nur vorgeschlagen, wenn sie bei Einsatzbereitschaft außerhalb der „möglich“-Zone liegen; sonst erscheint „Keine geeignete Riegelstellung gefunden“.</li>
    <li><b>Einsatzdaten bleiben auf diesem Gerät gespeichert</b> (Festlegung des Auftraggebers vom 01.12.2026): Brandfläche, von Hand gesetzte Fahrzeugpositionen, Wetterwerte mit Koordinate, Bearbeitungen an Entnahmestellen, die Fahrzeugliste, verworfene Rückzugsflächen, der Zwischenspeicher der Wettervorgeschichte und das <b>vollständige Protokoll mit Zeitstempeln</b> liegen im Speicher dieses Browsers. Sie werden <b>nicht</b> an einen Server übertragen, laufen aber auch <b>nicht ab</b> und erscheinen beim nächsten Öffnen der Seite wieder – auf einem geteilten Gerät sieht sie der nächste Nutzer. Löschen: „Fläche löschen“, „Protokoll leeren“ (Reiter „Protokoll“), „Mitgelieferte Liste laden“ (Reiter „Fahrzeuge“) oder die Websitedaten im Browser. Einzelheiten im Reiter „Quellen“.</li>
    <li><b>Ohne Netz arbeitet die App nur eingeschränkt</b> (Festlegung des Auftraggebers vom 01.12.2026): Ein <b>Kaltstart ohne Netz schlägt fehl</b> – die Seite selbst wird aus dem Netz geladen. Ist sie geladen und fällt das Netz aus, fehlen <b>Kartenhintergrund, OSM-Daten, Live-Wetter und Wettervorgeschichte</b>. Weiter nutzbar bleiben <b>Geländemodell, Ortssuche, Rettungspunkte, Fahrzeugliste, Gemeindeteile und das Rechenmodell</b>: Prognose und Vorschläge laufen mit Beispielwetter oder von Hand eingetragenen Werten und mit dem Ersatzbrennstoff weiter, jeder Rückfall wird angezeigt. Offline-Fähigkeit (Zwischenspeicher der Seite) ist bewusst zurückgestellt.</li>
  </ul>`;

  /*
   * WAS AUF DEM GERÄT BLEIBT (0.9.2, Festlegung des Auftraggebers vom 01.12.2026).
   * Der Auftraggeber hat entschieden, die lokale Speicherung SO ZU LASSEN – kein Löschknopf für
   * alles, keine Verfallsfrist, keine Verschlüsselung. Stattdessen legt die App offen, was sie
   * speichert, und nennt die vorhandenen Löschwege, damit der Hinweis handlungsfähig macht.
   * Die Liste der Schlüssel ist aus dem Quelltext erhoben (js/*.js, `wb_…`), nicht geschätzt.
   */
  const GERAET_HTML = `
  <p>Die App rechnet vollständig im Browser und überträgt <b>keine Einsatzdaten an einen Server</b>.
     Dafür bleibt alles, was Sie eingeben, <b>auf diesem Gerät</b> – ohne Verfallsfrist, bis es
     einzeln gelöscht wird. Beim nächsten Öffnen der Seite ist es wieder da. Auf einem geteilten
     Gerät sieht es der nächste Nutzer.</p>
  <h3>Was gespeichert wird</h3>
  <ul>
    <li><b>Brandfläche</b> und, bei „Zündpunkt + Radius“, Mittelpunkt und Radius (<code>wb_poly</code>, <code>wb_poly_circle</code>).</li>
    <li><b>Protokoll</b> mit allen Einträgen, Zeitstempeln und Prüfsummen (<code>wb_protokoll_v1</code>) – darin stehen Brandfläche, Fahrzeugpositionen und Entscheidungen.</li>
    <li><b>Fahrzeugliste und Wachen</b>, auch importierte (<code>wb_vehicles</code>), sowie von Hand gesetzte Fahrzeuge aus dem Protokoll.</li>
    <li><b>Wetterwerte mit Koordinate</b> und manuelle Überschreibungen (<code>wb_wx</code>, <code>wb_overrides</code>).</li>
    <li><b>Wettervorgeschichte</b> im Zwischenspeicher; der Schlüsselname enthält die Koordinate (<code>wb_fuelhistory…</code>).</li>
    <li><b>Entnahmestellen</b>, die Sie gesetzt, bearbeitet oder verifiziert haben (<code>wb_water_manual</code>, <code>wb_water_edits</code>).</li>
    <li><b>Verworfene Rückzugsflächen</b> (<code>wb_sa_dismissed</code>) und der gewählte Gemeindeteil (<code>wb_teil</code>).</li>
    <li>Bedieneinstellungen ohne Einsatzbezug: Reiter, Darstellung, Farbschema, ein-/ausgeklappte Leisten.</li>
  </ul>
  <h3>Löschen</h3>
  <ul>
    <li><b>„Fläche löschen“</b> (Werkzeugleiste auf der Karte): entfernt Brandfläche, Prognose und Vorschläge.</li>
    <li><b>„Protokoll leeren“</b> (Reiter „Protokoll“, zweimal tippen): entfernt alle Protokolleinträge.</li>
    <li><b>„Mitgelieferte Liste laden“</b> (Reiter „Fahrzeuge“): verwirft eine importierte Fahrzeugliste.</li>
    <li>Alles auf einmal: Websitedaten dieser Seite im Browser löschen.</li>
  </ul>
  <p class="muted small">Ein Knopf „alle lokalen Daten löschen“, eine Verfallsfrist und eine Verschlüsselung
     wurden am 01.12.2026 <b>bewusst zurückgestellt</b> und sind dem Auftraggeber getrennt vorgelegt.</p>
  <h3>Was ohne Netz noch geht</h3>
  <p>Ein <b>Kaltstart ohne Netz schlägt fehl</b>: Die Seite selbst wird aus dem Netz geladen.
     Ist sie bereits geladen und das Netz fällt aus, gilt:</p>
  <ul>
    <li><b>Fällt aus:</b> Kartenhintergrund (Luftbild/Karte, Kachel-Dienste), OSM-Daten über die Overpass API, Live-Wetter (Open-Meteo), Wettervorgeschichte, Online-Ortssuche (Nominatim).</li>
    <li><b>Bleibt nutzbar:</b> Geländemodell (DGM1 NRW), eigener Suchindex, Rettungspunkte, mitgelieferte Fahrzeugliste, Gemeindeteile und das vollständige Rechenmodell. Prognose und Vorschläge laufen also weiter – mit Beispielwetter oder von Hand eingetragenen Werten und mit dem Ersatzbrennstoff statt der OSM-Brennstoffkarte. Jeder dieser Rückfälle wird angezeigt; es wird nichts erfunden.</li>
  </ul>
  <p class="muted small">Offline-Fähigkeit (Zwischenspeicher der Seite) ist am 01.12.2026
     <b>bewusst zurückgestellt</b>. Meldet der Browser „kein Netz“, erscheint oben ein Hinweis.
     <b>Umgekehrt gilt das nicht:</b> Ein fehlender Hinweis ist kein Beleg für eine nutzbare
     Verbindung – der Browser meldet auch dann „online“, wenn nur das WLAN steht, aber kein Weg
     ins Netz führt. Deshalb zeigt die App <b>nur den Ausfall</b> an und nie „online“.</p>`;
  const SAFEAREA_HTML = `
  <p class="muted small">Modul „Rückzugsflächen und Fluchtwege“ (0.7.0). Vorschläge sind keine Anordnung.</p>
  <h3>Festlegung des Auftraggebers</h3>
  <ul>
    <li><b>Sicherheitsabstand = 6 × Flammenlänge</b> (zuzüglich Hang-/Windfaktor Δ und Zuschlag für Personal
      und Fahrzeuge, mindestens 10 m Radius). <b>Festlegung der Feuerwehr Neunkirchen-Seelscheid vom
      29.11.2026</b>, gestützt auf Page &amp; Butler (2017): 6 ist die Untergrenze des dort empirisch
      berichteten Bereichs. <b>Überholt:</b> die bis Version 0.9.0 verwendete Vierfach-Regel aus
      Butler &amp; Cohen (1998) – sie gilt nach Page &amp; Butler (2017) als <b>zu klein</b>.
      Der Faktor steht an genau einer Stelle (<code>PARAMS.safearea.ssdFlameFactor</code> in
      <code>js/params.js</code>); ein Test hält den Wert fest.</li>
    <li><b>Es gibt weiterhin keine belegte deutsche Vorgabe mit Zahlen.</b> Die Festlegung ist eine
      Entscheidung des Auftraggebers auf Grundlage von US-Literatur, keine deutsche Norm.</li>
    <li><b>Nur ein Fußweg zur Rückzugsfläche = mindestens „knapp“</b> (Festlegung vom 24.12.2026, ab
      0.9.14), auch wenn die Zeit reicht: Das Fahrzeug müsste stehen bleiben.</li>
    <li><b>Standorte bevorzugt mit offenem Fahrweg</b> (Festlegung vom 24.12.2026, ab 0.9.15): Unter den
      sicheren Plätzen im Suchradius gehen die vor, von denen das Fahrzeug auf Wegen zu einer
      Rückzugsfläche fahren kann und dafür nach der Einsatzbereitschaft noch mindestens 10 min Zeit hat
      (Annahme, dieselbe Schwelle wie bei „knapp“). Das gilt auch für den Bereitstellungsraum. Gibt es
      keinen solchen Platz, bleibt der sonst gewählte, mit Warnung. Riegellinien werden nicht danach
      ausgesucht.</li>
    <li><b>Nicht mitgewandert</b> (jeweils eigene Bezugsgröße, Begründung in <code>js/params.js</code>):
      Mindestradius 10 m (Butler &amp; Cohen 1998: Flächen breiter als 20 m), Obergrenze des Faktors Δ
      (NWCG 1–10), Sicherheitspuffer 15 min und Schwelle „knapp“ 10 min (bewerten die <b>Fluchtzeit</b>,
      nicht die Flächengröße), Vorfilter der Kandidatensuche 4 Zellen (eine Erhöhung würde kleine
      Flächen verschwinden lassen statt sie als „ungeeignet“ zu melden).
      <b>Mitgewandert</b>: die Schwelle „bedingt geeignet“ (70 % des Soll-Radius, relativ definiert).</li>
  </ul>
  <h3>Belegt</h3>
  <ul>
    <li>Radius der Sicherheitsfläche <b>≥ 4 × maximale Flammenhöhe</b>, Grenzwert 7,0 kW/m² (Verbrennung 2. Grades an unbedeckter Haut in unter 90 s); gilt für <b>ebenes Gelände ohne Wind</b>; „für die meisten Feuer müssen Sicherheitsflächen breiter als 20 m sein“ – <b>Butler, B.&nbsp;W. &amp; Cohen, J.&nbsp;D. (1998)</b>, Int. J. Wildland Fire 7(2):73–77, doi:10.1071/WF9980073. <b>Der Faktor 4 ist seit 0.9.1 nicht mehr maßgeblich</b> (siehe Festlegung oben); der Mindestradius von 10 m aus derselben Quelle gilt weiter.</li>
    <li>Überblick und Forschungsbedarf, Grundlage der neueren (vom Autor selbst als <b>vorläufig</b> bezeichneten) Regel SSD = 8 · Δ · Vegetationshöhe – <b>Butler, B.&nbsp;W. (2014)</b>, Int. J. Wildland Fire 23(3):295–308, doi:10.1071/WF13021.</li>
    <li>Empirische Auswertung von Entrapments: <b>die Vierfach-Regel ist eher zu klein</b> – für nicht tödliche Verletzungen ergaben sich Abstände beim 1–2-, 6–7- bzw. 12–16-fachen der heutigen 4×-Regel (Timber/Brush/Grass) – <b>Page, W.&nbsp;G. &amp; Butler, B.&nbsp;W. (2017)</b>, Int. J. Wildland Fire 26:655–667, doi:10.1071/WF16213 (Open Access). <b>Grundlage der Festlegung 6 × Flammenlänge vom 29.11.2026.</b> Auch 6 liegt noch am unteren Rand dieses Bereichs; die oberen Werte wären ein Vielfaches davon.</li>
    <li>Flammenlänge aus Feuerlinienintensität L[m] = 0,0775 · I[kW/m]<sup>0,46</sup> – Byram (1959), metrische Form nach Alexander (1982).</li>
    <li>Gehgeschwindigkeit im Gelände v = 6 · exp(−3,5 · |s + 0,05|) km/h, abseits der Wege Faktor 0,6 – Tobler (1993) Hiking Function (Originaltext nicht eingesehen).</li>
    <li>In Deutschland gilt <b>LACES</b> (Lookout, Anchor point, Communication, Escape route, Safety zone; löste „FRAU“ ab): Sicherheitsbereich bekanntgeben, frei von Brandlast, keine Gefährdungen, Sammelplatz beim Rückzug; Rückzugsweg erkunden, markieren, einweisen – Taschenkarte 423 und Fachinfo 312 (Staatliche Feuerwehrschulen Bayern), Taschenkarte Vegetationsbrand (BKS-Portal RLP, 04.07.2023).</li>
  </ul>
  <h3>Nicht belegt – ausdrücklich mit der Feuerwehr zu klären</h3>
  <ul>
    <li><b>Es gibt keine belegte deutsche Vorgabe mit Zahlen.</b> Keine der eingesehenen deutschen Quellen nennt eine zahlenmäßige Mindestgröße eines Sicherheitsbereichs; sie beschreiben ihn qualitativ. Die gesamte Dimensionierung dieses Moduls stützt sich deshalb auf die US-Literatur.</li>
    <li><b>Butlers Zuschlagstabelle für den Faktor Δ konnte nicht im Original geprüft werden</b> (nwcg.gov, fs.usda.gov und weitere Hosts waren nicht erreichbar). Δ ist hier aus zwei Stützstellen eines Suchindex-Auszugs interpoliert: Δ = (1 + 7,5 · tan Hang) · (1 + 0,6 · Wind/16,09 km/h), begrenzt auf 1 bis 10. <b>Vor einem Einsatz ist die Originaltabelle (IRPG bzw. Butlers Safety-Zone-App) zu beschaffen und dagegen zu prüfen.</b></li>
    <li>Ein <b>vfdb-Merkblatt mit Zahlen zu Sicherheitsbereichen wurde nicht gefunden</b>; MB 05-04 behandelt Löschwasserzusätze, nicht Sicherheit. Ein „Waldbrandhandbuch NRW“ wurde nicht gefunden.</li>
    <li>Das Modul rechnet mit der Flammen<b>länge</b> (Byram), die Quelle mit der Flammen<b>höhe</b>. Bei Wind und Hang ist die Länge größer – konservativ, aber nicht identisch mit der Quelle. Der Wind wirkt zusätzlich über Δ und wird dadurch möglicherweise <b>doppelt gezählt</b>.</li>
    <li>Abbrandzeit t<sub>res</sub> = 384/σ (Anderson 1969 zugeschrieben), Geschwindigkeit von Löschfahrzeugen auf Straßen (40 km/h) und Waldwegen (20 km/h), Sicherheitspuffer 15 min, Reaktionszeit 2 min, „abgebrannt“ 30 min nach Durchzug der Front, Mindestgröße 4 Zellen, Suchradius 3.000 m: <b>alles Annahmen ohne Beleg</b>.</li>
  </ul>
  <h3>Bekannte Grenzen</h3>
  <ul>
    <li><b>Kein Routing:</b> Fluchtwege laufen über das 25-m-Raster (8er-Nachbarschaft). Einbahnstraßen, Durchfahrtsbreiten, Wendemöglichkeiten, Tragfähigkeit von Brücken und Gegenverkehr sind nicht berücksichtigt.</li>
    <li><b>Prüfung entlang des Weges (ab 0.9.12):</b> Jede Zelle des Fluchtwegs muss 15 min vor der „möglich“-Front passiert sein. Als gesperrt gilt sie, sobald die Front sie selbst oder eine Nachbarzelle (25 m) erreicht; einmal gesperrt bleibt gesperrt, auch wenn die Front durchgezogen ist (<b>Annahmen</b>). Ein Weg quer durch die Front auf die abgebrannte Fläche wird deshalb nicht mehr vorgeschlagen. Der schnellste Weg gilt, wenn er bis 2 h nach der Einsatzbereitschaft offen bleibt, sonst wird ein Umweg gesucht (<b>Annahme</b>).</li>
    <li><b>Die Prüfung ist so gut wie die Prognose:</b> Läuft das Feuer schneller oder in eine andere Richtung als gerechnet, kann ein als frei gemeldeter Weg gesperrt sein. Flugfeuer über den Weg hinweg ist nicht erfasst. Fluchtweg vor Ort erkunden und beobachten (LACES).</li>
    <li><b>Rauch, Sicht und Hitze unterwegs</b> werden nicht modelliert; ein Weg in 50 m Abstand vom Feuer wird nicht schlechter bewertet als einer, der davon wegführt. <b>Offen.</b></li>
    <li>Kronenfeuer, Flugfeuer, Totholz und Bestandsaufbau sind nicht erfasst – Kronenfeuer würde die Soll-Radien deutlich vergrößern. Gewässertiefe, Ufer und Zugänglichkeit werden nicht geprüft.</li>
    <li>Mehrere Fahrzeuge auf derselben Fläche werden beim Platzbedarf nicht addiert (je Standort ein Fahrzeug, neun Einsatzkräfte).</li>
    <li>Die abgebrannte Fläche wird aus der <b>gezeichneten</b> Brandfläche abgeleitet, nicht aus einer Beobachtung; ob sie durchgebrannt und abgekühlt ist, weiß die App nicht.</li>
    <li><b>Ohne OSM-Daten werden keine Flächen erfunden:</b> dann bleibt nur die abgebrannte Fläche, zusammen mit einem Hinweis.</li>
  </ul>`;
  // Quellenlage des Moduls Trockenheit / Vorgeschichte (0.9.0), Reiter „Grenzen“.
  const TROCKENHEIT_HTML = `
  <p class="muted small">Modul „Trockenheit / Vorgeschichte des Wetters“ (0.9.0). <b>Keine amtliche
    Waldbrandgefahrenstufe</b>: der DWD-Waldbrandgefahrenindex (WBI) ist nicht angebunden.</p>
  <h3>Belegt</h3>
  <ul>
    <li><b>FWI-System</b> (FFMC, DMC, DC, ISI, BUI, FWI) nach <b>Van Wagner, C.&nbsp;E. (1987)</b>,
      <i>Development and structure of the Canadian Forest Fire Weather Index System</i>, Forestry Technical
      Report 35, Canadian Forestry Service, in der Fassung von <code>cffdrs</code>/<code>xclim</code>.
      Die Umsetzung ist gegen <code>xclim</code> 1.0.0 geprüft: über 150 synthetische Tage
      (einschließlich Grenzfällen) beträgt die größte absolute Abweichung FFMC 2,8·10⁻¹⁴, DMC 0, DC 0,
      ISI 4,0·10⁻¹⁵, BUI 0, FWI 5,7·10⁻¹⁴ – reine Gleitkomma-Rundung
      (Referenzdatei <code>tests/fixtures/fwi_xclim.json</code>).</li>
    <li><b>Abweichung zur Originalschrift</b>: Der Faktor der DMC-Trocknungsrate (Gl. 16) ist wie in
      <code>cffdrs</code> und <code>xclim</code> 1·10⁻⁴ und nicht 1·10⁻⁶.</li>
    <li><b>Vergangenheit über <code>past_days</code></b> der Open-Meteo-Forecast-API (heruntergeladene
      Doku: Parameter <code>past_days</code>, Optionsliste bis 92 Tage = „3 months“); Archiv/Reanalyse
      auf eigenem Host <code>archive-api.open-meteo.com/v1/archive</code>, ERA5 mit <b>5 Tagen
      Verzögerung</b>. Daten unter <b>CC BY 4.0</b> (Quellen u. a. DWD, ECMWF/Copernicus ERA5).</li>
    <li><b>Mittagswerte 12 Uhr Lokalzeit</b> und 24-h-Niederschlagssumme der vorangegangenen Stunden
      sind die Definition des FWI-Eingangs; Niederschlag ist bei Open-Meteo laut Doku die Summe der
      <i>vorangegangenen</i> Stunde.</li>
  </ul>
  <h3>Nicht belegt – ausdrücklich mit Feuerwehr und Forst zu klären</h3>
  <ul>
    <li><b>Open-Meteo ist nur für nichtkommerzielle Nutzung frei</b> (< 10.000 Abrufe/Tag, kein
      API-Schlüssel). Ob der Einsatzbetrieb einer Feuerwehr darunter fällt, ist <b>ungeklärt</b> und vor
      einer Nutzung im Einsatz zu prüfen (gilt auch für den bestehenden Wetterabruf).</li>
    <li><b>Der DC-Startwert ist die größte Unsicherheit.</b> Der Drought Code ist ein Summenspeicher und
      wird nur von Regen über 2,8 mm gesenkt. Gemessen (Test „FWI-Startwerte“): Startwerte 85/6/15 gegen
      60/60/150 unterscheiden sich nach <b>60 trockenen Tagen</b> noch um <b>ΔDC = 121 Punkte</b>
      (ΔDMC 8,1; ΔFFMC 0). Die <b>Überwinterung des DC</b> (Van Wagner/Lawson) ist nicht umgesetzt –
      bei Einsätzen im Frühjahr ist der DC deshalb besonders unsicher.</li>
    <li><b>Das FWI-System ist für kanadische Nadelwälder (Jack Pine / Lodgepole Pine) kalibriert</b> und
      <b>nicht für deutsche Mischwälder validiert</b>. Es gibt keinen Abgleich mit dem DWD-WBI; die
      Ampel ist eine eigene Zusammenfassung des FWI und <b>keine amtliche Gefahrenstufe</b>.</li>
    <li>Die <b>FWI-Klassengrenzen</b> (5,2 / 11,2 / 21,3 / 38,0 / 50,0) sind so im europäischen
      Waldbrandinformationssystem EFFIS gebräuchlich; die <b>Primärquelle (JRC/EFFIS) wurde nicht
      eingesehen</b>. Die Dreistufung der Ampel ist eine eigene Annahme.</li>
    <li><b>Regenbenetzung der toten Brennstoffklassen</b> (1 h: 6,0 %-Punkte je mm, max. 12 %/h,
      Sättigung 35 %; 10 h: 2,0/5/30; 100 h: 0,6/2/25) ist eine <b>eigene Annahme ohne Literaturformel</b>.
      Die exponentielle Annäherung an die Gleichgewichtsfeuchte mit Zeitkonstanten 1/10/100 h ist
      Standardansatz (Byram 1963, Fosberg 1971, zusammengefasst in Andrews 2018), <b>Primärquellen nicht
      eingesehen</b>. Die Gleichgewichtsfeuchte nach Simard (1968) ist dieselbe Funktion wie bisher.</li>
    <li><b>Lebendfeuchte</b> (Monatswerte Kraut/Gehölz, Dürre-Abschlag über den DC) ist eine
      <b>Annahme ohne Messung</b>; Live Fuel Moisture wird in Deutschland nicht flächig erhoben
      (mit dem Landesbetrieb Wald und Holz NRW zu klären).</li>
    <li><b>Kopplung an das Ausbreitungsmodell</b>: Basisfeuchte höchstens ± 6 / 8 / 12 %-Punkte von der
      bisherigen Herleitung entfernt, Lebendfeuchte ± 60 %-Punkte, Faktor auf die Reaktionsintensität
      höchstens × 1,20, Ensemble-Spannweite höchstens × 1,6 (× 1,8 ohne Vorgeschichte). Alle Grenzen
      sind Annahmen und sollen von der Einsatzleitung bestätigt werden.</li>
    <li>Der <b>Abruf wurde nicht gegen den echten Dienst geprüft</b> (Open-Meteo in der
      Entwicklungsumgebung gesperrt): URL-Bau, Auswertung, Zwischenspeicher und Fehlerwege sind nur
      gegen einen Mock getestet.</li>
  </ul>
  <h3>Bekannte Grenzen</h3>
  <ul>
    <li><b>Punktwetter</b>: alle Werte stammen aus einem Modellgitterpunkt, nicht aus einer Messung am
      Brandort. Niederschlag ist im Modell besonders unsicher (Gewitterzellen) – gerade „Tage seit dem
      letzten Regen“ kann daneben liegen. Deshalb gibt es die manuelle Ersatzeingabe (synthetisch,
      als solche gekennzeichnet).</li>
    <li><b>Keine flächige Differenzierung</b>: Vorgeschichte und Dürre gelten für das ganze Rechengebiet
      gleich. Nur die Feuchtekorrektur nach Exposition (Geländewind, 0.4.0) unterscheidet Zellen; sie
      wirkt <b>nach</b> der Basisfeuchte und wird nicht doppelt gezählt.</li>
    <li>Kein Bodenwasser-/Verdunstungsmodell, keine Schneedecke, kein Frostboden, keine Feuersaison-Logik
      (FWI-Werte im Winter sind nicht aussagekräftig), kein 1000-h-Brennstoff, keine Humusschicht als
      eigene Klasse, keine Beschattung durch den Bestand (Waldinnenklima ist feuchter als die Freifläche).</li>
    <li>Die <b>1-h-Klasse</b> läuft innerhalb des 6-h-Prognosehorizonts auf die Gleichgewichtsfeuchte der
      Prognosestunden zu – die Vorgeschichte wirkt dort nur zu Beginn. Der bleibende Effekt kommt aus
      der 10-h- und 100-h-Klasse, der Lebendfeuchte, dem Dürre-Faktor und der Ensemble-Spannweite.</li>
    <li><b>Keine Validierung an realen Bränden.</b></li>
  </ul>`;
  const SOURCES_HTML = `<ul>
    <li><b>Luftbild</b>: Geobasis NRW, WMS <code>wms_nw_dop</code>, Layer <code>nw_dop_rgb</code>; Lizenz laut GetCapabilities: Datenlizenz Deutschland – Zero 2.0 (geprüft 21.11.2026).</li>
    <li><b>Topografie</b>: Geobasis NRW, WMS <code>wms_nw_dtk</code>, Layer <code>nw_dtk_col</code> (geprüft 21.11.2026). Laut GetCapabilities gelten für P10 (Maßstab 1:4.100–11.000), DTK250 und DTK500 die Bedingungen des BKG: © GeoBasis-DE / BKG, dl-de/by-2-0 (Namensnennung). Für DTK25–100/ABK/ALKIS verweist der Dienst auf die Lizenzbedingungen von Geobasis NRW (zu prüfen).</li>
    <li><b>Geländemodell</b>: DGM1 NRW (Rasterweite 1 m) von opengeodata.nrw.de, mit <code>tools/build-dgm.py</code> auf ca. 25 m gemittelt (Datei <code>data/dgm25.bin</code>, offline). Geobasis NRW, dl-de/zero-2-0 (Lizenzangabe aus Katalog-Metadaten und WMS-GetCapabilities; im Download-Verzeichnis keine Lizenzdatei). Schummerung online: WMS <code>wms_nw_dgm-schummerung</code>, Layer <code>nw_dgm-schummerung_pan</code>.</li>
    <li><b>OpenStreetMap</b> (Karte, Brennstoff, Wege, Gewässer, Hydranten): © OpenStreetMap-Mitwirkende, ODbL 1.0. Abruf über Overpass API; im Betrieb eigene Instanz verwenden (zu prüfen).</li>
    <li><b>Wetter</b>: Open-Meteo (Modellwerte, Quelle u. a. DWD ICON), Attribution CC BY 4.0; Nutzungsbedingungen für den Einsatz zu prüfen. DWD Open Data: nicht angebunden.</li>
    <li><b>Wettervorgeschichte</b> (ab 0.9.0, Reiter „Lage“, Abschnitt 2b): zweiter Open-Meteo-Abruf derselben Forecast-API mit <code>past_days</code> (30–60 Tage, Vorgabe 60; in der Doku bis 92 Tage belegt), Stundenwerte Temperatur, rel. Feuchte, Niederschlag, Wind. Archiv/Reanalyse <code>archive-api.open-meteo.com/v1/archive</code> (ERA5, 5 Tage Verzögerung) nur für längere Zeiträume. Zwischenspeicher 12 h, Warnung ab 48 h. Attribution CC BY 4.0; <b>die freie Nutzung ist nur nichtkommerziell, die Eignung für den Feuerwehreinsatz ist ungeklärt</b>. Fire Weather Index nach Van Wagner (1987), gegen <code>xclim</code> geprüft; <b>keine amtliche Waldbrandgefahrenstufe</b> (DWD-WBI nicht angebunden).</li>
    <li><b>Fahrzeuge/Wachen</b>: Neunkirchen-Seelscheid aus ffnkse.de; übrige Kommunen des Rhein-Sieg-Kreises aus Websuche (Feuerwehr-/Kommunalseiten, bos-fahrzeuge.info, Presse). <b>Ungeprüft, aus Websuche</b> (Originalseiten in der Erstellungsumgebung nicht abrufbar); Quellentyp je Fahrzeug in der Liste; Tankvolumen überwiegend Normwerte (gekennzeichnet). Wachenkoordinaten aus GEOBASIS.NRW-Gebäudereferenzen (dl-de/zero-2-0).</li>
    <li><b>Gemeindeteile</b>: Gemarkungen aus ALKIS (Geobasis NRW, dl-de/zero-2-0). Eine Gemarkung „Neunkirchen“ gibt es nicht; die Zuordnung der Gemarkungen zu den Gemeindeteilen (Seelscheid, Söntgerath → Seelscheid; Wolperath, Eischeid, Herkenrath → Neunkirchen) ist über Gemarkungen hergeleitet und vom Auftraggeber (Feuerwehr Neunkirchen-Seelscheid) am 22.11.2026 bestätigt. Bereitschaftszeiten 25/40 min: Vorgabe Auftraggeber (22.11.2026).</li>
    <li><b>Google Maps</b>: nur Anzeige, wenn ein API-Key in config.js eingetragen ist. Keine Auswertung der Google-Bilder.</li>
    <li><b>Modell</b>: Rothermel (1972) INT-115; Albini (1976) INT-30; Anderson (1982) INT-122; Anderson (1983) INT-305. Gleichungen aus der Literatur übertragen; Kopfrate, Reaktionsintensität und Windbegrenzung für die 7 verwendeten Brennstoffmodelle mit behave (US Forest Service, gemeinfrei) abgeglichen (1680 Fälle, max. 0,3 % Abweichung), dazu Wind quer zum Hang und Ellipse (2100 Fälle; tests/behave.test.mjs).</li>
    <li><b>Geländewind</b>: Abschattungsmaß Sx nach Winstral, Elder &amp; Davis (2002); Luv-/Leehang angelehnt an MicroMet (Liston &amp; Elder 2006); Sonnenstand nach den NOAA-Formeln „General Solar Position Calculations“. Gewichte, Grenzen, Hangwind- und Feuchtewerte sind eigene Annahmen (zu prüfen).</li>
  </ul>`;

  // ---------------------------------------------------------------- Karte
  L.Popup.mergeOptions({ autoPanPaddingTopLeft: [10, 76], autoPanPaddingBottomRight: [10, 24] }); // Platz für das Suchfeld
  const map = L.map("map", { zoomControl: false, tap: true }).setView(S.poly ? centroid(S.poly) : CENTER, 14);
  /*
   * Hover-Fenster der Karte (0.9.3, Punkt A). Übernimmt ALLE nicht-dauerhaften Leaflet-Tooltips
   * (Fahrzeuge, Wasser, Rückzugsflächen, Horizontlabel) und zeigt sie in einem eigenen Fenster
   * über allen Panes und Bedienfeldern, mit eigener Positionsrechnung gegen den Kartenrand.
   * Die Tooltips selbst bleiben bestehen (bindTooltip/getTooltip, sticky) – nur die Anzeige wandert.
   * Begründung und gemessene z-index-Werte: js/hover.js.
   */
  const hover = WbHover.create({ map });
  const baseLayers = {};
  // URLs/Layer per GetCapabilities geprüft (21.11.2026): nw_dop_rgb, nw_dtk_col, nw_dgm-schummerung_pan; EPSG:3857 unterstützt.
  const linkNRW = '<a href="https://www.bezreg-koeln.nrw.de/geobasis-nrw" target="_blank" rel="noopener">Geobasis NRW</a>';
  const attrNRW = `Luftbild: ${linkNRW} (dl-de/zero-2-0)`;
  const attrDTK = `Topo: ${linkNRW}; P10/DTK250/DTK500: © GeoBasis-DE / BKG (${new Date().getFullYear()}) dl-de/by-2-0`;
  baseLayers["Luftbild NRW (DOP)"] = L.tileLayer.wms("https://www.wms.nrw.de/geobasis/wms_nw_dop", {
    layers: "nw_dop_rgb", format: "image/jpeg", maxZoom: 20, attribution: attrNRW,
  });
  baseLayers["Topografie NRW (DTK)"] = L.tileLayer.wms("https://www.wms.nrw.de/geobasis/wms_nw_dtk", {
    layers: "nw_dtk_col", format: "image/png", maxZoom: 20, attribution: attrDTK,
  });
  baseLayers["OpenStreetMap"] = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
  });
  baseLayers["Ohne Hintergrund"] = L.layerGroup();
  /*
   * Kachelfehler-Zähler (Fehlerbehebung 0.9.1). Bis 0.9.0 hingen die Zähler NUR an den Einträgen von
   * baseLayers. „Ohne Hintergrund“ ist aber eine reine L.layerGroup() ohne Kachel-Ereignisse: schaltete
   * man darauf, konnte S.tileErrors nie mehr auf 0 zurückgehen und die Kopfzeile zeigte dauerhaft
   * „Kartenhintergrund lädt nicht (Netz/Dienst)“, obwohl nichts fehlte. Eine Warnung ohne Grund wird
   * im Einsatz irgendwann ignoriert – auch dann, wenn sie stimmt.
   *
   * Seit 0.9.1 folgt der Zustand den TATSÄCHLICH SICHTBAREN Kachelebenen, Overlays eingeschlossen
   * (Schummerung, Rettungspunkte): watchTiles() hängt sich an jede Ebene mit Kachel-Ereignissen, und
   * bei jedem Ebenenwechsel wird neu bewertet. Ist keine Kachelebene aktiv, gilt „kein Fehler“.
   */
  function tileLayersOnMap() {
    const out = [];
    map.eachLayer((l) => { if (l && typeof l.on === "function" && typeof l.getTileUrl === "function") out.push(l); });
    return out;
  }
  function recountTiles() {
    const act = tileLayersOnMap();
    // Keine Kachelebene sichtbar (z. B. „Ohne Hintergrund“): es gibt nichts, was nicht laden könnte.
    if (!act.length) { if (S.tileErrors) { S.tileErrors = 0; updateHeader(); } return; }
    const fehler = act.reduce((n, l) => n + (l._wbTileErrors || 0), 0);
    if (fehler !== S.tileErrors) { S.tileErrors = fehler; updateHeader(); }
  }
  function watchTiles(layer) {
    if (!layer || typeof layer.on !== "function" || typeof layer.getTileUrl !== "function" || layer._wbTileWatched) return;
    layer._wbTileWatched = true;
    layer._wbTileErrors = 0;
    layer.on("tileerror", () => { layer._wbTileErrors = (layer._wbTileErrors || 0) + 1; recountTiles(); });
    layer.on("tileload", () => { layer._wbTileErrors = 0; recountTiles(); });
  }
  for (const layer of Object.values(baseLayers)) watchTiles(layer);
  // Auch Overlays, die später hinzukommen (Schummerung, Rettungspunkte, Kachel-Overlays der Module)
  map.on("layeradd", (e) => { watchTiles(e.layer); recountTiles(); });
  map.on("layerremove", () => recountTiles());
  // Beim Wechsel des Hintergrunds beginnt die Bewertung von vorn
  // (0.9.1: dabei auch die Ortsnamen-Ebene neu bewerten – auf der topografischen Karte tritt sie
  // zurück, weil die Karte eigene Beschriftung mitbringt.)
  let basisName = "Luftbild NRW (DOP)";
  map.on("baselayerchange", (e) => {
    basisName = e.name || basisName;
    watchTiles(e.layer); if (e.layer) e.layer._wbTileErrors = 0; S.tileErrors = 0; recountTiles(); updateHeader();
    if (ortLayer && ortLayer.refresh) ortLayer.refresh();
  });
  /**
   * Hintergründe, die eigene Ortsbeschriftung mitbringen. Auf ihnen bleibt die eigene
   * Ortsnamen-Ebene stumm; zwei Namensebenen übereinander sind unlesbar (Vorgabe 0.9.1).
   */
  const BASIS_MIT_NAMEN = /Topografie|OpenStreetMap|Google/i;
  let ortLayer = null;
  baseLayers["Luftbild NRW (DOP)"].addTo(map);
  const layerCtl = L.control.layers(baseLayers, {}, { collapsed: true, position: "topright" }).addTo(map);
  L.control.zoom({ position: "bottomleft" }).addTo(map);
  L.control.scale({ imperial: false, position: "bottomleft", maxWidth: KLEINER_SCHIRM ? 70 : 100 }).addTo(map); // Handy: neben dem Zoom, sonst reicht er unter die Legende
  // Windpfeil (0.8.0) unten links ÜBER Zoom und Maßstab: Leaflet stellt in den unteren Ecken jedes
  // neue Control vor die vorhandenen, der zuletzt hinzugefügte steht also oben. Die Werkzeugleiste
  // oben links (.maptools mit #sx-box) und die Legende unten rechts bleiben unberührt.
  const WindCtl = L.Control.extend({
    options: { position: "bottomleft" },
    onAdd() {
      const div = L.DomUtil.create("div", "leaflet-control wb-wind-ctl");
      L.DomEvent.disableClickPropagation(div);
      L.DomEvent.disableScrollPropagation(div);
      S.windCtl = InteraktionUI.windControl({
        parent: div, P, openDefault: !WIND_ZU,
        getBase: () => (S.run && S.run.hours && S.run.hours[0]) || firstWeatherHour(),
        onChange: (ov, meta) => {
          S.windOv = ov;
          Protocol.add("wind_manuell", Windrose.protocolEntry(ov, { anlass: meta && meta.grund, bedienung: meta && meta.quelle }));
          refreshProtocol();
          renderWx();
          if (S.run) recalc.trigger(); // entprellt (PARAMS.interaktion.wind.debounceMs), laufende Rechnung wird abgebrochen
        },
        onReset: () => { S.windOv = Windrose.clearOverride(); },
        onSchedule: (ov, apply) => windScheduleDialog(ov, apply),
      });
      S.windCtl.progress.onAbort(() => { recalc.cancel(); S.windCtl.progress.hide(); });
      return div;
    },
  });
  map.addControl(new WindCtl());
  /** Erste Stunde der aktuellen Wetterreihe (Grundwert des Pfeils, auch ohne Prognose). */
  function firstWeatherHour() {
    try {
      const prep = Weather.prepareHours(S.wx, Date.now(), Math.max(...P.horizonsH), S.overrides);
      return prep.hours[0] || { windDirDeg: 0, windKmh: 0, gustKmh: null };
    } catch { return { windDirDeg: 0, windKmh: 0, gustKmh: null }; }
  }
  setupGoogle();

  async function setupGoogle() {
    const key = (CFG.googleMapsApiKey || "").trim();
    if (!key) return; // Ohne Key kein Umschalter
    try {
      // Google Map Tiles API (2D). Zu prüfen: Nutzungsbedingungen, Attributionsanzeige (viewport-Info).
      const r = await fetch(`https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mapType: "satellite", language: "de-DE", region: "DE" }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const gl = L.tileLayer(`https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${j.session}&key=${encodeURIComponent(key)}`, {
        maxZoom: 21, attribution: "Kartendaten © Google (nur Anzeige, keine Auswertung)",
      });
      layerCtl.addBaseLayer(gl, "Google Luftbild (nur Anzeige)");
    } catch (e) {
      $("hdr-status").textContent = `Google-Karte nicht verfügbar (${e.message}).`;
    }
  }

  const polyLayer = L.layerGroup().addTo(map);
  const drawLayer = L.layerGroup().addTo(map);
  const overlayLayer = L.layerGroup().addTo(map);
  const fuelLayer = L.layerGroup();
  const sugLayer = L.layerGroup().addTo(map);
  const waterLayer = L.layerGroup().addTo(map);
  const stationLayer = L.layerGroup().addTo(map);
  layerCtl.addOverlay(overlayLayer, "Prognose");
  layerCtl.addOverlay(sugLayer, "Vorschläge");
  layerCtl.addOverlay(waterLayer, "Wasserentnahmestellen");
  layerCtl.addOverlay(fuelLayer, "Brennstoffkarte");
  layerCtl.addOverlay(stationLayer, "Wachen");
  // Geländewind-Pfeile in eigener Ebene über der Prognose
  map.createPane("twind");
  map.getPane("twind").style.zIndex = 450;
  map.getPane("twind").classList.add("leaflet-twind-pane");
  const twindLayer = L.layerGroup();
  layerCtl.addOverlay(twindLayer, "Geländewind");

  // Schummerung: eigene Ebene unter den Prognose-Overlays
  map.createPane("hillshade");
  map.getPane("hillshade").style.zIndex = 350;
  map.getPane("hillshade").style.pointerEvents = "none";
  const shadeLayer = L.layerGroup();
  const shadeWms = L.tileLayer.wms("https://www.wms.nrw.de/geobasis/wms_nw_dgm-schummerung", {
    layers: "nw_dgm-schummerung_pan", format: "image/png", transparent: true, opacity: 0.45, maxZoom: 20, pane: "hillshade",
    attribution: `Schummerung: ${linkNRW} (dl-de/zero-2-0)`,
  });
  layerCtl.addOverlay(shadeWms, "Schummerung NRW (WMS, online)");

  function centroid(pts) {
    const n = pts.length;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  }

  // ---------------------------------------------------------------- Zeichnen
  const vxIcon = () => L.divIcon({ className: "", html: '<div class="vx-marker"></div>', iconSize: [34, 34], iconAnchor: [17, 17] });

  /** Kurze Meldung auf der Karte (0.9.9). Antippen schließt sie. Die Anleitung eines Kartenmodus steht seit 0.9.16 getrennt davon an der Leiste. */
  let mapNoteTimer = null;
  function mapNote(text, ms) {
    clearTimeout(mapNoteTimer);
    const hint = $("map-hint"), weg = () => { hint.hidden = true; };
    hint.textContent = text;
    hint.hidden = false;
    hint.onclick = weg;
    if (ms) mapNoteTimer = setTimeout(weg, ms);
  }

  function setMode(m) {
    S.mode = m;
    clearTimeout(mapNoteTimer);
    $("map-hint").hidden = true; // ältere Meldung weg: Die Karte wird gebraucht
    // „Becken hinzufügen“ (Wassermodul) und die Kartenmodi hier schließen sich gegenseitig aus
    if (m && waterUI && waterUI.addMode) waterUI.setAddMode(false);
    // 0.9.1: Beim Zeichnen muss die Werkzeugleiste offen BLEIBEN – „Letzten Punkt entfernen“ und
    // „Fläche fertig“ liegen im klappbaren Block. Sie wird deshalb aufgeklappt und das Einklappen
    // so lange gesperrt; sonst verschwände „Fläche fertig“ mitten im Zeichnen und man käme aus dem
    // Modus nicht mehr heraus. Der GESPEICHERTE Zustand bleibt unberührt und gilt wieder, sobald
    // der Zeichenmodus endet. 0.9.16: gilt für alle Kartenmodi, abgebrochen wird über den blauen Knopf.
    setToolsOpen(!!m || store.get("wb_tools_open", true) !== false, false);
    toolsToggle.disabled = !!m;
    if (m) toolsToggle.title = "Bis zum Ende der Eingabe bleibt die Werkzeugleiste offen (Abbrechen: blauer Knopf)";
    $("btn-draw").classList.toggle("active", m === "poly");
    $("btn-point").classList.toggle("active", m === "point");
    $("btn-addwater").classList.toggle("active", m === "water");
    $("btn-undo").hidden = m !== "poly";
    $("btn-finish").hidden = m !== "poly";
    const texts = {
      poly: "Mindestens 3 Eckpunkte antippen (verschiebbar), dann „Fläche fertig“.",
      point: "Zündpunkt auf der Karte antippen. Radius im Bedienfeld wählen.",
      water: "Position der Entnahmestelle antippen, danach die Art wählen.",
    };
    $("map-modus").hidden = !m;
    $("map-modus").textContent = m ? `${texts[m]} Abbrechen: blauer Knopf.` : "";
    if (m) mapwrap.dataset.modus = m; else delete mapwrap.dataset.modus;
    kartenPlatz(); // andere Knöpfe, anderer Hinweis
    map.getContainer().style.cursor = m ? "crosshair" : "";
  }

  function drawTmp() {
    drawLayer.clearLayers();
    if (!S.tmpPts.length) return;
    L.polygon(S.tmpPts, { color: "#ff3b30", weight: 3, dashArray: "6 6", fillOpacity: 0.15 }).addTo(drawLayer);
    S.tmpPts.forEach((p, k) => {
      const m = L.marker(p, { icon: vxIcon(), draggable: true, keyboard: false }).addTo(drawLayer);
      m.on("drag", (e) => { S.tmpPts[k] = [e.latlng.lat, e.latlng.lng]; drawLayer.eachLayer((l) => { if (l instanceof L.Polygon) l.setLatLngs(S.tmpPts); }); });
    });
  }

  /*
   * EIN MITTELPUNKTGRIFF STATT 24 ECKPUNKTGRIFFEN (0.9.2, Festlegung Auftraggeber 01.12.2026, C2).
   * „Zündpunkt + Radius“ erzeugt ein Vieleck mit 24 Eckpunkten. Jeder trug bis 0.9.1 einen Ziehgriff
   * .vx-marker (34 × 34 px): bei 50 m Radius liegen die Punkte 13 m auseinander, bei 10 m nur 2,6 m –
   * die Griffe überdeckten sich vollständig und verdeckten die Brandfläche.
   * ERZEUGTE Kreisfläche: ein Griff in der Mitte, mit Radius an der Beschriftung.
   *   - Griff ziehen = Kreis VERSCHIEBEN (Mittelpunkt neu). Das ist die Bedeutung eines
   *     Mittelpunktgriffs; ein Griff für zwei Dinge (verschieben und Radius) wäre nicht bedienbar.
   *   - RADIUS ändern über die vorhandene Auswahl „Startradius Zündpunkt“: sie wirkt jetzt auch auf
   *     eine bereits erzeugte Kreisfläche, nicht nur beim Setzen. Begründung: Der Radius ist eine
   *     Zahl aus einer kurzen Liste (10–200 m) – eine Auswahl trifft man am Tablet mit Handschuh
   *     zuverlässiger als eine Ziehbewegung, und die gewählte Zahl steht hinterher schwarz auf weiß.
   * HANDGEZEICHNETE Flächen behalten ihre Eckpunkte: dort sind sie die einzige Bearbeitungsart.
   * ÜBERGANG: Mit „Eckpunkte bearbeiten“ wird eine erzeugte Kreisfläche zur handgezeichneten Fläche
   *   (24 Griffe, Radiusauswahl wirkt nicht mehr). Das ist nicht umkehrbar – die Fläche ist danach
   *   kein Kreis mehr, ein „Radius“ wäre nicht definiert. Umgekehrt setzt jeder neue Zündpunkt
   *   wieder eine erzeugte Kreisfläche.
   */
  function circleLatLngs(lat, lon, r) {
    const pr = Grid.makeProjection(lat, lon);
    return Array.from({ length: 24 }, (_, k) => pr.toLatLng(Math.sin((k / 24) * 2 * Math.PI) * r, Math.cos((k / 24) * 2 * Math.PI) * r));
  }
  const ctrIcon = (r) => L.divIcon({
    className: "", iconSize: null, iconAnchor: [17, 17],
    html: `<div class="vx-marker center"><span class="r">${fmtNum(r, 0)} m</span></div>`,
  });

  function drawPoly() {
    polyLayer.clearLayers();
    if (!S.poly) { $("poly-status").textContent = "Noch keine Fläche. „Brandfläche zeichnen“ und Punkte auf der Karte antippen."; return; }
    L.polygon(S.poly, { color: "#ff1a0d", weight: 4, fillColor: "#ff1a0d", fillOpacity: 0.35 }).addTo(polyLayer);
    const kreis = S.polyCircle;
    if (kreis) {
      const m = L.marker([kreis.lat, kreis.lon], { icon: ctrIcon(kreis.r), draggable: true, keyboard: false, zIndexOffset: 400 }).addTo(polyLayer);
      m.bindTooltip(`Erzeugte Kreisfläche, Mittelpunkt. Radius ${fmtNum(kreis.r, 0)} m. Ziehen verschiebt den Kreis; den Radius ändert die Auswahl „Startradius Zündpunkt“.`);
      m.on("dragend", (e) => {
        const ll = e.target.getLatLng();
        S.polyCircle = { lat: ll.lat, lon: ll.lng, r: kreis.r };
        S.poly = circleLatLngs(ll.lat, ll.lng, kreis.r);
        savePoly(`Erzeugte Kreisfläche verschoben (Mittelpunkt ${ll.lat.toFixed(5)} / ${ll.lng.toFixed(5)}, Radius ${kreis.r} m)`);
      });
    } else {
      S.poly.forEach((p, k) => {
        const m = L.marker(p, { icon: vxIcon(), draggable: true, keyboard: false, opacity: 0.85 }).addTo(polyLayer);
        m.on("dragend", (e) => {
          S.poly[k] = [e.latlng.lat, e.latlng.lng];
          savePoly("Brandfläche bearbeitet (Punkt verschoben)");
        });
      });
    }
    const areaHa = polyAreaHa(S.poly);
    $("poly-status").innerHTML = kreis
      ? `Erzeugte <b>Kreisfläche</b>, Radius <b>${fmtNum(kreis.r, 0)} m</b>, ca. <b>${fmtNum(areaHa, 2)} ha</b>. <span class="nur-schirm">Auf der Karte ein <b>Mittelpunktgriff</b>: ziehen verschiebt den Kreis. Radius über „Startradius Zündpunkt“. Automatisch gespeichert.</span>
         <button type="button" class="btn small" id="btn-poly-vertices">Eckpunkte bearbeiten</button>`
      : `Brandfläche mit ${S.poly.length} Punkten, ca. <b>${fmtNum(areaHa, 2)} ha</b>. <span class="nur-schirm">Punkte auf der Karte verschiebbar. Automatisch gespeichert.</span>`;
    const bv = $("btn-poly-vertices");
    if (bv) bv.onclick = () => {
      S.polyCircle = null; store.del("wb_poly_circle");
      savePoly("Erzeugte Kreisfläche in eine handgezeichnete Fläche mit 24 Eckpunkten umgewandelt (Radiusauswahl wirkt darauf nicht mehr)");
    };
  }

  /** Radius einer bereits erzeugten Kreisfläche ändern (Auswahl „Startradius Zündpunkt“). */
  function setCircleRadius(r) {
    if (!S.polyCircle) return false;
    S.polyCircle = { ...S.polyCircle, r };
    S.poly = circleLatLngs(S.polyCircle.lat, S.polyCircle.lon, r);
    savePoly(`Radius der erzeugten Kreisfläche auf ${r} m geändert`);
    return true;
  }

  function polyAreaHa(pts) {
    const pr = Grid.makeProjection(...centroid(pts));
    const xy = pts.map((p) => pr.toXY(p[0], p[1]));
    let a = 0;
    for (let i = 0; i < xy.length; i++) { const j = (i + 1) % xy.length; a += xy[i][0] * xy[j][1] - xy[j][0] * xy[i][1]; }
    return Math.abs(a / 2) / 1e4;
  }

  function savePoly(logText) {
    store.set("wb_poly", S.poly);
    // 0.9.2 (C2): Merkmal „erzeugte Kreisfläche“ gehört zur Fläche und muss das Neuladen überleben,
    // sonst stünden nach dem Öffnen der Seite wieder 24 Eckpunktgriffe auf einem Kreis.
    if (S.polyCircle) store.set("wb_poly_circle", S.polyCircle); else store.del("wb_poly_circle");
    drawPoly();
    updateOffView();
    Protocol.add("brandflaeche", { text: logText, polygon: S.poly });
    refreshProtocol();
  }

  map.on("click", (e) => {
    const p = [e.latlng.lat, e.latlng.lng];
    if (S.mode === "poly") { S.tmpPts.push(p); drawTmp(); }
    else if (S.mode === "point") {
      const r = Number($("sel-radius").value);
      S.polyCircle = { lat: p[0], lon: p[1], r };
      S.poly = circleLatLngs(p[0], p[1], r);
      setMode(null);
      savePoly(`Zündpunkt mit Radius ${r} m gesetzt`);
    } else if (S.mode === "water") {
      const w = { id: `manuell/${Date.now()}`, lat: p[0], lon: p[1], kind: "manuell erfasst", source: "manuell", verified: true };
      S.manualWater.push(w);
      store.set("wb_water_manual", S.manualWater);
      Protocol.add("entnahmestelle", { aktion: "hinzugefügt", ...w });
      setMode(null);
      renderWater(); refreshProtocol();
      waterArtDialog(w.id, true); // 0.9.8: gleich nach der Art fragen; gerechnet wird nach dem Schließen (waterChanged)
    }
  });

  /*
   * WERKZEUGLEISTE EIN-/AUSKLAPPBAR (0.9.1, Festlegung Auftraggeber 29.11.2026).
   * Die Leiste `.maptools` verdeckte dauerhaft den oberen Rand der Karte. Eingeklappt bleibt das
   * SUCHFELD sichtbar und bedienbar – im Einsatz wird am häufigsten gesucht (Begründung der
   * Entscheidung steht in index.html). Der Zustand bleibt auf dem Gerät (localStorage, wie die
   * übrigen Einstellungen); Voreinstellung: ausgeklappt.
   * Klappt sich beim Zeichnen von selbst auf: „Letzten Punkt entfernen“ und „Fläche fertig“ liegen
   * im eingeklappten Block, sonst käme man aus dem Zeichenmodus nicht mehr heraus.
   */
  const toolsBtns = $("maptools-btns");
  const toolsToggle = $("btn-tools-toggle");
  let toolsOpen = store.get("wb_tools_open", true) !== false;
  function applyToolsOpen() {
    toolsBtns.hidden = !toolsOpen;
    toolsToggle.setAttribute("aria-expanded", toolsOpen ? "true" : "false");
    toolsToggle.title = toolsOpen ? "Werkzeuge einklappen (Karte freigeben; Suchfeld bleibt bedienbar)" : "Werkzeuge ausklappen (Brandfläche, Zündpunkt, Entnahmestelle, Auf Lage zoomen)";
  }
  function setToolsOpen(open, persist = true) {
    toolsOpen = !!open;
    applyToolsOpen();
    if (persist) store.set("wb_tools_open", toolsOpen);
    kartenPlatz();
  }
  toolsToggle.onclick = () => setToolsOpen(!toolsOpen);
  applyToolsOpen();

  /*
   * LEGENDE EIN-/AUSKLAPPBAR (0.9.4 A, Festlegung Auftraggeber 06.12.2026). Gleiches Muster wie die
   * Werkzeugleiste: Zustand auf dem Gerät (wb_legend_open), Voreinstellung ausgeklappt, auf dem Handy eingeklappt (0.9.10).
   * Zweiter Grund (Befund 0.9.3): Ein Fahrzeugmarker genau unter der Legende bekommt kein
   * mouseover, weil der Kasten die Maus abfängt. Eingeklappt ist die Stelle wieder erreichbar.
   * Die Teil-Legenden (#sa-legend, #w-legend) liegen IN #legend-body und klappen mit; ihr Füllen
   * und Einhängen beim Reiterwechsel ändert den Klappzustand nicht.
   */
  const legendBox = $("legend");
  const legendBody = $("legend-body");
  const legendToggle = $("btn-legend-toggle");
  let legendOpen = store.get("wb_legend_open", !KLEINER_SCHIRM) !== false;
  function applyLegendOpen() {
    legendBody.hidden = !legendOpen;
    legendBox.classList.toggle("collapsed", !legendOpen);
    legendToggle.setAttribute("aria-expanded", legendOpen ? "true" : "false");
    legendToggle.title = legendOpen ? "Legende einklappen (Karte freigeben)" : "Legende ausklappen (Farben, Konturen/Raster, Rückzugsflächen, Wasser)";
  }
  legendToggle.onclick = () => {
    legendOpen = !legendOpen;
    applyLegendOpen();
    store.set("wb_legend_open", legendOpen);
  };
  applyLegendOpen();

  /*
   * PLATZ AUF DER KARTE (0.9.16, Auftrag „Knöpfe freilegen“ vom 25.12.2026). Bis 0.9.15 rechneten Windfeld, Legende,
   * Randhinweis und Ebenenschalter mit festen Maßen und lagen je nach Fenstergröße auf Werkzeugknöpfen. Die Höhe der
   * Leiste hängt aber von Fensterbreite, Schrift und Modus ab. Deshalb wird sie gemessen:
   *   - Windfeld (--wind-hoch) und Legende (--legende-hoch) enden unter der Leiste und rollen in sich.
   *   - Eingeklappt wird das Windfeld so flach wie nötig (Klassen „flach“, „eng“ in css/interaktion.css).
   *   - In der ersten Zeile der Leiste bleibt rechts Platz für den Ebenenschalter (Klasse „zeilenende“).
   *   - Unten stehen Legende, Meldung und Zoom über der Quellenangabe (--quelle-hoch), die mit jeder Ebene wächst.
   *   - Auf einer kleinen Karte („karte-klein“) stehen die Hinweise in der Leiste statt darunter (css/app.css).
   * Reicht der Platz trotzdem nicht (Handy unter 360 px), liegt die Leiste vor dem eingeklappten Windfeld (css/interaktion.css).
   * Ausnahme: Der Wind ist von Hand gesetzt. Dann liegt das Feld vorn, „manuell überschrieben“ muss immer zu sehen sein.
   * Der Randhinweis hängt von selbst unter der Leiste und zählt für die Legende, nicht für das offene Windfeld: Das bleibt
   * gleich hoch, wenn er beim Verschieben der Karte kommt und geht. Sonst wandern Pfeil und Regler unter dem Finger.
   */
  const PLATZ = { luecke: 8, marke: 6, windMin: 100, legendeMin: 66, klein: 560 }; // px; marke: „manuell überschrieben“ ragt oben über das flache Feld; 66: Kopfzeile der Legende; klein: Kartenbreite
  const HANDY_QUER = window.matchMedia("(max-height: 520px) and (min-width: 521px)");
  const leiste = document.querySelector(".maptools"), windCtl = document.querySelector(".wb-wind-ctl"), mapwrap = document.querySelector(".mapwrap");
  const quellenangabe = map.attributionControl.getContainer();
  function kartenPlatz() {
    if (windCtl.querySelector(".dragging")) return; // der Pfeil wird gerade gezogen; nachgeholt nach dem Loslassen
    const klein = HANDY.matches || mapwrap.clientWidth < PLATZ.klein;
    mapwrap.classList.toggle("karte-klein", klein);
    mapwrap.style.setProperty("--quelle-hoch", `${quellenangabe.offsetHeight}px`);
    // Reihenfolge wie auf dem Bildschirm: Das Suchfeld steht vorn (order: -1)
    const teile = [$("sx-box"), ...leiste.querySelectorAll(klein ? ".tool, .leistenhinweis" : ".tool")].filter((e) => e.offsetWidth);
    const ersteZeile = (e) => e.offsetTop < teile[0].offsetTop + 10;
    for (const e of leiste.querySelectorAll(".zeilenende")) e.classList.remove("zeilenende");
    for (let i = teile.length - 1; i >= 0; i--) {
      if (!ersteZeile(teile[i])) continue;
      teile[i].classList.add("zeilenende");
      if (!i || ersteZeile(teile[i])) break;
      teile[i].classList.remove("zeilenende"); // rutscht mit dem Rand in die nächste Zeile: dann endet die erste davor
    }
    const unten = (e) => (e.offsetWidth ? e.getBoundingClientRect().bottom : -Infinity);
    const uLeiste = Math.max(...teile.filter((e) => e.id !== "map-offview" && e.id !== "map-modus").map(unten));
    const uModus = unten($("map-modus")), uHinweis = Math.max(uModus, unten($("map-offview")));
    // Auf der kleinen Karte stehen die Hinweise in der Leiste, also auch über dem Windfeld; sonst rechts daneben. Für das offene
    // Feld zählt davon nur die Anleitung: Der Randhinweis kommt und geht beim Verschieben (siehe oben).
    const platz = (hinweis) => unten(windCtl) - Math.max(uLeiste, klein ? hinweis : 0) - PLATZ.luecke, feld = windCtl.firstElementChild;
    mapwrap.style.setProperty("--wind-hoch", `${Math.max(PLATZ.windMin, Math.floor(platz(uModus)))}px`);
    mapwrap.style.setProperty("--legende-hoch", `${Math.max(PLATZ.legendeMin, Math.floor(unten(legendBox) - Math.max(uLeiste, uHinweis) - PLATZ.luecke))}px`);
    windCtl.classList.toggle("flach", HANDY.matches);
    windCtl.classList.toggle("eng", HANDY_QUER.matches);
    if (S.windCtl.isOpen()) return;
    if (feld.offsetHeight > platz(uHinweis)) windCtl.classList.add("flach");
    if (feld.offsetHeight > platz(uHinweis) - PLATZ.marke) windCtl.classList.add("eng");
  }
  kartenPlatz();
  if (window.ResizeObserver) { // im nächsten Bild statt sofort: Die Rechnung ändert selbst Größen
    let bild = 0;
    const neu = () => { cancelAnimationFrame(bild); bild = requestAnimationFrame(kartenPlatz); };
    const ro = new ResizeObserver(neu);
    for (const e of [leiste, windCtl, $("map-modus"), $("map-offview"), quellenangabe, map.getContainer()]) ro.observe(e);
    for (const art of ["pointerup", "pointercancel"]) windCtl.addEventListener(art, neu);
  }

  $("btn-draw").onclick = () => { if (S.mode === "poly") { setMode(null); S.tmpPts = []; drawTmp(); return; } S.tmpPts = []; drawTmp(); setMode("poly"); };
  $("btn-point").onclick = () => setMode(S.mode === "point" ? null : "point");
  // 0.9.2 (C2): Die Auswahl wirkt jetzt auch auf eine BEREITS erzeugte Kreisfläche – sie ist dort
  // der Weg, den Radius zu ändern (statt 24 Eckpunktgriffen). Auf handgezeichnete Flächen wirkt sie
  // nicht; dort gilt sie wie bisher nur für den nächsten Zündpunkt.
  $("sel-radius").addEventListener("change", () => {
    if (setCircleRadius(Number($("sel-radius").value))) { refreshProtocol(); updateOffView(); }
  });
  $("btn-addwater").onclick = () => setMode(S.mode === "water" ? null : "water");
  // „Auf Lage zoomen“ (0.9.1): bewusster Ersatz für das automatische Einpassen nach jeder
  // Neuberechnung. Nur hier und im Hinweis am Kartenrand setzt die App den Ausschnitt selbst.
  $("btn-fit").onclick = () => { if (zoomToLage()) Protocol.add("kartenansicht", { text: "Ansicht auf die Lage gesetzt (Knopf)" }), refreshProtocol(); };
  $("btn-offview-fit").onclick = () => { if (zoomToLage()) Protocol.add("kartenansicht", { text: "Ansicht auf die Lage gesetzt (Hinweis am Kartenrand)" }), refreshProtocol(); };
  // Der Hinweis „Lage setzt sich außerhalb fort“ folgt jedem Verschieben und Zoomen des Anwenders.
  map.on("moveend zoomend", () => updateOffView());
  $("btn-undo").onclick = () => { S.tmpPts.pop(); drawTmp(); };
  $("btn-finish").onclick = () => {
    if (S.tmpPts.length < 3) { $("map-modus").textContent = "Mindestens 3 Punkte setzen."; return; }
    S.poly = S.tmpPts.slice(); S.tmpPts = []; drawTmp(); setMode(null);
    S.polyCircle = null; // handgezeichnet: Eckpunkte sind hier die einzige Bearbeitungsart (0.9.2 C2)
    savePoly("Brandfläche gezeichnet");
  };
  $("btn-clear").onclick = () => {
    S.poly = null; S.polyCircle = null; S.tmpPts = []; drawTmp(); store.del("wb_poly"); store.del("wb_poly_circle"); drawPoly();
    overlayLayer.clearLayers(); sugLayer.clearLayers();
    // Lage zurücksetzen (0.9.1): Mit der Brandfläche verfallen Prognose UND Vorschläge. Sonst blieben
    // Fahrzeugvorschläge und der Grundschutz an den Gerätehäusern stehen, obwohl es keine Lage mehr
    // gibt (Festlegung 29.11.2026: kein Grundschutz ohne gerechnete Prognose).
    S.run = null; S.runB = null; S.sug = null; S.rollen = null; S.sa = null; S.lageBounds = null;
    S.sugState = { locked: new Map(), excluded: new Set() };
    $("results").innerHTML = ""; $("suggestions").innerHTML = "";
    if (S.manual) { S.manual.recheck(); renderManualList(); } // ohne Prognose kein „Sicherheitsannahmen erfüllt“ (0.9.13)
    computeSafeAreas();
    renderVehicleMarkers(); renderStations(); renderVehicles(); renderGsPanel();
    renderWater(); updateOffView(); updateHeader();
    Protocol.add("brandflaeche", { text: "Brandfläche gelöscht, Prognose und Vorschläge zurückgesetzt" }); refreshProtocol();
  };
  // ---------------------------------------------------------------- Wetter
  function wxLocation() {
    if (S.poly) return centroid(S.poly);
    const c = map.getCenter(); return [c.lat, c.lng];
  }
  $("btn-wx").onclick = async () => {
    const [lat, lon] = wxLocation();
    $("wx-status").innerHTML = msg("", "Lade Wetter von Open-Meteo …");
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
      S.wx = await Weather.fetchOpenMeteo(lat, lon, CFG.openMeteoUrl, ctl.signal);
      clearTimeout(to);
      store.set("wb_wx", S.wx);
      Protocol.add("wetter", { quelle: S.wx.source, abgerufen: new Date(S.wx.fetchedAt).toISOString(), lat: S.wx.lat, lon: S.wx.lon });
    } catch (e) {
      const cached = store.get("wb_wx", null);
      $("wx-status").innerHTML = msg("err", `Wetter konnte nicht geladen werden (${esc(e.name === "AbortError" ? "Zeitüberschreitung" : e.message)}). ${cached ? "Zuletzt geladene Daten werden weiter verwendet (Alter beachten)." : "Bitte Werte manuell eingeben oder Beispieldaten verwenden."}`);
      Protocol.add("wetter", { fehler: String(e.message || e) });
      refreshProtocol(); renderWx(true); return;
    }
    refreshProtocol(); renderWx();
  };
  $("btn-wx-sample").onclick = () => {
    S.wx = Weather.sampleWeather(Date.now());
    store.set("wb_wx", S.wx);
    Protocol.add("wetter", { quelle: S.wx.source, hinweis: "Beispieldaten aktiviert" });
    refreshProtocol(); renderWx();
  };
  const OV_KEYS = ["windKmh", "windDirDeg", "gustKmh", "tempC", "rh", "rain24", "rain72"];
  for (const k of OV_KEYS) {
    const el = $(`ov-${k}`);
    if (S.overrides[k] !== undefined && S.overrides[k] !== null) el.value = S.overrides[k];
    el.addEventListener("change", () => {
      const v = el.value.trim();
      if (v === "") delete S.overrides[k]; else S.overrides[k] = Number(v);
      store.set("wb_overrides", S.overrides);
      Protocol.add("wetter_ueberschreibung", { feld: k, wert: v === "" ? null : Number(v) });
      refreshProtocol(); renderWx();
    });
  }
  $("btn-ov-clear").onclick = () => {
    S.overrides = {}; store.set("wb_overrides", S.overrides);
    for (const k of OV_KEYS) $(`ov-${k}`).value = "";
    Protocol.add("wetter_ueberschreibung", { text: "alle Überschreibungen gelöscht" }); refreshProtocol(); renderWx();
  };

  function renderWx(keepStatus) {
    const now = Date.now();
    const prep = Weather.prepareHours(S.wx, now, Math.max(...P.horizonsH), S.overrides);
    const parts = [];
    if (S.wx) {
      const age = Weather.ageHours(S.wx, now);
      const cls = S.wx.kind === "sample" ? "err" : age > P.weather.maxAgeH ? "err" : "ok";
      parts.push(msg(cls, `${S.wx.kind === "sample" ? '<b class="tag">Beispieldaten</b>' : '<b class="tag">aktiv</b>'}Quelle: <b>${esc(S.wx.source)}</b>, abgerufen ${fmtTime(S.wx.fetchedAt)} (vor ${fmtNum(age * 60, 0)} min).${age > P.weather.maxAgeH ? ` <br>WARNUNG: Wetterdaten älter als ${P.weather.maxAgeH} h.` : ""}`));
    } else parts.push(msg("warn", "Keine Wetterdaten. Laden, Beispieldaten wählen oder alle Werte manuell eingeben."));
    if (prep.missing.length) parts.push(msg("warn", `Für ${prep.missing.length} Stunde(n) fehlen Werte; nächstliegender Wert wird verwendet.`));
    const ov = Object.keys(S.overrides);
    if (ov.length) parts.push(msg("", `Manuell überschrieben: ${ov.map((k) => labelOf(k)).join(", ")}.`));
    // Windpfeil/Zeitplan (0.8.0): dieselbe Kennzeichnung wie das Bedienfeld („*“ je Stunde).
    // Der Pfeil bekommt den ECHTEN Wert der ersten Stunde als Grundwert (vor der Überschreibung),
    // damit er ohne Überschreibung das geladene Wetter zeigt.
    if (S.windCtl && prep.hours[0]) S.windCtl.setBase(prep.hours[0]);
    const windOv = Windrose.applyOverride(prep.hours, S.windOv, { holdAfterLast: true });
    prep.hours = windOv.hours;
    const windManual = windOv.info.manual;
    if (windManual) parts.push(msg("warn", `<b>Wind manuell überschrieben</b> (Windpfeil unten links): ${esc(Windrose.overrideText(S.windOv))}. Mit „Zurück auf echtes Wetter“ aufheben.`));
    if (!keepStatus) $("wx-status").innerHTML = parts.join("");
    else $("wx-status").innerHTML += parts.join("");
    const t = $("wx-table");
    const cell = (r, k, d) => `<td class="num${r.overridden.includes(k) ? " ov" : ""}">${fmtNum(r[k], d)}${r.overridden.includes(k) ? "*" : ""}</td>`;
    t.innerHTML = `<thead><tr><th>Zeit</th><th class="num">Wind km/h</th><th class="num">aus °</th><th class="num">Böen</th><th class="num">°C</th><th class="num">rF %</th><th class="num">Regen 24 h</th></tr></thead><tbody>` +
      prep.hours.map((r) => `<tr><td>${fmtHour(r.t)}</td>${cell(r, "windKmh", 0)}${cell(r, "windDirDeg", 0)}${cell(r, "gustKmh", 0)}${cell(r, "tempC", 1)}${cell(r, "rh", 0)}${cell(r, "rain24", 1)}</tr>`).join("") +
      `</tbody>` + (ov.length || windManual ? `<caption class="small muted" style="caption-side:bottom;text-align:left">* manuell überschrieben${windManual ? " (Wind: Pfeil/Zeitplan)" : ""}</caption>` : "");
    updateHeader();
  }
  function labelOf(k) {
    return { windKmh: "Wind", windDirDeg: "Windrichtung", gustKmh: "Böen", tempC: "Temperatur", rh: "rel. Feuchte", rain24: "Regen 24 h", rain72: "Regen 72 h" }[k] || k;
  }

  // ---------------------------------------------------------------- Trockenheit / Vorgeschichte (0.9.0)
  // Zweiter Open-Meteo-Abruf mit past_days (30-60 Tage). js/weather.js bleibt unverändert; der
  // Rechenkern (js/fuelhistory.js) liefert Basisfeuchten je Stunde, FWI-Kennzahlen und begrenzte
  // Kopplungsfaktoren. Die Feuchtekorrektur nach Exposition (js/terrain.js) wirkt DANACH.
  const FP = P.trockenheit || window.FUELHISTORY_PARAMS || null;
  let fhUi = null;

  /** Bisherige Herleitung der Feuchte (Gleichgewichtsfeuchte + Regenzuschlag) als Bezug für die
   *  Begrenzung der Vorgeschichte (± %-Punkte je Klasse). null = kein Wetter vorhanden. */
  function legacyMoisture(hour) {
    const w = hour || firstWeatherHour();
    if (!w || !Number.isFinite(w.tempC) || !Number.isFinite(w.rh)) return null;
    const d = FireModel.deadMoisture({ ...w, rain24: w.rain24 || 0, rain72: w.rain72 || 0 }, P.moisture);
    return { d1: d.d1, d10: d.d10, d100: d.d100, lh: P.moisture.liveHerb, lw: P.moisture.liveWoody };
  }

  function ensureFuelHistoryUI() {
    if (fhUi || !FP || !window.FuelHistoryUI) return fhUi;
    fhUi = FuelHistoryUI.create({
      panel: $("trockenheit-panel"), FP, options: S.fhOpt,
      onLoad: (opt) => { setFhOpt(opt); ladeVorgeschichte(true); },
      // Schalter/Vortage/Ersatzeingabe geändert: neu auswerten, Abruf nur aus dem Zwischenspeicher
      onChange: (opt) => { setFhOpt(opt); ladeVorgeschichte(false); },
    });
    return fhUi;
  }
  function setFhOpt(opt) {
    S.fhOpt = { enabled: !!opt.enabled, pastDays: Number(opt.pastDays) || FP.abruf.pastDaysDefault, manual: opt.manual || null };
    store.set("wb_fh_opt", S.fhOpt);
  }

  /** Vorgeschichte laden (force = neuer Abruf, sonst Zwischenspeicher) und auswerten. */
  async function ladeVorgeschichte(force) {
    if (!FP || !window.FuelHistory) return null;
    ensureFuelHistoryUI();
    const [lat, lon] = wxLocation();
    if (fhUi) fhUi.setBusy(`Lade Vorgeschichte (${S.fhOpt.pastDays} Tage, Open-Meteo past_days) …`);
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), FP.abruf.timeoutMs);
    try {
      S.fh = await FuelHistory.load({
        lat, lon, FP, store: window.localStorage, force: !!force, signal: ctl.signal,
        enabled: S.fhOpt.enabled, pastDays: S.fhOpt.pastDays, manual: S.fhOpt.manual,
        legacy: legacyMoisture(null),
      });
    } catch (e) {
      // Kein erfundener Wert: Zustand ohne Vorgeschichte, Grund wird angezeigt und protokolliert.
      S.fh = FuelHistory.compute({ hist: null, FP, enabled: S.fhOpt.enabled, pastDays: S.fhOpt.pastDays, legacy: legacyMoisture(null) });
      S.fh.notes = [`Abruf gescheitert: ${e && e.name === "AbortError" ? "Zeitüberschreitung" : (e && e.message) || e}`];
    } finally { clearTimeout(to); }
    if (fhUi) fhUi.setState(S.fh);
    renderFhHint();
    protokollTrockenheit();
    return S.fh;
  }

  /** Zusammenfassung über dem Bedienfeld: Quelle, Zeitstempel, Datenalter, Einstufung, Vortage. */
  function renderFhHint() {
    const box = $("trockenheit-hinweis");
    if (!box) return;
    const st = S.fh;
    if (!FP) { box.innerHTML = msg("warn", "Modul „Trockenheit“ nicht geladen."); return; }
    if (!st) { box.innerHTML = msg("warn", "Vorgeschichte noch nicht geladen: die Brennstofffeuchte wird wie bisher nur aus dem Einsatztagwetter abgeleitet (Gleichgewichtsfeuchte + Regenzuschlag)."); return; }
    const ageH = st.fetchedAt ? (Date.now() - st.fetchedAt) / 3600000 : null;
    const alter = ageH === null ? "–" : `${fmtNum(ageH, 1)} h`;
    if (!st.enabled) {
      box.innerHTML = msg("warn", `Schalter „Vorgeschichte einbeziehen“ ist <b>aus</b>: Rechnung wie ohne dieses Modul (Vergleichsrechnung).`);
      return;
    }
    if (!st.active) {
      box.innerHTML = msg("err", `<b>Keine Wettervorgeschichte</b> (${esc(st.source)}). Es werden <b>keine Ersatzwerte erfunden</b>: die Feuchte bleibt bei der bisherigen Herleitung, das Unsicherheitsband der Feuchte wird auf × ${fmtNum(FP.kopplung.ensemble.fallbackFaktor, 1)} verbreitert. Manuelle Ersatzeingabe unten möglich.`);
      return;
    }
    const f = st.fwi && st.fwi.last ? st.fwi.last : {};
    const lv = st.level || {};
    const cls = ageH !== null && ageH > FP.abruf.cacheWarnAgeH ? "err" : ageH !== null && ageH > FP.abruf.cacheMaxAgeH ? "warn" : "ok";
    const d = st.dead.current;
    box.innerHTML = msg(cls, `<b class="tag">${esc(lv.ampel === "gruen" ? "grün" : lv.ampel || "?")}</b>`
      + `Trockenheit <b>${esc(lv.label || "unbekannt")}</b>, FWI ${fmtNum(f.fwi, 1)} (BUI ${fmtNum(f.bui, 0)}, DC ${fmtNum(f.dc, 0)}) · `
      + `<b>${fmtNum(st.pastDaysGenutzt, 0)} Vortage</b> ausgewertet (${fmtNum(st.hours, 0)} Stundenwerte, ${fmtNum(st.fwiTage, 0)} Mittagswerte) · `
      + `Quelle ${esc(st.source)}, abgerufen ${st.fetchedAt ? fmtTime(st.fetchedAt) : "–"}, <b>Datenalter ${alter}</b>`
      + `${ageH !== null && ageH > FP.abruf.cacheWarnAgeH ? ` – <b>veraltet</b> (Grenze ${FP.abruf.cacheWarnAgeH} h), neu laden` : ""} · `
      + `Basisfeuchte 1 h/10 h/100 h ${fmtNum(d.d1, 1)} / ${fmtNum(d.d10, 1)} / ${fmtNum(d.d100, 1)} %`
      + `${S.run && (!S.run.trockenheit || S.run.trockenheit.state !== st) ? " · <b>„Prognose berechnen“ wiederholen</b>, damit diese Vorgeschichte in das Ergebnis eingeht." : ""}`);
  }

  /** Protokolleintrag „trockenheit“: Indexwerte, Vortage, Datenalter, Kopplung, Quellenlage. */
  function protokollTrockenheit() {
    const st = S.fh;
    if (!st) return;
    const f = st.active && st.fwi && st.fwi.last ? st.fwi.last : null;
    const cf = st.coupling || {};
    const r1 = (v, n = 1) => (Number.isFinite(v) ? +v.toFixed(n) : null);
    Protocol.add("trockenheit", {
      quelle: st.source, art: st.kind, schalter_ein: !!st.enabled, ausgewertet: !!st.active,
      vortage_angefragt: st.pastDaysAngefragt,
      vortage_ausgewertet: st.active ? r1(st.pastDaysGenutzt) : 0,
      stundenwerte: st.hours || 0, mittagswerte: st.fwiTage || 0,
      abgerufen: st.fetchedAt ? new Date(st.fetchedAt).toISOString() : null,
      datenalter_h: st.fetchedAt ? r1((Date.now() - st.fetchedAt) / 3600000) : null,
      ffmc: f ? r1(f.ffmc) : null, dmc: f ? r1(f.dmc) : null, dc: f ? r1(f.dc) : null,
      isi: f ? r1(f.isi) : null, bui: f ? r1(f.bui) : null, fwi: f ? r1(f.fwi) : null,
      ampel: st.level ? st.level.ampel : null, einstufung: st.level ? st.level.label : null,
      hinweise_ampel: st.level ? st.level.hinweise : [],
      feuchte_1h_pct: st.active ? r1(st.dead.current.d1) : null,
      feuchte_10h_pct: st.active ? r1(st.dead.current.d10) : null,
      feuchte_100h_pct: st.active ? r1(st.dead.current.d100) : null,
      feuchte_ffmc_schicht_pct: st.active ? r1(st.ffmcFeuchte) : null,
      lebendfeuchte_kraut_pct: st.active ? r1(st.live.lh, 0) : null,
      lebendfeuchte_gehoelz_pct: st.active ? r1(st.live.lw, 0) : null,
      tage_seit_regen: st.active ? { "1mm": st.stats.tageSeitRegen[1], "5mm": st.stats.tageSeitRegen[5] } : null,
      niederschlag_mm: st.active ? { "7": r1(st.stats.summen[7].mm), "30": r1(st.stats.summen[30].mm), "60": r1(st.stats.summen[60].mm) } : null,
      laengste_trockenstrecke_tage: st.active ? st.stats.maxTrockenstrecke : null,
      duerre_anteil: r1(cf.duerreAnteil || 0, 2), faktor_reaktionsintensitaet: r1(cf.irFaktor || 1, 3),
      faktor_ensemble_feuchte: r1(cf.ensembleFaktor || 1, 2), vergilbt_anteil: r1(cf.curingAnteil || 0, 2),
      begrenzt: cf.begrenzt || [],
      fwi_startwerte: st.active && st.fwi ? st.fwi.start : null,
      parameterversion: FP ? FP.version : null, app_version: P.version,
      warnungen: st.warnings || [], hinweise: st.notes || [],
      quellenlage: "Brennstofffeuchte: Gleichgewichtsfeuchte nach Simard (1968) + exponentielle Annäherung (Zeitkonstanten 1/10/100 h); Regenbenetzung EIGENE ANNAHME. FWI-System nach Van Wagner (1987), gegen xclim geprüft. Klassengrenzen wie bei EFFIS gebräuchlich (Primärquelle nicht eingesehen). KEINE amtliche Waldbrandgefahrenstufe (DWD-WBI nicht angebunden).",
    });
    refreshProtocol();
  }

  /**
   * Hinweis, wenn der Wind in Flammenhöhe die Grenze von Rothermel (1972) übersteigt (0.9.5 B).
   * "keine" (Voreinstellung wie behave): Rate dort eher überschätzt; "rothermel1972": eher unterschätzt.
   */
  function windLimitWarning(wl) {
    if (!wl || !wl.klassen || !wl.klassen.length) return null;
    const namen = wl.klassen.map((k) => `„${(P.fuelClasses[k] && P.fuelClasses[k].label) || k}“`).join(", ");
    const std = wl.stunden.length === 1 ? `Stunde ${wl.stunden[0] + 1}` : `${wl.stunden.length} Stunden`;
    return wl.mode === "rothermel1972"
      ? `Starker Wind (${std}): Für ${namen} ist die Ausbreitung durch die Windbegrenzung nach Rothermel (1972) gedeckelt – sie kann unterschätzt sein.`
      : `Starker Wind (${std}): Für ${namen} liegt der Wind über der Grenze nach Rothermel (1972). Gerechnet ohne Windbegrenzung (wie die Referenz behave) – die Ausbreitung kann dort überschätzt sein.`;
  }

  /** Basisfeuchte je Prognosestunde und Dürre-Faktoren für FireModel.runEnsemble. */
  function droughtForHours(hours, warnings) {
    const out = { aktiv: false, grund: "", moistureSeries: null, drought: null, legacy: null, state: S.fh || null };
    if (!FP || !window.FuelHistory) { out.grund = "Modul nicht geladen"; return out; }
    const st = S.fh;
    if (!st) {
      out.grund = "Vorgeschichte nicht geladen";
      if (warnings) warnings.push("Vorgeschichte/Trockenheit nicht geladen: Brennstofffeuchte wie bisher aus dem Einsatztagwetter (Gleichgewichtsfeuchte + Regenzuschlag).");
      return out;
    }
    if (!st.enabled) { out.grund = "Schalter „Vorgeschichte einbeziehen“ aus"; return out; }
    const legacy = legacyMoisture(hours[0]);
    out.legacy = legacy;
    if (!st.active) {
      out.grund = `keine Vorgeschichte (${st.source})`;
      // Keine erfundenen Werte: Feuchte bleibt bei der bisherigen Herleitung, nur das
      // Unsicherheitsband wird breiter (ANNAHME, docs/assumptions.md).
      out.drought = { irFaktor: 1, ensembleFaktor: FP.kopplung.ensemble.fallbackFaktor };
      if (warnings) warnings.push(`Keine Wettervorgeschichte (${st.source}): Feuchte wie bisher gerechnet, Unsicherheitsband der Feuchte × ${fmtNum(FP.kopplung.ensemble.fallbackFaktor, 1)}.`);
      return out;
    }
    out.moistureSeries = FuelHistory.baseMoistureForHours(st, hours, FP, legacy);
    out.drought = st.coupling && st.coupling.active ? st.coupling : null;
    out.aktiv = !!(out.moistureSeries && out.drought);
    out.grund = out.aktiv ? "" : "Kopplung nicht aktiv";
    if (warnings) {
      const ageH = st.fetchedAt ? (Date.now() - st.fetchedAt) / 3600000 : null;
      if (ageH !== null && ageH > FP.abruf.cacheWarnAgeH) warnings.push(`Vorgeschichte ist ${fmtNum(ageH, 1)} h alt (Grenze ${FP.abruf.cacheWarnAgeH} h) – neu laden.`);
      if (st.kind === "manuell") warnings.push("Vorgeschichte aus MANUELLER ERSATZEINGABE (synthetische Reihe, kein echtes Wetter).");
      if (st.kind === "demo") warnings.push("Vorgeschichte aus einem SYNTHETISCHEN Szenario (kein echtes Wetter).");
      for (const b of (st.coupling && st.coupling.begrenzt) || []) warnings.push(`Vorgeschichte begrenzt – ${b}`);
    }
    return out;
  }

  /** Ein Satz für Ergebnisblock und Export: womit gerechnet wurde. */
  function droughtText(t) {
    if (!t || !t.state) return "<b>nicht geladen</b> – Feuchte wie bisher (Gleichgewichtsfeuchte + Regenzuschlag)";
    const st = t.state;
    if (!t.aktiv) return `<b>aus</b> (${esc(t.grund)})${t.drought ? `, Unsicherheitsband der Feuchte × ${fmtNum(t.drought.ensembleFaktor, 1)}` : ""} – Feuchte wie bisher`;
    const f = st.fwi.last || {};
    const m = t.moistureSeries[0] || {};
    return `<b>aktiv</b> – ${fmtNum(st.pastDaysGenutzt, 0)} Vortage (${esc(st.source)}, Datenalter ${st.fetchedAt ? fmtNum((Date.now() - st.fetchedAt) / 3600000, 1) : "–"} h), `
      + `FWI ${fmtNum(f.fwi, 1)} (${esc(st.level.label)}, Ampel ${esc(st.level.ampel === "gruen" ? "grün" : st.level.ampel)}), FFMC ${fmtNum(f.ffmc, 1)} / DMC ${fmtNum(f.dmc, 0)} / DC ${fmtNum(f.dc, 0)} / BUI ${fmtNum(f.bui, 0)}; `
      + `Basisfeuchte 1 h/10 h/100 h ${fmtNum(m.d1, 1)} / ${fmtNum(m.d10, 1)} / ${fmtNum(m.d100, 1)} %, Lebendfeuchte Kraut ${fmtNum(st.live.lh, 0)} % (Annahme); `
      + `Faktor Reaktionsintensität ×${fmtNum(t.drought.irFaktor, 2)}, Spannweite Feuchte ×${fmtNum(t.drought.ensembleFaktor, 2)}. `
      + `Keine amtliche Waldbrandgefahrenstufe; FWI für kanadische Nadelwälder kalibriert (siehe „Grenzen“).`;
  }

  /** Kennzahlen der Trockenheit für Protokoll und GeoJSON-Export (flach, ohne Reihen). */
  function droughtExportProps() {
    const st = S.fh;
    if (!FP || !st) return { trockenheit: "nicht geladen (Feuchte wie bisher)" };
    if (!st.enabled) return { trockenheit: "Schalter aus (Feuchte wie bisher)" };
    if (!st.active) return { trockenheit: `keine Vorgeschichte: ${st.source}`, trockenheit_vortage: 0 };
    const f = st.fwi.last || {};
    const r1 = (v, n = 1) => (Number.isFinite(v) ? +v.toFixed(n) : null);
    return {
      trockenheit: `${st.level.label} (Ampel ${st.level.ampel === "gruen" ? "grün" : st.level.ampel})`,
      trockenheit_quelle: st.source, trockenheit_art: st.kind,
      trockenheit_vortage: r1(st.pastDaysGenutzt),
      trockenheit_abgerufen: st.fetchedAt ? new Date(st.fetchedAt).toISOString() : null,
      trockenheit_datenalter_h: st.fetchedAt ? r1((Date.now() - st.fetchedAt) / 3600000) : null,
      fwi: r1(f.fwi), ffmc: r1(f.ffmc), dmc: r1(f.dmc), dc: r1(f.dc), isi: r1(f.isi), bui: r1(f.bui),
      feuchte_1h_pct: r1(st.dead.current.d1), feuchte_10h_pct: r1(st.dead.current.d10), feuchte_100h_pct: r1(st.dead.current.d100),
      lebendfeuchte_kraut_pct: r1(st.live.lh, 0), lebendfeuchte_gehoelz_pct: r1(st.live.lw, 0),
      tage_seit_regen_1mm: st.stats.tageSeitRegen[1] ? st.stats.tageSeitRegen[1].tage : null,
      niederschlag_30d_mm: r1(st.stats.summen[30].mm),
      faktor_reaktionsintensitaet: r1(st.coupling.irFaktor, 3),
      faktor_ensemble_feuchte: r1(st.coupling.ensembleFaktor, 2),
      trockenheit_hinweis: "FWI nach Van Wagner (1987), Klassengrenzen wie EFFIS (zu prüfen), Feuchtemodell und Kopplung sind Annahmen. KEINE amtliche Waldbrandgefahrenstufe.",
    };
  }

  // ---------------------------------------------------------------- OSM
  const selFuel = $("sel-fuel");
  for (const k of CLASS_LIST) {
    const c = P.fuelClasses[k];
    if (!c.model) continue;
    const o = document.createElement("option");
    o.value = k; o.textContent = `${c.label} (${P.fuelModels[c.model].name})`;
    selFuel.appendChild(o);
  }
  selFuel.value = store.get("wb_fuel_fallback", "nadelwald");
  selFuel.onchange = () => { store.set("wb_fuel_fallback", selFuel.value); Protocol.add("brennstoff", { ersatzbrennstoff: selFuel.value }); refreshProtocol(); };

  function domainBounds() {
    if (!S.poly) return null;
    const [lat, lon] = centroid(S.poly);
    return Grid.makeGrid(lat, lon, P.grid.halfSizeM, P.grid.cellM, CLASS_LIST).bounds;
  }
  $("btn-osm").onclick = async () => {
    const b = domainBounds();
    if (!b) { $("osm-status").innerHTML = msg("err", "Zuerst die Brandfläche einzeichnen. Das Rechengebiet richtet sich nach ihr."); return; }
    $("osm-status").innerHTML = msg("", "Lade OSM-Daten (Overpass) für das Rechengebiet 10 × 10 km … das kann bis zu einer Minute dauern.");
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 100000);
      const json = await Osm.fetchOsm(b, CFG.overpassUrl, ctl.signal);
      clearTimeout(to);
      setOsm(json, b, "Overpass API");
    } catch (e) {
      $("osm-status").innerHTML = msg("err", `OSM-Daten nicht verfügbar (${esc(e.name === "AbortError" ? "Zeitüberschreitung" : e.message)}). Es wird mit dem Ersatz-Brennstoff ohne Barrieren gerechnet.`);
      Protocol.add("osm", { fehler: String(e.message || e) }); refreshProtocol();
    }
  };
  function setOsm(json, bounds, source) {
    S.osm = { json, bounds, source, loadedAt: Date.now(), timestamp: json.osm3s?.timestamp_osm_base || null };
    const n = (json.elements || []).length;
    const wpr = Osm.waterPointsOf(json);
    const wp = wpr.waterPoints.length;
    // 0.9.3 (Punkt D): Punkte mit unbrauchbarer Koordinate werden verworfen – und das wird gesagt,
    // statt sie stillschweigend als NaN weiterzugeben.
    const wpv = wpr.verworfen ? ` ${wpr.verworfen} Punkt(e) ohne brauchbare Koordinate verworfen.` : "";
    $("osm-status").innerHTML = msg("ok", `<b class="tag">aktiv</b>OSM-Daten: ${n} Elemente (${esc(source)}), davon ${wp} mögliche Wasserentnahmestellen, Datenstand ${esc(S.osm.timestamp || "unbekannt")}.${wpv} Nicht verifiziert.`);
    Protocol.add("osm", { quelle: source, elemente: n, entnahmestellen: wp, verworfene_punkte: wpr.verworfen || 0, datenstand: S.osm.timestamp });
    // Fehlerbehebung 0.9.1 (B): Entnahmestellen erscheinen sofort nach „OSM laden“, nicht erst
    // nach der ersten Prognoseberechnung.
    renderWater();
    refreshProtocol();
  }

  // ---------------------------------------------------------------- Geländemodell (DGM)
  function initDem() {
    if (window.__INLINE_DGM) {
      // Einzeldatei-Vorschau: DGM eingebettet (Base64)
      try { S.dem = Dem.fromBase64(window.__INLINE_DGM.meta, window.__INLINE_DGM.b64); } catch (e) { S.demError = String(e.message || e); }
      S.demPromise = Promise.resolve();
      afterDem();
      return;
    }
    S.demPromise = Dem.load(asset(P.dem.url)).then(({ dem, error }) => { S.dem = dem; S.demError = error; afterDem(); });
  }
  function afterDem() {
    const d = Dem.describe(S.dem);
    if (S.dem) {
      const st = S.dem.meta.stats || {};
      $("dem-status").innerHTML = msg("ok", `<b class="tag">aktiv</b>Geländemodell: <b>DGM1 NRW</b>, auf ca. 25 m gemittelt (offline). Stand ${esc(d.stand)}, abgerufen ${fmtTime(d.abgerufen)}. Höhen ${fmtNum(st.min_m, 0)}–${fmtNum(st.max_m, 0)} m. Quelle: ${esc(S.dem.meta.attribution)}. Hangneigung vereinfacht berücksichtigt.`);
      $("chk-shade").disabled = false;
      layerCtl.addOverlay(shadeLayer, "Schummerung DGM (offline)");
      Protocol.add("gelaende", { text: "Geländemodell geladen", ...d });
    } else {
      $("dem-status").innerHTML = msg("warn", `Kein Geländemodell (${esc(S.demError || "nicht geladen")}). <b>Hangneigung wird nicht berücksichtigt.</b> Erzeugen mit <code>tools/build-dgm.py</code>.`);
      Protocol.add("gelaende", { fehler: S.demError, hinweis: "Hangneigung nicht berücksichtigt" });
    }
    refreshProtocol();
  }
  function buildShade() {
    if (S.shadeBuilt || !S.dem) return;
    const hs = Dem.hillshadeRGBA(S.dem, P.dem.hillshade);
    const cv = document.createElement("canvas"); cv.width = hs.width; cv.height = hs.height;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(hs.width, hs.height); img.data.set(hs.rgba); ctx.putImageData(img, 0, 0);
    const m = S.dem.meta;
    // Reguläres lat/lon-Raster: lineare Streckung in Web Mercator, Lagefehler in der Mitte ca. 10 m
    L.imageOverlay(cv.toDataURL(), [[m.south, m.west], [m.north, m.east]], { pane: "hillshade", className: "wb-shade", interactive: false, opacity: 1, attribution: `Gelände: ${linkNRW} (DGM1, dl-de/zero-2-0)` }).addTo(shadeLayer);
    S.shadeBuilt = true;
  }
  function setShade(on) {
    if (on && S.dem) { buildShade(); if (!map.hasLayer(shadeLayer)) shadeLayer.addTo(map); }
    else if (map.hasLayer(shadeLayer)) map.removeLayer(shadeLayer);
    $("chk-shade").checked = !!(on && S.dem);
    store.set("wb_shade", !!on);
  }
  $("chk-shade").onchange = () => setShade($("chk-shade").checked);
  map.on("overlayadd", (e) => { if (e.layer === shadeLayer) setShade(true); });
  map.on("overlayremove", (e) => { if (e.layer === shadeLayer) setShade(false); });

  // ---------------------------------------------------------------- Prognose
  function buildInputs(scenario) {
    const errors = [], warnings = [];
    if (!S.poly || S.poly.length < 3) errors.push("Keine Brandfläche eingezeichnet.");
    const now = Date.now();
    const prep = Weather.prepareHours(S.wx, now, Math.max(...P.horizonsH), S.overrides);
    if (prep.incomplete) errors.push("Wetterdaten unvollständig: Wind, Windrichtung, Temperatur und rel. Feuchte werden benötigt (laden, Beispieldaten oder manuell eingeben).");
    if (errors.length) return { errors };
    let hours = prep.hours.map((r) => ({ ...r, rain24: r.rain24 ?? 0, rain72: r.rain72 ?? 0 }));
    // Manuelle Windüberschreibung (Windpfeil + Zeitplan, 0.8.0). row.overridden ist dasselbe Feld,
    // das die Wettertabelle schon mit „*“ kennzeichnet; zusätzlich steht row.windSource bereit.
    const wind = Windrose.applyOverride(hours, S.windOv, { holdAfterLast: true });
    hours = wind.hours;
    if (wind.info.manual) warnings.push(`Wind manuell überschrieben: ${Windrose.overrideText(S.windOv)}.`);
    if (scenario) {
      hours = hours.map((r) => {
        const o = { ...r };
        if (scenario.fixDir !== null) o.windDirDeg = scenario.fixDir;
        o.windDirDeg = (((o.windDirDeg + scenario.dDir) % 360) + 360) % 360;
        o.windKmh = o.windKmh * scenario.speed;
        o.rh = Math.max(1, Math.min(100, o.rh + scenario.drh));
        return o;
      });
    }
    if (S.wx?.kind === "sample") warnings.push("BEISPIELDATEN: Wetter ist fiktiv. Ergebnis nicht für den Einsatz verwenden.");
    const age = Weather.ageHours(S.wx, now);
    if (S.wx && age > P.weather.maxAgeH) warnings.push(`Wetterdaten sind ${fmtNum(age, 1)} h alt (Grenze ${P.weather.maxAgeH} h).`);
    if (!S.wx) warnings.push("Keine Wetterquelle: Rechnung nur mit manuell eingegebenen Werten.");
    if (prep.missing.length) warnings.push(`Für ${prep.missing.length} Stunde(n) fehlen Wetterwerte, nächstliegender Wert verwendet.`);
    const [lat, lon] = centroid(S.poly);
    const grid = Grid.makeGrid(lat, lon, P.grid.halfSizeM, P.grid.cellM, CLASS_LIST, S.dem);
    let osmApplied = null;
    if (S.osm) {
      osmApplied = Osm.applyOsm(grid, S.osm.json, P);
      const b = S.osm.bounds, gb = grid.bounds;
      if (gb.south < b.south - 1e-4 || gb.north > b.north + 1e-4 || gb.west < b.west - 1e-4 || gb.east > b.east + 1e-4) {
        warnings.push("OSM-Daten decken das Rechengebiet nur teilweise ab (Brandfläche verschoben). OSM-Daten neu laden.");
      }
    } else {
      grid.fuel.fill(CLASS_LIST.indexOf(selFuel.value));
      warnings.push(`Keine Brennstoffkarte: einheitlich „${P.fuelClasses[selFuel.value].label}“ angenommen, keine Barrieren, keine Objekte.`);
    }
    let terrain;
    if (!S.dem) {
      warnings.push(`Hangneigung nicht berücksichtigt (kein Geländemodell: ${S.demError || "nicht geladen"}).`);
      terrain = { hang: false, grund: S.demError || "kein DGM" };
    } else if (grid.elevMissing >= grid.nx * grid.ny) {
      delete grid.elev; delete grid.slope; delete grid.aspect;
      warnings.push("Hangneigung nicht berücksichtigt: Rechengebiet liegt außerhalb des DGM-Ausschnitts (Neunkirchen-Seelscheid + 5 km).");
      terrain = { hang: false, grund: "Rechengebiet außerhalb des DGM" };
    } else {
      if (grid.elevMissing) warnings.push(`Geländemodell deckt das Rechengebiet nur zu ${fmtNum(100 * (1 - grid.elevMissing / (grid.nx * grid.ny)), 0)} % ab; außerhalb ohne Hangneigung gerechnet.`);
      const ts = grid.terrainStats || {};
      terrain = { hang: true, ...Dem.describe(S.dem), max_tan_hang: P.dem.maxTanSlope, rechengebiet: { hoehe_min_m: +(ts.elevMin ?? 0).toFixed(1), hoehe_max_m: +(ts.elevMax ?? 0).toFixed(1), neigung_mittel_pct: +(100 * (ts.meanTan ?? 0)).toFixed(1), neigung_max_pct: +(100 * (ts.maxTan ?? 0)).toFixed(1), zellen_ohne_hoehe: grid.elevMissing } };
    }
    const ignition = Grid.polygonCells(grid, S.poly);
    // Geländewind (Schalter im UI): nur mit Höhenraster
    const tw = { wind: !!S.tw.wind, moisture: !!S.tw.moisture };
    let terrainWind;
    if (!grid.elev) terrainWind = { aktiv: false, grund: "kein Geländemodell", option: false };
    else if (!tw.wind && !tw.moisture) terrainWind = { aktiv: false, grund: "ausgeschaltet", option: false };
    else terrainWind = { aktiv: true, wind: tw.wind, feuchte: tw.moisture, option: tw };
    // Trockenheit / Vorgeschichte (0.9.0): Basisfeuchte je Stunde (ohne Exposition!) und Dürre-Faktoren.
    const trockenheit = droughtForHours(hours, warnings);
    const h0 = hours[0] || {};
    return { grid, ignition, hours, warnings, osmApplied, startTime: now, prep, terrain, terrainWind, trockenheit,
      wind: wind.info, windOv: { ...S.windOv },
      windSetting: { dirDeg: h0.windDirDeg, kmh: h0.windKmh, gustKmh: h0.gustKmh ?? null } };
  }

  async function runForecast(scenario, onProgress) {
    if (S.demPromise) await S.demPromise; // DGM-Ladevorgang abwarten (Datei lokal, kurz)
    const inp = buildInputs(scenario);
    const errBox = scenario ? $("sc-result") : $("run-errors");
    if (inp.errors) { errBox.innerHTML = inp.errors.map((e) => msg("err", esc(e))).join(""); return null; }
    errBox.innerHTML = "";
    const prog = $("run-progress");
    prog.hidden = false;
    const bar = prog.querySelector(".bar"), ptext = prog.querySelector(".ptext");
    const setP = (d, t) => { bar.style.width = `${Math.round((d / t) * 100)}%`; ptext.textContent = `${scenario ? "Szenario B: " : ""}Ensemble-Lauf ${d} von ${t}`; };
    setP(0, P.ensemble.runs);
    await new Promise((r) => setTimeout(r, 30));
    let result;
    try {
      result = await FireModel.runEnsemble({
        grid: inp.grid, classList: CLASS_LIST, ignition: inp.ignition, weatherHours: inp.hours, P, terrain: inp.terrainWind.option,
        // null = Feuchte wie bisher (bitgenau wie ohne dieses Modul)
        moistureSeries: inp.trockenheit.moistureSeries, drought: inp.trockenheit.drought,
      }, async (d, t) => {
        setP(d, t);
        // onProgress (entprellte Neuberechnung) wirft Windrose.abortError(), sobald eine neuere
        // Eingabe vorliegt – die Ensemble-Schleife bricht dann nach EINEM Lauf ab.
        if (onProgress) await onProgress(d, t); else await new Promise((r) => setTimeout(r, 0));
      });
    } finally { prog.hidden = true; }
    const metrics = FireModel.metrics(result, inp.grid, inp.ignition, P);
    const wlw = windLimitWarning(result.windLimit);
    if (wlw) inp.warnings.push(wlw);
    const reach = {};
    if (inp.osmApplied) {
      for (const [k, m] of Object.entries(inp.osmApplied.objects)) {
        reach[k] = { ref: FireModel.reachTime(m, result.reference, inp.grid), earliest: FireModel.reachTime(m, result.earliest, inp.grid) };
      }
    }
    const run = { ...inp, result, metrics, reach, scenario: scenario || null, finishedAt: Date.now() };
    Protocol.add(scenario ? "prognose_szenario_b" : "prognose", {
      modell: P.modelName, version: P.version, start: new Date(inp.startTime).toISOString(),
      wetterquelle: S.wx?.source || "manuell", wetter_abgerufen: S.wx ? new Date(S.wx.fetchedAt).toISOString() : null,
      ueberschrieben: S.overrides, szenario: scenario || null,
      wind_manuell: Windrose.isManual(S.windOv), wind_text: Windrose.overrideText(S.windOv),
      ueberschriebene_stunden: inp.wind ? inp.wind.overriddenHours + inp.wind.constantHours : 0,
      konstante_stunden: inp.wind ? inp.wind.constantHours : 0,
      eingang_stunden: inp.hours.map((h) => ({ t: new Date(h.t).toISOString(), wind: h.windKmh, dir: h.windDirDeg, temp: h.tempC, rh: h.rh, rain24: h.rain24 })),
      brennstoff: S.osm ? `OSM (${S.osm.timestamp || "Stand unbekannt"})` : `einheitlich ${selFuel.value}`,
      gelaende: inp.terrain,
      gelaendewind: twProto(result.terrainWind),
      trockenheit: fhProto(inp, result),
      windbegrenzung: result.windLimit || null,
      parameter: { grid: P.grid, ensemble: P.ensemble, waf: P.waf, moisture: P.moisture, rothermel: P.rothermel, dem: { maxTanSlope: P.dem.maxTanSlope }, terrain: result.terrainWind?.active ? P.terrain : null },
      polygon: S.poly, warnungen: inp.warnings,
      ergebnis: { flaechen: metrics.perH, hauptrichtung: metrics.mainDirDeg, spitzenrate_m_min: metrics.peakRosMMin, erreichbarkeit: reach },
      rechenzeit_ms: result.durationMs,
    });
    refreshProtocol();
    return run;
  }

  function twProto(t) {
    if (!t || !t.active) return { aktiv: false, grund: t ? t.reason : "unbekannt" };
    return { aktiv: true, wind: t.wind, feuchte_exposition: t.moisture, staerke_ensemble: t.strengthRange, stunden_mit_hangwind: t.thermalHours, tageszeit_bekannt: t.timeKnown, stunden: t.hours };
  }
  /** Was von der Vorgeschichte tatsächlich in die Rechnung eingegangen ist (Protokoll). */
  function fhProto(inp, result) {
    const t = inp.trockenheit || {};
    const st = t.state;
    const d = result && result.drought ? result.drought : null;
    const r1 = (v, n = 1) => (Number.isFinite(v) ? +v.toFixed(n) : null);
    if (!st) return { aktiv: false, grund: t.grund || "Modul nicht geladen" };
    const f = st.active && st.fwi && st.fwi.last ? st.fwi.last : null;
    return {
      aktiv: !!t.aktiv, grund: t.grund || null, schalter_ein: !!st.enabled,
      quelle: st.source, art: st.kind,
      vortage_ausgewertet: st.active ? r1(st.pastDaysGenutzt) : 0,
      datenalter_h: st.fetchedAt ? r1((Date.now() - st.fetchedAt) / 3600000) : null,
      fwi: f ? r1(f.fwi) : null, bui: f ? r1(f.bui) : null, dc: f ? r1(f.dc) : null, ffmc: f ? r1(f.ffmc) : null,
      ampel: st.level ? st.level.ampel : null, einstufung: st.level ? st.level.label : null,
      basisfeuchte_erste_stunde_pct: t.moistureSeries && t.moistureSeries[0]
        ? { d1: r1(t.moistureSeries[0].d1), d10: r1(t.moistureSeries[0].d10), d100: r1(t.moistureSeries[0].d100), lh: r1(t.moistureSeries[0].lh, 0), lw: r1(t.moistureSeries[0].lw, 0) } : null,
      bisherige_herleitung_pct: t.legacy ? { d1: r1(t.legacy.d1), d10: r1(t.legacy.d10), d100: r1(t.legacy.d100) } : null,
      faktor_reaktionsintensitaet: d ? r1(d.irFaktor, 3) : 1,
      faktor_ensemble_feuchte: d ? r1(d.ensembleFaktor, 2) : 1,
      stunden_mit_basisfeuchte: d ? d.hours : 0,
      begrenzt: st.coupling ? st.coupling.begrenzt : [],
      parameterversion: FP ? FP.version : null,
      hinweis: "Basisfeuchte flächig gleich; die Feuchtekorrektur nach Exposition (Geländewind) wirkt zusätzlich und danach. Keine amtliche Waldbrandgefahrenstufe.",
    };
  }

  function twText(run) {
    const t = run.result.terrainWind;
    if (!t || !t.active) return `<b>aus</b>${t && t.reason ? ` (${esc(t.reason)})` : ""} – einheitlicher Wind im ganzen Rechengebiet`;
    const parts = [];
    if (t.wind) parts.push("Windfeld aus DGM (Exposition/Abschattung, Talkanalisierung" + (t.thermalHours ? `, Hangwind in ${t.thermalHours} von ${t.hours.length} h` : ", kein Hangwind: Wind zu stark") + ")");
    if (t.moisture) parts.push("Feuchte nach Exposition");
    const sun = run.grid && run.hours[0] && Number.isFinite(run.hours[0].t) ? TerrainWind.sunTimes(run.hours[0].t, run.grid.proj.lat0, run.grid.proj.lon0) : null;
    return `<b>aktiv</b> – ${parts.join(", ")}; Stärke im Ensemble ×${t.strengthRange.map((v) => fmtNum(v, 1)).join("–")}${sun ? `; Sonnenaufgang/-untergang (berechnet) ${fmtHour(sun.sunrise)} / ${fmtHour(sun.sunset)}` : ""}. Vereinfachte Annahme, kein Strömungsmodell, kein Föhn.`;
  }

  $("btn-run").onclick = async () => {
    $("btn-run").disabled = true;
    try {
      const run = await runForecast(null);
      if (!run) return;
      S.run = run; S.runB = null; S.mapShows = "A"; $("sc-result").innerHTML = "";
      S.sugState = { locked: new Map(), excluded: new Set() };
      renderOverlay(run); renderResults(run);
      computeSuggestions(false);
      renderFuel();
      renderTwind();
      renderVehicles();
      renderFhHint();
    } catch (e) {
      $("run-errors").innerHTML = msg("err", `Fehler bei der Berechnung: ${esc(e.message)}`);
      console.error(e);
    } finally { $("btn-run").disabled = false; updateHeader(); }
  };

  // ------------------------------------------------- Entprellte Neuberechnung nach Windänderung (0.8.0)
  // Ersetzt „Prognose berechnen“ NICHT, sondern ergänzt es: nach ca. 300 ms Ruhe
  // (PARAMS.interaktion.wind.debounceMs) wird neu gerechnet; eine laufende Rechnung bricht ab.
  const recalc = InteraktionUI.createRecalc({
    P,
    run: (_a, api) => runForecast(null, api.onProgress),
    onStart: () => { if (S.windCtl) S.windCtl.progress.show(0, P.ensemble.runs, "Rechnet …"); },
    onProgress: (d, t) => { if (S.windCtl) S.windCtl.progress.show(d, t); },
    onDone: (run) => {
      if (S.windCtl) S.windCtl.progress.hide();
      if (!run) return;
      S.run = run; S.mapShows = "A";
      renderOverlay(run); renderResults(run);
      computeSuggestions(false);
      renderFuel(); renderTwind(); renderVehicles();
      if (S.runB) renderScenario();
      updateHeader();
    },
    onAbort: () => { if (S.windCtl) S.windCtl.progress.hide(); },
    onError: (e) => {
      if (S.windCtl) S.windCtl.progress.hide();
      $("run-errors").innerHTML = msg("err", `Fehler bei der Neuberechnung: ${esc(e.message)}`);
      console.error(e);
    },
  });

  // ------------------------------------------------- Windzeitplan (Stützstellen) – Dialog
  function windScheduleDialog(ov, apply) {
    const box = $("modal-wind");
    let rows = Windrose.normalizeSchedule(ov && ov.schedule).map((e) => ({
      ab: Windrose.formatClock(e.t), dirDeg: Math.round(e.dirDeg), kmh: e.kmh,
      gustKmh: e.gustKmh === null ? "" : e.gustKmh,
    }));
    function draw() {
      $("wsch-table").innerHTML = `<thead><tr><th>ab Uhrzeit</th><th class="num">Wind aus (°)</th><th class="num">Wind (km/h)</th><th class="num">Böen (km/h)</th><th></th></tr></thead><tbody>` +
        (rows.length ? rows.map((r, k) => `<tr>
          <td><input type="time" data-f="ab" data-k="${k}" value="${esc(r.ab)}" aria-label="Uhrzeit Stützstelle ${k + 1}"></td>
          <td class="num"><input type="number" inputmode="numeric" min="0" max="360" style="width:80px" data-f="dirDeg" data-k="${k}" value="${esc(r.dirDeg)}" aria-label="Windrichtung Stützstelle ${k + 1}"></td>
          <td class="num"><input type="number" inputmode="decimal" min="0" max="150" step="0.5" style="width:80px" data-f="kmh" data-k="${k}" value="${esc(r.kmh)}" aria-label="Windstärke Stützstelle ${k + 1}"></td>
          <td class="num"><input type="number" inputmode="decimal" min="0" max="200" step="1" style="width:80px" data-f="gustKmh" data-k="${k}" value="${esc(r.gustKmh)}" aria-label="Böen Stützstelle ${k + 1}"></td>
          <td><button class="btn small danger" type="button" data-del="${k}">Entfernen</button></td></tr>`).join("")
          : `<tr><td colspan="5" class="muted">Noch keine Stützstelle. „Stützstelle hinzufügen“ legt eine an.</td></tr>`) + `</tbody>`;
      $("wsch-table").querySelectorAll("input[data-f]").forEach((el) => el.addEventListener("change", () => {
        rows[Number(el.dataset.k)][el.dataset.f] = el.value;
      }));
      $("wsch-table").querySelectorAll("button[data-del]").forEach((b) => b.addEventListener("click", () => {
        rows.splice(Number(b.dataset.del), 1); draw();
      }));
    }
    const base = (S.run && S.run.hours && S.run.hours[0]) || firstWeatherHour();
    $("btn-wsch-add").onclick = () => {
      const last = rows[rows.length - 1];
      const t = new Date(Date.now() + (rows.length + 1) * 3600000);
      rows.push({
        ab: `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`,
        dirDeg: Math.round(last ? Number(last.dirDeg) : (base.windDirDeg ?? 0)),
        kmh: last ? Number(last.kmh) : Math.round(base.windKmh ?? 0), gustKmh: "",
      });
      draw();
    };
    $("btn-wsch-close").onclick = () => { box.hidden = true; };
    $("btn-wsch-apply").onclick = () => {
      const now = Date.now();
      const entries = [];
      for (const r of rows) {
        const t = Windrose.parseClock(r.ab, now);
        if (t === null) continue;
        entries.push({ t, dirDeg: Number(r.dirDeg), kmh: Number(r.kmh), gustKmh: r.gustKmh === "" ? null : Number(r.gustKmh) });
      }
      box.hidden = true;
      apply(entries);
    };
    draw();
    box.hidden = false;
  }

  // ---------------------------------------------------------------- Darstellung Prognose
  // "kontur": Isochronen je Horizont (Marching Squares, Chaikin-Glättung) – Standard
  // "raster": 25-m-Zellen ungeglättet (Umrisse entlang der Zellränder) – für Fachleute
  S.display = store.get("wb_display", P.display.defaultMode) === "raster" ? "raster" : "kontur";
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  (function createPatterns() {
    // Schraffur als SVG-Pattern im Bildschirmmaß (gleich dicht bei jeder Zoomstufe)
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute"; svg.id = "wb-patterns";
    const defs = document.createElementNS(NS, "defs");
    HZ_COLORS.forEach((c, h) => {
      const pt = document.createElementNS(NS, "pattern");
      pt.setAttribute("id", `wb-hatch-${h}`); pt.setAttribute("patternUnits", "userSpaceOnUse");
      pt.setAttribute("width", "9"); pt.setAttribute("height", "9"); pt.setAttribute("patternTransform", "rotate(45)");
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("width", "3.5"); r.setAttribute("height", "9"); r.setAttribute("fill", rgb(c)); r.setAttribute("fill-opacity", "0.75");
      pt.appendChild(r); defs.appendChild(pt);
    });
    svg.appendChild(defs); document.body.appendChild(svg);
  })();

  function setDisplay(mode, rerender = true) {
    S.display = mode === "raster" ? "raster" : "kontur";
    store.set("wb_display", S.display);
    document.querySelectorAll(".lg-btn").forEach((b) => b.setAttribute("aria-checked", b.dataset.mode === S.display ? "true" : "false"));
    $("legend").dataset.mode = S.display;
    if (rerender) {
      const run = S.mapShows === "B" && S.runB ? S.runB : S.run;
      if (run) {
        if (S.mapShows === "AB" && S.runB) { renderOverlay(S.run); drawScenarioEdge(S.runB, "B"); drawScenarioEdge(S.run, "A"); }
        else renderOverlay(run);
        Protocol.add("anzeige", { darstellung: S.display }); refreshProtocol();
      }
    }
  }
  document.querySelectorAll(".lg-btn").forEach((b) => b.addEventListener("click", () => setDisplay(b.dataset.mode)));

  function renderOverlay(run) {
    overlayLayer.clearLayers();
    const { grid: g, result } = run;
    const H = result.horizons;
    const pP = P.ensemble.possible;
    const ref = result.reference;
    const mode = S.display;
    const layers = Contour.displayLayers(g.nx, g.ny, result, P, { mode, ignition: run.ignition });
    const toLL = (r) => r.map(([x, y]) => g.proj.toLatLng(g.x0 + x * g.cell, g.y0 + y * g.cell));
    const ringsLL = (rings) => rings.map(toLL);
    const cls = mode === "raster" ? "wb-raster" : "wb-contour";
    const base = { interactive: false, smoothFactor: 0.3, fillRule: "evenodd" };
    // 1) Flächen als Bänder (Horizont h ohne Horizont h-1), damit sich Transparenzen nicht aufaddieren
    const band = (name, h) => [...layers[h][name].rings, ...(h > 0 ? layers[h - 1][name].rings : [])];
    for (let h = H.length - 1; h >= 0; h--) {
      const rr = band("likely", h);
      if (rr.length) L.polygon(ringsLL(rr), { ...base, stroke: false, fillColor: rgb(HZ_COLORS[h]), fillOpacity: 0.42, className: `${cls} wb-likely` }).addTo(overlayLayer);
    }
    for (let h = H.length - 1; h >= 0; h--) {
      const rr = band("possible", h);
      if (rr.length) L.polygon(ringsLL(rr), { ...base, stroke: false, fillColor: `url(#wb-hatch-${h})`, fillOpacity: 1, className: `${cls} wb-possible` }).addTo(overlayLayer);
    }
    // 2) Ränder: wahrscheinlich durchgezogen, möglich gestrichelt (Farbe des Horizonts), Referenzlauf als dünne Linie
    for (let h = H.length - 1; h >= 0; h--) {
      const L1 = layers[h];
      if (L1.likely.rings.length) L.polygon(ringsLL(L1.likely.rings), { ...base, fill: false, color: rgb(HZ_COLORS[h]), weight: 2.5, opacity: 0.95, className: `${cls} wb-likely-edge` }).addTo(overlayLayer);
      if (L1.possible.rings.length) L.polygon(ringsLL(L1.possible.rings), { ...base, fill: false, color: rgb(HZ_COLORS[h]), weight: 2.5, opacity: 0.95, dashArray: "7 5", className: `${cls} wb-possible-edge` }).addTo(overlayLayer);
    }
    for (let h = H.length - 1; h >= 0; h--) {
      const rr = layers[h].reference.rings;
      if (rr.length) L.polygon(ringsLL(rr), { ...base, fill: false, color: "#111", weight: 1.5, opacity: 0.9, className: `${cls} wb-ref` }).addTo(overlayLayer);
    }
    // Flächenabweichung Darstellung vs. Rasterfläche: Flächen ab 100 Zellen (6,25 ha) und kleinere getrennt
    let maxDev = 0, maxDevSmall = 0;
    for (const l of layers) for (const k of ["likely", "possible"]) {
      const st = l.stats[k];
      if (!st.rasterCells) continue;
      const dv = Math.abs(st.shownCells / st.rasterCells - 1) * 100;
      if (st.rasterCells >= 100) maxDev = Math.max(maxDev, dv); else maxDevSmall = Math.max(maxDevSmall, dv);
    }
    const warnPct = P.display.contour.warnAreaDevPct;
    run.display = { mode, maxAreaDevPct: maxDev, maxAreaDevSmallPct: maxDevSmall, stats: layers.map((l) => ({ H: l.H, ...l.stats })) };
    const note = $("lg-note");
    if (mode === "raster") note.textContent = "Rasteransicht: 25-m-Zellen ungeglättet, Umrisse entlang der Zellränder.";
    else note.textContent = `Konturen: geglättete Darstellung des 25-m-Rasters (Flächenabweichung max. ${fmtNum(maxDev, 1)} %${maxDevSmall > warnPct ? `; Flächen unter 6 ha bis ${fmtNum(maxDevSmall, 0)} %, dort Rasteransicht prüfen` : ""}).`;
    note.classList.toggle("warn", mode === "kontur" && maxDev > warnPct);
    // Beschriftung der Horizonte (Form/Text zusätzlich zur Farbe)
    const dir = run.metrics.mainDirDeg ?? (result.refInfo[0].headDeg);
    const ux = Math.sin((dir * Math.PI) / 180), uy = Math.cos((dir * Math.PI) / 180);
    const ign = run.ignition;
    let cx = 0, cy = 0;
    for (const k of ign) { const [x, y] = Grid.cellCenter(g, k); cx += x; cy += y; }
    cx /= ign.length; cy /= ign.length;
    H.forEach((hh, h) => {
      let best = -1, bestD = -Infinity;
      for (let k = 0; k < ref.length; k++) {
        if (ref[k] > hh * 60) continue;
        const [x, y] = Grid.cellCenter(g, k);
        const d = (x - cx) * ux + (y - cy) * uy;
        if (d > bestD) { bestD = d; best = k; }
      }
      if (best >= 0) {
        L.marker(Grid.cellLatLng(g, best), { icon: L.divIcon({ className: "", html: `<span class="hz-label">${hh} h</span>`, iconSize: null, iconAnchor: [14, -4] }), interactive: false, keyboard: false }).addTo(overlayLayer);
      }
    });
    if (!map.hasLayer(overlayLayer)) overlayLayer.addTo(map);
    // ANSICHT BLEIBT STEHEN (Fehlerbehebung 0.9.1, gemeldet vom Auftraggeber): Bis 0.9.0 hat diese
    // Funktion die Karte nach JEDER Neuberechnung mit fitBounds neu eingepasst. Wer hineingezoomt
    // hatte und dann den Windpfeil drehte, verlor die eingestellte Ansicht. Ab 0.9.1 wird hier nur
    // noch die Ausdehnung der Lage gemerkt (für den Knopf „Auf Lage zoomen“ und den Hinweis, wenn die
    // Lage über den Ausschnitt hinausreicht). Automatisch zoomt die Karte nur beim ersten Aufbau,
    // beim Suchtreffer und beim Anklicken eines Listeneintrags.
    const last = result.counts[H.length - 1];
    let minI = Infinity, maxI = -1, minJ = Infinity, maxJ = -1;
    for (let k = 0; k < last.length; k++) {
      if (last[k] / result.runs < pP) continue;
      const i = k % g.nx, j = (k - i) / g.nx;
      if (i < minI) minI = i; if (i > maxI) maxI = i; if (j < minJ) minJ = j; if (j > maxJ) maxJ = j;
    }
    if (maxI >= 0) {
      const sw = g.proj.toLatLng(g.x0 + minI * g.cell, g.y0 + minJ * g.cell);
      const ne = g.proj.toLatLng(g.x0 + (maxI + 1) * g.cell, g.y0 + (maxJ + 1) * g.cell);
      S.lageBounds = L.latLngBounds([sw, ne]);
    } else S.lageBounds = null;
    updateOffView();
  }

  /**
   * Ausdehnung der Lage: „möglich“-Bereich des letzten Horizonts, zusammen mit der gezeichneten
   * Brandfläche (ohne Prognose zählt nur die Brandfläche).
   */
  function lageBounds() {
    let b = S.lageBounds ? L.latLngBounds(S.lageBounds.getSouthWest(), S.lageBounds.getNorthEast()) : null;
    if (S.poly && S.poly.length) {
      const pb = L.latLngBounds(S.poly);
      b = b ? b.extend(pb) : pb;
    }
    return b && b.isValid() ? b : null;
  }

  /** Knopf „Auf Lage zoomen“: der einzige Weg, auf dem die App den Ausschnitt selbst setzt. */
  function zoomToLage() {
    const b = lageBounds();
    if (!b) { mapNote("Noch keine Lage: Brandfläche zeichnen und Prognose berechnen.", 5000); return false; }
    map.fitBounds(b.pad(0.25), { maxZoom: 17 });
    return true;
  }

  /**
   * Dezenter Hinweis, wenn die Lage über den sichtbaren Ausschnitt hinausreicht. KEIN Zwangszoom –
   * die App darf den Ausschnitt nicht von sich aus ändern (Vorgabe 0.9.1).
   */
  function updateOffView() {
    const host = $("map-offview");
    if (!host) return;
    const b = lageBounds();
    if (!b || map.getBounds().contains(b)) { host.hidden = true; return; }
    host.hidden = false;
    $("map-offview-text").textContent = "Die Lage setzt sich außerhalb des Kartenausschnitts fort.";
  }

  function renderFuel() {
    fuelLayer.clearLayers();
    const run = S.run;
    if (!run || !$("chk-fuelmap").checked) { map.removeLayer(fuelLayer); return; }
    const g = run.grid;
    const cv = document.createElement("canvas"); cv.width = g.nx; cv.height = g.ny;
    const ctx = cv.getContext("2d"); const img = ctx.createImageData(g.nx, g.ny);
    const cols = CLASS_LIST.map((k) => { const h = P.fuelClasses[k].color; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const c = cols[g.fuel[j * g.nx + i]]; const o = ((g.ny - 1 - j) * g.nx + i) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 170;
    }
    ctx.putImageData(img, 0, 0);
    const b = g.bounds;
    L.imageOverlay(cv.toDataURL(), [[b.south, b.west], [b.north, b.east]], { className: "wb-overlay", interactive: false }).addTo(fuelLayer);
    fuelLayer.addTo(map);
    overlayLayer.bringToFront?.();
  }
  $("chk-fuelmap").onchange = renderFuel;

  function reachRow(label, r) {
    if (!r) return `<tr><td>${label}</td><td colspan="2">nicht verfügbar (keine OSM-Daten)</td></tr>`;
    return `<tr><td>${label}</td><td class="num">${Suggest.fmtMin(r.earliest)}</td><td class="num">${Suggest.fmtMin(r.ref)}</td></tr>`;
  }

  function inputMeta(run) {
    const wx = S.wx;
    const ov = Object.keys(S.overrides);
    return `<div class="meta">
      <div>Berechnet: <b>${fmtTime(run.finishedAt)}</b>, Prognosebeginn ${fmtTime(run.startTime)}</div>
      <div>Modell: <b>${esc(P.modelName)}</b>, Version ${esc(P.version)}, ${run.result.runs} Ensemble-Läufe + Referenzlauf, Raster ${P.grid.cellM} m, ${fmtNum(run.result.durationMs / 1000, 1)} s; Windbegrenzung: ${run.result.windLimit && run.result.windLimit.mode === "rothermel1972" ? "nach Rothermel (1972)" : "keine (wie behave)"}</div>
      <div>Wetter: <b>${esc(wx ? wx.source : "nur manuelle Eingabe")}</b>${wx ? `, abgerufen ${fmtTime(wx.fetchedAt)}, Alter bei Rechnung ${fmtNum(Weather.ageHours(wx, run.startTime) * 60, 0)} min` : ""}${ov.length ? `; manuell überschrieben: ${ov.map(labelOf).join(", ")}` : ""}</div>
      <div>Brennstoff: <b>${S.osm ? `OSM, Datenstand ${esc(S.osm.timestamp || "unbekannt")}` : `einheitlich ${esc(P.fuelClasses[selFuel.value].label)}`}</b> (Zuordnung: Annahme)</div>
      <div>Geländewind: ${twText(run)}</div>
      <div>Trockenheit / Vorgeschichte: ${droughtText(run.trockenheit)}</div>
      <div>Gelände: ${run.terrain && run.terrain.hang ? `<b>DGM1 NRW</b> (${esc(run.terrain.attribution)}), Stand ${esc(run.terrain.stand)}, auf ca. 25 m gemittelt; Hangzuschlag bergauf nach Rothermel, vereinfacht (max. Neigung ${fmtNum(P.dem.maxTanSlope * 100, 0)} %)` : `<b>kein Geländemodell</b> – Hangneigung nicht berücksichtigt`}</div>
      ${run.scenario ? `<div>Szenario B: ${esc(scenarioText(run.scenario))}</div>` : ""}
      ${run.display ? `<div>Kartendarstellung: <b>${run.display.mode === "raster" ? "Raster 25 m (ungeglättet)" : "Konturen"}</b>${run.display.mode === "raster" ? "" : ` – Glättung des 25-m-Rasters (Marching Squares + Chaikin), Flächenabweichung zur Rasterfläche max. ${fmtNum(run.display.maxAreaDevPct, 1)} %; Kennzahlen unten beruhen immer auf dem Raster`}. Umschalten in der Legende.</div>` : ""}
    </div>`;
  }

  function renderResults(run) {
    const m = run.metrics;
    const w = run.warnings.map((t) => msg(/BEISPIEL|alt/.test(t) ? "err" : "warn", esc(t))).join("");
    const rows = m.perH.map((r) => `<tr><td>${r.H} h</td><td class="num">${fmtNum(r.likelyHa)}</td><td class="num">${fmtNum(r.possibleHa)}</td><td class="num">${fmtNum(r.refHa)}</td><td class="num">${fmtNum(r.possibleHa - m.initialHa)}</td></tr>`).join("");
    const r = run.reach;
    $("results").innerHTML = `
      <div class="msg warn"><b>Modellprognose, unvalidiert.</b> Unsicherheitsband aus ${run.result.runs} Läufen (Wind ±${P.ensemble.windDirDeg}°, Windstärke ×${P.ensemble.windSpeedFactor.join("–")}, Feuchte ±${P.ensemble.deadMoistureAbs} %-Pkt.).</div>
      ${w}
      ${inputMeta(run)}
      <div class="tablewrap"><table class="data">
        <thead><tr><th>Horizont</th><th class="num">wahrscheinlich ha</th><th class="num">möglich ha</th><th class="num">Referenz ha</th><th class="num">Zuwachs (möglich) ha</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <dl class="kv">
        <dt>Ausgangsfläche (Raster)</dt><dd>${fmtNum(m.initialHa, 2)} ha</dd>
        <dt>Spitzen-Ausbreitungsrate</dt><dd>${fmtNum(m.peakRosMMin, 1)} m/min (Kopffeuer in der Ebene, Referenz${run.terrain && run.terrain.hang ? ", ohne Hangzuschlag" : ""})</dd>
        ${run.terrain && run.terrain.hang ? `<dt>Gelände im Rechengebiet</dt><dd>${fmtNum(run.terrain.rechengebiet.hoehe_min_m, 0)}–${fmtNum(run.terrain.rechengebiet.hoehe_max_m, 0)} m, Neigung Mittel ${fmtNum(run.terrain.rechengebiet.neigung_mittel_pct, 0)} %, max. ${fmtNum(run.terrain.rechengebiet.neigung_max_pct, 0)} %</dd>` : ""}
        <dt>Hauptausbreitungsrichtung</dt><dd>${m.mainDirDeg === null ? "keine deutliche Richtung" : `${Math.round(m.mainDirDeg)}° (${compass(m.mainDirDeg)})`}</dd>
      </dl>
      <div class="tablewrap"><table class="data">
        <thead><tr><th>Objekt erreicht</th><th class="num">frühestens (Ensemble)</th><th class="num">Referenzlauf</th></tr></thead>
        <tbody>${reachRow("Wohnbebauung/Gebäude", r.wohnbebauung)}${reachRow("Hauptstraßen", r.strasse)}${reachRow("Bahnlinie", r.bahn)}${reachRow("Schutzgebiete", r.schutzgebiet)}</tbody>
      </table></div>`;
  }

  // ---------------------------------------------------------------- Szenario
  function scenarioText(s) {
    return `${s.fixDir !== null ? `Wind aus ${s.fixDir}°` : ""}${s.dDir ? ` Windrichtung ${s.dDir > 0 ? "+" : ""}${s.dDir}°` : ""}${s.speed !== 1 ? ` Wind ×${s.speed}` : ""}${s.drh ? ` rF ${s.drh > 0 ? "+" : ""}${s.drh} %-Pkt.` : ""}`.trim() || "keine Änderung";
  }
  $("btn-scenario").onclick = async () => {
    if (!S.run) { $("sc-result").innerHTML = msg("err", "Zuerst die Prognose (Szenario A) berechnen."); return; }
    const fd = $("sc-fixdir").value.trim();
    const sc = { dDir: Number($("sc-dir").value), speed: Number($("sc-speed").value), drh: Number($("sc-rh").value), fixDir: fd === "" ? null : Number(fd) };
    $("btn-scenario").disabled = true;
    try {
      const run = await runForecast(sc);
      if (!run) return;
      S.runB = run;
      renderScenario();
    } finally { $("btn-scenario").disabled = false; }
  };
  function renderScenario() {
    const A = S.run, B = S.runB;
    if (!A || !B) return;
    const rows = A.metrics.perH.map((a, k) => {
      const b = B.metrics.perH[k];
      return `<tr><td>${a.H} h</td><td class="num">${fmtNum(a.likelyHa)} / ${fmtNum(a.possibleHa)}</td><td class="num">${fmtNum(b.likelyHa)} / ${fmtNum(b.possibleHa)}</td></tr>`;
    }).join("");
    const reachCmp = (k, label) => A.reach[k] ? `<tr><td>${label} frühestens</td><td class="num">${Suggest.fmtMin(A.reach[k].earliest)}</td><td class="num">${Suggest.fmtMin(B.reach[k].earliest)}</td></tr>` : "";
    $("sc-result").innerHTML = `
      ${msg("", `Szenario B: <b>${esc(scenarioText(B.scenario))}</b>. Beide Ergebnisse sind Modellprognosen mit Unsicherheitsband.`)}
      <div class="tablewrap"><table class="data"><thead><tr><th>Horizont</th><th class="num">A wahrsch. / mögl. ha</th><th class="num">B wahrsch. / mögl. ha</th></tr></thead>
      <tbody>${rows}
      <tr><td>Hauptrichtung</td><td class="num">${A.metrics.mainDirDeg === null ? "–" : Math.round(A.metrics.mainDirDeg) + "° " + compass(A.metrics.mainDirDeg)}</td><td class="num">${B.metrics.mainDirDeg === null ? "–" : Math.round(B.metrics.mainDirDeg) + "° " + compass(B.metrics.mainDirDeg)}</td></tr>
      ${reachCmp("wohnbebauung", "Bebauung")}</tbody></table></div>
      <div class="btnrow"><button class="btn${S.mapShows === "A" ? " primary" : ""}" id="btn-show-a" type="button">Karte: A zeigen</button><button class="btn${S.mapShows === "B" ? " primary" : ""}" id="btn-show-b" type="button">Karte: B zeigen</button></div>
      <div id="sc-compare"></div>`;
    $("btn-show-a").onclick = () => showScenario("A");
    $("btn-show-b").onclick = () => showScenario("B");
    // Kennzahlenvergleich des Interaktionsmoduls (0.8.0): Flächen, Richtung, Objekte, Differenzen,
    // dazu „Karte: A und B“ – beide Konturen gleichzeitig, ohne Farbe unterscheidbar.
    InteraktionUI.renderCompare($("sc-compare"), A, B, { onShow: (which) => showScenario(which) });
  }
  /** A, B oder beide auf der Karte zeigen. "AB" zeichnet A durchgezogen und B gestrichelt darüber. */
  function showScenario(which) {
    S.mapShows = which === "B" ? "B" : which === "AB" ? "AB" : "A";
    if (S.mapShows === "AB" && S.run && S.runB) { renderOverlay(S.run); drawScenarioEdge(S.runB, "B"); drawScenarioEdge(S.run, "A"); }
    else renderOverlay(S.mapShows === "B" ? S.runB : S.run);
    renderScenario(); renderTwind(); updateHeader();
  }
  /** Äußere „möglich“-Kontur eines Laufs im Stil des Szenarios (Windrose.contourStyle). */
  function drawScenarioEdge(run, which) {
    if (!run) return;
    const st = Windrose.contourStyle(which);
    const g = run.grid, h = run.result.horizons.length - 1;
    const layers = Contour.displayLayers(g.nx, g.ny, run.result, P, { mode: "kontur", ignition: run.ignition });
    const rings = layers[h].possible.rings;
    if (!rings.length) return;
    const toLL = (r) => r.map(([x, y]) => g.proj.toLatLng(g.x0 + x * g.cell, g.y0 + y * g.cell));
    L.polygon(rings.map(toLL), {
      fill: false, color: st.color, weight: st.weight, dashArray: st.dashArray, opacity: 0.95,
      interactive: false, className: `wb-ab wb-ab-${which.toLowerCase()}`,
    }).addTo(overlayLayer).bindTooltip(`${st.label} – „möglich“ nach ${run.result.horizons[h]} h (${st.legend})`, { sticky: true });
  }

  // ---------------------------------------------------------------- Vorschläge
  /*
   * FEHLERBEHEBUNG 0.9.1 (B): „Wasserentnahmestellen trotz Häkchen unsichtbar“.
   * URSACHE 1 (hier, bis 0.9.0 js/app.js:1379): Die Liste wurde ausschließlich aus
   * S.run.osmApplied.waterPoints gebildet. S.run entsteht erst mit „Prognose berechnen“; nach
   * „OSM laden“ lagen die Punkte in S.osm.json, die Kartenebene blieb aber leer. Das Häkchen im
   * Ebenenschalter versprach Daten, die die Ebene nie bekam.
   * Jetzt werden die Punkte direkt aus den geladenen OSM-Rohdaten abgeleitet (Osm.waterPointsOf,
   * rasterunabhängig) und einmal je OSM-Datensatz zwischengespeichert. Das Ergebnis eines Laufs
   * dient nur noch als Rückfall.
   */
  let waterPointCache = { json: null, pts: [] };
  function osmWaterPoints() {
    if (S.osm && S.osm.json) {
      if (waterPointCache.json !== S.osm.json) waterPointCache = { json: S.osm.json, pts: Osm.waterPointsOf(S.osm.json).waterPoints };
      return waterPointCache.pts;
    }
    return S.run?.osmApplied?.waterPoints || [];
  }
  function allWaterPoints() {
    const base = [...osmWaterPoints(), ...S.manualWater];
    return base.map((w) => ({ ...w, ...(S.waterEdits[w.id] || {}) })).filter((w) => !w.deleted);
  }

  /** anlass: Auslöser einer automatischen Neuberechnung (Text) oder leer. Ergebnis: Unterschied (Suggest.diff) oder null. */
  function computeSuggestions(isRecompute, anlass) {
    const run = S.run;
    if (!run) return null;
    const manualBefore = S.manual ? S.manual.store.all : [];
    const osm = run.osmApplied ? { ...run.osmApplied, waterPoints: allWaterPoints() } : (allWaterPoints().length ? { waterPoints: allWaterPoints(), candidates: [], drivable: null, objects: null, _waterOnly: true } : null);
    const useOsm = osm && !osm._waterOnly ? osm : null;
    // Von Hand gesetzte und gesperrte Fahrzeuge behalten ihren Standort (dieselbe Mechanik wie moveVehicle)
    if (S.manual) {
      for (const rec of S.manual.store.all) {
        if (!rec.locked) continue;
        const id = `fahrzeug:${rec.id}`;
        S.sugState.locked.set(id, {
          id, type: "fahrzeug", vehicleId: rec.id, lat: rec.lat, lon: rec.lon, locked: true, moved: true,
          task: rec.task, lineId: rec.lineId || null, vehicle: S.vehicles.find((v) => v.id === rec.id),
          reason: "Von Hand gesetzt und gesperrt.",
        });
      }
    }
    const old = S.sug;
    // 0.9.6 (A): „Pendeln zuerst“ (Festlegung Auftraggeber 23.12.2026) – Rollen.mitPendelVorrang rechnet
    // die Vorschläge und hält Fahrzeuge frei, die sonst dem Pendelverkehr fehlen. Von Hand gesetzte
    // Becken gehören zur alten Rechnung und gehen hier nicht ein (updateWater() setzt sie ohnehin zurück).
    // 0.9.15: Fahrweg zu den Rückzugsflächen schon VOR der Standortwahl. Scheitert das, wird ohne Bevorzugung gewählt;
    // den Fehler selbst meldet computeSafeAreas() am Ende.
    let fahrweg = null;
    if (useOsm) try { fahrweg = rueckzugsGrundlage().fahrweg(); } catch (e) { console.error(e); }
    const compute = (o) => Suggest.compute(run.grid, run.result, useOsm, run.ignition, S.vehicles, P, run.metrics.mainDirDeg, S.sugState, { stations: S.stations, maxAnfahrtMin: S.maxAnf, grundschutzOverride: S.gsOverride, grenzen: S.grenzen, teilMode: S.teilMode, fahrweg, ...o });
    let res, pendelInfo;
    try {
      const v = Rollen.mitPendelVorrang({
        compute, aktiv: P.suggestions.pendelVorNachruecker, minGewinnMin: P.suggestions.pendelMinGewinnMin,
        waterInput: (sug) => waterInput(sug), runWater: (input) => Water.run({ ...input, W: P.wasser || window.WASSER_PARAMS }),
      });
      res = v.sug; pendelInfo = v.info;
    } catch (e) { // Wassermodul nicht rechenbar: Vorschläge trotzdem zeigen, Grund im Protokoll
      console.error(e);
      res = compute({}); pendelInfo = { angewendet: false, grund: `nicht gerechnet (${e.message})`, fahrzeuge: [] };
    }
    if (pendelInfo.angewendet) {
      const a = pendelInfo.vorher, b = pendelInfo.nachher;
      res.notes.push(`Pendeln zuerst: Ohne diese Freihaltung wäre das erste Becken der zuerst eingeplanten Fahrzeuge ${a.beckenMin === null ? "gar nicht" : `erst nach ${Math.round(a.beckenMin)} min`} bereit, jetzt nach ${Math.round(b.beckenMin)} min. Ungedeckt bei diesen Fahrzeugen: ${a.unmetL} → ${b.unmetL} l, erstes trocken: ${a.dryMin === null ? "nie" : `${Math.round(a.dryMin)} min`} → ${b.dryMin === null ? "nie" : `${Math.round(b.dryMin)} min`} (Simulation mit Annahmen).`);
    }
    updateTeilStatus(res.lineInfo.teil);
    if (!useOsm && osm) {
      // nur manuelle Entnahmestellen vorhanden: Wasserinfo trotzdem ergänzen
      for (const v of res.vehicles) if (!v.water?.length) v.water = [];
    }
    S.sugCtx = res.ctx;
    S.sug = res;
    if (S.manual) S.manual.recheck(); // gesperrte und verschobene Elemente prüft Suggest.compute selbst (0.9.13)
    $("btn-resuggest").disabled = false;
    const d = isRecompute ? Suggest.diff(old, res) : null;
    const manDiff = isRecompute && S.manual ? VehicleDrag.diffPlacements(manualBefore, S.manual.store.all) : null;
    $("sug-diff").innerHTML = d ? msg("", `Neu berechnet${anlass ? ` (automatisch: ${esc(anlass)})` : ""}: ${d.added.length} neu, ${d.removed.length} entfallen, ${d.changed.length} geändert. Gesperrte/verschobene Elemente bleiben erhalten.${d.removed.length ? `<br>Entfallen: ${d.removed.map(esc).join(", ")}` : ""}${manDiff && manDiff.text ? `<br>${esc(manDiff.text)}` : ""}`) : "";
    Protocol.add(isRecompute ? "vorschlaege_neu" : "vorschlaege", {
      linien: res.lines.map((l) => ({ id: l.id, laenge_m: Math.round(l.lengthM), frueheste_ankunft_moeglich_min: Math.round(l.minArrivalMin), vorlauf_nach_bereitschaft_min: l.leadMin !== undefined ? Math.round(l.leadMin) : null, begruendung: l.reason, ...pruefProto(l), gesperrt: !!l.locked })),
      fahrzeuge: res.vehicles.map((v) => ({ id: v.id, aufgabe: v.task, lat: +v.lat.toFixed(6), lon: +v.lon.toFixed(6), begruendung: v.reason, ...pruefProto(v), ...(v.fahrweg ? { fahrweg_rueckzug: ["offen", "knapp", "nur Fußweg", "gesperrt"][v.fahrweg.stufe], standort_versetzt_m: v.fahrweg.versatzM } : {}), gesperrt: !!v.locked, verschoben: !!v.moved, pflicht: !!v.pflicht, anfahrt_min_geschaetzt: v.anfahrt && v.anfahrt.ok ? Math.round(v.anfahrt.min) : null, zu_spaet_fuer: v.lateFor || null })),
      hinweise: res.notes, warnungen: res.alerts, differenz: d, pendeln_zuerst: pendelInfo, automatisch_wegen: anlass || null,
      gemeindeteil: res.lineInfo.teil ? { teil: res.lineInfo.teil.teil, innerhalb: res.lineInfo.teil.innerhalb, quelle: res.lineInfo.teil.quelle, annahme: res.lineInfo.teil.annahme, modus: S.teilMode } : null,
      riegel_pruefung: { bereitschaft_min: res.lineInfo.readyMin, bereitschaft_text: res.lineInfo.readyText, zweite_pruefgrenze: res.lineInfo.second, anfahrt_min: res.lineInfo.anfahrtMin, anfahrt_quelle: res.lineInfo.anfahrtSource, anfahrt_text: res.lineInfo.anfahrtText, aufbau_min: res.lineInfo.setupMin, gefunden: res.lineInfo.found, verworfen: res.lineInfo.rejected, begruendung: res.lineInfo.reason },
      anfahrt: { methode: "Luftlinie × Umwegfaktor ÷ Geschwindigkeit + Ausrückzeit (geschätzt, kein Routing)", umwegfaktor: P.anfahrt.umwegfaktor, max_anfahrt_min: res.dispatch.maxAnfahrtMin, ohne_koordinate: res.dispatch.noCoord, zu_weit: res.dispatch.tooFar, zu_spaet: res.dispatch.late, pflichtfahrzeuge: res.dispatch.pflicht },
      grundschutz: gsProto(res.grundschutz),
      bereitstellungsraum: res.stageInfo ? { lat: +res.stageInfo.lat.toFixed(6), lon: +res.stageInfo.lon.toFixed(6), fahrzeuge: res.stageInfo.vehicleIds } : null,
    });
    refreshProtocol();
    renderSuggestions();
    // Rückzugsflächen am Ende: brauchen die Fahrzeugstandorte aus S.sug. Die Warnungen werden danach
    // noch einmal gezeichnet, damit sie oben bei den Vorschlägen und an den Fahrzeugkarten stehen.
    const sa = computeSafeAreas();
    if (sa) { refreshProtocol(); renderSuggestions(); }
    updateWater();
    return d;
  }
  $("btn-resuggest").onclick = () => computeSuggestions(true);

  // Gemeindeteil (Bereitschaftsvorgabe eigene Wehr): Grenzdatei laden, Auswahl automatisch/manuell
  async function loadGrenzen() {
    try {
      if (window.__INLINE_GEMEINDETEILE) { S.grenzen = window.__INLINE_GEMEINDETEILE; return; }
      const r = await fetch(asset(P.bereitschaftEigeneWehr.grenzenUrl), { cache: "no-cache" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      S.grenzen = await r.json();
    } catch (e) { S.grenzen = null; $("teil-status").textContent = `Gemeindeteil-Grenzen nicht geladen (${e.message}); automatisch: 40 min für beide Löschzüge (Annahme). Manuelle Wahl möglich.`; }
  }
  function updateTeilStatus(t) {
    const B = P.bereitschaftEigeneWehr;
    if (!t && S.poly) t = Dispatch.gemeindeteil(...centroid(S.poly), S.grenzen, S.teilMode);
    const head = `Bereitschaft der eigenen Löschzüge (${B.quelle}): gleicher Gemeindeteil ${B.gleicherTeil} min, anderer ${B.andererTeil} min nach Alarm (inkl. Ausrücken, Anfahrt, Aufbau).`;
    $("teil-status").textContent = !t ? head : `${head} Einsatzort: ${t.teil ? `Gemeindeteil ${t.teil}` : t.innerhalb === false ? "außerhalb des Gemeindegebiets (beide Löschzüge: Anfahrt geschätzt + Aufbau, mind. " + B.ausserhalbMinMin + " min; Annahme)" : "Gemeindeteil unbekannt (beide " + B.unbekanntMin + " min; Annahme)"} – ${t.quelle}${t.annahme ? " (ANNAHME, zu prüfen)" : ""}.`;
  }
  $("sel-teil").value = S.teilMode;
  $("sel-teil").onchange = () => {
    S.teilMode = $("sel-teil").value; store.set("wb_teil", S.teilMode);
    Protocol.add("gemeindeteil_wahl", { modus: S.teilMode, hinweis: S.teilMode === "auto" ? "automatisch aus Gemarkung" : "manuelle Wahl überschreibt die automatische Bestimmung" });
    if (S.run) computeSuggestions(true); else { updateTeilStatus(); refreshProtocol(); }
  };

  function gsProto(list) {
    return (list || []).map((a) => ({ geraetehaus: a.wache ? a.wache.name : a.wacheId, fahrzeug: a.vehicle ? a.vehicle.id : null, bezeichnung: a.vehicle ? a.vehicle.bezeichnung || a.vehicle.typ : null, kommune: a.kommune || null, anfahrt_min_geschaetzt: a.anfahrt && a.anfahrt.ok ? Math.round(a.anfahrt.min) : null, anfahrt: a.anfahrt ? (a.anfahrt.ok ? a.anfahrt.text : `unbekannt (${a.anfahrt.reason})`) : null, manuell: !!a.manual, status: a.vehicle ? "Grundschutz" : "nicht sichergestellt" }));
  }
  /** Grundschutz: aus der letzten Vorschlagsrechnung, sonst Vorschau ohne Einsatz. */
  /**
   * Maßgebliche Rollenzuordnung Fahrzeug -> Rolle (js/rollen.js, Festlegung Auftraggeber 29.11.2026).
   * Reiter „Lage“ und Reiter „Wasser“ lesen BEIDE nur diese eine Liste; sie wird je Vorschlagslauf
   * einmal gebaut und zwischengespeichert, damit keine zweite Liste entstehen kann.
   */
  function currentRollen() {
    if (!S.sug) return null;
    if (!S.rollen || S.rollen.src !== S.sug) S.rollen = Object.assign(Rollen.assign(S.sug, P), { src: S.sug });
    return S.rollen;
  }

  /*
   * Grundschutz an den Gerätehäusern NK und SE. FESTLEGUNG AUFTRAGGEBER 29.11.2026: Die Fahrzeuge
   * werden ERST mit „Prognose berechnen“ gewählt – vorher erscheint nichts, auch keine Vorschau und
   * keine ausgegraute Darstellung. Bis 0.9.0 rechnete currentGrundschutz() ohne Lage eine Vorschau
   * („GS HLF 10 lo-breidt“ stand schon beim Öffnen der Seite am Gerätehaus SE auf der Karte).
   *
   * NEUWAHL BEI JEDER NEUBERECHNUNG (bewusst): Suggest.compute() ermittelt den Grundschutz in jedem
   * Lauf neu, und zwar an derselben Stelle der Reihenfolge wie bisher (Einsatzaufgaben → GRUNDSCHUTZ
   * → Verstärkung/Flanke → Bereitstellungsraum; der Fehler aus 0.4.2, dass die Reserve den
   * Grundschutz verdrängt, bleibt behoben). Eine feste erste Wahl wäre falsch: ein Fahrzeug, das
   * zwischenzeitlich in den Einsatz gezogen wurde (Brandfläche verschoben, Wind gedreht, Fahrzeug von
   * Hand gesetzt), wäre sonst doppelt verplant – genau das, was die Rollentrennung ausschließt.
   *
   * Ohne Vorschlagslauf gibt die Funktion eine leere Liste zurück; alle Anzeigen (Karte, Fahrzeugliste,
   * Vorschläge, Export) führen den Grundschutz dann gar nicht.
   */
  function currentGrundschutz() {
    return { list: (S.sug && S.sug.grundschutz) || [] };
  }

  /**
   * Kurzname für Kartenmarker und Vorschlagskarten: Fahrzeugtyp-Kürzel UNVERÄNDERT (LF 10, HLF 20,
   * TLF 4000 …) plus Ortsangabe. Die Ortsangabe läuft seit 0.9.1 durch Dispatch.ortLabel()
   * (Festlegung Auftraggeber 29.11.2026); bis 0.9.0 stand hier die technische Kennung in
   * Kleinschreibung („LF 10 ru-winterscheid“).
   */
  function vehShort(v) {
    const w = Dispatch.ortLabel(v.kurz || v.wache || "");
    return `${v.typ}${w ? " " + String(w).slice(0, 16) : ""}`;
  }
  const anfLabel = (a) => (!a ? "–" : a.ok ? `${a.short.replace(/ \(geschätzt\)$/, "")}${a.fallback ? "" : " (geschätzt, kein Routing)"}` : `unbekannt (${a.reason})`);

  /** Rückzugswarnung (0.7.0) für die Fahrzeugkarte: kritisch = rot, knapp = gelb, sonst Fließtext. */
  function saWarnHtml(v) {
    const w = S.sa && S.sa.warnings.find((x) => x.positionId === v.id);
    if (!w) return "";
    if (w.status === "kritisch") return `<div class="msg err alert-msg"><b>Rückzug:</b> ${esc(w.text)}</div>`;
    if (w.status === "knapp") return `<div class="msg warn"><b>Rückzug:</b> ${esc(w.text)}</div>`;
    return `<p class="muted small"><b>Rückzug:</b> ${esc(w.text)}</p>`;
  }

  /**
   * Rollenzeile der Fahrzeugkarte (0.9.1): nennt die eine maßgebliche Rolle und den Bereich, in dem
   * das Fahrzeug geführt wird. Dadurch ist im Reiter „Lage“ nachvollziehbar, warum ein Fahrzeug im
   * Reiter „Wasser“ nicht auftaucht (Rollentrennung, Festlegung Auftraggeber 29.11.2026).
   */
  function rolleHtml(v) {
    const z = currentRollen();
    const e = z && z.byId.get(String(v.vehicleId));
    if (!e) return "";
    return `<p class="small rolle nur-schirm"><b>Rolle:</b> ${esc(e.rolle)} – Stufe ${e.stufe} (${esc(e.stufeLabel)}), geführt im ${esc(Rollen.BEREICH_LABEL[e.bereich])}. `
      + `Rollentrennung: dieses Fahrzeug wird <b>nicht zusätzlich</b> in der Wasserversorgung verplant.</p>`;
  }

  /**
   * Prüfergebnis eines behaltenen Elements (gesperrt, verschoben, von Hand gesetzt) mit der AKTUELLEN Prognose
   * (0.9.13, Suggest.compute bzw. moveVehicle). Neue Vorschläge haben keines: Sie erfüllen die Regeln immer.
   */
  function pruefHtml(s, was) {
    if (!s.check) return "";
    const text = `<b>${was} mit der aktuellen Prognose geprüft:</b> ${esc(s.check.text)}`;
    return s.check.ok ? `<p>${text}</p>` : `<div class="msg err pruef-fehler">${text}</div>`;
  }
  const pruefProto = (s) => (s.check ? { pruefung_erfuellt: !!s.check.ok, pruefung: s.check.text } : {});

  function vehCard(v, sub) {
    const tank = v.vehicle.tank_l === null || v.vehicle.tank_l === undefined ? "Tank offen" : `${v.vehicle.tank_l} l`;
    // 0.9.12: Der Rückzugstext steht in der eigenen Zeile (saWarnHtml), hier sonst wortgleich ein zweites Mal
    // 0.9.15: „Fahrweg:“ ebenso, solange der Standort der frische Vorschlag ist; danach bleibt der Satz in der alten Begründung
    const fahrweg = !v.check && v.fahrwegText || "";
    const grund = v.reason.replace(v.rueckzugText || "\u0000", "").replace((sub && S.sug.stageInfo?.reason) || "\u0000", "").replace(fahrweg || "\u0000", "");
    return `<div class="${sub ? "sug-sub" : "sug"}${v.locked ? " locked" : ""}${v.moved ? " moved" : ""}" data-id="${esc(v.id)}">
        <h3><span class="badge v">${esc(vehShort(v.vehicle))}</span> ${esc(v.task)} ${v.pflicht ? '<span class="flag w">Pflichtfahrzeug</span>' : ""}${v.spaet ? '<span class="flag nachr" title="Verstärkung: war für die Linie zu spät, eine zweite Linie kam nicht zustande. Trifft NACH der Front an der Linie ein.">Nachrücker</span>' : ""}${(v.lateFor || []).map((l) => `<span class="flag late">zu spät für Riegel ${esc(l)}</span>`).join("")}${v.moved ? '<span class="flag a">manuell verschoben</span>' : ""}${v.locked && !v.moved ? '<span class="flag w">gesperrt</span>' : ""}</h3>
        ${rolleHtml(v)}
        <p class="small anf"><b>Anfahrt:</b> ${esc(anfLabel(v.anfahrt))}</p>
        ${pruefHtml(v, "Standort")}
        <p>${v.check && v.source ? "<b>Begründung beim Vorschlag:</b> " : ""}${esc(grund.trim())}</p>
        ${fahrweg ? `<p><b>Fahrweg:</b> ${esc(fahrweg.trim())}</p>` : ""}
        ${saWarnHtml(v)}
        ${v.waterInfo ? `<p><b>Wasser:</b> ${esc(v.waterInfo)}</p>` : ""}
        <p class="muted small nur-schirm">${esc(v.vehicle.bezeichnung || "")}, ${esc(tank)} (${esc(v.vehicle.tank_quelle || "")}). Quelle: ${esc(v.source)}</p>
        <div class="btnrow"><button class="btn small" data-act="lock" type="button">${v.locked ? "Entsperren" : "Sperren (behalten)"}</button><button class="btn small danger" data-act="discard" type="button">Verwerfen</button><button class="btn small" data-act="zoom" type="button">Zeigen</button></div>
      </div>`;
  }

  /**
   * Fahrzeuge auf der Karte kollisionsfrei: gleiche Position (Bereitstellungsraum) oder auf dem Bildschirm
   * näher als ca. 40 px -> EIN Marker mit Liste. Wird bei jeder Zoomänderung neu gruppiert.
   */
  function vehicleGroups(list) {
    const groups = [];
    for (const v of list) {
      const p = map.latLngToLayerPoint([v.lat, v.lon]);
      const gq = groups.find((gr) => (gr.stage && v.stage && map.distance([gr.lat, gr.lon], [v.lat, v.lon]) < 1) || gr.p.distanceTo(p) < 40);
      if (gq) gq.items.push(v); else groups.push({ lat: v.lat, lon: v.lon, p, stage: !!v.stage, items: [v] });
    }
    return groups;
  }
  const vehLayer = L.layerGroup().addTo(sugLayer);
  // 0.9.4 (D): Offsets für den z-index der Fahrzeugmarker (Begründung in renderVehicleMarkers).
  // Zum Vergleich: Wasser-Becken 300, Brandflächen-Mittelpunkt 400, Pumpe/Verstärker 500.
  const VEH_Z = { kritisch: 3000, knapp: 2000, normal: 1000 };
  /*
   * 0.9.4 (D): Hülle der Fahrzeugmarker. Leaflet steckt das Symbol in eine Hülle
   * (.leaflet-marker-icon), die an der ursprünglichen Stelle bleibt, wenn declutterLabels() das
   * Symbol per transform verschiebt. Die leere Hülle fing dort Maus und Touch ab: gemessen lag am ▲
   * eines Warnmarkers die Hülle eines verschobenen Nachbarn – Hover und Ziehen trafen das falsche
   * Fahrzeug. Mit der Klasse wb-vmk ist die Hülle durchlässig, nur das sichtbare Symbol nimmt
   * Eingaben an (css/app.css). Leaflets Ereignisse kommen weiter an, weil sie von innen hochblubbern.
   */
  const VEH_ICON_CLS = "wb-vmk";
  function renderVehicleMarkers() {
    vehLayer.clearLayers();
    const res = S.sug;
    if (!res) return;
    for (const gr of vehicleGroups(res.vehicles)) {
      const isStage = gr.items.every((v) => v.stage);
      let icon, tip;
      // 0.9.2 Punkt B: Rückzugsstatus am Fahrzeugmarker. Schärfster Status der Gruppe bestimmt Rand
      // und Symbol; der Rechenweg steht im Tooltip (vorher am eigenen Warnschild, das 0.9.2 entfallen ist).
      const marks = gr.items.map((v) => SafeAreaUI.markerStatus(S.sa, v.id));
      const worst = marks.find((m) => m && m.status === "kritisch") || marks.find((m) => m && m.status === "knapp") || null;
      const saCls = worst ? ` ${worst.cls}` : "";
      const saSym = worst ? `<span class="sa-mk" aria-hidden="true">${worst.sym}</span>` : "";
      // 0.9.3 Punkt B: Kennwort „Nachrücker“ am Marker. Kurz, weil der Marker klein bleiben muss;
      // der Rechenweg steht im Hover-Fenster und in der Fahrzeugkarte.
      const nachrSym = '<span class="nachr-mk" title="Nachrücker: Verstärkung, trifft nach der Front an der Linie ein">Nachrücker</span>';
      // 0.9.12: Bei mehreren Fahrzeugen steht die Rückzugswarnung zuerst und nur einmal. Vorher hing sie an jeder Zeile und
      // der Rechenweg am Ende, wo das Hover-Fenster bei großen Gruppen abschnitt. Am Fahrzeug steht sie nur, wenn nicht alle betroffen sind.
      const betroffen = worst ? marks.filter((m) => m && m.status === worst.status).length : 0;
      const alle = betroffen === gr.items.length;
      const unsicher = (v) => v.check && !v.check.ok; // behaltener Standort, mit der aktuellen Prognose zu früh vom Feuer erreicht (0.9.13)
      const saZeile = (q) => (marks[q] && !alle ? ` – ${esc(marks[q].short)}` : "");
      const saKopf = !worst ? "" : `<b>${esc(worst.short)} (${esc(worst.status)}): ${alle ? `alle ${betroffen} Fahrzeuge` : `${betroffen} von ${gr.items.length} Fahrzeugen`}</b><br>`
        + `${worst.lines.slice(1).map((t) => esc(t.replace(/^Rechenweg:/, `Rechenweg für ${vehShort(gr.items[marks.indexOf(worst)].vehicle)}:`))).join("<br>")}<br><br>`;
      if (gr.items.length === 1) {
        const v = gr.items[0];
        icon = L.divIcon({ className: VEH_ICON_CLS, html: `<span class="veh-marker${v.locked ? " locked" : ""}${saCls}">${saSym || (unsicher(v) ? '<span class="sa-mk" aria-hidden="true">⚠</span>' : "")}${esc(vehShort(v.vehicle))}${v.spaet ? nachrSym : ""}</span>`, iconSize: null, iconAnchor: [30, 14] });
        tip = `${esc(v.vehicle.bezeichnung || v.vehicle.typ)}: ${esc(v.task)}<br>${unsicher(v) ? `<b>Standort nicht sicher:</b> ${esc(v.check.text)}<br>` : ""}Rolle ${esc(v.taskKind || "–")}${v.spaet ? "<br><b>Nachrücker</b>: Verstärkung der ersten Linie, keine zweite Linie möglich; trifft nach der Front an der Linie ein" : ""}<br>Anfahrt ${esc(anfLabel(v.anfahrt))}${(v.lateFor || []).length ? `<br>zu spät für Riegel ${esc(v.lateFor.join(", "))}` : ""}`;
        if (worst) tip += `<br>${worst.lines.map((t) => esc(t)).join("<br>")}`;
      } else if (isStage) {
        icon = L.divIcon({ className: VEH_ICON_CLS, html: `<div class="veh-group stage${saCls}">${saSym}<b>Bereitstellungsraum</b> <span class="cnt">${gr.items.length}</span><ul>${gr.items.map((v) => `<li>${esc(vehShort(v.vehicle))} – ${esc(v.role || v.task)}</li>`).join("")}</ul></div>`, iconSize: null, iconAnchor: [14, 14] });
        tip = `${saKopf}Bereitstellungsraum:<br>${gr.items.map((v, q) => `${esc(vehShort(v.vehicle))} – ${esc(v.role || "")}, Anfahrt ${esc(anfLabel(v.anfahrt))}${saZeile(q)}`).join("<br>")}`;
      } else {
        // dicht beieinander (Bildschirm): kompakter Sammelmarker, Liste im Tooltip; hineinzoomen trennt
        icon = L.divIcon({ className: VEH_ICON_CLS, html: `<span class="veh-marker multi${saCls}">${saSym}${gr.items.length} Fz${gr.items.some((v) => v.spaet) ? nachrSym : ""}</span>`, iconSize: null, iconAnchor: [18, 14] });
        tip = saKopf + gr.items.map((v, q) => `${esc(vehShort(v.vehicle))} (Rolle ${esc(v.taskKind || "–")})${v.spaet ? " <b>Nachrücker</b>" : ""}: ${esc(v.task)}, Anfahrt ${esc(anfLabel(v.anfahrt))}${unsicher(v) ? " – <b>Standort nicht sicher</b>" : ""}${saZeile(q)}`).join("<br>");
      }
      /*
       * 0.9.4 (D): Stapelreihenfolge. Leaflet legt jeden Marker mit z-index = Bildschirm-y (+ Offset)
       * in denselben markerPane. Beschriftungen (Isochronen „1 h“, „möglich bei …“, Riegel,
       * Rückzugsflächen, Grundschutz an der Wache, Ortsnamen) liegen damit über einem Fahrzeug,
       * sobald sie weiter südlich verankert sind. Gemessen (06.12.2026, Lage ohne OSM, Zoom 13–17):
       * die Grundschutz-Beschriftung einer Wache lag bei Zoom 13 über dem Warnmarker
       * „Bereitstellungsraum“ (z 561 gegen 399). Jetzt: Warnmarker über allem im markerPane, gewöhnliche
       * Fahrzeugmarker über allen Beschriftungen (Offsets in VEH_Z). Die Beschriftungen überlappen ein
       * Fahrzeug höchstens um ihre eigene Höhe (< 400 px), die Offsets liegen weit darüber.
       */
      const zIndexOffset = worst ? VEH_Z[worst.status] : VEH_Z.normal;
      const mk = L.marker([gr.lat, gr.lon], { icon, draggable: true, keyboard: false, zIndexOffset }).addTo(vehLayer);
      mk.bindTooltip(tip);
      mk.on("dragend", (e) => {
        // Leaflet liefert bei "dragend" KEIN e.latlng (nur bei "drag"/"move"); die neue Position steht am
        // Marker. Vorher lief hier ein TypeError und das Verschieben blieb ohne Wirkung (Fehler seit 0.3.0).
        const ll = e.target.getLatLng();
        for (const v of gr.items) {
          const rec = v.id === `fahrzeug:${v.vehicleId}` && S.manual.store.get(v.vehicleId);
          // 0.9.13: von Hand gesetzt – beide Marker gehören zu EINEM Standort, sonst laufen Liste und Vorschlag auseinander
          if (rec) S.manual.drop({ id: rec.id, label: rec.label, vehicle: rec.vehicle }, ll.lat, ll.lng, { from: "karte" });
          else moveVehicle(v, ll.lat, ll.lng);
        }
        // Rückzug neu prüfen: ein verschobener Standort kann die Fluchtzeit und damit die Warnung ändern.
        computeSafeAreas();
        refreshProtocol(); renderSuggestions();
      });
    }
  }
  map.on("zoomend", renderVehicleMarkers);

  // ---------------------------------------------------------------- Rückzugsflächen und Fluchtwege (0.7.0)
  // Zwei eigene Kartenebenen („Safe Areas“, „Fluchtwege“) hängen sich selbst in den Ebenenschalter.
  // Die Label-Entzerrung ist BEWUSST die vorhandene aus dieser Datei (scheduleDeclutter), das Modul
  // bringt keine zweite Lösung mit.
  const saUi = SafeAreaUI.create({
    map, L, layerControl: layerCtl,
    panelEl: $("sa-panel"), legendEl: $("sa-legend"),
    declutter: scheduleDeclutter,
    onDismiss(id) {
      const q = S.saState.dismissed.indexOf(id);
      if (q >= 0) S.saState.dismissed.splice(q, 1); else S.saState.dismissed.push(id);
      store.set("wb_sa_dismissed", S.saState.dismissed);
      Protocol.add("safearea_verworfen", { id, verworfen: q < 0 });
      computeSafeAreas();
      renderSuggestions();
      refreshProtocol();
      // 0.9.15: Die Standorte sind nach dem Fahrweg zu den Flächen gewählt, also mit dem neuen Stand neu suchen
      if (S.run && S.run.osmApplied) vorschlaegeNeu(q < 0 ? "Rückzugsfläche verworfen" : "Rückzugsfläche wieder aufgenommen");
    },
    onFocus(a) { map.setView([a.lat, a.lon], Math.max(map.getZoom(), 15)); },
  });

  // ---------------------------------------------------------------- Fahrzeuge per Drag & Drop (0.8.0)
  // Zieht man ein Fahrzeug aus der Liste (Reiter „Fahrzeuge“) oder von der Karte, prüft das Modul den
  // Ablageort mit der VORHANDENEN Prüfung Suggest.checkPosition und passt – nur wenn es sicher bleibt –
  // die zugeordnete Riegellinie an (Kriterium: Suggest.lineCellsOk, dieselbe Funktion wie in evalCells).
  S.manual = VehicleDrag.attach({
    map, P, listSelector: "#panel-fahrzeuge",
    lineName: (l) => `R${(S.sug ? S.sug.lines.indexOf(l) : -1) + 1}`,
    getState: () => ({
      grid: S.run && S.run.grid, result: S.run && S.run.result, ctx: S.sugCtx,
      lines: (S.sug && S.sug.lines) || [], waterPoints: allWaterPoints(),
      vehicles: S.vehicles, stations: S.stations, teil: S.sug && S.sug.lineInfo ? S.sug.lineInfo.teil : null,
    }),
    onError: (text) => { $("veh-errors").innerHTML = msg("err", esc(text)); },
    onDrop: (rec, chk, adj) => {
      Protocol.add("fahrzeug_gesetzt", VehicleDrag.protocolEntry("fahrzeug_gesetzt", rec, chk, adj));
      if (adj && adj.ok && adj.changed && S.sug) {
        const l = S.sug.lines.find((q) => q.id === rec.lineId);
        if (l) {
          l.latlngs = adj.latlngs; l.xy = adj.xy; l.cells = adj.cells; l.lengthM = adj.lengthM;
          Suggest.recheckLine(S.run.grid, S.sugCtx, P, l); // 0.9.13: Ankunftszeit und Vorlauf gehörten bis hierher zur alten Lage der Linie
          // Angepasste Linie sperren, sonst erzeugt der nächste Suggest.compute sie aus den
          // OSM-Kandidaten neu und die Anpassung ginge verloren (offener Punkt der Übergabe).
          l.locked = true;
          S.sugState.locked.set(l.id, l);
          Protocol.add("vorschlag_sperre", { id: l.id, gesperrt: true, grund: "Linie an das von Hand gesetzte Fahrzeug angepasst" });
          renderSuggestions();
        }
      }
      manualChanged();
    },
    onRemove: (rec, grund) => {
      Protocol.add("fahrzeug_entfernt", { fahrzeug: rec.label || rec.id, grund, von_hand: true });
      S.sugState.locked.delete(`fahrzeug:${rec.id}`);
      manualChanged();
    },
    onLock: (rec) => { Protocol.add("fahrzeug_sperre", { fahrzeug: rec.label || rec.id, gesperrt: !!rec.locked }); renderManualList(); refreshProtocol(); },
    onAfter: () => renderManualList(),
  });

  /**
   * Von Hand gesetzte Fahrzeuge stehen nach einer Neuberechnung auch in den Vorschlägen (id „fahrzeug:…“).
   * Bis 0.9.12 blieben sie dort nach dem Weiterziehen oder Entfernen am alten Ort stehen, samt Rückzugswarnung.
   * Hier werden Standort und Prüfung nachgeführt (0.9.13). Ergebnis: true, wenn sich etwas geändert hat.
   */
  function syncManual() {
    if (!S.sug || !S.sugCtx || !S.run) return false;
    let neu = false;
    S.sug.vehicles = S.sug.vehicles.filter((v) => {
      if (v.id !== `fahrzeug:${v.vehicleId}`) return true;
      const rec = S.manual.store.get(v.vehicleId);
      if (!rec) { S.sugState.locked.delete(v.id); neu = true; return false; }
      if (rec.lat !== v.lat || rec.lon !== v.lon) {
        Object.assign(v, { lat: rec.lat, lon: rec.lon, task: rec.task, lineId: rec.lineId || null });
        v.check = Suggest.checkPosition(S.run.grid, S.run.result, S.sugCtx, P, v.lat, v.lon, bereitMin(v));
        v.arrivalMin = v.check.arrivalMin; v.distTo1hM = v.check.distTo1hM;
        neu = true;
      }
      return true;
    });
    return neu;
  }
  /** Nach jeder Änderung an den von Hand gesetzten Fahrzeugen: Vorschläge, Rückzug und Liste auf denselben Stand. */
  function manualChanged() {
    const neu = syncManual();
    if (S.sa) computeSafeAreas();
    if (neu) renderSuggestions(); else renderManualList();
    refreshProtocol();
  }

  /** Liste der von Hand gesetzten Fahrzeuge unter den Einsatzvorschlägen (mit Sperre und Rückgängig). */
  function renderManualList() {
    const el = $("manual-list");
    if (!el || !S.manual) return;
    const all = S.manual.store.all;
    if (!all.length) { el.innerHTML = ""; return; }
    el.innerHTML = `<div class="sug moved" id="manual-box"><h3><span class="badge v">MAN</span> Von Hand gesetzte Fahrzeuge (${all.length})</h3>
      <p class="muted small">Aus der Fahrzeugliste auf die Karte gezogen. Gesperrte Fahrzeuge werden von „Vorschläge neu berechnen“ nicht umgesetzt. Prüfung und Warnung wie bei den Vorschlägen.</p>
      ${all.map((r) => `<div class="sug-sub${r.warn ? " moved" : ""}" data-man="${esc(r.id)}">
        <h3><span class="badge v">${esc(r.label || r.id)}</span> ${esc(r.task || "von Hand gesetzt")} ${r.locked ? '<span class="flag w">gesperrt</span>' : ""}${r.warn ? '<span class="flag o">Warnung</span>' : ""}</h3>
        <p class="small">${esc(r.checkShort || "")}</p>
        ${r.warn ? `<div class="msg err alert-msg">${esc(r.warn)}</div>` : ""}
        <div class="btnrow">
          <button class="btn small" type="button" data-man-act="lock" data-id="${esc(r.id)}">${r.locked ? "Entsperren" : "Sperren"}</button>
          <button class="btn small danger" type="button" data-man-act="remove" data-id="${esc(r.id)}">Entfernen</button>
          <button class="btn small" type="button" data-man-act="zoom" data-id="${esc(r.id)}">Zeigen</button>
        </div></div>`).join("")}
      <div class="btnrow">
        <button class="btn small" type="button" data-man-act="undo"${S.manual.store.canUndo ? "" : " disabled"}>Rückgängig</button>
        <button class="btn small" type="button" data-man-act="redo"${S.manual.store.canRedo ? "" : " disabled"}>Wiederherstellen</button>
      </div></div>`;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-man-act]");
    if (!b || !S.manual) return;
    const id = b.dataset.id, act = b.dataset.manAct;
    if (act === "lock") { const r = S.manual.store.get(id); S.manual.setLocked(id, !(r && r.locked)); }
    else if (act === "remove") S.manual.remove(id, "über die Liste entfernt");
    else if (act === "zoom") { const r = S.manual.store.get(id); if (r) map.setView([r.lat, r.lon], Math.max(map.getZoom(), 16)); }
    else if (act === "undo") { S.manual.undo(); Protocol.add("rueckgaengig", { bereich: "von Hand gesetzte Fahrzeuge" }); manualChanged(); }
    else if (act === "redo") { S.manual.redo(); Protocol.add("wiederherstellen", { bereich: "von Hand gesetzte Fahrzeuge" }); manualChanged(); }
    renderManualList();
  });

  /**
   * Rückzugsflächen, Wegenetz und Fahrweg je Zelle für die aktuelle Prognose (0.9.15). Die Standortwahl braucht sie vor
   * den Vorschlägen, computeSafeAreas() danach. Gemerkt je Prognose und Stand der verworfenen Flächen. Der Fahrweg wird
   * getrennt gerechnet: Ein Fehler dort darf nur die Bevorzugung kosten, nicht die Rückzugsprüfung.
   */
  function rueckzugsGrundlage() {
    const run = S.run, key = [...S.saState.dismissed].sort().join("|");
    if (run.rueckzug && run.rueckzug.key === key) return run.rueckzug;
    const osm = run.osmApplied || null;
    if (osm && S.osm && !osm.safeAreaExtra) osm.safeAreaExtra = SafeArea.rasterExtra(run.grid, S.osm.json);
    const inp = { grid: run.grid, result: run.result, osm, ignition: run.ignition, weatherHours: run.hours, P, state: S.saState };
    const found = SafeArea.findAreas(inp), wege = SafeArea.wegeModell({ ...inp, areas: found.areas });
    let feld;
    run.rueckzug = { key, found, wege, fahrweg: () => (feld === undefined ? (feld = SafeArea.fahrwegFeld({ ...inp, areas: found.areas, wege })) : feld) };
    return run.rueckzug;
  }

  /**
   * Rückzugsflächen, Fluchtwege und Warnungen berechnen. Läuft am Ende von computeSuggestions(),
   * also bei JEDER Neuberechnung (Prognose, Vorschläge neu, Fahrzeug verschoben, Fläche verworfen).
   * Ohne OSM-Daten wird NICHTS erfunden: dann bleibt nur die abgebrannte Fläche plus Hinweis.
   */
  function computeSafeAreas() {
    const run = S.run;
    if (!run || !S.sug) { S.sa = null; saUi.render(null, null); return; }
    const positions = S.sug.vehicles.map((v) => ({
      id: v.id, vehicleId: v.vehicleId, lat: v.lat, lon: v.lon,
      label: v.task, taskKind: v.taskKind, readyMin: bereitMin(v), // Weg muss offen sein, wenn das Fahrzeug einsatzbereit ist (0.9.12)
      name: v.vehicle ? (v.vehicle.bezeichnung || v.vehicle.typ) : v.vehicleId,
    }));
    const { found, wege } = rueckzugsGrundlage();
    S.sa = SafeArea.plan({
      grid: run.grid, result: run.result, osm: run.osmApplied || null, ignition: run.ignition,
      weatherHours: run.hours, positions, P, state: S.saState, found, wege,
    });
    saUi.render(S.sa, run.grid);
    Protocol.add("safearea", SafeArea.forProtocol(S.sa));
    // Der Satz „Rückzugsweg nicht geprüft.“ aus js/suggest.js ist jetzt falsch – durch das Ergebnis ersetzen.
    // 0.9.12: auch eine FRÜHERE Bewertung ersetzen. Bis 0.9.11 blieb nach „Fläche verwerfen“ oder nach dem
    // Verschieben der alte Text stehen („Weg bis dahin frei“), obwohl die neue Bewertung „kritisch“ lautete.
    const ungeprueft = " Rückzugsweg nicht geprüft.";
    for (const v of S.sug.vehicles) {
      const w = S.sa.warnings.find((x) => x.positionId === v.id);
      if (!w) continue;
      if (v.rueckzugText) v.reason = v.reason.replace(v.rueckzugText, ungeprueft);
      v.rueckzugText = " Rückzug: " + w.text;
      v.reason = v.reason.replace(ungeprueft, () => v.rueckzugText);
    }
    // Warnungen in die vorhandene Warnliste der Vorschläge: erst die alten Rückzugswarnungen entfernen,
    // damit beim Verwerfen einer Fläche keine veralteten Zeilen stehen bleiben.
    S.sug.alerts = (S.sug.alerts || []).filter((a) => !/^ACHTUNG Rückzug/.test(a)).concat(S.sa.alerts);
    return S.sa;
  }

  /**
   * Überlappende Kartenbeschriftungen entzerren (nur Anzeige, 0.4.2). Fahrzeug-, Linien-, Prüfgrenzen- und
   * Horizont-Label werden gemessen und, wenn sie sich überdecken, schrittweise nach oben/unten versetzt
   * (die Markerposition selbst bleibt unverändert). Reihenfolge: Fahrzeuge zuerst, damit sie ihren Platz
   * behalten und die übrigen Label ausweichen.
   */
  /*
   * 0.9.1 (Festlegung Auftraggeber 29.11.2026, Punkt L): Die Rollen der Wassermarker stehen jetzt als
   * KURZWORT auf dem Marker („Riegel“, „Objekt“, „Pumpe“, „Verstärker“) statt als Buchstabe.
   * Damit sind .wcons und .wpump keine kleinen runden Symbole mehr, sondern 50–80 px breite
   * Beschriftungsfelder. Als UNVERSCHIEBBARE Hindernisse (FIXED_SEL) hätten sie in dichter Lage
   * reihum die Fahrzeug- und Linienbeschriftungen verdrängt: gemessen 4 Überdeckungen vor der
   * Umstellung, 12 danach, solange sie in FIXED_SEL standen.
   * Sie sind deshalb nach LABEL_SEL gewandert – sie weichen jetzt selbst aus, statt zu verdrängen,
   * und zwar mit dem niedrigsten Vorrang (rank 3), damit Fahrzeuge, Linien, Prüfgrenzen und
   * Rettungspunkte ihren Platz behalten. In FIXED_SEL bleiben nur die punktgenauen Marker, deren
   * Position selbst die Information ist: Eckpunkte der Brandfläche, Entnahmestellen, Becken.
   */
  const LABEL_SEL = ".veh-marker,.veh-group,.line-label,.ready-label,.hz-label,.sa-label,.wcons,.wpump";
  // feste Marker, denen die Beschriftungen ausweichen (Wassermodul: Becken, Entnahmestellen).
  // .wveh bleibt bewusst draußen: Wasserfahrzeuge bewegen sich im Zeitverlauf, eine Entzerrung je Frame wäre teuer.
  const FIXED_SEL = ".vx-marker,.water-marker,.wbasin,.wsrc";
  let declutterPending = false;
  function declutterLabels() {
    const els = [...document.querySelectorAll(`#map ${LABEL_SEL.split(",").join(",#map ")}`)];
    if (!els.length) return;
    for (const el of els) el.style.transform = "";
    // Vorrang beim Platzieren: Fahrzeuge zuerst (0), dann Linien (1), dann die übrigen
    // Einsatzbeschriftungen (2), zuletzt die Wassermarker-Beschriftungen (3) – sie weichen allen aus.
    /*
     * 0.9.4 (D): Fahrzeugmarker mit Rückzugswarnung (Rang −1) werden ZUERST gesetzt. Damit weicht
     * keine Beschriftung (auch kein anderes Fahrzeug) einem Warnmarker den Platz ab; alle anderen
     * weichen ihm aus. Ausgeblendet wird ein Warnmarker nie (nur Rang 3 wird ausgeblendet).
     * Ein Warnmarker rückt nur noch ab von festen Punktmarkern (FIXED_SEL: Eckpunkte, Becken,
     * Entnahmestellen) und von anderen Warnmarkern. Gemessen 06.12.2026: Ganz ohne Verschieben lagen
     * bei Zoom 16/17 je zwei Warnmarker bis zu 7.700 px² übereinander und verdeckten sich gegenseitig.
     */
    const istWarn = (el) => el.classList.contains("sa-krit") || el.classList.contains("sa-knapp");
    const rank = (el) => (istWarn(el) ? -1 : el.classList.contains("veh-marker") || el.classList.contains("veh-group") ? 0
      : el.classList.contains("line-label") ? 1
        : el.classList.contains("wcons") || el.classList.contains("wpump") ? 3 : 2);
    for (const el of els) el.classList.remove("wb-label-off");
    const items = els.map((el) => ({ el, r: el.getBoundingClientRect(), rank: rank(el) }))
      .filter((it) => it.r.width > 0 && it.r.height > 0)
      .sort((a, b) => a.rank - b.rank || a.r.top - b.r.top);
    let ausgeblendet = 0;
    // feste Hindernisse (nicht verschiebbar): Stützpunkte der Brandfläche, Entnahmestellen
    const placed = [...document.querySelectorAll(`#map ${FIXED_SEL.split(",").join(",#map ")}`)]
      .map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0)
      .map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
    const hits = (r) => placed.some((q) => r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 2 && r.bottom > q.top - 2);
    for (const it of items) {
      const h = it.r.height + 4;
      // Kandidaten: erst senkrecht versetzen (abwechselnd nach oben/unten), dann zusätzlich waagerecht
      // 0.9.1: Suchraum erweitert (vorher ±8 Zeilen senkrecht und ±0,6 Breiten waagerecht). Mit der
      // Festlegung vom 29.11.2026 stehen deutlich mehr Fahrzeuge dicht an einer Linie, und die
      // Wassermarker tragen jetzt Wörter statt Buchstaben: in dichter Lage blieben 3 Beschriftungen
      // ohne freien Platz. Mit dem größeren Suchraum bleibt keine übrig.
      const cand = [[0, 0]];
      for (let step = 1; step <= 12; step++) for (const sg of [-1, 1]) cand.push([0, sg * step * h]);
      for (const f of [0.6, 1.2]) for (const dx of [-1, 1]) for (let step = 0; step <= 10; step++) for (const sg of [-1, 1]) cand.push([dx * (it.r.width * f), sg * step * h]);
      let best = null;
      for (const [dx, dy] of cand) {
        if (!hits({ left: it.r.left + dx, right: it.r.right + dx, top: it.r.top + dy, bottom: it.r.bottom + dy })) { best = [dx, dy]; break; }
      }
      /*
       * Kein freier Platz. Für Einsatzbeschriftungen (Rang 0–2) bleibt die Beschriftung stehen –
       * eine überlagerte Fahrzeug- oder Linienangabe ist besser als gar keine.
       * Für die Wassermarker-Beschriftungen (Rang 3, „Riegel“/„Objekt“/„Pumpe“/„Verstärker“) wird
       * sie AUSGEBLENDET (0.9.1): Seit sie Kurzwörter statt Buchstaben tragen, sind sie 50–80 px
       * breit; in dichter Lage blieben sonst Überlagerungen stehen, die die Lageinformation
       * verdecken (gemessen 35 in der Testlage). Beim Hineinzoomen erscheinen sie wieder. Dieselbe
       * Regel gilt für die Rettungspunkt-Nummern und die Ortsnamen.
       */
      if (!best && it.rank >= 3) { it.el.classList.add("wb-label-off"); ausgeblendet++; continue; }
      const [dx, dy] = best || [0, 0];
      if (dx || dy) it.el.style.transform = `translate(${Math.round(dx)}px, ${dy}px)`;
      placed.push({ left: it.r.left + dx, right: it.r.right + dx, top: it.r.top + dy, bottom: it.r.bottom + dy });
    }
    declutterStats = { label: items.length, ausgeblendet };
  }
  /** Messwerte der letzten Entzerrung (für Test und Bericht). */
  let declutterStats = { label: 0, ausgeblendet: 0 };
  function scheduleDeclutter() {
    if (declutterPending) return;
    declutterPending = true;
    requestAnimationFrame(() => {
      declutterPending = false;
      try { declutterLabels(); } catch { /* nur Anzeige */ }
      // 0.9.1: Die Ortsnamen weichen ERST danach aus – sie haben den niedrigsten Vorrang und
      // müssen die endgültigen Plätze der Einsatzbeschriftungen kennen.
      if (ortLayer && ortLayer.refresh) { try { ortLayer.refresh(); } catch { /* nur Anzeige */ } }
    });
  }
  map.on("zoomend moveend", scheduleDeclutter);

  /**
   * Einsatzbereitschaft eines Fahrzeugs an seinem JETZIGEN Standort (min ab Prognosebeginn), nach derselben Regel
   * wie bei den Vorschlägen (Dispatch.readiness: eigene Löschzüge 25/40 min, sonst Anfahrt + Aufbau).
   * 0.9.12: Bereitstellung und von Hand gesetzte Fahrzeuge bringen keine Zeit mit, verschobene nur die des alten
   * Standorts. Ohne sie prüfte der Rückzug nicht, ob das Fahrzeug erst nach dem spätesten Aufbruch eintrifft.
   */
  function bereitMin(v) {
    if (Number.isFinite(v.readyMin) && !v.moved) return v.readyMin;
    const setup = v.taskKind === "Objektschutz" ? P.suggestions.objectSetupMin : P.suggestions.setupMin;
    const r = v.vehicle ? Dispatch.readiness(v.vehicle, Dispatch.stationMap(S.stations), v.lat, v.lon, setup, P, S.sug && S.sug.lineInfo ? S.sug.lineInfo.teil : null) : null;
    return r && r.ok ? r.ready : P.suggestions.anfahrtMin + setup; // Anfahrt unbekannt: pauschaler Ersatzwert wie in js/suggest.js
  }

  function moveVehicle(v, lat, lon) {
    v.lat = lat; v.lon = lon; v.moved = true; v.locked = true;
    const e = Dispatch.estimate(v.vehicle, Dispatch.stationMap(S.stations), lat, lon, P);
    v.readyMin = bereitMin(v); // 0.9.12: vorher Anfahrt + Aufbau, die Vorgabe 25/40 min der eigenen Löschzüge galt hier nicht
    const chk = Suggest.checkPosition(S.run.grid, S.run.result, S.sugCtx, P, v.lat, v.lon, v.readyMin);
    if (e.ok) v.anfahrt = e;
    v.check = chk;
    S.sugState.locked.set(v.id, v);
    Protocol.add("vorschlag_verschoben", { id: v.id, lat: +v.lat.toFixed(6), lon: +v.lon.toFixed(6), pruefung: chk.text });
  }

  /**
   * Hinweis mit langer Fahrzeugliste (über 12 Einträge): im Ausdruck steht die Zahl statt der Namen (0.9.12,
   * sonst füllten drei Hinweise zwei Seiten). Auf dem Bildschirm unverändert. Es zählen nur Doppelpunkt, Komma
   * und Semikolon außerhalb von Klammern: In den Klammern stehen Bedingungen, Einheiten und Riegel.
   */
  function noteHtml(n) {
    let k = -1, tiefe = 0, teile = 1;
    for (let i = 0; i < n.length; i++) {
      const c = n[i];
      if (c === "(") tiefe++; else if (c === ")") tiefe--;
      else if (tiefe === 0 && k < 0 && c === ":" && n[i + 1] === " ") k = i;
      else if (tiefe === 0 && k >= 0 && (c === "," || c === ";")) teile++;
    }
    if (k < 0 || teile <= 12) return esc(n);
    return `${esc(n.slice(0, k + 2))}<span class="nur-schirm">${esc(n.slice(k + 2))}</span><span class="nur-druck">${teile} Fahrzeuge (Namen in der App).</span>`;
  }

  function renderSuggestions() {
    sugLayer.clearLayers();
    vehLayer.addTo(sugLayer);
    const res = S.sug;
    if (!res) { $("suggestions").innerHTML = ""; return; }
    // 0.9.13: Warnungen zu behaltenen Elementen immer aus dem jetzigen Stand, sonst bleiben sie nach dem Verschieben stehen
    res.alerts = [...Suggest.keptAlerts(res), ...(res.alerts || []).filter((a) => !Suggest.KEPT_ALERT.test(a))];
    const html = [];
    const li = res.lineInfo;
    if (res.alerts && res.alerts.length) html.push(res.alerts.map((a) => `<div class="msg err alert-msg">${esc(a)}</div>`).join(""));
    html.push('<div id="sug-wasser" aria-live="polite"></div>');
    if (li) html.push(msg(li.anfahrtSource === "pauschal" ? "warn" : "", `Früheste Einsatzbereitschaft eines Löschfahrzeugs: <b>${li.readyMin} min</b> nach Prognosebeginn – ${esc(li.readyText)}.${li.second ? ` Weitere Fahrzeuge später, z. B. ${esc(li.second.text)} (zweite, fein gepunktete Prüfgrenze bei ${li.second.checkMin} min).` : ""} Je Riegelabschnitt wird geprüft, ob das zugeordnete Fahrzeug rechtzeitig bereit ist. Vorgeschlagen werden nur Linien, die zu diesem Zeitpunkt zuzüglich ${li.leadMinRequired} min Mindest-Wirkzeit (also bei ${li.checkMin} min, lila gepunktete Linie auf der Karte) vollständig außerhalb der „möglich“-Zone liegen, quer zur Hauptausbreitungsrichtung und vor der Front.`));
    if (li && !res.lines.length) html.push(`<div class="msg err" id="no-line">${esc(li.reason)}</div>`);
    // Prüfgrenze der Riegel: "möglich"-Zone zum Prüfzeitpunkt (Bereitschaft + Mindest-Wirkzeit) als Linie
    if (li && S.run) {
      const g = S.run.grid, tP = Suggest.possibleTimes(S.run.result, P);
      const c = Contour.contourPolygons(tP, g.nx, g.ny, li.checkMin, { smooth: P.display.contour.chaikinIterations, simplify: P.display.contour.simplifyCells, maxValid: Math.max(...S.run.result.horizons) * 60, source: (() => { const m = new Uint8Array(g.nx * g.ny); for (const k of S.run.ignition) m[k] = 1; return m; })() });
      const toLL = (r) => r.map(([x, y]) => g.proj.toLatLng(g.x0 + x * g.cell, g.y0 + y * g.cell));
      if (c.rings.length) {
        L.polygon(c.rings.map(toLL), { fill: false, color: "#6a1b9a", weight: 2.5, dashArray: "2 6", lineCap: "round", interactive: false, className: "wb-ready" }).addTo(sugLayer);
        const ring = c.rings.reduce((a, b) => (b.length > a.length ? b : a));
        const dir = (S.run.metrics.mainDirDeg ?? 0) * Math.PI / 180;
        const top = ring.reduce((a, b) => (b[0] * Math.sin(dir) + b[1] * Math.cos(dir) > a[0] * Math.sin(dir) + a[1] * Math.cos(dir) ? b : a));
        L.marker(toLL([top])[0], { icon: L.divIcon({ className: "", html: `<span class="ready-label">„möglich“ bei ${li.checkMin} min</span>`, iconSize: null, iconAnchor: [-6, 24] }), interactive: false, keyboard: false }).addTo(sugLayer);
      }
      // zweite Prüfgrenze (z. B. Löschzug aus dem anderen Gemeindeteil, 40 min + Wirkzeit)
      if (li.second) {
        const c2 = Contour.contourPolygons(tP, g.nx, g.ny, li.second.checkMin, { smooth: P.display.contour.chaikinIterations, simplify: P.display.contour.simplifyCells, maxValid: Math.max(...S.run.result.horizons) * 60, source: (() => { const m = new Uint8Array(g.nx * g.ny); for (const k of S.run.ignition) m[k] = 1; return m; })() });
        if (c2.rings.length) {
          L.polygon(c2.rings.map(toLL), { fill: false, color: "#6a1b9a", weight: 1.8, opacity: 0.8, dashArray: "1 9", lineCap: "round", interactive: false, className: "wb-ready2" }).addTo(sugLayer);
          const ring2 = c2.rings.reduce((a, b) => (b.length > a.length ? b : a));
          const d2 = (S.run.metrics.mainDirDeg ?? 0) * Math.PI / 180;
          const top2 = ring2.reduce((a, b) => (b[0] * Math.sin(d2) + b[1] * Math.cos(d2) > a[0] * Math.sin(d2) + a[1] * Math.cos(d2) ? b : a));
          L.marker(toLL([top2])[0], { icon: L.divIcon({ className: "", html: `<span class="ready-label r2">„möglich“ bei ${li.second.checkMin} min</span>`, iconSize: null, iconAnchor: [-6, 24] }), interactive: false, keyboard: false }).addTo(sugLayer);
        }
      }
    }
    if (res.notes.length) html.push(res.notes.map((n) => msg("warn", noteHtml(n))).join(""));
    res.lines.forEach((l, idx) => {
      const name = `R${idx + 1}`;
      L.polyline(l.latlngs, { color: "#ffffff", weight: 12, opacity: 0.9 }).addTo(sugLayer);
      L.polyline(l.latlngs, { color: "#6a1b9a", weight: 7, dashArray: l.locked ? null : "14 8" }).addTo(sugLayer);
      const mid = l.latlngs[Math.floor(l.latlngs.length / 2)];
      L.marker(mid, { icon: L.divIcon({ className: "", html: `<span class="line-label">${name}${[l.locked && "gesperrt", l.check && !l.check.ok && "ungültig"].filter(Boolean).join(", ").replace(/.+/, " ($&)")}</span>`, iconSize: null, iconAnchor: [-8, 10] }), keyboard: false }).addTo(sugLayer);
      const nVeh = res.vehicles.filter((v) => v.lineId === l.id).length;
      html.push(`<div class="sug${l.locked ? " locked" : ""}" data-id="${esc(l.id)}">
        <h3><span class="badge l">${name}</span> Riegelstellung / Abwehrlinie ${l.locked ? '<span class="flag w">gesperrt</span>' : ""}</h3>
        ${pruefHtml(l, "Linie")}
        <p>${l.check ? "<b>Begründung beim Vorschlag:</b> " : ""}${esc(l.reason)}</p>
        <p class="small"><b>Vorlauf:</b> ${l.leadMin !== undefined ? esc(Suggest.fmtMin(l.leadMin)) : "–"} nach Einsatzbereitschaft · <b>Fahrzeuge:</b> ${nVeh}</p>
        <p class="muted small">Quelle: ${esc(l.source)}</p>
        <div class="btnrow"><button class="btn small" data-act="lock" type="button">${l.locked ? "Entsperren" : "Sperren (behalten)"}</button><button class="btn small danger" data-act="discard" type="button">Verwerfen</button><button class="btn small" data-act="zoom" type="button">Zeigen</button></div>
      </div>`);
    });
    renderVehicleMarkers();
    scheduleDeclutter();
    const stageVeh = res.vehicles.filter((v) => v.stage && !v.moved);
    res.vehicles.filter((v) => !(v.stage && !v.moved)).forEach((v) => html.push(vehCard(v, false)));
    if (stageVeh.length) {
      html.push(`<div class="sug stage" data-id="stage">
        <h3><span class="badge v">BR</span> Bereitstellungsraum (${stageVeh.length} Fahrzeuge)</h3>
        <p>${esc(res.stageInfo?.reason || "")}</p>
        ${stageVeh.map((v) => vehCard(v, true)).join("")}
      </div>`);
    }
    if (!res.lines.length && !res.vehicles.length) html.push(msg("warn", "Keine Vorschläge möglich (z. B. keine Ausbreitung im Horizont oder keine sicheren Standorte)."));
    html.push(gsHtml(res.grundschutz, false));
    $("suggestions").innerHTML = html.join("");
    renderWaterLage();
    renderWater();
    renderStations();
    renderVehicles();
    renderManualList();
  }

  function gsHtml(list) {
    if (!list || !list.length) return "";
    const rows = list.map((a) => {
      const name = a.wache ? a.wache.name : Dispatch.ortLabel(a.wacheId);
      const v = a.vehicle;
      const opts = [`<option value="">automatisch</option>`, ...a.candidates.map((id) => { const c = S.vehicles.find((x) => x.id === id); return `<option value="${esc(id)}"${S.gsOverride[a.wacheId] === id ? " selected" : ""}>${esc(c ? `${c.bezeichnung || c.typ} (${c.kommune || "?"})` : id)}</option>`; })];
      return `<div class="sug-sub gs" data-gs="${esc(a.wacheId)}">
        <h3><span class="badge gsb">GS</span> Grundschutz ${esc(name)} ${v ? `<span class="flag w">${a.manual ? "manuell" : "automatisch"}</span>` : '<span class="flag o">nicht sichergestellt</span>'}</h3>
        ${v ? `<p><b>${esc(v.bezeichnung || v.typ)}</b> (${esc(a.kommune || "")}) – Anfahrt zum Gerätehaus: ${esc(a.anfahrt && a.anfahrt.ok ? a.anfahrt.text : `unbekannt (${a.anfahrt ? a.anfahrt.reason : "–"})`)}</p>` : `<p class="ov">Kein Fahrzeug aus Nachbarkommune verfügbar – Grundschutz nicht sichergestellt.</p>`}
        ${a.wache && !Dispatch.hasCoord(a.wache) ? '<p class="small muted">Gerätehaus ohne Koordinate: Auswahl nur nach Typ/Listenreihenfolge, Anfahrtszeit unbekannt.</p>' : ""}
        ${a.candidates.length ? `<label class="small">Fahrzeug tauschen <select data-gs-sel="${esc(a.wacheId)}">${opts.join("")}</select></label>` : ""}
      </div>`;
    }).join("");
    return `<div class="sug gsbox" id="gs-box"><h3><span class="badge gsb">GS</span> Grundschutz Gerätehäuser (Fahrzeuge aus Nachbarkommunen)</h3>
      <p class="small muted">Annahme: je Gerätehaus ein wasserführendes Fahrzeug einer anderen Kommune, bevorzugt HLF/LF, dann TLF/MLF/TSF-W, kürzeste geschätzte Anfahrt; nicht im Einsatz eingeplant, nicht doppelt.</p>${rows}</div>`;
  }
  document.addEventListener("change", (e) => {
    const sel = e.target.closest && e.target.closest("select[data-gs-sel]");
    if (!sel) return;
    const id = sel.dataset.gsSel;
    if (sel.value) S.gsOverride[id] = sel.value; else delete S.gsOverride[id];
    store.set("wb_gs_override", S.gsOverride);
    Protocol.add("grundschutz_manuell", { geraetehaus: id, fahrzeug: sel.value || "automatisch" });
    if (S.run) computeSuggestions(true); else { renderVehicles(); renderStations(); refreshProtocol(); }
  });

  $("suggestions").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const id = btn.closest("[data-id]").dataset.id;
    const all = [...S.sug.lines, ...S.sug.vehicles];
    const s = all.find((x) => x.id === id);
    if (!s) return;
    const act = btn.dataset.act;
    if (act === "zoom") {
      if (s.type === "linie") map.fitBounds(L.latLngBounds(s.latlngs).pad(0.5)); else map.setView([s.lat, s.lon], 16);
      return;
    }
    if (act === "lock") {
      s.locked = !s.locked;
      if (s.locked) S.sugState.locked.set(s.id, s); else { S.sugState.locked.delete(s.id); s.moved = false; }
      Protocol.add("vorschlag_sperre", { id: s.id, gesperrt: s.locked });
    } else if (act === "discard") {
      S.sugState.locked.delete(s.id);
      S.sugState.excluded.add(s.type === "linie" ? s.candId : s.vehicleId);
      S.sug.lines = S.sug.lines.filter((x) => x.id !== id);
      S.sug.vehicles = S.sug.vehicles.filter((x) => x.id !== id);
      Protocol.add("vorschlag_verworfen", { id: s.id });
      $("sug-diff").innerHTML = msg("", "Vorschlag verworfen. „Vorschläge neu berechnen“ verteilt die Fahrzeuge neu.");
    }
    refreshProtocol(); renderSuggestions();
  });

  // ---------------------------------------------------------------- Wasser
  /*
   * FEHLERBEHEBUNG 0.9.1 (B), URSACHE 2: ZWEI Ebenen für dieselbe Sache.
   * Bis 0.9.0 standen im Ebenenschalter „Wasserentnahmestellen“ (diese Ebene, mit Bearbeiten und
   * Verifizieren) und „Wasser: Entnahmestellen + Abnehmer (Modul)“ (js/water-ui.js, layers.sources)
   * mit denselben Punkten. onWaterTab() hat sie je nach geöffnetem Reiter gegeneinander
   * aus- und eingeschaltet (js/app.js:2113-2117 alt) und damit das Häkchen des Anwenders
   * überschrieben: beim Öffnen des Reiters „Wasser“ wurde „Wasserentnahmestellen“ von der Karte
   * genommen, von Hand wieder gesetzte Häkchen hielten bis zum nächsten Reiterwechsel.
   *
   * ZUSAMMENGEFÜHRT auf DIESE Ebene. „Wasser: Entnahmestellen + Abnehmer (Modul)“ fällt als Eintrag
   * für die Entnahmestellen weg und heißt nur noch „Wasser: Abnehmer (Modul)“; die Modul-Ebene
   * zeichnet keine Entnahmestellen mehr (js/water-ui.js, drawStatic). Dafür übernimmt diese Ebene
   * die Angaben des Wassermoduls (Typ, Ergiebigkeit, Vorrat, Ablehnungsgrund), sobald ein
   * Versorgungsplan vorliegt. Das Umschalten nach Reiter ist entfallen.
   */
  /** Entnahmestellen des aktuellen Versorgungsplans nach Kennung (für die Zusatzangaben am Marker). */
  function waterPlanById() {
    const m = new Map();
    const res = waterUI && waterUI.result;
    if (!res) return m;
    for (const s of res.plan.sources || []) m.set(String(s.id), { s, used: true });
    for (const s of res.plan.sourcesRejected || []) m.set(String(s.id), { s, used: false });
    return m;
  }
  /*
   * 0.9.8: Art einer von Hand gesetzten Entnahmestelle wählen (Vorgabe Auftraggeber 24.12.2026).
   * Bis 0.9.7 hatten Handpunkte keine Art; auch eine Saugstelle rechnete wie ein Hydrant mit 800 l/min.
   * Als Dialog, nicht im Fenster am Punkt: Dort verdeckte das Windfeld die Auswahl, und auf dem
   * Handy ist die Karte dafür zu klein (gemessen 390 × 780).
   */
  function waterArtDialog(id, neu) {
    const w = allWaterPoints().find((x) => x.id === id);
    if (!w) return;
    const box = $("modal-water"), wert = $("wart-wert"), err = $("wart-err");
    const typOf = (key) => Water.MANUELL_TYPEN.find((t) => t.key === key) || null;
    const lpm = P.wasser.quellen.unbekannt.defaultLpm;
    $("wart-list").innerHTML = [...Water.MANUELL_TYPEN, { key: "", label: "Unbekannt" }].map((t) =>
      `<label class="wart-opt"><input type="radio" name="wart" value="${esc(t.key)}"${!neu && (w.wasserTyp || "") === t.key ? " checked" : ""}> <span>${esc(t.label).replace("Löschwasser", "Löschwasser&shy;")}</span></label>`).join("");
    const gewaehlt = () => $("wart-list").querySelector("input:checked");
    const sync = () => {
      const r = gewaehlt(), t = r && typOf(r.value), f = t && t.feld ? Water.MANUELL_FELDER[t.feld] : null;
      $("wart-feld").hidden = !f;
      if (f) $("wart-feld-name").textContent = `${f.label} (falls bekannt)`;
      $("wart-hint").textContent = t ? t.hinweis || "" : `Ohne Art rechnet die App wie bei einem Hydranten mit ${lpm} l/min (Annahme).`;
      err.textContent = "";
    };
    const alt = typOf(w.wasserTyp);
    wert.value = alt && alt.feld && w[alt.feld] ? w[alt.feld] : "";
    // Beim Wechsel der Art die Zahl leeren: l/min und m³ dürfen nicht verwechselt werden
    $("wart-list").onchange = () => { wert.value = ""; sync(); };
    const zu = () => { box.hidden = true; box.onkeydown = null; };
    const abbruch = () => { zu(); if (neu) waterChanged("Entnahmestelle gesetzt, Art offen"); };
    $("btn-wart-close").textContent = neu ? "Später wählen" : "Abbrechen";
    $("btn-wart-close").onclick = abbruch;
    box.onkeydown = (e) => { if (e.key === "Escape") abbruch(); };
    $("btn-wart-apply").onclick = () => {
      const r = gewaehlt();
      if (!r) { err.textContent = "Bitte eine Art wählen."; return; }
      // Unlesbare Eingaben liefert type=number als leeren Wert: nicht still als „nicht bekannt“ übernehmen
      const e = Water.manuelleArt(r.value, wert.validity.badInput ? "?" : wert.value);
      if (!e.ok) { err.textContent = e.fehler; wert.focus(); return; }
      zu();
      S.waterEdits[id] = { ...(S.waterEdits[id] || {}), ...e.edit };
      store.set("wb_water_edits", S.waterEdits);
      Protocol.add("entnahmestelle", { id, aenderung: S.waterEdits[id] });
      waterChanged(`Entnahmestelle ${neu ? "gesetzt" : "geändert"}, ${(typOf(r.value) || { label: "Art offen" }).label}`);
    };
    sync();
    box.hidden = false;
    (gewaehlt() || $("wart-list").querySelector("input")).focus();
  }
  /*
   * 0.9.9: Nach jeder von Hand vorgenommenen Änderung an einer Entnahmestelle rechnet die App die
   * Fahrzeugvorschläge selbst neu (Festlegung Auftraggeber 24.12.2026), genau wie „Vorschläge neu berechnen“:
   * gesperrte, verschobene und verworfene Elemente bleiben, wie sie sind. Bis 0.9.8 wurde nur die
   * Wasserversorgung gerechnet. Ohne Prognose gibt es keine Vorschläge, dann nur der Hinweis im Reiter „Wasser“.
   * Die Meldung steht auf der Karte, weil dort gearbeitet wird und sich Fahrzeuge verschieben können.
   */
  function waterChanged(anlass) {
    map.closePopup(); renderWater(); refreshProtocol();
    if (!S.run || !S.sug) { clearTimeout(neuTimer); updateWater(); return; }
    vorschlaegeNeu(anlass);
  }
  let neuTimer = null;
  /** Vorschläge ohne Knopfdruck neu berechnen, Meldung auf der Karte. Seit 0.9.15 auch nach „Fläche verwerfen“. */
  function vorschlaegeNeu(anlass) {
    clearTimeout(neuTimer);
    mapNote("Vorschläge werden neu berechnet …");
    neuTimer = setTimeout(() => { // erst die Meldung zeichnen lassen: die Rechnung blockiert 0,3 s, auf langsamen Geräten länger
      const becken = !!(waterUI && waterUI.hasManualBasins());
      try {
        const d = computeSuggestions(true, anlass);
        const n = d ? d.added.length + d.removed.length + d.changed.length : 0;
        mapNote(`Vorschläge neu berechnet: ${n ? `${d.added.length} neu, ${d.removed.length} entfallen, ${d.changed.length} geändert` : "keine Änderung"}.${becken ? " Von Hand gesetzte Pufferbecken wurden dabei zurückgesetzt." : ""}`, 10000);
      } catch (e) {
        console.error(e);
        mapNote(`Vorschläge NICHT neu berechnet (${e.message}). Angezeigt wird der alte Stand.`, 20000);
      }
    }, 50);
  }
  function renderWater() {
    waterLayer.clearLayers();
    const plan = waterPlanById();
    for (const w of allWaterPoints()) {
      const p = plan.get(String(w.id));
      // Mit Versorgungsplan: Typsymbol und Zustand des Moduls (eine Stelle: WaterUI.sourceIconHtml),
      // sonst das neutrale „W“ – die Punkte sind dann noch nicht bewertet.
      const html = p
        ? WaterUI.sourceIconHtml(p.s, { used: p.used, verified: !!w.verified })
        : w.source === "manuell" && w.wasserTyp // Art von Hand gewählt: Symbol auch ohne Plan
          ? WaterUI.sourceIconHtml(Water.classifySource(w, P.wasser), { verified: !!w.verified })
          : `<div class="water-marker${w.verified ? " v" : ""}">W</div>`;
      const icon = L.divIcon({ className: "", html, iconSize: [30, 30], iconAnchor: [15, 15] });
      const m = L.marker([w.lat, w.lon], { icon, keyboard: false }).addTo(waterLayer);
      // Knöpfe vor den Einzelheiten: Auf dem Handy ist das Fenster höher als die freie Karte (0.9.8)
      m.bindPopup(`<div class="w-pop"><b>${esc(w.kind)}</b>
        <div>Quelle: ${esc(w.source)} – ${w.verified ? "verifiziert" : "nicht verifiziert"}</div>
        <div class="btnrow" style="margin-top:6px">${w.source === "manuell" ? `<button class="btn small" data-w="art" data-id="${esc(w.id)}" type="button">${w.wasserTyp ? "Art ändern" : "Art wählen"}</button>` : ""}<button class="btn small" data-w="verify" data-id="${esc(w.id)}" type="button">${w.verified ? "Als unverifiziert markieren" : "Vor Ort verifiziert"}</button>
        <button class="btn small danger" data-w="delete" data-id="${esc(w.id)}" type="button">Löschen</button></div>
        ${p ? WaterUI.sourceInfoHtml(p.s, p.used) : '<div class="w-small">Noch nicht vom Wassermodul bewertet (Prognose und Vorschläge berechnen).</div>'}</div>`);
    }
  }
  /*
   * 0.9.8: Kartenfenster lagen unter Windfeld, Legende und Werkzeugknöpfen (Bedienfelder liegen immer über der
   * Karte); ihre Knöpfe waren dort nicht antippbar. Solange ein Fenster offen ist, treten diese Felder
   * zurück (css/app.css). Das Suchfeld bleibt sichtbar (Festlegung 29.11.2026), das Fenster hält Abstand dazu.
   */
  const kartenbereich = map.getContainer().closest(".mapwrap"); // nicht parentElement: dazwischen liegt seit 0.9.12 der Druckrahmen .mapfeld
  map.on("popupopen", () => kartenbereich.classList.add("fenster-offen"));
  map.on("popupclose", () => kartenbereich.classList.remove("fenster-offen"));
  map.on("popupopen", (e) => {
    const el = e.popup.getElement();
    el.querySelectorAll("button[data-w]").forEach((b) => b.addEventListener("click", () => {
      const id = b.dataset.id;
      if (b.dataset.w === "art") { waterArtDialog(id, false); return; }
      const cur = allWaterPoints().find((w) => w.id === id);
      const ed = S.waterEdits[id] || {};
      if (b.dataset.w === "verify") ed.verified = !(cur && cur.verified);
      else ed.deleted = true;
      S.waterEdits[id] = ed;
      store.set("wb_water_edits", S.waterEdits);
      Protocol.add("entnahmestelle", { id, aenderung: ed });
      waterChanged(`Entnahmestelle ${ed.deleted ? "gelöscht" : ed.verified ? "verifiziert" : "als unverifiziert markiert"}`);
    }));
  });

  // ---------------------------------------------------------------- Wasserversorgung (Modul 0.6.0)
  // Rechenkern js/water.js, Oberfläche js/water-ui.js, Parameter PARAMS.wasser (js/water-params.js).
  // SIMULATION MIT ANNAHMEN, KEINE EINSATZPLANUNG (eigener Hinweis im Reiter).
  let waterUI = null;        // erst nach der ersten Vorschlagsrechnung erzeugt (die Ebenen hängen sich an die Karte)
  let waterUnmet = null;     // Defizit der letzten Rechnung (für den Protokolleintrag wasser_becken)
  let waterNoteLogged = false;

  // Abnehmer mit Löschwasserbedarf: Fahrzeugaufgaben aus suggest.js -> Bedarfsart des Wassermoduls.
  // Riegel umfasst die Auffanglinie der zweiten Bereitschaftsstufe und Verstärkungen (taskKind "Riegel").
  // ANNAHME: Flankensicherung gibt Wasser wie eine Riegelstellung ab (zu prüfen, siehe docs/assumptions.md).
  // Wasserversorgung/Pendelverkehr und Bereitstellungsraum sind KEINE Abnehmer.

  /**
   * Adapter App -> Modul: baut die Eingabe für Water.run() aus dem aktuellen Lagebild.
   * Alle Zeiten in Minuten nach Alarm/Prognosebeginn (wie im übrigen Lagebild).
   */
  function waterInput(sug = S.sug) {
    const run = S.run;
    if (!run || !sug) return null;
    const g = run.grid;
    // 1) Abnehmer aus den Fahrzeugvorschlägen, jeder mit seiner eigenen Bereitschaftszeit (readyMin)
    // 0.9.2 (C1): lineId/lineLabel werden mitgegeben, damit der Reiter „Wasser“ die Riegel-Abnehmer
    // JE LINIE zu einem Kartenmarker bündeln kann (bis 0.9.1 ein Feld je Abschnitt, bis zu sechs
    // nebeneinander). Die Rechnung bleibt je Abschnitt – nur die Darstellung wird gebündelt.
    // 0.9.4 B: Bildung der Abnehmer liegt jetzt in Water.consumersFromSuggestions() (Unit-Test).
    const consumers = Water.consumersFromSuggestions(sug);
    // 2) Entnahmestellen: vorhandene Punkte der App (OSM + manuell + Bearbeitungen/Verifizierung).
    //    Ohne OSM-Daten bleibt die Liste leer – es wird KEINE Entnahmestelle angenommen (Hinweis im Reiter).
    const sources = allWaterPoints();
    // 3) Fahrzeuge mit geschätzter Anfahrt zum Brandschwerpunkt (Luftlinie × Umwegfaktor, kein Routing)
    const stMap = Dispatch.stationMap(S.stations);
    const [fLat, fLon] = sug.dispatch.firePoint;
    const vehicles = S.vehicles.filter((v) => v.verfuegbar !== false).map((v) => {
      const e = Dispatch.estimate(v, stMap, fLat, fLon, P);
      const o = Dispatch.origin(v, stMap);
      return {
        ...v, anfahrtMin: e.ok ? e.min : null, anfahrtText: e.ok ? e.text : `unbekannt (${e.reason})`,
        originLat: o.missing ? null : o.lat, originLon: o.missing ? null : o.lon,
      };
    });
    // 4) Ausschlüsse: ROLLENTRENNUNG (Festlegung Auftraggeber 29.11.2026, seit 0.9.1). Maßgeblich ist
    //    allein die Rollenliste aus js/rollen.js. Jedes Fahrzeug mit einer Rolle der Stufen 1–4
    //    (Einsatzaufgabe, Grundschutz, Verstärkung/Flanke, Bereitstellungsraum) ist für die
    //    Wasserversorgung gesperrt – ein Fahrzeug erscheint nur an einer Stelle. Bis 0.9.0 waren
    //    Bereitstellungsraum und der Vorschlag „Wasserversorgung“ hier noch verfügbar (Doppelrolle).
    //    Fahrzeuge der Kommune Neunkirchen-Seelscheid schließt das Modul zusätzlich selbst aus.
    const exclude = Rollen.waterExclude(sug === S.sug ? currentRollen() : Rollen.assign(sug, P));
    // 5) Befahrbare Wege aus dem OSM-Raster (1 = Straße, 2 = Wald-/Wirtschaftsweg). Ohne OSM: keine
    //    Befahrbarkeitsprüfung (Becken-Standorte und Zugänge sind dann ungeprüft).
    let roads = null, roadCells = 0;
    const drv = run.osmApplied && run.osmApplied.drivable;
    if (drv) {
      const pts = [];
      for (let k = 0; k < drv.length; k++) {
        if (!drv[k]) continue;
        const [lat, lon] = Grid.cellLatLng(g, k);
        pts.push({ lat, lon, kind: drv[k] });
      }
      roadCells = pts.length;
      roads = pts.length ? Water.roadNet(null, { points: pts, cellM: 200 }) : null;
    }
    // 6) Gelände (DGM 25 m) für das Höhenprofil der Förderstrecke
    const terrain = S.dem ? { elevation: (lat, lon) => Dem.sample(S.dem, lat, lon) } : null;
    // 7) Gefahrenzone: Zeitpunkt, zu dem die „möglich“-Zone eine Zelle erreicht (Becken-Standortprüfung)
    //    Nachbarzellen zählen mit (0.9.13), wie bei Standorten und Fluchtwegen: Wege brennen im Modell nicht
    const tP = Grid.nearMin(g, Suggest.possibleTimes(run.result, P));
    const hazard = {
      center: { lat: fLat, lon: fLon },
      possibleMinAt(lat, lon) {
        const [x, y] = g.proj.toXY(lat, lon);
        const k = Grid.cellOf(g, x, y);
        return k < 0 ? Infinity : tP[k];
      },
    };
    return { consumers, sources, vehicles, exclude, roads, terrain, hazard, basins: null, meta: { roadCells, osm: !!drv, dem: !!S.dem } };
  }

  /** Hinweis über dem Modul: fehlende Prognose, fehlende OSM-Daten, fehlende Entnahmestellen. */
  function renderWaterHint(input) {
    const host = $("wasser-hinweis");
    if (!host) return;
    const out = [];
    if (!S.run || !S.sug) {
      host.innerHTML = msg("warn", "Noch keine Prognose: erst im Reiter „Lage“ <b>Prognose berechnen</b> (Schritt 4). Die Wasserversorgung wird aus den Fahrzeugvorschlägen, den Entnahmestellen und dem Gelände abgeleitet.");
      return;
    }
    if (!input || !input.consumers.length) out.push(msg("warn", "Keine Abnehmer: Es sind keine Fahrzeuge für Riegel/Auffanglinie, Flanke oder Objektschutz vorgeschlagen (z. B. keine geeignete Riegelstellung). Ohne Abnehmer gibt es keinen Wasserbedarf zu versorgen."));
    if (input && !input.meta.osm) {
      out.push(msg("err", "<b>Keine OSM-Daten geladen.</b> Deshalb: <b>keine Entnahmestellen aus OpenStreetMap</b> (Hydranten, Gewässer, Löschwasserbehälter), <b>keine Prüfung der Befahrbarkeit</b> für Beckenstandorte und Zugänge und keine Wald-/Wirtschaftswege im Pendelweg. Es werden <b>keine Entnahmestellen angenommen</b>. Entweder im Reiter „Lage“ (Schritt 3) <b>OSM-Daten laden</b> oder Entnahmestellen mit „Entnahmestelle setzen“ von Hand erfassen."));
    } else if (input && !input.sources.length) {
      out.push(msg("err", "<b>Keine Entnahmestelle in den Daten.</b> In den geladenen OSM-Daten ist im Rechengebiet keine Entnahmestelle enthalten und es wurde keine von Hand erfasst. Pendelverkehr und Förderstrecke sind damit nicht berechenbar – Entnahmestellen vor Ort klären und mit „Entnahmestelle setzen“ erfassen (Löschwasserkataster, siehe docs/assumptions.md)."));
    }
    if (input && input.meta.osm && !input.meta.roadCells) out.push(msg("warn", "OSM-Daten enthalten keine befahrbaren Wege im Rechengebiet: Befahrbarkeit der Beckenstandorte nicht geprüft."));
    if (input && !input.meta.dem) out.push(msg("warn", "Kein Geländemodell: Höhenunterschiede der Förderstrecke werden nicht geprüft (Pumpenzahl kann zu niedrig sein)."));
    host.innerHTML = out.join("");
  }

  /** WaterUI einmalig erzeugen, Ebenen in den Ebenenschalter hängen, Protokoll anbinden. */
  function ensureWaterUI() {
    if (waterUI) return waterUI;
    waterUI = WaterUI.create({ map, L, W: P.wasser, panel: $("wasser-panel"), legendEl: $("w-legend") });
    layerCtl.addOverlay(waterUI.layers.basins, "Pufferbecken (Wasser)");
    layerCtl.addOverlay(waterUI.layers.hoses, "Schlauchleitungen (Wasser)");
    layerCtl.addOverlay(waterUI.layers.routes, "Pendelrouten (Luftlinie)");
    layerCtl.addOverlay(waterUI.layers.vehicles, "Wasserfahrzeuge (Zeitverlauf)");
    // 0.9.1 (B): Die Modul-Ebene zeichnet KEINE Entnahmestellen mehr – die stehen alle in der einen
    // Ebene „Wasserentnahmestellen“. Hier bleiben nur die Abnehmer (Riegel-/Objektschutzstellen mit
    // Bedarf), die es in der anderen Ebene nicht gibt. Damit gibt es keine zwei Häkchen mehr für
    // dieselbe Sache und kein Umschalten nach Reiter.
    layerCtl.addOverlay(waterUI.layers.sources, "Wasser: Abnehmer (Modul)");
    // Kartenmodus entflechten: „Becken hinzufügen“ beendet „Entnahmestelle setzen“ (und umgekehrt, siehe setMode)
    const addBtn = $("wasser-panel").querySelector("#w-add");
    if (addBtn) addBtn.addEventListener("click", () => { if (S.mode) setMode(null); });
    waterUI.on("recompute", (res) => {
      const unmet = Math.round(res.sim.kpi.unmetLpm);
      if (res.change) {
        Protocol.add("wasser_becken", {
          aktion: res.change.aktion, id: res.change.id,
          lat: res.change.lat === null || res.change.lat === undefined ? null : +res.change.lat.toFixed(6),
          lon: res.change.lon === null || res.change.lon === undefined ? null : +res.change.lon.toFixed(6),
          becken_gesamt: res.plan.basins.length,
          defizit_vorher_lpm: waterUnmet, defizit_nachher_lpm: unmet,
        });
      }
      const sum = Water.summary(res.plan, res.sim);
      // Ausschluss- und Reserveliste nur gezählt ins Protokoll (bei >100 Fahrzeugen sonst mehrere kB je Eintrag,
      // und jede Beckenänderung schreibt einen Eintrag). Die vollständigen Listen stehen im Reiter und im Export.
      const ex = sum.ausgeschlossen || [];
      // Nach reasonKind gruppieren, nicht nach dem Grundtext: der trägt seit der Rollentrennung
      // (0.9.1) den Rollennamen des einzelnen Fahrzeugs und wäre je Fahrzeug verschieden – der
      // Protokolleintrag wuchs dadurch von unter 12 kB auf über 25 kB je Beckenänderung.
      const byReason = {};
      for (const e of ex) { const k = e.reasonKind || e.reason; byReason[k] = (byReason[k] || 0) + 1; }
      sum.ausgeschlossen = { anzahl: ex.length, nach_grund: byReason };
      // Fahrzeug- und Beckentabelle ebenfalls nur gezählt (0.9.1). Grund wie oben: Der Eintrag wird
      // bei JEDER Beckenänderung geschrieben, und mit 150 Fahrzeugen wuchs allein die Fahrzeugliste
      // auf 9,4 kB, der ganze Eintrag auf 22 kB. Was im Protokoll bleiben MUSS, sind die
      // entscheidungsrelevanten Sätze: Engpassdiagnose, Warnungen, Hinweise und die Kennzahlen –
      // die stehen unverändert und vollständig darin. Die Tabellen stehen im Reiter „Wasser“ und
      // vollständig im GeoJSON-Export.
      const jeRolle = {};
      for (const v of sum.fahrzeuge) jeRolle[v.rolle] = (jeRolle[v.rolle] || 0) + 1;
      sum.fahrzeuge = {
        anzahl: sum.fahrzeuge.length, anzahl_je_rolle: jeRolle,
        geliefert_l_gesamt: Math.round(sum.fahrzeuge.reduce((a, v) => a + (v.geliefert_l || 0), 0)),
        hinweis: "Kennungen, Umlaufzeiten und Liefermengen je Fahrzeug: Reiter „Wasser“ und GeoJSON-Export",
      };
      sum.becken = {
        anzahl: sum.becken.length, ids: sum.becken.map((b) => b.id),
        // Nur Becken mit einem Befund einzeln nennen: läuft leer oder Reservestandort.
        mit_befund: sum.becken.filter((b) => b.erstes_leerlaufen_min !== null || b.reservestandort)
          .map((b) => ({ id: b.id, reservestandort: b.reservestandort, erstes_leerlaufen_min: b.erstes_leerlaufen_min, versorgung: b.versorgung })),
        hinweis: "Standorte, Förderströme und Sicherheitsbewertung je Becken: Reiter „Wasser“ und GeoJSON-Export",
      };
      // kennzahlen sind oben schon einzeln aufgeführt (bedarf_lpm … deckung_pct) – nicht doppelt.
      const kpi = sum.kennzahlen;
      delete sum.kennzahlen;
      Protocol.add("wasser_plan", {
        // „becken“ steht in sum.becken.anzahl (der Spread unten überschreibt diesen Schlüssel sonst).
        grund: res.why,
        reservestandorte: res.plan.basins.filter((b) => b.reserve).map((b) => b.id),
        entnahmestellen: res.plan.sources.length,
        pendelfahrzeuge: res.plan.vehicles.filter((v) => v.role === "pendel").length,
        pumpenfahrzeuge: res.plan.vehicles.filter((v) => v.role === "pumpe" || v.role === "verstaerker").length,
        abnehmer: res.plan.consumers.length,
        fenster_min: kpi.fenster_min, bedarf_lpm: kpi.bedarf_lpm, lieferung_lpm: kpi.lieferung_lpm,
        defizit_lpm: kpi.defizit_lpm, defizit_l: kpi.defizit_l, deckung_pct: kpi.deckung_pct,
        erstes_leerlaufen_min: (res.sim.basins.filter((b) => b.firstEmptyMin !== null).sort((a, b) => a.firstEmptyMin - b.firstEmptyMin)[0] || {}).firstEmptyMin ?? null,
        osm: !!(S.run && S.run.osmApplied), gelaendemodell: !!S.dem,
        nachplanungen: res.iterations, rechenzeit_ms: Math.round(res.ms),
        ...sum,
      });
      waterUnmet = unmet;
      S.waterLage = { sug: S.sug, res };
      renderWaterLage();
      // 0.9.1 (B): Die eine Entnahmestellen-Ebene übernimmt die Angaben des neuen Plans
      // (Typ, Ergiebigkeit, Vorrat bzw. Ablehnungsgrund).
      renderWater();
      refreshProtocol();
    });
    return waterUI;
  }

  /** Nach jeder Vorschlagsrechnung: Eingabe neu setzen (rechnet sofort) oder Hinweis zeigen. */
  /*
   * WASSERLAGE IM REITER „LAGE“ (0.9.4 B). Messung 06.12.2026: In einer Lage mit knappem Wasser
   * senken die Nachrücker die Deckung von 84 % auf 24 %, die zuerst eingeplanten Riegelfahrzeuge
   * laufen früher trocken (LF KatS SE nach 28 statt 99 min) – sie entnehmen aus denselben Becken.
   * Seit 0.9.5 (Festlegung 09.12.2026) erhalten Nachrücker das Wasser nachrangig (js/water.js).
   * Bis 0.9.3 stand ein Defizit nur im Reiter „Wasser“; die Einsatzleitung arbeitet aber im Reiter
   * „Lage“. Jetzt steht dort eine Zeile mit Deckung, erstem Trockenlaufen und dem Anteil der
   * Nachrücker am Bedarf. Die Zeile gehört zu genau einem Vorschlagsstand (S.sug); passt sie nicht
   * mehr dazu, wird sie nicht gezeigt.
   */
  function renderWaterLage() {
    const host = $("sug-wasser");
    if (!host) return;
    const wl = S.waterLage;
    if (!wl || !S.sug || wl.sug !== S.sug) { host.innerHTML = ""; return; }
    const { sim } = wl.res;
    const k = sim.kpi;
    const spaet = new Set(S.sug.vehicles.filter((v) => v.spaet).map((v) => v.vehicleId || v.id));
    const nachr = sim.consumers.filter((c) => spaet.has(c.id));
    const nachrLpm = Math.round(nachr.reduce((s, c) => s + (c.demandLpm || 0), 0));
    const trocken = sim.consumers.filter((c) => c.firstDryMin !== null).sort((a, b) => a.firstDryMin - b.firstDryMin);
    const geplantTrocken = trocken.filter((c) => !spaet.has(c.id));
    const mangel = k.unmetLpm > 1 || trocken.length > 0;
    const teile = [`<b>Wasser (Simulation mit Annahmen):</b> Bedarf ${Math.round(k.demandLpm)} l/min, gedeckt zu <b>${Math.round(k.coveragePct)} %</b> (ab ${Suggest.fmtMin(k.window[0])}).`];
    if (trocken.length) teile.push(`${trocken.length} von ${sim.consumers.length} Abnehmern laufen trocken, das erste nach <b>${Suggest.fmtMin(trocken[0].firstDryMin)}</b> (${esc(trocken[0].label)}).`);
    if (geplantTrocken.length && nachr.length) teile.push(`Davon von Anfang an eingeplant: ${geplantTrocken.length}, erstes nach ${Suggest.fmtMin(geplantTrocken[0].firstDryMin)}.`);
    // 0.9.5 (A): Festlegung Auftraggeber 09.12.2026 – Nachrücker erhalten Wasser nachrangig.
    const nachrTrocken = trocken.filter((c) => spaet.has(c.id)).length;
    if (nachr.length) teile.push(`<b>${nachr.length} Nachrücker</b> brauchen zusammen ${nachrLpm} l/min und erhalten Wasser <b>nachrangig</b> (erst, wenn die zuerst eingeplanten Fahrzeuge versorgt sind)${nachrTrocken ? `; ${nachrTrocken} davon laufen trocken` : ""}.`);
    teile.push("Details im Reiter „Wasser“.");
    host.innerHTML = msg(mangel ? "err" : "", teile.join(" "));
  }

  function updateWater() {
    const input = waterInput();
    renderWaterHint(input);
    if (!input || !input.consumers.length) { S.waterLage = null; renderWaterLage(); return; }
    try {
      ensureWaterUI().setInput(input);
    } catch (e) {
      $("wasser-hinweis").innerHTML = msg("err", `Wassermodul nicht gerechnet (${esc(e.message)}).`);
      console.error(e);
    }
  }

  /**
   * Reiter „Wasser“ geöffnet: Annahmen protokollieren, Diagramme/Karte neu zeichnen.
   *
   * 0.9.1 (Fehlerbehebung B): Hier wurden bis 0.9.0 zwei Ebenen gegeneinander umgeschaltet
   * („Wasserentnahmestellen“ aus, Modul-Ebene ein und umgekehrt). Das hat die Häkchen des Anwenders
   * im Ebenenschalter überschrieben – gesetzte Häkchen zeigten keine Marker. Es gibt jetzt nur noch
   * EINE Ebene für die Entnahmestellen; umgeschaltet wird nichts mehr.
   */
  function onWaterTab(active) {
    // Kartenlegende des Wassermoduls nur solange dieser Reiter offen ist (0.9.1): dauerhaft
    // eingehängt wächst der Legendenkasten auf 837 px und verdeckt fast die ganze rechte
    // Kartenseite. Die vier Rollen stehen als Wort auf den Markern, im Tooltip und dauerhaft im
    // Reiter „Wasser“.
    if (waterUI && waterUI.setLegend) waterUI.setLegend(!!active);
    if (!active) return;
    if (!waterNoteLogged) {
      waterNoteLogged = true;
      Protocol.add("wasser_annahmen", {
        hinweis: P.wasser.hinweis, parameterversion: P.wasser.version, app_version: P.version,
        grundlagen: "Fahrwege Luftlinie × Umwegfaktor (kein Routing), Ergiebigkeiten/Zeiten sind Annahmen, drei Fahrzeuge speisen gleichzeitig in ein Becken ein (Festlegung Auftraggeber 29.11.2026)",
        vorrang_erstfahrzeuge: P.wasser.bedarf.vorrangErstfahrzeuge
          ? `ja: Nachrücker erhalten Wasser nachrangig, Reserve der Erstfahrzeuge ${P.wasser.bedarf.vorrangReserveMin} min (Festlegung Auftraggeber 09.12.2026)${P.wasser.bedarf.vorrangStreng ? "; streng: eigene Becken für Nachrücker, Tanker wählen ihr Becken bei Ankunft (Festlegung Auftraggeber 24.12.2026)" : ""}` : "nein: anteilig",
        quelle: "docs/assumptions.md, Abschnitt Wasserversorgung",
      });
      refreshProtocol();
    }
    if (waterUI) waterUI.redraw();
    scheduleDeclutter();
  }

  // ---------------------------------------------------------------- Fahrzeuge
  /*
   * 0.9.4 (C): Die gespeicherte Liste (wb_vehicles) läuft durch dieselbe Eingangsprüfung wie ein
   * Datei-Import (WbValidate.gespeichert, js/validate.js). Bis 0.9.3 wurde sie nur normalisiert,
   * eine vor 0.9.3 importierte Liste umging die Prüfung also. Der Start blockiert nie: Meldungen
   * sind Hinweise; ist die Liste unbrauchbar, wird die mitgelieferte geladen.
   */
  function pruefeGespeicherteListe(saved) {
    try {
      if (!saved || typeof saved !== "object") return { unbrauchbar: true, grund: "kein gültiges Format" };
      const nd = Dispatch.normalize(saved);
      const g = WbValidate.gespeichert(nd, P);
      if (g.unbrauchbar) return { unbrauchbar: true, grund: "kein brauchbares Fahrzeug" };
      return { data: { ...nd.meta, fahrzeuge: g.fahrzeuge, wachen: g.wachen }, hinweise: g.hinweise, ohne: WbValidate.ohneStandort(g.fahrzeuge, g.wachen) };
    } catch (e) {
      return { unbrauchbar: true, grund: e.message };
    }
  }
  function zeigeLadeHinweise(hinweise, ohne) {
    const teile = [];
    if (hinweise.length) teile.push(msg("warn", `Gespeicherte Fahrzeugliste geprüft: ${hinweise.length} Hinweis(e). Die Liste wurde ohne die betroffenen Einträge bzw. Felder geladen.`) + hinweise.map((h) => msg("warn", esc(h))).join(""));
    if (teile.length && ohne.length) teile.push(msg("warn", `${ohne.length} Fahrzeug(e) ohne Koordinate (weder eigene noch Wache), werden nicht eingeplant: ${esc(ohne.slice(0, 8).map((v) => v.bezeichnung || v.id).join(", "))}${ohne.length > 8 ? " …" : ""}.`));
    $("veh-errors").innerHTML = teile.join("");
  }
  async function loadVehicles(forceBundled) {
    const saved = forceBundled ? null : store.get("wb_vehicles", null);
    let rueckfall = null;
    if (!forceBundled && !saved) {
      // store.get schluckt kaputtes JSON (liefert null). Dann still die mitgelieferte Liste zu laden,
      // ließe den Nutzer glauben, seine importierte Liste sei aktiv.
      let roh = null;
      try { roh = localStorage.getItem("wb_vehicles"); } catch { roh = null; }
      if (roh) rueckfall = "gespeicherter Inhalt ist kein lesbares JSON";
    }
    if (saved) {
      const r = pruefeGespeicherteListe(saved);
      if (!r.unbrauchbar) {
        applyVehicleData(r.data, "lokal geänderte Liste (dieses Gerät)");
        if (r.hinweise.length) {
          zeigeLadeHinweise(r.hinweise, r.ohne);
          saveVehicles(); // bereinigte Fassung speichern, damit die Hinweise nicht bei jedem Start kommen
          Protocol.add("fahrzeugliste_geladen", { quelle: "localStorage", anzahl: S.vehicles.length, wachen: S.stations.length, pruefhinweise: r.hinweise }); refreshProtocol();
        }
        return;
      }
      rueckfall = r.grund;
    }
    try {
      let data = window.__INLINE_FAHRZEUGE;
      if (!data) {
        const r = await fetch(asset("data/fahrzeuge.json"), { cache: "no-cache" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        data = await r.json();
      }
      applyVehicleData(data, "mitgelieferte Datei data/fahrzeuge.json");
      if (rueckfall) {
        $("veh-errors").innerHTML = msg("warn", `Die auf diesem Gerät gespeicherte Fahrzeugliste ist unbrauchbar (${esc(rueckfall)}). Die mitgelieferte Liste wurde geladen; die gespeicherte bleibt unverändert, bis sie überschrieben wird.`);
        Protocol.add("fahrzeugliste_geladen", { quelle: "mitgeliefert (Rückfall)", grund: rueckfall }); refreshProtocol();
      }
    } catch (e) {
      $("veh-errors").innerHTML = msg("err", `Fahrzeugliste konnte nicht geladen werden (${esc(e.message)}). Liste importieren.`);
      applyVehicleData({ fahrzeuge: [], wachen: [] }, "keine");
    }
  }
  function applyVehicleData(data, label) {
    const nd = Dispatch.normalize(data);
    S.vehMeta = { ...nd.meta };
    S.vehicles = nd.fahrzeuge.map((v) => ({ ...v }));
    S.stations = nd.wachen.map((w) => ({ ...w }));
    $("veh-source").innerHTML = `Quelle: ${esc(label)}. ${esc(data.hinweis || "")}`;
    fillVehFilters();
    renderVehicles(); renderStations();
  }
  function saveVehicles() {
    store.set("wb_vehicles", { ...(S.vehMeta || {}), fahrzeuge: S.vehicles, wachen: S.stations });
  }
  function flag(q) {
    if (!q) return "";
    if (/^Annahme/i.test(q)) return '<span class="flag a" title="' + esc(q) + '">Annahme: Normwert</span>';
    if (/^Offen/i.test(q)) return '<span class="flag o" title="' + esc(q) + '">Offen</span>';
    if (/^Website/i.test(q)) return '<span class="flag w" title="' + esc(q) + '">Website</span>';
    return '<span class="flag w" title="' + esc(q) + '">belegt (Quelle)</span>';
  }
  const isPflicht = (v) => v.pflicht === true || (v.pflicht === undefined && (P.pflichtFahrzeuge || []).includes(v.id));
  function fillVehFilters() {
    const uniq = (a) => [...new Set(a.filter(Boolean).map(String))].sort((x, y) => x.localeCompare(y, "de"));
    const fill = (id, vals, cur) => { const el = $(id); el.innerHTML = `<option value="">alle</option>` + vals.map((v) => `<option${v === cur ? " selected" : ""}>${esc(v)}</option>`).join(""); };
    fill("vf-kommune", uniq(S.vehicles.map((v) => v.kommune)), S.vf.kommune);
    fill("vf-typ", uniq(S.vehicles.map((v) => v.typ)), S.vf.typ);
    $("vf-sort").value = S.vf.sort; $("vf-avail").checked = !!S.vf.onlyAvail;
    $("inp-maxanf").value = S.maxAnf;
  }
  for (const [id, key, prop] of [["vf-kommune", "kommune", "value"], ["vf-typ", "typ", "value"], ["vf-sort", "sort", "value"], ["vf-avail", "onlyAvail", "checked"]]) {
    $(id).addEventListener("change", () => { S.vf[key] = $(id)[prop]; store.set("wb_vf", S.vf); renderVehicles(); });
  }
  $("inp-maxanf").addEventListener("change", () => {
    const v = Number($("inp-maxanf").value);
    if (!(v > 0)) { $("inp-maxanf").value = S.maxAnf; return; }
    S.maxAnf = v; store.set("wb_maxanf", v);
    Protocol.add("anfahrt_grenze", { max_anfahrt_min: v }); refreshProtocol();
    renderVehicles();
  });
  /** Status eines Fahrzeugs aus der letzten Vorschlagsrechnung bzw. Grundschutz. */
  function vehStatus(v) {
    const parts = [];
    if (isPflicht(v)) parts.push('<span class="flag w">Pflicht</span>');
    const gs = currentGrundschutz().list.find((a) => a.vehicle && a.vehicle.id === v.id);
    if (gs) parts.push(`<span class="flag a">Grundschutz ${esc(gs.wache ? gs.wache.name : gs.wacheId)}</span>`);
    const sv = S.sug ? S.sug.vehicles.find((x) => x.vehicleId === v.id) : null;
    if (sv) parts.push(`<span class="small">${esc(sv.task)}</span>`);
    if (sv && sv.lateFor) parts.push(sv.lateFor.map((l) => `<span class="flag late">zu spät für Riegel ${esc(l)}</span>`).join(""));
    else if (S.sug && S.sug.dispatch.late[v.id]) parts.push(S.sug.dispatch.late[v.id].map((l) => `<span class="flag late">zu spät für Riegel ${esc(l)}</span>`).join(""));
    return parts.join(" ");
  }
  function vehEstimates() {
    const est = new Map();
    if (!S.poly) return est;
    const [la, lo] = centroid(S.poly);
    const st = Dispatch.stationMap(S.stations);
    for (const v of S.vehicles) est.set(v.id, Dispatch.estimate(v, st, la, lo, P));
    return est;
  }
  function renderVehicles() {
    const t = $("veh-table");
    const est = vehEstimates();
    const list = S.vf.sort === "liste" ? Dispatch.filterSort(S.vehicles, { ...S.vf, sort: null }, est) : Dispatch.filterSort(S.vehicles, S.vf, est);
    const stName = (id) => S.stations.find((s) => s.id === id)?.name || id || "";
    $("veh-count").textContent = `${list.length} von ${S.vehicles.length} Fahrzeugen angezeigt. Anfahrt zur Brandfläche: ${S.poly ? "geschätzt aus Luftlinie × " + fmtNum(P.anfahrt.umwegfaktor, 1) + " ÷ Geschwindigkeit + Ausrückzeit, kein Routing" : "erst nach Einzeichnen der Brandfläche"}. Einplanung bis ${S.maxAnf} min (Pflichtfahrzeuge immer).`;
    t.innerHTML = `<thead><tr><th>Verf.</th><th>Pflicht</th><th>Fahrzeug</th><th>Kommune / Wache</th><th class="num">Anfahrt</th><th class="num">Tank l</th><th class="num">Pumpe l/min</th><th>Status</th></tr></thead><tbody>` +
      list.map((v) => {
        const k = S.vehicles.indexOf(v);
        const e = est.get(v.id);
        const anf = !S.poly ? "–" : e && e.ok ? `<span class="anf${e.min > S.maxAnf ? " ov" : ""}" title="${esc(e.text)}">${esc(e.short)}</span><br><span class="small muted">geschätzt</span>` : `<span class="flag o" title="${esc(e ? e.reason : "")}">unbekannt</span>`;
        return `<tr data-vid="${esc(v.id)}">
        <td><input type="checkbox" class="veh-av" data-k="${k}" ${v.verfuegbar !== false ? "checked" : ""} aria-label="${esc(v.bezeichnung || v.id)} verfügbar" style="width:28px;height:28px"></td>
        <td><input type="checkbox" class="veh-pf" data-k="${k}" ${isPflicht(v) ? "checked" : ""} aria-label="${esc(v.bezeichnung || v.id)} Pflichtfahrzeug" style="width:28px;height:28px"></td>
        <td><button type="button" class="wb-veh-handle" data-veh-id="${esc(v.id)}" aria-label="${esc(v.bezeichnung || v.typ)} auf die Karte ziehen" title="Auf die Karte ziehen (Standort von Hand setzen)">⠿</button> <b>${esc(v.typ)}</b><br><span class="small muted">${esc(v.bezeichnung || "")}${v.einheit ? " · " + esc(v.einheit) : ""}${v.loeschfahrzeug === false ? " · kein Löschfahrzeug" : ""}</span>${v.quelle ? `<br><a class="small" href="${esc(v.quelle)}" target="_blank" rel="noopener">Quelle</a>` : ""}${v.quellentyp ? ` <span class="small muted">(${esc(v.quellentyp)})</span>` : ""}${/suchindex|websuche/i.test(String(v.zugriff || "")) ? ' <span class="flag a" title="Angaben aus Suchindex-Zusammenfassungen, Originalseiten nicht abrufbar">ungeprüft, aus Websuche</span>' : ""}</td>
        <td>${esc(v.kommune || "–")}<br><span class="small muted">${esc(stName(v.wache))}</span></td>
        <td class="num">${anf}</td>
        <td class="num">${v.tank_l ?? "–"}<br>${flag(v.tank_quelle)}</td>
        <td class="num">${v.pumpe_lpm ?? "–"}<br>${flag(v.pumpe_quelle)}</td>
        <td>${vehStatus(v)}</td></tr>`;
      }).join("") + "</tbody>";
    t.querySelectorAll(".veh-av").forEach((cb) => cb.addEventListener("change", () => {
      const v = S.vehicles[Number(cb.dataset.k)];
      v.verfuegbar = cb.checked;
      saveVehicles();
      Protocol.add("fahrzeug_verfuegbarkeit", { id: v.id, verfuegbar: v.verfuegbar, pflicht: isPflicht(v) }); refreshProtocol();
      if (!cb.checked && isPflicht(v)) $("veh-errors").innerHTML = msg("err", `ACHTUNG: Pflichtfahrzeug ${esc(v.bezeichnung || v.id)} ist nicht verfügbar und wird nicht eingeplant.`);
    }));
    // Ziehgriffe anmelden (Maus, Touch und Stift über Pointer Events)
    if (S.manual) {
      t.querySelectorAll(".wb-veh-handle").forEach((el) => {
        const v = S.vehicles.find((x) => x.id === el.dataset.vehId);
        if (v) S.manual.bindListItem(el, { id: v.id, label: v.bezeichnung || v.typ, vehicle: v });
      });
    }
    t.querySelectorAll(".veh-pf").forEach((cb) => cb.addEventListener("change", () => {
      const v = S.vehicles[Number(cb.dataset.k)];
      v.pflicht = cb.checked;
      saveVehicles();
      Protocol.add("pflichtfahrzeug", { id: v.id, pflicht: v.pflicht }); refreshProtocol();
    }));
    renderGsPanel();
  }
  function renderGsPanel() {
    const el = $("gs-panel");
    if (!el) return;
    const g = currentGrundschutz();
    // Vor der ersten Prognoseberechnung bleibt der Abschnitt leer (Festlegung 29.11.2026) und sagt,
    // woran es liegt – statt eine Vorauswahl zu zeigen, die mit der Lage nichts zu tun hat.
    el.innerHTML = g.list.length
      ? gsHtml(g.list, false)
      : msg("", "Grundschutz wird mit <b>Prognose berechnen</b> (Schritt 4) zusammen mit den übrigen Vorschlägen ermittelt: je ein wasserführendes Fahrzeug aus einer Nachbarkommune an den Gerätehäusern Neunkirchen und Seelscheid (Vorgabe Auftraggeber).");
  }

  // Wachen-Marker: bildschirmbezogen gruppiert (ohne Zusatzbibliothek), neu bei Zoom/Verschieben
  function renderStationMarkers() {
    stationLayer.clearLayers();
    const gsList = currentGrundschutz().list;
    const pts = S.stations.filter((s) => Dispatch.hasCoord(s));
    for (const gr of Dispatch.groupByScreen(pts, (s) => map.latLngToLayerPoint([s.lat, s.lon]), 46)) {
      const gsHere = gr.items.map((s) => gsList.find((a) => a.wacheId === s.id && a.vehicle)).filter(Boolean);
      let icon, tip;
      if (gr.items.length === 1) {
        const s = gr.items[0];
        icon = L.divIcon({ className: "", html: `<span class="veh-marker st-marker" style="background:#7a0a0a">${esc(Dispatch.ortLabel(s.kurz || s.id).slice(0, 14))}</span>${gsHere.length ? `<span class="gs-marker">GS ${esc(vehShort(gsHere[0].vehicle))}</span>` : ""}`, iconSize: null });
        tip = `${esc(s.name)}${s.kommune ? ` (${esc(s.kommune)})` : ""}${gsHere.length ? `<br>Grundschutz: ${esc(gsHere[0].vehicle.bezeichnung || gsHere[0].vehicle.typ)}, Anfahrt ${esc(anfLabel(gsHere[0].anfahrt))}` : ""}`;
      } else {
        icon = L.divIcon({ className: "", html: `<span class="st-group">${gr.items.length} Wachen${gsHere.length ? " · GS" : ""}</span>`, iconSize: null });
        tip = gr.items.map((s) => esc(s.name)).slice(0, 15).join("<br>") + (gr.items.length > 15 ? `<br>… (${gr.items.length - 15} weitere)` : "");
      }
      const avg = [gr.items.reduce((a, s) => a + s.lat, 0) / gr.items.length, gr.items.reduce((a, s) => a + s.lon, 0) / gr.items.length];
      const mk = L.marker(avg, { icon, keyboard: false }).addTo(stationLayer).bindTooltip(tip);
      if (gr.items.length > 1) mk.on("click", () => map.fitBounds(L.latLngBounds(gr.items.map((s) => [s.lat, s.lon])).pad(0.3)));
    }
  }
  map.on("zoomend", renderStationMarkers);

  function renderStations() {
    renderStationMarkers();
    const kf = S.vf.kommune;
    const list = S.stations.map((s, k) => ({ s, k })).filter(({ s }) => !kf || (s.kommune || "") === kf);
    $("stations").innerHTML = (kf ? `<p class="small muted">Gefiltert nach Kommune „${esc(kf)}“ (${list.length} von ${S.stations.length}).</p>` : "") + list.map(({ s, k }) => {
      const has = Dispatch.hasCoord(s);
      return `<div class="sug"><h3>${esc(s.name)}${s.kommune ? ` <span class="small muted">${esc(s.kommune)}</span>` : ""}</h3><p>${esc(s.adresse || "")}</p>
        <p class="small">${has ? `Koordinate: ${Number(s.lat).toFixed(5)}, ${Number(s.lon).toFixed(5)} <span class="flag a">${esc(s.koordinate_status || "")}</span>` : `<span class="flag o">${esc(s.koordinate_status || "Offen: Koordinate prüfen")}</span> Fahrzeuge dieser Wache werden ohne Koordinate nicht eingeplant (Pflichtfahrzeuge mit pauschaler Anfahrt).`}</p>
        <p class="muted small">Quelle: ${esc(s.adresse_quelle || s.quelle || "")}${s.quellentyp ? ` (${esc(s.quellentyp)})` : ""}</p>
        <div class="st-coord"><input type="text" inputmode="decimal" placeholder="Breite, z. B. 50.85" data-lat="${k}" aria-label="Breite ${esc(s.name)}"><input type="text" inputmode="decimal" placeholder="Länge, z. B. 7.33" data-lon="${k}" aria-label="Länge ${esc(s.name)}"><button class="btn small" data-setc="${k}" type="button">Koordinate übernehmen</button></div>
        <div class="btnrow"><button class="btn small" data-geo="${k}" type="button">Koordinate aus Adresse suchen (Nominatim)</button></div></div>`;
    }).join("");
    $("stations").querySelectorAll("button[data-setc]").forEach((b) => b.addEventListener("click", () => {
      const k = Number(b.dataset.setc), s = S.stations[k];
      const la = Number(String($("stations").querySelector(`[data-lat="${k}"]`).value).replace(",", ".")), lo = Number(String($("stations").querySelector(`[data-lon="${k}"]`).value).replace(",", "."));
      if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180) || !la || !lo) { $("veh-errors").innerHTML = msg("err", `Ungültige Koordinate für ${esc(s.name)}.`); return; }
      setStationCoord(s, la, lo, `Manuell eingegeben (${new Date().toLocaleDateString("de-DE")}), zu prüfen`);
    }));
    $("stations").querySelectorAll("button[data-geo]").forEach((b) => b.addEventListener("click", async () => {
      const s = S.stations[Number(b.dataset.geo)];
      b.disabled = true; b.textContent = "Suche …";
      try {
        const r = await fetch(`${CFG.nominatimUrl}?format=json&limit=1&countrycodes=de&q=${encodeURIComponent(s.adresse)}`, { headers: { "Accept-Language": "de" } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        if (!j.length) throw new Error("Adresse nicht gefunden");
        setStationCoord(s, Number(j[0].lat), Number(j[0].lon), `Geokodiert aus Website-Adresse (Nominatim/OSM, ${new Date().toLocaleDateString("de-DE")}), zu prüfen`);
        return;
      } catch (e) {
        $("veh-errors").innerHTML = msg("err", `Geokodierung für ${esc(s.name)} nicht möglich (${esc(e.message)}). Koordinate bleibt offen.`);
      }
      renderStations();
    }));
  }
  function setStationCoord(s, lat, lon, status) {
    s.lat = lat; s.lon = lon; s.koordinate_status = status;
    saveVehicles();
    Protocol.add("wache_koordinate", { id: s.id, lat, lon, status });
    refreshProtocol();
    renderStations(); renderVehicles();
  }

  // Import mit Validierung
  function parseCsv(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const sep = lines[0].includes(";") ? ";" : ",";
    const head = lines[0].split(sep).map((h) => h.trim().toLowerCase());
    return lines.slice(1).map((l) => {
      const cells = l.split(sep); const o = {};
      head.forEach((h, k) => { o[h] = (cells[k] ?? "").trim(); });
      return o;
    });
  }
  /*
   * EINGANGSPRÜFUNG DES IMPORTS: steht seit 0.9.3 (Punkt D) in js/validate.js.
   * Dort stehen auch die Begründungen und die gemessenen Werte: Positivliste der übernommenen
   * Felder (unbekannte Felder werden verworfen und gemeldet, statt wie bis 0.9.2 durchgereicht),
   * Zeichenvorrat (nur < > und unsichtbare Steuerzeichen verboten), Längengrenze 300 Zeichen,
   * Koordinatengrenzen (Number.isFinite, lat −90…90, lon −180…180) und die Plausibilitätshinweise
   * NRW/Deutschland. Der Umzug hat einen Grund: In js/app.js war die Prüfung nur über die
   * Oberfläche prüfbar; als eigenes Modul ist sie DOM-frei und wird in tests/eingaben.test.mjs
   * Fall für Fall geprüft (Auftrag 05.12.2026, Punkt D).
   */
  const validateVehicles = (list) => WbValidate.vehicles(list, P);
  $("file-veh").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const text = await f.text();
      let raw;
      if (/\.csv$/i.test(f.name) || f.type === "text/csv") raw = parseCsv(text);
      else raw = JSON.parse(text);
      const nd = Dispatch.normalize(raw); // kompatibel mit schema_version 1 und Synonymen (siehe js/dispatch.js)
      // 0.9.4 (C): Wachen laufen durch dieselbe Prüfung wie Fahrzeuge (WbValidate.wachen). Enthält die
      // Datei keine Wachen, gelten die bisherigen weiter (reiner Fahrzeug-Import, wie bisher).
      const wa = nd.wachen.length ? WbValidate.wachen(nd.wachen, P) : { errors: [], out: S.stations, hinweise: [] };
      const wachen = wa.out;
      const fz = validateVehicles(nd.fahrzeuge);
      const out = fz.out, errors = [...fz.errors, ...wa.errors], hinweise = [...fz.hinweise, ...wa.hinweise];
      if (errors.length) { $("veh-errors").innerHTML = msg("err", `Import abgelehnt:<br>${errors.map(esc).join("<br>")}`); return; }
      S.vehicles = out; S.stations = wachen;
      if (!Array.isArray(raw)) S.vehMeta = { ...(S.vehMeta || {}), ...nd.meta };
      saveVehicles(); fillVehFilters(); renderVehicles(); renderStations();
      const noC = out.filter((v) => !Dispatch.estimate(v, Dispatch.stationMap(wachen), 50.85, 7.33, P).ok).length;
      $("veh-errors").innerHTML = msg("ok", `${out.length} Fahrzeuge, ${wachen.length} Wachen importiert aus ${esc(f.name)}.${noC ? ` ${noC} Fahrzeuge ohne Koordinate (werden nicht eingeplant).` : ""}`)
        + hinweise.map((w) => msg("warn", esc(w))).join("") + nd.warnings.slice(0, 10).map((w) => msg("warn", esc(w))).join("") + (nd.warnings.length > 10 ? msg("warn", `… ${nd.warnings.length - 10} weitere Hinweise`) : "");
      // 0.9.3 (Punkt D): auch die Hinweise der Eingangspruefung (verworfene Felder, Kuerzungen,
      // unplausible Standorte) kommen ins Protokoll – sonst steht dort nur die Zahl der Fahrzeuge.
      Protocol.add("fahrzeugliste_import", { datei: f.name, anzahl: out.length, wachen: wachen.length, hinweise: nd.warnings.length, pruefhinweise: hinweise }); refreshProtocol();
    } catch (err) {
      $("veh-errors").innerHTML = msg("err", `Import fehlgeschlagen: ${esc(err.message)}`);
    } finally { e.target.value = ""; }
  });
  $("btn-veh-export").onclick = () => openExport("fahrzeuge.json", JSON.stringify({ ...(S.vehMeta || {}), fahrzeuge: S.vehicles, wachen: S.stations }, null, 2));
  $("btn-veh-reset").onclick = () => { store.del("wb_vehicles"); loadVehicles(true); $("veh-errors").innerHTML = msg("ok", "Mitgelieferte Liste geladen."); };

  // ---------------------------------------------------------------- Protokoll & Export
  function refreshProtocol() {
    const all = Protocol.all();
    const v = Protocol.verify();
    $("proto-verify").innerHTML = v.ok ? msg("ok", `Prüfsummenkette intakt (${v.count} Einträge, SHA-256).`) : msg("err", `Prüfsummenkette verletzt ab Eintrag ${v.at}.`);
    $("proto-list").innerHTML = all.slice(-80).reverse().map((e) => `<div class="pe"><b>#${e.nr} ${esc(e.typ)}</b> · ${fmtTime(e.zeit)}<br><code>${esc(JSON.stringify(e.daten).slice(0, 220))}</code><br><code>hash ${e.hash.slice(0, 16)}…</code></div>`).join("")
      + (all.length > 80 ? `<p class="muted small">Gezeigt sind die letzten 80 von ${all.length} Einträgen. Vollständig: „Protokoll exportieren (JSON)“.</p>` : "");
  }
  function openExport(name, text) {
    $("exp-title").textContent = `Export: ${name}`;
    $("exp-text").value = text;
    $("modal-export").hidden = false;
    $("btn-exp-download").hidden = ARTIFACT;
    $("btn-exp-download").onclick = () => {
      const blob = new Blob([text], { type: name.endsWith(".json") || name.endsWith(".geojson") ? "application/json" : "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
  }
  $("btn-exp-copy").onclick = async () => {
    const ta = $("exp-text");
    try { await navigator.clipboard.writeText(ta.value); $("btn-exp-copy").textContent = "Kopiert"; }
    catch { ta.select(); $("btn-exp-copy").textContent = "Text markiert – Strg+C"; }
    setTimeout(() => { $("btn-exp-copy").textContent = "Kopieren"; }, 2500);
  };
  $("btn-exp-close").onclick = () => { $("modal-export").hidden = true; };
  $("btn-proto-json").onclick = () => openExport(`protokoll_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`, JSON.stringify({ app: "Waldbrand-Lagebild NKS", version: P.version, hinweis: "TESTVERSION – nicht für den Einsatz", grundschutz: gsProto(currentGrundschutz().list), export: new Date().toISOString(), pruefung: Protocol.verify(), eintraege: Protocol.all() }, null, 2));
  $("btn-proto-clear").onclick = () => {
    const b = $("btn-proto-clear");
    if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Wirklich leeren? Erneut tippen"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Protokoll leeren"; }, 4000); return; }
    b.dataset.confirm = ""; b.textContent = "Protokoll leeren";
    Protocol.clear(); Protocol.add("protokoll", { text: "Protokoll geleert (neue Kette)" }); refreshProtocol();
  };
  $("btn-print").hidden = ARTIFACT;
  $("btn-print").onclick = () => window.print();

  /*
   * AUSDRUCK (0.9.12). Was auf Papier erscheint, regelt css/print.css. Hier wird kurz vor dem Druck gesetzt,
   * was CSS nicht kann: Größe und Verkleinerung der Karte, Platz der Beschriftungen in Druckgröße, Diagramme
   * in Druckbreite und Tagfarben, Druckzeit und Datenalter. Es hängt an beforeprint/afterprint, damit der
   * Knopf „Drucken / PDF“, Strg+P und das Browsermenü dasselbe Blatt liefern.
   * Der Kartenausschnitt bleibt, wie er eingestellt ist (Festlegung 0.9.1) – die Kacheln sind dann schon da.
   */
  const DRUCK = { breitePx: 700, hoeheMaxPx: 590, schrift: 0.8 }; // A4 hoch bei 12 mm Rand; Schrift der Karte auf höchstens 80 % verkleinern
  let druckVorher = null;
  /** Ein Fehler in der Anzeige darf den Druck nicht verhindern. */
  const druckVersuch = (fn) => { try { fn(); } catch (e) { console.error(e); } };
  function druckNeuZeichnen() {
    if (waterUI) druckVersuch(() => waterUI.redraw());
    if (saUi) druckVersuch(() => saUi.redraw());
    if (fhUi) druckVersuch(() => fhUi.draw());
    druckVersuch(declutterLabels);
    if (ortLayer && ortLayer.refresh) druckVersuch(() => ortLayer.refresh());
  }
  /** Druckzeit und Alter der Daten beim Druck: im Kopf des Blatts und in der Fußzeile jeder Seite. */
  function druckKopf() {
    const jetzt = Date.now();
    const alt = (t) => `beim Druck ${Suggest.fmtMin(Math.max(0, (jetzt - t) / 60000))} alt`;
    $("druck-kopf").textContent = [`Ausdruck vom ${fmtTime(jetzt)}`,
      S.run ? `Prognose vom ${fmtTime(S.run.finishedAt)} (${alt(S.run.finishedAt)})` : "keine Prognose berechnet",
      S.wx ? `Wetter: ${S.wx.source}, abgerufen ${fmtTime(S.wx.fetchedAt)} (${alt(S.wx.fetchedAt)})` : "keine Wetterdaten"].join(" · ");
    // Quellenvermerk der Kartenebenen als eigene Zeile unter der Karte: In der Karte verdeckte er bei eingeschalteten
    // Rettungspunkten (Pflichtvermerk, zwei bis drei Zeilen) Maßstab und Windangabe.
    const quelle = map.attributionControl.getContainer().textContent.trim();
    $("druck-quelle").textContent = `Karte: ${quelle}${/OpenStreetMap/.test(quelle) ? " – www.openstreetmap.org/copyright" : ""}`;
    document.documentElement.style.setProperty("--dk-stand", JSON.stringify(`Ausdruck ${fmtTime(jetzt)} · ${S.run ? `Prognose ${fmtTime(S.run.finishedAt)}` : "ohne Prognose"} · `));
  }
  /**
   * Einsatzübersicht hinter der Karte: Warnungen und alle eingeplanten Fahrzeuge mit Aufgabe, Bereitschaft und
   * Rückzug. Mit UHRZEITEN, weil „nach 43 min“ auf Papier niemandem hilft; sie zählen ab Prognosebeginn, wie
   * alle Zeiten der App.
   */
  function druckUebersicht() {
    if (!S.sug || !S.run) return msg("warn", "Keine Prognose berechnet: Es gibt noch keine Einsatzvorschläge.");
    const uhr = (min) => new Date(S.run.startTime + min * 60000).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    const zeit = (min) => (Number.isFinite(min) ? `<b>${uhr(min)}</b> <span class="muted">(${Suggest.fmtMin(min)})</span>` : "–");
    const menge = (w, q) => (w === null || w === undefined ? "offen" : `${w}${/^Annahme/i.test(q || "") ? "*" : ""}`);
    const zeile = (v, aufgabe, bereit, rueck) => `<tr><td><b>${esc(v.bezeichnung || v.typ)}</b><br><span class="muted">${esc(v.kommune || "–")}</span></td><td>${aufgabe}</td><td>${bereit}</td><td class="num">${menge(v.tank_l, v.tank_quelle)}<br>${menge(v.pumpe_lpm, v.pumpe_quelle)}</td><td>${rueck}</td></tr>`;
    const rueckzug = (id) => {
      const w = S.sa && S.sa.warnings.find((x) => x.positionId === id), r = S.sa && S.sa.routes.find((x) => x.positionId === id);
      if (!w) return "nicht geprüft";
      const leg = r && (r.fahrzeug || r.fuss);
      const cls = { ok: "ok", knapp: "cond", kritisch: "bad" }[w.status];
      const weg = !leg ? "" : leg.atArea ? "steht auf der Rückzugsfläche" : `${r.fahrzeug ? "Fahrzeug" : "nur zu Fuß"} ${Suggest.fmtMin(leg.timeMin)} → ${esc(leg.area ? leg.area.typLabel : "–")}`;
      const bis = w.status === "kritisch" && !(w.reserveMin > 0) ? "kein gesicherter Rückzug" : Number.isFinite(w.reserveMin) ? `Aufbruch bis ${zeit(w.reserveMin)}` : "im Prognosezeitraum frei";
      return `<span class="sa-badge ${cls}">${esc(w.status)}</span> ${bis}${weg ? `<br><span class="muted">${weg}</span>` : ""}`;
    };
    const zeilen = S.sug.vehicles.map((v) => zeile(v.vehicle, `${esc(v.task)}${v.pflicht ? ' <span class="flag w">Pflicht</span>' : ""}${v.spaet ? ' <span class="flag nachr">Nachrücker</span>' : ""}${v.moved ? ' <span class="flag a">verschoben</span>' : ""}`, zeit(bereitMin(v)), rueckzug(v.id)));
    for (const a of currentGrundschutz().list) if (a.vehicle) zeilen.push(zeile(a.vehicle, `Grundschutz ${esc(a.wache ? a.wache.name : a.wacheId)}`, a.anfahrt && a.anfahrt.ok ? `Anfahrt ${esc(a.anfahrt.short)}` : "–", "am Gerätehaus"));
    return `${(S.sug.alerts || []).map((a) => `<div class="msg err">${esc(a)}</div>`).join("")}
      <p>Uhrzeiten ab Prognosebeginn <b>${uhr(0)} Uhr</b>, in Klammern die Zeit danach. Anfahrt geschätzt, kein Routing. Pumpe in l/min, * = Annahme (Normwert). „Aufbruch bis“ enthält ${P.safearea.bufferMin} min Puffer. Fahrzeuge der Wasserversorgung: siehe dort.</p>
      <table class="data"><thead><tr><th>Fahrzeug</th><th>Aufgabe</th><th>löschbereit ab</th><th class="num">Tank l<br>Pumpe</th><th>Rückzug</th></tr></thead><tbody>${zeilen.join("")}</tbody></table>`;
  }
  function druckAn() {
    if (druckVorher) return;
    const root = document.documentElement;
    druckVorher = { titel: document.title, theme: root.getAttribute("data-theme"), rollen: [...document.querySelectorAll(".layout, .panel")].map((el) => [el, el.scrollTop]), wLegende: $("w-legend").innerHTML };
    const g = map.getSize(), f = g.x && g.y ? Math.min(DRUCK.breitePx / g.x, DRUCK.hoeheMaxPx / g.y) : 1;
    for (const [k, w] of [["--dk-b", `${g.x}px`], ["--dk-h", `${g.y}px`], ["--dk-f", f.toFixed(4)], ["--dk-z", Math.max(1, DRUCK.schrift / f).toFixed(3)]]) root.style.setProperty(k, w);
    document.title = `Waldbrand-Lagebild ${fmtTime(Date.now()).replace(", ", " ").replace(":", "-")}`; // Vorschlag für den Dateinamen des PDF
    root.setAttribute("data-theme", "light");
    root.classList.add("druck", "druck-messen");
    Protocol.add("ausdruck", { text: "Ausdruck geöffnet (Drucken / PDF)", prognose: S.run ? new Date(S.run.finishedAt).toISOString() : null });
    druckVersuch(refreshProtocol); druckVersuch(updateHeader); druckVersuch(updateOffView); druckVersuch(druckKopf);
    druckVersuch(() => { $("druck-uebersicht").innerHTML = druckUebersicht(); });
    if (waterUI && waterUI.result) druckVersuch(() => waterUI.setLegend(true));
    druckNeuZeichnen();
    root.classList.remove("druck-messen");
  }
  function druckAus() {
    if (!druckVorher) return;
    const root = document.documentElement, v = druckVorher;
    druckVorher = null;
    document.title = v.titel;
    root.classList.remove("druck", "druck-messen");
    if (v.theme) root.setAttribute("data-theme", v.theme); else root.removeAttribute("data-theme");
    $("w-legend").innerHTML = v.wLegende;
    druckNeuZeichnen();
    v.rollen.forEach(([el, y]) => { el.scrollTop = y; });
  }
  window.addEventListener("beforeprint", druckAn);
  window.addEventListener("afterprint", druckAus);
  // Falls ein Browser afterprint nicht meldet: Der Druckdialog sperrt die Seite, also ist er beim nächsten Tippen zu.
  for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, druckAus, true);

  function cellsToMultiPolygon(g, pred) {
    const polys = [];
    for (let j = 0; j < g.ny; j++) {
      let i = 0;
      while (i < g.nx) {
        if (!pred(j * g.nx + i)) { i++; continue; }
        const i0 = i;
        while (i < g.nx && pred(j * g.nx + i)) i++;
        const x0 = g.x0 + i0 * g.cell, x1 = g.x0 + i * g.cell, y0 = g.y0 + j * g.cell, y1 = y0 + g.cell;
        const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => { const [la, lo] = g.proj.toLatLng(x, y); return [+lo.toFixed(7), +la.toFixed(7)]; });
        polys.push([ring]);
      }
    }
    return { type: "MultiPolygon", coordinates: polys };
  }
  $("btn-geojson").onclick = () => {
    const feats = [];
    const meta = { modell: P.modelName, version: P.version, hinweis: "TESTVERSION – nicht für den Einsatz. Modellprognose, unvalidiert. Keine Handlungsanweisung." };
    if (S.poly) feats.push({ type: "Feature", properties: { typ: "brandflaeche", ...meta, ...Windrose.exportProps(S.windOv), ...droughtExportProps() }, geometry: { type: "Polygon", coordinates: [[...S.poly, S.poly[0]].map(([a, b]) => [b, a])] } });
    if (S.manual) {
      for (const rec of S.manual.store.all) {
        feats.push({ type: "Feature", properties: { ...VehicleDrag.exportProps(rec, S.run ? { ok: !rec.warn, warnText: rec.warn } : null), pruefung_text: rec.checkShort || null }, geometry: { type: "Point", coordinates: [rec.lon, rec.lat] } });
      }
    }
    const run = S.run;
    if (run) {
      const g = run.grid, r = run.result;
      r.horizons.forEach((H, h) => {
        for (const [name, thr] of [["wahrscheinlich", P.ensemble.likely], ["moeglich", P.ensemble.possible]]) {
          feats.push({ type: "Feature", properties: { typ: "prognose", horizont_h: H, klasse: name, schwelle: thr, berechnet: new Date(run.finishedAt).toISOString(), wetter: S.wx?.source || "manuell", gelaende: run.terrain?.hang ? `DGM1 NRW (${run.terrain.attribution}), Stand ${run.terrain.stand}` : "ohne Hangneigung", gelaendewind: run.result.terrainWind?.active ? "aktiv (vereinfacht)" : "aus", ...droughtExportProps(), ...meta }, geometry: cellsToMultiPolygon(g, (k) => r.counts[h][k] / r.runs >= thr) });
        }
      });
    }
    if (S.sug) {
      S.sug.lines.forEach((l) => feats.push({ type: "Feature", properties: { typ: "abwehrlinie_vorschlag", id: l.id, begruendung: l.reason, ...pruefProto(l), gesperrt: !!l.locked }, geometry: { type: "LineString", coordinates: l.latlngs.map(([a, b]) => [b, a]) } }));
      S.sug.vehicles.forEach((v) => feats.push({ type: "Feature", properties: { typ: "fahrzeug_vorschlag", fahrzeug: v.vehicle.bezeichnung, aufgabe: v.task, begruendung: v.reason, ...pruefProto(v), verschoben: !!v.moved, gesperrt: !!v.locked, pflicht: !!v.pflicht, anfahrt: v.anfahrt ? (v.anfahrt.ok ? v.anfahrt.text : v.anfahrt.reason) : null, zu_spaet_fuer: v.lateFor || null }, geometry: { type: "Point", coordinates: [v.lon, v.lat] } }));
    }
    // Rückzugsflächen und Fluchtwege (0.7.0): Flächen als Polygon, Fluchtwege als LineString
    if (S.sa) {
      const g = S.run.grid;
      S.sa.areas.forEach((a) => {
        const rings = SafeArea.areaRings(g, a);
        if (!rings.length) return;
        feats.push({ type: "Feature", properties: {
          typ: "rueckzugsflaeche", id: a.id, art: a.typLabel, status: a.status,
          radius_frei_m: Math.round(a.inscribedRM), radius_soll_m: Math.round(a.requiredRM),
          flammenlaenge_m: +a.flameM.toFixed(1), randbrennstoff: a.edgeClass,
          faktor_hang_wind: +a.delta.toFixed(1), flaeche_ha: +a.areaHa.toFixed(2),
          verworfen: !!a.dismissed, begruendung: a.reason, hinweise: a.hinweise, quelle: a.source,
        }, geometry: { type: "Polygon", coordinates: rings.map((r) => [...r, r[0]].map(([la, lo]) => [+lo.toFixed(7), +la.toFixed(7)])) } });
      });
      S.sa.routes.forEach((r) => {
        const wa = S.sa.warnings.find((x) => x.positionId === r.positionId) || {};
        const runde = (x) => (Number.isFinite(x) ? Math.round(x) : null); // Zeiten ab Prognosebeginn; null = nicht im Prognosehorizont
        for (const [mode, leg] of [["fahrzeug", r.fahrzeug], ["fuss", r.fuss]]) {
          if (!leg || !leg.latlngs || leg.latlngs.length < 2) continue;
          feats.push({ type: "Feature", properties: {
            typ: "fluchtweg", art: mode, standort: r.positionId, fahrzeug: r.vehicleId, aufgabe: r.label,
            status: wa.status || null, ziel: leg.areaId || null,
            fluchtzeit_min: Math.round(leg.timeMin),
            reserve_min: runde(leg.atArea ? Infinity : Math.min(wa.frontMin - leg.timeMin - wa.bufferMin, leg.latestMin)),
            feuer_am_standort_ab_min: runde(wa.frontMin), feuer_am_weg_ab_min: runde(leg.closeMin),
            strecke_m: Math.round(leg.lengthM), warnung: wa.status && wa.status !== "ok" ? wa.text : null,
            geometrie: "Raster 25 m, 8er-Nachbarschaft – KEIN Straßenrouting",
          }, geometry: { type: "LineString", coordinates: leg.latlngs.map(([la, lo]) => [+lo.toFixed(7), +la.toFixed(7)]) } });
        }
      });
    }
    for (const a of gsProto(currentGrundschutz().list)) {
      const st = S.stations.find((x) => x.name === a.geraetehaus || x.id === a.geraetehaus);
      feats.push({ type: "Feature", properties: { typ: "grundschutz", ...a }, geometry: st && Dispatch.hasCoord(st) ? { type: "Point", coordinates: [Number(st.lon), Number(st.lat)] } : null });
    }
    // Entnahmestellen: zusätzlich die Einstufung des Wassermoduls, damit im Export sichtbar bleibt,
    // welche Ergiebigkeit eine Annahme ist (classifySource ist eine reine Funktion, auch ohne Wasser-Reiter nutzbar).
    allWaterPoints().forEach((w) => {
      let c = null;
      try { c = Water.classifySource(w, P.wasser); } catch { c = null; }
      feats.push({ type: "Feature", properties: {
        typ: "entnahmestelle", art: w.kind, quelle: w.source, verifiziert: !!w.verified,
        einstufung: c ? c.typ : null, bezeichnung: c ? c.label : null,
        ergiebigkeit_lpm: c && c.capLpm !== null && c.capLpm !== undefined ? Math.round(c.capLpm) : null,
        grundlage: c ? (c.capWhy || c.statusWhy || null) : null,
        annahme_ohne_beleg: c && c.annahmen && c.annahmen.length ? c.annahmen.join(", ") : null,
        beruecksichtigt: c ? c.usable : null, hinweis_modul: P.wasser.hinweis,
      }, geometry: { type: "Point", coordinates: [w.lon, w.lat] } });
    });
    // Wassermodul: Pufferbecken, Schlauchleitungen (Förderstrecken) und Pendelrouten (LUFTLINIEN!)
    let nWasser = 0;
    if (waterUI && waterUI.result) {
      const { plan, sim } = waterUI.result;
      const W = P.wasser;
      plan.basins.forEach((b) => {
        const r = sim.basins.find((x) => x.id === b.id) || {};
        feats.push({ type: "Feature", properties: {
          typ: "pufferbecken", id: b.id, manuell: !!b.manual,
          rolle: b.reserve ? "Reservestandort (kein Abnehmer zugeordnet, nicht eingeplant)" : "eingeplant",
          volumen_l: W.becken.volumenL, bedarf_lpm: Math.round(b.demandLpm), versorgung: b.supply.kind,
          abnehmer: (b.consumerIds || []).join(", "), erstes_leerlaufen_min: r.firstEmptyMin ?? null,
          standort: b.siteNote || null, sicherheit: b.safety ? b.safety.text : null, hinweis: W.hinweis,
        }, geometry: { type: "Point", coordinates: [b.lon, b.lat] } });
        nWasser++;
      });
      plan.basins.filter((b) => b.supply && b.supply.hose).forEach((b) => {
        const src = plan.sources.find((x) => x.id === b.supply.sourceId);
        if (!src) return;
        const h = b.supply.hose;
        feats.push({ type: "Feature", properties: {
          typ: "schlauchleitung", becken: b.id, entnahmestelle: src.id, laenge_m: Math.round(h.lengthM),
          foerderstrom_lpm: Math.round(h.flowLpm), pumpen: h.pumps, verstaerker: h.boosters,
          hoehe_m: Math.round(h.dhMaxM), aufbau_min: Math.round(h.setupMin),
          geometrie: "LUFTLINIE Entnahmestelle–Becken, kein Schlauchverlauf", hinweis: W.hinweis,
        }, geometry: { type: "LineString", coordinates: [[src.lon, src.lat], [b.lon, b.lat]] } });
        nWasser++;
      });
      WaterUI.routesFromSim(plan, sim).forEach((r) => {
        feats.push({ type: "Feature", properties: {
          typ: "pendelroute", entnahmestelle: r.source.id, becken: r.basin.id, fahrten: r.trips,
          fahrzeuge: [...r.vehicles].join(", "),
          geometrie: "LUFTLINIE, KEIN Fahrweg (Fahrzeit = Luftlinie × Umwegfaktor, kein Routing)", hinweis: W.hinweis,
        }, geometry: { type: "LineString", coordinates: [[r.source.lon, r.source.lat], [r.basin.lon, r.basin.lat]] } });
        nWasser++;
      });
      plan.consumers.forEach((c) => {
        feats.push({ type: "Feature", properties: {
          typ: "wasserabnehmer", id: c.id, bezeichnung: c.label, art: c.kind, bedarf_lpm: Math.round(c.demandLpm),
          ab_min: c.readyMin, becken: c.basinId, abstand_becken_m: c.basinDistM === undefined ? null : Math.round(c.basinDistM), hinweis: W.hinweis,
        }, geometry: { type: "Point", coordinates: [c.lon, c.lat] } });
        nWasser++;
      });
    }
    Protocol.add("export", { format: "GeoJSON", features: feats.length });
    if (nWasser) Protocol.add("wasser_export", { format: "GeoJSON", features: nWasser, hinweis: "Pendelrouten und Schlauchleitungen sind Luftlinien, keine Wege" });
    refreshProtocol();
    openExport("lage.geojson", JSON.stringify({ type: "FeatureCollection", features: feats }));
  };

  // ---------------------------------------------------------------- Geländewind: Schalter und Ebene
  const TW_COLORS = [["#2b6fd6", 0.75], ["#9cc7ff", 0.95], ["#ffffff", 1.05], ["#7cf2a0", 1.2], ["#10a85a", Infinity]];
  function syncTwControls() {
    $("chk-twind").checked = !!S.tw.wind; $("chk-tmoist").checked = !!S.tw.moisture;
    $("chk-twlayer").checked = !!S.twLayer; $("sel-twhour").value = String(S.twHour);
    $("tw-status").textContent = !S.dem ? "Kein Geländemodell: Geländewind wirkt nicht." : (S.tw.wind || S.tw.moisture) ? "Geländewind aktiv für die nächste Rechnung (vereinfachte Annahme, kein Strömungsmodell, kein Föhn)." : "Aus: Rechnung wie Version 0.3.0 (einheitlicher Wind).";
  }
  $("chk-twind").onchange = () => { S.tw.wind = $("chk-twind").checked; store.set("wb_tw", S.tw); Protocol.add("gelaendewind_schalter", { wind: S.tw.wind, feuchte: S.tw.moisture }); refreshProtocol(); syncTwControls(); };
  $("chk-tmoist").onchange = () => { S.tw.moisture = $("chk-tmoist").checked; store.set("wb_tw", S.tw); Protocol.add("gelaendewind_schalter", { wind: S.tw.wind, feuchte: S.tw.moisture }); refreshProtocol(); syncTwControls(); };
  $("chk-twlayer").onchange = () => { S.twLayer = $("chk-twlayer").checked; store.set("wb_twlayer", S.twLayer); renderTwind(); };
  $("sel-twhour").onchange = () => { S.twHour = Number($("sel-twhour").value); renderTwind(); };
  map.on("overlayadd", (e) => { if (e.layer === twindLayer && !S.twLayer) { S.twLayer = true; store.set("wb_twlayer", true); syncTwControls(); renderTwind(); } });
  map.on("overlayremove", (e) => { if (e.layer === twindLayer && S.twLayer) { S.twLayer = false; store.set("wb_twlayer", false); syncTwControls(); renderTwind(); } });

  /** Pfeile des Geländewindes (Referenzstärke, ausgedünnt) für die angezeigte Prognose. */
  function renderTwind() {
    twindLayer.clearLayers();
    const run = S.mapShows === "B" && S.runB ? S.runB : S.run;
    const lg = $("lg-wind");
    if (!S.twLayer || !run || !run.grid.elev) {
      lg.hidden = true;
      if (map.hasLayer(twindLayer)) map.removeLayer(twindLayer);
      if (S.twLayer && run && !run.grid.elev) $("tw-status").textContent = "Ebene „Geländewind“: kein Geländemodell im Rechengebiet.";
      return;
    }
    const g = run.grid, T = P.terrain.wind;
    const step = Math.max(1, Math.round(T.displaySpacingM / g.cell));
    const cells = [];
    for (let j = Math.floor(step / 2); j < g.ny; j += step) for (let i = Math.floor(step / 2); i < g.nx; i += step) { const k = j * g.nx + i; if (!Number.isNaN(g.elev[k])) cells.push(k); }
    const h = Math.min(S.twHour, run.hours.length - 1);
    const f = TerrainWind.sampleField(g, run.hours, P, h, cells, { wind: true, moisture: false });
    const halo = [], byCol = TW_COLORS.map(() => []);
    for (const pnt of f.points) {
      const [x, y] = Grid.cellCenter(g, pnt.i);
      const len = T.displayArrowM * Math.max(0.45, Math.min(1.8, pnt.ratio));
      const hx = pnt.ux * len / 2, hy = pnt.uy * len / 2;
      const tip = [x + hx, y + hy], tail = [x - hx, y - hy];
      const a = 0.38 * len, ca = Math.cos(2.6), sa = Math.sin(2.6);
      const w1 = [tip[0] + a * (pnt.ux * ca - pnt.uy * sa), tip[1] + a * (pnt.ux * sa + pnt.uy * ca)];
      const w2 = [tip[0] + a * (pnt.ux * ca + pnt.uy * sa), tip[1] + a * (-pnt.ux * sa + pnt.uy * ca)];
      const ll = (q) => g.proj.toLatLng(q[0], q[1]);
      const shapes = [[ll(tail), ll(tip)], [ll(w1), ll(tip), ll(w2)]];
      halo.push(...shapes);
      const c = TW_COLORS.findIndex(([, lim]) => pnt.ratio < lim);
      byCol[c < 0 ? TW_COLORS.length - 1 : c].push(...shapes);
    }
    L.polyline(halo, { pane: "twind", color: "#000", weight: 4.5, opacity: 0.85, interactive: false, className: "wb-twind-halo" }).addTo(twindLayer);
    byCol.forEach((sh, c) => { if (sh.length) L.polyline(sh, { pane: "twind", color: TW_COLORS[c][0], weight: 2.2, opacity: 1, interactive: false, className: "wb-twind" }).addTo(twindLayer); });
    if (!map.hasLayer(twindLayer)) twindLayer.addTo(map);
    lg.hidden = false;
    const t0 = run.hours[h] && Number.isFinite(run.hours[h].t) ? fmtHour(run.hours[h].t) : `+${h} h`;
    $("lg-wind-hour").textContent = `(${t0}, synoptisch ${fmtNum(f.synKmh, 0)} km/h aus ${Math.round(f.hour.dirFrom)}°${f.hour.thermal ? `, Hangwind ${f.hour.thermal}` : ""})`;
    run.twDisplay = { hour: h, arrows: f.points.length, ratioMin: Math.min(...f.points.map((q) => q.ratio)), ratioMax: Math.max(...f.points.map((q) => q.ratio)) };
  }

  // ---------------------------------------------------------------- Ortssuche (0.5.0)
  /*
   * Verdrahtung von js/search.js (Logik) und js/search-ui.js (Bedienung) mit der App:
   *   - Suchfeld oben in der Werkzeugleiste (Markup in index.html, IDs sx-*), Index wird erst beim ersten Fokus geladen.
   *   - Treffer zentriert die Karte (Adresse/Rettungspunkt/Koordinate: Marker; Straße/Ortsteil/Kommune: BBox).
   *   - „Als Zündpunkt setzen“ erzeugt dieselbe Kreisfläche wie der Kartenmodus „Zündpunkt + Radius“.
   *   - Rettungspunkte zusätzlich als abschaltbare Kartenebene (Ebenenschalter rechts oben).
   * Pflicht-Quellenvermerk KWF: Text, Verlinkung und Lizenz unverändert anzeigen; die Konstanten unten werden
   * von tests/search.test.mjs gegen data/rettungspunkte-kwf.json geprüft (kein Auseinanderlaufen beim Austausch).
   */
  const KWF = { version: "2.21", stand: "10/2026", veroeffentlicht: "2026-10-07", maxAgeMonths: 7 };
  const KWF_ATTR_HTML = `© KWF-Rettungspunkte v${KWF.version}, `
    + '<a href="https://docs.rettungspunkte-forst.de/Metadaten_KWF_Rettungspunkte.pdf" target="_blank" rel="noopener">Datenurheber</a>, '
    + '<a href="https://rettungspunkte-forst.de" target="_blank" rel="noopener">www.rettungspunkte-forst.de</a>';
  const SEARCH_SOURCES_HTML = `<ul>
    <li><b>Rettungspunkte</b>: ${KWF_ATTR_HTML}. Lizenz
      <a href="https://creativecommons.org/licenses/by-nd/4.0/deed.de" target="_blank" rel="noopener">CC BY-ND 4.0</a>,
      <b>Daten unverändert</b> (alle Attribute, Bezeichnungen und Koordinaten wie geliefert; Bearbeitung nur räumlicher
      Ausschnitt Gebiet + ca. 2 km und Formatwandlung Shapefile → JSON), <b>Version ${KWF.version}, Stand ${KWF.stand}</b>
      (veröffentlicht ${KWF.veroeffentlicht}). Angaben ohne Gewähr
      (<a href="https://kwf2020.kwf-online.de/rettungspunkte-download/" target="_blank" rel="noopener">Haftungsausschluss des KWF</a>).
      Laut Nutzungsbedingungen sind veraltete Versionen zu löschen und durch die aktuelle zu ersetzen; die App warnt nach
      ${KWF.maxAgeMonths} Monaten (KWF exportiert etwa zweimal jährlich). Die Weitergabe eines Ausschnitts ist unter ND lizenzrechtlich <b>zu prüfen</b>.</li>
    <li><b>Adressen und Straßen</b>: Gebäudereferenzen NRW (<code>gebref</code>, Stand 2026-10-01), Geobasis NRW,
      <a href="https://www.govdata.de/dl-de/zero-2-0" target="_blank" rel="noopener">dl-de/zero-2-0</a>; Umrechnung EPSG:25832 → WGS84 mit <code>tools/build-suche.py</code>.</li>
    <li><b>Ortsteile</b>: benannte Ortslagen aus dem Basis-DLM NRW (Objektart <code>AX_Ortslage</code>), Geobasis NRW, dl-de/zero-2-0.
      Kleine Weiler und Wohnplätze ohne eigene Ortslage fehlen.</li>
    <li><b>Kommunen/Gebiet</b>: DVG1 Gemeindegrenzen (Stand 2025-11-12), Geobasis NRW, dl-de/zero-2-0. Enthalten sind
      Neunkirchen-Seelscheid und die sechs Nachbarkommunen.</li>
    <li><b>Online-Suche</b> (nur auf Knopfdruck, abschaltbar): © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende (ODbL), Suche über Nominatim.
      Nutzungsregeln (höchstens 1 Anfrage/s, kein Autocomplete) sind eingehalten; für den Betrieb eigene Instanz prüfen.</li>
  </ul>`;

  /** Alter der KWF-Veröffentlichung in Monaten (gleiche Rechnung wie Search.rpInfo, auch ohne geladene Datei). */
  function kwfAgeMonths(nowMs) {
    const d = new Date(KWF.veroeffentlicht + "T00:00:00Z"), n = new Date(nowMs === undefined ? Date.now() : nowMs);
    return (n.getUTCFullYear() - d.getUTCFullYear()) * 12 + (n.getUTCMonth() - d.getUTCMonth()) - (n.getUTCDate() < d.getUTCDate() ? 1 : 0);
  }
  function kwfWarnung() {
    const info = window.Search && Search.rpInfo ? Search.rpInfo() : null; // nach dem Laden maßgeblich
    if (info) return info.warnung;
    return kwfAgeMonths() > KWF.maxAgeMonths
      ? `KWF-Rettungspunkte v${KWF.version} (Stand ${KWF.stand}) sind älter als ${KWF.maxAgeMonths} Monate. Aktuelle Version auf www.rettungspunkte-forst.de prüfen und Datei ersetzen (Pflicht laut KWF-Nutzungsbedingungen).`
      : null;
  }
  function renderSearchSources() {
    const w = kwfWarnung();
    $("search-sources").innerHTML = SEARCH_SOURCES_HTML + (w ? msg("warn", esc(w)) : msg("ok", `Datenstand Rettungspunkte: v${esc(KWF.version)} (${esc(KWF.stand)}), innerhalb der ${KWF.maxAgeMonths}-Monats-Frist.`));
  }

  /** Kreisfläche um einen Punkt als Brandfläche setzen (wie Kartenmodus „Zündpunkt + Radius“). */
  function setIgnitionPoint(lat, lon, logText) {
    const r = Number($("sel-radius").value);
    S.polyCircle = { lat, lon, r };
    S.poly = circleLatLngs(lat, lon, r);
    setMode(null);
    savePoly(logText || `Zündpunkt mit Radius ${r} m gesetzt`);
    return r;
  }

  // Online-Suche: abschaltbar über config.js (searchOnline) und über den Schalter im Reiter „Grenzen“
  const onlineCfg = { enabled: CFG.searchOnline !== false && store.get("wb_search_online", true) };
  if (CFG.nominatimUrl) onlineCfg.url = CFG.nominatimUrl;
  Search.configure({ online: onlineCfg });
  const chkOnline = $("chk-search-online");
  chkOnline.checked = onlineCfg.enabled;
  chkOnline.disabled = CFG.searchOnline === false;
  chkOnline.onchange = () => {
    Search.configure({ online: { enabled: chkOnline.checked } });
    store.set("wb_search_online", chkOnline.checked);
  };

  // Vorschau-Seite (Artifact): die Datendateien der Suche sind dort nicht abrufbar -> Suche ausblenden statt Fehlermeldung
  const searchUsable = !ARTIFACT;
  if (!searchUsable) $("sx-box").hidden = true;

  // Kartenebene Rettungspunkte (lädt die Daten erst beim Einschalten; Nummern weichen vorhandenen Label aus)
  const rpLayer = SearchUI.rettungspunkteLayer(map, {
    // Nummern weichen allen vorhandenen Kartenbeschriftungen und festen Markern aus (sonst verdecken sie Lageinformation)
    minZoom: 13, labelZoom: 14, obstacleSelector: `${LABEL_SEL},${FIXED_SEL},.st-group,.gs-marker,.wveh`,
    onWarn: (t) => { renderSearchSources(); $("hdr-status").textContent = t; },
  });
  if (searchUsable) layerCtl.addOverlay(rpLayer, "Rettungspunkte (KWF, ab Zoom 13)");

  /*
   * ORTSNAMEN (neu in 0.9.1, Festlegung Auftraggeber 29.11.2026): Das Luftbild (DOP NRW) bringt
   * keine Beschriftung mit – man sieht Ortslagen, weiß aber nicht, welcher Ort es ist.
   * Die Namen kommen aus den EIGENEN Daten (data/suche-index.json, 306 Ortslagen); Begründung der
   * Wahl gegen eine Beschriftungsebene von Geobasis NRW steht in js/search-ui.js.
   * Voreinstellung: EINGESCHALTET, über den Ebenenschalter abschaltbar.
   * Die Namen weichen allen Einsatzbeschriftungen aus (obstacleSelector) und entfallen, wenn es
   * eng wird – nie umgekehrt. Auf der topografischen Karte und auf OSM treten sie zurück.
   */
  ortLayer = SearchUI.ortsnamenLayer(map, {
    minZoom: 12,
    obstacleSelector: `${LABEL_SEL},${FIXED_SEL},.st-group,.gs-marker,.wveh,.sx-rp-marker,.leaflet-tooltip.sx-rp-label`,
    hatEigeneBeschriftung: () => BASIS_MIT_NAMEN.test(basisName),
  });
  if (searchUsable) {
    layerCtl.addOverlay(ortLayer, "Ortsnamen (eigene Daten, ab Zoom 12)");
    ortLayer.addTo(map);
  }

  const searchUI = SearchUI.init({
    map,
    onSelect(h) {
      Protocol.add("suche", { typ: h.typ, treffer: h.label, lat: h.lat === null ? null : +h.lat.toFixed(6), lon: h.lon === null ? null : +h.lon.toFixed(6), quelle: h.quelle || "" });
      refreshProtocol();
      renderSearchSources();
    },
    onIgnition(lat, lon, h) {
      const r = setIgnitionPoint(lat, lon, `Zündpunkt mit Radius ${Number($("sel-radius").value)} m aus Suchtreffer „${h.label}“ (${h.typ}, Quelle: ${h.quelle || "Eingabe"})`);
      mapNote(`Zündpunkt aus Suchtreffer „${h.label}“ gesetzt (Radius ${r} m). Lage vor Ort prüfen.`, 6000);
    },
  });
  // ---------------------------------------------------------------- Kopfzeile, Tabs, Theme
  function updateHeader() {
    const parts = [];
    if (S.wx?.kind === "sample") parts.push("Wetter: BEISPIELDATEN");
    else if (S.wx && Weather.ageHours(S.wx, Date.now()) > P.weather.maxAgeH) parts.push(`Wetter älter als ${P.weather.maxAgeH} h`);
    if (S.run) parts.push(`Prognose ${S.mapShows === "B" ? "Szenario B" : S.mapShows === "AB" ? "A und B" : ""} vom ${fmtTime(S.run.finishedAt)}`);
    if (Windrose.isManual(S.windOv)) parts.push("Wind MANUELL überschrieben");
    if (S.tileErrors) parts.push("Kartenhintergrund lädt nicht (Netz/Dienst)");
    $("hdr-status").textContent = parts.join(" · ");
  }
  setInterval(() => { updateHeader(); }, 60000);

  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.setAttribute("aria-selected", x === t ? "true" : "false"));
    document.querySelectorAll(".tabpanel").forEach((p) => { p.hidden = p.id !== `panel-${t.dataset.tab}`; });
    store.set("wb_tab", t.dataset.tab);
    onWaterTab(t.dataset.tab === "wasser");
  }));
  const savedTheme = store.get("wb_theme", null);
  if (savedTheme) document.documentElement.setAttribute("data-theme", savedTheme);
  $("btn-theme").onclick = () => {
    const cur = document.documentElement.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const nxt = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nxt); store.set("wb_theme", nxt);
    if (waterUI) waterUI.redraw();
    if (saUi) saUi.redraw();
    if (fhUi) fhUi.redraw();
  };

  // ---------------------------------------------------------------- Start
  ensureFuelHistoryUI();
  renderFhHint();
  /** Modellgrenzen inkl. des Bausteins aus dem Trockenheitsmodul (Zahlen aus einer Quelle). */
  function limitsHtml() {
    const extra = fhUi ? fhUi.limitsHtml() : "";
    return extra ? LIMITS_HTML.replace(/<\/ul>\s*$/, `${extra}</ul>`) : LIMITS_HTML;
  }
  $("limits-text").innerHTML = limitsHtml();
  $("trockenheit-sources").innerHTML = TROCKENHEIT_HTML;
  $("geraet-text").innerHTML = GERAET_HTML;
  /*
   * OFFLINE-ANZEIGE (0.9.2, Punkt 5). Nur der AUSFALL wird gemeldet, nie „online“:
   * navigator.onLine === false heißt sicher „keine Verbindung“, true heißt nur „eine
   * Netzwerkschnittstelle ist da“ – das kann ein WLAN ohne Weg ins Netz sein. Eine Anzeige
   * „online“ wäre deshalb unzuverlässig und steht bewusst nicht da.
   */
  const offlineBar = $("hdr-offline");
  function updateOffline() {
    const off = navigator.onLine === false;
    offlineBar.hidden = !off;
    if (off) offlineBar.textContent = "KEIN NETZ: Kartenhintergrund, OSM-Daten, Live-Wetter und Vorgeschichte stehen nicht zur Verfügung. Prognose, Suche, Geländemodell und Fahrzeugliste arbeiten weiter (Reiter „Quellen“).";
  }
  window.addEventListener("online", updateOffline);
  window.addEventListener("offline", updateOffline);
  updateOffline();
  $("hdr-version").textContent = `Version ${P.version}`;
  if (window.WB_VERSION && window.WB_VERSION !== P.version) $("hdr-status").textContent = `Versionskonflikt: Seite ${window.WB_VERSION}, Parameter ${P.version} – Seite neu laden.`;
  syncTwControls();
  $("ack-text").innerHTML = `<p><b>TESTVERSION – nicht für den Einsatz</b> (Version ${esc(P.version)}).</p><p>Diese App ist ein <b>unvalidierter Prototyp</b>. Sie zeigt eine Modellprognose mit Unsicherheitsband und einfache Vorschläge. Sie ersetzt weder Einsatzleitung noch Lageerkundung vor Ort.</p>${limitsHtml()}`;
  $("sources-text").innerHTML = SOURCES_HTML;
  $("safearea-sources").innerHTML = SAFEAREA_HTML;
  renderSearchSources();
  document.querySelectorAll(".p-likely").forEach((e) => { e.textContent = Math.round(P.ensemble.likely * 100); });
  document.querySelectorAll(".p-possible").forEach((e) => { e.textContent = Math.round(P.ensemble.possible * 100); });

  let acked = false;
  try { acked = sessionStorage.getItem("wb_ack") === "1"; } catch { acked = false; }
  if (!acked) $("modal-ack").hidden = false;
  $("chk-ack").onchange = () => { $("btn-ack").disabled = !$("chk-ack").checked; };
  $("btn-ack").onclick = () => {
    try { sessionStorage.setItem("wb_ack", "1"); } catch { /* */ }
    $("modal-ack").hidden = true;
    Protocol.add("hinweis_bestaetigt", { text: "Modellgrenzen-Dialog bestätigt", version: P.version });
    refreshProtocol();
  };

  setDisplay(S.display, false);
  drawPoly(); renderWx(); refreshProtocol(); loadVehicles(false); renderWater(); renderManualList(); updateHeader();
  loadGrenzen().then(() => updateTeilStatus());
  initDem();
  S.demPromise.then(syncTwControls);
  // Ausdehnung des Geländemodells an die Suche geben (Warnung bei Koordinaten außerhalb des DGM)
  S.demPromise.then(() => { if (S.dem) Search.configure({ demBbox: [S.dem.meta.south, S.dem.meta.west, S.dem.meta.north, S.dem.meta.east] }); });
  if (store.get("wb_shade", false)) S.demPromise.then(() => setShade(true));

  // Vorschau-Modus (Artifact): externe Dienste sind dort blockiert -> Demo mit Beispieldaten
  function startDemo() {
    if (!ARTIFACT) return;
    $("sec-flaeche").insertAdjacentHTML("beforeend", msg("warn", "<b>Vorschau-Seite:</b> Kartenkacheln, Open-Meteo und Overpass sind hier technisch gesperrt. Gezeigt wird eine fiktive Demo-Fläche mit Beispielwetter und einheitlichem Brennstoff. Eigene Fläche zeichnen ist möglich."));
    if (S.poly) return;
    const pr = Grid.makeProjection(CENTER[0], CENTER[1]);
    S.poly = [[-180, -120], [160, -150], [220, 90], [-120, 140]].map(([x, y]) => pr.toLatLng(x, y));
    savePoly("Demo-Fläche (fiktiv) für die Vorschau gesetzt");
    if (!S.wx || S.wx.kind !== "sample") $("btn-wx-sample").click();
    setTimeout(() => $("btn-run").click(), 200);
  }
  if (acked) startDemo(); else $("btn-ack").addEventListener("click", startDemo);
  setTimeout(() => map.invalidateSize(), 100);

  // ---------------------------------------------------------------- Testhook (nur für automatisierte Tests)
  window.__wb = {
    // Testhook: setzt eine FREIE Fläche (keine erzeugte Kreisfläche, 0.9.2 C2 – sonst stünde auf
    // einem von Hand gesetzten Vieleck ein Mittelpunktgriff).
    setPolygon(pts) { S.poly = pts; S.polyCircle = null; savePoly("Brandfläche per Testhook gesetzt"); map.fitBounds(L.latLngBounds(pts).pad(6)); },
    setIgnitionPoint(lat, lon, r) { if (r) $("sel-radius").value = String(r); return setIgnitionPoint(lat, lon); },
    polyCircle() { return S.polyCircle; },
    useSampleWeather() { $("btn-wx-sample").click(); },
    injectOsm(json, label) { const b = domainBounds(); setOsm(json, b, label || "Testdaten (synthetisch)"); },
    domainBounds,
    run() { return $("btn-run").onclick(); },
    demReady() { return S.demPromise; },
    setShade,
    setDisplay,
    setTerrain(o) { Object.assign(S.tw, o); store.set("wb_tw", S.tw); syncTwControls(); },
    setTwLayer(on, hour) { S.twLayer = !!on; if (hour !== undefined) S.twHour = hour; syncTwControls(); renderTwind(); },
    setStationCoords(m, status) { for (const s of S.stations) if (m[s.id]) { s.lat = m[s.id][0]; s.lon = m[s.id][1]; s.koordinate_status = status || "Testkoordinate (synthetisch)"; } saveVehicles(); renderStations(); renderVehicles(); },
    setTeil(m) { $("sel-teil").value = m; $("sel-teil").onchange(); },
    grenzenReady() { return S.grenzen; },
    setVehicles(data) { applyVehicleData(data, "Testdaten (synthetisch)"); saveVehicles(); },
    search: searchUI,
    water() { return waterUI; },
    waterInput,
    waterTab(on) { onWaterTab(on !== false); },
    safearea() { return S.sa; },
    /** Hover-Fenster der Karte (0.9.3 Punkt A) – für die Prüfung von Lage und Stapelfolge. */
    hover() { return hover; },
    wind() { return S.windCtl; },
    windOverride() { return S.windOv; },
    setWindOverride(ov) { S.windOv = ov || Windrose.emptyOverride(); if (S.windCtl) S.windCtl.set(S.windOv); renderWx(); },
    recalc() { return recalc; },
    manual() { return S.manual; },
    scheduleDialog(ov, apply) { windScheduleDialog(ov || S.windOv, apply || ((e) => { S.windOv = Windrose.setSchedule(S.windOv, e); renderWx(); })); },
    showScenario,
    safeareaUi: saUi,
    fuelhistory() { return S.fh; },
    fuelhistoryUi() { return fhUi; },
    fhOptions(o) { if (o) { setFhOpt({ ...S.fhOpt, ...o }); if (fhUi) { fhUi.setState(S.fh); } } return S.fhOpt; },
    loadFuelHistory(force) { return ladeVorgeschichte(!!force); },
    /** Synthetische Vorgeschichte einspielen (nur Test; Open-Meteo ist im Test gesperrt). */
    injectFuelHistory(hist, label) {
      if (!FP) return null;
      S.fh = FuelHistory.compute({
        hist: { ...hist, source: label || "Testdaten (synthetisch, kein echtes Wetter)", fetchedAt: hist.fetchedAt || Date.now() },
        FP, enabled: S.fhOpt.enabled, pastDays: S.fhOpt.pastDays, legacy: legacyMoisture(null),
      });
      if (fhUi) fhUi.setState(S.fh);
      renderFhHint(); protokollTrockenheit();
      return S.fh;
    },
    clearFuelHistory() { S.fh = null; if (fhUi) fhUi.setState(null); renderFhHint(); },
    droughtInput(hours) { return droughtForHours(hours || (S.run ? S.run.hours : []), []); },
    rpLayer,
    setRpLayer(on) { if (on) map.addLayer(rpLayer); else map.removeLayer(rpLayer); },
    /** Ortsnamen-Ebene (0.9.1): Ein-/Ausschalten und Messwerte (sichtbar/entfallen je Zoomstufe). */
    ortLayer: () => ortLayer,
    setOrtLayer(on) { if (!ortLayer) return; if (on) map.addLayer(ortLayer); else map.removeLayer(ortLayer); },
    setBase(name) { const l = baseLayers[name]; if (!l) return false; for (const [n, x] of Object.entries(baseLayers)) if (n !== name && map.hasLayer(x)) map.removeLayer(x); if (!map.hasLayer(l)) map.addLayer(l); map.fire("baselayerchange", { name, layer: l }); return true; },
    /** Klappzustand der Werkzeugleiste (0.9.1, Punkt P). */
    tools: { isOpen: () => toolsOpen, setOpen: setToolsOpen },
    /** Messwerte der Beschriftungsentzerrung (0.9.1, Punkt L): wie viele Label, wie viele entfallen. */
    declutter: () => ({ ...declutterStats }),
    /** Fahrzeugmarker verschieben (wie Drag & Drop auf der Karte) – für die Prüfung „Ansicht bleibt stehen“. */
    moveVehicle(v, lat, lon) { return moveVehicle(v, lat, lon); },
    /**
     * Kachelfehler-Zähler prüfen und echte Kachel-Ereignisse auf den sichtbaren Kachelebenen
     * auslösen (Fehlerbehebung C in 0.9.1). Es werden dieselben Leaflet-Ereignisse gefeuert, die
     * ein fehlgeschlagener bzw. erfolgreicher Kachelabruf feuert – kein eigener Testpfad im Code.
     */
    tiles: {
      count: () => S.tileErrors,
      layers: () => tileLayersOnMap().length,
      recount: () => recountTiles(),
      fireError(n) { const ls = tileLayersOnMap(); for (let q = 0; q < (n || 1); q++) for (const l of ls) l.fire("tileerror", {}); return ls.length; },
      fireLoad() { const ls = tileLayersOnMap(); for (const l of ls) l.fire("tileload", {}); return ls.length; },
    },
    renderWater,
    map,
    state: S,
  };
})();
