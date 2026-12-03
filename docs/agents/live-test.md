# Live-Test am Portal

Der Build wird als Seitenscript in einen Portal-Tab des eingeloggten Chrome geladen (Claude in Chrome, Tab-Gruppe von
Claude). jsdom prüft nur gegen Fixtures; ob Selektoren, Render-Verhalten und Portal-Antworten stimmen, zeigt erst das
Portal. Fertig ist der Live-Test, wenn für jede betroffene Seite und Ansicht entweder das Verhalten gesehen wurde oder
mit Grund als ungeprüft in `FUNKTIONEN.md` steht, und wenn aufgeräumt ist.

## Vorbereiten

1. Bauen (`python3 build.py`) und den Live-Test-Server starten, im Hintergrund: `python test/live/serve.py`
   (liefert das Repo-Wurzelverzeichnis auf `http://127.0.0.1:8765` aus und nimmt Dateien aus dem Tab an, siehe
   „Code des Portals lesen“).
2. Braucht die Seite eine Auswahl einer Person (MA-Dienste im RPT: Mitarbeiter*in), wählt der Agent die angemeldete
   Person selbst mit `await __mpoLive.pickSelf()`: Der Nutzer hat sich als Testperson freigegeben. Andere Personen
   ruft der Agent von sich aus nicht auf; braucht ein Test jemand anderen, trifft der Nutzer die Auswahl im Tab.
   Erscheint dabei kurz eine namensgleiche Person, ist das kein Problem, solange nichts davon in Dauerhaftes gelangt
   (Repo, Issues, Notizen, Memory).
3. Im Portal-Tab die Helfer laden und die Kopie entschärfen (setzt `mpo-addons:session_extend` und
   `mpo-addons:core_badge` im `localStorage` auf `false`). Die eingefügte Kopie hat keinen GM-Speicher und nimmt
   `localStorage`; ohne die zwei Schlüssel prüft und ändert sie die Sitzung (A1) ein zweites Mal neben dem
   installierten Script und setzt ein zweites Abzeichen.

   ```js
   await new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'http://127.0.0.1:8765/test/live/helpers.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
   await __mpoLive.start();
   ```

   `start()` ist `prepare()` und `inject()` in einem (siehe „Einfügen“). Nach jedem Neuladen des Tabs beide Zeilen
   in einem Aufruf wiederholen.

## Einfügen

- `await __mpoLive.inject()` hängt `dist/mpo-addons.user.js` an `document.head`. Das Portal blockiert das nicht
  (kein CSP-Block).
- Module, die Portal-Abfragen mitlesen (K2, D2, E1), müssen vor diesen Abfragen laufen: über `/mpo/` (für das RPT
  über `/rpt/`) einsteigen, dort einfügen und per Menüklick zur Zielseite gehen. Hat die Zielseite keinen
  Menüeintrag (Event-Seite), führt `await __mpoLive.go('/rpt/planning/event/detail/…')` ohne Neuladen hin. Die
  Seite direkt laden und dann einfügen prüft dagegen den Rückweg ohne mitgelesene Antwort. Module, die nur das DOM beobachten (D1),
  können auch in die schon geladene Zielseite eingefügt werden.
- Die Kopie und die Helfer leben bis zum nächsten Neuladen des Tabs. Navigation innerhalb der SPA überstehen sie;
  der Wechsel zwischen `/mpo/` und `/rpt/` ist ein Neuladen.
- Das installierte Script läuft daneben weiter, mit eigenem GM-Speicher. Was beide Kopien einfügen, kann doppelt
  erscheinen; stört das die Prüfung, schaltet der Nutzer das installierte Script für den Test in Tampermonkey ab.

## Prüfen

- Nur lesen. Filter setzen und leeren, Bereiche auf- und zuklappen, Zeitraum ändern und Navigation sind in Ordnung,
  weil sie im Browser wirken oder nur lesen. Alles, was speichert oder absendet, und alles auf `id.wrk.at` bleibt
  dem Nutzer.
