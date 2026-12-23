// 0.9.5 (B): Abgleich des Rothermel-Kerns mit der Referenzbibliothek behave (US Forest Service).
// Referenzwerte: tests/fixtures/behave-rothermel.json, erzeugt mit tools/behave-referenz/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const P = require("../js/params.js");
const F = require("../js/model.js");
const REF = JSON.parse(readFileSync(new URL("./fixtures/behave-rothermel.json", import.meta.url), "utf8"));
const col = Object.fromEntries(REF.spalten.map((k, i) => [k, i]));
const zeilen = REF.zeilen.map((z) => Object.fromEntries(Object.entries(col).map(([k, i]) => [k, z[i]])));
const TOL = 0.01; // 1 % (gemessen: max. 0,3 %)

function unsere(z) {
  const M = { d1: z.d1, d10: z.d10, d100: z.d100, lh: z.lh, lw: z.lw };
  return F.rothermel(P.fuelModels[z.fm], M, z.u, z.tan, P.tonPerAcreToLbFt2, z.lim ? "rothermel1972" : "keine");
}

test("0.9.5 (B): Fixture deckt alle App-Brennstoffmodelle, beide Windbegrenzungen und Hang ab", () => {
  assert.equal(zeilen.length, 1680);
  const fms = new Set(zeilen.map((z) => z.fm));
  for (const m of Object.keys(P.fuelModels)) assert.ok(fms.has(+m), `FM${m} fehlt in der Referenz`);
  assert.ok(zeilen.some((z) => z.limEx === 1), "Referenz enthält Fälle mit greifender Windbegrenzung");
  assert.ok(zeilen.some((z) => z.tan > 0 && z.u > 0));
});

test("0.9.5 (B): Kopfrate und Reaktionsintensität stimmen mit behave auf 1 % überein (alle 1680 Fälle)", () => {
  let maxR = 0, maxIR = 0, n = 0;
  for (const z of zeilen) {
    const o = unsere(z);
    assert.equal(o.R > 0, z.R > 0, `brennt/brennt nicht unterschiedlich: ${JSON.stringify(z)}`);
    if (z.R > 0.01) {
      const d = Math.abs(o.R / z.R - 1);
      maxR = Math.max(maxR, d); n++;
      assert.ok(d <= TOL, `R weicht ${(d * 100).toFixed(2)} % ab: ${JSON.stringify(z)} unsere ${o.R}`);
    }
    if (z.IR > 0) maxIR = Math.max(maxIR, Math.abs(o.IR / z.IR - 1));
  }
  assert.ok(n > 1500);
  assert.ok(maxIR <= TOL, `IR max. ${(maxIR * 100).toFixed(2)} %`);
});

test("0.9.5 (B): Windbegrenzung greift in denselben Fällen wie bei behave", () => {
  for (const z of zeilen.filter((x) => x.lim === 1 && x.R > 0.01)) {
    assert.equal(unsere(z).windLimitExceeded, z.limEx === 1, JSON.stringify(z));
  }
});

test("0.9.5 (B): Voreinstellung ist 'keine' Windbegrenzung (wie behave); Rasterpfad begrenzt nur bei 'rothermel1972'", () => {
  assert.equal(P.rothermel.windLimit, "keine");
  assert.equal(F.windLimitOf(P), "keine");
  assert.equal(F.windLimitOf({}), "keine");
  const wh = [{ windKmh: 60, windDirDeg: 270, tempC: 30, rh: 20, rain24h: 0, rain72h: 0 }];
  const pert = { dMoist: 0, windFactor: 1, dDir: 0 };
  const cls = ["gras"].filter((k) => P.fuelClasses[k]);
  const list = cls.length ? cls : Object.keys(P.fuelClasses).filter((k) => P.fuelClasses[k].model === 1).slice(0, 1);
  assert.ok(list.length, "Klasse mit FM1 vorhanden");
  const a = F.precomputeRates(wh, list, P, pert);
  assert.ok(a.rmax[0].every((v) => v === Infinity));
  const P2 = { ...P, rothermel: { windLimit: "rothermel1972" } };
  const b = F.precomputeRates(wh, list, P2, pert);
  assert.ok(Number.isFinite(b.rmax[0][0]));
  // Kopfrate ohne Begrenzung höher, mit Begrenzung nie über der Obergrenze
  assert.ok(Math.max(...a.rates[0]) > Math.max(...b.rates[0]));
  assert.ok(Math.max(...b.rates[0]) <= b.rmax[0][0] * (1 + 1e-6));
});

