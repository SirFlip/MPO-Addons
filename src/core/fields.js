// Alle Einstellungen an einem Ort. Liegt im Kern, damit der Dialog auf jeder Seite
// vollständig ist, auch wenn das zugehörige Modul dort nicht läuft.
// Reihenfolge = Reihenfolge im Dialog. group bündelt Felder unter einer Überschrift.
// Wer ein Modul ergänzt: Feld hier eintragen, im Modul mit MPO.settings.get(key) lesen.
[
  // A0 Abzeichen – modules/badge.js
  { key: 'core_badge', type: 'checkbox', def: true, group: 'Allgemein',
    label: 'Abzeichen „MPO+“ unten rechts anzeigen',
    hint: 'Klick darauf öffnet diese Einstellungen. Ohne Abzeichen: Tampermonkey-Menü, Kopfzeile des Login-Portals oder ' + MPO.settingsUrl },

  // A1 Sitzung – modules/session.js
  { key: 'session_extend', type: 'checkbox', def: true, group: 'Sitzung',
    label: 'Sitzungsdauer automatisch anheben',
    hint: 'Setzt beim Öffnen einer Portal-Seite die Zeit bis zur automatischen Abmeldung auf den Wert unten, falls sie kürzer ist.' },
  { key: 'session_target', type: 'select', def: '43200', group: 'Sitzung',
    label: 'Abmelden nach Inaktivität von mindestens',
    options: [
      { value: '1800', text: '30 Minuten' },
      { value: '3600', text: '1 Stunde' },
      { value: '21600', text: '6 Stunden' },
      { value: '43200', text: '12 Stunden' }
    ] },

  // K1 NIU-Kurslink – modules/niu-kurslink.js
  { key: 'niu_link', type: 'checkbox', def: true, group: 'Kurse',
    label: 'Button „Im NIU öffnen“ in den Kursdetails' },
  // K4 NIU-Symbol in der Kursliste – modules/niu-kurslink.js
  { key: 'niu_list_link', type: 'checkbox', def: true, group: 'Kurse',
    label: 'NIU-Symbol hinter der Kursnummer in der Kursliste' },
  { key: 'niu_base', type: 'select', def: 'https://niu.wrk.at', group: 'Kurse',
    label: 'NIU-Adresse für den Link',
    options: [
      { value: 'https://niu.wrk.at', text: 'https://niu.wrk.at (extern)' },
      { value: 'http://niu', text: 'http://niu (intern)' }
    ] },

  // K2 Live-Suche – modules/kurs-suche.js
  { key: 'courses_search', type: 'checkbox', def: true, group: 'Kurse',
    label: 'Suchfeld über der Kursliste („Kurse suchen“, „Meine Kurse“)',
    hint: 'Filtert beim Tippen alle geladenen Kurse nach Titel, Untertitel, Beschreibung und Nummer, über alle Listenseiten hinweg.' },

  // K3 Zeilen pro Seite – modules/kurs-zeilen.js
  { key: 'courses_rows', type: 'select', def: '20', group: 'Kurse',
    label: 'Zeilen pro Seite in der Kursliste',
    options: [
      { value: '0', text: 'Portal-Standard (10)' },
      { value: '20', text: '20' },
      { value: '50', text: '50' },
      { value: '100', text: '100' }
    ] },

  // D1 Statistik – modules/dienste-statistik.js
  { key: 'duties_stats_hide_empty', type: 'checkbox', def: true, group: 'Dienste',
    label: 'Statistik: Personalpositionen ohne Dienste ausblenden',
    hint: 'Gilt für „MA-Dienste“ und „Meine Dienste“: Zeilen mit Anzahl 0 verschwinden aus der Tabelle „Personalposition“, etwa wenn ein Filter gesetzt ist.' },

  // D2 Kolleg*innen – modules/dienste-kollegen.js
  { key: 'duties_colleagues', type: 'checkbox', def: true, group: 'Dienste',
    label: 'Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste',
    hint: 'Zeigt auf Knopfdruck, mit wem man wie oft und wie lange in derselben Einheit eingeteilt war. Erst „Berechnen“ fragt die Besetzungen ab.' },

  // D3 Seite scrollt – modules/dienste-scroll.js
  { key: 'duties_page_scroll', type: 'checkbox', def: true, group: 'Dienste',
    label: 'MA-Dienste und Meine Dienste: ganze Seite scrollen statt nur der Tabelle',
    hint: 'Die Tabelle wird so lang wie ihre Zeilen, auch wenn Filter, Statistik und Kolleg*innen aufgeklappt sind. Der Tabellenkopf bleibt beim Scrollen oben stehen.' },

  // E1 Heute – modules/events-heute.js
  { key: 'events_today', type: 'checkbox', def: true, group: 'Events',
    label: 'Knopf „Heute“ in der Tagesauswahl von Events',
    hint: 'Springt auf der Event-Seite (RPT und MPO) mit einem Klick auf den heutigen Subtag. Gesperrt, wenn er schon ausgewählt ist oder heute nicht zum Event gehört.' }
].forEach(MPO.settings.define);
