// Modul A2: Einstellungs-Link im Login-Portal (https://portal.wrk.at/login/).
// Die Landing Page ist serverseitig gerendert (Bootstrap 4), daher ein normaler Navbar-Eintrag.
(function () {
  var ID = 'mpo-addons-nav-settings';
  if (document.getElementById(ID) || window.top !== window.self) return;

  var link = MPO.el('a', {
    id: ID, class: 'nav-link', href: MPO.settingsUrl, title: 'Einstellungen von MPO-Addons ' + MPO.version,
    onclick: function (ev) { ev.preventDefault(); MPO.settings.open(); }
  }, ['⚙ MPO-Addons']);

  var list = document.querySelector('#navbarSupportedContent ul.navbar-nav, nav ul.navbar-nav');
  if (list) list.appendChild(MPO.el('li', { class: 'nav-item' }, [link]));
  else (document.querySelector('nav') || document.body).appendChild(link);
})();
