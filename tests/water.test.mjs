// Tests Modul Wasserversorgung (Entwurf). Start: node --test tests/water.test.mjs
// Synthetische Szenarien (KEINE echten Entnahmestellen). Alle Zahlen sind Annahmen aus js/water-params.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WP = require("../js/water-params.js");
const Water = require("../js/water.js");
const Dem = require("../js/dem.js");

const params = (over = {}) => {
  const W = JSON.parse(JSON.stringify(WP));
  for (const [k, v] of Object.entries(over)) Object.assign(W[k], v);
  return W;
};
const pr = Water.makeProj(50.85, 7.35);
const at = (x, y) => { const [lat, lon] = pr.toLL(x, y); return { lat, lon }; };
const hydrant = (id, x, y, tags = {}) => ({ id, ...at(x, y), kind: "fire_hydrant", tags: { emergency: "fire_hydrant", ...tags }, source: "OSM", verified: false });
const veh = (id, typ, tank, pump, anf, extra = {}) => ({ id, typ, bezeichnung: `${typ} (${id})`, kommune: "Testkommune", tank_l: tank, pumpe_lpm: pump, anfahrtMin: anf, ...extra });
const cons = (id, x, y, readyMin, kind = "Riegel", extra = {}) => ({ id, label: id, ...at(x, y), readyMin, tankL: 2000, kind, ...extra });
const base = (W, o) => ({ W, consumers: [], vehicles: [], sources: [], basins: null, terrain: null, hazard: null, roads: null, ...o });

/** Massenbilanz und Grenzen je Becken: 0 <= Füllstand <= Volumen, Füllstand(t+1) = Füllstand(t) + Zufluss - Abfluss. */
function checkBalance(sim, W) {
  for (const b of sim.basins) {
    for (let k = 0; k <= sim.N; k++) {
      assert.ok(b.level[k] >= -1e-9, `${b.id} t=${k}: Füllstand negativ (${b.level[k]})`);
      assert.ok(b.level[k] <= W.becken.volumenL + 1e-6, `${b.id} t=${k}: Überlauf (${b.level[k]})`);
    }
    for (let k = 0; k < sim.N; k++) {
      const exp = b.level[k] + (b.inflow[k] - b.outflow[k]) * sim.dt;
      assert.ok(Math.abs(b.level[k + 1] - exp) < 1e-6, `${b.id} t=${k}: Bilanz ${b.level[k + 1]} != ${exp}`);
    }
  }
}

// ------------------------------------------------------------------------------------------------ Pendelzyklus
test("Pendelzyklus: Handbeispiel TLF 4000 an Hydrant 800 l/min, 2 km Luftlinie", () => {
  const W = params();
  const s = Water.classifySource(hydrant("h", 0, 0), W);
  const b = { ...at(0, 2000), slowM: 0 };
  s.slowM = 0;
  const c = Water.cycle({ tank_l: 4000, pumpe_lpm: 2000 }, s, b, W);
  // Handrechnung: Weg 2.000 m x 1,3 = 2,6 km bei 25 km/h = 6,24 min je Richtung
  //   Füllen 3 min Rüsten + 4.000 l / min(800 Hydrant, 2.000 Pumpe, 1.600 Füllgrenze) = 3 + 5 = 8 min
  //   Entleeren 2 min Rüsten + 4.000 l / 1.600 l/min = 4,5 min; Umlauf 8 + 6,24 + 4,5 + 6,24 = 24,98 min
  assert.ok(Math.abs(Water.distM(s, b) - 2000) < 0.5);
  assert.ok(Math.abs(c.driveMin - 6.24) < 0.01, `Fahrt ${c.driveMin}`);
  assert.equal(c.fillMin, 8);
  assert.equal(c.unloadMin, 4.5);
  assert.ok(Math.abs(c.cycleMin - 24.98) < 0.01, `Umlauf ${c.cycleMin}`);
  assert.ok(Math.abs(c.lpm - 4000 / 24.98) < 0.1, `Lieferung ${c.lpm}`); // ca. 160 l/min
});

test("Pendelzyklus: Simulation trifft das Handbeispiel (14 Entleerungen in 6 h)", () => {
  const W = params();
  // Becken liegt 2 km vom Hydranten; Abnehmer brauchen mehr als geliefert wird (Becken nie voll)
  const r = Water.run(base(W, {
    consumers: [cons("A1", 0, 2000, 0, "Riegel", { demandLpm: 1000, tankL: 0 })],
    vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 10)],
    sources: [hydrant("h", 0, 0)],
    basins: [{ id: "B1", ...at(0, 2000) }],
  }));
  const v = r.sim.vehicles.find((x) => x.id === "tlf");
  // erste Entleerung (voll angereist): 10 + 4,5 = 14,5 min, danach alle 24,98 min
  const expected = 1 + Math.floor((360 - 14.5) / 24.98);
  assert.equal(v.cycles, expected, `Entleerungen ${v.cycles} statt ${expected}`);
  assert.equal(Math.round(v.deliveredL), 4000 * expected);
  checkBalance(r.sim, W);
});

// ------------------------------------------------------------------------------------------------ Grenze
test("Grenze Schlauchleitung vs. Pendelverkehr bei maxSchlauchwegM (konfigurierbar)", () => {
  const mk = (W, luftM) => Water.planSupply(base(W, {
    consumers: [cons("A1", 0, luftM, 30)],
    vehicles: [veh("lf1", "LF 20", 2000, 2000, 15), veh("lf2", "LF 10", 1200, 1000, 18), veh("tlf", "TLF 3000", 3000, 2000, 25)],
    sources: [hydrant("h", 0, 0)],
    basins: [{ id: "B1", ...at(0, luftM) }],
  }));
  const W = params();
  const inside = mk(W, 590 / W.schlauch.umwegFaktor); // Schlauchweg 590 m
  const outside = mk(W, 610 / W.schlauch.umwegFaktor); // Schlauchweg 610 m
  assert.equal(inside.basins[0].supply.kind, "schlauch");
  assert.ok(Math.abs(inside.basins[0].supply.hose.lengthM - 590) < 0.5);
  assert.equal(inside.vehicles.find((v) => v.role === "pumpe").cls.stufe, 3, "Pumpe an der Entnahmestelle: Löschfahrzeug, nicht der Tanker");
  assert.equal(outside.basins[0].supply.kind, "pendel");
  assert.ok(outside.vehicles.some((v) => v.role === "pendel"));
  const W2 = params({ schlauch: { maxSchlauchwegM: 800 } });
  assert.equal(mk(W2, 610 / W2.schlauch.umwegFaktor).basins[0].supply.kind, "schlauch");
});