test("0.9.5 (B): Raster mit Hang – 'rothermel1972' begrenzt Wind + Hang je Zelle, 'keine' nicht", () => {
  const list = Object.keys(P.fuelClasses).filter((k) => P.fuelClasses[k].model === 1).slice(0, 1);
  const wh = [{ windKmh: 60, windDirDeg: 270, tempC: 30, rh: 20, rain24h: 0, rain72h: 0 }];
  const pert = { dMoist: 0, windFactor: 1, dDir: 0 };
  const nx = 21, ny = 1, cell = 25;
  const elev = new Float32Array(nx).map((_, i) => i * 10); // 40 % bergauf nach Osten, Wind aus Westen
  const grid = { nx, ny, cell, fuel: new Uint8Array(nx), elev };
  const lauf = (wl) => {
    const PP = { ...P, rothermel: { windLimit: wl } };
    const pre = F.precomputeRates(wh, list, PP, pert);
    const slope = { pre, hang: F.hangFeld(grid, 1) };
    return F.travelTime(grid, list, pre.rates, Int32Array.from([0]), 1e9, slope)[nx - 1];
  };
  const tKeine = lauf("keine"), tLim = lauf("rothermel1972");
  assert.ok(Number.isFinite(tKeine) && Number.isFinite(tLim));
  assert.ok(tLim > tKeine * 1.05, `mit Begrenzung langsamer: ${tLim} vs ${tKeine}`);
});

// ------------------------------------------------------------------ 0.9.6 (B) Wind quer zum Hang, Ellipse
const VEK = JSON.parse(readFileSync(new URL("./fixtures/behave-vektor.json", import.meta.url), "utf8"));
const vek = VEK.zeilen.map((z) => Object.fromEntries(VEK.spalten.map((k, i) => [k, z[i]])));
const RAD = Math.PI / 180;

test("0.9.6 (B): Kopfrate, Richtung, Ellipse und Rate in beliebiger Richtung wie behave (alle 2100 Fälle)", () => {
  assert.equal(vek.length, 2100);
  let n = 0;
  for (const z of vek) {
    const r = F.rothermel(P.fuelModels[z.fm], z, z.u, z.tan, P.tonPerAcreToLbFt2, z.lim ? "rothermel1972" : "keine");
    const kW = r.C * Math.pow(r.ratio, -r.E), phiW = z.u > 0 ? kW * Math.pow(z.u, r.B) : 0;
    // y = hangaufwärts, Richtungen im Uhrzeigersinn
    const o = F.windHang(phiW, Math.sin(z.wd * RAD), Math.cos(z.wd * RAD), r.phiS, 0, 1, kW, r.B, r.phiLim, {});
    const R = r.R0 * (1 + o.phi), e = o.ecc;
    const Rpsi = (R * (1 - e)) / (1 - e * (o.ux * Math.sin(z.psi * RAD) + o.uy * Math.cos(z.psi * RAD)));
    const info = JSON.stringify(z);
    assert.ok(Math.abs(R / z.R - 1) < 0.01, `R ${R}: ${info}`);
    assert.ok(Math.abs(1 / Math.sqrt(1 - e * e) / z.lb - 1) < 0.01, `L/B ${1 / Math.sqrt(1 - e * e)}: ${info}`);
    if (e > 0) { // ohne Wind und Hang gibt es keine Richtung
      const d = Math.abs(((Math.atan2(o.ux, o.uy) / RAD - z.dir + 540) % 360) - 180);
      // behave setzt Winkel unter 0,5 Grad auf 0
      assert.ok(d < 0.6, `Richtung ${Math.atan2(o.ux, o.uy) / RAD}: ${info}`); n++;
    }
    assert.ok(Math.abs(Rpsi / z.Rpsi - 1) < 0.02, `Rpsi ${Rpsi}: ${info}`);
  }
  assert.ok(n > 1900, String(n));
});
