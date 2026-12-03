# MPO-Addons – Funktionsinventar

Stand: Version 0.2.1 (2026-12-03). IDs: **A** = allgemein (alle Portal-Seiten oder Login-Portal),
**K** = Kurse (MPO Ausbildung), weitere Buchstaben nach Bedarf (**D** Dienste, **R** RPT …).

## 1. Überblick nach Seite

| Seite | URL | Funktionen |
|---|---|---|
| alle Portal-Seiten | `https://portal.wrk.at/*` | A0 Abzeichen + Einstellungen, A1 Sitzung |
| Login-Portal | `/login/` | A2 Navbar-Link zu den Einstellungen |
| MPO, alle Seiten | `/mpo/*` | A3 Menüeintrag „MPO-Addons“ im Profilmenü; D2 liest hier schon mit (kein Bereich) |
| RPT, alle Seiten | `/rpt/*` | D2 liest hier schon mit (kein Bereich) |
| MPO Kursdetails | `/mpo/training/coursedetails?id=…` | K1 Button „Im NIU öffnen“ |
| MPO Kurse suchen, Meine Kurse | `/mpo/training/courses`, `/mpo/training/mycourses` | K2 Live-Suche in der Kursliste, K3 Zeilen pro Seite |
| RPT MA-Dienste, MPO Meine Dienste | `/rpt/workingtime/employeeshifts`, `/mpo/rpt/mpoemployeeshifts` | D1 Statistik: Personalpositionen ohne Dienste ausblenden, D2 Bereich „Kolleg*innen“ |

## 2. Funktionen im Detail

### A0 Abzeichen und Einstellungen – `modules/badge.js`, `core/settings.js`, `core/fields.js`

- Kleines Abzeichen „MPO+ <Version>“ unten rechts auf jeder Portal-Seite, Klick öffnet den Einstellungsdialog.
- Dialog als Overlay, Felder sind zentral in `core/fields.js` definiert (damit der Dialog auf jeder Seite
  vollständig ist, auch wo ein Modul nicht läuft), gruppiert nach `group`.
- Zusätzlich erreichbar über das Tampermonkey-Menü und `https://portal.wrk.at/login/#mpo-addons-settings`.
- Einstellung `core_badge` (Checkbox, Standard an): Abzeichen anzeigen.
- Zustand: fertig, getestet (smoke, behaviour).

### A1 Sitzungsdauer anheben – `modules/session.js`

- Beim Laden einer Portal-Seite (höchstens alle 5 Minuten, Zeitstempel `session_last_check` im Speicher):
  `GET /login/api/session` liefert `{ id, creationTime, maxInactiveInterval }` (Sekunden).
  Ist `maxInactiveInterval` kleiner als der Zielwert: `PATCH /login/api/session` mit `{ "maxInactiveInterval": <Ziel> }`.
- Schlägt die Prüfung fehl (HTTP-Fehler, unerwartete Antwort), wird der Zeitstempel zurückgenommen: die nächste
  Portal-Seite prüft wieder, nicht erst nach 5 Minuten.
- Nur anheben, nie senken. Auf der Login-Portal-Seite wird die Auswahl `#maxInactiveInterval` nachgezogen.
- Werte, die das Portal selbst anbietet: 1800, 3600, 21600, 43200 Sekunden.
- Einstellungen: `session_extend` (Checkbox, Standard an), `session_target` (Auswahl, Standard 43200 = 12 h).
- Herkunft: Userscript „Rotes Kreuz MPO Lifetime Extender“ (jQuery), hier ohne jQuery über `MPO.api`.
- Zustand: fertig, getestet mit fetch-Attrappe und live am 2026-09-22 (Konsole: „Sitzung: von 21600 s auf 43200 s
  angehoben“, PATCH ohne CSRF-Token angenommen).

### A2 Navbar-Link im Login-Portal – `modules/landing.js`

- Fügt in `#navbarSupportedContent ul.navbar-nav` einen Eintrag „⚙ MPO-Addons“ ein, Klick öffnet den Dialog
  (Fallback: Link auf `MPO.settingsUrl`).
- Zustand: fertig, getestet.

### A3 Menüeintrag im Profilmenü von MPO – `modules/mpo-menu.js`

- Das Profilmenü (Klick auf Avatar/Namen oben rechts, `a.right-sidebar-button`, Inhalt `app-sidemenu-links`)
  enthält „Einstellungen“ (`a[routerlink="/config"]`, Icon `pi pi-cog`), „Zum Loginportal“, Knowledge Base,
  Service Desk, Version. Direkt unter „Einstellungen“ kommt ein Eintrag „MPO-Addons“ (Icon `pi pi-wrench`,
  gleiche Klassen wie das Vorbild), Klick öffnet den Dialog. Live geprüft am 2026-09-22.