test("Förderstrecke: Höhenunterschied erfordert Verstärkerpumpe, ohne zweite Pumpe weniger Durchfluss", () => {
  const W = params();
  const s = Water.classifySource(hydrant("h", 0, 0, { flow_rate: "1600" }), W);
  const b = at(0, 450); // Schlauchweg 540 m
  const flat = { elevation: () => 200 };
  const slope = { elevation: (lat) => 200 + ((lat - s.lat) * 111195) * (40 / 450) }; // +40 m auf 450 m
  const h0 = Water.hoseDesign(s, b, flat, W, 800);
  // Reibung 1,0 bar/100 m bei 800 l/min: 5,4 bar <= 8 - 1,5 = 6,5 bar -> eine Pumpe
  assert.equal(h0.pumps, 1); assert.equal(h0.boosters, 0);
  assert.ok(Math.abs(h0.lossBar - 5.4) < 1e-9);
  const h1 = Water.hoseDesign(s, b, slope, W, 800);
  // 5,4 bar + 40 m x 0,1 bar/m = 9,4 bar > 6,5 -> zwei Pumpen (eine Verstärkerpumpe)
  assert.ok(Math.abs(h1.dhMaxM - 40) < 0.5, `dh ${h1.dhMaxM}`);
  assert.equal(h1.pumps, 2); assert.equal(h1.boosters, 1);
  const h2 = Water.hoseDesign(s, b, slope, W, 800, 1);
  // nur eine Pumpe: Q = 800 x sqrt((6,5 - 4,0) / 5,4) = ca. 544 l/min
  assert.equal(h2.reduced, true);
  assert.ok(Math.abs(h2.flowLpm - 800 * Math.sqrt(2.5 / 5.4)) < 2, `Q ${h2.flowLpm}`);
});

test("DGM aus dem Projekt (nur lesen): Höhenprofil einer Förderstrecke plausibel", { skip: !fs.existsSync(path.join(HERE, "../data/dgm25.bin")) && "data/dgm25.bin fehlt" }, () => {
  const meta = JSON.parse(fs.readFileSync(path.join(HERE, "../data/dgm25.json"), "utf8"));
  const buf = fs.readFileSync(path.join(HERE, "../data/dgm25.bin"));
  const dem = Dem.fromBuffer(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const terrain = { elevation: (lat, lon) => dem.sample(lat, lon) };
  const W = params();
  const s = { ...Water.classifySource(hydrant("h", 0, 0), W) };
  const p = Water.hoseProfile(s, at(300, 300), terrain, W);
  assert.equal(p.ok, true);
  assert.ok(p.z0 > 50 && p.z0 < 400, `Höhe ${p.z0}`);
  assert.ok(p.dhMax >= 0 && p.dhMax < 150);
});

// ------------------------------------------------------------------------------------------------ Becken
test("Becken: läuft nie über, Zufuhr wird gedrosselt; Massenbilanz exakt", () => {
  const W = params();
  const r = Water.run(base(W, {
    consumers: [cons("A1", 0, 300, 20, "Objektschutz")], // 2 x 100 l/min
    vehicles: [veh("lf1", "LF 20", 2000, 2000, 10)],
    sources: [hydrant("h", 0, 0)],
  }));
  const b = r.sim.basins[0];
  assert.equal(r.plan.basins[0].supply.kind, "schlauch");
  assert.equal(b.maxLevel, W.becken.volumenL);
  assert.ok(b.throttledL > 0, "Förderstrecke muss gedrosselt werden");
  for (let k = 0; k < r.sim.N; k++) if (b.level[k] >= W.becken.volumenL - 1e-9) assert.ok(b.inflow[k] <= b.outflow[k] + W.becken.volumenL - b.level[k] + 1e-6);
  assert.equal(r.sim.kpi.totalUnmetL, 0);
  checkBalance(r.sim, W);
});

test("Becken ohne Versorgung bleibt leer; Abnehmer nutzt den eigenen Tank bis leer", () => {
  const W = params();
  const r = Water.run(base(W, { consumers: [cons("A1", 0, 0, 30, "Riegel", { tankL: 1500 })], vehicles: [], sources: [] }));
  const b = r.sim.basins[0], c = r.sim.consumers[0];
  assert.equal(b.readyMin, Infinity);
  assert.ok(b.level.every((v) => v === 0));
  assert.equal(c.firstDryMin, 30 + 1500 / 300); // 300 l/min ab 30 min
  assert.equal(c.fromTankL, 1500);
  assert.equal(Math.round(c.unmetL), (360 - 35) * 300);
  assert.ok(r.sim.diagnosis.some((d) => d.code === "becken_ohne_versorgung"));
});

test("Becken leert sich mit dem Verbrauch und meldet das erste Leerlaufen", () => {
  const W = params();
  // ein TLF mit weitem Weg: Becken wird gefüllt und läuft zwischen den Lieferungen leer
  const r = Water.run(base(W, {
    consumers: [cons("A1", 0, 3000, 0, "Riegel", { tankL: 0 })],
    vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 10)],
    sources: [hydrant("h", 0, 0)],
    basins: [{ id: "B1", ...at(0, 3000) }],
  }));
  const b = r.sim.basins[0];
  assert.ok(b.firstEmptyMin !== null && b.firstEmptyMin > b.firstFillMin);
  // während Entnahme ohne Zufluss sinkt der Füllstand genau um 300 l/min
  let seen = 0;
  for (let k = 0; k < r.sim.N; k++) if (b.inflow[k] === 0 && b.level[k] >= 300) { assert.ok(Math.abs(b.level[k] - b.level[k + 1] - 300) < 1e-6); seen++; }
  assert.ok(seen > 10);
  checkBalance(r.sim, W);
});

// ------------------------------------------------------------------------------------------------ Warteschlange
test("Warteschlange am Hydranten: FIFO, ein Füllplatz -> Wartezeit; drei Füllplätze -> keine", () => {
  const mk = (W) => Water.simulate(Water.planSupply(base(W, {
    consumers: [cons("A1", 0, 1500, 0, "Riegel", { demandLpm: 2000, tankL: 0 })],
    vehicles: [veh("t1", "TLF 4000", 4000, 2000, 10), veh("t2", "TLF 4000", 4000, 2000, 10), veh("t3", "TLF 4000", 4000, 2000, 10)],
    sources: [hydrant("h", 0, 0, { flow_rate: "4800" })],
    basins: [{ id: "B1", ...at(0, 1500) }],
  })));
  // leer angereist: alle drei kommen gleichzeitig (10 min) am Hydranten an
  const W1 = params({ pendel: { anfahrtVoll: false } }); W1.quellen.hydrant.maxGleichzeitig = 1;
  const W3 = params({ pendel: { anfahrtVoll: false } }); W3.quellen.hydrant.maxGleichzeitig = 3;
  const s1 = mk(W1), s3 = mk(W3);
  // Füllen je 3 min Rüsten + 4.000 l / 1.600 l/min = 5,5 min: t2 wartet 5,5 min, t3 11 min (erste Runde)
  const firstFill = (sim, id) => { const v = sim.vehicles.find((x) => x.id === id); return v.state.findIndex((st) => Water.STATES[st] === "fuellen"); };
  // Zeitreihe = Zustand am Ende jeder Minute; Nachrücken aus der Warteschlange zu Beginn des nächsten
  // Minutenschritts (Diskretisierung <= 1 min): t1 füllt ab 10, t2 ab 16 (statt 15,5), t3 ab 22 (statt 21,5)
  assert.deepEqual(["t1", "t2", "t3"].map((id) => firstFill(s1, id)), [10, 17, 23], "FIFO-Reihenfolge und Füllzeit 5,5 min");
  assert.ok(s1.sources[0].waitMin >= 16.5, `Wartezeit ${s1.sources[0].waitMin}`);
  assert.equal(s1.sources[0].maxQueue, 2);
  assert.equal(s3.sources[0].waitMin, 0);
  assert.ok(s3.kpi.deliveredLpm >= s1.kpi.deliveredLpm);
  checkBalance(s1, W1);
});

