# MPO-Addons – Funktionsinventar

Stand: Version 0.5.0 (2026-12-03). IDs: **A** = allgemein (alle Portal-Seiten oder Login-Portal),
**K** = Kurse (MPO Ausbildung), weitere Buchstaben nach Bedarf (**D** Dienste, **E** Events, **R** RPT …).

## 1. Überblick nach Seite

| Seite | URL | Funktionen |
|---|---|---|
| alle Portal-Seiten | `https://portal.wrk.at/*` | A0 Abzeichen + Einstellungen, A1 Sitzung |
| Login-Portal | `/login/` | A2 Navbar-Link zu den Einstellungen |
| MPO, alle Seiten | `/mpo/*` | A3 Menüeintrag „MPO-Addons“ im Profilmenü; D2 und E1 lesen hier schon mit (keine Oberfläche) |
| RPT, alle Seiten | `/rpt/*` | D2 und E1 lesen hier schon mit (keine Oberfläche) |
| MPO Kursdetails | `/mpo/training/coursedetails?id=…` | K1 Button „Im NIU öffnen“ |
| MPO Kurse suchen, Meine Kurse | `/mpo/training/courses`, `/mpo/training/mycourses` | K2 Live-Suche in der Kursliste, K3 Zeilen pro Seite, K4 NIU-Symbol in der Kursliste |
| RPT MA-Dienste, MPO Meine Dienste | `/rpt/workingtime/employeeshifts`, `/mpo/rpt/mpoemployeeshifts` | D1 Statistik: Personalpositionen ohne Dienste ausblenden, D2 Bereich „Kolleg*innen“, D3 ganze Seite scrollt |
| Event-Seite in RPT und MPO | `/rpt/planning/event/detail/{id}`, `/mpo/rpt/mpoevent/{id}` | E1 Knopf „Heute“ in der Tagesauswahl |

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
  eingestellten Wert in der Auswahl der Blätterleiste (`p-paginator p-select`), per Klick wie von Hand über
  `MPO.selectOption` (siehe 3. Gemeinsamer Code).
  Je Tabelle einmal: wer danach selbst umstellt, behält seinen Wert, bis das Portal die Seite neu aufbaut.
- Am Live-System ausgemessen, was nur K3 betrifft: Bei leerer Tabelle ist die Auswahl deaktiviert (`p-disabled`),
  das Modul wartet darauf, dass sie bedienbar wird. Nach dem Umstellen scrollt das Portal zum Tabellenanfang, die
  Scroll-Position wird bis zum Ende festgehalten. Dauer etwa 0,8 s nach dem Laden der Liste.
- Wartet, solange jemand in einem Eingabefeld tippt, die Live-Suche (K2) die Blätterleiste ausgeblendet hat oder
  jemand die Auswahl selbst offen hat.
- Einstellung: `courses_rows` (Auswahl: Portal-Standard, 20, 50, 100; Standard 20).
- Zustand: fertig, getestet (behaviour mit dem Nachbau der Auswahl aus `test/harness.js`), live geprüft am 2026-11-30
  (10 → 20 ohne Sprung). Nach dem Umbau auf `MPO.selectOption` live geprüft am 2026-12-03 auf Meine Kurse (20 → 50,
  Liste nie sichtbar, Seite bleibt stehen).

### K4 NIU-Symbol in der Kursliste – `modules/niu-kurslink.js`

- Auf „Kurse suchen“ und „Meine Kurse“ (alle Tabs) steht in der Spalte „Nr“ direkt hinter der Kursnummer ein kleines
  blaues Quadrat mit dem Symbol aus K1 (`pi pi-external-link`), ohne Text. Es ist ein Link auf dasselbe Ziel wie K1
  und öffnet den Kurs im neuen Tab im NIU; der Hinweis beim Darüberfahren lautet „Kurs <Nummer> im NIU öffnen“.
- Gilt für die Zeilen des Portals und für die Treffer der Live-Suche (K2), beide mit dem Aufbau
  `td > span.responsiveContent > a` und `.p-column-title` „Nr“. Die Titelzeile (`td.rowHeader`) bleibt ohne Symbol.
- Nur rein numerische Kursnummern: Anrechnungskurse (Kursnummer beginnt mit „A“) gibt es im NIU nicht und bekommen kein Symbol.
- Ein Klick auf das Symbol wird nicht an die Zeile weitergereicht. Tauscht Angular beim Blättern nur den Text der
  Kursnummer, zieht das Symbol sein Ziel nach; ersetzt es nur den Link, wandert das Symbol mit. Nach neuem Rendern ist
  es je Kurs genau einmal da.
- Farbe und Größe in `css/base.css` per `!important`, aus demselben Grund wie bei K1.
- Einstellung: `niu_list_link` (Checkbox, Standard an). `niu_base` gilt wie bei K1.
- Zustand: fertig, getestet (smoke, behaviour), live geprüft am 2026-12-03 in Chrome mit dem Build als Seitenscript:
  Kurse suchen (Listenseiten 1 bis 3, Live-Suche mit 196 Symbolen bei 200 Treffern, 4 Anrechnungskurse ohne) und
  Meine Kurse (alle drei Tabs) je Kursnummer genau ein Symbol mit passendem Ziel; Klickfolge pointerdown bis click auf
  dem Symbol ändert weder URL noch Auswahl. Größe 1,25 rem, damit die Zeile 40 px hoch bleibt (mit 1,5 rem: 43 px).
