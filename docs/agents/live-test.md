# Live-Test am Portal

Der Build wird als Seitenscript in einen Portal-Tab des eingeloggten Chrome geladen (Claude in Chrome, Tab-Gruppe von
Claude). jsdom prüft nur gegen Fixtures; ob Selektoren, Render-Verhalten und Portal-Antworten stimmen, zeigt erst das
Portal. Fertig ist der Live-Test, wenn für jede betroffene Seite und Ansicht entweder das Verhalten gesehen wurde oder
mit Grund als ungeprüft in `FUNKTIONEN.md` steht, und wenn aufgeräumt ist.

## Vorbereiten

1. Bauen (`python3 build.py`) und das Repo-Wurzelverzeichnis ausliefern, im Hintergrund:
   `python -m http.server 8765 --bind 127.0.0.1`
2. Braucht die Seite eine Auswahl einer Person (MA-Dienste im RPT: Mitarbeiter*in), wählt der Agent die angemeldete
   Person selbst: Der Nutzer hat sich als Testperson freigegeben (Name aus `GET /rpt/api/me`). Andere Personen ruft
   der Agent von sich aus nicht auf; braucht ein Test jemand anderen, trifft der Nutzer die Auswahl im Tab.
3. Im Portal-Tab die Helfer laden und die Kopie entschärfen (setzt `mpo-addons:session_extend` und
   `mpo-addons:core_badge` im `localStorage` auf `false`). Die eingefügte Kopie hat keinen GM-Speicher und nimmt
   `localStorage`; ohne die zwei Schlüssel prüft und ändert sie die Sitzung (A1) ein zweites Mal neben dem
   installierten Script und setzt ein zweites Abzeichen.

   ```js
   await new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'http://127.0.0.1:8765/test/live/helpers.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
   __mpoLive.prepare();
   ```

## Einfügen

- `await __mpoLive.inject()` hängt `dist/mpo-addons.user.js` an `document.head`. Das Portal blockiert das nicht
  (kein CSP-Block).
- Module, die Portal-Abfragen mitlesen (K2, D2), müssen vor diesen Abfragen laufen: über `/mpo/` (für das RPT über
  `/rpt/`) einsteigen, dort einfügen und per Menüklick zur Zielseite gehen. Module, die nur das DOM beobachten (D1),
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
  | `__mpoLive.ko()` | Zustand des Bereichs „Kolleg*innen“, Namen und DNr. maskiert |
  | `__mpoLive.requests(/muster/, seit)` | Abfragen der Seite: Anzahl, verschiedene, höchste Gleichzeitigkeit |
  | `__mpoLive.blur()` | macht Namen und Tabellen für ein Bildschirmfoto unkenntlich |

- Fragt ein Modul selbst Daten ab, vor dem Auslösen prüfen, dass der Zeitraum keine Zeile enthält, die das Portal
  sperrt und die das Modul (noch) nicht auslässt: `rows(me)` darf dann kein `X` neben `u` zeigen.
- Bildschirmfotos nur mit `blur()`, und lieber ein Ausschnitt (`zoom`) als die ganze Seite.
- Ansichten des Portals, die von der Fensterbreite abhängen (Meine Dienste schaltet bei `window.innerWidth <= 990`
  um), in einem wirklich schmalen Fenster prüfen. Lässt sich das Fenster nicht verkleinern: `innerWidth` in der
  Seite überschreiben und danach per Menüklick weg- und zurücknavigieren (die Ansicht wird nur beim Aufbau gewählt).
  Das ist eine Näherung und wird als solche vermerkt.

## Stolpersteine

- **Ausgaben des Browser-Werkzeugs.** Zeichenketten mit `=`, `?`/`&` oder langen Zufallsfolgen werden geschwärzt
  („BLOCKED“), Ausgaben über etwa 1000 Zeichen abgeschnitten. Kurz ausgeben, Trennzeichen `:` und `|`, große
  Ergebnisse in `window.__x` ablegen und stückweise lesen. Die Abfrage läuft trotzdem: nicht blind wiederholen.
- **Variablennamen in der Konsole.** `top`, `closed`, `name`, `status` sind Eigenschaften von `window`; als
  Variablen im Seitenkontext liefern sie Unsinn.
- **Auswahl der Mitarbeiter*in in MA-Dienste.** Eine per Script gesetzte Eingabe findet nichts. Ins Feld klicken,
  den Nachnamen echt tippen, im selben Durchgang die Lage des Eintrags lesen und klicken. Klick-Koordinaten:
  Seitenpixel mal Breite des Bildschirmfoto-Rahmens durch `innerWidth`, für x und y derselbe Faktor. Danach prüfen,
  dass die Abfrage `shift/employee/{id}` die `employeeId` aus `/rpt/api/me` trägt.
- **Datumsfelder.** Klick ins Feld, Strg+A, Datum tippen, Tab. Erst „von“, dann „bis“, wenn der Zeitraum nach
  vorne wandert. Mit Dreifachklick und Enter bleibt im RPT das zweite Feld stehen.
- **Vorgaben des Portals.** Beide Seiten beginnen mit dem Zeitraum ab heute; vergangene Dienste brauchen einen
  eigenen Zeitraum. Nach „Daten neu laden“ sind die Filter leer.

## Aufräumen

1. `__mpoLive.cleanup()` entfernt alle Schlüssel `mpo-addons:*` aus dem `localStorage` und zählt nach: „übrig 0“.
2. Den lokalen Server stoppen, selbst geöffnete Tabs schließen. Den Tab des Nutzers nicht schließen; ihm sagen, dass
   die Kopie bis zum Neuladen aktiv bleibt.
3. In `FUNKTIONEN.md` unter „Zustand“ der Funktion festhalten: Datum, Seite, Ansicht und was gesehen wurde. Nur
   Beobachtetes eintragen; was offen bleibt, unter „Offen“.