- Aus der Seite nur Struktur auslesen: Tags, Klassen, Überschriften, Zeilenzahlen. Namen, Dienstnummern, Kursnummern
  und Werte echter Personen bleiben im Tab: nicht in Fixtures, Kommentare, Commits, Issues oder Berichte. Die Helfer
  geben nur Struktur zurück:

  | Aufruf | liefert |
  | --- | --- |
  | `__mpoLive.range()` | Zeitraum und Text der Blätterleiste |
  | `__mpoLive.rows(me)` | je Zeile der Dienstliste: Aufklappknopf (o, X gesperrt, N keiner), Einheit (u, -), mit `me` aus `/rpt/api/me` das Recht am Dienstplan (d, l) |
  | `__mpoLive.panels()` | Titel der Portal-Bereiche, Zahl und Platz des eigenen |
  | `__mpoLive.ko()` | Zustand des Bereichs „Kolleg*innen“, je Zeile nur Farbe und Zahlen |
  | `__mpoLive.koCheck()` | Tabelle von „Kolleg*innen“: Sortierung, „Weitere“ offen/zu, je Zeile Farbe, Dienste, Stunden, Anzahlen der Einheiten und ob sie „Dienste“ ergeben (`=`, sonst `!`) |
  | `__mpoLive.koChart()` | Kreis bzw. Balken von „Kolleg*innen“: Ansicht und Umschalter, Lage und Größe von Tabelle und Ring, Stücke mit Farbnummern, Abweichung der Winkel von den Tabellenwerten, Mitte, Deckkraft und Hervortreten je Stück, Balkenbreiten, Hervorgehobenes |
  | `__mpoLive.koPoint(platz)` | Fensterkoordinaten der Mitte eines Kreisstücks (`'1'` … `'6'`, `'rest'`), für eine echte Mausbewegung |
  | `__mpoLive.requests(/muster/, seit)` | Abfragen der Seite: Anzahl, verschiedene, höchste Gleichzeitigkeit (über Resource Timing; `prepare()` hebt den Puffer von 250 Einträgen an, nach einem Neuladen also wieder `prepare()`) |
  | `__mpoLive.start()` | `prepare()` und `inject()` in einem |
  | `__mpoLive.go(pfad)` | Navigation innerhalb der App ohne Neuladen (Angular folgt `popstate`), liefert den Pfad |
  | `__mpoLive.timeline(fn, ms, n)` | löst `fn` aus und hält n-mal fest, ob eine Auswahl unsichtbar bedient wird (`B`) und eine Liste im DOM ist (`O`); „sichtbar“ zählt `O` ohne `B` |
  | `__mpoLive.look(sel, vergleich)` | Ersatz fürs Bildschirmfoto: was unter der Maus getroffen wird, ob dort ein Tooltip hängt, Höhe, Farbe, Deckkraft, neben einem Vergleichselement |
  | `__mpoLive.blur()` | macht Namen und Tabellen für ein Bildschirmfoto unkenntlich |
  | `__mpoLive.shape(sel, tiefe)` | Gerüst eines Elements: Tags, eigene Klassen, Texte maskiert mit Länge, `_` für Leerzeichen am Rand |
  | `__mpoLive.pickSelf()` | wählt in MA-Dienste die angemeldete Person, geprüft an der `employeeId` der Abfrage |
  | `__mpoLive.filter(feld, [i])` | Filter des Portals bedienen: Liste öffnen, Optionen `i` umschalten; liefert Blätterleiste und Zustand von „Kolleg*innen“ |
  | `__mpoLive.sweep([felder])` | jeden Wert jedes Feldes einzeln wählen und wieder abwählen, Hinweise zählen (lange Laufzeit, siehe Stolpersteine) |
  | `__mpoLive.bundles(/muster/)`, `save(name, text)` | JS-Dateien des Portals bzw. großen Text nach `test/live/portal-src/` |

