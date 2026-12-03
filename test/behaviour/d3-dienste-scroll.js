// Verhaltenstests D3: MA-Dienste und Meine Dienste scrollen als ganze Seite (modules/dienste-scroll.js).
// Läuft über behaviour.js (allein: node behaviour.js d3); der Rahmen steht in harness.js.
// Ob die Regeln in css/base.css im Portal wirken, prüft nur der Live-Test; hier geht es um das Attribut am html.
module.exports = async function (h) {
  const { load, store, wait, pages, t } = h;
  const ATTR = 'data-mpo-addons-dsc';
  let w;
  const on = () => w.document.documentElement.hasAttribute(ATTR);
  const started = () => Object.keys(w.__scope('__started')).indexOf('modules/dienste-scroll.js') >= 0;

  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties());
  await wait(50);
  t('dienste-scroll: MA-Dienste, Attribut am html gesetzt', started() && on());
  t('dienste-scroll: CSS-Regeln für beide Seiten eingebettet', /html\[data-mpo-addons-dsc\][^{]*app-employee-shifts, app-mpo-employee-shifts/.test(w.document.head.textContent) &&
    /\.p-datatable-table-container\s*\{\s*flex:\s*none\s*!important;\s*overflow:\s*visible\s*!important/.test(w.document.head.textContent));

  // Meine Dienste per Navigation ohne Neuladen, danach wieder weg
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]));
  await wait(50);
  t('dienste-scroll: auf der Startseite von MPO nicht gestartet, kein Attribut', !started() && !on());
  w.history.pushState(null, '', '/mpo/rpt/mpoemployeeshifts');
  await wait(400);
  t('dienste-scroll: startet nach Navigation zu Meine Dienste', started() && on());
  w.history.pushState(null, '', '/mpo/training/courses');
  await wait(400);
  t('dienste-scroll: Seite verlassen, Attribut wieder weg', !on());
  w.history.pushState(null, '', '/mpo/rpt/mpoemployeeshifts');
  await wait(400);
  t('dienste-scroll: zurück auf Meine Dienste, Attribut wieder da', on());

  // abgeschaltet: das Portal scrollt wie gewohnt
  store['duties_page_scroll'] = 'false';
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties([]));
  await wait(50);
  t('dienste-scroll: abgeschaltet, kein Attribut', started() && !on());
  delete store['duties_page_scroll'];
  t('settings: Feld für D3 in der Gruppe „Dienste“, Standard an', w.MPO.settings.fields().some((f) => f.key === 'duties_page_scroll' && f.group === 'Dienste' && f.def === true));
};
