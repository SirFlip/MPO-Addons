// Modul A3: Eintrag „MPO-Addons“ im Profilmenü von MPO (Klick auf Avatar/Namen oben rechts),
// direkt unter „Einstellungen“ (routerlink="/config"). Angular rendert das Menü bei Bedarf neu,
// darum observe() statt einmaligem Einfügen.
(function () {
  var ID = 'mpo-addons-menu-settings';
  if (window.top !== window.self) return;

  MPO.observe('app-sidemenu-links a[routerlink="/config"]', function (configLink) {
    var li = configLink.closest('li');
    if (!li || !li.parentNode) return;
    var next = li.nextElementSibling;
    if (next && next.querySelector('#' + ID)) return;

    var link = MPO.el('a', {
      id: ID, class: configLink.className, href: MPO.settingsUrl,
      title: 'Einstellungen von MPO-Addons ' + MPO.version,
      onclick: function (ev) { ev.preventDefault(); MPO.settings.open(); }
    }, [MPO.el('i', { class: 'pi pi-wrench' }), MPO.el('span', { text: 'MPO-Addons' })]);
    li.parentNode.insertBefore(MPO.el('li', {}, [link]), li.nextSibling);
  });
})();
