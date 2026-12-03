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
python3 build.py --test && cd test && npm run lint && node smoke.js && node behaviour.js
```

- `npm run lint`: ESLint über `src/` (ES5-Syntax, kein HTML aus Zeichenketten), Regeln in `test/eslint.config.js`.
- `smoke.js`: lädt den Test-Build in jsdom für mehrere Portal-URLs, prüft welche Module starten und dass nichts wirft.
- `behaviour.js`: Kern und Module mit fetch-Attrappen, je Funktion eine Datei in `test/behaviour/`, gemeinsamer
  Rahmen in `test/harness.js`. Einzelne Teile: `node behaviour.js d2 k2` (Wörter aus den Dateinamen).
  Beide Tests enden rot statt zu hängen, wenn eine Prüfung wirft; die Meldung nennt die letzte Prüfung davor.
- Fixtures in `test/fixtures/pages.js`: anonymisierte Gerüste der Portal-Seiten.

Release: `VERSION` in `build.py` hochzählen, bauen, testen, committen, Tag `vX.Y.Z`, dann

```bash
gh release create vX.Y.Z dist/mpo-addons.user.js dist/mpo-addons.meta.js --title "..." --notes "..."
```

`@updateURL`/`@downloadURL` zeigen fest auf `releases/latest/download/…` von SirFlip/MPO-Addons.

CI: `.github/workflows/ci.yml` baut bei jedem Push, prüft, dass `dist/` zum Quellstand passt, und lässt Lint und beide Tests laufen.

Live-Test: Was vom echten DOM oder von Portal-Antworten abhängt, gilt erst als geprüft, wenn der Build als
Seitenscript im eingeloggten Chrome des Nutzers am Portal gelaufen ist. Ablauf, Schutz vor doppelt laufendem A1 und
Aufräumen: `docs/agents/live-test.md`.

## Architektur

Aufbau des Builds, das `MPO`-Objekt (`el`, `observe`, `waitFor`, `route`, `api`, `readAlong`, `store`, `settings`),
der Vorlauf fürs Mitlesen und das Muster „Ein neues Modul“ samt Vorbildern: `docs/architecture.md`. Vor einem neuen
Modul und vor Änderungen an `src/core/` lesen, nach Änderungen am Kern mitpflegen.

Code-Regeln (ES5 in `src/`, Präfix `mpo-addons-`, kein HTML aus Zeichenketten, Glossar in sichtbaren Texten und Kommentaren):
`CODING_STANDARDS.md`. ES5 und das HTML-Verbot prüft `npm run lint`, der Rest ist Sache des Reviews.

## Repo-spezifische Regeln

- Keine Seitendumps mit Kollegennamen, Dienstnummern, Kursnummern echter Personen oder Kontaktdaten einchecken;
  Fixtures anonymisieren (Namen wie „Test Tina“, Benutzer `t.test`, Kursnummern 2639000x) oder nachfragen.
- `dist/` ist eingecheckt und muss zum Stand von `src/` passen: nach Quelländerungen immer neu bauen.
- Lokal committen, erst nach abgeschlossenen Features pushen; Releases nur auf Ansage.
- Das Portal wird nur gelesen, außer wo eine Funktion ausdrücklich schreibt (derzeit nur A1: PATCH auf `/login/api/session`).

## Agent skills

### Umsetzen und Review

- `implement`: erst committen, dann `code-review` mit dem Ausgangs-Commit als Fixpunkt; Korrekturen aus dem Review
  als eigener Commit. (`code-review` vergleicht Commits und sieht den Arbeitsstand nicht.)
- `tdd`: Nahtstellen, die eine Spec unter „Testing Decisions“ nennt, gelten als abgestimmt.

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
