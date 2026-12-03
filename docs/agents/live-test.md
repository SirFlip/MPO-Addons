# Live-Test am Portal

Der Build wird als Seitenscript in einen Portal-Tab des eingeloggten Chrome geladen (Claude in Chrome, Tab-Gruppe von
Claude). jsdom prüft nur gegen Fixtures; ob Selektoren, Render-Verhalten und Portal-Antworten stimmen, zeigt erst das
Portal. Fertig ist der Live-Test, wenn für jede betroffene Seite und Ansicht entweder das Verhalten gesehen wurde oder
mit Grund als ungeprüft in `FUNKTIONEN.md` steht, und wenn aufgeräumt ist.

## Vorbereiten

1. Bauen (`python3 build.py`) und `dist/` ausliefern, im Hintergrund:
   `cd dist && python -m http.server 8765 --bind 127.0.0.1`
2. Braucht die Seite eine Auswahl einer Person (MA-Dienste im RPT: Mitarbeiter*in), wählt der Agent die angemeldete
   Person selbst: Der Nutzer hat sich als Testperson freigegeben (Name aus `GET /rpt/api/me`). Andere Personen ruft
   der Agent von sich aus nicht auf; braucht ein Test jemand anderen, trifft der Nutzer die Auswahl im Tab.
3. Im Portal-Tab im `localStorage` setzen: `mpo-addons:session_extend` und `mpo-addons:core_badge`, beide auf
   `false`. Die eingefügte Kopie hat keinen GM-Speicher und nimmt `localStorage`; ohne die zwei Schlüssel prüft und
   ändert sie die Sitzung (A1) ein zweites Mal neben dem installierten Script und setzt ein zweites Abzeichen.

## Einfügen

- Ein `<script src="http://127.0.0.1:8765/mpo-addons.user.js">` an `document.head` hängen. Das Portal blockiert das
  nicht (kein CSP-Block).
- Module, die Portal-Abfragen mitlesen (K2), müssen vor diesen Abfragen laufen: über `/mpo/` einsteigen, dort
  einfügen und per Menüklick zur Zielseite gehen. Module, die nur das DOM beobachten (D1), können auch in die schon
  geladene Zielseite eingefügt werden.
- Die Kopie lebt bis zum nächsten Neuladen des Tabs. Navigation innerhalb der SPA übersteht sie.
- Das installierte Script läuft daneben weiter, mit eigenem GM-Speicher. Was beide Kopien einfügen, kann doppelt
  erscheinen; stört das die Prüfung, schaltet der Nutzer das installierte Script für den Test in Tampermonkey ab.

## Prüfen

- Nur lesen. Filter setzen und leeren, Bereiche auf- und zuklappen und Navigation sind in Ordnung, weil sie im
  Browser wirken. Alles, was speichert oder absendet, und alles auf `id.wrk.at` bleibt dem Nutzer.
- Aus der Seite nur Struktur auslesen: Tags, Klassen, Überschriften, Zeilenzahlen. Namen, Dienstnummern, Kursnummern
  und Werte echter Personen bleiben im Tab: nicht in Fixtures, Kommentare, Commits, Issues oder Berichte.
- Ansichten des Portals, die von der Fensterbreite abhängen (Meine Dienste schaltet bei `window.innerWidth <= 990`
  um), in einem wirklich schmalen Fenster prüfen. Ein in der Seite überschriebenes `innerWidth` ist eine Näherung
  und wird als solche vermerkt.

## Aufräumen

1. Im Portal-Tab alle Schlüssel `mpo-addons:*` aus dem `localStorage` entfernen und prüfen, dass keiner übrig ist.
2. Den lokalen Server stoppen, selbst geöffnete Tabs schließen. Den Tab des Nutzers nicht schließen; ihm sagen, dass
   die Kopie bis zum Neuladen aktiv bleibt.
3. In `FUNKTIONEN.md` unter „Zustand“ der Funktion festhalten: Datum, Seite, Ansicht und was gesehen wurde. Nur
   Beobachtetes eintragen; was offen bleibt, unter „Offen“.
