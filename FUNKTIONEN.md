# MPO-Addons – Funktionsinventar

Stand: Version 0.2.0 (2026-11-30). IDs: **A** = allgemein (alle Portal-Seiten oder Login-Portal),
**K** = Kurse (MPO Ausbildung), weitere Buchstaben nach Bedarf (**D** Dienste, **R** RPT …).

## 1. Überblick nach Seite

| Seite | URL | Funktionen |
|---|---|---|
| alle Portal-Seiten | `https://portal.wrk.at/*` | A0 Abzeichen + Einstellungen, A1 Sitzung |
| Login-Portal | `/login/` | A2 Navbar-Link zu den Einstellungen |
| MPO, alle Seiten | `/mpo/*` | A3 Menüeintrag „MPO-Addons“ im Profilmenü |
| MPO Kursdetails | `/mpo/training/coursedetails?id=…` | K1 Button „Im NIU öffnen“ |
| MPO Kurse suchen, Meine Kurse | `/mpo/training/courses`, `/mpo/training/mycourses` | K2 Live-Suche in der Kursliste, K3 Zeilen pro Seite |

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

Speicher: GM-Storage des Userscript-Managers, Werte als JSON; `session_last_check` (Zeitstempel) liegt daneben.

## 7. Tests

`test/smoke.js` (Login-Portal, MPO-Start, Kursdetails, Kurssuche, Meine Kurse, RPT, Keycloak-Login) und
`test/behaviour.js` (Kern und Module A1, A2, A3, K1, K2, K3 mit fetch-Attrappen; für K3 eine Attrappe der
PrimeNG-Auswahl). Fixtures für die Kursliste: `pages.courseList`, `pages.courseRows`, `pages.courses`. Ablauf in CLAUDE.md.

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
- K1: Kursdetails ohne `?id=` (falls es solche Routen gibt) nur über das Feld „Nummer“ geprüft, in echt noch nicht gesehen.