- Über `MPO.observe`, weil Angular das Menü neu rendert; der Eintrag bleibt genau einmal vorhanden.
- Zustand: fertig, getestet.

### K1 Button „Im NIU öffnen“ – `modules/niu-kurslink.js`

- Auf `/mpo/training/coursedetails` neben dem Feld „Nummer“ (`.field label strong` = „Nummer“, Wert in der
  nächsten Zelle) ein Button im PrimeNG-Stil, Ziel `<NIU>/Kripo/Kufer/CourseDetail.aspx?CourseID=<Nummer>`.
  Die Kursnummer kommt aus `?id=` in der URL, sonst aus dem Feld.
- Reagiert auf SPA-Navigation: Beobachtung nur auf der Kursdetailseite, beim Verlassen wird der Button entfernt,
  beim Neu-Rendern durch Angular bleibt er genau einmal vorhanden.
- Einstellungen: `niu_link` (Checkbox, Standard an), `niu_base` (Auswahl `https://niu.wrk.at` extern / `http://niu` intern).
- Herkunft: Userscript „MPO → NIU Kurslink“ 1.0.
- Farbe in `css/base.css` per ID erzwungen: MPO hat `a, a:hover, a:visited, a:active { color: blau }`, das nach dem
  ersten Klick die Button-Klasse schlug (blau auf blau, gemeldet in 0.1.0, behoben in 0.1.1).
- Zustand: fertig, getestet, live geprüft am 2026-09-22 (Button neben der Kursnummer, PrimeNG-Stil passt).

### K2 Live-Suche in der Kursliste – `modules/kurs-suche.js`

- Suchfeld rechtsbündig über der Tabelle auf „Kurse suchen“ und „Meine Kurse“ (beide: `app-courseview` > `p-table`),
  der Zähler steht links daneben. Auf „Meine Kurse“ sitzt es ab 992 px Breite am rechten Ende der Tab-Zeile: Das
  Feld bleibt im DOM vor der Tabelle, der Kartenrahmen (`.p-card-content`, Elternelement von `p-tabs`) bekommt das
  Attribut `data-mpo-addons-ks-tabs`, und CSS setzt das Feld absolut in die Höhe der Tab-Zeile. Schmaler: eigene Zeile.
  Filtert beim Tippen nach Titel, Untertitel, Beschreibung und Kursnummer. Mehrere Wörter müssen alle vorkommen;
  Groß/Klein, Umlaute und Akzente spielen keine Rolle. Esc leert das Feld. Daneben der Zähler „12 von 271 Kursen“.
- Warum nicht einfach Zeilen ausblenden: Das Portal lädt alle Kurse auf einmal, im DOM stehen aber nur die Zeilen
  der aktuellen Listenseite (10, höchstens 100), und an die Angular-Tabelle kommt ein Userscript nicht heran
  (Produktions-Build, kein `ng`). Darum liest das Modul die Antwort der Portal-Suche mit (`MPO.readAlong`, siehe
  Abschnitt 3): Die Antworten von `courses/withinRange` und `courses/forLoggedInUser` kommen als Kopie an.
  Kein eigener Request, nichts wird verändert.
- Solange Text im Feld steht, trägt `app-courseview` das Attribut `data-mpo-addons-ks="on"`: der `tbody` des Portals
  und die Blätterleiste sind per CSS ausgeblendet, stattdessen steht ein eigener `tbody.mpo-addons-ks-body` in
  derselben Tabelle, im Aufbau des Portals (je Kurs `td.rowHeader` direkt im `tbody` + `tr`, Klassen
  `responsiveContent`/`p-column-title`, das `_ngcontent-…`-Attribut der Komponente wird übernommen).
  Treffer nach Beginn sortiert, höchstens 200 gerendert. In dieser Zeit ohne Wirkung: Auswahl-Checkboxen,
  Sortierung und Spaltenfilter des Portals.
- Datenfelder: Titel = `shortName`, Nr = `id`, Von/Bis = `begin`/`end` + `beginTime`/`endTime` (nur im Format `HH:MM`,
  „0 :0 “ heißt keine Uhrzeit), Ort = `location[]`, Kategorie = `categories[].name`, Status = `assignmentState`
  (Meine Kurse) bzw. `state.value`, Qualifikation = `courseQualification[]` als „Name (Nh)“, Bereich = `department`,
  Stunden = `hours` (0 = leer). `name` zeigt das Portal nur bei `isAccreditedCourse` als Untertitel; sonst ist es eine
  längere Beschreibung, die in der Liste fehlt. Sie wird durchsucht und nur dann grau unter dem Titel eingeblendet,
  wenn der Treffer sonst nicht zu sehen wäre.