- Offen: schmale Ansicht des Portals (gestapelte Zellen) ungeprüft, das Fenster ließ sich nicht verkleinern.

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

Spec: Issue #2, umgesetzt in den Tickets #3 bis #7.

- „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO) bekommen nach „Filter für Personalposition“ und „Statistik“ einen
  dritten aufklappbaren Bereich „Kolleg*innen einblenden/ausblenden“, zunächst zugeklappt. In der Titelleiste steht
  „Berechnen“. Ohne Klick darauf stellt das Modul keine Abfrage.
- „Berechnen“ klappt auf und fragt für jede Einheit der gefilterten Dienste die Besetzung ab: höchstens vier Abfragen
  gleichzeitig, je Einheit höchstens eine erfolgreiche je Seitenladen. Währenddessen steht der Fortschritt in der
  Titelleiste („37 von 160“, gezählt in Einheiten) und „Berechnen“ heißt „Abbrechen“. Die Besetzungen bleiben nur im
  Arbeitsspeicher, nichts wird dauerhaft gespeichert.
- „Abbrechen“ startet keine weitere Abfrage (auch keine Wiederholung). Laufende enden noch, ihr Ergebnis bleibt; bis
  dahin ist „Berechnen“ kurz gesperrt (so bleibt es bei höchstens vier zugleich). Danach steht der Hinweis „Für die
  gefilterten Dienste fehlen Besetzungen …“ mit „Nachladen“; der nächste Anlauf fragt nur das Fehlende ab.
- Fehler: Eine gescheiterte Abfrage (HTTP-Fehler oder keine Liste) wird sofort einmal wiederholt. Scheitert auch das,
  rechnet die Übersicht ohne die Zeilen dieser Einheit, und über der Tabelle steht auffällig „n Dienste konnten nicht
  geladen werden.“ mit „Erneut versuchen“ (gezählt werden Zeilen der Portal-Tabelle, also Dienste im Sinne des
  Glossars). „Erneut versuchen“ und „Berechnen“ fragen diese Einheiten noch einmal ab, dazu alle für die gefilterten
  Dienste noch nie abgefragten (bewusst so entschieden, 2026-12-03); gelingt es, verschwindet der Hinweis. Fehlen zugleich nie abgefragte Besetzungen, steht der Hinweis über dem zu „Nachladen“ (das auch die
  gescheiterten noch einmal abfragt). Scheitern alle Abfragen für die gefilterten Dienste (etwa bei abgelaufener Sitzung), steht nur eine
  Fehlermeldung mit „Erneut versuchen“ da, keine leere Übersicht und keine weiteren Hinweise.
- Nicht einsehbare Dienste: Zeilen, die das Portal auf der Seite nicht aufklappen lässt, fragt das Modul nicht ab. Die
  Regeln stammen aus dem Code des Portals (2026-12-03) und sind zum Teil live gegengeprüft (siehe „Offen“):
  - Beide Seiten: ohne Eltern-Einheit (`parentId` fehlt oder nicht in der Antwort von `normunitofevent/ids`).
  - MA-Dienste: gesperrt, außer die angemeldete Person hat irgendwo das Recht `ADMIN` oder am Dienstplan der Zeile
    `01_DISPONIEREN` (Name aus `divisionRoles[].name` gleich `shiftAssignment.divisionName`, Groß- und Kleinschreibung
    egal). Nur Leserecht heißt gesperrt.
  - Meine Dienste: gesperrt, wenn der Eventtag (`eventDayId`) unter den nicht sichtbaren steht, und ebenso, wenn die
    Person keine Rolle hat, deren Name mit dem Namen des Dienstplans beginnt (irgendein Recht genügt, auch Leserecht;
    Groß- und Kleinschreibung egal). Die zweite Regel steht nicht in der Spec. Fehlt die Antwort zu den Eventtagen, gelten Zeilen mit Eventtag als gesperrt.
  Ihre Zahl steht leise unter der Übersicht, dahinter in Klammern die Tage, an denen diese Dienste beginnen
  (`startTime` des Dienstes, Ortszeit des Browsers), damit man sie in der Liste des Portals findet: „2 Dienste ohne
  einsehbare Besetzung nicht berücksichtigt (03.11., 17.11.).“ Aufsteigend, jeder Tag einmal, immer vollständig (der
  Text bricht um); „TT.MM.JJJJ“ nur, wenn die Tage in mehr als einem Jahr liegen. Die Zahl zählt Zeilen. Dienste ohne Personalposition zählen dort nicht und nirgends. Sind alle Zeilen gesperrt, steht nur dieser
  Hinweis da. Er kann zugleich mit dem zu gescheiterten Diensten erscheinen. Beide Hinweise zählen Zeilen der
  Portal-Tabelle (Personalpositionen) und schreiben „Dienste“; das ist bewusst so entschieden (2026-12-03).
- Rechte (`GET /rpt/api/me`, `divisionRoles[]` mit `name` und `permissions[]`): Meine Dienste fragt sie bei jedem
  Aufbau der Ansicht selbst ab (live gesehen), das RPT nur beim Start der App, also meist bevor das Script mitliest.
  Liegen sie beim Klick auf „Berechnen“ nicht vor, fragt das Modul sie einmal je Seitenladen selbst ab (nur lesend;
  „Die Rechte werden geladen …“). Scheitert das, gelten alle Dienstpläne als nicht einsehbar.
