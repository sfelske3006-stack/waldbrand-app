/*
 * Loader: Version, Pfadhilfe (Cache-Busting) und das Einhängen aller Stylesheets und Module.
 *
 * Diese Datei lag bis 0.9.2 als INLINE-Skript in index.html (drei Blöcke: Dateiliste im <head>,
 * Versionsnummer in der Kopfzeile, Modulliste am Ende von <body>). Mit der Content-Security-Policy
 * (0.9.3, Punkt C) wäre dafür `script-src 'unsafe-inline'` nötig gewesen – und damit genau die
 * Lücke offen geblieben, gegen die eine CSP in dieser App überhaupt hilft: eingeschmuggelte
 * Ereignis-Attribute (<img onerror=…>) in Fremddaten (Fahrzeugimport, OSM-Namen, Suchtreffer).
 * Deshalb steht der Loader jetzt in einer eigenen Datei und index.html enthält KEIN Skript mehr.
 *
 * Woher die Version kommt: aus dem eigenen `src`-Attribut (`loader.js?v=<Version>`). Damit steht
 * sie in index.html genau einmal maschinenlesbar, der Loader selbst wird mitversioniert (sonst
 * würde eine veraltete, zwischengespeicherte Dateiliste neue Module übersehen), und der E2E-Test
 * „Cache-Busting: eigene Skripte … mit ?v=Version“ gilt auch für diese Datei.
 *
 * Woher die Dateiliste kommt: aus dem JSON-Datenblock `#wb-manifest` in index.html. Ein
 * <script type="application/json"> ist ein Datenblock und wird nicht ausgeführt; die CSP
 * betrifft ihn nicht. Alle Pfade bleiben RELATIV (die App läuft unter einem Unterpfad,
 * z. B. GitHub Pages /waldbrand-app/).
 *
 * Warum `defer` an den Modul-Skripten: Der Loader steht im <head>. Ohne `defer` liefen die
 * Module vor dem Aufbau von <body> – js/app.js greift aber direkt auf die Karte und die
 * Bedienelemente zu. Mit `defer` laufen sie nach dem Parsen in Dokumentreihenfolge, also
 * dasselbe Verhalten wie vorher am Ende von <body>, nur mit vollständig geparster Seite.
 */
(function () {
  "use strict";
  var el = document.currentScript;
  if (!el) { var all = document.getElementsByTagName("script"); el = all[all.length - 1]; }
  var m = /[?&]v=([^&]*)/.exec(el.getAttribute("src") || "");
  window.WB_VERSION = m ? decodeURIComponent(m[1]) : "";
  window.WB_ASSET = function (p) { return p + (p.indexOf("?") < 0 ? "?" : "&") + "v=" + encodeURIComponent(window.WB_VERSION); };
  var man = JSON.parse(document.getElementById("wb-manifest").textContent);
  window.WB_CSS = man.css;
  window.WB_JS = man.js;
  for (var i = 0; i < window.WB_CSS.length; i++) document.write('<link rel="stylesheet" href="' + window.WB_ASSET(window.WB_CSS[i]) + '">');
  for (var k = 0; k < window.WB_JS.length; k++) document.write('<script src="' + window.WB_ASSET(window.WB_JS[k]) + '" defer><\/script>');
})();
