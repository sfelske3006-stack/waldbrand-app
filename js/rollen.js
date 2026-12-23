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

  /** Versorgung der zuerst eingeplanten Abnehmer (ohne Nachrücker) aus dem Ergebnis von Water.run(). */
  function erstVersorgung(res) {
    const erst = res.sim.consumers.filter((c) => !c.spaet);
    const dry = erst.map((c) => c.firstDryMin).filter((t) => t !== null && t !== undefined);
    const ids = new Set(erst.map((c) => c.id));
    const becken = new Set(res.plan.consumers.filter((c) => ids.has(c.id)).map((c) => c.basinId));
    const bereit = res.sim.basins.filter((b) => becken.has(b.id) && Number.isFinite(b.readyMin)).map((b) => b.readyMin);
    // null = tritt im Prognosezeitraum nicht ein (JSON-tauglich für das Protokoll)
    return {
      unmetL: Math.round(erst.reduce((s, c) => s + (c.unmetL || 0), 0)),
      dryMin: dry.length ? Math.min(...dry) : null,
      beckenMin: bereit.length ? Math.min(...bereit) : null,
    };
  }

  /**
   * „PENDELN ZUERST“ (0.9.6 A, Festlegung Auftraggeber 23.12.2026): Wasserführende Fahrzeuge, die der
   * Pendelverkehr zu den zuerst eingeplanten Fahrzeugen braucht, werden nicht als Nachrücker vergeben,
   * solange das Becken sonst zu spät bereit ist.
   *
   * Ablauf: 1. Vorschlag wie bisher. Ohne Nachrücker oder Entnahmestelle ist nichts zu tun.
   *         2. Vergleichsplan OHNE Nachrücker: Wen setzt das Wassermodul dort als Pendel-/Pumpenfahrzeug
   *            ein? Wer davon im Vorschlag mit Nachrückern woanders steht, wird freigehalten: als Nachrücker
   *            selbst oder, weil Nachrücker andere Fahrzeuge verdrängen, als Flanke oder Reserve (gemessen:
   *            ein TLF 3000 stand als Reserve im Bereitstellungsraum, während die Becken trocken liefen).
   *         3. Vorschlag mit freigehaltenen Fahrzeugen. Er gilt, wenn das erste Becken der zuerst
   *            eingeplanten Fahrzeuge dadurch mindestens minGewinnMin früher bereit ist. Ausnahme:
   *            Fehlt ihnen dann insgesamt mehr Wasser UND läuft das erste früher trocken, bleibt es
   *            beim Vorschlag aus Schritt 1 (die Regel soll ihnen helfen, nicht schaden).
   * @param o {compute(opts), waterInput(sug), runWater(input), aktiv, minGewinnMin}
   * @returns {sug, info}
   */
  function mitPendelVorrang(o) {
    const sug = o.compute({});
    const nein = (grund, extra) => ({ sug, info: { angewendet: false, grund, fahrzeuge: [], ...extra } });
    if (o.aktiv === false) return nein("ausgeschaltet");
    if (!(sug.vehicles || []).some((v) => v.spaet)) return nein("keine Nachrücker");
    const in1 = o.waterInput(sug);
    if (!in1 || !(in1.sources || []).length) return nein("keine Entnahmestelle");
    const r1 = o.runWater(in1);
    if (!r1.plan.sources.length) return nein("keine nutzbare Entnahmestelle");
    const v1 = erstVersorgung(r1);
    const rZ = o.runWater(o.waterInput(o.compute({ ohneNachruecker: true })));
    // gebunden = Nachrücker, Flanke oder Reserve; Einsatzaufgaben (Stufe 1) und Grundschutz bleiben unberührt
    const gebunden = new Map((sug.vehicles || []).filter((v) => v.spaet || v.taskKind === "Flanke" || v.role === "Reserve").map((v) => [String(v.vehicleId), v.task]));
    const frei = rZ.plan.vehicles.filter((v) => v.role !== "reserve" && gebunden.has(v.id)).map((v) => v.id);
    if (!frei.length) return nein("kein Fahrzeug fehlt wegen der Nachrücker im Pendelverkehr");
    const sug2 = o.compute({ pendelReserve: new Set(frei) });
    const v2 = erstVersorgung(o.runWater(o.waterInput(sug2)));
    const zahlen = { vorher: v1, nachher: v2 };
    const frueher = v2.beckenMin !== null && (v1.beckenMin === null || v1.beckenMin - v2.beckenMin >= (o.minGewinnMin ?? 1));
    if (!frueher) return nein("Becken wird durch Freihalten nicht nennenswert früher bereit", zahlen);
    const trocken = (v) => (v.dryMin === null ? Infinity : v.dryMin);
    if (v2.unmetL > v1.unmetL && trocken(v2) < trocken(v1)) return nein("Freihalten verschlechtert die Versorgung der zuerst eingeplanten Fahrzeuge", zahlen);
    return { sug: sug2, info: { angewendet: true, grund: "", fahrzeuge: frei, ...zahlen } };
  }

  const Rollen = { BEREICH_LABEL, STUFE_LABEL, stufeOf, assign, rolleOf, waterExclude, erstVersorgung, mitPendelVorrang };
  root.Rollen = Rollen;
  if (typeof module !== "undefined" && module.exports) module.exports = Rollen;
})(typeof globalThis !== "undefined" ? globalThis : this);
