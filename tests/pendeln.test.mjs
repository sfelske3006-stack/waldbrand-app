// 0.9.6 (A): „Pendeln zuerst“ – Festlegung Auftraggeber 23.12.2026. Synthetische Lagen, keine Einsatzdaten.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { lage7 } from "../tools/mess-nachruecker.mjs";
const require = createRequire(import.meta.url);
const Rollen = require("../js/rollen.js");
const P = require("../js/params.js");

let LAGE = null;
/** Lage 7b mit 100 m Startradius: 6 Nachrücker, ein gebrauchter Tanker stand bis 0.9.5 an der Flanke. */
const lage = async () => (LAGE = LAGE || await lage7(true, { r: 100 }));

test("0.9.6 (A): gebrauchter Tanker bleibt für das Pendeln frei, Becken früher bereit, Rollentrennung hält", async () => {
  assert.equal(P.suggestions.pendelVorNachruecker, true);
  const L = await lage();
  const { sug, info } = Rollen.mitPendelVorrang(L);
  assert.equal(info.angewendet, true, JSON.stringify(info));
  assert.ok(info.nachher.beckenMin < info.vorher.beckenMin, JSON.stringify(info));
  assert.ok(info.fahrzeuge.length >= 1);
  assert.deepEqual([...sug.pendelVorgesehen].sort(), [...info.fahrzeuge].sort());
  const rollen = Rollen.assign(sug, P);
  const { plan } = L.runWater(L.waterInput(sug));
  for (const id of info.fahrzeuge) {
    assert.equal(rollen.byId.get(id), undefined, `${id} hat keine Rolle im Reiter „Lage“`);
    assert.notEqual(plan.vehicles.find((v) => v.id === id).role, "reserve", `${id} wird im Reiter „Wasser“ wirklich eingesetzt`);
  }
  assert.ok(sug.notes.some((n) => /Für den Pendelverkehr freigehalten/.test(n)));
});

test("0.9.6 (A): Einsatzaufgaben, Pflichtfahrzeuge und Grundschutz werden durch die Regel nicht angetastet", async () => {
  const L = await lage();
  const alt = Rollen.mitPendelVorrang({ ...L, aktiv: false }), neu = Rollen.mitPendelVorrang(L);
  assert.equal(alt.info.angewendet, false);
  const fest = (s) => s.vehicles.filter((v) => !v.spaet && !["Flanke", "Bereitstellung"].includes(v.taskKind)).map((v) => `${v.vehicleId}:${v.task}`);
  assert.deepEqual(fest(neu.sug), fest(alt.sug));
  assert.deepEqual(neu.sug.grundschutz.map((a) => a.vehicle && a.vehicle.id), alt.sug.grundschutz.map((a) => a.vehicle && a.vehicle.id));
  // selbst ausdrücklich verlangt: ein Pflichtfahrzeug wird nie freigehalten
  const s = L.compute({ pendelReserve: new Set(P.pflichtFahrzeuge) });
  assert.deepEqual(s.pendelVorgesehen, []);
});

test("Messlage 7b: Hydrant und Saugstelle werden als solche eingestuft (nicht als „Typ offen“)", async () => {
  const L = await lage();
  const { plan } = L.runWater(L.waterInput(L.compute({})));
  assert.deepEqual(plan.sources.map((s) => s.typ), ["hydrant", "offen"]);
});

test("0.9.6 (A): ohne Entnahmestelle bleibt der Vorschlag unverändert", async () => {
  const L = await lage7(false, { r: 100 });
  const { sug, info } = Rollen.mitPendelVorrang(L);
  assert.equal(info.angewendet, false);
  assert.equal(info.grund, "keine Entnahmestelle");
  assert.deepEqual(sug.pendelVorgesehen, []);
});

test("0.9.6 (A): Freihalten gilt nur bei früherem Becken und nie, wenn es den Erstfahrzeugen in beidem schadet", () => {
  const sug = (o) => ({ o, vehicles: [{ vehicleId: "t1", spaet: !o.ohneNachruecker, task: "Nachrücker" }] });
  const res = (unmetL, readyMin, firstDryMin = 30) => ({
    plan: { sources: [{}], consumers: [{ id: "e", basinId: "B1" }], vehicles: [{ id: "t1", role: "pendel" }] },
    sim: { consumers: [{ id: "e", spaet: false, unmetL, firstDryMin }], basins: [{ id: "B1", readyMin }] },
  });
  const lauf = (nachher) => Rollen.mitPendelVorrang({
    compute: sug, waterInput: (s) => ({ sources: [{}], s }),
    runWater: ({ s }) => (s.o.pendelReserve ? nachher : res(1000, 27)),
  }).info;
  assert.equal(lauf(res(900, 24)).angewendet, true);
  assert.equal(lauf(res(900, 26.5)).angewendet, false, "Becken weniger als 1 min früher bereit");
  assert.equal(lauf(res(1100, 24, 60)).angewendet, true, "etwas mehr Fehlmenge, aber erst viel später trocken");
  assert.equal(lauf(res(1100, 24, 20)).angewendet, false, "mehr Fehlmenge UND früher trocken");
});

test("0.9.7: strenger Vorrang – Lage 7b, den Erstfahrzeugen fehlt mindestens 20 % weniger Wasser", async () => {
  assert.equal(P.wasser.bedarf.vorrangStreng, true);
  const L = await lage();
  const { sug } = Rollen.mitPendelVorrang(L);
  const lauf = (streng) => {
    const i = L.waterInput(sug), W = structuredClone(i.W);
    W.bedarf.vorrangStreng = streng;
    const r = L.runWater({ ...i, W });
    return { erst: Rollen.erstVersorgung(r), becken: r.plan.basins.length };
  };
  const alt = lauf(false), neu = lauf(true);
  assert.ok(neu.erst.unmetL < alt.erst.unmetL * 0.8, `${Math.round(neu.erst.unmetL)} l gegen ${Math.round(alt.erst.unmetL)} l`);
  assert.ok(neu.erst.dryMin > alt.erst.dryMin, `${neu.erst.dryMin} gegen ${alt.erst.dryMin} min`);
  assert.equal(neu.becken, alt.becken);
});
