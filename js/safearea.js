/*
 * Safe Areas (Rückzugsflächen) und Fluchtwege – Berechnungskern, ohne DOM.
 *
 * Zweck: Zu jeder Lage dauerhaft Rückzugsflächen einplanen, je eingesetztem Fahrzeug einen
 * Fluchtweg dorthin mit geschätzter Zeit angeben und warnen, wenn die Fluchtzeit plus
 * Sicherheitspuffer größer ist als die Zeit, bis die „möglich“-Front den Standort erreichen kann.
 * Seit 0.9.12 wird auch der Weg selbst geprüft: Jede Zelle muss mit Puffer passiert sein, bevor das
 * Feuer sie oder eine Nachbarzelle erreicht (closeTimes, latestField, openPath). Sonst Umweg oder „kritisch“.
 *
 * SICHERHEITSABSTAND (Stand 0.9.1): Der Soll-Radius wird mit dem 6-FACHEN der Flammenlänge
 * bemessen – FESTLEGUNG DES AUFTRAGGEBERS (Feuerwehr Neunkirchen-Seelscheid) VOM 29.11.2026,
 * gestützt auf Page & Butler (2017). Die bis 0.9.0 verwendete Vierfach-Regel (Butler & Cohen 1998)
 * gilt nach dieser Arbeit als zu klein. Der Faktor steht ausschließlich in js/params.js
 * (PARAMS.safearea.ssdFlameFactor); dieses Modul liest ihn von dort.
 * ES GIBT WEITERHIN KEINE BELEGTE DEUTSCHE VORGABE MIT ZAHLEN.
 *
 * FACHLICHE GRUNDLAGE (Belege siehe ASSUMPTIONS.md; alles andere ist ausdrücklich Annahme):
 *  - Butler & Cohen (1998), Int. J. Wildland Fire 7(2):73–77 (doi:10.1071/WF9980073):
 *    Strahlungsmodell, Grenzwert 7,0 kW/m² (Verbrennung 2. Grades an unbedeckter Haut in < 90 s);
 *    Faustregel Radius der Sicherheitsfläche >= 4 x maximale Flammenhöhe (SEIT 0.9.1 NICHT MEHR
 *    MASSGEBLICH, siehe oben); die meisten Flächen müssen breiter als 20 m sein (daraus minSsdM,
 *    weiter gültig). Gilt für EBENES Gelände ohne Wind.
 *  - Butler (2014), Int. J. Wildland Fire 23(3):295–308 (doi:10.1071/WF13021): Überblick,
 *    Forschungsbedarf; daraus abgeleitete, vom Autor selbst als VORLÄUFIG bezeichnete Regel
 *    SSD = 8 * Δ * H_Vegetation mit einem Hang-/Wind-Faktor Δ aus einer Tabelle (Δ zwischen 1 und
 *    10; Butler hält 1 bis 5 für wahrscheinlicher). Die Tabelle selbst lag hier NICHT vor.
 *  - Page & Butler (2017), Int. J. Wildland Fire 26:655–667 (doi:10.1071/WF16213): empirisch aus
 *    Entrapments; ohne Feuerschutzzelt und bei Hang < 25 % rund 20–50 m bei Flammen unter 10 m,
 *    darüber das 1- bis 4-fache der Flammenhöhe (Timber/Brush/Grass). Die Arbeit hält die
 *    Vierfach-Regel für ZU KLEIN; sie ist die Grundlage der Festlegung 6 x Flammenlänge.
 *  - Byram (1959), metrische Form nach Alexander (1982): Flammenlänge L[m] = 0,0775 * I[kW/m]^0,46.
 *  - Tobler (1993) Hiking Function: v = 6 * exp(-3,5 * |s + 0,05|) km/h, abseits der Wege * 3/5.
 *  - LACES (Lookout, Anchor point, Communication, Escape route, Safety zone) ist in Deutschland
 *    die eingeführte Sicherheitsregel (ersetzte „FRAU“). Sicherheitsbereich: bekanntgeben, frei von
 *    Brandlast, keine Gefährdungen, Sammelplatz beim Rückzug. Eine ZAHLENMÄSSIGE Mindestgröße ist
 *    in den eingesehenen deutschen Regelwerken NICHT genannt (zu prüfen).
 *
 * WICHTIG: Dieses Modul erfindet keine Flächen. Ohne Landnutzungsdaten (OSM) werden nur Flächen
 * gemeldet, die sich aus den Eingaben der Einsatzleitung selbst ergeben (bereits abgebrannte
 * Fläche), zusammen mit einem deutlichen Hinweis.
 */