// ------------------------------------------------------------------------------------------------ Fahrzeugauswahl
test("Großtanker bevorzugt für Pendelverkehr trotz längerer Anfahrt", () => {
  const W = params();
  const p = Water.planSupply(base(W, {
    consumers: [cons("A1", 0, 2500, 30)], // 300 l/min
    vehicles: [veh("lf", "LF 20", 2000, 2000, 12), veh("tlf", "TLF 3000", 3000, 2000, 25), veh("tw", "TW 17000 (Tankwagen)", 17000, null, 55, { kommune: "Hennef (Sieg)" })],
    sources: [hydrant("h", 0, 0, { flow_rate: "1600" })],
  }));
  const pend = p.vehicles.filter((v) => v.role === "pendel").map((v) => v.id);
  assert.equal(pend[0], "tw", `Reihenfolge ${pend}`);
  assert.equal(p.vehicles.find((v) => v.id === "tw").cls.label, "Großtanker");
  assert.equal(p.vehicles.find((v) => v.id === "lf").role, "reserve", "LF wird nicht gebraucht, obwohl es zuerst da wäre");
});

test("Grundschutz-, Pflicht- und NK-Fahrzeuge sind ausgeschlossen (auch wenn sie übergeben werden)", () => {
  const W = params();
  const vehicles = [
    veh("gs-hlf", "HLF 20", 2000, 2000, 12, { kommune: "Ruppichteroth" }),
    veh("se-hlf20", "HLF 20", 2000, 2000, 10, { kommune: "Neunkirchen-Seelscheid" }),
    veh("x-pflicht", "LF 20", 2000, 2000, 10, { pflicht: true }),
    veh("nk-lf20", "LF 20", 2000, 2000, 8, { kommune: "Neunkirchen-Seelscheid" }),
    veh("elw", "ELW 1", 0, null, 8),
    veh("wlf", "WLF 26 + AB Wasser", null, null, 40),
    veh("weit", "TLF 4000", 4000, 2000, 120),
    veh("ok-tlf", "TLF 4000", 4000, 2000, 30, { kommune: "Lohmar" }),
    veh("ok-hlf", "HLF 20", 2000, 2000, 14, { kommune: "Much" }),
  ];
  const exclude = { grundschutzIds: ["gs-hlf"], pflichtIds: ["se-hlf20", "se-lfkats", "se-lf20"], assignedIds: [] };
  const e = Water.eligibleSupplyVehicles(vehicles, exclude, W);
  assert.deepEqual(e.eligible.map((v) => v.id), ["ok-tlf", "ok-hlf"]);
  const why = Object.fromEntries(e.excluded.map((x) => [x.id, x.reason]));
  assert.match(why["gs-hlf"], /Grundschutz/);
  assert.match(why["se-hlf20"], /Pflicht/);
  assert.match(why["x-pflicht"], /Pflicht/);
  assert.match(why["nk-lf20"], /eigenen Kommune/);
  assert.match(why.elw, /kein Löschwasser/);
  assert.match(why.wlf, /Tankvolumen/);
  assert.match(why.weit, /Anfahrt über 90/);
  const p = Water.planSupply(base(W, { consumers: [cons("A1", 0, 2500, 30)], vehicles, exclude, sources: [hydrant("h", 0, 0)] }));
  const ids = new Set(p.vehicles.map((v) => v.id));
  for (const id of ["gs-hlf", "se-hlf20", "x-pflicht", "nk-lf20", "elw", "wlf", "weit"]) assert.ok(!ids.has(id), `${id} eingeplant`);
});

test("Fahrzeug ohne Pumpe füllt nicht aus offenem Gewässer", () => {
  const W = params();
  const sp = { id: "s", ...at(0, 0), kind: "suction_point", tags: { emergency: "suction_point" }, source: "OSM" };
  const s = Water.classifySource(sp, W);
  assert.equal(s.needsPump, true);
  assert.equal(Water.cycle({ tank_l: 17000, pumpe_lpm: null }, s, at(0, 2000), W).ok, false);
  const p = Water.planSupply(base(W, { consumers: [cons("A1", 0, 2000, 30)], vehicles: [veh("tw", "TW 17000 (Tankwagen)", 17000, null, 40)], sources: [sp] }));
  assert.equal(p.vehicles[0].role, "reserve");
});

// ------------------------------------------------------------------------------------------------ Diagnose
test("Engpassdiagnose: zu wenige Tanker -> 'zusätzlich X Tanker'", () => {
  const W = params();
  const r = Water.run(base(W, {
    consumers: [cons("A1", 0, 3000, 30), cons("A2", 150, 3000, 30)], // 600 l/min
    vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 25)],
    sources: [hydrant("h", 0, 0, { flow_rate: "1600" })],
  }));
  const d = r.sim.diagnosis.find((x) => x.code === "tanker_fehlen");
  assert.ok(d, r.sim.diagnosis.map((x) => x.code).join(","));
  const expected = Math.ceil(r.sim.kpi.unmetLpm / r.sim.kpi.perTankerLpm - 1e-9);
  assert.equal(d.count, expected);
  assert.ok(d.count >= 2);
});

test("Engpassdiagnose: Hydrant überlastet -> Entnahmestelle benannt, keine Tanker-Empfehlung", () => {
  const W = params();
  const r = Water.run(base(W, {
    consumers: [cons("A1", 0, 1200, 30), cons("A2", 150, 1200, 30), cons("A3", 300, 1200, 30)],
    vehicles: ["a", "b", "c", "d", "e"].map((k, i) => veh(`t${k}`, "TLF 4000", 4000, 2000, 15 + i)),
    sources: [hydrant("h", 0, 0, { flow_rate: "400" })],
  }));
  const codes = r.sim.diagnosis.map((x) => x.code);
  assert.ok(codes.includes("quelle_ueberlastet") || codes.includes("quelle_engpass"), codes.join(","));
  assert.ok(!codes.includes("tanker_fehlen"));
  assert.ok(r.sim.diagnosis.find((x) => /quelle/.test(x.code)).text.includes("h"));
});

test("Löschwasserbehälter mit endlichem Volumen wird erschöpft und gemeldet", () => {
  const W = params();
  const tank = { id: "wt", ...at(0, 0), kind: "water_tank", tags: { emergency: "water_tank", water_volume: "10" }, source: "OSM" };
  const r = Water.run(base(W, { consumers: [cons("A1", 0, 1500, 20)], vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 15)], sources: [tank] }));
  const s = r.sim.sources[0];
  assert.ok(s.depletedAt !== null);
  assert.ok(s.usedL <= 10000 + 1e-6);
  assert.ok(r.sim.diagnosis.some((d) => d.code === "quelle_leer"));
});