- „Meine Kurse“: Die Tabs schränken dieselbe Liste ein (`p-tab[data-p-active="true"]`): „Absolvierte Kurse“ =
  `isCompletedRegistration`, „Wunschmeldungen“ = `isRequestedRegistration`. Die Suche folgt dem aktiven Tab.
- Klick auf Titel oder Nr führt ohne Neuladen in die Kursdetails (`history.pushState` + `popstate`, darauf hört der
  Angular-Router); mit Strg/Mittelklick wie gewohnt im neuen Tab. Die Eingabe bleibt je Seite erhalten, solange
  das Portal nicht neu geladen wird: nach „Zurück“ steht der Filter wieder da.
- Ersatzmodus, wenn Mitlesen nicht möglich ist (Userscript-Manager ohne Zugriff auf `fetch` der Seite): gefiltert werden nur die
  sichtbaren Zeilen des Portals, der Zähler sagt das dazu („… auf dieser Listenseite“).
- Einstellung: `courses_search` (Checkbox, Standard an). Aus: kein Suchfeld, das Modul liest nicht mehr mit.
- Zustand: fertig, getestet (smoke, behaviour), live geprüft am 2026-11-30 in Chrome mit dem Build als Seitenscript
  (271 Kurse, „bls“ → 42 Treffer; Tabs, Klick in die Details und zurück). Noch nicht über Tampermonkey installiert geprüft.

### K3 Zeilen pro Seite in der Kursliste – `modules/kurs-zeilen.js`

- Das Portal beginnt immer mit 10 Zeilen (Auswahl 10, 20, 50, 100). Das Modul wählt beim Erscheinen der Tabelle den
  eingestellten Wert in der Auswahl der Blätterleiste (`p-paginator p-select`), per Klick wie von Hand.
  Je Tabelle einmal: wer danach selbst umstellt, behält seinen Wert, bis das Portal die Seite neu aufbaut.
- Am Live-System ausgemessen (PrimeNG mit `p-motion`), darum so gebaut:
  bei leerer Tabelle ist die Auswahl deaktiviert (`p-disabled`), das Modul wartet darauf, dass sie bedienbar wird;
  der Fokus wird vorher mit `preventScroll` in die Auswahl gesetzt, sonst scrollt der Browser beim Aufklappen hin;
  die Einträge werden über `aria-controls` gesucht; geklickt wird erst nach der Einblend-Animation (300 ms, gewartet wird 400 ms), sonst
  bleibt die Auswahl im Zustand „aufgeklappt“ hängen; danach scrollt das Portal zum Tabellenanfang, die
  Scroll-Position wird solange festgehalten. Währenddessen ist die aufgeklappte Liste unsichtbar
  (`html.mpo-addons-rows-busy`). Dauer etwa 0,8 s nach dem Laden der Liste.
- Wartet, solange jemand in einem Eingabefeld tippt oder die Live-Suche (K2) die Blätterleiste ausgeblendet hat.
- Einstellung: `courses_rows` (Auswahl: Portal-Standard, 20, 50, 100; Standard 20).
- Zustand: fertig, getestet (behaviour mit Attrappe der Auswahl), live geprüft am 2026-11-30 (10 → 20 ohne Sprung).

### D1 Statistik: Personalpositionen ohne Dienste ausblenden – `modules/dienste-statistik.js`

- „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO) zeigen im Bereich „Statistik“ das feste Raster „Dienst“ (Tagdienste,
  Nachtdienste, Lange, Mittlere, Kurze Dienste) und die Tabelle „Personalposition“ mit einer Zeile je
  Personalposition. Setzt man im Bereich „Filter für Personalposition“ einen Filter, der nicht „Funktion“ ist
  (z. B. „Startort“, „Einheit“), bleiben die Zeilen stehen, für die kein Dienst mehr übrig ist: Stunden 0,00,
  Anzahl 0, Anteil 0,00. Das Portal filtert dabei im Browser, ohne neue Abfrage.
