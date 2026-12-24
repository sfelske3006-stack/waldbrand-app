/*
 * Tests für das Modul "Safe Areas und Fluchtwege".
 * Start:  node --test tests/safearea.test.mjs
 * (Im Repository später: node --test tests/model.test.mjs tests/search.test.mjs tests/safearea.test.mjs)
 *
 * Die Tests prüfen Plausibilität und Verhalten, NICHT die fachliche Richtigkeit der Zahlen:
 * die Parameter sind Annahmen (siehe ASSUMPTIONS.md).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// Kern der App: im Repository "../js/", in diesem Arbeitsordner die Kopien unter "../repo-js/"
const APP = fs.existsSync(path.join(here, "../repo-js/params.js")) ? "../repo-js/" : "../js/";
const P = require(APP + "params.js");
const Grid = (globalThis.Grid = require(APP + "grid.js"));
globalThis.TerrainWind = require(APP + "terrain.js");
const FireModel = (globalThis.FireModel = require(APP + "model.js"));
globalThis.Contour = require(APP + "contour.js");
const Osm = require(APP + "osm.js");
const SA = require("../js/safearea.js");
const Demo = require("./safearea-scenario.cjs");

const CL = Object.keys(P.fuelClasses);
const WX = (windKmh = 20) => [{ t: 0, windKmh, windDirDeg: 225, tempC: 30, rh: 28, rain24: 0, rain72: 0 }];

/** Kleines Testraster mit einer rechteckigen Freifläche in einem Brennstoff. */
function makeTestGrid(opt = {}) {
  const halfSizeM = opt.halfSizeM ?? 500, cellM = opt.cellM ?? 25;
  const g = Grid.makeGrid(50.8, 7.3, halfSizeM, cellM, CL);
  g.fuel.fill(CL.indexOf(opt.background ?? "gebuesch"));
  if (opt.slopeTan) {
    const elev = new Float32Array(g.nx * g.ny);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const y = g.y0 + (j + 0.5) * cellM;
      elev[j * g.nx + i] = 200 + opt.slopeTan * y; // steigt nach Norden
    }
    g.elev = elev; g.elevMissing = 0; Grid.terrain(g);
  }
  return g;
}
/** Setzt ein Rechteck (in Metern um den Mittelpunkt) auf eine Brennstoffklasse. */
function fillRect(g, cls, x0, y0, x1, y1) {
  const v = CL.indexOf(cls);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) g.fuel[j * g.nx + i] = v;
  }
}
/** Ergebnisobjekt wie runEnsemble, aber ohne Rechnung: Front erreicht nichts (Infinity). */
function emptyResult(g, fill = Infinity) {
  const n = g.nx * g.ny;
  return {
    horizons: P.horizonsH, runs: 1,
    tPossible: new Float32Array(n).fill(fill),
    tLikely: new Float32Array(n).fill(fill),
    earliest: new Float32Array(n).fill(fill),
    counts: P.horizonsH.map(() => new Uint16Array(n)),
  };
}

// --------------------------------------------------------------------- Flammenlänge
test("Flammenlänge: aus Rothermel ableitbar, plausibel und monoton im Wind", () => {
  let prev = -1;
  for (const w of [0, 10, 20, 30, 40]) {
    const f = SA.flameForClass("gruenland", WX(w), P);
    assert.ok(f && f.flameM > 0, `Wind ${w}: keine Flammenlänge`);
    assert.ok(f.flameM > prev, `Wind ${w}: nicht monoton (${f.flameM} <= ${prev})`);
    prev = f.flameM;
  }
  // Größenordnung: Grasfeuer bei 20 km/h deutlich unter 5 m, über 0,3 m
  const g20 = SA.flameForClass("gruenland", WX(20), P).flameM;
  assert.ok(g20 > 0.3 && g20 < 5, `Grünland 20 km/h: ${g20} m`);
  // Laubstreu im Wald (WAF 0,2) brennt deutlich niedriger als offenes Gras
  assert.ok(SA.flameForClass("laubwald", WX(20), P).flameM < g20);
});

test("Flammenlänge: Byram-Beziehung wird exakt angewandt (L = 0,0775 * I^0,46)", () => {
  const f = SA.flameForClass("gruenland", WX(25), P);
  const soll = 0.0775 * Math.pow(f.intensityKwM, 0.46);
  assert.ok(Math.abs(f.flameM - soll) < 1e-9, `${f.flameM} vs ${soll}`);
});

test("sigma aus rothermel().B ist die exakte Umkehrung (kein zweiter Brennstoffcode nötig)", () => {
  const M = { d1: 0.08, d10: 0.09, d100: 0.1, lh: 0.9, lw: 1.2 };
  for (const m of Object.keys(P.fuelModels)) {
    const r = FireModel.rothermel(P.fuelModels[m], M, 300, 0, P.tonPerAcreToLbFt2);
    const sigma = SA.sigmaFromRothermel(r);
    assert.ok(Math.abs(0.02526 * Math.pow(sigma, 0.54) - r.B) < 1e-9, `FM${m}`);
  }
});

// --------------------------------------------------------------------- Mindestgröße
test("Mindestgröße: Soll-Radius wächst linear mit der Flammenlänge (Faktor 6, Festlegung Auftraggeber 29.11.2026)", () => {
  const a = SA.requiredRadius(4, 0, 0, { persons: 0, vehicles: 0 }, P);
  const b = SA.requiredRadius(8, 0, 0, { persons: 0, vehicles: 0 }, P);
  assert.equal(a.ssdM, 24);
  assert.equal(b.ssdM, 48);
  assert.equal(b.ssdM / a.ssdM, 2);
});

