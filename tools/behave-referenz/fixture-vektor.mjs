// Erzeugt tests/fixtures/behave-vektor.json aus driver-vektor.cpp (Wind quer zum Hang, Ellipse; 0.9.6 B).
// Aufruf: node tools/behave-referenz/fixture-vektor.mjs <treiber> <ausgabe.json> <behave-commit>
import { execFileSync } from "child_process"; import { writeFileSync } from "fs";
const lines = [];
for (const [lim, psis] of [[0, [70, 200]], [1, [70]]]) for (const f of [1, 2, 3, 5, 8, 9, 10]) for (const u of [0, 88, 264, 440, 880])
  for (const t of [0, 0.15, 0.3, 0.6]) for (const wd of [0, 45, 90, 135, 180]) for (const psi of psis)
    lines.push(`${f} 0.06 0.07 0.08 0.9 0.9 ${u} ${t} ${lim} ${wd} ${psi}`);
const zeilen = execFileSync(process.argv[2], { input: lines.join("\n") + "\n" }).toString().trim().split("\n").map(JSON.parse);
writeFileSync(process.argv[3], JSON.stringify({
  quelle: "behave (US Forest Service, Missoula Fire Sciences Laboratory), github.com/firelab/behave, Commit " + process.argv[4] + "; gemeinfrei (public domain, US-Bundesbehörde).",
  erzeugt: "tools/behave-referenz/driver-vektor.cpp, erzeugt am 23.12.2026 für 0.9.6 B. Wind in Flammenhöhe (DirectMidflame), Richtungen relativ zu hangaufwärts.",
  einheiten: "Feuchten als Anteil; u ft/min; wd = Richtung, in die der Wind weht, dir = Richtung der stärksten Ausbreitung, psi = gesuchte Richtung, alle Grad im Uhrzeigersinn von hangaufwärts; R, Rpsi ft/min (Rpsi vom Zündpunkt); lb = Längen-Breiten-Verhältnis",
  spalten: ["fm", "d1", "d10", "d100", "lh", "lw", "u", "tan", "lim", "wd", "psi", "R", "dir", "lb", "Rpsi"],
  zeilen,
}).replace(/\],\[/g, "],\n[") + "\n");
console.log(zeilen.length);
