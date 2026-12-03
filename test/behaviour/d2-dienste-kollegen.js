// Verhaltenstests D2: Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste (modules/dienste-kollegen.js).
// Läuft über behaviour.js (allein: node behaviour.js d2); der Rahmen steht in harness.js.
module.exports = async function (h) {
  const { load, store, wait, okJson, pages, code, t } = h;
  let w;

  // ---- Modul D2: Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste -----------------
  const POS = [{ name: 'Testposition A', hours: 24, count: 2 }, { name: 'Testposition B', hours: 0, count: 0 }, { name: 'Testposition C', hours: 12.5, count: 1 }];
  const KO = 'modules/dienste-kollegen.js';
  const koStarted = () => Object.keys(w.__scope('__started')).indexOf(KO) >= 0;
  // Attrappe des Portals: beantwortet die Abfragen der Seite (Dienste, Eltern-Einheiten) und die des Scripts
  // (Besetzung je Einheit) und zeichnet auf, was gefragt wurde. Besetzungen kommen verzögert, damit sichtbar
  // wird, wie viele Abfragen gleichzeitig laufen.
  function dutyBackend(data, delay) {
    const b = { data, shiftCalls: 0, staffingCalls: [], active: 0, maxActive: 0, failing: {} }; // failing: Einheit -> Abfrage scheitert
    b.answer = async (url) => {
      url = String(url);
      const unit = /\/rpt\/api\/normunitofevent\/parent\/([^/?]+)$/.exec(url);
      if (/\/api\/shift\/(self|employee\/[^/?]+)\?/.test(url)) {
        b.shiftCalls++;
        if (b.failing.shifts) throw new Error('HTTP 500');
        return b.data.shifts;
      }
      if (/\/api\/normunitofevent\/ids\/?$/.test(url)) return b.data.parents;
      if (unit) {
        b.staffingCalls.push(unit[1]);
        b.maxActive = Math.max(b.maxActive, ++b.active);
        await wait(delay || 15);
        b.active--;
        if (b.failing[unit[1]]) throw new Error('HTTP 500');
        return b.data.staffing[unit[1]] || [];
      }
      return { maxInactiveInterval: 43200 };
    };
    b.fetch = async (url) => {
      let copy;
      try { copy = JSON.stringify(await b.answer(url)); } catch (e) { return { ok: false, status: 500, headers: { get: () => '' } }; }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(copy), text: async () => copy,
        clone: () => ({ json: async () => JSON.parse(copy) }) };
    };
    // XMLHttpRequest der Seite, so weit Angular es benutzt: open, send, Ereignisse, responseText
    b.xhr = (win) => {
      function X() { this._on = {}; this.responseType = ''; this.status = 0; this.responseText = ''; }
      X.prototype.open = function (method, url) { this._url = url; };
      X.prototype.addEventListener = function (type, fn) { (this._on[type] = this._on[type] || []).push(fn); };
      X.prototype.removeEventListener = function (type, fn) { this._on[type] = (this._on[type] || []).filter((f) => f !== fn); };
      X.prototype.send = function () {
        const fire = (types) => types.forEach((type) => (this._on[type] || []).slice().forEach((fn) => fn.call(this)));
        b.answer(this._url).then((body) => { this.status = 200; this.responseText = JSON.stringify(body); fire(['load', 'loadend']); },
          () => { this.status = 500; fire(['load', 'loadend']); });
      };
      win.XMLHttpRequest = X;
    };
    return b;
  }
  // Das Portal lädt die Dienste und gleich danach die Eltern-Einheiten: Meine Dienste über fetch, MA-Dienste über XMLHttpRequest
  const portalLoads = async (how) => {
    if (how === 'xhr') {
      [['GET', '/rpt/api/shift/employee/e-tina?from=2026-11-01&to=2026-11-30'], ['POST', '/rpt/api/normunitofevent/ids/']].forEach((r) => {
        const x = new w.XMLHttpRequest(); x.open(r[0], r[1]); x.send(r[0] === 'POST' ? '[]' : null);
      });
    } else {
      await w.fetch('/rpt/api/shift/self?from=2026-11-01&to=2026-11-30');
      await w.fetch('/rpt/api/normunitofevent/ids', { method: 'POST', body: '[]' });
    }
    await wait(30);
  };
  const ko = () => w.document.querySelector('#mpo-addons-ko');
  const koTitle = () => ko().querySelector('.p-panel-header > span').textContent;
  const koOpen = () => ko().querySelector('.p-panel-toggle-button').getAttribute('aria-expanded') === 'true' && !ko().querySelector('.mpo-addons-ko-content').hidden;
  const koRun = () => ko().querySelector('button.mpo-addons-ko-run');
  const koProgress = () => ko().querySelector('.mpo-addons-ko-progress').textContent;
  const koRows = () => [...ko().querySelectorAll('.mpo-addons-ko-table tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent).join(' | '));
  const koText = () => ko().querySelector('.mpo-addons-ko-body').textContent;
  const click = (e) => e.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));

  // Meine Dienste (MPO), breite Ansicht; das Portal fragt über fetch ab
  let be = dutyBackend(pages.duties(), 80);
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  t('kollegen: Bereich in Meine Dienste direkt nach „Statistik“, im Aufbau der Portal-Bereiche', koStarted() && !!ko() &&
    ko().parentNode.previousElementSibling === pages.statsWrap(w.document) && ko().parentNode.className.split(' ')[0] === 'mt-1' &&
    ko().classList.contains('p-panel') && !!ko().querySelector('.p-panel-header') && !!ko().querySelector('.p-panel-content'));
  t('kollegen: zugeklappt, Titel „Kolleg*innen einblenden“, „Berechnen“ in der Titelleiste', !koOpen() && koTitle() === 'Kolleg*innen einblenden' &&
    koRun().textContent === 'Berechnen' && !!koRun().closest('.p-panel-header'));
  await wait(100);
  t('kollegen: ohne Klick auf „Berechnen“ keine Abfrage des Scripts', be.staffingCalls.length === 0 && be.shiftCalls === 1);

  const storedBefore = Object.keys(store).sort().join();
  click(koRun());
  await wait(10);
  t('kollegen: „Berechnen“ klappt auf und zeigt den Fortschritt in der Titelleiste', koOpen() && koTitle() === 'Kolleg*innen ausblenden' &&
    koProgress() === '0 von 5' && !!ko().querySelector('.p-panel-header .mpo-addons-ko-progress') && koRun().disabled);
  await wait(110); // die ersten vier sind nach 80 ms da, die fünfte nach 160 ms
  t('kollegen: Fortschritt zählt die abgefragten Einheiten', koProgress() === '4 von 5');
  await wait(150);
  t('kollegen: Tabelle Name, DNr., Dienste, Stunden', [...ko().querySelectorAll('.mpo-addons-ko-table thead th')].map((th) => th.textContent).join(' | ') === 'Name | DNr. | Dienste | Stunden');
  // Max: u-1 12 h, u-2 6 h bis zur Ablöse, u-5 12 h. Bernd: in u-2 vor Dienstbeginn abgelöst (zählt nicht), in u-4 zwei
  // Dienste zu je 6 h. Paula: u-2 6 h ab der Ablöse, u-3 zwei Einteilungen 08:00–12:30 und 12:00–13:00, vereinigt 5 h.
  t('kollegen: gemeinsame Dienste und Stunden, sortiert nach Diensten, bei Gleichstand nach Stunden', koRows().join('\n') ===
    ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00', 'Probe, Paula | 3001 | 2 | 11,00', 'Demo<i>, Dora | 5001 | 1 | 12,00'].join('\n'));
  t('kollegen: die angezeigte Person, unbesetzte Personalpositionen und Material tauchen nicht auf', koRows().length === 4 && !/Tina|Test|Testwagen|Testfahrzeug|null|undefined/.test(koRows().join()));
  t('kollegen: Namen stehen als Text da, nicht als HTML', !ko().querySelector('.mpo-addons-ko-table i') && ko().querySelector('.mpo-addons-ko-table tbody tr:last-child td').textContent === 'Demo<i>, Dora');
  t('kollegen: je Einheit eine Abfrage, Zeilen ohne Eltern-Einheit und Dienste ohne Personalposition übersprungen',
    be.staffingCalls.slice().sort().join() === 'u-1,u-2,u-3,u-4,u-5');
  t('kollegen: nie mehr als vier Abfragen gleichzeitig', be.maxActive === 4);
  t('kollegen: die Dienste fragt das Script nicht selbst ab', be.shiftCalls === 1);
  t('kollegen: nach dem Laden kein Fortschritt mehr, „Berechnen“ wieder bedienbar', koProgress() === '' && !koRun().disabled);
  t('kollegen: nichts dauerhaft gespeichert', Object.keys(store).sort().join() === storedBefore && w.localStorage.length === 0);

  click(koRun());
  await wait(120);
  t('kollegen: zweiter Klick ohne neue Dienste stellt keine Abfrage erneut', be.staffingCalls.length === 5 && koRows().length === 4);
  click(ko().querySelector('.p-panel-header'));
  t('kollegen: Klick auf die Titelleiste klappt zu', !koOpen() && koTitle() === 'Kolleg*innen einblenden' && ko().querySelector('.p-panel-toggle-button .pi-plus') !== null);
  click(ko().querySelector('.p-panel-toggle-button'));
  t('kollegen: und wieder auf, die Übersicht steht noch da', koOpen() && koRows().length === 4 && be.staffingCalls.length === 5);

  // das Portal baut den Bereich „Statistik“ neu auf: der eigene Bereich zieht mit und behält seinen Zustand
  const koBefore = ko();
  pages.statsWrap(w.document).outerHTML = pages.dutyStats(POS, 'mpo');
  await wait(30);
  t('kollegen: nach erneutem Rendern genau ein Bereich, wieder nach „Statistik“, Zustand erhalten', w.document.querySelectorAll('.mpo-addons-ko').length === 1 &&
    ko() === koBefore && ko().parentNode.previousElementSibling === pages.statsWrap(w.document) && koOpen() && koRows().length === 4);
  // das Portal nimmt „Statistik“ weg (keine Dienste mehr): der eigene Bereich bleibt nicht allein stehen
  const statsParent = pages.statsWrap(w.document).parentNode;
  statsParent.removeChild(pages.statsWrap(w.document));
  await wait(30);
  t('kollegen: ohne Bereich „Statistik“ auch kein Bereich „Kolleg*innen“', !ko());
  statsParent.insertAdjacentHTML('beforeend', pages.dutyStats(POS, 'mpo'));
  await wait(30);
  t('kollegen: mit „Statistik“ kommt er zurück', ko() === koBefore && ko().parentNode.previousElementSibling === pages.statsWrap(w.document));

  // größerer Zeitraum: das Portal lädt neue Dienste, eine Einheit kommt dazu
  be.data = pages.duties(true);
  await portalLoads();
  t('kollegen: neue Dienste mit fehlender Besetzung: keine Übersicht aus alten Zahlen, keine Abfrage ohne Klick',
    koRows().length === 0 && /fehlen Besetzungen/.test(koText()) && be.staffingCalls.length === 5);
  click(koRun());
  await wait(120);
  t('kollegen: „Berechnen“ fragt nur die fehlende Einheit ab', be.staffingCalls.length === 6 && be.staffingCalls[5] === 'u-6');
  t('kollegen: Übersicht über die neuen Dienste', koRows()[0] === 'Muster, Max | 2001, 2002 | 4 | 36,00' && koRows().length === 4);
  // zurück zum kleineren Zeitraum: alles Nötige liegt schon vor
  be.data = pages.duties();
  await portalLoads();
  t('kollegen: neue Dienste, deren Besetzungen vorliegen: Übersicht sofort, ohne Abfrage', koRows()[0] === 'Muster, Max | 2001, 2002 | 3 | 30,00' && be.staffingCalls.length === 6);

  // Nur die Abfrage der Dienste zählt: eine andere Abfrage an dieselbe Adresse ändert nichts
  be.data = pages.duties(true);
  await w.fetch('/rpt/api/shift/self?from=2026-11-01&to=2026-11-30', { method: 'POST', body: '{}' });
  await wait(30);
  t('kollegen: gelesen wird nur die GET-Abfrage der Dienste', koRows()[0] === 'Muster, Max | 2001, 2002 | 3 | 30,00');
  // Das Portal lädt neu und scheitert: Die Übersicht der alten Dienste darf nicht stehen bleiben
  be.failing.shifts = true;
  await portalLoads();
  t('kollegen: scheitert eine spätere Abfrage der Dienste, verschwindet die Übersicht', koRows().length === 0 && /nicht mitgelesen/.test(koText()));
  be.failing = {};
  be.data = pages.duties();
  await portalLoads();
  t('kollegen: mit den nächsten Diensten ist sie wieder da', koRows().length === 4 && be.staffingCalls.length === 6);

  // Navigation ohne Neuladen: weg von der Seite und zurück
  w.history.pushState(null, '', '/mpo/training/courses');
  w.document.querySelector('.layout-main').innerHTML = pages.courseList();
  await wait(400);
  t('kollegen: nach Verlassen der Seite kein Bereich', !w.document.querySelector('.mpo-addons-ko'));
  w.history.pushState(null, '', '/mpo/rpt/mpoemployeeshifts');
  w.document.querySelector('.layout-main').innerHTML = pages.mpoDutiesHtml(POS);
  await portalLoads();
  await wait(400);
  t('kollegen: nach der Rückkehr wieder da, aufgeklappt, Übersicht ohne neue Abfrage', ko() === koBefore && koOpen() && koRows().length === 4 && be.staffingCalls.length === 6);

  // Meine Dienste, per Navigation von der Startseite erreicht: das Mitlesen läuft schon vorher
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/mpo/', pages.mpoStart([]), be.fetch);
  await wait(50);
  t('kollegen: auf der Startseite von MPO gestartet, aber kein Bereich', koStarted() && !ko());
  w.history.pushState(null, '', '/mpo/rpt/mpoemployeeshifts');
  await portalLoads(); // das Portal fragt sofort ab, noch bevor das Script den Seitenwechsel bemerkt
  w.document.querySelector('.layout-main').innerHTML = pages.mpoDutiesHtml(POS, true);
  await wait(400);
  t('kollegen: nach Navigation zu Meine Dienste (schmale Ansicht) steht der Bereich nach „Statistik“, im gleichen Rahmen', !!ko() &&
    ko().parentNode.previousElementSibling === pages.statsWrap(w.document) && ko().parentNode.className === 'w-full mt-1 mpo-addons-ko-wrap');
  click(koRun());
  await wait(120);
  t('kollegen: vor der Navigation mitgelesene Dienste reichen, kein „Daten neu laden“ nötig', koRows().length === 4 && be.shiftCalls === 1 && be.staffingCalls.length === 5);

  // MA-Dienste (RPT): das Portal fragt über XMLHttpRequest ab; erst ohne gewählte Mitarbeiter*in
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(), be.fetch, be.xhr);
  await wait(50);
  t('kollegen: MA-Dienste ohne gewählte Mitarbeiter*in: kein Bereich', koStarted() && !ko());
  await portalLoads('xhr');
  w.document.querySelector('.p-datatable-header').insertAdjacentHTML('beforeend', pages.dutyStats(POS, 'rpt'));
  await wait(30);
  t('kollegen: MA-Dienste, Bereich erscheint mit „Statistik“', !!ko() && ko().parentNode.previousElementSibling === pages.statsWrap(w.document) && !koOpen());
  click(koRun());
  await wait(120);
  t('kollegen: MA-Dienste, über XMLHttpRequest mitgelesene Dienste ergeben dieselbe Übersicht', koRows().join('\n') ===
    ['Muster, Max | 2001, 2002 | 3 | 30,00', 'Beispiel, Bernd | 4001 | 2 | 12,00', 'Probe, Paula | 3001 | 2 | 11,00', 'Demo<i>, Dora | 5001 | 1 | 12,00'].join('\n') &&
    be.shiftCalls === 1 && be.staffingCalls.length === 5);
  const rptBefore = ko();
  pages.statsWrap(w.document).outerHTML = pages.dutyStats(POS, 'rpt');
  await wait(30);
  t('kollegen: MA-Dienste, nach erneutem Rendern derselbe Bereich nach „Statistik“, Übersicht erhalten', w.document.querySelectorAll('.mpo-addons-ko').length === 1 &&
    ko() === rptBefore && ko().parentNode.previousElementSibling === pages.statsWrap(w.document) && koOpen() && koRows().length === 4);

  // Die Seite war schneller als das Script: keine mitgelesene Antwort. „Berechnen“ löst „Daten neu laden“ aus.
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await wait(50);
  let reloads = 0;
  w.document.querySelector('.pi-refresh').closest('button').addEventListener('click', () => { reloads++; portalLoads('xhr'); });
  t('kollegen: ohne mitgelesene Dienste steht der Bereich trotzdem da, nichts wird abgefragt', !!ko() && reloads === 0 && be.shiftCalls === 0 && be.staffingCalls.length === 0);
  click(koRun());
  await wait(200);
  t('kollegen: fehlt die mitgelesene Antwort, löst „Berechnen“ einmal „Daten neu laden“ des Portals aus', reloads === 1 && be.shiftCalls === 1);
  t('kollegen: und rechnet mit den dabei mitgelesenen Diensten', koOpen() && koRows().length === 4 && be.staffingCalls.length === 5);

  // dasselbe in Meine Dienste, dort lädt das Portal über fetch
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await wait(50);
  reloads = 0;
  w.document.querySelector('.pi-refresh').closest('button').addEventListener('click', () => { reloads++; portalLoads(); });
  click(koRun());
  await wait(200);
  t('kollegen: Meine Dienste, „Daten neu laden“ einmal ausgelöst, danach die Übersicht', reloads === 1 && be.shiftCalls === 1 && koRows().length === 4 && be.staffingCalls.length === 5);

  // XMLHttpRequest der Seite scheitert schon beim Abschicken: das Mitlesen meldet es, statt hängen zu bleiben
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, (win) => {
    be.xhr(win);
    win.XMLHttpRequest.prototype.send = function () { throw new Error('send'); };
  });
  await wait(50);
  w.document.querySelector('.pi-refresh').closest('button').addEventListener('click', () => {
    try { const x = new w.XMLHttpRequest(); x.open('GET', '/rpt/api/shift/employee/e-tina?from=a&to=b'); x.send(null); } catch (e) { /* das Portal fängt es */ }
  });
  click(koRun());
  await wait(50);
  t('kollegen: wirft send() der Seite, bleibt „Berechnen“ nicht gesperrt', !koRun().disabled && /nicht mitgelesen/.test(koText()));

  // Das Portal lädt auch auf „Daten neu laden“ nichts, das sich mitlesen ließe: Hinweis statt endlosem Warten
  be = dutyBackend(pages.duties());
  // Die Uhr der Seite läuft für lange Wartezeiten schneller: das Modul wartet 5 s auf die Abfrage des Portals
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, (win) => {
    be.xhr(win);
    const timeout = win.setTimeout;
    win.setTimeout = (fn, ms) => timeout(fn, ms >= 1000 ? ms / 100 : ms);
  });
  await wait(50);
  click(koRun());
  await wait(10);
  t('kollegen: wartet auf die Dienste des Portals', koOpen() && /werden geladen/.test(koText()) && koRun().disabled);
  await wait(120);
  t('kollegen: kommen keine Dienste, steht ein Hinweis da und „Berechnen“ ist wieder bedienbar', /nicht mitgelesen/.test(koText()) && !koRun().disabled &&
    koRows().length === 0 && be.staffingCalls.length === 0);

  // Das Portal lädt neu, aber die Abfrage der Dienste scheitert: ein Versuch, dann der Hinweis
  be = dutyBackend(pages.duties());
  be.failing.shifts = true;
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await wait(50);
  reloads = 0;
  w.document.querySelector('.pi-refresh').closest('button').addEventListener('click', () => { reloads++; portalLoads('xhr'); });
  click(koRun());
  await wait(200);
  t('kollegen: scheitert die Abfrage der Dienste, wird „Daten neu laden“ nicht wiederholt', reloads === 1 && be.shiftCalls === 1 &&
    /nicht mitgelesen/.test(koText()) && !koRun().disabled && be.staffingCalls.length === 0);

  // Eine Abfrage scheitert: keine Übersicht mit unvollständigen Zahlen; der nächste Klick fragt nur das Fehlende ab
  be = dutyBackend(pages.duties());
  be.failing['u-3'] = true;
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  click(koRun());
  await wait(120);
  t('kollegen: scheitert eine Abfrage, gibt es keine unvollständige Übersicht', koRows().length === 0 && /fehlen Besetzungen/.test(koText()) && be.staffingCalls.length === 5 && !koRun().disabled);
  be.failing = {};
  click(koRun());
  await wait(120);
  t('kollegen: der nächste Klick fragt nur die fehlende Einheit ab', be.staffingCalls.length === 6 && be.staffingCalls[5] === 'u-3' && koRows().length === 4);

  // abgeschaltet: kein Bereich, niemand liest mit
  store['duties_colleagues'] = 'false';
  be = dutyBackend(pages.duties());
  w = load('https://portal.wrk.at/rpt/workingtime/employeeshifts', pages.rptDuties(POS), be.fetch, be.xhr);
  await portalLoads('xhr');
  await wait(50);
  t('kollegen: abgeschaltet, kein Bereich in MA-Dienste', koStarted() && !w.document.querySelector('.mpo-addons-ko'));
  w = load('https://portal.wrk.at/mpo/rpt/mpoemployeeshifts', pages.mpoDuties(POS), be.fetch);
  await portalLoads();
  await wait(50);
  t('kollegen: abgeschaltet, kein Bereich in Meine Dienste, keine Abfrage', koStarted() && !w.document.querySelector('.mpo-addons-ko') && be.staffingCalls.length === 0);
  delete store['duties_colleagues'];
  t('settings: Feld für D2 in der Gruppe „Dienste“, Standard an', w.MPO.settings.fields().some((f) => f.key === 'duties_colleagues' && f.group === 'Dienste' && f.def === true &&
    f.label === 'Bereich „Kolleg*innen“ in MA-Dienste und Meine Dienste'));
};
