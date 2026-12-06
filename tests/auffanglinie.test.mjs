/*
 * Unit-Tests zu Version 0.9.3, Punkt B: „Zu späte Fahrzeuge auf die erste Linie.“
 * (Festlegung Auftraggeber 05.12.2026, Wortlaut: „Statt einer zweiten Linie verstärken sie die
 * erste, die in allen acht Lagen nicht durchgehend besetzt ist. Der Mechanismus ist vorhanden.
 * Preis: keine Tiefe in der Abwehr, nur eine Linie.“)
 *
 * Alle Lagen sind SYNTHETISCH: gleichmäßiger Brennstoff, konstantes Wetter, erfundene
 * Wachenkoordinaten. Keine echten Einsatzdaten. Ohne OSM-Daten erzeugt lineSuggestions() genau
 * EINE geometrische Linie je Bereitschaftsstufe; die Linie der zweiten Stufe ist dieselbe
 * Konstruktion zum späteren Prüfzeitpunkt und scheitert deshalb reproduzierbar am
 * Mindestabstand lineMinSeparationM (gemessen und begründet in docs/assumptions.md, BEFUND 2).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const P = require("../js/params.js");
const Grid = require("../js/grid.js");
globalThis.Grid = Grid;
globalThis.TerrainWind = require("../js/terrain.js");
globalThis.Dispatch = require("../js/dispatch.js");
const F = require("../js/model.js");
globalThis.FireModel = F;
globalThis.Contour = require("../js/contour.js");
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
require("../js/protocol.js");
const Suggest = require("../js/suggest.js");

const CL = Object.keys(P.fuelClasses);
const clone = (o) => JSON.parse(JSON.stringify(o));
const wx = (n, o) => Array.from({ length: n }, () => ({ windKmh: 12, windDirDeg: 270, tempC: 26, rh: 30, rain24: 0, rain72: 0, ...o }));
const HL = (id, wache) => ({ id, typ: "HLF 20", bezeichnung: `HLF ${id}`, wache, loeschfahrzeug: true, tank_l: 1600, verfuegbar: true });

/** Einmal rechnen und für alle Tests wiederverwenden (Ensemble ist der teure Teil). */
let BASIS = null;
async function basis() {
  if (BASIS) return BASIS;
  const g = Grid.makeGrid(50.85, 7.33, 4000, 25, CL);
  g.fuel.fill(CL.indexOf("nadelwald"));
  const poly = Array.from({ length: 16 }, (_, k) => g.proj.toLatLng(Math.sin((k / 16) * 2 * Math.PI) * 50, Math.cos((k / 16) * 2 * Math.PI) * 50));
  const ign = Grid.polygonCells(g, poly);
  const res = await F.runEnsemble({ grid: g, classList: CL, ignition: ign, weatherHours: wx(7, { windKmh: 12 }), P, runs: 12 });
  const m = F.metrics(res, g, ign, P);
  BASIS = { g, ign, res, mainDir: m.mainDirDeg };
  return BASIS;
}
/** Synthetische Wachen: eine nahe (rechtzeitig), eine in `km` Entfernung westlich (zu spät). */
function wachen(g, km) {
  const [la, lo] = g.proj.toLatLng(-2000, 0);
  return [
    { id: "wn", name: "Teststandort nah (synthetisch)", kommune: "Testkommune", lat: la, lon: lo, typ: "FF" },
    { id: "wf", name: "Teststandort fern (synthetisch)", kommune: "Testkommune", lat: 50.85, lon: 7.33 - km / (111.195 * Math.cos((50.85 * Math.PI) / 180)), typ: "FF" },
  ];
}
const FAHRZEUGE = [HL("n1", "wn"), HL("n2", "wn"), ...Array.from({ length: 6 }, (_, k) => HL(`f${k + 1}`, "wf"))];
async function plan(km, p = P) {
  const b = await basis();
  return Suggest.compute(b.g, b.res, null, b.ign, FAHRZEUGE, p, b.mainDir, null, { stations: wachen(b.g, km), maxAnfahrtMin: 900 });
}

