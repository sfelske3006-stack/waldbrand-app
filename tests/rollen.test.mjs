/*
 * Tests zu den Festlegungen des Auftraggebers (Feuerwehr Neunkirchen-Seelscheid) vom 29.11.2026:
 *   - Rollentrennung Bereitstellungsraum / Wasserversorgung (js/rollen.js)
 *   - Taktikwerte: 100 m Linienabschnitt je Fahrzeug, Deckel 12 je Linie, 20 min Aufbauzeit,
 *     30 min Mindest-Wirkzeit (unverändert)
 * Start: node --test tests/rollen.test.mjs
 *
 * Die Tests prüfen Verhalten und bewusst gesetzte Werte, NICHT die fachliche Richtigkeit der Zahlen.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, "..");
const require = createRequire(import.meta.url);

const P = require("../js/params.js");
const Grid = (globalThis.Grid = require("../js/grid.js"));
globalThis.TerrainWind = require("../js/terrain.js");
const Dispatch = (globalThis.Dispatch = require("../js/dispatch.js"));
const F = (globalThis.FireModel = require("../js/model.js"));
globalThis.Contour = require("../js/contour.js");
const Osm = require("../js/osm.js");
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
require("../js/protocol.js");
const Suggest = require("../js/suggest.js");
const WP = require("../js/water-params.js");
const Water = require("../js/water.js");
const Rollen = require("../js/rollen.js");
const { hillOsm } = await import("./synth-osm.mjs");

const CL = Object.keys(P.fuelClasses);
const FZ = Dispatch.normalize(JSON.parse(fs.readFileSync(path.join(ROOT, "data/fahrzeuge.json"), "utf8")));
const wx = (n, o = {}) => Array.from({ length: n }, (_, h) => ({ t: h * 3600000, windKmh: 12, windDirDeg: 225, tempC: 27, rh: 30, rain24: 0, rain72: 0, ...o }));

const LAT0 = 50.8045, LON0 = 7.3405;
let SC = null;
/** Synthetische Lage wie im E2E-Szenario (hillOsm), nur kleineres Rechengebiet für die Laufzeit. */
async function scenario() {
  if (SC) return SC;
  const g = Grid.makeGrid(LAT0, LON0, 3000, P.grid.cellM, CL);
  const json = hillOsm(LAT0, LON0);
  const osm = Osm.applyOsm(g, json, P);
  const poly = Array.from({ length: 12 }, (_, k) => g.proj.toLatLng(Math.sin((k / 12) * 2 * Math.PI) * 60, Math.cos((k / 12) * 2 * Math.PI) * 60));
  const ign = Grid.polygonCells(g, poly);
  const result = await F.runEnsemble({ grid: g, classList: CL, ignition: ign, weatherHours: wx(7), P, runs: 12 });
  const m = F.metrics(result, g, ign, P);
  const sug = Suggest.compute(g, result, osm, ign, FZ.fahrzeuge, P, m.mainDirDeg, null, { stations: FZ.wachen });
  SC = { g, result, osm, ign, sug };
  return SC;
}

const WATER_CONSUMER = { Riegel: "Riegel", Flanke: "Riegel", Objektschutz: "Objektschutz" };

/** Eingabe für das Wassermodul wie der Adapter in js/app.js (waterInput). */
function waterInput(sc, opt = {}) {
  const { g, sug, result, osm } = sc;
  const consumers = sug.vehicles.filter((v) => WATER_CONSUMER[v.taskKind]).map((v) => ({
    id: v.vehicleId, label: v.task, lat: v.lat, lon: v.lon,
    readyMin: Math.max(0, Math.round(v.readyMin || 0)), tankL: v.vehicle.tank_l || 0, kind: WATER_CONSUMER[v.taskKind],
  }));
  const stMap = Dispatch.stationMap(FZ.wachen);
  const [fLat, fLon] = sug.dispatch.firePoint;
  const vehicles = FZ.fahrzeuge.filter((v) => v.verfuegbar !== false).map((v) => {
    const e = Dispatch.estimate(v, stMap, fLat, fLon, P);
    const o = Dispatch.origin(v, stMap);
    return { ...v, anfahrtMin: e.ok ? e.min : null, originLat: o.missing ? null : o.lat, originLon: o.missing ? null : o.lon };
  });
  // "alt" = Stand bis 0.9.0: Bereitstellungsraum blieb für die Wasserversorgung verfügbar
  const exclude = opt.alt
    ? {
      pflichtIds: sug.dispatch.pflicht || [],
      grundschutzIds: (sug.grundschutz || []).map((a) => a.vehicle && a.vehicle.id).filter(Boolean),
      assignedIds: consumers.map((c) => c.id),
    }
    : Rollen.waterExclude(Rollen.assign(sug, P));
  const tP = Suggest.possibleTimes(result, P);
  const hazard = {
    center: { lat: fLat, lon: fLon },
    possibleMinAt(lat, lon) { const [x, y] = g.proj.toXY(lat, lon); const k = Grid.cellOf(g, x, y); return k < 0 ? Infinity : tP[k]; },
  };
  return { W: P.wasser || WP, consumers, sources: osm.waterPoints || [], vehicles, exclude, roads: null, terrain: null, hazard, basins: null };
}

