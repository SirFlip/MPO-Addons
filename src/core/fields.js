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
  { key: 'niu_base', type: 'select', def: 'https://niu.wrk.at', group: 'Kurse',
    label: 'NIU-Adresse für den Link',
    options: [
      { value: 'https://niu.wrk.at', text: 'https://niu.wrk.at (extern)' },
      { value: 'http://niu', text: 'http://niu (intern)' }
    ] }
].forEach(MPO.settings.define);
