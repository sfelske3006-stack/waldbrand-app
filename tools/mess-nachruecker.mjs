// Messung Wasserversorgung mit Nachrückern (Lagen 7 und 7b aus docs/assumptions.md, 0.9.4 B ff.).
// Synthetische Lagen, KEINE Einsatzdaten. Aufruf: node tools/mess-nachruecker.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const P = require("../js/params.js");
const Grid = (globalThis.Grid = require("../js/grid.js"));
globalThis.TerrainWind = require("../js/terrain.js");
const Dispatch = (globalThis.Dispatch = require("../js/dispatch.js"));
const F = (globalThis.FireModel = require("../js/model.js"));
globalThis.Contour = require("../js/contour.js");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require("../js/protocol.js");
const Dem = require("../js/dem.js");
const Suggest = require("../js/suggest.js");
const W = require("../js/water-params.js");
const Water = require("../js/water.js");
const Rollen = require("../js/rollen.js");
const CL = Object.keys(P.fuelClasses);
const FZ = Dispatch.normalize(JSON.parse(fs.readFileSync(path.join(ROOT, "data/fahrzeuge.json"), "utf8")));
const GRENZEN = JSON.parse(fs.readFileSync(path.join(ROOT, "data/gemeindeteile.json"), "utf8"));

/** Lage 7 (Nadelwald, 12 km/h aus 225°, kein OSM); mitWasser = 7b: Hydrant 600 m, Saugstelle 1,5 km südwestlich. */
export async function lage7(mitWasser, { wind = 12, teil = "Seelscheid", r = 60, dem: mitDem = true, tw = true, half = P.grid.halfSizeM } = {}) {
  const lat = 50.8045, lon = 7.3405;
  const buf = fs.readFileSync(path.join(ROOT, "data/dgm25.bin"));
  const dem = Dem.fromBuffer(JSON.parse(fs.readFileSync(path.join(ROOT, "data/dgm25.json"), "utf8")), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const g = Grid.makeGrid(lat, lon, half, P.grid.cellM, CL, mitDem ? dem : undefined);
  g.fuel.fill(CL.indexOf("nadelwald"));
  const ign = Grid.polygonCells(g, Array.from({ length: 12 }, (_, k) => g.proj.toLatLng(Math.sin((k / 12) * 2 * Math.PI) * r, Math.cos((k / 12) * 2 * Math.PI) * r)));
  const weatherHours = Array.from({ length: 7 }, () => ({ windKmh: wind, windDirDeg: 225, tempC: 27, rh: 30, rain24: 0, rain72: 0 }));
  const result = await F.runEnsemble({ grid: g, classList: CL, ignition: ign, weatherHours, P, runs: 12, terrain: tw ? undefined : false });
  const dir = F.metrics(result, g, ign, P).mainDirDeg;
  const at = (d) => { const [la, lo] = g.proj.toLatLng(-d / Math.SQRT2, -d / Math.SQRT2); return { lat: la, lon: lo }; };
  const sources = mitWasser ? [{ id: "m1", kind: "Hydrant", wasserTyp: "hydrant", ...at(600) }, { id: "m2", kind: "Saugstelle", wasserTyp: "suction_point", ...at(1500) }] : [];
  const compute = (o) => Suggest.compute(g, result, null, ign, FZ.fahrzeuge, P, dir, null, { stations: FZ.wachen, grenzen: GRENZEN, teilMode: teil, ...o });
  const st = Dispatch.stationMap(FZ.wachen);
  const waterInput = (sug) => {
    const [fLat, fLon] = sug.dispatch.firePoint;
    const vehicles = FZ.fahrzeuge.filter((v) => v.verfuegbar !== false).map((v) => {
      const e = Dispatch.estimate(v, st, fLat, fLon, P), o = Dispatch.origin(v, st);
      return { ...v, anfahrtMin: e.ok ? e.min : null, originLat: o.missing ? null : o.lat, originLon: o.missing ? null : o.lon };
    });
    const tP = Suggest.possibleTimes(result, P);
    return {
      W, consumers: Water.consumersFromSuggestions(sug), sources, vehicles, exclude: Rollen.waterExclude(Rollen.assign(sug, P)), roads: null,
      terrain: { elevation: (a, b) => Dem.sample(dem, a, b) }, basins: null,
      hazard: { center: { lat: fLat, lon: fLon }, possibleMinAt(a, b) { const [x, y] = g.proj.toXY(a, b); const k = Grid.cellOf(g, x, y); return k < 0 ? Infinity : tP[k]; } },
    };
  };
  return { compute, waterInput, runWater: Water.run };
}

// Varianten der Lage 7b: wind km/h, r = Startradius m, teil = Gemeindeteil, tw = Geländewind
export const VARIANTEN = [{}, { teil: "auto" }, { r: 100 }, { r: 100, teil: "auto" }, { tw: false }, { tw: false, teil: "auto" }, { r: 100, tw: false }, { wind: 8 }, { wind: 16 }, { wind: 16, teil: "auto" }, { r: 150, wind: 10 }];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = (v) => v === null ? "nie" : v.toFixed(0);
  const z = (sug, r) => { const v = Rollen.erstVersorgung(r); return `${v.unmetL} l, trocken ab ${f(v.dryMin)} min, Becken ${v.beckenMin === null ? "nie" : v.beckenMin.toFixed(1)} min, ${sug.vehicles.filter((x) => x.spaet).length} Nachrücker`; };
  for (const o of VARIANTEN) {
    const L = await lage7(true, o);
    const lauf = (sug) => z(sug, L.runWater(L.waterInput(sug)));
    const t0 = Date.now(), an = Rollen.mitPendelVorrang(L), ms = Date.now() - t0;
    console.log(`\n7b ${JSON.stringify(o)} (${ms} ms): ${an.info.angewendet ? `freigehalten: ${an.info.fahrzeuge.join(", ")}` : an.info.grund}`);
    console.log(`   ohne Nachrücker  ${lauf(L.compute({ ohneNachruecker: true }))}`);
    console.log(`   Stand 0.9.5      ${lauf(L.compute({}))}`);
    console.log(`   Pendeln zuerst   ${lauf(an.sug)}`);
  }
}