test("Sicherheitsabstand: Faktor 6 ist ein bewusst gesetzter Wert an genau EINER Stelle", () => {
  // Festlegung des Auftraggebers (Feuerwehr Neunkirchen-Seelscheid) vom 29.11.2026, gestützt auf
  // Page & Butler (2017); die frühere Vierfach-Regel (Butler & Cohen 1998) gilt dort als zu klein.
  // Dieser Test bricht, wenn jemand den Faktor unbemerkt ändert ODER ihn an einer zweiten Stelle
  // einführt (dann laufen js/params.js und js/safearea.js auseinander).
  assert.equal(P.safearea.ssdFlameFactor, 6, "PARAMS.safearea.ssdFlameFactor muss 6 sein (Festlegung 29.11.2026)");
  assert.equal(SA.DEFAULTS.ssdFlameFactor, 6, "SafeArea.DEFAULTS muss denselben Wert liefern");
  assert.equal(SA.requiredRadius(3, 0, 0, { persons: 0, vehicles: 0 }, P).ssdM, 18, "3 m Flammenlänge -> 18 m Soll-Radius");

  // Einzige maßgebliche Stelle: der Zahlenwert steht nur in js/params.js, nicht in js/safearea.js.
  const pSrc = fs.readFileSync(path.join(here, "../js/params.js"), "utf8");
  const saSrc = fs.readFileSync(path.join(here, "../js/safearea.js"), "utf8");
  const zuweisungen = (t) => (t.match(/ssdFlameFactor\s*:\s*-?\d+(\.\d+)?/g) || []);
  assert.deepEqual(zuweisungen(pSrc), ["ssdFlameFactor: 6"], "in js/params.js genau eine Zuweisung mit dem Wert 6");
  assert.deepEqual(zuweisungen(saSrc), [], "js/safearea.js darf den Faktor nicht als Zahl enthalten");

  // Wird der Faktor erhöht, muss der Soll-Radius mitwachsen (keine versteckte Deckelung).
  const P6 = P, P8 = { ...P, safearea: { ...P.safearea, ssdFlameFactor: 8 } };
  const r6 = SA.requiredRadius(3, 0.2, 20, { persons: 9, vehicles: 1 }, P6);
  const r8 = SA.requiredRadius(3, 0.2, 20, { persons: 9, vehicles: 1 }, P8);
  assert.ok(Math.abs(r8.ssdM / r6.ssdM - 8 / 6) < 1e-9, `${r8.ssdM} / ${r6.ssdM}`);

  // Abgeleitete Größen, die NICHT mitwandern dürfen (eigene Quellen bzw. andere Bezugsgröße):
  assert.equal(P.safearea.minSsdM, 10, "Mindestradius 10 m bleibt (Butler & Cohen 1998: > 20 m Breite)");
  assert.equal(P.safearea.deltaMax, 10, "Δ-Obergrenze bleibt (NWCG 1–10)");
  assert.equal(P.safearea.bufferMin, 15, "Sicherheitspuffer der Fluchtzeit bleibt");
  assert.equal(P.safearea.warnReserveMin, 10, "Schwelle „knapp“ bleibt");
  assert.equal(P.safearea.minAreaCells, 4, "Vorfilter der Kandidatensuche bleibt (sonst verschwinden Flächen)");
  assert.equal(P.safearea.conditionalFactor, 0.7, "„bedingt“ ist relativ zum Soll-Radius und wandert dadurch mit");
});

test("Mindestgröße: nie unter dem Mindestabstand (Butler & Cohen 1998: > 20 m breit)", () => {
  const r = SA.requiredRadius(0.2, 0, 0, { persons: 0, vehicles: 0 }, P);
  assert.equal(r.ssdM, SA.DEFAULTS.minSsdM);
  assert.ok(r.limitedByMin);
});

test("Mindestgröße: Zuschlag für Personal und Fahrzeuge wirkt", () => {
  const ohne = SA.requiredRadius(3, 0, 0, { persons: 0, vehicles: 0 }, P).radiusM;
  const mit = SA.requiredRadius(3, 0, 0, { persons: 20, vehicles: 2 }, P).radiusM;
  assert.ok(mit > ohne);
  assert.ok(Math.abs(mit - ohne - (SA.DEFAULTS.addPer20PersonsM + 2 * SA.DEFAULTS.addPerVehicleM)) < 1e-9);
});

// --------------------------------------------------------------------- Hang- und Windzuschlag
test("Hangzuschlag: bergauf größerer Soll-Radius, bergab kein Abschlag", () => {
  const eben = SA.requiredRadius(2, 0, 0, {}, P).ssdM;
  const bergauf = SA.requiredRadius(2, 0.3, 0, {}, P).ssdM;
  const bergab = SA.requiredRadius(2, -0.3, 0, {}, P).ssdM;
  assert.ok(bergauf > eben, `${bergauf} <= ${eben}`);
  assert.equal(bergab, eben, "bergab darf nicht kleiner werden als eben");
});

test("Windzuschlag: mehr Wind -> größerer Soll-Radius, Δ gedeckelt bei 10", () => {
  const a = SA.deltaFactor(0, 0).delta, b = SA.deltaFactor(0, 30).delta, c = SA.deltaFactor(1.0, 200).delta;
  assert.equal(a, 1);
  assert.ok(b > a);
  assert.equal(c, SA.DEFAULTS.deltaMax);
});

test("Hang/Wind: Stützstellen der Annahme werden reproduziert (20 % Hang + 10 mph -> Δ = 4)", () => {
  const d = SA.deltaFactor(0.2, 16.09344);
  assert.ok(Math.abs(d.delta - 4) < 1e-6, `Δ = ${d.delta}`);
  // über 40 % Hang: laut USFS-Zusammenfassung 6- bis 10-fach
  const steil = SA.deltaFactor(0.4, 16.09344).delta;
  assert.ok(steil >= 6 && steil <= 10, `Δ(40 %) = ${steil}`);
});

// --------------------------------------------------------------------- Flächenbewertung
test("Zu kleine Fläche wird abgelehnt, ausreichend große angenommen", () => {
  // Gebüsch ringsum, darin ein kleiner und ein großer Parkplatz (Zusatzfläche ohne Brandlast)
  const g = makeTestGrid({ background: "gruenland" });
  const extra = new Uint8Array(g.nx * g.ny);
  const mark = (x0, y0, x1, y1) => {
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) extra[j * g.nx + i] = 2; // 2 = Parkplatz
    }
  };
  mark(-400, -400, -340, -340);  // 2 x 2 Zellen = 50 x 50 m -> freier Radius ca. 12 m
  mark(100, 100, 400, 400);      // 12 x 12 Zellen = 300 x 300 m -> freier Radius ca. 138 m
  const res = SA.findAreas({ grid: g, result: emptyResult(g), osm: { drivable: null }, ignition: [], weatherHours: WX(40), P, extra });
  const klein = res.areas.find((a) => a.areaHa < 1);
  const gross = res.areas.find((a) => a.areaHa > 5);
  assert.ok(klein && gross, `gefunden: ${res.areas.map((a) => a.areaHa.toFixed(2)).join(", ")}`);
  assert.equal(klein.status, "ungeeignet");
  assert.ok(klein.inscribedRM < klein.requiredRM);
  assert.match(klein.reason, /[Zz]u klein/);
  assert.equal(gross.status, "geeignet");
  assert.ok(gross.inscribedRM >= gross.requiredRM);
});

