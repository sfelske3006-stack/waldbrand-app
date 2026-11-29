/*
 * Alle docs/*.png auf 256 Farben quantisieren (Rahmenbedingung des Auftraggebers).
 * Die Screenshots entstehen in tests/e2e.mjs mit deviceScaleFactor 2 als 24-bit-PNG und sind dann
 * 0,3–2,7 MB groß; quantisiert liegen sie bei rund einem Viertel davon. Aufruf:
 *   node tools/quantize-docs-png.mjs
 * Braucht Python 3 mit Pillow (PIL). Wird nach jedem Screenshot-Lauf vor dem Commit ausgeführt.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

const docs = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "docs");
const files = readdirSync(docs).filter((f) => f.toLowerCase().endsWith(".png")).sort();
if (!files.length) { console.log("Keine PNG-Dateien in docs/ gefunden."); process.exit(0); }

const py = `
import sys
from PIL import Image
for p in sys.argv[1:]:
    im = Image.open(p)
    # Bereits palettiert und <= 256 Farben: unverändert lassen (kein erneutes Umrechnen).
    if im.mode == "P" and len(im.getcolors(256) or []) <= 256:
        print("unveraendert " + p)
        continue
    im = im.convert("RGB").quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)
    im.save(p, optimize=True)
    print("quantisiert " + p)
`;

let vorher = 0, nachher = 0;
const abs = files.map((f) => path.join(docs, f));
for (const f of abs) vorher += statSync(f).size;
const out = execFileSync("python3", ["-I", "-c", py, ...abs], { encoding: "utf8" });
for (const f of abs) nachher += statSync(f).size;
process.stdout.write(out);
const mb = (b) => (b / 1048576).toFixed(2) + " MB";
console.log(`${files.length} Dateien: ${mb(vorher)} -> ${mb(nachher)}`);