// =================================================================== Festlegung: Rollentrennung
test("Rollen: jedes Fahrzeug trägt genau EINE Rolle, keine Doppelbelegung", async () => {
  const sc = await scenario();
  const z = Rollen.assign(sc.sug, P);
  assert.equal(z.konflikte.length, 0, `Rollenkonflikte: ${JSON.stringify(z.konflikte)}`);
  // Die Liste ist eindeutig je Fahrzeug
  const ids = z.list.map((e) => e.vehicleId);
  assert.equal(ids.length, new Set(ids).size, "Fahrzeug mehrfach in der Rollenliste");
  // Jede Rolle hat Text, Stufe und Bereich
  for (const e of z.list) {
    assert.ok(e.rolle && e.rolle.length > 3, `${e.vehicleId}: Rolle ohne Text`);
    assert.ok(e.stufe >= 1 && e.stufe <= 5, `${e.vehicleId}: Stufe ${e.stufe}`);
    assert.ok(Rollen.BEREICH_LABEL[e.bereich], `${e.vehicleId}: Bereich ${e.bereich}`);
    assert.ok(e.grund && e.grund.length > 10, `${e.vehicleId}: Begründung fehlt`);
  }
  // Jedes vorgeschlagene Fahrzeug und jedes Grundschutzfahrzeug steht in der Liste
  for (const v of sc.sug.vehicles) assert.ok(z.byId.has(String(v.vehicleId)), `${v.vehicleId} fehlt in der Rollenliste`);
  for (const a of sc.sug.grundschutz.filter((x) => x.vehicle)) assert.ok(z.byId.has(String(a.vehicle.id)), `Grundschutz ${a.vehicle.id} fehlt`);
});

test("Rollentrennung: kein Fahrzeug steht gleichzeitig im Bereitstellungsraum und in der Wasserversorgung", async () => {
  const sc = await scenario();
  const z = Rollen.assign(sc.sug, P);
  const neu = Water.run(waterInput(sc));
  const wasserAktiv = new Set(neu.plan.vehicles.filter((v) => v.role !== "reserve").map((v) => String(v.id)));

  // Kein Fahrzeug mit einer Rolle aus dem Reiter „Lage“ taucht im Wasserplan auf
  const doppelt = z.list.filter((e) => wasserAktiv.has(String(e.vehicleId)));
  assert.equal(doppelt.length, 0, `doppelt verplant: ${doppelt.map((e) => `${e.vehicleId} (${e.rolle})`).join(", ")}`);
  // und umgekehrt: kein Wasserfahrzeug trägt eine Rolle der Stufen 1–4
  for (const v of neu.plan.vehicles) {
    if (v.role === "reserve") continue;
    assert.equal(Rollen.rolleOf(z, v.id), null, `${v.id}: Rolle ${Rollen.rolleOf(z, v.id)} und zusätzlich ${v.role}`);
  }

  // Gegenprobe: mit der Logik bis 0.9.0 gab es diese Doppelrollen tatsächlich (sonst prüft der Test nichts)
  const alt = Water.run(waterInput(sc, { alt: true }));
  const altAktiv = new Set(alt.plan.vehicles.filter((v) => v.role !== "reserve").map((v) => String(v.id)));
  const stage = sc.sug.vehicles.filter((v) => v.taskKind === "Bereitstellung").map((v) => String(v.vehicleId));
  assert.ok(stage.length >= 1, "Lage ohne Bereitstellungsraum – Testlage prüft die Trennung nicht");
  assert.ok(stage.some((id) => altAktiv.has(id)),
    `Gegenprobe: in der alten Logik stand kein Bereitstellungsfahrzeug in der Wasserversorgung (${stage.join(", ")})`);
});