- Danach steht eine Tabelle da: Farbquadrat, Name („Nachname, Vorname“, wie das Portal schreibt), DNr., Einheiten,
  Dienste (gemeinsame Dienste), Stunden (gemeinsame Stunden, zwei Nachkommastellen, Komma, Punkt als
  Tausendertrennzeichen wie in der Statistik des Portals). Der Inhalt ist höchstens 33vh hoch (wie „Statistik“) und
  rollt darüber.
- Die häufigsten sechs: Zunächst stehen nur die ersten sechs Kolleg*innen da, jede mit eigener Farbe (Plätze 1 bis 6).
  Bei mehr als sechs folgt die Zeile „Weitere (n)“ mit grauem Quadrat und den Summen von Diensten und Stunden der
  übrigen; DNr. und Einheiten bleiben dort leer. Ein Klick auf die Zeile klappt die übrigen darunter aus (in der
  Sortierung, alle mit grauem Quadrat) und wieder ein. Bei sechs oder weniger gibt es keine Zeile „Weitere“.
  Ausgeklappt bleibt ausgeklappt, solange die Seite nicht neu geladen wird, auch wenn das Portal neu zeichnet.
- Sortierung: nach gemeinsamen Diensten, bei Gleichstand nach Stunden; ein Klick auf die Spaltenüberschrift
  „Stunden“ sortiert nach Stunden, bei Gleichstand nach Diensten, ein Klick auf „Dienste“ wieder zurück (danach
  jeweils nach Name). Die Spalte, nach der sortiert ist, trägt ein Sortiersymbol (`aria-sort`). Die Farben richten
  sich nach dem Platz in der aktuellen Sortierung. Die Wahl bleibt über Seitenbesuche hinweg gespeichert
  (`duties_colleagues_sort`, `duties` oder `hours`; kein Eintrag im Einstellungsdialog).
- Einheiten: je Kolleg*in die Einheiten der gemeinsamen Dienste mit Anzahl, etwa „RTW (9), KTW (2)“, nach Häufigkeit
  und bei Gleichstand nach Name. Name der Einheit ist der, den die Spalte „Einheit“ des Portals zeigt
  (`baseNormUnit.name` der Eltern-Einheit); Einheiten mit gleichem Namen zählen zusammen. Die Anzahlen ergeben je
  Kolleg*in die Zahl in „Dienste“. Lange Listen brechen um (Name und Anzahl bleiben zusammen), die übrigen Spalten nicht.
- Farben: fest, in `css/base.css` als Klassen `mpo-addons-ko-color-1` bis `-6` und `-rest` (Grau), die
  `--mpo-addons-ko-color` setzen; die Klasse hängt an Tabellenzeile bzw. Kreisstück, Farbquadrat, Stück und Balken
  nehmen die Farbe von dort (Tabelle und Diagramm zeigen also immer dieselben Farben). Blau `#3b82f6`, Orange
  `#c96f06`, Grün `#1f9a4c`, Pink `#e0457b`, Violett `#8b5cf6`, Türkis `#0b93a8`, Grau `#7f899b`: gegen Weiß und
  `#f1f5f9` mindestens 3,2:1, gegen `#18181b` und `#27272a` mindestens 3,5:1 (nachgerechnet).
- Kreis (Voreinstellung): Rechts neben der Tabelle ein Ring, vom Script als SVG gezeichnet (keine Bibliothek). Ein
  Stück je Zeile der eingeklappten Tabelle, also die ersten sechs in ihren Farben und, wenn es „Weitere“ gibt, ein
  graues Stück mit deren Summe; im Uhrzeigersinn ab zwölf Uhr, in der Reihenfolge der Tabelle. Der Ring ist so hoch
  wie die Tabelle daneben (höchstens so hoch wie der sichtbare Inhalt, mindestens 11rem; gemessen nach dem Einfügen
  und bei Größenänderung des Fensters). Die Größe der Stücke folgt der Sortierung (gemeinsame Dienste bzw. Stunden), Umsortieren zeichnet den Ring neu. Zwischen den Stücken liegt eine
  schmale Lücke (gezeichnet, nicht als Strich in Hintergrundfarbe). In der Mitte steht die Zahl der Kolleg*innen.
  Keine Prozentwerte: Am Stück steht als Hinweis (`title`) „Name: n Dienste, h Stunden“ (bei Grau „Weitere (n): …“).
  Eine einzige Kolleg*in ergibt einen vollen Ring.
- Abstimmung: Überfährt die Maus eine Zeile (oder hat ein Knopf darin den Fokus), tritt das Stück desselben Platzes
  ein wenig nach außen, die anderen werden blass, und in der Mitte stehen Dienste und Stunden dieses Stücks; die
  Zeile ist leicht in ihrer Farbe hinterlegt. Umgekehrt hebt das Überfahren eines Stücks seine Zeile hervor. „Weitere“
  und die ausgeklappten Zeilen darunter gehören zum grauen Stück (die Mitte zeigt dann die Summe von „Weitere“). Die
  Hervorhebung übersteht das Neuzeichnen (Sortierung, „Weitere“, Änderungen im Portal).
- Balken: Der Ring entfällt, die Tabelle nimmt die ganze Breite und bekommt rechts eine Balkenspalte. Jeder Balken
  hat die Farbe seiner Zeile und ist am größten Wert der aktuellen Sortierung bemessen (der erste Platz 100 %). Die
  Zeile „Weitere“ hat keinen Balken, ausgeklappt hat jede Person ihren eigenen (grau).
