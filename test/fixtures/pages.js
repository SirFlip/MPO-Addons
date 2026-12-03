// Anonymisierte Seitengerüste des Portals für die Tests. Keine echten Namen, Dienstnummern oder Kontaktdaten.
function mpo(content) {
  return '<app-root><p-toast></p-toast><app-layout><div class="layout-sidebar"><app-sidemenu-links><ul>' +
    '<li><a href="/mpo/rpt/mpoemployeeshifts">Meine Dienste</a></li>' +
    '<li><a href="/mpo/training/courses">Kurse suchen</a></li>' +
    '<li><a href="/mpo/training/mycourses">Meine Kurse</a></li>' +
    '</ul><ul class="flex flex-col gap-1"><li><a routerlink="/config" class="label-small flex gap-2" href="/mpo/config"><i class="pi pi-cog"></i><span>Einstellungen</span></a></li>' +
    '<li><a class="label-small flex gap-2"><i class="pi pi-sign-out"></i><span>Zum Loginportal</span></a></li><p-divider></p-divider>' +
    '<li><a href="https://intranet.example/kb">Knowledge Base</a></li></ul></app-sidemenu-links>' +
    '<app-user-info><p-avatar></p-avatar><span>Test Tina</span><small>t.test</small></app-user-info></div>' +
    '<div class="layout-main"><router-outlet></router-outlet>' + (content || '') + '</div></app-layout></app-root>';
}

function field(label, value) {
  return '<div class="field grid grid-cols-12 gap-4"><label class="col-span-5 md:col-span-4"><strong>' + label + '</strong></label>' +
    '<div class="col-span-7 md:col-span-8">' + value + '</div></div>';
}

// ---- Bereich „Statistik“ auf MA-Dienste (RPT) und Meine Dienste (MPO) ----------------------------------------
// Kein p-table, sondern Zeilen aus div.flex mit einer Zelle je Spalte. view: 'rpt' (MA-Dienste), 'mpo' (Meine
// Dienste, breite Ansicht: Zeilen ohne Dienste lässt das Portal dort selbst leer) oder 'mpo-mobile' (Meine Dienste,
// schmale Ansicht: andere Zellbreiten, Überschrift „Personalpos.“). Alle Namen und Zahlen sind erfunden.
// Zahlenformat des Portals: de-AT, Stunden und Anteil mit zwei Nachkommastellen, Anzahl ganzzahlig.
function num(n, digits) { return n.toFixed(digits).replace('.', ','); }
function statCells(view, cells) {
  var widths = view === 'mpo-mobile' ? ['w-4/12', 'w-3/12', 'w-2/12', 'w-3/12'] : ['w-3/12', 'w-3/12', 'w-3/12', 'w-3/12'];
  return cells.map(function (c, i) {
    var style = /^[\d.,]+$/.test(c) ? ' style="text-align: end; padding-right: 40%;"' : ''; // Zahlen stehen rechtsbündig
    return '<div class="flex flex-col ' + widths[i] + '">' + (c === null ? '' : '<span' + style + '>' + c + '</span>') + '</div>';
  }).join('');
}
function statHead(view, first) {
  return '<div class="flex w-full bottomborder">' + statCells(view, [first + ' ', 'Stunden ', 'Anzahl ', 'Anteil in % ']) + '</div>';
}
// Zeile einer Personalposition: { name, hours, count }
function positionRow(view, p, total) {
  if (view === 'mpo' && !p.count) return '<div class="flex w-full"></div>';
  return '<div class="flex w-full">' + statCells(view, [p.name, num(p.hours, 2), String(p.count), num(total ? p.hours * 100 / total : 0, 2)]) + '</div>';
}
function totals(positions) {
  return positions.reduce(function (t, p) { return { hours: t.hours + p.hours, count: t.count + p.count }; }, { hours: 0, count: 0 });
}
function totalCells(view, positions) {
  var t = totals(positions);
  return statCells(view, ['Gesamt ', num(t.hours, 2), String(t.count), null]);
}
function dutyStats(positions, view) {
  view = view || 'rpt';
  var mobile = view === 'mpo-mobile', gutter = view === 'rpt' ? ' col-nogutter' : '';
  var t = totals(positions);
  // Raster „Dienst“: feste Zeilen, eine 0 ist dort eine Aussage
  var grid = [['Tagdienste', 0, 0], ['Nachtdienste', t.hours, t.count], ['Lange Dienste', t.hours, t.count], ['Mittlere Dienste', 0, 0], ['Kurze Dienste', 0, 0]];
  var sum = [['Dienste Stunden: ', num(t.hours, 2)], ['Dienste Anzahl: ', String(t.count)], ['Auslastung in %: ', '100,00']].map(function (s) {
    return '<div class="flex flex-col ' + (mobile ? 'w-4/12' : 'w-full') + '"><span>' + s[0] + '</span><span>' + s[1] + '</span></div>';
  }).join('');
  var dienst = statHead(view, 'Dienst') + grid.map(function (g) {
    return '<div class="flex ' + (view === 'rpt' ? 'col-span-12' : 'w-full') + '">' + statCells(view, [g[0], num(g[1], 2), String(g[2]), num(g[1] ? 100 : 0, 2)]) + '</div>';
  }).join('') + '<div class="flex w-full topborder"></div>';
  var pos = statHead(view, mobile ? 'Personalpos.' : 'Personalposition') +
    positions.map(function (p) { return positionRow(view, p, t.hours); }).join('') + '<!---->' +
    '<div class="flex ' + (mobile ? 'col-12' : 'w-full') + ' topborder bottomborder">' + totalCells(view, positions) + '</div>';
  var content = mobile
    ? '<div class="flex flex-col"><div class="flex w-full" style="font-weight: bold;">' + sum + '</div>' +
      '<div class="flex flex-col w-full mt-4">' + dienst + '</div><div class="flex flex-col w-full mt-4">' + pos + '</div></div>'
    : '<div class="flex ' + (view === 'rpt' ? 'w-full ' : '') + 'overflow-y-scroll" style="max-height: 33vh;">' +
      '<div class="flex flex-col w-2/12" style="font-weight: bold;">' + sum + '</div>' +
      '<div class="flex flex-col w-4/12' + gutter + '">' + dienst + '</div><div class="flex flex-col w-1/12' + gutter + '"></div>' +
      '<div class="flex flex-col w-4/12' + gutter + '">' + pos + '</div></div>';
  // zugeklappt, wie das Portal beginnt: der Inhalt steht trotzdem im DOM
  return '<div class="' + (mobile ? 'w-full mt-1' : 'mt-1') + '"><p-panel toggler="header" class="p-component p-panel p-panel-toggleable">' +
    '<div class="p-panel-header"><span class="font-bold">Statistik einblenden</span><div class="p-panel-header-actions p-panel-icons-end">' +
    '<button class="p-panel-toggle-button p-button p-component" aria-expanded="false"></button></div></div>' +
    '<div class="p-panel-content-container" role="region" aria-hidden="true"><div class="p-panel-content-wrapper"><div class="p-panel-content">' +
    content + '</div></div></div></p-panel></div>';
}
// Knopf „Daten neu laden“ (Aktualisieren) in der Kopfzeile der Liste
var REFRESH = '<span class="p-input-icon-left"><p-button ptooltip="Daten neu laden" icon="pi pi-refresh" class="mr-2">' +
  '<button type="button" class="p-button p-button-icon-only p-component"><span class="p-button-icon pi pi-refresh"></span></button></p-button></span>';