test("Fläche mit eigener Brandlast (Acker/Wiese) wird höchstens „bedingt geeignet“", () => {
  const g = makeTestGrid();
  fillRect(g, "acker", 0, 0, 480, 480);
  const res = SA.findAreas({ grid: g, result: emptyResult(g), osm: { drivable: null }, ignition: [], weatherHours: WX(20), P });
  const acker = res.areas.find((a) => a.type === "acker");
  assert.ok(acker, "Ackerfläche nicht gefunden");
  assert.ok(acker.inscribedRM > acker.requiredRM, "Testfläche sollte groß genug sein");
  assert.equal(acker.status, "bedingt");
  assert.match(acker.reason, /abgeerntet/);
});

test("Randbrennstoff bestimmt den Soll-Radius (Wald am Rand -> andere Flammenlänge als Gras)", () => {
  const mk = (rand) => {
    const g = makeTestGrid({ background: rand });
    const extra = new Uint8Array(g.nx * g.ny);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell;
      if (Math.abs(x) < 200 && Math.abs(y) < 200) extra[j * g.nx + i] = 1; // Steinbruch
    }
    return SA.findAreas({ grid: g, result: emptyResult(g), osm: { drivable: null }, ignition: [], weatherHours: WX(25), P, extra })
      .areas.find((a) => a.type === "steinbruch");
  };
  const gras = mk("gruenland"), wald = mk("laubwald");
  assert.ok(gras && wald);
  assert.ok(gras.flameM > wald.flameM, `${gras.flameM} <= ${wald.flameM}`);
  assert.ok(gras.requiredRM > wald.requiredRM);
  assert.equal(gras.edgeClass, "gruenland");
  assert.equal(wald.edgeClass, "laubwald");
});

// --------------------------------------------------------------------- Fluchtwege
test("Fluchtzeit: bergauf länger als bergab (gleiche Entfernung)", () => {
  // Fläche in der Mitte, Gelände steigt nach Norden: Standort südlich flieht bergauf,
  // Standort nördlich flieht bergab.
  const g = makeTestGrid({ halfSizeM: 800, slopeTan: 0.25 });
  const extra = new Uint8Array(g.nx * g.ny);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell;
    if (Math.abs(x) < 150 && Math.abs(y) < 150) extra[j * g.nx + i] = 1; // Steinbruch als Ziel
  }
  const base = { grid: g, result: emptyResult(g), osm: { drivable: null }, ignition: [], weatherHours: WX(10), P, extra };
  const found = SA.findAreas(base);
  const south = g.proj.toLatLng(0, -600), north = g.proj.toLatLng(0, 600);
  const er = SA.escapeRoutes({
    grid: g, osm: null, areas: found.areas, P,
    positions: [{ id: "sued", lat: south[0], lon: south[1] }, { id: "nord", lat: north[0], lon: north[1] }],
  });
  const bergauf = er.routes.find((r) => r.positionId === "sued").fuss;
  const bergab = er.routes.find((r) => r.positionId === "nord").fuss;
  assert.ok(bergauf && bergab, "keine Fußwege gefunden");
  assert.ok(Math.abs(bergauf.lengthM - bergab.lengthM) < 60, `Strecken zu unterschiedlich: ${bergauf.lengthM} / ${bergab.lengthM}`);
  assert.ok(bergauf.timeMin > bergab.timeMin, `bergauf ${bergauf.timeMin} min, bergab ${bergab.timeMin} min`);
  assert.ok(bergauf.ascentM > 50 && bergab.ascentM < 5, `Anstieg ${bergauf.ascentM} / ${bergab.ascentM}`);
});

test("Tobler-Funktion: 5 km/h eben, Maximum bei leichtem Gefälle, langsamer bergauf", () => {
  assert.ok(Math.abs(SA.toblerKmh(0) - 5.0) < 0.05, SA.toblerKmh(0));
  assert.ok(SA.toblerKmh(-0.05) > SA.toblerKmh(0));
  assert.ok(SA.toblerKmh(0.3) < SA.toblerKmh(0));
});

test("Fluchtweg: Fahrzeug nutzt Straße und ist schneller als zu Fuß", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4 });
  const res = SA.plan({ ...sc, P });
  const mitBeiden = res.routes.filter((r) => r.fahrzeug && r.fuss && !r.fahrzeug.atArea && r.fahrzeug.lengthM > 300);
  assert.ok(mitBeiden.length > 0, "kein Standort mit Fahrzeug- und Fußweg");
  for (const r of mitBeiden) {
    assert.ok(r.fahrzeug.timeMin < r.fuss.timeMin + 1e-9 || r.fahrzeug.lengthM > r.fuss.lengthM * 2,
      `${r.positionId}: Fahrzeug ${r.fahrzeug.timeMin} min / ${r.fahrzeug.lengthM} m, Fuß ${r.fuss.timeMin} min / ${r.fuss.lengthM} m`);
  }
});

// --------------------------------------------------------------------- Warnung
test("Warnung: zu knappe Zeit wird als kritisch gemeldet, ausreichende als ok", () => {
  const g = makeTestGrid({ halfSizeM: 800 });
  const extra = new Uint8Array(g.nx * g.ny);
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const x = g.x0 + (i + 0.5) * g.cell, y = g.y0 + (j + 0.5) * g.cell;
    if (Math.abs(x) < 150 && Math.abs(y) < 150) extra[j * g.nx + i] = 1;
  }
  const mk = (frontMin) => {
    const result = emptyResult(g, frontMin);
    const found = SA.findAreas({ grid: g, result, osm: { drivable: null }, ignition: [], weatherHours: WX(10), P, extra });
    const [la, lo] = g.proj.toLatLng(0, -600);
    const er = SA.escapeRoutes({ grid: g, osm: { drivable: new Uint8Array(g.nx * g.ny).fill(2) }, areas: found.areas, P, positions: [{ id: "x", lat: la, lon: lo, label: "Testfahrzeug" }] }); // überall befahrbar, sonst gilt die Fußweg-Regel (0.9.14)
    return SA.checkRoutes({ grid: g, result, routes: er.routes, P })[0];
  };
  const eng = mk(5), weit = mk(600);
  assert.equal(eng.status, "kritisch");
  assert.match(eng.text, /WARNUNG/);
  assert.ok(eng.reserveMin < 0);
  assert.equal(weit.status, "ok");
  assert.ok(weit.reserveMin > 0);
  // Grenzfall „knapp“: Reserve zwischen 0 und warnReserveMin
  const grenz = mk(Math.ceil(eng.escapeMin + SA.DEFAULTS.bufferMin + 3));
  assert.equal(grenz.status, "knapp");
});

