// Verhaltenstests: Kern und Module, je Funktion eine Datei in behaviour/. Aufruf:
//   node behaviour.js            alle Testteile
//   node behaviour.js d2 k2      nur die Teile, deren Dateiname eines der Wörter enthält
const h = require('./harness.js');

const PARTS = ['kern', 'a1-sitzung', 'a3-mpo-menu', 'k1-niu-kurslink', 'k2-kurs-suche', 'k3-kurs-zeilen', 'k4-niu-kursliste', 'd1-dienste-statistik', 'd2-dienste-kollegen', 'd3-dienste-scroll', 'e1-events-heute'];
const wanted = process.argv.slice(2).map((a) => a.toLowerCase());
const parts = PARTS.filter((p) => !wanted.length || wanted.some((a) => p.indexOf(a) >= 0));

// Wirft eine Prüfung oder bleibt der Ablauf hängen, endet der Lauf rot und nennt die letzte Prüfung, statt zu warten.
const abort = (why) => { console.log('FAIL ' + why + ' nach „' + h.state.last + '“'); process.exit(1); };
setTimeout(() => abort('Zeitüberschreitung (120 s)'), 120000).unref();

(async () => {
  if (!parts.length) abort('Kein Testteil passt zu „' + wanted.join(' ') + '“ (vorhanden: ' + PARTS.join(', ') + ')');
  for (const part of parts) {
    h.reset();
    await require('./behaviour/' + part + '.js')(h);
  }
  h.reset();
  if (!h.state.count) abort('Keine Prüfung gelaufen');
  process.exit(h.state.ok ? 0 : 1);
})().catch((err) => abort('Abbruch: ' + ((err && err.stack) || err)));