- Vor dem Bau eines Fixtures die Vorlage mit `shape()` am echten DOM ansehen und Beschriftungen, Optionstexte und
  Leerzeichen übernehmen, statt sie aus der Spec abzuleiten (in #4 hießen die Optionen von „Pflicht/Optional“ „P“
  und „O“, und ein Event-Name endete auf ein Leerzeichen; beides fiel erst live auf).

- Fragt ein Modul selbst Daten ab, vor dem Auslösen prüfen, dass der Zeitraum keine Zeile enthält, die das Portal
  sperrt und die das Modul (noch) nicht auslässt: `rows(me)` darf dann kein `X` neben `u` zeigen.
- Bildschirmfotos nur mit `blur()`, und lieber ein Ausschnitt (`zoom`) als die ganze Seite.
- Ansichten des Portals, die von der Fensterbreite abhängen (Meine Dienste schaltet bei `window.innerWidth <= 990`
  um), in einem wirklich schmalen Fenster prüfen. Lässt sich das Fenster nicht verkleinern: `innerWidth` in der
  Seite überschreiben und danach per Menüklick weg- und zurücknavigieren (die Ansicht wird nur beim Aufbau gewählt).
  Das ist eine Näherung und wird als solche vermerkt. `resize_window` blieb in #7 wirkungslos (Fenster weiter 1920
  breit). Für das eigene Layout (etwa ob der Ring unter die Tabelle rutscht) genügt es, den eigenen Rahmen schmal zu
  setzen, z. B. `document.querySelector('.mpo-addons-ko-wrap').style.width = '360px'`, und danach zurückzusetzen;
  CSS-Regeln mit `@media` greifen dabei nicht.