test("Warnung: Fluchtzeit + Puffer wird korrekt gegen die „möglich“-Front gerechnet", () => {
  const g = makeTestGrid({ halfSizeM: 400 });
  const result = emptyResult(g, 40);
  const [la, lo] = g.proj.toLatLng(0, 0);
  const routes = [{ positionId: "v", lat: la, lon: lo, label: "V", fahrzeug: { mode: "fahrzeug", timeMin: 12, areaId: "a", atArea: false }, fuss: null }];
  const w = SA.checkRoutes({ grid: g, result, routes, P })[0];
  assert.equal(w.frontMin, 40);
  assert.equal(w.escapeMin, 12);
  assert.equal(w.bufferMin, SA.DEFAULTS.bufferMin);
  assert.equal(w.reserveMin, 40 - 12 - SA.DEFAULTS.bufferMin);
});

test("Warnung: ohne jeden Fluchtweg kritisch, nicht stillschweigend ok", () => {
  const g = makeTestGrid({ halfSizeM: 300 });
  const result = emptyResult(g, 30);
  const [la, lo] = g.proj.toLatLng(0, 0);
  const w = SA.checkRoutes({ grid: g, result, routes: [{ positionId: "v", lat: la, lon: lo, label: "V", fahrzeug: null, fuss: null }], P })[0];
  assert.equal(w.status, "kritisch");
  assert.match(w.text, /Kein Fluchtweg/);
  assert.match(w.text, /LACES/);
});

// --------------------------------------------------------------------- Ohne OSM-Daten
test("Ohne OSM-Daten: deutlicher Hinweis, keine erfundenen Flächen", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, osm: false, extra: false });
  assert.equal(sc.osm, null);
  const res = SA.plan({ ...sc, P });
  assert.ok(res.notes.some((n) => /Keine OSM-Daten/.test(n) && /KEINE Flächen erfunden/.test(n)), res.notes.join(" | "));
  // Es dürfen nur Flächen auftauchen, die aus den Eingaben der Einsatzleitung folgen
  for (const a of res.areas) {
    assert.equal(a.type, "abgebrannt", `unerwarteter Flächentyp ohne OSM: ${a.type}`);
    assert.match(a.source, /Brandfläche der Einsatzleitung/);
  }
  assert.ok(res.notes.some((n) => /Befahrbarkeit|OSM/.test(n)));
});

test("Ohne OSM und ohne Brandfläche: gar keine Fläche, aber ein Hinweis", () => {
  const g = makeTestGrid();
  const res = SA.findAreas({ grid: g, result: emptyResult(g), osm: null, ignition: [], weatherHours: WX(20), P });
  assert.equal(res.areas.length, 0);
  assert.ok(res.notes.some((n) => /Keine OSM-Daten/.test(n)));
  assert.ok(res.notes.some((n) => /Keine Rückzugsfläche aus den vorhandenen Daten ableitbar/.test(n)));
});

test("Ohne Geländemodell: Hangzuschlag entfällt und wird gemeldet", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, dem: false });
  const res = SA.plan({ ...sc, P });
  assert.ok(res.notes.some((n) => /Kein Geländemodell/.test(n)), res.notes.join(" | "));
  for (const a of res.areas) assert.equal(a.deltaSlope, 1);
});

// --------------------------------------------------------------------- Determinismus und Laufzeit
test("Determinismus: zwei Läufe liefern identische Ergebnisse", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 6 });
  const strip = (r) => JSON.stringify(SA.forProtocol(r));
  const a = SA.plan({ ...sc, P });
  const b = SA.plan({ ...sc, P });
  assert.equal(strip(a), strip(b));
  // auch die Zellmengen und Wegpunkte müssen gleich sein
  assert.deepEqual([...a.areas[0].cells], [...b.areas[0].cells]);
  const ra = a.routes.find((r) => r.fahrzeug), rb = b.routes.find((r) => r.fahrzeug);
  assert.deepEqual(ra.fahrzeug.latlngs, rb.fahrzeug.latlngs);
});

test("Determinismus: dasselbe Szenario zweimal gebaut gibt dieselbe Planung", async () => {
  const mk = async () => {
    const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 6 });
    return JSON.stringify(SA.forProtocol(SA.plan({ ...sc, P })));
  };
  assert.equal(await mk(), await mk());
});

test("Verwerfen: verworfene Fläche bleibt sichtbar, wird aber kein Fluchtziel mehr", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4 });
  const base = SA.plan({ ...sc, P });
  const ziel = base.routes.map((r) => (r.fahrzeug || r.fuss || {}).areaId).find(Boolean);
  assert.ok(ziel, "kein Fluchtziel im Grundlauf");
  const nach = SA.plan({ ...sc, P, state: { dismissed: [ziel] } });
  assert.ok(nach.areas.some((a) => a.id === ziel && a.dismissed), "verworfene Fläche fehlt in der Liste");
  assert.ok(!nach.routes.some((r) => (r.fahrzeug || r.fuss || {}).areaId === ziel), "verworfene Fläche wird noch angesteuert");
});

test("Laufzeit: Planung auf dem vollen Rechengebiet (400 x 400 Zellen) unter 3 s", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, halfSizeM: P.grid.halfSizeM, cellM: P.grid.cellM });
  assert.equal(sc.grid.nx, 400);
  const t0 = Date.now();
  const res = SA.plan({ ...sc, P });
  const ms = Date.now() - t0;
  assert.ok(ms < 3000, `Planung dauerte ${ms} ms`);
  assert.ok(res.durationMs <= ms + 5);
  console.log(`    Laufzeit SafeArea.plan auf ${sc.grid.nx}x${sc.grid.ny} Zellen: ${ms} ms, ${res.areas.length} Flächen, ${res.routes.length} Fluchtwege`);
});

