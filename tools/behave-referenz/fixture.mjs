// Erzeugt tests/fixtures/behave-rothermel.json aus dem behave-Treiber (siehe driver.cpp).
// Aufruf: node tools/behave-referenz/fixture.mjs <treiber> <ausgabe.json> <behave-commit>
import { execFileSync } from "child_process"; import { writeFileSync } from "fs";
const fms=[1,2,3,5,8,9,10], d1s=[0.03,0.06,0.09,0.12], lives=[0.6,1.2], us=[0,88,264,440,880], ts=[0,0.3,0.6];
const lines=[]; for (const lim of [0,1]) for (const f of fms) for (const d of d1s) for (const l of lives) for (const u of us) for (const t of ts)
  lines.push(`${f} ${d} ${+(d+0.01).toFixed(2)} ${+(d+0.02).toFixed(2)} ${l} ${l} ${u} ${t} ${lim}`);
const out = execFileSync(process.argv[2], { input: lines.join("\n")+"\n" }).toString().trim().split("\n").map(JSON.parse);
const rows = out.map(b=>[b.fm,b.M[0],b.M[1],b.M[2],b.M[3],b.M[4],b.u,b.tan,b.lim,+b.R.toPrecision(7),+b.IR.toPrecision(7),b.limEx]);
const doc = {
  quelle: "behave (US Forest Service, Missoula Fire Sciences Laboratory), github.com/firelab/behave, Commit " + process.argv[4] + "; gemeinfrei (public domain, US-Bundesbehörde).",
  erzeugt: "Treiber mit Surface::updateSurfaceInputs, WindHeightInputMode::DirectMidflame, Wind direkt hangaufwärts (RelativeToUpslope, Richtung 0), doSurfaceRunInDirectionOfMaxSpread. Erzeugt am 09.12.2026 für 0.9.5 B.",
  einheiten: "Feuchten als Anteil; Wind in Flammenhöhe ft/min; tan = Tangens der Hangneigung; lim 0 = ohne Windbegrenzung (Voreinstellung behave), 1 = mit Begrenzung; R ft/min; IR Btu/ft²/min; limEx 1 = Begrenzung hat gegriffen",
  spalten: ["fm","d1","d10","d100","lh","lw","u","tan","lim","R","IR","limEx"],
  zeilen: rows,
};
writeFileSync(process.argv[3], JSON.stringify(doc).replace(/\],\[/g, "],\n[") + "\n");
console.log(rows.length);