// Bereich „Filter für Personalposition“, zugeklappt (der Inhalt steht trotzdem im DOM), mit den acht Filterfeldern
// der breiten Ansicht. Jedes Feld ist ein p-multiselect unter einem label; Dienst-Nr. und Bereitschaft stecken wie
// im Portal in einem p-column-filter. Ohne Auswahl zeigt das Feld „empty“; die Auswahlliste (li[role=option]) gibt es
// nur, solange sie offen ist (siehe pickFilter).
var FILTERS = ['Dienstplan', 'Dienst-Nr.', 'Bereitschaft', 'Event-Name', 'Normeinheit', 'Funktion', 'Pflicht/Optional', 'Startort'];
function multiselect() {
  return '<p-multiselect class="p-component p-multiselect"><div class="p-hidden-accessible"><input role="combobox" aria-expanded="false"></div>' +
    '<div class="p-multiselect-label-container"><div class="p-multiselect-label p-multiselect-label-empty">empty</div></div>' +
    '<div class="p-multiselect-dropdown"></div><p-overlay></p-overlay></p-multiselect>';
}
function dutyFilter() {
  var fields = FILTERS.map(function (label) {
    var box = /^(Dienst-Nr\.|Bereitschaft)$/.test(label)
      ? '<p-column-filter><div class="p-datatable-filter p-datatable-inline-filter"><p-column-filter-form-element class="p-datatable-filter-element-container">' +
        multiselect() + '</p-column-filter-form-element></div></p-column-filter>'
      : multiselect();
    return '<div class="flex flex-col col-span-2"><label><span>' + label + '</span></label>' + box + '</div>';
  }).join('');
  return '<div class="mt-1"><p-panel toggler="header" class="p-component p-panel p-panel-toggleable">' +
    '<div class="p-panel-header"><span class="font-bold">Filter für Personalposition einblenden</span><div class="p-panel-header-actions p-panel-icons-end">' +
    '<button class="p-panel-toggle-button p-button p-component" aria-expanded="false"></button></div></div>' +
    '<div class="p-panel-content-container" role="region" aria-hidden="true" style="display: none;"><div class="p-panel-content-wrapper"><div class="p-panel-content">' +
    '<div class="grid grid-cols-12">' + fields + '</div><div><p-button><button type="button" class="p-button">Filter leeren</button></p-button></div>' +
    '</div></div></div></p-panel></div>';
}
// Liste der Dienste (p-table#esTable). Filter und Statistik sitzen in deren Kopf; stats = '' heißt: noch nicht da.
function dutyTable(title, stats) {
  var heads = ['', 'Eb.', 'Ende', 'DP', 'Event/Info', 'Eventtag', 'DNr.', 'BS', 'P/O', 'Funktion', 'Bezeichnung', 'Einheit', 'Startort', 'Link'];
  return '<p-table id="esTable" class="text-ellipsis w-full p-component p-datatable"><div class="p-datatable-header">' +
    '<div class="flex flex-row justify-between"><span class="font-semibold text-2xl">' + title + '</span>' + REFRESH + '</div>' +
    (stats ? dutyFilter() + stats : '') + '</div>' +
    '<div class="p-datatable-table-container"><table class="p-datatable-table"><thead class="p-datatable-thead"><tr>' +
    heads.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody class="p-datatable-tbody"></tbody></table></div></p-table>';
}