- Umschalter „Kreis“/„Balken“ in der Titelleiste, nur zu sehen, wenn der Bereich aufgeklappt ist und eine Übersicht
  dasteht (nicht bei Hinweisen statt der Übersicht). `aria-pressed` zeigt die
  Wahl. Ein Klick darauf klappt den Bereich nicht um. Die Wahl bleibt über Seitenbesuche hinweg gespeichert
  (`duties_colleagues_chart`, `pie` oder `bars`; kein Eintrag im Einstellungsdialog; unbekannte Werte gelten als
  Kreis).
- Schmale Fenster: Reicht die Breite nicht für Tabelle (mindestens 24rem) und Ring nebeneinander, rutscht der Ring
  unter die Tabelle. Unter 600 px Fensterbreite werden die Spalten enger. Ist die Tabelle dann immer noch breiter als
  der Bereich, rollt sie im Bereich waagrecht (die Seite selbst nicht).
- Rechnung: Grundlage ist eine Zeile der Portal-Tabelle, also eine Personalposition eines Dienstes, mit ihrer
  Eltern-Einheit (`parentId`). Je Zeile zählt, wer in derselben Einheit eingeteilt ist und dessen Einteilung
  (`shiftAssignment.shiftStartTime` bis `shiftEndTime`) sich mit der eigenen überschneidet; die Überschneidung sind
  die gemeinsamen Stunden. Ohne Überschneidung (etwa vor Dienstbeginn abgelöst) zählt die Zeile für diese Person
  nicht. Zusammengefasst wird nach Person (`employee.id`): Mehrere Dienstnummern stehen kommagetrennt in „DNr.“,
  mehrere Einteilungen derselben Person in einer Zeile zählen als ein gemeinsamer Dienst, ihre Zeiten werden
  vereinigt. Nicht dabei: die Person, deren Dienste angezeigt werden (erkannt an der Einteilung ihrer eigenen
  Personalpositionen), unbesetzte Personalpositionen (`shiftAssignment: null`) und Material (`materialAssignment`
  gesetzt bzw. `baseNormUnit.type` `m`). Zeilen ohne Eltern-Einheit und Dienste ohne Personalposition werden
  übersprungen. Gerechnet wird über die Zeilen, die nach Zeitraum und Filtern übrig sind, über alle Listenseiten.
- Welche Dienste das Portal führt (aus seinem Code gelesen und live nachgezählt, 2026-12-03): MA-Dienste führt alle
  Dienste der Antwort. Meine Dienste lässt Dienste weg, die keine besetzte Personalposition haben (`shiftAssignment`)
  und schon zu Ende sind (`endTime` vor dem Zeitpunkt der Antwort); ein künftiger Dienst ohne Personalposition bleibt.
  Das Modul übernimmt diese Regel für Meine Dienste.
- Filter: Die acht Filter des Portals wirken im Browser, das Modul wendet sie selbst auf die mitgelesenen Dienste an.
  Dienst-Nr. (`employmentNumber`) und Bereitschaft (`standby`) prüfen den Dienst. Dienstplan
  (`shiftAssignment.divisionName`), Event-Name (`shiftAssignment.eventName`), Normeinheit (`baseNormUnit.name` der
  Eltern-Einheit aus `normunitofevent/ids`), Funktion (`baseNormUnit.name`), Pflicht/Optional (`optional`) und
  Startort (`startLocation.name`) prüfen jede Personalposition: Von einem Dienst bleiben die passenden
  Personalpositionen (das sind die Zeilen, über die gerechnet wird); ist einer dieser sechs Filter gesetzt, fällt ein
  Dienst ohne passende Personalposition ganz weg, auch einer ohne Personalposition. Mehrere Werte in einem Filter
  heißen „oder“, mehrere Filter „und“. So steht es im Code beider Seiten; die schmale Ansicht von Meine Dienste hat
  sieben Filter (ohne Startort, Beschriftungen „DienstNr.“, „Einheit“ für Normeinheit, „P/O“).
- Lesen der Filter: Die gewählten Werte stehen nur in der offenen Auswahlliste (`li[role=option]`, `aria-selected`);
  das Feld selbst zeigt „empty“ (Klasse `p-multiselect-label-empty`), einen Wert oder ab zwei Werten „2 Einträge
  ausgewählt“ (Dienst-Nr. und Bereitschaft in MA-Dienste: die Werte kommagetrennt). Das Modul merkt sich darum, was es
  in offenen Listen sieht, und gleicht es mit dem Feld ab. Passt beides nicht zusammen (etwa eine Auswahl, die es
  nicht gesehen hat), steht ein Hinweis statt einer Übersicht. Pflicht/Optional zeigt in der Liste „P“ und „O“,
  Bereitschaft „nein“ und „ja“. Leerzeichen am Ende eines Werts zählen nicht (ein Event-Name im Portal endet darauf,
  die Beschriftung nicht).
- Eine Filteränderung rechnet sofort aus den Besetzungen im Arbeitsspeicher neu, ohne Abfrage (Beobachter auf der
  Ansicht, Änderungen im eigenen Bereich zählen nicht).
- Selbstprüfung: Die Blätterleiste des Portals zählt Dienste („… von X Einträgen, (Y insgesamt)“). X muss die Zahl
  der gefilterten Dienste des Moduls sein, Y die Zahl der Dienste, die die Seite führt. Sonst steht statt der
  Übersicht „Die Zahl der Dienste passt nicht zur Liste des Portals (Bereich n von m, Portal x von y) …“, und „Berechnen“ fragt
  nichts ab. Ist die Blätterleiste da, ihr Text aber anders, steht ebenfalls ein Hinweis statt der Übersicht. Die
  schmale Ansicht von Meine Dienste hat keine Blätterleiste, dort entfällt die Prüfung.
