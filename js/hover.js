/*
 * js/hover.js — Hover-Fenster der Karte („Kartenauskunft“), Version 0.9.3, Punkt A.
 *
 * ANLASS (Nutzermeldung 05.12.2026): „Wenn ich die Maus auf ein Fahrzeug setze erscheint das graue
 * Fenster, dieses ist aber oft durch andere Fenster verdeckt.“
 *
 * GEMESSENE URSACHE (Chromium, 1280 x 800, Lage mit 150 Fahrzeugen):
 *   - Das Hover-Fenster ist ein Leaflet-Tooltip (.leaflet-tooltip) im Pane .leaflet-tooltip-pane
 *     mit z-index 650.
 *   - Dieses Pane liegt in .leaflet-map-pane. Leaflet setzt dort dauerhaft ein transform
 *     (translate3d), und ein transform erzeugt einen eigenen Stapelkontext. Die z-index-Werte
 *     ALLER Panes (Kacheln 200 … Popup 700) gelten deshalb nur INNERHALB der Karte; nach außen
 *     tritt die gesamte Karte mit z-index 400 auf.
 *   - Die Bedienfelder liegen im selben Stapelkontext wie .leaflet-map-pane, aber höher:
 *     Legende 700, Werkzeugleiste 800 (1001 bei offener Trefferliste), Kartenhinweis 800,
 *     Leaflet-Bedienelemente (Zoom, Maßstab, Windfeld .wb-wind) 1000, Modale Dialoge 2000.
 *     Jedes dieser Felder überdeckt das Hover-Fenster.
 *   - Zusätzlich: Leaflet setzt am Tooltip opacity 0.9 (Standardwert der Option) und
 *     white-space: nowrap. Daher der halbtransparente Eindruck und Fenster von über 900 px
 *     Breite, die in einem 840 px breiten Kartenfenster links und rechts hinausliefen
 *     (gemessen: Fenster von x = −497 bis x = 442 bei Kartenfenster x = 0 bis 840).
 *
 * LÖSUNG: Ein EIGENES Fenster, das nicht in den Leaflet-Panes hängt, sondern direkt im
 * Kartencontainer (#map, z-index auto). Es trägt z-index 1200 und liegt damit über allen Panes,
 * über Legende, Werkzeugleiste und Windfeld, aber unter den modalen Dialogen (2000).
 * Ein eigener Pane (map.createPane) würde NICHT genügen: er läge wieder in .leaflet-map-pane.
 *
 * Die Leaflet-Tooltips bleiben als einzige Quelle des Textes erhalten (bindTooltip, getTooltip,
 * sticky, Inhalt). Dieses Modul fängt „tooltipopen“ ab, versteckt Leaflets eigenes Fenster und
 * zeigt denselben Inhalt im eigenen Fenster an – mit eigener Positionsrechnung gegen die
 * Bounding-Box des Kartencontainers.
 *
 * Dauerhafte Beschriftungen (permanent: true, z. B. die Rettungspunkt-Nummern) bleiben
 * unberührt: sie sind Kartenbeschriftung, nicht Auskunft, und müssen mit der Karte wandern.
 */