// --------------------------------------------------------------------- Protokoll / Export
test("Protokolldarstellung enthält Zahlen, Begründungen und Quellen", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4 });
  const p = SA.forProtocol(SA.plan({ ...sc, P }));
  assert.ok(p.flaechen.length > 0 && p.fluchtwege.length > 0 && p.warnungen.length > 0);
  const f = p.flaechen[0];
  for (const k of ["id", "typ", "status", "flaeche_ha", "freier_radius_m", "erforderlicher_radius_m", "flammenlaenge_m", "begruendung", "quelle"]) {
    assert.ok(k in f, `Feld ${k} fehlt`);
  }
  assert.ok(p.quellen.some((q) => /Butler/.test(q)) && p.quellen.some((q) => /Byram/.test(q)));
  assert.ok(JSON.stringify(p).length > 500);
});

test("Alle Flächen tragen eine Begründung in einem Satz und eine Quellenangabe", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4 });
  for (const a of SA.plan({ ...sc, P }).areas) {
    assert.ok(a.reason && a.reason.length > 20, `${a.id}: keine Begründung`);
    assert.ok(/geeignet|bedingt|ungeeignet/.test(a.status));
    assert.ok(a.source && /OSM|Brandfläche/.test(a.source));
  }
});

// ---------------------------------------------------------------- 0.9.2 Punkt B: Warnung am Fahrzeugmarker
const SAUI = require("../js/safearea-ui.js");

test("0.9.2 B: Rückzugsstatus am Marker – Symbol und Klasse je Status, nicht allein über Farbe", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, osm: false });
  const res = SA.plan({ ...sc, P });
  const krit = res.warnings.find((w) => w.status === "kritisch");
  assert.ok(krit, "Testlage ohne OSM muss mindestens einen kritischen Standort haben");
  const m = SAUI.markerStatus(res, krit.positionId);
  assert.equal(m.status, "kritisch");
  assert.equal(m.cls, "sa-krit");
  assert.equal(m.sym, "▲");
  // Unterscheidbar von „knapp“ über Form, nicht nur Farbe
  assert.notEqual(SAUI.MARK.kritisch.sym, SAUI.MARK.knapp.sym);
  assert.notEqual(SAUI.MARK.kritisch.cls, SAUI.MARK.knapp.cls);
  // Unauffällige Standorte bekommen kein Symbol
  const ok = res.warnings.find((w) => w.status === "ok");
  if (ok) assert.equal(SAUI.markerStatus(res, ok.positionId), null);
  assert.equal(SAUI.markerStatus(res, "gibt-es-nicht"), null);
  assert.equal(SAUI.markerStatus(null, krit.positionId), null);
});

test("0.9.2 B: Tooltip am Marker enthält den Rechenweg (Flammenlänge/Soll-Radius oder Begründung, Laufzeit, Front, Reserve)", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, osm: false });
  const res = SA.plan({ ...sc, P });
  const krit = res.warnings.find((w) => w.status === "kritisch");
  const t = SAUI.markerStatus(res, krit.positionId).lines.join(" | ");
  assert.match(t, /Rückzug/);
  assert.match(t, /Rechenweg/);
  assert.match(t, /Flammenlänge|ohne Bezugsfläche/);
  assert.match(t, /möglich.-Front/);
  assert.match(t, /Reserve/);
  assert.match(t, /Puffer/);
});

test("0.9.2 B: ohne OSM-Daten nennt die Warnung den Grund (Datenproblem), mit OSM-Daten nicht", async () => {
  const ohne = SA.plan({ ...(await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, osm: false })), P });
  const wOhne = ohne.warnings.find((w) => w.status === "kritisch" || w.status === "knapp");
  assert.ok(wOhne);
  const mOhne = SAUI.markerStatus(ohne, wOhne.positionId);
  assert.equal(mOhne.noOsm, true);
  assert.match(mOhne.lines.join(" "), /keine OSM-Daten geladen/);
  assert.match(SAUI.NO_OSM_TEXT, /DATENPROBLEM/);

  const mit = SA.plan({ ...(await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 4, osm: true, extra: true })), P });
  const wMit = mit.warnings.find((w) => w.status === "kritisch" || w.status === "knapp");
  if (wMit) {
    const mMit = SAUI.markerStatus(mit, wMit.positionId);
    assert.equal(mMit.noOsm, false);
    assert.doesNotMatch(mMit.lines.join(" "), /keine OSM-Daten geladen/);
  }
});