- Die Übersicht steht nur da, wenn für alle Zeilen der gefilterten Dienste die Besetzung vorliegt. Fehlt etwas (etwa
  nach einem größeren Zeitraum oder einem gelockerten Filter), steht „Für die gefilterten Dienste fehlen Besetzungen
  (n Einheiten).“ mit dem Knopf „Nachladen“ da, der nur das Fehlende abfragt (wie „Berechnen“). Sobald das Portal
  Dienste neu abfragt (Zeitraum, andere Mitarbeiter*in, „Daten neu laden“), gelten die alten nicht mehr: Bis zur
  Antwort steht „Die Dienste werden geladen …“ da, scheitert die Abfrage, bleibt ein Hinweis statt alter Zahlen.
  Mit den neuen Diensten rechnet der Bereich sofort, wenn alles Nötige schon im Arbeitsspeicher liegt; sonst steht
  der Hinweis mit „Nachladen“ da.
- Datenquellen, nur lesend:
  Dienste und Eltern-Einheiten liest das Modul mit (`MPO.readAlong`): `GET …/api/shift/self?from&to` (Meine Dienste,
  über `fetch`) bzw. `GET …/api/shift/employee/{id}?from&to` (MA-Dienste, über `XMLHttpRequest`) und
  `POST …/api/normunitofevent/ids`. Aus den Eltern-Einheiten kommen der Wert für den Filter „Normeinheit“ und die
  Namen in der Spalte „Einheiten“. Ebenso mitgelesen: `POST …/api/eventday/ids/invisible` (Meine Dienste) und
  `GET /rpt/api/me` (Rechte, siehe oben).
  Die Besetzung fragt es selbst ab: `GET /rpt/api/normunitofevent/parent/{parentId}`, dieselbe Abfrage, die das
  Portal beim Aufklappen einer Zeile stellt (geht auch von einer MPO-Seite aus, mit der Sitzung des Portals).
- Mitlesen muss vor der Abfrage laufen, und das Portal fragt die Dienste sofort beim Seitenwechsel ab, bevor das
  Script den Wechsel bemerkt. Darum startet das Modul auf allen Seiten von MPO und RPT (Regel in `manifest.json`)
  und zeigt den Bereich nur auf den beiden Seiten. Fehlt die mitgelesene Antwort trotzdem (Seite direkt geladen und
  das Portal war schneller), drückt „Berechnen“ den Knopf „Daten neu laden“ des Portals (`.pi-refresh` in
  `app-employee-shift-list` bzw. `lib-mpo-employee-shift-list`) und rechnet mit den dabei mitgelesenen Diensten,
  sobald auch die Eltern-Einheiten und (Meine Dienste) die Eventtage da sind; kommen die nicht, nach Ablauf der
  Wartezeit mit dem, was da ist (Zeilen ohne diese Angaben gelten dann als nicht einsehbar).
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
- Zustand: fertig, getestet (smoke, behaviour), noch nicht veröffentlicht. Live geprüft am 2026-12-03 in Chrome
  (Build als Seitenscript, angemeldete Person) auf Meine Dienste und MA-Dienste; Protokolle je Ticket in
  `docs/live-tests/d2.md`. Das Aussehen von Kreis und Balken hat der Nutzer am 2026-12-03 in Chrome (hell, breites
  Fenster) begutachtet.

### D3 Ganze Seite scrollt – `modules/dienste-scroll.js`

- Problem im Portal: „MA-Dienste“ und „Meine Dienste“ geben der Liste genau die Fensterhöhe. Die Tabelle ist ein
  `p-table` mit `p-datatable-flex-scrollable`; ihr Kopf (Zeitraum, „Filter für Personalposition“, „Statistik“,
  „Kolleg*innen“) nimmt sich den Platz zuerst, die Zeilen rollen im Rest (`.p-datatable-table-container`,
  `overflow: auto`). Sind die Bereiche aufgeklappt, bleibt für die Zeilen nichts übrig. Im RPT schneidet zudem
  `.layout-content` (`overflow: hidden`) ab, was übers Fenster ragt. Meine Dienste bei Fenstern bis 990 px Breite
  (Karten statt Tabelle) hat dasselbe in zwei verschachtelten Kästen mit `overflow-scroll`; dort war die Kartenliste
  live schon bei zugeklappten Bereichen 0 px hoch.
- Das Modul setzt auf den beiden Seiten das Attribut `data-mpo-addons-dsc` am `html` (beim Verlassen weg), die Regeln
  in `css/base.css` (D3) tun den Rest: Vom Inhaltsbereich (`.layout-content-wrapper-inside`, `.layout-content`) bis
  zur Tabelle bzw. zu den Karten wird alles so hoch wie sein Inhalt, ohne eigene Scrollbalken; gescrollt wird die
  ganze Seite (`.layout-content-wrapper`, scrollt beim Portal ohnehin). `.layout-content` wird dafür eine Flex-Spalte,
  damit die Karte des Portals bei wenigen Zeilen weiter bis zum unteren Fensterrand reicht. Der Tabellenkopf ist beim
  Portal `sticky` und bleibt beim Scrollen oben am Fenster stehen. Die Inhalte von „Statistik“ und „Kolleg*innen“
  behalten ihre eigene Höchsthöhe. Nur Anzeige: keine Abfrage, keine Änderung am DOM des Portals außer dem Attribut.
  Braucht `:has()` (Chrome 105, Firefox 121, Safari 15.4).