test("Rollentrennung: Pflichtfahrzeuge und Grundschutz gelangen NIEMALS in die Wasserversorgung", async () => {
  const sc = await scenario();
  const z = Rollen.assign(sc.sug, P);
  const plan = Water.run(waterInput(sc)).plan;
  const geplant = new Set(plan.vehicles.map((v) => String(v.id)));

  // Pflichtfahrzeuge laut Festlegung (HLF 20 SE, LF KatS SE, LF 20 SE) bzw. Häkchen am Fahrzeug
  assert.deepEqual(P.pflichtFahrzeuge, ["se-hlf20", "se-lfkats", "se-lf20"]);
  for (const id of P.pflichtFahrzeuge) {
    assert.ok(!geplant.has(id), `Pflichtfahrzeug ${id} ist in der Wasserversorgung eingeplant`);
    const e = plan.excluded.find((x) => String(x.id) === id);
    assert.ok(e, `Pflichtfahrzeug ${id} fehlt in der Ausschlussliste (keine Begründung sichtbar)`);
    assert.match(e.reason, /Pflichtfahrzeug|Rolle/);
  }
  // Grundschutz an den Gerätehäusern NK und SE
  const gs = sc.sug.grundschutz.filter((a) => a.vehicle);
  assert.ok(gs.length >= 1, "kein Grundschutz in der Testlage");
  for (const a of gs) {
    assert.ok(["lz-nk", "lz-se"].includes(String(a.wacheId)), `Grundschutz an unerwartetem Gerätehaus: ${a.wacheId}`);
    assert.ok(!geplant.has(String(a.vehicle.id)), `Grundschutzfahrzeug ${a.vehicle.id} ist in der Wasserversorgung eingeplant`);
    const e = plan.excluded.find((x) => String(x.id) === String(a.vehicle.id));
    assert.ok(e && /Grundschutz/.test(e.reason), `Grundschutz ${a.vehicle.id}: Grund nicht genannt`);
    assert.equal(Rollen.rolleOf(z, a.vehicle.id).startsWith("Grundschutz"), true);
  }
});

test("Rollentrennung: beide Reiter nennen die Rolle (Ausschlussliste des Wassermoduls trägt den Rollentext)", async () => {
  const sc = await scenario();
  const z = Rollen.assign(sc.sug, P);
  const plan = Water.run(waterInput(sc)).plan;
  const mitRolle = plan.excluded.filter((e) => e.rolle);
  assert.ok(mitRolle.length >= 1, "kein Ausschluss mit Rollentext");
  for (const e of mitRolle) {
    assert.equal(e.rolle, Rollen.rolleOf(z, e.id), `${e.id}: Rollentext weicht von der maßgeblichen Liste ab`);
    assert.match(e.reason, /Rolle/);
  }
  // Der Reiter „Lage“ nennt die Rolle über denselben Eintrag (Stufe + Bereich sind gesetzt)
  for (const v of sc.sug.vehicles) {
    const e = z.byId.get(String(v.vehicleId));
    assert.equal(e.rolle, v.task);
    assert.equal(e.bereich, "einsatz");
  }
});

