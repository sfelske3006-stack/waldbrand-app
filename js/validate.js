/*
 * Eingangsprüfung für importierte Fahrzeugdaten (0.9.3, Punkt D).
 *
 * WARUM EIN EIGENES MODUL: Bis 0.9.2 stand die Prüfung als `validateVehicles()` mitten in
 * js/app.js und war damit nur über die Oberfläche (E2E) prüfbar. Der Auftrag vom 05.12.2026
 * verlangt Unit-Tests dafür. Das Modul ist DOM-frei und deterministisch; js/app.js ruft es auf.
 *
 * WAS GEPRÜFT WIRD (und was ausdrücklich NICHT verschärft wurde):
 *
 * 1. POSITIVLISTE statt Durchreichen. Bis 0.9.2 endete die Prüfung mit `out.push({ ...v, … })`:
 *    Jedes unbekannte Feld einer importierten Datei landete unverändert im Zustand, im
 *    localStorage, im Protokoll und im Export. Jetzt übernimmt der Import NUR die Felder aus
 *    FELDER (unten). Alles andere wird verworfen und als HINWEIS gemeldet (nicht als Fehler –
 *    eine fremde Liste mit Zusatzspalten soll importierbar bleiben).
 *    Die Liste ist an der mitgelieferten Datei GEMESSEN (data/fahrzeuge.json, 150 Fahrzeuge,
 *    24 verschiedene Felder) und enthält zusätzlich die von Dispatch.normalize() erzeugten
 *    Namen. Ein Unit-Test prüft, dass kein Feld der echten Liste verloren geht.
 *
 * 2. KOORDINATEN. Bis 0.9.2 lief lat/lon durch dieselbe Zahlenprüfung wie der Tankinhalt:
 *    „Zahl und nicht negativ“. Damit waren lat = 1234 oder lon = −0 zulässig, und ein fehlender
 *    Wert wurde zu einer gültigen 0 (Golf von Guinea). Jetzt: Number.isFinite, lat in [-90, 90],
 *    lon in [-180, 180] – das sind FEHLER. Zusätzlich eine Plausibilitätsprüfung auf NRW bzw.
 *    Deutschland: die ist nur ein HINWEIS, damit Fahrzeuge aus Nachbarkreisen und
 *    Nachbarbundesländern nicht herausfallen. Vertauschte lat/lon werden als solche benannt.
 *
 * 3. UNVERÄNDERT aus 0.9.2 (Sicherheitsbefund 01.12.2026) – bewusst NICHT verschärft:
 *    - verboten sind nur die spitzen Klammern < > und Steuer-/unsichtbare Zeichen; " ' ` & \ { }
 *      bleiben erlaubt. Ein erster Entwurf sperrte sie mit und lehnte damit vier echte Einträge
 *      ab (Quellen-URLs mit &).
 *    - Längengrenze 300 Zeichen. 129 Felder der echten Liste sind länger als 120 Zeichen
 *      (längstes 214), eine Grenze von 120 hätte sie stillschweigend gekürzt.
 *    - Kürzungen und verworfene Felder sind HINWEISE, keine Fehler: der Import darf nicht an
 *      einem überlangen Namen oder einer Zusatzspalte scheitern.
 */