- Einstellung: `duties_page_scroll` (Checkbox, Standard an), Gruppe „Dienste“. Aus: Das Portal scrollt wie gewohnt.
- Zustand: fertig, getestet (smoke, behaviour). Live geprüft am 2026-12-03 in Chrome (Build als Seitenscript,
  angemeldete Person, Fenster 1920 × 855): MA-Dienste und Meine Dienste breit, alle drei Bereiche zu und auf: Die
  Tabelle hat keinen eigenen Scrollbalken, die Seite wird länger; mit vervielfachten Zeilen (nur im DOM) klebt der
  Tabellenkopf oben am Fenster; bei wenigen Zeilen endet die Karte am selben Platz wie ohne D3. Meine Dienste schmal
  als Näherung (`innerWidth` 800 und `html` 800 px breit, per Menü neu aufgebaut): Kartenliste und Seite wachsen,
  bei wenigen Karten bleibt alles wie ohne D3. Navigation weg von der Seite nimmt das Attribut weg.
  Der Nutzer hat am 2026-12-03 MA-Dienste und Meine Dienste selbst in Chrome angesehen (Build eingefügt): in Ordnung.

### E1 Knopf „Heute“ in der Tagesauswahl – `modules/events-heute.js`

- Auf der Event-Seite steht links vor dem Zurück-Knopf der Tagesauswahl oben rechts ein Knopf „Heute“ (PrimeNG
  `p-button p-button-text` wie die Pfeilknöpfe, gleiche Höhe und Farbe). Ein Klick springt auf den heutigen Subtag:
  den Subtag, in dessen Zeitspanne der jetzige Augenblick fällt (Beginn einschließlich, Ende ausschließlich).
- Zustände, Tooltip am Rahmen um den Knopf (der gesperrte Knopf selbst nimmt keine Maus an):

  | Lage | Knopf | Tooltip |
  |---|---|---|
  | heutiger Subtag vorhanden, ein anderer ausgewählt | aktiv | „Zum heutigen Subtag springen“ |
  | heutiger Subtag ausgewählt | gesperrt | „Heute ist bereits ausgewählt“ |
  | heute gehört nicht zum Event | gesperrt | „Heute gehört nicht zu diesem Event“ |
  | Subtage noch unbekannt | gesperrt | „Subtage werden geladen“ |

  Neu bestimmt bei jedem Wechsel des Subtags (Text des Auswahlfelds ändert sich) und einmal pro Minute, ohne Abfrage.
- Ausgewählter Subtag: aus dem Text des Auswahlfelds („Tag 64 - Do 03.12.2026“, `Tag N` = `position`). Die Adresse
  taugt dafür nicht: In MPO bleibt `day` nach einer Auswahl über die Liste stehen (Verhalten des Portals).
- Datenquelle: mitgelesen aus der Abfrage, mit der das Portal das Event lädt: RPT `GET /rpt/api/event/{id}`
  (`XMLHttpRequest`), MPO `GET /rpt/api/event/{id}?personnelCapacityOnly=true` (`fetch`). Beide liefern `days` mit
  `id`, `position`, `startTime`, `endTime` (ISO mit Zone). Das Modul läuft darum auf allen Seiten von MPO und RPT.
  Rückweg, wenn die Antwort fehlt (Seite direkt geladen, Portal schneller): 2 s nach dem Erscheinen der Tagesauswahl
  klappt das Modul das Auswahlfeld einmal unsichtbar auf und liest die Subtage aus den Einträgen; dann gilt das
  Kalenderdatum als Näherung (Subtag von 00:00 bis 24:00). Das geschieht einmal je Event; hat jemand die Liste
  gerade selbst offen, wartet das Modul. Das selbsttätige Aufklappen hat der Nutzer am 2026-12-03 abgenommen. Erkennt es keine Subtage (Antwort oder Liste), bleibt der Zustand
  „unbekannt“. Keine eigene Abfrage. Subtage nur im Arbeitsspeicher.
- Sprung: Das Modul bedient das Auswahlfeld des Portals wie von Hand (aufklappen, nach der Einblend-Animation den
  Eintrag `Tag N` anklicken). Nebenwirkung: Das Portal lädt den Subtag neu, wie bei eigener Auswahl. Während das
  Modul klickt, bleibt die Liste unsichtbar; Ablauf und Eigenheiten in `MPO.selectOption` (3. Gemeinsamer Code).
- Nur die Tagesauswahl oben rechts (Behälter `justify-end`): Der Tab „Übersicht“ im RPT hat im Feld „Tage“ eine
  zweite Tagesauswahl, die keinen Knopf bekommt (vom Nutzer am 2026-12-03 so entschieden).
