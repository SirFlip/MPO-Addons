// Modul D2: Bereich „Kolleg*innen“ in „MA-Dienste“ (RPT) und „Meine Dienste“ (MPO).
// Dritter aufklappbarer Bereich nach „Filter für Personalposition“ und „Statistik“, im Aufbau der Portal-Bereiche.
// „Berechnen“ in der Titelleiste fragt für jede Einheit der gefilterten Dienste die Besetzung ab und zeigt je
// Kolleg*in die gemeinsamen Dienste und Stunden. Ohne Klick stellt das Modul keine Abfrage. Die Übersicht folgt
// den Filtern des Portals und prüft ihre Zahl der Dienste gegen die Blätterleiste. Während des Ladens wird
// „Berechnen“ zu „Abbrechen“; eine gescheiterte Abfrage wird einmal wiederholt. Zeilen, die das Portal auf der Seite
// nicht aufklappen lässt, fragt das Modul nicht ab und nennt ihre Zahl. Die Tabelle zeigt die ersten sechs
// Kolleg*innen mit Farbquadrat, darunter „Weitere“ zum Ausklappen, je Kolleg*in auch die Einheiten; ein Klick auf
// „Dienste“ oder „Stunden“ sortiert um. Daneben ein Ring mit den sechs Farben und Grau für „Weitere“ (selbst als SVG
// gezeichnet), umschaltbar auf Balken als Spalte der Tabelle; Zeile und Stück heben beim Überfahren einander hervor.
// Einstellung duties_colleagues in core/fields.js, gespeicherte Sortierung duties_colleagues_sort und Ansicht
// duties_colleagues_chart (beide ohne Eintrag im Einstellungsdialog). Spec: Issue #2, Tickets #3 (einfache
// Übersicht), #4 (Filter), #5 (Abbrechen, Fehler, nicht einsehbare Dienste), #6 (die ersten sechs, „Weitere“,
// Sortierung, Einheiten) und #7 (Kreis und Balken).
//
// Datenquellen (nur lesend):
// - Dienste: mitgelesen (MPO.readAlong) aus GET …/api/shift/self bzw. …/api/shift/employee/{id}. Je Dienst eine
//   Liste normUnitsOfEvent (Personalpositionen); eine Zeile der Portal-Tabelle ist eine Personalposition eines
//   Dienstes. Das Modul startet deshalb auf allen Seiten von MPO und RPT: Das Portal fragt die Dienste sofort beim
//   Seitenwechsel ab, das Mitlesen muss dann schon laufen. Fehlt die Antwort trotzdem (Seite direkt geladen und das
//   Portal war schneller), löst „Berechnen“ den Knopf „Daten neu laden“ des Portals aus.
// - Eltern-Einheiten: mitgelesen aus POST …/api/normunitofevent/ids; ihr Name ist der Wert des Filters „Normeinheit“.
// - Nicht sichtbare Eventtage (nur Meine Dienste): mitgelesen aus POST …/api/eventday/ids/invisible.
// - Rechte: GET /rpt/api/me (divisionRoles). Meine Dienste fragt sie bei jedem Aufbau der Ansicht ab, das RPT nur
//   beim Start der App: Hat das Modul sie nicht mitgelesen, fragt „Berechnen“ sie einmal je Seitenladen selbst ab;
//   scheitert das, gelten alle Dienstpläne als nicht einsehbar.
// - Besetzung: eigene Abfrage GET /rpt/api/normunitofevent/parent/{parentId}, dieselbe, die das Portal beim
//   Aufklappen einer Zeile stellt. Höchstens vier gleichzeitig, je Einheit höchstens einmal je Seitenladen;
//   das Ergebnis bleibt im Arbeitsspeicher, nichts wird dauerhaft gespeichert.
//
// Am Live-System angesehen (2026-12-03; siehe FUNKTIONEN.md):
// - Die Bereiche des Portals sind p-panel in je einem div.mt-1 im Kopf der Liste (schmale Ansicht von Meine
//   Dienste: über der Kartenliste). Der eigene Bereich nutzt dieselben PrimeNG-Klassen, ist aber kein p-panel.
// - Person in der Besetzung: shiftAssignment.employment.employee (id, firstName, lastName), Dienstnummer in
//   employment.employmentNumber. Die eigenen Personalpositionen in den Diensten tragen dieselbe Einteilung:
//   daraus ergibt sich, wessen Dienste angezeigt werden.
// - Filter (Code des Portals gelesen, live nachgezählt): siehe „Filter des Portals“ unten. Meine Dienste lässt
//   beendete Dienste ohne besetzte Personalposition weg, MA-Dienste nicht. MA-Dienste baut beim Neuladen den
//   Filterbereich neu auf (alle Felder leer), Meine Dienste behält die Filter beim Zeitraumwechsel.
// - Dunkle Darstellung: das Portal setzt die Klasse app-dark am html; die Farben der Plätze sind darum fest und von
//   mittlerer Helligkeit statt an das Thema gebunden.
//   Nur mit app-dark am html (2026-12-03) werden manche Variablen des Portals ungültig: Der Ring nutzt darum keine (Lücken zwischen
//   den Stücken gezeichnet, Schrift in der Textfarbe).
(function () {
  var PATH_RE = /^\/(rpt\/workingtime\/employeeshifts|mpo\/rpt\/mpoemployeeshifts)(\/|$)/i;
  var ID = 'mpo-addons-ko';

  var SHIFTS_RE = /(?:^|\/)api\/shift\/(?:self|employee\/[^\/?#]+)(?:[?#]|$)/i;
  var UNITS_RE = /(?:^|\/)api\/normunitofevent\/ids\/?(?:[?#]|$)/i;
  var ME_RE = /(?:^|\/)api\/me\/?(?:[?#]|$)/i;
  var HIDDEN_RE = /(?:^|\/)api\/eventday\/ids\/invisible\/?(?:[?#]|$)/i;
  var STAFFING_API = '/rpt/api/normunitofevent/parent/';
  var ME_API = '/rpt/api/me';
  var PARALLEL = 4;
  var RUN_TITLE = 'MPO-Addons: fragt die Besetzung jeder Einheit der gefilterten Dienste ab';
  var RELOAD_WAIT = 5000; // so lange darf das Portal nach „Daten neu laden“ brauchen, bis es die Dienste abfragt
  var SORT_KEY = 'duties_colleagues_sort'; // gespeicherte Sortierung: 'duties' oder 'hours'
  var CHART_KEY = 'duties_colleagues_chart'; // gespeicherte Ansicht: 'pie' (Kreis) oder 'bars' (Balken)
  // Plätze mit eigener Farbe; die übrigen stehen unter „Weitere“ und sind grau. Die Farben selbst stehen in
  // css/base.css (Klassen mpo-addons-ko-color-1 bis -6 und -rest setzen --mpo-addons-ko-color).
  var COLORED = 6;

  var open = false;  // aufgeklappt; bleibt über erneutes Rendern und Navigation ohne Neuladen erhalten
  var asked = false; // „Berechnen“ wurde schon einmal gedrückt: ab dann zeigt der Bereich ein Ergebnis
  var ui = null;     // der Bereich, einmal gebaut und bei Bedarf umgehängt

  var shifts = null;   // die mitgelesenen Dienste; null, solange keine gültige Antwort vorliegt
  var loading = 0;     // laufende Abfragen des Portals nach Diensten
  var waiting = null;  // Zeitgeber, solange „Berechnen“ auf Dienste wartet, die das Portal gerade lädt
  var units = {};      // id -> Eltern-Einheit, mitgelesen
  var rights;          // Antwort von rpt/api/me (divisionRoles); undefined: unbekannt, null: nicht zu bekommen
  var asking = false;  // die eigene Abfrage der Rechte läuft
  var hiddenDays = null;   // eventDayId der nicht sichtbaren Eventtage zu den aktuellen Diensten (Meine Dienste); null: unbekannt
  var staffing = {};   // parentId -> Besetzung der Einheit; nur im Arbeitsspeicher
  var failed = {};     // parentId -> true: Abfrage auch in der Wiederholung gescheitert; bis zum nächsten Versuch
  var queue = [];      // Einheiten, deren Besetzung noch abzufragen ist
  var active = 0;      // laufende eigene Abfragen (Besetzungen), auch solche, die ein Abbruch nur noch auslaufen lässt
  var running = false; // ein Laden läuft, von „Berechnen“ bis zum Ende oder bis „Abbrechen“
  var batch = 0;       // Einheiten des laufenden Ladens, für den Fortschritt
  var picks = [];      // [{ box: p-multiselect, on: { Beschriftung: gewählt } }], gesehen in offenen Auswahllisten
  var pending = null;  // Zeitgeber: nach Änderungen im Portal einmal neu zeichnen
  var sortKey = 'duties'; // Spalte, nach der die Tabelle sortiert ist: 'duties' (gemeinsame Dienste) oder 'hours'
  var restOpen = false;   // „Weitere“ ausgeklappt; im Modul, weil update() den Inhalt bei jeder Portal-Änderung neu baut
  var chart = 'pie';      // Ansicht: 'pie' (Ring neben der Tabelle) oder 'bars' (Balkenspalte in der Tabelle)
  var hovered = null;     // Platz ('1' … '6', 'rest') unter der Maus; übersteht das Neuzeichnen wie restOpen
  var centers = {};       // Platz -> Text in der Mitte des Rings, solange er überfahren wird

  function text(e) { return e ? squash(e.textContent) : ''; }
  function inRpt() { return /^\/rpt\//i.test(location.pathname); } // MA-Dienste; sonst Meine Dienste (MPO)

  // ---- Dienste und Eltern-Einheiten mitlesen ---------------------------------------
  var stopReading = MPO.readAlong(function (url, method) {
    if (method === 'GET' && SHIFTS_RE.test(url)) {
      // Schon mit der Abfrage gelten die alten Dienste nicht mehr: Scheitert sie, bleibt keine Übersicht über
      // Dienste stehen, die das Portal nicht mehr zeigt (anderer Zeitraum, andere Mitarbeiter*in).
      loading++;
      shifts = null;
      hiddenDays = null;
      update();
      var mine = /\/shift\/self(?:[?#]|$)/i.test(url);
      return function (list) {
        loading--;
        if (Array.isArray(list)) shifts = mine ? list.filter(listedInMine(Date.now())) : list;
        if (waiting && !loading && !shifts) stopWaiting(); // es bleibt bei einem Versuch, der Bereich sagt es
        settle();
      };
    }
    if (method === 'POST' && UNITS_RE.test(url)) {
      return function (list) {
        if (Array.isArray(list)) list.forEach(function (u) { if (u && u.id) units[u.id] = u; });
        settle();
      };
    }
    // Meine Dienste fragt nach den Diensten, welche ihrer Eventtage nicht sichtbar sind
    if (method === 'POST' && HIDDEN_RE.test(url)) {
      return function (list) {
        hiddenDays = Array.isArray(list) ? list.map(String) : null;
        settle();
      };
    }
    // Rechte: Meine Dienste fragt sie bei jedem Aufbau der Ansicht ab, das RPT nur beim Start der App
    if (method === 'GET' && ME_RE.test(url)) {
      return function (me) {
        if (me && Array.isArray(me.divisionRoles)) { rights = me; update(); }
      };
    }
    return null;
  });

  // Nach den Diensten fragt das Portal die Eltern-Einheiten und (Meine Dienste) die nicht sichtbaren Eventtage ab.
  // Erst mit beiden steht fest, welche Zeilen es aufklappen lässt: Wartet „Berechnen“ auf das Neuladen, rechnet es
  // erst dann (oder nach Ablauf der Wartezeit mit dem, was da ist; Fehlendes gilt als gesperrt).
  function complete() {
    var rpt = inRpt();
    return !!shifts && shifts.every(function (duty) {
      return ((duty && duty.normUnitsOfEvent) || []).every(function (p) {
        return !p || ((!p.parentId || units[p.parentId]) && (rpt || !p.eventDayId || hiddenDays));
      });
    });
  }
  function settle() {
    if (waiting && !loading && complete()) { stopWaiting(); calculate(); return; }
    update();
  }

  // ---- Rechnung ------------------------------------------------------------------
  function employeeOf(position) {
    var a = position && position.shiftAssignment, e = a && a.employment && a.employment.employee;
    return e && e.id ? e : null;
  }

  // Meine Dienste führt einen Dienst nur, wenn eine seiner Personalpositionen besetzt ist oder er noch nicht zu Ende
  // ist (so im Code des Portals, 2026-12-03). MA-Dienste führt alle.
  function listedInMine(time) {
    return function (duty) {
      return ((duty && duty.normUnitsOfEvent) || []).some(function (p) { return p && p.shiftAssignment; }) ||
        Date.parse(duty && duty.endTime) > time;
    };
  }

  // ---- Filter des Portals ------------------------------------------------------------
  // Die Filter wirken im Browser. Das Portal behält von jedem Dienst die Personalpositionen, die zu allen Filtern auf
  // Personalpositionen passen; ist einer davon gesetzt, fällt ein Dienst ohne passende Personalposition weg (auch einer
  // ohne Personalposition). Dienst-Nr. und Bereitschaft prüfen den Dienst selbst. Das Modul tut dasselbe mit den
  // mitgelesenen Diensten und kommt so über alle Listenseiten.
  // Je Filter: Beschriftungen des Feldes (breite und schmale Ansicht), ob er den Dienst (duty) oder die
  // Personalposition prüft, der Wert dort, und bei Ja/Nein-Feldern die Beschriftungen in der Auswahlliste.
  // Pflicht/Optional zeigt in der breiten Ansicht „P“ (optional = false) und „O“ (live gesehen 2026-12-03); „nein“
  // und „ja“ sind die Beschriftungen der Optionen im Code des Portals, ohne die eigene Vorlage der breiten Ansicht.
  function nameOf(o) { return o && o.name; }
  var FILTERS = [
    { labels: ['Dienstplan'], value: function (p) { return p.shiftAssignment && p.shiftAssignment.divisionName; } },
    { labels: ['Dienst-Nr.', 'DienstNr.'], duty: true, value: function (d) { return d.employmentNumber; } },
    { labels: ['Bereitschaft'], duty: true, value: function (d) { return d.standby; }, words: { nein: 'false', ja: 'true' } },
    { labels: ['Event-Name'], value: function (p) { return p.shiftAssignment && p.shiftAssignment.eventName; } },
    { labels: ['Normeinheit', 'Einheit'], value: function (p) { return nameOf(units[p.parentId] && units[p.parentId].baseNormUnit); } },
    { labels: ['Funktion'], value: function (p) { return nameOf(p.baseNormUnit); } },
    { labels: ['Pflicht/Optional', 'P/O'], value: function (p) { return p.optional; },
      words: { P: 'false', O: 'true', nein: 'false', ja: 'true' } },
    { labels: ['Startort'], value: function (p) { return nameOf(p.startLocation); } }
  ];
  var COUNT_RE = /^(\d+) (?:Einträge )?ausgewählt$/;

  function filterFor(label) {
    for (var i = 0; i < FILTERS.length; i++) if (FILTERS[i].labels.indexOf(label) >= 0) return FILTERS[i];
    return null;
  }
  function pickOf(box) {
    for (var i = 0; i < picks.length; i++) if (picks[i].box === box) return picks[i];
    var pick = { box: box, on: {} };
    picks.push(pick);
    return pick;
  }
  // Die gewählten Werte stehen nur in der offenen Auswahlliste (li[role=option], aria-selected); das Feld selbst
  // zeigt ab zwei Werten nur ihre Anzahl. Das Modul merkt sich darum, was es in offenen Listen sieht.
  function notePicks(listView) {
    picks = picks.filter(function (p) { return document.contains(p.box); });
    [].forEach.call(listView.querySelectorAll('p-multiselect'), function (box) {
      var options = box.querySelectorAll('li[role=option]');
      if (!options.length) return;
      var pick = pickOf(box);
      [].forEach.call(options, function (li) { pick.on[text(li)] = li.getAttribute('aria-selected') === 'true'; });
    });
  }
  function filterPanel(listView) {
    var panels = listView.querySelectorAll('p-panel');
    for (var i = 0; i < panels.length; i++) {
      if (/^Filter/.test(text(panels[i].querySelector('.p-panel-header')))) return panels[i];
    }
    return null;
  }
  function labelOf(box, panel) {
    for (var e = box.parentNode; e && e !== panel; e = e.parentNode) {
      for (var c = e.firstElementChild; c; c = c.nextElementSibling) if (c.tagName === 'LABEL') return text(c);
    }
    return '';
  }
  // Die gesetzten Filter als [{ filter, values }] (Werte als Zeichenketten), oder null, wenn sich eine Auswahl nicht
  // sicher lesen lässt. Ein leeres Feld löscht nebenbei, was sich das Modul dazu gemerkt hat: Das Portal leert Felder
  // ohne offene Liste („Filter leeren“), danach gilt das Gemerkte nicht mehr.
  function readFilters(listView) {
    var set = [], panel = listView && filterPanel(listView);
    var boxes = panel ? panel.querySelectorAll('p-multiselect') : [];
    for (var i = 0; i < boxes.length; i++) {
      var box = boxes[i], field = text(box.querySelector('.p-multiselect-label')), pick = pickOf(box);
      if (!field || box.querySelector('.p-multiselect-label-empty')) { pick.on = {}; continue; }
      var seen = Object.keys(pick.on).filter(function (k) { return pick.on[k]; });
      var count = COUNT_RE.exec(field), filter = filterFor(labelOf(box, panel)), values;
      if (count) values = seen.length === +count[1] ? seen : null;
      else if (!seen.length) values = [field]; // ein Wert, der im Feld steht
      else values = seen.slice().sort().join('\n') === field.split(', ').sort().join('\n') ? seen : null;
      if (!filter || !values) return null;
      set.push({ filter: filter, values: values.map(function (v) { return (filter.words && filter.words[v]) || v; }) });
    }
    return set;
  }
  // Leerzeichen zusammengefasst, wie gelesen: Werte aus dem Portal enden mitunter auf ein Leerzeichen (ein
  // Event-Name, gesehen 2026-12-03), die Beschriftung im Feld nicht.
  function squash(s) { return s.replace(/\s+/g, ' ').trim(); }
  function passes(set, item) {
    return set.every(function (s) {
      var value = s.filter.value(item);
      return value !== null && value !== undefined && s.values.indexOf(squash(String(value))) >= 0;
    });
  }
  // Die Dienste, die nach den Filtern übrig sind, je mit ihren übrigen Personalpositionen
  function filtered(list, set) {
    var onDuty = set.filter(function (s) { return s.filter.duty; });
    var onPositions = set.filter(function (s) { return !s.filter.duty; });
    var out = [];
    (list || []).forEach(function (duty) {
      if (!duty || !passes(onDuty, duty)) return;
      var positions = (duty.normUnitsOfEvent || []).filter(function (p) { return p && passes(onPositions, p); });
      if (onPositions.length && !positions.length) return;
      out.push({ duty: duty, positions: positions });
    });
    return out;
  }
  // Blätterleiste des Portals: „… von X Einträgen, (Y insgesamt)“; X und Y zählen Dienste, nicht Zeilen.
  // null ohne Blätterleiste (schmale Ansicht von Meine Dienste), false, wenn sie da ist, aber anders lautet.
  function portalCount(listView) {
    var pager = listView && listView.querySelector('p-paginator');
    if (!pager) return null;
    var m = /von ([\d.]+) Eintr\S*,? \(([\d.]+) insgesamt\)/.exec(text(pager.querySelector('.p-paginator-current')));
    function number(s) { return +s.replace(/\./g, ''); }
    return m ? { shown: number(m[1]), all: number(m[2]) } : false;
  }

  // Lässt das Portal auf dieser Seite die Zeile aufklappen? Nachgebaut nach seinem Code (2026-12-03), live geprüft:
  // Beide Seiten brauchen die Eltern-Einheit (aus normunitofevent/ids). MA-Dienste: ADMIN-Recht an irgendeinem
  // Dienstplan oder 01_DISPONIEREN an dem Dienstplan der Zeile (Name gleich, Groß- und Kleinschreibung egal).
  // Meine Dienste: Eventtag nicht unter den nicht sichtbaren und irgendeine Rolle, deren Name mit dem Namen des
  // Dienstplans beginnt (Groß- und Kleinschreibung egal). Fehlt eine Antwort, gilt die Zeile als gesperrt.
  function lower(s) { return String(s).toLowerCase(); }
  function viewable(p) {
    if (!p.parentId || !units[p.parentId]) return false;
    var plan = p.shiftAssignment && p.shiftAssignment.divisionName;
    var roles = (rights && rights.divisionRoles) || [];
    if (inRpt()) {
      // wie im Portal: ohne Dienstplan gesperrt, auch mit ADMIN
      return !!plan && roles.some(function (r) {
        var can = (r && r.permissions) || [];
        return can.indexOf('ADMIN') >= 0 || (lower(r.name) === lower(plan) && can.indexOf('01_DISPONIEREN') >= 0);
      });
    }
    if (p.eventDayId && (!hiddenDays || hiddenDays.indexOf(String(p.eventDayId)) >= 0)) return false;
    // wie im Portal: ein leerer Name passt auf jede Rolle, ein fehlender wird als „undefined“ verglichen
    return roles.some(function (r) { return r && lower(r.name).indexOf(lower(plan)) === 0; });
  }

  // Eine Zeile der Portal-Tabelle ist eine Personalposition eines Dienstes. Gerechnet wird nur über Zeilen, die das
  // Portal aufklappen lässt; die übrigen zählt locked. Dienste ohne Personalposition haben keine Zeile mit Einheit
  // und zählen nirgends.
  function rowsOf(selected) {
    var rows = [];
    rows.locked = 0;
    rows.lockedStarts = []; // Beginn der Dienste der gesperrten Zeilen (ms), für die Daten im Hinweis
    selected.forEach(function (s) {
      s.positions.forEach(function (p) {
        if (!viewable(p)) { rows.locked++; rows.lockedStarts.push(Date.parse(s.duty.startTime)); return; }
        var a = p.shiftAssignment || {}, person = employeeOf(p);
        var from = Date.parse(a.shiftStartTime || s.duty.startTime), to = Date.parse(a.shiftEndTime || s.duty.endTime);
        if (!(to > from)) return;
        rows.push({ unit: String(p.parentId), from: from, to: to, person: person ? person.id : null });
      });
    });
    return rows;
  }
  // Einheiten der Zeilen ohne Wiederholung, in der Reihenfolge der Zeilen
  function unitsOf(rows) {
    var seen = {}, out = [];
    rows.forEach(function (r) { if (!seen[r.unit]) { seen[r.unit] = true; out.push(r.unit); } });
    return out;
  }
  function missing(rows) {
    return unitsOf(rows).filter(function (id) { return !Object.prototype.hasOwnProperty.call(staffing, id); });
  }
  // Gesamtlänge einander überlappender Zeitspannen [[von, bis], …] in Millisekunden
  function unionLength(spans) {
    var total = 0, end = -Infinity;
    spans.slice().sort(function (a, b) { return a[0] - b[0]; }).forEach(function (s) {
      if (s[1] <= end) return;
      total += s[1] - Math.max(s[0], end);
      end = s[1];
    });
    return total;
  }
  // Name der Einheit wie in der Spalte „Einheit“ des Portals: der Name der Eltern-Einheit
  function unitName(id) {
    var u = units[id];
    return String(nameOf(u && u.baseNormUnit) || (u && u.name) || '?');
  }
  // Je Kolleg*in (employee.id, nicht Dienstnummer): Zeilen mit zeitlicher Überschneidung, deren Dauer und je Name der
  // Einheit die Zahl dieser Zeilen. Ohne die angezeigte Person, unbesetzte Personalpositionen und Material.
  function overview(rows) {
    var shown = {}, people = {}; // shown: employee.id der Person, deren Dienste angezeigt werden
    rows.forEach(function (r) { if (r.person) shown[r.person] = true; });
    rows.forEach(function (r) {
      var spans = {}; // employee.id -> Überschneidungen in dieser Zeile
      (staffing[r.unit] || []).forEach(function (p) {
        var e = employeeOf(p);
        if (!e || shown[e.id] || p.materialAssignment || (p.baseNormUnit && p.baseNormUnit.type === 'm')) return;
        var a = p.shiftAssignment;
        var from = Math.max(r.from, Date.parse(a.shiftStartTime)), to = Math.min(r.to, Date.parse(a.shiftEndTime));
        if (!(to > from)) return;
        var who = people[e.id] || (people[e.id] = { name: [e.lastName, e.firstName].filter(Boolean).join(', '), numbers: [], duties: 0, ms: 0, units: {} });
        var number = a.employment.employmentNumber;
        if (number !== null && number !== undefined && who.numbers.indexOf(number) < 0) who.numbers.push(number);
        (spans[e.id] || (spans[e.id] = [])).push([from, to]);
      });
      Object.keys(spans).forEach(function (id) {
        var who = people[id], name = unitName(r.unit);
        who.duties++;
        who.ms += unionLength(spans[id]);
        who.units[name] = (who.units[name] || 0) + 1;
      });
    });
    return Object.keys(people).map(function (id) { return people[id]; });
  }
  // Nach gemeinsamen Diensten, bei Gleichstand nach Stunden; nach Stunden umgekehrt; zuletzt nach Name, damit die
  // Plätze und damit die Farben bei jedem Neuzeichnen gleich bleiben
  function ranked(people, key) {
    return people.slice().sort(function (a, b) {
      var duties = b.duties - a.duties, ms = b.ms - a.ms;
      return (key === 'hours' ? ms || duties : duties || ms) || compare(a.name, b.name);
    });
  }
  function compare(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  // „RTW (9), KTW (2)“: nach Häufigkeit, bei Gleichstand nach Name; Name und Anzahl bleiben beim Umbruch zusammen
  function unitList(counts) {
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || compare(a, b); })
      .map(function (name) { return name + '\u00a0(' + counts[name] + ')'; }).join(', ');
  }
  // Stunden wie in der Statistik des Portals: zwei Nachkommastellen, Komma, Punkt als Tausendertrennzeichen
  function hours(ms) {
    var parts = (ms / 3600000).toFixed(2).split('.');
    return grouped(parts[0]) + ',' + parts[1];
  }
  // ganze Zahl mit Punkt als Tausendertrennzeichen, wie im Portal
  function grouped(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, '.'); }

  // ---- Besetzungen abfragen ---------------------------------------------------------
  // Nichts läuft: kein Laden, keine auslaufende Abfrage nach „Abbrechen“, kein Warten auf das Portal oder die Rechte
  function idle() { return !running && !active && !waiting && !asking; }

  function pump() {
    while (running && active < PARALLEL && queue.length) fetchStaffing(queue.shift());
    if (running && !queue.length && !active) running = false;
    update();
  }
  // „Abbrechen“: keine weitere Abfrage starten. Laufende enden noch, ihr Ergebnis bleibt im Arbeitsspeicher.
  function cancel() {
    queue = [];
    running = false;
    update();
  }
  // Eine Einheit abfragen, bei Fehler einmal wiederholen (nicht mehr nach „Abbrechen“). Scheitert auch die
  // Wiederholung, gilt die Einheit bis zum nächsten Versuch als gescheitert.
  function fetchStaffing(id) {
    var tries = 0;
    function attempt() {
      tries++;
      return MPO.api(STAFFING_API + encodeURIComponent(id)).then(function (list) {
        if (!Array.isArray(list)) throw new Error('unerwartete Antwort');
        staffing[id] = list;
      });
    }
    active++;
    attempt().then(null, function () {
      if (running) return attempt();
    }).then(null, function (err) {
      MPO.warn('Kolleg*innen: Besetzung konnte nicht geladen werden', err);
      if (tries > 1) failed[id] = true;
    }).then(function () { active--; pump(); });
  }

  // ---- Bereich bauen und anzeigen ------------------------------------------------
  function build() {
    var el = MPO.el;
    var title = el('span', { class: 'font-bold' });
    var progress = el('span', { class: 'mpo-addons-ko-progress', 'aria-live': 'polite' });
    var run = el('button', { type: 'button', class: 'p-button p-component p-button-sm mpo-addons-ko-run', text: 'Berechnen',
      title: RUN_TITLE,
      onclick: function (ev) { ev.stopPropagation(); if (running) cancel(); else calculate(); } });
    // Umschalter „Kreis/Balken“: ein Klick darauf soll nicht zugleich den Bereich umklappen
    function viewButton(key, label, symbol) {
      return el('button', { type: 'button', class: 'p-button p-component p-button-sm p-button-secondary mpo-addons-ko-view',
        'data-mpo-addons-view': key, title: label + ' zeigen', onclick: function (ev) { ev.stopPropagation(); showAs(key); } }, [
        el('span', { class: 'pi ' + symbol + ' mpo-addons-ko-view-icon', 'aria-hidden': 'true' }), label]);
    }
    var views = el('span', { class: 'mpo-addons-ko-views', role: 'group', 'aria-label': 'Ansicht' }, [
      viewButton('pie', 'Kreis', 'pi-chart-pie'), viewButton('bars', 'Balken', 'pi-chart-bar')]);
    var icon = el('span', { class: 'pi pi-plus' });
    var toggle = el('button', { type: 'button', 'aria-controls': ID + '-content',
      class: 'p-panel-toggle-button p-button p-button-icon-only p-button-rounded p-button-secondary p-button-text p-component' }, [icon]);
    // wie im Portal (toggler="header"): ein Klick irgendwo in der Titelleiste klappt um
    var header = el('div', { class: 'p-panel-header mpo-addons-ko-header', onclick: function () { open = !open; update(); } }, [
      title, el('div', { class: 'p-panel-header-actions p-panel-icons-end mpo-addons-ko-actions' }, [progress, views, run, toggle])
    ]);
    var body = el('div', { class: 'p-panel-content mpo-addons-ko-body' });
    // Abstimmung Zeile <-> Kreisstück: ein Zuhörer für den ganzen Inhalt, weil update() Zeilen und Stücke neu baut
    function follow(ev) {
      var at = ev.target && ev.target.closest ? ev.target.closest('[data-mpo-addons-place]') : null;
      highlight(at ? at.getAttribute('data-mpo-addons-place') : null);
    }
    body.addEventListener('mouseover', follow);
    body.addEventListener('focusin', follow);
    body.addEventListener('mouseleave', function () { highlight(null); });
    window.addEventListener('resize', sizeRing);
    // Fokus verlässt den Inhalt (Tastatur): sonst bliebe die Hervorhebung stehen
    body.addEventListener('focusout', function (ev) { if (!body.contains(ev.relatedTarget)) highlight(null); });
    var content = el('div', { class: 'mpo-addons-ko-content', id: ID + '-content', role: 'region' }, [body]);
    var panel = el('div', { class: 'p-panel p-component p-panel-toggleable mpo-addons-ko', id: ID }, [header, content]);
    return { wrap: el('div', { class: 'mpo-addons-ko-wrap' }, [panel]), title: title, progress: progress, run: run, views: views,
      icon: icon, toggle: toggle, content: content, body: body, anchor: null, watch: null, watchView: null };
  }

  // Nur die ersten sechs Plätze bekommen eine Farbe, damit Tabelle und Ring dieselbe Legende haben; der Rest
  // steckt in „Weitere“. Die Farbe hängt als Klasse an der Zeile (setzt --mpo-addons-ko-color), damit Quadrat und
  // Balken sie von dort nehmen, ohne die Farbwerte im Modul zu kennen; das Kreisstück trägt dieselbe Klasse selbst.
  function table(people) {
    var el = MPO.el;
    function cell(kind, value, numeric) {
      return el('td', { class: 'mpo-addons-ko-' + kind + (numeric ? ' mpo-addons-ko-num' : ''), text: String(value) });
    }
    function swatch() { return el('td', { class: 'mpo-addons-ko-swatch-cell' }, [el('span', { class: 'mpo-addons-ko-swatch', 'aria-hidden': 'true' })]); }
    // Balken: bemessen am größten Wert der aktuellen Sortierung (bei „Weitere“ ohne Balken, darum leer)
    var bars = chart === 'bars', most = bars ? Math.max.apply(null, people.map(measure)) : 0;
    function bar(p) {
      if (!bars) return null;
      var share = p && most > 0 ? Math.round(measure(p) / most * 1000) / 10 : 0;
      return el('td', { class: 'mpo-addons-ko-bar-cell', 'aria-hidden': 'true' },
        p ? [el('span', { class: 'mpo-addons-ko-bar', style: 'width:' + share + '%' })] : []);
    }
    function row(p, place) {
      var numbers = p.numbers.slice().sort(function (a, b) { return a - b; }).join(', ');
      var key = placeKey(place);
      return el('tr', { class: 'mpo-addons-ko-person mpo-addons-ko-color-' + key, 'data-mpo-addons-place': key }, [
        swatch(), cell('name', p.name), cell('numbers', numbers), cell('units', unitList(p.units)),
        cell('duties', grouped(p.duties), true), cell('hours', hours(p.ms), true), bar(p)]);
    }
    // Spaltenüberschrift, nach der sortiert werden kann: ein Knopf, aria-sort sagt, ob gerade nach ihr sortiert ist
    function sortable(key, label, hint) {
      var on = sortKey === key;
      return el('th', { class: 'mpo-addons-ko-num', 'aria-sort': on ? 'descending' : 'none' }, [
        el('button', { type: 'button', class: 'mpo-addons-ko-sort' + (on ? ' mpo-addons-ko-sorted' : ''), title: hint + ', absteigend sortieren',
          onclick: function () { sortBy(key); } }, [
          el('span', { class: 'pi pi-sort-amount-down mpo-addons-ko-sort-icon', 'aria-hidden': 'true' }), label])
      ]);
    }
    var top = people.slice(0, COLORED), rest = people.slice(COLORED);
    var body = top.map(row);
    if (rest.length) {
      var sum = summed(rest);
      var flip = el('button', { type: 'button', class: 'mpo-addons-ko-flip', 'aria-expanded': String(restOpen),
        title: restOpen ? 'Weitere Kolleg*innen ausblenden' : 'Weitere Kolleg*innen einblenden' }, [
        el('span', { class: 'pi ' + (restOpen ? 'pi-chevron-down' : 'pi-chevron-right'), 'aria-hidden': 'true' }),
        'Weitere (' + rest.length + ')']);
      // die ganze Zeile klappt um; der Knopf darin ist für Tastatur und Vorleser
      body.push(el('tr', { class: 'mpo-addons-ko-more mpo-addons-ko-color-rest', 'data-mpo-addons-place': 'rest',
        onclick: function () { restOpen = !restOpen; update(); } }, [
        swatch(), el('td', { class: 'mpo-addons-ko-name' }, [flip]), cell('numbers', ''), cell('units', ''),
        cell('duties', grouped(sum.duties), true), cell('hours', hours(sum.ms), true), bar(null)]));
      if (restOpen) rest.forEach(function (p, i) { body.push(row(p, COLORED + i)); });
    }
    return el('table', { class: 'mpo-addons-ko-table' + (bars ? ' mpo-addons-ko-wide' : '') }, [
      el('thead', null, [el('tr', null, [
        el('th', { class: 'mpo-addons-ko-swatch-cell' }), el('th', { text: 'Name' }), el('th', { text: 'DNr.' }),
        el('th', { text: 'Einheiten', title: 'Einheiten der gemeinsamen Dienste, mit Anzahl' }),
        sortable('duties', 'Dienste', 'Gemeinsame Dienste'), sortable('hours', 'Stunden', 'Gemeinsame Stunden'),
        bars ? el('th', { class: 'mpo-addons-ko-bar-cell', 'aria-hidden': 'true' }) : null
      ])]),
      el('tbody', null, body)
    ]);
  }
  // Gemerkt wird ohne Eintrag im Einstellungsdialog: die Wahl fällt in der Tabelle, nicht dort
  function sortBy(key) {
    if (sortKey === key) return;
    sortKey = key;
    MPO.store.set(SORT_KEY, key);
    update();
  }
  function showAs(key) {
    if (chart === key) return;
    chart = key;
    MPO.store.set(CHART_KEY, key);
    update();
  }
  // Wert der aktuellen Sortierung: danach richten sich Kreisstücke und Balken
  function measure(p) { return sortKey === 'hours' ? p.ms : p.duties; }
  function summed(list) {
    var sum = { duties: 0, ms: 0 };
    list.forEach(function (p) { sum.duties += p.duties; sum.ms += p.ms; });
    return sum;
  }
  // Platz 0 … 5 hat eine Farbe ('1' … '6'), alle weiteren gehören zu „Weitere“ ('rest'); so heißen auch die Klassen
  function placeKey(place) { return place < COLORED ? String(place + 1) : 'rest'; }
  function dutiesText(n) { return grouped(n) + (n === 1 ? ' Dienst' : ' Dienste'); }

  // ---- Kreis (Ring) ---------------------------------------------------------------------
  // Selbst gezeichnet als SVG, ohne Bibliothek. Ein Stück je Zeile der eingeklappten Tabelle (die ersten sechs und
  // „Weitere“), im Uhrzeigersinn ab zwölf Uhr, Größe nach dem Wert der aktuellen Sortierung. Keine Prozentwerte: Der
  // Ring ist kein Ganzes (mehrere Kolleg*innen teilen sich dieselben Dienste); die echten Zahlen stehen im Hinweis am
  // Stück und, solange es überfahren wird, in der Mitte.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MID = 100, OUTER = 88, INNER = 56, POP = 6; // in Einheiten der viewBox 0 0 200 200; POP: Hervortreten
  // Lücke zwischen den Stücken (Bogenmaß), gezeichnet statt als Strich in Hintergrundfarbe: Die Farben des Portals
  // sind in der dunklen Darstellung nicht verlässlich zu lesen. Ein Stück schrumpft höchstens auf ein Drittel.
  var GAP = 0.025;
  function svg(tag, attrs, children) {
    var e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    (children || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function point(radius, angle) {
    function round(n) { return Math.round(n * 100) / 100; }
    return round(MID + radius * Math.sin(angle)) + ' ' + round(MID - radius * Math.cos(angle));
  }
  // Ringstück von Winkel a bis b (Bogenmaß, 0 = zwölf Uhr). Ein voller Ring sind zwei Kreise (evenodd), weil ein
  // Bogen mit gleichem Anfang und Ende nichts zeichnet.
  function sector(a, b) {
    if (b - a >= 2 * Math.PI - 1e-9) {
      return ['M', point(OUTER, 0), 'A', OUTER, OUTER, 0, 1, 1, point(OUTER, Math.PI), 'A', OUTER, OUTER, 0, 1, 1, point(OUTER, 0), 'Z',
        'M', point(INNER, 0), 'A', INNER, INNER, 0, 1, 0, point(INNER, Math.PI), 'A', INNER, INNER, 0, 1, 0, point(INNER, 0), 'Z'].join(' ');
    }
    var large = b - a > Math.PI ? 1 : 0;
    return ['M', point(OUTER, a), 'A', OUTER, OUTER, 0, large, 1, point(OUTER, b),
      'L', point(INNER, b), 'A', INNER, INNER, 0, large, 0, point(INNER, a), 'Z'].join(' ');
  }
  function ring(people) {
    var slices = people.slice(0, COLORED).map(function (p, i) {
      return { place: placeKey(i), label: p.name, duties: p.duties, ms: p.ms, value: measure(p) };
    });
    var rest = people.slice(COLORED);
    if (rest.length) {
      var sum = summed(rest);
      slices.push({ place: 'rest', label: 'Weitere (' + rest.length + ')', duties: sum.duties, ms: sum.ms,
        value: measure(sum) });
    }
    var total = slices.reduce(function (n, s) { return n + s.value; }, 0), angle = 0;
    centers = {};
    var paths = slices.map(function (s) {
      var sweep = total ? s.value / total * 2 * Math.PI : 0, middle = angle + sweep / 2;
      var gap = slices.length > 1 ? Math.min(GAP, sweep / 3) / 2 : 0;
      var path = svg('path', { class: 'mpo-addons-ko-slice mpo-addons-ko-color-' + s.place, d: sector(angle + gap, angle + sweep - gap),
        'fill-rule': 'evenodd', 'data-mpo-addons-place': s.place,
        style: '--mpo-addons-ko-dx:' + (POP * Math.sin(middle)).toFixed(2) + 'px;--mpo-addons-ko-dy:' + (-POP * Math.cos(middle)).toFixed(2) + 'px' },
        [svg('title', null, [s.label + ': ' + dutiesText(s.duties) + ', ' + hours(s.ms) + ' Stunden'])]);
      centers[s.place] = [dutiesText(s.duties), hours(s.ms) + ' Stunden'];
      angle += sweep;
      return path;
    });
    centers[''] = [grouped(people.length), people.length === 1 ? 'Kolleg*in' : 'Kolleg*innen'];
    var lines = [svg('text', { x: MID, y: MID - 2, class: 'mpo-addons-ko-center-main', 'text-anchor': 'middle' }, [centers[''][0]]),
      svg('text', { x: MID, y: MID + 18, class: 'mpo-addons-ko-center-sub', 'text-anchor': 'middle' }, [centers[''][1]])];
    return svg('svg', { class: 'mpo-addons-ko-chart', viewBox: '0 0 ' + 2 * MID + ' ' + 2 * MID, role: 'img',
      'aria-label': 'Kreis der Kolleg*innen nach ' + (sortKey === 'hours' ? 'Stunden' : 'Diensten') }, paths.concat(lines));
  }
  // Zeile und Stück desselben Platzes hervorheben; in der Mitte stehen dann dessen Dienste und Stunden
  function highlight(place) {
    hovered = place;
    if (!ui) return;
    [].forEach.call(ui.body.querySelectorAll('[data-mpo-addons-place]'), function (e) {
      e.classList.toggle('mpo-addons-ko-hot', e.getAttribute('data-mpo-addons-place') === place);
    });
    var ringView = ui.body.querySelector('.mpo-addons-ko-chart');
    if (!ringView) return;
    var on = !!place && !!centers[place], lines = ringView.querySelectorAll('text');
    ringView.classList.toggle('mpo-addons-ko-hovering', on);
    lines[0].textContent = centers[on ? place : ''][0];
    lines[1].textContent = centers[on ? place : ''][1];
  }
  // Der Ring ist so hoch wie die Tabelle daneben, aber höchstens so hoch wie der sichtbare Inhalt (33vh, ausgeklappt
  // wird die Tabelle lang) und so breit wie Platz ist; mindestens RING_MIN. Gemessen nach dem Einfügen.
  var RING_MIN = 176;
  function sizeRing() {
    var ringView = ui && ui.body.querySelector('.mpo-addons-ko-chart'), list = ui && ui.body.querySelector('.mpo-addons-ko-table');
    if (!ringView || !list || !list.offsetHeight) return;
    var pad = getComputedStyle(ui.body), room = ui.body.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    var size = Math.max(RING_MIN, Math.min(list.offsetHeight, room, ringView.parentNode.clientWidth));
    ringView.style.width = ringView.style.height = size + 'px';
  }
  // Tabelle mit Ring daneben (bricht bei schmalem Fenster darunter um) oder, bei „Balken“, die Tabelle allein
  function overviewView(people) {
    var list = table(people);
    if (chart === 'bars') return list;
    return MPO.el('div', { class: 'mpo-addons-ko-layout' }, [MPO.el('div', { class: 'mpo-addons-ko-table-wrap' }, [list]), ring(people)]);
  }

  function count(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  // „ (03.11., 17.11.)“: Tage (Ortszeit) aufsteigend, jeder einmal, vollständig; mit Jahr nur, wenn sie in mehr als
  // einem Jahr liegen. Damit lassen sich die nicht berücksichtigten Dienste in der Liste des Portals finden.
  function dayList(times) {
    var dates = times.filter(function (ms) { return isFinite(ms); }).sort(function (a, b) { return a - b; })
      .map(function (ms) { return new Date(ms); });
    if (!dates.length) return '';
    var years = dates[0].getFullYear() !== dates[dates.length - 1].getFullYear();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    var days = [];
    dates.forEach(function (d) {
      var day = two(d.getDate()) + '.' + two(d.getMonth() + 1) + '.' + (years ? d.getFullYear() : '');
      if (days[days.length - 1] !== day) days.push(day);
    });
    return ' (' + days.join(', ') + ')';
  }
  function note(message) { return MPO.el('p', { class: 'mpo-addons-ko-note', text: message }); }

  function view() { return ui && ui.wrap.closest('app-employee-shift-list, lib-mpo-employee-shift-list'); }

  // Was gerade gilt: die gefilterten Dienste, ihre Zeilen und ob sie zur Liste des Portals passen.
  // readable: die Filter ließen sich lesen; fits: die Zahl der Dienste passt zur Blätterleiste (oder es gibt keine).
  function current() {
    var listView = view(), set = readFilters(listView);
    if (!shifts || !set) return { all: shifts, readable: !!set, rows: [] };
    var selected = filtered(shifts, set), portal = portalCount(listView);
    var rows = rowsOf(selected);
    return { all: shifts, readable: true, rows: rows, locked: rows.locked, lockedStarts: rows.lockedStarts, count: selected.length, portal: portal,
      fits: portal === null || (!!portal && portal.shown === selected.length && portal.all === shifts.length) };
  }

  // Der Bereich ist eine Funktion des Zustands: Eine Übersicht steht nur da, wenn für alle Zeilen der gefilterten
  // Dienste die Besetzung vorliegt und ihre Zahl zur Liste des Portals passt. Sonst gäbe es Zahlen, die unvollständig
  // sind oder nicht zur Tabelle passen und trotzdem vollständig aussehen.
  function update() {
    if (!ui) return;
    var el = MPO.el, state = current(), rows = state.fits ? state.rows : [];
    var lost = rows.filter(function (r) { return failed[r.unit]; });          // Zeilen, deren Abfrage scheiterte
    var gaps = missing(rows).filter(function (id) { return !failed[id]; });  // noch nie abgefragt
    ui.title.textContent = 'Kolleg*innen ' + (open ? 'ausblenden' : 'einblenden');
    ui.icon.className = 'pi ' + (open ? 'pi-minus' : 'pi-plus');
    ui.toggle.setAttribute('aria-expanded', String(open));
    ui.content.hidden = !open;
    // Nach einem Abbruch laufen Abfragen noch aus; bis dahin startet „Berechnen“ nichts Neues (höchstens vier zugleich)
    var free = idle();
    ui.run.textContent = running ? 'Abbrechen' : 'Berechnen';
    ui.run.title = running ? 'MPO-Addons: startet keine weiteren Abfragen; schon Geholtes bleibt' : RUN_TITLE;
    ui.run.disabled = !running && !free;
    ui.progress.textContent = running ? (batch - queue.length - active) + ' von ' + batch : '';
    [].forEach.call(ui.views.querySelectorAll('button'), function (b) {
      var on = b.getAttribute('data-mpo-addons-view') === chart;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('p-button-text', !on);
    });

    function again(label, hint) {
      return el('button', { type: 'button', class: 'p-button p-component p-button-sm', text: label, title: hint,
        disabled: !free, onclick: function () { calculate(); } });
    }
    var content = [], result = false; // result: der Bereich zeigt ein Ergebnis, dazu gehören die Hinweise unten
    var shown = false;                // eine Übersicht steht da: nur dann gibt es etwas umzuschalten
    if (!asked || running) content = [];
    else if (asking) content = [note('Die Rechte werden geladen …')];
    else if (waiting || loading) content = [note('Die Dienste werden geladen …')];
    else if (!shifts) content = [note('Die Dienste konnten nicht mitgelesen werden. Im Portal „Daten neu laden“ wählen, danach noch einmal „Berechnen“.')];
    else if (!state.readable) content = [note('Die gewählten Filter lassen sich nicht sicher lesen. Bitte die Filter im Portal leeren und neu wählen.')];
    else if (state.portal === false) content = [note('Die Blätterleiste des Portals lässt sich nicht lesen. Ohne Abgleich mit ihr hier keine Übersicht.')];
    else if (!state.fits) {
      content = [note('Die Zahl der Dienste passt nicht zur Liste des Portals (Bereich ' + state.count + ' von ' + state.all.length +
        ', Portal ' + state.portal.shown + ' von ' + state.portal.all + '). Darum hier keine Übersicht.')];
    } else if (gaps.length) {
      result = true;
      content = [el('div', { class: 'mpo-addons-ko-note' }, [
        el('span', { text: 'Für die gefilterten Dienste fehlen Besetzungen (' + count(gaps.length, 'Einheit', 'Einheiten') + '). ' }),
        again('Nachladen', 'MPO-Addons: fragt nur die fehlenden Besetzungen ab')
      ])];
    } else if (rows.length && lost.length === rows.length) {
      // Alles gescheitert (etwa abgelaufene Sitzung): eine leere Übersicht sähe aus wie „niemand“
      content = [el('div', { class: 'mpo-addons-ko-error', role: 'alert' }, [
        el('span', { text: 'Die Besetzungen konnten nicht geladen werden. Ist die Sitzung abgelaufen, hilft es, die Seite neu zu laden. ' }),
        again('Erneut versuchen', 'MPO-Addons: fragt die Besetzungen noch einmal ab')
      ])];
    } else {
      result = true;
      var kept = rows.filter(function (r) { return !failed[r.unit]; });
      var people = ranked(overview(kept), sortKey);
      shown = people.length > 0;
      if (shown) content = [overviewView(people)];
      else if (kept.length || !state.locked) content = [note('In den gefilterten Diensten war niemand in derselben Einheit eingeteilt.')];
    }
    // Gescheiterte Abfragen neben der Übersicht oder dem Hinweis „fehlen Besetzungen“, und zwar oben: Der Inhalt
    // rollt, ein Hinweis darunter bliebe bei langen Tabellen ungesehen
    if (result && lost.length) {
      content.unshift(el('div', { class: 'mpo-addons-ko-failed', role: 'alert' }, [
        el('span', { text: count(lost.length, 'Dienst konnte', 'Dienste konnten') + ' nicht geladen werden. ' }),
        again('Erneut versuchen', 'MPO-Addons: fragt nur die gescheiterten Besetzungen noch einmal ab')
      ]));
    }
    if (result && state.locked) {
      content.push(el('p', { class: 'mpo-addons-ko-note mpo-addons-ko-locked', text:
        count(state.locked, 'Dienst', 'Dienste') + ' ohne einsehbare Besetzung nicht berücksichtigt' + dayList(state.lockedStarts) + '.' }));
    }
    ui.body.textContent = '';
    content.forEach(function (c) { ui.body.appendChild(c); });
    // Umschalter „Kreis/Balken“ nur, wenn es etwas umzuschalten gibt (nicht bei Hinweisen statt Übersicht)
    ui.views.hidden = !open || !shown;
    sizeRing();
    highlight(hovered);
  }

  // Knopf „Daten neu laden“ des Portals in derselben Ansicht drücken, wie von Hand
  function reloadPortal() {
    var v = view();
    var icon = v && v.querySelector('.pi-refresh');
    var button = icon && icon.closest('button');
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }

  // „Berechnen“: aufklappen und abfragen, was für die gefilterten Dienste noch fehlt. Sind keine Dienste mitgelesen,
  // lädt das Portal sie neu (dabei wird mitgelesen); eine eigene Abfrage der Dienste gibt es nicht.
  function calculate() {
    open = true;
    asked = true;
    if (!idle()) { update(); return; }
    // Ohne Rechte ist unklar, was das Portal aufklappen lässt: einmal je Seitenladen selbst fragen (nur lesend)
    if (rights === undefined) { askRights(); return; }
    if (shifts) {
      var state = current();
      // Passen die Dienste nicht zur Liste des Portals, ist unklar, welche gemeint sind: nichts abfragen
      queue = state.fits ? missing(state.rows) : [];
      queue.forEach(function (id) { delete failed[id]; });
      batch = queue.length;
      running = queue.length > 0;
      pump();
      return;
    }
    // Warten, bevor das Portal neu lädt: Seine Abfrage kann schon im Klick enden (etwa wenn sie sofort scheitert).
    // Fragt das Portal in der Wartezeit gar nicht ab (oder ist nichts mitzulesen), endet das Warten mit einem Hinweis.
    // Läuft die Abfrage nach Ablauf noch, beginnt die Wartezeit neu: Nach den Diensten kann noch auf Eltern-Einheiten
    // und Eventtage gewartet werden, und die kommen nicht immer.
    function waited() {
      if (loading) { waiting = setTimeout(waited, RELOAD_WAIT); return; }
      stopWaiting();
      if (shifts) calculate(); else update();
    }
    waiting = setTimeout(waited, RELOAD_WAIT);
    if (!loading && !reloadPortal()) stopWaiting();
    update();
  }
  function askRights() {
    asking = true;
    update();
    MPO.api(ME_API).then(function (me) {
      if (rights === undefined) rights = me && Array.isArray(me.divisionRoles) ? me : null;
    }, function (err) {
      MPO.warn('Kolleg*innen: Rechte konnten nicht geladen werden, alle Dienstpläne gelten als nicht einsehbar', err);
      if (rights === undefined) rights = null;
    }).then(function () {
      asking = false;
      calculate();
    });
  }
  function stopWaiting() {
    if (waiting) clearTimeout(waiting);
    waiting = null;
  }

  // ---- Einhängen: direkt nach dem Bereich „Statistik“ ------------------------------
  // Das Portal baut seine Bereiche neu auf (andere Mitarbeiter*in, anderer Zeitraum) und entfernt dabei nur die
  // eigenen Elemente. Der Bereich hängt darum an „Statistik“: gibt es den nicht mehr, verschwindet er, kommt ein
  // neuer, wandert er dorthin. Der Bereich selbst bleibt dasselbe Element, sein Zustand geht nicht verloren.
  function statistics() {
    var panels = document.querySelectorAll('p-panel');
    for (var i = 0; i < panels.length; i++) {
      if (/^Statistik/.test(text(panels[i].querySelector('.p-panel-header')))) return panels[i];
    }
    return null;
  }
  function detach() {
    if (!ui) return;
    if (ui.watch) { ui.watch.disconnect(); ui.watch = null; }
    if (ui.watchView) { ui.watchView.disconnect(); ui.watchView = null; }
    if (ui.wrap.parentNode) ui.wrap.parentNode.removeChild(ui.wrap);
    ui.anchor = null;
  }
  function place() {
    var panel = PATH_RE.test(location.pathname) ? statistics() : null;
    if (!panel) { detach(); return; }
    // der Rahmen um den Bereich des Portals (div.mt-1, schmale Ansicht: div.w-full.mt-1), sonst der Bereich selbst
    var framed = panel.parentNode && panel.parentNode.children.length === 1;
    var anchor = framed ? panel.parentNode : panel;
    if (!ui) ui = build();
    if (ui.anchor === anchor && ui.wrap.previousElementSibling === anchor) return;
    detach();
    // gleicher Rahmen wie beim Portal, ohne die Klassen, die Angular selbst verwaltet (ng-…)
    var frame = framed ? anchor.className.split(/\s+/).filter(function (c) { return c && !/^ng-/.test(c); }) : [];
    ui.wrap.className = (frame.length ? frame.join(' ') : 'mt-1') + ' mpo-addons-ko-wrap';
    anchor.parentNode.insertBefore(ui.wrap, anchor.nextSibling);
    ui.anchor = anchor;
    ui.watch = new MutationObserver(place); // Geschwister kommen oder gehen: Platz prüfen
    ui.watch.observe(anchor.parentNode, { childList: true });
    // Filter und Blätterleiste: jede Änderung des Portals in der Ansicht rechnet neu (ohne Abfrage). Eigene Änderungen
    // im Bereich zählen nicht, sonst zeichnete er sich endlos neu.
    var listView = view();
    if (listView) {
      ui.watchView = new MutationObserver(function (records) {
        var outside = records.some(function (r) { return !ui.wrap.contains(r.target); });
        if (!outside) return;
        notePicks(listView);
        if (!pending) pending = setTimeout(function () { pending = null; update(); }, 20);
      });
      ui.watchView.observe(listView, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected'] });
    }
    update();
  }

  Promise.all([MPO.settings.get('duties_colleagues'), MPO.store.get(SORT_KEY, 'duties'), MPO.store.get(CHART_KEY, 'pie')]).then(function (values) {
    var on = values[0];
    if (!on) { stopReading(); return; }
    if (values[1] === 'hours') sortKey = 'hours';
    if (values[2] === 'bars') chart = 'bars';
    var stop = null;
    MPO.route(function () {
      if (PATH_RE.test(location.pathname)) {
        if (!stop) stop = MPO.observe('p-panel', place);
        place();
      } else {
        if (stop) { stop(); stop = null; }
        detach();
        // Die Dienste gehören zur verlassenen Ansicht; bei der Rückkehr lädt das Portal neu. Die Besetzungen bleiben.
        shifts = null;
        stopWaiting();
        queue = [];
        running = false;
      }
    });
  });
})();