// ------------------------------------------------------------------------------------------------ Entnahmestellen
test("Entnahmestellen: Ergiebigkeit aus OSM-Tags, sonst gekennzeichnete Annahme; Gewässer eingestuft", () => {
  const W = params();
  const c = (tags, extra = {}) => Water.classifySource({ id: "x", lat: 50.85, lon: 7.35, tags, source: "OSM", ...extra }, W);
  assert.equal(c({ emergency: "fire_hydrant", flow_rate: "1200" }).capLpm, 1200);
  assert.equal(c({ emergency: "fire_hydrant", flow_rate: "72 m3/h" }).capLpm, 1200);
  const d80 = c({ emergency: "fire_hydrant", "fire_hydrant:diameter": "80" });
  assert.equal(d80.capLpm, 600); assert.match(d80.capWhy, /ANNAHME/);
  const none = c({ emergency: "fire_hydrant" });
  assert.equal(none.capLpm, W.quellen.hydrant.defaultLpm); assert.equal(none.status, "Annahme"); assert.ok(none.annahmen.includes("Ergiebigkeit"));
  assert.equal(c({ emergency: "water_tank", water_volume: "150" }).volumeL, 150000);
  assert.equal(c({ emergency: "fire_water_pond" }).volumeL, W.quellen.behaelter.defaultM3 * 1000);
  assert.equal(c({ natural: "water" }, { areaM2: 100 }).usable, false);
  assert.equal(c({ natural: "water" }, { areaM2: 8000 }).status, "ausreichend");
  assert.equal(c({ natural: "water" }, { areaM2: 1000 }).status, "unsicher");
  assert.equal(c({ waterway: "stream" }, { wasserTyp: "waterway_stream" }).status, "unsicher");
  assert.equal(Water.classifySource({ id: "m", lat: 50.85, lon: 7.35, kind: "manuell erfasst", source: "manuell", verified: true }, W).typ, "unbekannt");
});

// Regression: nearest() startete früher bei 50 m Suchradius; bei maxM < 50 lief die Schleife nie und
// lieferte immer null (Becken galten dadurch als "kein Weg in der Nähe", Gewässerzugänge fielen weg).
test("roadNet.nearest: auch Suchradien unter 50 m liefern den nächsten Punkt", () => {
  const roads = Water.roadNet([{ latlngs: [[at(-500, 0).lat, at(-500, 0).lon], [at(500, 0).lat, at(500, 0).lon]], kind: 1 }]);
  const p = at(0, 2); // 2 m seitlich der Straße
  for (const maxM of [3, 5, 10, 30, 49, 50, 100]) {
    const n = roads.nearest(p.lat, p.lon, maxM);
    assert.ok(n, `maxM ${maxM}: kein Punkt gefunden`);
    assert.ok(Math.abs(n.d - 2) < 0.5, `maxM ${maxM}: Abstand ${n.d}`);
  }
  assert.equal(roads.nearest(p.lat, p.lon, 1), null, "kleiner als der Abstand -> null");
  const far = at(0, 300);
  assert.equal(roads.nearest(far.lat, far.lon, 30), null);
  assert.ok(Math.abs(roads.nearest(far.lat, far.lon, 1000).d - 300) < 1);
  assert.ok(Math.abs(roads.slowDistM(far.lat, far.lon) - 300) < 1);
});

test("Entnahmestellen aus Overpass: Bach nur an Wegen zugänglich, Teich ohne Weg verworfen", () => {
  const W = params();
  const roads = Water.roadNet([{ latlngs: [[at(-500, 0).lat, at(-500, 0).lon], [at(500, 0).lat, at(500, 0).lon]], kind: 1 }]);
  const ll = (x, y) => { const p = at(x, y); return { lat: p.lat, lon: p.lon }; };
  const json = { elements: [
    { type: "way", id: 1, tags: { waterway: "stream", name: "Testbach" }, geometry: [ll(0, -800), ll(0, 800)] }, // kreuzt die Straße bei (0,0)
    { type: "way", id: 2, tags: { natural: "water" }, geometry: [ll(1000, 1000), ll(1100, 1000), ll(1100, 1100), ll(1000, 1100), ll(1000, 1000)] }, // 1 ha, weit weg vom Weg
    { type: "node", id: 3, ...ll(100, 10), tags: { emergency: "fire_hydrant", "fire_hydrant:type": "underground" } },
  ] };
  const r = Water.sourcesFromOsm(json, roads, W);
  const ids = r.points.map((p) => p.id);
  assert.ok(ids.includes("way/1#1"), ids.join(","));
  assert.equal(ids.filter((i) => i.startsWith("way/1")).length, 1);
  assert.ok(!ids.includes("way/2"));
  assert.ok(r.rejected.some((x) => x.id === "way/2"));
  assert.equal(Water.classifySource(r.points.find((p) => p.id === "node/3"), W).label, "Unterflurhydrant");
});

// ------------------------------------------------------------------------------------------------ Standorte
test("Becken-Standort: außerhalb der 6-h-„möglich“-Zone mit Sicherheitsabstand, an befahrbarem Weg", () => {
  const W = params();
  // Brand bei (0,0), "möglich"-Zone kreisförmig mit 3 m/min -> 1.080 m nach 6 h
  const hazard = { center: at(0, 0), possibleMinAt: (lat, lon) => Water.distM(at(0, 0), { lat, lon }) / 3 };
  const road = (y) => ({ latlngs: [[at(-2000, y).lat, at(-2000, y).lon], [at(2000, y).lat, at(2000, y).lon]], kind: 1 });
  const roads = Water.roadNet([road(1000), road(1300)]);
  const p = Water.planSupply(base(W, { consumers: [cons("A1", 0, 1050, 40), cons("A2", 200, 1050, 40)], hazard, roads, sources: [hydrant("h", 0, 3000)], vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 20)] }));
  assert.equal(p.basins.length, 1);
  const b = p.basins[0];
  assert.equal(b.safety.level, 1, b.safety.text);
  assert.ok(Water.distM(b, at(0, 0)) >= 1080 + W.becken.sicherheitM - 1, `Abstand ${Water.distM(b, at(0, 0))}`);
  assert.ok(roads.nearest(b.lat, b.lon, 5), "Becken liegt am Weg");
  // vom Nutzer in die Zone verschoben -> Warnung, Rechnung mit den Nutzerkoordinaten
  const p2 = Water.planSupply(base(W, { consumers: [cons("A1", 0, 1050, 40)], hazard, roads, basins: [{ id: "B1", ...at(0, 400) }, { id: "B2", ...at(0, 900) }], sources: [hydrant("h", 0, 3000)], vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 20)] }));
  assert.equal(p2.basins[0].manual, true);
  assert.ok(Math.abs(p2.basins[0].lat - at(0, 400).lat) < 1e-12);
  // B1: Zone (± 100 m) nach 100 min, vor Bereitschaft + 120 min -> unsicher; B2: nach 267 min -> nur bis dahin nutzbar
  assert.equal(p2.basins[0].safety.level, 3);
  assert.equal(p2.basins[1].safety.level, 2);
  assert.ok(Math.abs(p2.basins[1].safety.untilMin - 800 / 3) < 1);
  assert.ok(p2.warnings.some((w) => w.includes("B1")) && p2.warnings.some((w) => w.includes("B2")));
});