(function (root) {
  const G = root.Grid;
  const FTMIN_PER_KMH = 54.6807; // 1 km/h = 54,6807 ft/min (wie js/model.js)
  const M_PER_FT = 0.3048;
  const BTU_FT_S_TO_KW_M = 3.46414; // 1 Btu/(ft·s) = 3,46414 kW/m

  // ------------------------------------------------------------------ Parameter (Vorschlag für PARAMS.safearea)
  const DEFAULTS = {
    // --- Flammenlänge aus dem Rothermel-Kern (js/model.js) ---
    // Abbrandzeit der Flammenfront t_res = residenceTimeConst / sigma (min), sigma = charakteristische
    // Oberfläche/Volumen in 1/ft. Üblicherweise Anderson (1969) zugeschrieben – PRIMÄRQUELLE NICHT
    // GEPRÜFT (Host gesperrt), deshalb „zu prüfen“.
    residenceTimeConst: 384,
    byramA: 0.0775, byramB: 0.46, // Byram (1959), metrisch nach Alexander (1982)

    // --- Sicherheitsabstand (Safe Separation Distance) ---
    // ssdFlameFactor steht hier ABSICHTLICH NICHT: einzige maßgebliche Stelle ist
    // PARAMS.safearea.ssdFlameFactor in js/params.js (Festlegung Auftraggeber 29.11.2026: 6 x
    // Flammenlänge). DEFAULTS.ssdFlameFactor liest den Wert unten über einen Getter von dort.
    minSsdM: 10,        // Butler & Cohen (1998): Flächen müssen breiter als 20 m sein -> Radius 10 m
    // Hang-/Windzuschlag Δ. ANNAHME: Δ = Δ_Hang * Δ_Wind, linear interpoliert über zwei Stützstellen
    // aus der USFS-Zusammenfassung zu Butlers Regel (20 % Hang + 10 mph Wind -> Δ = 4; über 40 % Hang
    // 6- bis 10-fach). Die Originaltabelle lag nicht vor (siehe ASSUMPTIONS.md).
    deltaSlopePerTan: 7.5,   // Δ_Hang = 1 + 7,5 * Steigung(tan)
    deltaWindPerRef: 0.6,    // Δ_Wind = 1 + 0,6 * (Wind / windRefKmh)
    windRefKmh: 16.09344,    // 10 mph
    deltaMax: 10,            // NWCG: Δ zwischen 1 und 10
    // Zuschlag für Personal und Fahrzeuge auf dem Radius (USFS-Zusammenfassung 2019:
    // 10 ft je 20 Einsatzkräfte, 5 ft je Fahrzeug)
    addPer20PersonsM: 3.048,
    addPerVehicleM: 1.524,
    defaultPersons: 9,       // ANNAHME: Gruppe (1/8) je Fahrzeug
    defaultVehicles: 1,
    conditionalFactor: 0.7,  // ANNAHME: ab 70 % des Soll-Radius „bedingt geeignet“

    // --- Kandidatensuche ---
    minAreaCells: 4,         // ANNAHME: kleiner als 4 Zellen (2500 m²) gar nicht erst prüfen
    maxAreas: 12,            // ANNAHME: Anzeigegrenze
    maxAreaDistM: 3000,      // ANNAHME: nur Flächen bis 3 km um den Brandschwerpunkt vorschlagen
    blackAfterMin: 30,       // ANNAHME: abgebrannte Fläche erst nach 30 min Abkühlung als Rückzugsfläche
    edgeShareMin: 0.05,      // ANNAHME: Randbrennstoffklasse zählt ab 5 % des Umfangs

    // --- Fluchtwege ---
    roadKmh: 40,             // ANNAHME (kein Beleg): Löschfahrzeug auf befestigter Straße im Einsatz
    trackKmh: 20,            // ANNAHME (kein Beleg): Löschfahrzeug auf Wirtschafts-/Waldweg
    slopeSlowK: 4,           // ANNAHME: v = v0 / (1 + k * Steigung bergauf)
    footOffPath: 0.6,        // Tobler (1993): abseits der Wege Faktor 3/5
    reactionMin: 2,          // ANNAHME: Erkennen, Rückzugsbefehl, Aufsitzen
    maxRouteMin: 60,         // ANNAHME: längere Fluchtwege nicht mehr sinnvoll
    routeHoldMin: 120,       // ANNAHME (0.9.12): so lange nach der Einsatzbereitschaft soll der Weg offen bleiben, sonst Umweg suchen

    // --- Warnung ---
    bufferMin: 15,           // ANNAHME: Sicherheitspuffer auf die Fluchtzeit
    warnReserveMin: 10,      // ANNAHME: unter 10 min Reserve = „knapp“
  };

  /**
   * Faktor für den Sicherheitsabstand: ausschließlich aus PARAMS.safearea.ssdFlameFactor
   * (js/params.js). Dieses Modul hält die Zahl NICHT selbst, damit es genau eine maßgebliche
   * Stelle gibt. js/params.js wird im Loader (index.html) und in den Tests vor js/safearea.js
   * geladen; fehlt der Wert, bricht params() mit einer deutlichen Meldung ab, statt still mit
   * einem zweiten, womöglich veralteten Wert zu rechnen.
   */
  Object.defineProperty(DEFAULTS, "ssdFlameFactor", {
    enumerable: true,
    get() {
      const s = root.PARAMS && root.PARAMS.safearea;
      return s ? s.ssdFlameFactor : undefined;
    },
  });

  /** Kandidatentypen: Brandlast auf der Fläche entscheidet über die erreichbare Höchstbewertung. */
  const TYPES = {
    gewaesser:  { label: "Gewässer",            brandlast: false, befahrbar: false, osm: "natural=water / landuse=reservoir|basin" },
    abgebrannt: { label: "Abgebrannte Fläche",  brandlast: false, befahrbar: true,  osm: "aus der Lage (Brandfläche)" },
    steinbruch: { label: "Steinbruch / Abbau",  brandlast: false, befahrbar: true,  osm: "landuse=quarry" },
    parkplatz:  { label: "Parkplatz",           brandlast: false, befahrbar: true,  osm: "amenity=parking" },
    sportplatz: { label: "Sportfläche",         brandlast: false, befahrbar: true,  osm: "leisure=pitch|track|sports_centre" },
    hoffläche:  { label: "Hof-/Betriebsfläche", brandlast: false, befahrbar: true,  osm: "landuse=farmyard" },
    acker:      { label: "Acker",               brandlast: true,  befahrbar: true,  osm: "landuse=farmland" },
    gruenland:  { label: "Grünland / Wiese",    brandlast: true,  befahrbar: true,  osm: "landuse=meadow|grass / natural=grassland" },
  };

  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const r1 = (v) => Math.round(v * 10) / 10;
  function fmtMin(m) {
    if (!isFinite(m)) return "nicht im Prognosehorizont";
    const r = Math.round(m), h = Math.floor(r / 60), mm = r % 60; // erst runden: sonst „2 h 60 min“
    return h > 0 ? `${h} h ${String(mm).padStart(2, "0")} min` : `${mm} min`;
  }
  const de = (v, d = 1) => Number(v).toFixed(d).replace(".", ",");

  function params(P) {
    const s = Object.assign({}, DEFAULTS, (P && P.safearea) || {});
    if (!Number.isFinite(s.ssdFlameFactor)) {
      throw new Error("js/safearea.js: PARAMS.safearea.ssdFlameFactor fehlt. js/params.js muss vor js/safearea.js geladen sein (einzige maßgebliche Stelle für den Faktor).");
    }
    return s;
  }

  // ------------------------------------------------------------------ Flammenlänge
  /**
   * Charakteristische Oberfläche/Volumen sigma (1/ft) aus dem Rückgabewert von FireModel.rothermel().
   * rothermel() liefert B = 0,02526 * sigma^0,54 (Rothermel 1972); die Umkehrung ist exakt und
   * erspart eine zweite Implementierung der Flächenanteilsgewichtung.
   */
  function sigmaFromRothermel(r) {
    if (!r || !(r.B > 0)) return 0;
    return Math.pow(r.B / 0.02526, 1 / 0.54);
  }

  /**
   * Byram-Flammenlänge aus einem Rothermel-Ergebnis.
   * I = (IR * t_res) * R / 60  [Btu/(ft·s)],  L = a * (I * 3,46414)^b  [m]
   * @returns {sigma, tResMin, hpaBtuFt2, intensityKwM, flameM}
   */
  function flameFromRothermel(r, sp) {
    // sp darf PARAMS (mit .safearea) oder bereits der flache Parametersatz sein
    const cfg = sp && sp.residenceTimeConst !== undefined ? sp : params(sp);
    const sigma = sigmaFromRothermel(r);
    if (!(sigma > 0) || !(r.IR > 0) || !(r.R > 0)) {
      return { sigma, tResMin: 0, hpaBtuFt2: 0, intensityKwM: 0, flameM: 0 };
    }
    const tResMin = cfg.residenceTimeConst / sigma;
    const hpa = r.IR * tResMin;                       // Btu/ft²
    const iBtu = (hpa * r.R) / 60;                    // Btu/(ft·s), R in ft/min
    const iKw = iBtu * BTU_FT_S_TO_KW_M;              // kW/m
    const flameM = cfg.byramA * Math.pow(iKw, cfg.byramB);
    return { sigma, tResMin, hpaBtuFt2: hpa, intensityKwM: iKw, flameM };
  }

  /**
   * Flammenlänge einer Brennstoffklasse über alle Wetterstunden (ungünstigste Stunde).
   * Hang bleibt 0: der Hang geht über den Zuschlag Δ in den Sicherheitsabstand ein (sonst doppelt).
   * @returns {flameM, windKmh, hour, intensityKwM, rosMMin} oder null (nicht brennbar)
   */
  function flameForClass(classKey, weatherHours, P) {
    const FM = root.FireModel;
    const cls = P.fuelClasses[classKey];
    if (!FM || !cls || !cls.model) return null;
    const fm = P.fuelModels[cls.model];
    const waf = P.waf[cls.waf] ?? 0.4;
    let best = null;
    for (let h = 0; h < weatherHours.length; h++) {
      const w = weatherHours[h];
      const dm = FM.deadMoisture(w, P.moisture);
      const M = {
        d1: Math.max(1, dm.d1) / 100, d10: Math.max(1, dm.d10) / 100, d100: Math.max(1, dm.d100) / 100,
        lh: P.moisture.liveHerb / 100, lw: P.moisture.liveWoody / 100,
      };
      const r = FM.rothermel(fm, M, w.windKmh * waf * FTMIN_PER_KMH, 0, P.tonPerAcreToLbFt2, FM.windLimitOf ? FM.windLimitOf(P) : "keine");
      const f = flameFromRothermel(r, params(P));
      if (!best || f.flameM > best.flameM) {
        best = { flameM: f.flameM, windKmh: w.windKmh, hour: h, intensityKwM: f.intensityKwM, rosMMin: r.R * M_PER_FT };
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ Sicherheitsabstand
  /** Hang-/Windfaktor Δ (ANNAHME, Stützstellen siehe ASSUMPTIONS.md). */
  function deltaFactor(slopeTan, windKmh, sp) {
    const s = params(sp);
    const up = Math.max(0, Number.isFinite(slopeTan) ? slopeTan : 0);
    const u = Math.max(0, Number.isFinite(windKmh) ? windKmh : 0);
    const dSlope = 1 + s.deltaSlopePerTan * up;
    const dWind = 1 + s.deltaWindPerRef * (u / s.windRefKmh);
    return { deltaSlope: dSlope, deltaWind: dWind, delta: clamp(dSlope * dWind, 1, s.deltaMax) };
  }

  /**
   * Erforderlicher Radius der Rückzugsfläche.
   * SSD = max(minSsdM, ssdFlameFactor * Flammenlänge * Δ), dazu Zuschlag für Personal und Fahrzeuge.
   * ssdFlameFactor = 6 (Festlegung Auftraggeber 29.11.2026, einzige Stelle: js/params.js).
   */
  function requiredRadius(flameM, slopeTan, windKmh, opt = {}, sp) {
    const s = params(sp);
    const d = deltaFactor(slopeTan, windKmh, sp);
    const base = s.ssdFlameFactor * Math.max(0, flameM) * d.delta;
    const ssdM = Math.max(s.minSsdM, base);
    const persons = opt.persons ?? s.defaultPersons;
    const vehicles = opt.vehicles ?? s.defaultVehicles;
    const addM = s.addPer20PersonsM * (persons / 20) + s.addPerVehicleM * vehicles;
    return {
      ...d, flameM, ssdM, addM, radiusM: ssdM + addM, persons, vehicles,
      limitedByMin: base < s.minSsdM,
    };
  }

  // ------------------------------------------------------------------ Hilfsfunktionen Raster
  /** Steigung (tan) zwischen zwei Zellen, positiv = von a nach b bergauf. NaN-sicher. */
  function slopeBetween(grid, a, b) {
    if (!grid.elev) return 0;
    const za = grid.elev[a], zb = grid.elev[b];
    if (!Number.isFinite(za) || !Number.isFinite(zb)) return 0;
    const ai = a % grid.nx, aj = (a - ai) / grid.nx;
    const bi = b % grid.nx, bj = (b - bi) / grid.nx;
    const len = Math.hypot(bi - ai, bj - aj) * grid.cell;
    return len > 0 ? (zb - za) / len : 0;
  }

  /** Zusammenhangskomponenten (4er-Nachbarschaft) über eine Zellklassifizierung code[i] (0 = keine). */
  function components(grid, code, minCells) {
    const n = grid.nx * grid.ny, seen = new Uint8Array(n), out = [];
    const stack = new Int32Array(n);
    for (let start = 0; start < n; start++) {
      if (seen[start] || !code[start]) continue;
      const c = code[start];
      let sp = 0; stack[sp++] = start; seen[start] = 1;
      const cells = [];
      while (sp > 0) {
        const k = stack[--sp];
        cells.push(k);
        const i = k % grid.nx, j = (k - i) / grid.nx;
        if (i > 0 && !seen[k - 1] && code[k - 1] === c) { seen[k - 1] = 1; stack[sp++] = k - 1; }
        if (i < grid.nx - 1 && !seen[k + 1] && code[k + 1] === c) { seen[k + 1] = 1; stack[sp++] = k + 1; }
        if (j > 0 && !seen[k - grid.nx] && code[k - grid.nx] === c) { seen[k - grid.nx] = 1; stack[sp++] = k - grid.nx; }
        if (j < grid.ny - 1 && !seen[k + grid.nx] && code[k + grid.nx] === c) { seen[k + grid.nx] = 1; stack[sp++] = k + grid.nx; }
      }
      if (cells.length >= minCells) out.push({ code: c, cells: Int32Array.from(cells.sort((a, b) => a - b)) });
    }
    return out;
  }

  /**
   * Abstand jeder Zelle der Menge zum Flächenrand (Chamfer-Distanz) im Umgriff der Fläche.
   * @returns {d, i0, j0, w, h, radiusM, centerIdx, freeAt(k)}
   */
  function distanceInside(grid, cells) {
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const k of cells) {
      const i = k % grid.nx, j = (k - i) / grid.nx;
      if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
    }
    i0 = Math.max(0, i0 - 1); j0 = Math.max(0, j0 - 1);
    i1 = Math.min(grid.nx - 1, i1 + 1); j1 = Math.min(grid.ny - 1, j1 + 1);
    const w = i1 - i0 + 1, h = j1 - j0 + 1;
    const INF = 1e9, a = grid.cell, b = grid.cell * Math.SQRT2;
    const d = new Float32Array(w * h).fill(0);
    const inSet = new Uint8Array(w * h);
    for (const k of cells) {
      const i = k % grid.nx, j = (k - i) / grid.nx;
      inSet[(j - j0) * w + (i - i0)] = 1;
    }
    for (let q = 0; q < d.length; q++) d[q] = inSet[q] ? INF : 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i; let v = d[k];
      if (i > 0) v = Math.min(v, d[k - 1] + a);
      if (j > 0) {
        v = Math.min(v, d[k - w] + a);
        if (i > 0) v = Math.min(v, d[k - w - 1] + b);
        if (i < w - 1) v = Math.min(v, d[k - w + 1] + b);
      }
      d[k] = v;
    }
    let bestV = -1, bestIdx = cells[0];
    for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i; let v = d[k];
      if (i < w - 1) v = Math.min(v, d[k + 1] + a);
      if (j < h - 1) {
        v = Math.min(v, d[k + w] + a);
        if (i < w - 1) v = Math.min(v, d[k + w + 1] + b);
        if (i > 0) v = Math.min(v, d[k + w - 1] + b);
      }
      d[k] = v;
      if (inSet[k] && v > bestV) { bestV = v; bestIdx = (j + j0) * grid.nx + (i + i0); }
    }
    // Chamfer-Distanz misst bis zum Mittelpunkt der nächsten Außenzelle; der freie Radius ab
    // Zellmitte ist um eine halbe Zellbreite kleiner (konservativ).
    const half = grid.cell / 2;
    const freeAt = (k) => {
      const i = k % grid.nx, j = (k - i) / grid.nx;
      if (i < i0 || j < j0 || i > i1 || j > j1) return 0;
      return Math.max(0, d[(j - j0) * w + (i - i0)] - half);
    };
    return { d, i0, j0, w, h, freeAt, radiusM: Math.max(0, bestV - half), centerIdx: bestIdx };
  }

  /** Größter einbeschriebener Kreis (Kurzform von distanceInside). */
  function inscribedCircle(grid, cells) {
    const r = distanceInside(grid, cells);
    return { radiusM: r.radiusM, centerIdx: r.centerIdx };
  }

  /** Außenanlieger (4er) einer Zellmenge mit Anteil je Brennstoffklasse. */
  function edgeClasses(grid, cells, classList) {
    const set = new Set(cells);
    const count = new Map();
    let total = 0;
    for (const k of cells) {
      const i = k % grid.nx, j = (k - i) / grid.nx;
      const nb = [];
      if (i > 0) nb.push(k - 1);
      if (i < grid.nx - 1) nb.push(k + 1);
      if (j > 0) nb.push(k - grid.nx);
      if (j < grid.ny - 1) nb.push(k + grid.nx);
      for (const q of nb) {
        if (set.has(q)) continue;
        const c = classList[grid.fuel[q]];
        count.set(c, (count.get(c) || 0) + 1);
        total++;
      }
    }
    const out = [...count.entries()].map(([cls, n]) => ({ cls, n, share: total ? n / total : 0 }));
    out.sort((a, b) => b.n - a.n || (a.cls < b.cls ? -1 : 1));
    return { list: out, total };
  }

  /**
   * Steigung (tan) von der Brandseite zur Fläche: > 0 = Fläche liegt OBERHALB des Brandes
   * (das Feuer läuft bergauf auf die Fläche zu, deshalb gefährlicher).
   * @param anchorIdx Bezugszelle der Fläche (Mittelpunkt des einbeschriebenen Kreises)
   */
  function slopeToFire(grid, anchorIdx, fireXY) {
    if (!grid.elev) return { tan: 0, known: false };
    const cz = grid.elev[anchorIdx];
    if (!Number.isFinite(cz)) return { tan: 0, known: false };
    const [cx, cy] = G.cellCenter(grid, anchorIdx);
    const dx = fireXY[0] - cx, dy = fireXY[1] - cy;
    const dist = Math.hypot(dx, dy);
    if (!(dist > grid.cell)) return { tan: 0, known: false };
    // Höhe auf halbem Weg zum Brand als Bezug (robuster als nur der Brandschwerpunkt)
    const mk = G.cellOf(grid, cx + dx * 0.5, cy + dy * 0.5);
    const zf = mk >= 0 && Number.isFinite(grid.elev[mk]) ? grid.elev[mk] : NaN;
    if (!Number.isFinite(zf)) return { tan: 0, known: false };
    return { tan: (cz - zf) / (dist * 0.5), known: true, deltaZ: cz - zf, distM: dist * 0.5 };
  }

  // ------------------------------------------------------------------ Kandidatensuche und Bewertung
  /**
   * Findet und bewertet Rückzugsflächen.
   * @param inp {grid, result, osm, ignition, weatherHours, P, state?, extra?}
   *   osm: Ergebnis von Osm.applyOsm (oder null). extra: optionales Uint8Array mit Zusatztypen
   *        (siehe SafeArea.rasterExtra) für Parkplätze/Steinbrüche/Sportflächen/Hofflächen.
   */
  function findAreas(inp) {
    const { grid, result, P } = inp;
    const s = params(P);
    const classList = grid.classList;
    const notes = [];
    const n = grid.nx * grid.ny;
    const osm = inp.osm || null;
    const ignition = inp.ignition || [];
    const weatherHours = inp.weatherHours || [];
    const dismissed = new Set(inp.state && inp.state.dismissed ? inp.state.dismissed : []);

    // 1) Zellklassifizierung -> Kandidatencode
    const TYPE_KEYS = Object.keys(TYPES);
    const codeOf = (t) => TYPE_KEYS.indexOf(t) + 1;
    const code = new Uint8Array(n);
    const extra = inp.extra || (osm && osm.safeAreaExtra) || null;
    if (osm) {
      for (let i = 0; i < n; i++) {
        const c = classList[grid.fuel[i]];
        if (c === "wasser") code[i] = codeOf("gewaesser");
        else if (c === "acker") code[i] = codeOf("acker");
        else if (c === "gruenland") code[i] = codeOf("gruenland");
      }
    }
    if (extra) {
      // extra[i] = 1..4 für steinbruch/parkplatz/sportplatz/hoffläche (hat Vorrang: keine Brandlast)
      const map = { 1: "steinbruch", 2: "parkplatz", 3: "sportplatz", 4: "hoffläche" };
      for (let i = 0; i < n; i++) if (extra[i] && map[extra[i]]) code[i] = codeOf(map[extra[i]]);
    }
    // Zellen mit Brandlast (Acker/Grünland), die die „möglich“-Zone im Prognosehorizont erreicht,
    // sind KEINE Rückzugsfläche: über sie läuft das Feuer hinweg.
    const tPmask = result && result.tPossible ? result.tPossible : null;
    const tMaxH = result && result.horizons ? Math.max(...result.horizons) * 60 : Infinity;
    if (tPmask) {
      const fuelCodes = new Set(TYPE_KEYS.filter((t) => TYPES[t].brandlast).map(codeOf));
      for (let i = 0; i < n; i++) if (code[i] && fuelCodes.has(code[i]) && tPmask[i] <= tMaxH) code[i] = 0;
    }
    // bereits abgebrannte Fläche: die von der Einsatzleitung gezeichnete Brandfläche (Ankunftszeit
    // liegt in der Vergangenheit). ANNAHME: erst nach blackAfterMin als Rückzugsfläche brauchbar.
    const blackCode = codeOf("abgebrannt");
    for (const i of ignition) code[i] = blackCode;

    if (!osm) {
      notes.push("Keine OSM-Daten geladen: Landnutzung (Acker, Wiese, Parkplatz, Steinbruch, Gewässer, Sportfläche) ist unbekannt. " +
        "Es werden KEINE Flächen erfunden. Vorgeschlagen wird nur, was sich aus Ihren eigenen Eingaben ergibt (bereits abgebrannte Fläche). " +
        "Rückzugsflächen bitte vor Ort erkunden und über LACES festlegen.");
    }
    if (osm && !extra) {
      notes.push("Parkplätze, Steinbrüche, Sportflächen und Hofflächen sind in der Overpass-Abfrage der App (js/osm.js) nicht enthalten und fehlen deshalb als Kandidaten. " +
        "Erweiterung der Abfrage siehe INTEGRATION.md.");
    }

    // 2) Komponenten
    const comps = components(grid, code, s.minAreaCells);

    // 3) Brandbezug
    const tP = result && result.tPossible ? result.tPossible : null;
    const earliest = result && result.earliest ? result.earliest : null;
    let fx = 0, fy = 0;
    for (const i of ignition) { const [x, y] = G.cellCenter(grid, i); fx += x; fy += y; }
    if (ignition.length) { fx /= ignition.length; fy /= ignition.length; }
    const fireXY = [fx, fy];

    // Flammenlänge je Brennstoffklasse (Cache)
    const flameCache = new Map();
    const flameOf = (cls) => {
      if (!flameCache.has(cls)) flameCache.set(cls, weatherHours.length ? flameForClass(cls, weatherHours, P) : null);
      return flameCache.get(cls);
    };
    const maxWind = weatherHours.reduce((m, w) => Math.max(m, w.windKmh || 0), 0);

    const areas = [];
    let skippedFar = 0;
    for (const comp of comps) {
      const type = TYPE_KEYS[comp.code - 1];
      const def = TYPES[type];
      const cells = comp.cells;
      const areaHa = (cells.length * grid.cell * grid.cell) / 1e4;
      const ins = distanceInside(grid, cells);
      const edge = edgeClasses(grid, cells, classList);

      // Abstand zum Brandschwerpunkt: weit entfernte Flächen sind operativ nicht relevant
      let distFire = Infinity;
      for (const k of cells) {
        const [x, y] = G.cellCenter(grid, k);
        const d = Math.hypot(x - fireXY[0], y - fireXY[1]);
        if (d < distFire) distFire = d;
      }
      if (distFire > s.maxAreaDistM) { skippedFar++; continue; }

      // Randbrennstoff: ungünstigste Klasse mit nennenswertem Anteil am Umfang (konservativ).
      // Bei Flächen mit eigener Brandlast (Acker/Grünland) zählt auch die eigene Klasse mit,
      // weil ein nicht abgeerntetes Feld selbst brennt.
      const cand = edge.list.filter((e) => e.share >= s.edgeShareMin).map((e) => e.cls);
      if (def.brandlast) cand.push(type === "acker" ? "acker" : "gruenland");
      let worst = null;
      for (const cls of cand) {
        const f = flameOf(cls);
        if (!f) continue;
        if (!worst || f.flameM > worst.f.flameM) worst = { cls, f };
      }
      const flameM = worst ? worst.f.flameM : 0;
      const sl = slopeToFire(grid, ins.centerIdx, fireXY);
      const req = requiredRadius(flameM, sl.tan, maxWind, {}, P);
      // Kernbereich: Zellen mit ausreichendem Abstand zum Flächenrand (Ziel der Fluchtwege)
      const coreCells = [];
      for (const k of cells) if (ins.freeAt(k) >= req.radiusM) coreCells.push(k);

      // Erreichbarkeit: befahrbare Zelle in oder direkt an der Fläche
      let drv = 0;
      if (osm && osm.drivable) {
        for (const k of cells) {
          const i = k % grid.nx, j = (k - i) / grid.nx;
          for (const q of [k, i > 0 ? k - 1 : -1, i < grid.nx - 1 ? k + 1 : -1, j > 0 ? k - grid.nx : -1, j < grid.ny - 1 ? k + grid.nx : -1]) {
            if (q >= 0 && osm.drivable[q]) drv = Math.max(drv, osm.drivable[q] === 1 ? 2 : 1);
          }
          if (drv === 2) break;
        }
      }

      // Zeitbezug: wann kann die „möglich“-Front die Fläche erreichen
      let arrivalMin = Infinity, earliestMin = Infinity;
      if (tP) for (const k of cells) if (tP[k] < arrivalMin) arrivalMin = tP[k];
      if (earliest) for (const k of cells) if (earliest[k] < earliestMin) earliestMin = earliest[k];

      // Bewertung
      const hinweise = [];
      let status = ins.radiusM >= req.radiusM ? "geeignet"
        : ins.radiusM >= req.radiusM * s.conditionalFactor ? "bedingt" : "ungeeignet";
      let grund;
      const sizeTxt = `freier Radius ca. ${Math.round(ins.radiusM)} m, erforderlich ca. ${Math.round(req.radiusM)} m ` +
        `(${s.ssdFlameFactor} × Flammenlänge ${de(flameM, 1)} m × Hang-/Windfaktor ${de(req.delta, 1)} + ${de(req.addM, 1)} m für Personal/Fahrzeug)`;

      if (status === "ungeeignet") {
        grund = `Zu klein: ${sizeTxt}.`;
      } else if (def.brandlast) {
        // Acker/Grünland tragen selbst Brennstoff -> nie besser als „bedingt geeignet“
        if (status === "geeignet") status = "bedingt";
        grund = `${def.label} ist groß genug (${sizeTxt}), trägt aber selbst Vegetation: nur brauchbar, wenn abgeerntet bzw. kurz und grün – vor Ort prüfen.`;
        hinweise.push("OSM kennt keinen Erntezustand; Brandlast auf der Fläche ist nicht geprüft.");
      } else if (type === "gewaesser") {
        if (status === "geeignet") status = "bedingt";
        grund = `Gewässer ohne Brandlast (${sizeTxt}), aber nicht befahrbar: nur als Rückzugsraum für Personal, Fahrzeuge brauchen eine andere Fläche.`;
      } else if (type === "abgebrannt") {
        grund = status === "geeignet"
          ? `Bereits abgebrannte Fläche ohne verbleibende Brandlast (${sizeTxt}).`
          : `Bereits abgebrannte Fläche, aber knapp bemessen: ${sizeTxt}.`;
        hinweise.push(`ANNAHME: erst ab ${s.blackAfterMin} min nach Durchzug der Front nutzbar; Glutnester, Rauch, Stammbrüche und Rückzündung vor Ort prüfen.`);
        hinweise.push("Als Fluchtziel nur für Standorte, die sie erreichen, ohne die Feuerfront zu queren.");
      } else {
        grund = status === "geeignet"
          ? `${def.label} ohne Brandlast und groß genug (${sizeTxt}).`
          : `${def.label} ohne Brandlast, aber knapp bemessen: ${sizeTxt}.`;
      }
      if (osm && osm.drivable) {
        if (!drv) { hinweise.push("Keine befahrbare Zufahrt in den OSM-Daten: Zufahrt vor Ort prüfen."); if (status === "geeignet") status = "bedingt"; }
        else if (drv === 1) hinweise.push("Zufahrt nur über einen Wirtschafts-/Waldweg (OSM): Befahrbarkeit prüfen.");
      } else {
        hinweise.push("Befahrbarkeit nicht geprüft (keine OSM-Wegedaten).");
      }
      if (isFinite(arrivalMin) && type !== "abgebrannt" && def.brandlast) {
        hinweise.push(`Die „möglich“-Front kann die Fläche selbst ab ${fmtMin(arrivalMin)} erreichen.`);
      }
      if (!sl.known) hinweise.push(grid.elev
          ? "Hangneigung zur Brandseite nicht bestimmbar (Fläche liegt am Brandschwerpunkt): Hangzuschlag = 1,0."
          : "Hangneigung zur Brandseite unbekannt (kein Geländemodell): Hangzuschlag = 1,0.");

      const id = `sa:${type}:${ins.centerIdx}`;
      const [clat, clon] = G.cellLatLng(grid, ins.centerIdx);
      areas.push({
        id, type, typLabel: def.label, cells, cellCount: cells.length, areaHa,
        coreCells: Int32Array.from(coreCells), distFireM: distFire,
        inscribedRM: ins.radiusM, centerIdx: ins.centerIdx, lat: clat, lon: clon,
        edge: edge.list, edgeClass: worst ? worst.cls : null, flameM, flameInfo: worst ? worst.f : null,
        slopeTan: sl.tan, slopeKnown: sl.known, windKmh: maxWind,
        delta: req.delta, deltaSlope: req.deltaSlope, deltaWind: req.deltaWind,
        ssdM: req.ssdM, addM: req.addM, requiredRM: req.radiusM, minSsdLimited: req.limitedByMin,
        drivable: drv, arrivalMin, earliestMin, status, reason: grund, hinweise,
        dismissed: dismissed.has(id),
        source: osm ? "OSM-Landnutzung (nicht verifiziert) + Modellprognose" : "Brandfläche der Einsatzleitung + Modellprognose",
      });
    }

    // Reihenfolge: deterministisch – Status, dann Nähe zum Brand, dann Zellindex
    const rank = { geeignet: 0, bedingt: 1, ungeeignet: 2 };
    areas.sort((a, b) => rank[a.status] - rank[b.status] || a.distFireM - b.distFireM || a.centerIdx - b.centerIdx);
    if (skippedFar) notes.push(`${skippedFar} Fläche(n) weiter als ${s.maxAreaDistM} m vom Brandschwerpunkt nicht berücksichtigt (Annahme).`);
    const kept = areas.slice(0, s.maxAreas);
    if (areas.length > kept.length) notes.push(`${areas.length - kept.length} weitere Flächen nicht angezeigt (Anzeigegrenze ${s.maxAreas}, Annahme).`);
    if (!kept.length) {
      notes.push(osm
        ? "Keine Fläche in den Daten erfüllt die Mindestgröße. Rückzugsfläche vor Ort festlegen (LACES)."
        : "Keine Rückzugsfläche aus den vorhandenen Daten ableitbar.");
    }
    return { areas: kept, notes, allCount: areas.length, maxWind };
  }

  // ------------------------------------------------------------------ Fluchtwege (Dijkstra, rückwärts von den Flächen)
  const OFF8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  /** Binärer Haufen, kleinster Schlüssel zuerst. pop() liefert die Zelle, ihr Schlüssel steht danach in .key. */
  function makeHeap() {
    let hIdx = new Int32Array(1024), hKey = new Float64Array(1024);
    const h = {
      size: 0, key: 0,
      push(i, k) {
        if (h.size === hIdx.length) {
          const a = new Int32Array(h.size * 2), b = new Float64Array(h.size * 2);
          a.set(hIdx); b.set(hKey); hIdx = a; hKey = b;
        }
        let q = h.size++;
        hIdx[q] = i; hKey[q] = k;
        while (q > 0) {
          const p = (q - 1) >> 1;
          if (hKey[p] <= hKey[q]) break;
          const ti = hIdx[p], tk = hKey[p]; hIdx[p] = hIdx[q]; hKey[p] = hKey[q]; hIdx[q] = ti; hKey[q] = tk;
          q = p;
        }
      },
      pop() {
        const top = hIdx[0];
        h.key = hKey[0];
        const size = --h.size;
        if (size > 0) {
          hIdx[0] = hIdx[size]; hKey[0] = hKey[size];
          let q = 0;
          for (;;) {
            const l = 2 * q + 1, r = l + 1;
            let m = q;
            if (l < size && hKey[l] < hKey[m]) m = l;
            if (r < size && hKey[r] < hKey[m]) m = r;
            if (m === q) break;
            const ti = hIdx[m], tkk = hKey[m]; hIdx[m] = hIdx[q]; hKey[m] = hKey[q]; hIdx[q] = ti; hKey[q] = tkk;
            q = m;
          }
        }
        return top;
      },
    };
    return h;
  }

  /**
   * Zeitfeld „schnellster Weg bis zur nächsten geeigneten Fläche“ (min) und Nachfolgerzelle.
   * Rückwärtssuche: beim Entspannen von u nach v wird die Fahrtzeit v -> u angesetzt
   * (Hangwirkung ist richtungsabhängig). Das Feuer spielt hier noch keine Rolle.
   * @param speedAt (i) -> km/h in Zelle i, 0 = nicht passierbar
   * @param speedEdge (v, u, lenM) -> km/h für die Fahrt v -> u
   */
  function timeField(grid, targets, speedAt, speedEdge, maxMin) {
    const n = grid.nx * grid.ny;
    const time = new Float64Array(n).fill(Infinity);
    const next = new Int32Array(n).fill(-1);
    const heap = makeHeap();
    for (const t of targets) { if (time[t] > 0) { time[t] = 0; heap.push(t, 0); } }
    const cell = grid.cell;
    while (heap.size > 0) {
      const u = heap.pop(), k = heap.key;
      if (k > time[u]) continue;
      if (k > maxMin) break;
      const ui = u % grid.nx, uj = (u - ui) / grid.nx;
      for (const [di, dj] of OFF8) {
        const vi = ui + di, vj = uj + dj;
        if (vi < 0 || vj < 0 || vi >= grid.nx || vj >= grid.ny) continue;
        const v = vj * grid.nx + vi;
        if (!(speedAt(v) > 0)) continue;
        const len = Math.hypot(di, dj) * cell;
        const kmh = speedEdge(v, u, len);
        if (!(kmh > 0)) continue;
        const t = k + (len / 1000 / kmh) * 60;
        if (t < time[v] && t <= maxMin) { time[v] = t; next[v] = u; heap.push(v, t); }
      }
    }
    return { time, next };
  }

  /**
   * Sperrzeit je Zelle (0.9.12): früheste „möglich“-Ankunft (min nach Prognosebeginn) in der Zelle selbst
   * oder in einer der acht Nachbarzellen. Die Nachbarn zählen mit, weil befestigte Straßen im Modell nicht
   * brennen: eine Straße durch brennenden Wald hätte sonst nie eine Ankunftszeit und gälte immer als frei.
   * ANNAHME: Feuer in der Nachbarzelle (25 m) sperrt den Weg, und eine gesperrte Zelle bleibt gesperrt.
   */
  function closeTimes(grid, tP) { return G.nearMin(grid, tP); }

  /**
   * Spätester Zeitpunkt je Zelle, zu dem man dort noch losfahren kann, ohne auf dem Weg zur Fläche vom Feuer
   * abgeschnitten zu werden (0.9.12). Rückwärtssuche, spätester Zeitpunkt zuerst:
   * spät(v) = min(until(v), max über Nachbarn u von spät(u) − Fahrzeit v -> u). -Infinity = kein offener Weg.
   * @param until Zeit je Zelle, bis zu der sie passiert sein muss (Sperrzeit minus Puffer; Ziele = Infinity)
   * @param minLate frühere Zeitpunkte sind ohne Nutzen und werden nicht verfolgt
   */
  function latestField(grid, targets, speedAt, speedEdge, until, minLate) {
    const n = grid.nx * grid.ny;
    const late = new Float64Array(n).fill(-Infinity);
    const heap = makeHeap();
    for (const t of targets) { if (late[t] < Infinity) { late[t] = Infinity; heap.push(t, -Infinity); } }
    const cell = grid.cell;
    while (heap.size > 0) {
      const u = heap.pop(), k = -heap.key;
      if (k < late[u]) continue;
      const ui = u % grid.nx, uj = (u - ui) / grid.nx;
      for (const [di, dj] of OFF8) {
        const vi = ui + di, vj = uj + dj;
        if (vi < 0 || vj < 0 || vi >= grid.nx || vj >= grid.ny) continue;
        const v = vj * grid.nx + vi;
        if (!(until[v] > late[v]) || !(speedAt(v) > 0)) continue;
        const len = Math.hypot(di, dj) * cell;
        const kmh = speedEdge(v, u, len);
        if (!(kmh > 0)) continue;
        const t = Math.min(until[v], k - (len / 1000 / kmh) * 60);
        if (t > late[v] && t > minLate) { late[v] = t; heap.push(v, -t); }
      }
    }
    return late;
  }

  /**
   * Schnellster Weg von `from` zu einer Fläche, der bei Abfahrt zur Zeit t0 nirgends vom Feuer abgeschnitten
   * wird (0.9.12). `rest` = schnellste Restzeit ohne Feuer (timeField): untere Schranke, hält die Suche klein.
   * `late` aus latestField: nur Zellen, von denen aus rechtzeitig eine Fläche erreichbar bleibt.
   * @returns Zellen vom Start bis zur Fläche oder null
   */
  function openPath(grid, from, t0, rest, late, speedAt, speedEdge, maxMin) {
    const EPS = 1e-6;
    if (!Number.isFinite(rest[from]) || t0 > late[from] + EPS) return null;
    const cost = new Map([[from, 0]]), prev = new Map();
    const heap = makeHeap();
    heap.push(from, rest[from]);
    const cell = grid.cell;
    while (heap.size > 0) {
      const v = heap.pop(), gv = cost.get(v);
      if (heap.key > gv + rest[v] + EPS) continue;
      if (rest[v] === 0) {
        const path = [v];
        for (let q = v; prev.has(q);) { q = prev.get(q); path.push(q); }
        return path.reverse();
      }
      const vi = v % grid.nx, vj = (v - vi) / grid.nx;
      for (const [di, dj] of OFF8) {
        const ui = vi + di, uj = vj + dj;
        if (ui < 0 || uj < 0 || ui >= grid.nx || uj >= grid.ny) continue;
        const u = uj * grid.nx + ui;
        if (!(rest[u] <= maxMin) || !(speedAt(u) > 0)) continue;
        const len = Math.hypot(di, dj) * cell;
        const kmh = speedEdge(v, u, len);
        if (!(kmh > 0)) continue;
        const gu = gv + (len / 1000 / kmh) * 60;
        if (gu + rest[u] > maxMin || t0 + gu > late[u] + EPS) continue;
        if (cost.has(u) && gu >= cost.get(u)) continue;
        cost.set(u, gu); prev.set(u, v); heap.push(u, gu + rest[u]);
      }
    }
    return null;
  }

  /** Tobler (1993): Gehgeschwindigkeit in km/h bei Steigung s (tan, positiv = bergauf). */
  function toblerKmh(s) { return 6 * Math.exp(-3.5 * Math.abs(s + 0.05)); }

  /**
   * Wegenetz zu den Rückzugsflächen, unabhängig von einzelnen Standorten: Ziele, Geschwindigkeiten, Sperrzeiten,
   * schnellste Restzeit je Zelle. Grundlage der Fluchtwege (escapeRoutes) und seit 0.9.15 auch der Standortwahl
   * (fahrwegFeld), damit Auswahl und Prüfung nach denselben Regeln rechnen.
   * @param inp {grid, osm, areas, P, result?}
   * @returns {areas, areaOf, closed, until, modes, fields, lateOf(modus)}
   */
  function wegeModell(inp) {
    const { grid, P } = inp;
    const s = params(P);
    const osm = inp.osm || null;
    const areas = (inp.areas || []).filter((a) => !a.dismissed && a.status !== "ungeeignet");
    const drv = osm && osm.drivable ? osm.drivable : null;

    // Ziele sind NICHT die ganze Fläche, sondern ihr Kernbereich: Zellen mit ausreichendem Abstand
    // zum Flächenrand (dort ist der Soll-Radius nach PARAMS.safearea.ssdFlameFactor eingehalten).
    // Für Fahrzeuge zählen nur befahrbare Flächentypen, zu Fuß alle.
    const targetsVeh = [], targetsFoot = [];
    const areaOf = new Int32Array(grid.nx * grid.ny).fill(-1);
    areas.forEach((a, q) => {
      const core = a.coreCells && a.coreCells.length ? a.coreCells : a.cells;
      for (const k of core) { if (areaOf[k] < 0) areaOf[k] = q; }
      if (TYPES[a.type].befahrbar) for (const k of core) targetsVeh.push(k);
      for (const k of core) targetsFoot.push(k);
    });

    // Innerhalb einer befahrbaren Rückzugsfläche darf das Fahrzeug abseits der Wege fahren
    // (ANNAHME: abgeerntetes Feld, Steinbruchsohle, Parkplatz, abgebrannte Fläche).
    const inArea = new Uint8Array(grid.nx * grid.ny);
    const anyArea = new Uint8Array(grid.nx * grid.ny);
    for (const a of areas) {
      for (const k of a.cells) { anyArea[k] = 1; if (TYPES[a.type].befahrbar) inArea[k] = 1; }
    }

    // Bis wann muss man jede Zelle hinter sich haben? Sperrzeit minus Puffer; der Kernbereich einer Fläche
    // ist ausgenommen, dort deckt der Soll-Radius das Feuer am Rand ab (0.9.12).
    const closed = inp.result && inp.result.tPossible ? closeTimes(grid, inp.result.tPossible) : null;
    let until = null;
    if (closed) {
      until = new Float32Array(closed.length);
      for (let i = 0; i < until.length; i++) until[i] = areaOf[i] >= 0 ? Infinity : closed[i] - s.bufferMin;
    }
    // Zu Fuß: alles außer Bebauung; Wasser nur, wenn es selbst die Rückzugsfläche ist (ANNAHME)
    const footOk = (i) => {
      const c = grid.classList[grid.fuel[i]];
      if (c === "siedlung") return false;
      if (c === "wasser") return anyArea[i] === 1;
      return true;
    };
    const onPath = (i) => (drv ? drv[i] > 0 : false);

    const vehSpeedAt = (i) => (drv
      ? (drv[i] === 1 ? s.roadKmh : drv[i] === 2 ? s.trackKmh : inArea[i] ? s.trackKmh : 0)
      : (inArea[i] ? s.trackKmh : 0));
    const vehSpeedEdge = (v, u, len) => {
      const base = Math.min(vehSpeedAt(v), vehSpeedAt(u));
      if (!(base > 0)) return 0;
      const up = Math.max(0, slopeBetween(grid, v, u));
      return base / (1 + s.slopeSlowK * up);
    };
    const footSpeedAt = (i) => (footOk(i) ? 1 : 0);
    const footSpeedEdge = (v, u) => {
      if (!footOk(v) || !footOk(u)) return 0;
      const sl = slopeBetween(grid, v, u);
      const f = onPath(v) && onPath(u) ? 1 : s.footOffPath;
      return toblerKmh(sl) * f;
    };

    const modes = {
      fahrzeug: { targets: targetsVeh, at: vehSpeedAt, edge: vehSpeedEdge, approachKmh: s.trackKmh },
      fuss: { targets: targetsFoot, at: footSpeedAt, edge: footSpeedEdge, approachKmh: 5 },
    };
    const fields = {};
    for (const [name, m] of Object.entries(modes)) {
      if (m.targets.length) fields[name] = timeField(grid, m.targets, m.at, m.edge, s.maxRouteMin);
    }
    // Spätester Aufbruch je Zelle: erst rechnen, wenn er gebraucht wird, dann merken
    const lateOf = (name) => { const m = modes[name]; return m.late || (m.late = latestField(grid, m.targets, m.at, m.edge, until, -s.bufferMin)); };
    return { areas, areaOf, closed, until, modes, fields, lateOf };
  }

  /**
   * Zelle, an der der Weg beginnt: der Standort selbst oder die nächste Zelle im Umkreis von 100 m, von der aus eine
   * Fläche erreichbar ist (Fahrzeuge stehen nicht immer genau auf einem Weg). -1 = keine.
   */
  function zugang(grid, time, start) {
    if (isFinite(time[start])) return start;
    let best = -1, bd = Infinity;
    const r = Math.ceil(100 / grid.cell);
    const si = start % grid.nx, sj = (start - si) / grid.nx;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = si + di, b = sj + dj;
      if (a < 0 || b < 0 || a >= grid.nx || b >= grid.ny) continue;
      const q = b * grid.nx + a;
      if (!isFinite(time[q])) continue;
      const d = Math.hypot(di, dj);
      if (d < bd || (d === bd && q < best)) { bd = d; best = q; }
    }
    return best;
  }

  /**
   * Fahrweg je Zelle für die Standortwahl (0.9.15, Festlegung Auftraggeber 24.12.2026: „Ja, Fahrweg bevorzugen“):
   * Bis wann kann ein Fahrzeug, das hier steht, noch auf Wegen zu einer Rückzugsfläche fahren? Dieselben Regeln wie
   * escapeRoutes() und checkRoutes(), nur für alle befahrbaren Zellen auf einmal statt für einzelne Standorte.
   * @param inp {grid, osm, areas, P, result, wege?}
   * @returns null ohne Wegenetz (keine OSM-Daten), sonst {weg, spaet, stufe(k, readyMin)}
   *   weg[k]   1 = es gibt einen Fahrweg (Feuer nicht betrachtet)
   *   spaet[k] spätester Aufbruch (min nach Prognosebeginn, Reaktionszeit und Puffer abgezogen); -Infinity = kein offener Weg
   *   stufe()  0 = offen mit Reserve (Prüfung „ok“), 1 = offen, aber knapp, 2 = kein Fahrweg, höchstens zu Fuß („knapp“),
   *            3 = vor der Einsatzbereitschaft vom Feuer gesperrt („kritisch“)
   */
  function fahrwegFeld(inp) {
    const { grid, P } = inp;
    const drv = inp.osm && inp.osm.drivable ? inp.osm.drivable : null;
    if (!drv) return null;
    const s = params(P), n = grid.nx * grid.ny;
    const w = inp.wege || wegeModell(inp), f = w.fields.fahrzeug;
    const weg = new Uint8Array(n), spaet = new Float32Array(n).fill(-Infinity);
    const late = f && w.until ? w.lateOf("fahrzeug") : null;
    if (f) for (let k = 0; k < n; k++) {
      if (!drv[k]) continue; // Fahrzeugstandorte liegen mit OSM-Daten immer auf befahrbaren Zellen
      const from = zugang(grid, f.time, k);
      if (from < 0) continue;
      weg[k] = 1;
      if (!late || (from === k && f.time[k] === 0)) { spaet[k] = Infinity; continue; } // steht schon in der Fläche
      const [ax, ay] = G.cellCenter(grid, k), [bx, by] = G.cellCenter(grid, from);
      const ab = s.reactionMin + (Math.hypot(bx - ax, by - ay) / 1000 / w.modes.fahrzeug.approachKmh) * 60;
      spaet[k] = Math.min(late[from] - ab, w.until[k] - ab, w.closed[k] - s.bufferMin - ab - f.time[from]);
    }
    const stufe = (k, readyMin) => {
      if (!weg[k]) return 2;
      const reserve = spaet[k] - Math.max(0, readyMin || 0);
      return reserve >= s.warnReserveMin ? 0 : reserve > 0 ? 1 : 3;
    };
    return { weg, spaet, stufe };
  }

  /**
   * Fluchtwege aller Standorte zu den geeigneten/bedingt geeigneten Flächen.
   *
   * WEG UND FEUER (0.9.12): Mit `result` wird jeder Weg entlang der Strecke gegen die „möglich“-Front
   * geprüft, nicht nur der Standort. Gewählt wird der schnellste Weg, der bis routeHoldMin nach der
   * Einsatzbereitschaft offen bleibt (oder bis der Standort selbst geräumt sein muss). Gibt es keinen,
   * der mit dem spätesten möglichen Aufbruch. Ist jeder Weg schon gesperrt, wenn das Fahrzeug
   * einsatzbereit ist, wird KEIN Weg geliefert, sondern blocked[Modus]: ein Weg durchs Feuer ist keiner.
   * Bis 0.9.11 galt der schnellste Weg ungeprüft, auch quer durch die Front auf die abgebrannte Fläche.
   * @param inp {grid, osm, areas, positions, P, result?, wege?}  wege: Ergebnis von wegeModell() für dieselben Flächen
   *   positions: [{id, lat, lon, label?, vehicleId?, taskKind?, readyMin?}]
   * @returns {routes, fields}  je Weg zusätzlich latestMin (spätester Aufbruch nach der Wegregel, Puffer
   *   abgezogen), closeMin (Sperrzeit der Engstelle), closeAtM (Entfernung dorthin), insteadOf (gemiedener
   *   schnellster Weg)
   */
  function escapeRoutes(inp) {
    const { grid, P } = inp;
    const s = params(P);
    const positions = inp.positions || [];
    const w = inp.wege || wegeModell(inp);
    const { areas, areaOf, closed, until, modes, fields } = w;

    /** Zeit, Länge und Fristen eines Wegs. startUntil: Frist des Standorts selbst (und der Anfahrt zum Weg). */
    const rate = (m, cells, off0, startUntil) => {
      let off = off0, lengthM = 0;
      let latestMin = startUntil - off0, closeMin = startUntil + s.bufferMin, closeAtM = 0;
      for (let q = 0; q < cells.length; q++) {
        if (q) {
          const [ax, ay] = G.cellCenter(grid, cells[q - 1]), [bx, by] = G.cellCenter(grid, cells[q]);
          const len = Math.hypot(bx - ax, by - ay);
          lengthM += len;
          off += (len / 1000 / m.edge(cells[q - 1], cells[q], len)) * 60;
        }
        if (until && until[cells[q]] - off < latestMin) {
          latestMin = until[cells[q]] - off; closeMin = until[cells[q]] + s.bufferMin; closeAtM = lengthM;
        }
      }
      return { cells, timeMin: off, lengthM, latestMin, closeMin, closeAtM };
    };

    const routes = [];
    for (const p of positions) {
      const [x, y] = grid.proj.toXY(p.lat, p.lon);
      const start = G.cellOf(grid, x, y);
      const entry = {
        positionId: p.id, label: p.label || "", vehicleId: p.vehicleId || null, lat: p.lat, lon: p.lon,
        readyMin: Number.isFinite(p.readyMin) ? p.readyMin : null, fahrzeug: null, fuss: null, blocked: {},
      };
      if (start < 0) { entry.error = "Standort außerhalb des Rechengebiets"; routes.push(entry); continue; }
      const ready = Math.max(0, entry.readyMin || 0);
      for (const mode of ["fahrzeug", "fuss"]) {
        const f = fields[mode], m = modes[mode];
        if (!f) continue;
        const from = zugang(grid, f.time, start);
        if (from < 0) continue;
        const path = [];
        let k = from, guard = 0;
        while (k >= 0 && guard++ < grid.nx * grid.ny) {
          path.push(k);
          if (f.time[k] === 0) break;
          k = f.next[k];
        }
        if (!path.length) continue;
        const [fx, fy] = G.cellCenter(grid, from);
        const approachM = Math.hypot(x - fx, y - fy);
        const off0 = s.reactionMin + (approachM / 1000) / m.approachKmh * 60;
        const atArea = from === start && f.time[start] === 0;

        // Frist am Standort und auf dem Stück bis zum Weg (gerade Linie, halbe Zellschritte)
        let startUntil = Infinity;
        if (until && !atArea) {
          const steps = Math.max(1, Math.ceil(approachM / (grid.cell / 2)));
          for (let q = 0; q < steps; q++) {
            const c = G.cellOf(grid, x + ((fx - x) * q) / steps, y + ((fy - y) * q) / steps);
            if (c >= 0 && until[c] < startUntil) startUntil = until[c];
          }
        }
        const fastest = rate(m, path, off0, startUntil);
        let best = fastest;
        if (until && !atArea) {
          // Reserve = spätester Aufbruch (min nach Prognosebeginn, Puffer abgezogen): Standort- UND Wegregel
          const reserve = (c) => Math.min(closed[start] - s.bufferMin - c.timeMin, c.latestMin);
          const wanted = Math.min(closed[start] - s.bufferMin - fastest.timeMin, ready + s.routeHoldMin);
          if (fastest.latestMin < wanted) {
            const late = w.lateOf(mode);
            let lo = reserve(fastest), hi = Math.min(wanted, startUntil - off0, late[from] - off0), d = hi;
            for (let it = 0; it < 6 && d > lo + 1e-6; it++) {
              const cells = openPath(grid, from, d + off0, f.time, late, m.at, m.edge, s.maxRouteMin);
              const c = cells ? rate(m, cells, off0, startUntil) : null;
              if (c && reserve(c) > reserve(best)) best = c;
              if (c) lo = Math.max(lo, reserve(c));
              if (!c || reserve(c) < d - 1e-6) hi = d;
              if (hi - lo < 5) break; // genauer als 5 min lohnt nicht
              d = (lo + hi) / 2;
            }
            // Ein Umweg muss den spätesten Aufbruch um mehr hinausschieben, als er länger dauert – außer
            // der schnellste Weg ist selbst schon knapp oder kritisch, dann zählt jede gewonnene Minute.
            if (reserve(fastest) - ready >= s.warnReserveMin && reserve(best) - reserve(fastest) < best.timeMin - fastest.timeMin) best = fastest;
          }
          // Beim Eintreffen schon gesperrt (auch ohne Puffer gerechnet): keinen Weg anbieten
          const openMin = best.latestMin + s.bufferMin;
          if (openMin <= ready) {
            entry.blocked[mode] = { timeMin: fastest.timeMin, openMin: Math.max(0, openMin), closeMin: best.closeMin };
            continue;
          }
        }

        const cells = best.cells, target = cells[cells.length - 1], aIdx = areaOf[target];
        let ascentM = 0;
        if (grid.elev) for (let q = 1; q < cells.length; q++) {
          const za = grid.elev[cells[q - 1]], zb = grid.elev[cells[q]];
          if (Number.isFinite(za) && Number.isFinite(zb) && zb > za) ascentM += zb - za;
        }
        entry[mode] = {
          mode, areaId: aIdx >= 0 ? areas[aIdx].id : null, area: aIdx >= 0 ? areas[aIdx] : null,
          travelMin: best.timeMin - s.reactionMin,
          timeMin: atArea ? 0 : best.timeMin,
          reactionMin: atArea ? 0 : s.reactionMin, lengthM: best.lengthM, ascentM,
          latlngs: [[p.lat, p.lon], ...cells.map((q) => G.cellLatLng(grid, q))], cells,
          offRoadStartM: approachM, atArea,
          latestMin: atArea ? Infinity : best.latestMin, closeMin: atArea ? Infinity : best.closeMin, closeAtM: best.closeAtM,
          insteadOf: best === fastest ? null : { timeMin: fastest.timeMin, closeMin: fastest.closeMin },
        };
      }
      routes.push(entry);
    }
    return { routes, fields, areasUsed: areas };
  }

  // ------------------------------------------------------------------ Warnung
  /**
   * Prüft je Standort zwei Fristen; die frühere zählt (reserveMin = spätester Aufbruch nach Prognosebeginn):
   *  1. Standortregel: Fluchtzeit + Puffer gegen die früheste „möglich“-Ankunft am Standort (Umkreis 25 m).
   *  2. Wegregel (0.9.12): jede Zelle des Wegs ist bufferMin vor ihrer Sperrung passiert (latestMin).
   * Liegt der späteste Aufbruch vor der Einsatzbereitschaft des Fahrzeugs, ist der Standort kritisch.
   * Führt nur ein Fußweg zu einer Fläche, ist er mindestens „knapp“ (Festlegung vom 24.12.2026, 0.9.14).
   */
  function checkRoutes(inp) {
    const { grid, result, P } = inp;
    const s = params(P);
    const closed = result && result.tPossible ? closeTimes(grid, result.tPossible) : null;
    const out = [];
    for (const r of inp.routes || []) {
      const [x, y] = grid.proj.toXY(r.lat, r.lon);
      const k = G.cellOf(grid, x, y);
      const frontMin = k >= 0 && closed ? closed[k] : Infinity;
      const best = r.fahrzeug || r.fuss;
      const blocked = r.blocked || {};
      const ready = Math.max(0, r.readyMin || 0);
      const wie = (leg) => (leg.mode === "fuss" ? "zu Fuß" : "mit Fahrzeug");
      const o = {
        positionId: r.positionId, vehicleId: r.vehicleId, label: r.label,
        frontMin, bufferMin: s.bufferMin, readyMin: Number.isFinite(r.readyMin) ? r.readyMin : null,
        escapeMin: best ? best.timeMin : Infinity,
        mode: best ? best.mode : null,
        areaId: best ? best.areaId : null,
        // bis wann der angezeigte Weg frei ist; ohne Weg: bis wann der letzte Weg frei war
        routeFreeMin: best ? (best.closeMin ?? Infinity) : Infinity,
        blocked: !!(blocked.fahrzeug || (!best && blocked.fuss)), byRoute: false,
      };
      const halten = isFinite(frontMin) ? " Standort so nicht halten." : ""; // nur wenn der Standort selbst bedroht ist
      // Es gab einen offenen Weg, er ist aber gesperrt, bevor das Fahrzeug einsatzbereit ist – oder nie einen
      const gesperrt = (b) => (b.openMin >= 1
        ? `der letzte Weg zu einer Rückzugsfläche ist nur bis ${fmtMin(b.openMin)} frei, einsatzbereit ist das Fahrzeug erst nach ${fmtMin(ready)}`
        : "jeder Weg zu einer Rückzugsfläche führt durch die „möglich“-Zone");
      if (!best) {
        const b = [blocked.fahrzeug, blocked.fuss].filter(Boolean).sort((p, q) => q.openMin - p.openMin)[0];
        o.status = "kritisch";
        o.reserveMin = -Infinity;
        if (b) {
          o.routeFreeMin = b.openMin;
          o.text = `Kein Fluchtweg ohne Feuer: ${gesperrt(b)}.${halten} Rückzugsweg und Sicherheitsbereich vor Ort festlegen (LACES).`;
        } else {
          o.text = `Kein Fluchtweg zu einer geeigneten Rückzugsfläche gefunden (Umkreis ${s.maxRouteMin} min). Rückzugsweg und Sicherheitsbereich vor Ort festlegen (LACES).`;
        }
        out.push(o);
        continue;
      }
      const T = Math.round(best.timeMin), weg = `Fluchtweg ${wie(best)} ca. ${T} min`;
      const siteMin = frontMin - (best.timeMin + s.bufferMin);
      const routeMin = best.latestMin ?? Infinity;
      o.reserveMin = Math.min(siteMin, routeMin);
      o.byRoute = routeMin < siteMin;
      o.atArea = !!best.atArea;
      const slack = o.reserveMin - ready; // Zeit zwischen Einsatzbereitschaft und spätestem Aufbruch
      const grund = o.byRoute ? `das Feuer kann den Weg ab ${fmtMin(best.closeMin)} abschneiden` : `„möglich“-Front am Standort ab ${fmtMin(frontMin)}`;
      if (best.atArea) {
        o.status = "ok";
        o.text = `Standort liegt bereits im Kernbereich einer Rückzugsfläche (${best.areaId}): kein Fluchtweg nötig.`;
      } else if (!isFinite(o.reserveMin)) {
        o.status = "ok";
        o.text = `${weg}; die „möglich“-Front erreicht den Standort im Prognosehorizont nicht, der Weg bleibt frei.`;
      } else if (o.reserveMin <= 0) {
        o.status = "kritisch";
        o.text = o.byRoute
          ? `WARNUNG: Das Feuer kann den Fluchtweg (${wie(best)}, ca. ${T} min) schon ab ${fmtMin(best.closeMin)} abschneiden, mit ${s.bufferMin} min Puffer fehlen ${Math.round(-o.reserveMin)} min. Standort so nicht halten.`
          : `WARNUNG: Fluchtzeit ${T} min + ${s.bufferMin} min Puffer übersteigt die Zeit bis zur „möglich“-Front (${fmtMin(frontMin)}) um ${Math.round(-o.reserveMin)} min. Standort so nicht halten.`;
      } else if (slack <= 0) {
        o.status = "kritisch";
        o.text = `WARNUNG: Spätester Aufbruch nach ${fmtMin(o.reserveMin)} (${grund}), einsatzbereit ist das Fahrzeug aber erst nach ${fmtMin(ready)}. Standort so nicht halten.`;
      } else if (slack < s.warnReserveMin) {
        o.status = "knapp";
        o.text = o.reserveMin >= s.warnReserveMin
          ? `Knapp: einsatzbereit nach ${fmtMin(ready)}, spätester Aufbruch nach ${fmtMin(o.reserveMin)} (${grund}) – dazwischen nur ${Math.round(o.reserveMin) - Math.round(ready)} min.`
          : o.byRoute
            ? `Knapp: ${weg} + ${s.bufferMin} min Puffer, ${grund} – Reserve nur ${Math.round(o.reserveMin)} min.`
            : `Knapp: Fluchtzeit ${T} min + ${s.bufferMin} min Puffer, „möglich“-Front ab ${fmtMin(frontMin)} – Reserve nur ${Math.round(o.reserveMin)} min.`;
      } else {
        o.status = "ok";
        o.text = o.byRoute
          ? `${weg}. Achtung: Das Feuer kann den Weg ab ${fmtMin(best.closeMin)} abschneiden, ${isFinite(frontMin) ? `den Standort erst ab ${fmtMin(frontMin)}` : "den Standort selbst im Prognosehorizont nicht"}. Spätester Aufbruch nach ${fmtMin(o.reserveMin)}.`
          : `${weg}, „möglich“-Front ab ${fmtMin(frontMin)}, Reserve ${Math.round(o.reserveMin)} min. Weg bis dahin frei.`;
      }
      if (best.insteadOf) {
        const kurz = best.insteadOf, dicht = kurz.closeMin <= Math.max(1, ready);
        o.text += ` Umweg, weil der schnellste Weg (${Math.round(kurz.timeMin)} min) ${dicht ? "durch das Feuer führt" : `nur bis ${fmtMin(kurz.closeMin)} frei ist`}.`;
      }
      // Reserve des Fußwegs, falls er länger offen bleibt als der Fahrzeugweg
      const fuss = r.fahrzeug && r.fuss && !r.fuss.atArea ? r.fuss : null;
      const fussReserve = fuss ? Math.min(frontMin - (fuss.timeMin + s.bufferMin), fuss.latestMin ?? Infinity) : -Infinity;
      if (blocked.fahrzeug) {
        // Das Fahrzeug käme nicht mehr heraus. Ein Fußweg rettet die Mannschaft, nicht den Standort.
        o.status = "kritisch";
        o.text = `WARNUNG: Kein Weg ohne Feuer für das Fahrzeug: ${gesperrt(blocked.fahrzeug)}.${halten} Zu Fuß bleibt: ${o.text}`;
      } else if (fuss && o.byRoute && fussReserve >= o.reserveMin + s.warnReserveMin) {
        o.footMin = fuss.timeMin;
        o.text += ` Zu Fuß (Fahrzeug bleibt stehen) ist länger ein Weg frei: ca. ${Math.round(fuss.timeMin)} min${isFinite(fussReserve) ? `, Aufbruch bis ${fmtMin(fussReserve)}` : ""}.`;
      } else if (r.fahrzeug && r.fuss && r.fuss.timeMin > r.fahrzeug.timeMin) {
        o.footMin = r.fuss.timeMin;
        o.text += ` Zu Fuß (Fahrzeug bleibt stehen): ca. ${Math.round(r.fuss.timeMin)} min.`;
      } else if (r.fahrzeug && blocked.fuss) {
        o.text += " Zu Fuß kein Weg ohne Feuer.";
      } else if (!r.fahrzeug && !o.atArea) {
        // Festlegung Auftraggeber 24.12.2026 (0.9.14): Ohne befahrbaren Weg ist der Standort höchstens „knapp“,
        // auch wenn die Zeit zu Fuß reicht. Bis 0.9.13 „ok“. Steht das Fahrzeug schon in der Fläche, braucht es keinen Weg.
        if (o.status === "ok") {
          o.status = "knapp";
          o.footOnly = true; // nur der fehlende Fahrweg macht den Standort knapp, nicht die Zeit
          o.text = `Knapp: Kein befahrbarer Weg zu einer Rückzugsfläche, nur zu Fuß (Fahrzeug bleibt stehen). ${o.text}`;
        } else o.text += " Kein befahrbarer Weg zu einer Fläche: nur Fußweg geprüft.";
      }
      out.push(o);
    }
    return out;
  }

  /**
   * Standorte mit wortgleicher Meldung zusammenfassen (0.9.12): ohne OSM-Daten betrifft derselbe Satz oft
   * alle Standorte, einzeln untereinander verdeckt er die übrigen Warnungen.
   * @returns [{text, labels: string[]}] in der Reihenfolge des ersten Auftretens
   */
  function groupWarnings(list) {
    const m = new Map();
    for (const w of list) {
      if (!m.has(w.text)) m.set(w.text, { text: w.text, labels: [] });
      m.get(w.text).labels.push(w.label || w.positionId);
    }
    return [...m.values()];
  }

  // ------------------------------------------------------------------ Gesamtlauf
  /**
   * Vollständige Planung: Flächen, Fluchtwege, Warnungen.
   * @param inp {grid, result, osm, ignition, weatherHours, positions, P, state?, extra?, found?, wege?}
   *   found/wege: schon berechnetes Ergebnis von findAreas()/wegeModell() für dieselbe Prognose und denselben Stand der
   *   verworfenen Flächen (0.9.15: die App braucht beides schon für die Standortwahl)
   */
  function plan(inp) {
    const t0 = Date.now();
    const P = inp.P;
    const s = params(P);
    const found = inp.found || findAreas(inp);
    const er = escapeRoutes({ grid: inp.grid, osm: inp.osm, areas: found.areas, positions: inp.positions || [], P, result: inp.result, wege: inp.wege });
    const warnings = checkRoutes({ grid: inp.grid, result: inp.result, routes: er.routes, P });
    const notes = [...found.notes];
    const alerts = groupWarnings(warnings.filter((w) => w.status === "kritisch"))
      .map((g) => `ACHTUNG Rückzug – ${g.labels.length > 1 ? `${g.labels.length} Standorte (${g.labels.join("; ")})` : g.labels[0]}: ${g.text}`);
    if (!inp.grid.elev) notes.push("Kein Geländemodell geladen: Hangzuschlag auf den Sicherheitsabstand und die Hangwirkung auf die Fluchtzeit entfallen (Fluchtzeiten eher zu kurz).");
    if (!(inp.weatherHours || []).length) notes.push("Keine Wetterdaten: Flammenlänge nicht berechenbar, es gilt nur der Mindestabstand (Radius " + s.minSsdM + " m, Butler & Cohen 1998).");
    return {
      areas: found.areas, routes: er.routes, warnings, notes, alerts,
      params: s, allAreaCount: found.allCount, durationMs: Date.now() - t0,
      meta: {
        osm: !!inp.osm, dem: !!inp.grid.elev, positions: (inp.positions || []).length,
        version: "0.1.0-safearea",
        quellen: [
          `Sicherheitsabstand ${s.ssdFlameFactor} x Flammenlänge: Festlegung des Auftraggebers vom 29.11.2026, gestützt auf Page & Butler (2017); die frühere Vierfach-Regel (Butler & Cohen 1998) gilt dort als zu klein. Keine belegte deutsche Vorgabe mit Zahlen.`,
          "Butler & Cohen (1998), Int. J. Wildland Fire 7(2):73–77, doi:10.1071/WF9980073",
          "Butler (2014), Int. J. Wildland Fire 23(3):295–308, doi:10.1071/WF13021",
          "Page & Butler (2017), Int. J. Wildland Fire 26:655–667, doi:10.1071/WF16213",
          "Byram (1959), metrische Form nach Alexander (1982)",
          "Tobler (1993) Hiking Function",
        ],
      },
    };
  }

  /**
   * Hilfsfunktion: zusätzliche OSM-Flächen (Parkplatz, Steinbruch, Sportfläche, Hoffläche) auf das
   * Raster übertragen. Erwartet Overpass-Elemente wie in js/osm.js (way/relation mit geometry).
   * @returns Uint8Array mit 1=steinbruch, 2=parkplatz, 3=sportplatz, 4=hoffläche
   */
  function rasterExtra(grid, json) {
    const n = grid.nx * grid.ny;
    const out = new Uint8Array(n);
    if (!json || !json.elements) return out;
    const codeOf = (t) => {
      if (t.landuse === "quarry") return 1;
      if (t.amenity === "parking") return 2;
      if (t.leisure === "pitch" || t.leisure === "track" || t.leisure === "sports_centre") return 3;
      if (t.landuse === "farmyard") return 4;
      return 0;
    };
    for (const el of json.elements) {
      const t = el.tags || {};
      const c = codeOf(t);
      if (!c) continue;
      const segs = [];
      if (el.type === "way" && el.geometry && el.geometry.length > 2) {
        G.ringToSegs(el.geometry.filter(Boolean).map((p) => grid.proj.toXY(p.lat, p.lon)), segs);
      } else if (el.type === "relation" && el.members) {
        for (const m of el.members) {
          if (m.type !== "way" || !m.geometry || m.geometry.length < 2) continue;
          const pts = m.geometry.map((p) => grid.proj.toXY(p.lat, p.lon));
          for (let k = 0; k + 1 < pts.length; k++) segs.push([pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]]);
        }
      }
      if (segs.length) G.fillSegments(grid, segs, (i) => { out[i] = c; });
    }
    return out;
  }

  /** Overpass-Ergänzung für js/osm.js (siehe INTEGRATION.md). */
  const OVERPASS_EXTRA = `
  way["landuse"~"^(quarry|farmyard)$"]({{bbox}});
  relation["landuse"~"^(quarry|farmyard)$"]["type"="multipolygon"]({{bbox}});
  way["amenity"="parking"]({{bbox}});
  way["leisure"~"^(pitch|track|sports_centre)$"]({{bbox}});`;

  /** Umrisse einer Fläche als Leaflet-Ringe [[lat,lon],...]. Nutzt Contour.cellOutline, wenn vorhanden. */
  function areaRings(grid, area) {
    const set = new Set(area.cells);
    if (!root.Contour || !root.Contour.cellOutline) return [];
    const rings = root.Contour.cellOutline(grid.nx, grid.ny, (k) => set.has(k));
    const drop = root.Contour.dropCollinear || ((r) => r);
    return rings.map((r) => drop(r).map(([i, j]) => grid.proj.toLatLng(grid.x0 + i * grid.cell, grid.y0 + j * grid.cell)));
  }

  /** Protokoll-/Exportdarstellung (kompakt, ohne Zellenlisten). */
  function forProtocol(res) {
    return {
      flaechen: res.areas.map((a) => ({
        id: a.id, typ: a.typLabel, status: a.status, flaeche_ha: r1(a.areaHa),
        freier_radius_m: Math.round(a.inscribedRM), erforderlicher_radius_m: Math.round(a.requiredRM),
        flammenlaenge_m: r1(a.flameM), randbrennstoff: a.edgeClass,
        hang_tan: r1(a.slopeTan * 100) / 100, wind_kmh: Math.round(a.windKmh), faktor_hang_wind: r1(a.delta),
        befahrbar: a.drivable === 2 ? "Straße" : a.drivable === 1 ? "Weg" : "nicht geprüft/keine",
        lat: +a.lat.toFixed(6), lon: +a.lon.toFixed(6),
        begruendung: a.reason, hinweise: a.hinweise, verworfen: !!a.dismissed, quelle: a.source,
      })),
      fluchtwege: res.routes.map((r) => ({
        standort: r.positionId, fahrzeug: r.vehicleId, aufgabe: r.label,
        fahrzeugweg_min: r.fahrzeug ? Math.round(r.fahrzeug.timeMin) : null,
        fahrzeugweg_m: r.fahrzeug ? Math.round(r.fahrzeug.lengthM) : null,
        fussweg_min: r.fuss ? Math.round(r.fuss.timeMin) : null,
        weg_gesperrt: r.blocked && (r.blocked.fahrzeug || r.blocked.fuss) ? Object.keys(r.blocked) : null,
        ziel: (r.fahrzeug || r.fuss || {}).areaId || null,
        anstieg_m: r.fahrzeug ? Math.round(r.fahrzeug.ascentM) : r.fuss ? Math.round(r.fuss.ascentM) : null,
      })),
      warnungen: res.warnings.map((w) => ({
        standort: w.positionId, fahrzeug: w.vehicleId, status: w.status,
        fluchtzeit_min: isFinite(w.escapeMin) ? Math.round(w.escapeMin) : null,
        puffer_min: w.bufferMin,
        front_moeglich_min: isFinite(w.frontMin) ? Math.round(w.frontMin) : null,
        weg_frei_bis_min: isFinite(w.routeFreeMin) ? Math.round(w.routeFreeMin) : null,
        einsatzbereit_min: Number.isFinite(w.readyMin) ? Math.round(w.readyMin) : null,
        reserve_min: isFinite(w.reserveMin) ? Math.round(w.reserveMin) : null,
        text: w.text,
      })),
      hinweise: res.notes, quellen: res.meta.quellen,
    };
  }

  const SafeArea = {
    DEFAULTS, TYPES, OVERPASS_EXTRA,
    params, sigmaFromRothermel, flameFromRothermel, flameForClass,
    deltaFactor, requiredRadius, toblerKmh,
    components, inscribedCircle, edgeClasses, slopeToFire, slopeBetween,
    findAreas, closeTimes, wegeModell, fahrwegFeld, escapeRoutes, checkRoutes, groupWarnings, plan, rasterExtra, areaRings, forProtocol, fmtMin,
  };
  root.SafeArea = SafeArea;
  if (typeof module !== "undefined" && module.exports) module.exports = SafeArea;
})(typeof globalThis !== "undefined" ? globalThis : this);
