# MPO-Addons

Userscript, das das Portal des Wiener Roten Kreuzes (`portal.wrk.at`) um Funktionen erweitert.
Dieses Glossar legt fest, wie wir über das Portal und über das Script reden.

## Language

### Das Portal

**Portal**:
Die gesamte Web-Anwendung unter `portal.wrk.at`, bestehend aus Login-Portal, MPO und RPT.
_Avoid_: MPO-Portal, MPO (wenn das Ganze gemeint ist)

**Login-Portal**:
Die Einstiegsseite des Portals unter `/login/`, von der aus man in MPO und RPT gelangt.
_Avoid_: Loginportal, Landing Page, Startseite

**MPO**:
Das Mitarbeiter*innenportal unter `/mpo/`, einer der Teile des Portals.
_Avoid_: Portal (wenn nur dieser Teil gemeint ist)

**RPT**:
Das Ressourcenplanungstool unter `/rpt/`, einer der Teile des Portals.

**NIU**:
Das Vorgängersystem des Portals, über das früher alles verwaltet wurde. Es wird schrittweise durch MPO und RPT abgelöst; manches, etwa Kurse, ist noch in beiden zu sehen. Eine Langform der Abkürzung ist nicht bekannt.
_Avoid_: altes Portal, NIU-Portal, Altsystem

**Portal-Seite**:
Jede Seite unter `portal.wrk.at`, egal in welchem Teil. Die Anmeldeseite bei `id.wrk.at` gehört nicht dazu.

**Sitzungsdauer**:
Die Zeit ohne Aktivität, nach der das Portal automatisch abmeldet. Nicht die Gesamtlänge einer Sitzung.
_Avoid_: Timeout, Lifetime, Sitzungslänge, Abmeldefrist

**Profilmenü**:
Das Menü in MPO, das sich beim Klick auf Avatar oder Namen oben rechts öffnet.
_Avoid_: Seitenmenü, Sidebar

### Kurse

**Kurs**:
Ein Eintrag im Bereich Ausbildung von MPO: meist eine Ausbildungsveranstaltung, beim Anrechnungskurs eine anderswo absolvierte Ausbildung.

**Anrechnungskurs**:
Ein Kurs, der keine Veranstaltung ist, sondern eine anderswo absolvierte Ausbildung anrechnet, zum Beispiel um §-50-Stunden gutzuschreiben.
_Avoid_: Anrechnung (für den Kurs selbst), akkreditierter Kurs

**Kursnummer**:
Die Zahl, die einen Kurs eindeutig bezeichnet; in MPO und im NIU ist sie dieselbe.
_Avoid_: Nr, Nummer, Kurs-ID, CourseID

**Qualifikation**:
Eine Art von Fortbildungsstunden, die ein Kurs gutschreibt, etwa die §-50-Stunden für Rettungssanitäter*innen. Für das Script nur ein Wert, den es anzeigt.

**Kursstatus**:
Der Zustand eines Kurses selbst, wie ihn „Kurse suchen“ zeigt.
_Avoid_: Status (ohne Zusatz, außer als Spaltenüberschrift des Portals)

**Teilnahmestatus**:
Der Stand der eigenen Teilnahme an einem Kurs, wie ihn „Meine Kurse“ zeigt.
_Avoid_: Status (ohne Zusatz), Anmeldestatus

**Wunschmeldung**:
Die Meldung einer Mitarbeiter*in, an einem Kurs teilnehmen zu wollen, solange der Platz noch nicht fix zugeteilt ist.
_Avoid_: Anmeldung, Voranmeldung

**Absolvierter Kurs**:
Ein Kurs, den die angemeldete Person abgeschlossen hat.
_Avoid_: besuchter Kurs, erledigter Kurs

**Kurse suchen**:
Die Seite in MPO, auf der man Kurse nach Kriterien abfragt.

**Meine Kurse**:
Die Seite in MPO mit den Kursen der angemeldeten Person, über Tabs eingeschränkt.

**Kursliste**:
Die Tabelle der Kurse auf „Kurse suchen“ und „Meine Kurse“.
_Avoid_: Trefferliste, Kurstabelle

**Listenseite**:
Ein Abschnitt der Kursliste, von dem immer nur einer angezeigt wird.
_Avoid_: Seite (ohne Zusatz, außer in der Portal-Beschriftung „Zeilen pro Seite“)

**Blätterleiste**:
Die Leiste unter der Kursliste, mit der man zwischen den Listenseiten wechselt und die Zeilenzahl wählt.
_Avoid_: Seitenumbruch, Paginator, Paginierung

**Portal-Suche**:
Die Abfrage, mit der das Portal auf „Kurse suchen“ Kurse nach Kriterien holt.
_Avoid_: Suche (ohne Zusatz), Kurssuche

**Geladene Kurse**:
Alle Kurse, die das Portal für die Kursliste geholt hat, auch die, die nicht auf der angezeigten Listenseite stehen.
_Avoid_: Treffer, Ergebnisse, Trefferliste

**Live-Suche**:
Die Funktion, die die geladenen Kurse beim Tippen auf die passenden eingrenzt.
_Avoid_: Filter, Listenfilter, Kurssuche

**Treffer**:
Ein geladener Kurs, der zur Eingabe in der Live-Suche passt.
_Avoid_: Ergebnis (und „Treffer“ für das, was die Portal-Suche liefert)