test("Rollentrennung: Reihenfolge der Vergabe ist im Code festgelegt und wird eingehalten", async () => {
  const sc = await scenario();
  const z = Rollen.assign(sc.sug, P);
  // Reihenfolge laut Festlegung: Einsatzaufgaben -> Grundschutz -> Verstärkung/Flanke ->
  // Bereitstellungsraum -> danach Wasserversorgung
  assert.deepEqual(Object.keys(Rollen.STUFE_LABEL), ["1", "2", "3", "4", "5"]);
  assert.equal(Rollen.STUFE_LABEL[1], "Einsatzaufgabe");
  assert.equal(Rollen.STUFE_LABEL[2], "Grundschutz");
  assert.equal(Rollen.STUFE_LABEL[3], "Verstärkung/Flanke");
  assert.equal(Rollen.STUFE_LABEL[4], "Bereitstellungsraum");
  assert.equal(Rollen.STUFE_LABEL[5], "Wasserversorgung");
  // Einstufung der Aufgaben aus js/suggest.js
  assert.equal(Rollen.stufeOf({ taskKind: "Riegel", task: "Riegel R1, Abschnitt 1/12" }), 1);
  assert.equal(Rollen.stufeOf({ taskKind: "Objektschutz", task: "Objektschutz" }), 1);
  assert.equal(Rollen.stufeOf({ taskKind: "Wasserversorgung", task: "Wasserversorgung R1" }), 1);
  assert.equal(Rollen.stufeOf({ taskKind: "Riegel", task: "Riegel R1, Verstärkung/Ablösung" }), 3);
  assert.equal(Rollen.stufeOf({ taskKind: "Flanke", task: "Flankensicherung links" }), 3);
  assert.equal(Rollen.stufeOf({ taskKind: "Bereitstellung", task: "Bereitstellung: Reserve" }), 4);
  // Die Liste ist nach Stufe sortiert (Dokumentationszweck in der Anzeige)
  for (let i = 1; i < z.list.length; i++) assert.ok(z.list[i - 1].stufe <= z.list[i].stufe);
  // Der Bereitstellungsraum kommt VOR der Wasserversorgung: alle Bereitstellungsfahrzeuge sind gesperrt
  const ex = Rollen.waterExclude(z);
  for (const v of sc.sug.vehicles.filter((x) => x.taskKind === "Bereitstellung")) {
    assert.ok(ex.rollen[v.vehicleId], `${v.vehicleId}: Bereitstellung nicht gesperrt`);
  }
});

test("Wasserversorgung unterbesetzt: Warnung mit Fahrzeugzahl statt stillschweigend schwächerer Kette", () => {
  const pr = Water.makeProj(50.85, 7.35);
  const at = (x, y) => { const [lat, lon] = pr.toLL(x, y); return { lat, lon }; };
  const W = JSON.parse(JSON.stringify(WP));
  // Zwei Abnehmer mit hohem Bedarf, eine weit entfernte Entnahmestelle, nur EIN Pendelfahrzeug
  const inp = {
    W, roads: null, terrain: null, hazard: null,
    consumers: [
      { id: "A1", label: "A1", ...at(0, 3000), readyMin: 20, tankL: 2000, kind: "Riegel", demandLpm: 1500 },
      { id: "A2", label: "A2", ...at(300, 3000), readyMin: 25, tankL: 2000, kind: "Riegel", demandLpm: 1500 },
    ],
    vehicles: [{ id: "tlf", typ: "TLF 3000", bezeichnung: "TLF 3000", kommune: "Testkommune", tank_l: 3000, pumpe_lpm: 2000, anfahrtMin: 20 }],
    sources: [{ id: "h", ...at(0, 0), kind: "fire_hydrant", tags: { emergency: "fire_hydrant" }, source: "OSM" }],
    basins: [{ id: "B1", ...at(0, 3000) }],
  };
  const plan = Water.planSupply({ ...inp, extraShuttle: 0 });
  const w = plan.warnings.find((t) => /unterbesetzt/.test(t));
  assert.ok(w, `keine Unterbesetzungs-Warnung: ${plan.warnings.join(" | ")}`);
  assert.match(w, /Wasserversorgung unterbesetzt – \d+ Fahrzeuge fehlen/);
  assert.ok(plan.unterbesetzt && plan.unterbesetzt.fehlt >= 1, JSON.stringify(plan.unterbesetzt));
  assert.ok(plan.unterbesetzt.istLpm < plan.unterbesetzt.sollLpm);
  // Es wird KEINE Deckung behauptet, die es nicht gibt
  const sim = Water.simulate(plan);
  assert.ok(sim.kpi.unmetLpm > 0, "Defizit muss ausgewiesen werden");
});

