# MPO-Addons – Funktionsinventar

Stand: Version 0.2.1 (2026-12-03). IDs: **A** = allgemein (alle Portal-Seiten oder Login-Portal),
**K** = Kurse (MPO Ausbildung), weitere Buchstaben nach Bedarf (**D** Dienste, **R** RPT …).

## 1. Überblick nach Seite

| Seite | URL | Funktionen |
|---|---|---|
| alle Portal-Seiten | `https://portal.wrk.at/*` | A0 Abzeichen + Einstellungen, A1 Sitzung |
| Login-Portal | `/login/` | A2 Navbar-Link zu den Einstellungen |
| MPO, alle Seiten | `/mpo/*` | A3 Menüeintrag „MPO-Addons“ im Profilmenü |
| MPO Kursdetails | `/mpo/training/coursedetails?id=…` | K1 Button „Im NIU öffnen“ |
| MPO Kurse suchen, Meine Kurse | `/mpo/training/courses`, `/mpo/training/mycourses` | K2 Live-Suche in der Kursliste, K3 Zeilen pro Seite |
| RPT MA-Dienste, MPO Meine Dienste | `/rpt/workingtime/employeeshifts`, `/mpo/rpt/mpoemployeeshifts` | D1 Statistik: Personalpositionen ohne Dienste ausblenden |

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
  (Produktions-Build, kein `ng`). Darum liest das Modul die Antwort der Portal-Suche mit: `fetch` der Seite
  (`unsafeWindow.fetch`, in Firefox per `exportFunction`) wird umhüllt, die Antworten von `courses/withinRange`
  und `courses/forLoggedInUser` werden als Kopie (`clone()`) gelesen. Kein eigener Request, nichts wird verändert.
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
- Einstellung: `courses_search` (Checkbox, Standard an). Aus: kein Suchfeld, `fetch` der Seite wird zurückgesetzt.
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

## 3. Gemeinsamer Code

Siehe CLAUDE.md, Abschnitt „Das MPO-Objekt“: `el`, `observe`, `waitFor`, `route`, `api`, `store`, `settings`.

## 4. Fremdbibliotheken

Keine. Das Portal bringt für Buttons die PrimeNG-Klassen (`p-button …`) und PrimeIcons (`pi pi-…`) mit,
das Login-Portal Bootstrap 4; beides wird nur per Klassenname genutzt.

## 5. Portal-Endpunkte, die im Hintergrund aufgerufen werden

| Endpunkt | Methode | Modul | Zweck |
|---|---|---|---|
| `/login/api/session` | GET, PATCH | A1 | Sitzungsdauer lesen und anheben |

Nur mitgelesen, wenn das Portal selbst sie aufruft (kein eigener Request):

| Endpunkt | Methode | Modul | Zweck |
|---|---|---|---|
| `/mpo/api/servicegateway/courses/withinRange` | POST | K2 | Antwort der Portal-Suche auf „Kurse suchen“ (Array, alle geladenen Kurse auf einmal) |
| `/mpo/api/servicegateway/courses/forLoggedInUser` | POST | K2 | Liste von „Meine Kurse“, zusätzlich `assignmentState`, `isCompletedRegistration`, `isRequestedRegistration` |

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

Speicher: GM-Storage des Userscript-Managers, Werte als JSON; `session_last_check` (Zeitstempel) liegt daneben.

## 7. Tests

`test/smoke.js` (Login-Portal, MPO-Start, Kursdetails, Kurssuche, Meine Kurse, RPT, MA-Dienste, Meine Dienste,
Keycloak-Login) und `test/behaviour.js` (Kern und Module A1, A2, A3, K1, K2, K3, D1 mit fetch-Attrappen; für K3 eine
Attrappe der PrimeNG-Auswahl). Fixtures für die Kursliste: `pages.courseList`, `pages.courseRows`, `pages.courses`;
für die Statistik der Dienste: `pages.rptDuties`, `pages.mpoDuties`, `pages.dutyStats`, `pages.dutyStatsRender`
(ersetzt die Zeilen, wie Angular es beim Filtern tut). Ablauf in CLAUDE.md.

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
- K1: Kursdetails ohne `?id=` (falls es solche Routen gibt) nur über das Feld „Nummer“ geprüft, in echt noch nicht gesehen.
