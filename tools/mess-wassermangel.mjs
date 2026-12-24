// Ursachen des Wassermangels der zuerst eingeplanten Fahrzeuge („Erstfahrzeuge“), wenn Nachrücker
// eingeplant sind. Verändert an derselben Lage jeweils EINEN Einfluss und vergleicht die Fehlmenge.
// Synthetische Lagen (7b, siehe mess-nachruecker.mjs), KEINE Einsatzdaten.
// Aufruf: node tools/mess-wassermangel.mjs [--alles]   (Werte: zuerst eingeplante Fahrzeuge, 6 h)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { lage7 } from "./mess-nachruecker.mjs";
const require = createRequire(import.meta.url);
const Rollen = require("../js/rollen.js");
const Water = require("../js/water.js");

export const LAGEN = [{}, { r: 100 }, { tw: false }, { r: 100, tw: false }, { wind: 16 }, { r: 150, wind: 10 }];

/** Kennwerte eines Laufs: Bilanz der Erstfahrzeuge, Verteilung der Lieferung, Auslastung. */
export function werte(r) {
  const erst = r.sim.consumers.filter((c) => !c.spaet), spaet = r.sim.consumers.filter((c) => c.spaet);
  const s = (l, k) => Math.round(l.reduce((a, c) => a + c[k], 0));
  const erstIds = new Set(erst.map((c) => c.id));
  const rang0 = new Set(r.plan.consumers.filter((c) => erstIds.has(c.id)).map((c) => c.basinId));
  const dt = r.sim.dt, zu = (f) => Math.round(r.sim.basins.filter(f).reduce((a, b) => a + b.inflow.reduce((x, y) => x + y * dt, 0), 0));
  const pendel = r.sim.vehicles.filter((v) => v.role === "pendel");
  // Lieferung an reine Nachrücker-Becken, während ein Erstfahrzeug unterversorgt ist
  let trotz = 0;
  const nur1 = r.sim.basins.filter((b) => !rang0.has(b.id));
  for (let k = 0; k < r.sim.N; k++) if (erst.some((c) => c.unmet[k] > 1e-6)) for (const b of nur1) trotz += b.inflow[k] * dt;
  return {
    nErst: erst.length, nSpaet: spaet.length, bedarfErst: s(erst, "servedL") + s(erst, "unmetL"), ausTank: s(erst, "fromTankL"), ausBecken: s(erst, "fromBasinL"),
    trocken: Math.min(...erst.map((c) => c.firstDryMin ?? Infinity)),
    fehlErst: s(erst, "unmetL"), fehlSpaet: s(spaet, "unmetL"), spaetAusBecken: s(spaet, "fromBasinL"),
    zuErst: zu((b) => rang0.has(b.id)), zuSpaet: zu((b) => !rang0.has(b.id)), trotzMangel: Math.round(trotz),
    pendel: pendel.length, umlaeufe: pendel.reduce((a, v) => a + v.cycles, 0), tankMittel: Math.round(pendel.reduce((a, v) => a + r.plan.vehicles.find((x) => x.id === v.id).tankL, 0) / (pendel.length || 1)),
    warteQ: Math.round(100 * r.sim.shuttleStats.waitSrcShare), warteB: Math.round(100 * r.sim.shuttleStats.waitBasinShare),
    quellen: r.sim.sources.map((q) => `${q.typ} ${Math.round(q.usedL)} l, ${Math.round(100 * q.utilization)} % belegt`).join("; "),
    becken: r.plan.basins.filter((b) => b.demandLpm).length, erstBecken: rang0.size,
  };
}

/** Nur für die Messung: fertigen Plan verändern und erneut simulieren (die App plant so nicht). */
function neu(r, f) {
  const plan = { ...r.plan, basins: r.plan.basins.map((b) => ({ ...b })), vehicles: r.plan.vehicles.map((v) => ({ ...v })), W: structuredClone(r.plan.W) };
  f(plan);
  return { plan, sim: Water.simulate(plan) };
}