test("0.9.2 B: kein Warnschild mehr im Modul, Bedingung der Warnung unverändert", async () => {
  const src = fs.readFileSync(path.join(here, "../js/safearea-ui.js"), "utf8");
  assert.doesNotMatch(src, /class="sa-warnbadge/);
  assert.doesNotMatch(fs.readFileSync(path.join(here, "../css/safearea.css"), "utf8"), /\.sa-warnbadge\s*[,{]/);
  assert.doesNotMatch(fs.readFileSync(path.join(here, "../js/app.js"), "utf8"), /sa-warnbadge/);
  // Sicherheitsprüfung: checkRoutes entscheidet weiter allein über Reserve gegen die Front
  const g = makeTestGrid({ halfSizeM: 400 });
  const result = emptyResult(g, 40);
  const [la, lo] = g.proj.toLatLng(0, 0);
  const er = SA.escapeRoutes({ grid: g, osm: null, areas: [], P, positions: [{ id: "x", lat: la, lon: lo }] });
  const w = SA.checkRoutes({ grid: g, result, routes: er.routes, P })[0];
  assert.equal(w.status, "kritisch");
});

// ---------------------------------------------------------------- 0.9.12: Fluchtweg entlang der Strecke gegen das Feuer
/** Rückzugsfläche aus einem Rechteck (Meter um den Mittelpunkt); Kernbereich = alle Zellen, zum Rechnen genügt das. */
function rectArea(g, x0, y0, x1, y1, type = "steinbruch") {
  const cells = [];
  for (let k = 0; k < g.nx * g.ny; k++) { const [x, y] = Grid.cellCenter(g, k); if (x >= x0 && x <= x1 && y >= y0 && y <= y1) cells.push(k); }
  return { id: `test:${type}`, type, typLabel: "Testfläche", status: "geeignet", cells, coreCells: Int32Array.from(cells) };
}
/** Front: f(x, y) liefert die „möglich“-Ankunft in Minuten. */
function frontResult(g, f) {
  const r = emptyResult(g);
  for (let k = 0; k < g.nx * g.ny; k++) r.tPossible[k] = f(...Grid.cellCenter(g, k));
  return r;
}
/** Ein Standort 400 m westlich der Mitte, Rückzugsfläche ganz im Osten. */
function querung(g, result, { readyMin, road = false } = {}) {
  const drivable = new Uint8Array(g.nx * g.ny);
  if (road) for (let k = 0; k < drivable.length; k++) if (Math.abs(Grid.cellCenter(g, k)[1] - 12.5) < 1) drivable[k] = 1;
  const [lat, lon] = g.proj.toLatLng(-400, 12.5);
  const inp = { grid: g, osm: { drivable }, areas: [rectArea(g, 300, -100, 500, 100)], P, result, positions: [{ id: "x", lat, lon, label: "Testfahrzeug", readyMin }] };
  const { routes } = SA.escapeRoutes(inp);
  return { r: routes[0], w: SA.checkRoutes({ grid: g, result, routes, P })[0] };
}
const SAP = { ...SA.DEFAULTS, ...P.safearea };

test("0.9.12: Sperrzeit – eine Straße, die selbst nie brennt, ist gesperrt, sobald es daneben brennt", () => {
  const g = makeTestGrid({ halfSizeM: 100 });
  const tP = new Float32Array(g.nx * g.ny).fill(Infinity), k = 3 * g.nx + 3;
  tP[k + 1] = 50; tP[k - g.nx] = 40;
  const zu = SA.closeTimes(g, tP);
  assert.equal(zu[k], 40);
  assert.equal(zu[k + 2], 50);
  assert.equal(zu[k + 3], Infinity);
  assert.equal(tP[k], Infinity, "Eingabe darf nicht verändert werden");
});

test("0.9.12: der schnellste Weg führt durch das Feuer -> Umweg außen herum, mit Begründung", () => {
  const g = makeTestGrid();
  const kasten = (ab) => frontResult(g, (x, y) => (Math.abs(x) < 60 && Math.abs(y) < 200 ? ab : Infinity));
  const feuer = kasten(0); // brennt schon
  const frei = querung(g, emptyResult(g)), { r, w } = querung(g, feuer);
  const zu = SA.closeTimes(g, feuer.tPossible);
  assert.ok(frei.r.fuss.cells.some((c) => zu[c] === 0), "ohne Feuer muss der Weg gerade hindurchführen, sonst prüft der Test nichts");
  assert.equal(frei.r.fuss.insteadOf, null);
  assert.ok(r.fuss.cells.every((c) => zu[c] === Infinity), "Umweg berührt das Feuer");
  assert.ok(r.fuss.timeMin > frei.r.fuss.timeMin);
  assert.ok(Math.abs(r.fuss.insteadOf.timeMin - frei.r.fuss.timeMin) < 1e-9);
  assert.equal(w.status, "knapp", "nur Fußweg (0.9.14)");
  assert.match(w.text, /Umweg, weil der schnellste Weg \(\d+ min\) durch das Feuer führt/);
  assert.match(querung(g, kasten(30)).w.text, /Umweg, weil der schnellste Weg \(\d+ min\) nur bis 30 min frei ist/);
});

test("0.9.12: Riegel quer durch das Gelände – spätester Aufbruch gegen Einsatzbereitschaft (ok, knapp, kritisch, gesperrt)", () => {
  const g = makeTestGrid();
  const feuer = frontResult(g, (x) => (Math.abs(x) < 60 ? 100 : Infinity)); // schließt den einzigen Durchgang nach 100 min
  const { r, w } = querung(g, feuer);
  assert.equal(w.status, "knapp", "Zeit reicht, aber nur Fußweg (0.9.14)");
  assert.equal(querung(g, feuer, { road: true }).w.status, "ok", "mit Straße reicht dieselbe Zeit");
  assert.equal(w.frontMin, Infinity, "der Standort selbst wird nie erreicht – bis 0.9.11 war er deshalb immer „ok“");
  assert.equal(w.byRoute, true);
  assert.match(w.text, /Das Feuer kann den Weg ab 1 h 40 min abschneiden, den Standort selbst im Prognosehorizont nicht/);
  // Nachfahren: zum spätesten Aufbruch ist jede Zelle bufferMin vor ihrer Sperrung passiert
  assert.ok(w.reserveMin > 0 && w.reserveMin < 100 - SAP.bufferMin, `Reserve ${w.reserveMin}`);
  assert.equal(r.fuss.closeMin, 100);
  const spaet = w.reserveMin;
  const knapp = querung(g, feuer, { readyMin: spaet - SAP.warnReserveMin + 2 }).w;
  assert.equal(knapp.status, "knapp");
  assert.match(knapp.text, /einsatzbereit nach .* spätester Aufbruch nach .* dazwischen nur \d+ min/);
  const zuSpaet = querung(g, feuer, { readyMin: spaet + 5 }).w;
  assert.equal(zuSpaet.status, "kritisch");
  assert.match(zuSpaet.text, /einsatzbereit ist das Fahrzeug aber erst nach/);
  const zu = querung(g, feuer, { readyMin: spaet + SAP.bufferMin + 5 });
  assert.equal(zu.r.fuss, null, "gesperrter Weg darf nicht mehr angeboten werden");
  assert.ok(zu.r.blocked.fuss);
  assert.equal(zu.w.status, "kritisch");
  assert.match(zu.w.text, /Kein Fluchtweg ohne Feuer: der letzte Weg zu einer Rückzugsfläche ist nur bis .* frei/);
});

test("0.9.12: Straße gesperrt, zu Fuß noch ein Weg frei -> kritisch, Fußweg wird genannt", () => {
  const g = makeTestGrid();
  const feuer = frontResult(g, (x, y) => (Math.abs(x) < 60 && Math.abs(y) < 200 ? 0 : Infinity));
  const ohne = querung(g, emptyResult(g), { road: true });
  assert.ok(ohne.r.fahrzeug && ohne.w.mode === "fahrzeug" && ohne.w.status === "ok");
  const { r, w } = querung(g, feuer, { road: true });
  assert.equal(r.fahrzeug, null);
  assert.ok(r.blocked.fahrzeug && r.fuss);
  assert.equal(w.status, "kritisch");
  assert.equal(w.blocked, true);
  assert.match(w.text, /Kein Weg ohne Feuer für das Fahrzeug: jeder Weg zu einer Rückzugsfläche führt durch die „möglich“-Zone/);
  assert.match(w.text, /Zu Fuß bleibt: Fluchtweg zu Fuß/);
});

test("0.9.14: Führt nur ein Fußweg zur Rückzugsfläche, ist der Standort mindestens „knapp“ (Festlegung vom 24.12.2026)", () => {
  const g = makeTestGrid(), ruhig = emptyResult(g);
  // gleiche Lage, viel Zeit: mit Straße „ok“, ohne „knapp“ – auch wenn die Front den Standort nie erreicht
  assert.equal(querung(g, ruhig, { road: true }).w.status, "ok");
  const { r, w } = querung(g, ruhig);
  assert.ok(!r.fahrzeug && r.fuss && !r.blocked.fahrzeug);
  assert.equal(w.status, "knapp");
  assert.match(w.text, /^Knapp: Kein befahrbarer Weg zu einer Rückzugsfläche, nur zu Fuß \(Fahrzeug bleibt stehen\)\. Fluchtweg zu Fuß/);
  // die Regel mildert nichts ab: zu wenig Zeit bleibt kritisch
  const eng = querung(g, emptyResult(g, Math.ceil(w.escapeMin) + 3)).w; // Weg gerade noch offen, Puffer nicht eingehalten
  assert.equal(eng.status, "kritisch");
  assert.match(eng.text, /nur Fußweg geprüft/);
  // steht das Fahrzeug schon in der Fläche, braucht es keinen Weg
  const [lat, lon] = g.proj.toLatLng(400, 0), pos = [{ id: "x", lat, lon, label: "X" }], areas = [rectArea(g, 300, -100, 500, 100)];
  const { routes } = SA.escapeRoutes({ grid: g, osm: { drivable: new Uint8Array(g.nx * g.ny) }, areas, P, result: ruhig, positions: pos });
  const drin = SA.checkRoutes({ grid: g, result: ruhig, routes, P })[0];
  assert.equal(drin.atArea, true);
  assert.equal(drin.status, "ok");
  assert.doesNotMatch(drin.text, /befahrbarer Weg/);
});

test("0.9.12: abgebrannte Fläche hinter der Front ist kein Fluchtziel (bis 0.9.11 als „ok“ angeboten)", () => {
  const g = makeTestGrid();
  const feuer = frontResult(g, (x, y) => Math.max(0, Math.hypot(x, y) - 60) / 2); // läuft mit 2 m/min nach außen
  const [lat, lon] = g.proj.toLatLng(400, 0);
  const areas = [rectArea(g, -50, -50, 50, 50, "abgebrannt")], positions = [{ id: "x", lat, lon, label: "Riegel", readyMin: 30 }];
  const { routes } = SA.escapeRoutes({ grid: g, osm: null, areas, P, result: feuer, positions });
  assert.equal(routes[0].fuss, null);
  const w = SA.checkRoutes({ grid: g, result: feuer, routes, P })[0];
  assert.equal(w.status, "kritisch");
  assert.match(w.text, /Kein Fluchtweg ohne Feuer/);
  // Gegenprobe: dieselbe Rechnung ohne Feuerprüfung liefert den alten, falschen Weg mit reichlich „Reserve“
  const alt = SA.escapeRoutes({ grid: g, osm: null, areas, P, positions }).routes[0].fuss;
  assert.ok(alt && 170 - alt.timeMin - SAP.bufferMin > SAP.warnReserveMin);
  assert.ok(alt.cells.some((c) => feuer.tPossible[c] < 30));
});

test("0.9.12: 120 Zufallslagen gegen eine unabhängige Suche – kein Weg durchs Feuer, kein offener Weg verschwiegen", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const n0 = { wege: 0, gesperrt: 0, umwege: 0 };
  for (let lage = 0; lage < 120; lage++) {
    const g = makeTestGrid({ halfSizeM: 300 }), n = g.nx * g.ny;
    const herde = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => [rnd() * g.nx, rnd() * g.ny, rnd() * 60, 1.5 + rnd() * 12]);
    const result = emptyResult(g), tP = result.tPossible, drv = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      const i = k % g.nx, j = Math.floor(k / g.nx);
      for (const [a, b, t0, v] of herde) tP[k] = Math.min(tP[k], t0 + Math.hypot(i - a, j - b) * v);
      if (tP[k] > 200 || rnd() < 0.1) tP[k] = Infinity; // Barrieren ohne eigene Ankunftszeit
    }
    for (let s = 0; s < 7; s++) { const q = Math.floor(rnd() * g.nx), senk = rnd() < 0.5, art = rnd() < 0.5 ? 1 : 2; for (let z = 0; z < g.nx; z++) if (rnd() < 0.97) drv[senk ? z * g.nx + q : q * g.nx + z] = art; }
    const areas = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, q) => {
      const x = -300 + rnd() * 500, y = -300 + rnd() * 500, a = rectArea(g, x, y, x + 75, y + 75);
      a.id = `a${q}`; a.coreCells = a.cells.slice(Math.floor(a.cells.length / 2), Math.floor(a.cells.length / 2) + 1);
      return a;
    });
    const start = Math.floor(rnd() * n), [lat, lon] = Grid.cellLatLng(g, start), readyMin = rnd() < 0.5 ? 0 : rnd() * 90;
    const inp = { grid: g, osm: { drivable: drv }, areas, positions: [{ id: "x", lat, lon, label: "X", readyMin }], P };
    const { routes } = SA.escapeRoutes({ ...inp, result }), r = routes[0];
    const w = SA.checkRoutes({ grid: g, result, routes, P })[0];

    // Unabhängig nachgerechnet: Sperrzeit im Umkreis 3 × 3, Kernzellen der Flächen frei
    const kern = new Set(areas.flatMap((a) => a.coreCells)), inA = new Set(areas.flatMap((a) => a.cells));
    const nachbarn = (k) => { const i = k % g.nx, j = Math.floor(k / g.nx), o = []; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (i + a >= 0 && i + a < g.nx && j + b >= 0 && j + b < g.ny) o.push((j + b) * g.nx + i + a); return o; };
    const zu = Array.from({ length: n }, (_, k) => (kern.has(k) ? Infinity : Math.min(...nachbarn(k).map((u) => tP[u]))));
    const kmh = (k) => (drv[k] === 1 ? SAP.roadKmh : drv[k] === 2 || inA.has(k) ? SAP.trackKmh : 0);
    const dauer = (mode, a, b) => {
      const m = Math.hypot((a % g.nx) - (b % g.nx), Math.floor(a / g.nx) - Math.floor(b / g.nx)) * g.cell;
      const v = mode === "fahrzeug" ? Math.min(kmh(a), kmh(b)) : SA.toblerKmh(0) * (drv[a] && drv[b] ? 1 : SAP.footOffPath);
      return v > 0 ? (m / 1000 / v) * 60 : Infinity;
    };
    const offen = (mode, ab) => { // gibt es bei Aufbruch „ab“ irgendeinen Weg, der überall vor der Sperrung liegt?
      const t = new Map([[start, ab + SAP.reactionMin]]), q = [start];
      if (t.get(start) > zu[start]) return false;
      while (q.length) {
        const v = q.shift();
        if (kern.has(v)) return true;
        for (const u of nachbarn(v)) { const z = t.get(v) + dauer(mode, v, u); if (z <= zu[u] && z < (t.get(u) ?? Infinity) - 1e-9) { t.set(u, z); q.push(u); } }
      }
      return false;
    };
    for (const mode of ["fahrzeug", "fuss"]) {
      const leg = r[mode];
      if (mode === "fahrzeug" && !(kmh(start) > 0)) continue; // Start abseits des Wegs: Anfahrt zum Weg, hier nicht nachgerechnet
      if (!leg) { if (r.blocked[mode]) { n0.gesperrt++; assert.equal(offen(mode, readyMin + 1e-3), false, `Lage ${lage}, ${mode}: offener Weg als gesperrt gemeldet`); } continue; }
      if (leg.atArea) continue;
      n0.wege++; if (leg.insteadOf) n0.umwege++;
      if (!Number.isFinite(leg.latestMin)) { assert.ok(leg.cells.every((c) => zu[c] === Infinity)); continue; }
      let t = leg.latestMin + SAP.reactionMin;
      leg.cells.forEach((c, q) => { if (q) t += dauer(mode, leg.cells[q - 1], c); assert.ok(t <= zu[c] - SAP.bufferMin + 1e-3, `Lage ${lage}, ${mode}: Zelle erst nach ${t} min passiert, gesperrt ab ${zu[c]} min`); });
      assert.ok(leg.latestMin + SAP.bufferMin > readyMin, "beim Eintreffen schon gesperrter Weg angeboten");
    }
    // Nie großzügiger als bis 0.9.11 (nur Standort, schnellster Weg)
    const altWeg = SA.escapeRoutes(inp).routes[0], a = altWeg.fahrzeug || altWeg.fuss;
    if (a && !a.atArea) assert.ok(w.reserveMin <= tP[start] - a.timeMin - SAP.bufferMin + 1e-6, `Lage ${lage}: Reserve größer als nach der alten Regel`);
  }
  assert.ok(n0.wege > 80 && n0.gesperrt > 15 && n0.umwege > 30, `Zufallslagen decken die Fälle nicht ab: ${JSON.stringify(n0)}`);
});

