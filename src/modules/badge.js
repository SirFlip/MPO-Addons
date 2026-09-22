// Modul A0: kleines Abzeichen unten rechts, zeigt dass MPO-Addons aktiv ist, Klick öffnet die Einstellungen.
// Einstellung core_badge ist in core/fields.js definiert.
MPO.settings.get('core_badge').then(function (on) {
  if (!on || window.top !== window.self || document.getElementById('mpo-addons-badge')) return;
  document.body.appendChild(MPO.el('button', {
    id: 'mpo-addons-badge', type: 'button',
    title: 'MPO-Addons ' + MPO.version + ' – Einstellungen öffnen',
    onclick: function () { MPO.settings.open(); }
  }, ['MPO+ ' + MPO.version]));
});
