/*
 * Unit-Tests zu Version 0.9.13: Fahrzeugstandorte neben dem Feuer und Nachprüfung behaltener Elemente.
 * Befestigte Straßen brennen im Modell nicht. Wer nur die eigene Rasterzelle liest, hält sie immer für sicher.
 * Alle Lagen sind SYNTHETISCH (tests/synth-osm.mjs, konstantes Wetter); Fahrzeugliste aus data/fahrzeuge.json.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { hillOsm } from "./synth-osm.mjs";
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
const Suggest = (globalThis.Suggest = require("../js/suggest.js"));
const VD = require("../js/vehicle-drag.js");

const CL = Object.keys(P.fuelClasses), LAT = 50.8045, LON = 7.3405, S = P.suggestions;
const FZ = Dispatch.normalize(JSON.parse(fs.readFileSync(new URL("../data/fahrzeuge.json", import.meta.url), "utf8")));

/** Bewusst zweite, einfache Fassung der Regel: Minimum aus der Zelle und ihren acht Nachbarn. */
function nachbarMin(g, arr, k) {
  const i = k % g.nx, j = (k / g.nx) | 0;
  let m = Infinity;
  for (let b = Math.max(0, j - 1); b <= Math.min(g.ny - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(g.nx - 1, i + 1); a++) m = Math.min(m, arr[b * g.nx + a]);
  return m;
}
const lagen = new Map();
/** Brand abstandM vor der nächsten befestigten Straße, Wind aus dir. Je Lage einmal gerechnet. */
async function lage(dir, kmh, abstandM = 150, brandDir = dir) {
  const key = [dir, kmh, abstandM, brandDir].join();
  if (lagen.has(key)) return lagen.get(key);
  const g = Grid.makeGrid(LAT, LON, 3000, P.grid.cellM, CL), osm = Osm.applyOsm(g, hillOsm(LAT, LON), P);
  let best = null;
  for (let k = 0; k < osm.drivable.length; k++) if (osm.drivable[k] === 1) { const [x, y] = Grid.cellCenter(g, k), q = Math.hypot(x, y); if (!best || q < best[0]) best = [q, x, y]; }
  const a = (brandDir * Math.PI) / 180, bx = best[1] + Math.sin(a) * abstandM, by = best[2] + Math.cos(a) * abstandM;
  const ign = Grid.polygonCells(g, Array.from({ length: 12 }, (_, q) => g.proj.toLatLng(bx + Math.sin((q / 6) * Math.PI) * 60, by + Math.cos((q / 6) * Math.PI) * 60)));
  const wx = Array.from({ length: 7 }, (_, h) => ({ t: h * 3600000, windKmh: kmh, windDirDeg: dir, tempC: 28, rh: 28, rain24: 0, rain72: 0 }));
  const res = await F.runEnsemble({ grid: g, classList: CL, ignition: ign, weatherHours: wx, P, runs: 12 });
  const L = { g, osm, ign, res, dir: F.metrics(res, g, ign, P).mainDirDeg };
  L.rechne = (state = null) => Suggest.compute(g, res, osm, ign, FZ.fahrzeuge, P, L.dir, state, { stations: FZ.wachen });
  L.zelle = (v) => Grid.cellOf(g, ...g.proj.toXY(v.lat, v.lon));
  lagen.set(key, L);
  return L;
}

test("0.9.13: Grid.nearMin ist das Minimum aus Zelle und acht Nachbarzellen, auch am Rand", () => {
  const g = Grid.makeGrid(LAT, LON, 200, 25, CL), n = g.nx * g.ny;
  let z = 7;
  const arr = Float32Array.from({ length: n }, () => { z = (z * 16807) % 2147483647; return z % 5 === 0 ? z % 400 : Infinity; });
  const kopie = arr.slice(), m = Grid.nearMin(g, arr);
  for (let k = 0; k < n; k++) assert.equal(m[k], nachbarMin(g, arr, k), `Zelle ${k}`);
  assert.deepEqual(arr, kopie, "Eingabe unverändert");
});

test("0.9.13: Straßenzelle mit Feuer daneben ist kein sicherer Standort (bis 0.9.12 immer „erfüllt“)", async () => {
  const L = await lage(90, 18), s = L.rechne(), ready = 30, need = ready + S.vehicleSafetyMin;
  let geprueft = 0;
  for (let k = 0; k < L.osm.drivable.length; k++) {
    if (L.osm.drivable[k] !== 1 || isFinite(L.res.tPossible[k])) continue; // brennt selbst nie
    const nah = nachbarMin(L.g, L.res.tPossible, k);
    if (nah >= need) continue;
    const [la, lo] = Grid.cellLatLng(L.g, k), c = Suggest.checkPosition(L.g, L.res, s.ctx, P, la, lo, ready);
    assert.equal(c.ok, false, `Feuer nebenan nach ${Math.round(nah)} min, gefordert ${need}`);
    assert.ok(Math.abs(c.frontMin - nah) < 1e-3);
    assert.match(c.text, /am Standort oder direkt daneben schon nach/);
    assert.doesNotMatch(c.text, /Sicherheitsannahmen erfüllt/);
    geprueft++;
  }
  assert.ok(geprueft >= 10, `Lage prüft den Fall wirklich: ${geprueft} Straßenzellen`);
});

test("0.9.13: Alle vorgeschlagenen Standorte und der Bereitstellungsraum halten den Puffer auch gegen Feuer nebenan ein", async () => {
  let riegel = 0;
  for (const [dir, m] of [[90, 150], [315, 500], [225, 300]]) {
    const L = await lage(dir, 18, m), s = L.rechne();
    for (const v of s.vehicles) {
      const k = L.zelle(v), bereit = v.stage ? s.lineInfo.readyMin : v.readyMin, wo = `Wind ${dir}°, ${v.vehicleId} ${v.task}`;
      assert.ok(nachbarMin(L.g, L.res.tPossible, k) >= bereit + S.vehicleSafetyMin - 1e-3, `${wo}: Puffer`);
      assert.ok(nachbarMin(L.g, L.res.earliest, k) > bereit, `${wo}: kein Lauf vor der Bereitschaft`);
      if (v.taskKind === "Riegel") riegel++;
    }
    for (const l of s.lines) assert.equal(l.check, undefined, "neue Vorschläge brauchen keine Nachprüfung");
  }
  assert.ok(riegel >= 5, `Riegel bleiben besetzt: ${riegel}`);
});

test("0.9.13: Gesperrte Linie und gesperrtes Fahrzeug werden nach einer Winddrehung neu geprüft", async () => {
  const A = await lage(315, 18, 300), B = await lage(285, 45, 300, 315), a = A.rechne();
  const sperre = () => { // je Rechnung frische Kopien, wie sie die App nach dem Sperren hält
    const m = new Map();
    for (const l of a.lines) m.set(l.id, { ...l, latlngs: l.latlngs.map((q) => [...q]), locked: true });
    for (const v of a.vehicles.filter((q) => !q.stage)) m.set(v.id, { ...v, locked: true });
    return { locked: m, excluded: new Set() };
  };
  assert.ok(a.lines.length && a.vehicles.some((v) => !v.stage), "Lage A hat Linie und Fahrzeuge");
  // Gegenprobe: mit derselben Prognose bleibt alles gültig, Zahlen unverändert
  const aa = A.rechne(sperre());
  for (const l of aa.lines.filter((q) => q.locked)) {
    const vorher = a.lines.find((q) => q.id === l.id);
    assert.equal(l.check.ok, true, l.check.text);
    assert.ok(Math.abs(l.minArrivalMin - vorher.minArrivalMin) <= 1, `${l.id}: ${l.minArrivalMin} gegen ${vorher.minArrivalMin}`);
  }
  for (const v of aa.vehicles.filter((q) => q.locked)) assert.equal(v.check.ok, true, `${v.vehicleId}: ${v.check.text}`);
  assert.ok(!aa.alerts.some((t) => Suggest.KEPT_ALERT.test(t)));

  const b = B.rechne(sperre()), zu = Grid.nearMin(B.g, B.res.tPossible);
  let unsicher = 0;
  for (const v of b.vehicles.filter((q) => q.locked)) {
    const soll = zu[B.zelle(v)] >= v.check.needMin && nachbarMin(B.g, B.res.earliest, B.zelle(v)) > v.check.readyMin && b.ctx.dist1h[B.zelle(v)] >= S.vehicleMinDistM;
    assert.equal(v.check.ok, soll, `${v.vehicleId}: ${v.check.text}`);
    if (!soll) unsicher++;
  }
  assert.ok(unsicher >= 1, "Winddrehung macht mindestens einen gesperrten Standort unsicher");
  assert.ok(b.alerts.some((t) => /^ACHTUNG Standort – .*mit der aktuellen Prognose nicht sicher/.test(t)), b.alerts.join(" | "));
  for (const l of b.lines.filter((q) => q.locked)) {
    assert.ok(l.check && l.check.text);
    assert.ok(Math.abs(l.minArrivalMin - Math.min(...l.cells.map((k) => zu[k]))) < 1e-3, `${l.id}: Ankunftszeit aus der aktuellen Prognose`);
    if (!l.check.ok) assert.ok(!b.vehicles.some((v) => !v.locked && v.lineId === l.id), "ungültige Linie bekommt keine neuen Fahrzeuge");
  }
  assert.deepEqual([...new Set(b.lines.filter((q) => q.locked).map((l) => l.check.ok))].sort(), [false, true], "die Lage enthält eine gültige und eine ungültige Linie");
});

test("0.9.13: Vom Feuer überlaufene gesperrte Linie bleibt stehen, bekommt eine Warnung und keine Fahrzeuge", async () => {
  const L = await lage(90, 18, 300), a = L.rechne(), [zx, zy] = a.ctx.ignXY;
  const ll = (x, y) => L.g.proj.toLatLng(x, y);
  const linie = { id: "linie:test", type: "linie", kind: "track", candId: "test", latlngs: [ll(zx - 100, zy - 200), ll(zx - 100, zy + 200)], lengthM: 400, minArrivalMin: 200, leadMin: 170, reason: "Test", locked: true };
  const s = L.rechne({ locked: new Map([[linie.id, linie]]), excluded: new Set() });
  const l = s.lines.find((q) => q.id === linie.id);
  assert.ok(l, "Linie wird nicht entfernt, das entscheidet die Einsatzleitung");
  assert.equal(l.check.ok, false);
  assert.ok(l.minArrivalMin < 200, `alte Ankunftszeit ersetzt: ${l.minArrivalMin}`);
  assert.ok(!s.vehicles.some((v) => v.lineId === l.id));
  assert.equal(s.alerts.filter((t) => /^ACHTUNG Linie – R1 /.test(t)).length, 1, s.alerts.join(" | "));
});

test("0.9.13: Mehrere unsichere Fahrzeuge am selben Ort ergeben eine Warnzeile, sichere keine", () => {
  const v = (id, lat, ok, needMin) => ({ vehicleId: id, vehicle: { typ: id }, lat, lon: 7.3, task: "Riegel R1", check: { ok, needMin, text: `gefordert ${needMin}` } });
  const z = Suggest.keptAlerts({ lines: [], vehicles: [v("A", 50.8, false, 90), v("B", 50.8, false, 110), v("C", 50.9, true, 90), v("D", 51, false, 90), { vehicleId: "E", lat: 50, lon: 7 }] });
  assert.equal(z.length, 2);
  assert.match(z[0], /2 Fahrzeuge am selben Ort \(A, B\).*gefordert 110/);
  assert.match(z[1], /^ACHTUNG Standort – D, Riegel R1/);
});

test("0.9.13: Prüfergebnis nachtragen erzeugt keinen Rückgängig-Schritt", () => {
  const st = VD.createStore();
  st.place({ id: "a", lat: 1, lon: 2, warn: null, checkShort: "alt" });
  st.annotate(() => ({ warn: "neu", checkShort: "Front nach 45 min" }));
  assert.equal(st.get("a").warn, "neu");
  assert.equal(st.get("a").lat, 1);
  assert.equal(st.undo(), true);
  assert.equal(st.all.length, 0, "Rückgängig nimmt das Ablegen zurück, nicht die Prüfung");
});