// ---- Tagesauswahl der Event-Seite (RPT /rpt/planning/event/detail/{id}, MPO /mpo/rpt/mpoevent/{id}) ------------
// Gerüst live abgenommen (2026-12-03): zurück, Auswahlfeld, vor als Geschwister. Das RPT teilt den Text des
// Auswahlfelds in zwei span („Tag 64“, „ - Do 03.12.2026“), MPO nicht. Die Liste rendert erst beim Aufklappen
// (in den Tests per Attrappe).
function dayPicker(label, rpt) {
  var btn = function (icon) {
    return '<p-button><button class="p-ripple p-button p-button-icon-only p-button-text p-component" type="button">' +
      '<span class="icon p-button-icon pi pi-chevron-' + icon + '"></span></button></p-button>';
  };
  var text = rpt ? '<div><span>' + label.replace(/ - .*/, '') + '</span><span>' + label.replace(/^[^-]*?(?= - )/, '') + '</span></div>'
    : '<span class="items-end m-0">' + label + '</span>';
  return btn('left') + '<p-select class="p-component p-inputwrapper p-select p-inputwrapper-filled">' +
    '<span class="p-select-label" role="combobox" aria-expanded="false">' + text + '</span>' +
    '<div class="p-select-dropdown" role="button" aria-expanded="false"></div><p-overlay></p-overlay></p-select>' + btn('right');
}