test("0.9.12: Testlage mit OSM und Prognose – jeder angebotene Weg ist zum spätesten Aufbruch frei, Texte vollständig", async () => {
  const sc = await Demo.build({ Grid, FireModel, Osm, SafeArea: SA, P }, { runs: 6 });
  const res = SA.plan({ ...sc, positions: sc.positions.map((p) => ({ ...p, readyMin: 40 })), P });
  const zu = SA.closeTimes(sc.grid, sc.result.tPossible), kern = new Set(res.areas.flatMap((a) => [...(a.coreCells || a.cells)]));
  let geprueft = 0;
  for (const r of res.routes) {
    const w = res.warnings.find((x) => x.positionId === r.positionId);
    assert.doesNotMatch(w.text, /NaN|undefined|Infinity|null|60 min\b.*h 60 min/, w.text);
    for (const leg of [r.fahrzeug, r.fuss]) {
      if (!leg || leg.atArea) continue;
      geprueft++;
      const ab = Math.max(40, Math.min(leg.latestMin, 1e6));
      assert.ok(leg.cells.every((c) => kern.has(c) || zu[c] > ab), `${r.positionId}: Weg führt beim spätesten Aufbruch durch Feuer`);
    }
  }
  assert.ok(geprueft > 0, "kein Weg zum Prüfen");
  const p = SA.forProtocol(res);
  for (const k of ["weg_frei_bis_min", "einsatzbereit_min", "reserve_min"]) assert.ok(k in p.warnungen[0], `Protokollfeld ${k} fehlt`);
  assert.ok("weg_gesperrt" in p.fluchtwege[0]);
  assert.equal(p.warnungen[0].einsatzbereit_min, 40);
});

test("0.9.12: gleiche Meldungen werden zusammengefasst, kein Standort geht verloren", () => {
  const g = SA.groupWarnings([{ text: "A", label: "Riegel 1" }, { text: "B", positionId: "fz:7" }, { text: "A", label: "Riegel 2" }, { text: "A", label: "Riegel 1" }]);
  assert.deepEqual(g, [{ text: "A", labels: ["Riegel 1", "Riegel 2", "Riegel 1"] }, { text: "B", labels: ["fz:7"] }]);
  assert.deepEqual(SA.groupWarnings([]), []);
});

test("0.9.12: Zeitangaben runden zuerst (kein „1 h 60 min“)", () => {
  const Suggest = require(APP + "suggest.js");
  for (const f of [SA.fmtMin, Suggest.fmtMin]) {
    assert.equal(f(119.7), "2 h 00 min");
    assert.equal(f(59.6), "1 h 00 min");
    assert.equal(f(59.4), "59 min");
    assert.equal(f(100), "1 h 40 min");
  }
});