**Ersatzmodus**:
Der Zustand der Live-Suche, in dem sie nur die angezeigte Listenseite eingrenzt, weil Mitlesen nicht möglich ist.
_Avoid_: Fallback, DOM-Modus

**Kursdetails**:
Die Seite in MPO, die einen einzelnen Kurs zeigt.

**Titel**:
Die kurze Bezeichnung eines Kurses, wie sie in der Kursliste steht.

**Untertitel**:
Die zweite Zeile unter dem Titel, die die Kursliste nur bei Anrechnungskursen zeigt.

**Beschreibung**:
Der längere Text zu einem Kurs, den die Kursliste nicht zeigt.

### Dienste

**Dienst**:
Eine Zeitspanne, für die eine Mitarbeiter*in auf eine Personalposition eingeteilt ist.
_Avoid_: Schicht, Shift

**MA-Dienste**:
Die Seite im RPT, die die Dienste einer ausgewählten Mitarbeiter*in zeigt.
_Avoid_: Mitarbeiterdienste

**Meine Dienste**:
Die Seite in MPO, die die Dienste der angemeldeten Person zeigt; dieselbe Ansicht wie MA-Dienste.

**Einheit**:
Die Gruppe von Personalpositionen, die gemeinsam einen Auftrag besetzt, etwa die Besatzung eines Fahrzeugs oder ein Trupp.
_Avoid_: Normeinheit (außer als Filterbeschriftung des Portals), Team

**Personalposition**:
Ein Platz in einer Einheit, auf den genau eine Person eingeteilt wird.
_Avoid_: Slot, Stelle

**Besetzung**:
Die Personen, die auf die Personalpositionen einer Einheit eingeteilt sind.
_Avoid_: Besatzung (außer für ein Fahrzeug), Crew, Team

**Kolleg\*in**:
Eine Person, die in derselben Einheit eingeteilt ist wie die Person, deren Dienste gerade angezeigt werden. Gemeint ist der Mensch, nicht die Dienstnummer, unter der er eingeteilt ist.
_Avoid_: Mitarbeiter*in (wenn die gemeinsame Einteilung gemeint ist)

**Gemeinsamer Dienst**:
Ein Dienst, in dem sich die eigene Einteilung mit der einer Kolleg*in zeitlich überschneidet.

**Gemeinsame Stunden**:
Die Dauer der zeitlichen Überschneidung mit einer Kolleg*in, über alle gemeinsamen Dienste summiert.

### Events

**Event**:
Eine geplante Veranstaltung oder ein Dienstplan im RPT, etwa „Rettungsdienst - Q4 - 2026“, der sich über einen Zeitraum aus Subtagen erstreckt.
_Avoid_: Veranstaltung, Dienstplan (für das Event selbst)

**Subtag**:
Ein Tag eines Events mit eigener Zeitspanne und eigener Planung; das Portal zeigt ihn als „Tag 64“.
_Avoid_: Eventtag, Tag (ohne Zusatz)

**Event-Seite**:
Die Seite, die ein einzelnes Event mit einem ausgewählten Subtag zeigt, im RPT und in MPO unter „Events“.

**Tagesauswahl**:
Die Bedienelemente oben rechts auf der Event-Seite, mit denen man den angezeigten Subtag wechselt: zurück, Auswahlfeld, vor.
_Avoid_: Datumsauswahl, Tageswähler

**Heutiger Subtag**:
Der Subtag, in dessen Zeitspanne der jetzige Augenblick fällt.
_Avoid_: heutiger Tag, Tag von heute

### Das Script

**Funktion**:
Eine für Benutzer*innen sichtbare Erweiterung des Portals mit eigener ID (A1, K2 …), beschrieben in `FUNKTIONEN.md`.
_Avoid_: Feature, Addon

**Modul**:
Eine Quelleinheit des Scripts, die auf bestimmten Portal-Seiten startet. Eine Funktion besteht meist aus genau einem Modul, kann aber auch im Kern liegen.
_Avoid_: Script (für ein einzelnes Modul), Plugin

**Kern**:
Der Teil des Scripts, der auf jeder Portal-Seite vorhanden ist und den alle Module benutzen.
_Avoid_: Core, Basis

**Regel**:
Die Zuordnung, auf welchen Portal-Seiten welche Module starten.
_Avoid_: Eintrag, Entry

**Einstellung**:
Eine Wahl der Benutzer*in, die das Verhalten einer Funktion steuert und über alle Portal-Seiten hinweg gilt.
_Avoid_: Option, Feld (für den gespeicherten Wert)

**Einstellungsdialog**:
Das Fenster, das sich über die aktuelle Portal-Seite legt und alle Einstellungen zeigt.
_Avoid_: Einstellungsseite

**Abzeichen**:
Die kleine Markierung „MPO+“ unten rechts, die zeigt, dass das Script läuft.
_Avoid_: Badge

**Mitlesen**:
Eine Antwort verwenden, die das Portal für sich selbst abgerufen hat, ohne selbst abzufragen und ohne etwas zu verändern.
_Avoid_: Abfangen, Abhören, Tap

**Userscript-Manager**:
Die Browser-Erweiterung, die das Script ausführt und seine Einstellungen speichert (Tampermonkey, Violentmonkey, Userscripts).
