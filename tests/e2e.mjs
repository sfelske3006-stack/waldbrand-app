// End-to-End-Test mit Playwright (Chromium). Start: npm run e2e  (Server wird selbst gestartet)
// Externe Dienste (Kacheln, Open-Meteo, Overpass) werden im Test bewusst blockiert und
// durch Beispielwetter bzw. synthetische OSM-Testdaten ersetzt.
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const ownRequests = [];
/*
 * 0.9.4 (E): Screenshots. Bis 0.9.3 schrieb JEDER Lauf docs/*.png als 24-Bit-PNG neu (4,8 MB → 17,8 MB);
 * das musste nach jedem Lauf von Hand zurückgesetzt werden und rutschte mehrfach fast ins Repo.
 * Jetzt:
 *   - Standardlauf: Screenshots in ein frisches Verzeichnis unter dem System-Temp (Pfad wird
 *     ausgegeben), docs/ bleibt unberührt.
 *   - UPDATE_DOCS=1: Screenshots nach docs/, danach automatisch tools/quantize-docs-png.mjs
 *     (256 Farben, braucht Python 3 mit Pillow).
 *   - SHOT_DIR=<Verzeichnis>: Screenshots dorthin (wie bisher).
 * Am Ende prüft der Lauf, dass keine versionierte Datei verändert wurde (außer docs/*.png bei
 * UPDATE_DOCS=1).
 */
const UPDATE_DOCS = process.env.UPDATE_DOCS === "1";
const OUT = UPDATE_DOCS ? path.join(root, "docs") : process.env.SHOT_DIR || fs.mkdtempSync(path.join(os.tmpdir(), "waldbrand-e2e-shots-"));
fs.mkdirSync(OUT, { recursive: true });
console.log(`Screenshots: ${OUT}${UPDATE_DOCS ? " (UPDATE_DOCS=1, werden danach quantisiert)" : ""}`);
// Zustand der versionierten Dateien vor dem Lauf (Änderungszeit + Größe). Ohne git (z. B. ZIP-Stand)
// entfällt die Prüfung mit Hinweis.
function versioniert() {
  try {
    const liste = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
    const m = new Map();
    for (const f of liste) { try { const st = fs.statSync(path.join(root, f)); m.set(f, `${st.mtimeMs}/${st.size}`); } catch { m.set(f, "fehlt"); } }
    const neu = execFileSync("git", ["ls-files", "-z", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
    return { m, neu: new Set(neu) };
  } catch { return null; }
}
const VORHER = versioniert();
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".bin": "application/octet-stream" };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(8099, r));

const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok, info }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? " – " + info : ""}`); };

// Synthetische OSM-Daten relativ zum Brandschwerpunkt (KEINE echten Daten)
function synthOsm(lat0, lon0) {
  const dy = (m) => m / 111195, dx = (m) => m / (111195 * Math.cos((lat0 * Math.PI) / 180));
  const pt = (x, y) => ({ lat: lat0 + dy(y), lon: lon0 + dx(x) });
  const rect = (x0, y0, x1, y1) => [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1), pt(x0, y0)];
  let id = 1;
  const way = (tags, geometry) => ({ type: "way", id: id++, tags, geometry });
  const els = [
    way({ landuse: "meadow" }, rect(-5000, -5000, 5000, 5000)),
    way({ landuse: "forest", leaf_type: "needleleaved" }, rect(-1500, -1200, 700, 1500)),
    way({ landuse: "forest", leaf_type: "broadleaved" }, rect(700, -1200, 1600, 1500)),
    way({ landuse: "residential", name: "Testsiedlung" }, rect(1900, 200, 2600, 1200)),
    way({ highway: "track", tracktype: "grade2" }, [pt(650, -2000), pt(700, 0), pt(750, 2500)]),
    way({ highway: "tertiary", name: "Teststraße" }, [pt(1750, -3000), pt(1750, 3000)]),
    way({ waterway: "stream", name: "Testbach" }, [pt(-2000, -800), pt(3000, -900)]),
    way({ highway: "residential" }, [pt(1750, 600), pt(2600, 600)]),
    way({ highway: "unclassified", name: "Westweg" }, [pt(-1200, -3000), pt(-1200, 3000)]),
    // v0.3: Weg quer zur Ausbreitung (Nordost) mit Abstand zur Front; der Weg bei x = 700 liegt zu nah
    way({ highway: "track", tracktype: "grade1", name: "Nordostweg" }, [pt(400, 2200), pt(1300, 1100), pt(2200, 0)]),
  ];
  for (let k = 0; k < 6; k++) els.push({ type: "way", id: id++, tags: { building: "house" }, center: pt(2000 + k * 80, 700) });
  els.push({ type: "node", id: id++, lat: pt(1760, 300).lat, lon: pt(1760, 300).lon, tags: { emergency: "fire_hydrant" } });
  els.push({ type: "node", id: id++, lat: pt(-300, -700).lat, lon: pt(-300, -700).lon, tags: { emergency: "suction_point" } });
  return { version: 0.6, osm3s: { timestamp_osm_base: "SYNTHETISCHE TESTDATEN" }, elements: els };
}

const browser = await chromium.launch();
const consoleErrors = [], blocked = new Set();
// Neue Seite mit blockierten externen Diensten; optional DGM-Dateien als fehlend (404) simulieren
async function newPage(opts = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: !!opts.touch });
  const pg = await c.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  pg.on("request", (r) => { const u = new URL(r.url()); if (u.hostname === "localhost") ownRequests.push(u.pathname + u.search); });
  await pg.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
      if (opts.noDem && /\/data\/dgm25\./.test(u.pathname)) return route.fulfill({ status: 404, body: "" });
      return route.continue();
    }
    blocked.add(u.hostname);
    return route.abort("blockedbyclient");
  });
  return pg;
}
async function ack(pg) {
  await pg.goto("http://localhost:8099/", { waitUntil: "load" });
  await pg.check("#chk-ack");
  await pg.click("#btn-ack");
}
const page = await newPage();

try {
  await page.goto("http://localhost:8099/", { waitUntil: "load" });
  check("Seite lädt, Pflichthinweis sichtbar", await page.locator(".warnbar").isVisible() && (await page.locator(".warnbar").innerText()).includes("Modellprognose, unvalidiert"));
  const hdr = await page.locator(".warnbar").innerText();
  check("Kopfzeile: TESTVERSION – nicht für den Einsatz + Versionsnummer", hdr.includes("TESTVERSION – nicht für den Einsatz") && hdr.includes(`Version ${VERSION}`) && await page.locator("#hdr-test").isVisible(), hdr.slice(0, 80));
  check("Modellgrenzen-Dialog erscheint", await page.locator("#modal-ack").isVisible());
  check("Bestätigen-Knopf erst nach Häkchen aktiv", await page.locator("#btn-ack").isDisabled());
  await page.check("#chk-ack");
  await page.click("#btn-ack");
  check("Dialog geschlossen", await page.locator("#modal-ack").isHidden());

  // Polygon per Touch/Maus zeichnen
  await page.click("#btn-draw");
  const box = await page.locator("#map").boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2 + 40;
  for (const [ox, oy] of [[-60, -40], [50, -50], [70, 30], [-40, 50]]) await page.mouse.click(cx + ox, cy + oy);
  await page.click("#btn-finish");
  const polyText = await page.locator("#poly-status").innerText();
  check("Polygon gezeichnet (4 Punkte)", polyText.includes("4 Punkten"), polyText.slice(0, 60));

  // Wetter: Open-Meteo im Test blockiert -> Fehlermeldung, dann Beispieldaten
  await page.click("#btn-wx");
  await page.waitForSelector("#wx-status .msg.err", { timeout: 25000 });
  check("Wetter-Abruf blockiert -> sichtbare Fehlermeldung", true, (await page.locator("#wx-status").innerText()).slice(0, 80));
  await page.click("#btn-wx-sample");
  check("Beispieldaten als solche markiert", (await page.locator("#wx-status").innerText()).includes("BEISPIELDATEN") && (await page.locator("#hdr-status").innerText()).includes("BEISPIELDATEN"));

  // Manuelle Überschreibung Wind
  await page.click("#wx-override summary");
  await page.fill("#ov-windKmh", "20");
  await page.locator("#ov-windKmh").dispatchEvent("change");
  check("Überschreibung gekennzeichnet", (await page.locator("#wx-table").innerText()).includes("20*"));

  // Lauf 1: ohne OSM (Ersatzbrennstoff)
  await page.selectOption("#sel-fuel", "nadelwald");
  let t0 = Date.now();
  await page.click("#btn-run");
  await page.waitForSelector("#results table", { timeout: 60000 });
  const tRun1 = (Date.now() - t0) / 1000;
  const res1 = await page.locator("#results").innerText();
  check("Prognose ohne OSM berechnet", /wahrscheinlich/i.test(res1) && /möglich/i.test(res1), `${tRun1.toFixed(1)} s`);
  check("Fallback sichtbar (keine Brennstoffkarte, Beispieldaten)", res1.includes("Keine Brennstoffkarte") && res1.includes("BEISPIELDATEN"));
  const demStatus = await page.locator("#dem-status").innerText();
  check("DGM geladen und angezeigt (Quelle, Lizenz)", demStatus.includes("DGM1 NRW") && demStatus.includes("dl-de/zero-2-0"), demStatus.slice(0, 90));
  check("Mit DGM: Gelände im Ergebnis, keine Hang-Warnung", res1.includes("Gelände: DGM1 NRW") && res1.includes("Gelände im Rechengebiet") && !res1.includes("Hangneigung nicht berücksichtigt"));
  check("Zeitstempel, Modellversion, Wetteralter angezeigt", res1.includes("Berechnet:") && res1.includes("Version") && res1.includes("Alter bei Rechnung"));
  check("Unsicherheitsband-Overlay auf Karte", (await page.locator(".wb-overlay, path.wb-contour").count()) >= 1 && (await page.locator(".hz-label").count()) >= 2);
  check("Prüfgrenze der Riegel (möglich bei Bereitschaft + Wirkzeit) als Linie", (await page.locator("path.wb-ready").count()) >= 1 && (await page.locator(".ready-label").count()) >= 1);
  check("Standard: Konturen (Flächen, Schraffur-Pattern, Referenzlinie), Hinweis Glättung", (await page.locator("path.wb-contour.wb-likely").count()) >= 1 && (await page.locator("path.wb-contour.wb-possible").count()) >= 1 && (await page.locator("path.wb-contour.wb-ref").count()) >= 1 &&
    (await page.locator("path.wb-possible").first().getAttribute("fill")).startsWith("url(#wb-hatch-") && (await page.locator("path.wb-ref").first().getAttribute("fill")) === "none" &&
    (await page.locator("#lg-note").innerText()).includes("geglättete Darstellung des 25-m-Rasters"));
  const sug1 = await page.locator("#suggestions").innerText();
  check("Vorschläge ohne OSM (geometrisch) erscheinen", sug1.includes("Abwehrlinie") && /Riegel|Bereitstellung/.test(sug1));

  // ---- 0.9.2 (B): Rückzugswarnung nur noch am Fahrzeugmarker (kein Schild .sa-warnbadge mehr).
  // Dieser Lauf hat KEINE OSM-Daten: als Rückzugsfläche ist nur die abgebrannte Fläche bekannt.
  // Wird sie verworfen, bleibt KEIN Fluchtziel – genau die Lage, in der bis 0.9.1 ein rotes Schild
  // je Standort die Karte zudeckte. Der Zustand wird danach wieder aufgenommen.
  // Seit 0.9.12 sind die Standorte schon vorher kritisch: Der Weg zur abgebrannten Fläche führt durch die Front.
  const lageB = () => page.evaluate(() => ({
    verworfen: window.__wb.state.saState.dismissed.length,
    standorte: window.__wb.safearea().warnings.map((w) => `${w.positionId}: ${w.status} ${w.text}`).sort(),
    marker: [...document.querySelectorAll("#map .veh-marker:not(.st-marker), #map .veh-group")].map((e) => `${e.textContent.trim()} ${e.classList.contains("sa-krit")} ${e.classList.contains("sa-knapp")}`).sort(),
  }));
  const vorB = await lageB();
  const bDismiss = await page.evaluate(async () => {
    const b = document.querySelector("#sa-panel [data-sa-dismiss]");
    if (!b) return null;
    const id = b.getAttribute("data-sa-dismiss");
    b.click();
    await new Promise((r) => setTimeout(r, 400));
    return id;
  });
  await page.waitForTimeout(400);
  const b092 = await page.evaluate(() => {
    const sa = window.__wb.safearea();
    const markers = [...document.querySelectorAll("#map .veh-marker:not(.st-marker), #map .veh-group")];
    return {
      schilder: document.querySelectorAll("#map .sa-warnbadge").length,
      krit: sa.warnings.filter((w) => w.status === "kritisch").length,
      knapp: sa.warnings.filter((w) => w.status === "knapp").length,
      warnungen: sa.warnings.length,
      markerKrit: markers.filter((e) => e.classList.contains("sa-krit")).length,
      markerKnapp: markers.filter((e) => e.classList.contains("sa-knapp")).length,
      symKrit: markers.filter((e) => e.classList.contains("sa-krit") && /▲/.test(e.textContent)).length,
      symKnapp: markers.filter((e) => e.classList.contains("sa-knapp") && /△/.test(e.textContent)).length,
      marker: markers.length,
      osmHinweis: (document.getElementById("sa-noosm")?.innerText || ""),
      seitenleiste: document.querySelector("#sa-panel")?.innerText || "",
      metaOsm: sa.meta.osm,
    };
  });
  check("0.9.2 (B): kein Warnschild mehr auf der Karte, Status stattdessen am Fahrzeugmarker (Rand + Symbol)",
    b092.schilder === 0 && b092.krit >= 1 && b092.markerKrit + b092.markerKnapp === b092.marker
    && b092.symKrit === b092.markerKrit && b092.symKnapp === b092.markerKnapp,
    `${b092.schilder} Schilder; ${b092.krit} kritisch / ${b092.knapp} knapp von ${b092.warnungen} Standorten; Marker ${b092.markerKrit} kritisch (${b092.symKrit} mit ▲) / ${b092.markerKnapp} knapp (${b092.symKnapp} mit △) von ${b092.marker}`);
  const tipB = await page.evaluate(async () => {
    const mk = [...document.querySelectorAll("#map .veh-marker.sa-krit, #map .veh-marker.sa-knapp, #map .veh-group.sa-krit, #map .veh-group.sa-knapp")][0];
    if (!mk) return "";
    const el = mk.closest(".leaflet-marker-icon");
    const m = window.__wb.map;
    let found = "";
    m.eachLayer((l) => { if (l.getElement && l.getElement() === el && l.getTooltip) found = l.getTooltip().getContent(); });
    return found;
  });
  check("0.9.2 (B): Tooltip am Marker trägt den Rechenweg (Rolle, Status, Front, Puffer, Reserve)",
    /Rolle/.test(tipB) && /Rückzug/.test(tipB) && /Rechenweg/.test(tipB) && /Front/.test(tipB) && /Puffer/.test(tipB) && /Reserve/.test(tipB),
    tipB.replace(/<br>/g, " / ").slice(0, 200));
  check("0.9.2 (B): ohne OSM-Daten nennt die Warnung den Grund (Datenproblem), nicht nur die Notizen",
    b092.metaOsm === false && /keine OSM-Daten geladen/.test(b092.osmHinweis) && /DATENPROBLEM/.test(b092.osmHinweis) && /keine OSM-Daten geladen/.test(tipB),
    b092.osmHinweis.slice(0, 160));
  check("0.9.2 (B): Seitenleiste führt alle betroffenen Standorte einzeln mit Begründung auf",
    (await page.locator("#sa-panel .sa-msg.bad li, #sa-panel .sa-msg.cond li").count()) === b092.krit + b092.knapp,
    `${await page.locator("#sa-panel .sa-msg.bad li, #sa-panel .sa-msg.cond li").count()} Einträge gegen ${b092.krit + b092.knapp} betroffene Standorte`);
  // ---- 0.9.4 (D): Warnmarker nie verdeckt. Sichtprüfung über elementFromPoint: Leaflet-Hüllen sind
  // durchlässig, sichtbare Inhalte und Tooltips treffbar gemacht (nicht interaktive Beschriftungen
  // haben sonst pointer-events: none und wären für elementFromPoint unsichtbar). Dazu die ECHTE
  // Zeigerprüfung am ▲ (Hover/Ziehen müssen das richtige Fahrzeug treffen) und ein künstlicher Fall:
  // eine nicht entflochtene Beschriftung (.gs-marker), südlich versetzt verankert, also mit höherem
  // Leaflet-z-index, über einen Warnmarker gelegt.
  const d094 = await page.evaluate(async () => {
    const m = window.__wb.map, c0 = m.getCenter(), z0 = m.getZoom();
    const st = document.createElement("style");
    st.textContent = "#map .leaflet-marker-icon{pointer-events:none!important}#map .leaflet-marker-icon *{pointer-events:auto!important}#map .leaflet-tooltip{pointer-events:auto!important}";
    const mapR = document.getElementById("map").getBoundingClientRect();
    const drin = (x, y) => x > mapR.left && x < mapR.right && y > mapR.top && y < mapR.bottom;
    const warn = () => [...document.querySelectorAll("#map .veh-marker.sa-krit,#map .veh-marker.sa-knapp,#map .veh-group.sa-krit,#map .veh-group.sa-knapp")];
    const out = { geprueft: 0, sicht: [], zeiger: [], aus: 0, zooms: [] };
    const pruefe = () => {
      for (const w of warn()) {
        if (w.classList.contains("wb-label-off")) out.aus++;
        const r = w.getBoundingClientRect(), s = (w.querySelector(".sa-mk") || w).getBoundingClientRect();
        for (const [x, y, art] of [[r.left + r.width / 2, r.top + r.height / 2, "Mitte"], [s.left + s.width / 2, s.top + s.height / 2, "Symbol"]]) {
          if (!drin(x, y)) continue;
          document.head.appendChild(st);
          const e = document.elementFromPoint(x, y);
          st.remove();
          if (!e || !e.closest(".leaflet-map-pane")) continue; // Bedienelement über der Karte, kein Kartenobjekt
          out.geprueft++;
          if (!w.contains(e)) out.sicht.push(`${w.textContent.slice(0, 14)} ${art}: ${e.className}`);
          if (art === "Symbol") { const p = document.elementFromPoint(x, y); if (p && p.closest(".leaflet-map-pane") && !w.contains(p)) out.zeiger.push(`${w.textContent.slice(0, 14)}: ${p.className}`); }
        }
      }
    };
    for (const dz of [-1, 0, 1, 2]) {
      m.setView(c0, z0 + dz, { animate: false });
      await new Promise((r) => setTimeout(r, 500));
      out.zooms.push(`${z0 + dz}:${warn().length}`);
      pruefe();
    }
    m.setView(c0, z0, { animate: false });
    await new Promise((r) => setTimeout(r, 500));
    // künstlicher Fall: Beschriftung 12 px südlich verankert, über dem ersten sichtbaren Warnmarker
    const w = warn().find((e) => { const r = e.getBoundingClientRect(); return drin(r.left + r.width / 2, r.top + r.height / 2); });
    let kuenstlich = "kein Warnmarker sichtbar";
    if (w) {
      const r = w.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const ll = m.containerPointToLatLng([x - mapR.left, y - mapR.top + 12]);
      const lab = L.marker(ll, { icon: L.divIcon({ className: "", html: '<span class="gs-marker" style="display:inline-block;width:160px;height:40px">GS TESTBESCHRIFTUNG</span>', iconSize: null, iconAnchor: [80, 32] }), interactive: false, keyboard: false }).addTo(m);
      await new Promise((r2) => setTimeout(r2, 200));
      const zLab = Number(lab.getElement().style.zIndex), zW = Number(w.closest(".leaflet-marker-icon").style.zIndex);
      document.head.appendChild(st);
      const e = document.elementFromPoint(x, y);
      st.remove();
      const ueber = lab.getElement().querySelector("span").getBoundingClientRect();
      kuenstlich = { warnOben: !!e && w.contains(e), ueberlappt: ueber.left < r.right && ueber.right > r.left && ueber.top < r.bottom && ueber.bottom > r.top, zLab, zW };
      lab.remove();
    }
    return { ...out, kuenstlich };
  });
  check("0.9.4 (D): Warnmarker liegen über allen Beschriftungen und Markern (Sicht- und Zeigerprüfung, Zoom −1…+2)",
    d094.geprueft >= 8 && d094.sicht.length === 0 && d094.zeiger.length === 0 && d094.aus === 0,
    `${d094.geprueft} Punkte geprüft (Zoom:Anzahl ${d094.zooms.join(" ")}); verdeckt ${d094.sicht.length} ${d094.sicht.slice(0, 2).join(" | ")}; Zeiger falsch ${d094.zeiger.length} ${d094.zeiger.slice(0, 2).join(" | ")}`);
  check("0.9.4 (D): künstlich darübergelegte Beschriftung mit höherem Leaflet-z verdeckt den Warnmarker nicht",
    d094.kuenstlich && d094.kuenstlich.warnOben === true && d094.kuenstlich.ueberlappt === true && d094.kuenstlich.zW > d094.kuenstlich.zLab,
    JSON.stringify(d094.kuenstlich));
  // Verworfene Fläche wieder aufnehmen: der Rest des Ablaufs rechnet mit dem ursprünglichen Zustand.
  if (bDismiss) {
    await page.evaluate(async (id) => { document.querySelector(`#sa-panel [data-sa-dismiss="${id}"]`)?.click(); await new Promise((r) => setTimeout(r, 400)); }, bDismiss);
    await page.waitForTimeout(400);
  }
  // Bis 0.9.11 stand hier „keine Warnmarker“: Ohne OSM-Daten galt jeder Weg quer durch das Feuer als „ok“.
  const nachB = await lageB();
  check("0.9.2 (B): Zustand nach dem Aufnehmen der Fläche wieder wie vorher (Bewertungen und Marker)",
    !!bDismiss && vorB.verworfen === 0 && vorB.standorte.length >= 1 && vorB.marker.length >= 1 && JSON.stringify(nachB) === JSON.stringify(vorB),
    `${nachB.standorte.length} Standorte, davon kritisch vorher ${vorB.standorte.filter((x) => /: kritisch /.test(x)).length}, nachher ${nachB.standorte.filter((x) => /: kritisch /.test(x)).length}; ${nachB.marker.length} Marker`);
  check("Geländewind im Ergebnis angegeben (aktiv)", res1.includes("Geländewind: aktiv"), (res1.match(/Geländewind:[^\n]*/) || [""])[0].slice(0, 120));
  check("Anfahrt je Fahrzeug in den Vorschlägen (geschätzt bzw. Vorgabe), Pflichtfahrzeuge, Grundschutz", /Anfahrt:/.test(sug1) && /Pflichtfahrzeug/.test(sug1) && /Grundschutz/.test(sug1) && /(geschätzt, kein Routing|Vorgabe)/.test(sug1));
  const protoTw = await page.evaluate(() => JSON.stringify(Protocol.all().filter((e) => e.typ === "prognose").pop().daten.gelaendewind));
  check("Protokoll: Geländewind aktiv vermerkt", protoTw.includes('"aktiv":true'), protoTw.slice(0, 100));
  // Geländewind aus -> Ergebnis „aus“, wieder an
  await page.uncheck("#chk-twind"); await page.uncheck("#chk-tmoist");
  await page.click("#btn-run");
  await page.waitForFunction(() => document.querySelector("#results")?.innerText.includes("Geländewind: aus"), null, { timeout: 60000 });
  check("Schalter Geländewind aus -> Ergebnis „Geländewind: aus“", true);
  await page.check("#chk-twind"); await page.check("#chk-tmoist");

  // Lauf 2: mit synthetischen OSM-Testdaten
  const c = await page.evaluate(() => { const p = window.__wb.state.poly; return [p.reduce((s, x) => s + x[0], 0) / p.length, p.reduce((s, x) => s + x[1], 0) / p.length]; });
  await page.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), synthOsm(c[0], c[1]));
  t0 = Date.now();
  await page.click("#btn-run");
  await page.waitForFunction(() => document.querySelector("#results")?.innerText.includes("SYNTHETISCHE TESTDATEN"), null, { timeout: 60000 });
  const tRun2 = (Date.now() - t0) / 1000;
  const res2 = await page.locator("#results").innerText();
  check("Prognose mit OSM-Testdaten berechnet", res2.includes("Wohnbebauung"), `${tRun2.toFixed(1)} s`);
  check("Rechenzeit unter 30 s", tRun2 < 30, `${tRun2.toFixed(1)} s`);
  const sug2 = await page.locator("#suggestions").innerText();
  const nLines = await page.locator(".sug .badge.l").count();
  const nVeh = await page.locator(".sug .badge.v").count();
  check("Riegel-Vorschläge aus Barrieren", nLines >= 1, `${nLines} Linien`);
  check("Fahrzeugvorschläge mit Begründung, Rückzug geprüft (0.7.0 ersetzt „Rückzugsweg nicht geprüft“)",
    nVeh >= 2 && /Rückzug:/.test(sug2) && !/Rückzugsweg nicht geprüft/.test(sug2), `${nVeh} Fahrzeuge`);
  check("Wasserinfo (nicht verifiziert) vorhanden", sug2.includes("Entnahmestelle") || sug2.includes("Wasserversorgung"));
  const lineOk = await page.evaluate(() => {
    const sg = window.__wb.state.sug;
    return sg.lines.length ? sg.lines.every((l) => /Vorlaufzeit/.test(l.reason) && l.leadMin >= 0) : !!document.querySelector("#no-line");
  });
  check("Riegel mit Vorlaufzeit bzw. Meldung „Keine geeignete Riegelstellung“", lineOk);
  const vehOk = await page.evaluate(() => {
    const sg = window.__wb.state.sug;
    const noWater = sg.vehicles.filter((v) => /^(ELW|MTF|DLK|GW)/.test(v.vehicle.typ) && /Riegel|Objektschutz|Wasserversorgung/.test(v.taskKind || ""));
    const stage = sg.vehicles.filter((v) => v.stage);
    return { noWater: noWater.length, stage: stage.length, groups: document.querySelectorAll(".veh-group.stage").length };
  });
  check("Fahrzeuge ohne Wasser nicht im Löscheinsatz; Bereitstellungsraum als ein Marker", vehOk.noWater === 0 && (vehOk.stage < 2 || vehOk.groups === 1), JSON.stringify(vehOk));
  await page.screenshot({ path: path.join(OUT, "screenshot.png") });

  // Darstellung umschalten (Raster), Wahl gespeichert; Regression schwarze Kästchen in beiden Ansichten
  async function blackBlocks(pg) {
    // Marker/Beschriftungen ausblenden, nur Prognoseflächen prüfen: zusammenhängende 6x6-px-Blöcke fast schwarz
    await pg.waitForTimeout(400);
    await pg.addStyleTag({ content: ".leaflet-marker-pane,.leaflet-tooltip-pane,.legend,.maptools{visibility:hidden!important}" }).then((h) => h.evaluate((e) => e.setAttribute("data-tmp", "1")));
    const buf = await pg.locator("#map").screenshot();
    await pg.evaluate(() => document.querySelectorAll("style[data-tmp]").forEach((e) => e.remove()));
    return pg.evaluate(async (b64) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const dark = (px, py) => { const o = (py * c.width + px) * 4; return d[o] < 45 && d[o + 1] < 45 && d[o + 2] < 45; };
      let blocks = 0;
      for (let py = 0; py + 6 <= c.height; py += 3) for (let px = 0; px + 6 <= c.width; px += 3) {
        let all = true;
        for (let yy = 0; yy < 6 && all; yy++) for (let xx = 0; xx < 6 && all; xx++) if (!dark(px + xx, py + yy)) all = false;
        if (all) blocks++;
      }
      return blocks;
    }, buf.toString("base64"));
  }
  const prevView = await page.evaluate(() => { const m = window.__wb.map; return [m.getCenter().lat, m.getCenter().lng, m.getZoom()]; });
  await page.evaluate(() => { const s = window.__wb.state; const c = s.poly.reduce((a, p) => [a[0] + p[0] / s.poly.length, a[1] + p[1] / s.poly.length], [0, 0]); window.__wb.map.setView(c, 17, { animate: false }); });
  const bbK = await blackBlocks(page);
  await page.click(".lg-btn[data-mode='raster']");
  const rasterOk = (await page.locator("path.wb-raster").count()) >= 3 && (await page.locator("path.wb-contour").count()) === 0 && (await page.locator(".wb-overlay").count()) === 0;
  const stored = await page.evaluate(() => localStorage.getItem("wb_display"));
  check("Umschalter Raster: Zellumrisse statt Konturen, Wahl gespeichert", rasterOk && stored === '"raster"', `gespeichert ${stored}`);
  const bbR = await blackBlocks(page);
  check("Keine schwarzen Kästchen (Konturen und Raster, Zoom 17)", bbK === 0 && bbR === 0, `schwarze 6x6-Blöcke: Konturen ${bbK}, Raster ${bbR}`);
  check("Legende zeigt Rasterhinweis", (await page.locator("#lg-note").innerText()).includes("Rasteransicht"));
  await page.click(".lg-btn[data-mode='kontur']");
  await page.evaluate((v) => window.__wb.map.setView([v[0], v[1]], v[2], { animate: false }), prevView);

  // Sperren + Neuberechnung mit Differenz
  await page.locator(".sug button[data-act='lock']").first().click();
  await page.locator(".sug button[data-act='discard']").last().click();
  await page.click("#btn-resuggest");
  check("Neuberechnung zeigt Unterschied", (await page.locator("#sug-diff").innerText()).includes("Neu berechnet"));

  // Szenario B
  await page.fill("#sc-fixdir", "270");
  await page.click("#btn-scenario");
  await page.waitForSelector("#sc-result table", { timeout: 60000 });
  check("Szenario-Vergleich A/B", (await page.locator("#sc-result").innerText()).includes("Wind aus 270"));

  // Protokoll
  await page.click("#tab-protokoll");
  const proto = await page.locator("#proto-verify").innerText();
  check("Protokoll mit intakter Prüfsummenkette", proto.includes("intakt"), proto);
  await page.click("#btn-geojson");
  const gj = JSON.parse(await page.locator("#exp-text").inputValue());
  check("GeoJSON-Export", gj.type === "FeatureCollection" && gj.features.some((f) => f.properties.typ === "prognose"), `${gj.features.length} Features`);
  await page.click("#btn-exp-close");

  // Fahrzeugliste
  await page.click("#tab-fahrzeuge");
  const veh = await page.locator("#veh-table").innerText();
  check("Fahrzeugliste geladen und gekennzeichnet", veh.includes("LF KatS") && veh.includes("Annahme: Normwert") && veh.includes("belegt (Quelle)") && veh.includes("ungeprüft, aus Websuche"));
  const nAll = await page.locator("#veh-table tbody tr").count();
  await page.selectOption("#vf-kommune", "Lohmar");
  const nLohmar = await page.locator("#veh-table tbody tr").count();
  const komm = await page.$$eval("#veh-table tbody tr td:nth-child(4)", (tds) => tds.map((t) => t.innerText.split("\n")[0]));
  check("Fahrzeugliste filterbar nach Kommune", nAll >= 100 && nLohmar >= 1 && nLohmar < nAll && komm.every((k) => k === "Lohmar"), `${nAll} gesamt, Lohmar ${nLohmar}`);
  await page.selectOption("#vf-kommune", "");
  await page.selectOption("#vf-sort", "anfahrt");
  const anfs = await page.$$eval("#veh-table tbody tr td:nth-child(5)", (tds) => tds.map((t) => { const m = t.innerText.match(/ca\. (\d+) min/); return m ? +m[1] : Infinity; }));
  const finite = anfs.filter(Number.isFinite);
  check("Fahrzeugliste sortiert nach Anfahrtszeit (geschätzt)", finite.length >= 50 && finite.every((v, k) => k === 0 || v >= finite[k - 1]), `${finite.slice(0, 5).join(", ")} … ${finite.length} mit Schätzung`);
  check("Grundschutz im Fahrzeugbereich (Nachbarkommunen, Anfahrt zum Gerätehaus)", (await page.locator("#gs-panel").innerText()).includes("Grundschutz") && (await page.locator("#gs-panel .gs").count()) === 2);
  const keepView = await page.evaluate(() => { const m = window.__wb.map; const v = [m.getCenter().lat, m.getCenter().lng, m.getZoom()]; m.setView([50.8, 7.3], 10, { animate: false }); return v; });
  await page.waitForTimeout(300);
  const grp = await page.evaluate(() => {
    const groups = [...document.querySelectorAll(".st-group")].map((e) => parseInt(e.textContent, 10));
    const singles = document.querySelectorAll(".st-marker").length;
    const withCoord = window.__wb.state.stations.filter((s) => Number.isFinite(s.lat) && s.lat !== null).length;
    return { groups: groups.length, inGroups: groups.reduce((a, b) => a + b, 0), singles, withCoord };
  });
  check("Wachen-Marker gruppiert (ohne Zusatzbibliothek), alle Wachen mit Koordinate vertreten", grp.groups >= 1 && grp.inGroups + grp.singles === grp.withCoord, JSON.stringify(grp));
  await page.evaluate((v) => window.__wb.map.setView([v[0], v[1]], v[2], { animate: false }), keepView);
  await page.click("#tab-lage");

  // Tablet hochkant
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, "screenshot-tablet.png") });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("Kein horizontales Scrollen (Tablet hochkant)", !overflow);
  const protoAll = await page.evaluate(() => JSON.stringify(Protocol.all()));
  check("Protokoll enthält DGM-Quelle/Stand", protoAll.includes("\"gelaende\"") && protoAll.includes("dl-de/zero-2-0") && protoAll.includes("max_tan_hang"));
  check("Protokoll: Grundschutz, Anfahrt (geschätzt), Gemeindeteil", protoAll.includes("\"grundschutz\"") && protoAll.includes("kein Routing") && protoAll.includes("\"gemeindeteil\""));
  // Cache-Busting: alle eigenen Skripte/CSS/Daten mit ?v=<Version>
  const own = ownRequests.filter((u) => /\.(js|css|json|bin)(\?|$)/.test(u));
  const noV = own.filter((u) => !u.includes(`v=${encodeURIComponent(VERSION)}`));
  check("Cache-Busting: eigene Skripte, CSS und Datendateien mit ?v=Version", own.length >= 15 && noV.length === 0, `${own.length} Abrufe, ohne Version: ${noV.slice(0, 3).join(", ")}`);
} catch (e) {
  check("Testablauf", false, e.message);
}

// Prognose mit Schummerung in hügeligem Gelände (südliches Gemeindegebiet, Hang zum Tal; Lage aus DGM gewählt)
try {
  const pg = await newPage();
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  const lat0 = 50.8045, lon0 = 7.3405, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  await pg.fill("#ov-windKmh", "6");
  await pg.locator("#ov-windKmh").dispatchEvent("change");
  await pg.selectOption("#sel-fuel", "gruenland");
  await pg.check("#chk-shade");
  await pg.click("#btn-run");
  await pg.waitForSelector("#results table", { timeout: 60000 });
  const res = await pg.locator("#results").innerText();
  check("Hügeliges Gelände: Prognose mit Hang", res.includes("Gelände: DGM1 NRW"), (res.match(/Raster 25 m, [\d,]+ s/) || [""])[0] + "; " + (res.match(/Gelände im Rechengebiet[^\n]*\n?[^\n]*/) || [""])[0].replace(/\n/g, " "));
  check("Schummerung (offline) auf der Karte", (await pg.locator(".wb-shade").count()) === 1);
  await pg.waitForTimeout(1000); // fitBounds-Animation abwarten, dann eine Stufe näher
  await pg.click(".leaflet-control-zoom-in");
  await pg.waitForTimeout(1000);
  await pg.screenshot({ path: path.join(OUT, "screenshot-dgm.png") });
  await pg.context().close();
} catch (e) {
  check("Testablauf DGM-Screenshot", false, e.message);
}

// Screenshots für den Nutzer (deviceScaleFactor 2): Konturen + gültige Riegellinie in hügeligem Gelände nahe
// (synthetischer) Bebauung, danach dieselbe Lage in der Rasteransicht.
try {
  const { hillOsm } = await import("./synth-osm.mjs");
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => { localStorage.removeItem("wb_display"); window.__wb.setDisplay("kontur", false); });
  await pg.evaluate(() => window.__wb.demReady());
  const lat0 = 50.8045, lon0 = 7.3405, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  const osmJson = hillOsm(lat0, lon0);
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), osmJson);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "12"], ["windDirDeg", "225"], ["tempC", "27"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.check("#chk-shade");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#results")?.innerText.includes("SYNTHETISCHE TESTDATEN") && document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  const info = await pg.evaluate(() => {
    const s = window.__wb.state;
    return { lines: s.sug.lines.map((l) => ({ id: l.id, lead: Math.round(l.leadMin), len: Math.round(l.lengthM) })), veh: s.sug.vehicles.map((v) => `${v.vehicle.typ}:${v.taskKind}`), dev: s.run.display.maxAreaDevPct };
  });
  check("Screenshot-Lage: gültige Riegellinie(n) in hügeligem Gelände", info.lines.length >= 1, JSON.stringify(info.lines));
  check("Screenshot-Lage: Objektschutz für Bebauung im Prognosebereich", info.veh.some((v) => v.endsWith("Objektschutz")), info.veh.join(", "));
  // synthetische OSM-Objekte zur Orientierung einzeichnen (nur Test, gekennzeichnet)
  await pg.evaluate((j) => {
    const m = window.__wb.map, grp = L.layerGroup().addTo(m);
    for (const el of j.elements) {
      const t = el.tags || {};
      if (el.type === "way" && el.geometry && (t.highway || t.waterway)) L.polyline(el.geometry.map((p) => [p.lat, p.lon]), { color: t.waterway ? "#1e6fb8" : "#444", weight: t.highway === "track" ? 2 : 3, dashArray: t.highway === "track" ? "4 3" : null, interactive: false }).addTo(grp);
      else if (el.type === "way" && el.geometry && (t.landuse === "residential" || t.natural === "water")) L.polygon(el.geometry.map((p) => [p.lat, p.lon]), { color: t.natural ? "#1e6fb8" : "#555", weight: 1.5, fillColor: t.natural ? "#7fb2d6" : "#b9b2b0", fillOpacity: 0.5, interactive: false }).addTo(grp);
      else if (t.building && el.center) L.rectangle([[el.center.lat - 0.00009, el.center.lon - 0.00013], [el.center.lat + 0.00009, el.center.lon + 0.00013]], { color: "#333", weight: 1, fillColor: "#8a817c", fillOpacity: 0.9, interactive: false }).addTo(grp);
    }
    grp.eachLayer((l) => l.bringToBack && l.bringToBack());
    const cap = document.createElement("div");
    cap.className = "maphint"; cap.style.top = "12px"; cap.style.bottom = "auto"; cap.style.left = "12px"; cap.style.zIndex = "900";
    cap.textContent = "Test-Lage: synthetische OSM-Daten (Wege, Siedlung, Gebäude erfunden), Beispielwetter Wind 12 km/h aus SW; Hintergrund: DGM-Schummerung (Geobasis NRW)";
    document.querySelector(".mapwrap").appendChild(cap);
    document.querySelector(".maptools").style.visibility = "hidden";
  }, osmJson);
  await pg.waitForTimeout(1500); // Zoom-Animation (fitBounds nach der Rechnung) abwarten
  // Ausschnitt: Mitte zwischen Brand und R1, Zoomstufe 14 (ca. 6 m/px)
  await pg.evaluate(() => { const s = window.__wb.state; const l = s.sug.lines[0].latlngs; const m = l[Math.floor(l.length / 2)]; const c = s.poly.reduce((a, p) => [a[0] + p[0] / s.poly.length, a[1] + p[1] / s.poly.length], [0, 0]); window.__wb.map.setView([(c[0] + 2 * m[0]) / 3, (c[1] + 2 * m[1]) / 3], 14, { animate: false }); });
  await pg.waitForTimeout(800);
  await pg.evaluate(() => document.querySelector("#sec-vorschlaege").scrollIntoView());
  await pg.screenshot({ path: path.join(OUT, "screenshot-konturen.png") });
  await pg.click(".lg-btn[data-mode='raster']");
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: path.join(OUT, "screenshot-raster.png") });
  check("Screenshots Konturen/Raster (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-konturen.png")) && fs.existsSync(path.join(OUT, "screenshot-raster.png")), `max. Flächenabweichung Kontur ${info.dev.toFixed(1)} %`);
  await c2.close();
} catch (e) {
  check("Testablauf Screenshots Konturen/Raster", false, e.message);
}

// Fahrzeugeinsatz (0.4.2, deviceScaleFactor 2): Lage in der Gemarkung Seelscheid OHNE OSM-Daten (wie beim
// Nutzer: Overpass nicht erreichbar) -> geometrische Riegellinie R1 (Bereitschaft 25 min) und Auffanglinie R2
// (40 min), Flankensicherung, Grundschutz am Gerätehaus, Bereitstellungsraum nur mit begründeten Fahrzeugen.
try {
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  const lat0 = 50.8705, lon0 = 7.3120, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "12"], ["windDirDeg", "225"], ["tempC", "27"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.selectOption("#sel-fuel", "mischwald");
  await pg.check("#chk-shade");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  const d = await pg.evaluate(() => {
    const s = window.__wb.state.sug;
    return {
      lines: s.lines.map((l) => ({ id: l.id, len: Math.round(l.lengthM), second: !!l.secondStage })),
      gs: s.grundschutz.filter((a) => a.vehicle).map((a) => a.vehicle.id),
      veh: s.vehicles.map((v) => ({ id: v.vehicleId, kind: v.taskKind, role: v.role || null, stage: !!v.stage, reason: v.reason })),
      late: Object.keys(s.dispatch.late).length, second: !!s.lineInfo.second,
      notes: s.notes.filter((n) => /zweite Riegelstellung/.test(n)),
    };
  });
  check("0.4.2: Grundschutzfahrzeug steht am Gerätehaus, nicht im Bereitstellungsraum", d.gs.length === 2 && !d.veh.some((v) => d.gs.includes(v.id)), `GS ${d.gs.join(", ")}`);
  // Zweite Riegelstellung wird nur erzeugt, wenn Fahrzeuge für die vorderste Linie zu spät bereit sind;
  // sonst muss die App begründen, warum keine gefunden wurde.
  check("0.4.2: Auffanglinie für die spätere Bereitschaftsstufe (oder begründet keine)",
    !(d.second && d.late) || d.lines.some((l) => l.second) || d.notes.length === 1,
    `${d.lines.length} Linie(n), zu spät: ${d.late}, Hinweise: ${d.notes.length}`);
  /*
   * BEFUND 0.9.1 (gemessen, hier festgehalten): Bis 0.9.0 standen die wasserführenden Fahrzeuge des
   * Löschzugs Neunkirchen (nk-hlf20, nk-lf20) in dieser Lage auf einer AUFFANGLINIE (zweite
   * Bereitschaftsstufe). Mit der Festlegung vom 29.11.2026 (Aufbauzeit 20 statt 45 min) wird die
   * zweite Bereitschaftsstufe 26 min früher löschbereit (33 statt 59 min); die dafür gesuchte
   * Auffanglinie liegt dann so nah an der ersten Linie, dass sie am Mindestabstand
   * (suggestions.lineMinSeparationM) scheitert – „nur Lagen zu nah an der ersten Linie“. Die beiden
   * Fahrzeuge verlieren damit ihre Aufgabe. Sie sind für die vorderste Linie weiterhin zu spät
   * (löschbereit 40 min, die Front erreicht die Linie nach 55 min, Mindest-Wirkzeit 30 min).
   * DIE SICHERHEITSPRÜFUNG IST DAMIT UNVERÄNDERT STRENG – deshalb wird hier NICHT mehr verlangt,
   * dass die Fahrzeuge im Einsatz stehen. Verlangt wird die Eigenschaft, die unabhängig von den
   * Parametern gelten muss: KEIN wasserführendes Fahrzeug verschwindet stillschweigend. Es steht
   * entweder im Einsatz, oder im Bereitstellungsraum, oder namentlich in der Begründung
   * „Nicht benötigt“. Die Zahlen stehen im Abschlussbericht und in docs/assumptions.md.
   */
  const zweiteStufe = await pg.evaluate(() => {
    const s = window.__wb.state.sug;
    const ids = ["nk-hlf20", "nk-lf20"];
    return ids.map((id) => {
      const v = s.vehicles.find((x) => x.vehicleId === id);
      const gs = s.grundschutz.some((a) => a.vehicle && a.vehicle.id === id);
      const fz = window.__wb.state.vehicles.find((x) => x.id === id);
      const name = fz ? fz.bezeichnung || fz.typ : id;
      const genannt = s.notes.some((n) => /Nicht benötigt|Nicht eingeplant/.test(n) && n.includes(name));
      return { id, kind: v ? v.taskKind : null, stage: !!(v && v.stage), gs, genannt, grund: v ? v.reason.slice(0, 60) : "" };
    });
  });
  check("0.4.2/0.9.1: kein wasserführendes Fahrzeug verschwindet stillschweigend (Einsatz, Bereitstellung oder namentlich begründet)",
    zweiteStufe.every((x) => x.kind !== null || x.gs || x.genannt),
    zweiteStufe.map((x) => `${x.id}: ${x.kind ? `${x.kind}${x.stage ? " (Bereitstellungsraum)" : " (Einsatz)"}` : x.gs ? "Grundschutz" : x.genannt ? "namentlich als „nicht benötigt“ begründet" : "FEHLT OHNE BEGRÜNDUNG"}`).join(" | "));
  check("0.4.2: jedes Fahrzeug im Bereitstellungsraum mit Rolle und Begründung", d.veh.filter((v) => v.stage).every((v) => v.role && /Bereitschaft:/.test(v.reason) && v.reason.length > 60), d.veh.filter((v) => v.stage).map((v) => v.role).join(", "));
  await pg.waitForTimeout(1500);
  // Ausschnitt: Brandfläche, Riegellinie(n) und alle Fahrzeugstandorte
  await pg.evaluate(() => {
    const s = window.__wb.state, pts = [...s.poly];
    for (const l of s.sug.lines) pts.push(...l.latlngs);
    for (const v of s.sug.vehicles) pts.push([v.lat, v.lon]);
    window.__wb.map.fitBounds(L.latLngBounds(pts).pad(0.3), { animate: false });
  });
  await pg.waitForTimeout(900);
  // Entzerrung: Kartenbeschriftungen dürfen sich nicht mehr überdecken
  const ov = await pg.evaluate(() => {
    const els = [...document.querySelectorAll("#map .veh-marker,#map .veh-group,#map .line-label,#map .ready-label,#map .hz-label")];
    const rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    let n = 0;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) n++;
    }
    return { labels: rs.length, overlaps: n };
  });
  check("0.4.2: Kartenbeschriftungen überdecken sich nicht", ov.overlaps === 0, `${ov.labels} Label, ${ov.overlaps} Überdeckungen`);
  // Legende für diesen Screenshot ausblenden: sonst verdeckt sie den Bereitstellungsraum
  await pg.evaluate(() => { document.querySelector("#legend").style.visibility = "hidden"; });
  await pg.evaluate(() => document.querySelector("#sec-vorschlaege").scrollIntoView());
  await pg.screenshot({ path: path.join(OUT, "screenshot-fahrzeuge.png") });
  check("Screenshot Fahrzeuge (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-fahrzeuge.png")));
  await c2.close();
} catch (e) {
  check("Testablauf Screenshot Fahrzeuge", false, e.message);
}

// Gemeindeteil: automatisch aus Gemarkung, manuelle Wahl überschreibt (Bereitschaft 25/40 min, Vorgabe Auftraggeber)
try {
  const pg = await newPage();
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  // Brand nahe Gerätehaus Seelscheid (Gemarkung Seelscheid)
  const lat0 = 50.8705, lon0 = 7.3120, r = 50;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.selectOption("#sel-fuel", "mischwald");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  const st1 = await pg.locator("#teil-status").innerText();
  const li1 = await pg.evaluate(() => window.__wb.state.sug.lineInfo);
  check("Gemeindeteil automatisch: Seelscheid (Gemarkung), früheste Bereitschaft 25 min", st1.includes("Gemeindeteil Seelscheid") && li1.readyMin === 25 && li1.anfahrtSource === "Vorgabe", `${li1.readyMin} min; ${st1.slice(0, 120)}`);
  const se1 = await pg.evaluate(() => window.__wb.state.sug.vehicles.filter((v) => /^se-/.test(v.vehicleId) && v.anfahrt).map((v) => v.anfahrt.ready));
  await pg.evaluate(() => window.__wb.setTeil("Neunkirchen"));
  await pg.waitForFunction(() => document.querySelector("#teil-status")?.innerText.includes("Gemeindeteil Neunkirchen"), null, { timeout: 15000 });
  const se2 = await pg.evaluate(() => window.__wb.state.sug.vehicles.filter((v) => /^se-/.test(v.vehicleId) && v.anfahrt).map((v) => v.anfahrt.ready));
  const protoT = await pg.evaluate(() => Protocol.all().some((e) => e.typ === "gemeindeteil_wahl" && e.daten.modus === "Neunkirchen"));
  check("Manuelle Wahl „Neunkirchen“ überschreibt: LZ Seelscheid 40 min, im Protokoll vermerkt", se1.every((v) => v === 25) && se2.length >= 3 && se2.every((v) => v === 40) && protoT, `vorher ${se1.join("/")}, nachher ${se2.join("/")}`);
  check("Zweite Prüfgrenze (40 min + Wirkzeit) auf der Karte", (await pg.locator("path.wb-ready2").count()) >= 1 || !(await pg.evaluate(() => window.__wb.state.sug.lineInfo.second)));
  const gsInfo = await pg.evaluate(() => window.__wb.state.sug.grundschutz.map((a) => `${a.wache.name}: ${a.vehicle ? a.vehicle.bezeichnung + " (" + a.kommune + "), " + (a.anfahrt.ok ? Math.round(a.anfahrt.min) + " min" : "unbekannt") : "keins"}`));
  check("Grundschutz mit Kreisdaten: zwei verschiedene Fahrzeuge aus Nachbarkommunen", gsInfo.length === 2 && !gsInfo.some((t) => t.includes("keins") || t.includes("(Neunkirchen-Seelscheid)")), gsInfo.join(" | "));
  check("Grundschutz-Marker an den Gerätehäusern", (await pg.locator(".gs-marker").count()) >= 1 || (await pg.locator(".st-group").count()) >= 1);
  await pg.evaluate(() => window.__wb.setTeil("auto"));
  await pg.context().close();
} catch (e) {
  check("Testablauf Gemeindeteil/Grundschutz", false, e.message);
}

// Ortssuche (0.5.0): Lazy Loading, Straße, Adresse, Ortsteil, Rettungspunkt, Koordinate, Zündpunkt,
// Rettungspunkt-Ebene, Beschriftungen, Pflicht-Attribution. Externe Dienste bleiben blockiert.
try {
  const pg = await newPage();
  const mark = ownRequests.length;
  const reqs = (re) => ownRequests.slice(mark).filter((u) => re.test(u)).length;
  await ack(pg);
  await pg.waitForTimeout(300);
  /*
   * GEÄNDERT IN 0.9.1 – und das ist ein Punkt für den Auftraggeber (steht im Bericht):
   * Bis 0.9.0 wurden data/suche-index.json (878 kB) und data/rettungspunkte-kwf.json (98 kB) ERST
   * beim ersten Fokus im Suchfeld geladen. Die neue Kartenebene „Ortsnamen“ (Festlegung vom
   * 29.11.2026) ist laut Vorgabe VOREINGESTELLT EINGESCHALTET und braucht denselben Index – sie
   * löst den Abruf deshalb schon beim Start aus. Das Lazy Loading bis zum ersten Fokus ist damit
   * entfallen. Geprüft wird jetzt, was weiterhin gelten MUSS: jede Datei wird GENAU EINMAL geladen,
   * mit Versionskennung im Pfad, und kein weiterer Abruf folgt beim Tippen.
   * Wer den Startabruf vermeiden will, schaltet die Ortsnamen im Ebenenschalter ab; dann lädt die
   * Seite die Dateien wie bisher erst beim ersten Fokus.
   */
  await pg.waitForFunction(() => window.Search.status().geladen, null, { timeout: 30000 });
  check("Suche: Index und Rettungspunkte genau einmal geladen (0.9.1: beim Start, weil die Ortsnamen-Ebene sie braucht)",
    reqs(new RegExp(`^/data/suche-index\\.json\\?v=${VERSION}$`)) === 1 && reqs(new RegExp(`^/data/rettungspunkte-kwf\\.json\\?v=${VERSION}$`)) === 1,
    ownRequests.slice(mark).filter((u) => /suche-index|rettungspunkte/.test(u)).join(", "));
  const aria = await pg.evaluate(() => {
    const i = document.getElementById("sx-input"), l = document.getElementById("sx-list");
    return { role: i.getAttribute("role"), controls: i.getAttribute("aria-controls"), ac: i.getAttribute("aria-autocomplete"), exp: i.getAttribute("aria-expanded"),
      lrole: l.getAttribute("role"), label: (document.querySelector("label[for=sx-input]") || {}).textContent, h: Math.round(i.getBoundingClientRect().height) };
  });
  check("Suche: ARIA-Combobox mit Listbox, beschriftet, Touch-Ziel >= 48 px", aria.role === "combobox" && aria.controls === "sx-list" && aria.ac === "list" && aria.exp === "false" && aria.lrole === "listbox" && !!aria.label && aria.h >= 48, JSON.stringify(aria));
  await pg.click("#sx-input");
  await pg.waitForFunction(() => window.Search.status().geladen, null, { timeout: 30000 });
  check("Suche: Fokus löst KEINEN zweiten Abruf aus (je genau 1 Abruf, mit ?v=Version)",
    reqs(new RegExp(`^/data/suche-index\\.json\\?v=${VERSION}$`)) === 1 && reqs(new RegExp(`^/data/rettungspunkte-kwf\\.json\\?v=${VERSION}$`)) === 1,
    ownRequests.slice(mark).filter((u) => /suche-index|rettungspunkte/.test(u)).join(", "));

  // Straße: Rechteck (BBox) und Ergebniskarte
  await pg.fill("#sx-input", "Zum Wirbel");
  await pg.waitForSelector("#sx-opt-0.sx-strasse");
  const strLabel = await pg.textContent("#sx-opt-0 .sx-label");
  await pg.keyboard.press("ArrowDown");
  const act = await pg.getAttribute("#sx-input", "aria-activedescendant");
  await pg.keyboard.press("Enter");
  await pg.waitForSelector("#sx-card:not([hidden])");
  await pg.waitForTimeout(1300);
  const st = await pg.evaluate(() => ({
    title: document.querySelector(".sx-card-title").textContent,
    rect: [...document.querySelectorAll("#map path")].filter((p) => p.getAttribute("stroke-dasharray")).length,
    c: window.__wb.map.getCenter(), sub: document.querySelector("#sx-card .sx-sub").textContent,
  }));
  check("Suche Straße: Treffer, Tastaturauswahl, BBox-Rechteck auf der Karte", strLabel.trim() === "Zum Wirbel" && act === "sx-opt-0" && st.title === "Zum Wirbel" && st.rect >= 1 && /Straße/.test(st.sub), JSON.stringify({ strLabel, act, rect: st.rect, sub: st.sub.slice(0, 60) }));

  // Adresse mit Hausnummer + „Als Zündpunkt setzen“
  await pg.fill("#sx-input", "Zum Wirbel 12a");
  await pg.waitForSelector("#sx-opt-0.sx-adresse");
  const adrLabel = await pg.textContent("#sx-opt-0 .sx-label");
  await pg.keyboard.press("Enter");
  await pg.waitForSelector("#sx-card:not([hidden])");
  await pg.waitForTimeout(1300);
  const adr = await pg.evaluate(() => ({ pins: document.querySelectorAll(".sx-pin").length, c: window.__wb.map.getCenter(), z: window.__wb.map.getZoom(), title: document.querySelector(".sx-card-title").textContent, coord: document.querySelector("#sx-card .sx-coord").textContent }));
  check("Suche Adresse mit Hausnummer: Marker, Karte zentriert, Koordinate + UTM in der Ergebniskarte",
    adrLabel.trim() === "Zum Wirbel 12a" && adr.pins === 1 && Math.abs(adr.c.lat - 50.848274) < 0.0006 && Math.abs(adr.c.lng - 7.400211) < 0.0006 && adr.z >= 17 && /UTM 32N \d{6} \d{7}/.test(adr.coord),
    JSON.stringify(adr));
  await pg.selectOption("#sel-radius", "50");
  await pg.click("#sx-ign");
  await pg.waitForTimeout(300);
  const ign = await pg.evaluate(() => {
    const s = window.__wb.state;
    const lat = s.poly.reduce((a, p) => a + p[0], 0) / s.poly.length, lon = s.poly.reduce((a, p) => a + p[1], 0) / s.poly.length;
    return { n: s.poly.length, lat, lon, status: document.getElementById("poly-status").innerText, proto: Protocol.all().some((e) => e.typ === "brandflaeche" && /Suchtreffer „Zum Wirbel 12a“/.test(e.daten.text || "")) };
  });
  check("Suche: „Als Zündpunkt setzen“ erzeugt Brandfläche am Treffer und wird protokolliert",
    ign.n === 24 && Math.abs(ign.lat - 50.848274) < 0.0006 && Math.abs(ign.lon - 7.400211) < 0.0008
    // 0.9.2 (C2): erzeugte Kreisflaeche – die Statuszeile nennt jetzt Kreis und Radius statt der 24 Punkte
    && /Kreisfläche/.test(ign.status) && /50 m/.test(ign.status) && ign.proto, JSON.stringify(ign).slice(0, 200));

  // Ortsteil
  await pg.fill("#sx-input", "Hermerath");
  await pg.waitForSelector("#sx-opt-0.sx-ortsteil");
  await pg.click("#sx-opt-0");
  await pg.waitForSelector("#sx-card:not([hidden])");
  await pg.waitForTimeout(1300);
  const ot = await pg.evaluate(() => ({ title: document.querySelector(".sx-card-title").textContent, sub: document.querySelector("#sx-card .sx-sub").textContent,
    rect: [...document.querySelectorAll("#map path")].filter((p) => p.getAttribute("stroke-dasharray")).length, c: window.__wb.map.getCenter() }));
  check("Suche Ortsteil: Klick zentriert auf die Ortslage (BBox-Rechteck)", ot.title === "Hermerath" && /Ortsteil/.test(ot.sub) && ot.rect >= 1 && Math.abs(ot.c.lat - 50.85) < 0.08, JSON.stringify(ot).slice(0, 160));

  // Rettungspunkt-Nummer (tolerant) mit Pflicht-Quellenvermerk
  await pg.fill("#sx-input", "01 501 su");
  await pg.waitForSelector("#sx-opt-0.sx-rettungspunkt");
  await pg.keyboard.press("Enter");
  await pg.waitForSelector("#sx-card:not([hidden])");
  const rpCard = await pg.evaluate(() => document.getElementById("sx-card").innerHTML);
  check("Suche Rettungspunkt-Nummer: Treffer mit Quellenvermerk (Version, Datenurheber-PDF, CC BY-ND 4.0, Haftungsausschluss)",
    /01-501-SU/.test(rpCard) && /© KWF-Rettungspunkte v2\.21/.test(rpCard) && /docs\.rettungspunkte-forst\.de\/Metadaten_KWF_Rettungspunkte\.pdf/.test(rpCard)
    && /href="https:\/\/rettungspunkte-forst\.de"/.test(rpCard) && /CC BY-ND 4\.0/.test(rpCard) && /Haftungsausschluss/.test(rpCard), rpCard.slice(0, 120));

  // Koordinate (Grad/Dezimalminuten) -> Marker + UTM
  await pg.fill("#sx-input", "N 50° 48.27' E 7° 20.43'");
  await pg.waitForSelector("#sx-opt-0.sx-koordinate");
  await pg.keyboard.press("Enter");
  await pg.waitForSelector("#sx-card:not([hidden])");
  // flyTo abwarten (Animation)
  await pg.waitForFunction(() => { const c = window.__wb.map.getCenter(); return Math.abs(c.lat - 50.8045) < 0.0005 && Math.abs(c.lng - 7.3405) < 0.0005; }, null, { timeout: 15000 }).catch(() => {});
  await pg.waitForTimeout(400);
  const co = await pg.evaluate(() => ({ coord: document.querySelector("#sx-card .sx-coord").textContent, c: window.__wb.map.getCenter(), pins: document.querySelectorAll(".sx-pin").length }));
  check("Suche Koordinate: Grad/Dezimalminuten erkannt, Marker, UTM 32N angezeigt",
    /50,804500° N · 7,340500° O · UTM 32N 383068 5629397/.test(co.coord) && co.pins === 1 && Math.abs(co.c.lat - 50.8045) < 0.001 && Math.abs(co.c.lng - 7.3405) < 0.001, JSON.stringify(co));

  // Esc: Liste schließen, zweites Esc leert das Feld
  await pg.fill("#sx-input", "Seelsch");
  await pg.waitForSelector("#sx-list:not([hidden])");
  await pg.keyboard.press("Escape");
  const listHidden = await pg.evaluate(() => document.getElementById("sx-list").hidden);
  await pg.keyboard.press("Escape");
  check("Suche Tastatur: Esc schließt die Liste, zweites Esc leert das Feld", listHidden === true && (await pg.inputValue("#sx-input")) === "");

  // Kartenebene Rettungspunkte an/aus (Ebenenschalter), Nummern, Tooltip, Attribution
  await pg.evaluate(() => { window.__wb.map.stop(); window.__wb.map.setView([50.70771, 7.215326], 14, { animate: false }); window.__wb.setRpLayer(true); });
  await pg.waitForFunction(() => document.querySelectorAll(".sx-rp-marker").length > 3, null, { timeout: 20000 });
  await pg.waitForTimeout(800);
  const on14 = await pg.evaluate(() => ({ m: document.querySelectorAll(".sx-rp-marker").length,
    lab: [...document.querySelectorAll(".sx-rp-label")].filter((e) => getComputedStyle(e).display !== "none").length,
    attr: document.querySelector(".leaflet-control-attribution").textContent,
    attrHref: [...document.querySelectorAll(".leaflet-control-attribution a")].map((a) => a.getAttribute("href")),
    ctl: [...document.querySelectorAll(".leaflet-control-layers-overlays label")].map((l) => l.textContent.trim()) }));
  check("Rettungspunkt-Ebene: Marker mit Nummer, im Ebenenschalter abschaltbar, Attribution in der Karte",
    on14.m > 3 && on14.lab > 3 && on14.ctl.some((t) => /Rettungspunkte \(KWF/.test(t)) && /© KWF-Rettungspunkte v2\.21/.test(on14.attr) && /Datenurheber/.test(on14.attr)
    && on14.attrHref.includes("https://rettungspunkte-forst.de") && on14.attrHref.includes("https://docs.rettungspunkte-forst.de/Metadaten_KWF_Rettungspunkte.pdf"),
    JSON.stringify({ m: on14.m, lab: on14.lab, ctl: on14.ctl.slice(-1) }));
  const tip = await pg.evaluate(async () => {
    const m = document.querySelector(".sx-rp-marker").closest(".leaflet-marker-icon");
    const title = m.getAttribute("title") || m.getAttribute("alt");
    m.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    const p = document.querySelector(".leaflet-popup-content");
    return { title, pop: p ? p.textContent : "" };
  });
  check("Rettungspunkt-Ebene: Tooltip/Beschriftung und Popup mit Beschreibung, Koordinate und Quelle", /^Rettungspunkt /.test(tip.title) && /Rettungspunkt /.test(tip.pop) && /KWF-Rettungspunkte v2\.21/.test(tip.pop) && /° N/.test(tip.pop), JSON.stringify(tip).slice(0, 160));
  // Entzerrung: sichtbare Nummern dürfen sich nicht überdecken, auch nicht mit Wachen-/Fahrzeuglabeln
  await pg.evaluate(() => window.__wb.rpLayer.refresh());
  await pg.waitForTimeout(500);
  const ov = await pg.evaluate(() => {
    const els = [...document.querySelectorAll("#map .sx-rp-label, #map .veh-marker, #map .veh-group, #map .st-group, #map .gs-marker, #map .line-label, #map .ready-label, #map .hz-label")]
      .filter((e) => getComputedStyle(e).display !== "none");
    const rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    let n = 0;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) n++;
    }
    return { labels: rs.length, overlaps: n, aus: document.querySelectorAll(".sx-rp-label.sx-rp-label-off").length };
  });
  check("Rettungspunkt-Nummern überdecken keine anderen Beschriftungen (Entzerrung)", ov.overlaps === 0 && ov.labels > 3, `${ov.labels} Label sichtbar, ${ov.aus} ausgeblendet, ${ov.overlaps} Überdeckungen`);
  await pg.evaluate(() => window.__wb.map.setZoom(12, { animate: false }));
  await pg.waitForTimeout(500);
  const z12 = await pg.evaluate(() => document.querySelectorAll(".sx-rp-marker").length);
  await pg.evaluate(() => { window.__wb.map.setView([50.70771, 7.215326], 14, { animate: false }); window.__wb.setRpLayer(false); });
  await pg.waitForTimeout(500);
  const off = await pg.evaluate(() => ({ m: document.querySelectorAll(".sx-rp-marker").length, attr: document.querySelector(".leaflet-control-attribution").textContent }));
  check("Rettungspunkt-Ebene: unter Zoom 13 ausgeblendet, Ebene abschaltbar (Marker und Attribution verschwinden)", z12 === 0 && off.m === 0 && !/KWF-Rettungspunkte/.test(off.attr), `Zoom 12: ${z12}, aus: ${off.m}`);

  // Pflicht-Attribution im Reiter „Grenzen“
  await pg.click("#tab-info");
  const src = await pg.evaluate(() => {
    const el = document.getElementById("search-sources");
    return { text: el.innerText, links: [...el.querySelectorAll("a")].map((a) => a.textContent.trim() + " -> " + a.getAttribute("href")), sichtbar: !document.getElementById("panel-info").hidden };
  });
  check("Reiter „Grenzen“: Pflicht-Attribution KWF (Links, CC BY-ND 4.0, unverändert, v2.21, Stand 10/2026) und Geobasis NRW",
    src.sichtbar && /© KWF-Rettungspunkte v2\.21, Datenurheber, www\.rettungspunkte-forst\.de/.test(src.text.replace(/\s+/g, " "))
    && src.links.includes("www.rettungspunkte-forst.de -> https://rettungspunkte-forst.de")
    && src.links.includes("Datenurheber -> https://docs.rettungspunkte-forst.de/Metadaten_KWF_Rettungspunkte.pdf")
    && /CC BY-ND 4\.0/.test(src.text) && /unverändert/.test(src.text) && /Version 2\.21, Stand 10\/2026/.test(src.text)
    && /Geobasis NRW/.test(src.text) && /dl-de\/zero-2-0/.test(src.text), src.links.join(" | ").slice(0, 200));
  await pg.context().close();
} catch (e) {
  check("Testablauf Ortssuche", false, e.message);
}

// Online-Suche (Nominatim): nur auf ausdrückliche Aktion, mit Attribution, abschaltbar. Nominatim wird GEMOCKT.
try {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await c.newPage();
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  const nominatim = [];
  await pg.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost") return route.continue();
    if (u.hostname === "nominatim.openstreetmap.org") {
      nominatim.push(u.toString());
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ lat: "50.8601", lon: "7.3302", display_name: "Mockhof, Neunkirchen-Seelscheid (MOCK)", name: "Mockhof", osm_type: "node", osm_id: 42, boundingbox: ["50.8600", "50.8602", "7.3301", "7.3303"] }]) });
    }
    blocked.add(u.hostname);
    return route.abort("blockedbyclient");
  });
  await ack(pg);
  await pg.click("#sx-input");
  await pg.waitForFunction(() => window.Search.status().geladen, null, { timeout: 30000 });
  await pg.fill("#sx-input", "Mockhofweg Nirgendwo");
  await pg.waitForSelector("#sx-opt-online");
  await pg.waitForTimeout(600);
  check("Online-Suche: kein Autocomplete – ohne Knopfdruck keine Anfrage an Nominatim", nominatim.length === 0, `${nominatim.length} Anfragen`);
  await pg.click("#sx-opt-online");
  await pg.waitForSelector("#sx-opt-0.sx-online");
  const on = await pg.evaluate(() => ({ label: document.querySelector("#sx-opt-0 .sx-label").textContent, status: document.getElementById("sx-status").textContent }));
  const nu = new URL(nominatim[0]);
  await pg.keyboard.press("Enter");
  await pg.waitForSelector("#sx-card:not([hidden])");
  const onSrc = await pg.textContent("#sx-card .sx-src");
  check("Online-Suche: genau 1 Anfrage auf Knopfdruck, auf das Gebiet begrenzt, Attribution © OpenStreetMap",
    nominatim.length === 1 && nu.searchParams.get("bounded") === "1" && !!nu.searchParams.get("viewbox") && on.label === "Mockhof" && /OpenStreetMap/.test(on.status) && /OpenStreetMap/.test(onSrc),
    JSON.stringify(on).slice(0, 140));
  // abschaltbar
  await pg.click("#tab-info");
  await pg.uncheck("#chk-search-online");
  await pg.click("#tab-lage");
  await pg.fill("#sx-input", "Mockhofweg Nirgendwo zwei");
  await pg.waitForTimeout(600);
  const offRow = await pg.evaluate(() => ({ row: !!document.getElementById("sx-opt-online"), en: window.Search.config.online.enabled }));
  check("Online-Suche abschaltbar: ohne Erlaubnis kein Online-Eintrag und keine Anfrage", offRow.row === false && offRow.en === false && nominatim.length === 1, JSON.stringify(offRow));
  await c.close();
} catch (e) {
  check("Testablauf Online-Suche", false, e.message);
}

// Screenshots Ortssuche (deviceScaleFactor 2, Tablet quer): Trefferliste mit Typ-Symbolen und Rettungspunkt-Ebene
// sowie Ergebniskarte mit Quellenangabe und „Als Zündpunkt setzen“.
try {
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.click("#sx-input");
  await pg.waitForFunction(() => window.Search.status().geladen, null, { timeout: 30000 });
  await pg.evaluate(() => { window.__wb.map.setView([50.8182, 7.2708], 14, { animate: false }); window.__wb.setRpLayer(true); });
  await pg.waitForFunction(() => document.querySelectorAll(".sx-rp-marker").length > 0, null, { timeout: 20000 });
  await pg.waitForTimeout(800);
  // Hinweisleiste der Karte mit Erklärung zum Bild (wie bei den übrigen Screenshots), frei von Maßstab und Attribution
  const caption = (pg2, text) => pg2.evaluate((t) => {
    let cap = document.getElementById("shot-caption");
    if (!cap) { cap = document.createElement("div"); cap.id = "shot-caption"; cap.className = "maphint"; document.querySelector(".mapwrap").appendChild(cap); }
    cap.style.zIndex = "900"; cap.style.left = "72px"; cap.style.bottom = "76px"; cap.style.maxWidth = "min(560px, calc(100% - 100px))";
    cap.textContent = t;
  }, text);
  await caption(pg, "Ortssuche: Trefferliste mit Typ-Symbol (Ortsteil, Straße, Kommune), Tastaturbedienung; grüne Quadrate = KWF-Rettungspunkte mit Nummer (abschaltbare Kartenebene). Kartenhintergrund im Test gesperrt.");
  await pg.fill("#sx-input", "Seelscheid");
  await pg.waitForSelector("#sx-opt-0");
  await pg.keyboard.press("ArrowDown");
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: path.join(OUT, "screenshot-suche.png") });
  const shotOk = fs.existsSync(path.join(OUT, "screenshot-suche.png"));
  const opts = await pg.evaluate(() => [...document.querySelectorAll("#sx-list [role=option]")].map((o) => o.querySelector(".sx-typ").textContent));
  check("Screenshot Suche (deviceScaleFactor 2) erstellt, Trefferliste mit mehreren Typ-Symbolen", shotOk && new Set(opts).size >= 2, opts.join(", "));
  // zweites Bild: Ergebniskarte mit Quelle und Knopf „Als Zündpunkt setzen“
  await pg.fill("#sx-input", "01-501-SU");
  await pg.waitForSelector("#sx-opt-0.sx-rettungspunkt");
  await pg.keyboard.press("Enter");
  await pg.waitForSelector("#sx-card:not([hidden])");
  await caption(pg, "Suchtreffer Rettungspunkt: Nummer, Beschreibung, Koordinate und UTM, Quellenvermerk mit Lizenz und Haftungsausschluss, Knopf „Als Zündpunkt setzen“ (legt die Brandfläche mit dem gewählten Startradius an).");
  await pg.waitForTimeout(1400);
  await pg.screenshot({ path: path.join(OUT, "screenshot-suche-treffer.png") });
  check("Screenshot Suchtreffer (Rettungspunkt mit Quellenvermerk und Zündpunkt-Knopf) erstellt", fs.existsSync(path.join(OUT, "screenshot-suche-treffer.png")) && await pg.locator("#sx-ign").isVisible());
  await c2.close();
} catch (e) {
  check("Testablauf Screenshots Ortssuche", false, e.message);
}

// GitHub-Pages-Simulation: Projekt unter Unterpfad /waldbrand-app/ (alle Pfade relativ, kein Abruf außerhalb)
try {
  const PREFIX = "/waldbrand-app/";
  const outside = [], notFound = [], served2 = [];
  const sub = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    served2.push(u);
    if (!u.startsWith(PREFIX)) { outside.push(req.url); res.writeHead(404); res.end(); return; }
    const p = path.join(root, decodeURIComponent(u.slice(PREFIX.length - 1)).replace(/\/$/, "/index.html"));
    if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { notFound.push(req.url); res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream" });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => sub.listen(8098, r));
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pg = await c.newPage();
  const subErr = [];
  pg.on("pageerror", (e) => subErr.push(e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); return route.abort("blockedbyclient"); });
  await pg.goto(`http://localhost:8098${PREFIX}`, { waitUntil: "load" });
  await pg.check("#chk-ack"); await pg.click("#btn-ack");
  await pg.evaluate(() => window.__wb.demReady());
  await pg.evaluate((p) => window.__wb.setPolygon(p), [[50.858, 7.334], [50.8585, 7.3355], [50.8575, 7.336]]);
  await pg.click("#btn-wx-sample");
  await pg.click("#btn-run");
  await pg.waitForSelector("#results table", { timeout: 60000 });
  const r = await pg.locator("#results").innerText();
  const demOk = (await pg.locator("#dem-status").innerText()).includes("DGM1 NRW");
  const vehOk = await pg.evaluate(() => window.__wb.state.vehicles.length);
  check("Unterpfad /waldbrand-app/ (GitHub Pages): lädt, DGM + Fahrzeuge + Grenzen, Prognose, keine Abrufe außerhalb, keine 404", r.includes("Geländewind:") && demOk && vehOk >= 100 && outside.length === 0 && notFound.length === 0 && subErr.length === 0, `außerhalb: ${outside.slice(0, 3).join(", ")}; 404: ${notFound.slice(0, 3).join(", ")}; Fehler: ${subErr.slice(0, 2).join(" | ")}`);
  // Ortssuche unter dem Unterpfad: Index und Rettungspunkte werden relativ geladen und finden Treffer
  await pg.click("#sx-input");
  await pg.waitForFunction(() => window.Search.status().geladen, null, { timeout: 30000 });
  await pg.fill("#sx-input", "Zum Wirbel 12a");
  await pg.waitForSelector("#sx-opt-0.sx-adresse");
  const subHit = await pg.textContent("#sx-opt-0 .sx-label");
  const subIdx = served2.filter((u) => /suche-index\.json|rettungspunkte-kwf\.json/.test(u));
  check("Unterpfad: Ortssuche lädt data/suche-index.json und data/rettungspunkte-kwf.json relativ und findet die Adresse",
    subHit.trim() === "Zum Wirbel 12a" && subIdx.length === 2 && subIdx.every((u) => u.startsWith(PREFIX)) && outside.length === 0 && notFound.length === 0 && subErr.length === 0,
    subIdx.join(", "));
  // Wassermodul unter dem Unterpfad: css/water.css und js/water*.js werden relativ geladen, der Reiter rechnet
  await pg.click("#tab-wasser");
  await pg.waitForTimeout(400);
  const subW = await pg.evaluate(() => {
    const ui = window.__wb.water();
    return { has: typeof window.Water === "object" && typeof window.WaterUI === "object",
      css: !!getComputedStyle(document.documentElement).getPropertyValue("--w-level").trim(),
      panel: document.getElementById("wasser-panel").innerText.length,
      hint: document.getElementById("wasser-hinweis").innerText.replace(/\s+/g, " ").slice(0, 80),
      basins: ui && ui.result ? ui.result.plan.basins.length : null };
  });
  const subFiles = served2.filter((u) => /water/.test(u));
  check("Unterpfad: Wassermodul (js/water*.js, css/water.css) relativ geladen, Reiter „Wasser“ nutzbar",
    subW.has && subW.css && subFiles.length === 4 && subFiles.every((u) => u.startsWith(PREFIX)) && (subW.panel > 200 || /Keine/.test(subW.hint)) && outside.length === 0 && notFound.length === 0 && subErr.length === 0,
    `${subFiles.length} Dateien: ${subFiles.join(", ")}; Becken ${subW.basins}; Hinweis: ${subW.hint}`);
  // Karten-Interaktion unter dem Unterpfad: js/windrose.js, js/vehicle-drag.js, js/interaktion-*.js, css/interaktion.css
  const subIa = served2.filter((u) => /windrose|vehicle-drag|interaktion/.test(u));
  check("Unterpfad: Modul Karten-Interaktion (windrose, vehicle-drag, interaktion-params, interaktion-ui, css) relativ geladen",
    subIa.length === 5 && subIa.every((u) => u.startsWith(PREFIX)) &&
    await pg.evaluate(() => ["Windrose", "VehicleDrag", "InteraktionUI"].every((k) => typeof window[k] === "object") && !!(window.PARAMS.interaktion && window.PARAMS.interaktion.wind)) &&
    await pg.evaluate(() => !!document.querySelector(".wb-wind")),
    `${subIa.length} Dateien: ${subIa.join(", ")}`);
  // Trockenheitsmodul unter dem Unterpfad: js/fuelhistory*.js und css/fuelhistory.css relativ geladen
  const subFh = served2.filter((u) => /fuelhistory/.test(u));
  check("Unterpfad: Modul Trockenheit (js/fuelhistory-params.js, js/fuelhistory.js, js/fuelhistory-ui.js, css/fuelhistory.css) relativ geladen",
    subFh.length === 4 && subFh.every((u) => u.startsWith(PREFIX)) &&
    await pg.evaluate(() => ["FuelHistory", "FuelHistoryUI", "FUELHISTORY_PARAMS"].every((k) => typeof window[k] === "object")
      && !!(window.PARAMS.trockenheit && window.PARAMS.trockenheit.abruf)
      && document.getElementById("trockenheit-panel").innerText.length > 100),
    `${subFh.length} Dateien: ${subFh.join(", ")}`);
  // Rückzugsflächen-Modul unter dem Unterpfad: js/safearea*.js und css/safearea.css relativ geladen
  const subSa = served2.filter((u) => /safearea/.test(u));
  check("Unterpfad: Modul Rückzugsflächen (js/safearea.js, js/safearea-ui.js, css/safearea.css) relativ geladen",
    subSa.length === 3 && subSa.every((u) => u.startsWith(PREFIX)) && await pg.evaluate(() => typeof window.SafeArea === "object" && typeof window.SafeAreaUI === "object"),
    `${subSa.length} Dateien: ${subSa.join(", ")}`);
  await c.close();
  sub.close();
} catch (e) {
  check("Testablauf Unterpfad", false, e.message);
}

// Screenshot Geländewind (deviceScaleFactor 2): Pfeile + Prognose in einem Tal (Tal bei Eischeid, aus DGM gewählt)
try {
  const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => { localStorage.removeItem("wb_display"); window.__wb.setDisplay("kontur", false); window.__wb.setTerrain({ wind: true, moisture: true }); });
  await pg.evaluate(() => window.__wb.demReady());
  const lat0 = 50.8267, lon0 = 7.3815, r = 50;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "9"], ["windDirDeg", "225"], ["tempC", "27"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.selectOption("#sel-fuel", "gruenland");
  await pg.check("#chk-shade");
  await pg.check("#chk-twlayer");
  await pg.click("#btn-run");
  await pg.waitForSelector("#results table", { timeout: 60000 });
  await pg.waitForTimeout(1500);
  const tw = await pg.evaluate(() => window.__wb.state.run.twDisplay);
  check("Ebene Geländewind: Pfeile (ausgedünnt, 250 m) und Legende", (await pg.locator("path.wb-twind").count()) >= 2 && await pg.locator("#lg-wind").isVisible() && tw && tw.arrows > 100, JSON.stringify(tw));
  await pg.evaluate((c) => window.__wb.map.setView([c[0] + 0.006, c[1] + 0.012], 14, { animate: false }), [lat0, lon0]);
  await pg.evaluate(() => { document.querySelector(".maptools").style.visibility = "hidden"; const cap = document.createElement("div"); cap.className = "maphint"; cap.style.top = "12px"; cap.style.bottom = "auto"; cap.style.left = "12px"; cap.style.zIndex = "900"; cap.textContent = "Test-Lage Tal bei Eischeid: Beispielwetter, Wind 9 km/h aus SW, Grünland einheitlich (ohne OSM); Pfeile = Geländewind (vereinfacht), Hintergrund DGM-Schummerung; Fahrzeugmarker für die Aufnahme ausgeblendet"; document.querySelector(".mapwrap").appendChild(cap); const st = document.createElement("style"); st.textContent = ".veh-marker,.veh-group,.st-group,.gs-marker{display:none!important}"; document.head.appendChild(st); });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(OUT, "screenshot-gelaendewind.png") });
  check("Screenshot Geländewind (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-gelaendewind.png")));
  await c2.close();
} catch (e) {
  check("Testablauf Screenshot Geländewind", false, e.message);
}

// Fehlende DGM-Datei -> Fallback ohne Hang mit sichtbarer Warnung
try {
  const pg = await newPage({ noDem: true });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  const st = await pg.locator("#dem-status").innerText();
  check("Ohne DGM-Datei: Hinweis im Datenbereich", st.includes("Kein Geländemodell") && st.includes("Hangneigung wird nicht berücksichtigt"), st.slice(0, 80));
  const pts = [[50.858, 7.334], [50.8585, 7.3355], [50.8575, 7.336]];
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#btn-run");
  await pg.waitForSelector("#results table", { timeout: 60000 });
  const res = await pg.locator("#results").innerText();
  check("Ohne DGM-Datei: Prognose mit Warnung „Hangneigung nicht berücksichtigt“", res.includes("Hangneigung nicht berücksichtigt") && res.includes("kein Geländemodell"));
  check("Ohne DGM-Datei: Schummerung deaktiviert", await pg.locator("#chk-shade").isDisabled());
  await pg.context().close();
} catch (e) {
  check("Testablauf ohne DGM", false, e.message);
}

// ---------------------------------------------------------------- Wasserversorgung (Modul, 0.6.0)
// Lage wie beim Konturen-Screenshot (hügeliges Gelände, synthetische OSM-Daten mit Hydrant und Teich):
// erzeugt Riegel- und Objektschutzfahrzeuge, also Abnehmer mit Wasserbedarf.
try {
  const { hillOsm } = await import("./synth-osm.mjs");
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  const lat0 = 50.8045, lon0 = 7.3405, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  const osmJson = hillOsm(lat0, lon0);
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), osmJson);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "12"], ["windDirDeg", "225"], ["tempC", "27"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.check("#chk-shade");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });

  // 1) Reiter „Wasser“ erscheint und zeigt den Pflichthinweis des Moduls
  await pg.click("#tab-wasser");
  await pg.waitForSelector("#w-kpi table", { timeout: 20000 });
  const tabOk = await pg.evaluate(() => ({
    selected: document.getElementById("tab-wasser").getAttribute("aria-selected"),
    visible: !document.getElementById("panel-wasser").hidden,
    disclaimer: document.querySelector("#wasser-panel .w-disclaimer").innerText.replace(/\s+/g, " "),
    hint: document.getElementById("wasser-hinweis").innerText,
  }));
  check("Wasser: Reiter erscheint mit Pflichthinweis „Simulation mit Annahmen, keine Einsatzplanung“",
    tabOk.selected === "true" && tabOk.visible && /Simulation mit Annahmen, keine Einsatzplanung/.test(tabOk.disclaimer) && !tabOk.hint.trim(),
    tabOk.disclaimer.slice(0, 90));

  // 2) Plan und Simulation gerechnet; Abnehmer stammen aus den Fahrzeugaufgaben
  const w1 = await pg.evaluate(() => {
    const ui = window.__wb.water(), r = ui.result, s = window.__wb.state.sug;
    const wanted = s.vehicles.filter((v) => ["Riegel", "Flanke", "Objektschutz"].includes(v.taskKind));
    return {
      basins: r.plan.basins.length, reserve: r.plan.basins.filter((b) => b.reserve).map((b) => b.id),
      consumers: r.plan.consumers.length, wanted: wanted.length, kinds: [...new Set(wanted.map((v) => v.taskKind))],
      readyMins: [...new Set(r.plan.consumers.map((c) => c.readyMin))].sort((a, b) => a - b),
      sources: r.plan.sources.length, unverified: r.plan.sources.filter((x) => !x.verified).length,
      pendel: r.plan.vehicles.filter((v) => v.role === "pendel").length,
      kpi: r.sim.kpi, ms: r.ms, it: r.iterations,
      kpiText: document.getElementById("w-kpi").innerText.replace(/\s+/g, " "),
      diag: document.querySelectorAll("#w-diag li").length,
      charts: document.querySelectorAll("#wasser-panel canvas.w-chart").length,
      markers: { basin: document.querySelectorAll("#map .wbasin").length, src: document.querySelectorAll("#map .wsrc").length, cons: document.querySelectorAll("#map .wcons").length, veh: document.querySelectorAll("#map .wveh").length, route: document.querySelectorAll("#map path.w-route").length },
    };
  });
  check("Wasser: Simulation rechnet (Becken, Entnahmestellen, Pendelfahrzeuge, Kennzahlen)",
    w1.basins >= 1 && w1.sources >= 1 && w1.pendel >= 1 && w1.kpi.demandLpm > 0 && w1.ms < 2000 &&
    /Bedarf/.test(w1.kpiText) && /Lieferung/.test(w1.kpiText) && /Defizit/.test(w1.kpiText) && /erstes Leerlaufen/.test(w1.kpiText),
    `${w1.basins} Becken, ${w1.sources} Entnahmestellen, ${w1.pendel} Pendelfahrzeuge, Bedarf ${Math.round(w1.kpi.demandLpm)} l/min, Deckung ${w1.kpi.coveragePct.toFixed(0)} %, ${w1.ms.toFixed(0)} ms, ${w1.it} Nachplanung(en)`);
  check("Wasser: Abnehmer sind genau die Fahrzeuge für Riegel/Auffanglinie, Flanke, Objektschutz (je eigene Bereitschaftszeit)",
    w1.consumers === w1.wanted && w1.consumers >= 1 && w1.readyMins.length >= 1 && w1.readyMins.every((m) => m >= 0),
    `${w1.consumers} Abnehmer (${w1.kinds.join(", ")}), Bereitschaft ${w1.readyMins.join("/")} min`);
  check("Wasser: Kartenebenen und Diagramme (Becken, Entnahmestellen, Abnehmer, Fahrzeuge, Pendelrouten)",
    w1.markers.basin === w1.basins && w1.markers.src >= 1 && w1.markers.cons >= 1 && w1.markers.veh >= 1 && w1.charts === w1.basins,
    JSON.stringify(w1.markers) + `, ${w1.charts} Diagramme`);
  // ---- 0.9.2 (C1): Riegel-Schilder je Linie gebündelt (vorher ein Feld je Abschnitt)
  const c1 = await pg.evaluate(() => {
    const r = window.__wb.water().result;
    const cons = r.plan.consumers;
    const riegel = cons.filter((c) => c.kind === "Riegel" && c.lineId);
    const linien = [...new Set(riegel.map((c) => c.lineId))];
    const objekt = cons.filter((c) => c.kind === "Objektschutz");
    const felder = [...document.querySelectorAll("#map .wcons")];
    const texte = felder.map((e) => e.textContent.trim());
    // Überlagerungen der Abnehmerfelder untereinander zählen (vorher/nachher messbar)
    const boxen = felder.map((e) => e.getBoundingClientRect());
    let ueber = 0;
    for (let i = 0; i < boxen.length; i++) for (let j = i + 1; j < boxen.length; j++) {
      const a = boxen[i], b = boxen[j];
      if (a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top) ueber++;
    }
    // Summe des Linienbedarfs muss der Summe der Abschnitte entsprechen
    const summe = {};
    for (const c of riegel) summe[c.lineId] = (summe[c.lineId] || 0) + c.demandLpm;
    const einzeln = cons.filter((c) => c.kind !== "Objektschutz" && !c.lineId);
    return { abschnitte: riegel.length, linien: linien.length, objekt: objekt.length, einzeln: einzeln.length, felder: felder.length, texte, ueber, summe };
  });
  check("0.9.2 (C1): ein Riegelfeld je Linie statt je Abschnitt, Objektschutz weiter einzeln, keine Überlagerung der Felder",
    c1.felder === c1.linien + c1.objekt + c1.einzeln && c1.abschnitte > c1.linien && c1.ueber === 0
    && c1.texte.some((t) => /Riegel R\d+ – \d+ Abschnitte/.test(t)),
    `${c1.abschnitte} Riegelabschnitte auf ${c1.linien} Linie(n) + ${c1.objekt} Objektschutz + ${c1.einzeln} ohne Linie (Flanke) = ${c1.felder} Felder (vorher ${c1.abschnitte + c1.objekt + c1.einzeln}); Überlagerungen ${c1.ueber}; Beschriftungen: ${c1.texte.join(" | ")}`);
  const c1t = await pg.evaluate(() => {
    const m = window.__wb.map;
    let tip = "";
    m.eachLayer((l) => { if (!tip && l.getTooltip && l.getTooltip() && /Abschnitte/.test(String(l.getTooltip().getContent()))) tip = String(l.getTooltip().getContent()); });
    return tip;
  });
  check("0.9.2 (C1): Tooltip des gebündelten Riegelfelds summiert den Bedarf der Linie und schlüsselt nach Abschnitten auf",
    /Bedarf der Linie/.test(c1t) && /Summe/.test(c1t) && /Je Abschnitt/.test(c1t) && (c1t.match(/·\s/g) || []).length >= 2,
    c1t.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 220));

  // ---- 0.9.2 (C3): Becken bei Zeitpunkt 0 „noch nicht aufgebaut“ statt „0 %“
  await pg.evaluate(() => window.__wb.water().setTime(0));
  await pg.waitForTimeout(300);
  const c3a = await pg.evaluate(() => ({
    pct: [...document.querySelectorAll("#map .wbasin .pct")].map((e) => e.textContent.trim()),
    pending: document.querySelectorAll("#map .wbasin.pending").length,
    empty: document.querySelectorAll("#map .wbasin.empty").length,
    titel: [...document.querySelectorAll("#map .wbasin")].map((e) => e.getAttribute("title") || ""),
    liste: document.getElementById("w-basinlist").innerText,
    ready: window.__wb.water().result.sim.basins.map((b) => b.readyMin),
  }));
  const c3aAufbau = c3a.pct.filter((t) => t === "Aufbau").length;
  const c3aOhne = c3a.pct.filter((t) => t === "ohne").length;
  check("0.9.2 (C3): bei Zeitpunkt 0 steht „Aufbau“ statt „0 %“, Langform im Tooltip und in der Beckenliste",
    c3aAufbau >= 1 && c3aAufbau + c3aOhne === c3a.pct.length && !c3a.pct.some((t) => /^\d+%$/.test(t))
    && c3a.empty === 0 && c3a.titel.every((t) => /noch nicht aufgebaut|keine Versorgung geplant/.test(t))
    && /noch nicht aufgebaut/.test(c3a.liste),
    `Marker: ${c3a.pct.join("/")}; bereit ab ${c3a.ready.map((m) => (Number.isFinite(m) ? Math.round(m) : "nie")).join("/")} min; Tooltip: ${c3a.titel[0].slice(0, 90)}`);
  // Ab readyMin wieder Prozent; „leer obwohl bereit“ bleibt als eigener Warnfall erhalten
  const c3b = await pg.evaluate(async () => {
    const ui = window.__wb.water(), sim = ui.result.sim;
    // Becken ohne Versorgung haben readyMin = Infinity; sie werden im Prognosezeitraum nie
    // aufgebaut und tragen deshalb dauerhaft „ohne“ (0.9.2 C3). Für die Prozentprobe zählen nur
    // die Becken mit endlicher Bereitschaft.
    const endlich = sim.basins.filter((b) => Number.isFinite(b.readyMin));
    const ohne = sim.basins.length - endlich.length;
    const ready = Math.max(...endlich.map((b) => b.readyMin));
    ui.setTime(Math.ceil(ready) + 1);
    await new Promise((r) => setTimeout(r, 300));
    const txt = [...document.querySelectorAll("#map .wbasin .pct")].map((e) => e.textContent.trim());
    const nachAufbau = {
      pct: txt.filter((t) => t !== "ohne"),
      ohneText: txt.filter((t) => t === "ohne").length,
      pending: document.querySelectorAll("#map .wbasin.pending").length,
    };
    // Zeitpunkt mit tatsächlich leerem Becken nach dem Aufbau suchen (Mangelfall)
    let leer = null;
    for (const b of sim.basins) {
      if (!Number.isFinite(b.readyMin)) continue;
      for (let k = Math.ceil(b.readyMin / sim.dt); k <= sim.N; k++) {
        if (b.level[k] < 1) { leer = k * sim.dt; break; }
      }
      if (leer !== null) break;
    }
    let mangel = null;
    if (leer !== null) {
      ui.setTime(leer);
      await new Promise((r) => setTimeout(r, 300));
      mangel = {
        empty: document.querySelectorAll("#map .wbasin.empty").length,
        // Kein Becken darf gleichzeitig „noch nicht aufgebaut“ und „leer obwohl bereit“ sein –
        // das ist die Unterscheidung, die 0.9.2 (C3) nicht verlieren darf.
        beides: document.querySelectorAll("#map .wbasin.empty.pending").length,
        titel: [...document.querySelectorAll("#map .wbasin.empty")].map((e) => e.getAttribute("title") || ""),
      };
    }
    return { ready, ohne, nachAufbau, leer, mangel };
  });
  check("0.9.2 (C3): ab Bereitschaft wieder Prozentanzeige; „leer obwohl bereit“ bleibt als eigene Warnung erhalten",
    c3b.nachAufbau.pct.length >= 1 && c3b.nachAufbau.pending === c3b.ohne && c3b.nachAufbau.ohneText === c3b.ohne
    && c3b.nachAufbau.pct.every((t) => /%$/.test(t))
    && (c3b.leer === null || (c3b.mangel.empty >= 1 && c3b.mangel.beides === 0 && c3b.mangel.titel.every((t) => /leer obwohl bereit/.test(t)))),
    `nach Aufbau (${Math.round(c3b.ready)} min): ${c3b.nachAufbau.pct.join("/")}; ${c3b.ohne} Becken ohne Versorgung; `
    + (c3b.leer === null ? "in dieser Lage läuft kein Becken nach dem Aufbau leer" : `Mangelfall bei ${Math.round(c3b.leer)} min: ${c3b.mangel.empty} Becken rot, davon ${c3b.mangel.beides} gleichzeitig „im Aufbau“ (muss 0 sein)`));
  await pg.evaluate(() => window.__wb.water().setTime(0));

  check("Wasser: ungeprüfte Entnahmestellen (OSM) gekennzeichnet",
    w1.unverified >= 1 && (await pg.locator("#map .wsrc.unverified").count()) >= 1 && /ungeprüft/.test(await pg.locator("#w-srctable").innerText()),
    `${w1.unverified} von ${w1.sources} ungeprüft`);
  check("Wasser: Becken ohne Abnehmer werden als Reservestandort gekennzeichnet, nicht eingeplant",
    await pg.evaluate(() => {
      const r = window.__wb.water().result;
      const bad = r.plan.basins.filter((b) => (b.demandLpm === 0) !== !!b.reserve);
      const planned = r.plan.basins.filter((b) => b.reserve && (b.shuttleTarget || b.supply.kind !== "keine"));
      const tagged = [...document.querySelectorAll("#wasser-panel .w-basinhead")].filter((e) => /Reservestandort/.test(e.innerText)).length;
      return bad.length === 0 && planned.length === 0 && tagged === r.plan.basins.filter((b) => b.reserve).length;
    }), w1.reserve.length ? `Reservestandorte: ${w1.reserve.join(", ")}` : "in dieser Lage kein Becken ohne Abnehmer");

  // 3) Zeitregler: Fahrzeuge und Füllstände bewegen sich
  const snap = () => pg.evaluate(() => ({
    clock: document.getElementById("w-clock").textContent,
    veh: [...document.querySelectorAll("#map .leaflet-marker-icon")].filter((e) => e.querySelector(".wveh")).map((e) => e.style.transform),
    fills: [...document.querySelectorAll("#map .wbasin .fill")].map((e) => e.style.height),
    states: [...document.querySelectorAll("#map .wveh")].map((e) => e.className),
  }));
  await pg.evaluate(() => window.__wb.water().setTime(60));
  const sA = await snap();
  await pg.evaluate(() => window.__wb.water().setTime(180));
  const sB = await snap();
  check("Wasser: Zeitregler bewegt Fahrzeuge und ändert Füllstände (Uhr 1:00 h -> 3:00 h)",
    sA.clock === "1:00 h" && sB.clock === "3:00 h" && JSON.stringify(sA.veh) !== JSON.stringify(sB.veh) && JSON.stringify(sA.fills) !== JSON.stringify(sB.fills) && new Set([...sA.states, ...sB.states]).size > 1,
    `${sA.veh.length} Fahrzeugmarker, Füllstände ${sA.fills.join("/")} -> ${sB.fills.join("/")}`);
  // Abspielen bei 60x und Pause
  await pg.evaluate(() => { const u = window.__wb.water(); u.setTime(100); u.setSpeed(60); u.play(); });
  await pg.waitForTimeout(2500);
  const tPlay = await pg.evaluate(() => Number(document.getElementById("w-clock").getAttribute("data-min")));
  await pg.evaluate(() => window.__wb.water().pause());
  await pg.waitForTimeout(700);
  const tPause = await pg.evaluate(() => Number(document.getElementById("w-clock").getAttribute("data-min")));
  await pg.waitForTimeout(600);
  const tPause2 = await pg.evaluate(() => Number(document.getElementById("w-clock").getAttribute("data-min")));
  check("Wasser: Abspielen (60×) läuft, Pause hält an", tPlay > 100 && tPause === tPause2, `nach 2,5 s bei ${tPlay} min, nach Pause konstant ${tPause} min`);

  // 4) Ausschlüsse: Pflichtfahrzeuge, Grundschutz, eigene Kommune, Abnehmer selbst
  const ex = await pg.evaluate(() => {
    const r = window.__wb.water().result, s = window.__wb.state;
    const byId = new Map(r.plan.excluded.map((e) => [e.id, e.reason]));
    const gs = s.sug.grundschutz.filter((a) => a.vehicle).map((a) => a.vehicle.id);
    const planned = r.plan.vehicles.filter((v) => v.role !== "reserve").map((v) => v.id);
    const nks = s.vehicles.filter((v) => v.kommune === "Neunkirchen-Seelscheid").map((v) => v.id);
    return {
      pflicht: s.sug.dispatch.pflicht, gs, n: r.plan.excluded.length,
      pflichtReasons: s.sug.dispatch.pflicht.map((id) => byId.get(id) || null),
      gsReasons: gs.map((id) => byId.get(id) || null),
      nksAll: nks.every((id) => byId.has(id)), nksN: nks.length,
      consumerIds: r.plan.consumers.map((c) => c.id),
      consumerExcluded: r.plan.consumers.every((c) => byId.has(c.id)),
      inPlan: planned.filter((id) => [...s.sug.dispatch.pflicht, ...gs, ...nks].includes(id)),
      panel: document.getElementById("w-excluded").innerText.slice(0, 160),
    };
  });
  check("Wasser: Pflicht-, Grundschutz- und Neunkirchen-Seelscheider Fahrzeuge sind ausgeschlossen und begründet",
    ex.pflichtReasons.every((t) => t && /Pflichtfahrzeug|eigenen Kommune/.test(t)) &&
    ex.gsReasons.every((t) => t && /Grundschutz|eigenen Kommune/.test(t)) &&
    ex.nksAll && ex.consumerExcluded && ex.inPlan.length === 0 && /nicht für die Wasserversorgung/.test(ex.panel),
    `${ex.n} ausgeschlossen (Pflicht ${ex.pflicht.join(", ")}, Grundschutz ${ex.gs.join(", ")}, ${ex.nksN} Fahrzeuge der eigenen Kommune), Abnehmer ${ex.consumerIds.length} nicht doppelt verplant`);

  // 5) Becken verschieben rechnet neu und wird protokolliert
  const mv = await pg.evaluate(() => {
    const ui = window.__wb.water();
    const b0 = ui.result.plan.basins[0];
    const before = { id: b0.id, lat: b0.lat, lon: b0.lon, unmet: ui.result.sim.kpi.unmetLpm, cov: ui.result.sim.kpi.coveragePct };
    const t0 = performance.now();
    ui.moveBasin(b0.id, b0.lat - 0.0040, b0.lon - 0.0055); // ca. 550 m nach Südwesten
    const ms = performance.now() - t0;
    const r2 = ui.result, b1 = r2.plan.basins.find((x) => x.id === before.id);
    const pe = Protocol.all().filter((e) => e.typ === "wasser_becken").pop();
    return { before, after: { lat: b1.lat, manual: b1.manual, unmet: r2.sim.kpi.unmetLpm, cov: r2.sim.kpi.coveragePct, calc: r2.ms }, ms,
      proto: pe ? pe.daten : null, verify: Protocol.verify().ok, plans: Protocol.all().filter((e) => e.typ === "wasser_plan").length };
  });
  check("Wasser: Becken verschieben rechnet neu (manuell markiert, Protokolleintrag, Kette intakt)",
    Math.abs(mv.after.lat - mv.before.lat) > 1e-4 && mv.after.manual === true && mv.after.calc < 2000 && mv.verify &&
    mv.proto && mv.proto.aktion === "verschoben" && mv.proto.id === mv.before.id && mv.proto.defizit_nachher_lpm === Math.round(mv.after.unmet),
    `Deckung ${mv.before.cov.toFixed(0)} % -> ${mv.after.cov.toFixed(0)} %, Defizit ${Math.round(mv.before.unmet)} -> ${Math.round(mv.after.unmet)} l/min, Neuberechnung ${mv.after.calc.toFixed(0)} ms, ${mv.plans} Protokolleinträge wasser_plan`);
  // Becken hinzufügen/löschen
  const ad = await pg.evaluate(() => {
    const ui = window.__wb.water();
    const n0 = ui.result.plan.basins.length, b = ui.result.plan.basins[0];
    ui.addBasin(b.lat + 0.0012, b.lon + 0.0016);
    const n1 = ui.result.plan.basins.length;
    const last = ui.result.plan.basins[ui.result.plan.basins.length - 1];
    ui.deleteBasin(last.id);
    return { n0, n1, n2: ui.result.plan.basins.length, ok: !!ui.result.sim };
  });
  check("Wasser: Becken hinzufügen und löschen bleibt rechenbar", ad.n1 === ad.n0 + 1 && ad.n2 === ad.n0 && ad.ok, JSON.stringify(ad));
  await pg.evaluate(() => window.__wb.water().setInput(window.__wb.waterInput())); // wieder automatische Becken

  // 6) Protokoll und GeoJSON-Export
  const px = await pg.evaluate(() => {
    const types = Protocol.all().map((e) => e.typ);
    const plan = Protocol.all().filter((e) => e.typ === "wasser_plan").pop();
    const ann = Protocol.all().find((e) => e.typ === "wasser_annahmen");
    // Größte Felder benennen: Der Eintrag wird bei JEDER Beckenänderung geschrieben, deshalb die
    // Obergrenze. Wächst er, muss die Meldung sagen, welches Feld dafür verantwortlich ist.
    const gross = plan ? Object.entries(plan.daten).map(([k, v]) => [k, JSON.stringify(v).length]).sort((a, b) => b[1] - a[1]).slice(0, 5) : [];
    return { annahmen: !!ann, annText: ann ? JSON.stringify(ann.daten).slice(0, 120) : "", plan: plan ? plan.daten : null,
      size: plan ? JSON.stringify(plan.daten).length : 0, gross, verify: Protocol.verify(), types: [...new Set(types)].filter((t) => t.startsWith("wasser")) };
  });
  check("Wasser: Protokoll mit wasser_annahmen und wasser_plan (Kennzahlen, Diagnose), Kette intakt",
    px.annahmen && px.plan && px.plan.bedarf_lpm > 0 && px.plan.diagnose.length >= 1 && typeof px.plan.deckung_pct === "number" && px.verify.ok && px.size < 12000,
    `${px.types.join(", ")}; Eintrag ${px.size} Byte (größte Felder: ${px.gross.map(([k, n]) => `${k} ${n}`).join(", ")}); ${px.verify.count} Einträge`);
  await pg.click("#tab-protokoll");
  await pg.click("#btn-geojson");
  const gjw = JSON.parse(await pg.locator("#exp-text").inputValue());
  const byTyp = (t) => gjw.features.filter((f) => f.properties.typ === t);
  const srcF = byTyp("entnahmestelle");
  check("Wasser: GeoJSON-Export mit Pufferbecken, Abnehmern, Pendelrouten und eingestuften Entnahmestellen",
    byTyp("pufferbecken").length >= 1 && byTyp("wasserabnehmer").length >= 1 &&
    (byTyp("pendelroute").length + byTyp("schlauchleitung").length) >= 1 &&
    byTyp("pendelroute").every((f) => /LUFTLINIE/.test(f.properties.geometrie)) &&
    srcF.every((f) => "ergiebigkeit_lpm" in f.properties && "grundlage" in f.properties),
    `${byTyp("pufferbecken").length} Becken, ${byTyp("wasserabnehmer").length} Abnehmer, ${byTyp("pendelroute").length} Pendelrouten, ${byTyp("schlauchleitung").length} Schlauchleitungen, ${srcF.length} Entnahmestellen`);
  await pg.click("#btn-exp-close");
  await pg.click("#tab-wasser");

  // 7) Keine überlappenden Beschriftungen: entzerrte Label weichen den Wassermarkern aus
  await pg.evaluate(() => {
    const s = window.__wb.state, r = window.__wb.water().result, p = [...s.poly];
    for (const l of s.sug.lines) p.push(...l.latlngs);
    for (const v of s.sug.vehicles) p.push([v.lat, v.lon]);
    for (const b of r.plan.basins) p.push([b.lat, b.lon]);
    for (const x of r.plan.sources) p.push([x.lat, x.lon]);
    window.__wb.map.fitBounds(L.latLngBounds(p).pad(0.15), { animate: false });
  });
  await pg.waitForTimeout(1200);
  const ovW = await pg.evaluate(() => {
    const rect = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 2 && r.height > 2);
    // 0.9.1 (Punkt L): .wcons/.wpump tragen jetzt Kurzwörter („Riegel“, „Objekt“, „Pumpe“,
    // „Verstärker“) statt Buchstaben und sind damit breite Beschriftungsfelder. Sie stehen deshalb
    // nicht mehr unter den UNVERSCHIEBBAREN Markern (FIXED_SEL in js/app.js), sondern unter den
    // entzerrten Beschriftungen – mit dem niedrigsten Vorrang, sie weichen allen anderen aus.
    // Geprüft wird jetzt beides: Beschriftungen überdecken die festen Marker nicht UND sich nicht
    // gegenseitig (die Wassermarker-Beschriftungen eingeschlossen).
    const labels = rect("#map .veh-marker,#map .veh-group,#map .line-label,#map .ready-label,#map .hz-label,#map .wcons,#map .wpump");
    const fixed = rect("#map .wbasin,#map .wsrc,#map .water-marker,#map .vx-marker");
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    let n = 0;
    for (const a of labels) for (const b of fixed) if (hit(a, b)) n++;
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (hit(labels[i], labels[j])) n++;
    return { labels: labels.length, fixed: fixed.length, overlaps: n, entzerrt: window.__wb.declutter() };
  });
  check("Wasser: Kartenbeschriftungen überdecken die Wassermarker (Becken, Entnahmestellen, Abnehmer) nicht",
    ovW.overlaps === 0,
    `${ovW.labels} Label, ${ovW.fixed} Wasser-/Festmarker, ${ovW.overlaps} Überdeckungen; `
    + `Entzerrung: ${ovW.entzerrt.label} Beschriftungen geprüft, ${ovW.entzerrt.ausgeblendet} Wassermarker-Beschriftungen mangels freiem Platz ausgeblendet`);

  // 8) Screenshot aus der echten App (nicht aus der Demo)
  await pg.evaluate(() => { window.__wb.water().setTime(150); });
  await pg.evaluate(() => {
    document.querySelector(".panel").scrollTop = 0; // Pflichthinweis des Moduls im Bild lassen
    document.querySelector("#legend").style.visibility = "hidden";
    document.querySelector(".maptools").style.visibility = "hidden";
    const cap = document.createElement("div");
    cap.className = "maphint"; cap.style.top = "12px"; cap.style.bottom = "auto"; cap.style.left = "12px"; cap.style.zIndex = "900";
    cap.textContent = "Test-Lage (hügeliges Gelände, synthetische OSM-Daten: Hydrant und Teich erfunden), Beispielwetter Wind 12 km/h aus SW; Zeitpunkt 2:30 h – Becken mit Füllstand, Pendelrouten (Luftlinien), Fahrzeuge im Zeitverlauf";
    document.querySelector(".mapwrap").appendChild(cap);
  });
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: path.join(OUT, "screenshot-wasser.png") });
  check("Wasser: Screenshot docs/screenshot-wasser.png (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-wasser.png")));

  // 9) Tablet-Hochformat: keine Querscrollung, große Bedienelemente
  await pg.setViewportSize({ width: 834, height: 1112 });
  await pg.waitForTimeout(600);
  const tab = await pg.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    play: document.getElementById("w-play").getBoundingClientRect().height,
    add: document.getElementById("w-add").getBoundingClientRect().height,
  }));
  check("Wasser: Tablet-Hochformat ohne horizontales Scrollen, Bedienelemente ≥ 44 px",
    tab.overflow <= 1 && tab.play >= 44 && tab.add >= 44, `Überhang ${tab.overflow} px, Start-Taste ${tab.play.toFixed(0)} px, „Becken hinzufügen“ ${tab.add.toFixed(0)} px`);
  await c2.close();
} catch (e) {
  check("Testablauf Wasserversorgung", false, e.message);
}

// Wasserversorgung OHNE OSM-Daten (wie beim Nutzer, wenn Overpass nicht erreichbar): klarer Hinweis,
// KEINE erfundenen Entnahmestellen, Modul rechnet trotzdem (Becken ohne Versorgung).
try {
  const pg = await newPage();
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  const lat0 = 50.8705, lon0 = 7.3120, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "12"], ["windDirDeg", "225"], ["tempC", "27"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.selectOption("#sel-fuel", "mischwald");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  await pg.click("#tab-wasser");
  await pg.waitForTimeout(400);
  const noOsm = await pg.evaluate(() => {
    const ui = window.__wb.water(), r = ui && ui.result;
    return {
      hint: document.getElementById("wasser-hinweis").innerText.replace(/\s+/g, " "),
      srcMarkers: document.querySelectorAll("#map .wsrc").length,
      sources: r ? r.plan.sources.length : null, basins: r ? r.plan.basins.length : null,
      warn: r ? r.plan.warnings.concat(r.sim.diagnosis.map((d) => d.text)) : [],
      pendel: r ? r.plan.vehicles.filter((v) => v.role === "pendel").length : null,
      siteNotes: r ? [...new Set(r.plan.basins.map((b) => b.siteNote))] : [],
    };
  });
  check("Wasser ohne OSM-Daten: klarer Hinweis, keine erfundenen Entnahmestellen, Befahrbarkeit ungeprüft",
    /Keine OSM-Daten geladen/.test(noOsm.hint) && /keine Entnahmestellen angenommen/.test(noOsm.hint) &&
    noOsm.sources === 0 && noOsm.srcMarkers === 0 && noOsm.pendel === 0 && noOsm.basins >= 1 &&
    noOsm.warn.some((t) => /Keine Entnahmestelle/.test(t)) && noOsm.siteNotes.some((t) => /Befahrbarkeit nicht geprüft/.test(t)),
    `${noOsm.basins} Becken, ${noOsm.sources} Entnahmestellen, Warnung: ${(noOsm.warn.find((t) => /Keine Entnahmestelle/.test(t)) || "").slice(0, 90)}`);
  // Entnahmestelle von Hand setzen -> Plan rechnet damit (Degradation ist behebbar)
  const manual = await pg.evaluate(() => {
    const s = window.__wb.state;
    const c = s.poly.reduce((a, p) => [a[0] + p[0] / s.poly.length, a[1] + p[1] / s.poly.length], [0, 0]);
    s.manualWater.push({ id: "manuell/test", lat: c[0] - 0.012, lon: c[1] - 0.010, kind: "manuell erfasst", source: "manuell", verified: true });
    window.__wb.water().setInput(window.__wb.waterInput());
    const r = window.__wb.water().result;
    return { sources: r.plan.sources.length, typ: r.plan.sources[0].typ, cap: r.plan.sources[0].capLpm, why: r.plan.sources[0].capWhy, pendel: r.plan.vehicles.filter((v) => v.role === "pendel").length };
  });
  check("Wasser ohne OSM: von Hand erfasste Entnahmestelle wird als Annahme eingestuft und versorgt den Plan",
    manual.sources === 1 && manual.cap > 0 && /ANNAHME/.test(manual.why) && manual.pendel >= 1,
    `${manual.typ}, ${manual.cap} l/min (${manual.why}), ${manual.pendel} Pendelfahrzeug(e)`);
  await pg.context().close();
} catch (e) {
  check("Testablauf Wasser ohne OSM", false, e.message);
}

// ------------------------------------------------------------------ Rückzugsflächen und Fluchtwege (0.7.0)
// Lage mit synthetischen OSM-Daten (Parkplatz, Steinbruch, Sportplatz, Teich, Wege). deviceScaleFactor 2
// wegen der Vergleichbarkeit mit dem Screenshot-Block weiter unten.
try {
  const { safeAreaOsm } = await import("./synth-osm.mjs");
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  const lat0 = 50.8045, lon0 = 7.3405, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  const osmJson = safeAreaOsm(lat0, lon0);
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), osmJson);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "18"], ["windDirDeg", "225"], ["tempC", "29"], ["rh", "28"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#sa-panel")?.innerText.length > 50, null, { timeout: 60000 });

  const saText = await pg.locator("#sec-safearea").innerText();
  const sa = await pg.evaluate(() => {
    const r0 = window.__wb.safearea();
    return {
      areas: r0.areas.map((a) => ({ id: a.id, typ: a.typLabel, st: a.status, reason: a.reason, rFree: a.inscribedRM, rReq: a.requiredRM })),
      routes: r0.routes.length, warn: r0.warnings.map((w) => w.status), notes: r0.notes, ms: r0.durationMs,
      quellen: r0.meta.quellen.length,
    };
  });
  check("Rückzugsflächen: Abschnitt 6 sichtbar, mindestens eine Fläche in der Tabelle",
    await pg.locator("#sec-safearea").isVisible() && (await pg.locator("#sa-panel table.sa-table.areas tbody tr.sa-main").count()) >= 1,
    `${sa.areas.length} Flächen, ${sa.routes} Fluchtwege, ${sa.ms} ms`);
  check("Rückzugsflächen: jede Fläche mit einem der drei Status und einer Begründung über 20 Zeichen",
    sa.areas.length > 0 && sa.areas.every((a) => ["geeignet", "bedingt", "ungeeignet"].includes(a.st) && a.reason.length > 20),
    sa.areas.map((a) => `${a.typ}=${a.st}`).join(", "));
  check("Rückzugsflächen: Flächen und Sicherheitskreise auf der Karte",
    (await pg.locator("path.sa-area").count()) >= 1 && (await pg.locator("path.sa-circle").count()) >= 1 && (await pg.locator(".sa-label").count()) >= 1,
    `${await pg.locator("path.sa-area").count()} Flächen, ${await pg.locator("path.sa-circle").count()} Kreise`);
  const nRoute = await pg.locator("path.sa-route").count();
  check("Rückzugsflächen: Fluchtweg mit Richtungspfeilen gezeichnet (oder Standort liegt schon auf der Fläche)",
    nRoute === 0 || (await pg.locator(".sa-arrow").count()) >= 1, `${nRoute} Wege, ${await pg.locator(".sa-arrow").count()} Pfeile`);
  check("Rückzugsflächen: Legende an der Kartenlegende, Quellen genannt",
    (await pg.locator("#sa-legend .sa-lg").count()) === 1 && /Butler/.test(await pg.locator("#sa-legend").innerText()) && sa.quellen >= 5);
  check("Rückzugsflächen: Ebenensteuerung bietet „Safe Areas“ und „Fluchtwege“",
    await pg.evaluate(() => { const t = document.querySelector(".leaflet-control-layers-list")?.innerText || ""; return /Safe Areas/.test(t) && /Fluchtwege/.test(t); }));
  // Ebene abschalten -> Flächen verschwinden, wieder an -> Flächen wieder da
  const toggled = await pg.evaluate(async () => {
    const ui = window.__wb.safeareaUi, m = window.__wb.map;
    m.removeLayer(ui.layers.areaLayer);
    const off = document.querySelectorAll("#map path.sa-area").length;
    m.addLayer(ui.layers.areaLayer);
    return { off, on: document.querySelectorAll("#map path.sa-area").length };
  });
  check("Rückzugsflächen: Ebene aus-/einschaltbar", toggled.off === 0 && toggled.on >= 1, JSON.stringify(toggled));
  check("Rückzugsflächen: Warnung je Fahrzeugstandort (ok/knapp/kritisch) mit Rechenweg in der Fahrzeugkarte",
    sa.warn.length >= 1 && sa.warn.every((x) => ["ok", "knapp", "kritisch"].includes(x)) && /Rückzug:/.test(await pg.locator("#suggestions").innerText()),
    sa.warn.join(", "));
  // Protokoll
  const proto = await pg.evaluate(() => {
    const e = Protocol.all().filter((x) => x.typ === "safearea").pop();
    return { has: !!e, keys: e ? Object.keys(e.daten) : [], v: Protocol.verify().ok };
  });
  check("Rückzugsflächen: Protokolleintrag „safearea“ mit Flächen, Fluchtwegen, Warnungen und Quellen, Hashkette ok",
    proto.has && ["flaechen", "fluchtwege", "warnungen", "quellen"].every((k) => proto.keys.includes(k)) && proto.v, proto.keys.join(", "));
  // Fahrzeug auf der Karte verschieben: der Rückzug muss neu geprüft und protokolliert werden.
  // (Ein Standort kritisch zu bekommen gelingt in dieser synthetischen Lage nicht: der Untergrund ist
  // flächig Grünland, also liegt überall eine Rückzugsfläche in wenigen Minuten. Status „kritisch“/„knapp“
  // mit Rechenweg prüfen die Unit-Tests in tests/safearea.test.mjs.)
  try {
    const nProtoBefore = await pg.evaluate(() => Protocol.all().filter((x) => x.typ === "safearea").length);
    const target = await pg.evaluate(() => {
      const s0 = window.__wb.state, m = window.__wb.map;
      const c = s0.poly.reduce((a, q) => [a[0] + q[0] / s0.poly.length, a[1] + q[1] / s0.poly.length], [0, 0]);
      m.setView(c, 14, { animate: false });
      return c;
    });
    await pg.waitForTimeout(700);
    const geo = await pg.evaluate((c) => {
      const m = window.__wb.map;
      const p0 = m.latLngToContainerPoint(c);
      const mr = m.getContainer().getBoundingClientRect();
      // Stationsmarker tragen dieselbe Klasse (.veh-marker.st-marker) und dürfen nicht gezogen werden.
      // Auch Gruppenmarker (.veh-marker.multi, „n Fz“, bildschirmbezogene Zusammenfassung mehrerer
      // Fahrzeuge) sind nicht ziehbar – seit der Festlegung vom 29.11.2026 stehen mehr Fahrzeuge
      // dicht an der Linie, und der erste Marker im Sichtbereich war ein solcher Gruppenmarker.
      const marks = [...document.querySelectorAll("#map .veh-marker:not(.st-marker):not(.multi)")].map((el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const fx = mr.left + p0.x, fy = mr.top + p0.y;
      const inView = marks.filter((q) => q.x > mr.left + 25 && q.x < mr.right - 25 && q.y > mr.top + 25 && q.y < mr.bottom - 25 && Math.hypot(q.x - fx, q.y - fy) > 60);
      return { fx, fy, pick: inView[0] || null, n: marks.length, imBild: inView.length };
    }, target);
    if (!geo.pick) throw new Error(`kein ziehbarer Fahrzeugmarker im Sichtbereich (${geo.n} Marker)`);
    await pg.mouse.move(geo.pick.x, geo.pick.y);
    await pg.mouse.down();
    await pg.mouse.move((geo.pick.x + geo.fx) / 2, (geo.pick.y + geo.fy) / 2, { steps: 10 });
    await pg.mouse.move(geo.fx, geo.fy, { steps: 10 });
    await pg.mouse.up();
    await pg.waitForTimeout(1200);
    const moved = await pg.evaluate((n0) => {
      const s0 = window.__wb.state, r0 = window.__wb.safearea();
      const mv = s0.sug.vehicles.filter((v) => v.moved);
      const w = mv.length ? r0.warnings.find((x) => x.positionId === mv[0].id) : null;
      const entries = Protocol.all().filter((x) => x.typ === "safearea");
      const last = entries[entries.length - 1];
      return {
        moved: mv.length, id: mv.length ? mv[0].id : null,
        status: w ? w.status : null, text: w ? w.text : "",
        neuProtokolliert: entries.length > n0,
        imProtokoll: !!last && last.daten.warnungen.some((x) => x.standort === (mv.length ? mv[0].id : null)),
        karte: /Rückzug:/.test(document.querySelector("#suggestions").innerText),
        kette: Protocol.verify().ok,
        // Diagnose: wie viele Fahrzeuge hat der Lauf überhaupt, und wie viele Griffe sind ziehbar?
        fahrzeuge: s0.sug.vehicles.length,
        griffe: document.querySelectorAll("#map .wb-veh-handle").length,
        marker: document.querySelectorAll("#map .veh-marker:not(.st-marker):not(.multi)").length,
        gruppen: document.querySelectorAll("#map .veh-marker.multi").length,
      };
    }, nProtoBefore);
    check("Rückzugsflächen: Fahrzeug auf der Karte verschoben -> Rückzug neu geprüft, Begründung an der Fahrzeugkarte und im Protokoll",
      moved.moved >= 1 && ["ok", "knapp", "kritisch"].includes(moved.status) && moved.text.length > 20 &&
      moved.neuProtokolliert && moved.imProtokoll && moved.karte && moved.kette,
      `${moved.moved} Fahrzeug(e) verschoben, Status ${moved.status}: ${moved.text.slice(0, 110)} `
      + `[Lauf hat ${moved.fahrzeuge} Fahrzeuge, ${moved.marker} ziehbare Marker, ${moved.gruppen} Gruppenmarker; ${geo.imBild} von ${geo.n} im Sichtbereich]`);
  } catch (e) {
    check("Rückzugsflächen: Fahrzeug auf der Karte verschoben -> Rückzug neu geprüft", false, e.message);
  }
  // Verwerfen einer Fläche
  const dism = await pg.evaluate(async () => {
    const b = document.querySelector("#sa-panel [data-sa-dismiss]");
    const id = b.getAttribute("data-sa-dismiss");
    b.click();
    await new Promise((r) => setTimeout(r, 300));
    const row = document.querySelector(`#sa-panel tr[data-sa-row="${id}"]`);
    const r0 = window.__wb.safearea();
    return {
      id, dismissedClass: !!row && row.classList.contains("sa-dismissed"),
      stateHas: window.__wb.state.saState.dismissed.includes(id),
      used: r0.routes.some((x) => (x.fahrzeug || x.fuss || {}).areaId === id),
      proto: Protocol.all().some((x) => x.typ === "safearea_verworfen" && x.daten.id === id && x.daten.verworfen === true),
    };
  });
  check("Rückzugsflächen: Verwerfen streicht die Zeile durch, Fläche ist kein Fluchtziel mehr, Protokolleintrag vorhanden",
    dism.dismissedClass && dism.stateHas && !dism.used && dism.proto, JSON.stringify(dism));
  // GeoJSON-Export
  const gj = await pg.evaluate(async () => {
    document.querySelector("#tab-protokoll").click();
    document.querySelector("#btn-geojson").click();
    await new Promise((r) => setTimeout(r, 300));
    const j = JSON.parse(document.querySelector("#exp-text").value);
    const f = j.features.filter((x) => x.properties.typ === "rueckzugsflaeche");
    const w = j.features.filter((x) => x.properties.typ === "fluchtweg");
    document.querySelector("#btn-exp-close").click();
    return { f: f.length, w: w.length, props: f.length ? Object.keys(f[0].properties) : [], geo: f.length ? f[0].geometry.type : null };
  });
  check("Rückzugsflächen: GeoJSON-Export enthält Flächen (Polygon) und Fluchtwege (LineString) mit Soll-Radius",
    gj.f >= 1 && gj.geo === "Polygon" && ["radius_frei_m", "radius_soll_m", "flammenlaenge_m", "status"].every((k) => gj.props.includes(k)),
    `${gj.f} Flächen, ${gj.w} Fluchtwege`);
  // Druckansicht: Abschnitt bleibt, Knöpfe weg
  await pg.emulateMedia({ media: "print" });
  const printOk = await pg.evaluate(() => {
    document.querySelector("#tab-lage").click();
    const sec = document.querySelector("#sec-safearea");
    const btn = document.querySelector("#sa-panel .sa-btn");
    return { sec: sec.offsetHeight > 0, btn: btn ? getComputedStyle(btn).display : "none" };
  });
  check("Rückzugsflächen: Druckansicht zeigt den Abschnitt, Knöpfe ausgeblendet", printOk.sec && printOk.btn === "none", JSON.stringify(printOk));
  await pg.emulateMedia({ media: "screen" });
  await c2.close();
} catch (e) {
  check("Testablauf Rückzugsflächen", false, e.message);
}

// Screenshot Rückzugsflächen (deviceScaleFactor 2): eigener, unberührter Lauf – ohne verschobene
// Fahrzeuge und ohne verworfene Fläche, damit das Bild den Normalfall zeigt.
try {
  const { safeAreaOsm } = await import("./synth-osm.mjs");
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  const lat0 = 50.8045, lon0 = 7.3405, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), safeAreaOsm(lat0, lon0));
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "18"], ["windDirDeg", "225"], ["tempC", "29"], ["rh", "28"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#sa-panel")?.innerText.length > 50, null, { timeout: 60000 });
  // Screenshot (deviceScaleFactor 2): Karte mit Flächen und Fluchtwegen, Seitenleiste auf Abschnitt 6
  await pg.waitForTimeout(1600); // fitBounds nach der Rechnung abwarten, sonst zoomt die Karte danach zurück
  await pg.evaluate(() => {
    const s0 = window.__wb.state;
    const c = s0.poly.reduce((a, q) => [a[0] + q[0] / s0.poly.length, a[1] + q[1] / s0.poly.length], [0, 0]);
    window.__wb.map.setView([c[0] + 0.004, c[1] + 0.004], 14, { animate: false });
    const cap = document.createElement("div");
    cap.className = "maphint"; cap.style.top = "12px"; cap.style.bottom = "auto"; cap.style.left = "12px"; cap.style.zIndex = "900";
    cap.textContent = "Test-Lage: synthetische OSM-Daten (Parkplatz, Steinbruch, Sportplatz, Wege erfunden), Beispielwetter Wind 18 km/h aus SW";
    document.querySelector(".mapwrap").appendChild(cap);
    document.querySelector(".maptools").style.visibility = "hidden";
    document.querySelector("#sec-safearea").scrollIntoView();
  });
  await pg.mouse.move(5, 5); // offene Tooltips schließen
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: path.join(OUT, "screenshot-safearea.png") });
  check("Rückzugsflächen: Screenshot docs/screenshot-safearea.png (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-safearea.png")));
  await c2.close();
} catch (e) {
  check("Testablauf Screenshot Rückzugsflächen", false, e.message);
}

// Rückzugsflächen OHNE OSM-Daten und OHNE Geländemodell: es darf NICHTS erfunden werden.
try {
  const pg = await newPage({ noDem: true });
  await ack(pg);
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  const lat0 = 50.8705, lon0 = 7.3120, r = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (r / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (r / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "16"], ["windDirDeg", "225"], ["tempC", "28"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.selectOption("#sel-fuel", "gebuesch");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#sa-panel")?.innerText.length > 50, null, { timeout: 60000 });
  const noOsm = await pg.evaluate(() => {
    const r0 = window.__wb.safearea();
    return {
      typen: [...new Set(r0.areas.map((a) => a.typLabel))],
      notes: r0.notes, osm: r0.meta.osm, dem: r0.meta.dem,
      panel: document.getElementById("sa-panel").innerText.replace(/\s+/g, " "),
      deltaOhneHang: r0.areas.every((a) => a.slopeTan === 0),
    };
  });
  check("Rückzugsflächen ohne OSM: deutlicher Hinweis, KEINE erfundenen Flächen (nur die abgebrannte Fläche)",
    noOsm.osm === false && /Keine OSM-Daten/.test(noOsm.notes.join(" ")) && /KEINE Flächen erfunden/.test(noOsm.notes.join(" ")) &&
    !noOsm.typen.some((t) => /Acker|Grünland|Parkplatz|Steinbruch|Sportfläche|Gewässer/.test(t)),
    `Typen: ${noOsm.typen.join(", ") || "keine"}; Hinweis: ${(noOsm.notes.find((t) => /Keine OSM/.test(t)) || "").slice(0, 110)}`);
  check("Rückzugsflächen ohne Geländemodell: Hinweis, kein Hanganteil im Faktor Δ",
    noOsm.dem === false && /Kein Geländemodell/.test(noOsm.notes.join(" ")) && noOsm.deltaOhneHang,
    (noOsm.notes.find((t) => /Kein Geländemodell/.test(t)) || "").slice(0, 110));
  await pg.context().close();
} catch (e) {
  check("Testablauf Rückzugsflächen ohne OSM/DGM", false, e.message);
}

// ------------------------------------------------------------------ 0.9.12 Fluchtwege gegen das Feuer geprüft, Ausdruck über mehrere Seiten
try {
  const { hillOsm } = await import("./synth-osm.mjs");
  const lat0 = 50.8045, lon0 = 7.3405, rM = 60;
  const flaeche = Array.from({ length: 12 }, (_, k) => [lat0 + (rM / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (rM / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  const seite = async (width, height, colorScheme = "light", hasTouch = false) => {
    const pg = await (await browser.newContext({ viewport: { width, height }, colorScheme, hasTouch })).newPage();
    pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
    await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
    await ack(pg);
    await pg.evaluate(() => window.__wb.demReady());
    return pg;
  };
  const rechnen = async (pg) => {
    await pg.evaluate((p) => window.__wb.setPolygon(p), flaeche);
    await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), hillOsm(lat0, lon0));
    await pg.click("#btn-wx-sample");
    await pg.click("#btn-run");
    await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
    await pg.evaluate(([la, lo]) => window.__wb.map.setView([la, lo], 15, { animate: false }), [lat0, lon0]);
    await pg.waitForTimeout(600);
  };
  // PDF wie über „Drucken / PDF“: page.pdf() löst beforeprint und afterprint aus. Text je Seite nur, wenn pdftotext da ist.
  const drucken = async (pg, name) => {
    const pdf = await pg.pdf({ preferCSSPageSize: true, format: "A4" });
    const seiten = (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) || []).length;
    let text = null;
    const datei = path.join(os.tmpdir(), `wb-druck-${process.pid}-${name}.pdf`);
    fs.writeFileSync(datei, pdf);
    try { text = execFileSync("pdftotext", ["-layout", datei, "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\f").slice(0, seiten); } catch { /* Werkzeug fehlt: Prüfung nur über Seitenzahl und Druckansicht */ }
    fs.unlinkSync(datei);
    return { seiten, text };
  };
  // Druckansicht im Browser: Zustand nach beforeprint, Druckmedium, Seitenbreite A4
  const druckansicht = async (pg, fn) => {
    const vp = pg.viewportSize();
    await pg.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await pg.emulateMedia({ media: "print" });
    await pg.setViewportSize({ width: 703, height: 1000 });
    const r = await pg.evaluate(fn);
    await pg.emulateMedia({ media: null }); // nicht "screen": das gälte auch für das nächste page.pdf()
    await pg.setViewportSize(vp);
    await pg.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    return r;
  };
  const zustand = (pg) => pg.evaluate(() => {
    const m = window.__wb.map, r = document.documentElement;
    return JSON.stringify({ zoom: m.getZoom(), mitte: m.getCenter(), theme: r.getAttribute("data-theme"), klassen: r.className, titel: document.title,
      reiter: [...document.querySelectorAll(".tabpanel")].map((p) => p.hidden), rollen: [".panel", ".layout"].map((q) => document.querySelector(q).scrollTop),
      legende: [document.querySelector("#legend-body").hidden, document.querySelector("#w-legend").innerHTML.length], druckteile: [...document.querySelectorAll(".nur-druck")].filter((e) => e.offsetHeight > 0).length });
  });

  const pg = await seite(1280, 860);
  const leer = await drucken(pg, "leer");
  const leerText = await druckansicht(pg, () => document.querySelector("#druck-uebersicht").innerText + " | " + document.querySelector("#druck-kopf").innerText);
  check("0.9.12: Ausdruck ohne Prognose läuft durch und sagt, dass Vorschläge fehlen", leer.seiten >= 2 && /Keine Prognose berechnet/.test(leerText) && /keine Wetterdaten/.test(leerText), `${leer.seiten} Seiten; ${leerText.replace(/\s+/g, " ").slice(0, 140)}`);
  await rechnen(pg);

  // --- Fluchtwege
  const wege = await pg.evaluate(() => {
    const S = window.__wb.state, zu = SafeArea.closeTimes(S.run.grid, S.run.result.tPossible);
    const kern = new Set(S.sa.areas.flatMap((a) => [...(a.coreCells || a.cells)]));
    let n = 0, durchFeuer = 0, ohneBereitschaft = 0;
    for (const r of S.sa.routes) {
      if (!Number.isFinite(r.readyMin)) ohneBereitschaft++;
      for (const leg of [r.fahrzeug, r.fuss]) { if (!leg || leg.atArea) continue; n++; const ab = Math.max(r.readyMin || 0, Math.min(leg.latestMin, 1e6)); if (leg.cells.some((c) => !kern.has(c) && zu[c] <= ab)) durchFeuer++; }
    }
    const t = document.querySelector("#sa-panel").innerText;
    const wraps = [...document.querySelectorAll("#sa-panel .sa-tablewrap")].filter((e) => e.offsetHeight > 0);
    return { n, durchFeuer, ohneBereitschaft, standorte: S.sa.routes.length, umwege: S.sa.warnings.filter((w) => /Umweg/.test(w.text)).length, unsinn: /NaN|undefined|Infinity/.test(t), zuBreit: wraps.filter((e) => e.scrollWidth > e.clientWidth + 1).length, tabellen: wraps.length };
  });
  check("0.9.12: kein angebotener Fluchtweg führt zum spätesten Aufbruch durch das Feuer; jede Prüfung kennt die Einsatzbereitschaft",
    wege.n >= 10 && wege.durchFeuer === 0 && wege.ohneBereitschaft === 0 && wege.umwege > 0 && !wege.unsinn, JSON.stringify(wege));
  const nurFuss = await pg.evaluate(() => {
    const S = window.__wb.state, w = new Map(S.sa.warnings.map((x) => [x.positionId, x])), liste = S.sa.routes.filter((r) => !r.fahrzeug && r.fuss && !r.fuss.atArea);
    const mitZeit = liste.filter((r) => /^Knapp: Kein befahrbarer Weg/.test(w.get(r.positionId).text));
    const karte = mitZeit.length ? document.querySelector(`#suggestions [data-id="${mitZeit[0].positionId}"]`) : null;
    return { n: liste.length, ok: liste.filter((r) => w.get(r.positionId).status === "ok").length, mitZeit: mitZeit.length, karte: karte ? [...karte.querySelectorAll(".msg.warn")].some((e) => /Rückzug:.*Kein befahrbarer Weg/.test(e.textContent)) : null,
      panel: /Knapp bei \d+ Standort/.test(document.querySelector("#sa-panel").innerText) && (document.querySelector("#sa-panel .sa-msg.cond").innerText.match(/Kein befahrbarer Weg/g) || []).length === 1 && document.querySelectorAll("#sa-panel .sa-msg.cond li").length >= mitZeit.length, marker: document.querySelectorAll("#map .sa-knapp").length, fahrzeugOk: S.sa.routes.filter((r) => r.fahrzeug && w.get(r.positionId).status === "ok").length };
  });
  check("0.9.14: Standort mit nur einem Fußweg ist nie „ok“, sondern „knapp“ an Karte, Marker und im Abschnitt Rückzug; mit Fahrweg bleibt „ok“ möglich",
    nurFuss.mitZeit > 0 && nurFuss.ok === 0 && nurFuss.karte === true && nurFuss.panel && nurFuss.marker > 0 && nurFuss.fahrzeugOk > 0, JSON.stringify(nurFuss));
  const breite = [];
  for (const [b, h] of [[1280, 860], [390, 780]]) {
    await pg.setViewportSize({ width: b, height: h });
    await pg.waitForTimeout(300);
    breite.push(await pg.evaluate(() => { const p = document.querySelector(".panel"), r = p.getBoundingClientRect(); return { b: innerWidth, ueber: p.scrollWidth - p.clientWidth, raus: [...document.querySelectorAll("#suggestions .sug, #suggestions .sug *")].filter((e) => { const q = e.getBoundingClientRect(); return q.width && q.right > r.right + 1; }).length, doppelt: /\(geschätzt\) \(geschätzt/.test(document.querySelector("#suggestions").textContent) }; }));
  }
  await pg.setViewportSize({ width: 1280, height: 860 });
  await pg.waitForTimeout(300);
  check("0.9.14: Einsatzvorschläge bleiben in der Seitenleiste (PC und Handy), „geschätzt“ steht nicht doppelt", breite.every((x) => x.ueber <= 1 && x.raus === 0 && !x.doppelt), JSON.stringify(breite));
  check("0.9.12: Tabellen im Abschnitt Rückzug passen in die Seitenleiste", wege.tabellen >= 2 && wege.zuBreit === 0, `${wege.tabellen} Tabellen, ${wege.zuBreit} zu breit`);

  // --- Ausdruck am Schreibtisch
  await pg.click("#tab-protokoll");
  const vorher = await zustand(pg);
  const pdf = await drucken(pg, "schreibtisch");
  await pg.waitForTimeout(300);
  const nachher = await zustand(pg);
  check("0.9.12: Ausdruck umfasst die ganze Lage statt einer Seite (bis 0.9.11: genau 1), aber keine Papierflut", pdf.seiten >= 10 && pdf.seiten <= 25, `${pdf.seiten} Seiten`);
  check("0.9.12: „TESTVERSION – nicht für den Einsatz“, Druckzeit und Seitenzahl stehen auf jeder Seite",
    pdf.text ? pdf.text.length === pdf.seiten && pdf.text.every((s, i) => /TESTVERSION – nicht für den Einsatz/.test(s) && new RegExp(`Seite ${i + 1} von ${pdf.seiten}`).test(s) && /Ausdruck \d\d\.\d\d\.\d{4}/.test(s))
      : /TESTVERSION – nicht für den Einsatz/.test(fs.readFileSync(path.join(root, "css/print.css"), "utf8")),
    pdf.text ? `${pdf.text.length} Seiten gelesen` : "pdftotext fehlt, nur die Regel in css/print.css geprüft");
  check("0.9.12: nach dem Druck ist der Bildschirm wie vorher (Ausschnitt, Reiter, Rollstand, Farben, Legende, Titel)", vorher === nachher, vorher === nachher ? "" : `vorher ${vorher} / nachher ${nachher}`);

  const papier = await druckansicht(pg, () => {
    const S = window.__wb.state, da = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const uhr = (min) => new Date(S.run.startTime + min * 60000).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    const zeilen = [...document.querySelectorAll("#druck-uebersicht tbody tr")], karte = document.querySelector(".mapfeld").getBoundingClientRect();
    const falsch = S.sug.vehicles.filter((v, i) => {
      const t = zeilen[i].innerText, w = S.sa.warnings.find((x) => x.positionId === v.id), r = S.sa.routes.find((x) => x.positionId === v.id);
      return !t.includes(v.vehicle.bezeichnung || v.vehicle.typ) || !t.includes(w.status) || !t.includes(uhr(r.readyMin)) || t.includes("nur zu Fuß") !== (!r.fahrzeug && !!r.fuss && !r.fuss.atArea) || (w.reserveMin > 0 && Number.isFinite(w.reserveMin) && !t.includes(`Aufbruch bis ${uhr(w.reserveMin)}`));
    }).length;
    return {
      titel: [...document.querySelectorAll(".card h2")].filter(da).map((h) => h.textContent.trim()),
      legende: document.querySelector(".legend").innerText, karte: [Math.round(karte.width), Math.round(karte.height)],
      knoepfe: [...document.querySelectorAll("button, select, input, textarea")].filter((e) => da(e) && !e.closest("#modal-ack") && !e.matches(".sa-link")).map((e) => e.id || e.className || e.textContent.slice(0, 20)),
      zeilen: zeilen.length, fahrzeuge: S.sug.vehicles.length, falsch, warnungen: [document.querySelectorAll("#druck-uebersicht .msg.err").length, S.sug.alerts.length],
      kopf: document.querySelector("#druck-kopf").innerText, quelle: document.querySelector("#druck-quelle").innerText, breite: document.documentElement.scrollWidth,
      protokoll: Protocol.all().filter((x) => x.typ === "ausdruck").length, namen: document.querySelector("#suggestions").innerText.match(/\d+ Fahrzeuge \(Namen in der App\)/g)?.length || 0,
    };
  });
  const teile = ["Einsatzübersicht", "Brandfläche", "Wetter", "Modellprognose", "Einsatzvorschläge", "Rückzugsflächen und Fluchtwege", "Wasserversorgung (Simulation)", "Sitzungsprotokoll", "Modellgrenzen", "Datenquellen", "Haftung und Freigabe", "Nicht gedruckt"];
  check("0.9.12: Ausdruck enthält alle Abschnitte aus allen Reitern, keine Bedienelemente, nichts breiter als die Seite",
    teile.every((t) => papier.titel.some((h) => h.replace(/^\d\w?/, "").trim() === t)) && papier.knoepfe.length === 0 && papier.breite <= 703,
    `fehlt: ${teile.filter((t) => !papier.titel.some((h) => h.replace(/^\d\w?/, "").trim() === t)).join(", ") || "nichts"}; Bedienelemente: ${papier.knoepfe.slice(0, 5).join(", ") || "keine"}; Breite ${papier.breite}`);
  check("0.9.12: Karte mit Legende (Prognose, Rückzug, Wasser), Quellenvermerk und Datenalter auf dem ersten Blatt",
    papier.karte[0] > 400 && papier.karte[0] <= 703 && papier.karte[1] > 300 && papier.karte[1] <= 592 && /Referenzlauf/.test(papier.legende) && /Fluchtweg zu Fuß/.test(papier.legende) && /Pendelroute/.test(papier.legende)
    && /Geobasis NRW/.test(papier.quelle) && /Prognose vom .*beim Druck .* alt/.test(papier.kopf) && /BEISPIELDATEN/.test(papier.kopf), `Karte ${papier.karte.join(" × ")}; ${papier.quelle.slice(0, 80)}; ${papier.kopf.slice(0, 120)}`);
  check("0.9.12: Einsatzübersicht nennt jedes eingeplante Fahrzeug mit Uhrzeit der Bereitschaft, Rückzugsstatus und spätestem Aufbruch",
    papier.zeilen >= papier.fahrzeuge && papier.fahrzeuge >= 10 && papier.falsch === 0 && papier.warnungen[0] === papier.warnungen[1] && papier.warnungen[0] > 0, `${papier.zeilen} Zeilen für ${papier.fahrzeuge} Fahrzeuge + Grundschutz, ${papier.falsch} falsch, Warnungen ${papier.warnungen.join("/")}`);
  check("0.9.12: jeder Ausdruck steht im Protokoll, lange Fahrzeuglisten sind auf Papier gezählt statt ausgeschrieben", papier.protokoll >= 3 && papier.namen >= 1, `${papier.protokoll} Einträge, ${papier.namen} Listen gekürzt`);

  // --- Offenes Kartenfenster und eingeschaltete Rettungspunkte
  await pg.click("#tab-lage");
  await pg.evaluate(() => window.__wb.setRpLayer(true));
  await pg.waitForFunction(() => document.querySelectorAll(".sx-rp-marker").length > 0, null, { timeout: 20000 });
  await pg.evaluate(() => document.querySelector(".sx-rp-marker").closest(".leaflet-marker-icon").dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await pg.waitForSelector(".leaflet-popup-content");
  await pg.waitForTimeout(400);
  const amSchirm = await pg.evaluate(() => getComputedStyle(document.querySelector(".legend")).visibility);
  const mitFenster = await druckansicht(pg, () => {
    const da = (q) => { const e = document.querySelector(q); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility === "visible"; };
    return { legende: da(".legend"), wind: da(".leaflet-control .wb-wind"), massstab: da(".leaflet-control-scale-line"), fenster: da(".leaflet-popup-content"), quelle: document.querySelector("#druck-quelle").innerText };
  });
  check("0.9.12: offenes Kartenfenster – am Bildschirm tritt die Legende zurück, auf Papier sind Legende, Wind und Maßstab da, das Fenster nicht",
    amSchirm === "hidden" && mitFenster.legende && mitFenster.wind && mitFenster.massstab && !mitFenster.fenster, JSON.stringify({ amSchirm, ...mitFenster, quelle: undefined }));
  check("0.9.12: Pflichtvermerk der Rettungspunkte steht unter der gedruckten Karte", /© KWF-Rettungspunkte v2\.21, Datenurheber, www\.rettungspunkte-forst\.de/.test(mitFenster.quelle), mitFenster.quelle.slice(0, 200));

  // --- „Fläche verwerfen“: Begründungen an den Fahrzeugen zeigen den neuen Stand (bis 0.9.11 blieb der alte Text stehen)
  const verworfen = await pg.evaluate(async () => {
    const S = window.__wb.state, passt = () => S.sug.vehicles.filter((v) => /Rückzug:/.test(v.reason)).map((v) => v.reason.includes(S.sa.warnings.find((w) => w.positionId === v.id).text));
    const alt = new Map(S.sa.warnings.map((w) => [w.positionId, w.text])), vor = passt(), ziele = {};
    for (const r of S.sa.routes) { const l = r.fahrzeug || r.fuss; if (l) ziele[l.areaId] = (ziele[l.areaId] || 0) + 1; }
    const id = Object.entries(ziele).sort((a, b) => b[1] - a[1])[0][0];
    document.querySelector(`[data-sa-dismiss="${id}"]`).click();
    await new Promise((r) => setTimeout(r, 900));
    return { vor, nach: passt(), geaendert: S.sa.warnings.filter((w) => alt.get(w.positionId) !== w.text).length, doppelt: S.sug.vehicles.filter((v) => (v.reason.match(/Rückzug:/g) || []).length > 1).length };
  });
  check("0.9.12: nach „Fläche verwerfen“ steht in jeder Fahrzeugbegründung der aktuelle Rückzugsstand",
    verworfen.vor.length >= 10 && verworfen.vor.every(Boolean) && verworfen.nach.length === verworfen.vor.length && verworfen.nach.every(Boolean) && verworfen.geaendert > 0 && verworfen.doppelt === 0,
    `${verworfen.nach.filter(Boolean).length} von ${verworfen.nach.length} aktuell, ${verworfen.geaendert} Meldungen geändert`);

  // --- Knopf und Rückfall: Browser, die afterprint nicht melden, stellen beim nächsten Tippen zurück
  const knopf = await pg.evaluate(() => {
    let n = 0; const alt = window.print; window.print = () => { n++; };
    document.querySelector("#btn-print").click(); window.print = alt;
    const vor = document.documentElement.className;
    window.dispatchEvent(new Event("beforeprint")); const im = document.documentElement.className;
    window.dispatchEvent(new Event("pointerdown")); return { n, im, zurueck: document.documentElement.className === vor };
  });
  check("0.9.12: Knopf „Drucken / PDF“ druckt; ohne afterprint stellt der nächste Tipp den Bildschirm zurück", knopf.n === 1 && /druck/.test(knopf.im) && knopf.zurueck, JSON.stringify(knopf));
  await pg.context().close();

  // --- Großer Bildschirm im Nachtmodus und Handy, gleichzeitig
  const [gross, handy] = await Promise.all([[1920, 1080, "dark", false], [390, 844, "dark", true]].map(async ([b, h, farbe, touch]) => {
    const p = await seite(b, h, farbe, touch);
    await rechnen(p);
    const vor = await zustand(p), blatt = await drucken(p, `b${b}`);
    await p.waitForTimeout(300);
    const nach = await zustand(p);
    const farben = await druckansicht(p, () => ({ karte: getComputedStyle(document.querySelector(".card")).backgroundColor, schrift: getComputedStyle(document.querySelector("#druck-uebersicht td")).color, legende: document.querySelector("#legend-body").getClientRects().length > 0, breite: document.documentElement.scrollWidth, feld: document.querySelector(".mapfeld").getBoundingClientRect().width }));
    const eng = await p.evaluate(() => [...document.querySelectorAll("#sa-panel .sa-tablewrap")].filter((e) => e.offsetHeight > 0 && e.scrollWidth > e.clientWidth + 1).length);
    await p.context().close();
    return { seiten: blatt.seiten, gleich: vor === nach, ...farben, eng };
  }));
  const hell = (x) => x.karte === "rgb(255, 255, 255)" && x.schrift === "rgb(0, 0, 0)";
  check("0.9.12: großer Bildschirm (1920 × 1080) druckt gleich groß wie der Schreibtisch, nicht verkleinert", Math.abs(gross.seiten - pdf.seiten) <= 2 && gross.feld <= 703 && gross.breite <= 703, `${gross.seiten} gegen ${pdf.seiten} Seiten, Karte ${Math.round(gross.feld)} px`);
  check("0.9.12: Handy druckt dieselbe Lage, Legende trotz eingeklappter Anzeige dabei", Math.abs(handy.seiten - pdf.seiten) <= 2 && handy.legende && handy.breite <= 703 && handy.eng === 0, `${handy.seiten} Seiten, ${handy.eng} Tabellen zu breit`);
  check("0.9.12: Nachtmodus druckt schwarz auf weiß und kommt danach zurück", hell(gross) && hell(handy) && gross.gleich && handy.gleich, JSON.stringify({ gross, handy }));
} catch (e) {
  check("Testablauf 0.9.12 Fluchtwege und Ausdruck", false, e.message);
}

// ------------------------------------------------------------------ Karten-Interaktion (0.8.0)
// Windpfeil (Maus, Touch, Tastatur, Zeitplan, A/B) und Fahrzeuge per Drag & Drop.
// Wind wird hier NICHT über "#ov-windKmh" gesetzt, damit das "*" in der Wettertabelle allein vom
// Pfeil stammt und "Zurück auf echtes Wetter" prüfbar ist.
try {
  const { hillOsm } = await import("./synth-osm.mjs");
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2, hasTouch: true });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  const cdp = await c2.newCDPSession(pg);
  const touchDrag = async (from, to, steps = 10) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y }] });
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  await pg.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  const lat0 = 50.8045, lon0 = 7.3405, rr = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (rr / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (rr / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), hillOsm(lat0, lon0));
  await pg.click("#btn-wx-sample");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });

  // 0.9.11: Auf Fingergeräten startet das Windfeld eingeklappt; dieser Ablauf prüft das ausgeklappte Feld.
  await pg.click('#wb-wind-toggle[aria-expanded="false"]');
  // 1) Kartenecke unten links: Windpfeil über Maßstab und Zoom, nichts überdeckt
  const corner = await pg.evaluate(() => {
    const c = document.querySelector(".leaflet-bottom.leaflet-left");
    const kids = [...c.children].map((e) => e.className);
    const w = document.querySelector(".wb-wind").getBoundingClientRect();
    const z = document.querySelector(".leaflet-control-zoom").getBoundingClientRect();
    const sc = document.querySelector(".leaflet-control-scale").getBoundingClientRect();
    const tools = document.querySelector(".maptools").getBoundingClientRect();
    return { kids, windBottom: w.bottom, zoomTop: z.top, scaleTop: sc.top, ueberlappt: w.bottom > sc.top + 1 || w.bottom > z.top + 1, toolbar: w.top > tools.bottom };
  });
  check("Wind: Pfeil als Leaflet-Control unten links, über Maßstab und Zoom, ohne Überdeckung und ohne die Werkzeugleiste zu berühren",
    corner.kids.length === 3 && !corner.ueberlappt && corner.toolbar, corner.kids.join(" | "));

  // 2) Tastatur: 5° / 1° fein; Stärke ändert die Richtung nicht
  await pg.locator("#wb-wind-svg").focus();
  const k0 = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  await pg.keyboard.press("ArrowRight");
  const k1 = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  await pg.keyboard.press("Shift+ArrowRight");
  const k2 = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  await pg.keyboard.press("ArrowUp");
  const k3 = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  const kmhAfter = await pg.evaluate(() => window.__wb.windOverride().kmh);
  check("Wind: Tastatur am Pfeil – Pfeiltaste 5°, Umschalt 1°, Hoch/Runter ändert nur die Stärke",
    ((k1 - k0 + 360) % 360) === 5 && ((k2 - k1 + 360) % 360) === 1 && k3 === k2 && kmhAfter !== null,
    `${k0}° -> ${k1}° -> ${k2}° -> ${k3}°, Stärke ${kmhAfter} km/h`);

  // 3) + 4) Pfeil mit der Maus drehen -> Rastung, Kennzeichnung, entprellte Neuberechnung, Protokoll
  const dial = await pg.locator("#wb-wind-svg").boundingBox();
  const cx = dial.x + dial.width / 2, cy = dial.y + dial.height / 2, rad = dial.width / 2 - 14;
  await pg.mouse.move(cx, cy - rad);
  await pg.mouse.down();
  await pg.mouse.move(cx + rad * Math.cos(-Math.PI / 4), cy + rad * Math.sin(-Math.PI / 4), { steps: 8 }); // Richtung Nordost
  await pg.mouse.up();
  const dirNow = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  const flagOn = await pg.evaluate(() => document.getElementById("wb-wind-flag").getAttribute("data-on"));
  await pg.waitForFunction((d) => { const h = window.__wb.state.run?.hours?.[0]; return h && Math.abs(h.windDirDeg - d) < 0.6; }, dirNow, { timeout: 60000 });
  const afterTurn = await pg.evaluate(() => ({
    src: window.__wb.state.run.hours[0].windSource,
    proto: Protocol.all().filter((e) => e.typ === "wind_manuell").length,
    protoText: (Protocol.all().filter((e) => e.typ === "wind_manuell").pop() || { daten: {} }).daten.text || "",
    prognose: (Protocol.all().filter((e) => e.typ === "prognose").pop() || { daten: {} }).daten.wind_manuell,
    stars: (document.querySelector("#wx-table").innerText.match(/\*/g) || []).length,
    kette: Protocol.verify().ok,
  }));
  check("Wind: Pfeil mit der Maus gedreht – Rastung 5°, Kennzeichnung „manuell überschrieben“, Neuberechnung nach ca. 300 ms, Protokoll",
    dirNow % 5 === 0 && flagOn === "1" && afterTurn.src === "pfeil" && afterTurn.proto >= 1 &&
    /MANUELL ÜBERSCHRIEBEN/.test(afterTurn.protoText) && afterTurn.prognose === true && afterTurn.stars > 0 && afterTurn.kette,
    `${dirNow}°, ${afterTurn.proto} Protokolleinträge, ${afterTurn.stars} Sternchen in der Wettertabelle`);

  // 5) Dasselbe per Touch
  const beforeTouch = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  const d2 = await pg.locator("#wb-wind-svg").boundingBox();
  const c2x = d2.x + d2.width / 2, c2y = d2.y + d2.height / 2, r2 = d2.width / 2 - 14;
  const a0 = ((beforeTouch - 90) * Math.PI) / 180;
  await touchDrag({ x: c2x + r2 * Math.cos(a0), y: c2y + r2 * Math.sin(a0) }, { x: c2x - r2, y: c2y });
  await pg.waitForTimeout(400);
  const afterTouch = Number(await pg.locator("#wb-wind-svg").getAttribute("aria-valuenow"));
  check("Wind: Pfeil per Touch gedreht (Pointer Events, ein Codeweg für Maus und Finger)",
    afterTouch !== beforeTouch && afterTouch % 5 === 0, `${beforeTouch}° -> ${afterTouch}°`);

  // 6) Zeitplan: Stützstelle in 2 h -> nur Stunden ab dann tragen die Zeitplanwerte
  const sched = await pg.evaluate(async () => {
    const t = new Date(Date.now() + 2 * 3600000);
    const hhmm = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
    document.querySelector("#wb-wind-schedule").click();
    await new Promise((r) => setTimeout(r, 100));
    const offen = !document.querySelector("#modal-wind").hidden;
    document.querySelector("#btn-wsch-add").click();
    const set = (f, v) => { const el = document.querySelector(`#wsch-table input[data-f="${f}"]`); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); };
    set("ab", hhmm); set("dirDeg", "90"); set("kmh", "33");
    document.querySelector("#btn-wsch-apply").click();
    await new Promise((r) => setTimeout(r, 120));
    return { offen, zu: document.querySelector("#modal-wind").hidden, hhmm };
  });
  await pg.waitForFunction(() => (window.__wb.state.run?.hours || []).some((h) => h.windSource === "zeitplan"), null, { timeout: 60000 });
  const schRes = await pg.evaluate(() => {
    const h = window.__wb.state.run.hours;
    return {
      quellen: h.map((r) => r.windSource),
      dirs: h.map((r) => Math.round(r.windDirDeg)),
      proto: (Protocol.all().filter((e) => e.typ === "wind_manuell").pop() || { daten: {} }).daten.zeitplan || [],
    };
  });
  const iZp = schRes.quellen.indexOf("zeitplan");
  check("Wind: Zeitplan – Stützstelle überschreibt nur die Stunden ab ihrem Zeitpunkt, davor bleibt die Pfeileinstellung",
    sched.offen && sched.zu && iZp > 0 && schRes.quellen.slice(0, iZp).every((q) => q === "pfeil") &&
    schRes.quellen.slice(iZp).every((q) => q === "zeitplan") && schRes.proto.length === 1,
    `Quellen: ${schRes.quellen.join(",")}; Richtungen: ${schRes.dirs.join(",")}`);

  // 7) Zurück auf echtes Wetter
  await pg.click("#wb-wind-reset");
  await pg.waitForFunction(() => (window.__wb.state.run?.hours?.[0]?.windSource || "echt") === "echt", null, { timeout: 60000 });
  const reset = await pg.evaluate(() => ({
    manual: Windrose.isManual(window.__wb.windOverride()),
    flag: document.getElementById("wb-wind-flag").getAttribute("data-on"),
    stars: (document.querySelector("#wx-table").innerText.match(/\*/g) || []).length,
    src: window.__wb.state.run.hours[0].windSource,
  }));
  check("Wind: „Zurück auf echtes Wetter“ – Kennzeichnung weg, Wettertabelle ohne „*“, Prognose wieder mit echtem Wind",
    reset.manual === false && reset.flag === "0" && reset.stars === 0 && reset.src === "echt", JSON.stringify(reset));

  // 8) A/B-Vergleich mit Kennzahlentabelle und beiden Konturen
  await pg.selectOption("#sc-dir", "90");
  await pg.click("#btn-scenario");
  await pg.waitForFunction(() => document.querySelector("#sc-compare")?.innerText.length > 40, null, { timeout: 60000 });
  await pg.click('#sc-compare [data-ab="AB"]');
  await pg.waitForTimeout(400);
  const ab = await pg.evaluate(() => ({
    rows: document.querySelectorAll("#sc-compare table tbody tr").length,
    legend: document.querySelector("#sc-compare .wb-ab-legend")?.innerText.replace(/\s+/g, " ") || "",
    a: document.querySelectorAll("#map path.wb-ab-a").length,
    b: document.querySelectorAll("#map path.wb-ab-b").length,
    dashA: document.querySelector("#map path.wb-ab-a")?.getAttribute("stroke-dasharray") || null,
    dashB: document.querySelector("#map path.wb-ab-b")?.getAttribute("stroke-dasharray") || null,
    shows: window.__wb.state.mapShows,
  }));
  check("Wind: A/B-Vergleich – Kennzahlentabelle, beide Konturen gleichzeitig, ohne Farbe unterscheidbar (durchgezogen/gestrichelt)",
    ab.rows >= 4 && /durchgezogen/.test(ab.legend) && /gestrichelt/.test(ab.legend) && ab.a === 1 && ab.b === 1 &&
    !ab.dashA && !!ab.dashB && ab.shows === "AB", `${ab.rows} Zeilen, Strichmuster A=${ab.dashA} B=${ab.dashB}`);
  await pg.click('#sc-compare [data-ab="A"]');
  await pg.waitForTimeout(300);

  // Screenshot Windpfeil
  await pg.evaluate(() => {
    const s0 = window.__wb.state;
    const c = s0.poly.reduce((a, q) => [a[0] + q[0] / s0.poly.length, a[1] + q[1] / s0.poly.length], [0, 0]);
    window.__wb.map.setView(c, 14, { animate: false });
    const cap = document.createElement("div");
    cap.className = "maphint"; cap.style.top = "12px"; cap.style.bottom = "auto"; cap.style.left = "12px"; cap.style.zIndex = "900";
    cap.textContent = "Test-Lage: synthetische OSM-Daten, Beispielwetter. Windpfeil unten links: Richtung ziehen, Stärke am Regler, Zeitplan, zurück auf echtes Wetter.";
    document.querySelector(".mapwrap").appendChild(cap);
    document.querySelector(".maptools").style.visibility = "hidden";
  });
  // Für das Bild eine sprechende Einstellung: Wind aus Südwest, 28 km/h, als manuell gekennzeichnet
  await pg.evaluate(() => {
    const sl = document.getElementById("wb-wind-kmh");
    sl.value = "28";
    sl.dispatchEvent(new Event("input", { bubbles: true }));
    sl.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const dial3 = await pg.locator("#wb-wind-svg").boundingBox();
  const c3x = dial3.x + dial3.width / 2, c3y = dial3.y + dial3.height / 2, r3 = dial3.width / 2 - 12;
  await pg.mouse.move(c3x, c3y - r3);
  await pg.mouse.down();
  await pg.mouse.move(c3x - r3 * Math.SQRT1_2, c3y - r3 * Math.SQRT1_2, { steps: 8 }); // aus Südwest
  await pg.mouse.up();
  await pg.mouse.move(5, 5);
  await pg.waitForTimeout(1800);
  await pg.screenshot({ path: path.join(OUT, "screenshot-wind.png") });
  check("Wind: Screenshot docs/screenshot-wind.png (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-wind.png")));
  await pg.click("#wb-wind-reset");
  // Ende der Neuberechnung abwarten statt fester 1,2 s: Unter Last war sie später fertig und zeichnete die
  // Fahrzeugliste genau beim Zugriff neu (24.12.2026).
  await pg.waitForFunction(() => { const r = window.__wb.recalc(); return !r.pending && !r.running; }, null, { timeout: 30000 });
  await pg.waitForTimeout(300);

  // 9) Fahrzeug aus der Liste auf die Karte ziehen (Maus). Vorher einen festen Kartenausschnitt um die
  //    Brandfläche setzen, damit die Ablagepunkte im Rechengebiet liegen.
  await pg.evaluate(() => {
    const s0 = window.__wb.state;
    const c = s0.poly.reduce((a, q) => [a[0] + q[0] / s0.poly.length, a[1] + q[1] / s0.poly.length], [0, 0]);
    window.__wb.map.setView(c, 14, { animate: false });
  });
  await pg.waitForTimeout(500);
  await pg.click("#tab-fahrzeuge");
  await pg.waitForTimeout(300);
  await pg.locator(".wb-veh-handle").first().scrollIntoViewIfNeeded();
  await pg.waitForTimeout(200);
  const handle = await pg.locator(".wb-veh-handle").first().boundingBox();
  const mapBox = await pg.locator("#map").boundingBox();
  const dropAt = { x: mapBox.x + mapBox.width * 0.46, y: mapBox.y + mapBox.height * 0.42 };
  await pg.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(dropAt.x, dropAt.y, { steps: 14 });
  await pg.waitForTimeout(200);
  const guides = await pg.evaluate(() => ({
    hint: document.querySelector(".wb-drag-hint")?.textContent || "",
    ghost: !document.querySelector(".wb-drag-ghost")?.hidden,
    lines: document.querySelectorAll("#map path.wb-guide-front, #map path.wb-guide-line, #map path.wb-guide-water").length,
  }));
  await pg.mouse.up();
  await pg.waitForTimeout(600);
  const dropped = await pg.evaluate(() => {
    const st = window.__wb.manual().store.all;
    const e = Protocol.all().filter((x) => x.typ === "fahrzeug_gesetzt").pop();
    return {
      n: st.length, locked: st[0] ? !!st[0].locked : false, lineId: st[0] ? st[0].lineId : null,
      marker: document.querySelectorAll("#map .veh-marker.manual").length,
      lock: document.querySelectorAll("#map .veh-marker.manual .lockmark").length,
      proto: e ? e.daten : null,
      liste: document.querySelector("#manual-list").innerText.replace(/\s+/g, " ").slice(0, 120),
    };
  });
  check("Ziehen: Fahrzeug aus der Liste auf die Karte – Hilfslinien mit Zahlen beim Ziehen, danach Marker mit Schloss, Prüfung und Protokolleintrag",
    guides.ghost && guides.lines >= 1 && /Front: \d+ m/.test(guides.hint) && dropped.n === 1 && dropped.locked &&
    dropped.marker === 1 && dropped.lock === 1 && dropped.proto && dropped.proto.von_hand === true && !!dropped.proto.pruefung,
    `Hilfslinien ${guides.lines}, Riegel ${dropped.lineId || "keiner"}, Prüfung erfüllt: ${dropped.proto ? dropped.proto.pruefung.erfuellt : "–"}`);
  check("Ziehen: Warnung mit Zahlen, wenn die Prüfung nicht erfüllt ist – sonst Begründung der erfüllten Prüfung",
    !!dropped.proto && (dropped.proto.pruefung.erfuellt
      ? /Sicherheitsannahmen erfüllt|Abstand/.test(dropped.proto.pruefung.text || "")
      : /Front .*min.*Einsatzbereitschaft .*min/.test(dropped.proto.warnung || "")),
    (dropped.proto ? (dropped.proto.warnung || dropped.proto.pruefung.text || "") : "").slice(0, 130));

  // 10) Dasselbe per Touch (zweites Fahrzeug)
  await pg.click("#tab-fahrzeuge");
  await pg.waitForTimeout(250);
  await pg.locator(".wb-veh-handle").nth(1).scrollIntoViewIfNeeded();
  await pg.waitForTimeout(200);
  const h2 = await pg.locator(".wb-veh-handle").nth(1).boundingBox();
  await touchDrag({ x: h2.x + h2.width / 2, y: h2.y + h2.height / 2 }, { x: mapBox.x + mapBox.width * 0.56, y: mapBox.y + mapBox.height * 0.46 }, 14);
  await pg.waitForTimeout(700);
  const touched = await pg.evaluate(() => {
    const e = Protocol.all().filter((x) => x.typ === "fahrzeug_gesetzt").pop();
    return { n: window.__wb.manual().store.all.length, marker: document.querySelectorAll("#map .veh-marker.manual").length, kurz: e ? (e.daten.pruefung || {}).text || "" : "" };
  });
  check("Ziehen: dasselbe per Touch (Finger) – zweites Fahrzeug liegt im Rechengebiet auf der Karte, mit Prüfung",
    touched.n === 2 && touched.marker === 2 && !/außerhalb des Rechengebiets/.test(touched.kurz), `${touched.n} Fahrzeuge; ${touched.kurz.slice(0, 90)}`);

  // 10b) Drittes Fahrzeug direkt an eine Riegellinie ziehen -> Zuordnung und ggf. Anpassung der Linie
  //      (das Zellkriterium dafür ist Suggest.lineCellsOk, dieselbe Funktion wie in evalCells)
  const lineTarget = await pg.evaluate(() => {
    const s0 = window.__wb.state;
    if (!s0.sug || !s0.sug.lines.length) return null;
    const l = s0.sug.lines[0];
    const mid = l.latlngs[Math.floor(l.latlngs.length / 2)];
    const m = window.__wb.map;
    if (!m.getBounds().contains(mid)) m.setView(mid, Math.max(m.getZoom(), 14), { animate: false });
    const p0 = m.latLngToContainerPoint(mid);
    const r0 = m.getContainer().getBoundingClientRect();
    return { id: l.id, x: r0.left + p0.x, y: r0.top + p0.y, len: Math.round(l.lengthM) };
  });
  if (lineTarget) {
    await pg.click("#tab-fahrzeuge");
    await pg.waitForTimeout(250);
    await pg.locator(".wb-veh-handle").nth(2).scrollIntoViewIfNeeded();
    await pg.waitForTimeout(200);
    const h3 = await pg.locator(".wb-veh-handle").nth(2).boundingBox();
    await pg.mouse.move(h3.x + h3.width / 2, h3.y + h3.height / 2);
    await pg.mouse.down();
    await pg.mouse.move(lineTarget.x, lineTarget.y, { steps: 16 });
    await pg.waitForTimeout(150);
    await pg.mouse.up();
    await pg.waitForTimeout(700);
    const onLine = await pg.evaluate((id) => {
      const rec = window.__wb.manual().store.all.find((r) => r.lineId === id);
      const e = Protocol.all().filter((x) => x.typ === "fahrzeug_gesetzt").pop();
      const l = window.__wb.state.sug.lines.find((q) => q.id === id);
      return { zugeordnet: !!rec, riegel: e ? e.daten.riegel : null, anpassung: e ? e.daten.linie_angepasst : null, len: l ? Math.round(l.lengthM) : null, gesperrt: l ? !!l.locked : null };
    }, lineTarget.id);
    check("Ziehen: Ablage an einer Riegellinie – Zuordnung zur Linie, sichere Anpassung oder begründet unverändert (Kriterium aus js/suggest.js)",
      onLine.zugeordnet && onLine.riegel === lineTarget.id && !!onLine.anpassung && typeof onLine.anpassung.modus === "string" &&
      (onLine.anpassung.geaendert ? onLine.gesperrt === true : String(onLine.anpassung.begruendung || "").length > 10),
      `Linie ${lineTarget.id}: ${lineTarget.len} m -> ${onLine.len} m, Modus ${onLine.anpassung ? onLine.anpassung.modus : "–"}, Begründung: ${onLine.anpassung ? String(onLine.anpassung.begruendung).slice(0, 80) : "–"}`);
  } else {
    check("Ziehen: Ablage an einer Riegellinie – Zuordnung zur Linie", false, "keine Riegellinie in dieser Lage");
  }

  // Screenshot Drag & Drop
  await pg.click("#tab-lage");
  await pg.waitForTimeout(300);
  await pg.evaluate(() => { document.querySelector("#manual-list").scrollIntoView(); document.querySelector(".maptools").style.visibility = "hidden"; });
  await pg.mouse.move(5, 5);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: path.join(OUT, "screenshot-drag.png") });
  check("Ziehen: Screenshot docs/screenshot-drag.png (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-drag.png")));

  // 11) Vorschläge neu berechnen: gesperrte Handstandorte bleiben stehen, Unterschiedstext
  const before = await pg.evaluate(() => window.__wb.manual().store.all.map((r) => [r.id, +r.lat.toFixed(6), +r.lon.toFixed(6)]));
  await pg.click("#btn-resuggest");
  await pg.waitForTimeout(1500);
  const after = await pg.evaluate(() => ({
    pos: window.__wb.manual().store.all.map((r) => [r.id, +r.lat.toFixed(6), +r.lon.toFixed(6)]),
    diff: document.querySelector("#sug-diff").innerText.replace(/\s+/g, " "),
    locked: [...window.__wb.state.sugState.locked.keys()].filter((k) => k.startsWith("fahrzeug:")).length,
  }));
  check("Ziehen: „Vorschläge neu berechnen“ setzt gesperrte Handstandorte nicht um und nennt den Unterschied",
    JSON.stringify(before) === JSON.stringify(after.pos) && after.locked >= 2 && /Von Hand gesetzte, gesperrte Fahrzeuge bleiben stehen/.test(after.diff),
    after.diff.slice(0, 140));

  // 12) Entfernen und Rückgängig
  const undo = await pg.evaluate(async () => {
    const vorher = window.__wb.manual().store.all.length;
    const id = window.__wb.manual().store.all[0].id;
    document.querySelector(`#manual-list [data-man-act="remove"][data-id="${id}"]`).click();
    await new Promise((r) => setTimeout(r, 200));
    const nach = window.__wb.manual().store.all.length;
    document.querySelector('#manual-list [data-man-act="undo"]').click();
    await new Promise((r) => setTimeout(r, 200));
    return { vorher, nach, wieder: window.__wb.manual().store.all.length, proto: Protocol.all().some((e) => e.typ === "fahrzeug_entfernt"), undoProto: Protocol.all().some((e) => e.typ === "rueckgaengig") };
  });
  check("Ziehen: Entfernen und Rückgängig (flache Schnappschüsse, Tiefe 20) mit Protokolleinträgen",
    undo.nach === undo.vorher - 1 && undo.wieder === undo.vorher && undo.proto && undo.undoProto, JSON.stringify(undo));
  await c2.close();
} catch (e) {
  check("Testablauf Karten-Interaktion", false, e.message);
}

// ------------------------------------------------------------------ Trockenheit / Vorgeschichte (0.9.0)
// Open-Meteo ist im Test gesperrt: zuerst das Verhalten OHNE Vorgeschichte (klarer Hinweis, keine
// erfundenen Werte, Prognose läuft weiter), danach mit einer SYNTHETISCHEN Vorgeschichte über den
// Testhook (tests/fuelhistory-scenarios.cjs, kein echtes Wetter).
try {
  const SZ = require("./fuelhistory-scenarios.cjs");
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());

  // 1) Bedienfeld vorhanden, Vortage 30-60 einstellbar, Vorgabe 60
  const panel0 = await pg.evaluate(() => {
    const sel = document.getElementById("fh-days");
    return {
      optionen: [...sel.options].map((o) => Number(o.value)),
      vorgabe: Number(sel.value), schalter: document.getElementById("fh-on").checked,
      tab: document.querySelectorAll(".tabs .tab").length,
      sichtbar: !document.getElementById("panel-lage").hidden && !!document.getElementById("sec-trockenheit"),
      param: window.PARAMS.trockenheit.abruf.pastDaysDefault,
    };
  });
  check("Trockenheit: Bedienfeld im Reiter „Lage“ (kein sechster Reiter), Vortage 30–60 einstellbar, Vorgabe aus den Moduldefaults",
    panel0.tab === 5 && panel0.sichtbar && panel0.vorgabe === panel0.param && panel0.vorgabe === 60
    && Math.min(...panel0.optionen) === 30 && Math.max(...panel0.optionen) === 60 && panel0.optionen.length >= 3,
    JSON.stringify(panel0));

  // 2) Ohne Netz: Abruf scheitert sichtbar, keine erfundenen Zahlen
  await pg.click("#fh-load");
  await pg.waitForFunction(() => !!window.__wb.fuelhistory(), null, { timeout: 40000 });
  const fb = await pg.evaluate(() => {
    const st = window.__wb.fuelhistory();
    const txt = (id) => document.getElementById(id).innerText.replace(/\s+/g, " ");
    return { active: st.active, kind: st.kind, hinweis: txt("trockenheit-hinweis"), msgs: txt("fh-msgs"),
      kpi: document.querySelector("#fh-kpi tbody").textContent.replace(/\s+/g, " "),
      ampel: txt("fh-ampel-txt"),
      proto: Protocol.all().filter((e) => e.typ === "trockenheit").pop() };
  });
  check("Trockenheit ohne Netz: klarer Hinweis, keine erfundenen Werte, Protokolleintrag",
    fb.active === false && fb.kind === "fallback" && /Keine Wettervorgeschichte/.test(fb.hinweis)
    && /unbekannt/.test(fb.ampel) && !/FWI/.test(fb.kpi) && /Keine Vorgeschichte|ausgeschaltet/.test(fb.kpi)
    && fb.proto && fb.proto.daten.ausgewertet === false && fb.proto.daten.fwi === null && fb.proto.daten.vortage_ausgewertet === 0,
    `${fb.hinweis.slice(0, 110)} | Protokoll: ${fb.proto ? JSON.stringify({ a: fb.proto.daten.ausgewertet, f: fb.proto.daten.fwi }) : "fehlt"}`);

  // 3) Prognose läuft ohne Vorgeschichte weiter, der Rückfall ist gekennzeichnet
  const pts = [[50.858, 7.334], [50.8585, 7.3355], [50.8575, 7.336]];
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.click("#btn-wx-sample");
  await pg.click("#wx-override summary");
  for (const [k, v] of [["windKmh", "16"], ["windDirDeg", "225"], ["tempC", "29"], ["rh", "30"]]) { await pg.fill(`#ov-${k}`, v); await pg.locator(`#ov-${k}`).dispatchEvent("change"); }
  await pg.click("#btn-run");
  await pg.waitForSelector("#results table", { timeout: 90000 });
  await pg.waitForFunction(() => !!(window.__wb.state.run && window.__wb.state.run.finishedAt), null, { timeout: 90000 });
  const ohne = await pg.evaluate(() => {
    const run = window.__wb.state.run;
    return { meta: [...document.querySelectorAll("#results .meta div")].map((d) => d.innerText).find((t) => /Trockenheit/.test(t)) || "",
      warn: [...document.querySelectorAll("#results .msg")].map((d) => d.innerText).join(" ").replace(/\s+/g, " "),
      drought: run.result.drought, refHa: run.metrics.perH[3].refHa, moegl: run.metrics.perH[3].possibleHa };
  });
  check("Trockenheit ohne Vorgeschichte: Prognose läuft weiter, Rückfall gekennzeichnet, Unsicherheitsband breiter",
    /aus \(keine Vorgeschichte/.test(ohne.meta) && /Feuchte wie bisher/.test(ohne.meta)
    && /Keine Wettervorgeschichte/.test(ohne.warn) && ohne.drought.moistureSeries === false
    && Math.abs(ohne.drought.ensembleFaktor - 1.8) < 1e-9 && ohne.drought.irFaktor === 1,
    `${ohne.meta.slice(0, 120)} | Band ×${ohne.drought.ensembleFaktor}`);

  // 4) Synthetische Vorgeschichte (60 trockene Tage) einspielen: Ampel, FWI, Vortage, Datenalter
  const now = Date.now();
  const histT = SZ.make("trocken", { days: 60, now });
  await pg.evaluate(([h, n]) => window.__wb.injectFuelHistory({ rows: h.rows, kind: "demo", fetchedAt: n }, "SYNTHETISCHES SZENARIO „trocken“ (Test, kein echtes Wetter)"), [histT, now]);
  const mit = await pg.evaluate(() => {
    document.getElementById("fh-kpi-box").open = true; // Kennzahlen/Rechenweg sind zugeklappt
    const st = window.__wb.fuelhistory();
    return { ampel: st.level.ampel, label: st.level.label, fwi: st.fwi.last.fwi, dc: st.fwi.last.dc, bui: st.fwi.last.bui,
      tage: st.pastDaysGenutzt, stunden: st.hours, mittag: st.fwiTage,
      hinweis: document.getElementById("trockenheit-hinweis").innerText.replace(/\s+/g, " "),
      kpiZeilen: document.querySelectorAll("#fh-kpi tbody tr").length,
      rechenweg: document.getElementById("fh-kpi-note").innerText.replace(/\s+/g, " "),
      feuchte: st.dead.current };
  });
  check("Trockenheit mit Vorgeschichte: Ampel, FWI-Einstufung, Vortage, Datenalter und Rechenweg sichtbar",
    mit.ampel === "rot" && mit.fwi > 21 && Math.round(mit.tage) === 60 && mit.stunden > 1400 && mit.mittag >= 59
    && /60 Vortage ausgewertet/.test(mit.hinweis) && /Datenalter/.test(mit.hinweis) && mit.kpiZeilen >= 15
    && /Van Wagner \(1987\)/.test(mit.rechenweg) && /Startwerte FFMC 85/.test(mit.rechenweg),
    `Ampel ${mit.ampel}, FWI ${mit.fwi.toFixed(1)}, DC ${mit.dc.toFixed(0)}, ${Math.round(mit.tage)} Tage, ${mit.kpiZeilen} Kennzahlen`);

  // 5) Zweite Prognose mit Vorgeschichte: gleiches Einsatztagwetter, größere Fläche
  const t1 = await pg.evaluate(() => window.__wb.state.run.finishedAt);
  await pg.click("#btn-run");
  await pg.waitForFunction((t) => window.__wb.state.run && window.__wb.state.run.finishedAt !== t, t1, { timeout: 90000 });
  const run2 = await pg.evaluate(() => {
    const run = window.__wb.state.run;
    return { meta: [...document.querySelectorAll("#results .meta div")].map((d) => d.innerText).find((t) => /Trockenheit/.test(t)) || "",
      drought: run.result.drought, refHa: run.metrics.perH[3].refHa,
      proto: Protocol.all().filter((e) => e.typ === "prognose").pop().daten.trockenheit };
  });
  check("Trockenheit: Vorgeschichte geht in die Prognose ein (Basisfeuchte je Stunde + Dürre-Faktor) und steht im Protokoll",
    run2.drought.active === true && run2.drought.moistureSeries === true && run2.drought.hours === 7
    && run2.drought.irFaktor > 1 && run2.drought.irFaktor <= 1.2 + 1e-9
    && run2.refHa > ohne.refHa && /aktiv/.test(run2.meta) && /FWI/.test(run2.meta)
    && run2.proto && run2.proto.aktiv === true && run2.proto.vortage_ausgewertet === 60 && run2.proto.fwi > 21,
    `Fläche 6 h ${run2.refHa.toFixed(2)} ha gegen ${ohne.refHa.toFixed(2)} ha ohne Vorgeschichte, I_R ×${run2.drought.irFaktor.toFixed(2)}`);

  // 6) Vortage umstellen (30) und erneut einspielen: nur noch 30 Tage werden ausgewertet
  await pg.selectOption("#fh-days", "30");
  await pg.waitForTimeout(300);
  await pg.evaluate(([h, n]) => window.__wb.injectFuelHistory({ rows: h.rows, kind: "demo", fetchedAt: n }, "SYNTHETISCHES SZENARIO „trocken“ (Test, kein echtes Wetter)"), [histT, now]);
  const tage30 = await pg.evaluate(() => {
    const st = window.__wb.fuelhistory();
    return { angefragt: st.pastDaysAngefragt, genutzt: st.pastDaysGenutzt, opt: window.__wb.fhOptions().pastDays, gespeichert: JSON.parse(localStorage.getItem("wb_fh_opt") || "{}").pastDays };
  });
  check("Trockenheit: Zahl der Vortage ist einstellbar (30–60) und wird gespeichert",
    tage30.angefragt === 30 && Math.round(tage30.genutzt) === 30 && tage30.opt === 30 && tage30.gespeichert === 30,
    JSON.stringify(tage30));

  // 7) GeoJSON-Export trägt die Trockenheitskennzahlen (Knopf liegt im Reiter „Protokoll“)
  await pg.evaluate(([h, n]) => window.__wb.injectFuelHistory({ rows: h.rows, kind: "demo", fetchedAt: n }, "SYNTHETISCHES SZENARIO „trocken“ (Test, kein echtes Wetter)"), [histT, now]);
  await pg.click("#tab-protokoll");
  await pg.click("#btn-geojson");
  const geo = await pg.evaluate(() => {
    const fc = JSON.parse(document.getElementById("exp-text").value);
    const bf = fc.features.find((f) => f.properties.typ === "brandflaeche");
    const pr = fc.features.find((f) => f.properties.typ === "prognose");
    return { bf: bf ? bf.properties : null, prog: pr ? pr.properties : null };
  });
  await pg.click("#btn-exp-close");
  await pg.click("#tab-lage");
  check("Trockenheit: GeoJSON-Export enthält FWI, Einstufung, Vortage, Datenalter und Kopplungsfaktoren",
    geo.bf && typeof geo.bf.fwi === "number" && typeof geo.bf.dc === "number" && geo.bf.trockenheit_vortage === 30
    && typeof geo.bf.trockenheit_datenalter_h === "number" && /amtliche/.test(geo.bf.trockenheit_hinweis)
    && geo.prog && typeof geo.prog.fwi === "number" && typeof geo.prog.faktor_reaktionsintensitaet === "number",
    `Brandfläche: ${geo.bf ? `${geo.bf.trockenheit}, FWI ${geo.bf.fwi}, ${geo.bf.trockenheit_vortage} Vortage` : "fehlt"}`);

  // 8) Tag-/Nachtmodus: Diagramm wird neu gezeichnet, keine Fehler
  const theme = await pg.evaluate(async () => {
    const cv = document.getElementById("fh-chart");
    const vor = document.documentElement.getAttribute("data-theme");
    document.getElementById("btn-theme").click();
    await new Promise((r) => setTimeout(r, 300));
    const nach = document.documentElement.getAttribute("data-theme");
    const g = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let gesetzt = 0;
    for (let i = 3; i < g.length; i += 4000) if (g[i] > 0) gesetzt++;
    document.getElementById("btn-theme").click();
    await new Promise((r) => setTimeout(r, 300));
    return { vor, nach, zurueck: document.documentElement.getAttribute("data-theme"), breite: cv.width, gesetzt };
  });
  check("Trockenheit: Tag-/Nachtmodus zeichnet das Diagramm neu (Canvas gefüllt)",
    theme.nach !== theme.vor && theme.breite > 0 && theme.gesetzt > 0, JSON.stringify(theme));

  // 9) Screenshot des Abschnitts (deviceScaleFactor 2): wieder 60 Vortage, Ampel + Diagramm + Kennzahlen
  await pg.selectOption("#fh-days", "60");
  await pg.waitForTimeout(300);
  await pg.evaluate(([h, n]) => window.__wb.injectFuelHistory({ rows: h.rows, kind: "demo", fetchedAt: n }, "SYNTHETISCHES SZENARIO „trocken“ (Test, kein echtes Wetter)"), [histT, now]);
  await pg.evaluate(() => {
    document.getElementById("fh-kpi-box").open = true;
    document.getElementById("tab-lage").click();
    document.getElementById("fh-ampel").scrollIntoView({ block: "start" });
    document.querySelector(".panel").scrollBy(0, -90);
  });
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: path.join(OUT, "screenshot-trockenheit.png") });
  check("Trockenheit: Screenshot docs/screenshot-trockenheit.png (deviceScaleFactor 2) erstellt", fs.existsSync(path.join(OUT, "screenshot-trockenheit.png")));

  // 10) Nichts läuft aus dem Bedienfeld heraus (Lehre aus 0.7.0/0.8.0: zu breite Modul-UIs)
  const geo2 = await pg.evaluate(() => {
    const sec = document.getElementById("sec-trockenheit"), panel = document.querySelector(".panel");
    const pr = panel.getBoundingClientRect();
    const raus = [];
    for (const el of sec.querySelectorAll("button, select, input, table, canvas, summary, p, li")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > pr.right + 1 || r.left < pr.left - 1) raus.push(el.id || el.className || el.tagName);
    }
    const btn = document.getElementById("fh-load").getBoundingClientRect();
    return { panelBreite: Math.round(pr.width), abschnittBreite: Math.round(sec.getBoundingClientRect().width),
      scrollBreite: sec.scrollWidth, hoehe: Math.round(sec.getBoundingClientRect().height),
      knopfHoehe: Math.round(btn.height), raus };
  });
  check("Trockenheit: Bedienfeld passt in die Seitenleiste (nichts ragt heraus, Knöpfe ≥ 44 px hoch)",
    geo2.raus.length === 0 && geo2.scrollBreite <= geo2.abschnittBreite + 2 && geo2.knopfHoehe >= 44,
    `Seitenleiste ${geo2.panelBreite} px, Abschnitt ${geo2.abschnittBreite} px (Inhalt ${geo2.scrollBreite} px, Höhe ${geo2.hoehe} px), Knopf ${geo2.knopfHoehe} px`);
  await c2.close();
} catch (e) {
  check("Testablauf Trockenheit", false, e.message);
}

// ------------------------------------------------------------------ Version 0.9.1: Bedienung der Karte
// Festlegungen des Auftraggebers vom 29.11.2026 und die gemeldete Fehlfunktion „Kartenausschnitt
// springt zurück“. Eigener Lauf (deviceScaleFactor 2), damit die Höhenmessungen vergleichbar sind.
try {
  const c2 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 });
  const pg = await c2.newPage();
  pg.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());

  // 1) „Mein Standort“ ist ersatzlos entfernt, „Auf Lage zoomen“ ist an seiner Stelle
  const tools = await pg.evaluate(() => ({
    ids: [...document.querySelectorAll(".maptools button")].map((b) => b.id),
    texte: [...document.querySelectorAll(".maptools button")].map((b) => b.textContent.trim()),
    gps: !!document.getElementById("btn-gps"),
    geo: /navigator\.geolocation/.test(document.documentElement.innerHTML),
  }));
  check("0.9.1: Knopf „Mein Standort“ entfernt, kein Geolocation-Aufruf mehr, „Auf Lage zoomen“ vorhanden",
    !tools.gps && !tools.texte.some((t) => /Mein Standort/.test(t)) && tools.ids.includes("btn-fit"),
    tools.texte.join(" | "));

  // 2) Startradius 10 m wählbar, Hinweis auf die 25-m-Auflösung direkt an der Auswahl
  const radius = await pg.evaluate(() => ({
    werte: [...document.querySelectorAll("#sel-radius option")].map((o) => o.value),
    hinweis: (document.getElementById("radius-hint") || {}).textContent || "",
    beschrieben: document.getElementById("sel-radius").getAttribute("aria-describedby"),
  }));
  check("0.9.1: Startradius 10 m wählbar und als Rundung auf eine 25-m-Rasterzelle gekennzeichnet",
    radius.werte.join(",") === "10,25,50,100,200" && /25 m/.test(radius.hinweis) && /Rasterzelle/.test(radius.hinweis) && radius.beschrieben === "radius-hint",
    `${radius.werte.join("/")} m; Hinweis: ${radius.hinweis.replace(/\s+/g, " ").slice(0, 90)}`);

  // ---- 0.9.2 (C2): erzeugte Kreisfläche trägt EINEN Mittelpunktgriff statt 24 Eckpunktgriffen
  for (const rTest of [10, 200]) {
    await pg.evaluate(([la, lo, r]) => window.__wb.setIgnitionPoint(la, lo, r), [50.8045, 7.3405, rTest]);
    await pg.waitForTimeout(400);
    const c2 = await pg.evaluate(() => ({
      punkte: window.__wb.state.poly.length,
      kreis: window.__wb.polyCircle(),
      griffe: document.querySelectorAll("#map .vx-marker").length,
      mitte: document.querySelectorAll("#map .vx-marker.center").length,
      radiusText: (document.querySelector("#map .vx-marker.center .r") || {}).textContent || "",
      status: (document.getElementById("poly-status") || {}).innerText || "",
      umwandeln: !!document.getElementById("btn-poly-vertices"),
    }));
    check(`0.9.2 (C2): erzeugte Kreisfläche bei ${rTest} m Radius – ein Mittelpunktgriff mit Radiusanzeige, keine Eckpunktgriffe`,
      c2.punkte === 24 && c2.griffe === 1 && c2.mitte === 1 && c2.kreis && c2.kreis.r === rTest
      && c2.radiusText.includes(String(rTest)) && /Kreisfläche/.test(c2.status) && c2.umwandeln,
      `${c2.punkte} Eckpunkte, ${c2.griffe} Griff(e) (${c2.mitte} Mittelpunkt), Anzeige „${c2.radiusText}“`);
  }
  // Radius über die Auswahl ändern: Fläche und Anzeige folgen, Griffanzahl bleibt 1
  await pg.selectOption("#sel-radius", "100");
  await pg.waitForTimeout(400);
  const c2r = await pg.evaluate(() => ({
    r: window.__wb.polyCircle() ? window.__wb.polyCircle().r : null,
    griffe: document.querySelectorAll("#map .vx-marker").length,
    radiusText: (document.querySelector("#map .vx-marker.center .r") || {}).textContent || "",
    protokoll: Protocol.all().filter((e) => e.typ === "brandflaeche").pop().daten.text,
    kette: Protocol.verify().ok,
  }));
  check("0.9.2 (C2): Radius der erzeugten Kreisfläche über die Auswahl änderbar, Änderung protokolliert",
    c2r.r === 100 && c2r.griffe === 1 && c2r.radiusText.includes("100") && /Radius der erzeugten Kreisfläche auf 100 m/.test(c2r.protokoll) && c2r.kette,
    `${c2r.r} m, Anzeige „${c2r.radiusText}“, Protokoll: ${String(c2r.protokoll).slice(0, 80)}`);
  // Umwandlung in eine handgezeichnete Fläche: 24 Eckpunktgriffe, Radiusauswahl wirkt nicht mehr
  await pg.click("#btn-poly-vertices");
  await pg.waitForTimeout(400);
  const c2v = await pg.evaluate(async () => {
    const vorher = window.__wb.state.poly.map((p) => p.slice());
    document.getElementById("sel-radius").value = "25";
    document.getElementById("sel-radius").dispatchEvent(new Event("change"));
    await new Promise((r) => setTimeout(r, 300));
    return {
      kreis: window.__wb.polyCircle(),
      griffe: document.querySelectorAll("#map .vx-marker").length,
      mitte: document.querySelectorAll("#map .vx-marker.center").length,
      unveraendert: JSON.stringify(vorher) === JSON.stringify(window.__wb.state.poly),
      status: (document.getElementById("poly-status") || {}).innerText || "",
    };
  });
  check("0.9.2 (C2): „Eckpunkte bearbeiten“ macht aus der Kreisfläche eine handgezeichnete Fläche (24 Griffe), Radiusauswahl wirkt darauf nicht mehr",
    c2v.kreis === null && c2v.griffe === 24 && c2v.mitte === 0 && c2v.unveraendert && /24 Punkten/.test(c2v.status),
    `${c2v.griffe} Griffe, Kreismerkmal ${c2v.kreis === null ? "entfernt" : "noch da"}, Fläche ${c2v.unveraendert ? "unverändert" : "GEÄNDERT"}`);
  // Handgezeichnete Flächen behalten ihre Eckpunkte (Gegenprobe)
  await pg.evaluate((p) => window.__wb.setPolygon(p), [[50.8045, 7.3405], [50.8055, 7.3415], [50.8035, 7.3425]]);
  await pg.waitForTimeout(400);
  check("0.9.2 (C2): handgezeichnete Fläche behält ihre Eckpunktgriffe, kein Mittelpunktgriff",
    (await pg.locator("#map .vx-marker").count()) === 3 && (await pg.locator("#map .vx-marker.center").count()) === 0
    && (await pg.evaluate(() => window.__wb.polyCircle())) === null);

  // Lage aufbauen (synthetische OSM-Daten, Beispielwetter)
  const lat0 = 50.8045, lon0 = 7.3405, rr = 60;
  const pts = Array.from({ length: 12 }, (_, k) => [lat0 + (rr / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon0 + (rr / (111195 * Math.cos((lat0 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg.evaluate((p) => window.__wb.setPolygon(p), pts);
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), synthOsm(lat0, lon0));
  await pg.click("#btn-wx-sample");
  await pg.click("#btn-run");
  await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });

  // 3) Der Kartenausschnitt bleibt bei jeder Änderung stehen (gemeldete Fehlfunktion)
  const view = () => pg.evaluate(() => { const m = window.__wb.map; const c = m.getCenter(); return { z: m.getZoom(), lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) }; });
  const same = (a, b) => a.z === b.z && Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lon - b.lon) < 1e-5;
  // Anwender zoomt bewusst hinein und verschiebt
  await pg.evaluate(() => window.__wb.map.setView([50.8045, 7.3405], 17, { animate: false }));
  await pg.waitForTimeout(300);
  const v0 = await view();
  const schritte = [];
  const step = async (name, fn, waitMs = 900) => {
    const before = await view();
    await fn();
    await pg.waitForTimeout(waitMs);
    const after = await view();
    schritte.push({ name, ok: same(before, after), before, after });
  };
  // Windpfeil drehen (Tastatur, damit es deterministisch ist) -> entprellte Neuberechnung
  await step("Windpfeil drehen + Neuberechnung", async () => {
    await pg.focus("#wb-wind-svg");
    await pg.keyboard.press("ArrowRight");
    await pg.waitForFunction(() => !document.getElementById("wb-wind-progress") || document.getElementById("wb-wind-progress").hidden, null, { timeout: 60000 });
  }, 1500);
  await step("Darstellung umschalten (Raster/Kontur)", async () => { await pg.evaluate(() => window.__wb.setDisplay("raster")); });
  await step("Darstellung zurückschalten", async () => { await pg.evaluate(() => window.__wb.setDisplay("kontur")); });
  await step("Prognose neu berechnen (Knopf)", async () => {
    await pg.click("#btn-run");
    await pg.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  }, 1200);
  await step("Fahrzeug auf der Karte verschieben", async () => {
    await pg.evaluate(() => {
      const s = window.__wb.state, v = s.sug.vehicles.find((x) => !x.stage);
      if (v) window.__wb.moveVehicle(v, v.lat + 0.0012, v.lon + 0.0012);
    });
  });
  await step("Zeithorizont wechseln", async () => {
    await pg.evaluate(() => { const b = document.querySelector("[data-h]"); if (b) b.click(); });
  });
  await step("OSM-Daten erneut einspielen", async () => {
    await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), synthOsm(lat0, lon0));
  });
  await step("Reiter wechseln (Wasser) und zurück", async () => {
    await pg.click("#tab-wasser"); await pg.waitForTimeout(600); await pg.click("#tab-lage");
  });
  const schlecht = schritte.filter((s) => !s.ok);
  check("0.9.1: Kartenausschnitt bleibt bei jeder Änderung stehen (Zoom und Mittelpunkt unverändert)",
    schlecht.length === 0,
    schlecht.length ? schlecht.map((s) => `${s.name}: z ${s.before.z}->${s.after.z}, ${s.before.lat}/${s.before.lon} -> ${s.after.lat}/${s.after.lon}`).join(" ; ")
      : `${schritte.length} Aktionen geprüft, Ansicht blieb bei Zoom ${v0.z} / ${v0.lat}, ${v0.lon}`);

  // 4) Erlaubte Fälle zoomen weiterhin: Knopf „Auf Lage zoomen“ und Klick auf einen Listeneintrag
  const vorFit = await view();
  await pg.click("#btn-fit");
  await pg.waitForTimeout(600);
  const nachFit = await view();
  check("0.9.1: Knopf „Auf Lage zoomen“ setzt die Ansicht bewusst auf Brandfläche und Prognose",
    !same(vorFit, nachFit) && (await pg.evaluate(() => window.__wb.map.getBounds().contains(window.__wb.state.lageBounds))),
    `Zoom ${vorFit.z} -> ${nachFit.z}`);
  await pg.evaluate(() => window.__wb.map.setView([50.8045, 7.3405], 17, { animate: false }));
  await pg.waitForTimeout(300);
  const vorListe = await view();
  await pg.evaluate(() => { const b = document.querySelector('#suggestions .sug [data-act="zoom"]'); if (b) b.click(); });
  await pg.waitForTimeout(600);
  const nachListe = await view();
  check("0.9.1: Klick auf einen Listeneintrag („Zeigen“) zoomt weiterhin",
    !same(vorListe, nachListe), `Zoom ${vorListe.z} -> ${nachListe.z}, Mitte ${nachListe.lat}/${nachListe.lon}`);

  // 5) Hinweis, wenn die Lage über den Ausschnitt hinausreicht – ohne Zwangszoom
  await pg.evaluate(() => window.__wb.map.setView([50.8045, 7.3405], 18, { animate: false }));
  await pg.waitForTimeout(500);
  const off = await pg.evaluate(() => {
    const h = document.getElementById("map-offview");
    const m = window.__wb.map, c = m.getCenter();
    return { sichtbar: !h.hidden, text: document.getElementById("map-offview-text").textContent, knopf: !!document.getElementById("btn-offview-fit"), z: m.getZoom(), lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) };
  });
  check("0.9.1: Hinweis „Lage setzt sich außerhalb fort“ mit Knopf, ohne die Ansicht zu verändern",
    off.sichtbar && /außerhalb/.test(off.text) && off.knopf && off.z === 18,
    `${off.text} (Zoom ${off.z})`);

  // 6) Windfeld ein- und ausklappbar; Höhen messen (Festlegung 29.11.2026)
  const windGeo = async () => pg.evaluate(() => {
    const box = document.querySelector(".wb-wind");
    const r = box.getBoundingClientRect();
    const body = document.getElementById("wb-wind-body");
    const tgl = document.getElementById("wb-wind-toggle");
    const svg = document.getElementById("wb-wind-svg").getBoundingClientRect();
    const mapR = document.getElementById("map").getBoundingClientRect();
    const scale = document.querySelector(".leaflet-control-scale"), zoom = document.querySelector(".leaflet-control-zoom");
    const sr = scale && scale.getBoundingClientRect(), zr = zoom && zoom.getBoundingClientRect();
    const sichtbarUndFrei = (el) => {
      if (!el) return false;
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) return false;
      const top = document.elementFromPoint(Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2));
      return !!top && (el === top || el.contains(top) || top.contains(el));
    };
    return {
      hoehe: Math.round(r.height), breite: Math.round(r.width), mapHoehe: Math.round(mapR.height),
      offen: tgl.getAttribute("aria-expanded") === "true", bodyHidden: body.hidden,
      pfeilSichtbar: svg.width > 40 && svg.height > 40,
      kurztext: document.getElementById("wb-wind-label").textContent.trim(),
      flagOn: document.getElementById("wb-wind-flag").getAttribute("data-on"),
      toggleHoehe: Math.round(tgl.getBoundingClientRect().height),
      skalaFrei: sichtbarUndFrei(scale), zoomFrei: sichtbarUndFrei(zoom),
      skalaTop: sr ? Math.round(sr.top) : null, zoomTop: zr ? Math.round(zr.top) : null,
      windTop: Math.round(r.top), windBottom: Math.round(r.bottom),
    };
  });
  const offenGeo = await windGeo();
  await pg.click("#wb-wind-toggle");
  await pg.waitForTimeout(300);
  const zuGeo = await windGeo();
  check("0.9.1: Windfeld lässt sich einklappen; Pfeil, Kurztext und Kennzeichnung bleiben sichtbar",
    !zuGeo.offen && zuGeo.bodyHidden && zuGeo.pfeilSichtbar && zuGeo.kurztext.length > 3 && zuGeo.hoehe < offenGeo.hoehe * 0.7,
    `Karte ${offenGeo.mapHoehe} px hoch: ausgeklappt ${offenGeo.hoehe} px, eingeklappt ${zuGeo.hoehe} px (Breite ${zuGeo.breite} px), Kurztext „${zuGeo.kurztext}“`);
  check("0.9.1: Maßstab und Zoomknöpfe bleiben in beiden Zuständen erreichbar und unverdeckt",
    offenGeo.skalaFrei && offenGeo.zoomFrei && zuGeo.skalaFrei && zuGeo.zoomFrei,
    `ausgeklappt Maßstab ${offenGeo.skalaFrei ? "frei" : "verdeckt"} / Zoom ${offenGeo.zoomFrei ? "frei" : "verdeckt"}, eingeklappt Maßstab ${zuGeo.skalaFrei ? "frei" : "verdeckt"} / Zoom ${zuGeo.zoomFrei ? "frei" : "verdeckt"}`);
  check("0.9.1: Klappschaltfläche so groß wie die übrigen Bedienflächen (--tap)",
    zuGeo.toggleHoehe >= 44, `${zuGeo.toggleHoehe} px`);

  // Drehen im EINGEKLAPPTEN Zustand: Tastatur und Zeigergerät
  const dirOf = () => pg.evaluate(() => Number(document.getElementById("wb-wind-svg").getAttribute("aria-valuenow")));
  const d0 = await dirOf();
  await pg.focus("#wb-wind-svg");
  await pg.keyboard.press("ArrowRight");
  await pg.waitForTimeout(200);
  const d1 = await dirOf();
  const box = await pg.locator(".wb-wind-svg").boundingBox();
  // Der Mittelpunkt ist ABSICHTLICH eine toter Bereich (js/interaktion-ui.js, onDown:
  // `if (!a || a.radiusPx < 6) return`), damit ein Tippen in die Mitte den Pfeil nicht
  // springen lässt. Das Ziehen beginnt deshalb außerhalb der Mitte.
  await pg.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 6 });
  await pg.mouse.up();
  await pg.waitForTimeout(300);
  const d2 = await dirOf();
  check("0.9.1: Drehen des Windpfeils funktioniert eingeklappt (Pfeiltaste und Ziehen)",
    d1 !== d0 && d2 !== d1 && (await pg.evaluate(() => document.getElementById("wb-wind-body").hidden)),
    `Richtung ${d0}° -> Taste ${d1}° -> Ziehen ${d2}°`);
  const flagZu = await pg.evaluate(() => {
    const f = document.getElementById("wb-wind-flag");
    const r = f.getBoundingClientRect();
    return { on: f.getAttribute("data-on"), sichtbar: getComputedStyle(f).visibility === "visible" && r.height > 0, rahmen: document.querySelector(".wb-wind").classList.contains("manual") };
  });
  check("0.9.1: Kennzeichnung „manuell überschrieben“ bleibt eingeklappt sichtbar (sicherheitsrelevant)",
    flagZu.on === "1" && flagZu.sichtbar && flagZu.rahmen, JSON.stringify(flagZu));

  // Zustand überlebt den Seitenneuaufbau
  await pg.reload({ waitUntil: "load" });
  await pg.evaluate(() => { try { sessionStorage.setItem("wb_ack", "1"); } catch { /* */ } });
  await pg.reload({ waitUntil: "load" });
  await pg.waitForSelector("#wb-wind-toggle", { timeout: 15000 });
  const nachReload = await pg.evaluate(() => ({
    offen: document.getElementById("wb-wind-toggle").getAttribute("aria-expanded") === "true",
    bodyHidden: document.getElementById("wb-wind-body").hidden,
    gespeichert: localStorage.getItem("wb_wind_open"),
  }));
  check("0.9.1: Klappzustand des Windfelds überlebt den Seitenneuaufbau (auf dem Gerät gespeichert)",
    !nachReload.offen && nachReload.bodyHidden && nachReload.gespeichert === "0", JSON.stringify(nachReload));
  await pg.click("#wb-wind-toggle");
  await pg.waitForTimeout(200);
  const wieder = await pg.evaluate(() => ({ offen: document.getElementById("wb-wind-toggle").getAttribute("aria-expanded") === "true", gespeichert: localStorage.getItem("wb_wind_open") }));
  check("0.9.1: Windfeld lässt sich wieder ausklappen", wieder.offen && wieder.gespeichert === "1", JSON.stringify(wieder));

  // 7) Höhen im Tablet-Hochformat (820 x 1180) und Breite, ab der die Reiterleiste umbricht
  await pg.setViewportSize({ width: 820, height: 1180 });
  await pg.waitForTimeout(400);
  const tabletOffen = await windGeo();
  await pg.click("#wb-wind-toggle");
  await pg.waitForTimeout(300);
  const tabletZu = await windGeo();
  check("0.9.1: Windfeld auch im Tablet-Hochformat (820 × 1180) klappbar, Maßstab und Zoom frei",
    tabletZu.hoehe < tabletOffen.hoehe && tabletOffen.skalaFrei && tabletOffen.zoomFrei && tabletZu.skalaFrei && tabletZu.zoomFrei,
    `Karte ${tabletOffen.mapHoehe} px hoch: ausgeklappt ${tabletOffen.hoehe} px, eingeklappt ${tabletZu.hoehe} px`);

  // BEFUND (nicht geändert in 0.9.1): ab welcher Fensterbreite bricht die Reiterleiste um?
  const umbruch = await pg.evaluate(async () => {
    const nav = document.querySelector(".tabs") || document.querySelector("nav");
    const zeilen = () => new Set([...nav.querySelectorAll("button, a")].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().top))).size;
    return { zeilen: zeilen(), klasse: nav.className };
  });
  // Von oben nach unten suchen: die Reiterleiste steht in der Seitenleiste, deren Breite nicht
  // zwangsläufig mit dem Fenster wächst. Deshalb auch die Breite der Leiste und die Summe der
  // Reiterbreiten messen – nur damit ist die Zahl im Bericht aussagekräftig.
  const navGeo = async () => pg.evaluate(() => {
    const nav = document.querySelector(".tabs") || document.querySelector("nav");
    const btns = [...nav.querySelectorAll("button, a")].filter((b) => b.offsetParent);
    const cs = getComputedStyle(nav);
    const summe = btns.reduce((a, b) => a + b.getBoundingClientRect().width, 0)
      + (btns.length - 1) * (parseFloat(cs.columnGap || cs.gap || "0") || 0);
    return {
      zeilen: new Set(btns.map((b) => Math.round(b.getBoundingClientRect().top))).size,
      navBreite: Math.round(nav.getBoundingClientRect().width),
      summeBreite: Math.round(summe), reiter: btns.length,
      inZeile2: btns.filter((b) => Math.round(b.getBoundingClientRect().top) > Math.round(Math.min(...btns.map((x) => x.getBoundingClientRect().top)))).map((b) => b.textContent.trim()),
    };
  });
  let umbruchBreite = null, einzeilig = null, umbruchGeo = null;
  for (let w = 2200; w >= 600; w -= 20) {
    await pg.setViewportSize({ width: w, height: 1000 });
    await pg.waitForTimeout(40);
    const g = await navGeo();
    if (g.zeilen === 1) einzeilig = { w, ...g };
    else if (einzeilig || w === 2200) { umbruchBreite = w; umbruchGeo = g; break; }
  }
  check("0.9.1 BEFUND (nicht geändert): Breite, ab der die Reiterleiste umbricht, ist gemessen",
    umbruchBreite !== null || (einzeilig && einzeilig.zeilen === 1),
    umbruchBreite !== null
      ? `Umbruch ab Fensterbreite ${umbruchBreite} px und darunter: Reiterleiste dann ${umbruchGeo.navBreite} px breit, ${umbruchGeo.reiter} Reiter brauchen ${umbruchGeo.summeBreite} px; zweite Zeile: ${umbruchGeo.inZeile2.join(", ") || "–"}. Einzeilig ab ${einzeilig ? `${einzeilig.w} px (Leiste ${einzeilig.navBreite} px, Reiter ${einzeilig.summeBreite} px)` : "nicht erreicht"}. Reiterleiste in dieser Version unverändert.`
      : `kein Umbruch von 2200 bis 600 px Fensterbreite (Leiste ${einzeilig ? einzeilig.navBreite : "?"} px)`);

  // 8) Ortsangaben in den Fahrzeugnamen: erster Buchstabe groß, Typkürzel unverändert
  await pg.setViewportSize({ width: 1400, height: 950 });
  await pg.waitForTimeout(300);
  const namen = await pg.evaluate(() => {
    const marker = [...document.querySelectorAll("#map .veh-marker")].map((e) => e.textContent.trim());
    const badges = [...document.querySelectorAll("#suggestions .badge.v")].map((e) => e.textContent.trim());
    const alle = [...new Set([...marker, ...badges])];
    const ort = alle.map((t) => t.split(" ").pop());
    return { alle, klein: alle.filter((t) => /\s[a-zäöü][a-z0-9äöü]*-/.test(t)), ort };
  });
  check("0.9.1: Ortsangaben in den Fahrzeugnamen groß geschrieben, Fahrzeugtyp-Kürzel unverändert",
    namen.alle.length >= 1 && namen.klein.length === 0 && namen.alle.every((t) => /^[A-Z]/.test(t)),
    namen.alle.slice(0, 6).join(" | "));

  // 9) Suche unabhängig von Groß-/Kleinschreibung (drei Schreibweisen)
  const sucheTreffer = async (q) => {
    await pg.fill("#sx-input", "");
    await pg.click("#sx-input");
    await pg.fill("#sx-input", q);
    await pg.waitForTimeout(700);
    return pg.evaluate(() => ({ n: document.querySelectorAll("#sx-list [role=\"option\"]").length, erster: (document.querySelector("#sx-list [role=\"option\"]") || {}).textContent || "" }));
  };
  const s1 = await sucheTreffer("winterscheid");
  const s2 = await sucheTreffer("WINTERSCHEID");
  const s3 = await sucheTreffer("WinterScheid");
  check("0.9.1: Ortssuche findet unabhängig von Groß-/Kleinschreibung (drei Schreibweisen)",
    s1.n >= 1 && s2.n >= 1 && s3.n >= 1 && s1.erster === s2.erster && s2.erster === s3.erster,
    `klein ${s1.n} Treffer, groß ${s2.n}, gemischt ${s3.n}; erster Treffer je „${s1.erster.replace(/\s+/g, " ").slice(0, 50)}“`);

  // 10) FEHLERBEHEBUNG B: Wasserentnahmestellen folgen dem Häkchen – eine Ebene, keine zwei
  // Der Klapptest oben hat die Seite neu aufgebaut; OSM-Daten werden nicht gespeichert und müssen
  // deshalb erneut eingespielt werden. Eine Prognose wird hier ABSICHTLICH NICHT gerechnet: Genau
  // das war der gemeldete Fehler – die Entnahmestellen müssen schon nach „OSM laden“ erscheinen.
  await pg.evaluate(() => window.__wb.demReady());
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), synthOsm(lat0, lon0));
  await pg.waitForTimeout(400);
  const wasser = await pg.evaluate(() => {
    const names = [...document.querySelectorAll(".leaflet-control-layers-overlays label")].map((l) => l.textContent.trim());
    return {
      ebenen: names, marker: document.querySelectorAll("#map .water-marker, #map .wsrc").length,
      // Diagnose, falls keine Marker: liegen Daten vor, ist die Ebene auf der Karte?
      osm: !!window.__wb.state.osm, punkte: window.__wb.state.osm ? Osm.waterPointsOf(window.__wb.state.osm.json).waterPoints.length : 0,
      manuell: window.__wb.state.manualWater.length,
    };
  });
  check("0.9.1 (B): nur EINE Ebene für die Wasserentnahmestellen im Ebenenschalter",
    wasser.ebenen.filter((n) => /Entnahmestelle/i.test(n)).length === 1
    && !wasser.ebenen.some((n) => /Wasser: Entnahmestellen \+ Abnehmer/.test(n)),
    wasser.ebenen.filter((n) => /Wasser|Entnahme/i.test(n)).join(" | "));
  check("0.9.1 (B): Entnahmestellen sind nach „OSM laden“ sichtbar, ohne dass eine Prognose nötig wäre",
    wasser.marker >= 1, `${wasser.marker} Marker auf der Karte; OSM geladen ${wasser.osm}, ${wasser.punkte} Punkte in den OSM-Daten, ${wasser.manuell} von Hand gesetzt`);
  // Häkchen entfernen -> Marker weg; Häkchen setzen -> Marker wieder da. Auch im Reiter „Wasser“,
  // denn dort hat der Reiterwechsel die Ebene bis 0.9.0 gegen die Modul-Ebene getauscht.
  const haken = async (an) => pg.evaluate((wanted) => {
    const lbl = [...document.querySelectorAll(".leaflet-control-layers-overlays label")]
      .find((l) => /Wasserentnahmestellen/.test(l.textContent));
    const box = lbl && lbl.querySelector("input[type=checkbox]");
    if (!box) return { fehler: "Häkchen nicht gefunden" };
    if (box.checked !== wanted) box.click();
    return { checked: box.checked, marker: document.querySelectorAll("#map .water-marker, #map .wsrc").length };
  }, an);
  const aus = await haken(false);
  const ein = await haken(true);
  await pg.click("#tab-wasser"); await pg.waitForTimeout(800);
  const imReiter = await pg.evaluate(() => {
    const lbl = [...document.querySelectorAll(".leaflet-control-layers-overlays label")].find((l) => /Wasserentnahmestellen/.test(l.textContent));
    const box = lbl && lbl.querySelector("input[type=checkbox]");
    return { checked: !!(box && box.checked), marker: document.querySelectorAll("#map .water-marker, #map .wsrc").length };
  });
  await pg.click("#tab-lage"); await pg.waitForTimeout(400);
  check("0.9.1 (B): Häkchen entfernen -> Marker weg, Häkchen setzen -> Marker wieder da, Reiterwechsel ändert das Häkchen nicht",
    aus.marker === 0 && ein.marker >= 1 && imReiter.checked && imReiter.marker >= 1,
    `ohne Häkchen ${aus.marker} Marker, mit Häkchen ${ein.marker}; im Reiter „Wasser“ Häkchen ${imReiter.checked ? "gesetzt" : "WEG"} mit ${imReiter.marker} Markern`);

  // 11) FEHLERBEHEBUNG C: Kachelwarnung erscheint bei echtem Kachelfehler und verschwindet wieder
  const kachel = await pg.evaluate(async () => {
    const warnt = () => /Kartenhintergrund lädt nicht/.test(document.getElementById("hdr-status").textContent);
    const T = window.__wb.tiles;
    // Im Test sind die Kacheldienste gesperrt, es liegen also schon echte Kachelfehler vor.
    // Erst eine geladene Kachel setzt den Zustand zurück – das ist der erste Prüfschritt.
    T.fireLoad();
    await new Promise((r) => setTimeout(r, 60));
    const vorher = { warnt: warnt(), zaehler: T.count(), ebenen: T.layers() };
    T.fireError(3); // echte „tileerror“-Ereignisse auf den sichtbaren Kachelebenen
    await new Promise((r) => setTimeout(r, 50));
    const mitFehler = { warnt: warnt(), zaehler: T.count() };
    // Hintergrund auf „Ohne Hintergrund“ umschalten: der Zustand muss den sichtbaren Ebenen folgen
    const labels = [...document.querySelectorAll(".leaflet-control-layers-base label")];
    const ohne = labels.find((l) => /Ohne Hintergrund/.test(l.textContent));
    ohne.querySelector("input").click();
    await new Promise((r) => setTimeout(r, 150));
    const ohneHintergrund = { warnt: warnt(), zaehler: T.count(), ebenen: T.layers() };
    // zurück auf das Luftbild; eine geladene Kachel setzt den Zustand zurück
    const dop = labels.find((l) => /Luftbild/.test(l.textContent));
    dop.querySelector("input").click();
    await new Promise((r) => setTimeout(r, 150));
    T.fireLoad();
    await new Promise((r) => setTimeout(r, 50));
    return { vorher, mitFehler, ohneHintergrund, danach: { warnt: warnt(), zaehler: T.count() } };
  });
  check("0.9.1 (C): Kachelwarnung erscheint bei echtem Kachelfehler und verschwindet wieder",
    !kachel.vorher.warnt && kachel.mitFehler.warnt && kachel.mitFehler.zaehler >= 3
    && !kachel.ohneHintergrund.warnt && kachel.ohneHintergrund.zaehler === 0
    && !kachel.danach.warnt && kachel.danach.zaehler === 0,
    `vorher ${kachel.vorher.zaehler} Fehler/${kachel.vorher.ebenen} Kachelebenen, nach 3 Fehlern ${kachel.mitFehler.zaehler} (Warnung ${kachel.mitFehler.warnt ? "da" : "FEHLT"}), `
    + `„Ohne Hintergrund“ ${kachel.ohneHintergrund.zaehler} Fehler/${kachel.ohneHintergrund.ebenen} Kachelebenen (Warnung ${kachel.ohneHintergrund.warnt ? "BLEIBT STEHEN" : "weg"}), nach geladener Kachel ${kachel.danach.zaehler}`);

  // 12) PUNKT P: Werkzeugleiste ein- und ausklappbar, Suchfeld bleibt bedienbar
  await pg.setViewportSize({ width: 1400, height: 950 });
  await pg.waitForTimeout(300);
  const toolGeo = async () => pg.evaluate(() => {
    const bar = document.querySelector(".maptools"), btns = document.getElementById("maptools-btns");
    const tgl = document.getElementById("btn-tools-toggle"), such = document.getElementById("sx-input");
    const r = bar.getBoundingClientRect(), s = such.getBoundingClientRect();
    const mapR = document.getElementById("map").getBoundingClientRect();
    const frei = (el) => {
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) return false;
      const top = document.elementFromPoint(Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2));
      return !!top && (el === top || el.contains(top) || top.contains(el));
    };
    return {
      hoehe: Math.round(r.height), breite: Math.round(r.width),
      mapBreite: Math.round(mapR.width), mapHoehe: Math.round(mapR.height),
      offen: tgl.getAttribute("aria-expanded") === "true", btnsHidden: btns.hidden,
      suchFrei: frei(such), suchBreite: Math.round(s.width), suchHoehe: Math.round(s.height),
      toggleHoehe: Math.round(tgl.getBoundingClientRect().height),
    };
  });
  const tOffen = await toolGeo();
  await pg.click("#btn-tools-toggle");
  await pg.waitForTimeout(250);
  const tZu = await toolGeo();
  check("0.9.1 (P): Werkzeugleiste klappt ein; das Suchfeld bleibt sichtbar und frei bedienbar",
    !tZu.offen && tZu.btnsHidden && tZu.suchFrei && tZu.hoehe < tOffen.hoehe && tZu.suchBreite > 100,
    `Karte ${tOffen.mapBreite} × ${tOffen.mapHoehe} px: ausgeklappt ${tOffen.breite} × ${tOffen.hoehe} px, eingeklappt ${tZu.breite} × ${tZu.hoehe} px; Suchfeld ${tZu.suchBreite} × ${tZu.suchHoehe} px`);
  check("0.9.1 (P): Klappschaltfläche mindestens so groß wie die übrigen Bedienflächen (--tap)",
    tZu.toggleHoehe >= 44, `${tZu.toggleHoehe} px`);
  // Suche eingeklappt bedienbar
  await pg.fill("#sx-input", "");
  await pg.click("#sx-input");
  await pg.fill("#sx-input", "Winterscheid");
  await pg.waitForTimeout(700);
  const sucheZu = await pg.evaluate(() => ({
    treffer: document.querySelectorAll("#sx-list [role=\"option\"]").length,
    btnsHidden: document.getElementById("maptools-btns").hidden,
  }));
  check("0.9.1 (P): Suche ist auch bei eingeklappter Werkzeugleiste bedienbar",
    sucheZu.treffer >= 1 && sucheZu.btnsHidden, `${sucheZu.treffer} Treffer, Knöpfe ${sucheZu.btnsHidden ? "eingeklappt" : "OFFEN"}`);
  await pg.fill("#sx-input", "");
  // Zustand überlebt den Seitenneuaufbau
  await pg.reload({ waitUntil: "load" });
  await pg.waitForSelector("#btn-tools-toggle", { timeout: 15000 });
  const tNachReload = await pg.evaluate(() => ({
    offen: document.getElementById("btn-tools-toggle").getAttribute("aria-expanded") === "true",
    btnsHidden: document.getElementById("maptools-btns").hidden,
    gespeichert: localStorage.getItem("wb_tools_open"),
    suchSichtbar: !!document.getElementById("sx-input").offsetParent,
  }));
  check("0.9.1 (P): Klappzustand der Werkzeugleiste überlebt den Seitenneuaufbau; Suchfeld bleibt sichtbar",
    !tNachReload.offen && tNachReload.btnsHidden && tNachReload.suchSichtbar && /false/.test(String(tNachReload.gespeichert)),
    JSON.stringify(tNachReload));
  // Tablet-Hochformat
  await pg.setViewportSize({ width: 820, height: 1180 });
  await pg.waitForTimeout(400);
  const tTabletZu = await toolGeo();
  await pg.click("#btn-tools-toggle");
  await pg.waitForTimeout(250);
  const tTabletOffen = await toolGeo();
  check("0.9.1 (P): Werkzeugleiste im Tablet-Hochformat (820 × 1180) klappbar, Suchfeld bedienbar",
    tTabletOffen.hoehe > tTabletZu.hoehe && tTabletZu.suchFrei && tTabletOffen.suchFrei,
    `Karte ${tTabletZu.mapBreite} × ${tTabletZu.mapHoehe} px: eingeklappt ${tTabletZu.breite} × ${tTabletZu.hoehe} px, ausgeklappt ${tTabletOffen.breite} × ${tTabletOffen.hoehe} px; Suchfeld ${tTabletZu.suchBreite} px breit`);
  await pg.setViewportSize({ width: 1400, height: 950 });
  await pg.waitForTimeout(300);
  /*
   * Zeichenfalle ausgeschlossen: „Letzten Punkt entfernen“ und „Fläche fertig“ liegen im
   * klappbaren Block. Eingeklappt ist auch „Brandfläche zeichnen“ weg – man kann gar nicht erst in
   * den Modus geraten. Klappt man auf und beginnt zu zeichnen, bleibt die Leiste offen und das
   * Einklappen ist gesperrt, bis der Modus endet; danach gilt wieder der gespeicherte Zustand
   * (hier: eingeklappt, weil der Klapptest oben „false“ gespeichert hat).
   */
  // Definierter Ausgangszustand: eingeklappt (der Tablet-Test oben hat zuletzt aufgeklappt).
  await pg.evaluate(() => window.__wb.tools.setOpen(false));
  await pg.waitForTimeout(200);
  const eingeklapptOhneZeichnen = await pg.evaluate(() => ({
    btnsHidden: document.getElementById("maptools-btns").hidden,
    drawSichtbar: !!document.getElementById("btn-draw").offsetParent,
  }));
  await pg.click("#btn-tools-toggle");   // aufklappen
  await pg.waitForTimeout(200);
  await pg.click("#btn-draw");           // Zeichenmodus beginnen
  await pg.waitForTimeout(250);
  const beimZeichnen = await pg.evaluate(() => ({
    offen: !document.getElementById("maptools-btns").hidden,
    fertigSichtbar: !!document.getElementById("btn-finish").offsetParent,
    toggleGesperrt: document.getElementById("btn-tools-toggle").disabled,
  }));
  await pg.click("#btn-draw");           // Zeichenmodus beenden
  await pg.waitForTimeout(250);
  const nachZeichnen = await pg.evaluate(() => ({
    offen: !document.getElementById("maptools-btns").hidden,
    toggleGesperrt: document.getElementById("btn-tools-toggle").disabled,
    gespeichert: localStorage.getItem("wb_tools_open"),
  }));
  check("0.9.1 (P): eingeklappt kein Zeichenmodus erreichbar; beim Zeichnen bleibt die Leiste offen und das Einklappen gesperrt",
    eingeklapptOhneZeichnen.btnsHidden && !eingeklapptOhneZeichnen.drawSichtbar
    && beimZeichnen.offen && beimZeichnen.fertigSichtbar && beimZeichnen.toggleGesperrt
    && !nachZeichnen.toggleGesperrt && nachZeichnen.offen === true,
    `eingeklappt „Brandfläche zeichnen“ sichtbar ${eingeklapptOhneZeichnen.drawSichtbar}; beim Zeichnen offen ${beimZeichnen.offen}, „Fläche fertig“ sichtbar ${beimZeichnen.fertigSichtbar}, Klappknopf gesperrt ${beimZeichnen.toggleGesperrt}; danach gesperrt ${nachZeichnen.toggleGesperrt}, gespeichert ${nachZeichnen.gespeichert}`);
  await pg.evaluate(() => window.__wb.tools.setOpen(true));

  // 13) PUNKT O: Ortsnamen im Luftbild – eigene Ebene, zoomabhängig, tritt hinter Einsatzbeschriftungen zurück
  await pg.evaluate(() => window.__wb.map.setView([50.8045, 7.3405], 12, { animate: false }));
  await pg.waitForTimeout(1200);
  const ortEbene = await pg.evaluate(() => {
    const names = [...document.querySelectorAll(".leaflet-control-layers-overlays label")].map((l) => l.textContent.trim());
    const lbl = names.find((n) => /Ortsnamen/.test(n));
    const box = [...document.querySelectorAll(".leaflet-control-layers-overlays label")].find((l) => /Ortsnamen/.test(l.textContent));
    return { label: lbl || null, vorgabeEin: !!(box && box.querySelector("input").checked), stats: window.__wb.ortLayer().stats() };
  });
  check("0.9.1 (O): eigene Ebene „Ortsnamen“ im Ebenenschalter, Voreinstellung eingeschaltet",
    !!ortEbene.label && ortEbene.vorgabeEin, `${ortEbene.label}; ${ortEbene.stats.geladen} Ortslagen geladen`);
  // Zoomabhängigkeit messen: wie viele Namen erscheinen je Zoomstufe?
  const jeZoom = [];
  for (const z of [11, 12, 13, 14, 15, 16]) {
    await pg.evaluate((zz) => window.__wb.map.setView([50.8045, 7.3405], zz, { animate: false }), z);
    await pg.waitForTimeout(700);
    const s = await pg.evaluate(() => {
      const st = window.__wb.ortLayer().stats();
      const sicht = [...document.querySelectorAll("#map .sx-ortname")].filter((e) => !e.classList.contains("sx-ortname-off") && e.getBoundingClientRect().width > 2);
      return { ...st, imDom: sicht.length, beispiel: sicht.slice(0, 3).map((e) => e.textContent) };
    });
    jeZoom.push({ z, ...s });
  }
  /*
   * Geprüft wird: unterhalb der Mindest-Zoomstufe KEIN Name (die Übersicht bleibt frei), ab Zoom 12
   * bis 16 immer mindestens einer, und die Schwelle für die Ortsausdehnung sinkt beim Hineinzoomen
   * (damit kleinere Orte dazukommen). Die bloße ANZAHL steigt dabei NICHT durchgehend – beim
   * Hineinzoomen liegen schlicht weniger Orte im Bild. Die gemessenen Zahlen stehen in der Meldung
   * und im Bericht.
   */
  const schwellenFallend = jeZoom.slice(1).every((x, i) => x.schwelleM <= jeZoom[i].schwelleM);
  check("0.9.1 (O): Ortsnamen erscheinen zoomabhängig (kleiner Maßstab nur große Orte, beim Hineinzoomen auch kleine)",
    jeZoom[0].imDom === 0 && jeZoom.slice(1).every((x) => x.imDom >= 1) && schwellenFallend,
    jeZoom.map((x) => `Zoom ${x.z}: ${x.imDom} Namen sichtbar (${x.entfallen} wegen Überdeckung entfallen, Schwelle ${x.schwelleM} m Ortsausdehnung)`).join("; "));
  // Vorrang: Ortsnamen dürfen Einsatzbeschriftungen nicht überdecken
  await pg.evaluate(() => window.__wb.map.setView([50.8045, 7.3405], 15, { animate: false }));
  await pg.waitForTimeout(1200);
  const vorrang = await pg.evaluate(() => {
    const rect = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 2 && r.height > 2);
    const orte = [...document.querySelectorAll("#map .sx-ortname")].filter((e) => !e.classList.contains("sx-ortname-off")).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 2);
    const einsatz = rect("#map .veh-marker,#map .veh-group,#map .line-label,#map .ready-label,#map .hz-label,#map .sa-label,#map .wcons,#map .wpump,#map .wsrc,#map .wbasin,#map .water-marker,#map .vx-marker,#map .sx-rp-marker");
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    let n = 0;
    for (const a of orte) for (const b of einsatz) if (hit(a, b)) n++;
    return { orte: orte.length, einsatz: einsatz.length, ueberdeckungen: n };
  });
  check("0.9.1 (O): Ortsnamen überdecken keine Einsatzbeschriftung (sie weichen aus oder entfallen)",
    vorrang.ueberdeckungen === 0,
    `${vorrang.orte} Ortsnamen gegen ${vorrang.einsatz} Einsatzbeschriftungen/feste Marker: ${vorrang.ueberdeckungen} Überdeckungen`);
  // Auf der topografischen Karte (eigene Beschriftung) tritt die Ebene zurück
  const topo = await pg.evaluate(async () => {
    window.__wb.setBase("Topografie NRW (DTK)");
    await new Promise((r) => setTimeout(r, 800));
    const aus = document.querySelectorAll("#map .sx-ortname").length;
    window.__wb.setBase("Luftbild NRW (DOP)");
    await new Promise((r) => setTimeout(r, 800));
    return { aufTopo: aus, aufLuftbild: document.querySelectorAll("#map .sx-ortname").length };
  });
  check("0.9.1 (O): auf der topografischen Karte tritt die Ortsnamen-Ebene automatisch zurück (eigene Beschriftung der Karte)",
    topo.aufTopo === 0 && topo.aufLuftbild >= 1,
    `Topografie: ${topo.aufTopo} eigene Namen, Luftbild: ${topo.aufLuftbild}`);
  // Abschaltbar
  const ortAus = await pg.evaluate(async () => {
    window.__wb.setOrtLayer(false);
    await new Promise((r) => setTimeout(r, 400));
    const n = document.querySelectorAll("#map .sx-ortname").length;
    window.__wb.setOrtLayer(true);
    await new Promise((r) => setTimeout(r, 600));
    return { aus: n, wieder: document.querySelectorAll("#map .sx-ortname").length };
  });
  check("0.9.1 (O): Ortsnamen-Ebene abschaltbar", ortAus.aus === 0 && ortAus.wieder >= 1, `aus ${ortAus.aus}, wieder ${ortAus.wieder}`);
  // Screenshot im Luftbild zur Beurteilung der Lesbarkeit
  await pg.evaluate(() => window.__wb.map.setView([50.8045, 7.3405], 14, { animate: false }));
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: path.join(OUT, "screenshot-ortsnamen.png") });
  check("0.9.1 (O): Screenshot docs/screenshot-ortsnamen.png (deviceScaleFactor 2) erstellt", true, "");

  await c2.close();

  // 14) FEHLERBEHEBUNG D: Grundschutz erst mit „Prognose berechnen“ – eigener, frischer Aufbau
  const c3 = await browser.newContext({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 2 });
  const pg3 = await c3.newPage();
  pg3.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  pg3.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
  await pg3.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
  await ack(pg3);
  await pg3.evaluate(() => window.__wb.demReady());
  await pg3.waitForFunction(() => window.__wb.state.vehicles.length > 0, null, { timeout: 30000 });
  const gsVor = await pg3.evaluate(() => ({
    karte: document.querySelectorAll("#map .gs-marker").length,
    panel: (document.getElementById("gs-panel") || {}).innerText || "",
    box: !!document.getElementById("gs-box"),
    liste: (document.getElementById("veh-table") || {}).innerText || "",
    vorschlaege: (document.getElementById("suggestions") || {}).innerText || "",
    sug: window.__wb.state.sug,
  }));
  check("0.9.1 (D): vor der ersten Prognoseberechnung kein Grundschutzfahrzeug auf Karte, in Liste oder Vorschlägen",
    gsVor.karte === 0 && !gsVor.box && gsVor.sug === null && !/Vorschau ohne Einsatz/.test(gsVor.panel)
    && !/Grundschutz/.test(gsVor.liste) && !/Grundschutz Gerätehäuser/.test(gsVor.vorschlaege),
    `${gsVor.karte} GS-Marker, Grundschutzkasten ${gsVor.box ? "DA" : "nicht da"}; Abschnitt sagt: „${gsVor.panel.replace(/\s+/g, " ").slice(0, 110)}“`);

  const lat3 = 50.8045, lon3 = 7.3405, r3 = 60;
  const pts3 = Array.from({ length: 12 }, (_, k) => [lat3 + (r3 / 111195) * Math.cos((k / 12) * 2 * Math.PI), lon3 + (r3 / (111195 * Math.cos((lat3 * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pg3.evaluate((p) => window.__wb.setPolygon(p), pts3);
  await pg3.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), synthOsm(lat3, lon3));
  await pg3.click("#btn-wx-sample");
  await pg3.click("#btn-run");
  await pg3.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  const gsNach = await pg3.evaluate(() => {
    const s = window.__wb.state.sug;
    const kinds = s.vehicles.map((v) => v.taskKind);
    // Reihenfolge: Einsatzaufgaben -> Grundschutz -> Verstärkung/Flanke -> Bereitstellungsraum.
    // Der Grundschutz darf NICHT ans Ende rutschen (Fehler aus 0.4.2): seine Fahrzeuge dürfen
    // nicht in der Bereitstellung stehen, und Bereitstellung kommt in der Liste zuletzt.
    const gsIds = s.grundschutz.filter((a) => a.vehicle).map((a) => a.vehicle.id);
    const letzteNichtBereitstellung = kinds.map((k, i) => (k === "Bereitstellung" ? -1 : i)).reduce((a, b) => Math.max(a, b), -1);
    const ersteBereitstellung = kinds.indexOf("Bereitstellung");
    return {
      karte: document.querySelectorAll("#map .gs-marker").length,
      box: !!document.getElementById("gs-box"),
      gsIds, anzahl: gsIds.length,
      imEinsatz: gsIds.filter((id) => s.vehicles.some((v) => v.vehicleId === id)),
      reihenfolgeOk: ersteBereitstellung === -1 || ersteBereitstellung > letzteNichtBereitstellung,
    };
  });
  check("0.9.1 (D): mit „Prognose berechnen“ erscheint der Grundschutz, in der Reihenfolge vor dem Bereitstellungsraum",
    gsNach.anzahl === 2 && gsNach.box && gsNach.karte >= 1 && gsNach.imEinsatz.length === 0 && gsNach.reihenfolgeOk,
    `${gsNach.anzahl} Grundschutzfahrzeuge (${gsNach.gsIds.join(", ")}), ${gsNach.karte} GS-Marker, Reihenfolge ${gsNach.reihenfolgeOk ? "eingehalten" : "VERLETZT"}`);

  // Neuwahl bei jeder Neuberechnung (kein doppelt verplantes Fahrzeug) und Verschwinden nach „Fläche löschen“.
  // Auf den ZEITSTEMPEL des neuen Laufs warten: „#suggestions ist nicht leer“ trifft schon vom ersten Lauf
  // zu, der Knopf würde dann weiterrechnen, während der Test bereits „Fläche löschen“ drückt.
  const lauf1 = await pg3.evaluate(() => window.__wb.state.run.finishedAt);
  await pg3.click("#btn-run");
  await pg3.waitForFunction((t) => window.__wb.state.run && window.__wb.state.run.finishedAt !== t, lauf1, { timeout: 60000 });
  await pg3.waitForTimeout(600);
  const gsNeu = await pg3.evaluate(() => {
    const s = window.__wb.state.sug;
    const gsIds = s.grundschutz.filter((a) => a.vehicle).map((a) => a.vehicle.id);
    return { anzahl: gsIds.length, doppelt: gsIds.filter((id) => s.vehicles.some((v) => v.vehicleId === id)) };
  });
  await pg3.click("#btn-clear");
  await pg3.waitForTimeout(600);
  const gsWeg = await pg3.evaluate(() => ({
    karte: document.querySelectorAll("#map .gs-marker").length,
    box: !!document.getElementById("gs-box"),
    sug: window.__wb.state.sug,
  }));
  check("0.9.1 (D): Grundschutz wird bei jeder Neuberechnung neu gewählt und verschwindet nach „Fläche löschen“",
    gsNeu.anzahl === 2 && gsNeu.doppelt.length === 0 && gsWeg.karte === 0 && !gsWeg.box && gsWeg.sug === null,
    `Neuberechnung: ${gsNeu.anzahl} Fahrzeuge, doppelt verplant ${gsNeu.doppelt.length}; nach Zurücksetzen ${gsWeg.karte} GS-Marker, Kasten ${gsWeg.box ? "DA" : "weg"}`);
  await c3.close();
} catch (e) {
  check("Testablauf 0.9.1 Kartenbedienung", false, e.message);
}

// ------------------------------------------------------------------ 0.9.2 (D) Reiterleiste, (4) Daten auf dem Geraet, (5) Betrieb ohne Netz
try {
  for (const [vw, vh, label] of [[1280, 800, "1280 x 800 (Auftraggeber)"], [820, 1180, "820 x 1180 (Tablet hoch)"], [600, 900, "600 x 900"], [2200, 1200, "2200 x 1200"]]) {
    const cD = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    const pgD = await cD.newPage();
    pgD.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
    pgD.on("pageerror", (e) => consoleErrors.push("PAGEERROR " + e.message));
    await pgD.route("**/*", (route) => { const u = new URL(route.request().url()); if (u.hostname === "localhost") return route.continue(); blocked.add(u.hostname); return route.abort("blockedbyclient"); });
    await ack(pgD);
    const d = await pgD.evaluate(() => {
      const nav = document.querySelector(".tabs");
      const tabs = [...nav.querySelectorAll(".tab")];
      const zeilen = new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size;
      const textzeilen = tabs.map((t) => { const r = document.createRange(); r.selectNodeContents(t); return r.getClientRects().length; });
      return {
        breite: Math.round(nav.getBoundingClientRect().width),
        hoehe: Math.round(nav.getBoundingClientRect().height),
        spalten: getComputedStyle(nav).gridTemplateColumns.split(" ").length,
        zeilen, textzeilen, texte: tabs.map((t) => t.textContent.trim()),
        zelle: Math.round(nav.getBoundingClientRect().width / tabs.length),
      };
    });
    check(`0.9.2 (D): Reiterleiste einzeilig bei ${label}`,
      d.zeilen === 1 && d.spalten === 5 && d.textzeilen.every((n) => n === 1) && d.hoehe <= 60
      && d.texte.join(",") === "Lage,Fahrzeuge,Wasser,Protokoll,Grenzen",
      `${d.breite} px Leiste, ${d.spalten} Spalten à ${d.zelle} px, ${d.zeilen} Zeile(n), Leistenhöhe ${d.hoehe} px, Textzeilen je Reiter ${d.textzeilen.join("/")}`);
    if (vw === 1280) {
      // 0.9.2 (4) + (5): Hinweise im Reiter „Grenzen“ und im Modellgrenzen-Dialog
      await pgD.click("#tab-info");
      await pgD.waitForTimeout(300);
      const g = await pgD.evaluate(() => ({
        sichtbar: !!document.getElementById("sec-geraet") && !document.getElementById("panel-info").hidden,
        text: document.getElementById("geraet-text").innerText,
        limits: document.getElementById("limits-text").innerText,
        offlineSichtbar: !document.getElementById("hdr-offline").hidden,
      }));
      check("0.9.2 (4): Reiter „Grenzen“ legt offen, was auf dem Gerät gespeichert bleibt, und nennt die Löschwege",
        g.sichtbar && /auf diesem Gerät/.test(g.text) && /wb_protokoll_v1/.test(g.text)
        && /Fläche löschen/.test(g.text) && /Protokoll leeren/.test(g.text) && /Mitgelieferte Liste laden/.test(g.text)
        && /zurückgestellt/.test(g.text) && /Einsatzdaten bleiben auf diesem Gerät/.test(g.limits),
        g.text.replace(/\s+/g, " ").slice(0, 150));
      check("0.9.2 (5): Trennung „geht ohne Netz“ / „geht nicht“ steht im Reiter „Grenzen“ und im Modellgrenzen-Dialog",
        /Kaltstart ohne Netz/.test(g.text) && /Bleibt nutzbar/.test(g.text) && /Fällt aus/.test(g.text)
        && /Geländemodell/.test(g.text) && /Ohne Netz arbeitet die App nur eingeschränkt/.test(g.limits)
        && !g.offlineSichtbar,
        `Ausfallanzeige im Normalfall ${g.offlineSichtbar ? "SICHTBAR (falsch)" : "verborgen"}`);
      // Offline simulieren: die Anzeige erscheint und nennt, was ausfällt und was weiterläuft
      await pgD.context().setOffline(true);
      await pgD.evaluate(() => window.dispatchEvent(new Event("offline")));
      await pgD.waitForTimeout(300);
      const off = await pgD.evaluate(() => ({ sichtbar: !document.getElementById("hdr-offline").hidden, text: document.getElementById("hdr-offline").textContent }));
      await pgD.context().setOffline(false);
      await pgD.evaluate(() => window.dispatchEvent(new Event("online")));
      await pgD.waitForTimeout(300);
      const on = await pgD.evaluate(() => !document.getElementById("hdr-offline").hidden);
      check("0.9.2 (5): Ausfallanzeige erscheint bei „kein Netz“ und verschwindet wieder; es wird nie „online“ behauptet",
        off.sichtbar && /KEIN NETZ/.test(off.text) && /Prognose/.test(off.text) && !on,
        off.text.slice(0, 140));
    }
    await cD.close();
  }
} catch (e) {
  check("0.9.2 (D) Reiterleiste und Hinweise", false, e.message);
}

// ------------------------------------------------------------------ 0.9.3 (B) Nachrücker: zu späte Fahrzeuge verstärken die erste Linie
// Festlegung Auftraggeber 05.12.2026: „Zu späte Fahrzeuge auf die erste Linie.“ Hier wird nur die
// OBERFLÄCHE geprüft (Kennwort am Marker und in der Fahrzeugliste, Begründungstext); die Logik und
// die Sicherheitsregel stehen in tests/auffanglinie.test.mjs.
// Lage ohne OSM-Daten mit SYNTHETISCHEN Fahrzeugen: zwei Wachen nah (rechtzeitig), sechs Fahrzeuge
// an einer 60 km entfernten Wache (zu spät). Ohne OSM gibt es genau eine geometrische Linie je
// Bereitschaftsstufe; die zweite scheitert am Mindestabstand.
try {
  const pgN = await newPage();
  // 0.9.4: Uhr festhalten. Die Beispieldaten haben einen Tagesgang (js/weather.js, sampleWeather:
  // Temperatur, Feuchte, Wind nach UTC-Stunde). Ohne feste Uhr hing das Ergebnis dieser Lage von
  // der Tageszeit des Testlaufs ab: um 07 Uhr UTC kam die zweite Linie nicht zustande (Nachrücker),
  // um 13 Uhr UTC schon (gemessen 06.12.2026) – der Test war damit tageszeitabhängig.
  await pgN.clock.setFixedTime(new Date("2026-12-05T07:00:00Z"));
  await ack(pgN);
  await pgN.evaluate(() => window.__wb.demReady());
  const latN = 50.8045, lonN = 7.3405, rN = 60;
  const ptsN = Array.from({ length: 12 }, (_, k) => [latN + (rN / 111195) * Math.cos((k / 12) * 2 * Math.PI), lonN + (rN / (111195 * Math.cos((latN * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pgN.evaluate((p) => window.__wb.setPolygon(p), ptsN);
  await pgN.evaluate(([la, lo]) => {
    const kmLon = (km) => lo - km / (111.195 * Math.cos((la * Math.PI) / 180));
    const hl = (id, wache) => ({ id, typ: "HLF 20", bezeichnung: `HLF ${id} (synthetisch)`, wache, loeschfahrzeug: true, tank_l: 1600, verfuegbar: true });
    window.__wb.setVehicles({
      wachen: [
        { id: "wn", name: "Teststandort nah (synthetisch)", kommune: "Testkommune", lat: la - 0.018, lon: kmLon(2), typ: "FF" },
        { id: "wf", name: "Teststandort fern (synthetisch)", kommune: "Testkommune", lat: la, lon: kmLon(60), typ: "FF" },
      ],
      fahrzeuge: [hl("n1", "wn"), hl("n2", "wn"), ...Array.from({ length: 6 }, (_, k) => hl(`f${k + 1}`, "wf"))],
    });
  }, [latN, lonN]);
  // Anfahrtsgrenze hochsetzen (das Feld liegt im Reiter „Fahrzeuge“), sonst fliegen die
  // 60 km entfernten Fahrzeuge schon an der Grenze von 45 min aus der Planung.
  await pgN.click("#tab-fahrzeuge");
  await pgN.fill("#inp-maxanf", "240");
  await pgN.locator("#inp-maxanf").dispatchEvent("change");
  await pgN.click("#tab-lage");
  await pgN.click("#btn-wx-sample");
  await pgN.click("#btn-run");
  await pgN.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  await pgN.waitForTimeout(600);
  const nb = await pgN.evaluate(() => {
    const s = window.__wb.state.sug;
    const nachr = s.vehicles.filter((v) => v.spaet);
    return {
      zahlen: s.nachrueck,
      nachr: nachr.map((v) => ({ id: v.vehicleId, task: v.task, lineId: v.lineId, reason: v.reason })),
      zweite: s.lines.some((l) => l.secondStage),
      flags: [...document.querySelectorAll("#suggestions .flag.nachr")].map((e) => e.textContent),
      marker: [...document.querySelectorAll("#map .veh-marker .nachr-mk, #map .veh-group .nachr-mk")].map((e) => e.textContent),
      karten: [...document.querySelectorAll("#suggestions .sug")].filter((e) => /Nachrücker/.test(e.innerText)).length,
      hinweis: (s.notes || []).find((t) => /Nachrücker \(Festlegung/.test(t)) || "",
      luecke: (s.notes || []).find((t) => /NICHT durchgehend besetzt/.test(t)) || "",
    };
  });
  check("0.9.3 (B): zu späte Fahrzeuge verstärken die erste Linie (Nachrücker), zweite Linie kam nicht zustande",
    !nb.zweite && nb.nachr.length >= 1 && nb.nachr.every((v) => /Nachrücker/.test(v.task) && /NACHRÜCKER/.test(v.reason) && /nicht zustande gekommen/.test(v.reason)),
    `${nb.nachr.length} Nachrücker (${JSON.stringify(nb.zahlen)}): ${nb.nachr.map((v) => v.id).join(", ")}`);
  check("0.9.3 (B): Kennwort „Nachrücker“ am Kartenmarker UND in der Fahrzeugliste",
    nb.marker.length >= 1 && nb.flags.length >= 1 && nb.flags.every((t) => t === "Nachrücker") && nb.marker.every((t) => t === "Nachrücker"),
    `${nb.marker.length} Marker, ${nb.flags.length} Listeneinträge, ${nb.karten} Fahrzeugkarten mit dem Wort`);
  check("0.9.3 (B): Lückenrechnung zählt die Nachrücker NICHT als rechtzeitig besetzt",
    /Nachrücker stehen zusätzlich auf der Linie/.test(nb.luecke) && /schließen die Lücke nicht rechtzeitig/.test(nb.luecke),
    nb.luecke.slice(0, 200));
  // 0.9.4 (B): Wasserlage steht im Reiter „Lage“ – mit Deckung, Trockenlaufen und Nachrücker-Anteil.
  // In dieser Lage gibt es keine Entnahmestelle (ohne OSM), also muss sie als Mangel (rot) erscheinen.
  await pgN.waitForFunction(() => (document.querySelector("#sug-wasser")?.innerText || "").length > 0, null, { timeout: 30000 });
  const wl = await pgN.evaluate(() => { const e = document.querySelector("#sug-wasser .msg"); return e ? { text: e.innerText, rot: e.classList.contains("err") } : null; });
  check("0.9.4 (B): Wasserlage im Reiter „Lage“ mit Deckung, erstem Trockenlaufen und Nachrücker-Bedarf",
    !!wl && wl.rot && /gedeckt zu \d+ %/.test(wl.text) && /laufen trocken, das erste nach/.test(wl.text) && /Nachrücker brauchen zusammen \d+ l\/min/.test(wl.text) && /nachrangig/.test(wl.text),
    wl ? wl.text.slice(0, 220) : "keine Zeile");
  await pgN.context().close();
} catch (e) {
  check("0.9.3 (B) Nachrücker in der Oberfläche", false, e.message);
}

// ------------------------------------------------------------------ 0.9.6 (A) „Pendeln zuerst“ (Festlegung Auftraggeber 23.12.2026)
// Echte Fahrzeugliste, synthetische Lage: Nadelwald, Hydrant 600 m und Saugstelle 1,5 km südwestlich
// (erfunden). Geprüft wird die Verdrahtung in der App; die Regel selbst steht in tests/pendeln.test.mjs.
try {
  const pgP = await newPage();
  await pgP.clock.setFixedTime(new Date("2026-12-05T07:00:00Z")); // Beispielwetter hat einen Tagesgang
  await ack(pgP);
  await pgP.evaluate(() => window.__wb.demReady());
  await pgP.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  await pgP.click("#btn-wx-sample");
  const pz = await pgP.evaluate(async () => {
    const la = 50.8045, lo = 7.3405, W = window.__wb, S = W.state, mLon = 111195 * Math.cos((la * Math.PI) / 180);
    const f = document.querySelector("#sel-fuel"); f.value = "nadelwald"; f.dispatchEvent(new Event("change"));
    const at = (d) => ({ lat: la - d / Math.SQRT2 / 111195, lon: lo - d / Math.SQRT2 / mLon });
    S.manualWater.push({ id: "manuell/h", ...at(600), kind: "Hydrant", source: "manuell", verified: true }, { id: "manuell/s", ...at(1500), kind: "Saugstelle", source: "manuell", verified: true });
    W.setTeil("Seelscheid");
    W.setPolygon(Array.from({ length: 12 }, (_, k) => [la + (150 / 111195) * Math.cos((k / 6) * Math.PI), lo + (150 / mLon) * Math.sin((k / 6) * Math.PI)]));
    await W.run();
    const info = Protocol.all().filter((e) => e.typ === "vorschlaege").pop().daten.pendeln_zuerst;
    W.water().setInput(W.waterInput());
    const plan = W.water().result.plan;
    return {
      info, text: document.querySelector("#suggestions").innerText,
      inLage: S.sug.vehicles.filter((v) => info.fahrzeuge.includes(v.vehicleId)).length,
      imWasser: info.fahrzeuge.map((id) => (plan.vehicles.find((v) => v.id === id) || {}).role),
    };
  });
  check("0.9.6 (A) Pendeln zuerst: Tanker ohne Rolle in „Lage“, im Reiter „Wasser“ eingesetzt, Hinweis und Protokoll",
    pz.info.angewendet && pz.info.fahrzeuge.length >= 1 && pz.inLage === 0 && pz.imWasser.every((r) => r && r !== "reserve") && /Für den Pendelverkehr freigehalten/.test(pz.text) && /Pendeln zuerst:/.test(pz.text),
    JSON.stringify(pz.info) + ` Rollen: ${pz.imWasser}`);
  // 0.9.7: strenger Vorrang beim Wasser (Festlegung Auftraggeber 24.12.2026), dieselbe Lage mit Nachrückern
  await pgP.click("#tab-wasser");
  const sv = await pgP.evaluate(() => {
    const { plan, sim } = window.__wb.water().result;
    const erst = new Set(plan.consumers.filter((c) => !c.spaet).map((c) => c.basinId)), nachr = plan.consumers.filter((c) => c.spaet);
    const ann = Protocol.all().filter((e) => e.typ === "wasser_annahmen").pop();
    return {
      nachr: nachr.length, geteilt: nachr.filter((c) => erst.has(c.basinId)).map((c) => c.basinId),
      warnung: document.querySelector("#w-diag").innerText.split("\n").filter((t) => /Nachrücker hängt an Becken/.test(t)).length,
      protokoll: ann && ann.daten.vorrang_erstfahrzeuge,
      leer: sim.basins.filter((b) => b.firstFillMin !== null && b.minLevel <= 1 && b.demandLpm !== 0).length, becken: sim.basins.length,
      kpi: document.querySelector("#w-kpi").innerText.split("\n").find((t) => /erstes Leerlaufen/.test(t)) || "",
    };
  });
  check("0.9.7 (A) Strenger Vorrang: Nachrücker an eigenen Becken (sonst Hinweis im Reiter „Wasser“), Regel im Protokoll",
    sv.nachr >= 1 && sv.warnung === sv.geteilt.length && /streng: eigene Becken/.test(sv.protokoll || ""), JSON.stringify(sv));
  check("0.9.7 (B) „erstes Leerlaufen“ nennt bei mehreren Becken das leere Becken", sv.becken >= 2 && sv.leer >= 1 && /Becken \S+ nach/.test(sv.kpi), sv.kpi);
  // 0.9.9: Änderung an einer Entnahmestelle rechnet die Vorschläge selbst neu (Festlegung Auftraggeber 24.12.2026).
  // Vergleichsmaßstab ist der Knopf „Vorschläge neu berechnen“: gleiches Ergebnis, Gesperrtes bleibt stehen.
  await pgP.click("#tab-lage");
  const bild = () => pgP.evaluate(() => {
    const S = window.__wb.state, pv = Protocol.all().filter((e) => e.typ === "vorschlaege" || e.typ === "vorschlaege_neu").pop();
    return {
      fz: S.sug.vehicles.map((v) => `${v.id}|${v.task}|${v.lat.toFixed(5)}|${v.lon.toFixed(5)}`).sort().join("\n"), linien: S.sug.lines.map((l) => l.id).join(),
      pendeln: pv.daten.pendeln_zuerst.angewendet, wegen: pv.daten.automatisch_wegen, n: Protocol.all().filter((e) => e.typ === "vorschlaege_neu").length,
      diff: document.querySelector("#sug-diff").innerText, meldung: document.querySelector("#map-hint").hidden ? "" : document.querySelector("#map-hint").textContent,
      quellen: window.__wb.water().result.plan.sources.length,
    };
  });
  const knopf = async (w, n) => { // Fenster am n-ten Punkt öffnen, Knopf drücken, Ende der Rechnung abwarten
    await pgP.evaluate((k) => document.querySelectorAll(".leaflet-marker-pane :is(.wsrc, .water-marker)")[k].parentElement.click(), n);
    await pgP.click(`.w-pop button[data-w="${w}"]`, { timeout: 8000 });
    const sofort = await pgP.evaluate(() => document.querySelector("#map-hint").textContent);
    await pgP.waitForFunction(() => /neu berechnet:/.test(document.querySelector("#map-hint").textContent), null, { timeout: 15000 });
    return sofort;
  };
  const gesperrt = await pgP.evaluate(() => {
    const v = window.__wb.state.sug.vehicles.find((x) => x.taskKind === "Riegel" || /Riegel/.test(x.task));
    document.querySelector(`#suggestions [data-id="${CSS.escape(v.id)}"] button[data-act="lock"]`).click();
    const b = window.__wb.water().result.plan.basins[0]; window.__wb.water().moveBasin && window.__wb.water().moveBasin(b.id, b.lat, b.lon);
    return `${v.id}|${v.task}|${v.lat.toFixed(5)}|${v.lon.toFixed(5)}`;
  });
  const n0 = await bild(), sofort = await knopf("delete", 1), n1 = await bild();
  await pgP.click("#btn-resuggest");
  const n2 = await bild();
  check("0.9.9 Entnahmestelle gelöscht: Vorschläge rechnen selbst neu, Ergebnis wie mit dem Knopf, gesperrtes Fahrzeug bleibt, Protokoll nennt den Anlass",
    n0.quellen === 2 && n1.quellen === 1 && n1.n === n0.n + 1 && n1.fz !== n0.fz && n1.fz === n2.fz && n1.linien === n2.linien && n1.fz.includes(gesperrt) && n1.wegen === "Entnahmestelle gelöscht" && n2.wegen === null,
    JSON.stringify([n0.quellen, n1.quellen, n0.n, n1.n, n1.fz !== n0.fz, n1.fz === n2.fz, n1.fz.includes(gesperrt), n0.pendeln, n1.pendeln, n1.wegen]));
  const frei = () => pgP.evaluate(() => { const r = document.querySelector("#map-hint").getBoundingClientRect(); return [0.02, 0.25, 0.5, 0.75, 0.98].every((a) => [0.1, 0.5, 0.9].every((b) => (document.elementFromPoint(r.left + r.width * a, r.top + r.height * b) || {}).id === "map-hint")); });
  await knopf("verify", 0);
  const n3 = await bild(), oben = [await frei()];
  await pgP.setViewportSize({ width: 390, height: 780 }); await pgP.waitForTimeout(300); oben.push(await frei());
  await pgP.click("#map-hint"); oben.push(await pgP.evaluate(() => document.querySelector("#map-hint").hidden));
  check("0.9.9 Meldung auf der Karte: erst „werden neu berechnet“, dann der Unterschied samt zurückgesetzten Becken, ohne Wirkung „keine Änderung“; auch bei 390 px unverdeckt, Antippen schließt",
    /werden neu berechnet/.test(sofort) && /\d+ neu, \d+ entfallen, \d+ geändert/.test(n1.meldung) && /automatisch: Entnahmestelle gelöscht/.test(n1.diff) && /Pufferbecken wurden dabei zurückgesetzt/.test(n1.meldung) && /keine Änderung\.$/.test(n3.meldung) && oben.every(Boolean) && n3.wegen === "Entnahmestelle als unverifiziert markiert", JSON.stringify([sofort, n1.meldung, n1.diff.slice(0, 120), n3.meldung, n3.wegen, oben]));
  await pgP.context().close();
} catch (e) {
  check("0.9.6 (A) Pendeln zuerst in der Oberfläche", false, e.message);
}

// ------------------------------------------------------------------ 0.9.8 Art der Entnahmestelle (Vorgabe Auftraggeber 24.12.2026)
// Bedienung wie im Einsatz: Punkt antippen, Art im Dialog wählen, später ändern, Seite neu laden.
try {
  const pgA = await newPage();
  await ack(pgA);
  await pgA.evaluate(() => window.__wb.demReady());
  await pgA.waitForFunction(() => !!window.__wb.grenzenReady(), null, { timeout: 15000 });
  await pgA.click("#btn-wx-sample");
  await pgA.evaluate(async () => {
    const la = 50.8045, lo = 7.3405, mLon = 111195 * Math.cos((la * Math.PI) / 180);
    window.__wb.setPolygon(Array.from({ length: 12 }, (_, k) => [la + (60 / 111195) * Math.cos((k / 6) * Math.PI), lo + (60 / mLon) * Math.sin((k / 6) * Math.PI)]));
    await window.__wb.run();
  });
  await pgA.click("#btn-addwater");
  // freie Kartenstelle suchen (keine Bedienfelder, keine Marker)
  const frei = await pgA.evaluate(() => {
    const r = document.querySelector("#map").getBoundingClientRect(), leer = (x, y) => { const e = document.elementFromPoint(x, y); return e && !e.closest(".leaflet-control, .leaflet-marker-icon, .maptools, .leaflet-tooltip, #legend, button") && e.closest("#map"); };
    for (let y = r.top + r.height * 0.4; y < r.bottom - 60; y += 15) for (let x = r.left + 260; x < r.right - 60; x += 15) if ([-20, 0, 20].every((a) => [-20, 0, 20].every((b) => leer(x + a, y + b)))) return [x, y];
    return null;
  });
  await pgA.mouse.click(...frei);
  const stand = () => pgA.evaluate(() => {
    const W = window.__wb, id = W.state.manualWater[0].id, r = W.water() && W.water().result, q = r && r.plan.sources.find((s) => s.id === id);
    return {
      n: W.state.manualWater.length, dialog: !document.querySelector("#modal-water").hidden, err: document.querySelector("#wart-err").textContent,
      typ: q && q.typ, lpm: q && q.capLpm, pumpe: q && q.needsPump, hinweis: r ? r.plan.warnings.filter((t) => /Art nicht gewählt/.test(t)).length : null,
      edit: W.state.waterEdits[id] || null, marker: [...document.querySelectorAll(".wsrc, .water-marker")].map((e) => e.className).join("|"),
      protokoll: (Protocol.all().filter((e) => e.typ === "entnahmestelle").pop() || {}).daten,
    };
  });
  const a1 = await stand();
  await pgA.click("#btn-wart-apply"); // nichts gewählt
  const a2 = await stand();
  // 0.9.9: Nach dem Schließen rechnet die App die Vorschläge selbst neu; die Meldung auf der Karte zeigt das Ende
  const fertig = async () => { await pgA.waitForFunction(() => /neu berechnet:/.test(document.querySelector("#map-hint").textContent), null, { timeout: 15000 }); await pgA.click("#map-hint"); };
  await pgA.click("#btn-wart-close"); await fertig();
  const a3 = await stand();
  check("0.9.8 Entnahmestelle setzen: Dialog fragt nach der Art; „Später wählen“ rechnet wie bisher und weist darauf hin",
    a1.dialog && a1.n === 1 && a2.dialog && /Bitte eine Art wählen/.test(a2.err) && !a3.dialog && a3.typ === "unbekannt" && a3.lpm === 800 && a3.hinweis === 1, JSON.stringify([a1.dialog, a2.err, a3.typ, a3.lpm, a3.hinweis]));
  // Der einzige Wasserpunkt der Lage ist der gesetzte; das Fenster verschiebt die Karte, deshalb über den Marker öffnen
  const fenster = async () => { await pgA.locator(".leaflet-marker-pane :is(.wsrc, .water-marker)").first().click({ timeout: 8000 }); await pgA.waitForSelector(".w-pop"); await pgA.waitForTimeout(400); };
  const oeffnen = async () => { await fenster(); await pgA.click('.w-pop button[data-w="art"]', { timeout: 8000 }); };
  const frontal = () => pgA.evaluate(() => [...document.querySelectorAll(".w-pop button")].map((b) => { const r = b.getBoundingClientRect(); return [[r.left + 4, r.top + 4], [r.right - 4, r.bottom - 4], [r.left + r.width / 2, r.top + r.height / 2]].every(([x, y]) => b.contains(document.elementFromPoint(x, y))); }));
  const sichtbar = () => pgA.evaluate(() => [".wb-wind", "#legend", "#btn-draw", "#sx-input", ".leaflet-control-attribution"].map((q) => getComputedStyle(document.querySelector(q)).visibility === "visible"));
  const zu = async () => { await pgA.click(".leaflet-popup-close-button"); await pgA.waitForTimeout(300); };
  await fenster();
  const f1 = [await frontal(), await sichtbar()]; await zu();
  const f2 = await sichtbar();
  await pgA.setViewportSize({ width: 390, height: 780 }); await pgA.waitForTimeout(400);
  await pgA.evaluate(() => document.querySelector(".leaflet-marker-pane :is(.wsrc, .water-marker)").parentElement.click()); await pgA.waitForTimeout(600);
  const f3 = await frontal(); await zu();
  await pgA.setViewportSize({ width: 1280, height: 800 }); await pgA.waitForTimeout(400);
  check("0.9.8 Kartenfenster: alle Knöpfe am Punkt sind antippbar (Desktop und 390 px), Bedienfelder treten zurück und kommen wieder; Suchfeld und Quellenangabe bleiben",
    f1[0].length === 3 && f1[0].every(Boolean) && JSON.stringify(f1[1]) === "[false,false,false,true,true]" && f2.every(Boolean) && f3.length === 3 && f3.every(Boolean), JSON.stringify([f1, f2, f3]));
  await oeffnen();
  await pgA.click('.wart-opt:has-text("Hydrant")');
  await pgA.fill("#wart-wert", "5"); await pgA.click("#btn-wart-apply");
  const b1 = await stand();
  await pgA.fill("#wart-wert", "1200"); await pgA.click("#btn-wart-apply"); await fertig();
  const b2 = await stand();
  check("0.9.8 Hydrant mit Ergiebigkeit: Tippfehler wird gemeldet und nicht gespeichert, 1.200 l/min gehen in den Plan",
    b1.dialog && /50 bis 10000/.test(b1.err) && !b1.edit && !b2.dialog && b2.typ === "hydrant" && b2.lpm === 1200 && b2.hinweis === 0 && /t-hydrant/.test(b2.marker) && b2.protokoll.aenderung.lpm === 1200, JSON.stringify([b1.err, b1.edit, b2.typ, b2.lpm, b2.marker]));
  await oeffnen();
  const vor = await pgA.evaluate(() => [document.querySelector("#wart-list input:checked").value, document.querySelector("#wart-wert").value]);
  await pgA.click('.wart-opt:has-text("Saugstelle")'); await pgA.click("#btn-wart-apply"); await fertig();
  const c1 = await stand();
  await pgA.reload({ waitUntil: "load" });
  await pgA.waitForFunction(() => document.querySelectorAll(".wsrc, .water-marker").length > 0, null, { timeout: 10000 });
  const c2 = await stand();
  check("0.9.8 Art ändern: Saugstelle rechnet mit Fahrzeugpumpe, alte Zahl ist weg, Auswahl übersteht das Neuladen",
    vor[0] === "hydrant" && vor[1] === "1200" && c1.typ === "offen" && c1.pumpe === true && c1.lpm === null && c1.edit.lpm === null && c2.n === 1 && c2.edit.wasserTyp === "suction_point" && /t-offen/.test(c2.marker), JSON.stringify([vor, c1.typ, c1.lpm, c2.edit, c2.marker]));
  await pgA.context().close();
} catch (e) {
  check("0.9.8 Art der Entnahmestelle", false, e.message);
}

// ------------------------------------------------------------------ 0.9.10 Handy: Windfeld und Legende starten eingeklappt
// Festlegung Auftraggeber 24.12.2026. Geprüft an der Startansicht: Klappzustand und ob die Mitte jedes Bedienelements frei liegt.
try {
  const lageM = (pg) => pg.evaluate(() => {
    const offen = (id) => document.getElementById(id).getAttribute("aria-expanded") === "true";
    const frei = (q) => { const e = document.querySelector(q), b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!t && e.contains(t); };
    const alle = ["#sx-input", "#btn-tools-toggle", "#btn-draw", "#btn-point", "#btn-clear", "#btn-addwater", "#btn-fit", "#wb-wind-toggle", "#wb-wind-svg", "#btn-legend-toggle", ".leaflet-control-zoom-in", ".leaflet-control-zoom-out", ".leaflet-control-layers-toggle"];
    const k = document.querySelector("#map").getBoundingClientRect(), w = document.querySelector(".wb-wind").getBoundingClientRect();
    return { wind: offen("wb-wind-toggle"), legende: offen("btn-legend-toggle"), verdeckt: alle.filter((q) => !frei(q)), inKarte: w.top >= k.top && w.bottom <= k.bottom, hoehe: Math.round(w.height),
      gespeichert: [localStorage.getItem("wb_wind_open"), localStorage.getItem("wb_legend_open")] };
  });
  const start = async (width, height, touch) => { const pg = await newPage({ touch }); await pg.setViewportSize({ width, height }); await ack(pg); await pg.waitForTimeout(400); return pg; };
  const zeilen = [];
  for (const [b, h] of [[390, 780], [360, 640], [844, 390], [667, 375], [932, 430]]) { const pg = await start(b, h); zeilen.push([`${b}x${h}`, await lageM(pg)]); await pg.context().close(); }
  check("0.9.10 Handy hoch und quer: Windfeld und Legende starten eingeklappt, kein Bedienelement ist verdeckt",
    zeilen.every(([, z]) => !z.wind && !z.legende && !z.verdeckt.length && z.inKarte && z.gespeichert.every((v) => v === null)), zeilen.map(([n, z]) => `${n}: ${z.verdeckt.join(" ") || "frei"}`).join("; "));
  // 0.9.11 (Festlegung Auftraggeber 24.12.2026 „Auf Tablet einklappen“): Tablet = Finger als Hauptzeiger oder Fenster bis 1200 px
  const tab = [];
  for (const [b, h, touch] of [[820, 1180, true], [1180, 820, true], [1280, 800, true], [768, 1024, false]]) { const pg = await start(b, h, touch); tab.push([`${b}x${h}`, await lageM(pg)]); await pg.context().close(); }
  check("0.9.11 Tablet: Windfeld startet eingeklappt, Legende offen, kein Bedienelement ist verdeckt",
    tab.every(([, z]) => !z.wind && z.legende && !z.verdeckt.length && z.inKarte && z.gespeichert.every((v) => v === null)), tab.map(([n, z]) => `${n}: Wind ${z.wind ? "offen" : "zu"}, ${z.verdeckt.join(" ") || "frei"}`).join("; "));
  const pgD = await start(1280, 800); const dt = await lageM(pgD); await pgD.context().close();
  check("0.9.10 Desktop: Windfeld und Legende starten wie bisher ausgeklappt", dt.wind && dt.legende, JSON.stringify([dt.wind, dt.legende]));
  const pgT = await start(768, 1024, true);
  await pgT.click("#wb-wind-toggle"); await pgT.waitForTimeout(200);
  const tAuf = await lageM(pgT);
  await pgT.reload({ waitUntil: "load" }); await pgT.waitForSelector("#wb-wind-toggle"); await pgT.waitForTimeout(300);
  const tNeu = await lageM(pgT);
  await pgT.click("#wb-wind-toggle"); const tZu = await lageM(pgT); await pgT.context().close();
  check("0.9.11 Tablet 768 × 1024: ausgeklapptes Windfeld bleibt in der Karte, eigene Wahl übersteht das Neuladen, Zuklappen geht",
    tAuf.wind && tAuf.inKarte && !tAuf.verdeckt.includes("#wb-wind-toggle") && tNeu.wind && !tZu.wind, JSON.stringify([tAuf.hoehe, tAuf.inKarte, tAuf.verdeckt, tNeu.wind, tZu.wind]));

  const pgM = await start(390, 780);
  const h0 = (await lageM(pgM)).hoehe;
  const dial = await pgM.locator("#wb-wind-svg").boundingBox(), mx = dial.x + dial.width / 2, my = dial.y + dial.height / 2;
  await pgM.mouse.move(mx, my - 30); await pgM.mouse.down(); await pgM.mouse.move(mx + 34, my, { steps: 6 }); await pgM.mouse.up();
  await pgM.waitForTimeout(300);
  const man = await pgM.evaluate(() => { const f = document.getElementById("wb-wind-flag"), b = f.getBoundingClientRect(); return { an: f.getAttribute("data-on") === "1", frei: f.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)), dir: document.getElementById("wb-wind-svg").getAttribute("aria-valuenow") }; });
  const h1 = (await lageM(pgM)).hoehe;
  check("0.9.10 Handy eingeklappt: Wind drehen geht, „manuell überschrieben“ ist sichtbar, das Feld behält seine Höhe", man.an && man.frei && Number(man.dir) !== 0 && Math.abs(h1 - h0) <= 2, JSON.stringify({ ...man, h0, h1 }));
  await pgM.click("#wb-wind-toggle"); await pgM.waitForTimeout(200);
  const auf = await lageM(pgM);
  await pgM.evaluate(() => { document.querySelector(".wb-wind").scrollTop = 9999; });
  const gerollt = await lageM(pgM);
  await pgM.reload({ waitUntil: "load" }); await pgM.waitForSelector("#wb-wind-toggle"); await pgM.waitForTimeout(300);
  const neuG = await lageM(pgM);
  check("0.9.10 Handy ausgeklappt: Windfeld bleibt in der Karte, Klappknopf auch nach dem Rollen erreichbar; eigene Wahl übersteht das Neuladen",
    auf.wind && auf.inKarte && !auf.verdeckt.includes("#wb-wind-toggle") && !gerollt.verdeckt.includes("#wb-wind-toggle") && neuG.wind && !neuG.legende, JSON.stringify([auf.hoehe, auf.inKarte, neuG.wind, neuG.legende, neuG.gespeichert]));
  await pgM.fill("#sx-input", "Much"); await pgM.waitForFunction(() => /Treffer/.test(document.querySelector("#sx-status").textContent), null, { timeout: 15000 });
  await pgM.click("#sx-clear"); await pgM.waitForTimeout(400);
  check("0.9.10 Suche: Löschkreuz ist auf dem Handy antippbar und blendet auch die Trefferzahl aus", await pgM.evaluate(() => document.querySelector("#sx-input").value === "" && document.querySelector("#sx-status").hidden));
  await pgM.context().close();
} catch (e) {
  check("0.9.10 Handy-Ansicht", false, e.message);
}

// ------------------------------------------------------------------ 0.9.3 (A) Hover-Fenster am Fahrzeug
// Nutzermeldung 05.12.2026: „Wenn ich die Maus auf ein Fahrzeug setze erscheint das graue Fenster,
// dieses ist aber oft durch andere Fenster verdeckt.“
// Gemessene Ursache: Das Fenster war ein Leaflet-Tooltip im Pane .leaflet-tooltip-pane (z-index 650).
// Dieses Pane liegt in .leaflet-map-pane, das wegen seines transform einen eigenen Stapelkontext
// bildet – nach außen tritt die ganze Karte mit z-index 400 auf und liegt damit unter Legende (700),
// Werkzeugleiste (800, 1001 bei offener Trefferliste) und den Leaflet-Bedienelementen samt
// Windfeld (1000). Dazu white-space: nowrap (Fenster über 900 px breit in 840 px Karte) und
// Leaflets opacity 0.9. Jetzt eigenes Fenster .wb-hover direkt im Kartencontainer, z-index 1200.
try {
  const pgH = await newPage();
  await ack(pgH);
  await pgH.evaluate(() => window.__wb.demReady());
  const latH = 50.8045, lonH = 7.3405, rH = 400;
  const ptsH = Array.from({ length: 10 }, (_, k) => [latH + (rH / 111195) * Math.cos((k / 10) * 2 * Math.PI), lonH + (rH / (111195 * Math.cos((latH * Math.PI) / 180))) * Math.sin((k / 10) * 2 * Math.PI)]);
  await pgH.evaluate((p) => window.__wb.setPolygon(p), ptsH);
  await pgH.click("#btn-wx-sample");
  await pgH.click("#btn-run");
  await pgH.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  await pgH.waitForTimeout(800);

  // gemessene Stapelfolge (für den Bericht und als Regressionsschranke)
  const stapel = await pgH.evaluate(() => {
    const z = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).zIndex : "(fehlt)"; };
    return {
      box: z("#map .wb-hover"), tooltipPane: z(".leaflet-tooltip-pane"), markerPane: z(".leaflet-marker-pane"),
      mapPane: z(".leaflet-map-pane"), legende: z(".legend"), werkzeuge: z(".maptools"), control: z(".leaflet-bottom.leaflet-left"),
      imMap: !!document.querySelector("#map > .wb-hover"),
      pe: z("#map .wb-hover") && getComputedStyle(document.querySelector("#map .wb-hover")).pointerEvents,
      deckend: getComputedStyle(document.querySelector("#map .wb-hover")).opacity,
      umbruch: getComputedStyle(document.querySelector("#map .wb-hover")).whiteSpace,
    };
  });
  check("0.9.3 (A): Hover-Fenster liegt als eigenes Element im Kartencontainer über allen Panes und Bedienfeldern",
    stapel.imMap && Number(stapel.box) > Number(stapel.control) && Number(stapel.box) > Number(stapel.werkzeuge)
    && Number(stapel.box) > Number(stapel.legende) && stapel.pe === "none" && stapel.deckend === "1" && stapel.umbruch !== "nowrap",
    `Fenster ${stapel.box}; Tooltip-Pane ${stapel.tooltipPane} in Karten-Pane ${stapel.mapPane}; Marker-Pane ${stapel.markerPane}; Legende ${stapel.legende}; Werkzeugleiste ${stapel.werkzeuge}; Bedienelemente/Windfeld ${stapel.control}; pointer-events ${stapel.pe}, Deckkraft ${stapel.deckend}, Umbruch ${stapel.umbruch}`);

  /** Einen Fahrzeugmarker durch Verschieben der Karte auf eine Zielstelle im Fenster bringen. */
  const zielen = async (tx, ty) => {
    let letzte = null;
    for (let k = 0; k < 6; k++) {
      letzte = await pgH.evaluate(([x0, y0]) => {
        const m = window.__wb.map;
        let mk = null;
        m.eachLayer((l) => { if (!mk && l._icon && l._icon.querySelector && l._icon.querySelector(".veh-marker:not(.st-marker)") && l.getTooltip && l.getTooltip()) mk = l; });
        if (!mk) return null;
        const el = mk._icon.querySelector(".veh-marker");
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const dx = Math.round(x - x0), dy = Math.round(y - y0);
        if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return { fertig: true, x, y, text: el.textContent.slice(0, 18) };
        m.panBy([dx, dy], { animate: false });
        return { fertig: false, x, y, text: el.textContent.slice(0, 18) };
      }, [tx, ty]);
      if (!letzte) return null;
      await pgH.waitForTimeout(220);
      if (letzte.fertig) break;
    }
    return letzte;
  };

  /*
   * Prüfung (b) aus dem Auftrag: elementFromPoint auf den Mittelpunkt muss das Fenster liefern.
   * Das Fenster trägt im Betrieb pointer-events: none (Auftragspunkt 5: es darf dem Zeiger nicht im
   * Weg stehen). Solche Elemente nimmt die Trefferprüfung des Browsers GRUNDSÄTZLICH nicht auf –
   * elementFromPoint würde immer das Element darunter liefern und die Prüfung wäre wertlos.
   * Für die Messung wird die Trefferfläche deshalb kurz eingeschaltet und danach wieder entfernt:
   * so wird genau das gemessen, worum es geht, nämlich die Zeichenreihenfolge.
   */
  const messen = async (name) => {
    const r = await pgH.evaluate(() => {
      const box = document.querySelector("#map .wb-hover");
      if (!box || box.hidden) return { offen: false };
      const b = box.getBoundingClientRect(), mb = document.getElementById("map").getBoundingClientRect();
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const vorher = box.style.pointerEvents;
      box.style.pointerEvents = "auto";
      const mitte = document.elementFromPoint(cx, cy);
      const ecken = [[b.left + 2, b.top + 2], [b.right - 2, b.top + 2], [b.left + 2, b.bottom - 2], [b.right - 2, b.bottom - 2]]
        .map(([x, y]) => document.elementFromPoint(x, y));
      // Schnittflächen mit Windfeld und Werkzeugleiste, soweit vorhanden
      const schnitt = (sel) => {
        const e = document.querySelector(sel); if (!e) return null;
        const q = e.getBoundingClientRect();
        const x0 = Math.max(b.left, q.left), y0 = Math.max(b.top, q.top), x1 = Math.min(b.right, q.right), y1 = Math.min(b.bottom, q.bottom);
        if (!(x1 > x0 + 2 && y1 > y0 + 2)) return null;
        const h = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
        return h === box || box.contains(h);
      };
      const windFeld = schnitt(".wb-wind"), leiste = schnitt(".maptools"), legende = schnitt(".legend");
      box.style.pointerEvents = vorher;
      const unterZeiger = document.elementFromPoint(cx, cy);
      return {
        offen: true,
        mitteIstFenster: mitte === box || box.contains(mitte),
        mitte: mitte ? `${mitte.tagName}.${String(mitte.className).slice(0, 30)}` : "null",
        eckenAlleFenster: ecken.every((e) => e === box || box.contains(e)),
        imKartenfenster: b.left >= mb.left - 0.5 && b.right <= mb.right + 0.5 && b.top >= mb.top - 0.5 && b.bottom <= mb.bottom + 0.5,
        zeigerFrei: !(unterZeiger === box || box.contains(unterZeiger)),
        nichtsAbgeschnitten: box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1,
        windFeld, leiste, legende,
        breite: Math.round(b.width), hoehe: Math.round(b.height),
        kasten: `${Math.round(b.left)},${Math.round(b.top)}–${Math.round(b.right)},${Math.round(b.bottom)}`,
        karte: `${Math.round(mb.left)},${Math.round(mb.top)}–${Math.round(mb.right)},${Math.round(mb.bottom)}`,
        text: box.innerText.replace(/\s+/g, " ").slice(0, 70),
      };
    });
    check(`0.9.3 (A): Hover-Fenster ${name} – sichtbar, nichts darüber, vollständig im Kartenfenster`,
      r.offen && r.mitteIstFenster && r.eckenAlleFenster && r.imKartenfenster && r.zeigerFrei && r.nichtsAbgeschnitten
      && r.windFeld !== false && r.leiste !== false && r.legende !== false,
      r.offen ? `${r.breite}x${r.hoehe} px, Kasten ${r.kasten} in Karte ${r.karte}; Mitte ${r.mitte}; über Windfeld ${r.windFeld === null ? "keine Überlappung" : r.windFeld}, über Werkzeugleiste ${r.leiste === null ? "keine Überlappung" : r.leiste}, über Legende ${r.legende === null ? "keine Überlappung" : r.legende}; „${r.text}“` : "Fenster nicht offen");
    return r;
  };

  const ziele = await pgH.evaluate(() => {
    const m = document.getElementById("map").getBoundingClientRect();
    const w = document.querySelector(".wb-wind").getBoundingClientRect();
    const t = document.querySelector(".maptools").getBoundingClientRect();
    const lg = document.querySelector(".legend").getBoundingClientRect();
    return [
      // rechter Rand, in dem Streifen zwischen Werkzeugleiste und Legende: dort ist der Marker
      // überhaupt erreichbar (hinter der Legende nimmt der Marker keine Mausereignisse an).
      { name: "am rechten Rand", x: m.right - 45, y: Math.round((t.bottom + lg.top) / 2) },
      { name: "am unteren Rand", x: Math.round(m.left + m.width / 2), y: m.bottom - 40 },
      { name: "direkt neben dem Wind-Bedienfeld", x: Math.round(w.right + 30), y: Math.round(w.top + w.height / 2) },
    ];
  });
  for (const z of ziele) {
    const p = await zielen(z.x, z.y);
    if (!p) { check(`0.9.3 (A): Fahrzeugmarker ${z.name} gefunden`, false, "kein Fahrzeugmarker"); continue; }
    await pgH.mouse.move(Math.round(p.x) - 60, Math.round(p.y) - 60);
    await pgH.mouse.move(Math.round(p.x), Math.round(p.y));
    await pgH.waitForTimeout(320);
    await messen(`${z.name} (Marker „${p.text.trim()}“)`);
  }

  // Leaflets eigenes Fenster bleibt die Quelle des Textes, wird aber nicht mehr angezeigt
  const quelle = await pgH.evaluate(() => {
    const tt = [...document.querySelectorAll(".leaflet-tooltip")].filter((e) => !e.classList.contains("sx-rp-label"));
    const box = document.querySelector("#map .wb-hover");
    return {
      verborgen: tt.every((e) => getComputedStyle(e).display === "none"),
      anzahl: tt.length,
      gleich: tt.length ? tt[tt.length - 1].innerHTML === box.innerHTML : false,
    };
  });
  check("0.9.3 (A): Leaflet-Tooltip bleibt Quelle des Textes (bindTooltip/getTooltip), wird aber nicht mehr angezeigt",
    quelle.verborgen && quelle.anzahl >= 1 && quelle.gleich, `${quelle.anzahl} Tooltip(s) verborgen, Inhalt deckungsgleich: ${quelle.gleich}`);

  // Zeiger weg -> Fenster schließt. Die Stelle wird gesucht: An einem festen Punkt kann ein anderer Marker mit eigenem Fenster liegen.
  const leer = await pgH.evaluate(() => {
    const k = document.getElementById("map").getBoundingClientRect(), frei = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest("#map") && !e.closest(".leaflet-marker-icon, .leaflet-interactive, .leaflet-control, .wb-hover"); };
    for (let y = k.bottom - 20; y > k.top + 20; y -= 10) for (let x = k.left + 20; x < k.right - 20; x += 10) if ([[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]].every(([i, j]) => frei(x + i, y + j))) return [x, y];
    return null;
  });
  await pgH.mouse.move(...leer);
  await pgH.waitForTimeout(300);
  check("0.9.3 (A): Fenster schließt, wenn der Zeiger das Fahrzeug verlässt",
    await pgH.evaluate(() => { const b = document.querySelector("#map .wb-hover"); return !!b && b.hidden; }), `freie Kartenstelle ${leer}`);

  // 0.9.12: Ohne OSM-Daten sind alle Standorte kritisch, die Texte großer Fahrzeuggruppen damit lang. Das Fenster schneidet
  // nichts still ab, und die Rückzugswarnung liegt immer im sichtbaren Teil – auch am Handy im Querformat.
  const alleFenster = () => pgH.evaluate(async () => {
    const m = window.__wb.map, c0 = m.getCenter(), z0 = m.getZoom(), o = { karte: `${m.getSize().x} × ${m.getSize().y}`, fenster: 0, groesste: 0, still: 0, warnmarker: 0, ohneWarnung: 0, mehrfach: 0, gekuerzt: 0 };
    for (const z of [z0 - 2, z0 - 1, z0]) {
      m.setView(c0, z, { animate: false });
      await new Promise((r) => setTimeout(r, 400));
      const mk = [];
      m.eachLayer((l) => { if (l._icon && l.getTooltip && l.getTooltip() && l._icon.querySelector(".veh-marker:not(.st-marker), .veh-group")) mk.push(l); });
      for (const l of mk) {
        l.openTooltip();
        const b = document.querySelector("#map .wb-hover"), unten = b.getBoundingClientRect().bottom, texte = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        const n = +(l._icon.textContent.match(/(\d+) Fz/) || l._icon.textContent.match(/raum\s*(\d+)/) || [0, 1])[1];
        let sichtbar = false;
        while (texte.nextNode()) if (/nicht gesichert|Rückzug knapp/.test(texte.currentNode.data)) { const r = document.createRange(); r.selectNodeContents(texte.currentNode); sichtbar = sichtbar || r.getBoundingClientRect().bottom <= unten; }
        o.fenster++; o.groesste = Math.max(o.groesste, n);
        if (b.scrollHeight > b.clientHeight + 1) o.still++;
        if (l._icon.querySelector(".sa-krit, .sa-knapp")) { o.warnmarker++; if (!sichtbar) o.ohneWarnung++; }
        if (/alle \d+ Fahrzeuge/.test(b.innerText) && (b.innerText.match(/nicht gesichert/g) || []).length > 2) o.mehrfach++; // Kopfzeile + Hinweis auf fehlende OSM-Daten
        if (/gekürzt\. Vollständig in der Seitenleiste/.test(b.innerText)) o.gekuerzt++;
        l.closeTooltip();
      }
    }
    m.setView(c0, z0, { animate: false });
    return o;
  });
  const fensterPc = await alleFenster();
  await pgH.setViewportSize({ width: 844, height: 390 });
  await pgH.waitForTimeout(600);
  const fensterQuer = await alleFenster();
  const vollstaendig = (f) => f.fenster >= 5 && f.groesste >= 5 && f.still === 0 && f.warnmarker >= 3 && f.ohneWarnung === 0 && f.mehrfach === 0;
  check("0.9.12: Hover-Fenster schneidet nichts still ab, Rückzugswarnung steht bei Gruppen oben und nur einmal (PC und Handy quer)",
    vollstaendig(fensterPc) && vollstaendig(fensterQuer) && fensterQuer.gekuerzt >= 1, JSON.stringify([fensterPc, fensterQuer]));
  // Dauerhafte Beschriftungen (Rettungspunkt-Nummern) bleiben unberührt
  await pgH.context().close();
} catch (e) {
  check("0.9.3 (A) Hover-Fenster", false, e.message);
}

// ------------------------------------------------------------------ 0.9.4 (A) Legende einklappbar
// Festlegung Auftraggeber 06.12.2026 („Ja, Legende einklappen“). Zweiter Grund (Befund 0.9.3): ein
// Fahrzeugmarker genau unter der Legende bekam kein mouseover. Geprüft wird beides.
try {
  const pgL = await newPage();
  await ack(pgL);
  await pgL.evaluate(() => window.__wb.demReady());
  const latL = 50.8045, lonL = 7.3405, rL = 400;
  const ptsL = Array.from({ length: 10 }, (_, k) => [latL + (rL / 111195) * Math.cos((k / 10) * 2 * Math.PI), lonL + (rL / (111195 * Math.cos((latL * Math.PI) / 180))) * Math.sin((k / 10) * 2 * Math.PI)]);
  await pgL.evaluate((p) => window.__wb.setPolygon(p), ptsL);
  await pgL.click("#btn-wx-sample");
  await pgL.click("#btn-run");
  await pgL.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  await pgL.waitForTimeout(800);

  const zustand = () => pgL.evaluate(() => {
    const box = document.getElementById("legend"), body = document.getElementById("legend-body"), t = document.getElementById("btn-legend-toggle");
    const r = box.getBoundingClientRect();
    return { hoehe: Math.round(r.height), breite: Math.round(r.width), offen: t.getAttribute("aria-expanded"), bodyHidden: body.hidden,
      rect: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
  });
  const z0 = await zustand();
  check("0.9.4 (A): Legende ist beim ersten Öffnen ausgeklappt", z0.offen === "true" && !z0.bodyHidden, `${z0.breite}x${z0.hoehe} px`);

  // Fahrzeugmarker unter die Mitte der Legende schieben (Karte verschieben, wie im Hover-Test)
  const ziel = { x: Math.round((z0.rect.l + z0.rect.r) / 2), y: Math.round((z0.rect.t + z0.rect.b) / 2) };
  let p = null;
  for (let k = 0; k < 6; k++) {
    p = await pgL.evaluate(([x0, y0]) => {
      const m = window.__wb.map;
      let mk = null;
      m.eachLayer((l) => { if (!mk && l._icon && l._icon.querySelector && l._icon.querySelector(".veh-marker:not(.st-marker)") && l.getTooltip && l.getTooltip()) mk = l; });
      if (!mk) return null;
      const r = mk._icon.querySelector(".veh-marker").getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const dx = Math.round(x - x0), dy = Math.round(y - y0);
      if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) return { fertig: true, x, y };
      m.panBy([dx, dy], { animate: false });
      return { fertig: false, x, y };
    }, [ziel.x, ziel.y]);
    if (!p) break;
    await pgL.waitForTimeout(220);
    if (p.fertig) break;
  }
  if (!p) throw new Error("kein Fahrzeugmarker gefunden");
  const verdeckt = await pgL.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest(".legend"); }, [p.x, p.y]);
  check("0.9.4 (A): Ausgangslage – Fahrzeugmarker liegt unter der ausgeklappten Legende", verdeckt);

  await pgL.click("#btn-legend-toggle");
  await pgL.waitForTimeout(150);
  const z1 = await zustand();
  check("0.9.4 (A): eingeklappt bleibt nur die Kopfzeile stehen", z1.offen === "false" && z1.bodyHidden && z1.hoehe <= 70,
    `eingeklappt ${z1.breite}x${z1.hoehe} px (ausgeklappt ${z0.breite}x${z0.hoehe} px)`);

  await pgL.mouse.move(Math.round(p.x) - 60, Math.round(p.y) - 60);
  await pgL.mouse.move(Math.round(p.x), Math.round(p.y));
  await pgL.waitForTimeout(350);
  const hover = await pgL.evaluate(() => { const b = document.querySelector("#map .wb-hover"); return !!b && !b.hidden && b.innerText.length > 0; });
  check("0.9.4 (A): Fahrzeugmarker an der früher verdeckten Stelle zeigt bei eingeklappter Legende das Hover-Fenster", hover);
  await pgL.mouse.move(5, 760);

  // Reiterwechsel ändert den Klappzustand nicht (Wasser hängt seine Teil-Legende ein)
  await pgL.click("#tab-wasser");
  await pgL.waitForTimeout(300);
  const zW = await zustand();
  await pgL.click("#tab-lage");
  await pgL.waitForTimeout(200);
  const zL = await zustand();
  check("0.9.4 (A): Reiterwechsel Wasser → Lage lässt die Legende eingeklappt", zW.offen === "false" && zW.bodyHidden && zL.offen === "false" && zL.bodyHidden && zW.hoehe <= 70,
    `Wasser ${zW.hoehe} px, Lage ${zL.hoehe} px`);

  // Tastatur: Fokus auf den Knopf, Enter klappt auf
  await pgL.focus("#btn-legend-toggle");
  await pgL.keyboard.press("Enter");
  await pgL.waitForTimeout(150);
  const z2 = await zustand();
  await pgL.click('.lg-btn[data-mode="raster"]');
  await pgL.waitForTimeout(300);
  const modus = await pgL.evaluate(() => document.getElementById("legend").dataset.mode);
  await pgL.click('.lg-btn[data-mode="kontur"]');
  check("0.9.4 (A): Enter klappt auf, Umschalter „Konturen/Raster“ funktioniert danach", z2.offen === "true" && !z2.bodyHidden && modus === "raster", `Modus nach Klick: ${modus}`);

  // Zustand bleibt auf dem Gerät (wie Werkzeugleiste)
  await pgL.click("#btn-legend-toggle");
  await pgL.reload({ waitUntil: "load" });
  await pgL.waitForTimeout(300);
  const z3 = await zustand();
  check("0.9.4 (A): eingeklappter Zustand bleibt nach Neuladen erhalten (wb_legend_open)", z3.offen === "false" && z3.bodyHidden);
  await pgL.context().close();
} catch (e) {
  check("0.9.4 (A) Legende einklappbar", false, e.message);
}

// ------------------------------------------------------------------ 0.9.3 (C) Content-Security-Policy
// Gemessen wird gegen die ECHTE Seite: securitypolicyviolation-Ereignisse werden gesammelt, bevor
// die Seite lädt. Die externen Dienste sind in diesem Test ohnehin gesperrt (route.abort) – die
// Richtlinie wird deshalb über drei Wege geprüft: (1) kein Verstoß im vollen Durchlauf,
// (2) data:-Bilder (Brennstoffkarte) werden angezeigt, (3) Gegenprobe mit einem NICHT erlaubten
// Host, der blockiert werden MUSS (sonst wäre „kein Verstoß“ nur die Abwesenheit einer Richtlinie).
try {
  const pgC = await newPage();
  await pgC.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push({ d: e.effectiveDirective || e.violatedDirective, b: String(e.blockedURI).slice(0, 80) }));
  });
  await ack(pgC);
  const meta = await pgC.getAttribute('meta[http-equiv="Content-Security-Policy"]', "content");
  const dir = {};
  for (const t of (meta || "").split(";")) { const p = t.trim().split(/\s+/); if (p[0]) dir[p[0]] = p.slice(1); }
  check("0.9.3 (C): Richtlinie im meta-Element, script-src ohne 'unsafe-inline' und ohne eval",
    !!meta && dir["script-src"].join(" ") === "'self'" && !/unsafe-eval/.test(meta) && !("frame-ancestors" in dir),
    `script-src ${(dir["script-src"] || []).join(" ")}`);
  await pgC.evaluate(() => window.__wb.demReady());
  await pgC.evaluate(() => window.__wb.setPolygon([[50.84, 7.32], [50.845, 7.325], [50.84, 7.33], [50.836, 7.325]]));
  await pgC.click("#btn-wx-sample");
  await pgC.selectOption("#sel-fuel", "nadelwald");
  await pgC.click("#btn-run");
  await pgC.waitForSelector("#results table", { timeout: 60000 });
  await pgC.check("#chk-fuelmap");
  await pgC.waitForSelector(".wb-overlay", { timeout: 15000 });
  const bild = await pgC.getAttribute(".wb-overlay", "src");
  check("0.9.3 (C): data:-Bilder bleiben erlaubt (Brennstoffkarte als Canvas-Bild)", /^data:image\//.test(bild || ""), (bild || "").slice(0, 24));
  const csp1 = await pgC.evaluate(() => window.__csp);
  check("0.9.3 (C): kein CSP-Verstoß beim vollen Durchlauf (Laden, Prognose, Karte)", csp1.length === 0, JSON.stringify(csp1.slice(0, 3)));
  // Gegenprobe: Host, der NICHT in connect-src steht (die Konsolenmeldung dazu ist gewollt)
  const fremd = await pgC.evaluate(() => fetch("https://example.org/").then((r) => "HTTP " + r.status).catch((e) => "FEHLER"));
  const csp2 = await pgC.evaluate(() => window.__csp);
  check("0.9.3 (C): Gegenprobe – nicht erlaubter Host wird von der Richtlinie blockiert",
    fremd === "FEHLER" && csp2.length === 1 && csp2[0].d === "connect-src", `${fremd}, ${JSON.stringify(csp2)}`);
  await pgC.context().close();

  // Einzeldatei-Vorschau: alle Skripte stehen inline, erlaubt sind nur ihre sha256-Hashes.
  const pgV = await newPage();
  await pgV.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push({ d: e.effectiveDirective || e.violatedDirective, b: String(e.blockedURI).slice(0, 80) }));
  });
  await pgV.goto("http://localhost:8099/dist/vorschau.html", { waitUntil: "load" });
  const vMeta = await pgV.getAttribute('meta[http-equiv="Content-Security-Policy"]', "content");
  const vDir = Object.fromEntries((vMeta || "").split(";").map((t) => t.trim().split(/\s+/)).filter((p) => p[0]).map((p) => [p[0], p.slice(1)]));
  const vLauft = await pgV.evaluate(() => !!window.__wb && !!window.L && typeof window.Suggest === "object");
  const vCsp = await pgV.evaluate(() => window.__csp);
  check("0.9.3 (C): Vorschau läuft unter einer Richtlinie, die nur ihre eigenen Inline-Skripte erlaubt (sha256)",
    vLauft && vCsp.length === 0 && (vDir["script-src"] || []).every((s) => /^'sha256-/.test(s)) && (vDir["script-src"] || []).length > 20,
    `${(vDir["script-src"] || []).length} Hashes, Verstöße ${vCsp.length}, Module geladen ${vLauft}`);
  await pgV.context().close();
} catch (e) {
  check("0.9.3 (C) Content-Security-Policy", false, e.message);
}

// ------------------------------------------------------------------ 0.9.3 (D) Eingangspruefung des Imports
// Die Faelle selbst stehen als Unit-Tests in tests/eingaben.test.mjs; hier wird geprueft, dass die
// Oberflaeche sie auch zeigt: unbekannte Felder verschwinden samt Hinweis, eine unmoegliche
// Koordinate lehnt den Import ab (und laesst die vorhandene Liste unveraendert).
try {
  const pgD = await newPage();
  await ack(pgD);
  await pgD.click("#tab-fahrzeuge");
  await pgD.waitForTimeout(300);
  const datei = (fahrzeuge) => ({ name: "d.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ fahrzeuge, wachen: [{ id: "w1", name: "Testwache", lat: 50.85, lon: 7.33 }] }), "utf8") });
  await pgD.setInputFiles("#file-veh", datei([{ id: "d1", typ: "HLF 20", bezeichnung: "Testfahrzeug", wache: "w1", tank_l: 1600, onclick: "alert(1)", extraspalte: "egal" }]));
  await pgD.waitForTimeout(500);
  const unb = await pgD.evaluate(() => ({
    text: document.getElementById("veh-errors").innerText,
    felder: Object.keys(window.__wb.state.vehicles[0] || {}),
    anzahl: window.__wb.state.vehicles.length,
  }));
  check("0.9.3 (D): unbekannte Felder werden beim Import verworfen und gemeldet",
    unb.anzahl === 1 && !unb.felder.includes("onclick") && !unb.felder.includes("extraspalte") && /nicht übernommen/.test(unb.text) && /onclick/.test(unb.text),
    `${unb.felder.length} Felder übernommen: ${unb.felder.join(", ").slice(0, 90)}`);

  const vorherD = await pgD.evaluate(() => window.__wb.state.vehicles.length);
  await pgD.setInputFiles("#file-veh", datei([{ id: "d2", typ: "LF 20", wache: "w1", lat: 1234, lon: 7.33 }]));
  await pgD.waitForTimeout(500);
  const koord = await pgD.evaluate(() => ({ text: document.getElementById("veh-errors").innerText, anzahl: window.__wb.state.vehicles.length }));
  check("0.9.3 (D): unmögliche Koordinate (lat 1234) lehnt den Import ab, Liste bleibt unverändert",
    /Import abgelehnt/.test(koord.text) && /außerhalb des gültigen Bereichs/.test(koord.text) && koord.anzahl === vorherD,
    koord.text.replace(/\s+/g, " ").slice(0, 140));

  await pgD.setInputFiles("#file-veh", datei([{ id: "d3", typ: "LF 20", wache: "w1", lat: 48.2, lon: 16.37 }]));
  await pgD.waitForTimeout(500);
  const weit = await pgD.evaluate(() => ({ text: document.getElementById("veh-errors").innerText, anzahl: window.__wb.state.vehicles.length }));
  check("0.9.3 (D): Standort weit außerhalb ist ein Hinweis, kein Fehler – das Fahrzeug wird übernommen",
    /importiert/.test(weit.text) && /außerhalb von Deutschland/.test(weit.text) && weit.anzahl === 1,
    weit.text.replace(/\s+/g, " ").slice(0, 140));
  await pgD.evaluate(() => document.getElementById("btn-veh-reset").click());
  await pgD.waitForTimeout(600);
  await pgD.context().close();
} catch (e) {
  check("0.9.3 (D) Eingangsprüfung", false, e.message);
}

// ------------------------------------------------------------------ 0.9.4 (C) Gespeicherte Liste läuft durch die Eingangsprüfung
// Präparierte Liste im localStorage (wie von einer Version vor 0.9.3 gespeichert): Fremdfeld,
// Fahrzeug mit spitzen Klammern, Wache mit unmöglicher Koordinate. Erwartung: Start blockiert
// nicht, Fremdfeld und vergiftetes Fahrzeug sind weg, das Fahrzeug der kaputten Wache wird nicht
// eingeplant, ein Hinweis ist sichtbar, die bereinigte Liste wird zurückgeschrieben.
try {
  const pgL = await newPage();
  await pgL.clock.setFixedTime(new Date("2026-12-05T07:00:00Z"));
  const latL = 50.8045, lonL = 7.3405;
  const liste = {
    wachen: [
      { id: "wn", name: "Teststandort nah (synthetisch)", kommune: "Testkommune", lat: latL - 0.018, lon: lonL - 0.02, typ: "FF", fremdwache: "x" },
      { id: "wk", name: "Teststandort kaputt (synthetisch)", kommune: "Testkommune", lat: 9999, lon: lonL, typ: "FF" },
    ],
    fahrzeuge: [
      { id: "n1", typ: "HLF 20", bezeichnung: "HLF n1 (synthetisch)", wache: "wn", loeschfahrzeug: true, tank_l: 1600, fremdspalte: "egal" },
      { id: "n2", typ: "LF 20", bezeichnung: "LF n2 (synthetisch)", wache: "wn", loeschfahrzeug: true, tank_l: 2000 },
      { id: "k1", typ: "HLF 20", bezeichnung: "HLF k1 (synthetisch)", wache: "wk", loeschfahrzeug: true, tank_l: 1600 },
      { id: "x1", typ: "LF 10", bezeichnung: '<img src=x onerror="window.__xssL=1">', wache: "wn" },
    ],
  };
  await pgL.addInitScript((d) => {
    try { if (!sessionStorage.getItem("__c094")) { localStorage.setItem("wb_vehicles", d); sessionStorage.setItem("__c094", "1"); } } catch { /* */ }
  }, JSON.stringify(liste));
  await ack(pgL);
  await pgL.evaluate(() => window.__wb.demReady());
  const geladen = await pgL.evaluate(() => {
    const st = window.__wb.state;
    let gesp = null; try { gesp = JSON.parse(localStorage.getItem("wb_vehicles")); } catch { /* */ }
    return {
      ids: st.vehicles.map((v) => v.id),
      felderN1: Object.keys(st.vehicles.find((v) => v.id === "n1") || {}),
      wk: st.stations.find((s) => s.id === "wk") || null,
      wnFremd: (st.stations.find((s) => s.id === "wn") || {}).fremdwache,
      text: document.getElementById("veh-errors").innerText,
      xss: !!window.__xssL, img: document.querySelectorAll("#veh-errors img, #veh-table img").length,
      gespIds: gesp ? gesp.fahrzeuge.map((v) => v.id) : null,
      gespFremd: gesp ? gesp.fahrzeuge.some((v) => "fremdspalte" in v) : null,
      proto: [...document.querySelectorAll("#proto-list .pe b")].some((b) => /fahrzeugliste_geladen/.test(b.textContent)),
    };
  });
  check("0.9.4 (C): gespeicherte Liste – Fremdfelder und vergiftetes Fahrzeug fallen weg, Start blockiert nicht",
    geladen.ids.join(",") === "n1,n2,k1" && !geladen.felderN1.includes("fremdspalte") && geladen.wnFremd === undefined && !geladen.xss && geladen.img === 0,
    `Fahrzeuge ${geladen.ids.join(",")}, n1-Felder ${geladen.felderN1.length}`);
  check("0.9.4 (C): kaputte Wachenkoordinate verworfen, Hinweis sichtbar (auch „nicht eingeplant“), Protokolleintrag",
    geladen.wk && geladen.wk.lat == null && geladen.wk.lon == null && /^Offen: Koordinate beim Import verworfen/.test(geladen.wk.koordinate_status || "")
      && /Gespeicherte Fahrzeugliste geprüft/.test(geladen.text) && /fremdspalte/.test(geladen.text) && /nicht eingeplant/.test(geladen.text) && /HLF k1/.test(geladen.text) && geladen.proto,
    geladen.text.replace(/\s+/g, " ").slice(0, 160));
  check("0.9.4 (C): bereinigte Liste wird zurückgeschrieben (kein Fremdfeld mehr im Speicher)",
    geladen.gespIds && geladen.gespIds.join(",") === "n1,n2,k1" && geladen.gespFremd === false, String(geladen.gespIds));

  const rN = 60;
  const ptsL = Array.from({ length: 12 }, (_, k) => [latL + (rN / 111195) * Math.cos((k / 12) * 2 * Math.PI), lonL + (rN / (111195 * Math.cos((latL * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pgL.evaluate((p) => window.__wb.setPolygon(p), ptsL);
  await pgL.click("#tab-lage");
  await pgL.click("#btn-wx-sample");
  await pgL.click("#btn-run");
  await pgL.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  await pgL.waitForTimeout(400);
  const plan = await pgL.evaluate(() => {
    const s = window.__wb.state.sug;
    return { ids: s.vehicles.map((v) => v.vehicleId), anf: document.querySelector('#veh-table tr[data-vid="k1"]')?.innerText.replace(/\s+/g, " ") || "" };
  });
  check("0.9.4 (C): Fahrzeug der Wache mit verworfener Koordinate wird nicht eingeplant (Anfahrt „unbekannt“)",
    !plan.ids.includes("k1") && plan.ids.includes("n1") && /unbekannt/.test(plan.anf), `eingeplant: ${plan.ids.join(",")} | k1: ${plan.anf.slice(0, 80)}`);

  // Unbrauchbare Liste (kein Fahrzeug mit Typ) und kaputtes JSON: Rückfall auf die mitgelieferte Liste, mit Hinweis
  for (const [art, roh] of [["ohne brauchbares Fahrzeug", JSON.stringify({ fahrzeuge: [{ id: "nur-id" }] })], ["kaputtes JSON", "{nicht json"]]) {
    await pgL.evaluate((r) => localStorage.setItem("wb_vehicles", r), roh);
    await pgL.reload({ waitUntil: "load" });
    await pgL.waitForFunction(() => window.__wb && window.__wb.state.vehicles.length > 0, null, { timeout: 20000 });
    const rf = await pgL.evaluate(() => ({ n: window.__wb.state.vehicles.length, w: window.__wb.state.stations.length, text: document.getElementById("veh-errors").innerText }));
    check(`0.9.4 (C): gespeicherte Liste ${art} – mitgelieferte Liste geladen, Hinweis sichtbar`,
      rf.n === 150 && rf.w === 93 && /unbrauchbar/.test(rf.text) && /mitgelieferte Liste wurde geladen/.test(rf.text),
      `${rf.n} Fahrzeuge, ${rf.w} Wachen | ${rf.text.replace(/\s+/g, " ").slice(0, 120)}`);
  }
  await pgL.evaluate(() => localStorage.removeItem("wb_vehicles"));
  await pgL.context().close();
} catch (e) {
  check("0.9.4 (C) gespeicherte Liste", false, e.message);
}

// ------------------------------------------------------------------ Sicherheitsbefunde (0.9.2, 01.12.2026)
// 1) Fremddaten in Tooltips: ein bösartiger Name in einer IMPORTIERTEN Fahrzeugdatei und eine
//    bösartige id in einer SYNTHETISCHEN Overpass-Antwort dürfen kein Element erzeugen.
// 2) Overpass-Bounding-Box nur noch auf 3 Dezimalstellen.
try {
  const pgS = await newPage();
  await ack(pgS);
  await pgS.evaluate(() => window.__wb.demReady());
  const BOES = '<img src=x onerror="window.__xss=1">';

  // --- Importfilter: Zeile mit spitzen Klammern wird abgelehnt, Liste bleibt unverändert
  await pgS.click("#tab-fahrzeuge");
  await pgS.waitForTimeout(300);
  const vorher = await pgS.evaluate(() => window.__wb.state.vehicles.length);
  const boeseDatei = JSON.stringify({ fahrzeuge: [
    { id: "t1", typ: "HLF 20", bezeichnung: BOES, wache: "w1", lat: 50.85, lon: 7.33 },
    { id: "t2", typ: "LF 20", bezeichnung: "harmlos", wache: "w1", lat: 50.86, lon: 7.34 },
  ], wachen: [{ id: "w1", name: "Testwache", lat: 50.85, lon: 7.33 }] });
  await pgS.setInputFiles("#file-veh", { name: "boese.json", mimeType: "application/json", buffer: Buffer.from(boeseDatei, "utf8") });
  await pgS.waitForTimeout(500);
  const imp = await pgS.evaluate(() => ({
    fehler: document.getElementById("veh-errors").innerText,
    anzahl: window.__wb.state.vehicles.length,
    xss: !!window.__xss,
    img: document.querySelectorAll("#veh-errors img").length,
  }));
  check("0.9.2 (Sicherheit 1): Fahrzeugimport lehnt Freitext mit spitzen Klammern ab, Liste bleibt unverändert, kein Element entsteht",
    /Import abgelehnt/.test(imp.fehler) && /spitze Klammern/.test(imp.fehler) && imp.anzahl === vorher && !imp.xss && imp.img === 0,
    imp.fehler.replace(/\s+/g, " ").slice(0, 170));

  // --- gültiger Import mit überlangem Feld: angenommen und gekürzt, nicht verworfen
  const langDatei = JSON.stringify({ fahrzeuge: [
    { id: "t1", typ: "HLF 20", bezeichnung: "A".repeat(500), wache: "w1", lat: 50.85, lon: 7.33, tank_l: 2000 },
  ], wachen: [{ id: "w1", name: "Testwache", lat: 50.85, lon: 7.33 }] });
  await pgS.setInputFiles("#file-veh", { name: "lang.json", mimeType: "application/json", buffer: Buffer.from(langDatei, "utf8") });
  await pgS.waitForTimeout(500);
  const lang = await pgS.evaluate(() => ({
    text: document.getElementById("veh-errors").innerText,
    len: ((window.__wb.state.vehicles[0] || {}).bezeichnung || "").length,
    anzahl: window.__wb.state.vehicles.length,
  }));
  check("0.9.2 (Sicherheit 1): überlanges Freitextfeld wird gekürzt und gemeldet, nicht verworfen",
    lang.anzahl === 1 && lang.len === 300 && /importiert/.test(lang.text) && /gekürzt/.test(lang.text),
    `${lang.anzahl} Fahrzeug(e), Bezeichnung auf ${lang.len} Zeichen gekürzt`);
  await pgS.evaluate(() => document.getElementById("btn-veh-reset").click());
  await pgS.waitForTimeout(600);
  await pgS.click("#tab-lage");
  await pgS.waitForTimeout(300);

  // --- bösartige Overpass-Antwort: id mit HTML. Text muss Text bleiben.
  const latS = 50.8045, lonS = 7.3405, rS = 60;
  const ptsS = Array.from({ length: 12 }, (_, k) => [latS + (rS / 111195) * Math.cos((k / 12) * 2 * Math.PI), lonS + (rS / (111195 * Math.cos((latS * Math.PI) / 180))) * Math.sin((k / 12) * 2 * Math.PI)]);
  await pgS.evaluate((p) => window.__wb.setPolygon(p), ptsS);
  const boeseOsm = synthOsm(latS, lonS);
  for (const el of boeseOsm.elements) if (el.tags && el.tags.emergency) el.id = `9${BOES}`;
  await pgS.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), boeseOsm);
  await pgS.click("#btn-wx-sample");
  await pgS.click("#btn-run");
  await pgS.waitForFunction(() => document.querySelector("#suggestions")?.innerText.length > 0, null, { timeout: 60000 });
  await pgS.click("#tab-wasser");
  await pgS.waitForTimeout(1500);
  const osmX = await pgS.evaluate(() => {
    const m = window.__wb.map;
    const tips = [];
    m.eachLayer((l) => { if (l.getTooltip && l.getTooltip()) tips.push(String(l.getTooltip().getContent())); });
    // Tooltips einmal wirklich anzeigen lassen, damit Leaflet sie in die Seite schreibt
    m.eachLayer((l) => { if (l.openTooltip) try { l.openTooltip(); } catch { /* ohne Position */ } });
    return {
      xss: !!window.__xss,
      img: document.querySelectorAll('#map img[src="x"]').length,
      roh: tips.filter((t) => /&lt;img/.test(t)).length,
      ungeschuetzt: tips.filter((t) => /<img/.test(t)).length,
      srcIds: ((window.__wb.water() || {}).result || { plan: { sources: [] } }).plan.sources.map((x) => x.id).filter((x) => /img/.test(String(x))).length,
      // Gegenprobe: die bösartige id muss überhaupt angekommen sein, sonst prüft der Test nichts
      osmIds: ((window.__wb.state.run || {}).osmApplied || { waterPoints: [] }).waterPoints.map((x) => String(x.id)).filter((x) => /img/.test(x)).length,
    };
  });
  check("0.9.2 (Sicherheit 1): bösartige Overpass-id erscheint als Text, erzeugt kein Element",
    !osmX.xss && osmX.img === 0 && osmX.ungeschuetzt === 0,
    `${osmX.osmIds} OSM-Punkt(e) / ${osmX.srcIds} Entnahmestelle(n) mit bösartiger id, ${osmX.roh} Tooltips mit escaptem Text, ${osmX.ungeschuetzt} ungeschützt, erzeugte Elemente ${osmX.img}`);

  // --- Overpass-Abfrage: nur noch 3 Dezimalstellen
  const bbox = await pgS.evaluate(() => {
    const b = window.__wb.domainBounds();
    const q = window.Osm.buildQuery(b);
    const s0 = window.Osm.snapBounds(b);
    return { q: q.slice(0, 400), genau: /\d+\.\d{4,}/.test(q), aussen: s0.south <= b.south && s0.north >= b.north && s0.west <= b.west && s0.east >= b.east };
  });
  check("0.9.2 (Sicherheit 2): Overpass-Abfrage enthält die Lage nur auf 3 Dezimalstellen (ca. 100 m), Box nach außen gerundet",
    !bbox.genau && bbox.aussen, bbox.q.split("\n").find((l) => /landuse/.test(l)) || bbox.q.slice(0, 120));
  await pgS.context().close();
} catch (e) {
  check("0.9.2 Sicherheitsbefunde", false, e.message);
}

// ------------------------------------------------------------------ Version 0.9.13: Standorte neben dem Feuer, Nachprüfung
// Synthetische Lage (hillOsm). Prognose B (Wind dreht) wird zuerst gerechnet, damit für Lage A ein Standort
// gewählt werden kann, der dort die Regel erfüllt und nach der Drehung nicht mehr.
try {
  const { hillOsm } = await import("./synth-osm.mjs");
  const pg = await newPage();
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  const la0 = 50.8045, lo0 = 7.3405;
  await pg.evaluate((p) => window.__wb.setPolygon(p), Array.from({ length: 12 }, (_, k) => [la0 + (60 / 111195) * Math.cos((k / 6) * Math.PI), lo0 + (60 / (111195 * Math.cos((la0 * Math.PI) / 180))) * Math.sin((k / 6) * Math.PI)]));
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), hillOsm(la0, lo0));
  await pg.click("#btn-wx-sample");
  const lauf = async (dir, kmh, ueberPfeil) => {
    const alt = await pg.evaluate(() => window.__wb.state.run?.finishedAt);
    await pg.evaluate(([d, w, pfeil]) => {
      for (const [k, v] of [["windKmh", w], ["windDirDeg", d], ["tempC", 28], ["rh", 28]]) {
        const f = document.querySelector(`#ov-${k}`); f.value = String(v); f.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (pfeil) window.__wb.recalc().trigger(); else window.__wb.run();
    }, [dir, kmh, ueberPfeil]);
    await pg.waitForFunction((a) => { const s = window.__wb.state; return s.run && s.run.finishedAt !== a && s.sug && s.sa; }, alt, { timeout: 60000 });
    await pg.waitForTimeout(500);
  };
  await lauf(300, 35);
  const zuB = await pg.evaluate(() => { const r = window.__wb.state.run; return Array.from(Grid.nearMin(r.grid, r.result.tPossible), (v) => (isFinite(v) ? v : -1)); });
  await lauf(225, 18);

  const nebenan = await pg.evaluate(() => {
    const S = window.__wb.state, g = S.run.grid, P = window.PARAMS.suggestions;
    const t = Grid.nearMin(g, S.run.result.tPossible);
    const zuFrueh = S.sug.vehicles.filter((v) => t[Grid.cellOf(g, ...g.proj.toXY(v.lat, v.lon))] < (v.stage ? S.sug.lineInfo.readyMin : v.readyMin) + P.vehicleSafetyMin - 1e-3);
    return { n: S.sug.vehicles.length, zuFrueh: zuFrueh.map((v) => v.task) };
  });
  check("0.9.13: Kein vorgeschlagener Standort mit zu frühem Feuer in der Nachbarzelle", nebenan.n > 0 && nebenan.zuFrueh.length === 0, `${nebenan.n} Fahrzeuge, ${nebenan.zuFrueh.length} zu früh`);

  // Linie und Fahrzeug sperren, ein Fahrzeug von Hand setzen
  const vorher = await pg.evaluate((zu) => {
    const S = window.__wb.state, g = S.run.grid, P = window.PARAMS, zelle = (v) => Grid.cellOf(g, ...g.proj.toXY(v.lat, v.lon));
    const sperren = (id) => document.querySelector(`#suggestions [data-id="${id}"] button[data-act="lock"]`).click();
    const l = S.sug.lines[0]; sperren(l.id);
    const v = S.sug.vehicles.find((q) => !q.stage && zu[zelle(q)] >= 0 && zu[zelle(q)] < q.readyMin + 55); if (v) sperren(v.id);
    let ziel = null;
    for (let k = 0; k < zu.length && !ziel; k++) if (zu[k] > 40 && zu[k] < 70) { const [la, lo] = Grid.cellLatLng(g, k); if (Suggest.checkPosition(g, S.run.result, S.sugCtx, P, la, lo, 45).ok) ziel = [la, lo]; }
    const frei = S.vehicles.find((q) => q.kommune === "Neunkirchen-Seelscheid" && q.tank_l && (!v || q.id !== v.vehicleId));
    if (ziel) S.manual.drop({ id: frei.id, label: frei.bezeichnung || frei.typ, vehicle: frei }, ziel[0], ziel[1], {});
    const r = S.manual.store.get(frei.id);
    return { linie: l.id, front: l.minArrivalMin, fz: v && v.id, hand: frei.id, warn: r && r.warn, kurz: r && r.checkShort };
  }, zuB);
  check("0.9.13: Ausgangslage – Linie und Fahrzeug gesperrt, von Hand gesetztes Fahrzeug erfüllt die Sicherheitsannahmen",
    !!vorher.fz && vorher.warn === null && /Sicherheitsannahmen erfüllt/.test(vorher.kurz || ""), JSON.stringify(vorher));

  await lauf(300, 35, true); // über den Windpfeil: Sperren bleiben
  const nach = await pg.evaluate((a) => {
    const S = window.__wb.state, g = S.run.grid, P = window.PARAMS, t = Grid.nearMin(g, S.run.result.tPossible);
    const l = S.sug.lines.find((q) => q.id === a.linie), cells = [];
    if (l) Grid.rasterLine(g, l.latlngs.map(([x, y]) => g.proj.toXY(x, y)), (i) => cells.push(i));
    const r = S.manual.store.get(a.hand), box = document.querySelector("#suggestions");
    const karte = (id) => (box.querySelector(`[data-id="${id}"]`) || { textContent: "" }).textContent.replace(/\s+/g, " ");
    const proto = Protocol.all().filter((e) => /^vorschlaege/.test(e.typ)).pop().daten;
    return {
      frontApp: l && l.minArrivalMin, frontIst: Math.min(...cells.map((k) => t[k])),
      fz: S.sug.vehicles.filter((v) => v.locked).map((v) => ({ id: v.id, sagt: v.check && v.check.ok, ist: Suggest.checkPosition(g, S.run.result, S.sugCtx, P, v.lat, v.lon, v.check ? v.check.readyMin : 45).ok, feuer: Math.round(t[Grid.cellOf(g, ...g.proj.toXY(v.lat, v.lon))]) })),
      warn: r.warn, kurz: r.checkShort, markerWarn: document.querySelectorAll("#map .veh-marker.manual.warn").length,
      zeilen: S.sug.alerts.filter((x) => /^ACHTUNG Standort/.test(x)).length, oben: [...box.querySelectorAll(".alert-msg")].filter((e) => /mit der aktuellen Prognose nicht sicher/.test(e.textContent)).length,
      karteFz: karte(a.fz), karteLinie: karte(a.linie), liste: document.querySelector("#manual-list").textContent,
      protoFz: proto.fahrzeuge.find((v) => v.id === a.fz), protoLinie: proto.linien.find((v) => v.id === a.linie),
    };
  }, vorher);
  check("0.9.13: Wind dreht – gesperrtes Fahrzeug wird neu geprüft, Karte und Warnzeile sagen „nicht sicher“",
    nach.fz.length >= 2 && nach.fz.every((v) => v.sagt === v.ist) && nach.fz.some((v) => v.id === vorher.fz && !v.sagt) && nach.zeilen >= 2 && nach.oben === nach.zeilen
    && /Standort mit der aktuellen Prognose geprüft:.*schon nach/.test(nach.karteFz), JSON.stringify(nach.fz));
  check("0.9.13: Wind dreht – von Hand gesetztes Fahrzeug verliert „Sicherheitsannahmen erfüllt“ (Liste und Kartenmarker)",
    !!nach.warn && /^Front nach/.test(nach.kurz) && nach.markerWarn === 1 && !/Sicherheitsannahmen erfüllt/.test(nach.liste), nach.kurz);
  check("0.9.13: Wind dreht – gesperrte Linie nennt die Ankunftszeit der aktuellen Prognose",
    Math.abs(nach.frontApp - nach.frontIst) < 0.01 && Math.abs(nach.frontApp - vorher.front) > 1 && /Linie mit der aktuellen Prognose geprüft:/.test(nach.karteLinie),
    `vorher ${Math.round(vorher.front)} min, jetzt ${Math.round(nach.frontApp)} min, nachgerechnet ${Math.round(nach.frontIst)} min`);
  check("0.9.13: Prüfergebnis steht im Protokoll", nach.protoFz && nach.protoFz.pruefung_erfuellt === false && !!nach.protoFz.pruefung && nach.protoLinie && typeof nach.protoLinie.pruefung_erfuellt === "boolean");

  // Weiterziehen, Rückgängig, Entfernen: Vorschlagsliste und Warnzeilen ziehen mit
  const zug = await pg.evaluate(async (a) => {
    const S = window.__wb.state, g = S.run.grid, P = window.PARAMS, warte = () => new Promise((r) => setTimeout(r, 150));
    const stand = () => { const v = S.sug.vehicles.find((q) => q.id === `fahrzeug:${a.hand}`), r = S.manual.store.get(a.hand); return { ort: v ? [v.lat, v.lon] : null, liste: r ? [r.lat, r.lon] : null, ok: v ? v.check.ok : null, zeilen: S.sug.alerts.filter((x) => /^ACHTUNG Standort/.test(x)).length }; };
    const klick = async (act) => { document.querySelector(`#manual-list [data-man-act="${act}"]`).click(); await warte(); };
    let ziel = null;
    for (let k = 0; k < g.nx * g.ny && !ziel; k += 7) { const [la, lo] = Grid.cellLatLng(g, k); if (S.sugCtx.dist1h[k] < 1500 && Suggest.checkPosition(g, S.run.result, S.sugCtx, P, la, lo, 90).ok) ziel = [la, lo]; }
    const r = S.manual.store.get(a.hand), o = { start: stand() };
    S.manual.drop({ id: r.id, label: r.label, vehicle: r.vehicle }, ziel[0], ziel[1], { from: "karte" }); await warte(); o.weiter = stand();
    await klick("undo"); o.zurueck = stand();
    await klick("remove"); o.weg = stand();
    return o;
  }, vorher);
  const gleich = (s) => JSON.stringify(s.ort) === JSON.stringify(s.liste);
  check("0.9.13: Von Hand gesetztes Fahrzeug weiterziehen, Rückgängig, Entfernen – Vorschlag und Warnzeile ziehen mit",
    zug.start.ok === false && zug.weiter.ok === true && gleich(zug.weiter) && zug.weiter.zeilen === zug.start.zeilen - 1
    && zug.zurueck.ok === false && gleich(zug.zurueck) && zug.zurueck.zeilen === zug.start.zeilen && zug.weg.ort === null && zug.weg.zeilen === zug.start.zeilen - 1, JSON.stringify(zug));

  // Ohne Prognose keine Entwarnung
  const ohne = await pg.evaluate(async (a) => {
    const S = window.__wb.state, v = S.vehicles.find((q) => q.id === a.hand), k = S.sugCtx.dist1h.findIndex((d) => d > 1400), [la, lo] = Grid.cellLatLng(S.run.grid, k);
    S.manual.drop({ id: v.id, label: v.bezeichnung || v.typ, vehicle: v }, la, lo, {});
    document.querySelector("#btn-clear").click(); await new Promise((r) => setTimeout(r, 200));
    return S.manual.store.get(a.hand).checkShort;
  }, vorher);
  check("0.9.13: Nach „Fläche löschen“ steht „nicht geprüft“ statt einer alten Entwarnung", /nicht geprüft/.test(ohne || ""), ohne);
  await pg.context().close();
} catch (e) {
  check("Testablauf 0.9.13 Standorte und Nachprüfung", false, e.message);
}

// ------------------------------------------------------------------ Version 0.9.15: Standorte bevorzugt mit offenem Fahrweg
// Synthetische Lage „Falle“ (fallenOsm): Von der Riegelstraße führt der einzige Weg zur Rückzugsfläche durch den Brand,
// nebenan liegt ein Wegstück mit freiem Abzug nach Norden.
try {
  const { fallenOsm } = await import("./synth-osm.mjs");
  const pg = await newPage();
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  const la0 = 50.8045, lo0 = 7.3405;
  await pg.evaluate((p) => window.__wb.setPolygon(p), Array.from({ length: 12 }, (_, k) => [la0 + (60 / 111195) * Math.cos((k / 6) * Math.PI), lo0 + (60 / (111195 * Math.cos((la0 * Math.PI) / 180))) * Math.sin((k / 6) * Math.PI)]));
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), fallenOsm(la0, lo0));
  await pg.click("#btn-wx-sample");
  await pg.evaluate(() => {
    for (const [k, v] of [["windKmh", 18], ["windDirDeg", 180], ["tempC", 28], ["rh", 28]]) { const f = document.querySelector(`#ov-${k}`); f.value = String(v); f.dispatchEvent(new Event("change", { bubbles: true })); }
    window.__wb.run();
  });
  await pg.waitForFunction(() => { const s = window.__wb.state; return s.run && s.sug && s.sa; }, null, { timeout: 60000 });
  await pg.waitForTimeout(500);
  await pg.evaluate(() => {
    /** Stand der Vorschläge: Standort, Fahrweg-Stufe, Rückzugsbewertung und was auf der Karte des Fahrzeugs steht. */
    window.__stand = () => {
      const S = window.__wb.state;
      return S.sug.vehicles.map((v) => {
        const el = document.querySelector(`#suggestions [data-id="${v.id}"]`), t = el ? el.innerText.replace(/\s+/g, " ") : "", w = S.sa.warnings.find((q) => q.positionId === v.id), r = S.sa.routes.find((q) => q.positionId === v.id);
        return { id: v.id, task: v.task, stage: !!v.stage, ort: [v.lat, v.lon].join(), f: v.fahrweg || null, status: w.status, zeile: (t.match(/Fahrweg: (Standort um|Im Umkreis)/g) || []).length, saetze: (t.match(/Am sonst gewählten Platz|gibt es keinen freien, sicheren Platz/g) || []).length, beimVorschlag: /Begründung beim Vorschlag:/.test(t), ziel: r.fahrzeug ? r.fahrzeug.areaId : null };
      });
    };
    window.__klickFlaeche = async (id) => {
      const S = window.__wb.state, alt = S.sug;
      document.querySelector(`#sa-panel [data-sa-dismiss="${id}"]`).click();
      const sofort = S.sa.areas.find((a) => a.id === id).dismissed, hinweis = document.querySelector("#map-hint").textContent;
      for (let q = 0; q < 200 && S.sug === alt; q++) await new Promise((r) => setTimeout(r, 50));
      await new Promise((r) => setTimeout(r, 300));
      return { neu: S.sug !== alt, sofort, hinweis, meldung: document.querySelector("#map-hint").textContent, grund: Protocol.all().filter((e) => e.typ === "vorschlaege_neu").map((e) => e.daten.automatisch_wegen).pop(), stand: window.__stand() };
    };
  });
  const passt = (s) => s.every((v) => !v.f || (v.f.stufe === 0) === (v.status === "ok"));
  const riegel = (s) => s.filter((v) => /Abschnitt/.test(v.task));

  const vor = await pg.evaluate(() => window.__stand());
  const versetzt = riegel(vor).filter((v) => v.f.versatzM > 0), bleibt = riegel(vor).filter((v) => v.f.versatzM === 0);
  check("0.9.15: Fahrzeuge weichen auf den Weg mit freiem Abzug aus; wo es im Umkreis keinen gibt, bleibt der Platz samt Warnung",
    versetzt.length >= 2 && versetzt.every((v) => v.status === "ok" && v.f.stufe === 0 && v.f.sonst === 3) && bleibt.length >= 2 && bleibt.every((v) => v.status === "kritisch" && v.f.stufe === 3) && passt(vor),
    `${versetzt.length} versetzt (${versetzt.map((v) => v.f.versatzM + " m").join(", ")}), ${bleibt.length} geblieben`);
  check("0.9.15: Zeile „Fahrweg:“ steht genau einmal auf der Karte des Fahrzeugs und nur, wenn der Fahrweg eine Rolle spielt",
    [...versetzt, ...bleibt].every((v) => v.zeile === 1 && v.saetze === 1) && vor.filter((v) => !v.stage && v.f.stufe === 0 && !v.f.versatzM).every((v) => v.zeile === 0 && v.saetze === 0), JSON.stringify(vor.map((v) => [v.task, v.zeile, v.saetze])).slice(0, 400));
  const proto = await pg.evaluate(() => Protocol.all().filter((e) => e.typ === "vorschlaege").pop().daten.fahrzeuge.map((v) => [v.id, v.fahrweg_rueckzug, v.standort_versetzt_m]));
  check("0.9.15: Fahrweg und Versatz stehen im Protokoll", vor.every((v) => { const p = proto.find((q) => q[0] === v.id); return p && p[1] === ["offen", "knapp", "nur Fußweg", "gesperrt"][v.f.stufe] && p[2] === v.f.versatzM; }), JSON.stringify(proto).slice(0, 200));

  // Ein versetztes Fahrzeug sperren, dann genau die Fläche verwerfen, zu der die versetzten Fahrzeuge fahren
  const ziel = versetzt[0].ziel, fest = versetzt[0].id;
  await pg.evaluate((id) => document.querySelector(`#suggestions [data-id="${id}"] button[data-act="lock"]`).click(), fest);
  const weg = await pg.evaluate((id) => window.__klickFlaeche(id), ziel);
  const f1 = weg.stand.find((v) => v.id === fest), frei = weg.stand.filter((v) => versetzt.some((q) => q.id === v.id) && v.id !== fest);
  check("0.9.15: „Fläche verwerfen“ rechnet die Vorschläge selbst neu und sagt es auf der Karte",
    weg.neu && weg.sofort === true && /werden neu berechnet/.test(weg.hinweis) && /^Vorschläge neu berechnet: .*geändert/.test(weg.meldung) && weg.grund === "Rückzugsfläche verworfen", `${weg.meldung} | ${weg.grund}`);
  check("0.9.15: Nach dem Verwerfen gilt der Ausweichplatz nicht mehr als frei: freie Fahrzeuge stehen wieder am sonst gewählten Platz, mit Warnung",
    frei.length >= 1 && frei.every((v) => v.f.versatzM === 0 && v.f.stufe > 0 && v.status !== "ok" && v.zeile === 1) && passt(weg.stand), JSON.stringify(frei.map((v) => [v.task, v.f, v.status])));
  check("0.9.15: Gesperrtes Fahrzeug bleibt stehen, wird neu bewertet und zeigt den Fahrweg-Satz nur noch als alte Begründung",
    f1.ort === versetzt[0].ort && f1.status !== "ok" && f1.f === null && f1.zeile === 0 && f1.saetze === 1 && f1.beimVorschlag, JSON.stringify(f1));
  await pg.evaluate((id) => document.querySelector(`#suggestions [data-id="${id}"] button[data-act="lock"]`).click(), fest); // entsperren
  const zurueck = await pg.evaluate((id) => window.__klickFlaeche(id), ziel);
  const kurz = (s) => JSON.stringify(s.map((v) => [v.id, v.task, v.ort, v.status]).sort());
  check("0.9.15: Fläche wieder aufgenommen – Standorte und Bewertungen wie zu Beginn", zurueck.grund === "Rückzugsfläche wieder aufgenommen" && kurz(zurueck.stand) === kurz(vor), `${zurueck.stand.length} Fahrzeuge`);

  // Ein Fehler im Fahrweg-Feld kostet nur die Bevorzugung, nicht die Vorschläge und nicht die Rückzugsprüfung
  const ausfall = await pg.evaluate(async () => {
    const S = window.__wb.state, echt = SafeArea.fahrwegFeld, laut = console.error; let gemeldet = 0;
    SafeArea.fahrwegFeld = () => { throw new Error("Testfehler"); }; console.error = () => { gemeldet++; }; delete S.run.rueckzug;
    try { document.querySelector("#btn-resuggest").click(); } finally { SafeArea.fahrwegFeld = echt; console.error = laut; delete S.run.rueckzug; }
    return { gemeldet, stand: window.__stand() };
  });
  check("0.9.15: Fällt das Fahrweg-Feld aus, gibt es Vorschläge ohne Bevorzugung und eine vollständige Rückzugsprüfung",
    ausfall.gemeldet === 1 && ausfall.stand.length >= vor.length - 1 && ausfall.stand.every((v) => v.f === null && v.zeile === 0 && v.status) && riegel(ausfall.stand).every((v) => v.status === "kritisch"), JSON.stringify(ausfall.stand.map((v) => [v.task, v.status])).slice(0, 300));
  await pg.context().close();
} catch (e) {
  check("Testablauf 0.9.15 Fahrweg bei der Standortwahl", false, e.message);
}

// ------------------------------------------------------------------ Version 0.9.16: Bedienelemente der Karte überdecken sich nicht
// Auftrag „Knöpfe freilegen“ vom 25.12.2026. Gemessen an 15 Punkten je Element (0.9.10 prüft nur die Mitte), mit Randhinweis,
// weil gerade er auf den Knöpfen lag, und beim Zeichnen, weil die Leiste dann am höchsten ist.
try {
  const { fallenOsm } = await import("./synth-osm.mjs");
  const pg = await newPage();
  await ack(pg);
  await pg.evaluate(() => window.__wb.demReady());
  const la0 = 50.8045, lo0 = 7.3405;
  await pg.evaluate((p) => window.__wb.setPolygon(p), Array.from({ length: 12 }, (_, k) => [la0 + (60 / 111195) * Math.cos((k / 6) * Math.PI), lo0 + (60 / (111195 * Math.cos((la0 * Math.PI) / 180))) * Math.sin((k / 6) * Math.PI)]));
  await pg.evaluate((j) => window.__wb.injectOsm(j, "Testdaten (synthetisch)"), fallenOsm(la0, lo0));
  await pg.evaluate(() => { document.querySelector("#btn-wx-sample").click(); window.__wb.run(); });
  await pg.waitForFunction(() => { const s = window.__wb.state; return s.run && s.sug && s.sa; }, null, { timeout: 60000 });
  await pg.evaluate(() => {
    const LEISTE = ".maptools button, #sx-input", HINWEISE = ", #map-offview, #map-modus", ECKEN = ", .leaflet-control-zoom a, #btn-legend-toggle, .leaflet-control-layers-toggle", WIND = ", #wb-wind-toggle, .leaflet-control-scale-line";
    /** Alles, was sichtbar, aber nicht vollständig frei ist. umfang: "leiste" (nur Knöpfe), "ohneWind" oder "alles" */
    window.__verdeckt = (umfang = "alles") => {
      const aus = [];
      for (const e of document.querySelectorAll(LEISTE + (umfang === "leiste" ? "" : HINWEISE + ECKEN) + (umfang === "alles" ? WIND : ""))) {
        const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
        let frei = 0;
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const t = document.elementFromPoint(r.left + 3 + ((r.width - 6) * i) / 4, r.top + 3 + ((r.height - 6) * j) / 2); if (t && (e.contains(t) || (e.id === "sx-input" && t.closest(".sx-field")) || (e.id === "wb-wind-toggle" && t.id === "wb-wind-flag"))) frei++; } // Die Marke klappt wie der Knopf
        if (frei < 15) aus.push(`${e.id || e.className.toString().split(" ")[0]} ${Math.round(frei / 0.15)} %`);
      }
      return aus;
    };
    window.__leiste = () => [...document.querySelectorAll("#maptools-btns .tool")].filter((e) => e.offsetWidth).map((e) => e.id);
  });
  const stelle = async (w, h) => {
    await pg.setViewportSize({ width: w, height: h });
    // Klappzustände wie nach dem Öffnen auf diesem Gerät: Handy beide zu, Fenster bis 1200 px nur das Windfeld zu
    await pg.evaluate(([la, lo, handy]) => {
      for (const [id, auf] of [["wb-wind-toggle", !handy && innerWidth > 1200], ["btn-legend-toggle", !handy]]) { const e = document.getElementById(id); if ((e.getAttribute("aria-expanded") === "true") !== auf) e.click(); }
      window.__wb.map.invalidateSize({ animate: false }); window.__wb.map.setView([la, lo], 16, { animate: false });
    }, [la0, lo0, w <= 520 || h <= 520]);
    await pg.waitForTimeout(250);
  };
  const GR = [[1280, 720], [1366, 650], [1536, 730], [1920, 950], [960, 950], [768, 1024], [390, 780], [360, 640], [740, 360], [667, 375], [932, 430]];
  const mess = { prognose: [], zeichnen: [], leisteZu: [] }, knoepfe = {}, hinweisDa = [];
  for (const [w, h] of GR) {
    await stelle(w, h);
    const n = `${w}x${h}`, nimm = async (z) => { const v = await pg.evaluate(() => window.__verdeckt()); if (v.length) mess[z].push(`${n}: ${v.join(", ")}`); };
    hinweisDa.push(await pg.evaluate(() => document.querySelector("#map-offview").offsetHeight > 0));
    await nimm("prognose");
    await pg.evaluate(() => window.__wb.tools.setOpen(false)); await pg.waitForTimeout(120); await nimm("leisteZu");
    await pg.evaluate(() => window.__wb.tools.setOpen(true));
    await pg.click("#btn-draw"); await pg.waitForTimeout(120); await nimm("zeichnen"); knoepfe[n] = await pg.evaluate(() => window.__leiste());
    await pg.click("#btn-draw"); await pg.waitForTimeout(60);
  }
  check("0.9.16: Nach der Prognose ist trotz Randhinweis jedes Bedienelement der Karte vollständig frei (PC, Tablet, Handy hoch und quer)",
    hinweisDa.every(Boolean) && !mess.prognose.length, mess.prognose.join("; ") || `${GR.length} Fenstergrößen frei`);
  check("0.9.16: Mit eingeklappter Werkzeugleiste ebenso", !mess.leisteZu.length, mess.leisteZu.join("; ") || `${GR.length} Fenstergrößen frei`);
  check("0.9.16: Beim Zeichnen ebenso, die Anleitung liegt auf keinem Bedienelement und unter keinem", !mess.zeichnen.length, mess.zeichnen.join("; ") || `${GR.length} Fenstergrößen frei`);
  check("0.9.16: Beim Zeichnen zeigt nur die kleine Karte allein die nötigen Knöpfe",
    ["960x950", "390x780", "667x375"].every((n) => knoepfe[n].join() === "btn-draw,btn-undo,btn-finish") && ["1280x720", "768x1024"].every((n) => knoepfe[n].length === 7), JSON.stringify([knoepfe["390x780"], knoepfe["1280x720"]]));

  // Mit weiteren Ebenen wächst die Quellenangabe auf mehrere Zeilen. Sie lag auf den Zoomknöpfen und dem Klappknopf der Legende.
  const ebenen = (an) => pg.evaluate((a) => { for (const l of document.querySelectorAll(".leaflet-control-layers-overlays label")) if (/Rettungspunkte|Schummerung/.test(l.innerText) && l.querySelector("input").checked !== a) l.querySelector("input").click(); }, an);
  await ebenen(true);
  const mitEbenen = [];
  for (const [w, h] of [[1280, 720], [768, 1024], [390, 780], [844, 390]]) {
    await stelle(w, h);
    const q = await pg.evaluate(() => { const e = document.querySelector(".leaflet-control-attribution"); return { h: Math.round(e.offsetHeight), kwf: /Datenurheber, www\.rettungspunkte-forst\.de/.test(e.innerText.replace(/\s+/g, " ")), v: window.__verdeckt("ohneWind") }; });
    mitEbenen.push([`${w}x${h}`, q]);
  }
  await ebenen(false);
  check("0.9.16: Mehrzeilige Quellenangabe (Rettungspunkte, Schummerung) verdeckt weder Zoom noch Legende und bleibt vollständig",
    mitEbenen.every(([, q]) => q.h > 30 && q.kwf && !q.v.length), mitEbenen.map(([n, q]) => `${n}: ${q.h} px ${q.v.join(", ") || "frei"}`).join("; "));

  // Der Randhinweis kommt und geht beim Verschieben: Das offene Windfeld bleibt dabei gleich hoch, sonst wandern die Regler unter dem Finger
  await stelle(1280, 720);
  const windH = () => pg.evaluate(() => [document.querySelector("#map-offview").hidden, document.querySelector(".wb-wind").offsetHeight, document.querySelector("#wb-wind-toggle").getAttribute("aria-expanded")]);
  const mitH = await windH();
  await pg.evaluate(([la, lo]) => window.__wb.map.setView([la, lo], 13, { animate: false }), [la0, lo0]); await pg.waitForTimeout(250);
  const ohneH = await windH();
  check("0.9.16: Offenes Windfeld behält seine Höhe, wenn der Randhinweis verschwindet", mitH[0] === false && ohneH[0] === true && mitH[1] === ohneH[1] && mitH[2] === "true", JSON.stringify([mitH, ohneH]));

  // Anleitung und Sperre gelten in allen drei Kartenmodi, danach ist alles wie vorher
  await stelle(390, 780);
  const vorher = await pg.evaluate(() => window.__leiste());
  const modi = [];
  for (const id of ["btn-draw", "btn-point", "btn-addwater"]) {
    await pg.click(`#${id}`); await pg.waitForTimeout(80);
    const an = await pg.evaluate(() => ({ text: document.querySelector("#map-modus").innerText, rand: document.querySelector("#map-offview").offsetHeight, knoepfe: window.__leiste(), sperre: document.querySelector("#btn-tools-toggle").disabled }));
    if (id === "btn-draw") { await pg.click("#btn-finish"); an.zuWenig = await pg.evaluate(() => document.querySelector("#map-modus").innerText); }
    await pg.click(`#${id}`); await pg.waitForTimeout(80);
    an.danach = await pg.evaluate(() => [document.querySelector("#map-modus").hidden, document.querySelector("#btn-tools-toggle").disabled, window.__leiste().join()]);
    modi.push([id, an]);
  }
  check("0.9.16: Zeichnen, Zündpunkt und Entnahmestelle: Anleitung mit Abbruchweg, Leiste gesperrt, nach dem Abbrechen alles wie vorher",
    modi.every(([id, a]) => /Abbrechen: blauer Knopf/.test(a.text) && a.rand === 0 && a.sperre && a.knoepfe[0] === id && a.danach[0] && !a.danach[1] && a.danach[2] === vorher.join())
    && /^Mindestens 3 Punkte/.test(modi[0][1].zuWenig) && modi[1][1].knoepfe.length === 1, JSON.stringify(modi.map(([id, a]) => [id, a.text.slice(0, 40), a.knoepfe.length, a.danach])));

  // iPhone SE und Anzeigezoom: Nicht alles hat Platz. Die Werkzeugknöpfe liegen dann vor dem Windfeld, eingeklappt ist auch das frei.
  await stelle(320, 568);
  const eng = await pg.evaluate(() => window.__verdeckt("leiste"));
  await pg.evaluate(() => window.__wb.tools.setOpen(false)); await pg.waitForTimeout(150);
  const engZu = await pg.evaluate(() => window.__verdeckt().filter((v) => /wb-wind|tools-toggle|sx-input|offview/.test(v)));
  await pg.evaluate(() => window.__wb.tools.setOpen(true));
  check("0.9.16: 320 × 568 px: Werkzeugknöpfe sind frei, mit eingeklappter Leiste auch das Windfeld", !eng.length && !engZu.length, JSON.stringify([eng, engZu]));

  // SICHERHEITSRELEVANT: Wind von Hand gedreht, die Neuberechnung läuft. „manuell überschrieben“ und „Abbrechen“ sind immer ganz frei, auch
  // wo nicht alles Platz hat, und das Feld behält seine Höhe. Mit der Fortschrittszeile IM Feld wuchs es unter die Werkzeugknöpfe.
  const dreh = [], KNAPP = ["320x568", "568x320"];
  for (const [w, h] of [[1280, 720], [1024, 768], [390, 780], [360, 640], [320, 568], [667, 375], [740, 360], [932, 430], [568, 320]]) {
    await stelle(w, h);
    dreh.push([`${w}x${h}`, await pg.evaluate(async () => {
      const W = window.Windrose, S = window.__wb.state, hoch = () => document.querySelector(".wb-wind").offsetHeight, warte = () => new Promise((r) => setTimeout(r, 200));
      const frei = (id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); let n = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = document.elementFromPoint(r.left + 2 + ((r.width - 4) * i) / 4, r.top + 2 + ((r.height - 4) * j) / 2); if (x && e.contains(x)) n++; } return n; };
      const h0 = hoch(); window.__wb.setWindOverride(W.setDirection(W.emptyOverride(), 200)); await warte(); const h1 = hoch();
      S.windCtl.progress.show(9, 24); await warte();
      const r = { marke: frei("wb-wind-flag"), an: document.getElementById("wb-wind-flag").dataset.on, abbruch: frei("wb-wind-abort"), text: document.querySelector("#wb-wind-progress .ptext").innerText, hoehen: [h0, h1, hoch()], verdeckt: window.__verdeckt().filter((v) => !/scale-line/.test(v)) }; // Der Maßstab ist nur Anzeige
      S.windCtl.progress.hide(); window.__wb.setWindOverride(null); return r;
    })]);
  }
  check("0.9.16: Wind gedreht, Neuberechnung läuft: „manuell überschrieben“ und „Abbrechen“ sind ganz frei, das Windfeld behält seine Höhe",
    dreh.every(([n, r]) => r.an === "1" && r.marke === 15 && r.abbruch === 15 && r.text === "Lauf 9/24" && Math.max(...r.hoehen) - r.hoehen[0] <= 2 && (KNAPP.includes(n) || !r.verdeckt.length)),
    dreh.map(([n, r]) => `${n}: Marke ${r.marke}/15, Abbrechen ${r.abbruch}/15, ${r.hoehen.join("→")} px${r.verdeckt.length ? ", " + r.verdeckt.join(" ") : ""}`).join("; "));
  await stelle(390, 780);
  await pg.evaluate(() => window.__wb.setWindOverride(window.Windrose.setDirection(window.Windrose.emptyOverride(), 200)));
  const auf = []; for (let k = 0; k < 2; k++) { await pg.click("#wb-wind-flag"); auf.push(await pg.evaluate(() => document.querySelector("#wb-wind-toggle").getAttribute("aria-expanded"))); }
  await pg.evaluate(() => window.__wb.setWindOverride(null));
  check("0.9.16: Tippen auf „manuell überschrieben“ klappt das Windfeld auf und wieder zu", auf.join() === "true,false", auf.join());

  // Der Randhinweis gehört in den Ausdruck (0.9.12), Knöpfe und Anleitung nicht. Er steht jetzt in der Leiste, die sonst nicht gedruckt wird.
  await stelle(1280, 720);
  await pg.click("#btn-draw");
  await pg.emulateMedia({ media: "print" }); await pg.waitForTimeout(200);
  const druck = await pg.evaluate(() => { const s = (q) => [...document.querySelectorAll(q)].filter((e) => e.offsetWidth && getComputedStyle(e).visibility !== "hidden").length; return { hinweis: s("#map-offview"), text: document.querySelector("#map-offview").innerText.trim(), sonst: s(".maptools button, #sx-input, #map-modus, #btn-offview-fit"), lage: getComputedStyle(document.querySelector("#map-offview")).position }; });
  await pg.emulateMedia({ media: null }); await pg.click("#btn-draw");
  check("0.9.16: Ausdruck: Der Randhinweis steht weiter unter der Karte, Knöpfe und Anleitung nicht", druck.hinweis === 1 && druck.sonst === 0 && druck.lage === "static" && /^Die Lage setzt sich außerhalb des Kartenausschnitts fort\.$/.test(druck.text), JSON.stringify(druck));
  await pg.context().close();
} catch (e) {
  check("Testablauf 0.9.16 Bedienelemente der Karte", false, e.message);
}

// Die CSP-Meldungen stammen aus der GEWOLLTEN Gegenprobe in Abschnitt 0.9.3 (C): ein nicht
// erlaubter Host muss blockiert werden, und genau das meldet der Browser in der Konsole.
const explainable = consoleErrors.filter((t) => /ERR_BLOCKED_BY_CLIENT|Failed to load resource|net::ERR|Content Security Policy|Refused to connect/.test(t));
const other = consoleErrors.filter((t) => !explainable.includes(t));
check("Keine Konsolenfehler außer blockierten externen Abrufen", other.length === 0, other.slice(0, 3).join(" | "));
console.log(`Blockierte externe Hosts im Test: ${[...blocked].join(", ") || "keine"}`);
console.log(`Erklärbare Netzwerkfehler in der Konsole: ${explainable.length}`);
await browser.close();
server.close();
if (UPDATE_DOCS) {
  try { process.stdout.write(execFileSync("node", [path.join(root, "tools", "quantize-docs-png.mjs")], { encoding: "utf8" })); }
  catch (e) { check("UPDATE_DOCS: Screenshots in docs/ auf 256 Farben quantisiert", false, `tools/quantize-docs-png.mjs fehlgeschlagen (Python 3 mit Pillow nötig): ${e.message.slice(0, 120)}`); }
}
// 0.9.4 (E): Der Lauf darf keine versionierte Datei verändern und keine neue Datei im Arbeitsbaum
// hinterlassen (Ausnahme: docs/*.png bei UPDATE_DOCS=1).
{
  const NACHHER = versioniert();
  if (!VORHER || !NACHHER) console.log("Hinweis: kein git-Arbeitsbaum, Prüfung „keine versionierte Datei verändert“ entfällt.");
  else {
    const erlaubt = (f) => UPDATE_DOCS && /^docs\/[^/]+\.png$/.test(f);
    const geaendert = [...NACHHER.m].filter(([f, v]) => VORHER.m.get(f) !== v && !erlaubt(f)).map(([f]) => f);
    const neu = [...NACHHER.neu].filter((f) => !VORHER.neu.has(f) && !erlaubt(f));
    check("0.9.4 (E): der e2e-Lauf verändert keine versionierte Datei und legt keine neue im Arbeitsbaum an",
      geaendert.length === 0 && neu.length === 0, [...geaendert, ...neu.map((f) => "neu: " + f)].slice(0, 8).join(", "));
  }
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} bestanden`);
process.exit(failed.length ? 1 : 0);