// =================================================================== Festlegung: Taktikwerte
test("Taktikwerte sind bewusst gesetzt (Festlegung Auftraggeber 29.11.2026)", () => {
  assert.equal(P.suggestions.sectionPerVehicleM, 100, "wirksamer Linienabschnitt je Fahrzeug: 100 m (vorher 300 m)");
  assert.equal(P.suggestions.maxVehiclesPerLine, 12, "Obergrenze Fahrzeuge je Linie: 12 (vorher 4)");
  assert.equal(P.suggestions.setupMin, 20, "Aufbauzeit nach Ankunft: 20 min (vorher 45 min)");
  assert.equal(P.suggestions.lineMinLeadMin, 30, "Mindest-Wirkzeit: 30 min, am 29.11.2026 ausdrücklich unverändert bestätigt");
  // Der Deckel ist so gewählt, dass die bisher erreichbare Linienlänge erhalten bleibt:
  // vorher 4 x 300 m = 1.200 m, jetzt 12 x 100 m = 1.200 m.
  assert.equal(P.suggestions.maxVehiclesPerLine * P.suggestions.sectionPerVehicleM, 1200,
    "Deckel x Abschnitt muss die bisherige Linienlänge von 1.200 m halten");
  // Bereitschaftsvorgabe der eigenen Wehr unverändert (Vorgabe vom 22.11.2026)
  assert.equal(P.bereitschaftEigeneWehr.gleicherTeil, 25);
  assert.equal(P.bereitschaftEigeneWehr.andererTeil, 40);
});

test("Aufbauzeit wird NICHT doppelt gerechnet: die Bereitschaftsvorgabe enthält sie bereits", () => {
  // Vorgabe Auftraggeber 22.11.2026: Fahrzeuge der eigenen Wehr sind im eigenen Gemeindeteil nach
  // 25 min, im anderen nach 40 min löschbereit – GESAMTZEIT inkl. Ausrücken, Anfahrt und Aufbau.
  // Dispatch.readiness() darf setupMin dort nicht addieren.
  const st = [{ id: "lz-se", name: "SE", kommune: "Neunkirchen-Seelscheid", lat: 50.84, lon: 7.28, typ: "FF" },
    { id: "lz-nk", name: "NK", kommune: "Neunkirchen-Seelscheid", lat: 50.88, lon: 7.30, typ: "FF" },
    { id: "fremd", name: "Fremd", kommune: "Nachbarkommune", lat: 50.95, lon: 7.45, typ: "FF" }];
  const map = Dispatch.stationMap(st);
  const se = { id: "se-hlf20", typ: "HLF 20", wache: "lz-se", kommune: "Neunkirchen-Seelscheid" };
  const nk = { id: "nk-hlf20", typ: "HLF 20", wache: "lz-nk", kommune: "Neunkirchen-Seelscheid" };
  const fr = { id: "f1", typ: "HLF 20", wache: "fremd", kommune: "Nachbarkommune" };
  const teil = { teil: "Seelscheid", innerhalb: true, quelle: "Test" };
  for (const setup of [20, 45, 90]) {
    assert.equal(Dispatch.readiness(se, map, 50.85, 7.30, setup, P, teil).ready, 25, `SE mit setupMin ${setup}`);
    assert.equal(Dispatch.readiness(nk, map, 50.85, 7.30, setup, P, teil).ready, 40, `NK mit setupMin ${setup}`);
    assert.equal(Dispatch.readiness(se, map, 50.85, 7.30, setup, P, teil).kind, "vorgabe");
  }
  // Wo keine Vorgabe greift (Nachbarkommune), wird der Aufbau addiert – und zwar genau einmal.
  const a = Dispatch.readiness(fr, map, 50.85, 7.30, 20, P, teil);
  const b = Dispatch.readiness(fr, map, 50.85, 7.30, 45, P, teil);
  assert.equal(a.kind, "geschaetzt");
  assert.ok(Math.abs((b.ready - a.ready) - 25) < 1e-9, `Differenz ${b.ready - a.ready} min statt 25`);
  assert.ok(Math.abs(a.ready - (a.e.min + 20)) < 1e-9, "Bereitschaft = geschätzte Anfahrt + Aufbau");
});

test("Nicht geschlossene Riegellinie wird als Lücke gemeldet, nicht als Abdeckung behauptet", async () => {
  const sc = await scenario();
  const S = P.suggestions;
  const lang = sc.sug.lines.filter((l) => l.lengthM > S.maxVehiclesPerLine * S.sectionPerVehicleM);
  assert.ok(lang.length >= 1, `Testlage ohne Linie über ${S.maxVehiclesPerLine * S.sectionPerVehicleM} m`);
  for (const l of lang) {
    const besetzt = sc.sug.vehicles.filter((v) => v.lineId === l.id && v.taskKind === "Riegel").length;
    // Es werden nie mehr Fahrzeuge je Linie geplant als der Deckel zulässt
    assert.ok(besetzt <= S.maxVehiclesPerLine, `${l.id}: ${besetzt} Fahrzeuge über dem Deckel`);
    // und die Lücke steht als Hinweis mit Zahlen da
    const hinweis = sc.sug.notes.find((n) => /NICHT durchgehend besetzt/.test(n) && n.includes("Lücke"));
    assert.ok(hinweis, `keine Lückenwarnung: ${sc.sug.notes.join(" | ").slice(0, 400)}`);
    assert.match(hinweis, /Lücke ca\. \d+ m/);
    assert.ok(sc.sug.alerts.some((t) => /NICHT durchgehend besetzt/.test(t)), "Lücke über einem Abschnitt muss Alarmzeile sein");
  }
});

