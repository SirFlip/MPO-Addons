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

module.exports = {
  mpo: mpo,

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
