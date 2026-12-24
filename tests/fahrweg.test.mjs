/*
 * Unit-Tests zu Version 0.9.15: Standorte und Bereitstellungsraum bevorzugt dort, wo ein Fahrweg zu einer
 * Rückzugsfläche offen bleibt (Festlegung Auftraggeber 24.12.2026). Bevorzugt heißt: Vorrang unter den ohnehin
 * sicheren Plätzen, keine neue Bedingung. Alle Lagen sind SYNTHETISCH (tests/synth-osm.mjs, konstantes Wetter).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { hillOsm, safeAreaOsm, fallenOsm } from "./synth-osm.mjs";
const require = createRequire(import.meta.url);
const P = require("../js/params.js");
const Grid = (globalThis.Grid = require("../js/grid.js"));
globalThis.TerrainWind = require("../js/terrain.js");
const Dispatch = (globalThis.Dispatch = require("../js/dispatch.js"));
const F = (globalThis.FireModel = require("../js/model.js"));
globalThis.Contour = require("../js/contour.js");
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
require("../js/protocol.js");
const Osm = require("../js/osm.js");
const Suggest = require("../js/suggest.js");
const SA = require("../js/safearea.js");

const CL = Object.keys(P.fuelClasses), LAT = 50.8045, LON = 7.3405, S = P.suggestions;
const FZ = Dispatch.normalize(JSON.parse(fs.readFileSync(new URL("../data/fahrzeuge.json", import.meta.url), "utf8")));
const ST = Dispatch.stationMap(FZ.wachen);

const lagen = new Map();
/** Brand 300 m bzw. 0 m vor dem Ursprung in Windrichtung, 18 km/h. Je Lage einmal gerechnet. */
async function lage(osmFn, dir, vorM = 0) {
  const key = [osmFn.name, dir, vorM].join();
  if (lagen.has(key)) return lagen.get(key);
  const g = Grid.makeGrid(LAT, LON, 3000, P.grid.cellM, CL), json = osmFn(LAT, LON), osm = Osm.applyOsm(g, json, P);
  osm.safeAreaExtra = SA.rasterExtra(g, json);
  const a = (dir * Math.PI) / 180, bx = Math.sin(a) * vorM, by = Math.cos(a) * vorM;
  const ign = Grid.polygonCells(g, Array.from({ length: 12 }, (_, q) => g.proj.toLatLng(bx + Math.sin((q / 6) * Math.PI) * 60, by + Math.cos((q / 6) * Math.PI) * 60)));
  const wx = Array.from({ length: 7 }, (_, h) => ({ t: h * 3600000, windKmh: 18, windDirDeg: dir, tempC: 28, rh: 28, rain24: 0, rain72: 0 }));
  const res = await F.runEnsemble({ grid: g, classList: CL, ignition: ign, weatherHours: wx, P, runs: 12 });
  const inp = { grid: g, result: res, osm, ignition: ign, weatherHours: wx, P }, md = F.metrics(res, g, ign, P).mainDirDeg;
  const found = SA.findAreas(inp), wege = SA.wegeModell({ ...inp, areas: found.areas }), feld = SA.fahrwegFeld({ ...inp, areas: found.areas, wege });
  const L = { g, osm, res, inp, found, wege, feld };
  L.zelle = (v) => Grid.cellOf(g, ...g.proj.toXY(v.lat, v.lon));
  L.vorschlag = (fahrweg) => Suggest.compute(g, res, osm, ign, FZ.fahrzeuge, P, md, null, { stations: FZ.wachen, fahrweg });
  // Bereitschaft wie bereitMin() in js/app.js: Fahrzeuge im Bereitstellungsraum bringen keine eigene Zeit mit
  L.bereit = (v) => (Number.isFinite(v.readyMin) ? v.readyMin : Dispatch.readiness(v.vehicle, ST, v.lat, v.lon, S.setupMin, P, null).ready);
  L.pruefe = (s) => new Map(SA.plan({ ...inp, positions: s.vehicles.map((v) => ({ id: v.id, vehicleId: v.vehicleId, label: v.task, lat: v.lat, lon: v.lon, readyMin: L.bereit(v) })) }).warnings.map((w) => [w.positionId, w]));
  lagen.set(key, L);
  return L;
}
const LAGEN = [[fallenOsm, 180, 0], [hillOsm, 225, 0], [hillOsm, 315, 0], [safeAreaOsm, 180, 0], [safeAreaOsm, 90, 300]];