- Das Modul blendet in der Tabelle „Personalposition“ jede Zeile aus, deren Anzahl 0 ist (Klasse
  `mpo-addons-ds-hide`, `display: none` in `css/base.css`), und nimmt die Klasse wieder weg, sobald die Anzahl größer
  als 0 ist. Die Zeilen bleiben im DOM, Angular verwaltet sie weiter. Das Raster „Dienst“ (dort ist eine 0 eine
  Aussage), die Kopfzeile und die Zeile „Gesamt“ werden nie ausgeblendet. Nur Anzeige: keine Abfrage, kein Schreiben.
- Aufbau im Portal (kein `p-table`): `p-panel` mit Kopf „Statistik einblenden“/„Statistik ausblenden“; zugeklappt
  steht der Inhalt trotzdem im DOM. Darin Spalten aus `div.flex.flex-col`, jede Zeile ein `div.flex` mit einer Zelle
  (`div.flex.flex-col` > `span`) je Spalte. Kopfzeile = Zeile mit Klasse `bottomborder`, erste Zelle
  „Personalposition“ (beim Raster: „Dienst“), Spalten „Stunden“, „Anzahl“, „Anteil in %“; „Gesamt“ = Zeile mit Klasse
  `topborder`. Zahlen im Format de-AT, Anzahl ganzzahlig. Welche Zelle die Anzahl enthält, liest das Modul aus der
  Kopfzeile, weil die Zellbreiten je Ansicht verschieden sind.
- Drei Ausprägungen:
  MA-Dienste (`app-employee-shift-list`): Zeilen mit Nullen stehen da, auch bei breitem Fenster (das Template des
  RPT gibt die Zeilen ohne Bedingung aus); den Bereich gibt es erst, wenn eine Mitarbeiter*in gewählt ist.
  Meine Dienste (`lib-mpo-employee-shift-list`) bei Fenstern über 990 px Breite: Das Portal lässt solche Zeilen
  schon selbst leer (Zeile ohne Zellen, Höhe 0); das Modul lässt sie in Ruhe.
  Meine Dienste bei Fenstern bis 990 px Breite (eigene Ansicht ohne Tabelle, Überschrift „Personalpos.“, Bereich
  „Filter“ ohne „Startort“): Zeilen mit Nullen stehen da.
- Beobachtung: `MPO.route` schaltet auf den beiden Seiten `MPO.observe('.bottomborder', …)` ein (der Bereich kommt
  erst mit den Diensten ins DOM und wird vom Portal neu aufgebaut). Je gefundener Tabelle „Personalposition“ läuft
  ein eigener `MutationObserver` (`childList`, `characterData`, `subtree`): Bei jeder Filteränderung ersetzt Angular
  die Zeilen durch neue Elemente, in „Gesamt“ ändert sich nur der Text. Beim Verlassen der Seite endet alles.
- Regel in `manifest.json` für genau diese beiden Adressen; der Dispatcher wertet sie bei jedem URL-Wechsel aus,
  das Modul startet also auch nach Navigation ohne Neuladen. Erstes Modul, das im RPT startet (Angular-SPA wie MPO,
  `<base href="/rpt/">`, Navigation per `pushState`; `@match https://portal.wrk.at/*` deckt es ab).
- Einstellung: `duties_stats_hide_empty` (Checkbox, Standard an), Gruppe „Dienste“. Aus: Die Statistik bleibt, wie das
  Portal sie zeigt. Wie alle Einstellungen wirkt sie nach dem Neuladen der Portal-Seite.
- Zustand: fertig, getestet (smoke, behaviour). Live geprüft am 2026-12-03 in Chrome mit dem Build als Seitenscript:
  Meine Dienste in der Ansicht für schmale Fenster (in der Seite erzwungen, das Fenster selbst blieb breit; Filter
  „Einheit“, „Bereitschaft“, „Event-Name“: Zeilen mit Anzahl 0 verschwinden, nach dem Leeren sind sie wieder da,
  Raster „Dienst“ und „Gesamt“ bleiben) und in der breiten Ansicht (Filter „Startort“: nichts zu tun, nichts
  kaputt). MA-Dienste: Start des Moduls nach Navigation im RPT und, mit einer gewählten Mitarbeiter*in bei breitem
  Fenster, die Statistik: Die Tabelle „Personalposition“ wird erkannt, die Zeilen mit Anzahl 0 sind ausgeblendet.
  Der Aufbau dort war zuvor nur aus dem Template des RPT abgelesen und hat sich bestätigt.

### D2 Bereich „Kolleg*innen“ – `modules/dienste-kollegen.js`

