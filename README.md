# MPO-Addons

Userscript mit Erweiterungen für das Portal des Wiener Roten Kreuzes
(`https://portal.wrk.at`: Login-Portal, Mitarbeiter*innenportal MPO, Ressourcenplanungstool RPT).
Läuft mit Tampermonkey, Violentmonkey und der App „Userscripts“ (iPhone, iPad, Mac).

## Installation

Die fertige Datei liegt bei jedem Release unter einer festen Adresse:

    https://github.com/SirFlip/MPO-Addons/releases/latest/download/mpo-addons.user.js

Daneben liegt `mpo-addons.meta.js` (nur der Kopf mit Versionsnummer). Beide Adressen
stehen im Script als `@downloadURL` und `@updateURL`, darüber laufen die automatischen
Updates. Voraussetzung für ein Update ist, dass die `@version` im Release höher ist als
die installierte.

### Desktop: Chrome, Edge, Firefox, Safari mit Tampermonkey

1. Tampermonkey installieren: [Chrome Web Store](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo),
   [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd),
   [Firefox Add-ons](https://addons.mozilla.org/de/firefox/addon/tampermonkey/),
   [Safari App Store](https://apps.apple.com/app/tampermonkey/id1482490089).
2. **Nur Chrome und Edge:** unter `chrome://extensions` bzw. `edge://extensions` den
   **Entwicklermodus** einschalten. Ohne ihn führt Tampermonkey seit Chrome 120
   keine Userscripts aus.
3. Die Adresse oben im Browser öffnen. Tampermonkey zeigt die Installationsseite,
   dort **Installieren** klicken.
4. `https://portal.wrk.at/login/` neu laden. Unten rechts erscheint ein kleines
   Abzeichen „MPO+ x.y.z“, in der Kopfzeile des Login-Portals der Eintrag „⚙ MPO-Addons“.

**Auto-Update:** Tampermonkey prüft die `@updateURL` standardmäßig etwa einmal
täglich und installiert neue Versionen ohne Nachfrage. Einstellen unter
Tampermonkey-Menü → **Dashboard → Einstellungen → Script-Update → Prüfintervall**.
Sofort prüfen: **Dashboard → Hilfsmittel → Nach Script-Updates suchen**.
Violentmonkey funktioniert gleich (Einstellungen → „Auf Updates prüfen“).

### iPhone, iPad und Mac Safari mit „Userscripts“

1. App **Userscripts** von quoid aus dem [App Store](https://apps.apple.com/app/userscripts/id1463298887) laden.
2. Die Erweiterung einschalten: **Einstellungen → Apps → Safari → Erweiterungen → Userscripts** (iOS)
   bzw. **Safari → Einstellungen → Erweiterungen** (Mac). Zugriff auf `portal.wrk.at` erlauben.
3. Die App einmal öffnen und einen Ordner für die Scripts wählen (iCloud-Ordner „Userscripts“ reicht).
4. In Safari die Adresse oben öffnen, das Userscripts-Symbol in der Adressleiste antippen
   und **Install** wählen.
5. Das Portal laden und prüfen, ob das Abzeichen unten rechts erscheint.

**Auto-Update:** Userscripts liest `@updateURL`. Beim Öffnen des Userscripts-Popups in
Safari erscheint ein Hinweis, wenn eine neuere Version vorliegt; ein Tipp auf **Update**
installiert sie.

## Einstellungen

Mehrere Wege, alle führen zum selben Dialog:

- Eintrag **„⚙ MPO-Addons“** in der Kopfzeile des Login-Portals (`/login/`),
- Eintrag **„MPO-Addons“** im Profilmenü von MPO (Klick auf den Namen oben rechts), direkt unter „Einstellungen“,
- Klick auf das Abzeichen **„MPO+“** unten rechts (auf jeder Portal-Seite),
- Tampermonkey-Menü → **MPO-Addons: Einstellungen**, oder direkt
  `https://portal.wrk.at/login/#mpo-addons-settings`.

Die Einstellungen liegen im Speicher des Userscript-Managers und gelten für alle Seiten
unter `portal.wrk.at`. Nach dem Speichern offene Seiten neu laden.

## Funktionen

- **Sitzung:** Die Zeit bis zur automatischen Abmeldung wird beim Öffnen einer Portal-Seite
  auf den gewünschten Wert angehoben (Standard 12 Stunden, der höchste Wert, den das Portal anbietet).
  Nur anheben, nie kürzen; höchstens alle 5 Minuten eine Prüfung.
- **Kurse (MPO):** In den Kursdetails ein Button **„Im NIU öffnen“** neben der Kursnummer,
  der denselben Kurs im NIU aufruft (extern `https://niu.wrk.at` oder intern `http://niu`, einstellbar).
  Über der Kursliste auf „Kurse suchen“ und „Meine Kurse“ eine **Live-Suche**, die beim Tippen alle
  geladenen Kurse nach Titel, Untertitel, Beschreibung und Kursnummer eingrenzt, über alle Listenseiten hinweg.
  Die **Zeilen pro Seite** der Kursliste sind einstellbar (Standard 20 statt der 10 des Portals).
- **Dienste (RPT und MPO):** In der Statistik von „MA-Dienste“ und „Meine Dienste“ verschwinden aus der Tabelle
  „Personalposition“ die Zeilen ohne Dienste (Anzahl 0), die das Portal bei gesetztem Filter stehen lässt.
- **Allgemein:** Abzeichen „MPO+“ unten rechts, abschaltbar.

Details, IDs und Datenquellen aller Funktionen: [FUNKTIONEN.md](FUNKTIONEN.md).

## Entwicklung

```bash
python3 build.py                 # -> dist/mpo-addons.user.js + dist/mpo-addons.meta.js
python3 build.py --test          # -> test/build-test.user.js (mit Test-Hook)
cd test && npm i && node smoke.js && node behaviour.js
```

Quellen liegen in `src/` (Kern in `core/`, Funktionen in `modules/`, Regeln in `manifest.json`).
`dist/` ist eingecheckt und muss zum Quellstand passen. Aufbau und Regeln: [CLAUDE.md](CLAUDE.md).

### Neue Version veröffentlichen

1. `VERSION` in `build.py` hochzählen (sonst erkennen die Clients kein Update).
2. `python3 build.py` und die Tests laufen lassen.
3. Committen, Tag `vX.Y.Z` setzen, pushen.
4. GitHub-Release mit beiden Dateien aus `dist/` anlegen:

       gh release create vX.Y.Z dist/mpo-addons.user.js dist/mpo-addons.meta.js --title "..." --notes "..."

Die Adresse `releases/latest/download/…` zeigt danach automatisch auf das neue Release.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Vorbild für Aufbau und Werkzeuge war
[NIU-Addons](https://github.com/SirFlip/NIU-Addons).