(function (root) {
  "use strict";

  const TEXT_MAX = 300;
  // Nur das, womit sich überhaupt ein HTML-Element erzeugen lässt, plus unsichtbare Steuerzeichen.
  const TEXT_BAD = /[<>]|[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\u202a-\u202e]/;

  /**
   * Positivliste der übernommenen Felder: Name -> Art.
   * text  = Freitext (Zeichenvorrat und Länge geprüft)
   * liste = Array von Freitexten (annahmen)
   * zahl  = Zahl >= 0 oder leer
   * koord = geografische Koordinate (eigene Grenzen, siehe GRENZEN)
   * bool  = ja/nein (akzeptiert true, 1, "ja", "true", "x")
   */
  const FELDER = {
    // Kennung und Bezeichnung
    id: "text", typ: "text", bezeichnung: "text", funkrufname: "text",
    // Zuordnung
    wache: "text", wache_name: "text", adresse: "text", kommune: "text", einheit: "text",
    // Technik
    tank_l: "zahl", tank_quelle: "text", pumpe_lpm: "zahl", pumpe_quelle: "text", baujahr: "zahl",
    loeschfahrzeug: "bool", gelaendegaengig: "text", gelaendegaengig_quelle: "text",
    // Einsatzbereitschaft
    verfuegbar: "bool", pflicht: "bool",
    // Standort
    lat: "koord", lon: "koord", koordinate_status: "text",
    // Herkunft der Angaben (Offenlegung – darf nicht verloren gehen)
    quelle: "text", quellentyp: "text", quelle_hinweis: "text", zugriff: "text",
    stand: "text", hinweis: "text", annahmen: "liste",
  };

  /*
   * 0.9.4 (C): Synonyme, die Dispatch.normalize() bereits auf den kanonischen Namen abgebildet hat
   * (normalize lässt das Original stehen). Sie werden still verworfen, wenn der kanonische Name
   * einen Wert hat – sonst meldete die mitgelieferte Liste bei jedem Start „quelle_typ (150×)
   * nicht übernommen“, obwohl der Wert unter „quellentyp“ erhalten ist. Ohne kanonischen Wert
   * bleibt es beim Hinweis.
   */
  const SYNONYME = {
    fahrzeug_id: "id", fahrzeugtyp: "typ", type: "typ", name: "bezeichnung",
    wache_id: "wache", station: "wache", standort_id: "wache", station_id: "wache",
    gemeinde: "kommune", stadt: "kommune", loeschzug: "einheit", loescheinheit: "einheit", unit: "einheit",
    rufname: "funkrufname", callsign: "funkrufname", tank: "tank_l", wasser_l: "tank_l", pumpe: "pumpe_lpm",
    source: "quelle", url: "quelle", quelle_typ: "quellentyp", source_type: "quellentyp", assumptions: "annahmen",
    latitude: "lat", longitude: "lon", lng: "lon", koordinate: "lat", coordinates: "lat",
  };
  const WACHE_SYNONYME = {
    wache_id: "id", station_id: "id", bezeichnung: "name", gemeinde: "kommune", stadt: "kommune",
    loeschzug: "einheit", loescheinheit: "einheit", unit: "einheit", address: "adresse", anschrift: "adresse",
    latitude: "lat", breite: "lat", longitude: "lon", lng: "lon", laenge: "lon", koordinate: "lat", coordinates: "lat",
    source: "quelle", url: "quelle", quelle_typ: "quellentyp", source_type: "quellentyp", assumptions: "annahmen",
  };
  const hatWert = (o, f) => o && o[f] !== undefined && o[f] !== null && o[f] !== "";

  // Harte Grenzen: außerhalb ist es keine Koordinate (Fehler).
  const GRENZEN = { lat: [-90, 90], lon: [-180, 180] };
  /*
   * Plausibilitätsfenster, absichtlich großzügig gerundet (nur HINWEISE):
   * NRW ca. 50,32–52,54 N / 5,87–9,47 E, Deutschland ca. 47,27–55,06 N / 5,87–15,04 E.
   * Gerundet nach außen, damit ein Gerätehaus direkt an der Landesgrenze keinen Hinweis auslöst.
   */
  const NRW = { south: 50.2, north: 52.7, west: 5.7, east: 9.6 };
  const DE = { south: 47.1, north: 55.2, west: 5.7, east: 15.2 };
  const drin = (b, la, lo) => la >= b.south && la <= b.north && lo >= b.west && lo <= b.east;

  /*
   * Zahlen aus Fremddaten. Number() ist hier nicht brauchbar: Number(null), Number(""),
   * Number([]) und Number(false) sind alle 0 – also „endlich“ und im Fall von lat/lon sogar im
   * gueltigen Bereich (0/0 liegt im Golf von Guinea). Zugelassen sind deshalb nur eine echte
   * Zahl und eine nicht leere Zeichenkette (Komma als Dezimaltrennzeichen erlaubt).
   */
  const zuZahl = (x) => {
    if (typeof x === "number") return x;
    if (typeof x === "string") { const t = x.trim().replace(",", "."); return t === "" ? NaN : Number(t); }
    return NaN;
  };
  const kurz = (x) => String(typeof x === "object" ? JSON.stringify(x) : x).slice(0, 40);

  function pruefText(wert, feld, row, errors) {
    if (wert === undefined || wert === null) return { wert: undefined };
    const s = String(wert);
    if (TEXT_BAD.test(s)) {
      errors.push(`${row}: Feld „${feld}“ enthält spitze Klammern (< >) oder unsichtbare Steuerzeichen. Solche Werte werden nicht übernommen, weil sie in der Anzeige ein HTML-Element erzeugen könnten. Zeile nicht übernommen.`);
      return { bad: true };
    }
    return s.length > TEXT_MAX ? { wert: s.slice(0, TEXT_MAX), gekuerzt: true } : { wert: s };
  }

  /**
   * Fahrzeugliste prüfen. Erwartet die von Dispatch.normalize() vereinheitlichte Liste.
   * @param {Array} list Fahrzeuge
   * @param {object} P Parameter (für suppressionTypes bei loeschfahrzeug)
   * @returns {{errors: string[], out: object[], hinweise: string[]}}
   */
  function vehicles(list, P) {
    const errors = [], out = [], hinweise = [], ids = new Set();
    // 0.9.4 (C): Indizes in `out`, die ohne id, ohne typ oder mit doppelter id sind. Beim Import
    // lehnt schon der Fehler die Datei ab; beim Laden der gespeicherten Liste fallen genau diese
    // Einträge weg (siehe gespeichert()).
    const hart = new Set();
    let gekuerzt = 0;
    const verworfen = new Map(); // Feldname -> Anzahl Zeilen
    (list || []).forEach((v, k) => {
      const row = `Zeile ${k + 1}`;
      const rein = {};
      let bad = false;
      for (const feld of Object.keys(v || {})) {
        const art = FELDER[feld];
        if (!art && SYNONYME[feld] && hatWert(v, SYNONYME[feld])) continue;
        if (!art) { verworfen.set(feld, (verworfen.get(feld) || 0) + 1); continue; }
        const wert = v[feld];
        if (art === "text") {
          const r = pruefText(wert, feld, row, errors);
          if (r.bad) { bad = true; continue; }
          if (r.gekuerzt) gekuerzt++;
          if (r.wert !== undefined) rein[feld] = r.wert;
        } else if (art === "liste") {
          if (wert === undefined || wert === null) continue;
          const arr = Array.isArray(wert) ? wert : [wert];
          const sauber = [];
          for (const e of arr) {
            const r = pruefText(e, feld, row, errors);
            if (r.bad) { bad = true; break; }
            if (r.gekuerzt) gekuerzt++;
            if (r.wert !== undefined) sauber.push(r.wert);
          }
          if (!bad) rein[feld] = sauber;
        } else {
          rein[feld] = wert; // Zahlen, Koordinaten und ja/nein unten, nach der Textprüfung
        }
      }
      if (bad) return; // Zeile mit unerlaubten Zeichen wird GAR NICHT übernommen (wie 0.9.2)

      let istHart = false;
      if (!rein.id) { errors.push(`${row}: Feld „id“ fehlt.`); istHart = true; }
      if (!rein.typ) { errors.push(`${row}: Feld „typ“ fehlt.`); istHart = true; }
      if (rein.id && ids.has(rein.id)) { errors.push(`${row}: id „${rein.id}“ doppelt.`); istHart = true; }
      ids.add(rein.id);
      if (istHart) hart.add(out.length);

      const leer = (x) => x === "" || x === undefined || x === null;
      const zahl = (feld) => {
        if (leer(rein[feld])) return null;
        const n = zuZahl(rein[feld]);
        if (!Number.isFinite(n) || n < 0) { errors.push(`${row}: „${feld}“ ist keine gültige Zahl (${kurz(rein[feld])}).`); return null; }
        return n;
      };
      const koord = (feld) => {
        if (leer(rein[feld])) return undefined;
        const n = zuZahl(rein[feld]);
        const [lo, hi] = GRENZEN[feld];
        if (!Number.isFinite(n)) { errors.push(`${row}: „${feld}“ ist keine Zahl (${kurz(rein[feld])}).`); return undefined; }
        if (n < lo || n > hi) { errors.push(`${row}: „${feld}“ liegt außerhalb des gültigen Bereichs ${lo} bis ${hi} (${n}).`); return undefined; }
        return n;
      };
      const bool = (x, d) => (x === undefined || x === "" ? d : x === true || /^(1|ja|true|x)$/i.test(String(x)));

      const la = koord("lat"), lo = koord("lon");
      // Plausibilität: nur HINWEIS. Ein Fahrzeug aus einem Nachbarkreis oder -bundesland soll
      // importierbar bleiben; ein Zahlendreher oder vertauschte Spalten sollen auffallen.
      if (la !== undefined && lo !== undefined && !drin(NRW, la, lo)) {
        const getauscht = drin(DE, lo, la);
        const wo = drin(DE, la, lo) ? "außerhalb von NRW, aber in Deutschland" : "außerhalb von Deutschland";
        hinweise.push(`${row} (${rein.id || "ohne id"}): Standort ${la.toFixed(4)}, ${lo.toFixed(4)} liegt ${wo}.`
          + (getauscht ? " Sind lat und lon vertauscht? Getauscht läge der Punkt in Deutschland." : " Bitte prüfen; das Fahrzeug wird übernommen."));
      }

      const fz = { ...rein };
      fz.tank_l = zahl("tank_l");
      fz.pumpe_lpm = zahl("pumpe_lpm");
      if ("baujahr" in rein) fz.baujahr = zahl("baujahr");
      if (la === undefined) delete fz.lat; else fz.lat = la;
      if (lo === undefined) delete fz.lon; else fz.lon = lo;
      fz.loeschfahrzeug = bool(rein.loeschfahrzeug, (P.suggestions.suppressionTypes || []).includes(rein.typ));
      fz.verfuegbar = bool(rein.verfuegbar, true);
      fz.pflicht = leer(rein.pflicht) ? undefined : bool(rein.pflicht, false);
      fz.tank_quelle = rein.tank_quelle || "Import (Quelle nicht angegeben)";
      fz.pumpe_quelle = rein.pumpe_quelle || "Import (Quelle nicht angegeben)";
      fz.quelle = rein.quelle || "Import";
      out.push(fz);
    });
    if (gekuerzt) hinweise.unshift(`${gekuerzt} Textfeld(er) auf ${TEXT_MAX} Zeichen gekürzt.`);
    if (verworfen.size) hinweise.unshift(feldHinweis(verworfen, ""));
    return { errors, out, hinweise, hart };
  }

  function feldHinweis(verworfen, wer) {
    const namen = [...verworfen.entries()].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f} (${n}×)`);
    return `${verworfen.size} unbekannte(s) Feld(er)${wer} nicht übernommen: ${namen.slice(0, 12).join(", ")}${namen.length > 12 ? ` … und ${namen.length - 12} weitere` : ""}.`;
  }

  /*
   * WACHEN (0.9.4, Punkt C). Bis 0.9.3 liefen importierte Wachen nur durch Dispatch.normalize():
   * jedes Feld wurde durchgereicht, Koordinaten wurden nicht geprüft. Gleiche Regeln wie bei den
   * Fahrzeugen (Textregeln unverändert, Koordinaten mit Number.isFinite und Bereich, Hinweis
   * außerhalb NRW/Deutschland).
   *
   * Positivliste GEMESSEN an data/fahrzeuge.json (93 Wachen, 11 Rohfelder: id, name, adresse,
   * adresse_quelle, lat, lon, koordinate_status, bemerkung, kommune, koordinate_genau, typ), dazu
   * die Namen, die Dispatch.normalize() erzeugt (einheit, quelle, quellentyp, annahmen), und die
   * zwei Felder, die der Code liest, obwohl die mitgelieferte Liste sie nicht hat: kurz
   * (Kartenbeschriftung) und ausrueckzeit_min (Dispatch.ausrueckFor).
   *
   * Was mit einer Wache passiert:
   *  - fehlende/doppelte id oder unerlaubte Zeichen: Wache wird NICHT übernommen (Fehler);
   *  - unbrauchbare Koordinate: Fehler; die Wache bleibt in `out`, aber OHNE Koordinate und mit
   *    koordinate_status „Offen: …“. Fahrzeuge dieser Wache sind damit „ohne Koordinate“ und werden
   *    nicht eingeplant (Dispatch.estimate), genau wie bei einer fehlenden Koordinate.
   * Beim Datei-Import lehnt jeder Fehler den Import ab (wie bei den Fahrzeugen). Beim Laden der
   * gespeicherten Liste (gespeichert(), unten) werden Fehler zu Hinweisen.
   */
  const WACHE_FELDER = {
    id: "text", name: "text", kurz: "text", kommune: "text", einheit: "text", typ: "text",
    adresse: "text", adresse_quelle: "text", bemerkung: "text",
    lat: "koord", lon: "koord", koordinate_status: "text", koordinate_genau: "bool",
    ausrueckzeit_min: "zahl",
    quelle: "text", quellentyp: "text", annahmen: "liste",
  };

  function wachen(list, P) {
    const errors = [], out = [], hinweise = [], ids = new Set();
    const verworfen = new Map();
    let gekuerzt = 0;
    (list || []).forEach((s, k) => {
      const row = `Wache ${k + 1}`;
      const rein = {};
      let bad = false;
      for (const feld of Object.keys(s || {})) {
        const art = WACHE_FELDER[feld];
        if (!art && WACHE_SYNONYME[feld] && hatWert(s, WACHE_SYNONYME[feld])) continue;
        if (!art) { verworfen.set(feld, (verworfen.get(feld) || 0) + 1); continue; }
        const wert = s[feld];
        if (art === "text") {
          const r = pruefText(wert, feld, row, errors);
          if (r.bad) { bad = true; continue; }
          if (r.gekuerzt) gekuerzt++;
          if (r.wert !== undefined) rein[feld] = r.wert;
        } else if (art === "liste") {
          if (wert === undefined || wert === null) continue;
          const sauber = [];
          for (const e of (Array.isArray(wert) ? wert : [wert])) {
            const r = pruefText(e, feld, row, errors);
            if (r.bad) { bad = true; break; }
            if (r.gekuerzt) gekuerzt++;
            if (r.wert !== undefined) sauber.push(r.wert);
          }
          if (!bad) rein[feld] = sauber;
        } else rein[feld] = wert;
      }
      if (bad) return;
      if (!rein.id) { errors.push(`${row}: Feld „id“ fehlt. Wache nicht übernommen.`); return; }
      if (ids.has(rein.id)) { errors.push(`${row}: Wachen-id „${rein.id}“ doppelt. Wache nicht übernommen.`); return; }
      ids.add(rein.id);

      const leer = (x) => x === "" || x === undefined || x === null;
      const st = { ...rein };
      const falsch = [];
      for (const feld of ["lat", "lon"]) {
        if (leer(rein[feld])) { delete st[feld]; continue; }
        const n = zuZahl(rein[feld]);
        const [lo, hi] = GRENZEN[feld];
        if (!Number.isFinite(n)) falsch.push(`„${feld}“ ist keine Zahl (${kurz(rein[feld])})`);
        else if (n < lo || n > hi) falsch.push(`„${feld}“ liegt außerhalb des gültigen Bereichs ${lo} bis ${hi} (${n})`);
        else { st[feld] = n; continue; }
        delete st[feld];
      }
      if (falsch.length) {
        // Beide Werte verwerfen: eine halbe Koordinate ist keine.
        delete st.lat; delete st.lon;
        st.koordinate_status = `Offen: Koordinate beim Import verworfen (${falsch.join("; ")})`;
        st.koordinate_genau = false;
        errors.push(`${row} (${rein.id}): ${falsch.join("; ")}. Fahrzeuge dieser Wache werden ohne Koordinate nicht eingeplant.`);
      } else if (st.lat !== undefined && st.lon !== undefined && !drin(NRW, st.lat, st.lon)) {
        const getauscht = drin(DE, st.lon, st.lat);
        const wo = drin(DE, st.lat, st.lon) ? "außerhalb von NRW, aber in Deutschland" : "außerhalb von Deutschland";
        hinweise.push(`${row} (${rein.id}): Standort ${st.lat.toFixed(4)}, ${st.lon.toFixed(4)} liegt ${wo}.`
          + (getauscht ? " Sind lat und lon vertauscht? Getauscht läge der Punkt in Deutschland." : " Bitte prüfen; die Wache wird übernommen."));
      }
      if ("koordinate_genau" in rein) st.koordinate_genau = falsch.length ? false : rein.koordinate_genau === true || /^(1|ja|true|x)$/i.test(String(rein.koordinate_genau));
      if ("ausrueckzeit_min" in rein) {
        const n = leer(rein.ausrueckzeit_min) ? null : zuZahl(rein.ausrueckzeit_min);
        if (n !== null && !(Number.isFinite(n) && n >= 0)) {
          errors.push(`${row} (${rein.id}): „ausrueckzeit_min“ ist keine gültige Zahl (${kurz(rein.ausrueckzeit_min)}).`);
          delete st.ausrueckzeit_min; // Rückfall auf den Pauschalwert für FF/BF (Dispatch.ausrueckFor)
        } else if (n === null) delete st.ausrueckzeit_min;
        else st.ausrueckzeit_min = n;
      }
      if (!st.name) st.name = st.id;
      out.push(st);
    });
    if (gekuerzt) hinweise.unshift(`${gekuerzt} Textfeld(er) der Wachen auf ${TEXT_MAX} Zeichen gekürzt.`);
    if (verworfen.size) hinweise.unshift(feldHinweis(verworfen, " der Wachen"));
    return { errors, out, hinweise };
  }

  /**
   * Fahrzeuge, deren Wache keine brauchbare Koordinate hat (verworfen oder nie vorhanden) und die
   * selbst keine haben. Sie werden nicht eingeplant; die Liste dient nur der Meldung.
   */
  function ohneStandort(fahrzeuge, wachenOut) {
    const m = new Map(wachenOut.map((s) => [String(s.id), s]));
    const ok = (o) => o && Number.isFinite(o.lat) && Number.isFinite(o.lon);
    return fahrzeuge.filter((v) => !ok(v) && !ok(m.get(String(v.wache))));
  }

  /*
   * GESPEICHERTE LISTE (0.9.4, Punkt C). Eine importierte Liste liegt im localStorage
   * (wb_vehicles). Bis 0.9.3 wurde sie beim Start nur normalisiert – eine Liste, die vor 0.9.3
   * importiert wurde, umging die Eingangsprüfung. Jetzt laufen Fahrzeuge und Wachen durch dieselbe
   * Prüfung wie beim Import. Unterschied: der Start darf nicht blockieren. Deshalb
   *  - werden Fehler zu Hinweisen,
   *  - fallen Einträge weg, die ohne id, ohne Fahrzeugtyp, doppelt oder mit unerlaubten Zeichen
   *    sind,
   *  - bleiben Einträge mit unbrauchbarer Koordinate erhalten, aber OHNE diese Koordinate (ein
   *    Fahrzeug fällt dann auf die Koordinate seiner Wache zurück, wie bei fehlender Koordinate;
   *    hat auch die Wache keine, wird es nicht eingeplant).
   * Bleibt kein einziges Fahrzeug übrig, ist die Liste unbrauchbar: app.js lädt dann die
   * mitgelieferte Liste und sagt das.
   * @param {object} nd Ergebnis von Dispatch.normalize()
   */
  function gespeichert(nd, P) {
    const fz = vehicles(nd.fahrzeuge, P);
    const wa = wachen(nd.wachen, P);
    const fahrzeuge = fz.out.filter((_, i) => !fz.hart.has(i));
    const hinweise = [];
    const wegFz = nd.fahrzeuge.length - fahrzeuge.length, wegWa = nd.wachen.length - wa.out.length;
    if (wegFz) hinweise.push(`${wegFz} Fahrzeug(e) der gespeicherten Liste nicht übernommen (unerlaubte Zeichen, fehlende id oder Fahrzeugtyp, doppelte id).`);
    if (wegWa) hinweise.push(`${wegWa} Wache(n) der gespeicherten Liste nicht übernommen (unerlaubte Zeichen, fehlende oder doppelte id).`);
    const einzel = [...fz.errors, ...wa.errors];
    hinweise.push(...einzel.slice(0, 10), ...(einzel.length > 10 ? [`… ${einzel.length - 10} weitere Prüfmeldungen.`] : []));
    hinweise.push(...fz.hinweise, ...wa.hinweise);
    return { fahrzeuge, wachen: wa.out, hinweise, unbrauchbar: fahrzeuge.length === 0 };
  }

  const WbValidate = { vehicles, wachen, gespeichert, ohneStandort, FELDER, WACHE_FELDER, GRENZEN, NRW, DE, TEXT_MAX, TEXT_BAD };
  root.WbValidate = WbValidate;
  if (typeof module !== "undefined" && module.exports) module.exports = WbValidate;
})(typeof globalThis !== "undefined" ? globalThis : this);
