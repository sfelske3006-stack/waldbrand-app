/*
 * Rollenvergabe (neu in 0.9.1): die EINZIGE maßgebliche Zuordnung Fahrzeug -> Rolle.
 *
 * FESTLEGUNG DES AUFTRAGGEBERS (Feuerwehr Neunkirchen-Seelscheid) VOM 29.11.2026:
 * Rollen werden getrennt gehalten – ein Fahrzeug erscheint nur an EINER Stelle. Bis Version 0.9.0
 * hat das Wassermodul Fahrzeuge aus dem Bereitstellungsraum (und die Fahrzeuge des Vorschlags
 * „Wasserversorgung“) ein ZWEITES Mal für die Pendelkette eingeplant; die Reiter „Lage“ und
 * „Wasser“ zeigten dasselbe Fahrzeug in zwei Rollen an zwei Orten.
 *
 * Dieses Modul bildet aus dem Ergebnis von Suggest.compute() genau eine Liste
 * „Fahrzeug -> Rolle -> Bereich“. Reiter „Lage“ und Reiter „Wasser“ lesen BEIDE diese Liste.
 * Es gibt keine zweite Liste, die auseinanderlaufen kann.
 *
 * REIHENFOLGE DER VERGABE (verbindlich, Vorgabe vom 29.11.2026). Die Einsatzvorschläge vergeben
 * zuerst, die Wasserversorgung bedient sich danach aus dem, was übrig bleibt:
 *
 *   Stufe 1  Einsatzaufgaben      Riegel/Auffanglinie, Objektschutz, Wasserversorgung einer Linie
 *                                 (Vorschlag im Reiter „Lage“, js/suggest.js: tasks)
 *   Stufe 2  Grundschutz          je ein wasserführendes Fahrzeug an den Gerätehäusern NK und SE
 *   Stufe 3  Verstärkung/Flanke   Linien dichter besetzen, Flankensicherung
 *   Stufe 4  Bereitstellungsraum  Pflichtfahrzeug bereitgestellt, Reserve, Führung, Personalreserve
 *   ------------------------------ ab hier ist das Fahrzeug NICHT mehr frei --------------------
 *   Stufe 5  Wasserversorgung     Pumpe/Verstärker/Pendelverkehr im Reiter „Wasser“
 *                                 (nur Fahrzeuge, die keine Rolle der Stufen 1–4 haben)
 *
 * NIEMALS in die Wasserversorgung, auch wenn sie im Bereitstellungsraum stehen:
 *   - die drei Pflichtfahrzeuge (PARAMS.pflichtFahrzeuge: HLF 20 SE, LF KatS SE, LF 20 SE),
 *   - der Grundschutz an den Gerätehäusern Neunkirchen und Seelscheid.
 * Beide tragen eine Rolle der Stufen 1–4 und sind damit über die Bereichszuordnung gesperrt;
 * zusätzlich meldet waterExclude() sie eigens, damit das Wassermodul den Grund benennen kann.
 */
