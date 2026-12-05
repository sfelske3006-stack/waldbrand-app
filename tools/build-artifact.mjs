// Baut eine Einzeldatei-Vorschau (dist/vorschau.html) für die Veröffentlichung als Artifact.
// ALLES inline, auch Leaflet (0.9.2, Sicherheitsbefund 01.12.2026).
//
// Bis 0.9.1 lud die Vorschau Leaflet von cdnjs, ohne integrity-Attribut: wer die Auslieferung
// dieses Skripts beeinflussen kann, führt Code im Origin der veröffentlichten Seite aus. Die
// normale App ist nicht betroffen, sie lädt vendor/leaflet/leaflet.js lokal.
// ENTSCHEIDUNG: Leaflet wird eingebettet und das CDN entfällt – kein integrity-Hash.
// Begründung gegen den Hash: Er wäre nur richtig, wenn die Datei bei cdnjs Byte für Byte der
// lokalen vendor/leaflet/leaflet.js (Leaflet 1.9.4) entspricht. Das ist hier nicht prüfbar, weil
// externe Hosts in dieser Umgebung gesperrt sind; ein geratener Hash macht die Vorschau
// unbenutzbar (der Browser verwirft das Skript und die Karte fehlt ganz).
// Begründung für das Einbetten: Die Vorschau ist eine EINZELDATEI – CSS, Fahrzeugliste,
// Gemeindeteile und auf Wunsch das Geländemodell stehen schon inline. Ein einzelner externer
// Abruf widerspricht diesem Zweck und ist zugleich die einzige Stelle, über die fremder Code
// hineinkommen kann. Kosten: +144 KB auf bisher ca. 1,19 MB (+12 %).
// Aufruf: node tools/build-artifact.mjs          (ohne Geländemodell: Vorschau rechnet ohne Hang, mit Warnung)
//        node tools/build-artifact.mjs --dgm    (bettet data/dgm25.* als Base64 ein, ca. +1,8 MB)
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rd = (p) => fs.readFileSync(path.join(root, p), "utf8");
let html = rd("index.html");

let leafletCss = rd("vendor/leaflet/leaflet.css").replace(/url\(images\/([\w-]+\.png)\)/g, (_, f) => {
  const b64 = fs.readFileSync(path.join(root, "vendor/leaflet/images", f)).toString("base64");
  return `url(data:image/png;base64,${b64})`;
});
const leafletJs = rd("vendor/leaflet/leaflet.js").replace(/<\/script/gi, "<\\/script");
// Dateiliste und Version zentral aus index.html (seit 0.9.3: JSON-Datenblock + loader.js?v=…)
const man = JSON.parse(html.match(/<script type="application\/json" id="wb-manifest">([\s\S]*?)<\/script>/)[1]);
const version = html.match(/<script src="loader\.js\?v=([^"]+)"><\/script>/)[1];
// eigene Stylesheets zentral aus dem Manifest (css/app.css, css/search.css, …)
const appCss = man.css.filter((f) => !f.startsWith("vendor/")).map((f) => `/* ${f} */\n${rd(f)}`).join("\n");
const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("<!--WB-SCRIPTS-->"));
const jsList = man.js.filter((f) => !f.startsWith("vendor/"));
/*
 * Content-Security-Policy der Einzeldatei (0.9.3, Punkt C).
 * Die Vorschau ist EINE Datei – alle Skripte stehen zwangsläufig inline. 'unsafe-inline' wäre
 * hier also kein Zugeständnis an den Loader, sondern die Aufgabe des Schutzes. Stattdessen
 * berechnet dieses Werkzeug je Inline-Skript einen sha256-Hash und schreibt ihn in die Richtlinie:
 * Der Browser führt genau diese Blöcke aus und sonst keinen. Preis: Wer die erzeugte Datei von
 * Hand ändert, macht sie unbrauchbar (der Browser verwirft alle Skripte). Deshalb prüft
 * tests/model.test.mjs die Hashes gegen den Inhalt der Datei – eine Abweichung fällt im Test auf
 * und nicht erst im Browser. Ereignis-Attribute (onclick=…) gibt es in index.html nicht
 * (gemessen), 'unsafe-hashes' ist deshalb nicht nötig.
 * Die Datei beginnt mit <meta charset="utf-8">: ohne feste Kodierung decodiert ein Server mit
 * anderer Vorgabe die Umlaute anders, die Hashes passen dann nicht mehr und die Seite bleibt leer.
 */
const blocks = [];
const sc = (code) => { blocks.push(code); return `<script>${code}</script>`; };
const vehicles = JSON.parse(rd("data/fahrzeuge.json"));
const grenzen = fs.existsSync(path.join(root, "data/gemeindeteile.json")) ? rd("data/gemeindeteile.json").trim() : "null";
const withDgm = process.argv.includes("--dgm") && fs.existsSync(path.join(root, "data/dgm25.bin"));
const dgmInline = withDgm
  ? `window.__INLINE_DGM = { meta: ${rd("data/dgm25.json").trim()}, b64: "${fs.readFileSync(path.join(root, "data/dgm25.bin")).toString("base64")}" };\n`
  : "";

// Reihenfolge wie in der App: Version/Pfadhilfe, Leaflet, eingebettete Daten, dann die Module.
const head = sc(`window.WB_VERSION = ${JSON.stringify(version)}; window.WB_ASSET = function (p) { return p; };`);
const leaflet = sc(`/* vendor/leaflet/leaflet.js (Leaflet 1.9.4, BSD-2-Clause, siehe vendor/leaflet/LICENSE) */
${leafletJs}
`);
const daten = sc(`
window.__ARTIFACT_MODE = true;
window.__INLINE_FAHRZEUGE = ${JSON.stringify(vehicles)};
window.__INLINE_GEMEINDETEILE = ${grenzen};
${dgmInline}`);
const scripts = jsList.map((f) => sc(`/* ${f} */\n${rd(f).replace(/<\/script/gi, "<\\/script")}\n`)).join("\n");
const hashes = blocks.map((c) => `'sha256-${crypto.createHash("sha256").update(c, "utf8").digest("base64")}'`).join(" ");
const csp = [
  "default-src 'self'",
  `script-src ${hashes}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://www.wms.nrw.de https://tile.openstreetmap.org https://tile.googleapis.com",
  "connect-src 'self' https://api.open-meteo.com https://archive-api.open-meteo.com https://overpass-api.de https://nominatim.openstreetmap.org https://tile.googleapis.com",
  "font-src 'self'", "media-src 'none'", "object-src 'none'", "frame-src 'none'", "worker-src 'none'",
  "base-uri 'self'", "form-action 'none'",
].join("; ");

const out = `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>Waldbrand-Lagebild NKS</title>
<style>
${leafletCss}
${appCss}
</style>
${head}
${body}
${leaflet}
${daten}
${scripts}
`;
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.writeFileSync(path.join(root, "dist/vorschau.html"), out);
console.log(`dist/vorschau.html geschrieben (${(out.length / 1024).toFixed(0)} KB)`);