(function (root) {
  "use strict";

  const PAD = 8;   // Mindestabstand zum Rand des Kartenfensters
  const GAP = 12;  // Abstand zum Marker, zu dem das Fenster gehört

  function rectOf(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }
  function clamp(v, lo, hi) { return hi < lo ? lo : Math.min(Math.max(v, lo), hi); }
  function overlaps(a, b) { return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }

  /**
   * opt: { map, container? }
   * Rückgabe: { el, open(html, anchor), close(), isOpen(), place(), destroy() }
   */
  function create(opt) {
    const map = opt.map;
    const host = opt.container || map.getContainer();
    const doc = host.ownerDocument;

    const box = doc.createElement("div");
    box.className = "wb-hover";
    // Der Inhalt steht vollständig auch in der Seitenleiste (Fahrzeugkarte, Hinweise). Das Fenster
    // ist eine reine Maus-Auskunft und wird deshalb nicht zusätzlich vorgelesen.
    box.setAttribute("aria-hidden", "true");
    box.hidden = true;
    host.appendChild(box);

    let open = null;              // { tooltip, layer, sticky }
    let ptr = null;               // letzte Zeigerposition in Fensterkoordinaten
    let pending = false;

    function onPointer(e) {
      ptr = { x: e.clientX, y: e.clientY };
      if (open && !pending) {
        pending = true;
        (root.requestAnimationFrame || ((f) => setTimeout(f, 16)))(() => { pending = false; if (open) place(); });
      }
    }
    host.addEventListener("pointermove", onPointer, true);
    host.addEventListener("mousemove", onPointer, true);

    /**
     * Bezugsfläche, neben die das Fenster gelegt wird. Für Marker ist das das Marker-Element
     * selbst (damit Fahrzeug UND Mauszeiger frei bleiben), sonst die Zeigerposition.
     * Flächen und Linien (sticky-Tooltips) haben absichtlich KEINE Elementfläche: ihr
     * Begrenzungsrechteck umfasst die ganze Geometrie, das Fenster landete sonst weit weg.
     */
    function anchorRect() {
      const l = open && open.layer;
      if (l && l._icon && l._icon.getBoundingClientRect) {
        const r = rectOf(l._icon);
        if (r.width > 0 && r.height > 0) return r;
      }
      if (ptr) return { left: ptr.x - 3, top: ptr.y - 3, right: ptr.x + 3, bottom: ptr.y + 3, width: 6, height: 6 };
      // programmatisch geöffnet (ohne Zeiger): Mittelpunkt des Tooltips
      try {
        const ll = open && open.tooltip && open.tooltip.getLatLng && open.tooltip.getLatLng();
        if (ll) {
          const p = map.latLngToContainerPoint(ll), m = rectOf(host);
          return { left: m.left + p.x - 3, top: m.top + p.y - 3, right: m.left + p.x + 3, bottom: m.top + p.y + 3, width: 6, height: 6 };
        }
      } catch { /* ohne Position: Kartenmitte */ }
      const m = rectOf(host);
      const x = m.left + m.width / 2, y = m.top + m.height / 2;
      return { left: x - 3, top: y - 3, right: x + 3, bottom: y + 3, width: 6, height: 6 };
    }

    /**
     * Positionsrechnung gegen die Bounding-Box des Kartencontainers: vier Kandidaten
     * (rechts, links, unten, oben), jeweils in die Karte hineingeschoben. Genommen wird der
     * erste, der die Bezugsfläche (Marker + Zeiger) nicht überdeckt.
     */
    function place() {
      if (!open) return;
      const m = rectOf(host);
      const a = anchorRect();
      const w = box.offsetWidth, h = box.offsetHeight;
      const minX = m.left + PAD, maxX = m.right - PAD - w;
      const minY = m.top + PAD, maxY = m.bottom - PAD - h;
      const cx = (a.left + a.right) / 2;
      const cands = [
        [a.right + GAP, a.top - 4],
        [a.left - GAP - w, a.top - 4],
        [cx - w / 2, a.bottom + GAP],
        [cx - w / 2, a.top - GAP - h],
      ];
      let x = clamp(cands[0][0], minX, maxX), y = clamp(cands[0][1], minY, maxY);
      for (const [x0, y0] of cands) {
        const cxx = clamp(x0, minX, maxX), cyy = clamp(y0, minY, maxY);
        if (!overlaps({ left: cxx, top: cyy, right: cxx + w, bottom: cyy + h }, a)) { x = cxx; y = cyy; break; }
      }
      box.style.left = `${Math.round(x - m.left)}px`;
      box.style.top = `${Math.round(y - m.top)}px`;
    }

    function setContent(tt) {
      box.textContent = "";
      const el = tt && tt.getElement && tt.getElement();
      if (el) { box.innerHTML = el.innerHTML; return; }
      let c = tt && tt.getContent && tt.getContent();
      if (typeof c === "function") c = c(open && open.layer);
      if (c == null) return;
      if (typeof c === "string") box.innerHTML = c;
      else if (c.nodeType) box.appendChild(c.cloneNode(true));
      else box.textContent = String(c);
    }

    /**
     * Nichts still abschneiden (0.9.12). Passt der Text nicht in die Karte (große Fahrzeuggruppe, Handy im Querformat),
     * wird das Fenster breiter und kleiner beschriftet (Klasse „eng“). Reicht das nicht, fallen ganze Zeilen am Ende
     * weg, und das Fenster sagt es.
     */
    function fit() {
      const zuHoch = () => box.scrollHeight > box.clientHeight + 1;
      box.classList.remove("eng");
      if (!zuHoch()) return;
      box.classList.add("eng");
      if (!zuHoch()) return;
      const rest = doc.createElement("div");
      rest.className = "wb-hover-rest";
      rest.textContent = "… gekürzt. Vollständig in der Seitenleiste.";
      box.appendChild(rest);
      while (zuHoch() && rest.previousSibling) {
        for (let n = rest.previousSibling, ende = false; n && !ende;) { const vor = n.previousSibling; ende = n.nodeName === "BR"; n.remove(); n = vor; }
      }
    }

    function openFor(tt, layer) {
      const el = tt.getElement && tt.getElement();
      if (el) el.classList.add("wb-hover-src"); // Leaflets eigenes Fenster bleibt unsichtbar
      open = { tooltip: tt, layer: layer || null, sticky: !!(tt.options && tt.options.sticky) };
      setContent(tt);
      box.hidden = false;
      fit();
      place();
    }
    function close() { open = null; box.hidden = true; box.textContent = ""; }

    function onOpen(e) {
      const tt = e && e.tooltip;
      if (!tt || (tt.options && tt.options.permanent)) return;
      const layer = tt._source || e.layer || e.propagatedFrom || null;
      // Leaflet feuert „tooltipopen“ zweimal (einmal an der Karte, einmal weitergegeben vom Layer).
      if (open && open.tooltip === tt) { if (layer && !open.layer) open.layer = layer; place(); return; }
      openFor(tt, layer);
    }
    function onClose(e) { if (open && e && e.tooltip === open.tooltip) close(); }
    function onMove() { if (open) place(); }

    map.on("tooltipopen", onOpen);
    map.on("tooltipclose", onClose);
    map.on("move zoom viewreset resize", onMove);

    return {
      el: box,
      isOpen() { return !!open; },
      place,
      close,
      /** Nur für Prüfungen: Inhalt des offenen Fensters als Text. */
      text() { return box.hidden ? "" : box.innerText; },
      destroy() {
        map.off("tooltipopen", onOpen); map.off("tooltipclose", onClose); map.off("move zoom viewreset resize", onMove);
        host.removeEventListener("pointermove", onPointer, true);
        host.removeEventListener("mousemove", onPointer, true);
        if (box.parentNode) box.parentNode.removeChild(box);
      },
    };
  }

  root.WbHover = { create, PAD, GAP };
})(window);