test("0.9.15: Fahrweg-Feld und Rückzugsprüfung kommen für jede befahrbare Zelle zum selben Ergebnis", async () => {
  const gesehen = { 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const [fn, dir, vor] of LAGEN) {
    const L = await lage(fn, dir, vor), pos = [];
    for (let k = 0, q = 0; k < L.osm.drivable.length; k++) if (L.osm.drivable[k] && q++ % 3 === 0) {
      const [lat, lon] = Grid.cellLatLng(L.g, k), t = L.feld.spaet[k];
      // Bereitschaft fest und beiderseits der beiden Grenzen (Aufbruch noch möglich, 10 min Reserve). Näher als 2 min nicht:
      // Die Wegsuche der Prüfung hört auf, sobald ein Umweg weniger als 5 min bringt, das Feld rechnet genau.
      for (const readyMin of [25, 60, ...(Number.isFinite(t) ? [t - 30, t - 12, t - 8, t - 2, t + 2, t + 30] : [])]) if (readyMin >= 0) pos.push({ id: `${k}/${readyMin}`, lat, lon, readyMin, k });
    }
    const p = SA.plan({ ...L.inp, positions: pos });
    p.warnings.forEach((w, q) => {
      const { k, readyMin } = pos[q], stufe = L.feld.stufe(k, readyMin), wo = `${fn.name} ${dir}°, Zelle ${k}, bereit ${readyMin} min: Stufe ${stufe}, Prüfung ${w.status} (${w.text})`;
      gesehen[stufe]++;
      if (stufe === 2) assert.ok(!p.routes[q].fahrzeug && !p.routes[q].blocked.fahrzeug && w.status !== "ok", wo);
      else assert.equal(stufe, { ok: 0, knapp: 1, kritisch: 3 }[w.status], wo);
    });
  }
  for (const [st, n] of Object.entries(gesehen)) assert.ok(n >= 20, `Stufe ${st} kommt vor: ${n}`);
});

test("0.9.15: Falle – Fahrzeuge weichen auf den Weg mit freiem Abzug aus, sonst bleibt der bisherige Platz", async () => {
  const L = await lage(fallenOsm, 180), alt = L.vorschlag(null), neu = L.vorschlag(L.feld), pa = L.pruefe(alt), pn = L.pruefe(neu);
  const riegel = (s) => s.vehicles.filter((v) => /Abschnitt/.test(v.task));
  assert.ok(riegel(alt).length >= 6 && riegel(alt).every((v) => pa.get(v.id).status === "kritisch"), "ohne Bevorzugung sitzen alle in der Falle");
  assert.deepEqual(riegel(neu).map((v) => [v.vehicleId, v.task]), riegel(alt).map((v) => [v.vehicleId, v.task]), "Aufgaben unverändert");
  const versetzt = riegel(neu).filter((v) => v.fahrweg.versatzM > 0), geblieben = riegel(neu).filter((v) => v.fahrweg.versatzM === 0);
  assert.ok(versetzt.length >= 2 && geblieben.length >= 2, `${versetzt.length} versetzt, ${geblieben.length} geblieben`);
  for (const v of versetzt) {
    assert.equal(pn.get(v.id).status, "ok", v.task);
    assert.deepEqual([v.fahrweg.stufe, v.fahrweg.sonst], [0, 3]);
    assert.match(v.reason, new RegExp(`Standort um ${v.fahrweg.versatzM} m versetzt: Am sonst gewählten Platz könnte das Feuer den Fahrweg zur Rückzugsfläche vor der Einsatzbereitschaft abschneiden\\.`));
    assert.doesNotMatch(v.reason, /gibt es keinen freien, sicheren Platz/);
  }
  assert.ok(versetzt.some((v) => /Bis zu seinem Platz an der Linie sind es ca\. \d+ m: Schlauchbedarf prüfen\./.test(v.reason)), "Hinweis bei über 300 m bis zur Linie");
  for (const v of geblieben) {
    const a = alt.vehicles.find((q) => q.id === v.id);
    assert.deepEqual([v.lat, v.lon], [a.lat, a.lon], `${v.task} bleibt, wo es ohne Bevorzugung stünde`);
    assert.equal(pn.get(v.id).status, "kritisch", "die Warnung bleibt");
    assert.match(v.reason, /Im Umkreis von 500 m gibt es keinen freien, sicheren Platz, von dem ein Fahrweg zu einer Rückzugsfläche lange genug offen bleibt\./);
  }
});

test("0.9.15: Kein Fahrzeug verliert seine Aufgabe, keine Bewertung wird schlechter, alle Sicherheitsbedingungen gelten weiter", async () => {
  const rang = { ok: 0, knapp: 1, kritisch: 2 };
  let besser = 0;
  for (const [fn, dir, vor] of LAGEN) {
    const L = await lage(fn, dir, vor), alt = L.vorschlag(null), neu = L.vorschlag(L.feld), pa = L.pruefe(alt), pn = L.pruefe(neu), nah = Grid.nearMin(L.g, L.res.tPossible), eNah = Grid.nearMin(L.g, L.res.earliest);
    assert.deepEqual(neu.lines.map((l) => [l.id, l.lengthM]), alt.lines.map((l) => [l.id, l.lengthM]), "Linien unverändert");
    const aufgaben = (s) => new Map(s.vehicles.filter((v) => !v.stage).map((v) => [v.vehicleId, v.task]));
    for (const [id, task] of aufgaben(alt)) assert.equal(aufgaben(neu).get(id), task, `${fn.name}: ${id} behält „${task}“`);
    const schlimmste = (s, p) => s.vehicles.reduce((n, v) => n + rang[p.get(v.id).status], 0);
    assert.ok(schlimmste(neu, pn) <= schlimmste(alt, pa), `${fn.name} ${dir}°`);
    if (schlimmste(neu, pn) < schlimmste(alt, pa)) besser++;
    for (const v of neu.vehicles) {
      const k = L.zelle(v), bereit = v.stage ? neu.lineInfo.readyMin : v.readyMin, wo = `${fn.name} ${dir}°, ${v.task}`;
      assert.ok(nah[k] >= bereit + S.vehicleSafetyMin - 1e-3 && eNah[k] > bereit, `${wo}: Zeitpuffer`);
      assert.ok(v.distTo1hM >= (v.stage ? 300 : S.vehicleMinDistM), `${wo}: Abstand zum 1-h-Bereich`);
      if (v.fahrweg) assert.ok(L.osm.drivable[k] && v.fahrweg.stufe <= v.fahrweg.sonst, `${wo}: befahrbar, nie schlechter als ohne Bevorzugung`);
    }
  }
  assert.ok(besser >= 2, `Lagen mit besserer Bewertung: ${besser}`);
});