test("0.9.3 (B): zweite Linie scheitert am Mindestabstand – zu späte Fahrzeuge landen auf der ERSTEN Linie", async () => {
  const s = await plan(60);
  // Voraussetzung der Prüfung: es gibt eine erste Linie, keine zweite Stufe, und zu späte Fahrzeuge
  assert.equal(s.lines.length, 1, "genau eine Linie (ohne OSM)");
  assert.ok(!s.lines.some((l) => l.secondStage), "keine Auffanglinie der zweiten Stufe");
  assert.ok(s.notes.some((n) => /Keine zweite Riegelstellung .* nur Lagen zu nah an der ersten Linie/.test(n)),
    `Grund muss der Mindestabstand sein: ${s.notes.filter((n) => /zweite Riegelstellung/.test(n)).join(" | ")}`);
  assert.ok(Object.keys(s.dispatch.late).length >= 1, "es gibt für die erste Linie zu späte Fahrzeuge");

  const nachr = s.vehicles.filter((v) => v.spaet);
  assert.ok(nachr.length >= 1, `mindestens ein Nachrücker, bekommen: ${nachr.length} (${JSON.stringify(s.nachrueck)})`);
  for (const v of nachr) {
    assert.equal(v.lineId, s.lines[0].id, "Nachrücker stehen an der ERSTEN Linie");
    assert.equal(v.taskKind, "Riegel");
    assert.match(v.task, /Nachrücker/);
    // Punkt B5: der Begründungstext nennt den Grund
    assert.match(v.reason, /NACHRÜCKER/);
    assert.match(v.reason, /zweite Riegelstellung .* nicht zustande gekommen/);
    assert.match(v.reason, /verstärkt es die erste Linie/);
    // Es sind wirklich die zu späten Fahrzeuge
    assert.ok(v.readyMin + P.suggestions.lineMinLeadMin > s.lines[0].minArrivalMin, "Nachrücker war für die Linie zu spät");
  }
  // Platzrechnung: Grundbesetzung + Nachrücker überschreiten die Plätze der Linie nicht
  const anLinie = s.vehicles.filter((v) => v.lineId === s.lines[0].id && v.taskKind === "Riegel").length;
  const platz = Math.min(P.suggestions.maxVehiclesPerLine, Math.ceil(s.lines[0].lengthM / P.suggestions.sectionPerVehicleM));
  assert.ok(anLinie <= platz, `${anLinie} Fahrzeuge auf ${platz} Plätzen`);
  assert.equal(s.nachrueck.zugeordnet, nachr.length);

  // Punkt B2: die Lückenrechnung darf die Nachrücker NICHT als rechtzeitig besetzt zählen
  const luecke = s.notes.find((n) => /NICHT durchgehend besetzt/.test(n));
  assert.ok(luecke, "Lückenhinweis bleibt");
  const rechtzeitig = s.vehicles.filter((v) => v.lineId === s.lines[0].id && v.taskKind === "Riegel" && !v.spaet).length;
  assert.ok(luecke.includes(`${rechtzeitig} Fahrzeug(e) × ${P.suggestions.sectionPerVehicleM} m`),
    `Lückenrechnung zählt nur die rechtzeitigen (${rechtzeitig}): ${luecke}`);
  assert.ok(luecke.includes(`${nachr.length} Nachrücker stehen zusätzlich auf der Linie`), luecke);
});

test("0.9.3 (B): ist die erste Linie voll, ändert sich nichts – kein Nachrücker", async () => {
  const p = clone(P);
  p.suggestions.maxVehiclesPerLine = 1; // Linie bietet genau einen Platz, der rechtzeitig besetzt wird
  const s = await plan(60, p);
  assert.ok(s.lines.length >= 1);
  const anLinie = s.vehicles.filter((v) => v.lineId === s.lines[0].id && v.taskKind === "Riegel");
  assert.equal(anLinie.length, 1, "der eine Platz ist besetzt");
  assert.equal(anLinie[0].spaet, undefined, "und zwar rechtzeitig, nicht durch einen Nachrücker");
  assert.equal(s.vehicles.filter((v) => v.spaet).length, 0, "kein Nachrücker");
  assert.equal(s.nachrueck.zugeordnet, 0);
  assert.ok(s.nachrueck.kandidaten >= 1, "es hätte Bewerber gegeben");
  assert.ok(s.notes.some((n) => /Keine Verstärkung der ersten Linie durch zu späte Fahrzeuge/.test(n) && /bereits voll/.test(n)),
    `Hinweis „voll“: ${s.notes.filter((n) => /Verstärkung der ersten Linie/.test(n)).join(" | ")}`);
});

