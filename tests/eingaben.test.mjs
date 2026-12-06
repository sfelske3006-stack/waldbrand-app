/*
 * Unit-Tests zu Version 0.9.3, Punkt D: Eingangsprüfung härten.
 * Geprüft werden js/validate.js (Fahrzeugimport) und js/osm.js (Overpass-Koordinaten).
 *
 * Die Gegenprobe am Ende ist die wichtigste Prüfung des Punktes: Die MITGELIEFERTE Liste
 * data/fahrzeuge.json (150 Fahrzeuge, echte Daten) muss die Prüfung vollständig passieren.
 * Wird auch nur ein Eintrag abgelehnt oder ein Feld verloren, ist die Prüfung zu streng.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const fs = require("node:fs");
const path = require("node:path");
const P = require("../js/params.js");
const Grid = require("../js/grid.js");
globalThis.Grid = Grid;
const V = require("../js/validate.js");
const Osm = require("../js/osm.js");
const Dispatch = require("../js/dispatch.js");
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");

const fz = (o) => ({ id: "t1", typ: "HLF 20", ...o });
const pruef = (list) => V.vehicles(list, P);

// ------------------------------------------------------------------ Positivliste der Felder
test("0.9.3 (D): unbekannte Felder werden verworfen, nicht durchgereicht – mit Hinweis, nicht als Fehler", () => {
  const r = pruef([fz({ bezeichnung: "HLF", onclick: "alert(1)", __proto__x: "x", skript: "<b>", tank_l: 1600 })]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.out.length, 1);
  const o = r.out[0];
  assert.equal(o.onclick, undefined, "unbekanntes Feld „onclick“ darf nicht im Ergebnis stehen");
  assert.equal(o.skript, undefined);
  assert.equal(o.__proto__x, undefined);
  assert.equal(o.bezeichnung, "HLF");
  assert.equal(o.tank_l, 1600);
  // Nur Felder der Positivliste, nichts darüber hinaus
  for (const k of Object.keys(o)) assert.ok(k in V.FELDER, `Feld „${k}“ ist nicht in der Positivliste`);
  assert.ok(r.hinweise.some((h) => /unbekannte\(s\) Feld\(er\) nicht übernommen/.test(h) && /onclick/.test(h)), r.hinweise.join(" | "));
});

test("0.9.3 (D): ein unbekanntes Feld mit spitzen Klammern kann die Zeile nicht mehr vergiften", () => {
  // Bis 0.9.2 wurden nur zehn bekannte Textfelder geprüft und der Rest mit `...v` durchgereicht.
  const r = pruef([fz({ bezeichnung: "harmlos", irgendwas: '<img src=x onerror="alert(1)">' })]);
  assert.deepEqual(r.errors, [], "die Zeile bleibt gültig");
  assert.equal(JSON.stringify(r.out[0]).includes("onerror"), false, "der Inhalt ist weg, nicht nur unsichtbar");
});

test("0.9.3 (D): die Regeln aus 0.9.2 bleiben unverändert (nur < > verboten, 300 Zeichen, & erlaubt)", () => {
  // Spitze Klammern: Zeile wird GAR NICHT übernommen (Fehler).
  const bad = pruef([fz({ bezeichnung: "<img src=x onerror=1>" })]);
  assert.equal(bad.out.length, 0);
  assert.match(bad.errors[0], /spitze Klammern/);
  // Steuerzeichen ebenso
  assert.equal(pruef([fz({ bezeichnung: "A​B" })]).out.length, 0);
  // & " ' ` \ { } bleiben erlaubt – echte Quellen-URLs enthalten & (vier Fehlablehnungen in 0.9.2)
  const ok = pruef([fz({ quelle: "https://example.invalid/x?cHash=1&id=2", bezeichnung: `a"b'c\`d\\e{f}` })]);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.out[0].quelle, "https://example.invalid/x?cHash=1&id=2");
  // Länge: gekürzt und gemeldet, NICHT abgelehnt
  const lang = pruef([fz({ bezeichnung: "A".repeat(500) })]);
  assert.deepEqual(lang.errors, []);
  assert.equal(lang.out[0].bezeichnung.length, V.TEXT_MAX);
  assert.ok(lang.hinweise.some((h) => /auf 300 Zeichen gekürzt/.test(h)), lang.hinweise.join(" | "));
  // 214 Zeichen (längstes echtes Feld) bleiben unverändert
  const echt = "D".repeat(214);
  assert.equal(pruef([fz({ tank_quelle: echt })]).out[0].tank_quelle, echt);
});

test("0.9.3 (D): Pflichtfelder, doppelte id und Zahlen wie bisher", () => {
  assert.match(pruef([{ typ: "HLF 20" }]).errors.join(" "), /„id“ fehlt/);
  assert.match(pruef([{ id: "a" }]).errors.join(" "), /„typ“ fehlt/);
  assert.match(pruef([fz({}), fz({})]).errors.join(" "), /id „t1“ doppelt/);
  assert.match(pruef([fz({ tank_l: "viel" })]).errors.join(" "), /„tank_l“ ist keine gültige Zahl/);
  assert.match(pruef([fz({ pumpe_lpm: -5 })]).errors.join(" "), /„pumpe_lpm“ ist keine gültige Zahl/);
  assert.equal(pruef([fz({ tank_l: "1.600,5" })]).out[0].tank_l, null, "Tausenderpunkt ist keine Zahl – Fehler, kein Ratespiel");
  assert.equal(pruef([fz({ tank_l: "1600,5" })]).out[0].tank_l, 1600.5, "Komma als Dezimaltrennzeichen bleibt");
  assert.match(pruef([fz({ tank_l: [] })]).errors.join(" "), /„tank_l“ ist keine gültige Zahl/, "Number([]) ist 0 – darf nicht als Zahl durchgehen");
  assert.equal(pruef([fz({ tank_l: " 1600 " })]).out[0].tank_l, 1600, "Leerzeichen um die Zahl sind harmlos");
  // ja/nein-Felder
  assert.equal(pruef([fz({ verfuegbar: "nein" })]).out[0].verfuegbar, false);
  assert.equal(pruef([fz({ verfuegbar: "ja" })]).out[0].verfuegbar, true);
  assert.equal(pruef([fz({})]).out[0].verfuegbar, true, "ohne Angabe verfügbar");
  assert.equal(pruef([fz({})]).out[0].pflicht, undefined, "ohne Angabe kein Pflichtfahrzeug");
  assert.equal(pruef([fz({ typ: "MTF" })]).out[0].loeschfahrzeug, false, "MTF ist kein Löschfahrzeug");
  assert.equal(pruef([fz({ typ: "HLF 20" })]).out[0].loeschfahrzeug, true);
});

// ------------------------------------------------------------------ Koordinaten
test("0.9.3 (D): Koordinaten – Number.isFinite und Wertebereich statt „Zahl ≥ 0“", () => {
  // Bis 0.9.2 galt nur „Zahl und nicht negativ“: alle folgenden Werte waren zulässig.
  for (const [lat, lon, muster] of [
    [1234, 7.33, /„lat“ liegt außerhalb des gültigen Bereichs -90 bis 90/],
    [50.85, 999, /„lon“ liegt außerhalb des gültigen Bereichs -180 bis 180/],
    ["Infinity", 7.33, /„lat“ ist keine Zahl/],
    ["NaN", 7.33, /„lat“ ist keine Zahl/],
    [50.85, "Osten", /„lon“ ist keine Zahl/],
    // Number([]) und Number(false) sind 0 – also „endlich“ und im Golf von Guinea gültig
    [[], 7.33, /„lat“ ist keine Zahl/],
    [{}, 7.33, /„lat“ ist keine Zahl/],
    [false, 7.33, /„lat“ ist keine Zahl/],
    [50.85, [], /„lon“ ist keine Zahl/],
  ]) {
    const r = pruef([fz({ lat, lon })]);
    assert.match(r.errors.join(" "), muster, `lat=${lat} lon=${lon}: ${r.errors.join(" ")}`);
  }
  // Südliche Breite / westliche Länge sind gültig (0.9.2 hätte sie als „< 0“ abgelehnt)
  const sued = pruef([fz({ lat: -33.9, lon: -18.4 })]);
  assert.deepEqual(sued.errors, []);
  assert.equal(sued.out[0].lat, -33.9);
  // Fehlende Koordinate bleibt fehlend und wird NICHT zu 0 (Golf von Guinea)
  for (const leer of [undefined, null, ""]) {
    const r = pruef([fz({ lat: leer, lon: leer })]);
    assert.deepEqual(r.errors, []);
    assert.equal("lat" in r.out[0], false, `lat=${JSON.stringify(leer)} darf keinen Wert erzeugen`);
  }
});

test("0.9.3 (D): Plausibilität NRW/Deutschland ist ein HINWEIS, kein Fehler – Nachbarkreise fallen nicht heraus", () => {
  // In NRW: kein Hinweis
  const nrw = pruef([fz({ lat: 50.85, lon: 7.33 })]);
  assert.deepEqual(nrw.errors, []);
  assert.deepEqual(nrw.hinweise, []);
  // Direkt hinter der Landesgrenze (Koblenz, Rheinland-Pfalz): KEIN Hinweis – das Fenster ist
  // absichtlich großzügig gerundet, damit Nachbarkreise und -gemeinden keine Meldung auslösen.
  const nah = pruef([fz({ lat: 50.36, lon: 7.59 })]);
  assert.deepEqual(nah.errors, []);
  assert.deepEqual(nah.hinweise, []);
  // Deutlich außerhalb von NRW, aber in Deutschland (Mainz): Hinweis, aber übernommen
  const rlp = pruef([fz({ lat: 49.99, lon: 8.25 })]);
  assert.deepEqual(rlp.errors, []);
  assert.equal(rlp.out.length, 1);
  assert.ok(rlp.hinweise.some((h) => /außerhalb von NRW, aber in Deutschland/.test(h)), rlp.hinweise.join(" | "));
  // Außerhalb Deutschlands: Hinweis, ebenfalls übernommen
  const aus = pruef([fz({ lat: 48.2, lon: 16.37 })]);
  assert.deepEqual(aus.errors, []);
  assert.equal(aus.out.length, 1);
  assert.ok(aus.hinweise.some((h) => /außerhalb von Deutschland/.test(h)), aus.hinweise.join(" | "));
  // Vertauschte Spalten werden benannt (7.33 / 50.85 statt 50.85 / 7.33)
  const tausch = pruef([fz({ lat: 7.33, lon: 50.85 })]);
  assert.deepEqual(tausch.errors, []);
  assert.ok(tausch.hinweise.some((h) => /lat und lon vertauscht/.test(h)), tausch.hinweise.join(" | "));
});

// ------------------------------------------------------------------ Gegenprobe an den echten Daten
test("0.9.3 (D): Gegenprobe – die mitgelieferte Liste (150 Fahrzeuge) passiert die Prüfung vollständig", () => {
  const roh = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fahrzeuge.json"), "utf8"));
  const nd = Dispatch.normalize(roh);
  assert.equal(nd.fahrzeuge.length, 150, "Erwartung des Auftrags: 150 Fahrzeuge");
  const r = V.vehicles(nd.fahrzeuge, P);
  assert.deepEqual(r.errors, [], `kein Eintrag darf abgelehnt werden: ${r.errors.slice(0, 5).join(" | ")}`);
  assert.equal(r.out.length, 150, "alle 150 Fahrzeuge bleiben erhalten");
  assert.ok(!r.hinweise.some((h) => /gekürzt/.test(h)), `kein echtes Feld darf gekürzt werden: ${r.hinweise.join(" | ")}`);
  assert.ok(!r.hinweise.some((h) => /außerhalb/.test(h)), `kein Standorthinweis erwartet: ${r.hinweise.join(" | ")}`);
  // Kein INHALTLICHES Feld der echten Liste darf durch die Positivliste verloren gehen.
  // Ausnahme: die Synonyme, die Dispatch.normalize() auf den kanonischen Namen abbildet.
  const synonyme = { quelle_typ: "quellentyp" };
  const verloren = new Set();
  nd.fahrzeuge.forEach((v, k) => {
    for (const f of Object.keys(v)) {
      const ziel = synonyme[f] || f;
      if (!(ziel in V.FELDER)) verloren.add(f);
      else if (v[f] !== undefined && v[f] !== null && r.out[k][ziel] === undefined) verloren.add(`${f} (Wert verloren)`);
    }
  });
  assert.deepEqual([...verloren], [], "Positivliste zu eng – diese Felder der echten Liste fehlen im Ergebnis");
  // Stichprobe: Herkunftsangaben und Normwerte stehen unverändert im Ergebnis
  const a = nd.fahrzeuge[0], b = r.out[0];
  assert.equal(b.tank_quelle, a.tank_quelle);
  assert.equal(b.quelle, a.quelle);
  assert.equal(b.quellentyp, a.quelle_typ);
  assert.deepEqual(b.annahmen, a.annahmen ?? undefined);
  assert.equal(b.tank_l, a.tank_l);
});

// ------------------------------------------------------------------ Overpass-Koordinaten (js/osm.js)
test("0.9.3 (D): Overpass – Punkte ohne brauchbare Koordinate werden verworfen, nicht als NaN weitergegeben", () => {
  const json = { elements: [
    { type: "node", id: 1, lat: 50.85, lon: 7.33, tags: { emergency: "fire_hydrant" } },
    { type: "node", id: 2, lat: null, lon: 7.33, tags: { emergency: "fire_hydrant" } },
    { type: "node", id: 3, lat: "keine Zahl", lon: 7.33, tags: { emergency: "suction_point" } },
    { type: "node", id: 4, lat: 50.85, lon: "", tags: { emergency: "water_tank" } },
    { type: "way", id: 5, tags: { emergency: "fire_hydrant" }, center: { lat: 50.86, lon: 7.34 } },
    // Gewässerfläche mit einem unbrauchbaren Punkt: Mittelpunkt darf nicht NaN werden
    { type: "way", id: 6, tags: { natural: "water" }, geometry: [{ lat: 50.84, lon: 7.32 }, { lat: null, lon: 7.33 }, { lat: 50.845, lon: 7.325 }, { lat: 50.84, lon: 7.33 }] },
    // Gewässerfläche, bei der zu wenig brauchbare Punkte übrig bleiben
    { type: "way", id: 7, tags: { natural: "water" }, geometry: [{ lat: 50.84, lon: 7.32 }, { lat: null, lon: null }, { lat: undefined, lon: 7.33 }] },
  ] };
  const r = Osm.waterPointsOf(json);
  assert.equal(r.entnahmestellen, 2, "nur die beiden brauchbaren Entnahmestellen");
  assert.equal(r.verworfen, 4, "drei Punkte und eine Fläche verworfen");
  for (const p of r.waterPoints) {
    assert.ok(Number.isFinite(p.lat) && Number.isFinite(p.lon), `NaN-Koordinate im Ergebnis: ${JSON.stringify(p)}`);
  }
  const flaeche = r.waterPoints.find((p) => p.id === "way/6");
  assert.ok(flaeche, "Fläche mit genug brauchbaren Punkten bleibt erhalten");
  assert.ok(Math.abs(flaeche.lat - (50.84 + 50.845 + 50.84) / 3) < 1e-9, "Mittelpunkt nur aus brauchbaren Punkten");
  assert.equal(r.waterPoints.some((p) => p.id === "way/7"), false);
});

test("0.9.3 (D): Overpass – unbrauchbare Geometriepunkte verderben die Rasterung nicht", () => {
  const CL = Object.keys(P.fuelClasses);
  const g = Grid.makeGrid(50.85, 7.33, 2000, 25, CL);
  const pt = (x, y) => { const [la, lo] = g.proj.toLatLng(x, y); return { lat: la, lon: lo }; };
  const rein = [pt(-400, -400), pt(400, -400), pt(400, 400), pt(-400, 400), pt(-400, -400)];
  const kaputt = [rein[0], { lat: null, lon: null }, rein[1], { lat: "x", lon: "y" }, rein[2], rein[3], rein[0]];
  const lauf = (geom) => {
    const gg = Grid.makeGrid(50.85, 7.33, 2000, 25, CL);
    gg.fuel.fill(CL.indexOf("gruenland"));
    const res = Osm.applyOsm(gg, { elements: [{ type: "way", id: 1, tags: { landuse: "forest", leaf_type: "needleleaved" }, geometry: geom }] }, P);
    return { wald: [...gg.fuel].filter((c) => c === CL.indexOf("nadelwald")).length, stats: res.stats };
  };
  const a = lauf(rein), b = lauf(kaputt);
  assert.ok(a.wald > 100, `Testfläche muss Zellen treffen: ${a.wald}`);
  assert.equal(b.wald, a.wald, "dieselbe Fläche wie ohne die unbrauchbaren Punkte");
});

test("0.9.3 (D): js/validate.js ist im Loader eingehängt, vor js/app.js", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const js = JSON.parse(html.match(/<script type="application\/json" id="wb-manifest">([\s\S]*?)<\/script>/)[1]).js;
  assert.ok(js.includes("js/validate.js"), "js/validate.js fehlt im Loader");
  assert.ok(js.indexOf("js/validate.js") < js.indexOf("js/app.js"), "js/validate.js muss vor js/app.js geladen werden");
  const src = fs.readFileSync(path.join(ROOT, "js/validate.js"), "utf8");
  assert.ok(!/\bimport\s+.*\bfrom\b/.test(src), "klassisches Skript erwartet (kein ES-Import)");
  assert.ok(!/document\.|window\./.test(src.replace(/root\.WbValidate/g, "")), "das Modul muss DOM-frei bleiben");
  assert.match(src, /05\.12\.2026/, "Auftrag mit Datum im Kopfkommentar");
});

// ================================================================== 0.9.4 (C): Wachen und gespeicherte Liste
const wa = (o) => ({ id: "w1", name: "Wache 1", lat: 50.85, lon: 7.33, ...o });

test("0.9.4 (C): Wachen – unbekannte Felder werden verworfen und gemeldet, bekannte bleiben", () => {
  const r = V.wachen([wa({ onclick: "alert(1)", kurz: "W1", ausrueckzeit_min: "4,5", bemerkung: "Tor & Hof \"Süd\" {x}" })], P);
  assert.deepEqual(r.errors, []);
  assert.equal(r.out.length, 1);
  assert.equal(r.out[0].onclick, undefined);
  assert.equal(r.out[0].kurz, "W1");
  assert.equal(r.out[0].ausrueckzeit_min, 4.5);
  assert.equal(r.out[0].bemerkung, "Tor & Hof \"Süd\" {x}", "& \" { } bleiben erlaubt (Textregeln nicht verschärft)");
  assert.ok(r.hinweise.some((h) => /Feld\(er\) der Wachen nicht übernommen/.test(h) && /onclick/.test(h)), r.hinweise.join(" | "));
});

test("0.9.4 (C): Wachen – spitze Klammern, fehlende und doppelte id: Wache nicht übernommen (Fehler)", () => {
  const r = V.wachen([wa({ name: "<img src=x>" }), wa({ id: "" }), wa({ id: "w2" }), wa({ id: "w2", name: "doppelt" })], P);
  assert.equal(r.out.length, 1);
  assert.equal(r.out[0].id, "w2");
  assert.equal(r.out[0].name, "Wache 1");
  assert.equal(r.errors.length, 3, r.errors.join(" | "));
});

test("0.9.4 (C): Wachen – Textgrenze 300 Zeichen wird gekürzt (Hinweis, kein Fehler)", () => {
  const r = V.wachen([wa({ adresse: "a".repeat(400) })], P);
  assert.deepEqual(r.errors, []);
  assert.equal(r.out[0].adresse.length, 300);
  assert.ok(r.hinweise.some((h) => /gekürzt/.test(h)));
});

test("0.9.4 (C): Wachen – unbrauchbare Koordinate wird verworfen, Wache bleibt ohne Koordinate", () => {
  for (const [lat, lon] of [["abc", 7.33], [1234, 7.33], [50.85, -999], [[], 7.33], [false, 7.33], [{}, {}]]) {
    const r = V.wachen([wa({ lat, lon, koordinate_genau: true })], P);
    assert.equal(r.out.length, 1, `Wache bleibt erhalten (${JSON.stringify([lat, lon])})`);
    assert.equal(r.out[0].lat, undefined, `lat verworfen (${JSON.stringify([lat, lon])})`);
    assert.equal(r.out[0].lon, undefined, "auch die gültige Hälfte wird verworfen");
    assert.equal(r.out[0].koordinate_genau, false);
    assert.match(r.out[0].koordinate_status, /^Offen: Koordinate beim Import verworfen/);
    assert.equal(r.errors.length, 1);
    assert.equal(Dispatch.hasCoord(r.out[0]), false);
  }
  const ok = V.wachen([wa({ lat: "50,85", lon: "7.33" })], P);
  assert.equal(ok.out[0].lat, 50.85, "Komma als Dezimaltrennzeichen bleibt erlaubt");
});

test("0.9.4 (C): Wachen – außerhalb NRW ist nur ein Hinweis, vertauschte lat/lon werden benannt", () => {
  const r = V.wachen([wa({ lat: 48.1, lon: 11.6 }), wa({ id: "w2", lat: 7.33, lon: 50.85 })], P);
  assert.deepEqual(r.errors, []);
  assert.equal(r.out.length, 2);
  assert.ok(r.hinweise.some((h) => /außerhalb von NRW, aber in Deutschland/.test(h)));
  assert.ok(r.hinweise.some((h) => /vertauscht/.test(h)));
});

test("0.9.4 (C): Dispatch.normalize lässt eine unbrauchbare Koordinate stehen, damit die Prüfung sie melden kann", () => {
  const nd = Dispatch.normalize({ wachen: [{ id: "w1", lat: "abc", lon: [] }], fahrzeuge: [{ id: "f1", typ: "LF 10", lat: false, lon: "7,3" }] });
  assert.equal(nd.wachen[0].lat, "abc");
  assert.deepEqual(nd.wachen[0].lon, [], "[] darf nicht zu 0 werden (Golf von Guinea)");
  assert.equal(nd.fahrzeuge[0].lat, false);
  assert.equal(Dispatch.hasCoord(nd.wachen[0]), false);
  assert.equal(V.wachen(nd.wachen, P).errors.length, 1);
  assert.ok(V.vehicles(nd.fahrzeuge, P).errors.some((e) => /„lat“ ist keine Zahl/.test(e)));
});

test("0.9.4 (C): Fahrzeug, dessen Wache die Koordinate verliert, wird „ohne Koordinate“ und nicht eingeplant", () => {
  const nd = Dispatch.normalize({ wachen: [{ id: "w1", name: "W1", lat: 9999, lon: 7.3 }, { id: "w2", name: "W2", lat: 50.8, lon: 7.3 }],
    fahrzeuge: [{ id: "f1", typ: "LF 10", wache: "w1" }, { id: "f2", typ: "LF 10", wache: "w2" }] });
  const g = V.gespeichert(nd, P);
  assert.equal(g.fahrzeuge.length, 2);
  const st = Dispatch.stationMap(g.wachen);
  const e1 = Dispatch.estimate(g.fahrzeuge[0], st, 50.85, 7.33, P), e2 = Dispatch.estimate(g.fahrzeuge[1], st, 50.85, 7.33, P);
  assert.equal(e1.ok, false, "keine Anfahrt für f1");
  assert.match(e1.reason, /ohne Koordinate/);
  assert.equal(e2.ok, true);
  assert.deepEqual(V.ohneStandort(g.fahrzeuge, g.wachen).map((v) => v.id), ["f1"]);
});

test("0.9.4 (C): gespeicherte Liste – Fehler werden Hinweise, unbrauchbare Einträge fallen weg, Start blockiert nicht", () => {
  const nd = Dispatch.normalize({
    wachen: [{ id: "w1", name: "W1", lat: 50.8, lon: 7.3, fremd: 1 }, { id: "w2", name: "<b>x</b>" }],
    fahrzeuge: [
      { id: "f1", typ: "LF 10", wache: "w1", skript: "x" },
      { id: "f2", typ: "LF 10", bezeichnung: "<script>" },
      { id: "f1", typ: "TLF" },
      { id: "f3" },
      { id: "f4", typ: "MLF", lat: 1234, lon: 7.3, wache: "w1" },
    ],
  });
  const g = V.gespeichert(nd, P);
  assert.equal(g.unbrauchbar, false);
  assert.deepEqual(g.fahrzeuge.map((v) => v.id), ["f1", "f4"]);
  assert.equal(g.fahrzeuge[0].skript, undefined);
  assert.equal(g.fahrzeuge[1].lat, undefined, "kaputte Fahrzeugkoordinate verworfen");
  assert.deepEqual(g.wachen.map((s) => s.id), ["w1"]);
  assert.equal(g.wachen[0].fremd, undefined);
  assert.ok(g.hinweise.some((h) => /3 Fahrzeug\(e\) der gespeicherten Liste nicht übernommen/.test(h)), g.hinweise.join(" | "));
  assert.ok(g.hinweise.some((h) => /1 Wache\(n\)/.test(h)));
  assert.ok(g.hinweise.some((h) => /skript/.test(h)));
  // f4 fällt auf die Koordinate seiner Wache zurück, wie bei fehlender eigener Koordinate
  assert.equal(Dispatch.estimate(g.fahrzeuge[1], Dispatch.stationMap(g.wachen), 50.85, 7.33, P).ok, true);
  assert.equal(V.gespeichert(Dispatch.normalize({ fahrzeuge: [{ id: "x" }] }), P).unbrauchbar, true, "ohne brauchbares Fahrzeug: unbrauchbar");
  assert.equal(V.gespeichert(Dispatch.normalize({ fahrzeuge: [] }), P).unbrauchbar, true);
});

test("0.9.4 (C): Gegenprobe – 93 Wachen und 150 Fahrzeuge der mitgelieferten Liste kommen vollständig und still durch", () => {
  const roh = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fahrzeuge.json"), "utf8"));
  const nd = Dispatch.normalize(roh);
  assert.equal(nd.wachen.length, 93, "Erwartung des Auftrags: 93 Wachen");
  const w = V.wachen(nd.wachen, P);
  assert.deepEqual(w.errors, []);
  assert.deepEqual(w.hinweise, [], "keine Kürzung, kein verworfenes Feld, kein Standorthinweis");
  assert.equal(w.out.length, 93);
  // Feld für Feld: jeder Wert, den normalize liefert, steht unverändert im Ergebnis
  const verloren = [];
  nd.wachen.forEach((s, k) => {
    for (const [f, x] of Object.entries(s)) {
      if (x === null || x === undefined) continue;
      if (Array.isArray(x) && !x.length && w.out[k][f] === undefined) continue;
      if (JSON.stringify(w.out[k][f]) !== JSON.stringify(x)) verloren.push(`${s.id}.${f}`);
    }
  });
  assert.deepEqual(verloren, [], "Positivliste der Wachen zu eng");
  // Gespeicherte Liste = Export der mitgelieferten: keine Hinweise (auch nicht für quelle_typ)
  const g = V.gespeichert(nd, P);
  assert.equal(g.fahrzeuge.length, 150);
  assert.equal(g.wachen.length, 93);
  assert.deepEqual(g.hinweise, []);
  // Die 5 Wachen ohne Koordinate stehen schon in der Datei so (koordinate_status „Offen“)
  assert.equal(g.wachen.filter((s) => !Dispatch.hasCoord(s)).length, 5);
});
