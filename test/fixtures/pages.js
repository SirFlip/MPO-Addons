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

  // Landing Page https://portal.wrk.at/login/ (Bootstrap 4, serverseitig gerendert)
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
  }
};
