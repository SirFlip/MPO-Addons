// Verhaltenstests D1: Statistik, Personalpositionen ohne Dienste ausblenden (modules/dienste-statistik.js).
// Läuft über behaviour.js (allein: node behaviour.js d1); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

  // ---- Modul D1: Statistik, Personalpositionen ohne Dienste ---------------------------
  const HIDE = 'mpo-addons-ds-hide';
  const POS = [{ name: 'Testposition A', hours: 24, count: 2 }, { name: 'Testposition B', hours: 0, count: 0 }, { name: 'Testposition C', hours: 12.5, count: 1 }];
  const pos = () => pages.positionRows(w.document);
  const shown = () => pos().rows.map((r) => (r.classList.contains(HIDE) ? 'x' : 'o')).join('');
  const count = (i) => pos().rows[i].children[2].querySelector('span').firstChild; // Textknoten der Spalte „Anzahl“
  const started = () => Object.keys(w.__scope('__started')).indexOf('modules/dienste-statistik.js') >= 0;
  const dienstGrid = () => [...w.document.querySelectorAll('.bottomborder')].find((h) => /^Dienst\s*$/.test(h.children[0].textContent)).parentNode;

  // MA-Dienste (RPT): das Portal lässt Zeilen mit Anzahl 0 stehen
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS));
  await wait(50);
  t('dienste-statistik: startet in MA-Dienste, Zeile mit Anzahl 0 ist ausgeblendet', started() && shown() === 'oxo');
  t('dienste-statistik: ausgeblendet per CSS, die Zeile bleibt im DOM', w.getComputedStyle(pos().rows[1]).display === 'none' && pos().rows.length === 3);
  t('dienste-statistik: „Gesamt“ und Kopfzeile bleiben', !pos().total.classList.contains(HIDE) && !pos().head.classList.contains(HIDE));
  t('dienste-statistik: Raster „Dienst“ bleibt trotz Nullen vollständig', dienstGrid().children.length === 7 && !dienstGrid().querySelector('.' + HIDE) &&
    /^Tagdienste0,000/.test(dienstGrid().children[1].textContent));
  count(1).data = '2'; // das Portal setzt nur den Text neu
  await wait(30);
  t('dienste-statistik: Zahl im DOM geändert, Zeile erscheint wieder', shown() === 'ooo' && w.getComputedStyle(pos().rows[1]).display !== 'none');
  count(0).data = '0';
  await wait(30);
  t('dienste-statistik: Zahl sinkt auf 0, Zeile verschwindet', shown() === 'xoo');
  count(2).data = '1.024';
  await wait(30);
  t('dienste-statistik: Tausendertrennzeichen ist keine Null', shown() === 'xoo');
  // Filter im Portal: Angular ersetzt die Zeilen durch neue Elemente
  pages.dutyStatsRender(w.document, [POS[0], { name: 'Testposition B', hours: 0, count: 0 }, { name: 'Testposition C', hours: 0, count: 0 }]);
  await wait(30);
  t('dienste-statistik: nach erneutem Rendern der Zeilen nachgezogen', shown() === 'oxx' && !pos().total.classList.contains(HIDE));
  pages.dutyStatsRender(w.document, POS.map((p) => ({ name: p.name, hours: 0, count: 0 })));
  await wait(30);
  t('dienste-statistik: keine Dienste übrig, „Gesamt“ mit 0 bleibt stehen', shown() === 'xxx' && !pos().total.classList.contains(HIDE) && pos().total.children[2].textContent === '0');
  pages.dutyStatsRender(w.document, POS.map((p) => ({ name: p.name, hours: 8, count: 1 }))); // Filter geleert
  await wait(30);
  t('dienste-statistik: Filter geleert, alle Zeilen wieder da', shown() === 'ooo' && !w.document.querySelector('.' + HIDE));
  // das Portal baut den ganzen Bereich neu auf (andere Mitarbeiter*in, anderer Zeitraum)
  pages.statsWrap(w.document).outerHTML = pages.dutyStats(POS, 'rpt');
  await wait(30);
  t('dienste-statistik: neu aufgebauter Bereich wird bereinigt', shown() === 'oxo');

  // noch keine Mitarbeiter*in gewählt: der Bereich „Statistik“ kommt erst später ins DOM
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties());
  await wait(50);
  t('dienste-statistik: ohne Bereich „Statistik“ passiert nichts', started() && !w.document.querySelector('.bottomborder'));
  w.document.querySelector('.p-datatable-header').insertAdjacentHTML('beforeend', pages.dutyStats(POS, 'rpt'));
  await wait(30);
  t('dienste-statistik: später eingefügter Bereich wird bereinigt', shown() === 'oxo');

  // Meine Dienste (MPO), per Navigation ohne Neuladen erreicht; schmale Ansicht mit „Personalpos.“
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]));
  await wait(50);
  t('dienste-statistik: auf der Startseite von MPO nicht gestartet', !started());
  w.history.pushState(null, '', '/mpo/rpt/mpoemployeeshifts');
  w.document.querySelector('.layout-main').innerHTML = pages.mpoDutiesHtml(POS, true);
  await wait(400);
  t('dienste-statistik: startet nach Navigation zu Meine Dienste', started() && /^Personalpos\. /.test(pos().head.textContent) && shown() === 'oxo');
  t('dienste-statistik: Meine Dienste, „Gesamt“ und Raster „Dienst“ bleiben', !pos().total.classList.contains(HIDE) && !dienstGrid().querySelector('.' + HIDE));
  count(1).data = '3';
  await wait(30);
  t('dienste-statistik: Meine Dienste, Zeile erscheint wieder', shown() === 'ooo');
  // Seite verlassen: nichts wird mehr beobachtet
  w.history.pushState(null, '', '/mpo/training/courses');
  await wait(400);
  count(1).data = '0';
  await wait(30);
  t('dienste-statistik: nach Verlassen der Seite keine Beobachtung mehr', shown() === 'ooo');

  // Meine Dienste, breite Ansicht: das Portal lässt solche Zeilen selbst leer, die bleiben unberührt
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS));
  await wait(50);
  t('dienste-statistik: vom Portal geleerte Zeile bleibt unberührt', started() && pos().rows[1].children.length === 0 && !w.document.querySelector('.' + HIDE));

  // abgeschaltet: die Statistik bleibt, wie das Portal sie zeigt
  store['duties_stats_hide_empty'] = 'false';
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS));
  await wait(50);
  t('dienste-statistik: abgeschaltet, nichts ausgeblendet', started() && shown() === 'ooo' && !w.document.querySelector('.' + HIDE));
  delete store['duties_stats_hide_empty'];
  t('settings: Feld für D1 in der Gruppe „Dienste“, Standard an', w.MPO.settings.fields().some((f) => f.key === 'duties_stats_hide_empty' && f.group === 'Dienste' && f.def === true &&
    f.label === 'Statistik: Personalpositionen ohne Dienste ausblenden'));
};