test("0.9.15: Bereitstellungsraum liegt an einem offenen Fahrweg, wenn es im Suchbereich einen gibt", async () => {
  let versetzt = 0;
  for (const [fn, dir, vor] of LAGEN) {
    const L = await lage(fn, dir, vor), s = L.vorschlag(L.feld), p = L.pruefe(s), st = s.vehicles.filter((v) => v.stage);
    if (!st.length || !st[0].fahrweg) continue;
    const { stufe, sonst, versatzM } = st[0].fahrweg;
    if (stufe === 0) for (const v of st) assert.equal(p.get(v.id).status, "ok", `${fn.name} ${dir}°: ${v.task}`);
    if (versatzM > 0) { versetzt++; assert.ok(sonst > stufe); assert.match(s.stageInfo.reason, new RegExp(`Bereitstellungsraum um ${versatzM} m versetzt: Am sonst gewählten Platz`)); }
  }
  assert.ok(versetzt >= 2, `Lagen mit versetztem Bereitstellungsraum: ${versetzt}`);
});

test("0.9.15: Ohne Fahrweg-Feld oder ohne Unterschied im Umkreis ändert sich nichts; unsichere Plätze werden nie bevorzugt", async () => {
  const orte = (s) => s.vehicles.map((v) => [v.id, v.task, v.lat, v.lon]);
  for (const [fn, dir, vor] of LAGEN) {
    const L = await lage(fn, dir, vor), ohne = L.vorschlag(undefined);
    assert.ok(ohne.vehicles.length >= 5 && ohne.vehicles.every((v) => v.fahrweg === undefined && !/versetzt|Fahrweg/.test(v.reason)), "kein Text, kein Feld");
    assert.deepEqual(orte(L.vorschlag({ stufe: () => 2 })), orte(ohne), "überall gleiche Stufe");
    assert.deepEqual(orte(L.vorschlag({ stufe: (k) => 2 + (k % 2) })), orte(ohne), "kein Fahrweg und gesperrter Fahrweg zählen gleich");
    const nah = Grid.nearMin(L.g, L.res.tPossible);
    assert.deepEqual(orte(L.vorschlag({ stufe: (k, ready) => (nah[k] < ready + S.vehicleSafetyMin ? 0 : 2) })), orte(ohne), "Vorrang nur für Zellen, die die Sicherheitsprüfung nicht bestehen");
  }
});

test("0.9.15: Vorab gerechnete Flächen und Wege ändern an der Rückzugsprüfung nichts; ohne Wegenetz gibt es kein Feld", async () => {
  for (const [fn, dir, vor] of LAGEN) {
    const L = await lage(fn, dir, vor), positions = L.vorschlag(L.feld).vehicles.map((v) => ({ id: v.id, vehicleId: v.vehicleId, label: v.task, lat: v.lat, lon: v.lon, readyMin: L.bereit(v) }));
    const teil = (r) => ({ f: r.areas.map((x) => [x.id, x.status, x.inscribedRM, x.requiredRM, !!x.dismissed]), w: r.warnings, a: r.alerts, n: r.notes, wege: r.routes.map((x) => [x.fahrzeug && x.fahrzeug.cells, x.fuss && x.fuss.cells, x.blocked]) });
    assert.deepEqual(teil(SA.plan({ ...L.inp, positions, found: L.found, wege: L.wege })), teil(SA.plan({ ...L.inp, positions })));
  }
  const L = await lage(hillOsm, 225);
  assert.equal(SA.fahrwegFeld({ ...L.inp, osm: null, areas: L.found.areas }), null);
  // Alle Flächen verworfen: Es gibt nirgends einen Fahrweg zu einer Fläche
  const leer = SA.fahrwegFeld({ ...L.inp, areas: L.found.areas.map((a) => ({ ...a, dismissed: true })) });
  assert.ok(leer.weg.every((v) => v === 0) && leer.stufe(5, 25) === 2);
});