Spec: Issue #2, umgesetzt in fünf Tickets (#3 bis #7). Stand: Ticket #3 (einfache Übersicht). Noch nicht dabei:
Filter des Portals und Selbstprüfung (#4), Abbrechen, Fehlerhinweise und nicht einsehbare Dienste (#5), die
häufigsten sechs mit „Weitere“, Sortierung umschalten und Spalte „Einheiten“ (#6), Kreis und Balken (#7).

- „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO) bekommen nach „Filter für Personalposition“ und „Statistik“ einen
  dritten aufklappbaren Bereich „Kolleg*innen einblenden/ausblenden“, zunächst zugeklappt. In der Titelleiste steht
  „Berechnen“. Ohne Klick darauf stellt das Modul keine Abfrage.
- „Berechnen“ klappt auf und fragt für jede Einheit der geladenen Dienste die Besetzung ab: höchstens vier Abfragen
  gleichzeitig, je Einheit höchstens eine je Seitenladen. Währenddessen steht der Fortschritt in der Titelleiste
  („37 von 160“, gezählt in Einheiten) und „Berechnen“ ist gesperrt. Die Besetzungen bleiben nur im Arbeitsspeicher,
  nichts wird dauerhaft gespeichert.
- Danach steht eine Tabelle da: Name („Nachname, Vorname“, wie das Portal schreibt), DNr., Dienste (gemeinsame
  Dienste), Stunden (gemeinsame Stunden, zwei Nachkommastellen, Komma). Sortiert nach Diensten, bei Gleichstand nach
  Stunden. Der Inhalt ist höchstens 33vh hoch (wie „Statistik“) und rollt darüber.
- Rechnung: Grundlage ist eine Zeile der Portal-Tabelle, also eine Personalposition eines Dienstes, mit ihrer
  Eltern-Einheit (`parentId`). Je Zeile zählt, wer in derselben Einheit eingeteilt ist und dessen Einteilung
  (`shiftAssignment.shiftStartTime` bis `shiftEndTime`) sich mit der eigenen überschneidet; die Überschneidung sind
  die gemeinsamen Stunden. Ohne Überschneidung (etwa vor Dienstbeginn abgelöst) zählt die Zeile für diese Person
  nicht. Zusammengefasst wird nach Person (`employee.id`): Mehrere Dienstnummern stehen kommagetrennt in „DNr.“,
  mehrere Einteilungen derselben Person in einer Zeile zählen als ein gemeinsamer Dienst, ihre Zeiten werden
  vereinigt. Nicht dabei: die Person, deren Dienste angezeigt werden (erkannt an der Einteilung ihrer eigenen
  Personalpositionen), unbesetzte Personalpositionen (`shiftAssignment: null`) und Material (`materialAssignment`
  gesetzt bzw. `baseNormUnit.type` `m`). Zeilen ohne Eltern-Einheit und Dienste ohne Personalposition werden
  übersprungen. Gerechnet wird über alle geladenen Dienste; die Filter des Portals wirken noch nicht (#4).
- Die Übersicht steht nur da, wenn für alle Zeilen der geladenen Dienste die Besetzung vorliegt. Sobald das Portal
  Dienste neu abfragt (Zeitraum, andere Mitarbeiter*in, „Daten neu laden“), gelten die alten nicht mehr: Bis zur
  Antwort steht „Die Dienste werden geladen …“ da, scheitert die Abfrage, bleibt ein Hinweis statt alter Zahlen.
  Mit den neuen Diensten rechnet der Bereich sofort, wenn alles Nötige schon im Arbeitsspeicher liegt; sonst steht
  ein Hinweis da, und „Berechnen“ fragt nur das Fehlende ab. Dasselbe gilt, wenn eine Abfrage der Besetzung
  scheitert (Wiederholung und Fehlerhinweise kommen mit #5).
- Datenquellen, nur lesend:
  Dienste und Eltern-Einheiten liest das Modul mit (`MPO.readAlong`): `GET …/api/shift/self?from&to` (Meine Dienste,
  über `fetch`) bzw. `GET …/api/shift/employee/{id}?from&to` (MA-Dienste, über `XMLHttpRequest`) und
  `POST …/api/normunitofevent/ids`. Die Eltern-Einheiten werden nur gemerkt; ihren Namen brauchen erst die Spalte
  „Einheiten“ (#6) und der Filter „Normeinheit“ (#4).
  Die Besetzung fragt es selbst ab: `GET /rpt/api/normunitofevent/parent/{parentId}`, dieselbe Abfrage, die das
  Portal beim Aufklappen einer Zeile stellt (geht auch von einer MPO-Seite aus, mit der Sitzung des Portals).
- Mitlesen muss vor der Abfrage laufen, und das Portal fragt die Dienste sofort beim Seitenwechsel ab, bevor das
  Script den Wechsel bemerkt. Darum startet das Modul auf allen Seiten von MPO und RPT (Regel in `manifest.json`)
  und zeigt den Bereich nur auf den beiden Seiten. Fehlt die mitgelesene Antwort trotzdem (Seite direkt geladen und
  das Portal war schneller), drückt „Berechnen“ den Knopf „Daten neu laden“ des Portals (`.pi-refresh` in
  `app-employee-shift-list` bzw. `lib-mpo-employee-shift-list`) und rechnet mit den dabei mitgelesenen Diensten.
  Eine eigene Abfrage der Dienste gibt es nicht. Fragt das Portal binnen 5 s nicht ab oder scheitert die Abfrage,
  steht ein Hinweis da; es bleibt bei einem Versuch. Nebenwirkung von „Daten neu laden“: Das Portal leert seine Filter.
- Einbindung: Die Bereiche des Portals sind `p-panel` in je einem Rahmen `div.mt-1` (schmale Ansicht von Meine
  Dienste: `div.w-full.mt-1`, Titel „Filter einblenden“). Der eigene Bereich ist ein `div#mpo-addons-ko` mit den
  PrimeNG-Klassen der Vorbilder (`p-panel`, `p-panel-header`, `p-panel-content` …) in einem Rahmen mit denselben
  Klassen wie der von „Statistik“, direkt dahinter. Gefunden wird „Statistik“ über den Titel. Baut das Portal neu
  auf, zieht der Bereich mit (dasselbe Element, Zustand bleibt); gibt es „Statistik“ nicht (MA-Dienste ohne gewählte
  Mitarbeiter*in), gibt es auch den Bereich nicht. Beim Verlassen der Seite wird er entfernt, bei der Rückkehr
  wieder eingehängt, aufgeklappt wie zuvor.
- Einstellung: `duties_colleagues` (Checkbox, Standard an), Gruppe „Dienste“. Aus: kein Bereich, das Modul liest
  nicht mit.
- Zustand: Ticket #3 fertig, getestet (smoke, behaviour); noch nicht veröffentlicht. Live geprüft am 2026-12-03 in
  Chrome mit dem Build als Seitenscript, jeweils mit den Diensten der angemeldeten Person und in einem Zeitraum
  ohne Zeilen, die das Portal sperrt (siehe „Offen“):
  Meine Dienste, breite Ansicht, Einstieg über `/mpo/` und Menüklick: Bereich nach „Statistik“, zugeklappt, gleiche
  Höhe der Titelleiste wie die Vorbilder; ohne Klick keine Abfrage; bei 13 Zeilen (eine ohne Eltern-Einheit)
  12 Abfragen für 12 Einheiten, nie mehr als vier gleichzeitig, Fortschritt lief mit; zweiter Klick ohne Abfrage;
  nach größerem Zeitraum (25 Zeilen) Hinweis statt alter Zahlen, „Berechnen“ fragte nur die 12 neuen Einheiten ab;
  Titelleiste klappt um; nach Navigation zu Meine Kurse und zurück derselbe Bereich im selben Zustand. Die Tabelle
  stimmte mit einer unabhängigen Nachrechnung über dieselben Abfragen überein.
  Meine Dienste, schmale Ansicht (in der Seite erzwungen, das Fenster blieb breit): Bereich nach „Statistik“,
  Übersicht aus dem Arbeitsspeicher ohne neue Abfrage.
  MA-Dienste, Einstieg über `/rpt/` und Menüklick, angemeldete Person gewählt: Dienste über `XMLHttpRequest`
  mitgelesen, 8 Zeilen, 8 Abfragen, nie mehr als vier gleichzeitig, Tabelle stimmte mit der Nachrechnung überein.
  Script erst in die schon geladene Seite eingefügt: „Berechnen“ löste einmal „Daten neu laden“ aus und rechnete
  danach; der Zeitraum blieb, der Bereich überstand den Neuaufbau. „Daten neu laden“ von Hand nach dem Berechnen:
  kurz „Die Dienste werden geladen …“, dann wieder die Übersicht, ohne neue Abfrage.
  K2 nach der Umstellung auf `MPO.readAlong` auf Meine Kurse gegengeprüft: Suchfeld filtert die mitgelesene Liste.

## 3. Gemeinsamer Code

Siehe `docs/architecture.md`, Abschnitt „Das MPO-Objekt“: `el`, `observe`, `waitFor`, `route`, `api`, `readAlong`,
`store`, `settings`.

`MPO.readAlong(reader)` (`core/readalong.js`) ist die eine Stelle fürs Mitlesen: Es umhüllt `fetch` und
`XMLHttpRequest` der Seite (`unsafeWindow`, in Firefox per `exportFunction`), ruft `reader(url, method)` bei jeder
Abfrage der Seite und gibt die Antwort genau einmal als JSON-Kopie an die Funktion, die der reader zurückgibt
(`null` bei Fehler, Abbruch oder ohne JSON); die Rückgabe von `readAlong` beendet das Mitlesen. Die Hüllen stehen nur, solange ein Modul mitliest
(K2, D2). MPO fragt über `fetch` ab, das RPT über `XMLHttpRequest`. Gesehen werden nur Abfragen, die nach dem
Aufruf abgeschickt werden: Wer mitliest, muss vor der Navigation zur Zielseite laufen.

## 4. Fremdbibliotheken

Keine. Das Portal bringt für Buttons die PrimeNG-Klassen (`p-button …`) und PrimeIcons (`pi pi-…`) mit,
das Login-Portal Bootstrap 4; beides wird nur per Klassenname genutzt.

## 5. Portal-Endpunkte, die im Hintergrund aufgerufen werden

| Endpunkt | Methode | Modul | Zweck |
|---|---|---|---|
| `/login/api/session` | GET, PATCH | A1 | Sitzungsdauer lesen und anheben |
| `/rpt/api/normunitofevent/parent/{parentId}` | GET | D2 | Besetzung einer Einheit, nur nach Klick auf „Berechnen“ |

Nur mitgelesen, wenn das Portal selbst sie aufruft (kein eigener Request):

| Endpunkt | Methode | Modul | Zweck |
|---|---|---|---|
| `/mpo/api/servicegateway/courses/withinRange` | POST | K2 | Antwort der Portal-Suche auf „Kurse suchen“ (Array, alle geladenen Kurse auf einmal) |
| `/mpo/api/servicegateway/courses/forLoggedInUser` | POST | K2 | Liste von „Meine Kurse“, zusätzlich `assignmentState`, `isCompletedRegistration`, `isRequestedRegistration` |
| `/rpt/api/shift/self?from&to` | GET | D2 | Dienste der angemeldeten Person (Meine Dienste), je Dienst `normUnitsOfEvent` |
| `/rpt/api/shift/employee/{id}?from&to` | GET | D2 | Dienste der gewählten Mitarbeiter*in (MA-Dienste), gleiche Form |
| `/rpt/api/normunitofevent/ids` | POST | D2 | Eltern-Einheiten zu den geladenen Diensten (im RPT mit `/` am Ende) |

Bekannt, noch nicht genutzt (MPO, alle JSON unter `/mpo/api/servicegateway/`): `menu`, `info`, `rights`, `user`,
`employee/profileImage`, `employeeMessage`, `employeeMessage/infoMessages`, `courses/courseTypes/searchable`,
`courses/filters/data`, `courses/educationMeasures/registrations/loggedInUser`. MPO ruft die API mit `fetch` auf.

## 6. Einstellungen

| Key | Typ | Standard | Modul |
|---|---|---|---|
| `core_badge` | Checkbox | an | A0 |
| `session_extend` | Checkbox | an | A1 |
| `session_target` | Auswahl (Sekunden) | 43200 | A1 |
| `niu_link` | Checkbox | an | K1 |
| `niu_base` | Auswahl | `https://niu.wrk.at` | K1 |
| `courses_search` | Checkbox | an | K2 |
| `courses_rows` | Auswahl (0 = Portal-Standard, 20, 50, 100) | 20 | K3 |
| `duties_stats_hide_empty` | Checkbox | an | D1 |
| `duties_colleagues` | Checkbox | an | D2 |

Speicher: GM-Storage des Userscript-Managers, Werte als JSON; `session_last_check` (Zeitstempel) liegt daneben.

## 7. Tests

`test/smoke.js` (Login-Portal, MPO-Start, Kursdetails, Kurssuche, Meine Kurse, RPT, MA-Dienste, Meine Dienste,
Keycloak-Login) und `test/behaviour.js`, das die Testteile in `test/behaviour/` laufen lässt, je Funktion eine Datei
mit dem Rahmen aus `test/harness.js` (Kern und Module A1, A2, A3, K1, K2, K3, D1, D2 mit fetch-Attrappen; für K3
eine Attrappe der PrimeNG-Auswahl, für D2 eine Attrappe des Portals, die Dienste, Eltern-Einheiten und Besetzungen
beantwortet, Abfragen aufzeichnet und für MA-Dienste `XMLHttpRequest` der Seite ersetzt). Fixtures für die
Kursliste: `pages.courseList`, `pages.courseRows`, `pages.courses`; für die Dienste: `pages.rptDuties`,
`pages.mpoDuties` (mit den Bereichen „Filter“ und „Statistik“ und dem Knopf „Daten neu laden“), `pages.dutyStats`,
`pages.dutyStatsRender` (ersetzt die Zeilen, wie Angular es beim Filtern tut), `pages.statsWrap` und `pages.duties`
(erfundene Dienste, Eltern-Einheiten und Besetzungen für D2). Ablauf in CLAUDE.md. Beide Testläufe enden rot statt
zu hängen, wenn eine Prüfung wirft oder der Ablauf stehen bleibt. `npm run lint` (ESLint, `test/eslint.config.js`)
prüft `src/` auf ES5-Syntax und HTML aus Zeichenketten. Für den Live-Test am Portal: `test/live/helpers.js`
(`__mpoLive`, nur Struktur als Ausgabe), Ablauf in `docs/agents/live-test.md`.

## 8. Offen

- Installation und Update über Tampermonkey am 2026-09-22 geprüft (0.1.0 installiert, Update auf 0.1.1 gezogen,
  K1 nach dem Fix in Ordnung). Noch offen: Installation über Userscripts (iOS/Mac).
- K2, K3: nur in Chrome geprüft, und zwar mit dem Build als Seitenscript. Offen: Lauf als installiertes Userscript
  in Tampermonkey (Zugriff auf `fetch` der Seite über `unsafeWindow`), Firefox (`exportFunction`), Userscripts auf iOS
  (dort vermutlich nur der Ersatzmodus von K2).
- K2: Während gesucht wird, gibt es keine Auswahl-Checkboxen („Mitarbeiter*innen informieren“) und keine Sortierung.
  Falls das stört: eigene Sortierung per Klick auf die Spaltenköpfe nachrüsten.
- K3: hängt an Details von PrimeNG (Klassen `p-select-label`, `p-disabled`, `aria-controls`, Animationsdauer).
  Findet das Modul den Eintrag nicht, bleibt der Portal-Standard und in der Konsole steht eine Warnung.
- D1: noch nicht als installiertes Userscript geprüft (nur als Seitenscript), und die schmale Ansicht von Meine
  Dienste nur in der Seite erzwungen, nicht in einem schmalen Fenster oder am Handy. Hängt an den Klassen
  `bottomborder`/`topborder` und den Überschriften „Personalposition“, „Personalpos.“, „Anzahl“: Ändert das Portal
  sie, bleibt die Statistik unverändert.
- D2: Bis Ticket #5 fragt „Berechnen“ auch die Besetzung von Zeilen ab, die das Portal auf der jeweiligen Seite
  sperrt (Meine Dienste: nicht sichtbarer Eventtag; MA-Dienste: Dienstplan mit nur Leserecht). Die Abfrage liefert
  dort Daten, die das Portal an dieser Stelle nicht zeigt: vor #5 nicht veröffentlichen. Im Live-Test wurde darum
  ein Zeitraum ohne solche Zeilen gewählt. Live ungeprüft sind damit diese Zeilen, außerdem der Wechsel der
  Mitarbeiter*in in MA-Dienste (nur die angemeldete Person gewählt), ein wirklich schmales Fenster, der Lauf als
  installiertes Userscript (Zugriff auf `XMLHttpRequest` der Seite über `unsafeWindow`) und Firefox
  (`exportFunction`, `wrappedJSObject`). Kann nicht mitgelesen werden, bleibt nur der Hinweis im Bereich.
- D2: hängt am Titel „Statistik…“ des Portal-Bereichs, am Symbol `.pi-refresh` für „Daten neu laden“ und an den
  Feldnamen der Antworten (siehe D2). Ändert das Portal sie, fehlt der Bereich oder er zeigt den Hinweis.
- D2, für #4 beobachtet (2026-12-03, ein Zeitraum): Die Antwort für Meine Dienste enthielt einen Dienst ohne
  Personalposition mehr, als Tabelle und Blätterleiste dort zeigten (14 Dienste, 13 Zeilen, „13 insgesamt“);
  MA-Dienste zeigte für denselben Zeitraum 14 Einträge, den Dienst ohne Personalposition als Zeile ohne Knopf.
- K1: Kursdetails ohne `?id=` (falls es solche Routen gibt) nur über das Feld „Nummer“ geprüft, in echt noch nicht gesehen.