- Einstellung: `events_today` (Checkbox, Standard an), Gruppe „Events“. Spec: Issue #8.
- Zustand: fertig, getestet (smoke, behaviour). Live geprüft am 2026-12-03 in Chrome (Build als Seitenscript,
  Quartals-Event mit 92 Subtagen, je 00:00 bis 24:00):
  - RPT direkt geladen: Rückweg über die Liste, Zustand von „unbekannt“ auf „ausgewählt“; nach „vor“ aktiv, Klick
    springt zurück auf den heutigen Subtag (`dayId` zieht mit), Liste dabei nie sichtbar.
  - RPT per Navigation in der App erreicht: Subtage mitgelesen (`XMLHttpRequest`), Liste nicht aufgeklappt.
  - RPT alle acht Tabs der Event-Seite: genau ein Knopf oben rechts.
  - MPO direkt geladen und per Navigation in der App: Rückweg bzw. Mitlesen über `fetch`, Sprung vom Subtag
    „Tag 65“ auf „Tag 64“, Liste danach zu und nie sichtbar.
  - Gesperrter Knopf: Unter der Maus liegt der Rahmen mit dem Tooltip (Treffertest), Deckkraft 0,6 wie gesperrte
    PrimeNG-Knöpfe, Höhe und Farbe wie die Pfeilknöpfe (RPT und MPO).
  Nach dem Umbau auf `MPO.selectOption` am 2026-12-03 erneut live: RPT direkt geladen (Rückweg, Sprung) und MPO per
  Navigation in der App (Mitlesen, Sprung), Liste nie sichtbar, gesperrter Knopf blasser mit Tooltip am Rahmen.
  Nicht live gesehen: Zustand „gehört nicht zum Event“ (kein passendes Event zur Hand; im Verhaltenstest geprüft),
  Subtage, die nicht um Mitternacht beginnen (im Verhaltenstest), das Aussehen als Bild und in dunkler Darstellung
  (Tab zeichnete nicht).

## 3. Gemeinsamer Code

Siehe `docs/architecture.md`, Abschnitt „Das MPO-Objekt“: `el`, `observe`, `waitFor`, `route`, `api`, `readAlong`,
`store`, `settings`, `selectOption`.

`MPO.selectOption(sel, choose, opts)` (`core/select.js`) bedient eine PrimeNG-Auswahl des Portals unsichtbar wie von
Hand: aufklappen, nach der Einblend-Animation den Eintrag anklicken, den `choose(options)` zurückgibt (oder nur
lesen und wieder zuklappen), Fokus zurück. Solange ist die Liste unsichtbar (`html.mpo-addons-select-busy`), bis das
Portal sie entfernt hat (höchstens 5 s). Ist die Auswahl von Hand offen oder läuft schon ein Lauf, startet sie
nicht (Rückgabe `false`). Die live gefundenen Eigenheiten von PrimeNG (Fokus und Scrollen, Liste über
`aria-controls`, Klick erst nach der Animation, kurzes Nachhängen von `aria-expanded` in MPO, spätes Ausblenden nach
dem Nachladen) stehen im Kopf von `core/select.js`. Genutzt von K3 und E1.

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
| `/rpt/api/me` | GET | D2 | Rechte (`divisionRoles`), nur nach Klick auf „Berechnen“ und nur, wenn nicht mitgelesen; einmal je Seitenladen |

Nur mitgelesen, wenn das Portal selbst sie aufruft (kein eigener Request):

| Endpunkt | Methode | Modul | Zweck |
|---|---|---|---|
| `/mpo/api/servicegateway/courses/withinRange` | POST | K2 | Antwort der Portal-Suche auf „Kurse suchen“ (Array, alle geladenen Kurse auf einmal) |
| `/mpo/api/servicegateway/courses/forLoggedInUser` | POST | K2 | Liste von „Meine Kurse“, zusätzlich `assignmentState`, `isCompletedRegistration`, `isRequestedRegistration` |
| `/rpt/api/shift/self?from&to` | GET | D2 | Dienste der angemeldeten Person (Meine Dienste), je Dienst `normUnitsOfEvent` |
| `/rpt/api/shift/employee/{id}?from&to` | GET | D2 | Dienste der gewählten Mitarbeiter*in (MA-Dienste), gleiche Form |
| `/rpt/api/normunitofevent/ids` | POST | D2 | Eltern-Einheiten zu den geladenen Diensten (im RPT mit `/` am Ende) |
| `/rpt/api/eventday/ids/invisible` | POST | D2 | nicht sichtbare Eventtage zu den geladenen Diensten (nur Meine Dienste) |
| `/rpt/api/me` | GET | D2 | Rechte der angemeldeten Person (Meine Dienste bei jedem Aufbau der Ansicht, RPT beim Start der App) |
| `/rpt/api/event/{id}` (MPO mit `?personnelCapacityOnly=true`) | GET | E1 | Event mit seinen Subtagen (`days`: `position`, `startTime`, `endTime`) |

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
| `niu_list_link` | Checkbox | an | K4 |
| `niu_base` | Auswahl | `https://niu.wrk.at` | K1, K4 |
| `courses_search` | Checkbox | an | K2 |
| `courses_rows` | Auswahl (0 = Portal-Standard, 20, 50, 100) | 20 | K3 |
| `duties_stats_hide_empty` | Checkbox | an | D1 |
| `duties_colleagues` | Checkbox | an | D2 |
| `duties_page_scroll` | Checkbox | an | D3 |
| `events_today` | Checkbox | an | E1 |

Speicher: GM-Storage des Userscript-Managers, Werte als JSON; daneben `session_last_check` (Zeitstempel, A1),
`duties_colleagues_sort` (Sortierung der Tabelle in D2, `duties` oder `hours`) und `duties_colleagues_chart`
(Ansicht in D2, `pie` oder `bars`), alle ohne Eintrag im Dialog.

## 7. Tests

