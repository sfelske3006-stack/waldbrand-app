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
    let gekuerzt = 0;
    const verworfen = new Map(); // Feldname -> Anzahl Zeilen
    (list || []).forEach((v, k) => {
      const row = `Zeile ${k + 1}`;
      const rein = {};
      let bad = false;
      for (const feld of Object.keys(v || {})) {
        const art = FELDER[feld];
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

      if (!rein.id) errors.push(`${row}: Feld „id“ fehlt.`);
      if (!rein.typ) errors.push(`${row}: Feld „typ“ fehlt.`);
      if (rein.id && ids.has(rein.id)) errors.push(`${row}: id „${rein.id}“ doppelt.`);
      ids.add(rein.id);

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
    if (verworfen.size) {
      const namen = [...verworfen.entries()].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f} (${n}×)`);
      hinweise.unshift(`${verworfen.size} unbekannte(s) Feld(er) nicht übernommen: ${namen.slice(0, 12).join(", ")}${namen.length > 12 ? ` … und ${namen.length - 12} weitere` : ""}.`);
    }
    return { errors, out, hinweise };
  }

  const WbValidate = { vehicles, FELDER, GRENZEN, NRW, DE, TEXT_MAX, TEXT_BAD };
  root.WbValidate = WbValidate;
  if (typeof module !== "undefined" && module.exports) module.exports = WbValidate;
})(typeof globalThis !== "undefined" ? globalThis : this);