test("Nachplanung: Becken-Engpass durch Großtanker -> zusätzliches Becken (nur automatische Becken)", () => {
  // maxEntleerer hier ABSICHTLICH auf 1 festgenagelt (Stand bis 0.9.0): Dieser Test prüft die
  // Nachplanung beim Becken-Engpass. Mit dem Produktionswert 3 (Festlegung Auftraggeber 29.11.2026)
  // entsteht in dieser Lage gar kein Becken-Engpass mehr – dann wäre der Mechanismus nicht geprüft.
  // Dass der Produktionswert 3 ist, prüft der Test „Faltbecken: drei Zuläufe …“ darunter.
  const W = params({ becken: { maxEntleerer: 1 } });
  const inp = base(W, {
    consumers: [cons("A1", 0, 1000, 30), cons("A2", 200, 1000, 40)],
    vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 20), veh("tw", "TW 17000 (Tankwagen)", 17000, null, 35), veh("lf", "LF 20", 2000, 2000, 15)],
    sources: [hydrant("h", 0, -1000)],
  });
  const r = Water.run(inp);
  assert.ok(r.plan.basins.length >= 2, r.log.join("; "));
  assert.ok(r.log.some((l) => /Becken-Engpass/.test(l)));
  const single = Water.simulate(Water.planSupply({ ...inp, extraShuttle: 0 }));
  assert.ok(r.sim.kpi.unmetLpm < single.kpi.unmetLpm);
  const manual = Water.run({ ...inp, basins: [{ id: "B1", ...at(100, 1100) }] });
  assert.equal(manual.plan.basins.length, 1, "vom Nutzer gesetzte Becken bleiben unverändert");
});

test("Faltbecken: drei Zuläufe gleichzeitig (Festlegung Auftraggeber 29.11.2026) wirken messbar", () => {
  // Der Wert ist bewusst gesetzt; dieser Test bricht, wenn ihn jemand unbemerkt ändert.
  assert.equal(WP.becken.maxEntleerer, 3, "wasser.becken.maxEntleerer muss 3 sein (Festlegung 29.11.2026, vorher 1)");
  // Wirkung in einer Lage, in der das Becken (und nicht die Entnahmestelle) der Engpass ist:
  // ein Abnehmer mit 1.200 l/min, drei Hydranten mit je 1.200 l/min, acht TLF 4000.
  const mk = (n) => {
    const W = params({ becken: { maxEntleerer: n } });
    const inp = base(W, {
      consumers: [cons("A1", 0, 2000, 20, "Riegel", { demandLpm: 1200 })],
      vehicles: Array.from({ length: 8 }, (_, k) => veh("t" + k, "TLF 4000", 4000, 2000, 10 + k)),
      sources: [hydrant("h1", -200, 0, { "fire_hydrant:diameter": "150" }), hydrant("h2", 200, 0, { "fire_hydrant:diameter": "150" }), hydrant("h3", 0, -200, { "fire_hydrant:diameter": "150" })],
      basins: [{ id: "B1", ...at(0, 2000) }],
    });
    const plan = Water.planSupply({ ...inp, extraShuttle: 0 });
    const sim = Water.simulate(plan);
    return { plan, sim, lpm: sim.kpi.demandLpm - sim.kpi.unmetLpm, wait: sim.shuttleStats.waitBasinShare };
  };
  const a = mk(1), b = mk(3);
  // gleiche Fahrzeuge, nur die Zahl der Einspeisestellen unterscheidet sich
  assert.equal(a.plan.vehicles.filter((v) => v.role === "pendel").length, b.plan.vehicles.filter((v) => v.role === "pendel").length);
  assert.ok(b.lpm > a.lpm * 1.2, `Lieferung ${Math.round(a.lpm)} -> ${Math.round(b.lpm)} l/min`);
  assert.ok(b.wait < a.wait / 2, `Wartezeitanteil am Becken ${(100 * a.wait).toFixed(1)} % -> ${(100 * b.wait).toFixed(1)} %`);
  console.log(`    Faltbecken 1 -> 3 Zuläufe: ${Math.round(a.lpm)} -> ${Math.round(b.lpm)} l/min, Warten am Becken ${(100 * a.wait).toFixed(1)} -> ${(100 * b.wait).toFixed(1)} %`);
});

// ------------------------------------------------------------------------------------------------ Determinismus, Performance
function bigScenario(W) {
  const vehicles = [];
  const typs = [["TLF 4000", 4000, 2000], ["TLF 3000", 3000, 2000], ["HLF 20", 2000, 2000], ["LF 10", 1200, 1000], ["LF 20", 2000, 2000]];
  for (let i = 0; i < 18; i++) { const [t, tank, pump] = typs[i % typs.length]; vehicles.push(veh(`v${i + 1}`, t, tank, pump, 12 + i * 3)); }
  vehicles.push(veh("tw", "TW 17000 (Tankwagen)", 17000, null, 50), veh("ltw", "LTW (Löschwassertransportwagen)", 14000, null, 70));
  const consumers = [];
  for (let i = 0; i < 6; i++) consumers.push(cons(`R${i + 1}`, -500 + i * 200, 1200, 30 + i * 5));
  consumers.push(cons("O1", 1500, -200, 25, "Objektschutz"), cons("O2", 1600, -100, 35, "Objektschutz"));
  const sources = [hydrant("h1", 1500, -350), hydrant("h2", -2500, 0, { flow_rate: "1200" }), hydrant("h3", 2500, 2500),
    { id: "sp", ...at(0, 2200), kind: "suction_point", tags: { emergency: "suction_point" }, source: "OSM" }];
  return base(W, { consumers, vehicles, sources });
}
const plain = (o) => JSON.stringify(o, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v === Infinity ? "Inf" : v));

test("Determinismus: zweimal gleiche Eingabe -> identisches Ergebnis (inkl. Zeitreihen)", () => {
  const W = params();
  const a = Water.run(bigScenario(W)), b = Water.run(bigScenario(W));
  assert.equal(plain(a.sim), plain(b.sim));
  assert.equal(plain(Water.summary(a.plan, a.sim)), plain(Water.summary(b.plan, b.sim)));
});

test("Performance: 20 Fahrzeuge, 8 Abnehmer, 6 h in 1-min-Schritten < 200 ms", () => {
  const W = params();
  const inp = bigScenario(W);
  Water.run(inp); // Aufwärmen (JIT)
  const t0 = performance.now();
  const plan = Water.planSupply({ ...inp, extraShuttle: 0 });
  const sim = Water.simulate(plan);
  const t1 = performance.now();
  const r = Water.run(inp);
  const t2 = performance.now();
  console.log(`# Planung+Simulation ${(t1 - t0).toFixed(1)} ms, run() mit ${r.iterations} Läufen ${(t2 - t1).toFixed(1)} ms, Fahrzeuge ${plan.vehicles.length}, Schritte ${sim.N}`);
  assert.equal(plan.vehicles.length, 20);
  assert.ok(t1 - t0 < 200, `${(t1 - t0).toFixed(1)} ms`);
  assert.ok(t2 - t1 < 200 * r.iterations, `${(t2 - t1).toFixed(1)} ms`);
  checkBalance(r.sim, W);
});