`test/smoke.js` (Login-Portal, MPO-Start, Kursdetails, Kurssuche, Meine Kurse, RPT, MA-Dienste, Meine Dienste,
Event-Seite in RPT und MPO, Keycloak-Login) und `test/behaviour.js`, das die Testteile in `test/behaviour/` laufen lässt, je Funktion eine Datei
mit dem Rahmen aus `test/harness.js` (Kern und Module A1, A2, A3, K1, K2, K3, D1, D2, D3, E1 mit fetch-Attrappen; für K3
eine Attrappe der PrimeNG-Auswahl, für D2 eine Attrappe des Portals, die Dienste, Eltern-Einheiten, Rechte, nicht
sichtbare Eventtage und Besetzungen beantwortet (Fehler auch nur für die ersten Versuche), Abfragen aufzeichnet und für MA-Dienste `XMLHttpRequest` der Seite ersetzt). Fixtures für die
Kursliste: `pages.courseList`, `pages.courseRows`, `pages.courses`; für die Dienste: `pages.rptDuties`,
`pages.mpoDuties` (mit den Bereichen „Filter“ und „Statistik“ und dem Knopf „Daten neu laden“), `pages.dutyStats`,
`pages.dutyStatsRender` (ersetzt die Zeilen, wie Angular es beim Filtern tut), `pages.statsWrap`, `pages.duties`
(erfundene Dienste, Eltern-Einheiten und Besetzungen für D2, je Filter ein abweichender Dienst; mit `crowd` bis zu
fünf weitere Kolleg*innen für „Weitere“, die Sortierung, Kreis und Balken), `pages.pager`
(Blätterleiste) und `pages.filterBox` (ein Filterfeld; die Bedienung einer Auswahlliste spielt der D2-Test nach); für
E1 `pages.rptEvent`, `pages.mpoEvent` (Tagesauswahl, im RPT zusätzlich die im Feld „Tage“) und `pages.eventResponse`
(erfundene Subtage); der E1-Test hält die Uhr fest, löst die Minutenprüfung von Hand aus und spielt das Auswahlfeld
nach (auch die Verzögerung von MPO). Ablauf in CLAUDE.md. Beide Testläufe enden rot statt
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
- D2, live gesehen wurden gesperrte Zeilen ohne Eltern-Einheit (beide Seiten) und mit nur Leserecht (MA-Dienste).
  Nur aus dem Code des Portals und den Tests: ein nicht sichtbarer Eventtag und eine Zeile ohne passende Rolle in
  Meine Dienste, Wiederholung und Hinweise bei gescheiterten Abfragen, die Filter in der schmalen Ansicht von Meine
  Dienste.
- D3: schmale Ansicht von Meine Dienste nur als Näherung im breiten Fenster geprüft, nicht in einem schmalen Fenster
  oder am Handy; dunkle Darstellung nicht angesehen. Hängt an den Klassen `layout-content-wrapper-inside`,
  `layout-content`, `p-datatable-flex-scrollable`, `overflow-scroll` und den Komponenten `app-employee-shifts`,
  `app-mpo-employee-shifts`: Ändert das Portal sie, scrollt es wieder wie vorher.
- D2, live ungeprüft: die echte dunkle Darstellung des Portals, ein wirklich schmales Fenster bzw. Handy (dort rollt
  die Tabelle, vor allem mit Balken, vermutlich waagrecht im Bereich), der Lauf als installiertes Userscript (Zugriff auf `XMLHttpRequest` der
  Seite über `unsafeWindow`) und Firefox (`exportFunction`, `wrappedJSObject`). Kann nicht mitgelesen werden, bleibt
  nur der Hinweis im Bereich.
- D2: hängt am Titel „Statistik…“ des Portal-Bereichs, am Symbol `.pi-refresh` für „Daten neu laden“ und an den
  Feldnamen der Antworten (siehe D2). Ändert das Portal sie, fehlt der Bereich oder er zeigt den Hinweis.
- D2: Das Lesen der Filter hängt an PrimeNG (`p-multiselect`, `.p-multiselect-label`, `p-multiselect-label-empty`,
  `li[role=option]` mit `aria-selected`, Text „n Einträge ausgewählt“) und an den Beschriftungen der Felder. Ändert
  sich das, steht der Hinweis „Filter lassen sich nicht sicher lesen“ oder die Selbstprüfung schlägt an; falsche
  Zahlen erscheinen nicht, solange es eine Blätterleiste (`p-paginator`) gibt. Die schmale Ansicht von Meine Dienste
  hat keine; dort bleibt nur das Lesen der Filter selbst als Absicherung. Hat jemand vor dem Einhängen des Bereichs
  zwei oder mehr Werte gewählt, kennt das Modul sie nicht und zeigt den Hinweis (Filter neu wählen hilft).
- D2: Die Regel, welche Dienste Meine Dienste weglässt, hängt an der Uhrzeit der Antwort. Ein Dienst, der zwischen
  Laden und Rechnen endet, zählt bei Portal und Modul gleich (beide entscheiden beim Laden).
- K1: Kursdetails ohne `?id=` (falls es solche Routen gibt) nur über das Feld „Nummer“ geprüft, in echt noch nicht gesehen.
- E1: nur als Seitenscript in Chrome geprüft. Offen: Aussehen als Bild und in dunkler Darstellung (der Tab zeichnete
  beim Live-Test nicht), Lauf als installiertes Userscript, ein Event, zu dem heute nicht gehört, und eines mit
  Subtagen, die nicht um Mitternacht beginnen. Hängt an PrimeNG (`p-select-label`, `aria-controls`,
  `[role=option]`, `.p-select-overlay`, `pi-chevron-left/right`) und am Text „Tag N“ im Auswahlfeld.
