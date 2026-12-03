# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Was das Repo ist

Userscript „MPO-Addons“ für `https://portal.wrk.at` (Wiener Rotes Kreuz). Das Portal besteht aus
dem Login-Portal (`/login/`, serverseitig gerendert, Bootstrap 4 + jQuery slim), dem
Mitarbeiter*innenportal MPO (`/mpo/`, Angular-SPA mit PrimeNG, Pfad-Routing, JSON-API unter
`/mpo/api/servicegateway/…`) und dem Ressourcenplanungstool RPT (`/rpt/`). Login läuft über
Keycloak auf `id.wrk.at`; dort darf das Script nichts tun.

Aufbau und Werkzeuge sind von `D:\NIU-Addons` (SirFlip/NIU-Addons) übernommen, aber ohne
Extension-Vorlage: Quellen liegen direkt in `src/`. `FUNKTIONEN.md` beschreibt alle Funktionen mit
IDs (A1, K1 …), Zustand, Datenquellen, Einstellungen. Nach Änderungen an Funktionen die Datei mitpflegen.

## Befehle

```bash
python3 build.py                 # -> dist/mpo-addons.user.js + dist/mpo-addons.meta.js
python3 build.py --test          # -> test/build-test.user.js (mit Test-Hook, nicht ausliefern)
```

Tests (Node liegt unter `C:\Program Files\nodejs`, in Git Bash ggf. `export PATH="$PATH:/c/Program Files/nodejs"`;
einmalig `cd test && npm i`):

```bash
python3 build.py --test && cd test && node smoke.js && node behaviour.js
```

- `smoke.js`: lädt den Test-Build in jsdom für mehrere Portal-URLs, prüft welche Module starten und dass nichts wirft.
- `behaviour.js`: Kern (Storage, Einstellungen, `route`, `observe`, `waitFor`, `api`) und die Module mit fetch-Attrappen.
- Fixtures in `test/fixtures/pages.js`: anonymisierte Gerüste der Portal-Seiten.

Release: `VERSION` in `build.py` hochzählen, bauen, testen, committen, Tag `vX.Y.Z`, dann

```bash
gh release create vX.Y.Z dist/mpo-addons.user.js dist/mpo-addons.meta.js --title "..." --notes "..."
```

`@updateURL`/`@downloadURL` zeigen fest auf `releases/latest/download/…` von SirFlip/MPO-Addons.

CI: `.github/workflows/ci.yml` baut bei jedem Push, prüft, dass `dist/` zum Quellstand passt, und lässt beide Tests laufen.

Live-Test: Was vom echten DOM oder von Portal-Antworten abhängt, gilt erst als geprüft, wenn der Build als
Seitenscript im eingeloggten Chrome des Nutzers am Portal gelaufen ist. Ablauf, Schutz vor doppelt laufendem A1 und
Aufräumen: `docs/agents/live-test.md`.

## Architektur

`build.py` liest `src/manifest.json` und erzeugt eine einzige Datei (eine IIFE, gemeinsamer Scope):

1. `__VERSION`, `__RES` (Bilder aus `src/img/` als data-URIs).
2. **Kern** (`manifest.core`, immer im Scope): `core/util.js` legt das `MPO`-Objekt an, `core/store.js` und
   `core/settings.js` hängen `MPO.store` und `MPO.settings` daran, `core/fields.js` meldet alle Einstellungsfelder an.
3. `__CSS`: CSS-Dateien aus `src/css/` eingebettet (`url(...)` auf Bilder wird inline ersetzt).
4. `__LIBS`: Fremdbibliotheken aus `src/lib/` je in eine Funktion gewickelt, laufen erst, wenn eine Regel sie
   braucht; die Globals aus `manifest.libs[pfad]` werden danach per `__adopt` in den Scope übernommen.
5. `__SCRIPTS`: jedes Modul aus `src/modules/` als Funktion.
6. `__ENTRIES` + `core/dispatch.js`: Regeln aus `manifest.entries` als Regexe. Der Dispatcher läuft beim Laden und
   bei jedem URL-Wechsel (`MPO.route`), startet neu passende Module, jedes Modul höchstens einmal pro Seitenladen.

**Das MPO-Objekt** (`src/core/util.js`), was Module benutzen:

- `MPO.log/warn/error`, `MPO.version`, `MPO.base` (Origin), `MPO.settingsUrl`.
- `MPO.el(tag, attrs, children)`: DOM bauen (`class`, `style`, `text`, `data`, `onclick` …). Kein innerHTML mit Fremddaten.
- `MPO.observe(selector, cb)`: cb für jedes jetzt oder später passende Element, je Element einmal. Rückgabe beendet die Beobachtung.
  Das ist der Standardweg auf Angular-Seiten, weil MPO den DOM laufend neu rendert.
- `MPO.waitFor(selector, {timeout})`: Promise mit Element oder `null`.
- `MPO.route(fn)`: fn(url) sofort und bei jedem URL-Wechsel (Abfrage alle 250 ms, kein Patch von `history`,
  damit es in jeder Sandbox gleich läuft). Rückgabe meldet ab.
- `MPO.api(path, {method, body, headers})`: fetch auf den Origin mit Session-Cookie, JSON rein und raus, wirft bei HTTP-Fehler.
- `MPO.store.get(key, def)/set/remove`: GM.getValue/setValue, Fallback GM_*, Fallback localStorage. Werte als JSON.
- `MPO.settings`: Felder stehen zentral in `core/fields.js` (`{key, type, def, group, label, hint, options}`), damit
  der Dialog auf jeder Seite vollständig ist. Module lesen mit `get(key)` oder `getAll()`; `set`, `open()`/`close()`.
  Der Dialog ist ein Overlay auf jeder Portal-Seite (kein eigener Seitenersatz). Öffnen über Tampermonkey-Menü,
  Abzeichen, Navbar-Link im Login-Portal, Eintrag im MPO-Profilmenü (Avatar oben rechts) oder Hash `#mpo-addons-settings`.

**Ein neues Modul** = Datei in `src/modules/`, Eintrag in `manifest.entries` (Match-Pattern + Script), Einstellungen
in `core/fields.js`, Abschnitt in `FUNKTIONEN.md`, Fixture + Fall in `test/smoke.js` und nach Möglichkeit ein
Verhaltenstest. Muster: `modules/niu-kurslink.js` (SPA-Seite mit `route` + `observe`), `modules/session.js`
(API-Aufruf mit Drosselung), `modules/mpo-menu.js` (in Angular-Menü einhängen), `modules/landing.js`
(serverseitige Seite, einmaliges Einfügen), `modules/kurs-suche.js` (Antwort einer Portal-Abfrage mitlesen statt
selbst abfragen: `fetch` der Seite über `unsafeWindow` umhüllen), `modules/kurs-zeilen.js` (PrimeNG-Auswahl per Klick bedienen).

Modul-Code ist ES5-kompatibel gehalten (var, function), weil der Test-Build per `eval` in jsdom läuft und Userscripts
auf iOS ohne Transpiler laufen. Neuere Syntax ist möglich, wenn alle Ziel-Manager sie können; bisher bewusst nicht genutzt.

## Repo-spezifische Regeln

- Keine Seitendumps mit Kollegennamen, Dienstnummern, Kursnummern echter Personen oder Kontaktdaten einchecken;
  Fixtures anonymisieren (Namen wie „Test Tina“, Benutzer `t.test`, Kursnummern 2639000x) oder nachfragen.
- `dist/` ist eingecheckt und muss zum Stand von `src/` passen: nach Quelländerungen immer neu bauen.
- Lokal committen, erst nach abgeschlossenen Features pushen; Releases nur auf Ansage.
- IDs und Klassen im DOM immer mit `mpo-addons-` bzw. `mpo-` beginnen, damit nichts mit dem Portal kollidiert.
- Das Portal wird nur gelesen, außer wo eine Funktion ausdrücklich schreibt (derzeit nur A1: PATCH auf `/login/api/session`).

## Agent skills

### Issue tracker

Issues und Specs liegen als GitHub Issues in SirFlip/MPO-Addons (`gh`-CLI). Das Repo ist öffentlich: keine
persönlichen Daten in Issues, Kommentaren, PR-Texten, Commit-Messages und Release-Notizen (auch nicht in Screenshots
oder kopierten Portal-Antworten), und fremde Beiträge darauf prüfen. Siehe `docs/agents/issue-tracker.md`, Abschnitt „Privacy“.

### Triage labels

Die fünf Standard-Labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`).
Siehe `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` im Repo-Wurzelverzeichnis legt die Begriffe fest (in Doku, Kommentaren und Issues
verwenden, die unter _Avoid_ genannten Wörter meiden); `docs/adr/` entsteht erst bei Bedarf.
Siehe `docs/agents/domain.md`.