test("Animation: Position zwischen den Minutenwerten linear, vor Eintreffen ohne Herkunft unsichtbar", () => {
  const W = params();
  const r = Water.run(base(W, {
    consumers: [cons("A1", 0, 2000, 0, "Riegel", { demandLpm: 1000 })],
    vehicles: [veh("tlf", "TLF 4000", 4000, 2000, 10), veh("tw", "TW 17000 (Tankwagen)", 17000, null, 30, { originLat: at(0, -8000).lat, originLon: at(0, -8000).lon })],
    sources: [hydrant("h", 0, 0)],
    basins: [{ id: "B1", ...at(0, 2000) }],
  }));
  const vi = r.sim.vehicles.findIndex((x) => x.id === "tlf");
  assert.ok(Number.isNaN(Water.vehicleAt(r.sim, vi, 5).lat), "ohne Herkunft während der Anfahrt nicht auf der Karte");
  const ti = r.sim.vehicles.findIndex((x) => x.id === "tw");
  const p10 = Water.vehicleAt(r.sim, ti, 10), p11 = Water.vehicleAt(r.sim, ti, 11), pm = Water.vehicleAt(r.sim, ti, 10.5);
  assert.equal(p10.state, "anfahrt");
  assert.ok(Math.abs(pm.lat - (p10.lat + p11.lat) / 2) < 1e-12);
});

// ------------------------------------------------------------------ 0.9.2 (C1/C3) Darstellung
test("0.9.2 (C1): lineId/lineLabel gehen durch die Planung, ohne die Rechnung zu ändern", () => {
  const W = params();
  const mk = (extra) => Water.planSupply(base(W, {
    consumers: [
      { ...cons("a1", 0, 0, 20), ...(extra ? { lineId: "linie:way/1", lineLabel: "R1" } : {}) },
      { ...cons("a2", 100, 0, 22), ...(extra ? { lineId: "linie:way/1", lineLabel: "R1" } : {}) },
      { ...cons("a3", 400, 0, 25), ...(extra ? { lineId: "linie:way/2", lineLabel: "R2" } : {}) },
      { ...cons("o1", 0, 400, 30, "Objektschutz") },
    ],
    sources: [hydrant("h", 0, -1500)],
    vehicles: [veh("v1", "TLF 4000", 4000, 2000, 10), veh("v2", "TLF 3000", 3000, 1600, 12), veh("v3", "HLF 20", 2000, 2000, 14)],
  }));
  const mit = mk(true), ohne = mk(false);
  // Durchgereicht
  assert.deepEqual(mit.consumers.map((c) => c.lineId), ["linie:way/1", "linie:way/1", "linie:way/2", null]);
  assert.deepEqual(mit.consumers.map((c) => c.lineLabel), ["R1", "R1", "R2", null]);
  // Bedarf, Beckenzuordnung und Fahrzeugplanung unverändert: nur Darstellung
  assert.deepEqual(mit.consumers.map((c) => c.demandLpm), ohne.consumers.map((c) => c.demandLpm));
  assert.deepEqual(mit.consumers.map((c) => c.basinId), ohne.consumers.map((c) => c.basinId));
  assert.equal(mit.basins.length, ohne.basins.length);
  assert.deepEqual(mit.vehicles.map((v) => v.role), ohne.vehicles.map((v) => v.role));
  // Bündelung je Linie: drei Abnehmer, zwei Linien -> zwei Riegelmarker + ein Objektschutzmarker
  const keys = [...new Set(mit.consumers.map((c) => (c.kind === "Riegel" && c.lineId ? c.lineId : `einzeln:${c.id}`)))];
  assert.equal(keys.length, 3);
  // Summe des Linienbedarfs = Summe der Abschnitte (nichts verloren, nichts doppelt)
  const r1 = mit.consumers.filter((c) => c.lineId === "linie:way/1");
  assert.equal(r1.length, 2);
  assert.equal(r1.reduce((s, c) => s + c.demandLpm, 0), r1[0].demandLpm + r1[1].demandLpm);
});

test("0.9.2 (C3): Becken startet leer (level 0) und wird erst ab readyMin bereit – Unterscheidung bleibt rechenbar", () => {
  const W = params();
  const plan = Water.planSupply(base(W, {
    consumers: [cons("a1", 0, 0, 20)],
    sources: [hydrant("h", 0, -1200)],
    vehicles: [veh("v1", "TLF 4000", 4000, 2000, 10), veh("v2", "TLF 3000", 3000, 1600, 12)],
  }));
  const sim = Water.simulate(plan);
  const b = sim.basins[0];
  assert.equal(b.level[0], 0, "Faltbehälter wird leer aufgebaut");
  assert.ok(b.readyMin > 0, "vor readyMin ist das Becken noch nicht aufgebaut");
  // „noch nicht aufgebaut“ (t < readyMin) und „leer obwohl bereit“ (t >= readyMin und level < 1)
  // sind zwei verschiedene Zustände; die Anzeige in js/water-ui.js unterscheidet sie an readyMin.
  const kReady = Math.round(b.readyMin / sim.dt);
  assert.ok(kReady >= 1);
  assert.equal(b.level[0] < 1 && 0 < b.readyMin, true);
  assert.ok(Math.max(...b.level) > 0, "Becken füllt sich nach dem Aufbau");
});

// ------------------------------------------------------------------------------------------------ 0.9.5 (A)
// Festlegung Auftraggeber 09.12.2026: „Vorrang Erstfahrzeuge“. Reicht das Wasser nicht, bekommen die
// von Anfang an eingeplanten Abnehmer es zuerst; Nachrücker (spaet) nur, was übrig bleibt.
function vorrangLauf(vorrang, nachrX, basins = null) {
  const W = params({ bedarf: { vorrangErstfahrzeuge: vorrang } });
  const consumers = [
    cons("E1", 0, 0, 20), cons("E2", 60, 0, 20), cons("E3", 120, 0, 20),
    cons("N1", nachrX, 0, 30, "Riegel", { spaet: true }), cons("N2", nachrX + 60, 0, 30, "Riegel", { spaet: true }), cons("N3", nachrX + 120, 0, 30, "Riegel", { spaet: true }),
  ];
  const vehicles = [veh("t1", "TLF 3000", 3000, 2000, 12), veh("t2", "TLF 3000", 3000, 2000, 14), veh("t3", "TLF 4000", 4000, 2000, 16)];
  const res = Water.run(base(W, { consumers, vehicles, sources: [hydrant("h", -300, -2500)], basins }));
  checkBalance(res.sim, W);
  const by = new Map(res.sim.consumers.map((c) => [c.id, c]));
  const summe = (ids) => ids.reduce((a, id) => a + by.get(id).unmetL, 0);
  return { erst: summe(["E1", "E2", "E3"]), nachr: summe(["N1", "N2", "N3"]), by, res };
}

