// Verhaltenstests A3: Menüeintrag im Profilmenü von MPO (modules/mpo-menu.js).
// Läuft über behaviour.js (allein: node behaviour.js a3); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

  // ---- Modul A3: Menüeintrag in MPO ------------------------------------------
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]));
  await wait(50);
  let menuLink = w.document.querySelector('#mpo-addons-menu-settings');
  t('mpo-menu: Eintrag unter Einstellungen', !!menuLink && menuLink.closest('li').previousElementSibling.querySelector('a[routerlink="/config"]') !== null);
  menuLink.click(); await wait(50);
  t('mpo-menu: Klick öffnet den Dialog', !!w.document.querySelector('#mpo-addons-settings'));
  w.MPO.settings.close();
  // Angular rendert das Menü neu: Eintrag bleibt genau einmal vorhanden
  const menu = w.document.querySelector('app-sidemenu-links');
  menu.innerHTML = menu.innerHTML.replace(/<li><a id="mpo-addons-menu-settings".*?<\/li>/, '');
  await wait(50);
  t('mpo-menu: nach Neu-Rendern genau ein Eintrag', w.document.querySelectorAll('#mpo-addons-menu-settings').length === 1);
};
