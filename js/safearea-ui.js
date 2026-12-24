/*
 * Darstellung des Moduls "Safe Areas und Fluchtwege".
 *
 *  - eigene Kartenebene „Safe Areas“ (Flächen mit Status-Farbe, einbeschriebener Sicherheitskreis,
 *    Beschriftung) und „Fluchtwege“ (Linien mit Richtungspfeilen zur Fläche)
 *  - Legende
 *  - Tabelle in der Seitenleiste (Flächen, Fluchtwege/Warnungen)
 *
 * Reine Anzeige: keine Rechnung, keine Modellentscheidung. Tag-/Nachtmodus über die CSS-Variablen
 * der App (css/safearea.css), große Bedienelemente (Tablet).
 */
(function (root) {
  const SA = () => root.SafeArea;

  const STATUS = {
    geeignet:   { label: "geeignet",           color: "#1d6b3a", fill: "#2e9e57", cls: "ok" },
    bedingt:    { label: "bedingt geeignet",   color: "#8a6100", fill: "#e8b923", cls: "cond" },
    ungeeignet: { label: "ungeeignet",         color: "#9c1c13", fill: "#c0392b", cls: "bad" },
  };
  const WARN = {
    ok:       { label: "Rückzug gesichert", cls: "ok" },
    knapp:    { label: "knapp",             cls: "cond" },
    kritisch: { label: "WARNUNG",           cls: "bad" },
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, d = 0) => (Number.isFinite(v) ? Number(v).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }) : "–");
  const mins = (v) => (Number.isFinite(v) ? `${Math.round(v)} min` : "–");

  /** Symbol und Klasse je Status am Fahrzeugmarker (0.9.2, Punkt B). Nicht allein über Farbe:
   *  gefülltes Dreieck = kritisch, hohles Dreieck = knapp, kein Symbol = unauffällig. */
  const MARK = {
    kritisch: { cls: "sa-krit", sym: "▲", symLabel: "gefülltes Dreieck", short: "Rückzug nicht gesichert" },
    knapp: { cls: "sa-knapp", sym: "△", symLabel: "hohles Dreieck", short: "Rückzug knapp" },
  };
  const NO_OSM_TEXT = "Rückzug nicht gesichert – keine OSM-Daten geladen: als Rückzugsfläche ist nur die bereits abgebrannte Fläche bekannt, und der Weg dorthin führt in der Regel durch die Feuerfront. Das ist ein DATENPROBLEM, kein taktisches Ergebnis.";

  /**
   * Status, Symbol und Tooltip-Text für den Fahrzeugmarker eines Standorts (0.9.2, Punkt B).
   * Reine Anzeige: liest nur das vorhandene Ergebnis von SafeArea.plan(), rechnet nichts nach.
   * @param res Ergebnis von SafeArea.plan() (oder null)
   * @param positionId Id des Standorts (= v.id der Fahrzeugvorschläge)
   * @returns {null|{status, cls, sym, symLabel, short, lines: string[], noOsm: boolean}}
   */
  function markerStatus(res, positionId) {
    if (!res) return null;
    const w = (res.warnings || []).find((x) => x.positionId === positionId);
    if (!w || !MARK[w.status]) return null;
    const m = MARK[w.status];
    const area = w.areaId ? (res.areas || []).find((a) => a.id === w.areaId) : null;
    const route = (res.routes || []).find((r) => r.positionId === positionId);
    const best = route && (route.fahrzeug || route.fuss);
    const noOsm = !(res.meta && res.meta.osm);
    const lines = [`Rückzug: ${m.short} (${w.status})`];
    lines.push(area
      ? `Rechenweg: Flammenlänge ${num(area.flameM, 1)} m, Soll-Radius ${num(area.requiredRM)} m (freier Radius ${num(area.inscribedRM)} m), nächste Fläche ${area.typLabel} ${num(area.areaHa, 1)} ha`
      : `Rechenweg: keine erreichbare Rückzugsfläche – Flammenlänge und Soll-Radius ohne Bezugsfläche`);
    lines.push(`Laufzeit ${best ? (best.atArea ? "0 min (Standort liegt in der Fläche)" : `${mins(best.timeMin)} ${best.mode === "fuss" ? "zu Fuß" : "mit Fahrzeug"}, ${num(best.lengthM)} m`) : w.blocked ? "kein Weg ohne Feuer" : "kein Weg gefunden"}`
      + `; „möglich“-Front am Standort ${mins(w.frontMin)}${best && !best.atArea ? `, am Weg ${mins(w.routeFreeMin)}` : ""}; Puffer ${w.bufferMin} min; Reserve ${Number.isFinite(w.reserveMin) ? `${Math.round(w.reserveMin)} min` : "–"}`);
    if (noOsm) lines.push(NO_OSM_TEXT);
    return { status: w.status, cls: m.cls, sym: m.sym, symLabel: m.symLabel, short: m.short, lines, noOsm };
  }

  /**
   * Erzeugt die Kartenebenen und die Seitenleisten-Ausgabe.
   * @param opt {map, L, layerControl?, panelEl?, legendEl?, onDismiss?, onFocus?, declutter?}
   *   declutter: Funktion des Wirts, die überlappende Kartenbeschriftungen entzerrt. In der App ist
   *   das scheduleDeclutter() aus js/app.js (declutterLabels); dieses Modul bringt BEWUSST keine
   *   zweite Lösung mit, sondern meldet sich nach jedem Zeichnen bei der vorhandenen an.
   *   Dazu muss in app.js die Auswahl-Klasse ".sa-label" in LABEL_SEL stehen. (Bis 0.9.1 stand dort
   *   zusätzlich ".sa-warnbadge"; das Warnschild ist seit 0.9.2 entfallen, siehe markerStatus().)
   * @returns {render(res, grid), layers, destroy()}
   */
  function create(opt) {
    const { map, L } = opt;
    const declutter = typeof opt.declutter === "function" ? opt.declutter : null;
    const areaLayer = L.layerGroup();
    const routeLayer = L.layerGroup();
    if (opt.show !== false) { areaLayer.addTo(map); routeLayer.addTo(map); }
    if (opt.layerControl) {
      opt.layerControl.addOverlay(areaLayer, "Safe Areas");
      opt.layerControl.addOverlay(routeLayer, "Fluchtwege");
    }
    let last = null, lastGrid = null;
    if (declutter) map.on("zoomend moveend", declutter);

    function legendHtml() {
      return `<div class="sa-lg">
        <div class="sa-lg-title">Rückzugsflächen und Fluchtwege</div>
        <div class="sa-lg-row"><span class="sa-sw ok"></span><span>geeignet (Soll-Radius erfüllt)</span></div>
        <div class="sa-lg-row"><span class="sa-sw cond"></span><span>bedingt geeignet (Begründung in der Tabelle)</span></div>
        <div class="sa-lg-row"><span class="sa-sw bad"></span><span>ungeeignet (zu klein)</span></div>
        <div class="sa-lg-row"><span class="sa-sw circ"></span><span>Sicherheitskreis (Soll-Radius)</span></div>
        <div class="sa-lg-row"><span class="sa-sw route"></span><span>Fluchtweg Fahrzeug (Pfeil = Richtung)</span></div>
        <div class="sa-lg-row"><span class="sa-sw routefoot"></span><span>Fluchtweg zu Fuß</span></div>
        <div class="sa-lg-row"><span class="sa-sw mk krit">▲</span><span>Fahrzeugmarker: Rückzug nicht gesichert (kritisch)</span></div>
        <div class="sa-lg-row"><span class="sa-sw mk knapp">△</span><span>Fahrzeugmarker: Rückzug knapp</span></div>
        <div class="sa-lg-note">Fluchtwege sind gegen die „möglich“-Front geprüft. Wo jeder Weg durch das Feuer führt, ist keine Linie gezeichnet. Flammenlänge nach Byram (1959), Soll-Radius nach Butler &amp; Cohen (1998) mit Hang-/Windzuschlag (Annahme). Vorschlag, keine Anordnung.</div>
      </div>`;
    }

    /** Pfeilspitzen entlang einer Linie (Richtung zur Fläche). */
    function arrows(latlngs, color, weight) {
      const out = [];
      const pts = latlngs;
      if (pts.length < 2) return out;
      // Pfeile in gleichmäßigem Abstand: alle n Punkte, mindestens einer am Ende
      const step = Math.max(1, Math.floor(pts.length / 5));
      for (let i = step; i < pts.length; i += step) {
        const a = pts[i - 1], b = pts[i];
        const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        out.push(L.marker(b, {
          interactive: false, keyboard: false,
          icon: L.divIcon({
            className: "", iconSize: null, iconAnchor: [8, 8],
            html: `<span class="sa-arrow" style="--sa-arrow-color:${color};transform:rotate(${(90 - ang).toFixed(1)}deg)"></span>`,
          }),
        }));
      }
      return out;
    }

    function render(res, grid) {
      last = res; lastGrid = grid;
      areaLayer.clearLayers(); routeLayer.clearLayers();
      if (opt.legendEl) opt.legendEl.innerHTML = legendHtml();
      if (!res) { if (opt.panelEl) opt.panelEl.innerHTML = ""; return; }

      // --- Flächen
      for (const a of res.areas) {
        const st = STATUS[a.status];
        const rings = SA().areaRings(grid, a);
        const dim = a.dismissed;
        for (const r of rings) {
          L.polygon(r, {
            className: `sa-area ${st.cls}${dim ? " dismissed" : ""}`,
            color: st.color, weight: dim ? 1 : 3, opacity: dim ? 0.5 : 0.95,
            fillColor: st.fill, fillOpacity: dim ? 0.06 : 0.22,
            dashArray: dim ? "4 6" : null, interactive: true,
          }).bindTooltip(`<b>${esc(a.typLabel)}</b> – ${esc(st.label)}<br>${esc(a.reason)}`, { sticky: true }).addTo(areaLayer);
        }
        if (!dim) {
          L.circle([a.lat, a.lon], {
            radius: a.requiredRM, className: "sa-circle", color: st.color,
            weight: 2, dashArray: "6 5", fill: false, interactive: false,
          }).addTo(areaLayer);
        }
        L.marker([a.lat, a.lon], {
          interactive: false, keyboard: false,
          icon: L.divIcon({
            className: "", iconSize: null, iconAnchor: [36, 12],
            html: `<span class="sa-label ${st.cls}${dim ? " dismissed" : ""}">${esc(a.typLabel)} · ${num(a.areaHa, 1)} ha · r ${num(a.inscribedRM)}/${num(a.requiredRM)} m</span>`,
          }),
        }).addTo(areaLayer);
      }

      // --- Fluchtwege
      const warnOf = new Map(res.warnings.map((w) => [w.positionId, w]));
      for (const r of res.routes) {
        const w = warnOf.get(r.positionId);
        const crit = w && w.status !== "ok";
        const best = r.fahrzeug || r.fuss;
        if (best && !best.atArea) {
          const color = crit ? "#9c1c13" : best.mode === "fuss" ? "#6a1b9a" : "#0b4f8a";
          L.polyline(best.latlngs, {
            className: `sa-route ${best.mode}${crit ? " crit" : ""}`, color,
            weight: crit ? 6 : 4, opacity: 0.95, dashArray: best.mode === "fuss" ? "8 6" : null,
          }).bindTooltip(`${esc(r.label || r.positionId)}: Fluchtweg ${best.mode === "fuss" ? "zu Fuß" : "mit Fahrzeug"} ${mins(best.timeMin)}, ${num(best.lengthM)} m, ${Number.isFinite(best.closeMin) ? `Feuer am Weg ab ${SA().fmtMin(best.closeMin)}` : "Weg bleibt im Prognosezeitraum frei"}`, { sticky: true }).addTo(routeLayer);
          for (const m of arrows(best.latlngs, color)) m.addTo(routeLayer);
        }
        // 0.9.2 (Festlegung Auftraggeber 01.12.2026, Punkt B): KEIN eigenes Warnschild mehr auf der
        // Karte. Der Status hängt jetzt am Fahrzeugmarker selbst (roter Rand + Symbol, siehe
        // markerStatus() und css/safearea.css). Grund: ohne OSM-Daten findet die App nur EINE
        // Rückzugsfläche (die abgebrannte Fläche) und fast jeder Standort wird „kritisch“ –
        // dreizehn Schilder deckten die Karte zu. Die Rechnung ist unverändert.
      }

      if (opt.panelEl) renderPanel(res);
      if (declutter) declutter();
    }

    function renderPanel(res) {
      const h = [];
      // Jeder Standort bleibt einzeln aufgeführt; eine wortgleiche Begründung steht nur einmal darüber (0.9.12)
      const liste = (ws) => SA().groupWarnings(ws).map((g) => (g.labels.length > 1
        ? `<p class="sa-group">${esc(g.text)} Das gilt für ${g.labels.length} Standorte:</p><ul>${g.labels.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`
        : `<ul><li>${esc(g.labels[0])}: ${esc(g.text)}</li></ul>`)).join("");
      // 0.9.14: Der Satz „nur Fußweg“ betrifft oft viele Standorte. Er steht einmal darüber, je Standort nur Zeit und Frist.
      const fussListe = (ws) => {
        const f = ws.filter((w) => w.footOnly), rest = ws.filter((w) => !w.footOnly);
        const frist = (w) => (Number.isFinite(w.reserveMin) ? `Aufbruch bis ${SA().fmtMin(w.reserveMin)}` : "im Prognosezeitraum frei");
        return `${rest.length ? liste(rest) : ""}${f.length ? `<p class="sa-group">Kein befahrbarer Weg zu einer Rückzugsfläche, nur zu Fuß (Fahrzeug bleibt stehen). Das gilt für ${f.length} Standort(e):</p><ul>${f.map((w) => `<li>${esc(w.label || w.positionId)}: ca. ${Math.round(w.escapeMin)} min zu Fuß, ${frist(w)}</li>`).join("")}</ul>` : ""}`;
      };
      const crit = res.warnings.filter((w) => w.status === "kritisch");
      const tight = res.warnings.filter((w) => w.status === "knapp");
      // 0.9.2 Punkt B: Sammelhinweis statt dreizehn Kartenschilder. Der GRUND steht hier und am
      // Marker-Tooltip, nicht nur unter „Hinweise und Grenzen“: ohne OSM-Daten ist eine Häufung
      // kritischer Standorte ein Datenproblem, kein taktisches Ergebnis.
      if ((crit.length || tight.length) && !(res.meta && res.meta.osm)) {
        h.push(`<div class="sa-msg bad" role="alert" id="sa-noosm"><b>${esc(NO_OSM_TEXT)}</b>
          Deshalb sind ${crit.length + tight.length} von ${res.warnings.length} Standorten als kritisch oder knapp gekennzeichnet.
          OSM-Daten im Reiter „Lage“ laden; danach neu bewerten.</div>`);
      }
      if (crit.length) {
        h.push(`<div class="sa-msg bad" role="alert"><b>Rückzug nicht gesichert bei ${crit.length} Standort(en).</b>
          Am Fahrzeugmarker: roter Rand und gefülltes Dreieck ▲.${liste(crit)}</div>`);
      }
      if (tight.length) {
        h.push(`<div class="sa-msg cond"><b>Knapp bei ${tight.length} Standort(en).</b>
          Am Fahrzeugmarker: gestrichelter Rand und hohles Dreieck △.${fussListe(tight)}</div>`);
      }

      h.push(`<h3 class="sa-h">Rückzugsflächen (${res.areas.filter((a) => !a.dismissed).length} von ${res.allAreaCount})</h3>`);
      // Spalten bewusst knapp: in der App ist die Seitenleiste 360–440 px breit. Größe und Flammenlänge
      // stehen in der Begründungszeile darunter, seit 0.9.12 auch der Knopf „verwerfen“: als vierte Spalte
      // ragte er am Schreibtisch 10 px, auf dem Handy bis zu 68 px aus der Leiste.
      h.push(`<div class="sa-tablewrap"><table class="sa-table areas"><thead><tr>
        <th>Fläche</th><th>Status</th><th class="num">Radius<br>frei / Soll</th></tr></thead><tbody>`);
      for (const a of res.areas) {
        const st = STATUS[a.status];
        const zu = a.drivable === 2 ? "Zufahrt über eine Straße (OSM)." : a.drivable === 1 ? "Zufahrt über einen Weg (OSM), Befahrbarkeit prüfen." : "";
        h.push(`<tr class="sa-main${a.dismissed ? " sa-dismissed" : ""}" data-sa-row="${esc(a.id)}">
          <td><button type="button" class="sa-link" data-sa-focus="${esc(a.id)}">${esc(a.typLabel)}</button></td>
          <td><span class="sa-badge ${st.cls}">${esc(st.label)}</span></td>
          <td class="num">${num(a.inscribedRM)} / <b>${num(a.requiredRM)}</b> m</td>
        </tr>
        <tr class="sa-why${a.dismissed ? " sa-dismissed" : ""}"><td colspan="3"><button type="button" class="sa-btn small" data-sa-dismiss="${esc(a.id)}">${a.dismissed ? "aufnehmen" : "verwerfen"}</button>${esc(a.reason)} ${esc(zu)}
          ${a.hinweise.length ? `<ul class="sa-hints">${a.hinweise.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          <span class="sa-sub">Größe ${num(a.areaHa, 1)} ha, Flammenlänge ${num(a.flameM, 1)} m, Randbrennstoff ${esc(a.edgeClass || "–")}, Hang ${num(100 * a.slopeTan)} %, Wind ${num(a.windKmh)} km/h, Faktor Δ ${num(a.delta, 1)} · ${esc(a.id)}</span></td></tr>`);
      }
      h.push(`</tbody></table></div>`);

      // Im Ausdruck steht der Rückzug je Fahrzeug in der Einsatzübersicht (js/app.js, druckUebersicht)
      h.push(`<h3 class="sa-h nur-schirm">Fluchtwege je Fahrzeug</h3>`);
      h.push(`<div class="sa-tablewrap nur-schirm"><table class="sa-table routes"><thead><tr>
        <th>Aufgabe</th><th class="num">Flucht (min)<br>Fahrz. / Fuß</th>
        <th class="num">Feuer ab (min)<br>Ort / Weg</th><th class="num">Reserve</th></tr></thead><tbody>`);
      // Vier statt fünf Spalten (0.9.12): in der Seitenleiste (360–440 px) und auf dem Handy war „Reserve“ abgeschnitten
      const zahl = (v) => (Number.isFinite(v) ? Math.round(v) : "–");
      const dauer = (leg) => (leg ? (leg.atArea ? 0 : zahl(leg.timeMin)) : "–");
      for (const r of res.routes) {
        const w = res.warnings.find((x) => x.positionId === r.positionId) || {};
        const cls = WARN[w.status] ? WARN[w.status].cls : "";
        const best = r.fahrzeug || r.fuss;
        h.push(`<tr class="sa-main">
          <td><b>${esc(r.label || r.positionId)}</b><br><span class="sa-sub">${esc(r.vehicleId || "")}</span></td>
          <td class="num">${dauer(r.fahrzeug)} / ${dauer(r.fuss)}</td>
          <td class="num">${zahl(w.frontMin)} / ${best && !best.atArea ? zahl(w.routeFreeMin) : "–"}</td>
          <td class="num"><span class="sa-badge ${cls}">${Number.isFinite(w.reserveMin) ? `${Math.round(w.reserveMin)} min` : w.status === "ok" ? "offen" : "–"}</span></td>
        </tr>
        <tr class="sa-why"><td colspan="4">${esc(w.text || "")}${best ? ` <span class="sa-sub">Ziel: ${esc(best.area ? best.area.typLabel : "–")}, Strecke ${num(best.lengthM)} m, Anstieg ${num(best.ascentM)} m.</span>` : ""}</td></tr>`);
      }
      h.push(`</tbody></table></div>`);

      if (res.notes.length) {
        h.push(`<h3 class="sa-h">Hinweise und Grenzen</h3><ul class="sa-notes">${res.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
      }
      h.push(`<p class="sa-sub">„Feuer ab“ und „Reserve“ zählen ab Prognosebeginn; Reserve = spätester Aufbruch. Ein Weg gilt als gesperrt, sobald die „möglich“-Front eine Zelle neben ihm erreicht (25 m).
        Sicherheitspuffer ${res.params.bufferMin} min, Reaktionszeit ${res.params.reactionMin} min, Fahrzeug ${res.params.roadKmh}/${res.params.trackKmh} km/h (Straße/Weg) – alles Annahmen, siehe ASSUMPTIONS.md. Rechenzeit ${res.durationMs} ms.</p>`);
      opt.panelEl.innerHTML = h.join("");

      for (const b of opt.panelEl.querySelectorAll("[data-sa-dismiss]")) {
        b.onclick = () => opt.onDismiss && opt.onDismiss(b.getAttribute("data-sa-dismiss"));
      }
      for (const b of opt.panelEl.querySelectorAll("[data-sa-focus]")) {
        b.onclick = () => {
          const a = res.areas.find((x) => x.id === b.getAttribute("data-sa-focus"));
          if (!a) return;
          if (opt.onFocus) opt.onFocus(a);
          else map.setView([a.lat, a.lon], Math.max(map.getZoom(), 15));
        };
      }
    }

    return {
      render, layers: { areaLayer, routeLayer }, legendHtml,
      redraw: () => render(last, lastGrid),
      destroy() { if (declutter) map.off("zoomend moveend", declutter); areaLayer.remove(); routeLayer.remove(); },
    };
  }

  const SafeAreaUI = { create, STATUS, WARN, MARK, markerStatus, NO_OSM_TEXT };
  root.SafeAreaUI = SafeAreaUI;
  if (typeof module !== "undefined" && module.exports) module.exports = SafeAreaUI;
})(typeof globalThis !== "undefined" ? globalThis : this);