test("0.9.3 (B): sperrt die Zellprüfung den Abschnitt, wird NICHT zugeordnet (Sicherheitsregel unverändert)", async () => {
  // Wache 222 km entfernt: löschbereit erst nach rund 400 min. Die „möglich“-Front steht an der
  // Linie nach rund 68 min; der Abschnitt liegt beim Eintreffen also längst in der Zone.
  const s = await plan(222);
  assert.ok(s.lines.length >= 1);
  assert.ok(!s.lines.some((l) => l.secondStage));
  assert.ok(s.nachrueck.kandidaten >= 1, "es gibt zu späte Fahrzeuge, die sich bewerben");
  assert.equal(s.nachrueck.zugeordnet, 0, "kein Fahrzeug wird zugeordnet");
  assert.ok(s.nachrueck.zelleGesperrt >= 1, `Grund muss die Zellprüfung sein: ${JSON.stringify(s.nachrueck)}`);
  assert.match(s.nachrueck.letzterGrund, /Abschnitt beim Eintreffen nicht mehr frei/);
  assert.match(s.nachrueck.letzterGrund, /„möglich“-Zone zum Prüfzeitpunkt/);
  assert.equal(s.vehicles.filter((v) => v.spaet).length, 0, "kein Fahrzeug auf der Linie");
  // Begründung landet am Fahrzeug (Bereitstellungsraum), nicht nur in einer Zahl
  const betroffen = s.vehicles.find((v) => /nicht mehr frei/.test(v.reason || ""));
  assert.ok(betroffen, "Begründung je Fahrzeug nachvollziehbar");
  assert.notEqual(betroffen.taskKind, "Riegel");
});

test("0.9.3 (B): die Zellregel ist dieselbe Funktion wie überall (lineCellOk/lineCellsOk), nur zu einem anderen Zeitpunkt", async () => {
  const b = await basis();
  const tP = Suggest.possibleTimes(b.res, P);
  const n = b.g.nx * b.g.ny;
  // Prüfkontext zu einem Zeitpunkt bauen – genau wie js/suggest.js es für Nachrücker tut
  const ctxZum = (min) => {
    const mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (tP[i] <= min) mask[i] = 1;
    for (const i of b.ign) mask[i] = 1;
    return { readyMask: mask, distReady: Suggest.distanceTo(b.g, mask), tP, checkMin: min };
  };
  // eine Zelle, die der Brand sicher erreicht (endliche Ankunftszeit)
  let k = -1;
  for (let i = 0; i < n; i++) if (Number.isFinite(tP[i]) && tP[i] > 60 && tP[i] < 120) { k = i; break; }
  assert.ok(k >= 0, "Testzelle gefunden");
  const t = tP[k];
  assert.equal(Suggest.lineCellOk(ctxZum(t + 30), P, k), false, "nach dem Eintreffen der Front gesperrt");
  const frueh = ctxZum(Math.max(0, t - 120));
  assert.equal(Suggest.lineCellOk(frueh, P, k), frueh.distReady[k] >= P.suggestions.lineClearanceM,
    "vorher nur frei, wenn auch der Mindestabstand eingehalten ist");
  const r = Suggest.lineCellsOk(ctxZum(t + 30), P, [k]);
  assert.equal(r.ok, false);
  assert.equal(r.bad, 1);
  assert.match(r.reason, /Mindestabstand 50 m/);
});

test("0.9.4 (B): Nachrücker sind Wasser-Abnehmer mit ihrer EIGENEN, späten Bereitschaftszeit", async () => {
  const Water = require("../js/water.js");
  const s = await plan(60);
  const nachr = s.vehicles.filter((v) => v.spaet);
  assert.ok(nachr.length >= 1, "Voraussetzung: es gibt Nachrücker");
  const cons = Water.consumersFromSuggestions(s);
  const byId = new Map(cons.map((c) => [c.id, c]));
  for (const v of nachr) {
    const c = byId.get(v.vehicleId);
    assert.ok(c, `Nachrücker ${v.vehicleId} ist Abnehmer`);
    assert.equal(c.kind, "Riegel");
    assert.equal(c.spaet, true);
    assert.equal(c.readyMin, Math.round(v.readyMin), "Bereitschaftszeit des Fahrzeugs, nicht der Linie");
    assert.ok(c.readyMin + P.suggestions.lineMinLeadMin > s.lines[0].minArrivalMin, "später als die Linie es verlangt");
  }
  // Die rechtzeitig eingeplanten Fahrzeuge der Linie sind früher bereit als jeder Nachrücker.
  const frueh = cons.filter((c) => !c.spaet && c.lineId === s.lines[0].id);
  assert.ok(frueh.length >= 1);
  assert.ok(Math.max(...frueh.map((c) => c.readyMin)) <= Math.min(...cons.filter((c) => c.spaet).map((c) => c.readyMin)));
});