- Die dunkle Darstellung schaltet der Nutzer in den Einstellungen des Portals ein (Zahnrad oben rechts, in MPO und im
  RPT); sie wird gespeichert, darum fragt der Agent ihn danach, statt sie selbst umzuschalten. Nur die Klasse
  `app-dark` am `html` zu setzen ist keine Näherung: Dabei werden Variablen des Portals ungültig (gesehen in #7).
- Echte Mausbewegungen (`computer` mit `hover`): Koordinaten sind CSS-Pixel des Fensters, wie
  `getBoundingClientRect` sie liefert (in #7 bei Gerätepixelverhältnis 1 genau getroffen); `koPoint()` rechnet sie
  für Kreisstücke aus.

## Code des Portals lesen

Wie das Portal filtert, zählt oder sperrt, steht in seinem JS-Code; der Nutzer hat das Lesen freigegeben. Der Code
gehört nicht uns: Er bleibt in `test/live/portal-src/` (in `.gitignore`) und kommt nie ins Repo, auch nicht in
Auszügen in Fixtures, Kommentaren oder Issues; dort steht nur, was er tut.

1. Im Tab: `await __mpoLive.bundles(/normUnitsOfEvent/)` (Muster: ein Feldname oder Text der Seite). MPO steckt in
   `main-….js`, das RPT in einem `chunk-….js`.
2. Lokal suchen, etwa mit `grep -ob` nach dem Selektor der Komponente (`selectors:[[`) oder einem Text der Seite, und
   den Abschnitt drumherum lesen. Methoden wie `fetch()`, `onFilter…()`, die Vorlage (`p-multiselect`,
   `currentPageReportTemplate`) und die `consts`-Liste (Attribute wie `field`, `matchMode`, `optionValue`) sagen,
   was die Seite tut.
3. Was daraus folgt, live nachzählen.

## Stolpersteine

- **Tab zeichnet nicht.** Bildschirmfotos brechen nach 30 s ab („renderer may be frozen“, in #6 und #7), der Tab
  läuft aber. Dann laufen auch CSS-Übergänge nicht: `getComputedStyle` liefert ihren Startwert, Hervorhebungen sehen
  aus, als fehlten sie. Werte mit `transition: none` am Element messen (`koChart()` tut das). Für ein Bild den
  Nutzer bitten, das Chrome-Fenster mit Claudes Tab nach vorn zu holen; geht es dann noch nicht, beurteilt der Nutzer
  das Aussehen selbst im Tab. Was ohne Bild geht: `look()` (Treffer unter der Maus, Tooltip, Maße und Farben im
  Vergleich zum Vorbild daneben).
- **Kurz sichtbar oder nicht.** Bedient ein Modul eine Auswahl des Portals, kann die Liste nach dem Klick noch über
  1 s im DOM bleiben (Portal lädt nach). Der Endzustand zeigt das nicht: mit `timeline()` den Verlauf messen,
  „sichtbar 0“ ist das Ziel.
- **Ausgaben des Browser-Werkzeugs.** Zeichenketten mit `=`, `?`/`&` oder langen Zufallsfolgen werden geschwärzt
  („BLOCKED“), Ausgaben über etwa 1000 Zeichen abgeschnitten. Kurz ausgeben, Trennzeichen `:` und `|`, große
  Ergebnisse in `window.__x` ablegen und stückweise lesen. Die Abfrage läuft trotzdem: nicht blind wiederholen.
- **Variablennamen in der Konsole.** `top`, `closed`, `name`, `status` sind Eigenschaften von `window`; als
  Variablen im Seitenkontext liefern sie Unsinn.
- **Auswahl der Mitarbeiter*in in MA-Dienste.** `pickSelf()` nutzen. Eine per `value` gesetzte Eingabe findet
  nichts, `document.execCommand('insertText', …)` ins fokussierte Feld schon.
- **Festgehaltene Elemente veralten.** MA-Dienste baut beim Neuladen der Dienste den Filterbereich neu auf. Ein in
  `window` gemerktes Element zeigt danach auf den alten Bereich und sieht aus wie ein Fehler des Moduls. Elemente bei
  jedem Aufruf neu suchen (die Helfer tun das).
- **Eigene Abfragen zählen.** Für genaue Zahlen (welche Einheit, doppelt oder nicht) `window.fetch` nach dem
  Einfügen umhüllen und die Adressen in einem Array im Tab sammeln; ausgeben nur Zahlen. Die IDs nicht für die
  Ausgabe maskieren und dann vergleichen (in #5 wurden so alle gleich). `pickSelf()` fragt `rpt/api/me` selbst per
  `fetch` ab, das liest ein schon eingefügtes Script mit: Wer prüfen will, dass das Modul die Rechte selbst abfragt,
  fügt das Script erst nach `pickSelf()` ein.
- **Lange Läufe.** Das Browser-Werkzeug bricht nach 45 s ab, der Lauf in der Seite geht weiter. Lange Läufe mit
  `.then(function (x) { window.__x = x; })` starten und `__x` später lesen.
- **Datumsfelder.** Klick ins Feld, Strg+A, Datum tippen, Tab. Erst „von“, dann „bis“, wenn der Zeitraum nach
  vorne wandert. Mit Dreifachklick und Enter bleibt im RPT das zweite Feld stehen.
- **Vorgaben des Portals.** Beide Seiten beginnen mit dem Zeitraum ab heute; vergangene Dienste brauchen einen
  eigenen Zeitraum. MA-Dienste leert die Filter bei jedem Neuladen der Dienste (Zeitraum, Person, „Daten neu laden“),
  Meine Dienste behält sie beim Zeitraumwechsel.

## Aufräumen

1. `__mpoLive.cleanup()` entfernt alle Schlüssel `mpo-addons:*` aus dem `localStorage` und zählt nach: „übrig 0“.
2. Den lokalen Server stoppen, selbst geöffnete Tabs schließen. Den Tab des Nutzers nicht schließen; ihm sagen, dass
   die Kopie bis zum Neuladen aktiv bleibt.
3. In `FUNKTIONEN.md` unter „Zustand“ der Funktion festhalten: Datum, Seite, Ansicht und was gesehen wurde (D2: das
   Protokoll in `docs/live-tests/d2.md`, in `FUNKTIONEN.md` nur Datum und Verweis). Nur
   Beobachtetes eintragen; was offen bleibt, unter „Offen“.