test("Mehr Fahrzeuge an der Front als im Bereitstellungsraum (Anlass der Festlegung vom 29.11.2026)", async () => {
  const sc = await scenario();
  const front = sc.sug.vehicles.filter((v) => ["Riegel", "Flanke", "Objektschutz"].includes(v.taskKind)).length;
  const stage = sc.sug.vehicles.filter((v) => v.taskKind === "Bereitstellung").length;
  assert.ok(front >= 2 * stage, `Front ${front}, Bereitstellungsraum ${stage}`);
  console.log(`    Front ${front} Fahrzeuge, Bereitstellungsraum ${stage}, Linien ${sc.sug.lines.length} (${sc.sug.lines.map((l) => Math.round(l.lengthM) + " m").join(", ")})`);
});

test("Sicherheitsprüfung unverändert streng: jeder Standort erfüllt Puffer und Mindestabstand", async () => {
  const sc = await scenario();
  const S = P.suggestions;
  const tNah = Grid.nearMin(sc.g, sc.result.tPossible), eNah = Grid.nearMin(sc.g, sc.result.earliest); // 0.9.13: Nachbarzellen zählen mit
  for (const v of sc.sug.vehicles.filter((x) => !x.stage)) {
    const k = Grid.cellOf(sc.g, ...sc.g.proj.toXY(v.lat, v.lon));
    assert.ok(tNah[k] >= v.readyMin + S.vehicleSafetyMin - 1e-9, `${v.vehicleId}: Puffer`);
    assert.ok(eNah[k] > v.readyMin, `${v.vehicleId}: kein Lauf vor der Bereitschaft`);
    assert.ok(v.distTo1hM >= S.vehicleMinDistM, `${v.vehicleId}: Mindestabstand 1-h-Bereich`);
  }
  // Linien liegen zum Prüfzeitpunkt vollständig außerhalb der „möglich“-Zone
  for (const l of sc.sug.lines) assert.ok(l.minArrivalMin > sc.sug.lineInfo.readyMin, `${l.id}: Linie nicht vor der Front`);
});

