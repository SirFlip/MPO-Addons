# Aufbau des Scripts

Nachschlagen vor einem neuen Modul und vor Änderungen an `src/core/`. Nach Änderungen am Kern hier mitpflegen.

## Build

`build.py` liest `src/manifest.json` und erzeugt eine einzige Datei (eine IIFE, gemeinsamer Scope):

1. `__VERSION`, `__RES` (Bilder aus `src/img/` als data-URIs).
2. **Kern** (`manifest.core`, immer im Scope): `core/util.js` legt das `MPO`-Objekt an, `core/readalong.js`,
   `core/select.js`, `core/store.js` und `core/settings.js` hängen `MPO.readAlong`, `MPO.selectOption`, `MPO.store`
   und `MPO.settings` daran,
   `core/fields.js` meldet alle Einstellungsfelder an.
3. `__CSS`: CSS-Dateien aus `src/css/` eingebettet (`url(...)` auf Bilder wird inline ersetzt).
4. `__LIBS`: Fremdbibliotheken aus `src/lib/` je in eine Funktion gewickelt, laufen erst, wenn eine Regel sie
   braucht; die Globals aus `manifest.libs[pfad]` werden danach per `__adopt` in den Scope übernommen.
5. `__SCRIPTS`: jedes Modul aus `src/modules/` als Funktion.
6. `__ENTRIES` + `core/dispatch.js`: Regeln aus `manifest.entries` als Regexe. Der Dispatcher läuft beim Laden und
   bei jedem URL-Wechsel (`MPO.route`), startet neu passende Module, jedes Modul höchstens einmal pro Seitenladen.

## Das MPO-Objekt

Was Module benutzen (`src/core/`):

- `MPO.log/warn/error`, `MPO.version`, `MPO.base` (Origin), `MPO.settingsUrl`.
- `MPO.el(tag, attrs, children)`: DOM bauen (`class`, `style`, `text`, `data`, `onclick` …).
- `MPO.observe(selector, cb)`: cb für jedes jetzt oder später passende Element, je Element einmal. Rückgabe beendet
  die Beobachtung. Das ist der Standardweg auf Angular-Seiten, weil das Portal den DOM laufend neu rendert.
- `MPO.waitFor(selector, {timeout})`: Promise mit Element oder `null`.
- `MPO.route(fn)`: fn(url) sofort und bei jedem URL-Wechsel (Abfrage alle 250 ms, kein Patch von `history`,
  damit es in jeder Sandbox gleich läuft). Rückgabe meldet ab.
- `MPO.api(path, {method, body, headers})`: fetch auf den Origin mit Session-Cookie, JSON rein und raus, wirft bei
  HTTP-Fehler.
- `MPO.readAlong(reader)`: Mitlesen. `reader(url, method)` läuft bei jeder Abfrage der Seite (`fetch` in MPO,
  `XMLHttpRequest` im RPT); gibt er eine Funktion zurück, bekommt die genau einmal die Antwort als JSON-Kopie oder
  `null`. Rückgabe beendet das Mitlesen.
- `MPO.selectOption(sel, choose, opts)`: PrimeNG-Auswahl (`p-select`) des Portals unsichtbar bedienen: aufklappen,
  `choose(options)` gibt den Eintrag zum Anklicken zurück (oder nichts: nur lesen, wieder zuklappen); `opts.onPick`,
  `opts.done(hit)`. Rückgabe `false`, wenn die Auswahl von Hand offen ist oder ein Lauf schon läuft. Die live
  gefundenen Eigenheiten von PrimeNG stehen im Kopf von `core/select.js`; im Test spielt `fakeSelect` aus
  `test/harness.js` die Auswahl samt diesen Eigenheiten nach.
- `MPO.store.get(key, def)/set/remove`: GM.getValue/setValue, Fallback GM_*, Fallback localStorage. Werte als JSON.
- `MPO.settings`: Felder stehen zentral in `core/fields.js` (`{key, type, def, group, label, hint, options}`), damit
  der Dialog auf jeder Seite vollständig ist. Module lesen mit `get(key)` oder `getAll()`; `set`, `open()`/`close()`.
  Der Dialog ist ein Overlay auf jeder Portal-Seite (kein eigener Seitenersatz). Öffnen über Tampermonkey-Menü,
  Abzeichen, Navbar-Link im Login-Portal, Eintrag im MPO-Profilmenü (Avatar oben rechts) oder Hash
  `#mpo-addons-settings`.

## Mitlesen braucht Vorlauf

`MPO.readAlong` sieht nur Abfragen, die nach seinem Aufruf abgeschickt werden. Das Portal fragt beim Seitenwechsel
sofort ab, `MPO.route` bemerkt den Wechsel erst bis zu 250 ms später. Ein Modul, das mitliest, bekommt darum eine
Regel für den ganzen Teil des Portals (`/mpo/*`, `/rpt/*`) und ruft `readAlong` gleich beim Start auf; seine
Oberfläche zeigt es nur auf der Zielseite. Für den Fall, dass die Seite direkt geladen wurde und das Portal
schneller war, braucht es einen Rückweg (K2: Ersatzmodus, D2: „Daten neu laden“ des Portals auslösen).

## Ein neues Modul

Datei in `src/modules/`, Regel in `manifest.entries` (Match-Pattern + Script), Einstellungen in `core/fields.js`,
Abschnitt in `FUNKTIONEN.md`, Fixture + Fall in `test/smoke.js` und nach Möglichkeit ein Verhaltenstest:
`test/behaviour/<id>-<modul>.js`, eingetragen in `PARTS` in `test/behaviour.js`. Jeder Testteil beginnt mit leerem
Speicher und bekommt `load`, `store`, `wait`, `okJson`, `pages`, `t`, `fakeSelect` aus `test/harness.js`.

Muster:

- `modules/niu-kurslink.js`: SPA-Seite mit `route` + `observe`; dazu ein Symbol je Zeile einer Portal-Tabelle, das
  einem Text folgt, den Angular in der Zeile austauscht.
- `modules/session.js`: API-Aufruf mit Drosselung.
- `modules/mpo-menu.js`: in ein Angular-Menü einhängen.
- `modules/landing.js`: serverseitige Seite, einmaliges Einfügen.
- `modules/kurs-suche.js`: Antwort einer Portal-Abfrage mitlesen statt selbst abfragen.
- `modules/kurs-zeilen.js`: PrimeNG-Auswahl über `MPO.selectOption` bedienen, mit festgehaltener Scroll-Position.
- `modules/events-heute.js`: Knopf neben einem Bedienelement des Portals, Zustand nach Uhrzeit, Mitlesen mit Rückweg
  über `MPO.selectOption`.
- `modules/dienste-statistik.js`: Zeilen des Portals per Klasse ausblenden, Beobachter je Tabelle.
- `modules/dienste-scroll.js`: nur ein Attribut am `html`, die Wirkung steht in `css/base.css`.
- `modules/dienste-kollegen.js`: eigener Bereich neben denen des Portals, Mitlesen im RPT, gedrosselte eigene Abfragen.