module.exports = {
  mpo: mpo,

  // Event-Seite mit Tagesauswahl oben rechts; label wie „Tag 3 - Do 03.12.2026“. Das RPT hat dazu (Tab „Übersicht“)
  // eine zweite Tagesauswahl im Feld „Tage“, die keinen Knopf bekommt.
  rptEvent: function (label) {
    return module.exports.rpt('<app-event-detail><div class="justify-end"><div class="col-span-12 flex items-center justify-end">' +
      dayPicker(label, true) + '</div></div><div class="flex w-full"><span>Tage</span><div class="ml-6">' + dayPicker(label, true) + '</div></div>' +
      '<p-select class="inPlanner p-component p-inputwrapper p-select"><span class="p-select-label">Fixiert</span></p-select></app-event-detail>');
  },
  mpoEvent: function (label) {
    return mpo('<app-mpo-event><div class="flex items-center justify-end px-4">' + dayPicker(label, false) + '</div></app-mpo-event>');
  },
  // Antwort von GET /rpt/api/event/{id}: Subtage ab firstStart (lokale Zeit, ISO ohne Zone), je hours Stunden
  eventResponse: function (id, firstStart, count, hours) {
    var days = [];
    for (var i = 0; i < count; i++) {
      var s = new Date(new Date(firstStart).getTime() + i * hours * 3600000), e = new Date(s.getTime() + hours * 3600000);
      days.push({ id: 'day-' + (i + 1), name: null, position: i + 1, startTime: s.toISOString(), endTime: e.toISOString(), cancelled: false });
    }
    return { id: id, name: 'Testevent', days: days };
  },

  // Rahmen des RPT (Angular-SPA unter /rpt/)
  rpt: function (content) {
    return '<app-root><app-layout><div class="layout-wrapper"><div class="layout-sidebar"><ul>' +
      '<li><a href="/rpt/workingtime/employeeshifts">MA-Dienste</a></li></ul></div>' +
      '<div class="layout-content">' + (content || '') + '</div></div></app-layout></app-root>';
  },

  // MA-Dienste /rpt/workingtime/employeeshifts. Ohne positions: noch keine Mitarbeiter*in gewählt, dann fehlt
  // der Bereich „Statistik“ (der Bereich selbst ist nach dem Template des RPT gebaut, live bestätigt).
  rptDuties: function (positions) {
    return module.exports.rpt('<app-employee-shifts><div class="w-full flex items-center justify-between">' +
      '<p-autocomplete class="p-autocomplete p-component"><input class="p-autocomplete-input" placeholder="Angestellten auswählen"' +
      (positions ? ' value="Test Tina"' : '') + '></p-autocomplete></div>' +
      '<app-employee-shift-list class="mt-2"><app-context><div class="flex w-full"><p-card class="flex p-card"><div class="p-card-body">' +
      '<div class="p-card-content"><div class="w-full h-full">' + dutyTable('MA-Dienste', positions ? dutyStats(positions, 'rpt') : '') +
      '</div></div></div></p-card></div></app-context></app-employee-shift-list></app-employee-shifts>');
  },

  // Meine Dienste /mpo/rpt/mpoemployeeshifts. mobile = true: Ansicht für Fenster bis 990 px Breite, ohne p-table,
  // Filter und Statistik stehen über einer Liste aus Karten.
  mpoDuties: function (positions, mobile) { return mpo(module.exports.mpoDutiesHtml(positions, mobile)); },
  mpoDutiesHtml: function (positions, mobile) {
    return '<app-mpo-employee-shifts><lib-mpo-employee-shift-list><div id="rptMpoLibComponent" class="flex w-full rpt-main">' +
      (mobile ? '<div class="flex flex-col px-2 w-full h-full overflow-scroll">' + dutyStats(positions, 'mpo-mobile') + '</div>'
        : '<p-card class="main w-full h-full p-card p-component"><div class="p-card-body"><div class="p-card-content">' +
          dutyTable('Meine Dienste', dutyStats(positions, 'mpo')) + '</div></div></p-card>') +
      '</div></lib-mpo-employee-shift-list></app-mpo-employee-shifts>';
  },

  dutyStats: dutyStats,

  // Blätterleiste der Dienstliste wie im Portal: „1 bis X von X Einträgen, (Y insgesamt)“. X zählt die Dienste nach
  // den Filtern, Y alle geladenen Dienste.
  pager: function (document, shown, all) {
    var span = document.querySelector('p-paginator .p-paginator-current');
    if (!span) {
      var pager = document.createElement('p-paginator');
      pager.innerHTML = '<div class="p-paginator p-component"><span class="p-paginator-current"></span></div>';
      document.querySelector('p-table#esTable').appendChild(pager);
      span = pager.querySelector('.p-paginator-current');
    }
    span.textContent = (shown ? '1' : '0') + ' bis ' + shown + ' von ' + shown + ' Einträgen, (' + all + ' insgesamt)';
  },
  // Das Auswahlfeld des Filters mit dieser Beschriftung (siehe dutyFilter)
  filterBox: function (document, label) {
    var labels = [].filter.call(document.querySelectorAll('p-panel label'), function (l) { return l.textContent.trim() === label; });
    return labels.length ? labels[0].parentNode.querySelector('p-multiselect') : null;
  },

  // Der Bereich „Statistik“ samt seinem Rahmen (div.mt-1), wie ihn das Portal in den Kopf der Liste hängt
  statsWrap: function (document) {
    var panel = [].filter.call(document.querySelectorAll('p-panel'), function (p) { return /^Statistik/.test(p.querySelector('.p-panel-header').textContent); })[0];
    return panel ? panel.parentNode : null;
  },

  // Kopfzeile, Zeilen und „Gesamt“ der Tabelle „Personalposition“ im Dokument
  positionRows: function (document) {
    var head = [].filter.call(document.querySelectorAll('.bottomborder'), function (h) { return /^Personalpos/.test(h.textContent); })[0];
    var rows = [].slice.call(head.parentNode.children);
    return { head: head, rows: rows.slice(1, -1), total: rows[rows.length - 1] };
  },

  // Das Portal filtert: Angular ersetzt die Zeilen der Tabelle „Personalposition“ durch neue Elemente und setzt
  // in „Gesamt“ nur den Text neu.
  dutyStatsRender: function (document, positions, view) {
    var t = module.exports.positionRows(document), total = totals(positions);
    t.rows.forEach(function (r) { r.parentNode.removeChild(r); });
    var fresh = document.createElement('div');
    fresh.innerHTML = positions.map(function (p) { return positionRow(view || 'rpt', p, total.hours); }).join('');
    var anchor = t.total.previousSibling; // Kommentar, an dem Angular die Zeilen einhängt
    while (fresh.firstChild) t.total.parentNode.insertBefore(fresh.firstChild, anchor);
    var spans = t.total.querySelectorAll('span');
    spans[1].firstChild.data = num(total.hours, 2);
    spans[2].firstChild.data = String(total.count);
  },

  // ---- Antworten des Portals für den Bereich „Kolleg*innen“ (D2), alles erfunden -------------------------------
  // shifts:  Dienste der angezeigten Person (Test Tina), wie GET /rpt/api/shift/self bzw. shift/employee/{id}
  // parents: die Eltern-Einheiten, wie POST /rpt/api/normunitofevent/ids
  // staffing: Besetzung je Einheit, wie GET /rpt/api/normunitofevent/parent/{parentId}
  // Fünf Einheiten u-1 bis u-5 (mit more = true eine sechste, wie nach einem größeren Zeitraum). Darin:
  // Muster Max mit zwei Dienstnummern, Probe Paula als Ablöse und mit zwei Einteilungen in einer Einheit,
  // Beispiel Bernd einmal vor Dienstbeginn abgelöst und in u-4 über zwei Dienste der Testperson hinweg,
  // Demo Dora mit HTML im Namen; dazu eine unbesetzte Personalposition, Material, ein Dienst ohne Eltern-Einheit
  // und einer ohne Personalposition.
  // crowd (0 bis 5): so viele weitere Kolleg*innen in vier weiteren Diensten u-7 bis u-10, in dieser Reihenfolge
  // Fall Fritz (4 Dienste, 8 h; drei Einheiten heißen gleich „Test-RTW“, eine „Test-KTW“), Gast Gina (1, 10 h),
  // Halt Hugo (1, 3 h), Imbiss Ida (1, 2 h), Jause Jan (2, je eine halbe Stunde). Mit 5 sind es neun Kolleg*innen;
  // nach Diensten und nach Stunden sortiert fallen andere drei unter „Weitere“.
  duties: function (more, crowd) {
    function at(day, time) { return '2026-11-' + day + 'T' + time + ':00+01:00'; }
    function emp(id, first, last) { return { id: id, firstName: first, lastName: last, picture: '' }; }
    var TINA = emp('e-tina', 'Tina', 'Test'), MAX = emp('e-max', 'Max', 'Muster'), PAULA = emp('e-paula', 'Paula', 'Probe'),
      BERND = emp('e-bernd', 'Bernd', 'Beispiel'), DORA = emp('e-dora', 'Dora', 'Demo<i>');
    var seq = 0;
    // Personalposition in der Einheit unit; who = null heißt unbesetzt
    function pos(unit, from, to, who, number) {
      var id = 'p-' + (++seq);
      return { id: id, name: 'Testbezeichnung', optional: false, standby: false, parentId: unit, level: unit ? 1 : 0, startTime: from, endTime: to,
        startLocation: { id: 'l-1', name: 'Testwache' }, eventDayId: 'd-' + (unit || id), baseNormUnit: { id: 'b-p', name: 'Testfunktion', type: 'p' },
        shiftAssignment: who ? { normUnitOfEventId: id, shiftId: 's-' + id, employment: { id: 'm-' + number, employmentNumber: number, employee: who },
          eventId: 'v-1', eventName: 'Testevent', eventDayNumber: '1', divisionName: 'Testdienstplan', shiftStartTime: from, shiftEndTime: to } : null,
        materialAssignment: null };
    }
    // Material trägt im Portal keine Einteilung; hier bekommt es eine, damit sichtbar wird, dass Material nie zählt
    function material(unit, from, to) {
      var m = pos(unit, from, to, emp('e-wagen', 'Eins', 'Testwagen'), 9001);
      m.baseNormUnit = { id: 'b-m', name: 'Testfahrzeug', type: 'm' };
      m.materialAssignment = { id: 'a-' + m.id, material: { id: 'f-1', name: 'Testwagen 1' } };
      return m;
    }
    var shifts = [], staffing = {}, parents = [];
    // Dienst der Testperson von from bis to; others = weitere Personalpositionen derselben Einheit
    function duty(unit, from, to, others) {
      var own = unit === undefined ? null : pos(unit, from, to, TINA, 1000);
      shifts.push({ id: 's-' + (own ? own.id : 'x' + (++seq)), startTime: from, endTime: to, standby: !own, employmentNumber: 1000,
        employeeName: 'Test, Tina', info: '', normUnitsOfEvent: own ? [own] : [] });
      if (!unit) return;
      if (!staffing[unit]) {
        staffing[unit] = [];
        parents.push({ id: unit, name: 'Testeinheit', parentId: null, level: 0, baseNormUnit: { id: 'b-c', name: 'Testeinheit ' + unit, type: 'c' },
          shiftAssignment: null, materialAssignment: null });
      }
      staffing[unit] = staffing[unit].concat([own], others || []);
    }
    duty('u-1', at('02', '07:00'), at('02', '19:00'), [pos('u-1', at('02', '07:00'), at('02', '19:00'), MAX, 2001),
      pos('u-1', at('02', '07:00'), at('02', '19:00'), null), material('u-1', at('02', '07:00'), at('02', '19:00'))]);
    duty('u-2', at('03', '19:00'), at('04', '07:00'), [pos('u-2', at('03', '19:00'), at('04', '01:00'), MAX, 2002),
      pos('u-2', at('04', '01:00'), at('04', '07:00'), PAULA, 3001), pos('u-2', at('03', '13:00'), at('03', '19:00'), BERND, 4001)]);
    duty('u-3', at('05', '08:00'), at('05', '16:00'), [pos('u-3', at('05', '08:00'), at('05', '12:30'), PAULA, 3001),
      pos('u-3', at('05', '12:00'), at('05', '13:00'), PAULA, 3001)]);
    duty(null, at('06', '08:00'), at('06', '16:00'));      // Personalposition ohne Eltern-Einheit
    duty(undefined, at('07', '00:00'), at('07', '23:59')); // Dienst ohne Personalposition
    duty('u-4', at('08', '06:00'), at('08', '12:00'), [pos('u-4', at('08', '06:00'), at('08', '18:00'), BERND, 4001)]);
    duty('u-4', at('08', '12:00'), at('08', '18:00'));
    duty('u-5', at('09', '07:00'), at('09', '19:00'), [pos('u-5', at('09', '07:00'), at('09', '19:00'), MAX, 2001),
      pos('u-5', at('09', '07:00'), at('09', '19:00'), DORA, 5001)]);
    if (more) duty('u-6', at('10', '07:00'), at('10', '19:00'), [pos('u-6', at('10', '07:00'), at('10', '13:00'), MAX, 2001)]);
    if (crowd) {
      var FRITZ = emp('e-fritz', 'Fritz', 'Fall'), GINA = emp('e-gina', 'Gina', 'Gast'), HUGO = emp('e-hugo', 'Hugo', 'Halt'),
        IDA = emp('e-ida', 'Ida', 'Imbiss'), JAN = emp('e-jan', 'Jan', 'Jause');
      var extra = { 'u-7': [], 'u-8': [], 'u-9': [], 'u-10': [] };
      ['u-7', 'u-8', 'u-9', 'u-10'].forEach(function (u, i) {
        extra[u].push(pos(u, at(String(11 + i), '07:00'), at(String(11 + i), '09:00'), FRITZ, 6001));
      });
      function join(index, unit, day, from, to, who, number) {
        if (crowd > index) extra[unit].push(pos(unit, at(day, from), at(day, to), who, number));
      }
      join(1, 'u-7', '11', '07:00', '17:00', GINA, 7001);
      join(2, 'u-8', '12', '07:00', '10:00', HUGO, 7002);
      join(3, 'u-9', '13', '07:00', '09:00', IDA, 7003);
      join(4, 'u-9', '13', '07:00', '07:30', JAN, 7004);
      join(4, 'u-10', '14', '07:00', '07:30', JAN, 7004);
      ['u-7', 'u-8', 'u-9', 'u-10'].forEach(function (u, i) {
        duty(u, at(String(11 + i), '07:00'), at(String(11 + i), '19:00'), extra[u]);
      });
      parents.forEach(function (u) {
        if (/^u-(7|8|9)$/.test(u.id)) u.baseNormUnit.name = 'Test-RTW';
        if (u.id === 'u-10') u.baseNormUnit.name = 'Test-KTW';
      });
    }
    // Werte für die Filter des Portals: je Filter weicht genau ein Dienst ab (Normeinheit: jede Einheit heißt anders,
    // Bereitschaft: nur der Dienst ohne Personalposition)
    function own(i) { return shifts[i].normUnitsOfEvent[0]; }
    own(0).startLocation = { id: 'l-2', name: 'Testwache B' };     // u-1
    own(1).shiftAssignment.eventName = 'Testevent B ';              // u-2; Leerzeichen am Ende wie bei einem Event im Portal
    shifts[2].employmentNumber = 1001;                              // u-3, zweite Dienstnummer der Testperson
    [5, 6].forEach(function (i) {                                   // u-4, beide Dienste
      own(i).baseNormUnit = { id: 'b-q', name: 'Testfunktion B', type: 'p' };
      own(i).optional = true;
    });
    own(7).shiftAssignment.divisionName = 'Testdienstplan B';       // u-5
    // me: Rechte der angemeldeten Person wie GET /rpt/api/me; an beiden Dienstplänen darf sie disponieren, also sperrt
    // das Portal nur die Zeile ohne Eltern-Einheit. invisible: nicht sichtbare Eventtage wie POST
    // /rpt/api/eventday/ids/invisible (Meine Dienste)
    var me = { name: 'tina.test', employeeId: 'e-tina', divisionRoles: [
      { divisionId: 'dv-1', name: 'Testdienstplan', permissions: ['00_LESEN', '01_DISPONIEREN'] },
      { divisionId: 'dv-2', name: 'Testdienstplan B', permissions: ['01_DISPONIEREN'] }] };
    return { shifts: shifts, parents: parents, staffing: staffing, me: me, invisible: [] };
  },

  // Login-Portal https://portal.wrk.at/login/ (Bootstrap 4, serverseitig gerendert)
  landing: function () {
    return '<nav class="navbar navbar-expand-lg navbar-light"><a class="navbar-brand" href="/login/">Loginportal</a>' +
      '<div id="navbarSupportedContent" class="collapse navbar-collapse"><ul class="navbar-nav mr-auto"><li class="nav-item"><a class="nav-link" href="/login/">Übersicht</a></li>' +
      '<li class="nav-item"><a class="nav-link" href="/login/user/change-password">Passwort ändern</a></li></ul>' +
      '<span class="navbar-text">t.test</span><select id="maxInactiveInterval"><option value="1800">30 min</option><option value="3600">1 h</option>' +
      '<option value="21600" selected>6 h</option><option value="43200">12 h</option></select></div></nav>' +
      '<div class="container"><h5 id="appsTitle">Anwendungen</h5><div id="appsContainer">' +
      '<a class="btn" href="/mpo">Mitarbeiter*innenportal</a><a class="btn" href="/rpt">Ressourcenplanungstool</a></div></div>';
  },

  // Startseite von MPO mit der Tabelle "Deine nächsten Kurse"
  mpoStart: function (courses) {
    var rows = (courses || []).map(function (c) {
      return '<tr><td>' + c.nr + '</td><td>' + c.titel + '</td><td>' + c.von + '</td><td>' + c.bis + '</td><td>' + c.ort + '</td><td>' + c.status + '</td></tr>';
    }).join('');
    return mpo('<app-startpage><app-startpagemycourses><p-card><div id="coursesForUser">' +
      '<p-table id="coursesTable"><table><thead><tr><th>Nr</th><th>Titel</th><th>Von</th><th>Bis</th><th>Ort</th><th>Status</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></p-table></div></p-card></app-startpagemycourses></app-startpage>');
  },

  // Kursdetails /mpo/training/coursedetails?id=<nr>: Felder als label/strong + Wertzelle
  courseDetails: function (nr, titel) {
    return field('Nummer', nr) + field('Status', 'Angemeldet') + field('Beginn', '20.10.2026 08:00') +
      field('Ende', '20.10.2026 16:00') + field('Ort', 'ABZ;110') + field('Titel', titel || 'Testkurs');
  },
  courseDetailsHtml: function (nr, titel) {
    return '<div class="card">' + module.exports.courseDetails(nr, titel) + '</div>';
  },

  // Kursliste auf /mpo/training/courses und /mpo/training/mycourses: app-courseview mit PrimeNG-Tabelle.
  // Der tbody ist leer, Angular füllt ihn (im Original je Kurs td.rowHeader direkt im tbody, dann eine tr;
  // das lässt sich nicht als HTML-Text schreiben, der Parser würde eine tr um die Zelle legen: siehe courseRows).
  // tabs: Namen der Tabs von „Meine Kurse“, active: Index des aktiven Tabs.
  courseList: function (tabs, active) {
    var heads = ['', 'Nr', 'Von', 'Bis', 'Ort', 'Kategorie', 'Status', 'Qualifikation', 'Bereich', 'Stunden', ''];
    var tabHtml = tabs ? '<p-tabs><p-tablist>' + tabs.map(function (t, i) {
      return '<p-tab class="p-tab" data-p-active="' + (i === active) + '">' + t + '</p-tab>';
    }).join('') + '</p-tablist></p-tabs>' : '';
    return '<app-courses><p-card><div class="p-card-content">' + tabHtml + // Tab-Zeile direkt im Kartenrahmen, wie im Portal
      '<div><app-courseview _nghost-ng-c1=""><div class="col-span-12" _ngcontent-ng-c1="">' +
      '<p-table class="p-datatable-mycourses p-component p-datatable" _ngcontent-ng-c1=""><div class="p-datatable-table-container">' +
      '<table class="p-datatable-table"><thead class="p-datatable-thead"><tr _ngcontent-ng-c1="">' +
      heads.map(function (h) { return '<th _ngcontent-ng-c1="">' + h + '</th>'; }).join('') +
      '</tr></thead><tbody class="p-datatable-tbody"></tbody></table></div>' +
      '<p-paginator class="p-datatable-paginator-bottom p-component p-paginator"><span class="p-paginator-pages"><button>1</button></span>' +
      '<p-select class="p-paginator-rpp-dropdown p-component p-select p-disabled"><span class="p-select-label" role="combobox" aria-expanded="false" aria-controls="pn_id_1_list">10</span>' +
      '<div class="p-select-dropdown" role="button"></div><p-overlay></p-overlay></p-select></p-paginator>' +
      '</p-table></div></app-courseview></div></div></p-card></app-courses>';
  },

  // Zeilen des Portals für eine Kursliste in den tbody hängen (per DOM, siehe oben).
  courseRows: function (document, courses) {
    var tbody = document.querySelector('app-courseview tbody.p-datatable-tbody');
    tbody.textContent = '';
    courses.forEach(function (c) {
      var head = document.createElement('td');
      head.className = 'rowHeader';
      head.setAttribute('colspan', '8');
      head.innerHTML = '<strong><span class="responsiveContent"><a></a></span></strong>' + (c.isAccreditedCourse ? '<span><br></span>' : '');
      head.querySelector('a').textContent = c.shortName;
      if (c.isAccreditedCourse) head.lastChild.appendChild(document.createTextNode(c.name));
      var tr = document.createElement('tr');
      tr.innerHTML = '<td></td><td><span class="p-column-title">Nr</span><span class="responsiveContent"><a></a></span></td>';
      tr.querySelector('a').textContent = c.id;
      tbody.appendChild(head);
      tbody.appendChild(tr);
    });
    return tbody;
  },

  // Antwort von courses/withinRange, anonymisiert. Mit mine = true die von courses/forLoggedInUser:
  // dieselben Kurse, zusätzlich mit den Feldern zur eigenen Anmeldung.
  courses: function (mine) {
    function c(id, shortName, name, begin, time, extra) {
      var o = { id: id, name: name, shortName: shortName, begin: begin + 'T00:00:00', end: begin + 'T00:00:00',
        beginTime: time, endTime: time === '0 :0 ' ? time : '20:00', longName: id + ' ' + name, location: ['ABZ'],
        state: { value: 'Offen (3/20)', isOpen: true }, courseQualification: [{ id: 1, name: '§50 Wahlthema', hours: '2' }],
        categories: [{ name: 'SAN' }], hours: 2, department: 'EA-SAN', isAccreditedCourse: false };
      Object.keys(extra || {}).forEach(function (k) {
        if (mine || !/^(assignmentState|isCompletedRegistration|isRequestedRegistration)$/.test(k)) o[k] = extra[k];
      });
      return o;
    }
    return [
      c('26390003', 'SAN - Fortbildung - § 50 - Testthema Übung', 'SAN - Fortbildung - § 50 - Testthema Übung', '2026-12-10', '18:00',
        { isCompletedRegistration: true, assignmentState: 'Angemeldet' }),
      c('26390001', 'SAN - Fortbildung - § 50 - BLS-Training', 'Basic Life Support Training mit Beatmungshilfe', '2026-12-02', '18:30',
        { location: ['SanArena', 'ABZ'], courseQualification: [{ id: 1, name: '§50 Wahlthema', hours: '2' }, { id: 2, name: '§47 Fachliche Fortbildung', hours: '' }],
          isCompletedRegistration: false, assignmentState: 'Angemeldet' }),
      c('A2639002', 'SAN-Fortbildung/Übung', 'SAN - Fortbildung - § 52 - Gerätekunde', '2026-12-03', '0 :0 ',
        { isAccreditedCourse: true, location: [], hours: 0, categories: [{ name: 'SAN' }, { name: 'Anrechnungskurs' }],
          isRequestedRegistration: true, isCompletedRegistration: false, assignmentState: 'Storniert' }),
      c('26390004', 'SEF - Ausbildung - Fahrsicherheitstraining', 'Fahrtechnik für Einsatzfahrer*innen, BLS nicht enthalten', '2027-01-07', '06:30',
        { state: { value: 'Warteliste' }, isCompletedRegistration: true, assignmentState: 'Angemeldet' })
    ];
  }
};