test("0.9.5 (A): Vorrang Erstfahrzeuge – Nachrücker am SELBEN Becken bekommen nur, was übrig bleibt", () => {
  // ein von Hand gesetztes Becken (automatisch würde die Gruppe auf mehrere Becken verteilt)
  const ein = [{ id: "B1", ...at(160, -60) }];
  const an = vorrangLauf(true, 200, ein), aus = vorrangLauf(false, 200, ein);
  const becken = new Set(an.res.plan.consumers.map((c) => c.basinId));
  assert.equal(becken.size, 1, `Erwartet ein gemeinsames Becken, gefunden ${[...becken].join(",")}`);
  assert.ok(aus.erst > 0, "Szenario muss knapp sein, sonst prüft der Test nichts");
  assert.ok(an.erst < aus.erst * 0.8, `Erstfahrzeuge ungedeckt mit Vorrang ${Math.round(an.erst)} l, anteilig ${Math.round(aus.erst)} l`);
  assert.ok(an.nachr > aus.nachr, `Nachrücker tragen das Defizit: ${Math.round(an.nachr)} l gegen ${Math.round(aus.nachr)} l`);
  // Die Lieferung liegt unter dem Bedarf der Erstfahrzeuge: dann bleibt für Nachrücker NICHTS übrig
  // (Reserve W.bedarf.vorrangReserveMin). Ohne Reserve nahmen sie den Überschuss einer Entleerung weg.
  assert.ok(["N1", "N2", "N3"].every((id) => an.by.get(id).fromBasinL < 1), ["N1", "N2", "N3"].map((id) => Math.round(an.by.get(id).fromBasinL)).join(", "));
  assert.ok(an.by.get("N1").nachrangig && !an.by.get("E1").nachrangig);
  assert.ok(an.res.sim.diagnosis.some((d) => /Nachrücker, erhält Wasser nachrangig/.test(d.text)));
});

test("0.9.5 (A): Vorrang Erstfahrzeuge – auch wenn die Nachrücker an EIGENEN Becken hängen (Pendelverkehr)", () => {
  const an = vorrangLauf(true, 1500), aus = vorrangLauf(false, 1500);
  const bE = new Set(an.res.plan.consumers.filter((c) => !c.spaet).map((c) => c.basinId));
  const bN = new Set(an.res.plan.consumers.filter((c) => c.spaet).map((c) => c.basinId));
  assert.ok([...bE].every((b) => !bN.has(b)), "Erwartet getrennte Becken für Erstfahrzeuge und Nachrücker");
  assert.ok(aus.erst > 0, "Szenario muss knapp sein");
  assert.ok(an.erst < aus.erst, `Erstfahrzeuge ungedeckt mit Vorrang ${Math.round(an.erst)} l, ohne ${Math.round(aus.erst)} l`);
  assert.ok(an.nachr > aus.nachr, `Nachrücker ${Math.round(an.nachr)} l gegen ${Math.round(aus.nachr)} l`);
});

test("0.9.5 (A): ohne Nachrücker rechnet die Vorrangregel exakt wie bis 0.9.4", () => {
  const lauf = (vorrang) => {
    const W = params({ bedarf: { vorrangErstfahrzeuge: vorrang } });
    const consumers = [cons("E1", 0, 0, 20), cons("E2", 60, 0, 20), cons("E3", 1500, 0, 25), cons("E4", 1560, 0, 30)];
    const vehicles = [veh("t1", "TLF 3000", 3000, 2000, 12), veh("t2", "TLF 4000", 4000, 2000, 16)];
    return Water.run(base(W, { consumers, vehicles, sources: [hydrant("h", -300, -2500)] })).sim.consumers.map((c) => [c.id, c.unmetL, c.firstDryMin]);
  };
  assert.deepEqual(lauf(true), lauf(false));
});

// ------------------------------------------------------------------------------------------------ 0.9.7
// Festlegung Auftraggeber 24.12.2026: strenger Vorrang („Vorrang einbauen“).
/** 3 Erstfahrzeuge und 3 Nachrücker, Tankerzahl und Becken frei; Quelle ohne Engpass oder (schwach) ein Hydrant. */
function strengLauf(streng, { n, basins = null, nachrX = 200, nachr = true, schwach = false }) {
  const W = params({ bedarf: { vorrangStreng: streng } });
  if (!schwach) Object.assign(W.quellen.hydrant, { maxGleichzeitig: 10, defaultLpm: 8000 });
  const consumers = [cons("E1", 0, 0, 20), cons("E2", 60, 0, 20), cons("E3", 120, 0, 20)]
    .concat(nachr ? [0, 60, 120].map((d, k) => cons(`N${k + 1}`, nachrX + d, 0, 30, "Riegel", { spaet: true })) : []);
  const vehicles = Array.from({ length: n }, (_, k) => veh(`t${k + 1}`, "TLF 3000", 3000, 2000, 12 + k));
  const res = Water.run(base(W, { consumers, vehicles, sources: [hydrant("h", -300, -2500)], basins }));
  checkBalance(res.sim, W);
  const sum = (sp, k) => res.sim.consumers.filter((c) => c.spaet === sp).reduce((a, c) => a + c[k], 0);
  return { res, erst: sum(false, "unmetL"), nachr: sum(true, "unmetL"), nachrBecken: sum(true, "fromBasinL") };
}

test("0.9.7: Nachrücker hängen an eigenen Becken, wenn eines in Reichweite ist – ohne zusätzliches Becken", () => {
  const basins = [{ id: "B1", ...at(60, -60) }, { id: "B2", ...at(330, -60) }];
  const lauf = (streng) => strengLauf(streng, { n: 5, basins, nachrX: 160 }).res.plan;
  const teilt = (plan) => plan.consumers.filter((c) => c.spaet && plan.consumers.some((e) => !e.spaet && e.basinId === c.basinId)).map((c) => c.id);
  const alt = lauf(false), neu = lauf(true);
  assert.deepEqual(teilt(alt), ["N1"], "Szenario: bis 0.9.6 hängt N1 am Becken der Erstfahrzeuge");
  assert.deepEqual(teilt(neu), []);
  assert.equal(neu.basins.length, alt.basins.length);
  // Bedarf und Zuordnung der Becken sind mitgeführt
  for (const b of neu.basins) {
    const l = neu.consumers.filter((c) => c.basinId === b.id);
    assert.deepEqual([...b.consumerIds].sort(), l.map((c) => c.id).sort());
    assert.equal(b.demandLpm, l.reduce((a, c) => a + c.demandLpm, 0));
  }
  // zu weit weg: bleibt am gemeinsamen Becken
  const fern = strengLauf(true, { n: 5, basins: [{ id: "B1", ...at(60, -60) }, { id: "B2", ...at(700, -60) }], nachrX: 160 }).res.plan;
  assert.ok(fern.consumers.filter((c) => c.spaet).every((c) => c.basinId === "B1"));
});

test("0.9.7: einziges gemeinsames Becken – Erstfahrzeuge nie schlechter als bis 0.9.6, Hinweis auf ein eigenes Becken", () => {
  const eins = [{ id: "B1", ...at(160, -60) }], zwei = [{ id: "B1", ...at(60, -60) }, { id: "B2", ...at(260, -60) }];
  // auch bei schwacher Entnahmestelle und vielen Tankern (dort war eine gelockerte Reserve bis 16 % schlechter)
  for (const schwach of [false, true]) for (const n of [3, 5, 12, 16]) {
    for (const basins of [eins, zwei]) {
      const alt = strengLauf(false, { n, basins, schwach }), neu = strengLauf(true, { n, basins, schwach });
      assert.ok(neu.erst <= alt.erst + 1, `${n} Tanker, ${basins.length} Becken, schwach=${schwach}: ${Math.round(neu.erst)} l gegen ${Math.round(alt.erst)} l`);
    }
  }
  const hinweis = (r) => r.res.plan.warnings.filter((w) => /Nachrücker hängt an Becken B1/.test(w)).length;
  const a = strengLauf(true, { n: 16, basins: eins }), b = strengLauf(true, { n: 16, basins: zwei });
  assert.equal(hinweis(a), 3);
  assert.equal(hinweis(b), 0);
  assert.deepEqual([Math.round(b.erst), Math.round(b.nachr)], [0, 0], "reichlich Wasser: alle versorgt");
  assert.ok(b.nachrBecken > a.nachrBecken + 100000, `mit eigenem Becken ${Math.round(b.nachrBecken)} l, ohne ${Math.round(a.nachrBecken)} l`);
});

