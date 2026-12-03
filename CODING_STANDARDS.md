# Coding-Standards

Gelesen im Review. Maschinell geprüft wird, was unter „Geprüft“ steht; alles andere ist Ermessen des Reviews.

## Geprüft (`cd test && npm run lint`, auch in der CI)

- `src/` ist ES5 (var, function): Userscripts laufen auf iOS ohne Transpiler, der Test-Build per `eval` in jsdom.
- Kein HTML aus Zeichenketten (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`). DOM mit `MPO.el`
  bauen, Text aus dem Portal nur über `textContent`.

## Ermessen

- **Präfix.** Eigene IDs, Klassen, `data-`Attribute und gespeicherte Schlüssel beginnen mit `mpo-addons-` bzw.
  `mpo-`. Klassen des Portals (PrimeNG `p-…`, Tailwind) dürfen dazukommen, wenn ein Element aussehen soll wie sein
  Vorbild; Selektoren des Scripts hängen dann an der eigenen Klasse.
- **Glossar.** `GLOSSARY.md` gilt streng für alles, was Menschen lesen: sichtbare Texte im Portal, Doku,
  `FUNKTIONEN.md`, Issues, Kommentare und Testnamen. Ein Wort unter _Avoid_ ist dort ein Befund. Namen im Code
  (Variablen, Funktionen, Klassen, gespeicherte Schlüssel) dürfen englische Fachwörter tragen, am besten nah an den
  Feldnamen des Portals (`shift` neben `shiftAssignment`); bestehende Namen werden nicht rückwirkend umbenannt.
- **Nur lesen.** Ein Modul schreibt nicht ins Portal, außer seine Funktion in `FUNKTIONEN.md` sagt es ausdrücklich.
  Einen Knopf des Portals drücken zählt als Bedienung, braucht aber einen Satz zur Nebenwirkung in `FUNKTIONEN.md`.
- **Abfragen.** Was das Portal selbst abruft, wird mitgelesen (`MPO.readAlong`), nicht doppelt abgefragt. Eigene
  Abfragen starten durch eine Handlung der Benutzer*in oder gedrosselt, und nie für Daten, die das Portal an dieser
  Stelle nicht zeigt.
- **Personendaten.** Daten über Personen bleiben im Arbeitsspeicher der Seite; in den Speicher des
  Userscript-Managers kommen nur Einstellungen und Zeitstempel. Fixtures, Kommentare und Doku enthalten nur
  Erfundenes („Test Tina“, `t.test`, Kursnummern 2639000x).
- **Neurendern.** Was ein Modul in eine Angular-Seite einfügt, übersteht deren erneutes Rendern und die Navigation
  ohne Neuladen, und ist danach genau einmal vorhanden. Dazu gehört ein Verhaltenstest.
- **Zustand statt Reste.** Zeigt ein Modul abgeleitete Zahlen, verschwinden sie, sobald ihre Grundlage nicht mehr
  gilt (neue Abfrage des Portals, gescheiterte Abfrage). Lieber ein Hinweis als Zahlen, die vollständig aussehen.
- **Kommentare.** Der Kopf eines Moduls sagt, was es tut, woher die Daten kommen und was am Live-System gesehen
  wurde (mit Datum). Im Code steht das Warum, nicht das Was.
- **Doku.** Jede Änderung an einer Funktion zieht `FUNKTIONEN.md` nach, jede am Kern `docs/architecture.md`.