/** Varianten: je ein Einfluss gegenüber 0.9.6 (Vorschlag mit Nachrückern, „Pendeln zuerst“). */
export function varianten(L) {
  const heute = Rollen.mitPendelVorrang(L).sug, ohne = L.compute({ ohneNachruecker: true });
  // Die Ursachen a–g gelten für den Vorrang bis 0.9.6; „0.9.7“ rechnet mit dem strengen Vorrang.
  const mitStreng = (i, an) => { const W = structuredClone(i.W); W.bedarf.vorrangStreng = an; return { ...i, W }; };
  const ein = (sug = heute) => mitStreng(L.waterInput(sug), false);
  const neu7 = () => mitStreng(ein(), true);
  const run = (i) => Water.run(i);
  const offen = (i) => { const W = structuredClone(i.W), Q = W.quellen; Q.hydrant.maxGleichzeitig = Q.offen.maxGleichzeitig = 50; Q.hydrant.defaultLpm = 80000; return { ...i, W }; };
  const spaetIds = new Set(heute.vehicles.filter((v) => v.spaet).map((v) => String(v.vehicleId)));
  const ohneSpaet = (i) => ({ ...i, consumers: i.consumers.filter((c) => !c.spaet) });
  const frei = (i) => { const rollen = { ...i.exclude.rollen }; for (const id of spaetIds) delete rollen[id]; return { ...i, exclude: { ...i.exclude, rollen } }; };
  const mehr = (i, n) => ({ ...i, sources: [...i.sources, ...Array.from({ length: n }, (_, k) => ({ ...i.sources[1], id: `z${k + 1}`, lat: i.sources[1].lat + 0.002 * (k + 1) }))] });
  const H = run(ein()), A = run(ohneSpaet(ein()));
  const nurErst = (p) => new Set(p.consumers.filter((c) => !c.spaet).map((c) => c.basinId));
  // Tankerauswahl wie im Plan ohne Verbrauch der Nachrücker
  const tankerA = new Set(A.plan.vehicles.filter((v) => v.role === "pendel").map((v) => v.id));
  const wenig = (p) => { for (const v of p.vehicles) if (v.role === "pendel" && !tankerA.has(v.id)) v.role = "reserve"; };
  const reserve = (p) => { p.W.bedarf.vorrangReserveMin = 1e6; };
  const sperre = (p) => { const e = nurErst(p); for (const b of p.basins) if (!e.has(b.id)) b.shuttleTarget = false; };
  return {
    "ohne Nachrücker": run(ein(ohne)),
    "0.9.6 mit Nachrückern": H,
    "0.9.7 strenger Vorrang": run(neu7()),
    "0.9.7, +2 Saugstellen": run(mehr(neu7(), 2)),
    "0.9.7, Quellen unbegrenzt": run(offen(neu7())),
    "a Nachrücker ohne Verbrauch": A,
    "b Nachrücker pendeln zusätzlich": run(frei(ein())),
    "c Quellen unbegrenzt": run(offen(ein())),
    "c Quellen unbegr., ohne Nachr.": run(offen(ein(ohne))),
    "d Beckenreserve voll": neu(H, reserve),
    "e keine Nachrücker-Becken": neu(H, sperre),
    "f nur Tanker wie in a": neu(H, wenig),
    "d+e": neu(H, (p) => { reserve(p); sperre(p); }),
    "d+e+f": neu(H, (p) => { reserve(p); sperre(p); wenig(p); }),
    // g) weitere Saugstellen neben der vorhandenen (1,5 km); Annahme: ebenso gut erreichbar
    "g +1 Saugstelle": run(mehr(ein(), 1)),
    "g +2 Saugstellen": run(mehr(ein(), 2)),
    "g +1 Saugstelle, ohne Nachr.": run(mehr(ein(ohne), 1)),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const o of LAGEN) {
    const L = await lage7(true, o);
    console.log(`\n7b ${JSON.stringify(o)}`);
    for (const [n, r] of Object.entries(varianten(L))) {
      const w = werte(r);
      if (process.argv.includes("--alles")) console.log(`  ${n}: ${JSON.stringify(w)}`);
      else console.log(`  ${n.padEnd(32)} ungedeckt ${String(w.fehlErst).padStart(6)} l, erstes trocken ${w.trocken === Infinity ? "nie" : w.trocken + " min"} | an Nachrücker-Becken ${w.zuSpaet} l | ${w.pendel} Pendelfz., warten an Quelle ${w.warteQ} % | ${w.quellen}`);
    }
  }
}