test("0.9.7: Umfahren zu einem anderen Becken bei der Ankunft kostet Fahrzeit", () => {
  const basins = [{ id: "B1", ...at(0, -60) }, { id: "B2", ...at(120, -60) }, { id: "B3", ...at(900, -60) }];
  const { sim } = strengLauf(true, { n: 8, basins, nachrX: 900 }).res;
  const st = Water.STATES || ["reserve", "anfahrt", "fuellen", "fahrt_beladen", "entleeren", "rueckfahrt", "warten_quelle", "warten_becken", "pumpen"];
  let um = 0;
  for (const v of sim.vehicles.filter((x) => x.role === "pendel")) {
    const folge = [...v.state].map((i) => st[i]).filter((s, k, a) => k === 0 || s !== a[k - 1]);
    const k = folge.indexOf("anfahrt");
    if (k >= 0 && folge[k + 1] === "fahrt_beladen") um++;
  }
  assert.ok(um >= 1, "mindestens ein Tanker fährt nach der Ankunft beladen weiter");
});

test("0.9.7: ohne Nachrücker ändert der strenge Vorrang nichts", () => {
  const f = (streng) => { const { sim } = strengLauf(streng, { n: 5, nachr: false }).res; return [sim.consumers.map((c) => [c.id, c.unmetL, c.firstDryMin]), sim.vehicles.map((v) => [v.id, v.deliveredL, v.cycles])]; };
  assert.deepEqual(f(true), f(false));
});

test("0.9.7: „erstes Leerlaufen“ wird auch bei mehreren Becken erkannt (Fehler seit 0.9.5)", () => {
  const { res } = strengLauf(true, { n: 2, basins: [{ id: "B1", ...at(0, -60) }, { id: "B2", ...at(120, -60) }], nachr: false });
  const leer = res.sim.basins.filter((b) => b.firstFillMin !== null && b.minLevel <= 1);
  assert.ok(leer.length >= 1, "Szenario: ein Becken läuft leer");
  assert.ok(leer.every((b) => b.firstEmptyMin !== null), JSON.stringify(res.sim.basins.map((b) => [b.id, b.firstFillMin, b.minLevel, b.firstEmptyMin])));
  assert.ok(res.sim.diagnosis.some((d) => d.code === "becken_leer"));
});

// ------------------------------------------------------------------------------------------------ 0.9.8
// Art einer von Hand gesetzten Entnahmestelle (Vorgabe Auftraggeber 24.12.2026: „Typauswahl einbauen“).
const hand = (edit = {}) => ({ id: "manuell/1", ...at(-300, -1500), kind: "manuell erfasst", source: "manuell", verified: true, ...edit });

test("0.9.8: jede wählbare Art wird richtig eingestuft (Saugbetrieb, Vorrat, Status)", () => {
  const W = params(), stufe = (key, wert) => { const r = Water.manuelleArt(key, wert); assert.equal(r.ok, true, r.fehler); return Water.classifySource(hand(r.edit), W); };
  const soll = {
    hydrant: ["hydrant", false, Infinity, 800], suction_point: ["offen", true, Infinity, null], waterway_river: ["offen", true, Infinity, null],
    waterway_stream: ["offen", true, Infinity, null], natural_water: ["offen", true, Infinity, null],
    fire_water_pond: ["behaelter", true, 100000, null], water_tank: ["behaelter", true, 100000, null],
  };
  assert.deepEqual(Water.MANUELL_TYPEN.map((t) => t.key).sort(), Object.keys(soll).sort());
  for (const [k, v] of Object.entries(soll)) { const c = stufe(k); assert.deepEqual([c.typ, c.needsPump, c.volumeL, c.capLpm], v, k); assert.ok(c.usable, k); }
  assert.deepEqual(["suction_point", "waterway_river", "waterway_stream", "natural_water"].map((k) => stufe(k).status), ["ausreichend", "ausreichend", "unsicher", "unsicher"]);
  assert.equal(stufe("waterway_river").label, "Fluss", "kein „Zugang am Weg“ behaupten");
  const h = stufe("hydrant", "1200"), b = stufe("water_tank", " 38 ");
  assert.equal(h.capLpm, 1200); assert.match(h.capWhy, /manuell/); assert.deepEqual(h.annahmen, []);
  assert.equal(b.volumeL, 38000); assert.match(b.statusWhy, /38 m³ \(manuell\)/);
});

test("0.9.8: ungültige Angaben werden gemeldet, ein Wechsel der Art lässt keine alte Zahl stehen", () => {
  for (const [k, w] of [["hydrant", "5"], ["hydrant", "0"], ["hydrant", "-800"], ["hydrant", "abc"], ["hydrant", "1e9"], ["water_tank", "0"], ["water_tank", "1.200"], ["water_tank", "37,5"], ["water_tank", "?"], ["quatsch", ""]]) {
    const r = Water.manuelleArt(k, w); assert.equal(r.ok, false, `${k} ${w}`); assert.ok(r.fehler && !r.edit);
  }
  const a = { ...hand(), ...Water.manuelleArt("hydrant", 1200).edit }, b = { ...a, ...Water.manuelleArt("water_tank", "").edit };
  assert.equal(b.lpm, null);
  assert.equal(Water.classifySource(b, params()).volumeL, 100000);
  const c = { ...a, ...Water.manuelleArt("", "").edit };
  assert.equal(Water.classifySource(c, params()).typ, "unbekannt");
  assert.equal(c.kind, "manuell erfasst");
  // Art ohne Zahlenfeld: eine übergebene Zahl wird nicht übernommen
  assert.deepEqual([Water.manuelleArt("suction_point", "900").edit.lpm, Water.manuelleArt("suction_point", "900").edit.volumeM3], [null, null]);
});

test("0.9.8: Hinweis im Plan nur für Handpunkte ohne Art", () => {
  const W = params(), plan = (sources) => Water.run(base(W, { consumers: [cons("E1", 0, 0, 20)], vehicles: [veh("t1", "TLF 3000", 3000, 2000, 12)], sources })).plan.warnings.filter((w) => /Art nicht gewählt/.test(w));
  assert.equal(plan([hand()]).length, 1);
  const zwei = plan([hand(), { ...hand(), id: "manuell/2" }]); // ein Hinweis für alle Punkte
  assert.equal(zwei.length, 1); assert.match(zwei[0], /bei 2 von Hand gesetzten/);
  assert.equal(plan([hand(Water.manuelleArt("suction_point").edit)]).length, 0);
  assert.equal(plan([hydrant("h", -300, -1500)]).length, 0);
});