// =================================================================== Festlegung: Startradius 10 m
test("Startradius 10 m ist wählbar und als Rundung auf eine Rasterzelle gekennzeichnet", () => {
  // Festlegung Auftraggeber 29.11.2026. Die Rechenauflösung beträgt 25 m; ein Radius unter 25 m
  // belegt genau eine Zelle. Die App muss das AN DER AUSWAHL sagen, sonst täuscht sie eine
  // Genauigkeit vor, die das Modell nicht hat.
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const sel = html.match(/<select id="sel-radius"[^>]*>([\s\S]*?)<\/select>/);
  assert.ok(sel, "Auswahl „Startradius Zündpunkt“ nicht gefunden");
  const werte = [...sel[1].matchAll(/value="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(werte, [10, 25, 50, 100, 200], "10 m muss zusätzlich wählbar sein");
  assert.match(sel[0], /aria-describedby="radius-hint"/, "Auswahl muss auf den Hinweis verweisen");
  const hint = html.match(/<p id="radius-hint"[^>]*>([\s\S]*?)<\/p>/);
  assert.ok(hint, "Hinweis an der Auswahl fehlt");
  assert.match(hint[1], /25 m/);
  assert.match(hint[1], /Rasterzelle/);
  assert.match(hint[1], /aufgerundet/);
});

test("Startradius → Rasterzellen: Verhältnis ist festgeschrieben (25-m-Raster)", () => {
  // Bildet den Weg ab, den js/app.js geht (setIgnitionPoint / Kartenmodus „Zündpunkt + Radius“):
  // 24-Eck mit dem gewählten Radius -> Grid.polygonCells. Fällt kein Zellmittelpunkt in das Polygon,
  // greift die Ersatzregel in js/grid.js (polygonCells, „sehr kleines Polygon“): die Zelle des
  // Schwerpunkts. Die Prognose startet also NIE leer – aber auch nie kleiner als eine Zelle.
  const zellen = (r, offsetM) => {
    const g = Grid.makeGrid(LAT0, LON0, 500, P.grid.cellM, CL);
    const pr = Grid.makeProjection(LAT0, LON0);
    const [cLat, cLon] = pr.toLatLng(offsetM, offsetM);
    const prc = Grid.makeProjection(cLat, cLon);
    const ring = Array.from({ length: 24 }, (_, k) => prc.toLatLng(Math.sin((k / 24) * 2 * Math.PI) * r, Math.cos((k / 24) * 2 * Math.PI) * r));
    return Grid.polygonCells(g, ring).length;
  };
  assert.equal(P.grid.cellM, 25, "die Zahlen unten gelten für 25 m Zellweite");
  // Mittelpunkt auf einem Zellmittelpunkt
  assert.equal(zellen(10, 0), 1, "10 m -> genau eine Zelle (625 m², Kreisfläche wäre 314 m²)");
  assert.equal(zellen(25, 0), 4);
  assert.equal(zellen(50, 0), 12);
  assert.equal(zellen(100, 0), 52);
  assert.equal(zellen(200, 0), 208);
  // Mittelpunkt auf einer Zellgrenze: die Zellenzahl hängt von der Lage ab, 10 m bleibt eine Zelle
  assert.equal(zellen(10, 12.5), 1);
  assert.equal(zellen(25, 12.5), 3);
  // Jeder Radius bis 15 m ist vom 10-m-Radius NICHT zu unterscheiden (Auflösungsgrenze)
  for (const r of [2, 5, 10, 12, 15]) assert.equal(zellen(r, 0), 1, `${r} m`);
  // 25 m ist dagegen messbar größer als 10 m – die Auswahl bewirkt etwas, nur gequantelt
  assert.ok(zellen(25, 0) > zellen(10, 0));
});

// =================================================================== Festlegung: Schreibweise der Ortsangaben
test("Ortsangaben: erster Buchstabe groß, Fahrzeugtyp-Kürzel unverändert (Festlegung 29.11.2026)", () => {
  const o = Dispatch.ortLabel;
  // Ortskürzel aus den technischen Kennungen
  assert.equal(o("ru-winterscheid"), "Ru-Winterscheid");
  assert.equal(o("hn-uckerath"), "Hn-Uckerath");
  assert.equal(o("nkl-rheidt"), "Nkl-Rheidt");
  assert.equal(o("hon-aeg"), "Hon-Aeg");
  assert.equal(o("sa-muelldorf"), "Sa-Muelldorf");
  // Bindestrich-Ortsteile: jeder Teil groß
  assert.equal(o("bad-honnef"), "Bad-Honnef");
  assert.equal(o("sankt-augustin"), "Sankt-Augustin");
  assert.equal(o("much-marienfeld"), "Much-Marienfeld");
  // Präpositionen bleiben klein
  assert.equal(o("haus-am-berg"), "Haus-am-Berg");
  assert.equal(o("roesrath-an-der-suelz"), "Roesrath-an-der-Suelz");
  // Umlaut am Wortanfang
  assert.equal(o("äscherfeld"), "Äscherfeld");
  assert.equal(o("ölberg-nord"), "Ölberg-Nord");
  // Eigene Gemeindeteile: eingeführte Großkürzel (so auch in den Vorgaben des Auftraggebers,
  // z. B. „HLF 20 SE“) – bleiben zweistellig groß
  assert.equal(o("lz-nk"), "NK");
  assert.equal(o("lz-se"), "SE");
  // Fahrzeugtyp-Kürzel laufen unverändert durch (sie werden NICHT ausgeschrieben)
  for (const t of ["LF 10", "HLF 20", "TLF 4000", "MLF", "TSF", "GW-L", "SW 2000", "LF 20 KatS", "DLK 23-12", "ELW 1"]) {
    assert.equal(o(t), t, t);
  }
  // Bereits gepflegte Namen bleiben unangetastet
  assert.equal(o("Löschzug Winterscheid"), "Löschzug Winterscheid");
  assert.equal(o("Feuer- und Rettungswache Neuenhof"), "Feuer- und Rettungswache Neuenhof");
  assert.equal(o(""), "");
  assert.equal(o(null), "");
});

test("data/fahrzeuge.json: Anzeigefelder sind groß geschrieben, Kennungen bleiben unverändert", () => {
  const roh = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fahrzeuge.json"), "utf8"));
  // Felder, die in der App als Text angezeigt werden: kein Kleinbuchstabe am Anfang.
  const ANZEIGE = ["bezeichnung", "name", "kommune", "einheit", "wache_name", "adresse", "funkrufname", "typ"];
  const schlecht = [];
  const pruefe = (obj, wo) => {
    for (const k of ANZEIGE) {
      const v = obj[k];
      if (typeof v !== "string" || !v) continue;
      const c = v[0];
      if (c === c.toLocaleLowerCase("de-DE") && c !== c.toLocaleUpperCase("de-DE")) schlecht.push(`${wo}.${k} = ${JSON.stringify(v)}`);
    }
  };
  for (const v of roh.fahrzeuge) pruefe(v, `fahrzeug ${v.id}`);
  for (const w of roh.wachen) pruefe(w, `wache ${w.id}`);
  assert.deepEqual(schlecht, [], `kleingeschriebene Anzeigefelder:\n${schlecht.join("\n")}`);

  // AUSDRÜCKLICHE AUSNAHMEN, die kleingeschrieben bleiben MÜSSEN und hier festgehalten werden:
  //  - id und wache: technische Kennungen. Sie stehen in PARAMS.pflichtFahrzeuge
  //    ("se-hlf20", "se-lfkats", "se-lf20"), in PARAMS.grundschutz.wachen und
  //    PARAMS.bereitschaftEigeneWehr.wachenTeil ("lz-nk"/"lz-se"), in den Quellen-URLs und als
  //    Schlüssel der lokal gespeicherten Nutzereinstellungen. Eine Umbenennung wäre ein stiller
  //    Ausfall verbindlicher Vorgaben.
  //  - quelle / adresse_quelle / tank_quelle / pumpe_quelle / bemerkung / koordinate_status /
  //    gelaendegaengig_quelle: URLs, Domainnamen (ffnkse.de, bos-fahrzeuge.info) und Fließtext.
  //  - gelaendegaengig ("ja"/"unbekannt") und quelle_typ ("offiziell"): Aufzählungswerte.
  assert.equal(roh.fahrzeuge.every((v) => /^[a-z0-9-]+$/.test(v.id)), true, "Fahrzeugkennungen bleiben technisch klein");
  assert.equal(roh.wachen.every((w) => /^[a-z0-9-]+$/.test(w.id)), true, "Wachenkennungen bleiben technisch klein");
  for (const id of P.pflichtFahrzeuge) assert.ok(roh.fahrzeuge.some((v) => v.id === id), `Pflichtfahrzeug ${id} muss unter dieser Kennung auffindbar bleiben`);
  for (const id of P.grundschutz.wachen) assert.ok(roh.wachen.some((w) => w.id === id), `Gerätehaus ${id} muss unter dieser Kennung auffindbar bleiben`);
  for (const id of Object.keys(P.bereitschaftEigeneWehr.wachenTeil)) assert.ok(roh.wachen.some((w) => w.id === id), `Bereitschaftsvorgabe: ${id} fehlt`);
});

test("Loader: js/rollen.js ist in index.html eingehängt (vor js/app.js)", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  // Seit 0.9.3 steht die Dateiliste als JSON-Datenblock in index.html (CSP ohne 'unsafe-inline').
  const js = JSON.parse(html.match(/<script type="application\/json" id="wb-manifest">([\s\S]*?)<\/script>/)[1]).js;
  assert.ok(js.includes("js/rollen.js"), "js/rollen.js fehlt im Loader");
  assert.ok(js.indexOf("js/rollen.js") < js.indexOf("js/app.js"), "js/rollen.js muss vor js/app.js geladen werden");
  const src = fs.readFileSync(path.join(ROOT, "js/rollen.js"), "utf8");
  assert.ok(!/\bimport\s+.*\bfrom\b/.test(src), "klassisches Skript erwartet (kein ES-Import)");
  assert.ok(!/cdn\.|unpkg\.com|jsdelivr/.test(src), "kein CDN-Verweis");
  assert.match(src, /29\.11\.2026/, "Festlegung mit Datum im Kopfkommentar");
});