(function (root) {
  /** Bereiche: "einsatz" = Reiter „Lage“, "wasser" = Reiter „Wasser“. */
  const BEREICH_LABEL = { einsatz: "Reiter „Lage“ (Einsatzvorschläge)", wasser: "Reiter „Wasser“ (Wasserversorgung)" };

  const STUFE_LABEL = {
    1: "Einsatzaufgabe",
    2: "Grundschutz",
    3: "Verstärkung/Flanke",
    4: "Bereitstellungsraum",
    5: "Wasserversorgung",
  };

  /** Stufe einer Fahrzeugzuordnung aus js/suggest.js. */
  function stufeOf(s) {
    if (s.taskKind === "Bereitstellung") return 4;
    if (s.taskKind === "Flanke") return 3;
    if (s.taskKind === "Riegel" && /Verstärkung/.test(String(s.task || ""))) return 3;
    return 1; // Riegel, Objektschutz, Wasserversorgung einer Linie
  }

  /**
   * Baut die maßgebliche Zuordnung aus dem Ergebnis von Suggest.compute().
   * @param sug Ergebnis von Suggest.compute() ({vehicles, grundschutz, dispatch, ...})
   * @param P   PARAMS (für die Pflichtfahrzeuge)
   * @returns {byId, list, einsatzIds, pflichtIds, grundschutzIds, konflikte}
   */
  function assign(sug, P) {
    const byId = new Map();
    const konflikte = [];
    const pflichtIds = new Set((sug && sug.dispatch && sug.dispatch.pflicht) || (P && P.pflichtFahrzeuge) || []);

    const put = (e) => {
      if (!e.vehicleId) return;
      const id = String(e.vehicleId);
      const alt = byId.get(id);
      if (alt) {
        // Doppelte Rolle: die zuerst vergebene (niedrigere Stufe) gilt. Der Konflikt wird gemeldet,
        // nicht stillschweigend überschrieben.
        konflikte.push({ vehicleId: id, behalten: alt.rolle, verworfen: e.rolle });
        if (e.stufe < alt.stufe) byId.set(id, Object.assign(e, { ersetzt: alt.rolle }));
        return;
      }
      byId.set(id, e);
    };

    for (const s of (sug && sug.vehicles) || []) {
      const stufe = stufeOf(s);
      put({
        vehicleId: s.vehicleId, label: (s.vehicle && (s.vehicle.bezeichnung || s.vehicle.typ)) || s.vehicleId,
        rolle: s.task, stufe, stufeLabel: STUFE_LABEL[stufe], bereich: "einsatz",
        taskKind: s.taskKind, suggestionId: s.id, lineId: s.lineId || null,
        pflicht: !!s.pflicht || pflichtIds.has(String(s.vehicleId)),
        grund: s.taskKind === "Bereitstellung"
          ? "im Bereitstellungsraum gebunden (Stufe 4); wird deshalb nicht zusätzlich für die Wasserversorgung verplant"
          : `Einsatzvorschlag im Reiter „Lage“ (Stufe ${stufe}: ${STUFE_LABEL[stufe]})`,
      });
    }

    for (const a of (sug && sug.grundschutz) || []) {
      if (!a || !a.vehicle) continue;
      const wache = (a.wache && a.wache.name) || a.wacheId || "Gerätehaus";
      put({
        vehicleId: a.vehicle.id, label: a.vehicle.bezeichnung || a.vehicle.typ || a.vehicle.id,
        rolle: `Grundschutz ${wache}`, stufe: 2, stufeLabel: STUFE_LABEL[2], bereich: "einsatz",
        taskKind: "Grundschutz", suggestionId: null, lineId: null,
        pflicht: pflichtIds.has(String(a.vehicle.id)),
        grund: "Grundschutz am Gerätehaus (Vorgabe Auftraggeber); darf nie in die Wasserversorgung abwandern",
      });
    }

    const list = [...byId.values()].sort((a, b) => a.stufe - b.stufe || String(a.label).localeCompare(String(b.label), "de"));
    return {
      byId, list, konflikte,
      einsatzIds: list.filter((e) => e.bereich === "einsatz").map((e) => e.vehicleId),
      pflichtIds: [...pflichtIds],
      grundschutzIds: list.filter((e) => e.taskKind === "Grundschutz").map((e) => e.vehicleId),
    };
  }

  /** Rollentext eines Fahrzeugs, oder null, wenn es keine Rolle der Stufen 1–4 hat. */
  function rolleOf(z, vehicleId) {
    const e = z && z.byId.get(String(vehicleId));
    return e ? e.rolle : null;
  }

  /**
   * Ausschlussliste für Water.planSupply(). Alles, was eine Rolle der Stufen 1–4 trägt, ist für die
   * Wasserversorgung gesperrt – einschließlich Bereitstellungsraum (das ist die Änderung in 0.9.1).
   * pflichtIds/grundschutzIds werden zusätzlich getrennt übergeben, damit das Wassermodul den
   * genaueren Grund nennen kann.
   */
  function waterExclude(z, extraIds) {
    const rollen = {};
    for (const e of (z && z.list) || []) if (e.bereich === "einsatz") rollen[e.vehicleId] = e.rolle;
    return {
      pflichtIds: (z && z.pflichtIds) || [],
      grundschutzIds: (z && z.grundschutzIds) || [],
      assignedIds: [],
      ids: extraIds || [],
      rollen,
    };
  }

  const Rollen = { BEREICH_LABEL, STUFE_LABEL, stufeOf, assign, rolleOf, waterExclude };
  root.Rollen = Rollen;
  if (typeof module !== "undefined" && module.exports) module.exports = Rollen;
})(typeof globalThis !== "undefined" ? globalThis : this);
